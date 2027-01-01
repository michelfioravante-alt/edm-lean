import React, { useEffect, useMemo, useState } from 'react';
import { X, Download, BarChart3, Wrench, AlertTriangle } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { agregarHorasMolde, exportRelatorioMoldeCsv } from '../../utils/horasProducao';
import { ferramentasMaquinaService } from '../../services/ferramentasMaquinaService';
import { historicoQuebrasEstoqueService } from '../../services/historicoQuebrasEstoqueService';
import { formatarHoras, formatarDataBR } from '../../utils/formatters';

export default function RelatorioMoldeModal({ open, grupo, onClose }) {
    const config = useAppStore((s) => s.configuracoesGlobais);
    const [ferramentasMolde, setFerramentasMolde] = useState([]);
    const [quebrasMolde, setQuebrasMolde] = useState([]);

    const osIdsKey = useMemo(
        () => (grupo?.kanbans || []).map((k) => k.id).filter(Boolean).join(','),
        [grupo],
    );

    useEffect(() => {
        if (!open || !osIdsKey) {
            setFerramentasMolde([]);
            setQuebrasMolde([]);
            return;
        }
        const ids = osIdsKey.split(',').filter(Boolean);
        let ativo = true;
        Promise.all([
            ferramentasMaquinaService.fetchPorOsIds(ids).catch(() => []),
            historicoQuebrasEstoqueService.fetchPorOsIds(ids).catch(() => []),
        ]).then(([ferrs, quebrs]) => {
            if (!ativo) return;
            setFerramentasMolde(ferrs || []);
            setQuebrasMolde(quebrs || []);
        });
        return () => { ativo = false; };
    }, [open, osIdsKey]);

    const agregado = useMemo(() => {
        if (!grupo?.kanbans?.length) return null;
        return agregarHorasMolde(grupo.kanbans, config || {});
    }, [grupo, config]);

    if (!open || !grupo || !agregado) return null;

    const molde = grupo.head?.codigo_molde || grupo.titulo || 'Molde';
    const cliente = grupo.cliente || grupo.head?.cliente || '—';
    const maxHoras = Math.max(...agregado.porSetor.map((s) => s.horas), 0.01);
    const horasOrcadasMolde = Number(grupo.horasOrcadas) > 0 ? Number(grupo.horasOrcadas) : 0;
    const horasOrcadasRef = horasOrcadasMolde > 0 ? horasOrcadasMolde : (agregado.totalEst || 0);
    const pctHoras = horasOrcadasRef > 0 ? Math.round((agregado.totalReal / horasOrcadasRef) * 100) : null;
    const saldoHoras = horasOrcadasRef > 0 ? horasOrcadasRef - agregado.totalReal : null;

    return (
        <div className="fixed inset-0 z-[90] flex items-end justify-center sm:items-start sm:pt-[7vh] p-0 sm:p-4">
            <button type="button" className="absolute inset-0 bg-black/75" aria-label="Fechar" onClick={onClose} />
            <div className="relative z-10 flex max-h-[86vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-[#262A33] bg-[#181B22] sm:rounded-xl">
                <div className="flex items-start justify-between gap-3 border-b border-[#262A33] px-5 py-4">
                    <div>
                        <p className="font-['Space_Grotesk'] text-[15px] font-semibold text-[#E7E9ED]">Relatório de horas — molde</p>
                        <p className="mt-0.5 text-[12px] text-[#7B808F]">{cliente} · Molde {molde}</p>
                    </div>
                    <button type="button" onClick={onClose} className="rounded-md p-1 text-[#7B808F] hover:text-[#E7E9ED] cursor-pointer">
                        <X className="h-4 w-4" />
                    </button>
                </div>

                <div className="overflow-y-auto px-5 py-4 space-y-4">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <div className="rounded-lg border border-[#262A33] bg-[#111318] p-3 text-center">
                            <p className={`text-[20px] font-semibold font-mono ${saldoHoras != null && saldoHoras < 0 ? 'text-[#C85558]' : 'text-[#D97D3D]'}`}>
                                {agregado.formatado.totalReal}
                            </p>
                            <p className="text-[10px] text-[#565B68] uppercase mt-1">Horas reais</p>
                        </div>
                        <div className="rounded-lg border border-[#262A33] bg-[#111318] p-3 text-center">
                            <p className="text-[20px] font-semibold text-[#9DA2AE] font-mono">
                                {horasOrcadasRef > 0 ? formatarHoras(horasOrcadasRef) : '—'}
                            </p>
                            <p className="text-[10px] text-[#565B68] uppercase mt-1">
                                {horasOrcadasMolde > 0 ? 'Orçado no molde' : 'Previsto (CAM)'}
                            </p>
                        </div>
                        <div className="rounded-lg border border-[#262A33] bg-[#111318] p-3 text-center">
                            <p className="text-[20px] font-semibold text-[#4A9D74]">{agregado.pctConcluido}%</p>
                            <p className="text-[10px] text-[#565B68] uppercase mt-1">{agregado.concluidas}/{agregado.total} peças</p>
                        </div>
                        <div className="rounded-lg border border-[#262A33] bg-[#111318] p-3 text-center">
                            <p className="text-[16px] font-semibold text-[#E7E9ED]">{agregado.formatado.referenciaTotal}</p>
                            <p className="text-[10px] text-[#565B68] uppercase mt-1">Ref. interna</p>
                        </div>
                    </div>

                    {horasOrcadasRef > 0 && (
                        <div className="rounded-[10px] border border-[#262A33] bg-[#111318] p-3.5 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#7B808F]">
                                    Consumo de horas ({horasOrcadasMolde > 0 ? 'orçamento do molde' : 'soma CAM'})
                                </span>
                                <span className={`font-mono text-xs font-semibold ${saldoHoras < 0 ? 'text-[#C85558]' : 'text-[#4A9D74]'}`}>
                                    {pctHoras}% · {saldoHoras < 0
                                        ? `estourou ${formatarHoras(Math.abs(saldoHoras))}`
                                        : `restam ${formatarHoras(saldoHoras)}`}
                                </span>
                            </div>
                            <div className="h-2 rounded-full bg-[#262A33] overflow-hidden">
                                <div
                                    className={`h-full rounded-full transition-all ${saldoHoras < 0 ? 'bg-[#C85558]' : pctHoras >= 85 ? 'bg-[#C99A4A]' : 'bg-[#4A9D74]'}`}
                                    style={{ width: `${Math.min(100, pctHoras || 0)}%` }}
                                />
                            </div>
                        </div>
                    )}

                    {agregado.porSetor.length > 0 ? (
                        <div className="rounded-[10px] border border-[#262A33] bg-[#111318] p-4">
                            <p className="text-[10px] uppercase tracking-wider text-[#565B68] mb-3 flex items-center gap-1">
                                <BarChart3 className="w-3 h-3" /> Horas por setor
                            </p>
                            <div className="space-y-2">
                                {agregado.porSetor.map((s) => (
                                    <div key={s.setor}>
                                        <div className="flex justify-between text-[11px] mb-0.5">
                                            <span className="text-[#9DA2AE]">{s.label} ({s.pecas} peças)</span>
                                            <span className="text-[#E7E9ED] font-mono">{formatarHoras(s.horas)}</span>
                                        </div>
                                        <div className="h-1.5 rounded-full bg-[#262A33] overflow-hidden">
                                            <div
                                                className="h-full bg-[#D97D3D] rounded-full"
                                                style={{ width: `${Math.min(100, (s.horas / maxHoras) * 100)}%` }}
                                            />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    ) : null}

                    <div className="overflow-x-auto rounded-[10px] border border-[#262A33]">
                        <table className="w-full min-w-[520px] text-[11px]">
                            <thead>
                                <tr className="bg-[#111318] text-[#7B808F] text-left">
                                    <th className="px-3 py-2 font-medium">Peça</th>
                                    <th className="px-3 py-2 font-medium">Setor</th>
                                    <th className="px-3 py-2 font-medium text-right">Setup</th>
                                    <th className="px-3 py-2 font-medium text-right">Corte</th>
                                    <th className="px-3 py-2 font-medium text-right">Total</th>
                                    <th className="px-3 py-2 font-medium">Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {agregado.linhas.map((l) => (
                                    <tr key={l.os?.id || l.codigo} className="border-t border-[#262A33] text-[#E7E9ED]">
                                        <td className="px-3 py-2 font-mono">{l.codigo}</td>
                                        <td className="px-3 py-2">{l.setorLabel}</td>
                                        <td className="px-3 py-2 text-right font-mono">{l.formatado.setupReal}</td>
                                        <td className="px-3 py-2 text-right font-mono">{l.formatado.corteReal}</td>
                                        <td className="px-3 py-2 text-right font-mono font-semibold text-[#D97D3D]">{l.formatado.totalReal}</td>
                                        <td className="px-3 py-2">
                                            <span className={`text-[10px] uppercase ${l.concluida ? 'text-[#4A9D74]' : 'text-[#C99A4A]'}`}>
                                                {l.concluida ? 'Concluída' : 'Aberta'}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {(ferramentasMolde.length > 0 || quebrasMolde.length > 0) && (
                        <div className="rounded-[10px] border border-[#262A33] bg-[#111318] p-4 space-y-3">
                            <div className="flex items-center justify-between">
                                <p className="text-[10px] uppercase tracking-wider text-[#565B68] flex items-center gap-1.5">
                                    <Wrench className="w-3 h-3 text-[#D97D3D]" /> Ferramentas usadas & quebras no molde
                                </p>
                                <span className="text-[10px] font-mono text-[#7B808F]">
                                    {ferramentasMolde.length} montagem(ns) · {quebrasMolde.length} quebra(s)
                                </span>
                            </div>

                            {ferramentasMolde.length > 0 && (
                                <div className="flex flex-wrap gap-1.5">
                                    {ferramentasMolde.slice(0, 16).map((f) => (
                                        <span
                                            key={f.id}
                                            className={`text-[11px] px-2 py-1 rounded-md border ${
                                                f.motivo_remocao === 'quebra'
                                                    ? 'border-[#C85558]/40 bg-[rgba(200,85,88,0.1)] text-[#C85558]'
                                                    : 'border-[#262A33] bg-[#181B22] text-[#E7E9ED]'
                                            }`}
                                        >
                                            {f.codigo_peca ? <span className="text-[#7B808F] font-mono mr-1">{f.codigo_peca}</span> : null}
                                            {f.item_nome}
                                            {f.posicao ? ` (${f.posicao})` : ''}
                                        </span>
                                    ))}
                                </div>
                            )}

                            {quebrasMolde.length > 0 && (
                                <div className="space-y-1.5 pt-2 border-t border-[#262A33]">
                                    {quebrasMolde.map((q) => (
                                        <div key={q.id} className="flex flex-wrap items-center gap-x-2 text-xs text-[#C85558]">
                                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                            <strong>{q.item_nome}</strong>
                                            {q.codigo_peca && <span className="text-[#9DA2AE] font-mono">· {q.codigo_peca}</span>}
                                            {q.maquina_nome && <span className="text-[#7B808F]">· {q.maquina_nome}</span>}
                                            {q.operador_nome && <span className="text-[#7B808F]">· {q.operador_nome}</span>}
                                            <span className="text-[#565B68] text-[10px]">· {formatarDataBR(q.created_at)}</span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                </div>

                <div className="flex gap-2 border-t border-[#262A33] px-5 py-3">
                    <button
                        type="button"
                        onClick={() => exportRelatorioMoldeCsv({ molde, cliente }, agregado)}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md border border-[#333844] py-2 text-[13px] text-[#E7E9ED]"
                    >
                        <Download className="w-4 h-4" />
                        Exportar CSV
                    </button>
                    <button type="button" onClick={onClose} className="rounded-md bg-[#D97D3D] px-5 py-2 text-[13px] font-semibold text-[#111318]">
                        Fechar
                    </button>
                </div>
            </div>
        </div>
    );
}
