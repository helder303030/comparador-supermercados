// Um talão antigo → artigos para a lista, com a quantidade que se trouxe. Só propõe: a pessoa confirma. Sem ecrã.
import { chaveProduto } from "../motor/index.js";
import { conteudo } from "../motor/ofertas.js";
import { afinidade, sugerirProduto } from "./leitura.js";

const CAMPO = { kg: "peso_kg", L: "volume_l", dose: "doses", rolo: "rolos", m: "metros", un: "unidades" };
const arred = (x) => Math.round(x * 1000) / 1000;
const litros = (v) => (/^\d+(?:,\d+)?L$/.test(v) ? Number(v.slice(0, -1).replace(",", ".")) : null);

/** Quanto se trouxe, na medida do produto. Sem o tamanho escrito, vale o do artigo da loja com o preço mais parecido (`ofertas`). */
export function quantidadeDoTalao(a, p, variante, ofertas = [], loja = null) {
  if (a.a_peso) return p.metrica === "kg" ? { quantidade: arred(a.quantidade), variante, certa: true } : { quantidade: p.quantidade_padrao || 1, variante, certa: false };
  const bebida = p.variantes.length > 0 && p.variantes.every(litros);
  const cada = a.embalagem.volume_l / (a.embalagem.unidades || 1);
  const mesma = bebida && cada > 0 ? p.variantes.find((v) => Math.abs(litros(v) - cada) < 0.011) : null;
  if (mesma) variante = mesma;
  const c = conteudo({ embalagem: a.embalagem }, p.metrica, p) || a.embalagem[CAMPO[p.metrica]];
  if (c > 0) return { quantidade: arred(a.quantidade * c), variante, certa: true, pelo_tamanho: !!mesma };
  const perto = ofertas.filter((o) => o.loja === loja && o.produto_id === p.id && !o.a_peso && (bebida || (o.variante ?? null) === (variante ?? null)))
    .map((o) => ({ o, longe: Math.min(...[o.preco_normal, o.preco_imediato ?? o.preco_normal].map((x) => Math.abs(x / a.preco - 1))) }))
    .filter((x) => x.longe < 0.35).sort((x, y) => x.longe - y.longe)[0]?.o;
  const dela = perto && conteudo(perto, p.metrica, p);
  if (dela > 0) return { quantidade: arred(a.quantidade * dela), variante: perto.variante ?? variante, certa: false };
  return { quantidade: p.metrica === "un" ? a.quantidade : p.quantidade_padrao || 1, variante, certa: p.metrica === "un" };
}

/**
 * [{ a, i, produto_id, variante, quantidade, unidade, certo, certa }]: `certo` se o nome não deixa dúvidas (nem quanto à variante: "massa espirais" não é esparguete), `certa` se a quantidade se leu mesmo.
 * `sabidos`: nome no talão → chave do produto, já confirmada pela pessoa num talão desta loja.
 */
export function propostas(artigos, { produtos, ofertas = [], sabidos = new Map(), loja = null }) {
  const porChave = new Map(produtos.flatMap((p) => (p.variantes.length ? p.variantes : [null]).map((v) => [chaveProduto(p.id, v), { p, v }])));
  return artigos.map((a, i) => {
    const ja = porChave.get(sabidos.get(a.nome));
    const s = ja ? null : sugerirProduto(a.nome, produtos);
    const p = ja?.p ?? produtos.find((x) => x.id === s?.produto_id);
    if (!p) return { a, i, produto_id: null, variante: null, quantidade: a.quantidade, unidade: a.a_peso ? "kg" : "un", certo: false, certa: false };
    // "OVO L SOLO": o tamanho dos ovos é uma letra só.
    const letra = p.variantes.includes("XL") && a.nome.toUpperCase().match(/\b(M\/L|XL|L|M)\b/)?.[1];
    let variante = ja ? ja.v : p.variantes.length ? s.variante ?? p.variantes[0] : null;
    if (!ja && letra && p.variantes.includes(letra)) variante = letra;
    const lida = !!letra && variante === letra;
    const q = quantidadeDoTalao(a, p, variante, ofertas, loja);
    return { a, i, produto_id: p.id, unidade: p.metrica, certo: !!ja || ((s.pelo_nome || lida || q.pelo_tamanho === true) && afinidade(a.nome, `${p.nome} ${variante ?? ""}`, p.nome) >= 0.5), ...q, variante: ja ? ja.v : q.variante };
  });
}
/** Duas linhas do mesmo produto somam-se. */
export function somarIguais(itens) {
  const m = new Map();
  for (const { produto_id, variante, quantidade, unidade } of itens) {
    const k = `${chaveProduto(produto_id, variante)}|${unidade}`;
    if (m.has(k)) m.get(k).quantidade = arred(m.get(k).quantidade + quantidade);
    else m.set(k, { produto_id, variante: variante ?? null, quantidade, unidade });
  }
  return [...m.values()];
}
