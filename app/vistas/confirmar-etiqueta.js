// Catálogo: ensinar à app que artigo é o de uma etiqueta da balança. O número do artigo é sempre o mesmo naquela loja; só muda o peso.
import { html, dataPt, euro, hoje, numero, semAcentos } from "../util.js";
import { estado, alterar, loja, produto } from "../estado.js";
import { abrirDialogo, escolha, toast } from "../dialogos.js";
import { artigoDoCodigo, carregarArtigos, carregarNomes, todosArtigos } from "../precos.js";
import { vigiarImagens } from "../imagem.js";
import { nomeCurto } from "../leitura.js";
import { foto, ofertaDoArtigo } from "./compra.js";
import { novoProduto, numeroDe } from "./confirmar-codigo.js";
import { codigoSemPeso, equivalentes, lerCodigo, pesavel, precoPorKg, sugerir, tipoDaEtiqueta } from "../../motor/index.js";

/** O que já se sabe desta etiqueta, em cada loja. Em lojas diferentes, o mesmo número é outro artigo. */
export const etiquetasDe = (codigo) => estado.db.lojas.map((l) => estado.db.codigos.find((c) => c.id === lerCodigo(codigo, l.id).id)).filter(Boolean);
const lojaDaEtiqueta = (c) => c.id.slice(0, -8); // "pingo-doce-2855537"

export function confirmarEtiqueta(codigo, lerOutro) {
  const { etiqueta } = lerCodigo(codigo, "");
  const sabidas = etiquetasDe(codigo);
  const primeira = sabidas[0];
  let escolhido = null; // { a: artigo da loja } ou { p: produto da app }
  let mostrados = [];
  let outro = false;
  abrirDialogo({
    titulo: "Etiqueta da balança", botao: "Está certo",
    corpo: html`<p class="nota">O número do artigo é sempre o mesmo; só o peso muda. Diz uma vez o que é e a app passa a conhecer todas as etiquetas iguais.</p>
      ${escolha("De que supermercado é a etiqueta?", "loja", [["", "Escolher…"], ...estado.db.lojas.map((l) => [l.id, l.nome])], primeira ? lojaDaEtiqueta(primeira) : "")}
      ${etiqueta ? escolha("O que está certo na etiqueta?", "tipo", [["", "Escolher…"], ["kg", `Peso: ${etiqueta.kg.toFixed(3).replace(".", ",")} kg`], ["valor", `Total: ${euro(etiqueta.valor)}`]], "") : ""}
      <div data-escolhido role="status"></div>
      <label class="campo"><span>Que produto é?</span><span class="com-x"><input type="search" name="termo" autocomplete="off" placeholder="Ex.: cenoura"><button type="button" class="limpar" data-limpar aria-label="Apagar o que escrevi">✕</button></span></label>
      <div data-lista></div>`,
    extra: html`<button type="button" class="btn" data-outro>Certo e ler outro</button>`,
    aoAbrir: (form) => {
      vigiarImagens(form);
      const f = form.elements;
      const mostrarEscolhido = () => {
        const x = escolhido;
        const o = x?.a;
        const kg = f.tipo?.value === "kg" && o && pesavel(o) ? etiqueta.kg : null;
        form.querySelector("[data-escolhido]").innerHTML = x ? html`<div class="topo-espera">${foto(o)}<div><b>✓ ${o?.nome ?? x.p.nome}</b>
          <small>${o ? `${euro(o.preco_imediato ?? o.preco_normal)}${pesavel(o) ? "/kg" : ""} no ${loja(o.loja).nome}` : "Produto da app"}</small>
          ${kg ? html`<small>${numero(kg)} kg × ${euro(precoPorKg(o))} = ${euro(kg * precoPorKg(o))} ao preço de hoje</small>` : ""}</div></div>` : "";
      };
      const mostrar = () => {
        const t = f.termo.value.trim();
        const l = f.loja.value;
        const alvo = semAcentos(t).split(/\s+/);
        // Primeiro o que se vende ao peso nesta loja; depois os produtos da app, para quando a loja não o mostra no site.
        const daLoja = t.length < 2 || !l ? [] : sugerir(todosArtigos().filter((a) => a.loja === l && (a.a_peso || a.preco_kg)), t, 8).map((a) => ({ a }));
        const daApp = t.length < 2 ? [] : estado.db.produtos.filter((p) => alvo.every((w) => semAcentos(p.nome).includes(w))).slice(0, 4).map((p) => ({ p }));
        mostrados = [...daLoja, ...daApp];
        form.querySelector("[data-lista]").innerHTML = t.length < 2 ? "" : !l ? html`<p class="alerta">Escolhe primeiro o supermercado.</p>` : mostrados.length ? html`<ul class="ladrilhos">${mostrados.map(({ a, p }, i) => html`<li>
          <button type="button" class="ladrilho sugestao" data-i="${i}">${a ? foto(a) : ""}<span class="nome">${a?.nome ?? p.nome}</span><small>${a ? "Ao peso" : "Já está na app"}</small>
          ${a ? html`<b>${euro(a.preco_imediato ?? a.preco_normal)}${a.a_peso ? "/kg" : ""}</b>` : ""}</button></li>`)}</ul>` : html`<p class="nota">Não encontrei. Escreve só o nome simples (cenoura, frango, queijo).</p>`;
      };
      const mudarLoja = async () => {
        const l = f.loja.value;
        escolhido = null;
        const c = sabidas.find((x) => lojaDaEtiqueta(x) === l);
        if (f.tipo) f.tipo.value = c?.tipo ?? (l && tipoDaEtiqueta(codigo, l)) ?? "";
        const o = c?.em?.[l];
        if (c) escolhido = o ? { a: o } : produto(c.produto_id) ? { p: produto(c.produto_id) } : null;
        mostrarEscolhido();
        mostrar();
        // O Auchan publica os números da balança: aí já se sabe o que é.
        if (l === "auchan" && !escolhido) {
          const a = await artigoDoCodigo(codigoSemPeso(codigo)).catch(() => null);
          if (a && form.isConnected && f.loja.value === l && !escolhido) { escolhido = { a }; mostrarEscolhido(); }
        }
      };
      f.loja.addEventListener("change", mudarLoja);
      f.tipo?.addEventListener("change", mostrarEscolhido);
      f.termo.addEventListener("input", mostrar);
      form.querySelector("[data-outro]").addEventListener("click", () => { outro = true; form.querySelector("[type=submit]").click(); });
      form.addEventListener("click", (ev) => {
        const x = mostrados[ev.target.closest("[data-i]")?.dataset.i];
        if (!x) return;
        escolhido = x;
        f.termo.value = "";
        mostrar();
        mostrarEscolhido();
        form.querySelector("[data-escolhido]").scrollIntoView({ block: "nearest" });
      });
      mudarLoja();
      Promise.allSettled([carregarArtigos(), carregarNomes()]).then(() => { if (form.isConnected) mostrar(); });
    },
    guardar: (f) => {
      const seguir = outro;
      outro = false;
      const l = f.elements.loja.value;
      const tipo = f.elements.tipo?.value;
      if (!l) return "Escolhe o supermercado da etiqueta.";
      if (!escolhido) return "Escreve que produto é e toca nele.";
      if (etiqueta && !tipo) return "Diz se a etiqueta traz o peso ou o total.";
      const o = escolhido.a && ofertaDoArtigo(escolhido.a);
      const { id } = lerCodigo(codigo, l);
      alterar((e) => {
        const nome = nomeCurto(o?.nome ?? escolhido.p.nome);
        const alvo = produto(escolhido.p?.id ?? o?.produto_id, e) ?? e.db.produtos.find((x) => semAcentos(x.nome) === semAcentos(nome))
          ?? novoProduto(e, nome, { metrica: "kg", quantidade_padrao: 1, artigos_juntos: [o, ...equivalentes(o, todosArtigos()).map((x) => x.artigo)].map(numeroDe) });
        const variante = alvo.variantes.includes(o?.variante) ? o.variante : null;
        let c = e.db.codigos.find((x) => x.id === id);
        if (!c) e.db.codigos.push(c = { id });
        const { automatico, ...oferta } = structuredClone(o ?? {});
        Object.assign(c, { nome: o?.nome ?? alvo.nome, marca: "", propria: null, embalagem: { peso_kg: 1 }, a_peso: true, imagem: o?.imagem ?? null, produto_id: alvo.id, variante, confirmado: hoje(),
          em: o ? { [l]: { ...oferta, produto_id: alvo.id, variante } } : {} }, tipo && { tipo });
      });
      toast(`Confirmado: ${o?.nome ?? escolhido.p.nome}, etiqueta do ${loja(l).nome}`);
      if (seguir) setTimeout(lerOutro, 300);
    },
  });
  if (primeira?.confirmado) toast(`Já confirmada em ${dataPt(primeira.confirmado)}: ${primeira.nome}`);
}
