import { estado, revisao } from "./estado.js";
import { hoje } from "./util.js";
import { ofertas } from "./precos.js";
import { chaveProduto } from "../motor/index.js";

let worker = null;
let emCurso = null;
export const calculo = { resultado: null, erro: null, revisao: -1, dia: null };

/** As compras podem ser em dias diferentes: o que já foi riscado fica preso à loja onde se comprou, mesmo que os preços mudem. */
export function comComprados(lista, riscados) {
  const onde = new Map(Object.keys(riscados).map((k) => { const [loja, , ...p] = k.split("|"); return [p.join("|"), loja]; }));
  return lista.map((i) => { const l = onde.get(chaveProduto(i.produto_id, i.variante)); return l ? { ...i, comprado_em: l } : i; });
}

/** Recalcula fora do ecrã principal, se algo mudou desde a última vez. */
export function garantirCalculo(aoTerminar) {
  const dia = hoje();
  if (calculo.revisao === revisao && calculo.dia === dia) return true;
  if (emCurso?.revisao === revisao) return false;
  worker?.terminate(); // os dados mudaram: o cálculo antigo já não interessa
  worker = new Worker(new URL("./calculo.worker.js", import.meta.url), { type: "module" });
  const pedido = emCurso = { revisao };
  const fim = (dados) => {
    if (pedido !== emCurso) return;
    Object.assign(calculo, { resultado: dados.resultado ?? null, erro: dados.erro ?? null, revisao: pedido.revisao, dia });
    emCurso = null;
    worker.terminate();
    worker = null;
    aoTerminar();
  };
  worker.onmessage = (e) => fim(e.data);
  worker.onerror = () => fim({ erro: "Não foi possível calcular. Atualiza o browser." });
  // O histórico não entra nas contas: não vale a pena copiá-lo.
  worker.postMessage({ id: revisao, db: { ...estado.db, ofertas: ofertas(), historico: [], listas: [], produtos: estado.db.produtos.map(({ foto, ...p }) => p) }, lista: comComprados(estado.lista, estado.riscados), hoje: dia });
  return false;
}
