import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { propostas, somarIguais } from "../app/talao-lista.js";
import { lerEmbalagem } from "../app/leitura.js";

const { produtos } = JSON.parse(readFileSync(new URL("../data/db.json", import.meta.url)));
const a = (nome, quantidade = 1, preco = 1, a_peso = false) => ({ nome, quantidade, preco, valor: preco * quantidade, a_peso, embalagem: a_peso ? { peso_kg: 1 } : lerEmbalagem(nome) });
const ver = (linhas, x = {}) => propostas(linhas, { produtos, loja: "pingo-doce", ...x }).map((p) => [p.produto_id, p.variante, p.quantidade, p.unidade, p.certo]);

test("talão para lista: produto, variante e quantidade na medida do produto", () => {
  assert.deepEqual(ver([a("L UHT M/G PD 6X1L", 2), a("BRÓCOLOS KG", 0.844, 2, true), a("OVO L SOLO PD 12UN", 2), a("ÁGUA SEM GÁS PD 6L", 5), a("ÁGUA S/G PD 50CL", 10)]),
    [["leite", "Meio-Gordo", 12, "L", true], ["brocolos", null, 0.844, "kg", true], ["ovos", "L", 24, "un", true], ["agua-lisa", "6L", 30, "L", true], ["agua-lisa", "0,5L", 5, "L", true]]);
});
test("talão para lista: sem o tamanho escrito, vale o do artigo com o preço parecido", () => {
  const o = (id, variante, preco, volume_l) => ({ id, loja: "pingo-doce", produto_id: "agua-lisa", variante, preco_normal: preco, preco_imediato: null, embalagem: { volume_l } });
  const [x] = propostas([a("ÁGUA PINGO DOCE33", 24, 0.15)], { produtos, loja: "pingo-doce", ofertas: [o("1", "1,5L", 0.4, 1.5), o("2", "0,33L", 0.16, 0.33)] });
  assert.deepEqual([x.variante, x.quantidade, x.certa], ["0,33L", 7.92, false]);
});
test("talão para lista: o que não é claro não entra sozinho, e o que já se confirmou reconhece-se", () => {
  assert.equal(ver([a("SACO PLASTICO RECICL", 12, 0.1)])[0][4], false);
  assert.equal(ver([a("MASSA ESPIRAIS INT")])[0][4], false);
  assert.equal(ver([a("PELUCHE COCO FRIENDS")])[0][0], null);
  assert.deepEqual(ver([a("COISA RARA 500G", 2)], { sabidos: new Map([["COISA RARA 500G", "arroz-agulha::_"]]) })[0], ["arroz-agulha", null, 1, "kg", true]);
});
test("talão para lista: linhas iguais somam-se", () => {
  assert.deepEqual(somarIguais([{ produto_id: "x", variante: null, quantidade: 1.1, unidade: "kg" }, { produto_id: "x", variante: null, quantidade: 0.2, unidade: "kg" }]), [{ produto_id: "x", variante: null, quantidade: 1.3, unidade: "kg" }]);
});
