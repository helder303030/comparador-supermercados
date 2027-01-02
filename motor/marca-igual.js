// O equivalente de marca própria: a "Cebola aos Cubos" do Pingo Doce é a "Cebola Picada" do Auchan.
// Só entre marcas das lojas, com o mesmo tamanho (ou, se não houver, o mais parecido) e sem nenhuma palavra que conte a mais de um dos lados.
import { aguaLisa, palavras, raiz } from "./procura.js";
import { eMarcaPropria, MARCAS_PROPRIAS, tipoDoOvo } from "./escolhas.js";
import { mesmaMaquina } from "./maquinas.js";
import { conteudo, mesma, tiposDe } from "./mesmo-artigo.js";
import { escolherVencedor } from "./ofertas.js";

const limpo = (t) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const lista = (t) => t.split(" ").map(raiz);
// Embalagens e maneiras de dizer. Aqui "bolacha", "sumo" ou "molho" contam sempre: sem a marca, o nome é tudo o que se sabe.
const SEM_PESO = new Set(lista("a o as os ao aos na no nas nos ou por p c s un uni unid unidade unidades kg g gr grs l lt lts litro ml cl emb embalagem embalado embalada pack multipack saco saqueta pacote frasco lata garrafa boiao bisnaga tetra brick vacuo uht ge lavado lavada selecionado selecionada congelado congelada ultracongelado ultracongelada aroma sabor formato msc essencial sticks riscado riscada marinho galinha galinhas classe aprox aproximadamente granel balcao"));
const IGUAIS = Object.fromEntries(Object.entries({ choco: "chocolate", chocolates: "chocolate", spaghetti: "esparguete", espirais: "fusilli", hamburgueres: "hamburguer", proteico: "proteina", proteica: "proteina", novilho: "vaca", bovino: "vaca", cubos: "picado", picada: "picado", frutas: "fruta", frutos: "fruta", lava: "detergente", mozzarela: "mozarela", mozzarella: "mozarela", mozarella: "mozarela" }).map(([k, v]) => [raiz(k), raiz(v)]));
const MASSAS = new Set(lista("conchas conchinhas macarronete macarrao esparguete fusilli penne lacos cotovelos cotovelinhos tagliatelle fettuccine rigatoni farfalle aletria letras estrelinhas pevide bucatini linguine tortiglioni"));
const DO_PAPEL = new Set(lista("folha folhas dupla rolo rolos liso suave extra ultra ultrassuave extrassuave sedoso seda resistente decorado classico"));
// Gamas que uma loja escreve no nome e que não dizem nada do produto.
const GAMAS = /\b((as )?nossas planicies|cultivamos o bom|pingo doce|auchan|continente|a nossa|o nosso|os nossos|as nossas)\b/g;

const memoria = new WeakMap();
function ler(a) {
  if (memoria.has(a)) return memoria.get(a);
  const nome = (aguaLisa(a.nome) ?? limpo(a.nome)).replace(GAMAS, " ");
  const gama = new Set((MARCAS_PROPRIAS[a.loja] ?? []).filter((m) => limpo(m) === limpo(a.marca)).flatMap((m) => palavras(m).map(raiz)));
  let w = [...new Set(palavras(nome).filter((p) => !/\d/.test(p) && p.length > 1).map(raiz).map((p) => IGUAIS[p] ?? p))].filter((p) => !gama.has(p));
  if (w.some((p) => MASSAS.has(p))) w = w.filter((p) => p !== "massa");
  // O feijão em lata é sempre cozido; o leite condensado, só às vezes.
  if (/\b(feijao|grao|lentilhas)\b/.test(nome)) w = w.filter((p) => p !== "cozido");
  if (/\bmilho doce\b/.test(nome)) w = w.filter((p) => p !== raiz("grao"));
  if (/^gelatina\b/.test(nome.trim())) w = w.filter((p) => p !== "po");
  if (/\bcream cracker/.test(nome)) w = w.filter((p) => p !== raiz("bolacha"));
  // O endereço do Continente não diz o corredor: sem se saber que é fresco, não se afasta ("Cebola Picada", que é congelada).
  const congelado = a.setor === "congelados" || /(^|[/-])(ultra)?congelad[oa]s?[/-]/.test(a.url ?? "") || /congelad/.test(nome.replace(/descongelad/g, ""));
  // "Chocolate em Pó", "Achocolatado em Pó" e "Bebida de Chocolate Solúvel" são o mesmo, quase sempre sem glúten, diga-o a loja ou não.
  const emPo = /^\s*(bebida de |bebida )?(chocolate|achocolatado)\b.*\b(po|soluvel)\b/.test(nome);
  if (emPo) w = w.map((p) => (p.startsWith("achocolat") ? "chocolate" : p)).filter((p) => !["bebida", "po", "cao", "kido", "sem", "gluten", raiz("soluvel"), raiz("gluten")].includes(p));
  // No papel higiénico contam as folhas, o perfume e se é compacto ou acolchoado; "liso", "extra suave" e "decorado" são maneiras de o dizer.
  const folhas = /^\s*papel higienico\b/.test(nome) ? nome.match(/(\d) ?(?:folhas?|f)\b/)?.[1] ?? (/folha dupla/.test(nome) ? "2" : "?") : null;
  if (folhas) w = w.filter((p) => !DO_PAPEL.has(p));
  const r = { palavras: w.filter((p) => !SEM_PESO.has(p)),
    congelado: congelado || (a.loja === "continente" && a.setor !== "talho" ? null : false),
    tipos: [...new Set([...tiposDe(a).filter((t) => t !== "congelado" && !(emPo && ["po", "sem-gluten"].includes(t))), ...(/ovos?\b/.test(nome) ? [tipoDoOvo(a), nome.match(/\b(m ?\/ ?l|xl|[sml])\b(?! ?\d)/)?.[1]] : []),
      ...(/\/animais\/|activpet|kitty/i.test(`${a.url} ${a.marca}`) ? ["animais"] : []),
      ...[...nome.matchAll(/(?:\bsem|\bs\/|\b0%) ?([a-z]{3,})/g)].map((m) => `sem ${raiz(m[1])}`).filter((t) => !emPo || t !== "sem gluten")])].sort().join(),
    // Nos sacos do lixo, os litros são o tamanho do saco.
    numeros: folhas ? `${folhas} folhas` : /\bsacos?\b.*\blixo\b/.test(nome) ? nome.match(/(\d+) ?l/)?.[1] ?? "" : [...nome.replace(/\d+([.,]\d+)?\s*(\(|x|\*|kg|gr?s?|lt?s?|ml|cl|un[a-z]*|doses?|rolos?|m|metros|folhas|saquetas|capsulas)\b.*$/, "").matchAll(/\bt ?\d\+?|\d+([.,]\d+)?/g)].map((m) => m[0].replace(/\s/g, "").replace(",", ".")).sort().join() };
  memoria.set(a, r);
  return r;
}
const pesos = (a) => (a.a_peso ? [] : [a.embalagem?.peso_escorrido_kg, a.embalagem?.peso_kg].filter((x) => x > 0));
const propria = new WeakMap();
export function eDaLoja(a) {
  if (!propria.has(a)) propria.set(a, eMarcaPropria(a));
  return propria.get(a);
}
/** Com o dobro do preço não é o mesmo: frango assado e frango cru, balde e balde com espremedor. */
const precoPerto = (a, b) => Math.max(a.preco_normal, b.preco_normal) < 2 * Math.min(a.preco_normal, b.preco_normal);
function mesmoTamanho(a, b) {
  const [x, y] = [conteudo(a), conteudo(b)];
  for (const m of ["un", "rolo", "dose"]) if (x[m] > 1 && y[m] > 1 && Math.abs(x[m] / y[m] - 1) > 0.1) return false;
  // As conservas ora dizem o peso total, ora o escorrido.
  // Com um só peso escrito, quase sempre é o escorrido: "520 g" é a lata de 820 (520) g, e não o frasco de 540 (400) g.
  const perto = (p, q) => p > 0 && q > 0 && Math.abs(p / q - 1) <= 0.1;
  const [p, q] = [pesos(a), pesos(b)];
  if (perto(p[0], q[0])) return 2;
  if (p.some((i) => q.some((j) => perto(i, j)))) return 1;
  const m = ["L", "kg", "dose", "rolo", "m", "un"].find((k) => x[k] > 0 && y[k] > 0);
  return m ? m !== "kg" && Math.abs(x[m] / y[m] - 1) <= 0.1 && 2 : !!a.a_peso && !!b.a_peso && 2;
}
/**
 * O mesmo artigo noutra embalagem (400 g e 600 g), até quatro vezes maior e com um preço parecido por medida: serve se a loja
 * não tiver o mesmo tamanho, porque as contas se fazem sempre pela medida.
 */
function outraEmbalagem(a, b) {
  if (/^\s*copos?\b/i.test(a.nome)) return false; // os cl de um copo são o tamanho dele
  const [x, y] = [conteudo(a), conteudo(b)];
  const m = ["dose", "rolo", "kg", "L", "m", "un"].find((k) => x[k] > 0 && y[k] > 0);
  if (!m || x[m] / y[m] > 4 || y[m] / x[m] > 4) return false;
  const [p, q] = [a.preco_normal / x[m], b.preco_normal / y[m]];
  return Math.max(p, q) < 2 * Math.min(p, q);
}
const costela = (w) => /^costel/.test(w); // costela não é costeleta
const igual = (x, y) => (costela(x) && costela(y) ? x === y : mesma(x, y));
/** 0 se não for o equivalente; 0,5 noutra embalagem; 2 se o tamanho também bater mesmo certo. */
export function grauDe(a, b) {
  const t = eDaLoja(a) && eDaLoja(b) && ((precoPerto(a, b) && mesmoTamanho(a, b)) || (outraEmbalagem(a, b) && 0.5));
  if (!t || !mesmaMaquina(a, b)) return 0;
  const [x, y] = [ler(a), ler(b)];
  if (x.congelado !== y.congelado && x.congelado !== null && y.congelado !== null) return 0;
  if (x.tipos !== y.tipos || x.numeros !== y.numeros || !x.palavras.length || !y.palavras.length) return 0;
  const cabe = (p, q) => p.palavras.every((w) => q.palavras.some((z) => igual(w, z)));
  return cabe(x, y) && cabe(y, x) ? t : 0;
}
/** O equivalente de marca própria em cada uma das outras lojas: { loja: artigo }. Com vários iguais, o mais barato. */
export function marcaIgual(a, artigos, { lojas = null, fora = null } = {}) {
  const por = {};
  if (!eDaLoja(a)) return por;
  const preco = (x) => x.preco_imediato ?? x.preco_normal;
  for (const b of artigos) {
    if (b.loja === a.loja || !(preco(b) > 0) || (lojas && !lojas(b.loja)) || fora?.has(`${b.loja}|${b.id}`)) continue;
    const grau = grauDe(a, b);
    if (!grau) continue;
    const ja = por[b.loja];
    if (!ja || (b.esgotado ? 1 : 0) - (ja.b.esgotado ? 1 : 0) < 0 || (!!ja.b.esgotado === !!b.esgotado && (grau - ja.grau || preco(ja.b) - preco(b)) > 0)) por[b.loja] = { b, grau };
  }
  return Object.fromEntries(Object.entries(por).map(([l, x]) => [l, x.b]));
}

/** O nome sem a loja, a gama nem o tamanho: "FEIJÃO ENCARNADO AUCHAN COZIDO 420(260)G" → "FEIJÃO ENCARNADO COZIDO". */
const semLoja = (t) => String(t).replace(/(^|\s)((as )?nossas plan[ií]cies|cultivamos o bom|pingo doce|auchan|continente)(?=\s|$)/gi, " ").replace(/\s\d+([.,]\d+)?\s*(\(\d+\)\s*)?(kg|gr?|lt?|ml|cl|un)\b.*$/i, "").replace(/\s+/g, " ").trim();
/**
 * Um produto criado a partir de um artigo da marca de uma loja, para se procurar noutra: { nome, oferta }, ou null.
 * O Continente não vende "Feijão Encarnado em Lata Pingo Doce": lá procura-se o da marca Continente.
 */
export function daMarcaDaLoja(p, ofertas, loja, item = null) {
  const primeiro = (p.artigos_juntos ?? []).find((n) => !p.artigos_fora?.includes(n));
  const servem = ofertas.filter((o) => o.produto_id === p.id && o.loja !== loja && o.nome && eMarcaPropria(o) && (mesmoNome(p.nome, o) || (p.so_juntos && primeiro && o.id.startsWith(`auto-${primeiro.replace("|", "-")}-`))));
  // Com o mesmo nome em dois tamanhos, o que se compra para a quantidade pedida.
  const oferta = (item && servem.length > 1 && escolherVencedor(item, p, servem)?.oferta) || servem[0];
  if (oferta) return { nome: semLoja(oferta.nome), oferta };
  const nome = semLoja(p.nome);
  return new RegExp(`\\b(pingo doce|auchan)\\b`, "i").test(p.nome) && loja === "continente" && nome ? { nome, oferta: null } : null;
}

/**
 * Um produto criado que é de uma marca ("Macarronete milaneza riscado ge"), com o nome que uma loja dá ao artigo: { nome, marca, oferta }, ou null.
 * Prefere um nome escrito por extenso ("Massa Macarronete Riscado") a um abreviado em maiúsculas.
 */
export function daMarcaDoProduto(p, ofertas, loja, item) {
  const doNome = new Set(palavras(p.nome).map(raiz));
  const servem = ofertas.filter((o) => o.produto_id === p.id && o.loja !== loja && o.nome && o.marca && !eMarcaPropria(o) && (p.so_juntos || palavras(o.marca).some((w) => w.length > 2 && doNome.has(raiz(w)))));
  if (!servem.length) return null;
  const porExtenso = servem.filter((o) => o.nome !== o.nome.toUpperCase());
  const oferta = escolherVencedor(item, p, porExtenso)?.oferta ?? escolherVencedor(item, p, servem)?.oferta ?? porExtenso[0] ?? servem[0];
  return { nome: semLoja(oferta.nome), marca: oferta.marca, oferta };
}

const palavrasDoNome = (t) => [...new Set(palavras(t).filter((w) => !/\d/.test(w)).map(raiz))].sort().join(" ");
/** "CEBOLA AUCHAN PICADA 400G" e "Cebola Picada Continente": o mesmo nome, sem a loja nem o tamanho. */
export const nomeIgual = (a, b) => { const k = palavrasDoNome(semLoja(a)); return !!k && k === palavrasDoNome(semLoja(b)); };
/**
 * Os outros nomes que as lojas dão ao mesmo artigo, no máximo `max`: para "Cebola aos Cubos Congelada", "cebola picada".
 * Servem para quem procura: no Continente, "aos Cubos" não deu nada e "Picada" deu (02/01/2027).
 */
export function outrosNomes(p, ofertas, nome, loja, max = 2) {
  const vistos = new Set([palavrasDoNome(nome)]);
  return ofertas.filter((o) => o.produto_id === p.id && o.loja !== loja && o.nome && !o.esgotado).flatMap((o) => {
    const n = semLoja(o.nome).toLowerCase();
    const k = palavrasDoNome(n);
    if (!k || vistos.has(k)) return [];
    vistos.add(k);
    return [n];
  }).slice(0, max);
}

/** O produto criado chama-se como este artigo da loja: "Cebola aos Cubos Congelada Pingo Doce". */
const nomes = new WeakMap();
const chave = (t) => [...new Set(palavras(t).filter((x) => !/\d/.test(x)).map(raiz))].sort().join(" ");
export function mesmoNome(nome, a) {
  if (!nomes.has(a)) nomes.set(a, chave(`${a.nome} ${a.marca ?? ""}`));
  return nomes.get(a) === chaveDoNome(nome);
}
const doNome = new Map();
function chaveDoNome(nome) {
  if (!doNome.has(nome)) doNome.set(nome, chave(nome));
  return doNome.get(nome);
}
