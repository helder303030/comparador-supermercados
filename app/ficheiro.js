// Texto de uma fatura em PDF ou fotografia. É tudo lido neste aparelho: o ficheiro não é guardado nem enviado.
import { juntarFotos, limparFoto } from "./leitura.js";

async function abrirPdf(ficheiro) {
  const pdfjs = await import("./vendor/pdf.min.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("./vendor/pdf.worker.min.mjs", import.meta.url).href;
  return pdfjs.getDocument({ data: await ficheiro.arrayBuffer(), isEvalSupported: false }).promise;
}
async function linhasPdf(doc) {
  const linhas = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const { items } = await (await doc.getPage(n)).getTextContent();
    const porY = new Map(); // junta os pedaços da mesma linha
    for (const i of items) {
      if (!i.str.trim()) continue;
      const y = [...porY.keys()].find((k) => Math.abs(k - i.transform[5]) < 3) ?? i.transform[5];
      porY.set(y, [...(porY.get(y) ?? []), i]);
    }
    for (const [, l] of [...porY].sort((a, b) => b[0] - a[0])) {
      linhas.push(l.sort((a, b) => a.transform[4] - b.transform[4]).map((i) => i.str).join(" "));
    }
  }
  return linhas;
}
export async function textoPdf(ficheiro) {
  const linhas = await linhasPdf(await abrirPdf(ficheiro));
  if (!linhas.length) throw new Error("Este PDF é uma imagem e não tem texto para ler.");
  return linhas.join("\n");
}

const MAX_PIXEIS = 7e6; // os iPhones não aceitam telas muito maiores
function tela(largura, altura) {
  const c = document.createElement("canvas");
  c.width = Math.round(largura);
  c.height = Math.round(altura);
  return c;
}
async function telaDaFoto(ficheiro) {
  const im = new Image();
  im.src = await new Promise((certo, errado) => {
    const r = new FileReader();
    r.onload = () => certo(r.result);
    r.onerror = () => errado(new Error("Não consegui abrir esta fotografia."));
    r.readAsDataURL(ficheiro);
  });
  await im.decode().catch(() => { throw new Error("Não consegui abrir esta fotografia."); });
  const e = Math.min(1, Math.sqrt(MAX_PIXEIS / (im.naturalWidth * im.naturalHeight)));
  const c = tela(im.naturalWidth * e, im.naturalHeight * e);
  c.getContext("2d", { willReadFrequently: true }).drawImage(im, 0, 0, c.width, c.height);
  return c;
}
/** Preto no branco: divide cada ponto pela luz à sua volta, para tirar as sombras. */
function limparLuz(c) {
  const ctx = c.getContext("2d", { willReadFrequently: true });
  const img = ctx.getImageData(0, 0, c.width, c.height);
  const pequena = tela(Math.ceil(c.width / 32), Math.ceil(c.height / 32));
  pequena.getContext("2d").imageSmoothingQuality = "high";
  pequena.getContext("2d").drawImage(c, 0, 0, pequena.width, pequena.height);
  const fundo = tela(c.width, c.height);
  const f = fundo.getContext("2d", { willReadFrequently: true });
  f.drawImage(pequena, 0, 0, c.width, c.height);
  const luz = f.getImageData(0, 0, c.width, c.height).data;
  const cinza = (d, i) => (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.max(0, Math.min(255, (cinza(img.data, i) / Math.max(1, cinza(luz, i)) - 0.45) * 460));
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}
// Os telemóveis mais antigos não têm estas instruções e usam a versão normal, mais lenta.
const RAPIDO = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]);
async function lerImagens(telas, aviso) {
  const pasta = new URL("./vendor/ocr/", import.meta.url).href;
  const { createWorker } = (await import("./vendor/ocr/tesseract.esm.min.js")).default;
  aviso("A preparar a leitura de fotografias (a primeira vez demora mais)…");
  let n = 0;
  const w = await createWorker("por", 1, { workerPath: `${pasta}worker.min.js`, corePath: `${pasta}tesseract-core${WebAssembly.validate(RAPIDO) ? "-simd" : ""}-lstm.wasm.js`,
    langPath: pasta.slice(0, -1), workerBlobURL: false, cacheMethod: "none",
    logger: (m) => { if (m.status === "recognizing text") aviso(`A ler a fotografia ${n} de ${telas.length}: ${Math.round(m.progress * 100)}%`); } });
  try {
    await w.setParameters({ tessedit_pageseg_mode: "6", preserve_interword_spaces: "1" });
    const textos = [];
    for (const t of telas) { n++; textos.push(limparFoto((await w.recognize(limparLuz(await t()), { rotateAuto: true })).data.text)); }
    return juntarFotos(textos);
  } finally { await w.terminate(); }
}

/** Lê um PDF, ou uma ou mais fotografias da mesma fatura, de cima para baixo. Devolve { texto, foto }. */
export async function lerFicheiros(ficheiros, aviso = () => {}) {
  const ePdf = (f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name);
  const pdfs = ficheiros.filter(ePdf);
  if (pdfs.length && ficheiros.length > 1) throw new Error("Escolhe um PDF de cada vez, ou só fotografias da mesma fatura.");
  if (!pdfs.length) return { texto: await lerImagens(ficheiros.map((f) => () => telaDaFoto(f)), aviso), foto: true };
  aviso("A ler o PDF…");
  const doc = await abrirPdf(pdfs[0]);
  const linhas = await linhasPdf(doc);
  if (linhas.length) return { texto: linhas.join("\n"), foto: false };
  // PDF digitalizado: cada página é uma imagem.
  return { foto: true, texto: await lerImagens(Array.from({ length: Math.min(doc.numPages, 6) }, (_, i) => async () => {
    const pagina = await doc.getPage(i + 1);
    const base = pagina.getViewport({ scale: 1 });
    const v = pagina.getViewport({ scale: Math.min(1400 / base.width, Math.sqrt(MAX_PIXEIS / (base.width * base.height))) });
    const c = tela(v.width, v.height);
    await pagina.render({ canvasContext: c.getContext("2d", { willReadFrequently: true }), viewport: v }).promise;
    return c;
  }), aviso) };
}
