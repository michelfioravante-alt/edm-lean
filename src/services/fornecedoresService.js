import { supabase } from './supabase';
import { useAuthStore } from '../store/useAuthStore';

const getEmpresaId = () => {
    const state = useAuthStore.getState();
    if (!state.user || !state.empresaId) throw new Error('Usuário não autenticado');
    return state.empresaId;
};

export const fornecedoresService = {
    async fetchAll() {
        const empresaId = getEmpresaId();
        const { data, error } = await supabase
            .from('fornecedores')
            .select('*')
            .eq('empresa_id', empresaId)
            .order('nome', { ascending: true });
        if (error) throw error;
        return data || [];
    },

    async create({ nome, tipo = 'tratamento', prazoDias, email = null, telefone = null, contatos = [] }) {
        const empresaId = getEmpresaId();
        const { data, error } = await supabase
            .from('fornecedores')
            .insert({
                empresa_id: empresaId,
                nome,
                tipo: tipo || 'tratamento',
                prazo_dias: prazoDias ? parseInt(prazoDias, 10) : null,
                email: email ? String(email).trim() : null,
                telefone: telefone ? String(telefone).trim() : null,
                contatos: Array.isArray(contatos) ? contatos : [],
            })
            .select()
            .single();
        if (error) throw error;
        return data;
    },

    async update(id, { nome, tipo, prazoDias, email, telefone, contatos }) {
        const empresaId = getEmpresaId();
        const patch = {};
        if (nome !== undefined) patch.nome = String(nome).trim();
        if (tipo !== undefined) patch.tipo = tipo || 'tratamento';
        if (prazoDias !== undefined) patch.prazo_dias = prazoDias ? parseInt(prazoDias, 10) : null;
        if (email !== undefined) patch.email = email ? String(email).trim() : null;
        if (telefone !== undefined) patch.telefone = telefone ? String(telefone).trim() : null;
        if (contatos !== undefined) patch.contatos = Array.isArray(contatos) ? contatos : [];

        const { data, error } = await supabase
            .from('fornecedores')
            .update(patch)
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
            .from('fornecedores')
            .delete()
            .eq('id', id)
            .eq('empresa_id', empresaId);
        if (error) throw error;
    },
};
