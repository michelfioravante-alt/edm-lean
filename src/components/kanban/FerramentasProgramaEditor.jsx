import React, { useRef, useState } from 'react';
import { ClipboardPaste, FileUp, Plus, Sparkles, Trash2, Wrench, X } from 'lucide-react';
import AppSelect from '../common/AppSelect';
import { novaLinhaChecklist } from '../../utils/ferramentasChecklist';
import { parsearConteudoCam } from '../../utils/camParser';

function proximoSlot(lista) {
    let maxNum = 0;
    (lista || []).forEach((r) => {
        const m = String(r.slot || '').match(/(\d+)/);
        if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
    });
    return `T${String(maxNum + 1).padStart(2, '0')}`;
}

function fmtMinutos(min) {
    if (!min || min <= 0) return '';
    const h = Math.floor(min / 60);
    const m = min % 60;
    if (h > 0 && m > 0) return `${h}h ${m}m`;
    if (h > 0) return `${h}h`;
    return `${m}m`;
}

/**
 * Editor universal de Ferramentas CNC (usado em Nova O.S. e em Programar O.S.).
 * Combina:
 *  1) Adição manual / seleção do Ferramental cadastrado com posição do magazine (T01, T02...)
 *  2) Importação assistida opcional de arquivo CAM (.nc/.tap/.mpf/.txt/.html) ou Ctrl+V
 *     que preenche tudo em rascunho editável + sugere o tempo previsto de usinagem.
 */
export default function FerramentasProgramaEditor({
    value = [],
    onChange,
    itensEstoque = [],
    onTempoExtraido,
    compact = false,
}) {
    const fileInputRef = useRef(null);
    const [importOpen, setImportOpen] = useState(false);
    const [textoColado, setTextoColado] = useState('');
    const [feedback, setFeedback] = useState(null); // { tipo: 'ok'|'warn', msg: string }

    const lista = Array.isArray(value) ? value : [];

    const setLinha = (idx, patch) => {
        const next = [...lista];
        next[idx] = { ...next[idx], ...patch };
        onChange?.(next);
    };

    const adicionarManual = () => {
        const slot = proximoSlot(lista);
        const nova = novaLinhaChecklist(null, slot);
        nova._modoLivre = itensEstoque.length === 0;
        onChange?.([...lista, nova]);
    };

    const removerLinha = (idx) => {
        onChange?.(lista.filter((_, i) => i !== idx));
    };

    const aplicarParse = (conteudo, origemLabel) => {
        const res = parsearConteudoCam(conteudo, itensEstoque);
        if (res.ferramentas.length > 0) {
            onChange?.(res.ferramentas);
        }
        if (res.tempoMinutos && onTempoExtraido) {
            const h = Math.floor(res.tempoMinutos / 60);
            const m = res.tempoMinutos % 60;
            onTempoExtraido({ horas: h, minutos: m, totalMinutos: res.tempoMinutos });
        }

        if (res.ferramentas.length > 0) {
            const partes = [`${res.ferramentas.length} ferramenta${res.ferramentas.length === 1 ? '' : 's'} extraída${res.ferramentas.length === 1 ? '' : 's'}`];
            if (res.tempoMinutos) partes.push(`tempo ${fmtMinutos(res.tempoMinutos)} preenchido`);
            setFeedback({ tipo: 'ok', msg: `${origemLabel}: ${partes.join(' · ')}. Revise abaixo antes de salvar.` });
            setImportOpen(false);
            setTextoColado('');
        } else if (res.tempoMinutos) {
            setFeedback({
                tipo: 'warn',
                msg: `Tempo ${fmtMinutos(res.tempoMinutos)} extraído, mas nenhuma ferramenta foi reconhecida — adicione manualmente abaixo.`,
            });
            setImportOpen(false);
            setTextoColado('');
        } else {
            setFeedback({
                tipo: 'warn',
                msg: 'Não consegui reconhecer ferramentas ou tempo neste formato. Use "+ Ferramenta" para lançar manualmente.',
            });
        }
    };

    const handleArquivo = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const text = await file.text();
            aplicarParse(text, file.name);
        } catch {
            setFeedback({ tipo: 'warn', msg: 'Não foi possível ler o arquivo selecionado.' });
        } finally {
            e.target.value = '';
        }
    };

    const inputCls = 'w-full px-2.5 py-1.5 border border-[#262A33] bg-[#111318] rounded-[6px] text-[#E7E9ED] text-xs placeholder-[#565B68] focus:outline-none focus:border-[#D97D3D] transition-colors';

    return (
        <div className={`rounded-[9px] border border-[#262A33] bg-[#111318] ${compact ? 'p-2.5' : 'p-3'} space-y-2.5`}>
            {/* Cabeçalho com as duas ações claras: Manual + Importar CAM */}
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                    <Wrench className="w-3.5 h-3.5 text-[#D97D3D] shrink-0" />
                    <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#9DA2AE]">
                        Ferramentas CNC (magazine)
                    </span>
                    {lista.length > 0 && (
                        <span className="font-mono text-[10px] text-[#D97D3D] font-semibold">
                            {lista.length}
                        </span>
                    )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                    <button
                        type="button"
                        onClick={() => { setImportOpen((o) => !o); setFeedback(null); }}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-[6px] border text-[11px] font-semibold transition-colors cursor-pointer ${
                            importOpen
                                ? 'border-[#D97D3D] bg-[#D97D3D]/15 text-[#D97D3D]'
                                : 'border-[#262A33] bg-[#181B22] text-[#9DA2AE] hover:text-[#E7E9ED] hover:border-[#333844]'
                        }`}
                        title="Importar ferramentas e tempo de arquivo .nc/.html ou texto do CAM"
                    >
                        <Sparkles className="w-3 h-3 text-[#D97D3D]" />
                        <span>Importar CAM</span>
                    </button>

                    <button
                        type="button"
                        onClick={adicionarManual}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] bg-[#D97D3D]/15 hover:bg-[#D97D3D]/25 border border-[#D97D3D]/40 text-[11px] font-semibold text-[#D97D3D] cursor-pointer transition-colors"
                    >
                        <Plus className="w-3 h-3" />
                        <span>Ferramenta</span>
                    </button>
                </div>
            </div>

            {/* Painel assistido de importação (arquivo NC/HTML ou Ctrl+V) */}
            {importOpen && (
                <div className="rounded-[8px] border border-[#D97D3D]/35 bg-[#181B22] p-3 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                        <p className="text-[11px] text-[#9DA2AE] leading-snug">
                            Suba um programa <strong className="text-[#E7E9ED]">.nc / .tap / .mpf / .html</strong> do CAM ou cole a lista de ferramentas abaixo. Tudo cai editável para você conferir.
                        </p>
                        <button
                            type="button"
                            onClick={() => setImportOpen(false)}
                            className="p-0.5 text-[#565B68] hover:text-[#E7E9ED] cursor-pointer shrink-0"
                            aria-label="Fechar importador"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept=".nc,.tap,.mpf,.ptp,.txt,.html,.htm,.cnc,.iso,.pim,.h"
                            onChange={handleArquivo}
                            className="hidden"
                        />
                        <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[7px] border border-[#333844] bg-[#111318] hover:border-[#D97D3D] text-xs font-semibold text-[#E7E9ED] cursor-pointer transition-colors"
                        >
                            <FileUp className="w-3.5 h-3.5 text-[#D97D3D]" />
                            Escolher arquivo
                        </button>

                        <button
                            type="button"
                            disabled={!textoColado.trim()}
                            onClick={() => aplicarParse(textoColado, 'Texto colado')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[7px] bg-[#D97D3D] hover:bg-[#c46d32] disabled:opacity-40 text-[#111318] text-xs font-semibold cursor-pointer transition-colors"
                        >
                            <ClipboardPaste className="w-3.5 h-3.5" />
                            Extrair ferramentas
                        </button>
                    </div>

                    <textarea
                        rows={3}
                        value={textoColado}
                        onChange={(e) => setTextoColado(e.target.value)}
                        placeholder={'Ou cole aqui (Ctrl+V):\nT01 Fresa Topo Ø10mm\nT02 Broca Ø8.5mm\nTempo: 1h 20m'}
                        className="w-full px-2.5 py-2 border border-[#262A33] bg-[#111318] rounded-[7px] text-[#E7E9ED] text-xs font-mono placeholder-[#565B68] focus:outline-none focus:border-[#D97D3D] resize-none"
                    />
                </div>
            )}

            {/* Feedback do parser */}
            {feedback && (
                <div
                    className={`rounded-[7px] border px-2.5 py-1.5 text-[11px] flex items-center justify-between gap-2 ${
                        feedback.tipo === 'ok'
                            ? 'border-[#4A9D74]/40 bg-[#4A9D74]/10 text-[#4A9D74]'
                            : 'border-[#C99A4A]/40 bg-[#C99A4A]/10 text-[#C99A4A]'
                    }`}
                >
                    <span>{feedback.msg}</span>
                    <button type="button" onClick={() => setFeedback(null)} className="opacity-70 hover:opacity-100 cursor-pointer shrink-0">
                        <X className="w-3 h-3" />
                    </button>
                </div>
            )}

            {/* Lista editável (posição do magazine + seleção do estoque OU texto livre manual) */}
            {lista.length > 0 ? (
                <div className="space-y-1.5">
                    {lista.map((row, idx) => {
                        const modoLivre = row._modoLivre || (!row.estoqueItemId && Boolean(row.nome));
                        return (
                            <div key={row.id || idx} className="grid grid-cols-12 gap-1.5 items-center">
                                <input
                                    className={`${inputCls} col-span-3 sm:col-span-2 font-mono font-semibold text-center uppercase`}
                                    placeholder="T01"
                                    value={row.slot || ''}
                                    onChange={(e) => setLinha(idx, { slot: e.target.value.toUpperCase() })}
                                    title="Posição no magazine (ex.: T01, T02)"
                                />

                                {modoLivre ? (
                                    <div className="col-span-8 sm:col-span-9 flex items-center gap-1 min-w-0">
                                        <input
                                            className={`${inputCls} flex-1 min-w-0`}
                                            placeholder="Ex: Fresa Topo Ø10mm Metal Duro"
                                            value={row.nome || ''}
                                            onChange={(e) => setLinha(idx, { nome: e.target.value, estoqueItemId: '', estoque_item_id: '' })}
                                        />
                                        {itensEstoque.length > 0 && (
                                            <button
                                                type="button"
                                                onClick={() => setLinha(idx, { _modoLivre: false })}
                                                className="px-2 py-1.5 rounded-[6px] border border-[#262A33] bg-[#181B22] hover:border-[#D97D3D]/50 text-[10px] font-semibold text-[#9DA2AE] hover:text-[#E7E9ED] whitespace-nowrap cursor-pointer shrink-0"
                                                title="Vincular a uma ferramenta cadastrada no ferramental"
                                            >
                                                Vincular
                                            </button>
                                        )}
                                    </div>
                                ) : (
                                    <div className="col-span-8 sm:col-span-9 flex items-center gap-1 min-w-0">
                                        <AppSelect
                                            className={`${inputCls} flex-1 min-w-0`}
                                            value={row.estoqueItemId || ''}
                                            onChange={(e) => {
                                                if (e.target.value === '__manual__') {
                                                    setLinha(idx, { _modoLivre: true, estoqueItemId: '', estoque_item_id: '', nome: '' });
                                                    return;
                                                }
                                                const item = itensEstoque.find((i) => i.id === e.target.value);
                                                setLinha(idx, {
                                                    estoqueItemId: e.target.value,
                                                    estoque_item_id: e.target.value,
                                                    nome: item?.nome || '',
                                                });
                                            }}
                                        >
                                            <option value="">Escolher do ferramental…</option>
                                            {itensEstoque.map((item) => (
                                                <option key={item.id} value={item.id}>
                                                    {item.nome} ({item.quantidade} {item.unidade || 'un'})
                                                </option>
                                            ))}
                                            <option value="__manual__">✎ Outro nome (só instrução de set-up)…</option>
                                        </AppSelect>
                                    </div>
                                )}

                                <button
                                    type="button"
                                    onClick={() => removerLinha(idx)}
                                    className="col-span-1 flex justify-center p-1 text-[#565B68] hover:text-[#C85558] cursor-pointer"
                                    title="Remover ferramenta"
                                >
                                    <Trash2 className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        );
                    })}
                </div>
            ) : (
                <p className="text-[11px] text-[#565B68]">
                    Opcional — clique em <strong className="text-[#9DA2AE]">+ Ferramenta</strong> para adicionar manualmente ou <strong className="text-[#9DA2AE]">Importar CAM</strong> para ler um arquivo/lista.
                </p>
            )}
        </div>
    );
}
