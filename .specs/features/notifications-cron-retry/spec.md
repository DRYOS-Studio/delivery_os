# Cron de notificações: nova tentativa e prioridade do SLA (issue #296)

| Requisito | Prova |
|---|---|
| Entregue (2xx) não se repete em 24 h | `route.retry.test.ts`: "não repete o que foi entregue" |
| Falha volta na execução seguinte | "tenta de novo só o que falhou" |
| SLA sai com frentes lentas; quem falhou vai para o fim da fila | "com frentes lentas o SLA sai…" |
| Resumo uma vez por dia civil de São Paulo | "resumo entregue no fim do dia não atrasa…" |
| DNS sem resposta desiste em 5 s | `webhook-url-dns.test.ts` |

Risco aceito: um destino que recebe o alerta mas demora mais de 10 s para responder conta como falha e recebe de novo.
