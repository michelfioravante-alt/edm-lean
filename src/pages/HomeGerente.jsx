import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
    AlertTriangle, ArrowRight, Bell, CheckCircle2, Clock,
    CircleHelp, Cpu, DollarSign, Moon, Package, PauseCircle, Plus, Sun, Sunset, Truck, Wrench, X,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { useAuthStore } from '../store/useAuthStore';
import NovaOSForm from '../components/kanban/NovaOSForm';
import { diasEntre, kanbanEmFila, kanbanPrecisaProgramar, labelSetor } from '../constants/osWorkflow';
import { formatarMoedaBRL } from '../utils/formatters';
import { formatarDuracaoCurta, montarFiltrosSetorHome, montarHomeGerente, montarMaquinasAoVivo } from '../utils/homeGerente';

const VALUE_CLS = {
    danger: 'text-[#C85558]',
    warn: 'text-[#D97D3D]',
    info: 'text-[#6AA6F0]',
    ok: 'text-[#4A9D74]',
    neutral: 'text-[#E7E9ED]',
};

const MAQ_ESTADO_CLS = {
    corte: { dot: 'bg-[#4A9D74]', badge: 'text-[#4A9D74] border-[#4A9D74]/40 bg-[#4A9D74]/10' },
    setup: { dot: 'bg-[#C99A4A]', badge: 'text-[#C99A4A] border-[#C99A4A]/40 bg-[#C99A4A]/10' },
    pausada: { dot: 'bg-[#C85558]', badge: 'text-[#C85558] border-[#C85558]/40 bg-[#C85558]/10' },
    livre: { dot: 'bg-[#565B68]', badge: 'text-[#7B808F] border-[#262A33] bg-[#111318]' },
};

function saudacaoAtual() {
    const h = new Date().getHours();
    if (h >= 5 && h < 12) return { texto: 'Bom dia', Icon: Sun };
    if (h >= 12 && h < 18) return { texto: 'Boa tarde', Icon: Sunset };
    return { texto: 'Boa noite', Icon: Moon };
}

function primeiroNome(userName, email) {
    const raw = String(userName || '').trim();
    if (raw) return raw.split(/\s+/)[0];
    if (email) {
        const prefix = String(email).split('@')[0].split(/[._-]/)[0];
        if (prefix) return prefix.charAt(0).toUpperCase() + prefix.slice(1);
    }
    return '';
}

function gargaloCurto(row) {
    if (row.tudoPronto) return 'Conjunto pronto';
    if (row.passoAberto?.kind === 'marco') return `${row.passoAberto.label} (marco)`;
    const g = row.passoAberto?.os || row.gargalo;
    if (!g) return '—';
    const extra = kanbanPrecisaProgramar(g) ? ' · a programar' : '';
    return `${labelSetor(g.setor)} — ${g.codigo_peca || 'kanban'}${extra}`;
}

function motivoTrava(row) {
    if (row.gargalo?.is_pausado) return { label: 'Pausada', cls: 'text-[#C85558] border-[#C85558]/35 bg-[#C85558]/10' };
    if (row.emTerceiro) return { label: 'No 3º', cls: 'text-[#C99A4A] border-[#C99A4A]/35 bg-[#C99A4A]/10' };
    if (row.aProgramar || kanbanPrecisaProgramar(row.gargalo)) return { label: 'CAM', cls: 'text-[#C99A4A] border-[#C99A4A]/35 bg-[#C99A4A]/10' };
    return null;
}

export default function HomeGerente({ onNavigate }) {
    const kanban = useAppStore((s) => s.kanban);
    const estoque = useAppStore((s) => s.estoque);
    const ferramental = useAppStore((s) => s.ferramental);
    const maquinas = useAppStore((s) => s.maquinas);
    const config = useAppStore((s) => s.configuracoesGlobais);
    const irParaKanban = useAppStore((s) => s.irParaKanban);
    const setActiveSector = useAppStore((s) => s.setActiveSector);
    const pedirFiltroCarteira = useAppStore((s) => s.pedirFiltroCarteira);
    const setMoldeDeepLinkCodigo = useAppStore((s) => s.setMoldeDeepLinkCodigo);
    const setOsDeepLinkId = useAppStore((s) => s.setOsDeepLinkId);
    const setProgramarOsDeepLinkId = useAppStore((s) => s.setProgramarOsDeepLinkId);

    const userName = useAuthStore((s) => s.userName);
    const userEmail = useAuthStore((s) => s.user?.email);

    const [novaOs, setNovaOs] = useState(false);
    const [wipModalOpen, setWipModalOpen] = useState(false);
    const [setorFiltro, setSetorFiltro] = useState('TODOS');
    const [abaAtencao, setAbaAtencao] = useState('alertas'); // 'alertas' | 'atrasos' | 'entregas'
    const [legendaAbertaId, setLegendaAbertaId] = useState(null);
    const [agoraMs, setAgoraMs] = useState(() => Date.now());

    useEffect(() => {
        const id = setInterval(() => setAgoraMs(Date.now()), 60000);
        return () => clearInterval(id);
    }, []);

    const filtrosSetor = useMemo(
        () => montarFiltrosSetorHome(maquinas, kanban),
        [maquinas, kanban],
    );

    useEffect(() => {
        if (setorFiltro !== 'TODOS' && !filtrosSetor.some((s) => s.id === setorFiltro)) {
            setSetorFiltro('TODOS');
        }
    }, [setorFiltro, filtrosSetor]);

    const painel = useMemo(
        () => montarHomeGerente(kanban, estoque, { ...(config || {}), maquinas }, setorFiltro, ferramental),
        [kanban, estoque, config, maquinas, setorFiltro, ferramental],
    );

    const maquinasAoVivo = useMemo(
        () => montarMaquinasAoVivo(maquinas, kanban, setorFiltro, agoraMs),
        [maquinas, kanban, setorFiltro, agoraMs],
    );

    // Só oculta "R$ no chão" quando nenhuma máquina da fábrica tem R$/h cadastrado
    // (evita o card aparecer/sumir e fazer a tela sambar ao trocar de setor)
    const fabricaTemTarifa = useMemo(
        () => (maquinas || []).some((m) => Number(m.custo_hora) > 0),
        [maquinas],
    );
    const kpisVisiveis = useMemo(
        () => (painel.kpis || []).filter((k) => !(k.money && !fabricaTemTarifa)),
        [painel.kpis, fabricaTemTarifa],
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
        if (kpi.abrirModalWip) {
            setWipModalOpen(true);
            return;
        }
        if (kpi.view === 'dashboard' || kpi.view === 'registros') {
            onNavigate?.(kpi.view);
            return;
        }
        if (kpi.view === 'kanban') {
            if (setorFiltro !== 'TODOS') {
                setActiveSector(setorFiltro);
            } else {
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
        if (aviso.view === 'ferramental') {
            onNavigate?.('ferramental');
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

    const { texto: saudacao, Icon: SaudacaoIcon } = saudacaoAtual();
    const nome = primeiroNome(userName, userEmail);
    const hojeRaw = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
    const hoje = hojeRaw.charAt(0).toUpperCase() + hojeRaw.slice(1);

    const maquinasOcupadas = maquinasAoVivo.filter((m) => m.estado !== 'livre').length;
    const totalAtrasosETravadas = (painel.filas.prazo?.length || 0) + (painel.filas.travadas?.length || 0);
    const totalEntregas = painel.filas.prontas?.length || 0;

    // Peças externas ao vivo (quando filtro = EXTERNO)
    const { externasNoTerceiro, externasAEnviar } = useMemo(() => {
        const noTerceiro = [...(kanban?.emCorte || []), ...(kanban?.afericao || [])]
            .filter((o) => o.setor === 'EXTERNO' && !kanbanEmFila(o));
        const aEnviar = [...(kanban?.aFazer || []), ...(kanban?.setup || [])]
            .filter((o) => o.setor === 'EXTERNO' && !kanbanEmFila(o));
        return { externasNoTerceiro: noTerceiro, externasAEnviar: aEnviar };
    }, [kanban]);
    const isExternoView = setorFiltro === 'EXTERNO';

    return (
        <div className="flex flex-col gap-4 pb-6">
            {/* 1. Banner de boas-vindas executivo */}
            <div className="relative overflow-hidden rounded-[12px] border border-[#262A33] bg-[#181B22] px-4 py-5 sm:px-8 sm:py-9">
                <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-10 -top-14 h-64 w-[420px] rounded-full bg-[#D97D3D]/16 blur-3xl"
                />
                <div
                    aria-hidden="true"
                    className="pointer-events-none absolute left-0 top-0 bottom-0 w-1.5 bg-gradient-to-b from-[#D97D3D] via-[#D97D3D]/60 to-transparent"
                />
                <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="min-w-0">
                        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D97D3D]">
                            <SaudacaoIcon className="w-4 h-4 shrink-0" />
                            <span>{hoje}</span>
                        </div>
                        <h1 className="font-['Space_Grotesk'] text-2xl sm:text-[32px] font-bold tracking-tight text-[#E7E9ED] mt-1.5 leading-tight break-words">
                            {saudacao}{nome ? `, ${nome}` : ''}
                        </h1>
                        <p className="text-sm text-[#7B808F] mt-2">
                            {isExternoView
                                ? `${externasNoTerceiro.length} peça${externasNoTerceiro.length !== 1 ? 's' : ''} no terceiro · ${externasAEnviar.length} aguardando envio`
                                : maquinasAoVivo.length > 0
                                    ? `${maquinasOcupadas} de ${maquinasAoVivo.length} máquinas operando agora`
                                    : 'Painel operacional da fábrica'}
                            {painel.avisos.length > 0
                                ? ` · ${painel.avisos.length} aviso${painel.avisos.length > 1 ? 's' : ''} precisando de atenção`
                                : ' · chão sob controle'}
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                        <button
                            type="button"
                            onClick={() => setNovaOs(true)}
                            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-[8px] bg-[#D97D3D] hover:bg-[#c46d32] text-[#111318] text-[13px] font-semibold cursor-pointer transition-colors shadow-sm"
                        >
                            <Plus className="w-4 h-4" /> Nova O.S.
                        </button>
                    </div>
                </div>
            </div>

            {/* 2. KPIs sóbrios (sempre em 1 linha limpa no desktop — sem card sobrando embaixo) */}
            <div className={`grid grid-cols-2 sm:grid-cols-3 ${
                kpisVisiveis.length >= 6
                    ? 'xl:grid-cols-6'
                    : kpisVisiveis.length >= 5
                        ? 'xl:grid-cols-5'
                        : 'xl:grid-cols-4'
            } gap-2.5`}>
                {kpisVisiveis.map((kpi) => {
                    const legendaAberta = legendaAbertaId === kpi.id;
                    const temDestaque = Number(kpi.value) > 0;
                    const corValor = temDestaque ? (VALUE_CLS[kpi.tone] || VALUE_CLS.neutral) : 'text-[#E7E9ED]';
                    return (
                        <button
                            key={kpi.id}
                            type="button"
                            onClick={() => clicarKpi(kpi)}
                            className="min-w-0 text-left rounded-[10px] border border-[#262A33] bg-[#181B22] hover:border-[#333844] px-3.5 py-3 cursor-pointer transition-colors"
                        >
                            <div className="flex items-start justify-between gap-1.5">
                                <div className="text-[10px] uppercase tracking-wider text-[#7B808F] font-semibold leading-snug">
                                    {kpi.label}
                                </div>
                                {kpi.legend ? (
                                    <span
                                        role="button"
                                        tabIndex={0}
                                        aria-label="Explicação do indicador"
                                        className="relative shrink-0 group/wip"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setLegendaAbertaId((prev) => (prev === kpi.id ? null : kpi.id));
                                        }}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter' || e.key === ' ') {
                                                e.preventDefault();
                                                e.stopPropagation();
                                                setLegendaAbertaId((prev) => (prev === kpi.id ? null : kpi.id));
                                            }
                                        }}
                                        onPointerDown={(e) => e.stopPropagation()}
                                    >
                                        <CircleHelp className="w-3.5 h-3.5 text-[#7B808F] hover:text-[#E7E9ED]" />
                                        <span
                                            role="tooltip"
                                            className={`pointer-events-none absolute right-0 top-full z-30 mt-1.5 w-[min(230px,calc(100vw-2rem))] rounded-[8px] border border-[#333844] bg-[#1F232B] px-2.5 py-2 text-[10px] font-normal normal-case tracking-normal text-[#C5C8D0] leading-snug shadow-lg transition-opacity ${
                                                legendaAberta
                                                    ? 'opacity-100 translate-y-0'
                                                    : 'opacity-0 translate-y-0.5 group-hover/wip:opacity-100 group-focus-within/wip:opacity-100'
                                            }`}
                                        >
                                            {kpi.legend}
                                        </span>
                                    </span>
                                ) : null}
                            </div>
                            <div className={`mt-1 ${kpi.money ? 'text-lg' : 'text-xl'} font-semibold font-mono tabular-nums truncate leading-7 ${corValor}`}>
                                {kpi.money ? formatarMoedaBRL(kpi.value) : kpi.value}
                            </div>
                            <div className="text-[10.5px] text-[#565B68] mt-0.5 leading-snug truncate">{kpi.hint}</div>
                        </button>
                    );
                })}
            </div>

            {/* 3. Filtro de setor (padrão segmentado abaixo dos KPIs) */}
            {filtrosSetor.length > 2 && (
                <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#111318] border border-[#262A33] rounded-[8px] self-start">
                    {filtrosSetor.map((s) => {
                        const ativo = setorFiltro === s.id;
                        return (
                            <button
                                key={s.id}
                                type="button"
                                onClick={() => setSetorFiltro(s.id)}
                                className={`inline-flex items-center px-3 py-1.5 rounded-[6px] text-xs font-semibold transition-colors cursor-pointer ${
                                    ativo
                                        ? 'bg-[#D97D3D] text-[#111318]'
                                        : 'text-[#7B808F] hover:text-[#E7E9ED]'
                                }`}
                            >
                                {s.label}
                            </button>
                        );
                    })}
                </div>
            )}

            {/* 4. Corpo principal em 2 colunas equilibradas: Máquinas ao vivo (esq) + Atenção & Pendências (dir) */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
                {/* Coluna Esquerda: Máquinas ao vivo (ou Serviços Externos quando filtro = Externo) */}
                {isExternoView ? (
                    <section className="xl:col-span-7 border border-[#262A33] rounded-[10px] bg-[#181B22] overflow-hidden">
                        <div className="px-4 py-2.5 border-b border-[#262A33] flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                                <Truck className="w-3.5 h-3.5 text-[#D97D3D]" />
                                <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#9DA2AE]">Peças em serviço externo</h2>
                            </div>
                            <button
                                type="button"
                                onClick={() => openSetorKanban('EXTERNO')}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#D97D3D] hover:underline cursor-pointer"
                            >
                                Abrir Kanban Externo <ArrowRight className="w-3 h-3" />
                            </button>
                        </div>

                        {externasNoTerceiro.length === 0 && externasAEnviar.length === 0 ? (
                            <div className="p-8 text-center text-xs text-[#565B68]">
                                Nenhuma peça aguardando envio ou no terceiro no momento.
                            </div>
                        ) : (
                            <div className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                {externasNoTerceiro.map((os) => {
                                    const diasFora = os.enviado_em ? Math.max(0, Math.round(diasEntre(os.enviado_em, null) || 0)) : null;
                                    return (
                                        <button
                                            key={os.id}
                                            type="button"
                                            onClick={() => openBoard(os)}
                                            className="text-left p-3 rounded-[8px] border border-[#262A33] bg-[#111318] hover:border-[#D97D3D]/50 transition-colors cursor-pointer flex flex-col gap-1.5"
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-[13px] font-semibold text-[#E7E9ED] truncate flex items-center gap-1.5">
                                                    <span className="w-2 h-2 rounded-full shrink-0 bg-[#D97D3D]" />
                                                    {os.fornecedor_nome || 'Fornecedor externo'}
                                                </span>
                                                <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded border border-[#C99A4A]/40 bg-[#C99A4A]/10 text-[#C99A4A] shrink-0">
                                                    No terceiro
                                                </span>
                                            </div>
                                            <p className="text-xs text-[#9DA2AE] truncate">
                                                <strong className="text-[#E7E9ED]">{os.codigo_peca || 'O.S.'}</strong>
                                                {os.cliente ? ` · ${os.cliente}` : ''}
                                            </p>
                                            <div className="flex items-center justify-between text-[11px] font-mono text-[#7B808F]">
                                                <span>{os.codigo_molde || 'Peça avulsa'}</span>
                                                {diasFora != null && (
                                                    <span className="text-[#D97D3D] font-semibold">
                                                        {diasFora === 0 ? 'saiu hoje' : `há ${diasFora}d fora`}
                                                    </span>
                                                )}
                                            </div>
                                        </button>
                                    );
                                })}

                                {externasAEnviar.map((os) => (
                                    <button
                                        key={os.id}
                                        type="button"
                                        onClick={() => openBoard(os)}
                                        className="text-left p-3 rounded-[8px] border border-[#262A33] bg-[#111318] hover:border-[#D97D3D]/50 transition-colors cursor-pointer flex flex-col gap-1.5"
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-[13px] font-semibold text-[#E7E9ED] truncate flex items-center gap-1.5">
                                                <span className="w-2 h-2 rounded-full shrink-0 bg-[#565B68]" />
                                                {os.fornecedor_nome || 'A definir fornecedor'}
                                            </span>
                                            <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded border border-[#262A33] bg-[#181B22] text-[#9DA2AE] shrink-0">
                                                A enviar
                                            </span>
                                        </div>
                                        <p className="text-xs text-[#9DA2AE] truncate">
                                            <strong className="text-[#E7E9ED]">{os.codigo_peca || 'O.S.'}</strong>
                                            {os.cliente ? ` · ${os.cliente}` : ''}
                                        </p>
                                        <p className="text-[11px] text-[#565B68]">
                                            {os.codigo_molde ? `Molde ${os.codigo_molde} · ` : ''}Pronta para despacho
                                        </p>
                                    </button>
                                ))}
                            </div>
                        )}
                    </section>
                ) : (
                <section className="xl:col-span-7 border border-[#262A33] rounded-[10px] bg-[#181B22] overflow-hidden">
                    <div className="px-4 py-2.5 border-b border-[#262A33] flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                            <Cpu className="w-3.5 h-3.5 text-[#4A9D74]" />
                            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#9DA2AE]">Máquinas ao vivo</h2>
                        </div>
                        <span className="text-[11px] font-mono text-[#7B808F]">
                            {maquinasOcupadas}/{maquinasAoVivo.length} ocupadas
                        </span>
                    </div>

                    {maquinasAoVivo.length === 0 ? (
                        <div className="p-8 text-center text-xs text-[#565B68]">
                            Nenhuma máquina cadastrada neste setor.
                        </div>
                    ) : (
                        <div className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {maquinasAoVivo.map((m) => {
                                const st = MAQ_ESTADO_CLS[m.estado] || MAQ_ESTADO_CLS.livre;
                                const mostrarTempo = m.os && (m.horasDecorridas > 0 || m.horasEstimadas > 0);
                                return (
                                    <button
                                        key={m.id}
                                        type="button"
                                        onClick={() => (m.os ? openBoard(m.os) : openSetorKanban(m.setor))}
                                        className="text-left p-3 rounded-[8px] border border-[#262A33] bg-[#111318] hover:border-[#D97D3D]/50 transition-colors cursor-pointer flex flex-col gap-1.5"
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-[13px] font-semibold text-[#E7E9ED] truncate flex items-center gap-1.5">
                                                <span className={`w-2 h-2 rounded-full shrink-0 ${st.dot}`} />
                                                {m.nome}
                                            </span>
                                            <span className="text-[9.5px] font-mono uppercase text-[#565B68] shrink-0">
                                                {labelSetor(m.setor)}
                                            </span>
                                        </div>

                                        <span className={`self-start inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded border truncate max-w-full ${st.badge}`}>
                                            {m.os?.corte_noturno && m.estado === 'corte' && <Moon className="w-2.5 h-2.5 shrink-0" />}
                                            {m.label}
                                        </span>

                                        {m.os ? (
                                            <>
                                                <p className="text-xs text-[#9DA2AE] truncate">
                                                    <strong className="text-[#E7E9ED]">{m.os.codigo_peca || 'O.S.'}</strong>
                                                    {m.os.operador_atual ? ` · ${m.os.operador_atual}` : ''}
                                                </p>
                                                {(m.cliente || m.codigoMolde) && (
                                                    <p className="text-[11px] text-[#565B68] truncate -mt-1">
                                                        {[m.cliente, m.codigoMolde].filter(Boolean).join(' · ')}
                                                    </p>
                                                )}
                                                {mostrarTempo && (
                                                    <div className="mt-0.5 space-y-1">
                                                        <div className="flex items-center justify-between text-[10.5px] font-mono">
                                                            <span className={m.estourouTempo ? 'text-[#C85558] font-semibold' : 'text-[#9DA2AE]'}>
                                                                {formatarDuracaoCurta(m.horasDecorridas)}
                                                                {m.horasEstimadas > 0 ? ` / ${formatarDuracaoCurta(m.horasEstimadas)}` : ' decorridos'}
                                                            </span>
                                                            {m.progressoPct != null && (
                                                                <span className={m.estourouTempo ? 'text-[#C85558] font-semibold' : 'text-[#565B68]'}>
                                                                    {m.estourouTempo ? 'estourou' : `${m.progressoPct}%`}
                                                                </span>
                                                            )}
                                                        </div>
                                                        {m.progressoPct != null && (
                                                            <div className="h-1 bg-[#1F232B] rounded-full overflow-hidden">
                                                                <div
                                                                    className={`h-full rounded-full ${
                                                                        m.estourouTempo
                                                                            ? 'bg-[#C85558]'
                                                                            : m.estado === 'pausada'
                                                                                ? 'bg-[#C99A4A]'
                                                                                : 'bg-[#4A9D74]'
                                                                    }`}
                                                                    style={{ width: `${m.progressoPct}%` }}
                                                                />
                                                            </div>
                                                        )}
                                                    </div>
                                                )}
                                            </>
                                        ) : (
                                            <p className="text-[11px] text-[#565B68]">Disponível para setup</p>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </section>
                )}

                {/* Coluna Direita: Painel unificado de Atenção & Pendências (3 abas limpas) */}
                <section className="xl:col-span-5 border border-[#262A33] rounded-[10px] bg-[#181B22] overflow-hidden flex flex-col">
                    <div className="px-3 py-2 border-b border-[#262A33] flex items-center justify-between gap-2">
                        <div className="inline-flex items-center gap-1 p-0.5 bg-[#111318] border border-[#262A33] rounded-[7px] w-full">
                            {[
                                { id: 'alertas', label: 'Alertas', count: painel.avisos.length },
                                { id: 'atrasos', label: 'Atrasos', count: totalAtrasosETravadas },
                                { id: 'entregas', label: 'Entregas', count: totalEntregas },
                            ].map((tab) => {
                                const ativo = abaAtencao === tab.id;
                                return (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        onClick={() => setAbaAtencao(tab.id)}
                                        className={`flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-[5px] text-xs font-semibold transition-colors cursor-pointer ${
                                            ativo
                                                ? 'bg-[#D97D3D] text-[#111318]'
                                                : 'text-[#7B808F] hover:text-[#E7E9ED]'
                                        }`}
                                    >
                                        <span>{tab.label}</span>
                                        <span className={`font-mono text-[11px] ${
                                            ativo ? 'opacity-75' : 'text-[#565B68]'
                                        }`}>
                                            {tab.count}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Aba: Alertas automáticos */}
                    {abaAtencao === 'alertas' && (
                        painel.avisos.length === 0 ? (
                            <div className="p-8 flex flex-col items-center text-center gap-2">
                                <CheckCircle2 className="w-8 h-8 text-[#4A9D74]" />
                                <p className="text-sm text-[#E7E9ED] font-medium">Chão sob controle</p>
                                <p className="text-xs text-[#7B808F]">Sem pausa longa, refugo, terceiro atrasado nem alerta de estoque ou ferramental.</p>
                            </div>
                        ) : (
                            <ul className="divide-y divide-[#262A33] max-h-[430px] overflow-y-auto">
                                {painel.avisos.map((a) => (
                                    <li key={a.id}>
                                        <button
                                            type="button"
                                            onClick={() => onAlertClick(a)}
                                            className="w-full text-left px-4 py-3 hover:bg-[#1F232B] cursor-pointer flex gap-2.5 transition-colors"
                                        >
                                            <span className={`mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${
                                                a.sev === 'red' ? 'bg-[#C85558]' : a.sev === 'amber' ? 'bg-[#C99A4A]' : 'bg-[#5B8DEF]'
                                            }`} />
                                            <div className="min-w-0 flex-1">
                                                <p className="text-[13px] font-medium text-[#E7E9ED] leading-snug">{a.titulo}</p>
                                                {a.detalhe ? <p className="text-[11px] text-[#7B808F] mt-0.5 truncate">{a.detalhe}</p> : null}
                                                <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#D97D3D] mt-1">
                                                    {a.acao} <ArrowRight className="w-3 h-3" />
                                                </span>
                                            </div>
                                            {a.view === 'estoque' ? <Package className="w-3.5 h-3.5 text-[#C99A4A] shrink-0 mt-0.5" /> : null}
                                            {a.view === 'ferramental' ? <Wrench className="w-3.5 h-3.5 text-[#C99A4A] shrink-0 mt-0.5" /> : null}
                                            {a.sev === 'red' && a.view !== 'estoque' && a.view !== 'ferramental' && !a.id.startsWith('pausa-') ? <AlertTriangle className="w-3.5 h-3.5 text-[#C85558] shrink-0 mt-0.5" /> : null}
                                            {a.id.startsWith('pausa-') ? <PauseCircle className="w-3.5 h-3.5 text-[#C85558] shrink-0 mt-0.5" /> : null}
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )
                    )}

                    {/* Aba: Atrasos & Travadas */}
                    {abaAtencao === 'atrasos' && (
                        <>
                            {totalAtrasosETravadas === 0 ? (
                                <div className="p-8 flex flex-col items-center text-center gap-2">
                                    <CheckCircle2 className="w-8 h-8 text-[#4A9D74]" />
                                    <p className="text-sm text-[#E7E9ED] font-medium">Tudo no prazo</p>
                                    <p className="text-xs text-[#7B808F]">Nenhuma O.S. atrasada, vencendo hoje ou travada.</p>
                                </div>
                            ) : (
                                <ul className="divide-y divide-[#262A33] max-h-[390px] overflow-y-auto">
                                    {painel.filas.prazo.map((row) => {
                                        const trava = motivoTrava(row);
                                        return (
                                            <li key={`prazo-${row.grupoId}`}>
                                                <button
                                                    type="button"
                                                    onClick={() => abrirRow(row)}
                                                    className="w-full text-left px-4 py-2.5 hover:bg-[#1F232B] cursor-pointer transition-colors"
                                                >
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="text-[13px] text-[#E7E9ED] font-semibold truncate">{row.titulo || 'S/N'}</span>
                                                        <div className="shrink-0 flex items-center gap-1.5">
                                                            {trava && (
                                                                <span className={`text-[9.5px] uppercase font-semibold px-1.5 py-0.5 rounded border ${trava.cls}`}>
                                                                    {trava.label}
                                                                </span>
                                                            )}
                                                            {row.atrasada ? (
                                                                <span className="text-[10px] uppercase font-mono font-semibold text-[#C85558]">
                                                                    {row.diasAtraso > 0 ? `+${row.diasAtraso}d` : 'Atraso'}
                                                                </span>
                                                            ) : (
                                                                <span className="text-[10px] uppercase font-semibold text-[#C99A4A]">Hoje</span>
                                                            )}
                                                        </div>
                                                    </div>
                                                    <p className="text-[11px] text-[#7B808F] truncate mt-0.5">
                                                        {row.cliente || '—'} · {gargaloCurto(row)}
                                                    </p>
                                                </button>
                                            </li>
                                        );
                                    })}
                                    {painel.filas.travadas.map((row) => {
                                        const trava = motivoTrava(row);
                                        return (
                                            <li key={`trava-${row.grupoId}`}>
                                                <button
                                                    type="button"
                                                    onClick={() => abrirRow(row)}
                                                    className="w-full text-left px-4 py-2.5 hover:bg-[#1F232B] cursor-pointer transition-colors"
                                                >
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="text-[13px] text-[#E7E9ED] font-semibold truncate">{row.titulo || 'S/N'}</span>
                                                        {trava && (
                                                            <span className={`text-[9.5px] uppercase font-semibold px-1.5 py-0.5 rounded border shrink-0 ${trava.cls}`}>
                                                                {trava.label}
                                                            </span>
                                                        )}
                                                    </div>
                                                    <p className="text-[11px] text-[#7B808F] truncate mt-0.5">
                                                        {row.cliente || '—'} · {gargaloCurto(row)}
                                                    </p>
                                                </button>
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                            <div className="px-4 py-2 border-t border-[#262A33] flex items-center justify-end">
                                <button
                                    type="button"
                                    onClick={() => irCarteira('atrasando')}
                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#D97D3D] hover:underline cursor-pointer"
                                >
                                    Ver todas em Ordens de Serviço <ArrowRight className="w-3 h-3" />
                                </button>
                            </div>
                        </>
                    )}

                    {/* Aba: Entregas (Prontas p/ retirada) */}
                    {abaAtencao === 'entregas' && (
                        <>
                            {totalEntregas === 0 ? (
                                <div className="p-8 flex flex-col items-center text-center gap-2">
                                    <Package className="w-8 h-8 text-[#565B68]" />
                                    <p className="text-sm text-[#E7E9ED] font-medium">Nenhuma peça aguardando retirada</p>
                                    <p className="text-xs text-[#7B808F]">Quando uma O.S. ou molde for concluído, aparece aqui.</p>
                                </div>
                            ) : (
                                <ul className="divide-y divide-[#262A33] max-h-[390px] overflow-y-auto">
                                    {painel.filas.prontas.map((row) => (
                                        <li key={row.grupoId}>
                                            <button
                                                type="button"
                                                onClick={() => irCarteira('peca_pronta', row.grupoId)}
                                                className="w-full text-left px-4 py-2.5 hover:bg-[#1F232B] cursor-pointer transition-colors"
                                            >
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="text-[13px] text-[#E7E9ED] font-semibold truncate">{row.titulo || 'S/N'}</span>
                                                    <span className={`text-[10px] uppercase font-semibold shrink-0 ${row.tudoPronto ? 'text-[#4A9D74]' : 'text-[#6AA6F0]'}`}>
                                                        {row.tudoPronto ? 'Completo' : 'Parcial'}
                                                    </span>
                                                </div>
                                                <p className="text-[11px] text-[#7B808F] truncate mt-0.5">
                                                    {row.cliente || '—'} · {gargaloCurto(row)}
                                                </p>
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                            <div className="px-4 py-2 border-t border-[#262A33] flex items-center justify-end">
                                <button
                                    type="button"
                                    onClick={() => irCarteira('peca_pronta')}
                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#D97D3D] hover:underline cursor-pointer"
                                >
                                    Ver prontas para retirada <ArrowRight className="w-3 h-3" />
                                </button>
                            </div>
                        </>
                    )}
                </section>
            </div>

            <NovaOSForm
                isOpen={novaOs}
                onClose={() => setNovaOs(false)}
                variante="avulsa"
                onIrParaMoldes={() => onNavigate?.('moldes')}
            />

            {wipModalOpen && createPortal(
                <div
                    className="fixed inset-0 z-[90] flex items-start justify-center bg-black/70 backdrop-blur-[2px] p-3 pt-[6vh] sm:p-4 sm:pt-[10vh]"
                    onClick={() => setWipModalOpen(false)}
                >
                    <div
                        className="relative flex max-h-[84dvh] w-full max-w-2xl flex-col overflow-hidden rounded-[12px] border border-[#262A33] bg-[#181B22] shadow-2xl"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between gap-3 border-b border-[#262A33] bg-[#1F232B]/70 px-5 py-3.5 shrink-0">
                            <div className="flex items-center gap-2.5 min-w-0">
                                <div className="p-1.5 rounded-[7px] bg-[#D97D3D]/12 border border-[#D97D3D]/30 text-[#D97D3D] shrink-0">
                                    <DollarSign className="w-4 h-4" />
                                </div>
                                <div className="min-w-0">
                                    <h3 className="font-['Space_Grotesk'] text-[15px] font-semibold text-[#E7E9ED] leading-tight">
                                        Composição de R$ no chão
                                    </h3>
                                    <p className="text-[11px] text-[#7B808F] mt-0.5">
                                        {(painel.wipDetalhes || []).length} O.S. em andamento · Total{' '}
                                        <strong className="font-mono text-[#E7E9ED]">{formatarMoedaBRL(painel.wipTotal || 0)}</strong>
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setWipModalOpen(false)}
                                className="rounded-md p-1 text-[#7B808F] hover:text-[#E7E9ED] cursor-pointer transition-colors"
                                aria-label="Fechar"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
                            {!(painel.wipDetalhes || []).length ? (
                                <p className="p-8 text-center text-xs text-[#7B808F]">
                                    Nenhuma O.S. em andamento neste filtro.
                                </p>
                            ) : (
                                <>
                                {/* Mobile: cartões empilhados sem rolagem lateral */}
                                <div className="sm:hidden divide-y divide-[#262A33]/80">
                                    {(painel.wipDetalhes || []).map((item) => (
                                        <button
                                            key={item.os.id}
                                            type="button"
                                            onClick={() => {
                                                setWipModalOpen(false);
                                                openBoard(item.os);
                                            }}
                                            className="w-full text-left px-4 py-3 hover:bg-[#D97D3D]/[0.06] transition-colors cursor-pointer"
                                        >
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="min-w-0">
                                                    <div className="font-semibold text-xs text-[#E7E9ED] truncate">
                                                        {item.codigo}
                                                        {item.molde ? <span className="text-[10px] font-mono text-[#D97D3D]"> · {item.molde}</span> : null}
                                                    </div>
                                                    <div className="text-[11px] text-[#7B808F] truncate mt-0.5">
                                                        {item.cliente} · {item.status}
                                                    </div>
                                                </div>
                                                <span className="font-mono text-xs font-semibold text-[#E7E9ED] shrink-0">
                                                    {formatarMoedaBRL(item.custo)}
                                                </span>
                                            </div>
                                            <div className="flex items-center justify-between gap-2 mt-1.5 text-[10.5px] text-[#7B808F] font-mono">
                                                <span className="truncate">
                                                    {item.maquina}
                                                    {item.origem === 'externo' ? ' · Externo' : item.rate > 0 ? ` · ${formatarMoedaBRL(item.rate)}/h` : ''}
                                                </span>
                                                <span className="shrink-0">
                                                    {item.origem === 'externo' ? '—' : `${item.horas.toFixed(1).replace('.', ',')}h (${item.origem === 'real' ? 'reais' : 'prev.'})`}
                                                </span>
                                            </div>
                                        </button>
                                    ))}
                                </div>

                                {/* Tablet/Desktop: tabela compacta */}
                                <table className="hidden sm:table w-full text-left border-collapse">
                                    <thead className="sticky top-0 bg-[#181B22] border-b border-[#262A33] text-[10px] uppercase tracking-wider text-[#7B808F]">
                                        <tr>
                                            <th className="px-4 py-2.5 font-semibold">Peça / Cliente</th>
                                            <th className="px-4 py-2.5 font-semibold">Máquina · R$/h</th>
                                            <th className="px-4 py-2.5 font-semibold text-right">Horas</th>
                                            <th className="px-4 py-2.5 font-semibold text-right">Custo</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#262A33]/80 text-xs">
                                        {(painel.wipDetalhes || []).map((item) => (
                                            <tr
                                                key={item.os.id}
                                                onClick={() => {
                                                    setWipModalOpen(false);
                                                    openBoard(item.os);
                                                }}
                                                className="hover:bg-[#D97D3D]/[0.06] transition-colors cursor-pointer"
                                                title="Clique para abrir esta O.S. no Kanban"
                                            >
                                                <td className="px-4 py-2.5">
                                                    <div className="font-semibold text-[#E7E9ED] flex items-center gap-1.5">
                                                        <span>{item.codigo}</span>
                                                        {item.molde && (
                                                            <span className="text-[10px] font-mono text-[#D97D3D]">· {item.molde}</span>
                                                        )}
                                                    </div>
                                                    <div className="text-[11px] text-[#7B808F] truncate max-w-[220px]">
                                                        {item.cliente} · {item.status}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-2.5">
                                                    <div className="text-[#E7E9ED] truncate max-w-[180px]">{item.maquina}</div>
                                                    <div className="text-[10.5px] font-mono text-[#7B808F]">
                                                        {item.origem === 'externo'
                                                            ? 'Serviço externo'
                                                            : item.rate > 0
                                                                ? `${formatarMoedaBRL(item.rate)}/h`
                                                                : 'Sem R$/h cadastrado'}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-2.5 text-right whitespace-nowrap font-mono">
                                                    {item.origem === 'externo' ? (
                                                        <span className="text-[#565B68]">—</span>
                                                    ) : (
                                                        <>
                                                            <div className="text-[#E7E9ED]">{item.horas.toFixed(1).replace('.', ',')}h</div>
                                                            <div className="text-[10px] text-[#7B808F]">
                                                                {item.origem === 'real' ? 'reais' : item.origem === 'previsto' ? 'previstas' : '—'}
                                                            </div>
                                                        </>
                                                    )}
                                                </td>
                                                <td className="px-4 py-2.5 text-right whitespace-nowrap font-mono font-semibold text-[#E7E9ED]">
                                                    {formatarMoedaBRL(item.custo)}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                                </>
                            )}
                        </div>

                        <div className="flex items-center justify-between gap-2 border-t border-[#262A33] bg-[#1F232B]/40 px-5 py-3 shrink-0">
                            <span className="text-[11px] text-[#7B808F]">
                                Clique em qualquer linha para abrir a peça no Kanban.
                            </span>
                            <button
                                type="button"
                                onClick={() => setWipModalOpen(false)}
                                className="px-3.5 py-1.5 rounded-[7px] border border-[#333844] bg-[#181B22] hover:bg-[#1F232B] text-xs font-semibold text-[#E7E9ED] cursor-pointer"
                            >
                                Fechar
                            </button>
                        </div>
                    </div>
                </div>,
                document.body,
            )}
        </div>
    );
}
