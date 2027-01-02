// Conferir uma fatura com a lista e acertar a lista por ela. Sem ecrã, para se poder testar.
import { calcularLoja, chaveProduto, comExtras, emMetrica, pesar, precoDe } from "../motor/index.js";
import { podeNaLoja } from "../motor/escolhas.js";
import { comComprados } from "./calculo.js";
import { afinidade, adivinharProduto, nomePorExtenso } from "./leitura.js";
import { nomeCompleto, uid } from "./util.js";

const CAMPO = { kg: "peso_kg", L: "volume_l", dose: "doses", rolo: "rolos", m: "metros", un: "unidades" };
const cent = (x) => Math.round(x * 100);
const mil = (x) => Math.round(x * 1000) / 1000;
const chave = (i) => chaveProduto(i.produto_id, i.variante);

/** O que se esperava pagar nesta loja: { chave, item, nome, oferta, n, valor, riscado, talao }. */
export function esperados(db, { artigos, riscados }, loja, hoje) {
  const base = { ...db, produtos: comExtras(db.produtos, artigos) };
  const itens = comComprados(artigos, riscados);
  const la = itens.filter((i) => (i.comprado_em ? i.comprado_em === loja : podeNaLoja(i, base.produtos.find((p) => p.id === i.produto_id), loja)));
  const r = calcularLoja(base, loja, la, { hoje });
  const linhas = new Map(r.linhas.map((l) => [chave(l), l]));
  return la.map((i) => {
    const l = linhas.get(chave(i));
    const p = base.produtos.find((x) => x.id === i.produto_id);
    return { chave: chave(i), item: artigos.find((x) => chave(x) === chave(i)), nome: nomeCompleto(p, i.variante), produto: p,
      oferta: l ? i.oferta ?? db.ofertas.find((o) => o.id === l.oferta_id) : null, n: l?.embalagens ?? null,
      valor: cent(r.taloes.flatMap((t) => t.artigos).filter((a) => chave(a) === chave(i)).reduce((s, a) => s + a.valor, 0)) / 100,
      riscado: !!i.comprado_em, taloes: (i.apanhados ?? []).map((a) => a.talao) };
  });
}

/** Junta cada linha da fatura ao artigo da lista. `sabidos`: nome na fatura → chave, aprendido em faturas anteriores. */
function ligar(linhas, esperado, sabidos) {
  const de = new Map(); // linha → artigo esperado
  const por = new Map(esperado.map((e) => [e.chave, e]));
  linhas.forEach((a, i) => { if (a.ligacao !== undefined) de.set(i, por.get(a.ligacao) ?? null); else if (por.has(sabidos.get(a.nome))) de.set(i, por.get(sabidos.get(a.nome))); });
  const pares = [];
  linhas.forEach((a, i) => {
    if (de.has(i)) return;
    for (const e of esperado) {
      const nome = afinidade(a.nome, [e.nome, e.oferta?.nome, e.oferta?.marca].filter(Boolean).join(" "), e.nome);
      if (!nome) continue;
      const igual = e.n ? Math.abs(a.valor / a.quantidade - e.valor / e.n) < 0.015 : false;
      const nota = nome + (igual ? 0.6 : 0);
      if (nota >= 0.6) pares.push({ i, e, nota: nota + (e.riscado ? 0.1 : 0) });
    }
  });
  const usados = new Set([...de.values()].filter(Boolean));
  for (const { i, e } of pares.sort((x, y) => y.nota - x.nota)) if (!de.has(i) && !usados.has(e)) { de.set(i, e); usados.add(e); }
  // Mais uma linha com o mesmo nome (outra embalagem do mesmo artigo).
  linhas.forEach((a, i) => { if (!de.has(i)) { const k = linhas.findIndex((b, j) => b.nome === a.nome && de.get(j)); if (k >= 0) de.set(i, de.get(k)); } });
  return de;
}

const diferencas = (g) => {
  const { e, quantidade: q, valor, aPeso } = g;
  const d = [];
  if (e.n == null) return [{ tipo: "sem_preco", fatura: valor }];
  if (aPeso) {
    const kg = e.item.real?.kg;
    if (kg == null) d.push({ tipo: "por_pesar", fatura: q });
    else if (Math.abs(kg - q) > 0.005) d.push({ tipo: "peso", lista: kg, fatura: q });
    const porKg = e.oferta.a_peso ? precoDe(e.oferta) : e.oferta.preco_kg;
    if (porKg && Math.abs(valor / q - porKg) > Math.max(0.011, 0.006 / q)) d.push({ tipo: "preco", lista: porKg, fatura: valor / q, kg: true });
  } else if (!e.oferta.a_peso) {
    if (q !== e.n) d.push({ tipo: "quantidade", lista: e.n, fatura: q });
    if (Math.abs(valor / q - e.valor / e.n) > 0.011) d.push({ tipo: "preco", lista: e.valor / e.n, fatura: valor / q });
  }
  if (!d.length && Math.abs(valor - e.valor) >= 0.015) d.push({ tipo: "valor", lista: e.valor, fatura: valor });
  return d;
};

/**
 * Compara a fatura com a lista. Devolve os artigos encontrados (com as diferenças), as linhas da fatura que não
 * estão na lista, os artigos riscados que não vêm na fatura e os da lista ainda por riscar que também não vêm.
 */
export function conferir(fatura, esperado, sabidos = new Map()) {
  const doTalao = (e) => fatura.talao == null || !e.riscado || e.taloes.includes(fatura.talao);
  const de = ligar(fatura.artigos, esperado, sabidos);
  const grupos = new Map();
  const novos = [];
  fatura.artigos.forEach((a, i) => {
    const e = de.get(i);
    if (!e) return novos.push({ i, a });
    const g = grupos.get(e) ?? { e, linhas: [], quantidade: 0, valor: 0, aPeso: a.a_peso };
    g.linhas.push(i);
    g.quantidade = mil(g.quantidade + a.quantidade);
    g.valor = cent(g.valor + a.valor) / 100;
    grupos.set(e, g);
  });
  const encontrados = [...grupos.values()].map((g) => ({ ...g, difs: diferencas(g) }));
  const resto = esperado.filter((e) => !grupos.has(e) && doTalao(e));
  const faltam = resto.filter((e) => e.riscado);
  const previsto = [...encontrados.map((g) => g.e), ...faltam].reduce((s, e) => s + cent(e.valor), 0) / 100;
  return { encontrados, novos, faltam, porRiscar: resto.filter((e) => !e.riscado), previsto,
    divergencias: encontrados.filter((g) => g.difs.length).length + novos.length + faltam.length };
}
/** Com dois cartões há duas faturas: o talão a que esta se parece mais, ou null se só há um. */
export function adivinharTalao(fatura, esperado, sabidos) {
  const ts = [...new Set(esperado.flatMap((e) => e.taloes))].sort();
  if (ts.length < 2) return null;
  return ts.map((t) => [t, conferir({ ...fatura, talao: t }, esperado, sabidos).divergencias]).sort((a, b) => a[1] - b[1])[0][0];
}

function ofertaDaLinha(a, fatura, produto, item) {
  const metrica = produto?.metrica ?? (a.a_peso ? "kg" : "un");
  const pago = cent(a.valor / a.quantidade) / 100;
  const embalagem = a.a_peso ? { peso_kg: 1 } : { ...a.embalagem, [CAMPO[metrica]]: a.embalagem?.[CAMPO[metrica]] ?? ((item && emMetrica(item) / a.quantidade) || 1) };
  return { id: uid(), loja: fatura.loja, produto_id: produto?.id ?? null, variante: item?.variante ?? null, marca: "", nome: a.nome, data: fatura.data,
    preco_normal: Math.max(a.preco, pago), preco_imediato: a.preco > pago ? pago : null, retorno_cartao: 0, embalagem, a_peso: a.a_peso, promocao_quantidade: null, esgotado: false, patrocinado: false };
}
/**
 * Acerta a lista pela fatura, só no que a pessoa confirmou. `lista` = { artigos, riscados } é alterada.
 * `escolhas`: Set com `g|chave` (artigo diferente), `n|linha` (juntar à lista) e `f|chave` (retirar, não veio).
 */
export function acertarLista(lista, fatura, r, escolhas, categorias) {
  const t = fatura.talao ?? 0;
  const riscar = (k) => { if (!Object.keys(lista.riscados).some((x) => x.endsWith(`|${k}`))) lista.riscados[`${fatura.loja}|${t}|${k}`] = true; };
  for (const g of r.encontrados) {
    if (!escolhas.has(`g|${g.e.chave}`)) continue;
    const i = lista.artigos.find((x) => chave(x) === g.e.chave);
    const a = fatura.artigos[g.linhas[0]];
    const o = g.e.oferta ? { ...structuredClone(g.e.oferta) } : ofertaDaLinha(a, fatura, g.e.produto, i);
    delete o.automatico;
    if (g.e.oferta && !!o.a_peso === !!g.aPeso) {
      const pago = cent(g.valor / g.quantidade) / 100;
      Object.assign(o, { preco_normal: Math.max(a.preco, pago), preco_imediato: a.preco > pago ? pago : null, promocao_quantidade: null });
    } else if (o.preco_kg && g.aPeso) o.preco_kg = cent(g.valor / g.quantidade) / 100;
    const peso = o.a_peso && !g.aPeso ? pesar(o, { valor: g.valor }).kg : g.quantidade;
    Object.assign(i, { fixo: true, oferta: { ...o, produto_id: i.produto_id, variante: i.variante ?? null },
      real: { n: o.a_peso ? peso : g.aPeso ? g.e.n ?? 1 : g.quantidade, ...((o.a_peso || g.aPeso) && { kg: peso }), valor: g.valor } });
    // O artigo inteiro vem numa só fatura: deixa de estar dividido por talões.
    for (const k of Object.keys(lista.riscados)) if (k.endsWith(`|${g.e.chave}`) && lista.riscados[k] !== true && !k.startsWith(`${fatura.loja}|${t}|`)) delete lista.riscados[k]; else if (k.endsWith(`|${g.e.chave}`)) lista.riscados[k] = true;
    riscar(g.e.chave);
  }
  for (const { i: n, a } of r.novos) {
    if (!escolhas.has(`n|${n}`)) continue;
    const id = `extra-${uid()}`;
    const nome = nomePorExtenso(a.nome);
    const metrica = a.a_peso ? "kg" : Object.keys(CAMPO).find((m) => a.embalagem?.[CAMPO[m]]) ?? "un";
    lista.artigos.push({ produto_id: id, variante: null, quantidade: a.quantidade, unidade: a.a_peso ? "kg" : "emb", fixo: true,
      oferta: { ...ofertaDaLinha(a, fatura, { id, metrica }, null), variante: null }, real: { n: a.quantidade, ...(a.a_peso && { kg: a.quantidade }), valor: a.valor },
      extra: { nome, categoria: adivinharProduto(nome, categorias).categoria ?? "extra", metrica, excluido_campanha: false, de: null } });
    a.ligacao = chaveProduto(id, null);
    riscar(a.ligacao);
  }
  for (const e of r.faltam) {
    if (!escolhas.has(`f|${e.chave}`)) continue;
    lista.artigos = lista.artigos.filter((x) => chave(x) !== e.chave);
    for (const k of Object.keys(lista.riscados)) if (k.endsWith(`|${e.chave}`)) delete lista.riscados[k];
  }
}
