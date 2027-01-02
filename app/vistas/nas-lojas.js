// Por baixo de cada produto da lista: quanto custa em cada loja e qual é a mais barata.
import { html, euro, hoje, numero, textoPorque, NOME_UNIDADE } from "../util.js";
import { estado, loja } from "../estado.js";
import { ofertas, ofertaPorId, parecidas } from "../precos.js";
import { nasLojas } from "../../motor/index.js";

let memoria = { lidas: null, base: "", dia: null, feitos: new Map() };
/** Guarda o que já calculou: mudar a quantidade de um artigo não refaz os outros. */
function comparar(item) {
  const o = ofertas();
  const par = parecidas();
  const { perfis, definicoes, lojas, cupoes, cartoes } = estado.db;
  const p = estado.db.produtos.find((x) => x.id === item.produto_id);
  const base = JSON.stringify([perfis, definicoes, lojas, cupoes, cartoes]);
  if (memoria.lidas !== o || memoria.par !== par || memoria.base !== base || memoria.dia !== hoje()) memoria = { lidas: o, par, base, dia: hoje(), feitos: new Map() };
  const { foto, ...resto } = p;
  const k = JSON.stringify([item, resto]);
  if (!memoria.feitos.has(k)) memoria.feitos.set(k, nasLojas({ ...estado.db, ofertas: o, parecidas: par }, item, { hoje: hoje() }));
  return memoria.feitos.get(k);
}
// O Continente não deixa ler os preços: só aparece quando a pessoa já trouxe o dele.
const semPreco = (r) => r.faltam.filter((l) => l !== "continente");
const aprox = (o) => (ofertaPorId(o.oferta_id)?.a_peso ? "≈ " : "");

export function precosNasLojas(item) {
  const r = comparar(item);
  if (!r.opcoes.length) return html`<p class="nas-lojas nota">Ainda sem preço</p>`;
  return html`<div class="nas-lojas" role="group" aria-label="Preço em cada loja">${r.opcoes.map((o) => html`<div class="${o.loja === r.melhor ? "mais-barata" : ""}">
    <span class="loja ${o.loja}">${loja(o.loja).nome}</span><b>${aprox(o)}${euro(o.total)}</b>${o.parecido ? html`<small class="parecido">parecido: ${o.parecido}</small>` : ""}${r.por_medida && o.unitario ? html`<small class="medida">${euro(o.unitario)}/${o.metrica}</small>` : ""}${o.leva ? html`<small class="medida">traz ${numero(o.leva)} ${NOME_UNIDADE[item.unidade]}</small>` : ""}${o.loja === r.melhor ? html`<small>${r.por_medida ? `mais barato por ${o.metrica}` : "mais barato"}</small>` : ""}</div>`)}
    ${r.opcoes.length > 1 && !r.melhor ? html`<small class="igual">mesmo preço</small>` : ""}
    ${semPreco(r).map((l) => html`<div><span class="loja ${l}">${loja(l).nome}</span><small>sem preço</small></div>`)}${r.porque ? html`<small class="porque">${textoPorque(r.porque, (l) => loja(l).nome)}</small>` : ""}${r.mais.filter((j) => j.igual).map((j) => html`<small class="porque">${textoPorque(j, (l) => loja(l).nome)}</small>`)}</div>`;
}

/** Frase curta para quando se junta um produto. */
export function ondeMaisBarato(item) {
  const r = comparar(item);
  const [a] = r.opcoes;
  if (!a) return "Ainda sem preço.";
  if (r.por_medida && a.unitario) return `Mais barato por ${a.metrica} no ${loja(a.loja).nome}: ${euro(a.unitario)}/${a.metrica}.`;
  if (r.melhor) return `Mais barato no ${loja(a.loja).nome}: ${aprox(a)}${euro(a.total)}.`;
  return r.opcoes.length > 1 ? `Mesmo preço nas lojas: ${aprox(a)}${euro(a.total)}.` : `Só há preço no ${loja(a.loja).nome}: ${aprox(a)}${euro(a.total)}.`;
}
