// Contas certas na loja. Um artigo da lista pode ter, só para esta compra:
// `oferta` (cópia do artigo que se leva, com o preço confirmado; prende-o a essa loja), `fixo` (escolhido pela pessoa,
// e não apenas riscado), `real` ({ n, kg, valor }: quantas embalagens ou quilos são, e o valor da etiqueta da balança)
// e `extra` (artigo fora do plano: { nome, categoria, metrica, de }).
import { cent, euros } from "./util.js";
import { criarLinha, escolherVencedor } from "./ofertas.js";
import { podeNaLoja } from "./escolhas.js";

export const DIAS_CORRECAO = 7;
export const precoDe = (o) => o.preco_imediato ?? o.preco_normal;
/** Vendido ao peso: por kg, ou à peça mas com o preço por kg (alface, couve). */
export const pesavel = (o) => !!(o?.a_peso || o?.preco_kg);
export const precoPorKg = (o) => (o.a_peso ? precoDe(o) : o.preco_kg ?? null);
/** Peso e valor de um artigo da balança, a partir de um dos dois. */
export function pesar(o, { kg, valor }) {
  const p = precoPorKg(o);
  if (valor > 0) return { kg: Math.round((valor / p) * 1000) / 1000, valor: euros(cent(valor)) };
  return kg > 0 ? { kg, valor: euros(Math.round(cent(p) * kg + 1e-7)) } : null;
}

/** Produto de um artigo fora do plano, que não está no catálogo. */
export const produtoDoExtra = (i) => ({ id: i.produto_id, variantes: [], variante_padrao: null, quantidade_padrao: 1, ...i.extra });
export const comExtras = (produtos, lista) => [...produtos, ...lista.filter((i) => i.extra).map(produtoDoExtra)];
/** Para guardar ou repetir: o artigo da lista sem o que só valia para uma compra. */
export const semCompra = ({ oferta, real, fixo, ...i }) => i;

/**
 * Preço visto na prateleira: substitui o anterior. Num preço lido do site guarda-se qual era, para a correção
 * deixar de valer quando o site mudar.
 */
export function corrigirPreco(o, preco, { promocao = false, hoje, doSite = precoDe(o) } = {}) {
  const { automatico, ...r } = structuredClone(o);
  const escala = o.preco_kg ? o.embalagem.peso_kg : 1;
  const novo = euros(cent(preco * escala));
  const antes = o.preco_normal;
  Object.assign(r, { preco_normal: promocao && antes > novo ? antes : novo, preco_imediato: promocao && antes > novo ? novo : null, data: hoje });
  if (o.preco_kg) r.preco_kg = preco;
  if (o.id.startsWith("auto-")) Object.assign(r, { id: `corr-${o.id}`, corrige: { id: o.id, preco: doSite } });
  else if (o.corrige) r.corrige = { ...o.corrige, preco: doSite };
  return r;
}
/** Vale até o site mostrar outro preço, no máximo 7 dias. */
export function correcaoVale(o, doSite, hoje) {
  if ((Date.parse(hoje) - Date.parse(o.data)) / 864e5 > DIAS_CORRECAO) return false;
  return !doSite || cent(precoDe(doSite)) === cent(o.corrige.preco);
}
/**
 * Junta as ofertas escritas à mão com as lidas dos sites. Um preço à mão mais antigo do que o lido dá lugar a este;
 * um preço corrigido na loja substitui o do site.
 */
export function juntarPrecos(aMao, autos, hoje) {
  const site = new Map(autos.map((o) => [o.id, o]));
  const chave = (o) => `${o.loja}|${o.produto_id}|${o.variante ?? ""}`;
  // `avulso`: artigos que a pessoa foi trazendo do Continente. Não são a loja toda: só tomam o lugar do mesmo artigo.
  const datas = new Map(autos.filter((o) => !o.avulso).map((o) => [chave(o), o.data]));
  const avulsos = new Map(autos.filter((o) => o.avulso).map((o) => [o.id, o.data]));
  const ficam = aMao.filter((o) => (o.corrige ? correcaoVale(o, site.get(o.corrige.id), hoje) : !(datas.get(chave(o)) > o.data) && !(avulsos.get(o.id) > o.data)));
  const ja = new Set(ficam.map((o) => o.id));
  const corrigidas = new Set(ficam.map((o) => o.corrige?.id));
  return [...ficam, ...autos.filter((o) => !corrigidas.has(o.id) && !(o.avulso && ja.has(o.id)))];
}

/** O mais barato por kg, L, dose… que não seja este artigo, em cada loja onde se pode comprar. Só o que compensa. */
export function maisBaratos(db, item, oferta) {
  const produto = db.produtos.find((p) => p.id === item.produto_id);
  if (!produto) return [];
  const livre = semCompra(item);
  delete livre.comprado_em;
  const este = criarLinha({ ...livre }, produto, oferta);
  if (!este) return [];
  return db.lojas.filter((l) => podeNaLoja(livre, produto, l.id)).flatMap((l) => {
    const v = escolherVencedor(livre, produto, db.ofertas.filter((o) => o.loja === l.id && o.id !== oferta.id && o.id !== oferta.corrige?.id));
    return v && v.metrica === este.metrica && v.preco_comparacao < este.preco_comparacao * 0.995
      ? [{ loja: l.id, oferta: v.oferta, metrica: v.metrica, preco: v.preco_comparacao }] : [];
  }).sort((a, b) => a.preco - b.preco);
}

/** Algarismo de controlo de um código de 8 ou 13 algarismos. */
export function codigoValido(c) {
  if (!/^(\d{8}|\d{13})$/.test(c ?? "")) return false;
  const d = [...c].map(Number).reverse();
  return d.reduce((s, x, i) => s + x * (i % 2 ? 3 : 1), 0) % 10 === 0;
}
/**
 * Os códigos começados por 2 são da própria loja. Nas etiquetas da balança trazem o artigo e cinco algarismos com o
 * valor em cêntimos ou o peso em gramas, conforme a loja.
 */
/** O que cada loja escreve no código da balança, quando já se sabe (Pingo Doce: o peso, visto numa etiqueta em 31/12/2026). A pessoa pode mudar. */
export const tipoDaEtiqueta = (codigo, loja) => (loja === "pingo-doce" && /^28/.test(codigo) ? "kg" : null);
/** Código da balança sem o peso, como o Auchan o publica: "2830506012345" → "2830506000000". */
export function codigoSemPeso(codigo) {
  const base = `${codigo.slice(0, 7)}00000`;
  const soma = [...base].reduce((t, d, i) => t + Number(d) * (i % 2 ? 3 : 1), 0);
  return `${base}${(10 - (soma % 10)) % 10}`;
}
export function lerCodigo(codigo, loja) {
  if (!/^2\d{12}$/.test(codigo)) return { id: codigo, etiqueta: null };
  const n = Number(codigo.slice(7, 12));
  return { id: `${loja}-${codigo.slice(0, 7)}`, etiqueta: n ? { valor: n / 100, kg: n / 1000 } : null };
}
