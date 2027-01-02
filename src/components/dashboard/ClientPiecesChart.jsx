import React, { useState } from 'react';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from 'recharts';
import ChartCard, { ChartEmpty } from './ChartCard';
import BiTooltip from './BiTooltip';

const COLORS = ['#D97D3D', '#4A9D74', '#5B8DEF', '#C99A4A', '#9B7EDE', '#C85558'];

/**
 * Donut interativo estilo Power BI: Participação por cliente (peças concluídas).
 */
export default function ClientPiecesChart({ concluidas = [] }) {
    const [activeIdx, setActiveIdx] = useState(null);
    const mapa = {};

    concluidas.forEach((os) => {
        const cliente = os.cliente?.trim() || 'Não informado';
        const qtd = Math.max(1, Number(os.quantidade) || 1);
        if (!mapa[cliente]) mapa[cliente] = { name: cliente.replace(/\s*\[DEMO\]/i, ''), full: cliente, value: 0, os: 0 };
        mapa[cliente].value += qtd;
        mapa[cliente].os += 1;
    });

    const data = Object.values(mapa)
        .sort((a, b) => b.value - a.value)
        .slice(0, 6);

    const total = data.reduce((s, d) => s + d.value, 0);
    const ativo = activeIdx != null ? data[activeIdx] : null;

    return (
        <ChartCard title="Volume por cliente" subtitle="Participação nas peças concluídas no período" badge="carteira">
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
                                            valueFormatter={(val) => `${val} peça${val === 1 ? '' : 's'}`}
                                            footerFormatter={(row) => (row && total > 0 ? `${Math.round((row.value / total) * 100)}% · ${row.os} O.S.` : null)}
                                        />
                                    }
                                />
                            </PieChart>
                        </ResponsiveContainer>
                        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                            <span className="font-['Space_Grotesk'] text-xl font-bold text-[#E7E9ED] leading-none">
                                {ativo ? ativo.value : total}
                            </span>
                            <span className="text-[10px] uppercase tracking-wider text-[#7B808F] mt-1">
                                {ativo ? `${Math.round((ativo.value / total) * 100)}%` : 'peças'}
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
                                        <span className="text-xs font-medium text-[#E7E9ED] truncate" title={item.full}>{item.name}</span>
                                    </div>
                                    <div className="flex items-baseline gap-2 shrink-0 font-mono">
                                        <span className="text-xs font-semibold text-[#E7E9ED]">{item.value}</span>
                                        <span className="text-[10px] text-[#7B808F] w-8 text-right">{pct}%</span>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            ) : (
                <ChartEmpty>Nenhuma peça concluída neste recorte.</ChartEmpty>
            )}
        </ChartCard>
    );
}
