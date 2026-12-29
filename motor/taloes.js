import { cent, soma } from "./util.js";

/** Retorno de um patamar para um talão com `elegivel` cêntimos. Só contam blocos completos. */
export function retornoPatamar(patamar, elegivel) {
  const limiar = cent(patamar.limiar);
  if (patamar.ativo === false || limiar <= 0) return { blocos: 0, loja: 0, combustivel: 0 };
  let blocos = Math.floor(elegivel / limiar);
  if (!patamar.repetir_a_cada_patamar) blocos = Math.min(blocos, 1);
  const loja = cent(patamar.retorno_loja);
  const combustivel = cent(patamar.retorno_combustivel);
  if (patamar.max_por_cartao != null && loja + combustivel > 0) {
    blocos = Math.min(blocos, Math.floor(cent(patamar.max_por_cartao) / (loja + combustivel)));
  }
  return { blocos, loja: blocos * loja, combustivel: blocos * combustivel };
}

/** Somas possíveis com os grupos; permite reconstruir que grupos formam cada soma. */
function somasPossiveis(valores, total) {
  const chegou = new Int32Array(total + 1).fill(-1);
  chegou[0] = -2;
  let max = 0;
  valores.forEach((v, i) => {
    if (v <= 0) return;
    max += v;
    for (let s = max; s >= v; s--) if (chegou[s] === -1 && chegou[s - v] !== -1) chegou[s] = i;
  });
  return chegou;
}

function reconstruir(chegou, valores, s) {
  const indices = new Set();
  while (s > 0) {
    indices.add(chegou[s]);
    s -= valores[chegou[s]];
  }
  return indices;
}

/**
 * Divide os grupos pelos cartões para maximizar o retorno dos patamares, e não para igualar
 * talões. Em empate usa menos talões. Exata para 2 cartões; muito próxima do ótimo para mais.
 * @param elegiveis cêntimos elegíveis de cada grupo
 * @returns lista de talões, cada um com os índices dos grupos
 */
export function dividirTaloes(elegiveis, numCartoes, patamares, usarCombustivel = true) {
  const beneficio = (e) => soma(patamares, (p) => {
    const r = retornoPatamar(p, e);
    return r.loja + (usarCombustivel ? r.combustivel : 0);
  });
  const resolver = (indices, k) => {
    const valores = indices.map((i) => elegiveis[i]);
    const total = soma(valores);
    let melhor = { valor: beneficio(total), taloes: [indices] };
    if (k <= 1 || indices.length < 2 || !patamares.length) return melhor;
    const chegou = somasPossiveis(valores, total);
    const separar = (s) => {
      const dentro = reconstruir(chegou, valores, s);
      return [indices.filter((_, i) => dentro.has(i)), indices.filter((_, i) => !dentro.has(i))];
    };
    if (k === 2) {
      let corte = 0;
      for (let s = total - 1; s > 0; s--) {
        if (chegou[s] === -1) continue;
        const v = beneficio(s) + beneficio(total - s);
        if (v > melhor.valor) {
          melhor = { valor: v, taloes: [] };
          corte = s;
        }
      }
      if (corte) melhor.taloes = separar(corte);
      return melhor;
    }
    // Mais de 2: para cada nível de bónus, gastar o mínimo no 1.º talão e resolver o resto.
    const niveis = new Map();
    for (let s = 1; s < total; s++) {
      if (chegou[s] === -1) continue;
      const b = beneficio(s);
      if (b > 0 && !niveis.has(b)) niveis.set(b, s);
    }
    for (const [b, s] of niveis) {
      const [talao, resto] = separar(s);
      const r = resolver(resto, k - 1);
      if (b + r.valor > melhor.valor) melhor = { valor: b + r.valor, taloes: [talao, ...r.taloes] };
    }
    return melhor;
  };
  return resolver(elegiveis.map((_, i) => i), Math.max(1, Math.floor(numCartoes || 1))).taloes;
}
