import { supabase } from './supabase';
import { useAuthStore } from '../store/useAuthStore';

const getEmpresaId = () => {
    const state = useAuthStore.getState();
    if (!state.user || !state.empresaId) throw new Error('Usuário não autenticado');
    return state.empresaId;
};

export const ferramentalService = {
    async fetchAll() {
        const empresaId = getEmpresaId();
        const { data, error } = await supabase
            .from('ferramental')
            .select('*')
            .eq('empresa_id', empresaId)
            .order('nome', { ascending: true });
        if (error) throw error;
        return data || [];
    },

    async create({ nome, tipo, codigo, vidaUtilHoras, alertaHoras, observacao, estoqueItemId }) {
        const empresaId = getEmpresaId();
        const payload = {
            empresa_id: empresaId,
            nome,
            tipo: tipo || 'Fresa',
            codigo: codigo || null,
            vida_util_horas: parseFloat(vidaUtilHoras) || 0,
            alerta_horas: parseFloat(alertaHoras) || 0,
            horas_usadas: 0,
            status: 'disponivel',
            observacao: observacao || null,
            estoque_item_id: estoqueItemId || null,
        };
        let { data, error } = await supabase.from('ferramental').insert(payload).select().single();
        if (error && /estoque_item_id/i.test(error.message || '')) {
            delete payload.estoque_item_id;
            const retry = await supabase.from('ferramental').insert(payload).select().single();
            data = retry.data;
            error = retry.error;
        }
        if (error) throw error;
        return data;
    },

    async update(id, updates) {
        const empresaId = getEmpresaId();
        const { data, error } = await supabase
            .from('ferramental')
            .update(updates)
            .eq('id', id)
            .eq('empresa_id', empresaId)
            .select()
            .single();
        if (error) throw error;
        return data;
    },

    async registrarQuebra({ ferramentalId, maquinaNome, operadorNome, observacao }) {
        const empresaId = getEmpresaId();
        const { data: ferramenta, error: fetchErr } = await supabase
            .from('ferramental')
            .select('*')
            .eq('id', ferramentalId)
            .eq('empresa_id', empresaId)
            .single();
        if (fetchErr) throw fetchErr;

        const { error: histErr } = await supabase.from('historico_ferramental').insert({
            empresa_id: empresaId,
            ferramental_id: ferramentalId,
            evento: 'quebra',
            maquina_nome: maquinaNome || null,
            operador_nome: operadorNome || null,
            horas_no_evento: ferramenta?.horas_usadas || 0,
            observacao: observacao || null,
        });
        if (histErr) throw histErr;

        return ferramentalService.update(ferramentalId, {
            status: 'quebrado',
            maquina_id: null,
        });
    },

    async alocarMaquina({ ferramentalId, maquinaId, maquinaNome, operadorNome, observacao }) {
        const empresaId = getEmpresaId();
        const { data: ferramenta, error: fetchErr } = await supabase
            .from('ferramental')
            .select('*')
            .eq('id', ferramentalId)
            .eq('empresa_id', empresaId)
            .single();
        if (fetchErr) throw fetchErr;

        const { error: histErr } = await supabase.from('historico_ferramental').insert({
            empresa_id: empresaId,
            ferramental_id: ferramentalId,
            evento: 'alocacao',
            maquina_nome: maquinaNome || null,
            operador_nome: operadorNome || null,
            horas_no_evento: ferramenta?.horas_usadas || 0,
            observacao: observacao || null,
        });
        if (histErr) throw histErr;

        return ferramentalService.update(ferramentalId, {
            status: 'em_uso',
            maquina_id: maquinaId,
        });
    },

    async devolverFerramentaria({ ferramentalId, maquinaNome, operadorNome, observacao }) {
        const empresaId = getEmpresaId();
        const { data: ferramenta, error: fetchErr } = await supabase
            .from('ferramental')
            .select('*')
            .eq('id', ferramentalId)
            .eq('empresa_id', empresaId)
            .single();
        if (fetchErr) throw fetchErr;

        const { error: histErr } = await supabase.from('historico_ferramental').insert({
            empresa_id: empresaId,
            ferramental_id: ferramentalId,
            evento: 'devolucao',
            maquina_nome: maquinaNome || null,
            operador_nome: operadorNome || null,
            horas_no_evento: ferramenta?.horas_usadas || 0,
            observacao: observacao || 'Devolvida à ferramentaria',
        });
        if (histErr) throw histErr;

        return ferramentalService.update(ferramentalId, {
            status: 'disponivel',
            maquina_id: null,
        });
    },

    async reafiar({ ferramentalId, operadorNome, observacao, novaVidaUtil }) {
        const empresaId = getEmpresaId();
        const { data: ferramenta, error: fetchErr } = await supabase
            .from('ferramental')
            .select('*')
            .eq('id', ferramentalId)
            .eq('empresa_id', empresaId)
            .single();
        if (fetchErr) throw fetchErr;

        const { error: histErr } = await supabase.from('historico_ferramental').insert({
            empresa_id: empresaId,
            ferramental_id: ferramentalId,
            evento: 'reafiacao',
            maquina_nome: null,
            operador_nome: operadorNome || null,
            horas_no_evento: ferramenta?.horas_usadas || 0,
            observacao: observacao || 'Reafiação concluída — contador de horas zerado',
        });
        if (histErr) throw histErr;

        const patch = {
            status: 'disponivel',
            maquina_id: null,
            horas_usadas: 0,
        };
        if (novaVidaUtil != null && novaVidaUtil !== '' && Number(novaVidaUtil) >= 0) {
            patch.vida_util_horas = parseFloat(novaVidaUtil) || 0;
        }
        return ferramentalService.update(ferramentalId, patch);
    },

    async somarHorasUso({ maquinaId, horasDelta, estoqueItemIds = [] }) {
        const horas = Number(horasDelta);
        if (!Number.isFinite(horas) || horas <= 0) return [];
        const empresaId = getEmpresaId();

        // Ferramentas físicas alocadas na máquina ou correspondentes aos SKUs montados na O.S.
        const { data: lista, error } = await supabase
            .from('ferramental')
            .select('id, horas_usadas, vida_util_horas, maquina_id, estoque_item_id, status')
            .eq('empresa_id', empresaId)
            .in('status', ['em_uso', 'disponivel']);
        if (error || !lista?.length) return [];

        const skuSet = new Set((estoqueItemIds || []).filter(Boolean));
        const alvos = lista.filter((f) =>
            (maquinaId && f.maquina_id === maquinaId)
            || (f.status === 'em_uso' && skuSet.size > 0 && skuSet.has(f.estoque_item_id))
        );
        if (!alvos.length) return [];

        const atualizadas = [];
        for (const f of alvos) {
            const novasHoras = Math.round(((Number(f.horas_usadas) || 0) + horas) * 100) / 100;
            const { data: upd, error: updErr } = await supabase
                .from('ferramental')
                .update({ horas_usadas: novasHoras })
                .eq('id', f.id)
                .eq('empresa_id', empresaId)
                .select()
                .single();
            if (!updErr && upd) atualizadas.push(upd);
        }
        return atualizadas;
    },

    async remove(id) {
        const empresaId = getEmpresaId();
        const { error } = await supabase
            .from('ferramental')
            .delete()
            .eq('id', id)
            .eq('empresa_id', empresaId);
        if (error) throw error;
    },

    async fetchHistorico() {
        const empresaId = getEmpresaId();
        const { data, error } = await supabase
            .from('historico_ferramental')
            .select('*')
            .eq('empresa_id', empresaId)
            .order('created_at', { ascending: false })
            .limit(50);
        if (error) throw error;
        return data || [];
    },
};
