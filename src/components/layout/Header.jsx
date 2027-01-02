import React, { useEffect, useRef, useState } from 'react';
import {
    Briefcase, Calculator, ChevronDown, Cpu, EyeOff, GripVertical, HelpCircle, LogOut,
    Moon, PanelLeftClose, PanelLeftOpen, Pin, Sun, Table2, Wrench, Zap,
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useAppStore } from '../../store/useAppStore';
import UtilitariosModal, { UTILITARIOS_ITENS } from '../common/UtilitariosModal';
import FilaOfflineModal from '../common/FilaOfflineModal';

const STORAGE_ORDER_KEY = 'edm_utilitarios_order_v1';
const STORAGE_PINNED_KEY = 'edm_utilitarios_pinned_v1';

const UTIL_ICONS = {
    calc: Calculator,
    cnc: Cpu,
    edm: Zap,
    tabelas: Table2,
};

function lerOrdemInicial() {
    const padrao = UTILITARIOS_ITENS.map((u) => u.id);
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_ORDER_KEY) || 'null');
        if (!Array.isArray(saved)) return padrao;
        const validos = saved.filter((id) => padrao.includes(id));
        const faltantes = padrao.filter((id) => !validos.includes(id));
        return [...validos, ...faltantes];
    } catch {
        return padrao;
    }
}

function lerFixadosInicial() {
    const padraoIds = new Set(UTILITARIOS_ITENS.map((u) => u.id));
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_PINNED_KEY) || '[]');
        if (!Array.isArray(saved)) return [];
        return saved.filter((id) => padraoIds.has(id));
    } catch {
        return [];
    }
}

export default function Header({ isSidebarOpen, onMenuToggle }) {
    const { nomeEmpresa, realRole, previewRole, setorPadrao, togglePreviewProgrammer, setPreviewSetor } = useAuthStore();
    const setActiveSector = useAppStore((s) => s.setActiveSector);
    const online = useAppStore((s) => s.online);
    const filaPendente = useAppStore((s) => s.filaPendente);
    const filaErros = useAppStore((s) => s.filaErros);
    const abrirAssistente = useAppStore((s) => s.abrirAssistente);
    const theme = useAppStore((s) => s.theme);
    const toggleTheme = useAppStore((s) => s.toggleTheme);

    const [menuUtilOpen, setMenuUtilOpen] = useState(false);
    const [utilModalTab, setUtilModalTab] = useState(null); // null | 'calc' | 'cnc' | 'edm' | 'tabelas'
    const [ordemUtils, setOrdemUtils] = useState(lerOrdemInicial);
    const [fixadosUtils, setFixadosUtils] = useState(lerFixadosInicial);
    const [dragId, setDragId] = useState(null);
    const [dragOverId, setDragOverId] = useState(null);
    const [redeOpen, setRedeOpen] = useState(false);
    const menuRef = useRef(null);

    useEffect(() => {
        if (!menuUtilOpen) return undefined;
        const onClickFora = (e) => {
            if (menuRef.current && !menuRef.current.contains(e.target)) {
                setMenuUtilOpen(false);
            }
        };
        const onEsc = (e) => {
            if (e.key === 'Escape') setMenuUtilOpen(false);
        };
        document.addEventListener('mousedown', onClickFora);
        document.addEventListener('keydown', onEsc);
        return () => {
            document.removeEventListener('mousedown', onClickFora);
            document.removeEventListener('keydown', onEsc);
        };
    }, [menuUtilOpen]);

    const itensOrdenados = ordemUtils
        .map((id) => UTILITARIOS_ITENS.find((u) => u.id === id))
        .filter(Boolean);

    const itensFixadosOrdenados = itensOrdenados.filter((u) => fixadosUtils.includes(u.id));

    const toggleFixar = (id, e) => {
        e.stopPropagation();
        setFixadosUtils((prev) => {
            const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
            try { localStorage.setItem(STORAGE_PINNED_KEY, JSON.stringify(next)); } catch { /* noop */ }
            return next;
        });
    };

    const reordenar = (fromId, toId) => {
        if (!fromId || !toId || fromId === toId) return;
        setOrdemUtils((prev) => {
            const next = prev.filter((x) => x !== fromId);
            const idx = next.indexOf(toId);
            if (idx === -1) return prev;
            next.splice(idx, 0, fromId);
            try { localStorage.setItem(STORAGE_ORDER_KEY, JSON.stringify(next)); } catch { /* noop */ }
            return next;
        });
    };

    const ordemPadrao = UTILITARIOS_ITENS.map((u) => u.id);
    const temCustomizacaoUtils = fixadosUtils.length > 0 || ordemUtils.some((id, idx) => id !== ordemPadrao[idx]);

    const restaurarPadraoUtils = () => {
        setOrdemUtils(ordemPadrao);
        setFixadosUtils([]);
        try {
            localStorage.removeItem(STORAGE_ORDER_KEY);
            localStorage.removeItem(STORAGE_PINNED_KEY);
        } catch { /* noop */ }
    };

    const abrirUtilitario = (id) => {
        setMenuUtilOpen(false);
        setUtilModalTab(id);
    };

    const totalFila = (filaPendente || 0) + (filaErros || 0);
    const statusRede = filaErros > 0
        ? { cor: 'bg-[#C85558]', label: `CONFLITO · ${filaErros}`, alerta: true }
        : !online
            ? { cor: 'bg-[#C85558]', label: filaPendente > 0 ? `OFFLINE · ${filaPendente}` : 'OFFLINE', alerta: true }
            : filaPendente > 0
                ? { cor: 'bg-[#C99A4A]', label: `SYNC · ${filaPendente}`, alerta: true }
                : { cor: 'bg-[#4A9D74]', label: 'ONLINE', alerta: false };

    return (
        <header className="bg-[#111318] border-b border-[#262A33] sticky top-0 z-50 h-[52px] flex items-center px-3 sm:px-4 md:px-6">
            <div className="w-full flex justify-between items-center gap-2 min-w-0">

                {/* Left side: Menu toggle + Logo */}
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                    <button
                        type="button"
                        onClick={onMenuToggle}
                        className="text-[#7B808F] hover:text-[#E7E9ED] transition-colors p-1.5 rounded-md hover:bg-[#1F232B] cursor-pointer shrink-0"
                        aria-label={isSidebarOpen ? 'Esconder menu lateral' : 'Mostrar menu lateral'}
                        title={isSidebarOpen ? 'Esconder menu lateral' : 'Mostrar menu lateral'}
                    >
                        {isSidebarOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeftOpen className="w-4 h-4" />}
                    </button>

                    <div className="flex items-center gap-2 min-w-0">
                        <div className="w-[26px] h-[26px] rounded-[6px] bg-[#D97D3D] flex items-center justify-center font-['Space_Grotesk'] font-bold text-[#111318] text-[13px] leading-none select-none shrink-0">
                            E
                        </div>
                        <span className={`font-['Space_Grotesk'] font-semibold text-[14px] text-[#E7E9ED] tracking-[0.1px] leading-tight truncate ${realRole === 'admin' && previewRole === 'programmer' ? 'hidden sm:inline' : ''}`}>
                            EDM Lean
                        </span>
                    </div>

                    {nomeEmpresa && (
                        <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 bg-[#181B22] rounded-[6px] border border-[#262A33] max-w-[180px] ml-1">
                            <Briefcase className="w-3 h-3 text-[#7B808F] shrink-0" />
                            <span className="font-mono text-[10px] text-[#9DA2AE] tracking-wider uppercase truncate">
                                {nomeEmpresa}
                            </span>
                        </div>
                    )}

                    {realRole === 'admin' && previewRole === 'programmer' && (
                        <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[#D97D3D]/12 border border-[#D97D3D]/45 shrink-0 ml-1">
                            <span className="hidden lg:inline text-[10.5px] font-semibold text-[#D97D3D] pl-1.5">
                                Prévia:
                            </span>
                            <div className="inline-flex items-center gap-0.5">
                                {[
                                    { id: 'CNC', label: 'CNC' },
                                    { id: 'EDM_FIO', label: 'Fio' },
                                    { id: 'CONVENCIONAL', label: 'Conv.' },
                                ].map((s) => {
                                    const ativo = setorPadrao === s.id;
                                    return (
                                        <button
                                            key={s.id}
                                            type="button"
                                            onClick={() => {
                                                setPreviewSetor(s.id);
                                                setActiveSector(s.id);
                                            }}
                                            className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold transition-colors cursor-pointer ${
                                                ativo
                                                    ? 'bg-[#D97D3D] text-[#111318]'
                                                    : 'text-[#D97D3D] hover:bg-[#D97D3D]/20'
                                            }`}
                                            title={`Testar como programador do setor ${s.label}`}
                                        >
                                            {s.label}
                                        </button>
                                    );
                                })}
                            </div>
                            <button
                                type="button"
                                onClick={() => togglePreviewProgrammer()}
                                className="inline-flex items-center gap-1 pl-1.5 pr-2 py-0.5 ml-0.5 border-l border-[#D97D3D]/35 text-[#D97D3D] hover:text-[#E7E9ED] text-[10.5px] font-semibold transition-colors cursor-pointer"
                                title="Sair da prévia de Programador e voltar para Gestão"
                            >
                                <EyeOff className="w-3 h-3" />
                                <span>Sair</span>
                            </button>
                        </div>
                    )}
                </div>

                {/* Right side: Atalhos fixados + Menu Utilitários + Ajuda + Tema + Rede */}
                <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                    {/* Utilitários fixados pelo usuário (à esquerda de Utilitários) */}
                    {itensFixadosOrdenados.length > 0 && (
                        <div className="hidden sm:flex items-center gap-1 pr-1.5 mr-0.5 border-r border-[#262A33]">
                            {itensFixadosOrdenados.map((item) => {
                                const Icon = UTIL_ICONS[item.id] || Wrench;
                                return (
                                    <button
                                        key={item.id}
                                        type="button"
                                        onClick={() => abrirUtilitario(item.id)}
                                        className="inline-flex items-center gap-1.5 px-2 py-1.5 text-xs font-medium text-[#9DA2AE] hover:text-[#E7E9ED] hover:bg-[#1F232B] rounded-md cursor-pointer transition-colors"
                                        title={`${item.label} — ${item.desc}`}
                                    >
                                        <Icon className="w-3.5 h-3.5 text-[#D97D3D]" />
                                        <span className="hidden xl:inline">{item.label}</span>
                                    </button>
                                );
                            })}
                        </div>
                    )}

                    {/* Botão Utilitários + Janelinha dropdown com drag & pin */}
                    <div className="relative" ref={menuRef}>
                        <button
                            type="button"
                            onClick={() => setMenuUtilOpen((o) => !o)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors ${
                                menuUtilOpen
                                    ? 'bg-[#1F232B] text-[#E7E9ED]'
                                    : 'text-[#7B808F] hover:text-[#E7E9ED] hover:bg-[#1F232B]'
                            }`}
                            aria-label="Utilitários de Ferramentaria"
                            aria-expanded={menuUtilOpen}
                            title="Calculadora, CNC, Eletrofio e Tabelas"
                        >
                            <Wrench className="w-4 h-4 text-[#D97D3D]" />
                            <span className="hidden lg:inline">Utilitários</span>
                            <ChevronDown className={`w-3 h-3 opacity-70 transition-transform ${menuUtilOpen ? 'rotate-180' : ''}`} />
                        </button>

                        {menuUtilOpen && (
                            <div className="fixed left-3 right-3 top-[58px] sm:absolute sm:left-auto sm:right-0 sm:top-auto sm:mt-1.5 sm:w-72 rounded-[10px] border border-[#262A33] bg-[#181B22] shadow-2xl overflow-hidden z-[60]">
                                <div className="px-3 py-2 border-b border-[#262A33] bg-[#1F232B]/70 flex items-center justify-between gap-2">
                                    <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#9DA2AE]">
                                        Utilitários
                                    </span>
                                    {temCustomizacaoUtils ? (
                                        <button
                                            type="button"
                                            onClick={restaurarPadraoUtils}
                                            className="text-[10.5px] font-medium text-[#D97D3D] hover:underline cursor-pointer"
                                            title="Voltar ordem padrão e desfixar todos da barra"
                                        >
                                            Restaurar padrão
                                        </button>
                                    ) : (
                                        <span className="text-[10px] text-[#565B68]">Arraste ou fixe na barra</span>
                                    )}
                                </div>

                                <div className="p-1.5 space-y-1">
                                    {itensOrdenados.map((item) => {
                                        const Icon = UTIL_ICONS[item.id] || Wrench;
                                        const fixado = fixadosUtils.includes(item.id);
                                        const isOver = dragOverId === item.id && dragId !== item.id;
                                        return (
                                            <div
                                                key={item.id}
                                                draggable
                                                onDragStart={() => setDragId(item.id)}
                                                onDragOver={(e) => {
                                                    e.preventDefault();
                                                    if (dragOverId !== item.id) setDragOverId(item.id);
                                                }}
                                                onDrop={(e) => {
                                                    e.preventDefault();
                                                    reordenar(dragId, item.id);
                                                    setDragId(null);
                                                    setDragOverId(null);
                                                }}
                                                onDragEnd={() => {
                                                    setDragId(null);
                                                    setDragOverId(null);
                                                }}
                                                onClick={() => abrirUtilitario(item.id)}
                                                className={`flex items-center gap-2 px-2 py-2 rounded-[7px] cursor-pointer transition-colors group ${
                                                    isOver
                                                        ? 'bg-[#D97D3D]/15 border border-[#D97D3D]/50'
                                                        : 'hover:bg-[#1F232B] border border-transparent'
                                                } ${dragId === item.id ? 'opacity-50' : ''}`}
                                            >
                                                <GripVertical
                                                    className="w-3.5 h-3.5 text-[#565B68] group-hover:text-[#9DA2AE] shrink-0 cursor-grab active:cursor-grabbing"
                                                    onClick={(e) => e.stopPropagation()}
                                                />
                                                <div className="w-7 h-7 rounded-[6px] bg-[#111318] border border-[#262A33] flex items-center justify-center shrink-0">
                                                    <Icon className="w-3.5 h-3.5 text-[#D97D3D]" />
                                                </div>
                                                <div className="min-w-0 flex-1">
                                                    <div className="text-xs font-semibold text-[#E7E9ED] leading-tight">
                                                        {item.label}
                                                    </div>
                                                    <div className="text-[10.5px] text-[#7B808F] truncate">
                                                        {item.desc}
                                                    </div>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={(e) => toggleFixar(item.id, e)}
                                                    className={`p-1.5 rounded-[6px] transition-colors cursor-pointer shrink-0 ${
                                                        fixado
                                                            ? 'text-[#D97D3D] bg-[#D97D3D]/15 hover:bg-[#D97D3D]/25'
                                                            : 'text-[#565B68] hover:text-[#D97D3D] hover:bg-[#D97D3D]/10'
                                                    }`}
                                                    title={fixado ? 'Remover da barra superior' : 'Fixar à esquerda de Utilitários'}
                                                >
                                                    <Pin className={`w-3.5 h-3.5 ${fixado ? 'fill-current' : ''}`} />
                                                </button>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </div>

                    <button
                        type="button"
                        onClick={() => abrirAssistente('ajuda')}
                        className="inline-flex items-center gap-1.5 px-2 py-1.5 text-xs font-medium text-[#7B808F] hover:text-[#E7E9ED] hover:bg-[#1F232B] rounded-md cursor-pointer transition-colors"
                        aria-label="Ajuda"
                        title="Assistente de fábrica e guia"
                    >
                        <HelpCircle className="w-4 h-4" />
                        <span className="hidden xl:inline">Ajuda</span>
                    </button>

                    <button
                        type="button"
                        onClick={toggleTheme}
                        className="inline-flex items-center gap-1.5 px-2 py-1.5 text-xs font-medium text-[#7B808F] hover:text-[#E7E9ED] hover:bg-[#1F232B] rounded-md border border-[#262A33] cursor-pointer transition-colors"
                        aria-label={theme === 'light' ? 'Ativar modo escuro' : 'Ativar modo claro'}
                        title={theme === 'light' ? 'Mudar para modo escuro' : 'Mudar para modo claro'}
                    >
                        {theme === 'light' ? <Moon className="w-3.5 h-3.5 text-[#364052]" /> : <Sun className="w-3.5 h-3.5 text-[#C99A4A]" />}
                        <span className="hidden xl:inline">{theme === 'light' ? 'Escuro' : 'Claro'}</span>
                    </button>

                    <button
                        type="button"
                        onClick={() => setRedeOpen(true)}
                        className={`${statusRede.alerta ? 'flex' : 'hidden sm:flex'} items-center gap-1.5 font-mono text-[10px] tracking-[0.05em] uppercase px-2 py-1 rounded-md border transition-colors cursor-pointer ${
                            statusRede.alerta
                                ? 'border-[#C85558]/40 bg-[#C85558]/10 text-[#E7E9ED]'
                                : 'border-transparent text-[#565B68] hover:text-[#E7E9ED] hover:bg-[#1F232B]'
                        }`}
                        title={!online
                            ? 'Sem conexão — clique para ver a fila offline'
                            : totalFila > 0
                                ? 'Clique para revisar ou sincronizar a fila pendente'
                                : 'Conectado — clique para ver status e snapshot offline'}
                    >
                        <span className={`w-1.5 h-1.5 rounded-full ${statusRede.cor}${!online || filaErros > 0 ? ' animate-pulse' : ''}`} />
                        <span className={statusRede.alerta ? 'inline' : 'hidden md:inline'}>{statusRede.label}</span>
                    </button>

                    {/* Botão Sair no mobile */}
                    <button
                        onClick={() => logout()}
                        className="md:hidden p-1.5 text-[#7B808F] hover:text-[#C85558] hover:bg-[#C85558]/10 rounded-[7px] transition-colors cursor-pointer"
                        aria-label="Sair"
                        type="button"
                    >
                        <LogOut className="w-4 h-4" />
                    </button>
                </div>
            </div>

            <UtilitariosModal
                isOpen={!!utilModalTab}
                initialTab={utilModalTab || 'calc'}
                onClose={() => setUtilModalTab(null)}
            />

            <FilaOfflineModal isOpen={redeOpen} onClose={() => setRedeOpen(false)} />
        </header>
    );
}
