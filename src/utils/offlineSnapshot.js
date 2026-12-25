import { osMovida } from './relogioOs';
import { osPatch } from './osPayload';

const SNAPSHOT_PREFIX = 'edm_lean_snapshot_v1_';
const PROFILE_CACHE_KEY = 'edm_lean_profile_cache_v1';

// --- Cache do perfil do usuário autenticado (para boot offline / F5 sem internet) ---

export function salvarPerfilCache(perfil) {
    if (typeof window === 'undefined' || !perfil?.userId || !perfil?.empresaId) return;
    try {
        localStorage.setItem(PROFILE_CACHE_KEY, JSON.stringify({
            ...perfil,
            cachedAt: new Date().toISOString(),
        }));
    } catch {
        /* ignore quota */
    }
}

export function lerPerfilCache(userId) {
    if (typeof window === 'undefined' || !userId) return null;
    try {
        const raw = localStorage.getItem(PROFILE_CACHE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (parsed?.userId !== userId) return null;
        return parsed;
    } catch {
        return null;
    }
}

export function limparPerfilCache() {
    if (typeof window === 'undefined') return;
    try {
        localStorage.removeItem(PROFILE_CACHE_KEY);
    } catch {
        /* ignore */
    }
}

// --- Snapshot do workspace (Kanban + cadastros essenciais para leitura offline) ---

let saveTimer = null;

export function agendarSalvarSnapshot(empresaId, getState) {
    if (typeof window === 'undefined' || !empresaId) return;
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
        saveTimer = null;
        salvarSnapshotAgora(empresaId, getState());
    }, 800);
}

export function salvarSnapshotAgora(empresaId, state) {
    if (typeof window === 'undefined' || !empresaId || !state) return;
    try {
        const payload = {
            savedAt: new Date().toISOString(),
            kanban: state.kanban,
            maquinas: state.maquinas || [],
            operadores: state.operadores || [],
            programadores: state.programadores || [],
            clientes: state.clientes || [],
            moldes: state.moldes || [],
            fornecedores: state.fornecedores || [],
            estoque: state.estoque || [],
            ferramental: state.ferramental || [],
            ferramentasMaquina: state.ferramentasMaquina || [],
            configuracoesGlobais: state.configuracoesGlobais || null,
        };
        localStorage.setItem(`${SNAPSHOT_PREFIX}${empresaId}`, JSON.stringify(payload));
    } catch {
        // Se estourar quota do localStorage, tenta salvar versão enxuta só com Kanban + máquinas + operadores
        try {
            const enxuto = {
                savedAt: new Date().toISOString(),
                kanban: state.kanban,
                maquinas: state.maquinas || [],
                operadores: state.operadores || [],
                configuracoesGlobais: state.configuracoesGlobais || null,
            };
            localStorage.setItem(`${SNAPSHOT_PREFIX}${empresaId}`, JSON.stringify(enxuto));
        } catch {
            /* ignore */
        }
    }
}

export function lerSnapshot(empresaId) {
    if (typeof window === 'undefined' || !empresaId) return null;
    try {
        const raw = localStorage.getItem(`${SNAPSHOT_PREFIX}${empresaId}`);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || !parsed.kanban) return null;
        return parsed;
    } catch {
        return null;
    }
}

export function limparSnapshots() {
    if (typeof window === 'undefined') return;
    try {
        const keys = [];
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k && k.startsWith(SNAPSHOT_PREFIX)) keys.push(k);
        }
        keys.forEach((k) => localStorage.removeItem(k));
    } catch {
        /* ignore */
    }
}

/**
 * Reaplica ações pendentes da fila offline por cima do snapshot carregado no F5,
 * preservando visualmente as movimentações/pausas feitas antes de recarregar a aba.
 */
export function aplicarFilaNoKanban(kanbanBase, fila = []) {
    if (!kanbanBase || !fila?.length) return kanbanBase;
    const kanban = {
        aFazer: [...(kanbanBase.aFazer || [])],
        setup: [...(kanbanBase.setup || [])],
        emCorte: [...(kanbanBase.emCorte || [])],
        afericao: [...(kanbanBase.afericao || [])],
        concluido: [...(kanbanBase.concluido || [])],
        excluido: [...(kanbanBase.excluido || [])],
    };

    const localizar = (osId) => {
        for (const col of Object.keys(kanban)) {
            const idx = kanban[col].findIndex((o) => o.id === osId);
            if (idx !== -1) return { col, idx };
        }
        return null;
    };

    for (const item of fila) {
        if (item.status === 'erro') continue;
        const pos = localizar(item.osId);
        if (!pos) continue;

        if (item.type === 'move' && item.destCol && kanban[item.destCol]) {
            const [os] = kanban[pos.col].splice(pos.idx, 1);
            kanban[item.destCol].push(osMovida(os, item.destCol, item.params || {}));
        } else if (item.type === 'pause') {
            const os = kanban[pos.col][pos.idx];
            kanban[pos.col][pos.idx] = {
                ...os,
                is_pausado: true,
                motivo_pausa: item.motivo || os.motivo_pausa,
                observacao_pausa: item.observacao || os.observacao_pausa,
            };
        } else if (item.type === 'resume') {
            const os = kanban[pos.col][pos.idx];
            kanban[pos.col][pos.idx] = {
                ...os,
                is_pausado: false,
                motivo_pausa: null,
                observacao_pausa: null,
            };
        } else if (item.type === 'edit' && item.fields) {
            const os = kanban[pos.col][pos.idx];
            kanban[pos.col][pos.idx] = { ...os, ...osPatch(item.fields) };
        }
    }

    return kanban;
}
