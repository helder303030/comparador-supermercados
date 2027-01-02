// Produtos do Continente: tudo o que se trouxe com o atalho, com fotografia, preço e código de barras. Não é a loja toda: o site
// não deixa ler sozinho, por isso enche-se com as páginas que a pessoa abre, e diz-se o que ainda falta trazer.
import { html, dataPt, descricao, euro, hoje, semAcentos, tamanho, urlSegura } from "../util.js";
import { abrirDialogo, toast } from "../dialogos.js";
import { estado } from "../estado.js";
import { carregarNomes, imagemSegura, todosArtigos } from "../precos.js";
import { abrir, artigosDoAtalho, artigoComCodigo, carimbo, ligarCodigo, todosOsCodigos } from "../artigos-continente.js";
import { codigosIguais, indiceDosCodigos } from "../../motor/codigos-iguais.js";
import { codigoValido, SETORES } from "../../motor/index.js";
import { reconhecer, reconhecerNome } from "../../motor/regras.js";
import { lerCodigoDeBarras } from "./leitor.js";
import { colarContinente, noChrome } from "./continente.js";
import { atalho, lerDocumento } from "../atalho-continente.js";

export const titulo = "Produtos do Continente";
const POR_VEZ = 60;
const SINAL = new Map(SETORES.map((s) => [s.id, s]));
/** Pesquisas que, juntas, trazem quase tudo o que se come, bebe ou gasta em casa. */
const PESQUISAS = {
  queijos: ["queijo", "requeijão"], laticinios: ["leite", "iogurte", "manteiga", "natas", "ovos", "sobremesa"], charcutaria: ["fiambre", "chouriço", "presunto", "salsichas", "bacon"],
  fruta: ["fruta", "legumes", "salada", "batata", "tomate", "cebola"], talho: ["frango", "porco", "vaca", "peru", "peixe", "bacalhau", "camarão"], padaria: ["pão", "tostas", "bolo", "croissant"],
  refeicoes: ["pizza", "refeição", "sopa", "hambúrguer"], congelados: ["congelado", "gelado"], snacks: ["bolachas", "chocolate", "batata frita", "snack", "frutos secos"],
  mercearia: ["arroz", "massa", "atum", "feijão", "azeite", "óleo", "molho", "cereais", "farinha", "açúcar", "café", "chá", "sal", "conserva"], bebidas: ["água", "sumo", "refrigerante", "cerveja", "vinho"],
  bebe: ["fraldas", "papa", "toalhitas"], higiene: ["champô", "gel de banho", "pasta de dentes", "desodorizante", "papel higiénico", "pensos"], limpeza: ["detergente", "amaciador", "lixívia", "limpa", "sacos do lixo", "rolo de cozinha"],
  animais: ["gato", "cão"],
};
const vista = { termo: "", setor: "", filtro: "", n: POR_VEZ };
const provaveis = { de: null, mapa: new Map(), fase: "" };

/** Códigos que o Auchan publica para o mesmo artigo: por partes, para o ecrã não prender. */
async function procurarCodigos(aoMudar) {
  if (provaveis.de === carimbo || provaveis.fase === "a_ver") return;
  provaveis.fase = "a_ver";
  try {
    await carregarNomes(["auchan"]);
    const de = carimbo;
    const auchan = todosArtigos().filter((a) => a.loja === "auchan" && a.codigo);
    const indice = indiceDosCodigos(auchan);
    const mapa = new Map();
    const artigos = artigosDoAtalho();
    for (let i = 0; i < artigos.length; i += 40) {
      for (const [id, c] of codigosIguais(artigos.slice(i, i + 40), auchan, indice).codigos) mapa.set(id, c);
      await new Promise((f) => setTimeout(f));
    }
    Object.assign(provaveis, { de: auchan.length ? de : null, mapa });
  } catch { /* sem internet: ficam só os lidos */ } finally { provaveis.fase = ""; }
  aoMudar();
}
const foto = (a) => html`<span class="imagem">${imagemSegura(a.imagem) ? html`<img src="${imagemSegura(a.imagem)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : SINAL.get(a.setor)?.sinal ?? "🛒"}</span>`;
const codigoDe = (id, certos) => certos.get(id)?.length ? { codigo: certos.get(id).join(", "), certo: true } : provaveis.mapa.has(id) ? { codigo: provaveis.mapa.get(id) } : null;

function escolhidos(certos) {
  const palavras = semAcentos(vista.termo).split(/\s+/).filter(Boolean);
  return artigosDoAtalho().filter((a) => (!vista.setor || (a.setor ?? "outros") === vista.setor)
    && (vista.filtro !== "sem_codigo" || !codigoDe(a.id, certos)) && (vista.filtro !== "sem_imagem" || !imagemSegura(a.imagem)) && (vista.filtro !== "antigos" || a.lido !== hoje())
    && (!palavras.length || (() => { const t = semAcentos(`${a.nome} ${a.marca} ${codigoDe(a.id, certos)?.codigo ?? ""}`); return palavras.every((p) => t.includes(p)); })()))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt"));
}
function mostrarLista() {
  const certos = todosOsCodigos();
  const l = escolhidos(certos);
  if (!l.length) return html`<p class="vazio">${artigosDoAtalho().length ? "Nenhum produto com essa escolha." : "Ainda não trouxeste produtos do Continente."}</p>`;
  return html`<p class="nota">${l.length} ${l.length === 1 ? "produto" : "produtos"}. Toca num para ver o código de barras.</p>
    <ul>${l.slice(0, vista.n).map((a) => { const c = codigoDe(a.id, certos); return html`<li><button class="linha" data-acao="artigo-continente" data-id="${a.id}">${foto(a)}
      <span>${descricao(a)}<small>${[tamanho(a.embalagem, a.a_peso), a.lido === hoje() ? "preço de hoje" : `preço de ${dataPt(a.lido)}`].filter(Boolean).join(" · ")}</small>
      <small>${c ? html`${c.certo ? "✓ " : ""}Código ${c.codigo}${c.certo ? "" : " (pelo Auchan)"}` : "Sem código de barras"}</small></span><b>${euro(a.preco_normal)}${a.a_peso ? "/kg" : ""}</b></button></li>`; })}</ul>
    ${l.length > vista.n ? html`<button class="btn largo" data-acao="mais-continente">Ver mais (faltam ${l.length - vista.n})</button>` : ""}`;
}
function resumo() {
  const todos = artigosDoAtalho();
  const certos = todosOsCodigos();
  const com = (f) => todos.filter(f).length;
  return html`<p><b>${todos.length}</b> produtos · <b>${com((a) => imagemSegura(a.imagem))}</b> com fotografia · <b>${com((a) => codigoDe(a.id, certos))}</b> com código de barras · <b>${com((a) => a.lido === hoje())}</b> com preço de hoje</p>
    ${provaveis.fase === "a_ver" ? html`<p class="nota">A procurar códigos de barras no Auchan…</p>` : ""}`;
}
/** Uma pesquisa está feita quando já há bastantes produtos com essa palavra no nome. */
function porTrazer(aberto) {
  const nomes = artigosDoAtalho().map((a) => ` ${semAcentos(a.nome)}`);
  const ha = (q) => { const r = ` ${semAcentos(q).replace(/s$/, "")}`; return nomes.filter((n) => n.includes(r)).length; };
  return html`<details class="cartao" data-det="continente-falta" ${aberto ? html`open` : ""}><summary>O que falta trazer</summary>
    <ol class="passos"><li>Toca numa pesquisa sem ✓.</li><li>No Continente, carrega em ver mais até ao fim.</li><li>Usa o atalho <b>precos</b> e guarda.</li></ol>
    ${Object.entries(PESQUISAS).map(([s, l]) => html`<h3>${SINAL.get(s).sinal} ${SINAL.get(s).nome}</h3><div class="chips">${l.map((q) => { const n = ha(q); return html`<a class="chip" href="${noChrome(`https://www.continente.pt/pesquisa/?q=${encodeURIComponent(q)}`)}">${n >= 20 ? "✓ " : ""}${q}${n ? ` (${n})` : ""}</a>`; })}</div>`)}</details>`;
}
export function desenhar(ui) {
  const contagem = Object.groupBy(artigosDoAtalho(), (a) => a.setor ?? "outros");
  return html`<section class="cartao" data-resumo>${resumo()}</section>${porTrazer(ui.abertos.has("continente-falta"))}
    <div class="barra"><span class="com-x"><input type="search" name="termo-continente" placeholder="Nome, marca ou código" aria-label="Procurar nos produtos do Continente" value="${vista.termo}" autocomplete="off" enterkeyhint="search"><button type="button" class="limpar" data-limpar aria-label="Apagar o que escrevi">✕</button></span>
      <button class="btn" data-acao="ler-continente" aria-label="Ler código de barras">Ler código</button></div>
    <label class="btn largo">Abrir documento do atalho<input type="file" class="escondido" data-muda="documento-continente"></label>
    <p class="nota">Com mais de 2000 produtos na página, o atalho guarda-os num documento, nas Transferências. Abre-o aqui. Só funciona com o atalho novo. <button type="button" class="btn" data-acao="copiar-atalho-novo">Copiar atalho novo</button></p>
    ${artigosDoAtalho().length ? html`<button class="btn largo" data-acao="copiar-nomes">Nomes para ensinar a app</button>` : ""}
    <div class="lado"><label class="campo"><span>Categoria</span><select data-muda="setor-continente"><option value="">Todas</option>${SETORES.filter((s) => contagem[s.id]).map((s) => html`<option value="${s.id}" ${s.id === vista.setor ? html`selected` : ""}>${s.nome} (${contagem[s.id].length})</option>`)}</select></label>
      <label class="campo"><span>Mostrar</span><select data-muda="filtro-continente">${[["", "Todos"], ["sem_codigo", "Sem código de barras"], ["sem_imagem", "Sem fotografia"], ["antigos", "Sem preço de hoje"]].map(([k, t]) => html`<option value="${k}" ${k === vista.filtro ? html`selected` : ""}>${t}</option>`)}</select></label></div>
    <section class="cartao" id="do-continente" aria-live="polite">${mostrarLista()}</section>`;
}
export function depois(raiz, ui) {
  const aqui = () => ui.vista === "continente";
  const refazer = () => { if (!aqui()) return; raiz.querySelector("[data-resumo]").innerHTML = resumo(); raiz.querySelector("#do-continente").innerHTML = mostrarLista(); };
  raiz.querySelector("[name=termo-continente]").addEventListener("input", (e) => { Object.assign(vista, { termo: e.target.value, n: POR_VEZ }); raiz.querySelector("#do-continente").innerHTML = mostrarLista(); });
  abrir().then(() => procurarCodigos(refazer));
}

/** O artigo, com o código de barras para confirmar ou juntar. */
function verArtigo(id, ui, lido = "") {
  const a = artigosDoAtalho().find((x) => x.id === id);
  if (!a) return;
  const certos = todosOsCodigos().get(id) ?? [];
  const provavel = certos.length ? null : provaveis.mapa.get(id);
  const ler = () => lerCodigoDeBarras((c) => verArtigo(id, ui, c));
  abrirDialogo({
    titulo: "Produto do Continente", botao: "Guardar código",
    corpo: html`<div class="topo-espera">${foto(a)}<div><b>${descricao(a)}</b><small>${[tamanho(a.embalagem, a.a_peso), `${euro(a.preco_normal)}${a.a_peso ? "/kg" : ""}`, `preço de ${dataPt(a.lido)}`].filter(Boolean).join(" · ")}</small></div></div>
      ${a.antigos ? html`<p class="nota">Antes: ${Object.entries(a.antigos).reverse().map(([d, x]) => `${euro(x)} (${dataPt(d)})`).join(", ")}</p>` : ""}
      ${certos.map((c) => html`<p class="linha"><span>✓ Código ${c}</span><button type="button" class="btn" data-tirar="${c}">Não é este</button></p>`)}
      ${provavel ? html`<p class="nota">O Auchan vende este artigo com o código ${provavel}. Se for igual ao da embalagem, guarda.</p>` : ""}
      <label class="campo"><span>${certos.length ? "Juntar outro código" : "Código de barras"}</span><input name="codigo" inputmode="numeric" autocomplete="off" value="${lido || provavel || ""}"></label>
      <div class="acoes"><button type="button" class="btn" data-ler>Ler com a câmara</button>${urlSegura(a.url) ? html`<a class="btn" href="${noChrome(a.url)}">Ver no Continente</a>` : ""}</div>`,
    aoAbrir: (form, { fechar }) => form.addEventListener("click", async (ev) => {
      if (ev.target.closest("[data-ler]")) { fechar(); ler(); }
      const t = ev.target.closest("[data-tirar]")?.dataset.tirar;
      if (t) { await ligarCodigo(t, null); fechar(); toast("Código retirado"); ui.redesenhar(); }
    }),
    guardar: async (f) => {
      const c = f.codigo.value.replace(/\D/g, "");
      if (!c) return "Escreve ou lê o código de barras.";
      if (!codigoValido(c)) return "Esse código não está certo. Confirma os números.";
      if (/^0?2/.test(c) && c.length === 13) return "Esse código é da balança da loja, não do produto.";
      const outro = artigoComCodigo(c);
      if (outro && outro.id !== id && !confirm(`Esse código já está em “${outro.nome}”. Passar para este?`)) return "O código ficou como estava.";
      await ligarCodigo(c, id);
      toast("Código guardado");
      ui.redesenhar();
    },
  });
}
/**
 * Nomes dos artigos, para ensinar a app: os que não encaixam em nenhum produto, por categoria, e os outros com o produto a que
 * ficaram ligados, para se verem os enganos (massa folhada na pasta de dentes). Só nomes: sem preços nem listas.
 */
function copiarNomes() {
  let texto = "";
  abrirDialogo({
    titulo: "Nomes para ensinar a app", botao: "Guardar documento",
    corpo: html`<p data-estado aria-live="polite">A ver os artigos…</p>
      <p class="nota">Leva os nomes que a app não reconheceu e, nos outros, a que produto os ligou. Não leva preços, nem as tuas listas.</p>
      <p class="nota">O documento fica nas Transferências do telemóvel. Depois é só juntá-lo à conversa.</p>
      <button type="button" class="btn largo" data-copiar-nomes>Copiar o texto</button>
      <label class="campo"><span>Nomes</span><textarea name="nomes" rows="10" readonly></textarea></label>`,
    aoAbrir: async (form) => {
      form.querySelector("[data-copiar-nomes]").addEventListener("click", async () => {
        if (!texto) return toast("Ainda não há nomes para copiar.");
        try { await navigator.clipboard.writeText(texto); toast("Nomes copiados. Cola-os na conversa"); } catch { form.elements.nomes.select(); toast("O telemóvel não deixou copiar. Carrega no texto, escolhe tudo e copia."); }
      });
      await abrir();
      const artigos = artigosDoAtalho().filter((a) => !a.animais);
      const nomes = new Map(estado.db.produtos.map((p) => [p.id, p.nome]));
      // O que já está guardado num produto, também quando foi a pessoa a escolher.
      const guardados = new Map();
      for (const o of estado.db.ofertas) {
        if (!o.id.startsWith("auto-continente-") || !nomes.has(o.produto_id)) continue;
        const id = o.id.slice(16, -o.produto_id.length - 1);
        guardados.set(id, [...(guardados.get(id) ?? []), o.produto_id]);
      }
      const faltam = new Map(), ligados = new Map();
      const juntar = (m, k, nome) => m.set(k, (m.get(k) ?? new Set()).add(nome));
      for (let i = 0; i < artigos.length; i++) {
        if (i % 40 === 39) await new Promise((f) => setTimeout(f)); // por partes, para o ecrã não prender
        if (!form.isConnected) return;
        const a = artigos[i];
        const frio = a.setor === "congelados" || undefined;
        const pelaRegra = reconhecer(a.url ?? "", frio);
        const ids = new Set([...(guardados.get(a.id) ?? []), ...(pelaRegra.length ? pelaRegra : reconhecerNome(a.nome, frio)).map((x) => x.produto_id)].filter((id) => nomes.has(id)));
        if (!ids.size) juntar(faltam, SINAL.get(a.setor)?.nome ?? "Outros", a.nome);
        for (const id of ids) juntar(ligados, nomes.get(id), a.nome);
      }
      const contar = (m) => new Set([...m.values()].flatMap((x) => [...x])).size;
      const escrever = (m) => [...m].sort(([a], [b]) => a.localeCompare(b, "pt")).map(([k, l]) => `${k}:\n${[...l].sort((a, b) => a.localeCompare(b, "pt")).join("\n")}`).join("\n\n");
      texto = [faltam.size && `=== NÃO RECONHECIDOS (por categoria) ===\n${escrever(faltam)}`, ligados.size && `=== LIGADOS A UM PRODUTO (produto: artigos) ===\n${escrever(ligados)}`].filter(Boolean).join("\n\n");
      form.elements.nomes.value = texto;
      form.querySelector("[data-estado]").textContent = `${contar(faltam)} por reconhecer · ${contar(ligados)} ligados a um produto`;
    },
    guardar: async () => {
      if (!texto) return "Ainda não há nomes para guardar.";
      const a = document.createElement("a");
      // O sinal do início diz a quem abre o documento que tem acentos.
      a.href = URL.createObjectURL(new Blob(["\ufeff", texto], { type: "text/plain;charset=utf-8" }));
      a.download = `nomes-continente-${hoje()}.txt`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      toast("Documento guardado nas Transferências");
    },
  });
}
export const acoes = {
  "copiar-nomes": copiarNomes,
  "copiar-atalho-novo": async () => {
    try { await navigator.clipboard.writeText(atalho(location.origin + location.pathname)); toast("Atalho copiado. Cola-o no favorito precos, no Chrome"); } catch { toast("O telemóvel não deixou copiar o atalho"); }
  },
  "artigo-continente": (el, ui) => verArtigo(el.dataset.id, ui),
  "mais-continente": (_, ui) => { vista.n += POR_VEZ; ui.redesenhar(); },
  "ler-continente": (_, ui) => lerCodigoDeBarras((c) => {
    const a = artigoComCodigo(c) ?? artigosDoAtalho().find((x) => provaveis.mapa.get(x.id) === c);
    if (a) return verArtigo(a.id, ui, c);
    toast("Ainda não sei de que produto é. Procura-o pelo nome e junta-lhe o código");
  }),
};
export const mudancas = {
  "documento-continente": async (el, ui) => {
    const f = el.files[0];
    el.value = "";
    if (!f) return;
    const r = f.size < 2e7 ? lerDocumento(await f.text(), hoje()) : null;
    if (!r?.artigos.length) return toast("Este documento não é do atalho. Chama-se produtos-continente");
    toast("A ler os produtos…");
    await new Promise((ok) => setTimeout(ok, 60)); // para o aviso aparecer antes das contas
    colarContinente([], () => ui.redesenhar(), r);
  },
  "setor-continente": (el, ui) => { Object.assign(vista, { setor: el.value, n: POR_VEZ }); ui.redesenhar(); },
  "filtro-continente": (el, ui) => { Object.assign(vista, { filtro: el.value, n: POR_VEZ }); ui.redesenhar(); },
};
