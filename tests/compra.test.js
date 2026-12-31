import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { codigoSemPeso, tipoDaEtiqueta, calcularCarrinho, calcularLoja, calcularOrcamento, codigoValido, comExtras, corrigirPreco, juntarPrecos, lerCodigo, maisBaratos, pesar, pesavel } from "../motor/index.js";

const semente = JSON.parse(readFileSync(new URL("../data/db.json", import.meta.url)));
const PD = "pingo-doce";
const hoje = "2026-12-30";
const of = (id, produto_id, preco, x = {}) => ({ id, loja: PD, produto_id, variante: null, marca: id, nome: id, data: hoje, preco_normal: preco, preco_imediato: null, retorno_cartao: 0, embalagem: { peso_kg: 1 }, a_peso: false, promocao_quantidade: null, ...x });
const item = (produto_id, quantidade = 1, x = {}) => ({ produto_id, variante: null, quantidade, unidade: "kg", ...x });
const nova = (ofertas, f = () => {}) => { const db = structuredClone(semente); db.ofertas = ofertas; f(db.perfis.find((p) => p.id === "base-pingo-doce"), db); return db; };
const com1515 = (p) => { p.num_cartoes = 2; p.camada_c.patamares.find((x) => x.id === "15-15").ativo = true; };
const nomes = (t) => t.artigos.map((a) => a.produto_id);

test("artigo fora do plano: conta no total e nos bónus, só nessa loja", () => {
  const extra = { ...item("extra-1", 1, { unidade: "emb" }), oferta: of("x", "extra-1", 20), fixo: true, extra: { nome: "Vela", categoria: "extra", metrica: "un" } };
  const lista = [item("arroz-agulha"), extra];
  const db = nova([of("a", "arroz-agulha", 10), of("b", "arroz-agulha", 9, { loja: "auchan" })]);
  db.produtos = comExtras(db.produtos, lista);
  const r = calcularOrcamento(db, lista, { hoje });
  const l = r.lojas.find((x) => x.loja === PD);
  assert.equal(l.valor_compras, 30);
  assert.equal(l.retorno_combustivel, 3); // 3€ por cada 30€
  assert.deepEqual(r.lojas.find((x) => x.loja === "auchan").fora.map((x) => x.produto_id), ["extra-1"]);
});
test("preço confirmado e peso real mandam, mesmo com outro mais barato", () => {
  const db = nova([of("a", "bananas", 1, { a_peso: true }), of("b", "bananas", 1.99, { a_peso: true })]);
  const b = db.ofertas[1];
  const total = (x) => calcularLoja(db, PD, [item("bananas", 1.5, x)], { hoje }).valor_compras;
  assert.equal(total({}), 1.5);
  assert.equal(total({ oferta: b }), 2.99);
  assert.deepEqual(pesar(b, { kg: 1.236 }), { kg: 1.236, valor: 2.46 });
  assert.deepEqual(pesar(b, { valor: 2.46 }), { kg: 1.236, valor: 2.46 });
  assert.equal(total({ oferta: b, real: { n: 1.236, kg: 1.236, valor: 2.46 } }), 2.46);
  assert.equal(pesar({ ...b, a_peso: false, preco_kg: 3, embalagem: { peso_kg: 0.4 } }, { kg: 0.5 }).valor, 1.5);
  assert.ok(pesavel(b) && !pesavel(of("c", "sal", 1)));
});
test("preço corrigido substitui o do site, mesmo mais alto, até o site mudar ou passarem 7 dias", () => {
  const site = of("auto-pd-1", "arroz-agulha", 1.15, { automatico: true });
  const c = corrigirPreco(site, 1.6, { hoje });
  assert.deepEqual([c.preco_normal, c.preco_imediato, c.corrige, c.automatico], [1.6, null, { id: "auto-pd-1", preco: 1.15 }, undefined]);
  const ids = (autos, dia) => juntarPrecos([c], autos, dia).map((o) => o.id);
  assert.deepEqual(ids([site], hoje), ["corr-auto-pd-1"]);
  assert.deepEqual(ids([{ ...site, data: "2027-01-02" }], "2027-01-02"), ["corr-auto-pd-1"], "a leitura de amanhã com o mesmo preço não a apaga");
  assert.deepEqual(ids([{ ...site, preco_normal: 1.3 }], "2027-01-02"), ["auto-pd-1"]);
  assert.deepEqual(ids([site], "2027-01-07"), ["auto-pd-1"]);
  const p = corrigirPreco(site, 0.99, { hoje, promocao: true });
  assert.deepEqual([p.preco_normal, p.preco_imediato], [1.15, 0.99]);
  const outra = corrigirPreco(c, 1.7, { hoje, doSite: 1.15 });
  assert.deepEqual([outra.id, outra.corrige.preco], [c.id, 1.15]);
  const peca = corrigirPreco(of("auto-pd-2", "alface", 0.8, { preco_kg: 2, embalagem: { peso_kg: 0.4, unidades: 1 } }), 3, { hoje });
  assert.deepEqual([peca.preco_normal, peca.preco_kg], [1.2, 3]);
});
test("avisa onde é mais barato, sem mudar de loja", () => {
  const db = nova([of("a", "arroz-agulha", 1.6), of("b", "arroz-agulha", 1.2), of("c", "arroz-agulha", 1.1, { loja: "auchan" })]);
  const x = item("arroz-agulha", 1, { oferta: db.ofertas[0] });
  assert.deepEqual(maisBaratos(db, x, db.ofertas[0]).map((m) => [m.loja, m.preco]), [["auchan", 1.1], [PD, 1.2]]);
  assert.deepEqual(maisBaratos(db, { ...x, so_lojas: [PD] }, db.ofertas[0]).map((m) => m.loja), [PD]);
});
test("o que está no carrinho não muda de talão, e o resto arruma-se à volta", () => {
  const ps = ["arroz-agulha", "sal", "acucar", "farinha"];
  const db = nova([of("a", ps[0], 60), of("b", ps[1], 60), of("c", ps[2], 40), of("d", ps[3], 40)].map((o) => ({ ...o, variante: semente.produtos.find((p) => p.id === o.produto_id).variante_padrao ?? null })), com1515);
  const lista = (f) => ps.map((id) => ({ ...item(id), variante: semente.produtos.find((p) => p.id === id).variante_padrao ?? null, ...f(id) }));
  const livre = calcularLoja(db, PD, lista(() => ({})), { hoje });
  assert.deepEqual(livre.taloes.map((t) => t.valor_compras), [100, 100]);
  // Os dois de 40 já estão no 2.º cartão: os de 60 não cabem melhor, mas ninguém tira os de 40 de lá.
  const presa = lista((id) => (["acucar", "farinha"].includes(id) ? { comprado_em: PD, apanhados: [{ talao: 1 }] } : {}));
  const r = calcularLoja(db, PD, presa, { hoje });
  assert.ok(["acucar", "farinha"].every((id) => nomes(r.taloes[1]).includes(id)));
  assert.equal(r.retorno_loja, 15);
  // Um em cada: volta a dar 100 + 100.
  const um = lista((id) => (id === "sal" ? { comprado_em: PD, apanhados: [{ talao: 1 }] } : id === "farinha" ? { comprado_em: PD, apanhados: [{ talao: 0 }] } : {}));
  const s = calcularLoja(db, PD, um, { hoje });
  assert.deepEqual(s.taloes.map((t) => t.valor_compras), [100, 100]);
  assert.ok(nomes(s.taloes[1]).includes("sal") && nomes(s.taloes[0]).includes("farinha"));
  const c = calcularCarrinho(db, PD, um, { hoje });
  assert.deepEqual(c.taloes.map((t) => t.valor_compras), [40, 60]);
  assert.equal(calcularCarrinho(db, "auchan", um, { hoje }), null);
});
test("o mesmo artigo em dois talões: só conta no carrinho a parte riscada", () => {
  const db = nova([of("a", "arroz-agulha", 1)], (p) => { p.num_cartoes = 2; });
  const x = item("arroz-agulha", 5, { comprado_em: PD, apanhados: [{ talao: 1, n: 2 }] });
  assert.deepEqual(calcularCarrinho(db, PD, [x], { hoje }).taloes.map((t) => t.valor_compras), [0, 2]);
  assert.equal(calcularLoja(db, PD, [x], { hoje }).valor_compras, 5);
});
test("códigos de barras: controlo e etiquetas da balança", () => {
  assert.ok(codigoValido("5601260047108"));
  assert.ok(!codigoValido("5601260047109") && !codigoValido("123") && !codigoValido(null));
  assert.deepEqual(lerCodigo("5601260047108", PD), { id: "5601260047108", etiqueta: null });
  assert.deepEqual(lerCodigo("2612345001790", PD), { id: "pingo-doce-2612345", etiqueta: { valor: 1.79, kg: 0.179 } });
  assert.equal(lerCodigo("2612345000002", PD).etiqueta, null);
});

test("etiqueta da balança: o artigo é sempre o mesmo e só muda o peso", () => {
  assert.deepEqual(lerCodigo("2855537005664", "pingo-doce"), { id: "pingo-doce-2855537", etiqueta: { valor: 5.66, kg: 0.566 } });
  assert.equal(tipoDaEtiqueta("2855537005664", "pingo-doce"), "kg");
  assert.equal(tipoDaEtiqueta("2855537005664", "auchan"), null);
  assert.equal(codigoSemPeso("2830506012345"), "2830506000000");
  assert.equal(codigoSemPeso("2120119012345"), "2120119000000");
});
