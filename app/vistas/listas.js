import { html, dataHora } from "../util.js";
import { estado, alterar } from "../estado.js";
import { idAberta, listaAberta, guardarLista, novaLista, abrirLista, repetirLista, apagarLista, favoritos, novaComFavoritos } from "../listas.js";
import { abrirDialogo, campo, toast } from "../dialogos.js";

export const titulo = "As minhas listas";
export const nomeLista = (l) => l.nome || `Lista de ${dataHora(l.criada)}`;
const artigos = (n) => `${n} ${n === 1 ? "artigo" : "artigos"}`;

export function desenhar() {
  const aberta = idAberta(estado);
  const listas = [...estado.db.listas].sort((a, b) => (b.id === aberta) - (a.id === aberta) || (a.gravada < b.gravada ? 1 : -1));
  const solta = estado.lista.length > 0 && !listaAberta(estado); // lista anterior a haver listas gravadas
  return html`<div class="acoes"><button class="btn" data-ir="lista">‹ Lista</button><button class="btn principal" data-acao="nova-lista">+ Nova lista</button></div>
    ${listas.length || solta ? html`<ul class="listas">
      ${solta ? html`<li class="cartao"><button class="linha" data-ir="lista"><span><b>Lista atual</b><small>${artigos(estado.lista.length)} · por guardar</small></span><small>Editar ›</small></button></li>` : ""}
      ${listas.map((l) => html`<li class="cartao"><button class="linha" data-acao="abrir-lista" data-id="${l.id}">
        <span><b>${nomeLista(l)}</b><small>${artigos((l.id === aberta ? estado.lista : l.artigos).length)} · gravada a ${dataHora(l.gravada)}</small>
        ${l.id === aberta ? html`<small class="aberta">Aberta agora</small>` : ""}</span><small>Editar ›</small></button>
        <div class="acoes"><button class="btn" data-acao="nome-lista" data-id="${l.id}">Nome</button>
          <button class="btn" data-acao="repetir-lista" data-id="${l.id}">Repetir</button>
          <button class="btn perigo" data-acao="apagar-lista" data-id="${l.id}">Apagar</button></div></li>`)}</ul>
      <p class="nota">Tudo o que mudas fica logo gravado. “Repetir” faz uma cópia com a data de hoje e deixa a original como está.</p>`
      : html`<p class="vazio">Ainda não há listas. Escolhe artigos em “Lista” e eles aparecem aqui sozinhos.</p>`}`;
}

/** Faixa no topo da lista de compras: que lista está aberta e quando foi gravada. */
export function faixaLista() {
  const l = listaAberta(estado);
  const n = estado.db.listas.length;
  const guardadas = n ? html`<button class="btn" data-ir="listas">Guardadas (${n})</button>` : "";
  if (!l && !estado.lista.length) return html`<div class="linha faixa"><span><b>Lista nova</b></span>${guardadas}</div><button class="btn largo" data-ir="faturas">🧾 Fazer a lista com um talão</button>`;
  return html`<div class="linha faixa"><span><b>${l ? nomeLista(l) : "Lista atual"}</b><small>${l ? `Gravada a ${dataHora(l.gravada)}` : "Por guardar"}</small></span></div>
    <div class="barra dois"><button class="btn" data-acao="nova-lista">Nova lista</button>${guardadas}</div>`;
}

const formNome = (l, guardar) => abrirDialogo({
  titulo: "Guardar lista",
  corpo: campo("Nome", "nome", l?.nome ?? "", { ajuda: "Ex.: “Compras do mês”. Se deixares vazio, fica com a data e a hora." }),
  guardar: (f) => { guardar(f.elements.nome.value.trim()); toast("Lista guardada"); },
});
const lista = (e, id) => e.db.listas.find((l) => l.id === id);

export const acoes = {
  "guardar-lista": () => formNome(listaAberta(estado), (nome) => alterar((e) => guardarLista(e, nome), { contas: false })),
  "nome-lista": (el) => formNome(lista(estado, el.dataset.id), (nome) => alterar((e) => { lista(e, el.dataset.id).nome = nome; }, { contas: false })),
  "nova-lista": (el, ui) => {
    const criar = (como) => {
      const havia = estado.lista.length > 0;
      alterar(como);
      ui.ir("lista");
      if (como === novaComFavoritos) { ui.corredor = "lista"; ui.redesenhar(); }
      if (havia) toast("A lista anterior ficou guardada em Listas");
    };
    const n = favoritos(estado).length;
    if (!n) return criar(novaLista);
    abrirDialogo({
      titulo: "Nova lista",
      corpo: html`<button type="button" class="btn principal largo" data-com>★ Com os favoritos (${artigos(n)})</button>
        <p class="nota">Depois tiras o que não precisas e juntas o que falta.</p>
        <button type="button" class="btn largo" data-vazia>Vazia</button>`,
      aoAbrir: (form, d) => {
        form.querySelector("[data-com]").addEventListener("click", () => { d.fechar(); criar(novaComFavoritos); });
        form.querySelector("[data-vazia]").addEventListener("click", () => { d.fechar(); criar(novaLista); });
      },
    });
  },
  "abrir-lista": (el, ui) => { alterar((e) => abrirLista(e, el.dataset.id)); ui.ir("lista"); },
  "repetir-lista": (el, ui) => { alterar((e) => repetirLista(e, el.dataset.id)); ui.ir("lista"); toast("Cópia criada"); },
  "apagar-lista": (el) => {
    if (!confirm(`Apagar "${nomeLista(lista(estado, el.dataset.id))}"?`)) return;
    alterar((e) => apagarLista(e, el.dataset.id));
    toast("Lista apagada");
  },
};
export const mudancas = {};
