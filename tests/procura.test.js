import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { taxaDaLoja } from "../motor/procura.js";
import { calcularOrcamento, pouparPorArtigo, procurar, sugerir, termoDe } from "../motor/index.js";
import { criarOfertas, escolher, lerConteudo, lerTextoContinente } from "../motor/ofertas-lidas.js";
import { REGRAS, reconhecer } from "../motor/regras.js";
import { juntarOfertas } from "../app/precos.js";

const catalogo = JSON.parse(readFileSync(new URL("../data/db.json", import.meta.url)));
const produtos = new Map(catalogo.produtos.map((p) => [p.id, p]));
const a = (loja, nome, preco_normal, embalagem, mais = {}) => ({ loja, id: nome, nome, marca: "", preco_normal, preco_imediato: null, embalagem, ...mais });
const hoje = "2026-12-30";

test("procura: o melhor preço é por medida, e os descontos podem mudar a escolha", () => {
  const db = structuredClone(catalogo);
  const artigos = [a("auchan", "ARROZ XX 1KG", 1.15, { peso_kg: 1 }), a("pingo-doce", "Arroz YY", 6, { peso_kg: 5 }), a("auchan", "ARROZ ZZ", 0.9, { peso_kg: 0.5 }), a("auchan", "MASSA", 0.1, { peso_kg: 1 })];
  const semDescontos = procurar(db, artigos, "arroz", { hoje });
  assert.deepEqual([semDescontos.medida, semDescontos.linhas.length, semDescontos.melhor.artigo.loja], ["kg", 3, "auchan"]);
  // Poupa Mais: 3€ por cada 30€ → 10% → 1,20 €/kg passa a 1,08.
  assert.equal(semDescontos.melhorComDescontos.artigo.loja, "pingo-doce");
  assert.equal(semDescontos.melhorComDescontos.com_descontos.toFixed(2), "1.08");
  db.perfis.find((p) => p.id === "base-pingo-doce").camada_c.patamares[0].ativo = true;
  // 200€ em 2 cartões: 60€ do 15/15 e 18€ do Poupa Mais → paga-se 122€.
  assert.equal(procurar(db, artigos, "arroz", { hoje }).melhorComDescontos.com_descontos.toFixed(3), (1.2 * 0.61).toFixed(3));
});
test("procura: compara por dose, com acentos, plurais e esgotados", () => {
  const artigos = [a("auchan", "DETERGENTE LÍQUIDO A", 5, { volume_l: 2, doses: 20 }), a("auchan", "Detergente líquido B", 8, { volume_l: 2, doses: 40 }), a("auchan", "Detergente liquido C", 1, { doses: 40 }, { esgotado: true })];
  const r = procurar(catalogo, artigos, "detergentes liquido", { hoje });
  assert.deepEqual([r.medida, r.linhas.map((l) => l.artigo.nome)], ["dose", ["Detergente líquido B", "DETERGENTE LÍQUIDO A"]]);
  assert.equal(procurar(catalogo, artigos, "  ", { hoje }), null);
  assert.equal(procurar(catalogo, artigos, "xpto", { hoje }).linhas.length, 0);
});
test("conteúdo da embalagem: packs, peso escorrido, rolos e venda ao peso", () => {
  const ler = (nome, preco = 1, por_medida = null, medida = null) => lerConteudo({ nome, preco, por_medida, medida });
  assert.deepEqual(ler("AGUA XX 6X1.5L"), { embalagem: { unidades: 6, volume_l: 9 }, a_peso: false, garrafa: 1.5 });
  assert.deepEqual(ler("ATUM XX 120(78)G").embalagem, { peso_kg: 0.12, peso_escorrido_kg: 0.078 });
  assert.deepEqual([ler("PAPEL 18+6 ROLOS").embalagem.rolos, ler("PAPEL COMPACTO 6=12 ROLOS").embalagem.rolos], [24, 6]);
  assert.deepEqual(ler("BANANA KG", 1.29, { valor: 1.29, por: "kg" }), { embalagem: { peso_kg: 1 }, a_peso: true, garrafa: null });
  assert.equal(ler("Coisa 100% natural", 2, { valor: 4, por: "kg" }).embalagem.peso_kg, 0.5);
  assert.equal(ler("Coisa"), null);
  assert.deepEqual([ler("MAÇÃ PINK LADY KG", 3).a_peso, ler("SALMÃO INTEIRO 2KG A 3KG", 9.99).embalagem.peso_kg, ler("ARROZ 1 KG", 1).a_peso], [true, 1, false]);
  // 2,99 €/kg de uma peça com 0,43 kg: o preço já é por kg.
  assert.deepEqual(lerConteudo({ nome: "Brócolos", medida: "0.43 Kg", preco: 2.99, por_kg: true }).embalagem, { peso_kg: 1 });
  const [alface] = criarOfertas({ loja: "pingo-doce", id: "1", nome: "Alface Frisada", medida: "0.5 Kg", preco: 2, por_kg: true, url: "https://www.pingodoce.pt/home/produtos/frutas-e-vegetais/vegetais/alfaces/alface-frisada-1234.html" }, produtos, hoje);
  assert.deepEqual([alface.preco_normal, alface.embalagem, alface.a_peso], [1, { peso_kg: 0.5, unidades: 1 }, false]);
});
test("cada produto do catálogo tem regra, com as mesmas variantes", () => {
  for (const p of catalogo.produtos) {
    assert.ok(REGRAS[p.id], p.id);
    if (p.id !== "agua-lisa") assert.deepEqual(Object.keys(REGRAS[p.id][3] ?? {}).toSorted(), p.variantes.toSorted(), p.id);
  }
});
test("reconhece o produto pelo endereço e recusa parecidos", () => {
  const PD = "https://www.pingodoce.pt/home/produtos/";
  assert.deepEqual(reconhecer(`${PD}leite-e-bebidas-vegetais/leite/leite-uht-meio-gordo-pingo-doce-1234.html`), [{ produto_id: "leite", variante: "Meio-Gordo" }]);
  assert.deepEqual(reconhecer(`${PD}leite-e-bebidas-vegetais/leite/leite-uht-meio-gordo-sem-lactose-1234.html`), [{ produto_id: "leite-sem-lactose", variante: "Meio-Gordo" }]); // nunca conta como leite normal
  assert.equal(reconhecer("https://www.auchan.pt/pt/alimentacao/mercearia/arroz-e-massa/arroz/arroz-agulha-xx-1kg/77.html")[0].produto_id, "arroz-agulha");
});
test("ofertas: preço estranho sai e o preço à mão antigo dá lugar ao lido", () => {
  const url = "https://www.auchan.pt/pt/alimentacao/mercearia/arroz-e-massa/arroz/arroz-agulha-xx-1kg/77.html";
  const lidas = [1.1, 1.2, 1.3, 0.1].flatMap((preco, i) => criarOfertas({ loja: "auchan", id: String(i), nome: "ARROZ AGULHA 1KG", preco, url }, produtos, hoje));
  const r = escolher(lidas, produtos);
  assert.deepEqual([r.ofertas.length, r.fora.length], [3, 1]);
  const mao = (data) => ({ id: data, loja: "auchan", produto_id: "arroz-agulha", variante: null, data, preco_normal: 1 });
  const db = { produtos: catalogo.produtos, ofertas: [mao("2026-12-01"), mao(hoje)] };
  assert.deepEqual(juntarOfertas(db, r.ofertas).filter((o) => !o.id.startsWith("auto")).map((o) => o.data), [hoje]);
});
test("sugestões: afinam a cada letra", () => {
  const artigos = [a("auchan", "REFRIGERANTE COCA-COLA 1L", 1, {}), a("pingo-doce", "Cola Pingo Doce", 1, {}), a("auchan", "COUVE", 1, {}), a("auchan", "ARROZ", 1, {})];
  const ver = (t) => sugerir(artigos, t).map((x) => x.nome);
  assert.deepEqual(ver("c"), []);
  assert.deepEqual(ver("co"), ["Cola Pingo Doce", "COUVE", "REFRIGERANTE COCA-COLA 1L"]);
  assert.deepEqual(ver("coca"), ["REFRIGERANTE COCA-COLA 1L"]);
  assert.equal(termoDe(artigos[0]), "refrigerante coca");
});
test("texto copiado do Continente: nome, embalagem e preço; o PVPR não conta como desconto", () => {
  const texto = "Filtros\nLimpar\n\nLeite UHT Meio Gordo XX\nemb. 6 x 1 lt\n\nIndisponível\nPVPR 6,00€\n5,40€\n0,90€/lt\n\n10 %\n\nArroz Agulha YY\nemb. 1 kg\n1,15€\nMaçã Gala\nQuant. Mínima = 150 gr (1 un)\n1,99€/kg\n";
  const lidos = lerTextoContinente(texto);
  assert.deepEqual(lidos.map((x) => [x.nome, x.preco, x.preco_normal]), [["Leite UHT Meio Gordo XX", 5.4, null], ["Arroz Agulha YY", 1.15, null], ["Maçã Gala", 1.99, null]]);
  const ofertas = lidos.flatMap((x) => criarOfertas(x, produtos, hoje));
  assert.deepEqual(ofertas.map((o) => [o.produto_id, o.variante, o.embalagem.volume_l ?? o.embalagem.peso_kg]), [["leite", "Meio-Gordo", 6], ["arroz-agulha", null, 1], ["macas", "Gala", 1]]);
  assert.deepEqual(lerTextoContinente("qualquer coisa 3,00€"), []);
});
test("poupança por artigo: o desconto conta mesmo com uma lista pequena", () => {
  const db = structuredClone(catalogo);
  const o = (loja, preco) => ({ id: loja, loja, produto_id: "arroz-basmati", variante: null, nome: "Arroz", data: hoje, preco_normal: preco, preco_imediato: null, retorno_cartao: 0, embalagem: { peso_kg: 1 } });
  db.ofertas = [o("pingo-doce", 1.89), o("auchan", 1.8)];
  const lista = [{ produto_id: "arroz-basmati", variante: null, quantidade: 1, unidade: "kg" }];
  const ver = () => pouparPorArtigo(db, calcularOrcamento(db, lista, { hoje }), lista, { hoje })[0];
  let r = ver();
  assert.deepEqual([r.metrica, r.melhor.loja, r.melhorComDescontos.loja, r.melhorComDescontos.compras], ["kg", "auchan", "pingo-doce", 30]);
  assert.equal(r.melhorComDescontos.com_descontos.toFixed(3), "1.701");
  const bonus = db.perfis.find((p) => p.loja === "pingo-doce").camada_c.patamares.find((p) => p.limiar === 100);
  bonus.ativo = true;
  r = ver();
  assert.deepEqual([r.melhorComDescontos.com_descontos.toFixed(3), r.melhorComDescontos.compras], ["1.153", 100], "com 100 € já se tem o desconto todo do 15/15");
  bonus.ativo = false;
  db.produtos.find((p) => p.id === "arroz-basmati").excluido_campanha = true;
  r = ver();
  assert.equal(r.melhorComDescontos.loja, "auchan");
});
test("Continente Carrega: a taxa de 10% vale para qualquer valor de compras", () => {
  const db = structuredClone(catalogo);
  Object.assign(db.perfis.find((p) => p.id === "base-continente").camada_c.percentagens[0], { ativo: true, carregado_em: hoje });
  assert.deepEqual(taxaDaLoja(db, "continente", hoje), { taxa: 0.9, compras: 0 });
  assert.equal(taxaDaLoja(db, "pingo-doce", hoje).compras, 30);
});
test("água com gás não traz água sem gás", async () => {
  const { sugerir } = await import("../motor/index.js");
  const l = ["Água sem Gás Garrafão", "Água com Gás Pack 6", "AGUA C/GAS PEDRAS"].map((nome, i) => ({ nome, loja: "auchan", id: i }));
  assert.deepEqual(sugerir(l, "agua com gas").map((a) => a.id), [1, 2]);
  assert.deepEqual(sugerir(l, "água sem gás").map((a) => a.id), [0]);
});

test("produtos criados pela pessoa recebem preços pelos artigos com o mesmo nome", async () => {
  const { eProprio, ofertasPorNome } = await import("../motor/index.js");
  const a = (id, nome, preco, x) => ({ loja: "auchan", id, nome, marca: "", preco_normal: preco, preco_imediato: null, embalagem: { peso_kg: 0.2 }, a_peso: false, url: "https://www.auchan.pt/pt/alimentacao/x/1.html", ...x });
  const artigos = [a("1", "HÚMUS AUCHAN CLÁSSICO 200G", 1.5), a("2", "Húmus de Beterraba", 2, { loja: "pingo-doce" }), a("3", "BOLACHAS SABOR HUMUS", 1), a("4", "HUMUS PARA GATO", 0.5, { url: "https://www.auchan.pt/pt/animais/x/4.html" }), a("5", "HÚMUS PICANTE 200G", 1)];
  const p = { id: "humus", nome: "Húmus", metrica: "kg", categoria: "mercearia", variantes: [] };
  assert.equal(eProprio(p), true);
  assert.equal(eProprio({ id: "leite" }), false);
  const ids = (x) => ofertasPorNome([{ ...p, ...x }], artigos, "2026-12-30").map((o) => o.id).sort();
  assert.deepEqual(ids(), ["auto-auchan-1-humus", "auto-auchan-5-humus", "auto-pingo-doce-2-humus"]);
  assert.deepEqual(ids({ artigos_fora: ["auchan|5"] }), ["auto-auchan-1-humus", "auto-pingo-doce-2-humus"]);
  const [v] = ofertasPorNome([{ ...p, variantes: ["Picante"] }], artigos, "2026-12-30");
  assert.deepEqual([v.id, v.variante, v.data], ["auto-auchan-5-humus", "Picante", "2026-12-30"]);
});

test("congelados: o corredor conta como nome, e os números com barra não partem o endereço", () => {
  const a = (nome, url) => ({ loja: "auchan", id: nome, nome, marca: "", preco_normal: 1, preco_imediato: null, embalagem: { peso_kg: 1 }, url: `https://www.auchan.pt/pt/${url}/1.html` });
  const artigos = [a("ERVILHAS AUCHAN 1KG", "congelados/legumes-e-fruta/legumes/ervilhas-auchan-1kg"), a("ERVILHAS EM LATA", "alimentacao/mercearia/conservas/ervilhas-em-lata"),
    a("SAPATEIRA", "produtos-frescos/peixaria/marisco/sapateira-descongelada")];
  assert.deepEqual(sugerir(artigos, "ervilhas congeladas").map((x) => x.nome), ["ERVILHAS AUCHAN 1KG"]);
  assert.deepEqual(sugerir(artigos, "congelados").map((x) => x.nome), ["ERVILHAS AUCHAN 1KG"]);
  assert.deepEqual(reconhecer("https://www.pingodoce.pt/home/produtos/peixaria/marisco/marisco-congelado/miolo-de-camarao-40%2F60-congelado-pingo-doce-970146.html").map((x) => x.produto_id), ["camarao-congelado"]);
});

test("pesos impossíveis e comida de animais não ganham a comparação", () => {
  assert.deepEqual(lerConteudo({ nome: "LASANHA IGLO BOLONHESA 300G", preco: 3.99, por_medida: { valor: 0.01, por: "kg" } }).embalagem, { peso_kg: 0.3 });
  assert.equal(lerConteudo({ nome: "DOURADA FRESCA INTEIRA 400/600 KG", medida: "2 un", preco: 8.99, por_medida: { valor: 4.5, por: "un" } }).a_peso, true);
  assert.deepEqual(lerConteudo({ nome: "FRALDAS DODOT T8 23-43KG 9UN", preco: 9.99 }).embalagem, { unidades: 9 });
  assert.deepEqual(lerConteudo({ nome: "SACO DE LIXO 50L 15UN", preco: 1.49 }).embalagem, { unidades: 15 });
  const a = (nome, marca, url) => ({ loja: "pingo-doce", id: nome, nome, marca, preco_normal: 1, preco_imediato: null, embalagem: { peso_kg: 1 }, url });
  const artigos = [a("Trinca de Arroz", "Activpet", "https://x/animais/caes/a"), a("Arroz Agulha", "Pingo Doce", "https://x/mercearia/a"), a("Ração Whiskas", "Whiskas", "https://x/animais/gatos/b")];
  assert.deepEqual(sugerir(artigos, "arroz").map((x) => x.nome), ["Arroz Agulha"]);
  assert.equal(sugerir(artigos, "arroz cao").length, 0);
  assert.equal(sugerir(artigos, "whiskas").length, 1);
});

test("igual ou parecido nas outras lojas: a mesma coisa com outro nome, nunca outro sabor ou tipo", async () => {
  const { equivalentes, ofertasPorNome } = await import("../motor/index.js");
  const a = (loja, id, nome, marca, preco, embalagem) => ({ loja, id, nome, marca, preco_normal: preco, preco_imediato: null, embalagem, url: "https://x/laticinios/a" });
  const pd = a("pingo-doce", "1", "Iogurte Líquido Magro Morango Pack 4", "Pingo Doce", 1.2, { volume_l: 0.6 });
  const lojas = [pd, a("auchan", "2", "IOGURTE LÍQUIDO MAGRO AUCHAN MORANGO 4X160G", "AUCHAN", 1.1, { volume_l: 0.64 }), a("auchan", "3", "IOGURTE LÍQUIDO MAGRO AUCHAN BANANA 4X160G", "AUCHAN", 0.5, { volume_l: 0.64 }),
    a("auchan", "4", "IOGURTE LÍQUIDO MAGRO MORANGO SEM LACTOSE 4X160G", "MIMOSA", 0.4, { volume_l: 0.64 }), a("auchan", "5", "IOGURTE LÍQUIDO MORANGO 4X160G", "AUCHAN", 0.3, { volume_l: 0.64 })];
  assert.deepEqual(equivalentes(pd, lojas).map((x) => x.artigo.id), ["2"]);
  assert.deepEqual(equivalentes(a("pingo-doce", "9", "Farinha com Fermento", "Pingo Doce", 1, { peso_kg: 1 }), [a("auchan", "8", "FARINHA SEM FERMENTO", "AUCHAN", 1, { peso_kg: 1 })]), []);
  // O escolhido à mão conta mesmo com outro nome; o recusado não conta mesmo com o mesmo nome.
  const p = { id: "novo", nome: "Coisa boa", metrica: "L", variantes: [], artigos_juntos: ["pingo-doce|1", "auchan|2"] };
  assert.deepEqual(ofertasPorNome([p], lojas, "2026-12-31").map((o) => o.loja).sort(), ["auchan", "pingo-doce"]);
  assert.deepEqual(ofertasPorNome([{ ...p, artigos_fora: ["auchan|2"] }], lojas, "2026-12-31").map((o) => o.loja), ["pingo-doce"]);
});
test("produto criado: vinagre de vinho branco não é vinho, e o artigo lido é mesmo esse", async () => {
  const { ofertasPorNome } = await import("../motor/index.js");
  const a = (id, nome, preco_normal, preco_imediato = null, volume_l = 1, marca = "Pingo Doce", loja = "pingo-doce") => ({ id, loja, nome, marca, preco_normal, preco_imediato, embalagem: { volume_l } });
  const lojas = [a("1", "Vinagre de Vinho Branco", 0.75), a("2", "Vinho Branco Pingo Doce", 0.99), a("3", "Vinho Branco Dão Pingo Doce Colheita Selecionada", 2.29, 1.89, 0.75),
    a("4", "VINAGRE CRISTAL VINHO BRANCO 500ML", 0.8, null, 0.5, "CRISTAL", "auchan"), a("5", "GARRAFA VINHO BRANCO 0.75L", 2, null, 0.75, "X", "auchan")];
  const ids = (nome, x = {}) => ofertasPorNome([{ id: "p", nome, metrica: "L", variantes: [], ...x }], lojas, "2026-12-31").map((o) => o.id.split("-").at(-2)).sort();
  assert.deepEqual(ids("Vinho Branco Pingo Doce"), ["2"]);
  assert.deepEqual(ids("Vinho Branco Pingo Doce", { artigos_juntos: ["pingo-doce|3"] }), ["2", "3"], "os escolhidos pela pessoa ficam");
  assert.deepEqual(ids("Vinho branco"), ["2", "3", "5"], "um nome geral continua a comparar todos, sem o vinagre");
  assert.deepEqual(ids("Vinagre"), ["1", "4"]);
});
test("só este artigo: nem o refil nem outro tamanho; nas outras lojas, o do mesmo tamanho", async () => {
  const { equivalentes, ofertasPorNome } = await import("../motor/index.js");
  const a = (loja, id, nome, volume_l, preco_normal, preco_imediato = null) => ({ loja, id, nome, marca: "Elvive", preco_normal, preco_imediato, embalagem: { volume_l } });
  const este = a("auchan", "1", "CHAMPÔ ELVIVE HIDRA HIALURÓNICO 400 ML", 0.4, 3.99);
  const lojas = [este, a("auchan", "2", "CHAMPO ELVIVE REFILL HIDRA HIALURONICO 500ML", 0.5, 3.89), a("pingo-doce", "3", "Champô Elvive Hidra Hialurónico", 0.7, 11.49, 6.89), a("pingo-doce", "4", "Champô Elvive Hidra Hialurónico", 0.4, 6.59, 3.94)];
  assert.equal(equivalentes(este, lojas)[0].artigo.id, "3", "o mais barato por litro");
  assert.equal(equivalentes(este, lojas, { mesmoTamanho: true })[0].artigo.id, "4");
  const p = { id: "p", nome: "Champô Elvive Hidra Hialurónico", metrica: "L", variantes: [], artigos_juntos: ["auchan|1", "pingo-doce|4"] };
  const ids = (x) => ofertasPorNome([{ ...p, ...x }], lojas, "2026-12-31").map((o) => o.id.split("-").at(-2)).sort();
  assert.deepEqual(ids({ so_juntos: true }), ["1", "4"]);
  assert.equal(ids({}).length, 4);
});
test("marca escolhida num produto do catálogo: conta mesmo sem estar entre os mais baratos da loja", async () => {
  const { ofertasDaMarca } = await import("../motor/index.js");
  const champo = { id: "champo", nome: "Champô", metrica: "L", variantes: [] };
  const url = "https://www.auchan.pt/pt/beleza-e-higiene/cabelo-e-coloracao/champo-tratamento/";
  const a = (id, nome, marca, u) => ({ loja: "auchan", id, nome, marca, preco_normal: 3.99, preco_imediato: null, embalagem: { volume_l: 0.4 }, a_peso: false, url: `${url}${u}/${id}.html` });
  const o = ofertasDaMarca([{ produto: champo, marca: "ELVIVE" }], [a("3427416", "CHAMPÔ ELVIVE HIDRA 400 ML", "ELVIVE", "champo-elvive-hidra-hialuronico-400-ml"), a("5", "CHAMPÔ COSMIA OVOS 400ML", "COSMIA", "champo-cosmia-ovos-400ml")], new Map([["champo", champo]]), "2026-12-31");
  assert.deepEqual(o.map((x) => [x.id, x.preco_normal, x.embalagem.volume_l]), [["auto-auchan-3427416-champo", 3.99, 0.4]]);
});

test("pesquisa da Lista: um pouco de cada tipo, e 'pota' não é 'potato' (pedido em 02/01/2027)", async () => {
  const { sugerirVariados } = await import("../motor/procura.js");
  const a = (id, nome, loja = "auchan") => ({ id, nome, loja, marca: "", embalagem: {}, url: "" });
  const l = [a(1, "Potato Sticks"), a(2, "Pota com Alho 1"), a(3, "Pota com Alho 2"), a(4, "Pota com Alho 3"), a(5, "Pota Fresca"), a(6, "Tentáculos de Pota A"), a(7, "Tentáculos de Pota B"), a(8, "Tiras de Pota"), a(9, "Bolacha com Pota")];
  const r = sugerirVariados(l, "pota").map((x) => x.id);
  assert.equal(r.length, 9); // vêm todos: quem mostra escolhe quantos
  assert.deepEqual(r.slice(0, 2), [2, 6]); // primeiro um que começa por "pota", depois os outros tipos
  assert.deepEqual(r.slice(0, 4).sort(), [2, 5, 6, 8]);
  assert.equal(r.at(-1), 1);
  assert.equal(sugerirVariados(l, "pot").length, 9); // a meio de escrever
  assert.deepEqual(sugerirVariados(l, "tentáculos de pota").map((x) => x.id), [6, 7]);
});
test("pota: a inteira, os tentáculos e as tiras e cubos comparam-se à parte", async () => {
  const { reconhecerNome: r } = await import("../motor/regras.js");
  for (const [nome, certo] of [["Pota Fresca", "pota|Fresco"], ["Tentáculos de Pota", "tentaculos-de-pota|Crus"], ["Tentáculos de Pota Cozidos Congelados", "tentaculos-de-pota|Cozidos"], ["Pota Cubos Congelados", "tiras-e-cubos-de-pota|"], ["Rodelas de Pota", "tiras-e-cubos-de-pota|"],
    ["Tiras de Pota Panadas", "marisco-panado|"], ["Tentáculos de Pota em Molho Marinheiro", "conservas-de-peixe|Lulas, pota e polvo"]]) assert.equal(r(nome).map((x) => `${x.produto_id}|${x.variante ?? ""}`).join(), certo, nome);
  const { ligacaoErrada } = await import("../app/artigos-continente.js");
  assert.deepEqual(["Tentáculos de Pota Congelados", "Pota Fresca"].map((nome) => ligacaoErrada({ id: "auto-continente-1-pota", produto_id: "pota", nome })), [true, false]);
});

test("chocolate em pó e papel higiénico: cada loja escreve de sua maneira (encontrado pelo utilizador em 02/01/2027)", async () => {
  const { marcaIgual } = await import("../motor/marca-igual.js");
  const { reconhecerNome: r } = await import("../motor/regras.js");
  const a = (loja, id, nome, marca, preco_normal, embalagem) => ({ loja, id, nome, marca, preco_normal, preco_imediato: null, embalagem, a_peso: false, url: "" });
  const pd = a("pingo-doce", "1", "Chocolate em Pó", "Pingo Doce", 4.35, { peso_kg: 0.8 });
  const l = [a("auchan", "2", "ACHOCOLATADO AUCHAN EM PÓ CAO KIDO 1KG", "AUCHAN", 6.2, { peso_kg: 1 }), a("continente", "3", "Bebida de Chocolate Solúvel sem Glúten Continente", "Continente", 3.99, { peso_kg: 0.8 }),
    a("continente", "4", "Bebida de Chocolate Solúvel sem Glúten e sem Açúcar Continente Equilíbrio", "Continente Equilíbrio", 3.5, { peso_kg: 0.8 }), a("auchan", "5", "CHOCOLATE AUCHAN EM PÓ BIO 500G", "AUCHAN BIO", 3, { peso_kg: 0.5 })];
  assert.deepEqual(Object.values(marcaIgual(pd, l)).map((x) => x.id).sort(), ["2", "3"]); // nem sem açúcar, nem biológico
  const papel = a("pingo-doce", "6", "Papel Higiénico Liso 3 Folhas 12 Rolos", "Pingo Doce", 3.79, { rolos: 12 });
  const ps = [a("auchan", "7", "PAPEL HIGIÉNICO AUCHAN ULTRASSUAVE DECORADO 3 FOLHAS 12 ROLOS", "AUCHAN", 3.79, { rolos: 12 }), a("auchan", "8", "PAPEL HIGIÉNICO AUCHAN SUAVE E RESISTENTE 2F 12R", "AUCHAN", 2.5, { rolos: 12 }),
    a("auchan", "9", "PAPEL HIGIÉNICO AUCHAN ULTRASSUAVE TALCO 3 FOLHAS 12 ROLOS", "AUCHAN", 3, { rolos: 12 }), a("continente", "10", "Papel Higiénico 3 Folhas Extra Suave Continente", "Continente", 3.99, { rolos: 12 })];
  assert.deepEqual(Object.values(marcaIgual(papel, ps)).map((x) => x.id).sort(), ["10", "7"]); // nem de duas folhas, nem perfumado
  for (const [nome, certo] of [["Bebida de Chocolate Solúvel Nesquik", "achocolatado-em-po"], ["Chocolate em Pó Continente", "achocolatado-em-po"], ["Leite Achocolatado Ucal", "leite-achocolatado"], ["Cacau em Pó Cimarrom", "cacau-em-po"]]) assert.equal(r(nome).map((x) => x.produto_id).join(), certo, nome);
});

test("farinheira, pota e massa de pimentão reconhecem-se no Auchan e no Pingo Doce (02/01/2027)", async () => {
  const { reconhecer } = await import("../motor/regras.js");
  for (const [url, certo] of [["https://www.auchan.pt/pt/produtos-frescos/charcutaria/alheira-farinheira-e-morcela/farinheira-sel-150g/2406611.html", "farinheira"],
    ["https://www.auchan.pt/pt/alimentacao/mercearia/temperos/massa-quinta-davo-pimentao-380g/581047.html", "massa-de-pimentao"],
    ["https://www.auchan.pt/pt/alimentacao/mercearia/temperos/tempero-dom-duarte-massa-pimentao-200g/2209545.html", "massa-de-pimentao"]]) assert.deepEqual(reconhecer(url).map((x) => x.produto_id), [certo], url);
});

test("sem o artigo escolhido numa loja, compara-se com o mais parecido, o mais barato por medida (pedido em 02/01/2027)", async () => {
  const { parecidos, ofertasParecidas, calcularOrcamento } = await import("../motor/index.js");
  const a = (loja, id, nome, marca, preco_normal, embalagem, x = {}) => ({ loja, id, nome, marca, preco_normal, preco_imediato: null, embalagem, a_peso: false, url: "", ...x });
  const cafe = a("pingo-doce", "1", "Café Solúvel Clássico", "Delta", 6.79, { peso_kg: 0.2 });
  const la = [a("auchan", "2", "CAFÉ AUCHAN SOLÚVEL CLÁSSICO INTENSIDADE 8 200G", "AUCHAN", 4.99, { peso_kg: 0.2 }), a("auchan", "3", "CAFÉ AUCHAN SOLÚVEL CLÁSSICO INTENSIDADE 8 50G", "AUCHAN", 1.99, { peso_kg: 0.05 }),
    a("auchan", "4", "CAFÉ SOLÚVEL CLÁSSICO DESCAFEINADO 200G", "AUCHAN", 1, { peso_kg: 0.2 }), a("auchan", "5", "CAFÉ MOÍDO CLÁSSICO 200G", "AUCHAN", 1, { peso_kg: 0.2 })];
  const r = parecidos(cafe, la, { lojas: ["auchan"] });
  assert.equal(r.auchan.artigo.id, "2"); // mais caro na etiqueta, mais barato por kg; nem descafeinado nem moído
  assert.equal(r.auchan.igual, false);
  assert.equal(parecidos(cafe, la, { lojas: ["auchan"], fora: new Set(["auchan|2"]) }).auchan.artigo.id, "3");
  assert.deepEqual(parecidos(cafe, la.slice(2), { lojas: ["auchan"] }), {});
  const p = { id: "x", nome: "Café Solúvel Clássico Delta", categoria: "mercearia", metrica: "kg", variantes: [], so_juntos: true, artigos_juntos: ["pingo-doce|1"] };
  const db = { lojas: [{ id: "pingo-doce", nome: "PD" }, { id: "auchan", nome: "A" }], produtos: [p], ofertas: [{ ...cafe, id: "auto-pingo-doce-1-x", produto_id: "x", variante: null, data: "2027-01-02" }],
    parecidas: ofertasParecidas(p, cafe, la, ["auchan"], "2027-01-02"), definicoes: {}, perfis: [], cupoes: [] };
  const o = calcularOrcamento(db, [{ produto_id: "x", variante: null, quantidade: 0.2, unidade: "kg" }], { hoje: "2027-01-02" });
  assert.deepEqual(o.recomendacao.lojas, ["pingo-doce"]); // a compra respeita a escolha
  assert.deepEqual([o.comparacao.artigos, o.comparacao.sem_par.length, o.comparacao.opcoes[0].loja, o.comparacao.parecidos[0].loja], [1, 0, "auchan", "auchan"]);
});

test("500 g não é 50% de gordura: o flamengo fatiado não é light (02/01/2027)", async () => {
  const { reconhecerNome: r } = await import("../motor/regras.js");
  assert.equal(r("QUEIJO FLAMENGO VALFORMOSO FATIADO 500G")[0].variante, "Flamengo");
  assert.equal(r("Queijo Flamengo Fatiado -50% Gordura")[0].variante, "Light");
});

test("uma marca que a loja não vende compara-se com o mais barato do mesmo produto, dito como parecido; a compra não muda (02/01/2027)", async () => {
  const { calcularOrcamento, nasLojas } = await import("../motor/index.js");
  const o = (loja, marca, preco_normal, peso_kg = 1) => ({ id: `${loja}-${marca}`, loja, marca, nome: `Arroz ${marca}`, produto_id: "a", variante: null, preco_normal, preco_imediato: null, retorno_cartao: 0, embalagem: { peso_kg }, data: "2027-01-02" });
  const db = { lojas: [{ id: "pingo-doce", nome: "PD" }, { id: "auchan", nome: "A" }], produtos: [{ id: "a", nome: "Arroz", categoria: "m", metrica: "kg", variantes: [] }], ofertas: [o("pingo-doce", "Saludães", 1.22), o("pingo-doce", "Pingo Doce", 0.9), o("auchan", "Velha", 1.19), o("auchan", "Mini", 0.9, 0.5)], definicoes: {}, perfis: [], cupoes: [] };
  const item = { produto_id: "a", variante: null, quantidade: 1, unidade: "kg", so_marca: "Saludães" };
  const r = calcularOrcamento(db, [item], { hoje: "2027-01-02" });
  assert.deepEqual(r.recomendacao.lojas, ["pingo-doce"]);
  assert.deepEqual(r.comparacao.parecidos.map((x) => x.oferta_id), ["auchan-Velha"]); // o mais barato por kg, não na etiqueta
  assert.equal(r.comparacao.lojas.find((l) => l.loja === "pingo-doce").linhas[0].nome, "Arroz Saludães");
  const n = nasLojas(db, item, { hoje: "2027-01-02" }).opcoes;
  assert.deepEqual(n.map((x) => [x.loja, x.parecido ?? null]), [["auchan", "Arroz Velha"], ["pingo-doce", null]]);
});

test("nomes que cada loja escreve à sua maneira (lado a lado, 02/01/2027)", async () => {
  const { reconhecerNome } = await import("../motor/regras.js");
  for (const [n, id] of [["Pimentos Padrão Embalado", "pimentos-padron"], ["PIMENTO PADRÃO AUCHAN 250 G", "pimentos-padron"], ["Creme com Vinagre Balsâmico de Modena", "creme-balsamico"], ["CREME PONTI VINAGRE BALSÂMICO 250ML", "creme-balsamico"], ["REFRIGERANTE AUCHAN GASOSA 1.5L", "gasosa"], ["Gasosa Zero", "gasosa"],
    ["ÁGUA AUCHAN OXIGENADA 10 VOLUMES 500ML", "alcool-e-agua-oxigenada"], ["Água Oxigenada", "alcool-e-agua-oxigenada"], ["Lasanha Bolonhesa Refrigerada", "lasanha"], ["LULA AUCHAN RECHEADA COM CHOURIÇO DE CARNE 500G", "lulas-recheadas"]])
    assert.ok(reconhecerNome(n).some((x) => x.produto_id === id), n);
});

test("nos parecidos, uma cápsula é sempre da mesma máquina, e o papel de preferência com as mesmas folhas (02/01/2027)", async () => {
  const { parecidos } = await import("../motor/index.js");
  const a = (loja, id, nome, marca, preco_normal, unidades) => ({ loja, id, nome, marca, preco_normal, preco_imediato: null, embalagem: { unidades }, a_peso: false, url: "" });
  const r = (x, l) => parecidos(x, l, { lojas: ["auchan"] }).auchan?.artigo.id;
  const capsulas = a("pingo-doce", "1", "Cápsulas de Café Dolce Gusto Espresso Intenso", "Nescafé Dolce Gusto", 4, 16);
  const la = [a("auchan", "2", "CÁPSULAS CAFÉ AUCHAN COMPATÍVEIS NESPRESSO INTENSO 16UN", "AUCHAN", 2, 16), a("auchan", "3", "CÁPSULAS CAFÉ AUCHAN COMPATÍVEIS DOLCE GUSTO INTENSO 16UN", "AUCHAN", 3, 16), a("auchan", "4", "CÁPSULAS CAFÉ BELLISSIMO INTENSO 16UN", "BELLISSIMO", 1.5, 16)];
  assert.equal(r(capsulas, la), "3");
  assert.equal(r(capsulas, la.filter((x) => x.id !== "3")), undefined);
  const papel = { ...a("pingo-doce", "5", "Papel Higiénico Perfumado Talco 3 Folhas", "Renova", 4, 12), embalagem: { rolos: 12 } };
  const rolos = [{ ...a("auchan", "6", "PAPEL HIGIÉNICO PERFUMADO 2 FOLHAS 12 ROLOS", "X", 2, 12), embalagem: { rolos: 12 } }, { ...a("auchan", "7", "PAPEL HIGIÉNICO PERFUMADO 3 FOLHAS 12 ROLOS", "X", 3, 12), embalagem: { rolos: 12 } }];
  assert.equal(r(papel, rolos), "7");
});

test("cápsulas de café separadas por máquina; sem a máquina escrita, não se adivinha (pedido em 02/01/2027)", async () => {
  const { reconhecerNome, reconhecer: daPagina } = await import("../motor/regras.js");
  const { mesmaMaquina } = await import("../motor/maquinas.js");
  const de = (l) => l.map((x) => `${x.produto_id}|${x.variante ?? ""}`).join();
  for (const [nome, certo] of [["Cápsulas de Café Nespresso Descafeinado", "capsulas-nespresso|Descafeinado"], ["CÁPSULAS BUONDI CAFÉ NSP ORIGINAL 8 10UN", "capsulas-nespresso|Normal"], ["Cápsulas de Café Onyx Int 12 LOr", "capsulas-nespresso|Normal"],
    ["Cápsulas de Café Dolce Gusto Espresso Intenso", "capsulas-dolce-gusto|Normal"], ["CÁPSULAS CAFÉ DG AUCHAN INTENSO INT.9 16UN", "capsulas-dolce-gusto|Normal"], ["Cápsulas de Café Americano Int 6 Nescafé Dolce Gusto Neo", "capsulas-dolce-gusto-neo|Normal"], ["CÁPSULAS SISTEMA NEO DOLCE GUSTO GRANDE 12 CAPS", "capsulas-dolce-gusto-neo|Normal"],
    ["Cápsulas de Café deQafeinatus Int 7 Delta Q", "capsulas-delta-q|Descafeinado"], ["CÁPSULAS DE CAFÉ AUCHAN COMPATÍVEIS DQ PRESTÍSSIMO INT.9 10UN", "capsulas-delta-q|Normal"], ["CÁPSULAS TASSIMO L'OR CAFÉ LUNGO PROFUNDO 16UN", "capsulas-tassimo|Normal"],
    ["PASTILHAS DELTA CAFÉ PLATINUM 16UN", "pastilhas-de-cafe|Normal"], ["Cápsulas de Café Corposo", "cafe-em-capsulas|Normal"], ["Cápsulas de Café Intenso Int 12 Nicola", "cafe-em-capsulas|Normal"],
    ["Cápsulas de Café Dolce Gusto Galão", "outras-capsulas-dolce-gusto|"], ["Cápsulas de Cappuccino Nescafé Dolce Gusto Neo", "outras-capsulas-dolce-gusto-neo|"], ["Cápsulas de Galão", "capsulas-de-outras-bebidas|"], ["Detergente Máquina Loiça Cápsulas", "detergente-maquina-loica|Pastilhas"]])
    assert.equal(de(reconhecerNome(nome)).split(",").find((x) => x.split("|")[0] === certo.split("|")[0]) ?? de(reconhecerNome(nome)), certo, nome);
  // No Auchan, a máquina está muitas vezes só no corredor.
  assert.equal(de(daPagina("https://www.auchan.pt/pt/alimentacao/mercearia/cafe-cha-e-infusao/capsulas-compativeis-nespresso/capsulas-cafe-lavazza-intenso-10un/123.html")), "capsulas-nespresso|Normal");
  const c = (nome, marca, url = "") => ({ nome, marca, url });
  assert.ok(mesmaMaquina(c("Cápsulas de Café Nespresso Intenso", "Nicola"), c("CÁPSULAS CAFÉ NICOLA NSP INTENSO", "NICOLA")));
  assert.ok(!mesmaMaquina(c("Cápsulas de Café Nespresso Intenso", "Nicola"), c("CÁPSULAS CAFÉ NICOLA DG INTENSO", "NICOLA")));
  assert.ok(!mesmaMaquina(c("Cápsulas de Café Ristretto", "Pingo Doce"), c("Cápsulas Café Ristretto Continente", "Continente")));
  assert.ok(mesmaMaquina(c("Chocolates M&M's Choco", "M&M's"), c("PASTILHAS DE CHOCOLATE M&M'S CHOCOLATE 330 G", "M&M'S")));
  assert.ok(mesmaMaquina(c("Arroz Agulha", "X"), c("ARROZ AGULHA", "Y")) && mesmaMaquina(c("Cápsulas Detergente Roupa", "Skip"), c("CÁPSULAS ROUPA", "SKIP")));
});
