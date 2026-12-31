# Comparador de Supermercados

Resumo permanente do projeto. Ler antes de qualquer tarefa, em conjunto com `PENDENTES.md`.

## Objetivo

PWA mobile-first (GitHub Pages) + Servidor MCP local (Node.js + Playwright) para comparar preços entre **Continente**, **Pingo Doce** e **Auchan**.

## Dados

- **Firebase Firestore** (plano Spark, gratuito): sincronização em tempo real entre o telemóvel do utilizador, o da mulher e o PC.
- `data/db.json` é público: contém **apenas** o catálogo genérico inicial e perfis de exemplo. Compras, preços escritos à mão, histórico, cupões pessoais e talões ficam só no Firestore e em backups locais (Exportar/Importar JSON), fora do Git.
- Exceção autorizada pelo utilizador (30/12/2026): os **preços de prateleira** lidos dos sites são públicos, no ramo `precos` (`precos.json` e `artigos.json`). Nunca lá entra a lista, nem nada pessoal.
- Formato dos dados: `docs/modelo-dados.md`.

## Segurança

- Login Google, com acesso apenas às duas contas autorizadas, imposto pelas regras do Firestore. Um PIN na app não conta como proteção.
- O servidor MCP usa uma Service Account guardada só no PC. A chave nunca vai para o Git.
- Não escrever emails, NIF nem números de cartão no repositório.

## Arquitetura

- `motor/`: motor de cálculo partilhado pela PWA e pelo MCP, sem dependências. As regras de cálculo vivem **só** aqui, com testes (`npm test`).
- `app/`: PWA em JavaScript puro, sem compilação; abre em `index.html`. Toda a escrita passa por `alterar()` em `app/estado.js`. Ficheiros novos da app têm de entrar na lista `BASE` do `sw.js`. Tem de abrir em iPhones a partir do iOS 15.4: funções mais recentes do JavaScript só com substituto em `app/compat.js`; nas expressões regulares, nunca `(?<!…)` nem `(?<=…)` (a app nem abre antes do iOS 16.4).
- Sincronização: `app/sincronizacao.js` (estado ↔ documentos, sem rede) e `app/nuvem.js` (Firebase). Um documento por produto, preço, cupão ou artigo; o histórico é um documento por produto com o mapa `registos`. Tudo o que se muda num telemóvel tem de chegar aos outros: nada de escolhas guardadas só no aparelho. Em produtos, perfis, definições e artigos da lista só se enviam os campos mudados (`campos`). Uma alteração que o servidor recuse não pode travar as outras.
- Preços automáticos: `.github/workflows/precos.yml` corre `mcp-server/recolher.js` três vezes por dia e substitui o ramo `precos`; a app lê-o em `app/precos.js` e junta-o às ofertas só para as contas (não vai para o Firestore). `motor/regras.js` liga cada produto do catálogo aos artigos: um produto novo no `data/db.json` precisa de regra.
- **Atualização dos preços** (pedido em 30/12/2026: o mais atualizado possível): três vezes por dia, as páginas de todos os corredores de supermercado, os artigos do catálogo e os **produtos mais comuns** (marca da loja, frescos, laticínios, águas, sumos, detergentes e papel) que lá não aparecem, para que os favoritos também estejam sempre frescos; os restantes, todos os dias. Qualquer produto usado na lista, nem que seja uma vez, à mão ou pelo código de barras, tem de se atualizar **sozinho todos os dias**.
- **Produtos criados pelo utilizador** também recebem preços sozinhos: `ofertasPorNome` (`motor/procura.js`) procura os artigos com o mesmo nome, no próprio telemóvel, e "Não é este" retira um artigo errado (`artigos_fora`). O leitor dos sites é público: **nunca** pode saber quais são os favoritos, a lista ou os produtos criados.
- **Juntar outro supermercado** (pedido em 31/12/2026): seguir `docs/novo-supermercado.md`, com os sítios onde mexer, as regras que valem para todas as lojas e os erros já corrigidos. `tests/lojas.test.js` diz o que falta. Cada erro novo que se corrija numa loja entra nesse guia.
- **Nada fica para trás** (pedido em 31/12/2026): tudo o que é consumível nos sites do Auchan e do Pingo Doce tem de entrar, incluindo todas as marcas próprias (`MARCAS_PROPRIAS` em `motor/escolhas.js`; a lista oficial do Pingo Doce está em "As nossas marcas"). Os indisponíveis (podem estar só sem stock) voltam a ser vistos sozinhos de 2 em 2 dias, e os comuns e de marca própria todos os dias, até terem preço. Um artigo sem tamanho escrito também aparece na pesquisa. Ao mexer nos filtros de `mcp-server/codigos.js`, comparar com o mapa do site.
- Todos os artigos: `.github/workflows/codigos.yml` corre `mcp-server/codigos.js` de quatro em quatro horas, percorre devagar as páginas de produto do Auchan e do Pingo Doce e substitui o ramo `codigos` (códigos, tamanhos, preços e endereços das fotografias; também são públicos e sem nada pessoal). A app só descarrega a parte de que precisa. Os produtos novos têm de entrar **sozinhos** (pedido em 30/12/2026): cada leitura relê o mapa do site, começa pelos novos e retira os que saíram. Em Dados vê-se o progresso, os novos dos últimos 7 dias, um aviso se a leitura parar e o botão para a lançar à mão.
- **Preço na hora** (aprovado em 30/12/2026): `intermediario/worker.js`, no Cloudflare (plano gratuito), abre a página de um artigo quando a app pede. Só para as duas contas (quem decide são as regras do Firestore), só páginas de produto, com o mesmo robots.txt e a mesma identificação. Tem um **interruptor** ("Ver os preços na hora", no Orçamento e na Loja), desligado de início e igual em todos os telemóveis (`definicoes.preco_na_hora`): desligado, contam os preços das leituras do dia, por isso a leitura em fundo **não se reduz**. Ligado, a app (`app/na-hora.js`, `motor/na-hora.js`) confirma sozinha, ao juntar um produto, ao abrir e de 10 em 10 minutos, os artigos que ganham em cada loja: os da lista com preço de há mais de 1 hora e os favoritos com mais de 3. Um artigo de cada vez por loja; se a loja recusar, não insiste e diz que conta o último preço lido. O que já está no carrinho não muda. Publica-se com `npx wrangler deploy` na pasta `intermediario` (não está ligado ao GitHub). O **Continente está preparado mas desligado** (`ativa: false`): só se ligaria com autorização deles, nunca para passar por cima do bloqueio. O utilizador não quer contactar o Continente (30/12/2026): não voltar a propor.
- **Atalho do Continente** (pedido em 30/12/2026): `app/atalho-continente.js` é um favorito do Chrome que a pessoa toca na página do Continente que tem aberta; passa à app só os produtos que está a ver, no endereço depois do `#` (não vai a servidores), e ela confirma antes de guardar. Nunca abre páginas nem percorre o site sozinho. No Android, os links do Continente abrem no Chrome (a app deles não deixa copiar).
- **Folhetos** (pedido em 31/12/2026): `mcp-server/folhetos.js` lê, com os preços e três vezes por dia, a lista de folhetos do Pingo Doce e do Auchan (`folhetos.json`, ramo `precos`, público): nome, datas, categoria, **região** (continente, Madeira ou Açores) e os artigos, quando o folheto traz texto; esses artigos leem-se logo. Bazar, tecnologia e outros não consumíveis ficam de fora. Em Descontos escolhe-se a região (`definicoes.regiao`, igual em todos os telemóveis; não vai para o leitor público) e só se veem os folhetos dela (`app/vistas/folhetos.js`). Os da Madeira e dos Açores são só imagens: leem-se **sozinhos, diretamente do site** (pedido em 31/12/2026), com um leitor de texto gratuito no GitHub (`mcp-server/ler_folhetos.py` e `folheto_imagens.py`), uma vez por folheto. Um artigo só entra se o preço antigo, a percentagem e o preço novo baterem certo; na dúvida fica de fora. `mcp-server/regioes.js` liga-os aos artigos do site (`regioes.json`) e `motor/regioes.js` aplica-os. **Com uma ilha escolhida, no Pingo Doce contam as promoções do folheto de lá e não as do continente**; o resto fica com o preço normal do site, com aviso para confirmar na prateleira. A região muda-se quando se vai de férias e é a mesma nos dois telemóveis (confirmado em 31/12/2026).
- Procura por nome: `motor/procura.js` e `app/vistas/procurar.js`.
- `mcp-server/`: servidor local. Não duplicam cálculos.
- A PWA não fala diretamente com o MCP: deixa o pedido no Firestore, tratado quando o PC e o Claude estiverem ligados.
- Talões e cupões: ler texto colado e PDF com texto; fotos exigem sempre confirmação do utilizador.
- Os preços podem sempre ser introduzidos à mão: a recolha automática é frágil. Não contornar bloqueios dos sites. Respeitar o `robots.txt`: o Auchan não permite pesquisa automática, por isso usam-se o mapa do site e as páginas de categoria e de produto, devagar e com identificação própria. O **Continente bloqueia** leituras automáticas (HTTP 403): fica de fora, e não se troca de ferramenta nem de identificação para passar. O pagamento é sempre feito pelo utilizador.

## Regras críticas

1. **Indexação:** preços e pesquisas indexados por `produto + variante`.
2. **Detergentes e amaciadores:** priorizar `€/dose`, mas mostrar sempre `€/dose` + `€/L` lado a lado (fallback para `€/L` se faltar informação de doses).
3. **Conservas e congelados:** calcular `€/kg` pelo peso escorrido.
4. **Preços separados:** separar sempre `preco_normal`, `preco_imediato` e `retorno_cartao`.
5. **Cashback de cartão de crédito:** incide SEMPRE sobre o Valor de Caixa efetivo (após descontos imediatos/cartão presente).
   - O cartão presente (ex.: ACP) é um meio de pagamento: baixa o Valor de Caixa, mas **não** o valor elegível para patamares.
   - Ordem das perguntas no ecrã: 1) como pagas as compras (dinheiro, débito, crédito ou ACP); 2) se ACP, como pagas o cartão presente (cartões de 50, 100 e 200€; 90€ dão 100€ de saldo); 3) 15/15 (editável: 20/20, 30/30); 4) 3€/30€; 5) cupões. Manter simples.
   - Crédito dá cashback sobre o que se paga (3% de 90€ no ACP); débito e dinheiro não. Os cartões são criados pelo utilizador, com % e limite mensal; o que falta vem dos pagamentos registados e de ajustes manuais.
   - Promoções da loja e forma de pagamento são escolhas independentes, cada uma com o seu interruptor. O Poupa Mais 3€/30€ existe sempre; o 15/15 só às vezes.
   - **Continente Carrega não é cartão presente:** carregar 100€ dá 10% em cartão (50€ dão 5%) em **todas** as compras dos 30 dias seguintes, sem limite de valor e mesmo sem gastar o saldo. O Valor de Caixa não baixa. Não soma com os cupões de 10% ou 15% de toda a loja: usa-se o melhor.
6. **Vários cartões:** quando `num_cartoes > 1`, dividir automaticamente a lista em Talão 1, Talão 2, etc., e calcular os patamares (ex.: 15/15 e 3€/30€) individualmente por talão.
   - Escolher a divisão com **maior benefício**, não a mais equilibrada (130€ = 100€ + 30€, e não 65€ + 65€), sem separar grupos "Leve X Pague Y".
   - 15/15: 15€ em loja + 15€ em combustível por cada 100€ elegíveis, contados antes do ACP.
   - Poupa Mais 3€/30€: 3€ em combustível por cada 30€ elegíveis completos, por talão.
   - Só contam blocos completos. `repetir_a_cada_patamar` define se o bónus se repete e `max_por_cartao` limita-o por talão.
7. **Cupões:** cupões com `acumula: false` não se somam; testar automaticamente e aplicar apenas o melhor. Cada cupão é usado num só talão.
   - **Print de um cupão** (pedido em 31/12/2026): em Descontos, "Ler print do cupão" lê a imagem no próprio telemóvel (`lerCupao` e `alvoDoCupao`, em `app/leitura.js`): loja, desconto, datas, mínimo, se acumula, "1.ª compra" e a marca ou o artigo certo. Mostra os artigos que apanha e a pessoa confirma sempre. "Até 25%" é a promoção que já está no preço; o cupão é só o "10% extra". Por norma o desconto é **em cartão** (31/12/2026): só fica imediato se o cupão o disser.
8. **Preços sempre atualizados:** é a regra que dá utilidade à app (30/12/2026). Tudo o que se usa na lista atualiza-se sozinho todos os dias, e um preço com mais de um dia nunca passa por atual: aparece a data e "confirma na prateleira".
   - **Nada hardcoded:** todos os descontos, perfis, cupões ativos e tetos por loja são dinâmicos.
9. **Regras anti-artimanhas:**
   - escolher sempre o mais barato por kg, L, dose, rolo ou unidade, nunca pelo preço da embalagem, entre as que servem a quantidade pedida (até 25% a mais);
   - um formato maior e mais barato por kg não substitui o pedido: aparece como nota ("se levares 5 kg, fica a x €/kg");
   - Leve X Pague Y: sugerir levar mais 1 ou 2 quando compensa, incluindo trocar de marca;
   - **medidas sempre certas** (pedido em 31/12/2026): o preço por dose, unidade ou rolo do site vem arredondado aos cêntimos; quando bate certo com o número escrito no nome, vale o do nome. "GRÁTIS" não são gramas, "Nº4 KG" e "800G a 1200G" são ao kg, os litros de um saco do lixo não são conteúdo, e polpa de tomate em L compara-se com a de kg;
   - comparar por todas as medidas que a embalagem indicar; nunca pedir ao utilizador para escolher "comparar por";
   - nota contra a ilusão do preço: mais barato na etiqueta ou por litro, mas com menos doses e mais caro por dose;
   - histórico de preços/reduflação;
   - **memória dos preços** (`motor/historia.js`, ficheiro `historia.json` no ramo `precos`, público e só com preços de prateleira): avisa quando uma promoção já custava o mesmo antes, quando o desconto é menor do que parece e quando a embalagem encolheu. Uma descida verdadeira conta como promoção durante 21 dias;
   - **o preço riscado só conta se a loja o cobrava:** no Auchan, "PVPR" é o preço recomendado pela marca e nos artigos ao kg o preço interno é o da peça: nenhum dos dois é promoção (31/12/2026);
   - formatos "poupança" enganosos: avisa se a embalagem maior do mesmo artigo sair mais cara por kg, L ou dose;
   - peso escorrido em falta: estima-se pelo dos artigos iguais, e diz-se que é estimativa;
   - alerta de "falta pouco para o patamar" (até 20% do patamar), por talão, com sugestões de `enchimento_patamar` e favoritos.
10. **Quantidades:** cada item da lista tem quantidade e unidade (ex.: 2 kg, 40 doses), para comparar embalagens diferentes.
   - **Packs** (`motor/packs.js`, pedido em 31/12/2026): o que se vende em pack pode pedir-se em packs em vez de litros, kg ou unidades ("2 packs de 6 × 1 L"). Só se oferecem os packs que existem à venda; um artigo que já é pack entra logo em packs. A conta faz-se pelo total: outro pack ou soltos servem se for mais barato, desde que cada garrafa, pacote ou copo tenha o mesmo tamanho (até 20% de diferença).
11. **Orçamento:** mostrar o cabaz completo em cada loja e, à parte, a melhor divisão entre lojas. O utilizador indica quanto quer gastar em cada loja (ex.: 200€ no Pingo Doce, máximo do 15/15 com 2 cartões): enche-se primeiro essa loja com os artigos onde ela ganha mais, e o resto só vai para outra se for mais barato. Uma loja com preços em falta nunca é apresentada como a mais barata.

   - **Um só valor grande** (aprovado em 31/12/2026): "Pagas na caixa"; o que volta depois (cashback, saldo da loja, combustível) abre em "Ver com os bónus". O utilizador não percebia "líquido com/sem combustível": não usar essas palavras no ecrã.
   - **Menu de baixo com 5 botões** (aprovado em 31/12/2026): as listas guardadas abrem na Lista e as Faturas em Dados. Não juntar mais botões.

12. **Loja e marca por produto:** um produto pode ser só de certas lojas e só de marca própria ou de uma marca (`motor/escolhas.js`). Vai sempre para essa loja, mesmo mais caro ou sem preço, e o resto da lista continua a ser comparado. Avisar quando se vai a uma loja por muito pouco. As compras podem ser em dias diferentes: o que já foi riscado não muda de loja.
13. **À espera de promoção:** produtos que ainda não fazem falta ficam fora da lista e do total até haver uma promoção (qualquer uma) ou estarem a acabar (`motor/espera.js`). Só saem quando comprados ou retirados à mão.
14. **Na loja, as contas têm de bater certo antes da caixa** (`motor/compra.js`, `app/vistas/compra.js`). Tudo no separador Loja, ao tocar no nome do artigo; o visto só risca.
   - **Fora do plano:** juntar um artigo na loja, do catálogo ou só com nome e preço. Vai logo para o carrinho, fica preso a essa loja, só vale para esta compra e refaz total e bónus.
   - **Preço diferente na prateleira:** o preço corrigido **substitui** o lido do site, também quando é mais alto, com a nota "corrigido por ti". Se ficar mais caro do que noutra loja, avisar, sem mudar o artigo de loja.
   - **A peso:** escrever o peso da balança ou o valor da etiqueta (o mais certo). Até lá, o valor é estimado ("≈", "por pesar"). O peso real só vale para esta compra; a quantidade habitual não muda.
   - **Totais por talão:** no carrinho a pagar agora (com descontos e forma de pagamento), total previsto e o que falta confirmar; "Contas certas" só quando não faltar nada.
   - O que já está no carrinho **não muda de talão** nem de loja.
   - Tudo passa para os outros telemóveis.
   - O preço corrigido vale até o site mostrar um preço diferente do que tinha, no máximo 7 dias. Os artigos fora do plano contam para o limite da loja, com aviso e sem tirar nada.
   - **Leitor de código de barras** (`app/vistas/leitor.js`): identifica o artigo e pergunta se é o da lista, um a mais, ou só uma correção de preço. Pede sempre confirmação. Na etiqueta da balança lê também o valor ou o peso. O código normal não traz o preço: vem da app. Só o Auchan publica códigos: **todos** os artigos do Auchan têm de ficar na app com código de barras e fotografia, mas **só os consumíveis** (comida, bebidas, limpeza, higiene, bebé e animais; nada de parafarmácia, maquilhagem, tecnologia, brinquedos, livros, eletrodomésticos ou roupa de casa), pedido em 30/12/2026. Os das outras lojas aprendem-se na primeira leitura e passam para os outros telemóveis (`codigos`). O leitor do telemóvel falha em alguns códigos (garrafas, 31/12/2026): tenta-se sempre também a biblioteca incluída, e há "Tirar foto ao código". **Código desconhecido** (aprovado em 31/12/2026): a app pergunta o nome à lista pública Open Food Facts, só com o número do código, e a pessoa confirma sempre antes de guardar. **Marcas próprias** (pedido em 31/12/2026, `motor/marca-propria.js`): o código associa-se ao supermercado da marca (pela marca ou pelo começo do código) e ao artigo dessa loja com o mesmo nome e tamanho, com a imagem e o preço da loja; com outro tamanho não serve. A imagem da câmara nunca sai do telemóvel.
   - **Artigos primeiro** (aprovado em 31/12/2026): na Loja, as dicas ("se levares mais…") ficam fechadas em "💡 Ver dicas (n)". Só ficam à vista "falta pouco para o patamar" e "passaste do que querias gastar".
   - **Não há na loja:** retirar da lista desta compra, com confirmação; as contas refazem-se com as mesmas regras. Favoritos e escolhas do produto ficam.
15. **Faturas** (separador próprio, pedido em 30/12/2026): carregar PDF ou foto, ler, comparar com a lista e mostrar em nota o que diverge (quantidade, preço, artigos a mais ou em falta). Só muda a lista depois de o utilizador confirmar. As faturas nunca vão para o Git nem para serviços externos.
16. **Lista de compras:** em casa, quando algo está a acabar, lê-se o código de barras na Lista (`app/vistas/juntar-codigo.js`): a app pergunta a quantidade, o supermercado, a marca e se espera por promoção (pedido em 30/12/2026). nada sai da lista sem perguntar primeiro (ao tocar no produto, na variante ou ao chegar a zero). O ícone da internet mostra o produto em cada loja, lado a lado (foto, tamanho, preço e preço por medida), e pergunta em qual abrir; primeiro o artigo que se vê na imagem, e no Continente sem página conhecida, a pesquisa pelo nome. As lojas não deixam mostrar as suas páginas dentro da app.
   - **Preço em cada loja, logo na Lista** (aprovado em 31/12/2026; `motor/nas-lojas.js`, `app/vistas/nas-lojas.js`): ao juntar um produto vê-se quanto custa em cada loja, para a quantidade pedida, e a mais barata. É só uma noção: quem decide é o Orçamento, com a lista toda e os bónus. Falta de preço diz-se; o Continente só aparece se já houver preço dele.
   - **Pesquisa no topo da Lista** (pedido em 31/12/2026), antes de "À espera de promoção"; a pesquisar, os resultados vêm logo por baixo.
   - **A pesquisa da Lista e do Catálogo** mostra, por baixo dos produtos da app, os artigos das lojas com esse nome ("Nas lojas"): o que ainda não está na app não pode parecer que não existe (pedido em 31/12/2026, com ervilhas e lasanha). Os congelados têm corredor próprio e encontram-se por "congelado" mesmo quando o nome do artigo não o diz.
   - **Igual ou parecido nas outras lojas** (`motor/equivalentes.js`, pedido em 31/12/2026: compra mais no Pingo Doce, mas quer saber o mais barato do produto igual, parecido ou equivalente): ao tocar num artigo de uma loja mostra-se, por kg, litro ou dose, o igual ou mais parecido das outras e qual é o mais barato. Sabor ou tipo diferente (magro, sem lactose, bio) não serve; sem nenhum parecido, diz-se. A pessoa pode tirar um que não sirva. Os escolhidos ficam no produto (`artigos_juntos`), atualizam-se todos os dias e entram no Orçamento.
   - **Ovos** (pedido em 31/12/2026): além de M, L e XL, escolhe-se o tipo: do solo, ar livre ou biológicos (campo `tamanho`, `tipoDoOvo` em `motor/escolhas.js`). Os "M/L" servem a M e a L.
   - **Mais pormenores do género** (pedido em 31/12/2026): "M/L" é também uma escolha. Tudo o que as lojas vendem como variedade corrente tem de se poder escolher (T7 nas fraldas, sacos do lixo de 5 a 120 L, leite "inteiro" = gordo, queijo Gouda, sumos por fruta…). As variantes vêm das regras de `motor/regras.js` e chegam às contas por `novidades` no `data/db.json`.
   - O preço em cada loja diz "traz 24 un" quando a embalagem traz bem mais do que o pedido, e "mesmo preço" quando é igual. A marca Pingo Doce está muitas vezes no site em "As nossas marcas", sem corredor no endereço: aí reconhece-se pelo nome.
17. **Tamanhos:** têm de aparecer também as embalagens pequenas, em todos os produtos. Nas bebidas escolhe-se o tamanho de cada garrafa ou pacote (pequenas até 33 cl, médias de 50 cl, grandes de 1 L ou mais, ou qualquer), e só se comparam as desse tamanho. As sugestões mostram sempre o tamanho ("6 × 25 cl").

**Apontar sempre:** cada regra que o utilizador der ou confirmar fica escrita aqui, e o que falta fazer em `PENDENTES.md`, e o que servir para outra loja também no guião `docs/novo-supermercado.md` (pedido em 31/12/2026).

## Regra de trabalho

Avançar por fases e atualizar `PENDENTES.md` sempre que se concluir uma tarefa.

**Publicação:** o utilizador autorizou (30/12/2026) publicar no `main` as alterações que pedir, sem perguntar de cada vez, desde que todos os testes passem e não haja dados pessoais no que é publicado. Avisar sempre do que foi publicado. Continuar a perguntar antes de apagar dados, mexer nas regras de acesso ou na segurança, ou fazer algo que não foi pedido.
