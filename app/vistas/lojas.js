import { html, euro, numero, nomeCompleto, nomeUnidade, dataPt, precoVelho } from "../util.js";
import { estado, alterar, loja, produto, categorias, chaveItem } from "../estado.js";
import { chaveProduto, pesavel, precoPorKg } from "../../motor/index.js";
import { calculo } from "../calculo.js";
import { ofertaPorId } from "../precos.js";
import { acoes as acoesCompra, riscar, tirarDoCarrinho } from "./compra.js";
import { toast } from "../dialogos.js";
import { planoPagamento, podeRegistar } from "./cartoes.js";
import { faixaTrocar } from "./listas.js";
import { esperaNaLoja, etiquetaOnde } from "./onde.js";
import { faixaNaHora, oportunidades, semResultado, valores, qtdTexto } from "./orcamento.js";

export const titulo = "Lista por loja";
export const precisaCalculo = true;

/** A recomendação só divide se passar a poupança mínima; quem quiser pode ver na mesma cada artigo na loja onde sai melhor. */
export const podeDividir = (r) => !r.recomendacao.dividir && !!r.melhor_loja_unica && r.divisao.lojas.length > 1 && r.divisao.poupanca > 0;
const conjunto = (plano) => plano === "recomendado" || plano === "dividir";
const planos = (r) => [...conjuntos(r), ...umaSo(r)];
const conjuntos = (r) => [["recomendado", "Recomendado"], ...(podeDividir(r) ? [["dividir", "Máxima poupança"]] : [])];
const umaSo = (r) => [...r.lojas.filter((l) => l.linhas.length || semPreco(r, l.loja).length).map((l) => [l.loja, `Tudo no ${loja(l.loja).nome}`])];
const vazia = (id) => ({ loja: id, linhas: [], em_falta: [], fora: [], avisos: [], taloes: [], pagamentos: [], pre_pagos: [], taxa_entrega: 0 });
/** Junta as lojas onde só há artigos sem preço: também é preciso ir lá. */
function lojasDoPlano(r, plano) {
  const l = comPreco(r, plano);
  const outras = r.pendentes.filter((x) => (conjunto(plano) || plano === x.loja) && !l.some((y) => y.loja === x.loja));
  return [...l, ...outras.map((x) => vazia(x.loja))];
}
const semPreco = (r, id) => r.pendentes.find((x) => x.loja === id)?.itens ?? [];
function comPreco(r, plano) {
  if (plano === "dividir") return r.divisao.lojas;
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
    const o = ofertaPorId(a.oferta_id);
    // Se o artigo estiver nos dois talões, cada visto vale só pela sua parte.
    const partes = l.taloes.flatMap((t) => t.artigos.filter((x) => x.oferta_id === a.oferta_id));
    const dividido = partes.length > 1;
    return { ...a, p, o, dividido, todas: partes.reduce((s, x) => s + x.embalagens, 0), chave: chaveRiscado(l, i, a) };
  }).sort((a, b) => (ordem.get(a.p.categoria) ?? 99) - (ordem.get(b.p.categoria) ?? 99) || a.p.nome.localeCompare(b.p.nome, "pt"));
}

const somar = (as) => as.reduce((s, a) => s + Math.round(a.valor * 100), 0) / 100;
/** Preço de cada um, quando se levam vários ou é a peso. Nas promoções de quantidade o preço por unidade varia. */
const cada = (a) => a.embalagens !== 1 && a.o && !a.o.promocao_quantidade ? `${euro(a.valor / a.embalagens)}${a.o.a_peso ? "/kg" : " cada"}` : "";
const porPesar = (a) => pesavel(a.o) && !itemDe(a)?.real;
const itemDe = (a) => estado.lista.find((i) => chaveItem(i) === chaveProduto(a.produto_id, a.variante));
/** O visto só risca; tocar no nome abre o artigo para confirmar preço, peso ou quantidade. */
const artigo = (lojaId, { k, oferta = "", n = "", parte = "" }, texto, valor) => html`<li class="artigo"><label><input type="checkbox" data-muda="riscar" data-k="${k}" data-o="${oferta}" data-n="${parte}" aria-label="No carrinho" ${estado.riscados[k] ? html`checked` : ""}></label>
  <button data-acao="artigo" data-k="${k}" data-o="${oferta}" data-n="${n}" data-loja="${lojaId}"><span>${texto}</span>${valor}</button></li>`;
const linha = (lojaId) => (a) => {
  const i = itemDe(a);
  const notas = [i?.extra && "fora do plano", a.o?.corrige && "preço corrigido por ti",
    !estado.riscados[a.chave] && precoVelho(a.o) && `preço de ${dataPt(a.o.data)}: confirma na prateleira`].filter(Boolean).join(" · ");
  const falta = porPesar(a);
  return artigo(lojaId, { k: a.chave, oferta: a.oferta_id, n: a.todas, parte: a.dividido ? a.embalagens : "" },
    html`<b>${i?.real?.kg ? `${numero(i.real.kg)} kg` : qtdTexto(a.embalagens, a.o?.a_peso)}</b> ${nomeCompleto(a.p, a.variante)}<small>${[a.o?.marca, a.o?.nome].filter((x) => x && x !== a.p.nome).join(" · ")}</small>${notas ? html`<small class="destaque-nota">${notas}</small>` : ""}`,
    html`<b class="valor">${falta ? "≈ " : ""}${euro(a.valor)}<small>${falta ? "por pesar" : i?.real?.kg && a.o ? `${euro(precoPorKg(a.o))}/kg` : cada(a)}</small></b>`);
};
// O que a pessoa fechou nesta compra. Ao abrir a app vem sempre tudo aberto. "loja|talão|categoria" ou "loja|talão|carrinho".
const fechadas = new Set();
const cabecalho = (k, nome, n) => html`<button class="fecha" data-acao="fechar-categoria" data-k="${k}" aria-expanded="${fechadas.has(k) ? "false" : "true"}"><span>${nome}</span><small>${n}</small></button>`;
function porApanhar(lojaId, i, as) {
  if (!as.length) return html`<p class="nota">Já tens tudo no carrinho.</p>`;
  const cs = [...new Set(as.map((a) => a.p.categoria))].map((c) => ({ k: `${lojaId}|${i}|${c}`, nome: estado.db.categorias.find((x) => x.id === c)?.nome ?? "Fora do plano", as: as.filter((a) => a.p.categoria === c) }));
  const abrir = cs.every((c) => fechadas.has(c.k));
  return html`${cs.length > 1 ? html`<button class="btn largo" data-acao="fechar-categorias" data-abrir="${abrir ? "1" : ""}" data-ks="${JSON.stringify(cs.map((c) => c.k))}">${abrir ? "Abrir todas as categorias" : "Encolher todas as categorias"}</button>` : ""}
    <ul>${cs.map((c) => html`<li class="corredor">${cabecalho(c.k, c.nome, `${c.as.length} por apanhar`)}</li>${fechadas.has(c.k) ? "" : c.as.map(linha(lojaId))}`)}</ul>`;
}
/** O que já foi riscado passa para baixo. Tirar o visto devolve o artigo à lista. */
function carrinho(lojaId, i, as) {
  const k = `${lojaId}|${i}|carrinho`;
  return as.length ? html`<div class="carrinho"><h4>${cabecalho(k, `🛒 No carrinho (${as.length})`, html`<b>${euro(somar(as))}</b>`)}</h4>${fechadas.has(k) ? "" : html`<ul>${as.map(linha(lojaId))}</ul>`}</div>` : "";
}
function blocoSemPreco(l, itens) {
  const as = itens.map((i) => ({ i, k: chaveRiscado(l, 0, i) }));
  const ver = ({ i, k }) => artigo(l.loja, { k }, html`<b>${numero(i.quantidade)} ${nomeUnidade(i.unidade, i.quantidade)}</b> ${nomeCompleto(produto(i.produto_id), i.variante)}<small>${etiquetaOnde(produto(i.produto_id), i)}</small>`,
    html`<small class="valor">sem preço<br>escrever</small>`);
  const feitos = as.filter((a) => estado.riscados[a.k]);
  return html`<div class="talao"><header><h3>Sem preço na app</h3></header><p class="nota">Não entram no total. Toca no nome e escreve o preço da etiqueta.</p><ul>${as.filter((a) => !estado.riscados[a.k]).map(ver)}</ul>
    ${feitos.length ? html`<div class="carrinho"><header><h4>🛒 No carrinho (${feitos.length})</h4></header><ul>${feitos.map(ver)}</ul></div>` : ""}</div>`;
}
const quantos = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
/** Quanto a caixa vai pedir pelo que já está no carrinho, o total previsto e o que falta para as contas estarem certas. */
function contas(r, l, i, as) {
  const t = l.taloes[i];
  const agora = r.carrinhos?.[l.loja]?.taloes[i];
  const feitos = as.filter((a) => estado.riscados[a.chave]);
  const semValor = semPreco(r, l.loja).filter((x) => estado.riscados[chaveRiscado(l, 0, x)]).length;
  const falta = [as.length - feitos.length && `${quantos(as.length - feitos.length, "artigo", "artigos")} por apanhar`,
    as.filter(porPesar).length && `${quantos(as.filter(porPesar).length, "artigo", "artigos")} por pesar`, semValor && `${quantos(semValor, "artigo", "artigos")} no carrinho sem preço`].filter(Boolean);
  const dinheiro = (x) => Math.abs((x?.valor_caixa ?? 0) - (x?.valor_compras ?? 0)) >= 0.01;
  const certas = !falta.length && Math.abs((agora?.valor_compras ?? 0) - t.valor_compras) < 0.005;
  return html`<div class="contas-loja ${certas ? "certas" : ""}">
    <div><span>Na caixa, com o que já tens no carrinho</span><b>${euro(agora?.valor_compras ?? 0)}</b></div>
    ${dinheiro(agora) ? html`<div><small>Com o cartão presente e os vales sai-te a</small><small>${euro(agora.valor_caixa)}</small></div>` : ""}
    ${certas ? "" : html`<div><span>Total previsto no fim</span><b>${euro(t.valor_compras)}</b></div>`}
    <p>${certas ? "✓ Contas certas: está tudo apanhado e confirmado." : falta.length ? `Falta: ${falta.join(", ")}.` : "A refazer as contas…"}</p></div>`;
}

const botoesPlano = (opcoes, ui) => opcoes.map(([k, t]) => html`<button class="chip" data-acao="plano" data-plano="${k}" aria-pressed="${k === ui.plano ? "true" : "false"}">${t}</button>`);
/** Com a compra dividida: a lista de uma loja de cada vez, para quem vai a cada uma em seu dia. */
function qualLoja(r, ls, ui) {
  if (ls.length < 2) return "";
  const conta = (l) => {
    const ks = [...l.taloes.flatMap((_, i) => artigos(l, i).map((a) => a.chave)), ...semPreco(r, l.loja).map((i) => chaveRiscado(l, 0, i))];
    const feitos = ks.filter((k) => estado.riscados[k]).length;
    return ks.length && feitos === ks.length ? "✓" : feitos ? `${feitos}/${ks.length}` : quantos(ks.length, "artigo", "artigos");
  };
  return html`<h2 class="qual-loja">A tua lista em cada loja</h2><div class="chips" role="group" aria-label="Ver a lista de">
    <button class="chip" data-acao="so-loja" data-loja="" aria-pressed="${ui.so ? "false" : "true"}">Todas</button>
    ${ls.map((l) => html`<button class="chip" data-acao="so-loja" data-loja="${l.loja}" aria-pressed="${ui.so === l.loja ? "true" : "false"}"><b>${loja(l.loja).nome}</b>&nbsp;· ${conta(l)}</button>`)}</div>`;
}

export function desenhar(ui) {
  const r = calculo.resultado;
  const vazio = !(estado.lista.length && r?.pendentes.length) && semResultado();
  if (vazio) return html`${faixaTrocar()}${vazio}${estado.db.lojas.map((l) => { const x = esperaNaLoja(l.id); return x && html`<h2 class="loja ${l.id}">${l.nome}</h2>${x}`; })}`;
  const opcoes = planos(r);
  if (!opcoes.some(([k]) => k === ui.plano)) ui.plano = "recomendado";
  const ls = lojasDoPlano(r, ui.plano);
  if (ls.length < 2 || !ls.some((l) => l.loja === ui.so)) ui.so = null;
  return html`${faixaTrocar()}${conjuntos(r).length > 1 || !conjunto(ui.plano) ? html`<div class="chips" role="group" aria-label="Plano de compras">${botoesPlano(conjuntos(r), ui)}</div>` : ""}${ui.plano === "dividir" ? html`<p class="nota">Uma lista para cada supermercado, com cada artigo onde sai melhor: ${r.divisao.lojas.map((l) => `${loja(l.loja).nome} ${euro(l.valor_caixa)}`).join(" + ")} = <b>${euro(r.divisao.valor_caixa)}</b>. Poupas ${euro(r.divisao.poupanca)} face a comprar tudo no ${loja(r.melhor_loja_unica).nome}${Math.abs(r.recomendacao.valor_caixa - r.divisao.valor_caixa - r.divisao.poupanca) >= 0.01 ? ", a contar com os bónus" : ""}.</p>` : ""}
    ${umaSo(r).length ? html`<details class="uma-so" data-det="uma-so" ${!conjunto(ui.plano) || ui.abertos.has("uma-so") ? html`open` : ""}><summary>Comprar a lista toda numa só loja</summary><div class="chips">${botoesPlano(umaSo(r), ui)}</div></details>` : ""}
    ${faixaNaHora()}${qualLoja(r, ls, ui)}
    ${ls.filter((l) => !ui.so || l.loja === ui.so).map((l) => html`<section>
      <h2 class="loja ${l.loja}">${loja(l.loja).nome}</h2>
      ${faltam(l, r).length ? html`<p class="alerta">Sem preço nesta loja: ${faltam(l, r).map((i) => nomeCompleto(produto(i.produto_id), i.variante)).join(", ")}</p>` : ""}
      <div class="acoes"><button class="btn principal" data-acao="ler-codigo" data-loja="${l.loja}">Ler código de barras</button><button class="btn" data-acao="juntar-artigo" data-loja="${l.loja}">+ Juntar artigo</button></div>
      ${oportunidades(l, ui)}
      ${l.taloes.map((t, i) => {
        const as = artigos(l, i);
        const feitos = as.filter((a) => estado.riscados[a.chave]);
        const prateleira = somar(as);
        return html`<div class="talao"><header><h3>${l.taloes.length > 1 ? t.nome : "Talão único"}</h3><span>${feitos.length}/${as.length}</span></header>
          ${porApanhar(l.loja, i, as.filter((a) => !estado.riscados[a.chave]))}
          ${carrinho(l.loja, i, feitos)}
          ${contas(r, l, i, as)}
          ${valores(t, ui, `${l.loja}-${i}`)}
          ${Math.abs(prateleira - t.valor_caixa) >= 0.01 ? html`<p class="nota">Na prateleira são ${euro(prateleira)}. O valor de cima já conta com os cupões e a forma de pagamento.</p>` : ""}
          ${t.patamares.filter((x) => x.blocos).length ? html`<p class="nota">Bónus: ${[t.patamares.reduce((s, x) => s + x.retorno_loja, 0), t.patamares.reduce((s, x) => s + x.retorno_combustivel, 0)]
            .map((v, k) => v && `${euro(v)} em ${k ? "combustível" : "loja"}`).filter(Boolean).join(" + ")}</p>` : ""}</div>`;
      })}
      ${semPreco(r, l.loja).length ? blocoSemPreco(l, semPreco(r, l.loja)) : ""}
      ${!conjunto(ui.plano) && l.fora.some((x) => !x.comprado) ? html`<p class="nota">Não estão aqui, porque só os compras noutra loja: ${l.fora.filter((x) => !x.comprado).map((x) => `${nomeCompleto(produto(x.produto_id), x.variante)} (${loja(x.loja).nome})`).join(", ")}.</p>` : ""}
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
  ...acoesCompra,
  "fechar-categoria": (el, ui) => { if (!fechadas.delete(el.dataset.k)) fechadas.add(el.dataset.k); ui.redesenhar(); },
  "fechar-categorias": (el, ui) => { for (const k of JSON.parse(el.dataset.ks)) if (el.dataset.abrir) fechadas.delete(k); else fechadas.add(k); ui.redesenhar(); },
  "so-loja": (el, ui) => { ui.so = el.dataset.loja || null; ui.redesenhar(); },
  plano: (el, ui) => { ui.plano = el.dataset.plano; ui.redesenhar(); },
  partilhar: async (el, ui) => {
    const texto = textoLista(lojasDoPlano(calculo.resultado, ui.plano).find((l) => l.loja === el.dataset.loja), semPreco(calculo.resultado, el.dataset.loja));
    try {
      if (navigator.share) await navigator.share({ text: texto });
      else { await navigator.clipboard.writeText(texto); toast("Lista copiada"); }
    } catch (e) { if (e.name !== "AbortError") toast("Não foi possível partilhar a lista"); }
  },
  "limpar-riscados": () => alterar((e) => { for (const k of Object.keys(e.riscados)) tirarDoCarrinho(e, k); }),
};
export const mudancas = {
  riscar: (el) => alterar((e) => {
    const { k, o, n } = el.dataset;
    if (el.checked) riscar(e, k, o, Number(n)); else tirarDoCarrinho(e, k);
  }),
};
