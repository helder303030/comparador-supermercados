import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { lerTalao, lerEmbalagem, lerCupao, sugerirProduto } from "../app/leitura.js";
import { lerNumero, html, novoId, urlSegura } from "../app/util.js";
import { normalizar, mudarVariantes, gravarOferta } from "../app/estado.js";

const raiz = new URL("../", import.meta.url);
const semente = () => JSON.parse(readFileSync(new URL("data/db.json", raiz)));

test("lerNumero aceita formatos portugueses e recusa texto", () => {
  assert.deepEqual(["1,99", "1.99", "1.234,56 €", ""].map(lerNumero), [1.99, 1.99, 1234.56, null]);
  assert.ok(Number.isNaN(lerNumero("abc")));
});
test("html escapa valores; links só http(s)", () => {
  assert.equal(String(html`<b>${"<img onerror=x>"}</b>`), "<b>&lt;img onerror=x&gt;</b>");
  assert.equal(urlSegura("javascript:alert(1)"), null);
  assert.equal(novoId("Pão de Ló", ["pao-de-lo"]), "pao-de-lo-2");
});
test("lerTalao: preço simples, quantidades, peso e linhas a ignorar", () => {
  const a = lerTalao(`NIF 123456789\n(A) ARROZ AGULHA 1KG 1,29\nLEITE MG 1L\n6 X 0,86 5,16\nBANANA\n0,532 X 1,19 0,63\nATUM AZEITE 120G 2 X 1,10 2,20\nTOTAL 9,28\nMULTIBANCO 9,28`);
  assert.deepEqual(a.map((x) => [x.nome, x.quantidade, x.preco, x.a_peso]), [
    ["ARROZ AGULHA 1KG", 1, 1.29, false], ["LEITE MG 1L", 6, 0.86, false], ["BANANA", 0.532, 1.19, true], ["ATUM AZEITE 120G", 2, 1.1, false]]);
  assert.deepEqual([a[0].embalagem, a[1].embalagem, a[3].embalagem], [{ peso_kg: 1 }, { volume_l: 1 }, { peso_kg: 0.12 }]);
});
test("lerEmbalagem: multipacks, ml e doses", () => {
  assert.deepEqual(lerEmbalagem("AGUA 6X1,5L"), { volume_l: 9 });
  assert.deepEqual(lerEmbalagem("AMACIADOR 750ML 30 doses"), { volume_l: 0.75, doses: 30 });
});
test("sugerirProduto reconhece nomes abreviados e a variante", () => {
  const { produtos } = semente();
  assert.equal(sugerirProduto("ARROZ AGULHA CNT", produtos).produto_id, "arroz-agulha");
  assert.deepEqual([sugerirProduto("ATUM CONS AZEITE", produtos)].map((s) => [s.produto_id, s.variante]), [["atum", "Azeite"]]);
  assert.equal(sugerirProduto("PILHAS AA", produtos), null);
});
test("lerCupao separa valor, mínimo, tipo, categoria e validade", () => {
  const { categorias } = semente();
  assert.deepEqual(lerCupao("5€ em cartão em compras ≥ 30€, até 15/01", categorias, "2026-12-29"),
    { minimo_compra: 30, valor: 5, tipo: "valor_fixo_cartao", validade: "2027-01-15", ambito: "loja_inteira" });
  const c = lerCupao("20% desconto imediato em Peixaria", categorias, "2026-12-29");
  assert.deepEqual([c.valor, c.tipo, c.alvo], [20, "percentagem_imediato", "talho-peixaria"]);
});
test("normalizar recusa ficheiros estranhos e limpa itens órfãos", () => {
  assert.throws(() => normalizar({ a: 1 }));
  const e = normalizar({ db: semente(), lista: [{ produto_id: "nao-existe" }, { produto_id: "sal", variante: "Fino", quantidade: 1, unidade: "kg" }] });
  assert.equal(e.lista.length, 1);
});
test("mudarVariantes não deixa preços órfãos; o histórico não duplica no mesmo dia", () => {
  const e = normalizar({ db: semente() });
  const o = { id: "x", loja: "auchan", produto_id: "oleo", variante: null, data: "2027-01-01", preco_normal: 2 };
  gravarOferta(e, o);
  gravarOferta(e, { ...o, preco_normal: 1.8 });
  assert.equal(e.db.historico.length, 1);
  const p = e.db.produtos.find((x) => x.id === "oleo");
  mudarVariantes(e, p, ["Girassol", "Milho"]);
  assert.equal(e.db.ofertas[0].variante, "Girassol");
  mudarVariantes(e, p, ["Milho"]);
  assert.equal(e.db.ofertas.length, 0);
});
test("todos os ficheiros guardados para uso offline existem", () => {
  const lista = readFileSync(new URL("sw.js", raiz), "utf8").match(/BASE = \[([^\]]+)\]/)[1].match(/"[^"]+"/g).map((x) => JSON.parse(x));
  for (const f of lista) assert.ok(existsSync(new URL(f, raiz)), f);
});
test("adivinharProduto: os produtos do catálogo ficam no corredor e unidade certos", async () => {
  const { adivinharProduto } = await import("../app/leitura.js");
  const db = semente();
  const errados = db.produtos.filter((p) => { const s = adivinharProduto(p.nome, db.categorias); return s.metrica !== p.metrica || s.categoria !== p.categoria; });
  assert.deepEqual(errados.map((p) => p.nome), []);
});
