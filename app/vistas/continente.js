// Preços do Continente: a loja não deixa programas lerem o site, por isso é a pessoa que abre a página
// e toca no atalho (app/atalho-continente.js) ou copia o texto; a app só interpreta o que foi colado e pede confirmação.
import { html, euro, hoje, nomeCompleto, semAcentos, tamanho } from "../util.js";
import { estado, alterar, gravarOferta, produto } from "../estado.js";
import { abrirDialogo, toast } from "../dialogos.js";
import { criarArtigo, criarOfertas, lerConteudo, lerTextoContinente, ofertasDe, precoUnitario } from "../../motor/ofertas-lidas.js";
import { chaveProduto, eProprio, escolherVencedor, ofertasPorNome, precoDe } from "../../motor/index.js";
import { diferencas } from "../../motor/mesmo-artigo.js";
import { eMarcaPropria, semPreferencia } from "../../motor/escolhas.js";
import { nomeIgual } from "../../motor/marca-igual.js";
import { itemDeEspera, promocaoDoSite } from "../../motor/espera.js";
import { favoritos } from "../listas.js";
import { vigiarImagens } from "../imagem.js";
import { imagemDoSite, imagemSegura, ofertasDoProduto } from "../precos.js";
import { atalho } from "../atalho-continente.js";
import { afinidade } from "../leitura.js";

const endereco = (p, variante) => `https://www.continente.pt/pesquisa/?q=${encodeURIComponent(`${p.nome} ${variante ?? ""}`.trim())}`;
const MEDIDA = { peso_kg: "kg", volume_l: "L", doses: "dose", rolos: "rolo", unidades: "un" };

/** Imagens dos produtos no que foi copiado: a página dá a cada uma o nome do produto. */
export function imagensDe(codigo) {
  const m = new Map();
  for (const i of new DOMParser().parseFromString(codigo ?? "", "text/html").querySelectorAll("img[alt]")) {
    const url = [i.getAttribute("src"), i.dataset.src].find((u) => /^https:\/\/www\.continente\.pt\/dw\/image\/.*\/images\/col\//.test(u ?? ""));
    const nome = i.alt.replace(/\s+/g, " ").trim();
    if (url && nome && !m.has(nome)) m.set(nome, url);
  }
  return m;
}

/** Os produtos da lista e os favoritos, para dizer à mão o que é um artigo que a app não reconheceu. */
function escolhas() {
  const m = new Map();
  for (const i of [...estado.lista.filter((x) => !x.extra), ...favoritos(estado)]) {
    const p = produto(i.produto_id);
    if (p) m.set(chaveProduto(p.id, i.variante), { produto_id: p.id, variante: i.variante ?? null, nome: nomeCompleto(p, i.variante) });
  }
  return [...m.values()].sort((a, b) => a.nome.localeCompare(b.nome, "pt"));
}
/** Sem o número da página, um artigo já guardado com o mesmo nome e tamanho é o mesmo: atualiza-se, não se repete. */
function mesmoId(o) {
  if (!o.id.startsWith("auto-continente-ia-")) return o.id;
  const igual = (x) => `${semAcentos(x.nome ?? "")}|${semAcentos(x.marca ?? "")}|${JSON.stringify(x.embalagem)}`;
  return estado.db.ofertas.find((x) => x.loja === "continente" && x.produto_id === o.produto_id && (x.variante ?? null) === o.variante && igual(x) === igual(o))?.id ?? o.id;
}
/** Artigos da página → ofertas de produtos do catálogo ou criados pela pessoa. */
function reconhecidos(artigos) {
  const produtos = new Map(estado.db.produtos.map((p) => [p.id, p]));
  const proprios = estado.db.produtos.filter((p) => eProprio(p) && p.nome);
  return artigos.map((a) => {
    // Pedido ao ChatGPT pelo número: já se sabe de que produto se falava.
    let ofertas = a.quem ? ofertasDe(a, [a.quem], produtos, hoje()) : [];
    // O nome diz que é outro produto: mostra-se, mas sem o visto.
    const peloNome = criarOfertas(a, produtos, hoje());
    // "Feijão Encarnado Cozido Continente" é o par do "Feijão Encarnado em Lata Pingo Doce", embora também sirva para "Feijão".
    const proprio = a.quem && ofertas.length > 0 && eProprio(produtos.get(a.quem.produto_id)) ? produtos.get(a.quem.produto_id).nome : null;
    // "Box Fraldas Premium T3", da marca Rascals, é o "Fraldas Bebé T3 Big Pack Rascals": a marca vem à parte do nome.
    const mesmaMarca = proprio && a.marca && semAcentos(proprio).includes(semAcentos(a.marca));
    const doPar = proprio && afinidade(`${a.nome} ${mesmaMarca ? a.marca : ""}`, proprio, proprio) >= (mesmaMarca ? 0.35 : 0.5);
    // "Macarronete Penne Grande Riscado" não é o "Macarronete Riscado": tem palavras que as outras lojas não dão ao artigo.
    const conhecidas = proprio ? ofertasDoProduto(a.quem.produto_id).filter((o) => o.loja !== "continente" && o.nome).map((o) => diferencas(o, { nome: a.nome, marca: a.marca, embalagem: ofertas[0].embalagem, preco_normal: a.preco })).filter(Boolean) : [];
    const outro = conhecidas.length > 0 && conhecidas.every((d) => d.a_mais >= 2);
    // "Cebola Picada Continente" chama-se como a do Auchan, que já é deste produto ("Cebola aos Cubos", no Pingo Doce).
    const comoOutraLoja = proprio && ofertasDoProduto(a.quem.produto_id).some((o) => o.loja !== "continente" && o.nome && eMarcaPropria(o) && nomeIgual(o.nome, a.nome)) && eMarcaPropria({ ...a, loja: "continente" });
    const duvida = !!a.duvida || !comoOutraLoja && (outro || !doPar && ofertas.length > 0 && peloNome.length > 0 && !peloNome.some((o) => o.produto_id === a.quem.produto_id && o.variante === ofertas[0].variante));
    if (!ofertas.length) ofertas = peloNome;
    const pronto = !ofertas.length && proprios.length && criarArtigo(a);
    if (pronto) ofertas = ofertasPorNome(proprios, [pronto], hoje()).map(({ automatico, por_nome, ...o }) => o);
    // Um artigo que a pessoa já disse o que é não se volta a perguntar.
    if (!ofertas.length) ofertas = ofertasDe(a, estado.db.ofertas.filter((o) => o.id.startsWith(`auto-continente-${a.id}-`)), produtos, hoje());
    return { a, duvida, ofertas: ofertas.map((o) => {
      const id = mesmoId(o);
      const antes = estado.db.ofertas.find((x) => x.id === id);
      return { ...o, ...(a.antes && o.preco_normal === a.preco && { antes: a.antes }), id, url: a.endereco ?? o.url ?? antes?.url ?? null, imagem: o.imagem ?? antes?.imagem ?? null }; // a imagem pede-se uma só vez
    }) };
  });
}
const noAndroid = () => /Android/i.test(navigator.userAgent);
/** No Android, os endereços do Continente abrem a app deles, onde não se pode copiar nem usar o atalho: pede-se o Chrome. */
export const noChrome = (url) => (noAndroid() && /^https:\/\/www\.continente\.pt\//.test(url)
  ? `intent://${url.slice(8)}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url)};end` : url);

const instalar = (aberto) => html`<details ${aberto ? html`open` : ""}><summary>Pôr o atalho no Chrome (só uma vez)</summary>
  <ol class="passos"><li>Toca em <b>Copiar atalho</b>.</li><li>No Chrome, abre uma página qualquer, toca nos três pontinhos e na estrela ☆.</li>
    <li>Toca em <b>Editar</b>. No nome escreve <b>precos</b>. Em URL apaga tudo e cola o atalho. Volta atrás para guardar.</li></ol>
  <button type="button" class="btn principal" data-copiar-atalho>Copiar atalho</button></details>`;

/** O produto deste artigo está à espera de promoção? */
const aEspera = (o) => { const p = produto(o.produto_id); return !!p?.espera && !p.espera.comprado && (itemDeEspera(p).variante ?? null) === (o.variante ?? null); };
/** Este preço já está na app, igual ao de hoje? */
const guardado = (o) => estado.db.ofertas.some((x) => x.id === o.id && x.data === hoje() && precoDe(x) === precoDe(o));

/** `aoGuardar`: chamado depois de guardar, para quem abriu a janela se atualizar. `recebido`: o que o atalho trouxe. */
export function colarContinente(faltam = [], aoGuardar = () => {}, recebido = null, semAtalho = false, { alvo = null, seguinte = null } = {}) {
  let lidos = []; // [{ a, ofertas }]
  let ofertas = [];
  let porDizer = [];
  let opcoes = [];
  let imagens = new Map();
  abrirDialogo({
    titulo: recebido?.carrinho ? "Preços do carrinho" : recebido ? "Preços do Continente" : "Trazer preços do Continente", botao: "Guardar preços",
    corpo: html`${recebido ? "" : html`<h3>Com o atalho</h3><ol class="passos"><li>Abre o Continente no Chrome, numa página com produtos: uma pesquisa, um corredor ou os teus favoritos.</li>
        <li>Desce até veres os produtos que queres.</li><li>Toca no endereço, em cima, escreve <b>precos</b> e toca no atalho com a estrela. A app abre com os preços.</li></ol>
      <div class="acoes"><a class="btn principal" href="${noChrome("https://www.continente.pt/")}" target="_blank" rel="noopener noreferrer">Abrir o Continente</a></div>
      ${instalar(semAtalho)}
      ${faltam.length ? html`<details open><summary>Procurar ${faltam.length === 1 ? "o artigo" : `os ${faltam.length} artigos`} sem preço</summary><div class="chips">${faltam.map((i) => html`<a class="chip" href="${noChrome(endereco(produto(i.produto_id), i.variante))}" target="_blank" rel="noopener noreferrer">${nomeCompleto(produto(i.produto_id), i.variante)}</a>`)}</div></details>` : ""}
      <details><summary>Sem atalho: copiar e colar</summary><p class="nota">Na página do Continente carrega no texto, “Selecionar tudo” e “Copiar”. Depois volta aqui.</p>
        <button type="button" class="btn" data-colar>Colar</button>
        <label class="campo"><span>Ou cola aqui o texto</span><textarea name="texto" rows="3"></textarea></label></details>`}
      <div data-lidos aria-live="polite"></div>`,
    aoAbrir: (form, { erro, fechar }) => {
      vigiarImagens(form);
      form.querySelector("[data-seguinte]")?.addEventListener("click", () => { fechar(); seguinte(); });
      form.addEventListener("change", (e) => {
        if (e.target.dataset.guardado != null) e.target.closest(".visto").querySelector("[data-retirar]").hidden = e.target.checked;
      });
      const copiarAtalho = async () => {
        try { await navigator.clipboard.writeText(atalho(location.origin + location.pathname)); toast("Atalho copiado"); } catch { erro("O telemóvel não deixou copiar o atalho."); }
      };
      form.addEventListener("click", (e) => { if (e.target.closest("[data-copiar-novo]")) copiarAtalho(); });
      const mostrar = (artigos) => {
        erro("");
        lidos = reconhecidos(artigos);
        ofertas = lidos.flatMap((x) => x.ofertas);
        porDizer = lidos.filter((x) => !x.ofertas.length && lerConteudo(x.a)).map((x) => x.a);
        const duvidas = new Set(lidos.filter((x) => x.duvida).flatMap((x) => x.ofertas));
        opcoes = escolhas();
        const eAlvo = (x) => !!alvo && x.produto_id === alvo.item.produto_id && (x.variante ?? null) === (alvo.item.variante ?? null);
        opcoes.sort((a, b) => eAlvo(b) - eAlvo(a));
        const faltaAlvo = !!alvo && !ofertas.some(eAlvo);
        const semResposta = (recebido?.pedidos ?? []).filter((x) => !ofertas.some((o) => o.produto_id === x.produto_id && (o.variante ?? null) === (x.variante ?? null)) && produto(x.produto_id));
        const semHaver = (recebido?.nao_ha ?? []).filter((x) => semResposta.includes(x));
        for (const x of semHaver) semResposta.splice(semResposta.indexOf(x), 1);
        const naLista = (o) => estado.lista.some((i) => i.produto_id === o.produto_id && (i.variante ?? null) === o.variante);
        ofertas.sort((a, b) => eAlvo(b) - eAlvo(a) || naLista(b) - naLista(a));
        // O ChatGPT não manda imagens: mostra-se a do teu produto, vista noutra loja.
        const minha = (o, p, item) => {
          const outra = recebido?.pedidos ? imagemSegura(ofertasDoProduto(p.id).find((x) => x.loja !== "continente" && x.imagem && (x.variante ?? null) === (o.variante ?? null))?.imagem) ?? imagemDoSite(p, item) : null;
          return imagemSegura(o.imagem) ? mini(o, outra) : mini({ imagem: outra });
        };
        const mini = (x, outra) => (imagemSegura(x.imagem) ? html`<img class="mini" src="${imagemSegura(x.imagem)}" ${outra ? html`data-outra="${outra}"` : ""} alt="" loading="lazy" referrerpolicy="no-referrer">` : "");
        form.querySelector("[data-lidos]").innerHTML = html`${artigos.length ? html`<p class="nota">Li ${artigos.length} ${artigos.length === 1 ? "produto" : "produtos"} e reconheci ${lidos.length - lidos.filter((x) => !x.ofertas.length).length}. Tira o visto aos que não estiverem certos.</p>${faltaAlvo ? html`<p class="alerta">${porDizer.length ? html`Não reconheci <b>${alvo.nome}</b>. Se estiver em baixo, diz que é ele.` : html`<b>${alvo.nome}</b> não está nesta página.`}</p>` : ""}` : html`<p class="alerta">${recebido?.pedidos ? "Não encontrei preços no que copiaste. Copia a resposta toda do ChatGPT e tenta outra vez." : "Não encontrei produtos com preço. Experimenta numa pesquisa ou num corredor do Continente."}</p>`}
          ${recebido?.antigo ? html`<div class="alerta"><p>O teu atalho é o antigo e só traz 200 de cada vez. O novo traz até 1000.</p><p>No Chrome, edita o favorito <b>precos</b>, apaga o que está em URL e cola o novo.</p><button type="button" class="btn" data-copiar-novo>Copiar atalho novo</button></div>` : ""}
          ${recebido?.notas ?? ""}
          ${recebido?.pedidos ? html`<p class="nota">O ChatGPT pode enganar-se: compara um ou dois com o site.${ofertas.every((o) => imagemSegura(o.imagem)) ? "" : " Enquanto não trouxeres as imagens do Continente, vês a do teu produto noutra loja."}</p>` : ""}
          ${recebido?.fora?.length ? html`<p class="alerta">Ficaram de fora por as contas não baterem certo: ${recebido.fora.join(", ")}.</p>` : ""}
          ${semHaver.length ? html`<p class="nota"><b>Não há no Continente:</b> ${semHaver.map((x) => nomeCompleto(produto(x.produto_id), x.variante)).join(", ")}.</p>` : ""}
          ${semResposta.length ? html`<p class="alerta"><b>O ChatGPT não respondeu a ${semResposta.length}</b>: ${semResposta.map((x) => nomeCompleto(produto(x.produto_id), x.variante)).join(", ")}. Guarda estes preços e pede outra vez: o pedido seguinte leva só os que faltam.</p>` : ""}
          ${ofertas.map((o, i) => {
            const p = produto(o.produto_id);
            const u = precoUnitario(o, p);
            const item = estado.lista.find((x) => x.produto_id === o.produto_id && (x.variante ?? null) === o.variante);
            const outroTamanho = item && !escolherVencedor(semPreferencia(item, p), p, [o]);
            const quem = [o.marca && !semAcentos(o.nome).includes(semAcentos(o.marca)) ? o.marca : "", tamanho(o.embalagem, o.a_peso)].filter(Boolean).join(", ");
            return html`<label class="visto"><input type="checkbox" name="o${i}" ${guardado(o) ? html`checked data-guardado` : duvidas.has(o) ? "" : html`checked`}>${minha(o, p, item)}<span>${o.nome}${quem ? ` (${quem})` : ""}<small>→ ${nomeCompleto(p, o.variante)}${guardado(o) ? " · ✓ já guardado" : duvidas.has(o) ? " (será este?)" : naLista(o) ? " · na lista" : ""}${aEspera(o) ? " · à espera de promoção" : ""} · ${euro(precoDe(o))}${o.a_peso ? "/kg" : ""}${u && !o.a_peso ? ` · ${euro(u.valor)}/${MEDIDA[u.medida]}` : ""}</small>${outroTamanho ? html`<small class="outro-tamanho">⚠ Não é o tamanho que tens na lista: fica guardado, mas não conta nesta compra.</small>` : ""}${promocaoDoSite(o, hoje()) ? html`<small class="porque">🏷️ Em promoção: ${euro(precoDe(o))}, antes ${euro(o.antes)}</small>` : ""}${guardado(o) ? html`<small class="outro-tamanho" data-retirar hidden>Sem visto: ao guardar, este preço sai da app.</small>` : ""}${recebido?.pedidos ? html`<small><a href="${noChrome(`https://www.continente.pt/pesquisa/?q=${encodeURIComponent(`${o.nome} ${o.marca ?? ""}`.trim())}`)}" target="_blank" rel="noopener noreferrer">Ver no Continente</a></small>` : ""}</span></label>`;
          })}
          ${porDizer.length && opcoes.length ? html`<details ${ofertas.length && !faltaAlvo ? "" : html`open`}><summary>${porDizer.length === 1 ? "Um que não reconheci" : `${porDizer.length} que não reconheci`}</summary>
            <div data-por-dizer></div><button type="button" class="btn" data-mais-por-dizer hidden></button></details>` : ""}`;
        // Podem ser centenas: aparecem 40 de cada vez, para o telemóvel não prender.
        const caixa = form.querySelector("[data-por-dizer]");
        const mais = form.querySelector("[data-mais-por-dizer]");
        const linhaPorDizer = (a, i) => html`<div class="foto">${mini(a)}<label class="campo"><span>${a.nome} · ${euro(a.preco)}${a.por_kg ? "/kg" : ""}</span><select name="m${i}"><option value="">Não guardar</option>${opcoes.map((x, k) => html`<option value="${k}">É ${x.nome}</option>`)}</select></label></div>`;
        const juntar = () => {
          const ja = caixa.children.length;
          caixa.insertAdjacentHTML("beforeend", String(html`${porDizer.slice(ja, ja + 40).map((a, i) => linhaPorDizer(a, ja + i))}`));
          const falta = porDizer.length - caixa.children.length;
          mais.hidden = !falta;
          mais.textContent = `Ver mais (faltam ${falta})`;
        };
        if (caixa) { juntar(); mais.addEventListener("click", juntar); }
      };
      const ler = (texto) => mostrar(lerTextoContinente(texto).map((a) => ({ ...a, imagem: a.imagem ?? imagens.get(a.nome) ?? null })));
      if (recebido) { if (recebido.artigos.length || recebido.pedidos) mostrar(recebido.artigos); else ler(recebido.texto); return; }
      form.querySelector("[data-copiar-atalho]").addEventListener("click", copiarAtalho);
      form.elements.texto.addEventListener("paste", (e) => { imagens = imagensDe(e.clipboardData?.getData("text/html")); });
      form.elements.texto.addEventListener("input", (e) => ler(e.target.value));
      form.querySelector("[data-colar]").addEventListener("click", async () => {
        try {
          let t;
          try {
            // Com o código da página vêm também as imagens; se o telemóvel não o der, fica só o texto.
            const [c] = await navigator.clipboard.read();
            const de = async (tipo) => (c.types.includes(tipo) ? (await c.getType(tipo)).text() : "");
            imagens = imagensDe(await de("text/html"));
            t = await de("text/plain");
          } catch { /* sem acesso ao código */ }
          t ||= await navigator.clipboard.readText();
          form.elements.texto.value = t;
          ler(t);
        } catch { erro("O telemóvel não deixou ler o que copiaste. Cola o texto na caixa."); form.elements.texto.focus(); }
      });
    },
    extra: seguinte && html`<button type="button" class="btn" data-seguinte>Passar ao seguinte</button>`,
    guardar: (f) => {
      const novas = ofertas.filter((_, i) => f.elements[`o${i}`]?.checked);
      const produtos = new Map(estado.db.produtos.map((p) => [p.id, p]));
      porDizer.forEach((a, i) => {
        const x = opcoes[f.elements[`m${i}`]?.value || -1];
        if (x) novas.push(...ofertasDe(a, [x], produtos, hoje()).map((o) => ({ ...o, id: mesmoId(o), url: a.endereco ?? null })));
      });
      const fora = new Set(ofertas.filter((o, i) => guardado(o) && f.elements[`o${i}`]?.checked === false && !novas.some((x) => x.id === o.id)).map((o) => o.id));
      if (!novas.length && !fora.size) return "Ainda não há preços para guardar. Usa o atalho numa página do Continente.";
      alterar((e) => {
        if (fora.size) e.db.ofertas = e.db.ofertas.filter((o) => !fora.has(o.id));
        novas.forEach((o) => gravarOferta(e, o, { soSeMudou: true }));
      });
      const promo = [...new Set(novas.filter((o) => aEspera(o) && promocaoDoSite(o, hoje())).map((o) => nomeCompleto(produto(o.produto_id), o.variante)))];
      toast([novas.length || !fora.size ? `${novas.length} ${novas.length === 1 ? "preço guardado" : "preços guardados"}` : "", fora.size ? `${fora.size} ${fora.size === 1 ? "retirado" : "retirados"}` : "", promo.length ? `🏷️ em promoção: ${promo.join(", ")}` : ""].filter(Boolean).join(", "));
      aoGuardar();
    },
  });
}
