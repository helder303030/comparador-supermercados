import "./compat.js";
import { calcularCarrinho, calcularOrcamento, pouparPorArtigo } from "../motor/index.js";
onmessage = ({ data }) => {
  try {
    const { comparacao: comparar, ...resultado } = calcularOrcamento(data.db, data.lista, { hoje: data.hoje, depois: true });
    resultado.carrinhos = Object.fromEntries(data.db.lojas.map((l) => [l.id, calcularCarrinho(data.db, l.id, data.lista, { hoje: data.hoje })]));
    // Primeiro o que a Loja precisa, para riscar ser rápido; a comparação entre supermercados vem a seguir.
    postMessage({ id: data.id, resultado });
    const comparacao = comparar();
    postMessage({ id: data.id, mais: { comparacao, por_artigo: pouparPorArtigo(data.db, comparacao, data.lista, { hoje: data.hoje }) } });
  } catch (erro) {
    postMessage({ id: data.id, erro: erro.message });
  }
};
