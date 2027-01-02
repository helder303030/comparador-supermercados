// "Atualizar Continente": todos de uma vez pelo ChatGPT (ligação oficial do Continente), copiando o pedido e colando a resposta; ou um artigo da lista de cada vez. A app abre a pesquisa certa; quem lê a página é a pessoa, com o atalho.
import { html, dataPt, euro, hoje, nomeCompleto, semAcentos, tamanho } from "../util.js";
import { estado, alterar, categorias, chaveItem } from "../estado.js";
import { abrirDialogo, toast } from "../dialogos.js";
import { imagemSegura, ofertas } from "../precos.js";
import { colarContinente, noChrome } from "./continente.js";
import { tamanhoDoItem } from "../../motor/escolhas.js";
import { PEDIDO_IMAGENS, imagemPara, lerImagens, PEDIDO_INCOMPLETO, POR_PEDIDO, TAMANHOS_PEDIDO, eProprio, daMarcaDaLoja, daMarcaDoProduto, outrosNomes, escreverPedido, lerPedido, habituais, porAtualizar, precoDe } from "../../motor/index.js";

// Por onde se vai, só neste telemóvel e só hoje: não é uma escolha. O preço guardado, esse, passa para todos.
const CHAVE = "continente-abertos";
function abertos() {
  try { const x = JSON.parse(localStorage.getItem(CHAVE)); return x?.dia === hoje() && Array.isArray(x.itens) ? x.itens : []; } catch { return []; }
}
function marcar(k) {
  try { localStorage.setItem(CHAVE, JSON.stringify({ dia: hoje(), itens: [...abertos().filter((x) => x !== k), k] })); } catch { /* sem espaço: só se perde a ordem */ }
}
/** Um artigo da marca Pingo Doce ou Auchan procura-se no Continente pelo da marca Continente. */
export function igualNoContinente(p, item) {
  const x = eProprio(p) && daMarcaDaLoja(p, ofertas(), "continente", item);
  const { volume_l, ...e } = x?.oferta?.embalagem ?? {};
  return x ? { nome: x.nome, tamanho: x.oferta ? tamanho(e.peso_kg ? e : x.oferta.embalagem, x.oferta.a_peso) : "" } : null;
}
/** O artigo que se quer, com o nome, a marca e o tamanho que as outras lojas lhe dão; null se serve o mais barato. */
function artigoCerto(p, item) {
  const igual = igualNoContinente(p, item);
  const nomes = (nome) => outrosNomes(p, ofertas(), nome, "continente");
  if (igual) return { ...igual, nomes: nomes(igual.nome), parecido: !!igual.tamanho, marca: "Continente" };
  const x = eProprio(p) && daMarcaDoProduto(p, ofertas(), "continente", item);
  return x ? { nome: x.nome, nomes: nomes(x.nome), marca: x.marca, parecido: !tamanhoDoItem(item, p) && !!tamanho(x.oferta.embalagem, x.oferta.a_peso), tamanho: tamanhoDoItem(item, p) ? TIPO[tamanhoDoItem(item, p)] : tamanho(x.oferta.embalagem, x.oferta.a_peso) } : null;
}
export const TIPO = { solo: "do solo", "ar-livre": "de ar livre", bio: "biológicos", pequena: "em embalagens pequenas, até 33 cl", media: "em embalagens de 50 cl", grande: "em garrafas ou pacotes de 1 L ou mais (ou pack desses), não mais pequenos" };
/** Os que o ChatGPT disse hoje que o Continente não tem: não se voltam a pedir no mesmo dia. Só neste telemóvel. */
const NAO_HA = "continente-nao-ha-2"; // mudar quando o pedido passar a procurar melhor: volta-se a perguntar
function naoHa() {
  try { const x = JSON.parse(localStorage.getItem(NAO_HA)); return x?.dia === hoje() && Array.isArray(x.itens) ? x.itens : []; } catch { return []; }
}
/** A última resposta colada hoje, para se poder voltar atrás e pôr um visto que ficou por pôr. Só neste telemóvel. */
const ULTIMA = "continente-ultima";
function ultima() {
  try { const x = JSON.parse(localStorage.getItem(ULTIMA)); return x?.dia === hoje() && typeof x.texto === "string" && Array.isArray(x.quem) ? x : null; } catch { return null; }
}
/** Há artigos da lista com preço de hoje no Continente e sem a imagem de lá? */
const semImagem = (usuais = false) => ofertas().filter((o) => o.loja === "continente" && o.nome && o.data === hoje() && !imagemSegura(o.imagem) && (usuais || estado.lista.some((i) => i.produto_id === o.produto_id && (i.variante ?? null) === (o.variante ?? null))));
/** As imagens ficam nos artigos já guardados e na última resposta, para se verem também os que ficaram sem visto. Devolve quantas. */
function juntarImagens(texto) {
  const imagens = lerImagens(texto);
  const u = ultima();
  if (u) try { localStorage.setItem(ULTIMA, JSON.stringify({ ...u, texto: `${u.texto}\n${imagens.map((x) => `${x.n ?? "-"} | ${x.nome} | ${x.imagem}`).join("\n")}` })); } catch { /* vê-se na mesma nos guardados */ }
  const doContinente = estado.db.ofertas.filter((o) => o.loja === "continente" && o.nome);
  const marcas = (nome) => new Set(doContinente.filter((o) => o.nome === nome).map((o) => o.marca || "")).size;
  const novas = new Map(doContinente.flatMap((o) => { const i = imagemPara(imagens, o.nome, null, o.marca); return i && marcas(o.nome) === 1 && i !== o.imagem ? [[o.id, i]] : []; }));
  if (novas.size) alterar((e) => { for (const o of e.db.ofertas) if (novas.has(o.id)) o.imagem = novas.get(o.id); }, { contas: false });
  return imagens.length;
}
export const haResposta = () => !!ultima();
/** Primeiro os que ainda não se abriram hoje. */
function fila(todos = false, usuais = false, categoria = "") {
  const vistos = abertos();
  return porAtualizar({ ...estado, db: { ...estado.db, ofertas: ofertas() } }, "continente", hoje(), { todos, usuais }).filter((x) => !categoria || x.produto.categoria === categoria).map((x) => ({ ...x, igual: igualNoContinente(x.produto, x.item), nao_ha: naoHa().includes(chaveItem(x.item)), k: chaveItem(x.item), nome: nomeCompleto(x.produto, x.item.variante) }))
    .map((x) => ({ ...x, visto: vistos.indexOf(x.k) })).sort((a, b) => a.visto - b.visto);
}
/** Os que vale a pena pedir agora. */
const porPedir = (f = fila()) => f.filter((x) => !x.nao_ha);
export const quantosFaltam = () => porPedir().length;
/** O que se abriu há pouco e ainda não tem preço de hoje: o que se espera que o atalho traga. */
export const esperado = () => { const k = abertos().at(-1); return fila().find((x) => x.k === k) ?? null; };
/** Ainda há algum que hoje não se abriu? */
export const haSeguinte = (usuais = false) => fila(false, usuais).some((x) => x.visto < 0) && abertos().length > 0;

const endereco = (x) => noChrome(`https://www.continente.pt/pesquisa/?q=${encodeURIComponent(x.oferta?.nome || (x.igual && `${x.igual.nome} continente`) || [x.produto.nome, x.item.variante].filter(Boolean).join(" "))}`);
const estadoDe = (x) => (x.oferta ? `${euro(precoDe(x.oferta))}, visto em ${dataPt(x.oferta.data)}` : "Ainda sem preço");

/** O último pedido copiado, para os números da resposta dizerem de que produto são. */
const PEDIDO = "continente-pedido";
function pedidos() {
  try { const x = JSON.parse(localStorage.getItem(PEDIDO)); return x?.dia === hoje() && Array.isArray(x.itens) ? x.itens : []; } catch { return []; }
}
function pedidoCom(k) {
  try { return pedidos().length > 0 && !!JSON.parse(localStorage.getItem(PEDIDO))[k]; } catch { return false; }
}

/** Quantos produtos vão em cada pedido da lista de atualização. Só neste telemóvel. */
const CADA = "continente-cada";
const lerCada = () => { try { return TAMANHOS_PEDIDO.find((x) => String(x) === localStorage.getItem(CADA)) ?? POR_PEDIDO; } catch { return POR_PEDIDO; } };
/** Quantos há na lista de atualização. */
export const quantosHabituais = () => habituais(estado, { todos: true }).length;
function mudarHabitual(id, variante, fora) {
  alterar((e) => {
    const p = e.db.produtos.find((x) => x.id === id);
    const l = new Set(p.fora_atualizacao ?? []);
    if (fora) l.add(variante); else l.delete(variante);
    p.fora_atualizacao = [...l];
  }, { contas: false });
}
function listaDosHabituais(categoria, abertos) {
  const precos = new Map();
  for (const o of ofertas()) if (o.loja === "continente") { const k = chaveItem(o); if (!(precos.get(k) >= o.data)) precos.set(k, o.data); }
  const linha = (x, fora) => {
    const visto = precos.get(chaveItem(x.item));
    return html`<li class="linha"><span>${nomeCompleto(x.produto, x.item.variante)}<small>${[visto ? `Continente: preço de ${dataPt(visto)}` : "Ainda sem preço do Continente", x.listas > 1 && `em ${x.listas} listas`].filter(Boolean).join(" · ")}</small></span>
      <button type="button" class="btn" data-habitual="${x.produto.id}" data-variante="${x.item.variante ?? ""}" data-fora="${fora ? "" : "1"}">${fora ? "Voltar a pôr" : "Retirar"}</button></li>`;
  };
  const daqui = (l) => l.filter((x) => !categoria || x.produto.categoria === categoria);
  const todos = daqui(habituais(estado, { todos: true }));
  const grupo = (i, k, titulo, l, fora) => (l.length ? html`<details data-${k} ${abertos[i] ? html`open` : ""}><summary>${titulo} (${l.length})</summary><ul>${l.map((x) => linha(x, fora))}</ul></details>` : "");
  return html`${grupo(0, "produtos", "O que usas", todos.filter((x) => x.usado))}${grupo(1, "outros", "Outros produtos", todos.filter((x) => !x.usado))}${grupo(2, "retirados", "Retirados", daqui(habituais(estado, { retirados: true })), true)}`;
}

/** Com `usuais`, é a lista de atualização (em Dados): tudo o que se costuma comprar, e não só a lista aberta. */
/** O que escrever na pesquisa do site para ver a categoria quase toda: "Queijo", "Iogurtes", "Ovos"… */
const pesquisasDe = (categoria) => [...new Map(estado.db.produtos.filter((p) => p.categoria === categoria).map((p) => p.nome.split(/\s/)[0]).map((n) => [semAcentos(n).toLowerCase().replace(/s$/, ""), n])).values()].sort((a, b) => a.localeCompare(b, "pt"));

export function atualizarContinente(aoMudar = () => {}, usuais = false, categoria = "") {
  let primeiro = null;
  let cada = usuais ? lerCada() : POR_PEDIDO;
  let todos = pedidoCom("todos") && pedidoCom("usuais") === usuais; // um pedido da lista toda que ainda espera pela resposta
  abrirDialogo({
    titulo: usuais ? "Lista de atualização" : "Atualizar Continente",
    corpo: html`${usuais ? html`<p class="nota">Todos os produtos da app. Primeiro vai a lista aberta, depois o que costumas comprar e, no fim, os outros.</p><label class="campo"><span>Categoria</span><select name="categoria"></select></label>` : ""}<div data-ia></div>${usuais ? html`<details><summary>Mais rápido: uma página inteira do Continente</summary><ol class="passos"><li><span data-pesquisas></span></li><li>Desce até veres os que queres. Podem ser até 2000.</li><li>Toca no endereço, em cima, escreve <b>precos</b> e toca no atalho com a estrela.</li></ol><p class="nota">Vêm todos de uma vez, já com as imagens, e sem ChatGPT. Confirmas antes de guardar.</p></details><div data-habituais></div>` : ""}
      <details data-um><summary>Um de cada vez, com o atalho</summary><div data-fila></div>
        <div class="acoes"><button type="button" class="btn" data-atalho>Ainda não tenho o atalho</button></div></details>`,
    aoAbrir: (form, d) => {
      const receber = (texto, outraVez = null) => {
        const quem = outraVez ?? pedidos();
        d.fechar();
        if (!outraVez) try {
          localStorage.removeItem(PEDIDO);
          localStorage.setItem(ULTIMA, JSON.stringify({ dia: hoje(), texto: texto.slice(0, 300000), quem }));
        } catch { /* só não se pode voltar a ver */ }
        const lido = lerPedido(texto, quem);
        try { if (lido.nao_ha.length) localStorage.setItem(NAO_HA, JSON.stringify({ dia: hoje(), itens: [...new Set([...naoHa(), ...lido.nao_ha.map(chaveItem)])] })); } catch { /* volta-se a pedir */ }
        const seguinte = () => setTimeout(() => atualizarContinente(aoMudar, usuais, categoria), 300);
        colarContinente([], () => { aoMudar(); if (haSeguinte(usuais) || porPedir(fila(false, usuais, categoria)).length) seguinte(); }, { ...lido, pedidos: quem, texto: "" }, false, { seguinte });
      };
      /** Preços, ou só as imagens pedidas a seguir. */
      const entregar = (t) => {
        if (lerPedido(t).artigos.length || !lerImagens(t).length) return receber(t);
        const n = juntarImagens(t);
        toast(n === 1 ? "1 imagem do Continente" : `${n} imagens do Continente`);
        aoMudar();
        if (ultima()) receber(ultima().texto, ultima().quem); else mostrar();
      };
      const copiar = async () => {
        const f = fila(todos, usuais, categoria);
        const itens = (!todos && porPedir(f).length ? porPedir(f) : f).slice(0, cada);
        const texto = escreverPedido(itens.map((x) => ({ ...x, certo: artigoCerto(x.produto, x.item), tipo: TIPO[tamanhoDoItem(x.item, x.produto)] })));
        try { await navigator.clipboard.writeText(texto); } catch { return d.erro("O telemóvel não deixou copiar o pedido."); }
        try { localStorage.setItem(PEDIDO, JSON.stringify({ dia: hoje(), todos, usuais, itens: itens.map((x) => ({ produto_id: x.produto.id, variante: x.item.variante ?? null })) })); } catch { /* reconhece-se pelo nome */ }
        itens.forEach((x) => marcar(x.k));
        toast("Pedido copiado. Agora abre o ChatGPT");
        form.querySelector("[data-copiar]").classList.remove("principal");
        form.querySelector("[data-colar-resposta]").classList.add("principal");
      };
      const colar = async () => {
        const caixa = form.elements.resposta;
        if (caixa.value.trim()) return entregar(caixa.value);
        let t = "";
        try { t = await navigator.clipboard.readText(); } catch { /* o telemóvel não deixa: cola-se à mão */ }
        if (lerPedido(t).artigos.length || lerImagens(t).length) return entregar(t);
        form.querySelector("[data-caixa]").hidden = false;
        d.erro(t ? "O que está copiado não tem preços. Copia a resposta do ChatGPT. Se ele não deu preços, toca em “Não deu a lista?”." : "Cola a resposta na caixa e toca outra vez em “Colar resposta”.");
        caixa.focus();
      };
      const mostrar = () => {
        const f = fila(todos, usuais, categoria);
        const inteira = todos ? 0 : fila(true, usuais, categoria).length;
        if (usuais) {
          const faltam = porPedir(fila(false, true));
          form.elements.categoria.innerHTML = [["", "Todas"], ...categorias().map((c) => [c.id, c.nome])].map(([id, nome]) => html`<option value="${id}" ${id === categoria ? html`selected` : ""}>${nome} (${faltam.filter((y) => !id || y.produto.categoria === id).length})</option>`).join("");
          form.querySelector("[data-pesquisas]").innerHTML = categoria ? html`Toca no que queres ver:<span class="chips">${pesquisasDe(categoria).map((q) => html`<a class="chip" href="${noChrome(`https://www.continente.pt/pesquisa/?q=${encodeURIComponent(q)}`)}" target="_blank" rel="noopener noreferrer">${q}</a>`)}</span>` : "Abre no Chrome uma página do site com muitos produtos. Se escolheres uma categoria, em cima, aparecem aqui as pesquisas dela.";
        }
        if (usuais) form.querySelector("[data-habituais]").innerHTML = listaDosHabituais(categoria, ["produtos", "outros", "retirados"].map((k) => !!form.querySelector(`[data-${k}]`)?.open));
        const pedirTodos = inteira > f.length ? html`<button type="button" class="btn largo" data-todos>↻ Pedir ${categoria ? "a categoria" : "a lista"} toda outra vez (${inteira})</button>` : "";
        const [x, ...resto] = f;
        primeiro = x;
        const pedir = todos ? f : porPedir(f);
        const sem = todos ? [] : f.filter((y) => y.nao_ha);
        const espera = pedir.filter((y) => y.espera).length;
        const outros = pedir.filter((y) => y.outro).length;
        const comEspera = espera ? ` ${espera === 1 ? "1 está" : `${espera} estão`} à espera de promoção.` : "";
        const n = Math.min(pedir.length || f.length, cada);
        const pedido = pedidos().length > 0;
        form.querySelector("[data-um]").hidden = !x;
        const fotos = semImagem(usuais).length || (ultima() && lerPedido(ultima().texto).artigos.some((a) => !a.imagem));
        const verImagens = fotos ? html`<details><summary>Trazer as imagens do Continente</summary><p class="nota">Depois dos preços: copia esta mensagem, cola-a na <b>mesma conversa</b> do ChatGPT e envia. Copia a resposta e toca em “Colar imagens”. Só é preciso uma vez por artigo.</p>
          <button type="button" class="btn largo" data-imagens>Copiar mensagem das imagens</button><button type="button" class="btn largo" data-colar-resposta>Colar imagens</button></details>` : "";
        const caixaTexto = html`<label class="campo" data-caixa hidden><span>Cola aqui o texto</span><textarea name="resposta" rows="4"></textarea></label>`;
        form.querySelector("[data-ia]").innerHTML = !x ? html`<p><b>✓ Está tudo atualizado.</b></p><p class="nota">${usuais ? (categoria ? "Os produtos desta categoria já têm" : "Todos os produtos já têm") : "Os artigos da tua lista já têm"} preço de hoje no Continente.</p>${pedirTodos}${ultima() ? html`<button type="button" class="btn largo" data-rever>↩ Ver outra vez a última resposta</button>` : ""}${verImagens}${caixaTexto}`
          : html`<p class="nota">${todos ? `A lista toda: ${f.length === 1 ? "1 artigo" : `${f.length} artigos`}, também os que já têm preço de hoje.` : !pedir.length ? "Está tudo pedido." : pedir.length === 1 ? (usuais ? "Falta o preço de hoje de 1 produto." : "Falta 1 artigo da tua lista.") : usuais ? `Falta o preço de hoje de ${[pedir.length - outros && `${pedir.length - outros} dos que usas`, outros && `${outros} outros`].filter(Boolean).join(" e de ")}.${pedir.length > cada ? ` São ${Math.ceil(pedir.length / cada)} pedidos, um de cada vez; podes parar e continuar depois.` : ""}` : `Faltam ${pedir.length} artigos da tua lista.`}${comEspera}${sem.length ? ` Não há no Continente: ${sem.map((y) => y.nome).join(", ")}.` : ""}${!usuais && pedir.length > n ? ` Vão ${n} de cada vez.` : ""}</p>
          <h3>Todos de uma vez, com o ChatGPT</h3>
          ${usuais && pedir.length > POR_PEDIDO ? html`<p class="nota">Quantos em cada pedido:</p><div class="chips">${TAMANHOS_PEDIDO.filter((x, i) => !i || TAMANHOS_PEDIDO[i - 1] < pedir.length).map((x) => html`<button type="button" class="chip" data-cada="${x}" aria-pressed="${String(x === cada)}">${x === Infinity ? "Todos" : x}</button>`)}</div>${cada > POR_PEDIDO ? html`<p class="nota">Com muitos, o ChatGPT demora e pode deixar alguns por responder: esses vão no pedido seguinte.</p>` : ""}` : ""}
          <button type="button" class="btn largo ${pedido || !pedir.length ? "" : "principal"}" data-copiar>${pedir.length ? "1. Copiar pedido" : "Perguntar outra vez"} (${n})</button>
          ${pedirTodos}
          <a class="btn largo" href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">2. Abrir o ChatGPT</a>
          <p class="nota">Escreve <b>@</b>, escolhe <b>Continente</b>, cola o pedido e envia. Quando responder, copia a resposta e volta aqui.</p>
          <button type="button" class="btn largo ${pedido ? "principal" : ""}" data-colar-resposta>3. Colar resposta</button>
          ${pedido ? html`<details><summary>Não deu a lista?</summary><p class="nota">Copia esta mensagem, cola-a na mesma conversa do ChatGPT e envia. Depois copia a resposta nova.</p><button type="button" class="btn largo" data-insistir>Copiar mensagem</button></details>` : ""}
          ${ultima() ? html`<button type="button" class="btn largo" data-rever>↩ Ver outra vez a última resposta</button>` : ""}
          ${verImagens}${caixaTexto}`;
        form.querySelector("[data-fila]").innerHTML = !x ? "" : html`${x.visto >= 0 ? html`<p class="nota">Já os viste todos hoje: se algum não existe no Continente, podes fechar.</p>` : ""}
          <div class="topo-espera">${imagemSegura(x.oferta?.imagem) ? html`<div class="imagem"><img src="${imagemSegura(x.oferta.imagem)}" alt="" referrerpolicy="no-referrer"></div>` : html`<div class="imagem" aria-hidden="true">🛒</div>`}
            <div><b>${x.nome}</b><small>${x.oferta?.nome ? `${x.oferta.nome} · ` : ""}${estadoDe(x)}</small></div></div>
          <a class="btn principal largo" data-abrir="${x.k}" href="${endereco(x)}" target="_blank" rel="noopener noreferrer">Abrir no Continente</a>
          <ol class="passos"><li>Espera até veres os produtos.</li><li>Toca no endereço, em cima, escreve <b>precos</b> e toca no atalho com a estrela.</li><li>Confirma os preços. A app mostra logo o artigo seguinte.</li></ol>
          ${resto.length ? html`<button type="button" class="btn" data-saltar>Saltar este</button>
            <details><summary>${resto.length === 1 ? "Ver o outro" : `Ver os outros ${resto.length}`}</summary><ul>${resto.map((y) => html`<li class="linha"><span>${y.nome}<small>${estadoDe(y)}${y.visto >= 0 ? " · já aberto hoje" : ""}</small></span>
              <a class="btn" data-abrir="${y.k}" href="${endereco(y)}" target="_blank" rel="noopener noreferrer">Abrir</a></li>`)}</ul></details>` : ""}`;
      };
      form.addEventListener("change", (ev) => { if (ev.target.name === "categoria") { categoria = ev.target.value; todos = false; mostrar(); } });
      form.addEventListener("click", (ev) => {
        const a = ev.target.closest("[data-abrir]");
        if (a) marcar(a.dataset.abrir);
        const q = ev.target.closest("[data-cada]");
        if (q) { cada = TAMANHOS_PEDIDO.find((x) => String(x) === q.dataset.cada); try { localStorage.setItem(CADA, q.dataset.cada); } catch { /* só desta vez */ } mostrar(); }
        const h = ev.target.closest("[data-habitual]");
        if (h) { mudarHabitual(h.dataset.habitual, h.dataset.variante, !!h.dataset.fora); mostrar(); aoMudar(); }
        if (ev.target.closest("[data-todos]")) { todos = true; try { localStorage.removeItem(PEDIDO); } catch { /* nada */ } mostrar(); }
        if (ev.target.closest("[data-copiar]")) copiar();
        if (ev.target.closest("[data-insistir]")) navigator.clipboard.writeText(PEDIDO_INCOMPLETO).then(() => toast("Mensagem copiada. Cola-a na mesma conversa"), () => d.erro("O telemóvel não deixou copiar a mensagem."));
        if (ev.target.closest("[data-imagens]")) navigator.clipboard.writeText(PEDIDO_IMAGENS).then(() => toast("Mensagem copiada. Cola-a na mesma conversa"), () => d.erro("O telemóvel não deixou copiar a mensagem."));
        if (ev.target.closest("[data-colar-resposta]")) colar();
        if (ev.target.closest("[data-rever]") && ultima()) receber(ultima().texto, ultima().quem);
        if (ev.target.closest("[data-saltar]")) { marcar(primeiro.k); mostrar(); }
        if (ev.target.closest("[data-atalho]")) { d.fechar(); colarContinente([], aoMudar, null, true); }
      });
      const aoVoltar = () => { if (!form.isConnected) return document.removeEventListener("visibilitychange", aoVoltar); if (!document.hidden && !form.elements.resposta?.value) mostrar(); };
      document.addEventListener("visibilitychange", aoVoltar);
      mostrar();
    },
  });
}
