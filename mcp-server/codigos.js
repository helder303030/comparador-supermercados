// Percorre, devagar, as páginas de produto de supermercado (consumíveis) do mapa de cada site: código de barras, nome, tamanho, fotografia e preço.
// Uso: node mcp-server/codigos.js pasta [minutos] [loja]   (continua do que lá estiver)
// Escreve na pasta: estado-<loja>.json (tudo o que se leu), nomes-<loja>.json (para a procura por nome) e
// ean/00.json … ean/99.json (artigos do Auchan pelos 2 últimos algarismos do código: a app só descarrega o que precisa).
// Para atualizar basta voltar a correr: os produtos novos são lidos primeiro e os que saíram do site são retirados.
// Só o Auchan publica códigos de barras. O Continente não permite leituras automáticas e fica de fora.
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { abrirSite } from "./rede.js";
import { decifrar, lerProduto, REGRA_AUCHAN } from "./sites.js";
import { reconhecer } from "../motor/regras.js";
import { criarArtigo } from "../motor/ofertas-lidas.js";

export const LOJAS = {
  auchan: { loja: "auchan", base: "https://www.auchan.pt", mapas: ["/sitemap_0-product.xml", "/sitemap_1-product.xml"], seccao: /auchan\.pt\/pt\/([^/]+)\//, id: /\/(\d+)\.html$/,
    ordem: ["bebidas-e-garrafeira", "alimentacao", "produtos-frescos", "congelados", "limpeza-e-cuidados-do-lar", "o-mundo-do-bebe", "beleza-e-higiene", "biologicos-e-alternativas", "animais"],
    // De secções que não são de supermercado, só isto: descartáveis, guardanapos, velas, pilhas, promoções…
    tambem: /\/casa-e-jardim\/(artigos-de-festa-e-descartaveis\/(copos|velas|guardanapos|tacas-e-caixas)|aquecimento\/lenha|cozinha\/jarros-e-filtro-de-agua\/(conjunto-\d-)?filtros?-|decoracao\/velas|limpeza-e-lavandaria\/limpeza-da-casa|cozinha\/conservacao|mesa\/toalhas|pilhas-[^/]*\/(lampadas|pilhas))|\/pt\/(promocoes|campanhas|sabores-auchan|produtos-locais|iva-zero|natal|fim-de-ano)[^/]*\/|\/animais\/.*\/(snacks-e-adventos|(gaiolas-e-)?acessorios[^/]*\/(areia|absorvente|aparas))/,
    fora: /\/(maquilhagem|perfumes|presentes-natal|suplementos-e-nutricao|suplementos-desportivos|medicamentos[^/]*|dermocosmetica|(?!acessorios-(de-limpeza|banho)\/)acessorios[^/]*|natal-para-cao-e-gato|tetinas-e-biberons|biberoes-e-chupetas|chupetas|gravidez-e-pos-parto|escovas-de-dentes-eletricas|quarto-do-bebe|viagens-e-passeios|pratos-talheres[^/]*|maquilhagem-e-perfumes)\// },
  "pingo-doce": { loja: "pingo-doce", base: "https://www.pingodoce.pt", mapas: ["/home/sitemap_0-product.xml", "/home/sitemap_1-product.xml"], seccao: /\/produtos\/([^/]+)\//, id: /-(\d+)\.html$/,
    ordem: ["aguas-sumos-e-refrigerantes", "mercearia", "iogurtes-e-sobremesas", "leite-e-bebidas-vegetais", "charcutaria-e-queijos", "bolachas-cereais-e-guloseimas", "congelados", "frutas-e-vegetais", "talho", "peixaria", "padaria-e-pastelaria",
      "cafe-cha-e-achocolatados", "manteiga-margarina-e-natas", "ovos", "limpeza", "higiene-pessoal-e-beleza", "bebe-e-crianca", "take-away", "alternativas-alimentares", "cervejas-e-sidras", "vinhos", "espirituosas", "animais", "promocoes", "as-nossas-marcas", "natal-e-ano-novo", "pascoa", "santos-populares"],
    tambem: /\/casa-e-eletrodomesticos\/(acendalhas|ambientadores|artigos-de-festa|guardanapos|inseticidas|pilhas|cozinha\/conservacao-de-alimentos|eletrodomesticos\/cuidados-da-casa\/(kit-anti|recarga)|auto-jardim-e-bricolagem\/[^/]*(ambientador|acendalha|carvao|lenha))|\/sacos-e-sacos-de-compras\/|\/parafarmacia\/bebe/,
    fora: /\/(regresso-as-aulas|chupetas-e-acessorios)\// },
};
const HORAS_COMUNS = 7; // catálogo e produtos comuns: três vezes por dia
const HORAS_RESTO = 22; // todos os outros: uma vez por dia, para nunca faltar o preço de um artigo que alguém ponha na lista
const HORAS_FORA = 46; // indisponíveis (pode ser só falta de stock): de 2 em 2 dias, até voltarem
const HORAS_FORA_COMUNS = 22; // o mesmo, para os comuns e as marcas próprias: todos os dias
const DIAS_CORREDORES = 30; // o preço destes já vem das páginas de corredor, três vezes por dia (recolher.js)
const agora = (menosHoras = 0) => new Date(Date.now() - menosHoras * 36e5).toISOString().slice(0, 16);
const dia = (menos = 0) => new Date(Date.now() - menos * 864e5).toISOString().slice(0, 10);

/** Só interessa o que se gasta: comida, bebidas, limpeza, higiene, bebé e animais. O que está no catálogo entra sempre. */
export const eConsumivel = (u, { ordem, seccao, tambem, fora }) => reconhecer(u).length > 0 || tambem.test(u) || (ordem.includes(u.match(seccao)?.[1]) && !fora.test(u));

/** Produtos comuns, além do catálogo: marca da loja, frescos, laticínios, águas, sumos, roupa e loiça. Também três vezes por dia. */
const COMUNS = {
  auchan: /\/[^/]*\b(auchan|polegar|cosmia)\b[^/]*\/\d+\.html$|\/produtos-frescos\/(fruta|legumes|talho|peixaria|padaria)\/|\/produtos-lacteos\/|\/bebidas-e-garrafeira\/(sumos-e-nectares|aguas)\/|\/(detergente|papel-higienico|rolos-de-cozinha)[^/]*\//,
  "pingo-doce": /pingo-doce[^/]*\.html$|\/as-nossas-marcas\/|-(be-beauty|cuida-bebe|skino|go-active|pura-vida|activpet|kitty|ultra)-\d+\.html$|\/produtos\/(frutas-e-vegetais|talho|peixaria|ovos|leite-e-bebidas-vegetais|manteiga-margarina-e-natas)\/|\/iogurtes\/|\/(nectares|aguas-com-gas|aguas-sem-gas)\/|\/padaria-e-pastelaria\/padaria\/|\/limpeza\/(roupa|loica)\//,
};
export const eComum = (loja, u) => reconhecer(u).length > 0 || COMUNS[loja].test(u);

/** Por que ordem se leem: primeiro os que nunca se viram (os comuns à frente), depois os preços dos comuns e por fim os mais antigos. */
export function porLer(enderecos, estado, { loja, ordem, seccao, id }, nosCorredores = new Set()) {
  const lugar = (u) => { const i = ordem.indexOf(u.match(seccao)?.[1]); return i < 0 ? ordem.length : i; };
  const porId = new Map(); // o mesmo artigo pode estar em várias secções: fica a de supermercado
  for (const u of enderecos) {
    const n = u.match(id)?.[1];
    if (n && (!porId.has(n) || lugar(u) < lugar(porId.get(n)))) porId.set(n, u);
  }
  const fila = [...porId].flatMap(([n, u]) => {
    const visto = estado[n]?.lido;
    const comum = eComum(loja, u);
    if (!visto) return [{ n, u, vez: comum ? 0 : 2 + lugar(u) / 100, visto: "" }];
    if (nosCorredores.has(n)) return visto <= dia(DIAS_CORREDORES) ? [{ n, u, vez: 5, visto }] : [];
    if (comum && estado[n].nome && visto <= agora(HORAS_COMUNS)) return [{ n, u, vez: 3, visto }];
    return visto <= agora(estado[n].nome ? HORAS_RESTO : comum ? HORAS_FORA_COMUNS : HORAS_FORA) ? [{ n, u, vez: 4, visto }] : [];
  });
  return { fila: fila.sort((a, b) => a.vez - b.vez || a.visto.localeCompare(b.visto)), todos: porId };
}
/** Quantos artigos de cada secção já foram vistos: { bebidas: { vistos, total } }. */
export function progresso(todos, estado, { seccao }) {
  const r = {};
  for (const [n, u] of todos) {
    const s = (r[u.match(seccao)?.[1] ?? "outros"] ??= { vistos: 0, total: 0 });
    s.total++;
    if (estado[n]) s.vistos++;
  }
  return r;
}
const prefixo = (l) => l.reduce((a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return a.slice(0, i); }, l[0] ?? "");
/** Lista compacta para a procura por nome: [id, nome, marca, preço, preço antes, embalagem, ao peso, endereço, imagem, código, dia da leitura]. */
export function compactar(artigos, gerado) {
  const url = prefixo(artigos.map((a) => a.url));
  const img = prefixo(artigos.map((a) => a.imagem).filter(Boolean));
  return { versao: 1, gerado, url, img, artigos: artigos.map((a) => [a.id, a.nome, a.marca, a.preco_imediato ?? a.preco_normal, a.preco_imediato ? a.preco_normal : 0, a.embalagem, a.a_peso ? 1 : 0,
    a.url.slice(url.length), a.imagem ? a.imagem.slice(img.length) : 0, a.codigo || 0, a.lido?.slice(0, 10) ?? 0]) };
}
const gravar = async (f, d) => { await writeFile(`${f}.novo`, typeof d === "string" ? d : JSON.stringify(d)); await rename(`${f}.novo`, f); };

async function percorrer(loja, pasta, fim) {
  const c = LOJAS[loja];
  const estado = JSON.parse(await readFile(`${pasta}/estado-${loja}.json`, "utf8").catch(() => "{}"));
  const antes = JSON.parse(await readFile(`${pasta}/progresso-${loja}.json`, "utf8").catch(() => "{}"));
  const recentes = JSON.parse(await readFile(`${pasta}/artigos.json`, "utf8").catch(() => "{}"));
  const corredores = new Set(Date.now() - Date.parse(recentes.gerado) < 864e5 ? recentes.artigos.filter((a) => a.loja === loja && !a.lido).map((a) => a.id) : []);
  const site = await abrirSite(c.base);
  const enderecos = [];
  for (const m of c.mapas) {
    const xml = await site.ler(c.base + m);
    if (!xml) throw new Error(`não foi possível ler ${m}`); // com meio mapa apagavam-se artigos que ainda existem
    for (const [, u] of xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)) enderecos.push(decifrar(u));
  }
  if (loja === "auchan") for (const a of Object.values(estado)) if (a.regra !== REGRA_AUCHAN) delete a.preco_normal;
  const { fila, todos } = porLer(enderecos.filter((u) => /\.html$/.test(u) && eConsumivel(u, c)), estado, c, corredores);
  if (todos.size < 5000) throw new Error(`o mapa do site só tem ${todos.size} artigos`);
  let lidos = 0;
  try {
    for (const { n, u } of fila) {
      if (Date.now() > fim) break;
      const html = await site.ler(u);
      const a = html && lerProduto(loja, html, u);
      // Depois da primeira volta completa, o que aparecer no mapa do site é um produto novo.
      const novo = estado[n]?.novo ?? (antes.completo && !estado[n] ? dia() : undefined);
      if (a) { const { loja: _, pvpr, ...x } = a; estado[n] = Object.fromEntries(Object.entries({ ...x, novo, lido: agora() }).filter(([, v]) => v != null && v !== false && v !== "")); }
      else estado[n] = { lido: agora() }; // sem preço: não está à venda
      lidos++;
    }
  } catch (e) { console.log(`::warning::${loja}: ${e.message}`); }
  for (const n of Object.keys(estado)) if (!todos.has(n)) delete estado[n];
  await gravar(`${pasta}/estado-${loja}.json`, estado);
  const artigos = Object.values(estado).filter((a) => a.nome).map((a) => ({ ...criarArtigo({ ...a, loja }), id: a.id, nome: a.nome, marca: a.marca ?? "", codigo: a.codigo, url: a.url, imagem: a.imagem ?? null, preco_normal: a.preco_normal ?? a.preco,
    preco_imediato: a.preco_normal ? a.preco : null }));
  await gravar(`${pasta}/nomes-${loja}.json`, compactar(artigos.filter((a) => a.embalagem), new Date().toISOString()));
  await gravar(`${pasta}/progresso-${loja}.json`, { quando: new Date().toISOString(), completo: !!antes.completo || [...todos.keys()].every((n) => estado[n]),
    novos: Object.values(estado).filter((a) => a.nome && a.novo > dia(7)).length, seccoes: progresso(todos, estado, c) });
  if (loja === "auchan") {
    await mkdir(`${pasta}/ean`, { recursive: true });
    const partes = Array.from({ length: 100 }, () => ({}));
    for (const { codigo, ...a } of artigos) if (codigo) partes[Number(codigo.slice(-2))][codigo] = { embalagem: { unidades: 1 }, a_peso: false, ...a };
    for (const [i, p] of partes.entries()) await gravar(`${pasta}/ean/${String(i).padStart(2, "0")}.json`, p);
  }
  console.log(`${loja}: ${lidos} páginas lidas agora; ${artigos.length} artigos à venda, ${artigos.filter((a) => a.codigo).length} com código de barras, ${artigos.filter((a) => a.imagem).length} com fotografia; faltam ver ${[...todos.keys()].filter((n) => !estado[n]).length} de ${todos.size}`);
}

if (process.argv[1]?.endsWith("codigos.js")) {
  const [pasta, minutos = "5", so] = process.argv.slice(2);
  const fim = Date.now() + Number(minutos) * 60000;
  const r = await Promise.allSettled(Object.keys(LOJAS).filter((l) => !so || l === so).map((l) => percorrer(l, pasta, fim)));
  for (const x of r) if (x.reason) console.log(`::warning::${x.reason.message}`);
  if (r.every((x) => x.status === "rejected")) process.exitCode = 1;
}
