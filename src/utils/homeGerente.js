import {
    agruparCarteira,
    custoHoraKanban,
    diasEntre,
    horasKanban,
    kanbanPrecisaProgramar,
    labelSetor,
    rankingFornecedoresExternos,
    statusEhConcluido,
    todosKanbans,
    venceHojeOs,
} from '../constants/osWorkflow';
import { alertaEstoque, ehFerramentaEstoque, formatarUnidadeEstoque, precisaPedirEstoque, qtdEstoque, unidadeEstoque } from './estoque';

const LONG_PAUSE_H = 2;
const VENDOR_SLACK_D = 1;

const ORDEM_SETORES_HOME = ['EDM_FIO', 'CNC', 'TORNO', 'CONVENCIONAL', 'EXTERNO'];
const LABEL_SETOR_HOME = {
    TODOS: 'Todos',
    EDM_FIO: 'Fio',
    CNC: 'CNC',
    TORNO: 'Torno',
    CONVENCIONAL: 'Máquinas Convencionais',
    EXTERNO: 'Externo',
};

function sectorOf(os) {
    return os?.setor || 'CNC';
}

function isPaused(os) {
    return !!(os?.is_pausado);
}

function pauseHours(os, now = Date.now()) {
    const raw = os?.data_pausa;
    const t = raw ? new Date(raw).getTime() : NaN;
    if (!isPaused(os) || Number.isNaN(t)) return 0;
    return Math.max(0, (now - t) / (1000 * 60 * 60));
}

export function formatarDuracaoCurta(horas) {
    const h = Number(horas);
    if (!Number.isFinite(h) || h <= 0) return '0m';
    const totalMin = Math.round(h * 60);
    if (totalMin < 1) return '<1m';
    if (totalMin < 60) return `${totalMin}m`;
    const hh = Math.floor(totalMin / 60);
    const mm = totalMin % 60;
    return mm > 0 ? `${hh}h${String(mm).padStart(2, '0')}` : `${hh}h`;
}

function isScrap(os) {
    const r = os?.resultado_afericao || '';
    return r === 'Refugo';
}

function sameDay(iso, ref = new Date()) {
    if (!iso) return false;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return false;
    return d.toDateString() === ref.toDateString();
}

function endDate(os) {
    return os?.timestamp_entrada_concluido || os?.updated_at;
}

function partCode(os) {
    return os?.codigo_peca || 'kanban';
}

function diasAtrasoOs(os, hojeMeiaNoite) {
    const raw = os?.prazo_entrega;
    if (!raw) return 0;
    const m = String(raw).match(/^(\d{4})-(\d{2})-(\d{2})/);
    const dt = m
        ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
        : new Date(raw);
    if (Number.isNaN(dt.getTime())) return 0;
    const diff = Math.floor((hojeMeiaNoite.getTime() - dt.getTime()) / (1000 * 60 * 60 * 24));
    return diff > 0 ? diff : 0;
}

function diasAtrasoRow(row, hojeMeiaNoite) {
    const lista = [row?.head, ...(row?.kanbans || [])].filter(Boolean);
    let max = 0;
    lista.forEach((os) => {
        if (statusEhConcluido(os)) return;
        const d = diasAtrasoOs(os, hojeMeiaNoite);
        if (d > max) max = d;
    });
    return max;
}

function countSector(list, sector) {
    return (list || []).filter((os) => sectorOf(os) === sector && !statusEhConcluido(os)).length;
}

function filtrarKanbanPorSetor(kanban, setorFiltro) {
    if (!setorFiltro || setorFiltro === 'TODOS') return kanban || {};
    const out = {};
    Object.keys(kanban || {}).forEach((col) => {
        out[col] = (kanban[col] || []).filter((os) => sectorOf(os) === setorFiltro);
    });
    return out;
}

/** Gera apenas os filtros de setor que existem nas máquinas ou O.S. da empresa. */
export function montarFiltrosSetorHome(maquinas = [], kanban = {}) {
    const encontrados = new Set();
    (maquinas || []).forEach((m) => {
        const s = m?.setor || m?.tipo;
        if (s && s !== 'TODOS') encontrados.add(s);
    });
    todosKanbans(kanban || {}).forEach((os) => {
        const s = os?.setor;
        if (s && s !== 'TODOS') encontrados.add(s);
    });

    const ordenados = Array.from(encontrados).sort((a, b) => {
        const ia = ORDEM_SETORES_HOME.indexOf(a);
        const ib = ORDEM_SETORES_HOME.indexOf(b);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });

    return [
        { id: 'TODOS', label: LABEL_SETOR_HOME.TODOS },
        ...ordenados.map((id) => ({ id, label: LABEL_SETOR_HOME[id] || labelSetor(id) })),
    ];
}

export function montarHomeGerente(kanban, estoque, config = {}, setorFiltro = 'TODOS', ferramental = []) {
    const kanbanBase = filtrarKanbanPorSetor(kanban, setorFiltro);
    const estoqueBase = !setorFiltro || setorFiltro === 'TODOS'
        ? (estoque || [])
        : (estoque || []).filter((item) => {
            const s = item?.setor || 'TODOS';
            return s === setorFiltro || s === 'TODOS';
        });
    const ferramentalBase = !setorFiltro || setorFiltro === 'TODOS'
        ? (ferramental || [])
        : (ferramental || []).filter((f) => (f?.setor || 'CNC') === setorFiltro);

    const carteira = agruparCarteira(kanbanBase, config);
    const cards = todosKanbans(kanbanBase);
    const open = cards.filter((os) => !statusEhConcluido(os));
    const ranking = rankingFornecedoresExternos(kanbanBase);
    const avgByVendor = Object.fromEntries(ranking.map((r) => [r.nome, r.mediaDias]));

    const agora = new Date();
    const hojeMeiaNoite = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());

    const late = carteira
        .filter((r) => r.atrasada && !r.tudoPronto)
        .map((r) => ({ ...r, diasAtraso: diasAtrasoRow(r, hojeMeiaNoite) }))
        .sort((a, b) => (b.diasAtraso || 0) - (a.diasAtraso || 0));

    const dueToday = carteira
        .filter((r) => !r.atrasada && !r.tudoPronto && (
            venceHojeOs(r.head) || (r.kanbans || []).some(venceHojeOs)
        ))
        .map((r) => ({ ...r, diasAtraso: 0 }));

    const toProgram = carteira.filter((r) => r.aProgramar && !r.tudoPronto);
    const atVendor = carteira.filter((r) => r.emTerceiro);
    const ready = carteira.filter((r) => (r.pecaPronta || r.tudoPronto) && !r.entregue);
    const wipDetalhes = open
        .map((os) => {
            const c = custoHoraKanban(os, config);
            return {
                os,
                codigo: partCode(os),
                cliente: os.cliente || '—',
                molde: os.codigo_molde || null,
                setor: sectorOf(os),
                status: os.status || 'A fazer',
                maquina: os.maquina_nome || (sectorOf(os) === 'EXTERNO' ? (os.fornecedor_nome || 'Terceiro') : 'Sem máquina'),
                rate: c.rate || 0,
                horas: c.horas || 0,
                origem: c.origem,
                custo: c.custo || 0,
            };
        })
        .sort((a, b) => b.custo - a.custo || b.horas - a.horas);
    const wipRs = wipDetalhes.reduce((s, item) => s + item.custo, 0);

    const concluidasHoje = (kanbanBase.concluido || []).filter((os) => !isScrap(os) && sameDay(endDate(os), agora));
    const horasProduzidasHoje = concluidasHoje.reduce((acc, os) => {
        const h = horasKanban(os);
        return acc + (h.reais > 0 ? h.reais : h.estimadas);
    }, 0);

    const faixa = {
        cnc: {
            fila: countSector(kanbanBase.aFazer, 'CNC'),
            setup: countSector(kanbanBase.setup, 'CNC'),
            maquina: countSector(kanbanBase.emCorte, 'CNC'),
            afericao: countSector(kanbanBase.afericao, 'CNC'),
        },
        edm: {
            fila: countSector(kanbanBase.aFazer, 'EDM_FIO'),
            setup: countSector(kanbanBase.setup, 'EDM_FIO'),
            maquina: countSector(kanbanBase.emCorte, 'EDM_FIO'),
            afericao: countSector(kanbanBase.afericao, 'EDM_FIO'),
        },
        conv: {
            fila: countSector(kanbanBase.aFazer, 'CONVENCIONAL'),
            setup: countSector(kanbanBase.setup, 'CONVENCIONAL'),
            maquina: countSector(kanbanBase.emCorte, 'CONVENCIONAL'),
            afericao: countSector(kanbanBase.afericao, 'CONVENCIONAL'),
        },
        ext: {
            fila: countSector(kanbanBase.aFazer, 'EXTERNO'),
            la: countSector(kanbanBase.emCorte, 'EXTERNO'),
            volta: countSector(kanbanBase.afericao, 'EXTERNO')
                + (kanbanBase.concluido || []).filter((os) => sectorOf(os) === 'EXTERNO' && sameDay(endDate(os), agora)).length,
        },
    };

    const kpis = [
        {
            id: 'atraso',
            label: 'Atrasadas / hoje',
            value: late.length + dueToday.length,
            hint: `${late.length} atrasada(s) · ${dueToday.length} hoje`,
            tone: late.length ? 'danger' : (dueToday.length ? 'warn' : 'ok'),
            filtroCarteira: 'atrasando',
        },
        {
            id: 'cam',
            label: 'A programar',
            value: toProgram.length,
            hint: 'CAM pendente',
            tone: toProgram.length ? 'warn' : 'ok',
            filtroCarteira: 'a_programar',
        },
        {
            id: 'hoje',
            label: 'Concluídas hoje',
            value: concluidasHoje.length,
            hint: horasProduzidasHoje > 0 ? `${horasProduzidasHoje.toFixed(1)} h produzidas` : 'Nenhuma entrega hoje',
            tone: concluidasHoje.length ? 'ok' : 'neutral',
            view: 'registros',
        },
        {
            id: 'pronto',
            label: 'Prontas p/ retirada',
            value: ready.length,
            hint: `${ready.filter((r) => r.tudoPronto).length} conjunto(s) completo(s)`,
            tone: ready.length ? 'info' : 'ok',
            filtroCarteira: 'peca_pronta',
        },
        {
            id: 'ext',
            label: 'No terceiro',
            value: atVendor.length,
            hint: faixa.ext.la ? `${faixa.ext.la} peça(s) lá agora` : 'Nenhum ciclo aberto',
            tone: atVendor.length ? 'warn' : 'ok',
            filtroCarteira: 'em_terceiro',
        },
        {
            id: 'wip',
            label: 'R$ no chão',
            value: wipRs,
            money: true,
            hint: `${open.length} O.S. em andamento`,
            legend: 'Custo acumulado nas O.S. em aberto agora (horas × valor/hora da máquina). Clique para abrir a lista detalhada.',
            tone: 'neutral',
            abrirModalWip: true,
        },
    ];

    // Avisos: apenas exceções operacionais que NÃO se repetem nas 3 colunas de filas.
    const avisos = [];

    open.filter(isPaused).forEach((os) => {
        const h = pauseHours(os);
        if (h < LONG_PAUSE_H) return;
        avisos.push({
            id: `pausa-${os.id}`,
            sev: 'red',
            titulo: `Parada há ${formatarDuracaoCurta(h)} — ${partCode(os)}`,
            detalhe: os.motivo_pausa || labelSetor(sectorOf(os)),
            acao: 'Ver kanban',
            os,
            view: 'kanban',
        });
    });

    [...(kanbanBase.concluido || []), ...(kanbanBase.afericao || [])].filter(isScrap).forEach((os) => {
        if (!sameDay(endDate(os), agora) && !sameDay(os.updated_at, agora)) return;
        avisos.push({
            id: `refugo-${os.id}`,
            sev: 'red',
            titulo: `Refugo hoje — ${partCode(os)}`,
            detalhe: os.motivo_refugo || os.cliente || '',
            acao: 'Ver ficha',
            os,
            abrirFicha: true,
            view: 'kanban',
        });
    });

    open.filter((os) => sectorOf(os) === 'EXTERNO' && os.enviado_em).forEach((os) => {
        const dias = diasEntre(os.enviado_em, os.voltou_em);
        if (dias == null) return;
        const nome = os.fornecedor_nome || 'Sem fornecedor';
        const media = avgByVendor[nome];
        const limite = media != null ? media + VENDOR_SLACK_D : 7;
        if (dias <= limite) return;
        avisos.push({
            id: `ext-${os.id}`,
            sev: 'amber',
            titulo: `${Math.round(dias)}d no terceiro — ${partCode(os)}`,
            detalhe: `${nome}${media != null ? ` · média ${media.toFixed(1)}d` : ''}`,
            acao: 'Fila externo',
            os,
            view: 'carteira',
            filtroCarteira: 'em_terceiro',
        });
    });

    ferramentalBase.forEach((f) => {
        if (!f || f.status === 'quebrado') return;
        const vida = Number(f.vida_util_horas || 0);
        const alerta = Number(f.alerta_horas || 0);
        const usadas = Number(f.horas_usadas || 0);
        if (vida <= 0 || alerta <= 0) return;
        const restante = vida - usadas;
        if (restante > alerta) return;
        avisos.push({
            id: `ferr-vida-${f.id}`,
            sev: restante <= 0 ? 'red' : 'amber',
            titulo: `Vida útil no fim — ${f.nome}${f.codigo ? ` [${f.codigo}]` : ''}`,
            detalhe: restante <= 0
                ? `${usadas.toFixed(1)}h / ${vida.toFixed(1)}h · precisa reafiar`
                : `Restam ${restante.toFixed(1)}h (${usadas.toFixed(1)}h / ${vida.toFixed(1)}h)`,
            acao: 'Abrir ferramental',
            view: 'ferramental',
        });
    });

    estoqueBase.filter((item) => precisaPedirEstoque(item)).forEach((item) => {
        const isFerr = ehFerramentaEstoque(item);
        avisos.push({
            id: `est-${item.id}`,
            sev: qtdEstoque(item) <= 0 ? 'red' : 'amber',
            titulo: `${isFerr ? 'Ferramenta baixa' : 'Insumo baixo'} — ${item.nome}`,
            detalhe: `${qtdEstoque(item)} ${formatarUnidadeEstoque(unidadeEstoque(item), qtdEstoque(item))} (mín. ${alertaEstoque(item)})`,
            acao: isFerr ? 'Abrir ferramental' : 'Abrir insumos',
            view: isFerr ? 'ferramental' : 'estoque',
        });
    });

    const sevRank = { red: 0, amber: 1, blue: 2 };
    avisos.sort((a, b) => (sevRank[a.sev] ?? 9) - (sevRank[b.sev] ?? 9));

    const prazoLista = [...late, ...dueToday];
    const idsEmPrazo = new Set(prazoLista.map((r) => r.grupoId));

    const stuck = carteira.filter((r) => !r.tudoPronto && !idsEmPrazo.has(r.grupoId) && (
        r.aProgramar || r.emTerceiro || (r.gargalo && isPaused(r.gargalo)) || kanbanPrecisaProgramar(r.gargalo)
    )).slice(0, 7);

    return {
        kpis,
        wipDetalhes,
        wipTotal: wipRs,
        avisos: avisos.slice(0, 12),
        filas: {
            prazo: prazoLista.slice(0, 7),
            travadas: stuck,
            prontas: ready.slice(0, 7),
        },
        faixa,
        silencioso: avisos.length === 0,
    };
}

/** Estado em tempo real de cada máquina cadastrada para a visão "Máquinas ao vivo" da Home. */
export function montarMaquinasAoVivo(maquinas = [], kanban = {}, setorFiltro = 'TODOS', agoraMs = Date.now()) {
    const lista = (maquinas || []).filter((m) => {
        if (!setorFiltro || setorFiltro === 'TODOS') return true;
        return (m.setor || m.tipo || 'CNC') === setorFiltro;
    });
    const emCorte = kanban.emCorte || [];
    const emSetup = kanban.setup || [];

    return lista.map((m) => {
        const setor = m.setor || m.tipo || 'CNC';
        const osCorte = emCorte.find((o) => o.maquina_nome === m.nome && !o.is_pausado)
            || emCorte.find((o) => o.maquina_nome === m.nome);
        const osSetup = !osCorte
            ? (emSetup.find((o) => o.maquina_nome === m.nome && !o.is_pausado)
                || emSetup.find((o) => o.maquina_nome === m.nome))
            : null;
        const os = osCorte || osSetup || null;

        let estado = 'livre';
        let label = 'Livre';
        let horasDecorridas = 0;
        let horasEstimadas = 0;
        let progressoPct = null;
        let estourouTempo = false;
        let pausaHoras = 0;
        let pausaTexto = '';

        if (os) {
            const h = horasKanban(os, { incluirAoVivo: true, agoraMs });
            horasDecorridas = osCorte ? h.corteReal : h.setupReal;
            horasEstimadas = osCorte ? h.corteEst : h.setupEst;
            if (horasEstimadas > 0) {
                progressoPct = Math.min(100, Math.round((horasDecorridas / horasEstimadas) * 100));
                estourouTempo = horasDecorridas > horasEstimadas;
            }

            if (os.is_pausado) {
                estado = 'pausada';
                pausaHoras = pauseHours(os, agoraMs);
                pausaTexto = pausaHoras > 0 ? formatarDuracaoCurta(pausaHoras) : '';
                const basePausa = pausaTexto ? `Pausada há ${pausaTexto}` : 'Pausada';
                label = os.motivo_pausa ? `${basePausa} · ${os.motivo_pausa}` : basePausa;
            } else if (osCorte) {
                estado = 'corte';
                label = os.corte_noturno ? 'Corte noturno' : 'Em corte';
            } else {
                estado = 'setup';
                label = 'Em set-up';
            }
        }
        return {
            id: m.id,
            nome: m.nome,
            setor,
            estado,
            label,
            os,
            cliente: os?.cliente || null,
            codigoMolde: os?.codigo_molde || null,
            horasDecorridas,
            horasEstimadas,
            progressoPct,
            estourouTempo,
            pausaHoras,
            pausaTexto,
            rodaNoturno: Boolean(m.roda_noturno),
            especificacao: m.especificacao || null,
            horasDia: Number(m.horas_disponiveis_dia) || 8,
        };
    }).sort((a, b) => {
        const rank = { pausada: 0, corte: 1, setup: 2, livre: 3 };
        return (rank[a.estado] ?? 9) - (rank[b.estado] ?? 9) || String(a.nome).localeCompare(String(b.nome), 'pt-BR');
    });
}
