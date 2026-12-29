import { html, lerNumero } from "./util.js";

/**
 * Formulário em janela. `guardar(form, campos)` devolve uma mensagem de erro para manter aberto.
 * Elementos com data-se="campo=a|b" só aparecem quando o campo tem um desses valores.
 */
export function abrirDialogo({ titulo, corpo, botao = "Guardar", guardar, aoAbrir, extra }) {
  const d = document.createElement("dialog");
  d.innerHTML = html`<form method="dialog" novalidate>
    <header><h2>${titulo}</h2><button type="button" class="btn" data-fechar>Fechar</button></header>
    <div class="corpo">${corpo}</div>
    <p class="erro" role="alert" hidden></p>
    ${guardar ? html`<footer>${extra}<button class="btn principal" type="submit">${botao}</button></footer>` : ""}
  </form>`;
  document.body.append(d);
  const form = d.querySelector("form");
  const erro = d.querySelector(".erro");
  const mostrarErro = (m) => { erro.textContent = m; erro.hidden = !m; if (m) erro.scrollIntoView({ block: "nearest" }); };
  const condicoes = () => d.querySelectorAll("[data-se]").forEach((el) => {
    const [campo, valores] = el.dataset.se.split("=");
    const c = form.elements[campo];
    const v = c?.type === "checkbox" ? String(c.checked) : c?.value;
    el.hidden = !valores.split("|").includes(v);
  });
  form.addEventListener("input", condicoes);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!guardar) return;
    try {
      const m = await guardar(form);
      if (m) mostrarErro(m); else d.close();
    } catch (x) {
      mostrarErro(x.name === "QuotaExceededError" ? "Sem espaço no telemóvel para guardar." : x.message);
    }
  });
  d.addEventListener("click", (e) => { if (e.target.closest("[data-fechar]")) d.close(); });
  d.addEventListener("close", () => d.remove());
  aoAbrir?.(form, { atualizar: condicoes, erro: mostrarErro, fechar: () => d.close() });
  condicoes();
  d.showModal();
  return d;
}

export const campo = (rotulo, nome, valor = "", { tipo = "text", ajuda, se, sufixo } = {}) => html`
  <label class="campo" ${se ? html`data-se="${se}"` : ""}><span>${rotulo}${sufixo ? html` <small>(${sufixo})</small>` : ""}</span>
  <input name="${nome}" ${tipo === "numero" ? html`inputmode="decimal"` : html`type="${tipo}"`} autocomplete="off"
    value="${tipo === "numero" && valor != null ? String(valor).replace(".", ",") : valor}">
  ${ajuda ? html`<small>${ajuda}</small>` : ""}</label>`;
export const escolha = (rotulo, nome, opcoes, valor, { se, ajuda } = {}) => html`
  <label class="campo" ${se ? html`data-se="${se}"` : ""}><span>${rotulo}</span><select name="${nome}">
  ${opcoes.map(([v, t]) => html`<option value="${v}" ${String(v) === String(valor ?? "") ? html`selected` : ""}>${t}</option>`)}
  </select>${ajuda ? html`<small>${ajuda}</small>` : ""}</label>`;
export const visto = (rotulo, nome, ligado, { se, ajuda } = {}) => html`
  <label class="visto" ${se ? html`data-se="${se}"` : ""}><input type="checkbox" name="${nome}" ${ligado ? html`checked` : ""}>
  <span>${rotulo}${ajuda ? html`<small>${ajuda}</small>` : ""}</span></label>`;

/** Lê um campo numérico visível; lança erro com o nome do campo se for inválido. */
export function valorNumero(form, nome, rotulo, { obrigatorio = false, min = 0, max = Infinity } = {}) {
  const el = form.elements[nome];
  if (!el || el.closest("[hidden]")) return null;
  const n = lerNumero(el.value);
  if (n === null && !obrigatorio) return null;
  if (n === null) throw new Error(`Falta preencher: ${rotulo}.`);
  if (Number.isNaN(n) || n < min || n > max) throw new Error(`Valor inválido em: ${rotulo}.`);
  return n;
}
let relogio;
export function toast(texto) {
  const el = document.getElementById("aviso");
  el.textContent = texto;
  el.classList.add("ver");
  clearTimeout(relogio);
  relogio = setTimeout(() => el.classList.remove("ver"), 3500);
}
