import React, { useMemo } from 'react';
import { parseISO } from 'date-fns';
import { useAppStore } from '../../store/useAppStore';
import { noPeriodo } from '../../utils/dashboardMetrics';
import ChartCard, { ChartEmpty } from './ChartCard';
import HorizontalRankBars from './HorizontalRankBars';

function dentroDoPeriodo(iso, periodo) {
    if (!periodo || !iso) return true;
    const dt = parseISO(iso);
    if (Number.isNaN(dt.getTime())) return false;
    return noPeriodo(dt, periodo);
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

    const items = useMemo(() => {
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
            if (h.quebra_estoque_id) return;
            if (!dentroDoPeriodo(h.created_at, periodo)) return;
            if (nomesMaqSetor && h.maquina_nome && !nomesMaqSetor.has(h.maquina_nome)) return;
            const label = h.ferramental_nome || nomeFerr.get(h.ferramental_id) || 'Ferramental';
            counts[label] = (counts[label] || 0) + 1;
        });

        return Object.entries(counts)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 6)
            .map(([label, n]) => ({
                key: label,
                label,
                value: n,
                valueText: `${n} quebra${n === 1 ? '' : 's'}`,
            }));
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

    const totalQuebras = items.reduce((s, i) => s + i.value, 0);

    return (
        <ChartCard
            title="Quebras de ferramenta"
            subtitle={emAlertaCount > 0 ? `${emAlertaCount} ferramenta(s) próxima(s) do limite de vida útil` : 'Ocorrências registradas no recorte'}
            badge="ferramental"
        >
            {items.length ? (
                <HorizontalRankBars
                    items={items}
                    tone="alert"
                    footerLeft="Total de quebras no recorte"
                    footerRight={`${totalQuebras} ocorrência${totalQuebras === 1 ? '' : 's'}`}
                />
            ) : (
                <ChartEmpty>Nenhuma quebra de ferramenta neste recorte.</ChartEmpty>
            )}
        </ChartCard>
    );
}
