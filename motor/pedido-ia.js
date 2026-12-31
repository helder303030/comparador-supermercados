// Preços do Continente pelo ChatGPT, com a ligação oficial do Continente: a pessoa envia o pedido e cola a resposta.
// Aqui só se escreve o texto do pedido e se lê a resposta. Um assistente pode enganar-se: o que não bate certo fica de fora.
import { porMedida } from "./ofertas-lidas.js";
import { marcaDoItem } from "./escolhas.js";

/** Artigos por pedido: com 12 e a exigir o endereço de cada página, o ChatGPT pesquisou tudo e recusou-se a responder (31/12/2026). */
export const POR_PEDIDO = 6;
const MEDIDA = { kg: "kg", L: "litro", dose: "dose", rolo: "rolo", un: "unidade" };

/** `itens`: [{ item, produto, oferta }], de `porAtualizar`. */
export function escreverPedido(itens) {
  const linhas = itens.map(({ item, produto, oferta }, i) => {
    const marca = marcaDoItem(item, produto);
    return `${i + 1}. ${[produto.nome, item.variante].filter(Boolean).join(" ")}${marca ? `, só ${marca === "propria" ? "marca Continente" : `da marca ${marca}`}` : ""} (mais baratos por ${MEDIDA[produto.metrica] ?? "unidade"})${oferta?.nome ? `; inclui também "${oferta.nome}"` : ""}`;
  });
  return `Vê no Continente o preço de hoje destes produtos. Para cada número, dá até 2 dos mais baratos por kg, litro, dose, rolo ou unidade. Basta uma pesquisa por produto: não precisas de abrir os detalhes de cada um.
${linhas.join("\n")}

Regras: não mexas no carrinho. Usa só preços que vieram do Continente e não inventes. Uma resposta incompleta serve: se faltar um dado, põe - nesse campo; se faltar um produto, salta esse número e responde com os outros. O preço com promoção é o que se paga na caixa: não contes descontos em saldo no Cartão Continente nem cupões.
Responde com um único bloco de código, uma linha por produto, sem mais texto, neste formato:
número | nome | marca | quantidade da embalagem | preço normal | preço com promoção (ou -) | preço por kg, litro, dose, rolo ou unidade`;
}
/** Para quando o ChatGPT pesquisou mas não quis dar a lista por lhe faltar alguma coisa. */
export const PEDIDO_INCOMPLETO = `A lista incompleta serve. Mostra o que encontraste nas pesquisas que já fizeste, sem inventar: põe - nos dados que faltam e salta os produtos sem preço. Não preciso de endereços.
Um único bloco de código, uma linha por produto, neste formato (número é o do meu pedido):
número | nome | marca | quantidade da embalagem | preço normal | preço com promoção (ou -) | preço por kg, litro, dose, rolo ou unidade`;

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
    const [nome, marca, quantidade, normal, promocao, medida, link = ""] = c;
    const preco = euros(promocao) ?? euros(normal);
    if (!(preco > 0 && preco < 10000)) continue;
    const por = porMedida(medida.replace(/\/\s*([a-z]+)/i, (t, u) => `/${POR[u.toLowerCase()] ?? u}`));
    const ao_peso = /^(ao |a |vendido ao )?(kg|quilo|peso)\b/i.test(quantidade);
    if (por && !ao_peso && !confere(preco, quantidade, por)) { fora.push(nome); continue; }
    const endereco = link.match(/https:\/\/www\.continente\.pt\/produto\/[^\s"'<>)\]?#]+/)?.[0] ?? null;
    const id = endereco?.match(/-(\d{3,})\.html$/)?.[1] ?? `ia-${simples(`${nome} ${marca} ${quantidade}`).slice(0, 80)}`;
    artigos.push({ loja: "continente", id, nome: nome.slice(0, 300), marca: /^[-—–]?$/.test(marca) ? "" : marca.slice(0, 100), preco, preco_normal: null, medida: ao_peso ? null : quantidade.slice(0, 100) || null,
      por_medida: ao_peso ? null : por, por_kg: ao_peso, endereco, imagem: null, quem: (n && quem[n - 1]) || null });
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
  if (/\bescorrid/i.test(quantidade)) return true;
  return Math.abs(preco / total - por.valor) <= Math.max(0.0101, por.valor * 0.04);
}
