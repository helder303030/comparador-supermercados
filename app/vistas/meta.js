// Na Lista: a lista já chega ao valor da promoção (ex.: 200 € para o 15/15 com 2 cartões)? As contas fazem-se em segundo plano.
import { html, euro, hoje } from "../util.js";
import { estado, loja } from "../estado.js";
import { calculo, garantirCalculo } from "../calculo.js";
import { toast } from "../dialogos.js";
import { idAberta } from "../listas.js";
import { descreverCupao, nomePromocao } from "./descontos.js";
import { metasDoBonus } from "../../motor/index.js";

let antes = { lista: null, chegou: {} };
let relogio;

function texto(m) {
  const nome = loja(m.loja).nome;
  const promo = m.cupao ? `cupão ${descreverCupao(m.cupao)}` : nomePromocao(m.patamar);
  const ganhar = m.cupao ? html`usares o ${promo}` : html`${m.total > 1 ? "o máximo da " : "ganhares a "}${promo}`;
  const vezes = m.total > 1 && m.feitos ? html`<small>Já ganhas ${m.feitos} ${m.feitos === 1 ? "vez" : "vezes"} (por cada ${euro(m.limiar)}). Com os ${euro(m.meta)} ganhas ${m.total}.</small>` : "";
  const onde = m.no_plano ? "" : html`<small>É o valor se comprares a lista toda no ${nome}.</small>`;
  if (m.chegou) return html`<div class="meta chegou"><b>✓ ${nome}: já atingiste os ${euro(m.meta)}</b><span>Já podes ${m.cupao ? html`usar o ${promo}` : html`contar com ${m.total > 1 ? "o máximo da" : "a"} ${promo}`}. A lista tem ${euro(m.tem)}.</span>${onde}</div>`;
  const quase = m.tem >= m.meta;
  return html`<div class="meta"><b>${nome}: ${quase ? `já tens ${euro(m.tem)}, mas falta um bocadinho` : `ainda não atingiste os ${euro(m.meta)}`}</b>
    <span>${quase ? html`Dividido pelos cartões, um dos talões ainda não chega aos ${euro(m.limiar)}. Junta mais um artigo para ${ganhar}.`
      : html`Tens ${euro(m.tem)}. Faltam <strong>${euro(m.falta)}</strong> para ${ganhar}.`}</span>
    <progress max="${m.meta}" value="${Math.min(m.tem, m.meta)}" aria-label="${euro(m.tem)} de ${euro(m.meta)}"></progress>
    ${vezes}${onde}${m.tudo ? html`<small>Se comprares a lista toda lá, são ${euro(m.tudo)}.</small>` : ""}</div>`;
}

const pronto = () => calculo.resultado && !calculo.erro && calculo.lista === idAberta(estado);
/** O que se sabe agora; enquanto se refaz a conta fica a anterior, mas nunca a de outra lista. */
export function metas() {
  if (estado.lista.length && !calculo.erro && !pronto() && haPromocao()) return html`<div class="meta a-contar"><span>A fazer as contas desta lista…</span></div>`;
  const l = estado.lista.length && pronto() ? metasDoBonus(estado.db, calculo.resultado, hoje()) : [];
  const sem = calculo.resultado?.sem_preco?.length ?? 0;
  return l.length ? html`${l.map(texto)}<p class="nota">Conta o valor das compras, antes do cartão presente, dos vales e do que recebes de volta.${sem ? ` ${sem === 1 ? "1 artigo sem preço não conta" : `${sem} artigos sem preço não contam`}.` : ""}</p>` : "";
}

/** Chama-se quando a conta fica pronta: atualiza o aviso sem redesenhar a lista e diz quando se atinge o valor. */
export function metasProntas() {
  const el = document.getElementById("metas");
  if (el) el.innerHTML = metas();
  if (!pronto()) return;
  const lista = idAberta(estado);
  const agora = Object.fromEntries(metasDoBonus(estado.db, calculo.resultado, hoje()).map((m) => [`${m.loja}|${m.cupao?.id ?? ""}|${m.meta}`, m.chegou ? m : null]));
  const novas = antes.lista === lista ? Object.keys(agora).filter((l) => agora[l] && antes.chegou[l] === null) : [];
  antes = { lista, chegou: agora };
  if (novas.length) toast(`✓ Já atingiste os ${euro(agora[novas[0]].meta)} no ${loja(agora[novas[0]].loja).nome}`);
}

/** Sem promoções com valor máximo ligadas não há conta a fazer. */
const haPromocao = () => estado.db.perfis.some((p) => Object.values(estado.db.definicoes.perfis_ativos ?? {}).includes(p.id) && (p.camada_c?.patamares ?? []).some((x) => x.ativo !== false))
  || estado.db.cupoes.some((c) => c.minimo_compra > 0);
/** Espera que se acabe de mexer na lista para fazer a conta. */
export function contarMetas(calculado, naLista) {
  clearTimeout(relogio);
  if (!estado.lista.length || !haPromocao()) return;
  relogio = setTimeout(() => { if (naLista() && garantirCalculo(calculado)) metasProntas(); }, pronto() ? 400 : 0);
}
