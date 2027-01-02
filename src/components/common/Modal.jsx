import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

export default function Modal({
    isOpen,
    onClose,
    title,
    children,
    maxWidth = 'max-w-md',
    overlayClassName = 'z-[200]',
    bodyClassName = '',
    noScroll = false,
}) {
    const [vp, setVp] = useState(null);

    useEffect(() => {
        if (!isOpen) return undefined;
        const originalStyle = window.getComputedStyle(document.body).overflow;
        document.body.style.overflow = 'hidden';

        const vv = typeof window !== 'undefined' ? window.visualViewport : null;
        const atualizarVp = () => {
            if (!vv) return;
            setVp({ height: Math.round(vv.height), top: Math.round(vv.offsetTop) });
        };

        if (vv) {
            atualizarVp();
            vv.addEventListener('resize', atualizarVp);
            vv.addEventListener('scroll', atualizarVp);
        }

        return () => {
            document.body.style.overflow = originalStyle;
            if (vv) {
                vv.removeEventListener('resize', atualizarVp);
                vv.removeEventListener('scroll', atualizarVp);
            }
            setVp(null);
        };
    }, [isOpen]);

    if (!isOpen) return null;

    const handleFocusCapture = (e) => {
        const tag = e.target?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
            window.setTimeout(() => {
                try {
                    e.target.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
                } catch {
                    // ignore
                }
            }, 260);
        }
    };

    const overlayStyle = vp
        ? { top: `${vp.top}px`, height: `${vp.height}px`, bottom: 'auto' }
        : undefined;

    return createPortal(
        <div
            style={overlayStyle}
            className={`fixed inset-x-0 top-0 bottom-0 ${overlayClassName} flex items-start justify-center p-2.5 pt-3 sm:px-6 sm:pt-[7vh] sm:pb-6 bg-black/70 backdrop-blur-sm`}
        >
            <div
                className="absolute inset-0"
                onClick={onClose}
            />

            <div
                onFocusCapture={handleFocusCapture}
                className={`relative z-10 bg-[#181B22] border border-[#262A33] rounded-[12px] sm:rounded-[10px] shadow-[0_20px_50px_rgba(0,0,0,0.7)] w-full ${maxWidth} flex flex-col max-h-full ${noScroll ? 'sm:max-h-[88vh]' : 'sm:max-h-[86vh]'} shrink-0 overflow-hidden animate-modal-in`}
            >
                {title && (
                    <div className="flex justify-between items-center px-4 py-2.5 sm:px-5 sm:py-3 border-b border-[#262A33] bg-[#1F232B] shrink-0">
                        <h3 className="font-['Space_Grotesk'] text-base font-semibold text-[#E7E9ED] pr-2 leading-tight truncate">{title}</h3>
                        <button
                            onClick={onClose}
                            className="p-1.5 rounded-[6px] text-[#7B808F] hover:bg-[#262A33] hover:text-[#E7E9ED] transition-colors active:scale-95 shrink-0 min-h-[34px] min-w-[34px] flex items-center justify-center cursor-pointer ml-2"
                            aria-label="Fechar"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>
                )}

                <div
                    className={`${noScroll ? 'p-3.5 sm:p-5 overflow-y-auto sm:overflow-visible' : 'p-3.5 sm:p-5 overflow-y-auto'} overscroll-contain flex-1 min-h-0 custom-scrollbar ${bodyClassName}`}
                    style={{ WebkitOverflowScrolling: 'touch' }}
                >
                    {children}
                </div>
            </div>
        </div>,
        document.body
    );
}
