import { html, hoje, numero, uid, nomeCompleto } from "../util.js";
import { estado, alterar, substituir, normalizar, produto, gravarOferta } from "../estado.js";
import { abrirDialogo, campo, escolha, valorNumero, toast } from "../dialogos.js";
import { lerTalao, sugerirProduto } from "../leitura.js";
import { nuvem, aoMudarNuvem, entrar, sair, tentarDeNovo } from "../nuvem.js";

const CAMPO = { kg: "peso_kg", L: "volume_l", dose: "doses", rolo: "rolos", un: "unidades" };

function exportar() {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(estado, null, 2)], { type: "application/json" }));
  a.download = `comparador-backup-${hoje()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
async function importar(ficheiro) {
  let dados;
  try { dados = JSON.parse(await ficheiro.text()); } catch { throw new Error("O ficheiro não é um JSON válido."); }
  const n = normalizar(dados);
  if (!confirm(`Substituir tudo o que está neste aparelho por ${n.db.produtos.length} produtos e ${n.db.ofertas.length} preços do backup?${nuvem.email ? " Muda também nos outros aparelhos ligados." : ""}`)) return false;
  substituir(n);
  return true;
}

async function textoPdf(ficheiro) {
  const pdfjs = await import("../vendor/pdf.min.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("../vendor/pdf.worker.min.mjs", import.meta.url).href;
  const doc = await pdfjs.getDocument({ data: await ficheiro.arrayBuffer(), isEvalSupported: false }).promise;
  const linhas = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const { items } = await (await doc.getPage(n)).getTextContent();
    const porY = new Map(); // junta os pedaços da mesma linha
    for (const i of items) {
      if (!i.str.trim()) continue;
      const y = [...porY.keys()].find((k) => Math.abs(k - i.transform[5]) < 3) ?? i.transform[5];
      porY.set(y, [...(porY.get(y) ?? []), i]);
    }
    for (const [, l] of [...porY].sort((a, b) => b[0] - a[0])) {
      linhas.push(l.sort((a, b) => a.transform[4] - b.transform[4]).map((i) => i.str).join(" "));
    }
  }
  if (!linhas.length) throw new Error("Este PDF é uma imagem e não tem texto para ler.");
  return linhas.join("\n");
}

function lerTalaoForm() {
  abrirDialogo({
    titulo: "Ler talão", botao: "Continuar",
    corpo: html`${escolha("Loja", "loja", estado.db.lojas.map((l) => [l.id, l.nome]))}
      ${campo("Data da compra", "data", hoje(), { tipo: "date" })}
      <label class="campo"><span>PDF do talão</span><input type="file" name="pdf" accept="application/pdf"></label>
      <label class="campo"><span>Ou cola o texto</span><textarea name="texto" rows="6"></textarea></label>
      <p class="nota">O talão é lido neste aparelho e não é guardado. Só ficam os preços que confirmares.</p>`,
    guardar: async (f) => {
      const pdf = f.elements.pdf.files[0];
      const artigos = lerTalao(pdf ? await textoPdf(pdf) : f.elements.texto.value);
      if (!artigos.length) return "Não encontrei artigos com preço neste texto.";
      confirmarTalao(artigos, f.elements.loja.value, f.elements.data.value || hoje());
    },
  });
}

function confirmarTalao(artigos, lojaId, data) {
  const opcoes = [["", "Ignorar"], ...estado.db.produtos.flatMap((p) => (p.variantes.length ? p.variantes : [null])
    .map((v) => [JSON.stringify([p.id, v]), nomeCompleto(p, v)]))];
  const existente = (a) => estado.db.ofertas.find((o) => o.loja === lojaId && o.nome === a.nome);
  const escolhido = (v) => { const [id, variante] = JSON.parse(v); return { p: produto(id), variante }; };
  abrirDialogo({
    titulo: "Confirmar preços", botao: "Guardar preços",
    corpo: html`<p class="nota">Confirma o produto e o conteúdo de cada embalagem. O que ficar em “Ignorar” não é guardado.</p>
      ${artigos.map((a, i) => {
        const o = existente(a);
        const s = o ?? sugerirProduto(a.nome, estado.db.produtos);
        return html`<fieldset class="bloco"><b>${a.nome}</b>
          ${escolha("Produto", `p${i}`, opcoes, s ? JSON.stringify([s.produto_id, s.variante ?? null]) : "")}
          <div class="lado">${campo("Preço pago", `v${i}`, a.preco, { tipo: "numero", sufixo: a.a_peso ? "€/kg" : "€ por embalagem" })}
          <label class="campo" ${a.a_peso ? html`hidden` : ""}><span>Conteúdo <small data-u="${i}"></small></span><input name="c${i}" inputmode="decimal"></label></div></fieldset>`;
      })}`,
    aoAbrir: (form) => {
      const conteudo = (i) => {
        const v = form.elements[`p${i}`].value;
        if (!v) return;
        const { p } = escolhido(v);
        const o = existente(artigos[i]);
        const c = (o?.produto_id === p.id ? o.embalagem : artigos[i].embalagem)[CAMPO[p.metrica]];
        form.querySelector(`[data-u="${i}"]`).textContent = `(${p.metrica})`;
        form.elements[`c${i}`].value = c ? numero(c) : "";
      };
      artigos.forEach((_, i) => { conteudo(i); form.elements[`p${i}`].addEventListener("change", () => conteudo(i)); });
    },
    guardar: (f) => {
      const novos = artigos.flatMap((a, i) => {
        const v = f.elements[`p${i}`].value;
        if (!v) return [];
        const { p, variante } = escolhido(v);
        const pago = valorNumero(f, `v${i}`, `${a.nome} – preço`, { obrigatorio: true, min: 0.01 });
        const o = existente(a);
        const base = o?.produto_id === p.id ? o : { id: uid(), marca: "", retorno_cartao: 0, promocao_quantidade: null, esgotado: false, patrocinado: false };
        if (a.a_peso && p.metrica !== "kg") throw new Error(`${a.nome} foi vendido ao peso, mas ${p.nome} é comparado por ${p.metrica}.`);
        const embalagem = a.a_peso ? { peso_kg: 1 } : { ...a.embalagem, ...base.embalagem,
          [CAMPO[p.metrica]]: valorNumero(f, `c${i}`, `${a.nome} – conteúdo`, { obrigatorio: true, min: 0.001 }) };
        // Pagou menos do que o preço normal conhecido: foi promoção, o preço normal mantém-se.
        const promo = base.preco_normal > pago;
        return [{ ...base, loja: lojaId, produto_id: p.id, variante, nome: a.nome, data, a_peso: a.a_peso, embalagem, esgotado: false,
          preco_normal: promo ? base.preco_normal : pago, preco_imediato: promo ? pago : null }];
      });
      if (!novos.length) return "Escolhe o produto de pelo menos um artigo.";
      alterar((e) => novos.forEach((o) => gravarOferta(e, o)));
      toast(`${novos.length} ${novos.length === 1 ? "preço guardado" : "preços guardados"}`);
    },
  });
}

const FASES = {
  a_abrir: "A preparar a ligação…", sem_conta: "Entra com a tua conta Google para partilhares a lista e os preços entre aparelhos.",
  a_ligar: "A ligar…", ligado: "Sincronizado em tempo real.",
  sem_internet: "Sem ligação. O que alterares fica guardado e é enviado depois.",
  sem_acesso: "Esta conta ainda não está autorizada nas regras do Firebase. A app continua a funcionar só neste aparelho.",
  erro: "Não foi possível sincronizar. A app continua a funcionar neste aparelho.",
};
const conta = () => html`<p class="nota">${nuvem.email ? html`<b>${nuvem.email}</b><br>` : ""}${FASES[nuvem.fase]}${nuvem.fase === "erro" ? ` (${nuvem.detalhe})` : ""}</p>
  <div class="acoes">${nuvem.fase === "sem_conta" ? html`<button type="button" class="btn principal" data-op="entrar">Entrar com Google</button>` : ""}
    ${["sem_acesso", "erro", "sem_internet"].includes(nuvem.fase) ? html`<button type="button" class="btn" data-op="repetir">Tentar de novo</button>` : ""}
    ${nuvem.email ? html`<button type="button" class="btn" data-op="sair">Terminar sessão</button>` : ""}</div>`;

export const acoes = {
  dados: () => {
    const d = abrirDialogo({
      titulo: "Dados",
      corpo: html`<h3>Sincronização</h3><div data-conta>${conta()}</div>
        <h3>Talão</h3><p class="nota">Atualiza os preços com o que pagaste.</p>
        <button type="button" class="btn" data-op="talao">Ler talão (PDF ou texto)</button>
        <h3>Cópia de segurança</h3><p class="nota">Guarda um ficheiro com tudo. Exporta de vez em quando.</p>
        <div class="acoes"><button type="button" class="btn" data-op="exportar">Exportar</button>
          <label class="btn">Importar<input type="file" accept="application/json,.json" class="escondido" data-importar></label></div>
        <p class="nota">${estado.db.produtos.length} produtos · ${estado.db.ofertas.length} preços · ${estado.db.historico.length} registos no histórico</p>`,
      aoAbrir: (form, { erro, fechar }) => {
        const redesenhar = () => { form.querySelector("[data-conta]").innerHTML = conta(); };
        const parar = aoMudarNuvem(redesenhar);
        form.closest("dialog").addEventListener("close", parar);
        form.addEventListener("click", async (ev) => {
          const op = ev.target.closest("[data-op]")?.dataset.op;
          if (op === "entrar") erro(await entrar());
          if (op === "sair") sair();
          if (op === "repetir") tentarDeNovo();
          if (op === "exportar") exportar();
          if (op === "talao") { fechar(); lerTalaoForm(); }
        });
        form.querySelector("[data-importar]").addEventListener("change", async (ev) => {
          try { if (await importar(ev.target.files[0])) { fechar(); toast("Backup importado"); } } catch (x) { erro(x.message); }
          ev.target.value = "";
        });
      },
    });
    return d;
  },
};
