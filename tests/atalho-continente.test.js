import test from "node:test";
import assert from "node:assert/strict";
import { MARCA, atalho, lerAtalho } from "../app/atalho-continente.js";
import { criarOfertas, ofertasDe } from "../motor/ofertas-lidas.js";

const hash = (x) => MARCA + encodeURIComponent(JSON.stringify(x));
const produtos = new Map([["leite", { id: "leite", metrica: "L", variantes: ["Meio-Gordo", "Magro"] }], ["x", { id: "x", metrica: "kg", variantes: [] }]]);
test("atalho do Continente: do endereço às ofertas, ao quilo e à embalagem", async () => {
  const { artigos } = await lerAtalho(hash({ v: 1, texto: "", lista: [
    ["123", "Leite UHT Meio Gordo Marca", "Marca", 5.4, "emb. 6 x 1 lt", "0,90€/lt", "https://www.continente.pt/produto/leite-123.html", "https://www.continente.pt/dw/image/images/col/1.jpg"],
    ["9", "Peixe Tal", "", 7.99, "Quant. Mínima = 300 gr", "7,99€/kg", "javascript:alert(1)", "https://mau.example/x.jpg"],
    ["8", "Coisa Tal", "", 7.99, "", "7,99€/kg", "", ""], ["<b>", "Mau", "", 1], ["7", "Sem preço", "", 0]] }));
  assert.deepEqual(artigos.map((a) => a.id), ["123", "9", "8"]);
  const [o] = criarOfertas(artigos[0], produtos, "2026-12-30");
  assert.deepEqual([o.id, o.variante, o.preco_normal, o.embalagem.volume_l], ["auto-continente-123-leite", "Meio-Gordo", 5.4, 6]);
  assert.deepEqual([artigos[1].endereco, artigos[1].imagem], [null, null], "só endereços do Continente");
  const [k] = ofertasDe(artigos[2], [{ produto_id: "x", variante: null }], produtos, "2026-12-30");
  assert.deepEqual([k.a_peso, k.preco_normal], [true, 7.99]);
  assert.equal(await lerAtalho(`${MARCA}%7Bmau`), null);
});
test("atalho do Continente: é um endereço que se pode colar num favorito", async () => {
  const a = atalho("https://exemplo.pt/app/");
  assert.match(a, /^javascript:/);
  assert.ok(!/\n/.test(a) && !/\/\/ /.test(a));
  new Function(decodeURIComponent(a.slice(11)));
});

test("com 2000 produtos o endereço fica pequeno: o Android fecha a app com endereços grandes (02/01/2027)", async () => {
  const lista = Array.from({ length: 2000 }, (_, k) => { const id = String(2000000 + k * 7919); return { id, name: `Queijo de Ensaio ${k} Meio Gordo`, brand: "Marca", price: 2 + k / 100, category: "Laticínios e Ovos/Queijos" }; });
  const imagem = (d) => `https://www.continente.pt/dw/image/v2/BDVS_PRD/on/demandware.static/-/Sites-col-master-catalog/default/dw${Number(d.id * 2654435761 % 4294967296).toString(16)}/images/col/${d.id.slice(0, 3)}/${d.id}-frente.jpg?sw=280&sh=280`;
  const mosaico = (d) => ({ getAttribute: () => JSON.stringify(d), textContent: `${d.name} 9,95€/kg`,
    querySelector: (s) => (s.startsWith("a[") ? { href: `https://www.continente.pt/produto/queijo-de-ensaio-${d.id}.html` } : { textContent: "emb. 200 gr" }), querySelectorAll: () => [{ getAttribute: () => imagem(d) }] });
  const location = {};
  const codigo = decodeURIComponent(atalho("https://exemplo.pt/").replace(/^javascript:/, ""));
  new Function("document", "location", codigo)({ querySelectorAll: () => lista.map(mosaico) }, location);
  for (let i = 0; i < 100 && !location.href; i++) await new Promise((f) => setTimeout(f, 20));
  console.log(`endereço: ${location.href.length} letras`);
  assert.ok(location.href.length < 200000, `${location.href.length} letras`);
  const r = await lerAtalho(new URL(location.href).hash);
  assert.equal(r.artigos.length, 2000);
  assert.equal(r.antigo, false);
  assert.equal(r.artigos[1999].imagem, imagem(lista[1999]));
  assert.equal(r.artigos[0].categoria, "Laticínios e Ovos/Queijos");
  assert.equal(await lerAtalho(`${MARCA}zAAAA`), null);
});
