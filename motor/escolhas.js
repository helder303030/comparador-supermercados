// Onde e de que marca se compra cada produto. `so_lojas` ([] ou em falta = qualquer loja) e `so_marca`
// (null = qualquer, "propria" = marca da loja, ou o nome de uma marca) vivem no produto; um artigo da lista
// pode ter os seus, que valem só dessa vez. `comprado_em` prende um artigo já riscado à loja onde se comprou.
import { lerPack, servePack } from "./packs.js";

const simples = (t) => ` ${String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;
/** Marcas próprias que não levam o nome da loja. */
export const MARCAS_PROPRIAS = {
  "pingo-doce": ["Nossa Fruta e Legumes", "Nossa Peixaria", "Nosso Talho", "Nossa Padaria", "Os Nossos Frescos", "Cuida Bebé", "Ultra", "Be Beauty", "Skino", "Go Active", "Pura Vida", "ActivPet", "Kitty", "Comida Fresca"],
  auchan: ["Cosmia", "Cosmia Men", "Cosmia Bio", "Polegar", "Pouce", "Actuel"],
};

export const marcaDoItem = (item, produto) => (item?.so_marca !== undefined ? item.so_marca : produto.so_marca) || null;
/** Lojas onde o artigo pode ser comprado; null = qualquer uma. */
export function lojasDoItem(item, produto) {
  if (item?.comprado_em) return [item.comprado_em];
  if (item?.oferta) return [item.oferta.loja];
  const l = item?.so_lojas ?? produto.so_lojas ?? [];
  return l.length ? l : null;
}
/** O artigo como se não houvesse preferência de loja, para a comparação ser a mesma em todas. Um artigo apanhado fora do plano só existe onde se viu. */
export function semPreferencia(item, produto) {
  if (item.oferta || (!item.comprado_em && !lojasDoItem(item, produto) && !marcaDoItem(item, produto))) return item;
  const { comprado_em, apanhados, ...resto } = item;
  return { ...resto, so_lojas: [], livre: true };
}
export const podeNaLoja = (item, produto, loja) => lojasDoItem(item, produto)?.includes(loja) ?? true;

/** Tamanho de cada garrafa ou pacote de bebida, em litros: [mínimo, máximo]. */
export const TAMANHOS = { pequena: [0, 0.35], media: [0.35, 0.76], grande: [0.76, Infinity] };
export const tamanhoDoItem = (item, produto) => (item?.tamanho !== undefined ? item.tamanho : produto.tamanho) || null;
/** Nos ovos, a mesma escolha diz como vivem as galinhas. */
export const TIPOS_OVO = ["solo", "ar-livre", "bio"];
export function tipoDoOvo({ nome, marca, url }) {
  const t = simples(`${nome ?? ""} ${marca ?? ""} ${url ?? ""}`);
  return / (bio|biologicos?) /.test(t) ? "bio" : / ar livre /.test(t) ? "ar-livre" : / solo /.test(t) ? "solo" : null;
}
function tamanhoServe(item, produto, oferta) {
  const quer = tamanhoDoItem(item, produto);
  if (TIPOS_OVO.includes(quer)) return tipoDoOvo(oferta) === quer;
  const e = oferta.embalagem;
  const t = TAMANHOS[quer];
  if (!t || !(e?.volume_l > 0)) return !t;
  const cada = e.volume_l / (e.unidades || 1);
  return cada > t[0] && cada <= t[1];
}

/**
 * Pedido em pack, e esta embalagem é de outro tamanho: compara-se na mesma por litro ou por kg, como tudo o resto.
 * Conta quando a loja não tem o tamanho pedido, e sugere-se quando sai mais barata. Um tamanho escolhido de propósito (pequenas, grandes) mantém-se.
 */
export const outroTamanho = (item, produto, oferta) => {
  const p = lerPack(item?.unidade);
  return !!p && !servePack(item.unidade, oferta) && marcaServe({ ...item, unidade: p.metrica }, produto, oferta);
};

/** A oferta é da marca e do tamanho que a pessoa quer. */
export function marcaServe(item, produto, oferta) {
  if (!tamanhoServe(item, produto, oferta) || !servePack(item?.unidade, oferta)) return false;
  const quer = marcaDoItem(item, produto);
  // Um preço escrito à mão sem marca nem nome é do produto que a pessoa escolheu.
  if (!quer || oferta.parecido || !(oferta.marca || oferta.nome)) return true;
  const tudo = simples(`${oferta.marca ?? ""} ${oferta.nome ?? ""}`);
  // A comparar, "só Pingo Doce" na marca vale pela marca própria de cada loja.
  if (item?.livre && ["continente", ...Object.keys(MARCAS_PROPRIAS)].some((l) => simples(l) === simples(quer)) && eMarcaPropria(oferta)) return true;
  if (quer !== "propria") return tudo.includes(simples(quer));
  return eMarcaPropria(oferta);
}
/**
 * Os preços para comparar: onde a loja não tem o artigo ou a marca que se escolheu, juntam-se os do mais parecido
 * (`parecido: true`). Nunca servem para a compra.
 */
export function comParecidas(db, itens) {
  const meus = new Set(itens.filter((i) => !i.oferta).map((i) => i.produto_id));
  const mais = (db.parecidas ?? []).filter((o) => meus.has(o.produto_id));
  const ja = new Set();
  for (const i of itens) {
    const p = db.produtos.find((x) => x.id === i.produto_id);
    if (i.oferta || !p || !marcaDoItem(i, p)) continue;
    const suas = (db.ofertas ?? []).filter((o) => o.produto_id === i.produto_id && !o.esgotado && (o.variante ?? null) === (i.variante ?? null));
    for (const loja of new Set(suas.map((o) => o.loja))) {
      const daLoja = suas.filter((o) => o.loja === loja);
      if (daLoja.some((o) => marcaServe(i, p, o))) continue;
      for (const o of daLoja) if (!ja.has(o.id)) { ja.add(o.id); mais.push({ ...o, parecido: true }); }
    }
  }
  return mais.length ? { ...db, ofertas: [...(db.ofertas ?? []), ...mais] } : db;
}
/** O artigo é de marca própria da sua loja. */
export function eMarcaPropria({ loja, marca, nome }) {
  return simples(`${marca ?? ""} ${nome ?? ""}`).includes(simples(loja)) || (MARCAS_PROPRIAS[loja] ?? []).some((m) => simples(m) === simples(marca));
}
