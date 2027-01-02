import React, { useEffect, useMemo, useState } from 'react';
import { Plus, ArrowUpRight, CheckCircle2, RotateCcw, ChevronRight, Search } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import Modal from '../components/common/Modal';
import Button from '../components/common/Button';
import AppSelect from '../components/common/AppSelect';
import NovaOSForm from '../components/kanban/NovaOSForm';
import {
    agruparCarteira,
    labelSetor,
    labelStatusExterno,
    kanbanPrecisaProgramar,
    custoHoraKanban,
    horasKanban,
    colKeyDoKanban,
    rankingFornecedoresExternos,
    diasEntre,
    todosKanbans,
    venceHojeOs,
} from '../constants/osWorkflow';
import { osService } from '../services/osService';
import RoteiroFluxo from '../components/kanban/RoteiroFluxo';
import EnviarExternoModal from '../components/kanban/EnviarExternoModal';
import { formatarMoedaBRL, formatarHoras } from '../utils/formatters';

const FILTROS = [
    { id: 'todas', label: 'Todas' },
    { id: 'atrasando', label: 'Atrasadas / hoje' },
    { id: 'travadas', label: 'Travadas' },
    { id: 'a_programar', label: 'A programar' },
    { id: 'em_terceiro', label: 'Em terceiro' },
    { id: 'peca_pronta', label: 'Pronta p/ retirada' },
    { id: 'entregues', label: 'Entregues' },
];

const SETORES_CARTEIRA = [
    { id: 'TODOS', label: 'Todos setores' },
    { id: 'CNC', label: 'CNC' },
    { id: 'EDM_FIO', label: 'Fio' },
    { id: 'CONVENCIONAL', label: 'Máquinas Convencionais' },
    { id: 'EXTERNO', label: 'Externo' },
];

function infoPrazoRow(row) {
    if (!row?.prazo) return null;
    const raw = String(row.prazo);
    const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
    const dt = m
        ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
        : new Date(raw);
    if (Number.isNaN(dt.getTime())) return { dataFmt: raw.slice(0, 10), diasAtraso: 0, label: '', cls: 'text-[#9DA2AE]' };

    const dataFmt = dt.toLocaleDateString('pt-BR');
    if (row.entregue || row.tudoPronto) {
        return { dataFmt, diasAtraso: 0, label: '', cls: 'text-[#9DA2AE]' };
    }
    const agora = new Date();
    const hoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
    const diffDias = Math.floor((hoje.getTime() - dt.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDias > 0) {
        return {
            dataFmt,
            diasAtraso: diffDias,
            label: `${diffDias}d atraso`,
            cls: 'text-[#C85558] font-semibold',
        };
    }
    if (diffDias === 0) {
        return {
            dataFmt,
            diasAtraso: 0,
            label: 'Vence hoje',
            cls: 'text-[#C99A4A] font-semibold',
        };
    }
    const faltam = Math.abs(diffDias);
    return {
        dataFmt,
        diasAtraso: -faltam,
        label: `em ${faltam}d`,
        cls: 'text-[#7B808F]',
    };
}

function motivosTravaRow(row) {
    if (!row || row.entregue || row.tudoPronto) return [];
    const motivos = [];
    const abertos = (row.kanbans || []).filter((k) => k.status !== 'Concluído');

    abertos.filter((k) => k.is_pausado).forEach((k) => {
        const peca = row.isMolde && k.codigo_peca ? ` (${k.codigo_peca})` : '';
        motivos.push({
            id: `pausa-${k.id}`,
            label: `Pausada · ${k.motivo_pausa || 'sem motivo'}${peca}`,
            cls: 'text-[#C85558] border-[#C85558]/40 bg-[rgba(200,85,88,0.1)]',
        });
    });

    const pendentesCam = abertos.filter((k) => kanbanPrecisaProgramar(k));
    if (pendentesCam.length > 0 || row.aProgramar) {
        const cods = row.isMolde ? pendentesCam.map((k) => k.codigo_peca).filter(Boolean) : [];
        motivos.push({
            id: 'cam',
            label: cods.length ? `CAM pendente (${cods.join(', ')})` : 'CAM pendente',
            cls: 'text-[#C99A4A] border-[#C99A4A]/40 bg-[rgba(201,154,74,0.1)]',
        });
    }

    if (row.emTerceiro) {
        const exts = (row.externos || []).filter((k) => k.status === 'Em Usinagem');
        if (exts.length > 0) {
            exts.forEach((k) => {
                const d = k.enviado_em ? Math.round(diasEntre(k.enviado_em, k.voltou_em) || 0) : null;
                motivos.push({
                    id: `ext-${k.id}`,
                    label: `No 3º · ${k.fornecedor_nome || 'terceiro'}${d != null ? ` (${d}d)` : ''}`,
                    cls: 'text-[#C99A4A] border-[#C99A4A]/40 bg-[rgba(201,154,74,0.1)]',
                });
            });
        } else {
            motivos.push({
                id: 'ext',
                label: 'Aguardando terceiro',
                cls: 'text-[#C99A4A] border-[#C99A4A]/40 bg-[rgba(201,154,74,0.1)]',
            });
        }
    }

    return motivos;
}

function ondeEstaTexto(row) {
    if (row.entregue) return 'Entregue ao cliente';
    if (row.tudoPronto) return 'Conjunto pronto p/ retirada';
    const p = row.passoAberto;
    if (p?.kind === 'marco') return `${p.label} (marco)`;
    const g = p?.os || row.gargalo;
    if (!g) return '—';
    const setorLbl = labelSetor(g.setor);
    const etapa = (g.setor === 'EXTERNO')
        ? labelStatusExterno(g)
        : (g.status === 'A fazer' ? 'Na fila' : (g.status || 'Na fila'));
    const partes = [setorLbl, etapa];
    if (row.isMolde && g.codigo_peca) partes.push(g.codigo_peca);
    if (g.setor !== 'EXTERNO' && g.maquina_nome) partes.push(g.maquina_nome);
    return partes.join(' · ');
}

function horasRow(row) {
    const lista = (row?.kanbans || []).filter((k) => (k.setor || 'CNC') !== 'EXTERNO');
    let reais = 0;
    let estimadas = 0;
    lista.forEach((k) => {
        const h = horasKanban(k, { incluirAoVivo: true });
        reais += Number(h?.reais || 0);
        estimadas += Number(h?.estimadas || 0);
    });
    return { reais, estimadas };
}

function detalheCustoRow(row, configComMaquinas) {
    const lista = (row?.kanbans || []).filter((k) => (k.setor || 'CNC') !== 'EXTERNO');
    if (!lista.length) {
        return {
            titulo: 'Serviço externo',
            linhas: ['Sem custo de hora interna'],
        };
    }
    let horasReais = 0;
    let horasPrev = 0;
    let usouReal = false;
    lista.forEach((k) => {
        const c = custoHoraKanban(k, configComMaquinas);
        if (c.origem === 'real') {
            horasReais += c.reais;
            usouReal = true;
        } else {
            horasPrev += c.estimadas;
        }
    });
    if (usouReal && horasPrev > 0) {
        return {
            titulo: 'Custo misto (em andamento)',
            linhas: [
                `${horasReais.toFixed(1)}h reais (incl. etapa ao vivo)`,
                `+ ${horasPrev.toFixed(1)}h previstas (CAM)`,
            ],
        };
    }
    if (usouReal) {
        return {
            titulo: 'Horas reais acumuladas',
            linhas: [`${horasReais.toFixed(1)}h cronometradas (incl. ao vivo)`],
        };
    }
    if (horasPrev > 0) {
        return {
            titulo: 'Estimativa CAM',
            linhas: [`${horasPrev.toFixed(1)}h previstas · ainda não iniciada`],
        };
    }
    return {
        titulo: 'Sem apontamento',
        linhas: ['Sem horas cronometradas nem CAM'],
    };
}

function progressoMoldeLabel(row) {
    if (!row?.isMolde) return 'Peça avulsa';
    const total = (row.kanbans || []).length;
    const prontas = (row.kanbans || []).filter((k) => k.status === 'Concluído').length;
    if (total === 0) return 'Molde';
    return `Molde · ${prontas}/${total} pronta${total === 1 ? '' : 's'}`;
}

export default function Carteira({ onNavigate }) {
    const kanban = useAppStore((s) => s.kanban);
    const maquinas = useAppStore((s) => s.maquinas);
    const config = useAppStore((s) => s.configuracoesGlobais);
    const irParaKanban = useAppStore((s) => s.irParaKanban);
    const moveOrdemServico = useAppStore((s) => s.moveOrdemServico);
    const syncRoteiroGrupo = useAppStore((s) => s.syncRoteiroGrupo);
    const fornecedores = useAppStore((s) => s.fornecedores);
    const moldes = useAppStore((s) => s.moldes);
    const updateMolde = useAppStore((s) => s.updateMolde);
    const marcarEntregueGrupo = useAppStore((s) => s.marcarEntregueGrupo);
    const notificarApp = useAppStore((s) => s.notificarApp);
    const [salvandoEntrega, setSalvandoEntrega] = useState(false);
    const [filtro, setFiltro] = useState('todas');
    const [setorFiltro, setSetorFiltro] = useState('TODOS');
    const [busca, setBusca] = useState('');
    const [ficha, setFicha] = useState(null);
    const [novaOs, setNovaOs] = useState(false);
    const [envioExterno, setEnvioExterno] = useState(null);
    const [entreguesBanco, setEntreguesBanco] = useState([]);
    const filtroPedido = useAppStore((s) => s.carteiraFiltroPedido);
    const setorPedido = useAppStore((s) => s.carteiraSetorPedido);
    const fichaPedido = useAppStore((s) => s.carteiraFichaPedido);

    useEffect(() => {
        if (!filtroPedido && !setorPedido) return;
        if (filtroPedido) setFiltro(filtroPedido);
        if (setorPedido) setSetorFiltro(setorPedido);
        useAppStore.setState({ carteiraFiltroPedido: null, carteiraSetorPedido: null });
    }, [filtroPedido, setorPedido]);

    useEffect(() => {
        if (filtro !== 'entregues') return undefined;
        let ativo = true;
        osService.fetchEntregues(200)
            .then((rows) => { if (ativo) setEntreguesBanco(rows || []); })
            .catch(() => {});
        return () => { ativo = false; };
    }, [filtro]);

    const kanbanComEntregues = useMemo(() => {
        if (filtro !== 'entregues' || !entreguesBanco.length) return kanban;
        const idsVivos = new Set(todosKanbans(kanban).map((o) => o.id));
        const antigos = entreguesBanco.filter((o) => !idsVivos.has(o.id));
        return {
            ...kanban,
            concluido: [...(kanban.concluido || []), ...antigos],
        };
    }, [kanban, filtro, entreguesBanco]);

    const carteira = useMemo(
        () => agruparCarteira(kanbanComEntregues, { ...(config || {}), maquinas }).filter((r) => !r.isMolde),
        [kanbanComEntregues, config, maquinas],
    );

    useEffect(() => {
        if (!fichaPedido || !carteira.length) return;
        const found = carteira.find((r) => r.grupoId === fichaPedido);
        if (found) setFicha(found);
        useAppStore.setState({ carteiraFichaPedido: null });
    }, [fichaPedido, carteira]);

    const contagens = useMemo(() => {
        const base = carteira.filter((row) => {
            if (setorFiltro === 'TODOS') return true;
            return (row.kanbans || []).some((k) => (k.setor || 'CNC') === setorFiltro);
        });
        const c = {
            todas: 0,
            atrasando: 0,
            travadas: 0,
            a_programar: 0,
            em_terceiro: 0,
            peca_pronta: 0,
            entregues: 0,
        };
        base.forEach((row) => {
            if (!row.entregue) c.todas += 1;
            const venceHj = !row.tudoPronto && (venceHojeOs(row.head) || (row.kanbans || []).some(venceHojeOs));
            if (row.atrasada || venceHj) c.atrasando += 1;
            const pausada = (row.kanbans || []).some((k) => k.is_pausado && k.status !== 'Concluído');
            if (!row.tudoPronto && (row.aProgramar || row.emTerceiro || pausada)) c.travadas += 1;
            if (row.aProgramar) c.a_programar += 1;
            if (row.emTerceiro) c.em_terceiro += 1;
            if ((row.pecaPronta || row.tudoPronto) && !row.entregue) c.peca_pronta += 1;
            if (row.entregue) c.entregues += 1;
        });
        return c;
    }, [carteira, setorFiltro]);

    const linhas = useMemo(() => {
        const q = busca.trim().toLowerCase();
        const filtradas = carteira.filter((row) => {
            if (setorFiltro !== 'TODOS') {
                const temSetor = (row.kanbans || []).some((k) => (k.setor || 'CNC') === setorFiltro);
                if (!temSetor) return false;
            }
            if (filtro === 'todas' && row.entregue) return false;
            if (filtro === 'atrasando') {
                const venceHj = !row.tudoPronto && (venceHojeOs(row.head) || (row.kanbans || []).some(venceHojeOs));
                if (!row.atrasada && !venceHj) return false;
            }
            if (filtro === 'travadas') {
                const pausada = (row.kanbans || []).some((k) => k.is_pausado && k.status !== 'Concluído');
                if (row.tudoPronto || !(row.aProgramar || row.emTerceiro || pausada)) return false;
            }
            if (filtro === 'a_programar' && !row.aProgramar) return false;
            if (filtro === 'em_terceiro' && !row.emTerceiro) return false;
            if (filtro === 'peca_pronta' && !((row.pecaPronta || row.tudoPronto) && !row.entregue)) return false;
            if (filtro === 'entregues' && !row.entregue) return false;
            if (!q) return true;
            return (
                (row.titulo || '').toLowerCase().includes(q)
                || (row.cliente || '').toLowerCase().includes(q)
            );
        });
        if (filtro === 'atrasando') {
            return [...filtradas].sort((a, b) => (infoPrazoRow(b)?.diasAtraso || 0) - (infoPrazoRow(a)?.diasAtraso || 0));
        }
        return filtradas;
    }, [carteira, filtro, setorFiltro, busca]);

    const filaExterna = useMemo(() => {
        return carteira.flatMap((row) =>
            row.externos
                .filter((k) => k.status !== 'Concluído')
                .map((k) => ({ row, kanban: k }))
        );
    }, [carteira]);

    const ranking = useMemo(() => rankingFornecedoresExternos(kanban), [kanban]);

    const verQuadro = (os) => {
        irParaKanban(os);
        onNavigate?.('kanban');
    };

    const moverExterno = (os, destCol, extra = {}) => {
        const source = colKeyDoKanban(kanban, os.id);
        if (!source || source === destCol) return;
        const statusMap = {
            aFazer: 'A fazer',
            emCorte: 'Em Usinagem',
            concluido: 'Concluído',
        };
        const params = { status: statusMap[destCol], ...extra };
        if (destCol === 'concluido' && !params.voltou_em) params.voltou_em = new Date().toISOString();
        moveOrdemServico(os.id, source, destCol, params);
    };

    const pedirNoTerceiro = (k) => {
        if (!k.fornecedor_id && !(fornecedores || []).length) {
            notificarApp('Cadastre um fornecedor em Clientes & Fornecedores → Fornecedores.', 'aviso');
            return;
        }
        if (k.fornecedor_id) {
            moverExterno(k, 'emCorte', {
                enviado_em: k.enviado_em || new Date().toISOString(),
                fornecedor_id: k.fornecedor_id,
                fornecedor_nome: k.fornecedor_nome,
            });
            return;
        }
        setEnvioExterno(k);
    };

    const alternarEntregaFicha = async (row, entregar) => {
        if (!row || salvandoEntrega) return;
        setSalvandoEntrega(true);
        try {
            await marcarEntregueGrupo(row.kanbans, entregar);
            if (row.isMolde) {
                const cod = String(row.head?.codigo_molde || row.titulo || '').trim().toUpperCase();
                const moldeRow = (moldes || []).find((m) => String(m.codigo || '').trim().toUpperCase() === cod);
                if (moldeRow && row.tudoPronto) {
                    await updateMolde(moldeRow.id, { status: entregar ? 'entregue' : 'ativo' });
                }
            }
            notificarApp(entregar ? `${row.titulo} marcado como entregue.` : `Entrega de ${row.titulo} reaberta.`, 'sucesso');
            setFicha(null);
        } catch (err) {
            notificarApp(err?.message || 'Não foi possível atualizar a entrega.');
        } finally {
            setSalvandoEntrega(false);
        }
    };

    return (
        <div className="flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[#262A33] pb-3.5">
                <div className="relative pl-3.5">
                    <span
                        aria-hidden="true"
                        className="pointer-events-none absolute left-0 top-0.5 bottom-0.5 w-1 rounded-full bg-gradient-to-b from-[#D97D3D] via-[#D97D3D]/65 to-transparent"
                    />
                    <h1 className="font-['Space_Grotesk'] text-[22px] sm:text-2xl font-bold tracking-tight text-[#E7E9ED] leading-tight">Ordens de Serviço</h1>
                    <p className="text-xs text-[#7B808F] mt-1">
                        Ordens de serviço de peças avulsas — ativas, prontas para retirada e entregues. Moldes ficam na aba <strong className="text-[#9DA2AE]">Moldes</strong>.
                    </p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <button
                        type="button"
                        onClick={() => setNovaOs(true)}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[7px] bg-[#D97D3D] text-[#111318] text-xs font-semibold cursor-pointer"
                    >
                        <Plus className="w-4 h-4" /> Nova O.S.
                    </button>
                </div>
            </div>

            <div className="flex flex-col gap-2.5">
                <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#111318] border border-[#262A33] rounded-[8px] self-start">
                    {FILTROS.map((f) => {
                        const count = contagens[f.id] ?? 0;
                        const mostrarCount = f.id !== 'entregues' || count > 0;
                        const ativo = filtro === f.id;
                        return (
                            <button
                                key={f.id}
                                type="button"
                                onClick={() => setFiltro(f.id)}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-xs font-semibold cursor-pointer transition-colors ${
                                    ativo
                                        ? 'bg-[#D97D3D] text-[#111318]'
                                        : 'text-[#7B808F] hover:text-[#E7E9ED]'
                                }`}
                            >
                                <span>{f.label}</span>
                                {mostrarCount && (
                                    <span className={`font-mono text-[11px] ${
                                        ativo ? 'opacity-75' : 'text-[#565B68]'
                                    }`}>
                                        {count}
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="relative flex-1 max-w-md">
                        <Search className="w-3.5 h-3.5 text-[#565B68] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                            value={busca}
                            onChange={(e) => setBusca(e.target.value)}
                            placeholder="Buscar cliente ou código"
                            className="w-full pl-8 pr-3 py-1.5 border border-[#262A33] bg-[#111318] rounded-[7px] text-xs text-[#E7E9ED] placeholder-[#565B68] focus:border-[#D97D3D] outline-none"
                        />
                    </div>
                    <AppSelect
                        value={setorFiltro}
                        onChange={(e) => setSetorFiltro(e.target.value)}
                        sheetTitle="Filtrar por setor"
                        className="px-2.5 py-1.5 rounded-[7px] text-xs border border-[#262A33] bg-[#181B22] text-[#E7E9ED] cursor-pointer self-start sm:self-auto"
                    >
                        {SETORES_CARTEIRA.map((s) => (
                            <option key={s.id} value={s.id}>{s.label}</option>
                        ))}
                    </AppSelect>
                </div>
            </div>

            {filtro === 'em_terceiro' ? (
                <div className="border border-[#262A33] rounded-[10px] overflow-hidden bg-[#181B22]">
                    <div className="px-4 py-2.5 border-b border-[#262A33] text-[10px] font-semibold uppercase tracking-wider text-[#565B68]">
                        Fila externo — fornecedor, saída e retorno
                    </div>
                    {ranking.length > 0 && (
                        <div className="px-4 py-3 border-b border-[#262A33] flex flex-wrap gap-2">
                            {ranking.map((r) => (
                                <span key={r.nome} className="text-[11px] px-2 py-1 rounded-[6px] border border-[#262A33] text-[#9DA2AE]">
                                    {r.nome}: {r.mediaDias != null ? `${r.mediaDias.toFixed(1)} d médios` : 'sem ciclo fechado'}
                                    {r.laAgora ? ` · ${r.laAgora} lá agora` : ''}
                                </span>
                            ))}
                        </div>
                    )}
                    {filaExterna.length === 0 ? (
                        <p className="p-4 text-sm text-[#7B808F]">Nenhum kanban de serviço externo aberto.</p>
                    ) : (
                        <>
                        {/* Cartões mobile (sem rolagem lateral) */}
                        <div className="md:hidden divide-y divide-[#262A33]">
                            {filaExterna.map(({ row, kanban: k }) => (
                                <div key={k.id} className="p-3.5 space-y-2 text-[#E7E9ED]">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0">
                                            <div className="font-medium text-sm truncate">{row.titulo}</div>
                                            <div className="text-[11px] text-[#7B808F] truncate">
                                                {k.codigo_peca}{row.cliente ? ` · ${row.cliente}` : ''}
                                            </div>
                                        </div>
                                        <span className="text-[11px] font-semibold text-[#C99A4A] shrink-0">{labelStatusExterno(k)}</span>
                                    </div>
                                    <div className="text-[11px] text-[#9DA2AE]">
                                        Fornecedor: {k.fornecedor_nome || '—'}
                                        {k.enviado_em ? ` · saiu ${String(k.enviado_em).slice(0, 10)}` : ''}
                                    </div>
                                    <div className="flex flex-wrap gap-1.5 pt-1">
                                        <button type="button" onClick={() => moverExterno(k, 'aFazer')} className="text-[11px] px-2.5 py-1 rounded border border-[#262A33] text-[#7B808F] cursor-pointer">A enviar</button>
                                        <button type="button" onClick={() => pedirNoTerceiro(k)} className="text-[11px] px-2.5 py-1 rounded border border-[#262A33] text-[#7B808F] cursor-pointer">No terceiro</button>
                                        <button type="button" onClick={() => moverExterno(k, 'concluido')} className="text-[11px] px-2.5 py-1 rounded border border-[#262A33] text-[#7B808F] cursor-pointer">Voltou</button>
                                        <button type="button" onClick={() => setFicha(row)} className="text-[11px] px-2.5 py-1 rounded border border-[#D97D3D]/40 text-[#D97D3D] cursor-pointer">Ficha</button>
                                    </div>
                                </div>
                            ))}
                        </div>
                        <div className="hidden md:block overflow-x-auto">
                            <table className="w-full text-sm text-left">
                                <thead className="text-[10px] uppercase text-[#565B68] bg-[#1F232B]">
                                    <tr>
                                        <th className="px-3 py-2 font-medium">O.S. / peça</th>
                                        <th className="px-3 py-2 font-medium">Cliente</th>
                                        <th className="px-3 py-2 font-medium">Status</th>
                                        <th className="px-3 py-2 font-medium">Fornecedor</th>
                                        <th className="px-3 py-2 font-medium">Ações</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#262A33]">
                                    {filaExterna.map(({ row, kanban: k }) => (
                                        <tr key={k.id} className="text-[#E7E9ED]">
                                            <td className="px-3 py-2.5">
                                                <div className="font-medium">{row.titulo}</div>
                                                <div className="text-[11px] text-[#7B808F]">{k.codigo_peca}</div>
                                            </td>
                                            <td className="px-3 py-2.5 text-[#9DA2AE]">{row.cliente || '—'}</td>
                                            <td className="px-3 py-2.5 text-[#C99A4A]">{labelStatusExterno(k)}</td>
                                            <td className="px-3 py-2.5 text-[#9DA2AE] text-[11px]">
                                                {k.fornecedor_nome || '—'}
                                                {k.enviado_em ? ` · saiu ${String(k.enviado_em).slice(0, 10)}` : ''}
                                            </td>
                                            <td className="px-3 py-2.5">
                                                <div className="flex flex-wrap gap-1">
                                                    <button type="button" onClick={() => moverExterno(k, 'aFazer')} className="text-[10px] px-2 py-1 rounded border border-[#262A33] text-[#7B808F] cursor-pointer">A enviar</button>
                                                    <button type="button" onClick={() => pedirNoTerceiro(k)} className="text-[10px] px-2 py-1 rounded border border-[#262A33] text-[#7B808F] cursor-pointer">No terceiro</button>
                                                    <button type="button" onClick={() => moverExterno(k, 'concluido')} className="text-[10px] px-2 py-1 rounded border border-[#262A33] text-[#7B808F] cursor-pointer">Voltou</button>
                                                    <button type="button" onClick={() => setFicha(row)} className="text-[10px] px-2 py-1 rounded border border-[#D97D3D]/40 text-[#D97D3D] cursor-pointer">Ficha</button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        </>
                    )}
                </div>
            ) : (
                <div className="border border-[#262A33] rounded-[10px] overflow-hidden bg-[#181B22]">
                    {linhas.length === 0 ? (
                        <p className="p-6 text-sm text-[#7B808F]">Nenhuma O.S. neste filtro. Crie uma O.S. ou solte o filtro.</p>
                    ) : (
                        <>
                            {/* Cartões mobile (< md) */}
                            <div className="md:hidden divide-y divide-[#262A33]">
                                {linhas.map((row) => {
                                    const motivos = motivosTravaRow(row);
                                    return (
                                        <button
                                            key={row.grupoId}
                                            type="button"
                                            onClick={() => setFicha(row)}
                                            className={`w-full text-left p-3.5 space-y-1.5 cursor-pointer hover:bg-[#1F232B]/70 ${row.atrasada ? 'bg-[rgba(200,85,88,0.06)]' : ''}`}
                                        >
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="min-w-0">
                                                    <div className="font-medium text-sm text-[#E7E9ED] truncate">{row.titulo || 'S/N'}</div>
                                                    <div className="text-[11px] text-[#7B808F] truncate">
                                                        {row.cliente || '—'} · {progressoMoldeLabel(row)}
                                                    </div>
                                                </div>
                                                {(() => {
                                                    const p = infoPrazoRow(row);
                                                    if (!p) return null;
                                                    return (
                                                        <div className="text-right shrink-0">
                                                            <div className={`text-[11px] font-mono ${p.cls}`}>{p.dataFmt}</div>
                                                            {p.label && <div className={`text-[10px] font-mono ${p.cls}`}>{p.label}</div>}
                                                        </div>
                                                    );
                                                })()}
                                            </div>
                                            <div className="text-xs text-[#9DA2AE] truncate">{ondeEstaTexto(row)}</div>
                                            {motivos.length > 0 && (
                                                <div className="flex flex-wrap gap-1 pt-0.5">
                                                    {motivos.map((m) => (
                                                        <span key={m.id} className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${m.cls}`}>
                                                            {m.label}
                                                        </span>
                                                    ))}
                                                </div>
                                            )}
                                            <div className="flex items-center justify-between text-xs pt-0.5">
                                                {(() => {
                                                    const hrs = horasRow(row);
                                                    const temOrc = Number(row.orcado) > 0;
                                                    const temCst = Number(row.custoHora) > 0;
                                                    const estOrc = temOrc && row.custoHora > Number(row.orcado);
                                                    const estHrs = !temOrc && hrs.estimadas > 0 && hrs.reais > hrs.estimadas;
                                                    return (
                                                        <>
                                                            <span className={`font-mono ${(estOrc || estHrs) ? 'text-[#C85558] font-semibold' : 'text-[#D97D3D]'}`}>
                                                                {temCst || temOrc
                                                                    ? formatarMoedaBRL(row.custoHora)
                                                                    : (hrs.reais > 0 ? formatarHoras(hrs.reais) : '0h')}
                                                            </span>
                                                            {temOrc ? (
                                                                <span className="text-[#565B68] font-mono">Orç. {formatarMoedaBRL(row.orcado)}</span>
                                                            ) : hrs.estimadas > 0 ? (
                                                                <span className="text-[#565B68] font-mono">Prev. {formatarHoras(hrs.estimadas)}</span>
                                                            ) : null}
                                                        </>
                                                    );
                                                })()}
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>

                            {/* Tabela desktop (md+) */}
                            <div className="hidden md:block overflow-x-auto">
                                <table className="w-full text-[13px] text-left">
                                <thead className="text-[10.5px] uppercase tracking-wider text-[#6E7484] bg-[#1F232B]">
                                    <tr>
                                        <th className="px-3.5 py-2.5 font-semibold">O.S.</th>
                                        <th className="px-3.5 py-2.5 font-semibold">Cliente</th>
                                        <th className="px-3.5 py-2.5 font-semibold">Prazo</th>
                                        <th className="px-3.5 py-2.5 font-semibold">Onde está</th>
                                        <th className="px-3.5 py-2.5 font-semibold">Bloqueios</th>
                                        <th className="px-3.5 py-2.5 font-semibold">Tempo (Real / Prev.)</th>
                                        <th className="px-3.5 py-2.5 font-semibold">Valor (Custo / Orç.)</th>
                                        <th className="w-8 px-2 py-2.5" aria-hidden="true" />
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#262A33]">
                                    {linhas.map((row, idx) => {
                                        const p = infoPrazoRow(row);
                                        const motivos = motivosTravaRow(row);
                                        const hrs = horasRow(row);
                                        const temOrcado = Number(row.orcado) > 0;
                                        const temCusto = Number(row.custoHora) > 0;
                                        const estourouOrcado = temOrcado && row.custoHora > Number(row.orcado);
                                        const estourouHoras = hrs.estimadas > 0 && hrs.reais > hrs.estimadas;
                                        return (
                                            <tr
                                                key={row.grupoId}
                                                onClick={() => setFicha(row)}
                                                className={`group cursor-pointer hover:bg-[#1F232B]/80 transition-colors ${row.atrasada ? 'bg-[rgba(200,85,88,0.05)]' : ''}`}
                                            >
                                                <td className="px-3.5 py-3 align-middle">
                                                    <div className="text-[13px] font-semibold text-[#E7E9ED] group-hover:text-white leading-snug">
                                                        {row.titulo || 'S/N'}
                                                    </div>
                                                    <div className="text-[11px] text-[#6E7484] mt-0.5 leading-tight">
                                                        {progressoMoldeLabel(row)}
                                                    </div>
                                                </td>
                                                <td className="px-3.5 py-3 align-middle text-[13px] text-[#B4B9C5]">
                                                    {row.cliente || '—'}
                                                </td>
                                                <td className="px-3.5 py-3 align-middle whitespace-nowrap">
                                                    {!p ? <span className="text-[#565B68]">—</span> : (
                                                        <div>
                                                            <div className={`font-mono tabular-nums text-[13px] leading-snug ${p.cls}`}>{p.dataFmt}</div>
                                                            {p.label && (
                                                                <div className={`text-[11px] font-mono tabular-nums mt-0.5 leading-tight opacity-90 ${p.cls}`}>{p.label}</div>
                                                            )}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-3.5 py-3 align-middle text-[13px] text-[#D8DCE3]">
                                                    {ondeEstaTexto(row)}
                                                </td>
                                                <td className="px-3.5 py-3 align-middle">
                                                    {motivos.length > 0 ? (
                                                        <div className="flex flex-wrap gap-1.5">
                                                            {motivos.map((m) => (
                                                                <span key={m.id} className={`text-[10.5px] font-medium px-2 py-0.5 rounded border leading-snug ${m.cls}`}>
                                                                    {m.label}
                                                                </span>
                                                            ))}
                                                        </div>
                                                    ) : (
                                                        <span className="text-[#565B68]">—</span>
                                                    )}
                                                </td>
                                                {/* Coluna dedicada de TEMPO (sempre em horas — nunca mistura com R$) */}
                                                <td className="px-3.5 py-3 align-middle whitespace-nowrap font-mono tabular-nums text-[12.5px]">
                                                    {hrs.reais > 0 || hrs.estimadas > 0 ? (
                                                        <div>
                                                            <div className={estourouHoras ? 'text-[#C85558] font-semibold leading-snug' : 'text-[#E7E9ED] font-medium leading-snug'}>
                                                                {hrs.reais > 0 ? formatarHoras(hrs.reais) : '0h'}
                                                            </div>
                                                            {hrs.estimadas > 0 && (
                                                                <div className="text-[11px] text-[#7B808F] mt-0.5 leading-tight">
                                                                    Prev. {formatarHoras(hrs.estimadas)}
                                                                </div>
                                                            )}
                                                        </div>
                                                    ) : (
                                                        <span className="text-[#565B68]">—</span>
                                                    )}
                                                </td>

                                                {/* Coluna dedicada de VALOR (sempre em R$ — nunca mistura com horas) */}
                                                <td className="px-3.5 py-3 align-middle whitespace-nowrap font-mono tabular-nums text-[12.5px]">
                                                    {(() => {
                                                        if (!temCusto && !temOrcado) {
                                                            return <span className="text-[#565B68]">—</span>;
                                                        }
                                                        const det = detalheCustoRow(row, { ...(config || {}), maquinas });
                                                        return (
                                                            <span className="relative inline-flex flex-col group/custo">
                                                                <span className={estourouOrcado ? 'text-[#C85558] font-semibold leading-snug' : 'text-[#D97D3D] font-medium leading-snug'}>
                                                                    {temCusto ? formatarMoedaBRL(row.custoHora) : 'R$ 0,00'}
                                                                </span>
                                                                {temOrcado && (
                                                                    <span className="text-[11px] text-[#7B808F] mt-0.5 leading-tight">
                                                                        Orç. {formatarMoedaBRL(row.orcado)}
                                                                    </span>
                                                                )}
                                                                <span
                                                                    role="tooltip"
                                                                    className={`pointer-events-none absolute right-0 z-30 w-max max-w-[230px] rounded-[8px] border border-[#333844] bg-[#1F232B] px-2.5 py-2 text-left font-sans shadow-xl opacity-0 transition-all duration-150 ${
                                                                        idx === 0
                                                                            ? 'top-full mt-2 translate-y-1 group-hover/custo:opacity-100 group-hover/custo:translate-y-0'
                                                                            : 'bottom-full mb-2 -translate-y-1 group-hover/custo:opacity-100 group-hover/custo:translate-y-0'
                                                                    }`}
                                                                >
                                                                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#E7E9ED]">
                                                                        {det.titulo}
                                                                    </span>
                                                                    {det.linhas.map((l, i) => (
                                                                        <span key={i} className="block text-[11px] text-[#9DA2AE] leading-snug mt-0.5 whitespace-normal">
                                                                            {l}
                                                                        </span>
                                                                    ))}
                                                                </span>
                                                            </span>
                                                        );
                                                    })()}
                                                </td>
                                                <td className="px-2 py-3 align-middle text-right text-[#565B68] group-hover:text-[#D97D3D] transition-colors">
                                                    <ChevronRight className="w-4 h-4 inline-block" />
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                            </div>
                        </>
                    )}
                </div>
            )}

            <NovaOSForm
                isOpen={novaOs}
                onClose={() => setNovaOs(false)}
                variante="avulsa"
                onIrParaMoldes={() => onNavigate?.('moldes')}
            />
            <EnviarExternoModal
                isOpen={!!envioExterno}
                onClose={() => setEnvioExterno(null)}
                fornecedores={fornecedores}
                onConfirm={(dados) => {
                    if (envioExterno) moverExterno(envioExterno, 'emCorte', dados);
                    setEnvioExterno(null);
                }}
            />

            <Modal
                isOpen={!!ficha}
                onClose={() => setFicha(null)}
                title={ficha ? `Ficha · ${ficha.titulo}` : ''}
                maxWidth="max-w-2xl"
            >
                {ficha && (
                    <div className="space-y-4">
                        <div className="flex flex-wrap gap-2 text-xs text-[#7B808F]">
                            <span>Cliente: <b className="text-[#E7E9ED]">{ficha.cliente || '—'}</b></span>
                            <span>Prazo do {ficha.isMolde ? 'molde' : 'item'}: <b className="text-[#E7E9ED]">{ficha.prazo ? String(ficha.prazo).slice(0, 10) : '—'}</b></span>
                            {ficha.orcado != null && (
                                <span>Orçado: <b className="text-[#E7E9ED]">{formatarMoedaBRL(ficha.orcado)}</b></span>
                            )}
                            <span>Custo hora: <b className="text-[#D97D3D]">{formatarMoedaBRL(ficha.custoHora)}</b></span>
                        </div>
                        <RoteiroFluxo
                            os={ficha.head}
                            irmaos={ficha.kanbans}
                            onToggleMarco={async (passoId, feito) => {
                                const base = ficha.head.roteiro || ficha.kanbans.find((k) => Array.isArray(k.roteiro) && k.roteiro.length)?.roteiro;
                                if (!Array.isArray(base) || !base.length) return;
                                const next = base.map((p) => (p.id === passoId ? { ...p, feito } : p));
                                await syncRoteiroGrupo(ficha.head, next);
                            }}
                        />
                        <ul className="space-y-2">
                            {ficha.kanbans.map((k, i) => {
                                const custo = custoHoraKanban(k, config || {});
                                const setor = k.setor;
                                const alternarEntregaFicha = async (row, entregar) => {
        if (!row || salvandoEntrega) return;
        setSalvandoEntrega(true);
        try {
            await marcarEntregueGrupo(row.kanbans, entregar);
            if (row.isMolde) {
                const cod = String(row.head?.codigo_molde || row.titulo || '').trim().toUpperCase();
                const moldeRow = (moldes || []).find((m) => String(m.codigo || '').trim().toUpperCase() === cod);
                if (moldeRow && row.tudoPronto) {
                    await updateMolde(moldeRow.id, { status: entregar ? 'entregue' : 'ativo' });
                }
            }
            notificarApp(entregar ? `${row.titulo} marcado como entregue.` : `Entrega de ${row.titulo} reaberta.`, 'sucesso');
            setFicha(null);
        } catch (err) {
            notificarApp(err?.message || 'Não foi possível atualizar a entrega.');
        } finally {
            setSalvandoEntrega(false);
        }
    };

    return (
                                    <li key={k.id} className="flex flex-col sm:flex-row sm:items-center gap-2 justify-between border border-[#262A33] rounded-[8px] px-3 py-2 bg-[#111318]">
                                        <div>
                                            <div className="text-sm text-[#E7E9ED]">
                                                {i + 1}. {k.codigo_peca} · {labelSetor(setor)}
                                            </div>
                                            <div className="text-[11px] text-[#7B808F]">
                                                {setor === 'EXTERNO' ? labelStatusExterno(k) : (k.status || '—')}
                                                {kanbanPrecisaProgramar(k) ? ' · a programar' : ''}
                                                {custo.custo > 0 ? ` · R$ ${custo.custo.toFixed(2)}` : ''}
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => verQuadro(k)}
                                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#D97D3D] cursor-pointer shrink-0"
                                        >
                                            Ver no quadro <ArrowUpRight className="w-3.5 h-3.5" />
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#262A33]">
                            <Button type="button" variant="outline" onClick={() => setFicha(null)}>Fechar</Button>
                            {ficha.entregue ? (
                                <Button
                                    type="button"
                                    variant="outline"
                                    disabled={salvandoEntrega}
                                    onClick={() => alternarEntregaFicha(ficha, false)}
                                    className="gap-1.5"
                                >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    {salvandoEntrega ? 'Salvando…' : 'Desfazer entrega'}
                                </Button>
                            ) : (ficha.pecaPronta || ficha.tudoPronto) ? (
                                <Button
                                    type="button"
                                    variant="primary"
                                    disabled={salvandoEntrega}
                                    onClick={() => alternarEntregaFicha(ficha, true)}
                                    className="gap-1.5"
                                >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    {salvandoEntrega ? 'Salvando…' : 'Marcar entregue ao cliente'}
                                </Button>
                            ) : null}
                        </div>
                    </div>
                )}
            </Modal>
        </div>
    );
}
