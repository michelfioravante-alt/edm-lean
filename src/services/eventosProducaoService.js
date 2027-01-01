import { supabase } from './supabase';
import { useAuthStore } from '../store/useAuthStore';

const getContexto = () => {
    const state = useAuthStore.getState();
    return {
        empresaId: state.empresaId || null,
        usuarioEmail: state.user?.email || null,
    };
};

export const TIPOS_EVENTO_PRODUCAO = {
    inicio_setup: { label: 'Iniciou Set-up', cls: 'text-[#C99A4A] border-[#C99A4A]/35 bg-[rgba(201,154,74,0.12)]' },
    inicio_corte: { label: 'Iniciou Usinagem', cls: 'text-[#5C9CE6] border-[#5C9CE6]/35 bg-[rgba(92,156,230,0.12)]' },
    inicio_afericao: { label: 'Enviou p/ Inspeção', cls: 'text-[#A78BFA] border-[#A78BFA]/35 bg-[rgba(167,139,250,0.12)]' },
    conclusao: { label: 'Concluiu', cls: 'text-[#4A9D74] border-[#4A9D74]/35 bg-[rgba(74,157,116,0.12)]' },
    retorno_fila: { label: 'Devolveu p/ Fila', cls: 'text-[#9DA2AE] border-[#333844] bg-[#1F232B]' },
    pausa: { label: 'Pausou', cls: 'text-[#C85558] border-[#C85558]/35 bg-[rgba(200,85,88,0.12)]' },
    retomada: { label: 'Retomou', cls: 'text-[#4A9D74] border-[#4A9D74]/35 bg-[rgba(74,157,116,0.12)]' },
    programacao: { label: 'Programou CAM', cls: 'text-[#D97D3D] border-[#D97D3D]/35 bg-[rgba(217,125,61,0.12)]' },
    troca_operador: { label: 'Troca de operador', cls: 'text-[#5C9CE6] border-[#5C9CE6]/35 bg-[rgba(92,156,230,0.12)]' },
    ajuste_tempo: { label: 'Ajuste de tempo', cls: 'text-[#C99A4A] border-[#C99A4A]/35 bg-[rgba(201,154,74,0.12)]' },
    quebra_ferramenta: { label: 'Quebra de ferramenta', cls: 'text-[#C85558] border-[#C85558]/40 bg-[rgba(200,85,88,0.15)]' },
};

export const eventosProducaoService = {
    async registrar({
        osId = null,
        codigoPeca = null,
        codigoMolde = null,
        cliente = null,
        setor = null,
        maquinaNome = null,
        operadorNome = null,
        tipo,
        faseOrigem = null,
        faseDestino = null,
        detalhe = null,
    }) {
        const { empresaId, usuarioEmail } = getContexto();
        if (!empresaId || !tipo) return null;
        try {
            const { data, error } = await supabase
                .from('eventos_producao')
                .insert({
                    empresa_id: empresaId,
                    os_id: osId || null,
                    codigo_peca: codigoPeca || null,
                    codigo_molde: codigoMolde || null,
                    cliente: cliente || null,
                    setor: setor || null,
                    maquina_nome: maquinaNome || null,
                    operador_nome: operadorNome || null,
                    usuario_email: usuarioEmail,
                    tipo,
                    fase_origem: faseOrigem || null,
                    fase_destino: faseDestino || null,
                    detalhe: detalhe ? String(detalhe).trim() : null,
                })
                .select()
                .single();
            if (error) {
                console.warn('[eventosProducaoService.registrar]', error.message);
                return null;
            }
            return data;
        } catch (err) {
            console.warn('[eventosProducaoService.registrar]', err?.message);
            return null;
        }
    },

    async fetchPorOs(osId) {
        const { empresaId } = getContexto();
        if (!empresaId || !osId) return [];
        const { data, error } = await supabase
            .from('eventos_producao')
            .select('*')
            .eq('empresa_id', empresaId)
            .eq('os_id', osId)
            .order('created_at', { ascending: true });
        if (error) throw error;
        return data || [];
    },

    async fetchPorPeriodo({ dataInicio, dataFim, operador = '', maquina = '', setor = '', limit = 300 } = {}) {
        const { empresaId } = getContexto();
        if (!empresaId) return [];
        let query = supabase
            .from('eventos_producao')
            .select('*')
            .eq('empresa_id', empresaId)
            .order('created_at', { ascending: false })
            .limit(limit);

        if (dataInicio) query = query.gte('created_at', dataInicio);
        if (dataFim) query = query.lte('created_at', dataFim);
        if (operador) query = query.eq('operador_nome', operador);
        if (maquina) query = query.eq('maquina_nome', maquina);
        if (setor && setor !== 'TODOS') query = query.eq('setor', setor);

        const { data, error } = await query;
        if (error) throw error;
        return data || [];
    },
};
