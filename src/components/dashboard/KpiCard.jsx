import React from 'react';

export default function KpiCard({ title, value, icon: Icon, trend, trendValue, valueClass, tooltipContent, hint }) {
    return (
        <div className="rounded-[10px] border border-[#262A33] bg-[#181B22] hover:border-[#333844] px-4 py-3.5 relative z-0 hover:z-20 transition-colors">
            <div className="flex justify-between items-start gap-2 mb-2 group relative">
                <h3 className="text-[#7B808F] font-semibold text-[10px] uppercase tracking-wider leading-snug">{title}</h3>
                {Icon && (
                    <div className={`p-1.5 rounded-[6px] bg-[#111318] border border-[#262A33] relative shrink-0 ${tooltipContent ? 'cursor-help' : ''}`}>
                        <Icon className="w-3.5 h-3.5 text-[#7B808F]" />
                        {tooltipContent && (
                            <div className="pointer-events-none absolute right-0 top-[calc(100%+8px)] w-56 sm:w-64 opacity-0 transition-all duration-150 translate-y-1 group-hover:translate-y-0 group-hover:opacity-100 z-50">
                                <div className="absolute -top-1.5 right-3 w-2.5 h-2.5 bg-[#1F232B] rotate-45 border-l border-t border-[#333844]" />
                                <div className="bg-[#1F232B] border border-[#333844] shadow-[0_8px_24px_rgba(0,0,0,0.45)] rounded-[8px] p-2.5 text-[11px] text-[#E7E9ED] leading-relaxed font-normal normal-case relative">
                                    {tooltipContent}
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>

            <div className="flex items-baseline gap-2 min-w-0">
                <div className={`font-['Space_Grotesk'] text-xl sm:text-2xl font-bold truncate leading-tight ${valueClass || 'text-[#E7E9ED]'}`}>
                    {value}
                </div>
            </div>

            {trend && !isNaN(parseFloat(trendValue)) && (
                <div className="flex items-center gap-1 text-[11px] mt-1">
                    <span className={`font-semibold ${trend === 'up' ? 'text-[#4A9D74]' : trend === 'down' ? 'text-[#C85558]' : 'text-[#7B808F]'}`}>
                        {trend === 'up' ? '↑' : trend === 'down' ? '↓' : '-'} {Math.abs(parseFloat(trendValue))}%
                    </span>
                    <span className="text-[#565B68]">{hint || 'vs último turno'}</span>
                </div>
            )}
            {hint && !trend && (
                <p className="text-[11px] text-[#565B68] mt-1 leading-snug truncate" title={hint}>{hint}</p>
            )}
        </div>
    );
}
