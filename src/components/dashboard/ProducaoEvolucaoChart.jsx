import React from 'react';
import { Bar } from 'react-chartjs-2';
import { barOpts, vGradient } from '../../utils/chartTheme';
import ChartCard, { ChartEmpty } from './ChartCard';

export default function ProducaoEvolucaoChart({ series = [] }) {
    const data = {
        labels: series.map((s) => s.label),
        datasets: [
            {
                label: 'Horas máquina',
                data: series.map((s) => s.horas),
                backgroundColor: (c) => vGradient(c, 'rgba(74,157,116,0.95)', 'rgba(74,157,116,0.22)'),
                barPercentage: 0.55,
            },
        ],
    };

    const options = {
        ...barOpts({ legend: false, tickY: (v) => `${v}h` }),
        plugins: {
            legend: { display: false },
            tooltip: {
                callbacks: {
                    label: (c) => ` ${(c.parsed.y || 0).toFixed(1)} h de setup + corte`,
                    afterLabel: (c) => {
                        const row = series[c.dataIndex];
                        return row ? `${row.os} O.S. · ${row.pecas} peça(s)` : '';
                    },
                },
            },
        },
    };

    return (
        <ChartCard title="Evolução de produção" subtitle="Horas produtivas concluídas por dia no período" badge="ritmo">
            {series.length ? (
                <Bar data={data} options={options} />
            ) : (
                <ChartEmpty>Sem produção concluída no período selecionado.</ChartEmpty>
            )}
        </ChartCard>
    );
}
