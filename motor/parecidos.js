// Quando uma loja não vende o artigo escolhido, o que lá há de mais parecido: do mesmo produto do catálogo, do mesmo tipo e sabor,
// e, entre os igualmente parecidos, o mais barato por dose, rolo, kg, litro, metro ou unidade. Serve só para comparar.
import { comPolpa, precosPorMedida, raiz } from "./procura.js";
import { parecenca } from "./equivalentes.js";
import { diferencas, mesmoArtigo } from "./mesmo-artigo.js";
import { eDaLoja, grauDe, marcaIgual } from "./marca-igual.js";
import { partirEndereco, reconhecer, reconhecerNome } from "./regras.js";

const MEDIDAS = ["dose", "rolo", "kg", "L", "m", "un"];
/** São dezenas de milhares de artigos: o que só depende do artigo faz-se uma vez. */
const umaVez = (f) => { const ja = new WeakMap(); return (a) => { if (!ja.has(a)) ja.set(a, f(a)); return ja.get(a); }; };
const medidas = umaVez((a) => precosPorMedida({ ...a, embalagem: comPolpa(a) }));
const partes = umaVez((a) => partirEndereco(a.url));
const preco = (a) => a.preco_imediato ?? a.preco_normal;
// Nestes, "sem glúten" é outro produto; numa massa de pimentão ou num chocolate em pó só diz o que já se sabia.
const COM_GLUTEN = /pao|paes|massa$|massas|massa-(integral|fresca|recheada|folhada|para)|bolach|biscoit|bolo|cereais|farinha|pizza|tosta|wafer|cerveja|lasanha|panad|croissant|muesli|granola|aveia|refeic|salgad|empad/;
const daLoja = (a, so) => (a.loja === "continente" || !a.url ? reconhecerNome(a.nome, a.setor === "congelados", so) : reconhecer(a.url, undefined, so, partes(a)));
const texto = umaVez((a) => `${a.nome} ${a.marca ?? ""} ${a.url ?? ""}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase());
const folhas = (a) => texto(a).match(/(\d) ?folhas/)?.[1];
const MINIMO = 0.35; // no mesmo produto do catálogo, abaixo disto já é outra coisa (pevides e palitos salgados)
const chave = (r) => `${r.produto_id}|${r.variante ?? ""}`;

/** Os produtos do catálogo a que um artigo pertence. */
export const grupoDe = (a) => daLoja(a).map((r) => ({ ...r, chave: chave(r) }));

// O produto do catálogo já diz que o feijão é seco, que o café é café ou que as cápsulas são cápsulas.
const JA_DITO = new Set(["seco", "liquido", "capsulas", "maquina", "congelado"]);

/**
 * { loja: { artigo, igual } } para cada uma das `lojas` pedidas. `igual`: é o mesmo artigo ou o da marca da loja; senão é só parecido.
 * Uma loja sem nada do mesmo tipo não aparece: é melhor não comparar do que comparar mal.
 */
export function parecidos(...x) {
  const passos = parecidosAosPoucos(...x);
  for (;;) { const p = passos.next(); if (p.done) return p.value; }
}
/** O mesmo em passos curtos, para quem tem de deixar os botões responder pelo meio. */
export function* parecidosAosPoucos(artigo, artigos, { lojas, fora = new Set() }) {
  const la = artigos.filter((b) => b.loja !== artigo.loja && lojas.includes(b.loja) && !b.esgotado && preco(b) > 0 && !fora.has(`${b.loja}|${b.id}`));
  let n = 0;
  // Primeiro separam-se os poucos que podem ser o mesmo; só esses se comparam a sério.
  const [iguais, daMarca] = [[], []];
  const propria = eDaLoja(artigo);
  for (const b of la) {
    if (++n % 50 === 0) yield;
    if (diferencas(artigo, b)) iguais.push(b);
    if (propria && grauDe(artigo, b)) daMarca.push(b);
  }
  const certos = { ...mesmoArtigo(artigo, iguais), ...marcaIgual(artigo, daMarca) };
  yield;
  const r = Object.fromEntries(Object.entries(certos).map(([l, a]) => [l, { artigo: a, igual: true }]));
  const faltam = new Set(lojas.filter((l) => !r[l]));
  const grupo = grupoDe(artigo);
  const meu = medidas(artigo);
  const medida = MEDIDAS.find((m) => meu[m]);
  if (!faltam.size || !grupo.length || !medida) return r;
  const so = new Set(grupo.map((g) => g.produto_id));
  const chaves = new Set(grupo.map((g) => g.chave));
  const comGluten = grupo.some((g) => COM_GLUTEN.test(g.produto_id));
  const doNome = new Set(grupo.flatMap((g) => g.produto_id.split("-").map(raiz)));
  const deBebe = grupo.some((g) => /fralda|toalhit|bebe/.test(g.produto_id));
  const minhasFolhas = folhas(artigo);
  const ignora = (t) => JA_DITO.has(t) || (deBebe && t === "bebe") || doNome.has(t) || (!comGluten && t === "sem gluten");
  const conteudo = (a, v) => (a.a_peso ? null : preco(a) / v);
  const tenho = conteudo(artigo, meu[medida]);
  const por = {};
  for (const b of la) {
    if (++n % 50 === 0) yield;
    if (!faltam.has(b.loja)) continue;
    const valor = medidas(b)[medida];
    if (!valor) continue;
    const c = conteudo(b, valor);
    const vezes = tenho && c ? Math.max(c / tenho, tenho / c) : 1;
    if (vezes > 5 || Math.max(valor / meu[medida], meu[medida] / valor) > 4 || !daLoja(b, so).some((g) => chaves.has(chave(g)))) continue;
    (por[b.loja] ??= []).push({ b, valor, grau: parecenca(artigo, b, { ignora, mesmoProduto: true }) - (vezes > 2.05 ? 0.2 : 0) - (minhasFolhas && folhas(b) && folhas(b) !== minhasFolhas ? 0.25 : 0) });
  }
  for (const [l, lista] of Object.entries(por)) {
    const melhor = Math.max(...lista.map((x) => x.grau));
    if (melhor < MINIMO) continue;
    r[l] = { artigo: lista.filter((x) => x.grau >= melhor - 0.2).reduce((x, y) => (y.valor < x.valor ? y : x)).b, igual: false };
  }
  return r;
}

/**
 * Preços só para comparar, para as lojas que não têm o artigo de um produto criado pela pessoa: [{ ...oferta, parecido: true }].
 * Vão à parte (`db.parecidas`): nunca entram na compra sem a pessoa dizer que servem.
 */
export function ofertasParecidas(...x) {
  const passos = ofertasParecidasAosPoucos(...x);
  for (;;) { const p = passos.next(); if (p.done) return p.value; }
}
export function* ofertasParecidasAosPoucos(p, base, artigos, lojas, hoje) {
  const r = yield* parecidosAosPoucos(base, artigos, { lojas, fora: new Set(p.artigos_fora ?? []) });
  return Object.values(r).map(({ artigo: a }) => {
    const embalagem = { ...comPolpa(a) };
    if (p.metrica === "un" && !a.a_peso) embalagem.unidades ??= 1;
    return { id: `auto-${a.loja}-${a.id}-${p.id}`, loja: a.loja, produto_id: p.id, variante: base.variante ?? null, marca: a.marca ?? "", nome: a.nome, data: a.lido ?? hoje, preco_normal: a.preco_normal, preco_imediato: a.preco_imediato ?? null,
      retorno_cartao: 0, embalagem, a_peso: !!a.a_peso, promocao_quantidade: null, esgotado: false, patrocinado: false, url: a.url, imagem: a.imagem ?? null, automatico: true, parecido: true };
  });
}
