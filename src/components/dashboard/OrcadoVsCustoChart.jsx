import React from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { brl } from '../../utils/dashboardMetrics';
import ChartCard, { ChartEmpty } from './ChartCard';

export default function OrcadoVsCustoChart({ orcado = 0, custo = 0, margem = 0, comOrcado = 0, semOrcado = 0 }) {
    const margemPct = orcado > 0 ? (margem / orcado) * 100 : 0;
    const positiva = margem >= 0;
    const maxRef = Math.max(orcado, custo, 1);
    const pctOrcado = Math.min(100, (orcado / maxRef) * 100);
    const pctCusto = Math.min(100, (custo / maxRef) * 100);

    const subtitle = comOrcado > 0
        ? `${comOrcado} O.S. com valor orçado${semOrcado > 0 ? ` · ${semOrcado} sem preço fora do cálculo` : ''}`
        : 'Valor orçado contra horas × valor/hora nas O.S. precificadas';

    return (
        <ChartCard title="Orçado × Custo (Margem)" subtitle={subtitle} badge="R$">
            {comOrcado > 0 ? (
                <div className="h-full flex flex-col justify-between gap-4 py-1">
                    {/* Destaque principal: Margem */}
                    <div className="rounded-[10px] border border-[#262A33] bg-[#111318] px-4 py-3.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#7B808F]">
                                Margem líquida estimada
                            </p>
                            <p className={`font-['Space_Grotesk'] text-2xl font-bold mt-0.5 truncate ${
                                positiva ? 'text-[#4A9D74]' : 'text-[#C85558]'
                            }`}>
                                {positiva ? '+' : ''}{brl(margem)}
                            </p>
                        </div>
                        <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-mono font-semibold shrink-0 border ${
                            positiva
                                ? 'border-[#4A9D74]/40 bg-[#4A9D74]/12 text-[#4A9D74]'
                                : 'border-[#C85558]/40 bg-[#C85558]/12 text-[#C85558]'
                        }`}>
                            {positiva ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
                            {positiva ? '+' : ''}{margemPct.toFixed(1).replace('.', ',')}%
                        </span>
                    </div>

                    {/* Comparativo visual Orçado vs Custo */}
                    <div className="space-y-3.5">
                        <div>
                            <div className="flex items-baseline justify-between text-xs mb-1.5">
                                <span className="text-[#9DA2AE] font-medium flex items-center gap-2">
                                    <span className="w-2 h-2 rounded-full bg-[#4A9D74]" />
                                    Valor orçado
                                </span>
                                <span className="font-mono font-semibold text-[#E7E9ED]">{brl(orcado)}</span>
                            </div>
                            <div className="h-2.5 w-full rounded-full bg-[#111318] border border-[#262A33]/60 overflow-hidden">
                                <div
                                    className="h-full rounded-full bg-gradient-to-r from-[#4A9D74]/75 to-[#4A9D74] transition-all duration-500"
                                    style={{ width: `${pctOrcado}%` }}
                                />
                            </div>
                        </div>

                        <div>
                            <div className="flex items-baseline justify-between text-xs mb-1.5">
                                <span className="text-[#9DA2AE] font-medium flex items-center gap-2">
                                    <span className="w-2 h-2 rounded-full bg-[#D97D3D]" />
                                    Custo de máquina + externo
                                </span>
                                <span className="font-mono font-semibold text-[#E7E9ED]">{brl(custo)}</span>
                            </div>
                            <div className="h-2.5 w-full rounded-full bg-[#111318] border border-[#262A33]/60 overflow-hidden">
                                <div
                                    className="h-full rounded-full bg-gradient-to-r from-[#D97D3D]/75 to-[#D97D3D] transition-all duration-500"
                                    style={{ width: `${pctCusto}%` }}
                                />
                            </div>
                        </div>
                    </div>

                    <div className="pt-2 border-t border-[#262A33]/80 flex items-center justify-between text-[11px] text-[#7B808F]">
                        <span>Custo absorvido do orçamento</span>
                        <span className="font-mono font-semibold text-[#E7E9ED]">
                            {orcado > 0 ? `${Math.round((custo / orcado) * 100)}%` : '—'}
                        </span>
                    </div>
                </div>
            ) : (
                <ChartEmpty>Preencha o valor orçado nas O.S. para acompanhar a margem real.</ChartEmpty>
            )}
        </ChartCard>
    );
}
