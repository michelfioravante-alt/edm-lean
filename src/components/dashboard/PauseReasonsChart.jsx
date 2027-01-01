import React from 'react';
import { Bar } from 'react-chartjs-2';
import { barOpts, hGradient } from '../../utils/chartTheme';
import { ehPausaFimExpediente } from '../../utils/dashboardMetrics';
import ChartCard, { ChartEmpty } from './ChartCard';

export default function PauseReasonsChart({ concluidas = [], ativas = [] }) {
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
        // Inclui pausas já encerradas de O.S. ainda ativas (alinha com KPI Custo de pausas)
        add(os.historico_pausas);
        if (!os.is_pausado || !os.data_pausa) return;
        const t = new Date(os.data_pausa).getTime();
        if (Number.isNaN(t)) return;
        const motivo = os.motivo_pausa || 'Não informado';
        if (ehPausaFimExpediente(motivo)) return;
        motivoHoras[motivo] = (motivoHoras[motivo] || 0) + Math.max(0, (now - t) / 3600000);
    });

    const sorted = Object.entries(motivoHoras).filter(([, h]) => h > 0).sort((a, b) => b[1] - a[1]).slice(0, 7);

    const data = {
        labels: sorted.map(([m]) => m),
        datasets: [{
            data: sorted.map(([, h]) => h),
            backgroundColor: (c) => hGradient(c, 'rgba(201,154,74,0.95)', 'rgba(201,154,74,0.18)'),
            barPercentage: 0.5,
        }],
    };
    const options = {
        ...barOpts({ horizontal: true, tickY: (v) => `${v}h` }),
        plugins: {
            legend: { display: false },
            tooltip: { callbacks: { label: (c) => ` ${c.parsed.x.toFixed(1)} h paradas` } },
        },
    };

    return (
        <ChartCard title="Tempo morto" subtitle="Horas de pausa por motivo (alinhado ao filtro)" badge="parada">
            {sorted.length ? <Bar options={options} data={data} /> : <ChartEmpty>Nenhuma pausa neste recorte.</ChartEmpty>}
        </ChartCard>
    );
}
