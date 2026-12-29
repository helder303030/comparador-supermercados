import { html, numero, lerNumero, NOME_UNIDADE, semAcentos } from "../util.js";
import { estado, alterar, categorias, produto, novoItem, chaveItem } from "../estado.js";
import { toast } from "../dialogos.js";
import { formProduto } from "./catalogo.js";

export const titulo = "Lista de compras";
let pesquisa = "";
const PASSO = { kg: 0.25, L: 0.5, dose: 10, rolo: 2, un: 1, emb: 1 };
const passo = (i) => (i.unidade === produto(i.produto_id).metrica
  ? Math.min(PASSO[i.unidade], produto(i.produto_id).quantidade_padrao || Infinity) : PASSO[i.unidade] ?? 1);

function quantidade(i, p) {
  const k = chaveItem(i);
  const nome = i.variante ?? p.nome;
  return html`<div class="quantidade">
    ${i.variante ? html`<span class="qual">${i.variante}</span>` : ""}
    <button class="btn redondo" data-acao="menos" data-k="${k}" aria-label="Menos ${nome}">−</button>
    <input class="qtd" inputmode="decimal" data-muda="qtd" data-k="${k}" value="${numero(i.quantidade)}" aria-label="Quantidade de ${nome}">
    <button class="btn redondo" data-acao="mais" data-k="${k}" aria-label="Mais ${nome}">+</button>
    <select data-muda="unidade" data-k="${k}" aria-label="Unidade de ${nome}">
      ${[p.metrica, "emb"].map((u) => html`<option value="${u}" ${u === i.unidade ? html`selected` : ""}>${NOME_UNIDADE[u]}</option>`)}
    </select></div>`;
}

function linha(p) {
  const itens = estado.lista.filter((i) => i.produto_id === p.id);
  return html`<li class="produto ${itens.length ? "ativo" : ""}" data-nome="${semAcentos(`${p.nome} ${p.variantes.join(" ")}`)}">
    <label class="visto"><input type="checkbox" data-muda="produto" data-id="${p.id}" ${itens.length ? html`checked` : ""}>
      <span>${p.nome}</span></label>
    ${itens.length && p.variantes.length ? html`<div class="chips" role="group" aria-label="Variantes de ${p.nome}">
      ${p.variantes.map((v) => html`<button class="chip" data-acao="variante" data-id="${p.id}" data-v="${v}"
        aria-pressed="${itens.some((i) => i.variante === v) ? "true" : "false"}">${v}</button>`)}</div>` : ""}
    ${itens.map((i) => quantidade(i, p))}</li>`;
}

export function desenhar(ui) {
  const n = estado.lista.length;
  return html`
    <div class="barra"><input type="search" id="pesquisa" placeholder="Procurar produto" aria-label="Procurar produto" value="${pesquisa}">
      <button class="btn" data-acao="novo-produto">+ Novo</button></div>
    ${categorias().map((c) => {
      const ps = estado.db.produtos.filter((p) => p.categoria === c.id);
      const sel = estado.lista.filter((i) => produto(i.produto_id).categoria === c.id).length;
      return ps.length ? html`<details class="grupo" data-det="lista-${c.id}" ${ui.abertos.has(`lista-${c.id}`) ? html`open` : ""}>
        <summary><span>${c.nome}</span>${sel ? html`<b class="conta">${sel}</b>` : html`<small>${ps.length}</small>`}</summary>
        <ul>${ps.map(linha)}</ul></details>` : "";
    })}
    <p class="vazio" id="sem-resultados" hidden>Nenhum produto com esse nome. Usa “+ Novo” para o criar.</p>
    ${n ? html`<div class="resumo"><button class="btn" data-acao="limpar-lista">Limpar</button>
      <button class="btn principal" data-ir="orcamento">Comparar ${n} ${n === 1 ? "artigo" : "artigos"}</button></div>`
      : html`<p class="vazio">Abre uma categoria e escolhe o que precisas de comprar.</p>`}`;
}

export function depois(raiz, ui) {
  const filtrar = () => {
    const alvo = semAcentos(pesquisa.trim());
    let algum = false;
    for (const d of raiz.querySelectorAll("details.grupo")) {
      let visiveis = 0;
      for (const li of d.querySelectorAll("li")) {
        li.hidden = !!alvo && !li.dataset.nome.includes(alvo);
        if (!li.hidden) visiveis++;
      }
      d.hidden = !visiveis;
      algum ||= visiveis > 0;
      d.open = alvo ? visiveis > 0 : ui.abertos.has(d.dataset.det);
    }
    raiz.querySelector("#sem-resultados").hidden = algum;
  };
  const el = raiz.querySelector("#pesquisa");
  el.addEventListener("input", () => { pesquisa = el.value; ui.semRegisto = !!pesquisa; filtrar(); });
  ui.semRegisto = !!pesquisa;
  if (pesquisa) filtrar();
}

const item = (e, k) => e.lista.find((i) => chaveItem(i) === k);
const somar = (sinal) => (el) => alterar((e) => {
  const i = item(e, el.dataset.k);
  const p = passo(i);
  const novo = Math.round((i.quantidade + sinal * p) * 1000) / 1000;
  if (novo > 0) i.quantidade = novo;
  else e.lista = e.lista.filter((x) => x !== i);
});

export const acoes = {
  mais: somar(1),
  menos: somar(-1),
  variante: (el) => alterar((e) => {
    const { id, v } = el.dataset;
    const k = e.lista.findIndex((i) => i.produto_id === id && i.variante === v);
    if (k >= 0) e.lista.splice(k, 1);
    else e.lista.push(novoItem(produto(id), v));
  }),
  "novo-produto": () => formProduto(null, { nome: pesquisa, juntarALista: true }),
  "limpar-lista": () => {
    if (!confirm("Retirar todos os artigos da lista?")) return;
    alterar((e) => { e.lista = []; e.riscados = {}; });
    toast("Lista limpa");
  },
};
export const mudancas = {
  produto: (el) => alterar((e) => {
    const { id } = el.dataset;
    if (el.checked) e.lista.push(novoItem(produto(id)));
    else e.lista = e.lista.filter((i) => i.produto_id !== id);
  }),
  qtd: (el) => {
    const n = lerNumero(el.value);
    if (!(n > 0)) toast("A quantidade tem de ser maior do que zero");
    alterar((e) => { if (n > 0) item(e, el.dataset.k).quantidade = n; });
  },
  unidade: (el) => alterar((e) => {
    const i = item(e, el.dataset.k);
    i.unidade = el.value;
    i.quantidade = el.value === "emb" ? 1 : produto(i.produto_id).quantidade_padrao || 1;
  }),
};
