// De que máquina é cada cápsula de café (pedido em 02/01/2027): uma cápsula de outra máquina não serve. Nunca se adivinha:
// sem a máquina escrita no nome, no corredor ou na marca, fica em "outras máquinas". A Dolce Gusto Neo não é a Dolce Gusto.
const NO_NOME = [["pastilhas", /pastilh|senseo/], ["neo", /(^|-)neo(-|$)/], ["dolce-gusto", /dolce-gusto|(^|-)n?dg(-|$)/], ["delta-q", /(^|-)delta-?q(-|$)|(^|-)dq(-|$)|bellissimo|(^|-)ginga(-|$)/], ["nespresso", /nespresso|(^|-)(nsp|nps)(-|$)/], ["tassimo", /tassimo/]];
const NO_CORREDOR = [["neo", /neo-dolce-gusto/], ["dolce-gusto", /dolce-gusto/], ["delta-q", /delta-q/], ["nespresso", /nespresso/]];
const procura = (l, t) => l.find(([, r]) => r.test(t))?.[0];
/** `nome` e `corredor` como no endereço: sem acentos e com "-". */
export const maquinaDe = (nome, corredor) => procura(NO_NOME, nome) ?? procura(NO_CORREDOR, corredor ?? "") ?? (/(^|-)l-?or(-|$)/.test(nome) ? "nespresso" : "");

/** O produto do catálogo para cada máquina. */
const CAFE = { nespresso: "capsulas-nespresso", "dolce-gusto": "capsulas-dolce-gusto", neo: "capsulas-dolce-gusto-neo", "delta-q": "capsulas-delta-q", tassimo: "capsulas-tassimo", pastilhas: "pastilhas-de-cafe" };
const OUTRAS = { nespresso: "outras-capsulas-nespresso", "dolce-gusto": "outras-capsulas-dolce-gusto", neo: "outras-capsulas-dolce-gusto-neo", "delta-q": "outras-capsulas-delta-q" };
const POR_MAQUINA = { "cafe-em-capsulas": CAFE, "capsulas-de-outras-bebidas": OUTRAS };
const DE_QUE = new Map(Object.values(POR_MAQUINA).flatMap((m) => Object.entries(m).map(([k, id]) => [id, k])));
/** Este produto do catálogo serve para este artigo? Só conta nas cápsulas. */
export function daMaquina(id, nome, corredor) {
  if (!DE_QUE.has(id) && !POR_MAQUINA[id]) return true;
  const m = maquinaDe(nome, corredor);
  return DE_QUE.has(id) ? DE_QUE.get(id) === m : !POR_MAQUINA[id][m];
}

const limpo = (t) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const feitas = new WeakMap();
/** A máquina de um artigo de uma loja; null se não for uma cápsula nem uma pastilha de café. */
function doArtigo(a) {
  if (!feitas.has(a)) {
    const nome = limpo(a.nome).replace(/[^a-z0-9]+/g, "-");
    const caps = /^((conjunto|cafes?)-.*)?(capsulas?|pastilhas?)-/.test(`${nome}-`) && !/roupa|loica|deterg|cabelo|prote|magnes|vitamin|corp|omega|sanit|garganta|elastic|cobertura/.test(nome) && (!/pastilha/.test(nome) || /caf|senseo/.test(nome)) && /caf|choc|cha(-|$)|leite|galao|latte|cevad|cappuc|macchi|presso|ristret|lungo|descaf|dolce|delta|tassimo|nesquik/.test(nome);
    feitas.set(a, caps ? maquinaDe(`${nome}-${limpo(a.marca).replace(/[^a-z0-9]+/g, "-")}`, limpo(a.url)) : null);
  }
  return feitas.get(a);
}
/** Duas cápsulas só se comparam se forem da mesma máquina, e com a máquina dita nas duas. */
export function mesmaMaquina(a, b) {
  const [x, y] = [doArtigo(a), doArtigo(b)];
  return x === null && y === null ? true : !!x && x === y;
}
