// Onde (loja e marca) e quando (à espera de promoção) se compra cada produto.
import { html, descricao, euro, numero, dataPt, hoje, nomeCompleto, nomeUnidade } from "../util.js";
import { estado, alterar, loja, produto, novoItem, chaveItem } from "../estado.js";
import { abrirDialogo, campo, escolha, visto, valorNumero, toast } from "../dialogos.js";
import { imagem, reduzirFoto } from "../imagem.js";
import { artigoEscolhido, ofertas } from "../precos.js";
import { colarContinente } from "./continente.js";
import { avisos, ligarAvisos } from "../avisos.js";
import { destaVez, diasAte, itemDeEspera, lojasDoItem, marcaDoItem, podeNaLoja, promocoesDe, QUASE, semCompra, tamanhoDoItem } from "../../motor/index.js";

/** Garrafas e pacotes, por tamanho de cada um. A água lisa já se escolhe pelos litros. */
export const TAMANHO = { pequena: "Pequenas (até 33 cl)", media: "Médias (50 cl)", grande: "Grandes (1 L ou mais)" };
const TIPO_OVO = { solo: "Do solo", "ar-livre": "Ar livre", bio: "Biológicos" };
const eOvos = (p) => /^ovos\b/i.test(p.nome);
export const temTamanhos = (p) => eOvos(p) || p.metrica === "L" && p.categoria === "bebidas" && !p.variantes.some((v) => /^\d/.test(v));
/** "Só Continente · marca própria", ou "" se tanto faz. */
export function etiquetaOnde(p, item) {
  if (item?.oferta) item = semCompra(item); // estar no carrinho não é uma escolha de loja
  const lojas = lojasDoItem(item, p);
  const marca = marcaDoItem(item, p);
  return [lojas && `Só ${lojas.map((l) => loja(l).nome).join(" ou ")}`, marca && (marca === "propria" ? "marca própria" : `marca ${marca}`),
    (TAMANHO[tamanhoDoItem(item, p)] ?? TIPO_OVO[tamanhoDoItem(item, p)])?.toLowerCase()].filter(Boolean).join(" · ");
}

function formOnde(p) {
  const itens = estado.lista.filter((i) => i.produto_id === p.id);
  const temVez = itens.some((i) => i.so_lojas !== undefined || i.so_marca !== undefined);
  const este = itens[0] ?? (p.espera && !p.espera.comprado ? itemDeEspera(p) : null);
  const lojas = lojasDoItem(este, p) ?? [];
  const marca = marcaDoItem(este, p);
  let foto = p.foto ?? null;
  const ler = (f) => {
    const marcadas = estado.db.lojas.map((l) => l.id).filter((id) => f.elements[`loja-${id}`].checked);
    const tipo = f.elements.marca.value;
    return { so_lojas: marcadas.length === estado.db.lojas.length ? [] : marcadas, so_marca: tipo === "outra" ? f.elements.marca_nome.value.trim() : tipo || null, tipo };
  };
  /** O artigo exato que corresponde à escolha, com a imagem do site. */
  const amostra = (f) => {
    const { so_lojas, so_marca } = ler(f);
    const item = { ...semCompra(itens[0] ?? novoItem(p)), so_lojas, so_marca };
    const a = artigoEscolhido(p, item);
    return html`<div class="topo-espera">${imagem({ ...p, foto }, item)}<div>${a ? html`<b>${descricao(a) || p.nome}</b><small>${loja(a.loja).nome} · ${euro(a.preco_imediato ?? a.preco_normal)}</small>`
      : a === null ? html`<b>Ainda não conheço este artigo</b><small>${so_lojas.length === 1 && so_lojas[0] === "continente" ? "Procura-o no Continente e usa “Trazer preços do Continente”: vem o preço e a imagem." : "Não encontrei nenhum desta marca nos preços lidos."}</small>`
        : html`<small>A app escolhe o mais barato.</small>`}
      ${foto ? html`<small>Imagem escolhida por ti.</small>` : ""}</div></div>
      <div class="acoes"><label class="btn">Escolher imagem<input class="escondido" type="file" accept="image/*" data-ficheiro></label>
        ${foto ? html`<button type="button" class="btn" data-sem-foto>Usar a do site</button>` : ""}
        ${so_lojas.includes("continente") ? html`<button type="button" class="btn" data-continente>Trazer do Continente</button>` : ""}</div>`;
  };
  abrirDialogo({
    titulo: p.nome,
    corpo: html`<div data-amostra></div><h3>Onde compras isto?</h3>
      ${estado.db.lojas.map((l) => visto(l.nome, `loja-${l.id}`, lojas.includes(l.id)))}
      <p class="nota">Sem nenhuma marcada, a app escolhe a mais barata.</p>
      ${escolha("Que marca?", "marca", [["", "Qualquer marca"], ["propria", "Só marca própria da loja"], ["outra", "Só uma marca que eu escrevo"]], marca && marca !== "propria" ? "outra" : marca)}
      ${campo("Marca", "marca_nome", marca && marca !== "propria" ? marca : "", { se: "marca=outra" })}
      ${itens.length ? visto("Só desta vez", "vez", temVez, { ajuda: "Com o visto vale só para esta lista. Sem o visto fica assim em todas" }) : ""}`,
    aoAbrir: (form, d) => {
      const mostrar = () => { form.querySelector("[data-amostra]").innerHTML = amostra(form); };
      form.addEventListener("input", (ev) => { if (!ev.target.matches("[data-ficheiro]")) mostrar(); });
      form.addEventListener("change", async (ev) => {
        if (!ev.target.matches("[data-ficheiro]") || !ev.target.files[0]) return;
        try { foto = await reduzirFoto(ev.target.files[0]); d.erro(""); mostrar(); } catch (x) { d.erro(x.message); }
      });
      form.addEventListener("click", (ev) => {
        if (ev.target.closest("[data-sem-foto]")) { foto = null; mostrar(); }
        if (ev.target.closest("[data-continente]")) colarContinente([{ produto_id: p.id, variante: itens[0]?.variante ?? p.variante_padrao ?? null }], mostrar);
      });
      mostrar();
    },
    guardar: (f) => {
      const { so_lojas, so_marca, tipo } = ler(f);
      if (tipo === "outra" && !so_marca) return "Escreve o nome da marca.";
      const vez = f.elements.vez?.checked;
      alterar((e) => {
        produto(p.id, e).foto = foto;
        if (!vez) {
          const alvo = Object.assign(produto(p.id, e), { so_lojas, so_marca });
          if (alvo.espera) for (const k of ["so_lojas", "so_marca"]) delete alvo.espera[k];
        }
        for (const i of e.lista) if (i.produto_id === p.id) {
          // A escolha nova manda, menos no que já está no carrinho.
          if (!Object.keys(e.riscados).some((k) => k.endsWith(`|${chaveItem(i)}`))) for (const k of ["oferta", "real", "fixo"]) delete i[k];
          if (vez) Object.assign(i, { so_lojas, so_marca });
          else { delete i.so_lojas; delete i.so_marca; }
        }
      });
      toast(vez ? "Guardado só para esta lista" : "Guardado para as próximas listas");
    },
  });
}

/** Botões de um produto que está na lista. */
export const botoesOnde = (p, item) => html`${temTamanhos(p) ? html`<select class="tamanho" data-muda="tamanho" data-id="${p.id}" aria-label="${eOvos(p) ? "Tipo" : "Tamanho"} de ${p.nome}">
    <option value="">Qualquer ${eOvos(p) ? "tipo" : "tamanho"}</option>${Object.entries(eOvos(p) ? TIPO_OVO : TAMANHO).map(([k, t]) => html`<option value="${k}" ${tamanhoDoItem(item, p) === k ? html`selected` : ""}>${t}</option>`)}</select>` : ""}<div class="chips onde"><button class="chip" data-acao="onde" data-id="${p.id}">${etiquetaOnde({ ...p, tamanho: null }, { ...item, tamanho: undefined }) || "Qualquer loja"}</button>
  <button class="chip" data-acao="esperar" data-id="${p.id}">Esperar promoção</button></div>`;

const mesmo = (a, b) => a.produto_id === b.produto_id && (a.variante ?? null) === (b.variante ?? null);
/** Produtos à espera que ainda não foram para a lista. */
const aEspera = () => estado.db.produtos.filter((p) => p.espera && !p.espera.comprado && !estado.lista.some((i) => mesmo(i, itemDeEspera(p))));
const nomeDe = (p) => nomeCompleto(p, itemDeEspera(p).variante);
const promocoes = (p) => promocoesDe({ lojas: estado.db.lojas, produtos: [p], ofertas: ofertas() }, itemDeEspera(p), { hoje: hoje() });

function textoPromocao({ loja: l, oferta: o }) {
  const agora = o.preco_imediato ?? o.preco_normal;
  const desce = agora < o.preco_normal;
  const q = o.promocao_quantidade;
  return html`<b>${euro(agora)}</b>${desce ? html` em vez de ${euro(o.preco_normal)} (menos ${Math.round((1 - agora / o.preco_normal) * 100)}%)` : o.antes > agora ? html` · antes ${euro(o.antes)}, diz a loja` : ""}
    ${q ? (q.tipo === "leve_pague" ? ` · Leve ${q.leve} Pague ${q.pague}` : ` · ${q.n}.ª unidade -${numero(q.desconto_pct)}%`) : ""}${o.retorno_cartao ? ` · ${euro(o.retorno_cartao)} em cartão` : ""}
    <small>${loja(l).nome} · ${descricao(o) || "sem marca"}</small>`;
}

function cartaoEspera(p, { promocoes: ps, mais_barato: mb }) {
  const falta = diasAte(p.espera.ate, hoje());
  const quase = falta != null && falta <= QUASE;
  const so = etiquetaOnde(p, itemDeEspera(p));
  const aMao = lojasDoItem(itemDeEspera(p), p)?.every((l) => l === "continente");
  return html`<li class="espera ${ps.length ? "promo" : ""}"><div class="topo-espera">${imagem(p, itemDeEspera(p))}<div><b>${nomeDe(p)}</b>
      ${ps.length ? html`<span class="selo">Em promoção</span>` : ""}
      ${ps.slice(0, 2).map((x) => html`<p>${textoPromocao(x)}</p>`)}
      ${mb ? html`<p class="nota">Atenção: ${mb.oferta.nome || mb.oferta.marca} no ${loja(mb.loja).nome} fica mais barato, mesmo sem promoção (${numero(Math.round(mb.por_medida * 100) / 100)} €/${mb.metrica}).</p>` : ""}
      ${quase ? html`<p class="alerta">${falta < 0 ? "Já devia ter acabado" : falta === 0 ? "Acaba hoje" : `Acaba daqui a ${falta} ${falta === 1 ? "dia" : "dias"}`}${ps.length ? "" : " e ainda não há promoção"}.</p>` : ""}
      <small>${[so, `à espera desde ${dataPt(p.espera.desde)}`, p.espera.ate && !quase && `dura até ${dataPt(p.espera.ate)}`].filter(Boolean).join(" · ")}</small>
      ${aMao && !ps.length ? html`<small>As promoções do Continente só se sabem com “Ver no Continente”.</small>` : ""}</div></div>
    <div class="acoes"><button class="btn ${ps.length || quase ? "principal" : ""}" data-acao="espera-lista" data-id="${p.id}">${ps.length ? "Pôr na lista" : "Está a acabar"}</button>
      <button class="btn" data-acao="espera-editar" data-id="${p.id}">Alterar</button></div></li>`;
}

export function seccaoEspera(ui) {
  const todos = aEspera().map((p) => ({ p, r: promocoes(p), d: diasAte(p.espera.ate, hoje()) }));
  if (!todos.length) return "";
  const primeiro = todos.filter((x) => x.r.promocoes.length || (x.d != null && x.d <= QUASE));
  const resto = todos.filter((x) => !primeiro.includes(x));
  const lista = (l) => html`<ul>${l.map((x) => cartaoEspera(x.p, x.r))}</ul>`;
  const semContinente = todos.some(({ p }) => !estado.db.ofertas.some((o) => o.loja === "continente" && o.produto_id === p.id && o.data === hoje()));
  return html`<section class="cartao"><h2>À espera de promoção</h2>
    ${primeiro.length ? lista(primeiro) : html`<p class="nota">Ainda não há promoções no que está à espera.</p>`}
    ${resto.length ? html`<details data-det="espera" ${ui.abertos.has("espera") ? html`open` : ""}><summary>${primeiro.length ? "Sem promoção" : "Ver"} (${resto.length})</summary>${lista(resto)}</details>` : ""}
    ${semContinente ? html`<div class="acoes"><button class="btn" data-acao="atualizar-continente">Ver no Continente</button></div>` : ""}
    ${avisos.fase === "desligados" ? html`<div class="acoes"><button class="btn" data-acao="ligar-avisos">🔔 Avisar-me neste telemóvel</button></div>`
      : html`<p class="nota">${avisos.fase === "ligados" ? "🔔 Avisos ligados neste telemóvel." : "Neste aparelho, os avisos só aparecem ao abrir a app."}</p>`}</section>`;
}

/** No fim da lista de cada loja: o que convém confirmar na prateleira. */
export function esperaNaLoja(lojaId) {
  const ps = aEspera().filter((p) => podeNaLoja(itemDeEspera(p), p, lojaId));
  if (!ps.length) return "";
  return html`<section class="cartao"><h3>À espera de promoção: vê se há nesta loja</h3><ul>${ps.map((p) => {
    const x = promocoes(p).promocoes.find((y) => y.loja === lojaId);
    return html`<li class="linha"><span><b>${nomeDe(p)}</b>${x ? html`<small>${textoPromocao(x)}</small>` : html`<small>${etiquetaOnde(p, itemDeEspera(p))}</small>`}</span>
      <button class="btn" data-acao="espera-encontrei" data-id="${p.id}" data-loja="${lojaId}">Encontrei promoção</button></li>`;
  })}</ul></section>`;
}

/** Ao riscar um artigo, deixa de estar à espera; se foi engano, volta. */
export function marcarComprado(e, chaveProduto, comprado) {
  const p = e.db.produtos.find((x) => x.espera && chaveProduto.startsWith(`${x.id}::`));
  if (p && chaveProduto === `${p.id}::${itemDeEspera(p).variante ?? "_"}`) p.espera.comprado = comprado;
}

function porNaLista(e, p, extra = {}) {
  const item = itemDeEspera(p);
  const atual = e.lista.find((i) => mesmo(i, item));
  if (atual) Object.assign(atual, extra);
  else e.lista.push({ ...item, ...extra });
}

export const mudancas = {
  tamanho: (el) => alterar((e) => {
    const { id } = el.dataset;
    produto(id, e).tamanho = el.value || null;
    // O que já está no carrinho não muda.
    for (const i of e.lista) if (i.produto_id === id && !Object.keys(e.riscados).some((k) => k.endsWith(`|${chaveItem(i)}`))) for (const k of ["oferta", "real", "fixo", "tamanho"]) delete i[k];
  }),
};
export const acoes = {
  onde: (el) => formOnde(produto(el.dataset.id)),
  esperar: (el) => {
    const p = produto(el.dataset.id);
    const i = estado.lista.find((x) => x.produto_id === p.id) ?? novoItem(p);
    alterar((e) => {
      produto(p.id, e).espera = { variante: i.variante, quantidade: i.quantidade, unidade: i.unidade, desde: hoje(), ate: null, ...destaVez(i) };
      e.lista = e.lista.filter((x) => !mesmo(x, i));
    });
    toast(`${p.nome} ficou à espera de promoção`);
  },
  "espera-lista": (el) => {
    alterar((e) => porNaLista(e, produto(el.dataset.id)));
    toast("Já está na lista");
  },
  "espera-encontrei": (el) => {
    alterar((e) => porNaLista(e, produto(el.dataset.id), { so_lojas: [el.dataset.loja] }));
    toast(`Já está na lista do ${loja(el.dataset.loja).nome}`);
  },
  "espera-editar": (el) => {
    const p = produto(el.dataset.id);
    const x = itemDeEspera(p);
    abrirDialogo({
      titulo: nomeDe(p),
      corpo: html`${p.variantes.length ? escolha("Variante", "variante", p.variantes.map((v) => [v, v]), x.variante) : ""}
        ${campo("Quanto queres comprar", "quantidade", x.quantidade, { tipo: "numero", sufixo: nomeUnidade(x.unidade) })}
        ${campo("O que tens dura até", "ate", p.espera.ate ?? "", { tipo: "date", ajuda: `Opcional. A app avisa ${QUASE} dias antes` })}
        <button type="button" class="btn" data-onde>Loja e marca: ${etiquetaOnde(p, x) || "qualquer"}</button>`,
      extra: html`<button type="button" class="btn perigo" data-retirar>Já não quero</button>`,
      aoAbrir: (form, d) => {
        form.querySelector("[data-onde]").addEventListener("click", () => { d.fechar(); formOnde(p); });
        form.querySelector("[data-retirar]").addEventListener("click", () => { alterar((e) => { produto(p.id, e).espera = null; }); d.fechar(); });
      },
      guardar: (f) => {
        const quantidade = valorNumero(f, "quantidade", "Quanto queres comprar", { obrigatorio: true, min: 0.001 });
        const { ate, variante } = f.elements;
        alterar((e) => Object.assign(produto(p.id, e).espera, { quantidade, ate: ate.value || null, variante: variante?.value ?? null }));
      },
    });
  },
  "ligar-avisos": async (_, ui) => { toast(await ligarAvisos()); ui.redesenhar(); },
};
