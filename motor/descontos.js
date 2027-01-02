import { cent, pct, soma, repartir } from "./util.js";
import { cupaoAbrange } from "./ofertas.js";
import { dividirComPresos, dividirTaloes, retornoPatamar } from "./taloes.js";
import { pagarCom } from "./cartoes.js";

const MAX_COMBINACOES = 4096;
const ORDEM_AMBITO = { produto_especifico: 0, categoria: 1, loja_inteira: 2 };
const ativo = (x) => x.ativo !== false;

/** Cupão ativo, desta loja e dentro das datas (o próprio dia ainda conta). `hoje`: AAAA-MM-DD. */
export const cupaoValido = (c, loja, hoje) =>
  ativo(c) && c.loja === loja && (!c.desde || c.desde <= hoje) && (!c.validade || c.validade >= hoje);

export const custoPor = (criterio, r) =>
  criterio === "caixa" ? r.caixa : criterio === "sem_combustivel" ? r.liquido : r.liquido_total;

/** Dois cupões colidem se algum não acumula e ambos tocam no mesmo artigo. */
const colidem = (a, b, grupos) => (!a.acumula || !b.acumula) &&
  grupos.some((g) => cupaoAbrange(a, g.produto, g.oferta) && cupaoAbrange(b, g.produto, g.oferta));

/** Contas de um talão. Devolve null se a combinação de cupões não for permitida. */
export function calcularTalao(grupos, cupoes, perfil, fixos = {}, cartoes = new Map()) {
  const resto = grupos.map((g) => g.valor);
  const elegivelGrupo = (i) => !grupos[i].produto.excluido_campanha;
  const abrangidos = new Map();
  for (let i = 0; i < cupoes.length; i++) {
    const c = cupoes[i];
    const idx = grupos.flatMap((g, j) => (cupaoAbrange(c, g.produto, g.oferta) ? [j] : []));
    const base = soma(idx.filter(elegivelGrupo), (j) => grupos[j].valor);
    if (!idx.length || base < cent(c.minimo_compra)) return null;
    for (let j = 0; j < i; j++) if (colidem(c, cupoes[j], grupos)) return null;
    abrangidos.set(c, idx);
  }
  const descontar = (idx, valor) => repartir(valor, idx.map((j) => resto[j]))
    .forEach((d, k) => { resto[idx[k]] -= d; });
  // Cada desconto, um por um: a soma dos preços menos as parcelas dá sempre o custo final, ao cêntimo.
  const parcelas = [];
  const parcela = (id, tipo, nome, valor) => { if (valor) parcelas.push({ id, tipo, nome: nome ?? null, valor }); };
  const valorSobre = (c, idx) => {
    const base = soma(idx, (j) => resto[j]);
    return c.tipo.startsWith("percentagem") ? pct(base, c.valor) : cent(c.valor);
  };

  // 1. Descontos imediatos: baixam o Valor de Caixa e o valor elegível.
  const ordenados = [...cupoes].sort((a, b) => ORDEM_AMBITO[a.ambito] - ORDEM_AMBITO[b.ambito]);
  for (const c of ordenados.filter((x) => x.tipo.endsWith("_imediato"))) {
    const idx = abrangidos.get(c);
    const antes = soma(resto);
    descontar(idx, valorSobre(c, idx));
    parcela(c.id, "cupao", c.nome, antes - soma(resto));
  }
  const camadaA = (perfil.camada_a ?? []).filter(ativo);
  const idxElegiveis = grupos.map((_, i) => i).filter(elegivelGrupo);
  const consumirFixo = (d, disponivel) => {
    const usado = Math.min(fixos[d.id] ?? cent(d.valor), disponivel);
    fixos[d.id] = (fixos[d.id] ?? cent(d.valor)) - usado; // um vale só se gasta uma vez por loja
    return usado;
  };
  for (const d of camadaA.filter((x) => x.reduz_elegivel)) {
    const base = soma(idxElegiveis, (j) => resto[j]);
    const antes = soma(resto);
    descontar(idxElegiveis, d.modo === "percentagem" ? pct(base, d.valor) : consumirFixo(d, base));
    parcela(d.id, "caixa", d.nome, antes - soma(resto));
  }
  const elegivel = soma(idxElegiveis, (j) => resto[j]);
  const valor_compras = soma(resto);

  // 2. Meios de pagamento (vales, depois cartão presente): baixam só o Valor de Caixa.
  let caixa = valor_compras;
  const pagamento = camadaA.filter((x) => !x.reduz_elegivel);
  for (const d of pagamento.filter((x) => x.modo === "valor")) {
    const usado = consumirFixo(d, caixa);
    caixa -= usado;
    parcela(d.id, "caixa", d.nome, usado);
  }
  const pre_pagos = [];
  let prePago = 0; // quanto custou o saldo comprado com desconto (ex.: 180€ por 200€ em cartões ACP)
  for (const d of pagamento.filter((x) => x.modo === "percentagem")) {
    // `valor_maximo`: saldo comprado com desconto (ex.: 200€ em cartões ACP); o resto paga-se sem ele.
    let coberto = caixa;
    if (d.valor_maximo != null) {
      const disponivel = fixos[d.id] ?? cent(d.valor_maximo);
      coberto = Math.min(caixa, disponivel);
      fixos[d.id] = disponivel - coberto;
    }
    caixa -= pct(coberto, d.valor);
    parcela(d.id, "caixa", d.nome, pct(coberto, d.valor));
    prePago += coberto - pct(coberto, d.valor);
    if (coberto > 0) pre_pagos.push({ id: d.id, nome: d.nome, saldo: coberto });
  }

  // 3. Cashback: sempre sobre o que se paga de facto com cada cartão, na compra do cartão
  // presente e na caixa da loja.
  const naLoja = Math.max(0, caixa - prePago);
  const pagamentos = [["cartao_presente", caixa - naLoja], ["loja", naLoja]]
    .flatMap(([uso, valor]) => pagarCom(perfil.pagamento?.[uso], valor, cartoes).map((x) => ({ uso, ...x })));
  const cashback = soma(pagamentos, (x) => x.cashback);
  parcela("cashback", "cashback", null, cashback);

  // 4. Saldo em loja e combustível.
  let retorno_loja = soma(grupos, (g) => g.retorno);
  parcela("artigos", "artigos", null, retorno_loja);
  for (const c of ordenados.filter((x) => x.tipo.endsWith("_cartao"))) {
    const r = valorSobre(c, abrangidos.get(c));
    retorno_loja += r;
    parcela(c.id, "cupao_cartao", c.nome, r);
  }
  for (const p of (perfil.camada_c?.percentagens ?? []).filter(ativo)) {
    const r = p.max_por_cartao == null ? pct(elegivel, p.valor) : Math.min(pct(elegivel, p.valor), cent(p.max_por_cartao));
    retorno_loja += r;
    parcela(p.id, "loja", p.nome, r);
  }
  let retorno_combustivel = 0;
  const patamares = (perfil.camada_c?.patamares ?? []).filter(ativo).map((p) => {
    const r = retornoPatamar(p, elegivel);
    retorno_loja += r.loja;
    retorno_combustivel += r.combustivel;
    parcela(p.id, "loja", p.nome, r.loja);
    parcela(p.id, "combustivel", p.nome, r.combustivel);
    return { id: p.id, ...r };
  });
  const liquido = caixa - cashback - retorno_loja;
  return { grupos, cupoes: cupoes.map((c) => c.id), resto, sem_descontos: soma(grupos, (g) => g.valor), parcelas, valor_compras, elegivel, caixa, cashback,
    retorno_loja, retorno_combustivel, liquido, liquido_total: liquido - retorno_combustivel, patamares, pagamentos, pre_pagos };
}

const CAMPOS = ["sem_descontos", "valor_compras", "elegivel", "caixa", "cashback", "retorno_loja", "retorno_combustivel",
  "liquido", "liquido_total"];

function avaliar(taloes, atribuicao, cupoes, perfil) {
  const fixos = {};
  // Cópia: cada hipótese testada parte do mesmo cashback disponível.
  const cartoes = new Map([...(perfil.cartoes ?? [])].map(([id, c]) => [id, { ...c }]));
  const resultado = { taloes: [], cartoes };
  for (let t = 0; t < taloes.length; t++) {
    const r = calcularTalao(taloes[t], cupoes.filter((_, i) => atribuicao[i] === t + 1), perfil, fixos, cartoes);
    if (!r) return null;
    resultado.taloes.push(r);
  }
  for (const campo of CAMPOS) resultado[campo] = soma(resultado.taloes, (t) => t[campo]);
  resultado.cupoes = resultado.taloes.flatMap((t) => t.cupoes);
  return resultado;
}

/** Melhor uso dos cupões (cada um é gasto num só talão). Exaustivo; só com muitos cupões é aproximado. */
function melhorAtribuicao(taloes, cupoes, perfil, criterio) {
  const opcoes = taloes.length + 1;
  let atribuicao = cupoes.map(() => 0);
  let melhor = avaliar(taloes, atribuicao, cupoes, perfil);
  const tentar = (a) => {
    const r = avaliar(taloes, a, cupoes, perfil);
    if (!r || custoPor(criterio, r) >= custoPor(criterio, melhor)) return false;
    melhor = r;
    atribuicao = a;
    return true;
  };
  const total = opcoes ** cupoes.length;
  if (total <= MAX_COMBINACOES) {
    for (let n = 1; n < total; n++) {
      let x = n;
      tentar(cupoes.map(() => { const d = x % opcoes; x = Math.floor(x / opcoes); return d; }));
    }
    return melhor;
  }
  let melhorou = true;
  while (melhorou) {
    melhorou = false;
    for (let i = 0; i < cupoes.length; i++) {
      for (let o = 0; o < opcoes; o++) {
        if (o === atribuicao[i]) continue;
        const a = atribuicao.with(i, o);
        // Ao ativar um cupão, retirar do mesmo talão os que colidem com ele.
        if (o) cupoes.forEach((c, j) => {
          if (j !== i && a[j] === o && colidem(c, cupoes[i], taloes[o - 1])) a[j] = 0;
        });
        if (tentar(a)) melhorou = true;
      }
    }
  }
  return melhor;
}

/** Descontos que não acumulam com cupões de loja inteira (ex.: Carrega 10% vs. cupão 15%). */
function semNaoAcumulaveis(perfil) {
  const filtrar = (l) => (l ?? []).filter((d) => d.acumula_com_cupoes !== false);
  return { ...perfil, camada_a: filtrar(perfil.camada_a),
    camada_c: { ...perfil.camada_c, percentagens: filtrar(perfil.camada_c?.percentagens) } };
}

/** Dos descontos com o mesmo `grupo_exclusivo` só um conta: devolve um perfil por cada escolha possível. */
function alternativasExclusivas(perfil) {
  const camadas = [perfil.camada_a ?? [], perfil.camada_c?.percentagens ?? []];
  const grupos = new Map();
  for (const d of camadas.flat().filter((x) => ativo(x) && x.grupo_exclusivo)) {
    grupos.set(d.grupo_exclusivo, [...(grupos.get(d.grupo_exclusivo) ?? []), d]);
  }
  let escolhas = [[]];
  for (const g of grupos.values()) escolhas = escolhas.flatMap((e) => g.map((d) => [...e, d]));
  return escolhas.map((e) => {
    const [a, c] = camadas.map((l) => l.filter((d) => !d.grupo_exclusivo || e.includes(d)));
    return { ...perfil, camada_a: a, camada_c: { ...perfil.camada_c, percentagens: c } };
  });
}

/** Escolhe em conjunto a divisão de talões e os cupões com menor custo. */
export function otimizarDescontos(grupos, cupoes, perfil, criterio) {
  const relevantes = cupoes.filter((c) => grupos.some((g) => cupaoAbrange(c, g.produto, g.oferta)));
  const cenarios = alternativasExclusivas(perfil).flatMap((p) => {
    const naoAcumula = [...p.camada_a, ...p.camada_c.percentagens].some((d) => ativo(d) && d.acumula_com_cupoes === false);
    return naoAcumula && relevantes.some((c) => c.ambito === "loja_inteira")
      ? [[p, relevantes.filter((c) => c.ambito !== "loja_inteira")], [semNaoAcumulaveis(p), relevantes]]
      : [[p, relevantes]];
  });
  let melhor = null;
  // Com artigos já no carrinho, os talões partem de onde eles estão.
  const cartoes = Math.max(1, Math.floor(perfil.num_cartoes || 1));
  const talaoDe = (g) => (g.talao == null ? null : Math.min(g.talao, cartoes - 1));
  const presos = cartoes > 1 && grupos.some((g) => g.talao != null);
  const partida = presos ? Array.from({ length: cartoes }, (_, t) => grupos.filter((g) => (talaoDe(g) ?? 0) === t)) : [grupos];
  for (const [p, cs] of cenarios) {
    let atual = melhorAtribuicao(partida, cs, p, criterio);
    const guardar = (r) => {
      if (!melhor || custoPor(criterio, r) < custoPor(criterio, melhor)) melhor = r;
    };
    guardar(atual);
    if (!(perfil.num_cartoes > 1) || criterio === "caixa") continue;
    const patamares = (p.camada_c?.patamares ?? []).filter(ativo);
    // Duas passagens: a 2.ª já usa os valores depois dos cupões imediatos.
    for (let passo = 0; passo < 2; passo++) {
      const planos = atual.taloes.flatMap((t) => t.grupos.map((g, i) => ({ g, resto: t.resto[i] })));
      const valores = planos.map((x) => (x.g.produto.excluido_campanha ? 0 : x.resto));
      const divisao = presos ? dividirComPresos(valores, planos.map((x) => talaoDe(x.g)), cartoes, patamares, criterio !== "sem_combustivel")
        : dividirTaloes(valores, cartoes, patamares, criterio !== "sem_combustivel");
      atual = melhorAtribuicao(divisao.map((t) => t.map((i) => planos[i].g)), cs, p, criterio);
      guardar(atual);
    }
  }
  // Os talões do carrinho mantêm o número; só saem os vazios do fim.
  if (presos) while (melhor.taloes.length > 1 && !melhor.taloes[melhor.taloes.length - 1].grupos.length) melhor.taloes.pop();
  return melhor;
}
