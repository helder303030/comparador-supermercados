// Imagem de cada produto: a fotografia escolhida pela pessoa ou, sem ela, um desenho pelo nome.
import { html, semAcentos } from "./util.js";
import { imagemDoSite } from "./precos.js";

const DESENHOS = [[/arroz/, "🍚"], [/massa|esparguete/, "🍝"], [/farinha/, "🌾"], [/acucar/, "🍬"], [/^sal$|^sal /, "🧂"], [/tomate em conserva|conserva de tomate|feijao|grao|milho/, "🥫"],
  [/cereais|aveia|iogurte/, "🥣"], [/cafe/, "☕"], [/queijo/, "🧀"], [/manteiga/, "🧈"], [/leite|natas/, "🥛"], [/\bovos?\b/, "🥚"], [/frango|peru.*peito/, "🍗"],
  [/bife|carne|porco|vaca|hamburguer/, "🥩"], [/fiambre|presunto|salsicha|bacon/, "🥓"], [/camarao/, "🦐"], [/atum|salmao|pescada|bacalhau|peixe|dourada|robalo|sardinha/, "🐟"],
  [/banana/, "🍌"], [/\bmacas?\b/, "🍎"], [/\bperas?\b/, "🍐"], [/laranja|tangerina/, "🍊"], [/limao/, "🍋"], [/uva/, "🍇"], [/morango/, "🍓"], [/kiwi/, "🥝"], [/melancia/, "🍉"], [/melao|meloa/, "🍈"],
  [/manga/, "🥭"], [/abacate/, "🥑"], [/ananas/, "🍍"], [/pessego/, "🍑"], [/batata/, "🥔"], [/cebola/, "🧅"], [/alho/, "🧄"], [/tomate/, "🍅"], [/cenoura/, "🥕"], [/brocolo|couve/, "🥦"],
  [/lasanha/, "🍝"], [/pizza/, "🍕"], [/^gelado/, "🍨"], [/ervilha/, "🟢"], [/batatas pre-fritas/, "🍟"], [/hamburguer/, "🍔"], [/camarao/, "🦐"], [/lula|\bpotas?\b|polvo/, "🦑"], [/alface|espinafre/, "🥬"], [/pepino|courgette/, "🥒"], [/pimento/, "🫑"], [/cogumelo/, "🍄"], [/pao de forma|tosta/, "🍞"], [/pao|broa/, "🥖"], [/croissant/, "🥐"], [/bolacha/, "🍪"], [/chocolate/, "🍫"], [/bolo/, "🍰"],
  [/azeite|azeitona/, "🫒"], [/oleo/, "🌻"], [/com gas/, "🫧"], [/agua/, "💧"], [/sumo|nectar|refrigerante/, "🧃"], [/cerveja/, "🍺"], [/vinho/, "🍷"],
  [/maquina.*loica|loica/, "🍽️"], [/amaciador/, "🌸"], [/roupa/, "🧺"], [/papel|toalhita|guardanapo/, "🧻"], [/saco/, "🗑️"], [/pasta de dentes/, "🪥"], [/gel de banho|sabonete/, "🧼"], [/champo|desodorizante|creme|detergente|lixivia/, "🧴"]];
const POR_CORREDOR = { "fruta-legumes": "🥗", "talho-peixaria": "🥩", "laticinios-ovos": "🥛", padaria: "🥖", mercearia: "🥫", bebidas: "🧃", "limpeza-casa": "🧽", "higiene-pessoal": "🧴" };
const fotoSegura = (f) => (/^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/.test(f ?? "") ? f : null);

/**
 * Linhas já feitas, por produto: são centenas em cada ecrã e quase nunca mudam. `alterar()` troca o objeto do produto
 * quando ele muda; do resto, `muda` diz tudo o que a linha mostra.
 */
export function linhaGuardada(feitas, p, muda, fazer) {
  const f = feitas.get(p);
  const chave = `${imagemDoSite(p) ?? ""}|${muda}`;
  if (f?.chave === chave) return f.linha;
  const linha = fazer();
  feitas.set(p, { chave, linha });
  return linha;
}
export function imagem(p, item) {
  const foto = fotoSegura(p.foto);
  if (foto) return html`<span class="imagem"><img src="${foto}" alt=""></span>`;
  const nome = semAcentos(p.nome);
  const desenho = DESENHOS.find(([r]) => r.test(nome))?.[1] ?? POR_CORREDOR[p.categoria] ?? "🛒";
  const site = imagemDoSite(p, item);
  if (site) return html`<span class="imagem"><img src="${site}" alt="" loading="lazy" referrerpolicy="no-referrer" ${chaveOrigem(desenho)}></span>`;
  return html`<span class="imagem" aria-hidden="true">${desenho}</span>`;
}
/** Marca uma imagem de um site com o desenho a mostrar se ela não abrir. */
export const chaveOrigem = (desenho) => html`data-desenho="${desenho}"`;
/** Sem internet, ou se a loja não der a imagem, mostra a do produto noutra loja (`data-outra`) ou o desenho: nunca um quadrado partido. */
export const vigiarImagens = (raiz) => raiz.addEventListener("error", (e) => {
  const { outra, desenho } = e.target.dataset ?? {};
  if (e.target.tagName !== "IMG") return;
  if (outra && outra !== e.target.src) { delete e.target.dataset.outra; e.target.src = outra; return; }
  if (desenho) e.target.replaceWith(desenho); else if (e.target.classList.contains("mini")) e.target.remove();
}, true);

/** Reduz a fotografia (240 px, cerca de 10 KB) para caber na sincronização e no telemóvel. */
export async function reduzirFoto(ficheiro) {
  let bmp;
  try { bmp = await createImageBitmap(ficheiro); } catch { throw new Error("Não foi possível abrir essa imagem."); }
  const lado = 240;
  const escala = Math.min(1, lado / Math.max(bmp.width, bmp.height));
  const tela = document.createElement("canvas");
  tela.width = Math.max(1, Math.round(bmp.width * escala));
  tela.height = Math.max(1, Math.round(bmp.height * escala));
  const ctx = tela.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, tela.width, tela.height);
  ctx.drawImage(bmp, 0, 0, tela.width, tela.height);
  return tela.toDataURL("image/jpeg", 0.75);
}
