// Pedir em packs: "2 packs de 6 × 1 L". A unidade guarda quantos traz o pack, a medida de cada um e a métrica: "pack:6:1:L".
// Converte-se sempre em litros, kg ou unidades, por isso 2 packs de 6 comparam-se com 3 packs de 4 ou com 12 soltos.
const CAMPO = { L: "volume_l", kg: "peso_kg", un: "unidades", rolo: "rolos" };
const arred = (x) => Math.round(x * 1e4) / 1e4;
const FOLGA = 0.2; // um iogurte de 120 g serve por um de 125 g; uma lata de 33 cl não serve por 1 L

export const unidadePack = (n, cada, metrica) => `pack:${n}:${cada}:${metrica}`;
/** { n, cada, metrica, total } ou null se não for um pack. */
export function lerPack(unidade) {
  const m = /^pack:(\d+):([\d.]+):(L|kg|un|rolo)$/.exec(unidade ?? "");
  const n = Number(m?.[1]);
  const cada = Number(m?.[2]);
  return n > 1 && cada > 0 ? { n, cada, metrica: m[3], total: arred(n * cada) } : null;
}
/** A unidade serve para este produto? */
export const unidadeValida = (unidade, metrica) => unidade === "emb" || unidade === metrica || lerPack(unidade)?.metrica === metrica;
/** Quantidade pedida na métrica do produto (2 packs de 6 × 1 L → 12), ou null se for em embalagens. */
export function emMetrica({ quantidade, unidade }) {
  return unidade === "emb" ? null : arred(quantidade * (lerPack(unidade)?.total ?? 1));
}

/** O pack que esta embalagem é, ou null se vier só um. */
export function packDaOferta({ embalagem: e, a_peso }, metrica) {
  if (a_peso || !e || !CAMPO[metrica]) return null;
  const total = e[CAMPO[metrica]];
  if (metrica === "un" || metrica === "rolo") return total > 1 ? { n: total, cada: 1 } : null;
  const cada = arred(total / e.unidades);
  // Fatias, saquetas ou douradinhos dentro da mesma embalagem não são um pack.
  return total > 0 && Number.isInteger(e.unidades) && e.unidades > 1 && e.unidades <= 24 && cada >= (metrica === "L" ? 0.09 : 0.06) && cada <= 5 ? { n: e.unidades, cada } : null;
}
/** Cada garrafa, pacote ou copo tem o tamanho pedido? Soltos também servem. */
export function servePack(unidade, { embalagem: e }) {
  const p = lerPack(unidade);
  if (!p || p.metrica === "un" || p.metrica === "rolo") return true;
  const cada = e?.[CAMPO[p.metrica]] / (e?.unidades || 1);
  return Math.abs(cada / p.cada - 1) <= FOLGA;
}
/** Packs que existem à venda, os mais comuns primeiro; tamanhos quase iguais (120 g e 125 g) contam como um só. */
export function packsDe(ofertas, metrica, max = 5) {
  const grupos = [];
  for (const o of ofertas) {
    const p = packDaOferta(o, metrica);
    if (!p) continue;
    const g = grupos.find((x) => x.n === p.n && Math.abs(x.cada / p.cada - 1) <= 0.1);
    if (g) g.vezes++; else grupos.push({ ...p, vezes: 1 });
  }
  return grupos.sort((a, b) => b.vezes - a.vezes || a.n - b.n).slice(0, max).map((g) => unidadePack(g.n, g.cada, metrica));
}

/**
 * O pack e a unidade têm códigos de barras diferentes. Quantos artigos destes (`oferta`) traz a embalagem confirmada para um
 * código: 6 se o código é do pack de 6 e a loja só tem o pacote solto, 1 se é igual, 0 se não é a mesma, null se não dá para comparar.
 */
export function vezesNoCodigo(doCodigo, oferta) {
  const k = ["volume_l", "peso_kg", "rolos", "doses", "unidades"].find((x) => doCodigo?.[x] > 0 && oferta?.[x] > 0);
  if (!k) return null;
  const r = doCodigo[k] / oferta[k];
  const n = Math.round(r);
  if (n < 1 || Math.abs(r / n - 1) > 0.05) return 0;
  // Uma garrafa de 2 L não são duas de 1 L.
  return n === 1 || (/_/.test(k) && doCodigo.unidades === n * (oferta.unidades || 1)) ? n : 0;
}
