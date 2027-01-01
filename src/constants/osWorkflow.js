import { SECTORS } from './sectorConstants';
import { calcularHorasNoExpediente, getTurnosCache, getHoraExtraAteMs } from '../utils/turnosRelogio';

/** Etapas do roteiro: CNC, eletrofio, convencional e externo geram cartão. Laser/retífica/torno/montagem são marcos. */
export const ETAPAS_ROTEIRO = [
    { id: 'CNC', kind: 'kanban', label: 'CNC', geraCartao: true },
    { id: 'EDM_FIO', kind: 'kanban', label: 'Eletrofio', geraCartao: true },
    { id: 'CONVENCIONAL', kind: 'kanban', label: 'Máquinas Convencionais', geraCartao: true },
    { id: 'EXTERNO', kind: 'externo', label: 'Externo', geraCartao: true },
    { id: 'LASER', kind: 'marco', label: 'Laser', geraCartao: false },
    { id: 'RETIFICA', kind: 'marco', label: 'Retífica', geraCartao: false },
    { id: 'TORNO', kind: 'marco', label: 'Torno', geraCartao: false },
    { id: 'MONTAGEM', kind: 'marco', label: 'Montagem', geraCartao: false },
];

export const TIPOS_KANBAN_GESTOR = ETAPAS_ROTEIRO;

export const TIPOS_SERVICO_EXTERNO = [
    { id: 'tratamento', label: 'Tratamento térmico' },
    { id: 'tempera', label: 'Têmpera' },
    { id: 'usinagem', label: 'Usinagem terceira' },
    { id: 'outro', label: 'Outro' },
];

/** Normaliza legado do banco (ex.: tempera) para o id da UI. */
export function normalizarTipoServicoExterno(tipo) {
    const t = String(tipo || '').trim().toLowerCase();
    if (!t) return 'outro';
    if (t === 'tempera' || t === 'têmpera' || t === 'tt') return 'tempera';
    if (t === 'tratamento' || t === 'tratamento_termico' || t === 'tratamento térmico') return 'tratamento';
    if (t === 'usinagem' || t === 'terceiro') return 'usinagem';
    if (TIPOS_SERVICO_EXTERNO.some((x) => x.id === t)) return t;
    return 'outro';
}

export function rotuloTipoServicoExterno(tipo) {
    const raw = String(tipo || '').trim();
    if (!raw) return '—';
    const lower = raw.toLowerCase();
    if (lower === 'outro') return 'Outro';
    if (lower === 'retifica' || lower === 'retífica') return 'Retífica';
    if (lower === 'polimento') return 'Polimento';
    if (lower === 'banho' || lower === 'revestimento') return 'Revestimento';
    const id = normalizarTipoServicoExterno(raw);
    if (id !== 'outro') {
        return TIPOS_SERVICO_EXTERNO.find((t) => t.id === id)?.label || raw;
    }
    return raw.charAt(0).toUpperCase() + raw.slice(1);
}

export function slugEtapaPersonalizada(label) {
    const base = String(label || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '')
        .slice(0, 40);
    return `PX_${base || Date.now().toString(36)}`;
}

export const CONV_MAQ_PREFIX = 'CONV_MAQ:';

export function ehEtapaMaquinaConvencional(id) {
    return typeof id === 'string' && id.startsWith(CONV_MAQ_PREFIX);
}

export function listaEtapasRoteiro(personalizadas = [], maquinas = []) {
    const convMaquinas = (maquinas || [])
        .filter((m) => (m?.setor || m?.tipo) === 'CONVENCIONAL' && m?.nome)
        .map((m) => ({
            id: `${CONV_MAQ_PREFIX}${m.id}`,
            kind: 'kanban',
            setorKanban: 'CONVENCIONAL',
            maquinaId: m.id,
            maquinaNome: m.nome,
            custoHora: Number(m.custo_hora) || 0,
            label: m.nome,
            geraCartao: true,
            convencionalMaquina: true,
        }));

    const ocultas = new Set(
        (personalizadas || []).filter((e) => e?.oculta && e?.id).map((e) => e.id),
    );

    const baseRaw = convMaquinas.length > 0
        ? ETAPAS_ROTEIRO.flatMap((e) => (e.id === 'CONVENCIONAL' ? convMaquinas : [e]))
        : ETAPAS_ROTEIRO;
    const base = baseRaw.filter((e) => !(e.kind === 'marco' && ocultas.has(e.id)));

    const extra = (personalizadas || []).filter((e) => !e?.oculta && e?.id && e?.label).map((e) => ({
        id: e.id,
        kind: e.kind || 'marco',
        label: e.label,
        geraCartao: e.geraCartao === true,
        personalizada: true,
    }));
    return [...base, ...extra];
}

export function defEtapa(setor, personalizadas, maquinas = []) {
    const found = listaEtapasRoteiro(personalizadas, maquinas).find((e) => e.id === setor);
    if (found) return found;
    if (ehEtapaMaquinaConvencional(setor)) {
        return {
            id: setor,
            kind: 'kanban',
            setorKanban: 'CONVENCIONAL',
            label: 'Máquinas Convencionais',
            geraCartao: true,
            convencionalMaquina: true,
        };
    }
    if (typeof setor === 'string' && setor.startsWith('PX_')) {
        return {
            id: setor,
            kind: 'marco',
            label: setor.replace(/^PX_/, '').replace(/_/g, ' '),
            geraCartao: false,
            personalizada: true,
        };
    }
    return { id: setor, kind: 'kanban', label: setor, geraCartao: true };
}

export function geraCartaoEtapa(setor, personalizadas, maquinas = []) {
    return defEtapa(setor, personalizadas, maquinas).geraCartao !== false;
}

export function labelSetor(setor, personalizadas, maquinas = []) {
    return defEtapa(setor, personalizadas, maquinas).label || SECTORS[setor]?.shortLabel || setor || 'CNC';
}

export function montarRoteiro(etapasIds, personalizadas, maquinas = []) {
    return (etapasIds || []).map((setor, i) => {
        const def = defEtapa(setor, personalizadas, maquinas);
        return {
            id: `${def.id}-${i}`,
            setor: def.setorKanban || def.id,
            kind: def.kind,
            label: def.label,
            ...(def.maquinaNome ? { maquina_nome: def.maquinaNome } : {}),
            feito: false,
        };
    });
}

export function statusEhConcluido(os) {
    const s = os?.status || '';
    return s === 'Concluído';
}

export function osEntregue(os) {
    return !!os?.entregue_em;
}

/** Evolução percentual individual de um kanban conforme sua etapa atual. */
export function progressoKanban(os) {
    if (!os) return 0;
    if (statusEhConcluido(os)) return 100;
    if (kanbanEmFila(os)) return 0;
    const s = os.status || '';
    if (s === 'Inspeção') return 85;
    if (s === 'Em Usinagem') return 65;
    if (s === 'Set-up') return 35;
    // Em "A fazer": se já foi programado (ou setor não exige programação CAM), marca 15%
    return kanbanPrecisaProgramar(os) ? 0 : 15;
}

/** Porcentagem completa e contadores por estágio de um molde/agrupamento.
 *  Peças reprovadas (Refugo) ficam registradas mas não inflam o % positivo de conclusão do molde.
 */
export function progressoMolde(kanbans = []) {
    const lista = (kanbans || []).filter((os) => os?.resultado_afericao !== 'Refugo');
    const total = lista.length;
    if (!total) {
        return { total: 0, done: 0, naFila: 0, aFazer: 0, emSetup: 0, emCorte: 0, emInspecao: 0, pct: 0 };
    }
    let done = 0;
    let naFila = 0;
    let aFazer = 0;
    let emSetup = 0;
    let emCorte = 0;
    let emInspecao = 0;
    let somaPct = 0;

    lista.forEach((os) => {
        somaPct += progressoKanban(os);
        if (statusEhConcluido(os)) done += 1;
        else if (kanbanEmFila(os)) naFila += 1;
        else if (os.status === 'Inspeção') emInspecao += 1;
        else if (os.status === 'Em Usinagem') emCorte += 1;
        else if (os.status === 'Set-up') emSetup += 1;
        else aFazer += 1;
    });

    const pct = done === total ? 100 : Math.round(somaPct / total);
    return { total, done, naFila, aFazer, emSetup, emCorte, emInspecao, pct };
}

/** Lista códigos de molde / O.S. agrupada já existentes no quadro (para autocomplete). */
export function listarCodigosMoldeExistentes(kanban) {
    const set = new Set();
    todosKanbans(kanban).forEach((c) => {
        const cod = String(c?.codigo_molde || '').trim().toUpperCase();
        if (cod) set.add(cod);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

export function roteiroDaOs(os, irmaos) {
    const r = os?.roteiro;
    if (Array.isArray(r) && r.length) return r;
    const lista = (irmaos && irmaos.length ? irmaos : (os ? [os] : []));
    return lista.map((k, i) => {
        const setor = k.setor;
        const def = defEtapa(setor);
        return {
            id: k.id || `${setor}-${i}`,
            setor,
            kind: def.kind,
            label: def.label,
            feito: statusEhConcluido(k),
        };
    });
}

export function primeiroPassoAberto(head, kanbans) {
    const passos = roteiroDaOs(head, kanbans);
    for (const p of passos) {
        if (p.kind === 'marco' && !p.feito) return { kind: 'marco', label: p.label };
        const k = (kanbans || []).find((c) => (c.setor) === p.setor && !statusEhConcluido(c));
        if (k) return { kind: p.kind, os: k, label: p.label };
    }
    return null;
}

export function textoRoteiroPassos(passos) {
    return (passos || []).map((p) => p.label || labelSetor(p.setor)).join('  →  ');
}

export function diasEntre(inicio, fim) {
    if (!inicio) return null;
    const a = new Date(inicio).getTime();
    const b = (fim ? new Date(fim) : new Date()).getTime();
    if (Number.isNaN(a) || Number.isNaN(b)) return null;
    return Math.max(0, (b - a) / (1000 * 60 * 60 * 24));
}

export function rankingFornecedoresExternos(kanban) {
    const cards = todosKanbans(kanban).filter((k) => (k.setor) === 'EXTERNO');
    const map = new Map();
    cards.forEach((k) => {
        const nome = k.fornecedor_nome || 'Sem fornecedor';
        if (!map.has(nome)) map.set(nome, { nome, laAgora: 0, ciclos: [] });
        const row = map.get(nome);
        const s = k.status || '';
        if (!statusEhConcluido(k) && s === 'Em Usinagem') row.laAgora += 1;
        const d = diasEntre(k.enviado_em, k.voltou_em);
        if (k.enviado_em && k.voltou_em && d != null) row.ciclos.push(d);
    });
    return [...map.values()].map((r) => ({
        nome: r.nome,
        laAgora: r.laAgora,
        ciclos: r.ciclos.length,
        mediaDias: r.ciclos.length ? r.ciclos.reduce((s, x) => s + x, 0) / r.ciclos.length : null,
    })).sort((a, b) => (a.mediaDias ?? 999) - (b.mediaDias ?? 999));
}

/** Precisa programar enquanto programado !== true (null/legado também bloqueia setup). EXTERNO e CONVENCIONAL não programam CAM. */
export function kanbanPrecisaProgramar(os) {
    if (!os) return false;
    if (os.setor === 'EXTERNO' || os.setor === 'CONVENCIONAL') return false;
    return os.programado !== true;
}

/** Peça importada ainda na fila do molde (aba Moldes): só entra no quadro do setor quando o gestor libera. */
export function kanbanEmFila(os) {
    return os?.em_fila === true;
}

export function custoHoraDoSetor(setor, config = {}) {
    if (setor === 'EXTERNO') return 0;
    const parse = (v) => {
        if (v === '' || v == null) return 0;
        const n = Number(v);
        return Number.isFinite(n) && n > 0 ? n : 0;
    };
    if (setor === 'CNC') return parse(config.custoHoraCnc);
    if (setor === 'EDM_FIO') return parse(config.custoHoraEdm);
    return parse(config.custoHoraMaquina);
}

function faseAtivaDaOs(os) {
    const s = os?.status || '';
    if (s === 'Set-up') return { fase: 'setup', ts: os?.timestamp_entrada_setup };
    if (s === 'Em Usinagem') return { fase: 'emCorte', ts: os?.timestamp_entrada_emcorte };
    if (s === 'Inspeção') return { fase: 'afericao', ts: os?.timestamp_entrada_afericao };
    return null;
}

/** Horas correndo ao vivo na fase ativa da O.S. (respeitando turnos, exceto corte noturno / hora extra, e descontando pausas). */
export function horasFaseAoVivo(os, agoraMs = Date.now()) {
    const ativa = faseAtivaDaOs(os);
    if (!ativa?.ts) return { fase: null, horas: 0 };
    const inicioMs = new Date(ativa.ts).getTime();
    if (Number.isNaN(inicioMs)) return { fase: ativa.fase, horas: 0 };
    const fimMs = os?.is_pausado && os?.data_pausa
        ? Math.min(agoraMs, new Date(os.data_pausa).getTime() || agoraMs)
        : agoraMs;
    const brutoH = calcularHorasNoExpediente(inicioMs, fimMs, getTurnosCache(), {
        corteNoturno: !!os?.corte_noturno,
        horaExtraAteMs: getHoraExtraAteMs(fimMs),
    });
    const pausasFaseH = (os?.historico_pausas || []).reduce((acc, p) => {
        if (p?.fase && p.fase !== ativa.fase) return acc;
        const pi = p?.inicio ? new Date(p.inicio).getTime() : NaN;
        const pf = p?.fim ? new Date(p.fim).getTime() : NaN;
        if (Number.isNaN(pi) || Number.isNaN(pf) || pf <= inicioMs || pi >= fimMs) return acc;
        const overlap = Math.max(0, Math.min(pf, fimMs) - Math.max(pi, inicioMs));
        return acc + overlap / (1000 * 60 * 60);
    }, 0);
    return { fase: ativa.fase, horas: Math.max(0, brutoH - pausasFaseH) };
}

export function horasKanban(os, { incluirAoVivo = false, agoraMs = Date.now() } = {}) {
    const fases = os?.tempos_fases || {};
    let setupReal = Number(fases.setup) || 0;
    let corteReal = Number(fases.emCorte) || 0;
    let afericaoReal = Number(fases.afericao) || 0;
    if (incluirAoVivo && !statusEhConcluido(os)) {
        const vivo = horasFaseAoVivo(os, agoraMs);
        if (vivo.fase === 'setup') setupReal += vivo.horas;
        else if (vivo.fase === 'emCorte') corteReal += vivo.horas;
        else if (vivo.fase === 'afericao') afericaoReal += vivo.horas;
    }
    const reais = setupReal + corteReal + afericaoReal;
    const setupEst = (Number(os?.tempo_estimado_setup_horas) || 0)
        + (Number(os?.tempo_estimado_setup_minutos) || 0) / 60;
    const corteEst = (Number(os?.tempo_estimado_corte_horas) || 0)
        + (Number(os?.tempo_estimado_corte_minutos) || 0) / 60;
    const estimadas = setupEst + corteEst;
    const baseReal = setupReal + corteReal;
    const eficienciaCam = (estimadas > 0 && baseReal > 0) ? (estimadas / baseReal) * 100 : null;
    return { reais, estimadas, setupEst, corteEst, setupReal, corteReal, afericaoReal, eficienciaCam };
}

export function custoHoraKanban(os, config) {
    const setor = os?.setor;
    if (setor === 'EXTERNO') {
        const custoExt = Number(os?.custo_externo) || 0;
        return {
            rate: 0,
            horas: 0,
            custo: custoExt,
            reais: 0,
            estimadas: 0,
            origem: custoExt > 0 ? 'externo' : 'zerado',
        };
    }
    let rate = 0;
    if (os?.maquina_nome && Array.isArray(config?.maquinas)) {
        const maq = config.maquinas.find((m) => m.nome === os.maquina_nome);
        const proprio = Number(maq?.custo_hora);
        if (Number.isFinite(proprio) && proprio > 0) rate = proprio;
    }
    const { reais, estimadas } = horasKanban(os, { incluirAoVivo: true });
    const horas = reais > 0 ? reais : estimadas;
    const origem = reais > 0 ? 'real' : (estimadas > 0 ? 'previsto' : 'zerado');
    return { rate, horas, custo: horas * rate, reais, estimadas, origem };
}

export function listarKanbansDoGrupo(kanban, os) {
    const grupo = os?.os_grupo_id;
    if (!grupo) return os ? [os] : [];
    const all = [];
    Object.values(kanban || {}).forEach((col) => {
        (col || []).forEach((card) => {
            if ((card.os_grupo_id) === grupo) all.push(card);
        });
    });
    return all.sort((a, b) => (a.roteiro_ordem || 0) - (b.roteiro_ordem || 0));
}

/** Retorna a etapa anterior ainda aberta de uma O.S. multi-etapa (onde a peça física está agora). */
export function etapaAnteriorPendente(kanban, os) {
    if (!os?.os_grupo_id) return null;
    const ordemAtual = Number(os.roteiro_ordem) || 0;
    if (ordemAtual <= 1) return null;
    const irmaos = listarKanbansDoGrupo(kanban, os);
    const anterior = irmaos.find(
        (k) => k.id !== os.id && (Number(k.roteiro_ordem) || 0) < ordemAtual && !statusEhConcluido(k)
    );
    if (!anterior) return null;
    const statusLabel = anterior.setor === 'EXTERNO'
        ? labelStatusExterno(anterior)
        : (kanbanEmFila(anterior) ? 'Na fila do molde' : (anterior.status || 'A fazer'));
    return {
        os: anterior,
        setorLabel: labelSetor(anterior.setor),
        statusLabel,
        maquina: anterior.maquina_nome || null,
        operador: anterior.operador_atual || null,
        isPausado: !!anterior.is_pausado,
    };
}

export function novoGrupoId() {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
    return `grp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function todosKanbans(kanban) {
    return Object.values(kanban || {}).flatMap((col) => col || []);
}

export function colKeyDoKanban(kanban, osId) {
    for (const key of Object.keys(kanban || {})) {
        if ((kanban[key] || []).some((c) => c.id === osId)) return key;
    }
    return null;
}

export function labelStatusExterno(os) {
    const colish = os?.status || '';
    if (colish === 'Concluído') return 'Voltou';
    if (colish === 'Inspeção') return 'Retorno / inspeção';
    if (colish === 'Em Usinagem') return 'No terceiro';
    if (colish === 'Set-up') return 'Separação';
    return 'A enviar';
}

export function prazoOs(os) {
    return os?.prazo_entrega || '';
}

export function atrasadaOs(os) {
    const prazo = prazoOs(os);
    if (!prazo || statusEhConcluido(os)) return false;
    const safe = prazo.includes('T') ? prazo : `${prazo}T12:00:00`;
    const d = new Date(safe);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return d.getTime() < today.getTime();
}

export function venceHojeOs(os) {
    const prazo = prazoOs(os);
    if (!prazo || statusEhConcluido(os)) return false;
    const safe = prazo.includes('T') ? prazo : `${prazo}T12:00:00`;
    const d = new Date(safe);
    if (Number.isNaN(d.getTime())) return false;
    const today = new Date();
    return d.getFullYear() === today.getFullYear()
        && d.getMonth() === today.getMonth()
        && d.getDate() === today.getDate();
}

export function agruparCarteira(kanban, config = {}) {
    const cards = todosKanbans(kanban);
    const groups = new Map();
    cards.forEach((c) => {
        const codMolde = String(c.codigo_molde || '').trim().toUpperCase();
        const gid = codMolde ? `molde::${codMolde}` : (c.os_grupo_id || c.id);
        if (!groups.has(gid)) groups.set(gid, []);
        groups.get(gid).push(c);
    });

    return [...groups.entries()].map(([grupoId, kanbans]) => {
        kanbans.sort((a, b) => (a.roteiro_ordem || 0) - (b.roteiro_ordem || 0));
        const head = kanbans.find((k) => k.codigo_molde) || kanbans[0];
        // Molde = tem código de ferramenta/molde ou Nº O.S. agrupadora.
        const isMolde = !!(head.codigo_molde && String(head.codigo_molde).trim());
        const abertos = kanbans.filter((k) => !statusEhConcluido(k));
        const gargalo = abertos[0] || null;
        const custos = kanbans.map((k) => custoHoraKanban(k, config));
        const custoHora = custos.reduce((s, x) => s + x.custo, 0);
        const orcado = Number(head.valor_orcado);
        const externos = kanbans.filter((k) => (k.setor) === 'EXTERNO');
        const emTerceiro = externos.some((k) => {
            const s = k.status || '';
            return s === 'Em Usinagem';
        });
        const aProgramar = kanbans.some(kanbanPrecisaProgramar);
        const prontasNaoEntregues = kanbans.some((k) => statusEhConcluido(k) && !osEntregue(k));
        const pecaPronta = prontasNaoEntregues && abertos.length > 0;
        const tudoPronto = abertos.length === 0;
        const entregue = kanbans.length > 0 && tudoPronto && kanbans.every(osEntregue);
        const progresso = progressoMolde(kanbans);

        return {
            grupoId,
            head,
            kanbans,
            isMolde,
            progresso,
            titulo: isMolde
                ? (head.codigo_molde || head.codigo_peca)
                : (head.codigo_peca),
            cliente: head.cliente,
            prazo: prazoOs(head),
            atrasada: atrasadaOs(head) || abertos.some(atrasadaOs),
            gargalo,
            passoAberto: primeiroPassoAberto(head, kanbans),
            custoHora,
            orcado: Number.isFinite(orcado) ? orcado : null,
            emTerceiro,
            aProgramar,
            pecaPronta,
            tudoPronto,
            entregue,
            prontoParaRetirada: prontasNaoEntregues,
            externos,
        };
    }).sort((a, b) => {
        if (a.entregue !== b.entregue) return a.entregue ? 1 : -1;
        if (a.atrasada !== b.atrasada) return a.atrasada ? -1 : 1;
        if (a.tudoPronto !== b.tudoPronto) return a.tudoPronto ? 1 : -1;
        return 0;
    });
}
