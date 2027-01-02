import React from 'react';

/**
 * Tooltip flutuante unificado para os gráficos Recharts.
 * Funciona com contraste nítido no modo escuro e no modo claro.
 */
export default function BiTooltip({ active, payload, label, labelPrefix = '', valueFormatter, footerFormatter }) {
    if (!active || !payload?.length) return null;

    const valid = payload.filter((p) => p && p.value != null);
    if (!valid.length) return null;

    const footer = footerFormatter ? footerFormatter(valid[0]?.payload, valid) : null;

    return (
        <div className="rounded-[9px] border border-[#2E3442] bg-[#14171F]/95 backdrop-blur-md px-3 py-2.5 shadow-[0_12px_30px_rgba(0,0,0,0.4)] min-w-[165px]">
            {label != null && (
                <p className="text-[11px] font-semibold text-[#F3F5F8] pb-1.5 mb-1.5 border-b border-white/10">
                    {labelPrefix}{label}
                </p>
            )}
            <div className="space-y-1">
                {valid.map((entry, idx) => {
                    const color = entry.color || entry.fill || '#D97D3D';
                    const formatted = valueFormatter
                        ? valueFormatter(entry.value, entry.name, entry)
                        : entry.value;
                    return (
                        <div key={`${entry.dataKey || entry.name}-${idx}`} className="flex items-center justify-between gap-4 text-[11px]">
                            <span className="inline-flex items-center gap-1.5 text-[#B8BECB] truncate">
                                <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
                                <span className="truncate">{entry.name}</span>
                            </span>
                            <span className="font-mono font-semibold text-[#F3F5F8] shrink-0">
                                {formatted}
                            </span>
                        </div>
                    );
                })}
            </div>
            {footer && (
                <div className="mt-1.5 pt-1.5 border-t border-white/10 text-[10.5px] font-mono text-[#B8BECB]">
                    {footer}
                </div>
            )}
        </div>
    );
}
