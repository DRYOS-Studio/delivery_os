-- operacao: separa operacoes de entrega (painel /) de operacoes puramente financeiras (ex. comissoes SaaS).

ALTER TABLE public.operations
  ADD COLUMN IF NOT EXISTS is_delivery boolean NOT NULL DEFAULT true;

COMMENT ON COLUMN public.operations.is_delivery IS
  'operacao: true = conta no painel de entrega (/); false = operacao financeira/parceria sem frente de entrega.';

UPDATE public.operations o
SET is_delivery = false
FROM public.clients c
WHERE o.client_id = c.id
  AND c.slug = 'parcerias-saas'
  AND o.is_delivery IS DISTINCT FROM false;

NOTIFY pgrst, 'reload schema';