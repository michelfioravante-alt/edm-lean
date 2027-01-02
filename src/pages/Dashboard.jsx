import React, { useMemo, useState, useEffect } from 'react';
import { ErrorBoundary } from '../components/common/ErrorBoundary';
import LeadTimeChart from '../components/dashboard/LeadTimeChart';
import MachineHoursChart from '../components/dashboard/MachineHoursChart';
import InsumosLifeChart from '../components/dashboard/InsumosLifeChart';
import ClientPiecesChart from '../components/dashboard/ClientPiecesChart';
import MachineConsumptionChart from '../components/dashboard/MachineConsumptionChart';
import PauseReasonsChart from '../components/dashboard/PauseReasonsChart';
import RefugoPorMaquinaChart from '../components/dashboard/RefugoPorMaquinaChart';
import ProducaoPorOperadorChart from '../components/dashboard/ProducaoPorOperadorChart';
import CamVsRealChart from '../components/dashboard/CamVsRealChart';
import OrcadoVsCustoChart from '../components/dashboard/OrcadoVsCustoChart';
import FornecedoresChart from '../components/dashboard/FornecedoresChart';
import ProducaoEvolucaoChart from '../components/dashboard/ProducaoEvolucaoChart';
import QuebrasFerramentaChart from '../components/dashboard/QuebrasFerramentaChart';
import { useAppStore } from '../store/useAppStore';
import { useAuthStore } from '../store/useAuthStore';
import { osService } from '../services/osService';
import {
    agregarKpis,
    brl,
    filtrarAtivas,
    filtrarConcluidas,
    fmtPct,
    metricasPorSetor,
    mesesPassados,
    rankingFornecedoresDash,
} from '../utils/dashboardMetrics';
import {
    Activity, Clock, Cpu, FileSpreadsheet, BarChart3, ShieldCheck,
    Factory, ArrowUpRight, TrendingUp, TrendingDown,
} from 'lucide-react';
import ExportarDadosModal from '../components/common/ExportarDadosModal';
import AppSelect from '../components/common/AppSelect';

const SETOR_LABEL = {
    TODOS: 'Toda a fábrica',
    CNC: 'CNC',
    EDM_FIO: 'Eletrofio',
    CONVENCIONAL: 'Máquinas Convencionais',
    EXTERNO: 'Externo',
};

const VISOES = [
    { id: 'geral', label: 'Visão Geral', icon: BarChart3 },
    { id: 'maquinas', label: 'Máquinas & Equipe', icon: Cpu },
    { id: 'qualidade', label: 'Qualidade & Insumos', icon: ShieldCheck },
];

export default function Dashboard() {
    const kanban = useAppStore((s) => s.kanban);
    const maquinas = useAppStore((s) => s.maquinas);
    const configuracoesGlobais = useAppStore((s) => s.configuracoesGlobais);
    const activeSector = useAppStore((s) => s.activeSector);
    const theme = useAppStore((s) => s.theme);
    const role = useAuthStore((s) => s.role);
    const setorPadrao = useAuthStore((s) => s.setorPadrao);

    const custoHoraCnc = Number(configuracoesGlobais?.custoHoraCnc) || 0;
    const custoHoraEdm = Number(configuracoesGlobais?.custoHoraEdm) || 0;
    const custoHoraPadrao = Number(configuracoesGlobais?.custoHoraMaquina) || 0;
    const configHora = useMemo(
        () => ({ custoHoraCnc, custoHoraEdm, custoHoraMaquina: custoHoraPadrao, maquinas }),
        [custoHoraCnc, custoHoraEdm, custoHoraPadrao, maquinas],
    );

    const isProgrammerLocked = role !== 'admin';
    const initialSector = isProgrammerLocked
        ? ((setorPadrao && setorPadrao !== 'TODOS') ? setorPadrao : 'CNC')
        : (activeSector === 'TODOS' || !activeSector ? 'TODOS' : activeSector);

    const [periodo, setPeriodo] = useState('30d');
    const [turno, setTurno] = useState('todos');
    const [setorFilter, setSetorFilter] = useState(initialSector);
    const [visao, setVisao] = useState('geral');
    const [exportOpen, setExportOpen] = useState(false);
    const [concluidasBanco, setConcluidasBanco] = useState([]);
    const [carregandoPeriodo, setCarregandoPeriodo] = useState(false);

    useEffect(() => {
        let ativo = true;
        setCarregandoPeriodo(true);
        osService.fetchConcluidasPeriodo(periodo)
            .then((rows) => { if (ativo) setConcluidasBanco(rows || []); })
            .catch(() => { if (ativo) setConcluidasBanco([]); })
            .finally(() => { if (ativo) setCarregandoPeriodo(false); });
        return () => { ativo = false; };
    }, [periodo, kanban.concluido?.length]);

    const concluidasCombinadas = useMemo(() => {
        const mapa = new Map();
        (concluidasBanco || []).forEach((o) => mapa.set(o.id, o));
        (kanban.concluido || []).forEach((o) => mapa.set(o.id, o));
        return Array.from(mapa.values());
    }, [concluidasBanco, kanban.concluido]);

    const concluidas = useMemo(
        () => filtrarConcluidas(concluidasCombinadas, {
            setor: setorFilter,
            periodo,
            turno,
            turnos: configuracoesGlobais?.turnos,
        }),
        [concluidasCombinadas, setorFilter, periodo, turno, configuracoesGlobais?.turnos],
    );

    const ativas = useMemo(() => filtrarAtivas(kanban, setorFilter), [kanban, setorFilter]);
    const kpis = useMemo(() => agregarKpis(concluidas, ativas, configHora), [concluidas, ativas, configHora]);
    const porSetor = useMemo(() => metricasPorSetor(concluidas, configHora), [concluidas, configHora]);
    const rankingFornecedores = useMemo(() => rankingFornecedoresDash(concluidas, ativas), [concluidas, ativas]);

    const isGerente = role === 'admin';
    const temTarifa = (maquinas || []).some((m) => Number(m.custo_hora) > 0);
    const fmtH = (v) => `${(Number(v) || 0).toFixed(1).replace('.', ',')}h`;
    const listaMesesPassados = useMemo(() => mesesPassados(6), []);
    const ehMesPassado = /^\d{4}-\d{2}$/.test(periodo);
    const turnosCadastrados = configuracoesGlobais?.turnos || [];

    const periodoLabel = useMemo(() => {
        if (periodo === 'hoje') return 'Hoje';
        if (periodo === 'semana') return 'Últimos 7 dias';
        if (periodo === '30d') return 'Últimos 30 dias';
        if (periodo === 'mes') return 'Este mês';
        return listaMesesPassados.find((m) => m.value === periodo)?.label || periodo;
    }, [periodo, listaMesesPassados]);

    const perdasReais = (kpis.valorPausa || 0) + (kpis.valorRefugo || 0);
    const perdasHoras = (kpis.horasPausa || 0) + (kpis.horasRefugo || 0);
    const margemPct = kpis.orcado > 0 ? (kpis.margem / kpis.orcado) * 100 : null;

    return (
        <ErrorBoundary>
            <div className="min-h-full flex flex-col gap-5 w-full pb-10">
                {/* 1. Cabeçalho padrão */}
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[#262A33] pb-3.5">
                    <div className="relative pl-3.5">
                        <span
                            aria-hidden="true"
                            className="pointer-events-none absolute left-0 top-0.5 bottom-0.5 w-1 rounded-full bg-gradient-to-b from-[#D97D3D] via-[#D97D3D]/65 to-transparent"
                        />
                        <h1 className="font-['Space_Grotesk'] text-[22px] sm:text-2xl font-bold tracking-tight text-[#E7E9ED] leading-tight">
                            {isProgrammerLocked ? 'Indicadores do setor' : 'Indicadores'}
                        </h1>
                        <p className="text-[#7B808F] mt-1 text-xs">
                            {periodoLabel} · {SETOR_LABEL[setorFilter] || setorFilter} · {concluidas.length} O.S. concluída{concluidas.length === 1 ? '' : 's'}
                            {carregandoPeriodo ? ' · atualizando…' : ''}
                        </p>
                    </div>

                    {isGerente && (
                        <button
                            type="button"
                            onClick={() => setExportOpen(true)}
                            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-[8px] bg-[#D97D3D] hover:bg-[#c46d32] text-[#111318] text-xs font-semibold cursor-pointer transition-colors self-start sm:self-auto shrink-0"
                            title="Exportar relatório em Excel"
                        >
                            <FileSpreadsheet className="w-4 h-4" />
                            <span>Exportar Excel</span>
                        </button>
                    )}
                </div>

                {/* 2. Barra de navegação + filtros globais */}
                <div className="rounded-[10px] border border-[#262A33] bg-[#181B22] px-3 py-2 flex flex-wrap items-center justify-between gap-2.5">
                    {/* Visões (esquerda) */}
                    <div className="flex flex-wrap items-center gap-1">
                        {VISOES.map((v) => {
                            const Icon = v.icon;
                            const ativo = visao === v.id;
                            return (
                                <button
                                    key={v.id}
                                    type="button"
                                    onClick={() => setVisao(v.id)}
                                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[7px] text-xs font-semibold transition-colors cursor-pointer ${
                                        ativo
                                            ? 'bg-[#D97D3D] text-[#111318]'
                                            : 'text-[#7B808F] hover:text-[#E7E9ED] hover:bg-[#D97D3D]/[0.06]'
                                    }`}
                                >
                                    <Icon className="w-3.5 h-3.5" />
                                    <span>{v.label}</span>
                                </button>
                            );
                        })}
                    </div>

                    {/* Filtros globais (direita) */}
                    <div className="flex flex-wrap items-center gap-2">
                        {/* Período */}
                        <div className="inline-flex items-center gap-0.5 p-0.5 rounded-[7px] bg-[#111318] border border-[#262A33]">
                            {[
                                { id: 'semana', label: '7d' },
                                { id: '30d', label: '30d' },
                                { id: 'mes', label: 'Mês' },
                            ].map((p) => {
                                const ativo = periodo === p.id;
                                return (
                                    <button
                                        key={p.id}
                                        type="button"
                                        onClick={() => setPeriodo(p.id)}
                                        className={`px-2.5 py-1 rounded-[5px] text-xs font-semibold transition-colors cursor-pointer ${
                                            ativo
                                                ? 'bg-[#D97D3D] text-[#111318]'
                                                : 'text-[#7B808F] hover:text-[#E7E9ED]'
                                        }`}
                                    >
                                        {p.label}
                                    </button>
                                );
                            })}
                            <AppSelect
                                value={ehMesPassado ? periodo : ''}
                                onChange={(e) => { if (e.target.value) setPeriodo(e.target.value); }}
                                className={`px-2 py-1 rounded-[5px] text-xs font-semibold outline-none cursor-pointer transition-colors ${
                                    ehMesPassado
                                        ? 'bg-[#D97D3D] text-[#111318]'
                                        : 'bg-transparent text-[#7B808F] hover:text-[#E7E9ED]'
                                }`}
                            >
                                <option value="">Anteriores…</option>
                                {listaMesesPassados.map(({ value, label }) => (
                                    <option key={value} value={value}>{label}</option>
                                ))}
                            </AppSelect>
                        </div>

                        {/* Setor */}
                        <div className="flex items-center gap-1.5 bg-[#111318] px-2.5 py-1.5 rounded-[7px] border border-[#262A33]">
                            <Factory className="w-3.5 h-3.5 text-[#D97D3D] shrink-0" />
                            <AppSelect
                                className="bg-[#111318] text-xs text-[#E7E9ED] font-semibold outline-none cursor-pointer"
                                value={setorFilter}
                                onChange={(e) => setSetorFilter(e.target.value)}
                            >
                                {!isProgrammerLocked && <option value="TODOS">Toda a fábrica</option>}
                                <option value="CNC">CNC</option>
                                <option value="EDM_FIO">Eletrofio</option>
                                <option value="CONVENCIONAL">Máquinas Convencionais</option>
                                {!isProgrammerLocked && <option value="EXTERNO">Externo</option>}
                            </AppSelect>
                        </div>

                        {/* Turno */}
                        {turnosCadastrados.length > 1 && (
                            <div className="flex items-center gap-1.5 bg-[#111318] px-2.5 py-1.5 rounded-[7px] border border-[#262A33]">
                                <Clock className="w-3.5 h-3.5 text-[#7B808F] shrink-0" />
                                <AppSelect
                                    className="bg-[#111318] text-xs text-[#E7E9ED] font-medium outline-none cursor-pointer"
                                    value={turno}
                                    onChange={(e) => setTurno(e.target.value)}
                                >
                                    <option value="todos">Todos os turnos</option>
                                    {turnosCadastrados.map((t) => (
                                        <option key={t.id} value={t.id}>{t.nome}</option>
                                    ))}
                                </AppSelect>
                            </div>
                        )}
                    </div>
                </div>

                {/* 2. Painel Hero "Raio-X do Período" (as 4 respostas que o dono precisa em 5 segundos) */}
                <div className="relative overflow-hidden rounded-[12px] border border-[#262A33] bg-[#181B22]">
                    <div
                        aria-hidden="true"
                        className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-[#D97D3D]/[0.06] blur-3xl"
                    />
                    <div
                        aria-hidden="true"
                        className="pointer-events-none absolute left-0 top-0 bottom-0 w-1.5 bg-gradient-to-b from-[#D97D3D] via-[#D97D3D]/55 to-transparent"
                    />

                    {/* Faixa superior do Hero */}
                    <div className="relative flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-b border-[#262A33]/80">
                        <div className="flex items-center gap-2 text-xs font-semibold text-[#E7E9ED]">
                            <span className="w-2 h-2 rounded-full bg-[#D97D3D]" />
                            <span>Resumo executivo · {periodoLabel}</span>
                            {setorFilter !== 'TODOS' && (
                                <span className="text-[11px] font-medium text-[#D97D3D] bg-[#D97D3D]/10 border border-[#D97D3D]/30 px-2 py-0.5 rounded-full">
                                    {SETOR_LABEL[setorFilter]}
                                </span>
                            )}
                        </div>
                        <div className="flex items-center gap-3 text-[11px] text-[#7B808F]">
                            {concluidas.length === 0 && periodo === 'mes' && listaMesesPassados[0] ? (
                                <button
                                    type="button"
                                    onClick={() => setPeriodo(listaMesesPassados[0].value)}
                                    className="inline-flex items-center gap-1 text-[#D97D3D] font-semibold hover:underline cursor-pointer"
                                >
                                    Sem entregas neste mês · Ver {listaMesesPassados[0].label}
                                    <ArrowUpRight className="w-3.5 h-3.5" />
                                </button>
                            ) : (
                                <span>
                                    <strong className="font-mono text-[#E7E9ED]">{kpis.pecasConcluidas}</strong> peça{kpis.pecasConcluidas === 1 ? '' : 's'} entregue{kpis.pecasConcluidas === 1 ? '' : 's'} ·{' '}
                                    <strong className="font-mono text-[#E7E9ED]">{ativas.length}</strong> em produção
                                </span>
                            )}
                        </div>
                    </div>

                    {/* 4 Pilares do Dono */}
                    <div className="relative grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#262A33]/70">
                        {/* Pilar 1: Entregas no prazo */}
                        <div className="p-5 flex flex-col justify-between gap-3">
                            <div>
                                <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[#7B808F]">
                                    Entregas no prazo
                                </p>
                                <div className="flex items-baseline gap-2 mt-1.5">
                                    <span className={`font-['Space_Grotesk'] text-3xl font-bold tracking-tight ${
                                        kpis.otd == null
                                            ? 'text-[#7B808F]'
                                            : kpis.otd >= 85
                                                ? 'text-[#4A9D74]'
                                                : kpis.otd >= 65
                                                    ? 'text-[#C99A4A]'
                                                    : 'text-[#C85558]'
                                    }`}>
                                        {fmtPct(kpis.otd, 0)}
                                    </span>
                                    <span className="text-[11px] text-[#565B68]">OTD</span>
                                </div>
                            </div>
                            <div className="space-y-1.5">
                                <div className="h-1.5 w-full rounded-full bg-[#111318] overflow-hidden">
                                    <div
                                        className={`h-full rounded-full transition-all duration-500 ${
                                            kpis.otd == null ? 'bg-[#333844]' : kpis.otd >= 85 ? 'bg-[#4A9D74]' : kpis.otd >= 65 ? 'bg-[#C99A4A]' : 'bg-[#C85558]'
                                        }`}
                                        style={{ width: `${kpis.otd != null ? Math.min(100, kpis.otd) : 0}%` }}
                                    />
                                </div>
                                <p className="text-[11px] text-[#7B808F]">
                                    {kpis.otd == null
                                        ? 'Sem O.S. com prazo no período'
                                        : `${kpis.noPrazoN} no prazo · ${kpis.atrasadasConcluidasN} atrasada${kpis.atrasadasConcluidasN === 1 ? '' : 's'}`}
                                </p>
                            </div>
                        </div>

                        {/* Pilar 2: Peças aprovadas */}
                        <div className="p-5 flex flex-col justify-between gap-3">
                            <div>
                                <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[#7B808F]">
                                    Peças aprovadas
                                </p>
                                <div className="flex items-baseline gap-2 mt-1.5">
                                    <span className={`font-['Space_Grotesk'] text-3xl font-bold tracking-tight ${
                                        kpis.fpy == null
                                            ? 'text-[#7B808F]'
                                            : kpis.fpy >= 90
                                                ? 'text-[#4A9D74]'
                                                : kpis.fpy >= 75
                                                    ? 'text-[#C99A4A]'
                                                    : 'text-[#C85558]'
                                    }`}>
                                        {fmtPct(kpis.fpy, 0)}
                                    </span>
                                    <span className="text-[11px] text-[#565B68]">sem refugo</span>
                                </div>
                            </div>
                            <div className="space-y-1.5">
                                <div className="h-1.5 w-full rounded-full bg-[#111318] overflow-hidden">
                                    <div
                                        className={`h-full rounded-full transition-all duration-500 ${
                                            kpis.fpy == null ? 'bg-[#333844]' : kpis.fpy >= 90 ? 'bg-[#4A9D74]' : kpis.fpy >= 75 ? 'bg-[#C99A4A]' : 'bg-[#C85558]'
                                        }`}
                                        style={{ width: `${kpis.fpy != null ? Math.min(100, kpis.fpy) : 0}%` }}
                                    />
                                </div>
                                <p className="text-[11px] text-[#7B808F]">
                                    {kpis.fpy == null
                                        ? 'Nenhuma inspeção registrada'
                                        : `${kpis.aprovadasN} aprovada${kpis.aprovadasN === 1 ? '' : 's'} · ${kpis.refugoN} refugo${kpis.refugoN === 1 ? '' : 's'}${kpis.retrabalhoN > 0 ? ` · ${kpis.retrabalhoN} retrab.` : ''}`}
                                </p>
                            </div>
                        </div>

                        {/* Pilar 3: Produção & Eficiência (ou Custo/Margem) */}
                        <div className="p-5 flex flex-col justify-between gap-3">
                            <div>
                                <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[#7B808F]">
                                    {isGerente && temTarifa ? 'Custo de produção' : 'Horas produzidas'}
                                </p>
                                <div className="flex items-baseline gap-2 mt-1.5 flex-wrap">
                                    <span className="font-['Space_Grotesk'] text-2xl sm:text-3xl font-bold tracking-tight text-[#E7E9ED] truncate">
                                        {isGerente && temTarifa ? brl(kpis.custoMaquina) : fmtH(kpis.horasMaquina)}
                                    </span>
                                    {isGerente && margemPct != null && (
                                        <span className={`inline-flex items-center gap-0.5 text-[11px] font-mono font-semibold px-1.5 py-0.5 rounded ${
                                            margemPct >= 0
                                                ? 'bg-[#4A9D74]/15 text-[#4A9D74]'
                                                : 'bg-[#C85558]/15 text-[#C85558]'
                                        }`}>
                                            {margemPct >= 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                                            {margemPct >= 0 ? '+' : ''}{margemPct.toFixed(0)}% margem
                                        </span>
                                    )}
                                </div>
                            </div>
                            <div className="space-y-1">
                                <p className="text-[11px] text-[#7B808F]">
                                    {kpis.oee != null
                                        ? <>Eficiência: <strong className={kpis.oee >= 90 ? 'text-[#4A9D74]' : 'text-[#C99A4A]'}>{fmtPct(kpis.oee, 0)}</strong> ({fmtH(kpis.planH)} prev. / {fmtH(kpis.realCamH)} real)</>
                                        : isGerente && temTarifa
                                            ? `${fmtH(kpis.horasMaquina)} reais de máquina`
                                            : `${concluidas.length} O.S. concluída${concluidas.length === 1 ? '' : 's'}`}
                                </p>
                            </div>
                        </div>

                        {/* Pilar 4: Perdas (o que escapou pelo ralo) */}
                        <div className="p-5 flex flex-col justify-between gap-3">
                            <div>
                                <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[#7B808F]">
                                    {isGerente && temTarifa ? 'Perdas (pausas + refugo)' : 'Tempo perdido'}
                                </p>
                                <div className="flex items-baseline gap-2 mt-1.5">
                                    <span className={`font-['Space_Grotesk'] text-2xl sm:text-3xl font-bold tracking-tight truncate ${
                                        (isGerente && temTarifa ? perdasReais : perdasHoras) > 0
                                            ? 'text-[#C85558]'
                                            : 'text-[#4A9D74]'
                                    }`}>
                                        {isGerente && temTarifa ? brl(perdasReais) : fmtH(perdasHoras)}
                                    </span>
                                </div>
                            </div>
                            <p className="text-[11px] text-[#7B808F]">
                                {perdasHoras > 0
                                    ? `${fmtH(kpis.horasPausa)} em pausas · ${fmtH(kpis.horasRefugo)} em refugo`
                                    : 'Nenhuma pausa ou refugo registrado'}
                            </p>
                        </div>
                    </div>
                </div>

                {/* 3. Conteúdo da visão ativa */}
                <div className="flex flex-col gap-4">
                    <div key={`charts-${theme}-${visao}`} className="space-y-4">
                        {/* VISÃO 1: VISÃO GERAL (Raio-X completo sem precisar clicar em nada) */}
                        {visao === 'geral' && (
                            <>
                                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                    <ProducaoEvolucaoChart series={kpis.evolucaoSerie} />
                                    <LeadTimeChart composicao={kpis.composicaoLead} />
                                </div>

                                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                    {isGerente && (temTarifa || kpis.orcado > 0 || kpis.custoDasOrcadas > 0) ? (
                                        <OrcadoVsCustoChart
                                            orcado={kpis.orcado}
                                            custo={kpis.custoDasOrcadas}
                                            margem={kpis.margem}
                                            comOrcado={kpis.osComOrcadoN}
                                            semOrcado={kpis.osSemOrcadoN}
                                        />
                                    ) : null}
                                    <CamVsRealChart series={kpis.evolucaoSerie} />
                                </div>

                                {/* Desempenho por setor (clicável para aprofundar no setor!) */}
                                {isGerente && setorFilter === 'TODOS' && (
                                    <div className="rounded-[12px] overflow-hidden border border-[#262A33] bg-[#181B22]">
                                        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-b border-[#262A33]">
                                            <div className="flex items-center gap-2">
                                                <Activity className="w-4 h-4 text-[#D97D3D]" />
                                                <h3 className="font-['Space_Grotesk'] text-sm font-semibold text-[#E7E9ED]">
                                                    Desempenho por setor
                                                </h3>
                                            </div>
                                            <span className="text-[11px] text-[#7B808F]">Clique em um setor para filtrar</span>
                                        </div>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#262A33]">
                                            {porSetor.map((s) => {
                                                const ehInterno = s.id !== 'EXTERNO';
                                                const metricaPrincipal = ehInterno ? s.oee : s.otd;
                                                const rotuloPrincipal = ehInterno ? 'Eficiência' : 'No prazo';
                                                return (
                                                    <button
                                                        key={s.id}
                                                        type="button"
                                                        onClick={() => setSetorFilter(s.id)}
                                                        className="text-left p-4 space-y-3 hover:bg-[#D97D3D]/[0.06] transition-colors cursor-pointer group"
                                                    >
                                                        <div className="flex items-center justify-between">
                                                            <span className="text-xs font-semibold text-[#E7E9ED] group-hover:text-[#D97D3D] transition-colors flex items-center gap-1.5">
                                                                {SETOR_LABEL[s.id] || s.id}
                                                                <ArrowUpRight className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                                                            </span>
                                                            <span className="text-[10px] font-mono text-[#7B808F]">{s.concluidasN} O.S.</span>
                                                        </div>
                                                        <div className="flex items-baseline justify-between gap-2">
                                                            <div>
                                                                <p className="text-[10px] uppercase text-[#7B808F]">{rotuloPrincipal}</p>
                                                                <p className="font-['Space_Grotesk'] text-xl font-bold text-[#E7E9ED]">{fmtPct(metricaPrincipal, 0)}</p>
                                                            </div>
                                                            <div className="text-right">
                                                                <p className="text-[10px] uppercase text-[#7B808F]">{temTarifa ? 'Custo' : 'Horas'}</p>
                                                                <p className="font-mono text-sm font-semibold text-[#4A9D74]">
                                                                    {temTarifa ? brl(s.custoMaquina) : fmtH(s.horasMaquina)}
                                                                </p>
                                                            </div>
                                                        </div>
                                                        <div className="h-1.5 rounded-full bg-[#111318] overflow-hidden">
                                                            <div
                                                                className="h-full bg-[#D97D3D] rounded-full transition-all duration-500"
                                                                style={{ width: `${metricaPrincipal != null ? Math.min(metricaPrincipal, 100) : 0}%` }}
                                                            />
                                                        </div>
                                                        <div className="text-[11px] flex items-center justify-between text-[#7B808F]">
                                                            <span>Aprovação <strong className="text-[#4A9D74]">{fmtPct(s.fpy, 0)}</strong></span>
                                                            <span>Pausas <strong className="text-[#C99A4A]">{temTarifa ? brl(s.valorPausa) : fmtH(s.horasPausa)}</strong></span>
                                                        </div>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}
                            </>
                        )}

                        {/* VISÃO 2: MÁQUINAS & EQUIPE */}
                        {visao === 'maquinas' && (
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                <MachineHoursChart concluidas={concluidas} />
                                <PauseReasonsChart concluidas={concluidas} ativas={ativas} />
                                <ProducaoPorOperadorChart concluidas={concluidas} />
                                <ClientPiecesChart concluidas={concluidas} />
                            </div>
                        )}

                        {/* VISÃO 3: QUALIDADE & INSUMOS */}
                        {visao === 'qualidade' && (
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                <RefugoPorMaquinaChart concluidas={concluidas} />
                                <FornecedoresChart ranking={rankingFornecedores} />
                                {setorFilter !== 'EXTERNO' && (
                                    <>
                                        <MachineConsumptionChart periodo={periodo} setorFilter={setorFilter} />
                                        <InsumosLifeChart periodo={periodo} setorFilter={setorFilter} />
                                        <QuebrasFerramentaChart periodo={periodo} setorFilter={setorFilter} />
                                    </>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </div>
            {isGerente && <ExportarDadosModal open={exportOpen} onClose={() => setExportOpen(false)} />}
        </ErrorBoundary>
    );
}
