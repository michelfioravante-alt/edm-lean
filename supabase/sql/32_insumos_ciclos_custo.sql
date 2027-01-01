-- ============================================================================
-- 32_insumos_ciclos_custo.sql
-- 1) estoque_itens: especificacao opcional (ex.: "Rolo 5 kg", "Galão 20 L")
--    e custo_unitario opcional (R$) para valor em estoque e consumo mensal.
-- 2) historico_consumiveis: adiciona estoque_item_id (evita quebrar vínculo
--    ao renomear insumo), quantidade consumida no ciclo e observacao.
-- 3) Backfill idempotente de estoque_item_id nos ciclos já existentes.
-- ============================================================================

ALTER TABLE public.estoque_itens
    ADD COLUMN IF NOT EXISTS especificacao text,
    ADD COLUMN IF NOT EXISTS custo_unitario numeric(12,2);

ALTER TABLE public.historico_consumiveis
    ADD COLUMN IF NOT EXISTS estoque_item_id uuid REFERENCES public.estoque_itens(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS quantidade numeric(12,3) NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS observacao text;

-- Backfill de estoque_item_id para ciclos antigos pelo nome dentro da mesma empresa
UPDATE public.historico_consumiveis hc
SET estoque_item_id = ei.id
FROM public.estoque_itens ei
WHERE hc.estoque_item_id IS NULL
  AND hc.empresa_id = ei.empresa_id
  AND lower(btrim(hc.item_nome)) = lower(btrim(ei.nome));

CREATE INDEX IF NOT EXISTS idx_historico_consumiveis_estoque_item_id
    ON public.historico_consumiveis (estoque_item_id);
