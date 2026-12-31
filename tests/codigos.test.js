import test from "node:test";
import assert from "node:assert/strict";
import { LOJAS, compactar, eConsumivel, porLer, progresso } from "../mcp-server/codigos.js";

const B = "https://www.auchan.pt/pt";
const ha = (d) => new Date(Date.now() - d * 864e5).toISOString().slice(0, 10);
test("leitura de todos os artigos: catálogo e supermercado primeiro, sem repetir", () => {
  const us = [`${B}/tecnologia/x/tv/1.html`, `${B}/bebidas-e-garrafeira/sumos-e-nectares/nectares/nectar-pera-0.30l/2.html`, `${B}/campanhas/y/nectar-pera-0.30l/2.html`,
    `${B}/alimentacao/mercearia/x/coisa/3.html`, `${B}/alimentacao/mercearia/x/coisa-antiga/4.html`, `${B}/alimentacao/mercearia/x/coisa-recente/5.html`, `${B}/alimentacao/produtos-lacteos/leites/leite-uht/leite-agros-uht-meio-gordo-1l/6.html`];
  const { fila, todos } = porLer(us, { 4: { nome: "a", lido: ha(20) }, 5: { nome: "b", lido: new Date().toISOString().slice(0, 16) }, 6: { nome: "c", lido: ha(2) } }, LOJAS.auchan);
  assert.equal(todos.size, 6);
  assert.deepEqual(fila.map((x) => x.n), ["2", "3", "1", "6", "4"]);
  assert.deepEqual(porLer(us, { 6: { nome: "c", lido: ha(2) } }, LOJAS.auchan, new Set(["6"])).fila.map((x) => x.n).includes("6"), false, "o preço já vem do corredor");
  assert.deepEqual(porLer([us[4]], { 4: { nome: "a", lido: ha(2) } }, LOJAS.auchan).fila.length, 1, "todos os dias");
  assert.match(fila[0].u, /sumos-e-nectares/);
  assert.deepEqual(progresso(todos, { 2: {} }, LOJAS.auchan)["bebidas-e-garrafeira"], { vistos: 1, total: 1 });
});
test("lista compacta para a procura por nome", () => {
  const a = (id, x) => ({ id, nome: `N${id}`, marca: "", preco_normal: 2, preco_imediato: null, embalagem: { volume_l: 0.3 }, a_peso: false, url: `${B}/a/${id}.html`, imagem: `https://i/${id}.jpg`, codigo: "5601260047108", ...x });
  const c = compactar([a("1"), a("2", { preco_imediato: 1, imagem: null, codigo: "", lido: "2026-12-30T10:00" })], "g");
  assert.equal(c.url, `${B}/a/`);
  assert.deepEqual(c.artigos, [["1", "N1", "", 2, 0, { volume_l: 0.3 }, 0, "1.html", "https://i/1.jpg".slice(c.img.length), "5601260047108", 0], ["2", "N2", "", 1, 2, { volume_l: 0.3 }, 0, "2.html", 0, 0, "2026-12-30"]]);
});
test("só se leem os consumíveis", () => {
  const l = (p, loja = "auchan") => eConsumivel(p, LOJAS[loja]);
  const A = (p) => l(`${B}/${p}/x/1.html`);
  for (const p of ["alimentacao/mercearia/arroz", "animais/caes/comida-para-caes", "o-mundo-do-bebe/fraldas-e-toalhitas-de-bebe/muda-fraldas", "casa-e-jardim/mesa/toalhas-de-mesa-e-guardanapos", "beleza-e-higiene/higiene-oral/escovas"]) assert.ok(A(p), p);
  for (const p of ["tecnologia/tv/lcd", "brinquedos/jogos/puzzles", "casa-e-jardim/cozinha/panelas-e-tachos", "animais/caes/acessorios-para-caes", "beleza-e-higiene/maquilhagem-e-perfumes/verniz-unhas", "o-mundo-do-bebe/quarto-do-bebe/bercos"]) assert.ok(!A(p), p);
  assert.ok(!l("https://www.pingodoce.pt/home/produtos/livraria-e-papelaria/livraria/livro-1.html", "pingo-doce"));
});
test("progresso da leitura, em grupos simples", async () => {
  const { resumirLeitura } = await import("../app/leitura-artigos.js");
  const r = resumirLeitura({ "vinhos": { vistos: 10, total: 10 }, "aguas-sumos-e-refrigerantes": { vistos: 5, total: 5 }, "limpeza": { vistos: 0, total: 1800 }, "campanhas": { vistos: 0, total: 1 } });
  assert.deepEqual(r.grupos.map((g) => [g.nome, g.vistos, g.total]), [["Bebidas", 15, 15], ["Limpeza", 0, 1800], ["Outros", 0, 1]]);
  assert.deepEqual([r.faltam, r.horas], [1801, 2]);
  const { leituraParada } = await import("../app/leitura-artigos.js");
  const agora = Date.parse("2027-01-10T00:00:00Z");
  assert.deepEqual([leituraParada([{ quando: "2027-01-09T20:00:00Z" }], agora), leituraParada([{ quando: "2027-01-05T20:00:00Z" }], agora)], [false, true]);
});
test("um preço com mais de um dia avisa", async () => {
  const { precoVelho } = await import("../app/util.js");
  assert.deepEqual(["2026-12-30", "2026-12-29", "2026-12-28"].map((data) => precoVelho({ data }, "2026-12-30")), [false, false, true]);
});
test("produtos comuns: marca da loja e frescos também três vezes por dia", async () => {
  const { eComum } = await import("../mcp-server/codigos.js");
  const A = (p) => eComum("auchan", `${B}/${p}/1.html`);
  assert.deepEqual([A("alimentacao/mercearia/x/molho-auchan-barbecue-300g"), A("produtos-frescos/fruta/x/manga"), A("bebidas-e-garrafeira/garrafeira/vinho-tinto/vinho-x"), A("alimentacao/mercearia/x/molho-marca-300g")], [true, true, false, false]);
  const P = (p) => eComum("pingo-doce", `https://www.pingodoce.pt/home/produtos/${p}-1.html`);
  assert.deepEqual([P("talho/aves/coxas"), P("mercearia/x/molho-pingo-doce"), P("vinhos/vinho-tinto/x")], [true, true, false]);
});
test("nada de supermercado fica para trás: panos, esponjas, alumínio e marcas próprias entram; o resto não", async () => {
  const { criarArtigo } = await import("../motor/ofertas-lidas.js");
  const { eMarcaPropria } = await import("../motor/escolhas.js");
  const A = (p) => eConsumivel(`${B}/${p}/1.html`, LOJAS.auchan);
  const P = (p) => eConsumivel(`https://www.pingodoce.pt/home/produtos/${p}-123.html`, LOJAS["pingo-doce"]);
  for (const p of ["limpeza-e-cuidados-do-lar/limpeza-casa/acessorios-de-limpeza/pano-auchan-vidros", "beleza-e-higiene/gel-de-banho-e-sabonete/acessorios-banho/esponja-cosmia", "animais/gatos/acessorios-para-gatos/areia-aglomerante"]) assert.ok(A(p), p);
  for (const p of ["animais/gatos/acessorios-para-gatos/trela-x", "beleza-e-higiene/produtos-para-cabelo/acessorios-cabelo/gancho", "casa-e-jardim/cozinha/jarros-e-filtro-de-agua/jarro-vidro"]) assert.ok(!A(p), p);
  for (const p of ["casa-e-eletrodomesticos/cozinha/conservacao-de-alimentos/pelicula-aderente", "as-nossas-marcas/be-beauty/gel-de-banho-be-beauty"]) assert.ok(P(p), p);
  assert.ok(!P("casa-e-eletrodomesticos/auto-jardim-e-bricolagem/super-cola-3"));
  assert.ok(eMarcaPropria({ loja: "pingo-doce", marca: "Pura Vida", nome: "Quinoa" }) && eMarcaPropria({ loja: "auchan", marca: "COSMIA MEN", nome: "GEL" }));
  const e = (nome, medida, preco = 1) => criarArtigo({ id: "1", loja: "pingo-doce", nome, medida, preco })?.embalagem;
  assert.deepEqual([e("PELÍCULA ADERENTE 20M"), e("Chá Solúvel", "20 Grm"), e("Requeijão", "0.25 Grm"), e("Água com Gás Pack 6"), e("Tabuleiro"), e("Iogurte", null, 0.01)],
    [{ metros: 20 }, { peso_kg: 0.02 }, { peso_kg: 0.25 }, { unidades: 6 }, { unidades: 1 }, undefined]);
});
test("indisponíveis: de 2 em 2 dias, e as marcas próprias todos os dias", () => {
  const h = (n) => new Date(Date.now() - n * 36e5).toISOString().slice(0, 16);
  const m = `${B}/alimentacao/mercearia/x`;
  const fila = (horas) => porLer([`${m}/molho-marca/1.html`, `${m}/molho-auchan/2.html`], { 1: { lido: h(horas) }, 2: { lido: h(horas) } }, LOJAS.auchan).fila.map((x) => x.n);
  assert.deepEqual([fila(10), fila(24), fila(47)], [[], ["2"], ["1", "2"]]);
});
test("medidas: preços arredondados, GRÁTIS, sacos do lixo, calibres e polpa de tomate", async () => {
  const { lerConteudo, ofertasDe, completarEscorrido } = await import("../motor/ofertas-lidas.js");
  const e = (nome, preco, valor, por, medida) => lerConteudo({ nome, medida, preco, por_medida: valor && { valor, por } });
  assert.equal(e("AMACIADOR COMFORT ESSÊNCIA PURE 105D", 4.49, 0.04, "dose").embalagem.doses, 105);
  assert.equal(e("Toalhitas Bebé", 0.99, 0.01, "un", "72 Un").embalagem.unidades, 72);
  assert.equal(e("PAPEL HIGIÉNICO SUAVE E RESISTENTE 2F 32R", 6.29, 0.2, "un").embalagem.rolos, 32);
  assert.equal(e("DETERGENTE X 40 DOSES", 9.6, 0.48, "dose").embalagem.doses, 20, "muito diferente: vale o preço por dose do site");
  assert.deepEqual(e("PENSO AUSONIA 34UN: 22 + 12 GRÁTIS", 6.65).embalagem, { unidades: 34 });
  assert.deepEqual(e("SACO DE LIXO AUCHAN 30L 15UN", 1.25).embalagem, { unidades: 15 });
  assert.ok(e("PESCADA CONGELADA CHILE:POSTA COZER Nº4 KG", 12.99, 4.29, "un").a_peso);
  assert.ok(e("PESCADA CHILE 800G A 1200G", 11.99, 11.99, "un").a_peso);
  const p = { id: "tomate-conserva", metrica: "kg", categoria: "mercearia", usa_peso_escorrido: true, variantes: ["Polpa"] };
  const o = ofertasDe({ loja: "pingo-doce", id: "1", nome: "Polpa de Tomate", medida: "1 L", preco: 1.5 }, [{ produto_id: p.id, variante: "Polpa" }], new Map([[p.id, p]]), "2026-12-31");
  assert.equal(completarEscorrido(o, [p])[0].embalagem.peso_escorrido_kg, 1);
});
