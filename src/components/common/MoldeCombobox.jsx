import React, { useState, useRef, useEffect, useMemo } from 'react';
import { ChevronDown, X, Plus, FolderKanban, Check } from 'lucide-react';

/**
 * Seletor/Combobox intuitivo de Molde / Nº O.S.
 * - Lista moldes cadastrados no banco com cliente + progresso.
 * - Filtra em tempo real ao digitar.
 * - Permite selecionar um existente (preenchendo cliente/prazo) ou criar um novo na hora.
 */
export default function MoldeCombobox({
    value,
    onChange,
    onSelectMolde,
    opcoes = [],
    placeholder = 'Buscar ou digitar código…',
    inputCls = '',
}) {
    const [open, setOpen] = useState(false);
    const containerRef = useRef(null);

    useEffect(() => {
        if (!open) return undefined;
        const onClickOutside = (e) => {
            if (containerRef.current && !containerRef.current.contains(e.target)) {
                setOpen(false);
            }
        };
        document.addEventListener('mousedown', onClickOutside);
        return () => document.removeEventListener('mousedown', onClickOutside);
    }, [open]);

    const termo = String(value || '').trim().toUpperCase();

    const filtrados = useMemo(() => {
        if (!termo) return opcoes;
        return opcoes.filter((m) => {
            const cod = String(m.codigo || '').toUpperCase();
            const cli = String(m.cliente || '').toUpperCase();
            return cod.includes(termo) || cli.includes(termo);
        });
    }, [opcoes, termo]);

    const existeExato = useMemo(
        () => !!termo && opcoes.some((m) => String(m.codigo || '').toUpperCase() === termo),
        [opcoes, termo],
    );

    const handleSelect = (item) => {
        onChange(item.codigo);
        onSelectMolde?.(item);
        setOpen(false);
    };

    return (
        <div ref={containerRef} className="relative">
            <div className="relative flex items-center">
                <input
                    type="text"
                    value={value}
                    onFocus={() => setOpen(true)}
                    onChange={(e) => {
                        onChange(e.target.value.toUpperCase());
                        setOpen(true);
                    }}
                    onKeyDown={(e) => {
                        if (e.key === 'Escape') setOpen(false);
                        if (e.key === 'Enter' && open && filtrados.length === 1 && !existeExato) {
                            e.preventDefault();
                            handleSelect(filtrados[0]);
                        }
                    }}
                    placeholder={placeholder}
                    className={`${inputCls} pr-12`}
                    autoComplete="off"
                />
                <div className="absolute right-1.5 flex items-center gap-0.5">
                    {value && (
                        <button
                            type="button"
                            onClick={() => {
                                onChange('');
                                setOpen(false);
                            }}
                            className="p-1 text-[#565B68] hover:text-[#E7E9ED] cursor-pointer"
                            title="Limpar agrupamento"
                            tabIndex={-1}
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={() => setOpen((v) => !v)}
                        className="p-1 text-[#7B808F] hover:text-[#E7E9ED] cursor-pointer"
                        title="Ver moldes cadastrados"
                        tabIndex={-1}
                    >
                        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
                    </button>
                </div>
            </div>

            {open && (
                <div className="absolute right-0 sm:left-0 top-full mt-1 z-[250] w-[300px] sm:w-[340px] max-w-[85vw] rounded-[8px] border border-[#333844] bg-[#181B22] shadow-2xl overflow-hidden">
                    <div className="max-h-60 overflow-y-auto custom-scrollbar divide-y divide-[#262A33]/70">
                        {filtrados.map((m) => {
                            const selecionado = termo === String(m.codigo || '').toUpperCase();
                            return (
                                <button
                                    key={m.codigo}
                                    type="button"
                                    onClick={() => handleSelect(m)}
                                    className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                        selecionado ? 'bg-[#D97D3D]/15' : 'hover:bg-[#1F232B]'
                                    }`}
                                >
                                    <div className="min-w-0 flex items-center gap-2">
                                        <FolderKanban className="w-3.5 h-3.5 text-[#D97D3D] shrink-0" />
                                        <div className="min-w-0">
                                            <p className="text-xs font-semibold text-[#E7E9ED] truncate">{m.codigo}</p>
                                            {m.cliente && (
                                                <p className="text-[10px] text-[#7B808F] truncate">{m.cliente}</p>
                                            )}
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                        {m.totalKanbans > 0 ? (
                                            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#111318] border border-[#262A33] text-[#9DA2AE]">
                                                {m.totalKanbans} · {m.pct}%
                                            </span>
                                        ) : (
                                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#111318] border border-[#262A33] text-[#7B808F]">
                                                0 kanbans
                                            </span>
                                        )}
                                        {selecionado && <Check className="w-3.5 h-3.5 text-[#D97D3D]" />}
                                    </div>
                                </button>
                            );
                        })}

                        {termo && !existeExato && (
                            <button
                                type="button"
                                onClick={() => setOpen(false)}
                                className="w-full text-left px-3 py-2.5 flex items-center gap-2 bg-[#D97D3D]/10 hover:bg-[#D97D3D]/20 text-[#D97D3D] cursor-pointer transition-colors"
                            >
                                <Plus className="w-3.5 h-3.5 shrink-0" />
                                <span className="text-xs font-semibold truncate">
                                    Criar novo molde “{termo}”
                                </span>
                            </button>
                        )}

                        {!filtrados.length && !termo && (
                            <div className="px-3 py-3 text-[11px] text-[#7B808F] leading-relaxed">
                                Nenhum molde cadastrado ainda. Digite um código (ex.: <strong className="text-[#E7E9ED]">KINNER</strong> ou <strong className="text-[#E7E9ED]">OS-1042</strong>) para criar e agrupar.
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
