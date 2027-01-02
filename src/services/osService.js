import { supabase } from './supabase';
import { useAuthStore } from '../store/useAuthStore';
import { uploadOsPrint } from './osPrints';
import { novaOsRow, osPatchEditavel } from '../utils/osPayload';
import { camposLivres } from '../utils/relogioOs';

// Helper: Garante que toda query tenha o empresa_id atrelado (Embora o RLS segure no back, mandamos do front por segurança/organização)
const getEmpresaId = () => {
    const state = useAuthStore.getState();
    if (!state.user || !state.empresaId) throw new Error("Usuário não autenticado ou sem empresa vinculada");
    return state.empresaId;
};

async function resolveFolhaBlob(osData) {
    if (osData?.folhaBlob instanceof Blob) return osData.folhaBlob;
    const inline = osData?.folha_imagem || osData?.folhaImagem;
    if (typeof inline === 'string' && inline.startsWith('data:')) {
        const res = await fetch(inline);
        return res.blob();
    }
    return null;
}

const ehGestor = () => useAuthStore.getState().role === 'admin';

/** valor_orcado mora em os_valores (RLS só gestor); aqui volta para dentro do card. */
async function comValores(rows) {
    if (!ehGestor() || !rows?.length) return rows || [];
    const { data, error } = await supabase
        .from('os_valores')
        .select('os_id, valor_orcado')
        .eq('empresa_id', getEmpresaId());
    if (error) {
        console.warn('os_valores:', error.message);
        return rows;
    }
    const porOs = new Map(data.map((v) => [v.os_id, v.valor_orcado]));
    return rows.map((r) => ({ ...r, valor_orcado: porOs.get(r.id) ?? null }));
}

async function salvarValor(osId, valor) {
    if (!ehGestor()) return;
    const { error } = await supabase
        .from('os_valores')
        .upsert({ os_id: osId, empresa_id: getEmpresaId(), valor_orcado: valor }, { onConflict: 'os_id' });
    if (error) throw error;
}

async function updateRow(id, payload) {
    const { valor_orcado: valor, ...campos } = payload;
    if (valor !== undefined) await salvarValor(id, valor);
    const tabela = supabase.from('ordens_servico');
    const query = Object.keys(campos).length ? tabela.update(campos).select() : tabela.select();
    const { data, error } = await query
        .eq('id', id)
        .eq('empresa_id', getEmpresaId())
        .single();
    if (error) throw error;
    return valor !== undefined && ehGestor() ? { ...data, valor_orcado: valor } : data;
}

async function rpcOs(funcao, args) {
    const { data, error } = await supabase.rpc(funcao, args);
    if (error) throw error;
    return data;
}

export const osService = {

    // Abertas + concluídas ainda não entregues + concluídas das últimas 48h
    // (A coluna visual Concluído no Board continua limitando a 48h / máx. 20 cards)
    async fetchAllAtivas() {
        const empresaId = getEmpresaId();
        const corteConcluido = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
        const { data, error } = await supabase
            .from('ordens_servico')
            .select('*')
            .eq('empresa_id', empresaId)
            .neq('status', 'Excluído')
            .or(`status.neq.Concluído,entregue_em.is.null,timestamp_entrada_concluido.gte."${corteConcluido}"`)
            .order('posicao', { ascending: true })
            .order('is_prioridade', { ascending: false })
            .order('created_at', { ascending: true })
            .limit(800);

        if (error) throw error;
        return comValores(data);
    },

    // Salva a nova posição de cada card da coluna 'A fazer' em lote
    async updatePositions(orderedIds) {
        const empresaId = getEmpresaId();
        const updates = orderedIds.map((id, index) => ({
            id,
            empresa_id: empresaId,
            posicao: index + 1,
        }));

        const { error } = await supabase
            .from('ordens_servico')
            .upsert(updates, { onConflict: 'id' });

        if (error) throw error;
    },

    // Busca apenas as O.S excluídas (para a aba Registros)
    async fetchExcluidos() {
        const empresaId = getEmpresaId();
        const { data, error } = await supabase
            .from('ordens_servico')
            .select('*')
            .eq('empresa_id', empresaId)
            .eq('status', 'Excluído')
            .order('created_at', { ascending: false })
            .limit(200);

        if (error) {
            console.error('fetchExcluidos error:', error.message);
            return [];
        }
        return comValores(data);
    },

    /** Busca histórico de peças/moldes no banco (inclui concluídas fora do kanban). */
    async searchHistorico({ codigoPeca, codigoMolde, cliente, term, limit = 50 } = {}) {
        if (!codigoPeca && !codigoMolde && !cliente && !term) return [];
        const empresaId = getEmpresaId();
        let q = supabase
            .from('ordens_servico')
            .select('*')
            .eq('empresa_id', empresaId)
            .neq('status', 'Excluído')
            .order('created_at', { ascending: false })
            .limit(Math.min(limit, 100));

        if (term) {
            const t = String(term).trim();
            q = q.or(`codigo_peca.ilike.%${t}%,cliente.ilike.%${t}%,codigo_molde.ilike.%${t}%`);
        } else {
            if (codigoPeca) {
                q = q.ilike('codigo_peca', `%${String(codigoPeca).trim()}%`);
            }
            if (codigoMolde) {
                q = q.ilike('codigo_molde', `%${String(codigoMolde).trim()}%`);
            }
            if (cliente) {
                q = q.ilike('cliente', `%${String(cliente).trim()}%`);
            }
        }

        const { data, error } = await q;
        if (error) throw error;
        return comValores(data);
    },

    /** Lista concluídas recentes além do recorte do kanban (48h). */
    async fetchConcluidasHistorico({ limit = 200, codigoPeca } = {}) {
        return osService.searchHistorico({
            codigoPeca,
            limit,
        }).then((rows) => rows.filter((o) => o.status === 'Concluído'));
    },

    /** Concluídas de um período específico para o Dashboard ('hoje' | 'semana' | 'mes' | 'YYYY-MM'). */
    async fetchConcluidasPeriodo(periodo = 'mes') {
        const empresaId = getEmpresaId();
        const now = new Date();
        let inicio;
        let fim = null;

        if (periodo === 'hoje') {
            inicio = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
        } else if (periodo === 'semana') {
            inicio = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        } else if (periodo === '30d') {
            inicio = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        } else if (periodo === 'mes') {
            inicio = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0);
        } else if (/^\d{4}-\d{2}$/.test(String(periodo))) {
            const [y, m] = String(periodo).split('-').map(Number);
            inicio = new Date(y, m - 1, 1, 0, 0, 0);
            fim = new Date(y, m, 1, 0, 0, 0);
        } else {
            inicio = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0);
        }

        let q = supabase
            .from('ordens_servico')
            .select('*')
            .eq('empresa_id', empresaId)
            .eq('status', 'Concluído')
            .gte('timestamp_entrada_concluido', inicio.toISOString())
            .order('timestamp_entrada_concluido', { ascending: false })
            .limit(1000);

        if (fim) {
            q = q.lt('timestamp_entrada_concluido', fim.toISOString());
        }

        const { data, error } = await q;
        if (error) throw error;
        return comValores(data);
    },

    /** Todas as O.S. ligadas a algum molde (sem corte de 48h — garante % e horas exatas do molde). */
    async fetchTodasDeMoldes() {
        const empresaId = getEmpresaId();
        const { data, error } = await supabase
            .from('ordens_servico')
            .select('*')
            .eq('empresa_id', empresaId)
            .neq('status', 'Excluído')
            .not('codigo_molde', 'is', null)
            .neq('codigo_molde', '')
            .order('created_at', { ascending: false })
            .limit(1000);
        if (error) throw error;
        return comValores(data);
    },

    /** O.S. concluídas e já entregues ao cliente (para a aba Entregues da Carteira). */
    async fetchEntregues(limit = 200) {
        const empresaId = getEmpresaId();
        const { data, error } = await supabase
            .from('ordens_servico')
            .select('*')
            .eq('empresa_id', empresaId)
            .neq('status', 'Excluído')
            .not('entregue_em', 'is', null)
            .order('entregue_em', { ascending: false })
            .limit(limit);
        if (error) throw error;
        return comValores(data);
    },

    /** Carrega O.S. completas do banco para exportação em planilha (sem limite de 48h). */
    async fetchParaExport({ de, ate, setor = 'TODOS', limit = 2000 } = {}) {
        const empresaId = getEmpresaId();
        let q = supabase
            .from('ordens_servico')
            .select('*')
            .eq('empresa_id', empresaId)
            .neq('status', 'Excluído')
            .order('created_at', { ascending: false })
            .limit(limit);

        if (setor && setor !== 'TODOS') {
            q = q.eq('setor', setor);
        }
        if (de instanceof Date && !Number.isNaN(de.getTime())) {
            const isoDe = de.toISOString();
            q = q.or(`created_at.gte."${isoDe}",timestamp_entrada_concluido.gte."${isoDe}",status.neq.Concluído`);
        }

        const { data, error } = await q;
        if (error) throw error;
        return comValores(data);
    },

    /** Histórico real para a aba Registros (por mês YYYY-MM ou mais recentes sem limite de 48h). */
    async fetchHistoricoRegistros({ mes, limit = 250 } = {}) {
        const empresaId = getEmpresaId();
        let q = supabase
            .from('ordens_servico')
            .select('*')
            .eq('empresa_id', empresaId)
            .neq('status', 'Excluído')
            .order('created_at', { ascending: false })
            .limit(limit);

        if (mes && /^\d{4}-\d{2}$/.test(mes)) {
            const [y, m] = mes.split('-').map(Number);
            const ini = new Date(y, m - 1, 1, 0, 0, 0).toISOString();
            const fim = new Date(y, m, 1, 0, 0, 0).toISOString();
            q = q.gte('created_at', ini).lt('created_at', fim);
        }

        const { data, error } = await q;
        if (error) throw error;
        return comValores(data);
    },

    async create(osData) {
        const blob = await resolveFolhaBlob(osData);
        const empresaId = getEmpresaId();
        const { valor_orcado: valor, ...row } = novaOsRow(osData);
        const { data, error } = await supabase
            .from('ordens_servico')
            .insert({ ...row, empresa_id: empresaId, folha_imagem: null })
            .select()
            .single();
        if (error) throw error;
        const pendente = {
            ...(valor != null && { valor_orcado: valor }),
            ...(blob && { folha_imagem: await uploadOsPrint(empresaId, data.id, blob) }),
        };
        return Object.keys(pendente).length ? updateRow(data.id, pendente) : data;
    },

    /** Transição de coluna: o banco fecha a fase com a hora do servidor (mover_os). */
    async moveOs(id, destCol, params = {}) {
        const { valor_orcado: valor, ...campos } = camposLivres(params);
        if (params?.fim_fase_real) campos.fim_fase_real = params.fim_fase_real;
        if (params?.acao_offline_em) campos.acao_offline_em = params.acao_offline_em;
        if (params?.horas_corte_manual != null && params.horas_corte_manual !== '') {
            campos.horas_corte_manual = Number(params.horas_corte_manual);
        }
        if (valor !== undefined) await salvarValor(id, valor);
        return rpcOs('mover_os', { p_os_id: id, p_destino: destCol, p_campos: campos });
    },

    async pausar(id, motivo, observacao = null) {
        return rpcOs('pausar_os', { p_os_id: id, p_motivo: motivo, p_observacao: observacao });
    },

    async retomar(id) {
        return rpcOs('retomar_os', { p_os_id: id });
    },

    /** Pausa informada depois do fato (falta de energia, quebra de ferramenta). */
    async registrarPausa(id, { inicio, fim, motivo, observacao = null }) {
        return rpcOs('registrar_pausa_os', {
            p_os_id: id, p_inicio: inicio, p_fim: fim, p_motivo: motivo, p_observacao: observacao,
        });
    },

    // Atualização de campos editáveis (nunca status/tempos/pausas — isso é RPC)
    async updateOs(id, updateData) {
        return updateRow(id, osPatchEditavel(updateData));
    },

    // Edição de campos pelo usuário (cliente, prazo, tempos estimados, etc)
    async editOs(id, fields) {
        const payload = osPatchEditavel(fields);
        if (fields.folhaBlob instanceof Blob) {
            payload.folha_imagem = await uploadOsPrint(getEmpresaId(), id, fields.folhaBlob);
        } else if (typeof payload.folha_imagem === 'string' && payload.folha_imagem.startsWith('data:')) {
            payload.folha_imagem = null;
        }
        return updateRow(id, payload);
    },

    async delete(id) {
        return rpcOs('excluir_os', { p_os_id: id });
    },

    async ajustarTempos(id, { setup = null, emCorte = null, afericao = null } = {}) {
        return rpcOs('ajustar_tempos_os', {
            p_os_id: id,
            p_setup: setup,
            p_em_corte: emCorte,
            p_afericao: afericao,
        });
    },

    async fetchStatsByCliente(clienteNome) {
        const empresaId = getEmpresaId();
        const { data, error } = await supabase
            .from('ordens_servico')
            .select('id, created_at, status, codigo_peca, setor, maquina_nome, resultado_afericao, quantidade, quantidade_concluida, prazo_entrega, tempos_fases, tempo_estimado_corte_horas, tempo_estimado_setup_horas, is_pausado')
            .eq('empresa_id', empresaId)
            .eq('cliente', clienteNome)
            .order('created_at', { ascending: false });
        if (error) throw error;
        return data || [];
    },

    async fetchStatsByFornecedor(fornecedorId, fornecedorNome) {
        const empresaId = getEmpresaId();
        let q = supabase
            .from('ordens_servico')
            .select('id, created_at, status, codigo_peca, codigo_molde, cliente, setor, tipo_servico_externo, fornecedor_id, fornecedor_nome, enviado_em, voltou_em, prazo_entrega, quantidade, is_pausado')
            .eq('empresa_id', empresaId);

        if (fornecedorId && fornecedorNome) {
            const safeNome = String(fornecedorNome).replace(/"/g, '\\"');
            q = q.or(`fornecedor_id.eq.${fornecedorId},fornecedor_nome.eq."${safeNome}"`);
        } else if (fornecedorId) {
            q = q.eq('fornecedor_id', fornecedorId);
        } else if (fornecedorNome) {
            q = q.eq('fornecedor_nome', fornecedorNome);
        } else {
            return [];
        }

        const { data, error } = await q.order('created_at', { ascending: false });
        if (error) throw error;
        return data || [];
    }
};
