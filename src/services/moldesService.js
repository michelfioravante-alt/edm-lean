import { supabase } from './supabase';
import { useAuthStore } from '../store/useAuthStore';

const getEmpresaId = () => {
    const state = useAuthStore.getState();
    if (!state.user || !state.empresaId) throw new Error('Usuário não autenticado');
    return state.empresaId;
};

const normalizarCodigo = (codigo) => String(codigo || '').trim().toUpperCase();

export const moldesService = {
    async fetchAll() {
        const empresaId = getEmpresaId();
        const { data, error } = await supabase
            .from('moldes')
            .select('*')
            .eq('empresa_id', empresaId)
            .order('created_at', { ascending: false });
        if (error) throw error;
        return data || [];
    },

    async create({ codigo, cliente, descricao, prazoEntrega, valorOrcado, horasOrcadas }) {
        const empresaId = getEmpresaId();
        const cod = normalizarCodigo(codigo);
        if (!cod) throw new Error('Informe o código do molde ou Nº da O.S.');

        const prazo = prazoEntrega
            ? (String(prazoEntrega).includes('T') ? prazoEntrega : `${prazoEntrega}T12:00:00Z`)
            : null;
        const valorNum = valorOrcado !== undefined && valorOrcado !== '' && valorOrcado != null
            ? Number(valorOrcado)
            : null;
        const horasNum = horasOrcadas !== undefined && horasOrcadas !== '' && horasOrcadas != null
            ? Number(horasOrcadas)
            : null;

        const { data, error } = await supabase
            .from('moldes')
            .insert({
                empresa_id: empresaId,
                codigo: cod,
                cliente: cliente?.trim() || null,
                descricao: descricao?.trim() || null,
                prazo_entrega: prazo,
                valor_orcado: Number.isFinite(valorNum) && valorNum > 0 ? valorNum : null,
                horas_orcadas: Number.isFinite(horasNum) && horasNum > 0 ? horasNum : null,
                status: 'ativo',
            })
            .select()
            .single();
        if (error) {
            if (error.code === '23505') {
                throw new Error(`Já existe um molde cadastrado com o código "${cod}".`);
            }
            throw error;
        }
        return data;
    },

    async ensureByCodigo({ codigo, cliente, prazoEntrega }) {
        const empresaId = getEmpresaId();
        const cod = normalizarCodigo(codigo);
        if (!cod) return null;

        const { data: existing } = await supabase
            .from('moldes')
            .select('*')
            .eq('empresa_id', empresaId)
            .ilike('codigo', cod)
            .maybeSingle();

        if (existing) return existing;

        const prazo = prazoEntrega
            ? (String(prazoEntrega).includes('T') ? prazoEntrega : `${prazoEntrega}T12:00:00Z`)
            : null;

        const { data, error } = await supabase
            .from('moldes')
            .insert({
                empresa_id: empresaId,
                codigo: cod,
                cliente: cliente?.trim() || null,
                prazo_entrega: prazo,
                status: 'ativo',
            })
            .select()
            .single();

        if (error) {
            if (error.code === '23505') {
                const { data: again } = await supabase
                    .from('moldes')
                    .select('*')
                    .eq('empresa_id', empresaId)
                    .ilike('codigo', cod)
                    .maybeSingle();
                return again || null;
            }
            throw error;
        }
        return data;
    },

    async update(id, { codigo, cliente, descricao, prazoEntrega, status, valorOrcado, horasOrcadas }) {
        const empresaId = getEmpresaId();
        const payload = { updated_at: new Date().toISOString() };
        if (codigo !== undefined) payload.codigo = normalizarCodigo(codigo);
        if (cliente !== undefined) payload.cliente = cliente?.trim() || null;
        if (descricao !== undefined) payload.descricao = descricao?.trim() || null;
        if (prazoEntrega !== undefined) {
            payload.prazo_entrega = prazoEntrega
                ? (String(prazoEntrega).includes('T') ? prazoEntrega : `${prazoEntrega}T12:00:00Z`)
                : null;
        }
        if (valorOrcado !== undefined) {
            const vNum = valorOrcado === '' || valorOrcado == null ? null : Number(valorOrcado);
            payload.valor_orcado = Number.isFinite(vNum) && vNum > 0 ? vNum : null;
        }
        if (horasOrcadas !== undefined) {
            const hNum = horasOrcadas === '' || horasOrcadas == null ? null : Number(horasOrcadas);
            payload.horas_orcadas = Number.isFinite(hNum) && hNum > 0 ? hNum : null;
        }
        if (status !== undefined) payload.status = status;

        const { data, error } = await supabase
            .from('moldes')
            .update(payload)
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
            .from('moldes')
            .delete()
            .eq('id', id)
            .eq('empresa_id', empresaId);
        if (error) throw error;
    },
};
