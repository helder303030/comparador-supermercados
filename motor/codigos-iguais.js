// Códigos de barras dos artigos do Continente, que não os mostra: um artigo de marca tem o mesmo código em todas as lojas, e o
// Auchan publica os seus. Só quando marca, tamanho e todas as palavras batem certo; as marcas próprias nunca.
import { diferencas } from "./mesmo-artigo.js";
import { palavras, raiz } from "./procura.js";

const limpo = (t) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const daMarca = (a) => palavras(limpo(a.marca)).map(raiz).filter((w) => w.length > 1);

/** `feitos`: índice dos que têm código, para se poder ir por partes sem o refazer. */
export function indiceDosCodigos(comCodigo) {
  const por = new Map();
  for (const a of comCodigo) if (a.codigo && a.marca) for (const w of new Set(daMarca(a))) { const l = por.get(w); if (l) l.push(a); else por.set(w, [a]); }
  return por;
}
/** { codigos: Map(número do artigo → código), artigos: os que têm par }. Na dúvida entre dois códigos, fica sem nenhum. */
export function codigosIguais(artigos, comCodigo, indice = indiceDosCodigos(comCodigo)) {
  const codigos = new Map();
  const certos = artigos.filter((a) => {
    if (a.a_peso) return false;
    const candidatos = new Set(daMarca(a).flatMap((w) => indice.get(w) ?? []));
    const iguais = new Set();
    for (const b of candidatos) { const d = diferencas(a, b); if (d && d.sobra === 0 && d.comuns > 0) iguais.add(b.codigo); }
    if (iguais.size !== 1) return false;
    codigos.set(a.id, [...iguais][0]);
    return true;
  });
  return { codigos, artigos: certos };
}
