// Artigos da lista com preço em falta ou antigo numa loja que não deixa ler os preços sozinha.
import { escolherVencedor } from "./ofertas.js";
import { podeNaLoja, semPreferencia } from "./escolhas.js";
import { chaveProduto } from "./util.js";
import { itemDeEspera } from "./espera.js";

/**
 * Lista de atualização: tudo o que se costuma comprar, sem ninguém a escrever. Vem do que já passou pelas listas (a aberta e as
 * guardadas), dos favoritos, do que está à espera de promoção e dos artigos com preço confirmado (Continente, talões). Cada um: { item, produto, listas, retirado }.
 * Os que nunca se usaram entram com `todos` (todas as variedades do catálogo, `usado: false`), sempre depois.
 * O que a pessoa retirou (`fora_atualizacao`, no produto) fica de fora; com `retirados`, são esses que vêm.
 */
export function habituais({ db, lista }, { retirados = false, todos = retirados } = {}) {
  const produtos = new Map(db.produtos.map((p) => [p.id, p]));
  const r = new Map();
  const juntar = (i, emLista, usado = true) => {
    const produto = produtos.get(i.produto_id);
    if (!produto || i.extra) return;
    const variante = produto.variantes.length ? (produto.variantes.includes(i.variante) ? i.variante : null) : null;
    if (produto.variantes.length && !variante) return;
    if ((produto.fora_atualizacao ?? []).includes(variante ?? "") !== retirados) return;
    const k = chaveProduto(produto.id, variante);
    const x = r.get(k) ?? { item: { produto_id: produto.id, variante, quantidade: i.quantidade > 0 ? i.quantidade : produto.quantidade_padrao || 1, unidade: i.unidade ?? produto.metrica }, produto, listas: 0, usado };
    if (emLista) x.listas++;
    r.set(k, x);
  };
  lista.forEach((i) => juntar(i, true));
  for (const l of db.listas ?? []) if (l.id !== db.definicoes?.lista_aberta) (l.artigos ?? []).forEach((i) => juntar(i, true));
  for (const p of db.produtos) (p.favorito ?? []).forEach((i) => juntar({ ...i, produto_id: p.id }));
  for (const p of db.produtos) if (p.espera) juntar(itemDeEspera(p));
  db.ofertas.filter((o) => !o.automatico).forEach((o) => juntar({ produto_id: o.produto_id, variante: o.variante }));
  if (todos) for (const p of db.produtos) (p.variantes.length ? p.variantes : [null]).forEach((variante) => juntar({ produto_id: p.id, variante }, false, false));
  return [...r.values()].sort((a, b) => b.usado - a.usado || b.listas - a.listas || a.produto.nome.localeCompare(b.produto.nome, "pt"));
}

/**
 * [{ item, produto, oferta }], primeiro os que não têm preço e depois os mais antigos. `oferta` é a que conta hoje nessa loja (null se não há).
 * No fim entram os que estão à espera de promoção (`espera: true`): é a única maneira de saber se o Continente a tem.
 * Com `usuais`, entra também a lista de atualização inteira (`habituais`).
 * Com `todos`, entram também os que já têm preço de hoje. Ficam de fora os que já estão no carrinho e os que são só para esta compra. Os que se compram sempre noutra loja entram: a comparação é sempre em todas.
 */
export function porAtualizar(estado, loja, hoje, { todos = false, usuais = false } = {}) {
  const livre = (i) => { const p = estado.db.produtos.find((x) => x.id === i.produto_id); return p ? semPreferencia(i, p) : i; };
  const chave = (i) => chaveProduto(i.produto_id, i.variante);
  const naLista = new Set(estado.lista.map(chave));
  const espera = estado.db.produtos.filter((p) => p.espera && !p.espera.comprado).map(itemDeEspera).filter((i) => !naLista.has(chave(i)));
  const ver = (lista) => porComprar({ ...estado, lista: lista.map(livre) }, loja).filter(({ oferta }) => todos || !(oferta?.data >= hoje)).sort((a, b) => (a.oferta?.data ?? "").localeCompare(b.oferta?.data ?? ""));
  const r = [...ver(estado.lista), ...ver(espera).map((x) => ({ ...x, espera: true }))];
  if (!usuais) return r;
  const ja = new Set([...estado.lista, ...espera].map(chave));
  const hab = habituais(estado, { todos: true }).filter((x) => !ja.has(chave(x.item)));
  const so = (usado) => ver(hab.filter((x) => x.usado === usado).map((x) => x.item));
  return [...r, ...so(true), ...so(false).map((x) => ({ ...x, outro: true }))];
}
/** Todos os artigos da lista que se podem comprar nesta loja e ainda não estão no carrinho, pela ordem da lista. */
export function porComprar({ db, lista, riscados = {} }, loja) {
  const noCarrinho = new Set(Object.keys(riscados).map((k) => k.split("|").slice(2).join("|")));
  return lista.flatMap((item) => {
    const produto = db.produtos.find((p) => p.id === item.produto_id);
    if (!produto || item.extra || item.oferta || noCarrinho.has(chaveProduto(item.produto_id, item.variante)) || !podeNaLoja(item, produto, loja)) return [];
    const oferta = escolherVencedor(item, produto, db.ofertas.filter((o) => o.loja === loja && o.produto_id === produto.id))?.oferta ?? null;
    return [{ item, produto, oferta }];
  });
}
