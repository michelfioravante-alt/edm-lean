import React from 'react';
import ChartCard, { ChartEmpty } from './ChartCard';
import HorizontalRankBars from './HorizontalRankBars';

export default function FornecedoresChart({ ranking = [] }) {
    const rows = ranking.slice(0, 6);

    const items = rows.map((r) => ({
        key: r.nome,
        label: r.nome,
        value: Number(r.mediaDias) || 0,
        valueText: `${(Number(r.mediaDias) || 0).toFixed(1).replace('.', ',')}d`,
        meta: `${r.ciclos} ciclo${r.ciclos === 1 ? '' : 's'}${r.laAgora ? ` · ${r.laAgora} lá agora` : ''}`,
    }));

    return (
        <ChartCard title="Terceiros" subtitle="Dias médios entre envio e retorno do serviço externo" badge="lead time">
            {items.length ? (
                <HorizontalRankBars
                    items={items}
                    tone="warn"
                    footerLeft={`${items.length} fornecedor${items.length === 1 ? '' : 'es'} avaliado${items.length === 1 ? '' : 's'}`}
                    footerRight="menor = mais rápido"
                />
            ) : (
                <ChartEmpty>Ainda não há ciclo completo de serviço externo.</ChartEmpty>
            )}
        </ChartCard>
    );
}
