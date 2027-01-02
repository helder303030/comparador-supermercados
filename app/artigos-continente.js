// Todos os artigos do Continente que a pessoa já trouxe com o atalho, para se encontrarem pelo nome como os das outras
// lojas, mesmo sem produto no catálogo. São muitos: ficam fora do estado da app (que se grava a cada toque) e, no
// Firestore, em poucos blocos. O índice diz que blocos mudaram, para se lerem só esses.
import { MAIS } from "../motor/regras-mais.js";
import { alterar, estado, recalcular } from "./estado.js";
import { hoje, semAcentos } from "./util.js";
import { criarArtigo, escolher, lerConteudo, ofertasDosArtigos, produtosDoArtigo } from "../motor/ofertas-lidas.js";
import { combina } from "../motor/setores.js";

const CACHE = "precos-lidos";
const FICHEIRO = "./artigos-continente.json";
const BLOCOS = 32;
const SITE = "https://www.continente.pt/";
const blocoDe = (id) => `b${[...id].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % BLOCOS, 7)}`;

let mapa = new Map(); // número do artigo → [nome, marca, preço, embalagem, a peso, endereço, imagem, dia, setor, { dia: preço antigo }]; a peso: 0, 1 ou o peso médio de uma peça
let lidos = {}; // bloco → carimbo do que já se leu
let porEnviar = new Set();
let ligas = new Map(); // número do artigo → [[produto, variante]], só neste telemóvel
let ligasDe = null;
let versaoLigas = 0;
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
    await (await caches.open(CACHE)).put(FICHEIRO, new Response(JSON.stringify({ artigos: Object.fromEntries(mapa), lidos, porEnviar: [...porEnviar], codigos: Object.fromEntries(codigos), codigosPorEnviar: [...codigosPorEnviar], carimbo, ligas: Object.fromEntries(ligas), ligasDe })));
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
    ligas = new Map(Object.entries(d.ligas ?? {}));
    ligasDe = d.ligasDe ?? null;
    prontos = null;
  } catch { /* primeira vez */ }
})());

const noSite = (u) => (u ? (u.startsWith("https://") ? u : SITE + u) : null);
const curto = (u) => (u ? String(u).replace(SITE, "") : null);
/** Com a mesma forma dos artigos lidos das outras lojas. */
export function artigosDoAtalho() {
  return (prontos ??= [...mapa].filter(([, a]) => Array.isArray(a) && a[0] && a[2] > 0).map(([id, [nome, marca, preco, embalagem, peso, url, imagem, lido, setor, antigos]]) => ({
    loja: "continente", id, nome: String(nome), marca: String(marca ?? ""), preco_normal: preco, preco_imediato: null, embalagem: embalagem ?? {}, a_peso: !!peso, ...(peso && peso !== 1 && { peca: peso }), ...(antigos && { antigos }), esgotado: false, url: noSite(url), imagem: noSite(imagem), codigo: null, lido, setor: setor ?? null, ...(setor === "animais" && { animais: true }) })));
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

/** Os últimos 10 preços diferentes, com o dia em que se viram. */
const comAntigo = (a, dia, preco) => { const r = [...a]; r[8] ??= null; r[9] = Object.fromEntries(Object.entries({ ...a[9], [dia]: preco }).sort(([x], [y]) => (x < y ? -1 : 1)).slice(-10)); return r; };
/** Guarda os que vieram do atalho. Devolve quantos são. */
export async function guardarArtigos(artigos, dia = hoje()) {
  await abrir();
  let n = 0;
  for (const a of artigos.filter(temNumero)) {
    if (mapa.get(a.id)?.[7] > dia) continue;
    const x = criarArtigo(a);
    if (!x) continue;
    const imagem = curto(a.imagem) ?? mapa.get(a.id)?.[6] ?? null;
    const antes = mapa.get(a.id);
    const preco = x.preco_imediato ?? x.preco_normal;
    let novo = [x.nome, x.marca, preco, x.embalagem, x.a_peso ? lerConteudo(a)?.peca || 1 : 0, curto(a.endereco), imagem, dia, a.setor ?? null];
    if (antes?.[9]) novo[9] = antes[9];
    if (antes && antes[2] !== preco && antes[7] < dia) novo = comAntigo(novo, antes[7], antes[2]);
    if (antes?.[0] !== x.nome || (antes?.[8] ?? null) !== (a.setor ?? null)) ligas.delete(a.id);
    mapa.set(a.id, novo);
    porEnviar.add(a.id);
    n++;
  }
  if (!n) return 0;
  mudou();
  recalcular();
  await gravar();
  enviar();
  ligarArtigos();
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
  14: Object.keys(MAIS),
  15: ["pota", "tentaculos-de-pota", "tiras-e-cubos-de-pota", "achocolatado-em-po", "cacau-em-po", "bebida-chocolate-em-po", "massa-de-pimentao", "temperos"],
  16: ["lasanha", "queijo-fatiado", "pimentos-padron", "creme-balsamico", "peito-de-peru", "alcachofras", "gelo", "caviar", "gasosa", "soja-texturizada", "pure-instantaneo", "requeijao-cremoso", "lulas-recheadas", "refeicao-bebe", "alcool-e-agua-oxigenada", "queijo-fondue", "cones-para-gelado", "carne-mista-para-grelhar"],
  17: ["cafe-em-capsulas", "capsulas-de-outras-bebidas", "capsulas-nespresso", "capsulas-dolce-gusto", "capsulas-dolce-gusto-neo", "capsulas-delta-q", "capsulas-tassimo", "pastilhas-de-cafe", "outras-capsulas-dolce-gusto", "outras-capsulas-dolce-gusto-neo", "outras-capsulas-nespresso", "outras-capsulas-delta-q"],
};
/** O catálogo tem de já ter os produtos novos. */
const CATALOGO = 16;
/** Ligações erradas que a app fez (página de massa, 02/01/2027): saem do produto, e o artigo fica na mesma nos do Continente. */
const ERRADAS = [["pasta-dentes", /^(massa|quadradinhos|pasta (al|do dia)\b|noodles|sandes|wrap)|\bpot\b/], ["massa", /bolonhesa|curgete|parmesana|com molho|folhad|quebrad|tenra|pizza|polir|limpeza|tinta de choco/], ["pao-rustico", /brioche/],
  // Da lista que o utilizador copiou em 02/01/2027.
  ["massa-fresca", /confia|bolonhesa|iglo/], ["pescada", /^massa/], ["arroz-integral", /^massa/], ["noodles", /arroz integral/], ["cha", /novilho/], ["bolachas-marinheiras", /queijo/], ["bombons", /bovino/],
  ["peixe-panado", /porco/], ["batatas", /gratin/], ["kefir", /queijo/], ["claras", /proteina|zumub/], ["polpa-de-tomate-com-cebola-e-alho", /bolacha/], ["molho-pesto", /^pasta/], ["nachos", /pickers/],
  ["nuggets-de-frango", /pickers/], ["costeletas-de-porco", /peru/], ["empadas", /empadao/], ["rolinhos-primavera", /folhado/], ["quinoa", /massa/], ["baguete", /rabanada/], ["aperitivos", /burgo de arias/], ["picanha", /borrego/],
  ["queijo-creme", /fundid|cottage|boursin|camembert|ovelha|de mistura|kefir/], ["queijo-curado", /para barrar/], ["queijo-brie", /fundid/], ["queijo-fresco", /boursin/], ["queijo-flamengo-inteiro", /fundid/],
  ["queijo-fundido", /pickers|^queijo fresco/], ["queijo-pedaco", /babybel/], ["queijo-cabra", /creme de chevre/],
  // Do documento de 02/01/2027, com quase todos os artigos do Continente.
  ["detergente-roupa", /garoupa|descalcific/], ["oleo", /cabelo|barba|rosto|pele|bebe|johnson|corp/], ["azeite-virgem-extra", /^(?!azeite|aceite)|aroma/], ["bacalhau", /em azeite|cozinha continente/], ["natas-vegetais", /banho|pente/],
  ["natas", /natas do ceu/], ["agua-micelar", /^creme de banho/], ["pasta-dentes", /^(bolacha|pasta (cabelo|100%|de (amendoa|avela|caju))|baguete|tamara)/], ["bloco-sanitario", /violife/], ["pescada", /^(hamburguer|ovas|mimos|palitos|peskitos|nuggets|redondos|refeicao)/],
  ["bananas", /dunkin/], ["pistachios", /dunkin/], ["tarte", /dunkin/], ["toalhitas", /nodoas|fralda|detergente|depilat|auto|tablier|limpa|desengord|multiusos|vidros/], ["limpa-vidros", /auto|redex/], ["champo", /auto|alcatifa|^escova/],
  ["especiarias", /^caril de grao|para gin|latte/], ["cebola-congelada", /frasco|biolog/], ["couve-flor-congelada", /biolog/], ["cereais-de-chocolate", /^(bolacha|bombo|iogurte|tablete|corac|pepitas)/], ["iogurte-vegetal", /^especialidade/],
  ["sumos", /^(ananas|pedacos)/], ["cafe-frio", /^bebida (cereais|vegetal)/], ["bolachas-marinheiras", /mexilh/], ["bolachas-sortido", /cristaliz/], ["arroz-integral", /^(bebida|farinha|camarao)/], ["alho-moido", /^(azeitona|salpicao)/],
  ["ameixa-seca", /^saqueta/], ["tamaras-sem-caroco", /^(smoothie|snack)/], ["preparado-para-sopa", /frutos do mar/], ["dobrada", /cozinha continente/], ["ervas-frescas", /liquido/], ["papel-higienico-humido", /limpeza/], ["creme-de-barrar", /vegan/],
  ["cappuccino-em-saquetas", /^(caramelo|barras)/], ["caju-natural", /chocolate/], ["esfregoes", /desembaciante/], ["pao-de-forma-brioche", /^farinha/],
  ["ambientador", /difusor|recarga|eletric|loica/], ["batatas", /airfryer|cubos|gomos|gourmet/], ["batatas-fritas", /batata doce/], ["cafe-em-capsulas", /cappuccino|latte|macchiato|dolce gusto|delta q|bellissimo|ginga|nespresso|tassimo|\blor\b|l'or|pastilha|au lait|caramel|avela|baunilha|toffe|whisky|chocolate/], ["capsulas-de-outras-bebidas", /dolce gusto|delta q|nespresso/], ["tostas-pequenas", /^crouton/], ["bolachas-cracker", /cobertura/], ["pota", /^(?!pota)|cubos|pedacos/],
  ["achocolatado-em-po", /^leite/], ["cacau-em-po", /^chocolate/], ["bebida-chocolate-em-po", /^bebida de chocolate/]];
/** `setor`: a secção de onde o artigo veio, para não deixar hambúrgueres frescos nos congelados. */
export const ligacaoErrada = (o, setor) => o.id.startsWith("auto-continente-") && (ERRADAS.some(([id, r]) => o.produto_id === id && r.test(semAcentos(o.nome ?? "")))
  || (o.produto_id === "hamburgueres-congelados" && !!setor && setor !== "congelados" && !/congel|iglo/i.test(o.nome ?? "")));
const VERSAO = Math.max(...Object.keys(REVER).map(Number));
const artigo = (id) => { const a = mapa.get(id); return { id, nome: String(a[0]), url: noSite(a[5]), setor: a[8] ?? null, animais: a[8] === "animais" }; };
/**
 * A que produto pertence cada artigo. São milhares de contas: fazem-se uma vez, aos poucos, e ficam neste telemóvel. Com
 * regras novas fazem-se todas outra vez.
 */
let aLigar = null;
export const ligarArtigos = () => (aLigar ??= (async () => {
  await abrir();
  if (ligasDe !== VERSAO) { ligas = new Map(); ligasDe = VERSAO; }
  let n = 0;
  for (;;) {
    const faltam = [...mapa.keys()].filter((id) => !ligas.has(id) && Array.isArray(mapa.get(id)) && mapa.get(id)[0]);
    if (!faltam.length) break;
    for (const id of faltam) {
      const a = artigo(id);
      ligas.set(id, produtosDoArtigo(a).filter(([p]) => !ligacaoErrada({ id: `auto-continente-${id}-${p}`, produto_id: p, nome: a.nome }, a.setor)));
      if (++n % 20 === 0) await new Promise((f) => setTimeout(f)); // para os botões continuarem a responder
    }
  }
  if (n) { versaoLigas++; await gravar(); recalcular(); }
})().finally(() => { aLigar = null; }));

const feitas = { produtos: null, momento: null, de: "", lista: [], todas: new Map() };
/** Os preços destes artigos para as contas: os mais baratos de cada produto. Não se guardam no estado, que tem pouco espaço. */
export function ofertasDoAtalho() {
  const { produtos } = estado.db;
  const momento = `${carimbo}|${versaoLigas}`;
  if (feitas.produtos === produtos && feitas.momento === momento) return feitas.lista; // chamado por cada linha do ecrã
  Object.assign(feitas, { produtos, momento });
  const de = `${carimbo}|${versaoLigas}|${JSON.stringify(produtos.map((p) => [p.id, p.variantes, p.metrica, p.categoria, p.artigos_fora?.filter((x) => x.startsWith("continente|"))]))}`;
  if (feitas.de !== de) {
    const m = new Map(produtos.map((p) => [p.id, p]));
    const setores = new Map(artigosDoAtalho().map((a) => [a.id, a.setor]));
    const numero = (o) => o.id.split("-")[2];
    const todas = ofertasDosArtigos(artigosDoAtalho(), ligas, m).filter((o) => {
      const p = m.get(o.produto_id);
      const s = setores.get(numero(o));
      return (!s || combina(s, p)) && !p.artigos_fora?.includes(`continente|${numero(o)}`);
    }).map((o) => ({ ...o, automatico: true, avulso: true }));
    Object.assign(feitas, { de, todas: new Map(todas.map((o) => [o.id, o])), lista: escolher(todas, m).ofertas });
  }
  return feitas.lista;
}
/** O preço que este artigo já tem neste produto, mesmo que não seja dos mais baratos. */
export const ofertaDoAtalho = (id) => { ofertasDoAtalho(); return feitas.todas.get(id); };

const MUITOS = 150;
const APERTADO = 3.5e6; // letras: o browser só deixa guardar cerca de 5 milhões
/**
 * Até 02/01/2027, os artigos das páginas grandes ficavam também guardados como preços no estado, um a um, e o espaço da app
 * acabou. Os que já estão nos artigos do Continente, com o mesmo preço ou mais recente, saem de lá: continuam a contar.
 */
let aRever = null;
export const reverArtigos = () => (aRever ??= rever().finally(() => { aRever = null; }));
async function rever() {
  await abrir();
  const errada = (o) => ligacaoErrada(o, mapa.get(/^auto-continente-(\d+)-/.exec(o.id)?.[1])?.[8]);
  await ligarArtigos();
  const d = estado.db.definicoes;
  const nova = mapa.size > 0 && (d.continente_revisto ?? 0) < VERSAO && (d.catalogo_versao ?? 1) >= CATALOGO;
  const sobram = new Set(nova ? estado.db.ofertas.filter(errada).map((o) => o.id) : []);
  const doAtalho = estado.db.ofertas.filter((o) => /^auto-continente-\d+-/.test(o.id) && !o.corrige);
  const repetidas = new Set();
  // Só depois de os artigos já estarem no servidor, para o outro telemóvel não ficar sem eles; com o espaço quase no fim não se espera.
  if (doAtalho.length > MUITOS && (!porEnviar.size || !ligacao() || JSON.stringify(estado).length > APERTADO)) {
    ofertasDoAtalho();
    for (const o of doAtalho) {
      const x = feitas.todas.get(o.id);
      if (!x || (x.variante ?? null) !== (o.variante ?? null) || o.promocao_quantidade || o.preco_imediato || o.antes) continue;
      if (x.data > o.data || (x.data === o.data && x.preco_normal === o.preco_normal && JSON.stringify(x.embalagem) === JSON.stringify(o.embalagem))) repetidas.add(o.id);
    }
  }
  if (!nova && !repetidas.size) return;
  // Os preços antigos destes artigos passam para junto do artigo.
  let mudaram = false;
  for (const h of estado.db.historico) if (repetidas.has(h.oferta_id)) {
    const id = h.oferta_id.split("-")[2];
    const a = mapa.get(id);
    if (h.data < a[7] && h.preco_normal !== a[2] && !a[9]?.[h.data]) { mapa.set(id, comAntigo(a, h.data, h.preco_normal)); porEnviar.add(id); mudaram = true; }
  }
  if (mudaram) { mudou(); await gravar(); enviar(); }
  alterar((e) => {
    e.db.ofertas = e.db.ofertas.filter((o) => !sobram.has(o.id) && !repetidas.has(o.id));
    if (repetidas.size) e.db.historico = e.db.historico.filter((h) => !repetidas.has(h.oferta_id));
    if (nova) e.db.definicoes.continente_revisto = VERSAO;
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
    if (estado.db.ofertas.length > MUITOS) setTimeout(() => reverArtigos().catch((e) => console.error(e)), 1000);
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
      if (meu?.[0] !== a[0] || meu?.[8] !== a[8]) ligas.delete(id);
      mapa.set(id, a);
      mais = true;
    }
    lidos[b] = c;
  }));
  if (mais) { mudou(); recalcular(); }
  await gravar();
  if (mais) ligarArtigos();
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
