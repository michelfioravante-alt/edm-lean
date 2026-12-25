import React, { useState } from 'react';
import {
    Briefcase, Calculator, FileSpreadsheet, HelpCircle, LogOut,
    Moon, PanelLeftClose, PanelLeftOpen, Sun,
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useAppStore } from '../../store/useAppStore';
import ExportarDadosModal from '../common/ExportarDadosModal';
import Modal from '../common/Modal';
import CalculadoraTempoModal from '../common/CalculadoraTempoModal';

export default function Header({ isSidebarOpen, onMenuToggle }) {
    const { nomeEmpresa, logout } = useAuthStore();
    const online = useAppStore((s) => s.online);
    const filaPendente = useAppStore((s) => s.filaPendente);
    const abrirAssistente = useAppStore((s) => s.abrirAssistente);
    const theme = useAppStore((s) => s.theme);
    const toggleTheme = useAppStore((s) => s.toggleTheme);
    const [exportOpen, setExportOpen] = useState(false);
    const [calcOpen, setCalcOpen] = useState(false);

    const statusRede = !online
        ? { cor: 'bg-[#C85558]', label: filaPendente > 0 ? `OFFLINE · ${filaPendente}` : 'OFFLINE' }
        : filaPendente > 0
            ? { cor: 'bg-[#C99A4A]', label: `SYNC · ${filaPendente}` }
            : { cor: 'bg-[#4A9D74]', label: 'ONLINE' };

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
                        <div className="flex flex-col min-w-0">
                            <span className="font-['Space_Grotesk'] font-semibold text-[14px] text-[#E7E9ED] tracking-[0.1px] leading-tight truncate">
                                EDM Lean
                            </span>
                            <span className="hidden sm:block text-[9.5px] text-[#565B68] font-medium tracking-[1.2px] uppercase leading-none mt-0.5">
                                SHOP FLOOR OS
                            </span>
                        </div>
                    </div>

                    {nomeEmpresa && (
                        <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 bg-[#181B22] rounded-[6px] border border-[#262A33] max-w-[180px] ml-1">
                            <Briefcase className="w-3 h-3 text-[#7B808F] shrink-0" />
                            <span className="font-mono text-[10px] text-[#9DA2AE] tracking-wider uppercase truncate">
                                {nomeEmpresa}
                            </span>
                        </div>
                    )}
                </div>

                {/* Right side: Ferramentas rápidas + Tema + Rede + Sair mobile */}
                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                    <button
                        type="button"
                        onClick={() => setCalcOpen(true)}
                        className="inline-flex items-center gap-1.5 px-2 py-1.5 text-xs font-medium text-[#7B808F] hover:text-[#E7E9ED] hover:bg-[#1F232B] rounded-md cursor-pointer transition-colors"
                        aria-label="Calculadora EDM"
                        title="Calculadora de tempo e custo EDM"
                    >
                        <Calculator className="w-4 h-4 text-[#D97D3D]" />
                        <span className="hidden lg:inline">Calculadora</span>
                    </button>

                    <button
                        type="button"
                        onClick={() => setExportOpen(true)}
                        className="inline-flex items-center gap-1.5 px-2 py-1.5 text-xs font-medium text-[#7B808F] hover:text-[#E7E9ED] hover:bg-[#1F232B] rounded-md cursor-pointer transition-colors"
                        aria-label="Exportar dados"
                        title="Exportar relatório em Excel / CSV"
                    >
                        <FileSpreadsheet className="w-4 h-4" />
                        <span className="hidden lg:inline">Exportar</span>
                    </button>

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

                    <div
                        className="hidden sm:flex items-center gap-1.5 font-mono text-[10px] text-[#565B68] tracking-[0.05em] uppercase pl-1"
                        title={!online ? 'Sem conexão — movimentos e pausas ficam na fila' : filaPendente > 0 ? 'Sincronizando ações pendentes' : 'Conectado'}
                    >
                        <span className={`w-1.5 h-1.5 rounded-full ${statusRede.cor}${!online ? ' animate-pulse' : ''}`} />
                        <span className="hidden md:inline">{statusRede.label}</span>
                    </div>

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

            <ExportarDadosModal open={exportOpen} onClose={() => setExportOpen(false)} />

            <Modal isOpen={calcOpen} onClose={() => setCalcOpen(false)} title="Calculadora EDM (Simulador Rápido)" maxWidth="max-w-lg" noScroll>
                <CalculadoraTempoModal onClose={() => setCalcOpen(false)} />
            </Modal>
        </header>
    );
}
