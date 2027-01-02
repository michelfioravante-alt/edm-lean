import React, { useState } from 'react';
import ChartCard, { ChartEmpty } from './ChartCard';

const fmtH = (v) => `${v.toFixed(1).replace('.', ',')}h`;

/**
 * Painel visual "Para onde foi o tempo?" — barra empilhada proporcional
 * (estilo Apple/Stripe) com destaque sincronizado no hover + identificação
 * automática do maior gargalo.
 */
export default function LeadTimeChart({ composicao }) {
    const [hoveredKey, setHoveredKey] = useState(null);

    if (!composicao) {
        return (
            <ChartCard
                title="Para onde foi o tempo?"
                subtitle="Distribuição do tempo médio entre a criação e a conclusão da O.S."
                badge="lead time"
            >
                <ChartEmpty>Nenhuma O.S. concluída com cronometragem neste recorte.</ChartEmpty>
            </ChartCard>
        );
    }

    const etapas = [
        { key: 'corte', label: 'Usinagem', val: composicao.corte, bg: 'bg-[#D97D3D]', dot: 'bg-[#D97D3D]', text: 'text-[#D97D3D]' },
        { key: 'setup', label: 'Set-up', val: composicao.setup, bg: 'bg-[#C99A4A]', dot: 'bg-[#C99A4A]', text: 'text-[#C99A4A]' },
        { key: 'fila', label: 'Espera em fila', val: composicao.fila, bg: 'bg-[#6B7280]', dot: 'bg-[#6B7280]', text: 'text-[#9DA2AE]' },
        { key: 'pausa', label: 'Pausas', val: composicao.pausa, bg: 'bg-[#C85558]', dot: 'bg-[#C85558]', text: 'text-[#C85558]' },
        { key: 'inspecao', label: 'Inspeção', val: composicao.inspecao, bg: 'bg-[#4A9D74]', dot: 'bg-[#4A9D74]', text: 'text-[#4A9D74]' },
    ];

    const total = etapas.reduce((s, e) => s + e.val, 0);
    const visiveis = etapas.filter((e) => e.val > 0.01);
    const maior = visiveis.reduce((best, cur) => (!best || cur.val > best.val ? cur : best), null);
    const ativo = hoveredKey ? etapas.find((e) => e.key === hoveredKey) : null;

    return (
        <ChartCard
            title="Para onde foi o tempo?"
            subtitle={`Média de ${composicao.amostras} O.S. — da abertura até a conclusão`}
            badge="lead time"
        >
            <div className="h-full flex flex-col justify-between gap-4 py-0.5">
                {/* Destaque principal */}
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[#7B808F]">
                            {ativo ? ativo.label : 'Tempo médio total por O.S.'}
                        </p>
                        <div className="flex items-baseline gap-2 mt-0.5">
                            <span className={`font-['Space_Grotesk'] text-2xl font-bold ${ativo ? ativo.text : 'text-[#E7E9ED]'}`}>
                                {fmtH(ativo ? ativo.val : total)}
                            </span>
                            {ativo && total > 0 && (
                                <span className="font-mono text-xs text-[#7B808F]">
                                    {Math.round((ativo.val / total) * 100)}% do ciclo
                                </span>
                            )}
                        </div>
                    </div>
                    {maior && total > 0 && (
                        <span className="text-[11px] text-[#7B808F] bg-[#111318] border border-[#262A33] px-2.5 py-1 rounded-full shrink-0">
                            Maior fatia: <strong className="text-[#E7E9ED]">{maior.label}</strong> ({Math.round((maior.val / total) * 100)}%)
                        </span>
                    )}
                </div>

                {/* Barra empilhada proporcional */}
                <div
                    className="h-4 w-full rounded-full bg-[#111318] p-0.5 border border-[#262A33] flex gap-[2px] overflow-hidden"
                    onMouseLeave={() => setHoveredKey(null)}
                >
                    {visiveis.map((e) => {
                        const pct = total > 0 ? (e.val / total) * 100 : 0;
                        const isDim = hoveredKey && hoveredKey !== e.key;
                        return (
                            <div
                                key={e.key}
                                onMouseEnter={() => setHoveredKey(e.key)}
                                style={{ width: `${Math.max(3, pct)}%` }}
                                title={`${e.label}: ${fmtH(e.val)} (${Math.round(pct)}%)`}
                                className={`h-full first:rounded-l-full last:rounded-r-full transition-all duration-200 cursor-pointer ${e.bg} ${
                                    isDim ? 'opacity-30' : 'opacity-100'
                                }`}
                            />
                        );
                    })}
                </div>

                {/* Legenda detalhada interativa */}
                <div
                    className="grid grid-cols-2 sm:grid-cols-3 gap-2"
                    onMouseLeave={() => setHoveredKey(null)}
                >
                    {etapas.map((e) => {
                        const pct = total > 0 ? Math.round((e.val / total) * 100) : 0;
                        const isHovered = hoveredKey === e.key;
                        const isDim = hoveredKey && hoveredKey !== e.key;
                        return (
                            <div
                                key={e.key}
                                onMouseEnter={() => setHoveredKey(e.key)}
                                className={`rounded-[8px] border px-2.5 py-2 transition-all cursor-default ${
                                    isHovered
                                        ? 'border-[#333844] bg-[#1F232B]'
                                        : 'border-[#262A33]/70 bg-[#111318]/70'
                                } ${isDim ? 'opacity-45' : 'opacity-100'}`}
                            >
                                <div className="flex items-center gap-1.5 text-[11px] text-[#9DA2AE]">
                                    <span className={`w-2 h-2 rounded-full shrink-0 ${e.dot}`} />
                                    <span className="truncate">{e.label}</span>
                                </div>
                                <div className="flex items-baseline justify-between gap-1 mt-1">
                                    <span className="font-mono text-xs font-semibold text-[#E7E9ED]">{fmtH(e.val)}</span>
                                    <span className="font-mono text-[10px] text-[#565B68]">{pct}%</span>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        </ChartCard>
    );
}
