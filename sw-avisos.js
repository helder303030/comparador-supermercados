// Service worker com avisos de promoção, para os telemóveis que deixam verificar com a app fechada (Chrome no Android).
// Tudo acontece no aparelho: os produtos à espera nunca saem daqui, só se descarregam os preços públicos.
// A versão no endereço muda sempre com a do sw.js: sem isso, o Chrome falha a atualização ou junta-lhe uma cópia antiga.
import "./sw.js?v=103";
import { avisosDeEspera } from "./motor/espera.js";

const PRECOS = "https://raw.githubusercontent.com/helder303030/comparador-supermercados/precos/precos.json";
const hoje = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Lisbon" });

async function verificar() {
  const cache = await caches.open("avisos");
  const vigia = await (await cache.match("./vigia.json"))?.json();
  if (!vigia?.produtos.length || self.Notification?.permission !== "granted") return;
  const r = await fetch(PRECOS, { cache: "no-cache" });
  const { ofertas } = r.ok ? await r.json() : { ofertas: [] };
  const avisos = avisosDeEspera({ lojas: vigia.lojas, produtos: vigia.produtos, ofertas }, { hoje: hoje() });
  const vistos = new Set(vigia.vistos);
  for (const a of avisos.filter((x) => !vistos.has(x.chave))) {
    await self.registration.showNotification(a.titulo, { body: a.texto, tag: a.produto_id, icon: "app/icones/192.png", lang: "pt-PT" });
  }
  await cache.put("./vigia.json", new Response(JSON.stringify({ ...vigia, vistos: avisos.map((a) => a.chave) })));
}
self.addEventListener("periodicsync", (e) => { if (e.tag === "promocoes") e.waitUntil(verificar()); });
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window" }).then(([c]) => (c ? c.focus() : self.clients.openWindow("./"))));
});
