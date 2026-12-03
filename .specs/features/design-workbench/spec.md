# DRY-294 — Specify (2026-12-03)

Autorização: Geral/Design e bancada real, integrando DRY-291 (arquivos privados 5 MiB) e DRY-293 (revisão interna). Candidata local; sem commit, remoto ou publicação. Protótipo HTML é somente referência visual. Calendário não pertence a esta entrega.

## Contrato e permissões antes de código

- `task_kind` aditivo, `general` por padrão; preservar tarefas, atribuições e XOR frente/área. Não conceder membership ao selecionar pessoa.
- Design tem campos tipados: briefing, copy aprovada, formato, dimensões, quantidade, revisor profile interno com acesso real à tarefa; responsáveis/prazo existentes.
- Leitura de bancada, arquivos e comentários exige profile admin/member e `can_see_task`, não somente operação. Parceiro/anon/outro membro não acessam. Selects de revisor não incluem contatos externos.
- `review` é aberto e aditivo. Geral pode usar review. Design só entra em review com entrega atual. Aprovação formal exige revisor designado/admin, motivo obrigatório e versão exata; lock da tarefa protege TOCTOU. Upload novo invalida aprovação. Autor/papel vêm da sessão no DB.
- Versões são imutáveis, numeradas atomicamente, uma atual. Referências http(s) apenas. Checklist persiste por tarefa.
- Arquivos de comentários e design usam bucket privado específico, max 5 arquivos por comentário e 5*1024*1024 bytes por arquivo. Metadata/FK/path amarram tarefa/comentário. PNG/JPEG/WebP/GIF/PDF/ZIP com assinatura binária (validação limitada, não antivírus); SVG não inline, preferir rejeitar. Download autenticado, privado, attachment, nosniff, URLs assinadas curtas; nenhum service-role para contornar RLS.
- Escrita de comentário/arquivo segue permissão real de escrita da tarefa. Excluir só autor/admin, com resultado confirmado e tratamento dos arquivos antes da exclusão do comentário. Falhas parciais exigem compensação e mensagem explícita se a limpeza falhar.
- Zero rows/no-op/conflito não podem devolver sucesso indevido. Geral continua fluxo atual. MCP antigo mantém campos/status, recebendo review.

## Aceite

TDD por tranche, migrations novas reaplicáveis e ordem segura, testes SQL no Docker próprio `--network none` sem porta, gates npm test/typecheck/build e lint comparado ao baseline. QA visual sintético 375/1280 para componentes reais; não declarar E2E autenticado sem banco. Nenhuma UI placeholder funcional. Publicação bloqueada até SQL aplicado por Rafael e validação Amora.

## Regra de corte

Prazo máximo 90 min a partir de 14:33 -03, checkpoint até 15:15. Se o pacote não couber com segurança, entregar parcela funcional independente, marcar claramente critérios não atendidos e bloquear publicação como DRY-294 completo. Não ativar seletor Design sem bancada/persistência suficientes.
