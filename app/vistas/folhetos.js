// Folhetos em vigor, só os da região escolhida, com os artigos e os preços quando o folheto se consegue ler.
import { html, euro, dataPt, hoje, numero, semAcentos, tamanho, urlSegura } from "../util.js";
import { estado, alterar, loja } from "../estado.js";
import { abrirDialogo, toast } from "../dialogos.js";
import { carregarArtigos, carregarFolhetos, carregarNomes, carregarRegioes, lidos, todosArtigos } from "../precos.js";
import { eIlha, folhetosDaRegiao } from "../../motor/index.js";
import { vigiarImagens } from "../imagem.js";
import { foto } from "./compra.js";
import { comArtigo } from "./juntar-codigo.js";

const REGIOES = [["continente", "Portugal continental"], ["madeira", "Madeira"], ["acores", "Açores"]];
export const regiao = () => REGIOES.find(([r]) => r === estado.db.definicoes.regiao)?.[0] ?? null;
/** Nas ilhas contam as promoções do folheto de lá; os outros preços são os normais do site, que podem não ser os da prateleira. */
export function avisoDaRegiao() {
  const r = regiao();
  if (!eIlha(r)) return "";
  const la = r === "madeira" ? "da Madeira" : "dos Açores";
  const f = folhetosDaRegiao(lidos.regioes, r, hoje());
  return f.length ? html`<p class="nota">Pingo Doce: contam as promoções do folheto ${la}, até ${dataPt(f.map((x) => x.fim).sort()[0])}. Os outros artigos ficam com o preço normal. Confirma na prateleira.</p>`
    : html`<p class="alerta">Ainda não tenho as promoções do folheto ${la}. Contam os preços normais do site: confirma na prateleira.</p>`;
}

let folhetos = null;
let quando = 0;
let aLer = false;
const MAX = 80;
/** Os da região primeiro. Os que não dizem a região valem para todas, menos se a região tiver um seu da mesma categoria. */
export function daRegiao(todos, r, dia) {
  const vivos = todos.filter((f) => f.fim >= dia && urlSegura(f.url));
  const seus = vivos.filter((f) => f.regiao === r);
  return [...seus, ...vivos.filter((f) => !f.regiao && (r === "continente" || !seus.some((x) => x.loja === f.loja && x.categoria === f.categoria)))];
}
const datas = (f) => (f.inicio > hoje() ? `começa a ${dataPt(f.inicio)}` : `até ${dataPt(f.fim)}`);

function linha(f) {
  const incerto = regiao() !== "continente" && !f.regiao;
  return html`<div class="linha folheto"><span><a href="${f.url}" target="_blank" rel="noopener noreferrer">${f.nome}</a>
      <small><b class="loja ${f.loja}">${loja(f.loja)?.nome}</b> · ${[f.categoria, datas(f)].filter(Boolean).join(" · ")}${incerto ? " · confirma se vale na tua região" : ""}</small></span>
    ${f.artigos?.length ? html`<button class="btn" data-acao="ver-folheto" data-url="${f.url}">Ver preços</button>` : ""}</div>`;
}
export function seccaoFolhetos(ui) {
  const r = regiao();
  const lista = folhetos && r ? daRegiao(folhetos, r, hoje()) : [];
  return html`<section class="cartao" id="folhetos"><h2>Folhetos</h2>
    <label class="campo"><span>Onde fazes as compras?</span><select data-muda="regiao">
      ${r ? "" : html`<option value="">Escolher…</option>`}${REGIOES.map(([v, t]) => html`<option value="${v}" ${r === v ? html`selected` : ""}>${t}</option>`)}</select></label>
    ${avisoDaRegiao()}
    ${!r ? html`<p class="nota">Há folhetos diferentes para o continente, a Madeira e os Açores. Escolhe uma vez e fica nos telemóveis todos.</p>`
      : html`<details data-det="folhetos" ${ui.abertos.has("folhetos") ? html`open` : ""}><summary>${lista.length ? `Ver ${lista.length === 1 ? "1 folheto" : `os ${lista.length} folhetos`} de agora` : folhetos ? "Sem folhetos para mostrar" : "A procurar os folhetos…"}</summary>
        ${lista.map(linha)}
        <p class="nota">Toca no nome para ver o folheto. ${r === "continente" ? "As promoções do folheto já contam no Orçamento, quando o site da loja também as mostra." : "Os preços são lidos das imagens do folheto. Um artigo que não se leia bem fica de fora."}</p></details>`}</section>`;
}
export function depois(raiz, ui) {
  carregarRegioes();
  if (aLer || Date.now() - quando < 6e5) return;
  aLer = true;
  carregarFolhetos().then((f) => { folhetos = f ?? folhetos; quando = Date.now(); if (f && ui.vista === "descontos") ui.redesenhar(); }).finally(() => { aLer = false; });
}

const desconto = (a) => (a.preco_imediato != null && a.preco_normal ? 1 - a.preco_imediato / a.preco_normal : 0);
async function ver(f) {
  toast("A ir buscar os preços…");
  await carregarRegioes();
  await Promise.allSettled([carregarArtigos(), carregarNomes([f.loja])]);
  const deles = new Set(f.artigos);
  const artigos = todosArtigos().filter((a) => a.loja === f.loja && deles.has(String(a.id)) && !a.esgotado).sort((a, b) => desconto(b) - desconto(a));
  if (!artigos.length) return toast("Ainda não tenho os preços deste folheto");
  const lista = (termo) => {
    const t = semAcentos(termo).trim();
    const servem = artigos.filter((a) => semAcentos(`${a.nome} ${a.marca ?? ""}`).includes(t));
    return html`<ul class="ladrilhos">${servem.slice(0, MAX).map((a) => html`<li><button type="button" class="ladrilho sugestao" data-artigo="${a.id}">${foto(a)}<span class="nome">${a.nome}</span>
      <small>${[a.marca, tamanho(a.embalagem, a.a_peso)].filter(Boolean).join(" · ")}</small>
      <b>${euro(a.preco_imediato ?? a.preco_normal)}${a.a_peso ? "/kg" : ""}${desconto(a) > 0 ? html` <s>${euro(a.preco_normal)}</s><small>menos ${numero(Math.round(desconto(a) * 100))}%</small>` : ""}</b></button></li>`)}</ul>
      ${servem.length > MAX ? html`<p class="nota">E mais ${servem.length - MAX}. Escreve o nome para os encontrares.</p>` : servem.length ? "" : html`<p class="vazio">Não há nada com esse nome neste folheto.</p>`}`;
  };
  const d = abrirDialogo({ titulo: f.nome, corpo: html`<p class="nota">${loja(f.loja).nome}, ${datas(f)}. ${f.loja === "auchan" ? "São só os primeiros artigos da página. " : ""}Toca num artigo para o juntares à lista.</p>
      <span class="com-x"><input type="search" name="termo" placeholder="Procurar no folheto" aria-label="Procurar no folheto" autocomplete="off"><button type="button" class="limpar" data-limpar aria-label="Apagar o que escrevi">✕</button></span><div data-artigos>${lista("")}</div>`,
    aoAbrir: (form) => {
      const caixa = form.querySelector("[data-artigos]");
      vigiarImagens(form);
      form.elements.termo.addEventListener("input", (e) => { caixa.innerHTML = lista(e.target.value); });
      form.addEventListener("submit", (e) => e.preventDefault());
      caixa.addEventListener("click", (e) => {
        const a = artigos.find((x) => String(x.id) === e.target.closest("[data-artigo]")?.dataset.artigo);
        if (a) { form.closest("dialog").close(); comArtigo(null, a); }
      });
    } });
  return d;
}
export const acoes = { "ver-folheto": (el) => { const f = folhetos?.find((x) => x.url === el.dataset.url); if (f) ver(f); } };
export const mudancas = { regiao: (el) => { if (el.value) alterar((e) => { e.db.definicoes.regiao = el.value; }); carregarRegioes(); } };
