import React, { useMemo } from 'react';
import { parseISO } from 'date-fns';
import { useAppStore } from '../../store/useAppStore';
import { noPeriodo } from '../../utils/dashboardMetrics';
import ChartCard, { ChartEmpty } from './ChartCard';
import HorizontalRankBars from './HorizontalRankBars';

const fmtH = (v) => `${v.toFixed(1).replace('.', ',')}h`;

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
        return base.filter((log) => {
            const dt = parseISO(log.dataFim);
            if (Number.isNaN(dt.getTime())) return false;
            return noPeriodo(dt, periodo);
        });
    }, [historicoConsumiveis, periodo, idsMaquinasSetor]);

    const items = useMemo(() => {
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
            .map((obj) => ({
                key: obj.nome,
                label: obj.nome,
                value: obj.count ? obj.acumulado / obj.count : 0,
                valueText: fmtH(obj.count ? obj.acumulado / obj.count : 0),
                meta: `${obj.count} troca${obj.count === 1 ? '' : 's'}`,
            }))
            .sort((a, b) => b.value - a.value)
            .slice(0, 6);
    }, [logsConcluidos, nomePorItemId]);

    return (
        <ChartCard
            title="Vida útil dos insumos"
            subtitle="Média de horas de corte por ciclo concluído"
            badge="duração"
            compact={compact}
        >
            {items.length ? (
                <HorizontalRankBars
                    items={items}
                    tone="brand"
                    footerLeft="Baseado em trocas finalizadas"
                    footerRight={`${logsConcluidos.length} ciclo${logsConcluidos.length === 1 ? '' : 's'}`}
                />
            ) : (
                <ChartEmpty>Registre trocas de insumos para medir a duração média.</ChartEmpty>
            )}
        </ChartCard>
    );
}
