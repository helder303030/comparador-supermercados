// Todos os valores monetários internos são cêntimos inteiros.
export const cent = (euros) => Math.round((Number(euros) || 0) * 100 + 1e-7);
export const euros = (centimos) => Math.round(centimos) / 100;
export const pct = (centimos, percentagem) =>
  Math.round((centimos * (Number(percentagem) || 0)) / 100 + 1e-7);
export const soma = (lista, fn = (x) => x) => lista.reduce((t, x) => t + fn(x), 0);

/** Chave única de preços e pesquisas: produto + variante. */
export const chaveProduto = (produtoId, variante) => `${produtoId}::${variante ?? "_"}`;

/** Reparte um desconto (cêntimos) proporcionalmente, sem perder cêntimos. */
export function repartir(desconto, valores) {
  const total = soma(valores);
  if (total <= 0) return valores.map(() => 0);
  const alvo = Math.min(desconto, total);
  let acumulado = 0;
  let atribuido = 0;
  return valores.map((v) => {
    acumulado += v;
    const parte = Math.round((alvo * acumulado) / total) - atribuido;
    atribuido += parte;
    return parte;
  });
}

export const numeroPt = (n, casas = 2) => n.toFixed(casas).replace(".", ",");
