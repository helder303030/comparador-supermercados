// Guarda do guia docs/novo-supermercado.md: ao juntar uma loja ao data/db.json, diz o que falta em cada ficheiro.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LOJAS, eComum } from "../mcp-server/codigos.js";
import { LOJAS as NA_HORA } from "../intermediario/worker.js";
import { eMarcaPropria, MARCAS_PROPRIAS } from "../motor/escolhas.js";
import { normalizar, novidades } from "../app/estado.js";

const ler = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const db = JSON.parse(ler("data/db.json"));
const DE_INICIO = ["continente", "pingo-doce", "auchan"];
const linha = (f, inicio) => ler(f).split("\n").find((l) => l.includes(inicio)) ?? "";

test("cada supermercado está em todos os sítios da app", () => {
  const faltas = [];
  const ver = (id, ok, onde) => { if (!ok) faltas.push(`${id}: falta em ${onde}`); };
  for (const { id, nome } of db.lojas) {
    const perfil = db.perfis.find((p) => p.id === `base-${id}`);
    ver(id, perfil?.loja === id && db.definicoes.perfis_ativos[id] === perfil.id && db.definicoes.lojas[id], "data/db.json (perfil base e definições)");
    ver(id, DE_INICIO.includes(id) || db.novidades.some((n) => n.lojas?.includes(id)), "data/db.json (novidades: sem isto não chega às contas que já existem)");
    ver(id, ler("app/estilo.css").split(`--${id}: #`).length === 3 && ler("app/estilo.css").includes(`.loja.${id}::before`), "app/estilo.css (cor clara, cor escura e .loja)");
    ver(id, linha("app/leitura.js", "const loja = [[").includes(`"${id}"`) && linha("app/leitura.js", "const lojas = [[").includes(`"${id}"`), "app/leitura.js (faturas e cupões)");
    ver(id, linha("app/vistas/confirmar-codigo.js", "const numeroDe").includes(id) && linha("motor/na-hora.js", "o?.id?.match").includes(id), "números dos artigos (app/vistas/juntar-codigo.js e motor/na-hora.js)");
    ver(id, linha("motor/marca-propria.js", "const COMECOS").includes(`"${id}"`), "motor/marca-propria.js (começo dos códigos de barras)");
    ver(id, eMarcaPropria({ loja: id, marca: nome }), "motor/escolhas.js (marca própria)");
    ver(id, id === "continente" || MARCAS_PROPRIAS[id]?.length, "motor/escolhas.js (MARCAS_PROPRIAS)");
    if (!LOJAS[id]) continue; // sem leitura automática permitida
    const host = new URL(LOJAS[id].base).host;
    const dominio = host.replace("www.", "");
    ver(id, linha("index.html", "Content-Security-Policy").includes(dominio) && linha("app/precos.js", "imagemSegura =").includes(dominio.replaceAll(".", "\\.")), "fotografias (img-src do index.html e imagemSegura em app/precos.js)");
    ver(id, ler("mcp-server/recolher.js").includes(host) && ler("mcp-server/sites.js").includes(host), "mcp-server (recolher.js e sites.js)");
    ver(id, NA_HORA[id]?.pagina && linha("app/na-hora.js", "const LOJAS").includes(`"${id}"`), "preço na hora (intermediario/worker.js e app/na-hora.js)");
    ver(id, linha("app/precos.js", "function carregarNomes").includes(`"${id}"`), "app/precos.js (carregarNomes)");
    ver(id, ler(".github/workflows/precos.yml").includes(`estado-${id}.json`), ".github/workflows/precos.yml");
    assert.doesNotThrow(() => eComum(id, `${LOJAS[id].base}/x/1.html`), `${id}: falta em COMUNS (mcp-server/codigos.js)`);
  }
  assert.deepEqual(faltas, []);
});
test("um supermercado novo chega às contas que já existem, uma só vez e sem mexer nas outras", () => {
  const inicial = structuredClone(db);
  const e = normalizar({ db: structuredClone(db) });
  const antes = structuredClone(e.db.perfis);
  inicial.lojas.push({ id: "nova", nome: "Nova" });
  inicial.perfis.push({ ...structuredClone(inicial.perfis[0]), id: "base-nova", loja: "nova" });
  inicial.definicoes.lojas.nova = { taxa_entrega: 0, teto_compras: null, teto_rigido: false };
  inicial.novidades.push({ versao: 999, lojas: ["nova"] });
  assert.equal(novidades(e, inicial), true);
  assert.equal(novidades(e, inicial), false);
  assert.deepEqual(e.db.lojas.map((l) => l.id), [...DE_INICIO, "nova"]);
  assert.equal(e.db.definicoes.perfis_ativos.nova, "base-nova");
  assert.equal(e.db.definicoes.lojas.nova.teto_compras, null);
  assert.deepEqual(e.db.perfis.slice(0, antes.length), antes);
});
