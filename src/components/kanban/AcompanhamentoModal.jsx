import React, { useState, useEffect } from 'react';
import Modal from '../common/Modal';
import EditOSModal from './EditOSModal';
import { Clock, Settings, CheckCircle2, PauseCircle, PlayCircle, History, AlertTriangle, Trash, Link as LinkIcon, Copy, Check, Pencil, Printer, Wrench } from 'lucide-react';
import FolhaProcessoModal from './FolhaProcessoModal';
import { useFolhaImagemSrc } from '../../services/osPrints';
import { ferramentasMaquinaService } from '../../services/ferramentasMaquinaService';
import { historicoQuebrasEstoqueService } from '../../services/historicoQuebrasEstoqueService';
import { format } from 'date-fns';
import { useAppStore } from '../../store/useAppStore';
import { useAuthStore } from '../../store/useAuthStore';
import { listarKanbansDoGrupo, labelSetor, custoHoraKanban, horasKanban, kanbanEmFila } from '../../constants/osWorkflow';
import { consolidarHorasGrupo } from '../../utils/horasProducao';
import RoteiroFluxo from './RoteiroFluxo';
import { formatarMoedaBRL } from '../../utils/formatters';

export default function AcompanhamentoModal({ isOpen, onClose, osData, onDeleteRequest, onPauseRequest }) {
    if (!osData) return null;

    const [copied, setCopied] = useState(false);
    const [isFolhaOpen, setIsFolhaOpen] = useState(false);
    const [isEditOpen, setIsEditOpen] = useState(false);
    const [obsDraft, setObsDraft] = useState('');
    const [isEditingTotal, setIsEditingTotal] = useState(false);
    const [setupH, setSetupH] = useState(0);
    const [setupM, setSetupM] = useState(0);
    const [corteH, setCorteH] = useState(0);
    const [corteM, setCorteM] = useState(0);

    // Busca a versão mais atualizada da OS do store para garantir que vemos as mudanças de Realtime
    const currentOs = useAppStore(state => {
        const kanban = state.kanban;
        for (const col of Object.keys(kanban)) {
            const found = kanban[col].find(o => o.id === osData.id);
            if (found) return found;
        }
        return osData;
    });

    const activeData = currentOs || osData;
    const kanban = useAppStore((s) => s.kanban);
    const configuracoesGlobais = useAppStore((s) => s.configuracoesGlobais);
    const syncRoteiroGrupo = useAppStore((s) => s.syncRoteiroGrupo);
    const irmaos = listarKanbansDoGrupo(kanban, activeData);
    const resumoGrupo = irmaos.length > 1 ? consolidarHorasGrupo(irmaos, configuracoesGlobais || {}) : null;
    const printSrc = useFolhaImagemSrc(activeData.folha_imagem);
    const custoInfo = custoHoraKanban(activeData, configuracoesGlobais || {});
    const tempos = horasKanban(activeData, { incluirAoVivo: true });
    const editOrdemServico = useAppStore((s) => s.editOrdemServico);
    const isGestor = useAuthStore((s) => s.role) === 'admin';
    const emFila = kanbanEmFila(activeData);
    const [newTotal, setNewTotal] = useState(activeData.quantidade || 1);
    const [ferramentasOs, setFerramentasOs] = useState([]);
    const [quebrasOs, setQuebrasOs] = useState([]);

    useEffect(() => {
        if (!isOpen || !activeData?.id) return;
        let ativo = true;
        Promise.all([
            ferramentasMaquinaService.fetchPorOs(activeData.id).catch(() => []),
            historicoQuebrasEstoqueService.fetchPorOs(activeData.id).catch(() => []),
        ]).then(([ferrs, quebrs]) => {
            if (!ativo) return;
            setFerramentasOs(ferrs || []);
            setQuebrasOs(quebrs || []);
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
    }, [activeData.id, activeData.tempo_estimado_setup_horas, activeData.tempo_estimado_setup_minutos, activeData.tempo_estimado_corte_horas, activeData.tempo_estimado_corte_minutos]);

    const salvarTemposOrcados = async () => {
        await editOrdemServico(activeData.id, {
            tempoEstimadoSetupHoras: setupH,
            tempoEstimadoSetupMinutos: setupM,
            tempoEstimadoCorteHoras: corteH,
            tempoEstimadoCorteMinutos: corteM,
        });
    };

    const temposFases = activeData.tempos_fases || { setup: 0, emCorte: 0, afericao: 0 };
    const historicoPausas = activeData.historico_pausas || [];

    const formatarHoras = (horasDecimal) => {
        if (!horasDecimal) return '00:00:00';
        const h = Math.floor(horasDecimal);
        const m = Math.floor((horasDecimal - h) * 60);
        const s = Math.floor((((horasDecimal - h) * 60) - m) * 60);
        return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    };

    const getStatusIcon = () => {
        const isPausado = osData.is_pausado;
        if (isPausado) return <PauseCircle className="w-6 h-6 text-[#C85558]" />;
        if (osData.statusLocal === 'Concluído' || osData.status === 'Concluído') return <CheckCircle2 className="w-6 h-6 text-kanban-green" />;
        if (osData.statusLocal === 'A fazer' || osData.status === 'A fazer') return <History className="w-6 h-6 text-[#565B68]" />;
        return <PlayCircle className="w-6 h-6 text-[#4A9D74]" />;
    };

    return (
        <>
            <Modal isOpen={isOpen} onClose={onClose} title={`O.S. ${activeData.codigo_peca || ''} — Detalhes da Ordem`} maxWidth="max-w-3xl">
                <div className="space-y-6">

                    {/* Header Profile */}
                    <div className="flex flex-col sm:flex-row bg-[#181B22] border border-[#262A33] rounded-xl p-4 sm:p-5 items-start sm:items-center justify-between gap-3">
                        <div className="flex gap-4 items-center">
                            <div className="p-3 bg-[#111318] rounded-lg shadow-sm border border-[#262A33]">
                                {getStatusIcon()}
                            </div>
                            <div>
                                <h4 className="text-xl font-bold text-[#E7E9ED]">
                                    {osData.cliente ? `Cliente: ${osData.cliente}` : 'Cliente não informado'}
                                </h4>
                                {osData.codigo_peca ? (
                                    <p className="text-sm font-medium text-[#7B808F] mt-1">
                                        O.S: <span className="text-[#E7E9ED]">{osData.codigo_peca}</span>
                                    </p>
                                ) : null}
                            </div>
                        </div>
                        <div className="text-right flex flex-col items-end gap-2">
                            <div className="flex items-center gap-1">
                                <button
                                    type="button"
                                    onClick={() => setIsFolhaOpen(true)}
                                    className="p-1.5 rounded-md hover:bg-[#1F232B] text-[#7B808F] hover:text-[#E7E9ED] transition-colors min-h-[40px] min-w-[40px] flex items-center justify-center"
                                    title="Folha de processo (imprimir)"
                                >
                                    <Printer className="w-4 h-4" />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setIsEditOpen(true)}
                                    className="p-1.5 rounded-md hover:bg-kanban-amber/10 text-[#7B808F] hover:text-kanban-amber transition-colors min-h-[40px] min-w-[40px] flex items-center justify-center"
                                    title="Editar O.S."
                                >
                                    <Pencil className="w-5 h-5" />
                                </button>
                                {onDeleteRequest && (
                                    <button
                                        onClick={() => onDeleteRequest(activeData)}
                                        className="p-1.5 rounded-md hover:bg-[rgba(200,85,88,0.1)] text-[#7B808F] hover:text-[#C85558] transition-colors"
                                        title="Excluir O.S."
                                    >
                                        <Trash className="w-5 h-5" />
                                    </button>
                                )}
                            </div>
                            <span className={`inline-block px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${(activeData.is_pausado) ? 'bg-[#C85558]/20 text-[#C85558]' :
                                (activeData.statusLocal === 'Concluído' || activeData.status === 'Concluído') ? 'bg-kanban-green/20 text-kanban-green' :
                                    (activeData.statusLocal === 'A fazer' || activeData.status === 'A fazer') ? 'bg-[#1F232B] text-[#7B808F]' :
                                        'bg-kanban-cyan/20 text-[#4A9D74]'
                                }`}>
                                {(activeData.is_pausado) ? 'Em Pausa' : (activeData.statusLocal || activeData.status || 'Desconhecido')}
                            </span>
                            {(activeData.resultado_afericao) && (
                                <p className={`text-xs font-bold ${(activeData.resultado_afericao) === 'Aprovada' ? 'text-kanban-green' : 'text-[#C85558]'}`}>
                                    Avaliação: {activeData.resultado_afericao}
                                </p>
                            )}
                        </div>
                    </div>

                    {printSrc && (
                        <div className="w-full max-h-48 rounded-[8px] border border-[#262A33] bg-[#0c0d10] flex items-center justify-center overflow-hidden px-2 py-2">
                            <img
                                src={printSrc}
                                alt="Desenho da peça"
                                className="max-w-full max-h-44 object-contain object-center"
                            />
                        </div>
                    )}
                    <button
                        type="button"
                        onClick={() => setIsFolhaOpen(true)}
                        className="text-[11px] text-[#7B808F] hover:text-[#D97D3D] underline-offset-2 hover:underline cursor-pointer"
                    >
                        Folha de processo (imprimir)
                    </button>

                    {isGestor && emFila ? (
                        <div className="rounded-xl border border-[#D97D3D]/35 bg-[#D97D3D]/10 p-4 space-y-3">
                            <div>
                                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#D97D3D]">Orçamento (fila do molde)</p>
                                <p className="text-[12px] text-[#9DA2AE] mt-0.5">
                                    Defina os tempos estimados antes de liberar a peça na lista do molde.
                                </p>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <label className="text-[11px] text-[#7B808F]">
                                    Setup orçado
                                    <div className="mt-1 flex items-center gap-1.5">
                                        <input type="number" min={0} value={setupH} onChange={(e) => setSetupH(Math.max(0, parseInt(e.target.value, 10) || 0))} className="w-14 rounded-md border border-[#333844] bg-[#111318] px-2 py-1.5 text-sm text-[#E7E9ED]" />
                                        <span className="text-[#565B68]">h</span>
                                        <input type="number" min={0} max={59} value={setupM} onChange={(e) => setSetupM(Math.max(0, Math.min(59, parseInt(e.target.value, 10) || 0)))} className="w-14 rounded-md border border-[#333844] bg-[#111318] px-2 py-1.5 text-sm text-[#E7E9ED]" />
                                        <span className="text-[#565B68]">min</span>
                                    </div>
                                </label>
                                <label className="text-[11px] text-[#7B808F]">
                                    Usinagem orçada
                                    <div className="mt-1 flex items-center gap-1.5">
                                        <input type="number" min={0} value={corteH} onChange={(e) => setCorteH(Math.max(0, parseInt(e.target.value, 10) || 0))} className="w-14 rounded-md border border-[#333844] bg-[#111318] px-2 py-1.5 text-sm text-[#E7E9ED]" />
                                        <span className="text-[#565B68]">h</span>
                                        <input type="number" min={0} max={59} value={corteM} onChange={(e) => setCorteM(Math.max(0, Math.min(59, parseInt(e.target.value, 10) || 0)))} className="w-14 rounded-md border border-[#333844] bg-[#111318] px-2 py-1.5 text-sm text-[#E7E9ED]" />
                                        <span className="text-[#565B68]">min</span>
                                    </div>
                                </label>
                            </div>
                            <button type="button" onClick={salvarTemposOrcados} className="rounded-md bg-[#333844] px-3 py-1.5 text-[12px] font-semibold text-[#E7E9ED]">
                                Salvar tempos orçados
                            </button>
                        </div>
                    ) : null}

                    <div className="bg-[#181B22] border border-[#262A33] rounded-xl p-4 space-y-3">
                        <RoteiroFluxo
                            os={activeData}
                            irmaos={irmaos}
                            onToggleMarco={async (passoId, feito) => {
                                const base = Array.isArray(activeData.roteiro) && activeData.roteiro.length
                                    ? activeData.roteiro
                                    : (irmaos.find((k) => Array.isArray(k.roteiro) && k.roteiro.length)?.roteiro);
                                if (!Array.isArray(base) || !base.length) return;
                                const next = base.map((p) => (p.id === passoId ? { ...p, feito } : p));
                                await syncRoteiroGrupo(activeData, next);
                            }}
                        />
                        {(irmaos.length > 1 || (isGestor && (custoInfo.custo > 0 || activeData.valor_orcado))) && (
                            <>
                            <h5 className="text-xs font-bold uppercase text-[#565B68]">Kanbans desta O.S.</h5>
                            {isGestor && custoInfo.custo > 0 && (
                                <p className="text-sm text-[#E7E9ED]">
                                    Custo hora deste kanban: <span className="font-semibold text-[#D97D3D]">R$ {custoInfo.custo.toFixed(2)}</span>
                                    <span className="text-[#7B808F] text-xs"> ({custoInfo.horas.toFixed(2)} h × R$ {custoInfo.rate}/h)</span>
                                </p>
                            )}
                            {isGestor && activeData.valor_orcado != null && (
                                <p className="text-xs text-[#7B808F]">Orçado da O.S.: {formatarMoedaBRL(activeData.valor_orcado)}</p>
                            )}
                            {irmaos.length > 1 && (
                                <ul className="space-y-1.5 text-xs">
                                    {irmaos.map((k) => (
                                        <li key={k.id} className={`flex justify-between gap-2 ${k.id === activeData.id ? 'text-[#D97D3D]' : 'text-[#E7E9ED]'}`}>
                                            <span>{k.codigo_peca} · {labelSetor(k.setor)}</span>
                                            <span className="text-[#7B808F]">{k.status}</span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                            </>
                        )}
                    </div>

                    <div className="bg-[#181B22] border border-[#262A33] rounded-xl p-4 space-y-2">
                        <h5 className="text-xs font-bold uppercase text-[#565B68]">Observações</h5>
                        <textarea
                            value={obsDraft}
                            onChange={(e) => setObsDraft(e.target.value)}
                            rows={3}
                            className="w-full px-3 py-2 border border-[#262A33] bg-[#111318] rounded-[8px] text-sm text-[#E7E9ED]"
                            placeholder="Anotações de chão de fábrica, pedido do cliente…"
                        />
                        <button
                            type="button"
                            onClick={() => useAppStore.getState().editOrdemServico(activeData.id, { observacoes: obsDraft })}
                            className="text-[11px] font-semibold text-[#D97D3D] cursor-pointer"
                        >
                            Salvar observações
                        </button>
                    </div>

                    {/* Grid de Informações Vitais */}
                    {resumoGrupo && (
                        <div className="bg-[#181B22] border border-[#262A33] rounded-xl p-4 space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                                <h5 className="text-xs font-bold uppercase text-[#565B68] flex items-center gap-2">
                                    <Clock className="w-4 h-4 text-[#D97D3D]" /> Horas desta peça por processo (roteiro completo)
                                </h5>
                                <span className="font-mono text-xs font-semibold text-[#D97D3D]">
                                    Total: {resumoGrupo.formatado.totalReal}
                                </span>
                            </div>
                            <div className="divide-y divide-[#262A33]/70">
                                {resumoGrupo.etapas.map((et, idx) => (
                                    <div key={et.id || idx} className="py-1.5 flex items-center justify-between gap-3 text-xs">
                                        <div className="flex items-center gap-2 min-w-0">
                                            <span className="font-mono text-[10px] text-[#7B808F]">{idx + 1}.</span>
                                            <span className={`font-medium truncate ${et.id === activeData.id ? 'text-[#D97D3D]' : 'text-[#E7E9ED]'}`}>
                                                {et.setorLabel}
                                            </span>
                                            <span className={`text-[10px] px-1.5 py-0.5 rounded ${et.concluida ? 'bg-[#4A9D74]/15 text-[#4A9D74]' : 'bg-[#111318] text-[#7B808F]'}`}>
                                                {et.status}
                                            </span>
                                        </div>
                                        <div className="font-mono text-[#9DA2AE] shrink-0 flex items-center gap-3">
                                            <span className="hidden sm:inline text-[10.5px] text-[#565B68]">
                                                Setup {et.formatado.setupReal} · Corte {et.formatado.corteReal}
                                            </span>
                                            <span className="text-[#E7E9ED] font-semibold">{et.formatado.totalReal}</span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="bg-[#181B22] border border-[#262A33] rounded-xl p-4">
                            <h5 className="text-xs font-bold uppercase text-[#565B68] mb-3 flex items-center gap-2">
                                <Settings className="w-4 h-4" /> Produção Atual
                            </h5>
                            <ul className="space-y-2 text-sm">
                                {(activeData.programador || activeData.programador_nome) && (
                                    <li className="flex justify-between">
                                        <span className="text-[#565B68]">Programador:</span>
                                        <span className="font-semibold text-[#E7E9ED]">{activeData.programador || activeData.programador_nome}</span>
                                    </li>
                                )}
                                {(osData.maquina_nome) && (
                                    <li className="flex justify-between">
                                        <span className="text-[#565B68]">Máquina:</span>
                                        <span className="font-semibold text-[#E7E9ED]">{osData.maquina_nome}</span>
                                    </li>
                                )}
                                {(activeData.operador_atual || activeData.operador) && (
                                    <li className="flex justify-between">
                                        <span className="text-[#565B68]">Operador:</span>
                                        <span className="font-semibold text-[#E7E9ED]">{activeData.operador_atual || activeData.operador}</span>
                                    </li>
                                )}
                                <li className="flex justify-between">
                                    <span className="text-[#565B68]">Data de Criação:</span>
                                    <span className="font-semibold text-[#E7E9ED]">
                                        {(osData.created_at) ? format(new Date(osData.created_at), 'dd/MM/yyyy HH:mm') : '-'}
                                    </span>
                                </li>
                                {(osData.link_desenho) && (
                                    <li className="pt-2 mt-2 border-t border-[#262A33]">
                                        <span className="text-[#565B68] block mb-1">Desenho da peça (gestão):</span>
                                        <div
                                            className="flex items-center justify-between bg-[#111318] border border-[#262A33] rounded p-2 cursor-pointer hover:bg-[#181B22] transition-colors group"
                                            onClick={() => {
                                                navigator.clipboard.writeText(osData.link_desenho);
                                                setCopied(true);
                                                setTimeout(() => setCopied(false), 2000);
                                            }}
                                            title="Copiar Endereço"
                                        >
                                            <div className="flex items-center gap-2 overflow-hidden">
                                                <LinkIcon className="w-4 h-4 text-[#7B808F] shrink-0" />
                                                <span className="text-xs font-mono text-[#7B808F] truncate tracking-tight">{osData.link_desenho}</span>
                                            </div>
                                            <div className="shrink-0 pl-2">
                                                {copied ? <Check className="w-4 h-4 text-kanban-green" /> : <Copy className="w-4 h-4 text-[#7B808F] group-hover:text-kanban-amber" />}
                                            </div>
                                        </div>
                                    </li>
                                )}
                                {(osData.link_programa) && (
                                    <li className="pt-2 mt-2 border-t border-[#262A33]">
                                        <span className="text-[#565B68] block mb-1">Programa CAM (depois de programar):</span>
                                        <div className="flex items-center gap-2 bg-[#111318] border border-[#262A33] rounded p-2">
                                            <LinkIcon className="w-4 h-4 text-[#D97D3D] shrink-0" />
                                            <span className="text-xs font-mono text-[#9DA2AE] truncate">{osData.link_programa}</span>
                                        </div>
                                    </li>
                                )}
                                {activeData.setor !== 'EDM_FIO' && (activeData.nx_import?.ferramentas || []).length > 0 && (
                                    <li className="pt-2 mt-2 border-t border-[#262A33]">
                                        <span className="text-[#565B68] block mb-1">Ferramentas / Magazine Previsto:</span>
                                        <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pr-1">
                                            {(activeData.nx_import?.ferramentas).map((f, idx) => (
                                                <span key={idx} className="inline-flex items-center gap-1 bg-[#111318] border border-[#262A33] rounded px-2 py-1 text-xs">
                                                    <span className="font-mono text-kanban-amber font-bold">{f.codigoT || `T${String(idx + 1).padStart(2, '0')}`}</span>
                                                    <span className="text-[#E7E9ED] font-medium">{f.nome || 'Ferramenta'}</span>
                                                </span>
                                            ))}
                                        </div>
                                    </li>
                                )}
                            </ul>
                        </div>

                        <div className="bg-[#181B22] border border-[#262A33] rounded-xl p-4">
                            <h5 className="text-xs font-bold uppercase text-[#565B68] mb-3 flex items-center gap-2">
                                <CheckCircle2 className="w-4 h-4 text-[#4A9D74]" /> Progresso do Lote
                            </h5>
                            {osData.quantidade > 1 ? (
                                <div className="space-y-4">
                                    <div className="flex items-end justify-between">
                                        <div>
                                            <span className="text-3xl font-semibold text-white">{osData.quantidade_concluida || 0}</span>
                                            {isEditingTotal ? (
                                                <div className="inline-flex items-center gap-2 ml-2">
                                                    <span className="text-[#565B68] font-bold">/</span>
                                                    <input
                                                        type="number"
                                                        min="1"
                                                        value={newTotal}
                                                        onChange={(e) => setNewTotal(parseInt(e.target.value) || 1)}
                                                        className="w-16 bg-[#111318] border border-kanban-amber rounded px-2 py-1 text-white font-bold text-lg"
                                                        autoFocus
                                                    />
                                                    <button
                                                        onClick={() => {
                                                            const { editOrdemServico } = useAppStore.getState();
                                                            editOrdemServico(osData.id, { quantidade: newTotal });
                                                            setIsEditingTotal(false);
                                                        }}
                                                        className="bg-kanban-green text-[#111318] p-1.5 rounded-md hover:bg-[#3d8763]"
                                                    >
                                                        <Check className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            ) : (
                                                <div className="inline-flex items-center gap-2">
                                                    <span className="text-[#565B68] font-bold ml-2">/ {osData.quantidade} peças</span>
                                                    <button
                                                        onClick={() => {
                                                            setNewTotal(osData.quantidade);
                                                            setIsEditingTotal(true);
                                                        }}
                                                        className="p-1 rounded hover:bg-[#1F232B] text-[#565B68] hover:text-kanban-amber"
                                                    >
                                                        <Pencil className="w-3 h-3" />
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                    <div className="w-full bg-[#111318] h-2 rounded-full overflow-hidden border border-[#262A33]">
                                        <div
                                            className="bg-kanban-teal h-full transition-all duration-500 shadow-[0_0_10px_rgba(45,212,191,0.3)]"
                                            style={{ width: `${Math.min(100, ((osData.quantidade_concluida || 0) / osData.quantidade) * 100)}%` }}
                                        ></div>
                                    </div>
                                </div>
                            ) : (
                                <div className="h-24 flex flex-col items-center justify-center text-center opacity-40">
                                    <p className="text-xs font-bold text-[#565B68] uppercase">Peça Única</p>
                                    <p className="text-[10px] text-[#565B68] mt-1">Nenhum lote configurado</p>
                                </div>
                            )}
                        </div>
                    </div>

                    {resumoGrupo && (
                        <div className="bg-[#181B22] border border-[#262A33] rounded-xl p-4 space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                                <h5 className="text-xs font-bold uppercase text-[#565B68] flex items-center gap-2">
                                    <Clock className="w-4 h-4 text-[#D97D3D]" /> Horas desta peça por processo (roteiro completo)
                                </h5>
                                <span className="font-mono text-xs font-semibold text-[#D97D3D]">
                                    Total: {resumoGrupo.formatado.totalReal}
                                </span>
                            </div>
                            <div className="divide-y divide-[#262A33]/70">
                                {resumoGrupo.etapas.map((et, idx) => (
                                    <div key={et.id || idx} className="py-1.5 flex items-center justify-between gap-3 text-xs">
                                        <div className="flex items-center gap-2 min-w-0">
                                            <span className="font-mono text-[10px] text-[#7B808F]">{idx + 1}.</span>
                                            <span className={`font-medium truncate ${et.id === activeData.id ? 'text-[#D97D3D]' : 'text-[#E7E9ED]'}`}>
                                                {et.setorLabel}
                                            </span>
                                            <span className={`text-[10px] px-1.5 py-0.5 rounded ${et.concluida ? 'bg-[#4A9D74]/15 text-[#4A9D74]' : 'bg-[#111318] text-[#7B808F]'}`}>
                                                {et.status}
                                            </span>
                                        </div>
                                        <div className="font-mono text-[#9DA2AE] shrink-0 flex items-center gap-3">
                                            <span className="hidden sm:inline text-[10.5px] text-[#565B68]">
                                                Setup {et.formatado.setupReal} · Corte {et.formatado.corteReal}
                                            </span>
                                            <span className="text-[#E7E9ED] font-semibold">{et.formatado.totalReal}</span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="bg-[#181B22] border border-[#262A33] rounded-xl p-4">
                            <h5 className="text-xs font-bold uppercase text-[#565B68] mb-3 flex items-center gap-2">
                                <Clock className="w-4 h-4" /> Tempos: previsto × real
                            </h5>
                            <div className="text-sm">
                                <div className="grid grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1fr)] gap-x-2 gap-y-2 items-center">
                                    <span className="text-[10px] uppercase tracking-wide text-[#565B68]" />
                                    <span className="text-[10px] uppercase tracking-wide text-[#565B68] text-right">Previsto</span>
                                    <span className="text-[10px] uppercase tracking-wide text-[#565B68] text-right">Real</span>

                                    <span className="text-[#565B68] truncate">Setup</span>
                                    <span className="font-mono text-[#E7E9ED] text-right whitespace-nowrap">
                                        {formatarHoras(tempos.setupEst)}
                                    </span>
                                    <span className="font-mono text-[#E7E9ED] text-right whitespace-nowrap">
                                        {formatarHoras(tempos.setupReal)}
                                    </span>

                                    <span className="text-[#565B68] truncate">Usinagem</span>
                                    <span className="font-mono text-[#E7E9ED] text-right whitespace-nowrap">
                                        {formatarHoras(tempos.corteEst)}
                                    </span>
                                    <span className="font-mono text-[#E7E9ED] text-right whitespace-nowrap">
                                        {formatarHoras(tempos.corteReal)}
                                    </span>

                                    <span className="text-[#565B68] truncate">Aferição</span>
                                    <span className="font-mono text-[#E7E9ED] text-right whitespace-nowrap">—</span>
                                    <span className="font-mono font-bold text-[#E7E9ED] text-right whitespace-nowrap">
                                        {formatarHoras(tempos.afericaoReal)}
                                    </span>
                                </div>
                                <div className="flex items-center justify-between gap-2 pt-2 mt-2 border-t border-[#262A33]">
                                    <span className="text-[#E7E9ED] font-bold">Eficiência CAM</span>
                                    <span className="font-mono font-bold text-kanban-amber whitespace-nowrap">
                                        {tempos.eficienciaCam != null ? `${tempos.eficienciaCam.toFixed(0)}%` : '—'}
                                    </span>
                                </div>
                            </div>
                            <p className="text-[10px] text-[#565B68] mt-2 leading-relaxed">
                                Previsto ÷ real (setup + corte). Acima de 100% = mais rápido que o CAM. Aferição não entra nessa conta.
                            </p>
                        </div>

                        {/* ALERTA DE REFUGO (Reposicionado à direita dos tempos) */}
                        {(activeData.resultado_afericao) === 'Refugo' && (activeData.motivo_refugo) && (
                            <div className="bg-[rgba(200,85,88,0.1)] border border-[#C85558]/30 rounded-xl p-4 flex flex-col">
                                <h5 className="text-xs font-bold uppercase text-[#C85558] mb-3 flex items-center gap-2">
                                    <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse"></div>
                                    Justificativa do Refugo
                                </h5>
                                <div className="flex-1 bg-[#111318]/80 rounded-lg p-3 border border-red-500/10 overflow-y-auto max-h-[120px]">
                                    <p className="text-sm text-[#E7E9ED] font-medium italic leading-relaxed break-words whitespace-pre-wrap">
                                        "{activeData.motivo_refugo}"
                                    </p>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Ferramentas montadas e quebras registradas nesta O.S. */}
                    {(ferramentasOs.length > 0 || quebrasOs.length > 0) && (
                        <div className="bg-[#111318] border border-[#262A33] rounded-xl overflow-hidden">
                            <div className="p-4 border-b border-[#262A33] bg-[#181B22] flex items-center justify-between">
                                <h5 className="text-sm font-bold text-[#E7E9ED] flex items-center gap-2">
                                    <Wrench className="w-4 h-4 text-[#D97D3D]" />
                                    Ferramentas &amp; Quebras nesta O.S.
                                </h5>
                                <span className="text-[11px] font-mono text-[#7B808F]">
                                    {ferramentasOs.length} montagem(ns) · {quebrasOs.length} quebra(s)
                                </span>
                            </div>
                            <div className="p-4 space-y-3">
                                {ferramentasOs.length > 0 && (
                                    <ul className="divide-y divide-[#262A33]/70 text-xs">
                                        {ferramentasOs.map((f) => {
                                            const motivoLabel = f.motivo === 'setup_ferramental'
                                                ? 'Ferramental (setup)'
                                                : f.motivo === 'setup_lote'
                                                    ? 'Magazine (setup)'
                                                    : f.motivo === 'reposicao_quebra'
                                                        ? 'Reposição após quebra'
                                                        : f.motivo === 'substituicao_quebra'
                                                            ? 'Substituta após quebra'
                                                            : 'Troca';
                                            const statusTag = f.ativo
                                                ? { txt: 'Na máquina', cls: 'text-[#4A9D74] border-[#4A9D74]/40 bg-[#4A9D74]/10' }
                                                : f.motivo_remocao === 'quebra'
                                                    ? { txt: 'Quebrou', cls: 'text-[#C85558] border-[#C85558]/40 bg-[rgba(200,85,88,0.1)]' }
                                                    : { txt: 'Finalizada', cls: 'text-[#7B808F] border-[#333844] bg-[#181B22]' };
                                            return (
                                                <li key={f.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                                                    <div className="min-w-0">
                                                        <span className="font-medium text-[#E7E9ED]">
                                                            {f.posicao ? <span className="font-mono text-[#D97D3D] mr-1.5">{f.posicao}</span> : null}
                                                            {f.item_nome}
                                                            {f.quantidade > 1 ? ` ×${f.quantidade}` : ''}
                                                        </span>
                                                        <p className="text-[11px] text-[#7B808F]">
                                                            {motivoLabel}
                                                            {f.operador_nome ? ` · ${f.operador_nome}` : ''}
                                                            {f.instalado_em ? ` · ${format(new Date(f.instalado_em), 'dd/MM HH:mm')}` : ''}
                                                        </p>
                                                    </div>
                                                    <span className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded border shrink-0 ${statusTag.cls}`}>
                                                        {statusTag.txt}
                                                    </span>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                )}

                                {quebrasOs.length > 0 && (
                                    <div className="space-y-2 pt-2 border-t border-[#262A33]">
                                        {quebrasOs.map((q) => (
                                            <div key={q.id} className="rounded-lg border border-[#C85558]/30 bg-[rgba(200,85,88,0.08)] p-2.5 text-xs">
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                    <span className="font-bold text-[#C85558]">Quebra: {q.item_nome}</span>
                                                    <span className="text-[10px] text-[#7B808F]">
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
                            </div>
                        </div>
                    )}

                    {/* Linha do Tempo de Pausas */}
                    <div className="bg-[#111318] border border-[#262A33] rounded-xl overflow-hidden">
                        <div className="p-4 border-b border-[#262A33] bg-[#181B22]">
                            <h5 className="text-sm font-bold text-[#E7E9ED] flex items-center gap-2">
                                <AlertTriangle className="w-4 h-4 text-kanban-amber" />
                                Histórico de Interrupções e Pausas
                            </h5>
                        </div>

                        {(() => {
                            const PHASE_NAMES = {
                                'aFazer': 'A fazer',
                                'setup': 'Set-up',
                                'emCorte': 'Em Corte',
                                'afericao': 'Aferição',
                                'concluido': 'Concluído'
                            };

                            const activePause = (osData.is_pausado) ? {
                                fase: osData.status,
                                motivo: osData.motivo_pausa || 'Não informado',
                                observacao: osData.observacao_pausa,
                                inicio: osData.data_pausa,
                                duracaoHoras: (Date.now() - new Date(osData.data_pausa).getTime()) / (1000 * 60 * 60),
                                isActive: true
                            } : null;

                            const allPausas = activePause ? [activePause, ...historicoPausas] : historicoPausas;

                            if (allPausas.length === 0) {
                                return (
                                    <div className="p-6 text-center text-sm text-[#7B808F] bg-[#181B22]/80">
                                        Nenhuma pausa registrada no ciclo de vida desta peça. Ocorrência limpa.
                                    </div>
                                );
                            }

                            return (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-sm text-left">
                                        <thead className="text-xs uppercase bg-[#181B22] text-[#565B68]">
                                            <tr>
                                                <th className="px-4 py-3">Fase</th>
                                                <th className="px-4 py-3">Motivo / Obs</th>
                                                <th className="px-4 py-3">Início</th>
                                                <th className="px-4 py-3">Duração</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[#262A33] text-[#E7E9ED]">
                                            {allPausas.map((pausa, idx) => (
                                                <tr key={idx} className={`hover:bg-[#1F232B]/50 transition-colors ${pausa.isActive ? 'bg-kanban-amber/5' : ''}`}>
                                                    <td className="px-4 py-3">
                                                        <span className="flex items-center gap-1.5 capitalize">
                                                            {pausa.isActive && <div className="w-2 h-2 rounded-full bg-kanban-amber animate-pulse"></div>}
                                                            {PHASE_NAMES[pausa.fase] || pausa.fase}
                                                        </span>
                                                    </td>
                                                    <td className="px-4 py-3 group">
                                                        <div className="font-medium text-[#E7E9ED]">{pausa.motivo}</div>
                                                        {pausa.observacao && (
                                                            <div className="text-[10px] text-[#565B68] italic mt-0.5 line-clamp-1 group-hover:line-clamp-none">
                                                                "{pausa.observacao}"
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-3 text-[#7B808F] whitespace-nowrap">
                                                        {pausa.inicio ? format(new Date(pausa.inicio), 'dd/MM HH:mm') : '-'}
                                                    </td>
                                                    <td className="px-4 py-3 font-mono font-bold whitespace-nowrap">
                                                        <span className={pausa.isActive ? 'text-kanban-amber' : 'text-[#C85558]'}>
                                                            {formatarHoras(pausa.duracaoHoras)}
                                                        </span>
                                                        {pausa.isActive && <span className="text-[9px] block text-kanban-amber/70 font-bold uppercase tracking-tighter">Em aberto</span>}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            );
                        })()}
                    </div>
                </div>
            </Modal>

            <EditOSModal
                isOpen={isEditOpen}
                onClose={() => setIsEditOpen(false)}
                osData={osData}
            />
            {isFolhaOpen && (
                <FolhaProcessoModal osList={[activeData]} onClose={() => setIsFolhaOpen(false)} />
            )}
        </>
    );
}
