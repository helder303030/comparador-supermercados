// O mesmo produto em cada loja, lado a lado, com o botão para abrir a página no site.
import { html, descricao, euro, nomeCompleto, tamanho, dataPt, urlSegura } from "../util.js";
import { loja } from "../estado.js";
import { abrirDialogo } from "../dialogos.js";
import { chaveOrigem, vigiarImagens } from "../imagem.js";
import { noChrome } from "./continente.js";
import { artigosPorLoja, imagemSegura } from "../precos.js";
import { textoPrecoUnitario } from "../../motor/index.js";

function cartao({ loja: id, linha, url, procura }) {
  const o = linha?.oferta;
  const nome = loja(id).nome;
  const foto = imagemSegura(o?.imagem);
  return html`<li><h3 class="loja ${id}">${nome}</h3>
    ${o ? html`${foto ? html`<img src="${foto}" alt="" referrerpolicy="no-referrer" ${chaveOrigem("🛒")}>` : ""}
      <p>${descricao(o)}<small>${tamanho(o.embalagem, o.a_peso)}</small></p>
      <p><b>${euro(o.preco_imediato ?? o.preco_normal)}${o.a_peso ? "/kg" : ""}</b>${o.preco_imediato ? html` <s>${euro(o.preco_normal)}</s>` : ""}<small>${textoPrecoUnitario(linha)}</small><small>preço de ${dataPt(o.data)}</small></p>`
      : html`<p class="nota">${procura && url ? "Ainda sem preço na app." : "Não encontrei este produto nesta loja."}</p>`}
    ${url ? html`<a class="btn principal" href="${noChrome(urlSegura(url))}" target="_blank" rel="noopener noreferrer">${procura ? "Procurar" : "Abrir"} no ${nome}</a>` : ""}</li>`;
}
export function verSites(p, item) {
  abrirDialogo({ titulo: nomeCompleto(p, item?.variante ?? p.variante_padrao), corpo: html`<ul class="lado-a-lado">${artigosPorLoja(p, item).map(cartao)}</ul>`, aoAbrir: (form) => vigiarImagens(form) });
}
