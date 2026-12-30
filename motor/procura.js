// Procura por nome nos artigos de todas as lojas: melhor preço por medida, sem e com os descontos ligados.
import { cent } from "./util.js";
import { cupaoValido, custoPor, otimizarDescontos } from "./descontos.js";
import { carteira } from "./cartoes.js";
import { limiteDoBonus, perfilAtivo } from "./orcamento.js";

const semAcentos = (t) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
// Por ordem de preferência: doses e rolos dizem mais do que litros ou unidades.
const MEDIDAS = [["dose", ["doses"]], ["rolo", ["rolos"]], ["kg", ["peso_escorrido_kg", "peso_kg"]], ["L", ["volume_l"]], ["m", ["metros"]], ["un", ["unidades"]]];
const palavras = (t) => semAcentos(t).split(/[^a-z0-9%]+/).filter((x) => x && !["de", "do", "da", "com", "e", "em", "para"].includes(x));
const raiz = (p) => (p.length > 4 ? p.replace(/(oes|aes|aos|ao)$/, "a").replace(/e?s$/, "") : p);

/** Preços do artigo por todas as medidas que a embalagem indica: { kg: 2.5, un: 0.3 }. */
export function precosPorMedida(a) {
  const preco = a.preco_imediato ?? a.preco_normal;
  return Object.fromEntries(MEDIDAS.flatMap(([m, campos]) => {
    const c = campos.map((k) => a.embalagem?.[k]).find((v) => v > 0);
    return c ? [[m, preco / c]] : [];
  }));
}

/**
 * Quanto se paga de facto por cada euro de compras nesta loja, com as promoções, os cupões de loja inteira
 * e a forma de pagamento ligados. `compras` é o valor de compras com que se fez a conta.
 */
export function taxaDaLoja(db, loja, hoje) {
  const perfil = { ...perfilAtivo(db, loja), cartoes: carteira(db, hoje) };
  const patamares = (perfil.camada_c?.patamares ?? []).filter((p) => p.ativo !== false);
  const teto = db.definicoes?.lojas?.[loja]?.teto_compras;
  const compras = teto ?? (Math.max(0, ...patamares.map((p) => limiteDoBonus(perfil, p) ?? 0)) || Math.max(0, ...patamares.map((p) => p.limiar)) || 100);
  const criterio = db.definicoes?.criterio_comparacao ?? "com_combustivel";
  const cupoes = (db.cupoes ?? []).filter((c) => c.ambito === "loja_inteira" && cupaoValido(c, loja, hoje));
  // Compras em parcelas de 1 €, para se poderem dividir pelos cartões como numa compra a sério.
  const produto = { id: "", categoria: "" };
  const parcelas = Math.max(1, Math.min(200, Math.round(compras)));
  const total = cent(compras);
  const grupos = Array.from({ length: parcelas }, (_, i) => ({ unidades: 1, retorno: 0, produto, oferta: { loja },
    valor: Math.floor((total * (i + 1)) / parcelas) - Math.floor((total * i) / parcelas) }));
  const r = otimizarDescontos(grupos, cupoes, perfil, criterio);
  return { taxa: custoPor(criterio, r) / total, compras };
}

const memoria = new WeakMap(); // as palavras de cada artigo só se partem uma vez: a procura corre a cada letra
function palavrasDe(a) {
  if (!memoria.has(a)) memoria.set(a, palavras(`${a.nome} ${a.marca ?? ""}`));
  return memoria.get(a);
}
const contem = (p, alvo) => alvo.every((x) => p.some((y) => (/^\d+$/.test(x) ? y === x : y.startsWith(x))));

/** Enquanto se escreve: artigos com palavras começadas pelas letras escritas. Primeiro os que começam por elas, alternando as lojas. */
export function sugerir(artigos, termo, max = 24) {
  const alvo = palavras(termo);
  if (!alvo.length || alvo.join("").length < 2) return [];
  const servem = artigos.filter((a) => !a.esgotado && contem(palavrasDe(a), alvo));
  const lojas = {};
  return servem.map((a) => ({ a, fora: palavrasDe(a)[0].startsWith(alvo[0]) ? 0 : 1 }))
    .map((x) => ({ ...x, vez: (lojas[`${x.a.loja}${x.fora}`] = (lojas[`${x.a.loja}${x.fora}`] ?? 0) + 1) }))
    .sort((x, y) => x.fora - y.fora || x.vez - y.vez).slice(0, max).map((x) => x.a);
}
/** Palavras a procurar para comparar um artigo com os parecidos: "Refrigerante Coca-Cola Zero 1L" → "refrigerante coca". */
export const termoDe = (a) => palavrasDe(a).filter((p) => !/\d/.test(p)).slice(0, 2).join(" ");

/** Artigos cujo nome ou marca tem todas as palavras escritas, do mais barato para o mais caro na medida que mais têm em comum. */
export function procurar(db, artigos, termo, { hoje }) {
  const alvo = palavras(termo).map(raiz);
  if (!alvo.length) return null;
  const serve = (a) => contem(palavrasDe(a), alvo);
  const linhas = artigos.filter((a) => !a.esgotado && (a.preco_imediato ?? a.preco_normal) > 0 && serve(a))
    .map((a) => ({ artigo: a, precos: precosPorMedida(a) })).filter((l) => Object.keys(l.precos).length);
  if (!linhas.length) return { medida: null, linhas: [], semMedida: 0, taxas: {}, melhor: null, melhorComDescontos: null };
  // Basta metade indicar doses ou rolos para se comparar por aí; senão, a medida que mais artigos têm.
  const quantos = (m) => linhas.filter((l) => l.precos[m]).length;
  const medida = ["dose", "rolo"].find((m) => quantos(m) >= linhas.length / 2)
    ?? MEDIDAS.map(([m]) => m).toSorted((a, b) => quantos(b) - quantos(a))[0];
  const taxas = Object.fromEntries([...new Set(linhas.map((l) => l.artigo.loja))].map((l) => [l, taxaDaLoja(db, l, hoje)]));
  const comparaveis = linhas.filter((l) => l.precos[medida]).map((l) => ({ ...l, valor: l.precos[medida], com_descontos: l.precos[medida] * taxas[l.artigo.loja].taxa }))
    .sort((a, b) => a.valor - b.valor);
  return { medida, linhas: comparaveis, semMedida: linhas.length - comparaveis.length, taxas, melhor: comparaveis[0],
    melhorComDescontos: comparaveis.toSorted((a, b) => a.com_descontos - b.com_descontos)[0] };
}
