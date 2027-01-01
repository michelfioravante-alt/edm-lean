import React, { useMemo, useState } from 'react';
import { isSameMonth, isSameWeek, isToday, parseISO } from 'date-fns';
import { useAppStore } from '../../store/useAppStore';
import { CHART } from '../../utils/chartTheme';
import ChartCard, { ChartEmpty } from './ChartCard';

function nomeMaquina(maquinas, id) {
    if (!id) return 'Não informada';
    return maquinas.find((m) => m.id === id)?.nome || 'Removida';
}

export default function MachineConsumptionChart({ periodo, setorFilter = 'TODOS', compact = false }) {
    const historicoConsumiveis = useAppStore((s) => s.historicoConsumiveis);
    const maquinas = useAppStore((s) => s.maquinas);
    const [hoveredIdx, setHoveredIdx] = useState(null);

    const idsMaquinasSetor = useMemo(() => {
        if (!setorFilter || setorFilter === 'TODOS') return null;
        return new Set((maquinas || []).filter((m) => (m.setor || m.tipo || 'CNC') === setorFilter).map((m) => m.id));
    }, [maquinas, setorFilter]);

    const logs = useMemo(() => {
        const all = (historicoConsumiveis || []).filter((log) => {
            if (!idsMaquinasSetor) return true;
            const id = log.maquinaId || log.maquina_id;
            return id && idsMaquinasSetor.has(id);
        });
        if (!periodo) return all;
        const now = new Date();
        const trintaDiasMs = 30 * 24 * 60 * 60 * 1000;
        return all.filter((log) => {
            const dt = log.dataInstalacao || log.data_instalacao;
            if (!dt) return false;
            const parsed = parseISO(dt);
            if (Number.isNaN(parsed.getTime())) return false;
            if (periodo === '30d') return (now.getTime() - parsed.getTime()) <= trintaDiasMs;
            if (periodo === 'mes') return isSameMonth(parsed, now);
            if (periodo === 'semana') return isSameWeek(parsed, now);
            if (periodo === 'hoje') return isToday(parsed);
            if (/^\d{4}-\d{2}$/.test(periodo)) {
                const [y, m] = periodo.split('-').map(Number);
                return isSameMonth(parsed, new Date(y, m - 1, 1));
            }
            return true;
        });
    }, [historicoConsumiveis, periodo, idsMaquinasSetor]);

    const sorted = useMemo(() => {
        const counts = {};
        logs.forEach((log) => {
            const id = log.maquinaId || log.maquina_id;
            if (!id) return;
            counts[id] = (counts[id] || 0) + 1;
        });
        return Object.entries(counts)
            .sort((a, b) => b[1] - a[1])
            .map(([id, n], i) => ({
                nome: nomeMaquina(maquinas || [], id),
                count: n,
                cor: CHART.series[i % CHART.series.length],
            }));
    }, [logs, maquinas]);

    const total = sorted.reduce((s, item) => s + item.count, 0);

    // Geometria determinística do anel SVG (100% redondo sempre, sem bug de canvas/HMR)
    const size = 160;
    const stroke = 18;
    const r = (size - stroke) / 2;
    const circ = 2 * Math.PI * r;
    const gap = sorted.length > 1 ? 4 : 0;

    let offsetAcum = 0;
    const fatias = sorted.map((item) => {
        const frac = total > 0 ? item.count / total : 0;
        const rawLen = frac * circ;
        const dashLen = Math.max(0, rawLen - gap);
        const dashOffset = -offsetAcum;
        offsetAcum += rawLen;
        return { ...item, dashLen, dashOffset, pct: total > 0 ? Math.round(frac * 100) : 0 };
    });

    const ativo = hoveredIdx != null ? fatias[hoveredIdx] : null;
    const subtitulo = periodo === '30d'
        ? 'Consumíveis substituídos nos últimos 30 dias'
        : 'Consumíveis substituídos no recorte';

    return (
        <ChartCard title="Trocas por máquina" subtitle={subtitulo} badge="insumos" compact={compact}>
            {total > 0 ? (
                <div className="h-full flex flex-col sm:flex-row items-center justify-center gap-5 sm:gap-7 px-1">
                    <div className="relative w-[152px] h-[152px] sm:w-[160px] sm:h-[160px] shrink-0 flex items-center justify-center">
                        <svg
                            viewBox={`0 0 ${size} ${size}`}
                            className="w-full h-full -rotate-90"
                            role="img"
                            aria-label={`${total} trocas distribuídas entre ${sorted.length} máquina(s)`}
                        >
                            {/* Trilha de fundo sutil */}
                            <circle
                                cx={size / 2}
                                cy={size / 2}
                                r={r}
                                fill="none"
                                stroke="currentColor"
                                strokeWidth={stroke}
                                className="text-[#262A33]/40"
                            />
                            {fatias.map((f, idx) => (
                                <circle
                                    key={f.nome}
                                    cx={size / 2}
                                    cy={size / 2}
                                    r={r}
                                    fill="none"
                                    stroke={f.cor}
                                    strokeWidth={hoveredIdx === idx ? stroke + 2 : stroke}
                                    strokeDasharray={`${f.dashLen} ${circ}`}
                                    strokeDashoffset={f.dashOffset}
                                    opacity={hoveredIdx == null || hoveredIdx === idx ? 1 : 0.35}
                                    className="transition-all duration-200 cursor-pointer"
                                    onMouseEnter={() => setHoveredIdx(idx)}
                                    onMouseLeave={() => setHoveredIdx(null)}
                                />
                            ))}
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-4 text-center">
                            <span className="font-['Space_Grotesk'] text-[26px] font-semibold text-[#E7E9ED] leading-none">
                                {ativo ? ativo.count : total}
                            </span>
                            <span className="text-[10px] uppercase tracking-[0.14em] text-[#7B808F] mt-1">
                                {ativo
                                    ? `${ativo.pct}%`
                                    : (total === 1 ? 'troca' : 'trocas')}
                            </span>
                        </div>
                    </div>

                    <ul className="flex-1 w-full min-w-0 space-y-2.5 overflow-y-auto max-h-full pr-1">
                        {fatias.slice(0, 5).map((item, i) => (
                            <li
                                key={item.nome}
                                className={`space-y-1 rounded-md px-1.5 py-1 transition-colors cursor-default ${
                                    hoveredIdx === i ? 'bg-[#1F232B]/50' : ''
                                }`}
                                onMouseEnter={() => setHoveredIdx(i)}
                                onMouseLeave={() => setHoveredIdx(null)}
                            >
                                <div className="flex items-center justify-between gap-2 text-xs">
                                    <span className="flex items-center gap-2 min-w-0">
                                        <span
                                            className="w-2 h-2 rounded-full shrink-0"
                                            style={{ background: item.cor }}
                                        />
                                        <span className="text-[#E7E9ED] font-medium truncate">{item.nome}</span>
                                    </span>
                                    <span className="shrink-0 font-['IBM_Plex_Mono'] text-[11px] text-[#7B808F]">
                                        <strong className="text-[#E7E9ED]">{item.count}</strong> · {item.pct}%
                                    </span>
                                </div>
                                <div className="h-1.5 w-full rounded-full bg-[#111318] overflow-hidden border border-[#262A33]/60">
                                    <div
                                        className="h-full rounded-full transition-all duration-300"
                                        style={{ width: `${item.pct}%`, background: item.cor }}
                                    />
                                </div>
                            </li>
                        ))}
                    </ul>
                </div>
            ) : (
                <ChartEmpty>Nenhuma troca de insumo neste recorte.</ChartEmpty>
            )}
        </ChartCard>
    );
}
