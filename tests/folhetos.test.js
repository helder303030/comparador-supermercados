import test from "node:test";
import assert from "node:assert/strict";
import { artigosDoFolheto, lerDatas, listaAuchan, listaPingoDoce, regiaoDe } from "../mcp-server/folhetos.js";

test("folhetos: datas com e sem ano, também na passagem de ano", () => {
  assert.deepEqual(lerDatas("De 28 de Dezembro a 4 de Janeiro", "2026-12-31"), { inicio: "2026-12-28", fim: "2027-01-04" });
  assert.deepEqual(lerDatas("De 28 de Dezembro a 4 de Janeiro", "2027-01-02"), { inicio: "2026-12-28", fim: "2027-01-04" });
  assert.deepEqual(lerDatas("26 a 31 Dezembro de 2026", "2026-12-31"), { inicio: "2026-12-26", fim: "2026-12-31" });
  assert.deepEqual(lerDatas("27 Dezembro de 2026 a 26 Janeiro de 2027", "2026-12-31"), { inicio: "2026-12-27", fim: "2027-01-26" });
  assert.deepEqual(lerDatas("De 3 a 9 de Março", "2027-03-05"), { inicio: "2027-03-03", fim: "2027-03-09" });
  assert.equal(lerDatas("Todo o ano", "2026-12-31"), null);
});
test("folhetos: região, categoria e artigos", () => {
  assert.equal(regiaoDe("Folheto Açores"), "acores");
  assert.equal(regiaoDe("/madeira/S52/"), "madeira");
  assert.equal(regiaoDe("/continental-lojas-grandes/"), "continente");
  assert.equal(regiaoDe("Vinhos"), null);
  const pd = `<li class="js-leaflet-list-chip" data-id="1"> <span>Supermercado</span></li>
    <a href="https://folhetos.pingodoce.pt/2026/poupe/madeira/S52/" class="leaflet-card js-leaflet-card js-leaflet-card-category-1"><div class="title">Folheto Madeira</div><p class="date">De 28 de Dezembro a 4 de Janeiro</p></a>`;
  assert.deepEqual(listaPingoDoce(pd, "2026-12-31"), [{ loja: "pingo-doce", nome: "Folheto Madeira", inicio: "2026-12-28", fim: "2027-01-04", categoria: "Supermercado", regiao: "madeira", url: "https://folhetos.pingodoce.pt/2026/poupe/madeira/S52/" }]);
  const au = `<div class="col-6 auc-leaflets__item"><img title='Especial Caf&eacute;' /> <span>Especial Caf&eacute;</span> 01 a 31 Dezembro de 2026 <a href="/pt/folhetos/especial-cafe/">Ver Produtos</a></div>`;
  assert.equal(listaAuchan(au, "2026-12-31")[0].nome, "Especial Café");
  assert.equal(listaAuchan(au, "2026-12-31")[0].fim, "2026-12-31");
  assert.deepEqual(artigosDoFolheto('x"pageTexts":["Campanha de 2026 válida até 99999","985787 962511 985787",null],"b":[1]'), ["985787", "962511"]);
  assert.deepEqual(artigosDoFolheto('"pageTexts":[],'), []);
});

test("folhetos das ilhas: liga ao artigo certo, separa palavras coladas e só confia nos frescos ao kg", async () => {
  const { ligarFolheto, precosDoFolheto, separador } = await import("../mcp-server/regioes.js");
  const art = (id, nome, marca, preco_normal, embalagem, a_peso = false) => ({ loja: "pingo-doce", id, nome, marca, preco_normal, preco_imediato: null, embalagem, a_peso });
  const cat = [art("1", "Azeite Subtil", "Gallo", 4.69, { volume_l: 0.75 }), art("2", "Azeite Subtil", "Gallo", 9.2, { volume_l: 1.5 }), art("3", "Azeite Subtil", "Oliveira", 4.69, { volume_l: 0.75 }),
    art("4", "Lombo de Porco Fatiado", "Pingo Doce", 9, { peso_kg: 1 }, true), art("5", "Refrigerante Sumol de Laranja", "Sumol", 1.75, { volume_l: 1.5 }), art("6", "Refrigerante Sumol de Ananás", "Sumol", 1.75, { volume_l: 1.5 }), art("7", "Batatas Fritas", "Pingo Doce", 1, { peso_kg: 0.2 })];
  const lidos = [{ nome: "AZEITESUBTIL GALLO 75cl", antes: 4.69, preco: 3.79, por: "un" }, { nome: "LOMBODEPORCO A granel", antes: 5.29, preco: 3.69, por: "kg" },
    { nome: "REFRIGERANTE C/GAS SUMOL Laranja/Ananas 1,5It", antes: 1.75, preco: 1.29, por: "un" }, { nome: "BATATAS PRINGLES Original 175g", antes: 2.99, preco: 1.99, por: "un" }];
  const r = ligarFolheto(lidos, cat, separador(cat.flatMap((a) => [a.nome, a.marca])));
  assert.deepEqual(r.map((x) => x.ids), [["1"], [], ["5", "6"], []]);
  assert.equal(r[1].nome, "Lombo de porco");
  const { produtos } = JSON.parse((await import("node:fs")).readFileSync(new URL("../data/db.json", import.meta.url)));
  const f = precosDoFolheto({ url: "https://folhetos.pingodoce.pt/x/", nome: "M", regiao: "madeira", inicio: "2026-12-28", fim: "2027-01-04" }, r, new Map(produtos.map((p) => [p.id, p])), "2026-12-31");
  assert.deepEqual(f.precos, { 1: [4.69, 3.79], 5: [1.75, 1.29], 6: [1.75, 1.29] });
  assert.deepEqual(f.ofertas.map((o) => [o.produto_id, o.preco_imediato, o.a_peso]), [["lombo-de-porco", 3.69, true]]);
  assert.equal(f.artigos.length, 2);

  const { naRegiao } = await import("../motor/index.js");
  const o = (id, loja, preco_imediato) => ({ id: `auto-${loja}-${id}-azeite`, loja, preco_normal: 4.69, preco_imediato, historia: { promo: {} } });
  const autos = [o("1", "pingo-doce", null), o("9", "pingo-doce", 2), o("1", "auchan", 2)];
  assert.equal(naRegiao(autos, [f], "continente", "2026-12-31", "ofertas"), autos);
  const m = naRegiao(autos, [f], "madeira", "2026-12-31", "ofertas");
  assert.deepEqual(m.map((x) => x.preco_imediato), [3.79, null, 2, 3.69], "folheto; promoção do continente não conta; outra loja igual; fresco do folheto");
  assert.equal(naRegiao(autos, [f], "madeira", "2027-01-05", "ofertas").length, 3, "acabou o folheto");
  assert.equal(naRegiao(autos, [f], "acores", "2026-12-31", "ofertas")[0].preco_imediato, null);
});
