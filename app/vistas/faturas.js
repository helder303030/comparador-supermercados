// Faturas: carregar PDF ou fotografia, conferir com a lista e acertar a lista pelo que a pessoa confirmar.
import { html, euro, numero, dataPt, hoje, lerNumero, uid } from "../util.js";
import { estado, alterar, loja, categorias } from "../estado.js";
import { abrirDialogo, campo, escolha, toast } from "../dialogos.js";
import { ofertas } from "../precos.js";
import { idAberta } from "../listas.js";
import { nomeLista } from "./listas.js";
import { fazerLista } from "./talao-lista.js";
import { marcarComprado } from "./onde.js";
import { confirmarTalao } from "./dados.js";
import { lerFicheiros } from "../ficheiro.js";
import { lerTalao, lerCabecalho, lerOutros, nomePorExtenso } from "../leitura.js";
import { acertarLista, adivinharTalao, conferir, esperados } from "../fatura.js";
import { chaveProduto } from "../../motor/index.js";

export const titulo = "Faturas";
const somar = (l) => l.reduce((s, x) => s + Math.round(x.valor * 100), 0) / 100;
const quantos = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

const comoObjeto = (rs) => Object.fromEntries((rs ?? []).map((x) => (typeof x === "string" ? [x, true] : [x.k, x.n])));
/** A lista com que a fatura se compara: a que está aberta ou uma das guardadas. */
function listaDe(e, f) {
  if (!f.lista_id || f.lista_id === idAberta(e)) return { artigos: e.lista, riscados: e.riscados, aberta: true };
  const l = e.db.listas.find((x) => x.id === f.lista_id);
  return l && { artigos: l.artigos, riscados: comoObjeto(l.riscados), guardada: l };
}
/** Correspondências confirmadas em faturas anteriores da mesma loja. */
const sabidos = (f) => new Map(estado.db.faturas.filter((x) => x.loja === f.loja && x.id !== f.id)
  .flatMap((x) => x.artigos.filter((a) => a.ligacao && !a.ligacao.startsWith("extra-")).map((a) => [a.nome, a.ligacao])));
function comparar(f) {
  const l = listaDe(estado, f);
  if (!l) return null;
  const esperado = esperados({ ...estado.db, ofertas: ofertas() }, l, f.loja, hoje());
  return { l, esperado, r: conferir(f, esperado, sabidos(f)) };
}
/** Total da fatura só com artigos, e o que ficou por explicar na leitura. */
function totais(f) {
  const artigos = somar(f.artigos);
  const outros = somar(f.outros ?? []);
  return { artigos, outros, porExplicar: f.total == null ? 0 : Math.round((f.total - artigos - outros) * 100) / 100 };
}

export function desenhar(ui) {
  const f = ui.fatura && estado.db.faturas.find((x) => x.id === ui.fatura);
  if (f) return detalhe(f, ui);
  const todas = [...estado.db.faturas].sort((a, b) => (a.data + a.lida < b.data + b.lida ? 1 : -1));
  return html`<div class="acoes"><button class="btn principal" data-acao="carregar-fatura">+ Carregar fatura</button></div>
    ${todas.length ? html`<ul class="listas">${todas.map((x) => {
      const c = comparar(x);
      const n = c?.r.divergencias;
      return html`<li class="cartao"><button class="linha" data-acao="abrir-fatura" data-id="${x.id}"><span><b>${loja(x.loja).nome} · ${dataPt(x.data)}</b>
        <small>${quantos(x.artigos.length, "artigo", "artigos")}${x.talao != null ? ` · Talão ${x.talao + 1}` : ""}</small>
        <small class="${n === 0 ? "aberta" : ""}">${!c ? "A lista já não existe" : n ? `${quantos(n, "diferença", "diferenças")} por confirmar` : "✓ Certa com a lista"}</small></span><b>${euro(x.total ?? totais(x).artigos)}</b></button></li>`;
    })}</ul>` : html`<p class="vazio">Carrega a fatura em PDF ou tira-lhe uma fotografia. A app lê os artigos e mostra o que não bate certo com a tua lista. Também podes fazer uma lista nova com o que compraste.</p>`}
    <p class="nota">A leitura é feita no telemóvel. O PDF ou a fotografia não ficam guardados: só os artigos, as quantidades e os preços.</p>`;
}

const texto = (d) => {
  const p = (x) => `${euro(x)}${d.kg ? "/kg" : ""}`;
  switch (d.tipo) {
    case "quantidade": return html`Quantidade: na lista <b>${numero(d.lista)}</b>, na fatura <b>${numero(d.fatura)}</b>.`;
    case "peso": return html`Peso: na lista <b>${numero(d.lista)} kg</b>, na fatura <b>${numero(d.fatura)} kg</b>.`;
    case "por_pesar": return html`Estava por pesar. A fatura diz <b>${numero(d.fatura)} kg</b>.`;
    case "preco": return html`Preço: na app <b>${p(d.lista)}</b>, na fatura <b>${p(d.fatura)}</b> (${d.fatura > d.lista ? "mais" : "menos"} ${p(Math.abs(d.fatura - d.lista))}).`;
    case "sem_preco": return html`Não tinha preço na app. Na fatura são <b>${euro(d.fatura)}</b>.`;
    default: return html`Valor: na app <b>${euro(d.lista)}</b>, na fatura <b>${euro(d.fatura)}</b>.`;
  }
};
const linhaTexto = (a) => `${a.a_peso ? `${numero(a.quantidade)} kg` : `${numero(a.quantidade)}×`} ${a.nome}`;

function detalhe(f, ui) {
  const c = comparar(f);
  const t = totais(f);
  const marcados = ui.acertos?.fatura === f.id ? ui.acertos.escolhas : new Set();
  const bloco = (k, nome, valor, notas, extra = "") => html`<div class="divergencia"><label class="visto linha"><input type="checkbox" data-muda="acerto" data-k="${k}" ${marcados.has(k) ? html`checked` : ""}>
    <span><b>${nome}</b>${notas.map((n) => html`<small>${n}</small>`)}</span><b class="valor">${valor}</b></label>${extra}</div>`;
  const topo = html`<button class="btn" data-ir="faturas">‹ Faturas</button>
    <section class="cartao"><h2>${loja(f.loja).nome} · ${dataPt(f.data)}</h2>
      ${c ? html`<p class="nota">Comparada com: ${c.l.guardada ? nomeLista(c.l.guardada) : "a lista aberta"}</p>` : html`<p class="alerta">A lista desta fatura já não existe. Escolhe outra em “Lista e talão”.</p>`}
      <div class="contas-loja ${c && !c.r.divergencias ? "certas" : ""}"><div><span>Artigos na fatura</span><b>${euro(t.artigos)}</b></div>
        ${c ? html`<div><span>O que a app previa para estes artigos</span><b>${euro(c.r.previsto)}</b></div>` : ""}
        ${(f.outros ?? []).map((o) => html`<div><small>${o.nome}</small><small>${euro(o.valor)}</small></div>`)}
        ${f.total != null && t.outros ? html`<div><small>Total da fatura</small><small>${euro(f.total)}</small></div>` : ""}
        ${c ? html`<p>${c.r.divergencias ? `${quantos(c.r.divergencias, "diferença", "diferenças")} para confirmares.` : "✓ A fatura está certa com a lista."}</p>` : ""}</div>
      ${Math.abs(t.porExplicar) >= 0.01 ? html`<p class="alerta">A soma dos artigos lidos não dá o total da fatura (diferença de ${euro(Math.abs(t.porExplicar))}). Pode haver uma linha mal lida: confere em “Corrigir leitura”.</p>` : ""}
      <button class="btn principal largo" data-acao="lista-do-talao" data-id="${f.id}">🛒 Fazer lista com este talão</button>
      <div class="acoes"><button class="btn" data-acao="corrigir-leitura" data-id="${f.id}">Corrigir leitura</button><button class="btn" data-acao="fatura-lista" data-id="${f.id}">Lista e talão</button></div></section>`;
  if (!c) return html`${topo}${fim(f)}`;
  const { r } = c;
  const dif = r.encontrados.filter((g) => g.difs.length);
  const certos = r.encontrados.filter((g) => !g.difs.length);
  const trocar = (i) => html`<button class="btn" data-acao="trocar-linha" data-id="${f.id}" data-i="${i}">É outro artigo</button>`;
  return html`${topo}
    ${r.divergencias ? html`<section class="cartao"><h2>Para confirmar</h2><p class="nota">Marca o que está certo na fatura e a lista fica igual. O que não marcares não muda: se for engano da loja, mostra esta nota ao balcão.</p>
      ${dif.length ? html`<h3>Diferente da lista</h3>${dif.map((g) => bloco(`g|${g.e.chave}`, g.e.nome, euro(g.valor), [`Na fatura: ${g.linhas.map((i) => linhaTexto(f.artigos[i])).join(" + ")}`, ...g.difs.map(texto)], trocar(g.linhas[0])))}` : ""}
      ${r.novos.length ? html`<h3>Na fatura, mas não na lista</h3>${r.novos.map(({ i, a }) => bloco(`n|${i}`, nomePorExtenso(a.nome), euro(a.valor), [linhaTexto(a), "Marca para juntar à lista"], trocar(i)))}` : ""}
      ${r.faltam.length ? html`<h3>No carrinho, mas não na fatura</h3>${r.faltam.map((e) => bloco(`f|${e.chave}`, e.nome, euro(e.valor), ["Marca para retirar da lista"]))}` : ""}
      <div class="acoes"><button class="btn" data-acao="marcar-acertos" data-id="${f.id}">${marcados.size ? "Desmarcar tudo" : "Marcar tudo"}</button>
        <button class="btn principal" data-acao="acertar-lista" data-id="${f.id}" ${marcados.size ? "" : html`disabled`}>Acertar a lista (${marcados.size})</button></div></section>` : ""}
    ${certos.length ? html`<section class="cartao"><details><summary>✓ ${quantos(certos.length, "artigo certo", "artigos certos")}</summary>
      ${certos.map((g) => html`<div class="divergencia"><div class="linha"><span><b>${g.e.nome}</b><small>${g.linhas.map((i) => linhaTexto(f.artigos[i])).join(" + ")}</small></span><b>${euro(g.valor)}</b></div>${trocar(g.linhas[0])}</div>`)}</details></section>` : ""}
    ${r.porRiscar.length ? html`<section class="cartao"><details><summary>${quantos(r.porRiscar.length, "artigo da lista", "artigos da lista")} por riscar, fora desta fatura</summary>
      <p class="nota">Não estavam no carrinho, por isso não contam como diferença.</p><ul>${r.porRiscar.map((e) => html`<li>${e.nome}</li>`)}</ul></details></section>` : ""}
    ${fim(f)}`;
}
const fim = (f) => html`<div class="acoes"><button class="btn" data-acao="precos-da-fatura" data-id="${f.id}">Guardar estes preços no catálogo</button><button class="btn perigo" data-acao="apagar-fatura" data-id="${f.id}">Apagar fatura</button></div>`;

const faturaDe = (e, id) => e.db.faturas.find((x) => x.id === id);
const opcoesLista = () => {
  const aberta = idAberta(estado);
  return [["", "A lista aberta"], ...[...estado.db.listas].filter((l) => l.id !== aberta).sort((a, b) => (a.gravada < b.gravada ? 1 : -1)).slice(0, 20).map((l) => [l.id, nomeLista(l)])];
};

function carregar(_, ui) {
  let ocupado = false;
  abrirDialogo({
    titulo: "Carregar fatura", botao: "Ler fatura",
    corpo: html`<label class="campo"><span>PDF ou fotografia</span><input type="file" name="ficheiros" accept="application/pdf,image/*" multiple><small>Numa fatura comprida, tira duas ou três fotografias de cima para baixo e escolhe-as todas.</small></label>
      ${escolha("Comparar com", "lista", opcoesLista())}
      ${escolha("Loja", "loja", [["", "Ver na fatura"], ...estado.db.lojas.map((l) => [l.id, l.nome])])}
      <p class="nota" data-estado role="status">Para a fotografia ficar bem: fatura esticada, com boa luz e a encher a imagem.</p>`,
    guardar: async (form) => {
      const el = form.elements;
      const ficheiros = [...el.ficheiros.files];
      if (!ficheiros.length) return "Escolhe o PDF ou a fotografia da fatura.";
      if (ocupado) return "Ainda estou a ler. Espera um momento.";
      ocupado = true;
      const botao = form.querySelector("[type=submit]");
      const nota = form.querySelector("[data-estado]");
      botao.disabled = true;
      try {
        const { texto: t, foto } = await lerFicheiros(ficheiros, (m) => { nota.textContent = m; });
        if (!form.isConnected) return; // fechou entretanto
        const cab = lerCabecalho(t);
        const artigos = lerTalao(t);
        if (!artigos.length) return foto ? "Não consegui ler artigos nesta fotografia. Tenta mais perto, com mais luz e a fatura esticada." : "Não encontrei artigos com preço neste ficheiro.";
        const lojaId = el.loja.value || cab.loja;
        if (!lojaId) return "Não percebi de que loja é. Escolhe a loja e carrega outra vez em “Ler fatura”.";
        const total = cab.subtotal ?? cab.total;
        const data = cab.data ?? hoje();
        const f = { id: total != null ? `${lojaId}-${data}-${Math.round(total * 100)}` : uid(), loja: lojaId, data, total, lida: new Date().toISOString(), foto,
          lista_id: el.lista.value || idAberta(estado) || null, talao: null, outros: cab.subtotal ? [] : lerOutros(t), artigos };
        const gravar = () => {
          f.talao = comparar(f) ? adivinharTalao(f, comparar(f).esperado, sabidos(f)) : null;
          alterar((e) => { e.db.faturas = [...e.db.faturas.filter((x) => x.id !== f.id), f]; }, { contas: false });
          ui.ir("faturas", { fatura: f.id });
        };
        // Uma fotografia exige sempre confirmação; um PDF só se a soma não der o total.
        if (foto || Math.abs(totais(f).porExplicar) >= 0.01) setTimeout(() => corrigir(f, gravar, foto));
        else gravar();
      } finally { ocupado = false; botao.disabled = false; }
    },
  });
}

/** Confirmar ou corrigir o que foi lido, linha a linha. */
function corrigir(f, gravar, foto) {
  const linha = (a, i) => html`<div class="leitura" data-l="${i}"><input name="n${i}" value="${a.nome}" aria-label="Nome"><input name="q${i}" inputmode="decimal" value="${numero(a.quantidade)}" aria-label="Quantidade de ${a.nome}"><input name="v${i}" inputmode="decimal" value="${a.valor.toFixed(2).replace(".", ",")}" aria-label="Valor de ${a.nome}"></div>`;
  const linhas = [...f.artigos, { nome: "", quantidade: 1, valor: 0, a_peso: false }];
  abrirDialogo({
    titulo: foto ? "Confirma o que li" : "Corrigir leitura", botao: "Está certo",
    corpo: html`<p class="nota">Compara com a fatura. Para tirar uma linha, apaga-lhe o nome. A última linha serve para juntar um artigo que tenha faltado.</p>
      <div class="leitura"><small>Artigo</small><small>Quant. ou kg</small><small>Valor pago</small></div>${linhas.map(linha)}
      <div class="lado">${campo("Data", "data", f.data, { tipo: "date" })}${campo("Total da fatura", "total", f.total, { tipo: "numero", sufixo: "€" })}</div><p data-soma role="status"></p>`,
    aoAbrir: (form) => {
      const conta = () => {
        const s = linhas.reduce((x, _, i) => x + (form.elements[`n${i}`].value.trim() ? Math.round((lerNumero(form.elements[`v${i}`].value) || 0) * 100) : 0), 0) / 100;
        const total = lerNumero(form.elements.total.value);
        const falta = Math.round(((total || 0) - s - somar(f.outros ?? [])) * 100) / 100;
        form.querySelector("[data-soma]").className = total && Math.abs(falta) >= 0.01 ? "alerta" : "nota";
        form.querySelector("[data-soma]").textContent = `Soma dos artigos: ${euro(s)}. ${!total ? "" : Math.abs(falta) < 0.01 ? "✓ Bate certo com o total." : `Faltam explicar ${euro(falta)}.`}`;
      };
      form.addEventListener("input", conta);
      conta();
    },
    guardar: (form) => {
      const artigos = [];
      for (const [i, a] of linhas.entries()) {
        const nome = form.elements[`n${i}`].value.trim();
        const q = lerNumero(form.elements[`q${i}`].value);
        const v = lerNumero(form.elements[`v${i}`].value);
        if (!nome) continue;
        if (!(q > 0) || !(v >= 0)) return `Falta a quantidade ou o valor de ${nome}.`;
        const mudou = q !== a.quantidade || v !== a.valor;
        const unidade = Math.round((v / q) * 100) / 100;
        artigos.push({ ...a, nome, quantidade: q, valor: v, a_peso: a.a_peso || !Number.isInteger(q), ...(mudou && { preco: unidade, desconto: 0 }), embalagem: a.embalagem ?? {} });
      }
      if (!artigos.length) return "A fatura não pode ficar sem artigos.";
      Object.assign(f, { artigos, data: form.elements.data.value || f.data, total: lerNumero(form.elements.total.value) || null });
      gravar();
    },
  });
}

export const acoes = {
  "carregar-fatura": carregar,
  "abrir-fatura": (el, ui) => ui.ir("faturas", { fatura: el.dataset.id }),
  "corrigir-leitura": (el) => {
    const f = structuredClone(faturaDe(estado, el.dataset.id));
    corrigir(f, () => alterar((e) => { e.db.faturas = e.db.faturas.map((x) => (x.id === f.id ? f : x)); }, { contas: false }), false);
  },
  "fatura-lista": (el) => {
    const f = faturaDe(estado, el.dataset.id);
    const aberta = !f.lista_id || f.lista_id === idAberta(estado);
    abrirDialogo({
      titulo: "Lista e talão",
      corpo: html`${escolha("Comparar com", "lista", opcoesLista(), aberta ? "" : f.lista_id)}
        ${escolha("Esta fatura é", "talao", [["", "Da compra toda"], ["0", "Do Talão 1 (1.º cartão)"], ["1", "Do Talão 2 (2.º cartão)"], ["2", "Do Talão 3"]], f.talao ?? "")}`,
      guardar: (form) => alterar((e) => {
        const x = faturaDe(e, f.id);
        const nova = form.elements.lista.value || idAberta(e) || null;
        if (nova !== x.lista_id) for (const a of x.artigos) delete a.ligacao;
        Object.assign(x, { lista_id: nova, talao: form.elements.talao.value === "" ? null : Number(form.elements.talao.value) });
      }, { contas: false }),
    });
  },
  "trocar-linha": (el) => {
    const f = faturaDe(estado, el.dataset.id);
    const a = f.artigos[el.dataset.i];
    const { esperado, r } = comparar(f);
    const agora = r.encontrados.find((g) => g.linhas.includes(Number(el.dataset.i)))?.e.chave ?? "";
    abrirDialogo({
      titulo: "Que artigo é este?",
      corpo: html`<p><b>${linhaTexto(a)}</b> · ${euro(a.valor)}</p>${escolha("Artigo da lista", "chave", [["", "Não está na lista"], ...esperado.map((e) => [e.chave, e.nome]).sort((x, y) => x[1].localeCompare(y[1], "pt"))], agora)}
        <p class="nota">Fica guardado para as próximas faturas desta loja.</p>`,
      guardar: (form) => alterar((e) => { for (const x of faturaDe(e, f.id).artigos) if (x.nome === a.nome) x.ligacao = form.elements.chave.value || null; }, { contas: false }),
    });
  },
  "marcar-acertos": (el, ui) => {
    const { id } = el.dataset;
    const { r } = comparar(faturaDe(estado, id));
    const tinha = ui.acertos?.fatura === id && ui.acertos.escolhas.size;
    ui.acertos = { fatura: id, escolhas: new Set(tinha ? [] : [...r.encontrados.filter((g) => g.difs.length).map((g) => `g|${g.e.chave}`), ...r.novos.map((n) => `n|${n.i}`), ...r.faltam.map((e) => `f|${e.chave}`)]) };
    ui.redesenhar();
  },
  "acertar-lista": (el, ui) => {
    const { id } = el.dataset;
    const { escolhas } = ui.acertos;
    const { r } = comparar(faturaDe(estado, id));
    const saem = r.faltam.filter((e) => escolhas.has(`f|${e.chave}`)).map((e) => e.nome);
    if (saem.length && !confirm(`Retirar da lista: ${saem.join(", ")}?`)) return;
    alterar((e) => {
      const f = faturaDe(e, id);
      const l = listaDe(e, f);
      // Fica guardado que linha é que artigo, para a próxima fatura.
      for (const g of r.encontrados) for (const i of g.linhas) f.artigos[i].ligacao = g.e.chave;
      acertarLista(l, f, r, escolhas, categorias());
      if (l.aberta) { e.lista = l.artigos; e.riscados = l.riscados; } else {
        l.guardada.artigos = l.artigos;
        l.guardada.riscados = Object.entries(l.riscados).map(([k, n]) => (n === true ? k : { k, n }));
      }
      for (const i of l.artigos) if (escolhas.has(`g|${chaveProduto(i.produto_id, i.variante)}`)) marcarComprado(e, chaveProduto(i.produto_id, i.variante), true);
    });
    ui.acertos = null;
    ui.redesenhar();
    toast("Lista acertada pela fatura");
  },
  "lista-do-talao": (el, ui) => { const f = faturaDe(estado, el.dataset.id); fazerLista(f, new Map([...sabidos(f), ...f.artigos.filter((a) => a.ligacao && !a.ligacao.startsWith("extra-")).map((a) => [a.nome, a.ligacao])]), ui); },
  "precos-da-fatura": (el) => { const f = faturaDe(estado, el.dataset.id); confirmarTalao(f.artigos, f.loja, f.data); },
  "apagar-fatura": (el, ui) => {
    if (!confirm("Apagar esta fatura? A lista fica como está.")) return;
    alterar((e) => { e.db.faturas = e.db.faturas.filter((x) => x.id !== el.dataset.id); }, { contas: false });
    ui.ir("faturas");
  },
};
export const mudancas = {
  acerto: (el, ui) => {
    const id = ui.fatura;
    if (ui.acertos?.fatura !== id) ui.acertos = { fatura: id, escolhas: new Set() };
    if (el.checked) ui.acertos.escolhas.add(el.dataset.k); else ui.acertos.escolhas.delete(el.dataset.k);
    ui.redesenhar();
  },
};
