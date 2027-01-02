// Em casa, quando um produto está a acabar: ler o código de barras e pô-lo na lista ou à espera de promoção.
import { html, dataPt, descricao, emGrande, euro, hoje, nomeCompleto, NOME_UNIDADE, nomeUnidade, numero, semAcentos, tamanho } from "../util.js";
import { estado, alterar, categorias, chaveItem, loja, novoItem, produto } from "../estado.js";
import { abrirDialogo, campo, escolha, visto, valorNumero, toast } from "../dialogos.js";
import { artigoDoCodigo, artigosDoContinente, nomeDoCodigo, marcaPropriaDoCodigo, carregarArtigos, carregarNomes, todosArtigos, unidades } from "../precos.js";
import { vigiarImagens } from "../imagem.js";
import { adivinharProduto, encurtarAte, lerTamanho, nomeCurto } from "../leitura.js";
import { favoritoNoLugar } from "../listas.js";
import { ondeMaisBarato } from "./nas-lojas.js";
import { filtrarProdutos } from "./corredores.js";
import { lerCodigoDeBarras } from "./leitor.js";
import { foto, geralDoArtigo, ofertaDoArtigo } from "./compra.js";
import { confirmarEtiqueta, etiquetasDe } from "./confirmar-etiqueta.js";
import { confirmarCodigo, nomeProprio, novoProduto, numeroDe } from "./confirmar-codigo.js";
import { eMarcaPropria, emMetrica, equivalentes, lerPack, lojasDoItem, marcaDoItem, packDaOferta, precosPorMedida, reconhecerNome, unidadePack, semCompra, sugerir, sugerirVariados } from "../../motor/index.js";

/** `so`: só confirmar o produto (Catálogo), sem tocar na lista de compras. */
const ler = (so = false) => { carregarArtigos().catch(() => {}); lerCodigoDeBarras((c) => identificar(c, so)); };

async function identificar(codigo, so) {
  // Os que começam por 2 são da balança de cada loja: não dizem que artigo é.
  if (so && /^2\d{12}$/.test(codigo)) return confirmarEtiqueta(codigo, () => ler(true));
  const daBalanca = /^2\d{12}$/.test(codigo) && etiquetasDe(codigo).find((x) => produto(x.produto_id));
  if (daBalanca) return formJuntar({ codigo: null, p: produto(daBalanca.produto_id), variante: daBalanca.variante, artigo: Object.values(daBalanca.em ?? {})[0] ?? { nome: daBalanca.nome } });
  if (/^2\d{12}$/.test(codigo)) return escolher(null, "Este código é da balança da loja, não do produto. Escolhe-o pelo nome.");
  toast("A procurar o artigo…");
  const c = estado.db.codigos.find((x) => x.id === codigo);
  if (c && produto(c.produto_id)) {
    const lido = Object.values(c.em ?? {})[0];
    const { nome, marca, embalagem, a_peso, imagem } = c;
    const artigo = c.confirmado ? { ...lido, nome, marca, embalagem, a_peso, imagem: imagem ?? lido?.imagem } : lido ?? { nome };
    return so ? confirmar({ codigo, p: produto(c.produto_id), variante: c.variante, artigo, daLoja: c.confirmado ? c.propria ?? "" : null }) : formJuntar({ codigo, p: produto(c.produto_id), variante: c.variante, artigo });
  }
  await carregarArtigos().catch(() => {});
  const a = await artigoDoCodigo(codigo).catch(() => null);
  if (a) return comArtigo(codigo, a, so);
  if (c?.nome && !so) return formJuntar({ codigo, artigo: Object.values(c.em ?? {})[0] ?? { nome: c.nome } });
  const f = await nomeDoCodigo(codigo);
  const propria = marcaPropriaDoCodigo(codigo, f);
  if (so && f?.nome) return confirmar({ codigo, artigo: { nome: f.nome, marca: f.marca, ...lerTamanho(f.tamanho) }, daLoja: propria?.loja ?? "", nota: "Dados da lista pública Open Food Facts, escrita por qualquer pessoa: confirma tudo." });
  // Ninguém conhece este código: fica logo o ecrã para dizer o que é, de que marca, tamanho e supermercado.
  if (so) return confirmar({ codigo, artigo: { nome: c?.nome ?? "", marca: f?.marca || (propria && loja(propria.loja).nome) || "" }, daLoja: propria?.loja ?? "",
    nota: propria ? `Ainda não conheço este código, mas é de marca própria do ${loja(propria.loja).nome}. Escreve o que diz na embalagem.` : "Ainda não conheço este código. Escreve o que diz na embalagem, ou procura-o nas lojas." });
  const nota = f?.nome ? `Segundo a Open Food Facts, este código é de “${[f.nome, f.marca, f.tamanho].filter(Boolean).join(" · ")}”. Confirma o produto uma vez e fica guardado para as próximas.`
    : propria ? `É de marca própria do ${loja(propria.loja).nome}, mas não sei que produto é. Escolhe-o uma vez e fica guardado para as próximas.`
      : `Li o código ${codigo}, mas ainda não o conheço. Escolhe o produto uma vez e fica guardado para as próximas.`;
  escolher(codigo, nota, f?.nome ?? "", propria, so);
}
/** Só no Catálogo: que produto é este código, sem compras pelo meio. */
const confirmar = (x) => confirmarCodigo({ ...x, sugestoes: (t, l) => [...daApp(t).slice(0, 4).map((p) => ({ p })), ...dasLojas(t, l).map((a) => ({ a }))], ladrilho,
  carregar: () => Promise.allSettled([carregarArtigos(), carregarNomes()]), escolherArtigo: (a) => comArtigo(x.codigo, a, { p: null }), procurar: (t, marca, p) => escolher(x.codigo, "Procura pelo nome e escolhe o produto que tens na mão.", t, marcaPropriaDoCodigo(x.codigo, { nome: t, marcas: [marca].filter(Boolean) }), { p }), lerOutro: () => ler(true) });
export function comArtigo(codigo, a, so = false) {
  const o = ofertaDoArtigo(a);
  // Já se tinha escolhido "só este artigo": volta a esse.
  const este = !so && estado.db.produtos.find((x) => x.so_juntos && x.artigos_juntos?.[0] === numeroDe(o));
  const deste = este || (!so && produto(o.produto_id)?.so_juntos && produto(o.produto_id));
  const g = deste && geralDoArtigo(o);
  if (deste) return formJuntar({ codigo, p: deste, artigo: o, variante: g?.variante ?? null, geral: g ? produto(g.produto_id) : null });
  if (so) return confirmar({ codigo, p: so.p ?? null, variante: o.variante, artigo: o });
  // Marca própria: fica este artigo, do seu supermercado e com a sua imagem, e não o produto geral ("Cereais").
  if (codigo && eMarcaPropria({ loja: a.loja, marca: a.marca })) {
    const nome = semAcentos(nomeProprio(a));
    const p = estado.db.produtos.find((x) => semAcentos(x.nome) === nome) ?? null;
    return formJuntar({ codigo, p, artigo: o, proprio: true, daLoja: a.loja });
  }
  formJuntar({ codigo, p: produto(o.produto_id) ?? null, variante: o.variante, artigo: o });
}

/** Produtos da app com este nome. */
function daApp(t) {
  const alvo = semAcentos(t).split(/\s+/);
  // "Água de Nascente" é a "Água lisa" da app: as regras do catálogo conhecem os outros nomes.
  const outros = new Set(reconhecerNome(t).map((x) => x.id ?? x.produto_id));
  return estado.db.produtos.filter((p) => outros.has(p.id) || alvo.every((x) => semAcentos(`${p.nome} ${p.variantes.join(" ")}`).includes(x)))
    .sort((a, b) => semAcentos(b.nome).startsWith(alvo[0]) - semAcentos(a.nome).startsWith(alvo[0])).slice(0, 6);
}
/** Artigos das lojas com este nome. Sabendo de que loja é a marca, os dela aparecem primeiro. */
const dasLojas = (t, l) => (l ? [...sugerir(todosArtigos().filter((a) => a.loja === l), t, 8), ...sugerir(todosArtigos().filter((a) => a.loja !== l), t, 4)] : sugerir(todosArtigos(), t, 12));
const ladrilho = ({ p, a }, i) => html`<li><button type="button" class="ladrilho sugestao" data-i="${i}">${p ? "" : foto(a)}<span class="nome">${p ? p.nome : a.nome}</span>
          <small>${p ? "Já está na app" : [loja(a.loja).nome, tamanho(a.embalagem, a.a_peso)].filter(Boolean).join(" · ")}</small>${a ? html`<b>${euro(a.preco_imediato ?? a.preco_normal)}</b>` : ""}</button></li>`;
/** Escolher pelo nome, entre os produtos da app e os artigos das lojas. */
function escolher(codigo, nota, palpite = "", propria = null, so = false) {
  let mostrados = [];
  abrirDialogo({
    titulo: "Que produto é este?",
    corpo: html`<p class="nota">${nota}</p>
      <label class="campo"><span>Nome do produto</span><span class="com-x"><input type="search" name="termo" autocomplete="off" placeholder="Ex.: iogurte grego" value="${palpite}"><button type="button" class="limpar" data-limpar aria-label="Apagar o que escrevi">✕</button></span></label>
      <div data-lista></div><button type="button" class="btn largo" data-novo>${so ? "Não está aqui: escrever os dados" : "Não está aqui: criar produto"}</button>`,
    aoAbrir: (form, d) => {
      vigiarImagens(form);
      const mostrar = () => {
        const t = form.elements.termo.value.trim();
        // O nome que veio de fora raramente é igual: encurta-se até haver o que mostrar.
        const ver = (f) => (t.length < 2 ? [] : t === palpite ? encurtarAte(t, f) : f(t));
        const estes = propria && t === palpite ? propria.artigos().map((a) => ({ a })) : [];
        const outros = [...ver(daApp).map((p) => ({ p })), ...ver((x) => dasLojas(x, propria?.loja)).filter((a) => !estes.some((x) => x.a.loja === a.loja && x.a.id === a.id)).map((a) => ({ a }))];
        mostrados = [...estes, ...outros];
        form.querySelector("[data-lista]").innerHTML = mostrados.length ? html`${estes.length ? html`<h3>Marca própria do ${loja(propria.loja).nome}: é ${estes.length > 1 ? "algum destes" : "este"}?</h3><ul class="ladrilhos">${estes.map(ladrilho)}</ul>${outros.length ? html`<h3>Ou outro</h3>` : ""}` : ""}
          <ul class="ladrilhos">${outros.map((x, k) => ladrilho(x, estes.length + k))}</ul>` : t.length > 1 ? html`<p class="nota">Não encontrei esse nome. Escreve o que é (água, arroz, leite), sem a marca.</p>` : "";
      };
      form.elements.termo.addEventListener("input", mostrar);
      form.addEventListener("click", (ev) => {
        const x = mostrados[ev.target.closest("[data-i]")?.dataset.i];
        if (x) { d.fechar(); if (x.p && so) confirmar({ codigo, p: x.p, artigo: { nome: x.p.nome } }); else if (x.p) formJuntar({ codigo, p: x.p }); else comArtigo(codigo, x.a, so); }
        else if (ev.target.closest("[data-novo]")) { const nome = form.elements.termo.value.trim(); d.fechar(); if (so) confirmar({ codigo, artigo: { nome }, daLoja: propria?.loja ?? "" }); else formJuntar({ codigo, artigo: { nome }, daLoja: propria?.loja }); }
      });
      Promise.allSettled([carregarArtigos(), carregarNomes()]).then(() => { if (form.isConnected) mostrar(); });
    },
  });
}

const riscado = (i) => Object.keys(estado.riscados).some((k) => k.endsWith(`|${chaveItem(i)}`));
const QUALQUER = "";
/** Nome de "só este artigo": com o tamanho, se já houver outro produto com o mesmo nome. */
function nomeDeste(artigo) {
  const nome = nomeProprio(artigo);
  return estado.db.produtos.some((x) => semAcentos(x.nome) === semAcentos(nome)) ? [nome, tamanho(artigo.embalagem, artigo.a_peso)].filter(Boolean).join(" ") : nome;
}
/**
 * Quantidade, loja, marca e esperar ou não por promoção. `p`: null se o produto ainda não existe na app.
 * `exato`: só este artigo (e o igual das outras lojas), em vez do produto geral (`geral`), que compara todos.
 */
function formJuntar({ codigo, p = null, variante = null, artigo = null, proprio = false, daLoja = null, exato = false, geral = null }) {
  const base = p ?? { nome: nomeCurto(artigo?.nome), ...adivinharProduto(artigo?.nome ?? "", categorias()), variantes: [] };
  base.quantidade_padrao ??= base.quantidade;
  const porMedida = artigo?.loja ? precosPorMedida(artigo) : {};
  if (!p) {
    // A medida e a quantidade de uma embalagem deste artigo.
    const m = ["dose", "rolo", "kg", "L", "un"].find((x) => porMedida[x]);
    if (m) Object.assign(base, { metrica: m, quantidade_padrao: artigo.a_peso ? 1 : Math.round(((artigo.preco_imediato ?? artigo.preco_normal) / porMedida[m]) * 1000) / 1000 });
    if (exato) base.nome = nomeDeste(artigo);
    else if (proprio && artigo.marca) base.nome = nomeProprio(artigo);
  }
  const v0 = p?.variantes.includes(variante) ? variante : p ? novoItem(p).variante : null;
  const naLista = (v) => p && estado.lista.find((i) => i.produto_id === p.id && (i.variante ?? null) === (v ?? null));
  const atual = naLista(v0);
  const inicial = atual ?? (p ? novoItem(p, v0) : { quantidade: base.quantidade_padrao || 1, unidade: base.metrica });
  // Um artigo que vem em pack pede-se logo em packs ("1 pack de 6 × 1 L").
  const pack0 = artigo?.embalagem ? packDaOferta(artigo, base.metrica) : null;
  const unidadeDoPack = pack0 && unidadePack(pack0.n, pack0.cada, base.metrica);
  if (unidadeDoPack && !atual) Object.assign(inicial, { quantidade: 1, unidade: unidadeDoPack });
  // O geral já está na lista: este pode ficar no lugar dele.
  const lugar = exato && geral ? estado.lista.find((i) => i.produto_id === geral.id && (i.variante ?? null) === (variante ?? null) && !riscado(i)) : null;
  if (lugar && !unidadeDoPack && lugar.unidade === base.metrica) inicial.quantidade = lugar.quantidade;
  const generico = geral ?? (p && !p.so_juntos && artigo?.loja ? p : null);
  const soEste = exato || !!p?.so_juntos;
  const escolha0 = atual?.oferta ? semCompra(atual) : atual;
  const lojas0 = p ? lojasDoItem(escolha0, p) : null;
  const loja0 = !lojas0 ? (!p && daLoja) || QUALQUER : lojas0.length === 1 ? lojas0[0] : "manter";
  // O geral está nos favoritos: quem escolhe "Só este" quer ver este, e não o outro.
  const favGeral = soEste && generico?.favorito?.some((i) => (i.variante ?? null) === (variante ?? null));
  const marca0 = p ? marcaDoItem(escolha0, p) : null;
  const marcaLida = String(artigo?.marca ?? "").trim();
  const marcas = [...new Map([[QUALQUER, "Qualquer marca"], ["propria", "Só marca própria da loja"], ...[marcaLida, marca0].filter((m) => m && m !== "propria").map((m) => [m, `Só ${m}`])])];
  let outro = false;
  const iguais = artigo?.loja ? equivalentes(artigo, todosArtigos(), { mesmoTamanho: soEste }) : [];
  const medida = iguais[0]?.medida;
  const comparar = iguais.length ? [{ loja: artigo.loja, artigo, medida, valor: porMedida[medida], este: true }, ...iguais].sort((a, b) => a.valor - b.valor) : [];
  const ondes = [[QUALQUER, soEste ? "Na loja mais barata" : "Qualquer: o mais barato"], ...(loja0 === "manter" ? [["manter", `Só ${lojas0.map((l) => loja(l).nome).join(" ou ")}`]] : []), ...estado.db.lojas.map((l) => [l.id, `Só ${l.nome}`])];
  const nestaLista = "“Só” é mesmo que seja mais caro. Vale só para esta lista";
  const precoEm = (l) => { const a = comparar.find((x) => x.loja === l)?.artigo ?? (artigo?.loja === l ? artigo : null); return a?.preco_normal ? ` · ${euro(a.preco_imediato ?? a.preco_normal)}` : ""; };
  // Em "só este artigo" a loja escolhe-se logo em cima, com o preço de cada uma.
  const regras = soEste ? html`<div class="pergunta"><b>Onde o queres comprar?</b><div class="chips" role="group" aria-label="Onde o queres comprar">
      ${ondes.map(([v, t]) => html`<button type="button" class="chip" data-em="${v}" aria-pressed="${v === loja0 ? "true" : "false"}">${t}${precoEm(v)}</button>`)}</div>
      <input type="hidden" name="loja" value="${loja0}"><p class="nota">${nestaLista}.</p></div>`
    : html`${escolha("Onde queres comprar", "loja", ondes, loja0, { ajuda: nestaLista })}
      ${escolha("Que marca aceitas", "marca", marcas, marca0 ?? QUALQUER, { ajuda: "Na dúvida, deixa “Qualquer marca”. Vale só para esta lista" })}`;
  const d = abrirDialogo({
    titulo: p ? p.nome : exato ? "Só este artigo" : "Produto novo", botao: "Guardar",
    corpo: html`${artigo?.nome ? html`<div class="topo-espera">${foto(artigo)}<div><b>${artigo.nome}</b><small>${[artigo.embalagem && tamanho(artigo.embalagem, artigo.a_peso), artigo.loja && artigo.preco_normal ? `${euro(artigo.preco_imediato ?? artigo.preco_normal)} no ${loja(artigo.loja).nome}` : ""].filter(Boolean).join(" · ")}</small></div></div>` : ""}
      ${generico ? html`<div class="pergunta"><b>O que queres comprar?</b><div class="chips" role="group" aria-label="O que queres comprar">
        <button type="button" class="chip" data-geral aria-pressed="${soEste ? "false" : "true"}">O mais barato de “${generico.nome}”</button>
        <button type="button" class="chip" data-so-este aria-pressed="${soEste ? "true" : "false"}">Só este artigo</button></div>
        <p class="nota">${soEste ? "Conta só este e o igual das outras lojas. Outros tamanhos, tipos ou refis não entram." : `Comparo todos os artigos de “${generico.nome}”, não só este.`}</p></div>` : ""}
      ${soEste ? regras : ""}
      ${comparar.length > 1 ? html`<h3>Igual ou parecido nas outras lojas</h3>
        <ul class="parecidos">${comparar.map((x, i) => html`<li class="linha">${foto(x.artigo)}<span><b class="loja ${x.loja}">${loja(x.loja).nome}</b> ${x.artigo.nome}<small>${i === 0 ? "O mais barato" : ""}${x.este ? `${i === 0 ? " · " : ""}O que escolheste` : ""}</small></span>
          <b>${euro(x.valor)}/${NOME_UNIDADE[x.medida].replace(/s$/, "")}<small>${euro(x.artigo.preco_imediato ?? x.artigo.preco_normal)}</small></b>
          ${p || x.este ? "" : html`<label class="visto"><input type="checkbox" name="igual-${x.loja}" checked><span>Serve: comparar com este</span></label>`}</li>`)}</ul>` : artigo?.loja ? html`<p class="nota">Não encontrei um igual nas outras lojas.</p>` : ""}
      ${p ? "" : html`${campo("Nome", "nome", base.nome, { ajuda: exato ? "" : "Com um nome curto (ex.: iogurte grego) comparo mais lojas" })}
        ${exato ? "" : escolha("Ou é um produto que já tens", "existente", [["", "Não, é novo"], ...[...estado.db.produtos].sort((a, b) => a.nome.localeCompare(b.nome, "pt")).map((x) => [x.id, x.nome])], "")}`}
      ${p?.variantes.length ? escolha("Qual", "variante", p.variantes.map((v) => [v, v]), v0) : ""}
      ${lugar ? visto(`Tirar “${nomeCompleto(geral, lugar.variante)}” da lista`, "trocar", true, { ajuda: "Fica este no lugar dele" }) : ""}
      ${soEste ? visto("★ Guardar este nos favoritos", "favorito", favGeral || !!p?.favorito?.length, { ajuda: favGeral ? `Fica no lugar de “${nomeCompleto(generico, variante)}”, que sai dos favoritos` : "Aparece sempre este artigo nos teus favoritos" }) : ""}
      ${atual ? html`<p class="nota">Já tens ${numero(atual.quantidade)} ${nomeUnidade(atual.unidade, atual.quantidade)} na lista. Fica a quantidade que escreveres aqui.</p>` : ""}
      <div class="lado">${campo("Quanto queres comprar", "quantidade", inicial.quantidade, { tipo: "numero" })}
        ${escolha("Em", "unidade", [...new Set([...(unidadeDoPack ? [unidadeDoPack] : []), ...(p ? unidades(p, v0, atual?.unidade) : ["un", "kg", "L", "dose", "rolo"])])].flatMap((u) => [[u, nomeUnidade(u)], ...({ kg: [["g", "g"]], L: [["ml", "ml"]] }[u] ?? [])]), inicial.unidade)}</div>
      ${soEste ? "" : regras}
      ${daLoja && !p ? html`<p class="nota">É de marca própria do ${loja(daLoja).nome}, por isso vem escolhido “Só ${loja(daLoja).nome}”. Se te serve a de outra loja, escolhe “Qualquer: o mais barato”.</p>` : ""}
      ${visto("Esperar promoção", "esperar", false, { ajuda: "Fica fora da lista e do total até haver uma promoção" })}
      ${campo("O que tens dura até", "ate", "", { tipo: "date", se: "esperar=true", ajuda: "Opcional. A app avisa uns dias antes" })}`,
    extra: codigo ? html`<button type="button" class="btn" data-outro>Guardar e ler outro</button>` : "",
    aoAbrir: (form, j) => {
      vigiarImagens(form);
      form.querySelector("[data-outro]")?.addEventListener("click", () => { outro = true; form.querySelector("[type=submit]").click(); });
      for (const b of form.querySelectorAll("[data-em]")) b.addEventListener("click", () => {
        form.elements.loja.value = b.dataset.em;
        for (const x of form.querySelectorAll("[data-em]")) x.setAttribute("aria-pressed", x === b);
      });
      form.querySelector("[data-so-este]")?.addEventListener("click", () => { if (!soEste) { j.fechar(); soEsteArtigo({ codigo, artigo, geral: generico, variante: v0 }); } });
      form.querySelector("[data-geral]")?.addEventListener("click", () => { if (soEste) { j.fechar(); formJuntar({ codigo, artigo, p: generico, variante }); } });
      form.elements.existente?.addEventListener("change", (ev) => {
        const x = produto(ev.target.value);
        if (x) { j.fechar(); formJuntar({ codigo, p: x, artigo }); }
      });
    },
    guardar: (f) => {
      const ler2 = outro;
      outro = false;
      const escrita = emGrande(valorNumero(f, "quantidade", "Quanto queres comprar", { obrigatorio: true, min: 0.001 }), f.elements.unidade.value);
      const quantidade = escrita.valor;
      const g = (n) => (n === "unidade" ? escrita.unidade : f.elements[n]?.value ?? "");
      const nome = p ? p.nome : g("nome").trim();
      if (!nome) return "Dá um nome ao produto.";
      const v = p?.variantes.length ? g("variante") : null;
      const antigo = naLista(v);
      const esperar = f.elements.esperar.checked;
      if (antigo && riscado(antigo)) return "Já está no carrinho desta compra. Junta-o depois de acabares.";
      const igual = !p && estado.db.produtos.find((x) => semAcentos(x.nome) === semAcentos(nome));
      if (igual) return exato ? `Já tens “${igual.nome}” na app. Muda o nome deste.` : `Já tens “${igual.nome}” na app. Escolhe-o em “Ou é um produto que já tens”.`;
      let posto_id = null;
      alterar((e) => {
        let alvo = p && produto(p.id, e);
        if (!alvo) {
          const metrica = lerPack(g("unidade"))?.metrica ?? g("unidade");
          alvo = novoProduto(e, nome, { metrica, quantidade_padrao: emMetrica({ quantidade, unidade: g("unidade") }) });
          // Os escolhidos como iguais contam sempre, mesmo com outro nome, e o preço deles atualiza-se todos os dias.
          const juntos = comparar.filter((x) => x.este || f.elements[`igual-${x.loja}`]?.checked).map((x) => numeroDe(x.artigo));
          const fora = comparar.filter((x) => !x.este && !f.elements[`igual-${x.loja}`]?.checked).map((x) => numeroDe(x.artigo));
          if (artigo?.loja && !juntos.length) juntos.push(numeroDe(artigo));
          if (exato) juntos.sort((x, y) => (y === numeroDe(artigo)) - (x === numeroDe(artigo))); // o que se escolheu fica em primeiro
          Object.assign(alvo, juntos.length && { artigos_juntos: juntos }, fora.length && { artigos_fora: fora }, exato && { so_juntos: true }, exato && geral && { categoria: geral.categoria, excluido_campanha: !!geral.excluido_campanha });
        }
        // A loja e a marca escolhidas aqui valem só para esta lista: quem prende o produto é o botão "Qualquer loja".
        const lojas = g("loja") === "manter" ? lojas0 : g("loja") ? [g("loja")] : [];
        const marca = soEste ? alvo.so_marca || null : g("marca") || null;
        const destaVez = { ...(lojas.join() !== (alvo.so_lojas ?? []).join() && { so_lojas: lojas }), ...(marca !== (alvo.so_marca || null) && { so_marca: marca }) };
        if (lugar && f.elements.trocar.checked) e.lista = e.lista.filter((i) => chaveItem(i) !== chaveItem(lugar));
        const daLista = e.lista.find((i) => i.produto_id === alvo.id && (i.variante ?? null) === v);
        const item = { produto_id: alvo.id, variante: v, quantidade, unidade: g("unidade"), ...destaVez };
        if (esperar) {
          alvo.espera = { variante: v, quantidade, unidade: item.unidade, desde: hoje(), ate: g("ate") || null, ...destaVez };
          e.lista = e.lista.filter((i) => i !== daLista);
        } else if (daLista) {
          for (const k of ["oferta", "real", "fixo", "so_lojas", "so_marca"]) delete daLista[k];
          Object.assign(daLista, item);
        } else e.lista.push(item);
        posto_id = alvo.id;
        if (soEste && f.elements.favorito.checked) favoritoNoLugar(e, alvo, item, favGeral ? generico.id : null, variante ?? null);
        else if (soEste) alvo.favorito = null;
        if (codigo) {
          let c = e.db.codigos.find((x) => x.id === codigo);
          if (!c) e.db.codigos.push(c = { id: codigo, em: {} });
          if (c.produto_id && c.produto_id !== alvo.id) Object.assign(c, { nome: null, em: {} }); // o código era de outro produto
          Object.assign(c, { nome: artigo?.nome || c.nome || nome, produto_id: alvo.id, variante: v });
          if (artigo?.loja && artigo.preco_normal && !c.em?.[artigo.loja]) {
            const { automatico, ...o } = structuredClone(artigo);
            c.em = { ...c.em, [artigo.loja]: { ...o, produto_id: alvo.id, variante: v } };
          }
        }
      });
      const completo = nomeCompleto({ nome }, v);
      const posto = posto_id && estado.lista.find((i) => i.produto_id === posto_id && (i.variante ?? null) === v);
      toast(esperar ? `${completo} ficou à espera de promoção` : `${completo} está na lista. ${p ? (posto ? ondeMaisBarato(posto) : "") : "O preço em cada loja aparece já a seguir."}`);
      if (ler2) setTimeout(ler, 300);
    },
  });
  return d;
}

/** "Só este artigo": um produto à parte, que não se mistura com o geral. */
function soEsteArtigo({ codigo, artigo, geral, variante }) {
  const p = estado.db.produtos.find((x) => x.so_juntos && x.artigos_juntos?.[0] === numeroDe(artigo));
  formJuntar({ codigo, artigo, geral, variante, ...(p ? { p } : { exato: true }) });
}

/** O produto geral de um "só este artigo" que ainda está nos favoritos: { geral, variante }, ou null. */
export function geralFavorito(p) {
  if (!p?.so_juntos) return null;
  const a = todosArtigos().find((x) => p.artigos_juntos?.includes(numeroDe(x)) && geralDoArtigo(x));
  const g = a && geralDoArtigo(a);
  const geral = g && produto(g.produto_id);
  const v = geral?.variantes.length ? g.variante ?? null : null;
  return geral?.favorito?.some((i) => (i.variante ?? null) === v) ? { geral, variante: v } : null;
}

const POUCOS = 12, LOTE = 60;
const daLoja = (a, i) => html`<li><button type="button" class="ladrilho sugestao" data-acao="juntar-da-loja" data-i="${i}">${foto(a)}<span class="nome">${a.loja === "continente" ? descricao(a) : a.nome}</span>
        <small>${tamanho(a.embalagem, a.a_peso)}${a.loja === "continente" && (a.data ?? a.lido) !== hoje() ? ` · preço de ${dataPt(a.data ?? a.lido)}` : ""}</small><small class="loja ${a.loja}">${loja(a.loja).nome}</small><b>${euro(a.preco_imediato ?? a.preco_normal)}${a.a_peso ? "/kg" : ""}</b></button></li>`;
/** "Leite" tem centenas de artigos: entram aos poucos, para o telemóvel não parar. */
function juntarResto(caixa, lista) {
  const ul = caixa.querySelector("ul");
  let feitos = LOTE;
  const mais = () => {
    if (!ul?.isConnected || lista !== encontrados || feitos >= lista.length) return; // entretanto escreveu-se outra coisa
    const de = feitos;
    feitos += LOTE;
    ul.insertAdjacentHTML("beforeend", lista.slice(de, feitos).map((a, i) => String(daLoja(a, de + i))).join(""));
    setTimeout(mais, 30);
  };
  setTimeout(mais, 30);
}

let encontrados = [], mostrarLojas = () => {};
/** A pesquisa da Lista e do Catálogo mostra também os artigos das lojas: o que ainda não está na app não pode parecer que não existe. */
export function filtrarComLojas(raiz, ui) {
  filtrarProdutos(raiz, ui);
  const caixa = raiz.querySelector("#das-lojas");
  let espera;
  const mostrar = (aCarregar) => {
    const t = ui.pesquisa.trim();
    caixa.hidden = t.length < 2;
    if (caixa.hidden) return;
    encontrados = sugerirVariados([...artigosDoContinente(), ...todosArtigos()], t);
    const n = encontrados.length;
    const todos = ui.verTodos === t; // só para o que está escrito: outra palavra volta a mostrar poucos
    caixa.innerHTML = html`<h3>Nas lojas</h3>${n ? html`<p class="nota">Toca num para o juntares à lista.</p>
      <ul class="ladrilhos">${encontrados.slice(0, todos ? LOTE : POUCOS).map(daLoja)}</ul>
      ${!todos && n > POUCOS ? html`<button type="button" class="btn largo" data-acao="ver-todos-das-lojas">Ver todos (${n})</button>` : ""}`
      : html`<p class="nota">${aCarregar ? "A procurar nas lojas…" : todosArtigos().length ? "Também não encontrei nas lojas. Experimenta uma palavra mais simples." : "Não consegui ir buscar os artigos das lojas. Confirma a internet."}</p>`}`;
    if (todos) juntarResto(caixa, encontrados);
  };
  const procurar = () => {
    if (ui.pesquisa.trim().length < 2) return mostrar();
    mostrar(true);
    Promise.allSettled([carregarArtigos(), carregarNomes()]).then(() => { if (caixa.isConnected) mostrar(); });
  };
  raiz.querySelector("#pesquisa").addEventListener("input", () => { clearTimeout(espera); espera = setTimeout(procurar, 250); });
  mostrarLojas = mostrar;
  procurar();
}

export const acoes = {
  "ver-todos-das-lojas": (_, ui) => { ui.verTodos = ui.pesquisa.trim(); mostrarLojas(); },
  "codigo-lista": () => ler(),
  "codigo-catalogo": () => ler(true),
  "juntar-da-loja": (el) => { const a = encontrados[el.dataset.i]; if (a?.guardado) formJuntar({ codigo: null, p: produto(a.produto_id), variante: a.variante ?? null }); else if (a) comArtigo(null, a); },
};
