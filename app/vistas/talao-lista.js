// "Fazer lista com este talão": a pessoa confirma que produto é cada linha e a lista nova compara-se em todas as lojas.
import { html, dataPt, euro, lerNumero, nomeCompleto, nomeUnidade, numero } from "../util.js";
import { estado, alterar, chaveItem, loja, produto } from "../estado.js";
import { abrirDialogo, escolha, toast } from "../dialogos.js";
import { ofertas } from "../precos.js";
import { listaDoTalao } from "../listas.js";
import { nomePorExtenso } from "../leitura.js";
import { propostas, quantidadeDoTalao, somarIguais } from "../talao-lista.js";
import { novoProduto } from "./confirmar-codigo.js";
import { chaveProduto } from "../../motor/index.js";

const NOVO = "novo";
export function fazerLista(f, sabidos, ui) {
  const linhas = propostas(f.artigos, { produtos: estado.db.produtos, ofertas: ofertas(), sabidos, loja: f.loja });
  const valor = (id, v) => JSON.stringify([id, v ?? null]);
  const opcoes = html`<option value="">Não pôr na lista</option><option value="${NOVO}">+ Criar produto novo</option>${estado.db.produtos.flatMap((p) => (p.variantes.length ? p.variantes : [null]).map((v) => [valor(p.id, v), nomeCompleto(p, v)]))
    .sort((a, b) => a[1].localeCompare(b[1], "pt")).map(([v, t]) => html`<option value="${v}">${t}</option>`)}`;
  const linha = (x) => html`<div class="divergencia do-talao" data-l="${x.i}"><b>${nomePorExtenso(x.a.nome)}</b><small>No talão: ${x.a.nome} · ${x.a.a_peso ? `${numero(x.a.quantidade)} kg` : `${numero(x.a.quantidade)}×`} · ${euro(x.a.valor)}</small>
    ${x.produto_id && !x.certo ? html`<button type="button" class="btn" data-sim="${x.i}">Sim, é ${nomeCompleto(produto(x.produto_id), x.variante)}</button>` : ""}
    <label class="campo"><span>${x.produto_id && !x.certo ? "Ou escolhe" : "É"}</span><select name="p${x.i}">${opcoes}</select></label>
    <label class="campo" data-nome hidden><span>Nome do produto novo</span><input name="n${x.i}" autocomplete="off" value="${nomePorExtenso(x.a.nome)}"></label>
    <label class="campo" data-quanto><span>Quanto queres <small data-u></small></span><input name="q${x.i}" inputmode="decimal" autocomplete="off"></label></div>`;
  const certos = linhas.filter((x) => x.certo);
  const duvida = linhas.filter((x) => x.produto_id && !x.certo);
  const resto = linhas.filter((x) => !x.produto_id);
  const grupo = (titulo, nota, ls, aberto) => (ls.length ? html`<details ${aberto ? html`open` : ""}><summary>${titulo} (${ls.length})</summary><p class="nota">${nota}</p>${ls.map(linha)}</details>` : "");
  abrirDialogo({
    titulo: "Lista com este talão", botao: "Fazer lista",
    corpo: html`<p class="nota">${loja(f.loja).nome}, ${dataPt(f.data)}. Os preços do talão não contam: a lista compara-se com os preços de hoje, em todas as lojas.</p>
      ${estado.lista.length ? escolha("Onde pôr", "onde", [["nova", "Numa lista nova"], ["aberta", "Juntar à lista aberta"]], "nova", { ajuda: "Na lista nova, a que tens aberta fica guardada." }) : ""}
      ${grupo("Confirma estes", "A app não tem a certeza. Só entram se disseres que sim ou escolheres o produto.", duvida, true)}
      ${grupo("Não reconheci", "Escolhe o produto ou cria um novo. Se não escolheres, ficam de fora.", resto, !certos.length)}
      ${grupo("✓ Vão para a lista", "Vê se o produto e a quantidade estão certos.", certos, !duvida.length)}
      <p class="nota" data-total role="status"></p>`,
    aoAbrir: (form) => {
      const el = form.elements;
      const contar = () => { const n = linhas.filter((x) => el[`p${x.i}`].value).length; form.querySelector("[data-total]").textContent = `${n} de ${linhas.length} artigos vão para a lista.`; };
      const mostrar = (x, mudou) => {
        const v = el[`p${x.i}`].value;
        const c = form.querySelector(`[data-l="${x.i}"]`);
        c.querySelector("[data-nome]").hidden = v !== NOVO;
        c.querySelector("[data-quanto]").hidden = !v;
        if (!v) return;
        const [id, variante] = v === NOVO ? [null, null] : JSON.parse(v);
        const p = produto(id);
        const un = p ? p.metrica : x.a.a_peso ? "kg" : medidaNova(x.a);
        const q = p ? (mudou ? quantidadeDoTalao(x.a, p, variante, ofertas(), f.loja) : x) : { quantidade: x.a.quantidade * (x.a.a_peso ? 1 : x.a.embalagem[CAMPO[un]] ?? 1), certa: true };
        c.querySelector("[data-u]").textContent = `(${nomeUnidade(un)})${q.certa ? "" : " · confirma"}`;
        el[`q${x.i}`].value = numero(q.quantidade);
      };
      for (const x of linhas) {
        el[`p${x.i}`].value = x.certo ? valor(x.produto_id, x.variante) : "";
        mostrar(x);
        const mudar = () => { mostrar(x, true); contar(); const b = form.querySelector(`[data-sim="${x.i}"]`); if (b) b.hidden = !!el[`p${x.i}`].value; };
        el[`p${x.i}`].addEventListener("change", mudar);
        form.querySelector(`[data-sim="${x.i}"]`)?.addEventListener("click", () => { el[`p${x.i}`].value = valor(x.produto_id, x.variante); mudar(); });
      }
      contar();
    },
    guardar: (form) => {
      const el = form.elements;
      const escolhidos = [];
      for (const x of linhas) {
        const v = el[`p${x.i}`].value;
        if (!v) continue;
        const quantidade = lerNumero(el[`q${x.i}`].value);
        if (!(quantidade > 0)) return `Escreve a quantidade de ${nomePorExtenso(x.a.nome)}.`;
        const nome = el[`n${x.i}`].value.trim();
        if (v === NOVO && !nome) return `Escreve o nome do produto novo (${x.a.nome}).`;
        const [produto_id, variante] = v === NOVO ? [null, null] : JSON.parse(v);
        escolhidos.push({ x, nome, produto_id, variante, quantidade });
      }
      if (!escolhidos.length) return "Escolhe pelo menos um produto.";
      const juntar = el.onde?.value === "aberta";
      let n = 0;
      alterar((e) => {
        const itens = escolhidos.map(({ x, nome, produto_id, variante, quantidade }) => {
          let p = e.db.produtos.find((y) => y.id === produto_id) ?? e.db.produtos.find((y) => !y.variantes.length && y.nome.toLowerCase() === nome.toLowerCase());
          p ??= novoProduto(e, nome, { metrica: x.a.a_peso ? "kg" : medidaNova(x.a), quantidade_padrao: quantidade });
          // Fica guardado que linha é que produto, para o próximo talão desta loja.
          const linhaDaFatura = e.db.faturas.find((y) => y.id === f.id)?.artigos[x.i];
          if (linhaDaFatura) linhaDaFatura.ligacao = chaveProduto(p.id, variante);
          return { produto_id: p.id, variante, quantidade, unidade: p.metrica };
        });
        const lista = somarIguais(itens);
        const novos = juntar ? lista.filter((i) => !e.lista.some((y) => chaveItem(y) === chaveItem(i))) : lista;
        n = novos.length;
        if (juntar) e.lista.push(...novos);
        else listaDoTalao(e, novos, `Como em ${dataPt(f.data)}, ${loja(f.loja).nome}`);
      });
      ui.ir("lista");
      ui.corredor = "lista";
      ui.redesenhar();
      toast(n ? `${n} ${n === 1 ? "artigo" : "artigos"} na lista` : "Já estava tudo na lista");
    },
  });
}
const CAMPO = { kg: "peso_kg", L: "volume_l", dose: "doses", rolo: "rolos", m: "metros", un: "unidades" };
const medidaNova = (a) => ["dose", "rolo", "L", "kg", "un"].find((m) => a.embalagem?.[CAMPO[m]]) ?? "un";
