// O mesmo artigo de marca em lojas diferentes, embora cada uma lhe escreva o nome à sua maneira.
// Compara marca, tamanho e as palavras que contam; as que não distinguem nada ("torrado", "UHT", "multipack") não pesam.
import { comPolpa, palavras, precosPorMedida, raiz } from "./procura.js";
import { mesmaMaquina } from "./maquinas.js";
import { MARCAS_PROPRIAS } from "./escolhas.js";
import { eDaLoja, marcaIgual, mesmoNome } from "./marca-igual.js";

const limpo = (t) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const lista = (t) => t.split(" ").map(raiz);
const PROPRIA = new Set(Object.values(MARCAS_PROPRIAS).flat().map(limpo));
const ePropria = (m) => !m || PROPRIA.has(m) || /^(pingo doce|auchan|continente)\b/.test(m);
// Donos de marcas que uma loja escreve e a outra não: "Oikos Danone" é "Oikos".
const DONOS = new Set(lista("danone nestle schwarzkopf garnier loreal paris sonasol foods"));
// Palavras que umas lojas escrevem e outras não, sem mudar o artigo.
const SEM_PESO = new Set(lista(`a o as os ao aos na no nas nos ou por p c s un uni unid kg g gr grs l lt ml cl d emb embalagem pack multipack unidades doses dose rolos rolo pacote saco saqueta saquetas frasco lata latas garrafa boiao bisnaga tp tr pet sdr box caixa
  uht ge novo nova especial selecionado seleccionado tradicional torrado lote dermo efeito aroma sabor premium original classic classico classica regional igp dop superior xxl top down barrar limpeza papel massa alimento fiambre tipo formato promocional economico familiar poupanca
  vegetal roupa maquina maquinas congelado congelada congelados congeladas ultracongelado ultracongelada ultracongelados pronto comer bolacha bolachas bebida iogurte iogurtes gelado detergente refrigerante fundido recheada recheadas recheado sumo nectar chocolates caes cao adulto hidratante`));
const IGUAIS = Object.fromEntries(Object.entries({ choco: "chocolate", cacau: "chocolate", chocolates: "chocolate", protein: "proteina", proteico: "proteina", proteica: "proteina", sensivel: "sensitive", invisivel: "invisible", jasmine: "jasmim", jasmin: "jasmim", pistachio: "pistacio", spaghetti: "esparguete", homem: "men", mulher: "women", bovino: "vaca",
  deo: "desodorizante", det: "detergente", strawberry: "morango", lemon: "limao", orange: "laranja", mint: "menta", frutas: "fruta", frutos: "fruta", duche: "banho", protecao: "protect", protetora: "protect", protege: "protect", branqueadora: "branqueador", whitening: "branqueador", colonia: "perfume" }).map(([k, v]) => [raiz(k), raiz(v)]));
// Aqui uma diferença é sempre outro artigo.
const TIPOS = [["meio-gordo", /meio gord|m\/ ?gord|\bm gord/], ["magro", /\bmagr[oa]/], ["bio", /\bbio(logic[oa]s?)?\b/], ["descafeinado", /descaf/], ["com-gas", /(com|c\/) ?gas\b/], ["sem-gas", /(sem|s\/) ?gas\b/], ["fumado", /\bfumad/], ["ralado", /\bralad/], ["fatiado", /\bfatia/],
  ["capsulas", /\bcaps(ulas?)?\b/], ["sem-lactose", /(sem|s\/|0%) ?lactose/], ["sem-gluten", /(sem|s\/) ?gluten/], ["sem-alcool", /(sem|s\/) ?alcool/], ["leve-sal", /(sem|s\/|menos|baixo teor de) ?sal\b/], ["light", /\blight\b/], ["zero", /\bzero\b|(sem|s\/|0%)( adicao de)? ?acucar(es)?/], ["integral", /\bintegra/],
  ["tricolor", /tricolor/], ["intenso", /\bintens[oae]s?\b/], ["para-bater", /para bater|\bbater\b/], ["com-fermento", /com fermento|autoleved/], ["deco", /\bdeco\b/], ["proteina", /protei|yopro/], ["oleo", /\boleo\b/], ["para-massas", /para massas/], ["refil", /\b(refill?|recarga)\b/], ["roll-on", /roll[- ]?on/], ["spray", /\bspray\b/], ["stick", /\bstick\b/], ["men", /\bmen\b|\bhomem\b|\baxe\b/], ["condicionador", /condicionador/], ["po", /\bem po\b|\bpo\b/], ["reserva", /\breserva\b/], ["tinto", /\btinto\b/], ["rose", /\brose\b/],
  ["bebe", /\bbebe\b|\bbaby\b|infantil|junior|\bkids\b/], ["sem-pele", /sem pele/], ["sem-espinha", /sem espinha/], ["sem-codea", /sem codea/], ["gato", /\bgat[oi]/], ["cueca", /\bcuecas?\b|\bpants\b/], ["humido", /\bhumid/], ["picante", /\bpicante|\bhot\b/]];
// Estes nem sempre vêm escritos: se só um o disser, conta como uma palavra a mais.
const INCERTOS = new Set(["proteina", "spray", "bebe", "oleo", "para-massas"]);
const NUMEROS = [["t", /\bt ?(\d\+?)(?![\da-z])/g], ["%", /(\d+(?:[.,]\d+)?) ?%/g], ["anos", /(\d+) ?anos/g], ["folhas", /(\d) ?folhas/g], ["fps", /\b(?:fps|spf|fp|ip) ?(\d+)/g], ["em1", /(\d+) em 1/g], ["n", /\bn[.ºo°]* ?(\d+)\b/g]];

const memoria = new WeakMap();
function ler(a) {
  if (memoria.has(a)) return memoria.get(a);
  const nome = limpo(a.nome);
  const marca = limpo(a.marca);
  const daMarca = palavras(marca).map(raiz);
  const conta = (t) => [...new Set(palavras(t).filter((p) => !/\d/.test(p) && p.length > 1).map(raiz).map((w) => IGUAIS[w] ?? w))];
  const r = { marca, daMarca, palavras: conta(`${nome} ${marca}`), tipos: TIPOS.filter(([, t]) => t.test(`${nome} ${marca}`)).map(([t]) => t),
    numeros: Object.fromEntries(NUMEROS.map(([k, t]) => [k, [...nome.replace(/0[.,]0 ?%/g, "").matchAll(t)].map((m) => m[1].replace(",", ".")).filter((v) => k !== "%" || Number(v) > 0).sort().join()]).filter(([, v]) => v)) };
  memoria.set(a, r);
  return r;
}
export const tiposDe = (a) => ler(a).tipos;
/** Uma letra a mais, a menos ou trocada. */
function quase(x, y) {
  if (Math.abs(x.length - y.length) > 1 || Math.min(x.length, y.length) < 5) return false;
  let i = 0;
  while (i < x.length && x[i] === y[i]) i++;
  return x.slice(i + 1) === y.slice(i + 1) || x.slice(i) === y.slice(i + 1) || x.slice(i + 1) === y.slice(i);
}
export function mesma(x, y) {
  if (x === y || quase(x, y)) return true;
  const [c, l] = x.length < y.length ? [x, y] : [y, x];
  let i = 0;
  while (i < c.length && c[i] === l[i]) i++;
  return i >= 5 && i >= l.length * 0.6;
}
const simples = (m) => m.replace(/&acute;|[^a-z0-9+]/g, "");
/** Palavras da marca que as duas têm; null se não forem da mesma marca. */
function marcaComum(x, y) {
  if (ePropria(x.marca) || ePropria(y.marca)) return null;
  if (simples(x.marca) === simples(y.marca)) return new Set([...x.daMarca, ...y.daMarca]);
  const c = [...x.daMarca.filter((w) => y.palavras.some((z) => mesma(w, z))), ...y.daMarca.filter((w) => x.palavras.some((z) => mesma(w, z)))];
  // A marca inteira de um tem de estar no outro, a menos do dono ("Oikos Danone").
  const cabe = (p, q) => p.daMarca.some((w) => !DONOS.has(w)) && p.daMarca.every((w) => DONOS.has(w) || q.palavras.some((z) => mesma(w, z)));
  return (cabe(x, y) || cabe(y, x)) && c.join("").length >= 2 && (x.daMarca[0] === y.daMarca[0] || c.join("").length >= 5) ? new Set(c) : null;
}
const MEDIDAS = ["dose", "rolo", "kg", "L", "m", "un"];
const tamanhos = new WeakMap(); // primeiro o tamanho, que é só uma conta: assim quase nenhum nome tem de ser lido
export function conteudo(a) {
  if (!tamanhos.has(a)) tamanhos.set(a, a.a_peso ? {} : Object.fromEntries(Object.entries(precosPorMedida({ embalagem: comPolpa(a), preco_normal: 1 })).map(([m, v]) => [m, 1 / v])));
  return tamanhos.get(a);
}
function mesmoTamanho(a, b) {
  const [x, y] = [conteudo(a), conteudo(b)];
  const m = MEDIDAS.find((k) => x[k] > 0 && y[k] > 0);
  return !!m && Math.abs(x[m] / y[m] - 1) <= 0.05 && !(x.un > 1 && y.un > 1 && x.un !== y.un);
}
const precos = (a) => [a.preco_normal, a.preco_imediato].filter((p) => p > 0);
/** As duas lojas vendem-no pelo mesmo preço (até 10% no normal, 3% com promoções): ajuda a decidir quando os nomes quase batem certo. */
const mesmoPreco = (a, b) => Math.abs(a.preco_normal / b.preco_normal - 1) <= 0.1 || precos(a).some((p) => precos(b).some((q) => Math.abs(p / q - 1) <= 0.03));

/**
 * Quantas palavras que contam ficam sem par, ou null se for outro artigo.
 * `a_mais`: as que só o segundo tem ("Penne Grande").
 * { sobra, lados: palavras a mais num só lado ou nos dois, leves: diferenças sem importância }
 */
export function diferencas(a, b) {
  if (!mesmoTamanho(a, b) || !mesmaMaquina(a, b)) return null;
  const [x, y] = [ler(a), ler(b)];
  const marca = marcaComum(x, y);
  if (!marca) return null;
  const tipos = [...x.tipos.filter((t) => !y.tipos.includes(t)), ...y.tipos.filter((t) => !x.tipos.includes(t))];
  if (tipos.some((t) => !INCERTOS.has(t))) return null;
  // A palavra do tipo já conta nas que ficam sem par, menos as que se escrevem de outra maneira.
  let numeros = tipos.some((t) => t === "proteina" || t === "para-massas") ? 1 : 0;
  for (const k of new Set([...Object.keys(x.numeros), ...Object.keys(y.numeros)])) {
    if (x.numeros[k] && y.numeros[k]) { if (x.numeros[k] !== y.numeros[k]) return null; }
    else if (["t", "%", "anos", "fps"].includes(k)) numeros += 1;
  }
  const falta = (p, q) => p.palavras.filter((w) => !marca.has(w) && !DONOS.has(w) && !q.palavras.some((z) => mesma(w, z)));
  const [fx, fy] = [falta(x, y), falta(y, x)];
  const conta = (l) => l.filter((w) => !SEM_PESO.has(w)).length;
  const comuns = x.palavras.filter((w) => !marca.has(w) && y.palavras.some((z) => mesma(w, z))).length;
  return { sobra: conta(fx) + conta(fy) + numeros, lados: (conta(fx) > 0) + (conta(fy) > 0), leves: fx.length + fy.length, comuns, a_mais: conta(fy) };
}
const serve = (d, a, b) => d && (d.sobra === 0 ? d.comuns > 0 || mesmoPreco(a, b) : d.comuns > 0 && d.sobra === 1 && mesmoPreco(a, b));
const ordem = (x, y) => x.d.sobra - y.d.sobra || x.d.leves - y.d.leves || y.preco - x.preco;

/** O mesmo artigo em cada uma das outras lojas: { loja: artigo }. Na dúvida entre dois, ou se o outro já tem um par melhor, fica sem ele. */
export function mesmoArtigo(a, artigos, { lojas = null, fora = null } = {}) {
  const por = {};
  for (const b of artigos) {
    if (b.loja === a.loja || (lojas && !lojas(b.loja)) || fora?.has(`${b.loja}|${b.id}`)) continue;
    const d = diferencas(a, b);
    if (serve(d, a, b)) (por[b.loja] ??= []).push({ b, d, preco: mesmoPreco(a, b) ? 1 : 0 });
  }
  return Object.fromEntries(Object.entries(por).flatMap(([loja, l]) => {
    l.sort(ordem);
    const { b, d } = l[0];
    // "Papel 4 folhas" não fica com o "Deco" se houver outro "Deco" desse lado.
    const melhor = d.sobra + d.leves > 0 && artigos.some((c) => { if (c.loja !== a.loja || c === a || c.id === a.id) return false; const e = diferencas(c, b); return e && (e.sobra < d.sobra || (e.sobra === d.sobra && e.leves < d.leves)); });
    return melhor ? [] : [[loja, b]];
  }));
}

/**
 * Os que podem ser o mesmo nas lojas pedidas, mas sem certeza: a pessoa decide. Do mais parecido para o menos.
 */
export function talvezEste(a, artigos, loja, fora = new Set(), max = 3) {
  const x = ler(a);
  return artigos.flatMap((b) => {
    if (b.loja !== loja || b.esgotado || !precos(b).length || fora.has(`${b.loja}|${b.id}`)) return [];
    const y = ler(b);
    const marca = marcaComum(x, y);
    const nucleo = (p) => p.palavras.filter((w) => !SEM_PESO.has(w) && !DONOS.has(w) && !marca?.has(w));
    const [p, q] = [nucleo(x), nucleo(y)];
    const comuns = p.filter((w) => q.some((z) => mesma(w, z))).length;
    const grau = (2 * comuns) / (p.length + q.length || 1) + (marca ? 0.5 : 0) + (mesmoTamanho(a, b) ? 0.2 : 0);
    return comuns && grau >= 0.8 ? [{ b, grau }] : [];
  }).sort((m, n) => n.grau - m.grau).slice(0, max).map((z) => z.b);
}

const feitos = new WeakMap(); // por leitura das lojas: só se procura outra vez o que mudou
/**
 * Produtos feitos a partir de um artigo: nas lojas onde ainda não têm nenhum, junta o mesmo artigo.
 * Assim um produto criado quando a app não o encontrava passa a ter preço sozinho. O que a pessoa disse que não é, não volta.
 */
export function completarJuntos(produtos, artigos) {
  if (!feitos.has(artigos)) feitos.set(artigos, new Map());
  const ja = feitos.get(artigos);
  const chave = (p) => JSON.stringify([p.nome, p.artigos_juntos, p.artigos_fora]);
  const porFazer = produtos.filter((p) => !ja.has(chave(p)));
  juntar(porFazer, artigos).forEach((p, i) => ja.set(chave(porFazer[i]), p === porFazer[i] ? null : p.artigos_juntos));
  return produtos.map((p) => { const juntos = ja.get(chave(p)); return juntos ? { ...p, artigos_juntos: juntos } : p; });
}
function juntar(produtos, artigos) {
  const numero = (a) => `${a.loja}|${a.id}`;
  const validos = (p) => (p.artigos_juntos ?? []).filter((n) => !p.artigos_fora?.includes(n));
  const procurados = new Set(produtos.flatMap(validos));
  // Os criados só com o nome do artigo de uma loja ("Conchas milaneza") também têm de onde partir.
  const nomes = produtos.filter((p) => !validos(p).length && palavras(p.nome).length > 1).map((p) => [p.id, new RegExp(`^${limpo(p.nome).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}( [\\d(].*)?$`)]);
  if (!procurados.size && !nomes.length) return produtos;
  const proprios = produtos.filter((p) => !validos(p).length && palavras(p.nome).length > 1);
  const bases = new Map();
  const porNome = new Map();
  const comArtigos = new Set();
  for (const a of artigos) {
    comArtigos.add(a.loja);
    if (procurados.has(numero(a))) bases.set(numero(a), a);
    if (nomes.length && eDaLoja(a)) {
      for (const p of proprios) if (mesmoNome(p.nome, a)) porNome.set(p.id, [...(porNome.get(p.id) ?? []), a]);
    } else if (nomes.length) {
      const n = limpo(a.nome);
      for (const [id, r] of nomes) if (r.test(n)) porNome.set(id, [...(porNome.get(id) ?? []), a]);
    }
  }
  return produtos.map((p) => {
    // Com o mesmo nome em vários tamanhos, cada um procura o seu par.
    const valem = validos(p);
    const base = valem.map((n) => bases.get(n)).find(Boolean);
    const de = valem.length ? [base].filter(Boolean) : porNome.get(p.id) ?? [];
    if (!de.length || de.length > 6) return p;
    // Um artigo que a pessoa retirou, ou que saiu do site, não ocupa o lugar do certo. Do Continente não se sabe: não há lista.
    const ja = new Set(valem.filter((n) => bases.has(n) || !comArtigos.has(n.split("|")[0])).map((n) => n.split("|")[0]));
    const fora = new Set(p.artigos_fora ?? []);
    const novos = new Set(de.flatMap((a) => Object.values((eDaLoja(a) ? marcaIgual : mesmoArtigo)(a, artigos, { lojas: (l) => !ja.has(l), fora })).map(numero)));
    return novos.size ? { ...p, artigos_juntos: [...(p.artigos_juntos ?? []), ...novos] } : p;
  });
}
