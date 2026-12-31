// "Atualizar Continente": um artigo da lista de cada vez. A app abre a pesquisa certa; quem lê a página é a pessoa, com o atalho.
import { html, dataPt, euro, hoje, nomeCompleto } from "../util.js";
import { estado, chaveItem } from "../estado.js";
import { abrirDialogo } from "../dialogos.js";
import { imagemSegura } from "../precos.js";
import { colarContinente, noChrome } from "./continente.js";
import { porAtualizar, precoDe } from "../../motor/index.js";

// Por onde se vai, só neste telemóvel e só hoje: não é uma escolha. O preço guardado, esse, passa para todos.
const CHAVE = "continente-abertos";
function abertos() {
  try { const x = JSON.parse(localStorage.getItem(CHAVE)); return x?.dia === hoje() && Array.isArray(x.itens) ? x.itens : []; } catch { return []; }
}
function marcar(k) {
  try { localStorage.setItem(CHAVE, JSON.stringify({ dia: hoje(), itens: [...abertos().filter((x) => x !== k), k] })); } catch { /* sem espaço: só se perde a ordem */ }
}
/** Primeiro os que ainda não se abriram hoje. */
function fila() {
  const vistos = abertos();
  return porAtualizar(estado, "continente", hoje()).map((x) => ({ ...x, k: chaveItem(x.item), nome: nomeCompleto(x.produto, x.item.variante) }))
    .map((x) => ({ ...x, visto: vistos.indexOf(x.k) })).sort((a, b) => a.visto - b.visto);
}
export const quantosFaltam = () => fila().length;
/** O que se abriu há pouco e ainda não tem preço de hoje: o que se espera que o atalho traga. */
export const esperado = () => { const k = abertos().at(-1); return fila().find((x) => x.k === k) ?? null; };
/** Ainda há algum que hoje não se abriu? */
export const haSeguinte = () => fila().some((x) => x.visto < 0) && abertos().length > 0;

const endereco = (x) => noChrome(`https://www.continente.pt/pesquisa/?q=${encodeURIComponent(x.oferta?.nome || [x.produto.nome, x.item.variante].filter(Boolean).join(" "))}`);
const estadoDe = (x) => (x.oferta ? `${euro(precoDe(x.oferta))}, visto em ${dataPt(x.oferta.data)}` : "Ainda sem preço");

export function atualizarContinente(aoMudar = () => {}) {
  let primeiro = null;
  abrirDialogo({
    titulo: "Atualizar Continente",
    corpo: html`<div data-fila></div>
      <div class="acoes"><button type="button" class="btn" data-atalho>Ainda não tenho o atalho</button></div>`,
    aoAbrir: (form, d) => {
      const mostrar = () => {
        const f = fila();
        const [x, ...resto] = f;
        primeiro = x;
        form.querySelector("[data-fila]").innerHTML = !x ? html`<p><b>✓ Está tudo atualizado.</b></p><p class="nota">Os artigos da tua lista já têm preço de hoje no Continente.</p>`
          : html`<p class="nota">${f.length === 1 ? "Falta 1 artigo" : `Faltam ${f.length} artigos`} da tua lista.${x.visto >= 0 ? " Já os abriste todos hoje: se algum não existe no Continente, podes fechar." : ""}</p>
          <div class="topo-espera">${imagemSegura(x.oferta?.imagem) ? html`<div class="imagem"><img src="${x.oferta.imagem}" alt="" referrerpolicy="no-referrer"></div>` : html`<div class="imagem" aria-hidden="true">🛒</div>`}
            <div><b>${x.nome}</b><small>${x.oferta?.nome ? `${x.oferta.nome} · ` : ""}${estadoDe(x)}</small></div></div>
          <a class="btn principal largo" data-abrir="${x.k}" href="${endereco(x)}" target="_blank" rel="noopener noreferrer">Abrir no Continente</a>
          <ol class="passos"><li>Espera até veres os produtos.</li><li>Toca no endereço, em cima, escreve <b>precos</b> e toca no atalho com a estrela.</li><li>Confirma os preços. A app mostra logo o artigo seguinte.</li></ol>
          ${resto.length ? html`<button type="button" class="btn" data-saltar>Saltar este</button>
            <details><summary>${resto.length === 1 ? "Ver o outro" : `Ver os outros ${resto.length}`}</summary><ul>${resto.map((y) => html`<li class="linha"><span>${y.nome}<small>${estadoDe(y)}${y.visto >= 0 ? " · já aberto hoje" : ""}</small></span>
              <a class="btn" data-abrir="${y.k}" href="${endereco(y)}" target="_blank" rel="noopener noreferrer">Abrir</a></li>`)}</ul></details>` : ""}`;
      };
      form.addEventListener("click", (ev) => {
        const a = ev.target.closest("[data-abrir]");
        if (a) marcar(a.dataset.abrir);
        if (ev.target.closest("[data-saltar]")) { marcar(primeiro.k); mostrar(); }
        if (ev.target.closest("[data-atalho]")) { d.fechar(); colarContinente([], aoMudar, null, true); }
      });
      const aoVoltar = () => { if (!form.isConnected) return document.removeEventListener("visibilitychange", aoVoltar); if (!document.hidden) mostrar(); };
      document.addEventListener("visibilitychange", aoVoltar);
      mostrar();
    },
  });
}
