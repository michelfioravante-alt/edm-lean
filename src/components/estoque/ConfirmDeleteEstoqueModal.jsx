import React from 'react';
import Modal from '../common/Modal';
import Button from '../common/Button';
import { Trash2, AlertTriangle } from 'lucide-react';

export default function ConfirmDeleteEstoqueModal({ isOpen, onClose, onConfirm, itemName, saldoTexto = '', bloqueioMotivo = '' }) {
    if (!itemName) return null;

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Excluir Item do Estoque">
            <div className="flex flex-col items-center justify-center p-4">
                <div className="w-16 h-16 rounded-full bg-[rgba(200,85,88,0.1)] flex items-center justify-center mb-5 border border-[#C85558]/20">
                    <Trash2 className="w-8 h-8 text-[#C85558]" />
                </div>

                <h4 className="text-xl font-bold text-[#E7E9ED] text-center mb-2">
                    {bloqueioMotivo ? `Não é possível remover "${itemName}"` : `Remover "${itemName}"?`}
                </h4>

                {bloqueioMotivo ? (
                    <div className="w-full mb-6 px-3.5 py-3 rounded-lg bg-[rgba(200,85,88,0.1)] border border-[#C85558]/40 text-xs text-[#C85558] flex items-start gap-2 leading-relaxed">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{bloqueioMotivo}</span>
                    </div>
                ) : (
                    <>
                        {saldoTexto && (
                            <div className="w-full mb-4 px-3.5 py-2.5 rounded-lg bg-[rgba(201,154,74,0.12)] border border-[#C99A4A]/40 text-xs text-[#C99A4A] flex items-center gap-2">
                                <AlertTriangle className="w-4 h-4 shrink-0" />
                                <span>
                                    Atenção: ainda constam <strong>{saldoTexto}</strong> em estoque deste item.
                                </span>
                            </div>
                        )}

                        <p className="text-[#E7E9ED] text-center text-sm mb-7 leading-relaxed">
                            Você está prestes a excluir permanentemente este item do inventário.
                            <br /><br />
                            Esta ação <span className="font-bold underline text-[#C85558]">não pode</span> ser desfeita. Tem certeza?
                        </p>
                    </>
                )}

                <div className="flex w-full gap-3 mt-1">
                    <Button
                        variant="secondary"
                        className="flex-1"
                        onClick={onClose}
                    >
                        {bloqueioMotivo ? 'Entendi' : 'Cancelar'}
                    </Button>
                    {!bloqueioMotivo && (
                        <button
                            type="button"
                            className="flex-1 bg-[#C85558] hover:bg-[#b04548] text-white font-bold py-2.5 px-4 rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-[#C85558] focus:ring-offset-2 flex items-center justify-center shadow-lg cursor-pointer"
                            onClick={() => onConfirm(itemName)}
                        >
                            Sim, Remover
                        </button>
                    )}
                </div>
            </div>
        </Modal>
    );
}
