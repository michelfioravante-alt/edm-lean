import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import AppSelect from './AppSelect';
import { Check, FileSpreadsheet, Loader2, X } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { useAuthStore } from '../../store/useAuthStore';
import { osService } from '../../services/osService';
import { todosKanbans, statusEhConcluido } from '../../constants/osWorkflow';
import {
    RELATORIOS_EXPORT,
    baixarWorkbook,
    gerarWorkbook,
    intervaloPeriodo,
    nomeArquivoExport,
    rotuloPeriodo,
} from '../../utils/exportarPlanilha';

const PERIODOS = [
    { id: '7d', label: '7 dias' },
    { id: 'mes', label: 'Este mês' },
    { id: 'mes_ant', label: 'Mês passado' },
    { id: 'ano', label: 'Este ano' },
    { id: 'tudo', label: 'Tudo' },
    { id: 'intervalo', label: 'Intervalo' },
];

const IDS_TODOS = RELATORIOS_EXPORT.map((r) => r.id);
const IDS_UTEIS = ['resumo', 'ordens', 'carteira', 'concluidas', 'estoque'];

export default function ExportarDadosModal({ open, onClose }) {
    const nomeEmpresa = useAuthStore((s) => s.nomeEmpresa);
    const isGestor = useAuthStore((s) => s.role) === 'admin';
    const kanban = useAppStore((s) => s.kanban);
    const maquinas = useAppStore((s) => s.maquinas);
    const estoque = useAppStore((s) => s.estoque);
    const movimentacoesEstoque = useAppStore((s) => s.movimentacoesEstoque);
    const clientes = useAppStore((s) => s.clientes);
    const ferramental = useAppStore((s) => s.ferramental);
    const configuracoesGlobais = useAppStore((s) => s.configuracoesGlobais);
    const fetchMovimentacoesEstoque = useAppStore((s) => s.fetchMovimentacoesEstoque);

    const [modo, setModo] = useState('completo');
    const [periodo, setPeriodo] = useState('mes');
    const [de, setDe] = useState('');
    const [ate, setAte] = useState('');
    const [setor, setSetor] = useState('TODOS');
    const [ids, setIds] = useState(IDS_UTEIS);
    const [busy, setBusy] = useState(false);
    const [erro, setErro] = useState('');

    useEffect(() => {
        if (!open) return;
        fetchMovimentacoesEstoque?.();
        setErro('');
    }, [open, fetchMovimentacoesEstoque]);

    if (!open) return null;

    const escolhidos = modo === 'completo' ? IDS_TODOS : ids;
    const { de: d0, ate: d1 } = intervaloPeriodo(periodo, de, ate);

    const toggleId = (id) => {
        setIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    };

    const gerar = async () => {
        if (periodo === 'intervalo' && (!de || !ate)) {
            setErro('Informe o início e o fim do intervalo.');
            return;
        }
        if (!escolhidos.length) {
            setErro('Escolha ao menos uma aba para exportar.');
            return;
        }
        setErro('');
        setBusy(true);
        try {
            let kanbanExport = kanban;
            try {
                const histRows = await osService.fetchParaExport({ de: d0, ate: d1, setor });
                const idsVivos = new Set(todosKanbans(kanban).map((o) => o.id));
                const extras = (histRows || []).filter((o) => !idsVivos.has(o.id));
                if (extras.length) {
                    kanbanExport = {
                        ...kanban,
                        concluido: [...(kanban.concluido || []), ...extras.filter(statusEhConcluido)],
                        aFazer: [...(kanban.aFazer || []), ...extras.filter((o) => !statusEhConcluido(o))],
                    };
                }
            } catch (fetchErr) {
                console.warn('Export fetchParaExport fallback para memória:', fetchErr?.message);
            }

            const wb = await gerarWorkbook({
                empresa: nomeEmpresa,
                periodoLabel: rotuloPeriodo(periodo, de, ate),
                ids: escolhidos,
                kanban: kanbanExport,
                estoque,
                movimentacoes: movimentacoesEstoque,
                clientes,
                ferramental,
                configHora: { ...configuracoesGlobais, maquinas },
                de: d0,
                ate: d1,
                setor,
                comValores: isGestor,
            });
            await baixarWorkbook(wb, nomeArquivoExport(nomeEmpresa));
            onClose();
        } catch (e) {
            setErro(e.message || 'Não foi possível gerar o arquivo.');
        } finally {
            setBusy(false);
        }
    };

    const modal = (
        <div
            className="fixed inset-0 z-[90] flex items-start justify-center bg-black/70 backdrop-blur-[2px] p-3 pt-[6vh] sm:p-4 sm:pt-[10vh]"
            onClick={onClose}
        >
            <div
                className={`relative flex max-h-[85dvh] w-full flex-col overflow-hidden rounded-[12px] border border-[#262A33] bg-[#181B22] shadow-2xl transition-all ${
                    modo === 'escolher' ? 'max-w-2xl' : 'max-w-lg'
                }`}
                onClick={(e) => e.stopPropagation()}
            >
                {/* Cabeçalho compacto */}
                <div className="flex items-center justify-between gap-3 border-b border-[#262A33] bg-[#1F232B]/70 px-5 py-3.5 shrink-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className="p-1.5 rounded-[7px] bg-[#D97D3D]/12 border border-[#D97D3D]/30 text-[#D97D3D] shrink-0">
                            <FileSpreadsheet className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                            <h3 className="font-['Space_Grotesk'] text-[15px] font-semibold text-[#E7E9ED] leading-tight">
                                Exportar planilha Excel
                            </h3>
                            <p className="text-[11px] text-[#7B808F] mt-0.5">
                                Arquivo `.xlsx` formatado no padrão brasileiro
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-md p-1 text-[#7B808F] hover:text-[#E7E9ED] cursor-pointer transition-colors"
                        aria-label="Fechar"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                {/* Corpo rolável com flex-1 min-h-0 (rodapé sempre visível) */}
                <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-4 custom-scrollbar">
                    {/* Linha 1: Conteúdo */}
                    <div className="grid grid-cols-2 gap-1 p-1 rounded-[8px] bg-[#111318] border border-[#262A33]">
                        <button
                            type="button"
                            onClick={() => setModo('completo')}
                            className={`px-2 sm:px-3 py-1.5 rounded-[6px] text-[11.5px] sm:text-xs font-semibold transition-colors cursor-pointer ${
                                modo === 'completo'
                                    ? 'bg-[#D97D3D] text-[#111318]'
                                    : 'text-[#7B808F] hover:text-[#E7E9ED]'
                            }`}
                        >
                            Relatório completo ({IDS_TODOS.length})
                        </button>
                        <button
                            type="button"
                            onClick={() => setModo('escolher')}
                            className={`px-2 sm:px-3 py-1.5 rounded-[6px] text-[11.5px] sm:text-xs font-semibold transition-colors cursor-pointer ${
                                modo === 'escolher'
                                    ? 'bg-[#D97D3D] text-[#111318]'
                                    : 'text-[#7B808F] hover:text-[#E7E9ED]'
                            }`}
                        >
                            Escolher abas ({ids.length})
                        </button>
                    </div>

                    {/* Linha 2: Período + Setor lado a lado (enxuto e sem desperdiçar altura) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-[#7B808F] mb-1.5">
                                Período
                            </label>
                            <AppSelect
                                value={periodo}
                                onChange={(e) => setPeriodo(e.target.value)}
                                className="w-full rounded-[7px] border border-[#262A33] bg-[#111318] px-3 py-2 text-xs font-medium text-[#E7E9ED] focus:outline-none focus:border-[#D97D3D]"
                            >
                                {PERIODOS.map((p) => (
                                    <option key={p.id} value={p.id}>{p.label}</option>
                                ))}
                            </AppSelect>
                        </div>

                        <div>
                            <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-[#7B808F] mb-1.5">
                                Setor
                            </label>
                            <AppSelect
                                value={setor}
                                onChange={(e) => setSetor(e.target.value)}
                                className="w-full rounded-[7px] border border-[#262A33] bg-[#111318] px-3 py-2 text-xs font-medium text-[#E7E9ED] focus:outline-none focus:border-[#D97D3D]"
                            >
                                <option value="TODOS">Toda a fábrica</option>
                                <option value="CNC">CNC</option>
                                <option value="EDM_FIO">Eletrofio</option>
                                <option value="CONVENCIONAL">Máquinas Convencionais</option>
                                <option value="EXTERNO">Externo</option>
                            </AppSelect>
                        </div>
                    </div>

                    {/* Datas customizadas (só aparece quando escolhe Intervalo) */}
                    {periodo === 'intervalo' && (
                        <div className="grid grid-cols-2 gap-3">
                            <label className="text-[11px] font-medium text-[#7B808F]">
                                De
                                <input
                                    type="date"
                                    value={de}
                                    onChange={(e) => setDe(e.target.value)}
                                    className="mt-1 w-full rounded-[7px] border border-[#262A33] bg-[#111318] px-3 py-1.5 text-xs text-[#E7E9ED] focus:outline-none focus:border-[#D97D3D]"
                                />
                            </label>
                            <label className="text-[11px] font-medium text-[#7B808F]">
                                Até
                                <input
                                    type="date"
                                    value={ate}
                                    onChange={(e) => setAte(e.target.value)}
                                    className="mt-1 w-full rounded-[7px] border border-[#262A33] bg-[#111318] px-3 py-1.5 text-xs text-[#E7E9ED] focus:outline-none focus:border-[#D97D3D]"
                                />
                            </label>
                        </div>
                    )}

                    {/* Grade compacta 3 colunas quando escolhe abas (cabe tudo sem scroll!) */}
                    {modo === 'escolher' && (
                        <div>
                            <div className="flex items-center justify-between mb-1.5">
                                <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#7B808F]">
                                    Abas incluídas ({ids.length}/{RELATORIOS_EXPORT.length})
                                </span>
                                <button
                                    type="button"
                                    onClick={() => setIds(ids.length === IDS_TODOS.length ? [] : IDS_TODOS)}
                                    className="text-[11px] font-semibold text-[#D97D3D] hover:underline cursor-pointer"
                                >
                                    {ids.length === IDS_TODOS.length ? 'Desmarcar tudo' : 'Selecionar tudo'}
                                </button>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                                {RELATORIOS_EXPORT.map((r) => {
                                    const on = ids.includes(r.id);
                                    return (
                                        <button
                                            key={r.id}
                                            type="button"
                                            title={r.dica}
                                            onClick={() => toggleId(r.id)}
                                            className={`flex items-center gap-2 rounded-[7px] border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                                                on
                                                    ? 'border-[#D97D3D]/60 bg-[#D97D3D]/10 text-[#E7E9ED]'
                                                    : 'border-[#262A33] bg-[#111318] text-[#7B808F] hover:text-[#E7E9ED] hover:border-[#333844]'
                                            }`}
                                        >
                                            <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                                on ? 'border-[#D97D3D] bg-[#D97D3D] text-[#111318]' : 'border-[#565B68]'
                                            }`}>
                                                {on ? <Check className="h-3 w-3" /> : null}
                                            </span>
                                            <span className="text-xs font-medium truncate">{r.titulo}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {erro ? (
                        <p className="rounded-[7px] border border-[#C85558]/40 bg-[#C85558]/10 px-3 py-2 text-xs text-[#C85558]">
                            {erro}
                        </p>
                    ) : null}
                </div>

                {/* Rodapé fixo sempre visível */}
                <div className="flex items-center justify-between gap-2 border-t border-[#262A33] bg-[#1F232B]/40 px-5 py-3 shrink-0">
                    <span className="text-[11px] text-[#7B808F] hidden sm:inline">
                        Estoque sai com o saldo atual.
                    </span>
                    <div className="flex items-center gap-2 ml-auto">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-3.5 py-2 rounded-[7px] border border-[#333844] bg-[#181B22] hover:bg-[#1F232B] text-xs font-semibold text-[#9DA2AE] hover:text-[#E7E9ED] transition-colors cursor-pointer"
                        >
                            Cancelar
                        </button>
                        <button
                            type="button"
                            onClick={gerar}
                            disabled={busy}
                            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-[7px] bg-[#D97D3D] hover:bg-[#c46d32] disabled:opacity-50 text-xs font-semibold text-[#111318] transition-colors cursor-pointer"
                        >
                            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                            {busy ? 'Gerando…' : 'Baixar Excel'}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );

    return createPortal(modal, document.body);
}
