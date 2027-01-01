-- 30_estoque_categoria.sql
-- Separa estruturalmente Insumos (consumíveis por setor) de Ferramentas (Ferramental).
-- Idempotente: segura para executar mais de uma vez.

ALTER TABLE public.estoque_itens
    ADD COLUMN IF NOT EXISTS categoria text NOT NULL DEFAULT 'insumo';

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'estoque_itens_categoria_check'
          AND conrelid = 'public.estoque_itens'::regclass
    ) THEN
        ALTER TABLE public.estoque_itens
            ADD CONSTRAINT estoque_itens_categoria_check
            CHECK (categoria IN ('insumo', 'ferramenta'));
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_estoque_itens_empresa_categoria_setor
    ON public.estoque_itens (empresa_id, categoria, setor);
