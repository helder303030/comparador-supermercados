// Teste de viabilidade: os sites deixam ler preços numa pesquisa normal?
// Abre o Edge visível, sem sessão iniciada, devagar. Se um site bloquear, regista e passa ao seguinte.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const PESQUISAS = ["arroz agulha", "leite meio gordo", "detergente roupa liquido"];
const SITES = process.env.TESTE_SITES ? JSON.parse(process.env.TESTE_SITES) : [
  ["Continente", "https://www.continente.pt/pesquisa/?q={q}"],
  ["Auchan", "https://www.auchan.pt/pt/pesquisa?q={q}"],
  ["Pingo Doce", "https://www.pingodoce.pt/pesquisa/?q={q}"],
  ["Mercadao", "https://mercadao.pt/store/pingo-doce/search?queries={q}"],
];
const DESTINO = fileURLToPath(new URL("./resultado-teste.txt", import.meta.url));
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
const partes = [`Teste de ${new Date().toISOString()} | Node ${process.version}`];
const resumo = [];

/** Corre na página: procura preços e sobe até ao cartão do produto. */
function recolher() {
  const preco = /(\d+[.,]\d{2}\s*€|€\s*\d+[.,]\d{2})/;
  const cartoes = [];
  for (const el of document.querySelectorAll("body *")) {
    if (["SCRIPT", "STYLE", "NOSCRIPT"].includes(el.tagName) || !preco.test(el.textContent)) continue;
    if ([...el.children].some((f) => preco.test(f.textContent))) continue; // só o elemento mais interior
    let c = el;
    while (c.parentElement && c.parentElement !== document.body && !(c.querySelector("a[href]") && c.innerText?.length > 30)) c = c.parentElement;
    if (c.innerText?.length < 1500 && c.querySelector("a[href]") && !cartoes.some((x) => x.contains(c) || c.contains(x))) cartoes.push(c);
  }
  return {
    titulo: document.title, texto: document.body.innerText.slice(0, 600), total: cartoes.length,
    cartoes: cartoes.slice(0, 5).map((c) => ({ texto: c.innerText.replace(/\s*\n\s*/g, " | "), html: c.outerHTML.replace(/\s+/g, " ").slice(0, 6000) })),
    jsonld: [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => s.textContent.slice(0, 1500)).slice(0, 3),
  };
}

let browser;
for (const channel of process.env.TESTE_CHROMIUM ? [null] : ["msedge", "chrome"]) {
  try {
    browser = await chromium.launch(channel ? { channel, headless: false } : { executablePath: process.env.TESTE_CHROMIUM });
    partes.push(`Browser: ${channel ?? "teste"} ${browser.version()}`);
    break;
  } catch (e) { partes.push(`${channel}: ${e.message.split("\n")[0]}`); }
}
if (!browser) {
  console.log("Nao encontrei o Edge nem o Chrome neste PC.");
  writeFileSync(DESTINO, partes.join("\n"));
  process.exit(1);
}
const contexto = await browser.newContext({ locale: "pt-PT", timezoneId: "Europe/Lisbon" });
for (const [nome, modelo] of SITES) {
  const pagina = await contexto.newPage();
  for (const q of PESQUISAS) {
    const url = modelo.replace("{q}", encodeURIComponent(q));
    let linha;
    try {
      const r = await pagina.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
      await pagina.waitForFunction(() => /\d+[.,]\d{2}\s*€|€\s*\d+[.,]\d{2}/.test(document.body?.innerText ?? ""), null, { timeout: 15000 }).catch(() => {});
      await pausa(1500);
      const d = await pagina.evaluate(recolher);
      const estado = r?.status();
      const bloqueado = [401, 403, 429, 503].includes(estado) || /captcha|access denied|attention required|verify you are human|acesso negado/i.test(`${d.titulo} ${d.texto}`);
      linha = `${nome} | ${q} | HTTP ${estado} | ${bloqueado ? "BLOQUEADO" : `${d.total} produtos com preco`}`;
      partes.push(`\n===== ${linha}\nURL final: ${pagina.url()}\nTitulo: ${d.titulo}`);
      if (!d.total) partes.push(`Texto: ${d.texto}`);
      d.cartoes.forEach((c, i) => partes.push(`--- produto ${i + 1}\n${c.texto}\n${c.html}`));
      d.jsonld.forEach((j) => partes.push(`--- json-ld\n${j}`));
      resumo.push(linha);
      console.log(linha);
      if (bloqueado) break; // nao insistir num site que nao quer
    } catch (e) {
      linha = `${nome} | ${q} | ERRO ${e.message.split("\n")[0]}`;
      partes.push(`\n===== ${linha}`);
      resumo.push(linha);
      console.log(linha);
      break;
    }
    await pausa(process.env.TESTE_CHROMIUM ? 0 : 2000 + Math.random() * 2000);
  }
  await pagina.close();
}
await browser.close();
writeFileSync(DESTINO, ["RESUMO", ...resumo, "", ...partes].join("\n"));
console.log("\nTerminado. Resultado em resultado-teste.txt");
