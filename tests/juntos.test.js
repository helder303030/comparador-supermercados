import test from "node:test";
import assert from "node:assert/strict";
import { completarJuntos, equivalentes, mesmoArtigo, talvezEste } from "../motor/index.js";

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
test("marcas escritas de outra maneira, e diferenças que não deixam juntar", () => {
  const par = (n1, m1, p1, n2, m2, p2, e) => mesmoArtigo(art("pingo-doce", "x", n1, m1, p1, e), [art("auchan", "y", n2, m2, p2, e)]).auchan?.id ?? null;
  const g = { peso_kg: 0.2 };
  assert.equal(par("Queijo Fundido para Barrar", "ERU Queru", 3.29, "QUEIJO ERU PARA BARRAR CLASSIC 200G", "ERU", 3.25, g), "y");
  assert.equal(par("Iogurte Grego Natural", "Oikos Danone", 4.99, "IOGURTE GREGO OIKOS NATURAL 900GR", "OIKOS", 4.99, { peso_kg: 0.9 }), "y");
  assert.equal(par("Queijo Fundido Porções Light", "A Vaca que ri", 3.49, "QUEIJO A VACA QUE RI LIGHT PORÇÕES 250G", "A VACA QUE RI", 3.49, { peso_kg: 0.25 }), "y");
  assert.equal(par("Desodorizante Spray Anarchy For Him", "Axe", 5.99, "DEO AXE SPRAY ANARCHY FOR HIM 150ML", "AXE", 3.89, { volume_l: 0.15 }), "y");
  assert.equal(par("Queijo Fresco Light", "Matinal", 2.69, "QUEIJO MATINAL FRESCO 200G", "MATINAL", 2.69, g), null);
  assert.equal(par("Leite UHT Magro sem Lactose", "Mimosa", 1.29, "LEITE MAGRO UHT MIMOSA SEM LACTOSE +PROTEINA 1 LT", "MIMOSA", 2.49, { volume_l: 1 }), null);
  assert.equal(par("Snack para Gato com Vaca", "Catisfactions", 2.29, "SNACKS PARA GATO CATISFACTIONS COM ATUM 60G", "CATISFACTIONS", 2.29, { peso_kg: 0.06 }), null);
  assert.equal(par("Arroz Agulha", "Pingo Doce", 1, "ARROZ AGULHA AUCHAN 1KG", "AUCHAN", 1, { peso_kg: 1 }), null, "marca própria é de cada loja");
});
test("um supermercado que entre de novo fica com as mesmas regras, sem mexer em nada", () => {
  const nova = [...ARTIGOS, art("loja-nova", "77", "Conchinhas Conchas Milaneza emb. 500 g", "Milaneza", 1.2, { peso_kg: 0.5 }), art("loja-nova", "78", "Barras Cereais Golden Grahams", "Nestlé Golden Grahams", 3.5, { peso_kg: 0.15 })];
  const p = { id: "p", nome: "x", artigos_juntos: ["auchan|4"] };
  assert.deepEqual(completarJuntos([p], nova)[0].artigos_juntos.sort(), ["auchan|4", "loja-nova|78", "pingo-doce|5"]);
  // Criado só com o nome, sem artigo escolhido.
  assert.deepEqual(completarJuntos([{ id: "q", nome: "Macarronete milaneza riscado ge" }], nova)[0].artigos_juntos, ["pingo-doce|9"]);
});
test("na dúvida, a app mostra os que podem ser e a pessoa escolhe", () => {
  const a = art("auchan", "1", "SALSICHAS PORCO IZIDORO BOCKWURST", "IZIDORO", 1.98, { peso_kg: 0.4 });
  const l = [art("pingo-doce", "2", "Salsichas Bockwurst Gigantes", "Izidoro", 4, { peso_kg: 0.6 }), art("pingo-doce", "3", "Arroz Agulha", "Cigala", 1, { peso_kg: 1 })];
  assert.equal(mesmoArtigo(a, l)["pingo-doce"], undefined);
  assert.deepEqual(talvezEste(a, l, "pingo-doce").map((x) => x.id), ["2"]);
  assert.deepEqual(talvezEste(a, l, "pingo-doce", new Set(["pingo-doce|2"])), []);
});
