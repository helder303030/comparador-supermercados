// Onde e de que marca se compra cada produto. `so_lojas` ([] ou em falta = qualquer loja) e `so_marca`
// (null = qualquer, "propria" = marca da loja, ou o nome de uma marca) vivem no produto; um artigo da lista
// pode ter os seus, que valem só dessa vez. `comprado_em` prende um artigo já riscado à loja onde se comprou.
const simples = (t) => ` ${String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;
/** Marcas próprias que não levam o nome da loja. */
const MARCAS_PROPRIAS = {
  "pingo-doce": ["Nossa Fruta e Legumes", "Nossa Peixaria", "Nosso Talho", "Nossa Padaria", "Os Nossos Frescos", "Cuida Bebé", "Ultra", "Be Beauty", "Skino", "Go Active"],
  auchan: ["Cosmia", "Polegar"],
};

export const marcaDoItem = (item, produto) => (item?.so_marca !== undefined ? item.so_marca : produto.so_marca) || null;
/** Lojas onde o artigo pode ser comprado; null = qualquer uma. */
export function lojasDoItem(item, produto) {
  if (item?.comprado_em) return [item.comprado_em];
  if (item?.oferta) return [item.oferta.loja];
  const l = item?.so_lojas ?? produto.so_lojas ?? [];
  return l.length ? l : null;
}
export const podeNaLoja = (item, produto, loja) => lojasDoItem(item, produto)?.includes(loja) ?? true;

export function marcaServe(item, produto, oferta) {
  const quer = marcaDoItem(item, produto);
  // Um preço escrito à mão sem marca nem nome é do produto que a pessoa escolheu.
  if (!quer || !(oferta.marca || oferta.nome)) return true;
  const marca = simples(oferta.marca);
  const tudo = simples(`${oferta.marca ?? ""} ${oferta.nome ?? ""}`);
  if (quer !== "propria") return tudo.includes(simples(quer));
  return tudo.includes(simples(oferta.loja)) || (MARCAS_PROPRIAS[oferta.loja] ?? []).some((m) => simples(m) === marca);
}
