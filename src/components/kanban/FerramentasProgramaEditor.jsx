import React, { useRef, useState } from 'react';
import { ClipboardPaste, Clock, FileUp, Image as ImageIcon, Link2, Plus, Sparkles, Trash2, Wrench, X } from 'lucide-react';
import AppSelect from '../common/AppSelect';
import { novaLinhaChecklist } from '../../utils/ferramentasChecklist';
import { extrairCamComIA, parsearConteudoCam } from '../../utils/camParser';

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
 * - Adição manual / seleção do Ferramental cadastrado com posição do magazine (T01, T02...) e tempo opcional (min)
 * - Importação assistida de arquivo CAM (.nc/.tap/.mpf/.txt/.html) ou Ctrl+V
 * - Soma automática dos tempos por ferramenta quando o CAM não informa um total
 * - Área rolável própria (suporta 15–30+ ferramentas sem estourar o modal)
 * - Preparado para plugar API de IA multimodal via `extrairCamComIA`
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
    const [imagemCam, setImagemCam] = useState(null); // { nome, previewUrl, file } — pronto para futura API de IA
    const [feedback, setFeedback] = useState(null); // { tipo: 'ok'|'warn', msg: string }

    const lista = Array.isArray(value) ? value : [];
    const somaMinutos = lista.reduce((acc, r) => acc + (Math.max(0, Number(r.tempoMinutos) || 0)), 0);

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

    const aplicarTempoNaOs = (totalMin) => {
        if (!totalMin || totalMin <= 0 || !onTempoExtraido) return;
        const h = Math.floor(totalMin / 60);
        const m = totalMin % 60;
        onTempoExtraido({ horas: h, minutos: m, totalMinutos: totalMin });
    };

    const aplicarParse = async (conteudo, origemLabel) => {
        // Tenta futura API de IA primeiro (quando configurada); se retornar null, usa o parser local
        const resIa = await extrairCamComIA(conteudo, itensEstoque);
        const res = resIa || parsearConteudoCam(conteudo, itensEstoque);

        if (res.ferramentas.length > 0) {
            onChange?.(res.ferramentas);
        }
        if (res.tempoMinutos) {
            aplicarTempoNaOs(res.tempoMinutos);
        }

        if (res.ferramentas.length > 0) {
            const partes = [`${res.ferramentas.length} ferramenta${res.ferramentas.length === 1 ? '' : 's'}`];
            if (res.tempoMinutos) {
                partes.push(
                    res.tempoVeioDaSoma
                        ? `soma ${fmtMinutos(res.tempoMinutos)} aplicada`
                        : `tempo ${fmtMinutos(res.tempoMinutos)} aplicado`,
                );
            }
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

    const limparImagemCam = () => {
        if (imagemCam?.previewUrl) URL.revokeObjectURL(imagemCam.previewUrl);
        setImagemCam(null);
    };

    const processarImagemOuPdfCam = async (file) => {
        if (!file) return;
        const ehImagem = String(file.type || '').startsWith('image/');
        const previewUrl = ehImagem ? URL.createObjectURL(file) : null;
        if (imagemCam?.previewUrl) URL.revokeObjectURL(imagemCam.previewUrl);
        setImagemCam({ nome: file.name || 'Print colado', previewUrl, file });

        const resIa = await extrairCamComIA({ tipo: ehImagem ? 'imagem' : 'pdf', file }, itensEstoque);
        if (resIa) {
            if (resIa.ferramentas?.length) onChange?.(resIa.ferramentas);
            if (resIa.tempoMinutos) aplicarTempoNaOs(resIa.tempoMinutos);
            setFeedback({
                tipo: 'ok',
                msg: `${file.name || 'Print'}: ${resIa.ferramentas?.length || 0} ferramenta(s) lida(s) via IA. Revise abaixo.`,
            });
            setImportOpen(false);
            return;
        }

        setFeedback({
            tipo: 'warn',
            msg: 'Print/PDF recebido! A leitura automática de imagem/PDF fica pronta assim que conectar a API de IA em camParser.js. Por enquanto, cole o texto ou suba .nc / .html.',
        });
    };

    const handleArquivo = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const tipo = String(file.type || '').toLowerCase();
            if (tipo.startsWith('image/') || tipo === 'application/pdf' || /\.pdf$/i.test(file.name)) {
                await processarImagemOuPdfCam(file);
            } else {
                const text = await file.text();
                await aplicarParse(text, file.name);
            }
        } catch {
            setFeedback({ tipo: 'warn', msg: 'Não foi possível ler o arquivo selecionado.' });
        } finally {
            e.target.value = '';
        }
    };

    const handlePasteCaixa = async (e) => {
        const items = Array.from(e.clipboardData?.items || []);
        const imgItem = items.find((it) => it.type && it.type.startsWith('image/'));
        const file = imgItem?.getAsFile?.()
            || Array.from(e.clipboardData?.files || []).find((f) => f.type?.startsWith('image/'));
        if (!file) return;
        e.preventDefault();
        e.stopPropagation();
        await processarImagemOuPdfCam(file);
    };

    const inputCls = 'w-full px-2.5 py-1.5 border border-[#262A33] bg-[#111318] rounded-[6px] text-[#E7E9ED] text-xs placeholder-[#565B68] focus:outline-none focus:border-[#D97D3D] transition-colors';

    return (
        <div className={`rounded-[9px] border border-[#262A33] bg-[#111318] ${compact ? 'p-3' : 'p-3.5'} space-y-2.5`}>
            {/* Cabeçalho com as duas ações claras: Importar CAM + Manual */}
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <Wrench className="w-3.5 h-3.5 text-[#D97D3D] shrink-0" />
                    <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#9DA2AE]">
                        Ferramentas CNC (magazine)
                    </span>
                    {lista.length > 0 && (
                        <span className="font-mono text-[10.5px] text-[#D97D3D] font-semibold">
                            {lista.length} {lista.length === 1 ? 'item' : 'itens'}
                        </span>
                    )}
                    {somaMinutos > 0 && onTempoExtraido && (
                        <button
                            type="button"
                            onClick={() => aplicarTempoNaOs(somaMinutos)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[#4A9D74]/40 bg-[#4A9D74]/10 hover:bg-[#4A9D74]/20 text-[10.5px] font-mono font-semibold text-[#4A9D74] cursor-pointer transition-colors"
                            title="Aplicar a soma dos tempos das ferramentas no campo Usinagem CNC"
                        >
                            <Clock className="w-3 h-3" />
                            Soma {fmtMinutos(somaMinutos)} · aplicar
                        </button>
                    )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                    <button
                        type="button"
                        onClick={() => { setImportOpen((o) => !o); setFeedback(null); }}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] border text-[11px] font-semibold transition-colors cursor-pointer ${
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
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] bg-[#D97D3D]/15 hover:bg-[#D97D3D]/25 border border-[#D97D3D]/40 text-[11px] font-semibold text-[#D97D3D] cursor-pointer transition-colors"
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
                            Suba um arquivo <strong className="text-[#E7E9ED]">.nc / .tap / .mpf / .html</strong>, cole a lista ou dê <strong className="text-[#E7E9ED]">Ctrl+V</strong> num print da folha CAM (pronto para IA).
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
                            accept=".nc,.tap,.mpf,.ptp,.txt,.html,.htm,.cnc,.iso,.pim,.h,.pdf,image/*"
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
                        onPaste={handlePasteCaixa}
                        placeholder={'Cole texto ou print (Ctrl+V) da folha CAM:\nT01 Fresa Topo Ø10mm - 25 min\nT02 Broca Ø8.5mm - 12 min'}
                        className="w-full px-2.5 py-2 border border-[#262A33] bg-[#111318] rounded-[7px] text-[#E7E9ED] text-xs font-mono placeholder-[#565B68] focus:outline-none focus:border-[#D97D3D] resize-none"
                    />

                    {imagemCam && (
                        <div className="flex items-center justify-between gap-2 rounded-[7px] border border-[#262A33] bg-[#111318] px-2.5 py-1.5">
                            <div className="flex items-center gap-2 min-w-0">
                                {imagemCam.previewUrl ? (
                                    <img src={imagemCam.previewUrl} alt="Print CAM" className="w-9 h-9 rounded object-cover border border-[#333844] shrink-0" />
                                ) : (
                                    <ImageIcon className="w-4 h-4 text-[#D97D3D] shrink-0" />
                                )}
                                <span className="text-[11px] text-[#E7E9ED] truncate">{imagemCam.nome}</span>
                            </div>
                            <button
                                type="button"
                                onClick={limparImagemCam}
                                className="p-1 text-[#565B68] hover:text-[#C85558] cursor-pointer shrink-0"
                                title="Remover print"
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    )}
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

            {/* Lista editável com rolagem interna própria (suporta 15–30+ ferramentas sem deformar o modal) */}
            {lista.length > 0 ? (
                <div className="max-h-[210px] overflow-y-auto pr-1 space-y-1.5 custom-scrollbar">
                    {lista.map((row, idx) => {
                        const modoLivre = row._modoLivre !== undefined
                            ? row._modoLivre
                            : (!row.estoqueItemId && Boolean(row.nome));

                        return (
                            <div key={row.id || idx} className="grid grid-cols-12 gap-1.5 items-center">
                                {/* Posição no magazine */}
                                <input
                                    className={`${inputCls} col-span-2 sm:col-span-2 font-mono font-semibold text-center uppercase px-1.5`}
                                    placeholder="T01"
                                    value={row.slot || ''}
                                    onChange={(e) => setLinha(idx, { slot: e.target.value.toUpperCase() })}
                                    title="Posição no magazine (ex.: T01, T02)"
                                />

                                {/* Ferramenta (estoque ou livre) */}
                                {modoLivre ? (
                                    <div className="col-span-7 sm:col-span-7 flex items-center gap-1 min-w-0">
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
                                                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-[6px] border border-[#262A33] bg-[#181B22] hover:border-[#D97D3D]/60 text-[10.5px] font-semibold text-[#9DA2AE] hover:text-[#D97D3D] whitespace-nowrap cursor-pointer shrink-0 transition-colors"
                                                title="Trocar para lista de ferramentas cadastradas no Ferramental"
                                            >
                                                <Link2 className="w-3 h-3" />
                                                <span className="hidden sm:inline">Vincular</span>
                                            </button>
                                        )}
                                    </div>
                                ) : (
                                    <div className="col-span-7 sm:col-span-7 min-w-0">
                                        <AppSelect
                                            className={`${inputCls}`}
                                            value={row.estoqueItemId || ''}
                                            onChange={(e) => {
                                                if (e.target.value === '__manual__') {
                                                    setLinha(idx, { _modoLivre: true, estoqueItemId: '', estoque_item_id: '' });
                                                    return;
                                                }
                                                const item = itensEstoque.find((i) => i.id === e.target.value);
                                                setLinha(idx, {
                                                    _modoLivre: false,
                                                    estoqueItemId: e.target.value,
                                                    estoque_item_id: e.target.value,
                                                    nome: item?.nome || row.nome || '',
                                                });
                                            }}
                                        >
                                            <option value="">
                                                {row.nome && !row.estoqueItemId ? `(CAM) ${row.nome}` : 'Escolher do ferramental…'}
                                            </option>
                                            {itensEstoque.map((item) => (
                                                <option key={item.id} value={item.id}>
                                                    {item.nome} ({item.quantidade} {item.unidade || 'un'})
                                                </option>
                                            ))}
                                            <option value="__manual__">✎ Outro nome (só instrução de set-up)…</option>
                                        </AppSelect>
                                    </div>
                                )}

                                {/* Tempo opcional por ferramenta (em minutos) */}
                                <div className="col-span-2 flex items-center relative">
                                    <input
                                        type="text"
                                        inputMode="numeric"
                                        value={row.tempoMinutos ? String(row.tempoMinutos) : ''}
                                        onChange={(e) => {
                                            const dig = e.target.value.replace(/\D/g, '').slice(0, 4);
                                            setLinha(idx, { tempoMinutos: dig ? parseInt(dig, 10) : 0 });
                                        }}
                                        placeholder="min"
                                        title="Tempo estimado desta ferramenta em minutos (opcional)"
                                        className={`${inputCls} font-mono text-right pr-6 px-1.5`}
                                    />
                                    <span className="pointer-events-none absolute right-2 text-[10px] font-mono text-[#565B68]">m</span>
                                </div>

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
                    Opcional — clique em <strong className="text-[#9DA2AE]">+ Ferramenta</strong> para adicionar manualmente ou <strong className="text-[#9DA2AE]">Importar CAM</strong> para ler arquivo/lista.
                </p>
            )}
        </div>
    );
}
