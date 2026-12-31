// O artigo igual ou mais parecido em cada uma das outras lojas, e o mais barato deles por medida.
import { aguaLisa, palavras, precosPorMedida, raiz, semAnimais } from "./procura.js";
import { MARCAS_PROPRIAS } from "./escolhas.js";

const DAS_LOJAS = /^(pingo doce( .*)?|auchan( .*)?|continente( .*)?|gama|home 7|origens bio)$/;
const RUIDO = new Set(["pack", "un", "uni", "unid", "kg", "g", "gr", "l", "lt", "cl", "ml", "emb", "embalagem", "familiar", "economico", "formato", "promocional", "poupanca", "gratis", "novo", "extra", "auchan", "pingo", "doce", "polegar", "uht", "airfryer", "forno", "ao", "a", "o", "as", "os", "no", "na", "ou", "aos", "congelado", "ultracongelado", "congelada", "ultracongelada", "floretes", "lata", "latas", "frasco", "saqueta", "sec", "seco", "seca"]);
// Diferenças que mudam o produto: "magro" não serve por "meio gordo", nem "sem lactose" por normal.
const MARCAS_DE_TIPO = [["meio-gordo", /meio gordo|m\/gordo|m gordo/], ["magro", /\bmagr[oa]s?\b/], ["gordo", { test: (n) => /\bgord[oa]s?\b/.test(n.replace(/(meio |m\/|m )gord[oa]s?\b/g, "")) }], ["zero", /\b(zero|light|sem acucar|s\/ ?acucar|0%)/],
  ["integral", /\bintegra(l|is)\b/], ["bio", /\bbio(logic[oa]s?)?\b/], ["descafeinado", /descaf/], ["com-gas", /(com|c\/) ?gas\b/], ["proteina", /protei|protein/], ["vegetal", /vegeta(l|is|rian)|vegan/], ["fumado", /\bfumad/], ["ralado", /\bralad/],
  ["fatiado", /\bfatia/], ["achocolatado", /achocolat/], ["liquido", /\bliquid/], ["capsulas", /\bcapsulas?\b|\bcaps\b/], ["bebe", /\bbebe\b|infantil/], ["maquina", /\bmaquina\b/], ["seco", /\bsec[oa]s?\b/]];
// Sabores e tipos de carne ou peixe: ou os dois têm, ou não é o mesmo produto.
const SABORES = Object.fromEntries(["morango", "banana", "limao", "laranja", "ananas", "manga", "maracuja", "pessego", "maca", "pera", "framboesa", "mirtilo", "frutos", "tropical", "coco", "baunilha", "caramelo", "chocolate", "amendoa", "avela", "aveia", "arroz", "soja", "tutti", "frango", "peru", "vaca", "porco", "atum", "salmao", "bacalhau", "camarao", "pescada", "alho", "canela", "menta", "cafe", "mel"].map((s) => [raiz(s), raiz(s)]));
Object.assign(SABORES, { [raiz("cacau")]: raiz("chocolate"), choco: raiz("chocolate"), novilho: "vaca", bovino: "vaca", [raiz("tropicais")]: raiz("tropical"), hawaiana: "ananas" });
const limpo = (t) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const PROPRIAS = new Set(Object.values(MARCAS_PROPRIAS).flat().map(limpo));
const MEDIDAS = ["dose", "rolo", "kg", "L", "m", "un"];

const memoria = new WeakMap();
function perfil(a) {
  if (memoria.has(a)) return memoria.get(a);
  const nome = aguaLisa(a.nome) ?? limpo(a.nome);
  const marca = limpo(a.marca);
  const daMarca = new Set(palavras(marca));
  const nucleo = [...new Set(palavras(nome).filter((p) => !/\d/.test(p) && p.length > 1 && !RUIDO.has(p) && !daMarca.has(p)).map(raiz))];
  const congelado = /(^|[/-])congelad[oa]s?\//.test(a.url ?? "") || /congelad/.test(nome.replace(/descongelad/g, ""));
  const p = { nucleo, marca: DAS_LOJAS.test(marca) || PROPRIAS.has(marca) ? "" : marca, tipos: new Set([...MARCAS_DE_TIPO.filter(([, r]) => r.test(nome)).map(([t]) => t), ...(congelado ? ["congelado"] : []), ...nucleo.flatMap((w) => SABORES[w] ?? []),
    // "sem lactose", "s/ sal": o que um não tem, o outro também não pode ter.
    ...[...nome.matchAll(/(?:\bsem|\bs\/) ?([a-z]{3,})/g)].map((m) => `sem ${raiz(m[1])}`)]) };
  memoria.set(a, p);
  return p;
}
const comum = (x, y) => x === y || (x.length > 4 && y.startsWith(x)) || (y.length > 4 && x.startsWith(y));

/** Parecença entre 0 e 1. Zero se for outro tipo de produto. */
export function parecenca(a, b) {
  const x = perfil(a);
  const y = perfil(b);
  if (!x.nucleo.length || !y.nucleo.length) return 0;
  if (!y.nucleo.slice(0, 3).some((w) => comum(x.nucleo[0], w)) || !x.nucleo.slice(0, 3).some((w) => comum(y.nucleo[0], w))) return 0;
  if ([...x.tipos].some((t) => !y.tipos.has(t)) || [...y.tipos].some((t) => !x.tipos.has(t))) return 0;
  const iguais = x.nucleo.filter((w) => y.nucleo.some((z) => comum(w, z))).length;
  return (2 * iguais) / (x.nucleo.length + y.nucleo.length) + (x.marca && x.marca === y.marca ? 0.3 : 0);
}

/**
 * Por cada outra loja: { loja, artigo, mesma_marca, medida, valor }, com o mais barato por medida entre os mais parecidos.
 * `mesmoTamanho`: quem quer só este artigo quer o do mesmo tamanho, se houver.
 * Um artigo sem nada parecido não aparece: é melhor não comparar do que comparar mal.
 */
export function equivalentes(artigo, artigos, { mesmoTamanho = false } = {}) {
  const meu = precosPorMedida(artigo);
  const medida = MEDIDAS.find((m) => meu[m]);
  if (!medida) return [];
  const marca = perfil(artigo).marca;
  const lojas = {};
  for (const b of semAnimais(artigos, artigo.nome)) {
    if (b.loja === artigo.loja || b.esgotado || !((b.preco_imediato ?? b.preco_normal) > 0)) continue;
    const grau = parecenca(artigo, b);
    const mesma = !!marca && perfil(b).marca === marca;
    if (grau < (mesma ? 0.6 : 0.7)) continue;
    const valor = precosPorMedida(b)[medida];
    if (valor) (lojas[b.loja] ??= []).push({ loja: b.loja, artigo: b, grau, medida, valor, mesma_marca: mesma });
  }
  const conteudo = (a) => (a.a_peso ? null : (a.preco_imediato ?? a.preco_normal) / precosPorMedida(a)[medida]);
  const tamanho = conteudo(artigo);
  return Object.values(lojas).map((l) => {
    // Embalagens até ao dobro ou metade; só se não houver é que se olha para as outras.
    const perto = l.filter((x) => { const c = conteudo(x.artigo); return !tamanho || !c || (c / tamanho <= 2.05 && c / tamanho >= 0.48); });
    const iguais = mesmoTamanho && tamanho ? l.filter((x) => Math.abs(conteudo(x.artigo) / tamanho - 1) <= 0.05) : [];
    const servem = iguais.length ? iguais : perto.length ? perto : l;
    const melhor = Math.max(...servem.map((x) => x.grau));
    return servem.filter((x) => x.grau >= melhor - 0.12).reduce((a, b) => (b.valor < a.valor ? b : a));
  }).sort((a, b) => a.valor - b.valor);
}
