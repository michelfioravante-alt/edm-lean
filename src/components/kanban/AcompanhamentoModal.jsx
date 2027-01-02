import React, { useState, useEffect } from 'react';
import Modal from '../common/Modal';
import EditOSModal from './EditOSModal';
import {
    Clock, Settings, CheckCircle2, PauseCircle, PlayCircle, History, AlertTriangle,
    Trash, Link as LinkIcon, Copy, Check, Pencil, Printer, Wrench, RotateCcw,
} from 'lucide-react';
import AppSelect from '../common/AppSelect';
import FolhaProcessoModal from './FolhaProcessoModal';
import { useFolhaImagemSrc } from '../../services/osPrints';
import { ferramentasMaquinaService } from '../../services/ferramentasMaquinaService';
import { historicoQuebrasEstoqueService } from '../../services/historicoQuebrasEstoqueService';
import { eventosProducaoService, TIPOS_EVENTO_PRODUCAO } from '../../services/eventosProducaoService';
import { format } from 'date-fns';
import { useAppStore } from '../../store/useAppStore';
import { useAuthStore } from '../../store/useAuthStore';
import { listarKanbansDoGrupo, labelSetor, custoHoraKanban, horasKanban, kanbanEmFila } from '../../constants/osWorkflow';
import { consolidarHorasGrupo } from '../../utils/horasProducao';
import RoteiroFluxo from './RoteiroFluxo';
import { formatarMoedaBRL } from '../../utils/formatters';

const PHASE_NAMES = {
    aFazer: 'A fazer',
    setup: 'Set-up',
    emCorte: 'Em Corte',
    afericao: 'Inspeção',
    concluido: 'Concluído',
};

export default function AcompanhamentoModal({ isOpen, onClose, osData, onDeleteRequest }) {
    if (!osData) return null;

    const [aba, setAba] = useState('resumo'); // 'resumo' | 'pausas' | 'ferramentas'
    const [copied, setCopied] = useState(false);
    const [isFolhaOpen, setIsFolhaOpen] = useState(false);
    const [isEditOpen, setIsEditOpen] = useState(false);
    const [obsDraft, setObsDraft] = useState('');
    const [salvandoObs, setSalvandoObs] = useState(false);
    const [isEditingTotal, setIsEditingTotal] = useState(false);
    const [trocandoOperador, setTrocandoOperador] = useState(false);
    const [novoOperador, setNovoOperador] = useState('');
    const [salvandoOperador, setSalvandoOperador] = useState(false);
    const [criandoRetrabalho, setCriandoRetrabalho] = useState(false);
    const [ajustandoTempos, setAjustandoTempos] = useState(false);
    const [adjSetupH, setAdjSetupH] = useState(0);
    const [adjSetupM, setAdjSetupM] = useState(0);
    const [adjCorteH, setAdjCorteH] = useState(0);
    const [adjCorteM, setAdjCorteM] = useState(0);
    const [adjAferH, setAdjAferH] = useState(0);
    const [adjAferM, setAdjAferM] = useState(0);
    const [adjMotivo, setAdjMotivo] = useState('');
    const [salvandoAjuste, setSalvandoAjuste] = useState(false);
    const [setupH, setSetupH] = useState(0);
    const [setupM, setSetupM] = useState(0);
    const [corteH, setCorteH] = useState(0);
    const [corteM, setCorteM] = useState(0);

    // Versão mais atualizada da O.S. no store (Realtime)
    const currentOs = useAppStore((state) => {
        const kb = state.kanban;
        for (const col of Object.keys(kb)) {
            const found = kb[col].find((o) => o.id === osData.id);
            if (found) return found;
        }
        return osData;
    });

    const activeData = currentOs || osData;
    const kanban = useAppStore((s) => s.kanban);
    const operadores = useAppStore((s) => s.operadores);
    const configuracoesGlobais = useAppStore((s) => s.configuracoesGlobais);
    const syncRoteiroGrupo = useAppStore((s) => s.syncRoteiroGrupo);
    const editOrdemServico = useAppStore((s) => s.editOrdemServico);
    const addOrdemServico = useAppStore((s) => s.addOrdemServico);
    const ajustarTemposOs = useAppStore((s) => s.ajustarTemposOs);
    const notificarApp = useAppStore((s) => s.notificarApp);
    const isGestor = useAuthStore((s) => s.role) === 'admin';

    const irmaos = listarKanbansDoGrupo(kanban, activeData);
    const resumoGrupo = irmaos.length > 1 ? consolidarHorasGrupo(irmaos, configuracoesGlobais || {}) : null;
    const printSrc = useFolhaImagemSrc(activeData.folha_imagem);
    const custoInfo = custoHoraKanban(activeData, configuracoesGlobais || {});
    const tempos = horasKanban(activeData, { incluirAoVivo: true });
    const emFila = kanbanEmFila(activeData);
    const retrabalhoExistente = ['aFazer', 'setup', 'emCorte', 'afericao', 'concluido']
        .flatMap((k) => kanban[k] || [])
        .find((o) => o.parent_id === activeData.id && o.id !== activeData.id) || null;

    const [newTotal, setNewTotal] = useState(activeData.quantidade || 1);
    const [ferramentasOs, setFerramentasOs] = useState([]);
    const [quebrasOs, setQuebrasOs] = useState([]);
    const [eventosOs, setEventosOs] = useState([]);

    useEffect(() => {
        if (!isOpen) return;
        setAba('resumo');
    }, [isOpen, osData?.id]);

    useEffect(() => {
        if (!isOpen || !activeData?.id) return;
        let ativo = true;
        Promise.all([
            ferramentasMaquinaService.fetchPorOs(activeData.id).catch(() => []),
            historicoQuebrasEstoqueService.fetchPorOs(activeData.id).catch(() => []),
            eventosProducaoService.fetchPorOs(activeData.id).catch(() => []),
        ]).then(([ferrs, quebrs, evs]) => {
            if (!ativo) return;
            setFerramentasOs(ferrs || []);
            setQuebrasOs(quebrs || []);
            setEventosOs(evs || []);
        });
        return () => { ativo = false; };
    }, [isOpen, activeData?.id, activeData?.status, activeData?.is_pausado]);

    useEffect(() => {
        setObsDraft(activeData.observacoes || '');
    }, [activeData.id, activeData.observacoes]);

    useEffect(() => {
        setSetupH(Number(activeData.tempo_estimado_setup_horas ?? 0) || 0);
        setSetupM(Number(activeData.tempo_estimado_setup_minutos ?? 0) || 0);
        setCorteH(Number(activeData.tempo_estimado_corte_horas ?? 0) || 0);
        setCorteM(Number(activeData.tempo_estimado_corte_minutos ?? 0) || 0);
    }, [
        activeData.id,
        activeData.tempo_estimado_setup_horas,
        activeData.tempo_estimado_setup_minutos,
        activeData.tempo_estimado_corte_horas,
        activeData.tempo_estimado_corte_minutos,
    ]);

    const salvarTemposOrcados = async () => {
        await editOrdemServico(activeData.id, {
            tempoEstimadoSetupHoras: setupH,
            tempoEstimadoSetupMinutos: setupM,
            tempoEstimadoCorteHoras: corteH,
            tempoEstimadoCorteMinutos: corteM,
        });
        notificarApp('Tempos previstos salvos.', 'sucesso');
    };

    const salvarObservacoes = async () => {
        setSalvandoObs(true);
        try {
            await editOrdemServico(activeData.id, { observacoes: obsDraft });
            notificarApp('Observações salvas.', 'sucesso');
        } finally {
            setSalvandoObs(false);
        }
    };

    const podeTrocarOperador =
        activeData.status !== 'Concluído'
        && activeData.status !== 'A fazer'
        && activeData.setor !== 'EXTERNO';

    const operadoresDisponiveis = (operadores || [])
        .filter((op) => {
            if (!op?.nome) return false;
            if (!op.setor || op.setor === 'TODOS' || op.setor === 'GERAL') return true;
            return op.setor === activeData.setor;
        })
        .map((op) => op.nome);

    const salvarTrocaOperador = async () => {
        const escolhido = novoOperador.trim();
        if (!escolhido) return;
        const anterior = activeData.operador_atual || activeData.operador || null;
        if (escolhido === anterior) {
            setTrocandoOperador(false);
            return;
        }
        setSalvandoOperador(true);
        try {
            await editOrdemServico(activeData.id, { operador_atual: escolhido });
            await eventosProducaoService.registrar({
                osId: activeData.id,
                codigoPeca: activeData.codigo_peca,
                codigoMolde: activeData.codigo_molde,
                cliente: activeData.cliente,
                setor: activeData.setor,
                maquinaNome: activeData.maquina_nome || null,
                operadorNome: escolhido,
                tipo: 'troca_operador',
                faseOrigem: activeData.status,
                faseDestino: activeData.status,
                detalhe: anterior ? `Assumiu de ${anterior}` : 'Assumiu operação',
            });
            const evs = await eventosProducaoService.fetchPorOs(activeData.id).catch(() => []);
            setEventosOs(evs || []);
            setTrocandoOperador(false);
            notificarApp(`Operador atualizado para ${escolhido}.`, 'sucesso');
        } finally {
            setSalvandoOperador(false);
        }
    };

    const abrirAjusteTempos = () => {
        const splitHM = (dec) => {
            const totalMin = Math.max(0, Math.round((Number(dec) || 0) * 60));
            return { h: Math.floor(totalMin / 60), m: totalMin % 60 };
        };
        const s = splitHM(tempos.setupReal);
        const c = splitHM(tempos.corteReal);
        const a = splitHM(tempos.afericaoReal);
        setAdjSetupH(s.h);
        setAdjSetupM(s.m);
        setAdjCorteH(c.h);
        setAdjCorteM(c.m);
        setAdjAferH(a.h);
        setAdjAferM(a.m);
        setAdjMotivo('');
        setAjustandoTempos(true);
    };

    const salvarAjusteTempos = async () => {
        if (salvandoAjuste) return;
        setSalvandoAjuste(true);
        try {
            const setup = Number(((adjSetupH || 0) + (adjSetupM || 0) / 60).toFixed(4));
            const emCorte = Number(((adjCorteH || 0) + (adjCorteM || 0) / 60).toFixed(4));
            const afericao = Number(((adjAferH || 0) + (adjAferM || 0) / 60).toFixed(4));
            const detalhe = adjMotivo.trim()
                || `Setup ${adjSetupH}h${String(adjSetupM).padStart(2, '0')} · Usin. ${adjCorteH}h${String(adjCorteM).padStart(2, '0')} · Insp. ${adjAferH}h${String(adjAferM).padStart(2, '0')}`;
            await ajustarTemposOs(activeData.id, { setup, emCorte, afericao }, detalhe);
            const evs = await eventosProducaoService.fetchPorOs(activeData.id).catch(() => []);
            setEventosOs(evs || []);
            setAjustandoTempos(false);
            notificarApp('Tempos reais ajustados.', 'sucesso');
        } catch (err) {
            notificarApp(err?.message || 'Erro ao ajustar tempos.');
        } finally {
            setSalvandoAjuste(false);
        }
    };

    const gerarRetrabalho = async () => {
        if (criandoRetrabalho) return;
        setCriandoRetrabalho(true);
        try {
            const baseCod = (activeData.codigo_peca || 'OS').trim();
            const novoCod = /-R\d*$/i.test(baseCod) ? `${baseCod}2` : `${baseCod}-R`;
            await addOrdemServico({
                cliente: activeData.cliente || '',
                codigoPeca: novoCod,
                codigoMolde: activeData.codigo_molde || null,
                setor: activeData.setor || 'CNC',
                quantidade: activeData.quantidade || 1,
                isPrioridade: true,
                isRetrabalho: true,
                parent_id: activeData.id,
                linkDesenho: activeData.link_desenho || null,
                linkPrograma: activeData.link_programa || null,
                folhaImagem: activeData.folha_imagem || null,
                prazoEntrega: activeData.prazo_entrega || null,
                tempoEstimadoSetupHoras: activeData.tempo_estimado_setup_horas || 0,
                tempoEstimadoSetupMinutos: activeData.tempo_estimado_setup_minutos || 0,
                tempoEstimadoCorteHoras: activeData.tempo_estimado_corte_horas || 0,
                tempoEstimadoCorteMinutos: activeData.tempo_estimado_corte_minutos || 0,
                observacoes: activeData.motivo_refugo
                    ? `Retrabalho da O.S. ${baseCod} (Refugo: ${activeData.motivo_refugo})`
                    : `Retrabalho da O.S. ${baseCod}`,
            });
            notificarApp(`O.S. de retrabalho ${novoCod} criada na fila.`, 'sucesso');
            onClose?.();
        } finally {
            setCriandoRetrabalho(false);
        }
    };

    const historicoPausas = activeData.historico_pausas || [];
    const activePause = activeData.is_pausado
        ? {
            fase: activeData.status,
            motivo: activeData.motivo_pausa || 'Não informado',
            observacao: activeData.observacao_pausa,
            inicio: activeData.data_pausa,
            duracaoHoras: activeData.data_pausa
                ? (Date.now() - new Date(activeData.data_pausa).getTime()) / 3600000
                : 0,
            isActive: true,
        }
        : null;
    const allPausas = activePause ? [activePause, ...historicoPausas] : historicoPausas;

    const magazinePrevisto = activeData.setor !== 'EDM_FIO' ? (activeData.nx_import?.ferramentas || []) : [];
    const totalFerramentasTab = ferramentasOs.length + quebrasOs.length + magazinePrevisto.length;

    // Linha do tempo da peça: usa eventos_producao reais + fallback com timestamps da própria O.S. para registros antigos
    const movimentacoesOs = (() => {
        const lista = [];
        if (activeData.created_at) {
            lista.push({
                id: 'criacao',
                created_at: activeData.created_at,
                label: 'O.S. criada',
                cls: 'text-[#9DA2AE] border-[#333844] bg-[#1F232B]',
                operador_nome: activeData.programador || activeData.programador_nome || null,
                maquina_nome: null,
                detalhe: activeData.codigo_molde ? `Molde ${activeData.codigo_molde}` : null,
            });
        }
        if (eventosOs.length > 0) {
            eventosOs.forEach((ev) => {
                const meta = TIPOS_EVENTO_PRODUCAO[ev.tipo] || {
                    label: ev.tipo,
                    cls: 'text-[#9DA2AE] border-[#333844] bg-[#1F232B]',
                };
                lista.push({
                    id: ev.id,
                    created_at: ev.created_at,
                    label: meta.label,
                    cls: meta.cls,
                    operador_nome: ev.operador_nome,
                    maquina_nome: ev.maquina_nome,
                    detalhe: ev.detalhe,
                });
            });
        } else {
            const fallbackFases = [
                { ts: activeData.timestamp_entrada_setup, tipo: 'inicio_setup' },
                { ts: activeData.timestamp_entrada_emcorte, tipo: 'inicio_corte' },
                { ts: activeData.timestamp_entrada_afericao, tipo: 'inicio_afericao' },
                {
                    ts: activeData.timestamp_entrada_concluido,
                    tipo: 'conclusao',
                    detalhe: activeData.resultado_afericao || null,
                },
            ];
            fallbackFases.forEach((f, idx) => {
                if (!f.ts) return;
                const meta = TIPOS_EVENTO_PRODUCAO[f.tipo];
                lista.push({
                    id: `fb-${idx}`,
                    created_at: f.ts,
                    label: meta.label,
                    cls: meta.cls,
                    operador_nome: activeData.operador_atual || activeData.operador || null,
                    maquina_nome: activeData.maquina_nome || null,
                    detalhe: f.detalhe || null,
                });
            });
        }
        return lista.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
    })();

    const formatarHMS = (horasDecimal) => {
        if (!horasDecimal || horasDecimal <= 0) return '00:00';
        const h = Math.floor(horasDecimal);
        const m = Math.round((horasDecimal - h) * 60);
        if (m === 60) return `${String(h + 1).padStart(2, '0')}h00`;
        return `${String(h).padStart(2, '0')}h${String(m).padStart(2, '0')}`;
    };

    const statusTexto = activeData.is_pausado
        ? 'Pausado'
        : (activeData.statusLocal || activeData.status || 'A fazer');

    const statusBadgeCls = activeData.is_pausado
        ? 'bg-[rgba(200,85,88,0.14)] text-[#C85558] border-[#C85558]/40'
        : (statusTexto === 'Concluído')
            ? 'bg-[rgba(74,157,116,0.14)] text-[#4A9D74] border-[#4A9D74]/40'
            : (statusTexto === 'A fazer')
                ? 'bg-[#1F232B] text-[#9DA2AE] border-[#333844]'
                : 'bg-[rgba(92,156,230,0.14)] text-[#5C9CE6] border-[#5C9CE6]/40';

    const StatusIcon = activeData.is_pausado
        ? PauseCircle
        : statusTexto === 'Concluído'
            ? CheckCircle2
            : statusTexto === 'A fazer'
                ? History
                : PlayCircle;

    const obsAlterada = obsDraft !== (activeData.observacoes || '');

    return (
        <>
            <Modal
                isOpen={isOpen}
                onClose={onClose}
                title={`O.S. ${activeData.codigo_peca || 'S/N'}`}
                maxWidth="max-w-3xl"
            >
                <div className="space-y-3.5">
                    {/* Cabeçalho compacto */}
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[9px] border border-[#262A33] bg-[#111318] px-3.5 py-2.5">
                        <div className="flex items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-[8px] border border-[#262A33] bg-[#181B22] flex items-center justify-center shrink-0">
                                <StatusIcon className={`w-4 h-4 ${
                                    activeData.is_pausado
                                        ? 'text-[#C85558]'
                                        : statusTexto === 'Concluído'
                                            ? 'text-[#4A9D74]'
                                            : statusTexto === 'A fazer'
                                                ? 'text-[#7B808F]'
                                                : 'text-[#5C9CE6]'
                                }`} />
                            </div>
                            <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-sm font-semibold text-[#E7E9ED] truncate">
                                        {activeData.cliente || 'Cliente não informado'}
                                    </span>
                                    <span className={`px-2 py-0.5 rounded border text-[10px] font-semibold uppercase tracking-wider ${statusBadgeCls}`}>
                                        {statusTexto}
                                    </span>
                                    {activeData.resultado_afericao && (
                                        <span className={`text-[10.5px] font-semibold ${
                                            activeData.resultado_afericao === 'Aprovada' ? 'text-[#4A9D74]' : 'text-[#C85558]'
                                        }`}>
                                            · {activeData.resultado_afericao}
                                        </span>
                                    )}
                                </div>
                                <div className="text-[11px] text-[#7B808F] mt-0.5 flex flex-wrap items-center gap-x-2">
                                    <span className="font-mono text-[#9DA2AE]">{activeData.codigo_peca || 'S/N'}</span>
                                    <span>· {labelSetor(activeData.setor)}</span>
                                    {activeData.codigo_molde && <span>· Molde {activeData.codigo_molde}</span>}
                                    {activeData.created_at && (
                                        <span>· {format(new Date(activeData.created_at), 'dd/MM/yyyy HH:mm')}</span>
                                    )}
                                </div>
                            </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                            <button
                                type="button"
                                onClick={() => setIsFolhaOpen(true)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[7px] border border-[#262A33] bg-[#181B22] hover:border-[#333844] text-xs font-medium text-[#9DA2AE] hover:text-[#E7E9ED] cursor-pointer"
                                title="Imprimir folha de processo"
                            >
                                <Printer className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">Folha</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setIsEditOpen(true)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[7px] border border-[#262A33] bg-[#181B22] hover:border-[#D97D3D]/50 text-xs font-medium text-[#9DA2AE] hover:text-[#D97D3D] cursor-pointer"
                                title="Editar O.S."
                            >
                                <Pencil className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">Editar</span>
                            </button>
                            {isGestor && onDeleteRequest && (
                                <button
                                    type="button"
                                    onClick={() => onDeleteRequest(activeData)}
                                    className="p-1.5 rounded-[7px] border border-[#262A33] bg-[#181B22] hover:border-[#C85558]/50 text-[#7B808F] hover:text-[#C85558] cursor-pointer"
                                    title="Excluir O.S."
                                >
                                    <Trash className="w-3.5 h-3.5" />
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Abas internas para eliminar rolagem excessiva */}
                    <div className="flex items-center gap-1 p-1 rounded-[8px] border border-[#262A33] bg-[#111318] w-fit">
                        <button
                            type="button"
                            onClick={() => setAba('resumo')}
                            className={`px-3 py-1 rounded-[6px] text-xs font-semibold cursor-pointer transition-colors ${
                                aba === 'resumo' ? 'bg-[#D97D3D] text-[#111318]' : 'text-[#7B808F] hover:text-[#E7E9ED]'
                            }`}
                        >
                            Resumo
                        </button>
                        <button
                            type="button"
                            onClick={() => setAba('movimentacoes')}
                            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-[6px] text-xs font-semibold cursor-pointer transition-colors ${
                                aba === 'movimentacoes' ? 'bg-[#D97D3D] text-[#111318]' : 'text-[#7B808F] hover:text-[#E7E9ED]'
                            }`}
                        >
                            Movimentações
                            <span className={`font-mono text-[10px] px-1 rounded ${
                                aba === 'movimentacoes' ? 'bg-black/15' : 'bg-[#181B22] text-[#565B68]'
                            }`}>
                                {movimentacoesOs.length}
                            </span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setAba('pausas')}
                            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-[6px] text-xs font-semibold cursor-pointer transition-colors ${
                                aba === 'pausas' ? 'bg-[#D97D3D] text-[#111318]' : 'text-[#7B808F] hover:text-[#E7E9ED]'
                            }`}
                        >
                            Pausas
                            <span className={`font-mono text-[10px] px-1 rounded ${
                                aba === 'pausas'
                                    ? 'bg-black/15'
                                    : activePause
                                        ? 'bg-[rgba(200,85,88,0.2)] text-[#C85558]'
                                        : 'bg-[#181B22] text-[#565B68]'
                            }`}>
                                {allPausas.length}
                            </span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setAba('ferramentas')}
                            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-[6px] text-xs font-semibold cursor-pointer transition-colors ${
                                aba === 'ferramentas' ? 'bg-[#D97D3D] text-[#111318]' : 'text-[#7B808F] hover:text-[#E7E9ED]'
                            }`}
                        >
                            Ferramentas
                            <span className={`font-mono text-[10px] px-1 rounded ${
                                aba === 'ferramentas'
                                    ? 'bg-black/15'
                                    : quebrasOs.length > 0
                                        ? 'bg-[rgba(200,85,88,0.2)] text-[#C85558]'
                                        : 'bg-[#181B22] text-[#565B68]'
                            }`}>
                                {totalFerramentasTab}
                            </span>
                        </button>
                    </div>

                    {/* Corpo das abas com altura fixa para o topo do modal nunca se mexer ao trocar de aba */}
                    <div className="h-[430px] overflow-y-auto custom-scrollbar pr-0.5">
                    {/* ==================== ABA 1: RESUMO (2 COLUNAS COMPACTAS) ==================== */}
                    {aba === 'resumo' && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 items-start">
                            {/* COLUNA ESQUERDA: Produção + Tempos & Custos */}
                            <div className="space-y-3">
                                {/* Produção & Lote */}
                                <div className="rounded-[9px] border border-[#262A33] bg-[#111318] p-3 space-y-2 text-xs">
                                    <div className="flex items-center justify-between">
                                        <span className="text-[10px] font-semibold uppercase tracking-wider text-[#565B68] flex items-center gap-1.5">
                                            <Settings className="w-3.5 h-3.5" /> Produção
                                        </span>
                                        {activeData.quantidade > 1 && (
                                            <div className="flex items-center gap-1.5 font-mono text-[11px]">
                                                <span className="text-[#4A9D74] font-semibold">{activeData.quantidade_concluida || 0}</span>
                                                <span className="text-[#565B68]">/</span>
                                                {isEditingTotal ? (
                                                    <span className="inline-flex items-center gap-1">
                                                        <input
                                                            type="number"
                                                            min="1"
                                                            value={newTotal}
                                                            onChange={(e) => setNewTotal(parseInt(e.target.value, 10) || 1)}
                                                            className="w-12 bg-[#181B22] border border-[#D97D3D] rounded px-1.5 py-0.5 text-white text-xs"
                                                            autoFocus
                                                        />
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                editOrdemServico(activeData.id, { quantidade: newTotal });
                                                                setIsEditingTotal(false);
                                                            }}
                                                            className="bg-[#4A9D74] text-[#111318] p-0.5 rounded cursor-pointer"
                                                        >
                                                            <Check className="w-3 h-3" />
                                                        </button>
                                                    </span>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        onClick={() => { setNewTotal(activeData.quantidade); setIsEditingTotal(true); }}
                                                        className="inline-flex items-center gap-1 text-[#9DA2AE] hover:text-[#D97D3D] cursor-pointer"
                                                        title="Alterar quantidade do lote"
                                                    >
                                                        {activeData.quantidade} pçs
                                                        <Pencil className="w-2.5 h-2.5" />
                                                    </button>
                                                )}
                                            </div>
                                        )}
                                    </div>

                                    <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 pt-1">
                                        <div>
                                            <span className="text-[10px] text-[#565B68] block">Máquina</span>
                                            <span className="text-[#E7E9ED] font-medium truncate block">{activeData.maquina_nome || '—'}</span>
                                        </div>
                                        <div>
                                            <div className="flex items-center justify-between gap-1">
                                                <span className="text-[10px] text-[#565B68]">Operador</span>
                                                {podeTrocarOperador && !trocandoOperador && operadoresDisponiveis.length > 0 && (
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setNovoOperador(activeData.operador_atual || activeData.operador || operadoresDisponiveis[0] || '');
                                                            setTrocandoOperador(true);
                                                        }}
                                                        className="text-[10px] font-semibold text-[#D97D3D] hover:underline cursor-pointer"
                                                    >
                                                        Trocar
                                                    </button>
                                                )}
                                            </div>
                                            {trocandoOperador ? (
                                                <div className="mt-1 flex items-center gap-1">
                                                    <AppSelect
                                                        value={novoOperador}
                                                        onChange={(e) => setNovoOperador(e.target.value)}
                                                        className="flex-1 min-w-0 bg-[#181B22] border border-[#D97D3D]/60 rounded-[6px] px-1.5 py-0.5 text-[11px] text-[#E7E9ED] outline-none"
                                                    >
                                                        {operadoresDisponiveis.map((nome) => (
                                                            <option key={nome} value={nome}>{nome}</option>
                                                        ))}
                                                    </AppSelect>
                                                    <button
                                                        type="button"
                                                        disabled={salvandoOperador}
                                                        onClick={salvarTrocaOperador}
                                                        className="px-1.5 py-0.5 rounded bg-[#4A9D74] text-[#111318] text-[10px] font-semibold cursor-pointer disabled:opacity-50"
                                                        title="Confirmar troca"
                                                    >
                                                        <Check className="w-3 h-3" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setTrocandoOperador(false)}
                                                        className="px-1.5 py-0.5 rounded border border-[#262A33] text-[#7B808F] hover:text-[#E7E9ED] text-[10px] cursor-pointer"
                                                    >
                                                        ×
                                                    </button>
                                                </div>
                                            ) : (
                                                <span className="text-[#E7E9ED] font-medium truncate block">{activeData.operador_atual || activeData.operador || '—'}</span>
                                            )}
                                        </div>
                                        {(activeData.programador || activeData.programador_nome) && (
                                            <div>
                                                <span className="text-[10px] text-[#565B68] block">Programador</span>
                                                <span className="text-[#E7E9ED] font-medium truncate block">{activeData.programador || activeData.programador_nome}</span>
                                            </div>
                                        )}
                                    </div>

                                    {(activeData.link_desenho || activeData.link_programa) && (
                                        <div className="pt-2 border-t border-[#262A33] space-y-1.5">
                                            {activeData.link_desenho && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        navigator.clipboard.writeText(activeData.link_desenho);
                                                        setCopied(true);
                                                        setTimeout(() => setCopied(false), 1800);
                                                    }}
                                                    className="w-full flex items-center justify-between gap-2 bg-[#181B22] border border-[#262A33] hover:border-[#333844] rounded-[6px] px-2.5 py-1.5 text-left cursor-pointer"
                                                    title="Copiar caminho do desenho"
                                                >
                                                    <span className="flex items-center gap-1.5 min-w-0">
                                                        <LinkIcon className="w-3.5 h-3.5 text-[#7B808F] shrink-0" />
                                                        <span className="text-[11px] font-mono text-[#9DA2AE] truncate">{activeData.link_desenho}</span>
                                                    </span>
                                                    {copied ? <Check className="w-3.5 h-3.5 text-[#4A9D74] shrink-0" /> : <Copy className="w-3.5 h-3.5 text-[#565B68] shrink-0" />}
                                                </button>
                                            )}
                                            {activeData.link_programa && (
                                                <div className="flex items-center gap-1.5 bg-[#181B22] border border-[#262A33] rounded-[6px] px-2.5 py-1.5">
                                                    <LinkIcon className="w-3.5 h-3.5 text-[#D97D3D] shrink-0" />
                                                    <span className="text-[11px] font-mono text-[#9DA2AE] truncate">{activeData.link_programa}</span>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>

                                {/* Tempos previsto × real + Custos (admin) */}
                                <div className="rounded-[9px] border border-[#262A33] bg-[#111318] p-3 space-y-2">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-[10px] font-semibold uppercase tracking-wider text-[#565B68] flex items-center gap-1.5">
                                            <Clock className="w-3.5 h-3.5" /> Tempos · Previsto × Real
                                        </span>
                                        <div className="flex items-center gap-2">
                                            {tempos.eficienciaCam != null && !ajustandoTempos && (
                                                <span className="font-mono text-[11px] font-semibold text-[#D97D3D]">
                                                    Eficiência {tempos.eficienciaCam.toFixed(0)}%
                                                </span>
                                            )}
                                            {isGestor && !ajustandoTempos && (
                                                <button
                                                    type="button"
                                                    onClick={abrirAjusteTempos}
                                                    className="text-[10.5px] font-semibold text-[#7B808F] hover:text-[#D97D3D] cursor-pointer"
                                                    title="Corrigir horas reais manualmente"
                                                >
                                                    Ajustar
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    {ajustandoTempos ? (
                                        <div className="space-y-2 pt-1">
                                            {[
                                                { label: 'Setup', h: adjSetupH, setH: setAdjSetupH, m: adjSetupM, setM: setAdjSetupM },
                                                { label: 'Usinagem', h: adjCorteH, setH: setAdjCorteH, m: adjCorteM, setM: setAdjCorteM },
                                                { label: 'Inspeção', h: adjAferH, setH: setAdjAferH, m: adjAferM, setM: setAdjAferM },
                                            ].map((row) => (
                                                <div key={row.label} className="flex items-center justify-between gap-2 text-xs">
                                                    <span className="text-[#9DA2AE]">{row.label}</span>
                                                    <div className="flex items-center gap-1">
                                                        <input
                                                            type="number"
                                                            min={0}
                                                            value={row.h}
                                                            onChange={(e) => row.setH(Math.max(0, parseInt(e.target.value, 10) || 0))}
                                                            className="w-14 rounded border border-[#333844] bg-[#181B22] px-1.5 py-0.5 text-xs text-[#E7E9ED] font-mono text-right"
                                                        />
                                                        <span className="text-[#565B68]">h</span>
                                                        <input
                                                            type="number"
                                                            min={0}
                                                            max={59}
                                                            value={row.m}
                                                            onChange={(e) => row.setM(Math.max(0, Math.min(59, parseInt(e.target.value, 10) || 0)))}
                                                            className="w-12 rounded border border-[#333844] bg-[#181B22] px-1.5 py-0.5 text-xs text-[#E7E9ED] font-mono text-right"
                                                        />
                                                        <span className="text-[#565B68]">m</span>
                                                    </div>
                                                </div>
                                            ))}
                                            <input
                                                type="text"
                                                value={adjMotivo}
                                                onChange={(e) => setAdjMotivo(e.target.value)}
                                                placeholder="Motivo do ajuste (opcional, ex.: esqueceu de pausar)"
                                                className="w-full rounded border border-[#262A33] bg-[#181B22] px-2 py-1 text-[11px] text-[#E7E9ED] placeholder-[#565B68] outline-none focus:border-[#D97D3D]"
                                            />
                                            <div className="flex items-center justify-end gap-1.5 pt-1">
                                                <button
                                                    type="button"
                                                    disabled={salvandoAjuste}
                                                    onClick={() => setAjustandoTempos(false)}
                                                    className="px-2.5 py-1 rounded-[6px] border border-[#262A33] text-[11px] font-medium text-[#7B808F] hover:text-[#E7E9ED] cursor-pointer"
                                                >
                                                    Cancelar
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={salvandoAjuste}
                                                    onClick={salvarAjusteTempos}
                                                    className="px-2.5 py-1 rounded-[6px] bg-[#D97D3D] hover:bg-[#e58a4b] text-[11px] font-semibold text-[#111318] cursor-pointer disabled:opacity-50"
                                                >
                                                    {salvandoAjuste ? 'Salvando…' : 'Salvar ajuste'}
                                                </button>
                                            </div>
                                        </div>
                                    ) : (
                                    <div className="grid grid-cols-[1fr_auto_auto] gap-x-4 gap-y-1 text-xs items-center">
                                        <span className="text-[10px] text-[#565B68]" />
                                        <span className="text-[10px] uppercase text-[#565B68] text-right">Prev.</span>
                                        <span className="text-[10px] uppercase text-[#565B68] text-right">Real</span>

                                        <span className="text-[#9DA2AE]">Setup</span>
                                        <span className="font-mono text-[#7B808F] text-right">{formatarHMS(tempos.setupEst)}</span>
                                        <span className="font-mono text-[#E7E9ED] text-right">{formatarHMS(tempos.setupReal)}</span>

                                        <span className="text-[#9DA2AE]">Usinagem</span>
                                        <span className="font-mono text-[#7B808F] text-right">{formatarHMS(tempos.corteEst)}</span>
                                        <span className="font-mono text-[#E7E9ED] text-right">{formatarHMS(tempos.corteReal)}</span>

                                        <span className="text-[#9DA2AE]">Inspeção</span>
                                        <span className="font-mono text-[#565B68] text-right">—</span>
                                        <span className="font-mono text-[#E7E9ED] text-right">{formatarHMS(tempos.afericaoReal)}</span>
                                    </div>
                                    )}

                                    {isGestor && (custoInfo.custo > 0 || activeData.valor_orcado != null) && (
                                        <div className="pt-2 border-t border-[#262A33] flex flex-wrap items-center justify-between gap-2 text-xs">
                                            {custoInfo.custo > 0 && (
                                                <span className="text-[#9DA2AE]">
                                                    Custo: <strong className="font-mono text-[#D97D3D]">{formatarMoedaBRL(custoInfo.custo)}</strong>
                                                    <span className="text-[10.5px] text-[#565B68] ml-1">
                                                        {custoInfo.origem === 'externo'
                                                            ? '(serviço externo)'
                                                            : `(${custoInfo.horas.toFixed(1)}h × R$ ${custoInfo.rate}/h)`}
                                                    </span>
                                                </span>
                                            )}
                                            {activeData.valor_orcado != null && (
                                                <span className="text-[#7B808F] font-mono">
                                                    Orç.: <strong className="text-[#E7E9ED]">{formatarMoedaBRL(activeData.valor_orcado)}</strong>
                                                </span>
                                            )}
                                        </div>
                                    )}
                                </div>

                                {/* Orçamento de horas na fila do molde (gestor) */}
                                {isGestor && emFila && (
                                    <div className="rounded-[9px] border border-[#D97D3D]/35 bg-[#D97D3D]/10 p-3 space-y-2">
                                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[#D97D3D]">Tempos previstos (fila do molde)</p>
                                        <div className="grid grid-cols-2 gap-2 text-xs">
                                            <div>
                                                <span className="text-[10px] text-[#9DA2AE] block mb-1">Setup</span>
                                                <div className="flex items-center gap-1">
                                                    <input type="number" min={0} value={setupH} onChange={(e) => setSetupH(Math.max(0, parseInt(e.target.value, 10) || 0))} className="w-12 rounded border border-[#333844] bg-[#111318] px-1.5 py-1 text-xs text-[#E7E9ED] font-mono" />
                                                    <span className="text-[#7B808F]">h</span>
                                                    <input type="number" min={0} max={59} value={setupM} onChange={(e) => setSetupM(Math.max(0, Math.min(59, parseInt(e.target.value, 10) || 0)))} className="w-12 rounded border border-[#333844] bg-[#111318] px-1.5 py-1 text-xs text-[#E7E9ED] font-mono" />
                                                    <span className="text-[#7B808F]">m</span>
                                                </div>
                                            </div>
                                            <div>
                                                <span className="text-[10px] text-[#9DA2AE] block mb-1">Usinagem</span>
                                                <div className="flex items-center gap-1">
                                                    <input type="number" min={0} value={corteH} onChange={(e) => setCorteH(Math.max(0, parseInt(e.target.value, 10) || 0))} className="w-12 rounded border border-[#333844] bg-[#111318] px-1.5 py-1 text-xs text-[#E7E9ED] font-mono" />
                                                    <span className="text-[#7B808F]">h</span>
                                                    <input type="number" min={0} max={59} value={corteM} onChange={(e) => setCorteM(Math.max(0, Math.min(59, parseInt(e.target.value, 10) || 0)))} className="w-12 rounded border border-[#333844] bg-[#111318] px-1.5 py-1 text-xs text-[#E7E9ED] font-mono" />
                                                    <span className="text-[#7B808F]">m</span>
                                                </div>
                                            </div>
                                        </div>
                                        <button type="button" onClick={salvarTemposOrcados} className="rounded-[6px] bg-[#D97D3D] px-2.5 py-1 text-[11px] font-semibold text-[#111318] cursor-pointer">
                                            Salvar tempos
                                        </button>
                                    </div>
                                )}
                            </div>

                            {/* COLUNA DIREITA: Print + Caminho + Observações + Refugo */}
                            <div className="space-y-3">
                                {printSrc && (
                                    <div className="w-full max-h-36 rounded-[9px] border border-[#262A33] bg-[#0c0d10] flex items-center justify-center overflow-hidden p-1.5">
                                        <img src={printSrc} alt="Desenho da peça" className="max-w-full max-h-32 object-contain" />
                                    </div>
                                )}

                                {/* Caminho da peça + horas consolidadas do grupo */}
                                <div className="rounded-[9px] border border-[#262A33] bg-[#111318] p-3 space-y-2">
                                    <RoteiroFluxo
                                        os={activeData}
                                        irmaos={irmaos}
                                        compact
                                        onToggleMarco={async (passoId, feito) => {
                                            const base = Array.isArray(activeData.roteiro) && activeData.roteiro.length
                                                ? activeData.roteiro
                                                : (irmaos.find((k) => Array.isArray(k.roteiro) && k.roteiro.length)?.roteiro);
                                            if (!Array.isArray(base) || !base.length) return;
                                            const next = base.map((p) => (p.id === passoId ? { ...p, feito } : p));
                                            await syncRoteiroGrupo(activeData, next);
                                        }}
                                    />
                                    {resumoGrupo && (
                                        <div className="pt-2 border-t border-[#262A33] space-y-1">
                                            <div className="flex items-center justify-between text-[10.5px]">
                                                <span className="uppercase font-semibold text-[#565B68]">Etapas desta peça</span>
                                                <span className="font-mono font-semibold text-[#D97D3D]">Total {resumoGrupo.formatado.totalReal}</span>
                                            </div>
                                            {resumoGrupo.etapas.map((et, idx) => (
                                                <div key={et.id || idx} className="flex items-center justify-between text-[11px] gap-2">
                                                    <span className={`truncate ${et.id === activeData.id ? 'text-[#D97D3D] font-semibold' : 'text-[#9DA2AE]'}`}>
                                                        {idx + 1}. {et.setorLabel} · <span className="text-[#565B68]">{et.status}</span>
                                                    </span>
                                                    <span className="font-mono text-[#E7E9ED] shrink-0">{et.formatado.totalReal}</span>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                {/* Observações */}
                                <div className="rounded-[9px] border border-[#262A33] bg-[#111318] p-3 space-y-1.5">
                                    <div className="flex items-center justify-between">
                                        <span className="text-[10px] font-semibold uppercase tracking-wider text-[#565B68]">Observações</span>
                                        {obsAlterada && (
                                            <button
                                                type="button"
                                                disabled={salvandoObs}
                                                onClick={salvarObservacoes}
                                                className="text-[11px] font-semibold text-[#D97D3D] hover:underline cursor-pointer disabled:opacity-50"
                                            >
                                                {salvandoObs ? 'Salvando…' : 'Salvar'}
                                            </button>
                                        )}
                                    </div>
                                    <textarea
                                        value={obsDraft}
                                        onChange={(e) => setObsDraft(e.target.value)}
                                        rows={2}
                                        className="w-full px-2.5 py-1.5 border border-[#262A33] bg-[#181B22] rounded-[6px] text-xs text-[#E7E9ED] placeholder-[#565B68] focus:outline-none focus:border-[#D97D3D] resize-none"
                                        placeholder="Anotações de chão de fábrica, pedido do cliente…"
                                    />
                                </div>

                                {/* Justificativa de Refugo + Retrabalho em 1 clique */}
                                {activeData.resultado_afericao === 'Refugo' && (
                                    <div className="rounded-[9px] border border-[#C85558]/35 bg-[rgba(200,85,88,0.08)] p-3 space-y-2">
                                        <span className="text-[10px] font-semibold uppercase tracking-wider text-[#C85558] block">
                                            Peça refugada
                                        </span>
                                        {activeData.motivo_refugo && (
                                            <p className="text-xs text-[#E7E9ED] italic leading-relaxed">
                                                &quot;{activeData.motivo_refugo}&quot;
                                            </p>
                                        )}
                                        {retrabalhoExistente ? (
                                            <div className="inline-flex items-center gap-1.5 rounded-[7px] border border-[#4A9D74]/35 bg-[rgba(74,157,116,0.1)] px-2.5 py-1.5 text-[11.5px] font-medium text-[#4A9D74]">
                                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                                <span>
                                                    Retrabalho já criado: <strong className="font-mono">{retrabalhoExistente.codigo_peca || 'S/N'}</strong> ({retrabalhoExistente.status || 'A fazer'})
                                                </span>
                                            </div>
                                        ) : (
                                            <button
                                                type="button"
                                                disabled={criandoRetrabalho}
                                                onClick={gerarRetrabalho}
                                                className="inline-flex items-center gap-1.5 rounded-[7px] bg-[#D97D3D] hover:bg-[#e58a4b] px-3 py-1.5 text-xs font-semibold text-[#111318] cursor-pointer disabled:opacity-50"
                                            >
                                                <RotateCcw className="w-3.5 h-3.5" />
                                                {criandoRetrabalho ? 'Criando retrabalho…' : 'Gerar O.S. de Retrabalho'}
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* ==================== ABA: MOVIMENTAÇÕES (QUEM E QUE HORAS) ==================== */}
                    {aba === 'movimentacoes' && (
                        <div className="rounded-[9px] border border-[#262A33] bg-[#111318] overflow-hidden">
                            {movimentacoesOs.length === 0 ? (
                                <p className="p-6 text-center text-xs text-[#7B808F]">
                                    Nenhuma movimentação registrada para esta O.S.
                                </p>
                            ) : (
                                <div className="overflow-y-auto max-h-[320px]">
                                    <table className="w-full text-xs text-left table-fixed">
                                        <thead className="text-[10px] uppercase bg-[#181B22] text-[#565B68] border-b border-[#262A33]">
                                            <tr>
                                                <th className="px-2.5 py-2 font-semibold w-[96px]">Data / Hora</th>
                                                <th className="px-2.5 py-2 font-semibold w-[132px]">Evento</th>
                                                <th className="px-2.5 py-2 font-semibold w-[22%]">Operador</th>
                                                <th className="px-2.5 py-2 font-semibold w-[24%]">Máquina</th>
                                                <th className="px-2.5 py-2 font-semibold">Detalhe</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[#262A33] text-[#E7E9ED]">
                                            {movimentacoesOs.map((m) => {
                                                const d = new Date(m.created_at);
                                                return (
                                                    <tr key={m.id}>
                                                        <td className="px-2.5 py-2 font-mono text-[11.5px] text-[#9DA2AE] whitespace-nowrap">
                                                            {isNaN(d) ? '—' : format(d, 'dd/MM HH:mm')}
                                                        </td>
                                                        <td className="px-2.5 py-2 whitespace-nowrap">
                                                            <span className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${m.cls}`}>
                                                                {m.label}
                                                            </span>
                                                        </td>
                                                        <td className="px-2.5 py-2 text-[#E7E9ED] font-medium truncate" title={m.operador_nome || undefined}>
                                                            {m.operador_nome || <span className="text-[#565B68]">—</span>}
                                                        </td>
                                                        <td className="px-2.5 py-2 text-[#9DA2AE] truncate" title={m.maquina_nome || undefined}>
                                                            {m.maquina_nome || <span className="text-[#565B68]">—</span>}
                                                        </td>
                                                        <td className="px-2.5 py-2 text-[#7B808F] truncate" title={m.detalhe || undefined}>
                                                            {m.detalhe || '—'}
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    )}

                    {/* ==================== ABA 2: PAUSAS ==================== */}
                    {aba === 'pausas' && (
                        <div className="rounded-[9px] border border-[#262A33] bg-[#111318] overflow-hidden">
                            {allPausas.length === 0 ? (
                                <p className="p-6 text-center text-xs text-[#7B808F]">
                                    Nenhuma pausa registrada no ciclo desta peça.
                                </p>
                            ) : (
                                <div className="overflow-x-auto max-h-[55vh]">
                                    <table className="w-full text-xs text-left">
                                        <thead className="text-[10px] uppercase bg-[#181B22] text-[#565B68] border-b border-[#262A33]">
                                            <tr>
                                                <th className="px-3.5 py-2 font-semibold">Fase</th>
                                                <th className="px-3.5 py-2 font-semibold">Motivo / Obs</th>
                                                <th className="px-3.5 py-2 font-semibold">Início</th>
                                                <th className="px-3.5 py-2 font-semibold text-right">Duração</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[#262A33] text-[#E7E9ED]">
                                            {allPausas.map((pausa, idx) => (
                                                <tr key={idx} className={pausa.isActive ? 'bg-[rgba(217,125,61,0.06)]' : ''}>
                                                    <td className="px-3.5 py-2 whitespace-nowrap">
                                                        <span className="inline-flex items-center gap-1.5">
                                                            {pausa.isActive && <span className="w-1.5 h-1.5 rounded-full bg-[#D97D3D] animate-pulse" />}
                                                            {PHASE_NAMES[pausa.fase] || pausa.fase || '—'}
                                                        </span>
                                                    </td>
                                                    <td className="px-3.5 py-2">
                                                        <div className="font-medium text-[#E7E9ED]">{pausa.motivo}</div>
                                                        {pausa.observacao && (
                                                            <div className="text-[10.5px] text-[#7B808F] italic mt-0.5">"{pausa.observacao}"</div>
                                                        )}
                                                    </td>
                                                    <td className="px-3.5 py-2 text-[#7B808F] font-mono whitespace-nowrap">
                                                        {pausa.inicio ? format(new Date(pausa.inicio), 'dd/MM HH:mm') : '—'}
                                                    </td>
                                                    <td className="px-3.5 py-2 text-right font-mono font-semibold whitespace-nowrap">
                                                        <span className={pausa.isActive ? 'text-[#D97D3D]' : 'text-[#C85558]'}>
                                                            {formatarHMS(pausa.duracaoHoras)}
                                                        </span>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    )}

                    {/* ==================== ABA 3: FERRAMENTAS & QUEBRAS ==================== */}
                    {aba === 'ferramentas' && (
                        <div className="space-y-3">
                            {totalFerramentasTab === 0 ? (
                                <div className="rounded-[9px] border border-[#262A33] bg-[#111318] p-6 text-center text-xs text-[#7B808F]">
                                    Nenhuma ferramenta ou quebra registrada nesta O.S.
                                </div>
                            ) : (
                                <>
                                    {magazinePrevisto.length > 0 && (
                                        <div className="rounded-[9px] border border-[#262A33] bg-[#111318] p-3 space-y-2">
                                            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#565B68]">
                                                Magazine previsto (CAM)
                                            </span>
                                            <div className="flex flex-wrap gap-1.5">
                                                {magazinePrevisto.map((f, idx) => (
                                                    <span key={idx} className="inline-flex items-center gap-1 bg-[#181B22] border border-[#262A33] rounded px-2 py-1 text-xs">
                                                        <span className="font-mono text-[#D97D3D] font-semibold">{f.codigoT || `T${String(idx + 1).padStart(2, '0')}`}</span>
                                                        <span className="text-[#E7E9ED]">{f.nome || 'Ferramenta'}</span>
                                                    </span>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {ferramentasOs.length > 0 && (
                                        <div className="rounded-[9px] border border-[#262A33] bg-[#111318] divide-y divide-[#262A33]">
                                            {ferramentasOs.map((f) => {
                                                const statusTag = f.ativo
                                                    ? { txt: 'Na máquina', cls: 'text-[#4A9D74] border-[#4A9D74]/40 bg-[#4A9D74]/10' }
                                                    : f.motivo_remocao === 'quebra'
                                                        ? { txt: 'Quebrou', cls: 'text-[#C85558] border-[#C85558]/40 bg-[rgba(200,85,88,0.1)]' }
                                                        : { txt: 'Finalizada', cls: 'text-[#7B808F] border-[#333844] bg-[#181B22]' };
                                                return (
                                                    <div key={f.id} className="px-3.5 py-2 flex items-center justify-between gap-2 text-xs">
                                                        <div className="min-w-0">
                                                            <span className="font-medium text-[#E7E9ED]">
                                                                {f.posicao ? <span className="font-mono text-[#D97D3D] mr-1.5">{f.posicao}</span> : null}
                                                                {f.item_nome}{f.quantidade > 1 ? ` ×${f.quantidade}` : ''}
                                                            </span>
                                                            <p className="text-[11px] text-[#7B808F]">
                                                                {f.operador_nome || '—'}
                                                                {f.instalado_em ? ` · ${format(new Date(f.instalado_em), 'dd/MM HH:mm')}` : ''}
                                                            </p>
                                                        </div>
                                                        <span className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded border shrink-0 ${statusTag.cls}`}>
                                                            {statusTag.txt}
                                                        </span>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}

                                    {quebrasOs.length > 0 && (
                                        <div className="space-y-2">
                                            {quebrasOs.map((q) => (
                                                <div key={q.id} className="rounded-[8px] border border-[#C85558]/35 bg-[rgba(200,85,88,0.08)] p-2.5 text-xs">
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="font-semibold text-[#C85558] inline-flex items-center gap-1.5">
                                                            <Wrench className="w-3.5 h-3.5" /> Quebra: {q.item_nome}
                                                        </span>
                                                        <span className="text-[10.5px] font-mono text-[#7B808F]">
                                                            {q.created_at ? format(new Date(q.created_at), 'dd/MM HH:mm') : ''}
                                                        </span>
                                                    </div>
                                                    <p className="text-[#9DA2AE] mt-0.5">
                                                        {q.maquina_nome || 'Máquina'}{q.operador_nome ? ` · ${q.operador_nome}` : ''}
                                                    </p>
                                                    {q.observacao && <p className="text-[11px] text-[#7B808F] italic mt-1">{q.observacao}</p>}
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </>
                            )}
                        </div>
                    )}
                    </div>
                </div>
            </Modal>

            <EditOSModal
                isOpen={isEditOpen}
                onClose={() => setIsEditOpen(false)}
                osData={activeData}
            />
            {isFolhaOpen && (
                <FolhaProcessoModal osList={[activeData]} onClose={() => setIsFolhaOpen(false)} />
            )}
        </>
    );
}
