import test from "node:test";
import assert from "node:assert/strict";
import { chaveArtigo, comPrecoVisto, porConfirmar } from "../motor/index.js";

const p = { id: "leite", nome: "Leite", metrica: "L", variantes: [] };
const o = (loja, n, preco, x = {}) => ({ id: `auto-${loja}-${n}-leite`, loja, produto_id: "leite", variante: null, nome: `Leite ${n}`, marca: "", data: "2026-12-29", preco_normal: preco, preco_imediato: null,
  retorno_cartao: 0, embalagem: { volume_l: 1 }, a_peso: false, promocao_quantidade: null, esgotado: false, url: `https://x/${n}.html`, ...x });
const item = { produto_id: "leite", variante: null, quantidade: 1, unidade: "L" };

test("preço na hora: vê o que ganha em cada loja e, se subir, vê o seguinte", () => {
  const ofertas = [o("auchan", 1, 0.8), o("auchan", 2, 0.9), o("pingo-doce", 3, 0.85), o("continente", 4, 0.1)];
  const vistos = {};
  const falta = () => porConfirmar([item], [p], ofertas.map((x) => comPrecoVisto(x, vistos[chaveArtigo(x)])), ["auchan", "pingo-doce"], (k) => !vistos[k]).map((x) => x.chave);
  assert.deepEqual(falta(), ["auchan|1", "pingo-doce|3"]);
  Object.assign(vistos, { "auchan|1": { dia: "2026-12-30", preco_normal: 1.2, preco_imediato: null, a_peso: false }, "pingo-doce|3": { dia: "2026-12-30", esgotado: true } });
  assert.deepEqual(falta(), ["auchan|2"]);
  vistos["auchan|2"] = { dia: "2026-12-30", preco_normal: 0.9, preco_imediato: 0.7, a_peso: false };
  assert.deepEqual(falta(), []);
  assert.deepEqual(porConfirmar([{ ...item, oferta: ofertas[0] }], [p], ofertas, ["auchan"], () => true), [], "o que está no carrinho não muda");
});
test("preço na hora: só muda o preço; ao quilo e à peça fazem-se as contas certas", () => {
  const visto = { dia: "2026-12-30", preco_normal: 2, preco_imediato: 1.5, a_peso: true };
  assert.equal(comPrecoVisto(o("auchan", 1, 0.8), visto).preco_normal, 0.8, "preço ao quilo não serve para uma embalagem");
  const alface = comPrecoVisto(o("auchan", 1, 0.8, { embalagem: { peso_kg: 0.4, unidades: 1 }, preco_kg: 2 }), visto);
  assert.deepEqual([alface.preco_normal, alface.preco_imediato, alface.preco_kg, alface.data], [0.8, 0.6, 1.5, "2026-12-30"]);
  assert.equal(chaveArtigo({ id: "corr-auto-auchan-1-leite", loja: "auchan" }), null, "o preço corrigido à mão não se troca");
});
