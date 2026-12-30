import { cent, euros, soma } from "./util.js";
import { escolherVencedor, ilusaoEntreLojas, textoPrecoUnitario } from "./ofertas.js";
import { cupaoValido, custoPor, otimizarDescontos } from "./descontos.js";
import { carteira, pagarCom } from "./cartoes.js";

const SEM_DESCONTOS = { id: "sem-descontos", num_cartoes: 1 };

/** Último dia de um desconto que dura `dias` a contar do carregamento (ex.: Continente Carrega). */
export function fimDoCarregamento({ carregado_em, dias }) {
  if (!carregado_em) return null;
  const d = new Date(`${carregado_em}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}
/** Descontos sem prazo contam sempre; os de carregamento só entre o dia em que se carregou e o último dia. */
const dentroDoPrazo = (d, hoje) => d.dias == null || (!!d.carregado_em && d.carregado_em <= hoje && hoje <= fimDoCarregamento(d));

export function perfilAtivo(db, loja, hoje) {
  const id = db.definicoes?.perfis_ativos?.[loja];
  if (!id) return SEM_DESCONTOS;
  const perfil = db.perfis?.find((p) => p.id === id && (!p.loja || p.loja === loja));
  if (!perfil) throw new Error(`Perfil "${id}" não existe para a loja "${loja}"`);
  const percentagens = perfil.camada_c?.percentagens;
  if (!hoje || !percentagens) return perfil;
  return { ...perfil, camada_c: { ...perfil.camada_c, percentagens: percentagens.filter((d) => dentroDoPrazo(d, hoje)) } };
}

function obterProduto(db, item) {
  const produto = db.produtos.find((p) => p.id === item.produto_id);
  if (!produto) throw new Error(`Produto desconhecido: ${item.produto_id}`);
  return produto;
}

/** Contas internas (cêntimos) de um cabaz numa loja. */
function calcularInterno(db, loja, itens, hoje, cartoes = carteira(db, hoje)) {
  const criterio = db.definicoes?.criterio_comparacao ?? "com_combustivel";
  const perfil = { ...perfilAtivo(db, loja, hoje), cartoes };
  const cupoes = (db.cupoes ?? []).filter((c) => cupaoValido(c, loja, hoje));
  const ofertas = (db.ofertas ?? []).filter((o) => o.loja === loja);
  // Cupões de produto/categoria podem mudar o vencedor. Parte-se de todos e retiram-se
  // os que afinal não são aplicados (mínimo não atingido, preteridos por outro melhor).
  let assumidos = cupoes.filter((c) => c.ambito !== "loja_inteira");
  let linhas, em_falta, r;
  for (;;) {
    linhas = [];
    em_falta = [];
    for (const item of itens) {
      const linha = escolherVencedor(item, obterProduto(db, item), ofertas, assumidos);
      if (linha) linhas.push(linha);
      else em_falta.push(item);
    }
    r = otimizarDescontos(linhas.flatMap((l) => l.grupos), cupoes, perfil, criterio);
    const usados = assumidos.filter((c) => r.cupoes.includes(c.id));
    if (usados.length === assumidos.length) break;
    assumidos = usados;
  }
  const taxa_entrega = linhas.length ? cent(db.definicoes?.lojas?.[loja]?.taxa_entrega) : 0;
  const pagoTaxa = pagarCom(perfil.pagamento?.loja, taxa_entrega, r.cartoes).map((x) => ({ uso: "loja", ...x }));
  const cashbackTaxa = soma(pagoTaxa, (x) => x.cashback);
  const teto = db.definicoes?.lojas?.[loja]?.teto_compras;
  return { ...r, loja, linhas, em_falta, taxa_entrega,
    pagamentos: [...r.taloes.flatMap((t) => t.pagamentos), ...pagoTaxa],
    pre_pagos: r.taloes.flatMap((t) => t.pre_pagos),
    caixa: r.caixa + taxa_entrega, cashback: r.cashback + cashbackTaxa,
    liquido: r.liquido + taxa_entrega - cashbackTaxa,
    liquido_total: r.liquido_total + taxa_entrega - cashbackTaxa,
    excesso_teto: teto == null ? 0 : Math.max(0, r.valor_compras - cent(teto)) };
}

const totais = (r) => ({
  valor_compras: euros(r.valor_compras), valor_elegivel: euros(r.elegivel), valor_caixa: euros(r.caixa),
  cashback: euros(r.cashback), retorno_loja: euros(r.retorno_loja),
  retorno_combustivel: euros(r.retorno_combustivel), custo_liquido: euros(r.liquido),
  custo_liquido_total: euros(r.liquido_total),
});

/** Junta por chave as parcelas dos vários talões. */
function juntar(lista, chave, campos) {
  const m = new Map();
  for (const x of lista) {
    const k = chave(x);
    if (!m.has(k)) m.set(k, { ...x });
    else for (const c of campos) m.get(k)[c] += x[c];
  }
  return [...m.values()].map((x) => ({ ...x, ...Object.fromEntries(campos.map((c) => [c, euros(x[c])])) }));
}

function apresentar(r, entreLojas = new Map(), divisao = false) {
  const avisos = r.linhas.flatMap((l) => [...l.avisos, entreLojas.get(l)].filter(Boolean));
  if (r.excesso_teto) {
    avisos.push({ tipo: "acima_do_teto", excesso: euros(r.excesso_teto),
      mensagem: divisao ? "Passa do que querias gastar aqui, porque o resto não compensava noutra loja. São mais"
        : "A lista toda passa do que queres gastar aqui. São mais" });
  }
  return {
    loja: r.loja, completo: r.em_falta.length === 0, em_falta: r.em_falta, ...totais(r),
    pagamentos: juntar(r.pagamentos, (x) => `${x.uso}|${x.cartao_id}`, ["valor", "cashback"]),
    pre_pagos: juntar(r.pre_pagos, (x) => x.id, ["saldo"]),
    taxa_entrega: euros(r.taxa_entrega), cupoes_aplicados: r.cupoes, avisos,
    linhas: r.linhas.map((l) => ({
      produto_id: l.produto.id, variante: l.item.variante ?? null, categoria: l.produto.categoria,
      oferta_id: l.oferta.id, nome: l.oferta.nome, marca: l.oferta.marca ?? null,
      embalagens: l.embalagens, valor: euros(l.valor), metrica: l.metrica,
      precos_unitarios: l.precos_unitarios, texto_preco_unitario: textoPrecoUnitario(l),
    })),
    taloes: r.taloes.map((t, i) => {
      const artigos = new Map();
      for (const g of t.grupos) {
        const a = artigos.get(g.oferta) ??
          { produto_id: g.produto.id, variante: g.oferta.variante ?? null, oferta_id: g.oferta.id, embalagens: 0 };
        a.embalagens += g.unidades;
        artigos.set(g.oferta, a);
      }
      return { nome: `Talão ${i + 1}`, ...totais(t), cupoes_aplicados: t.cupoes,
        patamares: t.patamares.map((p) => ({ id: p.id, blocos: p.blocos, retorno_loja: euros(p.loja),
          retorno_combustivel: euros(p.combustivel) })), artigos: [...artigos.values()] };
    }),
  };
}

const MAX_TROCAS = 60;

/** Valores (cêntimos) a que compensa encher uma loja: os patamares dos seus cartões e o valor a gastar lá. */
function metas(db, loja) {
  const perfil = perfilAtivo(db, loja);
  const teto = db.definicoes?.lojas?.[loja]?.teto_compras;
  const valores = teto == null ? [] : [cent(teto)];
  for (const p of perfil.camada_c?.patamares ?? []) {
    if (p.ativo === false || p.max_por_cartao == null) continue;
    for (let n = 1; n <= (perfil.num_cartoes ?? 1); n++) valores.push(Math.round((cent(limiteDoBonus(perfil, p)) * n) / (perfil.num_cartoes ?? 1)));
  }
  return [...new Set(valores)].filter((v) => v > 0);
}
/** Até que compras (euros) uma promoção com máximo por cartão ainda dá bónus, somando os cartões. */
export function limiteDoBonus(perfil, p) {
  const bloco = p.retorno_loja + p.retorno_combustivel;
  if (p.max_por_cartao == null || !(bloco > 0)) return null;
  return p.limiar * Math.max(1, Math.floor(p.max_por_cartao / bloco + 1e-9)) * (perfil.num_cartoes ?? 1);
}

const hojeLocal = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Lisbon" });

export const calcularLoja = (db, loja, itens, { hoje = hojeLocal() } = {}) =>
  apresentar(calcularInterno(db, loja, itens, hoje));

/**
 * Comparativo do cabaz completo em cada loja e, à parte, a melhor divisão entre lojas.
 * A divisão é uma pesquisa local a partir de vários pontos: ótima ou muito próxima disso.
 */
export function calcularOrcamento(db, itens, { hoje = hojeLocal() } = {}) {
  const def = db.definicoes ?? {};
  const criterio = def.criterio_comparacao ?? "com_combustivel";
  const lojas = db.lojas.map((l) => l.id);
  const cache = new Map();
  const calc = (loja, indices) => {
    const chave = `${loja}|${indices.join()}`;
    if (!cache.has(chave)) cache.set(chave, calcularInterno(db, loja, indices.map((i) => itens[i]), hoje));
    return cache.get(chave);
  };
  // Teto rígido: ultrapassá-lo é sempre pior do que qualquer diferença de preço.
  const custo = (r) => custoPor(criterio, r) +
    (def.lojas?.[r.loja]?.teto_rigido ? r.excesso_teto * 1e6 : 0);

  const completas = lojas.map((l) => calc(l, itens.map((_, i) => i)));
  const disponivel = itens.map((_, i) => lojas.filter((l) => !calc(l, [i]).em_falta.length));
  const possiveis = itens.map((_, i) => i).filter((i) => disponivel[i].length);
  const impossiveis = itens.filter((_, i) => !disponivel[i].length);
  const unica = completas.filter((r) => r.linhas.length && r.linhas.length === possiveis.length)
    .sort((a, b) => custo(a) - custo(b))[0] ?? null;

  const daLoja = (plano, l) => possiveis.filter((i) => plano[i] === l);
  const custoPlano = (plano) => soma(lojas, (l) => custo(calc(l, daLoja(plano, l))));
  const maisBarata = (i) => disponivel[i].toSorted((a, b) => custo(calc(a, [i])) - custo(calc(b, [i])))[0];
  const base = itens.map((_, i) => maisBarata(i));
  // Pontos de partida: cada artigo na loja onde é mais barato; tudo numa loja; e encher uma loja,
  // com os artigos onde ela ganha mais, até cada patamar ou até ao valor que se quer lá gastar.
  const encher = (l) => {
    const compras = (loja, i) => calc(loja, [i]).valor_compras;
    const vantagem = (i) => {
      const outras = disponivel[i].filter((x) => x !== l).map((x) => compras(x, i));
      return outras.length ? compras(l, i) / Math.max(1, Math.min(...outras)) : 0;
    };
    const ordem = possiveis.filter((i) => disponivel[i].includes(l)).map((i) => [i, vantagem(i)]).sort((a, b) => a[1] - b[1]).map(([i]) => i);
    return metas(db, l).flatMap((meta) => {
      const plano = base.map((b, i) => (b === l ? disponivel[i].filter((x) => x !== l)
        .toSorted((a, c) => compras(a, i) - compras(c, i))[0] ?? l : b));
      let total = 0;
      const planos = [];
      for (const i of ordem) {
        if (total >= meta) break;
        if (total + compras(l, i) > meta) planos.push([...plano]); // a última que ainda não passa
        plano[i] = l;
        total += compras(l, i);
      }
      return [...planos.slice(-1), plano];
    });
  };
  const partidas = [base, ...lojas.map((l) => base.map((b, i) => (disponivel[i].includes(l) ? l : b)))];
  const cheias = lojas.flatMap(encher).map((p) => [p, custoPlano(p)]).sort((a, b) => a[1] - b[1]).slice(0, 1).map(([p]) => p);
  let melhor = null;
  const tentar = (plano, valor, mudancas) => {
    const novo = [...plano];
    for (const [i, l] of mudancas) novo[i] = l;
    let v = valor;
    for (const l of new Set(mudancas.flatMap(([i, x]) => [x, plano[i]]))) v += custo(calc(l, daLoja(novo, l))) - custo(calc(l, daLoja(plano, l)));
    return v < valor ? { plano: novo, valor: v } : null;
  };
  /** Muda um artigo de cada vez, enquanto baixar o custo. */
  const descer = (atual) => {
    for (let melhorou = true; melhorou;) {
      melhorou = false;
      for (const i of possiveis) {
        for (const l of disponivel[i]) {
          const r = l !== atual.plano[i] && tentar(atual.plano, atual.valor, [[i, l]]);
          if (r) { atual = r; melhorou = true; }
        }
      }
    }
    return atual;
  };
  for (const plano of [...partidas, ...cheias]) {
    const r = descer({ plano, valor: custoPlano(plano) });
    if (!melhor || r.valor < melhor.valor) melhor = r;
  }
  // Trocas de dois artigos entre lojas: acertam um patamar sem o perder a meio. Limitadas para ser rápido.
  let tentativas = MAX_TROCAS;
  procurar: for (let melhorou = true; melhorou;) {
    melhorou = false;
    for (const i of possiveis) {
      for (const j of possiveis) {
        const [a, b] = [melhor.plano[i], melhor.plano[j]];
        if (j <= i || a === b || !disponivel[i].includes(b) || !disponivel[j].includes(a)) continue;
        if (tentativas-- <= 0) break procurar;
        const r = tentar(melhor.plano, melhor.valor, [[i, b], [j, a]]);
        if (r) { melhor = descer(r); melhorou = true; }
      }
    }
  }

  // O limite mensal de um cartão é um só: a segunda loja recebe o que sobrou da primeira.
  let cartoes = carteira(db, hoje);
  const partes = lojas.filter((l) => daLoja(melhor.plano, l).length).map((l) => {
    const r = calcularInterno(db, l, daLoja(melhor.plano, l).map((i) => itens[i]), hoje, cartoes);
    cartoes = r.cartoes;
    return r;
  });
  const nomeLoja = (id) => db.lojas.find((l) => l.id === id).nome;
  const entreLojas = new Map(itens.flatMap((item) =>
    [...ilusaoEntreLojas(completas.flatMap((r) => r.linhas.filter((l) => l.item === item)), nomeLoja)]));
  const poupanca = unica ? custo(unica) - soma(partes, custo) : null;
  const dividir = partes.length > 1 &&
    (poupanca === null || (poupanca > 0 && poupanca >= cent(def.poupanca_minima_dividir)));
  const escolhidas = dividir ? partes : unica ? [unica] : partes;
  const resumo = (rs) => ({
    valor_caixa: euros(soma(rs, (r) => r.caixa)), custo_liquido: euros(soma(rs, (r) => r.liquido)),
    custo_liquido_total: euros(soma(rs, (r) => r.liquido_total)),
  });
  return {
    criterio, sem_preco: impossiveis,
    lojas: completas.map((r) => apresentar(r, entreLojas)),
    melhor_loja_unica: unica?.loja ?? null,
    divisao: { ...resumo(partes), lojas: partes.map((r) => apresentar(r, undefined, true)),
      // Diferença real em euros, sem a penalização interna do teto rígido.
      poupanca: unica ? euros(custoPor(criterio, unica) - soma(partes, (r) => custoPor(criterio, r))) : null },
    recomendacao: { dividir, ...resumo(escolhidas), lojas: escolhidas.map((r) => r.loja) },
  };
}
