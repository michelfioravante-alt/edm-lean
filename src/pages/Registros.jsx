import React, { useState, useMemo, useEffect } from 'react';
import { useAppStore } from '../store/useAppStore';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Search, Filter, PlayCircle, PauseCircle, CheckCircle2, ChevronLeft, ChevronRight, Loader2, History, Calendar, Clock, Download, FileText, X, AlertOctagon, TrendingUp, Activity, Layers, Settings, RotateCcw } from 'lucide-react';
import AcompanhamentoModal from '../components/kanban/AcompanhamentoModal';
import NovaOSForm from '../components/kanban/NovaOSForm';
import AppSelect from '../components/common/AppSelect';
import { COLUMN_LABELS } from '../constants/cncProcess';
import { labelSetor } from '../constants/osWorkflow';
import { osService } from '../services/osService';
import { useAuthStore } from '../store/useAuthStore';
import { filtrarPorSetorDoPerfil } from '../constants/roles';
import { resumoHorasOs } from '../utils/horasProducao';


const PAGE_SIZE = 50;

// Gera os últimos 12 meses como opções de filtro
function gerarMeses() {
    const meses = [];
    const now = new Date();
    for (let i = 0; i < 12; i++) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        meses.push({
            value: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
            label: format(d, 'MMMM yyyy', { locale: ptBR })
        });
    }
    return meses;
}

export default function Registros() {
    const { kanban } = useAppStore();
    const config = useAppStore((s) => s.configuracoesGlobais);
    const role = useAuthStore((s) => s.role);
    const activeSector = useAppStore((s) => s.activeSector);
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState('todas'); // 'todas' | 'concluidas' | 'refugo' | 'canceladas'
    const [selectedOs, setSelectedOs] = useState(null);
    const [showFilters, setShowFilters] = useState(false);
    const [operadorFilter, setOperadorFilter] = useState('');
    const [maquinaFilter, setMaquinaFilter] = useState('');
    const [mesFilter, setMesFilter] = useState('');
    const [page, setPage] = useState(1);
    const [excluidos, setExcluidos] = useState([]);
    const [loadingExcluidos, setLoadingExcluidos] = useState(true);
    const [historicoMensal, setHistoricoMensal] = useState([]);
    const [historicoBanco, setHistoricoBanco] = useState([]);
    const [loadingHistorico, setLoadingHistorico] = useState(false);
    const [repetirOs, setRepetirOs] = useState(null);
    const [novaOsOpen, setNovaOsOpen] = useState(false);

    // Carrega OS excluídas do Supabase ao abrir a aba
    useEffect(() => {
        osService.fetchExcluidos()
            .then(data => setExcluidos(data))
            .catch(e => console.error('[Registros] fetchExcluidos ERRO:', e.message))
            .finally(() => setLoadingExcluidos(false));
    }, []);

    // Carrega histórico real do Supabase (sem corte de 48h), respeitando o filtro de mês
    useEffect(() => {
        let ativo = true;
        osService.fetchHistoricoRegistros({ mes: mesFilter || undefined, limit: 250 })
            .then((rows) => { if (ativo) setHistoricoMensal(rows || []); })
            .catch(() => { if (ativo) setHistoricoMensal([]); });
        return () => { ativo = false; };
    }, [mesFilter]);

    // Busca no banco peças fora do kanban (ex.: concluídas há mais de 48h)
    useEffect(() => {
        const term = searchTerm.trim();
        if (term.length < 2) {
            setHistoricoBanco([]);
            return undefined;
        }
        const timer = window.setTimeout(() => {
            setLoadingHistorico(true);
            osService.searchHistorico({ term, limit: 40 })
                .then((rows) => setHistoricoBanco(filtrarPorSetorDoPerfil(rows, role, activeSector)))
                .catch(() => setHistoricoBanco([]))
                .finally(() => setLoadingHistorico(false));
        }, 400);
        return () => window.clearTimeout(timer);
    }, [searchTerm, role, activeSector]);

    const mesesDisponiveis = useMemo(() => gerarMeses(), []);

    // Apenas O.S. encerradas (concluídas + histórico concluído do banco + canceladas), sem duplicar e sem ativas
    const todasAsOS = useMemo(() => {
        const concluidasVivas = (kanban?.concluido || []).map((os) => ({
            ...os,
            statusLocal: COLUMN_LABELS.concluido,
        }));
        const idsVivos = new Set(concluidasVivas.map((os) => os.id));
        const antigos = (historicoMensal || [])
            .filter((os) => !idsVivos.has(os.id) && os.status === COLUMN_LABELS.concluido)
            .map((os) => ({ ...os, statusLocal: COLUMN_LABELS.concluido }));
        const exc = (excluidos || []).map((os) => ({ ...os, statusLocal: 'Excluído' }));
        return [...concluidasVivas, ...antigos, ...exc];
    }, [kanban, historicoMensal, excluidos]);

    const osDoPerfil = useMemo(() => filtrarPorSetorDoPerfil(todasAsOS, role, activeSector), [todasAsOS, role, activeSector]);

    const idsNoKanban = useMemo(() => new Set(osDoPerfil.map((os) => os.id)), [osDoPerfil]);

    const execucoesAnteriores = useMemo(() => {
        if (!searchTerm.trim() || searchTerm.trim().length < 2) return [];
        return historicoBanco.filter((os) => !idsNoKanban.has(os.id));
    }, [historicoBanco, idsNoKanban, searchTerm]);

    // Unique values for filter dropdowns
    const maquinasUnicas = useMemo(() =>
        [...new Set(osDoPerfil.map(os => os.maquina_nome).filter(Boolean))], [osDoPerfil]);
    const operadoresUnicos = useMemo(() =>
        [...new Set(osDoPerfil.map(os => os.operador_atual).filter(Boolean))], [osDoPerfil]);

    const hasActiveFilters = operadorFilter || maquinaFilter || mesFilter || searchTerm || statusFilter !== 'todas';

    // Contagens por status (apenas encerradas: concluídas/aprovadas, refugo e canceladas)
    const contagensStatus = useMemo(() => {
        let concluidas = 0;
        let refugo = 0;
        let canceladas = 0;
        osDoPerfil.forEach((os) => {
            if (os.statusLocal === 'Excluído') canceladas += 1;
            else if (os.resultado_afericao === 'Refugo') refugo += 1;
            else concluidas += 1;
        });
        return { todas: osDoPerfil.length, concluidas, refugo, canceladas };
    }, [osDoPerfil]);

    // Filtra
    const filteredOS = useMemo(() => {
        const result = osDoPerfil.filter(os => {
            if (statusFilter === 'concluidas' && (os.statusLocal === 'Excluído' || os.resultado_afericao === 'Refugo')) return false;
            if (statusFilter === 'refugo' && (os.statusLocal === 'Excluído' || os.resultado_afericao !== 'Refugo')) return false;
            if (statusFilter === 'canceladas' && os.statusLocal !== 'Excluído') return false;

            const maquina = os.maquina_nome || '';
            const operador = os.operador_atual || '';
            const codigo = os.codigo_peca || '';
            const cliente = os.cliente || '';
            const dataOS = new Date(os.created_at || 0);
            const mesDaOS = isNaN(dataOS) ? '' : `${dataOS.getFullYear()}-${String(dataOS.getMonth() + 1).padStart(2, '0')}`;

            const matchSearch = !searchTerm ||
                codigo.toLowerCase().includes(searchTerm.toLowerCase()) ||
                cliente.toLowerCase().includes(searchTerm.toLowerCase()) ||
                maquina.toLowerCase().includes(searchTerm.toLowerCase());

            const matchOperador = !operadorFilter || operador === operadorFilter;
            const matchMaquina = !maquinaFilter || maquina === maquinaFilter;
            const matchMes = !mesFilter || mesDaOS === mesFilter;

            return matchSearch && matchOperador && matchMaquina && matchMes;
        });

        result.sort((a, b) =>
            new Date(b.created_at || 0) - new Date(a.created_at || 0)
        );
        return result;
    }, [osDoPerfil, statusFilter, searchTerm, operadorFilter, maquinaFilter, mesFilter]);

    // Paginação
    const totalPages = Math.max(1, Math.ceil(filteredOS.length / PAGE_SIZE));
    const currentPage = Math.min(page, totalPages);
    const pageOS = filteredOS.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

    // Reset page when filters change
    const handleFilterChange = (setter) => (e) => {
        setter(e.target.value);
        setPage(1);
    };

    const handleClearFilters = () => {
        setOperadorFilter('');
        setMaquinaFilter('');
        setMesFilter('');
        setSearchTerm('');
        setStatusFilter('todas');
        setPage(1);
    };

    const abrirRepetirPeca = (os, e) => {
        e?.stopPropagation?.();
        setRepetirOs(os);
        setNovaOsOpen(true);
    };

    const fecharNovaOsRepetir = () => {
        setNovaOsOpen(false);
        setRepetirOs(null);
    };

    const selectClasses = "w-full bg-[#111318] border border-[#262A33] text-[#E7E9ED] text-xs font-medium rounded-[7px] focus:border-[#D97D3D] outline-none px-2.5 py-1.5 [color-scheme:dark]";

    const getStatusBadge = (os) => {
        const status = os.statusLocal;
        const isPausado = os.is_pausado;
        const resultadoAfericao = os.resultado_afericao;

        if (status === 'Excluído')
            return <span className="px-2 py-0.5 rounded bg-[rgba(200,85,88,0.12)] text-[#C85558] text-[10.5px] font-semibold border border-[#C85558]/30 w-max">Cancelado</span>;
        if (isPausado)
            return <span className="px-2 py-0.5 rounded bg-[rgba(200,85,88,0.12)] text-[#C85558] text-[10.5px] font-semibold border border-[#C85558]/35 inline-flex items-center gap-1 w-max"><PauseCircle className="w-3 h-3" /> Pausado</span>;
        if (status === 'Concluído') {
            const isAprovada = resultadoAfericao === 'Aprovada';
            return (
                <span className={`px-2 py-0.5 rounded text-[10.5px] font-semibold border inline-flex items-center gap-1 w-max ${isAprovada ? 'bg-kanban-green/15 text-kanban-green border-kanban-green/35' : 'bg-[rgba(200,85,88,0.12)] text-[#C85558] border-[#C85558]/35'}`}>
                    <CheckCircle2 className="w-3 h-3" /> {status}{resultadoAfericao ? ` (${resultadoAfericao})` : ''}
                </span>
            );
        }
        if (status === 'A fazer')
            return <span className="px-2 py-0.5 rounded bg-[#1F232B] text-[#9DA2AE] text-[10.5px] font-semibold border border-[#333844] w-max">{status}</span>;
        return <span className="px-2 py-0.5 rounded bg-[rgba(74,157,116,0.12)] text-[#4A9D74] text-[10.5px] font-semibold border border-[#4A9D74]/35 inline-flex items-center gap-1 w-max"><PlayCircle className="w-3 h-3" /> {status}</span>;
    };

    const FILTROS_STATUS = [
        { id: 'todas', label: 'Todas' },
        { id: 'concluidas', label: 'Concluídas' },
        { id: 'refugo', label: 'Refugo' },
        { id: 'canceladas', label: 'Canceladas' },
    ];

    const temFiltrosAvancados = Boolean(operadorFilter || maquinaFilter || mesFilter);

    return (
        <div className="flex flex-col gap-4 pb-10">
            {/* Header no mesmo padrão de Ordens de Serviço */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[#262A33] pb-3.5">
                <div className="relative pl-3.5">
                    <span
                        aria-hidden="true"
                        className="pointer-events-none absolute left-0 top-0.5 bottom-0.5 w-1 rounded-full bg-gradient-to-b from-[#D97D3D] via-[#D97D3D]/65 to-transparent"
                    />
                    <h1 className="font-['Space_Grotesk'] text-[22px] sm:text-2xl font-bold tracking-tight text-[#E7E9ED] leading-tight">Histórico de O.S.</h1>
                    <p className="text-xs text-[#7B808F] mt-1">
                        {role === 'admin'
                            ? 'O.S. encerradas da fábrica (concluídas, refugos e canceladas).'
                            : `O.S. encerradas do setor ${activeSector === 'EDM_FIO' ? 'eletrofio' : activeSector === 'CONVENCIONAL' ? 'convencional' : 'CNC'}. O histórico completo fica com o gestor.`}
                    </p>
                </div>
                <div className="text-xs font-mono text-[#7B808F] flex items-center gap-2">
                    {loadingExcluidos && <Loader2 className="w-3 h-3 animate-spin" />}
                    <span>{filteredOS.length} registro{filteredOS.length !== 1 ? 's' : ''}</span>
                    {filteredOS.length > PAGE_SIZE && (
                        <span className="text-[#565B68]">· pág. {currentPage}/{totalPages}</span>
                    )}
                </div>
            </div>

            {/* Filtros de status + busca (padrão segmentado) */}
            <div className="flex flex-col gap-2.5">
                <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#111318] border border-[#262A33] rounded-[8px] self-start">
                    {FILTROS_STATUS.map((f) => {
                        const count = contagensStatus[f.id] ?? 0;
                        const ativo = statusFilter === f.id;
                        return (
                            <button
                                key={f.id}
                                type="button"
                                onClick={() => { setStatusFilter(f.id); setPage(1); }}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-xs font-semibold cursor-pointer transition-colors ${
                                    ativo
                                        ? 'bg-[#D97D3D] text-[#111318]'
                                        : 'text-[#7B808F] hover:text-[#E7E9ED]'
                                }`}
                            >
                                <span>{f.label}</span>
                                <span className={`font-mono text-[10px] px-1 rounded ${
                                    ativo ? 'bg-black/15' : 'bg-[#181B22] text-[#565B68]'
                                }`}>
                                    {count}
                                </span>
                            </button>
                        );
                    })}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="relative flex-1 max-w-md">
                        <Search className="w-3.5 h-3.5 text-[#565B68] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                            type="text"
                            placeholder="Buscar por peça, cliente ou máquina..."
                            value={searchTerm}
                            onChange={(e) => { setSearchTerm(e.target.value); setPage(1); }}
                            className="w-full pl-8 pr-3 py-1.5 border border-[#262A33] bg-[#111318] rounded-[7px] text-xs text-[#E7E9ED] placeholder-[#565B68] focus:border-[#D97D3D] outline-none"
                        />
                    </div>
                    <div className="flex items-center gap-2 self-start sm:self-auto">
                        {hasActiveFilters && (
                            <button
                                type="button"
                                onClick={handleClearFilters}
                                className="px-2.5 py-1.5 rounded-[7px] text-xs font-medium text-[#7B808F] hover:text-[#E7E9ED] border border-[#262A33] bg-[#181B22] cursor-pointer"
                            >
                                Limpar
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => setShowFilters(!showFilters)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[7px] border text-xs font-semibold cursor-pointer transition-colors ${
                                showFilters || temFiltrosAvancados
                                    ? 'border-[#D97D3D] text-[#D97D3D] bg-[rgba(217,125,61,0.12)]'
                                    : 'border-[#262A33] bg-[#181B22] text-[#E7E9ED] hover:border-[#333844]'
                            }`}
                        >
                            <Filter className="w-3.5 h-3.5" />
                            Filtros{temFiltrosAvancados ? ' (ativos)' : ''}
                        </button>
                    </div>
                </div>
            </div>

            {/* Painel de Filtros Expandido */}
            {showFilters && (
                <div className="bg-[#181B22] border border-[#262A33] rounded-[10px] p-3.5 grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                        <label className="block text-[10px] font-semibold text-[#7B808F] uppercase tracking-wider mb-1">Mês</label>
                        <AppSelect value={mesFilter} onChange={handleFilterChange(setMesFilter)} sheetTitle="Filtrar por mês" className={selectClasses}>
                            <option value="">Todos os meses</option>
                            {mesesDisponiveis.map(m => (
                                <option key={m.value} value={m.value}>{m.label}</option>
                            ))}
                        </AppSelect>
                    </div>
                    <div>
                        <label className="block text-[10px] font-semibold text-[#7B808F] uppercase tracking-wider mb-1">Operador</label>
                        <AppSelect value={operadorFilter} onChange={handleFilterChange(setOperadorFilter)} sheetTitle="Filtrar por operador" className={selectClasses}>
                            <option value="">Qualquer operador</option>
                            {operadoresUnicos.map(op => (
                                <option key={op} value={op}>{op}</option>
                            ))}
                        </AppSelect>
                    </div>
                    <div>
                        <label className="block text-[10px] font-semibold text-[#7B808F] uppercase tracking-wider mb-1">Máquina</label>
                        <AppSelect value={maquinaFilter} onChange={handleFilterChange(setMaquinaFilter)} sheetTitle="Filtrar por máquina" className={selectClasses}>
                            <option value="">Qualquer máquina</option>
                            {maquinasUnicas.map(m => (
                                <option key={m} value={m}>{m}</option>
                            ))}
                        </AppSelect>
                    </div>
                </div>
            )}

            {/* Lista principal (padrão Ordens de Serviço) */}
            <div className="border border-[#262A33] rounded-[10px] overflow-hidden bg-[#181B22]">
                {pageOS.length === 0 ? (
                    <p className="p-6 text-sm text-[#7B808F]">Nenhum registro encontrado para essa busca.</p>
                ) : (
                    <>
                        {/* Mobile (< md) */}
                        <div className="md:hidden divide-y divide-[#262A33]">
                            {pageOS.map((os) => (
                                <button
                                    key={os.id}
                                    type="button"
                                    onClick={() => setSelectedOs(os)}
                                    className="w-full text-left p-3.5 space-y-1.5 cursor-pointer hover:bg-[#1F232B]/70"
                                >
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0">
                                            <div className="font-mono font-medium text-sm text-[#E7E9ED] truncate">{os.codigo_peca || 'S/N'}</div>
                                            <div className="text-[11px] text-[#7B808F] truncate">
                                                {os.cliente || '—'} · {(() => { const d = new Date(os.created_at); return isNaN(d) ? '—' : format(d, 'dd/MM/yyyy HH:mm'); })()}
                                            </div>
                                        </div>
                                        <div className="shrink-0">{getStatusBadge(os)}</div>
                                    </div>
                                    <div className="text-xs text-[#9DA2AE] truncate">
                                        {[os.maquina_nome, os.operador_atual].filter(Boolean).join(' · ') || '—'}
                                    </div>
                                </button>
                            ))}
                        </div>

                        {/* Desktop (md+) */}
                        <div className="hidden md:block overflow-x-auto">
                            <table className="w-full text-[13px] text-left">
                                <thead className="text-[10.5px] uppercase tracking-wider text-[#6E7484] bg-[#1F232B]">
                                    <tr>
                                        <th scope="col" className="px-3.5 py-2.5 font-semibold">O.S. / Peça</th>
                                        <th scope="col" className="px-3.5 py-2.5 font-semibold">Cliente</th>
                                        <th scope="col" className="px-3.5 py-2.5 font-semibold">Data</th>
                                        <th scope="col" className="px-3.5 py-2.5 font-semibold">Máquina</th>
                                        <th scope="col" className="px-3.5 py-2.5 font-semibold">Operador</th>
                                        <th scope="col" className="px-3.5 py-2.5 font-semibold text-right">Status</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#262A33]">
                                    {pageOS.map((os) => {
                                        const d = new Date(os.created_at);
                                        const dataFmt = isNaN(d) ? '—' : format(d, 'dd/MM/yyyy');
                                        const subtitulo = [
                                            labelSetor(os.setor),
                                            os.codigo_molde ? `Molde ${os.codigo_molde}` : null,
                                            Number(os.quantidade) > 1 ? `${os.quantidade} pçs` : null,
                                        ].filter(Boolean).join(' · ');
                                        return (
                                            <tr
                                                key={os.id}
                                                className="hover:bg-[#1F232B]/70 transition-colors cursor-pointer group"
                                                onClick={() => setSelectedOs(os)}
                                            >
                                                <td className="px-3.5 py-3 align-middle">
                                                    <div className="text-[13px] font-semibold text-[#E7E9ED] group-hover:text-white leading-snug">
                                                        {os.codigo_peca || 'S/N'}
                                                    </div>
                                                    {subtitulo && (
                                                        <div className="text-[11px] text-[#6E7484] mt-0.5 leading-tight">
                                                            {subtitulo}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-3.5 py-3 align-middle text-[13px] text-[#B4B9C5] whitespace-nowrap">
                                                    {os.cliente || '—'}
                                                </td>
                                                <td className="px-3.5 py-3 align-middle whitespace-nowrap font-mono tabular-nums text-[12.5px] text-[#8F95A3]">
                                                    {dataFmt}
                                                </td>
                                                <td className="px-3.5 py-3 align-middle text-[13px] text-[#9DA2AE]">
                                                    {os.maquina_nome || '—'}
                                                </td>
                                                <td className="px-3.5 py-3 align-middle text-[13px] text-[#9DA2AE]">
                                                    {os.operador_atual || '—'}
                                                </td>
                                                <td className="px-3.5 py-3 align-middle">
                                                    <div className="flex flex-col items-end gap-1">
                                                        {getStatusBadge(os)}
                                                        {os.resultado_afericao === 'Refugo' && os.motivo_refugo && (
                                                            <span className="text-[10.5px] text-[#C85558]/80 italic text-right max-w-[180px] line-clamp-1">
                                                                "{os.motivo_refugo}"
                                                            </span>
                                                        )}
                                                    </div>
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

            {(searchTerm.trim().length >= 2 && (loadingHistorico || execucoesAnteriores.length > 0)) ? (
                <div className="bg-[#181B22] border border-[#262A33] rounded-xl overflow-hidden">
                    <div className="px-5 py-3 border-b border-[#262A33] flex items-center justify-between gap-2">
                        <div>
                            <p className="text-sm font-semibold text-[#E7E9ED] flex items-center gap-2">
                                <History className="w-4 h-4 text-kanban-amber" />
                                Execuções anteriores no banco
                            </p>
                            <p className="text-[11px] text-[#7B808F] mt-0.5">
                                Peças já concluídas ou fora do kanban ativo — referência de horas para orçamento.
                            </p>
                        </div>
                        {loadingHistorico ? <Loader2 className="w-4 h-4 animate-spin text-[#565B68]" /> : null}
                    </div>
                    {!loadingHistorico && execucoesAnteriores.length === 0 ? (
                        <p className="px-5 py-4 text-sm text-[#565B68]">Nenhuma execução anterior encontrada além do kanban atual.</p>
                    ) : (
                        <>
                        {/* Cartões mobile (zero rolagem lateral) */}
                        <div className="md:hidden divide-y divide-[#262A33]">
                            {execucoesAnteriores.map((os) => {
                                const hr = resumoHorasOs(os, config || {});
                                const d = new Date(os.created_at);
                                return (
                                    <div
                                        key={os.id}
                                        onClick={() => setSelectedOs({ ...os, statusLocal: os.status || 'Arquivada' })}
                                        className="p-3.5 space-y-1.5 active:bg-[#1F232B] cursor-pointer"
                                    >
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <div className="font-mono text-sm font-semibold text-[#E7E9ED] truncate">{hr.codigo}</div>
                                                <div className="text-[11px] text-[#7B808F] truncate">
                                                    {[hr.cliente, hr.molde !== '—' ? hr.molde : null].filter(Boolean).join(' · ') || '—'}
                                                </div>
                                            </div>
                                            <span className="font-mono text-xs font-semibold text-[#D97D3D] shrink-0">{hr.formatado.totalReal}</span>
                                        </div>
                                        <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-[#7B808F]">
                                            <span>
                                                {isNaN(d) ? '—' : format(d, 'dd/MM/yyyy', { locale: ptBR })} · {os.status || '—'}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={(e) => abrirRepetirPeca(os, e)}
                                                className="inline-flex items-center gap-1 rounded-md border border-[#D97D3D]/40 px-2.5 py-1 text-[11px] font-semibold text-[#D97D3D] hover:bg-[#D97D3D]/10 cursor-pointer"
                                            >
                                                <RotateCcw className="w-3 h-3" />
                                                Repetir
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                        <div className="hidden md:block overflow-x-auto">
                            <table className="w-full text-sm text-left text-[#7B808F]">
                                <thead className="text-xs text-[#E7E9ED] uppercase bg-[#111318]/80 border-b border-[#262A33]">
                                    <tr>
                                        <th className="px-5 py-3">Data</th>
                                        <th className="px-5 py-3">Peça</th>
                                        <th className="px-5 py-3">Molde</th>
                                        <th className="px-5 py-3">Cliente</th>
                                        <th className="px-5 py-3 text-right">Horas máq.</th>
                                        {role === 'admin' && <th className="px-5 py-3 text-right">Ref. interna</th>}
                                        <th className="px-5 py-3">Status</th>
                                        <th className="px-5 py-3 text-right">Ação</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {execucoesAnteriores.map((os) => {
                                        const hr = resumoHorasOs(os, config || {});
                                        const d = new Date(os.created_at);
                                        return (
                                            <tr
                                                key={os.id}
                                                className="border-b border-[#262A33] hover:bg-[#1F232B]/50 cursor-pointer"
                                                onClick={() => setSelectedOs({ ...os, statusLocal: os.status || 'Arquivada' })}
                                            >
                                                <td className="px-5 py-3 text-xs whitespace-nowrap">
                                                    {isNaN(d) ? '—' : format(d, 'dd/MM/yyyy', { locale: ptBR })}
                                                </td>
                                                <td className="px-5 py-3 font-mono text-[#E7E9ED]">{hr.codigo}</td>
                                                <td className="px-5 py-3">{hr.molde}</td>
                                                <td className="px-5 py-3">{hr.cliente}</td>
                                                <td className="px-5 py-3 text-right font-mono text-[#D97D3D]">{hr.formatado.totalReal}</td>
                                                {role === 'admin' && <td className="px-5 py-3 text-right text-[#9DA2AE]">{hr.formatado.referenciaInterna}</td>}
                                                <td className="px-5 py-3 text-xs">{os.status || '—'}</td>
                                                <td className="px-5 py-3 text-right">
                                                    <button
                                                        type="button"
                                                        onClick={(e) => abrirRepetirPeca(os, e)}
                                                        className="inline-flex items-center gap-1 rounded-md border border-[#D97D3D]/40 px-2 py-1 text-[10px] font-semibold text-[#D97D3D] hover:bg-[#D97D3D]/10"
                                                    >
                                                        <RotateCcw className="w-3 h-3" />
                                                        Repetir
                                                    </button>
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
            ) : null}

            {/* Paginação */}
            {
                totalPages > 1 && (
                    <div className="flex items-center justify-center gap-3 mt-6">
                        <button
                            onClick={() => setPage(p => Math.max(1, p - 1))}
                            disabled={currentPage === 1}
                            className="flex items-center gap-1 px-3 py-1.5 bg-[#181B22] border border-[#262A33] rounded-lg text-[#E7E9ED] text-sm font-semibold hover:bg-[#1F232B] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                            <ChevronLeft className="w-4 h-4" /> Anterior
                        </button>

                        <div className="flex items-center gap-2">
                            {Array.from({ length: totalPages }, (_, i) => i + 1)
                                .filter(p => p === 1 || p === totalPages || Math.abs(p - currentPage) <= 2)
                                .reduce((acc, p, idx, arr) => {
                                    if (idx > 0 && p - arr[idx - 1] > 1) acc.push('...');
                                    acc.push(p);
                                    return acc;
                                }, [])
                                .map((item, idx) =>
                                    item === '...' ? (
                                        <span key={`dots-${idx}`} className="text-[#565B68] font-bold px-1">…</span>
                                    ) : (
                                        <button
                                            key={item}
                                            onClick={() => setPage(item)}
                                            className={`w-8 h-8 rounded-lg font-semibold text-sm transition-colors
                                            ${currentPage === item
                                                    ? 'bg-kanban-amber text-[#111318] shadow-[0_0_10px_rgba(245,166,35,0.3)]'
                                                    : 'bg-[#181B22] border border-[#262A33] text-[#7B808F] hover:bg-[#1F232B]'
                                                }`}
                                        >
                                            {item}
                                        </button>
                                    )
                                )}
                        </div>

                        <button
                            onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                            disabled={currentPage === totalPages}
                            className="flex items-center gap-1 px-3 py-1.5 bg-[#181B22] border border-[#262A33] rounded-lg text-[#E7E9ED] text-sm font-semibold hover:bg-[#1F232B] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                            Próxima <ChevronRight className="w-4 h-4" />
                        </button>
                    </div>
                )
            }

            <AcompanhamentoModal
                isOpen={!!selectedOs}
                onClose={() => setSelectedOs(null)}
                osData={selectedOs}
            />

            <NovaOSForm
                isOpen={novaOsOpen}
                onClose={fecharNovaOsRepetir}
                initialFromHistorico={repetirOs}
                onCreated={() => fecharNovaOsRepetir()}
            />
        </div >
    );
}
