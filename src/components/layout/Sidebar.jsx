import React from 'react';
import {
    LayoutDashboard, ListTodo, Settings, PanelLeftClose, Package,
    History, LogOut, Briefcase, Wrench, Home, ShieldCheck, Code, FolderKanban, Eye, EyeOff,
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useAppStore } from '../../store/useAppStore';
import { setorEfetivoProgramador } from '../../constants/roles';

export default function Sidebar({ isOpen, onClose, activeView, onViewChange }) {
    const { user, role, realRole, previewRole, setorPadrao, logout, togglePreviewProgrammer } = useAuthStore();
    const activeSector = useAppStore((s) => s.activeSector);
    const isAdmin = role === 'admin';
    const isRealAdmin = realRole === 'admin';
    const emPreviaProgramador = isRealAdmin && previewRole === 'programmer';
    const mostrarFerramental = isAdmin || setorEfetivoProgramador(setorPadrao, activeSector) !== 'EDM_FIO';

    const handleTogglePrevia = () => {
        const ativou = togglePreviewProgrammer();
        if (ativou && ['home', 'carteira', 'moldes', 'clientes', 'configuracoes'].includes(activeView)) {
            onViewChange('kanban');
        }
        if (window.innerWidth < 768) onClose();
    };

    const getRoleBadge = () => {
        if (isAdmin) {
            return {
                label: 'Gestão',
                icon: ShieldCheck,
                classes: 'bg-[#1F232B] text-[#E7E9ED] border-[#333844]'
            };
        }
        return {
            label: 'Programador',
            icon: Code,
            classes: 'bg-[#1F232B] text-[#9DA2AE] border-[#333844]'
        };
    };

    const roleBadge = getRoleBadge();
    const RoleIcon = roleBadge.icon;

    const handleNavigate = (view) => {
        onViewChange(view);
        if (typeof window !== 'undefined' && window.innerWidth < 768) {
            onClose();
        }
    };

    return (
        <aside
            aria-hidden={!isOpen}
            className={`fixed top-[52px] left-0 h-[calc(100dvh-52px)] md:sticky md:top-[52px] md:h-[calc(100dvh-52px)] bg-[#111318] border-r border-[#262A33] text-[#E7E9ED] z-40 flex flex-col shrink-0 transition-all duration-200 ease-in-out ${
                isOpen
                    ? 'w-64 translate-x-0 opacity-100 shadow-xl md:shadow-none'
                    : 'w-64 -translate-x-full md:w-0 md:translate-x-0 md:border-r-0 opacity-0 pointer-events-none overflow-hidden'
            }`}
        >
            {/* Lista de Navegação Categorizada */}
            <nav className="p-3 space-y-4 flex-1 overflow-y-auto custom-scrollbar">

                {/* Grupo 1: Operação & Produção */}
                <div className="space-y-0.5">
                    <div className="px-3 pb-2 text-[11px] font-semibold text-[#565B68] uppercase tracking-[0.14em]">
                        Operação & Produção
                    </div>

                    {isAdmin && (
                    <>
                    <button
                        onClick={() => handleNavigate('home')}
                        className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-[7px] text-sm font-medium transition-all border cursor-pointer ${
                            activeView === 'home'
                                ? 'bg-[#1F232B] border-[#333844] text-[#E7E9ED] font-semibold'
                                : 'border-transparent text-[#7B808F] hover:bg-[#181B22] hover:text-[#E7E9ED]'
                        }`}
                    >
                        <Home className="h-[18px] w-[18px] shrink-0 text-[#7B808F]" />
                        <span>Início</span>
                    </button>
                    <button
                        onClick={() => handleNavigate('carteira')}
                        className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-[7px] text-sm font-medium transition-all border cursor-pointer ${
                            activeView === 'carteira'
                                ? 'bg-[#1F232B] border-[#333844] text-[#E7E9ED] font-semibold'
                                : 'border-transparent text-[#7B808F] hover:bg-[#181B22] hover:text-[#E7E9ED]'
                        }`}
                    >
                        <Briefcase className="h-[18px] w-[18px] shrink-0 text-[#7B808F]" />
                        <span>Ordens de Serviço</span>
                    </button>
                    <button
                        onClick={() => handleNavigate('moldes')}
                        className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-[7px] text-sm font-medium transition-all border cursor-pointer ${
                            activeView === 'moldes'
                                ? 'bg-[#1F232B] border-[#D97D3D]/40 text-[#E7E9ED] font-semibold'
                                : 'border-transparent text-[#7B808F] hover:bg-[#181B22] hover:text-[#E7E9ED]'
                        }`}
                    >
                        <FolderKanban className="h-[18px] w-[18px] shrink-0 text-[#D97D3D]" />
                        <span>Moldes</span>
                    </button>
                    </>
                    )}

                    <button
                        onClick={() => handleNavigate('kanban')}
                        className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-[7px] text-sm font-medium transition-all border cursor-pointer ${
                            activeView === 'kanban'
                                ? 'bg-[#1F232B] border-[#333844] text-[#E7E9ED] font-semibold'
                                : 'border-transparent text-[#7B808F] hover:bg-[#181B22] hover:text-[#E7E9ED]'
                        }`}
                    >
                        <ListTodo className="h-[18px] w-[18px] shrink-0 text-[#7B808F]" />
                        <span>Kanban</span>
                    </button>

                    {!isAdmin && (
                    <button
                        onClick={() => handleNavigate('dashboard')}
                        className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-[7px] text-sm font-medium transition-all border cursor-pointer ${
                            activeView === 'dashboard'
                                ? 'bg-[#1F232B] border-[#333844] text-[#E7E9ED] font-semibold'
                                : 'border-transparent text-[#7B808F] hover:bg-[#181B22] hover:text-[#E7E9ED]'
                        }`}
                    >
                        <LayoutDashboard className="h-[18px] w-[18px] shrink-0 text-[#7B808F]" />
                        <span>Indicadores</span>
                    </button>
                    )}

                    <button
                        onClick={() => handleNavigate('registros')}
                        className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-[7px] text-sm font-medium transition-all border cursor-pointer ${
                            activeView === 'registros'
                                ? 'bg-[#1F232B] border-[#333844] text-[#E7E9ED] font-semibold'
                                : 'border-transparent text-[#7B808F] hover:bg-[#181B22] hover:text-[#E7E9ED]'
                        }`}
                    >
                        <History className="h-[18px] w-[18px] shrink-0 text-[#7B808F]" />
                        <span>Histórico de O.S.</span>
                    </button>

                    <button
                        onClick={() => handleNavigate('estoque')}
                        className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-[7px] text-sm font-medium transition-all border cursor-pointer ${
                            activeView === 'estoque'
                                ? 'bg-[#1F232B] border-[#333844] text-[#E7E9ED] font-semibold'
                                : 'border-transparent text-[#7B808F] hover:bg-[#181B22] hover:text-[#E7E9ED]'
                        }`}
                    >
                        <Package className="h-[18px] w-[18px] shrink-0 text-[#7B808F]" />
                        <span>Insumos</span>
                    </button>

                    {mostrarFerramental && (
                    <button
                        onClick={() => handleNavigate('ferramental')}
                        className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-[7px] text-sm font-medium transition-all border cursor-pointer ${
                            activeView === 'ferramental'
                                ? 'bg-[#1F232B] border-[#333844] text-[#E7E9ED] font-semibold'
                                : 'border-transparent text-[#7B808F] hover:bg-[#181B22] hover:text-[#E7E9ED]'
                        }`}
                    >
                        <Wrench className="h-[18px] w-[18px] shrink-0 text-[#7B808F]" />
                        <span>Ferramental</span>
                    </button>
                    )}

                    {isAdmin && (
                    <button
                        onClick={() => handleNavigate('clientes')}
                        className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-[7px] text-sm font-medium transition-all border cursor-pointer ${
                            activeView === 'clientes'
                                ? 'bg-[#1F232B] border-[#333844] text-[#E7E9ED] font-semibold'
                                : 'border-transparent text-[#7B808F] hover:bg-[#181B22] hover:text-[#E7E9ED]'
                        }`}
                    >
                        <Briefcase className="h-[18px] w-[18px] shrink-0 text-[#7B808F]" />
                        <span>Clientes &amp; Fornecedores</span>
                    </button>
                    )}
                </div>

                {/* Grupo 2: Gestão Executiva */}
                {isAdmin && (
                    <div className="space-y-0.5 pt-3 border-t border-[#262A33]">
                        <div className="px-3 pb-2 text-[11px] font-semibold text-[#565B68] uppercase tracking-[0.14em] flex items-center justify-between">
                            <span>Gestão & Estratégia</span>
                            <span className="text-[8px] bg-[#1F232B] text-[#9DA2AE] px-1.5 py-0.5 rounded-[4px] font-mono">
                                ADMIN
                            </span>
                        </div>

                        <button
                            onClick={() => handleNavigate('dashboard')}
                            className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-[7px] text-sm font-medium transition-all border cursor-pointer ${
                                activeView === 'dashboard'
                                    ? 'bg-[#1F232B] border-[#333844] text-[#E7E9ED] font-semibold'
                                    : 'border-transparent text-[#7B808F] hover:bg-[#181B22] hover:text-[#E7E9ED]'
                            }`}
                        >
                            <LayoutDashboard className="h-[18px] w-[18px] shrink-0 text-[#7B808F]" />
                            <span>Indicadores</span>
                        </button>

                        <button
                            onClick={() => handleNavigate('configuracoes')}
                            className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-[7px] text-sm font-medium transition-all border cursor-pointer ${
                                activeView === 'configuracoes'
                                    ? 'bg-[#1F232B] border-[#333844] text-[#E7E9ED] font-semibold'
                                    : 'border-transparent text-[#7B808F] hover:bg-[#181B22] hover:text-[#E7E9ED]'
                            }`}
                        >
                            <Settings className="h-[18px] w-[18px] shrink-0 text-[#7B808F]" />
                            <span>Configurações</span>
                        </button>
                    </div>
                )}
            </nav>

            {/* Footer: Perfil do Usuário + Logout */}
            <div className="p-3 border-t border-[#262A33] bg-[#181B22] safe-area-bottom space-y-2.5">
                <div className="flex items-center gap-2.5 px-1">
                    <div className="w-8 h-8 rounded-[7px] bg-[#1F232B] border border-[#333844] flex items-center justify-center font-semibold text-xs text-[#E7E9ED] shrink-0 font-['Space_Grotesk']">
                        {user?.email ? user.email.charAt(0).toUpperCase() : (isAdmin ? 'G' : 'P')}
                    </div>
                    <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-[#E7E9ED] truncate leading-tight" title={user?.email || undefined}>
                            {user?.email || (isAdmin ? 'Gestor' : 'Programador')}
                        </p>
                        <div className="flex items-center gap-1.5 mt-1">
                            <span className={`inline-flex items-center gap-1 text-[9px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded-[5px] border ${roleBadge.classes}`}>
                                <RoleIcon className="w-2.5 h-2.5" />
                                {roleBadge.label}
                            </span>
                        </div>
                    </div>
                </div>
                {isRealAdmin && (
                    <button
                        type="button"
                        onClick={handleTogglePrevia}
                        className={`w-full flex items-center gap-2 justify-center p-2 rounded-[7px] transition-colors font-semibold text-xs border active:scale-[0.98] cursor-pointer ${
                            emPreviaProgramador
                                ? 'border-[#D97D3D] bg-[#D97D3D] text-[#111318] hover:bg-[#c46d32]'
                                : 'border-[#333844] bg-[#111318] text-[#9DA2AE] hover:text-[#D97D3D] hover:border-[#D97D3D]/50'
                        }`}
                        title={emPreviaProgramador ? 'Voltar para visão completa de Gestão' : 'Simular a interface como um Programador (sem custos nem menus de admin)'}
                    >
                        {emPreviaProgramador ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        {emPreviaProgramador ? 'Voltar para Gestão' : 'Ver como Programador'}
                    </button>
                )}
                <button
                    type="button"
                    onClick={() => logout()}
                    className="w-full flex items-center gap-2 justify-center p-2 rounded-[7px] transition-colors font-medium text-xs border border-[#333844] bg-[#111318] text-[#7B808F] hover:text-[#C85558] hover:border-[#C85558]/40 active:scale-[0.98] cursor-pointer"
                >
                    <LogOut className="w-3.5 h-3.5" />
                    Sair do Sistema
                </button>
                <div className="text-[10px] text-center text-[#565B68] font-mono">
                    EDM LEAN &copy; 2026
                </div>
            </div>
        </aside>
    );
}
