import React, { useMemo } from 'react';
import { Bar } from 'react-chartjs-2';
import { isSameMonth, isSameWeek, isToday, parseISO } from 'date-fns';
import { useAppStore } from '../../store/useAppStore';
import { barOpts, CHART, hGradient } from '../../utils/chartTheme';
import ChartCard, { ChartEmpty } from './ChartCard';

const valueLabelPlugin = {
    id: 'insumosBarValueLabel',
    afterDatasetsDraw(chart) {
        const { ctx, data } = chart;
        const meta = chart.getDatasetMeta(0);
        if (!meta?.data?.length) return;
        ctx.save();
        ctx.font = "600 11px 'IBM Plex Mono', ui-monospace, monospace";
        ctx.fillStyle = CHART.muted;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        meta.data.forEach((bar, i) => {
            const val = Number(data.datasets[0]?.data?.[i] ?? 0);
            if (!Number.isFinite(val) || val <= 0) return;
            const txt = `${val.toFixed(1).replace('.', ',')}h`;
            ctx.fillText(txt, bar.x + 8, bar.y);
        });
        ctx.restore();
    },
};

export default function InsumosLifeChart({ periodo, setorFilter = 'TODOS', compact = false }) {
    const historicoConsumiveis = useAppStore((s) => s.historicoConsumiveis);
    const maquinas = useAppStore((s) => s.maquinas);
    const estoque = useAppStore((s) => s.estoque);

    const idsMaquinasSetor = useMemo(() => {
        if (!setorFilter || setorFilter === 'TODOS' || setorFilter === 'TUDO') return null;
        return new Set(
            (maquinas || [])
                .filter((m) => (m.setor || m.tipo || 'CNC') === setorFilter)
                .map((m) => m.id),
        );
    }, [maquinas, setorFilter]);

    const nomePorItemId = useMemo(() => {
        const map = new Map();
        (estoque || []).forEach((i) => map.set(i.id, i.nome));
        return map;
    }, [estoque]);

    const logsConcluidos = useMemo(() => {
        const base = (historicoConsumiveis || []).filter((log) => {
            if (!log.dataFim) return false;
            if (idsMaquinasSetor) {
                const maqId = log.maquinaId || log.maquina_id;
                if (!maqId || !idsMaquinasSetor.has(maqId)) return false;
            }
            return true;
        });
        if (!periodo) return base;
        const now = new Date();
        return base.filter((log) => {
            const dt = parseISO(log.dataFim);
            if (Number.isNaN(dt.getTime())) return false;
            if (periodo === 'mes') return isSameMonth(dt, now);
            if (periodo === 'semana') return isSameWeek(dt, now);
            if (periodo === 'hoje') return isToday(dt);
            if (/^\d{4}-\d{2}$/.test(periodo)) {
                const [y, m] = periodo.split('-').map(Number);
                return isSameMonth(dt, new Date(y, m - 1, 1));
            }
            return true;
        });
    }, [historicoConsumiveis, periodo, idsMaquinasSetor]);

    const sorted = useMemo(() => {
        const lifeByKey = {};
        logsConcluidos.forEach((log) => {
            const horas = Number(log.horasProduzidasSimuladas ?? log.horas_produzidas ?? 0);
            if (!(horas > 0)) return;
            const itemId = log.estoqueItemId || log.estoque_item_id || null;
            const labelAtual = (itemId && nomePorItemId.get(itemId)) || log.itemNome || log.item_nome || 'Insumo';
            const key = itemId || labelAtual.trim().toLowerCase();
            if (!lifeByKey[key]) {
                lifeByKey[key] = { nome: labelAtual, acumulado: 0, count: 0 };
            }
            lifeByKey[key].acumulado += horas;
            lifeByKey[key].count += 1;
        });

        return Object.values(lifeByKey)
            .map((obj) => ({ nome: obj.nome, avg: obj.count ? obj.acumulado / obj.count : 0, ciclos: obj.count }))
            .sort((a, b) => b.avg - a.avg)
            .slice(0, 6);
    }, [logsConcluidos, nomePorItemId]);

    const maxVal = useMemo(() => {
        const m = sorted.reduce((acc, i) => Math.max(acc, i.avg), 0);
        return m > 0 ? Math.ceil(m * 1.22) : undefined;
    }, [sorted]);

    const data = {
        labels: sorted.map((i) => (i.nome.length > 26 ? `${i.nome.slice(0, 25)}…` : i.nome)),
        datasets: [{
            data: sorted.map((i) => Math.round(i.avg * 10) / 10),
            backgroundColor: (c) => hGradient(c, 'rgba(217,125,61,0.78)', '#D97D3D'),
            hoverBackgroundColor: '#D97D3D',
            borderRadius: 6,
            borderSkipped: false,
            maxBarThickness: 24,
            barPercentage: 0.65,
            categoryPercentage: 0.72,
        }],
    };

    const baseOpts = barOpts({ horizontal: true, tickX: (v) => `${v}h` });
    const options = {
        ...baseOpts,
        layout: { padding: { top: 4, right: 48, bottom: 2, left: 2 } },
        plugins: {
            legend: { display: false },
            tooltip: {
                callbacks: {
                    title: (items) => sorted[items[0]?.dataIndex]?.nome || '',
                    label: (c) => {
                        const meta = sorted[c.dataIndex];
                        return ` ${c.parsed.x.toFixed(1).replace('.', ',')}h médias em corte (${meta?.ciclos || 1} ciclo${(meta?.ciclos || 1) > 1 ? 's' : ''})`;
                    },
                },
            },
        },
        scales: {
            x: {
                ...baseOpts.scales.x,
                suggestedMax: maxVal,
                grid: { color: CHART.grid, drawTicks: false },
            },
            y: {
                ...baseOpts.scales.y,
                ticks: {
                    ...baseOpts.scales.y.ticks,
                    color: CHART.muted,
                    font: { size: 11, weight: '500' },
                    padding: 8,
                },
            },
        },
    };

    return (
        <ChartCard
            title="Rendimento por insumo"
            subtitle="Média de horas reais em corte antes da troca"
            badge="insumos"
            compact={compact}
        >
            {sorted.length ? (
                <Bar options={options} data={data} plugins={[valueLabelPlugin]} />
            ) : (
                <ChartEmpty>Nenhum ciclo encerrado com horas de corte neste filtro.</ChartEmpty>
            )}
        </ChartCard>
    );
}
