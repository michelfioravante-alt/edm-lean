export const UNIDADES_ESTOQUE = [
    { id: 'un', label: 'un' },
    { id: 'm', label: 'm' },
    { id: 'kg', label: 'kg' },
    { id: 'L', label: 'L' },
    { id: 'rolo', label: 'rolo' },
];

export const UNIDADES_DECIMAIS = ['kg', 'm', 'L'];

export function unidadePermiteDecimal(unidade) {
    return UNIDADES_DECIMAIS.includes(unidade || 'un');
}

export function stepUnidadeEstoque(unidade) {
    return unidadePermiteDecimal(unidade) ? '0.01' : '1';
}

export function parseQtdEstoque(valor, unidade = 'un') {
    const raw = String(valor ?? '').trim().replace(',', '.');
    const num = Number(raw);
    if (!Number.isFinite(num) || num < 0) return 0;
    if (unidadePermiteDecimal(unidade)) {
        return Math.round(num * 1000) / 1000;
    }
    return Math.round(num);
}

export function formatarQtdEstoque(valor, unidade = 'un') {
    const num = Number(valor ?? 0);
    if (!Number.isFinite(num)) return '0';
    if (!unidadePermiteDecimal(unidade) && Number.isInteger(num)) {
        return String(num);
    }
    const rounded = Math.round(num * 1000) / 1000;
    if (Number.isInteger(rounded)) return String(rounded);
    return rounded.toLocaleString('pt-BR', { maximumFractionDigits: 3 });
}

export const SETORES_ESTOQUE = [
    { id: 'TODOS', label: 'Geral / Toda Fábrica (Fluídos, Graxas)', curto: 'Geral' },
    { id: 'CNC', label: 'Usinagem CNC (Fresas, Insertos, Fixação)', curto: 'CNC' },
    { id: 'EDM_FIO', label: 'Eletroerosão a Fio (Fios, Resinas, Filtros)', curto: 'EDM Fio' },
    { id: 'CONVENCIONAL', label: 'Convencional (Brocas, Machos, Fresas HSS)', curto: 'Convencional' },
    { id: 'TORNO', label: 'Torno CNC (Castanhas, Pastilhas, Bedames)', curto: 'Torno' },
];

export function labelSetorEstoque(setor) {
    const found = SETORES_ESTOQUE.find((s) => s.id === (setor || 'TODOS'));
    return found ? found.curto : 'Geral';
}

export function chaveSku(nome, setor) {
    return `${String(nome || '').trim().toLowerCase()}|${setor || 'TODOS'}`;
}

/** Setores cuja peça física tem vida útil / magazine (aba Ferramental). EDM fio fica só no Estoque. */
export const SETORES_FERRAMENTAL = ['CNC', 'TORNO', 'CONVENCIONAL'];

export function setorPermiteFerramental(setor) {
    return SETORES_FERRAMENTAL.includes(setor || '');
}

export function estoqueParaFerramental(itens) {
    return (itens || []).filter((i) => setorPermiteFerramental(i.setor));
}

export function qtdEstoque(item) {
    return Number(item?.quantidade ?? item?.qtd ?? 0);
}

export function alertaEstoque(item) {
    return Number(item?.alerta_minimo ?? item?.alertaMinimo ?? 0);
}

export function unidadeEstoque(item) {
    return item?.unidade || 'un';
}

export function precisaPedirEstoque(item) {
    const min = alertaEstoque(item);
    return min > 0 && qtdEstoque(item) <= min;
}

export function normalizarItemEstoque(raw) {
    if (!raw) return raw;
    const quantidade = qtdEstoque(raw);
    const alerta_minimo = alertaEstoque(raw);
    return {
        ...raw,
        quantidade,
        alerta_minimo,
        unidade: unidadeEstoque(raw),
        setor: raw.setor || 'TODOS',
        estoque_item_id: raw.estoque_item_id || raw.estoqueItemId || null,
    };
}
