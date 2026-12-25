import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search, X } from 'lucide-react';

function extractText(node) {
    if (node == null || typeof node === 'boolean') return '';
    if (typeof node === 'string' || typeof node === 'number') return String(node);
    if (Array.isArray(node)) return node.map(extractText).join('');
    if (React.isValidElement(node)) return extractText(node.props?.children);
    return '';
}

function parseOptionsFromChildren(children) {
    const items = [];
    React.Children.forEach(children, (child) => {
        if (!React.isValidElement(child)) return;
        if (child.type === 'optgroup') {
            const groupLabel = child.props?.label || '';
            React.Children.forEach(child.props?.children, (opt) => {
                if (!React.isValidElement(opt) || opt.type !== 'option') return;
                const label = extractText(opt.props?.children);
                const val = opt.props?.value !== undefined ? String(opt.props.value) : label;
                items.push({
                    value: val,
                    label,
                    disabled: !!opt.props?.disabled,
                    group: groupLabel,
                });
            });
            return;
        }
        if (child.type === 'option') {
            const label = extractText(child.props?.children);
            const val = child.props?.value !== undefined ? String(child.props.value) : label;
            items.push({
                value: val,
                label,
                disabled: !!child.props?.disabled,
                group: '',
            });
            return;
        }
        if (child.type === React.Fragment) {
            items.push(...parseOptionsFromChildren(child.props?.children));
        }
    });
    return items;
}

/**
 * Select customizado no layout da aplicação (substitui o picker nativo do Android/desktop):
 * - Mobile (< 768px): Bottom Sheet elegante com busca automática (quando > 7 opções) e itens tocáveis.
 * - Desktop (>= 768px): Popover via Portal (nunca cortado por modais), com posicionamento inteligente e teclado.
 * - Drop-in para <select>: aceita <option>/<optgroup> como children OU prop `options`, além de `value`, `onChange`, `required`, `disabled`.
 */
export default function AppSelect({
    value,
    defaultValue,
    onChange,
    children,
    options: optionsProp,
    className = '',
    disabled = false,
    required = false,
    placeholder,
    name,
    id,
    title,
    'aria-label': ariaLabel,
    sheetTitle,
}) {
    const [open, setOpen] = useState(false);
    const [busca, setBusca] = useState('');
    const [isMobile, setIsMobile] = useState(() => (typeof window !== 'undefined' ? window.innerWidth < 768 : false));
    const [rect, setRect] = useState(null);
    const [highlightIdx, setHighlightIdx] = useState(-1);

    const triggerRef = useRef(null);
    const listRef = useRef(null);
    const searchRef = useRef(null);

    const options = useMemo(() => {
        if (Array.isArray(optionsProp)) {
            return optionsProp.map((o) => ({
                value: String(o.value ?? ''),
                label: String(o.label ?? o.value ?? ''),
                disabled: !!o.disabled,
                group: o.group || '',
            }));
        }
        return parseOptionsFromChildren(children);
    }, [optionsProp, children]);

    const currentValue = value !== undefined ? String(value ?? '') : String(defaultValue ?? '');
    const selectedOption = options.find((o) => o.value === currentValue);
    const isPlaceholder = !selectedOption || (selectedOption.disabled && selectedOption.value === '');
    const displayLabel = selectedOption?.label || placeholder || options[0]?.label || 'Selecione...';

    const showSearch = options.filter((o) => !o.disabled).length > 7;
    const filteredOptions = useMemo(() => {
        const q = busca.trim().toLowerCase();
        if (!q) return options;
        return options.filter((o) =>
            o.label.toLowerCase().includes(q) || (o.group && o.group.toLowerCase().includes(q))
        );
    }, [options, busca]);

    const updateRect = () => {
        if (!triggerRef.current) return;
        const r = triggerRef.current.getBoundingClientRect();
        const mobile = window.innerWidth < 768;
        setIsMobile(mobile);
        setRect(r);
    };

    const abrir = () => {
        if (disabled) return;
        updateRect();
        setBusca('');
        const idx = options.findIndex((o) => o.value === currentValue && !o.disabled);
        setHighlightIdx(idx >= 0 ? idx : options.findIndex((o) => !o.disabled));
        setOpen(true);
    };

    const fechar = () => {
        setOpen(false);
        setBusca('');
    };

    const selecionar = (opt) => {
        if (!opt || opt.disabled) return;
        if (onChange) {
            onChange({
                target: { value: opt.value, name: name || '' },
                currentTarget: { value: opt.value, name: name || '' },
            });
        }
        fechar();
    };

    useEffect(() => {
        if (!open) return;
        const onKey = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                fechar();
                triggerRef.current?.focus();
            } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setHighlightIdx((prev) => {
                    for (let i = prev + 1; i < filteredOptions.length; i++) {
                        if (!filteredOptions[i].disabled) return i;
                    }
                    return prev;
                });
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setHighlightIdx((prev) => {
                    for (let i = prev - 1; i >= 0; i--) {
                        if (!filteredOptions[i].disabled) return i;
                    }
                    return prev;
                });
            } else if (e.key === 'Enter') {
                if (highlightIdx >= 0 && filteredOptions[highlightIdx] && !filteredOptions[highlightIdx].disabled) {
                    e.preventDefault();
                    selecionar(filteredOptions[highlightIdx]);
                }
            }
        };
        const onResizeOrScroll = () => updateRect();
        window.addEventListener('keydown', onKey);
        window.addEventListener('resize', onResizeOrScroll);
        window.addEventListener('scroll', onResizeOrScroll, true);
        if (showSearch && !isMobile) {
            setTimeout(() => searchRef.current?.focus(), 30);
        }
        return () => {
            window.removeEventListener('keydown', onKey);
            window.removeEventListener('resize', onResizeOrScroll);
            window.removeEventListener('scroll', onResizeOrScroll, true);
        };
    }, [open, filteredOptions, highlightIdx, showSearch, isMobile]);

    // Trava scroll do body quando bottom sheet mobile está aberto
    useEffect(() => {
        if (!open || !isMobile) return;
        const prev = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            document.body.style.overflow = prev;
        };
    }, [open, isMobile]);

    // Calcula posição do popover desktop (abre para cima se faltar espaço embaixo)
    const desktopStyle = useMemo(() => {
        if (!rect || isMobile) return {};
        const spaceBelow = window.innerHeight - rect.bottom - 12;
        const spaceAbove = rect.top - 12;
        const openUp = spaceBelow < 220 && spaceAbove > spaceBelow;
        const width = Math.min(Math.max(rect.width, 180), window.innerWidth - 24);
        const left = Math.min(Math.max(12, rect.left), window.innerWidth - width - 12);
        const maxHeight = Math.min(300, Math.max(140, (openUp ? spaceAbove : spaceBelow) - 8));
        return openUp
            ? { position: 'fixed', left, bottom: window.innerHeight - rect.top + 6, width, maxHeight }
            : { position: 'fixed', left, top: rect.bottom + 6, width, maxHeight };
    }, [rect, isMobile]);

    // Agrupa opções se houver optgroup
    const renderOpcoes = () => {
        if (filteredOptions.length === 0) {
            return (
                <div className="px-3 py-5 text-center text-xs text-[#7B808F]">
                    Nenhuma opção encontrada.
                </div>
            );
        }
        let lastGroup = null;
        return filteredOptions.map((opt, idx) => {
            const isSelected = opt.value === currentValue;
            const isHighlighted = idx === highlightIdx;
            const showGroupHeader = opt.group && opt.group !== lastGroup;
            lastGroup = opt.group;

            // Esconde placeholders desabilitados da lista clicável se já existem outras opções reais
            if (opt.disabled && opt.value === '' && options.length > 1) {
                return null;
            }

            return (
                <React.Fragment key={`${opt.group}-${opt.value}-${idx}`}>
                    {showGroupHeader && (
                        <div className="px-3 pt-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#565B68]">
                            {opt.group}
                        </div>
                    )}
                    <button
                        type="button"
                        disabled={opt.disabled}
                        onClick={() => selecionar(opt)}
                        onMouseEnter={() => !opt.disabled && setHighlightIdx(idx)}
                        className={`w-full text-left flex items-center justify-between gap-2 px-3 ${
                            isMobile ? 'py-3 min-h-[46px] text-sm' : 'py-2 text-xs'
                        } transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                            isSelected
                                ? 'bg-[#D97D3D]/15 text-[#E7E9ED] font-semibold'
                                : isHighlighted
                                    ? 'bg-[#1F232B] text-[#E7E9ED]'
                                    : 'text-[#9DA2AE] hover:bg-[#1F232B] hover:text-[#E7E9ED]'
                        }`}
                    >
                        <span className="truncate">{opt.label}</span>
                        {isSelected && <Check className="w-4 h-4 text-[#D97D3D] shrink-0" />}
                    </button>
                </React.Fragment>
            );
        });
    };

    // Remove [color-scheme:dark] e separa classes de posicionamento externo (wrapper) das do botão
    const tokens = (className || '').replace(/\[color-scheme:dark\]/g, '').trim().split(/\s+/).filter(Boolean);
    const wrapperTokens = [];
    const buttonTokens = [];
    for (const t of tokens) {
        if (/^(flex-1|grow|shrink-0|self-|m[tblrxy]?-|sm:w-|md:w-|lg:w-|w-full|max-w-|min-w-)/.test(t)) {
            wrapperTokens.push(t);
        } else {
            buttonTokens.push(t);
        }
    }
    const hasWidthOrFlex = wrapperTokens.some((t) => /^(w-full|flex-1|grow|sm:w-|md:w-|lg:w-)/.test(t));
    const wrapperClass = `relative ${hasWidthOrFlex ? 'min-w-0' : 'inline-block max-w-full'} ${wrapperTokens.join(' ')}`.trim();
    const buttonClass = buttonTokens.join(' ');
    const tituloSheet = sheetTitle || ariaLabel || title || (placeholder || 'Selecionar opção');

    return (
        <div className={wrapperClass}>
            {/* Input invisível para manter validação nativa `required` de formulários */}
            {required && (
                <input
                    tabIndex={-1}
                    aria-hidden="true"
                    value={currentValue}
                    onChange={() => {}}
                    required
                    disabled={disabled}
                    className="sr-only pointer-events-none"
                    style={{ position: 'absolute', bottom: 0, left: '50%', width: 1, height: 1, opacity: 0 }}
                />
            )}

            <button
                ref={triggerRef}
                id={id}
                type="button"
                disabled={disabled}
                aria-haspopup="listbox"
                aria-expanded={open}
                aria-label={ariaLabel}
                title={title}
                onClick={() => (open ? fechar() : abrir())}
                className={`w-full flex items-center justify-between gap-2 text-left cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors ${buttonClass} ${
                    open ? 'border-[#D97D3D] ring-1 ring-[#D97D3D]/30' : ''
                }`}
            >
                <span className={`truncate flex-1 min-w-0 ${isPlaceholder ? 'text-[#7B808F] font-normal' : ''}`}>
                    {displayLabel}
                </span>
                <ChevronDown
                    className={`w-4 h-4 text-[#7B808F] shrink-0 transition-transform duration-150 ${open ? 'rotate-180 text-[#D97D3D]' : ''}`}
                />
            </button>

            {open && typeof document !== 'undefined' && createPortal(
                isMobile ? (
                    /* BOTTOM SHEET MOBILE — 100% no layout da app, zero picker nativo feio do Android */
                    <div className="fixed inset-0 z-[140] flex flex-col justify-end">
                        <button
                            type="button"
                            aria-label="Fechar seleção"
                            onClick={fechar}
                            className="absolute inset-0 bg-black/55 backdrop-blur-[2px] cursor-pointer"
                        />
                        <div
                            role="listbox"
                            className="relative z-10 bg-[#181B22] border-t border-[#262A33] rounded-t-2xl shadow-2xl flex flex-col max-h-[75vh] pb-[max(0.75rem,env(safe-area-inset-bottom))] animate-in slide-in-from-bottom-4 duration-150"
                        >
                            {/* Handle */}
                            <div className="flex justify-center pt-2.5 pb-1">
                                <span className="w-10 h-1 rounded-full bg-[#333844]" />
                            </div>
                            {/* Cabeçalho */}
                            <div className="flex items-center justify-between gap-2 px-4 py-2 border-b border-[#262A33]">
                                <span className="font-['Space_Grotesk'] text-sm font-semibold text-[#E7E9ED] truncate">
                                    {tituloSheet}
                                </span>
                                <button
                                    type="button"
                                    onClick={fechar}
                                    className="p-1.5 rounded-lg text-[#7B808F] hover:bg-[#1F232B] hover:text-[#E7E9ED] cursor-pointer"
                                    aria-label="Fechar"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>
                            {/* Busca quando lista é longa */}
                            {showSearch && (
                                <div className="px-3 py-2 border-b border-[#262A33]">
                                    <div className="relative">
                                        <Search className="w-3.5 h-3.5 text-[#7B808F] absolute left-3 top-1/2 -translate-y-1/2" />
                                        <input
                                            ref={searchRef}
                                            type="text"
                                            value={busca}
                                            onChange={(e) => setBusca(e.target.value)}
                                            placeholder="Buscar opção..."
                                            className="w-full pl-8 pr-3 py-2 rounded-lg border border-[#262A33] bg-[#111318] text-xs text-[#E7E9ED] placeholder-[#565B68] focus:outline-none focus:border-[#D97D3D]"
                                        />
                                    </div>
                                </div>
                            )}
                            {/* Lista rolável */}
                            <div ref={listRef} className="overflow-y-auto divide-y divide-[#262A33]/60">
                                {renderOpcoes()}
                            </div>
                        </div>
                    </div>
                ) : (
                    /* POPOVER DESKTOP via Portal */
                    <>
                        <div
                            className="fixed inset-0 z-[139]"
                            onClick={fechar}
                        />
                        <div
                            role="listbox"
                            style={desktopStyle}
                            className="z-[140] bg-[#181B22] border border-[#333844] rounded-xl shadow-2xl flex flex-col overflow-hidden"
                        >
                            {showSearch && (
                                <div className="p-2 border-b border-[#262A33] shrink-0">
                                    <div className="relative">
                                        <Search className="w-3.5 h-3.5 text-[#7B808F] absolute left-2.5 top-1/2 -translate-y-1/2" />
                                        <input
                                            ref={searchRef}
                                            type="text"
                                            value={busca}
                                            onChange={(e) => setBusca(e.target.value)}
                                            placeholder="Filtrar..."
                                            className="w-full pl-7 pr-2.5 py-1.5 rounded-md border border-[#262A33] bg-[#111318] text-xs text-[#E7E9ED] placeholder-[#565B68] focus:outline-none focus:border-[#D97D3D]"
                                        />
                                    </div>
                                </div>
                            )}
                            <div ref={listRef} className="overflow-y-auto custom-scrollbar py-1">
                                {renderOpcoes()}
                            </div>
                        </div>
                    </>
                ),
                document.body
            )}
        </div>
    );
}
