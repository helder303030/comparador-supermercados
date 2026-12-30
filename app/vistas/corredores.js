// Escolha do corredor e pesquisa, comuns à lista de compras e ao catálogo.
import { html, semAcentos } from "../util.js";
import { estado, categorias } from "../estado.js";

/** Faixa de botões: Todos, Na lista e um por corredor. */
export function corredores(ui, { naLista = null } = {}) {
  const opcoes = [["", "Todos"], ...(naLista ? [["lista", `Na lista (${naLista})`]] : []),
    ...categorias().filter((c) => estado.db.produtos.some((p) => p.categoria === c.id)).map((c) => [c.id, c.nome])];
  if (!opcoes.some(([k]) => k === ui.corredor)) ui.corredor = "";
  return html`<div class="chips corredores" role="group" aria-label="Corredores">${opcoes.map(([k, t]) =>
    html`<button class="chip" data-acao="corredor" data-v="${k}" aria-pressed="${k === ui.corredor ? "true" : "false"}">${t}</button>`)}</div>`;
}

/** Mostra só o corredor escolhido; uma pesquisa procura em todos. */
export function filtrarProdutos(raiz, ui) {
  const faixa = raiz.querySelector(".corredores");
  const escolhido = faixa.querySelector("[aria-pressed=true]");
  faixa.scrollLeft = escolhido.offsetLeft - faixa.offsetLeft - 16;
  const filtrar = () => {
    const alvo = semAcentos(ui.pesquisa.trim());
    let algum = false;
    for (const g of raiz.querySelectorAll(".grupo[data-cat]")) {
      let visiveis = 0;
      for (const li of g.querySelectorAll("li")) {
        li.hidden = alvo ? !li.dataset.nome.includes(alvo)
          : ui.corredor === "lista" ? !li.classList.contains("ativo") : !!ui.corredor && ui.corredor !== g.dataset.cat;
        if (!li.hidden) visiveis++;
      }
      g.hidden = !visiveis;
      algum ||= visiveis > 0;
    }
    faixa.hidden = !!alvo;
    raiz.querySelector("#sem-resultados").hidden = algum;
  };
  const el = raiz.querySelector("#pesquisa");
  el.addEventListener("input", () => { ui.pesquisa = el.value; filtrar(); });
  filtrar();
}
export const acoes = {
  corredor: (el, ui) => { ui.corredor = el.dataset.v; ui.redesenhar(); },
};
