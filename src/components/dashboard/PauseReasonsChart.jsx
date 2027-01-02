import React, { useState } from 'react';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from 'recharts';
import { ehPausaFimExpediente } from '../../utils/dashboardMetrics';
import ChartCard, { ChartEmpty } from './ChartCard';
import BiTooltip from './BiTooltip';

const COLORS = ['#C85558', '#C99A4A', '#D97D3D', '#5B8DEF', '#9B7EDE', '#6B7280'];
const fmtH = (v) => `${(Number(v) || 0).toFixed(1).replace('.', ',')}h`;

/**
 * Donut interativo estilo Power BI: Motivos de Parada (Tempo Morto).
 */
export default function PauseReasonsChart({ concluidas = [], ativas = [] }) {
    const [activeIdx, setActiveIdx] = useState(null);
    const motivoHoras = {};

    const add = (pausas) => {
        (pausas || []).forEach((p) => {
            const motivo = p.motivo?.trim() || 'Não informado';
            if (ehPausaFimExpediente(motivo)) return;
            const h = Number(p.duracaoHoras ?? p.duracao_horas) || 0;
            motivoHoras[motivo] = (motivoHoras[motivo] || 0) + h;
        });
    };

    concluidas.forEach((os) => add(os.historico_pausas));

    const now = Date.now();
    (ativas || []).forEach((os) => {
        add(os.historico_pausas);
        if (!os.is_pausado || !os.data_pausa) return;
        const t = new Date(os.data_pausa).getTime();
        if (Number.isNaN(t)) return;
        const motivo = os.motivo_pausa || 'Não informado';
        if (ehPausaFimExpediente(motivo)) return;
        motivoHoras[motivo] = (motivoHoras[motivo] || 0) + Math.max(0, (now - t) / 3600000);
    });

    const data = Object.entries(motivoHoras)
        .filter(([, h]) => h >= 0.05)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([name, h]) => ({ name, value: Number(h.toFixed(2)) }));

    const total = data.reduce((s, d) => s + d.value, 0);
    const ativo = activeIdx != null ? data[activeIdx] : null;

    return (
        <ChartCard title="Tempo morto por motivo" subtitle="Distribuição das horas paradas no período" badge="paradas">
            {data.length ? (
                <div className="h-full flex flex-col sm:flex-row items-center gap-4">
                    <div className="relative w-full sm:w-[190px] h-[190px] shrink-0">
                        <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                                <Pie
                                    data={data}
                                    dataKey="value"
                                    nameKey="name"
                                    cx="50%"
                                    cy="50%"
                                    innerRadius={54}
                                    outerRadius={80}
                                    paddingAngle={3}
                                    stroke="none"
                                    onMouseEnter={(_, idx) => setActiveIdx(idx)}
                                    onMouseLeave={() => setActiveIdx(null)}
                                >
                                    {data.map((entry, idx) => (
                                        <Cell
                                            key={entry.name}
                                            fill={COLORS[idx % COLORS.length]}
                                            opacity={activeIdx == null || activeIdx === idx ? 1 : 0.35}
                                            style={{ transition: 'opacity 150ms ease', cursor: 'pointer' }}
                                        />
                                    ))}
                                </Pie>
                                <Tooltip
                                    content={
                                        <BiTooltip
                                            valueFormatter={(val) => fmtH(val)}
                                            footerFormatter={(row) => (row && total > 0 ? `${Math.round((row.value / total) * 100)}% do tempo parado` : null)}
                                        />
                                    }
                                />
                            </PieChart>
                        </ResponsiveContainer>
                        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                            <span className="font-['Space_Grotesk'] text-lg font-bold text-[#C85558] leading-none">
                                {fmtH(ativo ? ativo.value : total)}
                            </span>
                            <span className="text-[10px] uppercase tracking-wider text-[#7B808F] mt-1">
                                {ativo ? `${Math.round((ativo.value / total) * 100)}%` : 'paradas'}
                            </span>
                        </div>
                    </div>

                    <div className="flex-1 w-full space-y-1.5 overflow-y-auto max-h-[210px] pr-1 custom-scrollbar">
                        {data.map((item, idx) => {
                            const pct = total > 0 ? Math.round((item.value / total) * 100) : 0;
                            const isHover = activeIdx === idx;
                            return (
                                <div
                                    key={item.name}
                                    onMouseEnter={() => setActiveIdx(idx)}
                                    onMouseLeave={() => setActiveIdx(null)}
                                    className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[7px] transition-colors cursor-pointer ${
                                        isHover ? 'bg-[#D97D3D]/[0.08]' : 'hover:bg-[#D97D3D]/[0.05]'
                                    }`}
                                >
                                    <div className="flex items-center gap-2 min-w-0">
                                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: COLORS[idx % COLORS.length] }} />
                                        <span className="text-xs font-medium text-[#E7E9ED] truncate" title={item.name}>{item.name}</span>
                                    </div>
                                    <div className="flex items-baseline gap-2 shrink-0 font-mono">
                                        <span className="text-xs font-semibold text-[#E7E9ED]">{fmtH(item.value)}</span>
                                        <span className="text-[10px] text-[#7B808F] w-8 text-right">{pct}%</span>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            ) : (
                <ChartEmpty>Nenhuma pausa neste recorte.</ChartEmpty>
            )}
        </ChartCard>
    );
}
