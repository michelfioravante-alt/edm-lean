-- ============================================================================
-- 31_estoque_permissoes.sql
-- Regras de permissão no banco para Estoque / Insumos:
-- 1) Somente Gestor (admin) pode cadastrar, editar ou excluir itens em estoque_itens
-- 2) Somente Gestor (admin) pode aumentar saldo / dar entrada (delta > 0) em movimentar_estoque
-- 3) Programador / Chão continua podendo consultar saldo e registrar saídas de troca/quebra (delta < 0)
-- 4) movimentacoes_estoque permanece append-only (SELECT + INSERT, sem UPDATE/DELETE)
-- ============================================================================

-- 1. Policies granulares em public.estoque_itens (substitui FOR ALL aberto)
DROP POLICY IF EXISTS "Usuários gerenciam Estoque da sua empresa" ON public.estoque_itens;
DROP POLICY IF EXISTS "estoque_itens_select" ON public.estoque_itens;
DROP POLICY IF EXISTS "estoque_itens_insert_admin" ON public.estoque_itens;
DROP POLICY IF EXISTS "estoque_itens_update_admin" ON public.estoque_itens;
DROP POLICY IF EXISTS "estoque_itens_delete_admin" ON public.estoque_itens;

CREATE POLICY "estoque_itens_select"
    ON public.estoque_itens
    FOR SELECT
    TO authenticated
    USING (empresa_id = public.get_user_empresa_id());

CREATE POLICY "estoque_itens_insert_admin"
    ON public.estoque_itens
    FOR INSERT
    TO authenticated
    WITH CHECK (
        empresa_id = public.get_user_empresa_id()
        AND public.usuario_e_admin()
    );

CREATE POLICY "estoque_itens_update_admin"
    ON public.estoque_itens
    FOR UPDATE
    TO authenticated
    USING (
        empresa_id = public.get_user_empresa_id()
        AND public.usuario_e_admin()
    )
    WITH CHECK (
        empresa_id = public.get_user_empresa_id()
        AND public.usuario_e_admin()
    );

CREATE POLICY "estoque_itens_delete_admin"
    ON public.estoque_itens
    FOR DELETE
    TO authenticated
    USING (
        empresa_id = public.get_user_empresa_id()
        AND public.usuario_e_admin()
    );

-- 2. RPC movimentar_estoque: entradas / aumentos de saldo (delta > 0) exclusivos do gestor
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

    IF delta > 0 AND NOT public.usuario_e_admin() THEN
        RAISE EXCEPTION 'Apenas o gestor pode dar entrada ou ajustar o saldo para cima.';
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

REVOKE ALL ON FUNCTION public.movimentar_estoque(uuid, numeric, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.movimentar_estoque(uuid, numeric, uuid) TO authenticated;
