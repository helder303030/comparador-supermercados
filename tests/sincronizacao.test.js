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
const p = (e, id) => e.db.produtos.find((x) => x.id === id);
const perfil = (e, id) => e.db.perfis.find((x) => x.id === id);
test("primeira ligação: as escolhas feitas antes de entrar passam para o outro telemóvel", () => {
  const servidor = novo((e) => { p(e, "sal").so_lojas = ["auchan"]; perfil(e, "base-auchan").num_cartoes = 3; e.db.definicoes.lojas.auchan.teto_compras = 50; });
  const dela = novo((e) => {
    Object.assign(p(e, "leite"), { so_lojas: ["continente"], so_marca: "propria", favorito: [{ variante: "Magro", quantidade: 6, unidade: "L" }] });
    p(e, "cafe").espera = { variante: "Moído", quantidade: 1, unidade: "kg", desde: "2026-12-30", ate: null };
    p(e, "sal").so_lojas = ["continente"];
    p(e, "sal").favorito = [{ variante: "Fino", quantidade: 1, unidade: "kg" }];
    perfil(e, "base-pingo-doce").num_cartoes = 5;
    perfil(e, "base-auchan").num_cartoes = 7;
    e.db.definicoes.lojas["pingo-doce"].teto_compras = 200;
    e.db.definicoes.lojas.auchan.teto_compras = 90;
  });
  const remoto = fatias(servidor);
  aplicarOps(remoto, fundir(dela, remoto, semente));
  const r = paraEstado(remoto, servidor);
  assert.deepEqual([p(r, "leite").so_lojas, p(r, "leite").so_marca, p(r, "leite").favorito.length], [["continente"], "propria", 1]);
  assert.ok(p(r, "cafe").espera);
  assert.deepEqual([p(r, "sal").so_lojas, p(r, "sal").favorito.length], [["auchan"], 1], "em conflito ganha o servidor, o resto junta-se");
  assert.deepEqual([perfil(r, "base-pingo-doce").num_cartoes, perfil(r, "base-auchan").num_cartoes], [5, 3]);
  assert.deepEqual([r.db.definicoes.lojas["pingo-doce"].teto_compras, r.db.definicoes.lojas.auchan.teto_compras], [200, 50]);
  assert.deepEqual(fundir(novo(), fatias(servidor), semente), [], "quem não mexeu em nada não envia nada");
});
test("os dois mudam o mesmo produto ao mesmo tempo: ficam as duas coisas", () => {
  const base = novo((e) => { p(e, "leite").favorito = [{ variante: "Magro", quantidade: 1, unidade: "L" }]; });
  const a = structuredClone(base);
  p(a, "leite").so_lojas = ["continente"];
  a.db.definicoes.lojas.auchan.teto_compras = 10;
  const b = structuredClone(base);
  delete p(b, "leite").favorito;
  b.db.definicoes.lista_aberta = "x";
  const remoto = fatias(base);
  aplicarOps(remoto, JSON.parse(JSON.stringify(diferencas(base, a))));
  aplicarOps(remoto, JSON.parse(JSON.stringify(diferencas(base, b))));
  const r = paraEstado(remoto, base);
  assert.deepEqual([p(r, "leite").so_lojas, p(r, "leite").favorito, p(r, "leite").nome], [["continente"], undefined, "Leite"]);
  assert.deepEqual([r.db.definicoes.lojas.auchan.teto_compras, r.db.definicoes.lista_aberta], [10, "x"]);
  remoto.produtos.set("leite", { favorito: [] });
  assert.equal(p(paraEstado(remoto, base), "leite"), undefined, "apagado pelo outro não volta a meio");
});
