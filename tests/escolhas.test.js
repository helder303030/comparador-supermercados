import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { avisosDeEspera, calcularOrcamento, promocoesDe } from "../motor/index.js";
import { comComprados } from "../app/calculo.js";
import { marcarComprado } from "../app/vistas/onde.js";

const hoje = "2026-12-30";
const base = JSON.parse(readFileSync(new URL("../data/db.json", import.meta.url)));
let n = 0;
const oferta = (loja, produto_id, preco, x = {}) => ({ id: `o${n++}`, loja, produto_id, variante: null, marca: "", nome: "", data: hoje, preco_normal: preco, preco_imediato: null, retorno_cartao: 0, embalagem: { peso_kg: 1 }, ...x });
const pedir = (produto_id, x = {}) => ({ produto_id, variante: null, quantidade: 1, unidade: "kg", ...x });
const nova = (ofertas, produtos = {}) => {
  const db = structuredClone(base);
  db.ofertas = ofertas;
  for (const [id, x] of Object.entries(produtos)) Object.assign(db.produtos.find((p) => p.id === id), x);
  return db;
};
const W = "tortilhas-wrap";
const A = "arroz-agulha";
const so = { [W]: { so_lojas: ["continente"], so_marca: "propria" } };
const daLoja = (r, l) => r.divisao.lojas.find((x) => x.loja === l)?.linhas.map((x) => x.nome) ?? [];

test("só Continente e marca própria: ignora o mais barato de outra loja ou marca", () => {
  const db = nova([oferta("continente", W, 3, { nome: "Tortilhas Wrap Continente" }), oferta("continente", W, 1, { nome: "Tortilhas Wrap Bimbo" }),
    oferta("pingo-doce", W, 1, { marca: "Pingo Doce", nome: "Wraps" }), oferta("pingo-doce", A, 1, { nome: "Arroz PD" }), oferta("continente", A, 2, { nome: "Arroz C" })], so);
  const r = calcularOrcamento(db, [pedir(W), pedir(A)], { hoje });
  assert.deepEqual(daLoja(r, "continente")[0], "Tortilhas Wrap Continente");
  const pd = r.lojas.find((l) => l.loja === "pingo-doce");
  assert.deepEqual([pd.completo, pd.em_falta, pd.fora.map((x) => [x.produto_id, x.loja, x.valor])], [false, [], [[W, "continente", 3]]]);
  assert.equal(r.melhor_loja_unica, "continente");
});

test("se o resto não tem preço no Continente, divide sem obrigar à poupança mínima", () => {
  const db = nova([oferta("continente", W, 3, { nome: "Wrap Continente" }), oferta("pingo-doce", A, 1)], so);
  const r = calcularOrcamento(db, [pedir(W), pedir(A)], { hoje });
  assert.deepEqual([r.recomendacao.dividir, r.recomendacao.lojas.sort()], [true, ["continente", "pingo-doce"]]);
});

test("uma terceira loja só entra se poupar o mínimo", () => {
  const db = nova([oferta("continente", W, 3, { nome: "Wrap Continente" }), oferta("pingo-doce", A, 10), oferta("pingo-doce", "sal", 10, { variante: "Fino" }), oferta("auchan", A, 9)], so);
  const itens = [pedir(W), pedir(A), pedir("sal", { variante: "Fino" })];
  assert.deepEqual(calcularOrcamento(db, itens, { hoje }).recomendacao.lojas.sort(), ["continente", "pingo-doce"]);
  db.definicoes.poupanca_minima_dividir = 0.5;
  assert.equal(calcularOrcamento(db, itens, { hoje }).recomendacao.lojas.length, 3);
});

test("sem preço na loja escolhida: fica pendente nessa loja; 'só desta vez' manda mais do que o produto", () => {
  const db = nova([oferta("pingo-doce", W, 1, { marca: "Pingo Doce" }), oferta("pingo-doce", A, 1)], so);
  const r = calcularOrcamento(db, [pedir(W), pedir(A)], { hoje });
  assert.deepEqual(r.pendentes.map((x) => [x.loja, x.itens.map((i) => i.produto_id)]), [["continente", [W]]]);
  assert.deepEqual(calcularOrcamento(db, [pedir(W, { so_lojas: [], so_marca: null }), pedir(A)], { hoje }).pendentes, []);
});

test("compras em dias diferentes: o que já foi riscado não muda de loja quando os preços mudam", () => {
  const db = nova([oferta("pingo-doce", A, 2, { nome: "PD" }), oferta("auchan", A, 1, { nome: "Auchan" })]);
  const lista = comComprados([pedir(A)], { [`pingo-doce|0|${A}::_`]: true });
  assert.equal(lista[0].comprado_em, "pingo-doce");
  assert.deepEqual(daLoja(calcularOrcamento(db, lista, { hoje }), "pingo-doce"), ["PD"]);
});

test("à espera: qualquer promoção conta, só nas lojas escolhidas, e avisa se há mais barato sem promoção", () => {
  const cafe = (loja, preco, x) => oferta(loja, "cafe", preco, { variante: "Moído", ...x });
  const espera = { variante: "Moído", quantidade: 1, unidade: "kg", desde: hoje, ate: null };
  const db = nova([cafe("pingo-doce", 10, { nome: "Delta", preco_imediato: 9.9 }), cafe("auchan", 12, { preco_imediato: 6, nome: "Bom" }), cafe("auchan", 5, { nome: "Barato" })], { cafe: { espera } });
  const item = pedir("cafe", { variante: "Moído" });
  let r = promocoesDe(db, item, { hoje });
  assert.deepEqual([r.promocoes.map((x) => x.loja), r.mais_barato.oferta.nome], [["auchan", "pingo-doce"], "Barato"]);
  assert.match(avisosDeEspera(db, { hoje })[0].texto, /Auchan: 6,00 € em vez de 12,00 €/);
  db.produtos.find((p) => p.id === "cafe").so_lojas = ["pingo-doce"];
  r = promocoesDe(db, item, { hoje });
  assert.deepEqual([r.promocoes.map((x) => x.loja), r.mais_barato], [["pingo-doce"], null]);
  assert.equal(promocoesDe(db, item, { hoje: "2027-01-10" }).promocoes.length, 0, "preços com mais de uma semana não contam");
});

test("à espera sem promoção: avisa quando faltam 3 dias; comprado deixa de esperar", () => {
  const espera = { variante: "Moído", quantidade: 1, unidade: "kg", desde: hoje, ate: "2027-01-03" };
  const db = nova([], { cafe: { espera } });
  assert.equal(avisosDeEspera(db, { hoje }).length, 0);
  assert.match(avisosDeEspera(db, { hoje: "2026-12-31" })[0].titulo, /quase a acabar/);
  marcarComprado({ db }, "cafe::Moído", true);
  assert.equal(avisosDeEspera(db, { hoje: "2026-12-31" }).length, 0);
  marcarComprado({ db }, "cafe::Moído", false);
  assert.equal(avisosDeEspera(db, { hoje: "2026-12-31" }).length, 1);
});

test("tamanho das garrafas: só entram as pequenas quando é isso que se quer", async () => {
  const { marcaServe } = await import("../motor/index.js");
  const { escolher } = await import("../motor/ofertas-lidas.js");
  const p = { id: "agua-com-gas", metrica: "L", tamanho: "pequena", variantes: [] };
  const o = (volume_l, unidades, preco = 1, id = `${volume_l}-${unidades}`) => ({ id, loja: "auchan", produto_id: p.id, variante: null, marca: "X", nome: "", preco_normal: preco, embalagem: { volume_l, ...(unidades && { unidades }) } });
  assert.deepEqual([o(1.5, 6), o(1.98, 6), o(0.3), o(3, 6), o(1.5)].map((x) => marcaServe(null, p, x)), [true, true, true, false, false]);
  assert.equal(marcaServe({ tamanho: null }, p, o(1.5)), true, "escolha só desta vez");
  assert.equal(marcaServe(null, { ...p, tamanho: null }, o(1.5)), true);
  const { ofertas } = escolher([...Array.from({ length: 20 }, (_, i) => o(1.5, 0, 0.5 + i / 100, `g${i}`)), o(1.5, 6, 2)], new Map([[p.id, p]]));
  assert.ok(ofertas.some((x) => x.embalagem.unidades === 6), "as pequenas não ficam de fora por serem mais caras por litro");
});
test("à espera de promoção: a loja e a marca só desta vez seguem para a lista, sem prender o produto", async () => {
  const { itemDeEspera } = await import("../motor/index.js");
  const p = { id: "champo", variantes: [], espera: { variante: null, quantidade: 1, unidade: "L", so_lojas: ["auchan"], so_marca: "ELVIVE" } };
  assert.deepEqual(itemDeEspera(p), { produto_id: "champo", quantidade: 1, unidade: "L", variante: null, so_lojas: ["auchan"], so_marca: "ELVIVE" });
  assert.equal("so_lojas" in itemDeEspera({ ...p, espera: { variante: null, quantidade: 1, unidade: "L" } }), false);
});
test("comparação justa: os mesmos artigos em todas as lojas, mesmo os que só se compram numa; o que falta numa não conta em nenhuma", () => {
  const S = pedir("sal", { variante: "Fino" });
  const db = nova([oferta("pingo-doce", W, 1), oferta("pingo-doce", A, 6), oferta("pingo-doce", "sal", 1, { variante: "Fino" }), oferta("auchan", W, 4), oferta("auchan", A, 2), oferta("continente", A, 1)]);
  const c = calcularOrcamento(db, [pedir(W), pedir(A), S], { hoje }).comparacao;
  const ver = (o) => [o.loja, o.valor_caixa, o.mais];
  // O sal não há no Auchan: sai da conta de todos. O Continente só tem 1 de 3 preços e não entra.
  assert.deepEqual(c.opcoes.map(ver), [[null, 3, 0], ["auchan", 6, 3], ["pingo-doce", 7, 4]]);
  assert.deepEqual([c.artigos, c.opcoes.map((o) => o.partes.reduce((t, x) => t + x.artigos, 0)), c.com_escolhas], [2, [2, 2, 2], false]);
  assert.deepEqual(c.por_ler, [{ loja: "continente", tem: 1, de: 3 }]);
  assert.deepEqual(c.sem_par, [{ produto_id: "sal", variante: "Fino", oferta: null, ha: [{ loja: "pingo-doce", valor: 1 }], falta: [{ loja: "auchan", esgotado: false }] }]);
  // "Só Pingo Doce" prende a compra, mas não a comparação.
  const r = calcularOrcamento(db, [pedir(W), pedir(A, { so_lojas: ["pingo-doce"] }), S], { hoje });
  assert.deepEqual([r.comparacao.opcoes.map(ver), r.comparacao.com_escolhas], [c.opcoes.map(ver), true]);
  assert.equal(r.lojas.find((l) => l.loja === "auchan").linhas.length, 1, "o plano respeita a escolha");
  assert.equal(r.comparacao.lojas.find((l) => l.loja === "auchan").linhas.length, 2);
  assert.ok(r.divisao.lojas.find((l) => l.loja === "pingo-doce").linhas.some((x) => x.produto_id === A));
  // Marca da loja escrita pelo nome: compara-se com a marca própria das outras.
  const m = nova([oferta("pingo-doce", A, 2, { marca: "Pingo Doce", nome: "Arroz" }), oferta("auchan", A, 3, { marca: "Auchan", nome: "Arroz" }), oferta("auchan", A, 1, { marca: "Cigala", nome: "Arroz" })]);
  assert.deepEqual(calcularOrcamento(m, [pedir(A, { so_marca: "Pingo Doce", so_lojas: ["pingo-doce"] })], { hoje }).comparacao.opcoes.map(ver), [["pingo-doce", 2, 0], ["auchan", 3, 1]]);
});
