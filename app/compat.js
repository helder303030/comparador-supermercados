// Funções recentes que faltam nos iPhones (e outros telemóveis) com o sistema por atualizar.
// Tem de ser o primeiro import de app/main.js e de app/calculo.worker.js.
const juntar = (alvo, nome, f) => { if (!alvo[nome]) Object.defineProperty(alvo, nome, { value: f, writable: true, configurable: true }); };

// iOS 17.4
juntar(Object, "groupBy", (itens, chave) => {
  const grupos = Object.create(null);
  let i = 0;
  for (const x of itens) (grupos[chave(x, i++)] ??= []).push(x);
  return grupos;
});
// iOS 16
juntar(Array.prototype, "toSorted", function (comparar) { return [...this].sort(comparar); });
juntar(AbortSignal, "timeout", (ms) => {
  const c = new AbortController();
  setTimeout(() => c.abort(), ms);
  return c.signal;
});
// iOS 15.4. Os dados da app são só JSON.
juntar(globalThis, "structuredClone", (x) => (x === undefined ? x : JSON.parse(JSON.stringify(x))));
const at = function (n) { return this[n < 0 ? this.length + n : n]; };
juntar(Array.prototype, "at", at);
juntar(String.prototype, "at", at);

// Se algo falhar ao abrir, mostra o motivo em vez de ficar em "A abrir…".
if (globalThis.document) {
  const mostrar = (e) => {
    const p = document.querySelector("#vista > .vazio");
    if (p?.textContent === "A abrir…") p.textContent = `Não foi possível abrir a app: ${e.message ?? e.reason?.message ?? "erro"}`;
  };
  addEventListener("error", mostrar);
  addEventListener("unhandledrejection", mostrar);
}
