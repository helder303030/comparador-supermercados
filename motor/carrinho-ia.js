// O carrinho do Continente pelo ChatGPT, com a ligação oficial e a sessão da pessoa: ela envia o pedido, confirma no
// carrinho e cola a resposta. Aqui só se escreve o texto e se lê a resposta. O pagamento é sempre da pessoa.
import { lerPedido } from "./pedido-ia.js";
import { lerConteudo } from "./ofertas-lidas.js";

const LER = `Nos artigos vendidos a peso, abre os detalhes de cada um para veres o preço por kg: quero sempre o preço por kg e não o preço por peça.

Usa só dados que vieram do Continente e não inventes. Se faltar um dado, põe -. Não finalizes a encomenda.
Responde com um único bloco de código, uma linha por produto do carrinho, neste formato:
número | nome | marca | quantidade da embalagem (ou "a peso") | preço normal da embalagem ou do kg | preço com promoção (ou -) | preço por kg, litro, dose, rolo ou unidade | quantas embalagens ou quantos kg estão no carrinho`;

const quanto = (n) => String(Math.round(n * 100) / 100).replace(".", ",");
// Um pedido que deu erro a meio foi feito na mesma e, enviado outra vez, pôs tudo a dobrar (31/12/2026). Por isso pede-se
// sempre a quantidade com que se quer ficar no fim, e não para juntar.
const NO_FIM = `Lê primeiro o meu carrinho do Continente. Digo a quantidade com que quero ficar no fim, nem mais nem menos: se um destes produtos já lá estiver, acerta a quantidade em vez de o pôres outra vez. Não tires nem mudes os outros produtos que já lá estão. Não finalizes a encomenda.`;
/** `itens`: [{ nome, marca, tamanho, quantos, a_peso }], artigos certos. */
export const escreverCarrinho = (itens) => `Põe no meu carrinho do Continente estes produtos, exatamente estes, sem trocar por outros. Se não encontrares algum, não ponhas outro parecido: diz-me qual falta.
${NO_FIM}
${itens.map((x, i) => `${i + 1}. ${[nomeCom(x), !x.a_peso && x.tamanho, x.a_peso ? `a peso, cerca de ${quanto(x.quantos)} kg` : `${x.quantos} ${x.quantos === 1 ? "embalagem" : "embalagens"}`].filter(Boolean).join(", ")}`).join("\n")}

Depois lê o carrinho todo. ${LER}`;

const MEDIDA = { kg: "kg", L: "litro", dose: "dose", rolo: "rolo", m: "metro", un: "unidade" };
/** A lista toda, sem se saberem ainda os preços: `itens`: [{ nome, quer: "6 L", marca, metrica }]. O ChatGPT escolhe e a pessoa ajusta no carrinho. */
export const encherCarrinho = (itens) => `Põe no meu carrinho do Continente ${itens.length === 1 ? "este produto" : `estes ${itens.length} produtos`}.
${NO_FIM}
${itens.map((x, i) => `${i + 1}. ${x.nome}: ${x.quer} no total${x.marca ? `, só ${x.marca}` : ""} (mais barato por ${MEDIDA[x.metrica] ?? "unidade"})`).join("\n")}

Como fazer: ${itens.length > 4 ? "trabalha por grupos de 4 números, uns a seguir aos outros, sem parar nem me perguntar nada. Para" : "para"} cada número, faz uma pesquisa, abre os detalhes de 2 produtos que pareçam os mais baratos, compara o preço por medida e põe no carrinho só o mais barato dos 2, com as embalagens que cheguem para o total que pedi, sem passar mais do que o preciso. Se só encontrares 1 produto certo, põe esse. Se não houver o que pedi, não ponhas outro parecido.
No fim, diz-me só que números ficaram por pôr e porquê.`;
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
    const n = a.no_carrinho = Number(linha.trim().replace(/\|\s*$/, "").split("|").at(-1).match(/\d+(?:[.,]\d+)?/)?.[0].replace(",", ".")) || null;
    if (item && n > 0) tem.set(item, (tem.get(item) ?? 0) + n);
    else if (item && !tem.has(item)) tem.set(item, null);
  }
  const longe = (item, n) => (item.a_peso ? Math.abs(n / item.quantos - 1) > 0.15 : n !== item.quantos);
  return { artigos, fora, faltam: itens.filter((x) => !tem.has(x)), diferentes: itens.filter((x) => tem.get(x) && longe(x, tem.get(x))).map((item) => ({ item, no_carrinho: tem.get(item) })) };
}
