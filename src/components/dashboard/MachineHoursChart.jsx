import React from 'react';
import { Bar } from 'react-chartjs-2';
import { horasKanban } from '../../constants/osWorkflow';
import { barOpts, hGradient } from '../../utils/chartTheme';
import { useAppStore } from '../../store/useAppStore';
import ChartCard, { ChartEmpty } from './ChartCard';

function diasUteisNoPeriodo(periodo) {
    if (periodo === 'hoje') return 1;
    if (periodo === 'semana') return 5;
    if (periodo === 'mes') {
        const now = new Date();
        // Dias corridos no mês até hoje (proporcional a dias úteis ~5/7, mínimo 1)
        return Math.max(1, Math.round(now.getDate() * (5 / 7)));
    }
    if (/^\d{4}-\d{2}$/.test(String(periodo || ''))) return 22;
    return 22;
}

function horasTurnosPorDia(turnos) {
    const lista = Array.isArray(turnos) ? turnos : [];
    let total = 0;
    for (const t of lista) {
        if (!t?.inicio || !t?.fim) continue;
        const [sh, sm] = String(t.inicio).split(':').map(Number);
        const [eh, em] = String(t.fim).split(':').map(Number);
        if (!Number.isFinite(sh) || !Number.isFinite(eh)) continue;
        let diff = (eh + (em || 0) / 60) - (sh + (sm || 0) / 60);
        if (diff <= 0) diff += 24;
        total += diff;
    }
    return total > 0 ? Math.min(24, Math.round(total * 10) / 10) : 8;
}

export default function MachineHoursChart({ concluidas = [], periodo = 'mes' }) {
    const maquinas = useAppStore((s) => s.maquinas);
    const turnos = useAppStore((s) => s.configuracoesGlobais?.turnos);
    const horasTurnoDia = horasTurnosPorDia(turnos);
    const maqPorNome = new Map((maquinas || []).map((m) => [m.nome, m]));
    const dias = diasUteisNoPeriodo(periodo);

    const ranking = {};
    concluidas.forEach((os) => {
        const name = os.maquina_nome;
        if (!name) return;
        const h = horasKanban(os);
        ranking[name] = (ranking[name] || 0) + h.setupReal + h.corteReal;
    });
    const sorted = Object.entries(ranking).sort((a, b) => b[1] - a[1]).slice(0, 6);

    const data = {
        labels: sorted.map(([n]) => n.replace(/\s*\(.*\)/, '')),
        datasets: [{
            data: sorted.map(([, v]) => v),
            backgroundColor: (c) => hGradient(c, 'rgba(217,125,61,0.95)', 'rgba(217,125,61,0.2)'),
            barPercentage: 0.55,
        }],
    };
    const options = {
        ...barOpts({ horizontal: true, tickY: (v) => `${v}h` }),
        plugins: {
            legend: { display: false },
            tooltip: {
                callbacks: {
                    label: (c) => ` ${c.parsed.x.toFixed(1)} h de setup + corte`,
                    afterLabel: (c) => {
                        const nomeReal = sorted[c.dataIndex]?.[0];
                        const maq = maqPorNome.get(nomeReal);
                        const capCustom = Number(maq?.horas_disponiveis_dia);
                        const capDia = Number.isFinite(capCustom) && capCustom > 0 && capCustom !== 8
                            ? capCustom
                            : horasTurnoDia;
                        const capTotal = capDia * dias;
                        const pct = capTotal > 0 ? Math.min(999, Math.round((c.parsed.x / capTotal) * 100)) : 0;
                        return `Ocupação est.: ${pct}% (${capTotal.toFixed(0)}h disp. · ${capDia}h/dia${maq?.roda_noturno ? ' · noturno' : ''})`;
                    },
                },
            },
        },
    };

    return (
        <ChartCard title="Carga e ocupação por máquina" subtitle="Horas reais de setup + corte e % da capacidade" badge="top 6">
            {sorted.length ? <Bar options={options} data={data} /> : <ChartEmpty>Sem horas de máquina neste recorte.</ChartEmpty>}
        </ChartCard>
    );
}
