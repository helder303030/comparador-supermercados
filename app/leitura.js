// Leitura assistida de texto. Nunca grava nada: o utilizador confirma sempre.
import { lerNumero, semAcentos } from "./util.js";
import { alvoApanha, mesmaPalavra, raiz } from "../motor/index.js";
import { PALPITE } from "../motor/regras-mais.js";
import { reconhecerNome } from "../motor/regras.js";

const PRECO = String.raw`-?\d{1,4}[.,]\d{2}`;
const IGNORAR = /\b(total|subtotal|iva|nif|contribuinte|poupan[cç]a|poupou|cart[aã]o|multibanco|mbway|mb way|troco|desconto|desc|cup[aã]o|saldo|pagamento|fatura|recibo|visa|mastercard|numer[aá]rio|atcud|tel|capital)\b/i;

/** Quantidade contida no nome: "LEITE MG 6X1L", "ATUM 120G", "DET 40D". */
export function lerEmbalagem(texto) {
  const e = {};
  const m = texto.match(/(?:(\d+)\s*[x*]\s*)?(\d+(?:[.,]\d+)?)\s*(kg|gr|g|cl|ml|lt|l)\b/i);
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
  const un = texto.match(/(\d+)\s*(?:unidades|unid|uni|un|u|saq)\b/i);
  if (un) e.unidades = Number(un[1]);
  if (Object.keys(e).length) return e;
  // Nomes cortados pelo talão: "6X200M", "2K", "DET … 80", "FRALDA T2 40", "PD 250".
  const rolos = texto.match(/(\d+)\s*r$/i);
  if (rolos) return { rolos: Number(rolos[1]) };
  const packs = texto.match(/(\d+)\s*x\s*(\d{2,3})$/i);
  if (packs) return { peso_kg: (Number(packs[1]) * Number(packs[2])) / 1000 };
  const c = texto.match(/(?:(\d+)\s*x\s*)?(\d+)\s*([km])$/i);
  if (c) return c[3].toLowerCase() === "k" ? { peso_kg: (Number(c[1]) || 1) * Number(c[2]) } : { volume_l: ((Number(c[1]) || 1) * Number(c[2])) / 1000 };
  const fim = Number(texto.match(/[a-z.\s](\d{2,4})$/i)?.[1]);
  if (!fim) return e;
  if (/^det\b/i.test(texto) && fim < 200) return { doses: fim };
  if (/^(fr|fralda)\b/i.test(texto)) return { unidades: fim };
  return fim >= 100 ? { peso_kg: fim / 1000 } : e;
}

/** Loja, data e total indicados no talão (o que não se encontrar fica null). */
export function lerCabecalho(texto) {
  const t = semAcentos(texto);
  const loja = [["pingo-doce", /pingo doce/], ["continente", /continente|modelo hiper/], ["auchan", /auchan/]].find(([, r]) => r.test(t))?.[0] ?? null;
  const d = t.match(/data de emissao\s*:?\s*(\d{2})[/-](\d{2})[/-](\d{4})/) ?? t.match(/\b(\d{2})[/-](\d{2})[/-](20\d{2})\b/);
  const total = t.match(/total a pagar\s+(\d+[.,]\d{2})/);
  const antes = t.match(/subtotal\s+(\d+[.,]\d{2})/); // antes do saldo do cartão (Continente)
  return { ...(antes && { subtotal: lerNumero(antes[1]) }), loja, data: d ? `${d[3]}-${d[2]}-${d[1]}` : null, total: total ? lerNumero(total[1]) : null };
}

/** O que entra no total da fatura e não é artigo: entrega, depósito de garrafas e saldo usado (negativo). */
export function lerOutros(texto) {
  return texto.split(/\r?\n/).flatMap((bruta) => {
    const l = bruta.replace(/\s+/g, " ").trim();
    const m = l.match(/\b(valor dep[oó]sito|entrega|ofertas ecommerce|saldo pingo doce)\b.*?(\(?)(\d+,\d{2})\)?$/i);
    if (!m) return [];
    const nome = { v: "Depósito de garrafas", e: "Entrega", o: "Oferta da entrega", s: "Saldo usado" }[m[1][0].toLowerCase()];
    return [{ nome, valor: lerNumero(m[3]) * (m[2] ? -1 : 1) }];
  });
}
/** Tira o lixo das margens que aparece ao ler uma fotografia: "À C PEPINO KG 0,755 X 1,89 1,43 E:" */
export function limparFoto(texto) {
  return texto.split(/\r?\n/).map((l) => l.replace(/\s+/g, " ").trim()
    .replace(/(\d) ?[,.] ?(\d{2})(?!\d)/g, "$1,$2")
    .replace(/(\(?\d+,\d{2}\)?)(?: ?[^\d\s(]{1,2}[.:]?| \d)$/, "$1")
    .replace(/^.{1,4}? ?(?=\([A-E]\) ?\S)/, "")
    .replace(/^(?:[^\s(]{1,2} ){1,3}?(?=[A-EIc]c? \S{2,}.*\d,\d{2}$)/, "").replace(/ [ÀÁÃÉÊÍ:|]$/, "").replace(/^([A-E])c /i, "$1 ").replace(/^c /, "C ")
    .replace(/^\W*(?:\S{1,3} )?(\d+ ?[xX] ?\d+,\d{2} \d+,\d{2})$/, "$1")
    .replace(/^.{0,4}?\b(poupan[cç]a imediata.*)$/i, "$1")
    .replace(/^(?:.{1,3} )?(artigos|resumo|iva descri[cç][aã]o)(?: .{1,6})?$/i, "$1")
    .replace(/^(?:.{1,3} )?(subtotal|total) (?=\d)/i, "$1 ")).filter(Boolean).join("\n");
}
/** Várias fotografias da mesma fatura comprida: retira as linhas repetidas onde uma acaba e a outra começa. */
export function juntarFotos(textos) {
  const simples = (l) => semAcentos(l).replace(/[^a-z0-9]/g, "");
  return textos.map((t) => t.split("\n")).reduce((a, b) => {
    for (let n = Math.min(a.length, b.length, 40); n > 0; n--) {
      const iguais = b.slice(0, n).filter((l, i) => simples(l) === simples(a[a.length - n + i])).length;
      if (iguais >= Math.max(1, n * 0.6)) return [...a, ...b.slice(n)];
    }
    return [...a, ...b];
  }).join("\n");
}

/** Artigos de um talão: nome, quantidade, preço por embalagem (ou por kg) e `valor` pago na linha, já com o desconto. */
export function lerTalao(texto) {
  const artigos = [];
  let pendente = null;
  const qtd = new RegExp(String.raw`^(\d+(?:[.,]\d+)?)\s*(?:kg|un)?\s*[x*]\s*(${PRECO})(?:\s*€?\s*(?:\/\s*kg)?\s*(${PRECO}))?\s*€?$`, "i");
  const linhaPreco = new RegExp(String.raw`^(.*?[a-zà-ú].*?)\s+(${PRECO})\s*€?\s*[A-E]?$`, "i");
  const centimos = (x) => Math.round(x * 100) / 100;
  const aplicar = (a, q, p, total) => {
    a.quantidade = lerNumero(q);
    a.preco = lerNumero(p);
    a.valor = total ? lerNumero(total) : centimos(a.quantidade * a.preco);
    // "4,000 X 3,49" num artigo com UN são 4 unidades, não 4 kg.
    a.a_peso = /[.,]/.test(q) && !(Number.isInteger(a.quantidade) && /\bun\s?\d*/i.test(a.nome));
  };
  // Só interessa a zona dos artigos: "Artigos"…"Resumo" (Pingo Doce) ou "IVA DESCRICAO"…"SUBTOTAL" (Continente).
  const linhas = texto.split(/\r?\n/).map((l) => l.replace(/\s+/g, " ").trim());
  const inicio = linhas.findIndex((l) => /^artigos$|^iva descri[cç][aã]o\b/i.test(l));
  const seccoes = /^artigos$/i.test(linhas[inicio] ?? "");
  const fim = linhas.findIndex((l, i) => i > inicio && /^(resumo$|subtotal\b|total a pagar\b)/i.test(l));
  let foraDaLista = false; // serviços e depósitos não são produtos
  for (const bruta of linhas.slice(inicio + 1, fim > 0 ? fim : undefined)) {
    const linha = bruta.replace(/^\(?[A-E]\)\s*/, "").replace(/^[A-EI] (?=\S{1,}.*\d[.,]\d{2}$)/, "").replace(/^º/, "");
    if (!linha) continue;
    if (seccoes && /^[A-ZÀ-Ú .+]+$/.test(linha)) { foraDaLista = /^(SERVI[CÇ]OS|DEP[OÓ]SITO)/.test(linha); pendente = null; continue; }
    if (foraDaLista || /^valor dep[oó]sito/i.test(linha)) continue;
    // Desconto imediato: pertence ao artigo de cima e vem para o total da linha.
    const menos = linha.match(/^poupan[cç]a imediata\s*\(?-?(\d+[.,]\d{2})\)?$/i);
    if (menos) {
      const a = artigos.at(-1);
      if (a) a.valor = centimos(a.valor - lerNumero(menos[1]));
      if (a) a.desconto = Math.round(((a.desconto ?? 0) + lerNumero(menos[1]) / a.quantidade) * 1e4) / 1e4;
      continue;
    }
    const m = linha.match(qtd);
    if (m) {
      const alvo = pendente ? { nome: pendente } : artigos.at(-1);
      if (alvo) aplicar(alvo, m[1], m[2], m[3]);
      if (pendente) artigos.push(alvo);
      pendente = null;
      continue;
    }
    if (IGNORAR.test(linha)) { pendente = null; continue; }
    const p = linha.match(linhaPreco);
    if (p) {
      pendente = null;
      const dentro = p[1].match(new RegExp(String.raw`^(.*?)\s+(\d+(?:[.,]\d+)?)\s*[x*]\s*(${PRECO})$`, "i"));
      const a = { nome: (dentro?.[1] ?? p[1]).trim(), quantidade: 1, preco: lerNumero(p[2]), valor: lerNumero(p[2]), a_peso: false };
      if (dentro) aplicar(a, dentro[2], dentro[3], p[2]);
      if (a.preco > 0) artigos.push(a);
    } else {
      pendente = /[a-zà-ú]{3}/i.test(linha) ? linha : null;
    }
  }
  const juntos = [];
  for (const a of artigos) {
    const igual = juntos.find((x) => x.nome === a.nome && x.preco === a.preco && !x.desconto === !a.desconto);
    if (!igual) juntos.push({ ...a });
    else {
      const q = igual.quantidade + a.quantidade;
      if (a.desconto) igual.desconto = (igual.desconto * igual.quantidade + a.desconto * a.quantidade) / q;
      igual.valor = centimos(igual.valor + a.valor);
      igual.quantidade = Math.round(q * 1000) / 1000;
    }
  }
  return juntos.map((a) => ({ ...a, ...(a.desconto ? { desconto: Math.round(a.desconto * 100) / 100 } : {}),
    embalagem: a.a_peso ? { peso_kg: 1 } : lerEmbalagem(a.nome) }));
}

// Abreviaturas dos talões. Só no início do nome, onde está o tipo de produto.
const ABREVIATURAS = [[/^l uht\b|^leite uht\b/, "leite"], [/^qj\b/, "queijo"], [/^(mant|m matinal)\b/, "manteiga"], [/^mas( mil)?\b/, "massa"], [/^(io|iog)\b/, "iogurte"],
  [/^piz\b/, "pizza"], [/^nat( uht)?\b/, "natas"], [/^fiamb\b/, "fiambre"], [/^fr(?= dodot| .*\bt\d)/, "fraldas"], [/^toa\b/, "toalhitas"], [/^porco entrec slow/, "entrecosto barbecue forno"], [/^ma\b/, "macas"], [/^frg perninha\w*|^frango pernin/, "perninhas de frango"], [/^frango bife/, "bifes de frango"], [/^tranche salmao/, "salmao"], [/^fiam\b/, "fiambre"], [/^bolac\b/, "bolachas"], [/^maio\b/, "maionese"], [/^pap hig hum/, "papel higienico humido"], [/^pap hig\b/, "papel higienico"], [/^perf\b/, "perfumador de roupa"], [/^mad\b/, "madalenas"], [/^penso\b/, "pensos"], [/^g\.?int\b|^gel int\b/, "gel intimo"], [/^pastilhas loica/, "detergente da maquina da loica pastilhas"], [/^sp mlt/, "limpa tudo em spray"], [/^tortilha\b/, "tortilhas"], [/^b aveia/, "bebida de aveia "], [/^b\.? ?(?=maria|wafer|mini)/, "bolachas "], [/^gb\b/, "gel de banho"], [/^ch\b/, "champo"],
  [/^sab l\b/, "sabonete liquido"], [/^p tom\b/, "polpa de tomate"], [/^bl wc\b/, "bloco sanitario"], [/^sals\b/, "salsichas"], [/^bov\b/, "vaca"], [/^nect\b/, "nectar"], [/^past\./, "pastilhas"],
  [/^tort\b/, "tortilhas"], [/^agua sem gas/, "agua lisa"], [/^fralda\b/, "fraldas"], [/^ovo\b/, "ovos"], [/^det (?!.*loic)/, "detergente roupa "], [/^detergente loica|^det .*loica?\b/, "detergente loica manual"], [/^frango peito/, "peito de frango"], [/^lombos de salmao/, "salmao"], [/^tom mini/, "tomate mini"]];
/** Nome do talão por extenso, sem a marca e o tamanho do fim: "QJ MOZZ RAL PD 200G" -> "Queijo mozz ral". */
export function nomePorExtenso(nome) {
  let t = semAcentos(nome).replace(/\s*\bpd\s*\d+[a-z]*$|\s*\d+([x]\d+)?\s*(kg|gr?|cl|ml|lt?|un?|d|k|m|saq)?$/, "").replace(/\b(pd|cnt|continente|emb)\b/g, " ");
  const a = ABREVIATURAS.find(([r]) => r.test(t));
  if (a) t = t.replace(a[0], a[1]);
  t = t.replace(/\bm\/g\b/, "meio gordo").replace(/\s+/g, " ").trim();
  return t ? t[0].toUpperCase() + t.slice(1) : nome;
}

const palavras = (t) => semAcentos(t).split(/[^a-z0-9]+/).filter((x) => x.length > 2);
const parecidas = (a, b) => {
  const n = Math.min(a.length, b.length);
  // Palavras curtas têm de ser iguais: "sal" não é "salmão".
  // Duas palavras compridas têm de ser quase iguais: "entrecosto" não é "entremeada" nem "entrecôte".
  const c = n >= 9 ? 8 : Math.min(n, 5);
  return a === b || (n >= 4 && a.slice(0, c) === b.slice(0, c));
};
/**
 * Parecença (0 a 1) entre um nome da fatura e um artigo. `principal` é o nome no catálogo: a primeira palavra diz o que
 * é, por isso tem de aparecer; o resto (marca, variante) serve para desempatar.
 */
export function afinidade(nome, outro, principal = outro) {
  const alvo = [...new Set([...palavras(nomePorExtenso(nome)), ...palavras(nome)])];
  const base = palavras(principal);
  const nela = (b) => alvo.some((a) => parecidas(a, b));
  const doArtigo = palavras(outro);
  const certas = alvo.filter((a) => doArtigo.some((b) => parecidas(a, b))).length;
  if (!certas || (!(base[0] && nela(base[0])) && certas < 2)) return 0;
  return (base.filter(nela).length / (base.length || 1)) * 0.6 + (certas / alvo.length) * 0.4;
}
/** Sugestão de produto para um nome abreviado do talão (o utilizador confirma). */
export function sugerirProduto(nome, produtos) {
  const alvo = [...new Set([...palavras(nomePorExtenso(nome)), ...palavras(nome)])];
  const primeira = palavras(nomePorExtenso(nome))[0];
  let melhor = null;
  for (const p of produtos) {
    const base = palavras(p.nome);
    // A primeira palavra diz o que é: "fiambre de peru" não são bifes de peru.
    if (primeira && !(base[0] && parecidas(primeira, base[0]))) continue;
    const certas = base.filter((b) => alvo.some((a) => parecidas(a, b))).length;
    const nota = certas / (base.length || 1) + (certas - 1) / 100; // em empate, o nome mais completo
    if (certas && nota >= 0.5 && (!melhor || nota > melhor.nota)) {
      const variante = p.variantes.find((v) => palavras(v).some((x) => alvo.some((a) => parecidas(a, x))));
      melhor = { nota, produto_id: p.id, variante: variante ?? p.variante_padrao, pelo_nome: !p.variantes.length || !!variante };
    }
  }
  return melhor;
}

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const DIA = String.raw`(\d{1,2})(?: ?[/.-] ?| de | )(\d{1,2}(?!\d)|(?:${MESES.join("|")})[a-zç]*)\.?(?:(?: ?[/.-] ?| de )(\d{4}|\d{2})(?!\d))?`;
/** Data de um cupão, "15/01", "04/jan." ou "4 de janeiro de 2027". Sem ano, é a mais próxima de hoje: um cupão dura poucas semanas. */
function dataDoCupao(m, hoje) {
  const dia = Number(m[1]);
  const mes = Number(m[2]) || MESES.indexOf(m[2].slice(0, 3).toLowerCase()) + 1;
  if (dia < 1 || dia > 31 || mes < 1 || mes > 12) return null;
  const em = (ano) => `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
  if (m[3]) return em(m[3].length === 2 ? `20${m[3]}` : m[3]);
  const ano = Number(hoje.slice(0, 4));
  const longe = (a) => Math.abs(Date.parse(em(a)) - Date.parse(hoje) - 60 * 864e5); // antes por vir do que passada
  return em([ano - 1, ano, ano + 1].sort((a, b) => longe(a) - longe(b))[0]);
}
/** As linhas que dizem o que é o cupão: sem o que está à volta no ecrã nem as exceções. */
function essencial(texto) {
  const linhas = texto.split(/\n/).map((l) => l.trim());
  const c = linhas.findIndex((l) => /^condi[cç][oõ]es\b/i.test(l));
  const titulo = (c < 0 ? linhas : linhas.slice(0, c)).filter((l) => /[a-zà-ú]{3}/i.test(l) && !/^cup[aã]o (ativo|ativado|dispon)|^consulte|^ativar/i.test(l));
  const frases = (c < 0 ? "" : linhas.slice(c + 1).join(" ")).split(/\.\s+(?=[A-ZÀ-Ú])/);
  return [...titulo, ...frases].filter((l) => !/n[aã]o ([eé] )?(v[aá]lid|acumul|inclui)|exce(p?to|[cç])|exclu|salvo|rutura|indispon|n[aã]o estar|v[aá]lid[oa]s? (em|nas) (todas )?as? ?lojas/i.test(l)).join("\n");
}

/** Campos de um cupão a partir do texto, ou da fotografia, da app do supermercado. */
export function lerCupao(texto, categorias, hoje) {
  const c = {};
  const t = texto.replace(/\s+/g, " ");
  const diz = essencial(texto).replace(/\s+/g, " ");
  const lojas = [["pingo-doce", /pingo ?doce|poupa mais/gi], ["continente", /\bcontinente\b/gi], ["auchan", /auchan/gi]].map(([l, r]) => [l, t.match(r)?.length ?? 0]).sort((a, b) => b[1] - a[1]);
  if (lojas[0][1]) c.loja = lojas[0][0];
  const min = t.match(/(?:≥|>=|m[ií]nim[ao]s?(?: de)?|superior(?:es)? a|igual ou superior a|a partir de)\s*(\d+(?:[.,]\d+)?)\s*(?:€|eur)/i);
  if (min) c.minimo_compra = lerNumero(min[1]);
  const semMin = min ? diz.replace(min[0], " ") : diz;
  // "Até 25%" é a promoção que já está no preço; o cupão é o "10% extra".
  const perc = semMin.match(/(\d+(?:[.,]\d+)?)\s*% ?(?:extra|adicional|desc|em cart)/i) ?? semMin.replace(/at[eé] ?\d+(?:[.,]\d+)?\s*%/gi, " ").match(/(\d+(?:[.,]\d+)?)\s*%/);
  const fixo = semMin.match(/(\d+(?:[.,]\d+)?)\s*(?:€|eur)/i);
  if (perc || fixo) {
    c.valor = lerNumero((perc ?? fixo)[1]);
// Por norma o desconto vai para o cartão: só é imediato se o cupão o disser.
    const cartao = /(em|no|para o|de) cart[aã]o|em saldo|acumul\w* (em|no) (saldo|cart)/i.test(diz);
    const imediato = !cartao && /imediat|diret[oa]|(na|em) caixa|no ato|no tal[aã]o/i.test(diz);
    c.tipo = `${perc ? "percentagem" : "valor_fixo"}_${imediato ? "imediato" : "cartao"}`;
    if (!cartao && !imediato) c.tipo_suposto = true;
  }
  const entre = t.match(new RegExp(`${DIA} ?(?:a|at[eé]|e|-|–) ?${DIA}`, "i"));
  if (entre) {
    const fim = dataDoCupao(entre.slice(3), hoje);
    let inicio = dataDoCupao(entre, hoje);
    if (fim && inicio > fim) inicio = `${inicio.slice(0, 4) - 1}${inicio.slice(4)}`;
    if (fim) Object.assign(c, { validade: fim, ...(inicio && { desde: inicio }) });
  }
  if (!c.validade) {
    const fim = [...t.matchAll(new RegExp(DIA, "gi"))].map((m) => dataDoCupao(m, hoje)).find(Boolean);
    if (fim) c.validade = fim;
  }
  if (/n[aã]o (?:[eé] )?acumul/i.test(t)) c.acumula = false;
  else if (/\bacumula(?:-se)?\b(?! (?:em|no))|acumul[aá]vel/i.test(t)) c.acumula = true;
  if (/\b(?:1 ?[ªº°a]|primeira) ?compra/i.test(t)) c.uma_vez = true;
  const limite = t.match(/(?:m[aá]ximo|limite|limitad[oa])[^.]{0,60}?\d+[^.]{0,30}/i);
  if (limite) c.limite = limite[0].trim();
  const cat = categorias.find((k) => palavras(k.nome).some((p) => palavras(diz).some((x) => parecidas(x, p))));
  if (/toda a loja|total da compra|todas as compras/i.test(diz)) c.ambito = "loja_inteira";
  else if (cat) Object.assign(c, { ambito: "categoria", alvo: cat.id });
  else if (/em compras/i.test(diz)) c.ambito = "loja_inteira";
  return c;
}

const VAZIAS = new Set("extra compra compras desconto descontos cupao cupoes ativo valido vigor gama marca todos todas toda todo artigos produtos produto loja lojas cartao saldo ate por cada unidade primeira selecao selecionados online direto imediato acumula promocao outras validade continente pingo doce auchan poupa mais total valor tem novo nova super oferta grande jan fev mar abr mai jun jul ago set out nov dez".split(" "));
/** De que marca, e com que palavra no nome, são os artigos do cupão: só o que existe mesmo à venda nessa loja. null se não se perceber. */
export function alvoDoCupao(texto, artigos) {
  const norma = (x) => palavras(x).map((p) => raiz(p));
  const diz = norma(essencial(texto));
  const tem = new Set(diz);
  const marcas = [...new Set(artigos.map((a) => a.marca).filter(Boolean))].map((m) => [m, norma(m)])
    .filter(([, p]) => p.length && p.every((x) => tem.has(x)) && !p.every((x) => VAZIAS.has(x)))
    .sort((a, b) => b[1].length - a[1].length || b[1].join("").length - a[1].join("").length);
  const marca = marcas[0]?.[0] ?? null;
  const daMarca = marca ? artigos.filter((a) => alvoApanha({ marca }, a)) : artigos;
  const nomes = daMarca.map((a) => norma(a.nome));
  const jaDito = new Set(marca ? norma(marca) : []);
  // Cada palavra do cupão que separe uns artigos dos outros ("iogurte", numa marca que também tem leite).
  let restam = nomes;
  const nome = [];
  for (const p of new Set(diz)) {
    if (p.length < 4 || VAZIAS.has(p) || jaDito.has(p) || nome.length === 3) continue;
    const com = restam.filter((n) => n.some((x) => mesmaPalavra(x, p)));
    if (com.length && com.length < restam.length) { nome.push(p); restam = com; }
  }
  if (!marca && !nome.length) return null;
  const inteira = (p) => palavras(essencial(texto)).filter((x) => raiz(x) === p)[0] ?? p;
  return { ...(marca && { marca }), ...(nome.length && { nome: nome.map(inteira).join(" ") }) };
}

// Preenchimento automático ao criar um produto: [palavras, corredor, unidade, quantidade, peso escorrido].
const PALPITES = [
  [/^massa de (pimentao|alho)/, "mercearia", "kg", 0.2], [/^miudos/, "talho-peixaria", "kg", 0.5], [/^canelone|^folhados? salgad|^massas? pronta|^refeic.*pronta/, "congelados", "kg", 0.4],
  [/^pota em cald|^cogumelos em lata/, "mercearia", "kg", 0.3, true], [/^salteado/, "congelados", "kg", 0.4],
  [/^(espetada|almondega|pato|figado|cacao|choco|pota|sapateira)s?\b/, "talho-peixaria", "kg", 0.5], [/^pessego|^nectarina|^salada embalada|^ervas/, "fruta-legumes", "kg", 0.5],
  [/^sidra|^sangria/, "bebidas", "L", 1], [/^bebidas? vegeta/, "laticinios-ovos", "L", 1], [/^pudim(?! em po)|^mousse/, "laticinios-ovos", "kg", 0.4], [/^gelatina|^pure/, "mercearia", "kg", 0.4],
  [/^bol(inh)?os?\b/, "padaria", "kg", 0.4], [/^limpeza/, "limpeza-casa", "L", 0.75],
  [/^gelados?\b/, "congelados", "L", 0.9], [/(camarao|lulas?|pota|polvo|choco|peixe|pescada|salmao|bacalhau) .*congelad/, "congelados", "kg", 0.5, true],
  [/congelad|^douradinhos|^nuggets|^batatas pre-fritas/, "congelados", "kg", 0.5],
  [/^queijo creme|^quark/, "laticinios-ovos", "kg", 0.2], [/^ameixa seca|^polpa de tomate|^cappuccino/, "mercearia", "kg", 0.3],
  [/^abobora/, "fruta-legumes", "kg", 1],
  [/^tempero|^maionese|^ketchup|^mel$|^polpa|^cappuccino|^chicoria|^caju|^tamaras|^pimentao doce|^alho moido|^noodles|^tapioca|^gelatina|^barras|^cereais|^drageias|^achocolatado/, "mercearia", "kg", 0.3],
  [/^salsichas .*lata/, "mercearia", "un", 10],
  [/^papel higienico humido|^compressas/, "higiene-pessoal", "un", 60],
  [/^gel intimo|^agua micelar|^alcool/, "higiene-pessoal", "L", 0.4],
  [/^gel sanitario/, "limpeza-casa", "L", 1], [/^bloco sanitario/, "limpeza-casa", "un", 2], [/^percarbonato/, "limpeza-casa", "kg", 0.75],
  [/^(mini )?pizza/, "mercearia", "kg", 0.4], [/^pao|^broa|^tortilha|^argolas|^madalena/, "padaria", "kg", 0.5],
  [/^salame de choc/, "mercearia", "kg", 0.3], [/^fiambre|^cubos de fiambre|^chouric|^presunto|^mortadela|^salame|^paio|^salpicao|^bacon|^vitelao|^entrecosto|^tiras de entrecosto|^douradinhos|^perninhas|^paloco/, "talho-peixaria", "kg", 0.5],
  [/^(cebola|feijao verde|brocolos|ervilhas|espinafres).*congelad|^milho cozido|^feijao verde|^cogumelos|^ameixa|^framboesa|^mirtilo|^curgete|^couve|^pera|^tomate mini/, "fruta-legumes", "kg", 0.5],
  [/^cola\b/, "bebidas", "L", 1.75],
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
  const ids = reconhecerNome(nome).map((x) => x.produto_id);
  const conhecido = PALPITE[/conserva|congelad/.test(t) ? ids.find((id) => PALPITE[id]) : ids.every((id) => PALPITE[id]) ? ids[0] : null];
  const [, categoria, metrica, quantidade, escorrido] = conhecido ? [null, ...conhecido] : PALPITES.find(([r]) => r.test(t)) ?? [null, "mercearia", "kg", 1];
  return { categoria: (categorias.find((c) => c.id === categoria) ?? categorias[0])?.id, metrica, quantidade, usa_peso_escorrido: !!escorrido };
}

/** "LEITE AGROS UHT MEIO GORDO 6X1L" → "Leite agros uht meio gordo": sem o tamanho, para também servir noutras lojas. */
export function nomeCurto(nome) {
  const t = String(nome ?? "").replace(/(\d)\s*\(\s*\d+(?:[.,]\d+)?\s*\)/g, "$1").replace(/\s*\bpack\s*\d+\b/gi, " ").replace(/\s*\b\d+\s*(?:[x*+]\s*\d+(?:[.,]\d+)?)?(?:[.,]\d+)?\s*(?:kg|grs?|g|cl|ml|lts?|l|un|unidades|doses|d|rolos)\b\.?/gi, " ").replace(/\s+/g, " ").trim();
  if (t !== t.toUpperCase()) return t || nome;
  return t.charAt(0) + t.slice(1).toLowerCase();
}

/** Resposta da Open Food Facts → { nome, marca, marcas, tamanho }, ou null se não tiver nome nem marca. É escrita por qualquer pessoa: só texto curto. */
export function lerOpenFoodFacts(d) {
  const texto = (x) => (typeof x === "string" ? x.replace(/\s+/g, " ").trim().slice(0, 80) : "");
  const p = d?.product;
  const nome = texto(p?.product_name_pt) || texto(p?.product_name);
  const marcas = texto(p?.brands).split(",").map((x) => x.trim()).filter(Boolean);
  const tamanho = texto(p?.quantity);
  return nome || marcas.length ? { nome, marca: marcas[0] ?? "", marcas, tamanho } : null;
}
/** Do nome completo para o mais curto, palavra a palavra, até `procurar` encontrar alguma coisa. */
export function encurtarAte(nome, procurar) {
  const p = nome.split(/\s+/).filter(Boolean);
  for (let n = p.length; n > 0; n--) {
    const t = p.slice(0, n).join(" ");
    const r = t.length > 2 ? procurar(t) : [];
    if (r.length) return r;
  }
  return [];
}

/** Embalagem → o que se lê nela: { n: 6, valor: 1.5, unidade: "L" }. */
export function partesDaEmbalagem(e, a_peso = false) {
  if (a_peso) return { n: 1, valor: null, unidade: "peso" };
  const arred = (x) => Math.round(x * 1000) / 1000;
  if (e?.doses > 0) return { n: 1, valor: e.doses, unidade: "dose" };
  if (e?.rolos > 0) return { n: 1, valor: e.rolos, unidade: "rolo" };
  const total = e?.volume_l ?? e?.peso_kg ?? e?.peso_escorrido_kg;
  if (!(total > 0)) return { n: 1, valor: e?.unidades ?? null, unidade: e?.unidades ? "un" : "g" };
  const n = e.unidades > 1 ? e.unidades : 1;
  const cada = total / n;
  return cada < 1 ? { n, valor: arred(cada * (e.volume_l ? 100 : 1000)), unidade: e.volume_l ? "cl" : "g" } : { n, valor: arred(cada), unidade: e.volume_l ? "L" : "kg" };
}
export function embalagemDe({ n = 1, valor, unidade }) {
  if (unidade === "peso") return { peso_kg: 1 };
  const [chave, por] = { g: ["peso_kg", 1000], kg: ["peso_kg", 1], cl: ["volume_l", 100], ml: ["volume_l", 1000], L: ["volume_l", 1], un: ["unidades", 1], dose: ["doses", 1], rolo: ["rolos", 1] }[unidade];
  const total = Math.round((n * valor * 1e5) / por) / 1e5;
  return { ...(n > 1 && /kg|volume/.test(chave) && { unidades: n }), [chave]: total };
}
/** "6 x 1,5 l" → { embalagem }. Vazio se não se perceber. */
export function lerTamanho(texto) {
  const m = String(texto ?? "").match(/(?:(\d+)\s*[x×*]\s*)?(\d+(?:[.,]\d+)?)\s*(kg|gr?|cl|ml|lt?)\b/i);
  if (!m) return {};
  const u = m[3].toLowerCase();
  const valor = Number(m[2].replace(",", "."));
  return { embalagem: embalagemDe({ n: Number(m[1]) || 1, valor: u === "ml" ? valor / 10 : valor, unidade: { gr: "g", g: "g", kg: "kg", cl: "cl", ml: "cl", l: "L", lt: "L" }[u] }) };
}
