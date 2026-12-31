// Lê os preços do Pingo Doce e do Auchan e escreve um ficheiro só com preços de prateleira.
// Uso: node mcp-server/recolher.js pasta  (escreve precos.json, artigos.json, historia.json e folhetos.json, partindo dos que lá estiverem)
// O Continente fica de fora: recusa leituras automáticas, e isso respeita-se.
import { readFile, writeFile } from "node:fs/promises";
import { abrirSite } from "./rede.js";
import { decifrar, lerPagina, lerProduto, REGRA_AUCHAN } from "./sites.js";
import { eConsumivel, LOJAS as SECCOES } from "./codigos.js";
import { lerFolhetos } from "./folhetos.js";
import { reconhecer } from "../motor/regras.js";
import { anotar, comHistoria } from "../motor/historia.js";
import { completarEscorrido, criarArtigo, criarOfertas, escolher } from "../motor/ofertas-lidas.js";

const LOJAS = {
  auchan: { base: "https://www.auchan.pt", mapas: ["/sitemap_0-product.xml", "/sitemap_1-product.xml"], marca: /auchan/, barra: "/" },
  "pingo-doce": { base: "https://www.pingodoce.pt", mapas: ["/home/sitemap_0-product.xml", "/home/sitemap_1-product.xml"], marca: /pingo-doce|nossa|nosso|ultra/, barra: "" },
};
const MAX_PAGINAS = 260; // por loja e por leitura
const MAX_CORREDORES = 850; // todos os outros corredores de supermercado, também três vezes por dia
const DIAS_GUARDADOS = 3; // até quando serve um preço da leitura noturna (codigos.js)
const MAX_FOLHETO = 150; // artigos de folheto que os corredores não mostraram
const BASTAM = 3;        // ofertas por produto + variante que já chegam para comparar
const [pasta] = process.argv.slice(2);
const saida = `${pasta}/precos.json`;
const { produtos: lista } = JSON.parse(await readFile(new URL("../data/db.json", import.meta.url), "utf8"));
const produtos = new Map(lista.map((p) => [p.id, p]));
const hoje = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Lisbon" });
const incertos = new Set(); // lidos sem se saber se estavam em promoção: não entram na memória dos preços
const chave = (x) => `${x.produto_id}|${x.variante ?? ""}`;

async function lerLoja(loja, { base, mapas, marca, barra }) {
  const site = await abrirSite(base);
  const candidatos = new Map(); // produto + variante → endereços
  const porCorredor = new Map(); // corredor de supermercado → quantos artigos tem
  const corredor = (u) => u.replace(loja === "auchan" ? /\/[^/]+\/\d+\.html$/ : /\/[^/]+\.html$/, "") + barra;
  for (const m of mapas) {
    const xml = await site.ler(base + m);
    for (const [, u] of (xml ?? "").matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)) {
      const url = decifrar(u);
      if (!/\.html$/.test(url)) continue;
      if (eConsumivel(url, SECCOES[loja])) porCorredor.set(corredor(url), (porCorredor.get(corredor(url)) ?? 0) + 1);
      for (const r of reconhecer(url)) candidatos.set(chave(r), [...(candidatos.get(chave(r)) ?? []), url]);
    }
  }
  if (!candidatos.size) throw new Error("o mapa do site veio vazio");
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
  const ofertas = () => [...artigos.values()].flatMap((a) => criarOfertas(a, produtos, a.lido?.slice(0, 10) ?? hoje));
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
  }
  // Os outros corredores, dos maiores para os mais pequenos: cada página traz até 24 preços de uma vez.
  const outros = [...porCorredor].filter(([u, n]) => n > 2 && !paginas.has(u)).sort((a, b) => b[1] - a[1]).slice(0, MAX_CORREDORES);
  try {
    for (const [u] of outros) for (const a of lerPagina(loja, (await site.ler(u)) ?? "")) if (!artigos.has(a.id)) artigos.set(a.id, a);
  } catch (e) { console.log(`::warning::${loja}, outros corredores: ${e.message}`); }
  const noite = JSON.parse(await readFile(`${pasta}/estado-${loja}.json`, "utf8").catch(() => "{}"));
  // Folhetos: o que lá está e ainda não se leu agora lê-se já, porque é o que está em promoção.
  let folhetos = null;
  try {
    const f = await lerFolhetos(loja, site, hoje);
    folhetos = f.folhetos;
    for (const a of f.artigos) if (!artigos.has(a.id) && eConsumivel(a.url, SECCOES[loja])) artigos.set(a.id, a);
    const faltam = [...new Set(folhetos.flatMap((x) => x.artigos ?? []))].filter((id) => !artigos.has(id) && noite[id]?.url).slice(0, MAX_FOLHETO);
    for (const id of faltam) {
      const html = await site.ler(noite[id].url);
      const a = html && lerProduto(loja, html, noite[id].url);
      if (a) artigos.set(a.id, a);
    }
    console.log(`${loja}: ${folhetos.length} folhetos, ${faltam.length} artigos lidos à parte`);
  } catch (e) { console.log(`::warning::${loja}, folhetos: ${e.message}`); }
  // Os corredores só mostram os primeiros artigos. Os outros do catálogo vêm da leitura noturna.
  const velho = new Date(Date.now() - DIAS_GUARDADOS * 864e5).toISOString().slice(0, 10);
  for (const a of Object.values(noite)) if (a.nome && a.lido > velho && !artigos.has(a.id) && reconhecer(a.url).length) {
    const incerto = loja === "auchan" && a.regra !== REGRA_AUCHAN;
    if (incerto) incertos.add(`${loja}|${a.id}`);
    artigos.set(a.id, { ...a, loja, ...(incerto && { preco_normal: null }) });
  }
  console.log(`${loja}: ${paginas.size} + ${outros.length} corredores, ${vistas.size} artigos à parte, ${artigos.size} artigos lidos`);
  return { folhetos, ofertas: ofertas(), artigos: [...artigos.values()].map(criarArtigo).filter(Boolean) };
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
const { ofertas, fora } = escolher(completarEscorrido(partes.flatMap((p) => p.ofertas), lista), produtos);
for (const o of fora) console.log(`fora (preço estranho): ${o.loja} ${o.produto_id} ${o.nome} ${o.preco_imediato ?? o.preco_normal}`);
const gerado = new Date().toISOString();
const artigos = partes.flatMap((p) => p.artigos);
// Só entra na memória o que foi mesmo lido agora.
const historia = anotar(await antes("historia.json"), artigos.filter((a) => lojas[a.loja].ok && !(a.lido < hoje) && !incertos.has(`${a.loja}|${a.id}`)), hoje);
await writeFile(`${pasta}/historia.json`, JSON.stringify(historia));
await writeFile(saida, JSON.stringify({ versao: 1, gerado, lojas, ofertas: comHistoria(ofertas, historia, hoje) }));
await writeFile(`${pasta}/artigos.json`, JSON.stringify({ versao: 1, gerado, artigos }));
// Se os folhetos de uma loja não se conseguiram ler, ficam os últimos que ainda estão em vigor.
const folhetosAntes = (await antes("folhetos.json"))?.folhetos ?? [];
const folhetos = Object.keys(LOJAS).flatMap((loja, i) => partes[i].folhetos ?? folhetosAntes.filter((f) => f.loja === loja && f.fim >= hoje));
await writeFile(`${pasta}/folhetos.json`, JSON.stringify({ versao: 1, gerado, folhetos }));
console.log(`${ofertas.length} ofertas, ${artigos.length} artigos, ${folhetos.length} folhetos`);
if (!Object.values(lojas).some((l) => l.ok)) process.exitCode = 1;
