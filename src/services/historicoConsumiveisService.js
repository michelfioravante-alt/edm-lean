import { supabase } from './supabase';
import { useAuthStore } from '../store/useAuthStore';

const getEmpresaId = () => {
    const state = useAuthStore.getState();
    if (!state.user || !state.empresaId) throw new Error('Usuário não autenticado');
    return state.empresaId;
};

async function calcularHorasCorteIntervalo(empresaId, maquinaNome, inicioIso, fimIso) {
    if (!maquinaNome || !inicioIso || !fimIso) return 0;
    const inicioMs = new Date(inicioIso).getTime();
    const fimMs = new Date(fimIso).getTime();
    if (Number.isNaN(inicioMs) || Number.isNaN(fimMs) || fimMs <= inicioMs) return 0;

    try {
        const { data, error } = await supabase
            .from('ordens_servico')
            .select('status, tempos_fases, timestamp_entrada_emcorte, timestamp_entrada_afericao, timestamp_entrada_concluido, updated_at, is_pausado, data_pausa')
            .eq('empresa_id', empresaId)
            .eq('maquina_nome', maquinaNome)
            .in('status', ['Concluído', 'Inspeção', 'Em Usinagem', 'Aferição', 'Em Corte'])
            .gte('updated_at', inicioIso);
        if (error || !Array.isArray(data)) return 0;

        let horas = 0;
        for (const os of data) {
            const fimCorte = os.timestamp_entrada_afericao || os.timestamp_entrada_concluido || os.updated_at;
            const fimOsMs = fimCorte ? new Date(fimCorte).getTime() : NaN;
            if (os.status === 'Em Usinagem' || os.status === 'Em Corte') {
                horas += Number(os.tempos_fases?.emCorte || 0);
                if (os.timestamp_entrada_emcorte) {
                    const startCorte = Math.max(new Date(os.timestamp_entrada_emcorte).getTime(), inicioMs);
                    const refFim = os.is_pausado && os.data_pausa ? new Date(os.data_pausa).getTime() : fimMs;
                    if (!Number.isNaN(startCorte) && refFim > startCorte) {
                        horas += (refFim - startCorte) / 3600000;
                    }
                }
            } else if (!Number.isNaN(fimOsMs) && fimOsMs >= inicioMs && fimOsMs <= fimMs) {
                horas += Number(os.tempos_fases?.emCorte || 0);
            }
        }
        return Math.round(horas * 100) / 100;
    } catch {
        return 0;
    }
}

export const historicoConsumiveisService = {
    async fetchAll() {
        const empresaId = getEmpresaId();
        const { data, error } = await supabase
            .from('historico_consumiveis')
            .select('*')
            .eq('empresa_id', empresaId)
            .order('data_instalacao', { ascending: false })
            .limit(100);
        if (error) throw error;
        return data;
    },

    async create({ maquinaId, itemNome, operadorNome }) {
        const empresaId = getEmpresaId();
        const { data, error } = await supabase
            .from('historico_consumiveis')
            .insert({
                empresa_id: empresaId,
                maquina_id: maquinaId,
                item_nome: itemNome,
                operador_nome: operadorNome,
                data_instalacao: new Date().toISOString(),
                data_fim: null,
                horas_produzidas: 0
            })
            .select()
            .single();
        if (error) throw error;
        return data;
    },

    async encerrarAtivo({ maquinaId, itemNome, maquinaNome }) {
        const empresaId = getEmpresaId();
        const nowIso = new Date().toISOString();

        const { data: ativos, error: fetchErr } = await supabase
            .from('historico_consumiveis')
            .select('id, data_instalacao')
            .eq('empresa_id', empresaId)
            .eq('maquina_id', maquinaId)
            .eq('item_nome', itemNome)
            .is('data_fim', null);
        if (fetchErr) throw fetchErr;
        if (!ativos?.length) return [];

        const encerrados = [];
        for (const row of ativos) {
            const horas = await calcularHorasCorteIntervalo(empresaId, maquinaNome, row.data_instalacao, nowIso);
            const { data: upd, error: updErr } = await supabase
                .from('historico_consumiveis')
                .update({ data_fim: nowIso, horas_produzidas: horas })
                .eq('id', row.id)
                .eq('empresa_id', empresaId)
                .select()
                .single();
            if (updErr) throw updErr;
            if (upd) encerrados.push(upd);
        }
        return encerrados;
    }
};
