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
import { horasKanban } from '../../constants/osWorkflow';
import ChartCard, { ChartEmpty } from './ChartCard';
import BiTooltip from './BiTooltip';

const fmtH = (v) => `${(Number(v) || 0).toFixed(1).replace('.', ',')}h`;

/**
 * Colunas empilhadas estilo Power BI por operador: Usinagem + Set-up.
 */
export default function ProducaoPorOperadorChart({ concluidas = [] }) {
    const mapa = {};

    concluidas.forEach((os) => {
        const op = os.operador_atual || os.operador || 'Não informado';
        const h = horasKanban(os);
        if (!mapa[op]) {
            mapa[op] = {
                nome: op.replace(/\s*\[DEMO\]/i, ''),
                usinagem: 0,
                setup: 0,
                os: 0,
                pecas: 0,
            };
        }
        mapa[op].usinagem += h.corteReal;
        mapa[op].setup += h.setupReal;
        mapa[op].os += 1;
        mapa[op].pecas += Math.max(1, Number(os.quantidade) || 1);
    });

    const data = Object.values(mapa)
        .map((r) => ({
            ...r,
            usinagem: Number(r.usinagem.toFixed(2)),
            setup: Number(r.setup.toFixed(2)),
            total: r.usinagem + r.setup,
        }))
        .filter((r) => r.total >= 0.05)
        .sort((a, b) => b.total - a.total)
        .slice(0, 6);

    return (
        <ChartCard
            title="Produção por operador"
            subtitle="Horas de usinagem e set-up nas O.S. concluídas"
            badge="equipe"
        >
            {data.length ? (
                <div className="w-full h-[230px] sm:h-full">
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data} margin={{ top: 8, right: 12, left: -14, bottom: 2 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(123,128,143,0.18)" vertical={false} />
                        <XAxis
                            dataKey="nome"
                            tick={{ fill: '#7B808F', fontSize: 10.5 }}
                            axisLine={{ stroke: 'rgba(123,128,143,0.25)' }}
                            tickLine={false}
                            interval={0}
                            tickFormatter={(v) => (v.length > 14 ? `${v.slice(0, 13)}…` : v)}
                        />
                        <YAxis
                            tick={{ fill: '#7B808F', fontSize: 10.5, fontFamily: 'IBM Plex Mono, monospace' }}
                            axisLine={false}
                            tickLine={false}
                            tickFormatter={(v) => `${v}h`}
                        />
                        <Tooltip
                            cursor={{ fill: 'rgba(74,157,116,0.08)' }}
                            content={
                                <BiTooltip
                                    valueFormatter={(val) => fmtH(val)}
                                    footerFormatter={(row) => (row ? `${row.os} O.S. · ${row.pecas} peça${row.pecas === 1 ? '' : 's'}` : null)}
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
                        <Bar dataKey="usinagem" name="Usinagem" stackId="op" fill="#4A9D74" maxBarSize={36} />
                        <Bar dataKey="setup" name="Set-up" stackId="op" fill="#C99A4A" radius={[5, 5, 0, 0]} maxBarSize={36} />
                    </BarChart>
                </ResponsiveContainer>
                </div>
            ) : (
                <ChartEmpty>Sem operador registrado neste recorte.</ChartEmpty>
            )}
        </ChartCard>
    );
}
