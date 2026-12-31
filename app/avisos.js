// Avisos de promoção no telemóvel. O sw-avisos.js verifica os preços de tempos a tempos, mesmo com a app fechada.
import { estado, aoMudar } from "./estado.js";
import { ofertas } from "./precos.js";
import { hoje } from "./util.js";
import { avisosDeEspera } from "../motor/index.js";

const PODE = "serviceWorker" in navigator && "Notification" in window && "periodicSync" in (window.ServiceWorkerRegistration?.prototype ?? {});
export const avisos = { fase: PODE ? "desligados" : "sem_suporte" };
let relogio;

export const registarSw = () => (PODE ? navigator.serviceWorker.register("sw-avisos.js", { type: "module", updateViaCache: "none" }) : navigator.serviceWorker?.register("sw.js", { updateViaCache: "none" }));

/** Deixa ao service worker o que há para vigiar. O que a app já mostrou não volta a ser avisado. */
async function guardarVigia() {
  const produtos = estado.db.produtos.filter((p) => p.espera && !p.espera.comprado).map(({ foto, links, ...p }) => p);
  const vistos = avisosDeEspera({ lojas: estado.db.lojas, produtos, ofertas: ofertas() }, { hoje: hoje() }).map((a) => a.chave);
  await (await caches.open("avisos")).put("./vigia.json", new Response(JSON.stringify({ lojas: estado.db.lojas, produtos, vistos })));
}
const agendar = () => {
  if (avisos.fase !== "ligados") return;
  clearTimeout(relogio);
  relogio = setTimeout(() => guardarVigia().catch(() => {}), 500);
};
export async function iniciarAvisos(redesenhar) {
  if (!PODE) return;
  aoMudar(agendar);
  const reg = await navigator.serviceWorker.ready;
  if (Notification.permission !== "granted" || !(await reg.periodicSync.getTags()).includes("promocoes")) return;
  avisos.fase = "ligados";
  agendar();
  redesenhar();
}
/** Pede autorização e liga os avisos. Devolve a mensagem a mostrar. */
export async function ligarAvisos() {
  if (await Notification.requestPermission() !== "granted") return "O telemóvel não deixou. Autoriza as notificações deste site nas definições do Chrome.";
  const reg = await navigator.serviceWorker.ready;
  try { await reg.periodicSync.register("promocoes", { minInterval: 12 * 36e5 }); } catch {
    return "Instala primeiro a app: menu ⋮ do Chrome, “Adicionar ao ecrã principal”. Depois abre-a por esse ícone e tenta outra vez.";
  }
  avisos.fase = "ligados";
  await guardarVigia();
  await reg.showNotification("Avisos ligados", { body: "Aviso-te quando houver promoção no que está à espera.", icon: "app/icones/192.png", tag: "ligados" });
  return "Avisos ligados neste telemóvel";
}
