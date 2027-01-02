import React from 'react';
import {
    ResponsiveContainer,
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Legend,
} from 'recharts';
import ChartCard, { ChartEmpty } from './ChartCard';
import BiTooltip from './BiTooltip';

const fmtH = (v) => `${(Number(v) || 0).toFixed(1).replace('.', ',')}h`;

/**
 * Colunas agrupadas estilo Power BI: Previsto × Real por dia.
 * Funciona bem tanto com 1 dia quanto com 14+ dias no período.
 */
export default function CamVsRealChart({ series = [] }) {
    const pontos = (series || []).filter((r) => (Number(r.previsto) || 0) > 0 || (Number(r.horas) || 0) > 0);

    return (
        <ChartCard
            title="Previsto × Real"
            subtitle="Horas previstas vs horas reais de máquina agrupadas por dia"
            badge="por dia"
        >
            {pontos.length ? (
                <div className="w-full h-[230px] sm:h-full">
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={pontos} margin={{ top: 8, right: 12, left: -14, bottom: 2 }} barGap={4}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(123,128,143,0.18)" vertical={false} />
                        <XAxis
                            dataKey="label"
                            tick={{ fill: '#7B808F', fontSize: 10.5, fontFamily: 'IBM Plex Mono, monospace' }}
                            axisLine={{ stroke: 'rgba(123,128,143,0.25)' }}
                            tickLine={false}
                        />
                        <YAxis
                            tick={{ fill: '#7B808F', fontSize: 10.5, fontFamily: 'IBM Plex Mono, monospace' }}
                            axisLine={false}
                            tickLine={false}
                            tickFormatter={(v) => `${v}h`}
                        />
                        <Tooltip
                            cursor={{ fill: 'rgba(217,125,61,0.07)' }}
                            content={
                                <BiTooltip
                                    labelPrefix="Dia "
                                    valueFormatter={(val) => fmtH(val)}
                                    footerFormatter={(row) => {
                                        if (!row) return null;
                                        const ef = row.eficiencia != null ? `Eficiência ${Math.round(row.eficiencia)}%` : 'Sem eficiência calculável';
                                        return `${ef} · ${row.os} O.S.`;
                                    }}
                                />
                            }
                        />
                        <Legend
                            verticalAlign="top"
                            align="right"
                            iconType="circle"
                            iconSize={8}
                            wrapperStyle={{ fontSize: '11px', paddingBottom: '8px' }}
                        />
                        <Bar
                            dataKey="previsto"
                            name="Previsto"
                            fill="#7B808F"
                            radius={[5, 5, 0, 0]}
                            maxBarSize={26}
                        />
                        <Bar
                            dataKey="horas"
                            name="Real"
                            fill="#D97D3D"
                            radius={[5, 5, 0, 0]}
                            maxBarSize={26}
                        />
                    </BarChart>
                </ResponsiveContainer>
                </div>
            ) : (
                <ChartEmpty>Sem O.S. concluída com horas no período.</ChartEmpty>
            )}
        </ChartCard>
    );
}
