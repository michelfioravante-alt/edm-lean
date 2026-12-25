import React, { useMemo, useState } from 'react';
import {
    AlertTriangle, ArrowRight, Bell, CheckCircle2, Clock,
    CircleHelp, Cpu, Package, PauseCircle, Plus,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import NovaOSForm from '../components/kanban/NovaOSForm';
import { kanbanEmFila, kanbanPrecisaProgramar, labelSetor } from '../constants/osWorkflow';
import { formatarMoedaBRL } from '../utils/formatters';
import { montarHomeGerente, montarMaquinasAoVivo } from '../utils/homeGerente';

const TONE_CLS = {
    danger: 'border-[#C85558]/40 bg-[rgba(200,85,88,0.08)]',
    warn: 'border-[#C99A4A]/40 bg-[rgba(201,154,74,0.08)]',
    info: 'border-[#4A8EEF]/35 bg-[rgba(74,142,239,0.08)]',
    ok: 'border-[#262A33] bg-[#181B22]',
    neutral: 'border-[#262A33] bg-[#181B22]',
};

const VALUE_CLS = {
    danger: 'text-[#C85558]',
    warn: 'text-[#C99A4A]',
    info: 'text-[#6AA6F0]',
    ok: 'text-[#E7E9ED]',
    neutral: 'text-[#E7E9ED]',
};

const MAQ_ESTADO_CLS = {
    corte: { dot: 'bg-[#4A9D74]', badge: 'text-[#4A9D74] border-[#4A9D74]/40 bg-[#4A9D74]/10' },
    setup: { dot: 'bg-[#C99A4A]', badge: 'text-[#C99A4A] border-[#C99A4A]/40 bg-[#C99A4A]/10' },
    pausada: { dot: 'bg-[#C85558]', badge: 'text-[#C85558] border-[#C85558]/40 bg-[#C85558]/10' },
    livre: { dot: 'bg-[#565B68]', badge: 'text-[#7B808F] border-[#262A33] bg-[#111318]' },
};

function gargaloCurto(row) {
    if (row.tudoPronto) return 'Conjunto pronto';
    if (row.passoAberto?.kind === 'marco') return `${row.passoAberto.label} (marco)`;
    const g = row.passoAberto?.os || row.gargalo;
    if (!g) return '—';
    const extra = kanbanPrecisaProgramar(g) ? ' · a programar' : '';
    return `${labelSetor(g.setor)} — ${g.codigo_peca || 'kanban'}${extra}`;
}

function QueueCard({ titulo, vazio, itens, onOpen, onVerTodas }) {
    return (
        <div className="border border-[#262A33] rounded-[10px] bg-[#181B22] flex flex-col min-h-[220px]">
            <div className="px-3.5 py-2.5 border-b border-[#262A33] flex items-center justify-between gap-2">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#9DA2AE]">{titulo}</h3>
                <button type="button" onClick={onVerTodas} className="text-[10px] text-[#D97D3D] font-semibold cursor-pointer hover:underline">
                    Ver todas
                </button>
            </div>
            {itens.length === 0 ? (
                <p className="p-4 text-sm text-[#7B808F]">{vazio}</p>
            ) : (
                <ul className="divide-y divide-[#262A33]">
                    {itens.map((row) => (
                        <li key={row.grupoId}>
                            <button
                                type="button"
                                onClick={() => onOpen(row)}
                                className="w-full text-left px-3.5 py-2.5 hover:bg-[#1F232B] cursor-pointer"
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <span className="text-sm text-[#E7E9ED] font-medium truncate">{row.titulo || 'S/N'}</span>
                                    {row.atrasada ? (
                                        <span className="shrink-0 text-[9px] uppercase font-semibold text-[#C85558]">Atraso</span>
                                    ) : null}
                                </div>
                                <p className="text-[11px] text-[#7B808F] truncate mt-0.5">{row.cliente || '—'}</p>
                                <p className="text-[11px] text-[#9DA2AE] truncate mt-0.5">{gargaloCurto(row)}</p>
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

const FILTROS_SETOR = [
    { id: 'TODOS', label: 'Todos' },
    { id: 'EDM_FIO', label: 'Fio' },
    { id: 'CNC', label: 'CNC' },
    { id: 'CONVENCIONAL', label: 'Convencional' },
    { id: 'EXTERNO', label: 'Externo' },
];

function ChaoAgoraPainel({ faixa, onSetor, setorFiltro }) {
    const todas = [
        { id: 'CNC', label: 'CNC', nums: [faixa.cnc.fila, faixa.cnc.setup, faixa.cnc.maquina, faixa.cnc.afericao] },
        { id: 'EDM_FIO', label: 'Eletrofio', nums: [faixa.edm.fila, faixa.edm.setup, faixa.edm.maquina, faixa.edm.afericao] },
        { id: 'CONVENCIONAL', label: 'Convencional', nums: [faixa.conv.fila, faixa.conv.setup, faixa.conv.maquina, faixa.conv.afericao] },
        { id: 'EXTERNO', label: 'Externo', nums: [faixa.ext.fila, faixa.ext.la, faixa.ext.volta] },
    ];
    const linhas = setorFiltro && setorFiltro !== 'TODOS'
        ? todas.filter((l) => l.id === setorFiltro)
        : todas;

    return (
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-[11px] text-[#565B68]">
            <span className="text-[10px] uppercase tracking-wider text-[#7B808F]">
                Chão <span className="normal-case text-[#565B68]">(Fila · Setup · Corte · Insp.)</span>
            </span>
            {linhas.map((l) => (
                <button
                    key={l.id}
                    type="button"
                    onClick={() => onSetor(l.id)}
                    title={`Abrir Kanban de ${l.label}`}
                    className="inline-flex items-baseline gap-1.5 hover:text-[#9DA2AE] transition-colors cursor-pointer"
                >
                    <span>{l.label}</span>
                    <span className="font-mono tabular-nums">
                        {l.nums.map((n, i) => (
                            <React.Fragment key={i}>
                                {i > 0 ? <span className="text-[#333844] mx-0.5">·</span> : null}
                                <span className={n > 0 ? 'text-[#9DA2AE] font-semibold' : ''}>{n}</span>
                            </React.Fragment>
                        ))}
                    </span>
                </button>
            ))}
        </div>
    );
}

export default function HomeGerente({ onNavigate }) {
    const kanban = useAppStore((s) => s.kanban);
    const estoque = useAppStore((s) => s.estoque);
    const maquinas = useAppStore((s) => s.maquinas);
    const config = useAppStore((s) => s.configuracoesGlobais);
    const irParaKanban = useAppStore((s) => s.irParaKanban);
    const setActiveSector = useAppStore((s) => s.setActiveSector);
    const pedirFiltroCarteira = useAppStore((s) => s.pedirFiltroCarteira);
    const setMoldeDeepLinkCodigo = useAppStore((s) => s.setMoldeDeepLinkCodigo);
    const setOsDeepLinkId = useAppStore((s) => s.setOsDeepLinkId);
    const setProgramarOsDeepLinkId = useAppStore((s) => s.setProgramarOsDeepLinkId);
    const [novaOs, setNovaOs] = useState(false);
    const [setorFiltro, setSetorFiltro] = useState('TODOS');

    const painel = useMemo(
        () => montarHomeGerente(kanban, estoque, { ...(config || {}), maquinas }, setorFiltro),
        [kanban, estoque, config, maquinas, setorFiltro],
    );

    const maquinasAoVivo = useMemo(
        () => montarMaquinasAoVivo(maquinas, kanban, setorFiltro),
        [maquinas, kanban, setorFiltro],
    );

    const setorParaCarteira = setorFiltro !== 'TODOS' ? setorFiltro : null;

    const irCarteira = (filtro, fichaGrupoId = null) => {
        pedirFiltroCarteira(filtro || 'todas', setorParaCarteira, fichaGrupoId);
        onNavigate?.('carteira');
    };

    const abrirMolde = (codigo) => {
        if (codigo) setMoldeDeepLinkCodigo(String(codigo).trim().toUpperCase());
        onNavigate?.('moldes');
    };

    const openBoard = (os) => {
        if (os && kanbanEmFila(os) && os.codigo_molde) {
            abrirMolde(os.codigo_molde);
            return;
        }
        if (os) irParaKanban(os);
        onNavigate?.('kanban');
    };

    const abrirRow = (row) => {
        const alvo = row.gargalo || row.head;
        if (row.isMolde && (!alvo || kanbanEmFila(alvo))) {
            abrirMolde(row.head?.codigo_molde || row.titulo);
            return;
        }
        openBoard(alvo);
    };

    const clicarKpi = (kpi) => {
        if (kpi.view === 'dashboard') {
            onNavigate?.('dashboard');
            return;
        }
        if (kpi.view === 'kanban') {
            if (setorFiltro !== 'TODOS') {
                setActiveSector(setorFiltro);
            } else {
                // Escolhe automaticamente o primeiro setor que realmente tem máquina operando agora
                const ativa = (kanban.emCorte || []).find((o) => o.setor && o.setor !== 'EXTERNO')
                    || (kanban.setup || []).find((o) => o.setor && o.setor !== 'EXTERNO');
                if (ativa?.setor) setActiveSector(ativa.setor);
            }
            onNavigate?.('kanban');
            return;
        }
        irCarteira(kpi.filtroCarteira);
    };

    const openSetorKanban = (setor) => {
        setActiveSector(setor);
        onNavigate?.('kanban');
    };

    const onAlertClick = (aviso) => {
        if (aviso.view === 'estoque') {
            onNavigate?.('estoque');
            return;
        }
        if (aviso.view === 'carteira') {
            irCarteira(aviso.filtroCarteira, aviso.fichaGrupoId || null);
            return;
        }
        if (aviso.abrirFicha && aviso.os?.id) {
            setOsDeepLinkId(aviso.os.id);
            onNavigate?.('kanban');
            return;
        }
        if (aviso.abrirProgramar && aviso.os?.id) {
            if (kanbanEmFila(aviso.os) && aviso.os.codigo_molde) {
                abrirMolde(aviso.os.codigo_molde);
                return;
            }
            setProgramarOsDeepLinkId(aviso.os.id);
            onNavigate?.('kanban');
            return;
        }
        if (aviso.os && kanbanEmFila(aviso.os) && aviso.os.codigo_molde) {
            abrirMolde(aviso.os.codigo_molde);
            return;
        }
        openBoard(aviso.os);
    };

    const hojeRaw = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
    const hoje = hojeRaw.charAt(0).toUpperCase() + hojeRaw.slice(1);

    return (
        <div className="flex flex-col gap-4 pb-4">
            <div className="flex flex-col gap-3 border-b border-[#262A33] pb-3">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                    <div>
                        <h1 className="font-['Space_Grotesk'] text-lg font-semibold text-[#E7E9ED]">Início</h1>
                        <p className="text-xs text-[#7B808F] mt-1">{hoje} · o que precisa da sua atenção agora</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => irCarteira('todas')}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[7px] border border-[#333844] text-[#9DA2AE] hover:text-[#E7E9ED] text-xs font-semibold cursor-pointer"
                        >
                            Ordens de Serviço
                        </button>
                        <button
                            type="button"
                            onClick={() => setNovaOs(true)}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[7px] bg-[#D97D3D] text-[#111318] text-xs font-semibold cursor-pointer"
                        >
                            <Plus className="w-4 h-4" /> Nova O.S.
                        </button>
                    </div>
                </div>

                {/* Filtro por setor */}
                <div className="selector-bar py-0.5">
                    {FILTROS_SETOR.map((s) => (
                        <button
                            key={s.id}
                            type="button"
                            onClick={() => setSetorFiltro(s.id)}
                            className={`sel-btn ${setorFiltro === s.id ? 'active' : ''}`}
                        >
                            {s.label}
                        </button>
                    ))}
                </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-2.5">
                {painel.kpis.map((kpi) => (
                    <button
                        key={kpi.id}
                        type="button"
                        onClick={() => clicarKpi(kpi)}
                        className={`text-left rounded-[10px] border px-3 py-3 cursor-pointer hover:border-[#333844] transition-colors ${TONE_CLS[kpi.tone] || TONE_CLS.neutral}`}
                    >
                        <div className="flex items-start justify-between gap-1.5">
                            <div className="text-[10px] uppercase tracking-wider text-[#7B808F] font-semibold leading-snug">{kpi.label}</div>
                            {kpi.legend ? (
                                <span
                                    className="relative shrink-0 group/wip"
                                    title=""
                                    onClick={(e) => e.stopPropagation()}
                                    onPointerDown={(e) => e.stopPropagation()}
                                >
                                    <CircleHelp className="w-3.5 h-3.5 text-[#7B808F] hover:text-[#E7E9ED]" />
                                    <span
                                        role="tooltip"
                                        className="pointer-events-none absolute right-0 top-full z-30 mt-1.5 w-[220px] rounded-[8px] border border-[#333844] bg-[#1F232B] px-2.5 py-2 text-[10px] font-normal normal-case tracking-normal text-[#C5C8D0] leading-snug shadow-lg opacity-0 translate-y-0.5 group-hover/wip:opacity-100 group-focus-within/wip:opacity-100 transition-opacity"
                                    >
                                        {kpi.legend}
                                    </span>
                                </span>
                            ) : null}
                        </div>
                        <div className={`mt-1.5 text-xl font-semibold font-mono ${VALUE_CLS[kpi.tone] || VALUE_CLS.neutral}`}>
                            {kpi.money ? formatarMoedaBRL(kpi.value) : kpi.value}
                        </div>
                        <div className="text-[10px] text-[#565B68] mt-1 leading-snug">{kpi.hint}</div>
                    </button>
                ))}
            </div>

            <ChaoAgoraPainel faixa={painel.faixa} onSetor={openSetorKanban} setorFiltro={setorFiltro} />

            {/* VISÃO MÁQUINAS AO VIVO */}
            {maquinasAoVivo.length > 0 && (
                <div className="border border-[#262A33] rounded-[10px] bg-[#181B22] overflow-hidden">
                    <div className="px-3.5 py-2.5 border-b border-[#262A33] flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                            <Cpu className="w-3.5 h-3.5 text-[#4A9D74]" />
                            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#9DA2AE]">Máquinas ao vivo</h2>
                        </div>
                        <span className="text-[10px] font-mono text-[#565B68]">
                            {maquinasAoVivo.filter((m) => m.estado !== 'livre').length}/{maquinasAoVivo.length} ocupadas
                        </span>
                    </div>
                    <div className="p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                        {maquinasAoVivo.map((m) => {
                            const st = MAQ_ESTADO_CLS[m.estado] || MAQ_ESTADO_CLS.livre;
                            return (
                                <button
                                    key={m.id}
                                    type="button"
                                    title={m.especificacao ? `${m.nome} · ${m.especificacao} (${m.horasDia}h/dia)` : `${m.nome} (${m.horasDia}h/dia)`}
                                    onClick={() => (m.os ? openBoard(m.os) : openSetorKanban(m.setor))}
                                    className="text-left p-2.5 rounded-lg border border-[#262A33] bg-[#111318] hover:border-[#333844] transition-colors cursor-pointer flex flex-col gap-1.5"
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-xs font-semibold text-[#E7E9ED] truncate flex items-center gap-1.5">
                                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${st.dot}`} />
                                            {m.nome}
                                        </span>
                                        <span className="text-[9px] font-mono uppercase text-[#565B68] shrink-0">{labelSetor(m.setor)}</span>
                                    </div>
                                    <span className={`self-start text-[10px] font-semibold px-1.5 py-0.5 rounded border truncate max-w-full ${st.badge}`}>
                                        {m.label}
                                    </span>
                                    {m.os ? (
                                        <p className="text-[11px] text-[#9DA2AE] truncate">
                                            <strong className="text-[#E7E9ED]">{m.os.codigo_peca || 'O.S.'}</strong>
                                            {m.os.operador_atual ? ` · ${m.os.operador_atual}` : ''}
                                        </p>
                                    ) : (
                                        <p className="text-[11px] text-[#565B68]">Disponível para setup</p>
                                    )}
                                </button>
                            );
                        })}
                    </div>
                </div>
            )}

            <div className="grid grid-cols-1 xl:grid-cols-5 gap-4">
                <div className="xl:col-span-2 border border-[#262A33] rounded-[10px] bg-[#181B22]">
                    <div className="px-3.5 py-2.5 border-b border-[#262A33] flex items-center gap-2">
                        <Bell className="w-3.5 h-3.5 text-[#D97D3D]" />
                        <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#9DA2AE]">Avisos automáticos</h2>
                        <span className="ml-auto text-[10px] font-mono text-[#565B68]">{painel.avisos.length}</span>
                    </div>
                    {painel.avisos.length === 0 ? (
                        <div className="p-6 flex flex-col items-center text-center gap-2">
                            <CheckCircle2 className="w-8 h-8 text-[#4A9D74]" />
                            <p className="text-sm text-[#E7E9ED] font-medium">Chão sob controle</p>
                            <p className="text-xs text-[#7B808F]">Sem atraso, parada longa, CAM pendente nem estoque crítico.</p>
                        </div>
                    ) : (
                        <ul className="divide-y divide-[#262A33] max-h-[420px] overflow-y-auto">
                            {painel.avisos.map((a) => (
                                <li key={a.id}>
                                    <button
                                        type="button"
                                        onClick={() => onAlertClick(a)}
                                        className="w-full text-left px-3.5 py-2.5 hover:bg-[#1F232B] cursor-pointer flex gap-2.5"
                                    >
                                        <span className={`mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${
                                            a.sev === 'red' ? 'bg-[#C85558]' : a.sev === 'amber' ? 'bg-[#C99A4A]' : 'bg-[#5B8DEF]'
                                        }`} />
                                        <div className="min-w-0 flex-1">
                                            <p className="text-sm text-[#E7E9ED] leading-snug">{a.titulo}</p>
                                            {a.detalhe ? <p className="text-[11px] text-[#7B808F] mt-0.5 truncate">{a.detalhe}</p> : null}
                                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#D97D3D] mt-1">
                                                {a.acao} <ArrowRight className="w-3 h-3" />
                                            </span>
                                        </div>
                                        {a.view === 'estoque' ? <Package className="w-3.5 h-3.5 text-[#C99A4A] shrink-0 mt-0.5" /> : null}
                                        {a.sev === 'red' && a.view !== 'estoque' ? <AlertTriangle className="w-3.5 h-3.5 text-[#C85558] shrink-0 mt-0.5" /> : null}
                                        {a.id.startsWith('pausa-') ? <PauseCircle className="w-3.5 h-3.5 text-[#C99A4A] shrink-0 mt-0.5" /> : null}
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>

                <div className="xl:col-span-3 grid grid-cols-1 md:grid-cols-3 gap-3">
                    <QueueCard
                        titulo="Atrasando / vence hoje"
                        vazio="Nenhum prazo no vermelho hoje."
                        itens={painel.filas.prazo}
                        onOpen={abrirRow}
                        onVerTodas={() => irCarteira('atrasando')}
                    />
                    <QueueCard
                        titulo="Travadas"
                        vazio="Nada parado em CAM, pausa ou terceiro."
                        itens={painel.filas.travadas}
                        onOpen={abrirRow}
                        onVerTodas={() => irCarteira('travadas')}
                    />
                    <QueueCard
                        titulo="Pronto / a cobrar"
                        vazio="Nenhuma peça pronta para retirada."
                        itens={painel.filas.prontas}
                        onOpen={(row) => irCarteira('peca_pronta', row.grupoId)}
                        onVerTodas={() => irCarteira('peca_pronta')}
                    />
                </div>
            </div>

            <p className="text-[10px] text-[#565B68] flex items-center gap-1.5">
                <Clock className="w-3 h-3" />
                Histórico completo fica em Histórico de O.S. · Gráficos do mês ficam em Indicadores.
            </p>

            <NovaOSForm
                isOpen={novaOs}
                onClose={() => setNovaOs(false)}
                variante="avulsa"
                onIrParaMoldes={() => onNavigate?.('moldes')}
            />
        </div>
    );
}
