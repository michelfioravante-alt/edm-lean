-- ============================================================================
-- 36_eventos_producao.sql
-- Linha do tempo cronológica de eventos de produção por operador / máquina / O.S.
-- Permite responder "o que o operador X fez na manhã/tarde do dia Y" mesmo quando
-- vários operadores atuam em fases diferentes da mesma O.S.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.eventos_producao (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
    os_id uuid REFERENCES public.ordens_servico(id) ON DELETE SET NULL,
    codigo_peca text,
    codigo_molde text,
    cliente text,
    setor text,
    maquina_nome text,
    operador_nome text,
    usuario_email text,
    tipo text NOT NULL,
    fase_origem text,
    fase_destino text,
    detalhe text,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_eventos_producao_empresa_data
    ON public.eventos_producao (empresa_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_eventos_producao_empresa_operador_data
    ON public.eventos_producao (empresa_id, operador_nome, created_at DESC)
    WHERE operador_nome IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_eventos_producao_os_data
    ON public.eventos_producao (os_id, created_at DESC)
    WHERE os_id IS NOT NULL;

ALTER TABLE public.eventos_producao ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "eventos_producao_select" ON public.eventos_producao;
DROP POLICY IF EXISTS "eventos_producao_insert" ON public.eventos_producao;
DROP POLICY IF EXISTS "eventos_producao_delete_admin" ON public.eventos_producao;

CREATE POLICY "eventos_producao_select"
    ON public.eventos_producao FOR SELECT TO authenticated
    USING (empresa_id = (SELECT public.get_user_empresa_id()));

CREATE POLICY "eventos_producao_insert"
    ON public.eventos_producao FOR INSERT TO authenticated
    WITH CHECK (empresa_id = (SELECT public.get_user_empresa_id()));

CREATE POLICY "eventos_producao_delete_admin"
    ON public.eventos_producao FOR DELETE TO authenticated
    USING (
        empresa_id = (SELECT public.get_user_empresa_id())
        AND (SELECT public.usuario_e_admin())
    );
