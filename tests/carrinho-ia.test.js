import test from "node:test";
import assert from "node:assert/strict";
import { LER_CARRINHO, encherCarrinho, lerPedido, escreverCarrinho, lerCarrinho } from "../motor/index.js";

const item = (nome, quantos, x = {}) => ({ produto_id: nome, variante: null, nome, marca: "Continente", tamanho: "", embalagem: {}, quantos, a_peso: false, ...x });
const pedidos = [item("Batata Vermelha", 1, { a_peso: true, embalagem: { peso_kg: 1 } }), item("Mel Montanha Continente Seleção", 1, { marca: "Continente Seleção", tamanho: "300 g", embalagem: { peso_kg: 0.3 } }),
  item("Arroz Agulha Continente", 2, { tamanho: "1 kg", embalagem: { peso_kg: 1 } }), item("Açúcar Branco Continente", 1, { embalagem: { peso_kg: 5 } })];

test("carrinho do Continente: o pedido diz exatamente o que se quer e nunca finaliza", () => {
  const t = escreverCarrinho(pedidos);
  assert.match(t, /1\. Batata Vermelha Continente, a peso, cerca de 1 kg\n2\. Mel Montanha Continente Seleção, 300 g, 1 embalagem\n3\. Arroz Agulha Continente, 1 kg, 2 embalagens/);
  for (const x of [t, LER_CARRINHO]) { assert.match(x, /Não finalizes a encomenda/); assert.deepEqual(lerCarrinho(x).artigos, []); }
  assert.match(LER_CARRINHO, /Não acrescentes, não tires e não mudes nada/);
});
test("carrinho do Continente: lê a resposta, com o que falta e as quantidades diferentes", () => {
  const r = lerCarrinho(`1 | Açúcar Branco Continente | Continente | emb. 1 kg | 0,89 € | - | 0,89 €/kg | 1 embalagem
2 | Maçã Pink Lady Continente | Continente | a peso | 2,99 €/kg | - | 2,99 €/kg | aprox. 0,42 kg
7 | Arroz Agulha Continente | Continente | emb. 1 kg | 1,15 € | - | 1,15 €/kg | 2 embalagens
8 | Batata Vermelha Continente | Continente | a peso | 1,69 €/kg | - | 1,69 €/kg | aprox. 0,51 kg
9 | Mel Montanha Continente Seleção | Continente Seleção | emb. 300 gr | 3,29 € | - | 10,97 €/kg | 1 embalagem`, pedidos);
  assert.deepEqual(r.fora, []);
  assert.deepEqual(r.artigos.map((a) => [a.preco, a.por_kg, a.quem?.produto_id ?? null]), [[0.89, false, null], [2.99, true, null], [1.15, false, "Arroz Agulha Continente"], [1.69, true, "Batata Vermelha"], [3.29, false, "Mel Montanha Continente Seleção"]]);
  assert.deepEqual(r.faltam.map((x) => x.nome), ["Açúcar Branco Continente"], "1 kg não é o de 5 kg");
  assert.deepEqual(r.diferentes.map((x) => [x.item.nome, x.no_carrinho]), [["Batata Vermelha", 0.51]]);
});
test("carrinho do Continente: a lista toda, pela quantidade com que se quer ficar", () => {
  const t = encherCarrinho([{ nome: "Leite Meio-Gordo", quer: "6 L", marca: "marca Continente", metrica: "L" }, { nome: "Batatas", quer: "2 kg", marca: "", metrica: "kg" }]);
  assert.match(t, /1\. Leite Meio-Gordo: 6 L no total, só marca Continente \(mais barato por litro\)\n2\. Batatas: 2 kg no total \(mais barato por kg\)/);
  for (const x of [t, escreverCarrinho(pedidos)]) assert.match(x, /quantidade com que quero ficar no fim[^]*em vez de o pôres outra vez[^]*Não finalizes a encomenda/, "enviado duas vezes, não pode pôr a dobrar");
  assert.match(t, /Se só encontrares 1 produto certo, põe esse/);
});
test("resposta do carrinho colada no Atualizar Continente: os números não são os do pedido", () => {
  const [a] = lerPedido("1 | Açúcar Branco Continente | Continente | emb. 1 kg | 0,89 € | - | 0,89 €/kg | 1 embalagem", [{ produto_id: "batatas", variante: null }]).artigos;
  assert.equal(a.quem, null);
});
