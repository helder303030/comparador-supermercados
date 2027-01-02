// Rede primeiro (para receber sempre a versão nova), cache quando não há internet.
const CACHE = "comparador-v79";
const BASE = ["./", "manifest.webmanifest", "data/db.json", "app/estilo.css", "app/compat.js", "app/main.js", "app/estado.js", "app/sincronizacao.js",
  "app/nuvem.js", "app/vendor/firebase.min.js", "firebase-config.js",
  "app/util.js", "app/versao.js", "app/precos.js", "app/na-hora.js", "app/atalho-continente.js", "motor/na-hora.js", "motor/regioes.js", "app/leitura-artigos.js", "app/vistas/procurar.js", "app/vistas/sites.js", "app/vistas/folhetos.js", "app/vistas/continente.js", "app/vistas/onde.js", "app/avisos.js", "motor/escolhas.js", "motor/packs.js", "motor/nas-lojas.js", "app/vistas/nas-lojas.js", "motor/meta.js", "app/vistas/meta.js", "motor/marca-propria.js", "motor/historia.js", "motor/espera.js", "motor/regras.js", "motor/ofertas-lidas.js", "motor/procura.js", "motor/equivalentes.js", "motor/mesmo-artigo.js", "motor/marca-igual.js", "app/vistas/este-artigo.js", "app/leitura.js", "app/ficheiro.js", "app/fatura.js", "app/vistas/faturas.js", "app/dialogos.js", "app/calculo.js", "app/calculo.worker.js",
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
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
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
