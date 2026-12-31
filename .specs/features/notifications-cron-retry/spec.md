# Cron de notificações: nova tentativa e prioridade do SLA (issue #296)

| Requisito | Prova |
|---|---|
| Um envio aceito (2xx) por dia civil de São Paulo, sem atraso de um dia para o outro | `route.retry.test.ts`: "não repete o que foi entregue" e "por vários dias seguidos…" |
| Disparo imediato de SLA espera 30 min após falha | `triggers.test.ts` |
| Mesma `Idempotency-Key` em toda tentativa do dia | `route.retry.test.ts`: "a chave de idempotência…" |
| Falha volta na execução seguinte | "tenta de novo só o que falhou" |
| SLA sai com frentes lentas; quem falhou vai para o fim da fila | "com frentes lentas o SLA sai…" |
| Resumo uma vez por dia civil de São Paulo | "resumo entregue no fim do dia não atrasa…" |
| DNS sem resposta desiste em 5 s | `webhook-url-dns.test.ts` |

Risco aceito: um destino que recebe o alerta mas demora mais de 10 s para responder conta como falha e recebe de novo, com a mesma `Idempotency-Key`.
