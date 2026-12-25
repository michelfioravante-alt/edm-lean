import React from 'react';

export default function KpiCard({ title, value, icon: Icon, trend, trendValue, colorClass, tooltipContent, hint }) {
    return (
        <div className="chart-card p-3.5 sm:p-5 relative z-0 hover:z-20">
            {/* Tarja de cor lateral */}
            <div className={`absolute top-0 left-0 w-1 h-full rounded-l-[10px] ${colorClass || 'bg-[#333844]'}`}></div>

            <div className="flex justify-between items-start gap-2 mb-2.5 sm:mb-3 group relative">
                <h3 className="text-[#7B808F] font-medium text-[10px] sm:text-xs uppercase tracking-wider leading-snug">{title}</h3>
                <div className={`p-1.5 rounded-[6px] bg-[#1F232B] relative shrink-0 ${tooltipContent ? 'cursor-help' : ''}`}>
                    <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#9DA2AE]" />
                    {tooltipContent && (
                        <div className="pointer-events-none absolute right-0 top-[calc(100%+8px)] w-52 sm:w-64 opacity-0 transition-all duration-200 translate-y-2 group-hover:translate-y-0 group-hover:opacity-100 z-50">
                            <div className="absolute -top-1.5 right-3.5 w-3 h-3 bg-[#1F232B] rotate-45 border-l border-t border-[#262A33]"></div>
                            <div className="bg-[#1F232B] border border-[#333844] shadow-[0_8px_24px_rgba(0,0,0,0.45)] rounded-[8px] p-2.5 sm:p-3 text-xs text-[#E7E9ED] leading-relaxed font-normal normal-case relative">
                                {tooltipContent}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            <div className="flex items-baseline gap-2 mb-1 min-w-0">
                <h2 className="font-['Space_Grotesk'] text-lg sm:text-2xl font-semibold text-[#E7E9ED] truncate">{value}</h2>
            </div>

            {trend && !isNaN(parseFloat(trendValue)) && (
                <div className="flex items-center gap-1 text-xs">
                    <span className={`font-semibold ${trend === 'up' ? 'text-[#4A9D74]' : trend === 'down' ? 'text-[#C85558]' : 'text-[#7B808F]'}`}>
                        {trend === 'up' ? '↑' : trend === 'down' ? '↓' : '-'} {Math.abs(parseFloat(trendValue))}%
                    </span>
                    <span className="text-[#565B68]">{hint || 'vs último turno'}</span>
                </div>
            )}
            {hint && !trend && (
                <p className="text-[10px] text-[#565B68] mt-1 leading-snug">{hint}</p>
            )}
        </div>
    );
}
