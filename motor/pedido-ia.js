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
/** Na lista de atualização a pessoa escolhe quantos vão (pedido em 02/01/2027); acima de 30 é provável que fiquem alguns por responder. */
export const TAMANHOS_PEDIDO = [30, 60, 100, Infinity];
const FORMATO = "número | nome | marca | quantidade da embalagem | preço normal | preço com promoção (ou -) | preço por kg, litro, dose, rolo ou unidade";
const MEDIDA = { kg: "kg", L: "litro", dose: "dose", rolo: "rolo", m: "metro", un: "unidade" };

/**
 * `itens`: [{ item, produto, oferta, certo, tipo }], de `porAtualizar`. `certo`: { nome, nomes, tamanho, parecido, marca } do artigo que se quer, com o nome que as lojas
 * lhe dão; sem ele pede-se o mais barato. `tipo`: "em garrafas de 1 L ou mais". Texto experimentado em 02/01/2027: 13 pedidos, 12 com preço e 1 "não há".
 * O anterior dizia que uma lista incompleta servia e, em 24, desistiu a meio.
 */
export function escreverPedido(itens) {
  const linhas = itens.map(({ item, produto, oferta, certo, tipo }, i) => {
    const marca = marcaDoItem(item, produto);
    const oque = certo ? [`${certo.nome}${certo.nomes?.length ? ` (também pode chamar-se ${certo.nomes.join(" ou ")})` : ""}`, certo.parecido ? `${certo.tamanho} ou, se não houver, o tamanho mais parecido` : certo.tamanho, `marca ${certo.marca}`]
      : [[produto.nome, item.variante].filter(Boolean).join(" "), tipo, marca ? `só marca ${marca === "propria" ? "Continente" : marca}` : "", `o mais barato por ${MEDIDA[produto.metrica] ?? "unidade"}`];
    return `${i + 1}. ${oque.filter(Boolean).join(", ")}${oferta?.nome ? `; vê também "${oferta.nome}"` : ""}`;
  });
  const muitos = itens.length > 4;
  return `Vê no Continente o preço de hoje ${itens.length === 1 ? "deste produto" : `destes ${itens.length} produtos`}.
${linhas.join("\n")}

Como fazer: ${muitos ? "trabalha em grupos de 4 números, sem parar nem me perguntar nada entre grupos. Para" : "para"} cada número faz uma pesquisa própria e abre os detalhes do produto certo para veres o preço. Se a pesquisa não der nada, pesquisa outra vez com outro dos nomes ou com menos palavras (por exemplo "macarronete").${muitos ? ` Os últimos números são tão importantes como os primeiros: não respondas enquanto não tiveres pesquisado os ${itens.length}.` : ""}

Regras: não mexas no carrinho. Usa só dados que vieram do Continente e não inventes. Não preciso de endereços. O preço com promoção é o que se paga na caixa: não contes saldo no Cartão Continente nem cupões.
Responde com um único bloco de código, uma linha por número, neste formato:
${FORMATO}
Se pesquisaste com os vários nomes e não existe, escreve: número | não há`;
}
/** Depois dos preços, na mesma conversa (experimentado em 02/01/2027: 12 imagens em 12). */
export const PEDIDO_IMAGENS = `Para os produtos que acabaste de me dar, diz-me o endereço da imagem de cada um, tal como veio nos dados do Continente. Não inventes nem adivinhes endereços: se um produto não trouxe imagem, escreve -.
Responde com um único bloco de código, uma linha por número, neste formato:
número | nome | endereço da imagem`;
const chave = (t) => simples(String(t ?? ""));
/** Só as imagens do próprio Continente, em tamanho pequeno. */
const imagemDe = (t) => { const m = String(t).match(/https:\/\/(?:bdvs-prd\.my\.commercecloud\.salesforce\.com|www\.continente\.pt)\/dw\/image\/[^\s"'<>)\]?#|]+\/images\/col\/[^\s"'<>)\]?#|]+/); return m ? `${m[0].replace("bdvs-prd.my.commercecloud.salesforce.com", "www.continente.pt")}?sw=280&sh=280` : null; };
/** Resposta com imagens → [{ n, nome, imagem }]. */
export const lerImagens = (texto) => String(texto).slice(0, 300000).split(/\r?\n/).flatMap((l) => {
  const c = l.trim().replace(/^\||\|$/g, "").split("|").map((x) => x.trim());
  const n = /^\d{1,3}\.?$/.test(c[0]) ? parseInt(c.shift(), 10) : null;
  const imagem = imagemDe(c.slice(1).join(" | "));
  return imagem && c[0] ? [{ n, nome: c[0], imagem }] : [];
});
/** A imagem deste artigo: pelo nome, às vezes cortado no fim ou com a marca a mais ("Massa Conchas Milaneza"), ou pelo número, se o nome também começar igual. */
export function imagemPara(imagens, nome, n = null, marca = "") {
  const k = chave(nome);
  const daMarca = new Set(chave(marca).split("-"));
  const semMarca = (t) => chave(t).split("-").filter((w) => !daMarca.has(w)).join("-");
  let iguais = imagens.filter((x) => chave(x.nome) === k);
  if (!iguais.length && semMarca(nome)) iguais = imagens.filter((x) => semMarca(x.nome) === semMarca(nome));
  const perto = iguais.length ? iguais : imagens.filter((x) => { const y = chave(x.nome); return y.length >= 8 && k.startsWith(y); });
  const [a] = perto.length > 1 ? perto.filter((x) => x.n === n) : perto;
  return (a ?? imagens.find((x) => n && x.n === n && chave(x.nome).split("-")[0] === k.split("-")[0]))?.imagem ?? null;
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
 * Resposta → { artigos, fora, nao_ha }. `nao_ha`: dos pedidos, os que o ChatGPT diz que o Continente não tem. `quem`: os produtos pedidos, pela ordem dos números ([{ produto_id, variante }]).
 * Uma resposta sem números também serve: aí os artigos reconhecem-se pelo nome. `fora`: nomes em que o preço, o tamanho e o preço por medida se contradizem.
 */
export function lerPedido(texto, quem = []) {
  const artigos = [];
  const fora = [];
  const nao_ha = [];
  const imagens = lerImagens(texto);
  for (const linha of String(texto).slice(0, 300000).split(/\r?\n/)) {
    const c = linha.trim().replace(/^\||\|$/g, "").split("|").map((x) => x.replace(/[*`]/g, "").trim());
    const n = /^\d{1,3}\.?$/.test(c[0]) ? parseInt(c.shift(), 10) : null;
    if (n && quem[n - 1] && /^n[ãa]o (h[áa]|existe)/i.test(c[0] ?? "")) nao_ha.push(quem[n - 1]);
    if (c.length < 6 || !c[0]) continue;
    const [nome, marca, escrita, normal, promocao, medida, link = ""] = c;
    // "420 g (260 g escorrido)" lê-se como nas etiquetas: "420(260) g".
    const quantidade = escrita.replace(/^(\d+(?:[.,]\d+)?)\s*(kg|gr?)\s*\(\s*(\d+(?:[.,]\d+)?)\s*\2\s*(?:de\s+)?(?:peso\s+)?escorrid[oa]s?\s*\)$/i, "$1($3) $2");
    const preco = euros(promocao) ?? euros(normal);
    // O preço antigo pode ser só o recomendado: não entra nas contas, serve para dizer que há promoção.
    const antes = euros(normal) > preco ? euros(normal) : null;
    if (!(preco > 0 && preco < 10000)) continue;
    const por = porMedida(medida.replace(/\/\s*([a-z]+)/i, (t, u) => `/${POR[u.toLowerCase()] ?? u}`));
    // "Quant. mínima 510 g (3 un) | 1,69 € | 1,69 €/kg": vende-se a peso, e o preço é o do kg.
    const ao_peso = /^(ao |a |vendido ao )?(kg|quilo|peso)\b/i.test(quantidade) || (/m[ií]nim|aprox/i.test(quantidade) && por?.por === "kg" && Math.abs(por.valor - preco) < 0.006);
    if (por && !ao_peso && !confere(preco, quantidade, por)) { fora.push(nome); continue; }
    const endereco = link.match(/https:\/\/www\.continente\.pt\/produto\/[^\s"'<>)\]?#]+/)?.[0] ?? null;
    const id = endereco?.match(/-(\d{3,})\.html$/)?.[1] ?? `ia-${simples(`${nome} ${marca} ${quantidade}`).slice(0, 80)}`;
    artigos.push({ loja: "continente", id, nome: nome.slice(0, 300), marca: /^[-—–]?$/.test(marca) ? "" : marca.slice(0, 100), preco, preco_normal: null, ...(antes && { antes }), medida: ao_peso ? null : quantidade.slice(0, 100) || null,
      por_medida: ao_peso ? null : por, por_kg: ao_peso, endereco, imagem: imagemPara(imagens, nome, n, marca), quem: (n && !DO_CARRINHO.test(link) && quem[n - 1]) || null });
  }
  return { artigos, fora, nao_ha };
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
