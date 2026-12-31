// Leitura dos produtos de uma página de categoria de cada loja. Só texto → dados: não vai à rede.
import { codigoValido } from "../motor/compra.js";
import { porMedida } from "../motor/ofertas-lidas.js";
// Só se usam páginas que o robots.txt de cada site permite (nunca a pesquisa do Continente e do Auchan).
const ENTIDADES = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " ", euro: "€", ordm: "º", ordf: "ª", ccedil: "ç", Ccedil: "Ç" };
const ACENTOS = { acute: "\u0301", grave: "\u0300", circ: "\u0302", tilde: "\u0303", uml: "\u0308" };
export const decifrar = (t) => t.replace(/&(#x?[\da-f]+|\w+);/gi, (tudo, e) => {
  if (e[0] === "#") return String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1)));
  const a = e.match(/^([a-z])(acute|grave|circ|tilde|uml)$/i);
  return ENTIDADES[e] ?? (a ? (a[1] + ACENTOS[a[2]]).normalize("NFC") : tudo);
});
const texto = (h) => decifrar(h.replace(/<script[\s\S]*?<\/script>|<!--[\s\S]*?-->/g, " ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
const valor = (t) => { const n = Number(String(t ?? "").replace(/\s/g, "").replace(",", ".")); return n > 0 ? n : null; };
const json = (t) => { try { return JSON.parse(decifrar(t)); } catch { return null; } };
const um = (t, r) => t.match(r)?.[1] ?? null;
const absoluto = (u, base) => (u ? new URL(decifrar(u), base).href : null);
/** Corta a página num bloco por produto. */
const blocos = (h, r) => { const i = [...h.matchAll(r)].map((m) => m.index); return i.map((x, k) => h.slice(x, i[k + 1] ?? x + 60000)); };
/** "1,57 €/Kg" ou "5,18€/kg" → { valor, por }. */

// No Pingo Doce, "2,99 €/Kg" junto ao preço quer dizer que ele já é por kg; a medida é só o peso médio da peça.
const jaPorKg = (b) => /class="sales[^"]*">\s*<span class="value"[^>]*>\s*(?:<\/span>)?[\s\d.,]*(?:<\/span>)?\s*(?:&euro;|€)\s*\/\s*kg/i.test(b);
/** "0.4 Un | 17,45 €/Un" é, na verdade, 0,4 kg a 17,45 €/kg. */
const acertarUnidade = (t) => (/^\s*\d*\.\d+\s*un\b/i.test(t) ? t.replace(/\bun\b/gi, "Kg") : t);

/**
 * O preço riscado do Auchan. Quase sempre é o "PVPR", recomendado pela marca, que não conta como desconto: só conta o que
 * a loja diz que cobrava. O preço dos dados internos também não serve: nos artigos ao kg é o de uma peça inteira.
 */
function precosAuchan(b, preco) {
  const zona = b.slice(Math.max(0, b.search(/class="auc-price__(?:stricked|no-list)"/))).slice(0, 1500);
  const antes = valor(um(zona, /strike-through value" content="([\d.]+)"/));
  return { preco, preco_normal: antes > preco ? antes : null, pvpr: valor(um(texto(zona), /PVPR:?\s*(\d+(?:,\d{2})?)/)),
    ...(/^[\s\S]{0,700}auc-avgWeight">\s*\/\s*kg/i.test(zona) && { por_kg: true }) };
}

export const REGRA_AUCHAN = 2; // o que se leu com regras mais antigas pode ter um "preço antes" errado
const LEITORES = {
  continente: { base: "https://www.continente.pt", bloco: /data-product-tile-impression=/g, ler(b) {
    const d = json(um(b, /data-product-tile-impression='([^']*)'/) ?? "");
    const t = texto(b);
    return d && { id: d.id, nome: d.name, marca: d.brand, preco: valor(d.price), preco_normal: null,
      // O PVP recomendado é da marca, não é o preço que a loja praticava: não conta como desconto.
      pvpr: valor(um(t, /PVPR\s*(\d+,\d{2})\s*€/)), medida: um(b, /class="[^"]*pwc-tile--quantity[^"]*"[^>]*>\s*([^<]+?)\s*</),
      por_medida: porMedida(t), url: um(b, /href="([^"]*\/produto\/[^"]+)"/), imagem: um(b, /data-src="([^"]+\/images\/col\/[^"]+)"/) };
  } },
  auchan: { base: "https://www.auchan.pt", bloco: /<div class="product" data-pid=/g, ler(b) {
    const a = json(um(b, /data-gtm="([^"]*)"/) ?? "");
    return a && { id: a.id, nome: a.name, marca: a.brand, ...precosAuchan(b, valor(a.price)), medida: null,
      por_medida: porMedida(texto(b)), esgotado: /auc-product-unavailable/.test(b), url: um(b, /class="auc-product-tile__image-container[^>]*>\s*<a href="([^"]+)"/) ?? um(b, /href="([^"]+\/\d+\.html)"/), imagem: um(b, /data-src="([^"]+\/images\/hi-res\/[^"]+)"/) };
  } },
  "pingo-doce": { base: "https://www.pingodoce.pt", bloco: /<div class="product" data-pid=/g, ler(b) {
    const d = json(um(b, /data-gtm-info='([^']*)'/) ?? "")?.items?.[0];
    const unidade = acertarUnidade(texto(um(b, /class="product-unit">([\s\S]*?)<\/div>/) ?? ""));
    const antes = valor(um(b, /class="strike-through list">\s*<span class="value" content="([\d.]+)"/));
    const preco = valor(um(b, /class="sales[^"]*">\s*<span class="value" content="([\d.]+)"/)) ?? valor(d?.price);
    return d && { id: d.item_id, nome: d.item_name, marca: d.item_brand, preco, preco_normal: antes > preco ? antes : null, pvpr: null,
      medida: unidade.split("|")[0].trim() || null, por_medida: porMedida(unidade), por_kg: jaPorKg(b),
      url: um(b, /class="product-tile-image-link" href="([^"]+)"/), imagem: um(b, /class="product-tile-component-image"\s+src="([^"]+)"/) };
  } },
};
export const LOJAS = Object.keys(LEITORES);

/** Produtos com preço de uma página de categoria. Um bloco que não se perceba fica de fora, nunca com valores inventados. */
export function lerPagina(loja, html) {
  const { base, bloco, ler } = LEITORES[loja];
  const vistos = new Set();
  return blocos(html, bloco).map(ler).filter((p) => p?.id && p.nome && p.preco && !vistos.has(p.id) && vistos.add(p.id))
    .map((p) => ({ ...p, id: String(p.id), loja, url: absoluto(p.url, base), imagem: absoluto(p.imagem, base) }));
}

/** Miniatura em vez da imagem grande. */
const miniatura = (u) => u?.replace("auchan.pt/on/demandware.static", "auchan.pt/dw/image/v2/BFRC_PRD/on/demandware.static").replace(/(hi-res\/[^?]+)$/, "$1?sw=250&sh=250&sm=fit&bgcolor=FFFFFF").replace("/images/large/", "/images/medium/") ?? null;
/** EAN-13 ou EAN-8. Os de 12 algarismos (América) levam um zero à frente, como o leitor os lê. */
function codigoDeBarras(gtin) {
  let c = String(gtin ?? "").replace(/\D/g, "");
  if (c.length === 14 && c[0] === "0") c = c.slice(1);
  if (c.length === 12) c = `0${c}`;
  return codigoValido(c) ? c : "";
}
/** Um produto a partir da sua própria página (Auchan e Pingo Doce), ou null se não tiver preço. */
export function lerProduto(loja, html, url) {
  if (loja === "auchan") {
    const d = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => { try { return JSON.parse(m[1]); } catch { return null; } }).find((x) => x?.["@type"] === "Product");
    const preco = valor(d?.offers?.price);
    return preco ? { id: String(d.sku), codigo: codigoDeBarras(d.gtin), nome: d.name, marca: d.brand?.name ?? "", ...precosAuchan(html, preco), regra: REGRA_AUCHAN, medida: null, por_medida: porMedida(texto(um(html, /class="auc-measures--price-per-unit">([^<]+)</) ?? "")),
      esgotado: /OutOfStock/.test(d.offers.availability ?? ""), loja, url, imagem: miniatura(d.image?.[0]) } : null;
  }
  const b = html.slice(Math.max(0, html.search(/<div class="container product-detail/)));
  const d = json(um(b, /data-gtm-info="([^"]*)"/) ?? "")?.items?.[0];
  const preco = valor(um(b, /class="sales[^"]*">\s*<span class="value" content="([\d.]+)"/));
  if (!d || !preco) return null;
  const antes = valor(um(b.slice(0, b.indexOf("pdp-bottom-bar")), /class="strike-through list">\s*<span class="value" content="([\d.]+)"/));
  const unidade = acertarUnidade(texto(um(b, /class="product-unit-measure">([\s\S]*?)<\/h1>/) ?? ""));
  return { id: String(d.item_id), nome: d.item_name, marca: d.item_brand, preco, preco_normal: antes > preco ? antes : null, pvpr: null, medida: unidade.split("|")[0].trim() || null, por_medida: porMedida(unidade), por_kg: jaPorKg(b),
    esgotado: false, loja, url, imagem: miniatura(um(b, /<img src="([^"]+)"[^>]*itemprop="image"/)) };
}
