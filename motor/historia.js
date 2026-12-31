// Memória dos preços de prateleira (pública, só preços): serve para apanhar promoções falsas e embalagens que encolhem.
// historia[loja|id] = [último dia em que foi visto, [dia, preço, preço "antes" ou 0, medida, conteúdo], …]; só se aponta o que muda.
import { numeroPt } from "./util.js";

const DIAS = 180;     // quanto se guarda
const DIAS_BAIXA = 21; // durante quanto tempo uma descida conta como promoção
const DIAS_PROMO = 60; // até onde se olha para trás numa promoção
const MEDIDAS = [["doses", "doses"], ["rolos", "rolos"], ["peso_kg", "kg"], ["volume_l", "L"], ["unidades", "unidades"]];
const recuar = (dia, n) => new Date(Date.parse(`${dia}T12:00:00Z`) - n * 864e5).toISOString().slice(0, 10);
const chave = (o, id) => `${o.loja}|${id}`;

function registo(a, dia) {
  const [k] = MEDIDAS.find(([m]) => a.embalagem?.[m] > 0) ?? [];
  const promo = a.preco_imediato != null && a.preco_imediato < a.preco_normal;
  return [dia, promo ? a.preco_imediato : a.preco_normal, promo ? a.preco_normal : 0, a.a_peso || !k ? "" : k, a.a_peso || !k ? 0 : a.embalagem[k]];
}
/** O preço como vem na etiqueta (por kg, se for a peso). */
const precoAgora = (o) => o.preco_kg ?? o.preco_normal;
/** Junta uma leitura à memória. Devolve a memória nova; a antiga não muda. */
export function anotar(historia, artigos, dia) {
  const nova = {};
  const limite = recuar(dia, DIAS);
  for (const [k, [visto, ...h]] of Object.entries(historia ?? {})) {
    if (visto < limite) continue;
    nova[k] = [visto, ...h.filter((_, i) => i === h.length - 1 || h[i + 1][0] >= limite)];
  }
  for (const a of artigos) {
    const r = registo(a, dia);
    if (!(r[1] > 0)) continue;
    const h = (nova[chave(a, a.id)] ?? [dia]).slice(1).filter((x) => x[0] !== dia);
    const u = h.at(-1);
    if (!u || u.slice(1).some((x, i) => x !== r[i + 1])) h.push(r);
    nova[chave(a, a.id)] = [dia, ...h];
  }
  return nova;
}

/** O que a memória diz de um artigo tal como está hoje: { promo, encolheu }, ou null se nada houver a apontar. */
export function factos(entrada, dia) {
  const h = entrada?.slice(1) ?? [];
  const [, preco, antes, k, c] = h.at(-1) ?? [];
  const r = {};
  if (antes) {
    // Último preço sem promoção que se viu mesmo na prateleira.
    const i = h.findLastIndex((x) => !x[2]);
    if (i >= 0 && h[i + 1][0] >= recuar(dia, DIAS_PROMO) && h[i][1] < antes * 0.97) r.promo = { preco: h[i][1], dia: recuar(h[i + 1][0], 1) };
  }
  // Baixou a sério há pouco tempo, mesmo que a loja não lhe chame promoção.
  const ant = h.at(-2);
  if (!antes && ant && !ant[2] && ant[3] === k && ant[4] === c && preco < ant[1] * 0.95 && h.at(-1)[0] >= recuar(dia, DIAS_BAIXA)) r.baixou = ant[1];
  if (c) {
    const maior = h.findLast((x) => x[3] === k && c < x[4] * 0.95 && c >= x[4] * 0.6);
    if (maior && (antes || preco) / c > ((maior[2] || maior[1]) / maior[4]) * 1.02) r.encolheu = { medida: k, de: maior[4], para: c, dia: h[h.indexOf(maior) + 1][0] };
  }
  return Object.keys(r).length ? r : null;
}
/** Acrescenta `historia` às ofertas lidas que tenham algo a apontar. Uma descida verdadeira passa a promoção, com o preço que a loja cobrava. */
export const comHistoria = (ofertas, historia, dia) => ofertas.map((o) => {
  const f = factos(historia[chave(o, o.id.slice(`auto-${o.loja}-`.length, -(o.produto_id.length + 1)))], dia);
  if (!f) return o;
  const { baixou, ...resto } = f;
  const h = (baixou && o.preco_imediato == null ? { preco_imediato: o.preco_normal, preco_normal: Math.round(o.preco_normal * baixou / precoAgora(o) * 100) / 100 } : {});
  return { ...o, ...h, ...(Object.keys(resto).length && { historia: resto }) };
});

const data = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const qtd = (x, m) => (m === "peso_kg" && x < 1 ? `${numeroPt(x * 1000, 0)} g` : `${String(Math.round(x * 1000) / 1000).replace(".", ",")} ${MEDIDAS.find(([k]) => k === m)[1]}`);
/** Avisos para quem compra: [{ tipo, mensagem }]. */
export function avisosDaHistoria(o) {
  const { promo, encolheu } = o.historia ?? {};
  const nome = o.nome || o.marca || "Este artigo";
  const r = [];
  if (promo && o.preco_imediato != null) {
    r.push({ tipo: "promo_falsa", mensagem: promo.preco <= o.preco_imediato * 1.005
      ? `Atenção: esta promoção não baixa o preço. ${nome} já custava ${numeroPt(promo.preco)} € a ${data(promo.dia)}, sem promoção.`
      : `Atenção: o desconto é menor do que parece. ${nome} custava ${numeroPt(promo.preco)} € a ${data(promo.dia)}, e não ${numeroPt(o.preco_normal)} €.` });
  }
  if (encolheu) r.push({ tipo: "encolheu", mensagem: `Atenção: a embalagem encolheu. ${nome} trazia ${qtd(encolheu.de, encolheu.medida)} e desde ${data(encolheu.dia)} traz ${qtd(encolheu.para, encolheu.medida)}: ficou mais caro.` });
  return r;
}
