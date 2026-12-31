import test from "node:test";
import assert from "node:assert/strict";
import { lerPagina } from "../mcp-server/sites.js";
import { lerRobots, permitido } from "../mcp-server/rede.js";

// Páginas inventadas, com a estrutura verdadeira de cada site.
test("Continente: preço, medida e PVP recomendado à parte", () => {
  const [a, b] = lerPagina("continente", `<div data-product-tile-impression='{&quot;name&quot;:&quot;P&atilde;o XX&quot;,&quot;id&quot;:&quot;1&quot;,&quot;price&quot;:2.59,&quot;brand&quot;:&quot;XX&quot;}'>
    <a href="https://www.continente.pt/produto/pao-xx-1.html"><img data-src="https://www.continente.pt/a/images/col/1.jpg?sw=280&amp;sh=280"></a>
    <p class="pwc-tile--quantity">emb. 500 gr</p> PVPR 3,79€ <span>2</span><span>,59€</span> 5,18€/kg</div>
    <div data-product-tile-impression='{&quot;name&quot;:&quot;Sem preço&quot;,&quot;id&quot;:&quot;2&quot;}'></div>`);
  assert.deepEqual([a.nome, a.preco, a.preco_normal, a.pvpr, a.medida, a.por_medida], ["Pão XX", 2.59, null, 3.79, "emb. 500 gr", { valor: 5.18, por: "kg" }]);
  assert.equal(a.imagem, "https://www.continente.pt/a/images/col/1.jpg?sw=280&sh=280");
  assert.equal(b, undefined);
});
test("Auchan: só conta como promoção o preço que a loja cobrava", () => {
  const ler = (preco, precos) => lerPagina("auchan", `<div class="product" data-pid="7"><div data-gtm="{&quot;name&quot;:&quot;ARROZ XX 1KG&quot;,&quot;id&quot;:&quot;7&quot;,&quot;price&quot;:&quot;${preco}&quot;,&quot;brand&quot;:&quot;XX&quot;}" data-gtm-new="{&quot;price&quot;:&quot;27.47&quot;}">
    <div class="auc-product-tile__image-container"><a href="/pt/arroz-xx/7.html"></a></div>${precos}</div></div>`)[0];
  const venda = (p, x = "") => `<span class="sales"> <span class="value" content="${p}"> ${p} &euro; ${x}</span></span>`;
  const promo = ler("1.39", `<div class="auc-price__stricked"> <span class="list"> <span class="strike-through value" content="1.89"> 1,89 &euro; </span></span></div> ${venda("1.39")}`);
  assert.deepEqual([promo.preco, promo.preco_normal, promo.pvpr, promo.url], [1.39, 1.89, null, "https://www.auchan.pt/pt/arroz-xx/7.html"]);
  // Recomendado pela marca: não é o que a loja cobrava.
  const pvpr = ler("4.99", `<div class="auc-price__stricked"> <span class="list"> <span class="auc-price__pvpr"> PVPR: 9,99 &euro; </span></span></div> ${venda("4.99")}`);
  assert.deepEqual([pvpr.preco, pvpr.preco_normal, pvpr.pvpr], [4.99, null, 9.99]);
  // Peixe ao kg: 27,47 € é a peça inteira.
  const kg = ler("9.99", `<div class="auc-price__no-list"></div> ${venda("9.99", '<span class="auc-avgWeight">/Kg</span>')}`);
  assert.deepEqual([kg.preco, kg.preco_normal, kg.por_kg], [9.99, null, true]);
});
test("Pingo Doce: preço reduzido, embalagem e preço por kg", () => {
  const [a] = lerPagina("pingo-doce", `<div class="product" data-pid="9"><div data-gtm-info='{&quot;items&quot;:[{&quot;item_id&quot;:&quot;9&quot;,&quot;item_name&quot;:&quot;Arroz XX&quot;,&quot;item_brand&quot;:&quot;XX&quot;,&quot;price&quot;:2.54}]}'>
    <div class="product-unit"> 1 Kg | 2,54 €/Kg </div><span class="sales reduced-price"> <span class="value" content="2.54"></span> 2,54 &euro;</span>
    <span class="strike-through list"> <span class="value" content="2.98"></span></span></div></div>`);
  assert.deepEqual([a.preco, a.preco_normal, a.medida, a.por_medida], [2.54, 2.98, "1 Kg", { valor: 2.54, por: "kg" }]);
});
test("robots.txt: respeita as zonas excluídas e a regra mais específica", () => {
  const r = lerRobots("User-agent: Outro\nDisallow: /\n\nUser-agent: *\nDisallow: /pesquisa\nDisallow: *q=*\nDisallow: /*?start=\nAllow: /*.js$\nDisallow: /cart\n");
  const ver = (c) => permitido(r, c);
  assert.deepEqual(["/pesquisa/?q=arroz", "/x?q=1", "/a/?start=24", "/cart"].map(ver), [false, false, false, false]);
  assert.deepEqual(["/supermercado/mercearia/", "/produto/arroz-1.html", "/cart/a.js"].map(ver), [true, true, true]);
});
test("Pingo Doce: preço já por kg e peso escrito como unidade", () => {
  const bloco = (unidade, preco) => `<div class="product" data-pid="9"><div data-gtm-info='{&quot;items&quot;:[{&quot;item_id&quot;:&quot;9&quot;,&quot;item_name&quot;:&quot;XX&quot;}]}'>
    <div class="product-unit">${unidade}</div><span class="sales"> <span class="value" content="2.99"></span> ${preco}</span></div></div>`;
  assert.equal(lerPagina("pingo-doce", bloco("0.43 Kg", "2,99 &euro;/Kg"))[0].por_kg, true);
  const [b] = lerPagina("pingo-doce", bloco("0.4 Un | 17,45 €/Un", "6,98 &euro;"));
  assert.deepEqual([b.por_kg, b.medida, b.por_medida], [false, "0.4 Kg", { valor: 17.45, por: "kg" }]);
});
