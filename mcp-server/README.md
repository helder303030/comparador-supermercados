# Servidor MCP local (Fase 5)

Corre só no PC. Importa os cálculos de `../motor/index.js` e usa uma Service Account guardada fora do Git.

## Leitura dos preços

`node mcp-server/recolher.js pasta` lê o Pingo Doce e o Auchan (sem dependências nem browser) e escreve `precos.json` e `artigos.json`. Demora cerca de 10 minutos, de propósito. Corre no GitHub três vezes por dia.
