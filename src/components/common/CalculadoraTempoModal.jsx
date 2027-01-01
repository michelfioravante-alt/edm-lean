import React, { useState, useEffect } from 'react';
import Button from './Button';
import { Plus, X, Clock } from 'lucide-react';
import { calcularTempoPorPasses } from '../../utils/calculadoraEdm';
import { useAppStore } from '../../store/useAppStore';
import { useAuthStore } from '../../store/useAuthStore';
import { formatarMoedaBRL } from '../../utils/formatters';

const inputCls = 'w-full px-3 py-2 border border-[#262A33] bg-[#111318] rounded-[7px] text-[13px] font-mono text-[#E7E9ED] placeholder-[#565B68] focus:outline-none focus:border-[#D97D3D] transition-colors';
const labelCls = 'block text-[10px] font-semibold uppercase tracking-wider text-[#7B808F] mb-1.5';

export default function CalculadoraTempoModal({ onCalculate, onClose, initialQuantidade = 1 }) {
    const isAdmin = useAuthStore((s) => s.role === 'admin');
    const maquinas = useAppStore((s) => s.maquinas);
    const custoHoraEdm = (() => {
        const tarifasFio = (maquinas || [])
            .filter((m) => m.setor === 'EDM_FIO' && Number(m.custo_hora) > 0)
            .map((m) => Number(m.custo_hora));
        if (!tarifasFio.length) return 0;
        return tarifasFio.reduce((a, b) => a + b, 0) / tarifasFio.length;
    })();
    const [perimetro, setPerimetro] = useState('');
    const [passes, setPasses] = useState([{ id: 1, rendimento: '' }]);
    const [percentual, setPercentual] = useState(100);
    const [quantidade, setQuantidade] = useState(initialQuantidade);
    const [resultado, setResultado] = useState({ horas: 0, minutos: 0, totalMinutos: 0 });

    useEffect(() => {
        setResultado(calcularTempoPorPasses({
            perimetroMm: perimetro,
            passesMmMin: passes.map((p) => p.rendimento),
            eficienciaPct: percentual,
            quantidade,
        }));
    }, [perimetro, passes, percentual, quantidade]);

    const handleAddPass = () => {
        if (passes.length < 3) {
            setPasses([...passes, { id: Date.now(), rendimento: '' }]);
        }
    };

    const handleRemovePass = (id) => {
        if (passes.length > 1) {
            setPasses(passes.filter((p) => p.id !== id));
        }
    };

    const handleRendimentoChange = (id, value) => {
        setPasses(passes.map((p) => (p.id === id ? { ...p, rendimento: value } : p)));
    };

    const handleApply = () => {
        onCalculate(resultado.horas, resultado.minutos, parseInt(quantidade, 10) || 1);
    };

    const custoEstimado = ((resultado.totalMinutos || 0) / 60) * custoHoraEdm;

    return (
        <div className="space-y-4">
            <p className="text-xs text-[#7B808F]">
                Soma o tempo estimado de corte a fio pelo perímetro da peça e velocidade de cada passe (mm/min).
            </p>

            <div className="grid grid-cols-[1fr_84px] gap-2.5">
                <div>
                    <label className={labelCls}>Perímetro (mm)</label>
                    <input
                        autoFocus
                        type="number"
                        value={perimetro}
                        onChange={(e) => setPerimetro(e.target.value)}
                        min="0"
                        step="0.1"
                        className={inputCls}
                        placeholder="Ex: 150.5"
                    />
                </div>
                <div>
                    <label className={labelCls}>Qtd.</label>
                    <input
                        type="number"
                        value={quantidade}
                        onChange={(e) => setQuantidade(e.target.value)}
                        min="1"
                        className={`${inputCls} text-center`}
                    />
                </div>
            </div>

            <div className="space-y-1.5">
                <div className="flex justify-between items-center">
                    <label className="text-[10px] font-semibold uppercase tracking-wider text-[#7B808F]">
                        Velocidade por passe (mm/min)
                    </label>
                    {passes.length < 3 && (
                        <button
                            type="button"
                            onClick={handleAddPass}
                            className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#D97D3D] hover:underline cursor-pointer"
                        >
                            <Plus className="w-3 h-3" />
                            Passe ({passes.length}/3)
                        </button>
                    )}
                </div>

                <div className="grid grid-cols-3 gap-2">
                    {passes.map((passo, index) => (
                        <div key={passo.id} className="relative">
                            <span className="block text-[9.5px] font-medium text-[#565B68] mb-1">
                                Passe {index + 1}
                            </span>
                            <input
                                type="text"
                                inputMode="decimal"
                                value={passo.rendimento}
                                onChange={(e) => handleRendimentoChange(passo.id, e.target.value)}
                                className={`${inputCls} px-2.5 py-1.5 ${passes.length > 1 ? 'pr-6' : ''}`}
                                placeholder="2.5"
                            />
                            {passes.length > 1 && (
                                <button
                                    type="button"
                                    onClick={() => handleRemovePass(passo.id)}
                                    className="absolute right-1.5 bottom-2 text-[#565B68] hover:text-[#C85558] cursor-pointer"
                                    title="Remover passe"
                                >
                                    <X className="w-3 h-3" />
                                </button>
                            )}
                        </div>
                    ))}
                </div>
            </div>

            <div
                className="rounded-[8px] border border-[#262A33] bg-[#111318] p-3 space-y-2"
                onTouchStart={() => document.activeElement?.blur?.()}
            >
                <div className="flex justify-between items-center">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[#7B808F]">
                        Eficiência global de corte
                    </span>
                    <span className="font-mono text-xs font-semibold text-[#D97D3D] bg-[#D97D3D]/12 border border-[#D97D3D]/30 px-2 py-0.5 rounded">
                        {percentual}%
                    </span>
                </div>
                <input
                    type="range"
                    min="10"
                    max="100"
                    step="5"
                    value={percentual}
                    onChange={(e) => setPercentual(e.target.value)}
                    className="w-full h-1.5 bg-[#1F232B] rounded-lg appearance-none cursor-pointer accent-[#D97D3D]"
                />
                <div className="flex justify-between text-[10px] text-[#565B68]">
                    <span>Lento (10%)</span>
                    <span>Pleno (100%)</span>
                </div>
            </div>

            <div className="rounded-[9px] border border-[#262A33] bg-[#111318] px-3.5 py-3 flex items-center justify-between gap-3">
                <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7B808F] flex items-center gap-1.5">
                        <Clock className="w-3 h-3 text-[#D97D3D]" /> Tempo total estimado
                    </div>
                    <div className="text-[11px] text-[#7B808F] mt-0.5">
                        {passes.length} {passes.length === 1 ? 'passe' : 'passes'} · {quantidade || 1} {(Number(quantidade) || 1) === 1 ? 'peça' : 'peças'}
                        {isAdmin && custoHoraEdm > 0 && (
                            <>
                                {' · '}
                                <span className="font-mono text-[#4A9D74] font-semibold">
                                    {formatarMoedaBRL(custoEstimado)}
                                </span>
                            </>
                        )}
                    </div>
                </div>
                <span className="font-mono text-xl font-semibold text-[#E7E9ED] tabular-nums">
                    {resultado.horas}h {resultado.minutos.toString().padStart(2, '0')}m
                </span>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#262A33]">
                <Button type="button" variant="secondary" size="sm" onClick={onClose}>
                    Fechar
                </Button>
                {onCalculate && (
                    <Button type="button" variant="primary" size="sm" onClick={handleApply}>
                        Aplicar na O.S.
                    </Button>
                )}
            </div>
        </div>
    );
}
