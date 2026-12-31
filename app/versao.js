// A app atualiza-se sozinha: ao abrir, ao voltar a ela e de 15 em 15 minutos vê se há versão nova.
const VISTA = "comparador-vista";
/** Separador onde a pessoa estava antes de a app se atualizar. */
export function vistaAnterior() {
  try { const v = sessionStorage.getItem(VISTA); sessionStorage.removeItem(VISTA); return v; } catch { return null; }
}

/** Recomeça com a versão nova, mas nunca a meio de uma janela aberta ou de um número a ser escrito. Os dados já estão guardados. */
export function vigiarVersao(registo, vistaAtual) {
  const sw = navigator.serviceWorker;
  if (!sw) return;
  let nova = false;
  const antes = sw.controller; // na primeira vez que se abre a app não há nada para atualizar
  const recomecar = () => {
    if (!nova || document.querySelector("dialog[open]") || document.activeElement?.matches("input,select,textarea")) return;
    nova = false;
    try { sessionStorage.setItem(VISTA, vistaAtual()); } catch { /* fica no primeiro separador */ }
    location.reload();
  };
  sw.addEventListener("controllerchange", () => { if (antes) { nova = true; recomecar(); } });
  setInterval(recomecar, 2000);
  let vista = 0;
  const ver = () => {
    if (document.visibilityState !== "visible" || Date.now() - vista < 30000) return;
    vista = Date.now();
    registo.then((r) => r?.update()).catch(() => {}); // sem internet: fica para a próxima
  };
  document.addEventListener("visibilitychange", ver);
  setInterval(ver, 15 * 60000);
  ver();
}
/** Número da versão instalada neste telemóvel, ou null. */
export const versao = async () => (await caches.keys()).map((k) => Number(k.match(/^comparador-v(\d+)$/)?.[1])).filter(Boolean).sort((a, b) => b - a)[0] ?? null;
