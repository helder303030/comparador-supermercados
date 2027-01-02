import test from "node:test";
import assert from "node:assert/strict";
import { emMetrica, escolherVencedor, lerPack, maisBaratos, maisPelaQuantidade, nasLojas, packsDe, porqueGanha, unidadeValida } from "../motor/index.js";
import { nomeUnidade, textoPorque } from "../app/util.js";

const leite = { id: "leite", nome: "Leite", metrica: "L", variantes: [], usa_peso_escorrido: false };
const of = (id, preco, volume_l, unidades) => ({ id, loja: "auchan", produto_id: "leite", variante: null, marca: id, nome: id, data: "2026-12-31", preco_normal: preco, preco_imediato: null, retorno_cartao: 0, embalagem: { volume_l, ...(unidades && { unidades }) }, a_peso: false });
const item = (quantidade, unidade) => ({ produto_id: "leite", variante: null, quantidade, unidade });

test("packs: ler, nome e conversão", () => {
  assert.deepEqual(lerPack("pack:6:0.33:L"), { n: 6, cada: 0.33, metrica: "L", total: 1.98 });
  assert.equal(lerPack("emb"), null);
  assert.equal(nomeUnidade("pack:6:1:L"), "packs de 6 × 1 L");
  assert.equal(nomeUnidade("pack:4:0.125:kg", 1), "pack de 4 × 125 g");
  assert.equal(nomeUnidade("pack:12:1:un"), "packs de 12");
  assert.equal(emMetrica(item(2, "pack:6:1:L")), 12);
  assert.equal(unidadeValida("pack:6:1:L", "kg"), false);
});
test("packs: 2 packs de 6 são 12 litros, em packs iguais, noutros packs ou soltos", () => {
  const ganha = (ofertas, i = item(2, "pack:6:1:L")) => { const l = escolherVencedor(i, leite, ofertas); return [l.oferta.id, l.embalagens, l.valor]; };
  assert.deepEqual(ganha([of("seis", 6, 6, 6)]), ["seis", 2, 1200]);
  assert.deepEqual(ganha([of("seis", 6, 6, 6), of("solto", 0.9, 1)]), ["solto", 12, 1080]);
  assert.deepEqual(ganha([of("seis", 6, 6, 6), of("quatro", 3.5, 4, 4)]), ["quatro", 3, 1050]);
  // Pacotinhos de 20 cl não servem por pacotes de 1 L, mesmo mais baratos.
  assert.deepEqual(ganha([of("seis", 6, 6, 6), of("mini", 0.5, 1.2, 6)]), ["seis", 2, 1200]);
  assert.equal(escolherVencedor(item(1, "pack:6:0.33:L"), leite, [of("litro", 1, 1)]).avisos.at(-1).tipo, "so_outro_tamanho");
});
test("packs: só os que existem à venda, os mais comuns primeiro", () => {
  assert.deepEqual(packsDe([of("a", 1, 6, 6), of("b", 1, 6, 6), of("c", 1, 0.8, 4), of("d", 1, 1)], "L"), ["pack:6:1:L", "pack:4:0.2:L"]);
  assert.deepEqual(packsDe([{ embalagem: { peso_kg: 0.45, unidades: 15 } }], "kg"), []); // 15 douradinhos numa caixa
});
test("código do pack e da unidade: quantos artigos da loja são", async () => {
  const { vezesNoCodigo: v } = await import("../motor/index.js");
  const um = { volume_l: 1 }, seis = { unidades: 6, volume_l: 6 };
  assert.deepEqual([v(seis, um), v(seis, seis), v(um, um), v(um, seis)], [6, 1, 1, 0]);
  assert.equal(v({ volume_l: 2 }, um), 0, "uma garrafa de 2 L não são duas de 1 L");
  assert.equal(v({ unidades: 12 }, { unidades: 6 }), 0);
  assert.equal(v(null, um), null);
  assert.equal(v({ unidades: 12, volume_l: 3 }, { unidades: 6, volume_l: 1.5 }), 2);
});

test("packs: outro tamanho compara-se por litro ou por kg, como tudo o resto", () => {
  const cola = { id: "leite", metrica: "L" };
  const o = (id, preco, l, un) => of(id, preco, l, un);
  const pedido = item(1, "pack:2:1.75:L");
  const so = escolherVencedor(pedido, cola, [o("4x1", 5.4, 4, 4)]);
  assert.deepEqual([so.oferta.id, so.valor, so.avisos.at(-1).tipo], ["4x1", 540, "so_outro_tamanho"]);
  assert.match(so.avisos.at(-1).mensagem, /4 × 1 L.*2 × 1,75 L/);
  const caro = escolherVencedor(pedido, cola, [o("2x175", 3.39, 3.5, 2), o("4x1", 5.4, 4, 4)]);
  assert.equal(caro.oferta.id, "2x175");
  assert.ok(!caro.avisos.some((a) => /tamanho/.test(a.tipo)));
  const barato = escolherVencedor(pedido, cola, [o("2x175", 3.39, 3.5, 2), o("4x1", 3.2, 4, 4)]);
  const nota = barato.avisos.find((a) => a.tipo === "outro_tamanho");
  assert.equal(barato.oferta.id, "2x175", "o pedido não se troca sozinho: sugere-se");
  assert.deepEqual(nota.pedido, { quantidade: 1, unidade: "pack:4:1:L" });
  assert.match(nota.mensagem, /0,800 €\/L em vez de 0,969/);
  assert.equal(escolherVencedor(pedido, cola, [o("lata", 4, 1.98, 6)]).embalagens, 2, "até chegar à quantidade pedida");
  assert.equal(escolherVencedor({ ...pedido, tamanho: "grande" }, cola, [o("lata", 4, 1.98, 6)]), null, "um tamanho escolhido de propósito mantém-se");
  const iogurte = { id: "leite", metrica: "kg" };
  const q = (id, preco, kg, unidades) => ({ ...of(id, preco), embalagem: { peso_kg: kg, unidades } });
  const balde = escolherVencedor(item(2, "pack:4:0.125:kg"), iogurte, [q("4x125", 2, 0.5, 4), q("balde", 2.5, 1, 1)]);
  assert.equal(balde.oferta.id, "4x125");
  assert.deepEqual(balde.avisos.find((a) => a.tipo === "outro_tamanho").pedido, { quantidade: 1, unidade: "kg" });
  assert.equal(escolherVencedor({ ...pedido, so_marca: "Pepsi" }, cola, [{ ...o("4x1", 5.4, 4, 4), marca: "Coca-Cola" }]), null, "a marca escolhida manda");
});
test("packs: na loja, avisa de outro tamanho mais barato pela medida noutra loja", () => {
  const db = { produtos: [{ id: "leite", nome: "Cola", metrica: "L" }], lojas: [{ id: "auchan" }, { id: "continente" }], ofertas: [of("2x175", 3.5, 3.5, 2), { ...of("4x1", 3.6, 4, 4), loja: "continente" }] };
  const [m] = maisBaratos(db, item(1, "pack:2:1.75:L"), db.ofertas[0]);
  assert.deepEqual([m.loja, m.oferta.id, m.preco], ["continente", "4x1", 0.9]);
});
test("diz porque ganha um artigo mais caro na etiqueta", () => {
  const op = (loja, total, traz) => ({ loja, total, traz, valor: total / traz });
  const j = porqueGanha({ metrica: "L", opcoes: [op("auchan", 3.39, 3.5), op("continente", 3.6, 4)] });
  assert.deepEqual([j.loja, j.mais, j.traz, j.outra.loja, j.outra.traz], ["continente", 0.21, 4, "auchan", 3.5]);
  assert.match(textoPorque(j, (l) => l), /Pagas mais 0,21.*trazes 4 L em vez de 3,5 L\. Cada litro sai a 0,90.*em vez de 0,969/);
  assert.equal(porqueGanha({ metrica: "L", opcoes: [op("auchan", 3.39, 3.5), op("continente", 5.4, 4)] }), null, "ganha o mais barato na etiqueta: não é preciso explicar");
  assert.equal(porqueGanha({ metrica: null, opcoes: [op("auchan", 1, 1), op("continente", 2, 3)] }), null);
  const l = escolherVencedor(item(1, "L"), leite, [of("um", 1, 1), of("maior", 1.1, 1.2)]);
  assert.equal(l.oferta.id, "maior");
  assert.match(l.avisos.find((a) => a.tipo === "porque").mensagem, /Pagas mais 0,10 €, mas trazes 1,2 L em vez de 1 L\. Cada litro sai a 0,917 € em vez de 1,000 €/);
});
test("porquê: vale para kg, peso escorrido, litro, dose, rolo e unidade", () => {
  for (const [metrica, campo, escorrido] of [["kg", "peso_kg"], ["kg", "peso_escorrido_kg", true], ["L", "volume_l"], ["dose", "doses"], ["rolo", "rolos"], ["un", "unidades"]]) {
    const p = { id: "leite", nome: "Ensaio", metrica, variantes: [], categoria: "Mercearia", usa_peso_escorrido: !!escorrido };
    const o = (id, loja, preco, n) => ({ ...of(id, preco), loja, embalagem: { [campo]: n, ...(escorrido && { peso_kg: 50 }) } });
    const db = { produtos: [p], lojas: [{ id: "auchan", nome: "Auchan" }, { id: "continente", nome: "Continente" }], perfis: [], cupoes: [], definicoes: {}, ofertas: [o("a", "auchan", 4, 20), o("c", "continente", 4.4, 24)] };
    const r = nasLojas(db, item(20, metrica), { hoje: "2027-01-02" });
    assert.deepEqual([r.melhor, r.porque?.mais, r.porque?.traz, r.porque?.outra.traz], ["continente", 0.4, 24, 20], campo);
    const v = escolherVencedor(item(20, metrica), p, db.ofertas);
    assert.ok(v.oferta.id === "c" && v.avisos.some((a) => a.tipo === "porque"), campo);
  }
});
test("porquê: ganha por causa de um cupão do produto, e o total com descontos já o conta", () => {
  const p = { id: "leite", nome: "Ensaio", metrica: "L", variantes: [], categoria: "Mercearia" };
  const db = { produtos: [p], lojas: [{ id: "auchan", nome: "Auchan" }, { id: "continente", nome: "Continente" }], perfis: [], definicoes: {}, ofertas: [of("a", 4, 1), { ...of("c", 5, 1), loja: "continente" }],
    cupoes: [{ id: "x", loja: "continente", ambito: "produto_especifico", alvo: { produto_id: "leite" }, tipo: "percentagem_cartao", valor: 40, acumula: true, ativo: true, validade_inicio: "2027-01-01", validade_fim: "2027-01-31" }] };
  const r = nasLojas(db, item(1, "L"), { hoje: "2027-01-02" });
  assert.equal(r.melhor, "continente");
  assert.deepEqual([r.porque.total, r.porque.fica, r.porque.outra.total], [5, 3, 4]);
  assert.match(textoPorque(r.porque, (l) => l), /custa 5,00.*com o desconto deste artigo.*fica a 3,00/);
});
test("ao quilo é igual, mas numa loja traz mais: diz porque a conta sobe", () => {
  const op = (loja, total, traz) => ({ loja, total, traz, valor: total / traz });
  const r = { metrica: "kg", opcoes: [op("pingo-doce", 0.99, 0.4), op("auchan", 0.99, 0.4), op("continente", 1.49, 0.6)] };
  assert.equal(porqueGanha(r), null);
  const [m, ...resto] = maisPelaQuantidade(r);
  assert.deepEqual([m.loja, m.mais, m.igual, resto.length], ["continente", 0.5, true, 0]);
  assert.equal(textoPorque(m, () => "Continente").replace(/\u00a0/g, " "), "No Continente pagas mais 0,50 € porque trazes mais: 600 g em vez de 400 g. Por quilo custa praticamente o mesmo (2,48 €).");
  assert.deepEqual(maisPelaQuantidade({ metrica: "L", opcoes: [op("auchan", 3.39, 3.5), op("continente", 5.4, 4)] }), [], "se cada litro é mais caro, não é só da quantidade");
});
