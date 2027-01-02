import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { alvoApanha, calcularLoja, nasLojas, calcularOrcamento, dividirTaloes, escolherVencedor, textoPrecoUnitario, cupaoValido, limiteDoBonus, fimDoCarregamento } from "../motor/index.js";
import { reconhecer } from "../motor/regras.js";

const semente = JSON.parse(readFileSync(new URL("../data/db.json", import.meta.url)));
const exemplos = JSON.parse(readFileSync(new URL("./perfis-exemplo.json", import.meta.url)));
const hoje = "2027-01-02";
const PD = "pingo-doce";
const nova = (ofertas = [], mudar = () => {}) => {
  const db = structuredClone(semente);
  db.perfis.push(...structuredClone(exemplos));
  db.definicoes.perfis_ativos = {};
  db.cartoes = [{ id: "cb", nome: "Crédito", cashback_pct: 3, limite_mensal: null }, { id: "deb", nome: "Débito", cashback_pct: 0, limite_mensal: null }];
  db.ofertas = ofertas.map((o, i) => ({ id: `o${i}`, loja: PD, variante: null, retorno_cartao: 0, preco_imediato: null, ...o }));
  mudar(db);
  return db;
};
// Artigo genérico vendido à unidade, com o preço indicado.
const artigo = (produto_id, preco, extra = {}) => ({ produto_id, nome: produto_id, preco_normal: preco,
  embalagem: { peso_kg: 1, volume_l: 1, unidades: 1, rolos: 1 }, ...extra });
const pedir = (produto_id, quantidade = 1, extra = {}) => ({ produto_id, quantidade, unidade: "emb", ...extra });
const usarPerfil = (db, id, loja = PD) => { db.definicoes.perfis_ativos[loja] = id; return db.perfis.find((p) => p.id === id); };
const cupao = (o) => ({ id: "c", loja: PD, ambito: "loja_inteira", tipo: "percentagem_cartao", valor: 10, minimo_compra: 0, acumula: false, ...o });

test("db.json: ids únicos, categorias válidas e sem dados pessoais", () => {
  assert.equal(new Set(semente.produtos.map((p) => p.id)).size, semente.produtos.length);
  const cats = new Set(semente.categorias.map((c) => c.id));
  for (const p of semente.produtos) assert.ok(cats.has(p.categoria), p.id);
  assert.deepEqual([semente.ofertas, semente.cupoes], [[], []]);
});

test("ACP baixa o Valor de Caixa mas não o elegível; cashback incide sobre a caixa", () => {
  const db = nova([artigo("arroz-agulha", 100)], (d) => usarPerfil(d, "pd-fds-15-15"));
  const r = calcularLoja(db, PD, [pedir("arroz-agulha")], { hoje });
  assert.equal(r.valor_elegivel, 100);
  assert.equal(r.valor_caixa, 90);
  assert.equal(r.cashback, 2.7);
  assert.equal(r.retorno_loja, 15);
  assert.equal(r.retorno_combustivel, 24); // 15 + 3 blocos de 3€
  assert.equal(r.custo_liquido, 72.3);
  assert.equal(r.custo_liquido_total, 48.3);
});

test("repetir_a_cada_patamar: false dá o bónus uma só vez; blocos incompletos não contam", () => {
  const calc = (preco, repetir) => calcularLoja(nova([artigo("arroz-agulha", preco)], (d) => {
    usarPerfil(d, "pd-fds-15-15").camada_c.patamares[1].repetir_a_cada_patamar = repetir;
  }), PD, [pedir("arroz-agulha")], { hoje }).retorno_combustivel;
  assert.equal(calc(90, false), 3);
  assert.equal(calc(90, true), 9);
  assert.equal(calc(89.99, true), 6);
  assert.equal(calc(29.99, true), 0);
});

test("divisão de talões maximiza o bónus em vez de equilibrar", () => {
  const db = nova([artigo("arroz-agulha", 10)], (d) => {
    usarPerfil(d, "pd-fds-15-15").camada_c.patamares[1].repetir_a_cada_patamar = false;
  });
  const r = calcularLoja(db, PD, [pedir("arroz-agulha", 13)], { hoje });
  assert.equal(r.taloes.length, 2);
  assert.equal(r.taloes.filter((t) => t.valor_elegivel >= 100).length, 1);
  assert.equal(r.retorno_loja, 15);
  assert.equal(r.retorno_combustivel, 21);
  const r2 = calcularLoja(db, PD, [pedir("arroz-agulha", 20)], { hoje });
  assert.deepEqual(r2.taloes.map((t) => t.valor_elegivel), [100, 100]);
});

test("dividirTaloes coincide com força bruta para 2 cartões", () => {
  const pat = [{ limiar: 10, retorno_loja: 3, repetir_a_cada_patamar: true, max_por_cartao: 3 },
    { limiar: 3, retorno_loja: 0.5, repetir_a_cada_patamar: false }];
  const f = (e) => (e >= 1000 ? 300 : 0) + (e >= 300 ? 50 : 0);
  let x = 7;
  for (let k = 0; k < 200; k++) {
    const v = Array.from({ length: 9 }, () => (x = (x * 16807) % 2147483647) % 450);
    const total = v.reduce((a, b) => a + b);
    let max = 0;
    for (let m = 0; m < 512; m++) {
      const s = v.reduce((a, b, i) => a + ((m >> i) & 1 ? b : 0), 0);
      max = Math.max(max, f(s) + f(total - s));
    }
    const d = dividirTaloes(v, 2, pat);
    assert.deepEqual(d.flat().sort((a, b) => a - b), v.map((_, i) => i));
    assert.equal(d.reduce((t, idx) => t + f(idx.reduce((a, i) => a + v[i], 0)), 0), max);
  }
});

test("três cartões chegam a três patamares", () => {
  const pat = [{ limiar: 100, retorno_loja: 15, max_por_cartao: 15 }];
  assert.equal(dividirTaloes(Array(6).fill(5000), 3, pat).length, 3);
});

test("excluido_campanha soma à caixa mas não ao patamar", () => {
  const db = nova([artigo("arroz-agulha", 95), artigo("sal", 10)], (d) => {
    usarPerfil(d, "pd-fds-15-15");
    d.produtos.find((p) => p.id === "sal").excluido_campanha = true;
  });
  const r = calcularLoja(db, PD, [pedir("arroz-agulha"), pedir("sal")], { hoje });
  assert.equal(r.valor_compras, 105);
  assert.equal(r.valor_elegivel, 95);
  assert.equal(r.retorno_loja, 0);
});

test("Leve 3 Pague 2: só grupos completos, com aviso de oportunidade", () => {
  const promo = { promocao_quantidade: { tipo: "leve_pague", leve: 3, pague: 2 } };
  const calc = (n) => calcularLoja(nova([artigo("arroz-agulha", 1.5, promo)]), PD, [pedir("arroz-agulha", n)], { hoje });
  assert.equal(calc(3).valor_caixa, 3);
  assert.equal(calc(4).valor_caixa, 4.5);
  assert.equal(calc(3).avisos.length, 0);
  assert.match(calc(2).avisos[0].mensagem, /Compensa levar mais 1 \(3 embalagens\): com Leve 3 Pague 2.*Pagas o mesmo/);
  assert.equal(calc(2).avisos[0].custo_extra, 0);
});

test("ganha sempre o mais barato por kg, L, dose, rolo e unidade, e não o preço da embalagem", () => {
  for (const [id, campo] of [["arroz-agulha", "peso_kg"], ["oleo", "volume_l"], ["detergente-roupa", "doses"], ["papel-higienico", "rolos"], ["ovos", "unidades"]]) {
    const p = semente.produtos.find((x) => x.id === id);
    const variante = p.variantes[0] ?? null;
    const o = (idO, preco, tam) => artigo(id, preco, { id: idO, variante, embalagem: { [campo]: tam } });
    const db = nova([o("pequeno", 2, 1), o("medio", 5, 4), o("grande", 12, 8)]); // 2,00 · 1,25 · 1,50 por unidade
    const l = calcularLoja(db, PD, [{ produto_id: id, variante, quantidade: 8, unidade: p.metrica }], { hoje }).linhas[0];
    assert.equal(l.oferta_id, "medio", id);
  }
});
test("escolhe o que foi pedido e deixa o formato maior como nota", () => {
  const o = (id, preco, peso_kg, x) => artigo("arroz-agulha", preco, { id, marca: id, embalagem: { peso_kg }, ...x });
  const calc = (kg, ofertas) => calcularLoja(nova(ofertas), PD, [pedir("arroz-agulha", kg, { unidade: "kg" })], { hoje });
  const dois = [o("grande", 4, 5), o("normal", 0.9, 1)];
  const r = calc(1, dois);
  assert.deepEqual([r.linhas[0].oferta_id, r.valor_caixa], ["normal", 0.9]);
  assert.equal(r.avisos[0].mensagem, "Se levares 5 kg (grande), fica a 0,800 €/kg em vez de 0,900. Pagas 4,00 € em vez de 0,90 €.");
  assert.deepEqual(r.avisos[0].pedido, { quantidade: 5, unidade: "kg" });
  const aceite = calc(5, dois); // depois de tocar em "Pôr na lista"
  assert.deepEqual([aceite.linhas[0].oferta_id, aceite.avisos.length], ["grande", 0]);
  assert.equal(calc(1, [o("grande", 0.85, 5), o("normal", 0.9, 1)]).linhas[0].oferta_id, "grande"); // mais e por menos dinheiro
  assert.equal(calc(1, [o("grande", 5, 5), o("normal", 0.9, 1)]).avisos.length, 0); // o maior sai mais caro: sem nota
  assert.equal(calc(1, [o("grande", 4, 5)]).linhas[0].oferta_id, "grande"); // é o único que há
  assert.equal(calc(1, [o("a", 1.1, 1), o("b", 1.15, 1.2)]).linhas[0].oferta_id, "b"); // quase o mesmo tamanho: ganha o €/kg
});
test("sugere outra marca se, levando mais 1 ou 2, ficar mais barata", () => {
  const promo = (leve, pague) => ({ promocao_quantidade: { tipo: "leve_pague", leve, pague } });
  const calc = (n, p, preco = 1.2) => calcularLoja(nova([artigo("arroz-agulha", 1, { marca: "A" }), artigo("arroz-agulha", preco, { marca: "B", ...p })]),
    PD, [pedir("arroz-agulha", n, { unidade: "kg" })], { hoje });
  const r = calc(1, promo(3, 2));
  assert.equal(r.valor_caixa, 1); // sem levar mais, ganha a A
  assert.equal(r.avisos[0].mensagem, "Compensa trocar para B e levar 3 embalagens: com Leve 3 Pague 2, 0,80 €/kg em vez de 1,00. Pagas 2,40 € em vez de 1,00 €.");
  assert.deepEqual([r.avisos[0].unidades_extra, r.avisos[0].pedido], [2, { quantidade: 3, unidade: "kg" }]);
  assert.equal(calc(3, promo(3, 2)).avisos.length, 0); // já ativou a promoção
  assert.equal(calc(1, promo(4, 1)).avisos.length, 0); // seriam mais 3
  assert.equal(calc(1, promo(3, 2), 1.6).avisos.length, 0); // mesmo com a promoção não compensa
});

test("2.ª unidade -50%", () => {
  const o = artigo("arroz-agulha", 2, { promocao_quantidade: { tipo: "n_unidade", n: 2, desconto_pct: 50 } });
  assert.equal(calcularLoja(nova([o]), PD, [pedir("arroz-agulha", 5)], { hoje }).valor_caixa, 8);
});

test("exemplo real: 200€ no Pingo Doce com 2 cartões", () => {
  const db = nova([artigo("arroz-agulha", 10)], (d) => usarPerfil(d, "pd-fds-15-15"));
  const r = calcularLoja(db, PD, [pedir("arroz-agulha", 20)], { hoje });
  assert.equal(r.valor_caixa, 180);
  assert.equal(r.cashback, 5.4);
  assert.equal(r.retorno_loja, 30); // 2 x 15
  assert.equal(r.retorno_combustivel, 48); // 2 x (15 + 9)
  assert.equal(r.custo_liquido, 144.6);
  assert.equal(r.custo_liquido_total, 96.6);
});

test("ACP limitado a 200€: o excedente paga-se sem desconto", () => {
  const db = nova([artigo("arroz-agulha", 10)], (d) => { usarPerfil(d, "pd-fds-15-15").camada_a[0].valor_maximo = 200; });
  const caixa = (n) => calcularLoja(db, PD, [pedir("arroz-agulha", n)], { hoje }).valor_caixa;
  assert.equal(caixa(20), 180);
  assert.equal(caixa(25), 230);
  assert.equal(caixa(5), 45);
});

const habitual = (n, mudar) => {
  const db = nova([artigo("arroz-agulha", 10)], (d) => {
    const p = usarPerfil(d, "base-pingo-doce");
    const ligar = (id, x = {}) => Object.assign([...p.camada_a, ...p.camada_c.patamares].find((y) => y.id === id), { ativo: true, ...x });
    mudar(ligar, p.pagamento, d);
  });
  return calcularLoja(db, PD, [pedir("arroz-agulha", n)], { hoje });
};
test("Pingo Doce sem 15/15: só o Poupa Mais, que está sempre ligado", () => {
  const r = habitual(10, () => {});
  assert.deepEqual([r.valor_caixa, r.cashback, r.retorno_loja, r.retorno_combustivel], [100, 0, 0, 9]);
});
// 250€: 200€ em cartões ACP custam 180€; os outros 50€ pagam-se na caixa.
const compra250 = (cartao_presente, loja, limite = null, mov = []) => habitual(25, (l, pag, d) => {
  l("acp", { valor_maximo: 200 });
  Object.assign(pag, { cartao_presente, loja });
  d.cartoes[0].limite_mensal = limite;
  d.cartoes.push({ id: "cb2", nome: "Outro", cashback_pct: 2, limite_mensal: null });
  d.movimentos = mov;
});
const pagos = (r) => r.pagamentos.map((x) => [x.uso, x.cartao_id, x.valor, x.cashback]);
test("cartões: cada uso tem o seu cartão", () => {
  assert.equal(compra250([], []).cashback, 0);
  assert.equal(compra250(["cb"], ["deb"]).cashback, 5.4);
  assert.equal(compra250(["deb"], ["cb"]).cashback, 1.5);
  assert.deepEqual(pagos(compra250(["cb"], ["cb2"])), [["cartao_presente", "cb", 180, 5.4], ["loja", "cb2", 50, 1]]);
  assert.deepEqual(compra250(["cb"], []).pre_pagos, [{ id: "acp", nome: "Cartão presente ACP", saldo: 200 }]);
});
test("cartões: ao atingir o limite passa para o seguinte", () => {
  assert.deepEqual(pagos(compra250(["cb", "deb"], ["cb", "deb"], 3)),
    [["cartao_presente", "cb", 100, 3], ["cartao_presente", "deb", 80, 0], ["loja", "deb", 50, 0]]);
  assert.deepEqual(pagos(compra250(["cb", "cb2"], ["deb"], 3))[1], ["cartao_presente", "cb2", 80, 1.6]);
  assert.deepEqual(pagos(compra250(["cb"], ["deb"], 3))[0], ["cartao_presente", "cb", 180, 3]); // sem 2.º cartão
});
test("cartões: só contam os pagamentos do próprio mês", () => {
  const m = (data, valor) => ({ id: data, cartao_id: "cb", data, valor, cashback_pct: 3 });
  assert.equal(compra250(["cb"], [], 5, [m("2026-12-31", 500), m("2027-01-01", 100)]).cashback, 2); // já ganhou 3€
  assert.equal(compra250(["cb"], [], 5, [m("2027-01-01", 900)]).cashback, 0);
});
test("cartões: ajuste manual do que falta, e apagar repõe", () => {
  const compra = { id: "a", cartao_id: "cb", data: "2027-01-01", valor: 100, cashback_pct: 3 };
  const ajuste = { id: "b", cartao_id: "cb", data: "2027-01-02", valor: 0, cashback_pct: 0, ajuste: 1.5 };
  assert.equal(compra250(["cb"], [], 5, [compra, ajuste]).cashback, 0.5);
  assert.equal(compra250(["cb"], [], 5, [compra, { ...ajuste, ajuste: -3 }]).cashback, 5);
});
test("cartões: dois talões e duas lojas partilham o mesmo limite", () => {
  assert.equal(habitual(20, (l, pag, d) => { l("15-15"); pag.loja = ["cb"]; d.cartoes[0].limite_mensal = 4; }).cashback, 4);
  const db = nova([artigo("arroz-agulha", 100), artigo("sal", 200), artigo("arroz-agulha", 200, { loja: "continente" }), artigo("sal", 100, { loja: "continente" })],
    (d) => { for (const l of [PD, "continente"]) usarPerfil(d, `base-${l}`, l).pagamento.loja = ["cb"]; d.cartoes[0].limite_mensal = 4; });
  const r = calcularOrcamento(db, [pedir("arroz-agulha"), pedir("sal")], { hoje });
  assert.equal(r.recomendacao.dividir, true);
  assert.equal(r.divisao.lojas.reduce((s, l) => s + l.cashback, 0), 4);
});
test("todas as escolhas ligadas repetem o exemplo dos 200€", () => {
  const r = habitual(20, (l, pag) => { l("acp"); l("15-15"); pag.cartao_presente = ["cb"]; });
  assert.deepEqual([r.valor_caixa, r.custo_liquido, r.custo_liquido_total], [180, 144.6, 96.6]);
});
test("Continente Carrega: 10% ou 5% em cartão durante 30 dias, sem mexer no que se paga", () => {
  const db = nova([artigo("arroz-agulha", 500, { loja: "continente" })], (d) => { usarPerfil(d, "base-continente", "continente"); });
  const [carrega, cupao10, cupao15] = db.perfis.find((p) => p.id === "base-continente").camada_c.percentagens;
  const contas = (dia = hoje) => { const r = calcularLoja(db, "continente", [pedir("arroz-agulha")], { hoje: dia }); return [r.valor_caixa, r.retorno_loja, r.custo_liquido]; };
  assert.deepEqual(contas(), [500, 0, 500]);
  Object.assign(carrega, { ativo: true, carregado_em: hoje });
  assert.deepEqual(contas(), [500, 50, 450], "vale para qualquer valor, não só para os 100 € carregados");
  const fim = fimDoCarregamento(carrega);
  assert.equal((Date.parse(fim) - Date.parse(hoje)) / 864e5, 30);
  const dia = (n) => new Date(Date.parse(hoje) + n * 864e5).toISOString().slice(0, 10);
  assert.deepEqual([contas(dia(30))[1], contas(dia(31))[1], contas(dia(-1))[1]], [50, 0, 0]);
  carrega.valor = 5;
  assert.equal(contas()[1], 25);
  cupao10.ativo = true;
  assert.equal(contas()[1], 50, "cupão e Carrega não somam: fica o melhor");
  cupao15.ativo = true;
  assert.equal(contas()[1], 75);
});

test("um grupo Leve X Pague Y nunca é separado por talões", () => {
  const db = nova([artigo("arroz-agulha", 60, { promocao_quantidade: { tipo: "leve_pague", leve: 4, pague: 3.5 } })],
    (d) => usarPerfil(d, "pd-fds-15-15"));
  const r = calcularLoja(db, PD, [pedir("arroz-agulha", 4)], { hoje });
  assert.equal(r.taloes.length, 1);
});

test("quantidade pedida em kg/L converte para embalagens", () => {
  const db = nova([artigo("arroz-agulha", 0.8, { embalagem: { peso_kg: 0.5 } })]);
  const r = calcularLoja(db, PD, [{ produto_id: "arroz-agulha", quantidade: 1.2, unidade: "kg" }], { hoje });
  assert.equal(r.linhas[0].embalagens, 3);
  const peso = nova([artigo("bananas", 1.2, { a_peso: true })]);
  assert.equal(calcularLoja(peso, PD, [{ produto_id: "bananas", quantidade: 1.5, unidade: "kg" }], { hoje }).valor_caixa, 1.8);
});

const vencedor = (id, ofertas, item = {}, cupoes = []) => {
  const db = nova(ofertas);
  return escolherVencedor({ produto_id: id, variante: null, ...item }, db.produtos.find((p) => p.id === id), db.ofertas, cupoes);
};

test("detergentes: vence €/dose e mostra €/dose + €/L", () => {
  const v = vencedor("amaciador", [
    artigo("amaciador", 3, { marca: "Dose", embalagem: { volume_l: 1, doses: 50 } }),
    artigo("amaciador", 3, { marca: "Litro", embalagem: { volume_l: 2, doses: 40 } }),
  ], { quantidade: 50, unidade: "dose" });
  assert.equal(v.oferta.marca, "Dose");
  assert.equal(textoPrecoUnitario(v), "0,06 €/dose (3,00 €/L · 50 doses)");
});

test("detergente sem doses: fallback para €/L com aviso", () => {
  const v = vencedor("amaciador", [artigo("amaciador", 3, { embalagem: { volume_l: 1.5 } })], { quantidade: 40, unidade: "dose" });
  assert.equal(textoPrecoUnitario(v), "2,00 €/L");
  assert.deepEqual(v.avisos.map((a) => a.tipo), ["sem_doses", "quantidade_estimada"]);
});

test("conservas: €/kg pelo peso escorrido", () => {
  const v = vencedor("atum", [
    artigo("atum", 1, { variante: "Água", marca: "A", embalagem: { peso_kg: 0.2, peso_escorrido_kg: 0.1 } }),
    artigo("atum", 1, { variante: "Água", marca: "B", embalagem: { peso_kg: 0.16, peso_escorrido_kg: 0.125 } }),
    artigo("atum", 0.1, { variante: "Azeite", marca: "Outra variante" }),
  ], { variante: "Água", unidade: "emb" });
  assert.equal(v.oferta.marca, "B");
  assert.equal(v.preco_comparacao, 8);
});

test("embalagem grande não vence se o preço unitário for pior; esgotados são ignorados", () => {
  const v = vencedor("arroz-agulha", [
    artigo("arroz-agulha", 6, { marca: "5kg", embalagem: { peso_kg: 5 } }),
    artigo("arroz-agulha", 1.1, { marca: "1kg" }),
    artigo("arroz-agulha", 0.5, { marca: "Esgotado", esgotado: true }),
  ], { quantidade: 5, unidade: "kg" });
  assert.equal(v.oferta.marca, "1kg");
});

test("cupão pessoal de marca pode vencer a marca branca", () => {
  const db = nova([artigo("cafe", 4, { variante: "Moído", marca: "Branca" }), artigo("cafe", 5, { variante: "Moído", marca: "Delta" })]);
  const itens = [pedir("cafe", 1, { variante: "Moído" })];
  assert.equal(calcularLoja(db, PD, itens, { hoje }).linhas[0].marca, "Branca");
  db.cupoes = [cupao({ ambito: "produto_especifico", alvo: { marca: "Delta" }, tipo: "percentagem_imediato", valor: 30 })];
  const r = calcularLoja(db, PD, itens, { hoje });
  assert.equal(r.linhas[0].marca, "Delta");
  assert.equal(r.valor_caixa, 3.5);
  db.cupoes[0].minimo_compra = 20; // mínimo não atingido: volta à marca branca
  assert.equal(calcularLoja(db, PD, itens, { hoje }).linhas[0].marca, "Branca");
});

test("cupões que não acumulam: só o melhor; os que acumulam somam", () => {
  const db = nova([artigo("arroz-agulha", 50)]);
  db.cupoes = [cupao({ id: "a", valor: 10 }), cupao({ id: "b", valor: 15 })];
  let r = calcularLoja(db, PD, [pedir("arroz-agulha")], { hoje });
  assert.deepEqual(r.cupoes_aplicados, ["b"]);
  assert.equal(r.retorno_loja, 7.5);
  db.cupoes.forEach((c) => { c.acumula = true; });
  r = calcularLoja(db, PD, [pedir("arroz-agulha")], { hoje });
  assert.equal(r.retorno_loja, 12.5);
});

test("um cupão só é usado num talão", () => {
  const db = nova([artigo("arroz-agulha", 100)], (d) => usarPerfil(d, "pd-fds-15-15"));
  db.cupoes = [cupao({ tipo: "valor_fixo_cartao", valor: 5 })];
  const r = calcularLoja(db, PD, [pedir("arroz-agulha", 2)], { hoje });
  assert.equal(r.taloes.length, 2);
  assert.equal(r.retorno_loja, 35);
});

test("cupão 15% prevalece sobre o Carrega 10% (não acumulam)", () => {
  const db = nova([artigo("arroz-agulha", 100, { loja: "continente" })], (d) => usarPerfil(d, "continente-carrega-10", "continente"));
  const calc = () => calcularLoja(db, "continente", [pedir("arroz-agulha")], { hoje });
  assert.equal(calc().valor_caixa, 90);
  db.cupoes = [cupao({ loja: "continente", valor: 15 })];
  assert.equal(calc().valor_caixa, 100);
  assert.equal(calc().custo_liquido, 82);
  db.cupoes[0].valor = 5; // agora compensa o Carrega
  assert.equal(calc().valor_caixa, 90);
});

test("validade do cupão inclui o próprio dia", () => {
  assert.ok(cupaoValido(cupao({ validade: hoje }), PD, hoje));
  assert.ok(!cupaoValido(cupao({ validade: "2027-01-01" }), PD, hoje));
});

test("muitos cupões: pesquisa aproximada continua a aplicar os acumuláveis", () => {
  const db = nova([artigo("arroz-agulha", 100)]);
  db.cupoes = Array.from({ length: 15 }, (_, i) => cupao({ id: `c${i}`, tipo: "valor_fixo_cartao", valor: 1, acumula: true }));
  assert.equal(calcularLoja(db, PD, [pedir("arroz-agulha")], { hoje }).retorno_loja, 15);
});

const duasLojas = (mudar) => nova([
  artigo("arroz-agulha", 10), artigo("sal", 10),
  artigo("arroz-agulha", 13, { loja: "continente" }), artigo("sal", 6, { loja: "continente" }),
], mudar);
const cabaz = [pedir("arroz-agulha"), pedir("sal")];

test("dividir entre lojas só acima da poupança mínima", () => {
  let r = calcularOrcamento(duasLojas(), cabaz, { hoje });
  assert.equal(r.melhor_loja_unica, "continente");
  assert.equal(r.divisao.poupanca, 3);
  assert.deepEqual([r.recomendacao.dividir, r.recomendacao.custo_liquido_total], [false, 19]);
  r = calcularOrcamento(duasLojas((d) => { d.definicoes.poupanca_minima_dividir = 2; }), cabaz, { hoje });
  assert.deepEqual([r.recomendacao.dividir, r.recomendacao.custo_liquido_total], [true, 16]);
});

test("taxa de entrega conta na decisão de dividir", () => {
  const r = calcularOrcamento(duasLojas((d) => {
    d.definicoes.poupanca_minima_dividir = 0;
    d.definicoes.lojas[PD].taxa_entrega = 4;
  }), cabaz, { hoje });
  assert.equal(r.recomendacao.dividir, false);
});

test("teto: flexível só avisa; rígido reencaminha o excedente", () => {
  const criar = (rigido) => nova([
    artigo("arroz-agulha", 10), artigo("sal", 10),
    artigo("arroz-agulha", 13, { loja: "continente" }), artigo("sal", 12, { loja: "continente" }),
  ], (d) => Object.assign(d.definicoes.lojas[PD], { teto_compras: 10, teto_rigido: rigido }));
  const flex = calcularOrcamento(criar(false), cabaz, { hoje });
  assert.deepEqual(flex.recomendacao.lojas, [PD]);
  assert.ok(flex.lojas.find((l) => l.loja === PD).avisos.some((a) => a.tipo === "acima_do_teto"));
  // Poupa 3€ face a comprar tudo no Continente: abaixo dos 5€ mínimos, não divide.
  assert.deepEqual(calcularOrcamento(criar(true), cabaz, { hoje }).recomendacao.lojas, ["continente"]);
  const db = criar(true);
  db.definicoes.poupanca_minima_dividir = 3;
  const rig = calcularOrcamento(db, cabaz, { hoje });
  assert.equal(rig.recomendacao.dividir, true);
  assert.equal(rig.recomendacao.custo_liquido_total, 22);
});

test("loja sem todos os preços não é tratada como a mais barata", () => {
  const db = nova([artigo("arroz-agulha", 10), artigo("sal", 10), artigo("sal", 1, { loja: "auchan" })]);
  const r = calcularOrcamento(db, [...cabaz, pedir("alho")], { hoje });
  const auchan = r.lojas.find((l) => l.loja === "auchan");
  assert.equal(auchan.completo, false);
  assert.equal(r.melhor_loja_unica, PD);
  assert.deepEqual(r.sem_preco.map((i) => i.produto_id), ["alho"]);
});

test("lista vazia e catálogo sem preços não rebentam", () => {
  assert.equal(calcularOrcamento(nova(), [], { hoje }).recomendacao.valor_caixa, 0);
  assert.equal(calcularOrcamento(nova(), cabaz, { hoje }).sem_preco.length, 2);
});

test("cabaz de 60 artigos com talões e cupões é calculado depressa", () => {
  const pedidos = semente.produtos.slice(0, 60);
  const lojas = semente.lojas.map((l) => l.id);
  const db = nova(pedidos.flatMap((p, i) => lojas.map((loja, j) => artigo(p.id, 2 + ((i * 37 + j * 53) % 60) / 10,
    { loja, variante: p.variante_padrao, embalagem: { peso_kg: 1, peso_escorrido_kg: 0.8, volume_l: 1, unidades: 1, rolos: 1, doses: 20 } }))),
  (d) => usarPerfil(d, "pd-fds-15-15"));
  db.cupoes = [cupao({ id: "a", valor: 5 }), cupao({ id: "b", ambito: "categoria", alvo: "mercearia", acumula: true })];
  const inicio = performance.now();
  const r = calcularOrcamento(db, pedidos.map((p) => pedir(p.id, 1, { variante: p.variante_padrao })), { hoje });
  const ms = performance.now() - inicio;
  console.log(`cabaz de 60 artigos: ${Math.round(ms)} ms`);
  assert.ok(r.divisao.poupanca >= 0);
  assert.ok(ms < 10000);
});
test("contra a ilusão do preço: mais barato mas com menos doses", () => {
  const o = (id, preco, embalagem, x) => artigo("amaciador", preco, { id, marca: id, embalagem, ...x });
  const pede = { produto_id: "amaciador", variante: null, quantidade: 40, unidade: "dose" };
  const calc = (...l) => calcularLoja(nova(l), PD, [pede], { hoje });
  let r = calc(o("Rende", 4, { doses: 80, volume_l: 2 }), o("Barato", 2, { doses: 20, volume_l: 1.5 }));
  let nota = r.avisos.find((a) => a.tipo === "ilusao").mensagem;
  assert.equal(nota, "Atenção: Barato custa menos (2,00 €), mas só dá 20 doses: fica a 0,100 €/dose em vez de 0,050.");
  r = calc(o("Rende", 2, { doses: 40, volume_l: 1 }), o("Aguado", 3, { doses: 40, volume_l: 3 }));
  nota = r.avisos.find((a) => a.tipo === "ilusao").mensagem;
  assert.equal(nota, "Atenção: Aguado é mais barato por litro (1,00 €/L), mas dá 40 doses: fica a 0,075 €/dose em vez de 0,050.");
  r = calc(o("Rende", 2, { doses: 40, volume_l: 1 }), o("Mudo", 1, { volume_l: 1 }));
  assert.match(r.avisos.find((a) => a.tipo === "ilusao").mensagem, /Mudo é mais barato por litro, mas não indica as doses/);
  r = calc(o("Rende", 2, { doses: 40, volume_l: 1 }), o("Pior", 3, { doses: 30, volume_l: 1 }));
  assert.ok(!r.avisos.some((a) => a.tipo === "ilusao")); // não parece mais barato: sem ruído
});
test("contra a ilusão do preço: embalagens diferentes entre lojas", () => {
  const db = nova([artigo("amaciador", 2, { embalagem: { doses: 20 } }), artigo("amaciador", 3, { loja: "continente", embalagem: { doses: 40 } })]);
  const r = calcularOrcamento(db, [pedir("amaciador")], { hoje });
  const de = (l) => r.lojas.find((x) => x.loja === l).avisos.filter((a) => a.tipo === "ilusao").map((a) => a.mensagem);
  assert.deepEqual(de(PD), ["Atenção: aqui pagas menos, mas só trazes 20 doses, a 0,100 €/dose. No Continente são 40 doses, a 0,075 €/dose."]);
  assert.deepEqual(de("continente"), []);
});
test("mostra o preço por todas as medidas e não ignora embalagens sem a medida habitual", () => {
  const linha = (...l) => calcularLoja(nova(l), PD, [pedir("arroz-agulha")], { hoje }).linhas[0];
  assert.equal(linha(artigo("arroz-agulha", 2, { embalagem: { peso_kg: 1, unidades: 4 } })).texto_preco_unitario, "2,00 €/kg · 0,50 €/un");
  assert.equal(linha(artigo("arroz-agulha", 2, { id: "a", embalagem: { unidades: 4 } }), artigo("arroz-agulha", 2, { id: "b", embalagem: { unidades: 8 } })).oferta_id, "b");
});
test("enche o Pingo Doce até 200€ com o que lá ganha mais e o resto só sai se for mais barato fora", () => {
  // [Pingo Doce, Continente]: os quatro primeiros são melhores no Pingo Doce.
  const precos = { "arroz-agulha": [50, 60], massa: [50, 58], farinha: [50, 56], sal: [50, 55], acucar: [40, 28], alho: [30, 45] };
  const ids = Object.keys(precos).map((id) => semente.produtos.find((p) => p.id === id)).map((p) => [p.id, p.variantes[0] ?? null]);
  const criar = (rigido) => nova(ids.flatMap(([id, variante]) => [artigo(id, precos[id][0], { variante }), artigo(id, precos[id][1], { variante, loja: "continente" })]), (d) => {
    const p = usarPerfil(d, `base-${PD}`);
    p.camada_c.patamares.find((x) => x.id === "15-15").ativo = true;
    Object.assign(d.definicoes.lojas[PD], { teto_compras: 200, teto_rigido: rigido });
  });
  const plano = (rigido) => calcularOrcamento(criar(rigido), ids.map(([id, variante]) => pedir(id, 1, { variante })), { hoje });
  const de = (r, l) => r.divisao.lojas.find((x) => x.loja === l)?.linhas.map((x) => x.produto_id).sort();
  const livre = plano(false);
  assert.equal(livre.recomendacao.dividir, true);
  assert.deepEqual(de(livre, "continente"), ["acucar"]);
  assert.ok(de(livre, PD).includes("alho")); // passa dos 200€, mas fora era mais caro
  assert.match(livre.divisao.lojas.find((x) => x.loja === PD).avisos.at(-1).mensagem, /Passa do que querias gastar aqui/);
  const rigido = plano(true).divisao.lojas.find((x) => x.loja === PD);
  assert.ok(rigido.valor_compras <= 200);
  assert.equal(rigido.retorno_loja, 30); // os dois cartões continuam a chegar aos 100€
});
test("limite do bónus: 15/15 com 2 cartões são 200€", () => {
  const p = semente.perfis.find((x) => x.id === "base-pingo-doce");
  const promo = p.camada_c.patamares.find((x) => x.id === "15-15");
  assert.equal(limiteDoBonus(p, promo), 200);
  assert.equal(limiteDoBonus({ ...p, num_cartoes: 1 }, { ...promo, retorno_loja: 20, retorno_combustivel: 20, max_por_cartao: 40 }), 100);
});

test("cada artigo do talão traz o seu valor e a soma é o total das compras", () => {
  const promo = { promocao_quantidade: { tipo: "leve_pague", leve: 3, pague: 2 } };
  const db = nova([artigo("arroz-agulha", 1.5, promo), artigo("sal", 0.35)]);
  const r = calcularLoja(db, PD, [pedir("arroz-agulha", 4), pedir("sal", 2)], { hoje });
  const as = r.taloes.flatMap((t) => t.artigos);
  assert.deepEqual(as.map((a) => [a.produto_id, a.valor]).sort(), [["arroz-agulha", 4.5], ["sal", 0.7]]);
  assert.equal(r.valor_compras, 5.2);
});

test("o ecrã mostra a caixa e o que volta: a diferença dá sempre o valor final, por loja, talão e recomendação", () => {
  const db = nova([artigo("arroz-agulha", 100), artigo("leite", 65)], (d) => usarPerfil(d, "pd-fds-15-15"));
  const r = calcularOrcamento(db, [pedir("arroz-agulha"), pedir("leite")], { hoje });
  const quase = (a, b) => assert.ok(Math.abs(a - b) < 0.011, `${a} ≠ ${b}`);
  const bate = (x) => quase(x.valor_caixa - x.cashback - x.retorno_loja - x.retorno_combustivel, x.custo_liquido_total);
  for (const l of [...r.lojas, ...r.divisao.lojas]) { bate(l); l.taloes.forEach(bate); }
  const escolhidas = r.recomendacao.dividir ? r.divisao.lojas : r.lojas.filter((l) => l.loja === r.melhor_loja_unica);
  quase(escolhidas.reduce((s, l) => s + l.valor_caixa, 0), r.recomendacao.valor_caixa);
  assert.ok(escolhidas.some((l) => l.cashback > 0 && l.retorno_loja > 0 && l.retorno_combustivel > 0));
});

test("preço em cada loja: a mais barata, o empate, a que ganha só por medida e a que não tem preço", () => {
  const em = (l, preco, kg = 1) => ({ ...artigo("arroz-agulha", preco), id: `${l}-${preco}`, loja: l, embalagem: { peso_kg: kg } });
  const ver = (ofertas, mais = {}) => nasLojas(nova(ofertas), { ...pedir("arroz-agulha"), quantidade: 2, unidade: "kg", ...mais }, { hoje });
  let r = ver([em(PD, 1.5), em("auchan", 1.2)]);
  assert.deepEqual([r.melhor, r.opcoes.map((o) => [o.loja, o.total]), r.por_medida, r.faltam], ["auchan", [["auchan", 2.4], [PD, 3]], false, ["continente"]]);
  assert.equal(ver([em(PD, 1.5), em("auchan", 1.5)]).melhor, null);
  r = ver([em(PD, 1.5)]);
  assert.deepEqual([r.melhor, r.opcoes.length, r.faltam], [null, 1, ["continente", "auchan"]]);
  r = ver([em(PD, 1.2), em("auchan", 2.75, 2.5)]);
  assert.deepEqual([r.melhor, r.por_medida], ["auchan", true]);
  assert.deepEqual(ver([em(PD, 1.5), em("auchan", 1.2)], { so_lojas: [PD] }).opcoes.map((o) => o.loja), ["auchan", PD], "compara-se sempre em todas");
  assert.deepEqual(ver([]).opcoes, []);
});

test("cupão de uma marca só mexe nos artigos dela, por cima da promoção, e só dentro das datas", () => {
  const c = cupao({ ambito: "produto_especifico", alvo: { marca: "Nescafé Dolce Gusto" }, tipo: "percentagem_imediato", acumula: true, desde: "2026-12-29", validade: "2027-01-04" });
  const g = artigo("arroz-agulha", 10, { id: "dg", nome: "Cápsulas Buondi", marca: "NESCAFE DOLCE GUSTO", preco_imediato: 8 });
  const db = nova([g, artigo("leite", 10, { id: "s", nome: "Café Solúvel", marca: "Nescafé" })]);
  db.cupoes = [c];
  const caixa = (dia) => calcularLoja(db, PD, [pedir("arroz-agulha"), pedir("leite")], { hoje: dia }).valor_caixa;
  assert.equal(caixa("2027-01-02"), 17.2); // 8 € menos 10%, mais 10 €
  assert.equal(caixa("2026-12-28"), 18);
  assert.equal(caixa("2027-01-05"), 18);
  assert.ok(alvoApanha({ marca: "Danone", nome: "iogurtes" }, { nome: "Iogurte Grego", marca: "Danone" }));
  assert.ok(!alvoApanha({ marca: "Danone", nome: "iogurtes" }, { nome: "Leite", marca: "Danone" }));
});

test("ovos: a marca da loja reconhece-se sem corredor, M/L serve aos dois, e escolhe-se o tipo", () => {
  const pd = (n) => reconhecer(`https://www.pingodoce.pt/home/produtos/as-nossas-marcas/pingo-doce/${n}.html`).map((r) => `${r.produto_id}:${r.variante}`);
  assert.deepEqual(pd("ovos-de-solo-classe-m-pingo-doce-889028"), ["ovos:M"]);
  assert.deepEqual(pd("ovos-de-solo-classe-xl-pingo-doce-889029"), ["ovos:XL"]);
  assert.deepEqual(pd("ovos-de-ar-livre-classe-m%2Fl-pingo-doce-889024"), ["ovos:M/L", "ovos:M", "ovos:L"]);
  assert.deepEqual([...pd("ovos-de-codorniz-pingo-doce-469590"), ...pd("marmelada-sem-acucar-975486")], ["ovos-de-codorniz:null", "marmelada:null"]);
  const ovo = (id, loja, nome, preco, unidades) => ({ id, loja, produto_id: "ovos", variante: "M", nome, marca: "", preco_normal: preco, embalagem: { unidades } });
  const db = nova([ovo("a", "auchan", "OVOS GALINHAS SOLO CLASSE M", 2.99, 12), ovo("b", PD, "Ovos Classe M", 6.35, 24)]);
  const ver = (mais = {}) => nasLojas(db, { produto_id: "ovos", variante: "M", quantidade: 12, unidade: "un", ...mais }, { hoje });
  assert.deepEqual(ver().opcoes.map((o) => [o.loja, o.total, o.leva]), [["auchan", 2.99, null], [PD, 6.35, 24]]);
  db.ofertas.push(ovo("c", PD, "Ovos de Ar Livre Classe M/L Bio", 2.49, 6));
  assert.deepEqual(ver({ tamanho: "bio" }).opcoes.map((o) => [o.loja, o.total]), [[PD, 4.98]]);
  assert.deepEqual(ver({ tamanho: "ar-livre" }).opcoes, []);
  db.ofertas.push(ovo("d", PD, "Ovos de Solo Classe M", 2.99, 12));
  assert.equal(ver().melhor, null);
});

test("queijos: cada tipo vai para o seu produto (página de queijos do Continente, 02/01/2027)", async () => {
  const { reconhecerNome: r } = await import("../motor/regras.js");
  const de = (n) => r(n).map((x) => `${x.produto_id}|${x.variante ?? ""}`).join();
  for (const [nome, certo] of [
    ["Queijo de Mistura Curado Amanteigado Limiano", "queijo-curado|Amanteigado"], ["Queijo Flamengo Quarto A Nossa Queijaria", "queijo-flamengo-inteiro|"],
    ["Queijo Mozzarella Fresca Galbani", "queijo-mozzarella-fresca|"], ["Queijo Mozzarella Ralado", "queijo-mozzarella-ralado|"], ["Queijo Fresco de Cabra", "queijo-cabra|Fresco"],
    ["Queijo da Ilha São Jorge DOP 4 Meses", "queijo-ilha|São Jorge"], ["Queijo de Azeitão DOP", "queijo-serra|Azeitão"], ["Queijo Roquefort DOP", "queijo-azul|Roquefort"],
    ["Queijo Gouda Cunha", "queijo-pedaco|Gouda"], ["Queijo Gouda Fatiado Continente", "queijo-fatiado|Gouda"], ["Queijo Emmental Ralado", "queijo-ralado|Emmental"],
    ["Queijo Mini Babybel Light", "queijo-mini|Light"], ["Queijo Gouda com Nozes", "queijo-com-trufa|"],
    // Ficavam só pelo nome na página de 741 do utilizador.
    ["Queijo de Cabra Fatiado Continente", "queijo-fatiado|Cabra"], ["Queijo Açoriano Fatiado Milhafre", "queijo-fatiado|Açores"], ["Queijo Flamengo Fatiado Milhafre dos Açores", "queijo-fatiado|Flamengo"],
    ["Queijo de Ovelha Barrado Serramonte", "queijo-curado|Ovelha"], ["Queijo de Mistura Casa Matias", "queijo-curado|Mistura"], ["Coração de Queijo da Ilha A Nossa Queijaria", "queijo-ilha|Outras ilhas"],
    ["Queijo de Nisa DOP", "queijo-curado|Ovelha"], ["Queijo de Vaca São Jorge DOP Cura 7 Meses", "queijo-ilha|São Jorge"], ["Queijo de Ovelha com Trufa", "queijo-com-trufa|"], ["Queijo Curado Pro+ Fatiado Lindahls", "queijo-especiais|"],
  ]) assert.equal(de(nome), certo, nome);
});

test("pães: cada tipo vai para o seu produto (página de pão do Continente, 02/01/2027)", async () => {
  const { reconhecerNome: r } = await import("../motor/regras.js");
  for (const [nome, certo] of [["Pão de Forma com Côdea Continente", "pao-forma|Trigo"], ["Pão de Forma 12 Cereais e Sementes Continente", "pao-forma|Cereais"], ["Pão de Forma Integral com Côdea Continente", "pao-forma|Integral"],
    ["Pão de Forma com Côdea Especial Torradas Continente", "pao-forma|Trigo"], ["Pão Rústico Massa Mãe Fatiado The Rustik Bakery", "pao-rustico|Trigo"], ["Pão Rústico Cereais Massa Mãe Fatiado Continente", "pao-rustico|Cereais"],
    ["Pão de Forma sem Côdea Bimbo", "pao-de-forma-sem-codea|"], ["Pão de Hambúrguer Brioche", "pao-de-hamburguer|Brioche"], ["Pão para Hot Dog", "pao-de-cachorro|Normal"], ["Broa de Milho", "broa-de-milho|"], ["Pão Integral", "pao-integral|"],
    ["Pão de Forma Proteico Continente", "pao-proteico|"], ["Pão de Forma sem Glúten", "pao-sem-gluten|Forma ou fatiado"], ["Pão de Ló Húmido", "torta|Pão-de-ló"], ["Pão com Chouriço", "pao-com-chourico|"]]) assert.equal(r(nome).map((x) => `${x.produto_id}|${x.variante ?? ""}`).join(), certo, nome);
});

test("fiambre, enchidos e pizzas: cada um no seu produto (página de fiambre do Continente, 02/01/2027)", async () => {
  const { reconhecerNome: r } = await import("../motor/regras.js");
  for (const [nome, certo] of [["Fiambre Essencial Fatiado Nobre", "fiambre|Outros"], ["Fiambre Italiano Continente Seleção", "fiambre|Outros"], ["Fiambre da Perna Extra Fatiado", "fiambre|Perna extra"],
    ["Fiambre da Perna Extra em Cubos Continente", "cubos-de-fiambre|"], ["Peito de Peru Braseado 1954 ElPozo", "fiambre-de-peru|"], ["Peito de Frango Forno Lenha Campofrio Fatias", "fiambre|Frango"], ["Peito de Frango Embalado", "peito-frango|"],
    ["Mini Pizzas de Fiambre e Queijo Buitoni Piccolinis", "mini-pizzas|Fiambre e queijo"], ["Pizza de Fiambre e Cogumelos Ristorante", "pizza-de-fiambre-e-cogumelos|"], ["Pizza 4 Queijos", "pizza-de-queijo|"], ["Pizza de Fiambre e Queijo", "pizza-de-fiambre-e-queijo|"],
    ["Chouriço de Carne", "chourico|Carne"], ["Mortadela com Azeitonas", "mortadela|Porco"], ["Presunto Fatiado", "presunto|"],
    ["Fatias Vegetarianas com Sabor a Frango Nobre Vegalia", "salsichas-vegetais|"], ["Quiche de Queijo e Fiambre", "quiche|"], ["Cordon Bleu de Porco, Fiambre e Queijo Mozzarella Iglo", "cordon-bleu|"], ["Crocantes de Frango Recheados Queijo e Fiambre Iglo", "crocantes-de-frango|"],
    ["Salame de Chocolate", "salame-de-chocolate|"], ["Pizza de Atum", "pizza-de-atum-e-bacon|"], ["Massa de Pizza Fina Pasta do Dia", "massa-de-pizza|"]]) assert.equal(r(nome).map((x) => `${x.produto_id}|${x.variante ?? ""}`).join(), certo, nome);
});

test("massas: cada tipo no seu produto, e massas de tarte ou refeições nunca são massa nem pasta de dentes (página de massa do Continente, 02/01/2027)", async () => {
  const { reconhecerNome: r, reconhecer } = await import("../motor/regras.js");
  for (const [nome, certo] of [["Massa Talharim Milaneza", "massa|Tagliatelle"], ["Massa Lírios Tricolor Milaneza", "massa|Outras"], ["Massa Meada Continente", "massa|Aletria e meada"], ["Massa Linguine Nacional", "massa|Linguine"], ["Massa Bagos Continente", "massa|Para sopa"],
    ["Massa Mezze Maniche Rigate Milaneza", "massa|Rigatoni"], ["Massa Esparguete sem Glúten Delverde", "massa-sem-gluten|Esparguete"], ["Massa Penne Integral Rummo", "massa-integral|Penne ou macarrão"], ["Massa Esparguete Continente Bio", "massa-biologica|Esparguete"],
    ["Massa Ninhos com Ovos Continente", "massa-de-ovo|"], ["Massa Lasanha com Ovo Continente", "massa-para-lasanha|"], ["Noodles Camarão Indómie", "noodles|Instantâneos"], ["Massa Noodles de Ovo Blue Dragon", "noodles|Simples"],
    ["Massa Folhada Pasta do Dia", "massa-folhada|"], ["Massa Quebrada Pasta do Dia", "massa-quebrada|"], ["Massa Fresca para Pizza Pasta do Dia", "massa-de-pizza|"], ["Pasta Al Pesto Rosso Cook it Up! Continente", "massas-prontas|"],
    ["Massa Penne com Curgete e Tomate Bonduelle", "massas-prontas|"], ["Massa Esparguete à Bolonhesa Continente", "massas-prontas|"], ["Massa Macarrão com Molho de Queijo Continente", "massas-prontas|"], ["Massa Fusilli Parmesana Continente", "massas-prontas|"],
    ["Pão Brioche Fatiado de Massa Mãe Brioche Pasquier", "pao-de-forma-brioche|"], ["Pasta de Dentes Colgate Total", "pasta-dentes|"]]) assert.equal(r(nome).map((x) => `${x.produto_id}|${x.variante ?? ""}`).join(), certo, nome);
});
test("bebidas, latas, frescos e congelados: cada um no seu produto, e o congelado não se mistura com o fresco", async () => {
  const { reconhecerNome: r } = await import("../motor/regras.js");
  const ids = (n, frio) => r(n, frio).map((x) => x.produto_id).join();
  for (const [nome, certo] of [["Água sem Gás Luso", "agua-lisa"], ["Água com Gás Pedras", "agua-com-gas"], ["Água Tónica Schweppes", "agua-tonica"], ["Água de Coco", "agua-de-coco"], ["Água Caldas de Penacova sem Gás", "agua-lisa"], ["Cerveja com Álcool Super Bock", "cerveja"],
    ["Ice Tea de Pêssego", "ice-tea"], ["Feijão Encarnado Cozido Continente", "feijao-em-lata"], ["Feijão Encarnado Seco", "feijao-seco"], ["Lixívia Tradicional", "lixivia"], ["Leite Meio Gordo sem Lactose", "leite-sem-lactose"], ["Picanha", "picanha"], ["Farofa para Picanha", "farofa"],
    ["Vinagre de Vinho Branco", "vinagre"]]) assert.equal(ids(nome), certo, nome);
  assert.deepEqual([r("Polvo Limpo", true), r("Polvo Limpo", false)].map((x) => x[0].variante), ["Congelado", "Fresco"]);
  assert.equal(ids("Lulas Limpas", true), "lulas-congeladas");
});
test("lista de 02/01/2027: o que estava ligado ao produto errado, e o que a app não reconhecia", async () => {
  const { reconhecerNome: r, reconhecer } = await import("../motor/regras.js");
  const { combina } = await import("../motor/setores.js");
  const de = (n, frio) => r(n, frio).map((x) => `${x.produto_id}|${x.variante ?? ""}`).join();
  for (const [nome, certo] of [
    // Errados: pasta de dentes, chás, bombons, bolachas…
    ["Big Pasta Pot Bolonhesa Knorr", "massa-instantanea|"], ["Sandes Pasta de Atum", "sandes-e-wraps-prontos|"], ["Massa de Polir Fina", ""], ["Chã de Fora de Novilho", ""], ["Bombom de Bovino Alcatra", ""], ["Queijo de Vaca Curado Magro Marinhas", "queijo-curado|Vaca,queijo-light|Outros"],
    ["Caprichos de Porco Preto Marinado", ""], ["Costeleta da Coxa de Peru", "perna-de-peru|"], ["Massa Penne de Arroz Integral sem Glúten", "massa-sem-gluten|Outras"], ["Nachos Queijo Triângulos Pickers", ""], ["Empadão de Carne", ""], ["Cacete de Rabanadas", ""],
    ["Queijo Brie Fundido para Barrar", "queijo-fundido|"], ["Queijo Cottage Philadelphia", "queijo-cottage|"], ["Hambúrguer de Novilho", "hamburgueres-frescos|Novilho"],
    // Por ensinar.
    ["Queijo Flamengo sem Lactose Bola", "queijo-sem-lactose|Flamengo"], ["Queijo Gruyère Entremont", "queijo-gruyere|"], ["Queijo Blue Stilton", "queijo-azul|Azul"], ["Merendeira de Ovelha Amanteigada", "queijo-curado|Amanteigado"], ["Tábua Seleção 3 Queijos", "tabua-de-queijos|"],
    ["Ovos de Solo Classe S Continente", "ovos|S"], ["Ovos Cozidos Continente", "ovos-cozidos|"], ["Ovo de Chocolate Joy Kinder", "ovos-de-chocolate|"], ["Massinha Letras Milaneza", "massa|Para sopa"], ["Massa Linguine com Trufa", "massa-de-sabores|"],
    ["Preparado de Carne Picada de Frango", "carne-picada|Frango"], ["Asinhas de Frango Biológico", "asas-de-frango|"], ["Orelha de Porco", "miudos-de-porco|Orelha"], ["Picanha de Bovino Fatiada Congelada", "novilho-congelado|Picanha e maminha"], ["Coxas de Frango Congeladas", "frango-congelado|Pernas e coxas"],
    // "Seleção", "atração" e "proteção" acabam em "cão": não são comida para animais.
    ["Queijo Burrata de Búfala Continente Seleção", "queijo-burrata|"], ["Noodles Atração de Queijo Knorr", "noodles|Instantâneos"], ["Pasta de Dentes Proteção Diária", "pasta-dentes|"], ["Ração para Cão com Queijo", ""],
    // Livros, brinquedos e loiça ficam de fora.
    ["A Grande Caça aos Ovos - Bosque dos Ursinhos", ""], ["Caneca Ovo 400ml Amarela", ""], ["Funko - Figura Marvel - Ovo de Chocolate", ""], ["Quem Mexeu no Meu Queijo?", ""],
  ]) assert.equal(de(nome), certo, nome);
  assert.equal(de("Hambúrguer de Novilho", true), "hamburgueres-congelados|Vaca");
  assert.ok(reconhecer("https://www.auchan.pt/pt/padaria/croissants-producao-propria-un/123.html").some((x) => x.produto_id === "croissant"));
  assert.equal(combina("snacks", { id: "tabua-de-queijos", categoria: "laticinios-ovos" }), true);
  assert.equal(combina("snacks", { id: "queijo-curado", categoria: "laticinios-ovos" }), false);
});
test("todos os corredores do Continente (documento de 02/01/2027): enganos corrigidos e produtos ensinados", async () => {
  const { reconhecerNome: r, reconhecer, REGRAS } = await import("../motor/regras.js");
  const { readFileSync } = await import("node:fs");
  const de = (n, frio) => r(n, frio).map((x) => `${x.produto_id}|${x.variante ?? ""}`).join();
  for (const [nome, certo] of [
    // Estavam no produto errado.
    ["Posta de Garoupa Congelada", "garoupa|Congelado"], ["Óleo de Barba Original Bulldog", "aftershave|"], ["Óleo Suave Aloe Vera Johnsons Baby", "creme-muda-fraldas|"], ["Anchovas com Azeite Virgem Extra", "conservas-de-peixe|Anchovas"],
    ["Bacalhau em Azeite e Alho Bom Petisco", "conservas-de-peixe|Outras"], ["Ovas de Pescada Cozidas", "ovas|Frescas ou cozidas"], ["Bloco Estilo Grego Violife", "queijo-vegetal|"], ["Limpa Vidros Auto Boost", "limpeza-do-carro|"],
    ["Pistácio Dunkin", "bolas-de-berlim|"], ["Cápsulas de Café Cappuccino Starbucks", "capsulas-de-outras-bebidas|"], ["Mexilhão à Marinheira Minerva", "conservas-de-peixe|Mexilhão"],
    // Ensinados.
    ["Fio Dentário com Cera", "fio-dentario|Fio dentário"], ["Fraldas Sensitive T0", "fraldas|T0"], ["Kombucha Gengibre", "kombucha|"], ["Preservativos Natural", "preservativos|"], ["Pilhas Alcalinas AAA", "pilhas|AAA"], ["Inseticida Spray Extra", "inseticida|Spray"],
    ["Mochi Morango", "mochi|"], ["Brioche", "brioche|"],
    // "Coração", "hidratação" e "Cola Cao" não são comida para cão.
    ["Champô Hidratação Intensa", "champo|"],
    // Livros, lâmpadas e aparelhos ficam de fora.
    ["Lâmpada LED E27", ""], ["Livro O Bolo da Avó", ""], ["Ração Cão Adulto", ""],
  ]) assert.equal(de(nome), certo, nome);
  assert.ok(r("Bebida de Chocolate Solúvel Cola Cao").length);
  // "Pingo Doce" é a marca, não é doce.
  assert.equal(reconhecer("https://www.pingodoce.pt/home/produtos/mercearia/frutos-secos/caju-natural-pingo-doce-958429.html").map((x) => x.produto_id).join(), "caju-natural");
  // Uma alternativa vazia na lista do que não serve apanhava tudo, e o produto nunca se reconhecia.
  for (const [id, [, sim, nao]] of Object.entries(REGRAS)) for (const x of [sim, nao]) assert.ok(!x || !/\|\||\(\||^\||[^\\]\|$/.test(x), `${id}: ${x}`);
  // Cada variante e cada produto novo do catálogo tem regra.
  const db = JSON.parse(readFileSync(new URL("../data/db.json", import.meta.url)));
  for (const id of db.novidades.at(-1).produtos) assert.ok(REGRAS[id], id);
});
test("ligações erradas que a app fez saem sozinhas; as certas ficam", async () => {
  const { ligacaoErrada } = await import("../app/artigos-continente.js");
  const o = (produto_id, nome, id = "auto-continente-1-x") => ({ id, produto_id, nome });
  assert.equal(ligacaoErrada(o("pasta-dentes", "Big Pasta Pot Bolonhesa Knorr")), true);
  assert.equal(ligacaoErrada(o("pasta-dentes", "Pasta de Dentes Colgate Total")), false);
  assert.equal(ligacaoErrada(o("hamburgueres-congelados", "Hambúrguer de Novilho"), "talho"), true);
  assert.equal(ligacaoErrada(o("hamburgueres-congelados", "Hambúrguer de Novilho"), "congelados"), false);
  for (const [p, mau, bom] of [["oleo", "Óleo de Barba King C.", "Óleo Alimentar Fula"], ["detergente-roupa", "Filetes Garoupa", "Detergente Roupa Líquido"], ["azeite-virgem-extra", "Anchovas em Azeite Virgem Extra", "Azeite Virgem Extra Gallo"], ["bananas", "Banana Slipt Dunkin", "Banana da Madeira"],
    ["limpa-vidros", "Limpa Vidros Auto Boost", "Limpa Vidros Spray"], ["pescada", "Ovas de Pescada", "Pescada do Cabo"]]) assert.deepEqual([ligacaoErrada(o(p, mau)), ligacaoErrada(o(p, bom))], [true, false], p);
  assert.equal(ligacaoErrada(o("pasta-dentes", "Big Pasta Pot", "a-mao-1")), false); // o que a pessoa escreveu não se mexe
});
test("regras novas: os artigos já trazidos do Continente contam nos produtos deles, sem se guardarem outra vez", async () => {
  const { ofertasDosArtigos, produtosDoArtigo } = await import("../motor/ofertas-lidas.js");
  const { readFileSync } = await import("node:fs");
  const produtos = new Map(JSON.parse(readFileSync(new URL("../data/db.json", import.meta.url))).produtos.map((p) => [p.id, p]));
  const a = (id, nome, preco_normal, embalagem, mais) => ({ loja: "continente", id, nome, marca: "", preco_normal, preco_imediato: null, embalagem, a_peso: false, url: `https://www.continente.pt/produto/${nome.toLowerCase().replace(/ /g, "-")}-${id}.html`, lido: "2027-01-02", ...mais });
  const artigos = [a("1", "Queijo de Ovelha Barrado Serramonte", 21.99, { peso_kg: 1 }), a("2", "Queijo de Cabra Fatiado Continente", 2.19, { peso_kg: 0.15 }), a("3", "Arroz Agulha", 1, { peso_kg: 1 }),
    a("4", "Queijo de Mistura Sem Tamanho", 5, { unidades: 1 }), a("5", "Alface Lisa", 2, { peso_kg: 1 }, { a_peso: true, peca: 0.25 })];
  const r = ofertasDosArtigos(artigos, new Map(artigos.map((x) => [x.id, produtosDoArtigo(x)])), produtos).filter((o) => ["queijo-curado", "queijo-fatiado"].includes(o.produto_id) || o.nome === "Alface Lisa");
  assert.deepEqual(r.map((o) => [o.id, o.variante, o.preco_normal, o.data]), [["auto-continente-1-queijo-curado", "Ovelha", 21.99, "2027-01-02"], ["auto-continente-2-queijo-fatiado", "Cabra", 2.19, "2027-01-02"], ["auto-continente-5-alface", r[2]?.variante, 0.5, "2027-01-02"]]);
});

test("histórico: numa página inteira só fica registo novo quando o preço muda", async () => {
  const { gravarOferta } = await import("../app/estado.js");
  const e = { db: { ofertas: [], historico: [] } };
  const o = (data, preco_normal) => ({ id: "x", loja: "continente", produto_id: "q", variante: null, data, preco_normal, preco_imediato: null, retorno_cartao: 0, embalagem: { peso_kg: 0.2 } });
  for (const [d, p] of [["2027-01-01", 2], ["2027-01-02", 2], ["2027-01-03", 1.8], ["2027-01-04", 2]]) gravarOferta(e, o(d, p), { soSeMudou: true });
  assert.deepEqual(e.db.historico.map((h) => h.data), ["2027-01-01", "2027-01-03", "2027-01-04"]);
  assert.equal(e.db.ofertas[0].data, "2027-01-04"); // a data do preço atualiza-se sempre
});

test("página com tudo o que tem 'queijo': cada artigo na sua categoria", async () => {
  const { setorDe } = await import("../motor/setores.js");
  const { reconhecerNome } = await import("../motor/regras.js");
  for (const [nome, setor, categoria, por] of [["Queijo Flamengo Fatiado", "queijos"], ["Taça para Queijo Ralado", "casa"], ["Ralador de Queijo Inox", "casa"], ["Batatas Fritas Sabor Queijo", "snacks"], ["Snack para Gato com Queijo", "animais"],
    ["Pizza 4 Queijos", "refeicoes"], ["Pão de Queijo", "padaria"], ["Tábua de Queijos", "queijos", null, "kg"], ["Tábua de Queijos com Facas", "casa"], ["Xis", "casa", "Casa, Bricolage e Jardim/Cozinha"], ["Xis", "queijos", "Laticínios e Ovos/Queijos"]])
    assert.equal(setorDe({ nome, categoria, por_medida: por && { valor: 1, por } }), setor, nome);
  for (const n of ["Snack para Gato com Creme de Queijo"]) assert.deepEqual(reconhecerNome(n), [], n);
});

test("códigos de barras do Continente: só os do mesmo artigo de marca no Auchan", async () => {
  const { codigosIguais } = await import("../motor/codigos-iguais.js");
  const a = (loja, id, nome, marca, peso_kg, codigo = null) => ({ loja, id, nome, marca, preco_normal: 2, preco_imediato: null, embalagem: { peso_kg }, a_peso: false, codigo });
  const auchan = [a("auchan", "1", "BOLACHA ENSAIOLA CHOCOLATE 200G", "ENSAIOLA", 0.2, "111"), a("auchan", "2", "BOLACHA ENSAIOLA BAUNILHA 200G", "ENSAIOLA", 0.2, "222"), a("auchan", "3", "ARROZ AGULHA AUCHAN 1KG", "AUCHAN", 1, "333"),
    a("auchan", "4", "MASSA TESTINA ESPIRAL 500G", "TESTINA", 0.5, "444"), a("auchan", "5", "MASSA TESTINA ESPIRAL 500G", "TESTINA", 0.5, "555")];
  const r = codigosIguais([a("continente", "c1", "Bolacha Chocolate Ensaiola", "Ensaiola", 0.2), a("continente", "c2", "Bolacha Chocolate Ensaiola", "Ensaiola", 0.4), a("continente", "c3", "Bolacha Morango Ensaiola", "Ensaiola", 0.2),
    a("continente", "c4", "Arroz Agulha Continente", "Continente", 1), a("continente", "c5", "Massa Espiral Testina", "Testina", 0.5)], auchan);
  assert.deepEqual([...r.codigos], [["c1", "111"]]); // outro tamanho, outro sabor, marca própria ou dois códigos: nenhum
});

test("todos os produtos do catálogo se sabem comparar: o papel de alumínio, em metros, parava as contas todas (02/01/2027)", async () => {
  const { escolher, ofertasDe } = await import("../motor/ofertas-lidas.js");
  const { readFileSync } = await import("node:fs");
  const produtos = new Map(JSON.parse(readFileSync(new URL("../data/db.json", import.meta.url))).produtos.map((p) => [p.id, p]));
  const embalagem = { peso_kg: 1, volume_l: 1, doses: 20, rolos: 6, metros: 20, unidades: 4 };
  for (const p of produtos.values()) {
    const variante = p.id === "agua-lisa" ? null : p.variantes[0] ?? null;
    const o = ofertasDe({ loja: "continente", id: "1", nome: p.nome, preco: 2, preco_normal: null }, [{ produto_id: p.id, variante }], produtos, "2027-01-02", { embalagem, a_peso: false, garrafa: null });
    if (!o.length) continue;
    assert.equal(escolher(o, produtos).ofertas.length, 1, p.id);
    const v = escolherVencedor({ produto_id: p.id, variante: o[0].variante, quantidade: 1, unidade: p.metrica }, p, o);
    assert.equal(v.metrica, p.metrica, p.id);
  }
});
