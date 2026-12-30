import { cent, euros, pct, soma, chaveProduto, numeroPt } from "./util.js";

const EPS = 1e-9;
const CAMPO = { kg: "peso_kg", L: "volume_l", dose: "doses", rolo: "rolos", un: "unidades" };
const positivo = (n) => (Number(n) > 0 ? Number(n) : null);

/** Conteúdo de uma embalagem numa unidade, ou null se o site não o indicar. */
export function conteudo(oferta, unidade, produto = {}) {
  const e = oferta.embalagem ?? {};
  if (unidade === "emb") return 1;
  if (unidade === "kg" && produto.usa_peso_escorrido) {
    return positivo(e.peso_escorrido_kg) ?? positivo(e.peso_kg);
  }
  return positivo(e[CAMPO[unidade]]);
}

/** Métrica usada para comparar a oferta. `fiavel: false` = foi preciso recorrer a um fallback. */
export function metricaComparacao(oferta, produto) {
  const valor = conteudo(oferta, produto.metrica, produto);
  if (valor) {
    const semEscorrido = produto.metrica === "kg" && produto.usa_peso_escorrido &&
      !oferta.a_peso && !positivo(oferta.embalagem?.peso_escorrido_kg);
    return { unidade: produto.metrica, valor, fiavel: !semEscorrido,
      aviso: semEscorrido ? "sem_peso_escorrido" : null };
  }
  if (produto.metrica === "dose") {
    const litros = conteudo(oferta, "L");
    if (litros) return { unidade: "L", valor: litros, fiavel: false, aviso: "sem_doses" };
  }
  return null;
}

/** Embalagens necessárias para a quantidade pedida (ex.: 2 kg, 40 doses, 3 emb). */
export function embalagensNecessarias(item, oferta, produto) {
  const unidade = item.unidade ?? produto.metrica;
  const quantidade = positivo(item.quantidade) ?? 1;
  let c = conteudo(oferta, unidade, produto);
  if (!c && unidade === "dose" && positivo(produto.doses_por_litro)) {
    const litros = conteudo(oferta, "L");
    if (litros) c = litros * produto.doses_por_litro;
  }
  if (!c) return { n: 1, estimado: true };
  const n = quantidade / c;
  return { n: oferta.a_peso ? n : Math.max(1, Math.ceil(n - EPS)), estimado: false };
}

/**
 * Custo de n embalagens com a promoção de quantidade. Devolve grupos indivisíveis:
 * um "Leve 3 Pague 2" completo nunca é separado por talões diferentes.
 */
export function custoQuantidade(oferta, n) {
  const preco = cent(oferta.preco_imediato ?? oferta.preco_normal);
  if (oferta.a_peso) return [{ unidades: n, valor: Math.round(preco * n) }];
  const p = oferta.promocao_quantidade;
  let tamanho = 0;
  let valorGrupo = 0;
  if (p?.tipo === "leve_pague" && p.leve > p.pague && p.pague > 0) {
    tamanho = p.leve;
    valorGrupo = preco * p.pague;
  } else if (p?.tipo === "n_unidade" && p.n > 1 && p.desconto_pct > 0) {
    tamanho = p.n;
    valorGrupo = preco * p.n - pct(preco, p.desconto_pct);
  }
  const grupos = [];
  let resto = n;
  while (tamanho && resto >= tamanho) {
    grupos.push({ unidades: tamanho, valor: valorGrupo });
    resto -= tamanho;
  }
  while (resto-- > 0) grupos.push({ unidades: 1, valor: preco });
  return grupos;
}

export function cupaoAbrange(cupao, produto, oferta) {
  if (cupao.ambito === "loja_inteira") return !produto.excluido_campanha;
  if (cupao.ambito === "categoria") return cupao.alvo === produto.categoria;
  const a = cupao.alvo;
  if (cupao.ambito !== "produto_especifico" || !a || !(a.produto_id || a.marca)) return false;
  return (!a.produto_id || a.produto_id === produto.id) &&
    (!a.variante || a.variante === oferta.variante) &&
    (!a.marca || a.marca.toLowerCase() === (oferta.marca ?? "").toLowerCase());
}

/** Poupança de cupões de produto/categoria numa linha, só para escolher o vencedor. */
function poupancaCupoes(valor, cupoes) {
  const aplicar = (lista) => {
    let resto = valor;
    let cartao = 0;
    for (const c of lista.filter((x) => x.tipo.endsWith("_imediato"))) {
      resto -= c.tipo.startsWith("percentagem") ? pct(resto, c.valor) : Math.min(resto, cent(c.valor));
    }
    for (const c of lista.filter((x) => x.tipo.endsWith("_cartao"))) {
      cartao += c.tipo.startsWith("percentagem") ? pct(resto, c.valor) : cent(c.valor);
    }
    return valor - resto + cartao;
  };
  return Math.max(0, aplicar(cupoes.filter((c) => c.acumula)),
    ...cupoes.filter((c) => !c.acumula).map((c) => aplicar([c])));
}

/** Preço unitário para apresentar. Detergentes: €/dose e €/L lado a lado. */
export function textoPrecoUnitario(linha) {
  const u = linha.precos_unitarios;
  if (linha.metrica === "dose") {
    const partes = [u.L != null && `${numeroPt(u.L)} €/L`,
      linha.doses_embalagem && `${linha.doses_embalagem} doses`].filter(Boolean);
    return `${numeroPt(u.dose)} €/dose${partes.length ? ` (${partes.join(" · ")})` : ""}`;
  }
  return `${numeroPt(u[linha.metrica])} €/${linha.metrica}`;
}

export function criarLinha(item, produto, oferta, cupoes = [], extra = 0) {
  const comparacao = metricaComparacao(oferta, produto);
  if (!comparacao) return null;
  const necessarias = embalagensNecessarias(item, oferta, produto);
  const n = necessarias.n + extra;
  const { estimado } = necessarias;
  const grupos = custoQuantidade(oferta, n).map((g) => ({
    ...g, retorno: Math.round(cent(oferta.retorno_cartao) * g.unidades), produto, oferta,
  }));
  const valor = soma(grupos, (g) => g.valor);
  const retorno = soma(grupos, (g) => g.retorno);
  const aplicaveis = cupoes.filter((c) => cupaoAbrange(c, produto, oferta) &&
    // Um valor fixo de categoria não pertence a um só produto: conta apenas no total.
    (c.ambito === "produto_especifico" || c.tipo.startsWith("percentagem")));
  const liquido = Math.max(0, valor - retorno - poupancaCupoes(valor, aplicaveis));
  const porUnidade = (u) => {
    const c = conteudo(oferta, u, produto);
    return c ? liquido / 100 / (n * c) : null;
  };
  const precos_unitarios = { [comparacao.unidade]: porUnidade(comparacao.unidade) };
  if (produto.metrica === "dose") precos_unitarios.L = porUnidade("L");
  const avisos = [];
  const avisar = (tipo, mensagem) => avisos.push({ tipo, produto_id: produto.id, mensagem });
  if (comparacao.aviso === "sem_doses") avisar("sem_doses", "ℹ️ Sem info de doses — comparado por €/L");
  if (comparacao.aviso === "sem_peso_escorrido") {
    avisar("sem_peso_escorrido", "ℹ️ Sem peso escorrido — comparado pelo peso total");
  }
  if (estimado) {
    avisar("quantidade_estimada", "Não foi possível converter a quantidade pedida: considerada 1 embalagem");
  }
  return {
    item, produto, oferta, grupos, embalagens: n, metrica: comparacao.unidade, fiavel: comparacao.fiavel,
    doses_embalagem: conteudo(oferta, "dose"), preco_comparacao: precos_unitarios[comparacao.unidade],
    precos_unitarios, valor, avisos,
  };
}

const MAX_EXTRA = 2;
/**
 * Promoção de quantidade que compensa levando mais 1 ou 2 embalagens. Procura em todas as ofertas
 * da loja, porque outra marca pode passar a ser a mais barata quando a promoção é ativada.
 */
function oportunidade(item, produto, vencedor, candidatas, cupoes) {
  let melhor = null;
  for (const { oferta, embalagens } of candidatas) {
    if (!oferta.promocao_quantidade || oferta.a_peso) continue;
    for (let extra = 1; extra <= MAX_EXTRA; extra++) {
      const l = criarLinha(item, produto, oferta, cupoes, extra);
      // Tem de baixar o preço unitário de forma visível (0,5%), e não só por arredondamentos.
      if (l.preco_comparacao < (melhor?.l ?? vencedor).preco_comparacao * (melhor ? 1 - EPS : 0.995)) melhor = { l, extra, antes: embalagens };
    }
  }
  if (!melhor) return null;
  const { l, extra } = melhor;
  const p = l.oferta.promocao_quantidade;
  const nome = p.tipo === "leve_pague" ? `Leve ${p.leve} Pague ${p.pague}` : `${p.n}.ª unidade -${numeroPt(p.desconto_pct, 0)}%`;
  const marca = l.oferta.marca || l.oferta.nome;
  const total = `${l.embalagens} ${l.embalagens === 1 ? "embalagem" : "embalagens"}`;
  const outra = l.oferta !== vencedor.oferta;
  const unidade = item.unidade ?? produto.metrica;
  const casas = vencedor.preco_comparacao < 1 ? 3 : 2;
  const cada = unidade === "emb" ? null : conteudo(l.oferta, unidade, produto);
  return { tipo: "oportunidade_quantidade", produto_id: produto.id, variante: item.variante ?? null, oferta_id: l.oferta.id,
    unidades_extra: extra, custo_extra: euros(l.valor - vencedor.valor),
    // Pedido que ativa a promoção: na unidade da lista, para valer também nas outras lojas.
    pedido: cada ? { quantidade: Math.round(l.embalagens * cada * 1e6) / 1e6, unidade } : { quantidade: l.embalagens, unidade: "emb" },
    mensagem: `${outra ? `Compensa trocar para ${marca || "outra marca"} e levar ${total}` : `Compensa levar mais ${extra} (${total})`}: com ${nome}, `
      + `${numeroPt(l.preco_comparacao, casas)} €/${l.metrica} em vez de ${numeroPt(vencedor.preco_comparacao, casas)}. `
      + (l.valor === vencedor.valor ? "Pagas o mesmo." : `Pagas ${numeroPt(euros(l.valor))} € em vez de ${numeroPt(euros(vencedor.valor))} €.`) };
}

/** Quanto se leva face ao pedido: 1 = o pedido, 5 = cinco vezes mais. Sem tamanho pedido conta como 1. */
function proporcao({ item, produto, oferta, embalagens }) {
  const unidade = item.unidade ?? produto.metrica;
  const cada = unidade === "emb" ? null : conteudo(oferta, unidade, produto);
  return cada ? (embalagens * cada) / (positivo(item.quantidade) ?? 1) : 1;
}

const FOLGA = 1.25; // embalagens até 25% maiores ainda contam como "o que foi pedido"
/** Ofertas que servem o pedido sem obrigar a levar muito mais. Se só houver maiores, as mais próximas. */
function doTamanhoPedido(linhas) {
  const minimo = Math.max(1, Math.min(...linhas.map(proporcao)));
  return linhas.filter((l) => proporcao(l) <= minimo * FOLGA + EPS);
}

const PLURAL = { kg: "kg", L: "L", dose: "doses", rolo: "rolos", un: "unidades" };
/** Nota sobre um formato maior do que o pedido que fica mais barato por kg, L, dose, rolo ou unidade. */
function notaFormatoMaior(vencedor, candidatas) {
  const l = candidatas.filter((x) => proporcao(x) > proporcao(vencedor)).sort(porPreco)[0];
  if (!l || l.preco_comparacao >= vencedor.preco_comparacao * 0.995) return null;
  const { item, produto, oferta } = l;
  const unidade = item.unidade ?? produto.metrica;
  const quantidade = Math.round(l.embalagens * conteudo(oferta, unidade, produto) * 1e6) / 1e6;
  const casas = vencedor.preco_comparacao < 1 ? 3 : 2;
  const marca = oferta.marca || oferta.nome;
  return { tipo: "formato_maior", produto_id: produto.id, variante: item.variante ?? null, oferta_id: oferta.id,
    custo_extra: euros(l.valor - vencedor.valor), pedido: { quantidade, unidade },
    mensagem: `Se levares ${String(Math.round(quantidade * 1000) / 1000).replace(".", ",")} ${PLURAL[unidade]}${marca ? ` (${marca})` : ""}, fica a `
      + `${numeroPt(l.preco_comparacao, casas)} €/${l.metrica} em vez de ${numeroPt(vencedor.preco_comparacao, casas)}. `
      + `Pagas ${numeroPt(euros(l.valor))} € em vez de ${numeroPt(euros(vencedor.valor))} €.` };
}

const porPreco = (a, b) => a.preco_comparacao - b.preco_comparacao || a.valor - b.valor;
/**
 * Vencedor por preço unitário real, entre as embalagens que servem a quantidade pedida. Uma maior
 * só ganha se não custar mais; senão aparece como nota. Só se comparam ofertas na mesma métrica:
 * as que têm doses / peso escorrido têm prioridade sobre as que precisaram de fallback.
 */
export function escolherVencedor(item, produto, ofertas, cupoes = []) {
  const chave = chaveProduto(item.produto_id, item.variante);
  const linhas = ofertas
    .filter((o) => !o.esgotado && !o.patrocinado && cent(o.preco_imediato ?? o.preco_normal) > 0 &&
      chaveProduto(o.produto_id, o.variante) === chave)
    .map((o) => criarLinha(item, produto, o, cupoes))
    .filter(Boolean);
  const fiaveis = linhas.filter((l) => l.fiavel);
  const candidatas = fiaveis.length ? fiaveis : linhas;
  if (!candidatas.length) return null;
  const servem = doTamanhoPedido(candidatas);
  const pedido = servem.sort(porPreco)[0];
  const vencedor = candidatas.filter((l) => l.valor <= pedido.valor).sort(porPreco)[0];
  const notas = [oportunidade(item, produto, vencedor, servem, cupoes), notaFormatoMaior(vencedor, candidatas)].filter(Boolean);
  return notas.length ? { ...vencedor, avisos: [...vencedor.avisos, ...notas] } : vencedor;
}
