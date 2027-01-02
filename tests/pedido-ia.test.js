import test from "node:test";
import assert from "node:assert/strict";
import { nomeIgual, outrosNomes, PEDIDO_IMAGENS, imagemPara, lerImagens, PEDIDO_INCOMPLETO, POR_PEDIDO, daMarcaDaLoja, daMarcaDoProduto, escreverPedido, lerPedido } from "../motor/index.js";
import { lerConteudo, ofertasDe } from "../motor/ofertas-lidas.js";

test("pedido ao ChatGPT: numerado, com a marca e o artigo que já se conhece", () => {
  const t = escreverPedido([{ item: { variante: "Meio-Gordo" }, produto: { nome: "Leite", metrica: "L" }, oferta: null },
    { item: { variante: null, so_marca: "propria" }, produto: { nome: "Arroz agulha", metrica: "kg" }, oferta: { nome: "Arroz Agulha Continente" } }]);
  assert.match(t, /1\. Leite Meio-Gordo, o mais barato por litro/);
  assert.match(t, /2\. Arroz agulha, só marca Continente, o mais barato por kg; vê também "Arroz Agulha Continente"/);
  assert.match(t, /não mexas no carrinho/);
  assert.match(t, /abre os detalhes/, "sem isto os preços não vêm");
  assert.match(t, /Não preciso de endereços/, "com isto recusou responder");
  assert.doesNotMatch(t, /grupos/);
  const muitos = escreverPedido(Array.from({ length: 12 }, () => ({ item: { variante: null }, produto: { nome: "Mel", metrica: "kg" }, oferta: null })));
  assert.match(muitos, /destes 12 produtos[^]*grupos de 4 números[^]*pesquisado os 12/);
  assert.ok(POR_PEDIDO >= 30, "a lista vai toda de uma vez");
  assert.deepEqual(lerPedido(PEDIDO_INCOMPLETO).artigos, [], "a própria mensagem não se lê como resposta");
  assert.deepEqual(lerPedido(t).artigos, []);
});
test("resposta do ChatGPT: a verdadeira de 31/12/2026, sem números nem endereços", () => {
  const { artigos, fora } = lerPedido(`Leite Meio Gordo Açores com Tampa Rosca Continente | Continente | 1 L | 0,87 € | — | 0,87 €/L | Link
Leite UHT Meio Gordo | Mimosa | 1 L | 1,00 € | 0,90 € | 0,90 €/L | Link
Arroz agulha 1 kg
Massa Esparguete | Milaneza | 500 g | 1,27 € | 0,89 € | 1,78 €/kg | Link`);
  assert.deepEqual(artigos.map((a) => [a.preco, a.preco_normal, a.por_medida.valor, a.endereco]), [[0.87, null, 0.87, null], [0.9, null, 0.9, null], [0.89, null, 1.78, null]]);
  assert.deepEqual(fora, []);
});
test("resposta do ChatGPT: números, tabela, ao peso, endereço e contas que não batem", () => {
  const quem = [{ produto_id: "arroz", variante: null }, { produto_id: "banana", variante: null }];
  const { artigos, fora } = lerPedido(`\`\`\`
| 1 | Arroz Agulha | Continente | 1 kg | 1,15 € | - | 1,15 €/kg | https://www.continente.pt/produto/arroz-agulha-continente-1234567.html |
|---|---|---|---|---|---|---|---|
2 | Banana | - | kg | 1,29 € | 0,99 € | 0,99 €/kg | https://mau.example/produto/x.html
1 | Arroz Errado | X | 1 kg | 2,00 € | - | 1,00 €/kg | -
9 | Papel | Renova | 12 rolos | 4,80 € | - | 0,40 €/rolo | -
1 | Sem preço | X | 1 kg | - | - | - | -
\`\`\``, quem);
  assert.deepEqual(fora, ["Arroz Errado"]);
  assert.deepEqual(artigos.map((a) => [a.id, a.quem?.produto_id ?? null, a.por_kg]), [["1234567", "arroz", false], ["ia-banana-kg", "banana", true], ["ia-papel-renova-12-rolos", null, false]]);
  assert.equal(artigos[1].endereco, null, "só endereços do Continente");
  const produtos = new Map([["arroz", { id: "arroz", metrica: "kg", variantes: [] }], ["banana", { id: "banana", metrica: "kg", variantes: [] }]]);
  const [a] = ofertasDe(artigos[0], [artigos[0].quem], produtos, "2026-12-31");
  assert.deepEqual([a.id, a.preco_normal, a.preco_imediato, a.embalagem.peso_kg], ["auto-continente-1234567-arroz", 1.15, null, 1]);
  const [b] = ofertasDe(artigos[1], [artigos[1].quem], produtos, "2026-12-31");
  assert.deepEqual([b.a_peso, b.preco_normal], [true, 0.99]);
});
test("resposta do ChatGPT: sem endereço e com dados em falta", () => {
  const { artigos, fora } = lerPedido(`1 | Leite UHT Magro | Mimosa | 1 L | 1,00 € | 0,90 € | -
2 | Arroz Agulha | Continente | 1 kg | 1,15 € | - | 1,15 €/kg`, [{ produto_id: "leite", variante: "Magro" }, { produto_id: "arroz", variante: null }]);
  assert.deepEqual(artigos.map((a) => [a.quem.produto_id, a.preco, a.endereco]), [["leite", 0.9, null], ["arroz", 1.15, null]]);
  assert.deepEqual(fora, []);
});
test("resposta do ChatGPT: a segunda verdadeira, com artigos vendidos a peso", () => {
  const { artigos, fora } = lerPedido(`1 | Batata Vermelha Continente | Continente | Quant. mínima 510 g (3 un) | 1,69 € | - | 1,69 €/kg
1 | Batata Doce Continente | Continente | Quant. mínima 440 g (1 un) | 2,59 € | 1,99 € | 1,99 €/kg
2 | Bloco Sanitário Pinho Continente | Continente | emb. 3 un | 1,29 € | - | 0,43 €/un
3 | Bolachas Wafer Baunilha Diet Nature Gullón | Gullón | emb. 180 g (3 un) | 2,44 € | - | 13,56 €/kg
4 | Champô Anticaspa MYLABEL | MYLABEL | emb. 400 ml | 1,69 € | - | 4,23 €/l
5 | Tiras de Entrecosto de Porco | Campofrio | emb. 890 g (aprox.) | 10,99 € | - | 10,99 €/kg
9 | Nata Light | Mimosa | emb. 200 ml | - | 0,91 € | 4,55 €/l
11 | Ovos Classe L | Superovo | emb. 12 un | 3,09 € | - | 0,258 €/un
1 | Peça com mínimo | X | Quant. mínima 500 g | 2,00 € | - | 4,00 €/kg
1 | Batata Branca Média | Vitacress | - | - | - | -`);
  assert.deepEqual(fora, []);
  assert.deepEqual(artigos.map((a) => [a.preco, a.por_kg]), [[1.69, true], [1.99, true], [1.29, false], [2.44, false], [1.69, false], [10.99, true], [0.91, false], [3.09, false], [2, false]]);
});
test("marca de outra loja: pede-se o da marca Continente, e a resposta verdadeira de 02/01/2027 fica no produto", () => {
  const p = (id, nome, m = {}) => ({ id, nome, metrica: "kg", variantes: [], categoria: "mercearia", ...m });
  const o = (produto_id, nome, embalagem) => ({ id: `auto-pingo-doce-1-${produto_id}`, loja: "pingo-doce", produto_id, nome, marca: "Pingo Doce", embalagem });
  const feijao = p("f", "Feijão Encarnado em Lata Pingo Doce");
  const polpa = p("t", "Polpa de Tomate com Cebola e Alho Pingo Doce", { metrica: "L" });
  const ofertas = [o("f", "Feijão Encarnado em Lata", { peso_kg: 0.26 }), o("t", "Polpa de Tomate com Cebola e Alho", { volume_l: 0.5 })];
  assert.equal(daMarcaDaLoja(feijao, ofertas, "continente").nome, "Feijão Encarnado em Lata");
  assert.equal(daMarcaDaLoja(feijao, [], "continente").nome, "Feijão Encarnado em Lata", "sem os artigos ainda prontos");
  assert.equal(daMarcaDaLoja(p("a", "Azeite As Nossas Planícies", { so_juntos: true, artigos_juntos: ["pingo-doce|1"] }), [o("a", "Azeite Virgem Extra As Nossas Planícies", {})], "continente").nome, "Azeite Virgem Extra");
  assert.equal(daMarcaDaLoja(p("c", "Conchas Milaneza"), [{ ...o("c", "Massa Conchas", {}), marca: "Milaneza" }], "continente"), null);
  const t = escreverPedido([{ item: { variante: null }, produto: feijao, oferta: null, certo: { nome: "Feijão Encarnado em Lata", tamanho: "260 g", marca: "Continente" } }]);
  assert.match(t, /1\. Feijão Encarnado em Lata, 260 g, marca Continente/);
  assert.doesNotMatch(t, /Pingo Doce/);
  const quem = [{ produto_id: "f", variante: null }, { produto_id: "x", variante: null }, { produto_id: "t", variante: null }];
  const { artigos, fora } = lerPedido(`1 | Feijão Encarnado Cozido Continente | Continente | 420 g (260 g escorrido) | 0,84 € | - | 3,23 €/kg
3 | Polpa de Tomate com Cebola e Alho Continente | Continente | 500 g | 1,39 € | - | 2,78 €/kg`, quem);
  assert.deepEqual(fora, []);
  const r = artigos.flatMap((a) => ofertasDe(a, [a.quem], new Map([feijao, polpa].map((x) => [x.id, x])), "2027-01-02"));
  assert.deepEqual(r.map((x) => [x.produto_id, x.preco_normal]), [["f", 0.84], ["t", 1.39]]);
  assert.ok(Math.abs((r[0].embalagem.peso_escorrido_kg ?? r[0].embalagem.peso_kg) - 0.26) < 0.001);
  assert.equal(r[1].embalagem.volume_l, 0.5);
});
test("resposta verdadeira de 24 artigos em que o ChatGPT desistiu a meio", () => {
  const { artigos, fora } = lerPedido(`10 | Refrigerante com Gás Cola Zero | Coca-Cola | 50 cl | - | 1,19 € | 2,38 €/l
12 | Feijão Encarnado Cozido | Continente | 420 g (260 g escorrido) | - | 0,84 € | 3,23 €/kg
14 | Box Fraldas Premium 6-11kg T3 | Rascals | 68 un. | - | 15,99 € | 0,24 €/un.
17 | - | - | - | - | - | -`, []);
  assert.deepEqual(fora, []);
  assert.deepEqual(artigos.map((a) => lerConteudo(a).embalagem), [{ volume_l: 0.5 }, { peso_kg: 0.42, peso_escorrido_kg: 0.26 }, { unidades: 68 }]);
});
test("resposta numerada: 'não há', nomes certos e massa diferente", async () => {
  const quem = Array.from({ length: 13 }, (_, i) => ({ produto_id: `p${i + 1}`, variante: null }));
  const { artigos, fora, nao_ha } = lerPedido(`1 | Café Solúvel Delta | Delta | 100 g | - | 3,59 € | 35,90 €/kg
2 | não há
3 | Refrigerante com Gás Cola Zero | Coca-Cola | 4 x 1 L | - | 5,40 € | 1,35 €/l
4 | Massa Macarronete Penne Grande Riscado | Milaneza | 500 g | - | 1,03 € | 2,06 €/kg
8 | Massa Laços Farfalle | Milaneza | 500 g | - | 1,09 € | 2,18 €/kg
10 | Queijo Fundido para Barrar ERU Queru | ERU Queru | 200 g | - | 2,39 € | 11,95 €/kg`, quem);
  assert.equal(artigos.length, 5);
  assert.deepEqual(fora, []);
  assert.deepEqual(nao_ha, [quem[1]]);
  const { diferencas } = await import("../motor/mesmo-artigo.js");
  const m = (nome) => ({ nome, marca: "Milaneza", preco_normal: 1.09, embalagem: { peso_kg: 0.5 } });
  assert.equal(diferencas(m("Massa Macarronete Riscado"), m("Massa Macarronete Penne Grande Riscado")).a_mais, 2);
  assert.equal(diferencas(m("MASSA MILANEZA LAÇOS FARFALLE 500G"), m("Massa Laços Farfalle")).a_mais, 0);
  const p = { id: "x", nome: "Macarronete milaneza riscado ge", metrica: "kg", variantes: [] };
  const o = (loja, nome) => ({ id: loja, loja, produto_id: "x", variante: null, nome, marca: "Milaneza", preco_normal: 1, embalagem: { peso_kg: 0.5 } });
  const c = daMarcaDoProduto(p, [o("auchan", "MACARRONETE MILANEZA RISCADO GE 500G"), o("pingo-doce", "Massa Macarronete Riscado")], "continente", { produto_id: "x", variante: null, quantidade: 0.5, unidade: "kg" });
  assert.deepEqual([c.nome, c.marca], ["Massa Macarronete Riscado", "Milaneza"]);
});
test("imagens do Continente: resposta verdadeira, pelo nome e pelo número", () => {
  const u = (x) => `https://bdvs-prd.my.commercecloud.salesforce.com/dw/image/v2/BDVS_PRD/on/demandware.static/-/Sites-col-master-catalog/default/dw1/images/col/${x}?sw=2000&sh=2000`;
  const t = `1 | Café Solúvel Delta | ${u("219/2192981-frente.jpg")}
2 | não há | -
4 | Massa Macarronete Penne Grande | ${u("266/2665109-frente.jpg")}
5 | Coisa | https://mau.pt/dw/image/images/col/1.jpg`;
  const i = lerImagens(t);
  assert.deepEqual(i.map((x) => x.n), [1, 4]);
  assert.match(i[0].imagem, /^https:\/\/www\.continente\.pt\/dw\/.*2192981-frente\.jpg\?sw=280&sh=280$/);
  assert.equal(imagemPara(i, "Massa Macarronete Penne Grande Riscado"), i[1].imagem, "nome cortado");
  assert.equal(imagemPara(i, "Massa Letras"), null);
  const precos = `1 | Café Solúvel Delta | Delta | 100 g | - | 3,59 € | 35,90 €/kg\n4 | Massa Macarronete Penne Grande Riscado | Milaneza | 500 g | - | 1,03 € | 2,06 €/kg`;
  assert.deepEqual(lerPedido(`${precos}\n${t}`).artigos.map((a) => a.imagem), i.map((x) => x.imagem));
  assert.deepEqual(lerPedido(t).artigos, []);
  assert.deepEqual(lerImagens(PEDIDO_IMAGENS), []);
});
test("imagens com a marca no nome: liga pelo nome, sem trocar artigos da mesma marca", () => {
  const i = ["Massa Conchas Milaneza", "Massa Laços Farfalle Milaneza", "Cápsulas de Café Cappuccino Nescafé Dolce Gusto"].map((nome, k) => ({ n: k + 1, nome, imagem: `i${k}` }));
  assert.equal(imagemPara(i, "Massa Conchas", null, "Milaneza"), "i0");
  assert.equal(imagemPara(i, "Massa Laços Farfalle", null, "Milaneza"), "i1");
  assert.equal(imagemPara(i, "Cápsulas de Café Cappuccino Dolce Gusto", null, "Nescafé Dolce Gusto"), "i2");
  assert.equal(imagemPara(i, "Massa Esparguete", null, "Milaneza"), null);
  assert.equal(imagemPara(i, "Massa Conchas", null, "Continente"), null, "de outra marca não serve");
});
test("outros nomes do mesmo artigo nas lojas, sem repetir o mesmo por outra ordem", () => {
  const o = (loja, nome) => ({ produto_id: "u", loja, nome });
  const l = [o("auchan", "CEBOLA AUCHAN PICADA 400G"), o("pingo-doce", "Cebola aos Cubos Congelada"), o("auchan", "PICADA CEBOLA AUCHAN 1KG"), o("continente", "Cebola Cortada")];
  assert.deepEqual(outrosNomes({ id: "u" }, l, "Cebola aos Cubos Congelada", "continente"), ["cebola picada"]);
  assert.ok(nomeIgual("CEBOLA AUCHAN PICADA 400G", "Cebola Picada Continente") && !nomeIgual("CEBOLA AUCHAN PICADA 400G", "Cebola Roxa Picada Continente"));
  const t = escreverPedido([{ item: {}, produto: { nome: "Cebola", metrica: "kg" }, certo: { nome: "Cebola aos Cubos Congelada", nomes: ["cebola picada"], tamanho: "400 g", parecido: true, marca: "Continente" } }]);
  assert.match(t, /1\. Cebola aos Cubos Congelada \(também pode chamar-se cebola picada\), 400 g ou, se não houver, o tamanho mais parecido, marca Continente/);
});
