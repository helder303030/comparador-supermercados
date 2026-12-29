import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { normalizar } from "../app/estado.js";
import { fatias, diferencas, aplicarOps, paraEstado, temDados, fundir, vazio, iguais } from "../app/sincronizacao.js";

const semente = JSON.parse(readFileSync(new URL("../data/db.json", import.meta.url)));
const novo = (f = () => {}) => { const e = normalizar({ db: structuredClone(semente) }); f(e); return e; };
const comPreco = (id, produto_id = "sal") => (e) => {
  e.db.ofertas.push({ id, produto_id, loja: "auchan", variante: "Fino", preco_normal: 1 });
  e.db.historico.push({ oferta_id: id, produto_id, data: "2027-01-01", preco_normal: 1 });
};

test("estado -> documentos -> estado não perde nada", () => {
  const e = novo((x) => { comPreco("o1")(x); x.riscados["a|0|b/c"] = true; x.lista.push({ produto_id: "sal", variante: "1/2", quantidade: 1, unidade: "kg" }); });
  const volta = paraEstado(fatias(e), e);
  assert.ok(iguais(volta, e));
  for (const [c, m] of Object.entries(fatias(e))) if (c !== "historico") for (const id of m.keys()) assert.ok(!id.includes("/"), id);
});
test("diferenças enviam só o que mudou e reproduzem o novo estado", () => {
  const a = novo(comPreco("o1"));
  const b = structuredClone(a);
  b.db.ofertas[0].preco_normal = 2;
  b.lista.push({ produto_id: "sal", variante: "Fino", quantidade: 1, unidade: "kg" });
  b.db.produtos.pop();
  const ops = diferencas(a, b);
  assert.deepEqual(ops.map((o) => [o.c, !!o.d]), [["produtos", false], ["ofertas", true], ["lista", true]]);
  const remoto = fatias(a);
  aplicarOps(remoto, ops);
  assert.ok(iguais(paraEstado(remoto, a), b));
  assert.deepEqual(diferencas(a, structuredClone(a)), []);
});
test("fusão: junta preços locais, ganha o servidor, não ressuscita o catálogo apagado", () => {
  const servidor = novo((e) => { e.db.produtos = e.db.produtos.filter((p) => p.id !== "oleo" && p.id !== "sal"); });
  servidor.db.produtos[0].nome = "Nome do servidor";
  const remoto = fatias(servidor);
  aplicarOps(remoto, fundir(novo(comPreco("o1")), remoto, semente));
  const r = paraEstado(remoto, servidor);
  assert.equal(r.db.ofertas.length, 1);
  assert.equal(r.db.historico.length, 1);
  assert.equal(r.db.produtos[0].nome, "Nome do servidor");
  assert.ok(r.db.produtos.some((p) => p.id === "sal")); // tem um preço local, por isso volta
  assert.ok(!r.db.produtos.some((p) => p.id === "oleo"));
});
test("servidor vazio ou incompleto não conta como tendo dados", () => {
  const r = vazio();
  assert.equal(temDados(r), false);
  r.config = fatias(novo()).config;
  assert.equal(temDados(r), true);
});
test("nenhum email verdadeiro nas regras públicas", () => {
  const regras = readFileSync(new URL("../firestore.rules", import.meta.url), "utf8");
  assert.deepEqual(regras.match(/[\w.-]+@[\w.-]+/g), ["EMAIL-1@gmail.com", "EMAIL-2@gmail.com"]);
});
