import React, { useRef, useEffect, memo } from 'react';
import Card from './Card';
import Sortable from 'sortablejs';
import { ClipboardList, Settings2, Play, Ruler, CheckCircle2 } from 'lucide-react';

const ColumnIcon = ({ iconType, className }) => {
    switch (iconType) {
        case 'afazer':
            return <ClipboardList className={className} />;
        case 'setup':
            return <Settings2 className={className} />;
        case 'corte':
            return <Play className={className} />;
        case 'afericao':
            return <Ruler className={className} />;
        case 'concluido':
            return <CheckCircle2 className={className} />;
        default:
            return <ClipboardList className={className} />;
    }
};

const Column = ({
    id,
    title,
    cards,
    onTransitionRequest,
    onReorderRequest,
    onPauseRequest,
    onCorteNoturnoRequest,
    onViewRequest,
    onProgramarRequest,
    compactAll,
    cardCompactOverrides,
    onToggleCardCompact,
    theme,
}) => {
    const sortableRef = useRef(null);
    const callbacksRef = useRef({ onReorderRequest, onTransitionRequest, cards });
    callbacksRef.current = { onReorderRequest, onTransitionRequest, cards };

    useEffect(() => {
        if (!sortableRef.current) return;

        const sortable = Sortable.create(sortableRef.current, {
            group: 'kanban',
            animation: 150,
            delay: 200,
            delayOnTouchOnly: true,
            filter: '.kanban-no-drag, button, a, input, select',
            preventOnFilter: false,
            forceFallback: true,
            fallbackOnBody: true,
            fallbackTolerance: 4,
            ghostClass: 'kanban-ghost',
            dragClass: 'kanban-drag',
            chosenClass: 'kanban-chosen',
            onEnd: (evt) => {
                const itemEl = evt.item;
                const osId = itemEl.dataset.osId;
                const sourceCol = evt.from.dataset.colId;
                const destCol = evt.to.dataset.colId;
                const sourceIndex = evt.oldIndex;
                const destIndex = evt.newIndex;

                // Restaura o nó DOM exatamente para a posição original antes do React reconciliar,
                // evitando conflito de índices tanto ao arrastar para cima quanto para baixo.
                if (itemEl.parentNode) {
                    itemEl.parentNode.removeChild(itemEl);
                }
                const refNode = evt.from.children[sourceIndex] || null;
                evt.from.insertBefore(itemEl, refNode);

                const { onReorderRequest: reorderCb, onTransitionRequest: transitionCb, cards: currentCards } = callbacksRef.current;

                if (sourceCol === destCol) {
                    if (sourceCol === 'aFazer' && sourceIndex !== destIndex && reorderCb) {
                        const visibleIds = (currentCards || []).map((c) => c.id);
                        reorderCb(sourceCol, sourceIndex, destIndex, visibleIds);
                    }
                } else if (transitionCb) {
                    transitionCb(osId, sourceCol, destCol);
                }
            },
        });

        return () => {
            sortable.destroy();
        };
    }, [id]);

    return (
        <div
            className="w-full md:w-[300px] md:min-w-[300px] md:shrink-0 rounded-[10px] flex flex-col transition-colors border bg-[#111318] border-[#262A33] mb-4 min-h-[420px]"
        >
            {/* Header da Coluna (sempre colado no topo da coluna — sem sticky deslocado) */}
            <div className="px-3.5 py-2.5 flex items-center justify-between border-b border-[#262A33] bg-[#181B22] rounded-t-[9px]">
                <div className="flex items-center gap-2 min-w-0">
                    <div className="w-4 h-4 flex items-center justify-center text-[#7B808F] shrink-0">
                        <ColumnIcon iconType={theme?.icon} className="w-3.5 h-3.5 stroke-[1.6]" />
                    </div>
                    <span className="text-[12px] font-semibold tracking-[0.5px] uppercase text-[#7B808F] truncate">
                        {title}
                    </span>
                </div>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-[5px] min-w-[22px] text-center border bg-[#1F232B] text-[#7B808F] border-[#333844] shrink-0">
                    {cards.length}
                </span>
            </div>

            {/* Lista de Cards */}
            <div className="flex-1 relative flex flex-col min-h-[50px]">
                {cards.length === 0 && (
                    <div className="absolute inset-x-0 top-0 flex flex-col items-center justify-center p-8 gap-1.5 opacity-30 pointer-events-none mt-4 z-0">
                        <span className="text-[11px] font-medium uppercase tracking-wider text-[#565B68]">Vazio</span>
                    </div>
                )}

                <div
                    ref={sortableRef}
                    data-col-id={id}
                    className="p-2.5 flex-1 flex flex-col relative gap-2 z-10"
                >
                    {cards.map((card) => {
                        const override = cardCompactOverrides?.[card.id];
                        const isCompact = override !== undefined ? override : !!compactAll;
                        return (
                            <div
                                key={card.id}
                                data-os-id={card.id}
                                className="cursor-grab active:cursor-grabbing rounded-[10px] p-0 kanban-item-draggable"
                            >
                                <Card
                                    data={card}
                                    isCompact={isCompact}
                                    onToggleCompact={() => onToggleCardCompact?.(card.id, !isCompact)}
                                    onPauseRequest={onPauseRequest}
                                    onCorteNoturnoRequest={onCorteNoturnoRequest}
                                    onViewRequest={onViewRequest}
                                    onProgramarRequest={onProgramarRequest}
                                    onTransitionRequest={onTransitionRequest}
                                    columnId={id}
                                />
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
};

export default memo(Column);
