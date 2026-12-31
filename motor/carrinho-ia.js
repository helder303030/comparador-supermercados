// O carrinho do Continente pelo ChatGPT, com a ligação oficial e a sessão da pessoa: ela envia o pedido, confirma no
// carrinho e cola a resposta. Aqui só se escreve o texto e se lê a resposta. O pagamento é sempre da pessoa.
import { lerPedido } from "./pedido-ia.js";
import { lerConteudo } from "./ofertas-lidas.js";

const LER = `Nos artigos vendidos a peso, abre os detalhes de cada um para veres o preço por kg: quero sempre o preço por kg e não o preço por peça.

Usa só dados que vieram do Continente e não inventes. Se faltar um dado, põe -. Não finalizes a encomenda.
Responde com um único bloco de código, uma linha por produto do carrinho, neste formato:
número | nome | marca | quantidade da embalagem (ou "a peso") | preço normal da embalagem ou do kg | preço com promoção (ou -) | preço por kg, litro, dose, rolo ou unidade | quantas embalagens ou quantos kg estão no carrinho`;

const quanto = (n) => String(Math.round(n * 100) / 100).replace(".", ",");
/** `itens`: [{ nome, marca, tamanho, quantos, a_peso }]. Texto experimentado com o ChatGPT verdadeiro em 31/12/2026. */
export const escreverCarrinho = (itens) => `Põe no meu carrinho do Continente estes produtos, exatamente estes, sem trocar por outros. Não tires nem mudes o que já lá está. Se não encontrares algum, não ponhas outro parecido: diz-me qual falta.
${itens.map((x, i) => `${i + 1}. ${[nomeCom(x), !x.a_peso && x.tamanho, x.a_peso ? `a peso, cerca de ${quanto(x.quantos)} kg` : `${x.quantos} ${x.quantos === 1 ? "embalagem" : "embalagens"}`].filter(Boolean).join(", ")}`).join("\n")}

Depois lê o carrinho todo. ${LER}`;
/** Depois de a pessoa mudar o carrinho: só ler. */
export const LER_CARRINHO = `Diz-me o que está agora no meu carrinho do Continente. Não acrescentes, não tires e não mudes nada. ${LER}`;

const palavras = (t) => new Set(String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^a-z0-9]+/).filter((x) => x && !/^(de|da|do|com|e|em|emb|para|a|o)$/.test(x) && !/^\d+(kg|g|gr|l|cl|ml|un)?$/.test(x)));
const nomeCom = ({ nome, marca }) => (marca && [...palavras(marca)].some((x) => !palavras(nome).has(x)) ? `${nome} ${marca}` : nome);
/** O mesmo artigo: as mesmas palavras no nome com a marca e, se os dois o disserem, o mesmo tamanho. */
function mesmo(a, item) {
  const x = palavras(`${a.nome} ${a.marca}`);
  const y = palavras(`${item.nome} ${item.marca ?? ""}`);
  if (!x.size || x.size !== y.size || [...x].some((p) => !y.has(p))) return false;
  if (item.a_peso !== a.por_kg) return false;
  if (item.a_peso) return true;
  const e = lerConteudo(a)?.embalagem ?? {};
  return ["peso_kg", "volume_l", "unidades", "doses", "rolos"].every((k) => !(e[k] > 0) || !(item.embalagem?.[k] > 0) || Math.abs(e[k] / item.embalagem[k] - 1) < 0.05);
}

/**
 * Resposta → { artigos, fora, faltam, diferentes }. `itens`: o que se pediu, com `produto_id` e `variante`.
 * Cada artigo do carrinho que se pediu traz `quem`; `faltam` não estão no carrinho; `diferentes`: [{ item, no_carrinho }], com outra quantidade.
 */
export function lerCarrinho(texto, itens = []) {
  const artigos = [];
  const fora = [];
  const tem = new Map();
  for (const linha of String(texto).slice(0, 60000).split(/\r?\n/)) {
    const lida = lerPedido(linha);
    fora.push(...lida.fora);
    const [a] = lida.artigos;
    if (!a) continue;
    const item = itens.find((x) => mesmo(a, x));
    if (item) a.quem = { produto_id: item.produto_id, variante: item.variante ?? null };
    artigos.push(a);
    const n = Number(linha.trim().replace(/\|\s*$/, "").split("|").at(-1).match(/\d+(?:[.,]\d+)?/)?.[0].replace(",", "."));
    if (item && n > 0) tem.set(item, (tem.get(item) ?? 0) + n);
    else if (item && !tem.has(item)) tem.set(item, null);
  }
  const longe = (item, n) => (item.a_peso ? Math.abs(n / item.quantos - 1) > 0.15 : n !== item.quantos);
  return { artigos, fora, faltam: itens.filter((x) => !tem.has(x)), diferentes: itens.filter((x) => tem.get(x) && longe(x, tem.get(x))).map((item) => ({ item, no_carrinho: tem.get(item) })) };
}
