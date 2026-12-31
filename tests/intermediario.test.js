import test from "node:test";
import assert from "node:assert/strict";
import worker, { LOJAS, lerArtigo } from "../intermediario/worker.js";

const sessao = "Bearer aaa.bbb.ccc";
const pedir = (caminho, x = {}) => worker.fetch(new Request(`https://x.workers.dev${caminho}`, x));
test("preço na hora: só páginas de produto, só as contas autorizadas e nada do Continente", async (t) => {
  const pedidos = [];
  t.mock.method(globalThis, "fetch", async (u) => {
    pedidos.push(String(u));
    if (/firestore/.test(u)) return new Response("{}", { status: conta });
    if (/robots/.test(u)) return new Response("User-agent: *\nDisallow: /on/");
    return new Response(`<script type="application/ld+json">{"@type":"Product","sku":"9","name":"LEITE X 1L","gtin":"5601260047108","offers":{"price":"0.95"}}</script><div class="auc-price__stricked"><span class="strike-through value" content="1.20">1,20 &euro;</span></div>`);
  });
  let conta = 403;
  const url = "https://www.auchan.pt/pt/alimentacao/leite-x/9.html";
  assert.equal((await pedir(`/artigo?url=${url}`)).status, 401);
  assert.equal((await pedir(`/artigo?url=${url}`, { headers: { Authorization: sessao } })).status, 401);
  assert.equal(pedidos.some((u) => /auchan/.test(u)), false, "sem conta não se pede nada à loja");
  conta = 404;
  const r = await pedir(`/artigo?url=${url}`, { headers: { Authorization: sessao } });
  const { artigo } = await r.json();
  assert.deepEqual([r.status, artigo.id, artigo.preco_normal, artigo.preco_imediato, artigo.codigo, artigo.embalagem], [200, "9", 1.2, 0.95, "5601260047108", { volume_l: 1 }]);
  assert.equal(r.headers.get("Access-Control-Allow-Origin"), "https://helder303030.github.io");
  const n = pedidos.length;
  await lerArtigo(url);
  assert.equal(pedidos.length, n, "dez minutos sem repetir o pedido à loja");
  assert.deepEqual(await lerArtigo("https://example.com/pt/1.html"), { erro: "endereco" });
  assert.equal(LOJAS.continente.ativa, false);
  assert.deepEqual(await lerArtigo("https://www.continente.pt/produto/leite-x-123.html"), { erro: "sem_autorizacao" });
  assert.equal(pedidos.some((u) => /continente/.test(u)), false);
});
