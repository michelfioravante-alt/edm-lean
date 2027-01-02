import React from 'react';

export default function ChartCard({ title, subtitle, badge, children, className = '', tall = false, compact = false }) {
    const heightCls = tall
        ? 'min-h-[340px] sm:h-[380px]'
        : compact
            ? 'min-h-[250px] sm:h-[260px]'
            : 'min-h-[300px] sm:h-[320px]';
    return (
        <div
            className={`chart-card min-w-0 flex flex-col ${heightCls} ${className}`}
        >
            <div className="flex items-start justify-between gap-3 mb-3.5 shrink-0">
                <div className="min-w-0">
                    <h3 className="font-['Space_Grotesk'] text-sm font-semibold tracking-tight text-[#E7E9ED]">{title}</h3>
                    {subtitle && (
                        <p className="text-[11px] text-[#7B808F] mt-0.5 leading-snug">{subtitle}</p>
                    )}
                </div>
                {badge && (
                    <span className="shrink-0 text-[10px] font-mono font-semibold uppercase tracking-wider text-[#7B808F] bg-[#111318] border border-[#262A33] px-2 py-0.5 rounded-md">
                        {badge}
                    </span>
                )}
            </div>
            <div className="flex-1 min-h-0 relative">{children}</div>
        </div>
    );
}

export function ChartEmpty({ children }) {
    return (
        <div className="h-full flex items-center justify-center text-center px-6">
            <p className="text-xs text-[#7B808F] leading-relaxed">{children}</p>
        </div>
    );
}
