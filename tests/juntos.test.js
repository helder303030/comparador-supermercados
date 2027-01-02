import test from "node:test";
import assert from "node:assert/strict";
import { completarJuntos, equivalentes } from "../motor/index.js";

const art = (loja, id, nome, marca, preco, embalagem) => ({ loja, id, nome, marca, preco_normal: preco, preco_imediato: null, embalagem, a_peso: false, esgotado: false, url: "" });
const ARTIGOS = [
  art("auchan", "1", "CONCHAS MILANEZA 500G", "MILANEZA", 1.65, { peso_kg: 0.5 }),
  art("pingo-doce", "2", "Massa Conchas", "Milaneza", 1.09, { peso_kg: 0.5 }),
  art("pingo-doce", "3", "Massa Conchas Tricolor", "Milaneza", 1.05, { peso_kg: 0.5 }),
  art("auchan", "4", "BARRAS DE CEREAIS NESTLÉ GOLDEN GRAHAMS 6X25G", "NESTLÉ", 3.99, { peso_kg: 0.15, unidades: 6 }),
  art("pingo-doce", "5", "Barras de Cereais Golden Grahams", "Golden Grahams", 1.99, { peso_kg: 0.15 }),
  art("auchan", "6", "FRALDAS DODOT SENSITIVE T3 6-10KG 56 UN", "DODOT", 18, { unidades: 56 }),
  art("pingo-doce", "7", "Fraldas Sensitive T1 2-5kg", "Dodot", 9, { unidades: 56 }),
  art("auchan", "8", "MACARRONETE MILANEZA RISCADO GE 500G", "MILANEZA", 1.04, { peso_kg: 0.5 }),
  art("pingo-doce", "9", "Massa Macarronete Riscado", "Milaneza", 1.09, { peso_kg: 0.5 }),
];
const juntos = (id, mais = {}) => completarJuntos([{ id: "p", nome: "x", artigos_juntos: [`auchan|${id}`], ...mais }], ARTIGOS)[0].artigos_juntos.slice(1);

test("o mesmo artigo com o nome trocado junta-se sozinho; outro tipo ou tamanho não", () => {
  assert.deepEqual(juntos("1"), ["pingo-doce|2"]);
  assert.deepEqual(juntos("4"), ["pingo-doce|5"]);
  assert.deepEqual(juntos("8"), ["pingo-doce|9"]);
  assert.deepEqual(juntos("6"), [], "T3 não é T1");
  assert.equal(equivalentes(ARTIGOS[0], ARTIGOS)[0].artigo.id, "2");
});
test("o que a pessoa disse que não é, ou já escolheu, não muda", () => {
  assert.deepEqual(juntos("1", { artigos_fora: ["pingo-doce|2"] }), []);
  const p = { id: "p", nome: "x", artigos_juntos: ["auchan|1", "pingo-doce|3"] };
  assert.equal(completarJuntos([p], ARTIGOS)[0], p);
});
