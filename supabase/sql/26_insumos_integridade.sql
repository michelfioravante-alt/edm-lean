-- ============================================================================
-- 26_insumos_integridade.sql
-- 1) Suporte a quantidades decimais (kg, L, m) em estoque_itens e movimentacoes_estoque
-- 2) RPCs movimentar_estoque / decrementar_estoque com numeric + bloqueio de saldo negativo
-- 3) Publicacao Realtime para tabelas de insumos, ferramental e moldes
-- ============================================================================

-- 1. Colunas decimais (preserva valores inteiros existentes)
UPDATE public.estoque_itens SET quantidade = 0 WHERE quantidade IS NULL;
UPDATE public.estoque_itens SET alerta_minimo = 0 WHERE alerta_minimo IS NULL;

ALTER TABLE public.estoque_itens
    ALTER COLUMN quantidade TYPE numeric(12,3) USING quantidade::numeric(12,3),
    ALTER COLUMN quantidade SET DEFAULT 0,
    ALTER COLUMN quantidade SET NOT NULL,
    ALTER COLUMN alerta_minimo TYPE numeric(12,3) USING alerta_minimo::numeric(12,3),
    ALTER COLUMN alerta_minimo SET DEFAULT 0,
    ALTER COLUMN alerta_minimo SET NOT NULL;

ALTER TABLE public.movimentacoes_estoque
    ALTER COLUMN quantidade TYPE numeric(12,3) USING quantidade::numeric(12,3),
    ALTER COLUMN quantidade_resultante TYPE numeric(12,3) USING quantidade_resultante::numeric(12,3);

-- 2. RPCs atomicas com numeric e validacao real de saldo
DROP FUNCTION IF EXISTS public.movimentar_estoque(uuid, integer, uuid);
DROP FUNCTION IF EXISTS public.decrementar_estoque(uuid, integer, uuid);

CREATE OR REPLACE FUNCTION public.movimentar_estoque(
    item_id uuid,
    delta numeric,
    emp_id uuid DEFAULT NULL
)
RETURNS SETOF public.estoque_itens
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $function$
DECLARE
    v_emp uuid := public.get_user_empresa_id();
    v_atual numeric(12,3);
    v_novo numeric(12,3);
BEGIN
    IF v_emp IS NULL OR NOT public.empresa_pode_escrever() THEN
        RAISE EXCEPTION 'Sem permissão para movimentar estoque.';
    END IF;

    IF delta IS NULL OR delta = 0 THEN
        RAISE EXCEPTION 'Quantidade da movimentação deve ser diferente de zero.';
    END IF;

    SELECT quantidade
      INTO v_atual
      FROM public.estoque_itens
     WHERE id = item_id
       AND empresa_id = v_emp
     FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Item de estoque não encontrado.';
    END IF;

    v_novo := round((coalesce(v_atual, 0) + delta)::numeric, 3);
    IF v_novo < 0 THEN
        RAISE EXCEPTION 'Saldo insuficiente em estoque (disponível: %).', v_atual;
    END IF;

    PERFORM set_config('edm.estoque_rpc', 'on', true);

    RETURN QUERY
    UPDATE public.estoque_itens
       SET quantidade = v_novo
     WHERE id = item_id
       AND empresa_id = v_emp
    RETURNING *;
END;
$function$;

CREATE OR REPLACE FUNCTION public.decrementar_estoque(
    item_id uuid,
    delta numeric DEFAULT 1,
    emp_id uuid DEFAULT NULL
)
RETURNS SETOF public.estoque_itens
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $function$
BEGIN
    IF delta IS NULL OR delta <= 0 THEN
        RAISE EXCEPTION 'Quantidade de saída deve ser maior que zero.';
    END IF;
    RETURN QUERY
    SELECT * FROM public.movimentar_estoque(item_id, -abs(delta), emp_id);
END;
$function$;

REVOKE ALL ON FUNCTION public.movimentar_estoque(uuid, numeric, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.movimentar_estoque(uuid, numeric, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.decrementar_estoque(uuid, numeric, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.decrementar_estoque(uuid, numeric, uuid) TO authenticated;

-- 3. Publicacao Realtime idempotente para tabelas de insumos / ferramental / moldes
DO $$
DECLARE
    tbl text;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
        'movimentacoes_estoque',
        'historico_quebras_estoque',
        'ferramental',
        'historico_ferramental',
        'ferramentas_maquina',
        'moldes'
    ] LOOP
        IF NOT EXISTS (
            SELECT 1
              FROM pg_publication_tables
             WHERE pubname = 'supabase_realtime'
               AND schemaname = 'public'
               AND tablename = tbl
        ) THEN
            EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
        END IF;
    END LOOP;
END $$;
