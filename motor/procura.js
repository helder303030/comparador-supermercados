// Procura por nome nos artigos de todas as lojas: melhor preço por medida, sem e com os descontos ligados.
import { cent } from "./util.js";
import { cupaoValido, custoPor, otimizarDescontos } from "./descontos.js";
import { carteira } from "./cartoes.js";
import { escolher } from "./ofertas-lidas.js";
import { REGRAS } from "./regras.js";
import { eMarcaPropria } from "./escolhas.js";
import { limiteDoBonus, perfilAtivo } from "./orcamento.js";

/** Produtos sem regra no catálogo: os criados pela pessoa. */
export const eProprio = (p) => !REGRAS[p.id];

const semAcentos = (t) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
// Por ordem de preferência: doses e rolos dizem mais do que litros ou unidades.
const MEDIDAS = [["dose", ["doses"]], ["rolo", ["rolos"]], ["kg", ["peso_escorrido_kg", "peso_kg"]], ["L", ["volume_l"]], ["m", ["metros"]], ["un", ["unidades"]]];
export const palavras = (t) => semAcentos(t).split(/[^a-z0-9%]+/).filter((x) => x && !["de", "do", "da", "com", "e", "em", "para"].includes(x));
export const raiz = (p) => (p.length > 4 ? p.replace(/(oes|aes|aos|ao)$/, "a").replace(/e?s$/, "") : p);

const AGUA = /\b(de |da )?nascente\b|\bmineral\b|\bnatural\b|\blisa\b|\bsem gas\b|\bs\/ ?gas\b/g;
const OUTRA_AGUA = /(com|c\/?) ?gas\b|gaseif|gasoc|pedras|frize|tonica|coco|sabor|limao|frut|micelar|aroma|destil|oxigen|ferro|toucador|colonia|rosas|perfum|termal/;
/** Cada loja chama à mesma água "sem gás", "de nascente", "mineral natural" ou "lisa". Fica sempre "agua … lisa"; os outros nomes não mudam (null). */
export function aguaLisa(nome) {
  const t = semAcentos(nome).trim();
  return /^agua\b/.test(t) && t.search(AGUA) > 0 && !OUTRA_AGUA.test(t) ? `${t.replace(AGUA, " ").replace(/\s+/g, " ").trim()} lisa` : null;
}

/** Embalagem do artigo. Na polpa de tomate umas lojas dizem litros e outras quilos, e é praticamente o mesmo: ficam as duas medidas. */
export function comPolpa({ nome, embalagem: e }) {
  if (!e || (e.peso_kg > 0) === (e.volume_l > 0) || !/^(polpa|passata)\b.*\btomate/.test(semAcentos(nome).trim())) return e;
  return { ...e, peso_kg: e.peso_kg ?? e.volume_l, volume_l: e.volume_l ?? e.peso_kg };
}

/** Preços do artigo por todas as medidas que a embalagem indica: { kg: 2.5, un: 0.3 }. */
export function precosPorMedida(a) {
  const preco = a.preco_imediato ?? a.preco_normal;
  return Object.fromEntries(MEDIDAS.flatMap(([m, campos]) => {
    // Mais de 30 kg ou litros é engano da página (300 g lidos como 300 kg) ou a capacidade de um saco.
    const c = campos.map((k) => a.embalagem?.[k]).find((v) => v > 0 && !(["kg", "L"].includes(m) && v > 30));
    return c ? [[m, preco / c]] : [];
  }));
}

/**
 * Quanto se paga de facto por cada euro de compras nesta loja, com as promoções, os cupões de loja inteira
 * e a forma de pagamento ligados. `compras` é o valor de compras com que se fez a conta.
 */
const taxasFeitas = new Map(); // só muda com os descontos: não se repete por cada artigo
export function taxaDaLoja(db, loja, hoje, { excluido = false } = {}) {
  const perfil = { ...perfilAtivo(db, loja, hoje), cartoes: carteira(db, hoje) };
  const patamares = (perfil.camada_c?.patamares ?? []).filter((p) => p.ativo !== false);
  const teto = db.definicoes?.lojas?.[loja]?.teto_compras;
  const compras = teto ?? (Math.max(0, ...patamares.map((p) => limiteDoBonus(perfil, p) ?? 0)) || Math.max(0, ...patamares.map((p) => p.limiar)) || 100);
  const criterio = db.definicoes?.criterio_comparacao ?? "com_combustivel";
  const cupoes = (db.cupoes ?? []).filter((c) => c.ambito === "loja_inteira" && cupaoValido(c, loja, hoje));
  const chave = JSON.stringify([loja, hoje, excluido, perfil, teto, criterio, cupoes]);
  if (taxasFeitas.has(chave)) return taxasFeitas.get(chave);
  const produto = { id: "", categoria: "", excluido_campanha: excluido };
  const taxaPara = (valor) => {
    // Compras em parcelas de 1 €, para se poderem dividir pelos cartões como numa compra a sério.
    const parcelas = Math.max(1, Math.min(200, Math.round(valor)));
    const total = cent(valor);
    const grupos = Array.from({ length: parcelas }, (_, i) => ({ unidades: 1, retorno: 0, produto, oferta: { loja },
      valor: Math.floor((total * (i + 1)) / parcelas) - Math.floor((total * i) / parcelas) }));
    return custoPor(criterio, otimizarDescontos(grupos, cupoes, perfil, criterio)) / total;
  };
  // Se o mesmo desconto já se consegue com menos compras (100 € em vez de 200 €), é esse valor que se indica.
  // Uma percentagem (ex.: 10% do Continente Carrega) vale para qualquer compra: `compras` = 0.
  const fixo = cupoes.some((c) => c.tipo.startsWith("valor_fixo")) || (perfil.camada_a ?? []).some((d) => d.ativo !== false && d.modo === "valor");
  const qualquer = fixo ? [] : [{ taxa: taxaPara(10), compras: 0 }];
  const valores = [...new Set([...(teto ? [] : patamares.map((p) => p.limiar).filter((v) => v > 0 && v < compras)), compras])].sort((a, b) => a - b);
  const r = Object.freeze([...qualquer, ...valores.map((v) => ({ taxa: taxaPara(v), compras: v }))].reduce((a, b) => (b.taxa < a.taxa - 1e-9 ? b : a)));
  if (taxasFeitas.size > 60) taxasFeitas.clear();
  taxasFeitas.set(chave, r);
  return r;
}

// Muitos congelados não o dizem no nome ("ERVILHAS AUCHAN 1KG"): sabe-se pelo corredor. "Descongelado" não conta.
const CONGELADO = /[/-]congelad[oa]s?\//;
const memoria = new WeakMap(); // as palavras de cada artigo só se partem uma vez: a procura corre a cada letra
function palavrasDe(a) {
  if (!memoria.has(a)) memoria.set(a, palavras(`${a.nome} ${a.marca ?? ""}${CONGELADO.test(a.url ?? "") || /ultra ?congelad/i.test(a.nome) ? " congelados congeladas" : ""}${aguaLisa(a.nome) ? " sem gas nascente mineral natural lisa" : ""}`));
  return memoria.get(a);
}
const contem = (p, alvo) => alvo.every((x) => p.some((y) => (/^\d+$/.test(x) ? y === x : y.startsWith(x))));

/** Parte os nomes em palavras aos poucos, para o telemóvel não parar. */
export async function prepararNomes(artigos) {
  for (let i = 0; i < artigos.length; i += 2500) {
    for (const a of artigos.slice(i, i + 2500)) palavrasDe(a);
    await new Promise((r) => setTimeout(r, 0));
  }
}
// Alimentos que também dão nome ou sabor a outros: "vinagre de vinho", "polpa de tomate" e "bolachas de manteiga" não são vinho, tomate nem manteiga.
const INGREDIENTES = new Set("vinho leite arroz tomate manteiga chocolate cacau cafe milho coco maca manga laranja limao pera uva morango banana ananas pessego aveia soja queijo iogurte creme natas cebola alho cenoura batata abobora cogumelos feijao grao ervilhas espinafres sal acucar mel azeite oleo vinagre agua cerveja sidra sumo cha fruta frutos amendoim amendoa azeitona pimentao pepino ovos pao massa cereais atum salmao bacalhau camarao pescada sardinha polvo frango peru porco vaca pato carne peixe fiambre chourico presunto bacon".split(" ").map(raiz));
// Cortes, embalagens e formatos: "peito de frango" é frango, "garrafa de água" é água.
const PARTES = new Set("rabos figados pedacos filete filetes lombo lombos lombinhos posta postas tranche tranches medalhao medalhoes miolo peito perna pernas perninhas coxa coxas asas bife bifes bifinhos costeletas entrecosto entremeada tiras cubos rodelas folhas cabeca caras tentaculos dentes tablete tabletes barra pepitas gomos fatias mini maxi pack conjunto kit saco saca saqueta saquetas lata latas garrafa garrafas garrafao caixa frasco pacote bolsa balde emb embalagem cuvete rolo dose doses meia meio novo nova trinca".split(" ").map(raiz));
/** O nome começa pelo que se procura? Antes dele só pode vir a marca, o corte ou a embalagem. */
function comecaPor(a, w, alvo) {
  if (w[0]?.startsWith(alvo[0])) return true;
  if (!w[1]?.startsWith(alvo[0])) return false;
  return !INGREDIENTES.has(alvo[0]) || PARTES.has(raiz(w[0])) || alvo.some((x) => w[0].startsWith(x)) || palavras(a.marca).includes(w[0]);
}
const semTamanho = (t) => new Set(palavras(t).filter((x) => !/\d/.test(x)).map(raiz));
/** "Vinho Branco Pingo Doce" é mesmo esse artigo da marca da loja, e não o "Vinho Branco Dão Pingo Doce". */
function eEsteMesmo(p, a) {
  if (!eMarcaPropria(a)) return false;
  const [x, y] = [semTamanho(p.nome), semTamanho(`${a.nome} ${a.marca ?? ""}`)];
  return x.size === y.size && [...x].every((k) => y.has(k));
}
const ANIMAIS = /\/animais\/|\/activpet\//;
/**
 * Preços para produtos sem regra (os criados pela pessoa): artigos com todas as palavras do nome, a primeira logo no início.
 * `artigos_juntos` são os que a pessoa escolheu como iguais, mesmo com outro nome.
 * `artigos_fora` do produto tira os que a pessoa disse que não são ("loja|número").
 */
export function ofertasPorNome(produtos, artigos, hoje) {
  const ofertas = produtos.flatMap((p) => {
    const alvo = palavras(p.nome).map(raiz);
    if (!alvo.length || alvo.join("").length < 3) return [];
    const oposto = contrario(p.nome);
    const fora = new Set(p.artigos_fora ?? []);
    const juntos = new Set(p.artigos_juntos ?? []);
    const animais = /animal|animais/.test(p.categoria ?? "") || /\b(gatos?|cao|caes|ca[ce]horros?)\b/.test(semAcentos(p.nome));
    const servem = artigos.filter((a) => {
      if (fora.has(`${a.loja}|${a.id}`)) return false;
      if (juntos.has(`${a.loja}|${a.id}`)) return (a.preco_imediato ?? a.preco_normal) > 0;
      if (p.so_juntos) return false; // "Só este artigo": nem outro tamanho nem o refil
      const w = palavrasDe(a);
      return comecaPor(a, w, alvo) && contem(w, alvo) && !oposto(a)
        && (animais || !a.animais && !ANIMAIS.test(a.url ?? ""));
    });
    const certas = new Set(servem.filter((a) => eEsteMesmo(p, a)).map((a) => a.loja));
    return servem.filter((a) => (a.preco_imediato ?? a.preco_normal) > 0 && (!certas.has(a.loja) || juntos.has(`${a.loja}|${a.id}`) || eEsteMesmo(p, a))).flatMap((a) => {
      const variante = p.variantes?.length ? p.variantes.find((v) => contem(palavrasDe(a), palavras(v).map(raiz))) : null;
      if (variante === undefined) return [];
      const embalagem = { ...(juntos.has(`${a.loja}|${a.id}`) ? comPolpa(a) : a.embalagem) };
      if (p.metrica === "un" && !a.a_peso) embalagem.unidades ??= 1;
      return [{ id: `auto-${a.loja}-${a.id}-${p.id}`, loja: a.loja, produto_id: p.id, variante, marca: a.marca ?? "", nome: a.nome, data: a.lido ?? hoje, preco_normal: a.preco_normal, preco_imediato: a.preco_imediato,
        retorno_cartao: 0, embalagem, a_peso: a.a_peso, promocao_quantidade: null, esgotado: Boolean(a.esgotado), patrocinado: false, url: a.url, imagem: a.imagem ?? null, automatico: true, por_nome: true }];
    });
  });
  return escolher(ofertas, new Map(produtos.map((p) => [p.id, p]))).ofertas;
}
/** Comida de animais só aparece se for pedida ("arroz para cão") ou se não houver mais nada com esse nome ("whiskas"). */
export function semAnimais(artigos, termo) {
  if (/\b(gatos?|cao|caes|ca[ce]horros?|animal|animais|passaros?)\b/.test(semAcentos(termo))) return artigos;
  const pessoas = artigos.filter((a) => !a.animais && !ANIMAIS.test(`${a.url ?? ""}-${/activpet/i.test(a.marca ?? "") ? "/animais/" : ""}`));
  return pessoas.length ? pessoas : artigos;
}
/** "com gás" não é "sem gás", nem o contrário. */
function contrario(termo) {
  const m = semAcentos(termo).match(/\b(com|sem) ([a-z]{3,})/);
  const r = m && new RegExp(`\\b${m[1] === "com" ? "sem" : "(com|c)"}[ /]${m[2]}`);
  return (a) => !!r && r.test(semAcentos(a.nome));
}
/** Enquanto se escreve: artigos com palavras começadas pelas letras escritas. Primeiro os que começam por elas, alternando as lojas. */
export function sugerir(artigos, termo, max = 24) {
  const alvo = palavras(termo);
  if (!alvo.length || alvo.join("").length < 2) return [];
  const oposto = contrario(termo);
  const servem = semAnimais(artigos.filter((a) => !a.esgotado && contem(palavrasDe(a), alvo) && !oposto(a)), termo);
  const lojas = {};
  return servem.map((a) => ({ a, fora: palavrasDe(a)[0].startsWith(alvo[0]) ? 0 : 1 }))
    .map((x) => ({ ...x, vez: (lojas[`${x.a.loja}${x.fora}`] = (lojas[`${x.a.loja}${x.fora}`] ?? 0) + 1) }))
    .sort((x, y) => x.fora - y.fora || x.vez - y.vez).slice(0, max).map((x) => x.a);
}
/**
 * O mesmo, para a Lista e o Catálogo, com um pouco de cada tipo: "pota" mostra a fresca, os tentáculos, as tiras e as latas, e não só os
 * nomes que começam por "pota". Vêm todos; quem mostra escolhe quantos.
 */
export function sugerirVariados(artigos, termo) {
  const todos = sugerir(artigos, termo, Infinity);
  const alvo = palavras(termo).map(raiz);
  const inteira = (w) => w.some((x) => raiz(x) === alvo[0]);
  const ha = todos.some((a) => inteira(palavrasDe(a))); // "pota" não é "potato"; a meio de escrever ainda não há palavra inteira
  const grupos = new Map(); // loja e distância ao que se escreveu → tipo → artigos
  for (const a of todos) {
    const w = palavrasDe(a);
    const fora = (comecaPor(a, w, alvo) ? 0 : 1) + (ha && !inteira(w) ? 2 : 0);
    const dele = w[0].startsWith(alvo[0]);
    const tipo = dele ? w.find((x) => !/\d/.test(x) && !alvo.some((y) => x.startsWith(y))) ?? "" : w[0];
    const k = `${a.loja}|${fora}`;
    if (!grupos.has(k)) grupos.set(k, { fora, tipos: new Map() });
    const { tipos } = grupos.get(k);
    const t = `${dele}|${raiz(tipo)}`;
    if (!tipos.has(t)) tipos.set(t, { dele, lista: [] });
    tipos.get(t).lista.push(a);
  }
  return [...grupos.values()].flatMap(({ fora, tipos }) => {
    const ordem = [...tipos.values()].sort((x, y) => y.lista.length - x.lista.length);
    const k = ordem.findIndex((x) => x.dele); // primeiro um que comece pelo que se escreveu
    if (k > 0) ordem.unshift(...ordem.splice(k, 1));
    return ordem.flatMap(({ lista }, i) => lista.map((a, n) => ({ a, n, i }))).sort((x, y) => x.n - y.n || x.i - y.i).map(({ a }, vez) => ({ a, fora, vez }));
  }).sort((x, y) => x.fora - y.fora || x.vez - y.vez).map((x) => x.a);
}
/** Palavras a procurar para comparar um artigo com os parecidos: "Refrigerante Coca-Cola Zero 1L" → "refrigerante coca". */
export const termoDe = (a) => palavrasDe(a).filter((p) => !/\d/.test(p)).slice(0, 2).join(" ");

/** Artigos cujo nome ou marca tem todas as palavras escritas, do mais barato para o mais caro na medida que mais têm em comum. */
export function procurar(db, artigos, termo, { hoje }) {
  const alvo = palavras(termo).map(raiz);
  if (!alvo.length) return null;
  const oposto = contrario(termo);
  const serve = (a) => contem(palavrasDe(a), alvo) && !oposto(a);
  const linhas = semAnimais(artigos.filter((a) => !a.esgotado && (a.preco_imediato ?? a.preco_normal) > 0 && serve(a)), termo)
    .map((a) => ({ artigo: a, precos: precosPorMedida(a) })).filter((l) => Object.keys(l.precos).length);
  if (!linhas.length) return { medida: null, linhas: [], semMedida: 0, taxas: {}, melhor: null, melhorComDescontos: null };
  // Basta metade indicar doses ou rolos para se comparar por aí; senão, a medida que mais artigos têm.
  const quantos = (m) => linhas.filter((l) => l.precos[m]).length;
  const medida = ["dose", "rolo"].find((m) => quantos(m) >= linhas.length / 2)
    ?? MEDIDAS.map(([m]) => m).toSorted((a, b) => quantos(b) - quantos(a))[0];
  const taxas = Object.fromEntries([...new Set(linhas.map((l) => l.artigo.loja))].map((l) => [l, taxaDaLoja(db, l, hoje)]));
  const comparaveis = linhas.filter((l) => l.precos[medida]).map((l) => ({ ...l, valor: l.precos[medida], com_descontos: l.precos[medida] * taxas[l.artigo.loja].taxa }))
    .sort((a, b) => a.valor - b.valor);
  return { medida, linhas: comparaveis, semMedida: linhas.length - comparaveis.length, taxas, melhor: comparaveis[0],
    melhorComDescontos: comparaveis.toSorted((a, b) => a.com_descontos - b.com_descontos)[0] };
}

/**
 * Para cada artigo da lista: a loja com o melhor preço e a que mais poupa com os descontos ligados,
 * supondo que as compras chegam ao valor de que as promoções precisam. Usa os artigos já escolhidos no orçamento.
 */
export function pouparPorArtigo(db, orcamento, itens, { hoje }) {
  const taxas = new Map();
  const taxa = (loja, excluido) => {
    const k = `${loja}|${excluido}`;
    if (!taxas.has(k)) taxas.set(k, taxaDaLoja(db, loja, hoje, { excluido }));
    return taxas.get(k);
  };
  return itens.flatMap((item) => {
    const excluido = !!db.produtos.find((p) => p.id === item.produto_id)?.excluido_campanha;
    const linhas = orcamento.lojas.flatMap((l) => l.linhas.filter((x) => x.produto_id === item.produto_id && x.variante === (item.variante ?? null)).map((x) => ({ loja: l.loja, x })));
    if (!linhas.length) return [];
    // Compara-se pela medida; se as lojas não indicarem a mesma, pelo que se paga.
    const { metrica } = linhas[0].x;
    const mesma = linhas.every(({ x }) => x.metrica === metrica);
    const opcoes = linhas.map(({ loja, x }) => {
      const t = taxa(loja, excluido);
      const valor = mesma ? x.precos_unitarios[metrica] : x.valor;
      // Já sem o cupão deste produto ou marca e sem o saldo em cartão que ele dá.
      const fica = x.precos_unitarios[x.metrica] * x.traz || x.valor;
      return { fica, loja, oferta_id: x.oferta_id, nome: x.nome || x.marca || "", valor, com_descontos: valor * t.taxa, compras: t.compras, traz: x.traz, total: x.valor, total_com_descontos: fica * t.taxa };
    });
    const menor = (k) => opcoes.reduce((a, b) => (b[k] < a[k] - 1e-9 ? b : a));
    return [{ produto_id: item.produto_id, variante: item.variante ?? null, metrica: mesma ? metrica : null, opcoes, melhor: menor("valor"), melhorComDescontos: menor("com_descontos") }];
  });
}

/**
 * Porque ganha um artigo que custa mais na etiqueta: traz mais, e cada litro, kg, dose… sai mais barato; ou tem um cupão ou saldo em cartão (`fica`). null se não for o caso.
 * `opcoes` e `metrica` de `pouparPorArtigo`; `k` e `t`: "valor" e "total", ou os mesmos com descontos.
 */
export function porqueGanha({ opcoes, metrica }, k = "valor", t = "total") {
  if (!metrica || opcoes.length < 2) return null;
  const a = opcoes.reduce((x, y) => (y[k] < x[k] - 1e-9 ? y : x));
  const b = opcoes.filter((x) => x !== a && x[t] < a[t] - 0.005 && x.traz > 0 && a.traz > x.traz * 1.005 && x[k] > a[k] * 1.0005).sort((x, y) => x[t] - y[t])[0];
  if (b) return { metrica, loja: a.loja, mais: Math.round((a[t] - b[t]) * 100) / 100, traz: a.traz, cada: a[k], outra: { loja: b.loja, traz: b.traz, cada: b[k] } };
  const c = opcoes.filter((x) => x !== a && x[t] < a[t] - 0.005 && x[k] > a[k] * 1.0005).sort((x, y) => x[t] - y[t])[0];
  return c && t === "total" && a.fica < a.total - 0.005 ? { loja: a.loja, total: a.total, fica: a.fica, outra: { loja: c.loja, total: c.total } } : null;
}

/**
 * Lojas onde a conta sobe só porque a embalagem traz mais: por kg, litro, dose… custa o mesmo (até 1% de diferença).
 * Cebola: 400 g a 0,99 € e 600 g a 1,49 €. Não repete a que já ganha (`porqueGanha`).
 */
export function maisPelaQuantidade(r) {
  const { opcoes, metrica } = r;
  if (!metrica || opcoes.length < 2) return [];
  const b = opcoes.reduce((x, y) => (y.total < x.total - 0.005 ? y : x));
  const ganha = porqueGanha(r)?.loja;
  return opcoes.filter((a) => a !== b && a.loja !== ganha && a.total > b.total + 0.005 && b.traz > 0 && a.traz > b.traz * 1.02 && a.valor <= b.valor * 1.01)
    .map((a) => ({ igual: a.valor > b.valor * 0.99, metrica, loja: a.loja, mais: Math.round((a.total - b.total) * 100) / 100, traz: a.traz, cada: a.valor, outra: { loja: b.loja, traz: b.traz, cada: b.valor } }));
}
