import { supabase } from './supabase';
import { useAuthStore } from '../store/useAuthStore';

const getEmpresaId = () => {
    const state = useAuthStore.getState();
    if (!state.user || !state.empresaId) throw new Error('Usuário não autenticado');
    return state.empresaId;
};

function limparCamposExtras(dados = {}) {
    const custoRaw = dados.custo_hora ?? dados.custoHora;
    const custoNum = custoRaw !== '' && custoRaw != null ? Number(String(custoRaw).replace(',', '.')) : null;
    const capRaw = dados.horas_disponiveis_dia ?? dados.horasDisponiveisDia;
    const capNum = capRaw !== '' && capRaw != null ? Number(String(capRaw).replace(',', '.')) : 8;
    const espRaw = dados.especificacao ?? '';
    return {
        custo_hora: Number.isFinite(custoNum) && custoNum > 0 ? Math.round(custoNum * 100) / 100 : null,
        horas_disponiveis_dia: Number.isFinite(capNum) && capNum > 0 ? Math.min(24, Math.round(capNum * 10) / 10) : 8,
        roda_noturno: Boolean(dados.roda_noturno ?? dados.rodaNoturno ?? false),
        especificacao: String(espRaw).trim() || null,
    };
}

export const maquinasService = {
    async fetchAll() {
        const state = useAuthStore.getState();
        const user = state?.user;
        const empresaId = state?.empresaId;

        if (!user) return [];

        let directData = [];
        let directError = null;

        if (empresaId) {
            const res = await supabase
                .from('maquinas')
                .select('*')
                .eq('empresa_id', empresaId)
                .order('created_at', { ascending: true });
            directData = res.data;
            directError = res.error;
        }

        if (!directError && directData && directData.length > 0) return directData;

        const { data: rpcData, error: rpcError } = await supabase.rpc('buscar_maquinas_empresa');
        if (!rpcError && rpcData && rpcData.length > 0) {
            return Array.isArray(rpcData) ? rpcData : [];
        }

        return Array.isArray(directData) ? directData : [];
    },

    async create(nomeOuDados, setor = 'CNC') {
        const empresaId = getEmpresaId();
        const isObj = typeof nomeOuDados === 'object' && nomeOuDados !== null;
        const nome = String(isObj ? nomeOuDados.nome : nomeOuDados || '').trim();
        const setorFinal = (isObj ? nomeOuDados.setor : setor) || 'CNC';
        const extras = isObj ? limparCamposExtras(nomeOuDados) : {};

        const { data, error } = await supabase
            .from('maquinas')
            .insert({
                empresa_id: empresaId,
                nome,
                setor: setorFinal,
                status: 'Parada',
                ...extras,
            })
            .select()
            .single();
        if (error) throw error;
        return data;
    },

    async update(id, patch) {
        const empresaId = getEmpresaId();
        const nome = String(patch.nome || '').trim();
        if (!nome) throw new Error('Informe o nome da máquina.');
        const extras = limparCamposExtras(patch);
        const { data, error } = await supabase
            .from('maquinas')
            .update({
                nome,
                setor: patch.setor || 'CNC',
                ...extras,
            })
            .eq('id', id)
            .eq('empresa_id', empresaId)
            .select()
            .single();
        if (error) throw error;
        return data;
    },

    async remove(id) {
        const empresaId = getEmpresaId();
        const { error } = await supabase
            .from('maquinas')
            .delete()
            .eq('id', id)
            .eq('empresa_id', empresaId);
        if (error) throw error;
    },
};
