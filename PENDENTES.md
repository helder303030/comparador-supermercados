# Pendentes

Checklist por fases. Atualizar sempre que uma tarefa for concluída.

## Fase 0: Arranque

- [x] Repositório criado
- [x] `CLAUDE.md`
- [x] `PENDENTES.md`
- [x] Projeto Firebase criado (`firebase-config.js`)

## Fase 1: Estrutura e dados

- [x] Estrutura de pastas
- [x] `data/db.json` (51 produtos, variantes e presets)
- [x] `firebase-config.example.js`
- [x] Motor de cálculo partilhado (`motor/`) com testes
- [x] Formato dos dados documentado (`docs/modelo-dados.md`)
- [x] 3€/30€ repete a cada 30€ completos; 15/15 limitado a 100€ por cartão
- [x] Limite de saldo do cartão presente (ex.: 200€ em ACP)
- [x] Os 3€ do Poupa Mais são saldo em combustível
- [x] Regras do 15/15 e do Poupa Mais confirmadas pelo utilizador (talão real dispensado)

## Fase 2: PWA com 5 separadores

- [x] Lista de Compras (quantidade + unidade)
- [x] Catálogo & Gestão
- [x] Descontos/Perfis/Cupões Ativos
- [x] Introdução manual de preços
- [x] Orçamento Comparativo
- [x] Lista por Supermercado, com corredores e divisão de talões
- [x] Exportar/Importar JSON (backup local)
- [x] Registo de talão por texto colado ou PDF, com confirmação
- [x] Promoções e formas de pagamento separadas, a pedido do utilizador
- [x] Produtos em quadrados com imagem, por corredor, e novo produto só com o nome
- [ ] Atualizar o catálogo com as faturas do utilizador (dados pessoais e preços fora do Git)
- [x] "Quanto queres gastar aqui?" por loja, com divisão que enche primeiro essa loja
- [x] Leitor de talões acertado com o formato verdadeiro do Pingo Doce (loja, data, poupança imediata, criar produtos novos)
- [x] Ficheiro para juntar produtos e uma lista de compras ao catálogo, sem preços (o das faturas fica fora do Git)
- [x] Catálogo genérico alargado (161 produtos), que chega sozinho a quem já usa a app
- [x] Lista de compras recebida num link (`#lista=…`)
- [x] Leitor de talões também com o formato do Continente
- [x] Corredores recolhidos por defeito, um aberto de cada vez (Lista e Catálogo)
- [x] Separador Listas: várias listas com data e hora, gravação automática, editar, repetir e apagar
- [x] Descontos por perguntas (forma de pagamento → ACP → 15/15 editável → 3€/30€ → cupões)
- [x] Carteira de cartões com cashback, limite mensal e registo de pagamentos
- [ ] Experimentar a app nos telemóveis reais
- [ ] Afinar a leitura de talões com um talão verdadeiro (o formato é uma estimativa)

## Fase 3: Regras anti-artimanhas

- [x] Leve X Pague Y / 2.ª unidade: sugere levar mais 1 ou 2 quando compensa, também noutra marca, com botão para mudar a lista
- [x] Escolher a quantidade pedida e mostrar em nota o formato maior que fique mais barato por kg
- [x] Nota contra a ilusão do preço (menos doses, embalagens diferentes entre lojas)
- [x] Memória dos preços, reduflação e falsas promoções (31/12/2026; ganha força à medida que junta dias)
- [x] Alerta de formatos "poupança" enganosos (31/12/2026)
- [x] Alerta de enchimento de patamar (31/12/2026)

## Fase 4: Login, sincronização e publicação

- [x] Ativar o método Google em Authentication (consola Firebase)
- [x] Login Google na app
- [x] Autorizar o domínio do GitHub Pages em Authentication
- [ ] Limitar a `apiKey` ao domínio da app e ao `firebaseapp.com` (opcional)
- [x] Regras do Firestore escritas e testadas (`firestore.rules`)
- [x] Colar as regras na consola com os dois emails
- [x] Sincronização em tempo real com o Firestore (testada com emulador)
- [x] Login e ligação ao Firestore confirmados no 1.º telemóvel
- [ ] Confirmar a sincronização com o 2.º telemóvel
- [x] Publicação no GitHub Pages

## Fase 5: Servidor MCP local + Playwright

- [x] Teste dos sites (30/12/2026): o Pingo Doce e o Auchan deixam ler. O Continente bloqueia leituras automáticas (HTTP 403)
- [x] Leitura automática três vezes por dia no GitHub, sem PC (`.github/workflows/precos.yml`), para o ramo público `precos`
- [x] Ligar cada produto do catálogo aos artigos das lojas (`motor/regras.js`)
- [x] Mostrar os preços e as imagens na app, e ir buscar os mais recentes ao comparar
- [x] Procura por nome com imagens a cada letra, melhor preço por medida e melhor com os descontos ligados
- [x] Orçamento: em cada artigo, a loja com o melhor preço e a que mais poupa com os descontos ligados
- [ ] Ler os preços no próprio momento, com um botão (precisa de uma chave: decisão do utilizador)
- [x] Continente: a pessoa copia o texto de uma página e a app lê todos os produtos de uma vez, com confirmação (não há API pública nem se contorna o bloqueio)
- [x] Continente Carrega corrigido: 10% (100€) ou 5% (50€) em cartão durante 30 dias, à parte do saldo; cupão de 10%
- [x] Escolher loja e marca de cada produto; lista por loja que se mantém em dias diferentes
- [x] À espera de promoção, com aviso no telemóvel (Chrome no Android, com a app instalada)
- [ ] Confirmar os avisos em telemóveis reais; no iPhone só aparecem ao abrir a app
- [x] Favoritos, e lista nova já com eles
- [x] Imagem exata da loja e marca escolhidas (no Continente vem com o que se copia da página)
- [x] iPhones com iOS anterior ao 17.4: a app não abria (`app/compat.js`)
- [x] Loja: valor em cada artigo e o que se risca passa para "No carrinho"
- [x] Sincronização: escolhas feitas antes de entrar com a conta, só os campos mudados, voltar a ligar sozinha e aviso quando não está ligada
- [ ] Confirmar nos dois telemóveis reais que as escolhas de um aparecem no outro
- [x] Contas certas na loja (regra 14 do `CLAUDE.md`): artigo fora do plano, preço corrigido, peso real, totais por talão, artigos no carrinho presos ao talão
- [x] Leitor de código de barras, com códigos aprendidos e os do Auchan
- [x] "Não há na loja", com confirmação
- [x] Lista: perguntar antes de retirar um artigo e ícone que abre a página do artigo no site
- [ ] Confirmar em telemóveis reais: câmara (Android e iPhone) e etiqueta da balança de cada loja (pedir foto de uma)
- [x] Separador Faturas (regra 15): PDF e foto, comparar com a lista, acertar a lista
- [x] Fazer uma lista a partir de um talão já pago (31/12/2026)
- [ ] Faturas: confirmar com uma fatura do Auchan e com fotografias reais
- [x] Tamanhos (regra 17): escolha nas bebidas e tamanho nas sugestões
- [x] Leitura noturna de todos os artigos do Auchan e do Pingo Doce (`codigos.yml`)
- [x] Preço na hora: intermediário escrito e testado (`intermediario/`)
- [x] Preço na hora: conta no Cloudflare criada e intermediário instalado; Auchan e Pingo Doce aceitam
- [x] Preço na hora: app ligada (lista, favoritos e leitor de código de barras)
- [x] Preço na hora: interruptor para ligar e desligar
- [ ] Preço na hora: confirmar com a conta real no telemóvel
- [x] Continente: atalho no Chrome que traz os preços da página aberta, com escolha à mão do que não se reconhecer
- [x] Continente: atalho confirmado no telemóvel real (30/12/2026)
- [ ] Só se um site recusar tantas leituras: ler três vezes por dia apenas os artigos já usados e os favoritos, com uma lista secreta de números de artigos (precisa de novas regras do Firestore, com autorização do utilizador)
- [x] Produtos mais comuns lidos três vezes por dia, nas duas lojas
- [x] Todos os artigos de supermercado relidos todos os dias, e aviso quando um preço tem mais de um dia
- [x] Preços automáticos para os produtos criados na app, com "Não é este"
- [x] Todos os corredores de supermercado lidos três vezes por dia
- [x] Produtos novos entram sozinhos, com botão em Dados para procurar já e aviso se a leitura parar
- [x] Progresso da leitura dos artigos em Dados (sem gastar mensagens do Claude)
- [x] Leitura de todos os artigos completa e confirmada no Auchan e no Pingo Doce (31/12/2026)
- [ ] Confirmar no iPhone real que já abre
- [x] Botão "Atualizar Continente": os artigos da lista, um a um, com o atalho
- [x] Continente pelo ChatGPT (ligação oficial): copiar pedido e colar resposta, com contas conferidas
- [x] Texto do pedido ao ChatGPT acertado com o utilizador: a lista toda de uma vez, 12 artigos com preço (31/12/2026)
- [x] Carrinho do Continente pelo ChatGPT: pôr lá o que o Orçamento manda, ler e acertar os preços (31/12/2026)
- [x] Ligar os semelhantes entre lojas e marcas, lado a lado e pela medida, com "Serve-me" e "Não serve" (02/01/2027)
- [x] Nomes que faltavam ligar entre as três lojas: pimentos padrão, creme balsâmico, lasanha, gasosa, água oxigenada… (02/01/2027)
- [ ] Café em cápsulas: o produto do catálogo junta cápsulas de máquinas diferentes; perguntar ao utilizador que máquina tem e separar (Nespresso, Dolce Gusto, Delta Q, Tassimo)
- [ ] Ver com o utilizador se os parecidos que aparecem lhe servem, e corrigir os que não
- [x] Preços do Continente: marca e tamanho em cada linha, aviso de outro tamanho e dos que ficaram sem resposta (02/01/2027)
- [ ] **Lembrar ao utilizador** (pedido em 02/01/2027): botão "Não é este" nos produtos do Continente, que tira o preço errado, não o volta a trazer com visto e mostra como pôr o certo
- [x] Continente: o visto pode tirar-se também aos já guardados (02/01/2027)
- [x] Ensaios da app guardados no projeto, para se poderem repetir todos (02/01/2027)
- [x] Continente: pedir a lista toda outra vez (02/01/2027)
- [x] Lista de atualização por categorias (02/01/2027)
- [x] Lista de atualização com todos os produtos e variedades, fiambres e queijos novos, e escolha de quantos vão por pedido (02/01/2027)
- [x] Lista de atualização do Continente, em Dados (02/01/2027)
- [ ] Mensagem das imagens só com os artigos que nunca as tiveram: texto enviado ao utilizador para experimentar
- [x] Diz quando a conta sobe só porque se traz mais quantidade (02/01/2027)
- [x] Pedido ao Continente com os outros nomes do mesmo produto, experimentado com a cebola picada (02/01/2027)
- [x] Produtos à espera de promoção entram no pedido ao Continente, e as promoções de lá são assinaladas (02/01/2027)
- [x] Diz porquê quando o recomendado custa mais na etiqueta, mas traz mais (02/01/2027)
- [x] Packs: outro tamanho conta pela medida (litro, kg) e é sugerido quando sai mais barato (02/01/2027)
- [x] Em cada supermercado, "Pagas na caixa" e "Com descontos" lado a lado (02/01/2027)
- [x] Melhor poupança em cada artigo: o mais barato dos dois a verde (02/01/2027)
- [x] Imagens do Continente abertas pelo site deles, onde abrem (02/01/2027)
- [x] Imagens do Continente pelo ChatGPT (02/01/2027)
- [x] Preços do Continente: voltar à última resposta, imagem do produto e ligação para o ver no site (02/01/2027)
- [x] Pedido ao ChatGPT com nomes mais claros, tamanho e "não há" (02/01/2027)
- [x] App mais rápida a abrir e a responder; o aviso do valor da promoção acompanha a lista aberta (02/01/2027)
- [x] Pedido ao ChatGPT: artigos de marca Pingo Doce ou Auchan pedem-se da marca Continente (02/01/2027)
- [x] Lista: avisa se já se atingiu o valor da promoção; valor comparável em cada cartão do Orçamento (02/01/2027)
- [x] Artigo retirado ou que saiu do site já não impede de encontrar o equivalente (02/01/2027)
- [x] ✕ para apagar de uma vez em todas as pesquisas (02/01/2027)
- [x] Loja: um botão para a lista de cada loja do plano, à parte de "Tudo no…" (02/01/2027)
- [x] Nome da lista aberta e "Trocar" na Loja e no Orçamento (02/01/2027)
- [x] "Máxima poupança": uma lista por supermercado, mesmo abaixo da poupança mínima (02/01/2027)
- [x] Comparação justa: os mesmos artigos em todas as lojas, sem olhar às preferências; o que falta numa sai da conta de todas, com nota (02/01/2027)
- [x] Artigos de marca própria contam com o equivalente da marca própria das outras lojas (225 ligações do Pingo Doce ao Auchan, vistas à mão) (02/01/2027)
- [x] Favoritos: "Só este artigo" fica no lugar do produto geral (02/01/2027)
- [x] O mesmo artigo com o nome trocado reconhece-se nas outras lojas (1300 ligações entre Pingo Doce e Auchan, medidas em todos os artigos de marca); quando há dúvida, a app pergunta (02/01/2027)
- [x] Orçamento: quanto sai em cada opção, com a diferença, e títulos mais claros (02/01/2027)
- [x] Loja: o código do pack não se confunde com o da unidade (01/01/2027)
- [x] Catálogo: sugestões ao escrever o nome de um código que a app não conhece (01/01/2027)
- [x] Na Loja, ler o código põe no carrinho por defeito, com − e +, e soma quando se lê outra vez (31/12/2026)
- [x] Loja e marca escolhidas ao juntar valem só para essa lista; em "Só este artigo", loja mais barata ou uma certa (31/12/2026)
- [x] "Só este artigo" ao juntar à lista, e marca escolhida deixa de aparecer sem preço (31/12/2026)
- [x] Encolher por categoria também na Loja (31/12/2026)
- [x] Escolher ml e g ao escrever tamanhos e quantidades (31/12/2026)
- [x] Encolher a lista por categoria, aberta por defeito (31/12/2026)
- [x] Vinho lido pelo código aparecia como vinagre, e com o preço de outro vinho (31/12/2026)
- [x] Encher o carrinho do Continente com a lista toda, sem pôr a dobrar (31/12/2026)
- [ ] Confirmar no telemóvel o pedido do carrinho com a lista inteira (25 artigos)
- [ ] Ver se o ChatGPT dá as imagens dos produtos do Continente, para as mostrar na app
- [ ] Atualizar uma lista inteira com o ChatGPT com mais de 12 artigos; experimentar o "Um de cada vez"
- [ ] Ver se o Continente publica o endereço da ligação oficial para outros assistentes (Claude)
- [ ] Experimentar a cópia do Continente num telemóvel real e na página de favoritos ou do carrinho
- [ ] Ler promoções "Leve X Pague Y" e saldo em cartão nas páginas das lojas
- [ ] Acertar as ligações produto ↔ artigo que se revelem erradas no uso
- [ ] Servidor MCP local com Playwright e Service Account
- [ ] Links de pesquisa por loja
- [ ] Ler os cupões da conta em cartaocontinente.pt (sessão iniciada pelo utilizador)
- [ ] Fila de pedidos da PWA no Firestore
- [ ] `atualizar_precos`
- [ ] `calcular_orcamento`
- [ ] `adicionar_ao_carrinho`

## Juntar à lista (31/12/2026)

- [x] Ler o código de barras na Lista: quantidade, supermercado, marca e esperar por promoção
- [x] A pesquisa da Lista e do Catálogo mostra também os artigos das lojas
- [x] Corredor Congelados, com 15 produtos novos; "congelado" encontra-os mesmo sem estar no nome
- [x] Igual ou parecido nas outras lojas, com o mais barato por kg, litro ou dose
- [x] Pesos impossíveis do site (300 kg de lasanha) e comida de animais fora das comparações
- [x] Pedir em packs ("2 packs de 6 × 1 L"), na Lista, no leitor de códigos e na pesquisa
- [x] Leitor de códigos: segunda tentativa com a biblioteca incluída, códigos de lado e "Tirar foto ao código"
- [x] Código desconhecido: nome pela Open Food Facts, com confirmação
- [x] Código de marca própria: associado ao supermercado e ao artigo certo, com a imagem da loja
- [ ] Confirmar com o utilizador se os parecidos escolhidos fazem sentido
- [ ] O Continente só entra nesta comparação com os artigos trazidos pelo atalho: por fazer

## Revisão geral (31/12/2026)

- [x] Auchan: PVPR e preço da peça deixam de contar como promoção; artigos ao kg deixam de ser contados à unidade
- [x] Artigos errados (banana em rodelas, cabeças de peixe, cogumelos em lata…) fora dos produtos do catálogo
- [x] Dois telemóveis a mudar o mesmo artigo da lista ao mesmo tempo: ficam as duas mudanças
- [x] Retirar um artigo riscado tira também o visto
- [x] Confirmar os preços do Auchan depois da próxima leitura (feito em 31/12/2026)
- [x] Lista: preço em cada loja ao juntar um produto
- [x] Descontos: ler o print de um cupão, também dos específicos de uma marca
- [x] Ovos: marca Pingo Doce que não era reconhecida, e tipos (solo, ar livre, biológicos)
- [x] Cobertura dos sites revista (31/12/2026): panos, esponjas, película e alumínio, sacos, Be Beauty, filtros, lenha
- [x] Artigos indisponíveis no site: vistos de 2 em 2 dias (marcas próprias e comuns todos os dias) até voltarem
- [x] Guia para juntar outro supermercado (`docs/novo-supermercado.md`), com teste que diz o que falta
- [ ] Confirmar com mais prints verdadeiros de cupões (Continente e Auchan incluídos)
- [x] Loja: dicas num só botão; Lista: pesquisa no topo
- [x] Menu de baixo com 5 botões; Orçamento com um só valor grande

## Ideias para mais tarde

- [ ] Cartão presente ACP também na Wells (por agora, só no Pingo Doce)

## Medidas, variedades e folhetos (31/12/2026)

- [x] Medidas conferidas em todas as embalagens lidas: arredondamentos, "GRÁTIS", calibres, sacos do lixo e polpa de tomate
- [x] Variedades novas: ovos M/L, fraldas T7, sacos do lixo de 5 a 120 L, maçãs, queijos, sumos, iogurtes com pedaços…
- [x] Folhetos do Pingo Doce e do Auchan por região (continente, Madeira, Açores), com os artigos e preços quando dá para ler
- [x] Folhetos da Madeira e dos Açores lidos das imagens, sozinhos, com as promoções de lá nas contas
- [ ] Dos folhetos das ilhas ainda não se leem os "até 25% em toda a marca", nem os artigos sem preço antigo riscado
- [ ] Ligar mais artigos dos folhetos das ilhas às contas (cerca de 60 da Madeira só se veem no folheto)
- [x] Primeira leitura automática das ilhas no GitHub: Madeira 155 artigos, Açores 256, em 5 minutos; preços conferidos com as imagens
- [ ] Apanhar mais artigos do folheto dos Açores: nas duas páginas conferidas entrou pouco mais de metade, sem preços errados
- [ ] O utilizador escolher a região em Descontos

## Alimentar a app (31/12/2026)

- [x] Confirmar códigos de barras no Catálogo (produto, marca, tamanho, marca própria e loja), sem nada de compras
- [x] Etiquetas da balança: ensinar uma vez que artigo é, com o peso lido do código
- [x] v102: atalho com a página de queijos do Continente (200 lidos, 69 reconhecidos): a app espera pelo catálogo novo antes de reconhecer; mais 10 tipos de queijo
- [x] v103: o atalho traz até 1000 produtos por página, com aviso para trocar o antigo
- [x] v104: todos os artigos trazidos pelo atalho ficam na app, mesmo sem produto no catálogo, e passam para os outros telemóveis
- [x] v104: o que vem na página do Continente separa-se por categoria, com um visto em cada uma
- [ ] Confirmar com o utilizador, na página verdadeira, que o site manda a categoria de cada artigo
- [x] v105: atalho com os dados comprimidos, para a app não fechar com 700 produtos (confirmado no telemóvel do utilizador: 741 lidos, 438 reconhecidos, 584 na categoria Queijos)
- [x] v106: o atalho traz até 2000 produtos por página
- [x] v111: mais cerca de 280 produtos no catálogo (carnes, peixe, fruta, legumes, congelados, massas, bebidas, bolachas, chocolates, sopas, molhos, latas, papas, limpeza), com regras em `motor/regras-mais.js`; erros da página de massa corrigidos; o aviso ao guardar diz que todos ficam com preço
- [x] v113: "Sai-te a" é o preço sem nenhum desconto e cada desconto aparece discriminado, com a soma a bater certo ao cêntimo (testes com todas as combinações); um artigo de marca própria liga-se ao da outra loja também noutra embalagem (cebola do Continente)
- [x] v114: lista de nomes copiada pelo utilizador: ligações erradas corrigidas (e retiradas sozinhas dos preços já guardados) e 368 dos 540 nomes que a app não conhecia reconhecidos, com mais 44 produtos; "seleção", "atração" e "proteção" já não passam por comida de cão
- [x] v115: "Nomes para ensinar a app" guarda os nomes num documento (.txt), além de os copiar
- [x] v116: páginas do Continente com mais de 2000 produtos (Mercearia, 5344): o atalho guarda-os num documento, que se abre em "Produtos do Continente"
- [x] v117: "Sem espaço no telemóvel": os artigos das páginas grandes do Continente guardam-se uma só vez, e os repetidos saem sozinhos
- [x] v118: o papel de alumínio (em metros) parava todas as contas e o atalho ficava em "A ler os preços"; havia de parar também a leitura automática seguinte
- [x] Confirmado pelo utilizador: já consegue guardar a página de fruta e legumes (874 produtos)
- [ ] Confirmar com o utilizador, no telemóvel: atalho novo, documento nas Transferências e abrir na app
- [x] v119: documento com quase todos os nomes do Continente: cerca de 130 tipos de ligação errada corrigidos (garoupa no detergente, óleo de barba no óleo alimentar, anchovas no azeite…), mais 253 produtos no catálogo, e 4902 dos 5610 nomes que a app não conhecia reconhecidos; o resto são livros, lâmpadas, aparelhos e bebidas alcoólicas
- [x] v120: "Ver todos" na pesquisa da Lista e do Catálogo, com um pouco de cada tipo primeiro; pota inteira, tentáculos e tiras e cubos separados
- [x] v120: chocolate em pó ("bebida de chocolate solúvel") e papel higiénico ("liso", "extra suave") ligados entre as três lojas; massa de pimentão do Auchan; leite achocolatado já não conta como achocolatado em pó
- [ ] Ver se o café solúvel Delta "com cafeína" do Auchan é o "Clássico" das outras lojas (perguntar ao utilizador)
- [ ] Ver se há outros produtos a misturar cortes (polvo, lulas e choco), e perguntar ao utilizador antes de separar
- [ ] Bebidas alcoólicas do Continente: o utilizador traz mais tarde; ensinar depois
- [x] A cebola já aparece no Continente (confirmado pelo utilizador em 02/01/2027)
- [x] v112: botão para copiar os nomes do Continente (não reconhecidos, e os outros com o produto a que ficaram ligados); as ligações erradas da página de massa saem sozinhas
- [ ] Depois da próxima leitura, ver se os produtos novos têm preço no Auchan e no Pingo Doce e se o `precos.json` não ficou pesado
- [x] v110: fiambre, enchidos (chouriço, chourição, presunto, mortadela, salame, paio) e pizzas reconhecidos (página do utilizador: 60 em 91); o aviso do artigo esperado só aparece na página dele
- [x] v109: separador "Produtos do Continente" (Dados), com fotografia, preço e código de barras
- [ ] Pedidos ao ChatGPT com o nome exato do Continente, tirado dessa base (mandar o texto ao utilizador primeiro)
- [ ] Continuar a ensinar a app a reconhecer as páginas que o utilizador trouxer
- [x] v108: pão reconhecido (página do utilizador: 19 em 96): com côdea, de cereais, rústico, integral, centeio, hambúrguer, cachorro, leite e broa
- [x] v107: reconhece queijo de cabra fatiado, açoriano, de ovelha e de mistura, da ilha e DOP (Nisa, Serpa, Évora…); os já guardados reveem-se sozinhos
- [ ] Ver com o utilizador quantos queijos reconhece agora, e fazer o mesmo com outras páginas (fiambre, iogurtes…)
- [ ] Experimentar com a despensa, num telemóvel real
