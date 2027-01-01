import React, { useMemo, useState, useEffect } from 'react';
import { ErrorBoundary } from '../components/common/ErrorBoundary';
import KpiCard from '../components/dashboard/KpiCard';
import LeadTimeChart from '../components/dashboard/LeadTimeChart';
import QualityPieChart from '../components/dashboard/QualityPieChart';
import MachineHoursChart from '../components/dashboard/MachineHoursChart';
import InsumosLifeChart from '../components/dashboard/InsumosLifeChart';
import ClientPiecesChart from '../components/dashboard/ClientPiecesChart';
import MachineConsumptionChart from '../components/dashboard/MachineConsumptionChart';
import PauseReasonsChart from '../components/dashboard/PauseReasonsChart';
import RefugoPorMaquinaChart from '../components/dashboard/RefugoPorMaquinaChart';
import ProducaoPorOperadorChart from '../components/dashboard/ProducaoPorOperadorChart';
import CamVsRealChart from '../components/dashboard/CamVsRealChart';
import WipPipelineChart from '../components/dashboard/WipPipelineChart';
import OrcadoVsCustoChart from '../components/dashboard/OrcadoVsCustoChart';
import FornecedoresChart from '../components/dashboard/FornecedoresChart';
import OtdChart from '../components/dashboard/OtdChart';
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
    fmtLead,
    fmtPct,
    metricasPorSetor,
    mesesPassados,
    pipelineWip,
    rankingFornecedoresDash,
    saudeMoldesAtivos,
} from '../utils/dashboardMetrics';
import {
    Activity, AlertTriangle, CheckCircle2, Clock, Cpu, DollarSign, Factory, Filter,
    LayoutDashboard, Lock, PauseCircle, RotateCcw, Target, Timer, TrendingUp, Zap, FileSpreadsheet,
} from 'lucide-react';
import ExportarDadosModal from '../components/common/ExportarDadosModal';
import AppSelect from '../components/common/AppSelect';

const SETOR_LABEL = { CNC: 'CNC', EDM_FIO: 'Eletrofio', CONVENCIONAL: 'Máq. Convencionais', EXTERNO: 'Externo' };

export default function Dashboard() {
    const kanban = useAppStore((s) => s.kanban);
    const moldes = useAppStore((s) => s.moldes);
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

    const [periodo, setPeriodo] = useState('mes');
    const [turno, setTurno] = useState('todos');
    const [setorFilter, setSetorFilter] = useState(initialSector);
    const [exportOpen, setExportOpen] = useState(false);
    const [concluidasBanco, setConcluidasBanco] = useState([]);
    const [carregandoPeriodo, setCarregandoPeriodo] = useState(false);

    // Busca no Supabase todas as O.S. concluídas no período selecionado (sem corte de 48h)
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
    const kpis = useMemo(() => agregarKpis(concluidas, ativas, configHora), [concluidas, ativas, custoHoraCnc, custoHoraEdm, custoHoraPadrao]);
    const porSetor = useMemo(() => metricasPorSetor(concluidas, configHora), [concluidas, custoHoraCnc, custoHoraEdm, custoHoraPadrao]);
    const wip = useMemo(() => pipelineWip(kanban, setorFilter), [kanban, setorFilter]);
    const rankingFornecedores = useMemo(() => rankingFornecedoresDash(concluidas, ativas), [concluidas, ativas]);
    const moldesSaude = useMemo(() => saudeMoldesAtivos(kanban, moldes, configHora), [kanban, moldes, custoHoraCnc, custoHoraEdm, custoHoraPadrao]);

    const isGerente = role === 'admin';
    const isEdm = setorFilter === 'EDM_FIO';
    const isCnc = setorFilter === 'CNC';
    const temTarifa = custoHoraCnc > 0 || custoHoraEdm > 0 || custoHoraPadrao > 0
        || (maquinas || []).some((m) => Number(m.custo_hora) > 0);
    const fmtH = (v) => `${(Number(v) || 0).toFixed(1)}h`;

    return (
        <ErrorBoundary>
            <div className="min-h-full flex flex-col gap-6 w-full pb-8">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4 bg-[#181B22] p-4 sm:p-5 rounded-[10px] border border-[#262A33]">
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 bg-[rgba(217,125,61,0.1)] rounded-[8px] border border-[#D97D3D]/20 text-[#D97D3D] shrink-0">
                            <LayoutDashboard className="w-5 h-5" />
                        </div>
                        <div>
                            <h2 className="font-['Space_Grotesk'] text-lg font-semibold text-[#E7E9ED]">
                                {isProgrammerLocked ? 'Indicadores do setor' : 'Indicadores'}
                            </h2>
                            <p className="text-[#565B68] mt-0.5 text-xs max-w-xl">
                                Concluídas direto do banco no período e turno escolhidos. Passe o mouse sobre cada KPI para ver a fórmula.
                                {carregandoPeriodo ? ' Atualizando período…' : ''}
                            </p>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
                        {isProgrammerLocked ? (
                            <div className="flex items-center gap-2 bg-[#111318] px-2.5 py-2 rounded-[7px] border border-[#262A33] min-w-0">
                                <Lock className="w-3.5 h-3.5 text-[#D97D3D] shrink-0" />
                                <AppSelect className="w-full bg-[#111318] text-xs text-[#E7E9ED] font-medium outline-none cursor-pointer truncate" value={setorFilter} onChange={(e) => setSetorFilter(e.target.value)}>
                                    <option value="CNC">Centro CNC</option>
                                    <option value="EDM_FIO">Eletrofio</option>
                                    <option value="CONVENCIONAL">Máquinas Convencionais</option>
                                </AppSelect>
                            </div>
                        ) : (
                            <div className="flex items-center gap-2 bg-[#111318] px-2.5 py-2 rounded-[7px] border border-[#262A33] min-w-0">
                                <Factory className="w-3.5 h-3.5 text-[#D97D3D] shrink-0" />
                                <AppSelect className="w-full bg-[#111318] text-xs text-[#E7E9ED] font-medium outline-none cursor-pointer truncate" value={setorFilter} onChange={(e) => setSetorFilter(e.target.value)}>
                                    <option value="TODOS">Toda a fábrica</option>
                                    <option value="CNC">CNC</option>
                                    <option value="EDM_FIO">Eletrofio</option>
                                    <option value="CONVENCIONAL">Máquinas Convencionais</option>
                                    <option value="EXTERNO">Serviço externo</option>
                                </AppSelect>
                            </div>
                        )}

                        <div className="flex items-center gap-2 bg-[#111318] px-2.5 py-2 rounded-[7px] border border-[#262A33] min-w-0">
                            <Filter className="w-3.5 h-3.5 text-[#565B68] shrink-0" />
                            <AppSelect className="w-full bg-[#111318] text-xs text-[#E7E9ED] font-medium outline-none cursor-pointer truncate" value={periodo} onChange={(e) => setPeriodo(e.target.value)}>
                                <optgroup label="Período atual">
                                    <option value="hoje">Hoje</option>
                                    <option value="semana">7 dias</option>
                                    <option value="mes">Este mês</option>
                                </optgroup>
                                <optgroup label="Meses passados">
                                    {mesesPassados().map(({ value, label }) => (
                                        <option key={value} value={value}>{label}</option>
                                    ))}
                                </optgroup>
                            </AppSelect>
                        </div>

                        <div className="flex items-center gap-2 bg-[#111318] px-2.5 py-2 rounded-[7px] border border-[#262A33] min-w-0">
                            <Clock className="w-3.5 h-3.5 text-[#565B68] shrink-0" />
                            <AppSelect className="w-full bg-[#111318] text-xs text-[#E7E9ED] font-medium outline-none cursor-pointer truncate" value={turno} onChange={(e) => setTurno(e.target.value)}>
                                <option value="todos">Todos os turnos</option>
                                {configuracoesGlobais?.turnos?.map((t) => (
                                    <option key={t.id} value={t.id}>{t.nome} ({t.inicio} – {t.fim})</option>
                                ))}
                            </AppSelect>
                        </div>

                        <button
                            type="button"
                            onClick={() => setExportOpen(true)}
                            className="inline-flex items-center justify-center gap-1.5 bg-[#111318] px-3 py-2 rounded-[7px] border border-[#262A33] text-xs font-medium text-[#E7E9ED] hover:border-[#D97D3D]/40 cursor-pointer"
                            title="Exportar relatório em Excel ou CSV"
                        >
                            <FileSpreadsheet className="w-3.5 h-3.5 text-[#D97D3D] shrink-0" />
                            <span className="truncate">Exportar Excel</span>
                        </button>
                    </div>
                </div>

                {/* KPIs Operacionais */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                    <KpiCard
                        title="Pontualidade (OTD)"
                        value={fmtPct(kpis.otd)}
                        icon={CheckCircle2}
                        colorClass={kpis.otd == null ? 'bg-[#333844]' : kpis.otd >= 85 ? 'bg-[#4A9D74]' : kpis.otd >= 65 ? 'bg-[#C99A4A]' : 'bg-[#C85558]'}
                        tooltipContent="Percentual de O.S. concluídas dentro do prazo combinado."
                        hint={kpis.otd == null ? 'Sem O.S. com prazo no período' : `${kpis.noPrazoN} no prazo · ${kpis.atrasadasConcluidasN} atrasada(s)`}
                    />
                    <KpiCard
                        title={isEdm ? 'Eficiência CAM (fio)' : isCnc ? 'Eficiência CAM (CNC)' : 'Eficiência CAM'}
                        value={fmtPct(kpis.oee)}
                        icon={Zap}
                        colorClass={kpis.oee == null ? 'bg-[#333844]' : kpis.oee >= 85 ? 'bg-[#4A9D74]' : 'bg-[#C99A4A]'}
                        tooltipContent="Previsto (CAM) ÷ horas reais de setup + corte em CNC e Fio. Acima de 100% = mais rápido que o CAM."
                        hint={kpis.oee == null
                            ? 'Sem horas CAM e reais no período'
                            : `${kpis.planH.toFixed(1)}h CAM · ${kpis.realCamH.toFixed(1)}h máquina`}
                    />
                    <KpiCard
                        title="FPY (1ª aprovação)"
                        value={fmtPct(kpis.fpy)}
                        icon={Target}
                        colorClass={kpis.fpy == null ? 'bg-[#333844]' : kpis.fpy >= 90 ? 'bg-[#4A9D74]' : 'bg-[#C99A4A]'}
                        tooltipContent="Aprovadas ÷ peças com resultado de inspeção no período."
                        hint={kpis.fpy == null ? 'Nenhuma peça inspecionada' : `${kpis.concluidasN} O.S. · ${kpis.pecasConcluidas} peça(s)`}
                    />
                    <KpiCard
                        title="Lead time médio"
                        value={fmtLead(kpis.leadMedio)}
                        icon={Timer}
                        colorClass="bg-[#D97D3D]"
                        tooltipContent="Tempo total médio da abertura da O.S. até entrar em concluído."
                        hint={`${kpis.wip} em aberto · ${kpis.atrasadas} atrasada(s)`}
                    />
                </div>

                {/* KPIs Financeiros ou por Horas (Gestor) */}
                {isGerente && (
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                        {temTarifa ? (
                            <>
                                <KpiCard title="Custo de máquina" value={brl(kpis.custoMaquina)} icon={DollarSign} colorClass="bg-[#4A9D74]" tooltipContent="(Setup + corte + inspeção) reais × tarifa do setor + serviços externos." hint={`Valor corte aprov.: ${brl(kpis.valorCorte)}`} />
                                <KpiCard title="Custo de pausas" value={brl(kpis.valorPausa)} icon={PauseCircle} colorClass="bg-[#C99A4A]" tooltipContent="Todas as pausas das O.S. concluídas e ativas × tarifa do setor." />
                                <KpiCard title="Perda por refugo" value={brl(kpis.valorRefugo)} icon={TrendingUp} colorClass="bg-[#C85558]" tooltipContent="Horas de setup + corte das peças reprovadas × tarifa." />
                                <KpiCard
                                    title="Retrabalho"
                                    value={kpis.retrabalhoN > 0 ? `${kpis.retrabalhoN} (${fmtPct(kpis.taxaRetrabalho, 0)})` : '0'}
                                    icon={RotateCcw}
                                    colorClass={kpis.retrabalhoN > 0 ? 'bg-[#C85558]' : 'bg-[#333844]'}
                                    tooltipContent="O.S. marcadas como retrabalho concluídas no período e seu custo de máquina."
                                    hint={kpis.custoRetrabalho > 0 ? `Custo: ${brl(kpis.custoRetrabalho)}` : 'Sem retrabalho no período'}
                                />
                            </>
                        ) : (
                            <>
                                <KpiCard title="Horas de máquina" value={fmtH(kpis.horasMaquina)} icon={Clock} colorClass="bg-[#4A9D74]" tooltipContent="Soma de setup + usinagem + inspeção reais no período (sem tarifa R$/h configurada)." hint={`Usinagem aprov.: ${fmtH(kpis.horasCorteAprovado)}`} />
                                <KpiCard title="Horas de pausa" value={fmtH(kpis.horasPausa)} icon={PauseCircle} colorClass="bg-[#C99A4A]" tooltipContent="Total de horas em pausa nas O.S. concluídas e ativas no período." />
                                <KpiCard title="Horas de refugo" value={fmtH(kpis.horasRefugo)} icon={TrendingUp} colorClass="bg-[#C85558]" tooltipContent="Horas de setup + usinagem perdidas em peças reprovadas no período." />
                                <KpiCard
                                    title="Retrabalho"
                                    value={kpis.retrabalhoN > 0 ? `${kpis.retrabalhoN} (${fmtPct(kpis.taxaRetrabalho, 0)})` : '0'}
                                    icon={RotateCcw}
                                    colorClass={kpis.retrabalhoN > 0 ? 'bg-[#C85558]' : 'bg-[#333844]'}
                                    tooltipContent="O.S. marcadas como retrabalho concluídas no período."
                                    hint={kpis.horasRetrabalho > 0 ? `${fmtH(kpis.horasRetrabalho)} em retrabalho` : 'Sem retrabalho no período'}
                                />
                            </>
                        )}
                    </div>
                )}

                {/* Comparativo por setor (4 colunas limpas) */}
                {isGerente && setorFilter === 'TODOS' && (
                    <div className="rounded-[10px] overflow-hidden border border-[#262A33] bg-[#181B22]">
                        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-[#262A33]">
                            <div className="flex items-center gap-2">
                                <Activity className="w-4 h-4 text-[#D97D3D]" />
                                <h3 className="text-xs font-semibold text-[#E7E9ED] uppercase tracking-wider">Mesmo período, por setor</h3>
                            </div>
                            <span className="text-[10px] text-[#565B68]">Concluídas filtradas por período e turno</span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#262A33]">
                            {porSetor.map((s) => {
                                const usaCam = s.id === 'CNC' || s.id === 'EDM_FIO';
                                const metricaPrincipal = usaCam ? s.oee : s.otd;
                                const rotuloPrincipal = usaCam ? 'Eficiência CAM' : 'No prazo (OTD)';
                                return (
                                    <div key={s.id} className="p-4 space-y-3">
                                        <div className="flex items-center justify-between">
                                            <span className="text-xs font-semibold uppercase tracking-wider text-[#D97D3D] flex items-center gap-1.5">
                                                <Cpu className="w-3.5 h-3.5" /> {SETOR_LABEL[s.id] || s.id}
                                            </span>
                                            <span className="text-[10px] font-mono text-[#565B68]">{s.concluidasN} O.S.</span>
                                        </div>
                                        <div className="flex items-baseline justify-between gap-2">
                                            <div>
                                                <p className="text-[10px] uppercase text-[#565B68]">{rotuloPrincipal}</p>
                                                <p className="text-xl font-semibold text-[#E7E9ED]">{fmtPct(metricaPrincipal, 0)}</p>
                                            </div>
                                            <div className="text-right">
                                                <p className="text-[10px] uppercase text-[#565B68]">{temTarifa ? 'Custo máq.' : 'Horas máq.'}</p>
                                                <p className="text-sm font-semibold text-[#4A9D74]">{temTarifa ? brl(s.custoMaquina) : fmtH(s.horasMaquina)}</p>
                                            </div>
                                        </div>
                                        <div className="h-1.5 rounded-full bg-[#111318] overflow-hidden">
                                            <div className="h-full bg-[#D97D3D] rounded-full" style={{ width: `${metricaPrincipal != null ? Math.min(metricaPrincipal, 100) : 0}%` }} />
                                        </div>
                                        <div className="text-[11px] space-y-1 text-[#9DA2AE]">
                                            <div className="flex justify-between"><span>FPY</span><span className="text-[#4A9D74]">{fmtPct(s.fpy, 0)}</span></div>
                                            <div className="flex justify-between"><span>Setup+corte</span><span>{s.realCamH.toFixed(1)}h</span></div>
                                            <div className="flex justify-between"><span>Pausas</span><span className="text-[#C99A4A]">{temTarifa ? brl(s.valorPausa) : fmtH(s.horasPausa)}</span></div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}

                {/* Grade principal de gráficos (key={theme} recarrega cores do Chart.js ao trocar tema) */}
                <div key={`charts-${theme}`} className="space-y-4">
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <ProducaoEvolucaoChart series={kpis.evolucaoSerie} />
                        <OtdChart noPrazo={kpis.noPrazoN} atrasadas={kpis.atrasadasConcluidasN} moldesSaude={moldesSaude} />
                        <LeadTimeChart composicao={kpis.composicaoLead} />
                        <CamVsRealChart series={kpis.camSeries} />
                        <WipPipelineChart pipeline={wip} />
                        {isGerente && (temTarifa || kpis.orcado > 0 || kpis.custoDasOrcadas > 0) && (
                            <OrcadoVsCustoChart
                                orcado={kpis.orcado}
                                custo={kpis.custoDasOrcadas}
                                margem={kpis.margem}
                                comOrcado={kpis.osComOrcadoN}
                                semOrcado={kpis.osSemOrcadoN}
                            />
                        )}
                        <MachineHoursChart concluidas={concluidas} periodo={periodo} />
                        <ClientPiecesChart concluidas={concluidas} />
                        <QualityPieChart concluidas={concluidas} />
                        <FornecedoresChart ranking={rankingFornecedores} />
                        <InsumosLifeChart periodo={periodo} setorFilter={setorFilter} />
                        <MachineConsumptionChart periodo={periodo} setorFilter={setorFilter} />
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-4 gap-4">
                        <PauseReasonsChart concluidas={concluidas} ativas={ativas} />
                        <QuebrasFerramentaChart periodo={periodo} setorFilter={setorFilter} />
                        <RefugoPorMaquinaChart concluidas={concluidas} />
                        <ProducaoPorOperadorChart concluidas={concluidas} />
                    </div>
                </div>
            </div>
            <ExportarDadosModal open={exportOpen} onClose={() => setExportOpen(false)} />
        </ErrorBoundary>
    );
}
