import { html, euro, nomeCompleto } from "../util.js";
import { estado, alterar, loja, produto, categorias } from "../estado.js";
import { chaveProduto } from "../../motor/index.js";
import { calculo } from "../calculo.js";
import { ofertas } from "../precos.js";
import { toast } from "../dialogos.js";
import { planoPagamento, podeRegistar } from "./cartoes.js";
import { oportunidades, semResultado, tresValores, qtdTexto } from "./orcamento.js";

export const titulo = "Lista por loja";
export const precisaCalculo = true;

const planos = (r) => [["recomendado", "Recomendado"], ...r.lojas.filter((l) => l.linhas.length).map((l) => [l.loja, loja(l.loja).nome])];
function lojasDoPlano(r, plano) {
  if (plano !== "recomendado") return r.lojas.filter((l) => l.loja === plano);
  if (r.recomendacao.dividir || !r.melhor_loja_unica) return r.divisao.lojas;
  return r.lojas.filter((l) => l.loja === r.melhor_loja_unica);
}

/** Artigos de um talão, pela ordem dos corredores. */
function artigos(l, i) {
  const ordem = new Map(categorias().map((c, k) => [c.id, k]));
  return l.taloes[i].artigos.map((a) => {
    const p = produto(a.produto_id);
    const o = ofertas().find((x) => x.id === a.oferta_id);
    return { ...a, p, o, chave: `${l.loja}|${i}|${chaveProduto(a.produto_id, a.variante)}` };
  }).sort((a, b) => ordem.get(a.p.categoria) - ordem.get(b.p.categoria) || a.p.nome.localeCompare(b.p.nome, "pt"));
}

export function desenhar(ui) {
  const vazio = semResultado();
  if (vazio) return vazio;
  const r = calculo.resultado;
  const opcoes = planos(r);
  if (!opcoes.some(([k]) => k === ui.plano)) ui.plano = "recomendado";
  return html`<div class="chips" role="group" aria-label="Plano de compras">${opcoes.map(([k, t]) => html`<button class="chip" data-acao="plano" data-plano="${k}" aria-pressed="${k === ui.plano ? "true" : "false"}">${t}</button>`)}</div>
    ${lojasDoPlano(r, ui.plano).map((l) => html`<section>
      <h2 class="loja ${l.loja}">${loja(l.loja).nome}</h2>
      ${l.em_falta.length ? html`<p class="alerta">Sem preço nesta loja: ${l.em_falta.map((i) => nomeCompleto(produto(i.produto_id), i.variante)).join(", ")}</p>` : ""}
      ${oportunidades(l)}
      ${l.taloes.map((t, i) => {
        const as = artigos(l, i);
        const feitos = as.filter((a) => estado.riscados[a.chave]).length;
        let categoria = null;
        return html`<div class="talao"><header><h3>${l.taloes.length > 1 ? t.nome : "Talão único"}</h3><span>${feitos}/${as.length}</span></header>
          <ul>${as.map((a) => {
            const nova = a.p.categoria !== categoria;
            categoria = a.p.categoria;
            return html`${nova ? html`<li class="corredor">${estado.db.categorias.find((c) => c.id === categoria)?.nome}</li>` : ""}
              <li><label class="visto"><input type="checkbox" data-muda="riscar" data-k="${a.chave}" ${estado.riscados[a.chave] ? html`checked` : ""}>
                <span><b>${qtdTexto(a.embalagens, a.o?.a_peso)}</b> ${nomeCompleto(a.p, a.variante)}<small>${[a.o?.marca, a.o?.nome].filter(Boolean).join(" · ")}</small></span></label></li>`;
          })}</ul>
          ${tresValores(t)}
          ${t.patamares.filter((x) => x.blocos).length ? html`<p class="nota">Bónus: ${[t.patamares.reduce((s, x) => s + x.retorno_loja, 0), t.patamares.reduce((s, x) => s + x.retorno_combustivel, 0)]
            .map((v, k) => v && `${euro(v)} em ${k ? "combustível" : "loja"}`).filter(Boolean).join(" + ")}</p>` : ""}</div>`;
      })}
      ${l.taxa_entrega ? html`<p class="nota">Acresce a taxa de entrega: ${euro(l.taxa_entrega)}</p>` : ""}
      ${planoPagamento(l)}
      <div class="acoes"><button class="btn" data-acao="partilhar" data-loja="${l.loja}">Partilhar lista</button>
        ${podeRegistar(l) ? html`<button class="btn" data-acao="registar-compra" data-loja="${l.loja}" data-divisao="${r.divisao.lojas.includes(l) ? "1" : ""}">Já paguei: registar</button>` : ""}</div></section>`)}
    ${Object.keys(estado.riscados).length ? html`<div class="acoes"><button class="btn" data-acao="limpar-riscados">Limpar riscados</button></div>` : ""}`;
}

export function textoLista(l) {
  return [loja(l.loja).nome, ...l.taloes.flatMap((t, i) => [...(l.taloes.length > 1 ? ["", t.nome] : [""]),
    ...artigos(l, i).map((a) => `- ${qtdTexto(a.embalagens, a.o?.a_peso)} ${nomeCompleto(a.p, a.variante)}${a.o?.marca ? ` (${a.o.marca})` : ""}`)])].join("\n");
}
export const acoes = {
  plano: (el, ui) => { ui.plano = el.dataset.plano; ui.redesenhar(); },
  partilhar: async (el, ui) => {
    const texto = textoLista(lojasDoPlano(calculo.resultado, ui.plano).find((l) => l.loja === el.dataset.loja));
    try {
      if (navigator.share) await navigator.share({ text: texto });
      else { await navigator.clipboard.writeText(texto); toast("Lista copiada"); }
    } catch (e) { if (e.name !== "AbortError") toast("Não foi possível partilhar a lista"); }
  },
  "limpar-riscados": () => alterar((e) => { e.riscados = {}; }, { contas: false }),
};
export const mudancas = {
  riscar: (el) => alterar((e) => { if (el.checked) e.riscados[el.dataset.k] = true; else delete e.riscados[el.dataset.k]; }, { contas: false }),
};
