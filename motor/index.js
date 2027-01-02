// Motor de cálculo partilhado pela PWA (browser) e pelo servidor MCP (Node.js).
// Sem dependências, sem acesso a rede ou ficheiros: recebe dados e devolve contas.
export { calcularCarrinho, calcularOrcamento, calcularLoja, perfilAtivo, limiteDoBonus, fimDoCarregamento } from "./orcamento.js";
export { alvoApanha, mesmaPalavra, escolherVencedor, textoPrecoUnitario } from "./ofertas.js";
export { dividirTaloes, retornoPatamar } from "./taloes.js";
export { cupaoValido } from "./descontos.js";
export { cashbackRestante, cashbackGanho } from "./cartoes.js";
export { chaveProduto } from "./util.js";
export { eProprio, ofertasPorNome, prepararNomes, procurar, raiz, porqueGanha, maisPelaQuantidade, pouparPorArtigo, sugerir, sugerirVariados, termoDe, precosPorMedida } from "./procura.js";
export { eMarcaPropria, lojasDoItem, marcaDoItem, marcaServe, podeNaLoja, tamanhoDoItem } from "./escolhas.js";
export { chaveArtigo, comPrecoVisto, porConfirmar } from "./na-hora.js";
export { avisosDeEspera, destaVez, diasAte, itemDeEspera, promocoesDe, QUASE } from "./espera.js";
export { codigoValido, comExtras, corrigirPreco, juntarPrecos, codigoSemPeso, tipoDaEtiqueta, lerCodigo, maisBaratos, pesar, pesavel, precoDe, precoPorKg, produtoDoExtra, semCompra } from "./compra.js";
export { encherCarrinho, escreverCarrinho, lerCarrinho, LER_CARRINHO } from "./carrinho-ia.js";
export { escreverPedido, lerPedido, PEDIDO_IMAGENS, PEDIDO_INCOMPLETO, POR_PEDIDO, TAMANHOS_PEDIDO, imagemPara, lerImagens } from "./pedido-ia.js";
export { habituais, porAtualizar, porComprar } from "./por-atualizar.js";
export { metasDoBonus } from "./meta.js";
export { nasLojas } from "./nas-lojas.js";
export { equivalentes, parecenca } from "./equivalentes.js";
export { daMarcaDaLoja, daMarcaDoProduto, nomeIgual, outrosNomes, marcaIgual } from "./marca-igual.js";
export { grupoDe, ofertasParecidas, ofertasParecidasAosPoucos, parecidos } from "./parecidos.js";
export { completarJuntos, mesmoArtigo, talvezEste } from "./mesmo-artigo.js";
export { emMetrica, lerPack, packDaOferta, packsDe, unidadePack, unidadeValida, vezesNoCodigo } from "./packs.js";
export { completarEscorrido, ofertasDaMarca } from "./ofertas-lidas.js";
export { reconhecerNome } from "./regras.js";
export { combina, SETORES, setorDe } from "./setores.js";
export { artigosDoCodigo, lojaDaMarcaPropria } from "./marca-propria.js";
export * from "./regioes.js";
