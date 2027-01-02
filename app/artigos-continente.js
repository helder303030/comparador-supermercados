// Todos os artigos do Continente que a pessoa já trouxe com o atalho, para se encontrarem pelo nome como os das outras
// lojas, mesmo sem produto no catálogo. São muitos: ficam fora do estado da app (que se grava a cada toque) e, no
// Firestore, em poucos blocos. O índice diz que blocos mudaram, para se lerem só esses.
import { MAIS } from "../motor/regras-mais.js";
import { alterar, estado, gravarOferta, recalcular } from "./estado.js";
import { hoje, semAcentos } from "./util.js";
import { criarArtigo, ofertasRevistas } from "../motor/ofertas-lidas.js";

const CACHE = "precos-lidos";
const FICHEIRO = "./artigos-continente.json";
const BLOCOS = 32;
const SITE = "https://www.continente.pt/";
const blocoDe = (id) => `b${[...id].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % BLOCOS, 7)}`;

let mapa = new Map(); // número do artigo → [nome, marca, preço, embalagem, a peso, endereço, imagem, dia, setor]
let lidos = {}; // bloco → carimbo do que já se leu
let porEnviar = new Set();
let codigos = new Map(); // código de barras → número do artigo (null: a pessoa disse que não é)
let codigosPorEnviar = new Set();
let prontos = null;
let aAbrir = null;
let ligacao = () => null; // só depois de iniciarArtigosContinente
/** Muda sempre que há artigos novos: quem guarda contas feitas com eles sabe que tem de as refazer. */
export let carimbo = "";

const mudou = () => { carimbo = `${mapa.size}-${Date.now()}`; prontos = null; };
async function gravar() {
  try {
    await (await caches.open(CACHE)).put(FICHEIRO, new Response(JSON.stringify({ artigos: Object.fromEntries(mapa), lidos, porEnviar: [...porEnviar], codigos: Object.fromEntries(codigos), codigosPorEnviar: [...codigosPorEnviar], carimbo })));
  } catch { /* sem espaço: ficam no servidor */ }
}
/** Os que já estavam neste telemóvel. */
export const abrir = () => (aAbrir ??= (async () => {
  try {
    const d = await (await (await caches.open(CACHE)).match(FICHEIRO))?.json();
    if (!d?.artigos) return;
    mapa = new Map(Object.entries(d.artigos));
    lidos = d.lidos ?? {};
    porEnviar = new Set(d.porEnviar ?? []);
    codigos = new Map(Object.entries(d.codigos ?? {}));
    codigosPorEnviar = new Set(d.codigosPorEnviar ?? []);
    carimbo = d.carimbo ?? "";
    prontos = null;
  } catch { /* primeira vez */ }
})());

const noSite = (u) => (u ? (u.startsWith("https://") ? u : SITE + u) : null);
const curto = (u) => (u ? String(u).replace(SITE, "") : null);
/** Com a mesma forma dos artigos lidos das outras lojas. */
export function artigosDoAtalho() {
  return (prontos ??= [...mapa].filter(([, a]) => Array.isArray(a) && a[0] && a[2] > 0).map(([id, [nome, marca, preco, embalagem, peso, url, imagem, lido, setor]]) => ({
    loja: "continente", id, nome: String(nome), marca: String(marca ?? ""), preco_normal: preco, preco_imediato: null, embalagem: embalagem ?? {}, a_peso: !!peso, esgotado: false, url: noSite(url), imagem: noSite(imagem), codigo: null, lido, setor: setor ?? null, ...(setor === "animais" && { animais: true }) })));
}
/** Códigos que se sabem: os confirmados aqui e os que se leram na Loja, na Lista ou no Catálogo com um artigo do Continente. */
const memo = { de: null, codigos: null, por: null };
function mapaDosCodigos() {
  const lidosNaLoja = estado?.db.codigos;
  if (memo.de !== lidosNaLoja || memo.codigos !== codigos || memo.n !== carimbo) {
    const por = new Map();
    for (const c of lidosNaLoja ?? []) {
      const id = /^(?:corr-)?(?:auto|art)-continente-(\d+)(?:-|$)/.exec(c.em?.continente?.id ?? "")?.[1];
      if (id && /^\d{8,14}$/.test(c.id)) por.set(c.id, id);
    }
    for (const [c, id] of codigos) if (id) por.set(c, id); else por.delete(c);
    Object.assign(memo, { de: lidosNaLoja, codigos, n: carimbo, por });
  }
  return memo.por;
}
/** Número do artigo → códigos, para mostrar muitos de uma vez. */
export function todosOsCodigos() {
  const r = new Map();
  for (const [c, id] of mapaDosCodigos()) r.set(id, [...(r.get(id) ?? []), c]);
  return r;
}
/** O artigo do Continente com este código de barras, ou null. */
export const artigoComCodigo = (codigo) => { const id = mapaDosCodigos().get(codigo); return (id && artigosDoAtalho().find((a) => a.id === id)) || null; };
/** Liga um código a um artigo; com `id` a null, desliga-o. */
export async function ligarCodigo(codigo, id) {
  await abrir();
  codigos.set(codigo, id);
  codigosPorEnviar.add(codigo);
  mudou();
  recalcular();
  await gravar();
  enviar();
}
/** Para a cópia de segurança. */
export async function copiaContinente() {
  await abrir();
  return { artigos: Object.fromEntries(mapa), codigos: Object.fromEntries(codigos) };
}
/** Junta o que vem de uma cópia de segurança: fica sempre o preço mais recente. */
export async function juntarCopia(d) {
  await abrir();
  for (const [id, a] of Object.entries(d?.artigos ?? {})) if (/^\d{1,20}$/.test(id) && Array.isArray(a) && a[0] && a[2] > 0 && !(mapa.get(id)?.[7] >= a[7])) { mapa.set(id, a); porEnviar.add(id); }
  for (const [c, id] of Object.entries(d?.codigos ?? {})) if (/^\d{8,14}$/.test(c) && id && !codigos.has(c)) { codigos.set(c, String(id)); codigosPorEnviar.add(c); }
  mudou();
  recalcular();
  await gravar();
  enviar();
}
/** Só artigos com página no site: são os que têm número certo. */
export const temNumero = (a) => /^\d{1,20}$/.test(a?.id ?? "") && !!a.endereco;

/** Guarda os que vieram do atalho. Devolve quantos são. */
export async function guardarArtigos(artigos, dia = hoje()) {
  await abrir();
  let n = 0;
  for (const a of artigos.filter(temNumero)) {
    if (mapa.get(a.id)?.[7] > dia) continue;
    const x = criarArtigo(a);
    if (!x) continue;
    const imagem = curto(a.imagem) ?? mapa.get(a.id)?.[6] ?? null;
    mapa.set(a.id, [x.nome, x.marca, x.preco_imediato ?? x.preco_normal, x.embalagem, x.a_peso ? 1 : 0, curto(a.endereco), imagem, dia, a.setor ?? null]);
    porEnviar.add(a.id);
    n++;
  }
  if (!n) return 0;
  mudou();
  recalcular();
  await gravar();
  enviar();
  return n;
}

// Quando a app aprende a reconhecer mais artigos: versão do catálogo em que mudou e os produtos a rever.
const REVER = {
  8: ["queijo-curado", "queijo-fatiado", "queijo-ilha"],
  9: ["pao-forma", "pao-rustico", "pao-de-cereais", "pao-integral", "pao-de-centeio", "pao-de-hamburguer", "pao-de-cachorro", "pao-de-leite", "broa-de-milho"],
  10: ["fiambre", "fiambre-de-peru", "cubos-de-fiambre", "chourico", "chouricao", "presunto", "mortadela", "salame", "paio", "mini-pizzas", "pizza-de-fiambre-e-cogumelos", "pizza-de-queijo", "pizza-de-pepperoni"],
  11: [...Object.keys(MAIS), "massa", "pao-rustico", "pao-de-forma-brioche", "noodles-de-galinha"],
  12: ["pasta-dentes"],
  13: [...Object.keys(MAIS), "massa", "ovos", "carne-picada", "salsicha-fresca", "vitelao-pa-e-acem", "noodles-de-galinha", "queijo-curado", "queijo-cabra", "queijo-azul", "queijo-ralado"],
};
/** O catálogo tem de já ter os produtos novos. */
const CATALOGO = 12;
/** Ligações erradas que a app fez (página de massa, 02/01/2027): saem do produto, e o artigo fica na mesma nos do Continente. */
const ERRADAS = [["pasta-dentes", /^(massa|quadradinhos|pasta (al|do dia)\b|noodles|sandes|wrap)|\bpot\b/], ["massa", /bolonhesa|curgete|parmesana|com molho|folhad|quebrad|tenra|pizza|polir|limpeza|tinta de choco/], ["pao-rustico", /brioche/],
  // Da lista que o utilizador copiou em 02/01/2027.
  ["massa-fresca", /confia|bolonhesa|iglo/], ["pescada", /^massa/], ["arroz-integral", /^massa/], ["noodles", /arroz integral/], ["cha", /novilho/], ["bolachas-marinheiras", /queijo/], ["bombons", /bovino/],
  ["peixe-panado", /porco/], ["batatas", /gratin/], ["kefir", /queijo/], ["claras", /proteina|zumub/], ["polpa-de-tomate-com-cebola-e-alho", /bolacha/], ["molho-pesto", /^pasta/], ["nachos", /pickers/],
  ["nuggets-de-frango", /pickers/], ["costeletas-de-porco", /peru/], ["empadas", /empadao/], ["rolinhos-primavera", /folhado/], ["quinoa", /massa/], ["baguete", /rabanada/], ["aperitivos", /burgo de arias/], ["picanha", /borrego/],
  ["queijo-creme", /fundid|cottage|boursin|camembert|ovelha|de mistura|kefir/], ["queijo-curado", /para barrar/], ["queijo-brie", /fundid/], ["queijo-fresco", /boursin/], ["queijo-flamengo-inteiro", /fundid/],
  ["queijo-fundido", /pickers|^queijo fresco/], ["queijo-pedaco", /babybel/], ["queijo-cabra", /creme de chevre/]];
/** `setor`: a secção de onde o artigo veio, para não deixar hambúrgueres frescos nos congelados. */
export const ligacaoErrada = (o, setor) => o.id.startsWith("auto-continente-") && (ERRADAS.some(([id, r]) => o.produto_id === id && r.test(semAcentos(o.nome ?? "")))
  || (o.produto_id === "hamburgueres-congelados" && !!setor && setor !== "congelados" && !/congel|iglo/i.test(o.nome ?? "")));
/** Os que já cá estavam só pelo nome passam a contar no seu produto, sem a pessoa ter de os trazer outra vez. Uma só vez. */
export async function reverArtigos() {
  await abrir();
  const d = estado.db.definicoes;
  const ultima = Math.max(...Object.keys(REVER));
  const faltam = Object.entries(REVER).filter(([v]) => v > (d.continente_revisto ?? 0)).flatMap(([, ids]) => ids);
  if (!mapa.size || !faltam.length || (d.catalogo_versao ?? 1) < CATALOGO) return;
  const ja = new Set(estado.db.ofertas.map((o) => o.id));
  const novas = ofertasRevistas(artigosDoAtalho(), faltam, new Map(estado.db.produtos.map((p) => [p.id, p]))).filter((o) => !ja.has(o.id));
  const errada = (o) => ligacaoErrada(o, mapa.get(/^auto-continente-(\d+)-/.exec(o.id)?.[1])?.[8]);
  const erradas = estado.db.ofertas.some(errada);
  alterar((e) => {
    if (erradas) e.db.ofertas = e.db.ofertas.filter((o) => !errada(o));
    novas.forEach((o) => gravarOferta(e, o, { soSeMudou: true }));
    e.db.definicoes.continente_revisto = ultima;
  });
}

async function enviar() {
  const l = ligacao();
  if (!l || !(porEnviar.size || codigosPorEnviar.size)) return;
  const ids = [...porEnviar].filter((id) => mapa.has(id));
  const cs = [...codigosPorEnviar];
  const blocos = {};
  for (const id of ids) ((blocos[blocoDe(id)] ??= {}).artigos ??= {})[id] = mapa.get(id);
  for (const c of cs) ((blocos[blocoDe(c)] ??= {}).codigos ??= {})[c] = codigos.get(c);
  const lote = l.fb.writeBatch(l.bd);
  const agora = Date.now();
  // Junta ao que lá está: o que o outro telemóvel tiver trazido fica.
  for (const [b, x] of Object.entries(blocos)) lote.set(l.fb.doc(l.bd, "continente", b), x, { merge: true });
  lote.set(l.fb.doc(l.bd, "continente", "indice"), Object.fromEntries(Object.keys(blocos).map((b) => [b, agora])), { merge: true });
  try {
    await lote.commit();
    ids.forEach((id) => porEnviar.delete(id));
    cs.forEach((c) => codigosPorEnviar.delete(c));
    await gravar();
  } catch (e) { console.error("Artigos do Continente por enviar", e); } // tenta-se na próxima ligação
}

/** Lê um bloco uma vez, já com o que está no servidor. */
const lerBloco = (l, b) => new Promise((fim) => {
  let parar = () => {};
  const acabar = (d) => { clearTimeout(relogio); setTimeout(() => parar()); fim(d); };
  const relogio = setTimeout(acabar, 15000, null);
  parar = l.fb.onSnapshot(l.fb.doc(l.bd, "continente", b), { includeMetadataChanges: true }, (s) => { if (!s.metadata.fromCache) acabar(s.data() ?? null); }, () => acabar(null));
});
let aReceber = Promise.resolve();
async function receberIndice(l, indice) {
  const novos = Object.entries(indice ?? {}).filter(([b, c]) => /^b\d+$/.test(b) && lidos[b] !== c);
  if (!novos.length) return;
  let mais = false;
  await Promise.all(novos.map(async ([b, c]) => {
    const d = await lerBloco(l, b);
    if (!d) return;
    for (const [c, id] of Object.entries(d.codigos ?? {})) if (!codigosPorEnviar.has(c) && codigos.get(c) !== id) { codigos.set(c, id); mais = true; }
    for (const [id, a] of Object.entries(d.artigos ?? {})) {
      const meu = mapa.get(id);
      if (!Array.isArray(a) || porEnviar.has(id) || (meu && (meu[7] > a[7] || JSON.stringify(meu) === JSON.stringify(a)))) continue;
      mapa.set(id, a);
      mais = true;
    }
    lidos[b] = c;
  }));
  if (mais) { mudou(); recalcular(); }
  await gravar();
}
let deixar = null;
/** `nuvem.js` vem de fora, para os testes das contas não precisarem da rede. */
export async function iniciarArtigosContinente({ aoMudarNuvem, nuvem, ligacao: dar }) {
  ligacao = dar;
  await abrir();
  const ver = () => {
    const l = nuvem.fase === "ligado" ? ligacao() : null;
    if (!l) { if (!["ligado", "sem_internet"].includes(nuvem.fase)) { deixar?.(); deixar = null; } return; }
    if (deixar) return;
    // Com os avisos de "já chegou ao servidor": sem eles, o que o outro trouxe enquanto este enviava perdia-se.
    deixar = l.fb.onSnapshot(l.fb.doc(l.bd, "continente", "indice"), { includeMetadataChanges: true }, (s) => {
      if (s.metadata.fromCache || s.metadata.hasPendingWrites) return;
      aReceber = aReceber.then(() => receberIndice(l, s.data())).catch((e) => console.error(e));
    }, (e) => { console.error(e); deixar = null; });
    enviar();
  };
  aoMudarNuvem(ver);
  ver();
}
