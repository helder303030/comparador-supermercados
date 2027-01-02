// Os ficheiros da app saem do telemóvel: pedi-los todos à internet a cada abertura demorava segundos.
// Uma versão nova traz outro CACHE, descarrega-se inteira e a app recomeça com ela (app/versao.js). O resto: rede primeiro.
const CACHE = "comparador-v122";
const BASE = ["./", "manifest.webmanifest", "data/db.json", "app/estilo.css", "app/compat.js", "app/main.js", "app/estado.js", "app/artigos-continente.js", "app/vistas/continente-base.js", "motor/codigos-iguais.js", "app/sincronizacao.js",
  "app/nuvem.js", "app/vendor/firebase.min.js", "firebase-config.js",
  "app/util.js", "app/versao.js", "app/precos.js", "app/na-hora.js", "app/atalho-continente.js", "motor/na-hora.js", "motor/regioes.js", "app/leitura-artigos.js", "app/vistas/procurar.js", "app/vistas/sites.js", "app/vistas/folhetos.js", "app/vistas/continente.js", "app/vistas/onde.js", "app/avisos.js", "motor/escolhas.js", "motor/packs.js", "motor/nas-lojas.js", "app/vistas/nas-lojas.js", "motor/meta.js", "app/vistas/meta.js", "motor/marca-propria.js", "motor/historia.js", "motor/espera.js", "motor/regras.js", "motor/regras-mais.js", "motor/setores.js", "motor/ofertas-lidas.js", "motor/procura.js", "motor/equivalentes.js", "motor/mesmo-artigo.js", "motor/parecidos.js", "motor/maquinas.js", "motor/marca-igual.js", "app/vistas/este-artigo.js", "app/leitura.js", "app/ficheiro.js", "app/fatura.js", "app/vistas/faturas.js", "app/dialogos.js", "app/calculo.js", "app/calculo.worker.js",
  "app/vistas/lista.js", "app/vistas/compra.js", "app/vistas/leitor.js", "app/vistas/juntar-codigo.js", "app/vistas/confirmar-codigo.js", "app/vistas/atualizar-continente.js", "app/vistas/carrinho-continente.js", "motor/carrinho-ia.js", "app/talao-lista.js", "app/vistas/talao-lista.js", "motor/por-atualizar.js", "motor/pedido-ia.js", "app/vistas/confirmar-etiqueta.js", "app/vendor/zxing-ean.min.js", "motor/compra.js", "app/vistas/catalogo.js", "app/vistas/descontos.js", "app/vistas/orcamento.js",
  "app/vistas/lojas.js", "app/vistas/dados.js", "app/icones/192.png", "motor/index.js", "motor/cartoes.js", "app/vistas/cartoes.js", "app/pagamento.js", "app/listas.js", "app/imagem.js", "app/vistas/corredores.js", "app/vistas/listas.js", "motor/util.js",
  "motor/ofertas.js", "motor/taloes.js", "motor/descontos.js", "motor/orcamento.js"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BASE.map((u) => new Request(u, { cache: "no-cache" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k.startsWith("comparador-") && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
const DA_APP = new Set(BASE.map((u) => new URL(u, self.location).href));
/** De 6 em 6 horas, em fundo, confirma que nenhum ficheiro ficou antigo. Trocam-se todos juntos ou nenhum. */
let aRenovar = null;
async function renovar() {
  const cache = await caches.open(CACHE);
  const ultima = Number(await (await cache.match("./renovado"))?.text() ?? 0);
  if (Date.now() - ultima < 6 * 36e5) return;
  await cache.put("./renovado", new Response(String(Date.now())));
  if (!ultima) return; // acabada de instalar
  await new Promise((r) => setTimeout(r, 10000)); // primeiro deixa a app abrir
  const novos = await Promise.all(BASE.map(async (u) => [u, await fetch(new Request(u, { cache: "no-cache" }))]));
  if (novos.every(([, r]) => r.ok)) await Promise.all(novos.map(([u, r]) => cache.put(u, r)));
}
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  // A leitura de fotografias pesa vários MB e não muda: descarrega-se uma vez, sem limite de tempo.
  if (e.request.url.includes("/vendor/ocr/")) return e.respondWith((async () => {
    const cache = await caches.open("leitura-fotos-1");
    const guardado = await cache.match(e.request);
    if (guardado) return guardado;
    const r = await fetch(e.request);
    if (r.ok) e.waitUntil(cache.put(e.request, r.clone()));
    return r;
  })());
  const semPergunta = e.request.url.split(/[?#]/)[0];
  if (e.request.mode === "navigate") e.waitUntil((aRenovar ??= renovar().catch(() => {}).finally(() => { aRenovar = null; })));
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (DA_APP.has(semPergunta)) {
      const daqui = await cache.match(semPergunta);
      if (daqui) return daqui;
    }
    try {
      // "no-cache": pergunta sempre ao site se mudou; senão, o telemóvel ficava até 10 minutos com a versão antiga.
      const r = await fetch(e.request, { cache: "no-cache", signal: AbortSignal.timeout?.(6000) });
      if (r.ok) e.waitUntil(cache.put(e.request, r.clone()));
      return r;
    } catch (erro) {
      const guardado = await cache.match(e.request, { ignoreSearch: true }) ??
        (e.request.mode === "navigate" ? await cache.match("./") : null);
      if (guardado) return guardado;
      throw erro;
    }
  })());
});
