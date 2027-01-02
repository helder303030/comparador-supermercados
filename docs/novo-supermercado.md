# Juntar outro supermercado

Guia para acrescentar uma loja sem repetir os erros já corrigidos. Ler primeiro o `CLAUDE.md` (regras) e o `docs/modelo-dados.md`.
As regras de cálculo **não se copiam nem se reescrevem**: vivem em `motor/` e servem para todas as lojas. Uma loja nova só traz dados, leitura e promoções.

O teste `tests/lojas.test.js` diz o que falta em cada ficheiro assim que a loja entra no `data/db.json`. Só se publica com tudo a passar.

## 1. Antes de escrever código

1. Perguntar ao utilizador, uma coisa de cada vez: que supermercado, que cartão tem, que promoções e cupões há, quantos cartões se usam, como se paga lá (o ACP só vale onde ele o disser) e se há bónus em combustível.
2. Ler o `robots.txt` e experimentar **uma** página com a identificação da app (`AGENTE`, em `mcp-server/rede.js`). Fica-se num destes casos:
   - **Deixa ler** (como Auchan e Pingo Doce): fazer tudo.
   - **Recusa** (HTTP 401, 403, 429 ou 503, como o Continente): não se troca de ferramenta nem de identificação para passar. A loja entra só com preços à mão, faturas, códigos aprendidos e, se fizer falta, um atalho como o `app/atalho-continente.js`.
   - **O `robots.txt` proíbe a pesquisa**: usar só o mapa do site, as páginas de categoria e as de produto.
   - **Não vende nem mostra preços na internet**, ou só mostra folhetos: dizê-lo ao utilizador antes de começar. Nunca inventar preços.
3. Ver em páginas reais: onde está o preço, o preço antes, o preço por kg ou litro, o tamanho, a marca, a fotografia, o código de barras e o que aparece quando está esgotado. Guardar pedaços verdadeiros para os testes.
4. Confirmar se o preço da internet é o da loja física e se muda de zona para zona. Se mudar, dizer ao utilizador.

## 2. Onde se mexe

O `id` da loja é em minúsculas, com hífen (`pingo-doce`), e nunca muda depois de publicado.

| Ficheiro | O que juntar |
|---|---|
| `data/db.json` | `lojas`; perfil `base-<id>`; `definicoes.perfis_ativos` e `definicoes.lojas`; subir `definicoes.catalogo_versao` e juntar em `novidades` uma entrada com `versao` e `lojas: ["<id>"]`. Sem esta entrada, a loja não chega às contas que já existem |
| `app/estilo.css` | cor `--<id>` no modo claro e no escuro, e `.loja.<id>::before` |
| `app/leitura.js` | reconhecer a loja nas faturas (`const loja`) e nos prints de cupões (`const lojas`); a zona dos artigos da fatura, se for diferente |
| `motor/escolhas.js` | `MARCAS_PROPRIAS`: todas as marcas próprias, incluindo as que não levam o nome da loja |
| `motor/marca-propria.js` | `COMECOS`: os 7 primeiros algarismos dos códigos de barras da marca própria, vistos em produtos reais |
| `motor/marca-igual.js` | `GAMAS`: nome da loja e gamas que ela escreve no nome do artigo e que não dizem nada do produto ("As Nossas Planícies") |
| `motor/parecidos.js` | nada é obrigatório; ver "Semelhantes", na secção 3 |
| `motor/mesmo-artigo.js` | nada é obrigatório; ver a regra "O mesmo artigo com outro nome", na secção 3 |
| `motor/equivalentes.js` | `DAS_LOJAS` e `RUIDO`: o nome da loja não conta para comparar produtos |
| `motor/na-hora.js`, `app/vistas/confirmar-codigo.js` | o `id` nas expressões que tiram o número do artigo |
| `index.html`, `app/precos.js` | endereço das fotografias, em `img-src` e em `imagemSegura` |
| `index.html`, `README.md`, `CLAUDE.md`, `PENDENTES.md` | textos e regras com o nome da loja |
| `sw.js` | subir a versão da cache; ficheiros novos da app na lista `BASE` |

Só se a loja deixar ler o site:

| Ficheiro | O que juntar |
|---|---|
| `mcp-server/sites.js` | leitura da página de corredor (`lerPagina`) e da página de produto (`lerProduto`) |
| `mcp-server/recolher.js` | `LOJAS`: endereço, mapas do site, marca própria e forma do endereço do corredor |
| `mcp-server/codigos.js` | `LOJAS` (secções, `tambem`, `fora`) e `COMUNS` |
| `.github/workflows/precos.yml` | `codigos/estado-<id>.json` na lista de ficheiros |
| `intermediario/worker.js` | endereço das páginas de produto e página de teste; publicar com `npx wrangler deploy` |
| `app/na-hora.js`, `app/precos.js` | a loja em `LOJAS` e em `carregarNomes` |

Se a loja **não** deixar ler, procurar `"continente"` em `app/`: cada sítio onde ele é exceção (`precos.js`, `nas-lojas.js`, `procurar.js`, `orcamento.js`, `onde.js`, `descontos.js`) precisa da mesma exceção para a nova.

Se o site publicar códigos de barras, os ficheiros `ean/` só têm hoje o Auchan (`codigos.js`, `artigoDoCodigo` em `app/precos.js` e `app/vistas/compra.js`): tem de passar a dar para as duas.

## 3. Regras que valem para qualquer loja

- **Preços:** três vezes por dia os corredores, o catálogo e os mais comuns; todos os dias os restantes. Mais de um dia nunca passa por atual.
- **Indisponíveis:** podem estar só sem stock. Voltam a ser vistos sozinhos de 2 em 2 dias; os comuns e as marcas próprias, todos os dias.
- **Nada fica para trás:** todos os consumíveis e todas as marcas próprias; os produtos novos entram sozinhos. Fora: parafarmácia, maquilhagem, tecnologia, brinquedos, livros, eletrodomésticos e roupa de casa.
- **Educação com o site:** um pedido de cada vez, com pausa de 1,5 segundos, identificação própria, e parar à primeira recusa.
- **Comparação:** por kg, litro, dose, rolo ou unidade, nunca pelo preço da embalagem. Detergentes por dose, com o litro ao lado. Conservas e congelados pelo peso escorrido.
- **Descontos:** preço normal, desconto imediato e saldo em cartão sempre separados. Cupões que não acumulam: só o melhor. O cashback conta sobre o que se paga na caixa. Tudo editável, nada escrito no código.
- **Orçamento:** uma loja com preços em falta nunca aparece como a mais barata.
- **Dados pessoais:** só preços de prateleira são públicos. O leitor nunca sabe a lista, os favoritos nem os produtos criados.
- **A pessoa confirma sempre:** cupões, faturas, códigos de barras, retirar da lista.

### Folhetos e regiões

- Tudo se lê **sozinho, diretamente do site**: nunca pedir prints nem preços escritos à mão ao utilizador.
- Ver se a loja tem folhetos diferentes para o continente, a Madeira e os Açores. Se tiver, `mcp-server/folhetos.js` aponta a região de cada um.
- Folheto com texto: os artigos vêm da página. Folheto só com imagens: `mcp-server/ler_folhetos.py` (uma vez por folheto, devagar e com a nossa identificação) e `mcp-server/folheto_imagens.py` (leitura gratuita).
- Um preço lido de uma imagem só entra se bater certo com o preço antigo e a percentagem; sem percentagem, só com várias leituras iguais. Na dúvida fica de fora: antes em falta do que errado.
- Com uma ilha escolhida, contam as promoções do folheto de lá e não as do continente; o resto fica com o preço normal do site e o aviso "confirma na prateleira" (`motor/regioes.js`, hoje só para o Pingo Doce: juntar aí a loja nova).
- A região é a mesma em todos os telemóveis e nunca vai para o leitor público, que lê sempre todas as regiões.
- Antes de publicar, comparar à vista algumas páginas de **cada** região com o que foi lido: o desenho muda de uma para outra.
- Ainda não se lê: "até 25% em toda a marca" e artigos sem preço antigo.
- **Equivalente de marca própria:** `motor/marca-igual.js` liga a marca de uma loja à das outras. As marcas têm de estar em `MARCAS_PROPRIAS`. Ao juntar uma loja, ver à mão todas as ligações: tamanho do ovo, litros do saco do lixo, peso escorrido, e cru ou cozinhado são os enganos já vistos.
- **O mesmo artigo com outro nome:** `motor/mesmo-artigo.js` compara qualquer loja com qualquer outra, sem lista de lojas. Ao juntar uma loja: medir em todos os artigos de marca quantos se ligam às outras, ver à mão 50 ligações e 50 falhas, e juntar as palavras que essa loja usa e não distinguem nada (`SEM_PESO`, `IGUAIS`, `DONOS`). Uma diferença que muda o produto entra em `TIPOS`.
- **Semelhantes (regra de ouro, 02/01/2027):** `motor/parecidos.js` procura em qualquer loja o mais parecido do mesmo produto do catálogo, sem lista de lojas. Depende de as regras reconhecerem os nomes dela: ao juntar uma loja, pôr lado a lado os artigos de cada produto do catálogo nas lojas todas, ver os que ficam sem nenhum e, numa amostra de 130 artigos, ver à mão os pares e as falhas. Cada loja escreve a marca a meio do nome ("ÁGUA AUCHAN OXIGENADA", "REFRIGERANTE AUCHAN GASOSA") ou a sua ortografia ("Padrão" e "Padrón").

## 4. Erros que já aconteceram (verificar um a um)

| O que correu mal | O que verificar na loja nova |
|---|---|
| Ovos da marca Pingo Doce não apareciam: estavam em "As nossas marcas", sem corredor no endereço | secções de marca própria e de promoções; aí `motor/regras.js` reconhece só pelo nome |
| "Vinagre de Vinho Branco" contava como vinho branco nos produtos criados | nomes onde o produto só aparece a seguir a outro: ver `INGREDIENTES` e `PARTES` em `motor/procura.js` |
| O código do pack ficava ligado ao artigo solto e contava 1 | `vezesNoCodigo` compara os tamanhos: a loja nova tem de trazer `unidades` nos packs |
| Marca escolhida aparecia "sem preço": só vinham as 12 ofertas mais baratas da loja | `ofertasDaMarca` procura em todos os artigos, por isso os da loja nova têm de vir com endereço reconhecido por `motor/regras.js` |
| Preço riscado que não era promoção ("PVPR" ou o preço da peça) | só conta como desconto se a loja cobrava mesmo o preço antigo |
| Artigos ao quilo contados à unidade, ou fora da pesquisa | peixe, carne, fruta e queijo ao kg |
| Preço por kg errado no site, vírgula fora do sítio, artigos a 0,01 € | comparar com o tamanho escrito no nome |
| Peso total tratado como escorrido | atum, grão, tomate, cogumelos em lata |
| "6=12 rolos" contado como 12 | publicidade no nome |
| Banana em rodelas, cabeças de peixe ou comida de gato ligadas a um produto | rever os mais baratos de cada produto, um a um |
| Congelados que não se encontravam por não o dizerem no nome | o corredor também conta |
| Só apareciam embalagens grandes | têm de aparecer as pequenas |
| Panos, esponjas, alumínio e película de fora | comparar o mapa do site com o que se lê, secção a secção |
| Amaciador de 80 doses contado como 90, sacos de 20 como 22 | o preço por dose/unidade do site vem arredondado aos cêntimos: se bater certo com o número do nome, vale o do nome |
| "22 + 12 GRÁTIS" lido como 12 gramas; "Nº4 KG" como 4 kg; "800G a 1200G" como 800 g | tirar os acentos antes de ler medidas; calibre não é peso |
| Polpa de tomate em L de fora, por as outras serem em kg | 1 L conta como 1 kg |
| Variedades que não se podiam escolher (T7, sacos de 20 L, leite "inteiro") | correr todas as variantes de `motor/regras.js` contra os artigos da loja e ver o que fica sem nenhuma |
| Queijo de ovelha, de mistura, açoriano ou de Nisa sem "curado" no nome ficava só pelo nome | passar os nomes da loja por `reconhecerNome` e ver o que sobra; ao alargar uma regra, comparar o antes e o depois artigo a artigo |
| "Pão de Forma com Côdea" não era reconhecido: a regra recusava "codea" para não apanhar o "sem côdea" | recusar a expressão inteira ("sem-codea"), e não a palavra solta |
| Folhetos diferentes por região | ler a região do endereço ou do nome (`regiaoDe` em `mcp-server/folhetos.js`); os que são só imagens leem-se com `mcp-server/folheto_imagens.py` |
| Preço do folheto trocado com o do artigo ao lado | o círculo do preço procura-se do lado a que o texto está encostado, serve a um só artigo, e a conta com a percentagem tem de bater certo |
| Nos Açores os preços estão em quadrados vermelhos com números brancos, e não em círculos amarelos | `circulos` procura os dois; um círculo vermelho com percentagem não é preço |
| Preço por kg riscado junto do preço da embalagem | compara-se a unidade (kg ou embalagem) do preço novo com a do antigo; se for diferente, fica de fora |
| A garrafa diz "Água de Nascente" e o site diz "Água sem Gás" | `aguaLisa` em `motor/procura.js` trata os nomes como iguais. Se a loja nova usar outro nome para um produto corrente, juntá-lo aí |
| Loja que bloqueia leituras automáticas | não contornar nem usar a conta da pessoa: atalho no browser e botão como o "Atualizar Continente" (`motor/por-atualizar.js` serve para qualquer loja) |
| Etiqueta da balança com o valor errado (5,66 € em vez de 0,566 kg) | ver numa etiqueta real se o código traz o peso ou o total e apontar em `tipoDaEtiqueta` (`motor/compra.js`) |
| "Batatas Pringles" contadas como batatas | do folheto, só os frescos ao kg entram pelo nome; o resto só ligado a um artigo do site com a mesma marca e tamanho |
| Artigo sem tamanho escrito que desaparecia | aparece na mesma, sem preço por medida |
| Página que não abria em iPhones antigos | nada de `(?<!` nem `(?<=`; iOS a partir do 15.4 |
| Preços que só mudavam num telemóvel | tudo passa por `alterar()` e pelo Firestore |
| Óleo de barba em "Óleo", garoupa em "Detergente da roupa" ("g-a-**roupa**"), "hidratação" como comida de cão | nas regras de `motor/regras.js`, palavras curtas sempre entre `(^\|-)` e `(-\|$)`; nunca deixar uma alternativa vazia (`\|\|`), que apanha tudo (há teste); o nome da loja não conta ("Pingo **Doce**" não é doce) |
| Tentáculos comparados com pota inteira | cada corte é um produto à parte no catálogo |
| Regras novas que estragam as antigas | comparar antes e depois com os nomes todos de todas as lojas, e ver os nomes que ficam em dois produtos |
| "Sem preço" num artigo que a loja tem com o nome trocado (massas, barras, queijo) | `mesmo-artigo.js`; medir em todos os artigos de marca, não só nos da lista |
| Artigo retirado com "Não é este", ou que saiu do site, impedia a procura do certo nessa loja | `completarJuntos` só conta os que ainda valem |
| Bolachas normais comparadas com as sem glúten | "gluten" e "sem-acucar" na exclusão da regra |

## 5. Ordem do trabalho

1. Ramo próprio. Loja no `data/db.json` e correr `npm test`: a lista de faltas é o plano.
2. Leitura, com testes feitos de pedaços reais das páginas (`tests/sites.test.js`).
3. Correr a leitura e rever: quantos artigos do mapa entram; o mais barato de cada produto do catálogo; os que ficam 50% abaixo das outras lojas; as marcas próprias.
4. Conferir à mão, no site, pelo menos 20 preços: ao kg, em promoção, em pack, conserva, detergente e marca própria.
5. Promoções e cartão: fazer com o utilizador uma conta de exemplo e comparar com um talão verdadeiro.
6. Ver a app no telemóvel: Lista, Orçamento com mais uma loja, Loja, leitor de códigos, print de cupão, fatura. Dois telemóveis ao mesmo tempo. iPhone.
7. Confirmar que uma conta já existente recebe a loja sem perder nada.
8. Apontar no `CLAUDE.md` as regras próprias da loja e em `PENDENTES.md` o que faltar. Publicar e avisar o utilizador.

- **Descontos discriminados** (02/01/2027): cada desconto da loja nova tem de sair em `parcelas` (`motor/descontos.js`), para o preço sem descontos menos as parcelas dar o valor final ao cêntimo. Juntar a loja a `tests/descontos-discriminados.test.js`.
- **Equivalente noutra embalagem** (02/01/2027, cebola de 400 g e de 600 g): sem o mesmo tamanho, serve outro até quatro vezes maior ou menor com preço por medida parecido. Nos copos, os cl não são conteúdo.
- **Outro tamanho não é falta** (02/01/2027): se a loja só tiver o artigo noutro tamanho, conta na mesma, pela medida (kg, litro, dose, rolo, unidade), e sugere-se se for mais barato.
- **O mesmo produto com outro nome** (02/01/2027): "Cebola aos Cubos", "Cebola Picada": antes de dizer que a loja não tem, procurar pelos nomes das outras.
- **Peso escorrido** (02/01/2027): "420 g (260 g escorrido)" conta sempre 260 g, em todos os produtos, mesmo sem marcar "Usar peso escorrido".
- **Uma categoria inteira** (02/01/2027, queijos): passar todos os nomes da categoria pelo `reconhecerNome` e ver os que não encaixam em nenhum produto; os tipos correntes que faltem entram no catálogo (`novidades`) e nas regras.
- **Palavras dentro de palavras** (02/01/2027): "cao" também está em "seleção", "produção" e "proteção", e "porco" em "porções"; nas regras, palavras curtas levam sempre limites (`(^|-)cao(-|$)`). Depois de mudar regras, comparar o antes e o depois com todos os nomes das lojas, para nada se perder.
- **Pesquisa que traz de tudo** (02/01/2027): usar a categoria que o site dá a cada artigo (`motor/setores.js`), e nunca só a palavra procurada.
- **Palavras que enganam** (02/01/2027, massas): "massa folhada", "pasta do dia" e "massa à bolonhesa" não são massa nem pasta de dentes; biológico, integral e sem glúten são produtos à parte. Correr os nomes verdadeiros da loja por `reconhecerNome` e ver os que caem em dois produtos.
- **Espaço da app** (02/01/2027): nunca guardar no estado os artigos lidos em grande quantidade; ficam à parte e os preços fazem-se a partir deles.
- **Uma medida nova** (02/01/2027, metros): tem de entrar em todas as tabelas de medidas do `motor/` e da `app/`; basta um produto sem ela para parar as contas todas (há teste com o catálogo inteiro).

- **Produtos e regras novas só têm preço depois de uma leitura** (02/01/2027): a seguir a publicar, lançar `precos.yml` e confirmar que os produtos novos aparecem em todas as lojas.
- **A mesma coisa com outro nome** (02/01/2027): cada loja pode chamar de outra maneira ao chocolate em pó ("bebida de chocolate solúvel") ou ao papel higiénico ("liso", "extra suave"). Ensina-se em `motor/marca-igual.js`.
- **Cápsulas de café** (02/01/2027): cada loja diz a máquina à sua maneira ("NSP", "NPS", "DG", "NDG", "DQ" ou só no corredor). Ensina-se em `motor/maquinas.js`; sem a máquina escrita, não se adivinha.
