import { supabase } from './supabase';
import { useAuthStore } from '../store/useAuthStore';

const getEmpresaId = () => {
    const state = useAuthStore.getState();
    if (!state.user || !state.empresaId) throw new Error('Usuário não autenticado');
    return state.empresaId;
};

const getOperadorPadrao = () => {
    const state = useAuthStore.getState();
    return state?.user?.user_metadata?.nome || state?.user?.email || null;
};

function traduzirErroFerramental(error, fallback) {
    const msg = error?.message || '';
    if (error?.code === '23505' || /uq_ferramental_empresa_codigo/i.test(msg)) {
        return new Error('Já existe uma ferramenta cadastrada com este código.');
    }
    return new Error(msg || fallback);
}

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

    // Serialização atômica via RPC: baixa 1 un. do SKU + movimentação + cria peça + histórico.
    // Retorna { item, movimentacao, ferramental, historico }.
    async serializarDoEstoque({
        estoqueItemId,
        nome,
        tipo,
        codigo,
        vidaUtilHoras,
        alertaHoras,
        observacao,
        operadorNome,
    }) {
        const { data, error } = await supabase.rpc('serializar_ferramental_estoque', {
            p_estoque_item_id: estoqueItemId,
            p_nome: nome ? String(nome).trim() : null,
            p_tipo: tipo || 'Fresa',
            p_codigo: codigo ? String(codigo).trim() : null,
            p_vida_util_horas: parseFloat(vidaUtilHoras) || 0,
            p_alerta_horas: parseFloat(alertaHoras) || 0,
            p_observacao: observacao ? String(observacao).trim() : null,
            p_operador: operadorNome || getOperadorPadrao(),
        });
        if (error) throw traduzirErroFerramental(error, 'Não foi possível serializar a ferramenta.');
        return data;
    },

    async update(id, updates) {
        const empresaId = getEmpresaId();
        const patch = { ...updates };
        delete patch.empresa_id;
        if ('codigo' in patch) {
            patch.codigo = patch.codigo ? String(patch.codigo).trim() : null;
        }
        const vida = patch.vida_util_horas != null ? Number(patch.vida_util_horas) : null;
        const alerta = patch.alerta_horas != null ? Number(patch.alerta_horas) : null;
        if (vida != null && vida > 0 && alerta != null && alerta > vida) {
            throw new Error(`O alerta de horas restantes (${alerta} h) não pode ser maior que a vida útil (${vida} h).`);
        }

        const { data, error } = await supabase
            .from('ferramental')
            .update(patch)
            .eq('id', id)
            .eq('empresa_id', empresaId)
            .select()
            .single();
        if (error) throw traduzirErroFerramental(error, 'Não foi possível atualizar a ferramenta.');
        return data;
    },

    // Eventos atômicos de ciclo de vida via RPC: 'alocacao' | 'devolucao' | 'reafiacao' | 'quebra'.
    // Retorna { ferramental, historico }.
    async executarEventoCiclo({
        ferramentalId,
        evento,
        maquinaId = null,
        operadorNome = null,
        observacao = null,
        novaVidaUtil = null,
        quebraEstoqueId = null,
    }) {
        const novaVidaParsed = (novaVidaUtil != null && novaVidaUtil !== '' && Number.isFinite(Number(novaVidaUtil)))
            ? Number(novaVidaUtil)
            : null;
        const { data, error } = await supabase.rpc('evento_ciclo_ferramental', {
            p_ferramental_id: ferramentalId,
            p_evento: evento,
            p_maquina_id: maquinaId || null,
            p_operador: operadorNome || getOperadorPadrao(),
            p_observacao: observacao ? String(observacao).trim() : null,
            p_nova_vida_util: novaVidaParsed,
            p_quebra_estoque_id: quebraEstoqueId || null,
        });
        if (error) throw traduzirErroFerramental(error, `Não foi possível registrar o evento (${evento}).`);
        return data;
    },

    async registrarQuebra({ ferramentalId, maquinaId = null, operadorNome = null, observacao = null, quebraEstoqueId = null }) {
        return ferramentalService.executarEventoCiclo({
            ferramentalId,
            evento: 'quebra',
            maquinaId,
            operadorNome,
            observacao,
            quebraEstoqueId,
        });
    },

    async alocarMaquina({ ferramentalId, maquinaId, operadorNome = null, observacao = null }) {
        return ferramentalService.executarEventoCiclo({
            ferramentalId,
            evento: 'alocacao',
            maquinaId,
            operadorNome,
            observacao,
        });
    },

    async devolverFerramentaria({ ferramentalId, operadorNome = null, observacao = null }) {
        return ferramentalService.executarEventoCiclo({
            ferramentalId,
            evento: 'devolucao',
            operadorNome,
            observacao: observacao || 'Devolvida à ferramentaria',
        });
    },

    async reafiar({ ferramentalId, operadorNome = null, observacao = null, novaVidaUtil = null }) {
        return ferramentalService.executarEventoCiclo({
            ferramentalId,
            evento: 'reafiacao',
            operadorNome,
            observacao: observacao || 'Reafiação concluída — contador de horas zerado',
            novaVidaUtil,
        });
    },

    // Incremento atômico de horas somente nas ferramentas EM USO na máquina da O.S. ou explicitamente vinculadas.
    async somarHorasUso({ maquinaId = null, horasDelta, ferramentalIds = [] }) {
        const horas = Math.round(Number(horasDelta) * 100) / 100;
        if (!Number.isFinite(horas) || horas <= 0) return [];
        const ids = (ferramentalIds || []).filter(Boolean);
        if (!maquinaId && ids.length === 0) return [];

        const { data, error } = await supabase.rpc('somar_horas_ferramental', {
            p_maquina_id: maquinaId || null,
            p_horas_delta: horas,
            p_ferramental_ids: ids.length ? ids : null,
        });
        if (error) throw error;
        return Array.isArray(data) ? data : [];
    },

    // Remoção atômica (exclusiva de Gestor) com devolução opcional de 1 un. ao estoque.
    // Retorna { removido_id, item, movimentacao }.
    async remove(id, { devolverEstoque = false, operadorNome = null } = {}) {
        const { data, error } = await supabase.rpc('remover_ferramental', {
            p_ferramental_id: id,
            p_devolver_estoque: Boolean(devolverEstoque),
            p_operador: operadorNome || getOperadorPadrao(),
        });
        if (error) throw traduzirErroFerramental(error, 'Não foi possível remover a ferramenta.');
        return data;
    },

    async fetchHistorico() {
        const empresaId = getEmpresaId();
        const { data, error } = await supabase
            .from('historico_ferramental')
            .select('*')
            .eq('empresa_id', empresaId)
            .order('created_at', { ascending: false })
            .limit(100);
        if (error) throw error;
        return data || [];
    },
};
