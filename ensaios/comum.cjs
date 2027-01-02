// Carregado antes de cada ensaio (node -r): preços guardados em `dados/`, a data do dia em que se guardaram e nada de pedidos à internet.
const fs = require("fs"), path = require("path"), playwright = require("playwright");
const D = process.env.ENSAIOS_DADOS;
const PONTO = '<svg xmlns="http://www.w3.org/2000/svg" width="88" height="88"><rect width="88" height="88" fill="#cde"/></svg>';
let ean;
function dados(url) {
  const nome = new URL(url).pathname.split("/").slice(4).join("/"); // depois de utilizador/projeto/ramo
  if (nome.startsWith("ean/")) return (ean ??= JSON.parse(fs.readFileSync(path.join(D, "ean.json"), "utf8")))[nome] ?? null;
  const f = path.join(D, path.basename(nome));
  return fs.existsSync(f) ? fs.readFileSync(f) : null;
}
/** O relógio anda, mas a partir do dia dos preços guardados. */
const relogio = (dia) => {
  const Certo = Date, atraso = Certo.parse(dia) - Certo.now();
  globalThis.Date = class extends Certo { constructor(...a) { super(...(a.length ? a : [Certo.now() + atraso])); } static now() { return Certo.now() + atraso; } };
};
const lancar = playwright.chromium.launch.bind(playwright.chromium);
playwright.chromium.launch = async (...a) => {
  const b = await lancar(...a);
  const novo = b.newContext.bind(b);
  b.newContext = async (...x) => {
    const c = await novo(...x);
    await c.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), (r) => {
      const url = r.request().url();
      if (r.request().resourceType() === "image") return r.fulfill({ contentType: "image/svg+xml", body: PONTO });
      if (!/raw\.githubusercontent\.com/.test(url)) return r.abort();
      const body = dados(url);
      return body ? r.fulfill({ contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body }) : r.fulfill({ status: 404, body: "" });
    });
    if (process.env.ENSAIOS_DIA) await c.addInitScript(relogio, process.env.ENSAIOS_DIA);
    return c;
  };
  return b;
};
