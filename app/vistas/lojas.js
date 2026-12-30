import { html, euro, numero, nomeCompleto, NOME_UNIDADE } from "../util.js";
import { estado, alterar, loja, produto, categorias } from "../estado.js";
import { chaveProduto } from "../../motor/index.js";
import { calculo } from "../calculo.js";
import { ofertas } from "../precos.js";
import { toast } from "../dialogos.js";
import { planoPagamento, podeRegistar } from "./cartoes.js";
import { esperaNaLoja, etiquetaOnde, marcarComprado } from "./onde.js";
import { oportunidades, semResultado, tresValores, qtdTexto } from "./orcamento.js";

export const titulo = "Lista por loja";
export const precisaCalculo = true;

const planos = (r) => [["recomendado", "Recomendado"], ...r.lojas.filter((l) => l.linhas.length || semPreco(r, l.loja).length).map((l) => [l.loja, loja(l.loja).nome])];
const vazia = (id) => ({ loja: id, linhas: [], em_falta: [], fora: [], avisos: [], taloes: [], pagamentos: [], pre_pagos: [], taxa_entrega: 0 });
/** Junta as lojas onde só há artigos sem preço: também é preciso ir lá. */
function lojasDoPlano(r, plano) {
  const l = comPreco(r, plano);
  const outras = r.pendentes.filter((x) => (plano === "recomendado" || plano === x.loja) && !l.some((y) => y.loja === x.loja));
  return [...l, ...outras.map((x) => vazia(x.loja))];
}
const semPreco = (r, id) => r.pendentes.find((x) => x.loja === id)?.itens ?? [];
function comPreco(r, plano) {
  if (plano !== "recomendado") return r.lojas.filter((l) => l.loja === plano);
  if (r.recomendacao.dividir || !r.melhor_loja_unica) return r.divisao.lojas;
  return r.lojas.filter((l) => l.loja === r.melhor_loja_unica);
}

/** Se os preços mudarem, o artigo já riscado pode passar para outro talão da mesma loja: o risco vai com ele. */
function chaveRiscado(l, i, a) {
  const k = chaveProduto(a.produto_id, a.variante);
  const antiga = Object.keys(estado.riscados).find((x) => x.startsWith(`${l.loja}|`) && x.endsWith(`|${k}`));
  const so = l.taloes.filter((t) => t.artigos.some((x) => chaveProduto(x.produto_id, x.variante) === k)).length < 2;
  return (so && antiga) || `${l.loja}|${i}|${k}`;
}
/** Artigos de um talão, pela ordem dos corredores. */
function artigos(l, i) {
  const ordem = new Map(categorias().map((c, k) => [c.id, k]));
  return l.taloes[i].artigos.map((a) => {
    const p = produto(a.produto_id);
    const o = ofertas().find((x) => x.id === a.oferta_id);
    return { ...a, p, o, chave: chaveRiscado(l, i, a) };
  }).sort((a, b) => ordem.get(a.p.categoria) - ordem.get(b.p.categoria) || a.p.nome.localeCompare(b.p.nome, "pt"));
}

const somar = (as) => as.reduce((s, a) => s + Math.round(a.valor * 100), 0) / 100;
/** Preço de cada um, quando se levam vários ou é a peso. Nas promoções de quantidade o preço por unidade varia. */
const cada = (a) => a.embalagens !== 1 && a.o && !a.o.promocao_quantidade ? `${euro(a.valor / a.embalagens)}${a.o.a_peso ? "/kg" : " cada"}` : "";
const artigo = (k, texto, valor) => html`<li><label class="visto"><input type="checkbox" data-muda="riscar" data-k="${k}" ${estado.riscados[k] ? html`checked` : ""}>
  <span>${texto}</span>${valor}</label></li>`;
const linha = (a) => artigo(a.chave, html`<b>${qtdTexto(a.embalagens, a.o?.a_peso)}</b> ${nomeCompleto(a.p, a.variante)}<small>${[a.o?.marca, a.o?.nome].filter(Boolean).join(" · ")}</small>`,
  html`<b class="valor">${euro(a.valor)}<small>${cada(a)}</small></b>`);
function porApanhar(as) {
  let categoria = null;
  return as.length ? html`<ul>${as.map((a) => {
    const nova = a.p.categoria !== categoria;
    categoria = a.p.categoria;
    return html`${nova ? html`<li class="corredor">${estado.db.categorias.find((c) => c.id === categoria)?.nome}</li>` : ""}${linha(a)}`;
  })}</ul>` : html`<p class="nota">Já tens tudo no carrinho.</p>`;
}
/** O que já foi riscado passa para baixo. Tirar o visto devolve o artigo à lista. */
const carrinho = (as) => (as.length ? html`<div class="carrinho"><header><h4>🛒 No carrinho (${as.length})</h4><b>${euro(somar(as))}</b></header><ul>${as.map(linha)}</ul></div>` : "");
function blocoSemPreco(l, itens) {
  const as = itens.map((i) => ({ i, k: chaveRiscado(l, 0, i) }));
  const ver = ({ i, k }) => artigo(k, html`<b>${numero(i.quantidade)} ${NOME_UNIDADE[i.unidade]}</b> ${nomeCompleto(produto(i.produto_id), i.variante)}<small>${etiquetaOnde(produto(i.produto_id), i)}</small>`,
    html`<small class="valor">sem preço</small>`);
  const feitos = as.filter((a) => estado.riscados[a.k]);
  return html`<div class="talao"><header><h3>Sem preço na app</h3></header><p class="nota">Não entram no total.</p><ul>${as.filter((a) => !estado.riscados[a.k]).map(ver)}</ul>
    ${feitos.length ? html`<div class="carrinho"><header><h4>🛒 No carrinho (${feitos.length})</h4></header><ul>${feitos.map(ver)}</ul></div>` : ""}</div>`;
}

export function desenhar(ui) {
  const r = calculo.resultado;
  const vazio = !(estado.lista.length && r?.pendentes.length) && semResultado();
  if (vazio) return html`${vazio}${estado.db.lojas.map((l) => { const x = esperaNaLoja(l.id); return x && html`<h2 class="loja ${l.id}">${l.nome}</h2>${x}`; })}`;
  const opcoes = planos(r);
  if (!opcoes.some(([k]) => k === ui.plano)) ui.plano = "recomendado";
  return html`<div class="chips" role="group" aria-label="Plano de compras">${opcoes.map(([k, t]) => html`<button class="chip" data-acao="plano" data-plano="${k}" aria-pressed="${k === ui.plano ? "true" : "false"}">${t}</button>`)}</div>
    ${lojasDoPlano(r, ui.plano).map((l) => html`<section>
      <h2 class="loja ${l.loja}">${loja(l.loja).nome}</h2>
      ${faltam(l, r).length ? html`<p class="alerta">Sem preço nesta loja: ${faltam(l, r).map((i) => nomeCompleto(produto(i.produto_id), i.variante)).join(", ")}</p>` : ""}
      ${oportunidades(l)}
      ${l.taloes.map((t, i) => {
        const as = artigos(l, i);
        const feitos = as.filter((a) => estado.riscados[a.chave]);
        const prateleira = somar(as);
        return html`<div class="talao"><header><h3>${l.taloes.length > 1 ? t.nome : "Talão único"}</h3><span>${feitos.length}/${as.length}</span></header>
          ${porApanhar(as.filter((a) => !estado.riscados[a.chave]))}
          ${carrinho(feitos)}
          ${tresValores(t)}
          ${Math.abs(prateleira - t.valor_caixa) >= 0.01 ? html`<p class="nota">Na prateleira são ${euro(prateleira)}. O Valor de Caixa já conta com os cupões e a forma de pagamento.</p>` : ""}
          ${t.patamares.filter((x) => x.blocos).length ? html`<p class="nota">Bónus: ${[t.patamares.reduce((s, x) => s + x.retorno_loja, 0), t.patamares.reduce((s, x) => s + x.retorno_combustivel, 0)]
            .map((v, k) => v && `${euro(v)} em ${k ? "combustível" : "loja"}`).filter(Boolean).join(" + ")}</p>` : ""}</div>`;
      })}
      ${semPreco(r, l.loja).length ? blocoSemPreco(l, semPreco(r, l.loja)) : ""}
      ${ui.plano !== "recomendado" && l.fora.some((x) => !x.comprado) ? html`<p class="nota">Não estão aqui, porque só os compras noutra loja: ${l.fora.filter((x) => !x.comprado).map((x) => `${nomeCompleto(produto(x.produto_id), x.variante)} (${loja(x.loja).nome})`).join(", ")}.</p>` : ""}
      ${l.taxa_entrega ? html`<p class="nota">Acresce a taxa de entrega: ${euro(l.taxa_entrega)}</p>` : ""}
      ${planoPagamento(l)}
      <div class="acoes"><button class="btn" data-acao="partilhar" data-loja="${l.loja}">Partilhar lista</button>
        ${podeRegistar(l) ? html`<button class="btn" data-acao="registar-compra" data-loja="${l.loja}" data-divisao="${r.divisao.lojas.includes(l) ? "1" : ""}">Já paguei: registar</button>` : ""}</div>
      ${esperaNaLoja(l.loja)}</section>`)}
    ${Object.keys(estado.riscados).length ? html`<div class="acoes"><button class="btn" data-acao="limpar-riscados">Limpar riscados</button></div>` : ""}`;
}

const faltam = (l, r) => l.em_falta.filter((i) => !semPreco(r, l.loja).some((x) => x.produto_id === i.produto_id && x.variante === i.variante));

export function textoLista(l, sem = []) {
  return [loja(l.loja).nome, ...l.taloes.flatMap((t, i) => [...(l.taloes.length > 1 ? ["", t.nome] : [""]),
    ...artigos(l, i).map((a) => `- ${qtdTexto(a.embalagens, a.o?.a_peso)} ${nomeCompleto(a.p, a.variante)}${a.o?.marca ? ` (${a.o.marca})` : ""}`)]),
    ...sem.map((i) => `- ${nomeCompleto(produto(i.produto_id), i.variante)}`)].join("\n");
}
export const acoes = {
  plano: (el, ui) => { ui.plano = el.dataset.plano; ui.redesenhar(); },
  partilhar: async (el, ui) => {
    const texto = textoLista(lojasDoPlano(calculo.resultado, ui.plano).find((l) => l.loja === el.dataset.loja), semPreco(calculo.resultado, el.dataset.loja));
    try {
      if (navigator.share) await navigator.share({ text: texto });
      else { await navigator.clipboard.writeText(texto); toast("Lista copiada"); }
    } catch (e) { if (e.name !== "AbortError") toast("Não foi possível partilhar a lista"); }
  },
  "limpar-riscados": () => alterar((e) => { e.riscados = {}; }, { contas: false }),
};
export const mudancas = {
  riscar: (el) => alterar((e) => {
    const { k } = el.dataset;
    if (el.checked) e.riscados[k] = true; else delete e.riscados[k];
    marcarComprado(e, k.split("|").slice(2).join("|"), el.checked);
  }, { contas: false }),
};
