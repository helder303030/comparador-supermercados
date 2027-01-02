// Na loja: confirmar preço, peso e quantidade de cada artigo, juntar o que não estava no plano e ler códigos de barras.
import { ofertaNaHora } from "../na-hora.js";
import { html, euro, numero, hoje, lerNumero, nomeCompleto, semAcentos, tamanho, uid } from "../util.js";
import { estado, alterar, loja, produto, chaveItem, gravarOferta } from "../estado.js";
import { abrirDialogo, campo, visto, valorNumero, toast } from "../dialogos.js";
import { artigoComCodigo, artigosDoAtalho } from "../artigos-continente.js";
import { codigosIguais } from "../../motor/codigos-iguais.js";
import { imagemSegura, automaticas, ofertas, ofertaPorId, lidos, artigoDoCodigo, nomeDoCodigo, marcaPropriaDoCodigo, carregarArtigos, carregarNomes, todosArtigos } from "../precos.js";
import { calculo, comComprados } from "../calculo.js";
import { chaveOrigem, vigiarImagens } from "../imagem.js";
import { encurtarAte } from "../leitura.js";
import { lerCodigoDeBarras } from "./leitor.js";
import { marcarComprado } from "./onde.js";
import { calcularLoja, comExtras, codigoSemPeso, tipoDaEtiqueta, corrigirPreco, emMetrica, lerCodigo, maisBaratos, perfilAtivo, pesar, pesavel, precoDe, precoPorKg, semCompra, sugerir, vezesNoCodigo } from "../../motor/index.js";
import { reconhecer } from "../../motor/regras.js";

const CAMPO = { kg: "peso_kg", L: "volume_l", dose: "doses", rolo: "rolos", m: "metros", un: "unidades" };
const POR = { kg: "kg", L: "L", dose: "dose", rolo: "rolo", m: "m", un: "un" };
export const foto = (o, desenho = "🛒") => html`<span class="imagem">${imagemSegura(o?.imagem) ? html`<img src="${imagemSegura(o.imagem)}" alt="" loading="lazy" referrerpolicy="no-referrer" ${chaveOrigem(desenho)}>` : desenho}</span>`;
const texto = (n) => (n == null ? "" : numero(n));
const riscadoDe = (e, item) => Object.keys(e.riscados).filter((k) => k.endsWith(`|${chaveItem(item)}`));

/** Põe o artigo no carrinho. Um artigo novo vai para o talão onde rende mais. */
function porNoCarrinho(e, lojaId, item, talao) {
  if (riscadoDe(e, item).length) return null;
  const cartoes = perfilAtivo(e.db, lojaId, hoje()).num_cartoes ?? 1;
  if (talao == null) {
    talao = 0;
    if (cartoes > 1) {
      const db = { ...e.db, ofertas: ofertas(), produtos: comExtras(e.db.produtos, e.lista) };
      // Só os artigos que já estão no plano desta loja, mais este.
      const r = calculo.resultado;
      const plano = (r && (r.recomendacao.dividir || !r.melhor_loja_unica) ? r.divisao.lojas : r?.lojas ?? []).find((l) => l.loja === lojaId);
      const la = new Set((plano?.linhas ?? []).map((x) => chaveItem(x)));
      const custo = (t) => {
        const r = { ...e.riscados, [`${lojaId}|${t}|${chaveItem(item)}`]: true };
        return calcularLoja(db, lojaId, comComprados(e.lista.filter((i) => i === item || la.has(chaveItem(i))), r), { hoje: hoje() }).custo_liquido_total;
      };
      let melhor = custo(0);
      for (let t = 1; t < cartoes; t++) { const c = custo(t); if (c < melhor - 0.004) { melhor = c; talao = t; } }
    }
  }
  e.riscados[`${lojaId}|${talao}|${chaveItem(item)}`] = true;
  marcarComprado(e, chaveItem(item), true);
  return talao > 0 || Object.keys(e.riscados).some((k) => k.startsWith(`${lojaId}|1|`)) ? talao + 1 : null;
}
/** Tira o visto. O que só ficou preso por ter sido riscado volta a ser comparado. */
export function tirarDoCarrinho(e, k) {
  delete e.riscados[k];
  const chave = k.split("|").slice(2).join("|");
  const i = e.lista.find((x) => chaveItem(x) === chave);
  if (i && !i.fixo && !riscadoDe(e, i).length) { delete i.oferta; delete i.real; }
  marcarComprado(e, chave, false);
}
/** Riscar na lista: guarda também o preço que estava a contar, para já não mudar a meio da compra. */
export function riscar(e, k, ofertaId, n) {
  e.riscados[k] = n > 0 ? n : true;
  const chave = k.split("|").slice(2).join("|");
  const i = e.lista.find((x) => chaveItem(x) === chave);
  const o = ofertaId && ofertaPorId(ofertaId);
  if (i && !i.oferta && o) i.oferta = limpa(o);
  marcarComprado(e, chave, true);
}
const limpa = ({ automatico, ...o }) => structuredClone(o);

/** O produto geral do catálogo ("Champô") a que um artigo pertence, pelo endereço dele no site. */
export const geralDoArtigo = (a) => (a.url && reconhecer(a.url).find((r) => { const p = produto(r.produto_id); return p && (p.variantes.length ? p.variantes.includes(r.variante) : true); })) || null;
/** O mesmo artigo pode ser do produto geral e de um "só este": primeiro o que está na lista, depois o geral. */
const primazia = (o) => { const so = !!produto(o.produto_id)?.so_juntos; return estado.lista.some((i) => i.produto_id === o.produto_id && (i.variante ?? null) === (o.variante ?? null)) ? 2 + so : 1 - so; };
/** Um artigo da procura (ou lido pelo código) como oferta, ligado ao catálogo quando se reconhece o produto. */
export function ofertaDoArtigo(a) {
  if (a.produto_id) return a;
  const [pronta] = ofertas().filter((o) => o.loja === a.loja && (o.corrige?.id ?? o.id).startsWith(`auto-${a.loja}-${a.id}-`)).sort((x, y) => primazia(y) - primazia(x));
  if (pronta) return pronta;
  const { produto_id, variante } = geralDoArtigo(a) ?? {};
  return { ...a, id: `art-${a.loja}-${a.id}`, produto_id: produto_id ?? null, variante: produto_id && produto(produto_id).variantes.length ? variante : null, data: a.lido ?? hoje(), retorno_cartao: 0, promocao_quantidade: null, patrocinado: false };
}
/** Preço atual do site para um artigo já corrigido ou guardado. */
const doSite = (o) => { const x = automaticas().find((y) => y.id === (o.corrige?.id ?? o.id)); return x ? precoDe(x) : o.corrige?.preco ?? precoDe(o); };

/**
 * Janela de um artigo na loja.
 * `item`: artigo da lista (ou null se é novo) · `oferta`: o que se leva (ou null se ainda não há preço) · `k`: chave riscada
 * `codigo`/`etiqueta`: vindos do leitor · `nome`: artigo escrito à mão
 */
export function formArtigo({ lojaId, item = null, oferta = null, k = null, n = 1, codigo = null, etiqueta = null, tipo = null, nome = "" }) {
  const p = produto(item?.produto_id ?? oferta?.produto_id);
  const riscado = !!k && !!estado.riscados[k];
  const lido = codigo != null;
  // Lido ou procurado: pode ser o que está na lista, um a mais, ou só uma correção de preço.
  const daLista = item && k ? item : (oferta?.produto_id && estado.lista.find((i) => i.produto_id === oferta.produto_id && (i.variante ?? null) === (oferta.variante ?? null))) || null;
  const jaNoCarrinho = daLista && riscadoDe(estado, daLista).length > 0;
  const peso = pesavel(oferta);
  /** Embalagens que um artigo com preço certo conta. */
  const embalagensDe = (i) => i.real?.n ?? calcularLoja({ ...estado.db, produtos: comExtras(estado.db.produtos, estado.lista), ofertas: [] }, lojaId, [i], { hoje: hoje() }).linhas[0]?.embalagens ?? 1;
  // Este mesmo artigo já vai no carrinho desta loja: ler outra vez é levar mais um. O que se pesa fica sempre em linhas à parte.
  const mesmoArtigo = (x) => (x.corrige?.id ?? x.id) === (oferta.corrige?.id ?? oferta.id);
  const jaVai = (!k && oferta && !peso && estado.lista.find((i) => {
    const r = i.oferta && mesmoArtigo(i.oferta) ? riscadoDe(estado, i) : [];
    return r.length === 1 && r[0].startsWith(`${lojaId}|`) && estado.riscados[r[0]] === true;
  })) || null;
  // O código é de um pack e a loja só tem o artigo solto: cada leitura são os que o pack traz.
  const doCodigo = lido && !etiqueta ? estado.db.codigos.find((x) => x.id === lerCodigo(codigo, lojaId).id)?.embalagem : null;
  const vezes = (oferta && !peso && vezesNoCodigo(doCodigo, oferta.embalagem)) || 1;
  const levava = jaVai ? embalagensDe(jaVai) : 0;
  const escolher = !k && (daLista || jaVai || oferta?.produto_id);
  const comMedida = !oferta && p && p.metrica;
  const titulo = p ? nomeCompleto(p, item?.variante ?? oferta?.variante) : oferta?.nome || nome || "Artigo fora do plano";
  let ultimo = "kg"; // na balança manda o último campo escrito
  let tipoEtiqueta = tipo;
  const op = (v, t, ajuda, sim) => html`<label class="visto"><input type="radio" name="modo" value="${v}" ${sim ? html`checked` : ""}><span>${t}<small>${ajuda}</small></span></label>`;
  const precoIni = oferta ? (peso ? precoPorKg(oferta) : precoDe(oferta)) : null;
  /** Embalagens deste artigo para a quantidade que está na lista. */
  const pedidas = () => embalagensDe({ ...semCompra(daLista), oferta: { ...oferta, produto_id: daLista.produto_id, variante: daLista.variante ?? null } });
  const doPlano = item?.real?.n ?? (peso ? 1 : !k && daLista && oferta ? Math.max(vezes, pedidas()) : Math.max(vezes, Math.round(n)));
  const quantos = jaVai ? levava + vezes : escolher && jaNoCarrinho ? vezes : doPlano;
  // A primeira opção é sempre pôr no carrinho: somar ao que já lá está, riscar o da lista ou juntar um que não estava nela.
  const modos = !escolher ? [] : [
    jaVai ? ["mais-um", "Colocar no carrinho", `Já tens ${numero(levava)} no carrinho. Passas a ter ${numero(levava + vezes)}`]
      : daLista && !jaNoCarrinho ? ["lista", "Colocar no carrinho", "Está na lista: fica riscado, com este artigo e este preço"]
        : ["mais", "Colocar no carrinho", jaNoCarrinho ? "O da lista já está no carrinho. Este conta à parte" : "Não está na lista. Conta só nesta compra"],
    ...(jaVai || (daLista && !jaNoCarrinho) ? [["mais", "É um artigo a mais", "Conta à parte, só nesta compra"]] : []),
    ["preco", "Só corrigir o preço", "Não vai para o carrinho"]];

  /** Lê o formulário. Lança erro se faltar alguma coisa. */
  const ler = (f) => {
    const preco = valorNumero(f, "preco", peso ? "Preço por kg" : "Preço", { obrigatorio: true, min: 0.01, max: 5000 });
    let o = oferta ? limpa(oferta) : null;
    if (!o) {
      const aPeso = !!f.elements.a_peso?.checked;
      const conteudo = comMedida && !aPeso ? valorNumero(f, "conteudo", "Quanto traz", { min: 0.001 }) ?? 1 : 1;
      o = { id: uid(), loja: lojaId, produto_id: p?.id ?? null, variante: item?.variante ?? null, marca: "", nome: p ? "" : f.elements.nome.value.trim(), data: hoje(), preco_normal: preco, preco_imediato: null,
        retorno_cartao: 0, embalagem: aPeso ? { peso_kg: 1 } : { [CAMPO[p?.metrica ?? "un"]]: conteudo }, a_peso: aPeso, promocao_quantidade: null, esgotado: false, patrocinado: false };
      if (!p && !o.nome) throw new Error("Escreve o nome do artigo.");
    }
    const mudou = !oferta || Math.abs(preco - precoIni) > 0.0001;
    if (oferta && mudou) o = corrigirPreco(o, preco, { promocao: f.elements.promocao.checked, hoje: hoje(), doSite: doSite(oferta) });
    let real;
    if (pesavel(o)) {
      const kg = valorNumero(f, "kg", "Peso", { max: 100 });
      const valor = valorNumero(f, "valor", "Valor da etiqueta", { max: 5000 });
      const b = pesar(o, ultimo === "valor" && valor ? { valor } : { kg });
      if (b) real = { n: o.a_peso ? b.kg : 1, ...b };
    } else {
      real = { n: valorNumero(f, "n", "Quantidade", { obrigatorio: true, min: 1, max: 500 }) };
      if (!Number.isInteger(real.n)) throw new Error("A quantidade tem de ser um número inteiro.");
    }
    return { o, real, mudou };
  };
  const conta = (f) => {
    let x;
    try { x = ler(f); } catch { return html`<p class="nota">Preenche o preço para ver o valor.</p>`; }
    const { o, real } = x;
    const i = { produto_id: "x", variante: null, quantidade: 1, unidade: "emb", oferta: { ...o, produto_id: "x", variante: null }, real };
    const db = { lojas: estado.db.lojas, perfis: [], ofertas: [], definicoes: {}, produtos: [{ id: "x", nome: "", categoria: "", metrica: p?.metrica ?? "un" }] };
    const total = real || !pesavel(o) ? calcularLoja(db, lojaId, [i], { hoje: hoje() }).valor_compras : null;
    const alt = o.produto_id && p && !item?.extra ? maisBaratos({ lojas: estado.db.lojas, produtos: estado.db.produtos, ofertas: ofertas() }, daLista ?? { produto_id: p.id, variante: o.variante ?? null, quantidade: p.quantidade_padrao || 1, unidade: p.metrica }, o)[0] : null;
    return html`<p class="total">${total == null ? "Falta o peso ou o valor da etiqueta" : html`Dá <b>${euro(total)}</b>${pesavel(o) ? html` <small>${numero(real.kg)} kg × ${euro(precoPorKg(o))}</small>` : ""}`}</p>
      ${o.corrige && x.mudou ? html`<p class="nota">No site está a ${euro(doSite(o))}. O teu preço passa a valer até o site mudar, no máximo 7 dias.</p>` : ""}
      ${alt ? html`<p class="alerta">Há mais barato: <b>${alt.oferta.nome || alt.oferta.marca || "outro"}</b>, ${loja(alt.loja).nome}, ${euro(precoDe(alt.oferta))} (${numero(alt.preco)} €/${POR[alt.metrica]}).</p>` : ""}`;
  };

  const guardar = async (f, carrinho = true) => {
    let dados;
    dados = ler(f);
    const { o, real, mudou } = dados;
    if (etiqueta && pesavel(o) && !real) throw new Error("Diz o que está na etiqueta: o peso ou o total.");
    const modo = f.elements.modo?.value ?? (item ? "lista" : daLista ? "lista" : "mais");
    let talao = null;
    alterar((e) => {
      // Um preço novo de um produto do catálogo serve também para as próximas contas.
      if (o.produto_id && mudou && e.db.produtos.some((x) => x.id === o.produto_id)) gravarOferta(e, structuredClone(o));
      if (modo !== "preco") {
        let i;
        if (modo === "lista" || modo === "mais-um") {
          i = e.lista.find((x) => chaveItem(x) === chaveItem(modo === "mais-um" ? jaVai : daLista ?? item));
          Object.assign(i, { oferta: { ...o, produto_id: i.produto_id, variante: i.variante ?? null }, fixo: true });
          if (real) i.real = real; else delete i.real;
          if (i.extra && real) i.quantidade = real.n;
        } else {
          const id = `extra-${uid()}`;
          i = { produto_id: id, variante: null, quantidade: real?.n ?? 1, unidade: o.a_peso ? "kg" : "emb", oferta: { ...o, produto_id: id, variante: null }, fixo: true, ...(real && { real }),
            extra: { nome: p ? nomeCompleto(p, o.variante) : o.nome, categoria: p?.categoria ?? "extra", metrica: p?.metrica ?? (o.a_peso ? "kg" : Object.entries(CAMPO).find(([, c]) => o.embalagem?.[c])?.[0] ?? "un"),
              excluido_campanha: !!p?.excluido_campanha, de: p ? { produto_id: p.id, variante: o.variante ?? null } : null } };
          e.lista.push(i);
        }
        if (carrinho && modo !== "mais-um") talao = porNoCarrinho(e, lojaId, i, k ? Number(k.split("|")[1]) : null);
      }
      if (codigo) aprender(e, codigo, lojaId, o, p, tipoEtiqueta, !!etiqueta);
    });
    toast(modo === "preco" ? "Preço corrigido" : modo === "mais-um" ? `Ficam ${numero(real.n)} no carrinho` : !carrinho || riscado ? "Guardado" : `No carrinho${talao ? `, Talão ${talao}` : ""}`);
  };

  abrirDialogo({
    titulo, botao: riscado ? "Guardar" : "Pôr no carrinho",
    extra: k && !riscado ? html`<button type="button" class="btn" data-so>Só guardar</button>` : lido ? html`<button type="button" class="btn" data-outro>Pôr e ler outro</button>` : "",
    corpo: html`${oferta ? html`<div class="topo-espera">${foto(oferta)}<div><b>${[oferta.nome, oferta.marca].filter(Boolean).join(" · ") || titulo}</b><small>${[loja(lojaId).nome, tamanho(oferta.embalagem, oferta.a_peso)].filter(Boolean).join(" · ")}${oferta.corrige ? " · preço corrigido por ti" : ""}</small></div></div>`
      : p ? html`<p class="nota">Ainda não há preço deste artigo no ${loja(lojaId).nome}. Escreve o da etiqueta.</p>` : campo("Nome do artigo", "nome", nome)}
      ${escolher ? html`<fieldset class="modos"><legend>O que queres fazer?</legend>
        ${modos.map(([v, t, a], i) => op(v, t, a, i === 0))}</fieldset>` : ""}
      ${etiqueta ? html`<fieldset class="modos" data-balanca><legend>Qual destes está escrito na etiqueta?</legend><div class="chips">
        <button type="button" class="chip" data-etiqueta="kg">Peso ${etiqueta.kg.toFixed(3).replace(".", ",")} kg</button><button type="button" class="chip" data-etiqueta="valor">Total ${euro(etiqueta.valor)}</button><button type="button" class="chip" data-etiqueta="nenhum">Nenhum</button></div></fieldset>` : ""}
      ${vezes > 1 ? html`<p class="nota">Este código é do pack de ${vezes}. No ${loja(lojaId).nome} só conheço o artigo solto, por isso conto ${vezes}. Confirma o total com o preço do pack.</p>` : ""}
      ${campo(peso ? "Preço por kg na etiqueta" : vezes > 1 ? "Preço de cada um" : "Preço na etiqueta", "preco", precoIni, { tipo: "numero", sufixo: "€", ajuda: oferta ? "Se for diferente, escreve o que está na prateleira" : "" })}
      ${oferta ? html`<div data-promo hidden>${visto("É uma promoção", "promocao", false, { ajuda: "O preço normal fica guardado" })}</div>` : ""}
      ${!oferta && (!p || p.metrica === "kg" || etiqueta) ? visto("É vendido ao peso", "a_peso", !!etiqueta, { ajuda: "O preço é por kg" }) : ""}
      ${comMedida && p.metrica !== "un" ? campo("Quanto traz cada embalagem", "conteudo", (item && emMetrica(item)) || 1, { tipo: "numero", sufixo: POR[p.metrica], se: p.metrica === "kg" || etiqueta ? "a_peso=false" : undefined }) : ""}
      ${peso || !oferta ? html`<div class="lado" ${peso ? "" : html`data-se="a_peso=true"`}>${campo("Peso", "kg", item?.real?.kg ?? null, { tipo: "numero", sufixo: "kg" })}${campo("Valor da etiqueta", "valor", item?.real?.valor ?? null, { tipo: "numero", sufixo: "€" })}</div>
        <p class="nota" ${peso ? "" : html`data-se="a_peso=true"`}>${etiqueta ? "Compara com a etiqueta. Se o total não for igual, corrige o preço por kg." : "Basta um dos dois. O valor da etiqueta da balança é o mais certo."}</p>` : ""}
      ${peso ? "" : html`<div ${oferta || (p && p.metrica !== "kg" && !etiqueta) ? "" : html`data-se="a_peso=false"`} class="quantos">${campo(jaVai ? "Quantos levas ao todo" : "Quantos levas", "n", quantos, { tipo: "numero" })}
        <button type="button" class="btn redondo" data-soma="-1" aria-label="Menos um">−</button><button type="button" class="btn redondo" data-soma="1" aria-label="Mais um">+</button></div>`}
      <div data-conta role="status"></div>
      ${item?.extra && k ? html`<div class="acoes">${item.extra.de ? html`<button type="button" class="btn" data-fav>★ Guardar nos favoritos</button>` : ""}<button type="button" class="btn perigo" data-retirar>Retirar da compra</button></div>` : ""}
      ${item && !item.extra && k && !riscado ? html`<button type="button" class="btn perigo" data-nao-ha>Não há na loja: retirar da lista</button>` : ""}
      ${item && !item.extra && item.fixo && k ? html`<button type="button" class="btn" data-repor>Voltar ao plano da app</button>` : ""}`,
    aoAbrir: (form, d) => {
      vigiarImagens(form);
      const f = form.elements;
      let mexido = false;
      const submeter = form.querySelector("[type=submit]");
      const mostrar = () => {
        const v = lerNumero(f.preco.value);
        const promo = form.querySelector("[data-promo]");
        if (promo) promo.hidden = !(v > 0 && v < precoIni);
        if (f.modo) submeter.textContent = f.modo.value === "preco" ? "Guardar preço" : "Pôr no carrinho";
        const outro = form.querySelector("[data-outro]");
        if (outro) outro.textContent = f.modo?.value === "preco" ? "Guardar e ler outro" : "Pôr e ler outro";
        const quantos = form.querySelector(".quantos");
        if (quantos && jaVai) quantos.querySelector("label span").textContent = f.modo.value === "mais-um" ? "Quantos levas ao todo" : "Quantos levas";
        form.querySelector("[data-conta]").innerHTML = conta(form);
      };
      /** Peso e valor acompanham-se um ao outro. */
      const acertar = () => {
        const porKg = lerNumero(f.preco.value);
        if (!f.kg || !(porKg > 0)) return;
        const o = { a_peso: true, preco_normal: porKg };
        const b = pesar(o, ultimo === "valor" ? { valor: lerNumero(f.valor.value) } : { kg: lerNumero(f.kg.value) });
        const outro = ultimo === "valor" ? "kg" : "valor";
        f[outro].value = b ? texto(b[outro]) : "";
      };
      const usarEtiqueta = (t) => {
        // O que vem no código é certo: fica fixo, e o que se acerta é o preço por kg.
        const certo = t !== "nenhum";
        tipoEtiqueta = certo ? t : null;
        f.kg.readOnly = f.valor.readOnly = certo;
        if (certo) { ultimo = t; f[t].value = texto(etiqueta[t]); acertar(); } else f.kg.value = f.valor.value = "";
        form.querySelectorAll("[data-etiqueta]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.etiqueta === t)));
        mostrar();
      };
      form.addEventListener("input", (ev) => {
        if (["kg", "valor"].includes(ev.target.name)) ultimo = ev.target.name;
        if (["kg", "valor", "preco"].includes(ev.target.name)) acertar();
        if (ev.target.name === "n") mexido = true;
        if (ev.target.name === "modo" && f.n && !mexido) f.n.value = f.modo.value === "lista" ? doPlano : f.modo.value === "mais-um" ? levava + vezes : vezes;
        mostrar();
      });
      form.addEventListener("click", async (ev) => {
        const b = ev.target.closest("button");
        if (b?.dataset.soma) { f.n.value = Math.max(1, Math.round(lerNumero(f.n.value) || 0) + Number(b.dataset.soma)); mexido = true; mostrar(); }
        if (b?.matches("[data-outro]")) { try { await guardar(form); d.fechar(); setTimeout(() => lerNaLoja(lojaId), 300); } catch (x) { d.erro(x.message); } }
        if (b?.dataset.etiqueta && f.kg) usarEtiqueta(b.dataset.etiqueta);
        if (b?.matches("[data-so]")) { try { await guardar(form, false); d.fechar(); } catch (x) { d.erro(x.message); } }
        // Não havia na loja: sai desta compra (o favorito e as escolhas do produto ficam) e as contas refazem-se.
        const naoHa = b?.matches("[data-nao-ha]");
        if (naoHa && !confirm(`Não há ${titulo} no ${loja(lojaId).nome}?\n\nSai da lista desta compra e as contas são refeitas.`)) return;
        if (naoHa || b?.matches("[data-retirar]")) {
          alterar((e) => { for (const x of riscadoDe(e, item)) delete e.riscados[x]; e.lista = e.lista.filter((i) => chaveItem(i) !== chaveItem(item)); });
          d.fechar();
          toast(naoHa ? "Retirado. Contas refeitas" : "Retirado da compra");
        }
        if (b?.matches("[data-repor]")) {
          alterar((e) => { for (const x of riscadoDe(e, item)) tirarDoCarrinho(e, x); const i = e.lista.find((x) => chaveItem(x) === chaveItem(item)); delete i.oferta; delete i.real; delete i.fixo; });
          d.fechar();
        }
        if (b?.matches("[data-fav]")) {
          const { produto_id, variante } = item.extra.de;
          alterar((e) => { const x = e.db.produtos.find((y) => y.id === produto_id); if (x) x.favorito = [...(x.favorito ?? []).filter((y) => y.variante !== variante), { variante, quantidade: x.quantidade_padrao || 1, unidade: x.metrica }]; }, { contas: false });
          toast("Guardado nos favoritos");
        }
      });
      const balanca = form.querySelector("[data-balanca]");
      if (balanca && !f.kg) balanca.hidden = true; // vendido à unidade
      if (etiqueta && f.kg && tipo) usarEtiqueta(tipo); else mostrar();
    },
    guardar: (f) => guardar(f),
  });
}

/** Guarda a que artigo corresponde um código, para da próxima vez aparecer logo. Passa também para os outros telemóveis. */
function aprender(e, codigo, lojaId, o, p, tipo, daBalanca) {
  const { id } = lerCodigo(codigo, lojaId);
  let c = e.db.codigos.find((x) => x.id === id);
  if (!c) e.db.codigos.push(c = { id, em: {} });
  Object.assign(c, { nome: o.nome || p?.nome || "", produto_id: p && !p.id.startsWith("extra-") ? p.id : c.produto_id ?? null, variante: o.variante ?? null, em: { ...c.em, [lojaId]: limpa(o) } }, tipo && { tipo });
  if (daBalanca && !tipo) delete c.tipo;
}
/** O artigo guardado, com o preço atual se a app ainda o conhecer. */
async function atualizada(o, codigo, lojaId) {
  const id = o.corrige?.id ?? o.id;
  const viva = ofertas().find((x) => (x.corrige?.id ?? x.id) === id);
  if (viva) return viva;
  if (o.corrige) return o;
  const eEste = (x) => id === `art-${x.loja}-${x.id}`;
  let a = lidos.artigos?.artigos.find(eEste);
  // Não vem nos corredores: vê-se na leitura artigo a artigo, sem fazer esperar quem está na loja.
  if (!a && id.startsWith("art-")) {
    const pelaLeitura = lojaId === "auchan" ? artigoDoCodigo(codigo).then((x) => (x && eEste(x) ? x : null)) : carregarNomes([lojaId]).then(() => todosArtigos().find(eEste));
    a = await Promise.race([pelaLeitura.catch(() => null), new Promise((r) => setTimeout(r, 5000, null))]);
  }
  return a ? ofertaDoArtigo(a) : o;
}

const lerNaLoja = (lojaId) => { carregarArtigos().catch(() => {}); lerCodigoDeBarras((c) => identificar(c, lojaId)); };
async function identificar(codigo, lojaId) {
  const { id, etiqueta } = lerCodigo(codigo, lojaId);
  toast("A procurar o artigo…");
  const falhou = await carregarArtigos().then(() => false, () => true);
  const c = estado.db.codigos.find((x) => x.id === id);
  // Se noutro artigo desta loja a etiqueta traz o valor (ou o peso), nesta também.
  const tipo = c?.tipo ?? (etiqueta && estado.db.codigos.find((x) => x.tipo && x.id.startsWith(`${id.slice(0, lojaId.length + 3)}`))?.tipo) ?? (etiqueta && tipoDaEtiqueta(codigo, lojaId)) ?? null;
  // Um preço guardado de outro tamanho (o da unidade e não o do pack) não serve para este código.
  if (c?.em?.[lojaId] && (etiqueta || vezesNoCodigo(c.embalagem, c.em[lojaId].embalagem) !== 0)) return formArtigo({ lojaId, oferta: await ofertaNaHora(await atualizada(c.em[lojaId], codigo, lojaId)), codigo, etiqueta, tipo });
  const a = !etiqueta ? await artigoDoCodigo(codigo) : lojaId === "auchan" ? await artigoDoCodigo(codigoSemPeso(codigo)).catch(() => null) : null;
  // No Continente: o artigo que já se sabe ter este código, ou o igual ao que o Auchan tem com ele. Confirma-se sempre.
  const no = lojaId === "continente" && !etiqueta ? artigoComCodigo(codigo) ?? (a && codigosIguais(artigosDoAtalho(), [{ ...a, codigo }]).artigos[0]) : null;
  if (no) return formArtigo({ lojaId, oferta: ofertaDoArtigo(no), codigo, etiqueta, tipo });
  if (a && a.loja === lojaId) return formArtigo({ lojaId, oferta: await ofertaNaHora(ofertaDoArtigo(a)), codigo, etiqueta, tipo });
  const f = etiqueta || a?.nome || c?.nome ? null : await nomeDoCodigo(codigo);
  escolherArtigo(lojaId, { codigo, etiqueta, tipo, embalagem: etiqueta ? null : c?.embalagem ?? a?.embalagem ?? null, marca: c?.marca ?? "", conhecido: a?.nome ?? c?.nome ?? ([f?.nome, f?.marca].filter(Boolean).join(" · ") || null), propria: a || c?.nome || etiqueta ? null : marcaPropriaDoCodigo(codigo, f), produto_id: c?.produto_id ?? (a && ofertaDoArtigo(a).produto_id) ?? null, falhou });
}

/** Com etiqueta da balança, o que se leva é ao peso, mesmo que as contas contassem com a embalagem. Sem preço ao peso, escreve-se o da etiqueta. */
const aoPeso = ({ item, oferta }, lojaId) => (pesavel(oferta) ? oferta : ofertas()
  .filter((o) => o.loja === lojaId && pesavel(o) && o.produto_id === item.produto_id && (o.variante ?? null) === (item.variante ?? null)).sort((a, b) => precoPorKg(a) - precoPorKg(b))[0] ?? null);

/** Escolher o artigo pelo nome: para juntar um fora do plano, ou para ensinar um código novo. */
function escolherArtigo(lojaId, { codigo = null, etiqueta = null, tipo = null, conhecido = null, produto_id = null, propria = null, falhou = false, embalagem = null, marca = "" } = {}) {
  const nomeLoja = loja(lojaId).nome;
  const daLoja = () => [...todosArtigos().filter((a) => a.loja === lojaId),
    ...estado.db.ofertas.filter((o) => o.loja === lojaId && !o.corrige && !lidos.lojas[lojaId]?.lido && produto(o.produto_id)).map((o) => ({ ...o, nome: o.nome || nomeCompleto(produto(o.produto_id), o.variante) }))];
  let mostrados = [];
  const ladrilho = (x, i) => html`<li><button type="button" class="ladrilho sugestao" data-i="${i}">${foto(x.oferta)}<span class="nome">${x.nome}</span>${x.nota ? html`<small>${x.nota}</small>` : ""}<b>${x.oferta ? html`${euro(precoDe(x.oferta))}${x.oferta.a_peso ? "/kg" : ""}` : "sem preço"}</b></button></li>`;
  /** Sabendo o tamanho do código, só servem os artigos iguais, ou o solto se o código for do pack. */
  const serve = (o) => !embalagem || !o || vezesNoCodigo(embalagem, o.embalagem) !== 0;
  /** Os artigos desta loja com o nome e o tamanho que o código já tem; primeiro os da marca e os do tamanho exato. */
  const daMarca = (a) => !!marca && semAcentos(`${a.marca} ${a.nome}`).includes(semAcentos(marca));
  const conhecidos = () => (embalagem && conhecido ? encurtarAte(conhecido, (t) => sugerir(daLoja(), t, 60).filter((a) => vezesNoCodigo(embalagem, a.embalagem) > 0))
    .sort((a, b) => daMarca(b) - daMarca(a) || vezesNoCodigo(embalagem, a.embalagem) - vezesNoCodigo(embalagem, b.embalagem)).slice(0, 6) : []);
  /** O que falta apanhar da lista nesta loja, que é o mais provável quando se lê um código. */
  const planeados = () => {
    const r = calculo.resultado;
    const aqui = new Set((r?.divisao.lojas.find((x) => x.loja === lojaId)?.linhas ?? []).map((x) => chaveItem(x)));
    const com = (r?.lojas.find((x) => x.loja === lojaId)?.linhas ?? []).map((x) => ({ item: estado.lista.find((i) => chaveItem(i) === chaveItem(x)), oferta: ofertaPorId(x.oferta_id), n: x.embalagens }));
    const sem = (r?.pendentes.find((x) => x.loja === lojaId)?.itens ?? []).map((i) => ({ item: estado.lista.find((x) => chaveItem(x) === chaveItem(i)), oferta: null, n: 1 }));
    return [...com, ...sem].filter((x) => x.item && !riscadoDe(estado, x.item).length && serve(x.oferta))
      .map((x) => ({ ...x, nome: nomeCompleto(produto(x.item.produto_id), x.item.variante), nota: [x.oferta?.nome, tamanho(x.oferta?.embalagem, x.oferta?.a_peso)].filter(Boolean).join(" · "),
        primeiro: (x.item.produto_id === produto_id) * 4 + (!!etiqueta && pesavel(x.oferta)) * 2 + aqui.has(chaveItem(x.item)) }))
      .sort((a, b) => b.primeiro - a.primeiro);
  };
  abrirDialogo({
    titulo: codigo ? "Que artigo é este?" : `Juntar artigo · ${nomeLoja}`,
    corpo: html`${codigo ? html`<p class="nota">${conhecido ? html`Este código é de <b>${conhecido}${embalagem ? ` · ${tamanho(embalagem)}` : ""}</b>, mas ainda não sei o preço no ${nomeLoja}.` : "Ainda não conheço este código."} Escolhe o artigo uma vez e fica guardado para as próximas.${embalagem ? "" : " O pack e a unidade têm códigos diferentes: escolhe o do tamanho que tens na mão."}</p>` : ""}
      ${propria && propria.loja !== lojaId ? html`<p class="nota">Este código é de marca própria do ${loja(propria.loja).nome}.</p>` : ""}
      ${falhou ? html`<p class="alerta">Sem internet: só posso mostrar o que já estava neste telemóvel.</p>` : ""}
      <label class="campo"><span>Nome do artigo</span><span class="com-x"><input type="search" name="termo" autocomplete="off" placeholder="Ex.: iogurte grego" value=""><button type="button" class="limpar" data-limpar aria-label="Apagar o que escrevi">✕</button></span></label>
      <div data-lista></div>
      <button type="button" class="btn largo" data-mao>Não está aqui: escrever nome e preço</button>`,
    aoAbrir: (form, d) => {
      vigiarImagens(form);
      const caixa = form.querySelector("[data-lista]");
      const mostrar = () => {
        const t = form.elements.termo.value.trim();
        mostrados = t.length > 1 ? (etiqueta ? sugerir(daLoja(), t, 40).sort((a, b) => pesavel(b) - pesavel(a)).slice(0, 18) : sugerir(daLoja(), t, 18)).map((a) => ({ oferta: a, nome: a.nome, nota: [a.marca, tamanho(a.embalagem, a.a_peso)].filter(Boolean).join(" · ") })) : codigo ? planeados() : [];
        // Marca própria desta loja: os artigos dela que podem ser este vêm primeiro.
        const estes = t.length > 1 ? [] : (propria?.loja === lojaId ? propria.artigos() : conhecidos()).map((a) => ({ oferta: a, nome: a.nome, nota: [propria ? "" : a.marca, tamanho(a.embalagem, a.a_peso)].filter(Boolean).join(" · ") }));
        const resto = mostrados;
        mostrados = [...estes, ...resto];
        caixa.innerHTML = mostrados.length ? html`${estes.length ? html`<h3>É ${estes.length > 1 ? "algum destes" : "este"}?</h3><ul class="ladrilhos">${estes.map(ladrilho)}</ul>` : ""}
          ${t.length > 1 || !resto.length ? "" : html`<h3>Da tua lista</h3>`}<ul class="ladrilhos">${resto.map((x, i) => ladrilho(x, estes.length + i))}</ul>`
          : t.length > 1 ? html`<p class="nota">${lidos.artigos ? `Não encontrei esse nome no ${nomeLoja}.` : "A ir buscar os artigos…"}</p>` : "";
      };
      form.elements.termo.addEventListener("input", mostrar);
      form.addEventListener("click", (ev) => {
        const i = ev.target.closest("[data-i]")?.dataset.i;
        if (i !== undefined) {
          const x = mostrados[i];
          d.fechar();
          formArtigo({ lojaId, codigo, etiqueta, tipo, ...(x.item ? { item: x.item, oferta: etiqueta ? aoPeso(x, lojaId) : x.oferta, n: x.n } : { oferta: ofertaDoArtigo(x.oferta) }) });
        }
        if (ev.target.closest("[data-mao]")) { const t = form.elements.termo.value.trim(); d.fechar(); formArtigo({ lojaId, codigo, etiqueta, tipo, nome: t || conhecido || "" }); }
      });
      mostrar();
      if (!lidos.artigos) carregarArtigos().catch(() => {}).then(mostrar);
      carregarNomes([lojaId]).then(() => { if (form.isConnected) mostrar(); }).catch(() => {});
    },
  });
}

export const acoes = {
  artigo: (el) => {
    const { k, o, loja: lojaId, n } = el.dataset;
    const chave = k.split("|").slice(2).join("|");
    formArtigo({ lojaId, k, n: Number(n) || 1, item: estado.lista.find((i) => chaveItem(i) === chave), oferta: (o && ofertaPorId(o)) || null });
  },
  "ler-codigo": (el) => lerNaLoja(el.dataset.loja),
  "juntar-artigo": (el) => escolherArtigo(el.dataset.loja),
};
