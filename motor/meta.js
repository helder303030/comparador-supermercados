// "Ainda não atingiste os 200 €": quanto falta à lista para o máximo de uma promoção por valor de compras (ex.: 15/15 com 2 cartões).
import { cupaoValido } from "./descontos.js";
import { limiteDoBonus, perfilAtivo } from "./orcamento.js";
import { cent, euros } from "./util.js";

/** Até onde vale a pena chegar com esta promoção. O Poupa Mais (cada 30 €, sem máximo) não tem meta. */
function limiteDe(perfil, p) {
  if (p.ativo === false || !(p.limiar > 0)) return 0;
  if (!p.repetir_a_cada_patamar) return p.limiar * (perfil.num_cartoes ?? 1);
  return limiteDoBonus(perfil, p) ?? (p.limiar > 30 ? p.limiar : 0);
}

/**
 * Uma por loja com promoção ligada que tenha máximo por cartão: { loja, nome, limiar, meta, tem, falta, chegou, feitos, total, tudo }.
 * `tem`: valor das compras que conta para a promoção, antes do cartão presente e dos vales. `feitos` de `total`: vezes que já se ganha.
 * Segue sempre os descontos ligados agora: promoção, número de cartões, máximo por cartão e quanto se quer gastar.
 * Junta os cupões de toda a loja com compra mínima. `falta` é 0 com `chegou: false` se a soma chega mas não enche todos os talões. `tudo`: valor com a lista toda nessa loja, se for mais.
 */
export function metasDoBonus(db, r, hoje) {
  if (!r) return [];
  return db.lojas.flatMap(({ id: loja }) => {
    const perfil = perfilAtivo(db, loja, hoje);
    const teto = db.definicoes?.lojas?.[loja]?.teto_compras;
    const inteira = r.lojas.find((l) => l.loja === loja);
    const daqui = r.recomendacao.dividir || !r.melhor_loja_unica ? r.divisao.lojas.find((l) => l.loja === loja) : r.melhor_loja_unica === loja ? inteira : null;
    const l = daqui ?? inteira;
    const tem = l?.valor_elegivel ?? 0;
    const comum = (chegou) => ({ loja, tem, chegou, no_plano: !!daqui, tudo: !chegou && daqui && inteira?.valor_elegivel > tem ? inteira.valor_elegivel : null });
    const cupoes = (db.cupoes ?? []).filter((c) => c.ambito === "loja_inteira" && c.minimo_compra > 0 && cupaoValido(c, loja, hoje)).map((c) => {
      const chegou = tem >= c.minimo_compra || !!l?.cupoes_aplicados.includes(c.id);
      return { ...comum(chegou), cupao: c, limiar: c.minimo_compra, meta: c.minimo_compra, falta: chegou ? 0 : euros(cent(c.minimo_compra) - cent(tem)), feitos: chegou ? 1 : 0, total: 1 };
    });
    const p = (perfil.camada_c?.patamares ?? []).filter((x) => limiteDe(perfil, x)).sort((a, b) => limiteDe(perfil, b) - limiteDe(perfil, a))[0];
    if (!p) return cupoes;
    const limite = limiteDe(perfil, p);
    // Quem quer gastar menos do que o máximo da promoção tem essa meta.
    const meta = teto >= p.limiar && teto < limite ? Math.floor(teto / p.limiar) * p.limiar : limite;
    const total = Math.round(meta / p.limiar);
    const feitos = Math.min(total, (l?.taloes ?? []).reduce((s, t) => s + (t.patamares.find((x) => x.id === p.id)?.blocos ?? 0), 0));
    const chegou = feitos >= total;
    return [{ ...comum(chegou), patamar: p, nome: p.nome, limiar: p.limiar, meta, falta: tem < meta ? euros(cent(meta) - cent(tem)) : 0, feitos, total }, ...cupoes];
  });
}
