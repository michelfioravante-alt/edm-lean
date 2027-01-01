import React, { useState, useEffect, memo } from 'react';
import { 
    Calendar, User, Monitor, Clock, Link as LinkIcon, 
    Copy, Check, Plus, ArrowRight, ArrowLeft, Eye, 
    Pause, Play, AlertCircle, Cpu, Zap, RotateCw, Moon,
    ChevronDown, ChevronUp
} from 'lucide-react';
import { calcularTempoFaseAtual } from '../../utils/manufacturingMath';
import { formatarHoras } from '../../utils/formatters';
import { statusTurnoAtual, getHoraExtraAteMs, getTurnosCache } from '../../utils/turnosRelogio';
import { useAppStore } from '../../store/useAppStore';
import { useAuthStore } from '../../store/useAuthStore';
import { kanbanPrecisaProgramar, labelSetor, custoHoraKanban, listarKanbansDoGrupo, horasKanban, etapaAnteriorPendente } from '../../constants/osWorkflow';
import { lerChecklistFerramentas, progressoChecklist, lerLinkPrograma } from '../../utils/ferramentasChecklist';
import { useFolhaImagemSrc } from '../../services/osPrints';

const UUID_REGEX = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
function observacaoLegivel(obs, maquinas) {
    if (!obs || typeof obs !== 'string') return obs;
    if (!maquinas?.length) return obs;
    return obs.replace(UUID_REGEX, (uuid) => {
        const m = maquinas.find(maq => maq.id?.toLowerCase() === uuid.toLowerCase());
        return m?.nome || uuid;
    });
}

const Card = ({
    data,
    columnId,
    isCompact = false,
    onToggleCompact,
    onViewRequest,
    onTransitionRequest,
    onPauseRequest,
    onCorteNoturnoRequest,
    onProgramarRequest,
}) => {
    const destaqueOsId = useAppStore((s) => s.destaqueOsId);
    const isDestaque = destaqueOsId && data.id === destaqueOsId;
    const {
        status,
        codigo_peca,
        maquina_nome: maquina,
        operador_atual: operador,
        programador,
        link_desenho,
        quantidade_concluida,
        quantidade,
        is_prioridade,
        is_pausado,
        prazo_entrega: prazoFinal,
        cliente,
        codigo_molde: molde,
        numero_programa: programa,
        componente_molde: pecaDesc,
        setor,
    } = data;

    const updateOrdemServico = useAppStore(state => state.updateOrdemServico);
    const maquinas = useAppStore(state => state.maquinas);
    const kanban = useAppStore(state => state.kanban);
    const configuracoesGlobais = useAppStore(state => state.configuracoesGlobais);
    const precisaProgramar = kanbanPrecisaProgramar(data);
    const irmaos = listarKanbansDoGrupo(kanban, data);
    const etapaPendente = columnId === 'aFazer' ? etapaAnteriorPendente(kanban, data) : null;
    const custoInfo = custoHoraKanban(data, configuracoesGlobais || {});
    const temposPrev = horasKanban(data);
    const chkFerr = progressoChecklist(lerChecklistFerramentas(data));
    const caminhoPrograma = lerLinkPrograma(data);
    const role = useAuthStore((s) => s.role);
    const isGestor = role === 'admin';

    const codPeca = codigo_peca || 'S/N';
    const osSetor = setor || 'CNC';

    const linkFinal = (link_desenho && !String(link_desenho).startsWith('{') && !String(link_desenho).startsWith('[')) ? link_desenho : null;
    const isPrioridadeFinal = !!is_prioridade;
    const isPausadoFinal = !!is_pausado;

    const [nowMs, setNowMs] = useState(Date.now());
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        if (status === 'Concluído' || status === 'A fazer') return;
        const interval = setInterval(() => {
            setNowMs(Date.now());
        }, 60000);
        return () => clearInterval(interval);
    }, [status]);

    const safePrazo = prazoFinal ? (prazoFinal.includes('T') ? prazoFinal : `${prazoFinal}T12:00:00`) : null;
    const isOverdue = safePrazo ? new Date(safePrazo).getTime() < new Date().setHours(0, 0, 0, 0) && status !== 'Concluído' : false;
    const isDueToday = safePrazo ? new Date(safePrazo).toDateString() === new Date().toDateString() && status !== 'Concluído' : false;

    const handleProgressInc = (e) => {
        e.stopPropagation();
        const max = quantidade || 1;
        const current = quantidade_concluida || 0;
        if (current >= max) return;
        updateOrdemServico(data.id, { quantidade_concluida: current + 1 });
    };

    const handleToggleCorteNoturno = (e) => {
        e.stopPropagation();
        onCorteNoturnoRequest?.(data);
    };

    // Ícone da máquina de acordo com setor
    const getMachineIcon = () => {
        if (osSetor === 'EDM_FIO') return Zap;
        if (osSetor === 'TORNO') return RotateCw;
        return Cpu;
    };
    const MachineIcon = getMachineIcon();

    const getMachineLabel = () => labelSetor(osSetor);

    // Status tag no canto superior direito
    const getStatusTag = () => {
        if (isPausadoFinal) {
            return <span className="text-[9.5px] font-semibold uppercase tracking-[0.4px] px-2 py-0.5 rounded-[4px] text-[#C99A4A] bg-[rgba(201,154,74,0.12)] border border-[#C99A4A]/30">Pausado</span>;
        }
        if (data.aguardando_tt) {
            return <span className="text-[9.5px] font-semibold uppercase tracking-[0.4px] px-2 py-0.5 rounded-[4px] text-[#C85558] bg-[rgba(200,85,88,0.12)] border border-[#C85558]/40">Aguard. T.T.</span>;
        }
        if (osSetor === 'EXTERNO' && status !== 'Concluído') {
            const rotulo = status === 'Em Usinagem' ? 'No terceiro'
                : status === 'Set-up' ? 'Separação'
                : status === 'Inspeção' ? 'Retorno'
                : status === 'A fazer' ? 'A enviar'
                : status;
            return <span className="text-[9.5px] font-semibold uppercase tracking-[0.4px] px-2 py-0.5 rounded-[4px] text-[#C99A4A] bg-[rgba(201,154,74,0.12)] border border-[#C99A4A]/30">{rotulo}</span>;
        }
        if (data.is_retrabalho) {
            return <span className="text-[9.5px] font-semibold uppercase tracking-[0.4px] px-2 py-0.5 rounded-[4px] text-[#C99A4A] bg-[rgba(201,154,74,0.12)] border border-[#C99A4A]/30">Retrabalho</span>;
        }
        if (isPrioridadeFinal) {
            return <span className="text-[9.5px] font-semibold uppercase tracking-[0.4px] px-2 py-0.5 rounded-[4px] text-[#C85558] bg-[rgba(200,85,88,0.1)] border border-[#C85558]/30">Prioridade</span>;
        }
        if (isOverdue) {
            return <span className="text-[9.5px] font-semibold uppercase tracking-[0.4px] px-2 py-0.5 rounded-[4px] text-[#C85558] bg-[rgba(200,85,88,0.1)]">Atrasada</span>;
        }
        if (status === 'Concluído') {
            return <span className="text-[9.5px] font-semibold uppercase tracking-[0.4px] px-2 py-0.5 rounded-[4px] text-[#4A9D74] bg-[rgba(74,157,116,0.1)]">Concluído</span>;
        }
        return <span className="text-[9.5px] font-semibold uppercase tracking-[0.4px] px-2 py-0.5 rounded-[4px] text-[#7B808F] bg-[#111318] border border-[#333844]">{status}</span>;
    };

    const isOptimistic = !!data._optimistic;

    // Próxima e anterior coluna para navegação rápida
    const ORDER = osSetor === 'EXTERNO'
        ? ['aFazer', 'emCorte', 'concluido']
        : ['aFazer', 'setup', 'emCorte', 'afericao', 'concluido'];
    const currentIndex = ORDER.indexOf(columnId);
    let prevStage = currentIndex > 0 ? ORDER[currentIndex - 1] : null;
    const nextStage = currentIndex >= 0 && currentIndex < ORDER.length - 1 ? ORDER[currentIndex + 1] : null;
    if (columnId === 'afericao') prevStage = 'setup';
    if (columnId === 'concluido') prevStage = null;
    const nextLabel = osSetor === 'EXTERNO'
        ? (columnId === 'aFazer' ? 'Enviar' : 'Receber')
        : 'Mover';

    const handleMoveAction = (e, destCol) => {
        e.stopPropagation();
        if (destCol && onTransitionRequest) {
            onTransitionRequest(data.id, columnId, destCol);
        }
    };

    const qtdTotal = quantidade || 1;
    const qtdProntas = quantidade_concluida || 0;
    const progressPct = Math.min(100, Math.round((qtdProntas / qtdTotal) * 100));
    const thumbSrc = useFolhaImagemSrc(data.folha_imagem);

    if (isCompact) {
        return (
            <div
                className={`bg-[#181B22] border rounded-[9px] overflow-hidden transition-colors duration-150 hover:border-[#333844] group ${
                    isDestaque
                        ? 'border-[#D97D3D] ring-1 ring-[#D97D3D]/40'
                        : isPrioridadeFinal
                            ? 'border-[#C85558]/50'
                            : etapaPendente
                                ? 'border-[#C99A4A]/45'
                                : 'border-[#262A33]'
                } ${isPrioridadeFinal ? 'border-l-[3px] border-l-[#C85558]' : etapaPendente ? 'border-l-[3px] border-l-[#C99A4A]' : isOverdue ? 'border-l-[3px] border-l-[#C85558]/80' : ''} ${isOptimistic ? 'opacity-80 cursor-wait' : 'cursor-grab active:cursor-grabbing'}`}
                onDoubleClick={() => !isOptimistic && onViewRequest?.(data)}
            >
                <div className="flex items-center justify-between gap-2 px-3 py-2 bg-[#1F232B]">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                        <MachineIcon className="w-3.5 h-3.5 text-[#D97D3D] shrink-0" />
                        <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 min-w-0">
                                <span className="font-['Space_Grotesk'] font-semibold text-[13px] text-[#E7E9ED] truncate" title={`${codPeca}${cliente ? ` — ${cliente}` : ''}`}>
                                    {codPeca}
                                </span>
                                {data.corte_noturno && columnId === 'emCorte' && (
                                    <Moon className="w-3 h-3 text-[#B8AFFF] shrink-0" title="Corte noturno ativo" />
                                )}
                                {isPausadoFinal && (
                                    <span className="w-2 h-2 rounded-full bg-[#C99A4A] shrink-0" title="Pausado" />
                                )}
                                {!isPausadoFinal && isOverdue && (
                                    <span className="w-2 h-2 rounded-full bg-[#C85558] shrink-0" title="Atrasada" />
                                )}
                            </div>
                            {(cliente || maquina) && (
                                <div className="text-[10.5px] text-[#7B808F] truncate leading-tight">
                                    {[cliente, maquina].filter(Boolean).join(' · ')}
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0 kanban-no-drag">
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                onViewRequest?.(data);
                            }}
                            className="p-1 rounded text-[#7B808F] hover:text-[#E7E9ED] hover:bg-[#111318] transition-colors cursor-pointer"
                            title="Abrir detalhes"
                        >
                            <Eye className="w-3.5 h-3.5" />
                        </button>
                        {onToggleCompact && (
                            <button
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    onToggleCompact();
                                }}
                                className="p-1 rounded text-[#7B808F] hover:text-[#E7E9ED] hover:bg-[#111318] transition-colors cursor-pointer"
                                title="Expandir cartão"
                            >
                                <ChevronDown className="w-3.5 h-3.5" />
                            </button>
                        )}
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div
            className={`bg-[#181B22] border rounded-[10px] overflow-hidden transition-colors duration-150 hover:border-[#333844] group ${
                isDestaque
                    ? 'border-[#D97D3D] ring-1 ring-[#D97D3D]/40'
                    : isPrioridadeFinal
                        ? 'border-[#C85558]/50'
                        : etapaPendente
                            ? 'border-[#C99A4A]/45'
                            : 'border-[#262A33]'
            } ${isPrioridadeFinal ? 'border-l-[3px] border-l-[#C85558]' : etapaPendente ? 'border-l-[3px] border-l-[#C99A4A]' : ''} ${isOptimistic ? 'opacity-80 cursor-wait' : 'cursor-grab active:cursor-grabbing'}`}
            onDoubleClick={() => !isOptimistic && onViewRequest?.(data)}
            onClick={(e) => {
                if (window.innerWidth < 768 && !isOptimistic && !e.target.closest('button') && !e.target.closest('a')) {
                    onViewRequest?.(data);
                }
            }}
        >
            {/* 1. CARD HEADER (Identificação Técnica) */}
            <div className="flex items-center justify-between gap-1.5 px-3 py-2 bg-[#1F232B] border-b border-[#262A33]">
                <div className="flex items-center gap-1.5 min-w-0">
                    <div className="flex items-center gap-1 text-[10.5px] font-semibold text-[#D97D3D] uppercase tracking-[0.3px] shrink-0">
                        <MachineIcon className="w-3 h-3 stroke-[1.8]" />
                        <span>{getMachineLabel()}</span>
                    </div>
                    <span className="font-['IBM_Plex_Mono'] text-[11px] text-[#9DA2AE] truncate">
                        {codPeca}
                    </span>
                </div>
                <div className="flex items-center gap-1 shrink-0 kanban-no-drag">
                    {getStatusTag()}
                    {onToggleCompact && (
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                onToggleCompact();
                            }}
                            className="p-0.5 rounded text-[#7B808F] hover:text-[#E7E9ED] hover:bg-[#111318] transition-colors cursor-pointer"
                            title="Minimizar cartão"
                        >
                            <ChevronUp className="w-3.5 h-3.5" />
                        </button>
                    )}
                </div>
            </div>

            {/* Faixa de dependência: onde a peça está na etapa anterior */}
            {etapaPendente && (
                <div className="px-3 py-1 bg-[rgba(201,154,74,0.12)] border-b border-[#C99A4A]/30 flex items-center gap-1.5 text-[10.5px] text-[#E7E9ED]">
                    <Clock className="w-3 h-3 text-[#C99A4A] shrink-0" />
                    <span className="truncate">
                        <strong className="text-[#C99A4A]">Aguardando {etapaPendente.setorLabel}</strong>
                        {' · '}
                        {etapaPendente.statusLabel}
                        {etapaPendente.maquina ? ` (${etapaPendente.maquina})` : ''}
                        {etapaPendente.isPausado ? ' · Pausado' : ''}
                    </span>
                </div>
            )}

            {thumbSrc ? (
                <div className="h-[56px] border-b border-[#262A33] bg-white overflow-hidden flex items-center justify-center px-1">
                    <img src={thumbSrc} alt="" className="max-w-full max-h-full object-contain opacity-95" />
                </div>
            ) : null}

            {/* 2. CARD BODY (Compacto e legível) */}
            <div className="p-2.5 space-y-2">
                {/* Cliente + Peça/Molde */}
                <div className="min-w-0">
                    <div className="flex items-baseline justify-between gap-2">
                        <h4 className="font-['Space_Grotesk'] font-semibold text-[13.5px] text-[#E7E9ED] leading-snug truncate" title={cliente}>
                            {cliente || 'Cliente não informado'}
                        </h4>
                        {isGestor && custoInfo.custo > 0 && (
                            <span className="shrink-0 font-['IBM_Plex_Mono'] text-[10px] font-semibold text-[#D97D3D]">
                                R$ {custoInfo.custo.toFixed(0)}
                            </span>
                        )}
                    </div>
                    {(pecaDesc || molde) && (
                        <div className="flex items-center justify-between gap-2 text-[11.5px] text-[#7B808F] mt-0.5">
                            <span className="truncate">{pecaDesc || '—'}</span>
                            {molde && (
                                <span className="shrink-0 font-['IBM_Plex_Mono'] text-[10.5px] text-[#9DA2AE] bg-[#111318] border border-[#262A33] px-1.5 py-0.5 rounded">
                                    {molde}
                                </span>
                            )}
                        </div>
                    )}
                </div>

                {/* Badges de exceção / técnico (somente o que agrega) */}
                {(precisaProgramar || (data.corte_noturno && columnId === 'emCorte') || irmaos.length > 1 || programa || data.total_setups > 1 || chkFerr.total > 0) && (
                    <div className="flex flex-wrap items-center gap-1">
                        {precisaProgramar && (
                            <span className="text-[9.5px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded border border-[#C99A4A]/40 text-[#C99A4A]">A programar</span>
                        )}
                        {data.corte_noturno && columnId === 'emCorte' && (
                            <span className="inline-flex items-center gap-1 text-[9.5px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded border border-[#8B7CF6]/45 bg-[#8B7CF6]/10 text-[#B8AFFF]">
                                <Moon className="w-2.5 h-2.5" /> Noturno
                            </span>
                        )}
                        {programa && (
                            <span className="font-['IBM_Plex_Mono'] text-[10px] px-1.5 py-0.5 rounded bg-[#111318] border border-[#262A33] text-[#9DA2AE] truncate max-w-[130px]" title={`Programa: ${programa}`}>
                                Prog {programa}
                            </span>
                        )}
                        {data.total_setups > 1 && (
                            <span className="font-['IBM_Plex_Mono'] text-[10px] px-1.5 py-0.5 rounded bg-[#111318] border border-[#262A33] text-[#9DA2AE]">
                                {data.nomes_setups?.[(data.setup_atual || 1) - 1] || `OP${(data.setup_atual || 1) * 10}`} ({data.setup_atual || 1}/{data.total_setups})
                            </span>
                        )}
                        {chkFerr.total > 0 && (
                            <span className="font-['IBM_Plex_Mono'] text-[10px] px-1.5 py-0.5 rounded bg-[#111318] border border-[#262A33] text-[#9DA2AE]">
                                Ferr. {chkFerr.feitas}/{chkFerr.total}
                            </span>
                        )}
                        {irmaos.length > 1 && (
                            <span className="text-[9.5px] font-semibold px-1.5 py-0.5 rounded border border-[#262A33] text-[#7B808F]">{irmaos.length} etapas</span>
                        )}
                    </div>
                )}

                {/* Barra de Progresso de Lote (quando quantidade > 1) */}
                {qtdTotal > 1 && (
                    <div className="flex items-center gap-2 py-1 px-2 rounded-[6px] bg-[#111318] border border-[#262A33]">
                        <span className="font-['IBM_Plex_Mono'] text-[9.5px] text-[#565B68] font-semibold">LOTE</span>
                        <div className="flex-1 h-[4px] bg-[#1F232B] rounded-[2px] overflow-hidden">
                            <div className="h-full bg-[#4A9D74]" style={{ width: `${progressPct}%` }}></div>
                        </div>
                        <span className="font-['IBM_Plex_Mono'] text-[10.5px] text-[#9DA2AE] font-medium">
                            {qtdProntas}/{qtdTotal}
                        </span>
                        {columnId === 'emCorte' && !isPausadoFinal && (
                            <button
                                onClick={handleProgressInc}
                                className="text-[#4A9D74] hover:text-white p-0.5 rounded transition-colors cursor-pointer"
                                title="Marcar +1 pronta"
                            >
                                <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                            </button>
                        )}
                    </div>
                )}

                {/* Infos operacionais compactas */}
                <div className="space-y-1 text-[11.5px] text-[#7B808F]">
                    {(prazoFinal || temposPrev.estimadas > 0) && (
                        <div className="flex items-center justify-between gap-2 min-w-0">
                            {prazoFinal ? (
                                <span className={`flex items-center gap-1.5 truncate ${isOverdue ? 'text-[#C85558] font-semibold' : isDueToday ? 'text-[#C99A4A] font-semibold' : ''}`}>
                                    <Calendar className="w-3 h-3 shrink-0 opacity-75" />
                                    <span className="truncate">
                                        {new Date(prazoFinal.includes('T') ? prazoFinal : `${prazoFinal}T12:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}
                                        {isOverdue ? ' · Atrasada' : isDueToday ? ' · Hoje' : ''}
                                    </span>
                                </span>
                            ) : <span />}
                            {temposPrev.estimadas > 0 && (
                                <span className="shrink-0 font-['IBM_Plex_Mono'] text-[10.5px] text-[#7B808F]" title={`Previsto: ${formatarHoras(temposPrev.setupEst)} setup · ${formatarHoras(temposPrev.corteEst)} corte`}>
                                    Prev. {formatarHoras(temposPrev.estimadas)}
                                </span>
                            )}
                        </div>
                    )}

                    {(maquina || operador) && (
                        <div className="flex items-center gap-1.5 min-w-0 text-[11px]">
                            {maquina ? <Monitor className="w-3 h-3 shrink-0 opacity-70" /> : <User className="w-3 h-3 shrink-0 opacity-70" />}
                            <span className="truncate">
                                {[maquina, operador].filter(Boolean).join(' · ')}
                            </span>
                        </div>
                    )}

                    {!(columnId === 'aFazer' || columnId === 'concluido') && (
                        <div className="flex items-center justify-between gap-1.5 pt-0.5 text-[11px] text-[#9DA2AE] font-['IBM_Plex_Mono']">
                            <span className="flex items-center gap-1.5 min-w-0 truncate" title="Tempo decorrido nesta etapa">
                                <Clock className="w-3 h-3 shrink-0 text-[#565B68]" />
                                <span className="truncate">{formatarHoras(calcularTempoFaseAtual(data, status, nowMs))}</span>
                                {!isPausadoFinal
                                    && !data.corte_noturno
                                    && osSetor !== 'EXTERNO'
                                    && statusTurnoAtual(getTurnosCache(), nowMs).foraDoTurno
                                    && !(getHoraExtraAteMs(nowMs) > nowMs) && (
                                        <span
                                            className="px-1.5 py-0.5 rounded text-[9.5px] font-sans font-semibold border border-[#333844] bg-[#1F232B] text-[#9DA2AE] shrink-0"
                                            title="Cronômetro congelado automaticamente fora do horário do turno"
                                        >
                                            Fora do turno
                                        </span>
                                    )}
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                                {columnId === 'emCorte' && osSetor !== 'EXTERNO' && (
                                    osSetor !== 'CONVENCIONAL'
                                    || data.corte_noturno
                                    || maquinas?.find((m) => m.nome === maquina)?.roda_noturno
                                ) && (
                                    <button
                                        type="button"
                                        onClick={handleToggleCorteNoturno}
                                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-sans font-semibold border transition-colors cursor-pointer ${
                                            data.corte_noturno
                                                ? 'border-[#8B7CF6]/55 bg-[#8B7CF6]/15 text-[#B8AFFF]'
                                                : 'border-[#262A33] text-[#7B808F] hover:text-[#E7E9ED] hover:border-[#333844]'
                                        }`}
                                        title={data.corte_noturno
                                            ? 'Corte noturno ativo — clique para desativar'
                                            : 'Ativar corte noturno (máquina rodando sem operador após o turno)'}
                                    >
                                        <Moon className="w-2.5 h-2.5" />
                                        Noturno
                                    </button>
                                )}
                                {onPauseRequest && (
                                    <button
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            onPauseRequest(data);
                                        }}
                                        className="p-1 hover:text-[#E7E9ED] transition-colors cursor-pointer"
                                        title={isPausadoFinal ? "Retomar" : "Pausar"}
                                    >
                                        {isPausadoFinal ? <Play className="w-3 h-3 text-[#4A9D74]" /> : <Pause className="w-3 h-3 text-[#C99A4A]" />}
                                    </button>
                                )}
                            </div>
                        </div>
                    )}
                </div>

                {/* Alerta de Pausa compacto */}
                {isPausadoFinal && (
                    <div className="px-2 py-1.5 bg-[rgba(201,154,74,0.1)] border-l-2 border-[#C99A4A] rounded-r-[6px]">
                        <div className="flex items-center gap-1.5 text-[#C99A4A] font-semibold text-[10.5px] uppercase tracking-wider truncate">
                            <AlertCircle className="w-3 h-3 shrink-0" />
                            <span className="truncate">{data.motivo_pausa || 'Pausado'}</span>
                        </div>
                        {data.observacao_pausa && (
                            <p className="text-[10px] text-[#9DA2AE] italic truncate mt-0.5" title={observacaoLegivel(data.observacao_pausa, maquinas)}>
                                "{observacaoLegivel(data.observacao_pausa, maquinas)}"
                            </p>
                        )}
                    </div>
                )}

                {/* Link do Desenho (se houver) */}
                {linkFinal && (
                    <div
                        className="flex items-center justify-between bg-[#111318] border border-[#262A33] rounded-[6px] px-2 py-1 text-[10.5px] font-['IBM_Plex_Mono'] text-[#7B808F] hover:text-[#E7E9ED] cursor-pointer transition-colors"
                        onClick={(e) => {
                            e.stopPropagation();
                            navigator.clipboard.writeText(linkFinal);
                            setCopied(true);
                            setTimeout(() => setCopied(false), 2000);
                        }}
                        title="Copiar link do desenho"
                    >
                        <div className="flex items-center gap-1.5 truncate">
                            <LinkIcon className="w-3 h-3 shrink-0" />
                            <span className="truncate">{linkFinal}</span>
                        </div>
                        {copied ? <Check className="w-3 h-3 text-[#4A9D74] shrink-0 ml-2" /> : <Copy className="w-3 h-3 opacity-60 shrink-0 ml-2" />}
                    </div>
                )}

                {/* 3. CARD ACTIONS */}
                <div className="flex items-center gap-1.5 pt-2 border-t border-[#262A33] kanban-no-drag min-w-0">
                    {prevStage && (
                        <button
                            type="button"
                            onClick={(e) => handleMoveAction(e, prevStage)}
                            className="shrink-0 p-2 bg-transparent text-[#7B808F] hover:text-[#E7E9ED] hover:bg-[#1F232B] border border-[#333844] rounded-[7px] transition-all active:scale-95 cursor-pointer"
                            title="Voltar etapa anterior"
                        >
                            <ArrowLeft className="w-3.5 h-3.5" />
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={(e) => {
                            e.stopPropagation();
                            onViewRequest?.(data);
                        }}
                        className="min-w-0 flex-1 py-1.5 px-1.5 bg-transparent text-[#7B808F] hover:text-[#E7E9ED] hover:bg-[#1F232B] border border-[#333844] rounded-[7px] text-[11px] font-semibold transition-all flex items-center justify-center gap-1 cursor-pointer"
                    >
                        <Eye className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">Detalhes</span>
                    </button>

                    {precisaProgramar && onProgramarRequest && (
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                onProgramarRequest(data);
                            }}
                            className="min-w-0 flex-1 py-1.5 px-1.5 bg-[#1F232B] text-[#C99A4A] border border-[#C99A4A]/40 rounded-[7px] text-[11px] font-semibold cursor-pointer truncate"
                        >
                            Programar
                        </button>
                    )}

                    {nextStage && (
                        <button
                            type="button"
                            onClick={(e) => handleMoveAction(e, nextStage)}
                            className="min-w-0 flex-1 py-1.5 px-1.5 bg-[#D97D3D] hover:bg-[#c46d32] text-[#111318] border border-[#D97D3D] rounded-[7px] text-[11px] font-semibold transition-all flex items-center justify-center gap-1 active:scale-95 cursor-pointer"
                        >
                            <span className="truncate">{nextLabel}</span>
                            <ArrowRight className="w-3.5 h-3.5 shrink-0 stroke-[2.2]" />
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
};

export default memo(Card);
