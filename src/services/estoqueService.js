import { supabase } from './supabase';
import { useAuthStore } from '../store/useAuthStore';
import { parseQtdEstoque } from '../utils/estoque';

const getEmpresaId = () => {
    const state = useAuthStore.getState();
    if (!state.user || !state.empresaId) throw new Error('Usuário não autenticado');
    return state.empresaId;
};

export const estoqueService = {
    async fetchAll() {
        const state = useAuthStore.getState();
        const user = state?.user;
        const empresaId = state?.empresaId;

        if (!user) return [];

        let directData = [];
        let directError = null;

        // 1) Query direta se tiver empresaId disponível no state local
        if (empresaId) {
            const res = await supabase
                .from('estoque_itens')
                .select('*')
                .eq('empresa_id', empresaId)
                .order('nome', { ascending: true });
            directData = res.data;
            directError = res.error;
        }

        if (!directError && Array.isArray(directData) && directData.length > 0) return directData;

        const { data: rpcData, error: rpcError } = await supabase.rpc('buscar_estoque_empresa');
        if (!rpcError && rpcData && rpcData.length > 0) {
            return Array.isArray(rpcData) ? rpcData : [];
        }

        return Array.isArray(directData) ? directData : [];
    },

    async create(nome, quantidade, alertaMinimo, setor = 'TODOS', unidade = 'un') {
        const empresaId = getEmpresaId();
        const payload = {
            empresa_id: empresaId,
            nome,
            quantidade: parseQtdEstoque(quantidade, unidade),
            alerta_minimo: parseQtdEstoque(alertaMinimo, unidade),
            setor,
            unidade: unidade || 'un',
        };
        let { data, error } = await supabase.from('estoque_itens').insert(payload).select().single();
        if (error && /unidade/i.test(error.message || '')) {
            delete payload.unidade;
            const retry = await supabase.from('estoque_itens').insert(payload).select().single();
            data = retry.data;
            error = retry.error;
        }
        if (error) throw error;
        return data;
    },

    async update(id, patch) {
        const empresaId = getEmpresaId();
        const seguro = { ...patch };
        delete seguro.quantidade; // saldo só via movimentar/decrementar
        delete seguro.empresa_id;
        const { data, error } = await supabase
            .from('estoque_itens')
            .update(seguro)
            .eq('id', id)
            .eq('empresa_id', empresaId)
            .select()
            .single();
        if (error) throw error;
        return data;
    },


    // Entrada (delta positivo) ou saída (delta negativo) em uma só operação atômica.
    // Requer a função 'movimentar_estoque' (ver supabase/sql/05_estoque_movimentacoes.sql).
    async movimentar(id, delta) {
        const empresaId = getEmpresaId();
        const deltaNum = Math.round(Number(delta) * 1000) / 1000;
        const { data, error } = await supabase
            .rpc('movimentar_estoque', { item_id: id, delta: deltaNum, emp_id: empresaId });
        if (error) throw error;
        return data?.[0] ?? null;
    },

    /** @deprecated Quantidade só via movimentar/decrementar (RPC). */
    async updateQuantidade() {
        throw new Error('Quantidade de estoque só muda por entrada/saída oficial.');
    },

    // Decremento atômico via RPC: garante que dois usuários simultâneos não corrompam o estoque.
    // A função SQL faz: quantidade = GREATEST(quantidade - delta, 0) direto no banco.
    // Requer função 'decrementar_estoque' criada no Supabase (ver SQL abaixo no comentário).
    //
    // SQL para criar a função no Supabase (Database > SQL Editor):
    // CREATE OR REPLACE FUNCTION decrementar_estoque(item_id uuid, delta int, emp_id uuid)
    // RETURNS SETOF estoque_itens LANGUAGE sql VOLATILE SECURITY DEFINER AS $$
    //   UPDATE estoque_itens
    //   SET quantidade = GREATEST(quantidade - delta, 0)
    //   WHERE id = item_id AND empresa_id = emp_id
    //   RETURNING *;
    // $$;
    async decrementar(id, delta = 1) {
        const empresaId = getEmpresaId();
        const deltaNum = Math.round(Number(delta) * 1000) / 1000;
        const { data, error } = await supabase
            .rpc('decrementar_estoque', { item_id: id, delta: deltaNum, emp_id: empresaId });
        if (error) throw error;
        return data?.[0] ?? null;
    },

    async remove(id) {
        const empresaId = getEmpresaId();
        const { error } = await supabase
            .from('estoque_itens')
            .delete()
            .eq('id', id)
            .eq('empresa_id', empresaId);
        if (error) throw error;
    }
};
