import { html, numero, lerNumero, nomeCompleto, nomeUnidade, semAcentos } from "../util.js";
import { estado, alterar, loja, produto, novoItem, chaveItem } from "../estado.js";
import { imagem, linhaGuardada } from "../imagem.js";
import { abrirDialogo, toast } from "../dialogos.js";
import { formProduto } from "./catalogo.js";
import { faixaLista } from "./listas.js";
import { metas } from "./meta.js";
import { acoes as acoesCodigo, filtrarComLojas, geralFavorito } from "./juntar-codigo.js";
import { unidades } from "../precos.js";
import { emMetrica, lerPack } from "../../motor/index.js";
import { verSites } from "./sites.js";
import { favoritoNoLugar, favoritos, juntarFavoritos, porFavorito } from "../listas.js";
import { botoesOnde, seccaoEspera, acoes as acoesOnde, mudancas as mudancasOnde } from "./onde.js";
import { ondeMaisBarato, precosNasLojas } from "./nas-lojas.js";
import { botaoEncolher, corredores, filtroLista, acoes as acoesCorredores } from "./corredores.js";

export const titulo = "Lista de compras";
const PASSO = { kg: 0.25, L: 0.5, dose: 10, rolo: 2, un: 1, emb: 1 };
const passo = (i) => (i.unidade === produto(i.produto_id).metrica
  ? Math.min(PASSO[i.unidade], produto(i.produto_id).quantidade_padrao || Infinity) : PASSO[i.unidade] ?? 1);

function quantidade(i, p, varias) {
  const k = chaveItem(i);
  const nome = i.variante ?? p.nome;
  return html`<div class="quantidade">
    ${varias ? html`<span class="qual">${i.variante}</span>` : ""}
    <button class="btn redondo" data-acao="menos" data-k="${k}" aria-label="Menos ${nome}">−</button>
    <input class="qtd" inputmode="decimal" data-muda="qtd" data-k="${k}" value="${numero(i.quantidade)}" aria-label="Quantidade de ${nome}">
    <button class="btn redondo" data-acao="mais" data-k="${k}" aria-label="Mais ${nome}">+</button>
    <select data-muda="unidade" data-k="${k}" aria-label="Unidade de ${nome}">
      ${unidades(p, i.variante, i.unidade).map((u) => html`<option value="${u}" ${u === i.unidade ? html`selected` : ""}>${nomeUnidade(u)}</option>`)}
    </select></div>`;
}

const feitas = new WeakMap();
function linha(p) {
  const itens = estado.lista.filter((i) => i.produto_id === p.id);
  return itens.length ? fazerLinha(p, itens) : linhaGuardada(feitas, p, "", () => fazerLinha(p, itens));
}
function fazerLinha(p, itens) {
  return html`<li class="produto ${itens.length ? "ativo" : ""} ${p.favorito?.length ? "favorito" : ""}" data-nome="${semAcentos(`${p.nome} ${p.variantes.join(" ")}`)}">
    <button class="estrela" data-acao="favorito" data-id="${p.id}" aria-pressed="${p.favorito?.length ? "true" : "false"}" aria-label="Favorito: ${p.nome}">${p.favorito?.length ? "★" : "☆"}</button>
    <button class="ir-site" data-acao="sites" data-id="${p.id}" aria-label="Ver ${p.nome} nos sites das lojas"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c3 3 3.5 6 3.5 9s-.5 6-3.5 9c-3-3-3.5-6-3.5-9S9 6 12 3z"/></svg></button>
    <label class="ladrilho">${imagem(p, itens[0])}<span class="nome">${p.nome}</span><input type="checkbox" class="juntar" data-muda="produto" data-id="${p.id}" ${itens.length ? html`checked` : ""}></label>
    ${itens.length && p.variantes.length ? html`<div class="chips" role="group" aria-label="Variantes de ${p.nome}">
      ${p.variantes.map((v) => html`<button class="chip" data-acao="variante" data-id="${p.id}" data-v="${v}"
        aria-pressed="${itens.some((i) => i.variante === v) ? "true" : "false"}">${v}</button>`)}</div>` : ""}
    ${itens.map((i) => html`${quantidade(i, p, itens.length > 1)}${precosNasLojas(i)}`)}
    ${itens.length ? botoesOnde(p, itens[0]) : ""}</li>`;
}

/** Por baixo do filtro: juntar todos os favoritos à lista, ou guardar a lista toda nos favoritos. */
function atalhos(ui) {
  const faltaFav = () => estado.db.produtos.filter((p) => !p.favorito?.length && estado.lista.some((i) => i.produto_id === p.id)).length;
  const faltaLista = () => favoritos(estado).filter((i) => !estado.lista.some((x) => chaveItem(x) === chaveItem(i))).length;
  if (ui.corredor === "favoritos" && faltaLista()) return html`<button class="btn largo" data-acao="juntar-favoritos">Juntar à lista os ${faltaLista()} que faltam</button>`;
  if (ui.corredor === "lista" && faltaFav()) return html`<button class="btn largo" data-acao="tudo-favorito">★ Guardar ${faltaFav()} nos favoritos</button>`;
  return "";
}

const extras = () => estado.lista.filter((i) => i.extra);

export function desenhar(ui) {
  const n = estado.lista.length;
  return html`<div class="barra"><span class="com-x"><input type="search" id="pesquisa" placeholder="Procurar produto" aria-label="Procurar produto" value="${ui.pesquisa}"><button type="button" class="limpar" data-limpar aria-label="Apagar o que escrevi">✕</button></span>
      <button class="btn" data-acao="novo-produto">+ Novo</button></div>
    <div class="barra dois"><button class="btn" data-acao="codigo-lista">📷 Ler código</button>
      <button class="btn" data-ir="procurar">🔍 Comparar preços</button></div>
    <div id="fora-da-pesquisa">${faixaLista()}<div id="metas" aria-live="polite">${metas()}</div>${seccaoEspera(ui)}</div>
    ${filtroLista(ui, n, estado.db.produtos.filter((p) => p.favorito?.length).length)}
    ${ui.pesquisa.trim() ? "" : botaoEncolher(ui)}
    ${atalhos(ui)}
    ${corredores(ui, { classe: "ladrilhos", linha, nota: (ps) => {
      const na = ps.filter((p) => estado.lista.some((i) => i.produto_id === p.id)).length;
      return na ? html`<b>${na} na lista</b>` : ps.length;
    } })}
    ${["", "lista"].includes(ui.corredor) && extras().length ? html`<section class="cartao"><h3>Fora do plano, só nesta compra</h3><ul>${extras().map((i) => html`<li class="linha"><span>${i.extra.nome}<small>${loja(i.oferta.loja).nome}</small></span><button class="btn" data-acao="tirar-extra" data-id="${i.produto_id}">Retirar</button></li>`)}</ul></section>` : ""}
    <section class="cartao" id="das-lojas" aria-live="polite" hidden></section>
    <div class="vazio" id="sem-resultados" hidden><p>Ainda não tens nenhum produto com esse nome.</p><button class="btn principal" data-acao="novo-produto">+ Criar e juntar à lista</button></div>
    ${n ? html`<div class="resumo"><button class="btn" data-acao="guardar-lista">Guardar</button>
      <button class="btn principal" data-ir="orcamento">Comparar ${n} ${n === 1 ? "artigo" : "artigos"}</button></div>` : ""}`;
}
export const depois = filtrarComLojas;

const item = (e, k) => e.lista.find((i) => chaveItem(i) === k);
/** Nada sai da lista sem perguntar. */
const retirar = (nome) => confirm(`Queres retirar ${nome} da lista?`);
const somar = (sinal) => (el) => {
  const agora = item(estado, el.dataset.k);
  const novo = Math.round((agora.quantidade + sinal * passo(agora)) * 1000) / 1000;
  if (novo <= 0 && !retirar(nomeCompleto(produto(agora.produto_id), agora.variante))) return;
  alterar((e) => {
    const i = item(e, el.dataset.k);
    delete i.real; // a quantidade mudou: deixa de valer a confirmada na loja
    if (novo > 0) i.quantidade = novo;
    else e.lista = e.lista.filter((x) => x !== i);
  });
};

export const acoes = {
  mais: somar(1),
  menos: somar(-1),
  variante: (el) => {
    const { id, v } = el.dataset;
    if (estado.lista.some((i) => i.produto_id === id && i.variante === v) && !retirar(nomeCompleto(produto(id), v))) return;
    alterar((e) => {
      const k = e.lista.findIndex((i) => i.produto_id === id && i.variante === v);
      if (k >= 0) e.lista.splice(k, 1);
      else e.lista.push(novoItem(produto(id), v));
    });
  },
  ...acoesCorredores,
  sites: (el) => verSites(produto(el.dataset.id), estado.lista.find((i) => i.produto_id === el.dataset.id)),
  "tirar-extra": (el) => alterar((e) => {
    e.lista = e.lista.filter((i) => i.produto_id !== el.dataset.id);
    for (const k of Object.keys(e.riscados)) if (k.includes(`|${el.dataset.id}::`)) delete e.riscados[k];
  }),
  favorito: (el) => {
    const { id } = el.dataset;
    const tinha = produto(id).favorito?.length;
    alterar((e) => { const p = produto(id, e); if (tinha) p.favorito = null; else porFavorito(e, p, novoItem(p)); }, { contas: false });
    const g = !tinha && geralFavorito(produto(id));
    if (!g) return toast(tinha ? "Saiu dos favoritos" : "Guardado nos favoritos");
    const nome = nomeCompleto(g.geral, g.variante);
    abrirDialogo({ titulo: "Guardado nos favoritos", botao: `Tirar “${nome}” dos favoritos`,
      corpo: html`<p><b>${produto(id).nome}</b> já está nos favoritos, mas “${nome}” também.</p><p class="nota">Se só compras este, tira o outro. Se queres os dois, carrega em Fechar.</p>`,
      guardar: () => { alterar((e) => { const p = produto(id, e); favoritoNoLugar(e, p, novoItem(p), g.geral.id, g.variante); }, { contas: false }); } });
  },
  "tudo-favorito": () => {
    alterar((e) => { for (const p of e.db.produtos) if (!p.favorito?.length && e.lista.some((i) => i.produto_id === p.id)) porFavorito(e, p); }, { contas: false });
    toast("Guardados nos favoritos, com estas quantidades");
  },
  "juntar-favoritos": () => { alterar(juntarFavoritos); toast("Favoritos juntos à lista"); },
  ...acoesOnde,
  ...acoesCodigo,
  "novo-produto": (_, ui) => formProduto(null, { nome: ui.pesquisa, juntarALista: true }),
};
export const mudancas = {
  ...mudancasOnde,
  produto: (el) => {
    const { id } = el.dataset;
    if (!el.checked && !retirar(produto(id).nome)) { el.checked = true; return; }
    alterar((e) => {
      if (el.checked) e.lista.push(novoItem(produto(id)));
      else e.lista = e.lista.filter((i) => i.produto_id !== id);
    });
    const novo = estado.lista.find((i) => i.produto_id === id);
    if (novo) toast(`Juntei ${produto(id).nome}. ${ondeMaisBarato(novo)}`);
  },
  qtd: (el) => {
    const n = lerNumero(el.value);
    if (!(n > 0)) toast("A quantidade tem de ser maior do que zero");
    alterar((e) => { if (n > 0) { const i = item(e, el.dataset.k); i.quantidade = n; delete i.real; } });
  },
  unidade: (el) => alterar((e) => {
    const i = item(e, el.dataset.k);
    // Mantém o que estava pedido: 12 L passam a 2 packs de 6 × 1 L, e o contrário.
    const antes = emMetrica(i) ?? (produto(i.produto_id).quantidade_padrao || 1);
    const pack = lerPack(el.value);
    i.unidade = el.value;
    delete i.real;
    i.quantidade = pack ? Math.max(1, Math.round(antes / pack.total)) : el.value === "emb" ? 1 : antes;
  }),
};
