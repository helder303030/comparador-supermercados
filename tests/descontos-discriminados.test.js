// O preço sem descontos menos cada desconto, um por um, tem de dar o valor final ao cêntimo, com todas as formas de
// desconto ligadas e desligadas, sozinhas e juntas.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { aplicarForma } from "../app/pagamento.js";
import { calcularLoja, calcularOrcamento } from "../motor/index.js";

const semente = JSON.parse(readFileSync(new URL("../data/db.json", import.meta.url)));
const hoje = "2027-01-02";
const cartoes = [{ id: "cr", nome: "Crédito", cashback_pct: 3, limite_mensal: null }, { id: "deb", nome: "Débito", cashback_pct: 0, limite_mensal: null }];
const IDS = ["oleo", "arroz-agulha", "sal", "bananas"];
const lista = IDS.map((produto_id) => ({ produto_id, variante: null, quantidade: 1, unidade: "emb" }));
const base = (loja, valores) => {
  const db = structuredClone(semente);
  db.cartoes = structuredClone(cartoes);
  db.ofertas = valores.map((v, i) => ({ id: `${loja}-${i}`, loja, produto_id: IDS[i], variante: null, preco_normal: v, embalagem: { peso_kg: 1, volume_l: 1, unidades: 1 } }));
  return [db, db.perfis.find((p) => p.id === `base-${loja}`)];
};
const c = (x) => Math.round(x * 100);
const soma = (l) => l.reduce((t, x) => t + c(x.valor), 0);
const de = (r, ...tipos) => soma(r.descontos.filter((x) => tipos.includes(x.tipo)));
/** As contas do ecrã: artigos, descontos e valor final. */
function certo(r, nome) {
  assert.equal(c(r.sem_descontos) - soma(r.descontos), c(r.custo_liquido_total), `${nome}: a soma dá o final`);
  assert.equal(c(r.sem_descontos) - de(r, "cupao", "caixa"), c(r.valor_caixa), `${nome}: o que se paga`);
  assert.equal(de(r, "cashback"), c(r.cashback), `${nome}: cashback`);
  assert.equal(de(r, "artigos", "cupao_cartao", "loja"), c(r.retorno_loja), `${nome}: saldo na loja`);
  assert.equal(de(r, "combustivel"), c(r.retorno_combustivel), `${nome}: combustível`);
  assert.ok(r.descontos.every((x) => x.valor > 0), `${nome}: sem parcelas a zero`);
  assert.equal(new Set(r.descontos.map((x) => `${x.loja}|${x.tipo}|${x.id}`)).size, r.descontos.length, `${nome}: nada repetido`);
}
function tudo(r, nome) { certo(r, nome); r.taloes.forEach((t, i) => certo(t, `${nome}, talão ${i + 1}`)); }
const VALORES = [[100, 65.37, 31.49, 3.99], [200, 0.01, 7.77, 19.95], [29.99, 1.15, 0.89, 0.35]];
const juntas = (o) => Object.entries(o).reduce((l, [k, vs]) => l.flatMap((x) => vs.map((v) => ({ ...x, [k]: v }))), [{}]);

test("Pingo Doce: 15/15, Poupa Mais, cartão presente, cashback, vale e cupões, em todas as combinações", () => {
  const todas = juntas({ valores: VALORES, promo: [false, true], poupa: [false, true], acp: [false, true], credito: [false, true], taloes: [1, 2], vale: [false, true], cupao: [null, "percentagem_imediato", "percentagem_cartao", "valor_fixo_imediato", "valor_fixo_cartao"] });
  for (const x of todas) {
    const [db, p] = base("pingo-doce", x.valores);
    const metodo = x.credito ? "credito" : "debito";
    p.num_cartoes = x.taloes;
    p.camada_c.patamares.find((y) => y.id === "15-15").ativo = x.promo;
    p.camada_c.patamares.find((y) => y.id === "poupa-mais-3-30").ativo = x.poupa;
    p.forma = x.acp ? { metodo: "acp", compra_metodo: metodo, resto_metodo: metodo } : { metodo };
    if (x.vale) p.camada_a.push({ id: "vale", nome: "Vale", modo: "valor", valor: 12.34, ativo: true, reduz_elegivel: false });
    aplicarForma(p, cartoes);
    if (x.cupao) db.cupoes = [{ id: "cup", loja: "pingo-doce", ambito: "loja_inteira", tipo: x.cupao, valor: 7, minimo_compra: 0, acumula: false, ativo: true }];
    const r = calcularLoja(db, "pingo-doce", lista, { hoje });
    const nome = JSON.stringify(x);
    tudo(r, nome);
    assert.equal(c(r.sem_descontos), x.valores.reduce((t, v) => t + c(v), 0), `${nome}: sem descontos é a soma dos preços`);
    const tem = (id) => r.descontos.some((y) => y.id === id);
    assert.equal(tem("acp"), x.acp, nome);
    assert.equal(tem("cashback"), x.credito, nome);
    assert.equal(tem("vale"), x.vale, nome);
    if (!x.promo) assert.ok(!tem("15-15"), nome);
    if (!x.poupa) assert.ok(!tem("poupa-mais-3-30"), nome);
    if (!x.cupao) assert.ok(!tem("cup"), nome);
    if (!x.cupao && !x.promo && !x.poupa && !x.acp && !x.credito && !x.vale) assert.equal(r.descontos.length, 0, nome);
  }
  assert.equal(todas.length, 960);
});

test("Pingo Doce, contas feitas à mão: 200 € com 15/15 em 2 cartões, Poupa Mais, ACP e cashback", () => {
  const [db, p] = base("pingo-doce", [100, 60, 40]);
  p.camada_c.patamares.find((y) => y.id === "15-15").ativo = true;
  p.forma = { metodo: "acp", compra_metodo: "credito" };
  aplicarForma(p, cartoes);
  const r = calcularLoja(db, "pingo-doce", lista.slice(0, 3), { hoje });
  const v = (id, tipo) => r.descontos.find((x) => x.id === id && x.tipo === tipo)?.valor;
  assert.deepEqual([r.sem_descontos, v("acp", "caixa"), r.valor_caixa, v("15-15", "loja"), v("15-15", "combustivel"), v("poupa-mais-3-30", "combustivel"), v("cashback", "cashback"), r.custo_liquido_total],
    [200, 20, 180, 30, 30, 18, 5.4, 96.6]);
});

test("Continente: Carrega, cupões de toda a loja e de um produto, cashback e entrega, em todas as combinações", () => {
  const todas = juntas({ valores: VALORES, percentagem: [null, "carrega", "cupao-10", "cupao-15"], credito: [false, true], produto: [false, true], entrega: [0, 3.5], saldo: [0, 0.75] });
  for (const x of todas) {
    const [db, p] = base("continente", x.valores);
    p.forma = { metodo: x.credito ? "credito" : "debito" };
    for (const y of p.camada_c.percentagens) Object.assign(y, { ativo: y.id === x.percentagem }, y.id === "carrega" && { carregado_em: hoje });
    aplicarForma(p, cartoes);
    db.definicoes.lojas = { ...db.definicoes.lojas, continente: { ...db.definicoes.lojas?.continente, taxa_entrega: x.entrega } };
    db.ofertas[0].retorno_cartao = x.saldo;
    if (x.produto) db.cupoes = [{ id: "cup", loja: "continente", ambito: "produto_especifico", alvo: { produto_id: "sal" }, tipo: "percentagem_imediato", valor: 20, minimo_compra: 0, acumula: true, ativo: true }];
    const r = calcularLoja(db, "continente", lista, { hoje });
    const nome = JSON.stringify(x);
    tudo(r, nome);
    assert.equal(c(r.sem_descontos), x.valores.reduce((t, v) => t + c(v), 0) + c(x.entrega), nome);
    assert.equal(r.descontos.some((y) => y.tipo === "loja"), !!x.percentagem, nome);
    assert.equal(r.descontos.some((y) => y.tipo === "cashback"), x.credito, nome);
    assert.equal(r.descontos.some((y) => y.tipo === "cupao"), x.produto, nome);
    assert.equal(r.descontos.some((y) => y.tipo === "artigos"), x.saldo > 0, nome);
  }
});

test("Auchan: sem descontos, com cashback e com cada tipo de cupão", () => {
  for (const x of juntas({ valores: VALORES, credito: [false, true], ambito: ["loja_inteira", "produto_especifico", "categoria"], cupao: [null, "percentagem_imediato", "percentagem_cartao", "valor_fixo_imediato", "valor_fixo_cartao"] })) {
    const [db, p] = base("auchan", x.valores);
    p.forma = { metodo: x.credito ? "credito" : "debito" };
    aplicarForma(p, cartoes);
    const alvo = { produto_especifico: { produto_id: "oleo" }, categoria: "mercearia" }[x.ambito];
    if (x.cupao) db.cupoes = [{ id: "cup", loja: "auchan", ambito: x.ambito, alvo, tipo: x.cupao, valor: 5, minimo_compra: 0, acumula: false, ativo: true }];
    const r = calcularLoja(db, "auchan", lista, { hoje });
    tudo(r, JSON.stringify(x));
    assert.deepEqual([r.descontos.some((y) => y.id === "cashback"), r.descontos.some((y) => y.id === "cup")], [x.credito, !!x.cupao], JSON.stringify(x));
  }
});

test("dividir, recomendação e comparação: os totais das lojas somados batem certo", () => {
  for (const credito of [false, true]) for (const promo of [false, true]) {
    const [db, p] = base("pingo-doce", [100, 30, 9, 2]);
    db.ofertas.push(...base("continente", [120, 20, 2, 8])[0].ofertas, ...base("auchan", [110, 25, 5, 1])[0].ofertas);
    p.camada_c.patamares.find((y) => y.id === "15-15").ativo = promo;
    for (const q of db.perfis) { q.forma = { metodo: credito ? "credito" : "debito" }; aplicarForma(q, cartoes); }
    Object.assign(db.perfis.find((q) => q.id === "base-continente").camada_c.percentagens.find((y) => y.id === "cupao-10"), { ativo: promo });
    const r = calcularOrcamento(db, lista, { hoje });
    for (const l of [...r.lojas, ...r.divisao.lojas, ...r.comparacao.lojas]) tudo(l, l.loja);
    for (const x of [r.divisao, r.recomendacao]) {
      assert.equal(c(x.sem_descontos) - soma(x.descontos), c(x.custo_liquido_total));
      assert.equal(c(x.sem_descontos) - de(x, "cupao", "caixa"), c(x.valor_caixa));
    }
    assert.equal(soma(r.divisao.descontos), r.divisao.lojas.reduce((t, l) => t + soma(l.descontos), 0));
    for (const o of r.comparacao.opcoes) {
      assert.equal(o.partes.reduce((t, x) => t + c(x.sem_descontos), 0), c(o.sem_descontos));
      if (o.loja) assert.equal(o.sem_descontos, r.comparacao.lojas.find((l) => l.loja === o.loja).sem_descontos);
      assert.ok(o.com_bonus <= o.sem_descontos);
    }
  }
});
