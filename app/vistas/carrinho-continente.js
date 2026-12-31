// "Pôr no carrinho do Continente": só os artigos que o Orçamento manda comprar lá. A app escreve o pedido; quem o envia
// ao ChatGPT, confirma o carrinho e paga é a pessoa. No fim lê-se o carrinho, para os preços ficarem certos.
import { html, hoje, nomeCompleto, numero, tamanho } from "../util.js";
import { estado, chaveItem, produto } from "../estado.js";
import { calculo } from "../calculo.js";
import { ofertaPorId } from "../precos.js";
import { abrirDialogo, toast } from "../dialogos.js";
import { colarContinente, noChrome } from "./continente.js";
import { LER_CARRINHO, escreverCarrinho, lerCarrinho } from "../../motor/index.js";

// O que se pediu, só neste telemóvel e só hoje: serve para comparar com a resposta.
const CHAVE = "continente-carrinho";
function pedido() {
  try { const x = JSON.parse(localStorage.getItem(CHAVE)); return x?.dia === hoje() && Array.isArray(x.itens) ? x.itens : []; } catch { return []; }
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
const levar = (x, n) => (x.a_peso ? `${numero(n)} kg` : `${numero(n)} ${n === 1 ? "embalagem" : "embalagens"}`);

export function carrinhoContinente() {
  abrirDialogo({
    titulo: "Carrinho do Continente",
    corpo: html`<div data-passos></div>`,
    aoAbrir: (form, d) => {
      const itens = paraOCarrinho();
      const copiar = (texto, m) => navigator.clipboard.writeText(texto).then(() => { d.erro(""); toast(m); return true; }, () => { d.erro("O telemóvel não deixou copiar o pedido."); return false; });
      const mostrar = () => {
        const ja = pedido().length > 0;
        form.querySelector("[data-passos]").innerHTML = html`<p class="nota">São só os artigos que compensa comprar no Continente. No fim és tu que confirmas e pagas.</p>
          <details ${itens.length <= 6 ? html`open` : ""}><summary>${itens.length === 1 ? "1 artigo" : `${itens.length} artigos`}</summary><ul>${itens.map((x) => html`<li class="linha"><span>${x.nome}<small>${x.a_peso ? "a peso" : x.tamanho}</small></span><b>${levar(x, x.quantos)}</b></li>`)}</ul></details>
          <button type="button" class="btn largo ${ja ? "" : "principal"}" data-copiar>1. Copiar pedido (${itens.length})</button>
          <a class="btn largo" href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">2. Abrir o ChatGPT</a>
          <p class="nota">Escreve <b>@</b>, escolhe <b>Continente</b>, cola e envia. Tens de ter lá a sessão do Continente iniciada: se ele disser que o carrinho está vazio, é isso que falta.</p>
          <a class="btn largo" href="${noChrome("https://www.continente.pt/")}" target="_blank" rel="noopener noreferrer">3. Ver o carrinho no Continente</a>
          <p class="nota">Vê se está tudo certo e troca o que quiseres.</p>
          ${ja ? html`<details><summary>Mudaste alguma coisa no carrinho?</summary><p class="nota">Copia este pedido e envia-o na mesma conversa. Só lê o carrinho, não junta nada.</p><button type="button" class="btn largo" data-so-ler>Copiar pedido para ler o carrinho</button></details>` : ""}
          <button type="button" class="btn largo ${ja ? "principal" : ""}" data-colar-carrinho>4. Colar resposta</button>
          <label class="campo" data-caixa hidden><span>Cola aqui o texto</span><textarea name="resposta" rows="4"></textarea></label>`;
      };
      const receber = (texto) => {
        const pedidos = pedido();
        const { faltam, diferentes, ...lido } = lerCarrinho(texto, pedidos);
        d.fechar();
        colarContinente([], () => {}, { ...lido, texto: "", carrinho: true, notas: [
          pedidos.length && !faltam.length && !diferentes.length && html`<p class="nota">✓ Está no carrinho tudo o que pediste, nas quantidades certas.</p>`,
          faltam.length && html`<p class="alerta">Não encontrei no carrinho: ${faltam.map((x) => x.nome).join(", ")}. Se trocaste por outro, está bem assim.</p>`,
          diferentes.length && html`<p class="alerta">Com outra quantidade: ${diferentes.map((x) => `${x.item.nome} (tem ${levar(x.item, x.no_carrinho)}, pediste ${levar(x.item, x.item.quantos)})`).join("; ")}. Acerta no carrinho do Continente.</p>`,
        ].filter(Boolean) });
      };
      form.addEventListener("click", async (ev) => {
        if (ev.target.closest("[data-copiar]")) {
          if (pedido().length && !confirm("Já copiaste este pedido hoje. Se o enviares outra vez, os artigos podem ficar a dobrar no carrinho. Copiar na mesma?")) return;
          if (!(await copiar(escreverCarrinho(itens), "Pedido copiado. Agora abre o ChatGPT"))) return;
          try { localStorage.setItem(CHAVE, JSON.stringify({ dia: hoje(), itens })); } catch { /* sem espaço: só se perde a comparação */ }
          mostrar();
        }
        if (ev.target.closest("[data-so-ler]")) copiar(LER_CARRINHO, "Pedido copiado. Envia-o na mesma conversa");
        if (ev.target.closest("[data-colar-carrinho]")) {
          const caixa = form.elements.resposta;
          let t = caixa.value;
          if (!t.trim()) try { t = await navigator.clipboard.readText(); } catch { /* o telemóvel não deixa: cola-se à mão */ }
          if (lerCarrinho(t).artigos.length) return receber(t);
          form.querySelector("[data-caixa]").hidden = false;
          d.erro(t ? "O que está copiado não tem preços. Copia a resposta do ChatGPT." : "Cola a resposta na caixa e toca outra vez em “Colar resposta”.");
          caixa.focus();
        }
      });
      mostrar();
    },
  });
}
