import React, { useState } from 'react';
import { AlertTriangle, Trash2 } from 'lucide-react';
import Modal from './Modal';

export default function ConfirmActionModal({
    isOpen,
    onClose,
    onConfirm,
    title = 'Confirmar exclusão',
    description = 'Tem certeza que deseja excluir este item?',
    itemName = '',
    warning = '',
    confirmLabel = 'Sim, excluir',
}) {
    const [loading, setLoading] = useState(false);

    const handleConfirm = async () => {
        if (loading || !onConfirm) return;
        setLoading(true);
        try {
            await onConfirm();
            onClose?.();
        } finally {
            setLoading(false);
        }
    };

    return (
        <Modal isOpen={isOpen} onClose={loading ? undefined : onClose} title={title} maxWidth="max-w-sm" noScroll>
            <div className="space-y-4">
                <div className="flex items-start gap-3">
                    <div className="p-2 rounded-[8px] bg-[rgba(200,85,88,0.12)] border border-[#C85558]/30 shrink-0 mt-0.5">
                        <AlertTriangle className="w-5 h-5 text-[#C85558]" />
                    </div>
                    <div className="min-w-0 space-y-1">
                        <p className="text-[13px] text-[#E7E9ED] leading-relaxed">
                            {description}
                            {itemName ? (
                                <> <strong className="text-white font-semibold">&quot;{itemName}&quot;</strong>?</>
                            ) : null}
                        </p>
                        {warning && (
                            <p className="text-xs text-[#7B808F] leading-relaxed">{warning}</p>
                        )}
                    </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#262A33]">
                    <button
                        type="button"
                        disabled={loading}
                        onClick={onClose}
                        className="px-3.5 py-2 rounded-[7px] border border-[#262A33] bg-[#111318] hover:border-[#333844] text-xs font-semibold text-[#9DA2AE] hover:text-[#E7E9ED] cursor-pointer disabled:opacity-50 transition-colors"
                    >
                        Cancelar
                    </button>
                    <button
                        type="button"
                        disabled={loading}
                        onClick={handleConfirm}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[7px] bg-[#C85558] hover:bg-[#b84649] text-white text-xs font-semibold cursor-pointer disabled:opacity-50 transition-colors"
                    >
                        <Trash2 className="w-3.5 h-3.5" />
                        {loading ? 'Excluindo…' : confirmLabel}
                    </button>
                </div>
            </div>
        </Modal>
    );
}
