import { cent, chaveProduto, euros, numeroPt, soma } from "./util.js";
import { conteudo, criarLinha, escolherVencedor, ilusaoEntreLojas, textoPrecoUnitario } from "./ofertas.js";
import { cupaoValido, custoPor, otimizarDescontos } from "./descontos.js";
import { carteira, pagarCom } from "./cartoes.js";
import { lojasDoItem, podeNaLoja, comParecidas, semPreferencia } from "./escolhas.js";
import { retornoPatamar } from "./taloes.js";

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

/** O que já está no carrinho fica no seu talão: `apanhados` = [{ talao, n }], sem `n` se for o artigo todo. */
function prender(grupos, apanhados) {
  let livres = grupos;
  for (const { talao, n } of apanhados ?? []) {
    let falta = n ?? Infinity;
    const resto = [];
    for (const g of livres) {
      if (falta > 0) { g.talao = talao; falta -= g.unidades; } else resto.push(g);
    }
    livres = resto;
  }
}

/** Contas internas (cêntimos) de um cabaz numa loja. */
function calcularInterno(db, loja, itens, hoje, cartoes = carteira(db, hoje), soCarrinho = false) {
  const criterio = db.definicoes?.criterio_comparacao ?? "com_combustivel";
  const perfil = { ...perfilAtivo(db, loja, hoje), cartoes };
  const cupoes = (db.cupoes ?? []).filter((c) => cupaoValido(c, loja, hoje));
  const ofertas = (db.ofertas ?? []).filter((o) => o.loja === loja);
  // Cupões de produto/categoria podem mudar o vencedor. Parte-se de todos e retiram-se
  // os que afinal não são aplicados (mínimo não atingido, preteridos por outro melhor).
  let assumidos = cupoes.filter((c) => c.ambito !== "loja_inteira");
  let linhas, em_falta, r;
  // Artigos que só se compram noutra loja: não contam aqui nem são preços em falta.
  const fora = itens.filter((i) => !podeNaLoja(i, obterProduto(db, i), loja));
  const daqui = itens.filter((i) => !fora.includes(i));
  for (;;) {
    linhas = [];
    em_falta = [];
    for (const item of daqui) {
      const linha = item.oferta ? criarLinha(item, obterProduto(db, item), item.oferta, assumidos)
        : escolherVencedor(item, obterProduto(db, item), ofertas, assumidos);
      if (linha && item.comprado_em) prender(linha.grupos, item.apanhados);
      if (linha && soCarrinho) linha.grupos = linha.grupos.filter((g) => g.talao != null);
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
  const parcelas = r.taloes.flatMap((t) => t.parcelas);
  if (cashbackTaxa) parcelas.push({ id: "cashback", tipo: "cashback", nome: null, valor: cashbackTaxa });
  return { ...r, parcelas, sem_descontos: r.sem_descontos + taxa_entrega, loja, linhas, em_falta, fora, taxa_entrega,
    pagamentos: [...r.taloes.flatMap((t) => t.pagamentos), ...pagoTaxa],
    pre_pagos: r.taloes.flatMap((t) => t.pre_pagos),
    caixa: r.caixa + taxa_entrega, cashback: r.cashback + cashbackTaxa,
    liquido: r.liquido + taxa_entrega - cashbackTaxa,
    liquido_total: r.liquido_total + taxa_entrega - cashbackTaxa,
    excesso_teto: teto == null ? 0 : Math.max(0, r.valor_compras - cent(teto)) };
}

/** O mesmo desconto em vários talões (ou lojas) é uma só parcela. */
const juntarParcelas = (l) => juntar(l, (x) => `${x.loja ?? ""}|${x.tipo}|${x.id}`, ["valor"]);
const totais = (r) => ({
  sem_descontos: euros(r.sem_descontos), descontos: juntarParcelas(r.parcelas),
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

const PERTO = 0.2; // avisa quando falta até 20% do patamar (6€ em 30€, 20€ em 100€)
/**
 * "Falta pouco para o patamar": por talão, quanto falta para mais um bónus e o que se costuma comprar que o completa.
 * Só sugere produtos marcados como bons para isso, ou favoritos, que ainda não estejam na lista.
 */
function avisosPatamar(db, r, itens, hoje) {
  const avisos = [];
  const patamares = (perfilAtivo(db, r.loja, hoje).camada_c?.patamares ?? []).filter((p) => p.ativo !== false);
  if (!patamares.length || !r.linhas.length) return avisos;
  const tem = new Set(itens.map((i) => i.produto_id));
  let precos = null;
  const sugestoes = () => precos ??= db.produtos.filter((p) => (p.enchimento_patamar || p.favorito?.length) && !p.excluido_campanha && !tem.has(p.id) && !(p.espera && !p.espera.comprado))
    .flatMap((p) => {
      const f = p.favorito?.[0];
      const item = { produto_id: p.id, variante: f?.variante ?? p.variante_padrao ?? null, quantidade: f?.quantidade ?? p.quantidade_padrao ?? 1, unidade: f?.unidade ?? p.metrica };
      if (!podeNaLoja(item, p, r.loja)) return [];
      const l = escolherVencedor(item, p, (db.ofertas ?? []).filter((o) => o.loja === r.loja && chaveProduto(o.produto_id, o.variante) === chaveProduto(p.id, item.variante)));
      return l ? [{ nome: p.nome, valor: l.valor }] : [];
    }).sort((a, b) => a.valor - b.valor);
  r.taloes.forEach((t, i) => {
    if (!t.elegivel) return;
    for (const p of patamares) {
      const limiar = cent(p.limiar);
      const falta = limiar - (t.elegivel % limiar);
      const agora = retornoPatamar(p, t.elegivel);
      const depois = retornoPatamar(p, t.elegivel + falta);
      if (!(limiar > 0) || falta > limiar * PERTO || depois.blocos <= agora.blocos) continue;
      // Com um desconto imediato, cada euro da prateleira conta menos para o patamar.
      const bruto = soma(t.grupos.filter((g) => !g.produto.excluido_campanha), (g) => g.valor);
      const preciso = Math.ceil(falta * Math.max(1, bruto / t.elegivel));
      const ganho = [[depois.loja - agora.loja, "em loja"], [depois.combustivel - agora.combustivel, "em combustível"]].filter(([v]) => v > 0).map(([v, onde]) => `${numeroPt(euros(v))} € ${onde}`).join(" + ");
      const s = sugestoes().filter((x) => x.valor >= preciso && x.valor <= preciso + limiar * PERTO).slice(0, 3);
      avisos.push({ tipo: "falta_patamar", loja: r.loja, talao: i, falta: euros(preciso),
        mensagem: `${r.taloes.length > 1 ? `Talão ${i + 1}: f` : "F"}altam ${numeroPt(euros(preciso))} € para ganhares mais ${ganho}. `
          + (s.length ? `Se te fizer falta: ${s.map((x) => `${x.nome} (${numeroPt(euros(x.valor))} €)`).join(", ")}.` : "Só vale a pena com algo que te faça falta.") });
    }
  });
  return avisos;
}

function apresentar(r, entreLojas = new Map(), divisao = false, patamar = []) {
  const avisos = [...patamar, ...r.linhas.flatMap((l) => [...l.avisos, entreLojas.get(l)].filter(Boolean))];
  if (r.excesso_teto) {
    avisos.push({ tipo: "acima_do_teto", excesso: euros(r.excesso_teto),
      mensagem: divisao ? "Passa do que querias gastar aqui, porque o resto não compensava noutra loja. São mais"
        : "A lista toda passa do que queres gastar aqui. São mais" });
  }
  return {
    loja: r.loja, completo: !r.em_falta.length && !r.fora.length, em_falta: r.em_falta, ...totais(r),
    pagamentos: juntar(r.pagamentos, (x) => `${x.uso}|${x.cartao_id}`, ["valor", "cashback"]),
    pre_pagos: juntar(r.pre_pagos, (x) => x.id, ["saldo"]),
    taxa_entrega: euros(r.taxa_entrega), cupoes_aplicados: r.cupoes, avisos,
    linhas: r.linhas.map((l) => ({
      produto_id: l.produto.id, variante: l.item.variante ?? null, categoria: l.produto.categoria,
      oferta_id: l.oferta.id, nome: l.oferta.nome, marca: l.oferta.marca ?? null,
      ...(l.oferta.parecido && { parecido: true }), embalagens: l.embalagens, valor: euros(l.valor), metrica: l.metrica,
      precos_unitarios: l.precos_unitarios, texto_preco_unitario: textoPrecoUnitario(l),
      traz: Math.round(l.embalagens * (conteudo(l.oferta, l.metrica, l.produto) ?? 0) * 1000) / 1000,
    })),
    taloes: r.taloes.map((t, i) => {
      const artigos = new Map();
      for (const g of t.grupos) {
        const a = artigos.get(g.oferta) ??
          { produto_id: g.produto.id, variante: g.oferta.variante ?? null, oferta_id: g.oferta.id, embalagens: 0, valor: 0 };
        a.embalagens += g.unidades;
        a.valor += g.valor;
        artigos.set(g.oferta, a);
      }
      return { nome: `Talão ${i + 1}`, ...totais(t), cupoes_aplicados: t.cupoes,
        patamares: t.patamares.map((p) => ({ id: p.id, blocos: p.blocos, retorno_loja: euros(p.loja),
          retorno_combustivel: euros(p.combustivel) })), artigos: [...artigos.values()].map((a) => ({ ...a, valor: euros(a.valor) })) };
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

export const calcularLoja = (db, loja, itens, { hoje = hojeLocal() } = {}) => {
  const r = calcularInterno(db, loja, itens, hoje);
  return apresentar(r, undefined, false, avisosPatamar(db, r, itens, hoje));
};

/** Só o que já está no carrinho: quanto se paga em cada talão se se for já à caixa. */
export function calcularCarrinho(db, loja, itens, { hoje = hojeLocal() } = {}) {
  const la = itens.filter((i) => i.comprado_em === loja);
  return la.length ? apresentar(calcularInterno(db, loja, la, hoje, undefined, true)) : null;
}

/**
 * Quanto sai cada maneira de comprar a lista toda, da mais barata para a mais cara. `mais`: o que se paga a mais do que na
 * mais barata, já com os bónus. `loja`: a loja onde se compra tudo (null se for a melhor divisão).
 */
function compararOpcoes(planos, custo) {
  return planos.map(({ rs, loja }) => ({ loja, sem_descontos: euros(soma(rs, (r) => r.sem_descontos)), valor_caixa: euros(soma(rs, (r) => r.caixa)), com_bonus: euros(soma(rs, custo)),
    partes: rs.map((r) => ({ loja: r.loja, artigos: r.linhas.length, sem_descontos: euros(r.sem_descontos), valor_caixa: euros(r.caixa) })), custo: soma(rs, custo) }))
    .sort((a, b) => a.custo - b.custo).map(({ custo: c, ...o }, _, l) => ({ ...o, mais: euros(c - l[0].custo) }));
}

const MINIMO = 0.75; // com três ou mais lojas, a que tem menos preços do que isto não encolhe a conta das outras
/**
 * Comparação justa: em todas as lojas os mesmos artigos, sem contar com "só nesta loja". O que não há em alguma fica de
 * fora da conta de todas e vem em `sem_par`. `lojas`: a lista inteira em cada loja, também sem preferências.
 */
function comparar(db, itens, hoje, feitas, jaFeita) {
  const livres = itens.map((i) => semPreferencia(i, obterProduto(db, i)));
  // Onde não há o artigo escolhido, conta o mais parecido. Só aqui: na compra, só se a pessoa disser que serve.
  const antes = db;
  db = comParecidas(db, livres);
  const iguais = db === antes && livres.every((x, i) => x === itens[i]);
  const completas = iguais ? feitas : db.lojas.map((l) => calcularInterno(db, l.id, livres, hoje));
  const linha = (r, item) => r.linhas.find((l) => l.item === item);
  const possiveis = livres.filter((i) => completas.some((r) => linha(r, i)));
  let servem = completas.filter((r) => r.linhas.length && r.linhas.length * 2 >= possiveis.length);
  while (servem.length > 2) {
    const pior = servem.reduce((a, b) => (b.linhas.length < a.linhas.length ? b : a));
    if (pior.linhas.length >= possiveis.length * MINIMO) break;
    servem = servem.filter((r) => r !== pior);
  }
  const comuns = possiveis.filter((i) => servem.every((r) => linha(r, i)));
  const ids = servem.map((r) => r.loja);
  const usados = completas.flatMap((r) => r.linhas.filter((l) => l.oferta.parecido).map((l) => ({ produto_id: l.item.produto_id, variante: l.item.variante ?? null, loja: r.loja, oferta_id: l.oferta.id })));
  // Sem preferências e com tudo em todas as lojas, a conta é a que já se fez: não se repete.
  const { opcoes } = ids.length < 2 || !comuns.length ? { opcoes: [] } : iguais && ids.length === db.lojas.length && comuns.length === itens.length ? { opcoes: jaFeita() } : calcularOrcamento({ ...db, lojas: db.lojas.filter((l) => ids.includes(l.id)) }, comuns, { hoje, sozinho: true });
  const esgotado = (loja, i) => (db.ofertas ?? []).some((o) => o.loja === loja && o.esgotado && chaveProduto(o.produto_id, o.variante) === chaveProduto(i.produto_id, i.variante));
  return { completas, iguais, livres, opcoes, parecidos: usados, artigos: comuns.length, com_escolhas: livres.some((x, i) => x !== itens[i] && lojasDoItem({ ...itens[i], comprado_em: null }, obterProduto(db, itens[i]))),
    por_ler: completas.filter((r) => !servem.includes(r)).map((r) => ({ loja: r.loja, tem: r.linhas.length, de: possiveis.length })),
    sem_par: possiveis.filter((i) => !comuns.includes(i)).map((i) => ({ produto_id: i.produto_id, variante: i.variante ?? null, oferta: i.oferta?.nome ?? null,
      ha: completas.filter((r) => linha(r, i)).map((r) => ({ loja: r.loja, valor: euros(linha(r, i).valor) })),
      falta: servem.filter((r) => !linha(r, i)).map((r) => ({ loja: r.loja, esgotado: esgotado(r.loja, i) })) })) };
}

/**
 * Comparativo do cabaz completo em cada loja e, à parte, a melhor divisão entre lojas.
 * A divisão é uma pesquisa local a partir de vários pontos: ótima ou muito próxima disso.
 */
export function calcularOrcamento(db, itens, { hoje = hojeLocal(), sozinho = false, depois = false } = {}) {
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
  const disponivel = itens.map((_, i) => lojas.filter((l) => calc(l, [i]).linhas.length));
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
  let tentativas = sozinho ? MAX_TROCAS / 4 : MAX_TROCAS;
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

  // Quando já é preciso ir a duas lojas, uma terceira também tem de poupar o mínimo que a pessoa definiu.
  const minimo = cent(def.poupanca_minima_dividir);
  for (let mudou = !unica; mudou;) {
    mudou = false;
    const usadas = lojas.filter((l) => daLoja(melhor.plano, l).length);
    if (usadas.length < 3) break;
    const sem = usadas.flatMap((l) => {
      const outras = (i) => disponivel[i].filter((x) => x !== l && usadas.includes(x));
      if (daLoja(melhor.plano, l).some((i) => !outras(i).length)) return [];
      const plano = melhor.plano.map((x, i) => (x === l ? outras(i).toSorted((a, b) => custo(calc(a, [i])) - custo(calc(b, [i])))[0] : x));
      return [{ plano, valor: custoPlano(plano) }];
    }).sort((a, b) => a.valor - b.valor)[0];
    if (sem && sem.valor - melhor.valor < minimo) { melhor = sem; mudou = true; }
  }

  // O limite mensal de um cartão é um só: a segunda loja recebe o que sobrou da primeira.
  const partesDe = (plano) => {
    let cartoes = carteira(db, hoje);
    return lojas.filter((l) => daLoja(plano, l).length).map((l) => {
      const r = calcularInterno(db, l, daLoja(plano, l).map((i) => itens[i]), hoje, cartoes);
      cartoes = r.cartoes;
      return r;
    });
  };
  const partes = partesDe(melhor.plano);
  // A comparar, todos os artigos existem em todas as lojas.
  const opcoes = () => compararOpcoes([...(partes.length < 2 ? [] : [{ rs: partes, loja: null }]), ...completas.map((r) => ({ rs: [r], loja: r.loja }))], (r) => custoPor(criterio, r));
  if (sozinho) return { opcoes: opcoes() };
  const nomeLoja = (id) => db.lojas.find((l) => l.id === id).nome;
  const ilusoes = (rs, lista) => new Map(lista.flatMap((item) => [...ilusaoEntreLojas(rs.flatMap((r) => r.linhas.filter((l) => l.item === item)), nomeLoja)]));
  const entreLojas = ilusoes(completas, itens);
  const poupanca = unica ? custo(unica) - soma(partes, custo) : null;
  const dividir = partes.length > 1 &&
    (poupanca === null || (poupanca > 0 && poupanca >= cent(def.poupanca_minima_dividir)));
  const escolhidas = dividir ? partes : unica ? [unica] : partes;
  // Artigos com loja escolhida mas sem preço: vão na mesma para a lista dessa loja, de preferência uma onde já se vai.
  const vai = new Set(escolhidas.map((r) => r.loja));
  const pendentes = [];
  for (const item of impossiveis) {
    const permitidas = lojasDoItem(item, obterProduto(db, item));
    if (!permitidas) continue;
    const l = permitidas.find((x) => vai.has(x)) ?? permitidas[0];
    const da = pendentes.find((x) => x.loja === l);
    if (da) da.itens.push(item); else pendentes.push({ loja: l, itens: [item] });
  }
  // Em cada loja, o que se tem de comprar noutra e quanto custa lá.
  const foraDe = (r) => r.fora.map((item) => {
    const i = itens.indexOf(item);
    const l = disponivel[i].length ? melhor.plano[i] : lojasDoItem(item, obterProduto(db, item))[0];
    return { produto_id: item.produto_id, variante: item.variante ?? null, loja: l, comprado: !!item.comprado_em,
      valor: disponivel[i].length ? euros(calc(l, [i]).valor_compras) : null };
  });
  const resumo = (rs) => ({
    valor_caixa: euros(soma(rs, (r) => r.caixa)), custo_liquido: euros(soma(rs, (r) => r.liquido)),
    custo_liquido_total: euros(soma(rs, (r) => r.liquido_total)), sem_descontos: euros(soma(rs, (r) => r.sem_descontos)),
    descontos: juntarParcelas(rs.flatMap((r) => r.parcelas.map((x) => ({ ...x, loja: r.loja })))),
  });
  const mostrar = (rs, notas) => rs.map((r) => ({ ...apresentar(r, notas, false, avisosPatamar(db, r, itens, hoje)), fora: foraDe(r) }));
  const daqui = mostrar(completas, entreLojas);
  const comparacao = () => {
    const { completas: todas, iguais, livres, ...conta } = comparar(db, itens, hoje, completas, opcoes);
    return { ...conta, lojas: iguais ? daqui : mostrar(todas, ilusoes(todas, livres)) };
  };
  return {
    criterio, sem_preco: impossiveis,
    comparacao: depois ? comparacao : comparacao(), // com `depois`, faz-se só quando for pedida
    pendentes,
    lojas: daqui,
    melhor_loja_unica: unica?.loja ?? null,
    divisao: { ...resumo(partes), lojas: partes.map((r) => apresentar(r, undefined, true, avisosPatamar(db, r, itens, hoje))),
      // Diferença real em euros, sem a penalização interna do teto rígido.
      poupanca: unica ? euros(custoPor(criterio, unica) - soma(partes, (r) => custoPor(criterio, r))) : null },
    recomendacao: { dividir, ...resumo(escolhidas), lojas: escolhidas.map((r) => r.loja) },
  };
}
