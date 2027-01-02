import React from 'react';
import { horasKanban } from '../../constants/osWorkflow';
import ChartCard, { ChartEmpty } from './ChartCard';
import HorizontalRankBars from './HorizontalRankBars';

const fmtH = (v) => `${v.toFixed(1).replace('.', ',')}h`;

export default function RefugoPorMaquinaChart({ concluidas = [] }) {
    const horas = {};
    const osCount = {};
    const pecasCount = {};

    concluidas.filter((os) => (os.resultado_afericao) === 'Refugo').forEach((os) => {
        const maq = os.maquina_nome || 'Não informada';
        const h = horasKanban(os);
        horas[maq] = (horas[maq] || 0) + h.setupReal + h.corteReal;
        osCount[maq] = (osCount[maq] || 0) + 1;
        pecasCount[maq] = (pecasCount[maq] || 0) + Math.max(1, Number(os.quantidade) || 1);
    });

    const sorted = Object.entries(horas)
        .filter(([, h]) => h > 0)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6);

    const total = sorted.reduce((s, [, h]) => s + h, 0);

    const items = sorted.map(([maq, h]) => {
        const osN = osCount[maq] || 0;
        const pecasN = pecasCount[maq] || 0;
        return {
            key: maq,
            label: maq,
            value: h,
            valueText: fmtH(h),
            meta: `${osN} O.S. · ${pecasN} peça${pecasN === 1 ? '' : 's'}`,
        };
    });

    return (
        <ChartCard title="Refugo por máquina" subtitle="Horas de setup + usinagem em peças reprovadas" badge="qualidade">
            {items.length ? (
                <HorizontalRankBars
                    items={items}
                    tone="alert"
                    footerLeft="Total perdido em refugos"
                    footerRight={fmtH(total)}
                />
            ) : (
                <ChartEmpty>Nenhum refugo neste recorte.</ChartEmpty>
            )}
        </ChartCard>
    );
}
