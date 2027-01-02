// Em que categoria fica um artigo de uma página com tudo misturado: procurar "queijo" no Continente traz também taças de
// queijo, batatas fritas e comida para gato. Primeiro a categoria que o site diz; sem ela, pelo nome.
import { reconhecerNome } from "./regras.js";

const slug = (t) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9/>]+/g, "-").replace(/-?[/>]-?/g, "/").replace(/^-|-$/g, "");

export const SETORES = [
  { id: "queijos", nome: "Queijos", sinal: "🧀" }, { id: "laticinios", nome: "Leite, iogurtes e ovos", sinal: "🥛" }, { id: "charcutaria", nome: "Charcutaria", sinal: "🥓" },
  { id: "fruta", nome: "Fruta e legumes", sinal: "🥗" }, { id: "talho", nome: "Talho e peixaria", sinal: "🥩" }, { id: "padaria", nome: "Padaria e pastelaria", sinal: "🥖" },
  { id: "refeicoes", nome: "Refeições e pizzas", sinal: "🍕" }, { id: "congelados", nome: "Congelados", sinal: "❄️" }, { id: "snacks", nome: "Snacks, bolachas e doces", sinal: "🍿" },
  { id: "mercearia", nome: "Mercearia", sinal: "🥫" }, { id: "bebidas", nome: "Bebidas", sinal: "🧃" }, { id: "bebe", nome: "Bebé", sinal: "🍼" }, { id: "higiene", nome: "Higiene", sinal: "🧴" },
  { id: "limpeza", nome: "Limpeza", sinal: "🧽" }, { id: "animais", nome: "Animais", sinal: "🐾" }, { id: "outros", nome: "Outros", sinal: "🛒" },
  { id: "casa", nome: "Loiça e coisas para a casa", sinal: "🍽️", fora: true }, // não é consumível: só entra se a pessoa quiser
];
const DO_SITE = [["animais", /animais|animal/], ["limpeza", /limpeza/], ["casa", /(^|\/)(casa|bricolage|jardim|brinquedos|livraria|papelaria|desporto|tecnologia|eletrodomesticos|moda|roupa|negocios|festas|cozinha\/|mesa)|utensilios|loica|talheres/],
  ["bebe", /(^|\/)bebe/], ["higiene", /higiene|beleza/], ["congelados", /congelad/], ["padaria", /padaria|pastelaria|pao-de-queijo/], ["queijos", /(^|\/)queij|charcutaria-e-queijos\/queij/],
  ["refeicoes", /refeic|take-away|pizzas|massas-frescas|comida-pronta/], ["snacks", /snack|aperitiv|batatas-fritas|bolachas|guloseimas|chocolates/], ["charcutaria", /charcutaria|fiambre/],
  ["laticinios", /laticinios|lacteos|ovos|leite|iogurte|manteiga|natas/], ["talho", /talho|peixaria|carne|peixe/], ["fruta", /fruta|legumes/], ["bebidas", /bebidas|garrafeira|vinhos|aguas|sumos|cervejas/], ["mercearia", /mercearia|alimentacao/]];
const ANIMAIS = /(^|-)(gatos?|cao|caes|racao|whiskas|friskies|pedigree|felix|vitakraft)(-|$)/;
const DO_NOME = [
  ["refeicoes", /^(mini-)?(pizzas?|sandes|sanduiches?|wraps?|tostas?-mistas?|refeic|lasanhas?|ravioli|tortell|girasole|crepes?|hamburguer-com|omelete|massa-fresca|fusilli-.*box|saladas?-de|nuggets|panad|rissois|folhados?|almofad|pastel|pasteis|empad|croquetes|chamucas|quiches?)/],
  ["snacks", /^(batatas?-.*(frit|ondulad|pala)|snacks?|aperitivo|nachos|tiras|cones|bolas-.*sabor|pipocas|tortilh?as?-.*chips|tortitas|bolachas?|biscoito|crackers|chips|palitos-(?!queij)|amendoin|cheetos|doritos|pringles|ruffles|lays|gressinos|folhados?-twists)/],
  ["padaria", /^(pao|paes|croissants?|tostas|brioche|bola-de|bite|tarte|cheesecake|bolo)/], ["charcutaria", /^(salsich|fiambre|chourico|presunto|bacon|pate|cachaco|mortadela|enchid)/],
  ["mercearia", /^(molho|massa|macarrao|risotto|noodles|doce-|compota|azeitona|mistura|preparado-para|chili|malagueta|marmelada|esparguete|sopa|tempero)/], ["bebidas", /^(vinho|cerveja|sumo|agua-|refrigerante|sangria)/],
  ["queijos", /^(queij|requeij|tabuas?-|fatias-.*queij|cubos-.*queij|mozz?arell|burrata|philadelphia|babybel|mini-babybel|mascarpone|ricott?a|ralado-|boursin|a-vaca-que-ri|camembert|brie|parmigiano|grana-padano|feta)|(^|-)preparad.*queijo/]];
const UTENSILIO = /^(mini-|conjunto-(de-)?|kit-(de-)?|set-(de-)?)?(tacas?|tabuas?|raladores?|ralador|facas?|queijeiras?|pratos?|caixas?|fatiador|cortadores?|cortador|boleador|aparelho|suporte|cloche|recipientes?|tabuleiros?|espatulas?|travessas?|frascos?|garfos?|talheres|formas?|guarda-queijo|guardanapos|campanula|pincas?|molde)(-|$)/;
const DO_PRODUTO = { "fruta-legumes": "fruta", "talho-peixaria": "talho", "laticinios-ovos": "laticinios", padaria: "padaria", mercearia: "mercearia", bebidas: "bebidas", "limpeza-casa": "limpeza", "higiene-pessoal": "higiene", congelados: "congelados" };

/** Id do setor. `categoria`: o que o site diz ("Laticínios e Ovos/Queijos"), se disser. `produtos`: Map do catálogo. */
export function setorDe({ nome, categoria, por_medida, por_kg }, produtos = new Map()) {
  const c = slug(categoria);
  const s = c && DO_SITE.find(([, r]) => r.test(c))?.[0];
  if (s) return s;
  const n = slug(nome).replace(/\//g, "-");
  if (ANIMAIS.test(n) && !/linguas?-de-gato/.test(n)) return "animais";
  // "Tábua de Queijos 240 g" come-se: tem preço por kg. A tábua de madeira não.
  if (UTENSILIO.test(n) && !por_kg && !/^(kg|l)$/.test(por_medida?.por ?? "") && !/gelad|iogurt|mousse|gelatina|\d-?(g|gr|kg|ml|cl)(-|$)/.test(n)) return "casa";
  const d = DO_NOME.find(([, r]) => r.test(n))?.[0];
  if (d) return d;
  return DO_PRODUTO[produtos.get(reconhecerNome(nome)[0]?.produto_id)?.categoria] ?? "outros";
}
// Estes o site arruma-os nos snacks ou nas refeições, e são mesmo isto.
const DE_TODO_O_LADO = new Set(["tabua-de-queijos", "queijo-snack", "ovos-cozidos", "omeletes-e-tortilhas"]);
/** Um produto de leite, queijo ou ovos não pode vir de outra categoria ("batata frita de queijo"). */
export const combina = (setor, produto) => !["animais", "casa"].includes(setor) && !(produto?.categoria === "laticinios-ovos" && !DE_TODO_O_LADO.has(produto.id) && ["snacks", "refeicoes", "padaria", "bebidas", "mercearia", "higiene", "limpeza"].includes(setor));
