# Testes guardados

Três conjuntos. Nenhum usa dados pessoais nem precisa da conta: as listas são de exemplo e os preços são uma cópia dos públicos, de 02/01/2027, com a data parada nesse dia. Assim dão sempre o mesmo resultado, mesmo daqui a meses.

| Comando | O que faz | Tempo |
| --- | --- | --- |
| `npm test` | Contas e regras | poucos segundos |
| `npm run ensaios` | Abre a app num telemóvel a fingir e toca nos botões | cerca de 2 minutos |
| `npm run ensaios:nuvem` | Dois telemóveis a sincronizar, com uma nuvem a fingir (precisa de Java) | cerca de 1 minuto |

- Só alguns: `npm run ensaios -- continente lista`. A rapidez mede-se sozinha: `npm run ensaios -- rapidez`.
- Os ecrãs e o que cada ensaio escreveu ficam na pasta temporária que o comando diz no fim.
- `ensaios.json` diz quantas verificações cada ensaio tem de dar. Menos do que isso é falha.
- Precisa do Playwright com o Chromium. `comum.cjs` responde a todos os pedidos à internet com o que está em `dados/`.

## Ao mudar a app

1. Cada regra nova leva uma verificação: nas contas em `tests/`, nos botões e ecrãs num ficheiro daqui.
2. Um ensaio novo é um ficheiro `.cjs` que escreve `ok  …` ou `FALHA …`, e uma linha em `ensaios.json`.
3. Um erro encontrado pelo utilizador ganha primeiro um teste que o mostre, e só depois a correção.
4. Nunca pôr aqui listas, compras, talões, cupões nem capturas verdadeiras: o repositório é público.
