// Preços da Madeira e dos Açores: junta o que se leu das imagens dos folhetos (ler_folhetos.py) aos artigos do Pingo Doce.
// Uso: node mcp-server/regioes.js pasta  (lê folhetos-lidos.json e escreve regioes.json)
import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { completarEscorrido, criarArtigo, criarOfertas, lerConteudo } from "../motor/ofertas-lidas.js";

const simples = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const junto = (t) => simples(t).replace(/[^a-z0-9]/g, "");
const MUDAS = new Set("de da do das dos com sem e em a o para por c p s emb embalagem embalado embalada pack unid un kg gr ml cl granel tipo origem europa".split(" "));
const palavras = (t) => simples(t).split(/[^a-z0-9]+/).filter((x) => x.length > 2 && !MUDAS.has(x) && !/\d/.test(x));

/** A leitura cola palavras ("BIFANASDEPORCO"): separam-se com as palavras que existem nos nomes dos artigos. */
export function separador(nomes) {
  const vezes = new Map(); // palavra sem acentos → { n, escrita mais comum }
  for (const n of nomes) for (const p of n.split(/[^\p{L}]+/u)) {
    if (p.length < 3 && !/^(e|a|o|de|da|do|em|no|na|ao|os|as|um|se)$/i.test(p)) continue;
    const k = simples(p);
    const v = vezes.get(k) ?? { n: 0, formas: new Map() };
    v.n++;
    v.formas.set(p.toLowerCase(), (v.formas.get(p.toLowerCase()) ?? 0) + (/[\u00c0-\u00ff]/.test(p) ? 3 : 1));
    vezes.set(k, v);
  }
  const forma = (k) => [...vezes.get(k).formas].sort((a, b) => b[1] - a[1])[0][0];
  const custo = (k) => (vezes.has(k) ? 12 - Math.log2(vezes.get(k).n + 1) - k.length * 0.35 : Infinity);
  const partir = (t) => {
    const melhor = [{ c: 0, ps: [] }];
    for (let i = 1; i <= t.length; i++) for (let j = Math.max(0, i - 18); j < i; j++) {
      if (!melhor[j]) continue;
      const k = t.slice(j, i);
      const c = melhor[j].c + custo(k);
      if (Number.isFinite(c) && (!melhor[i] || c < melhor[i].c)) melhor[i] = { c, ps: [...melhor[j].ps, k] };
    }
    return melhor[t.length]?.ps;
  };
  return (texto) => texto.replace(/(\d)\s?[lI1]t\b/g, "$1 L").replace(/(\p{L})([CP]\/)(?=\p{L})/gu, "$1 $2").replace(/(\p{L})(\d+\s?(?:cl|ml|g|kg)\b)/giu, "$1 $2").replace(/\p{L}+/gu, (p) => {
    const k = simples(p);
    if (k.length < 2) return p.toLowerCase();
    return vezes.has(k) ? forma(k) : partir(k)?.map(forma).join(" ") ?? p.toLowerCase();
  }).replace(/\s+/g, " ").trim().replace(/^./, (x) => x.toUpperCase());
}

const perto = (a, b, folga) => Math.abs(a / b - 1) <= folga;
/** Mesmo tamanho: ao kg com ao kg, e as embalagens com a mesma quantidade. */
function mesmoTamanho(a, b) {
  if (a.a_peso || b.a_peso) return Boolean(a.a_peso && b.a_peso);
  const medida = ["peso_kg", "volume_l", "doses", "rolos", "unidades"].find((m) => a.embalagem[m] && b.embalagem[m]);
  return Boolean(medida) && perto(a.embalagem[medida], b.embalagem[medida], 0.03);
}

/**
 * Para cada artigo do folheto, os do site que são o mesmo: marca igual e o mesmo tamanho, ou nome igual, sempre com um preço
 * normal parecido. "Todas as variedades" apanha todas. Sem nenhum, fica só com o nome do folheto.
 */
export function ligarFolheto(lidos, catalogo, separar) {
  const prontos = catalogo.map((a) => ({ a, ps: palavras(a.nome), marca: junto(a.marca ?? "") })).filter((x) => x.ps.length);
  return lidos.map((l) => {
    const nome = separar(l.nome).replace(/\b(a granel|todas as variedades|origem:? europa)\b/gi, " ").replace(/\s+/g, " ").trim();
    const c = lerConteudo({ nome: l.nome.replace(/(\d)\s?[lI1]t\b/g, "$1 L"), preco: l.preco, por_medida: l.por === "kg" ? { valor: l.preco, por: "kg" } : null }) ?? { embalagem: {}, a_peso: l.por === "kg" };
    if (l.por === "kg") Object.assign(c, { a_peso: true, embalagem: { peso_kg: 1 } });
    const cola = junto(l.nome);
    const suas = new Set(palavras(nome));
    const servem = prontos.flatMap(({ a, ps, marca }) => {
      if (!mesmoTamanho(c, a) || !perto(a.preco_normal, l.antes, 0.25)) return [];
      const comMarca = marca.length > 2 && marca !== "pingodoce" && cola.includes(marca);
      if (marca && marca !== "pingodoce" && !comMarca) return []; // o folheto diz sempre a marca, menos a da loja
      const tem = ps.filter((p) => cola.includes(p) || (p.length > 5 && cola.includes(p.slice(0, -1)))).length;
      const nota = tem / ps.length;
      const suasLa = [...suas].filter((p) => junto(`${a.nome} ${a.marca ?? ""}`).includes(p)).length / Math.max(1, suas.size);
      return nota >= (comMarca ? 0.5 : 0.75) && suasLa >= 0.5 ? [{ a, nota: nota + suasLa + (perto(a.preco_normal, l.antes, 0.02) ? 0.5 : 0) }] : [];
    }).sort((x, y) => y.nota - x.nota);
    const varias = /variedades|\//i.test(l.nome.replace(/\bC\/|\bP\//gi, ""));
    const ids = servem.filter((x) => (varias ? x.nota >= servem[0].nota - 0.5 : x === servem[0])).map((x) => x.a.id);
    return { ...l, nome, embalagem: c.embalagem, a_peso: Boolean(c.a_peso), ids };
  });
}

// Pelo nome só entram nas contas os frescos ao kg: "Batatas Pringles" não são batatas.
const DUVIDOSO = /vinho|pringles|cozid|costa|temperad|\/ /i;
export function precosDoFolheto(folheto, ligados, produtos, data) {
  const precos = {};
  const artigos = [];
  const ofertas = [];
  const vistos = new Set(); // o mesmo artigo aparece na capa e lá dentro
  ligados.forEach((l, i) => {
    const k = `${l.nome}|${l.preco}`;
    if (vistos.has(k)) return;
    vistos.add(k);
    if (l.ids.length) { for (const id of l.ids) precos[id] = [l.antes, l.preco]; return; }
    const a = { loja: "pingo-doce", id: `folheto-${folheto.regiao}-${folheto.inicio}-${i}`, nome: l.nome, marca: "", preco: l.preco, preco_normal: l.antes, url: folheto.url, por_medida: l.por === "kg" ? { valor: l.preco, por: "kg" } : null };
    const pronto = criarArtigo(a);
    if (!pronto || (!l.a_peso && !Object.keys(l.embalagem).length && palavras(l.nome).length < 3)) return;
    artigos.push({ ...pronto, embalagem: Object.keys(l.embalagem).length ? l.embalagem : { unidades: 1 }, a_peso: l.a_peso });
    if (l.a_peso && !DUVIDOSO.test(l.nome)) ofertas.push(...criarOfertas({ ...a, url: null }, produtos, data).filter((o) => o.a_peso && (!/congelad/.test(o.produto_id) || /congelad/i.test(l.nome))).map((o) => ({ ...o, url: folheto.url })));
  });
  return { ...Object.fromEntries(["url", "nome", "regiao", "inicio", "fim"].map((k) => [k, folheto[k]])), precos, artigos, ofertas };
}

async function correr(pasta) {
  const ler = async (f) => JSON.parse(await readFile(`${pasta}/${f}`, "utf8").catch(() => "null"));
  const { produtos: lista } = JSON.parse(await readFile(new URL("../data/db.json", import.meta.url), "utf8"));
  const produtos = new Map(lista.map((p) => [p.id, p]));
  const hoje = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Lisbon" });
  const catalogo = new Map(Object.entries(await ler("estado-pingo-doce.json") ?? {}).filter(([, a]) => a.nome)
    .flatMap(([id, a]) => { const x = criarArtigo({ ...a, id, loja: "pingo-doce" }); return x ? [[id, x]] : []; }));
  for (const a of (await ler("artigos.json"))?.artigos ?? []) if (a.loja === "pingo-doce") catalogo.set(String(a.id), a);
  const todos = [...catalogo.values()];
  const separar = separador(todos.flatMap((a) => [a.nome, a.marca ?? ""]));
  const folhetos = ((await ler("folhetos-lidos.json"))?.folhetos ?? []).filter((f) => f.fim >= hoje && f.artigos.length)
    .map((f) => { const r = precosDoFolheto(f, ligarFolheto(f.artigos, todos, separar), produtos, hoje); return { ...r, ofertas: completarEscorrido(r.ofertas, lista) }; });
  await writeFile(`${pasta}/regioes.json`, JSON.stringify({ versao: 1, gerado: new Date().toISOString(), folhetos }));
  // Na lista dos folhetos passam a ter artigos, para se verem os preços.
  const nomes = await ler("folhetos.json");
  for (const f of folhetos) {
    const n = nomes?.folhetos.find((x) => x.url === f.url);
    if (n) n.artigos = [...Object.keys(f.precos), ...f.artigos.map((a) => a.id)];
    console.log(`${f.nome}: ${Object.keys(f.precos).length} artigos do site, ${f.artigos.length} só do folheto, ${f.ofertas.length} no catálogo`);
  }
  if (nomes) await writeFile(`${pasta}/folhetos.json`, JSON.stringify(nomes));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await correr(process.argv[2]);
