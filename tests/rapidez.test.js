import test from "node:test";
import assert from "node:assert/strict";
import { aproveitar } from "../app/estado.js";
import { dividirTaloes } from "../motor/taloes.js";

test("o que não mudou fica com o mesmo objeto; o que mudou, não", () => {
  const antes = { db: { produtos: [{ id: "a" }, { id: "b" }], ofertas: [{ id: "o" }], definicoes: { x: 1 } }, lista: [{ produto_id: "a", quantidade: 1 }], riscados: {} };
  const novo = structuredClone(antes);
  novo.db.produtos[1].favorito = [1];
  novo.lista.push({ produto_id: "b", quantidade: 2 });
  const copia = structuredClone(novo);
  const r = aproveitar(antes, novo);
  assert.deepEqual(r, copia);
  assert.equal(r.db.ofertas, antes.db.ofertas);
  assert.equal(r.db.produtos[0], antes.db.produtos[0]);
  assert.notEqual(r.db.produtos, antes.db.produtos);
  assert.notEqual(r.db.produtos[1], antes.db.produtos[1]);
  const menos = structuredClone(r);
  menos.lista.pop();
  assert.equal(aproveitar(r, menos).lista.length, 1, "retirar o último também é uma mudança");
});
test("dividir parcelas certas dá o mesmo bónus do que ao cêntimo", () => {
  const p = [{ limiar: 100, retorno_loja: 15, retorno_combustivel: 15, repetir_a_cada_patamar: true, max_por_cartao: 30 }];
  const somas = (v, n) => dividirTaloes(v, n, p).map((t) => t.reduce((s, i) => s + v[i], 0));
  assert.deepEqual(somas(Array(200).fill(100), 2).sort(), [10000, 10000]);
  assert.ok(somas([7000, 5000, 6000, 3000], 2).every((x) => x >= 10000));
  assert.ok(somas([7001, 5000, 6000, 3000], 2).every((x) => x >= 10000));
  assert.equal(dividirTaloes([], 2, p).length, 1);
});
