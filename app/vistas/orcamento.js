import { linhaNaHora, naHoraLigado } from "../na-hora.js";
import { html, descricao, euro, numero, nomeCompleto, dataPt, dataHora, urlSegura, textoPorque, quanto } from "../util.js";
import { estado, alterar, loja, produto } from "../estado.js";
import { calculo } from "../calculo.js";
import { lidos, ofertaPorId, ofertasDoProduto } from "../precos.js";
import { toast } from "../dialogos.js";
import { formEsteArtigo } from "./este-artigo.js";
import { colarContinente } from "./continente.js";
import { atualizarContinente, haResposta, quantosFaltam } from "./atualizar-continente.js";
import { carrinhoContinente, listaParaOCarrinho } from "./carrinho-continente.js";
import { etiquetaOnde } from "./onde.js";
import { descreverCupao } from "./descontos.js";
import { avisoDaRegiao } from "./folhetos.js";
import { planoPagamento } from "./cartoes.js";
import { chaveArtigo, eProprio, maisPelaQuantidade, porqueGanha } from "../../motor/index.js";
import { podeDividir } from "./lojas.js";
import { faixaTrocar } from "./listas.js";

export const titulo = "Orçamento";
export const precisaCalculo = true;
const nomeItem = (i) => nomeCompleto(produto(i.produto_id), i.variante);
export const qtdTexto = (n, aPeso) => (aPeso ? `${numero(n)} kg` : `${numero(n)}×`);

const nomeDoDesconto = (x) => {
  const c = ["cupao", "cupao_cartao"].includes(x.tipo) && estado.db.cupoes.find((y) => y.id === x.id);
  const nome = c ? `Cupão ${descreverCupao(c)}` : x.tipo === "cashback" ? "Cashback do cartão de crédito" : x.tipo === "artigos" ? "Saldo em cartão dos artigos" : x.nome || "Desconto";
  return html`${x.loja ? `${loja(x.loja).nome}: ` : ""}${nome}${x.tipo === "loja" ? html`<small>saldo para gastar na loja</small>` : x.tipo === "combustivel" ? html`<small>saldo para combustível</small>` : ""}`;
};
/**
 * O preço sem nenhum desconto da pessoa e, ao lado, quanto fica com todos os que estão ligados. Ao abrir, cada desconto
 * desta compra um por um: o primeiro valor menos as parcelas dá sempre o segundo.
 */
export function valores(r, ui, chave) {
  const k = `bonus-${chave}`;
  const ver = (l) => l.map((x) => html`<div data-parcela="${x.valor}"><dt>${nomeDoDesconto(x)}</dt><dd>−${euro(x.valor)}</dd></div>`);
  const naCaixa = r.descontos.filter((x) => ["cupao", "caixa"].includes(x.tipo));
  const depois = r.descontos.filter((x) => !naCaixa.includes(x));
  const ha = r.descontos.length > 0;
  return html`<div class="valores"><div class="par"><div><p>${ha ? "Sai-te a" : "Pagas na caixa"}</p><b>${euro(r.sem_descontos)}</b>${ha ? html`<small>sem descontos</small>` : ""}</div>
    ${ha ? html`<div class="final"><p>Com descontos</p><b>${euro(r.custo_liquido_total)}</b></div>` : ""}</div>
    ${ha ? html`<details data-det="${k}" ${ui.abertos.has(k) ? html`open` : ""}><summary>Ver os descontos</summary>
      ${naCaixa.length ? html`<p class="nota">Ao pagar:</p><dl class="contas">${ver(naCaixa)}<div><dt><b>Pagas</b></dt><dd><b>${euro(r.valor_caixa)}</b></dd></div></dl>` : ""}
      ${depois.length ? html`<p class="nota">Depois de pagares, recebes de volta:</p><dl class="contas">${ver(depois)}</dl>` : ""}
      <dl class="contas total"><div><dt>Descontos todos juntos</dt><dd>−${euro(r.sem_descontos - r.custo_liquido_total)}</dd></div><div><dt>Com os teus descontos, fica-te a</dt><dd>${euro(r.custo_liquido_total)}</dd></div></dl></details>` : ""}</div>`;
}
/** Com uma só loja não é preciso dizer o nome dela em cada desconto. */
const daRecomendacao = ({ recomendacao: x }) => (x.lojas.length > 1 ? x : { ...x, descontos: x.descontos.map(({ loja: _, ...d }) => d) });

/** Ecrãs comuns ao orçamento e à lista por loja quando ainda não há resultado. */
export function semResultado() {
  if (!estado.lista.length) return html`<div class="vazio"><p>A lista de compras está vazia.</p><button class="btn principal" data-ir="lista">Escolher artigos</button></div>`;
  if (calculo.erro) return html`<p class="vazio">Não foi possível calcular: ${calculo.erro}</p>`;
  if (!calculo.resultado) return html`<p class="vazio">A calcular…</p>`;
  if (calculo.resultado.lojas.every((l) => !l.linhas.length)) {
    const p = produto(estado.lista[0].produto_id);
    return html`<div class="vazio"><p>Ainda não há preços para os artigos da lista.</p>
      <button class="btn principal" data-acao="abrir-produto" data-id="${p.id}">Adicionar preço de ${p.nome}</button></div>`;
  }
  return null;
}

/** De quando são os preços lidos de cada loja, e quais têm de ser vistos à mão. */
export function faixaNaHora() {
  const texto = linhaNaHora();
  return html`<section class="cartao"><label class="visto"><input type="checkbox" role="switch" data-muda="na-hora" ${naHoraLigado() ? html`checked` : ""}>
    <span>Ver os preços na hora<small data-na-hora ${texto ? "" : html`hidden`}>${texto}</small></span></label></section>`;
}
function lidosEm() {
  const com = estado.db.lojas.filter((l) => lidos.lojas[l.id]?.lido);
  if (!com.length) return html`<p class="nota">${lidos.fase === "falhou" ? "Não foi possível ir buscar os preços dos sites. Confirma a internet." : "A ir buscar os preços dos sites…"}</p>`;
  const sem = estado.db.lojas.filter((l) => !com.includes(l));
  const velhas = com.filter((l) => Date.now() - Date.parse(lidos.lojas[l.id].lido) > 36 * 36e5);
  return html`${velhas.length ? html`<p class="alerta">Os preços do ${velhas.map((l) => l.nome).join(" e do ")} não são de hoje: a leitura falhou. Confirma na prateleira.</p>` : ""}<p class="nota">Preços das lojas online: ${com.map((l) => `${l.nome}, ${dataHora(lidos.lojas[l.id].lido)}`).join("; ")}.</p>
    ${sem.length ? html`<p class="nota">O ${sem.map((l) => l.nome).join(" e o ")} não deixa ler os preços automaticamente: carrega em “Atualizar Continente”.</p>` : ""}`;
}
const artigo = (x) => {
  const o = ofertaPorId(x.oferta_id);
  const nome = `${descricao(x)}${o && !o.automatico ? `${x.nome || x.marca ? ", " : ""}preço de ${dataPt(o.data)}` : ""}`;
  return !nome ? "" : urlSegura(o?.url) ? html`<a href="${o.url}" target="_blank" rel="noopener noreferrer">${nome}</a> · ` : `${nome} · `;
};

const POR = { kg: "kg", L: "litro", dose: "dose", rolo: "rolo", m: "metro", un: "unidade" };
/** Em cada artigo: onde é mais barato e onde se poupa mais com os descontos ligados. */
function melhorPoupanca(r, ui) {
  const artigos = r.por_artigo ?? [];
  if (!artigos.length) return "";
  const texto = (v, m) => (m ? `${v < 0.2 ? numero(v) : euro(v).replace(/\s?€/, "")} €/${POR[m]}` : euro(v));
  const iguais = (a, k) => a.opcoes.length > 1 && a.opcoes.every((o) => Math.abs(o[k] - a.opcoes[0][k]) < 0.005);
  const onde = (a, o, k) => (iguais(a, k) ? "Igual em todas" : loja(o.loja).nome);
  const comDesconto = artigos.flatMap((a) => a.opcoes).filter((o) => o.com_descontos < o.valor * 0.999);
  // Lojas onde a lista ainda não chega ao valor com que se fez a conta.
  const porChegar = [...new Map(comDesconto.map((o) => [o.loja, o.compras]))].map(([l, compras]) => ({ l, compras, tem: r.lojas.find((x) => x.loja === l).valor_elegivel })).filter((x) => x.tem < x.compras);
  return html`<section class="cartao"><details data-det="poupanca" ${artigos.length <= 6 || ui.abertos.has("poupanca") ? html`open` : ""}><summary>Melhor poupança em cada artigo</summary>
    <ul>${artigos.map((a) => {
      const d = a.melhorComDescontos;
      // A verde, o mais barato dos dois; nenhum se só há uma loja ou se custa o mesmo em todo o lado.
      const ganha = (x, y) => a.opcoes.length > 1 && x <= y + 0.0005 && !(iguais(a, "valor") && iguais(a, "com_descontos") && Math.abs(x - y) < 0.0005);
      const nome = (l) => loja(l).nome;
      const pq = porqueGanha(a);
      const pqd = porqueGanha(a, "com_descontos", "total_com_descontos");
      const porques = [pq && textoPorque(pq, nome), ...maisPelaQuantidade(a).filter((j) => j.igual).map((j) => textoPorque(j, nome)), pqd && pqd.loja !== pq?.loja && `Com os teus descontos: ${textoPorque(pqd, nome)}`].filter(Boolean);
      const verde = (sim) => (sim ? "ganhou" : "");
      return html`<li class="poupar"><b>${nomeItem(a)}</b>
        <div class="escolhas"><div class="${verde(ganha(a.melhor.valor, d.com_descontos))}"><small>Melhor preço</small><span class="${iguais(a, "valor") ? "" : `loja ${a.melhor.loja}`}">${onde(a, a.melhor, "valor")}</span><strong>${texto(a.melhor.valor, a.metrica)}</strong></div>
          <div class="${verde(ganha(d.com_descontos, a.melhor.valor))}"><small>Com os teus descontos</small><span class="${iguais(a, "com_descontos") ? "" : `loja ${d.loja}`}">${onde(a, d, "com_descontos")}</span><strong>${texto(d.com_descontos, a.metrica)}</strong></div></div>
        ${a.opcoes.length > 1 ? html`<small>${a.opcoes.map((o) => `${loja(o.loja).nome}: ${euro(o.total)}${o.com_descontos < o.valor * 0.999 ? `, com descontos fica a ${euro(o.total_com_descontos)}` : ""}`).join(" · ")}</small>` : html`<small>${etiquetaOnde(produto(a.produto_id), estado.lista.find((i) => i.produto_id === a.produto_id && (i.variante ?? null) === a.variante)) || `Só há preço no ${loja(a.melhor.loja).nome}`}.</small>`}${porques.map((t) => html`<small class="porque">${t}</small>`)}</li>`;
    })}</ul>
    ${comDesconto.length ? porChegar.map((x) => html`<p class="alerta">O desconto do ${loja(x.l).nome} só fica assim se chegares a ${euro(x.compras)} de compras lá. Esta lista tem ${euro(x.tem)}.</p>`) : html`<p class="nota">Nenhum dos descontos ligados mexe nestes artigos. Liga as promoções de hoje em Descontos.</p>`}
    </details></section>`;
}

/** Uma loja pode custar mais só por lá se trazer mais quantidade: diz-se em que artigos e quanto, para o total não enganar. */
function trazMais(r, l, fora = []) {
  const t = (r.por_artigo ?? []).filter((a) => !fora.some((x) => x.produto_id === a.produto_id && x.variante === a.variante)).flatMap((a) => {
    const j = [porqueGanha(a), ...maisPelaQuantidade(a)].find((x) => x?.metrica && x.loja === l);
    return j ? [{ mais: j.mais, texto: `${nomeItem(a)}, ${quanto(j.traz, j.metrica)} em vez de ${quanto(j.outra.traz, j.metrica)} (mais ${euro(j.mais)})` }] : [];
  }).sort((a, b) => b.mais - a.mais);
  if (!t.length) return "";
  return html`<small class="porque">Aqui a conta sobe ${euro(t.reduce((s, x) => s + x.mais, 0))} porque trazes mais quantidade, sem pagares mais por ela: ${t.slice(0, 3).map((x) => x.texto).join("; ")}${t.length > 3 ? ` e mais ${t.length - 3}` : ""}.</small>`;
}
/** Onde a loja não tem o artigo escolhido, contou o mais parecido: diz-se sempre qual, e a pessoa decide se serve. */
function osParecidos(l, lojas, ui) {
  if (!l.length) return "";
  const linhas = lojas.flatMap((x) => x.linhas.map((y) => ({ ...y, loja: x.loja })));
  // Lado a lado: o artigo escolhido, onde o há, e o parecido, com o preço por kg, litro, dose ou rolo de cada um.
  const linha = (y) => { const o = ofertaPorId(y.oferta_id); return o ? html`<small>${y.parecido ? "Parecido" : "O teu"}: <span class="loja ${y.loja}">${loja(y.loja).nome}</span> ${descricao(o)}, ${euro(o.preco_imediato ?? o.preco_normal)} <b>${y.texto_preco_unitario}</b></small>` : ""; };
  const par = (x) => linhas.filter((y) => y.produto_id === x.produto_id && (y.variante ?? null) === (x.variante ?? null) && (!y.parecido || y.oferta_id === x.oferta_id)).sort((a, b) => !!a.parecido - !!b.parecido);
  return html`<details class="parecidos" data-det="parecidos" ${ui.abertos.has("parecidos") ? html`open` : ""}><summary>${l.length === 1 ? "1 artigo comparado com um parecido" : `${l.length} artigos comparados com um parecido`}</summary>
    <p class="nota">Essas lojas não têm o artigo ou a marca que escolheste. Contei o mais parecido, só para comparar: não entra na compra sem dizeres que serve.</p>
    <ul>${l.map((x) => { const o = ofertaPorId(x.oferta_id); return o ? html`<li><b>${nomeItem(x)}</b>${par(x).map(linha)}
      ${eProprio(produto(x.produto_id)) ? html`<div class="acoes"><button class="btn" data-acao="parecido-serve" data-id="${x.oferta_id}">Serve-me</button><button class="btn" data-acao="parecido-fora" data-id="${x.oferta_id}">Não serve</button><button class="btn" data-acao="parecido-outro" data-id="${x.oferta_id}">Ver outros</button></div>` : ""}</li>` : ""; })}</ul></details>`;
}
/** Quanto sai cada maneira de comprar a lista toda e a diferença para a mais barata. */
function quantoSai(r, ui) {
  const { opcoes, por_ler, artigos, sem_par, com_escolhas, parecidos = [] } = r.comparacao;
  const semContas = por_ler.map((x) => html`<p class="nota">O ${loja(x.loja).nome} não entra na comparação: ${x.tem ? `só há preço de ${x.tem} de ${x.de} ${x.de === 1 ? "artigo" : "artigos"}` : "ainda não há preços de lá"}.</p>`);
  if (opcoes.length < 2) return "";
  const bonus = opcoes.some((o) => Math.abs(o.com_bonus - o.sem_descontos) >= 0.005);
  const n = (x) => `${x} ${x === 1 ? "artigo" : "artigos"}`;
  const naCaixa = (d) => (Math.abs(d) < 0.005 ? "o mesmo" : `${d > 0 ? "mais" : "menos"} ${euro(Math.abs(d))}`);
  const falta = (x) => [[true, "esgotado"], [false, "não encontrei"]].flatMap(([e, t]) => { const l = x.falta.filter((y) => y.esgotado === e); return l.length ? [`${t} no ${l.map((y) => loja(y.loja).nome).join(" nem no ")}`] : []; }).join(", ");
  return html`<section class="cartao"><h2>Quanto sai em cada opção</h2>
    <p class="nota">${artigos === 1 ? "O mesmo artigo em todos." : `Os mesmos ${artigos} artigos em todos, para ser justo.`}${bonus ? " O valor grande é sem nenhum desconto teu; a ordem já conta com eles." : ""}</p><ul class="opcoes">
    ${opcoes.map((o, i) => html`<li class="linha"><span><b>${o.loja ? `Tudo no ${loja(o.loja).nome}` : "Dividir pelo mais barato"}</b>
        ${o.partes.length > 1 ? o.partes.map((x) => html`<small>${loja(x.loja).nome}: ${euro(x.sem_descontos)} (${n(x.artigos)})</small>`) : ""}
        ${bonus ? html`<small>Com os teus descontos: ${euro(o.com_bonus)}${i && o.mais >= 0.01 ? ` (mais ${euro(o.mais)})` : ""}</small>` : ""}${o.loja ? trazMais(r, o.loja, sem_par) : ""}</span>
      <b>${euro(o.sem_descontos)}<small class="${i ? "a-mais" : "melhor-opcao"}">${i ? naCaixa(o.sem_descontos - opcoes[0].sem_descontos) : "o mais barato"}</small></b></li>`)}</ul>
    ${sem_par.length ? html`<div class="alerta"><b>${sem_par.length === 1 ? "1 artigo não conta aqui" : `${sem_par.length} artigos não contam aqui`}, porque não há em todos:</b>
      <ul class="sem-par">${sem_par.map((x) => html`<li>${nomeItem(x)}: ${falta(x)} (${x.ha.map((y) => `${loja(y.loja).nome}, ${euro(y.valor)}`).join("; ")})</li>`)}</ul></div>` : ""}
    ${osParecidos(parecidos, r.comparacao.lojas, ui)}
    ${com_escolhas ? html`<p class="nota">Aqui comparo também o que marcaste “só” numa loja. A recomendação em cima respeita as tuas escolhas.</p>` : ""}
    ${r.sem_preco.length ? html`<p class="nota">Não conta${r.sem_preco.length === 1 ? "" : "m"} ${n(r.sem_preco.length)} sem preço em nenhuma loja.</p>` : ""}
    ${semContas}</section>`;
}

const semLoja = (r) => r.sem_preco.filter((i) => !r.pendentes.some((x) => x.itens.some((y) => y.produto_id === i.produto_id && y.variante === i.variante)));
function recomendacao(r, ui) {
  const rec = r.recomendacao;
  const nomes = [...new Set([...rec.lojas, ...r.pendentes.map((x) => x.loja)])].map((l) => loja(l).nome);
  // Ir a uma loja por muito pouco: a pessoa decide se deixa para outro dia.
  const poucos = rec.dividir ? r.divisao.lojas.filter((l) => l.linhas.length <= 3 && l.valor_compras < 10) : [];
  return html`<section class="cartao destaque">
    <h2>${nomes.length > 1 ? `Divide entre ${nomes.join(" e ")}` : `Compra tudo no ${nomes[0]}`}</h2>
    ${valores(daRecomendacao(r), ui, "tudo")}
    ${r.divisao.poupanca > 0 ? html`<p>${rec.dividir ? "Poupas" : "Dividir por lojas só pouparia"} <b>${euro(r.divisao.poupanca)}</b>${rec.dividir ? " face a comprar tudo numa só loja." : ", abaixo do teu mínimo."}</p>` : ""}
    ${semLoja(r).length ? html`<p class="alerta">Sem preço em nenhuma loja: ${semLoja(r).map(nomeItem).join(", ")}</p>` : ""}
    ${r.pendentes.map((x) => html`<p class="alerta">Total incompleto: falta o preço de ${x.itens.map(nomeItem).join(", ")}. ${x.itens.length === 1 ? "Vai" : "Vão"} na mesma para a lista do ${loja(x.loja).nome}.</p>`)}
    ${poucos.map((l) => html`<p class="alerta">Vais ao ${loja(l.loja).nome} só por ${l.linhas.length} ${l.linhas.length === 1 ? "artigo" : "artigos"} (${euro(l.valor_compras)}): ${l.linhas.map(nomeItem).join(", ")}. Pode ficar para outro dia.</p>`)}
    <button class="btn principal" data-acao="ver-plano" data-plano="recomendado">${rec.dividir ? "Ver a lista de cada loja" : "Ver lista para a loja"}</button>
    ${podeDividir(r) ? html`<button class="btn largo" data-acao="ver-plano" data-plano="dividir">Ver listas divididas (máxima poupança)</button>` : ""}</section>`;
}

export const aviso = (a) => html`<div class="alerta">${a.produto_id ? html`<b>${produto(a.produto_id).nome}:</b> ` : ""}${a.mensagem}${a.excesso ? ` ${euro(a.excesso)}.` : ""}
  ${a.pedido ? html`<div class="acoes"><button class="btn" data-acao="aproveitar" data-id="${a.produto_id}" data-v="${a.variante ?? ""}" data-q="${a.pedido.quantidade}" data-u="${a.pedido.unidade}">Pôr na lista</button></div>` : ""}</div>`;
/** Na loja, os artigos vêm primeiro: só fica à vista o que mexe com o que se paga; as dicas abrem-se com um toque. */
export function oportunidades(l, ui) {
  const dicas = l.avisos.filter((a) => a.pedido);
  const k = `dicas-${l.loja}`;
  return html`${l.avisos.filter((a) => ["acima_do_teto", "falta_patamar"].includes(a.tipo)).map(aviso)}
    ${dicas.length ? html`<details class="dicas" data-det="${k}" ${ui.abertos.has(k) ? html`open` : ""}><summary>💡 Ver dicas (${dicas.length})</summary>${dicas.map(aviso)}</details>` : ""}`;
}

function botaoContinente() {
  const n = quantosFaltam();
  return html`${n ? html`<button class="btn principal" data-acao="atualizar-continente">Atualizar Continente (${n})</button>` : html`<p class="nota">✓ Preços do Continente vistos hoje</p><button class="btn largo" data-acao="atualizar-continente">${haResposta() ? "Atualizar outra vez, ver a resposta e imagens" : "Atualizar outra vez"}</button><button class="btn" data-acao="colar-continente">Trazer mais preços</button>`}
    ${listaParaOCarrinho().length ? html`<button class="btn largo" data-acao="carrinho-continente">🛒 Encher o carrinho do Continente</button>` : ""}`;
}
/** O valor que se pode comparar entre lojas: só os artigos que há em todas. */
function contaJusta(r, l) {
  const so = r.comparacao.opcoes.filter((o) => o.loja);
  const o = so.find((x) => x.loja === l.loja);
  if (!o || so.length < 2 || !r.comparacao.sem_par.length) return "";
  const min = so.reduce((a, b) => (b.sem_descontos < a.sem_descontos ? b : a));
  const d = o.sem_descontos - min.sem_descontos;
  const n = r.comparacao.artigos;
  return html`<div class="justa"><small>Para comparar: ${n === 1 ? "só o artigo que há em todos" : `só os ${n} artigos que há em todos`}</small><strong>${euro(o.sem_descontos)}</strong>
    <small class="${d < 0.005 ? "melhor-opcao" : ""}">${d < 0.005 ? "o mais barato" : `mais ${euro(d)} do que no ${loja(min.loja).nome}`}</small>${o.com_bonus < o.sem_descontos - 0.005 ? html`<small>Com os teus descontos: <b>${euro(o.com_bonus)}</b></small>` : ""}</div>
    <p class="nota">Com tudo o que há aqui (${l.linhas.length} de ${l.linhas.length + l.em_falta.length + l.fora.filter((x) => !x.comprado).length} artigos):</p>`;
}
/** Se a conta desta loja tem a lista toda ou não. */
function completude(l) {
  const par = l.linhas.filter((x) => x.parecido).length;
  const faltam = l.em_falta.length + l.fora.filter((x) => !x.comprado).length;
  return faltam ? html`<p class="completa falta">${faltam === 1 ? "Falta 1 artigo" : `Faltam ${faltam} artigos`}${l.linhas.length ? ": a conta não está completa" : ""}</p>` : html`<p class="completa">✓ Lista completa${par ? `, ${par === 1 ? "1 é um parecido" : `${par} são parecidos`}` : ""}</p>`;
}
export function desenhar(ui) {
  const vazio = semResultado();
  if (vazio) return html`${faixaTrocar()}${vazio}`;
  const r = calculo.resultado;
  if (!r.comparacao) return html`${faixaTrocar()}${faixaNaHora()}${lidosEm()}${avisoDaRegiao()}${recomendacao(r, ui)}<p class="vazio">A comparar os supermercados…</p>`;
  // A mais barata é a da conta com os mesmos artigos; com preços em falta, nunca leva o selo.
  const primeira = r.comparacao.opcoes.find((o) => o.loja)?.loja ?? r.melhor_loja_unica;
  const ganha = r.comparacao.lojas.some((l) => l.loja === primeira && !l.em_falta.length && !l.fora.length) ? primeira : null;
  return html`${faixaTrocar()}${faixaNaHora()}${lidosEm()}${avisoDaRegiao()}${recomendacao(r, ui)}${quantoSai(r, ui)}${melhorPoupanca(r, ui)}
    <h2 class="titulo-lojas">Se comprasses tudo numa só loja<small>A mesma lista em cada supermercado, com o artigo mais barato que serve em cada um, mesmo o que só compras numa loja.</small></h2>
    ${r.comparacao.lojas.toSorted((a, b) => b.linhas.length - a.linhas.length).map((l) => html`<section class="cartao ${ganha === l.loja ? "melhor" : ""}">
      <h2 class="loja ${l.loja}">${loja(l.loja).nome}${ganha === l.loja ? html` <span class="selo">Mais barato</span>` : ""}</h2>
      ${completude(l)}
      ${contaJusta(r, l)}
      ${l.linhas.length ? valores(l, ui, l.loja) : ""}
      ${trazMais(r, l.loja)}
      ${l.loja === "continente" ? botaoContinente() : ""}
      ${l.em_falta.length ? html`<details data-det="falta-${l.loja}" ${l.em_falta.length <= 6 || ui.abertos.has(`falta-${l.loja}`) ? html`open` : ""}><summary>Sem preço aqui (${l.em_falta.length})</summary>${l.loja === "continente" ? "" : html`<p class="nota">Toca num para ver se é algum dos artigos do ${loja(l.loja).nome}.</p>`}<div class="chips">${l.em_falta.map((i) => html`<button class="chip" data-acao="preco-em-falta" data-id="${i.produto_id}" data-v="${i.variante ?? ""}" data-loja="${l.loja}">+ ${nomeItem(i)}</button>`)}</div></details>` : ""}
      ${l.fora.some((x) => !x.comprado) ? html`<p class="nota">Faltam aqui artigos que só compras noutra loja: ${l.fora.filter((x) => !x.comprado).map((x) => `${nomeItem(x)} (${loja(x.loja).nome}, ${x.valor == null ? "sem preço" : euro(x.valor)})`).join(", ")}.</p>` : ""}
      ${l.avisos.map(aviso)}
      ${l.linhas.length ? html`<details data-det="orc-${l.loja}" ${ui.abertos.has(`orc-${l.loja}`) ? html`open` : ""}><summary>Contas e artigos escolhidos</summary>
        <dl class="contas">${[["Artigos", l.sem_descontos - l.taxa_entrega], ["Taxa de entrega", l.taxa_entrega], ["Conta para bónus", l.valor_elegivel]].filter(([, v], i) => i === 0 || v).map(([t, v]) => html`<div><dt>${t}</dt><dd>${euro(v)}</dd></div>`)}</dl>
        ${planoPagamento(l)}
        <ul>${l.linhas.map((x) => html`<li class="linha"><span>${nomeItem(x)}<small>${x.parecido ? "Parecido: " : ""}${artigo(x)}${x.texto_preco_unitario}</small></span>
          <b>${euro(x.valor)}<small>${qtdTexto(x.embalagens, ofertaPorId(x.oferta_id)?.a_peso)}</small></b></li>`)}</ul></details>` : ""}
    </section>`)}`;
}

export const acoes = {
  "ver-plano": (el, ui) => { ui.plano = el.dataset.plano; ui.ir("lojas"); },
  "atualizar-continente": () => atualizarContinente(),
  "carrinho-continente": () => carrinhoContinente(),
  "colar-continente": () => colarContinente(calculo.resultado?.lojas.find((l) => l.loja === "continente")?.em_falta ?? []),
  // O parecido passa a contar também na compra, e o preço dele atualiza-se todos os dias.
  "parecido-serve": (el) => {
    const o = ofertaPorId(el.dataset.id);
    const n = o && chaveArtigo(o);
    if (!n) return;
    const conhecida = ofertasDoProduto(o.produto_id).find((x) => x.automatico && x.nome && chaveArtigo(x));
    alterar((e) => {
      const p = produto(o.produto_id, e);
      const juntos = p.artigos_juntos?.length ? p.artigos_juntos : conhecida ? [chaveArtigo(conhecida)] : [];
      p.artigos_juntos = [...new Set([...juntos, n])];
    });
    toast(`${loja(o.loja).nome}: “${o.nome}” passa a contar também na compra`);
  },
  "parecido-outro": (el) => { const o = ofertaPorId(el.dataset.id); if (o) return formEsteArtigo(produto(o.produto_id), o.variante ?? null, o.loja); },
  "parecido-fora": (el) => {
    const o = ofertaPorId(el.dataset.id);
    const n = o && chaveArtigo(o);
    if (!n) return;
    alterar((e) => { const p = produto(o.produto_id, e); p.artigos_fora = [...new Set([...(p.artigos_fora ?? []), n])]; });
    toast("Retirado. Vou procurar outro parecido.");
  },
  aproveitar: (el) => {
    alterar((e) => {
      const i = e.lista.find((x) => x.produto_id === el.dataset.id && (x.variante ?? "") === el.dataset.v);
      if (i) Object.assign(i, { quantidade: Number(el.dataset.q), unidade: el.dataset.u });
    });
    toast("Quantidade mudada na lista");
  },
  "preco-em-falta": (el) => {
    const p = produto(el.dataset.id);
    formEsteArtigo(p, el.dataset.v || null, el.dataset.loja);
  },
};
export const mudancas = {
  "na-hora": (el) => alterar((e) => { e.db.definicoes.preco_na_hora = el.checked; }, { contas: false }),
};
