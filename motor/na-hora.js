// Preços vistos agora mesmo na página do artigo. Sem rede: só diz o que falta ver e junta o resultado às ofertas.
import { podeNaLoja } from "./escolhas.js";
import { escolherVencedor } from "./ofertas.js";

/** "loja|número do artigo" de uma oferta lida do site, ou null se foi escrita à mão. */
export function chaveArtigo(o) {
  const n = o?.id?.match(/^(?:auto|art)-(?:continente|pingo-doce|auchan)-(\w+)/)?.[1];
  return n ? `${o.loja}|${n}` : null;
}
const arred = (x) => Math.round(x * 1e4) / 1e4;

/** A oferta com o preço visto agora. `visto`: { dia, preco_normal, preco_imediato, a_peso, esgotado }. */
export function comPrecoVisto(o, visto) {
  if (!visto) return o;
  if (visto.preco_normal == null) return visto.esgotado ? { ...o, esgotado: true, data: visto.dia } : o;
  // Um preço ao quilo não serve para uma embalagem, nem o contrário.
  if (Boolean(visto.a_peso) !== Boolean(o.a_peso || o.preco_kg)) return o;
  const escala = o.preco_kg ? o.embalagem.peso_kg : 1;
  return { ...o, data: visto.dia, esgotado: Boolean(visto.esgotado), preco_normal: arred(visto.preco_normal * escala),
    preco_imediato: visto.preco_imediato == null ? null : arred(visto.preco_imediato * escala), ...(o.preco_kg && { preco_kg: visto.preco_imediato ?? visto.preco_normal }) };
}

/** Os artigos que ganham em cada loja e cujo preço ainda não se viu há pouco. Depois de vistos pode ganhar outro: repetir até vir vazio. */
export function porConfirmar(itens, produtos, ofertas, lojas, precisa) {
  const porProduto = new Map();
  for (const o of ofertas) if (lojas.includes(o.loja)) {
    const k = `${o.produto_id}|${o.variante ?? ""}`;
    if (!porProduto.has(k)) porProduto.set(k, []);
    porProduto.get(k).push(o);
  }
  const faltam = new Map();
  for (const i of itens) {
    const p = produtos.find((x) => x.id === i.produto_id);
    if (!p || i.oferta) continue; // o que já tem preço preso a esta compra não muda
    const suas = porProduto.get(`${i.produto_id}|${i.variante ?? ""}`) ?? [];
    for (const l of lojas) {
      if (!podeNaLoja(i, p, l)) continue;
      const o = escolherVencedor(i, p, suas.filter((x) => x.loja === l))?.oferta;
      const chave = chaveArtigo(o);
      if (chave && o.url && precisa(chave)) faltam.set(chave, { chave, loja: l, url: o.url });
    }
  }
  return [...faltam.values()];
}
