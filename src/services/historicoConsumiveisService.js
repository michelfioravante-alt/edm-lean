import { supabase } from './supabase';
import { useAuthStore } from '../store/useAuthStore';

const getEmpresaId = () => {
    const state = useAuthStore.getState();
    if (!state.user || !state.empresaId) throw new Error('Usuário não autenticado');
    return state.empresaId;
};

function somarPausasNaJanela(historicoPausas, winStartMs, winEndMs) {
    if (!Array.isArray(historicoPausas) || winEndMs <= winStartMs) return 0;
    let totalMs = 0;
    for (const p of historicoPausas) {
        const ini = p?.inicio || p?.dataPausa || p?.data_pausa;
        const fim = p?.fim || p?.dataRetomada || p?.data_retomada;
        if (!ini || !fim) continue;
        const pStart = new Date(ini).getTime();
        const pEnd = new Date(fim).getTime();
        if (Number.isNaN(pStart) || Number.isNaN(pEnd) || pEnd <= pStart) continue;
        const s = Math.max(pStart, winStartMs);
        const e = Math.min(pEnd, winEndMs);
        if (e > s) totalMs += e - s;
    }
    return totalMs / 3600000;
}

/**
 * Calcula horas líquidas reais de corte na máquina dentro de [inicioIso, fimIso]
 * sem dupla contagem quando uma O.S. começou antes da instalação do insumo
 * ou continuou depois da troca.
 */
async function calcularHorasCorteIntervalo(empresaId, maquinaNome, inicioIso, fimIso) {
    if (!maquinaNome || !inicioIso || !fimIso) return 0;
    const inicioMs = new Date(inicioIso).getTime();
    const fimMs = new Date(fimIso).getTime();
    if (Number.isNaN(inicioMs) || Number.isNaN(fimMs) || fimMs <= inicioMs) return 0;

    try {
        const { data, error } = await supabase
            .from('ordens_servico')
            .select('status, tempos_fases, historico_pausas, timestamp_entrada_emcorte, timestamp_entrada_afericao, timestamp_entrada_concluido, updated_at, is_pausado, data_pausa')
            .eq('empresa_id', empresaId)
            .eq('maquina_nome', maquinaNome)
            .in('status', ['Concluído', 'Inspeção', 'Em Usinagem', 'Aferição', 'Em Corte', 'Refugo'])
            .gte('updated_at', inicioIso);
        if (error || !Array.isArray(data)) return 0;

        let horas = 0;
        for (const os of data) {
            const emCorteAgora = os.status === 'Em Usinagem' || os.status === 'Em Corte';
            const prevCorteH = Math.max(0, Number(os.tempos_fases?.emCorte || 0));
            const entradaCorteMs = os.timestamp_entrada_emcorte
                ? new Date(os.timestamp_entrada_emcorte).getTime()
                : NaN;

            if (emCorteAgora) {
                const pausaMs = os.is_pausado && os.data_pausa ? new Date(os.data_pausa).getTime() : NaN;
                const refFim = !Number.isNaN(pausaMs) ? Math.min(pausaMs, fimMs) : fimMs;

                if (!Number.isNaN(entradaCorteMs)) {
                    // Passagem atual de corte: apenas a fração dentro de [inicioMs, refFim]
                    const startAtual = Math.max(entradaCorteMs, inicioMs);
                    if (refFim > startAtual) {
                        const brutoH = (refFim - startAtual) / 3600000;
                        const pausasH = somarPausasNaJanela(os.historico_pausas, startAtual, refFim);
                        horas += Math.max(0, brutoH - pausasH);
                    }
                    // Passagens anteriores (prevCorteH) só entram se a passagem atual começou DEPOIS de inicioMs
                    if (prevCorteH > 0 && entradaCorteMs > inicioMs) {
                        const janelaPrevH = (entradaCorteMs - inicioMs) / 3600000;
                        horas += Math.min(prevCorteH, Math.max(0, janelaPrevH));
                    }
                }
                continue;
            }

            // O.S. que já saiu da fase de corte (Inspeção / Concluído)
            if (prevCorteH <= 0) continue;
            const fimCorteRaw = os.timestamp_entrada_afericao || os.timestamp_entrada_concluido || os.updated_at;
            const fimOsMs = fimCorteRaw ? new Date(fimCorteRaw).getTime() : NaN;
            if (Number.isNaN(fimOsMs) || fimOsMs <= inicioMs) continue;

            const inicioEstimadoMs = !Number.isNaN(entradaCorteMs)
                ? Math.min(entradaCorteMs, fimOsMs - prevCorteH * 3600000)
                : fimOsMs - prevCorteH * 3600000;

            // Caso 1: todo o corte da peça ocorreu dentro da vida deste insumo
            if (inicioEstimadoMs >= inicioMs && fimOsMs <= fimMs) {
                horas += prevCorteH;
                continue;
            }

            // Caso 2: a peça cruzou a troca do insumo — rateia apenas a janela intersectada
            const interStart = Math.max(inicioEstimadoMs, inicioMs);
            const interEnd = Math.min(fimOsMs, fimMs);
            if (interEnd > interStart) {
                const brutoJanelaH = (interEnd - interStart) / 3600000;
                const pausasJanelaH = somarPausasNaJanela(os.historico_pausas, interStart, interEnd);
                const liquidoJanelaH = Math.max(0, brutoJanelaH - pausasJanelaH);
                horas += Math.min(prevCorteH, liquidoJanelaH);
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
            // últimos 90 dias + ciclos ainda abertos (independente da idade)
            .or(`data_fim.is.null,data_instalacao.gte.${new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString()}`)
            .order('data_instalacao', { ascending: false })
            .limit(2000);
        if (error) throw error;
        return data || [];
    },

    /**
     * Troca atômica no banco (baixa de estoque + movimentação + encerra ciclo + abre ciclo).
     * Horas dos ciclos abertos são calculadas aqui (somente leitura) e enviadas à RPC.
     */
    async registrarTroca({ maquinaId, maquinaNome, estoqueItemId, itemNome, operadorNome, quantidade, observacao }) {
        const empresaId = getEmpresaId();
        const { data: abertos, error: fetchErr } = await supabase
            .from('historico_consumiveis')
            .select('id, data_instalacao, estoque_item_id, item_nome')
            .eq('empresa_id', empresaId)
            .eq('maquina_id', maquinaId)
            .is('data_fim', null);
        if (fetchErr) throw fetchErr;

        const nomeAlvo = String(itemNome || '').trim().toLowerCase();
        const ativos = (abertos || []).filter((row) => (row.estoque_item_id
            ? row.estoque_item_id === estoqueItemId
            : String(row.item_nome || '').trim().toLowerCase() === nomeAlvo));

        const nowIso = new Date().toISOString();
        const horasPorCiclo = {};
        for (const row of ativos) {
            horasPorCiclo[row.id] = await calcularHorasCorteIntervalo(empresaId, maquinaNome, row.data_instalacao, nowIso);
        }

        const { data, error } = await supabase.rpc('registrar_troca_consumivel', {
            p_maquina_id: maquinaId,
            p_item_id: estoqueItemId,
            p_operador: operadorNome || null,
            p_quantidade: Math.round((Number(quantidade) || 1) * 1000) / 1000,
            p_observacao: observacao || null,
            p_horas_ciclos: horasPorCiclo,
        });
        if (error) throw new Error(error.message || 'Não foi possível registrar a troca.');
        return data;
    },

    async create({ maquinaId, estoqueItemId = null, itemNome, operadorNome, quantidade = 1, observacao = null }) {
        const empresaId = getEmpresaId();
        const payload = {
            empresa_id: empresaId,
            maquina_id: maquinaId,
            estoque_item_id: estoqueItemId || null,
            item_nome: itemNome,
            operador_nome: operadorNome,
            quantidade: Math.round((Number(quantidade) || 1) * 1000) / 1000,
            observacao: observacao ? String(observacao).trim() : null,
            data_instalacao: new Date().toISOString(),
            data_fim: null,
            horas_produzidas: 0,
        };
        let { data, error } = await supabase.from('historico_consumiveis').insert(payload).select().single();
        if (error && /estoque_item_id|quantidade|observacao/i.test(error.message || '')) {
            delete payload.estoque_item_id;
            delete payload.quantidade;
            delete payload.observacao;
            const retry = await supabase.from('historico_consumiveis').insert(payload).select().single();
            data = retry.data;
            error = retry.error;
        }
        if (error) throw error;
        return data;
    },

    async encerrarAtivo({ maquinaId, estoqueItemId = null, itemNome, maquinaNome }) {
        const empresaId = getEmpresaId();
        const nowIso = new Date().toISOString();

        const { data: abertosMaq, error: fetchErr } = await supabase
            .from('historico_consumiveis')
            .select('id, data_instalacao, estoque_item_id, item_nome')
            .eq('empresa_id', empresaId)
            .eq('maquina_id', maquinaId)
            .is('data_fim', null);
        if (fetchErr) throw fetchErr;

        const nomeAlvo = String(itemNome || '').trim().toLowerCase();
        const ativos = (abertosMaq || []).filter((row) => {
            if (estoqueItemId && row.estoque_item_id) {
                return row.estoque_item_id === estoqueItemId;
            }
            return String(row.item_nome || '').trim().toLowerCase() === nomeAlvo;
        });

        if (!ativos.length) return [];

        const encerrados = [];
        for (const row of ativos) {
            const horas = await calcularHorasCorteIntervalo(empresaId, maquinaNome, row.data_instalacao, nowIso);
            const patch = { data_fim: nowIso, horas_produzidas: horas };
            if (estoqueItemId && !row.estoque_item_id) {
                patch.estoque_item_id = estoqueItemId;
            }
            const { data: upd, error: updErr } = await supabase
                .from('historico_consumiveis')
                .update(patch)
                .eq('id', row.id)
                .eq('empresa_id', empresaId)
                .select()
                .single();
            if (updErr) throw updErr;
            if (upd) encerrados.push(upd);
        }
        return encerrados;
    },
};
