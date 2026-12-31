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
