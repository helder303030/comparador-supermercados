import test from "node:test";
import assert from "node:assert/strict";
import { porAtualizar } from "../motor/index.js";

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
