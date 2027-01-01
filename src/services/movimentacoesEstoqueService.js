import { supabase } from './supabase';
import { useAuthStore } from '../store/useAuthStore';

function getEmpresaId() {
    const state = useAuthStore.getState();
    if (!state.user || !state.empresaId) throw new Error('Usuário não autenticado');
    return state.empresaId;
}

export const movimentacoesEstoqueService = {
    async fetchAll() {
        const { data, error } = await supabase
            .from('movimentacoes_estoque')
            .select('*')
            .gte('created_at', new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString())
            .order('created_at', { ascending: false })
            .limit(2000);
        if (error) throw error;
        return data || [];
    },

    async create(payload) {
        const empresaId = getEmpresaId();
        const { data, error } = await supabase
            .from('movimentacoes_estoque')
            .insert({
                empresa_id: empresaId,
                estoque_item_id: payload.estoqueItemId,
                item_nome: payload.itemNome,
                tipo: payload.tipo,
                quantidade: Math.round((Number(payload.quantidade) || 0) * 1000) / 1000,
                quantidade_resultante: payload.quantidadeResultante != null
                    ? Math.round(Number(payload.quantidadeResultante) * 1000) / 1000
                    : null,
                motivo: payload.motivo || null,
                operador_nome: payload.operadorNome || null,
                observacao: payload.observacao || null,
            })
            .select()
            .single();
        if (error) throw error;
        return data;
    },
};
