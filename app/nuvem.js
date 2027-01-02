// Ligação ao Firebase: login Google e sincronização em tempo real.
import * as config from "../firebase-config.js";
import { estado, receber, aoAlterar } from "./estado.js";
import { COLECOES, iguais, fatias, aplicarOps, parcial, paraEstado, temDados, fundir, vazio } from "./sincronizacao.js";

const LIGADO = "comparador-ligado"; // este aparelho já juntou os seus dados aos do servidor
const FILA = "comparador-fila"; // alterações feitas antes de a ligação estar pronta
const ouvintes = new Set();
/** fase: a_abrir | sem_conta | a_ligar | ligado | sem_internet | sem_acesso | erro */
export const nuvem = { fase: "a_abrir", email: null, detalhe: "" };
/** Devolve a função que deixa de ouvir. */
export const aoMudarNuvem = (f) => { ouvintes.add(f); return () => ouvintes.delete(f); };
let recebeu = false; // já chegaram os dados desta ligação
/** Pode mexer-se sozinha nos dados: já tem os da conta, ou este aparelho nunca teve conta. */
export const emDia = () => recebeu || (nuvem.fase === "sem_conta" && !localStorage.getItem(LIGADO));
/** Espera que a ligação esteja feita (ou que se saiba que não há), no máximo 8 segundos. */
export const ligacaoPronta = () => new Promise((fim) => {
  let parar = () => {};
  const acabar = () => { clearTimeout(relogio); parar(); fim(); };
  const relogio = setTimeout(acabar, 8000);
  const ver = () => { if (!["a_abrir", "a_ligar"].includes(nuvem.fase)) acabar(); };
  parar = aoMudarNuvem(ver);
  ver();
});
const mudar = (x) => { Object.assign(nuvem, x); ouvintes.forEach((f) => f()); };

let fb, auth, bd;
let ativa = false;
let sessao = 0; // invalida respostas de uma ligação anterior
let desligar = [];
let remoto = vazio();

/** Para quem guarda outras coisas à parte (artigos do Continente): null se não houver ligação. */
export const ligacao = () => (ativa ? { fb, bd } : null);

const lerFila = () => JSON.parse(localStorage.getItem(FILA) ?? "[]");
const porNaFila = (ops) => localStorage.setItem(FILA, JSON.stringify([...lerFila(), ...ops]));

aoAlterar((ops) => {
  if (!ops.length) return;
  if (ativa) enviar(ops).catch((e) => { porNaFila(ops); falhou(e); });
  else if (localStorage.getItem(LIGADO)) porNaFila(ops);
});

function falhou(e) {
  console.error(e);
  parar();
  mudar(e.code === "permission-denied" ? { fase: "sem_acesso" }
    : e.code === "unavailable" ? { fase: "sem_internet" } : { fase: "erro", detalhe: e.code ?? e.message });
}
/** Uma falha de rede não pode deixar o telemóvel desligado até a app ser reaberta. */
const religar = () => { if (!ativa && ["erro", "sem_internet"].includes(nuvem.fase) && auth?.currentUser) ligar(); };
setInterval(religar, 30000);
addEventListener("online", religar);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") religar(); });

function parar() {
  sessao++;
  ativa = false;
  recebeu = false;
  desligar.forEach((f) => f());
  desligar = [];
}

/** Envia em lotes, pela ordem recebida. Sem internet, o Firestore guarda e envia mais tarde. */
async function enviar(ops) {
  aplicarOps(remoto, ops);
  await mandar(ops);
}
/** Uma alteração que o servidor não aceite não pode travar as outras: isola-se e segue o resto. */
async function mandar(ops) {
  try { await Promise.all(lotesDe(ops)); } catch (e) {
    if (e.code !== "invalid-argument") throw e;
    if (ops.length === 1) { console.error("Alteração recusada pelo servidor", ops[0].c, ops[0].id, e); return; }
    const meio = Math.ceil(ops.length / 2);
    await mandar(ops.slice(0, meio));
    await mandar(ops.slice(meio));
  }
}
function lotesDe(ops) {
  const lotes = [];
  for (let i = 0; i < ops.length; i += 400) {
    const lote = fb.writeBatch(bd);
    const registos = {}; // todos os de um produto vão numa só escrita: o plano gratuito conta-as
    for (const { c, id, d, campos } of ops.slice(i, i + 400)) {
      if (c === "historico") {
        const [produto, registo] = id.split("/");
        (registos[produto] ??= {})[registo] = d ?? fb.deleteField();
      } else if (d && campos) lote.set(fb.doc(bd, c, id), parcial(d, campos, fb.deleteField()), { mergeFields: campos });
      else if (d) lote.set(fb.doc(bd, c, id), d);
      else lote.delete(fb.doc(bd, c, id));
    }
    for (const [produto, r] of Object.entries(registos)) lote.set(fb.doc(bd, "historico", produto), { registos: r }, { merge: true });
    lotes.push(lote.commit());
  }
  return lotes;
}

function documentos(c, snap) {
  const m = new Map();
  snap.forEach((d) => {
    if (c !== "historico") m.set(d.id, d.data());
    else for (const [k, r] of Object.entries(d.data().registos ?? {})) m.set(`${d.id}/${k}`, r);
  });
  return m;
}

async function primeiraVez() {
  const snaps = await Promise.all(COLECOES.map((c) => fb.getDocsFromServer(fb.collection(bd, c))));
  remoto = Object.fromEntries(COLECOES.map((c, i) => [c, documentos(c, snaps[i])]));
  if (temDados(remoto)) {
    const r = await fetch(new URL("../data/db.json", import.meta.url));
    if (!r.ok) throw new Error("Não foi possível ler o catálogo inicial.");
    await enviar(fundir(estado, remoto, await r.json()));
  } else {
    // As definições vão no fim: só com elas o servidor conta como completo.
    const ops = Object.entries(fatias(estado)).flatMap(([c, m]) => [...m].map(([id, d]) => ({ c, id, d })));
    const ultima = (o) => o.c === "config" && o.id === "definicoes";
    await enviar(ops.filter((o) => !ultima(o)));
    await enviar(ops.filter(ultima));
  }
  localStorage.setItem(LIGADO, "1");
}

async function ligar() {
  parar();
  const minha = sessao;
  mudar({ fase: "a_ligar", detalhe: "" });
  try {
    if (!localStorage.getItem(LIGADO)) {
      const antes = estado;
      await primeiraVez();
      if (minha !== sessao) return;
      if (estado !== antes) return ligarDeNovo(); // mexeram na app a meio: juntar também isso
    }
    ativa = true;
    const fila = lerFila();
    localStorage.removeItem(FILA);
    if (fila.length) enviar(fila).catch((e) => { porNaFila(fila); falhou(e); });
    ouvir(minha);
  } catch (e) {
    if (minha === sessao) falhou(e);
  }
}
function ligarDeNovo() {
  localStorage.removeItem(LIGADO);
  return ligar();
}

function ouvir(minha) {
  const prontas = new Set();
  const novo = vazio();
  let relogio;
  const atualizar = () => {
    if (minha !== sessao || prontas.size < COLECOES.length || !temDados(remoto)) return;
    receber(paraEstado(remoto, estado));
    if (!recebeu && nuvem.fase === "ligado") { recebeu = true; mudar({}); }
  };
  desligar = COLECOES.map((c) => fb.onSnapshot(fb.collection(bd, c), { includeMetadataChanges: true }, (snap) => {
    if (minha !== sessao) return;
    const { fromCache } = snap.metadata;
    if (c === "config") mudar({ fase: fromCache ? "sem_internet" : "ligado" });
    if (fromCache && snap.empty && !prontas.has(c)) return; // cache vazia não significa servidor vazio
    // O eco do que se acabou de mudar aqui não traz nada de novo: não se volta a comparar tudo.
    if (recebeu && prontas.has(c)) {
      const mudancas = snap.docChanges();
      if (!mudancas.length || (c !== "historico" && mudancas.every(({ type, doc }) => (type === "removed" ? !remoto[c].has(doc.id) : remoto[c].has(doc.id) && iguais(remoto[c].get(doc.id), doc.data()))))) return;
    }
    novo[c] = documentos(c, snap);
    if (prontas.has(c)) remoto[c] = novo[c];
    else {
      prontas.add(c);
      if (prontas.size === COLECOES.length) remoto = { ...novo };
    }
    clearTimeout(relogio);
    relogio = setTimeout(atualizar, 40);
  }, (e) => { if (minha === sessao) falhou(e); }));
}

export async function iniciarNuvem() {
  try {
    fb = await import("./vendor/firebase.min.js");
    const app = fb.initializeApp(config.firebaseConfig);
    auth = fb.initializeAuth(app, { persistence: [fb.indexedDBLocalPersistence, fb.browserLocalPersistence],
      popupRedirectResolver: fb.browserPopupRedirectResolver });
    bd = fb.initializeFirestore(app, { ignoreUndefinedProperties: true,
      localCache: fb.persistentLocalCache({ tabManager: fb.persistentMultipleTabManager() }) });
    if (config.emulador) {
      fb.connectAuthEmulator(auth, config.emulador.auth, { disableWarnings: true });
      fb.connectFirestoreEmulator(bd, "127.0.0.1", config.emulador.firestore);
    }
    fb.onAuthStateChanged(auth, (u) => {
      if (u) { mudar({ email: u.email }); ligar(); }
      else { parar(); mudar({ fase: "sem_conta", email: null }); }
    });
  } catch (e) { falhou(e); }
}

/** Tem de ser chamada diretamente por um toque, senão o browser bloqueia a janela. */
export async function entrar() {
  try {
    if (config.emulador) {
      await fb.signInWithCredential(auth, fb.GoogleAuthProvider.credential(JSON.stringify(config.emulador.conta)));
      return null;
    }
    const google = new fb.GoogleAuthProvider();
    google.setCustomParameters({ prompt: "select_account" });
    await fb.signInWithPopup(auth, google);
    return null;
  } catch (e) {
    console.error(e);
    return { "auth/popup-closed-by-user": "A janela foi fechada antes de terminar.", "auth/cancelled-popup-request": null,
      "auth/popup-blocked": "O browser bloqueou a janela do Google. Autoriza pop-ups para este site.",
      "auth/unauthorized-domain": "Este endereço ainda não está autorizado no Firebase.",
      "auth/network-request-failed": "Sem ligação à internet." }[e.code] ?? `Não foi possível entrar (${e.code ?? e.message}).`;
  }
}
/** Prova, para o intermediário dos preços, de que é uma das contas autorizadas. */
export const sessaoGoogle = async () => (await auth?.currentUser?.getIdToken()) ?? null;
export const sair = () => fb.signOut(auth);
export const tentarDeNovo = () => (auth?.currentUser ? ligar() : location.reload());
