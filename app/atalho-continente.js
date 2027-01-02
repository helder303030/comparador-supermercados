// Atalho (favorito do browser) que a pessoa toca na página do Continente que tem aberta: passa à app os produtos que
// está a ver. Não abre páginas sozinho nem envia nada para servidores: os dados vão no endereço, depois do "#".
import { porMedida } from "../motor/ofertas-lidas.js";

export const MARCA = "#continente=";
/** Corre na página do Continente: não pode usar nada daqui de fora. */
function apanhar(app) {
  const limpo = (t) => (t || "").replace(/\s+/g, " ").trim();
  const texto = (e, s) => { const x = e.querySelector(s); return x ? limpo(x.textContent) : ""; };
  const lista = [];
  const visto = {};
  document.querySelectorAll("[data-product-tile-impression]").forEach((e) => {
    try {
      const d = JSON.parse(e.getAttribute("data-product-tile-impression"));
      if (!d.id || !d.name || !(Number(d.price) > 0) || visto[d.id] || lista.length > 999) return;
      visto[d.id] = 1;
      const a = e.querySelector('a[href*="/produto/"]');
      const i = [...e.querySelectorAll("img")].map((x) => x.getAttribute("data-src") || x.src).find((u) => /\/images\/col\//.test(u));
      const m = limpo(e.textContent).match(/\d+(?:[.,]\d+)?\s*€\s*\/\s*(?:kg|lt?|un|dose|rolo|mt?)\b/i);
      lista.push([String(d.id), limpo(d.name), limpo(d.brand), Number(d.price), texto(e, "[class*=pwc-tile--quantity]"), m ? m[0] : "", a ? a.href.split(/[?#]/)[0] : "", i || "", limpo(String(d.category || d.categoryName || d.item_category || "")).slice(0, 120)]);
    } catch (x) { /* um produto que não se percebe fica de fora */ }
  });
  // Página com outro desenho: só as linhas à volta dos preços, nunca a página toda (pode ter dados da conta).
  let linhas = [];
  if (!lista.length) {
    const t = document.body.innerText.split(/\n/).map(limpo).filter(Boolean);
    const fica = {};
    t.forEach((l, k) => { if (/^(emb|quant|peso|garrafa|frasco|lata|caixa|saco|pack)\b.*\d/i.test(l)) for (let n = k - 1; n < k + 9; n++) if (n === k - 1 || n === k || /€/.test(t[n] || "")) fica[n] = 1; });
    linhas = Object.keys(fica).map(Number).sort((a, b) => a - b).map((n) => t[n]).filter(Boolean).slice(0, 600);
  }
  if (!lista.length && !linhas.length) { alert("Não vi produtos com preço nesta página do Continente."); return; }
  const endereco = () => `${app}#continente=${encodeURIComponent(JSON.stringify({ v: 3, lista, texto: linhas.join("\n") }))}`;
  // O Chrome não abre endereços com mais de 2 milhões de letras: nesse caso vão sem as imagens.
  if (endereco().length > 1900000) lista.forEach((x) => { x[7] = ""; });
  location.href = endereco();
}
export const atalho = (app) => `javascript:(${apanhar.toString().replace(/^\s*\/\/.*$/gm, "").replace(/\/\*.*?\*\//g, "").replace(/\s*\n\s*/g, " ")})(${JSON.stringify(app)});void 0`.replace(/%/g, "%25");

/** O que veio do atalho → { artigos, texto }. Vem de fora: só passa o que tiver a forma esperada. */
export function lerAtalho(hash) {
  let d;
  try { d = JSON.parse(decodeURIComponent(hash.slice(MARCA.length))); } catch { return null; }
  if (!Array.isArray(d?.lista)) return null;
  const t = (x) => String(x ?? "").slice(0, 300);
  const artigos = d.lista.slice(0, 1000).filter((x) => Array.isArray(x) && /^\w{1,20}$/.test(x[0]) && x[1] && x[3] > 0 && x[3] < 10000).map(([id, nome, marca, preco, medida, por, url, imagem, categoria]) => {
    const por_medida = porMedida(t(por));
    // "1,99 €/kg" igual ao preço, sem embalagem de peso certo: vende-se ao quilo.
    const quantidade = t(medida).replace(/^(emb|quant)\.?\s*/i, "").replace(/[()]/g, " ").trim();
    const por_kg = por_medida?.por === "kg" && Math.abs(por_medida.valor - preco) < 0.005 && !/\d/.test(quantidade.replace(/\b1 ?kg\b/i, ""));
    return { loja: "continente", id: t(id), nome: t(nome), marca: t(marca), preco: Number(preco), preco_normal: null, medida: quantidade || null, por_medida: por_kg ? null : por_medida, por_kg,
      endereco: /^https:\/\/www\.continente\.pt\/produto\/[^\s"'<>]+$/.test(url) ? url : null, imagem: /^https:\/\/www\.continente\.pt\/[^\s"'<>]+$/.test(imagem) ? imagem : null, categoria: t(categoria) || null };
  });
  // O atalho guardado no Chrome antes de 02/01/2027 só trazia 200 de cada vez e não dizia a categoria.
  return { artigos, antigo: d.lista.length > 0 && !(d.v >= 3), texto: String(d.texto ?? "").slice(0, 60000) };
}
