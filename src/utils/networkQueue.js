const STORAGE_KEY = 'edm_lean_action_queue_v2';
const LEGACY_SESSION_KEY = 'edm_lean_action_queue_v1';
const MAX_ITENS = 100;

function migrarLegadoSeNecessario() {
    if (typeof window === 'undefined') return;
    try {
        const legacy = sessionStorage.getItem(LEGACY_SESSION_KEY);
        if (!legacy) return;
        const parsed = JSON.parse(legacy);
        if (Array.isArray(parsed) && parsed.length > 0) {
            const atual = lerFilaBruta();
            const merged = [...atual, ...parsed].slice(-MAX_ITENS);
            localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
        }
        sessionStorage.removeItem(LEGACY_SESSION_KEY);
    } catch {
        /* ignore */
    }
}

function lerFilaBruta() {
    if (typeof window === 'undefined') return [];
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        const lista = raw ? JSON.parse(raw) : [];
        return Array.isArray(lista) ? lista : [];
    } catch {
        return [];
    }
}

function gravarFila(lista) {
    if (typeof window === 'undefined') return;
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify((lista || []).slice(-MAX_ITENS)));
    } catch {
        /* quota / private mode */
    }
}

migrarLegadoSeNecessario();

export function estaOnline() {
    return typeof navigator === 'undefined' ? true : navigator.onLine !== false;
}

/**
 * Distingue falhas de transporte/rede ("falso online" ou queda de link)
 * de erros de regra de negócio/validação devolvidos pelo Postgres.
 */
export function ehErroDeRede(err) {
    if (!estaOnline()) return true;
    if (!err) return false;
    const msg = String(err?.message || err?.error_description || err || '').toLowerCase();
    const name = String(err?.name || '').toLowerCase();
    if (name === 'aborterror' || name === 'typeerror') {
        if (/fetch|network|load failed|abort|internet|offline|timeout/i.test(msg) || !msg) return true;
    }
    return (
        /failed to fetch|networkerror|load failed|fetch failed|network request failed|err_internet_disconnected|err_network_changed|err_name_not_resolved|err_connection|tempo esgotado|timeout|gateway timeout|service unavailable|bad gateway|502|503|504/i.test(msg)
    );
}

export function listarFila(empresaId = null) {
    const lista = lerFilaBruta();
    if (!empresaId) return lista;
    return lista.filter((item) => !item.empresaId || item.empresaId === empresaId);
}

export function enfileirarAcao(acao) {
    const fila = lerFilaBruta();
    const item = {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        createdAt: new Date().toISOString(),
        status: 'pendente',
        erro: null,
        ...acao,
    };
    fila.push(item);
    gravarFila(fila);
    return item;
}

export function tamanhoFila(empresaId = null) {
    return listarFila(empresaId).length;
}

export function contarErrosFila(empresaId = null) {
    return listarFila(empresaId).filter((i) => i.status === 'erro').length;
}

export function removerItemFila(id) {
    const fila = lerFilaBruta().filter((i) => i.id !== id);
    gravarFila(fila);
    return fila;
}

export function retentarItemFila(id) {
    const fila = lerFilaBruta().map((i) => (i.id === id ? { ...i, status: 'pendente', erro: null } : i));
    gravarFila(fila);
    return fila;
}

export function limparErrosFila(empresaId = null) {
    const fila = lerFilaBruta().filter((i) => {
        if (empresaId && i.empresaId && i.empresaId !== empresaId) return true;
        return i.status !== 'erro';
    });
    gravarFila(fila);
    return fila;
}

export function limparFila(empresaId = null) {
    if (!empresaId) {
        gravarFila([]);
        return;
    }
    const restante = lerFilaBruta().filter((i) => i.empresaId && i.empresaId !== empresaId);
    gravarFila(restante);
}

/**
 * Processa a fila FIFO sem travar toda a fila quando apenas 1 item tem conflito de negócio:
 * - Sucesso: item sai da fila.
 * - Erro de rede (`ehErroDeRede`): interrompe imediatamente mantendo pendentes para a próxima tentativa.
 * - Erro de negócio (ex.: máquina ocupada, O.S. já movida): marca apenas esse item como `erro`
 *   e continua processando os itens seguintes.
 */
export async function drenarFila(executar, { empresaId = null, incluirComErro = false } = {}) {
    const todas = lerFilaBruta();
    if (!todas.length) return { ok: 0, erros: 0, restante: 0, redeCaiu: false };

    const restante = [];
    let ok = 0;
    let erros = 0;
    let redeCaiu = false;

    for (const item of todas) {
        if (empresaId && item.empresaId && item.empresaId !== empresaId) {
            restante.push(item);
            continue;
        }
        if (redeCaiu) {
            restante.push(item);
            continue;
        }
        if (item.status === 'erro' && !incluirComErro) {
            restante.push(item);
            continue;
        }

        try {
            await executar(item);
            ok += 1;
        } catch (err) {
            if (ehErroDeRede(err)) {
                restante.push({ ...item, status: 'pendente' });
                redeCaiu = true;
            } else {
                erros += 1;
                restante.push({
                    ...item,
                    status: 'erro',
                    erro: err?.message || 'Conflito ao sincronizar com o servidor.',
                });
            }
        }
    }

    gravarFila(restante);
    const daEmpresa = empresaId
        ? restante.filter((i) => !i.empresaId || i.empresaId === empresaId)
        : restante;
    return { ok, erros, restante: daEmpresa.length, redeCaiu };
}

export function ouvirOnline(onOnline, onOffline) {
    const up = () => onOnline?.();
    const down = () => onOffline?.();
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
        window.removeEventListener('online', up);
        window.removeEventListener('offline', down);
    };
}
