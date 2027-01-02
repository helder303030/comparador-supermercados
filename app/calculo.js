import { estado, revisao } from "./estado.js";
import { idAberta } from "./listas.js";
import { hoje } from "./util.js";
import { ofertas, parecidas } from "./precos.js";
import { chaveProduto, comExtras } from "../motor/index.js";

let worker = null;
let emCurso = null;
export const calculo = { resultado: null, erro: null, revisao: -1, dia: null, lista: null };

/** As compras podem ser em dias diferentes: o que já foi riscado fica preso à loja onde se comprou, mesmo que os preços mudem. */
export function comComprados(lista, riscados) {
  const onde = new Map();
  for (const [k, n] of Object.entries(riscados)) {
    const [loja, talao, ...p] = k.split("|");
    const x = onde.get(p.join("|")) ?? { comprado_em: loja, apanhados: [] };
    if (x.comprado_em === loja) x.apanhados.push({ talao: Number(talao) || 0, ...(n !== true && { n }) });
    onde.set(p.join("|"), x);
  }
  // Primeiro as partes com quantidade certa; a que não a tem fica com o resto.
  for (const x of onde.values()) x.apanhados.sort((a, b) => (a.n == null) - (b.n == null));
  return lista.map((i) => ({ ...i, ...onde.get(chaveProduto(i.produto_id, i.variante)) }));
}

/** Recalcula fora do ecrã principal, se algo mudou desde a última vez. */
export function garantirCalculo(aoTerminar) {
  const dia = hoje();
  if (calculo.revisao === revisao && calculo.dia === dia) return true;
  if (emCurso?.revisao === revisao) return false;
  if (emCurso) { worker?.terminate(); worker = null; } // os dados mudaram: o cálculo antigo já não interessa
  // Fica pronto entre contas: abri-lo de cada vez demorava mais do que a conta.
  worker ??= new Worker(new URL("./calculo.worker.js", import.meta.url), { type: "module" });
  const pedido = emCurso = { revisao, lista: idAberta(estado) };
  const acabou = (mal) => { emCurso = null; if (mal) { worker.terminate(); worker = null; } };
  const fim = (dados) => {
    if (pedido !== emCurso) return;
    if (dados.mais) {
      Object.assign(calculo.resultado, dados.mais);
      acabou();
      return aoTerminar("comparacao");
    }
    Object.assign(calculo, { resultado: dados.resultado ?? null, erro: dados.erro ?? null, revisao: pedido.revisao, dia, lista: pedido.lista });
    if (dados.erro) acabou(true);
    aoTerminar();
  };
  worker.onmessage = (e) => fim(e.data);
  worker.onerror = () => fim({ erro: "Não foi possível calcular. Atualiza o browser." });
  // O histórico não entra nas contas: não vale a pena copiá-lo.
  worker.postMessage({ id: revisao, db: { ...estado.db, ofertas: ofertas(), parecidas: parecidas(), historico: [], listas: [], codigos: [], faturas: [], produtos: comExtras(estado.db.produtos, estado.lista).map(({ foto, ...p }) => p) }, lista: comComprados(estado.lista, estado.riscados), hoje: dia });
  return false;
}
