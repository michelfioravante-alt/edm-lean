import React, { useState } from 'react';

const TONES = {
    brand: {
        bar: 'from-[#D97D3D]/75 to-[#D97D3D]',
        glow: 'rgba(217, 125, 61, 0.35)',
        dot: 'bg-[#D97D3D]',
        val: 'text-[#E7E9ED]',
    },
    ok: {
        bar: 'from-[#4A9D74]/75 to-[#4A9D74]',
        glow: 'rgba(74, 157, 116, 0.35)',
        dot: 'bg-[#4A9D74]',
        val: 'text-[#4A9D74]',
    },
    warn: {
        bar: 'from-[#C99A4A]/75 to-[#C99A4A]',
        glow: 'rgba(201, 154, 74, 0.35)',
        dot: 'bg-[#C99A4A]',
        val: 'text-[#C99A4A]',
    },
    alert: {
        bar: 'from-[#C85558]/75 to-[#C85558]',
        glow: 'rgba(200, 85, 88, 0.35)',
        dot: 'bg-[#C85558]',
        val: 'text-[#C85558]',
    },
    steel: {
        bar: 'from-[#7B808F]/70 to-[#9DA2AE]',
        glow: 'rgba(139, 144, 160, 0.25)',
        dot: 'bg-[#8B90A0]',
        val: 'text-[#E7E9ED]',
    },
};

/**
 * Lista interativa de barras horizontais de alta nitidez (HTML/CSS puro).
 * Evita barras gigantes/borradas do canvas quando há poucos itens e exibe
 * valor + metadados diretamente em cada linha com destaque suave no hover.
 *
 * items: Array<{ key?: string, label: string, value: number, valueText: string, meta?: string, tone?: string }>
 */
export default function HorizontalRankBars({
    items = [],
    tone = 'brand',
    showRank = false,
    footerLeft,
    footerRight,
}) {
    const [hoveredIdx, setHoveredIdx] = useState(null);
    const maxVal = Math.max(0.0001, ...items.map((i) => Number(i.value) || 0));

    return (
        <div className="h-full flex flex-col justify-between gap-3">
            <div
                className="space-y-2 overflow-y-auto pr-0.5 custom-scrollbar"
                onMouseLeave={() => setHoveredIdx(null)}
            >
                {items.map((item, idx) => {
                    const t = TONES[item.tone || tone] || TONES.brand;
                    const rawPct = ((Number(item.value) || 0) / maxVal) * 100;
                    const widthPct = item.value > 0 ? Math.max(4, Math.min(100, rawPct)) : 0;
                    const isHovered = hoveredIdx === idx;
                    const isDimmed = hoveredIdx !== null && hoveredIdx !== idx;

                    return (
                        <div
                            key={item.key || `${item.label}-${idx}`}
                            onMouseEnter={() => setHoveredIdx(idx)}
                            className={`group rounded-[8px] px-2.5 py-2 transition-all duration-150 cursor-default ${
                                isHovered
                                    ? 'bg-[#D97D3D]/[0.08]'
                                    : 'bg-transparent hover:bg-[#D97D3D]/[0.05]'
                            } ${isDimmed ? 'opacity-45' : 'opacity-100'}`}
                        >
                            <div className="flex items-baseline justify-between gap-3 mb-1.5">
                                <div className="flex items-center gap-2 min-w-0">
                                    {showRank ? (
                                        <span className={`w-4 text-[10px] font-mono font-semibold shrink-0 ${
                                            idx === 0 ? 'text-[#D97D3D]' : 'text-[#565B68]'
                                        }`}>
                                            {idx + 1}º
                                        </span>
                                    ) : (
                                        <span className={`w-2 h-2 rounded-full shrink-0 ${t.dot}`} />
                                    )}
                                    <span
                                        className="text-xs font-medium text-[#E7E9ED] truncate"
                                        title={item.fullLabel || item.label}
                                    >
                                        {item.label}
                                    </span>
                                </div>
                                <div className="flex items-baseline gap-2 shrink-0">
                                    {item.meta && (
                                        <span className="text-[10.5px] text-[#7B808F] hidden sm:inline">
                                            {item.meta}
                                        </span>
                                    )}
                                    <span className={`font-mono text-xs font-semibold tabular-nums ${t.val}`}>
                                        {item.valueText}
                                    </span>
                                </div>
                            </div>

                            <div className="h-2 w-full rounded-full bg-[#111318] border border-[#262A33]/60 overflow-hidden">
                                <div
                                    className={`h-full rounded-full bg-gradient-to-r ${t.bar} transition-all duration-500 ease-out`}
                                    style={{
                                        width: `${widthPct}%`,
                                        boxShadow: isHovered ? `0 0 12px ${t.glow}` : 'none',
                                    }}
                                />
                            </div>

                            {item.meta && (
                                <div className="text-[10px] text-[#7B808F] mt-1 sm:hidden">
                                    {item.meta}
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>

            {(footerLeft || footerRight) && (
                <div className="pt-2.5 border-t border-[#262A33]/80 flex items-center justify-between gap-2 text-[11px] text-[#7B808F] shrink-0">
                    <span>{footerLeft}</span>
                    <span className="font-mono font-semibold text-[#E7E9ED]">{footerRight}</span>
                </div>
            )}
        </div>
    );
}
