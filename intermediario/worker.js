// Preço na hora: a app pede um artigo e isto abre a página dele no site da loja. Não guarda nada.
// GET /artigo?url=…  (com a sessão Google da app)  → { artigo } | { erro }
// GET /teste         → diz se as lojas aceitam pedidos vindos daqui
import { AGENTE, lerRobots, permitido } from "../mcp-server/rede.js";
import { lerProduto } from "../mcp-server/sites.js";
import { criarArtigo } from "../motor/ofertas-lidas.js";

const APP = "https://helder303030.github.io";
const DOCUMENTOS = "https://firestore.googleapis.com/v1/projects/comparador-supermercados-751ee/databases/(default)/documents/config/preco-na-hora";
// Só páginas de produto. O Continente recusa leituras automáticas: está pronto, mas só se liga (ativa: true) com autorização deles.
export const LOJAS = {
  auchan: { ativa: true, pagina: /^https:\/\/www\.auchan\.pt\/pt\/[\w%./()+-]+\/\d+\.html$/, teste: "https://www.auchan.pt/pt/alimentacao/produtos-lacteos/leites/leite-uht/leite-agros-uht-meio-gordo-1l/11763.html" },
  "pingo-doce": { ativa: true, pagina: /^https:\/\/www\.pingodoce\.pt\/home\/produtos\/[\w%./()+-]+-\d+\.html$/, teste: "https://www.pingodoce.pt/home/produtos/leite-e-bebidas-vegetais/leite/leite-magro%E2%80%8B/leite-uht-magro-pingo-doce-48149.html" },
  continente: { ativa: false, pagina: /^https:\/\/www\.continente\.pt\/produto\/[\w%./()+-]+-\d+\.html$/ },
};
const MINUTOS = 10; // o mesmo artigo não se pede outra vez à loja antes disto
const memoria = new Map();
const lembrar = async (chave, minutos, f) => {
  const m = memoria.get(chave);
  if (m && Date.now() - m.quando < minutos * 6e4) return m.valor;
  const valor = await f();
  if (memoria.size > 500) memoria.clear();
  if (!valor?.erro) memoria.set(chave, { quando: Date.now(), valor });
  return valor;
};
const pedir = (url) => fetch(url, { headers: { "User-Agent": AGENTE, "Accept-Language": "pt-PT" }, signal: AbortSignal.timeout(15000) });

/** Lê um artigo na loja, com as mesmas regras do leitor de preços: identifica-se, respeita o robots.txt e não insiste. */
export async function lerArtigo(url) {
  const [loja, l] = Object.entries(LOJAS).find(([, x]) => x.pagina.test(url)) ?? [];
  if (!loja) return { erro: "endereco" };
  if (!l.ativa) return { erro: "sem_autorizacao" };
  return lembrar(url, MINUTOS, async () => {
    try {
      const u = new URL(url);
      const regras = await lembrar(`robots ${u.origin}`, 60, async () => {
        const r = await pedir(`${u.origin}/robots.txt`);
        return r.ok ? lerRobots(await r.text()) : { erro: "recusado", estado: r.status };
      });
      if (regras.erro) return regras;
      if (!permitido(regras, u.pathname)) return { erro: "sem_autorizacao" };
      const r = await pedir(url);
      if (r.status === 404 || r.status === 410) return { artigo: null }; // já não se vende
      if (!r.ok) return { erro: "recusado", estado: r.status };
      const p = lerProduto(loja, await r.text(), url);
      const a = p && criarArtigo(p);
      return { artigo: a ? { ...a, codigo: p.codigo || null } : null, visto: new Date().toISOString() };
    } catch { return { erro: "falhou" }; }
  });
}

/** Quem decide são as regras do Firestore: só as duas contas autorizadas conseguem abrir os documentos. */
async function autorizado(sessao) {
  if (!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(sessao ?? "")) return false;
  const r = await lembrar(sessao, MINUTOS, async () => {
    const x = await fetch(DOCUMENTOS, { headers: { Authorization: sessao }, signal: AbortSignal.timeout(8000) });
    await x.body?.cancel();
    return x.status === 200 || x.status === 404 ? { sim: true } : { erro: x.status };
  });
  return r.sim === true;
}

async function testar() {
  const linhas = [];
  for (const [nome, l] of Object.entries(LOJAS).filter(([, x]) => x.ativa)) {
    const r = await lerArtigo(l.teste);
    linhas.push(`${nome === "auchan" ? "Auchan" : "Pingo Doce"}: ${r.artigo ? `FUNCIONA. ${r.artigo.nome}, ${(r.artigo.preco_imediato ?? r.artigo.preco_normal).toFixed(2).replace(".", ",")} €`
      : r.erro === "recusado" ? `RECUSOU (resposta ${r.estado})` : `NÃO DEU (${r.erro ?? "página sem preço"})`}`);
  }
  return `Preço na hora: teste\n\n${linhas.join("\n")}\n`;
}

export default {
  async fetch(pedido) {
    const { pathname, searchParams } = new URL(pedido.url);
    const cors = { "Access-Control-Allow-Origin": APP, "Access-Control-Allow-Headers": "Authorization", "Access-Control-Max-Age": "86400", Vary: "Origin" };
    const responder = (corpo, estado = 200) => Response.json(corpo, { status: estado, headers: { ...cors, "Cache-Control": "no-store" } });
    if (pedido.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (pedido.method !== "GET") return responder({ erro: "metodo" }, 405);
    if (pathname === "/" || pathname === "/teste") return new Response(await testar(), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
    if (pathname !== "/artigo") return responder({ erro: "endereco" }, 404);
    if (!(await autorizado(pedido.headers.get("Authorization")))) return responder({ erro: "conta" }, 401);
    return responder(await lerArtigo(searchParams.get("url") ?? ""));
  },
};
