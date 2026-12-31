// Corredores que abrem e fecham (um de cada vez) e pesquisa, comuns à lista de compras e ao catálogo.
// `ui.corredor`: "" = tudo recolhido, id do corredor aberto, "lista" = só o que está na lista ou "favoritos".
import { html, semAcentos } from "../util.js";
import { estado, categorias } from "../estado.js";

/** "Na lista" e "Favoritos" vêm sempre com as categorias abertas ao abrir a app; a pessoa fecha e abre as que quer (pedido em 31/12/2026). */
const SO = { lista: "ativo", favoritos: "favorito" };
const encolhidas = new Set();
/** Categorias que aparecem em "Na lista" ou em "Favoritos". */
function categoriasDe(ui) {
  const naLista = new Set(estado.lista.map((i) => i.produto_id));
  const servem = new Set(estado.db.produtos.filter((p) => (ui.corredor === "lista" ? naLista.has(p.id) : p.favorito?.length)).map((p) => p.categoria));
  return categorias().map((c) => c.id).filter((c) => servem.has(c));
}
/** Botão que encolhe ou abre todas as categorias de uma vez. */
export function botaoEncolher(ui) {
  const cs = SO[ui.corredor] ? categoriasDe(ui) : [];
  if (cs.length < 2) return "";
  const abrir = cs.every((c) => encolhidas.has(c));
  return html`<button class="btn largo" data-acao="encolher-tudo" data-abrir="${abrir ? "1" : ""}">${abrir ? "Abrir todas as categorias" : "Encolher todas as categorias"}</button>`;
}

/** Atalho entre os corredores, os favoritos e só o que está na lista. */
export function filtroLista(ui, n, favoritos) {
  if ((!n && ui.corredor === "lista") || (!favoritos && ui.corredor === "favoritos")) ui.corredor = "";
  if (!n && !favoritos) return "";
  const botao = (v, t, sim = ui.corredor === v) => html`<button class="chip" data-acao="corredor" data-v="${v}" aria-pressed="${sim ? "true" : "false"}">${t}</button>`;
  return html`<div class="chips corredores" role="group" aria-label="Mostrar">
    ${botao("", "Corredores", !["lista", "favoritos"].includes(ui.corredor))}${favoritos ? botao("favoritos", `★ Favoritos (${favoritos})`) : ""}${n ? botao("lista", `Na lista (${n})`) : ""}</div>`;
}

/** Um corredor por categoria. `nota(produtos)` é o texto pequeno do cabeçalho. */
export function corredores(ui, { classe = "", linha, nota }) {
  return categorias().map((c) => {
    const produtos = estado.db.produtos.filter((p) => p.categoria === c.id);
    return produtos.length ? html`<section class="grupo seccao" data-cat="${c.id}">
      <h2><button data-acao="abrir-corredor" data-v="${c.id}" aria-expanded="false" aria-controls="corredor-${c.id}"><span>${c.nome}</span><small>${nota(ui.corredor === "favoritos" && !ui.pesquisa.trim() ? produtos.filter((p) => p.favorito?.length) : produtos)}</small></button></h2>
      <ul class="${classe}" id="corredor-${c.id}">${produtos.map(linha)}</ul></section>` : "";
  });
}

/** Mostra o corredor aberto; a pesquisa procura em todos, e "Na lista" e "Favoritos" abrem os que a pessoa não encolheu. */
export function filtrarProdutos(raiz, ui) {
  const filtrar = () => {
    const alvo = semAcentos(ui.pesquisa.trim());
    const so = !alvo && SO[ui.corredor];
    let algum = false;
    for (const g of raiz.querySelectorAll(".seccao")) {
      let visiveis = 0;
      for (const li of g.querySelectorAll("li")) {
        li.hidden = alvo ? !li.dataset.nome.includes(alvo) : !!so && !li.classList.contains(so);
        if (!li.hidden) visiveis++;
      }
      const aberto = !!alvo || (so ? !encolhidas.has(g.dataset.cat) : ui.corredor === g.dataset.cat);
      g.hidden = !visiveis;
      g.querySelector("ul").hidden = !aberto;
      const botao = g.querySelector("h2 button");
      botao.setAttribute("aria-expanded", String(aberto));
      botao.disabled = !!alvo;
      algum ||= visiveis > 0;
    }
    const faixa = raiz.querySelector(".corredores");
    if (faixa) faixa.hidden = !!alvo;
    // A pesquisar, os resultados vêm logo por baixo da caixa.
    const outros = raiz.querySelector("#fora-da-pesquisa");
    if (outros) outros.hidden = !!alvo;
    raiz.querySelector("#sem-resultados").hidden = algum;
  };
  const el = raiz.querySelector("#pesquisa");
  el.addEventListener("input", () => { ui.pesquisa = el.value; filtrar(); });
  filtrar();
}
export const acoes = {
  corredor: (el, ui) => { ui.corredor = el.dataset.v; ui.redesenhar(); },
  "encolher-tudo": (el, ui) => {
    for (const c of categoriasDe(ui)) if (el.dataset.abrir) encolhidas.delete(c); else encolhidas.add(c);
    ui.redesenhar();
  },
  "abrir-corredor": (el, ui) => {
    const { v } = el.dataset;
    const antes = el.getBoundingClientRect().top;
    if (SO[ui.corredor]) {
      if (!encolhidas.delete(v)) encolhidas.add(v);
        ui.redesenhar();
      const agora = document.querySelector(`.seccao[data-cat="${CSS.escape(v)}"]`);
      return scrollBy(0, agora.getBoundingClientRect().top - antes);
    }
    ui.corredor = ui.corredor === v ? "" : v;
    ui.redesenhar();
    // Ao recolher o corredor de cima, o que se tocou não pode fugir do ecrã.
    const novo = document.querySelector(`.seccao[data-cat="${CSS.escape(v)}"]`);
    if (ui.corredor) novo.scrollIntoView({ block: "start" });
    else scrollBy(0, novo.getBoundingClientRect().top - antes);
  },
};
