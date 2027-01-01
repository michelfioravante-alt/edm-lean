import {
    agruparCarteira,
    atrasadaOs,
    custoHoraKanban,
    diasEntre,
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

function rowTitle(row) {
    return row.titulo || row.head?.codigo_peca || 'O.S.';
}

function partCode(os) {
    return os?.codigo_peca || 'kanban';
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

export function montarHomeGerente(kanban, estoque, config = {}, setorFiltro = 'TODOS') {
    const kanbanBase = filtrarKanbanPorSetor(kanban, setorFiltro);
    const estoqueBase = !setorFiltro || setorFiltro === 'TODOS'
        ? (estoque || [])
        : (estoque || []).filter((item) => {
            const s = item?.setor || 'TODOS';
            return s === setorFiltro || s === 'TODOS';
        });

    const carteira = agruparCarteira(kanbanBase, config);
    const cards = todosKanbans(kanbanBase);
    const open = cards.filter((os) => !statusEhConcluido(os));
    const ranking = rankingFornecedoresExternos(kanbanBase);
    const avgByVendor = Object.fromEntries(ranking.map((r) => [r.nome, r.mediaDias]));

    const late = carteira.filter((r) => r.atrasada && !r.tudoPronto);
    const dueToday = carteira.filter((r) => !r.atrasada && !r.tudoPronto && (
        venceHojeOs(r.head) || (r.kanbans || []).some(venceHojeOs)
    ));
    const toProgram = carteira.filter((r) => r.aProgramar && !r.tudoPronto);
    const atVendor = carteira.filter((r) => r.emTerceiro);
    const ready = carteira.filter((r) => (r.pecaPronta || r.tudoPronto) && !r.entregue);
    const wipRs = open.reduce((s, os) => s + (custoHoraKanban(os, config).custo || 0), 0);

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
                + (kanbanBase.concluido || []).filter((os) => sectorOf(os) === 'EXTERNO' && sameDay(endDate(os))).length,
        },
    };

    const naMaquinaTotal = faixa.cnc.maquina + faixa.edm.maquina + faixa.conv.maquina;
    const hintMaquina = setorFiltro === 'CNC'
        ? `CNC ${faixa.cnc.maquina}`
        : setorFiltro === 'EDM_FIO'
            ? `Eletrofio ${faixa.edm.maquina}`
            : setorFiltro === 'CONVENCIONAL'
                ? `Convencional ${faixa.conv.maquina}`
                : setorFiltro === 'EXTERNO'
                    ? 'Acompanhamento externo'
                    : `CNC ${faixa.cnc.maquina} · Fio ${faixa.edm.maquina}${faixa.conv.maquina ? ` · Conv. ${faixa.conv.maquina}` : ''}`;

    const kpis = [
        {
            id: 'atraso',
            label: 'Atrasadas / vencem hoje',
            value: late.length + dueToday.length,
            hint: `${late.length} atrasada(s) · ${dueToday.length} hoje`,
            tone: late.length ? 'danger' : (dueToday.length ? 'warn' : 'ok'),
            filtroCarteira: 'atrasando',
        },
        {
            id: 'cam',
            label: 'A programar',
            value: toProgram.length,
            hint: 'CAM ainda não informado',
            tone: toProgram.length ? 'warn' : 'ok',
            filtroCarteira: 'a_programar',
        },
        {
            id: 'maq',
            label: 'Na máquina agora',
            value: naMaquinaTotal,
            hint: hintMaquina,
            tone: 'neutral',
            view: 'kanban',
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
            label: 'R$ em WIP',
            value: wipRs,
            money: true,
            hint: `${open.length} kanban(s) abertos`,
            legend: 'Dinheiro parado no chão: horas (reais se já cronometrou, senão CAM) × tarifa do setor — setup+corte+aferição. Clique para ver indicadores completos.',
            tone: 'neutral',
            view: 'dashboard',
        },
    ];

    const avisos = [];

    late.forEach((row) => {
        avisos.push({
            id: `atraso-${row.grupoId}`,
            sev: 'red',
            titulo: `Prazo estourado — ${rowTitle(row)}`,
            detalhe: `${row.cliente || 'Cliente'} · ${labelSetor(sectorOf(row.gargalo || row.head))}`,
            acao: 'Abrir no quadro',
            os: row.gargalo || row.head,
            view: 'kanban',
        });
    });

    dueToday.forEach((row) => {
        avisos.push({
            id: `hoje-${row.grupoId}`,
            sev: 'amber',
            titulo: `Entrega hoje — ${rowTitle(row)}`,
            detalhe: row.aProgramar ? 'Ainda está a programar' : (row.cliente || ''),
            acao: row.aProgramar ? 'Programar' : 'Ver quadro',
            os: row.gargalo || row.head,
            isMolde: row.isMolde,
            codigoMolde: row.head?.codigo_molde || null,
            abrirProgramar: !!row.aProgramar,
            view: 'kanban',
        });
    });

    open.filter(isPaused).forEach((os) => {
        const h = pauseHours(os);
        if (h < LONG_PAUSE_H) return;
        avisos.push({
            id: `pausa-${os.id}`,
            sev: 'red',
            titulo: `Parada há ${h.toFixed(1)} h — ${partCode(os)}`,
            detalhe: os.motivo_pausa || labelSetor(sectorOf(os)),
            acao: 'Ver kanban',
            os,
            view: 'kanban',
        });
    });

    [...(kanbanBase.concluido || []), ...(kanbanBase.afericao || [])].filter(isScrap).forEach((os) => {
        if (!sameDay(endDate(os)) && !sameDay(os.updated_at)) return;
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

    toProgram.forEach((row) => {
        const due = atrasadaOs(row.head) || venceHojeOs(row.head)
            || (row.kanbans || []).some((k) => atrasadaOs(k) || venceHojeOs(k));
        if (!due) return;
        if (avisos.some((a) => a.id === `hoje-${row.grupoId}` || a.id === `atraso-${row.grupoId}`)) return;
        avisos.push({
            id: `cam-${row.grupoId}`,
            sev: 'amber',
            titulo: `CAM no caminho do prazo — ${rowTitle(row)}`,
            detalhe: 'Sem programação e o relógio do cliente corre',
            acao: 'Programar',
            os: row.gargalo || row.head,
            abrirProgramar: true,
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
            titulo: `${Math.round(dias)} d no terceiro — ${partCode(os)}`,
            detalhe: `${nome}${media != null ? ` · média ${media.toFixed(1)} d` : ''}`,
            acao: 'Fila externo',
            os,
            view: 'carteira',
            filtroCarteira: 'em_terceiro',
        });
    });

    estoqueBase.filter((item) => precisaPedirEstoque(item)).forEach((item) => {
        const isFerr = ehFerramentaEstoque(item);
        avisos.push({
            id: `est-${item.id}`,
            sev: 'amber',
            titulo: `${isFerr ? 'Ferramenta baixa' : 'Insumo baixo'} — ${item.nome}`,
            detalhe: `${qtdEstoque(item)} ${formatarUnidadeEstoque(unidadeEstoque(item), qtdEstoque(item))} (mín. ${alertaEstoque(item)})`,
            acao: isFerr ? 'Abrir ferramental' : 'Abrir insumos',
            view: isFerr ? 'ferramental' : 'estoque',
        });
    });

    ready.filter((r) => r.tudoPronto).slice(0, 6).forEach((row) => {
        avisos.push({
            id: `pronto-${row.grupoId}`,
            sev: 'blue',
            titulo: `Conjunto pronto — ${rowTitle(row)}`,
            detalhe: row.cliente ? `Avisar ${row.cliente} / liberar retirada` : 'Liberar retirada',
            acao: 'Abrir ficha',
            os: row.head,
            fichaGrupoId: row.grupoId,
            view: 'carteira',
            filtroCarteira: 'peca_pronta',
        });
    });

    const sevRank = { red: 0, amber: 1, blue: 2 };
    avisos.sort((a, b) => (sevRank[a.sev] ?? 9) - (sevRank[b.sev] ?? 9));

    const stuck = carteira.filter((r) => !r.tudoPronto && (
        r.aProgramar || r.emTerceiro || (r.gargalo && isPaused(r.gargalo)) || kanbanPrecisaProgramar(r.gargalo)
    )).slice(0, 7);

    return {
        kpis,
        avisos: avisos.slice(0, 12),
        filas: {
            prazo: [...late, ...dueToday.filter((r) => !r.atrasada)].slice(0, 7),
            travadas: stuck,
            prontas: ready.slice(0, 7),
        },
        faixa,
        silencioso: avisos.filter((a) => a.sev !== 'blue').length === 0,
    };
}

/** Estado em tempo real de cada máquina cadastrada para a visão "Máquinas ao vivo" da Home. */
export function montarMaquinasAoVivo(maquinas = [], kanban = {}, setorFiltro = 'TODOS') {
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
        if (os) {
            if (os.is_pausado) {
                estado = 'pausada';
                label = os.motivo_pausa ? `Pausada · ${os.motivo_pausa}` : 'Pausada';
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
            rodaNoturno: Boolean(m.roda_noturno),
            especificacao: m.especificacao || null,
            horasDia: Number(m.horas_disponiveis_dia) || 8,
        };
    }).sort((a, b) => {
        const rank = { pausada: 0, corte: 1, setup: 2, livre: 3 };
        return (rank[a.estado] ?? 9) - (rank[b.estado] ?? 9) || String(a.nome).localeCompare(String(b.nome), 'pt-BR');
    });
}
