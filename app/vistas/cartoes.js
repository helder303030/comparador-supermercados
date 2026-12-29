import { html, euro, numero, dataPt, hoje, uid } from "../util.js";
import { estado, alterar, loja } from "../estado.js";
import { abrirDialogo, campo, escolha, valorNumero, toast } from "../dialogos.js";
import { cashbackRestante, cashbackGanho } from "../../motor/index.js";
import { calculo } from "../calculo.js";
import { aplicarForma, prePagos, doTipo, saldoComprado, nomeMetodo } from "../pagamento.js";

export const cartao = (id) => estado.db.cartoes.find((c) => c.id === id);
const restante = (c) => cashbackRestante(c, estado.db.movimentos, hoje()) / 100;

/** "3% · faltam 8,40 € de 15,00 € este mês" */
export function situacao(c) {
  if (!c.cashback_pct) return "Débito";
  const r = restante(c);
  if (r === Infinity) return `${numero(c.cashback_pct)}% de cashback, sem limite`;
  if (r <= 0) return `${numero(c.cashback_pct)}% · limite deste mês atingido`;
  return `${numero(c.cashback_pct)}% · faltam ${euro(r)} de ${euro(c.limite_mensal)} (${euro((r * 100) / c.cashback_pct)} em compras)`;
}

export const seccaoCartoes = () => html`<section class="cartao"><h2>Os meus cartões</h2>
  ${estado.db.cartoes.length ? html`<ul>${estado.db.cartoes.map((c) => html`<li><button class="linha" data-acao="abrir-cartao" data-id="${c.id}">
    <span><b>${c.nome}</b><small>${situacao(c)}</small></span><small>Abrir ›</small></button></li>`)}</ul>`
    : html`<p class="nota">Cria os teus cartões de crédito e débito. Nos de crédito indicas o cashback e o limite mensal, e a app diz quanto falta.</p>`}
  <div class="acoes"><button class="btn" data-acao="novo-cartao">+ Cartão</button>
    ${estado.db.cartoes.length ? html`<button class="btn" data-acao="registar-gasto">Registar pagamento</button>` : ""}</div></section>`;

const PERGUNTAS = { metodo: "cartao", compra_metodo: "compra_cartao", resto_metodo: "resto_cartao" };

/** Uma pergunta "com que pagas?": botões e, se houver mais do que um, a escolha do cartão. */
function pergunta(p, campoForma, titulo, extras = []) {
  const m = p.forma[campoForma];
  const campoCartao = PERGUNTAS[campoForma];
  const cartoes = doTipo(estado.db.cartoes, m);
  const escolhido = cartao(p.forma[campoCartao]);
  return html`<div class="pergunta"><h3>${titulo}</h3>
    <div class="chips" role="group" aria-label="${titulo}">${[["dinheiro", "Dinheiro"], ["debito", "Débito"], ["credito", "Crédito"], ...extras]
      .map(([v, t]) => html`<button class="chip" data-acao="forma" data-perfil="${p.id}" data-campo="${campoForma}" data-v="${v}" aria-pressed="${m === v ? "true" : "false"}">${t}</button>`)}</div>
    ${cartoes.length > 1 ? html`<label class="campo"><span>Qual?</span><select data-muda="forma-cartao" data-perfil="${p.id}" data-campo="${campoCartao}">
      ${cartoes.map((c) => html`<option value="${c.id}" ${c.id === escolhido?.id ? html`selected` : ""}>${c.nome}</option>`)}</select></label>` : ""}
    ${m === "credito" ? (escolhido ? html`<p class="nota">${cartoes.length > 1 ? "" : `${escolhido.nome}: `}${situacao(escolhido)}</p>`
      : html`<p class="alerta">Cria o teu cartão de crédito para a app contar o cashback.</p><button class="btn" data-acao="novo-cartao" data-tipo="cashback">+ Cartão de crédito</button>`) : ""}</div>`;
}

export function formaPagamento(perfil) {
  const p = aplicarForma(structuredClone(perfil), estado.db.cartoes);
  const pre = prePagos(p);
  const d = pre.find((x) => x.ativo);
  const total = d ? saldoComprado(d) : 0;
  return html`${pergunta(p, "metodo", "Como pagas as compras?", pre.map((x) => [x.id, x.nome]))}
    ${d ? html`<div class="passo">
      <p class="nota">${numero(d.valor)}% de desconto: pagas ${euro(100 - d.valor)} e ficas com ${euro(100)} de saldo.</p>
      ${pergunta(p, "compra_metodo", d.valores ? "Como pagas o cartão presente?" : "Como pagas o carregamento?")}
      ${d.valores ? html`<div class="pergunta"><h3>Quantos cartões compras?</h3>
        ${d.valores.map((v) => html`<div class="quantidade"><span class="qual">Cartão de ${euro(v)}</span>
          <button class="btn redondo" data-acao="menos-presente" data-perfil="${p.id}" data-d="${d.id}" data-v="${v}" aria-label="Menos um cartão de ${v} euros">−</button>
          <b class="qtd">${d.compra?.[v] ?? 0}</b>
          <button class="btn redondo" data-acao="mais-presente" data-perfil="${p.id}" data-d="${d.id}" data-v="${v}" aria-label="Mais um cartão de ${v} euros">+</button></div>`)}
        <p class="nota">${total ? html`<b>Saldo de ${euro(total)}, pagas ${euro(total * (1 - d.valor / 100))}.</b>` : "Se deixares a zero, conta a compra toda paga com cartão presente."}</p></div>` : ""}
      ${total ? pergunta(p, "resto_metodo", `Se passar dos ${euro(total)}, como pagas o resto?`) : ""}</div>` : ""}`;
}

/** Resumo de quanto passar em cada cartão. */
export function planoPagamento(l) {
  const p = estado.db.perfis.find((x) => x.id === estado.db.definicoes.perfis_ativos[l.loja]);
  if (!p?.forma || !l.pagamentos.length) return "";
  return html`<div class="plano"><h3>Como pagar</h3><ul>${l.pagamentos.map((x) => {
    const c = cartao(x.cartao_id);
    const esgotou = c?.cashback_pct && x.cashback + 0.01 < (x.valor * c.cashback_pct) / 100;
    return html`<li class="linha"><span>${x.uso === "loja" ? "Na caixa" : l.pre_pagos.map((y) => `${y.nome}: ${euro(y.saldo)} de saldo`).join(" e ")}
      <small>${c ? c.nome : nomeMetodo(p, x.uso)}${x.cashback ? ` · cashback ${euro(x.cashback)}` : ""}</small>
      ${esgotou ? html`<small>Passa o limite do mês: o que está acima não dá cashback.</small>` : ""}</span><b>${euro(x.valor)}</b></li>`;
  })}</ul></div>`;
}
const comCashback = (l) => l.pagamentos.filter((x) => cartao(x.cartao_id)?.cashback_pct);
export const podeRegistar = (l) => comCashback(l).length > 0;

function formCartao(c, tipo = "cashback") {
  const mes = hoje().slice(0, 7);
  const movimentos = c ? estado.db.movimentos.filter((m) => m.cartao_id === c.id && m.data.startsWith(mes)).sort((a, b) => (a.data < b.data ? 1 : -1)) : [];
  abrirDialogo({
    titulo: c?.nome ?? "Novo cartão",
    corpo: html`${campo("Nome", "nome", c?.nome, { ajuda: "Inventa um nome, ex.: “Crédito azul”. Nunca escrevas o número do cartão." })}
      ${escolha("Tipo", "tipo", [["cashback", "Crédito, com cashback"], ["debito", "Débito"]], c ? (c.cashback_pct ? "cashback" : "debito") : tipo)}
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
          for (const p of e.db.perfis) if (p.forma) aplicarForma(p, e.db.cartoes);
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
        for (const p of e.db.perfis) if (p.forma) aplicarForma(p, e.db.cartoes);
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
  "novo-cartao": (el) => formCartao(null, el.dataset.tipo),
  "abrir-cartao": (el) => formCartao(cartao(el.dataset.id)),
  "registar-gasto": () => registar([{ titulo: "Cartão", cartao_id: estado.db.cartoes[0].id, valor: "" }], ""),
  "registar-compra": (el) => {
    const r = calculo.resultado;
    const l = (el.dataset.divisao ? r.divisao.lojas : r.lojas).find((x) => x.loja === el.dataset.loja);
    registar(comCashback(l).map((x) => ({ ...x, titulo: x.uso === "loja" ? "Na caixa" : "Cartão presente" })), loja(l.loja).nome);
  },
};
const mudarForma = (id, f) => alterar((e) => {
  const p = e.db.perfis.find((x) => x.id === id);
  p.forma ??= {};
  f(p);
  aplicarForma(p, e.db.cartoes);
});
const somarPresente = (n) => (el) => mudarForma(el.dataset.perfil, (p) => {
  const d = p.camada_a.find((x) => x.id === el.dataset.d);
  const { v } = el.dataset;
  d.compra = { ...d.compra, [v]: Math.max(0, (d.compra?.[v] ?? 0) + n) };
});
Object.assign(acoes, {
  forma: (el) => mudarForma(el.dataset.perfil, (p) => { p.forma[el.dataset.campo] = el.dataset.v; }),
  "mais-presente": somarPresente(1),
  "menos-presente": somarPresente(-1),
});
export const mudancas = {
  "forma-cartao": (el) => mudarForma(el.dataset.perfil, (p) => { p.forma[el.dataset.campo] = el.value; }),
};
