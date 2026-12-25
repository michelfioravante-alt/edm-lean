import React, { useState } from 'react';
import Modal from './Modal';
import Button from './Button';
import { Wifi, WifiOff, RefreshCw, AlertTriangle, Trash2, CheckCircle2, Clock } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';

function formatarHoraCurta(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

export default function FilaOfflineModal({ isOpen, onClose }) {
    const online = useAppStore((s) => s.online);
    const filaItens = useAppStore((s) => s.filaItens || []);
    const ultimaSincronizacao = useAppStore((s) => s.ultimaSincronizacao);
    const flushActionQueue = useAppStore((s) => s.flushActionQueue);
    const descartarItemFila = useAppStore((s) => s.descartarItemFila);
    const retentarItemDaFila = useAppStore((s) => s.retentarItemDaFila);
    const limparConflitosFila = useAppStore((s) => s.limparConflitosFila);
    const [sincronizando, setSincronizando] = useState(false);

    if (!isOpen) return null;

    const pendentes = filaItens.filter((i) => i.status !== 'erro');
    const conflitos = filaItens.filter((i) => i.status === 'erro');

    const handleSincronizarAgora = async () => {
        setSincronizando(true);
        try {
            await flushActionQueue({ incluirComErro: true, forcar: true });
        } finally {
            setSincronizando(false);
        }
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title="Status de Conexão e Sincronização"
            maxWidth="max-w-lg"
            noScroll
        >
            <div className="space-y-4">
                {/* Resumo da conexão */}
                <div className={`p-3 rounded-lg border flex items-center justify-between gap-3 ${
                    !online
                        ? 'bg-[#C85558]/10 border-[#C85558]/40'
                        : conflitos.length > 0
                            ? 'bg-[#C99A4A]/10 border-[#C99A4A]/40'
                            : 'bg-[#4A9D74]/10 border-[#4A9D74]/35'
                }`}>
                    <div className="flex items-center gap-2.5 min-w-0">
                        {online ? (
                            <Wifi className={`w-4 h-4 shrink-0 ${conflitos.length > 0 ? 'text-[#C99A4A]' : 'text-[#4A9D74]'}`} />
                        ) : (
                            <WifiOff className="w-4 h-4 shrink-0 text-[#C85558]" />
                        )}
                        <div className="min-w-0">
                            <div className="text-xs font-semibold text-[#E7E9ED]">
                                {!online
                                    ? 'Sem conexão com o servidor'
                                    : conflitos.length > 0
                                        ? `Online · ${conflitos.length} conflito(s) na fila`
                                        : pendentes.length > 0
                                            ? `Online · ${pendentes.length} ação(ões) aguardando envio`
                                            : 'Conectado ao servidor'}
                            </div>
                            <div className="text-[11px] text-[#7B808F] flex items-center gap-1 mt-0.5">
                                <Clock className="w-3 h-3 shrink-0" />
                                <span>
                                    Snapshot local: {ultimaSincronizacao ? `atualizado às ${formatarHoraCurta(ultimaSincronizacao)}` : 'ainda não salvo'}
                                </span>
                            </div>
                        </div>
                    </div>

                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={sincronizando}
                        onClick={handleSincronizarAgora}
                        className="shrink-0"
                    >
                        <RefreshCw className={`w-3.5 h-3.5 mr-1 ${sincronizando ? 'animate-spin' : ''}`} />
                        {sincronizando ? 'Enviando...' : 'Sincronizar'}
                    </Button>
                </div>

                {/* Lista da fila */}
                {filaItens.length === 0 ? (
                    <div className="p-5 rounded-lg border border-[#262A33] bg-[#111318] text-center space-y-1.5">
                        <CheckCircle2 className="w-6 h-6 text-[#4A9D74] mx-auto" />
                        <p className="text-xs font-semibold text-[#E7E9ED]">Tudo sincronizado</p>
                        <p className="text-[11px] text-[#7B808F]">
                            Se a internet cair, movimentos, pausas, corte noturno e atualizações rápidas ficam guardados neste aparelho (mesmo se atualizar a página) e sobem automaticamente com o horário real do clique.
                        </p>
                    </div>
                ) : (
                    <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
                        {filaItens.map((item) => {
                            const isErro = item.status === 'erro';
                            return (
                                <div
                                    key={item.id}
                                    className={`p-2.5 rounded-lg border text-xs flex items-start justify-between gap-2 ${
                                        isErro
                                            ? 'bg-[#C85558]/10 border-[#C85558]/40'
                                            : 'bg-[#111318] border-[#262A33]'
                                    }`}
                                >
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-1.5">
                                            {isErro ? (
                                                <AlertTriangle className="w-3.5 h-3.5 text-[#C85558] shrink-0" />
                                            ) : (
                                                <Clock className="w-3.5 h-3.5 text-[#C99A4A] shrink-0" />
                                            )}
                                            <span className="font-semibold text-[#E7E9ED] truncate">
                                                {item.label || item.type}
                                            </span>
                                            <span className="text-[10px] font-mono text-[#7B808F] shrink-0">
                                                {formatarHoraCurta(item.createdAt)}
                                            </span>
                                        </div>
                                        {isErro && item.erro && (
                                            <p className="text-[11px] text-[#E7A0A2] mt-1 leading-snug">
                                                {item.erro}
                                            </p>
                                        )}
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0">
                                        {isErro && (
                                            <button
                                                type="button"
                                                onClick={() => retentarItemDaFila(item.id)}
                                                className="p-1.5 rounded border border-[#333844] text-[#9DA2AE] hover:text-[#E7E9ED] hover:bg-[#1F232B] cursor-pointer"
                                                title="Tentar enviar novamente"
                                            >
                                                <RefreshCw className="w-3 h-3" />
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            onClick={() => descartarItemFila(item.id)}
                                            className="p-1.5 rounded border border-[#333844] text-[#7B808F] hover:text-[#C85558] hover:border-[#C85558]/50 cursor-pointer"
                                            title="Descartar esta ação da fila"
                                        >
                                            <Trash2 className="w-3 h-3" />
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-[#262A33]">
                    {conflitos.length > 0 ? (
                        <button
                            type="button"
                            onClick={limparConflitosFila}
                            className="text-xs text-[#C85558] hover:underline cursor-pointer"
                        >
                            Descartar {conflitos.length} conflito(s)
                        </button>
                    ) : (
                        <span className="text-[11px] text-[#565B68]">
                            Modo offline ativo (PWA + fila persistente)
                        </span>
                    )}
                    <Button type="button" variant="outline" size="sm" onClick={onClose}>
                        Fechar
                    </Button>
                </div>
            </div>
        </Modal>
    );
}
