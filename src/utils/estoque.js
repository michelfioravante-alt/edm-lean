export const UNIDADES_ESTOQUE = [
    { id: 'un', label: 'un' },
    { id: 'rolo', label: 'rolo' },
    { id: 'L', label: 'L' },
    { id: 'kg', label: 'kg' },
    { id: 'm', label: 'm' },
];

export const UNIDADES_DECIMAIS = ['kg', 'm', 'L'];

export const CATEGORIAS_ESTOQUE = {
    INSUMO: 'insumo',
    FERRAMENTA: 'ferramenta',
};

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

export function parseCustoUnitario(valor) {
    if (valor === '' || valor == null) return null;
    const raw = String(valor).trim().replace(',', '.');
    const num = Number(raw);
    if (!Number.isFinite(num) || num <= 0) return null;
    return Math.round(num * 100) / 100;
}

export function custoUnitarioEstoque(item) {
    const num = Number(item?.custo_unitario ?? item?.custoUnitario ?? 0);
    return Number.isFinite(num) && num > 0 ? num : null;
}

/**
 * Se a especificação informar peso/volume por unidade (ex.: "Rolo 5 kg", "Galão 20 L"),
 * calcula o equivalente total informativo (ex.: 4 rolo × 5 kg = "20 kg total").
 */
export function equivalenteEmbalagemTexto(item) {
    const esp = String(item?.especificacao || '').trim();
    if (!esp) return '';
    const saldo = qtdEstoque(item);
    const unItem = unidadeEstoque(item);
    if (saldo <= 0) return '';
    const m = esp.replace(',', '.').match(/(\d+(?:\.\d+)?)\s*(kg|l|m)\b/i);
    if (!m) return '';
    const fator = Number(m[1]);
    const unEmb = m[2].toLowerCase() === 'l' ? 'L' : m[2].toLowerCase();
    if (!Number.isFinite(fator) || fator <= 0 || unEmb === unItem) return '';
    const total = Math.round(saldo * fator * 100) / 100;
    return `${ total.toLocaleString('pt-BR', { maximumFractionDigits: 2 }) } ${unEmb}`;
}

/** Limpa espaços extras preservando a grafia digitada pelo usuário. */
export function limparNomeEstoque(nome) {
    return String(nome || '').trim().replace(/\s+/g, ' ');
}

/** Normaliza texto para comparação (ignora maiúsculas, acentos, tag [DEMO], Ø, vírgula/ponto e espaços extras). */
export function normalizarTextoEstoque(texto) {
    return String(texto || '')
        .replace(/\[demo\]/gi, ' ')
        .replace(/[øØ]/g, ' ')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/,/g, '.')
        .replace(/(\d+(?:\.\d+)?)\s*mm\b/g, '$1')
        .replace(/[^a-z0-9.\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

/** Versão fonética simples para detectar erros comuns de digitação (ex.: Rezina ↔ Resina). */
function chaveFonetica(texto) {
    return normalizarTextoEstoque(texto)
        .replace(/z/g, 's')
        .replace(/ss/g, 's')
        .replace(/ch/g, 'x')
        .replace(/ph/g, 'f')
        .replace(/y/g, 'i')
        .replace(/w/g, 'v')
        .replace(/(.)\1+/g, '$1');
}

const STOPWORDS_INSUMO = new Set(['de', 'do', 'da', 'para', 'com', 'sem', 'edm', 'cnc', 'mm', 'un', 'kg', 'rolo']);

function tokensSignificativos(texto) {
    return chaveFonetica(texto)
        .split(' ')
        .filter((t) => t.length >= 3 && !/^\d/.test(t) && !STOPWORDS_INSUMO.has(t));
}

function extrairNumeros(texto) {
    const m = normalizarTextoEstoque(texto).match(/\d+(?:\.\d+)?/g);
    return m ? m.map((n) => String(Number(n))) : [];
}

function distanciaLevenshtein(a, b) {
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    const prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    const curr = new Array(b.length + 1);
    for (let i = 1; i <= a.length; i += 1) {
        curr[0] = i;
        for (let j = 1; j <= b.length; j += 1) {
            const custo = a[i - 1] === b[j - 1] ? 0 : 1;
            curr[j] = Math.min(
                prev[j] + 1,
                curr[j - 1] + 1,
                prev[j - 1] + custo,
            );
        }
        for (let j = 0; j <= b.length; j += 1) prev[j] = curr[j];
    }
    return prev[b.length];
}

/**
 * Compara o nome digitado contra os itens JÁ CADASTRADOS pela empresa.
 * Pega tanto erro ortográfico (Rezina ↔ Resina) quanto variações do mesmo item+medida
 * (ex.: "Fio 0.25" ↔ "Fio Latão Ø0.25mm"), sem confundir medidas distintas (0.20 vs 0.25).
 */
export function encontrarItensSemelhantes(nomeDigitado, setor, itens = [], ignorarId = null) {
    const norm = normalizarTextoEstoque(nomeDigitado);
    if (!norm || norm.length < 2) return { exato: null, parecidos: [] };

    const fon = chaveFonetica(nomeDigitado);
    const numsDigitados = extrairNumeros(nomeDigitado);
    const toksDigitados = tokensSignificativos(nomeDigitado);
    const setorAlvo = setor || 'TODOS';

    let exato = null;
    const candidatos = [];

    for (const item of itens || []) {
        if (!item || (ignorarId && item.id === ignorarId)) continue;
        const itemNorm = normalizarTextoEstoque(item.nome);
        if (!itemNorm) continue;

        const mesmoSetor = (item.setor || 'TODOS') === setorAlvo;

        if (itemNorm === norm && mesmoSetor) {
            exato = item;
            continue;
        }

        const itemNums = extrairNumeros(item.nome);
        const numerosIguais = numsDigitados.length > 0
            && itemNums.length > 0
            && numsDigitados.join('|') === itemNums.join('|');
        const numerosConflitam = numsDigitados.length > 0
            && itemNums.length > 0
            && !numerosIguais;
        if (numerosConflitam) continue;

        const itemFon = chaveFonetica(item.nome);
        const itemToks = tokensSignificativos(item.nome);
        const distNorm = distanciaLevenshtein(norm, itemNorm);
        const distFon = distanciaLevenshtein(fon, itemFon);
        const limiar = Math.max(norm.length, itemNorm.length) >= 7 ? 2 : 1;

        const ehFoneticoIgual = fon.length >= 3 && fon === itemFon;
        const mesmaBase = toksDigitados.length > 0
            && itemToks.length > 0
            && (toksDigitados[0] === itemToks[0] || distanciaLevenshtein(toksDigitados[0], itemToks[0]) <= 1);
        const mesmoTipoEMedida = numerosIguais && mesmaBase;

        // No mesmo setor: grafia foneticamente igual (Rezina ↔ Resina) ou mesmo tipo + mesma medida (Fio 0.25 ↔ Fio Latão Ø0.25mm)
        // bloqueia cadastro duplicado direto na origem.
        if (mesmoSetor && (ehFoneticoIgual || mesmoTipoEMedida)) {
            if (!exato) exato = item;
            continue;
        }

        const ehTypo = norm.length >= 3 && (distNorm <= limiar || distFon <= 1);
        const ehContido = norm.length >= 3 && (itemNorm.includes(norm) || norm.includes(itemNorm));
        const palavraMuitoParecida = numsDigitados.length === 0
            && itemNums.length === 0
            && toksDigitados.some((pd) => itemToks.some((pi) => pd === pi || distanciaLevenshtein(pd, pi) <= 1));

        if (itemNorm === norm || ehFoneticoIgual || mesmoTipoEMedida || ehTypo || ehContido || palavraMuitoParecida) {
            const score = (mesmoSetor ? 0 : 10)
                + (itemNorm === norm ? 0 : ehFoneticoIgual ? 1 : mesmoTipoEMedida ? 1.5 : ehTypo ? 2 : ehContido ? 3 : 4)
                + Math.min(distFon, 5) * 0.1;
            candidatos.push({ item, score });
        }
    }

    candidatos.sort((a, b) => a.score - b.score);

    return {
        exato,
        parecidos: candidatos.slice(0, 4).map((c) => c.item),
    };
}

/**
 * Detecta pares de insumos já cadastrados no mesmo setor que parecem ser o mesmo item
 * duplicado (especialmente quando cadastrados em unidades diferentes, ex.: Fio 0.25 em kg e em rolo).
 */
export function detectarConflitosInsumos(insumos = []) {
    const conflitos = [];
    const lista = insumos || [];
    for (let i = 0; i < lista.length; i += 1) {
        for (let j = i + 1; j < lista.length; j += 1) {
            const a = lista[i];
            const b = lista[j];
            if ((a.setor || 'TODOS') !== (b.setor || 'TODOS')) continue;
            const toksA = tokensSignificativos(a.nome);
            const toksB = tokensSignificativos(b.nome);
            if (!toksA.length || !toksB.length) continue;
            // Mesmo substantivo principal (1ª palavra) + mesma medida (ou ambos sem medida e muito parecidos)
            const mesmaBase = toksA[0] === toksB[0] || distanciaLevenshtein(toksA[0], toksB[0]) <= 1;
            if (!mesmaBase) continue;
            const numsA = extrairNumeros(a.nome);
            const numsB = extrairNumeros(b.nome);
            const mesmaMedida = (numsA.length > 0 && numsA.join('|') === numsB.join('|'))
                || (numsA.length === 0 && numsB.length === 0 && chaveFonetica(a.nome) === chaveFonetica(b.nome));
            if (mesmaMedida) {
                conflitos.push({
                    a,
                    b,
                    unidadesDiferentes: unidadeEstoque(a) !== unidadeEstoque(b),
                });
            }
        }
    }
    return conflitos;
}

/** Rótulos limpos para setores de insumos (sem misturar fresas/brocas). */
export const CATALOGO_SETORES_INSUMO = {
    EDM_FIO: { id: 'EDM_FIO', label: 'Eletroerosão a Fio', curto: 'EDM Fio' },
    CNC: { id: 'CNC', label: 'Centro CNC', curto: 'CNC' },
    CONVENCIONAL: { id: 'CONVENCIONAL', label: 'Máquinas Convencionais', curto: 'Máq. Convencionais' },
    TORNO: { id: 'TORNO', label: 'Torno CNC', curto: 'Torno' },
    LASER: { id: 'LASER', label: 'Laser', curto: 'Laser' },
    TODOS: { id: 'TODOS', label: 'Todos os setores', curto: 'Todos os setores' },
};

const ORDEM_SETORES = ['EDM_FIO', 'CNC', 'CONVENCIONAL', 'TORNO', 'LASER', 'TODOS'];

/** Mantido para compatibilidade com outras telas (Ferramental, Home, etc.). */
export const SETORES_ESTOQUE = [
    CATALOGO_SETORES_INSUMO.EDM_FIO,
    CATALOGO_SETORES_INSUMO.CNC,
    CATALOGO_SETORES_INSUMO.CONVENCIONAL,
    CATALOGO_SETORES_INSUMO.TORNO,
    CATALOGO_SETORES_INSUMO.TODOS,
];

export function labelSetorEstoque(setor) {
    const id = setor || 'TODOS';
    return CATALOGO_SETORES_INSUMO[id]?.curto || id;
}

export function labelSetorCompleto(setor) {
    const id = setor || 'TODOS';
    return CATALOGO_SETORES_INSUMO[id]?.label || id;
}

/**
 * Gera a lista de setores disponíveis para cadastro/filtro de INSUMOS
 * com base apenas nas máquinas realmente cadastradas pela empresa
 * (+ setores de insumos já existentes, para não esconder nada).
 */
export function opcoesSetorInsumo(maquinas = [], itensInsumo = []) {
    const encontrados = new Set();

    (maquinas || []).forEach((m) => {
        const s = m?.setor || m?.tipo;
        if (s && s !== 'EXTERNO' && s !== 'TODOS') encontrados.add(s);
    });

    (itensInsumo || []).forEach((i) => {
        const s = i?.setor;
        if (s && s !== 'EXTERNO' && s !== 'TODOS') encontrados.add(s);
    });

    if (encontrados.size === 0) {
        encontrados.add('EDM_FIO');
        encontrados.add('CNC');
    }

    const ordenados = Array.from(encontrados).sort((a, b) => {
        const ia = ORDEM_SETORES.indexOf(a);
        const ib = ORDEM_SETORES.indexOf(b);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });

    const lista = ordenados.map((id) => CATALOGO_SETORES_INSUMO[id] || { id, label: id, curto: id });
    lista.push(CATALOGO_SETORES_INSUMO.TODOS);
    return lista;
}

export function placeholderInsumoPorSetor(setor) {
    if (setor === 'EDM_FIO') return 'Ex: Fio Latão 0.25mm, Resina, Filtro';
    if (setor === 'CNC') return 'Ex: Óleo solúvel, Óleo de barramento';
    if (setor === 'CONVENCIONAL' || setor === 'TORNO') return 'Ex: Óleo de corte, Fluido refrigerante';
    if (setor === 'LASER') return 'Ex: Lente de proteção, Bico';
    return 'Ex: Óleo de barramento, Estopa';
}

export function placeholderEspecificacaoInsumo(setor, unidade) {
    if (setor === 'EDM_FIO' && unidade === 'rolo') return 'Opcional · Ex: Rolo 5 kg ou Rolo 8 kg';
    if (unidade === 'un') return 'Opcional · Ex: Galão 20 L, Saco 25 kg ou código do filtro';
    return 'Opcional · Ex: Marca, embalagem ou código interno';
}

export function unidadeSugeridaInsumo(setor) {
    if (setor === 'EDM_FIO') return 'rolo';
    if (setor === 'CNC' || setor === 'TODOS') return 'L';
    return 'un';
}

export function ehFerramentaEstoque(item) {
    return item?.categoria === CATEGORIAS_ESTOQUE.FERRAMENTA;
}

export function ehInsumoEstoque(item) {
    return !ehFerramentaEstoque(item);
}

export function filtrarApenasInsumos(itens) {
    return (itens || []).filter(ehInsumoEstoque);
}

export function filtrarApenasFerramentas(itens) {
    return (itens || []).filter(ehFerramentaEstoque);
}

/** Filtra apenas insumos compatíveis com o setor de uma máquina (setor dela ou Geral). */
export function filtrarInsumosParaMaquina(itens, setorMaquina) {
    const insumos = filtrarApenasInsumos(itens);
    if (!setorMaquina || setorMaquina === 'TODOS') return insumos;
    return insumos.filter((i) => {
        const s = i.setor || 'TODOS';
        return s === setorMaquina || s === 'TODOS';
    });
}

export function chaveSku(nome, setor, categoria = CATEGORIAS_ESTOQUE.INSUMO) {
    return `${normalizarTextoEstoque(nome)}|${setor || 'TODOS'}|${categoria || CATEGORIAS_ESTOQUE.INSUMO}`;
}

/** Setores cuja peça física tem vida útil / magazine (aba Ferramental). EDM fio fica só em Insumos. */
export const SETORES_FERRAMENTAL = ['CNC', 'TORNO', 'CONVENCIONAL'];

export function setorPermiteFerramental(setor) {
    return SETORES_FERRAMENTAL.includes(setor || '');
}

export function estoqueParaFerramental(itens) {
    return (itens || []).filter((i) => {
        if (i?.categoria === CATEGORIAS_ESTOQUE.INSUMO) return false;
        if (i?.categoria === CATEGORIAS_ESTOQUE.FERRAMENTA) return true;
        return setorPermiteFerramental(i?.setor);
    });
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

export function formatarUnidadeEstoque(unidade, quantidade = 1) {
    const un = unidade || 'un';
    if (un === 'rolo') {
        const n = Number(quantidade ?? 0);
        return Math.abs(n) === 1 ? 'rolo' : 'rolos';
    }
    return un;
}

export function precisaPedirEstoque(item) {
    const min = alertaEstoque(item);
    const saldo = qtdEstoque(item);
    // Saldo zerado sempre precisa de reposição, mesmo sem mínimo configurado
    return saldo <= 0 || (min > 0 && saldo <= min);
}

export function normalizarItemEstoque(raw) {
    if (!raw) return raw;
    const quantidade = qtdEstoque(raw);
    const alerta_minimo = alertaEstoque(raw);
    const categoria = raw.categoria === CATEGORIAS_ESTOQUE.FERRAMENTA
        ? CATEGORIAS_ESTOQUE.FERRAMENTA
        : CATEGORIAS_ESTOQUE.INSUMO;
    return {
        ...raw,
        quantidade,
        alerta_minimo,
        unidade: unidadeEstoque(raw),
        setor: raw.setor || 'TODOS',
        categoria,
        especificacao: raw.especificacao || null,
        custo_unitario: parseCustoUnitario(raw.custo_unitario ?? raw.custoUnitario),
        estoque_item_id: raw.estoque_item_id || raw.estoqueItemId || null,
    };
}
