import React, { useId } from 'react';
import {
    ResponsiveContainer,
    ComposedChart,
    Bar,
    Line,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
} from 'recharts';
import ChartCard, { ChartEmpty } from './ChartCard';
import BiTooltip from './BiTooltip';

const fmtH = (v) => `${(Number(v) || 0).toFixed(1).replace('.', ',')}h`;

/**
 * Combo Chart estilo Power BI:
 * - Barras verdes: Horas-máquina concluídas por dia
 * - Linha âmbar (eixo direito): Eficiência % do dia
 */
export default function ProducaoEvolucaoChart({ series = [] }) {
    const gradId = useId();
    const temEficiencia = series.some((s) => s.eficiencia != null);

    return (
        <ChartCard
            title="Ritmo de produção & Eficiência"
            subtitle="Horas-máquina concluídas por dia (barras) e eficiência % (linha)"
            badge="combo"
        >
            {series.length ? (
                <div className="w-full h-[230px] sm:h-full">
                <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={series} margin={{ top: 10, right: temEficiencia ? 6 : 12, left: -14, bottom: 2 }}>
                        <defs>
                            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#4A9D74" stopOpacity={0.95} />
                                <stop offset="100%" stopColor="#4A9D74" stopOpacity={0.25} />
                            </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(123,128,143,0.18)" vertical={false} />
                        <XAxis
                            dataKey="label"
                            tick={{ fill: '#7B808F', fontSize: 10.5, fontFamily: 'IBM Plex Mono, monospace' }}
                            axisLine={{ stroke: 'rgba(123,128,143,0.25)' }}
                            tickLine={false}
                        />
                        <YAxis
                            yAxisId="left"
                            tick={{ fill: '#7B808F', fontSize: 10.5, fontFamily: 'IBM Plex Mono, monospace' }}
                            axisLine={false}
                            tickLine={false}
                            tickFormatter={(v) => `${v}h`}
                        />
                        {temEficiencia && (
                            <YAxis
                                yAxisId="right"
                                orientation="right"
                                tick={{ fill: '#D97D3D', fontSize: 10, fontFamily: 'IBM Plex Mono, monospace' }}
                                axisLine={false}
                                tickLine={false}
                                tickFormatter={(v) => `${v}%`}
                                domain={[0, (max) => Math.max(120, Math.ceil((max || 100) / 20) * 20)]}
                                width={38}
                            />
                        )}
                        <Tooltip
                            cursor={{ fill: 'rgba(217,125,61,0.07)', radius: 6 }}
                            content={
                                <BiTooltip
                                    labelPrefix="Dia "
                                    valueFormatter={(val, name) => (name === 'Eficiência' ? `${Math.round(val)}%` : fmtH(val))}
                                    footerFormatter={(row) => (row ? `${row.os} O.S. · ${row.pecas} peça${row.pecas === 1 ? '' : 's'}` : null)}
                                />
                            }
                        />
                        <Bar
                            yAxisId="left"
                            dataKey="horas"
                            name="Horas-máquina"
                            fill={`url(#${gradId})`}
                            radius={[6, 6, 0, 0]}
                            maxBarSize={34}
                        />
                        {temEficiencia && (
                            <Line
                                yAxisId="right"
                                type="monotone"
                                dataKey="eficiencia"
                                name="Eficiência"
                                stroke="#D97D3D"
                                strokeWidth={2.5}
                                dot={{ r: 3.5, fill: '#D97D3D', strokeWidth: 1.5, stroke: '#181B22' }}
                                activeDot={{ r: 6, fill: '#D97D3D', stroke: '#fff', strokeWidth: 2 }}
                                connectNulls
                            />
                        )}
                    </ComposedChart>
                </ResponsiveContainer>
                </div>
            ) : (
                <ChartEmpty>Sem produção concluída no período selecionado.</ChartEmpty>
            )}
        </ChartCard>
    );
}
