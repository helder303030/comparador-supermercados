import { html, euro, numero, dataPt, hoje, uid } from "../util.js";
import { estado, alterar, loja } from "../estado.js";
import { abrirDialogo, campo, escolha, valorNumero, toast } from "../dialogos.js";
import { cashbackRestante, cashbackGanho } from "../../motor/index.js";
import { calculo } from "../calculo.js";

export const cartao = (id) => estado.db.cartoes.find((c) => c.id === id);
const restante = (c) => cashbackRestante(c, estado.db.movimentos, hoje()) / 100;

/** "3% · faltam 8,40 € de 15,00 € este mês" */
export function situacao(c) {
  if (!c.cashback_pct) return "Débito, sem cashback";
  const r = restante(c);
  if (r === Infinity) return `${numero(c.cashback_pct)}% de cashback, sem limite`;
  if (r <= 0) return `${numero(c.cashback_pct)}% · limite deste mês atingido`;
  return `${numero(c.cashback_pct)}% · faltam ${euro(r)} de ${euro(c.limite_mensal)} (${euro((r * 100) / c.cashback_pct)} em compras)`;
}

export const seccaoCartoes = () => html`<section class="cartao"><h2>Os meus cartões</h2>
  ${estado.db.cartoes.length ? html`<ul>${estado.db.cartoes.map((c) => html`<li><button class="linha" data-acao="abrir-cartao" data-id="${c.id}">
    <span><b>${c.nome}</b><small>${situacao(c)}</small></span><small>Abrir ›</small></button></li>`)}</ul>`
    : html`<p class="nota">Junta os cartões com que pagas. Dás o nome, a percentagem de cashback e o limite mensal, e a app diz quanto falta.</p>`}
  <div class="acoes"><button class="btn" data-acao="novo-cartao">+ Cartão</button>
    ${estado.db.cartoes.length ? html`<button class="btn" data-acao="registar-gasto">Registar pagamento</button>` : ""}</div></section>`;

/** Escolha do cartão para um uso, com um segundo cartão para quando o limite acabar. */
export function escolherCartoes(p, uso, rotulo) {
  const ids = (p.pagamento?.[uso] ?? []).filter(cartao);
  const lista = (pos, titulo, opcoes, vazio) => html`<label class="campo ${pos ? "recuado" : ""}"><span>${titulo}</span>
    <select data-muda="pagar-com" data-perfil="${p.id}" data-uso="${uso}" data-pos="${pos}">
    <option value="">${vazio}</option>${opcoes.map((c) => html`<option value="${c.id}" ${ids[pos] === c.id ? html`selected` : ""}>${c.nome}</option>`)}</select>
    ${ids[pos] ? html`<small>${situacao(cartao(ids[pos]))}</small>` : ""}</label>`;
  const primeiro = cartao(ids[0]);
  return html`${lista(0, rotulo, estado.db.cartoes, "Sem cashback")}
    ${primeiro?.cashback_pct && primeiro.limite_mensal != null
      ? lista(1, "Quando acabar o limite", estado.db.cartoes.filter((c) => c.id !== primeiro.id), "Continuar com o mesmo") : ""}`;
}

/** Resumo de quanto passar em cada cartão. */
export function planoPagamento(l) {
  if (!estado.db.cartoes.length || !l.pagamentos.some((x) => x.cartao_id)) return "";
  return html`<div class="plano"><h3>Como pagar</h3><ul>${l.pagamentos.map((x) => html`<li class="linha"><span>${x.uso === "loja" ? "Na caixa" : `Comprar ${l.pre_pagos.map((y) => `${y.nome} de ${euro(y.saldo)}`).join(" e ")}`}
    <small>${cartao(x.cartao_id)?.nome ?? "Sem cartão escolhido"}${x.cashback ? ` · cashback ${euro(x.cashback)}` : ""}</small></span><b>${euro(x.valor)}</b></li>`)}</ul></div>`;
}

function formCartao(c) {
  const mes = hoje().slice(0, 7);
  const movimentos = c ? estado.db.movimentos.filter((m) => m.cartao_id === c.id && m.data.startsWith(mes)).sort((a, b) => (a.data < b.data ? 1 : -1)) : [];
  abrirDialogo({
    titulo: c?.nome ?? "Novo cartão",
    corpo: html`${campo("Nome", "nome", c?.nome, { ajuda: "Inventa um nome, ex.: “Crédito azul”. Nunca escrevas o número do cartão." })}
      ${escolha("Tipo", "tipo", [["cashback", "Com cashback"], ["debito", "Débito, sem cashback"]], c && !c.cashback_pct ? "debito" : "cashback")}
      <div class="lado" data-se="tipo=cashback">${campo("Cashback", "pct", c?.cashback_pct || "", { tipo: "numero", sufixo: "%" })}
        ${campo("Limite por mês", "limite", c?.limite_mensal, { tipo: "numero", sufixo: "€ de cashback" })}</div>
      <p class="nota" data-se="tipo=cashback">O limite é o máximo de cashback que recebes por mês, não o que podes gastar. Vazio = sem limite.</p>
      ${c?.limite_mensal != null ? campo("Falta este mês", "falta", restante(c), { tipo: "numero", sufixo: "€ de cashback", se: "tipo=cashback",
        ajuda: "Corrige aqui se pagaste alguma coisa que a app não sabe" }) : ""}
      ${c ? html`<h3>Pagamentos deste mês</h3>${movimentos.length ? html`<ul>${movimentos.map((m) => html`<li class="linha"><span>${dataPt(m.data)}<small>${m.nota}</small></span>
        <b>${m.ajuste ? `${m.ajuste > 0 ? "−" : "+"}${euro(Math.abs(m.ajuste))} no que falta` : euro(m.valor)}</b><button type="button" class="btn redondo" data-tira="${m.id}" aria-label="Apagar registo de ${dataPt(m.data)}">×</button></li>`)}</ul>` : html`<p class="nota">Ainda nenhum.</p>`}` : ""}`,
    extra: c ? html`<button type="button" class="btn perigo" data-apagar>Apagar</button>` : "",
    aoAbrir: (form, d) => {
      if (form.elements.falta) form.elements.falta.dataset.inicial = form.elements.falta.value;
      form.addEventListener("click", (ev) => {
      const id = ev.target.closest("[data-tira]")?.dataset.tira;
      if (id) {
        alterar((e) => { e.db.movimentos = e.db.movimentos.filter((m) => m.id !== id); });
        ev.target.closest("li").remove();
        if (form.elements.falta) { form.elements.falta.value = numero(restante(cartao(c.id))); form.elements.falta.dataset.inicial = form.elements.falta.value; }
      } else if (ev.target.closest("[data-apagar]") && confirm(`Apagar "${c.nome}" e os seus pagamentos?`)) {
        alterar((e) => {
          e.db.cartoes = e.db.cartoes.filter((x) => x.id !== c.id);
          e.db.movimentos = e.db.movimentos.filter((m) => m.cartao_id !== c.id);
          for (const p of e.db.perfis) for (const u of Object.keys(p.pagamento ?? {})) p.pagamento[u] = p.pagamento[u].filter((x) => x !== c.id);
        });
        d.fechar();
      }
      });
    },
    guardar: (f) => {
      const nome = f.elements.nome.value.trim();
      if (!nome) return "Dá um nome ao cartão.";
      if (/(\d[ -]?){12,}/.test(nome)) return "Não guardes o número do cartão. Usa um nome.";
      const novo = { id: c?.id ?? uid(), nome, cashback_pct: valorNumero(f, "pct", "Cashback", { obrigatorio: true, min: 0.01, max: 100 }) ?? 0, limite_mensal: valorNumero(f, "limite", "Limite por mês", { min: 0.01 }) };
      if (f.elements.tipo.value === "debito") Object.assign(novo, { cashback_pct: 0, limite_mensal: null });
      let ajuste = 0;
      const falta = f.elements.falta;
      if (falta && novo.limite_mensal != null && falta.value !== falta.dataset.inicial) {
        const v = valorNumero(f, "falta", "Falta este mês", { obrigatorio: true, max: novo.limite_mensal });
        ajuste = Math.round((novo.limite_mensal - v) * 100 - cashbackGanho(c, estado.db.movimentos, hoje())) / 100;
      }
      alterar((e) => {
        if (ajuste) e.db.movimentos.push({ id: uid(), cartao_id: novo.id, data: hoje(), valor: 0, cashback_pct: 0, ajuste, nota: "Ajuste manual" });
        const i = e.db.cartoes.findIndex((x) => x.id === novo.id);
        if (i >= 0) e.db.cartoes[i] = novo; else e.db.cartoes.push(novo);
      });
      toast("Cartão guardado");
    },
  });
}

/** Regista o que se pagou, para descontar no limite do mês. */
function registar(linhas, nota) {
  const opcoes = [["", "Não registar"], ...estado.db.cartoes.map((c) => [c.id, c.nome])];
  abrirDialogo({
    titulo: "Registar pagamento", botao: "Registar",
    corpo: html`<p class="nota">Confirma quanto pagaste com cada cartão. O cashback é descontado no limite do mês dessa data.</p>
      ${campo("Data", "data", hoje(), { tipo: "date" })}
      ${linhas.map((x, i) => html`<div class="lado">${escolha(x.titulo, `c${i}`, opcoes, x.cartao_id ?? "")}${campo("Valor", `v${i}`, x.valor, { tipo: "numero", sufixo: "€" })}</div>`)}
      ${campo("Nota", "nota", nota)}`,
    guardar: (f) => {
      const data = f.elements.data.value || hoje();
      const novos = linhas.flatMap((x, i) => {
        const c = cartao(f.elements[`c${i}`].value);
        if (!c) return [];
        const valor = valorNumero(f, `v${i}`, `valor de ${c.nome}`, { obrigatorio: true, min: 0.01 });
        return [{ id: uid(), cartao_id: c.id, data, valor, cashback_pct: c.cashback_pct, nota: f.elements.nota.value.trim() }];
      });
      if (!novos.length) return "Escolhe pelo menos um cartão.";
      alterar((e) => { e.db.movimentos.push(...novos); });
      toast("Pagamento registado");
    },
  });
}

export const acoes = {
  "novo-cartao": () => formCartao(null),
  "abrir-cartao": (el) => formCartao(cartao(el.dataset.id)),
  "registar-gasto": () => registar([{ titulo: "Cartão", cartao_id: estado.db.cartoes[0].id, valor: "" }], ""),
  "registar-compra": (el) => {
    const r = calculo.resultado;
    const l = (el.dataset.divisao ? r.divisao.lojas : r.lojas).find((x) => x.loja === el.dataset.loja);
    registar(l.pagamentos.map((x) => ({ ...x, titulo: x.uso === "loja" ? "Na caixa" : "Cartão presente" })), loja(l.loja).nome);
  },
};
export const mudancas = {
  "pagar-com": (el) => alterar((e) => {
    const p = e.db.perfis.find((x) => x.id === el.dataset.perfil);
    p.pagamento ??= { cartao_presente: [], loja: [] };
    const ids = (p.pagamento[el.dataset.uso] ?? []).filter((id) => e.db.cartoes.some((c) => c.id === id));
    const pos = Number(el.dataset.pos);
    if (pos === 0) p.pagamento[el.dataset.uso] = el.value ? [el.value, ...ids.slice(1).filter((x) => x !== el.value)] : [];
    else p.pagamento[el.dataset.uso] = el.value ? [ids[0], el.value] : [ids[0]];
  }),
};
