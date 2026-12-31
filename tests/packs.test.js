import test from "node:test";
import assert from "node:assert/strict";
import { emMetrica, escolherVencedor, lerPack, packsDe, unidadeValida } from "../motor/index.js";
import { nomeUnidade } from "../app/util.js";

const leite = { id: "leite", nome: "Leite", metrica: "L", variantes: [], usa_peso_escorrido: false };
const of = (id, preco, volume_l, unidades) => ({ id, loja: "auchan", produto_id: "leite", variante: null, marca: id, nome: id, data: "2026-12-31", preco_normal: preco, preco_imediato: null, retorno_cartao: 0, embalagem: { volume_l, ...(unidades && { unidades }) }, a_peso: false });
const item = (quantidade, unidade) => ({ produto_id: "leite", variante: null, quantidade, unidade });

test("packs: ler, nome e conversão", () => {
  assert.deepEqual(lerPack("pack:6:0.33:L"), { n: 6, cada: 0.33, metrica: "L", total: 1.98 });
  assert.equal(lerPack("emb"), null);
  assert.equal(nomeUnidade("pack:6:1:L"), "packs de 6 × 1 L");
  assert.equal(nomeUnidade("pack:4:0.125:kg", 1), "pack de 4 × 125 g");
  assert.equal(nomeUnidade("pack:12:1:un"), "packs de 12");
  assert.equal(emMetrica(item(2, "pack:6:1:L")), 12);
  assert.equal(unidadeValida("pack:6:1:L", "kg"), false);
});
test("packs: 2 packs de 6 são 12 litros, em packs iguais, noutros packs ou soltos", () => {
  const ganha = (ofertas, i = item(2, "pack:6:1:L")) => { const l = escolherVencedor(i, leite, ofertas); return [l.oferta.id, l.embalagens, l.valor]; };
  assert.deepEqual(ganha([of("seis", 6, 6, 6)]), ["seis", 2, 1200]);
  assert.deepEqual(ganha([of("seis", 6, 6, 6), of("solto", 0.9, 1)]), ["solto", 12, 1080]);
  assert.deepEqual(ganha([of("seis", 6, 6, 6), of("quatro", 3.5, 4, 4)]), ["quatro", 3, 1050]);
  // Pacotinhos de 20 cl não servem por pacotes de 1 L, mesmo mais baratos.
  assert.deepEqual(ganha([of("seis", 6, 6, 6), of("mini", 0.5, 1.2, 6)]), ["seis", 2, 1200]);
  assert.equal(escolherVencedor(item(1, "pack:6:0.33:L"), leite, [of("litro", 1, 1)]), null);
});
test("packs: só os que existem à venda, os mais comuns primeiro", () => {
  assert.deepEqual(packsDe([of("a", 1, 6, 6), of("b", 1, 6, 6), of("c", 1, 0.8, 4), of("d", 1, 1)], "L"), ["pack:6:1:L", "pack:4:0.2:L"]);
  assert.deepEqual(packsDe([{ embalagem: { peso_kg: 0.45, unidades: 15 } }], "kg"), []); // 15 douradinhos numa caixa
});
