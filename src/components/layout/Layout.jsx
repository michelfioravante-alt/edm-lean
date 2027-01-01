import React, { useState, useEffect } from 'react';
import Header from './Header';
import Sidebar from './Sidebar';
import MobileNav from './MobileNav';
import AssistenteFabrica from '../common/AssistenteFabrica';
import FimTurnoMonitor from '../common/FimTurnoMonitor';
import { useAppStore } from '../../store/useAppStore';
import { useAuthStore } from '../../store/useAuthStore';

// Polling de fallback (reduzido para economizar egress no Supabase).
// Quando Realtime está ativo, 30s é suficiente; quando não está, ainda evita dados muito atrasados.
const KANBAN_POLL_INTERVAL_MS = 30000;

export default function Layout({ children, activeView, onViewChange }) {
    const [isSidebarOpen, setIsSidebarOpen] = useState(() => {
        if (typeof window === 'undefined') return true;
        return window.innerWidth >= 768;
    });
    const { role, empresaId } = useAuthStore();
    const { fetchMaquinas, fetchOperadores, fetchConfiguracoes, fetchEstoque, fetchFerramental, fetchProgramadores, fetchHistoricoConsumiveis, fetchHistoricoQuebrasEstoque, fetchFerramentasMaquina, fetchAutoKanbans, fetchUsuarios, fetchClientes, fetchMoldes, fetchFornecedores } = useAppStore();

    // Carrega todos os dados ao ter empresaId disponível
    useEffect(() => {
        if (!empresaId) return;

        const store = useAppStore.getState();
        // Hidrata instantaneamente do snapshot local (permite abrir/F5 mesmo sem internet)
        const tinhaSnapshot = store.hidratarSnapshotOffline(empresaId);
        if (!tinhaSnapshot) {
            useAppStore.setState({ recursosCarregados: false, configCarregada: false });
        }

        const carregarBase = async () => {
            await Promise.all([
                fetchConfiguracoes(),
                fetchMaquinas(),
                fetchOperadores(),
                fetchAutoKanbans(),
            ]);
            useAppStore.setState({ recursosCarregados: true });
            // Processa rotinas automáticas só depois de carregar máquinas e agendamentos do banco
            if (useAppStore.getState().online) {
                useAppStore.getState().processarKanbansAutomaticos().catch(() => {});
            }
        };
        carregarBase();

        fetchProgramadores();
        fetchEstoque();
        fetchFerramental().catch(() => {});
        fetchHistoricoConsumiveis();
        fetchHistoricoQuebrasEstoque();
        fetchFerramentasMaquina();
        fetchUsuarios();
        fetchClientes();
        fetchMoldes();
        fetchFornecedores();
        store.initNetworkWatch();
        store.fetchKanbanDadosInicial();
    }, [empresaId]);

    // Realtime + reconexão ao voltar de aba/foco
    useEffect(() => {
        if (!role || !useAuthStore.getState().empresaId) return;

        const store = useAppStore.getState();
        store.initNetworkWatch();
        store.subscribeToKanbanUpdates();

        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible') {
                const s = useAppStore.getState();
                // Reconecta realtime (WebSocket cai em background no mobile)
                s.unsubscribeFromKanbanUpdates();
                s.subscribeToKanbanUpdates();
                // Só atualiza o Kanban ao voltar (evita 7 fetches e reduz egress)
                s.fetchKanbanDadosInicial({ merge: true });
            }
        };

        const handleWindowFocus = () => {
            if (document.visibilityState === 'visible') {
                useAppStore.getState().fetchKanbanDadosInicial({ merge: true });
            }
        };

        document.addEventListener('visibilitychange', handleVisibilityChange);
        window.addEventListener('focus', handleWindowFocus);

        return () => {
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            window.removeEventListener('focus', handleWindowFocus);
            useAppStore.getState().unsubscribeFromKanbanUpdates();
        };
    }, [role]);

    // Polling de fallback (intervalo maior para reduzir egress). Só roda com aba visível e online.
    useEffect(() => {
        if (!empresaId) return;

        const interval = setInterval(() => {
            if (document.visibilityState !== 'visible') return;
            if (!useAppStore.getState().online) return;
            useAppStore.getState().fetchKanbanDadosInicial({ merge: true });
        }, KANBAN_POLL_INTERVAL_MS);

        return () => clearInterval(interval);
    }, [empresaId]);

    return (
        <div className="min-h-screen flex flex-col bg-[#111318] text-[#E7E9ED]">
            <Header
                isSidebarOpen={isSidebarOpen}
                onMenuToggle={() => setIsSidebarOpen((prev) => !prev)}
            />

            <div className="flex flex-1 pb-[76px] md:pb-0 relative">
                {isSidebarOpen && (
                    <button
                        type="button"
                        aria-label="Fechar menu"
                        onClick={() => setIsSidebarOpen(false)}
                        className="md:hidden fixed inset-0 top-[52px] z-30 bg-black/45"
                    />
                )}
                <Sidebar
                    isOpen={isSidebarOpen}
                    onClose={() => setIsSidebarOpen(false)}
                    activeView={activeView}
                    onViewChange={onViewChange}
                />
                <main className="flex-1 min-w-0 overflow-x-clip overflow-y-visible relative z-10 w-full max-w-full">
                    <div className="p-2.5 sm:p-4 lg:p-7 w-full min-w-0 max-w-[1800px] mx-auto min-h-full flex flex-col">
                        {children}
                    </div>
                </main>
            </div>

            <MobileNav
                activeView={activeView}
                onViewChange={onViewChange}
                role={role}
            />

            <AssistenteFabrica onViewChange={onViewChange} />
            <FimTurnoMonitor />
        </div>
    );
}
