// Procura por nome nos supermercados, com o melhor preço por kg, litro, dose, rolo, metro ou unidade.
import { html, euro, dataHora, hoje, numero, tamanho, urlSegura } from "../util.js";
import { estado, loja } from "../estado.js";
import { procurar, sugerir, termoDe } from "../../motor/index.js";
import { imagemSegura, lidos, carregarArtigos, carregarNomes, todosArtigos } from "../precos.js";
import { chaveOrigem } from "../imagem.js";

export const titulo = "Procurar nos supermercados";
const POR = { kg: "kg", L: "litro", dose: "dose", rolo: "rolo", m: "metro", un: "unidade" };
const POR_LOJA = 5;
let falhou = false;

/** Artigos lidos dos sites e os preços escritos à mão pela pessoa. */
function todos() {
  const nomes = new Map(estado.db.produtos.map((p) => [p.id, p.nome]));
  const aMao = estado.db.ofertas.filter((o) => !lidos.lojas[o.loja]?.lido).map((o) => ({ ...o, nome: o.nome || `${nomes.get(o.produto_id) ?? ""} ${o.variante ?? ""}`.trim(), a_mao: true }));
  const artigos = todosArtigos();
  const ja = new Set(artigos.filter((a) => a.loja === "continente").map((a) => a.url));
  return [...artigos, ...aMao.filter((o) => !(o.loja === "continente" && ja.has(o.url)))];
}
const unitario = (v, m) => `${v < 0.2 ? numero(v) : euro(v).replace(/\s?€/, "")} €/${POR[m]}`;
const preco = (a) => a.preco_imediato ?? a.preco_normal;
const fotografia = (a) => html`<span class="imagem">${imagemSegura(a.imagem) ? html`<img src="${imagemSegura(a.imagem)}" alt="" loading="lazy" referrerpolicy="no-referrer" ${chaveOrigem("🛒")}>` : "🛒"}</span>`;

const escolha = (t, l, medida, valor, nota) => html`<div class="escolha"><h3>${t}</h3>${fotografia(l.artigo)}
  <b class="loja ${l.artigo.loja}">${loja(l.artigo.loja).nome}</b><span>${l.artigo.nome}</span>
  <strong>${unitario(valor, medida)}</strong><small>${nota}</small></div>`;

function resultado(r) {
  if (!r) return "";
  if (!r.linhas.length) return html`<p class="vazio">Não encontrei nada com esse nome. Experimenta uma palavra mais simples, como “arroz”.</p>`;
  const { medida, melhor, melhorComDescontos: d, taxas } = r;
  const lojas = estado.db.lojas.filter((l) => r.linhas.some((x) => x.artigo.loja === l.id));
  return html`<section class="cartao destaque"><div class="escolhas">
      ${escolha("Melhor preço", melhor, medida, melhor.valor, `${euro(preco(melhor.artigo))} na prateleira`)}
      ${escolha("Com os teus descontos", d, medida, d.com_descontos, `${euro(preco(d.artigo))} na prateleira`)}</div>
    <p class="nota">Os teus descontos são os que estão ligados em Descontos. ${lojas.some((l) => taxas[l.id].compras) ? `A conta supõe que chegas a ${lojas.filter((l) => taxas[l.id].compras).map((l) => `${euro(taxas[l.id].compras)} de compras no ${l.nome}`).join(" e ")}.` : ""}</p></section>
    ${lojas.map((l) => {
      const linhas = r.linhas.filter((x) => x.artigo.loja === l.id);
      return html`<section class="cartao"><h2 class="loja ${l.id}">${l.nome}</h2><ul>${linhas.slice(0, POR_LOJA).map((x) => {
        const a = x.artigo;
        const outras = Object.entries(x.precos).filter(([k]) => k !== medida).map(([k, v]) => unitario(v, k)).join(" · ");
        const nome = urlSegura(a.url) ? html`<a href="${a.url}" target="_blank" rel="noopener noreferrer">${a.nome}</a>` : a.nome;
        return html`<li class="linha">${fotografia(a)}<span>${nome}<small>${[a.marca, tamanho(a.embalagem, a.a_peso), outras].filter(Boolean).join(" · ")}</small>${a.codigo ? html`<small>Código ${a.codigo}</small>` : ""}</span>
          <b>${unitario(x.valor, medida)}<small>${euro(preco(a))}${a.preco_imediato != null ? html` <s>${euro(a.preco_normal)}</s>` : ""}</small>
          ${x.com_descontos < x.valor * 0.995 ? html`<small>com descontos ${unitario(x.com_descontos, medida)}</small>` : ""}</b></li>`;
      })}</ul>${linhas.length > POR_LOJA ? html`<p class="nota">E mais ${linhas.length - POR_LOJA}, mais caros por ${POR[medida]}.</p>` : ""}</section>`;
    })}
    ${r.semMedida ? html`<p class="nota">${r.semMedida} ${r.semMedida === 1 ? "artigo não indica" : "artigos não indicam"} quanto traz por ${POR[medida]} e ${r.semMedida === 1 ? "ficou" : "ficaram"} de fora.</p>` : ""}`;
}

/** Produtos com imagem que vão aparecendo a cada letra. */
function sugestoes(termo) {
  const lista = sugerir(todos(), termo);
  if (!lista.length) return termo.trim().length < 2 ? "" : html`<p class="vazio">Nenhum produto com essas letras.</p>`;
  return html`<p class="nota">Toca num produto para o comparar com os parecidos, ou em Procurar.</p>
    <ul class="ladrilhos">${lista.map((a) => html`<li><button class="ladrilho sugestao" data-acao="comparar-parecidos" data-termo="${termoDe(a)}">${fotografia(a)}
      <span class="nome">${a.nome}</span><small>${[a.marca, tamanho(a.embalagem, a.a_peso)].filter(Boolean).join(" · ")}</small><small class="loja ${a.loja}">${loja(a.loja).nome}</small><b>${euro(preco(a))}${a.a_peso ? "/kg" : ""}</b></button></li>`)}</ul>`;
}

export function desenhar(ui) {
  const aEscrever = ui.escrito != null;
  const termo = aEscrever ? "" : ui.procura ?? "";
  const semLeitura = estado.db.lojas.filter((l) => !lidos.lojas[l.id]?.lido);
  return html`<form class="barra" id="procurar"><span class="com-x"><input type="search" name="termo" placeholder="Ex.: arroz basmati" aria-label="Nome do produto" value="${ui.escrito ?? termo}" autocomplete="off" enterkeyhint="search"><button type="button" class="limpar" data-limpar aria-label="Apagar o que escrevi">✕</button></span>
      <button class="btn principal">Procurar</button></form>
    <div id="resultado" aria-live="polite">${aEscrever && lidos.artigos ? sugestoes(ui.escrito) : termo && lidos.artigos ? resultado(procurar(estado.db, todos(), termo, { hoje: hoje() })) : falhou ? html`<p class="alerta">Não foi possível ir buscar os artigos. Confirma a internet e tenta outra vez.</p>` : lidos.artigos ? "" : html`<p class="nota">A ir buscar os artigos…</p>`}</div>
    ${termo ? semLeitura.map((l) => html`<p class="alerta">O ${l.nome} não deixa ler os preços automaticamente.
      ${l.id === "continente" ? html`<a href="https://www.continente.pt/pesquisa/?q=${encodeURIComponent(termo)}" target="_blank" rel="noopener noreferrer">Ver “${termo}” no site</a>
        <button class="btn" data-acao="colar-continente">Trazer preços do Continente</button>` : ""}</p>`) : ""}
    ${lidos.gerado ? html`<p class="nota">Preços das lojas online, lidos em ${dataHora(lidos.gerado)}. Os artigos menos procurados podem ter o preço de há alguns dias.</p>` : ""}`;
}
export function depois(raiz, ui) {
  raiz.querySelector("#procurar").addEventListener("submit", (e) => {
    e.preventDefault();
    ui.procura = e.target.elements.termo.value.trim();
    ui.escrito = null;
    document.activeElement?.blur();
    ui.redesenhar();
  });
  raiz.querySelector("[name=termo]").addEventListener("input", (e) => {
    ui.escrito = e.target.value;
    if (lidos.artigos) raiz.querySelector("#resultado").innerHTML = sugestoes(ui.escrito);
  });
  // A lista completa pode demorar: aparece quando chegar, sem apagar o que se está a escrever.
  carregarNomes().then((novo) => {
    if (!novo || ui.vista !== "procurar") return;
    if (ui.escrito != null) raiz.querySelector("#resultado").innerHTML = sugestoes(ui.escrito); else ui.redesenhar();
  }).catch(() => {});
  if (falhou || (lidos.artigos && lidos.artigos.gerado === lidos.gerado)) { falhou = false; return; }
  carregarArtigos().catch(() => { falhou = true; }).then(() => { if (ui.vista === "procurar") ui.redesenhar(); });
}

export const acoes = {
  "comparar-parecidos": (el, ui) => { Object.assign(ui, { procura: el.dataset.termo, escrito: null }); ui.redesenhar(); scrollTo(0, 0); },
};
