import { calcularOrcamento } from "../motor/index.js";
onmessage = ({ data }) => {
  try {
    postMessage({ id: data.id, resultado: calcularOrcamento(data.db, data.lista, { hoje: data.hoje }) });
  } catch (erro) {
    postMessage({ id: data.id, erro: erro.message });
  }
};
