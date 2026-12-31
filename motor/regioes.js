// Preços da Madeira e dos Açores. Os sites só mostram os do continente: as promoções de lá vêm do folheto da região.
const ILHAS = ["madeira", "acores"];
export const eIlha = (regiao) => ILHAS.includes(regiao);

/** Folhetos da região que valem neste dia. */
export const folhetosDaRegiao = (folhetos, regiao, dia) => (eIlha(regiao) ? (folhetos ?? []).filter((f) => f.regiao === regiao && f.inicio <= dia && f.fim >= dia) : []);

/**
 * Artigos ou ofertas do Pingo Doce como estão na região: com o preço do folheto, se lá estiverem; os outros ficam com o preço
 * normal, porque as promoções do continente podem não existir na ilha. Junta o que só o folheto tem (`campo`: "artigos" ou "ofertas").
 */
export function naRegiao(lista, folhetos, regiao, dia, campo) {
  if (!eIlha(regiao)) return lista;
  const seus = folhetosDaRegiao(folhetos, regiao, dia);
  const precos = new Map(seus.flatMap((f) => Object.entries(f.precos)));
  const id = (x) => (campo === "artigos" ? String(x.id) : String(x.id).match(/^auto-pingo-doce-(\d+)-/)?.[1] ?? "");
  const mudados = lista.map((x) => {
    if (x.loja !== "pingo-doce" || /folheto-/.test(x.id)) return x;
    const { historia, ...resto } = x;
    if (historia?.encolheu) resto.historia = { encolheu: historia.encolheu }; // as promoções do continente não contam
    const p = precos.get(id(x));
    if (!p) return { ...resto, preco_imediato: null, preco_continente: true };
    const [antes, preco] = p;
    // Vendido à peça (alface): o folheto dá o preço ao kg, e aqui conta-se a peça.
    return x.preco_kg ? { ...resto, preco_imediato: Math.round(x.preco_normal * (preco / antes) * 100) / 100, preco_kg: preco } : { ...resto, preco_normal: antes, preco_imediato: preco, do_folheto: true };
  });
  return [...mudados, ...seus.flatMap((f) => f[campo]).map((x) => ({ ...x, do_folheto: true, ...(campo === "ofertas" && { automatico: true, data: dia }) }))];
}
