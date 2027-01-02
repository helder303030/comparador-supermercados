import { chaveProduto, produtoDoExtra, unidadeValida } from "../motor/index.js";
import { diferencas, iguais } from "./sincronizacao.js";
import { aplicarForma } from "./pagamento.js";
import { gravarSozinha } from "./listas.js";

const CHAVE = "comparador-supermercados";
// Conjuntos da primeira versão, substituídos por promoções e pagamentos independentes.
const RETIRADOS = ["sem-descontos", "pd-fds-15-15", "pd-normal-acp", "continente-cupao-15", "continente-carrega-10"];
let inicialGuardado = null;
let perfisBase = []; // perfil "Habitual" de cada loja, vindo do catálogo inicial
const ouvintes = new Set();
export let estado = null;
export let revisao = 0;

/** O Continente Carrega era tratado como cartão presente. É um desconto em cartão, de 30 dias, à parte do saldo carregado. */
function corrigirCarrega(p, cartoes) {
  const base = perfisBase.find((b) => b.id === "base-continente");
  if (!base || !p.camada_a?.some((d) => d.id === "carrega-10")) return;
  p.camada_a = p.camada_a.filter((d) => d.id !== "carrega-10");
  p.camada_c ??= {};
  const atuais = p.camada_c.percentagens ?? [];
  const novas = base.camada_c.percentagens.filter((d) => ["carrega", "cupao-10"].includes(d.id) && !atuais.some((x) => x.id === d.id));
  p.camada_c.percentagens = [...structuredClone(novas), ...atuais];
  if (p.forma) aplicarForma(p, cartoes);
}

/** Valida e completa um estado (guardado ou importado). Lança erro se não for utilizável. */
export function normalizar(x) {
  const db = x?.db;
  const listas = ["categorias", "lojas", "produtos", "perfis"];
  if (!db || listas.some((l) => !Array.isArray(db[l])) || !db.lojas.length) {
    throw new Error("O ficheiro não é um backup desta app.");
  }
  delete db.novidades; // só interessa ao ficheiro do catálogo inicial
  db.cupoes ??= [];
  db.ofertas ??= [];
  db.historico ??= [];
  db.cartoes ??= [];
  db.movimentos ??= [];
  db.listas ??= [];
  db.faturas ??= [];
  db.codigos ??= []; // códigos de barras que a pessoa já ensinou
  db.definicoes ??= {};
  db.definicoes.perfis_ativos ??= {};
  db.definicoes.lojas ??= {};
  const ids = new Set(db.produtos.map((p) => p.id));
  db.perfis = db.perfis.filter((p) => !RETIRADOS.includes(p.id));
  for (const b of perfisBase) if (!db.perfis.some((p) => p.id === b.id)) db.perfis.push(structuredClone(b));
  for (const p of db.perfis) if (p.loja === "continente") corrigirCarrega(p, db.cartoes);
  for (const l of db.lojas) {
    db.definicoes.lojas[l.id] ??= { taxa_entrega: 0, teto_compras: null, teto_rigido: false };
    if (!db.perfis.some((p) => p.id === db.definicoes.perfis_ativos[l.id] && (!p.loja || p.loja === l.id))) {
      db.definicoes.perfis_ativos[l.id] = db.perfis.find((p) => p.id === `base-${l.id}`)?.id ?? null;
    }
  }
  return { versao: 1, db, lista: (x.lista ?? []).filter((i) => ids.has(i.produto_id) || i.extra), riscados: x.riscados ?? {} };
}

export async function carregar() {
  let guardado = null;
  try { guardado = localStorage.getItem(CHAVE); } catch { /* armazenamento bloqueado */ }
  let inicial = null;
  try {
    const r = await fetch(new URL("../data/db.json", import.meta.url));
    if (r.ok) inicial = await r.json();
  } catch { /* sem internet: usa-se o que está guardado */ }
  perfisBase = inicial?.perfis ?? [];
  inicialGuardado = structuredClone(inicial);
  if (guardado) {
    estado = normalizar(JSON.parse(guardado));
  } else {
    if (!inicial) throw new Error("Não foi possível carregar o catálogo inicial.");
    estado = normalizar({ db: inicial });
  }
  addEventListener("storage", (e) => {
    if (e.key !== CHAVE || !e.newValue) return;
    estado = normalizar(JSON.parse(e.newValue));
    avisar(true, true);
  });
}

const avisar = (contas = true, remoto = false) => { if (contas) revisao++; ouvintes.forEach((f) => f(remoto)); };
/** Chegaram preços novos dos sites: refaz as contas sem mexer nos dados guardados. */
export const recalcular = () => { if (estado) avisar(true, true); };
export const aoMudar = (f) => ouvintes.add(f);
let enviar = () => {};
/** Regista quem recebe cada alteração local para a sincronizar. */
export const aoAlterar = (f) => { enviar = f; };

/** Um artigo retirado da lista leva o visto com ele: senão, ao voltar a juntá-lo, aparecia já comprado. */
export function limparRiscados(antes, novo) {
  if ((antes.db.definicoes.lista_aberta ?? null) !== (novo.db.definicoes.lista_aberta ?? null)) return; // trocou de lista
  const tem = new Set(novo.lista.map(chaveItem));
  for (const i of antes.lista) {
    if (tem.has(chaveItem(i))) continue;
    for (const k of Object.keys(novo.riscados)) if (k.endsWith(`|${chaveItem(i)}`)) delete novo.riscados[k];
  }
}
const texto = (x) => JSON.stringify(x);
/** O que não mudou fica com o mesmo objeto de antes, para não se refazerem as contas que dependem só dele. */
export function aproveitar(antes, novo, mesmo = (a, b) => texto(a) === texto(b)) {
  const lista = (a, b) => {
    if (!Array.isArray(a) || !Array.isArray(b)) return mesmo(a, b) ? a : b;
    const r = b.map((x, i) => (i < a.length && mesmo(a[i], x) ? a[i] : x));
    return r.length === a.length && r.every((x, i) => x === a[i]) ? a : r;
  };
  for (const k of Object.keys(novo.db)) novo.db[k] = lista(antes.db[k], novo.db[k]);
  novo.lista = lista(antes.lista, novo.lista);
  return novo;
}
/** `contas: false` quando a mudança não afeta preços (ex.: riscar artigos). Único ponto de escrita: guarda no aparelho e sincroniza. */
export function alterar(fn, { contas = true } = {}) {
  const novo = structuredClone(estado);
  fn(novo);
  limparRiscados(estado, novo);
  gravarSozinha(estado, novo);
  localStorage.setItem(CHAVE, JSON.stringify(novo)); // se falhar (sem espaço), nada muda no ecrã
  const antes = estado;
  estado = aproveitar(antes, novo);
  avisar(contas);
  enviar(JSON.parse(JSON.stringify(diferencas(antes, novo))));
}
/** Dados vindos do servidor: substituem os locais sem voltarem a ser enviados. */
export function receber(x) {
  const novo = normalizar(structuredClone(x));
  if (iguais(novo, estado)) return;
  const contas = !iguais([novo.db, novo.lista], [estado.db, estado.lista]);
  try { localStorage.setItem(CHAVE, JSON.stringify(novo)); } catch { /* sem espaço: estão no servidor, e vêm outra vez ao abrir */ }
  estado = aproveitar(estado, novo, (a, b) => texto(a) === texto(b) || iguais(a, b));
  avisar(contas, true);
}
export const substituir = (x) => { const n = normalizar(x); alterar((e) => Object.assign(e, n)); };

/** Produtos e variantes acrescentados ao catálogo inicial depois da versão que este utilizador já tem. Nunca repõe os que apagou. */
export function novidades(e, inicial) {
  const tem = e.db.definicoes.catalogo_versao ?? 1;
  const novas = (inicial?.novidades ?? []).filter((n) => n.versao > tem);
  if (!novas.length) return false;
  for (const n of novas) {
    // Supermercado novo: entra com o conjunto "Habitual" dele (docs/novo-supermercado.md).
    for (const id of n.lojas ?? []) {
      if (!e.db.lojas.some((l) => l.id === id)) e.db.lojas.push(structuredClone(inicial.lojas.find((l) => l.id === id)));
      const base = inicial.perfis.find((p) => p.id === `base-${id}`);
      if (base && !e.db.perfis.some((p) => p.id === base.id)) e.db.perfis.push(structuredClone(base));
      e.db.definicoes.lojas[id] ??= structuredClone(inicial.definicoes.lojas[id]);
      e.db.definicoes.perfis_ativos[id] ??= base?.id ?? null;
    }
    for (const c of n.categorias ?? []) if (!e.db.categorias.some((x) => x.id === c.id)) e.db.categorias.push({ ...c, corredor: Math.max(0, ...e.db.categorias.map((x) => x.corredor)) + 1 });
    // De corredor só muda o que a pessoa ainda não tiver mudado.
    for (const [id, [antes, agora]] of Object.entries(n.mudam ?? {})) {
      const p = e.db.produtos.find((x) => x.id === id);
      if (p?.categoria === antes) p.categoria = agora;
    }
    for (const id of n.produtos ?? []) if (!e.db.produtos.some((p) => p.id === id)) e.db.produtos.push(structuredClone(inicial.produtos.find((p) => p.id === id)));
    for (const [id, variantes] of Object.entries(n.variantes ?? {})) {
      const p = e.db.produtos.find((x) => x.id === id);
      if (p?.variantes.length) p.variantes = [...new Set([...p.variantes, ...variantes])];
    }
  }
  // Nomes corrigidos: só se a pessoa não lhe tiver dado outro.
  for (const n of novas) for (const [id, [antigo, novo]] of Object.entries(n.nomes ?? {})) {
    const p = e.db.produtos.find((x) => x.id === id);
    if (p?.nome === antigo) p.nome = novo;
  }
  e.db.definicoes.catalogo_versao = Math.max(...novas.map((n) => n.versao));
  return true;
}
export function atualizarCatalogo() {
  if (novidades(structuredClone(estado), inicialGuardado)) alterar((e) => novidades(e, inicialGuardado));
}

/** Junta produtos e preços de um ficheiro ao que já existe, sem apagar nem trocar o que cá está. */
export function juntarEm(e, { produtos = [], ofertas = [], listas = [] }) {
  const catalogo = e.db.produtos;
  for (const p of produtos) {
    if (typeof p?.id !== "string" || typeof p.nome !== "string" || !["kg", "L", "dose", "rolo", "m", "un"].includes(p.metrica)) throw new Error("O ficheiro tem um produto inválido.");
    const existe = catalogo.find((x) => x.id === p.id);
    if (existe) {
      if (existe.variantes.length) mudarVariantes(e, existe, [...new Set([...existe.variantes, ...(p.variantes ?? [])])]);
      if (p.referencias) existe.referencias = [...new Set([...(existe.referencias ?? []), ...p.referencias])];
    }
    else catalogo.push({ variantes: [], variante_padrao: null, quantidade_padrao: 1, ...p, categoria: e.db.categorias.some((c) => c.id === p.categoria) ? p.categoria : e.db.categorias[0].id });
  }
  for (const o of [...ofertas].sort((a, b) => (a.data < b.data ? -1 : 1))) {
    const p = catalogo.find((x) => x.id === o.produto_id);
    if (!p || !e.db.lojas.some((l) => l.id === o.loja) || !(o.preco_normal > 0)) throw new Error("O ficheiro tem um preço inválido.");
    gravarOferta(e, { ...o, variante: p.variantes.includes(o.variante) ? o.variante : p.variante_padrao ?? null }, { deTalao: true });
  }
  for (const n of listas) {
    if (typeof n?.id !== "string" || !Array.isArray(n.artigos)) throw new Error("O ficheiro tem uma lista inválida.");
    let l = e.db.listas.find((x) => x.id === n.id);
    if (!l) e.db.listas.push(l = { id: n.id, nome: n.nome ?? "", criada: new Date().toISOString(), gravada: new Date().toISOString(), artigos: [], riscados: [] });
    // A lista aberta vive em `lista`; as outras nos seus artigos.
    const destino = e.db.definicoes.lista_aberta === n.id ? e.lista : l.artigos;
    for (const i of n.artigos) {
      const p = catalogo.find((x) => x.id === i.produto_id);
      const variante = p?.variantes.includes(i.variante) ? i.variante : p?.variante_padrao ?? null;
      if (p && !destino.some((x) => x.produto_id === p.id && x.variante === variante)) destino.push({ produto_id: p.id, variante, quantidade: i.quantidade > 0 ? i.quantidade : 1, unidade: unidadeValida(i.unidade, p.metrica) ? i.unidade : p.metrica });
    }
  }
}
export const juntar = (f) => alterar((e) => juntarEm(e, f));

/** Produto do catálogo, ou o artigo fora do plano com esse id. */
export function produto(id, e = estado) {
  const p = e.db.produtos.find((x) => x.id === id);
  const extra = p ? null : e.lista.find((i) => i.produto_id === id && i.extra);
  return extra ? produtoDoExtra(extra) : p;
}
export const loja = (id) => estado.db.lojas.find((l) => l.id === id);
export const chaveItem = (i) => chaveProduto(i.produto_id, i.variante);
export const categorias = () => [...estado.db.categorias].sort((a, b) => a.corredor - b.corredor);

export function novoItem(p, variante = p.variante_padrao ?? p.variantes[0] ?? null) {
  return { produto_id: p.id, variante, quantidade: p.quantidade_padrao || 1, unidade: p.metrica };
}

/** Grava uma oferta e acrescenta-a ao histórico (uma entrada por oferta e dia). */
/** `deTalao`: um talão mais antigo do que o preço atual só entra no histórico. */
/** `soSeMudou`: no histórico só fica um registo novo se o preço ou o tamanho mudaram (páginas inteiras, com centenas de artigos). */
export function gravarOferta(e, oferta, { deTalao = false, soSeMudou = false } = {}) {
  const { ofertas, historico } = e.db;
  const i = ofertas.findIndex((o) => o.id === oferta.id);
  if (i >= 0) { if (!deTalao || ofertas[i].data <= oferta.data) ofertas[i] = oferta; }
  else ofertas.push(oferta);
  const registo = { oferta_id: oferta.id, loja: oferta.loja, produto_id: oferta.produto_id,
    variante: oferta.variante, marca: oferta.marca, data: oferta.data, preco_normal: oferta.preco_normal,
    preco_imediato: oferta.preco_imediato, retorno_cartao: oferta.retorno_cartao, embalagem: oferta.embalagem };
  if (soSeMudou) {
    const ultimo = historico.filter((h) => h.oferta_id === oferta.id).sort((a, b) => (a.data < b.data ? 1 : -1))[0];
    const conta = (h) => JSON.stringify([h.preco_normal, h.preco_imediato ?? null, h.retorno_cartao ?? 0, h.embalagem]);
    if (ultimo && ultimo.data < oferta.data && conta(ultimo) === conta(registo)) return;
  }
  const j = historico.findIndex((h) => h.oferta_id === oferta.id && h.data === oferta.data);
  if (j >= 0) historico[j] = registo;
  else historico.push(registo);
}

export function apagarProduto(e, id) {
  e.db.produtos = e.db.produtos.filter((p) => p.id !== id);
  e.db.ofertas = e.db.ofertas.filter((o) => o.produto_id !== id);
  e.db.historico = e.db.historico.filter((h) => h.produto_id !== id);
  e.db.cupoes = e.db.cupoes.filter((c) => c.alvo?.produto_id !== id);
  e.lista = e.lista.filter((i) => i.produto_id !== id);
}

/** Atualiza as variantes sem deixar preços órfãos. */
export function mudarVariantes(e, p, variantes) {
  const antes = p.variantes;
  const migrar = (v) => (variantes.length === 0 ? null : v == null && !antes.length ? variantes[0] : v);
  const existe = (v) => (variantes.length ? variantes.includes(v) : v == null);
  p.variantes = variantes;
  p.variante_padrao = variantes.includes(p.variante_padrao) ? p.variante_padrao : variantes[0] ?? null;
  for (const l of [e.db.ofertas, e.db.historico]) {
    for (const o of l) if (o.produto_id === p.id) o.variante = migrar(o.variante);
  }
  const vistos = new Set();
  e.db.ofertas = e.db.ofertas.filter((o) => o.produto_id !== p.id || existe(o.variante));
  e.lista = e.lista.filter((i) => {
    if (i.produto_id !== p.id) return true;
    i.variante = migrar(i.variante);
    if (!existe(i.variante) || vistos.has(i.variante)) return false;
    vistos.add(i.variante);
    return true;
  });
}
