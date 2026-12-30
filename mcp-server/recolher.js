// Lê os preços do Pingo Doce e do Auchan e escreve um ficheiro só com preços de prateleira.
// Uso: node mcp-server/recolher.js pasta  (escreve precos.json, artigos.json e codigos.json, partindo dos que lá estiverem)
// O Continente fica de fora: recusa leituras automáticas, e isso respeita-se.
import { readFile, writeFile } from "node:fs/promises";
import { abrirSite } from "./rede.js";
import { decifrar, lerPagina, lerProduto } from "./sites.js";
import { reconhecer } from "../motor/regras.js";
import { criarArtigo, criarOfertas, escolher } from "../motor/ofertas-lidas.js";

const LOJAS = {
  auchan: { base: "https://www.auchan.pt", mapas: ["/sitemap_0-product.xml", "/sitemap_1-product.xml"], marca: /auchan/, barra: "/" },
  "pingo-doce": { base: "https://www.pingodoce.pt", mapas: ["/home/sitemap_0-product.xml", "/home/sitemap_1-product.xml"], marca: /pingo-doce|nossa|nosso|ultra/, barra: "" },
};
const MAX_PAGINAS = 260; // por loja e por leitura
const MAX_CODIGOS = 120;  // páginas de produto por leitura, só para saber o código de barras (uma vez cada)
const BASTAM = 3;        // ofertas por produto + variante que já chegam para comparar
const [pasta] = process.argv.slice(2);
const saida = `${pasta}/precos.json`;
const { produtos: lista } = JSON.parse(await readFile(new URL("../data/db.json", import.meta.url), "utf8"));
const produtos = new Map(lista.map((p) => [p.id, p]));
const hoje = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Lisbon" });
const codigos = JSON.parse(await readFile(`${pasta}/codigos.json`, "utf8").catch(() => "{}")).auchan ?? {}; // artigo → código
const chave = (x) => `${x.produto_id}|${x.variante ?? ""}`;

async function lerLoja(loja, { base, mapas, marca, barra }) {
  const site = await abrirSite(base);
  const candidatos = new Map(); // produto + variante → endereços
  for (const m of mapas) {
    const xml = await site.ler(base + m);
    for (const [, u] of (xml ?? "").matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)) {
      const url = decifrar(u);
      if (!/\.html$/.test(url)) continue;
      for (const r of reconhecer(url)) candidatos.set(chave(r), [...(candidatos.get(chave(r)) ?? []), url]);
    }
  }
  if (!candidatos.size) throw new Error("o mapa do site veio vazio");
  const corredor = (u) => u.replace(loja === "auchan" ? /\/[^/]+\/\d+\.html$/ : /\/[^/]+\.html$/, "") + barra;
  // De cada produto, o corredor onde há mais candidatos.
  const paginas = new Set();
  for (const urls of candidatos.values()) {
    const n = Object.entries(Object.groupBy(urls, corredor)).sort((a, b) => b[1].length - a[1].length);
    if (n[0][1].length > 2) paginas.add(n[0][0]);
  }
  const artigos = new Map();
  let lidas = 0;
  for (const u of paginas) {
    if (lidas++ >= MAX_PAGINAS) break;
    for (const a of lerPagina(loja, (await site.ler(u)) ?? "")) artigos.set(a.id, a);
  }
  const ofertas = () => [...artigos.values()].flatMap((a) => criarOfertas(a, produtos, hoje));
  // O que as páginas de corredor não mostraram lê-se artigo a artigo, a marca da loja primeiro.
  const tem = Object.groupBy(ofertas(), chave);
  const extra = [];
  for (const [k, urls] of candidatos) {
    const falta = BASTAM - (tem[k]?.filter((o) => !o.esgotado).length ?? 0);
    if (falta > 0) extra.push(urls.filter((u) => !tem[k]?.some((o) => o.url === u)).sort((a, b) => marca.test(b) - marca.test(a)).slice(0, falta));
  }
  const vistas = new Set();
  for (let i = 0; i < BASTAM; i++) for (const u of extra.map((e) => e[i]).filter(Boolean)) {
    if (vistas.has(u) || lidas >= MAX_PAGINAS) continue;
    vistas.add(u);
    lidas++;
    const html = await site.ler(u);
    const a = html && lerProduto(loja, html, u);
    if (a) artigos.set(a.id, a);
    if (a?.codigo !== undefined) codigos[a.id] = a.codigo;
  }
  // Só o Auchan publica o código de barras. Primeiro os produtos do catálogo; os que faltarem ficam para as leituras seguintes.
  if (loja === "auchan") try {
    const doCatalogo = new Set(ofertas().map((o) => o.url));
    const faltam = [...artigos.values()].filter((a) => a.url && !(a.id in codigos)).sort((a, b) => doCatalogo.has(b.url) - doCatalogo.has(a.url));
    for (const a of faltam.slice(0, MAX_CODIGOS)) codigos[a.id] = lerProduto(loja, (await site.ler(a.url)) ?? "", a.url)?.codigo ?? "";
    console.log(`auchan: ${Object.values(codigos).filter(Boolean).length} códigos de barras, faltam ver ${Math.max(0, faltam.length - MAX_CODIGOS)} artigos`);
  } catch (e) { console.log(`::warning::códigos de barras: ${e.message}`); } // os preços já lidos não se perdem
  console.log(`${loja}: ${paginas.size} corredores, ${vistas.size} artigos à parte, ${artigos.size} artigos lidos`);
  return { ofertas: ofertas(), artigos: [...artigos.values()].map(criarArtigo).filter(Boolean) };
}

const antes = async (f) => JSON.parse(await readFile(`${pasta}/${f}`, "utf8").catch(() => "null"));
const antigo = await antes("precos.json");
const antigos = await antes("artigos.json");
const lojas = {};
const partes = await Promise.all(Object.entries(LOJAS).map(async ([loja, c]) => {
  try {
    const lido = await lerLoja(loja, c);
    const { ofertas } = lido;
    if (ofertas.length < 200) throw new Error(`só ${ofertas.length} preços: a página deve ter mudado`);
    lojas[loja] = { lido: new Date().toISOString(), ok: true };
    return lido;
  } catch (e) {
    // Mantém os últimos preços bons, com a data em que foram lidos.
    console.log(`::warning::${loja}: ${e.message}`);
    lojas[loja] = { lido: antigo?.lojas?.[loja]?.lido ?? null, ok: false };
    const da = (l) => (l ?? []).filter((o) => o.loja === loja);
    return { ofertas: da(antigo?.ofertas), artigos: da(antigos?.artigos) };
  }
}));
const { ofertas, fora } = escolher(partes.flatMap((p) => p.ofertas), produtos);
for (const o of fora) console.log(`fora (preço estranho): ${o.loja} ${o.produto_id} ${o.nome} ${o.preco_imediato ?? o.preco_normal}`);
const gerado = new Date().toISOString();
const artigos = partes.flatMap((p) => p.artigos);
await writeFile(saida, JSON.stringify({ versao: 1, gerado, lojas, ofertas }));
await writeFile(`${pasta}/artigos.json`, JSON.stringify({ versao: 1, gerado, artigos }));
await writeFile(`${pasta}/codigos.json`, JSON.stringify({ versao: 1, auchan: codigos }));
console.log(`${ofertas.length} ofertas, ${artigos.length} artigos`);
if (!Object.values(lojas).some((l) => l.ok)) process.exitCode = 1;
