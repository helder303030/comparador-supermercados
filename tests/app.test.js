import { nomeCurto } from "../app/leitura.js";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { lerTalao, lerCabecalho, nomePorExtenso, lerEmbalagem, lerCupao, alvoDoCupao, sugerirProduto } from "../app/leitura.js";
import { lerNumero, html, novoId, urlSegura } from "../app/util.js";
import { juntarFavoritos, lerLigacao, novaComFavoritos, porFavorito } from "../app/listas.js";
import { novidades, juntarEm, normalizar, mudarVariantes, gravarOferta } from "../app/estado.js";

const raiz = new URL("../", import.meta.url);
const semente = () => JSON.parse(readFileSync(new URL("data/db.json", raiz)));

test("lerNumero aceita formatos portugueses e recusa texto", () => {
  assert.deepEqual(["1,99", "1.99", "1.234,56 €", ""].map(lerNumero), [1.99, 1.99, 1234.56, null]);
  assert.ok(Number.isNaN(lerNumero("abc")));
});
test("html escapa valores; links só http(s)", () => {
  assert.equal(String(html`<b>${"<img onerror=x>"}</b>`), "<b>&lt;img onerror=x&gt;</b>");
  assert.equal(urlSegura("javascript:alert(1)"), null);
  assert.equal(novoId("Pão de Ló", ["pao-de-lo"]), "pao-de-lo-2");
});
test("lerTalao: preço simples, quantidades, peso e linhas a ignorar", () => {
  const a = lerTalao(`NIF 123456789\n(A) ARROZ AGULHA 1KG 1,29\nLEITE MG 1L\n6 X 0,86 5,16\nBANANA\n0,532 X 1,19 0,63\nATUM AZEITE 120G 2 X 1,10 2,20\nTOTAL 9,28\nMULTIBANCO 9,28`);
  assert.deepEqual(a.map((x) => [x.nome, x.quantidade, x.preco, x.a_peso]), [
    ["ARROZ AGULHA 1KG", 1, 1.29, false], ["LEITE MG 1L", 6, 0.86, false], ["BANANA", 0.532, 1.19, true], ["ATUM AZEITE 120G", 2, 1.1, false]]);
  assert.deepEqual([a[0].embalagem, a[1].embalagem, a[3].embalagem], [{ peso_kg: 1 }, { volume_l: 1 }, { peso_kg: 0.12 }]);
});
test("lerEmbalagem: multipacks, ml e doses", () => {
  assert.deepEqual(lerEmbalagem("AGUA 6X1,5L"), { volume_l: 9 });
  assert.deepEqual(lerEmbalagem("AMACIADOR 750ML 30 doses"), { volume_l: 0.75, doses: 30 });
});
test("sugerirProduto reconhece nomes abreviados e a variante", () => {
  const { produtos } = semente();
  assert.equal(sugerirProduto("ARROZ AGULHA CNT", produtos).produto_id, "arroz-agulha");
  assert.deepEqual([sugerirProduto("ATUM CONS AZEITE", produtos)].map((s) => [s.produto_id, s.variante]), [["atum", "Azeite"]]);
  assert.equal(sugerirProduto("FUNKO POP MARVEL", produtos), null);
});
test("lerCupao separa valor, mínimo, tipo, categoria e validade", () => {
  const { categorias } = semente();
  assert.deepEqual(lerCupao("5€ em cartão em compras ≥ 30€, até 15/01", categorias, "2026-12-29"),
    { minimo_compra: 30, valor: 5, tipo: "valor_fixo_cartao", validade: "2027-01-15", ambito: "loja_inteira" });
  const c = lerCupao("20% desconto imediato em Peixaria", categorias, "2026-12-29");
  assert.deepEqual([c.valor, c.tipo, c.alvo], [20, "percentagem_imediato", "talho-peixaria"]);
});
test("normalizar recusa ficheiros estranhos e limpa itens órfãos", () => {
  assert.throws(() => normalizar({ a: 1 }));
  const e = normalizar({ db: semente(), lista: [{ produto_id: "nao-existe" }, { produto_id: "sal", variante: "Fino", quantidade: 1, unidade: "kg" }] });
  assert.equal(e.lista.length, 1);
});
test("mudarVariantes não deixa preços órfãos; o histórico não duplica no mesmo dia", () => {
  const e = normalizar({ db: semente() });
  const o = { id: "x", loja: "auchan", produto_id: "oleo", variante: null, data: "2027-01-01", preco_normal: 2 };
  gravarOferta(e, o);
  gravarOferta(e, { ...o, preco_normal: 1.8 });
  assert.equal(e.db.historico.length, 1);
  const p = e.db.produtos.find((x) => x.id === "oleo");
  mudarVariantes(e, p, ["Girassol", "Milho"]);
  assert.equal(e.db.ofertas[0].variante, "Girassol");
  mudarVariantes(e, p, ["Milho"]);
  assert.equal(e.db.ofertas.length, 0);
});
test("todos os ficheiros guardados para uso offline existem", () => {
  const lista = readFileSync(new URL("sw.js", raiz), "utf8").match(/BASE = \[([^\]]+)\]/)[1].match(/"[^"]+"/g).map((x) => JSON.parse(x));
  for (const f of lista) assert.ok(existsSync(new URL(f, raiz)), f);
});
test("adivinharProduto: os produtos do catálogo ficam no corredor e unidade certos", async () => {
  const { adivinharProduto } = await import("../app/leitura.js");
  const db = semente();
  const errados = db.produtos.filter((p) => { const s = adivinharProduto(p.nome, db.categorias); return s.metrica !== p.metrica || s.categoria !== p.categoria; })
    .filter((p) => !["polpa-de-tomate-com-cebola-e-alho", "cappuccino-em-saquetas"].includes(p.id)) // medida que o nome não deixa adivinhar
    // Nomes que juntam várias coisas ("Laca, gel, espuma e cera de cabelo"): ninguém os escreve assim.
    .filter((p) => !`limao-para-temperar aromas-e-decoracao capsulas-de-outras-bebidas superalimentos maionese-com-sabores po-de-alho-picado sobremesas-frescas caju-torrado toucinho-e-barriga-fumada peixe-fumado panados-de-carne pizza-margherita pizza-outras fruta-gelada-com-chocolate brownies-e-cookies-congelados salgados-de-festa pao-outros cones-para-gelado discos-para-sanita recarga-de-ambientador desinfetante-de-roupa produtos-de-drogaria laca-e-fixadores`.split(" ").includes(p.id));
  assert.deepEqual(errados.map((p) => p.nome), []);
});

// Talão inventado, com o formato verdadeiro das faturas do Pingo Doce.
const TALAO = `LOJA DE TESTE
Pingo Doce - Distribuição Alimentar, S.A.
                 Artigos
MERCEARIA + PET FOOD
 E B. MARIA TESTE 4X100G        2 X 1,50    3,00
 C MAS MIL TESTE                            2,00
         Poupança Imediata                 (0,50)
TALHO
 C FRANGO PEITO XX      1,000 X 6,00        6,00
         Poupança Imediata                 (1,00)
 C PORCO XX             0,500 X 8,00        4,00
 C PORCO XX             0,250 X 8,00        2,00
LEITE
 C L UHT M/G PD 1L             12 X 0,80    9,60
QUEIJOS
 C QJ FLAM RAL PD 200G         2 X 1,40     2,80
         Poupança Imediata                 (0,60)
BEBIDAS
 D ºÁGUA TESTE33               10 X 0,20    2,00
 E DET LÍQUIDO TESTE 80                    20,00
SERVICOS
 E ENTREGA DIA SEGUINTE                     4,99
DEPÓSITO VOLTA
 I ºVALOR DEPÓSITO             10 X 0,10    1,00
                 Resumo
TOTAL                                      57,39
TOTAL A PAGAR           55,29
 Cartão Presente                           50,00
Taxa        Valor s/IVA       Valor IVA Valor c/IVA
 C 6%              10,00            0,60       10,60
Data de emissão:05/01/2027`;
test("lerTalao: formato verdadeiro do Pingo Doce, com poupança imediata", () => {
  const a = lerTalao(TALAO);
  assert.deepEqual(a.map((x) => [x.nome, x.quantidade, x.preco, x.desconto ?? 0]), [
    ["B. MARIA TESTE 4X100G", 2, 1.5, 0], ["MAS MIL TESTE", 1, 2, 0.5], ["FRANGO PEITO XX", 1, 6, 1], ["PORCO XX", 0.75, 8, 0],
    ["L UHT M/G PD 1L", 12, 0.8, 0], ["QJ FLAM RAL PD 200G", 2, 1.4, 0.3], ["ÁGUA TESTE33", 10, 0.2, 0], ["DET LÍQUIDO TESTE 80", 1, 20, 0]]);
  assert.deepEqual(a.at(-1).embalagem, { doses: 80 });
  assert.deepEqual(lerCabecalho(TALAO), { loja: "pingo-doce", data: "2027-01-05", total: 55.29 });
  assert.equal(nomePorExtenso("QJ FLAM RAL PD 200G"), "Queijo flam ral");
  const s = (n) => { const r = sugerirProduto(n, semente().produtos); return [r?.produto_id, r?.variante]; };
  assert.deepEqual(s("L UHT M/G PD 1L"), ["leite", "Meio-Gordo"]);
  assert.deepEqual(s("L UHT MAGRO PD 1L"), ["leite", "Magro"]);
  assert.deepEqual(lerEmbalagem("BATATA XX 2K"), { peso_kg: 2 });
  assert.deepEqual(lerEmbalagem("NECT XX 6X200M"), { volume_l: 1.2 });
  assert.deepEqual(lerEmbalagem("FRALDA XX T2 40"), { unidades: 40 });
});
test("sugerirProduto não troca produtos parecidos", () => {
  const { produtos } = semente();
  const id = (n) => sugerirProduto(n, produtos)?.produto_id ?? null;
  for (const n of ["LOMBOS DE SALMÃO XX", "SALS XX LATA 10U"]) assert.notEqual(id(n), "sal");
  assert.notEqual(id("FIAMB XX PERU 400G"), "bifes-peru");
  assert.equal(id("ÁGUA SEM GÁS PD 6L"), "agua-lisa");
});
test("juntar acrescenta produtos e preços sem apagar nem repetir", () => {
  const estado = normalizar({ db: semente() });
  const antes = estado.db.produtos.length;
  const f = { produtos: [{ id: "teste-novo", nome: "Teste novo", categoria: "mercearia", metrica: "kg" }, { id: "sal", nome: "Outro nome", metrica: "kg", variantes: [] }],
    ofertas: [{ id: "t1", loja: "auchan", produto_id: "teste-novo", variante: null, data: "2027-01-01", preco_normal: 2, embalagem: { peso_kg: 1 } }] };
  juntarEm(estado, f); juntarEm(estado, f);
  assert.equal(estado.db.produtos.length, antes + 1);
  assert.equal(estado.db.ofertas.filter((o) => o.id === "t1").length, 1);
  assert.equal(estado.db.produtos.find((p) => p.id === "sal").nome, semente().produtos.find((p) => p.id === "sal").nome);
  assert.throws(() => juntarEm(estado, { produtos: [{ id: 1 }] }));
});
test("um talão antigo não substitui o preço mais recente, mas fica no histórico", () => {
  const e = normalizar({ db: semente() });
  const o = { id: "y", loja: "auchan", produto_id: "oleo", variante: null, data: "2027-01-10", preco_normal: 2 };
  gravarOferta(e, o, { deTalao: true });
  gravarOferta(e, { ...o, data: "2027-01-01", preco_normal: 3 }, { deTalao: true });
  assert.equal(e.db.ofertas.find((x) => x.id === "y").preco_normal, 2);
  assert.equal(e.db.historico.length, 2);
});
test("juntar cria a lista de compras uma só vez e sem preços", () => {
  const e = normalizar({ db: semente() });
  const f = { produtos: [{ id: "sal", nome: "Sal", metrica: "kg", referencias: ["SAL XX 1KG"] }], listas: [{ id: "habituais", nome: "Habituais", artigos: [{ produto_id: "sal", variante: "Fino", quantidade: 1, unidade: "kg" }, { produto_id: "nao-ha", quantidade: 1 }] }] };
  juntarEm(e, f); juntarEm(e, f);
  assert.deepEqual(e.db.listas.map((l) => [l.nome, l.artigos.length]), [["Habituais", 1]]);
  assert.deepEqual(e.db.produtos.find((p) => p.id === "sal").referencias, ["SAL XX 1KG"]);
  assert.equal(e.db.ofertas.length, 0);
});
test("lerTalao: formato verdadeiro do Continente", () => {
  const a = lerTalao(`Continente Hipermercados
Nro:FS X/1 05/01/2027 11:02
IVA DESCRICAO                      VALOR
Mercearia Salgada:
(C) TORTILHA TRIGO WRAP CNT 370G
       8 X 1,50                    12,00
(C) TEMPERO XX CNT FRS
       3 X 1,00                     3,00
(C) MAIONESE XX 412G                4,00
Soft Drinks:
(C) AGUA C/GAS XX CNT 6*25CL        2,00
SUBTOTAL                           21,00
Desconto Cartao Utilizado           1,00
TOTAL A PAGAR                      20,00
Cartao Credito                     20,00`);
  assert.deepEqual(a.map((x) => [x.nome, x.quantidade, x.preco]), [["TORTILHA TRIGO WRAP CNT 370G", 8, 1.5], ["TEMPERO XX CNT FRS", 3, 1], ["MAIONESE XX 412G", 1, 4], ["AGUA C/GAS XX CNT 6*25CL", 1, 2]]);
  assert.deepEqual(a[3].embalagem, { volume_l: 1.5 });
});
test("novidades do catálogo: entram uma vez e não repõem o que foi apagado", () => {
  const inicial = semente();
  const novos = new Set(inicial.novidades[0].produtos);
  const e = normalizar({ db: { ...semente(), produtos: semente().produtos.filter((p) => !novos.has(p.id)) } });
  delete e.db.definicoes.catalogo_versao;
  e.db.produtos.find((p) => p.id === "macas").variantes = ["Gala"];
  assert.equal(novidades(e, inicial), true);
  assert.equal(e.db.produtos.length, inicial.produtos.length);
  assert.ok(e.db.produtos.find((p) => p.id === "macas").variantes.includes("Pink Lady"));
  e.db.produtos = e.db.produtos.filter((p) => p.id !== "ketchup");
  assert.equal(novidades(e, inicial), false);
  assert.ok(!e.db.produtos.some((p) => p.id === "ketchup"));
});
test("lerLigacao aceita só produtos do catálogo", () => {
  const e = normalizar({ db: semente() });
  assert.deepEqual(lerLigacao(e, "leite~meio-gordo=12,sal=1,nao-ha=2,<b>=1,leite=0"), [
    { produto_id: "leite", variante: "Meio-Gordo", quantidade: 12, unidade: "L" }, { produto_id: "sal", variante: "Fino", quantidade: 1, unidade: "kg" }]);
});
test("novidades corrige um nome, mas respeita o que a pessoa escolheu", () => {
  const inicial = semente();
  const id = "entrecosto-cozinhado-lento";
  const com = (nome) => {
    const e = normalizar({ db: semente() });
    e.db.definicoes.catalogo_versao = 2;
    e.db.produtos.find((p) => p.id === id).nome = nome;
    novidades(e, inicial);
    return e.db.produtos.find((p) => p.id === id).nome;
  };
  assert.equal(com("Entrecosto cozinhado lento"), "Entrecosto barbecue para o forno");
  assert.equal(com("O meu entrecosto"), "O meu entrecosto");
  assert.equal(sugerirProduto("PORCO ENTREC SLOW PD", inicial.produtos).produto_id, id);
});
test("favoritos: nova lista com as quantidades guardadas, sem o que está à espera; juntar não repete", () => {
  const e = normalizar({ db: semente() });
  const p = (id) => e.db.produtos.find((x) => x.id === id);
  e.lista = [{ produto_id: "sal", variante: "Fino", quantidade: 3, unidade: "kg" }];
  porFavorito(e, p("sal"));
  porFavorito(e, p("cafe"), { variante: "Moído", quantidade: 0.25, unidade: "kg" });
  porFavorito(e, p("arroz-agulha"), { variante: null, quantidade: 1, unidade: "kg" });
  p("cafe").espera = { variante: "Moído", quantidade: 1, unidade: "kg", desde: "2026-12-30", ate: null };
  novaComFavoritos(e);
  assert.deepEqual(e.lista.map((i) => [i.produto_id, i.quantidade]).sort(), [["arroz-agulha", 1], ["sal", 3]]);
  assert.equal(e.db.listas.length, 2, "a lista anterior ficou guardada");
  juntarFavoritos(e);
  assert.equal(e.lista.length, 2);
});

test("novidades: corredor dos congelados entra e só muda o que a pessoa não mexeu", () => {
  const inicial = semente();
  const e = { db: structuredClone(inicial), lista: [] };
  e.db.definicoes.catalogo_versao = 3;
  e.db.categorias = e.db.categorias.filter((c) => c.id !== "congelados");
  e.db.produtos = e.db.produtos.filter((p) => p.id !== "ervilhas-congeladas");
  e.db.produtos.find((p) => p.id === "douradinhos").categoria = "talho-peixaria";
  e.db.produtos.find((p) => p.id === "cebola-congelada").categoria = "mercearia";
  assert.equal(novidades(e, inicial), true);
  const cat = (id) => e.db.produtos.find((p) => p.id === id).categoria;
  assert.deepEqual([cat("ervilhas-congeladas"), cat("douradinhos"), cat("cebola-congelada")], ["congelados", "congelados", "mercearia"]);
  assert.equal(e.db.categorias.at(-1).corredor, 9);
});
test("nome curto de um artigo lido pelo código", () => {
  assert.equal(nomeCurto("LEITE AGROS UHT MEIO GORDO 6X1L"), "Leite agros uht meio gordo");
  assert.equal(nomeCurto("GRÃO DE BICO AUCHAN COZIDO 420(260)G"), "Grão de bico auchan cozido");
  assert.equal(nomeCurto("LICOR BEIRÃO  0.70L"), "Licor beirão");
  assert.equal(nomeCurto("Leite Achocolatado Pack 4"), "Leite Achocolatado");
  assert.equal(nomeCurto("Iogurte Grego Natural"), "Iogurte Grego Natural");
});

test("Open Food Facts: nome em português primeiro, só texto, e null sem nome", async () => {
  const { lerOpenFoodFacts, encurtarAte } = await import("../app/leitura.js");
  assert.deepEqual(lerOpenFoodFacts({ product: { product_name: "Water", product_name_pt: " Água  mineral ", brands: "Naturis,Lidl", quantity: "1,5 l" } }), { nome: "Água mineral", marca: "Naturis", marcas: ["Naturis", "Lidl"], tamanho: "1,5 l" });
  assert.equal(lerOpenFoodFacts({ status: 0 }), null);
  assert.equal(lerOpenFoodFacts({ product: { product_name: { x: 1 } } }), null);
  assert.deepEqual(encurtarAte("Água mineral natural", (t) => (t === "Água" ? ["lisa"] : [])), ["lisa"]);
  assert.deepEqual(encurtarAte("Xpto", () => []), []);
});

const PRINT = `17:44 1 46 EL
— é
D [| ” | t
ATÉ
2 FIO *
25% WD
10% Extra na compra Cáps.
Nescafé Dolce Gusto
29/dez. a 04/jan.
Cupão ativo (=)
Consulte abaixo as condições para rebater este cupão.
Condições
10% Extra na 1º compra de Cápsulas Nescafe
Dolce Gusto.
A promoção acumula com outras em vigor.
Salvo rutura de stock ou erro tipográfico.
Alguns artigos podem não estar disponíveis em todas as
lojas Pingo Doce.
Válido em todas as lojas Pingo Doce de Portugal
Continental e Loja Online.
A promoção não é válida nos Restaurantes, Outlet,
postos de abastecimento Pingo Doce, lojas PD&Go, lojas
Pingo Doce Express, serviço de encomendas Comida
Fresca e plataforma Glovo.`;
const LOJA = [["Cápsulas de Café Dolce Gusto Buondi", "Nescafé Dolce Gusto"], ["Cápsulas de Chá Dolce Gusto", "Nescafé Dolce Gusto"], ["Café Solúvel", "Nescafé"], ["Queijo", "Vigor"],
  ["Detergente", "Gama"], ["Iogurte Grego Natural", "Danone"], ["Leite Magro", "Danone"], ["Queijo Flamengo Fatias", "Terra Nostra"], ["Queijo Brie", "Président"]].map(([nome, marca]) => ({ nome, marca }));
test("lerCupao lê o print de um cupão específico, com loja, datas, marca e 1.ª compra", () => {
  const { categorias } = semente();
  assert.deepEqual(lerCupao(PRINT, categorias, "2026-12-31"),
    { loja: "pingo-doce", valor: 10, tipo: "percentagem_cartao", tipo_suposto: true, validade: "2027-01-04", desde: "2026-12-29", acumula: true, uma_vez: true });
  assert.deepEqual(alvoDoCupao(PRINT, LOJA), { marca: "Nescafé Dolce Gusto" });
});
test("lerCupao: outros feitios de cupão", () => {
  const { categorias } = semente();
  const ler = (t) => lerCupao(t, categorias, "2026-12-31");
  assert.equal(ler("20% em queijos, válido de 2 a 8 de janeiro").validade, "2027-01-08");
  assert.equal(ler("5% até 28/12").validade, "2026-12-28");
  assert.deepEqual([ler("25% em cartão. Não acumulável com outras promoções").acumula, ler("25% em cartão").tipo], [false, "percentagem_cartao"]);
  assert.equal(ler("Desconto de 2€ em Iogurtes. Limitado a 3 unidades por cartão").limite, "Limitado a 3 unidades por cartão");
  assert.equal(ler("15% de desconto direto em champôs").tipo, "percentagem_imediato");
  assert.equal(ler("Apresente o cartão. 15% de desconto em champôs").tipo_suposto, true);
  assert.deepEqual(alvoDoCupao("20% em Iogurtes Danone", LOJA), { marca: "Danone", nome: "iogurtes" });
  assert.deepEqual(alvoDoCupao("20% em queijo flamengo", LOJA), { nome: "queijo flamengo" });
  assert.equal(alvoDoCupao("5€ em compras de 30€", LOJA), null);
});
test("nenhum ficheiro da app usa expressões que impedem os iPhones antigos de a abrir", () => {
  const lista = readFileSync(new URL("sw.js", raiz), "utf8").match(/BASE = \[([^\]]+)\]/)[1].match(/"[^"]+"/g).map((x) => JSON.parse(x));
  const maus = lista.filter((f) => /\.m?js$/.test(f) && /\(\?<[!=]/.test(readFileSync(new URL(f, raiz), "utf8")));
  assert.deepEqual(maus, []);
});

test("confirmar um código: o tamanho escrito volta a dar a mesma embalagem", async () => {
  const { partesDaEmbalagem, embalagemDe, lerTamanho } = await import("../app/leitura.js");
  for (const e of [{ unidades: 6, volume_l: 9 }, { volume_l: 0.33 }, { peso_kg: 0.5 }, { doses: 80 }, { rolos: 12 }, { unidades: 12 }]) assert.deepEqual(embalagemDe(partesDaEmbalagem(e)), e);
  assert.deepEqual(partesDaEmbalagem({ unidades: 6, volume_l: 9 }), { n: 6, valor: 1.5, unidade: "L" });
  assert.deepEqual(lerTamanho("6 x 330 ml").embalagem, { unidades: 6, volume_l: 1.98 });
  assert.deepEqual(lerTamanho(""), {});
  assert.deepEqual(embalagemDe({ valor: 400, unidade: "ml" }), { volume_l: 0.4 });
  const { emGrande } = await import("../app/util.js");
  assert.deepEqual([emGrande(400, "ml"), emGrande(250, "g"), emGrande(33, "cl"), emGrande(2, "dose")], [{ valor: 0.4, unidade: "L" }, { valor: 0.25, unidade: "kg" }, { valor: 0.33, unidade: "L" }, { valor: 2, unidade: "dose" }]);
});

test("os dois ficheiros do service worker têm a mesma versão", async () => {
  const { readFileSync } = await import("node:fs");
  const ler = (f, r) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8").match(r)[1];
  assert.equal(ler("sw.js", /comparador-v(\d+)/), ler("sw-avisos.js", /sw\.js\?v=(\d+)/));
});
