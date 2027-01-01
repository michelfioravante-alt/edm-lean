import { supabase } from './supabase';

export const historicoQuebrasEstoqueService = {
    async fetchAll() {
        const { data, error } = await supabase
            .from('historico_quebras_estoque')
            .select('*')
            .order('created_at', { ascending: false });
        if (error) throw error;
        return data || [];
    },

    async fetchPorOs(osId) {
        if (!osId) return [];
        const { data, error } = await supabase
            .from('historico_quebras_estoque')
            .select('*')
            .eq('os_id', osId)
            .order('created_at', { ascending: false });
        if (error) throw error;
        return data || [];
    },

    async fetchPorOsIds(osIds = []) {
        const ids = (osIds || []).filter(Boolean);
        if (!ids.length) return [];
        const { data, error } = await supabase
            .from('historico_quebras_estoque')
            .select('*')
            .in('os_id', ids)
            .order('created_at', { ascending: false });
        if (error) throw error;
        return data || [];
    },

    async create(payload) {
        const row = {
            empresa_id: payload.empresaId,
            estoque_item_id: payload.estoqueItemId || null,
            ferramental_id: payload.ferramentalId || null,
            item_nome: payload.itemNome,
            maquina_nome: payload.maquinaNome,
            operador_nome: payload.operadorNome,
            codigo_peca: payload.codigoPeca || null,
            os_id: payload.osId || null,
            observacao: payload.observacao || null,
            hora_inicio: payload.horaInicio || null,
            hora_fim: payload.horaFim || null,
        };
        let { data, error } = await supabase
            .from('historico_quebras_estoque')
            .insert(row)
            .select()
            .single();
        if (error && /ferramental_id/i.test(error.message || '')) {
            delete row.ferramental_id;
            const retry = await supabase.from('historico_quebras_estoque').insert(row).select().single();
            data = retry.data;
            error = retry.error;
        }
        if (error) throw error;
        return data;
    },
};
