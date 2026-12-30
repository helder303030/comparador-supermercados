// Acesso educado aos sites: identifica-se, respeita o robots.txt, vai devagar e desiste à primeira recusa.
export const AGENTE = "ComparadorSupermercados/1.0 (projeto pessoal; poucas paginas por dia)";
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

/** Regras do robots.txt para todos os robôs (User-agent: *). */
export function lerRobots(texto) {
  const regras = [];
  let nossa = false;
  let anterior = "";
  for (const bruta of texto.split(/\r?\n/)) {
    const m = bruta.replace(/#.*/, "").match(/^\s*(user-agent|allow|disallow)\s*:\s*(.*?)\s*$/i);
    if (!m) continue;
    const campo = m[1].toLowerCase();
    if (campo === "user-agent") nossa = (anterior === "user-agent" && nossa) || m[2] === "*";
    else if (nossa && m[2]) regras.push({ permite: campo === "allow", padrao: m[2] });
    anterior = campo;
  }
  return regras;
}
/** Vale a regra mais comprida que servir; em empate, a que permite. */
export function permitido(regras, caminho) {
  let melhor = null;
  for (const r of regras) {
    const fim = r.padrao.endsWith("$");
    const corpo = (fim ? r.padrao.slice(0, -1) : r.padrao).split("*").map((x) => x.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*");
    if (!new RegExp(`^${corpo}${fim ? "$" : ""}`).test(caminho)) continue;
    if (!melhor || r.padrao.length > melhor.padrao.length || (r.padrao.length === melhor.padrao.length && r.permite)) melhor = r;
  }
  return melhor?.permite ?? true;
}

/** Leitor de um site. `ler(url)` devolve o HTML, ou null se a página não existir ou não for permitida. */
export async function abrirSite(base, { espera = 1500 } = {}) {
  let ultimo = 0;
  const pedir = async (url) => {
    await pausa(Math.max(0, ultimo + espera - Date.now()));
    try {
      return await fetch(url, { headers: { "User-Agent": AGENTE, "Accept-Language": "pt-PT" }, signal: AbortSignal.timeout(40000) });
    } finally { ultimo = Date.now(); }
  };
  const r = await pedir(`${base}/robots.txt`);
  if (!r.ok) throw new Error(`robots.txt HTTP ${r.status}`);
  const regras = lerRobots(await r.text());
  return { async ler(url) {
    const { pathname, search } = new URL(url);
    if (!permitido(regras, pathname + search)) return null;
    const p = await pedir(url);
    if ([401, 403, 429, 503].includes(p.status)) throw new Error(`o site recusou (HTTP ${p.status})`);
    return p.ok ? p.text() : null;
  } };
}
