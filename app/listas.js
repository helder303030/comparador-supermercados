// Listas gravadas. A lista aberta vive em `estado.lista` (um documento por artigo, para duas pessoas
// a editarem ao mesmo tempo) e tem uma cópia em `db.listas`, atualizada em cada alteração.
import { chaveProduto, semCompra, unidadeValida } from "../motor/index.js";
import { iguais } from "./sincronizacao.js";
import { uid, semAcentos } from "./util.js";

const agora = () => new Date().toISOString();
export const idAberta = (e) => e.db.definicoes.lista_aberta ?? null;
export const listaAberta = (e) => e.db.listas.find((l) => l.id === idAberta(e));

/** Copia a lista aberta para as gravadas. Uma lista vazia e sem nome não fica guardada. */
function copiar(e, quando) {
  let l = listaAberta(e);
  if (!e.lista.length && !l?.nome) {
    e.db.listas = e.db.listas.filter((x) => x !== l);
    e.db.definicoes.lista_aberta = null;
    return null;
  }
  if (!l) {
    l = { id: idAberta(e) ?? uid(), nome: "", criada: quando ?? agora() };
    e.db.listas.push(l);
    e.db.definicoes.lista_aberta = l.id;
  }
  l.artigos = structuredClone(e.lista);
  l.riscados = Object.entries(e.riscados).map(([k, n]) => (n === true ? k : { k, n }));
  l.gravada = quando ?? l.gravada ?? l.criada;
  return l;
}

/** Gravação automática: corre em cada alteração, mas não quando só se trocou de lista. */
export function gravarSozinha(antes, e) {
  if (idAberta(antes) === idAberta(e) && !iguais(antes.lista, e.lista)) copiar(e, agora());
}
export function guardarLista(e, nome) {
  const l = copiar(e, agora());
  if (l) l.nome = nome;
}
export function novaLista(e) {
  copiar(e);
  Object.assign(e, { lista: [], riscados: {} });
  e.db.definicoes.lista_aberta = null;
}
const espera = (e, i) => { const x = e.db.produtos.find((p) => p.id === i.produto_id)?.espera; return x && !x.comprado && x.variante === i.variante; };
/** Artigos favoritos, com as quantidades do costume. Os que estão à espera de promoção ficam de fora. */
export const favoritos = (e) => atuais(e, e.db.produtos.flatMap((p) => (p.favorito ?? []).map((i) => ({ produto_id: p.id, ...i })))).filter((i) => !espera(e, i));
export function juntarFavoritos(e) {
  const tem = new Set(e.lista.map((i) => chaveProduto(i.produto_id, i.variante)));
  e.lista.push(...favoritos(e).filter((i) => !tem.has(chaveProduto(i.produto_id, i.variante))));
}
/** Lista nova com os artigos de um talão. A que estava aberta fica guardada. */
export function listaDoTalao(e, itens, nome) {
  novaLista(e);
  e.lista.push(...itens);
  guardarLista(e, nome);
}
export function novaComFavoritos(e) {
  novaLista(e);
  juntarFavoritos(e);
  copiar(e, agora());
}
/** Guarda um produto nos favoritos como está na lista (variantes e quantidades) ou, se não estiver, com o habitual. */
export function porFavorito(e, p, habitual) {
  const itens = e.lista.filter((i) => i.produto_id === p.id);
  p.favorito = (itens.length ? itens : [habitual]).map(({ variante, quantidade, unidade }) => ({ variante, quantidade, unidade }));
}
/** "Só este artigo" fica nos favoritos no lugar do geral. Sai só a variante que ele substitui ("Magro", e não o leite todo). */
export function favoritoNoLugar(e, p, habitual, geral_id, variante = null) {
  porFavorito(e, p, habitual);
  const g = e.db.produtos.find((x) => x.id === geral_id);
  if (!g?.favorito || g === p) return;
  const ficam = g.favorito.filter((i) => (i.variante ?? null) !== variante);
  g.favorito = ficam.length ? ficam : null;
}

/** Artigos que ainda existem no catálogo, com variantes e unidades válidas. */
function atuais(e, artigos) {
  const vistos = new Set();
  return structuredClone(artigos ?? []).filter((i) => {
    const p = e.db.produtos.find((x) => x.id === i.produto_id);
    if (!p) return !!i.extra;
    if (p.variantes.length ? !p.variantes.includes(i.variante) : i.variante != null) i.variante = p.variante_padrao ?? p.variantes[0] ?? null;
    if (!unidadeValida(i.unidade, p.metrica)) Object.assign(i, { unidade: p.metrica, quantidade: p.quantidade_padrao || 1 });
    const k = chaveProduto(i.produto_id, i.variante);
    return !vistos.has(k) && vistos.add(k);
  });
}
export function abrirLista(e, id) {
  if (id === idAberta(e)) return;
  copiar(e);
  const l = e.db.listas.find((x) => x.id === id);
  e.lista = atuais(e, l.artigos);
  e.riscados = Object.fromEntries((l.riscados ?? []).map((x) => (typeof x === "string" ? [x, true] : [x.k, x.n])));
  e.db.definicoes.lista_aberta = id;
}
/** Cópia com a data de agora e nada riscado, para repetir uma compra sem mexer na original. */
export function repetirLista(e, id) {
  const artigos = id === idAberta(e) ? e.lista : e.db.listas.find((x) => x.id === id).artigos;
  const copia = atuais(e, artigos).filter((i) => !i.extra).map(({ so_lojas, so_marca, tamanho, ...i }) => semCompra(i)); // o que só valia dessa vez não se repete
  novaLista(e);
  e.lista = copia;
  copiar(e, agora());
}
/** Lista vinda num link: "leite~magro=12,natas-light=0.4" (produto~variante=quantidade). Ignora o que não existir no catálogo. */
export function lerLigacao(e, texto) {
  const simples = (v) => semAcentos(v).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return texto.split(",").slice(0, 300).flatMap((x) => {
    const m = x.match(/^([a-z0-9-]+)(?:~([a-z0-9-]+))?=(\d+(?:\.\d+)?)$/);
    const p = m && e.db.produtos.find((y) => y.id === m[1]);
    if (!p || !(Number(m[3]) > 0)) return [];
    const variante = p.variantes.find((v) => simples(v) === m[2]) ?? p.variante_padrao ?? p.variantes[0] ?? null;
    return [{ produto_id: p.id, variante, quantidade: Number(m[3]), unidade: p.metrica }];
  });
}
export function apagarLista(e, id) {
  if (id === idAberta(e)) {
    Object.assign(e, { lista: [], riscados: {} });
    e.db.definicoes.lista_aberta = null;
  }
  e.db.listas = e.db.listas.filter((l) => l.id !== id);
}
