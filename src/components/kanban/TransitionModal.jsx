import React, { useState, useEffect } from 'react';
import Modal from '../common/Modal';
import Button from '../common/Button';
import { useAppStore } from '../../store/useAppStore';
import { COLUMN_LABELS, ESTRATEGIA_FERRAMENTAL_OPTIONS } from '../../constants/cncProcess';
import { SECTORS, filtrarRecursosDoSetor, rotuloSetorCurto, normalizarSetorId } from '../../constants/sectorConstants';
import { Plus, Trash2, CheckCircle2, Wrench, AlertTriangle } from 'lucide-react';
import { lerChecklistFerramentas, marcarItensChecklist, progressoChecklist, serializarChecklistFerramentas } from '../../utils/ferramentasChecklist';
import { estoqueParaFerramental, formatarQtdEstoque, qtdEstoque, setorPermiteFerramental, unidadeEstoque } from '../../utils/estoque';
import AppSelect from '../common/AppSelect';

export default function TransitionModal({ isOpen, onClose, onCancel, onConfirm, targetColumnTitle, destCol, osData }) {
    const close = onClose || onCancel;
    const { kanban, maquinas, operadores, estoque, ferramental, configuracoesGlobais, activeSector, notificarApp } = useAppStore();

    // Ocupação real das máquinas em Set-up ou Em Corte (exclui a própria O.S.)
    const ocupacaoPorMaquina = new Map();
    [...(kanban?.setup || []), ...(kanban?.emCorte || [])].forEach((o) => {
        if (!o?.maquina_nome || o.id === osData?.id) return;
        const lista = ocupacaoPorMaquina.get(o.maquina_nome) || [];
        lista.push(o);
        ocupacaoPorMaquina.set(o.maquina_nome, lista);
    });
    const osNaMaquinaSel = selectedMaquina ? (ocupacaoPorMaquina.get(selectedMaquina) || []) : [];
    const osSector = normalizarSetorId(osData?.setor || activeSector || 'CNC');
    const etapaLabel = targetColumnTitle
        || SECTORS[osSector]?.kanbanColumns?.[destCol]?.label
        || COLUMN_LABELS[destCol]
        || destCol
        || 'próxima etapa';
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [selectedMaquina, setSelectedMaquina] = useState('');
    const [selectedOperador, setSelectedOperador] = useState('');
    const [checkedCamTools, setCheckedCamTools] = useState({});
    const [idsFerramentasAgora, setIdsFerramentasAgora] = useState([]);
    const checklistFerramentas = lerChecklistFerramentas(osData);

    const { itens: filteredMaquinas, usouFallback: maquinasFallback } = filtrarRecursosDoSetor(maquinas, osSector);
    const { itens: filteredOperadores, usouFallback: operadoresFallback } = filtrarRecursosDoSetor(operadores, osSector);


    const isEmCorte = destCol === 'emCorte';
    const isSetup = destCol === 'setup';

    const ferramentasCam = osData?.nx_import?.ferramentas || [];

    const [estrategiaFerramental, setEstrategiaFerramental] = useState(
        configuracoesGlobais?.modoMagazineDefault || 'individual'
    );
    const [baixarEstoqueSetup, setBaixarEstoqueSetup] = useState(
        configuracoesGlobais?.baixaEstoqueNoSetup ?? false
    );
    const [itensMagazine, setItensMagazine] = useState([{ estoqueItemId: '', quantidade: 1, slot: '' }]);
    const [ferramentalIdsSel, setFerramentalIdsSel] = useState([]);

    const maqSelecionadaObj = maquinas.find((m) => m.nome === selectedMaquina);
    const ferramentasFisicasElegiveis = (ferramental || []).filter((f) =>
        f.status === 'disponivel'
        || (f.status === 'em_uso' && maqSelecionadaObj && f.maquina_id === maqSelecionadaObj.id)
    );

    const toggleFerramentalSel = (id) => {
        setFerramentalIdsSel((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    };

    useEffect(() => {
        if (isOpen && isSetup) {
            setEstrategiaFerramental(configuracoesGlobais?.modoMagazineDefault || 'individual');
            setBaixarEstoqueSetup(configuracoesGlobais?.baixaEstoqueNoSetup ?? false);
            setCheckedCamTools({});
            setIdsFerramentasAgora([]);
            setFerramentalIdsSel([]);
        }
    }, [isOpen, isSetup, configuracoesGlobais?.modoMagazineDefault, configuracoesGlobais?.baixaEstoqueNoSetup]);

    useEffect(() => {
        if (isOpen && destCol !== 'emCorte') {
            const state = useAppStore.getState();
            state.fetchOperadores?.();
            state.fetchMaquinas?.();
            state.fetchEstoque?.();
            state.fetchFerramental?.().catch(() => {});
        }
    }, [isOpen, destCol]);

    const [checkFixacao, setCheckFixacao] = useState(false);
    const [checkZerar, setCheckZerar] = useState(false);
    const [checkPrograma, setCheckPrograma] = useState(false);

    const addLinhaMagazine = () => {
        setItensMagazine((prev) => [...prev, { estoqueItemId: '', quantidade: 1, slot: '' }]);
    };

    const updateLinhaMagazine = (index, field, value) => {
        setItensMagazine((prev) => prev.map((row, i) => (i === index ? { ...row, [field]: value } : row)));
    };

    const removeLinhaMagazine = (index) => {
        setItensMagazine((prev) => prev.filter((_, i) => i !== index));
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        if (isSubmitting) return;
        setIsSubmitting(true);

        if (isEmCorte) {
            onConfirm({
                timestampEntradaCorte: new Date().toISOString(),
            });
            setCheckFixacao(false);
            setCheckZerar(false);
            setCheckPrograma(false);
        } else {
            const payload = {
                maquina_nome: selectedMaquina,
                operador_atual: selectedOperador,
                timestampEntradaSetup: new Date().toISOString(),
            };

            if (isSetup) {
                payload.estrategia_ferramental = estrategiaFerramental;
                if (checklistFerramentas.length > 0) {
                    payload.checklistFerramentas = serializarChecklistFerramentas(
                        marcarItensChecklist(
                            checklistFerramentas,
                            idsFerramentasAgora,
                            selectedOperador,
                        ),
                    );
                }
                const itensValidos = estrategiaFerramental === 'lote'
                    ? itensMagazine
                        .filter((i) => i.estoqueItemId && Number(i.quantidade) > 0)
                        .map((i) => {
                            const item = estoque.find((e) => e.id === i.estoqueItemId);
                            return {
                                estoqueItemId: i.estoqueItemId,
                                itemNome: item?.nome || '',
                                quantidade: parseInt(i.quantidade, 10) || 1,
                                slot: i.slot?.trim() || null,
                                saldoAtual: qtdEstoque(item),
                            };
                        })
                    : [];

                if (estrategiaFerramental === 'lote' && baixarEstoqueSetup) {
                    const acumulado = {};
                    for (const row of itensValidos) {
                        acumulado[row.estoqueItemId] = (acumulado[row.estoqueItemId] || 0) + row.quantidade;
                        if (acumulado[row.estoqueItemId] > row.saldoAtual) {
                            notificarApp(`Saldo insuficiente para "${row.itemNome}" (disponível: ${row.saldoAtual}).`, 'aviso');
                            setIsSubmitting(false);
                            return;
                        }
                    }
                }

                if (itensValidos.length > 0 || ferramentalIdsSel.length > 0) {
                    payload.magazineLote = {
                        itens: itensValidos,
                        baixarEstoque: baixarEstoqueSetup,
                        ferramentalIds: ferramentalIdsSel,
                    };
                }
            }

            onConfirm(payload);
            setSelectedMaquina('');
            setSelectedOperador('');
            setItensMagazine([{ estoqueItemId: '', quantidade: 1, slot: '' }]);
            setFerramentalIdsSel([]);
        }

        setTimeout(() => setIsSubmitting(false), 300);
    };

    const isConvencional = osSector === 'CONVENCIONAL';
    const precisaProgramaNoCorte = !isConvencional && osSector !== 'EXTERNO';
    const usaMagazineCnc = osSector !== 'EDM_FIO' && !isConvencional && osSector !== 'EXTERNO';
    const permiteFerramentalFisico = setorPermiteFerramental(osSector);
    const isCorteReady = checkFixacao && checkZerar && (!precisaProgramaNoCorte || checkPrograma);
    const codigoPeca = osData?.codigo_peca || '';

    return (
        <Modal
            isOpen={isOpen}
            onClose={close}
            title={`Movendo para ${etapaLabel}`}
            maxWidth={isSetup ? 'max-w-lg' : 'max-w-md'}
        >
            <form onSubmit={handleSubmit} className="space-y-4">
                {isEmCorte ? (
                    <>
                        <p className="text-sm text-[#7B808F] mb-5 font-medium">
                            Antes de iniciar a usinagem, confirme as etapas:
                        </p>
                        <div className="space-y-3 bg-[#111318] p-4 rounded-[8px] border border-[#262A33]">
                            <label className="flex items-center gap-3 cursor-pointer text-sm font-medium text-[#E7E9ED] hover:text-white transition-colors p-2 rounded-[7px] hover:bg-[#1F232B]">
                                <input type="checkbox" className="w-5 h-5 rounded border-[#333844] bg-[#111318] focus:ring-0 cursor-pointer accent-[#4A9D74]"
                                    checked={checkFixacao} onChange={(e) => setCheckFixacao(e.target.checked)} />
                                Fixação correta na máquina
                            </label>
                            <label className="flex items-center gap-3 cursor-pointer text-sm font-medium text-[#E7E9ED] hover:text-white transition-colors p-2 rounded-[7px] hover:bg-[#1F232B]">
                                <input type="checkbox" className="w-5 h-5 rounded border-[#333844] bg-[#111318] focus:ring-0 cursor-pointer accent-[#4A9D74]"
                                    checked={checkZerar} onChange={(e) => setCheckZerar(e.target.checked)} />
                                Referências zeradas e prontas
                            </label>
                            {precisaProgramaNoCorte && (
                                <label className="flex items-center gap-3 cursor-pointer text-sm font-medium text-[#E7E9ED] hover:text-white transition-colors p-2 rounded-[7px] hover:bg-[#1F232B]">
                                    <input type="checkbox" className="w-5 h-5 rounded border-[#333844] bg-[#111318] focus:ring-0 cursor-pointer accent-[#4A9D74]"
                                        checked={checkPrograma} onChange={(e) => setCheckPrograma(e.target.checked)} />
                                    Programa carregado corretamente
                                </label>
                            )}
                        </div>
                    </>
                ) : (
                    <>
                        <p className="text-sm text-[#7B808F] mb-4 font-medium">
                            Direcione máquina e operador{codigoPeca ? ` para ${codigoPeca}` : ''}.
                        </p>

                        <div className="space-y-3">
                            <div>
                                <label className="block text-xs font-semibold text-[#9DA2AE] mb-1.5 uppercase tracking-wider">Máquina</label>
                                <AppSelect
                                    value={selectedMaquina}
                                    onChange={(e) => setSelectedMaquina(e.target.value)}
                                    required
                                    className="w-full min-h-[44px] p-3 border border-[#262A33] rounded-[7px] focus:outline-none focus:border-[#D97D3D] bg-[#111318] text-[#E7E9ED] font-medium [color-scheme:dark] transition-colors"
                                >
                                    <option value="" disabled>
                                        {filteredMaquinas.length ? 'Escolha na lista...' : 'Nenhuma máquina cadastrada'}
                                    </option>
                                    {filteredMaquinas.map((m) => {
                                        const emUso = ocupacaoPorMaquina.get(m.nome) || [];
                                        const sufOcupada = emUso.length > 0
                                            ? ` · ocupada (${emUso.map((o) => o.codigo_peca || 'O.S.').slice(0, 2).join(', ')})`
                                            : '';
                                        return (
                                            <option key={m.id} value={m.nome}>
                                                {m.nome}
                                                {maquinasFallback && m.setor ? ` (${rotuloSetorCurto(m.setor)})` : ''}
                                                {sufOcupada}
                                            </option>
                                        );
                                    })}
                                </AppSelect>
                                {osNaMaquinaSel.length > 0 && (
                                    <div className="mt-2 px-3 py-2 rounded-[7px] bg-[rgba(201,154,74,0.1)] border border-[#C99A4A]/40 text-[11.5px] text-[#C99A4A] flex items-start gap-2 leading-snug">
                                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                        <span>
                                            <strong>{selectedMaquina}</strong> já tem {osNaMaquinaSel.length === 1 ? 'a O.S.' : 'as O.S.'}{' '}
                                            <strong className="font-mono">{osNaMaquinaSel.map((o) => o.codigo_peca || 'S/N').join(', ')}</strong> em{' '}
                                            {osNaMaquinaSel[0].status}. Só confirme se for montar mais de uma peça na mesma mesa.
                                        </span>
                                    </div>
                                )}
                                {maquinasFallback ? (
                                    <p className="text-[11px] text-[#C99A4A] mt-1.5 leading-snug">
                                        Nenhuma máquina de <strong>{rotuloSetorCurto(osSector)}</strong> cadastrada.
                                        Listando as outras — em Configurações, cadastre a máquina com o setor certo (ex.: EDM Fio).
                                    </p>
                                ) : null}
                                {!filteredMaquinas.length ? (
                                    <p className="text-[11px] text-[#C85558] mt-1.5 leading-snug">
                                        Cadastre máquinas em Configurações → Máquinas &amp; CAM.
                                    </p>
                                ) : null}
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-[#9DA2AE] mb-1.5 uppercase tracking-wider">Operador</label>
                                <AppSelect
                                    value={selectedOperador}
                                    onChange={(e) => setSelectedOperador(e.target.value)}
                                    required
                                    className="w-full min-h-[44px] p-3 border border-[#262A33] rounded-[7px] focus:outline-none focus:border-[#D97D3D] bg-[#111318] text-[#E7E9ED] font-medium [color-scheme:dark] transition-colors"
                                >
                                    <option value="" disabled>
                                        {filteredOperadores.length ? 'Escolha na lista...' : 'Nenhum operador cadastrado'}
                                    </option>
                                    {filteredOperadores.map((op) => (
                                        <option key={op.id} value={op.nome}>
                                            {op.nome}
                                            {operadoresFallback && op.setor ? ` (${rotuloSetorCurto(op.setor)})` : ''}
                                        </option>
                                    ))}
                                </AppSelect>
                            </div>
                        </div>

                        {isSetup && permiteFerramentalFisico && ferramentasFisicasElegiveis.length > 0 && (
                            <div className="bg-[#111318] border border-[#262A33] rounded-[8px] p-3.5 space-y-2 mt-3">
                                <div className="flex items-center justify-between gap-2">
                                    <h4 className="font-semibold text-[#E7E9ED] text-xs uppercase tracking-wider flex items-center gap-1.5">
                                        <Wrench className="w-3.5 h-3.5 text-[#D97D3D]" />
                                        Ferramental físico usado (opcional)
                                    </h4>
                                    {ferramentalIdsSel.length > 0 && (
                                        <span className="text-[10px] font-mono text-[#4A9D74] font-semibold">
                                            {ferramentalIdsSel.length} selecionada(s)
                                        </span>
                                    )}
                                </div>
                                <p className="text-[11px] text-[#565B68]">
                                    1 clique para vincular à peça e alocar na máquina (soma horas de corte automaticamente).
                                </p>
                                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pt-0.5">
                                    {ferramentasFisicasElegiveis.map((f) => {
                                        const sel = ferramentalIdsSel.includes(f.id);
                                        const jaNaMaq = f.status === 'em_uso';
                                        return (
                                            <button
                                                key={f.id}
                                                type="button"
                                                onClick={() => toggleFerramentalSel(f.id)}
                                                className={`px-2.5 py-1 rounded-md text-xs border transition-colors cursor-pointer ${
                                                    sel
                                                        ? 'bg-[rgba(217,125,61,0.16)] border-[#D97D3D] text-[#E7E9ED] font-semibold'
                                                        : 'bg-[#181B22] border-[#262A33] text-[#9DA2AE] hover:border-[#333844]'
                                                }`}
                                            >
                                                {f.nome}{f.codigo ? ` [${f.codigo}]` : ''}
                                                {jaNaMaq ? ' · na máq.' : ''}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        {isSetup && usaMagazineCnc && (
                            <div className="bg-[#111318] border border-[#262A33] rounded-[8px] p-4 space-y-4 mt-4">
                                <h4 className="font-semibold text-[#E7E9ED] text-xs uppercase tracking-wider">Estratégia de ferramentas</h4>
                                <p className="text-xs text-[#565B68]">Escolha por O.S. — ex.: peça longa noturna = magazine completo.</p>

                                <div className="space-y-2">
                                    {ESTRATEGIA_FERRAMENTAL_OPTIONS.map((opt) => (
                                        <label
                                            key={opt.key}
                                            className={`flex items-start gap-3 p-3 rounded-[7px] border cursor-pointer transition-colors ${estrategiaFerramental === opt.key ? 'border-[#D97D3D] bg-[rgba(217,125,61,0.08)]' : 'border-[#262A33] hover:border-[#333844]'}`}
                                        >
                                            <input
                                                type="radio"
                                                name="estrategia"
                                                value={opt.key}
                                                checked={estrategiaFerramental === opt.key}
                                                onChange={() => setEstrategiaFerramental(opt.key)}
                                                className="mt-1 accent-[#D97D3D]"
                                            />
                                            <div>
                                                <span className="font-semibold text-[#E7E9ED] text-sm">{opt.label}</span>
                                                <p className="text-[11px] text-[#565B68] mt-0.5">{opt.hint}</p>
                                            </div>
                                        </label>
                                    ))}
                                </div>

                                {checklistFerramentas.length > 0 && (
                                    <div className="bg-[#0e1014] border border-[#D97D3D]/30 rounded-[8px] p-3.5 space-y-2 mt-3">
                                        <h5 className="font-semibold text-[#D97D3D] text-xs uppercase tracking-wider flex items-center gap-1.5">
                                            <CheckCircle2 className="w-3.5 h-3.5" />
                                            Ferramentas desta programação ({progressoChecklist(checklistFerramentas).feitas}/{progressoChecklist(checklistFerramentas).total})
                                        </h5>
                                        <p className="text-[11px] text-[#7B808F]">Marque só o que você montou agora. Depois pode ir para usinagem; para a próxima ferramenta, traga o cartão de volta para set-up.</p>
                                        <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                                            {checklistFerramentas.map((f) => (
                                                <label key={f.id} className={`flex items-center gap-2.5 p-2 rounded-[6px] border text-xs ${f.montada ? 'bg-[#1a2a22] border-[#4A9D74]/40 text-[#9DA2AE]' : 'bg-[#1F232B] border-[#262A33] text-[#E7E9ED] cursor-pointer hover:border-[#333844]'}`}>
                                                    <input
                                                        type="checkbox"
                                                        disabled={f.montada}
                                                        checked={f.montada || idsFerramentasAgora.includes(f.id)}
                                                        onChange={(e) => {
                                                            setIdsFerramentasAgora((prev) => (
                                                                e.target.checked ? [...prev, f.id] : prev.filter((id) => id !== f.id)
                                                            ));
                                                        }}
                                                        className="w-4 h-4 rounded accent-[#D97D3D]"
                                                    />
                                                    <span className="font-['IBM_Plex_Mono'] text-[#D97D3D] font-bold">{f.slot || '—'}</span>
                                                    <span className="font-medium truncate flex-1">{f.nome || 'Ferramenta'}</span>
                                                    {f.montada && <span className="text-[10px] text-[#4A9D74]">pronta</span>}
                                                </label>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {estrategiaFerramental === 'lote' && (
                                    <div className="space-y-3 pt-2 border-t border-[#262A33]">
                                        <div className="flex items-center justify-between">
                                            <span className="text-xs font-semibold text-[#7B808F] uppercase tracking-wider">Magazine desta O.S.</span>
                                            <button type="button" onClick={addLinhaMagazine} className="text-[#D97D3D] text-xs font-semibold flex items-center gap-1 cursor-pointer hover:text-[#c46d32] transition-colors">
                                                <Plus className="w-3 h-3" /> Adicionar
                                            </button>
                                        </div>

                                        {itensMagazine.map((row, idx) => (
                                            <div key={idx} className="grid grid-cols-12 gap-2 items-end">
                                                <div className="col-span-6">
                                                    <AppSelect
                                                        value={row.estoqueItemId}
                                                        onChange={(e) => updateLinhaMagazine(idx, 'estoqueItemId', e.target.value)}
                                                        className="w-full p-2 text-xs border border-[#262A33] rounded-[6px] bg-[#111318] text-[#E7E9ED] [color-scheme:dark] focus:border-[#D97D3D] outline-none"
                                                    >
                                                        <option value="">Ferramenta...</option>
                                                        {estoqueParaFerramental(estoque)
                                                            .filter((i) => qtdEstoque(i) > 0)
                                                            .map((item) => (
                                                                <option key={item.id} value={item.id}>
                                                                    {item.nome} ({formatarQtdEstoque(qtdEstoque(item), unidadeEstoque(item))} {unidadeEstoque(item)})
                                                                </option>
                                                            ))}
                                                    </AppSelect>
                                                </div>
                                                <div className="col-span-2">
                                                    <input
                                                        type="number"
                                                        min="1"
                                                        value={row.quantidade}
                                                        onChange={(e) => updateLinhaMagazine(idx, 'quantidade', e.target.value)}
                                                        className="w-full p-2 text-xs border border-[#262A33] rounded-[6px] bg-[#111318] text-[#E7E9ED] focus:border-[#D97D3D] outline-none"
                                                        title="Qtd"
                                                    />
                                                </div>
                                                <div className="col-span-3">
                                                    <input
                                                        type="text"
                                                        placeholder="T01"
                                                        value={row.slot}
                                                        onChange={(e) => updateLinhaMagazine(idx, 'slot', e.target.value)}
                                                        className="w-full p-2 text-xs border border-[#262A33] rounded-[6px] bg-[#111318] text-[#E7E9ED] font-['IBM_Plex_Mono'] focus:border-[#D97D3D] outline-none"
                                                    />
                                                </div>
                                                {itensMagazine.length > 1 && (
                                                    <button type="button" onClick={() => removeLinhaMagazine(idx)} className="col-span-1 p-2 text-[#565B68] hover:text-[#C85558] cursor-pointer transition-colors">
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                )}
                                            </div>
                                        ))}

                                        <label className="flex items-start gap-2 text-xs text-[#7B808F] cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={baixarEstoqueSetup}
                                                onChange={(e) => setBaixarEstoqueSetup(e.target.checked)}
                                                className="mt-0.5 accent-[#D97D3D]"
                                            />
                                            <span>Descontar do estoque agora (senão só registra o que está na máquina; quebra desconta depois)</span>
                                        </label>
                                    </div>
                                )}
                            </div>
                        )}
                    </>
                )}

                <div className="pt-4 flex gap-3 border-t border-[#262A33]">
                    <Button type="button" variant="ghost" size="md" onClick={close} disabled={isSubmitting} className="w-1/3">Cancelar</Button>
                    <Button type="submit" variant="primary" size="md" disabled={(isEmCorte && !isCorteReady) || isSubmitting} className="w-2/3">
                        {isSubmitting ? 'Confirmando...' : 'Confirmar Ação'}
                    </Button>
                </div>
            </form>
        </Modal>
    );
}
