// Folhetos em vigor em cada loja: nome, datas, categoria, região e, quando o folheto traz texto, que artigos lá estão.
// Só se leem páginas que o robots.txt permite. Os folhetos que são só imagens (Madeira e Açores) ficam com o endereço, para se verem.
import { abrirSite } from "./rede.js";
import { lerPagina } from "./sites.js";

const MESES = ["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const simples = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const texto = (t) => t.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/&nbsp;/g, " ")
  .replace(/&([a-z])(acute|grave|circ|tilde|cedil);/gi, (_, l, s) => (l + { acute: "\u0301", grave: "\u0300", circ: "\u0302", tilde: "\u0303", cedil: "\u0327" }[s]).normalize("NFC")).replace(/\s+/g, " ").trim();
const iso = (a, m, d) => `${a}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

/** "De 28 de Dezembro a 4 de Janeiro" ou "26 a 31 Dezembro de 2026" → { inicio, fim }, ou null se não se perceber. */
export function lerDatas(t, hoje) {
  const m = simples(t).match(/(\d{1,2})(?: (?:de )?([a-z]+))?(?: (?:de )?(\d{4}))? a (\d{1,2}) (?:de )?([a-z]+)(?: (?:de )?(\d{4}))?/);
  if (!m) return null;
  const fimMes = MESES.indexOf(m[5]) + 1;
  const iniMes = m[2] ? MESES.indexOf(m[2]) + 1 : fimMes;
  if (!fimMes || !iniMes) return null;
  let ano = Number(m[6]);
  if (!ano) { // sem ano: o que deixa o fim mais perto de hoje
    const y = Number(hoje.slice(0, 4));
    ano = [y - 1, y, y + 1].sort((a, b) => Math.abs(Date.parse(iso(a, fimMes, m[4])) - Date.parse(hoje)) - Math.abs(Date.parse(iso(b, fimMes, m[4])) - Date.parse(hoje)))[0];
  }
  return { inicio: iso(Number(m[3]) || (iniMes > fimMes ? ano - 1 : ano), iniMes, m[1]), fim: iso(ano, fimMes, m[4]) };
}
/** Madeira e Açores têm folhetos próprios; os que dizem "continental" são só do continente; os outros valem em todo o lado. */
export const regiaoDe = (t) => (/madeira/.test(simples(t)) ? "madeira" : /acores/.test(simples(t)) ? "acores" : /continent/.test(simples(t)) ? "continente" : null);

// Fora do que se compra no supermercado para consumir.
const FORA = /bazar|brinquedo|textil|tecnolog|gaming|smartphone|philips|whirlpool|beko|puericultura|eletro|livro|moda|jardim|casa e decor/;

export function listaPingoDoce(h, hoje) {
  const categorias = new Map([...h.matchAll(/js-leaflet-list-chip[^>]*data-id="(\d+)"[^>]*>\s*<span>([^<]+)/g)].map((m) => [m[1], texto(m[2])]));
  return [...h.matchAll(/<a\s+href="(https:\/\/folhetos\.pingodoce\.pt\/[^"]+)"\s+class="([^"]*js-leaflet-card[^"]*)"[\s\S]*?class="title">([\s\S]*?)<\/div>[\s\S]*?class="date">([\s\S]*?)<\//g)].flatMap(([, url, classe, nome, datas]) => {
    const d = lerDatas(texto(datas), hoje);
    const categoria = categorias.get(classe.match(/category-(\d+)/)?.[1]) ?? null;
    return d ? [{ loja: "pingo-doce", nome: texto(nome), ...d, categoria, regiao: regiaoDe(`${url} ${nome}`), url }] : [];
  });
}
export function listaAuchan(h, hoje) {
  return h.split(/(?=<div[^>]*\bauc-leaflets__item[\s"])/).filter((b) => /^<div[^>]*\bauc-leaflets__item[\s"]/.test(b)).flatMap((b) => {
    const t = texto(b);
    const nome = texto(b.match(/title='([^']+)'|title="([^"]+)"|alt='([^']+)'/)?.slice(1).find(Boolean) ?? "");
    const d = lerDatas(t.replace(nome, " "), hoje);
    const pagina = b.match(/href="(\/pt\/folhetos\/[^"?]+\/)"/)?.[1];
    const id = b.match(/sf_flyer_id=(\d+)/)?.[1];
    if (!nome || !d || (!pagina && !id)) return [];
    return [{ loja: "auchan", nome, ...d, categoria: null, regiao: regiaoDe(nome), url: `https://www.auchan.pt${id ? `/smartviewer?sf_flyer_id=${id}` : pagina}`, ...(pagina && { pagina: `https://www.auchan.pt${pagina}` }) }];
  });
}
/** Números dos artigos no texto de um folheto do Pingo Doce (as páginas que só trazem números). */
export function artigosDoFolheto(h) {
  const i = h.indexOf('"pageTexts":[');
  if (i < 0) return [];
  // Só a lista de textos, respeitando as aspas.
  const lista = h.slice(i + 12).match(/^\[(?:\s*"(?:[^"\\]|\\.)*"\s*,?|\s*null\s*,?)*\]/)?.[0];
  if (!lista) return [];
  return [...new Set(JSON.parse(lista).filter((t) => t && !/[a-z]{3}/i.test(t)).flatMap((t) => t.match(/\b\d{4,7}\b/g) ?? []))];
}

/** Folhetos de uma loja, ainda em vigor, com os artigos que se conseguem ler: { folhetos, artigos }. */
export async function lerFolhetos(loja, site, hoje) {
  const pd = loja === "pingo-doce";
  const h = await site.ler(pd ? "https://www.pingodoce.pt/folhetos/" : "https://www.auchan.pt/pt/folhetos");
  const todos = pd ? listaPingoDoce(h ?? "", hoje) : listaAuchan(h ?? "", hoje);
  if (!todos.length) throw new Error("a página dos folhetos veio vazia");
  const folhetos = [...new Map(todos.filter((f) => f.fim >= hoje && !FORA.test(simples(`${f.nome} ${f.categoria ?? ""} ${f.url}`))).map((f) => [f.url, f])).values()];
  // Sem o visor dos folhetos, ficam na mesma os nomes, as datas e os endereços.
  const visor = pd ? await abrirSite("https://folhetos.pingodoce.pt").catch(() => null) : null;
  const artigos = new Map();
  for (const f of folhetos) {
    const p = await (pd ? visor?.ler(f.url) : f.pagina ? site.ler(f.pagina) : null)?.catch(() => null);
    if (!p) continue;
    const lidos = pd ? [] : lerPagina(loja, p);
    for (const a of lidos) artigos.set(a.id, a);
    f.artigos = pd ? artigosDoFolheto(p) : lidos.map((a) => a.id);
  }
  return { folhetos, artigos: [...artigos.values()] };
}
