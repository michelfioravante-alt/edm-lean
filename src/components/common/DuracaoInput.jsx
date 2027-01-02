import React from 'react';
import { Clock } from 'lucide-react';

/**
 * Campo estruturado de duração: [ 0 ] h [ 30 ] m
 * Aceita apenas dígitos (zero ambiguidade entre horas e minutos).
 */
export default function DuracaoInput({
    label,
    horas = 0,
    minutos = 0,
    onChange,
    rightSlot = null,
    labelClassName = 'text-[10px] font-semibold text-[#565B68] uppercase tracking-wider',
}) {
    const hVal = horas === '' || horas == null ? '' : String(horas);
    const mVal = minutos === '' || minutos == null ? '' : String(minutos);

    const handleHoras = (e) => {
        const digits = e.target.value.replace(/\D/g, '').slice(0, 3);
        onChange({ h: digits === '' ? 0 : parseInt(digits, 10), m: parseInt(mVal, 10) || 0 });
    };

    const handleMinutos = (e) => {
        const digits = e.target.value.replace(/\D/g, '').slice(0, 2);
        const mNum = digits === '' ? 0 : Math.min(59, parseInt(digits, 10));
        onChange({ h: parseInt(hVal, 10) || 0, m: mNum });
    };

    return (
        <div>
            {(label || rightSlot) && (
                <div className="flex items-center justify-between gap-2 mb-1">
                    {label && <label className={`block ${labelClassName}`}>{label}</label>}
                    {rightSlot}
                </div>
            )}
            <div className="flex items-center gap-1 px-2.5 py-2 border border-[#262A33] bg-[#111318] rounded-[7px] focus-within:border-[#D97D3D] transition-colors">
                <Clock className="w-3.5 h-3.5 text-[#565B68] shrink-0 mr-1" />
                <input
                    type="text"
                    inputMode="numeric"
                    value={hVal === '0' ? '' : hVal}
                    onChange={handleHoras}
                    placeholder="0"
                    aria-label={`${label || 'Tempo'} (horas)`}
                    className="w-10 bg-transparent text-right font-mono text-[13px] text-[#E7E9ED] placeholder-[#565B68] focus:outline-none tabular-nums"
                />
                <span className="text-xs font-mono text-[#7B808F] select-none mr-1.5">h</span>
                <input
                    type="text"
                    inputMode="numeric"
                    value={mVal === '0' ? '' : mVal}
                    onChange={handleMinutos}
                    placeholder="00"
                    aria-label={`${label || 'Tempo'} (minutos)`}
                    className="w-8 bg-transparent text-right font-mono text-[13px] text-[#E7E9ED] placeholder-[#565B68] focus:outline-none tabular-nums"
                />
                <span className="text-xs font-mono text-[#7B808F] select-none">min</span>
            </div>
        </div>
    );
}
