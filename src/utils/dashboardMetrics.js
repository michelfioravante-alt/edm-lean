import {
    agruparCarteira,
    atrasadaOs,
    custoHoraKanban,
    horasKanban,
    progressoMolde,
    rankingFornecedoresExternos,
    venceHojeOs,
} from '../constants/osWorkflow';

export function setorDaOs(os) {
    return os?.setor || 'CNC';
}

export function dataConclusao(os) {
    const raw = os?.timestamp_entrada_concluido || os?.created_at;
    const d = raw ? new Date(raw) : null;
    return d && !Number.isNaN(d.getTime()) ? d : null;
}

export function noPeriodo(data, periodo) {
    if (!data) return false;
    const now = new Date();
    if (periodo === 'hoje') return data.toDateString() === now.toDateString();
    if (periodo === 'semana') {
        const diff = Math.abs(now.getTime() - data.getTime());
        return diff / (1000 * 60 * 60 * 24) <= 7;
    }
    if (periodo === '30d') {
        const diff = Math.abs(now.getTime() - data.getTime());
        return diff / (1000 * 60 * 60 * 24) <= 30;
    }
    if (periodo === 'mes') return data.getFullYear() === now.getFullYear() && data.getMonth() === now.getMonth();
    if (/^\d{4}-\d{2}$/.test(periodo)) {
        const [y, m] = periodo.split('-').map(Number);
        return data.getFullYear() === y && data.getMonth() === m - 1;
    }
    return true;
}

export function noTurno(data, turnoId, turnos) {
    if (!turnoId || turnoId === 'todos' || !data || !turnos?.length) return true;
    const t = turnos.find((x) => x.id === turnoId);
    if (!t?.inicio || !t?.fim) return true;
    const val = data.getHours() * 60 + data.getMinutes();
    const [sh, sm] = String(t.inicio).split(':').map(Number);
    const [eh, em] = String(t.fim).split(':').map(Number);
    const start = sh * 60 + (sm || 0);
    const end = eh * 60 + (em || 0);
    return start < end ? val >= start && val < end : val >= start || val < end;
}

export function resultadoAfericao(os) {
    return os?.resultado_afericao || '';
}

export function ehAprovada(os) {
    return resultadoAfericao(os) === 'Aprovada';
}

/** Percentual para UI/export — sem dado vira traço, não 100%. */
export function fmtPct(valor, casas = 1) {
    if (valor == null || !Number.isFinite(Number(valor))) return '—';
    return `${Number(valor).toFixed(casas)}%`;
}

export function ehRefugo(os) {
    return resultadoAfericao(os) === 'Refugo';
}

export function ehPausaFimExpediente(motivo) {
    return /^(fim de (expediente|turno)|intervalo)$/i.test(String(motivo || '').trim());
}

export function horasPausaOs(os, agoraMs = Date.now()) {
    const hist = os?.historico_pausas || [];
    let h = hist.reduce((s, p) => {
        if (ehPausaFimExpediente(p?.motivo)) return s;
        return s + Math.max(0, Number(p.duracaoHoras ?? p.duracao_horas) || 0);
    }, 0);
    if (os?.is_pausado && !ehPausaFimExpediente(os?.motivo_pausa)) {
        const t = new Date(os.data_pausa).getTime();
        if (!Number.isNaN(t)) h += Math.max(0, (agoraMs - t) / (1000 * 60 * 60));
    }
    return h;
}

export function filtrarConcluidas(lista, { setor, periodo, turno, turnos }) {
    return (lista || []).filter((os) => {
        if (setor && setor !== 'TODOS' && setorDaOs(os) !== setor) return false;
        const d = dataConclusao(os) || new Date();
        return noPeriodo(d, periodo) && noTurno(d, turno, turnos);
    });
}

export function filtrarAtivas(kanban, setor) {
    const raw = [
        ...(kanban.aFazer || []),
        ...(kanban.setup || []),
        ...(kanban.emCorte || []),
        ...(kanban.afericao || []),
    ];
    if (!setor || setor === 'TODOS') return raw;
    return raw.filter((os) => setorDaOs(os) === setor);
}

export function pipelineWip(kanban, setor) {
    const cols = [
        { key: 'aFazer', label: 'Fila' },
        { key: 'setup', label: 'Set-up' },
        { key: 'emCorte', label: 'Máquina' },
        { key: 'afericao', label: 'Inspeção' },
    ];
    return cols.map((c) => {
        const list = kanban[c.key] || [];
        const n = setor && setor !== 'TODOS' ? list.filter((os) => setorDaOs(os) === setor).length : list.length;
        return { ...c, n };
    });
}

function fimDoDiaPrazo(prazoRaw) {
    if (!prazoRaw) return null;
    const s = String(prazoRaw).trim();
    const d = /^\d{4}-\d{2}-\d{2}$/.test(s)
        ? new Date(`${s}T23:59:59.999`)
        : new Date(s);
    if (Number.isNaN(d.getTime())) return null;
    if (!/T\d{2}:/.test(s)) d.setHours(23, 59, 59, 999);
    return d;
}

export function agregarKpis(concluidas, ativas, config) {
    let planH = 0;
    let realCamH = 0;
    let valorCorte = 0;
    let valorTrabalho = 0;
    let valorRefugo = 0;
    let valorPausa = 0;
    let horasMaquina = 0;
    let horasCorteAprovado = 0;
    let horasPausa = 0;
    let horasRefugo = 0;
    let horasRetrabalho = 0;
    let orcado = 0;
    let custoMaquina = 0;
    let custoDasOrcadas = 0;
    let osComOrcadoN = 0;
    let osSemOrcadoN = 0;
    let noPrazoN = 0;
    let atrasadasConcluidasN = 0;
    let retrabalhoN = 0;
    let custoRetrabalho = 0;
    let pecasConcluidas = 0;

    // Acumuladores de composição do Lead Time
    let sumFila = 0;
    let sumSetup = 0;
    let sumCorte = 0;
    let sumInspecao = 0;
    let sumPausa = 0;
    let leadCount = 0;

    const evolucaoMapa = new Map();
    const camSeries = [];

    const concluidasOrd = [...(concluidas || [])].sort((a, b) => {
        const ta = dataConclusao(a)?.getTime() || 0;
        const tb = dataConclusao(b)?.getTime() || 0;
        return ta - tb;
    });

    concluidasOrd.forEach((os) => {
        const h = horasKanban(os);
        const $ = custoHoraKanban(os, config);
        const realCam = h.setupReal + h.corteReal;
        const pausaH = horasPausaOs(os);
        const qtd = Math.max(1, Number(os.quantidade) || 1);
        pecasConcluidas += qtd;

        // Eficiência: compara tempo previsto vs real de máquina em todos os setores internos (exclui Externo)
        // Só entra no cálculo agregado quando a O.S. tem AMBOS (previsto > 0 e real > 0), evitando distorcer o %
        const sOs = setorDaOs(os);
        if (sOs !== 'EXTERNO') {
            if (h.estimadas > 0 && realCam > 0) {
                planH += h.estimadas;
                realCamH += realCam;
            }
            if (h.estimadas > 0 || realCam > 0) {
                camSeries.push({
                    label: os.codigo_peca || String(os.id).slice(-4),
                    cam: Number(h.estimadas.toFixed(2)),
                    real: Number(realCam.toFixed(2)),
                    eficiencia: h.eficienciaCam,
                });
            }
        }

        custoMaquina += $.custo;
        horasMaquina += h.reais;
        const vo = Number(os.valor_orcado);
        if (Number.isFinite(vo) && vo > 0) {
            orcado += vo;
            custoDasOrcadas += $.custo;
            osComOrcadoN += 1;
        } else {
            osSemOrcadoN += 1;
        }

        valorPausa += pausaH * $.rate;
        horasPausa += pausaH;

        if (os.is_retrabalho) {
            retrabalhoN += 1;
            custoRetrabalho += $.custo;
            horasRetrabalho += h.reais;
        }

        if (ehAprovada(os)) {
            valorCorte += h.corteReal * $.rate;
            valorTrabalho += realCam * $.rate;
            horasCorteAprovado += h.corteReal;
        } else if (ehRefugo(os)) {
            valorRefugo += realCam * $.rate;
            horasRefugo += realCam;
        } else {
            valorTrabalho += realCam * $.rate;
        }

        // OTD (no prazo vs atrasada)
        const dtFim = dataConclusao(os);
        const dtPrazo = fimDoDiaPrazo(os.prazo_entrega);
        if (dtFim && dtPrazo) {
            if (dtFim.getTime() <= dtPrazo.getTime()) noPrazoN += 1;
            else atrasadasConcluidasN += 1;
        }

        // Composição do Lead Time
        if (os.created_at && os.timestamp_entrada_concluido) {
            const totalHrs = (new Date(os.timestamp_entrada_concluido) - new Date(os.created_at)) / 3600000;
            if (Number.isFinite(totalHrs) && totalHrs >= 0) {
                const execTotal = h.setupReal + h.corteReal + h.afericaoReal + pausaH;
                const filaH = Math.max(0, totalHrs - execTotal);
                sumFila += filaH;
                sumSetup += h.setupReal;
                sumCorte += h.corteReal;
                sumInspecao += h.afericaoReal;
                sumPausa += pausaH;
                leadCount += 1;
            }
        }

        // Evolução diária (agrupada por data — escala para centenas de O.S. sem poluir o eixo)
        if (dtFim) {
            const chave = `${dtFim.getFullYear()}-${String(dtFim.getMonth() + 1).padStart(2, '0')}-${String(dtFim.getDate()).padStart(2, '0')}`;
            const label = `${String(dtFim.getDate()).padStart(2, '0')}/${String(dtFim.getMonth() + 1).padStart(2, '0')}`;
            const prev = evolucaoMapa.get(chave) || { chave, label, os: 0, pecas: 0, horas: 0, previsto: 0, prevEf: 0, realEf: 0 };
            prev.os += 1;
            prev.pecas += qtd;
            prev.horas += realCam;
            if (sOs !== 'EXTERNO') {
                prev.previsto += h.estimadas;
                if (h.estimadas > 0 && realCam > 0) {
                    prev.prevEf += h.estimadas;
                    prev.realEf += realCam;
                }
            }
            evolucaoMapa.set(chave, prev);
        }
    });

    ativas.forEach((os) => {
        const $ = custoHoraKanban(os, config);
        const ph = horasPausaOs(os);
        valorPausa += ph * $.rate;
        horasPausa += ph;
    });

    const aprovadas = concluidas.filter(ehAprovada).length;
    const refugoN = concluidas.filter(ehRefugo).length;
    const aferidas = concluidas.filter((o) => resultadoAfericao(o)).length;
    const fpy = aferidas > 0 ? (aprovadas / aferidas) * 100 : null;
    const oee = planH > 0 && realCamH > 0 ? Math.min((planH / realCamH) * 100, 999) : null;
    const comPrazoN = noPrazoN + atrasadasConcluidasN;
    const otd = comPrazoN > 0 ? (noPrazoN / comPrazoN) * 100 : null;
    const taxaRetrabalho = concluidas.length > 0 ? (retrabalhoN / concluidas.length) * 100 : null;

    const leads = concluidas.map((os) => {
        const ini = os.created_at;
        const fim = os.timestamp_entrada_concluido;
        if (!ini || !fim) return null;
        const hrs = (new Date(fim) - new Date(ini)) / (1000 * 60 * 60);
        return Number.isFinite(hrs) && hrs >= 0 ? hrs : null;
    }).filter((x) => x != null);
    const leadMedio = leads.length ? leads.reduce((a, b) => a + b, 0) / leads.length : 0;

    const composicaoLead = leadCount > 0 ? {
        amostras: leadCount,
        fila: Number((sumFila / leadCount).toFixed(2)),
        setup: Number((sumSetup / leadCount).toFixed(2)),
        corte: Number((sumCorte / leadCount).toFixed(2)),
        inspecao: Number((sumInspecao / leadCount).toFixed(2)),
        pausa: Number((sumPausa / leadCount).toFixed(2)),
    } : null;

    const evolucaoSerie = Array.from(evolucaoMapa.values())
        .sort((a, b) => a.chave.localeCompare(b.chave))
        .slice(-14)
        .map((r) => ({
            chave: r.chave,
            label: r.label,
            os: r.os,
            pecas: r.pecas,
            horas: Number(r.horas.toFixed(2)),
            previsto: Number(r.previsto.toFixed(2)),
            eficiencia: r.prevEf > 0 && r.realEf > 0 ? Math.min((r.prevEf / r.realEf) * 100, 999) : null,
        }));

    return {
        planH,
        realCamH,
        oee,
        fpy,
        aprovadasN: aprovadas,
        refugoN,
        otd,
        noPrazoN,
        atrasadasConcluidasN,
        retrabalhoN,
        taxaRetrabalho,
        custoRetrabalho,
        horasRetrabalho,
        horasMaquina,
        horasCorteAprovado,
        horasPausa,
        horasRefugo,
        valorCorte,
        valorTrabalho,
        valorRefugo,
        valorPausa,
        orcado,
        custoMaquina,
        custoDasOrcadas,
        osComOrcadoN,
        osSemOrcadoN,
        margem: osComOrcadoN > 0 ? orcado - custoDasOrcadas : 0,
        leadMedio,
        composicaoLead,
        evolucaoSerie,
        camSeries: camSeries.slice(-12),
        atrasadas: ativas.filter(atrasadaOs).length,
        wip: ativas.length,
        concluidasN: concluidas.length,
        pecasConcluidas,
    };
}

export function metricasPorSetor(concluidas, config) {
    return ['CNC', 'EDM_FIO', 'CONVENCIONAL', 'EXTERNO'].map((id) => {
        const lista = concluidas.filter((o) => setorDaOs(o) === id);
        return { id, ...agregarKpis(lista, [], config) };
    });
}

export function rankingFornecedoresDash(concluidas = [], ativas = []) {
    return rankingFornecedoresExternos({
        concluido: concluidas,
        aFazer: ativas.filter((o) => o.status === 'A fazer'),
        setup: ativas.filter((o) => o.status === 'Set-up'),
        emCorte: ativas.filter((o) => o.status === 'Em Usinagem'),
        afericao: ativas.filter((o) => o.status === 'Inspeção'),
    });
}

export function saudeMoldesAtivos(kanban, moldesDb = [], config = {}) {
    const grupos = agruparCarteira(kanban, config).filter((g) => g.isMolde && !g.entregue);
    const codigos = new Set(grupos.map((g) => String(g.head?.codigo_molde || g.titulo || '').trim().toUpperCase()));
    const vaziosAtivos = (moldesDb || []).filter((m) => {
        const cod = String(m.codigo || '').trim().toUpperCase();
        return cod && !codigos.has(cod) && m.status !== 'entregue' && m.status !== 'arquivado';
    });

    let noPrazo = 0;
    let venceHoje = 0;
    let atrasados = 0;
    let somaPct = 0;
    const total = grupos.length + vaziosAtivos.length;

    grupos.forEach((g) => {
        somaPct += progressoMolde(g.kanbans || []).pct || 0;
        if (g.atrasada && !g.tudoPronto) atrasados += 1;
        else if (!g.tudoPronto && (venceHojeOs(g.head) || (g.kanbans || []).some(venceHojeOs))) venceHoje += 1;
        else noPrazo += 1;
    });

    vaziosAtivos.forEach((m) => {
        const fake = { prazo_entrega: m.prazo_entrega, status: 'A fazer' };
        if (atrasadaOs(fake)) atrasados += 1;
        else if (venceHojeOs(fake)) venceHoje += 1;
        else noPrazo += 1;
    });

    return {
        total,
        noPrazo,
        venceHoje,
        atrasados,
        progressoMedio: total > 0 ? Math.round(somaPct / total) : 0,
    };
}

export function mesesPassados(n = 6) {
    const meses = [];
    const d = new Date();
    for (let i = 1; i <= n; i++) {
        const ref = new Date(d.getFullYear(), d.getMonth() - i, 1);
        const y = ref.getFullYear();
        const m = String(ref.getMonth() + 1).padStart(2, '0');
        const nome = ref.toLocaleString('pt-BR', { month: 'short' });
        meses.push({ value: `${y}-${m}`, label: `${nome.toUpperCase()}/${y}` });
    }
    return meses;
}

export function brl(n) {
    return (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function fmtLead(h) {
    if (!h) return '—';
    return h >= 24 ? `${(h / 24).toFixed(1)}d` : `${h.toFixed(1)}h`;
}
