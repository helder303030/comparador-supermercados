import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { aplicarForma } from "../app/pagamento.js";
import { calcularLoja } from "../motor/index.js";

const semente = JSON.parse(readFileSync(new URL("../data/db.json", import.meta.url)));
const cartoes = [{ id: "c1", nome: "Crédito 1", cashback_pct: 3, limite_mensal: null }, { id: "c2", nome: "Crédito 2", cashback_pct: 2, limite_mensal: null },
  { id: "d1", nome: "Débito 1", cashback_pct: 0, limite_mensal: null }];
const pagar = (preco, forma, compra = {}, promo = {}) => {
  const db = structuredClone(semente);
  db.cartoes = cartoes;
  db.ofertas = [{ id: "o", loja: "pingo-doce", produto_id: "oleo", variante: null, preco_normal: preco, embalagem: { volume_l: 1 } }];
  const p = db.perfis.find((x) => x.id === "base-pingo-doce");
  p.forma = forma;
  p.camada_a[0].compra = compra;
  Object.assign(p.camada_c.patamares.find((x) => x.id === "15-15"), promo);
  aplicarForma(p, cartoes);
  return calcularLoja(db, "pingo-doce", [{ produto_id: "oleo", variante: null, quantidade: 1, unidade: "emb" }], { hoje: "2027-01-02" });
};
const contas = (r) => [r.valor_caixa, r.cashback];

test("compra de 100€: dinheiro, débito, crédito e ACP", () => {
  assert.deepEqual(contas(pagar(100, { metodo: "dinheiro" })), [100, 0]);
  assert.deepEqual(contas(pagar(100, { metodo: "debito" })), [100, 0]);
  assert.deepEqual(contas(pagar(100, { metodo: "credito" })), [100, 3]);
  assert.deepEqual(contas(pagar(100, { metodo: "credito", cartao: "c2" })), [100, 2]);
  assert.deepEqual(contas(pagar(100, { metodo: "acp", compra_metodo: "credito" })), [90, 2.7]); // 3% de 90€
  assert.deepEqual(contas(pagar(100, { metodo: "acp", compra_metodo: "debito" })), [90, 0]);
});
test("ACP de 200€ numa compra de 250€: o resto paga-se à parte", () => {
  const compra = { 100: 2 };
  assert.deepEqual(contas(pagar(250, { metodo: "acp", compra_metodo: "credito", resto_metodo: "debito" }, compra)), [230, 5.4]);
  assert.deepEqual(contas(pagar(250, { metodo: "acp", compra_metodo: "debito", resto_metodo: "credito" }, compra)), [230, 1.5]);
});
test("a promoção pode ser 20/20 ou 30/30", () => {
  const r = pagar(100, { metodo: "debito" }, {}, { ativo: true, retorno_loja: 20, retorno_combustivel: 20, max_por_cartao: 40 });
  assert.deepEqual([r.retorno_loja, r.retorno_combustivel], [20, 29]); // 20 + 9 do Poupa Mais
});
test("respostas inválidas ou cartões apagados não rebentam", () => {
  assert.deepEqual(contas(pagar(100, {})), [100, 0]);
  assert.deepEqual(contas(pagar(100, { metodo: "nao-existe", cartao: "x" })), [100, 0]);
  assert.equal(aplicarForma({ camada_a: [], forma: { metodo: "credito", cartao: "c1" } }, []).pagamento.loja.length, 0);
});
