// Artigos da lista com preço em falta ou antigo numa loja que não deixa ler os preços sozinha.
import { escolherVencedor } from "./ofertas.js";
import { podeNaLoja, semPreferencia } from "./escolhas.js";
import { chaveProduto } from "./util.js";
import { itemDeEspera } from "./espera.js";

/**
 * [{ item, produto, oferta }], primeiro os que não têm preço e depois os mais antigos. `oferta` é a que conta hoje nessa loja (null se não há).
 * No fim entram os que estão à espera de promoção (`espera: true`): é a única maneira de saber se o Continente a tem.
 * Com `todos`, entram também os que já têm preço de hoje. Ficam de fora os que já estão no carrinho e os que são só para esta compra. Os que se compram sempre noutra loja entram: a comparação é sempre em todas.
 */
export function porAtualizar(estado, loja, hoje, { todos = false } = {}) {
  const livre = (i) => { const p = estado.db.produtos.find((x) => x.id === i.produto_id); return p ? semPreferencia(i, p) : i; };
  const chave = (i) => chaveProduto(i.produto_id, i.variante);
  const naLista = new Set(estado.lista.map(chave));
  const espera = estado.db.produtos.filter((p) => p.espera && !p.espera.comprado).map(itemDeEspera).filter((i) => !naLista.has(chave(i)));
  const ver = (lista) => porComprar({ ...estado, lista: lista.map(livre) }, loja).filter(({ oferta }) => todos || !(oferta?.data >= hoje)).sort((a, b) => (a.oferta?.data ?? "").localeCompare(b.oferta?.data ?? ""));
  return [...ver(estado.lista), ...ver(espera).map((x) => ({ ...x, espera: true }))];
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
