// Abre a app num telemóvel a fingir e toca nos botões, como uma pessoa. `npm run ensaios` corre todos; `npm run ensaios -- lista` só os que têm "lista" no nome.
import { spawn } from "node:child_process";
import { brotliDecompressSync } from "node:zlib";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = fileURLToPath(new URL(".", import.meta.url));
const { dia, ensaios: locais, nuvem } = JSON.parse(readFileSync(join(AQUI, "ensaios.json"), "utf8"));
const ensaios = process.env.NUVEM ? Object.fromEntries(Object.entries(nuvem).map(([n, certos]) => [n, { args: ["17"], certos }])) : locais;
const base = join(tmpdir(), "ensaios-comparador");
const DADOS = join(base, `dados-${dia.slice(0, 10)}`), ECRAS = join(base, "ecras");
for (const d of [DADOS, ECRAS]) mkdirSync(d, { recursive: true });
for (const f of readdirSync(join(AQUI, "dados"))) if (f.endsWith(".br") && !existsSync(join(DADOS, f.slice(0, -3)))) writeFileSync(join(DADOS, f.slice(0, -3)), brotliDecompressSync(readFileSync(join(AQUI, "dados", f))));

const pedidos = process.argv.slice(2);
const fila = Object.entries(ensaios).filter(([n, e]) => (pedidos.length ? pedidos.some((p) => n.includes(p)) : !e.so_a_pedido));
const falhados = [];
// Cada ensaio da sincronização começa com a nuvem a fingir vazia.
const limpar = () => fetch("http://127.0.0.1:8085/emulator/v1/projects/comparador-supermercados-751ee/databases/(default)/documents", { method: "DELETE" });
const correr = ([nome, { args = [], certos }]) => new Promise((fim) => {
  const inicio = Date.now();
  const p = spawn(process.execPath, ["-r", join(AQUI, "comum.cjs"), join(AQUI, `${nome}.cjs`), ...args], { env: { ...process.env, ENSAIOS_DADOS: DADOS, ENSAIOS_ECRAS: ECRAS, ENSAIOS_DIA: process.env.NUVEM ? "" : dia } });
  let t = "";
  p.stdout.on("data", (x) => { t += x; });
  p.stderr.on("data", (x) => { t += x; });
  const limite = setTimeout(() => p.kill("SIGKILL"), 120000);
  p.on("close", (codigo) => {
    clearTimeout(limite);
    const n = (t.match(/^ok\b/gm) ?? []).length;
    const maus = t.split("\n").filter((l) => /^(FALHA|PAROU|ERRO|\w*Error:)/.test(l));
    const bem = codigo === 0 && !maus.length && n >= (certos ?? 1);
    writeFileSync(join(ECRAS, `${nome.replace("/", "-")}.txt`), t);
    console.log(`${bem ? "certo" : "FALHA"}  ${nome}  ${n}${certos ? `/${certos}` : ""}  ${((Date.now() - inicio) / 1000).toFixed(0)} s`);
    if (!bem) { falhados.push(nome); maus.slice(0, 5).forEach((l) => console.log(`       ${l.slice(0, 250)}`)); }
    fim();
  });
});
await Promise.all(Array.from({ length: Number(process.env.AO_MESMO_TEMPO) || 4 }, async () => { while (fila.length) { if (process.env.NUVEM) await limpar(); await correr(fila.shift()); } }));
console.log(falhados.length ? `\nFalharam: ${falhados.join(", ")}` : "\nTudo certo.", `\nEcrãs e registos em ${ECRAS}`);
process.exit(falhados.length ? 1 : 0);
