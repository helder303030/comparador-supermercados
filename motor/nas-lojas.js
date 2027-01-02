// Um só artigo da lista em cada loja, para já se ter uma noção de onde é mais barato. A decisão final é do orçamento.
import { calcularLoja } from "./orcamento.js";
import { maisPelaQuantidade, porqueGanha, pouparPorArtigo } from "./procura.js";
import { conteudo } from "./ofertas.js";
import { comParecidas, semPreferencia } from "./escolhas.js";

/**
 * { opcoes: [{ loja, total, unitario, metrica }], melhor, por_medida, faltam }. `total` é para a quantidade pedida.
 * `melhor` é null se só uma loja tiver preço ou se for igual em todas. `leva`: quanto se traz, se for bem mais do que o pedido. `por_medida`: ganha por kg, litro ou dose,
 * embora se pague o mesmo ou mais por levar uma embalagem maior.
 */
export function nasLojas(db, pedido, { hoje }) {
  // Compara-se sempre em todas, mesmo que a pessoa só o compre numa.
  const item = semPreferencia(pedido, db.produtos.find((x) => x.id === pedido.produto_id));
  const p = db.produtos.find((x) => x.id === item.produto_id);
  const meu = comParecidas({ ...db, ofertas: db.ofertas.filter((o) => o.produto_id === item.produto_id) }, [item]);
  const lojas = item.oferta ? [item.oferta.loja] : db.lojas.map((l) => l.id);
  const calculadas = lojas.map((loja) => ({ loja, linhas: calcularLoja(meu, loja, [item], { hoje }).linhas }));
  const faltam = calculadas.filter((l) => !l.linhas.length).map((l) => l.loja);
  const [r] = pouparPorArtigo(meu, { lojas: calculadas }, [item], { hoje });
  if (!r) return { opcoes: [], melhor: null, por_medida: false, porque: null, mais: [], faltam };
  const opcoes = r.opcoes.map((o) => {
    const x = calculadas.find((l) => l.loja === o.loja).linhas[0];
    const of = meu.ofertas.find((y) => y.id === o.oferta_id);
    const traz = of && !of.a_peso && /^(kg|L|un|dose|rolo)$/.test(item.unidade) ? x.embalagens * conteudo(of, item.unidade, p) : 0;
    return { leva: traz > item.quantidade * 1.25 ? Math.round(traz * 1000) / 1000 : null, ...(x.parecido && { parecido: x.nome }), loja: o.loja, oferta_id: o.oferta_id, total: o.total, unitario: x.precos_unitarios[x.metrica] ?? null, metrica: x.metrica, valor: o.valor };
  }).sort((a, b) => a.valor - b.valor || a.total - b.total);
  const [a, b] = opcoes;
  const melhor = b && b.valor - a.valor > 0.0005 * a.valor ? a.loja : null;
  return { opcoes, melhor, por_medida: !!melhor && opcoes.some((o) => o !== a && o.total < a.total + 0.005), porque: melhor ? porqueGanha(r) : null, mais: maisPelaQuantidade(r), faltam };
}
