import React from 'react';
import { Doughnut } from 'react-chartjs-2';
import { CHART, doughnutOpts } from '../../utils/chartTheme';
import ChartCard, { ChartEmpty } from './ChartCard';

export default function OtdChart({ noPrazo = 0, atrasadas = 0, moldesSaude }) {
    const total = noPrazo + atrasadas;
    const otd = total > 0 ? ((noPrazo / total) * 100).toFixed(1) : null;

    const data = {
        labels: ['No prazo', 'Atrasadas'],
        datasets: [{
            data: [noPrazo, atrasadas],
            backgroundColor: [CHART.ok, CHART.alert],
            hoverBackgroundColor: ['#5BB888', '#D86A6C'],
            borderWidth: 0,
            spacing: 3,
            borderRadius: 6,
            hoverOffset: 6,
        }],
    };
    const options = {
        ...doughnutOpts(),
        plugins: {
            legend: { display: false },
            tooltip: {
                callbacks: {
                    label: (c) => {
                        const pct = total ? ((c.parsed / total) * 100).toFixed(1) : 0;
                        return ` ${c.label}: ${c.parsed} (${pct}%)`;
                    },
                },
            },
        },
    };

    return (
        <ChartCard title="Pontualidade (OTD)" subtitle="O.S. concluídas dentro do prazo combinado" badge="prazo">
            {total > 0 ? (
                <div className="h-full flex items-center gap-5">
                    <div className="relative flex-1 h-full min-w-0">
                        <Doughnut data={data} options={options} />
                        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                            <span className="font-['Space_Grotesk'] text-[26px] font-semibold text-[#E7E9ED] leading-none">{otd}%</span>
                            <span className="text-[10px] uppercase tracking-[0.14em] text-[#6B7080] mt-1">OTD</span>
                        </div>
                    </div>
                    <div className="shrink-0 space-y-2.5 pr-1">
                        <div>
                            <p className="text-[10px] uppercase tracking-wider text-[#6B7080]">No prazo</p>
                            <p className="font-['IBM_Plex_Mono'] text-base text-[#4A9D74]">{noPrazo}</p>
                        </div>
                        <div>
                            <p className="text-[10px] uppercase tracking-wider text-[#6B7080]">Atrasadas</p>
                            <p className="font-['IBM_Plex_Mono'] text-base text-[#C85558]">{atrasadas}</p>
                        </div>
                        {moldesSaude && moldesSaude.total > 0 && (
                            <div className="pt-2 border-t border-[#262A33]">
                                <p className="text-[9px] uppercase tracking-wider text-[#6B7080]">Moldes ativos</p>
                                <p className="text-[11px] text-[#9DA2AE] font-mono">
                                    {moldesSaude.total} · {moldesSaude.progressoMedio}% méd.
                                </p>
                                {moldesSaude.atrasados > 0 && (
                                    <p className="text-[10px] text-[#C85558] font-semibold">{moldesSaude.atrasados} atrasado(s)</p>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            ) : (
                <ChartEmpty>Nenhuma O.S. com prazo definido concluída neste recorte.</ChartEmpty>
            )}
        </ChartCard>
    );
}
