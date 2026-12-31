// Um código de barras que a app não conhece: se for de marca própria, de que supermercado é e que artigo dessa loja será.
import { eMarcaPropria } from "./escolhas.js";
import { aguaLisa, palavras, raiz } from "./procura.js";

/** Começo dos códigos de marca própria. Vistos nos códigos do Auchan (31/12/2026) e em produtos das outras duas lojas na Open Food Facts. */
const COMECOS = { 3596710: "auchan", 3245678: "auchan", 3245677: "auchan", 3665257: "auchan", 5601002: "auchan", 5601009: "pingo-doce", 5601312: "continente" };

/** Loja da marca própria, ou null. `f`: { nome, marcas } da Open Food Facts (pode ser null). */
export function lojaDaMarcaPropria(codigo, f, lojas) {
  const pelaMarca = lojas.find((loja) => (f?.marcas ?? []).some((marca) => eMarcaPropria({ loja, marca })));
  if (pelaMarca) return pelaMarca;
  // Com outra marca escrita, o começo do código não chega para dizer que é da loja.
  const loja = f?.marcas?.length ? null : COMECOS[/^\d{13}$/.test(codigo) ? codigo.slice(0, 7) : ""];
  return lojas.includes(loja) ? loja : null;
}

// "240 g (390 g)": o escorrido e o total. Serve qualquer um.
const pesos = (e) => [e?.volume_l, e?.peso_kg, e?.peso_escorrido_kg].filter((x) => x > 0);
const pesosNoTexto = (t) => [...String(t ?? "").matchAll(/(?:(\d+)\s*[x×*]\s*)?(\d+(?:[.,]\d+)?)\s*(kg|gr?|cl|ml|lt?)\b/gi)]
  .map(([, n, x, u]) => ((Number(n) || 1) * Number(x.replace(",", "."))) / ({ g: 1000, gr: 1000, ml: 1000, cl: 100 }[u.toLowerCase()] ?? 1));
/** O mesmo tamanho (até 5% de diferença): true, false, ou null se algum não o disser. */
function mesmoTamanho(texto, e) {
  const [x, y] = [pesosNoTexto(texto), pesos(e)];
  return x.length && y.length ? x.some((a) => y.some((b) => Math.abs(a / b - 1) <= 0.05)) : null;
}
const nucleo = (nome) => [...new Set(palavras(String(aguaLisa(nome) ?? nome).replace(/\bmulti[- ]/gi, "multi").replace(/\b(pingo doce|continente|auchan|embalad[oa]s?)\b/gi, " ")).filter((p) => !/\d/.test(p)).map(raiz))];
const igual = (a, b) => a === b || (a.length > 2 && b.startsWith(a)) || (b.length > 2 && a.startsWith(b));
/** Parte das palavras que os dois nomes têm em comum, entre 0 e 1. */
function semelhanca(x, y) {
  const iguais = x.filter((a) => y.some((b) => igual(a, b))).length;
  return x.length && y.length ? (2 * iguais) / (x.length + y.length) : 0;
}
/**
 * Artigos de marca própria da loja que podem ser este, do mais para o menos provável.
 * Com outro tamanho não é o mesmo artigo: a imagem e o preço seriam errados. `f`: { nome, tamanho }.
 */
export function artigosDoCodigo(f, loja, artigos, max = 6) {
  if (!f?.nome) return [];
  const este = nucleo(f.nome);
  const servem = artigos.filter((a) => a.loja === loja && eMarcaPropria(a) && mesmoTamanho(f.tamanho, a.embalagem) !== false)
    .map((a) => ({ a, grau: semelhanca(este, nucleo(a.nome)) })).filter((x) => x.grau >= 0.5).sort((x, y) => y.grau - x.grau);
  return servem.filter((x) => x.grau >= servem[0].grau - 0.2).slice(0, max).map((x) => x.a);
}
