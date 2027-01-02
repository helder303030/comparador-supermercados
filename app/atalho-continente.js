// Atalho (favorito do browser) que a pessoa toca na página do Continente que tem aberta: passa à app os produtos que
// está a ver. Não abre páginas sozinho nem envia nada para servidores: os dados vão no endereço, depois do "#".
// Com mais de 2000 produtos não cabem no endereço: ficam num documento do telemóvel, que a pessoa abre na app.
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
      if (!d.id || !d.name || !(Number(d.price) > 0) || visto[d.id] || lista.length > 9999) return;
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
  if (lista.length > 2000) {
    const d = new Date();
    const dia = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ v: 6, continente: 1, dia, lista })], { type: "application/json" }));
    a.download = `produtos-continente-${dia}-${lista.length}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => alert(`${lista.length} produtos guardados num documento, nas Transferências. Agora abre a app: Dados, Produtos do Continente, Abrir documento do atalho.`), 800);
    return;
  }
  // O Android fecha a app se o endereço for muito grande (700 produtos eram 400 mil letras): vai comprimido.
  const json = () => JSON.stringify({ v: 6, lista, texto: linhas.join("\n") });
  const normal = () => {
    if (encodeURIComponent(json()).length > 200000) lista.forEach((x) => { x[7] = ""; });
    while (encodeURIComponent(json()).length > 200000) lista.length = Math.floor(lista.length * 0.8);
    location.href = `${app}#continente=${encodeURIComponent(json())}`;
  };
  if (typeof CompressionStream === "undefined") { normal(); return; }
  const comprimir = () => new Response(new Blob([json()]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer();
  comprimir().then((b) => {
    if (b.byteLength < 145000) return b;
    // Ainda grande de mais: vão sem as imagens.
    lista.forEach((x) => { x[7] = ""; });
    return comprimir();
  }).then((b) => {
    let s = "";
    new Uint8Array(b).forEach((x) => { s += String.fromCharCode(x); });
    location.href = `${app}#continente=z${btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}`;
  }).catch(normal);
}
export const atalho = (app) => `javascript:(${apanhar.toString().replace(/^\s*\/\/.*$/gm, "").replace(/\/\*.*?\*\//g, "").replace(/\s*\n\s*/g, " ")})(${JSON.stringify(app)});void 0`.replace(/%/g, "%25");

const MAXIMO = 5e6; // letras depois de descomprimido: muito acima de 2000 produtos
async function descomprimir(t) {
  const b = Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  const leitor = new Blob([b]).stream().pipeThrough(new DecompressionStream("deflate")).getReader();
  const texto = new TextDecoder();
  let r = "";
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) return r + texto.decode();
    r += texto.decode(value, { stream: true });
    if (r.length > MAXIMO) { leitor.cancel(); throw new Error("grande de mais"); }
  }
}
/** O que veio do atalho → { artigos, texto }. Vem de fora: só passa o que tiver a forma esperada. */
export async function lerAtalho(hash) {
  let d;
  const dados = hash.slice(MARCA.length);
  try { d = JSON.parse(dados.startsWith("z") ? await descomprimir(dados.slice(1)) : decodeURIComponent(dados)); } catch { return null; }
  return Array.isArray(d?.lista) ? limpar(d, 2000) : null;
}
/** O documento que o atalho guarda quando os produtos são mais de 2000. `dia`: de quando são os preços. */
export function lerDocumento(texto, hoje) {
  let d;
  try { d = JSON.parse(texto); } catch { return null; }
  if (!d?.continente || !Array.isArray(d.lista) || !/^\d{4}-\d\d-\d\d$/.test(d.dia)) return null;
  return { ...limpar(d, 10000), dia: d.dia < hoje ? d.dia : hoje };
}
function limpar(d, maximo) {
  const t = (x) => String(x ?? "").slice(0, 300);
  const artigos = d.lista.slice(0, maximo).filter((x) => Array.isArray(x) && /^\w{1,20}$/.test(x[0]) && x[1] && x[3] > 0 && x[3] < 10000).map(([id, nome, marca, preco, medida, por, url, imagem, categoria]) => {
    const por_medida = porMedida(t(por));
    // "1,99 €/kg" igual ao preço, sem embalagem de peso certo: vende-se ao quilo.
    const quantidade = t(medida).replace(/^(emb|quant)\.?\s*/i, "").replace(/[()]/g, " ").trim();
    const por_kg = por_medida?.por === "kg" && Math.abs(por_medida.valor - preco) < 0.005 && !/\d/.test(quantidade.replace(/\b1 ?kg\b/i, ""));
    return { loja: "continente", id: t(id), nome: t(nome), marca: t(marca), preco: Number(preco), preco_normal: null, medida: quantidade || null, por_medida: por_kg ? null : por_medida, por_kg,
      endereco: /^https:\/\/www\.continente\.pt\/produto\/[^\s"'<>]+$/.test(url) ? url : null, imagem: /^https:\/\/www\.continente\.pt\/[^\s"'<>]+$/.test(imagem) ? imagem : null, categoria: t(categoria) || null };
  });
  // O atalho guardado no Chrome antes de 02/01/2027 só trazia 200 de cada vez; o seguinte, com muitos, fechava a app no Android.
  return { artigos, antigo: d.lista.length > 0 && !(d.v >= 4) || d.v === 4 && d.lista.length >= 1000 || d.v === 5 && d.lista.length >= 2000, // o 4 só trazia 1000 e o 5, 2000
    texto: String(d.texto ?? "").slice(0, 60000) };
}
