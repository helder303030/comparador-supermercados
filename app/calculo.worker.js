import "./compat.js";
import { calcularOrcamento, pouparPorArtigo } from "../motor/index.js";
onmessage = ({ data }) => {
  try {
    const resultado = calcularOrcamento(data.db, data.lista, { hoje: data.hoje });
    resultado.por_artigo = pouparPorArtigo(data.db, resultado, data.lista, { hoje: data.hoje });
    postMessage({ id: data.id, resultado });
  } catch (erro) {
    postMessage({ id: data.id, erro: erro.message });
  }
};
