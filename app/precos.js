// Preços lidos dos sites várias vezes por dia (ramo "precos" do repositório). São só preços de prateleira:
// ficam neste aparelho e não entram na sincronização nem nos backups.
import { estado, recalcular } from "./estado.js";
import { hoje, semAcentos } from "./util.js";
import { eIlha, naRegiao, artigosDoCodigo, completarEscorrido, lojaDaMarcaPropria, chaveArtigo, comPrecoVisto, eProprio, escolherVencedor, juntarPrecos, lojasDoItem, marcaDoItem, marcaServe, ofertasDaMarca, completarJuntos, ofertasParecidasAosPoucos, ofertasPorNome, packsDe, podeNaLoja, prepararNomes, tamanhoDoItem, unidadeValida } from "../motor/index.js";
import { lerOpenFoodFacts } from "./leitura.js";
import { abrir as abrirContinente, artigoComCodigo, artigosDoAtalho, carimbo, ofertasDoAtalho, todosOsCodigos } from "./artigos-continente.js";

const BASE = "https://raw.githubusercontent.com/helder303030/comparador-supermercados/precos/";
const BASE_ARTIGOS = "https://raw.githubusercontent.com/helder303030/comparador-supermercados/codigos/"; // todos os artigos, lidos de noite
const CACHE = "precos-lidos";
export const lidos = { gerado: null, lojas: {}, ofertas: [], artigos: null, regioes: null, fase: "nada" };
let emCurso = null;
let ultima = 0;

async function guardado(nome, base = BASE) {
  try { return await (await (await caches.open(CACHE)).match(base + nome))?.json() ?? null; } catch { return null; }
}
async function pedir(nome, base = BASE, limite = 15000) {
  const r = await fetch(base + nome, { cache: "no-cache", signal: AbortSignal.timeout(limite) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const copia = r.clone();
  const dados = await r.json();
  try { await (await caches.open(CACHE)).put(base + nome, copia); } catch { /* sem espaço: usa-se só agora */ }
  return dados;
}
/** O ChatGPT dá as imagens do Continente noutro endereço, que não abre: a mesma imagem abre no site deles. */
const noSite = (u) => String(u ?? "").replace("https://bdvs-prd.my.commercecloud.salesforce.com/", "https://www.continente.pt/");
/** Só imagens das lojas. */
export const imagemSegura = (u) => (/^https:\/\/(static\.pingodoce\.pt|www\.auchan\.pt|www\.continente\.pt)\//.test(noSite(u)) ? noSite(u) : null);
function usar(d) {
  if (!Array.isArray(d?.ofertas) || d.gerado === lidos.gerado) return;
  Object.assign(lidos, { gerado: d.gerado, lojas: d.lojas ?? {}, ofertas: d.ofertas.map((o) => ({ ...o, automatico: true, imagem: imagemSegura(o.imagem) })) });
  recalcular();
}
const regiaoAtual = () => estado?.db.definicoes.regiao;
/** Preços dos folhetos da Madeira e dos Açores: só se descarregam a quem escolheu uma dessas regiões. */
let aLerRegioes = false;
let tentouRegioes = 0;
export async function carregarRegioes() {
  if (aLerRegioes || !eIlha(regiaoAtual()) || (lidos.regioes && lidos.regioesDe === lidos.gerado) || Date.now() - tentouRegioes < 60000) return;
  aLerRegioes = true;
  tentouRegioes = Date.now();
  try {
    const d = await pedir("regioes.json").catch(() => guardado("regioes.json"));
    if (!Array.isArray(d?.folhetos)) return;
    Object.assign(lidos, { regioes: d.folhetos, regioesDe: lidos.gerado, todos: null });
    esquecerProprias();
    recalcular();
  } finally { aLerRegioes = false; }
}
/** Vai buscar os preços mais recentes (no máximo de minuto a minuto). */
export function refrescarPrecos() {
  if (emCurso || Date.now() - ultima < 60000) return emCurso ?? Promise.resolve();
  lidos.fase = "a_ler";
  emCurso = pedir("precos.json").then((d) => { lidos.fase = "ok"; ultima = Date.now(); usar(d); }, () => { lidos.fase = "falhou"; })
    .finally(() => { emCurso = null; });
  return emCurso;
}
let ligacaoPronta = async () => {};
/** `esperar`: promessa de que já há ligação aos outros telemóveis, para os ficheiros grandes não a atrasarem. */
export async function iniciarPrecos(esperar) {
  if (esperar) ligacaoPronta = esperar;
  await abrirContinente();
  nome.guardada = await guardado("proprias.json", "./");
  usar(await guardado("precos.json"));
  await refrescarPrecos();
}
/** Todos os artigos lidos, para a procura por nome. Só se descarregam quando são precisos. */
export async function carregarArtigos() {
  if (lidos.artigos && lidos.artigos.gerado === lidos.gerado) return;
  let d;
  try { d = await pedir("artigos.json"); } catch (e) { d = lidos.artigos ?? await guardado("artigos.json"); if (!d) throw e; }
  lidos.artigos = { gerado: d.gerado, artigos: d.artigos.map((a) => ({ ...a, imagem: imagemSegura(a.imagem) })) };
  lidos.todos = null;
}
/** Folhetos em vigor, com a região e os artigos que se conseguem ler. */
export async function carregarFolhetos() {
  const d = await pedir("folhetos.json").catch(() => guardado("folhetos.json"));
  return Array.isArray(d?.folhetos) ? d.folhetos : null;
}
const lidosEm = {}; // loja → quando se foram buscar
const nomes = {}; // loja → artigos da leitura noturna
const HORAS_NOMES = 12;
/**
 * Todos os artigos de supermercado do Auchan e do Pingo Doce, para se encontrarem pelo nome. É um ficheiro grande: só se
 * descarrega ao procurar, no máximo de 12 em 12 horas. Sem ele, procura-se nos artigos dos corredores.
 */
export async function carregarNomes(lojas = ["auchan", "pingo-doce"]) {
  let novos = false;
  await Promise.all(lojas.filter((l) => l !== "continente" && !(Date.now() - lidosEm[l] < HORAS_NOMES * 36e5)).map(async (l) => {
    const f = `nomes-${l}.json`;
    let d = await guardado(f, BASE_ARTIGOS);
    if (!(Date.now() - Date.parse(d?.gerado) < HORAS_NOMES * 36e5)) d = await pedir(f, BASE_ARTIGOS, 60000).catch(() => d);
    if (!d?.artigos) return;
    nomes[l] = d.artigos.map(([id, nome, marca, preco, antes, embalagem, peso, url, imagem, codigo, lido]) => ({ loja: l, id, nome, marca, preco_normal: antes || preco, preco_imediato: antes ? preco : null,
      embalagem, a_peso: !!peso, esgotado: false, url: d.url + url, imagem: imagem ? imagemSegura(d.img + imagem) : null, codigo: codigo || null, ...(lido && { lido }) }));
    lidosEm[l] = Date.now();
    novos = true;
    lidos.todos = null;
  }));
  return novos;
}
/** Artigos dos corredores (preço de hoje) e, a seguir, os da leitura noturna que lá não estão. */
export function todosArtigos() {
  carregarRegioes();
  const de = `${regiaoAtual()}|${hoje()}|${carimbo}`;
  if (!lidos.todos || lidos.todosDe !== de) {
    lidos.todosDe = de;
    const base = lidos.artigos?.artigos ?? [];
    const codigos = new Map(Object.values(nomes).flat().filter((a) => a.codigo).map((a) => [`${a.loja}|${a.id}`, a.codigo]));
    const tem = new Set(base.map((a) => `${a.loja}|${a.id}`));
    const doContinente = todosOsCodigos();
    lidos.todos = naRegiao([...base.map((a) => ({ ...a, codigo: codigos.get(`${a.loja}|${a.id}`) ?? null })), ...Object.values(nomes).flat().filter((a) => !tem.has(`${a.loja}|${a.id}`)), ...artigosDoAtalho().map((a) => ({ ...a, imagem: imagemSegura(a.imagem), codigo: doContinente.get(a.id)?.[0] ?? null }))], lidos.regioes, regiaoAtual(), hoje(), "artigos");
  }
  return lidos.todos;
}

// Preços vistos há pouco na página do artigo (app/na-hora.js). Valem até o site ser lido outra vez.
const VISTOS = "precos-na-hora";
let vistosAgora = null;
let versaoVistos = 0;
export function vistos() {
  if (!vistosAgora) {
    try { vistosAgora = JSON.parse(localStorage.getItem(VISTOS) ?? "{}"); } catch { vistosAgora = {}; }
    for (const [k, v] of Object.entries(vistosAgora)) if (!(Date.now() - v.quando < 3 * 864e5)) delete vistosAgora[k];
  }
  return vistosAgora;
}
export function guardarVisto(chave, v) {
  vistos()[chave] = v;
  versaoVistos++;
  try { localStorage.setItem(VISTOS, JSON.stringify(vistosAgora)); } catch { /* sem espaço: vale só agora */ }
}
function comVistos(autos) {
  const v = vistos();
  if (!Object.keys(v).length) return autos;
  return autos.map((o) => {
    const x = v[chaveArtigo(o)];
    return x && (x.quando > Date.parse(lidos.lojas[o.loja]?.lido) || x.dia > o.data) ? comPrecoVisto(o, x) : o;
  });
}

let memoria = {};
/** Os preços de um produto, sem percorrer todos de cada vez. */
const indice = { de: null, id: null, produto: null };
function indexar() {
  const todas = ofertas();
  if (indice.de !== todas) {
    Object.assign(indice, { de: todas, id: new Map(), produto: new Map() });
    for (const o of todas) {
      if (!indice.id.has(o.id)) indice.id.set(o.id, o);
      const l = indice.produto.get(o.produto_id);
      if (l) l.push(o); else indice.produto.set(o.produto_id, [o]);
    }
  }
  return indice;
}
export const ofertasDoProduto = (id) => indexar().produto.get(id) ?? [];
/** Um artigo preso a esta compra leva a sua própria cópia do preço. */
export const ofertaPorId = (id) => estado.lista.find((i) => i.oferta?.id === id)?.oferta ?? indexar().id.get(id) ?? parecidas().find((o) => o.id === id);
/** Até onde já foi a leitura de todos os artigos: [{ nome, quando, seccoes }]. */
export async function progressoDaLeitura() {
  const r = await Promise.all(estado.db.lojas.filter((l) => l.id !== "continente").map(async (l) => {
    const f = `progresso-${l.id}.json`;
    const d = await pedir(f, BASE_ARTIGOS).catch(() => guardado(f, BASE_ARTIGOS));
    return d?.seccoes ? { nome: l.nome, ...d } : null;
  }));
  return r.filter(Boolean);
}
/** Artigo do Auchan (ou, se não o tiver, do Continente) com este código de barras, ou null. Só se descarrega a parte dos códigos com o mesmo fim. */
export async function artigoDoCodigo(codigo) {
  const f = `ean/${codigo.slice(-2)}.json`;
  const d = await pedir(f, BASE_ARTIGOS).catch(() => guardado(f, BASE_ARTIGOS));
  const a = d?.[codigo];
  if (!a) return artigoComCodigo(codigo);
  // Se também veio nos corredores, esse preço é o de hoje.
  return lidos.artigos?.artigos.find((x) => x.loja === "auchan" && x.id === a.id) ?? { ...a, loja: "auchan", esgotado: false, imagem: imagemSegura(a.imagem) };
}

/**
 * Nome de um código que a app não conhece, na lista pública Open Food Facts, ou null.
 * Só vai o número do código: nem conta, nem lista, nem a página de onde se pede.
 */
export async function nomeDoCodigo(codigo) {
  // Os que começam por 2 (ou 02) são internos de cada loja.
  if (!/^(\d{8}|\d{13})$/.test(codigo) || /^0?2/.test(codigo)) return null;
  const parar = new AbortController();
  const relogio = setTimeout(() => parar.abort(), 5000);
  try {
    const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${codigo}.json?fields=product_name,product_name_pt,brands,quantity`,
      { signal: parar.signal, credentials: "omit", referrerPolicy: "no-referrer" });
    return r.ok ? lerOpenFoodFacts(await r.json()) : null;
  } catch { return null; } finally { clearTimeout(relogio); }
}

/** Código de marca própria: { loja, artigos() }, com os artigos dessa loja que podem ser este; null se não for de nenhuma. */
export function marcaPropriaDoCodigo(codigo, f) {
  const l = lojaDaMarcaPropria(codigo, f, estado.db.lojas.map((x) => x.id));
  // O Continente só tem os artigos trazidos pelo atalho.
  return l && { loja: l, artigos: () => artigosDoCodigo(f, l, l === "continente" ? [...ofertas().filter((o) => o.loja === l && o.nome), ...artigosDoAtalho()] : todosArtigos()) };
}

/** Ofertas para as contas: as escritas ou corrigidas à mão e as lidas dos sites. */
export function juntarOfertas(db, automaticas, dia = hoje()) {
  const variantes = new Map(db.produtos.map((p) => [p.id, p.variantes]));
  const autos = automaticas.filter((o) => {
    const v = variantes.get(o.produto_id);
    return v && (v.length ? v.includes(o.variante) : o.variante == null);
  });
  return completarEscorrido(juntarPrecos(db.ofertas, autos, dia), db.produtos);
}
const memoPacks = { de: null, mapa: null };
/** Unidades em que se pode pedir: a do produto, embalagens e os packs que existem à venda. A atual fica sempre. */
export function unidades(p, variante, atual) {
  const todas = ofertas();
  if (memoPacks.de !== todas) Object.assign(memoPacks, { de: todas, mapa: Object.groupBy(todas.filter((o) => o.embalagem), (o) => `${o.produto_id}|${o.variante ?? ""}`) });
  return [...new Set([p.metrica, ...packsDe(memoPacks.mapa[`${p.id}|${variante ?? ""}`] ?? [], p.metrica), "emb", ...(unidadeValida(atual, p.metrica) ? [atual] : [])])];
}
/** Os da marca escolhida que já vieram com os preços do dia não entram duas vezes. */
function semRepetir(proprias) {
  if (!proprias.some((o) => o.da_marca)) return proprias;
  const ja = new Set(lidos.ofertas.map((o) => o.id));
  return proprias.filter((o) => !o.da_marca || !ja.has(o.id));
}
export function ofertas() {
  carregarRegioes();
  const proprias = ofertasProprias();
  const atalho = ofertasDoAtalho();
  if (memoria.atalho !== atalho || memoria.ofertas !== estado.db.ofertas || memoria.produtos !== estado.db.produtos || memoria.lidas !== lidos.ofertas || memoria.regioes !== lidos.regioes || memoria.regiao !== regiaoAtual() || memoria.proprias !== proprias || memoria.vistos !== versaoVistos || memoria.dia !== hoje()) {
    const daBase = new Set(atalho.map((o) => o.id));
    const autos = naRegiao(comVistos([...lidos.ofertas, ...semRepetir(proprias).filter((o) => !daBase.has(o.id)), ...atalho]), lidos.regioes, regiaoAtual(), hoje(), "ofertas");
    memoria = { atalho, ofertas: estado.db.ofertas, produtos: estado.db.produtos, lidas: lidos.ofertas, regioes: lidos.regioes, regiao: regiaoAtual(), proprias, autos, vistos: versaoVistos, dia: hoje(), lista: juntarOfertas(estado.db, autos) };
  }
  return memoria.lista;
}
/** O mesmo, sem o que foi escrito à mão: só o que diz o site. */
export const automaticas = () => { ofertas(); return memoria.autos; };

// Produtos criados pela pessoa: os artigos encontram-se pelo nome, neste aparelho. O leitor dos sites não sabe quais são.
const NADA = [];
const nome = { produtos: null, daLista: null, prontos: null, guardada: null, chave: "", lista: NADA, aPreparar: false, tentou: 0 };
const assinatura = (ps, marcas) => JSON.stringify([ps.map((p) => [p.id, p.nome, p.variantes, p.metrica, p.categoria, p.artigos_fora, p.artigos_juntos, p.so_juntos]), marcas.map((x) => [x.produto.id, x.marca]), ...(carimbo ? [carimbo] : [])]);
/** Produtos do catálogo em que se escolheu uma marca, no produto ou só na lista. */
function comMarca() {
  const daLista = estado.lista.flatMap((i) => { const p = estado.db.produtos.find((x) => x.id === i.produto_id); return p && i.so_marca ? [{ produto: p, marca: i.so_marca }] : []; });
  return [...estado.db.produtos.filter((p) => p.so_marca).map((p) => ({ produto: p, marca: p.so_marca })), ...estado.db.produtos.filter((p) => p.espera?.so_marca && !p.espera.comprado).map((p) => ({ produto: p, marca: p.espera.so_marca })), ...daLista].filter((x) => !eProprio(x.produto));
}
const deQuem = { produtos: null, lista: null, ps: [], marcas: [] };
function ofertasProprias() {
  if (!estado) return NADA;
  if (nome.prontos && nome.carimbo !== carimbo) nome.prontos = todosArtigos();
  const mudou = nome.produtos !== estado.db.produtos || nome.daLista !== estado.lista || nome.carimbo !== carimbo;
  if (!mudou && (nome.prontos ? nome.gerado : nome.servida) === lidos.gerado && lidos.gerado) return nome.lista;
  // Chamado por cada linha do ecrã: a procura só se refaz quando a lista ou os produtos mudam.
  if (deQuem.produtos !== estado.db.produtos || deQuem.lista !== estado.lista) Object.assign(deQuem, { produtos: estado.db.produtos, lista: estado.lista, ps: estado.db.produtos.filter((p) => eProprio(p) && p.nome), marcas: comMarca() });
  const { ps, marcas } = deQuem;
  if (!ps.length && !marcas.length) return NADA;
  if (!nome.prontos || nome.gerado !== lidos.gerado) {
    // Ao abrir: o que se encontrou da última vez serve, sem voltar a ler todos os artigos das lojas.
    const g = nome.guardada;
    const chave = g && mudou ? assinatura(ps, marcas) : nome.chave;
    if (g && g.chave === chave && g.regiao === (regiaoAtual() ?? null)) {
      if (nome.lista !== g.lista && !nome.prontos) Object.assign(nome, { chave, lista: g.lista });
      if (!nome.prontos) Object.assign(nome, { produtos: estado.db.produtos, daLista: estado.lista, carimbo });
      if (g.gerado === lidos.gerado && Date.now() - g.quando < HORAS_NOMES * 36e5 && !eIlha(regiaoAtual())) {
        nome.servida = lidos.gerado;
        return nome.lista;
      }
    }
    prepararProprias();
  }
  if (nome.prontos && mudou) {
    Object.assign(nome, { produtos: estado.db.produtos, daLista: estado.lista, carimbo });
    const chave = assinatura(ps, marcas);
    if (chave !== nome.chave) { Object.assign(nome, { chave, lista: [...ofertasPorNome(completarJuntos(ps, nome.prontos), nome.prontos, lidos.artigos.gerado.slice(0, 10)),
      ...(marcas.length ? ofertasDaMarca(marcas, nome.prontos, new Map(estado.db.produtos.map((p) => [p.id, p])), lidos.artigos.gerado.slice(0, 10)).map((o) => ({ ...o, automatico: true, da_marca: true })) : [])].map((o) => (o.loja === "continente" ? { ...o, avulso: true } : o)) }); guardarProprias(); }
  }
  return nome.lista;
}
const PROPRIAS = "./proprias.json"; // só neste telemóvel
async function guardarProprias() {
  const g = { chave: nome.chave, lista: nome.lista, gerado: nome.gerado, quando: Date.now(), regiao: regiaoAtual() ?? null };
  nome.guardada = g;
  try { await (await caches.open(CACHE)).put(PROPRIAS, new Response(JSON.stringify(g))); } catch { /* sem espaço: volta a procurar-se */ }
}
function esquecerProprias() { Object.assign(nome, { prontos: null, guardada: null, servida: null, produtos: null, chave: "", lista: NADA, tentou: 0 }); }
/** Vai buscar os artigos em segundo plano e refaz as contas quando estiverem prontos. */
async function prepararProprias() {
  if (nome.aPreparar || !lidos.gerado || Date.now() - nome.tentou < 60000) return;
  Object.assign(nome, { aPreparar: true, tentou: Date.now() });
  try {
    await ligacaoPronta(); // são ficheiros grandes: primeiro a ligação aos outros telemóveis
    const gerado = lidos.gerado;
    await carregarArtigos();
    await carregarNomes();
    const prontos = todosArtigos();
    await prepararNomes(prontos);
    Object.assign(nome, { prontos, gerado, produtos: null, chave: "" });
    recalcular();
  } catch { /* sem internet: tenta-se outra vez daqui a pouco */ } finally { nome.aPreparar = false; }
}
// Onde uma loja não tem o artigo escolhido, o mais parecido, só para comparar. Faz-se aos poucos, sem prender o ecrã.
const PARECIDAS = "./parecidas.json"; // só neste telemóvel
const par = { feitas: null, ofertas: null, lista: null, prontas: NADA, aFazer: false, tentou: 0 };
function porComparar() {
  const ids = [...new Set(estado.lista.filter((i) => !i.oferta).map((i) => i.produto_id))];
  return ids.flatMap((id) => {
    const p = estado.db.produtos.find((x) => x.id === id);
    if (!p || !eProprio(p)) return [];
    const suas = ofertasDoProduto(id).filter((o) => o.nome);
    const ha = new Set(ofertasDoProduto(id).filter((o) => !o.esgotado).map((o) => o.loja));
    const lojas = estado.db.lojas.map((l) => l.id).filter((l) => !ha.has(l));
    const base = suas.find((o) => p.artigos_juntos?.includes(chaveArtigo(o))) ?? suas.find((o) => !o.esgotado) ?? suas[0];
    return base && lojas.length ? [{ p, base, lojas, k: JSON.stringify([base.id, lojas, p.artigos_fora, p.metrica, lidos.gerado, regiaoAtual() ?? null, carimbo ?? null]) }] : [];
  });
}
/** As ofertas parecidas para a lista aberta. As que faltam procuram-se a seguir e, quando prontas, refazem-se as contas. */
export function parecidas() {
  const todas = ofertas();
  if (!par.feitas) { lerParecidas(); return NADA; }
  if (par.ofertas === todas && par.lista === estado.lista) return par.prontas;
  Object.assign(par, { ofertas: todas, lista: estado.lista });
  const quer = porComparar();
  // Enquanto se procura outra vez, serve o que se sabia, menos o que a pessoa já disse que não é.
  const lista = quer.flatMap(({ p, lojas }) => (par.feitas.get(p.id)?.ofertas ?? []).filter((o) => lojas.includes(o.loja) && !p.artigos_fora?.includes(chaveArtigo(o))));
  par.prontas = lista.length ? lista : NADA;
  if (quer.some((x) => par.feitas.get(x.p.id)?.k !== x.k)) procurarParecidas();
  return par.prontas;
}
async function lerParecidas() {
  if (par.aLer) return;
  par.aLer = true;
  let g = null;
  try { g = await (await (await caches.open(CACHE)).match(PARECIDAS))?.json(); } catch { /* procura-se outra vez */ }
  par.feitas = new Map(g ?? []);
  if (estado) recalcular();
}
let tocou = 0; // quem está a mexer na app vem sempre primeiro
if (typeof addEventListener === "function") for (const t of ["pointerdown", "keydown", "scroll"]) addEventListener(t, () => { tocou = Date.now(); }, { passive: true, capture: true });
async function respirar() {
  do await new Promise((r) => setTimeout(r, 30)); while (Date.now() - tocou < 1000);
}
async function aosPoucos(passos) {
  for (let t = performance.now(); ;) {
    const p = passos.next();
    if (p.done) return p.value;
    if (performance.now() - t > 10) { await respirar(); t = performance.now(); }
  }
}
async function procurarParecidas() {
  if (par.aFazer || !lidos.gerado || Date.now() - par.tentou < 60000) return;
  par.aFazer = true;
  let mudou = false;
  try {
    await ligacaoPronta();
    await carregarArtigos();
    await carregarNomes();
    const artigos = todosArtigos();
    await prepararNomes(artigos);
    for (;;) {
      const x = porComparar().find((y) => par.feitas.get(y.p.id)?.k !== y.k);
      if (!x) break;
      par.feitas.set(x.p.id, { k: x.k, ofertas: (await aosPoucos(ofertasParecidasAosPoucos(x.p, x.base, artigos, x.lojas, lidos.artigos.gerado.slice(0, 10)))).map((o) => (o.loja === "continente" ? { ...o, avulso: true } : o)) });
      mudou = true;
      await respirar();
    }
    if (mudou) await (await caches.open(CACHE)).put(PARECIDAS, new Response(JSON.stringify([...par.feitas])));
  } catch { par.tentou = Date.now(); /* sem internet: tenta-se daqui a pouco */ } finally {
    par.aFazer = false;
    if (mudou) { par.ofertas = null; recalcular(); }
  }
}
/** Já se foram buscar os artigos para os produtos criados pela pessoa? */
export const propriasProntas = () => Boolean(nome.prontos || (nome.guardada && nome.produtos === estado.db.produtos));
/**
 * Artigo que corresponde à loja e marca escolhidas, com imagem se houver: o mesmo que o orçamento escolheria.
 * Undefined se tanto faz a loja e a marca; null se foi escolhida uma mas ainda não se conhece o artigo.
 */
export function artigoEscolhido(p, item) {
  if (item?.oferta) return item.oferta;
  if (!lojasDoItem(item, p) && !marcaDoItem(item, p) && !tamanhoDoItem(item, p)) return undefined;
  const pedido = { quantidade: p.quantidade_padrao || 1, unidade: p.metrica, ...item, produto_id: p.id, variante: item?.variante ?? p.variante_padrao ?? null };
  const servem = ofertasDoProduto(p.id).filter((o) => (o.variante ?? null) === pedido.variante && podeNaLoja(pedido, p, o.loja) && marcaServe(pedido, p, o));
  return (escolherVencedor(pedido, p, servem.filter((o) => o.imagem)) ?? escolherVencedor(pedido, p, servem))?.oferta ?? null;
}
/** Artigo do site que se mostra: o da loja e marca escolhidas (null se não se conhece) ou, se tanto faz, o mais barato da variante. */
function artigoMostrado(p, item) {
  const escolhido = artigoEscolhido(p, item);
  if (escolhido !== undefined) return escolhido; // nunca o de outra marca
  const autos = automaticas();
  if (memoria.imagens?.de !== autos) {
    memoria.imagens = { de: autos, mapa: new Map() };
    for (const o of autos) if (o.imagem) {
      for (const k of [`${o.produto_id}|${o.variante ?? ""}`, o.produto_id]) if (!memoria.imagens.mapa.has(k)) memoria.imagens.mapa.set(k, o);
    }
  }
  return memoria.imagens.mapa.get(`${p.id}|${item?.variante ?? p.variante_padrao ?? ""}`) ?? memoria.imagens.mapa.get(p.id)
    ?? ofertasDoProduto(p.id).find((o) => o.imagem && (o.variante ?? null) === (item?.variante ?? p.variante_padrao ?? null)) ?? null; // só há a do Continente
}
const chaveDoNome = (o) => semAcentos(`${o.nome}|${o.marca ?? ""}|${JSON.stringify(o.embalagem ?? {})}`);
/** Artigos do Continente que a pessoa já trouxe sem o atalho, para aparecerem também nas pesquisas. */
export function artigosDoContinente() {
  const feitos = new Map();
  const noAtalho = new Set(artigosDoAtalho().map(chaveDoNome));
  for (const o of estado.db.ofertas) if (o.loja === "continente" && o.nome && estado.db.produtos.some((p) => p.id === o.produto_id)) {
    const k = chaveDoNome(o);
    if (noAtalho.has(k)) continue; // já vem com todosArtigos()
    if (!(feitos.get(k)?.data >= o.data)) feitos.set(k, { ...o, guardado: true });
  }
  return [...feitos.values()];
}
export const imagemDoSite = (p, item) => imagemSegura(artigoMostrado(p, item)?.imagem);
/**
 * O artigo de cada loja, para ver lado a lado: [{ loja, linha, url, procura }]. O primeiro é o que se vê na imagem; nas outras
 * lojas, o que ganharia lá, mesmo que o produto esteja preso a uma loja. Sem página conhecida no Continente, a pesquisa pelo nome.
 */
export function artigosPorLoja(p, item) {
  const mostrado = artigoMostrado(p, item);
  const pedido = { quantidade: p.quantidade_padrao || 1, unidade: p.metrica, ...item, produto_id: p.id, variante: item?.variante ?? p.variante_padrao ?? null };
  delete pedido.oferta;
  delete pedido.real;
  const suas = ofertasDoProduto(p.id).filter((o) => (o.variante ?? null) === pedido.variante);
  const nome = [p.nome, pedido.variante].filter(Boolean).join(" ");
  const lojas = estado.db.lojas.map((l) => {
    const eEste = mostrado?.loja === l.id;
    const linha = (eEste && escolherVencedor({ ...pedido, variante: mostrado.variante ?? null }, p, [mostrado])) || escolherVencedor(pedido, p, suas.filter((o) => o.loja === l.id));
    const o = linha?.oferta ?? (eEste ? mostrado : null);
    if (/^https:\/\//.test(o?.url ?? "")) return { loja: l.id, linha, url: o.url };
    return { loja: l.id, linha, url: l.id === "continente" ? `https://www.continente.pt/pesquisa/?q=${encodeURIComponent(o?.nome || nome)}` : null, procura: true };
  });
  return lojas.sort((a, b) => (b.loja === mostrado?.loja) - (a.loja === mostrado?.loja) || Boolean(b.linha) - Boolean(a.linha));
}
