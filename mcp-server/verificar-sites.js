// Verificação rápida: três páginas por loja. Falha se alguma loja não deixar ler.
import { abrirSite } from "./rede.js";
import { lerPagina } from "./sites.js";

const PAGINAS = {
  continente: ["https://www.continente.pt", "/supermercado/laticinios-e-ovos/leites/meio-gordo/", "/supermercado/laticinios-e-ovos/ovos/", "/supermercado/mercearia/arroz-massa-e-farinha/"],
  auchan: ["https://www.auchan.pt", "/pt/alimentacao/produtos-lacteos/leites/leite-uht/", "/pt/alimentacao/produtos-lacteos/ovos/", "/pt/alimentacao/mercearia/arroz-e-massa/arroz/"],
  "pingo-doce": ["https://www.pingodoce.pt", "/home/produtos/leite-e-bebidas-vegetais/leite", "/home/produtos/ovos", "/home/produtos/mercearia/arroz-massa-e-leguminosas/arroz"],
};
const boas = await Promise.all(Object.entries(PAGINAS).map(async ([loja, [base, ...caminhos]]) => {
  try {
    const site = await abrirSite(base);
    let total = 0;
    for (const c of caminhos) {
      const html = await site.ler(base + c);
      const n = html ? lerPagina(loja, html).length : 0;
      console.log(`${loja} ${c}: ${n} produtos`);
      total += n;
    }
    return total > 0;
  } catch (e) { console.log(`${loja}: ${e.message}`); return false; }
}));
process.exitCode = boas.every(Boolean) ? 0 : 1;
