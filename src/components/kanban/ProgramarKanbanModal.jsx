import React, { useState, useEffect } from 'react';
import AppSelect from '../common/AppSelect';
import Modal from '../common/Modal';
import Button from '../common/Button';
import CalculadoraTempoModal from '../common/CalculadoraTempoModal';
import { useAppStore } from '../../store/useAppStore';
import { Calculator, Clock, Minus, Plus, Trash2, Link as LinkIcon } from 'lucide-react';
import {
    lerChecklistFerramentas,
    lerLinkPrograma,
    novaLinhaChecklist,
    estoqueFerramentasDoSetor,
    serializarChecklistFerramentas,
} from '../../utils/ferramentasChecklist';

function ajustarNomesSetups(nomes, total) {
    return Array.from({ length: total }, (_, i) => nomes?.[i] || `OP${(i + 1) * 10}`);
}

function formatarDuracaoInput(h, m) {
    const hi = parseInt(h, 10) || 0;
    const mi = parseInt(m, 10) || 0;
    if (hi <= 0 && mi <= 0) return '';
    if (hi > 0 && mi > 0) return `${hi}h${String(mi).padStart(2, '0')}`;
    if (hi > 0) return `${hi}h`;
    return `${mi}m`;
}

function parseDuracaoTexto(raw) {
    const s = String(raw || '').trim().toLowerCase().replace(',', '.');
    if (!s) return { h: 0, m: 0 };
    const hm = s.match(/^(\d+)\s*h\s*(\d+)?\s*m?$/);
    if (hm) return { h: parseInt(hm[1], 10) || 0, m: Math.min(59, parseInt(hm[2], 10) || 0) };
    const colon = s.match(/^(\d+)\s*:\s*(\d+)$/);
    if (colon) return { h: parseInt(colon[1], 10) || 0, m: Math.min(59, parseInt(colon[2], 10) || 0) };
    const onlyM = s.match(/^(\d+)\s*m(?:in)?$/);
    if (onlyM) {
        const tot = parseInt(onlyM[1], 10) || 0;
        return { h: Math.floor(tot / 60), m: tot % 60 };
    }
    const num = Number(s);
    if (Number.isFinite(num) && num >= 0) {
        const h = Math.floor(num);
        const m = Math.round((num - h) * 60);
        return m === 60 ? { h: h + 1, m: 0 } : { h, m };
    }
    return { h: 0, m: 0 };
}

export default function ProgramarKanbanModal({ isOpen, onClose, osData }) {
    const { programadores, estoque, fetchEstoque, editOrdemServico, notificarApp } = useAppStore();
    const [saving, setSaving] = useState(false);
    const [showCalc, setShowCalc] = useState(false);
    const setorRaw = osData?.setor || 'CNC';
    const setor = String(setorRaw).toUpperCase();
    const itensEstoque = estoqueFerramentasDoSetor(estoque, setor === 'TORNO' ? 'CNC' : setor);

    const [form, setForm] = useState({
        programador: '',
        setupTexto: '',
        corteTexto: '',
        numeroPrograma: '',
        linkPrograma: '',
        totalSetups: 1,
        nomesSetups: ['OP10'],
        checklistFerramentas: [],
    });

    useEffect(() => {
        if (!isOpen || !osData) return;
        fetchEstoque?.();
        setForm({
            programador: osData.programador || osData.programador_nome || '',
            setupTexto: formatarDuracaoInput(osData.tempo_estimado_setup_horas, osData.tempo_estimado_setup_minutos),
            corteTexto: formatarDuracaoInput(osData.tempo_estimado_corte_horas, osData.tempo_estimado_corte_minutos),
            numeroPrograma: osData.numero_programa || '',
            linkPrograma: lerLinkPrograma(osData),
            totalSetups: osData.total_setups || 1,
            nomesSetups: Array.isArray(osData.nomes_setups) && osData.nomes_setups.length
                ? osData.nomes_setups
                : ['OP10'],
            checklistFerramentas: lerChecklistFerramentas(osData),
        });
    }, [isOpen, osData?.id, fetchEstoque]);

    if (!isOpen || !osData) return null;

    const inputCls = 'w-full px-3 py-2 border border-[#262A33] bg-[#111318] rounded-[7px] text-[#E7E9ED] text-[13px] placeholder-[#565B68] focus:outline-none focus:border-[#D97D3D] transition-colors [color-scheme:dark]';
    const labelCls = 'block text-[10.5px] font-semibold text-[#7B808F] uppercase tracking-wider mb-1.5';
    const isEdm = setor === 'EDM_FIO' || setor.includes('EDM') || setor.includes('FIO');
    const isCnc = setor === 'CNC' || setor === 'TORNO' || (!isEdm && setor !== 'EXTERNO');
    const linkDesenho = osData.link_desenho || '';
    const programadoresDoSetor = (programadores || []).filter((p) => !p.setor || p.setor === 'TODOS' || p.setor === setor);

    const setLinha = (index, patch) => {
        setForm((p) => {
            const next = [...(p.checklistFerramentas || [])];
            next[index] = { ...next[index], ...patch };
            return { ...p, checklistFerramentas: next };
        });
    };

    const alterarTotalSetups = (delta) => {
        setForm((p) => {
            const total = Math.min(10, Math.max(1, (parseInt(p.totalSetups, 10) || 1) + delta));
            return { ...p, totalSetups: total, nomesSetups: ajustarNomesSetups(p.nomesSetups, total) };
        });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
            const checklist = serializarChecklistFerramentas(
                (form.checklistFerramentas || []).filter((r) => r.estoqueItemId || r.estoque_item_id || r.nome),
            );
            const totalSetups = Math.min(10, Math.max(1, parseInt(form.totalSetups, 10) || 1));
            const nomesSetups = ajustarNomesSetups(form.nomesSetups, totalSetups);
            const detalhesOrig = osData.detalhes_setups || [];
            const detalhesSetups = nomesSetups.map((nome, i) => ({ ...(detalhesOrig[i] || {}), nome }));
            const setupDur = parseDuracaoTexto(form.setupTexto);
            const corteDur = parseDuracaoTexto(form.corteTexto);

            await editOrdemServico(osData.id, {
                programador: form.programador,
                tempoEstimadoSetupHoras: setupDur.h,
                tempoEstimadoSetupMinutos: setupDur.m,
                tempoEstimadoCorteHoras: corteDur.h,
                tempoEstimadoCorteMinutos: corteDur.m,
                numeroPrograma: form.numeroPrograma,
                linkPrograma: form.linkPrograma || null,
                checklistFerramentas: checklist,
                totalSetups,
                nomesSetups,
                detalhesSetups,
                programado: true,
            });
            onClose();
        } catch (err) {
            notificarApp(err?.message || 'Não foi possível salvar a programação.');
        }
        setSaving(false);
    };

    return (
        <>
            <Modal isOpen={isOpen} onClose={onClose} title={`Programar O.S. ${osData.codigo_peca || ''}`} maxWidth="max-w-lg">
                <form onSubmit={handleSubmit} className="space-y-3.5">
                    {linkDesenho && (
                        <div className="flex items-center gap-2 rounded-[7px] border border-[#262A33] bg-[#111318] px-3 py-2 text-xs">
                            <LinkIcon className="w-3.5 h-3.5 text-[#7B808F] shrink-0" />
                            <span className="text-[10.5px] uppercase font-semibold text-[#565B68] shrink-0">Desenho:</span>
                            <span className="font-mono text-[11.5px] text-[#9DA2AE] truncate" title={linkDesenho}>{linkDesenho}</span>
                        </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className={labelCls}>Programador</label>
                            <AppSelect value={form.programador} onChange={(e) => setForm((p) => ({ ...p, programador: e.target.value }))} className={inputCls}>
                                <option value="">Selecionar…</option>
                                {programadoresDoSetor.map((p) => <option key={p.id} value={p.nome}>{p.nome}</option>)}
                            </AppSelect>
                        </div>
                        <div>
                            <label className={labelCls}>Nº do programa</label>
                            <input
                                value={form.numeroPrograma}
                                onChange={(e) => setForm((p) => ({ ...p, numeroPrograma: e.target.value }))}
                                className={`${inputCls} font-mono`}
                                placeholder={isEdm ? 'Ex: W1001' : 'Ex: O1001'}
                            />
                        </div>
                    </div>

                    <div>
                        <label className={labelCls}>Caminho do programa (rede / pasta)</label>
                        <input
                            value={form.linkPrograma}
                            onChange={(e) => setForm((p) => ({ ...p, linkPrograma: e.target.value }))}
                            className={`${inputCls} font-mono`}
                            placeholder={isEdm ? '\\\\servidor\\wedm\\programas\\W1001.NC' : '\\\\servidor\\cnc\\programas\\O1001.NC'}
                        />
                    </div>

                    {/* Tempos previstos (formato compacto igual Nova O.S.) */}
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className={labelCls}>Setup previsto</label>
                            <div className="relative">
                                <Clock className="w-3.5 h-3.5 text-[#565B68] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <input
                                    type="text"
                                    value={form.setupTexto}
                                    onChange={(e) => setForm((p) => ({ ...p, setupTexto: e.target.value }))}
                                    placeholder="Ex: 30m"
                                    className={`${inputCls} pl-8 font-mono`}
                                />
                            </div>
                        </div>
                        <div>
                            <div className="flex items-center justify-between mb-1.5">
                                <label className="text-[10.5px] font-semibold text-[#7B808F] uppercase tracking-wider">
                                    {isEdm ? 'Corte a fio' : 'Usinagem prevista'}
                                </label>
                                {isEdm && (
                                    <button
                                        type="button"
                                        onClick={() => setShowCalc(true)}
                                        className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#4A9D74] hover:underline cursor-pointer"
                                    >
                                        <Calculator className="w-3 h-3" /> Calcular
                                    </button>
                                )}
                            </div>
                            <div className="relative">
                                <Clock className="w-3.5 h-3.5 text-[#565B68] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <input
                                    type="text"
                                    value={form.corteTexto}
                                    onChange={(e) => setForm((p) => ({ ...p, corteTexto: e.target.value }))}
                                    placeholder="Ex: 2h30"
                                    className={`${inputCls} pl-8 font-mono`}
                                />
                            </div>
                        </div>
                    </div>

                    {isCnc && (
                        <div className="rounded-[9px] border border-[#262A33] bg-[#111318] p-3 space-y-2.5">
                            <div className="flex items-center justify-between gap-3">
                                <div>
                                    <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#9DA2AE] block">
                                        Viradas de peça (Setups)
                                    </span>
                                    <span className="text-[11px] text-[#565B68]">Para mais de uma fixação (OP10, OP20…)</span>
                                </div>
                                <div className="inline-flex items-center rounded-[7px] border border-[#262A33] bg-[#181B22] overflow-hidden shrink-0">
                                    <button
                                        type="button"
                                        onClick={() => alterarTotalSetups(-1)}
                                        disabled={form.totalSetups <= 1}
                                        className="px-2.5 py-1.5 text-[#9DA2AE] hover:text-[#E7E9ED] hover:bg-[#1F232B] disabled:opacity-30 cursor-pointer"
                                    >
                                        <Minus className="w-3.5 h-3.5" />
                                    </button>
                                    <span className="px-3 py-1 font-mono text-xs font-semibold text-[#E7E9ED] min-w-[32px] text-center">
                                        {form.totalSetups}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => alterarTotalSetups(1)}
                                        disabled={form.totalSetups >= 10}
                                        className="px-2.5 py-1.5 text-[#9DA2AE] hover:text-[#E7E9ED] hover:bg-[#1F232B] disabled:opacity-30 cursor-pointer"
                                    >
                                        <Plus className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                            </div>

                            {form.totalSetups > 1 && (
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t border-[#262A33]">
                                    {ajustarNomesSetups(form.nomesSetups, form.totalSetups).map((nome, i) => (
                                        <div key={i} className="flex items-center gap-1.5">
                                            <span className="text-[10px] font-mono text-[#7B808F] shrink-0">{i + 1}º</span>
                                            <input
                                                type="text"
                                                value={nome}
                                                onChange={(e) => {
                                                    const next = ajustarNomesSetups(form.nomesSetups, form.totalSetups);
                                                    next[i] = e.target.value;
                                                    setForm((p) => ({ ...p, nomesSetups: next }));
                                                }}
                                                placeholder={`OP${(i + 1) * 10}`}
                                                className={`${inputCls} py-1.5 text-xs font-mono`}
                                            />
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {isCnc && (
                        <div className="rounded-[9px] border border-[#262A33] bg-[#111318] p-3 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#9DA2AE]">
                                    Ferramentas do estoque (opc.)
                                </span>
                                <button
                                    type="button"
                                    onClick={() => setForm((p) => ({ ...p, checklistFerramentas: [...(p.checklistFerramentas || []), novaLinhaChecklist()] }))}
                                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#D97D3D] hover:underline cursor-pointer"
                                >
                                    <Plus className="w-3.5 h-3.5" /> Adicionar
                                </button>
                            </div>

                            {(form.checklistFerramentas || []).length > 0 ? (
                                <div className="space-y-1.5">
                                    {form.checklistFerramentas.map((row, idx) => (
                                        <div key={row.id || idx} className="grid grid-cols-12 gap-1.5 items-center">
                                            <input
                                                className={`${inputCls} col-span-2 py-1.5 text-xs font-mono`}
                                                placeholder="T01"
                                                value={row.slot || ''}
                                                onChange={(e) => setLinha(idx, { slot: e.target.value })}
                                            />
                                            <AppSelect
                                                className={`${inputCls} col-span-9 py-1.5 text-xs`}
                                                value={row.estoqueItemId || ''}
                                                onChange={(e) => {
                                                    const item = itensEstoque.find((i) => i.id === e.target.value);
                                                    setLinha(idx, { estoqueItemId: e.target.value, nome: item?.nome || row.nome });
                                                }}
                                            >
                                                <option value="">{row.nome && !row.estoqueItemId ? `(CAM) ${row.nome}` : 'Ferramenta do estoque…'}</option>
                                                {itensEstoque.map((item) => (
                                                    <option key={item.id} value={item.id}>{item.nome} ({item.quantidade})</option>
                                                ))}
                                            </AppSelect>
                                            <button
                                                type="button"
                                                onClick={() => setForm((p) => ({ ...p, checklistFerramentas: p.checklistFerramentas.filter((_, i) => i !== idx) }))}
                                                className="col-span-1 flex justify-center text-[#565B68] hover:text-[#C85558] cursor-pointer"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <p className="text-[11px] text-[#565B68]">Nenhuma ferramenta vinculada.</p>
                            )}
                        </div>
                    )}

                    <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#262A33]">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-3.5 py-2 rounded-[7px] border border-[#262A33] bg-[#111318] hover:border-[#333844] text-xs font-semibold text-[#9DA2AE] hover:text-[#E7E9ED] cursor-pointer transition-colors"
                        >
                            Cancelar
                        </button>
                        <Button type="submit" variant="primary" size="sm" disabled={saving} className="px-4">
                            {saving ? 'Salvando…' : 'Liberar para set-up'}
                        </Button>
                    </div>
                </form>
            </Modal>

            <Modal
                isOpen={showCalc}
                onClose={() => setShowCalc(false)}
                title="Calculadora WEDM"
                maxWidth="max-w-sm"
                overlayClassName="z-[210]"
            >
                <CalculadoraTempoModal
                    initialQuantidade={parseInt(osData.quantidade, 10) || 1}
                    onCalculate={(h, m) => {
                        setForm((p) => ({ ...p, corteTexto: formatarDuracaoInput(h, m) }));
                        setShowCalc(false);
                    }}
                    onClose={() => setShowCalc(false)}
                />
            </Modal>
        </>
    );
}
