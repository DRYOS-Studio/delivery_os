# Migração Vercel → AWS Amplify Gen 3 (issue #294)

Supabase (banco, auth, storage) não muda.

## Etapas

1. **Código (este PR).** Verificação: testes, build, `npm ci` e artefato do adapter respondendo local.
2. **Preview da branch.** Só depois de confirmada a cópia da `VAULT_ENCRYPTION_KEY`. Região `us-east-2`.
   `CRON_SECRET`, `ZERNIO_API_KEY` e `NOTIFICATION_WEBHOOK_URL` vazias.
3. **Teste só com login e leitura.** Criar, editar ou comentar tarefa dispara `scheduleTaskWebhookDispatchAfter`
   (`src/lib/integrations/task-webhooks/schedule-dispatch.ts`) para destinos reais.
4. **Produção.** Merge com OK, domínio, SQLs de `docs/migrations-pending/` e URLs externas.

## Em aberto

- `after()` e o envio de WhatsApp em `notifyTaskAssignedWhatsAppFireAndForget` rodam depois da resposta, e a
  documentação da AWS lida não diz se isso é suportado. Medir no preview. Se o envio se perder, o WhatsApp
  passa para antes da resposta.
