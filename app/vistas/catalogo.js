import { html, descricao, emGrande, euro, numero, dataPt, hoje, novoId, uid, urlSegura, semAcentos } from "../util.js";
import { estado, alterar, categorias, produto, loja, novoItem, gravarOferta, apagarProduto, mudarVariantes } from "../estado.js";
import { abrirDialogo, campo, escolha, visto, valorNumero, toast } from "../dialogos.js";
import { imagem, linhaGuardada, reduzirFoto } from "../imagem.js";
import { imagemSegura, ofertas, ofertasDoProduto, propriasProntas } from "../precos.js";
import { eProprio, unidadeValida } from "../../motor/index.js";
import { adivinharProduto } from "../leitura.js";
import { etiquetaOnde } from "./onde.js";
import { corredores } from "./corredores.js";
import { codigosDoProduto } from "./confirmar-codigo.js";
import { filtrarComLojas } from "./juntar-codigo.js";

export const titulo = "Catálogo";
const PRINCIPAIS = { kg: ["peso_kg"], L: ["volume_l"], dose: ["doses", "volume_l"], rolo: ["rolos"], m: ["metros"], un: ["unidades"] };
const ROTULO = { peso_kg: ["Peso", "kg"], peso_escorrido_kg: ["Peso escorrido", "kg"], volume_l: ["Volume", "L"],
  doses: ["Doses", "lavagens"], rolos: ["Rolos", "por embalagem"], metros: ["Metros", "m"], unidades: ["Unidades", "por embalagem"] };
const camposPrincipais = (p) => [...PRINCIPAIS[p.metrica], ...(p.usa_peso_escorrido ? ["peso_escorrido_kg"] : [])];
const outrosCampos = (p) => Object.keys(ROTULO).filter((k) => !camposPrincipais(p).includes(k));
const textoEmbalagem = (o) => (o.a_peso ? "vendido ao peso" : Object.entries(o.embalagem ?? {})
  .map(([k, v]) => `${numero(v)} ${{ peso_kg: "kg", peso_escorrido_kg: "kg escorrido", volume_l: "L" }[k] ?? k}`).join(" · "));

const feitas = new WeakMap();
export function desenhar(ui) {
  const p = ui.produto && produto(ui.produto);
  return p ? ficha(p) : html`
    <div class="barra"><button class="btn principal" data-acao="codigo-catalogo">Confirmar códigos de barras</button>
      <button class="btn" data-acao="criar-produto">+ Novo produto</button>
      <button class="btn" data-acao="gerir-categorias">Categorias</button></div>
    <span class="com-x"><input type="search" id="pesquisa" placeholder="Procurar produto" aria-label="Procurar produto" value="${ui.pesquisa}"><button type="button" class="limpar" data-limpar aria-label="Apagar o que escrevi">✕</button></span>
    ${corredores(ui, { nota: (ps) => ps.length, linha: (x) => {
        const precos = ofertasDoProduto(x.id);
        const lojas = estado.db.lojas.filter((l) => precos.some((o) => o.loja === l.id));
        return linhaGuardada(feitas, x, `${precos.length}|${lojas.map((l) => l.id + l.nome)}`, () => html`<li data-nome="${semAcentos(`${x.nome} ${x.variantes.join(" ")}`)}"><button class="linha" data-acao="abrir-produto" data-id="${x.id}">
          ${imagem(x)}<span>${x.nome}<small>${precos.length ? `${precos.length} ${precos.length === 1 ? "preço" : "preços"}` : "Sem preços"}</small></span>
          <span class="pontos">${lojas.map((l) => html`<i class="loja ${l.id}" title="${l.nome}"></i>`)}</span></button></li>`);
    } })}
    <section class="cartao" id="das-lojas" aria-live="polite" hidden></section>
    <div class="vazio" id="sem-resultados" hidden><p>Ainda não tens nenhum produto com esse nome.</p><button class="btn principal" data-acao="criar-produto">+ Criar</button></div>`;
}
export const depois = (raiz, ui) => { if (!ui.produto) filtrarComLojas(raiz, ui); };

/** Produtos criados pela pessoa: os preços vêm dos artigos com o mesmo nome. */
function notaProprio(p) {
  const n = ofertas().filter((o) => o.produto_id === p.id && o.por_nome).length;
  return html`<p class="nota">${n ? "Os preços vêm sozinhos dos artigos com este nome. Se algum não for o que compras, toca em “Não é este”."
    : propriasProntas() ? "Não encontrei artigos com este nome. Edita o nome e usa o que aparece no site, como “iogurte grego”." : "A procurar artigos com este nome…"}
    ${p.artigos_fora?.length ? html`<button class="btn" data-acao="repor-artigos" data-id="${p.id}">Repor ${p.artigos_fora.length === 1 ? "o que tiraste" : `os ${p.artigos_fora.length} que tiraste`}</button>` : ""}</p>`;
}

function ficha(p) {
  const etiquetas = [p.excluido_campanha && "Não conta para campanhas", p.enchimento_patamar && "Enchimento de patamar",
    p.permite_congelar && "Dá para congelar", p.usa_peso_escorrido && "Peso escorrido"].filter(Boolean);
  const historico = estado.db.historico.filter((h) => h.produto_id === p.id).sort((a, b) => (a.data < b.data ? 1 : -1));
  return html`
    <div class="barra"><button class="btn" data-acao="fechar-produto">‹ Catálogo</button>
      <button class="btn" data-acao="editar-produto" data-id="${p.id}">Editar</button></div>
    <h2>${p.nome}</h2>
    <p class="nota">Comparado por kg, litro, dose, rolo e unidade, conforme o que cada embalagem indicar${etiquetas.map((t) => ` · ${t}`)}</p>
    <div class="acoes"><button class="btn" data-acao="onde" data-id="${p.id}">${etiquetaOnde(p) || "Onde compras? Qualquer loja"}</button>
      ${p.espera && !p.espera.comprado ? html`<button class="btn" data-acao="espera-editar" data-id="${p.id}">À espera de promoção</button>`
        : html`<button class="btn" data-acao="esperar" data-id="${p.id}">Esperar por promoção</button>`}</div>
    ${eProprio(p) ? notaProprio(p) : ""}
    ${codigosDoProduto(p)}
    ${estado.db.lojas.map((l) => {
      const precos = ofertas().filter((o) => o.produto_id === p.id && o.loja === l.id);
      const links = p.links?.[l.id] ?? {};
      return html`<section class="cartao"><h3 class="loja ${l.id}">${l.nome}</h3>
        <ul>${precos.map((o) => html`<li>${o.automatico && urlSegura(o.url) ? html`<a class="linha" href="${o.url}" target="_blank" rel="noopener noreferrer">` : html`<button class="linha" data-acao="editar-preco" data-id="${o.id}">`}
          ${imagemSegura(o.imagem) ? html`<img class="mini" src="${imagemSegura(o.imagem)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ""}<span>${descricao(o) || "Sem marca"}${o.variante ? ` · ${o.variante}` : ""}
            <small>${textoEmbalagem(o)} · ${dataPt(o.data)}${o.esgotado ? " · esgotado" : ""}</small></span>
          <b>${euro(o.preco_imediato ?? o.preco_normal)}${o.preco_imediato != null ? html` <s>${euro(o.preco_normal)}</s>` : ""}
            ${o.retorno_cartao ? html`<small>+${euro(o.retorno_cartao)} em cartão</small>` : ""}</b>${o.automatico && urlSegura(o.url) ? html`</a>` : html`</button>`}${o.por_nome ? html`<button class="btn" data-acao="nao-e-este" data-id="${p.id}" data-a="${o.loja}|${o.id.slice(6 + o.loja.length, -p.id.length - 1)}" aria-label="${o.nome} não é ${p.nome}">Não é este</button>` : ""}</li>`)}</ul>
        <div class="acoes"><button class="btn" data-acao="novo-preco" data-id="${p.id}" data-loja="${l.id}">+ Preço</button>
          ${[["favorito", "Abrir favorito"], ["pesquisa", "Pesquisar no site"]].map(([k, t]) => (urlSegura(links[k])
            ? html`<a class="btn" href="${links[k]}" target="_blank" rel="noopener noreferrer">${t}</a>` : ""))}</div></section>`;
    })}
    ${historico.length ? html`<details class="grupo"><summary><span>Histórico de preços</span><small>${historico.length}</small></summary>
      <ul>${historico.slice(0, 100).map((h) => html`<li class="linha"><span>${loja(h.loja)?.nome}${h.variante ? ` · ${h.variante}` : ""}${h.marca ? ` · ${h.marca}` : ""}
        <small>${dataPt(h.data)}</small></span><b>${euro(h.preco_imediato ?? h.preco_normal)}</b></li>`)}</ul></details>` : ""}`;
}

export function formProduto(p, { nome = "", juntarALista = false } = {}) {
  const x = p ?? { nome, ...adivinharProduto(nome, categorias()), variantes: [] };
  x.quantidade_padrao ??= x.quantidade;
  let foto = x.foto ?? null;
  abrirDialogo({
    titulo: p ? "Editar produto" : "Novo produto",
    corpo: html`
      ${campo("Nome", "nome", x.nome, { ajuda: p ? "" : "Só precisas do nome: o resto fica preenchido e podes corrigir" })}
      <div class="lado">${campo("Costumas comprar", "quantidade", x.quantidade_padrao, { tipo: "numero" })}
        ${escolha("Em", "metrica", [["kg", "kg"], ["g", "g"], ["L", "litros"], ["ml", "ml"], ["dose", "doses"], ["rolo", "rolos"], ["m", "metros"], ["un", "unidades"]], x.metrica)}</div>
      ${escolha("Corredor", "categoria", categorias().map((c) => [c.id, c.nome]), x.categoria)}
      <div class="foto"><span data-foto>${imagem(x)}</span><label class="btn">Escolher imagem<input class="escondido" type="file" accept="image/*" data-ficheiro></label>
        <button type="button" class="btn" data-sem-foto ${x.foto ? "" : html`hidden`}>Retirar</button></div>
      <p class="nota">A app compara sempre por kg, litro, dose, rolo e unidade, com tudo o que a embalagem indicar.</p>
      <details><summary>Mais opções</summary><div class="corpo-extra">
      ${campo("Variantes", "variantes", x.variantes.join(", "), { ajuda: "Separadas por vírgulas, ex.: M, L, XL" })}
      ${campo("Doses por litro", "doses_por_litro", x.doses_por_litro, { tipo: "numero", se: "metrica=dose", ajuda: "Usado quando a embalagem não indica as doses" })}
      ${visto("Usar peso escorrido", "usa_peso_escorrido", x.usa_peso_escorrido, { se: "metrica=kg|g", ajuda: "Conservas e congelados" })}
      ${visto("Excluído das campanhas", "excluido_campanha", x.excluido_campanha, { ajuda: "Paga-se, mas não conta para os mínimos do talão" })}
      ${visto("Bom para completar um patamar", "enchimento_patamar", x.enchimento_patamar, { ajuda: "Ex.: papel higiénico, arroz, detergente" })}
      ${visto("Dá para congelar", "permite_congelar", x.permite_congelar)}
      </div></details>
      <details><summary>Links nos sites</summary>${estado.db.lojas.map((l) => html`<h3 class="loja ${l.id}">${l.nome}</h3>
        ${campo("Produto favorito", `fav-${l.id}`, x.links?.[l.id]?.favorito ?? "", { tipo: "url" })}
        ${campo("Pesquisa por preço mais baixo", `pes-${l.id}`, x.links?.[l.id]?.pesquisa ?? "", { tipo: "url" })}`)}</details>`,
    extra: p ? html`<button type="button" class="btn perigo" data-apagar>Apagar</button>` : "",
    aoAbrir: (form, d) => {
      form.querySelector("[data-apagar]")?.addEventListener("click", () => {
        if (!confirm(`Apagar "${p.nome}" e todos os seus preços?`)) return;
        alterar((e) => apagarProduto(e, p.id));
        d.fechar();
      });
      const mostrar = () => {
        form.querySelector("[data-foto]").innerHTML = imagem({ nome: form.elements.nome.value, categoria: form.elements.categoria.value, foto });
        form.querySelector("[data-sem-foto]").hidden = !foto;
      };
      form.querySelector("[data-sem-foto]").addEventListener("click", () => { foto = null; mostrar(); });
      form.querySelector("[data-ficheiro]").addEventListener("change", async (ev) => {
        const [ficheiro] = ev.target.files;
        ev.target.value = "";
        if (!ficheiro) return;
        try { foto = await reduzirFoto(ficheiro); d.erro(""); mostrar(); } catch (e) { d.erro(e.message); }
      });
      form.elements.nome.addEventListener("change", mostrar);
      if (p) return;
      // Preenche a partir do nome, sem mexer no que a pessoa já escolheu.
      const mexidos = new Set();
      form.addEventListener("input", (ev) => {
        if (ev.target.name !== "nome") { mexidos.add(ev.target.name); return; }
        const s = adivinharProduto(ev.target.value, categorias());
        const por = (n, v) => { if (!mexidos.has(n)) form.elements[n].value = v; };
        por("categoria", s.categoria);
        if (!mexidos.has("metrica")) { form.elements.metrica.value = s.metrica; por("quantidade", numero(s.quantidade)); }
        if (!mexidos.has("usa_peso_escorrido")) form.elements.usa_peso_escorrido.checked = s.usa_peso_escorrido;
        d.atualizar();
      });
    },
    guardar: (f) => {
      const g = (n) => f.elements[n].value.trim();
      if (!g("nome")) return "Dá um nome ao produto.";
      const variantes = [...new Set(g("variantes").split(",").map((v) => v.trim()).filter(Boolean))];
      const links = {};
      for (const l of estado.db.lojas) {
        const par = { favorito: g(`fav-${l.id}`) || null, pesquisa: g(`pes-${l.id}`) || null };
        for (const u of Object.values(par)) if (u && !urlSegura(u)) return "Os links têm de começar por https://";
        if (par.favorito || par.pesquisa) links[l.id] = par;
      }
      const compra = emGrande(valorNumero(f, "quantidade", "Costumas comprar", { obrigatorio: true, min: 0.001 }), g("metrica"));
      const dados = { nome: g("nome"), categoria: g("categoria"), metrica: compra.unidade,
        quantidade_padrao: compra.valor,
        usa_peso_escorrido: compra.unidade === "kg" && f.elements.usa_peso_escorrido.checked,
        excluido_campanha: f.elements.excluido_campanha.checked, enchimento_patamar: f.elements.enchimento_patamar.checked,
        permite_congelar: f.elements.permite_congelar.checked, links, foto };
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
          for (const i of e.lista) if (i.produto_id === alvo.id && !unidadeValida(i.unidade, dados.metrica)) Object.assign(i, { unidade: dados.metrica, quantidade: dados.quantidade_padrao });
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
  // Peso e volume escrevem-se como vêm na embalagem: 400 ml, 250 g.
  const medida = (k) => {
    const pequena = { kg: ["g"], L: ["ml", "cl"] }[ROTULO[k][1]];
    if (!pequena) return campo(ROTULO[k][0], k, x.embalagem?.[k], { tipo: "numero", sufixo: ROTULO[k][1] });
    const v = x.embalagem?.[k];
    const u = v < 1 ? pequena[0] : ROTULO[k][1];
    return html`${campo(ROTULO[k][0], k, v < 1 ? Math.round(v * 1e4) / 10 : v, { tipo: "numero" })}${escolha("Em", `em-${k}`, [ROTULO[k][1], ...pequena].map((y) => [y, y]), u)}`;
  };
  abrirDialogo({
    titulo: `${p.nome} · ${loja(lojaId).nome}`,
    corpo: html`
      ${p.variantes.length ? escolha("Variante", "variante", p.variantes.map((v) => [v, v]), x.variante) : ""}
      ${campo("Marca", "marca", x.marca)}
      <div class="lado">${campo("Preço normal", "preco_normal", x.preco_normal, { tipo: "numero", sufixo: "€" })}
      ${campo("Preço com desconto", "preco_imediato", x.preco_imediato, { tipo: "numero", sufixo: "€, se houver" })}</div>
      ${campo("Retorno em cartão", "retorno_cartao", x.retorno_cartao || "", { tipo: "numero", sufixo: "€ por embalagem" })}
      ${p.metrica === "kg" ? visto("Vendido ao peso", "a_peso", x.a_peso, { ajuda: "O preço indicado é por kg" }) : html`<input type="checkbox" name="a_peso" hidden>`}
      <div class="lado" data-se="a_peso=false">${camposPrincipais(p).map(medida)}</div>
      <details data-se="a_peso=false" ${outrosCampos(p).some((k) => x.embalagem?.[k]) ? html`open` : ""}><summary>Outras medidas da embalagem</summary>
        <div class="lado">${outrosCampos(p).map(medida)}</div></details>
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
      if (!a_peso) for (const k of Object.keys(ROTULO)) {
        const { valor: v } = emGrande(valorNumero(f, k, ROTULO[k][0], { min: 0.001 }), f.elements[`em-${k}`]?.value);
        if (v) embalagem[k] = v;
      }
      if (embalagem.peso_escorrido_kg > embalagem.peso_kg) return "O peso escorrido é maior do que o peso total.";
      if (!Object.keys(embalagem).length) return `Falta indicar o que traz a embalagem: ${camposPrincipais(p).map((k) => ROTULO[k][0].toLowerCase()).join(" ou ")}.`;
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
  "nao-e-este": (el) => {
    alterar((e) => { const p = produto(el.dataset.id, e); p.artigos_fora = [...new Set([...(p.artigos_fora ?? []), el.dataset.a])]; });
    toast("Retirado das comparações");
  },
  "repor-artigos": (el) => alterar((e) => { produto(el.dataset.id, e).artigos_fora = []; }),
  "criar-produto": (_, ui) => formProduto(null, { nome: ui.pesquisa }),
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
