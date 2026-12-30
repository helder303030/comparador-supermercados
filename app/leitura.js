// Leitura assistida de texto. Nunca grava nada: o utilizador confirma sempre.
import { lerNumero, semAcentos } from "./util.js";

const PRECO = String.raw`-?\d{1,4}[.,]\d{2}`;
const IGNORAR = /\b(total|subtotal|iva|nif|contribuinte|poupan[cç]a|poupou|cart[aã]o|multibanco|mbway|mb way|troco|desconto|desc|cup[aã]o|saldo|pagamento|fatura|recibo|visa|mastercard|numer[aá]rio|atcud|tel|capital)\b/i;

/** Quantidade contida no nome: "LEITE MG 6X1L", "ATUM 120G", "DET 40D". */
export function lerEmbalagem(texto) {
  const e = {};
  const m = texto.match(/(?:(\d+)\s*x\s*)?(\d+(?:[.,]\d+)?)\s*(kg|gr|g|cl|ml|lt|l)\b/i);
  if (m) {
    const n = (Number(m[1]) || 1) * lerNumero(m[2]);
    const u = m[3].toLowerCase();
    const arred = (x) => Math.round(x * 1e6) / 1e6;
    if (u === "kg") e.peso_kg = arred(n);
    else if (u[0] === "g") e.peso_kg = arred(n / 1000);
    else e.volume_l = arred(n / ({ cl: 100, ml: 1000 }[u] ?? 1));
  }
  const d = texto.match(/(\d+)\s*(?:doses?|lavagens|lav|d)\b/i);
  if (d) e.doses = Number(d[1]);
  const r = texto.match(/(\d+)\s*(?:rolos?|rl)\b/i);
  if (r) e.rolos = Number(r[1]);
  const un = texto.match(/(\d+)\s*(?:unidades|unid|uni|un)\b/i);
  if (un) e.unidades = Number(un[1]);
  return e;
}

/** Artigos de um talão: nome, quantidade e preço pago por embalagem (ou por kg). */
export function lerTalao(texto) {
  const artigos = [];
  let pendente = null;
  const qtd = new RegExp(String.raw`^(\d+(?:[.,]\d+)?)\s*(?:kg|un)?\s*[x*]\s*(${PRECO})(?:\s*€?\s*(?:\/\s*kg)?\s*(${PRECO}))?\s*€?$`, "i");
  const linhaPreco = new RegExp(String.raw`^(.*?[a-zà-ú].*?)\s+(${PRECO})\s*€?\s*[A-E]?$`, "i");
  const aplicar = (a, q, p) => {
    a.quantidade = lerNumero(q);
    a.preco = lerNumero(p);
    a.a_peso = /[.,]/.test(q);
  };
  for (const bruta of texto.split(/\r?\n/)) {
    const linha = bruta.replace(/\s+/g, " ").trim().replace(/^\(?[A-E]\)\s*/, "");
    if (!linha) continue;
    const m = linha.match(qtd);
    if (m) {
      const alvo = pendente ? { nome: pendente } : artigos.at(-1);
      if (alvo) aplicar(alvo, m[1], m[2]);
      if (pendente) artigos.push(alvo);
      pendente = null;
      continue;
    }
    if (IGNORAR.test(linha)) { pendente = null; continue; }
    const p = linha.match(linhaPreco);
    if (p) {
      pendente = null;
      const dentro = p[1].match(new RegExp(String.raw`^(.*?)\s+(\d+(?:[.,]\d+)?)\s*[x*]\s*(${PRECO})$`, "i"));
      const a = { nome: (dentro?.[1] ?? p[1]).trim(), quantidade: 1, preco: lerNumero(p[2]), a_peso: false };
      if (dentro) aplicar(a, dentro[2], dentro[3]);
      if (a.preco > 0) artigos.push(a);
    } else {
      pendente = /[a-zà-ú]{3}/i.test(linha) ? linha : null;
    }
  }
  return artigos.map((a) => ({ ...a, embalagem: a.a_peso ? { peso_kg: 1 } : lerEmbalagem(a.nome) }));
}

const palavras = (t) => semAcentos(t).split(/[^a-z0-9]+/).filter((x) => x.length > 2);
const parecidas = (a, b) => {
  const n = Math.min(a.length, b.length);
  return n >= 3 && a.slice(0, Math.min(n, 5)) === b.slice(0, Math.min(n, 5));
};
/** Sugestão de produto para um nome abreviado do talão (o utilizador confirma). */
export function sugerirProduto(nome, produtos) {
  const alvo = palavras(nome);
  let melhor = null;
  for (const p of produtos) {
    const base = palavras(p.nome);
    const certas = base.filter((b) => alvo.some((a) => parecidas(a, b))).length;
    const nota = certas / (base.length || 1);
    if (certas && nota >= 0.5 && (!melhor || nota > melhor.nota)) {
      const variante = p.variantes.find((v) => palavras(v).some((x) => alvo.some((a) => parecidas(a, x))));
      melhor = { nota, produto_id: p.id, variante: variante ?? p.variante_padrao };
    }
  }
  return melhor;
}

/** Campos de um cupão a partir do texto da app do supermercado. */
export function lerCupao(texto, categorias, hoje) {
  const c = {};
  const t = texto.replace(/\s+/g, " ");
  const min = t.match(/(?:≥|>=|m[ií]nim[ao]s?(?: de)?|superior(?:es)? a|igual ou superior a|a partir de)\s*(\d+(?:[.,]\d+)?)\s*(?:€|eur)/i);
  if (min) c.minimo_compra = lerNumero(min[1]);
  const semMin = min ? t.replace(min[0], " ") : t;
  const cartao = /cart[aã]o|saldo/i.test(t);
  const perc = semMin.match(/(\d+(?:[.,]\d+)?)\s*%/);
  const fixo = semMin.match(/(\d+(?:[.,]\d+)?)\s*(?:€|eur)/i);
  if (perc || fixo) {
    c.valor = lerNumero((perc ?? fixo)[1]);
    c.tipo = `${perc ? "percentagem" : "valor_fixo"}_${cartao ? "cartao" : "imediato"}`;
  }
  const d = t.match(/(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{4}|\d{2}))?(?!\d)/);
  if (d && +d[1] >= 1 && +d[1] <= 31 && +d[2] >= 1 && +d[2] <= 12) {
    const md = `${d[2].padStart(2, "0")}-${d[1].padStart(2, "0")}`;
    const ano = d[3] ? Number(d[3].length === 2 ? `20${d[3]}` : d[3]) : Number(hoje.slice(0, 4)) + (md < hoje.slice(5) ? 1 : 0);
    c.validade = `${ano}-${md}`;
  }
  const cat = categorias.find((k) => palavras(k.nome).some((p) => palavras(t).some((x) => parecidas(x, p))));
  if (cat) Object.assign(c, { ambito: "categoria", alvo: cat.id });
  else if (/toda a loja|total da compra|todas as compras|em compras/i.test(t)) c.ambito = "loja_inteira";
  return c;
}

// Preenchimento automático ao criar um produto: [palavras, corredor, unidade, quantidade, peso escorrido].
const PALPITES = [
  [/amaciador|roupa|maquina.*loica|capsulas/, "limpeza-casa", "dose", 40],
  [/papel (higienico|de cozinha)|rolo/, "limpeza-casa", "rolo", 6],
  [/fralda|toalhita|penso|tampoe|cotonete|lamina/, "higiene-pessoal", "un", 20],
  [/saco|esponja|guardanapo|pilha|lampada|pano/, "limpeza-casa", "un", 10],
  [/detergente|lixivia|limpa|multiusos|desinfetante/, "limpeza-casa", "L", 1],
  [/champo|gel de banho|sabonete|desodorizante|pasta de dentes|elixir|condicionador|creme/, "higiene-pessoal", "L", 0.4],
  [/^ovo/, "laticinios-ovos", "un", 12],
  [/^leite|natas|bebida (vegetal|de)/, "laticinios-ovos", "L", 1],
  [/queijo|manteiga|iogurte|requeijao|fiambre|presunto/, "laticinios-ovos", "kg", 0.2],
  [/agua|sumo|refrigerante|cerveja|vinho|\bcola\b|ice tea|nectar/, "bebidas", "L", 1.5],
  [/azeite|oleo|vinagre/, "mercearia", "L", 0.75],
  [/conserva|atum|sardinha|cavala|grao|feijao|milho|cogumelo|azeitona|enlatad/, "mercearia", "kg", 0.4, true],
  [/congelad|pescada|salmao|camarao|bacalhau|peixe|dourada|robalo|polvo|lula/, "talho-peixaria", "kg", 0.8, true],
  [/frango|peru|porco|vaca|carne|bife|hamburguer|salsicha|borrego|costeleta/, "talho-peixaria", "kg", 0.5],
  [/^pao|bolacha|tosta|croissant|bolo|broa/, "padaria", "kg", 0.5],
  [/^alface|^couve|^repolho/, "fruta-legumes", "un", 1],
  [/couve|espinafre|pepino|courgette|abobora|pimento|batata|cebola|alho|cenoura|tomate|brocolo|\bmacas?\b|\bperas?\b|banana|laranja|limao|uva|morango|kiwi|melao|melancia|manga|abacate|ananas|fruta|legume/, "fruta-legumes", "kg", 1],
];
/** O que se sabe de um produto só pelo nome. */
export function adivinharProduto(nome, categorias) {
  const t = semAcentos(nome.trim());
  const [, categoria, metrica, quantidade, escorrido] = PALPITES.find(([r]) => r.test(t)) ?? [null, "mercearia", "kg", 1];
  return { categoria: (categorias.find((c) => c.id === categoria) ?? categorias[0])?.id, metrica, quantidade, usa_peso_escorrido: !!escorrido };
}
