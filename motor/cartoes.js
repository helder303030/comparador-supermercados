import { cent, pct, soma } from "./util.js";

/** Cashback (cêntimos) já contado no mês: pagamentos registados e ajustes manuais. */
export function cashbackGanho(cartao, movimentos, hoje) {
  const mes = hoje.slice(0, 7);
  return soma((movimentos ?? []).filter((m) => m.cartao_id === cartao.id && m.data.startsWith(mes)),
    (m) => pct(cent(m.valor), m.cashback_pct) + Math.round((m.ajuste ?? 0) * 100));
}

/** Cashback (cêntimos) que o cartão ainda pode dar no mês de `hoje`. Infinity = sem limite. */
export function cashbackRestante(cartao, movimentos, hoje) {
  if (cartao.limite_mensal == null) return Infinity;
  const limite = cent(cartao.limite_mensal);
  return Math.min(limite, Math.max(0, limite - cashbackGanho(cartao, movimentos, hoje)));
}

/** Cartões prontos para as contas: Map(id -> { pct, restante }). `restante` vai sendo gasto. */
export const carteira = (db, hoje) => new Map((db.cartoes ?? []).map((c) =>
  [c.id, { pct: Number(c.cashback_pct) || 0, restante: cashbackRestante(c, db.movimentos, hoje) }]));

/**
 * Paga `valor` pela ordem dos cartões escolhidos. Um cartão com cashback é usado até atingir o
 * limite e passa-se ao seguinte; o último paga o resto, mesmo já sem cashback.
 */
export function pagarCom(ids, valor, cartoes) {
  const escolhidos = (ids ?? []).filter((id) => cartoes.has(id));
  if (valor <= 0) return [];
  if (!escolhidos.length) return [{ cartao_id: null, valor, cashback: 0 }];
  const partes = [];
  let resto = valor;
  escolhidos.forEach((id, i) => {
    const c = cartoes.get(id);
    const ultimo = i === escolhidos.length - 1;
    const ate = ultimo ? resto : c.pct > 0 ? Math.min(resto, Math.ceil((c.restante * 100) / c.pct)) : resto;
    if (ate <= 0) return;
    const cashback = Math.min(pct(ate, c.pct), c.restante);
    c.restante -= cashback;
    resto -= ate;
    partes.push({ cartao_id: id, valor: ate, cashback });
  });
  return partes;
}
