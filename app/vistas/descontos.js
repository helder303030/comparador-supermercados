import { html, euro, numero, lerNumero, dataPt, hoje, novoId, uid } from "../util.js";
import { estado, alterar, categorias, loja, produto } from "../estado.js";
import { abrirDialogo, campo, escolha, visto, valorNumero, toast } from "../dialogos.js";
import { alvoApanha, fimDoCarregamento, limiteDoBonus } from "../../motor/index.js";
import { alvoDoCupao, lerCupao } from "../leitura.js";
import { lerFicheiros } from "../ficheiro.js";
import { carregarArtigos, carregarNomes, todosArtigos } from "../precos.js";
import { aplicarForma } from "../pagamento.js";
import { seccaoFolhetos, depois as depoisFolhetos, acoes as acoesFolhetos, mudancas as mudancasFolhetos } from "./folhetos.js";
import { seccaoCartoes, formaPagamento, acoes as acoesCartoes, mudancas as mudancasCartoes } from "./cartoes.js";

export const titulo = "Descontos";
const baseDe = (l) => `base-${l}`;
const perfilDe = (l, e = estado) => e.db.perfis.find((p) => p.id === e.db.definicoes.perfis_ativos[l]);
// Todas as camadas de um perfil numa só lista, para mostrar e ligar/desligar.
const camadas = (p) => [["a", p?.camada_a], ["c", p?.camada_c?.percentagens], ["p", p?.camada_c?.patamares]]
  .flatMap(([k, l]) => (l ?? []).map((d, i) => ({ k, i, d })));
const listaDe = (p, k) => ({ a: p.camada_a, c: p.camada_c.percentagens, p: p.camada_c.patamares })[k];

function descrever({ k, d }) {
  if (k === "a") {
    return `${d.modo === "valor" ? euro(d.valor) : `${numero(d.valor)}%`} ${d.reduz_elegivel ? "de desconto imediato" : "ao pagar"}` +
      (d.grupo_exclusivo ? ", exclusivo" : "");
  }
  if (k === "c") return `${numero(d.valor)}% em cartão${d.grupo_exclusivo ? ", não soma com os outros" : ""}`;
  const ganha = [d.retorno_loja && `${euro(d.retorno_loja)} em loja`, d.retorno_combustivel && `${euro(d.retorno_combustivel)} em combustível`].filter(Boolean).join(" + ");
  return `${ganha} ${d.repetir_a_cada_patamar ? "por cada" : "a partir de"} ${euro(d.limiar)}` +
    (d.max_por_cartao != null ? `, máx. ${euro(d.max_por_cartao)} por cartão` : "");
}
const TIPOS = [["percentagem_imediato", "% de desconto imediato"], ["percentagem_cartao", "% em cartão"],
  ["valor_fixo_imediato", "€ de desconto imediato"], ["valor_fixo_cartao", "€ em cartão"]];
export function descreverCupao(c) {
  const onde = c.ambito === "categoria" ? estado.db.categorias.find((x) => x.id === c.alvo)?.nome
    : c.ambito === "produto_especifico" ? [produto(c.alvo.produto_id)?.nome, c.alvo.nome, c.alvo.marca].filter(Boolean).join(" ") : "toda a loja";
  return `${c.tipo.startsWith("percentagem") ? `${numero(c.valor)}%` : euro(c.valor)} ${c.tipo.endsWith("cartao") ? "em cartão" : "imediato"} · ${onde}`;
}

export const nomePromocao = (d) => (d.valores_variaveis ? `Promoção ${numero(d.retorno_loja)}/${numero(d.retorno_combustivel)}` : d.nome || "Desconto");
const interruptor = (p, c) => html`<label class="visto"><input type="checkbox" role="switch" data-muda="camada" data-perfil="${p.id}" data-c="${c.k}" data-i="${c.i}" ${c.d.ativo !== false ? html`checked` : ""}>
  <span>${nomePromocao(c.d)}<small>${descrever(c)}</small></span></label>`;

/** Continente Carrega: a pessoa diz quanto carregou e quando; o desconto dura 30 dias, gaste ou não esse saldo. */
function carregamento(p, { i, d }) {
  const fim = d.ativo !== false ? fimDoCarregamento(d) : null;
  const acabou = fim && fim < hoje();
  const botao = (v, t, sim) => html`<button class="chip" data-acao="carregar" data-perfil="${p.id}" data-i="${i}" data-v="${v}" aria-pressed="${sim ? "true" : "false"}">${t}</button>`;
  return html`<div class="pergunta"><h3>Tens o ${d.nome} ativo?</h3>
    <div class="chips" role="group" aria-label="${d.nome}">${botao("", "Não", !fim)}${d.modalidades.map((m) => botao(m.carregamento, `Carreguei ${euro(m.carregamento)} (${numero(m.valor)}%)`, fim && d.valor === m.valor))}</div>
    ${fim ? html`<label class="campo"><span>Em que dia carregaste?</span><input type="date" data-muda="dia-carregamento" data-perfil="${p.id}" data-i="${i}" value="${d.carregado_em}" max="${hoje()}"></label>
      ${acabou ? html`<p class="alerta">Acabou a ${dataPt(fim)}. Se voltaste a carregar, muda o dia.</p>`
        : html`<p class="nota"><b>${numero(d.valor)}% em cartão em todas as compras, até ${dataPt(fim)}.</b> O saldo que carregaste é à parte: podes gastá-lo ou não, que o desconto é o mesmo.</p>`}` : ""}</div>`;
}

/** Até quanto se quer gastar na loja, com o valor que esgota os bónus dos cartões como sugestão. */
function quantoGastar(l, p, x) {
  const limites = (p?.camada_c?.patamares ?? []).filter((d) => d.ativo !== false).map((d) => limiteDoBonus(p, d)).filter(Boolean);
  const sugestao = limites.length ? Math.max(...limites) : null;
  return html`<div class="pergunta"><label class="campo"><span>Quanto queres gastar aqui? <small>(€, vazio = sem limite)</small></span>
      <input inputmode="decimal" autocomplete="off" data-muda="gastar" data-loja="${l.id}" value="${x.teto_compras == null ? "" : numero(x.teto_compras)}"></label>
    ${sugestao && sugestao !== x.teto_compras ? html`<button class="btn" data-acao="usar-sugestao" data-loja="${l.id}" data-v="${sugestao}">Usar ${euro(sugestao)} (máximo do bónus com ${p.num_cartoes === 1 ? "1 cartão" : `${p.num_cartoes} cartões`})</button>` : ""}
    ${x.teto_compras == null ? "" : html`<label class="campo"><span>E o que passar?</span><select data-muda="excesso" data-loja="${l.id}">
        <option value="">Vai para outra loja só se for mais barato</option><option value="1" ${x.teto_rigido ? html`selected` : ""}>Vai sempre para outra loja</option></select></label>
      <p class="nota">A app enche primeiro esta loja com os produtos onde ela ganha mais. É o preço das compras, antes do desconto do cartão presente.</p>`}</div>`;
}

export function desenhar(ui) {
  const def = estado.db.definicoes;
  return html`${seccaoFolhetos(ui)}${estado.db.lojas.map((l) => {
    const p = perfilDe(l.id);
    const promocoes = camadas(p).filter((c) => !c.d.modalidades && (c.k !== "a" || c.d.reduz_elegivel || c.d.modo === "valor"));
    const guardados = estado.db.perfis.filter((y) => y.loja === l.id);
    const cupoes = estado.db.cupoes.filter((c) => c.loja === l.id);
    const x = def.lojas[l.id];
    return html`<section class="cartao"><h2 class="loja ${l.id}">${l.nome}</h2>
      ${p ? formaPagamento(p) : ""}
      ${camadas(p).filter((c) => c.d.modalidades).map((c) => carregamento(p, c))}
      <h3>Que promoções há hoje?</h3>
      ${promocoes.length ? promocoes.map((c) => html`${interruptor(p, c)}${c.d.valores_variaveis && c.d.ativo !== false ? html`<div class="lado passo">
        ${[["retorno_loja", "Em loja"], ["retorno_combustivel", "Combustível"], ["limiar", "Por cada"]].map(([k, t]) => html`<label class="campo"><span>${t} <small>(€)</small></span>
          <input inputmode="decimal" autocomplete="off" data-muda="valor-promocao" data-perfil="${p.id}" data-i="${c.i}" data-campo="${k}" value="${numero(c.d[k])}"></label>`)}</div>` : ""}`) : html`<p class="nota">Nenhuma promoção criada.</p>`}
      ${promocoes.some((c) => c.k === "p" && c.d.max_por_cartao != null && c.d.ativo !== false) ? html`<label class="campo"><span>Quantos cartões de cliente usas?</span><select data-muda="num-cartoes" data-perfil="${p.id}">
        ${[1, 2, 3, 4].map((n) => html`<option value="${n}" ${p.num_cartoes === n ? html`selected` : ""}>${n === 1 ? "1 cartão" : `${n} cartões (vários talões)`}</option>`)}</select></label>` : ""}
      ${quantoGastar(l, p, x)}
      <h3>Tens cupões?</h3>
      ${cupoes.map((c) => {
        const expirado = c.validade && c.validade < hoje();
        return html`<div class="linha"><label class="visto"><input type="checkbox" role="switch" data-muda="cupao" data-id="${c.id}" ${c.ativo !== false && !expirado ? html`checked` : ""} ${expirado ? html`disabled` : ""}>
          <span>${descreverCupao(c)}<small>${[c.minimo_compra ? `mínimo ${euro(c.minimo_compra)}` : "", c.acumula ? "acumula" : "não acumula",
            c.uma_vez ? "só na 1.ª compra: desliga depois de usar" : "", c.limite ?? "", c.desde > hoje() ? `começa a ${dataPt(c.desde)}` : "", expirado ? "expirado" : c.validade ? `até ${dataPt(c.validade)}` : ""].filter(Boolean).join(" · ")}</small></span></label>
          <button class="btn" data-acao="editar-cupao" data-id="${c.id}">Editar</button></div>`;
      })}
      <div class="acoes"><label class="btn principal">📷 Ler print do cupão<input type="file" accept="image/*" multiple class="escondido" data-muda="print-cupao" data-loja="${l.id}"></label>
        <button class="btn" data-acao="novo-cupao" data-loja="${l.id}">Escrever à mão</button></div>
      <details data-det="mais-${l.id}" ${ui.abertos.has(`mais-${l.id}`) ? html`open` : ""}><summary>Mais opções</summary>
        <p class="nota">Entrega ${euro(x.taxa_entrega)}</p>
        <div class="acoes"><button class="btn" data-acao="regras-loja" data-loja="${l.id}">Taxa de entrega</button>
          ${p ? html`<button class="btn" data-acao="editar-perfil" data-id="${p.id}">Criar ou editar promoções</button>` : ""}</div>
        ${guardados.length > 1 ? html`<label class="campo"><span>Conjunto guardado</span><select data-muda="perfil" data-loja="${l.id}">
          ${guardados.map((y) => html`<option value="${y.id}" ${p?.id === y.id ? html`selected` : ""}>${y.nome}</option>`)}</select></label>` : ""}</details></section>`;
  })}
  ${seccaoCartoes()}
  <section class="cartao"><h2>Como comparar</h2>
    <label class="campo"><span>A melhor loja é a que tem menor</span><select data-muda="criterio">
      ${[["com_combustivel", "Preço com todos os bónus"], ["sem_combustivel", "Preço com bónus, sem contar o combustível"], ["caixa", "Preço que pago na caixa"]]
        .map(([v, t]) => html`<option value="${v}" ${def.criterio_comparacao === v ? html`selected` : ""}>${t}</option>`)}</select></label>
    <p class="nota">Só vale a pena ir a duas lojas se poupar pelo menos ${euro(def.poupanca_minima_dividir ?? 0)}.</p>
    <div class="acoes"><button class="btn" data-acao="poupanca-minima">Alterar mínimo</button></div></section>`;
}

const blocos = {
  a: (d = { modo: "percentagem", acumula_com_cupoes: true }) => [campo("Nome", "nome", d.nome),
    escolha("Tipo", "reduz_elegivel", [["false", "Meio de pagamento (cartão presente, vale)"], ["true", "Desconto imediato na caixa"]], String(!!d.reduz_elegivel),
      { ajuda: "O meio de pagamento baixa o que pagas, mas não o valor que conta para os bónus" }),
    html`<div class="lado">${escolha("Em", "modo", [["percentagem", "%"], ["valor", "€"]], d.modo)}${campo("Valor", "valor", d.valor, { tipo: "numero" })}</div>`,
    visto("Acumula com cupões de toda a loja", "acumula_com_cupoes", d.acumula_com_cupoes !== false),
    visto("Exclusivo", "exclusivo", !!d.grupo_exclusivo, { ajuda: "Se houver vários exclusivos ligados, a app usa só o que poupa mais" })],
  c: (d = {}) => [campo("Nome", "nome", d.nome), campo("Saldo em cartão", "valor", d.valor, { tipo: "numero", sufixo: "%" }),
    campo("Máximo por cartão", "max_por_cartao", d.max_por_cartao, { tipo: "numero", sufixo: "€, opcional" }),
    visto("Acumula com cupões de toda a loja", "acumula_com_cupoes", d.acumula_com_cupoes !== false),
    visto("Exclusivo", "exclusivo", !!d.grupo_exclusivo, { ajuda: "Se houver vários exclusivos ligados, a app usa só o que poupa mais" })],
  p: (d = { repetir_a_cada_patamar: true }) => [campo("Nome", "nome", d.nome), campo("Por compras de", "limiar", d.limiar, { tipo: "numero", sufixo: "€" }),
    html`<div class="lado">${campo("Ganha em loja", "retorno_loja", d.retorno_loja, { tipo: "numero", sufixo: "€" })}
      ${campo("Ganha em combustível", "retorno_combustivel", d.retorno_combustivel, { tipo: "numero", sufixo: "€" })}</div>`,
    visto("Os valores mudam", "valores_variaveis", d.valores_variaveis, { ajuda: "Ex.: 15/15 que às vezes é 20/20. Mostra os valores para editar no ecrã" }),
    visto("Repete a cada patamar completo", "repetir_a_cada_patamar", d.repetir_a_cada_patamar),
    campo("Máximo por cartão", "max_por_cartao", d.max_por_cartao, { tipo: "numero", sufixo: "€, opcional", ajuda: "Total ganho por talão, loja + combustível" })],
};
const TITULOS = { a: "Pagamento e descontos imediatos", c: "Percentagem em cartão", p: "Bónus por patamar" };
const bloco = (k, d) => html`<fieldset class="bloco" data-bloco="${k}" data-original="${d ? JSON.stringify(d) : "{}"}">${blocos[k](d)}
  <button type="button" class="btn perigo" data-tira>Retirar</button></fieldset>`;

function formPerfil(p, lojaId) {
  const x = p ?? { nome: "", num_cartoes: 1, camada_a: [], camada_c: { percentagens: [], patamares: [] } };
  abrirDialogo({
    titulo: `Promoções · ${loja(lojaId).nome}`,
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
        }
        if (k !== "p") d.valor = num("valor", "valor", { obrigatorio: true, max: d.modo === "valor" ? Infinity : 100 });
        if (k === "a" || k === "c") {
          d.acumula_com_cupoes = el("acumula_com_cupoes").checked;
          if (el("exclusivo").checked) d.grupo_exclusivo = "exclusivos"; else delete d.grupo_exclusivo;
        }
        if (k === "c" || k === "p") d.max_por_cartao = num("max_por_cartao", "máximo");
        if (k === "p") {
          d.limiar = num("limiar", "compras de", { obrigatorio: true, min: 0.01 });
          d.retorno_loja = num("retorno_loja", "ganha em loja") ?? 0;
          d.retorno_combustivel = num("retorno_combustivel", "ganha em combustível") ?? 0;
          if (el("valores_variaveis").checked) d.valores_variaveis = true; else delete d.valores_variaveis;
          d.repetir_a_cada_patamar = el("repetir_a_cada_patamar").checked;
        }
        return d;
      });
      const dados = { nome, num_cartoes, camada_a: ler("a"), camada_c: { percentagens: ler("c"), patamares: ler("p") },
        pagamento: x.pagamento ?? { cartao_presente: [], loja: [] } };
      alterar((e) => {
        let alvo = p && !f.elements.copia.checked && e.db.perfis.find((y) => y.id === p.id);
        if (!alvo) {
          alvo = { id: novoId(nome, e.db.perfis.map((y) => y.id)), loja: lojaId };
          e.db.perfis.push(alvo);
        }
        Object.assign(alvo, dados);
        alvo.forma ??= structuredClone(x.forma ?? {});
        aplicarForma(alvo, e.db.cartoes);
        e.db.definicoes.perfis_ativos[lojaId] = alvo.id;
      });
      toast("Descontos guardados");
    },
  });
}

/** Artigos que estão à venda numa loja, para mostrar o que o cupão apanha. O Continente não se consegue ler. */
async function artigosDe(lojaId) {
  await Promise.allSettled([carregarArtigos(), carregarNomes([lojaId])]);
  return todosArtigos().filter((a) => a.loja === lojaId);
}
/** Prints de cupões, um de cada vez: lê no próprio telemóvel, e a pessoa confirma cada um. */
async function lerPrints(ficheiros, lojaDaqui) {
  const [f, ...resto] = ficheiros;
  if (!f) return;
  const seguinte = () => { if (resto.length) setTimeout(() => lerPrints(resto, lojaDaqui), 300); };
  let texto;
  try { texto = (await lerFicheiros([f], toast)).texto; } catch (x) { toast(x.message); return seguinte(); }
  const lido = lerCupao(texto, categorias(), hoje());
  const lojaId = lido.loja ?? lojaDaqui;
  toast("A ver que artigos são…");
  const alvo = lido.ambito === "loja_inteira" ? null : alvoDoCupao(texto, await artigosDe(lojaId));
  // Uma marca diz mais do que o corredor.
  if (alvo?.marca || (alvo && !lido.ambito)) Object.assign(lido, { ambito: "produto_especifico", alvo });
  formCupao(null, lojaId, { texto, lido }, seguinte);
}

function formCupao(c, lojaId, print = null, depois = () => {}) {
  const lido = print?.lido;
  const falta = lido && [!lido.valor && "o valor do desconto", !lido.ambito && "a que artigos se aplica", !lido.validade && "até quando vale"].filter(Boolean);
  const x = c ?? { ambito: "loja_inteira", tipo: "percentagem_cartao", acumula: false, ...lido };
  const alvo = x.ambito === "produto_especifico" ? x.alvo : {};
  abrirDialogo({
    titulo: `${c ? "Editar" : "Novo"} cupão · ${loja(lojaId).nome}`,
    corpo: html`${print ? html`<p class="${falta.length ? "alerta" : "nota"}">${falta.length ? `Não percebi ${falta.join(" nem ")}. Confirma no cupão.` : "Foi isto que li. Compara com o cupão antes de guardar."}</p>
        ${lido.loja ? "" : html`<p class="alerta">Não vi de que supermercado é. Fica no ${loja(lojaId).nome}; se não for, fecha e lê-o no outro.</p>`}
        ${lido.tipo_suposto ? html`<p class="nota">O cupão não diz como recebes o desconto. Pus em cartão, que é o habitual; se for logo na caixa, muda em “Tipo”.</p>` : ""}
        ${lido.limite ? html`<p class="alerta">O cupão tem um limite que a app não consegue contar: “${lido.limite}”.</p>` : ""}` : c ? "" : html`<label class="campo"><span>Colar o texto do cupão <small>(opcional)</small></span><textarea name="texto" rows="2" placeholder="Ex.: 5€ em cartão em compras ≥ 30€, até 15/01"></textarea>
        <small>Preenche os campos abaixo. Confirma sempre antes de guardar.</small></label>`}
      <div class="lado">${campo("Valor", "valor", x.valor, { tipo: "numero" })}${escolha("Tipo", "tipo", TIPOS, x.tipo)}</div>
      ${escolha("Aplica-se a", "ambito", [["loja_inteira", "Toda a loja"], ["categoria", "Uma categoria"], ["produto_especifico", "Um produto ou marca"]], x.ambito)}
      <p class="nota" data-apanha role="status" data-se="ambito=produto_especifico"></p>
      ${escolha("Categoria", "categoria", categorias().map((k) => [k.id, k.nome]), x.ambito === "categoria" ? x.alvo : "", { se: "ambito=categoria" })}
      ${escolha("Produto", "produto", [["", "Qualquer produto da marca"], ...estado.db.produtos.map((p) => [p.id, p.nome])], alvo?.produto_id, { se: "ambito=produto_especifico" })}
      ${campo("Marca", "marca", alvo?.marca ?? "", { se: "ambito=produto_especifico" })}
      ${campo("Palavra no nome do artigo", "nome", alvo?.nome ?? "", { se: "ambito=produto_especifico", ajuda: "Opcional. Ex.: “iogurte”, quando o cupão não é para a marca toda." })}
      ${campo("Compra mínima", "minimo_compra", x.minimo_compra || "", { tipo: "numero", sufixo: "€, opcional" })}
      <div class="lado">${campo("Começa a", "desde", x.desde ?? "", { tipo: "date" })}${campo("Válido até", "validade", x.validade ?? "", { tipo: "date" })}</div>
      ${visto("Só na 1.ª compra", "uma_vez", x.uma_vez, { ajuda: "Depois de o usares, desliga-o nos Descontos" })}
      ${visto("Acumula com outros cupões", "acumula", x.acumula, { ajuda: "Se não, a app escolhe sozinha o que poupa mais" })}`,
    extra: c ? html`<button type="button" class="btn perigo" data-apagar>Apagar</button>` : "",
    aoAbrir: (form, d) => {
      form.closest("dialog").addEventListener("close", depois);
      let artigos = null;
      const verApanha = async () => {
        const el = form.elements;
        if (el.ambito.value !== "produto_especifico") return;
        const onde = form.querySelector("[data-apanha]");
        const alvo = { marca: el.marca.value.trim(), nome: el.nome.value.trim() };
        if (!alvo.marca && !alvo.nome) { onde.textContent = ""; return; }
        if (!artigos) { onde.textContent = "A ver que artigos são…"; artigos = await artigosDe(lojaId); }
        const sao = artigos.filter((a) => alvoApanha(alvo, a));
        onde.textContent = sao.length ? `Apanha ${sao.length} ${sao.length === 1 ? "artigo" : "artigos"} do ${loja(lojaId).nome}: ${[...new Set(sao.map((a) => a.nome))].slice(0, 4).join(", ")}${sao.length > 4 ? "…" : "."}`
          : lojaId === "continente" ? "A app não consegue ver os artigos do Continente. Escreve a marca como está na embalagem." : `Não encontrei artigos assim no ${loja(lojaId).nome}. Vê se a marca está bem escrita.`;
      };
      form.addEventListener("change", verApanha);
      verApanha();
      form.elements.texto?.addEventListener("input", (ev) => {
        const r = lerCupao(ev.target.value, categorias(), hoje());
        const por = { ...r, categoria: r.ambito === "categoria" ? r.alvo : undefined };
        for (const n of ["valor", "tipo", "ambito", "categoria", "minimo_compra", "desde", "validade"]) {
          if (por[n] != null) form.elements[n].value = typeof por[n] === "number" ? numero(por[n]) : por[n];
        }
        if (r.acumula != null) form.elements.acumula.checked = r.acumula;
        if (r.uma_vez) form.elements.uma_vez.checked = true;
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
        ? { ...(g("produto") && { produto_id: g("produto") }), ...(g("marca") && { marca: g("marca") }), ...(g("nome") && { nome: g("nome") }) } : null;
      if (ambito === "produto_especifico" && !Object.keys(alvoNovo).length) return "Escolhe um produto, ou escreve uma marca ou uma palavra.";
      if (g("desde") && g("validade") && g("desde") > g("validade")) return "A data de começo é depois do fim.";
      const novo = { ...c, id: c?.id ?? uid(), loja: lojaId, ambito, alvo: alvoNovo, tipo: g("tipo"),
        valor: valorNumero(f, "valor", "Valor", { obrigatorio: true, min: 0.01, max: g("tipo").startsWith("percentagem") ? 100 : Infinity }),
        minimo_compra: valorNumero(f, "minimo_compra", "Compra mínima") ?? 0,
        acumula: f.elements.acumula.checked, desde: g("desde") || null, validade: g("validade") || null, uma_vez: f.elements.uma_vez.checked, limite: x.limite ?? null, ativo: c?.ativo ?? true };
      // O mesmo cupão lido outra vez não conta a dobrar.
      const igual = (y) => JSON.stringify([y.loja, y.ambito, y.alvo, y.tipo, y.valor, y.validade ?? null]);
      const repetido = !c && estado.db.cupoes.find((y) => igual(y) === igual(novo));
      if (repetido) novo.id = repetido.id;
      alterar((e) => {
        const i = e.db.cupoes.findIndex((y) => y.id === novo.id);
        if (i >= 0) e.db.cupoes[i] = novo; else e.db.cupoes.push(novo);
      });
      toast(repetido ? "Já tinhas este cupão: ficou atualizado" : "Cupão guardado");
    },
  });
}

const mudarCarregamento = (el, f) => alterar((e) => f(e.db.perfis.find((p) => p.id === el.dataset.perfil).camada_c.percentagens[el.dataset.i]));

export const depois = depoisFolhetos;

export const acoes = {
  carregar: (el) => mudarCarregamento(el, (d) => {
    const m = d.modalidades.find((x) => x.carregamento === Number(el.dataset.v));
    d.ativo = !!m;
    if (!m) return;
    d.valor = m.valor;
    if (!d.carregado_em || fimDoCarregamento(d) < hoje()) d.carregado_em = hoje();
  }),
  "usar-sugestao": (el) => alterar((e) => { e.db.definicoes.lojas[el.dataset.loja].teto_compras = Number(el.dataset.v); }),
  ...acoesCartoes,
  ...acoesFolhetos,
  "editar-perfil": (el) => { const p = estado.db.perfis.find((x) => x.id === el.dataset.id); formPerfil(p, p.loja); },
  "novo-cupao": (el) => formCupao(null, el.dataset.loja),
  "editar-cupao": (el) => { const c = estado.db.cupoes.find((x) => x.id === el.dataset.id); formCupao(c, c.loja); },
  "regras-loja": (el) => {
    const id = el.dataset.loja;
    const x = estado.db.definicoes.lojas[id];
    abrirDialogo({
      titulo: loja(id).nome,
      corpo: html`${campo("Taxa de entrega", "taxa", x.taxa_entrega || "", { tipo: "numero", sufixo: "€", ajuda: "Vazio para loja física ou recolha" })}`,
      guardar: (f) => {
        const novo = { taxa_entrega: valorNumero(f, "taxa", "Taxa de entrega") ?? 0 };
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
  "dia-carregamento": (el) => {
    const valido = el.value && el.value <= hoje();
    if (!valido) toast("Escolhe o dia em que carregaste");
    mudarCarregamento(el, (d) => { if (valido) d.carregado_em = el.value; });
  },
  gastar: (el) => {
    const n = lerNumero(el.value);
    const valido = n === null || n > 0;
    if (!valido) toast("Escreve um valor válido");
    alterar((e) => { if (valido) e.db.definicoes.lojas[el.dataset.loja].teto_compras = n; });
  },
  excesso: (el) => alterar((e) => { e.db.definicoes.lojas[el.dataset.loja].teto_rigido = !!el.value; }),
  ...mudancasCartoes,
  ...mudancasFolhetos,
  perfil: (el) => alterar((e) => { e.db.definicoes.perfis_ativos[el.dataset.loja] = el.value; }),
  camada: (el) => alterar((e) => {
    listaDe(e.db.perfis.find((p) => p.id === el.dataset.perfil), el.dataset.c)[el.dataset.i].ativo = el.checked;
  }),
  "num-cartoes": (el) => alterar((e) => { e.db.perfis.find((p) => p.id === el.dataset.perfil).num_cartoes = Number(el.value); }),
  "valor-promocao": (el) => {
    const n = lerNumero(el.value);
    const valido = n >= 0 && n !== null && (el.dataset.campo !== "limiar" || n > 0);
    if (!valido) toast("Escreve um valor válido");
    alterar((e) => {
      if (!valido) return;
      const d = listaDe(e.db.perfis.find((p) => p.id === el.dataset.perfil), "p")[el.dataset.i];
      const antes = d.retorno_loja + d.retorno_combustivel;
      const vezes = d.max_por_cartao != null && antes > 0 ? Math.floor(d.max_por_cartao / antes) : 1;
      d[el.dataset.campo] = n;
      // O máximo por cartão acompanha: um 20/20 dá até 40€, como o 15/15 dava até 30€.
      if (d.max_por_cartao != null) d.max_por_cartao = vezes * (d.retorno_loja + d.retorno_combustivel);
    });
  },
  "print-cupao": (el) => { const fs = [...el.files]; const l = el.dataset.loja; el.value = ""; return lerPrints(fs, l); },
  cupao: (el) => alterar((e) => { e.db.cupoes.find((c) => c.id === el.dataset.id).ativo = el.checked; }),
  criterio: (el) => alterar((e) => { e.db.definicoes.criterio_comparacao = el.value; }),
};
