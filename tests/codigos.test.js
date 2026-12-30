import test from "node:test";
import assert from "node:assert/strict";
import { LOJAS, compactar, porLer } from "../mcp-server/codigos.js";

const B = "https://www.auchan.pt/pt";
const ha = (d) => new Date(Date.now() - d * 864e5).toISOString().slice(0, 10);
test("leitura de todos os artigos: catálogo e supermercado primeiro, sem repetir", () => {
  const us = [`${B}/tecnologia/x/tv/1.html`, `${B}/bebidas-e-garrafeira/sumos-e-nectares/nectares/nectar-pera-0.30l/2.html`, `${B}/campanhas/y/nectar-pera-0.30l/2.html`,
    `${B}/alimentacao/mercearia/x/coisa/3.html`, `${B}/alimentacao/mercearia/x/coisa-antiga/4.html`, `${B}/alimentacao/mercearia/x/coisa-recente/5.html`];
  const { fila, todos } = porLer(us, { 4: { nome: "a", lido: ha(20) }, 5: { nome: "b", lido: ha(2) } }, LOJAS.auchan);
  assert.equal(todos.size, 5);
  assert.deepEqual(fila.map((x) => x.n), ["2", "3", "1", "4"]);
  assert.match(fila[0].u, /sumos-e-nectares/);
});
test("lista compacta para a procura por nome", () => {
  const a = (id, x) => ({ id, nome: `N${id}`, marca: "", preco_normal: 2, preco_imediato: null, embalagem: { volume_l: 0.3 }, a_peso: false, url: `${B}/a/${id}.html`, imagem: `https://i/${id}.jpg`, codigo: "5601260047108", ...x });
  const c = compactar([a("1"), a("2", { preco_imediato: 1, imagem: null, codigo: "" })], "g");
  assert.equal(c.url, `${B}/a/`);
  assert.deepEqual(c.artigos, [["1", "N1", "", 2, 0, { volume_l: 0.3 }, 0, "1.html", "https://i/1.jpg".slice(c.img.length), "5601260047108"], ["2", "N2", "", 1, 2, { volume_l: 0.3 }, 0, "2.html", 0, 0]]);
});
