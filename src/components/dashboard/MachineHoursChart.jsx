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
import { horasPausaOs } from '../../utils/dashboardMetrics';
import ChartCard, { ChartEmpty } from './ChartCard';
import BiTooltip from './BiTooltip';

const fmtH = (v) => `${(Number(v) || 0).toFixed(1).replace('.', ',')}h`;

/**
 * Colunas empilhadas estilo Power BI por máquina:
 * Usinagem (âmbar) + Set-up (dourado) + Pausas (vermelho).
 * Mostra de relance qual máquina produz e qual trava.
 */
export default function MachineHoursChart({ concluidas = [] }) {
    const mapa = {};

    concluidas.forEach((os) => {
        const name = os.maquina_nome;
        if (!name) return;
        const h = horasKanban(os);
        const pausa = horasPausaOs(os);
        if (!mapa[name]) {
            mapa[name] = {
                nome: name.replace(/\s*\(.*\)/, '').replace(/\s*\[DEMO\]/i, ''),
                nomeFull: name,
                usinagem: 0,
                setup: 0,
                pausas: 0,
                os: 0,
                pecas: 0,
            };
        }
        mapa[name].usinagem += h.corteReal;
        mapa[name].setup += h.setupReal;
        mapa[name].pausas += pausa;
        mapa[name].os += 1;
        mapa[name].pecas += Math.max(1, Number(os.quantidade) || 1);
    });

    const data = Object.values(mapa)
        .map((r) => ({
            ...r,
            usinagem: Number(r.usinagem.toFixed(2)),
            setup: Number(r.setup.toFixed(2)),
            pausas: Number(r.pausas.toFixed(2)),
            total: r.usinagem + r.setup + r.pausas,
        }))
        .filter((r) => r.total >= 0.05)
        .sort((a, b) => b.total - a.total)
        .slice(0, 6);

    return (
        <ChartCard
            title="Uso por máquina (Usinagem · Set-up · Pausas)"
            subtitle="Colunas empilhadas mostrando onde cada máquina gastou o tempo"
            badge="top 6"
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
                            cursor={{ fill: 'rgba(217,125,61,0.07)' }}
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
                        <Bar dataKey="usinagem" name="Usinagem" stackId="a" fill="#D97D3D" maxBarSize={38} />
                        <Bar dataKey="setup" name="Set-up" stackId="a" fill="#C99A4A" maxBarSize={38} />
                        <Bar dataKey="pausas" name="Pausas" stackId="a" fill="#C85558" radius={[5, 5, 0, 0]} maxBarSize={38} />
                    </BarChart>
                </ResponsiveContainer>
                </div>
            ) : (
                <ChartEmpty>Sem horas de máquina neste recorte.</ChartEmpty>
            )}
        </ChartCard>
    );
}
