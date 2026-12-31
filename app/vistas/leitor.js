// Leitor de códigos de barras pela câmara. A imagem é vista só neste aparelho e nunca é guardada nem enviada.
import { html } from "../util.js";
import { abrirDialogo, campo } from "../dialogos.js";
import { codigoValido } from "../../motor/index.js";

/** Em alguns telemóveis o leitor próprio nunca chega a responder: não se fica à espera dele. */
const noMaximo = (promessa, ms) => Promise.race([promessa, new Promise((_, falha) => setTimeout(() => falha(new Error("demorou")), ms))]);
/** O leitor do próprio telemóvel (Android), ou null. */
async function doTelemovel() {
  try {
    if ("BarcodeDetector" in window && (await noMaximo(BarcodeDetector.getSupportedFormats(), 1500)).includes("ean_13")) {
      const d = new BarcodeDetector({ formats: ["ean_13", "ean_8"] });
      return async (fonte) => (await d.detect(fonte)).map((x) => x.rawValue).find(codigoValido) ?? null;
    }
  } catch { /* usa-se a biblioteca */ }
  return null;
}
/** A biblioteca incluída: `parte` = [largura, altura] do meio da imagem, `deitado` = código de lado. */
async function daBiblioteca() {
  const { decifrar } = await import("../vendor/zxing-ean.min.js");
  const tela = document.createElement("canvas");
  const ctx = tela.getContext("2d", { willReadFrequently: true });
  return (fonte, largura, altura, parte, maximo, deitado = false) => {
    const l = Math.round(largura * parte[0]);
    const a = Math.round(altura * parte[1]);
    const escala = Math.min(1, maximo / Math.max(l, a));
    const w = Math.round(l * escala);
    const h = Math.round(a * escala);
    tela.width = deitado ? h : w;
    tela.height = deitado ? w : h;
    if (deitado) { ctx.translate(h, 0); ctx.rotate(Math.PI / 2); }
    ctx.drawImage(fonte, (largura - l) / 2, (altura - a) / 2, l, a, 0, 0, w, h);
    const { data } = ctx.getImageData(0, 0, tela.width, tela.height);
    const cinza = new Uint8ClampedArray(tela.width * tela.height);
    for (let i = 0, j = 0; i < data.length; i += 4) cinza[j++] = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
    const c = decifrar(cinza, tela.width, tela.height);
    return codigoValido(c) ? c : null;
  };
}
/** Lê um fotograma. O leitor de alguns telemóveis falha em garrafas e etiquetas curvas: tenta-se sempre também a biblioteca. */
async function criarLeitor() {
  let nativo = await doTelemovel();
  const biblioteca = await daBiblioteca().catch((e) => { if (!nativo) throw e; return null; });
  let vez = 0;
  return async (video) => {
    const c = nativo && await noMaximo(nativo(video), 1500).catch((e) => { if (biblioteca && e.message === "demorou") nativo = null; return null; });
    if (c || !biblioteca) return c;
    // Sobretudo a faixa do meio, onde a pessoa aponta; de vez em quando a imagem toda e o código de lado.
    vez = (vez + 1) % 4;
    const [parte, deitado] = [[[0.9, 0.5], false], [[0.6, 0.5], false], [[1, 1], false], [[0.9, 0.9], true]][vez];
    return biblioteca(video, video.videoWidth, video.videoHeight, parte, 1000, deitado);
  };
}
/** Lê o código numa fotografia. Não sai do telemóvel nem fica guardada. */
export async function lerNaFoto(ficheiro) {
  const img = await createImageBitmap(ficheiro);
  try {
    const nativo = await doTelemovel();
    const c = nativo && await noMaximo(nativo(img), 3000).catch(() => null);
    if (c) return c;
    const biblioteca = await daBiblioteca();
    for (const maximo of [1000, 1800]) for (const parte of [[1, 1], [0.6, 0.6], [0.35, 0.35]]) for (const deitado of [false, true]) {
      const lido = biblioteca(img, img.width, img.height, parte, maximo, deitado);
      if (lido) return lido;
    }
    return null;
  } finally { img.close(); }
}
const FALHAS = { NotAllowedError: "Não há autorização para usar a câmara. Autoriza-a nas definições do browser para este site, ou escreve o número.",
  NotFoundError: "Não encontrei nenhuma câmara. Escreve o número.", NotReadableError: "A câmara está a ser usada por outra app. Fecha-a e tenta outra vez." };

/** Abre a câmara e chama `lido(codigo)` com o primeiro código válido. */
export function lerCodigoDeBarras(lido) {
  let camara = null;
  let fechado = false;
  const d = abrirDialogo({
    titulo: "Ler código de barras", botao: "Usar este número",
    corpo: html`<div class="camara"><video playsinline muted autoplay></video><span></span></div>
      <p class="nota" data-estado role="status">A abrir a câmara…</p>
      <button type="button" class="btn" data-luz hidden>Ligar a luz</button>
      <label class="btn foto-codigo">📷 Tirar foto ao código<input type="file" accept="image/*" capture="environment" name="foto" hidden></label>
      ${campo("Ou escreve o número do código", "codigo", "", { tipo: "numero" })}`,
    aoAbrir: async (form, { fechar }) => {
      const video = form.querySelector("video");
      const estado = form.querySelector("[data-estado]");
      form.elements.foto.addEventListener("change", async (ev) => {
        const [f] = ev.target.files;
        ev.target.value = "";
        if (!f) return;
        estado.textContent = "A ler a fotografia…";
        const c = await lerNaFoto(f).catch(() => null);
        if (fechado) return;
        if (c) { fechar(); return lido(c); }
        estado.textContent = "Não consegui ler esta foto. Tira outra mais perto, com as barras direitas, ou escreve o número.";
      });
      form.closest("dialog").addEventListener("close", () => { fechado = true; camara?.getTracks().forEach((t) => t.stop()); });
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("Este browser não deixa usar a câmara. Escreve o número.");
        camara = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
        if (fechado) return camara.getTracks().forEach((t) => t.stop());
        video.srcObject = camara;
        await video.play();
        const pista = camara.getVideoTracks()[0];
        if (pista.getCapabilities?.().focusMode?.includes("continuous")) pista.applyConstraints({ advanced: [{ focusMode: "continuous" }] }).catch(() => {});
        const luz = form.querySelector("[data-luz]");
        if (pista.getCapabilities?.().torch) {
          let acesa = false;
          luz.hidden = false;
          luz.addEventListener("click", () => pista.applyConstraints({ advanced: [{ torch: !acesa }] }).then(() => { acesa = !acesa; luz.textContent = acesa ? "Apagar a luz" : "Ligar a luz"; }, () => {}));
        }
        const ler = await criarLeitor();
        estado.textContent = "Aponta para o código, a um palmo de distância.";
        let anterior = null;
        const inicio = Date.now();
        let ajudou = false;
        while (!fechado) {
          const c = video.videoWidth ? await ler(video).catch(() => null) : null;
          if (fechado) return;
          // Duas leituras iguais seguidas, para não aceitar um número mal lido.
          if (codigoValido(c) && c === anterior) {
            navigator.vibrate?.(60);
            fechar();
            return lido(c);
          }
          if (c) anterior = c;
          if (!ajudou && Date.now() - inicio > 8000) {
            ajudou = true;
            estado.textContent = "Não está a dar? Afasta um pouco o telemóvel, evita reflexos, ou toca em “Tirar foto ao código”.";
          }
          await new Promise((r) => setTimeout(r, 90));
        }
      } catch (e) {
        if (!fechado) estado.textContent = FALHAS[e.name] ?? e.message;
      }
    },
    guardar: (f) => {
      const c = f.elements.codigo.value.replace(/\D/g, "");
      if (!codigoValido(c)) return "Esse número não está certo. São 13 ou 8 algarismos, por baixo das barras.";
      setTimeout(() => lido(c));
    },
  });
  return d;
}
