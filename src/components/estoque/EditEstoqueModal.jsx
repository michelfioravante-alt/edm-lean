import React, { useState, useEffect } from 'react';
import AppSelect from '../common/AppSelect';
import Modal from '../common/Modal';
import { useAppStore } from '../../store/useAppStore';
import {
    SETORES_ESTOQUE,
    UNIDADES_ESTOQUE,
    alertaEstoque,
    stepUnidadeEstoque,
    unidadeEstoque,
} from '../../utils/estoque';

export default function EditEstoqueModal({ isOpen, onClose, item, isProgrammerLocked = false, lockedSector = 'CNC' }) {
    const updateEstoqueItem = useAppStore((s) => s.updateEstoqueItem);

    const [nome, setNome] = useState('');
    const [setor, setSetor] = useState('CNC');
    const [unidade, setUnidade] = useState('un');
    const [alertaMinimo, setAlertaMinimo] = useState('0');
    const [erro, setErro] = useState('');
    const [salvando, setSalvando] = useState(false);

    useEffect(() => {
        if (isOpen && item) {
            setNome(item.nome || '');
            setSetor(isProgrammerLocked ? lockedSector : (item.setor || 'TODOS'));
            setUnidade(unidadeEstoque(item));
            setAlertaMinimo(String(alertaEstoque(item)));
            setErro('');
        }
    }, [isOpen, item, isProgrammerLocked, lockedSector]);

    if (!item) return null;

    const handleSubmit = async (e) => {
        e.preventDefault();
        setErro('');
        setSalvando(true);
        try {
            await updateEstoqueItem(item.id, {
                nome,
                setor: isProgrammerLocked ? lockedSector : setor,
                unidade,
                alerta_minimo: alertaMinimo,
            });
            onClose();
        } catch (err) {
            setErro(err?.message || 'Não foi possível salvar as alterações.');
        }
        setSalvando(false);
    };

    const inputCls = 'w-full px-3 py-2 border border-[#333844] bg-[#111318] rounded-lg text-[#E7E9ED] text-sm placeholder-[#565B68] focus:outline-none focus:border-kanban-amber transition-colors';
    const labelCls = 'block text-xs font-bold text-[#7B808F] uppercase tracking-wider mb-1';

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Editar SKU do Estoque" maxWidth="max-w-lg" noScroll>
            <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                    <label className={labelCls}>Nome do item</label>
                    <input
                        type="text"
                        value={nome}
                        onChange={(e) => setNome(e.target.value)}
                        required
                        autoFocus
                        className={inputCls}
                    />
                </div>

                <div className="grid grid-cols-2 gap-3">
                    <div>
                        <label className={labelCls}>Setor</label>
                        {isProgrammerLocked ? (
                            <div className="px-3 py-2 rounded-lg border border-[#262A33] bg-[#111318] text-sm text-[#9DA2AE]">
                                {SETORES_ESTOQUE.find((s) => s.id === lockedSector)?.curto || lockedSector}
                            </div>
                        ) : (
                            <AppSelect value={setor} onChange={(e) => setSetor(e.target.value)} className={inputCls}>
                                {SETORES_ESTOQUE.map((s) => (
                                    <option key={s.id} value={s.id}>{s.curto}</option>
                                ))}
                            </AppSelect>
                        )}
                    </div>
                    <div>
                        <label className={labelCls}>Unidade</label>
                        <AppSelect value={unidade} onChange={(e) => setUnidade(e.target.value)} className={inputCls}>
                            {UNIDADES_ESTOQUE.map((u) => (
                                <option key={u.id} value={u.id}>{u.label}</option>
                            ))}
                        </AppSelect>
                    </div>
                </div>

                <div>
                    <label className={labelCls}>Alerta mínimo ({unidade})</label>
                    <input
                        type="number"
                        min="0"
                        step={stepUnidadeEstoque(unidade)}
                        value={alertaMinimo}
                        onChange={(e) => setAlertaMinimo(e.target.value)}
                        required
                        className={inputCls}
                    />
                    <p className="text-[11px] text-[#565B68] mt-1">
                        O saldo atual só muda por Entrada/Saída oficial para manter o histórico auditável.
                    </p>
                </div>

                {erro && (
                    <p className="text-xs text-[#C85558] bg-[rgba(200,85,88,0.1)] border border-[#C85558]/20 rounded-lg px-3 py-2 font-bold">
                        {erro}
                    </p>
                )}

                <div className="flex justify-end gap-3 pt-1">
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-2 text-sm font-bold text-[#7B808F] hover:text-[#E7E9ED] border border-[#333844] hover:border-[#424856] rounded-lg transition-colors cursor-pointer"
                    >
                        Cancelar
                    </button>
                    <button
                        type="submit"
                        disabled={salvando || !nome.trim()}
                        className="px-5 py-2 text-sm font-semibold bg-kanban-amber hover:bg-[#c46d32] text-[#111318] rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
                    >
                        {salvando ? 'Salvando...' : 'Salvar SKU'}
                    </button>
                </div>
            </form>
        </Modal>
    );
}
