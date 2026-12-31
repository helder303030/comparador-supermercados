import test from "node:test";
import assert from "node:assert/strict";
import { PEDIDO_INCOMPLETO, POR_PEDIDO, escreverPedido, lerPedido } from "../motor/index.js";
import { ofertasDe } from "../motor/ofertas-lidas.js";

test("pedido ao ChatGPT: numerado, com a marca e o artigo que já se conhece", () => {
  const t = escreverPedido([{ item: { variante: "Meio-Gordo" }, produto: { nome: "Leite", metrica: "L" }, oferta: null },
    { item: { variante: null, so_marca: "propria" }, produto: { nome: "Arroz agulha", metrica: "kg" }, oferta: { nome: "Arroz Agulha Continente" } }]);
  assert.match(t, /1\. Leite Meio-Gordo \(mais baratos por litro\)/);
  assert.match(t, /2\. Arroz agulha, só marca Continente .*inclui também "Arroz Agulha Continente"/);
  assert.match(t, /não mexas no carrinho/);
  assert.match(t, /abre os detalhes/, "sem isto os preços não vêm");
  assert.match(t, /Não preciso de endereços/, "com isto recusou responder");
  assert.doesNotMatch(t, /grupos/);
  const muitos = escreverPedido(Array.from({ length: 12 }, () => ({ item: { variante: null }, produto: { nome: "Mel", metrica: "kg" }, oferta: null })));
  assert.match(muitos, /destes 12 produtos[^]*grupos de 4 números[^]*com os 12 juntos/);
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
