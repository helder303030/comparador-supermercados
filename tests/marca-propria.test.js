import test from "node:test";
import assert from "node:assert/strict";
import { artigosDoCodigo, lojaDaMarcaPropria } from "../motor/index.js";

const lojas = ["continente", "pingo-doce", "auchan"];
const art = (nome, embalagem, x = {}) => ({ id: nome, loja: "pingo-doce", marca: "Pingo Doce", nome, embalagem, ...x });

test("a loja da marca própria vem da marca ou, sem marca, do começo do código", () => {
  assert.equal(lojaDaMarcaPropria("9999999999999", { marcas: ["Pingo Doce"] }, lojas), "pingo-doce");
  assert.equal(lojaDaMarcaPropria("9999999999999", { marcas: ["Polegar"] }, lojas), "auchan");
  assert.equal(lojaDaMarcaPropria("5601009160129", null, lojas), "pingo-doce");
  assert.equal(lojaDaMarcaPropria("5601312508007", null, lojas), "continente");
  // Outra marca escrita, ou um código de fora: não se adivinha.
  assert.equal(lojaDaMarcaPropria("5601002000000", { marcas: ["Vasco's"] }, lojas), null);
  assert.equal(lojaDaMarcaPropria("4335619286535", { marcas: ["Naturis"] }, lojas), null);
  assert.equal(lojaDaMarcaPropria("4335619286535", null, lojas), null);
});

test("o artigo da loja: mesmo nome escrito de outra forma, só marca própria e só do mesmo tamanho", () => {
  const artigos = [art("Ice Tea Limão", { volume_l: 2 }), art("Ice Tea de Limão", { volume_l: 1.5 }), art("Ice Tea Limão", { volume_l: 2 }, { id: "x", marca: "Lipton" }),
    art("Cereais Corn Flakes", { peso_kg: 0.5 }), art("Cereais Corn Flakes", { peso_kg: 1 }, { id: "1kg" }), art("Tomate Pelado Inteiro", { peso_kg: 0.39 }), art("Arroz Basmati", { peso_kg: 1 }), art("Arroz Vaporizado", { peso_kg: 1 })];
  const de = (nome, tamanho) => artigosDoCodigo({ nome, tamanho }, "pingo-doce", artigos).map((a) => a.id);
  assert.deepEqual(de("Iced Tea Limão", "2 l"), ["Ice Tea Limão"]);
  assert.deepEqual(de("Corn Flakes", "500 g"), ["Cereais Corn Flakes"]);
  assert.deepEqual(de("Tomate Pelado Inteiro", "240 g (390 g)"), ["Tomate Pelado Inteiro"]);
  assert.deepEqual(de("Arroz Vaporizado", "1 kg"), ["Arroz Vaporizado"]);
  assert.deepEqual(de("Detergente", "1 l"), []);
  assert.deepEqual(artigosDoCodigo(null, "pingo-doce", artigos), []);
});
