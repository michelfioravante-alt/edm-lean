-- ============================================================================
-- 34_ferramental_regras.sql
-- Regras de negócio, integridade e atomicidade do módulo Ferramental:
-- 1) Colunas de vínculo e rastreabilidade (setor em ferramental, ferramental_nome
--    e quebra_estoque_id em historico_ferramental, ferramental_id em
--    ferramentas_maquina e historico_quebras_estoque).
-- 2) Constraints de status/horas e índice único de código individual por empresa.
-- 3) Policies RLS: DELETE em ferramental exclusivo de admin; históricos append-only
--    (SELECT + INSERT; DELETE apenas admin para limpeza de dados [DEMO]).
-- 4) RPCs atômicas:
--    - serializar_ferramental_estoque (baixa SKU + movimentação + cria peça + histórico)
--    - evento_ciclo_ferramental (alocacao | devolucao | reafiacao | quebra + magazine)
--    - remover_ferramental (admin; remove peça + devolução opcional ao estoque)
--    - somar_horas_ferramental (incremento atômico somente na máquina/ferramentas da O.S.)
-- ============================================================================

-- 1. Colunas e backfill -------------------------------------------------------
ALTER TABLE public.ferramental
    ADD COLUMN IF NOT EXISTS setor text DEFAULT 'CNC';

UPDATE public.ferramental f
SET setor = ei.setor
FROM public.estoque_itens ei
WHERE f.estoque_item_id = ei.id
  AND ei.setor IN ('CNC', 'TORNO', 'CONVENCIONAL');

UPDATE public.ferramental f
SET setor = coalesce(m.setor, 'CNC')
FROM public.maquinas m
WHERE f.maquina_id = m.id
  AND (f.setor IS NULL OR f.setor NOT IN ('CNC', 'TORNO', 'CONVENCIONAL'));

UPDATE public.ferramental
SET setor = 'CNC'
WHERE setor IS NULL OR setor NOT IN ('CNC', 'TORNO', 'CONVENCIONAL');

UPDATE public.ferramental
SET codigo = nullif(btrim(codigo), '')
WHERE codigo IS NOT NULL;

ALTER TABLE public.historico_ferramental
    ADD COLUMN IF NOT EXISTS ferramental_nome text,
    ADD COLUMN IF NOT EXISTS maquina_id uuid REFERENCES public.maquinas(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS quebra_estoque_id uuid REFERENCES public.historico_quebras_estoque(id) ON DELETE SET NULL;

UPDATE public.historico_ferramental hf
SET ferramental_nome = CASE
        WHEN f.codigo IS NOT NULL AND btrim(f.codigo) <> '' THEN f.nome || ' [' || btrim(f.codigo) || ']'
        ELSE f.nome
    END
FROM public.ferramental f
WHERE hf.ferramental_id = f.id
  AND hf.ferramental_nome IS NULL;

ALTER TABLE public.ferramentas_maquina
    ADD COLUMN IF NOT EXISTS ferramental_id uuid REFERENCES public.ferramental(id) ON DELETE SET NULL;

ALTER TABLE public.historico_quebras_estoque
    ADD COLUMN IF NOT EXISTS ferramental_id uuid REFERENCES public.ferramental(id) ON DELETE SET NULL;

-- 2. Constraints e Índices ----------------------------------------------------
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'ferramental_status_check'
          AND conrelid = 'public.ferramental'::regclass
    ) THEN
        ALTER TABLE public.ferramental
            ADD CONSTRAINT ferramental_status_check
            CHECK (status IN ('disponivel', 'em_uso', 'quebrado'));
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'ferramental_horas_nonneg_check'
          AND conrelid = 'public.ferramental'::regclass
    ) THEN
        ALTER TABLE public.ferramental
            ADD CONSTRAINT ferramental_horas_nonneg_check
            CHECK (
                coalesce(vida_util_horas, 0) >= 0
                AND coalesce(alerta_horas, 0) >= 0
                AND coalesce(horas_usadas, 0) >= 0
            );
    END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_ferramental_empresa_codigo
    ON public.ferramental (empresa_id, lower(btrim(codigo)))
    WHERE codigo IS NOT NULL AND btrim(codigo) <> '';

CREATE INDEX IF NOT EXISTS idx_ferramental_empresa_setor_status
    ON public.ferramental (empresa_id, setor, status);

CREATE INDEX IF NOT EXISTS idx_historico_ferramental_empresa_data
    ON public.historico_ferramental (empresa_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_historico_ferramental_quebra_estoque
    ON public.historico_ferramental (quebra_estoque_id)
    WHERE quebra_estoque_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_historico_quebras_empresa_data
    ON public.historico_quebras_estoque (empresa_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ferramentas_maquina_ferramental_ativo
    ON public.ferramentas_maquina (empresa_id, ferramental_id)
    WHERE ativo = true AND ferramental_id IS NOT NULL;

-- 3. Policies RLS granulares --------------------------------------------------
-- ferramental: SELECT/INSERT/UPDATE pela empresa; DELETE apenas Gestor (admin)
DROP POLICY IF EXISTS "Usuários gerenciam ferramental da própria empresa" ON public.ferramental;
DROP POLICY IF EXISTS "ferramental_select" ON public.ferramental;
DROP POLICY IF EXISTS "ferramental_insert" ON public.ferramental;
DROP POLICY IF EXISTS "ferramental_update" ON public.ferramental;
DROP POLICY IF EXISTS "ferramental_delete_admin" ON public.ferramental;

CREATE POLICY "ferramental_select"
    ON public.ferramental FOR SELECT TO authenticated
    USING (empresa_id = public.get_user_empresa_id());

CREATE POLICY "ferramental_insert"
    ON public.ferramental FOR INSERT TO authenticated
    WITH CHECK (empresa_id = public.get_user_empresa_id());

CREATE POLICY "ferramental_update"
    ON public.ferramental FOR UPDATE TO authenticated
    USING (empresa_id = public.get_user_empresa_id())
    WITH CHECK (empresa_id = public.get_user_empresa_id());

CREATE POLICY "ferramental_delete_admin"
    ON public.ferramental FOR DELETE TO authenticated
    USING (empresa_id = public.get_user_empresa_id() AND public.usuario_e_admin());

-- historico_ferramental: append-only (SELECT + INSERT; DELETE só admin)
DROP POLICY IF EXISTS "Usuários veem histórico ferramental da própria empresa" ON public.historico_ferramental;
DROP POLICY IF EXISTS "Usuários registram histórico ferramental da própria empresa" ON public.historico_ferramental;
DROP POLICY IF EXISTS "historico_ferramental_select" ON public.historico_ferramental;
DROP POLICY IF EXISTS "historico_ferramental_insert" ON public.historico_ferramental;
DROP POLICY IF EXISTS "historico_ferramental_delete_admin" ON public.historico_ferramental;

CREATE POLICY "historico_ferramental_select"
    ON public.historico_ferramental FOR SELECT TO authenticated
    USING (empresa_id = public.get_user_empresa_id());

CREATE POLICY "historico_ferramental_insert"
    ON public.historico_ferramental FOR INSERT TO authenticated
    WITH CHECK (empresa_id = public.get_user_empresa_id());

CREATE POLICY "historico_ferramental_delete_admin"
    ON public.historico_ferramental FOR DELETE TO authenticated
    USING (empresa_id = public.get_user_empresa_id() AND public.usuario_e_admin());

-- historico_quebras_estoque: append-only (SELECT + INSERT; DELETE só admin)
DROP POLICY IF EXISTS "hqe_all" ON public.historico_quebras_estoque;
DROP POLICY IF EXISTS "historico_quebras_select" ON public.historico_quebras_estoque;
DROP POLICY IF EXISTS "historico_quebras_insert" ON public.historico_quebras_estoque;
DROP POLICY IF EXISTS "historico_quebras_delete_admin" ON public.historico_quebras_estoque;

CREATE POLICY "historico_quebras_select"
    ON public.historico_quebras_estoque FOR SELECT TO authenticated
    USING (empresa_id = public.get_user_empresa_id());

CREATE POLICY "historico_quebras_insert"
    ON public.historico_quebras_estoque FOR INSERT TO authenticated
    WITH CHECK (empresa_id = public.get_user_empresa_id());

CREATE POLICY "historico_quebras_delete_admin"
    ON public.historico_quebras_estoque FOR DELETE TO authenticated
    USING (empresa_id = public.get_user_empresa_id() AND public.usuario_e_admin());

-- 4. RPCs Atômicas ------------------------------------------------------------

-- 4.1 Serializar peça física a partir de 1 unidade do SKU de estoque
CREATE OR REPLACE FUNCTION public.serializar_ferramental_estoque(
    p_estoque_item_id uuid,
    p_nome text DEFAULT NULL,
    p_tipo text DEFAULT 'Fresa',
    p_codigo text DEFAULT NULL,
    p_vida_util_horas numeric DEFAULT 0,
    p_alerta_horas numeric DEFAULT 0,
    p_observacao text DEFAULT NULL,
    p_operador text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $function$
DECLARE
    v_emp uuid := public.get_user_empresa_id();
    v_sku public.estoque_itens%ROWTYPE;
    v_novo_saldo numeric(12,3);
    v_nome text;
    v_codigo text := nullif(btrim(p_codigo), '');
    v_vida numeric := greatest(0, round(coalesce(p_vida_util_horas, 0), 2));
    v_alerta numeric := greatest(0, round(coalesce(p_alerta_horas, 0), 2));
    v_setor text;
    v_mov public.movimentacoes_estoque%ROWTYPE;
    v_ferr public.ferramental%ROWTYPE;
    v_hist public.historico_ferramental%ROWTYPE;
    v_rotulo text;
BEGIN
    IF auth.uid() IS NULL OR v_emp IS NULL OR NOT public.empresa_pode_escrever() THEN
        RAISE EXCEPTION 'Sem permissão para serializar ferramenta.';
    END IF;

    IF v_vida > 0 AND v_alerta > v_vida THEN
        RAISE EXCEPTION 'O alerta de horas restantes (% h) não pode ser maior que a vida útil (% h).', v_alerta, v_vida;
    END IF;

    IF v_codigo IS NOT NULL AND EXISTS (
        SELECT 1 FROM public.ferramental
        WHERE empresa_id = v_emp AND codigo IS NOT NULL AND lower(btrim(codigo)) = lower(v_codigo)
    ) THEN
        RAISE EXCEPTION 'Já existe uma ferramenta cadastrada com o código "%".', v_codigo;
    END IF;

    SELECT * INTO v_sku
    FROM public.estoque_itens
    WHERE id = p_estoque_item_id AND empresa_id = v_emp
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'SKU de ferramenta não encontrado no estoque.';
    END IF;

    IF coalesce(v_sku.setor, 'TODOS') NOT IN ('CNC', 'TORNO', 'CONVENCIONAL') AND v_sku.categoria <> 'ferramenta' THEN
        RAISE EXCEPTION 'Apenas itens de usinagem (CNC, Torno ou Convencional) podem ser serializados em Ferramental.';
    END IF;

    IF v_sku.quantidade < 1 THEN
        RAISE EXCEPTION 'Sem saldo disponível em "%" para serializar (saldo atual: % %). Dê entrada primeiro.', v_sku.nome, v_sku.quantidade, v_sku.unidade;
    END IF;

    v_novo_saldo := round(v_sku.quantidade - 1, 3);
    v_nome := coalesce(nullif(btrim(p_nome), ''), v_sku.nome);
    v_setor := CASE
        WHEN v_sku.setor IN ('CNC', 'TORNO', 'CONVENCIONAL') THEN v_sku.setor
        ELSE 'CNC'
    END;

    PERFORM set_config('edm.estoque_rpc', 'on', true);
    UPDATE public.estoque_itens
       SET quantidade = v_novo_saldo
     WHERE id = v_sku.id
    RETURNING * INTO v_sku;

    v_rotulo := CASE WHEN v_codigo IS NOT NULL THEN v_nome || ' [' || v_codigo || ']' ELSE v_nome END;

    INSERT INTO public.movimentacoes_estoque
        (empresa_id, estoque_item_id, item_nome, tipo, quantidade, quantidade_resultante, motivo, operador_nome, observacao)
    VALUES
        (v_emp, v_sku.id, v_sku.nome, 'saida', 1, v_novo_saldo,
         'Serialização p/ Ferramental (' || v_rotulo || ')',
         nullif(btrim(p_operador), ''), nullif(btrim(p_observacao), ''))
    RETURNING * INTO v_mov;

    INSERT INTO public.ferramental
        (empresa_id, estoque_item_id, setor, nome, tipo, codigo, vida_util_horas, alerta_horas, horas_usadas, status, observacao)
    VALUES
        (v_emp, v_sku.id, v_setor, v_nome, coalesce(nullif(btrim(p_tipo), ''), 'Fresa'),
         v_codigo, v_vida, v_alerta, 0, 'disponivel', nullif(btrim(p_observacao), ''))
    RETURNING * INTO v_ferr;

    INSERT INTO public.historico_ferramental
        (empresa_id, ferramental_id, ferramental_nome, evento, operador_nome, horas_no_evento, observacao)
    VALUES
        (v_emp, v_ferr.id, v_rotulo, 'serializacao', nullif(btrim(p_operador), ''), 0,
         coalesce(nullif(btrim(p_observacao), ''), 'Peça serializada a partir do SKU ' || v_sku.nome))
    RETURNING * INTO v_hist;

    RETURN jsonb_build_object(
        'item', to_jsonb(v_sku),
        'movimentacao', to_jsonb(v_mov),
        'ferramental', to_jsonb(v_ferr),
        'historico', to_jsonb(v_hist)
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.serializar_ferramental_estoque(uuid, text, text, text, numeric, numeric, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.serializar_ferramental_estoque(uuid, text, text, text, numeric, numeric, text, text) TO authenticated;

-- 4.2 Eventos atômicos de ciclo de vida (alocacao | devolucao | reafiacao | quebra)
CREATE OR REPLACE FUNCTION public.evento_ciclo_ferramental(
    p_ferramental_id uuid,
    p_evento text,
    p_maquina_id uuid DEFAULT NULL,
    p_operador text DEFAULT NULL,
    p_observacao text DEFAULT NULL,
    p_nova_vida_util numeric DEFAULT NULL,
    p_quebra_estoque_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $function$
DECLARE
    v_emp uuid := public.get_user_empresa_id();
    v_ferr public.ferramental%ROWTYPE;
    v_maq public.maquinas%ROWTYPE;
    v_maq_id uuid;
    v_maq_nome text;
    v_horas_antes numeric;
    v_nova_vida numeric;
    v_novo_alerta numeric;
    v_obs text := nullif(btrim(p_observacao), '');
    v_rotulo text;
    v_hist public.historico_ferramental%ROWTYPE;
BEGIN
    IF auth.uid() IS NULL OR v_emp IS NULL OR NOT public.empresa_pode_escrever() THEN
        RAISE EXCEPTION 'Sem permissão para atualizar ferramental.';
    END IF;

    IF p_evento NOT IN ('alocacao', 'devolucao', 'reafiacao', 'quebra') THEN
        RAISE EXCEPTION 'Evento de ferramental inválido: %.', p_evento;
    END IF;

    SELECT * INTO v_ferr
    FROM public.ferramental
    WHERE id = p_ferramental_id AND empresa_id = v_emp
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Ferramenta física não encontrada.';
    END IF;

    v_horas_antes := coalesce(v_ferr.horas_usadas, 0);
    v_rotulo := CASE
        WHEN v_ferr.codigo IS NOT NULL AND btrim(v_ferr.codigo) <> '' THEN v_ferr.nome || ' [' || btrim(v_ferr.codigo) || ']'
        ELSE v_ferr.nome
    END;

    -- Resolve máquina atual (se houver)
    IF v_ferr.maquina_id IS NOT NULL THEN
        SELECT nome INTO v_maq_nome FROM public.maquinas WHERE id = v_ferr.maquina_id AND empresa_id = v_emp;
        v_maq_id := v_ferr.maquina_id;
    END IF;

    IF p_evento = 'alocacao' THEN
        IF v_ferr.status = 'quebrado' THEN
            RAISE EXCEPTION 'Ferramenta quebrada não pode ser alocada em máquina. Reafie ou substitua primeiro.';
        END IF;
        IF p_maquina_id IS NULL THEN
            RAISE EXCEPTION 'Selecione a máquina de destino.';
        END IF;

        SELECT * INTO v_maq FROM public.maquinas WHERE id = p_maquina_id AND empresa_id = v_emp;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'Máquina selecionada não encontrada.';
        END IF;
        IF coalesce(v_maq.setor, 'CNC') NOT IN ('CNC', 'TORNO', 'CONVENCIONAL') THEN
            RAISE EXCEPTION 'Ferramental só pode ser alocado em máquinas de CNC, Torno ou Convencional.';
        END IF;

        -- Se estava em outra máquina no magazine, fecha o vínculo anterior
        IF v_ferr.maquina_id IS NOT NULL AND v_ferr.maquina_id <> p_maquina_id THEN
            UPDATE public.ferramentas_maquina
               SET ativo = false, removido_em = now(), motivo_remocao = 'realocacao'
             WHERE empresa_id = v_emp AND ferramental_id = v_ferr.id AND ativo = true;
        END IF;

        v_maq_id := v_maq.id;
        v_maq_nome := v_maq.nome;

        UPDATE public.ferramental
           SET status = 'em_uso',
               maquina_id = v_maq.id
         WHERE id = v_ferr.id
        RETURNING * INTO v_ferr;

    ELSIF p_evento = 'devolucao' THEN
        IF v_ferr.status = 'quebrado' THEN
            RAISE EXCEPTION 'Ferramenta quebrada não pode voltar como disponível sem reafiação.';
        END IF;

        UPDATE public.ferramentas_maquina
           SET ativo = false, removido_em = now(), motivo_remocao = 'devolucao_ferramentaria'
         WHERE empresa_id = v_emp AND ferramental_id = v_ferr.id AND ativo = true;

        UPDATE public.ferramental
           SET status = 'disponivel',
               maquina_id = NULL
         WHERE id = v_ferr.id
        RETURNING * INTO v_ferr;

        v_obs := coalesce(v_obs, 'Devolvida à ferramentaria');

    ELSIF p_evento = 'reafiacao' THEN
        v_nova_vida := CASE
            WHEN p_nova_vida_util IS NOT NULL AND p_nova_vida_util >= 0 THEN round(p_nova_vida_util, 2)
            ELSE coalesce(v_ferr.vida_util_horas, 0)
        END;
        v_novo_alerta := CASE
            WHEN v_nova_vida > 0 AND coalesce(v_ferr.alerta_horas, 0) > v_nova_vida THEN v_nova_vida
            ELSE coalesce(v_ferr.alerta_horas, 0)
        END;

        UPDATE public.ferramentas_maquina
           SET ativo = false, removido_em = now(), motivo_remocao = 'reafiacao'
         WHERE empresa_id = v_emp AND ferramental_id = v_ferr.id AND ativo = true;

        UPDATE public.ferramental
           SET status = 'disponivel',
               maquina_id = NULL,
               horas_usadas = 0,
               vida_util_horas = v_nova_vida,
               alerta_horas = v_novo_alerta
         WHERE id = v_ferr.id
        RETURNING * INTO v_ferr;

        v_obs := coalesce(v_obs, 'Reafiação concluída — contador de horas zerado');

    ELSIF p_evento = 'quebra' THEN
        IF v_ferr.status = 'quebrado' THEN
            RAISE EXCEPTION 'Esta ferramenta já está marcada como quebrada.';
        END IF;

        IF p_maquina_id IS NOT NULL THEN
            SELECT id, nome INTO v_maq_id, v_maq_nome
            FROM public.maquinas
            WHERE id = p_maquina_id AND empresa_id = v_emp;
        END IF;

        UPDATE public.ferramentas_maquina
           SET ativo = false, removido_em = now(), motivo_remocao = 'quebra'
         WHERE empresa_id = v_emp AND ferramental_id = v_ferr.id AND ativo = true;

        UPDATE public.ferramental
           SET status = 'quebrado',
               maquina_id = NULL
         WHERE id = v_ferr.id
        RETURNING * INTO v_ferr;
    END IF;

    INSERT INTO public.historico_ferramental
        (empresa_id, ferramental_id, ferramental_nome, evento, maquina_id, maquina_nome,
         operador_nome, horas_no_evento, observacao, quebra_estoque_id)
    VALUES
        (v_emp, v_ferr.id, v_rotulo, p_evento, v_maq_id, v_maq_nome,
         nullif(btrim(p_operador), ''), v_horas_antes, v_obs, p_quebra_estoque_id)
    RETURNING * INTO v_hist;

    RETURN jsonb_build_object(
        'ferramental', to_jsonb(v_ferr),
        'historico', to_jsonb(v_hist)
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.evento_ciclo_ferramental(uuid, text, uuid, text, text, numeric, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.evento_ciclo_ferramental(uuid, text, uuid, text, text, numeric, uuid) TO authenticated;

-- 4.3 Remover ferramenta (exclusivo Gestor; devolve 1 un. ao estoque se solicitado e não quebrada)
CREATE OR REPLACE FUNCTION public.remover_ferramental(
    p_ferramental_id uuid,
    p_devolver_estoque boolean DEFAULT false,
    p_operador text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $function$
DECLARE
    v_emp uuid := public.get_user_empresa_id();
    v_ferr public.ferramental%ROWTYPE;
    v_sku public.estoque_itens%ROWTYPE;
    v_mov public.movimentacoes_estoque%ROWTYPE;
    v_novo_saldo numeric(12,3);
    v_rotulo text;
BEGIN
    IF auth.uid() IS NULL OR v_emp IS NULL OR NOT public.empresa_pode_escrever() THEN
        RAISE EXCEPTION 'Sem permissão para remover ferramenta.';
    END IF;
    IF NOT public.usuario_e_admin() THEN
        RAISE EXCEPTION 'Apenas o gestor pode excluir ferramentas do inventário.';
    END IF;

    SELECT * INTO v_ferr
    FROM public.ferramental
    WHERE id = p_ferramental_id AND empresa_id = v_emp
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Ferramenta não encontrada.';
    END IF;

    IF p_devolver_estoque AND v_ferr.status = 'quebrado' THEN
        RAISE EXCEPTION 'Ferramenta quebrada não pode ser devolvida ao saldo bom do estoque.';
    END IF;

    v_rotulo := CASE
        WHEN v_ferr.codigo IS NOT NULL AND btrim(v_ferr.codigo) <> '' THEN v_ferr.nome || ' [' || btrim(v_ferr.codigo) || ']'
        ELSE v_ferr.nome
    END;

    -- Preserva o nome no histórico antes do ON DELETE SET NULL
    UPDATE public.historico_ferramental
       SET ferramental_nome = coalesce(ferramental_nome, v_rotulo)
     WHERE empresa_id = v_emp AND ferramental_id = v_ferr.id;

    UPDATE public.ferramentas_maquina
       SET ativo = false, removido_em = now(), motivo_remocao = 'ferramenta_removida'
     WHERE empresa_id = v_emp AND ferramental_id = v_ferr.id AND ativo = true;

    DELETE FROM public.ferramental WHERE id = v_ferr.id AND empresa_id = v_emp;

    IF p_devolver_estoque AND v_ferr.estoque_item_id IS NOT NULL THEN
        SELECT * INTO v_sku
        FROM public.estoque_itens
        WHERE id = v_ferr.estoque_item_id AND empresa_id = v_emp
        FOR UPDATE;

        IF FOUND THEN
            v_novo_saldo := round(v_sku.quantidade + 1, 3);
            PERFORM set_config('edm.estoque_rpc', 'on', true);
            UPDATE public.estoque_itens
               SET quantidade = v_novo_saldo
             WHERE id = v_sku.id
            RETURNING * INTO v_sku;

            INSERT INTO public.movimentacoes_estoque
                (empresa_id, estoque_item_id, item_nome, tipo, quantidade, quantidade_resultante, motivo, operador_nome)
            VALUES
                (v_emp, v_sku.id, v_sku.nome, 'entrada', 1, v_novo_saldo,
                 'Devolução ao remover do Ferramental (' || v_rotulo || ')',
                 coalesce(nullif(btrim(p_operador), ''), 'Gestor'))
            RETURNING * INTO v_mov;
        END IF;
    END IF;

    RETURN jsonb_build_object(
        'removido_id', v_ferr.id,
        'item', CASE WHEN v_sku.id IS NOT NULL THEN to_jsonb(v_sku) ELSE NULL END,
        'movimentacao', CASE WHEN v_mov.id IS NOT NULL THEN to_jsonb(v_mov) ELSE NULL END
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.remover_ferramental(uuid, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.remover_ferramental(uuid, boolean, text) TO authenticated;

-- 4.4 Soma atômica de horas de uso (somente ferramentas EM USO na máquina da O.S. ou explicitamente vinculadas)
CREATE OR REPLACE FUNCTION public.somar_horas_ferramental(
    p_maquina_id uuid,
    p_horas_delta numeric,
    p_ferramental_ids uuid[] DEFAULT NULL
)
RETURNS SETOF public.ferramental
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $function$
DECLARE
    v_emp uuid := public.get_user_empresa_id();
    v_horas numeric := round(coalesce(p_horas_delta, 0), 2);
BEGIN
    IF auth.uid() IS NULL OR v_emp IS NULL OR NOT public.empresa_pode_escrever() THEN
        RETURN;
    END IF;
    IF v_horas <= 0 THEN
        RETURN;
    END IF;

    RETURN QUERY
    UPDATE public.ferramental f
       SET horas_usadas = round(coalesce(f.horas_usadas, 0) + v_horas, 2)
     WHERE f.empresa_id = v_emp
       AND f.status = 'em_uso'
       AND (
           (p_maquina_id IS NOT NULL AND f.maquina_id = p_maquina_id)
           OR (p_ferramental_ids IS NOT NULL AND f.id = ANY(p_ferramental_ids))
       )
    RETURNING f.*;
END;
$function$;

REVOKE ALL ON FUNCTION public.somar_horas_ferramental(uuid, numeric, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.somar_horas_ferramental(uuid, numeric, uuid[]) TO authenticated;
