-- ============================================================================
-- 39_molde_horas_orcadas.sql
-- Permite orçar o molde também por horas previstas (além de valor em R$).
-- ============================================================================

ALTER TABLE public.moldes
  ADD COLUMN IF NOT EXISTS horas_orcadas numeric(10,2);
