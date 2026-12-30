import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { juntarFotos, lerOutros, lerTalao, limparFoto } from "../app/leitura.js";
import { acertarLista, adivinharTalao, conferir, esperados } from "../app/fatura.js";

const semente = JSON.parse(readFileSync(new URL("../data/db.json", import.meta.url)));
const PD = "pingo-doce";
const hoje = "2026-12-30";
const of = (produto_id, variante, preco, x = {}) => ({ id: `o-${produto_id}`, loja: PD, produto_id, variante, marca: "PD", nome: "", data: hoje, preco_normal: preco, preco_imediato: null, retorno_cartao: 0, embalagem: { peso_kg: 1, volume_l: 1 }, a_peso: false, promocao_quantidade: null, ...x });
const TEXTO = `Pingo Doce
Artigos
MERCEARIA + PET FOOD
 C ARROZ AGULHA PD 1KG              2 X 1,15    2,30
FRUTAS E VEGETAIS
 C BANANA IMPORTADA                 1,236 X 1,19    1,47
LEITE
 C L UHT MAGRO PD 1L               4 X 0,90    3,60
 E VELA PERFUMADA XX                            3,00
         Poupança Imediata                     (0,50)
SERVICOS
 E ENTREGA DIA SEGUINTE                         4,99
         Ofertas Ecommerce PT                  (2,50)
DEPÓSITO VOLTA
 I ºVALOR DEPÓSITO             10 X 0,10    1,00
Resumo
TOTAL A PAGAR           13,36`;
const db = () => { const d = structuredClone(semente); d.ofertas = [of("arroz-agulha", null, 1.15), of("bananas", null, 1.19, { a_peso: true, embalagem: { peso_kg: 1 } }), of("leite", "Magro", 0.85), of("sal", semente.produtos.find((p) => p.id === "sal").variante_padrao ?? null, 0.5)]; return d; };
const item = (produto_id, variante, quantidade, unidade) => ({ produto_id, variante, quantidade, unidade });
const nova = () => {
  const l = { artigos: [item("arroz-agulha", null, 2, "kg"), item("bananas", null, 1.5, "kg"), item("leite", "Magro", 6, "L"), item("sal", null, 1, "kg")], riscados: {} };
  l.artigos[3].variante = semente.produtos.find((p) => p.id === "sal").variante_padrao ?? null;
  for (const i of l.artigos) l.riscados[`${PD}|0|${i.produto_id}::${i.variante ?? "_"}`] = true;
  return l;
};
const fatura = () => ({ id: "f", loja: PD, data: hoje, talao: null, artigos: lerTalao(TEXTO) });

test("valor de cada linha e o que não é artigo", () => {
  assert.deepEqual(lerTalao(TEXTO).map((a) => a.valor), [2.3, 1.47, 3.6, 2.5]);
  assert.deepEqual(lerOutros(TEXTO).map((o) => o.valor), [4.99, -2.5, 1]);
});
test("fatura diferente da lista: quantidade, preço, peso, a mais e em falta; e acertar", () => {
  const l = nova();
  const f = fatura();
  const r = conferir(f, esperados(db(), l, PD, hoje));
  const de = (id) => r.encontrados.find((g) => g.e.item.produto_id === id).difs.map((d) => d.tipo);
  assert.deepEqual([de("arroz-agulha"), de("bananas"), de("leite")], [[], ["por_pesar"], ["quantidade", "preco"]]);
  assert.deepEqual(r.novos.map((n) => n.a.nome), ["VELA PERFUMADA XX"]);
  assert.deepEqual(r.faltam.map((e) => e.item.produto_id), ["sal"]);
  assert.equal(r.divergencias, 4);
  const escolhas = new Set([...r.encontrados.map((g) => `g|${g.e.chave}`), "n|3", ...r.faltam.map((e) => `f|${e.chave}`)]);
  acertarLista(l, f, r, escolhas, semente.categorias);
  const depois = conferir(f, esperados(db(), l, PD, hoje));
  assert.equal(depois.divergencias, 0, JSON.stringify(depois.encontrados.flatMap((g) => g.difs)));
  assert.equal(depois.previsto, 9.87);
  assert.equal(l.artigos.find((i) => i.produto_id === "leite").quantidade, 6, "a quantidade habitual não muda");
});
test("só muda o que foi confirmado", () => {
  const l = nova();
  const antes = structuredClone(l);
  const f = fatura();
  acertarLista(l, f, conferir(f, esperados(db(), l, PD, hoje)), new Set(), semente.categorias);
  assert.deepEqual(l, antes);
});
test("dois cartões: reconhece o talão da fatura, e o do outro não conta como falta", () => {
  const l = nova();
  l.riscados = Object.fromEntries(Object.keys(l.riscados).map((k) => [/leite|arroz|bananas/.test(k) ? k.replace("|0|", "|1|") : k, true]));
  const d = db();
  d.perfis.find((p) => p.id === "base-pingo-doce").num_cartoes = 2;
  const e = esperados(d, l, PD, hoje);
  const f = fatura();
  assert.equal(adivinharTalao(f, e), 1);
  assert.equal(conferir({ ...f, talao: 1 }, e).faltam.length, 0);
});
test("correspondência escolhida pela pessoa manda, e aprende-se", () => {
  const l = nova();
  const f = fatura();
  const sal = esperados(db(), l, PD, hoje).find((e) => e.item.produto_id === "sal");
  const r = conferir(f, esperados(db(), l, PD, hoje), new Map([["VELA PERFUMADA XX", sal.chave]]));
  assert.equal(r.novos.length, 0);
  f.artigos[3].ligacao = null;
  assert.equal(conferir(f, esperados(db(), l, PD, hoje), new Map([["VELA PERFUMADA XX", sal.chave]])).novos.length, 1);
});
test("fotografias: limpa as margens e junta a fatura em bocados", () => {
  const sujo = `=    Artigos      j\nÀ C PEPINO KG   0,755 X 1,89  1,43   E:\n— $ Cc UVA BRANCA HONEY  2, 79  À\n4   Poupança Imediata   (0,20)   :\nd   Resumo   j`;
  assert.deepEqual(lerTalao(limparFoto(sujo)).map((a) => [a.nome, a.quantidade, a.valor]), [["PEPINO KG", 0.755, 1.43], ["UVA BRANCA HONEY", 1, 2.59]]);
  assert.equal(juntarFotos(["a1\nb2\nc3", "b2\nc3\nd4"]), "a1\nb2\nc3\nd4");
  assert.equal(juntarFotos(["a1", "b2"]), "a1\nb2");
});
