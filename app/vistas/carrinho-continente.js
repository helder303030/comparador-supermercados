// Carrinho do Continente: enchê-lo com a lista toda, ou só com os artigos que o Orçamento manda comprar lá. A app escreve o
// pedido; quem o envia ao ChatGPT, confirma o carrinho e paga é a pessoa. No fim lê-se o carrinho, para os preços ficarem certos.
import { html, hoje, nomeCompleto, nomeUnidade, numero, tamanho } from "../util.js";
import { estado, chaveItem, produto } from "../estado.js";
import { calculo } from "../calculo.js";
import { ofertaPorId } from "../precos.js";
import { abrirDialogo, toast } from "../dialogos.js";
import { colarContinente, noChrome } from "./continente.js";
import { afinidade } from "../leitura.js";
import { igualNoContinente } from "./atualizar-continente.js";
import { criarOfertas, ofertasDe } from "../../motor/ofertas-lidas.js";
import { conteudo } from "../../motor/ofertas.js";
import { marcaDoItem, tamanhoDoItem } from "../../motor/escolhas.js";
import { LER_CARRINHO, encherCarrinho, escreverCarrinho, lerCarrinho, porComprar } from "../../motor/index.js";

// O que se pediu, só neste telemóvel e só hoje: serve para comparar com a resposta.
const CHAVE = "continente-carrinho";
function pedido() {
  try { const x = JSON.parse(localStorage.getItem(CHAVE)); return x?.dia === hoje() && Array.isArray(x.itens) ? x : null; } catch { return null; }
}
/** Os artigos do plano recomendado que se compram no Continente e ainda não estão riscados. */
export function paraOCarrinho() {
  const r = calculo.resultado;
  if (!r) return [];
  const lojas = r.recomendacao.dividir || !r.melhor_loja_unica ? r.divisao.lojas : r.lojas.filter((l) => l.loja === r.melhor_loja_unica);
  const riscados = Object.keys(estado.riscados).filter((k) => k.startsWith("continente|"));
  return (lojas.find((l) => l.loja === "continente")?.linhas ?? []).flatMap((x) => {
    const o = ofertaPorId(x.oferta_id);
    const k = chaveItem(x);
    if (!o || !produto(x.produto_id) || riscados.some((y) => y.endsWith(`|${k}`)) || estado.lista.find((i) => chaveItem(i) === k)?.extra) return [];
    return [{ produto_id: x.produto_id, variante: x.variante ?? null, nome: o.nome || nomeCompleto(produto(x.produto_id), x.variante), marca: o.marca || "", tamanho: tamanho(o.embalagem, o.a_peso), embalagem: o.embalagem, quantos: x.embalagens, a_peso: !!o.a_peso }];
  });
}
const TIPO = { solo: "do solo", "ar-livre": "de ar livre", bio: "biológicos", pequena: "embalagens pequenas, até 33 cl", media: "de 50 cl", grande: "de 1 L ou mais" };
/** A lista toda, com o que se quer de cada um. */
export function listaParaOCarrinho() {
  return porComprar(estado, "continente").map(({ item, produto: p }) => {
    const igual = igualNoContinente(p, item);
    const marca = igual ? "propria" : marcaDoItem(item, p);
    return { produto_id: p.id, variante: item.variante ?? null, nome: [igual?.nome ?? p.nome, item.variante, TIPO[tamanhoDoItem(item, p)]].filter(Boolean).join(" "), quantidade: item.quantidade, unidade: item.unidade,
      quer: `${numero(item.quantidade)} ${nomeUnidade(item.unidade, item.quantidade)}`, marca: marca === "propria" ? "marca Continente" : marca ? `da marca ${marca}` : "", metrica: p.metrica };
  });
}
/** O carrinho lido, comparado com a lista: que artigo é de que produto, o que falta e o que está a mais ou a menos. */
function conferirLista(artigos, itens) {
  const produtos = new Map(estado.db.produtos.map((p) => [p.id, p]));
  const e = (x) => (o) => o.produto_id === x.produto_id && (o.variante ?? null) === x.variante;
  const doNome = new Map(artigos.map((a) => [a, criarOfertas(a, produtos, hoje())]));
  const livres = artigos.filter((a) => !itens.some((x) => doNome.get(a).some(e(x))));
  const conta = itens.map((x) => {
    let ofertas = artigos.flatMap((a) => doNome.get(a).filter(e(x)).slice(0, 1).map((o) => [a, o]));
    if (!ofertas.length) { // o nome diz outra coisa ("champô anticaspa"): propõe-se, sem visto
      const [a] = livres.filter((y) => !y.quem && afinidade(y.nome, x.nome, x.nome) >= 0.5).sort((y, z) => afinidade(z.nome, x.nome, x.nome) - afinidade(y.nome, x.nome, x.nome));
      if (a) { a.quem = { produto_id: x.produto_id, variante: x.variante }; a.duvida = true; ofertas = ofertasDe(a, [a.quem], produtos, hoje()).slice(0, 1).map((o) => [a, o]); }
    }
    const partes = ofertas.map(([a, o]) => ({ n: a.no_carrinho, cada: conteudo(o, x.unidade, produtos.get(x.produto_id)), a_peso: o.a_peso }));
    const certo = partes.length && partes.every((y) => y.n > 0 && y.cada > 0);
    const total = certo ? partes.reduce((s, y) => s + y.n * y.cada, 0) : null;
    // A mais: tirando uma embalagem ainda chegava.
    const mais = certo && partes.some((y) => (y.a_peso ? total > x.quantidade * 1.25 : total - y.cada >= x.quantidade * 0.999));
    return { x, falta: !ofertas.length, total, mal: certo && (mais || total < x.quantidade * 0.8) };
  });
  return { faltam: conta.filter((y) => y.falta).map((y) => y.x), diferentes: conta.filter((y) => y.mal) };
}
const levar = (x, n) => (x.a_peso ? `${numero(n)} kg` : `${numero(n)} ${n === 1 ? "embalagem" : "embalagens"}`);

export function carrinhoContinente() {
  abrirDialogo({
    titulo: "Carrinho do Continente",
    corpo: html`<div data-passos></div>`,
    aoAbrir: (form, d) => {
      const toda = listaParaOCarrinho();
      const plano = paraOCarrinho();
      let quais = toda.length ? "toda" : "plano";
      const copiar = (texto, m) => navigator.clipboard.writeText(texto).then(() => { d.erro(""); toast(m); return true; }, () => { d.erro("O telemóvel não deixou copiar o pedido."); return false; });
      const mostrar = () => {
        const ja = !!pedido();
        const itens = quais === "toda" ? toda : plano;
        form.querySelector("[data-passos]").innerHTML = html`${toda.length && plano.length ? html`<div class="chips" role="group" aria-label="O que pôr no carrinho">
            ${[["toda", `A lista toda (${toda.length})`], ["plano", `Só o que compensa (${plano.length})`]].map(([k, t]) => html`<button type="button" class="chip" data-quais="${k}" aria-pressed="${k === quais ? "true" : "false"}">${t}</button>`)}</div>` : ""}
          <p class="nota">${quais === "toda" ? "O ChatGPT escolhe os mais baratos que encontrar e tu ajustas no carrinho." : "São só os artigos que o Orçamento manda comprar no Continente."} No fim és tu que confirmas e pagas.</p>
          <details ${itens.length <= 6 ? html`open` : ""}><summary>${itens.length === 1 ? "1 artigo" : `${itens.length} artigos`}</summary><ul>${itens.map((x) => html`<li class="linha"><span>${x.nome}<small>${quais === "toda" ? x.marca && `só ${x.marca}` : x.a_peso ? "a peso" : x.tamanho}</small></span><b>${quais === "toda" ? x.quer : levar(x, x.quantos)}</b></li>`)}</ul></details>
          <button type="button" class="btn largo ${ja ? "" : "principal"}" data-copiar>1. Copiar pedido (${itens.length})</button>
          <a class="btn largo" href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">2. Abrir o ChatGPT</a>
          <p class="nota">Numa conversa nova, escreve <b>@</b>, escolhe <b>Continente</b>, cola e envia. Tens de ter lá a sessão do Continente iniciada.</p>
          <a class="btn largo" href="${noChrome("https://www.continente.pt/")}" target="_blank" rel="noopener noreferrer">3. Ver e ajustar o carrinho</a>
          <button type="button" class="btn largo" data-so-ler>4. Copiar pedido para ler o carrinho</button>
          <p class="nota">Envia-o na mesma conversa, quando o carrinho estiver como queres. Só lê, não junta nada.</p>
          <button type="button" class="btn largo ${ja ? "principal" : ""}" data-colar-carrinho>5. Colar resposta</button>
          <label class="campo" data-caixa hidden><span>Cola aqui o texto</span><textarea name="resposta" rows="4"></textarea></label>`;
      };
      const receber = (texto) => {
        const p = pedido();
        const lido = lerCarrinho(texto, p && p.quais !== "toda" ? p.itens : []);
        const { faltam, diferentes } = !p ? { faltam: [], diferentes: [] } : p.quais === "toda" ? conferirLista(lido.artigos, p.itens)
          : { faltam: lido.faltam, diferentes: lido.diferentes };
        const outra = (x) => (x.x ? `${x.x.nome} (tem ${numero(x.total)} ${nomeUnidade(x.x.unidade, x.total)}, pediste ${x.x.quer})` : `${x.item.nome} (tem ${levar(x.item, x.no_carrinho)}, pediste ${levar(x.item, x.item.quantos)})`);
        d.fechar();
        colarContinente([], () => {}, { artigos: lido.artigos, fora: lido.fora, texto: "", carrinho: true, notas: [
          p && !faltam.length && !diferentes.length && html`<p class="nota">✓ Está no carrinho tudo o que pediste, nas quantidades certas.</p>`,
          faltam.length && html`<p class="alerta">Não encontrei no carrinho: ${faltam.map((x) => x.nome).join(", ")}. Se trocaste por outro, está bem assim.</p>`,
          diferentes.length && html`<p class="alerta">Com outra quantidade: ${diferentes.map(outra).join("; ")}. Se não foi de propósito, acerta no carrinho do Continente.</p>`,
        ].filter(Boolean) });
      };
      form.addEventListener("click", async (ev) => {
        const q = ev.target.closest("[data-quais]");
        if (q) { quais = q.dataset.quais; mostrar(); }
        if (ev.target.closest("[data-copiar]")) {
          const itens = quais === "toda" ? toda : plano;
          if (!(await copiar((quais === "toda" ? encherCarrinho : escreverCarrinho)(itens), "Pedido copiado. Agora abre o ChatGPT"))) return;
          try { localStorage.setItem(CHAVE, JSON.stringify({ dia: hoje(), quais, itens })); } catch { /* sem espaço: só se perde a comparação */ }
          mostrar();
        }
        if (ev.target.closest("[data-so-ler]")) copiar(LER_CARRINHO, "Pedido copiado. Envia-o na mesma conversa");
        if (ev.target.closest("[data-colar-carrinho]")) {
          const caixa = form.elements.resposta;
          let t = caixa.value;
          if (!t.trim()) try { t = await navigator.clipboard.readText(); } catch { /* o telemóvel não deixa: cola-se à mão */ }
          if (lerCarrinho(t).artigos.length) return receber(t);
          form.querySelector("[data-caixa]").hidden = false;
          d.erro(t ? "O que está copiado não tem preços. Envia o pedido do passo 4 e copia essa resposta." : "Cola a resposta na caixa e toca outra vez em “Colar resposta”.");
          caixa.focus();
        }
      });
      mostrar();
    },
  });
}
