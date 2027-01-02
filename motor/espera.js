import { cent, numeroPt } from "./util.js";
import { escolherVencedor } from "./ofertas.js";
import { podeNaLoja } from "./escolhas.js";

const DIAS_PRECO = 7; // um preço visto há mais tempo já não diz se há promoção hoje
export const emPromocao = (o) => (o.preco_imediato != null && cent(o.preco_imediato) < cent(o.preco_normal)) || o.retorno_cartao > 0 || !!o.promocao_quantidade;

/** Promoção que o Continente disse ter, trazida hoje pela pessoa. O preço antigo pode ser só o recomendado: não entra nas contas. */
export const promocaoDoSite = (o, hoje) => o.antes > (o.preco_imediato ?? o.preco_normal) && o.data === hoje;

/**
 * Promoções de hoje para um produto à espera, a melhor de cada loja, da mais barata para a mais cara.
 * `mais_barato`: artigo sem promoção que, mesmo assim, fica mais barato (contra as falsas pechinchas).
 */
export function promocoesDe(db, item, { hoje }) {
  const produto = db.produtos.find((p) => p.id === item.produto_id);
  const limite = new Date(Date.parse(`${hoje}T12:00:00Z`) - DIAS_PRECO * 864e5).toISOString().slice(0, 10);
  const ofertas = db.ofertas.filter((o) => o.produto_id === item.produto_id && o.data >= limite && podeNaLoja(item, produto, o.loja));
  const comPromocao = (o) => emPromocao(o) || promocaoDoSite(o, hoje);
  const melhor = (lista) => escolherVencedor(item, produto, lista);
  const promocoes = db.lojas.flatMap((l) => {
    const v = melhor(ofertas.filter((o) => o.loja === l.id && comPromocao(o)));
    return v ? [{ loja: l.id, oferta: v.oferta, metrica: v.metrica, por_medida: v.preco_comparacao }] : [];
  }).sort((a, b) => a.por_medida - b.por_medida);
  if (!promocoes.length) return { promocoes, mais_barato: null };
  const geral = melhor(ofertas.filter((o) => !comPromocao(o)));
  const [p] = promocoes;
  return { promocoes, mais_barato: geral && geral.metrica === p.metrica && geral.preco_comparacao < p.por_medida * 0.995
    ? { loja: geral.oferta.loja, oferta: geral.oferta, metrica: geral.metrica, por_medida: geral.preco_comparacao } : null };
}

/** Dias que faltam até a pessoa precisar mesmo de comprar; null se não indicou data. */
export const diasAte = (ate, hoje) => (ate ? Math.round((Date.parse(ate) - Date.parse(hoje)) / 864e5) : null);
export const QUASE = 3;
/** A loja e a marca escolhidas só para esta vez. */
export const destaVez = ({ so_lojas, so_marca } = {}) => ({ ...(so_lojas !== undefined && { so_lojas }), ...(so_marca !== undefined && { so_marca }) });
export const itemDeEspera = (p) => ({ produto_id: p.id, quantidade: p.espera.quantidade, unidade: p.espera.unidade,
  variante: p.variantes.includes(p.espera.variante) ? p.espera.variante : p.variante_padrao ?? null, ...destaVez(p.espera) });

/** Avisos para os produtos à espera. `chave` muda se a promoção ou o preço mudarem, para não repetir o mesmo aviso. */
export function avisosDeEspera(db, { hoje }) {
  const eur = (n) => `${numeroPt(n)} €`;
  return db.produtos.filter((p) => p.espera && !p.espera.comprado).flatMap((p) => {
    const item = itemDeEspera(p);
    const nome = item.variante ? `${p.nome} (${item.variante})` : p.nome;
    const [promo] = promocoesDe(db, item, { hoje }).promocoes;
    const falta = diasAte(p.espera.ate, hoje);
    const lista = [];
    if (promo) {
      const { oferta: o } = promo;
      const agora = o.preco_imediato ?? o.preco_normal;
      lista.push({ chave: `${p.id}|${o.id}|${agora}`, produto_id: p.id, titulo: `${nome} em promoção`,
        texto: `${db.lojas.find((l) => l.id === promo.loja).nome}: ${eur(agora)}${agora < o.preco_normal ? ` em vez de ${eur(o.preco_normal)}` : o.antes > agora ? ` (antes ${eur(o.antes)}, diz a loja)` : ""}. ${o.nome || o.marca || ""}`.trim() });
    } else if (falta != null && falta <= QUASE) {
      lista.push({ chave: `${p.id}|acaba|${p.espera.ate}`, produto_id: p.id, titulo: `${nome} está quase a acabar`, texto: "Ainda não há promoção. Se precisares, põe na lista." });
    }
    return lista;
  });
}
