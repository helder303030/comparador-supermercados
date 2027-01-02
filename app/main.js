import "./compat.js";
import { iniciarNaHora } from "./na-hora.js";
import { MARCA, lerAtalho } from "./atalho-continente.js";
import { colarContinente } from "./vistas/continente.js";
import { atualizarContinente, esperado, haSeguinte } from "./vistas/atualizar-continente.js";
import { carregar, aoMudar, estado, alterar, juntarEm, atualizarCatalogo } from "./estado.js";
import { lerLigacao, abrirLista } from "./listas.js";
import { calculo, garantirCalculo } from "./calculo.js";
import { contarMetas, metasProntas } from "./vistas/meta.js";
import { html } from "./util.js";
import { toast, abrirDialogo } from "./dialogos.js";
import { nuvem, aoMudarNuvem, iniciarNuvem, emDia, ligacaoPronta, ligacao as ligacaoNuvem } from "./nuvem.js";
import { iniciarArtigosContinente, reverArtigos } from "./artigos-continente.js";
import * as lista from "./vistas/lista.js";
import * as catalogo from "./vistas/catalogo.js";
import * as descontos from "./vistas/descontos.js";
import * as orcamento from "./vistas/orcamento.js";
import * as lojas from "./vistas/lojas.js";
import * as listas from "./vistas/listas.js";
import * as faturas from "./vistas/faturas.js";
import * as procurar from "./vistas/procurar.js";
import * as continente from "./vistas/continente-base.js";
import { iniciarPrecos, refrescarPrecos } from "./precos.js";
import { iniciarAvisos, registarSw } from "./avisos.js";
import { vigiarImagens } from "./imagem.js";
import { vigiarVersao, vistaAnterior } from "./versao.js";
import * as dados from "./vistas/dados.js";

const VISTAS = { lista, listas, catalogo, descontos, orcamento, lojas, faturas, procurar, continente };
const NAV = [["lista", "Lista"], ["catalogo", "Catálogo"], ["descontos", "Descontos"], ["orcamento", "Orçamento"], ["lojas", "Loja"]];
const TRACOS = {
  lista: "M4 6l1.5 1.5L8 5M4 12l1.5 1.5L8 11M4 18l1.5 1.5L8 17M11 6h9M11 12h9M11 18h9",
  catalogo: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  descontos: "M19 5L5 19M7.5 9.5a2 2 0 100-4 2 2 0 000 4zM16.5 18.5a2 2 0 100-4 2 2 0 000 4z",
  orcamento: "M5 20V10M12 20V4M19 20v-7",
  lojas: "M3 5h2l2.5 10h10L20 8H6M9 20h.01M16 20h.01",
};
const raiz = document.getElementById("vista");
const nav = document.getElementById("nav");
const acoes = Object.assign({}, ...Object.values(VISTAS).map((v) => v.acoes), dados.acoes);
const mudancas = Object.assign({}, ...Object.values(VISTAS).map((v) => v.mudancas));
const anterior = vistaAnterior();
const ui = { vista: VISTAS[anterior] ? anterior : "lista", produto: null, plano: "recomendado", abertos: new Set(), corredor: "", pesquisa: "",
  redesenhar: () => desenhar(), ir };

const identidade = (el) => el && el !== document.body && raiz.contains(el) ? JSON.stringify({ ...el.dataset, id2: el.id }) : null;

/** As contas chegam em duas partes: a da Loja e, a seguir, a comparação. No Orçamento já aberto espera-se pela segunda, para o ecrã não saltar. */
function calculado(parte) {
  // Na Lista a conta só mexe no aviso dos 200 €: não se redesenha o que se está a tocar ou a escrever.
  if (ui.vista === "lista") return parte === "comparacao" ? undefined : metasProntas();
  const orcamento = ui.vista === "orcamento";
  if (parte === "comparacao" ? orcamento : !orcamento || raiz.dataset.vista !== ui.vista || !calculo.resultado) desenhar();
}
function desenhar(remoto = false) {
  const v = VISTAS[ui.vista];
  const ativo = document.activeElement;
  const foco = identidade(ativo);
  const cursor = foco && ativo.matches("input") ? ativo.selectionStart : null;
  // Se a mudança veio do outro telemóvel, não perder o que está a ser escrito aqui.
  const escrito = remoto === true && foco && ativo.matches("input:not([type=checkbox])") ? ativo.value : null;
  if (v.precisaCalculo && estado.lista.length && !garantirCalculo(calculado) && raiz.dataset.vista === ui.vista) {
    raiz.setAttribute("aria-busy", "true"); // mantém o resultado anterior até o novo estar pronto
    return;
  }
  raiz.removeAttribute("aria-busy");
  raiz.dataset.vista = ui.vista;
  raiz.innerHTML = v.desenhar(ui);
  v.depois?.(raiz, ui);
  if (ui.vista === "lista") contarMetas(calculado, () => ui.vista === "lista");
  document.getElementById("titulo").textContent = v.titulo;
  nav.innerHTML = html`${NAV.map(([k, t]) => html`<button data-ir="${k}" ${k === (ui.vista === "listas" ? "lista" : ui.vista) ? html`aria-current="page"` : ""}>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${TRACOS[k]}"/></svg>${t}</button>`)}`;
  if (foco) {
    const el = [...raiz.querySelectorAll("button,input,select")].find((x) => identidade(x) === foco);
    if (el && escrito !== null) el.value = escrito;
    el?.focus({ preventScroll: true });
    // Manter o cursor onde estava, senão as letras seguintes entram no início.
    if (el && cursor !== null) try { el.setSelectionRange(cursor, cursor); } catch { /* campos numéricos não deixam */ }
  }
}

function ir(vista, extra = {}, historico = true) {
  const mudou = vista !== ui.vista || (extra.produto !== undefined && extra.produto !== ui.produto) || (extra.fatura ?? null) !== (ui.fatura ?? null);
  if (vista !== ui.vista) Object.assign(ui, { pesquisa: "", corredor: "" });
  Object.assign(ui, { vista, produto: null, fatura: null }, extra);
  if (mudou && historico) history.pushState({ vista, produto: ui.produto, fatura: ui.fatura }, "");
  // Ao comparar, usar sempre os preços publicados mais recentes.
  if (mudou && ["orcamento", "lojas", "procurar"].includes(vista)) refrescarPrecos().then(() => { if (ui.vista === vista && !raiz.contains(document.activeElement)) desenhar(true); });
  desenhar();
  if (mudou) { scrollTo(0, 0); if (historico) raiz.focus({ preventScroll: true }); }
}
addEventListener("popstate", (e) => {
  document.querySelectorAll("dialog").forEach((d) => d.close());
  ir(e.state?.vista ?? "lista", { produto: e.state?.produto ?? null, fatura: e.state?.fatura ?? null }, false);
});

const executar = async (fn, el) => {
  try { await fn(el, ui); } catch (x) {
    console.error(x);
    toast(x.name === "QuotaExceededError" ? "Sem espaço no telemóvel para guardar" : "Não foi possível fazer essa alteração");
    desenhar();
  }
};
// O ✕ das pesquisas: o Safari do iPhone não mostra nenhum. O teclado fica aberto para escrever outra coisa.
document.addEventListener("pointerdown", (e) => { if (e.target.closest?.("[data-limpar]")) e.preventDefault(); });
document.addEventListener("click", (e) => {
  const c = e.target.closest?.("[data-limpar]")?.previousElementSibling;
  if (!c) return;
  e.preventDefault();
  c.value = "";
  c.focus();
  c.dispatchEvent(new Event("input", { bubbles: true }));
});
document.addEventListener("click", (e) => {
  const destino = e.target.closest("[data-ir]");
  if (destino) return ir(destino.dataset.ir);
  const el = e.target.closest("[data-acao]");
  if (el) executar(acoes[el.dataset.acao], el);
});
raiz.addEventListener("change", (e) => {
  const el = e.target.closest("[data-muda]");
  if (el) executar(mudancas[el.dataset.muda], el);
});
// Ao sair da app, grava também o número que ainda estava a ser escrito.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden" && document.activeElement?.matches("#vista input[data-muda]")) document.activeElement.blur();
});
raiz.addEventListener("toggle", (e) => {
  const k = e.target.dataset?.det;
  if (!k) return;
  if (e.target.open) ui.abertos.add(k); else ui.abertos.delete(k);
}, true);

// Lista recebida num link (#lista=…). Vai só no endereço deste aparelho, não passa por nenhum servidor.
let ligacao = location.hash.startsWith("#lista=") ? decodeURIComponent(location.hash.slice(7)) : null;
function receberLigacao() {
  if (!ligacao) return;
  const artigos = lerLigacao(estado, ligacao);
  ligacao = null;
  if (!artigos.length) return toast("Este link não tem nenhuma lista");
  abrirDialogo({
    titulo: "Compras habituais", botao: "Guardar lista",
    corpo: html`<p>Guardar uma lista com ${artigos.length} artigos no separador Listas? Nada do que já tens é apagado.</p>`,
    guardar: () => {
      alterar((e) => juntarEm(e, { listas: [{ id: "compras-habituais", nome: "Compras habituais", artigos }] }));
      alterar((e) => abrirLista(e, "compras-habituais"));
      ir("lista");
    },
  });
}
/** Preços que o atalho trouxe da página do Continente que a pessoa tinha aberta. */
const doContinente = async (hash) => {
  const r = await lerAtalho(hash);
  // A app acabou de abrir: espera um pouco pelos outros telemóveis e pelos produtos novos do catálogo, senão não os reconhecia.
  for (let i = 0; r && i < 32 && !emDia() && ["a_abrir", "a_ligar", "ligado"].includes(nuvem.fase); i++) { if (i === 2) toast("A ler os preços…"); await new Promise((f) => setTimeout(f, 250)); }
  if (emDia()) atualizarCatalogo();
  const seguinte = () => setTimeout(() => atualizarContinente(() => desenhar()), 300);
  if (r) colarContinente([], () => { desenhar(); if (haSeguinte()) seguinte(); }, r, false, { alvo: esperado(), seguinte: haSeguinte() ? seguinte : null }); else toast("Não foi possível ler o que veio do Continente");
};
// O catálogo só é atualizado depois de chegarem os dados dos outros aparelhos.
let espera;
function quandoPronta() {
  clearTimeout(espera);
  if (emDia()) espera = setTimeout(() => executar(() => { if (emDia()) { atualizarCatalogo(); receberLigacao(); reverArtigos(); } }), 300);
  else if (ligacao && ["sem_conta", "sem_internet", "sem_acesso", "erro"].includes(nuvem.fase)) {
    espera = setTimeout(() => toast("Para guardar a lista deste link, entra com o Google em Dados"), 1500);
  }
}
addEventListener("hashchange", () => {
  const { hash } = location;
  if (hash.startsWith(MARCA)) {
    history.replaceState({ vista: ui.vista, produto: ui.produto }, "", location.pathname);
    document.querySelectorAll("dialog").forEach((d) => d.close());
    return executar(() => doContinente(hash));
  }
  if (!location.hash.startsWith("#lista=")) return;
  ligacao = decodeURIComponent(location.hash.slice(7));
  history.replaceState({ vista: ui.vista, produto: ui.produto }, "", location.pathname);
  quandoPronta();
});

try {
  await carregar();
  aoMudar(desenhar);
  const { hash } = location;
  history.replaceState({ vista: "lista", produto: null }, "", location.pathname);
  desenhar();
  if (hash.startsWith(MARCA)) executar(() => doContinente(hash));
} catch (x) {
  raiz.innerHTML = html`<p class="vazio">Não foi possível abrir a app: ${x.message}</p>`;
}
const botaoDados = document.querySelector("[data-acao=dados]");
aoMudarNuvem(() => { botaoDados.dataset.fase = nuvem.fase; document.getElementById("ligacao").innerHTML = dados.faixaLigacao(); quandoPronta(); });
if (estado) { iniciarNuvem(); vigiarImagens(raiz); iniciarPrecos(ligacaoPronta); iniciarNaHora(); iniciarArtigosContinente({ nuvem, aoMudarNuvem, ligacao: ligacaoNuvem }); }
const registo = registarSw();
registo?.catch(() => {});
if (registo) vigiarVersao(registo, () => ui.vista);
if (estado) iniciarAvisos(() => desenhar(true)).catch(() => {});
