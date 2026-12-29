// Tradução entre o estado da app e os documentos do Firestore. Sem rede: só dados.
// Cada produto, preço, cupão ou artigo é um documento, para duas pessoas poderem editar ao mesmo tempo.
import { chaveProduto } from "../motor/index.js";

export const COLECOES = ["config", "produtos", "perfis", "cupoes", "cartoes", "movimentos", "ofertas", "historico", "listas", "lista", "riscados"];
const CONFIG = ["categorias", "lojas", "definicoes"];
const cod = encodeURIComponent; // os ids do Firestore não aceitam "/"
const canonico = (v) => JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x)
  ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
export const iguais = (a, b) => a === b || canonico(a) === canonico(b);
const chaveRegisto = (h) => `${h.oferta_id}_${h.data}`;

/** Estado -> { coleção: Map(id -> documento) }. No histórico o id é "produto/registo". */
export function fatias({ db, lista, riscados }) {
  const porId = (l) => new Map(l.map((x) => [cod(x.id), x]));
  return {
    config: new Map(CONFIG.map((k) => [k, { valor: db[k] }])),
    produtos: porId(db.produtos), perfis: porId(db.perfis), cupoes: porId(db.cupoes), ofertas: porId(db.ofertas),
    cartoes: porId(db.cartoes), movimentos: porId(db.movimentos), listas: porId(db.listas),
    historico: new Map(db.historico.map((h) => [`${cod(h.produto_id)}/${chaveRegisto(h)}`, h])),
    lista: new Map(lista.map((i) => [cod(chaveProduto(i.produto_id, i.variante)), i])),
    riscados: new Map(Object.keys(riscados).map((k) => [cod(k), { chave: k }])),
  };
}

/** Alterações entre dois estados: [{ c: coleção, id, d: documento ou null para apagar }]. */
export function diferencas(antes, depois) {
  const a = fatias(antes);
  const b = fatias(depois);
  return COLECOES.flatMap((c) => [
    ...[...b[c]].filter(([id, d]) => !a[c].has(id) || !iguais(a[c].get(id), d)).map(([id, d]) => ({ c, id, d })),
    ...[...a[c].keys()].filter((id) => !b[c].has(id)).map((id) => ({ c, id, d: null })),
  ]);
}

export const vazio = () => Object.fromEntries(COLECOES.map((c) => [c, new Map()]));
export function aplicarOps(remoto, ops) {
  for (const { c, id, d } of ops) if (d) remoto[c].set(id, d); else remoto[c].delete(id);
}
/** O servidor já tem uma casa completa? (as definições são o último documento a ser enviado) */
export const temDados = (remoto) => CONFIG.every((k) => remoto.config.has(k));

/** Documentos -> estado, mantendo a ordem que os artigos já tinham neste aparelho. */
export function paraEstado(remoto, local) {
  const ordenar = (c, antigos) => {
    const m = new Map(remoto[c]);
    const l = [];
    for (const x of antigos) if (m.has(cod(x.id))) { l.push(m.get(cod(x.id))); m.delete(cod(x.id)); }
    return [...l, ...m.values()];
  };
  const { db } = local;
  return {
    versao: 1,
    db: { versao: db.versao, ...Object.fromEntries(CONFIG.map((k) => [k, remoto.config.get(k).valor])),
      produtos: ordenar("produtos", db.produtos), perfis: ordenar("perfis", db.perfis), cupoes: ordenar("cupoes", db.cupoes),
      cartoes: ordenar("cartoes", db.cartoes), movimentos: ordenar("movimentos", db.movimentos), listas: ordenar("listas", db.listas),
      ofertas: ordenar("ofertas", db.ofertas), historico: [...remoto.historico.values()] },
    lista: [...remoto.lista.values()],
    riscados: Object.fromEntries([...remoto.riscados.values()].map((r) => [r.chave, true])),
  };
}

/**
 * Primeira ligação de um aparelho que já tinha dados: junta o que falta no servidor. Em conflito
 * ganha o servidor, e o que a outra pessoa apagou do catálogo inicial não volta a aparecer.
 */
export function fundir(local, remoto, semente) {
  const l = fatias(local);
  const usados = new Set([...local.db.ofertas, ...local.lista].map((x) => cod(x.produto_id)));
  const iniciais = { produtos: new Set(semente.produtos.map((p) => cod(p.id))), perfis: new Set(semente.perfis.map((p) => cod(p.id))) };
  const ops = [];
  for (const c of COLECOES.filter((x) => x !== "config" && x !== "riscados")) {
    for (const [id, d] of l[c]) {
      if (remoto[c].has(id) || (iniciais[c]?.has(id) && !(c === "produtos" && usados.has(id)))) continue;
      if (c === "historico" && !remoto.produtos.has(cod(d.produto_id)) && !usados.has(cod(d.produto_id))) continue;
      ops.push({ c, id, d });
    }
  }
  const categorias = remoto.config.get("categorias").valor;
  const falta = new Set(ops.filter((o) => o.c === "produtos").map((o) => o.d.categoria).filter((k) => !categorias.some((x) => x.id === k)));
  if (falta.size) {
    const novas = local.db.categorias.filter((x) => falta.has(x.id)).map((x, i) => ({ ...x, corredor: categorias.length + i + 1 }));
    ops.unshift({ c: "config", id: "categorias", d: { valor: [...categorias, ...novas] } });
  }
  return ops;
}
