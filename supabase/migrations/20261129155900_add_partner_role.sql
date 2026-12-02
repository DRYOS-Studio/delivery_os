-- Papel partner no enum user_role — migration separada (PostgreSQL não permite
-- usar o novo valor do enum na mesma transação que ADD VALUE; ver 55P04).

ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'partner';