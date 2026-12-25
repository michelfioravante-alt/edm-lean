import React from 'react';
import { Bar } from 'react-chartjs-2';
import { barOpts, hGradient } from '../../utils/chartTheme';
import ChartCard, { ChartEmpty } from './ChartCard';

/**
 * Composição real do Lead Time médio por etapa (em horas):
 * Espera em fila · Set-up · Corte · Inspeção · Pausas.
 */
export default function LeadTimeChart({ composicao }) {
    if (!composicao) {
        return (
            <ChartCard title="Composição do lead time" subtitle="Onde o tempo médio da O.S. é gasto (da criação à conclusão)" badge="etapas">
                <ChartEmpty>Nenhuma O.S. concluída com cronometragem neste recorte.</ChartEmpty>
            </ChartCard>
        );
    }

    const itens = [
        { label: 'Espera em fila', val: composicao.fila, c1: 'rgba(139,144,160,0.9)', c2: 'rgba(139,144,160,0.22)' },
        { label: 'Set-up', val: composicao.setup, c1: 'rgba(201,154,74,0.95)', c2: 'rgba(201,154,74,0.22)' },
        { label: 'Corte / máquina', val: composicao.corte, c1: 'rgba(217,125,61,0.95)', c2: 'rgba(217,125,61,0.22)' },
        { label: 'Inspeção', val: composicao.inspecao, c1: 'rgba(74,157,116,0.95)', c2: 'rgba(74,157,116,0.22)' },
        { label: 'Pausas', val: composicao.pausa, c1: 'rgba(200,85,88,0.95)', c2: 'rgba(200,85,88,0.22)' },
    ];
    const total = itens.reduce((s, i) => s + i.val, 0);

    const data = {
        labels: itens.map((i) => i.label),
        datasets: [{
            data: itens.map((i) => i.val),
            backgroundColor: (ctx) => {
                const it = itens[ctx.dataIndex];
                return it ? hGradient(ctx, it.c1, it.c2) : 'rgba(217,125,61,0.85)';
            },
            barPercentage: 0.56,
        }],
    };
    const options = {
        ...barOpts({ horizontal: true, tickY: (v) => `${v}h` }),
        plugins: {
            legend: { display: false },
            tooltip: {
                callbacks: {
                    label: (c) => {
                        const v = c.parsed.x || 0;
                        const pct = total > 0 ? ((v / total) * 100).toFixed(0) : 0;
                        return ` ${v.toFixed(1)} h médias (${pct}%)`;
                    },
                },
            },
        },
    };

    return (
        <ChartCard
            title="Composição do lead time"
            subtitle={`Média de ${composicao.amostras} O.S. — onde o tempo está indo`}
            badge="etapas"
        >
            <Bar options={options} data={data} />
        </ChartCard>
    );
}
