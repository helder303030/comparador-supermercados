// Regras contra artimanhas: promoções falsas, embalagens que encolhem, formatos "poupança", peso escorrido e patamares.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { anotar, avisosDaHistoria, comHistoria, factos } from "../motor/historia.js";
import { conteudo, embalagensNecessarias } from "../motor/ofertas.js";
import { completarEscorrido, criarOfertas, lerConteudo } from "../motor/ofertas-lidas.js";
import { calcularLoja, escolherVencedor } from "../motor/index.js";
import { diferencas, fatias, aplicarOps, paraEstado } from "../app/sincronizacao.js";

const a = (preco_normal, preco_imediato = null, peso_kg = 1) => [{ loja: "auchan", id: "7", nome: "Arroz", preco_normal, preco_imediato, embalagem: { peso_kg }, a_peso: false }];
const ler = (...dias) => dias.reduce((h, [dia, ...x]) => anotar(h, a(...x), dia), {})["auchan|7"];
const oferta = (x) => ({ id: "auto-auchan-7-arroz", loja: "auchan", produto_id: "arroz", variante: null, marca: "", nome: "Arroz", data: "2026-12-30", preco_normal: 2, preco_imediato: null, retorno_cartao: 0, embalagem: { peso_kg: 1 }, a_peso: false, promocao_quantidade: null, ...x });

test("memória dos preços: só aponta mudanças e esquece o que já não existe", () => {
  assert.deepEqual(ler(["2026-12-01", 2], ["2026-12-02", 2], ["2026-12-03", 2.2]), ["2026-12-03", ["2026-12-01", 2, 0, "peso_kg", 1], ["2026-12-03", 2.2, 0, "peso_kg", 1]]);
  assert.deepEqual(anotar({ "auchan|9": ["2026-01-01", ["2026-01-01", 1, 0, "", 0]] }, [], "2026-12-30"), {});
  assert.equal(ler(["2026-12-01", 2], ["2026-12-02", 3], ["2026-12-02", 2]).length, 2); // no mesmo dia vale a última leitura
});
test("promoção falsa, desconto inflacionado e promoção a sério", () => {
  const falsa = factos(ler(["2026-12-01", 2], ["2026-12-20", 3, 2]), "2026-12-30");
  assert.deepEqual(falsa.promo, { preco: 2, dia: "2026-12-19" });
  assert.match(avisosDaHistoria(oferta({ preco_normal: 3, preco_imediato: 2, historia: falsa }))[0].mensagem, /não baixa o preço.*2,00 € a 19\/12/);
  const inflacionada = factos(ler(["2026-12-01", 2.5], ["2026-12-20", 3, 2]), "2026-12-30");
  assert.match(avisosDaHistoria(oferta({ preco_normal: 3, preco_imediato: 2, historia: inflacionada }))[0].mensagem, /menor do que parece.*2,50 €.*e não 3,00 €/);
  assert.equal(factos(ler(["2026-12-01", 3], ["2026-12-20", 3, 2]), "2026-12-30"), null);
  // Se já não está em promoção, nada a dizer.
  assert.equal(factos(ler(["2026-12-01", 2], ["2026-12-20", 3, 2], ["2026-12-25", 3]), "2026-12-30"), null);
});
test("a embalagem encolheu e ficou mais cara", () => {
  const e = factos(ler(["2026-11-01", 2, null, 1], ["2026-12-20", 2, null, 0.9]), "2026-12-30");
  assert.deepEqual(e.encolheu, { medida: "peso_kg", de: 1, para: 0.9, dia: "2026-12-20" });
  assert.match(avisosDaHistoria(oferta({ historia: e }))[0].mensagem, /trazia 1 kg e desde 20\/12 traz 900 g/);
  assert.equal(factos(ler(["2026-11-01", 2, null, 1], ["2026-12-20", 1.7, null, 0.9]), "2026-12-30"), null); // baixou com o tamanho
  const [o] = comHistoria([oferta({})], { "auchan|7": ler(["2026-11-01", 2, null, 1], ["2026-12-20", 2, null, 0.9]) }, "2026-12-30");
  assert.ok(o.historia.encolheu);
});

const arroz = { id: "arroz", nome: "Arroz", categoria: "m", metrica: "kg", variantes: [], variante_padrao: null };
const item = { produto_id: "arroz", variante: null, quantidade: 1, unidade: "kg" };
test("formato poupança enganoso: a embalagem maior do mesmo artigo é mais cara por kg", () => {
  const p = oferta({ id: "p", marca: "Cigala", nome: "Arroz Cigala 1 kg", preco_normal: 1.5 });
  const g = oferta({ id: "g", marca: "Cigala", nome: "Arroz Cigala Pack Familiar 5 kg", preco_normal: 9, embalagem: { peso_kg: 5 } });
  assert.match(escolherVencedor(item, arroz, [p, g]).avisos.find((x) => x.tipo === "poupanca_enganosa").mensagem, /5 kg\) não compensa: fica a 1,80 €\/kg/);
  const outra = { ...g, marca: "Bom Sucesso", nome: "Arroz Bom Sucesso 5 kg" };
  assert.ok(!escolherVencedor(item, arroz, [p, outra]).avisos.some((x) => x.tipo === "poupanca_enganosa"));
  assert.ok(!escolherVencedor(item, arroz, [p, { ...g, preco_normal: 6 }]).avisos.some((x) => x.tipo === "poupanca_enganosa"));
});

test("falta pouco para o patamar: diz quanto e sugere o que se costuma comprar", () => {
  const caro = { ...arroz, id: "carne", nome: "Carne" };
  const papel = { ...arroz, id: "papel", nome: "Papel", enchimento_patamar: true };
  const patamar = { id: "p", ativo: true, limiar: 30, retorno_loja: 0, retorno_combustivel: 3, repetir_a_cada_patamar: true, max_por_cartao: null };
  const db = (preco, max = null) => ({ produtos: [arroz, caro, papel], lojas: [{ id: "auchan", nome: "Auchan" }], cupoes: [], cartoes: [], movimentos: [],
    ofertas: [oferta({ id: "c", produto_id: "carne", nome: "Carne", preco_normal: preco }), oferta({ id: "x", produto_id: "papel", nome: "Papel", preco_normal: 4 })],
    perfis: [{ id: "a", loja: "auchan", num_cartoes: 1, camada_a: [], camada_c: { patamares: [{ ...patamar, max_por_cartao: max }], percentagens: [] } }], definicoes: { perfis_ativos: { auchan: "a" }, lojas: {} } });
  const ver = (d) => calcularLoja(d, "auchan", [{ ...item, produto_id: "carne" }], { hoje: "2026-12-30" }).avisos.find((x) => x.tipo === "falta_patamar");
  assert.match(ver(db(27)).mensagem, /^Faltam 3,00 € para ganhares mais 3,00 € em combustível\. Se te fizer falta: Papel \(4,00 €\)/);
  assert.equal(ver(db(20)), undefined);      // ainda falta muito
  assert.equal(ver(db(57, 3)), undefined);   // já chegou ao máximo do cartão
  assert.ok(ver(db(57)));
});

test("vendido ao kg com preço por peça, e vírgulas fora do sítio", () => {
  const maca = lerConteudo({ nome: "MAÇÃ PINK LADY KG", preco: 2.99, por_medida: { valor: 0.75, por: "un" } });
  assert.deepEqual([maca.embalagem, maca.a_peso], [{ peso_kg: 1 }, true]);
  assert.ok(Math.abs(maca.peca - 0.25) < 0.01);
  assert.equal(lerConteudo({ nome: "DRAGEIAS M&M'S 82G", preco: 2.69, por_medida: { valor: 3.28, por: "kg" } }).embalagem.peso_kg, 0.082);
  assert.equal(lerConteudo({ nome: "PEPSI LATA 033L", preco: 0.85, por_medida: { valor: 2.58, por: "l" } }).embalagem.volume_l.toFixed(2), "0.33");
});
test("peso escorrido em falta: estimado se só se sabe o total, igual se já é o escorrido", () => {
  const p = { ...arroz, usa_peso_escorrido: true };
  const lata = (id, peso_kg, peso_escorrido_kg) => oferta({ id, embalagem: { peso_kg, ...(peso_escorrido_kg && { peso_escorrido_kg }) } });
  const r = completarEscorrido([lata("a", 0.39, 0.24), lata("b", 0.78, 0.48), lata("c", 0.4), lata("d", 0.24)], [p]);
  assert.ok(Math.abs(r[2].embalagem.peso_escorrido_kg - 0.246) < 0.002 && r[2].escorrido_estimado);
  assert.ok(r[3].embalagem.peso_escorrido_kg === 0.24 && !r[3].escorrido_estimado);
});

test("artigos parecidos no nome que não são o produto", () => {
  const { produtos } = JSON.parse(readFileSync(new URL("../data/db.json", import.meta.url)));
  const m = new Map(produtos.map((p) => [p.id, p]));
  const de = (corredor, nome) => criarOfertas({ loja: "auchan", id: "1", nome, preco: 2, medida: "500 g", url: `https://www.auchan.pt/pt/${corredor}/${nome}/1.html` }, m, "2026-12-30").map((o) => o.produto_id);
  assert.ok(!de("produtos-frescos/fruta", "banana-rodelas-auchan-200-g").includes("bananas"));
  assert.ok(!de("produtos-frescos/peixaria/bacalhau", "bacalhau-cabeca-kg").includes("bacalhau"));
  assert.ok(!de("produtos-frescos/peixaria", "cabeca-pescada-congelada-kg").includes("pescada"));
  assert.ok(!de("alimentacao/mercearia/conservas-de-legumes", "cogumelos-laminados-auchan-355-185-g").includes("cogumelos-laminados"));
  assert.ok(de("produtos-frescos/fruta", "banana-da-madeira-kg").includes("bananas"));
});

test("os dois mudam o mesmo artigo da lista ao mesmo tempo: ficam as duas coisas", () => {
  const base = { db: { versao: 1, categorias: [], lojas: [], definicoes: {}, produtos: [], perfis: [], cupoes: [], cartoes: [], movimentos: [], listas: [], codigos: [], faturas: [], ofertas: [], historico: [] },
    lista: [{ produto_id: "arroz", variante: null, quantidade: 1, unidade: "kg" }], riscados: {} };
  const com = (x) => ({ ...base, lista: [{ ...base.lista[0], ...x }] });
  const eu = diferencas(base, com({ quantidade: 3 }));
  const ela = diferencas(base, com({ lojas: ["auchan"] }));
  const remoto = fatias(base);
  aplicarOps(remoto, eu);
  aplicarOps(remoto, ela);
  assert.deepEqual(paraEstado(remoto, base).lista, [{ ...base.lista[0], quantidade: 3, lojas: ["auchan"] }]);
  // Um retira o artigo e o outro muda-lhe a loja: não fica meio artigo.
  remoto.lista.clear();
  remoto.lista.set("arroz", { lojas: ["auchan"] });
  assert.deepEqual(paraEstado(remoto, base).lista, []);
});
test("retirar um artigo riscado tira também o visto; trocar de lista não mexe", async () => {
  const { limparRiscados } = await import("../app/estado.js");
  const { chaveProduto } = await import("../motor/index.js");
  const k = `auchan|0|${chaveProduto("arroz", null)}`;
  const antes = { db: { definicoes: { lista_aberta: "1" } }, lista: [item], riscados: { [k]: true } };
  const sem = { ...antes, lista: [], riscados: { [k]: true } };
  limparRiscados(antes, sem);
  assert.deepEqual(sem.riscados, {});
  const outra = { db: { definicoes: { lista_aberta: "2" } }, lista: [], riscados: { [k]: true } };
  limparRiscados(antes, outra);
  assert.ok(outra.riscados[k]);
});
test("um preço que baixou mesmo conta como promoção, com o preço que a loja cobrava", () => {
  const de = (h, dia) => comHistoria([oferta({ preco_normal: 1.5 })], { "auchan|7": h }, dia)[0];
  const h = ler(["2026-12-01", 2], ["2026-12-20", 1.5]);
  assert.deepEqual([de(h, "2026-12-30").preco_normal, de(h, "2026-12-30").preco_imediato], [2, 1.5]);
  assert.equal(de(h, "2027-01-20").preco_imediato, null); // já é o preço normal
  assert.equal(de(ler(["2026-12-01", 1.4], ["2026-12-20", 1.5]), "2026-12-30").preco_imediato, null);
});

test("peso escorrido: conta também nos produtos criados pela pessoa, sem marcar nada", () => {
  const p = { id: "u1", nome: "Feijão Encarnado em Lata Pingo Doce", metrica: "kg", variantes: [] };
  const o = { embalagem: { peso_kg: 0.42, peso_escorrido_kg: 0.26 } };
  assert.equal(conteudo(o, "kg", p), 0.26);
  assert.equal(embalagensNecessarias({ quantidade: 0.26, unidade: "kg" }, o, p).n, 1);
  assert.equal(embalagensNecessarias({ quantidade: 0.42, unidade: "kg" }, o, p).n, 1, "pedir o peso da lata é pedir uma lata");
  assert.equal(embalagensNecessarias({ quantidade: 0.84, unidade: "kg" }, o, p).n, 2);
  assert.equal(embalagensNecessarias({ quantidade: 0.52, unidade: "kg" }, o, p).n, 2);
});
