import { atualizarContinente, quantosHabituais } from "./atualizar-continente.js";
import { versao } from "../versao.js";
import { html, euro, dataPt, hoje, numero, uid, novoId, nomeCompleto } from "../util.js";
import { estado, alterar, substituir, normalizar, juntar, categorias, produto, gravarOferta } from "../estado.js";
import { abrirDialogo, campo, escolha, valorNumero, toast } from "../dialogos.js";
import { progressoDaLeitura } from "../precos.js";
import { mostrarLeitura } from "../leitura-artigos.js";
import { textoPdf } from "../ficheiro.js";
import { lerTalao, lerCabecalho, nomePorExtenso, adivinharProduto, sugerirProduto } from "../leitura.js";
import { artigosDoAtalho, copiaContinente, juntarCopia } from "../artigos-continente.js";
import { nuvem, aoMudarNuvem, entrar, sair, tentarDeNovo } from "../nuvem.js";

const CAMPO = { kg: "peso_kg", L: "volume_l", dose: "doses", rolo: "rolos", m: "metros", un: "unidades" };

async function exportar() {
  const continente = await copiaContinente();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ ...estado, continente }, null, 2)], { type: "application/json" }));
  a.download = `comparador-backup-${hoje()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
async function importar(ficheiro) {
  let dados;
  try { dados = JSON.parse(await ficheiro.text()); } catch { throw new Error("O ficheiro não é um JSON válido."); }
  if (dados?.tipo === "comparador-juntar") {
    if (!confirm(`Juntar ${[[dados.produtos, "produtos"], [dados.ofertas, "preços"], [dados.listas, "listas"]].filter(([x]) => x?.length).map(([x, t]) => `${x.length} ${t}`).join(" e ")} ao que já tens? Nada é apagado.`)) return false;
    juntar(dados);
    return true;
  }
  const { continente, ...resto } = dados ?? {};
  const n = normalizar(resto);
  if (!confirm(`Substituir tudo o que está neste aparelho por ${n.db.produtos.length} produtos e ${n.db.ofertas.length} preços do backup?${nuvem.email ? " Muda também nos outros aparelhos ligados." : ""}`)) return false;
  substituir(n);
  if (continente) await juntarCopia(continente);
  return true;
}

function lerTalaoForm() {
  abrirDialogo({
    titulo: "Ler talão", botao: "Continuar",
    corpo: html`${escolha("Loja", "loja", estado.db.lojas.map((l) => [l.id, l.nome]))}
      ${campo("Data da compra", "data", hoje(), { tipo: "date" })}
      <label class="campo"><span>PDF do talão</span><input type="file" name="pdf" accept="application/pdf"></label>
      <label class="campo"><span>Ou cola o texto</span><textarea name="texto" rows="6"></textarea></label>
      <p class="nota">Se o talão indicar a loja e a data, são essas que contam. O talão é lido neste aparelho e não é guardado. Só ficam os preços que confirmares.</p>`,
    guardar: async (f) => {
      const pdf = f.elements.pdf.files[0];
      const texto = pdf ? await textoPdf(pdf) : f.elements.texto.value;
      const artigos = lerTalao(texto);
      const cab = lerCabecalho(texto);
      if (!artigos.length) return "Não encontrei artigos com preço neste texto.";
      confirmarTalao(artigos, estado.db.lojas.some((l) => l.id === cab.loja) ? cab.loja : f.elements.loja.value, cab.data ?? (f.elements.data.value || hoje()));
    },
  });
}

/** Medida de um produto novo: a que o talão indica na embalagem, senão a habitual, senão à unidade. */
function medida(a, habitual) {
  if (a.a_peso) return "kg";
  if (a.embalagem[CAMPO[habitual]]) return habitual;
  return Object.keys(CAMPO).find((m) => a.embalagem[CAMPO[m]]) ?? "un";
}

export function confirmarTalao(artigos, lojaId, data) {
  const opcoes = [["", "Ignorar"], ["novo", "+ Criar produto novo"], ...estado.db.produtos.flatMap((p) => (p.variantes.length ? p.variantes : [null])
    .map((v) => [JSON.stringify([p.id, v]), nomeCompleto(p, v)]))];
  const existente = (a) => estado.db.ofertas.find((o) => o.loja === lojaId && o.nome === a.nome);
  /** Produto escolhido no artigo i; em "novo" ainda não existe no catálogo. */
  const escolhido = (v, i, nome = nomePorExtenso(artigos[i].nome)) => {
    if (v === "novo") {
      const { quantidade, ...s } = adivinharProduto(nome, categorias());
      return { p: { id: null, nome, variantes: [], variante_padrao: null, quantidade_padrao: quantidade, ...s, metrica: medida(artigos[i], s.metrica) }, variante: null };
    }
    const [id, variante] = JSON.parse(v);
    return { p: produto(id), variante };
  };
  abrirDialogo({
    titulo: `Confirmar preços · ${estado.db.lojas.find((l) => l.id === lojaId).nome}`, botao: "Guardar preços",
    corpo: html`<p class="nota">Compra de ${dataPt(data)}. Confirma o produto e o conteúdo de cada embalagem. O que ficar em “Ignorar” não é guardado.</p>
      ${artigos.map((a, i) => {
        const o = existente(a);
        const s = o ?? sugerirProduto(a.nome, estado.db.produtos);
        return html`<fieldset class="bloco"><b>${a.nome}</b>
          ${escolha("Produto", `p${i}`, opcoes, s ? JSON.stringify([s.produto_id, s.variante ?? null]) : "")}
          ${campo("Nome do produto novo", `n${i}`, nomePorExtenso(a.nome), { se: `p${i}=novo` })}
          ${a.desconto ? html`<p class="nota">Em promoção: ${euro(a.preco)} menos ${euro(a.desconto)}.</p>` : ""}
          <div class="lado">${campo("Preço pago", `v${i}`, Math.round((a.preco - (a.desconto ?? 0)) * 100) / 100, { tipo: "numero", sufixo: a.a_peso ? "€/kg" : "€ por embalagem" })}
          <label class="campo" ${a.a_peso ? html`hidden` : ""}><span>Conteúdo <small data-u="${i}"></small></span><input name="c${i}" inputmode="decimal"></label></div></fieldset>`;
      })}`,
    aoAbrir: (form) => {
      const conteudo = (i) => {
        const v = form.elements[`p${i}`].value;
        if (!v) return;
        const { p } = escolhido(v, i);
        const o = existente(artigos[i]);
        const c = (o?.produto_id === p.id ? o.embalagem : artigos[i].embalagem)[CAMPO[p.metrica]] ?? (v === "novo" && p.metrica === "un" ? 1 : null);
        form.querySelector(`[data-u="${i}"]`).textContent = `(${p.metrica})`;
        form.elements[`c${i}`].value = c ? numero(c) : "";
      };
      artigos.forEach((_, i) => { conteudo(i); form.elements[`p${i}`].addEventListener("change", () => conteudo(i)); });
    },
    guardar: (f) => {
      const novos = artigos.flatMap((a, i) => {
        const v = f.elements[`p${i}`].value;
        if (!v) return [];
        const { p, variante } = escolhido(v, i, f.elements[`n${i}`].value.trim());
        if (!p.nome) throw new Error(`Falta o nome do produto novo: ${a.nome}.`);
        const pago = valorNumero(f, `v${i}`, `${a.nome} – preço`, { obrigatorio: true, min: 0.01 });
        const o = existente(a);
        const base = o?.produto_id === p.id ? o : { id: uid(), marca: "", retorno_cartao: 0, promocao_quantidade: null, esgotado: false, patrocinado: false };
        if (a.a_peso && p.metrica !== "kg") throw new Error(`${a.nome} foi vendido ao peso, mas ${p.nome} é comparado por ${p.metrica}.`);
        const embalagem = a.a_peso ? { peso_kg: 1 } : { ...a.embalagem, ...base.embalagem,
          [CAMPO[p.metrica]]: valorNumero(f, `c${i}`, `${a.nome} – conteúdo`, { obrigatorio: true, min: 0.001 }) };
        // Pagou menos do que o preço normal conhecido: foi promoção, o preço normal mantém-se.
        const normal = a.desconto ? a.preco : base.preco_normal;
        const promo = normal > pago;
        return [{ ...base, loja: lojaId, produto_id: p.id, novo: p.id ? null : p, variante, nome: a.nome, data, a_peso: a.a_peso, embalagem, esgotado: false,
          preco_normal: promo ? normal : pago, preco_imediato: promo ? pago : null }];
      });
      if (!novos.length) return "Escolhe o produto de pelo menos um artigo.";
      alterar((e) => novos.forEach(({ novo, ...o }) => {
        if (novo) {
          // Dois artigos do talão com o mesmo nome novo são o mesmo produto.
          const igual = e.db.produtos.find((x) => x.nome.toLowerCase() === novo.nome.toLowerCase());
          o.produto_id = igual?.id ?? novoId(novo.nome, e.db.produtos.map((x) => x.id));
          if (igual) o.variante = igual.variante_padrao ?? igual.variantes[0] ?? null;
          else e.db.produtos.push({ ...novo, id: o.produto_id });
        }
        gravarOferta(e, o, { deTalao: true });
      }));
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
/** Aviso à vista em todos os separadores quando o que se muda aqui não chega aos outros telemóveis. */
export const faixaLigacao = () => ({
  sem_conta: html`<div class="alerta desligado"><span>Sem a tua conta ligada, o que mudas aqui <b>não passa para os outros telemóveis</b>.</span><button class="btn" data-acao="entrar">Entrar com Google</button></div>`,
  sem_acesso: html`<div class="alerta desligado"><span>A conta <b>${nuvem.email}</b> não tem acesso: o que mudas aqui não passa para os outros telemóveis.</span><button class="btn" data-acao="dados">Ver</button></div>`,
  erro: html`<div class="alerta desligado"><span>A sincronização falhou. O que mudas fica guardado e segue quando voltar.</span><button class="btn" data-acao="religar">Tentar já</button></div>`,
}[nuvem.fase] ?? "");
const conta = () => html`<p class="nota">${nuvem.email ? html`<b>${nuvem.email}</b><br>` : ""}${FASES[nuvem.fase]}${nuvem.fase === "erro" ? ` (${nuvem.detalhe})` : ""}</p>
  <div class="acoes">${nuvem.fase === "sem_conta" ? html`<button type="button" class="btn principal" data-op="entrar">Entrar com Google</button>` : ""}
    ${["sem_acesso", "erro", "sem_internet"].includes(nuvem.fase) ? html`<button type="button" class="btn" data-op="repetir">Tentar de novo</button>` : ""}
    ${nuvem.email ? html`<button type="button" class="btn" data-op="sair">Terminar sessão</button>` : ""}</div>`;

export const acoes = {
  entrar: async () => { const erro = await entrar(); if (erro) toast(erro); },
  religar: () => tentarDeNovo(),
  dados: (_, ui) => {
    const d = abrirDialogo({
      titulo: "Dados",
      corpo: html`<h3>Faturas</h3><p class="nota">Compara o que pagaste com a tua lista.</p>
        <button type="button" class="btn principal" data-op="faturas">Ver faturas${estado.db.faturas.length ? ` (${estado.db.faturas.length})` : ""}</button>
        <h3>Produtos do Continente</h3><p class="nota">Todos os que já trouxeste: fotografia, preço e código de barras.</p>
        <button type="button" class="btn" data-op="continente">Ver os produtos (${artigosDoAtalho().length})</button>
        <h3>Lista de atualização do Continente</h3><p class="nota">Todos os produtos prontos a copiar para o ChatGPT, primeiro os que usas.</p>
        <button type="button" class="btn" data-op="habituais">Abrir a lista (${quantosHabituais()})</button>
        <h3>Sincronização</h3><div data-conta>${conta()}</div>
        <h3>Talão</h3><p class="nota">Atualiza os preços com o que pagaste.</p>
        <button type="button" class="btn" data-op="talao">Ler talão (PDF ou texto)</button>
        <h3>Artigos dos sites</h3><p class="nota">Códigos de barras, fotografias e preços que a app está a ler sozinha.</p>
        <div data-leitura aria-live="polite"><p class="nota">A ver…</p></div>
        <h3>Cópia de segurança</h3><p class="nota">Guarda um ficheiro com tudo. Exporta de vez em quando.</p>
        <div class="acoes"><button type="button" class="btn" data-op="exportar">Exportar</button>
          <label class="btn">Importar<input type="file" accept="application/json,.json" class="escondido" data-importar></label></div>
        <p class="nota">${estado.db.produtos.length} produtos · ${estado.db.ofertas.length} preços · ${estado.db.historico.length} registos no histórico<span data-versao></span></p>`,
      aoAbrir: (form, { erro, fechar }) => {
        const redesenhar = () => { form.querySelector("[data-conta]").innerHTML = conta(); };
        const parar = aoMudarNuvem(redesenhar);
        progressoDaLeitura().catch(() => []).then((l) => { form.querySelector("[data-leitura]").innerHTML = mostrarLeitura(l); });
        versao().then((v) => { if (v) form.querySelector("[data-versao]").textContent = ` · versão ${v} da app`; }).catch(() => {});
        form.closest("dialog").addEventListener("close", parar);
        form.addEventListener("click", async (ev) => {
          const op = ev.target.closest("[data-op]")?.dataset.op;
          if (op === "entrar") erro(await entrar());
          if (op === "sair") sair();
          if (op === "repetir") tentarDeNovo();
          if (op === "exportar") exportar();
          if (op === "faturas") { fechar(); ui.ir("faturas"); }
          if (op === "continente") { fechar(); ui.ir("continente"); }
          if (op === "habituais") { fechar(); atualizarContinente(() => {}, true); }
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
