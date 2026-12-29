import { html, euro, numero, lerNumero, dataPt, hoje, novoId, uid } from "../util.js";
import { estado, alterar, categorias, loja, produto } from "../estado.js";
import { abrirDialogo, campo, escolha, visto, valorNumero, toast } from "../dialogos.js";
import { lerCupao } from "../leitura.js";

export const titulo = "Descontos";
const baseDe = (l) => `base-${l}`;
const perfilDe = (l, e = estado) => e.db.perfis.find((p) => p.id === e.db.definicoes.perfis_ativos[l]);
// Todas as camadas de um perfil numa só lista, para mostrar e ligar/desligar.
const camadas = (p) => [["a", p?.camada_a], ["b", p?.camada_b], ["c", p?.camada_c?.percentagens], ["p", p?.camada_c?.patamares]]
  .flatMap(([k, l]) => (l ?? []).map((d, i) => ({ k, i, d })));
const listaDe = (p, k) => ({ a: p.camada_a, b: p.camada_b, c: p.camada_c.percentagens, p: p.camada_c.patamares })[k];

function descrever({ k, d }) {
  if (k === "a") {
    return `${d.modo === "valor" ? euro(d.valor) : `${numero(d.valor)}%`} ${d.reduz_elegivel ? "de desconto imediato" : "ao pagar"}` +
      (d.grupo_exclusivo ? ", exclusivo" : "");
  }
  if (k === "b") return `${numero(d.valor)}% sobre o que pagas com ele`;
  if (k === "c") return `${numero(d.valor)}% em saldo de loja${d.grupo_exclusivo ? ", exclusivo" : ""}`;
  const ganha = [d.retorno_loja && `${euro(d.retorno_loja)} em loja`, d.retorno_combustivel && `${euro(d.retorno_combustivel)} em combustível`].filter(Boolean).join(" + ");
  return `${ganha} ${d.repetir_a_cada_patamar ? "por cada" : "a partir de"} ${euro(d.limiar)}` +
    (d.max_por_cartao != null ? `, máx. ${euro(d.max_por_cartao)} por cartão` : "");
}
const TIPOS = [["percentagem_imediato", "% de desconto imediato"], ["percentagem_cartao", "% em cartão"],
  ["valor_fixo_imediato", "€ de desconto imediato"], ["valor_fixo_cartao", "€ em cartão"]];
function descreverCupao(c) {
  const onde = c.ambito === "categoria" ? estado.db.categorias.find((x) => x.id === c.alvo)?.nome
    : c.ambito === "produto_especifico" ? [produto(c.alvo.produto_id)?.nome, c.alvo.marca].filter(Boolean).join(" ") : "toda a loja";
  return `${c.tipo.startsWith("percentagem") ? `${numero(c.valor)}%` : euro(c.valor)} ${c.tipo.endsWith("cartao") ? "em cartão" : "imediato"} · ${onde}`;
}

const interruptor = (p, c) => html`<label class="visto"><input type="checkbox" role="switch" data-muda="camada" data-perfil="${p.id}" data-c="${c.k}" data-i="${c.i}" ${c.d.ativo !== false ? html`checked` : ""}>
  <span>${c.d.nome || "Desconto"}<small>${descrever(c)}</small></span></label>`;

export function desenhar() {
  const def = estado.db.definicoes;
  return html`${estado.db.lojas.map((l) => {
    const p = perfilDe(l.id);
    const cs = camadas(p);
    const prePagos = cs.filter((c) => c.k === "a" && !c.d.reduz_elegivel);
    const promocoes = cs.filter((c) => c.k === "c" || c.k === "p" || (c.k === "a" && c.d.reduz_elegivel));
    const guardados = estado.db.perfis.filter((y) => y.loja === l.id);
    const cupoes = estado.db.cupoes.filter((c) => c.loja === l.id);
    const x = def.lojas[l.id];
    return html`<section class="cartao"><h2 class="loja ${l.id}">${l.nome}</h2>
      <h3>Promoções de hoje</h3>
      ${promocoes.length ? promocoes.map((c) => interruptor(p, c)) : html`<p class="nota">Nenhuma promoção criada.</p>`}
      ${p?.camada_c.patamares.length ? html`<label class="campo"><span>Cartões de cliente a usar</span><select data-muda="num-cartoes" data-perfil="${p.id}">
        ${[1, 2, 3, 4].map((n) => html`<option value="${n}" ${p.num_cartoes === n ? html`selected` : ""}>${n === 1 ? "1 cartão" : `${n} cartões (vários talões)`}</option>`)}</select></label>` : ""}
      <h3>Como vais pagar</h3>
      ${prePagos.map((c) => html`${interruptor(p, c)}
        ${c.d.ativo !== false && c.d.modo === "percentagem" ? html`<label class="campo recuado"><span>Valor em cartões <small>(€, vazio = a compra toda)</small></span>
          <input inputmode="decimal" autocomplete="off" data-muda="limite" data-perfil="${p.id}" data-c="a" data-i="${c.i}" value="${c.d.valor_maximo == null ? "" : numero(c.d.valor_maximo)}"></label>` : ""}`)}
      ${cs.filter((c) => c.k === "b").map((c) => {
        const uso = c.d.ativo === false ? "" : c.d.aplica_a ?? "tudo";
        return html`<label class="campo"><span>${c.d.nome || "Cashback"} <small>(${numero(c.d.valor)}%)</small></span>
          <select data-muda="cashback" data-perfil="${p.id}" data-i="${c.i}">
          ${[["", "Não uso (débito ou dinheiro)"], ...(prePagos.length ? [["cartao_presente", "Para comprar o cartão presente"], ["loja", "Para pagar na loja"], ["tudo", "Nos dois: cartão presente e loja"]] : [["tudo", "Para pagar na loja"]])]
            .map(([v, t]) => html`<option value="${v}" ${v === uso ? html`selected` : ""}>${t}</option>`)}</select></label>
          ${uso ? html`<label class="campo recuado"><span>Valor a pagar com ele <small>(€, vazio = tudo)</small></span>
            <input inputmode="decimal" autocomplete="off" data-muda="limite" data-perfil="${p.id}" data-c="b" data-i="${c.i}" value="${c.d.valor_maximo == null ? "" : numero(c.d.valor_maximo)}">
            <small>O que passar deste valor conta como débito, sem cashback.</small></label>` : ""}
          ${uso === "cartao_presente" && !prePagos.some((x) => x.d.ativo !== false) ? html`<p class="alerta">Sem efeito: o cartão presente está desligado.</p>`
            : uso === "loja" && prePagos.some((x) => x.d.ativo !== false && x.d.modo === "percentagem" && x.d.valor_maximo == null)
              ? html`<p class="alerta">Sem efeito: o cartão presente cobre a compra toda. Indica acima o valor em cartões.</p>` : ""}`;
      })}
      <div class="acoes">${p ? html`<button class="btn" data-acao="editar-perfil" data-id="${p.id}">Editar promoções e pagamentos</button>` : ""}</div>
      ${guardados.length > 1 ? html`<label class="campo"><span>Conjunto guardado</span><select data-muda="perfil" data-loja="${l.id}">
        ${guardados.map((y) => html`<option value="${y.id}" ${p?.id === y.id ? html`selected` : ""}>${y.nome}</option>`)}</select></label>` : ""}
      <h3>Cupões ativos</h3>
      ${cupoes.map((c) => {
        const expirado = c.validade && c.validade < hoje();
        return html`<div class="linha"><label class="visto"><input type="checkbox" role="switch" data-muda="cupao" data-id="${c.id}" ${c.ativo !== false && !expirado ? html`checked` : ""} ${expirado ? html`disabled` : ""}>
          <span>${descreverCupao(c)}<small>${[c.minimo_compra ? `mínimo ${euro(c.minimo_compra)}` : "", c.acumula ? "acumula" : "não acumula",
            expirado ? "expirado" : c.validade ? `até ${dataPt(c.validade)}` : ""].filter(Boolean).join(" · ")}</small></span></label>
          <button class="btn" data-acao="editar-cupao" data-id="${c.id}">Editar</button></div>`;
      })}
      <div class="acoes"><button class="btn" data-acao="novo-cupao" data-loja="${l.id}">+ Adicionar cupão</button></div>
      <h3>Regras da loja</h3>
      <p class="nota">Entrega ${euro(x.taxa_entrega)} · ${x.teto_compras == null ? "sem teto de compras" : `teto ${euro(x.teto_compras)} (${x.teto_rigido ? "obrigatório" : "só avisa"})`}</p>
      <div class="acoes"><button class="btn" data-acao="regras-loja" data-loja="${l.id}">Alterar</button></div></section>`;
  })}
  <section class="cartao"><h2>Como comparar</h2>
    <label class="campo"><span>A melhor loja é a que tem menor</span><select data-muda="criterio">
      ${[["com_combustivel", "Custo líquido com combustível"], ["sem_combustivel", "Custo líquido sem combustível"], ["caixa", "Valor de Caixa"]]
        .map(([v, t]) => html`<option value="${v}" ${def.criterio_comparacao === v ? html`selected` : ""}>${t}</option>`)}</select></label>
    <p class="nota">Só vale a pena ir a duas lojas se poupar pelo menos ${euro(def.poupanca_minima_dividir ?? 0)}.</p>
    <div class="acoes"><button class="btn" data-acao="poupanca-minima">Alterar mínimo</button></div></section>`;
}

const blocos = {
  a: (d = { modo: "percentagem", acumula_com_cupoes: true }) => [campo("Nome", "nome", d.nome),
    escolha("Tipo", "reduz_elegivel", [["false", "Meio de pagamento (cartão presente, vale)"], ["true", "Desconto imediato na caixa"]], String(!!d.reduz_elegivel),
      { ajuda: "O meio de pagamento baixa o que pagas, mas não o valor que conta para os bónus" }),
    html`<div class="lado">${escolha("Em", "modo", [["percentagem", "%"], ["valor", "€"]], d.modo)}${campo("Valor", "valor", d.valor, { tipo: "numero" })}</div>`,
    campo("Limite de saldo", "valor_maximo", d.valor_maximo, { tipo: "numero", sufixo: "€, só para %", ajuda: "Ex.: 200 se só tens 200€ em cartões ACP" }),
    visto("Acumula com cupões de toda a loja", "acumula_com_cupoes", d.acumula_com_cupoes !== false),
    visto("Exclusivo", "exclusivo", !!d.grupo_exclusivo, { ajuda: "Se houver vários exclusivos ligados, a app usa só o que poupa mais" })],
  b: (d = {}) => [campo("Nome", "nome", d.nome), campo("Cashback", "valor", d.valor, { tipo: "numero", sufixo: "%" }),
    escolha("Uso-o para", "aplica_a", [["loja", "Pagar na loja"], ["cartao_presente", "Comprar o cartão presente"], ["tudo", "Os dois"]], d.aplica_a ?? "tudo"),
    campo("Valor a pagar com ele", "valor_maximo", d.valor_maximo, { tipo: "numero", sufixo: "€, opcional", ajuda: "Se tiver limite: o resto conta como débito" })],
  c: (d = {}) => [campo("Nome", "nome", d.nome), campo("Saldo em cartão", "valor", d.valor, { tipo: "numero", sufixo: "%" }),
    campo("Máximo por cartão", "max_por_cartao", d.max_por_cartao, { tipo: "numero", sufixo: "€, opcional" }),
    visto("Acumula com cupões de toda a loja", "acumula_com_cupoes", d.acumula_com_cupoes !== false),
    visto("Exclusivo", "exclusivo", !!d.grupo_exclusivo, { ajuda: "Se houver vários exclusivos ligados, a app usa só o que poupa mais" })],
  p: (d = { repetir_a_cada_patamar: true }) => [campo("Nome", "nome", d.nome), campo("Por compras de", "limiar", d.limiar, { tipo: "numero", sufixo: "€" }),
    html`<div class="lado">${campo("Ganha em loja", "retorno_loja", d.retorno_loja, { tipo: "numero", sufixo: "€" })}
      ${campo("Ganha em combustível", "retorno_combustivel", d.retorno_combustivel, { tipo: "numero", sufixo: "€" })}</div>`,
    visto("Repete a cada patamar completo", "repetir_a_cada_patamar", d.repetir_a_cada_patamar),
    campo("Máximo por cartão", "max_por_cartao", d.max_por_cartao, { tipo: "numero", sufixo: "€, opcional", ajuda: "Total ganho por talão, loja + combustível" })],
};
const TITULOS = { a: "Pagamento e descontos imediatos", b: "Cashback do cartão de crédito", c: "Percentagem em cartão", p: "Bónus por patamar" };
const bloco = (k, d) => html`<fieldset class="bloco" data-bloco="${k}" data-original="${d ? JSON.stringify(d) : "{}"}">${blocos[k](d)}
  <button type="button" class="btn perigo" data-tira>Retirar</button></fieldset>`;

function formPerfil(p, lojaId) {
  const x = p ?? { nome: "", num_cartoes: 1, camada_a: [], camada_b: [], camada_c: { percentagens: [], patamares: [] } };
  abrirDialogo({
    titulo: `Descontos · ${loja(lojaId).nome}`,
    corpo: html`${campo("Nome deste conjunto", "perfil", x.nome)}
      ${campo("Número de cartões", "num_cartoes", x.num_cartoes, { tipo: "numero", ajuda: "Com 2 ou mais, as compras são divididas em talões" })}
      ${Object.keys(TITULOS).map((k) => html`<h3>${TITULOS[k]}</h3><div data-lista="${k}">${listaDe(x, k).map((d) => bloco(k, d))}</div>
        <button type="button" class="btn" data-junta="${k}">+ Adicionar</button>`)}
      ${p ? visto("Guardar como conjunto novo", "copia", false, { ajuda: "Para alternar depois entre conjuntos" }) : html`<input type="checkbox" name="copia" hidden>`}`,
    extra: p && p.id !== baseDe(lojaId) ? html`<button type="button" class="btn perigo" data-apagar>Apagar</button>` : "",
    aoAbrir: (form, d) => form.addEventListener("click", (ev) => {
      const k = ev.target.closest("[data-junta]")?.dataset.junta;
      if (k) form.querySelector(`[data-lista="${k}"]`).insertAdjacentHTML("beforeend", bloco(k));
      else if (ev.target.closest("[data-tira]")) ev.target.closest(".bloco").remove();
      else if (ev.target.closest("[data-apagar]") && confirm(`Apagar o conjunto "${p.nome}"?`)) {
        alterar((e) => {
          e.db.perfis = e.db.perfis.filter((y) => y.id !== p.id);
          if (e.db.definicoes.perfis_ativos[p.loja] === p.id) e.db.definicoes.perfis_ativos[p.loja] = baseDe(p.loja);
        });
        d.fechar();
      }
    }),
    guardar: (f) => {
      const nome = f.elements.perfil.value.trim();
      if (!nome) return "Dá um nome ao conjunto.";
      const num_cartoes = valorNumero(f, "num_cartoes", "Número de cartões", { obrigatorio: true, min: 1, max: 4 });
      if (!Number.isInteger(num_cartoes)) return "O número de cartões tem de ser inteiro.";
      const ler = (k) => [...f.querySelectorAll(`[data-bloco="${k}"]`)].map((b) => {
        const el = (n) => b.querySelector(`[name="${n}"]`);
        const num = (n, r, o) => valorNumero({ elements: { [n]: el(n) } }, n, `${TITULOS[k]} – ${r}`, o);
        const original = JSON.parse(b.dataset.original);
        const d = { ...original, id: original.id ?? uid(), nome: el("nome").value.trim() || TITULOS[k], ativo: original.ativo ?? true };
        if (k === "a") {
          d.modo = el("modo").value;
          d.reduz_elegivel = el("reduz_elegivel").value === "true";
          d.valor_maximo = d.modo === "percentagem" && !d.reduz_elegivel ? num("valor_maximo", "limite") : null;
        }
        if (k !== "p") d.valor = num("valor", "valor", { obrigatorio: true, max: d.modo === "valor" ? Infinity : 100 });
        if (k === "b") { d.aplica_a = el("aplica_a").value; d.valor_maximo = num("valor_maximo", "valor a pagar", { min: 0.01 }); }
        if (k === "a" || k === "c") {
          d.acumula_com_cupoes = el("acumula_com_cupoes").checked;
          if (el("exclusivo").checked) d.grupo_exclusivo = "exclusivos"; else delete d.grupo_exclusivo;
        }
        if (k === "c" || k === "p") d.max_por_cartao = num("max_por_cartao", "máximo");
        if (k === "p") {
          d.limiar = num("limiar", "compras de", { obrigatorio: true, min: 0.01 });
          d.retorno_loja = num("retorno_loja", "ganha em loja") ?? 0;
          d.retorno_combustivel = num("retorno_combustivel", "ganha em combustível") ?? 0;
          d.repetir_a_cada_patamar = el("repetir_a_cada_patamar").checked;
        }
        return d;
      });
      const dados = { nome, num_cartoes, camada_a: ler("a"), camada_b: ler("b"), camada_c: { percentagens: ler("c"), patamares: ler("p") } };
      alterar((e) => {
        let alvo = p && !f.elements.copia.checked && e.db.perfis.find((y) => y.id === p.id);
        if (!alvo) {
          alvo = { id: novoId(nome, e.db.perfis.map((y) => y.id)), loja: lojaId };
          e.db.perfis.push(alvo);
        }
        Object.assign(alvo, dados);
        e.db.definicoes.perfis_ativos[lojaId] = alvo.id;
      });
      toast("Descontos guardados");
    },
  });
}

function formCupao(c, lojaId) {
  const x = c ?? { ambito: "loja_inteira", tipo: "percentagem_cartao", acumula: false };
  const alvo = x.ambito === "produto_especifico" ? x.alvo : {};
  abrirDialogo({
    titulo: `${c ? "Editar" : "Novo"} cupão · ${loja(lojaId).nome}`,
    corpo: html`${c ? "" : html`<label class="campo"><span>Colar o texto do cupão <small>(opcional)</small></span><textarea name="texto" rows="2" placeholder="Ex.: 5€ em cartão em compras ≥ 30€, até 15/01"></textarea>
        <small>Preenche os campos abaixo. Confirma sempre antes de guardar.</small></label>`}
      <div class="lado">${campo("Valor", "valor", x.valor, { tipo: "numero" })}${escolha("Tipo", "tipo", TIPOS, x.tipo)}</div>
      ${escolha("Aplica-se a", "ambito", [["loja_inteira", "Toda a loja"], ["categoria", "Uma categoria"], ["produto_especifico", "Um produto ou marca"]], x.ambito)}
      ${escolha("Categoria", "categoria", categorias().map((k) => [k.id, k.nome]), x.ambito === "categoria" ? x.alvo : "", { se: "ambito=categoria" })}
      ${escolha("Produto", "produto", [["", "Qualquer produto da marca"], ...estado.db.produtos.map((p) => [p.id, p.nome])], alvo?.produto_id, { se: "ambito=produto_especifico" })}
      ${campo("Marca", "marca", alvo?.marca ?? "", { se: "ambito=produto_especifico" })}
      ${campo("Compra mínima", "minimo_compra", x.minimo_compra || "", { tipo: "numero", sufixo: "€, opcional" })}
      ${campo("Válido até", "validade", x.validade ?? "", { tipo: "date" })}
      ${visto("Acumula com outros cupões", "acumula", x.acumula, { ajuda: "Se não, a app escolhe sozinha o que poupa mais" })}`,
    extra: c ? html`<button type="button" class="btn perigo" data-apagar>Apagar</button>` : "",
    aoAbrir: (form, d) => {
      form.elements.texto?.addEventListener("input", (ev) => {
        const r = lerCupao(ev.target.value, categorias(), hoje());
        const por = { ...r, categoria: r.ambito === "categoria" ? r.alvo : undefined };
        for (const n of ["valor", "tipo", "ambito", "categoria", "minimo_compra", "validade"]) {
          if (por[n] != null) form.elements[n].value = typeof por[n] === "number" ? numero(por[n]) : por[n];
        }
        d.atualizar();
      });
      form.querySelector("[data-apagar]")?.addEventListener("click", () => {
        alterar((e) => { e.db.cupoes = e.db.cupoes.filter((y) => y.id !== c.id); });
        d.fechar();
      });
    },
    guardar: (f) => {
      const g = (n) => f.elements[n].value.trim();
      const ambito = g("ambito");
      const alvoNovo = ambito === "categoria" ? g("categoria") : ambito === "produto_especifico"
        ? { ...(g("produto") && { produto_id: g("produto") }), ...(g("marca") && { marca: g("marca") }) } : null;
      if (ambito === "produto_especifico" && !Object.keys(alvoNovo).length) return "Escolhe um produto ou escreve uma marca.";
      const novo = { ...c, id: c?.id ?? uid(), loja: lojaId, ambito, alvo: alvoNovo, tipo: g("tipo"),
        valor: valorNumero(f, "valor", "Valor", { obrigatorio: true, min: 0.01, max: g("tipo").startsWith("percentagem") ? 100 : Infinity }),
        minimo_compra: valorNumero(f, "minimo_compra", "Compra mínima") ?? 0,
        acumula: f.elements.acumula.checked, validade: g("validade") || null, ativo: c?.ativo ?? true };
      alterar((e) => {
        const i = e.db.cupoes.findIndex((y) => y.id === novo.id);
        if (i >= 0) e.db.cupoes[i] = novo; else e.db.cupoes.push(novo);
      });
      toast("Cupão guardado");
    },
  });
}

export const acoes = {
  "editar-perfil": (el) => { const p = estado.db.perfis.find((x) => x.id === el.dataset.id); formPerfil(p, p.loja); },
  "novo-cupao": (el) => formCupao(null, el.dataset.loja),
  "editar-cupao": (el) => { const c = estado.db.cupoes.find((x) => x.id === el.dataset.id); formCupao(c, c.loja); },
  "regras-loja": (el) => {
    const id = el.dataset.loja;
    const x = estado.db.definicoes.lojas[id];
    abrirDialogo({
      titulo: loja(id).nome,
      corpo: html`${campo("Taxa de entrega", "taxa", x.taxa_entrega || "", { tipo: "numero", sufixo: "€", ajuda: "Vazio para loja física ou recolha" })}
        ${campo("Teto de compras", "teto", x.teto_compras, { tipo: "numero", sufixo: "€, opcional", ajuda: "Ex.: 200 para aproveitar o 15/15 com 2 cartões" })}
        ${visto("Nunca passar do teto", "rigido", x.teto_rigido, { ajuda: "Desligado: avisa, mas mantém os artigos nesta loja se continuar mais barato" })}`,
      guardar: (f) => {
        const novo = { taxa_entrega: valorNumero(f, "taxa", "Taxa de entrega") ?? 0, teto_compras: valorNumero(f, "teto", "Teto de compras", { min: 0.01 }), teto_rigido: f.elements.rigido.checked };
        alterar((e) => Object.assign(e.db.definicoes.lojas[id], novo));
      },
    });
  },
  "poupanca-minima": () => abrirDialogo({
    titulo: "Ir a duas lojas",
    corpo: campo("Poupança mínima", "minimo", estado.db.definicoes.poupanca_minima_dividir, { tipo: "numero", sufixo: "€" }),
    guardar: (f) => { const v = valorNumero(f, "minimo", "Poupança mínima") ?? 0; alterar((e) => { e.db.definicoes.poupanca_minima_dividir = v; }); },
  }),
};
export const mudancas = {
  perfil: (el) => alterar((e) => { e.db.definicoes.perfis_ativos[el.dataset.loja] = el.value; }),
  camada: (el) => alterar((e) => {
    listaDe(e.db.perfis.find((p) => p.id === el.dataset.perfil), el.dataset.c)[el.dataset.i].ativo = el.checked;
  }),
  "num-cartoes": (el) => alterar((e) => { e.db.perfis.find((p) => p.id === el.dataset.perfil).num_cartoes = Number(el.value); }),
  cashback: (el) => alterar((e) => {
    const b = e.db.perfis.find((p) => p.id === el.dataset.perfil).camada_b[el.dataset.i];
    b.ativo = !!el.value;
    if (el.value) b.aplica_a = el.value;
  }),
  limite: (el) => {
    const n = lerNumero(el.value);
    const valido = n === null || n > 0;
    if (!valido) toast("Escreve um valor maior do que zero, ou deixa vazio");
    alterar((e) => { if (valido) listaDe(e.db.perfis.find((p) => p.id === el.dataset.perfil), el.dataset.c)[el.dataset.i].valor_maximo = n; });
  },
  cupao: (el) => alterar((e) => { e.db.cupoes.find((c) => c.id === el.dataset.id).ativo = el.checked; }),
  criterio: (el) => alterar((e) => { e.db.definicoes.criterio_comparacao = el.value; }),
};
