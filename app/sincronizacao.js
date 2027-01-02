// Tradução entre o estado da app e os documentos do Firestore. Sem rede: só dados.
// Cada produto, preço, cupão ou artigo é um documento, para duas pessoas poderem editar ao mesmo tempo.
import { chaveProduto } from "../motor/index.js";

export const COLECOES = ["config", "produtos", "perfis", "cupoes", "cartoes", "movimentos", "ofertas", "historico", "listas", "codigos", "faturas", "lista", "riscados"];
const CONFIG = ["categorias", "lojas", "definicoes"];
const cod = encodeURIComponent; // os ids do Firestore não aceitam "/"
const canonico = (v) => JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x)
  ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
export const iguais = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b) || canonico(a) === canonico(b);
const chaveRegisto = (h) => `${h.oferta_id}_${h.data}`;

/** Estado -> { coleção: Map(id -> documento) }. No histórico o id é "produto/registo". */
export function fatias({ db, lista, riscados }) {
  const porId = (l) => new Map(l.map((x) => [cod(x.id), x]));
  return {
    config: new Map(CONFIG.map((k) => [k, { valor: db[k] }])),
    produtos: porId(db.produtos), perfis: porId(db.perfis), cupoes: porId(db.cupoes), ofertas: porId(db.ofertas),
    cartoes: porId(db.cartoes), movimentos: porId(db.movimentos), listas: porId(db.listas), codigos: porId(db.codigos), faturas: porId(db.faturas),
    historico: new Map(db.historico.map((h) => [`${cod(h.produto_id)}/${chaveRegisto(h)}`, h])),
    lista: new Map(lista.map((i) => [cod(chaveProduto(i.produto_id, i.variante)), i])),
    riscados: new Map(Object.entries(riscados).map(([k, n]) => [cod(k), { chave: k, ...(n > 0 && n !== true && { n }) }])),
  };
}

/**
 * Campos que mudaram num documento com muitas escolhas. Só esses são enviados: se um telemóvel mudar a loja de um
 * produto e o outro o puser nos favoritos, ficam as duas coisas.
 */
function camposMudados(c, id, a, b) {
  const nas = (x, y) => [...new Set([...Object.keys(x), ...Object.keys(y)])].filter((k) => !iguais(x[k], y[k]));
  if (c === "produtos" || c === "perfis") return nas(a, b);
  if (c === "lista") {
    const k = nas(a, b);
    // "2 packs": o número e a unidade só fazem sentido juntos.
    return k.includes("quantidade") || k.includes("unidade") ? [...new Set([...k, "quantidade", "unidade"])] : k;
  }
  if (c === "config" && id === "definicoes") return nas(a.valor, b.valor).map((k) => `valor.${k}`);
  return null;
}
/** Alterações entre dois estados: [{ c: coleção, id, d: documento ou null para apagar, campos: só estes }]. */
export function diferencas(antes, depois) {
  const a = fatias(antes);
  const b = fatias(depois);
  return COLECOES.flatMap((c) => [
    ...[...b[c]].filter(([id, d]) => !a[c].has(id) || !iguais(a[c].get(id), d)).map(([id, d]) => {
      const campos = a[c].has(id) ? camposMudados(c, id, a[c].get(id), d) : null;
      return campos ? { c, id, d, campos } : { c, id, d };
    }),
    ...[...a[c].keys()].filter((id) => !b[c].has(id)).map((id) => ({ c, id, d: null })),
  ]);
}

export const vazio = () => Object.fromEntries(COLECOES.map((c) => [c, new Map()]));
/** Só os campos indicados de `d` (por cima de `base`); os que já não existem ficam com `apagado`. */
export function parcial(d, campos, apagado, base = {}) {
  const r = { ...base };
  for (const c of campos) {
    const [k, sub] = c.split(".");
    if (sub) r[k] = { ...r[k], [sub]: d[k][sub] === undefined ? apagado : d[k][sub] };
    else r[k] = d[k] === undefined ? apagado : d[k];
  }
  return r;
}
export function aplicarOps(remoto, ops) {
  for (const { c, id, d, campos } of ops) {
    if (!d) remoto[c].delete(id);
    else remoto[c].set(id, campos && remoto[c].has(id) ? parcial(d, campos, undefined, remoto[c].get(id)) : d);
  }
}
/** O servidor já tem uma casa completa? (as definições são o último documento a ser enviado) */
export const temDados = (remoto) => CONFIG.every((k) => remoto.config.has(k));

/** Documentos -> estado, mantendo a ordem que os artigos já tinham neste aparelho. */
export function paraEstado(remoto, local) {
  const ordenar = (c, antigos) => {
    // Sem nome: a outra pessoa apagou-o enquanto aqui se mudava um campo.
    const m = new Map([...remoto[c]].filter(([, x]) => !["produtos", "perfis"].includes(c) || x.nome));
    const l = [];
    for (const x of antigos) if (m.has(cod(x.id))) { l.push(m.get(cod(x.id))); m.delete(cod(x.id)); }
    return [...l, ...m.values()];
  };
  const { db } = local;
  return {
    versao: 1,
    db: { versao: db.versao, ...Object.fromEntries(CONFIG.map((k) => [k, remoto.config.get(k).valor])),
      produtos: ordenar("produtos", db.produtos), perfis: ordenar("perfis", db.perfis), cupoes: ordenar("cupoes", db.cupoes),
      cartoes: ordenar("cartoes", db.cartoes), movimentos: ordenar("movimentos", db.movimentos), listas: ordenar("listas", db.listas), codigos: ordenar("codigos", db.codigos), faturas: ordenar("faturas", db.faturas),
      ofertas: ordenar("ofertas", db.ofertas), historico: [...remoto.historico.values()] },
    lista: [...remoto.lista.values()].filter((i) => i.produto_id), // sem produto: o outro retirou-o enquanto aqui se mudava um campo
    riscados: Object.fromEntries([...remoto.riscados.values()].map((r) => [r.chave, r.n ?? true])),
  };
}

/**
 * Primeira ligação de um aparelho que já tinha dados: junta o que falta no servidor e as escolhas feitas aqui
 * (loja, marca, favoritos, promoções…) que ninguém fez ainda no servidor. Em conflito ganha o servidor, e o que a outra pessoa apagou do catálogo inicial não volta a aparecer.
 */
export function fundir(local, remoto, semente) {
  const l = fatias(local);
  const usados = new Set([...local.db.ofertas, ...local.lista].map((x) => cod(x.produto_id)));
  const iniciais = { produtos: new Set(semente.produtos.map((p) => cod(p.id))), perfis: new Set(semente.perfis.map((p) => cod(p.id))) };
  const ops = [];
  // Escolhas em documentos que já existem: valem se aqui mudaram e no servidor continuam como no catálogo inicial.
  const inicial = (k, id) => semente[k].find((x) => cod(x.id) === id) ?? {};
  const igual = (a, b) => iguais(a ?? null, b ?? null) || (Array.isArray(a ?? b) && !(a ?? []).length && !(b ?? []).length);
  const daqui = (a, r, base) => Object.keys(a).filter((k) => !igual(a[k], r[k]) && !igual(a[k], base[k]) && igual(r[k], base[k]));
  for (const [id, d] of l.produtos) {
    const r = remoto.produtos.get(id);
    const campos = r ? daqui(d, r, inicial("produtos", id)) : [];
    if (campos.length) ops.push({ c: "produtos", id, d, campos });
  }
  // As promoções e a forma de pagamento de uma loja dependem umas das outras: vão todas juntas ou nenhuma.
  for (const [id, d] of l.perfis) {
    const r = remoto.perfis.get(id);
    if (r && !iguais(d, r) && iguais(r, inicial("perfis", id))) ops.push({ c: "perfis", id, d });
  }
  const aqui = local.db.definicoes;
  const la = remoto.config.get("definicoes").valor;
  const lojas = Object.fromEntries(Object.entries(la.lojas ?? {}).map(([k, r]) => {
    const a = aqui.lojas?.[k] ?? {};
    return [k, { ...r, ...Object.fromEntries(daqui(a, r, { taxa_entrega: 0, teto_compras: null, teto_rigido: false }).map((x) => [x, a[x]])) }];
  }));
  if (!iguais(lojas, la.lojas ?? {})) ops.push({ c: "config", id: "definicoes", d: { valor: { ...la, lojas } }, campos: ["valor.lojas"] });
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
