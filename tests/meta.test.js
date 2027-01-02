// "Ainda não atingiste os 200 €": quanto falta à lista para o máximo da promoção.
import test from "node:test";
import assert from "node:assert/strict";
import { calcularOrcamento, metasDoBonus } from "../motor/index.js";

const quinze = { id: "15-15", nome: "Promoção 15/15", limiar: 100, retorno_loja: 15, retorno_combustivel: 15, repetir_a_cada_patamar: true, max_por_cartao: 30, ativo: true };
const trinta = { id: "3-30", nome: "Poupa Mais", limiar: 30, retorno_loja: 0, retorno_combustivel: 3, repetir_a_cada_patamar: true, max_por_cartao: null, ativo: true };
const acp = { id: "acp", nome: "ACP", tipo: "cartao_presente", modo: "percentagem", valor: 10, ativo: true, reduz_elegivel: false, acumula_com_cupoes: true };
function meta(precos, { patamares = [quinze, trinta], cartoes = 2, teto = null, cupoes = [] } = {}) {
  const produtos = precos.map((_, i) => ({ id: `p${i}`, nome: `P${i}`, categoria: "mercearia", metrica: "un", variantes: [], variante_padrao: null }));
  const db = { lojas: [{ id: "pingo-doce", nome: "Pingo Doce" }, { id: "auchan", nome: "Auchan" }], produtos, cartoes: [], cupoes, historico: [],
    definicoes: { criterio_comparacao: "com_combustivel", perfis_ativos: { "pingo-doce": "a" }, lojas: { "pingo-doce": { teto_compras: teto } } },
    perfis: [{ id: "a", loja: "pingo-doce", num_cartoes: cartoes, camada_a: [acp], camada_c: { percentagens: [], patamares }, pagamento: {} }],
    ofertas: precos.map((preco_normal, i) => ({ id: `o${i}`, loja: "pingo-doce", produto_id: `p${i}`, variante: null, nome: `P${i}`, data: "2027-01-02", preco_normal, preco_imediato: null, retorno_cartao: 0, embalagem: { unidades: 1 } })) };
  return metasDoBonus(db, calcularOrcamento(db, produtos.map((p) => ({ produto_id: p.id, variante: null, quantidade: 1, unidade: "un" })), { hoje: "2027-01-02" }), "2027-01-02");
}
const campos = ({ meta: m, tem, falta, chegou, feitos, total }) => ({ m, tem, falta, chegou, feitos, total });

test("200 € com 2 cartões: conta o valor das compras, antes do cartão presente", () => {
  assert.deepEqual(campos(meta([60.42])[0]), { m: 200, tem: 60.42, falta: 139.58, chegou: false, feitos: 0, total: 2 });
  assert.deepEqual(campos(meta([100, 30])[0]), { m: 200, tem: 130, falta: 70, chegou: false, feitos: 1, total: 2 });
  assert.deepEqual(campos(meta([100, 100])[0]), { m: 200, tem: 200, falta: 0, chegou: true, feitos: 2, total: 2 }); // com 10% do ACP pagam-se 180 €
});
test("a soma chega, mas um dos talões não", () => {
  assert.deepEqual(campos(meta([105, 97])[0]), { m: 200, tem: 202, falta: 0, chegou: false, feitos: 1, total: 2 });
});
test("segue a promoção ligada: 50 € uma só vez, ou um cupão com compra mínima", () => {
  assert.equal(meta([60], { patamares: [{ ...quinze, limiar: 50, repetir_a_cada_patamar: false }], cartoes: 1 })[0].meta, 50);
  assert.deepEqual(campos(meta([60], { patamares: [trinta], cupoes: [{ id: "c", loja: "pingo-doce", ambito: "loja_inteira", tipo: "valor_fixo_cartao", valor: 10, minimo_compra: 80, acumula: false, ativo: true }] })[0]),
    { m: 80, tem: 60, falta: 20, chegou: false, feitos: 0, total: 1 });
});
test("com um cartão são 100 €, e sem promoção com máximo não há aviso", () => {
  assert.equal(meta([60], { cartoes: 1 })[0].meta, 100);
  assert.equal(meta([60], { teto: 100 })[0].meta, 100);
  assert.deepEqual(meta([60], { patamares: [trinta] }), []);
  assert.deepEqual(meta([60], { patamares: [{ ...quinze, ativo: false }] }), []);
});
