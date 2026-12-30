import test from "node:test";
import assert from "node:assert/strict";
import { MARCA, atalho, lerAtalho } from "../app/atalho-continente.js";
import { criarOfertas, ofertasDe } from "../motor/ofertas-lidas.js";

const hash = (x) => MARCA + encodeURIComponent(JSON.stringify(x));
const produtos = new Map([["leite", { id: "leite", metrica: "L", variantes: ["Meio-Gordo", "Magro"] }], ["x", { id: "x", metrica: "kg", variantes: [] }]]);
test("atalho do Continente: do endereço às ofertas, ao quilo e à embalagem", () => {
  const { artigos } = lerAtalho(hash({ v: 1, texto: "", lista: [
    ["123", "Leite UHT Meio Gordo Marca", "Marca", 5.4, "emb. 6 x 1 lt", "0,90€/lt", "https://www.continente.pt/produto/leite-123.html", "https://www.continente.pt/dw/image/images/col/1.jpg"],
    ["9", "Peixe Tal", "", 7.99, "Quant. Mínima = 300 gr", "7,99€/kg", "javascript:alert(1)", "https://mau.example/x.jpg"],
    ["8", "Coisa Tal", "", 7.99, "", "7,99€/kg", "", ""], ["<b>", "Mau", "", 1], ["7", "Sem preço", "", 0]] }));
  assert.deepEqual(artigos.map((a) => a.id), ["123", "9", "8"]);
  const [o] = criarOfertas(artigos[0], produtos, "2026-12-30");
  assert.deepEqual([o.id, o.variante, o.preco_normal, o.embalagem.volume_l], ["auto-continente-123-leite", "Meio-Gordo", 5.4, 6]);
  assert.deepEqual([artigos[1].endereco, artigos[1].imagem], [null, null], "só endereços do Continente");
  const [k] = ofertasDe(artigos[2], [{ produto_id: "x", variante: null }], produtos, "2026-12-30");
  assert.deepEqual([k.a_peso, k.preco_normal], [true, 7.99]);
  assert.equal(lerAtalho(`${MARCA}%7Bmau`), null);
});
test("atalho do Continente: é um endereço que se pode colar num favorito", () => {
  const a = atalho("https://exemplo.pt/app/");
  assert.match(a, /^javascript:/);
  assert.ok(!/\n/.test(a) && !/\/\/ /.test(a));
  new Function(decodeURIComponent(a.slice(11)));
});
