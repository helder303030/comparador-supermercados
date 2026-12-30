// Progresso da leitura de todos os artigos dos sites (ramo "codigos"), mostrado em Dados.
import { html, dataHora, numero } from "./util.js";

const GRUPOS = [
  ["Bebidas", /bebidas-e-garrafeira|aguas-sumos|vinhos|espirituosas|cervejas/],
  ["Mercearia e laticínios", /^alimentacao$|mercearia|bolachas|cafe-cha|iogurtes|leite-e|manteiga|ovos|padaria|take-away/],
  ["Frescos, talho e peixe", /frescos|charcutaria|frutas|talho|peixaria/],
  ["Congelados", /congelados/],
  ["Limpeza", /limpeza/],
  ["Higiene", /higiene/],
  ["Bebé", /bebe/],
  ["Animais", /animais/],
  ["Biológicos e dietéticos", /biologicos|alternativas/],
];
const POR_HORA = 1700; // uma página a cada 2 segundos, em cada loja

/** { seccao: { vistos, total } } do site → grupos com nomes simples, o total e as horas que faltam. */
export function resumirLeitura(seccoes) {
  const grupos = new Map([...GRUPOS.map(([n]) => n), "Outros"].map((n) => [n, { nome: n, vistos: 0, total: 0 }]));
  for (const [s, { vistos, total }] of Object.entries(seccoes)) {
    const g = grupos.get(GRUPOS.find(([, r]) => r.test(s))?.[0] ?? "Outros");
    g.vistos += vistos;
    g.total += total;
  }
  const lista = [...grupos.values()].filter((g) => g.total);
  const soma = (k) => lista.reduce((a, g) => a + g[k], 0);
  const faltam = soma("total") - soma("vistos");
  return { grupos: lista, vistos: soma("vistos"), total: soma("total"), faltam, horas: Math.ceil(faltam / POR_HORA) };
}
const loja = ({ nome, quando, seccoes, novos }) => {
  const r = resumirLeitura(seccoes);
  return html`<h4>${nome}</h4><progress max="${r.total}" value="${r.vistos}" aria-label="Artigos lidos do ${nome}"></progress>
    <p class="nota">${r.faltam ? `${numero(r.vistos)} de ${numero(r.total)} artigos. Faltam cerca de ${r.horas} ${r.horas === 1 ? "hora" : "horas"} de leitura.` : `Tudo lido: ${numero(r.total)} artigos.`} Visto em ${dataHora(quando)}.${novos ? html` <b>${numero(novos)} ${novos === 1 ? "produto novo" : "produtos novos"} nos últimos 7 dias.</b>` : ""}</p>
    <ul class="progresso">${r.grupos.map((g) => html`<li><span>${g.nome}</span><b>${g.vistos >= g.total ? "Pronta ✓" : `${numero(g.vistos)} de ${numero(g.total)}`}</b></li>`)}</ul>`;
};
const PARADA = 2 * 864e5; // corre de 4 em 4 horas: dois dias sem notícias é porque parou
const LER = "https://github.com/helder303030/comparador-supermercados/actions/workflows/codigos.yml";
export const leituraParada = (lojas, agora = Date.now()) => lojas.some((l) => agora - Date.parse(l.quando) > PARADA);
const atualizar = (parada) => html`${parada ? html`<p class="alerta">A leitura parece ter parado. Abre a página abaixo e, se aparecer “Enable workflow”, toca aí primeiro.</p>` : ""}
  <p class="nota">Os produtos novos e os preços entram sozinhos, de 4 em 4 horas. Para não esperar: abre a página, entra no GitHub e toca em “Run workflow” duas vezes.</p>
  <a class="btn" href="${LER}" target="_blank" rel="noopener noreferrer">Procurar produtos novos agora</a>`;
export const mostrarLeitura = (lojas) => (lojas.length ? html`${lojas.map(loja)}${atualizar(leituraParada(lojas))}` : html`<p class="nota">Ainda não há números para mostrar. Precisa de internet; tenta daqui a pouco.</p>`);
