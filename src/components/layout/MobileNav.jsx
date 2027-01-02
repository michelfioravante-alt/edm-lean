import React, { useEffect, useMemo, useState } from 'react';
import {
    Home, ListTodo, LayoutDashboard, History, Package, Briefcase,
    Settings, Wrench, FolderKanban, MoreHorizontal, X,
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useAppStore } from '../../store/useAppStore';
import { setorEfetivoProgramador } from '../../constants/roles';

function navPorPapel(role, mostrarFerramental) {
    if (role === 'admin') {
        return {
            primary: [
                { id: 'home', label: 'Início', icon: Home },
                { id: 'kanban', label: 'Kanban', icon: ListTodo },
                { id: 'moldes', label: 'Moldes', icon: FolderKanban },
                { id: 'estoque', label: 'Insumos', icon: Package },
            ],
            more: [
                { id: 'carteira', label: 'Ordens de Serviço', icon: Briefcase },
                { id: 'dashboard', label: 'Indicadores', icon: LayoutDashboard },
                { id: 'registros', label: 'Histórico de O.S.', icon: History },
                { id: 'ferramental', label: 'Ferramental', icon: Wrench },
                { id: 'clientes', label: 'Clientes', icon: Briefcase },
                { id: 'configuracoes', label: 'Configurações', icon: Settings },
            ],
        };
    }
    return {
        primary: [
            { id: 'home', label: 'Início', icon: Home },
            { id: 'kanban', label: 'Kanban', icon: ListTodo },
            { id: 'estoque', label: 'Insumos', icon: Package },
            { id: 'dashboard', label: 'Indicadores', icon: LayoutDashboard },
        ],
        more: [
            { id: 'registros', label: 'Histórico de O.S.', icon: History },
            ...(mostrarFerramental ? [{ id: 'ferramental', label: 'Ferramental', icon: Wrench }] : []),
        ],
    };
}

/**
 * Barra inferior mobile fixa e previsível: sempre troca de tela (nunca muda de forma).
 * As colunas do Kanban (Fila / Setup / Corte / Insp. / OK) ficam no topo do próprio Kanban.
 */
export default function MobileNav({ activeView, onViewChange, role }) {
    const [maisAberto, setMaisAberto] = useState(false);
    const setorPadrao = useAuthStore((s) => s.setorPadrao);
    const activeSector = useAppStore((s) => s.activeSector);
    const mostrarFerramental = role === 'admin' || setorEfetivoProgramador(setorPadrao, activeSector) !== 'EDM_FIO';

    const { primary, more } = useMemo(() => navPorPapel(role, mostrarFerramental), [role, mostrarFerramental]);
    const idsMais = useMemo(() => new Set(more.map((i) => i.id)), [more]);
    const maisAtivo = idsMais.has(activeView);

    useEffect(() => {
        setMaisAberto(false);
    }, [activeView]);

    const irPara = (id) => {
        onViewChange(id);
        setMaisAberto(false);
    };

    return (
        <>
            {maisAberto && more.length > 0 && (
                <div className="md:hidden fixed inset-0 z-[55] flex flex-col justify-end">
                    <button
                        type="button"
                        className="absolute inset-0 bg-black/55 backdrop-blur-[2px] cursor-pointer"
                        aria-label="Fechar menu"
                        onClick={() => setMaisAberto(false)}
                    />
                    <div
                        className="relative bg-[#181B22] border-t border-[#262A33] rounded-t-2xl shadow-2xl px-3 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] animate-in slide-in-from-bottom-4 duration-200"
                        role="dialog"
                        aria-label="Mais telas"
                    >
                        <div className="flex items-center justify-between px-1 mb-2.5">
                            <div>
                                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#565B68]">Navegação</p>
                                <p className="text-sm font-semibold text-[#E7E9ED]">Mais telas</p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setMaisAberto(false)}
                                className="p-2 rounded-lg text-[#7B808F] hover:bg-[#1F232B] hover:text-[#E7E9ED] cursor-pointer"
                                aria-label="Fechar"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                        <div className="grid grid-cols-2 gap-2 mb-2">
                            {more.map((item) => {
                                const Icon = item.icon;
                                const ativo = activeView === item.id;
                                return (
                                    <button
                                        key={item.id}
                                        type="button"
                                        onClick={() => irPara(item.id)}
                                        className={`flex items-center gap-2.5 px-3 py-3 rounded-xl border text-left transition-colors cursor-pointer ${
                                            ativo
                                                ? 'bg-[#1F232B] border-[#D97D3D]/50 text-[#E7E9ED]'
                                                : 'bg-[#111318]/80 border-[#262A33] text-[#9DA2AE] hover:border-[#333844] hover:text-[#E7E9ED]'
                                        }`}
                                    >
                                        <Icon className={`w-4 h-4 shrink-0 ${ativo ? 'text-[#D97D3D]' : ''}`} />
                                        <span className="text-xs font-medium leading-tight">{item.label}</span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </div>
            )}

            <nav
                aria-label="Navegação principal"
                className="md:hidden fixed bottom-0 left-0 right-0 bg-[#181B22]/95 backdrop-blur-md border-t border-[#262A33] px-1 pt-0.5 pb-[max(0.35rem,env(safe-area-inset-bottom))] z-50 flex justify-around items-stretch min-h-[58px] shadow-[0_-8px_24px_rgba(0,0,0,0.3)]"
            >
                {primary.map((item) => {
                    const Icon = item.icon;
                    const ativo = activeView === item.id && !maisAberto;
                    return (
                        <button
                            key={item.id}
                            type="button"
                            onClick={() => irPara(item.id)}
                            className={`relative flex flex-col items-center justify-center flex-1 min-w-0 py-1.5 gap-1 transition-colors cursor-pointer ${
                                ativo ? 'text-[#D97D3D]' : 'text-[#7B808F]'
                            }`}
                        >
                            {ativo && (
                                <span className="absolute top-0 left-1/4 right-1/4 h-[2px] rounded-full bg-[#D97D3D]" />
                            )}
                            <Icon className={`w-[18px] h-[18px] ${ativo ? 'stroke-[2.2]' : 'stroke-[1.7]'}`} />
                            <span className={`text-[10px] tracking-tight leading-none truncate max-w-full px-0.5 ${ativo ? 'font-semibold' : 'font-medium'}`}>
                                {item.label}
                            </span>
                        </button>
                    );
                })}
                {more.length > 0 && (
                    <button
                        type="button"
                        onClick={() => setMaisAberto((prev) => !prev)}
                        className={`relative flex flex-col items-center justify-center flex-1 min-w-0 py-1.5 gap-1 transition-colors cursor-pointer ${
                            maisAtivo || maisAberto ? 'text-[#D97D3D]' : 'text-[#7B808F]'
                        }`}
                    >
                        {(maisAtivo || maisAberto) && (
                            <span className="absolute top-0 left-1/4 right-1/4 h-[2px] rounded-full bg-[#D97D3D]" />
                        )}
                        <MoreHorizontal className={`w-[18px] h-[18px] ${maisAtivo || maisAberto ? 'stroke-[2.2]' : 'stroke-[1.7]'}`} />
                        <span className={`text-[10px] tracking-tight leading-none ${maisAtivo || maisAberto ? 'font-semibold' : 'font-medium'}`}>
                            Mais
                        </span>
                    </button>
                )}
            </nav>
        </>
    );
}
