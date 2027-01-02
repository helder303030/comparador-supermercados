// Um artigo "sem preço" numa loja: mostra os que lá podem ser o mesmo, para a pessoa dizer qual é. Fica guardado para sempre.
import { html, euro, tamanho } from "../util.js";
import { alterar, loja, produto } from "../estado.js";
import { abrirDialogo, toast } from "../dialogos.js";
import { carregarArtigos, carregarNomes, ofertas, todosArtigos } from "../precos.js";
import { eProprio, marcaIgual, talvezEste } from "../../motor/index.js";
import { formPreco } from "./catalogo.js";
import { numeroDe } from "./confirmar-codigo.js";
import { foto } from "./compra.js";
import { vigiarImagens } from "../imagem.js";

export async function formEsteArtigo(p, variante, l) {
  const aMao = () => formPreco({ ...p, variante_padrao: variante }, l);
  // Os produtos do catálogo têm regras próprias, e o Continente atualiza-se com o botão dele.
  if (!eProprio(p) || l === "continente") return aMao();
  await Promise.allSettled([carregarArtigos(), carregarNomes()]);
  const conhecido = ofertas().find((o) => o.produto_id === p.id && o.loja !== l && o.nome);
  const base = conhecido ?? { loja: "", id: "", nome: p.nome, marca: "", embalagem: {} };
  // Aqui é a pessoa que procura: mostra-se também o que já tirou, para se poder voltar atrás.
  const tirado = (a) => p.artigos_fora?.includes(numeroDe(a));
  const certo = marcaIgual(base, todosArtigos(), { lojas: (x) => x === l })[l];
  const lista = [...new Set([...(certo && !certo.esgotado ? [certo] : []), ...talvezEste(base, todosArtigos(), l)])].slice(0, 4);
  if (!lista.length) { toast(`Não encontrei nada parecido no ${loja(l).nome}`); return aMao(); }
  abrirDialogo({
    titulo: `É algum destes, no ${loja(l).nome}?`, botao: "Nenhum: escrever o preço",
    corpo: html`<p class="nota">Procuras: <b>${conhecido?.nome ?? p.nome}</b>${conhecido ? ` (${[tamanho(conhecido.embalagem ?? {}, conhecido.a_peso), `${euro(conhecido.preco_imediato ?? conhecido.preco_normal)} no ${loja(conhecido.loja).nome}`].filter(Boolean).join(", ")})` : ""}. Toca no que for o mesmo: fica guardado e o preço atualiza-se sozinho.</p>
      <ul class="ladrilhos">${lista.map((a, i) => html`<li><button type="button" class="ladrilho sugestao" data-este="${i}">${foto(a)}<span class="nome">${a.nome}</span><small>${[a.marca, tamanho(a.embalagem ?? {}, a.a_peso)].filter(Boolean).join(" · ")}</small><b>${euro(a.preco_imediato ?? a.preco_normal)}</b>${tirado(a) ? html`<small>Disseste que não era este</small>` : ""}</button></li>`)}</ul>`,
    aoAbrir: (form, j) => {
      vigiarImagens(form);
      for (const b of form.querySelectorAll("[data-este]")) b.addEventListener("click", () => {
        const a = lista[Number(b.dataset.este)];
        j.fechar();
        alterar((e) => {
          const alvo = produto(p.id, e);
          const juntos = alvo.artigos_juntos?.length ? alvo.artigos_juntos : conhecido?.automatico ? [numeroDe(conhecido)] : [];
          alvo.artigos_juntos = [...juntos.filter((n) => !n.startsWith(`${l}|`)), numeroDe(a)];
          if (alvo.artigos_fora) alvo.artigos_fora = alvo.artigos_fora.filter((n) => n !== numeroDe(a));
        });
        toast(`${p.nome}: fica ligado a “${a.nome}” no ${loja(l).nome}`);
      });
    },
    guardar: () => { setTimeout(aMao, 250); },
  });
}
