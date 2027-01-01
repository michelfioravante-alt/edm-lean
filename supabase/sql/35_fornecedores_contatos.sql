-- 35_fornecedores_contatos.sql
-- Adiciona e-mail, telefone principal e contatos adicionais (jsonb) em public.fornecedores,
-- padronizando o cadastro com public.clientes. Idempotente.

ALTER TABLE public.fornecedores
    ADD COLUMN IF NOT EXISTS email text,
    ADD COLUMN IF NOT EXISTS telefone text,
    ADD COLUMN IF NOT EXISTS contatos jsonb NOT NULL DEFAULT '[]'::jsonb;
