import React, { useMemo } from 'react';
import { Bar } from 'react-chartjs-2';
import { isSameMonth, isSameWeek, isToday, parseISO } from 'date-fns';
import { useAppStore } from '../../store/useAppStore';
import { barOpts, hGradient } from '../../utils/chartTheme';
import ChartCard, { ChartEmpty } from './ChartCard';

function dentroDoPeriodo(iso, periodo) {
    if (!periodo || !iso) return true;
    const dt = parseISO(iso);
    if (Number.isNaN(dt.getTime())) return false;
    const now = new Date();
    if (periodo === 'mes') return isSameMonth(dt, now);
    if (periodo === 'semana') return isSameWeek(dt, now);
    if (periodo === 'hoje') return isToday(dt);
    if (/^\d{4}-\d{2}$/.test(periodo)) {
        const [y, m] = periodo.split('-').map(Number);
        return isSameMonth(dt, new Date(y, m - 1, 1));
    }
    return true;
}

export default function QuebrasFerramentaChart({ periodo, setorFilter = 'TODOS' }) {
    const historicoQuebrasEstoque = useAppStore((s) => s.historicoQuebrasEstoque);
    const historicoFerramental = useAppStore((s) => s.historicoFerramental);
    const ferramental = useAppStore((s) => s.ferramental);
    const maquinas = useAppStore((s) => s.maquinas);

    const nomesMaqSetor = useMemo(() => {
        if (!setorFilter || setorFilter === 'TODOS') return null;
        return new Set((maquinas || []).filter((m) => (m.setor || m.tipo || 'CNC') === setorFilter).map((m) => m.nome));
    }, [maquinas, setorFilter]);

    const sorted = useMemo(() => {
        const counts = {};
        const nomeFerr = new Map((ferramental || []).map((f) => [f.id, f.nome]));

        (historicoQuebrasEstoque || []).forEach((q) => {
            if (!dentroDoPeriodo(q.created_at, periodo)) return;
            if (nomesMaqSetor && q.maquinaNome && !nomesMaqSetor.has(q.maquinaNome)) return;
            const label = q.itemNome || q.item_nome || 'Ferramenta';
            counts[label] = (counts[label] || 0) + 1;
        });

        (historicoFerramental || []).forEach((h) => {
            if (h.evento !== 'quebra') return;
            // Evita contagem dupla quando a quebra veio do Kanban (já registrada em historico_quebras_estoque)
            if (h.quebra_estoque_id) return;
            if (!dentroDoPeriodo(h.created_at, periodo)) return;
            if (nomesMaqSetor && h.maquina_nome && !nomesMaqSetor.has(h.maquina_nome)) return;
            const label = h.ferramental_nome || nomeFerr.get(h.ferramental_id) || 'Ferramental';
            counts[label] = (counts[label] || 0) + 1;
        });

        return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 6);
    }, [historicoQuebrasEstoque, historicoFerramental, ferramental, periodo, nomesMaqSetor]);

    const emAlertaCount = useMemo(
        () => (ferramental || []).filter((f) => (
            f.status !== 'quebrado'
            && Number(f.vida_util_horas || 0) > 0
            && Number(f.alerta_horas || 0) > 0
            && (Number(f.vida_util_horas) - Number(f.horas_usadas || 0)) <= Number(f.alerta_horas)
        )).length,
        [ferramental],
    );

    const data = {
        labels: sorted.map(([n]) => (n.length > 22 ? `${n.slice(0, 21)}…` : n)),
        datasets: [{
            data: sorted.map(([, c]) => c),
            backgroundColor: (c) => hGradient(c, 'rgba(200,85,88,0.95)', 'rgba(200,85,88,0.2)'),
            barPercentage: 0.5,
        }],
    };
    const options = {
        ...barOpts({ horizontal: true, tickY: (v) => (Number.isInteger(v) ? v : '') }),
        plugins: {
            legend: { display: false },
            tooltip: {
                callbacks: {
                    title: (items) => sorted[items[0]?.dataIndex]?.[0] || '',
                    label: (c) => ` ${c.parsed.x} quebra(s)`,
                },
            },
        },
    };

    return (
        <ChartCard
            title="Quebras de ferramenta"
            subtitle={emAlertaCount > 0 ? `Kanban + Ferramental · ${emAlertaCount} ferramenta(s) em alerta de vida útil` : 'Ocorrências registradas no Kanban e Ferramental'}
            badge="ferramental"
        >
            {sorted.length ? <Bar options={options} data={data} /> : <ChartEmpty>Nenhuma quebra de ferramenta neste recorte.</ChartEmpty>}
        </ChartCard>
    );
}
