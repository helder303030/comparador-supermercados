// Leitura dos produtos de uma página de categoria de cada loja. Só texto → dados: não vai à rede.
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
const porMedida = (t) => { const m = t.match(/(\d+)\s*[.,]\s*(\d{2})\s*€\s*\/\s*(kg|lt?|un|dose|rolo|m)\b/i); return m ? { valor: Number(`${m[1]}.${m[2]}`), por: m[3].toLowerCase().replace("lt", "l") } : null; };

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
    const d = json(um(b, /data-gtm-new="([^"]*)"/) ?? "") ?? {};
    const a = json(um(b, /data-gtm="([^"]*)"/) ?? "");
    const preco = valor(a?.price);
    const normal = valor(d.price);
    return a && { id: a.id, nome: a.name, marca: a.brand, preco, preco_normal: normal > preco ? normal : null, pvpr: null, medida: null,
      por_medida: porMedida(texto(b)), url: um(b, /class="auc-product-tile__image-container[^>]*>\s*<a href="([^"]+)"/) ?? um(b, /href="([^"]+\/\d+\.html)"/), imagem: um(b, /data-src="([^"]+\/images\/hi-res\/[^"]+)"/) };
  } },
  "pingo-doce": { base: "https://www.pingodoce.pt", bloco: /<div class="product" data-pid=/g, ler(b) {
    const d = json(um(b, /data-gtm-info='([^']*)'/) ?? "")?.items?.[0];
    const unidade = texto(um(b, /class="product-unit">([\s\S]*?)<\/div>/) ?? "");
    const antes = valor(um(b, /class="strike-through list">\s*<span class="value" content="([\d.]+)"/));
    const preco = valor(um(b, /class="sales[^"]*">\s*<span class="value" content="([\d.]+)"/)) ?? valor(d?.price);
    return d && { id: d.item_id, nome: d.item_name, marca: d.item_brand, preco, preco_normal: antes > preco ? antes : null, pvpr: null,
      medida: unidade.split("|")[0].trim() || null, por_medida: porMedida(unidade),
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
