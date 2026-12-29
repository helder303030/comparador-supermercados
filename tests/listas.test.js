import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { normalizar } from "../app/estado.js";
import { fatias, paraEstado, iguais } from "../app/sincronizacao.js";
import { gravarSozinha, guardarLista, novaLista, abrirLista, repetirLista, apagarLista, idAberta, listaAberta } from "../app/listas.js";
import { dataHora } from "../app/util.js";

const semente = JSON.parse(readFileSync(new URL("../data/db.json", import.meta.url)));
const inicio = () => normalizar({ db: structuredClone(semente) });
const item = (produto_id, quantidade = 1) => {
  const p = semente.produtos.find((x) => x.id === produto_id);
  return { produto_id, variante: p.variante_padrao ?? p.variantes[0] ?? null, quantidade, unidade: p.metrica };
};
/** O mesmo que alterar() faz, sem ecrã. */
const mudar = (e, f) => { const n = structuredClone(e); f(n); gravarSozinha(e, n); return n; };
const ids = (l) => l.map((i) => i.produto_id);

test("cada alteração grava a lista sozinha, com data e hora", () => {
  let e = mudar(inicio(), (x) => x.lista.push(item("sal")));
  e = mudar(e, (x) => x.lista.push(item("oleo")));
  assert.equal(e.db.listas.length, 1);
  assert.deepEqual(ids(listaAberta(e).artigos), ["sal", "oleo"]);
  assert.ok(Date.now() - new Date(listaAberta(e).gravada) < 5000);
  assert.equal(dataHora("2026-07-01T23:30:00.000Z"), "02/07/2026 às 00:30");
});
test("várias listas: nova, abrir, editar e voltar sem misturar", () => {
  let e = mudar(inicio(), (x) => x.lista.push(item("sal", 3)));
  e = mudar(e, (x) => { x.riscados["auchan|0|sal"] = true; });
  e = mudar(e, (x) => guardarLista(x, "Mês"));
  const a = idAberta(e);
  e = mudar(e, novaLista);
  assert.deepEqual([e.lista, e.riscados, idAberta(e)], [[], {}, null]);
  e = mudar(e, (x) => x.lista.push(item("oleo")));
  const b = idAberta(e);
  e.db.listas.find((l) => l.id === a).gravada = "2026-01-01T10:00:00.000Z";
  e = mudar(e, (x) => abrirLista(x, a));
  assert.deepEqual([ids(e.lista), e.lista[0].quantidade, e.riscados], [["sal"], 3, { "auchan|0|sal": true }]);
  assert.equal(listaAberta(e).gravada, "2026-01-01T10:00:00.000Z"); // abrir não muda a data
  e = mudar(e, (x) => x.lista.push(item("ovos")));
  assert.notEqual(listaAberta(e).gravada, "2026-01-01T10:00:00.000Z");
  e = mudar(e, (x) => abrirLista(x, b));
  assert.deepEqual(ids(e.lista), ["oleo"]);
  assert.deepEqual(ids(e.db.listas.find((l) => l.id === a).artigos), ["sal", "ovos"]);
});
test("repetir não mexe na original; apagar a aberta esvazia a lista", () => {
  let e = mudar(inicio(), (x) => x.lista.push(item("sal")));
  const a = idAberta(e);
  e = mudar(e, (x) => repetirLista(x, a));
  assert.equal(e.db.listas.length, 2);
  e = mudar(e, (x) => { x.lista = []; x.lista.push(item("ovos")); });
  assert.deepEqual(ids(e.db.listas.find((l) => l.id === a).artigos), ["sal"]);
  e = mudar(e, (x) => apagarLista(x, idAberta(x)));
  assert.deepEqual([e.lista.length, e.db.listas.map((l) => l.id)], [0, [a]]);
});
test("lista vazia sem nome não fica; com nome fica", () => {
  const e = mudar(inicio(), (x) => x.lista.push(item("sal")));
  assert.equal(mudar(e, (x) => { x.lista = []; }).db.listas.length, 0);
  assert.equal(mudar(mudar(e, (x) => guardarLista(x, "Mês")), (x) => { x.lista = []; }).db.listas.length, 1);
});
test("lista antiga com produtos apagados ou variantes mudadas abre sem erros", () => {
  let e = mudar(inicio(), (x) => x.lista.push(item("sal"), item("oleo"), item("arroz-agulha")));
  const a = idAberta(e);
  e = mudar(e, novaLista);
  e = mudar(e, (x) => { x.db.produtos = x.db.produtos.filter((p) => p.id !== "sal"); Object.assign(x.db.produtos.find((p) => p.id === "oleo"), { variantes: ["Girassol"], variante_padrao: "Girassol" }); });
  e = mudar(e, (x) => abrirLista(x, a));
  assert.deepEqual(e.lista.map((i) => [i.produto_id, i.variante]), [["oleo", "Girassol"], ["arroz-agulha", item("arroz-agulha").variante]]);
});
test("lista de antes desta versão não se perde, e tudo sincroniza", () => {
  let e = normalizar({ db: structuredClone(semente), lista: [item("sal")] });
  e = mudar(e, novaLista);
  assert.deepEqual(ids(e.db.listas[0].artigos), ["sal"]);
  assert.ok(iguais(paraEstado(fatias(e), e), e));
});
