class Seguro { constructor(t) { this.t = t; } toString() { return this.t; } }
const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const parte = (v) => (v == null || v === false || v === true ? ""
  : Array.isArray(v) ? v.map(parte).join("")
  : v instanceof Seguro ? v.t
  : String(v).replace(/[&<>"']/g, (c) => ESC[c]));
/** Template HTML que escapa automaticamente todos os valores. */
import { lerPack } from "../motor/packs.js";

export const html = (s, ...v) => new Seguro(s.reduce((t, x, i) => t + x + (i < v.length ? parte(v[i]) : ""), ""));

const fmtEuro = new Intl.NumberFormat("pt-PT", { style: "currency", currency: "EUR" });
export const euro = (n) => fmtEuro.format(n ?? 0);
export const numero = (n) => String(Math.round(n * 1000) / 1000).replace(".", ",");
/** Lê "1,99", "1.99" ou "1.234,56 €". Vazio = null; inválido = NaN. */
export function lerNumero(texto) {
  let t = String(texto ?? "").replace(/[€%\s]/g, "");
  if (!t) return null;
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
}
export const dataPt = (iso) => (iso ? iso.split("-").reverse().join("/") : "");
/** O preço já tem mais de um dia: pode ter mudado. */
export const precoVelho = (o, dia = hoje()) => !!o?.data && Date.parse(dia) - Date.parse(o.data) >= 2 * 864e5;
/** "30/12/2026 às 14:05", na hora de Lisboa. */
export const dataHora = (iso) => {
  const [d, h] = new Date(iso).toLocaleString("sv-SE", { timeZone: "Europe/Lisbon" }).split(" ");
  return `${dataPt(d)} às ${h.slice(0, 5)}`;
};
let minuto = null;
let dia = "";
/** Pergunta-se centenas de vezes por ecrã: só se faz a conta uma vez por minuto. */
export function hoje() {
  const m = Math.floor(Date.now() / 60000);
  if (m !== minuto) { minuto = m; dia = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Lisbon" }); }
  return dia;
}
export const semAcentos = (t) => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export function novoId(nome, existentes) {
  const base = semAcentos(nome).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "item";
  let id = base;
  for (let i = 2; existentes.includes(id); i++) id = `${base}-${i}`;
  return id;
}
export const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
export const medidaCurta = (n, grande, pequena, fator) => (n < 1 ? `${numero(Math.round(n * fator * 10) / 10)} ${pequena}` : `${numero(Math.round(n * 1000) / 1000)} ${grande}`);
const PEQUENAS = { g: ["kg", 1000], ml: ["L", 1000], cl: ["L", 100] };
/** Escreve-se como vem na embalagem ("400 ml"), guarda-se em kg ou litros: { valor: 0.4, unidade: "L" }. */
export function emGrande(valor, unidade) {
  const [u, por] = PEQUENAS[unidade] ?? [unidade, 1];
  return { valor: valor == null ? valor : Math.round((valor / por) * 1e5) / 1e5, unidade: u };
}
/** "6 × 25 cl", "300 g", "1,5 L" ou "" se não se souber. */
export function tamanho(e, a_peso) {
  const total = e?.volume_l ?? e?.peso_kg;
  if (a_peso || !(total > 0)) return e?.unidades > 1 ? `${e.unidades} un` : "";
  const n = e.unidades > 1 ? e.unidades : 1;
  return `${n > 1 ? `${n} × ` : ""}${e.volume_l ? medidaCurta(total / n, "L", "cl", 100) : medidaCurta(total / n, "kg", "g", 1000)}`;
}
const POR_CADA = { kg: "quilo", L: "litro", dose: "dose", rolo: "rolo", m: "metro", un: "unidade" };
const porCada = (v) => (v < 1 ? `${v.toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 3 })} €` : euro(v));
/** `porqueGanha` por palavras: custa mais, mas traz mais e cada litro sai mais barato. */
/** "600 g", "3,5 L", "48 doses". */
export const quanto = (v, m) => (m === "kg" && v < 1 ? `${Math.round(v * 1000)} g` : m === "L" && v < 1 ? `${Math.round(v * 100)} cl` : `${numero(v)} ${NOME_UNIDADE[m]}`);
export function textoPorque(j, nome) {
  if (j.fica) return `Porquê o ${nome(j.loja)}? Na etiqueta custa ${euro(j.total)}, e no ${nome(j.outra.loja)} ${euro(j.outra.total)}, mas com o desconto deste artigo (cupão ou saldo em cartão) fica a ${euro(j.fica)}.`;
  const [traz, outra] = [quanto(j.traz, j.metrica), quanto(j.outra.traz, j.metrica)];
  if (j.igual) return `No ${nome(j.loja)} pagas mais ${euro(j.mais)} porque trazes mais: ${traz} em vez de ${outra}. Por ${POR_CADA[j.metrica]} custa praticamente o mesmo (${porCada(j.cada)}).`;
  return `Porquê o ${nome(j.loja)}? Pagas mais ${euro(j.mais)} do que no ${nome(j.outra.loja)}, mas trazes ${traz} em vez de ${outra}. Cada ${POR_CADA[j.metrica]} sai a ${porCada(j.cada)} em vez de ${porCada(j.outra.cada)}.`;
}
export const urlSegura = (u) => (/^https?:\/\//i.test(u ?? "") ? u : null);
export const nomeCompleto = (p, variante) => (variante ? `${p.nome} (${variante})` : p.nome);
/** O nome de um artigo com a marca, quando o nome não a diz ("Massa Esparguete · Continente"). */
export const descricao = (o) => [o.nome, o.marca && !semAcentos(o.nome ?? "").includes(semAcentos(o.marca)) ? o.marca : ""].filter(Boolean).join(" · ");
export const NOME_UNIDADE = { kg: "kg", L: "L", dose: "doses", rolo: "rolos", m: "m", un: "un", emb: "embalagens" };
/** Nome da unidade para mostrar: "L", "embalagens", "packs de 6 × 1 L", "packs de 12". */
export function nomeUnidade(u, n = 2) {
  const p = lerPack(u);
  if (!p) return u === "emb" && n === 1 ? "embalagem" : NOME_UNIDADE[u];
  const cada = p.metrica === "L" ? ` × ${medidaCurta(p.cada, "L", "cl", 100)}` : p.metrica === "kg" ? ` × ${medidaCurta(p.cada, "kg", "g", 1000)}` : "";
  return `${n === 1 ? "pack" : "packs"} de ${p.n}${cada}`;
}
