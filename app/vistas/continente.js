// Preços do Continente: a loja não deixa programas lerem o site, por isso é a pessoa que abre a página
// e copia o texto; a app só interpreta o que foi colado e pede confirmação.
import { html, euro, hoje, nomeCompleto } from "../util.js";
import { estado, alterar, gravarOferta, produto } from "../estado.js";
import { abrirDialogo, toast } from "../dialogos.js";
import { criarOfertas, lerTextoContinente, precoUnitario } from "../../motor/ofertas-lidas.js";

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

/** `aoGuardar`: chamado depois de guardar, para quem abriu a janela se atualizar. */
export function colarContinente(faltam = [], aoGuardar = () => {}) {
  let ofertas = [];
  let imagens = new Map();
  abrirDialogo({
    titulo: "Trazer preços do Continente", botao: "Guardar preços",
    corpo: html`<ol class="passos"><li>Abre uma página do Continente com produtos: uma pesquisa, um corredor ou os teus favoritos.</li>
        <li>Seleciona tudo e copia (carrega no texto, “Selecionar tudo”, “Copiar”).</li><li>Volta aqui e toca em Colar.</li></ol>
      <div class="acoes"><a class="btn" href="https://www.continente.pt/" target="_blank" rel="noopener noreferrer">Abrir o Continente</a>
        <button type="button" class="btn principal" data-colar>Colar</button></div>
      ${faltam.length ? html`<details><summary>Procurar ${faltam.length === 1 ? "o artigo" : `os ${faltam.length} artigos`} sem preço</summary><div class="chips">${faltam.map((i) => html`<a class="chip" href="${endereco(produto(i.produto_id), i.variante)}" target="_blank" rel="noopener noreferrer">${nomeCompleto(produto(i.produto_id), i.variante)}</a>`)}</div></details>` : ""}
      <label class="campo"><span>Ou cola aqui o texto</span><textarea name="texto" rows="3"></textarea></label>
      <div data-lidos aria-live="polite"></div>`,
    aoAbrir: (form, { erro }) => {
      const ler = (texto) => {
        erro("");
        const produtos = new Map(estado.db.produtos.map((p) => [p.id, p]));
        const artigos = lerTextoContinente(texto).map((a) => ({ ...a, imagem: imagens.get(a.nome) ?? null }));
        ofertas = artigos.flatMap((a) => criarOfertas(a, produtos, hoje()));
        const naLista = (o) => estado.lista.some((i) => i.produto_id === o.produto_id && (i.variante ?? null) === o.variante);
        ofertas.sort((a, b) => naLista(b) - naLista(a));
        form.querySelector("[data-lidos]").innerHTML = html`${artigos.length ? html`<p class="nota">Li ${artigos.length} produtos (${artigos.filter((a) => a.imagem).length} com imagem) e ${ofertas.length} são do teu catálogo. Tira o visto aos que não estiverem certos.</p>` : html`<p class="alerta">Não encontrei produtos com preço neste texto. Copia a página toda.</p>`}
          ${ofertas.map((o, i) => {
            const p = produto(o.produto_id);
            const u = precoUnitario(o, p);
            return html`<label class="visto"><input type="checkbox" name="o${i}" checked>${o.imagem ? html`<img class="mini" src="${o.imagem}" alt="" referrerpolicy="no-referrer">` : ""}<span>${o.nome}<small>→ ${nomeCompleto(p, o.variante)}${naLista(o) ? " · na lista" : ""} · ${euro(o.preco_normal)}${u ? ` · ${euro(u.valor)}/${MEDIDA[u.medida]}` : ""}</small></span></label>`;
          })}`;
      };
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
    guardar: (f) => {
      const novas = ofertas.filter((_, i) => f.elements[`o${i}`]?.checked);
      if (!novas.length) return "Ainda não há preços para guardar. Cola primeiro o texto de uma página do Continente.";
      alterar((e) => novas.forEach((o) => gravarOferta(e, o)));
      toast(`${novas.length} ${novas.length === 1 ? "preço guardado" : "preços guardados"}`);
      aoGuardar();
    },
  });
}
