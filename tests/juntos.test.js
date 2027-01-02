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
test("marca própria: o equivalente da marca da outra loja conta; o que for diferente não", async () => {
  const { marcaIgual, ofertasPorNome } = await import("../motor/index.js");
  const gel = "https://x/pt/congelados/legumes/";
  const l = [
    { ...art("pingo-doce", "1", "Cebola aos Cubos Congelada", "Pingo Doce", 0.99, { peso_kg: 0.4 }), url: gel },
    { ...art("auchan", "1", "CEBOLA AUCHAN PICADA 400G", "AUCHAN", 0.99, { peso_kg: 0.4 }), url: gel },
    art("auchan", "2", "CEBOLA CHALOTA AUCHAN PICADA 400G", "AUCHAN", 0.9, { peso_kg: 0.4 }),
    art("pingo-doce", "3", "Feijão Encarnado em Lata", "Pingo Doce", 1.15, { peso_kg: 0.52 }),
    art("auchan", "3", "FEIJÃO ENCARNADO AUCHAN COZIDO 820(520)G", "AUCHAN", 1.15, { peso_kg: 0.82, peso_escorrido_kg: 0.52 }),
    art("auchan", "4", "FEIJÃO ENCARNADO AUCHAN FRASCO 540(400)G", "AUCHAN", 0.85, { peso_kg: 0.54, peso_escorrido_kg: 0.4 }),
    art("pingo-doce", "5", "Polpa de Tomate com Cebola e Alho", "Pingo Doce", 1.39, { volume_l: 0.5 }),
    art("auchan", "5", "POLPA DE TOMATE AUCHAN COM CEBOLA E ALHO 500G", "AUCHAN", 1.39, { peso_kg: 0.5 }),
    art("auchan", "6", "POLPA DE TOMATE AUCHAN 500G", "AUCHAN", 0.99, { peso_kg: 0.5 }),
    art("pingo-doce", "7", "Azeite Virgem Extra As Nossas Planícies", "Pingo Doce", 3.65, { volume_l: 0.75 }),
    art("auchan", "7", "AZEITE VIRGEM EXTRA AUCHAN 750 ML", "AUCHAN", 3.69, { volume_l: 0.75 }),
    art("auchan", "8", "AZEITE VIRGEM EXTRA GALLO 750 ML", "GALLO", 2, { volume_l: 0.75 }),
    art("pingo-doce", "9", "Costeletas de Porco", "Nosso Talho", 4.99, { peso_kg: 1 }),
    art("auchan", "9", "COSTELA DE PORCO AUCHAN KG", "AUCHAN", 3.99, { peso_kg: 1 }),
    art("pingo-doce", "10", "Ovos de Solo Classe L", "Pingo Doce", 3.19, { unidades: 12 }),
    art("auchan", "10", "OVOS GALINHAS SOLO AUCHAN CLASSE M 12UN", "AUCHAN", 2.99, { unidades: 12 }),
    art("pingo-doce", "11", "Sacos de Lixo com Atilho 100L", "Pingo Doce", 1.39, { unidades: 10 }),
    art("auchan", "11", "SACOS DE LIXO POLEGAR COM ATILHO 30L 10UN", "POLEGAR", 0.9, { unidades: 10 }),
  ];
  const de = (id) => marcaIgual(l.find((a) => a.loja === "pingo-doce" && a.id === id), l).auchan?.id ?? null;
  assert.deepEqual(["1", "3", "5", "7", "9", "10", "11"].map(de), ["1", "3", "5", "7", null, null, null]);
  assert.equal(marcaIgual(l[1], l)["pingo-doce"].id, "1", "ao contrário também");
  // Criado pelo nome, sem artigo escolhido, e a polpa em kg conta num produto em litros.
  const p = (nome, x) => ({ id: "p", nome, variantes: [], metrica: "kg", ...x });
  assert.deepEqual(completarJuntos([p("Cebola aos Cubos Congelada Pingo Doce")], l)[0].artigos_juntos, ["auchan|1"]);
  const polpa = completarJuntos([p("Polpa de Tomate com Cebola e Alho Pingo Doce", { metrica: "L", so_juntos: true, artigos_juntos: ["pingo-doce|5"] })], l);
  assert.equal(ofertasPorNome(polpa, l, "2027-01-02").find((o) => o.loja === "auchan").embalagem.volume_l, 0.5);
  assert.deepEqual(completarJuntos([p("x", { artigos_juntos: ["pingo-doce|7"], artigos_fora: ["auchan|7"] })], l)[0].artigos_juntos, ["pingo-doce|7"]);
});

test("um artigo retirado, ou que saiu do site, não impede de encontrar o certo", () => {
  const e = (peso_kg, peso_escorrido_kg) => ({ peso_kg, ...(peso_escorrido_kg && { peso_escorrido_kg }) });
  const l = [
    { loja: "pingo-doce", id: "1", nome: "Feijão Encarnado em Lata", marca: "Pingo Doce", preco_normal: 0.84, embalagem: e(0.26), url: "" },
    { loja: "auchan", id: "2", nome: "FEIJÃO ENCARNADO AUCHAN FRASCO 540(400)G", marca: "AUCHAN", preco_normal: 0.85, embalagem: e(0.54, 0.4), url: "" },
    { loja: "auchan", id: "3", nome: "FEIJÃO ENCARNADO AUCHAN COZIDO 420(260)G", marca: "AUCHAN", preco_normal: 0.84, embalagem: e(0.42, 0.26), url: "" },
  ];
  const juntos = (mais) => completarJuntos([{ id: "p", nome: "x", ...mais }], l)[0].artigos_juntos;
  assert.ok(juntos({ artigos_juntos: ["pingo-doce|1", "auchan|2"], artigos_fora: ["auchan|2"] }).includes("auchan|3"));
  assert.ok(juntos({ artigos_juntos: ["auchan|2", "pingo-doce|1"], artigos_fora: ["auchan|2"] }).includes("auchan|3"));
  assert.ok(juntos({ artigos_juntos: ["pingo-doce|1", "auchan|999"] }).includes("auchan|3"));
  // O que ainda serve fica, e o que a pessoa disse que não é não volta.
  assert.ok(!juntos({ artigos_juntos: ["pingo-doce|1", "auchan|2"] }).includes("auchan|3"));
  assert.ok(!juntos({ artigos_juntos: ["pingo-doce|1"], artigos_fora: ["auchan|3"] }).includes("auchan|3"));
});

test("a cebola picada do Continente, de 600 g e sem dizer que é congelada, é a do Pingo Doce de 400 g", async () => {
  const { marcaIgual, ofertasPorNome } = await import("../motor/index.js");
  const pd = { ...art("pingo-doce", "1", "Cebola aos Cubos Congelada", "Pingo Doce", 0.99, { peso_kg: 0.4 }), url: "https://x/congelados/legumes/" };
  const cnt = (id, nome, preco, peso_kg, mais) => ({ ...art("continente", id, nome, "Continente", preco, { peso_kg }), url: "https://www.continente.pt/produto/x.html", ...mais });
  const picada = cnt("2", "Cebola Picada", 1.49, 0.6);
  const par = (...l) => marcaIgual(pd, [pd, ...l]).continente?.id ?? null;
  assert.equal(par(picada), "2");
  assert.equal(par(cnt("2", "Cebola Picada Continente", 1.49, 0.6, { setor: "congelados" })), "2");
  assert.equal(par(picada, cnt("3", "Cebola Picada", 1.05, 0.4)), "3", "com o mesmo tamanho, fica esse");
  assert.equal(par(cnt("4", "Cebola Roxa Picada", 1.49, 0.6)), null);
  assert.equal(par(cnt("5", "Cebola Picada", 1.49, 2.5)), null, "seis vezes maior já não");
  assert.equal(par(cnt("6", "Cebola Picada", 4.49, 0.6)), null, "o triplo do preço por kg não é o mesmo");
  for (const so_juntos of [false, true]) {
    const [p] = completarJuntos([{ id: "p", nome: "Cebola aos Cubos Congelada Pingo Doce", variantes: [], metrica: "kg", so_juntos, artigos_juntos: ["pingo-doce|1"] }], [pd, picada]);
    assert.ok(ofertasPorNome([p], [pd, picada], "2027-01-02").some((o) => o.loja === "continente" && o.embalagem.peso_kg === 0.6));
  }
});
