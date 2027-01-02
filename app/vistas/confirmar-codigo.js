// Catálogo: confirmar a que produto pertence um código de barras (nome, marca, tamanho, marca própria e de que loja).
// Só serve para a app ficar a conhecer o produto: não mexe na lista, nem em onde ou quanto se compra.
import { html, dataPt, hoje, novoId, nomeCompleto, semAcentos, tamanho } from "../util.js";
import { estado, alterar, categorias, loja, produto } from "../estado.js";
import { abrirDialogo, campo, escolha, valorNumero, toast } from "../dialogos.js";
import { todosArtigos } from "../precos.js";
import { vigiarImagens } from "../imagem.js";
import { adivinharProduto, embalagemDe, nomeCurto, partesDaEmbalagem } from "../leitura.js";
import { foto } from "./compra.js";
import { eMarcaPropria, equivalentes, reconhecerNome } from "../../motor/index.js";

/** "loja|número" do artigo. As ofertas trazem o número dentro do seu id ("art-auchan-123", "auto-auchan-123-leite"). */
export const numeroDe = (a) => `${a.loja}|${a.id.match(/^(?:art|auto)-(?:auchan|pingo-doce|continente)-([^-]+)/)?.[1] ?? a.id}`;
/** "Cereais Corn Flakes Pingo Doce": com a marca, só encontra os desta. */
export const nomeProprio = (a) => [nomeCurto(a.nome), semAcentos(a.nome).includes(semAcentos(a.marca ?? "")) ? "" : nomeCurto(a.marca)].filter(Boolean).join(" ");
const comNome = (nome) => estado.db.produtos.find((x) => semAcentos(x.nome) === semAcentos(nome));
export function novoProduto(e, nome, dados) {
  const { quantidade: _, ...palpite } = adivinharProduto(nome, categorias());
  const p = { ...palpite, id: novoId(nome, e.db.produtos.map((y) => y.id)), nome, ...dados, usa_peso_escorrido: dados.metrica === "kg" && palpite.usa_peso_escorrido,
    excluido_campanha: false, enchimento_patamar: false, permite_congelar: false, links: {}, foto: null, variantes: [], variante_padrao: null };
  e.db.produtos.push(p);
  return p;
}
const UNIDADES = [["g", "g"], ["kg", "kg"], ["ml", "ml"], ["cl", "cl"], ["L", "L"], ["un", "unidades"], ["dose", "doses"], ["rolo", "rolos"], ["peso", "vendido a peso"]];
export const resumoDoCodigo = (c) => [c.nome, c.marca, tamanho(c.embalagem, c.a_peso), c.propria && `marca própria do ${loja(c.propria).nome}`].filter(Boolean).join(" · ");

/** `artigo`: o que se sabe deste código; `daLoja`: de que loja é a marca própria. `procurar` e `lerOutro` voltam aos ecrãs anteriores.
 * `sugestoes(texto, loja)`: produtos da app e artigos das lojas com esse nome, enquanto se escreve. */
export function confirmarCodigo({ codigo, artigo = {}, p = null, variante = null, daLoja = null, nota = "", procurar, lerOutro, sugestoes = () => [], ladrilho, carregar = async () => {}, escolherArtigo }) {
  const guardado = estado.db.codigos.find((x) => x.id === codigo);
  const propria0 = daLoja ?? (artigo.loja && eMarcaPropria({ loja: artigo.loja, marca: artigo.marca }) ? artigo.loja : "");
  const partes = partesDaEmbalagem(artigo.embalagem, artigo.a_peso);
  // Como vem escrito na embalagem: "400 ml" e não "40 cl".
  if (partes.unidade === "cl" && (/\d\s*ml\b/i.test(artigo.nome ?? "") || !Number.isInteger(partes.valor))) Object.assign(partes, { valor: Math.round(partes.valor * 100) / 10, unidade: "ml" });
  if (partes.valor == null && !artigo.a_peso) partes.unidade = { kg: "g" }[adivinharProduto(artigo.nome ?? "", categorias()).metrica] ?? adivinharProduto(artigo.nome, categorias()).metrica;
  const palpites = reconhecerNome(artigo.nome ?? "").filter((x) => produto(x.produto_id));
  const p0 = p ?? (propria0 ? comNome(nomeProprio(artigo)) : palpites[0] && produto(palpites[0].produto_id)) ?? null;
  const primeiros = [...new Set([p0?.id, ...palpites.map((x) => x.produto_id)].filter(Boolean))];
  const resto = estado.db.produtos.filter((x) => !primeiros.includes(x.id)).sort((a, b) => a.nome.localeCompare(b.nome, "pt"));
  const tipoDe = (x) => [variante, ...palpites.filter((y) => y.produto_id === x.id).map((y) => y.variante)].find((v) => x.variantes.includes(v)) ?? "";
  const tipos = (id) => { const x = produto(id); return x?.variantes.length ? escolha("Tipo", "variante", [["", "Não sei"], ...x.variantes.map((v) => [v, v])], tipoDe(x)) : ""; };
  let outro = false;
  abrirDialogo({
    titulo: "Confirmar produto", botao: "Está certo",
    corpo: html`<div class="topo-espera">${foto(artigo)}<div><b>${artigo.nome || "Produto por identificar"}</b><small>Código ${codigo}</small></div></div>
      ${guardado?.confirmado ? html`<p class="nota">✓ Já confirmado em ${dataPt(guardado.confirmado)}.</p>` : nota ? html`<p class="nota">${nota}</p>` : ""}
      <p class="nota">Compara com a embalagem que tens na mão e corrige o que não bater certo.</p>
      ${campo("Produto", "nome", artigo.nome ?? "")}
      <div data-sugestoes></div>
      ${campo("Marca", "marca", artigo.marca ?? "")}
      ${escolha("É marca própria?", "propria", [["", "Não, vende-se em vários supermercados"], ...estado.db.lojas.map((l) => [l.id, `Sim, do ${l.nome}`])], propria0)}
      <div class="lado">${campo("Tamanho", "valor", partes.valor ?? "", { tipo: "numero" })}${escolha("Em", "unidade", UNIDADES, partes.unidade)}</div>
      ${campo("Quantas vêm juntas", "n", partes.n, { tipo: "numero", ajuda: "1 se for uma só. Num pack de 6 garrafas, 6" })}
      ${escolha("Na app, este produto é", "existente", [...primeiros.map((id) => [id, produto(id).nome]), ["", "Um produto novo, com este nome"], ...resto.map((x) => [x.id, x.nome])], p0?.id ?? "")}
      <div data-tipo>${tipos(p0?.id)}</div>
      <button type="button" class="btn largo" data-procurar>${artigo.loja ? "Não é este produto" : "Procurar nas lojas"}</button>`,
    extra: html`<button type="button" class="btn" data-outro>Certo e ler outro</button>`,
    aoAbrir: (form, j) => {
      vigiarImagens(form);
      form.querySelector("[data-outro]").addEventListener("click", () => { outro = true; form.querySelector("[type=submit]").click(); });
      form.querySelector("[data-procurar]").addEventListener("click", () => { j.fechar(); procurar(form.elements.nome.value.trim(), form.elements.marca.value.trim(), artigo.loja ? null : p); });
      // Enquanto se escreve o nome, sugere o que já existe na app e nas lojas.
      const caixa = form.querySelector("[data-sugestoes]");
      let vistos = [];
      let escrito = false;
      const sugerirNome = () => {
        const t = form.elements.nome.value.trim();
        vistos = escrito && t.length > 1 ? sugestoes(t, form.elements.propria.value) : [];
        caixa.innerHTML = vistos.length ? html`<h3>É algum destes?</h3><ul class="ladrilhos">${vistos.map(ladrilho)}</ul><button type="button" class="btn largo" data-nenhum>Nenhum destes</button>` : "";
      };
      form.elements.nome.addEventListener("input", () => { escrito = true; sugerirNome(); });
      form.elements.propria.addEventListener("change", sugerirNome);
      caixa.addEventListener("click", (ev) => {
        const x = vistos[ev.target.closest("[data-i]")?.dataset.i];
        if (!x && !ev.target.closest("[data-nenhum]")) return;
        escrito = false;
        if (x?.a) { j.fechar(); return escolherArtigo(x.a); }
        if (x) {
          form.elements.nome.value = x.p.nome;
          form.elements.existente.value = x.p.id;
          form.querySelector("[data-tipo]").innerHTML = String(tipos(x.p.id));
        }
        sugerirNome();
      });
      carregar().then(() => { if (form.isConnected) sugerirNome(); });
      form.elements.existente.addEventListener("change", (ev) => { form.querySelector("[data-tipo]").innerHTML = String(tipos(ev.target.value)); });
    },
    guardar: (f) => {
      const seguir = outro;
      outro = false;
      const g = (n) => f.elements[n]?.value.trim() ?? "";
      if (!g("nome")) return "Escreve o nome do produto.";
      const a_peso = g("unidade") === "peso";
      const valor = a_peso ? null : valorNumero(f, "valor", "Tamanho", { obrigatorio: true, min: 0.001 });
      const n = valorNumero(f, "n", "Quantas vêm juntas", { obrigatorio: true, min: 1 });
      const nome = n > 1 ? g("nome") : g("nome").replace(/\s+pack\s*\d+\b/i, ""); // uma garrafa sozinha não é o pack
      const igual = valor === partes.valor && n === partes.n && g("unidade") === partes.unidade;
      const embalagem = igual && artigo.embalagem ? artigo.embalagem : embalagemDe({ n, valor, unidade: g("unidade") });
      const propria = g("propria") || null;
      const completo = propria ? nomeProprio({ nome, marca: g("marca") }) : nomeCurto(nome);
      const jaHa = !g("existente") && comNome(completo);
      alterar((e) => {
        let alvo = produto(g("existente") || jaHa?.id, e);
        if (!alvo) {
          const [chave, metrica] = [["doses", "dose"], ["rolos", "rolo"], ["volume_l", "L"], ["peso_escorrido_kg", "kg"], ["peso_kg", "kg"], ["unidades", "un"]].find(([k]) => embalagem[k] > 0) ?? ["", "kg"];
          // O artigo da loja e os iguais das outras contam para os preços, mesmo com outro nome.
          const juntos = artigo.loja && artigo.embalagem ? [artigo, ...equivalentes(artigo, todosArtigos()).map((x) => x.artigo)].map(numeroDe) : [];
          alvo = novoProduto(e, completo, { metrica, quantidade_padrao: embalagem[chave] ?? 1, ...(juntos.length && { artigos_juntos: juntos }) });
        }
        let c = e.db.codigos.find((x) => x.id === codigo);
        if (!c) e.db.codigos.push(c = { id: codigo, em: {} });
        if (c.produto_id && c.produto_id !== alvo.id) c.em = {}; // o código era de outro produto
        const v = alvo.variantes.includes(g("variante")) ? g("variante") : null;
        Object.assign(c, { nome, marca: g("marca"), propria, embalagem, a_peso, imagem: artigo.imagem ?? null, produto_id: alvo.id, variante: v, confirmado: hoje() });
        if (artigo.loja && artigo.preco_normal) {
          const { [artigo.loja]: antigo, ...em } = c.em ?? {};
          const { automatico, ...o } = structuredClone(artigo);
          // Com outro tamanho, o preço do site não é o desta embalagem.
          c.em = igual ? { ...em, [artigo.loja]: { ...o, produto_id: alvo.id, variante: v } } : em;
        }
      });
      toast(`Confirmado: ${resumoDoCodigo(estado.db.codigos.find((x) => x.id === codigo))}`);
      if (seguir) setTimeout(lerOutro, 300);
    },
  });
}

/** Na página do produto: os códigos já confirmados. */
export function codigosDoProduto(p) {
  const cs = estado.db.codigos.filter((c) => c.produto_id === p.id && c.confirmado);
  return cs.length ? html`<section class="cartao"><h3>Códigos confirmados</h3><ul>${cs.map((c) => html`<li class="linha"><span>✓ ${resumoDoCodigo(c)}<small>${[c.variante && nomeCompleto(p, c.variante), /^\d+$/.test(c.id) ? c.id : `Etiqueta da balança do ${loja(c.id.slice(0, -8))?.nome}`].filter(Boolean).join(" · ")}</small></span></li>`)}</ul></section>` : "";
}
