// Leitor de códigos de barras pela câmara. A imagem é vista só neste aparelho e nunca é guardada nem enviada.
import { html } from "../util.js";
import { abrirDialogo, campo } from "../dialogos.js";
import { codigoValido } from "../../motor/index.js";

/** Devolve uma função que lê um fotograma: a do próprio telemóvel, se existir, ou a biblioteca incluída (iPhone). */
async function criarLeitor() {
  try {
    if ("BarcodeDetector" in window && (await BarcodeDetector.getSupportedFormats()).includes("ean_13")) {
      const d = new BarcodeDetector({ formats: ["ean_13", "ean_8"] });
      return async (video) => (await d.detect(video))[0]?.rawValue ?? null;
    }
  } catch { /* usa-se a biblioteca */ }
  const { decifrar } = await import("../vendor/zxing-ean.min.js");
  const tela = document.createElement("canvas");
  const ctx = tela.getContext("2d", { willReadFrequently: true });
  return async (video) => {
    // Só a faixa do meio, onde a pessoa aponta: é mais rápido e não apanha o código do lado.
    const l = Math.round(video.videoWidth * 0.9);
    const a = Math.round(video.videoHeight * 0.5);
    const escala = Math.min(1, 900 / l);
    tela.width = Math.round(l * escala);
    tela.height = Math.round(a * escala);
    ctx.drawImage(video, (video.videoWidth - l) / 2, (video.videoHeight - a) / 2, l, a, 0, 0, tela.width, tela.height);
    const { data } = ctx.getImageData(0, 0, tela.width, tela.height);
    const cinza = new Uint8ClampedArray(tela.width * tela.height);
    for (let i = 0, j = 0; i < data.length; i += 4) cinza[j++] = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
    return decifrar(cinza, tela.width, tela.height);
  };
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
      ${campo("Ou escreve o número do código", "codigo", "", { tipo: "numero" })}`,
    aoAbrir: async (form, { fechar }) => {
      const video = form.querySelector("video");
      const estado = form.querySelector("[data-estado]");
      form.closest("dialog").addEventListener("close", () => { fechado = true; camara?.getTracks().forEach((t) => t.stop()); });
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("Este browser não deixa usar a câmara. Escreve o número.");
        camara = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } } });
        if (fechado) return camara.getTracks().forEach((t) => t.stop());
        video.srcObject = camara;
        await video.play();
        const pista = camara.getVideoTracks()[0];
        const luz = form.querySelector("[data-luz]");
        if (pista.getCapabilities?.().torch) {
          let acesa = false;
          luz.hidden = false;
          luz.addEventListener("click", () => pista.applyConstraints({ advanced: [{ torch: !acesa }] }).then(() => { acesa = !acesa; luz.textContent = acesa ? "Apagar a luz" : "Ligar a luz"; }, () => {}));
        }
        const ler = await criarLeitor();
        estado.textContent = "Aponta para o código, a um palmo de distância.";
        let anterior = null;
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
