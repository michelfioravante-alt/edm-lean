-- ============================================================================
-- 37_regras_negocio_v2.sql
-- 1) custo_externo em ordens_servico (valor cobrado por fornecedor terceiro)
-- 2) valor_orcado em moldes (orçamento fechado do molde/conjunto inteiro)
-- Idempotente.
-- ============================================================================

ALTER TABLE public.ordens_servico
    ADD COLUMN IF NOT EXISTS custo_externo numeric(12,2);

ALTER TABLE public.moldes
    ADD COLUMN IF NOT EXISTS valor_orcado numeric(12,2);
