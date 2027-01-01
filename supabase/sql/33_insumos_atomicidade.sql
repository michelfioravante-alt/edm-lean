-- ============================================================================
-- 33_insumos_atomicidade.sql
-- 1) registrar_movimentacao_estoque: saldo + historico na MESMA transacao
-- 2) registrar_troca_consumivel: baixa + movimentacao + encerra ciclo + abre ciclo (atomico)
-- 3) Trigger: nao permite trocar a unidade de item com saldo/historico
-- 4) Indice unico de duplicidade (empresa + nome normalizado + setor + categoria)
-- ============================================================================

-- 1. Movimentacao atomica -----------------------------------------------------
CREATE OR REPLACE FUNCTION public.registrar_movimentacao_estoque(
    p_item_id uuid,
    p_tipo text,
    p_quantidade numeric,
    p_motivo text DEFAULT NULL,
    p_operador text DEFAULT NULL,
    p_observacao text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $function$
DECLARE
    v_emp uuid := public.get_user_empresa_id();
    v_item public.estoque_itens%ROWTYPE;
    v_qtd numeric(12,3) := round(coalesce(p_quantidade, 0), 3);
    v_novo numeric(12,3);
    v_mov public.movimentacoes_estoque%ROWTYPE;
BEGIN
    IF auth.uid() IS NULL OR v_emp IS NULL OR NOT public.empresa_pode_escrever() THEN
        RAISE EXCEPTION 'Sem permissão para movimentar estoque.';
    END IF;
    IF p_tipo NOT IN ('entrada', 'saida') THEN
        RAISE EXCEPTION 'Tipo de movimentação inválido.';
    END IF;
    IF v_qtd <= 0 THEN
        RAISE EXCEPTION 'Informe uma quantidade maior que zero.';
    END IF;
    IF p_tipo = 'entrada' AND NOT public.usuario_e_admin() THEN
        RAISE EXCEPTION 'Apenas o gestor pode dar entrada ou ajustar o saldo para cima.';
    END IF;

    SELECT * INTO v_item
      FROM public.estoque_itens
     WHERE id = p_item_id AND empresa_id = v_emp
     FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Item de estoque não encontrado.';
    END IF;

    v_novo := round(v_item.quantidade + CASE WHEN p_tipo = 'entrada' THEN v_qtd ELSE -v_qtd END, 3);
    IF v_novo < 0 THEN
        RAISE EXCEPTION 'Saldo insuficiente de "%" (disponível: % %).', v_item.nome, v_item.quantidade, v_item.unidade;
    END IF;

    PERFORM set_config('edm.estoque_rpc', 'on', true);
    UPDATE public.estoque_itens SET quantidade = v_novo WHERE id = v_item.id
    RETURNING * INTO v_item;

    INSERT INTO public.movimentacoes_estoque
        (empresa_id, estoque_item_id, item_nome, tipo, quantidade, quantidade_resultante, motivo, operador_nome, observacao)
    VALUES
        (v_emp, v_item.id, v_item.nome, p_tipo, v_qtd, v_novo,
         nullif(btrim(p_motivo), ''), nullif(btrim(p_operador), ''), nullif(btrim(p_observacao), ''))
    RETURNING * INTO v_mov;

    RETURN jsonb_build_object('item', to_jsonb(v_item), 'movimentacao', to_jsonb(v_mov));
END;
$function$;

REVOKE ALL ON FUNCTION public.registrar_movimentacao_estoque(uuid, text, numeric, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.registrar_movimentacao_estoque(uuid, text, numeric, text, text, text) TO authenticated;

-- 2. Troca de consumivel atomica ---------------------------------------------
-- p_horas_ciclos: {"<ciclo_id>": horas} calculado pelo app (leitura) para os ciclos abertos.
CREATE OR REPLACE FUNCTION public.registrar_troca_consumivel(
    p_maquina_id uuid,
    p_item_id uuid,
    p_operador text,
    p_quantidade numeric DEFAULT 1,
    p_observacao text DEFAULT NULL,
    p_horas_ciclos jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $function$
DECLARE
    v_emp uuid := public.get_user_empresa_id();
    v_item public.estoque_itens%ROWTYPE;
    v_qtd numeric(12,3) := round(coalesce(p_quantidade, 0), 3);
    v_novo numeric(12,3);
    v_maq_nome text;
    v_motivo text;
    v_mov public.movimentacoes_estoque%ROWTYPE;
    v_ciclo public.historico_consumiveis%ROWTYPE;
    v_encerrados jsonb;
    v_agora timestamptz := now();
BEGIN
    IF auth.uid() IS NULL OR v_emp IS NULL OR NOT public.empresa_pode_escrever() THEN
        RAISE EXCEPTION 'Sem permissão para registrar troca.';
    END IF;
    IF v_qtd <= 0 THEN
        RAISE EXCEPTION 'Informe uma quantidade maior que zero.';
    END IF;

    SELECT nome INTO v_maq_nome FROM public.maquinas WHERE id = p_maquina_id AND empresa_id = v_emp;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Máquina não encontrada.';
    END IF;

    SELECT * INTO v_item FROM public.estoque_itens
     WHERE id = p_item_id AND empresa_id = v_emp
     FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Insumo não encontrado.';
    END IF;

    v_novo := round(v_item.quantidade - v_qtd, 3);
    IF v_novo < 0 THEN
        RAISE EXCEPTION 'Saldo insuficiente de "%" (disponível: % %).', v_item.nome, v_item.quantidade, v_item.unidade;
    END IF;

    PERFORM set_config('edm.estoque_rpc', 'on', true);
    UPDATE public.estoque_itens SET quantidade = v_novo WHERE id = v_item.id
    RETURNING * INTO v_item;

    v_motivo := concat_ws(' · ', 'Troca na máquina (' || v_maq_nome || ')', nullif(btrim(p_observacao), ''));

    INSERT INTO public.movimentacoes_estoque
        (empresa_id, estoque_item_id, item_nome, tipo, quantidade, quantidade_resultante, motivo, operador_nome, observacao)
    VALUES
        (v_emp, v_item.id, v_item.nome, 'saida', v_qtd, v_novo, v_motivo,
         nullif(btrim(p_operador), ''), nullif(btrim(p_observacao), ''))
    RETURNING * INTO v_mov;

    -- Encerra ciclos abertos do mesmo insumo nesta maquina
    WITH enc AS (
        UPDATE public.historico_consumiveis hc
           SET data_fim = v_agora,
               horas_produzidas = coalesce((p_horas_ciclos ->> hc.id::text)::numeric, 0),
               estoque_item_id = coalesce(hc.estoque_item_id, v_item.id)
         WHERE hc.empresa_id = v_emp
           AND hc.maquina_id = p_maquina_id
           AND hc.data_fim IS NULL
           AND (hc.estoque_item_id = v_item.id
                OR (hc.estoque_item_id IS NULL AND lower(btrim(hc.item_nome)) = lower(btrim(v_item.nome))))
        RETURNING hc.*
    )
    SELECT coalesce(jsonb_agg(to_jsonb(enc)), '[]'::jsonb) INTO v_encerrados FROM enc;

    INSERT INTO public.historico_consumiveis
        (empresa_id, maquina_id, estoque_item_id, item_nome, operador_nome, quantidade, observacao, data_instalacao, horas_produzidas)
    VALUES
        (v_emp, p_maquina_id, v_item.id, v_item.nome, nullif(btrim(p_operador), ''), v_qtd,
         nullif(btrim(p_observacao), ''), v_agora, 0)
    RETURNING * INTO v_ciclo;

    RETURN jsonb_build_object(
        'item', to_jsonb(v_item),
        'movimentacao', to_jsonb(v_mov),
        'ciclo', to_jsonb(v_ciclo),
        'encerrados', v_encerrados
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.registrar_troca_consumivel(uuid, uuid, text, numeric, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.registrar_troca_consumivel(uuid, uuid, text, numeric, text, jsonb) TO authenticated;

-- 3. Unidade imutavel quando ha saldo ou historico ---------------------------
CREATE OR REPLACE FUNCTION public.trg_estoque_bloquear_troca_unidade()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = 'public'
AS $function$
BEGIN
    IF new.unidade IS DISTINCT FROM old.unidade THEN
        IF old.quantidade > 0
           OR EXISTS (SELECT 1 FROM public.movimentacoes_estoque WHERE estoque_item_id = old.id)
           OR EXISTS (SELECT 1 FROM public.historico_consumiveis WHERE estoque_item_id = old.id) THEN
            RAISE EXCEPTION 'Não é possível trocar a unidade de "%" porque ele tem saldo ou histórico. Cadastre um novo item na unidade desejada.', old.nome;
        END IF;
    END IF;
    RETURN new;
END;
$function$;

DROP TRIGGER IF EXISTS trg_estoque_bloquear_troca_unidade ON public.estoque_itens;
CREATE TRIGGER trg_estoque_bloquear_troca_unidade
    BEFORE UPDATE OF unidade ON public.estoque_itens
    FOR EACH ROW EXECUTE FUNCTION public.trg_estoque_bloquear_troca_unidade();

-- 4. Duplicidade garantida no banco ------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS uq_estoque_itens_sku
    ON public.estoque_itens (
        empresa_id,
        lower(regexp_replace(btrim(nome), '\s+', ' ', 'g')),
        coalesce(setor, 'TODOS'),
        categoria
    );

-- Consultas por data (historico de trocas / movimentacoes)
CREATE INDEX IF NOT EXISTS idx_historico_consumiveis_empresa_data
    ON public.historico_consumiveis (empresa_id, data_instalacao DESC);
CREATE INDEX IF NOT EXISTS idx_movimentacoes_estoque_empresa_data
    ON public.movimentacoes_estoque (empresa_id, created_at DESC);
