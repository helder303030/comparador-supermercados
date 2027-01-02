import { cent, euros, pct, soma, chaveProduto, numeroPt } from "./util.js";
import { marcaServe, outroTamanho } from "./escolhas.js";
import { lerPack, packDaOferta, unidadePack } from "./packs.js";
import { palavras, raiz } from "./procura.js";
import { avisosDaHistoria } from "./historia.js";

const EPS = 1e-9;
const CAMPO = { kg: "peso_kg", L: "volume_l", dose: "doses", rolo: "rolos", m: "metros", un: "unidades" };
const NOME_MEDIDA = { kg: "o peso", L: "o volume", dose: "as doses", rolo: "os rolos", m: "os metros", un: "as unidades" };
const casasDe = (v) => (v < 0.2 ? 3 : 2);
const positivo = (n) => (Number(n) > 0 ? Number(n) : null);

/** Conteúdo de uma embalagem numa unidade, ou null se o site não o indicar. */
export function conteudo(oferta, unidade, produto = {}) {
  const e = oferta.embalagem ?? {};
  if (unidade === "emb") return 1;
  const pack = lerPack(unidade);
  if (pack) {
    // Um pack de atum é pelo peso total: "3 × 80 g" é o que vem escrito na embalagem.
    const total = positivo(e[CAMPO[pack.metrica]]);
    return total && total / pack.total;
  }
  // O líquido nunca conta: se a embalagem diz o peso escorrido, vale esse, também nos produtos criados pela pessoa.
  if (unidade === "kg") {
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
  // Falta a medida habitual: usa-se outra que a embalagem indique.
  for (const unidade of produto.metrica === "dose" ? ["L", "kg", "rolo", "un"] : ["dose", "rolo", "kg", "L", "m", "un"]) {
    const outro = conteudo(oferta, unidade, produto);
    if (outro) return { unidade, valor: outro, fiavel: false, aviso: produto.metrica === "dose" ? "sem_doses" : "sem_medida" };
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
  // Quem pediu 420 g de uma lata de 420 (260) g pediu uma lata, e não duas.
  const inteira = unidade === "kg" && !produto.usa_peso_escorrido && positivo(oferta.embalagem?.peso_escorrido_kg) ? quantidade / (positivo(oferta.embalagem.peso_kg) ?? c) : null;
  if (inteira >= 1 - EPS && Math.abs(inteira - Math.round(inteira)) < 0.01) c = quantidade / Math.round(inteira);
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
  if (cupao.ambito !== "produto_especifico" || !a || !(a.produto_id || a.marca || a.nome)) return false;
  return (!a.produto_id || a.produto_id === produto.id) &&
    (!a.variante || a.variante === oferta.variante) && alvoApanha(a, oferta);
}
const termos = (t) => palavras(t).map(raiz);
/** "iogurt" (de "iogurtes") e "iogurte" são a mesma palavra. */
export const mesmaPalavra = (a, b) => a === b || (Math.min(a.length, b.length) >= 4 && Math.abs(a.length - b.length) === 1 && (a.startsWith(b) || b.startsWith(a)));
const contem = (lista, p) => lista.some((x) => mesmaPalavra(x, p));
/** O artigo é da marca do cupão e tem no nome as palavras que ele pede ("iogurte"). Acentos e plurais não contam. */
export function alvoApanha(alvo, oferta) {
  if (alvo.marca) {
    const m = termos(oferta.marca || oferta.nome);
    if (!termos(alvo.marca).every((p) => contem(m, p))) return false;
  }
  if (!alvo.nome) return true;
  const tudo = termos(`${oferta.nome ?? ""} ${oferta.marca ?? ""}`);
  return termos(alvo.nome).every((p) => contem(tudo, p));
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

/** Preço por todas as medidas conhecidas. Detergentes: €/dose e €/L lado a lado. */
export function textoPrecoUnitario(linha) {
  const u = linha.precos_unitarios;
  if (linha.metrica === "dose") {
    const partes = [u.L != null && `${numeroPt(u.L)} €/L`,
      linha.doses_embalagem && `${linha.doses_embalagem} doses`].filter(Boolean);
    return `${numeroPt(u.dose)} €/dose${partes.length ? ` (${partes.join(" · ")})` : ""}`;
  }
  return [linha.metrica, ...Object.keys(u).filter((k) => k !== linha.metrica)]
    .map((k) => `${numeroPt(u[k], casasDe(u[k]))} €/${k}`).join(" · ");
}

export function criarLinha(item, produto, oferta, cupoes = [], extra = 0) {
  const comparacao = metricaComparacao(oferta, produto);
  if (!comparacao) return null;
  const necessarias = embalagensNecessarias(item, oferta, produto);
  const real = item.oferta === oferta ? item.real : null; // o que se leva mesmo, confirmado na loja
  const n = real?.n > 0 ? real.n : necessarias.n + extra;
  const { estimado } = necessarias;
  const grupos = (real?.valor != null ? [{ unidades: n, valor: cent(real.valor) }] : custoQuantidade(oferta, n)).map((g) => ({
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
  // Preço por todas as medidas que a embalagem indica, a principal primeiro.
  const precos_unitarios = Object.fromEntries([comparacao.unidade, ...Object.keys(CAMPO)]
    .map((u) => [u, porUnidade(u)]).filter(([, v]) => v != null));
  const avisos = [];
  const avisar = (tipo, mensagem) => avisos.push({ tipo, produto_id: produto.id, mensagem });
  if (comparacao.aviso === "sem_doses") avisar("sem_doses", `ℹ️ Sem info de doses — comparado por €/${comparacao.unidade}`);
  if (comparacao.aviso === "sem_medida") avisar("sem_medida", `ℹ️ A embalagem não indica ${NOME_MEDIDA[produto.metrica]} — comparado por €/${comparacao.unidade}`);
  if (comparacao.aviso === "sem_peso_escorrido") {
    avisar("sem_peso_escorrido", "ℹ️ Sem peso escorrido — comparado pelo peso total");
  }
  if (oferta.escorrido_estimado) avisar("escorrido_estimado", `ℹ️ ${oferta.nome || "Esta embalagem"} só indica o peso com líquido: o peso escorrido é uma estimativa`);
  for (const a of avisosDaHistoria(oferta)) avisar(a.tipo, a.mensagem);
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
  const unidade = lerPack(item.unidade)?.metrica ?? item.unidade ?? produto.metrica;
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

const NOME_UNIDADE = { kg: "quilo", L: "litro", dose: "dose", rolo: "rolo", m: "metro", un: "unidade" };
const PLURAL = { kg: "kg", L: "L", dose: "doses", rolo: "rolos", m: "m", un: "unidades" };
const medida = (v, m) => (v < 1 ? (m === "kg" ? `${Math.round(v * 1000)} g` : `${Math.round(v * 100)} cl`) : `${String(Math.round(v * 1000) / 1000).replace(".", ",")} ${m}`);
const escreverTamanho = ({ n, cada }, m) => `${n > 1 ? `${n} × ` : ""}${medida(cada, m)}`;
const tamanhoDe = (o, m) => packDaOferta(o, m) ?? { n: 1, cada: o.embalagem[CAMPO[m]] };
/** Pedido em pack: outro tamanho, para a mesma quantidade, que sai mais barato por litro ou por kg. */
function notaOutroTamanho(vencedor, outras) {
  const iguais = outras.filter((x) => x.metrica === vencedor.metrica && x.fiavel === vencedor.fiavel);
  const l = iguais.length && doTamanhoPedido(iguais).sort(porPreco)[0];
  if (!l || l.preco_comparacao >= vencedor.preco_comparacao * 0.995) return null;
  const { item, produto, oferta } = l;
  const m = lerPack(item.unidade).metrica;
  const g = tamanhoDe(oferta, m);
  const total = Math.round(l.embalagens * oferta.embalagem[CAMPO[m]] * 1e6) / 1e6;
  const casas = vencedor.preco_comparacao < 1 ? 3 : 2;
  return { tipo: "outro_tamanho", produto_id: produto.id, variante: item.variante ?? null, oferta_id: oferta.id,
    custo_extra: euros(l.valor - vencedor.valor), pedido: g.n > 1 ? { quantidade: l.embalagens, unidade: unidadePack(g.n, g.cada, m) } : { quantidade: total, unidade: m },
    mensagem: `Se levares ${l.embalagens} ${l.embalagens === 1 ? "embalagem" : "embalagens"} de ${escreverTamanho(g, m)}${oferta.marca ? ` (${oferta.marca})` : ""}, fica a `
      + `${numeroPt(l.preco_comparacao, casas)} €/${l.metrica} em vez de ${numeroPt(vencedor.preco_comparacao, casas)}. Pagas ${numeroPt(euros(l.valor))} € por ${medida(total, m)}, em vez de ${numeroPt(euros(vencedor.valor))} €.` };
}
/** Nota sobre um formato maior do que o pedido que fica mais barato por kg, L, dose, rolo ou unidade. */
function notaFormatoMaior(vencedor, candidatas) {
  const l = candidatas.filter((x) => proporcao(x) > proporcao(vencedor)).sort(porPreco)[0];
  if (!l || l.preco_comparacao >= vencedor.preco_comparacao * 0.995) return null;
  const { item, produto, oferta } = l;
  const unidade = lerPack(item.unidade)?.metrica ?? item.unidade ?? produto.metrica;
  const quantidade = Math.round(l.embalagens * conteudo(oferta, unidade, produto) * 1e6) / 1e6;
  const casas = vencedor.preco_comparacao < 1 ? 3 : 2;
  const marca = oferta.marca || oferta.nome;
  return { tipo: "formato_maior", produto_id: produto.id, variante: item.variante ?? null, oferta_id: oferta.id,
    custo_extra: euros(l.valor - vencedor.valor), pedido: { quantidade, unidade },
    mensagem: `Se levares ${String(Math.round(quantidade * 1000) / 1000).replace(".", ",")} ${PLURAL[unidade]}${marca ? ` (${marca})` : ""}, fica a `
      + `${numeroPt(l.preco_comparacao, casas)} €/${l.metrica} em vez de ${numeroPt(vencedor.preco_comparacao, casas)}. `
      + `Pagas ${numeroPt(euros(l.valor))} € em vez de ${numeroPt(euros(vencedor.valor))} €.` };
}

/**
 * Aviso contra a ilusão do preço: outra embalagem parece mais barata (na etiqueta, por litro…) mas
 * rende menos e sai mais cara na medida que conta.
 */
function notaIlusao(vencedor, candidatas, linhas) {
  const { produto, metrica } = vencedor;
  const nomeDe = (l) => l.oferta.marca || l.oferta.nome || "Outra embalagem";
  const nota = (l, mensagem) => ({ tipo: "ilusao", produto_id: produto.id, oferta_id: l.oferta.id, mensagem });
  const etiqueta = (l) => l.valor / l.embalagens;
  const enganos = candidatas.filter((l) => l !== vencedor && l.preco_comparacao > vencedor.preco_comparacao * 1.005).flatMap((l) => {
    if (metrica === "dose" && etiqueta(l) < etiqueta(vencedor)) return [{ l, porque: `custa menos (${numeroPt(euros(etiqueta(l)))} €)` }];
    const u = Object.keys(l.precos_unitarios).find((k) => k !== metrica && !(k === "un" && ["kg", "L"].includes(metrica)) && l.precos_unitarios[k] < vencedor.precos_unitarios[k] * 0.995);
    return u ? [{ l, porque: `é mais barato por ${NOME_UNIDADE[u]} (${numeroPt(l.precos_unitarios[u], casasDe(l.precos_unitarios[u]))} €/${u})` }] : [];
  }).sort((a, b) => etiqueta(a.l) - etiqueta(b.l));
  if (enganos.length) {
    const { l, porque } = enganos[0];
    const doses = conteudo(l.oferta, "dose");
    const rende = metrica === "dose" ? `${doses < conteudo(vencedor.oferta, "dose") ? "só dá" : "dá"} ${String(doses).replace(".", ",")} doses: ` : "";
    return nota(l, `Atenção: ${nomeDe(l)} ${porque}, mas ${rende}fica a ${numeroPt(l.preco_comparacao, 3)} €/${metrica} em vez de ${numeroPt(vencedor.preco_comparacao, 3)}.`);
  }
  if (metrica !== "dose") return null;
  const semDoses = linhas.filter((l) => !l.fiavel && l.precos_unitarios.L < vencedor.precos_unitarios.L).sort((a, b) => etiqueta(a) - etiqueta(b))[0];
  return semDoses ? nota(semDoses, `Atenção: ${nomeDe(semDoses)} é mais barato por litro, mas não indica as doses. Pode render menos.`) : null;
}

// Sem o tamanho nem palavras de publicidade, para ver se é o mesmo artigo noutro formato.
const semTamanho = (o) => `${o.marca ?? ""} ${o.nome ?? ""}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  .replace(/\b(pack|formato|familiar|economic[oa]|poupanca|maxi|mega|xx?l|leve \d+ pague \d+)\b/g, " ").replace(/[\d.,()x*+=]+\s*(kg|grs?|g|cl|ml|lts?|l|un|unidades|doses?|d|rolos?|caps|past|p)?\b/g, " ").replace(/[^a-z]+/g, " ").trim();
/** Formato "poupança" enganoso: a embalagem maior do mesmo artigo sai mais cara por kg, L, dose… do que a escolhida. */
function notaPoupancaEnganosa(vencedor, candidatas) {
  const { produto, metrica } = vencedor;
  const este = semTamanho(vencedor.oferta);
  const traz = (l) => conteudo(l.oferta, metrica, produto);
  if (!este || vencedor.oferta.a_peso) return null;
  const l = candidatas.filter((x) => !x.oferta.a_peso && x.metrica === metrica && traz(x) >= traz(vencedor) * 1.2 && semTamanho(x.oferta) === este
    && x.preco_comparacao > vencedor.preco_comparacao * 1.03).sort(porPreco)[0];
  if (!l) return null;
  const casas = vencedor.preco_comparacao < 1 ? 3 : 2;
  return { tipo: "poupanca_enganosa", produto_id: produto.id, oferta_id: l.oferta.id,
    mensagem: `Atenção: a embalagem maior de ${vencedor.oferta.nome || vencedor.oferta.marca} (${String(Math.round(traz(l) * 1000) / 1000).replace(".", ",")} ${PLURAL[metrica]}) não compensa: `
      + `fica a ${numeroPt(l.preco_comparacao, casas)} €/${metrica}, e a mais pequena a ${numeroPt(vencedor.preco_comparacao, casas)}.` };
}

/**
 * Pedidos em embalagens entre lojas: avisa quando a embalagem mais barata traz menos.
 * Recebe a linha de cada loja para o mesmo artigo e devolve Map(linha -> aviso).
 */
export function ilusaoEntreLojas(linhas, nomeLoja) {
  const avisos = new Map();
  for (const a of linhas) {
    if ((a.item.unidade ?? a.produto.metrica) !== "emb") continue;
    const traz = (l) => l.embalagens * conteudo(l.oferta, l.metrica, l.produto);
    const b = linhas.filter((x) => x.metrica === a.metrica && x.valor > a.valor && traz(x) > traz(a) && x.preco_comparacao < a.preco_comparacao * 0.995).sort(porPreco)[0];
    if (!b) continue;
    const texto = (l) => `${String(Math.round(traz(l) * 1000) / 1000).replace(".", ",")} ${PLURAL[a.metrica]}`;
    avisos.set(a, { tipo: "ilusao", produto_id: a.produto.id, oferta_id: a.oferta.id,
      mensagem: `Atenção: aqui pagas menos, mas só trazes ${texto(a)}, a ${numeroPt(a.preco_comparacao, 3)} €/${a.metrica}. `
        + `No ${nomeLoja(b.oferta.loja)} são ${texto(b)}, a ${numeroPt(b.preco_comparacao, 3)} €/${a.metrica}.` });
  }
  return avisos;
}

/** Na mesma loja: o escolhido custa mais na etiqueta, mas traz mais e sai mais barato pela medida. */
function notaPagaMais(vencedor, servem) {
  const m = vencedor.metrica;
  const traz = (l) => l.embalagens * conteudo(l.oferta, m, l.produto);
  const b = vencedor.oferta.a_peso ? null : servem.filter((l) => !l.oferta.a_peso && l.metrica === m && l.valor < vencedor.valor - 4 && traz(vencedor) > traz(l) * 1.005).sort((x, y) => x.valor - y.valor)[0];
  if (!b) return null;
  const casas = vencedor.preco_comparacao < 1 ? 3 : 2;
  const q = (l) => `${String(Math.round(traz(l) * 1000) / 1000).replace(".", ",")} ${PLURAL[m]}`;
  return { tipo: "porque", produto_id: vencedor.produto.id, oferta_id: vencedor.oferta.id,
    mensagem: `Porquê este? Pagas mais ${numeroPt(euros(vencedor.valor - b.valor))} €, mas trazes ${q(vencedor)} em vez de ${q(b)}. Cada ${NOME_UNIDADE[m]} sai a ${numeroPt(vencedor.preco_comparacao, casas)} € em vez de ${numeroPt(b.preco_comparacao, casas)} €.` };
}

const porPreco = (a, b) => a.preco_comparacao - b.preco_comparacao || a.valor - b.valor;
/**
 * Vencedor por preço unitário real, entre as embalagens que servem a quantidade pedida. Uma maior
 * só ganha se não custar mais; senão aparece como nota. Só se comparam ofertas na mesma métrica:
 * as que têm doses / peso escorrido têm prioridade sobre as que precisaram de fallback.
 */
export function escolherVencedor(item, produto, ofertas, cupoes = []) {
  const chave = chaveProduto(item.produto_id, item.variante);
  const aVenda = ofertas.filter((o) => !o.esgotado && !o.patrocinado && cent(o.preco_imediato ?? o.preco_normal) > 0 && chaveProduto(o.produto_id, o.variante) === chave);
  const linhasDe = (serve) => aVenda.filter((o) => serve(item, produto, o)).map((o) => criarLinha(item, produto, o, cupoes)).filter(Boolean);
  const certas = linhasDe(marcaServe);
  const outras = linhasDe(outroTamanho);
  const linhas = certas.length ? certas : outras;
  const fiaveis = linhas.filter((l) => l.fiavel);
  if (!linhas.length) return null;
  // Sem a medida habitual em nenhuma, compara-se pela medida que mais embalagens têm em comum.
  const comuns = Object.values(Object.groupBy(linhas, (l) => l.metrica)).sort((a, b) => b.length - a.length)[0];
  const candidatas = fiaveis.length ? fiaveis : comuns;
  const servem = doTamanhoPedido(candidatas);
  const pedido = servem.sort(porPreco)[0];
  const vencedor = candidatas.filter((l) => l.valor <= pedido.valor).sort(porPreco)[0];
  const notas = [oportunidade(item, produto, vencedor, servem, cupoes), notaFormatoMaior(vencedor, candidatas),
    notaIlusao(vencedor, candidatas, linhas), notaPoupancaEnganosa(vencedor, candidatas), notaPagaMais(vencedor, servem), certas.length ? notaOutroTamanho(vencedor, outras) : { tipo: "so_outro_tamanho", produto_id: produto.id, oferta_id: vencedor.oferta.id,
      mensagem: `Aqui conta o de ${escreverTamanho(tamanhoDe(vencedor.oferta, lerPack(item.unidade).metrica), lerPack(item.unidade).metrica)}, comparado por ${NOME_UNIDADE[lerPack(item.unidade).metrica]}: não há preço do tamanho que pediste (${escreverTamanho(lerPack(item.unidade), lerPack(item.unidade).metrica)}).` }].filter(Boolean);
  return notas.length ? { ...vencedor, avisos: [...vencedor.avisos, ...notas] } : vencedor;
}
