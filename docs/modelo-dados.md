# Modelo de dados

Valores em euros nos dados; o motor calcula em cêntimos. Chave de preços: `produto_id::variante` (`_` sem variante).

## Produto

`metrica` (`kg`, `L`, `dose`, `rolo`, `un`) é a unidade em que se costuma comprar e a que decide o vencedor; as outras medidas da embalagem também são calculadas e mostradas. É preenchida pelo nome (`adivinharProduto`). `foto` (opcional) é uma miniatura JPEG em `data:`; sem ela mostra-se um desenho. `referencias` (opcional) guarda os nomes do artigo nos talões, para o encontrar no site da loja. `usa_peso_escorrido` compara pelo peso escorrido. `doses_por_litro` (opcional) converte doses em litros quando o site não indica doses.

## Item da lista

`{ produto_id, variante, quantidade, unidade }`. A unidade pode ser a métrica do produto ou `emb` (embalagens) ou um pack: `pack:6:1:L` são packs de 6 × 1 L (quantos traz, a medida de cada um e a métrica do produto).

## Oferta (preço numa loja)

```json
{
  "id": "x", "loja": "continente", "produto_id": "atum", "variante": "Azeite",
  "marca": "…", "nome": "…", "data": "2027-01-01",
  "preco_normal": 1.99, "preco_imediato": 1.49, "retorno_cartao": 0.2,
  "embalagem": { "peso_kg": 0.12, "peso_escorrido_kg": 0.085 },
  "promocao_quantidade": { "tipo": "leve_pague", "leve": 3, "pague": 2 },
  "a_peso": false, "esgotado": false, "patrocinado": false
}
```

- `embalagem`: `peso_kg`, `peso_escorrido_kg`, `volume_l`, `doses`, `rolos`, `unidades`.
- `retorno_cartao`: euros por embalagem (por kg se `a_peso`).
- Outra promoção: `{ "tipo": "n_unidade", "n": 2, "desconto_pct": 50 }`.

## Cupão

`{ id, loja, ambito, alvo, tipo, valor, minimo_compra, acumula, desde, validade, uma_vez, limite, ativo }`

- `alvo`: id da categoria, ou `{ produto_id?, variante?, marca?, nome? }` para `produto_especifico` (`nome`: palavras que o nome do artigo tem de ter).
- `uma_vez` (só na 1.ª compra) e `limite` (texto) são só avisos: a app não os conta.
- `acumula: false`: não se junta a outro cupão no mesmo artigo.
- Artigos com `excluido_campanha` não contam para mínimos nem para cupões de loja inteira.

## Perfil

- `camada_a`: `{ modo: "percentagem"|"valor", valor, reduz_elegivel }`. Usar `reduz_elegivel: true` só para descontos imediatos; `false` para cartão presente e vales. `valor_maximo` (opcional) limita o saldo com desconto por loja, ex.: 200€ em cartões ACP.
- `forma`: respostas do ecrã: `metodo` (`dinheiro`, `debito`, `credito` ou o id de um cartão presente), `compra_metodo` (como se pagou o cartão presente) e `resto_metodo` (o que passar do saldo), com `cartao`, `compra_cartao` e `resto_cartao`. `app/pagamento.js` traduz isto para `ativo`, `valor_maximo` e `pagamento`.
- Cartão presente: `valores` (ex.: 50, 100, 200) e `compra` (quantos de cada; vazio = compra toda).
- `valores_variaveis`: promoção cujos valores se editam no ecrã (15/15, 20/20, 30/30).
- `pagamento`: `{ cartao_presente: [ids], loja: [ids] }`, cartões por ordem de uso para comprar o cartão presente e para pagar na caixa (inclui a taxa de entrega).
- `grupo_exclusivo`: dos descontos ligados com o mesmo grupo, o motor usa só o melhor (ex.: cupão 15% e Carrega 10%).
- Continente Carrega (`camada_c.percentagens`): `modalidades` (`{ carregamento, valor }`: 100€ dão 10%, 50€ dão 5%), `carregado_em` (AAAA-MM-DD) e `dias` (30). Fora do prazo não conta. O saldo carregado não entra nas contas.
- `base-<loja>`: conjunto "Habitual" de cada loja, com cada promoção e pagamento num interruptor próprio.
- `camada_c.percentagens`: saldo em cartão, sobre o valor elegível.
- `camada_c.patamares`: `{ limiar, retorno_loja, retorno_combustivel, repetir_a_cada_patamar, max_por_cartao }`. `max_por_cartao` é o total em euros (loja + combustível) por talão.
- `acumula_com_cupoes: false`: não se junta a cupões de loja inteira; o motor escolhe o melhor.

## Cartões e movimentos

- `cartoes`: `{ id, nome, cashback_pct, limite_mensal }`. `limite_mensal` é o máximo de **cashback** por mês civil, em euros (`null` = sem limite). Débito tem `cashback_pct: 0`. Nunca guardar números de cartão.
- `movimentos`: `{ id, cartao_id, data, valor, cashback_pct, nota }`, pagamentos registados. `ajuste` (opcional) são euros de cashback a somar ao já ganho, quando o utilizador corrige à mão o que falta. O que falta do limite calcula-se a partir dos movimentos do mês.

## Listas gravadas

- `listas`: `{ id, nome, criada, gravada, artigos, riscados }`, com data e hora em ISO/UTC (mostradas na hora de Lisboa). `nome` vazio = mostra-se a data de criação.
- `definicoes.lista_aberta`: id da lista aberta, comum a todos os aparelhos. O conteúdo da lista aberta está sempre em `lista`; a cópia em `listas` atualiza-se em cada alteração e quando se troca de lista.
- `definicoes.regiao`: `continente`, `madeira` ou `acores`; escolhe os folhetos que se veem e o aviso dos preços nas ilhas. Vazio até a pessoa escolher.
- `definicoes.preco_na_hora`: `true` se a app deve confirmar os preços na página da loja ao usar a lista; comum a todos os aparelhos.

## Definições

- `criterio_comparacao`: `com_combustivel`, `sem_combustivel` ou `caixa`.
- `teto_compras` por loja, medido antes do cartão presente. É o campo "Quanto queres gastar aqui?". Com `teto_rigido: false` o que passar só sai se for mais barato noutra loja; com `true` o excedente é reencaminhado.
- `poupanca_minima_dividir`: abaixo deste valor, comprar tudo numa loja.

## Limites do motor

A divisão de talões é exata para 2 cartões quando não há cupões. Com cupões, com 3 ou mais cartões e na divisão entre lojas, a pesquisa é aproximada: pode, em casos raros, existir uma solução ligeiramente melhor.

## Novidades do catálogo inicial

`data/db.json` tem `definicoes.catalogo_versao` e `novidades: [{ versao, produtos: [ids], variantes: { id: [novas] }, nomes: { id: [antigo, novo] }, lojas: [ids de supermercados novos] }]`. Ao acrescentar produtos ao catálogo, sobe a versão e junta uma entrada: a app acrescenta-os uma só vez a cada conta, depois de receber os dados do servidor, sem repor os que foram apagados.

## Loja, marca e espera por promoção

- No produto: `so_lojas` (ids; vazio = qualquer) e `so_marca` (`null`, `"propria"` ou o nome de uma marca). Num artigo da lista, os mesmos campos valem só dessa vez. Só o ecrã "Onde compras isto?" escreve no produto; juntar à lista escreve no artigo.
- `espera` no produto: `{ variante, quantidade, unidade, desde, ate, comprado }`, e `so_lojas`/`so_marca` se foram escolhidas só para essa vez. Aparece à parte enquanto não estiver na lista nem comprado. Riscar na loja põe `comprado: true`.
- `fora_atualizacao` no produto: variantes retiradas da lista de atualização do Continente (`""` quando não há variantes).
- `favorito` no produto: `[{ variante, quantidade, unidade }]`, o que entra numa lista nova feita com os favoritos (menos o que estiver à espera de promoção).
- `comprado_em` não se guarda: é posto só para as contas, a partir dos riscados, para um artigo já comprado não mudar de loja.
- Avisos com a app fechada: `sw-avisos.js` lê os preços públicos e os produtos à espera, que ficam na cache `avisos` do aparelho.

## Na loja

- Item da lista, só para a compra atual: `oferta` (cópia do artigo que se leva, prende-o a essa loja), `fixo` (confirmado na janela, não só riscado), `real` (`{ n, kg, valor }`) e `extra` (artigo fora do plano: `{ nome, categoria, metrica, excluido_campanha, de }`, com `produto_id: "extra-…"`). Nada disto passa para uma lista repetida.
- `riscados`: chave `loja|talão|produto::variante` → `true`, ou o número de embalagens quando o artigo está dividido por dois talões.
- Oferta corrigida: `corrige: { id, preco }`, com o artigo do site que substitui e o preço que este tinha.
- `preco_kg`: preço por kg de um artigo pesado mas pedido à unidade.
- `codigos`: `{ id, nome, produto_id, variante, em: { [loja]: oferta }, tipo }`. `id` é o código de barras, ou `loja-` e os 7 primeiros algarismos numa etiqueta da balança; `tipo` diz se esta traz o `valor` ou o peso (`kg`). Os confirmados no Catálogo têm também `marca`, `propria` (loja da marca própria, ou null), `embalagem`, `a_peso`, `imagem` e `confirmado` (dia).
- No produto (e, só dessa vez, no artigo da lista): `tamanho` (`null`, `"pequena"`, `"media"` ou `"grande"`), pelo volume de cada garrafa ou pacote.
- No produto criado pela pessoa: `so_juntos: true` quando se escolheu "Só este artigo": contam apenas os `artigos_juntos`, e o primeiro é o que se escolheu.
- No produto criado pela pessoa: `artigos_fora` (`["loja|artigo"]`), os artigos com o mesmo nome que não são este produto. As ofertas encontradas pelo nome (`por_nome: true`) só existem no aparelho.
- `faturas`: `{ id, loja, data, total, lida, foto, lista_id, talao, outros, artigos: [{ nome, quantidade, preco, valor, a_peso, embalagem }] }`. Só no Firestore e nos backups; o PDF ou a fotografia não se guardam.
- Ramo `codigos` (público, leitura noturna): `estado-<loja>.json` (artigo → dados lidos e dia da leitura; só o dia quando não está à venda), `nomes-<loja>.json` (lista compacta para a procura), `progresso-<loja>.json` (artigos vistos e total por secção, `completo` depois da primeira volta e `novos` nos últimos 7 dias) e `ean/00.json` a `ean/99.json` (artigos do Auchan por código de barras, pelos 2 últimos algarismos).

## Folhetos das ilhas (ramo `precos`, públicos)

- `folhetos-lidos.json`: o que se leu das imagens, por folheto (`url`, `regiao`, `inicio`, `fim`, `versao`, `artigos: [{nome, antes, preco, por, pct}]`). Serve para não ler o mesmo folheto duas vezes; a `versao` muda quando a leitura melhora.
- `regioes.json`: `{versao, gerado, folhetos: [{url, nome, regiao, inicio, fim, precos: {id: [antes, novo]}, artigos, ofertas}]}`. `precos` são artigos do site; `artigos` só existem no folheto; `ofertas` são os frescos ao kg ligados a um produto do catálogo.

## Artigos do Continente trazidos com o atalho

Coleção `continente` (privada, só no Firestore e no aparelho): documentos `b0` a `b31` com `{artigos: {número: [nome, marca, preço, embalagem, a_peso, endereço, imagem, dia, setor]}}` e `indice` com `{bloco: carimbo}`. Não vão no backup: voltam a trazer-se com o atalho.

## Base do Continente (Firestore, coleção `continente`)

Blocos `b0` a `b31` com `artigos` (número → `[nome, marca, preço, embalagem, a peso, página, imagem, dia, setor]`) e `codigos` (código de barras → número do artigo, ou `null` se a pessoa o retirou), e o documento `indice` com o carimbo de cada bloco.
