import test from "node:test";
import assert from "node:assert/strict";
import { avisosDeEspera, habituais, itemDeEspera, lerPedido, porAtualizar, promocoesDe } from "../motor/index.js";

const p = (id, m = {}) => ({ id, nome: id, metrica: "kg", variantes: [], ...m });
const o = (produto_id, data, m = {}) => ({ id: `auto-continente-${produto_id}${data}`, loja: "continente", produto_id, variante: null, data, preco_normal: 1, preco_imediato: null, retorno_cartao: 0, embalagem: { peso_kg: 1 }, ...m });
const i = (produto_id, m = {}) => ({ produto_id, variante: null, quantidade: 1, unidade: "kg", ...m });

test("por atualizar: sem preço primeiro, depois os mais antigos, também o que só se compra noutra loja", () => {
  const db = { lojas: [], produtos: ["arroz", "massa", "atum", "sal", "pao", "cafe"].map((x) => p(x, x === "sal" ? { so_lojas: ["auchan"] } : {})),
    ofertas: [o("arroz", "2026-12-31"), o("massa", "2026-12-30"), o("atum", "2026-12-20"), o("cafe", "2026-12-31", { loja: "auchan" }), o("pao", "2026-12-01")] };
  const lista = [i("arroz"), i("massa"), i("atum"), i("sal"), i("pao"), i("cafe"), { ...i("extra-1"), extra: {} }];
  const r = porAtualizar({ db, lista, riscados: { "auchan|0|pao::_": 1 } }, "continente", "2026-12-31");
  assert.deepEqual(r.map((x) => [x.produto.id, x.oferta?.data ?? null]), [["sal", null], ["cafe", null], ["atum", "2026-12-20"], ["massa", "2026-12-30"]]);
});

test("à espera de promoção: entra no pedido ao Continente, depois da lista, e a promoção de lá é assinalada só nesse dia", () => {
  const espera = { variante: null, quantidade: 1, unidade: "kg", desde: "2026-12-01", ate: null };
  const db = { lojas: [{ id: "continente", nome: "Continente" }], produtos: [p("cafe", { espera }), p("atum", { espera: { ...espera, comprado: true } }), p("sal", { espera }), p("arroz")], ofertas: [] };
  const estado = { db, lista: [i("arroz"), i("sal")], riscados: {} };
  assert.deepEqual(porAtualizar(estado, "continente", "2026-12-31").map((x) => [x.produto.id, !!x.espera]), [["arroz", false], ["sal", false], ["cafe", true]]);
  const { artigos } = lerPedido("1 | Café Moído | Delta | 1 kg | 12,00 € | 8,00 € | 8,00 €/kg\n2 | Café Moído | Outro | 1 kg | 9,00 € | - | 9,00 €/kg");
  assert.deepEqual(artigos.map((a) => [a.preco, a.antes ?? null, a.preco_normal]), [[8, 12, null], [9, null, null]]);
  db.ofertas = [o("cafe", "2026-12-31", { preco_normal: 8, antes: 12 })];
  const [promo] = promocoesDe(db, itemDeEspera(db.produtos[0]), { hoje: "2026-12-31" }).promocoes;
  assert.equal(promo.loja, "continente");
  assert.match(avisosDeEspera(db, { hoje: "2026-12-31" })[0].texto, /8,00 € \(antes 12,00 €, diz a loja\)/);
  assert.equal(promocoesDe(db, itemDeEspera(db.produtos[0]), { hoje: "2027-01-01" }).promocoes.length, 0);
  assert.equal(porAtualizar(estado, "continente", "2026-12-31").some((x) => x.espera), false, "com preço de hoje, não se volta a pedir");
});

test("lista de atualização: enche-se sozinha com listas, favoritos e preços confirmados, e o que se retira fica de fora", () => {
  const db = { lojas: [], definicoes: { lista_aberta: "b" },
    produtos: [p("arroz"), p("massa"), p("atum", { variantes: ["Azeite", "Água"] }), p("sal", { favorito: [{ variante: null, quantidade: 1, unidade: "kg" }] }), p("cafe"), p("nunca"), p("pao", { fora_atualizacao: [""] })],
    listas: [{ id: "a", artigos: [i("massa"), i("arroz"), i("pao"), i("apagado"), { ...i("extra-1"), extra: {} }] }, { id: "b", artigos: [i("arroz")] }],
    ofertas: [o("cafe", "2026-12-30", { loja: "pingo-doce" }), o("atum", "2026-12-31", { variante: "Azeite" })] };
  const estado = { db, lista: [i("arroz")], riscados: {} };
  assert.deepEqual(habituais(estado).map((x) => [x.produto.id, x.item.variante, x.listas]), [["arroz", null, 2], ["massa", null, 1], ["atum", "Azeite", 0], ["cafe", null, 0], ["sal", null, 0]]);
  assert.deepEqual(habituais(estado, { retirados: true }).map((x) => x.produto.id), ["pao"]);
  assert.deepEqual(porAtualizar(estado, "continente", "2026-12-31", { usuais: true }).map((x) => x.produto.id), ["arroz", "massa", "cafe", "sal", "atum", "nunca"], "primeiro a lista aberta, depois os usados e no fim os outros; o atum em azeite já tem preço de hoje");
  assert.deepEqual(porAtualizar(estado, "continente", "2026-12-31").map((x) => x.produto.id), ["arroz"]);
});
