import { html, euro, numero, dataPt, hoje, novoId, uid, urlSegura } from "../util.js";
import { estado, alterar, categorias, produto, loja, novoItem, gravarOferta, apagarProduto, mudarVariantes } from "../estado.js";
import { abrirDialogo, campo, escolha, visto, valorNumero, toast } from "../dialogos.js";

export const titulo = "Catálogo";
const CAMPOS = { kg: ["peso_kg"], L: ["volume_l"], dose: ["doses", "volume_l"], rolo: ["rolos"], un: ["unidades"] };
const ROTULO = { peso_kg: ["Peso", "kg"], peso_escorrido_kg: ["Peso escorrido", "kg"], volume_l: ["Volume", "L"],
  doses: ["Doses", "lavagens"], rolos: ["Rolos", "por embalagem"], unidades: ["Unidades", "por embalagem"] };
const camposEmbalagem = (p) => [...CAMPOS[p.metrica], ...(p.usa_peso_escorrido ? ["peso_escorrido_kg"] : [])];
const textoEmbalagem = (o) => (o.a_peso ? "vendido ao peso" : Object.entries(o.embalagem ?? {})
  .map(([k, v]) => `${numero(v)} ${{ peso_kg: "kg", peso_escorrido_kg: "kg escorrido", volume_l: "L" }[k] ?? k}`).join(" · "));

export function desenhar(ui) {
  const p = ui.produto && produto(ui.produto);
  return p ? ficha(p) : html`
    <div class="barra"><button class="btn principal" data-acao="criar-produto">+ Novo produto</button>
      <button class="btn" data-acao="gerir-categorias">Categorias</button></div>
    ${categorias().map((c) => html`<details class="grupo" data-det="cat-${c.id}" ${ui.abertos.has(`cat-${c.id}`) ? html`open` : ""}>
      <summary><span>${c.nome}</span><small>${estado.db.produtos.filter((x) => x.categoria === c.id).length}</small></summary>
      <ul>${estado.db.produtos.filter((x) => x.categoria === c.id).map((x) => {
        const n = estado.db.ofertas.filter((o) => o.produto_id === x.id).length;
        return html`<li><button class="linha" data-acao="abrir-produto" data-id="${x.id}">
          <span>${x.enchimento_patamar ? "★ " : ""}${x.nome}</span><small>${n ? `${n} ${n === 1 ? "preço" : "preços"}` : "sem preços"}</small></button></li>`;
      })}</ul></details>`)}`;
}

function ficha(p) {
  const etiquetas = [p.excluido_campanha && "Não conta para campanhas", p.enchimento_patamar && "Enchimento de patamar",
    p.permite_congelar && "Dá para congelar", p.usa_peso_escorrido && "Peso escorrido"].filter(Boolean);
  const historico = estado.db.historico.filter((h) => h.produto_id === p.id).sort((a, b) => (a.data < b.data ? 1 : -1));
  return html`
    <div class="barra"><button class="btn" data-acao="fechar-produto">‹ Catálogo</button>
      <button class="btn" data-acao="editar-produto" data-id="${p.id}">Editar</button></div>
    <h2>${p.nome}</h2>
    <p class="nota">Comparado por €/${p.metrica}${etiquetas.map((t) => ` · ${t}`)}</p>
    ${estado.db.lojas.map((l) => {
      const ofertas = estado.db.ofertas.filter((o) => o.produto_id === p.id && o.loja === l.id);
      const links = p.links?.[l.id] ?? {};
      return html`<section class="cartao"><h3 class="loja ${l.id}">${l.nome}</h3>
        <ul>${ofertas.map((o) => html`<li><button class="linha" data-acao="editar-preco" data-id="${o.id}">
          <span>${o.marca || o.nome || "Sem marca"}${o.variante ? ` · ${o.variante}` : ""}
            <small>${textoEmbalagem(o)} · ${dataPt(o.data)}${o.esgotado ? " · esgotado" : ""}</small></span>
          <b>${euro(o.preco_imediato ?? o.preco_normal)}${o.preco_imediato != null ? html` <s>${euro(o.preco_normal)}</s>` : ""}
            ${o.retorno_cartao ? html`<small>+${euro(o.retorno_cartao)} em cartão</small>` : ""}</b></button></li>`)}</ul>
        <div class="acoes"><button class="btn" data-acao="novo-preco" data-id="${p.id}" data-loja="${l.id}">+ Preço</button>
          ${[["favorito", "Abrir favorito"], ["pesquisa", "Pesquisar no site"]].map(([k, t]) => (urlSegura(links[k])
            ? html`<a class="btn" href="${links[k]}" target="_blank" rel="noopener noreferrer">${t}</a>` : ""))}</div></section>`;
    })}
    ${historico.length ? html`<details class="grupo"><summary><span>Histórico de preços</span><small>${historico.length}</small></summary>
      <ul>${historico.slice(0, 100).map((h) => html`<li class="linha"><span>${loja(h.loja)?.nome}${h.variante ? ` · ${h.variante}` : ""}${h.marca ? ` · ${h.marca}` : ""}
        <small>${dataPt(h.data)}</small></span><b>${euro(h.preco_imediato ?? h.preco_normal)}</b></li>`)}</ul></details>` : ""}`;
}

export function formProduto(p, { nome = "", juntarALista = false } = {}) {
  const x = p ?? { nome, categoria: categorias()[0]?.id, metrica: "kg", quantidade_padrao: 1, variantes: [] };
  abrirDialogo({
    titulo: p ? "Editar produto" : "Novo produto",
    corpo: html`
      ${campo("Nome", "nome", x.nome)}
      ${escolha("Categoria", "categoria", categorias().map((c) => [c.id, c.nome]), x.categoria)}
      ${escolha("Comparar por", "metrica", [["kg", "€/kg"], ["L", "€/L"], ["dose", "€/dose (detergentes)"], ["rolo", "€/rolo"], ["un", "€/unidade"]], x.metrica)}
      ${campo("Quantidade habitual", "quantidade", x.quantidade_padrao, { tipo: "numero", ajuda: "Na unidade escolhida acima, ex.: 2 (kg) ou 40 (doses)" })}
      ${campo("Doses por litro", "doses_por_litro", x.doses_por_litro, { tipo: "numero", se: "metrica=dose", ajuda: "Opcional: usado quando o site não indica as doses" })}
      <label class="campo"><span>Variantes</span><textarea name="variantes" rows="3">${x.variantes.join("\n")}</textarea><small>Uma por linha, ex.: M, L, XL</small></label>
      ${visto("Usar peso escorrido", "usa_peso_escorrido", x.usa_peso_escorrido, { se: "metrica=kg", ajuda: "Conservas e congelados" })}
      ${visto("Excluído das campanhas", "excluido_campanha", x.excluido_campanha, { ajuda: "Paga-se, mas não conta para os mínimos do talão" })}
      ${visto("★ Bom para completar um patamar", "enchimento_patamar", x.enchimento_patamar)}
      ${visto("Dá para congelar", "permite_congelar", x.permite_congelar)}
      <details><summary>Links nos sites</summary>${estado.db.lojas.map((l) => html`<h3 class="loja ${l.id}">${l.nome}</h3>
        ${campo("Produto favorito", `fav-${l.id}`, x.links?.[l.id]?.favorito ?? "", { tipo: "url" })}
        ${campo("Pesquisa por preço mais baixo", `pes-${l.id}`, x.links?.[l.id]?.pesquisa ?? "", { tipo: "url" })}`)}</details>`,
    extra: p ? html`<button type="button" class="btn perigo" data-apagar>Apagar</button>` : "",
    aoAbrir: (form, d) => form.querySelector("[data-apagar]")?.addEventListener("click", () => {
      if (!confirm(`Apagar "${p.nome}" e todos os seus preços?`)) return;
      alterar((e) => apagarProduto(e, p.id));
      d.fechar();
    }),
    guardar: (f) => {
      const g = (n) => f.elements[n].value.trim();
      if (!g("nome")) return "Dá um nome ao produto.";
      const variantes = [...new Set(g("variantes").split("\n").map((v) => v.trim()).filter(Boolean))];
      const links = {};
      for (const l of estado.db.lojas) {
        const par = { favorito: g(`fav-${l.id}`) || null, pesquisa: g(`pes-${l.id}`) || null };
        for (const u of Object.values(par)) if (u && !urlSegura(u)) return "Os links têm de começar por https://";
        if (par.favorito || par.pesquisa) links[l.id] = par;
      }
      const dados = { nome: g("nome"), categoria: g("categoria"), metrica: g("metrica"),
        quantidade_padrao: valorNumero(f, "quantidade", "Quantidade habitual", { obrigatorio: true, min: 0.001 }),
        usa_peso_escorrido: g("metrica") === "kg" && f.elements.usa_peso_escorrido.checked,
        excluido_campanha: f.elements.excluido_campanha.checked, enchimento_patamar: f.elements.enchimento_patamar.checked,
        permite_congelar: f.elements.permite_congelar.checked, links };
      if (dados.metrica === "dose") dados.doses_por_litro = valorNumero(f, "doses_por_litro", "Doses por litro", { min: 0.1 });
      const orfaos = p ? estado.db.ofertas.filter((o) => o.produto_id === p.id && o.variante && !variantes.includes(o.variante) && variantes.length).length : 0;
      if (orfaos && !confirm(`Vais retirar variantes com ${orfaos} preço(s) guardado(s). Continuar?`)) return "Nada foi alterado.";
      alterar((e) => {
        let alvo = p && produto(p.id, e);
        if (!alvo) {
          alvo = { id: novoId(dados.nome, e.db.produtos.map((y) => y.id)), variantes: [], variante_padrao: null };
          e.db.produtos.push(alvo);
        }
        if (alvo.metrica && alvo.metrica !== dados.metrica) {
          for (const i of e.lista) if (i.produto_id === alvo.id && i.unidade !== "emb") Object.assign(i, { unidade: dados.metrica, quantidade: dados.quantidade_padrao });
        }
        Object.assign(alvo, dados);
        mudarVariantes(e, alvo, variantes);
        if (juntarALista) e.lista.push(novoItem(alvo));
      });
      toast(p ? "Produto atualizado" : "Produto criado");
    },
  });
}

/** Introdução manual de um preço. */
export function formPreco(p, lojaId, o = null) {
  const x = o ?? { variante: p.variante_padrao, retorno_cartao: 0, embalagem: {}, data: hoje() };
  const promo = x.promocao_quantidade;
  abrirDialogo({
    titulo: `${p.nome} · ${loja(lojaId).nome}`,
    corpo: html`
      ${p.variantes.length ? escolha("Variante", "variante", p.variantes.map((v) => [v, v]), x.variante) : ""}
      ${campo("Marca", "marca", x.marca)}
      <div class="lado">${campo("Preço normal", "preco_normal", x.preco_normal, { tipo: "numero", sufixo: "€" })}
      ${campo("Preço com desconto", "preco_imediato", x.preco_imediato, { tipo: "numero", sufixo: "€, se houver" })}</div>
      ${campo("Retorno em cartão", "retorno_cartao", x.retorno_cartao || "", { tipo: "numero", sufixo: "€ por embalagem" })}
      ${p.metrica === "kg" ? visto("Vendido ao peso", "a_peso", x.a_peso, { ajuda: "O preço indicado é por kg" }) : html`<input type="checkbox" name="a_peso" hidden>`}
      <div class="lado" data-se="a_peso=false">${camposEmbalagem(p).map((k) => campo(ROTULO[k][0], k, x.embalagem?.[k], { tipo: "numero", sufixo: ROTULO[k][1] }))}</div>
      ${escolha("Promoção de quantidade", "promo", [["", "Nenhuma"], ["leve_pague", "Leve X Pague Y"], ["n_unidade", "N.ª unidade com desconto"]], promo?.tipo)}
      <div class="lado" data-se="promo=leve_pague">${campo("Leve", "leve", promo?.leve, { tipo: "numero" })}${campo("Pague", "pague", promo?.pague, { tipo: "numero" })}</div>
      <div class="lado" data-se="promo=n_unidade">${campo("Unidade n.º", "n", promo?.n ?? 2, { tipo: "numero" })}${campo("Desconto", "desconto_pct", promo?.desconto_pct, { tipo: "numero", sufixo: "%" })}</div>
      ${campo("Data do preço", "data", o ? x.data : hoje(), { tipo: "date" })}
      ${visto("Esgotado", "esgotado", x.esgotado)}`,
    extra: o ? html`<button type="button" class="btn perigo" data-apagar>Apagar</button>` : "",
    aoAbrir: (form, d) => form.querySelector("[data-apagar]")?.addEventListener("click", () => {
      if (!confirm("Apagar este preço? O histórico mantém-se.")) return;
      alterar((e) => { e.db.ofertas = e.db.ofertas.filter((y) => y.id !== o.id); });
      d.fechar();
    }),
    guardar: (f) => {
      const a_peso = f.elements.a_peso.checked;
      const normal = valorNumero(f, "preco_normal", "Preço normal", { obrigatorio: true, min: 0.01 });
      const imediato = valorNumero(f, "preco_imediato", "Preço com desconto", { min: 0.01 });
      if (imediato != null && imediato > normal) return "O preço com desconto é maior do que o preço normal.";
      const embalagem = a_peso ? { peso_kg: 1 } : {};
      if (!a_peso) for (const k of camposEmbalagem(p)) {
        const v = valorNumero(f, k, ROTULO[k][0], { min: 0.001 });
        if (v) embalagem[k] = v;
      }
      if (embalagem.peso_escorrido_kg > embalagem.peso_kg) return "O peso escorrido é maior do que o peso total.";
      if (!Object.keys(embalagem).length) return `Falta indicar: ${camposEmbalagem(p).map((k) => ROTULO[k][0].toLowerCase()).join(" ou ")}.`;
      const inteiro = (n, r) => {
        const v = valorNumero(f, n, r, { obrigatorio: true, min: 1 });
        if (!Number.isInteger(v)) throw new Error(`${r} tem de ser um número inteiro.`);
        return v;
      };
      const tipo = f.elements.promo.value;
      let promocao_quantidade = null;
      if (tipo === "leve_pague") {
        promocao_quantidade = { tipo, leve: inteiro("leve", "Leve"), pague: inteiro("pague", "Pague") };
        if (promocao_quantidade.leve <= promocao_quantidade.pague) return "“Leve” tem de ser maior do que “Pague”.";
      } else if (tipo) {
        promocao_quantidade = { tipo, n: inteiro("n", "Unidade n.º"), desconto_pct: valorNumero(f, "desconto_pct", "Desconto", { obrigatorio: true, min: 1, max: 100 }) };
        if (promocao_quantidade.n < 2) return "A unidade com desconto tem de ser a 2.ª ou seguinte.";
      }
      const marca = f.elements.marca.value.trim();
      alterar((e) => gravarOferta(e, { ...o, id: o?.id ?? uid(), loja: lojaId, produto_id: p.id,
        variante: f.elements.variante?.value ?? null, marca, nome: o?.nome ?? "", data: f.elements.data.value || hoje(),
        preco_normal: normal, preco_imediato: imediato === normal ? null : imediato,
        retorno_cartao: valorNumero(f, "retorno_cartao", "Retorno em cartão") ?? 0,
        embalagem, promocao_quantidade, a_peso, esgotado: f.elements.esgotado.checked, patrocinado: false }));
      toast("Preço guardado");
    },
  });
}

function gerirCategorias() {
  const linha = (c) => html`<div class="linha-form" data-id="${c.id ?? ""}"><input aria-label="Nome da categoria" value="${c.nome}">
    <button type="button" class="btn redondo" data-sobe aria-label="Subir">↑</button>
    <button type="button" class="btn redondo" data-tira aria-label="Apagar">×</button></div>`;
  abrirDialogo({
    titulo: "Categorias",
    corpo: html`<p class="nota">A ordem é a dos corredores na loja.</p><div data-linhas>${categorias().map(linha)}</div>
      <button type="button" class="btn" data-mais>+ Categoria</button>`,
    aoAbrir: (form, d) => form.addEventListener("click", (ev) => {
      const l = ev.target.closest(".linha-form");
      if (ev.target.closest("[data-mais]")) form.querySelector("[data-linhas]").insertAdjacentHTML("beforeend", linha({ nome: "" }));
      else if (ev.target.closest("[data-sobe]")) l.previousElementSibling?.before(l);
      else if (ev.target.closest("[data-tira]")) {
        if (estado.db.produtos.some((p) => p.categoria === l.dataset.id)) d.erro("Essa categoria ainda tem produtos. Muda-os primeiro.");
        else l.remove();
      }
    }),
    guardar: (f) => {
      const novas = [...f.querySelectorAll(".linha-form")].map((l) => ({ id: l.dataset.id, nome: l.querySelector("input").value.trim() }));
      if (!novas.length || novas.some((c) => !c.nome)) return "Todas as categorias precisam de um nome.";
      const ids = novas.map((c) => c.id).filter(Boolean);
      for (const c of novas) if (!c.id) { c.id = novoId(c.nome, ids); ids.push(c.id); }
      alterar((e) => {
        e.db.categorias = novas.map((c, i) => ({ ...c, corredor: i + 1 }));
        e.db.cupoes = e.db.cupoes.filter((c) => c.ambito !== "categoria" || ids.includes(c.alvo));
      });
    },
  });
}

export const acoes = {
  "criar-produto": () => formProduto(null),
  "gerir-categorias": gerirCategorias,
  "abrir-produto": (el, ui) => ui.ir("catalogo", { produto: el.dataset.id }),
  "fechar-produto": (_, ui) => ui.ir("catalogo", { produto: null }),
  "editar-produto": (el) => formProduto(produto(el.dataset.id)),
  "novo-preco": (el) => formPreco(produto(el.dataset.id), el.dataset.loja),
  "editar-preco": (el) => {
    const o = estado.db.ofertas.find((x) => x.id === el.dataset.id);
    formPreco(produto(o.produto_id), o.loja, o);
  },
};
