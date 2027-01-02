// Artigos lidos dos sites → ofertas do motor. Sem rede.
import { marcaServe, TAMANHOS } from "./escolhas.js";
import { reconhecer, reconhecerNome } from "./regras.js";

const semAcentos = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const num = (t) => Number(String(t).replace(",", "."));
/** "1,57 €/Kg" ou "5,18€/kg" → { valor, por }. */
export const porMedida = (t) => { const m = t.match(/(\d+)(?:\s*[.,]\s*(\d{1,3}))?\s*€\s*\/\s*(kg|lt?|un|dose|rolo|m)\b/i); return m ? { valor: Number(`${m[1]}.${m[2] ?? 0}`), por: m[3].toLowerCase().replace("lt", "l") } : null; };
const arred = (x) => Math.round(x * 1e4) / 1e4;

/** O que a embalagem traz, pelo nome, pela medida indicada e pelo preço por kg/L do site. Null se não se souber. */
export function lerConteudo({ nome, medida, preco, por_medida, por_kg }) {
  // Vendido ao peso: o preço já é por kg. "MAÇÃ KG", "SALMÃO 2KG A 3KG" e "PESCADA 600/900 KG" também.
  // Nestes, o "€/un" do Auchan é quanto custa, em média, uma peça.
  if (por_kg || (!(por_medida?.valor > 0 && por_medida.por !== "un") && /(^|[^\d\s])\s*\bkg( produto local)?\s*$|\d\s*k?g? ?(a|\/) ?\d+ ?kg\s*$|\d ?k?g a \d+ ?k?g\s*$|\bn\S? ?\d ?kg\s*$/i.test(nome))) {
    const peca = Number(String(medida ?? "").match(/^([\d.]+)\s*kg/i)?.[1]) || (por_medida?.valor > 0 ? arred(por_medida.valor / preco) : null);
    return { embalagem: { peso_kg: 1 }, a_peso: true, garrafa: null, peca };
  }
  const e = {};
  let a_peso = false;
  let garrafa = null; // litros de cada garrafa de um pack
  // "0.25 Grm" são quilos; "20 Grm" são gramas.
  for (const t of [medida?.replace(/([\d.]+)\s*grm\b/i, (_, n) => `${n} ${n < 5 ? "kg" : "g"}`), nome].filter(Boolean).map(semAcentos)) {
    // "6x1.5L", "120(78)g" (total e escorrido), "4 x0.2 L"
    const m = t.match(/(?:(\d+)\s*[x*]\s*)?(\d+(?:[.,]\d+)?)\s*(?:\((\d+(?:[.,]\d+)?)\))?\s*-?\s*(kg|grs?|g|cl|ml|lts?|l)\b/i);
    if (m && e.peso_kg == null && e.volume_l == null) {
      const n = Number(m[1]) || 1;
      if (n > 1) e.unidades = n;
      const u = m[4].toLowerCase();
      const fator = u === "kg" ? 1 : u[0] === "g" ? 1e-3 : u === "cl" ? 1e-2 : u === "ml" ? 1e-3 : 1;
      if (u === "kg" || u[0] === "g") {
        e.peso_kg = arred(n * num(m[2]) * fator);
        if (m[3]) e.peso_escorrido_kg = arred(n * num(m[3]) * fator);
      } else { garrafa = arred(num(m[2]) * fator); e.volume_l = arred(n * garrafa); }
    }
    const d = t.match(/(\d+)\s*-?\s*(?:doses?|dos|lavagens|lav|d)\b/i);
    if (d) e.doses ??= Number(d[1]);
    // "6=12 Rolos": são 6 rolos a sério; os 12 são publicidade.
    const r = t.match(/(\d+)(?:\s*([+=])\s*(\d+))?\s*-?\s*(?:rolos?|rl?)\b/i);
    if (r) e.rolos ??= Number(r[1]) + (r[2] === "+" ? Number(r[3]) : 0);
    const un = t.match(/(?:(\d+)\s*x\s*)?(\d+)\s*-?\s*(?:unidades|unid|uni|uns?|caps(?:ulas)?|past(?:ilhas)?|tabs|saq(?:uetas)?|p)\b/i);
    if (un) e.unidades ??= (Number(un[1]) || 1) * Number(un[2]);
    if (/meia duzia/i.test(t)) e.unidades ??= 6;
    else if (/duzia/i.test(t)) e.unidades ??= 12;
  }
  const por = por_medida;
  if (por?.valor > 0) {
    const calculado = preco / por.valor;
    // Alguns preços por kg do site estão errados (uma lasanha de 300 g a "0,01 €/kg"): aí vale o que diz o nome.
    // Outros têm a vírgula fora do sítio (82 g a "3,28 €/kg"): dez, cem ou mil vezes mais ou menos do que diz o nome.
    // Só se o do nome for um tamanho que existe: em "LATA 033L" e "GARRAFA 15L" é o nome que perdeu a vírgula.
    const cada = (x) => x / (garrafa || e.peso_kg ? e.unidades || 1 : 1);
    const virgula = (x) => cada(x) >= 0.015 && cada(x) <= 9 && [10, 100, 1000].some((k) => [k, 1 / k].some((f) => Math.abs(calculado / x / f - 1) < 0.03));
    const disparate = calculado > 30 || virgula(por.por === "kg" ? e.peso_kg : por.por === "l" ? e.volume_l : 0);
    // Os cêntimos do site são arredondados: 80 doses a 1,79 € são "0,02 €/dose", e não 90 doses.
    const arredondado = (n) => n > 0 && Math.abs(preco / n - por.valor) <= 0.0051;
    const bate = (x) => x && Math.abs(x / calculado - 1) < 0.06;
    if (por.por === "kg" && !(disparate && e.peso_kg) && !bate(e.peso_kg) && !bate(e.peso_escorrido_kg)) {
      // O site indica o preço por kg: vale mais do que um número apanhado no nome.
      a_peso = Math.abs(calculado - 1) < 0.005 && !/\d\s*k?g\b/i.test(`${medida ?? ""} ${nome}`);
      delete e.peso_escorrido_kg;
      e.peso_kg = a_peso ? 1 : arred(calculado);
    }
    if (por.por === "l" && !(disparate && e.volume_l) && !bate(e.volume_l)) { e.volume_l = arred(calculado); garrafa = e.volume_l; }
    if (por.por === "m") e.metros = arred(calculado);
    if (por.por === "dose" && !arredondado(e.doses)) e.doses = Math.round(calculado);
    if (por.por === "rolo") e.rolos ??= Math.round(calculado);
    if (por.por === "un" && !bate(e.unidades) && !arredondado(e.unidades) && calculado > 0.9) e.unidades = Math.round(calculado);
  }
  // Calibre do peixe em gramas, com o preço por kg: "DOURADA 400/600 KG".
  if (e.peso_kg > 30 && /\d{3,}\s*\/\s*\d{3,}\s*kg\s*$/i.test(nome)) return { embalagem: { peso_kg: 1 }, a_peso: true, garrafa: null, peca: null };
  // O peso do bebé nas fraldas e a capacidade dos sacos não são o que a embalagem traz.
  if (e.peso_kg > 30 || /^((box|pack|mega|caixa)\s+(de\s+)?)*fraldas?\b/i.test(nome)) delete e.peso_kg;
  if (e.volume_l > 30 || /^sacos?\b.*\blixo\b/i.test(nome)) delete e.volume_l;
  if (!Object.keys(e).length) {
    const metros = num(nome.match(/(\d+(?:[.,]\d+)?)\s*mt?\b/i)?.[1] ?? "");
    const pack = Number(nome.match(/\bpack\s*(?:de\s*)?(\d+)\b/i)?.[1]);
    if (metros > 0) e.metros = metros;
    else if (pack > 1) e.unidades = pack;
  }
  return Object.keys(e).length ? { embalagem: e, a_peso, garrafa } : null;
}

const POR_LAVAGEM = new Set(["detergente-roupa", "amaciador", "detergente-loica", "detergente-maquina-loica"]);
/** Ofertas de um artigo lido: uma por produto do catálogo a que corresponda. */
export function criarOfertas(artigo, produtos, data) {
  const congelado = artigo.setor === "congelados" || undefined;
  return ofertasDe(artigo, artigo.url ? reconhecer(artigo.url, congelado) : reconhecerNome(artigo.nome, congelado), produtos, data);
}
/** O mesmo, quando já se sabe que produtos são: [{ produto_id, variante }]. */
export function ofertasDe(artigo, quais, produtos, data, c = lerConteudo(artigo)) {
  if (!c) return [];
  return quais.flatMap(({ produto_id, variante }) => {
    const p = produtos.get(produto_id);
    if (!p) return [];
    let v = variante;
    if (p.id === "agua-lisa") v = p.variantes.find((x) => num(x.replace("L", "")) === c.garrafa) ?? null;
    if (p.variantes.length && !p.variantes.includes(v)) return [];
    const embalagem = { ...c.embalagem };
    if (POR_LAVAGEM.has(p.id) && embalagem.unidades && !embalagem.doses) embalagem.doses = embalagem.unidades;
    if (p.metrica === "un" && !embalagem.unidades && embalagem.doses) embalagem.unidades = embalagem.doses;
    // Um tubo de 75 ml escrito "0.75 L".
    if (p.id === "pasta-dentes" && embalagem.volume_l / (embalagem.unidades || 1) > 0.4) embalagem.volume_l = arred(embalagem.volume_l / 10);
    // Polpa de tomate: umas dizem litros e outras quilos, e é praticamente o mesmo.
    if (/tomate-(conserva|com-)/.test(p.id) || /^(polpa|passata|tomate (triturado|passado))\b/i.test(p.nome ?? "")) {
      if (p.metrica === "kg" && !embalagem.peso_kg) embalagem.peso_kg = embalagem.volume_l;
      if (p.metrica === "L" && !embalagem.volume_l) embalagem.volume_l = embalagem.peso_kg;
      for (const k of ["peso_kg", "volume_l"]) if (embalagem[k] == null) delete embalagem[k];
    }
    if (p.metrica === "rolo" && !embalagem.rolos && embalagem.unidades) embalagem.rolos = embalagem.unidades;
    let { preco, preco_normal } = artigo;
    let { a_peso } = c;
    let preco_kg;
    if (a_peso && p.metrica === "un" && c.peca) {
      // Pedido à unidade (alface): conta o preço de uma peça de peso médio.
      preco_kg = preco;
      preco = arred(preco * c.peca);
      preco_normal = preco_normal && arred(preco_normal * c.peca);
      Object.assign(embalagem, { peso_kg: c.peca, unidades: 1 });
      a_peso = false;
    }
    return [{ id: `auto-${artigo.loja}-${artigo.id}-${p.id}`, loja: artigo.loja, produto_id: p.id, variante: p.variantes.length ? v : null,
      marca: artigo.marca ?? "", nome: artigo.nome, data, preco_normal: preco_normal ?? preco, preco_imediato: preco_normal ? preco : null, retorno_cartao: 0,
      embalagem, a_peso, ...(preco_kg && { preco_kg }), promocao_quantidade: null, esgotado: Boolean(artigo.esgotado), patrocinado: false, url: artigo.url, imagem: artigo.imagem ?? null }];
  });
}

/**
 * Produtos do catálogo de que a pessoa quer uma marca: só vêm lidas as ofertas mais baratas de cada loja, e a marca pode
 * não estar entre elas. `pedidos`: [{ produto, marca }]; `artigos`: todos os das lojas.
 */
export function ofertasDaMarca(pedidos, artigos, produtos, data) {
  const marcas = [...new Set(pedidos.map((x) => x.marca))];
  const quer = new Set(pedidos.map((x) => `${x.produto.id}|${x.marca}`));
  return artigos.flatMap((a) => {
    const preco = a.preco_imediato ?? a.preco_normal;
    if (!a.url || !(preco > 0)) return [];
    const destas = marcas.filter((m) => marcaServe({ so_marca: m }, {}, a));
    if (!destas.length) return [];
    const quais = reconhecer(a.url, a.setor === "congelados" || undefined).filter((r) => destas.some((m) => quer.has(`${r.produto_id}|${m}`)));
    return quais.length ? ofertasDe({ ...a, preco, preco_normal: a.preco_imediato ? a.preco_normal : null }, quais, produtos, a.lido ?? data,
      { embalagem: a.embalagem, a_peso: a.a_peso, garrafa: a.embalagem?.volume_l ? a.embalagem.volume_l / (a.embalagem.unidades || 1) : null }) : [];
  });
}

/** A que produtos do catálogo pertence um artigo já trazido do Continente: [[produto_id, variante]]. */
export function produtosDoArtigo(a) {
  if (a.animais) return [];
  const congelado = a.setor === "congelados" || undefined;
  const r = reconhecerNome(a.nome, congelado);
  return (r.length || !a.url ? r : reconhecer(a.url, congelado)).map((x) => [x.produto_id, x.variante ?? null]);
}
/**
 * Artigos trazidos do Continente → ofertas. Não se guardam: fazem-se a partir dos artigos, que já lá estão uma vez.
 * `ligacoes`: Map número → [[produto_id, variante]].
 */
export function ofertasDosArtigos(artigos, ligacoes, produtos) {
  return artigos.flatMap((a) => {
    const quais = (ligacoes.get(a.id) ?? []).filter(([id]) => produtos.has(id));
    if (!quais.length || a.animais) return [];
    const e = a.embalagem ?? {};
    // Uma unidade e mais nada é o que se põe quando não se sabe o tamanho.
    const semTamanho = Object.keys(e).length === 1 && e.unidades === 1;
    return ofertasDe({ ...a, preco: a.preco_normal, preco_normal: null }, quais.filter(([id]) => !semTamanho || produtos.get(id).metrica === "un").map(([produto_id, variante]) => ({ produto_id, variante })), produtos, a.lido,
      { embalagem: e, a_peso: a.a_peso, garrafa: e.volume_l ? arred(e.volume_l / (e.unidades || 1)) : null, peca: a.peca ?? null });
  });
}

/** Um artigo tal como aparece na procura por nome, sem ligação ao catálogo. */
export function criarArtigo(a) {
  if (!(a.preco > 0.02)) return null; // 0,01 €: preço de teste do site
  const c = lerConteudo(a) ?? { embalagem: { unidades: 1 }, a_peso: false }; // sem tamanho, não deixa de aparecer na pesquisa
  return c && { loja: a.loja, id: a.id, nome: a.nome, marca: a.marca ?? "", preco_normal: a.preco_normal ?? a.preco, preco_imediato: a.preco_normal ? a.preco : null,
    embalagem: c.embalagem, a_peso: c.a_peso, esgotado: Boolean(a.esgotado), url: a.url, imagem: a.imagem ?? null, ...(a.lido && { lido: a.lido.slice(0, 10) }) };
}

/**
 * Produtos no texto copiado pela pessoa de uma página do Continente: nome, "emb. 6 x 1 lt", "PVPR 6,00€"
 * (preço recomendado pela marca, não conta como desconto), "5,40€" e "0,90€/lt".
 */
export function lerTextoContinente(texto) {
  const linhas = texto.split(/\r?\n/).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
  const vistos = new Map();
  const medida = /^(emb\.?|quant\.?|peso|garrafa|frasco|lata|caixa|saco|pack)\b.*\d/i;
  linhas.forEach((l, i) => {
    if (i < 1 || !medida.test(l)) return;
    // Do "emb." até ao produto seguinte: primeiro o preço, depois (se houver) o preço por kg ou litro.
    const zona = linhas.slice(i + 1, i + 9);
    const outro = zona.findIndex((x) => medida.test(x));
    const valores = (outro < 0 ? zona : zona.slice(0, outro)).map((x) => x.match(/^(\d+[.,]\d{2}) ?€(?: ?\/ ?(kg|lt?|un|dose|rolo|mt?)\b)?/i)).filter(Boolean)
      .map((m) => ({ valor: num(m[1]), por: m[2]?.toLowerCase().replace("lt", "l").replace("mt", "m") }));
    if (!valores.length) return;
    const nome = linhas[i - 1];
    // Só "1,99€/kg", sem outro preço antes: vende-se ao peso.
    const por_kg = valores[0].por === "kg";
    const a = { loja: "continente", nome, marca: "", preco: valores[0].valor, preco_normal: null, medida: l.replace(/^emb\.?\s*/i, "").replace(/[()]/g, " "),
      por_medida: por_kg ? null : valores.slice(1).find((v) => v.por) ?? null, por_kg, url: null };
    a.id = `${nome.normalize("NFD").replace(/[^A-Za-z0-9]+/g, "-").toLowerCase()}-${a.medida.replace(/[^\da-z]+/gi, "")}`;
    if (/[a-zà-ú]{3}/i.test(nome) && !/€/.test(nome) && a.preco > 0) vistos.set(a.id, a);
  });
  return [...vistos.values()];
}

const CAMPO = { kg: ["peso_escorrido_kg", "peso_kg"], L: ["volume_l"], dose: ["doses", "volume_l"], rolo: ["rolos"], m: ["metros"], un: ["unidades"] };
export function precoUnitario(o, p) {
  const k = (CAMPO[p.metrica] ?? []).find((x) => o.embalagem[x] > 0);
  return k ? { medida: k === "peso_escorrido_kg" ? "peso_kg" : k, valor: (o.preco_imediato ?? o.preco_normal) / o.embalagem[k] } : null;
}
/**
 * Fica com as mais baratas de cada produto + variante + loja. Um preço por medida muito abaixo dos
 * outros é quase sempre um erro de leitura: sai, em vez de ganhar a comparação.
 */
export function escolher(ofertas, produtos, max = 12) {
  const fora = [];
  const grupos = Object.values(Object.groupBy(ofertas, (o) => `${o.produto_id}|${o.variante ?? ""}`));
  const ficam = grupos.flatMap((g) => {
    const p = produtos.get(g[0].produto_id);
    const com = g.map((o) => ({ o, u: precoUnitario(o, p) }));
    const boas = com.filter(({ o, u }) => {
      if (!u) return true;
      const v = com.filter((x) => x.u?.medida === u.medida).map((x) => x.u.valor).sort((a, b) => a - b);
      const ok = v.length < 4 || u.valor >= v[Math.floor(v.length / 2)] * 0.12;
      if (!ok) fora.push(o);
      return ok;
    });
    return Object.values(Object.groupBy(boas, (x) => x.o.loja)).flatMap((l) => {
      l.sort((a, b) => (a.u ? 0 : 1) - (b.u ? 0 : 1) || (a.u?.valor ?? 0) - (b.u?.valor ?? 0));
      // As garrafas pequenas são mais caras por litro: garantir que não ficam todas de fora.
      const tamanhos = p.metrica === "L" ? Object.keys(TAMANHOS).flatMap((t) => l.filter((x) => marcaServe({ tamanho: t }, p, x.o)).slice(0, 5)) : [];
      return [...new Set([...l.slice(0, max), ...tamanhos])].map((x) => x.o);
    });
  });
  return { ofertas: ficam, fora };
}

/**
 * Conservas: há lojas que só dão um peso, umas o escorrido (atum) e outras o total (tomate pelado). Pelos tamanhos dos
 * artigos que dão os dois vê-se qual é; se for o total, estima-se o escorrido, para não comparar líquido com comida.
 */
export function completarEscorrido(ofertas, produtos) {
  const usa = new Set(produtos.filter((p) => p.usa_peso_escorrido).map((p) => p.id));
  const grupos = Object.groupBy(ofertas.filter((o) => usa.has(o.produto_id) && !o.a_peso && o.embalagem?.peso_kg > 0), (o) => `${o.produto_id}|${o.variante ?? ""}`);
  const novas = new Map();
  const conserva = new Set(produtos.filter((p) => p.categoria === "mercearia").map((p) => p.id));
  const semLiquido = (o) => /tritur|polpa|passata|concentrad/i.test(o.nome ?? "");
  // Congelados, peixe seco e tomate triturado: o peso da embalagem já é só o da comida.
  const inteiro = (o) => { if (!(o.embalagem.peso_escorrido_kg > 0)) novas.set(o, { ...o, embalagem: { ...o.embalagem, peso_escorrido_kg: o.embalagem.peso_kg } }); };
  for (const todas of Object.values(grupos)) {
    todas.filter(semLiquido).forEach(inteiro);
    const g = todas.filter((o) => !semLiquido(o));
    const cada = (o, k) => o.embalagem[k] / (o.embalagem.unidades || 1);
    const com = g.filter((o) => o.embalagem.peso_escorrido_kg > 0 && o.embalagem.peso_escorrido_kg < o.embalagem.peso_kg * 0.98 && !o.escorrido_estimado);
    if (com.length < 2) { if (g.length && !conserva.has(g[0].produto_id)) g.forEach(inteiro); continue; }
    const parte = com.map((o) => o.embalagem.peso_escorrido_kg / o.embalagem.peso_kg).sort((a, b) => a - b)[Math.floor(com.length / 2)];
    const longe = (x, k) => Math.min(...com.map((o) => Math.abs(Math.log(x / cada(o, k)))));
    for (const o of g) {
      if (o.embalagem.peso_escorrido_kg > 0) continue;
      const total = longe(cada(o, "peso_kg"), "peso_kg") < longe(cada(o, "peso_kg"), "peso_escorrido_kg");
      novas.set(o, { ...o, embalagem: { ...o.embalagem, peso_escorrido_kg: total ? arred(o.embalagem.peso_kg * parte) : o.embalagem.peso_kg }, ...(total && { escorrido_estimado: true }) });
    }
  }
  return novas.size ? ofertas.map((o) => novas.get(o) ?? o) : ofertas;
}
