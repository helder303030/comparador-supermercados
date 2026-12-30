// Preço na hora: ao juntar um produto, ou ao abrir a app, vê na página da loja o preço dos artigos que contam para a lista.
// Só com o interruptor ligado. Quem abre as páginas é o intermediário (intermediario/worker.js), que só responde às contas autorizadas.
import { estado, recalcular, aoMudar } from "./estado.js";
import { hoje, dataHora } from "./util.js";
import { nuvem, aoMudarNuvem, sessaoGoogle } from "./nuvem.js";
import { ofertas, vistos, guardarVisto } from "./precos.js";
import { favoritos } from "./listas.js";
import { chaveArtigo, chaveProduto, comPrecoVisto, porConfirmar } from "../motor/index.js";

const ENDERECO = "https://precos-na-hora.helder303030.workers.dev/artigo?url=";
const LOJAS = ["auchan", "pingo-doce"]; // o Continente não deixa ler automaticamente
const HORA = 36e5;
const PAUSA = 700; // entre dois artigos da mesma loja
const falhas = new Map(); // artigo → até quando não se tenta
const paradas = new Map(); // loja → até quando não se pede nada
const na = { aVer: false, feitos: 0, total: 0, quando: 0, faltam: 0 };
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
const livre = (mapa, k) => !(mapa.get(k) > Date.now());
/** Escolha da pessoa, igual em todos os telemóveis. Desligado: contam os preços das leituras do dia. */
export const naHoraLigado = () => estado?.db.definicoes.preco_na_hora === true;
const pronta = () => naHoraLigado() && nuvem.fase === "ligado" && document.visibilityState === "visible" && navigator.onLine !== false;

/** Vê um artigo agora. Devolve true se ficou com o preço certo. */
async function ver({ chave, loja, url }) {
  let r;
  try {
    const sessao = await sessaoGoogle();
    if (!sessao) throw new Error("sem sessão");
    r = await (await fetch(ENDERECO + encodeURIComponent(url), { headers: { Authorization: `Bearer ${sessao}` }, signal: AbortSignal.timeout(20000) })).json();
  } catch { paradas.set(loja, Date.now() + 2 * 6e4); return false; }
  // A loja recusou: não se insiste.
  if (r.erro === "recusado" || r.erro === "conta" || r.erro === "sem_autorizacao") paradas.set(loja, Date.now() + HORA / 2);
  if (r.erro || (!r.artigo && r.visto)) { falhas.set(chave, Date.now() + HORA / 6); return false; }
  const a = r.artigo;
  guardarVisto(chave, { quando: Date.now(), dia: hoje(), ...(a ? { preco_normal: a.preco_normal, preco_imediato: a.preco_imediato, a_peso: a.a_peso, esgotado: a.esgotado } : { esgotado: true }) });
  return true;
}

const velho = (horas) => (chave) => !(Date.now() - vistos()[chave]?.quando < horas * HORA);
const lojasLivres = () => LOJAS.filter((l) => estado.db.lojas.some((x) => x.id === l) && livre(paradas, l));
/** Primeiro a lista (preço com mais de 1 hora), depois os favoritos (mais de 3 horas). */
function faltam(soLista = false, lojas = lojasLivres()) {
  const riscado = (i) => Object.keys(estado.riscados).some((k) => k.endsWith(`|${chaveProduto(i.produto_id, i.variante)}`));
  const { produtos } = estado.db;
  const da = (itens, horas) => porConfirmar(itens, produtos, ofertas(), lojas, (k) => velho(horas)(k) && (soLista || livre(falhas, k)));
  const lista = da(estado.lista.filter((i) => !riscado(i)), 1);
  return lista.length || soLista ? lista : da(favoritos(estado), 3);
}

async function confirmar() {
  if (na.aVer || !pronta()) return;
  let volta = faltam();
  if (volta.length) {
    Object.assign(na, { aVer: true, feitos: 0, total: 0 });
    try {
      // Cada volta pode mudar o mais barato: vê-se também esse, até os que ganham estarem todos confirmados.
      for (let n = 0; volta.length && n < 8 && pronta(); n++) {
        na.total += volta.length;
        mostrar();
        const certos = await Promise.all(LOJAS.map(async (l) => {
          let sim = 0;
          for (const a of volta.filter((x) => x.loja === l)) {
            if (!pronta() || !livre(paradas, l)) break;
            if (await ver(a)) sim++;
            na.feitos++;
            mostrar();
            await pausa(PAUSA);
          }
          return sim;
        }));
        if (certos.some(Boolean)) recalcular();
        volta = faltam();
      }
    } finally { na.aVer = false; }
  }
  Object.assign(na, { faltam: faltam(true, LOJAS).length, quando: Date.now() });
  mostrar();
}

let relogio;
/** Junta várias mudanças seguidas numa só ida às lojas. */
export function verPrecosDaLista() {
  clearTimeout(relogio);
  relogio = setTimeout(() => confirmar().catch(console.error), 1200);
}
export function iniciarNaHora() {
  aoMudar(verPrecosDaLista);
  aoMudarNuvem(verPrecosDaLista);
  document.addEventListener("visibilitychange", verPrecosDaLista);
  setInterval(verPrecosDaLista, 10 * 6e4);
}

/** A oferta com o preço deste momento, para quem acabou de ler o código na loja. Não faz esperar mais de 5 segundos. */
export async function ofertaNaHora(o) {
  const chave = chaveArtigo(o);
  if (!chave || !o.url || !pronta() || !lojasLivres().includes(o.loja)) return o;
  if (velho(1)(chave)) await Promise.race([ver({ chave, loja: o.loja, url: o.url }), pausa(5000)]);
  return velho(1)(chave) ? o : comPrecoVisto(o, vistos()[chave]);
}

function texto() {
  if (!naHoraLigado()) return "Desligado: contam os preços das leituras do dia.";
  if (nuvem.fase === "sem_conta") return "Para funcionar, entra com o Google em Dados.";
  if (na.aVer) return `A ver os preços de agora no Auchan e no Pingo Doce: ${Math.min(na.feitos, na.total)} de ${na.total}…`;
  if (!na.quando || nuvem.fase !== "ligado" || !estado.lista.length) return "";
  const hora = dataHora(new Date(na.quando).toISOString()).split(" às ")[1];
  return na.faltam ? `${na.faltam === 1 ? "Um preço não se conseguiu" : `${na.faltam} preços não se conseguiram`} confirmar agora: conta o último que foi lido.` : `✓ Preços do Auchan e do Pingo Doce confirmados às ${hora}.`;
}
/** O mesmo texto, para as vistas. */
export const linhaNaHora = texto;
const mostrar = () => document.querySelectorAll("[data-na-hora]").forEach((e) => { e.textContent = texto(); e.hidden = !texto(); });
