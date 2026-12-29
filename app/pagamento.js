// Traduz as respostas "como pagas?" para os campos usados pelo motor de cálculo.

/** Cartões presente / carregamentos com desconto que servem para pagar (ex.: ACP). */
export const prePagos = (p) => p.camada_a.filter((d) => !d.reduz_elegivel && d.modo === "percentagem");
export const doTipo = (cartoes, metodo) => cartoes.filter((c) => (metodo === "credito" ? c.cashback_pct > 0 : metodo === "debito" ? !c.cashback_pct : false));
export const saldoComprado = (d) => Object.entries(d.compra ?? {}).reduce((s, [valor, n]) => s + Number(valor) * n, 0);
/** Só há "resto" a pagar se a pessoa disse quanto comprou em cartões presente. */
export const temResto = (d) => saldoComprado(d) > 0;

/** Valida a forma de pagamento guardada e escreve-a nas camadas do perfil. */
export function aplicarForma(p, cartoes) {
  const f = p.forma ??= {};
  const pre = prePagos(p);
  const metodos = ["dinheiro", "debito", "credito"];
  if (![...metodos, ...pre.map((d) => d.id)].includes(f.metodo)) f.metodo = "debito";
  const ids = {};
  for (const [m, c] of [["metodo", "cartao"], ["compra_metodo", "compra_cartao"], ["resto_metodo", "resto_cartao"]]) {
    if (m !== "metodo" && !metodos.includes(f[m])) f[m] = "debito";
    const lista = doTipo(cartoes, f[m]);
    f[c] = lista.find((x) => x.id === f[c])?.id ?? lista[0]?.id ?? null;
    ids[m] = f[c] ? [f[c]] : [];
  }
  for (const d of pre) {
    d.ativo = d.id === f.metodo;
    d.valor_maximo = saldoComprado(d) || null;
  }
  const ativo = pre.find((d) => d.ativo);
  p.pagamento = ativo
    ? { cartao_presente: ids.compra_metodo, loja: temResto(ativo) ? ids.resto_metodo : ids.compra_metodo }
    : { cartao_presente: [], loja: ids.metodo };
  return p;
}
export const nomeMetodo = (p, uso) => {
  const pre = prePagos(p).find((d) => d.ativo);
  const f = p.forma ?? {};
  const m = uso === "cartao_presente" ? f.compra_metodo : pre ? (temResto(pre) ? f.resto_metodo : f.compra_metodo) : f.metodo;
  return { dinheiro: "Dinheiro", debito: "Débito", credito: "Crédito" }[m] ?? "Débito";
};
