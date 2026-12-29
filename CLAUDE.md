# Comparador de Supermercados

Resumo permanente do projeto. Ler antes de qualquer tarefa, em conjunto com `PENDENTES.md`.

## Objetivo

PWA mobile-first (GitHub Pages) + Servidor MCP local (Node.js + Playwright) para comparar preços entre **Continente**, **Pingo Doce** e **Auchan**.

## Dados

- **Firebase Firestore** (plano Spark, gratuito): sincronização em tempo real entre o telemóvel do utilizador, o da mulher e o PC.
- `data/db.json` e Exportar/Importar JSON: **apenas** como backup offline.

## Regras críticas

1. **Indexação:** preços e pesquisas indexados por `produto + variante`.
2. **Detergentes e amaciadores:** priorizar `€/dose`, mas mostrar sempre `€/dose` + `€/L` lado a lado (fallback para `€/L` se faltar informação de doses).
3. **Conservas e congelados:** calcular `€/kg` pelo peso escorrido.
4. **Preços separados:** separar sempre `preco_normal`, `preco_imediato` e `retorno_cartao`.
5. **Cashback de cartão de crédito:** incide SEMPRE sobre o Valor de Caixa efetivo (após descontos imediatos/cartão presente).
6. **Vários cartões:** quando `num_cartoes > 1`, dividir automaticamente a lista em Talão 1, Talão 2, etc., e calcular os patamares (ex.: 15/15 e 3€/30€) individualmente por talão.
7. **Cupões:** cupões com `acumula: false` não se somam; testar automaticamente e aplicar apenas o melhor.
8. **Nada hardcoded:** todos os descontos, perfis, cupões ativos e tetos por loja são dinâmicos.
9. **Regras anti-artimanhas:**
   - Leve X Pague Y (+ aviso de oportunidade);
   - histórico de preços/reduflação;
   - formatos "poupança" enganosos;
   - alerta de "falta pouco para o patamar", com sugestões de `enchimento_patamar`.

## Regra de trabalho

Avançar por fases e atualizar `PENDENTES.md` sempre que se concluir uma tarefa.
