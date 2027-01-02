// Preços do Continente pelo ChatGPT, com a ligação oficial do Continente: a pessoa envia o pedido e cola a resposta.
// Aqui só se escreve o texto do pedido e se lê a resposta. Um assistente pode enganar-se: o que não bate certo fica de fora.
import { porMedida } from "./ofertas-lidas.js";
import { marcaDoItem } from "./escolhas.js";

/**
 * Máximo de artigos por pedido: a lista vai toda de uma vez (pedido em 31/12/2026). Medido com o ChatGPT verdadeiro: 12 em grupos
 * de 4, a abrir os detalhes, vieram todos com preço (22 linhas). A exigir o endereço, recusou; sem abrir os detalhes, vieram sem preço.
 * O que faltar na resposta continua por atualizar e vai no pedido seguinte.
 */
export const POR_PEDIDO = 30;
const FORMATO = "número | nome | marca | quantidade da embalagem | preço normal | preço com promoção (ou -) | preço por kg, litro, dose, rolo ou unidade";
const MEDIDA = { kg: "kg", L: "litro", dose: "dose", rolo: "rolo", un: "unidade" };

/** `itens`: [{ item, produto, oferta, igual }], de `porAtualizar`. `igual`: { nome, tamanho } do artigo da marca de outra loja, para pedir o da marca Continente (experimentado em 02/01/2027). */
export function escreverPedido(itens) {
  const linhas = itens.map(({ item, produto, oferta, igual }, i) => {
    if (igual) return `${i + 1}. ${[igual.nome, igual.tamanho, "da marca Continente"].filter(Boolean).join(", ")} (o mais parecido em nome e tamanho)${oferta?.nome ? `; inclui também "${oferta.nome}"` : ""}`;
    const marca = marcaDoItem(item, produto);
    return `${i + 1}. ${[produto.nome, item.variante].filter(Boolean).join(" ")}${marca ? `, só ${marca === "propria" ? "marca Continente" : `da marca ${marca}`}` : ""} (mais baratos por ${MEDIDA[produto.metrica] ?? "unidade"})${oferta?.nome ? `; inclui também "${oferta.nome}"` : ""}`;
  });
  return `Vê no Continente o preço de hoje destes ${itens.length === 1 ? "produtos" : `${itens.length} produtos`}.
${linhas.join("\n")}

Como fazer: ${itens.length > 4 ? "trabalha por grupos de 4 números, uns a seguir aos outros, sem parar nem me perguntar nada entre grupos. Para" : "para"} cada número, faz uma pesquisa, escolhe 2 produtos que pareçam os mais baratos e abre os detalhes desses 2 para veres o preço. O preço é o mais importante: não respondas antes de o teres procurado nos detalhes.${itens.length > 4 ? ` Só respondes no fim, com os ${itens.length} juntos.` : ""}

Regras: não mexas no carrinho. Usa só dados que vieram do Continente e não inventes. Uma lista incompleta serve: se faltar outro dado, põe - nesse campo; se um produto não tiver preço nem nos detalhes, salta-o e responde com os outros. Não preciso de endereços. O preço com promoção é o que se paga na caixa: não contes descontos em saldo no Cartão Continente nem cupões.
Responde com um único bloco de código, uma linha por produto, sem mais texto, neste formato:
${FORMATO}`;
}
/** Para quando o ChatGPT não quis dar a lista ou a deu sem preços. */
export const PEDIDO_INCOMPLETO = `Faltam os preços. Abre os detalhes dos produtos que encontraste no Continente e diz o preço de cada um, sem inventar. Uma lista incompleta serve: põe - nos outros dados que faltem e salta só os produtos sem preço. Não preciso de endereços.
Um único bloco de código, uma linha por produto, neste formato (número é o do meu pedido):
${FORMATO}`;

/** A resposta de ler o carrinho traz no fim "2 embalagens" ou "0,5 kg": aí os números são os do carrinho, não os do pedido. */
const DO_CARRINHO = /^(aprox\.?\s*)?\d+([.,]\d+)?\s*(embalage|kg|un)/i;
const euros = (t) => { const m = String(t ?? "").match(/(\d+)(?:[.,](\d{1,2}))?\s*€|€\s*(\d+)(?:[.,](\d{1,2}))?/); return m ? Number(`${m[1] ?? m[3]}.${m[2] ?? m[4] ?? 0}`) : null; };
const POR = { litro: "l", litros: "l", unidade: "un", unid: "un", doses: "dose", rolos: "rolo", quilo: "kg" };
const simples = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/**
 * Resposta → { artigos, fora }. `quem`: os produtos pedidos, pela ordem dos números ([{ produto_id, variante }]).
 * Uma resposta sem números também serve: aí os artigos reconhecem-se pelo nome. `fora`: nomes em que o preço, o tamanho e o preço por medida se contradizem.
 */
export function lerPedido(texto, quem = []) {
  const artigos = [];
  const fora = [];
  for (const linha of String(texto).slice(0, 60000).split(/\r?\n/)) {
    const c = linha.trim().replace(/^\||\|$/g, "").split("|").map((x) => x.replace(/[*`]/g, "").trim());
    const n = /^\d{1,3}\.?$/.test(c[0]) ? parseInt(c.shift(), 10) : null;
    if (c.length < 6 || !c[0]) continue;
    const [nome, marca, escrita, normal, promocao, medida, link = ""] = c;
    // "420 g (260 g escorrido)" lê-se como nas etiquetas: "420(260) g".
    const quantidade = escrita.replace(/^(\d+(?:[.,]\d+)?)\s*(kg|gr?)\s*\(\s*(\d+(?:[.,]\d+)?)\s*\2\s*(?:de\s+)?(?:peso\s+)?escorrid[oa]s?\s*\)$/i, "$1($3) $2");
    const preco = euros(promocao) ?? euros(normal);
    if (!(preco > 0 && preco < 10000)) continue;
    const por = porMedida(medida.replace(/\/\s*([a-z]+)/i, (t, u) => `/${POR[u.toLowerCase()] ?? u}`));
    // "Quant. mínima 510 g (3 un) | 1,69 € | 1,69 €/kg": vende-se a peso, e o preço é o do kg.
    const ao_peso = /^(ao |a |vendido ao )?(kg|quilo|peso)\b/i.test(quantidade) || (/m[ií]nim|aprox/i.test(quantidade) && por?.por === "kg" && Math.abs(por.valor - preco) < 0.006);
    if (por && !ao_peso && !confere(preco, quantidade, por)) { fora.push(nome); continue; }
    const endereco = link.match(/https:\/\/www\.continente\.pt\/produto\/[^\s"'<>)\]?#]+/)?.[0] ?? null;
    const id = endereco?.match(/-(\d{3,})\.html$/)?.[1] ?? `ia-${simples(`${nome} ${marca} ${quantidade}`).slice(0, 80)}`;
    artigos.push({ loja: "continente", id, nome: nome.slice(0, 300), marca: /^[-—–]?$/.test(marca) ? "" : marca.slice(0, 100), preco, preco_normal: null, medida: ao_peso ? null : quantidade.slice(0, 100) || null,
      por_medida: ao_peso ? null : por, por_kg: ao_peso, endereco, imagem: null, quem: (n && !DO_CARRINHO.test(link) && quem[n - 1]) || null });
  }
  return { artigos, fora };
}
/** O preço por kg ou litro bate certo com o tamanho escrito (até 4% de diferença ou um cêntimo)? Sem peso nem volume, não se pode dizer. */
function confere(preco, quantidade, por) {
  const m = quantidade.replace(/,/g, ".").match(/(?:(\d+)\s*[x×*]\s*)?(\d+(?:\.\d+)?)\s*(kg|g|gr|l|lt|cl|ml)\b/i);
  const u = m?.[3].toLowerCase();
  const peso = /^(kg|g)/.test(u ?? "");
  if (!m || (por.por === "kg") !== peso || !["kg", "l"].includes(por.por)) return true;
  const total = (Number(m[1]) || 1) * Number(m[2]) * ({ kg: 1, g: 1e-3, gr: 1e-3, l: 1, lt: 1, cl: 1e-2, ml: 1e-3 })[u];
  // Conservas: o preço por kg pode ser o do peso escorrido, que é sempre maior.
  if (/\bescorrid|\d\(\d/i.test(quantidade)) return true;
  return Math.abs(preco / total - por.valor) <= Math.max(0.0101, por.valor * 0.04);
}
