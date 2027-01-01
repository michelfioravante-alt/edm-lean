import React, { useState, useEffect } from 'react';
import Modal from '../common/Modal';
import Button from '../common/Button';
import { useAppStore } from '../../store/useAppStore';

import { MOTIVOS_PAUSA_CNC } from '../../constants/cncProcess';
import { SECTORS, filtrarRecursosDoSetor, normalizarSetorId } from '../../constants/sectorConstants';
import {
    estoqueParaFerramental,
    filtrarInsumosParaMaquina,
    formatarQtdEstoque,
    parseQtdEstoque,
    qtdEstoque,
    stepUnidadeEstoque,
    unidadeEstoque,
    unidadePermiteDecimal,
} from '../../utils/estoque';
import AppSelect from '../common/AppSelect';

export default function PauseModal({ isOpen, onClose, onConfirm, osData }) {
    const { estoque, maquinas, operadores, ferramental, registrarTrocaConsumivel, configuracoesGlobais, ferramentasMaquina, activeSector, notificarApp } = useAppStore();

    const osSector = normalizarSetorId(osData?.setor || activeSector || 'CNC');
    const MOTIVOS_PAUSA = SECTORS[osSector]?.motivosPausa || MOTIVOS_PAUSA_CNC;

    const filteredEstoque = estoqueParaFerramental(estoque || []).filter(item => {
        if (!item.setor || item.setor === 'TODOS' || osSector === 'TODOS') return true;
        return normalizarSetorId(item.setor) === osSector;
    });

    const { itens: filteredMaquinas } = filtrarRecursosDoSetor(maquinas, osSector);
    const { itens: filteredOperadores } = filtrarRecursosDoSetor(operadores, osSector);



    const estrategiaOs = osData?.estrategia_ferramental
        || configuracoesGlobais?.modoMagazineDefault || 'individual';
    const isModoLote = estrategiaOs === 'lote';

    const [motivo, setMotivo] = useState('');
    const [observacao, setObservacao] = useState('');
    const isMotivoTrocaInsumo = motivo === 'Troca de Insumo' || motivo === 'Troca de Resina / Filtro';

    // Estados específicos para Troca de Insumo
    const [trocaMaquina, setTrocaMaquina] = useState('');
    const [trocaInsumo, setTrocaInsumo] = useState('');
    const [trocaQtd, setTrocaQtd] = useState('1');
    const [trocaOperador, setTrocaOperador] = useState('');

    // Estados compartilhados troca/quebra de ferramenta (modo individual)
    const [ferramentaEstoqueId, setFerramentaEstoqueId] = useState('');
    const [ferramentaMaquina, setFerramentaMaquina] = useState('');
    const [ferramentaOperador, setFerramentaOperador] = useState('');
    const [ferramentaSaiuId, setFerramentaSaiuId] = useState('');
    const [trocaSlot, setTrocaSlot] = useState('');
    const [baixarEstoqueTroca, setBaixarEstoqueTroca] = useState(false);
    const [quebraRetroativo, setQuebraRetroativo] = useState(false);
    const [horaInicioQuebra, setHoraInicioQuebra] = useState('');
    const [horaFimQuebra, setHoraFimQuebra] = useState('');
    const [acaoReposicao, setAcaoReposicao] = useState('igual'); // 'igual' | 'outra' | 'nenhuma'
    const [substitutaEstoqueId, setSubstitutaEstoqueId] = useState('');
    const [quebraSlot, setQuebraSlot] = useState('');
    const [ferramentalQuebradoId, setFerramentalQuebradoId] = useState('');

    // Estados específicos para Falta de Energia
    const [horaInicioEnergia, setHoraInicioEnergia] = useState('');
    const [horaFimEnergia, setHoraFimEnergia] = useState('');
    const [aplicarGlobal, setAplicarGlobal] = useState(true);

    // Pausa retroativa universal (para qualquer motivo padrão, ex.: máquina parou na madrugada)
    const [pausaRetroativa, setPausaRetroativa] = useState(false);
    const [horaInicioRetro, setHoraInicioRetro] = useState('');
    const [horaFimRetro, setHoraFimRetro] = useState('');

    const isAlreadyPaused = osData?.is_pausado;
    const MOTIVOS_FLUXO_PROPRIO = [
        'Envio Tratamento Térmico (Ext.)',
        'Troca de Ferramenta',
        'Quebra de Ferramenta',
        'Falta de Energia',
        'Troca de Insumo',
        'Troca de Resina / Filtro',
    ];
    const podeSerRetroativa = !isAlreadyPaused && !!motivo && !MOTIVOS_FLUXO_PROPRIO.includes(motivo);

    const maquinaOsNome = osData?.maquina_nome || '';
    const ferramentasNaMaquina = (ferramentasMaquina || []).filter(
        (f) => (f.maquinaNome || f.maquina_nome) === maquinaOsNome || (f.osId || f.os_id) === osData?.id
    );

    const maqQuebraObj = maquinas.find((m) => m.id === ferramentaMaquina);
    const ferramentalNaMaquina = (ferramental || []).filter(
        (f) => f.status === 'em_uso' && maqQuebraObj && f.maquina_id === maqQuebraObj.id
    );

    // Auto-vincula peça física em Ferramental se o SKU escolhido bater com uma ferramenta alocada na máquina
    useEffect(() => {
        if (motivo !== 'Quebra de Ferramenta' || !ferramentaEstoqueId) return;
        const match = ferramentalNaMaquina.find((f) => f.estoque_item_id === ferramentaEstoqueId);
        if (match && !ferramentalQuebradoId) {
            setFerramentalQuebradoId(match.id);
        }
    }, [motivo, ferramentaEstoqueId, ferramentalNaMaquina.length]);

    const [salvandoTroca, setSalvandoTroca] = useState(false);

    useEffect(() => {
        if (!isOpen || !osData) return;
        const m = maquinaOsNome ? maquinas.find((x) => x.nome === maquinaOsNome) : null;
        const op = osData.operador_atual;
        if (motivo === 'Quebra de Ferramenta' || motivo === 'Troca de Ferramenta') {
            if (m && !ferramentaMaquina) setFerramentaMaquina(m.id);
            if (op && !ferramentaOperador) setFerramentaOperador(op);
        } else if (isMotivoTrocaInsumo) {
            if (m && !trocaMaquina) setTrocaMaquina(m.id);
            if (op && !trocaOperador) setTrocaOperador(op);
        }
    }, [isOpen, osData, motivo, isMotivoTrocaInsumo, maquinas, ferramentaMaquina, ferramentaOperador, trocaMaquina, trocaOperador, maquinaOsNome]);

    const resetForm = () => {
        setMotivo('');
        setObservacao('');
        setTrocaMaquina('');
        setTrocaInsumo('');
        setTrocaQtd('1');
        setTrocaOperador('');
        setFerramentaEstoqueId('');
        setFerramentaMaquina('');
        setFerramentaOperador('');
        setFerramentaSaiuId('');
        setTrocaSlot('');
        setBaixarEstoqueTroca(false);
        setQuebraRetroativo(false);
        setHoraInicioQuebra('');
        setHoraFimQuebra('');
        setAcaoReposicao('igual');
        setSubstitutaEstoqueId('');
        setQuebraSlot('');
        setFerramentalQuebradoId('');
        setHoraInicioEnergia('');
        setHoraFimEnergia('');
        setAplicarGlobal(true);
        setPausaRetroativa(false);
        setHoraInicioRetro('');
        setHoraFimRetro('');
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (salvandoTroca) return;
        let obsFinal = observacao;

        if (!isAlreadyPaused && isMotivoTrocaInsumo) {
            if (!trocaMaquina || !trocaInsumo || !trocaOperador) {
                notificarApp('Preencha a máquina, o insumo e o operador para registrar a troca.', 'aviso');
                return;
            }
            const itemObj = estoque.find((i) => i.id === trocaInsumo);
            const unItem = unidadeEstoque(itemObj);
            const qtdBaixa = parseQtdEstoque(trocaQtd, unItem);
            if (!itemObj || qtdBaixa <= 0 || qtdEstoque(itemObj) < qtdBaixa) {
                notificarApp('Sem saldo suficiente no estoque para essa troca.', 'aviso');
                return;
            }
            setSalvandoTroca(true);
            try {
                await registrarTrocaConsumivel(trocaMaquina, trocaInsumo, trocaOperador, {
                    quantidade: qtdBaixa,
                    observacao: observacao || motivo,
                });
            } catch (err) {
                setSalvandoTroca(false);
                notificarApp(err?.message || 'Não foi possível registrar a troca de insumo.');
                return;
            }
            setSalvandoTroca(false);

            const nomeMaquina = maquinas.find(m => m.id === trocaMaquina)?.nome || 'Máquina';
            obsFinal = `${motivo}: ${itemObj.nome} (${formatarQtdEstoque(qtdBaixa, unItem)} ${unItem}) na máquina ${nomeMaquina} por ${trocaOperador}. ${observacao}`.trim();
        } else if (!isAlreadyPaused && motivo === 'Troca de Ferramenta') {
            if (!ferramentaEstoqueId || !ferramentaMaquina || !ferramentaOperador) {
                notificarApp('Selecione a ferramenta do estoque, a máquina e o operador.', 'aviso');
                return;
            }
            const item = estoque.find((i) => i.id === ferramentaEstoqueId);
            if (baixarEstoqueTroca && (!item || qtdEstoque(item) < 1)) {
                notificarApp('Sem saldo em estoque para dar baixa nesta ferramenta.', 'aviso');
                return;
            }
            const maquinaNome = maquinas.find((m) => m.id === ferramentaMaquina)?.nome || '';
            onConfirm({
                tipo: 'trocaFerramentaEstoque',
                estoqueItemId: ferramentaEstoqueId,
                itemNome: item?.nome || '',
                maquinaNome,
                operadorNome: ferramentaOperador,
                codigoPeca: osData.codigo_peca || '',
                observacao,
                slot: trocaSlot.trim() || null,
                ferramentaSaiuId: ferramentaSaiuId || null,
                fimDeCiclo: !!ferramentaSaiuId || isModoLote,
                baixarEstoque: baixarEstoqueTroca,
            });
            resetForm();
            return;
        } else if (!isAlreadyPaused && motivo === 'Quebra de Ferramenta') {
            if (!ferramentaEstoqueId || !ferramentaMaquina || !ferramentaOperador) {
                notificarApp('Selecione a ferramenta que quebrou, a máquina e o operador.', 'aviso');
                return;
            }
            if (acaoReposicao === 'outra' && !substitutaEstoqueId) {
                notificarApp('Escolha qual ferramenta substituta foi montada na máquina.', 'aviso');
                return;
            }
            if (quebraRetroativo) {
                if (!horaInicioQuebra || !horaFimQuebra) {
                    notificarApp('Informe o horário de início e término da parada por quebra.', 'aviso');
                    return;
                }
                const [hIni, mIni] = horaInicioQuebra.split(':').map(Number);
                const [hFim, mFim] = horaFimQuebra.split(':').map(Number);
                const inicioMin = hIni * 60 + mIni;
                const fimMin = hFim * 60 + mFim;
                if (isNaN(inicioMin) || isNaN(fimMin) || fimMin === inicioMin) {
                    notificarApp('Horário de retorno deve ser diferente do horário de início (pode cruzar meia-noite).', 'aviso');
                    return;
                }
            }

            const item = estoque.find((i) => i.id === ferramentaEstoqueId);
            const subItem = acaoReposicao === 'outra' ? estoque.find((i) => i.id === substitutaEstoqueId) : null;
            const maquinaNome = maquinas.find((m) => m.id === ferramentaMaquina)?.nome || '';

            onConfirm({
                tipo: 'quebraFerramenta',
                retroativo: quebraRetroativo,
                estoqueItemId: ferramentaEstoqueId,
                itemNome: item?.nome || '',
                maquinaNome,
                operadorNome: ferramentaOperador,
                codigoPeca: osData.codigo_peca || '',
                observacao,
                horaInicioQuebra: quebraRetroativo ? horaInicioQuebra : null,
                horaFimQuebra: quebraRetroativo ? horaFimQuebra : null,
                acaoReposicao,
                substitutaEstoqueId: acaoReposicao === 'outra' ? substitutaEstoqueId : null,
                substitutaItemNome: subItem?.nome || '',
                slot: quebraSlot.trim() || null,
                ferramentalQuebradoId: ferramentalQuebradoId || null,
            });

            resetForm();
            return;
        } else if (!isAlreadyPaused && motivo === 'Falta de Energia') {
            if (!horaInicioEnergia || !horaFimEnergia) {
                notificarApp('Preencha o horário de início e término da falta de energia.', 'aviso');
                return;
            }

            const [hIni, mIni] = horaInicioEnergia.split(':').map(Number);
            const [hFim, mFim] = horaFimEnergia.split(':').map(Number);
            const inicioMin = hIni * 60 + mIni;
            const fimMin = hFim * 60 + mFim;
            if (isNaN(inicioMin) || isNaN(fimMin) || fimMin <= inicioMin) {
                notificarApp('Horário de retorno deve ser maior que o horário de início.', 'aviso');
                return;
            }

            obsFinal = `Período sem energia: de ${horaInicioEnergia} às ${horaFimEnergia}. ${observacao}`.trim();

            onConfirm({
                tipo: 'faltaEnergiaRetroativa',
                horaInicioEnergia,
                horaFimEnergia,
                observacaoPausa: obsFinal,
                aplicarGlobal
            });

            resetForm();
            return;
        } else if (podeSerRetroativa && pausaRetroativa) {
            if (!horaInicioRetro || !horaFimRetro) {
                notificarApp('Informe o horário de início e retorno da parada retroativa.', 'aviso');
                return;
            }
            if (horaInicioRetro === horaFimRetro) {
                notificarApp('Horário de retorno deve ser diferente do início.', 'aviso');
                return;
            }
            const obsRetro = `Parada retroativa (${horaInicioRetro} → ${horaFimRetro})${observacao ? ` · ${observacao}` : ''}`;
            onConfirm({
                tipo: 'pausaRetroativaGenerica',
                motivo,
                horaInicio: horaInicioRetro,
                horaFim: horaFimRetro,
                observacao: obsRetro,
            });
            resetForm();
            return;
        }

        if (isAlreadyPaused) {
            onConfirm({
                isPausado: false,
                motivoPausa: null,
                observacaoPausa: null,
                dataRetomada: new Date().toISOString()
            });
        } else {
            onConfirm({
                isPausado: true,
                motivoPausa: motivo,
                observacaoPausa: obsFinal,
                dataPausa: new Date().toISOString()
            });
        }

        resetForm();
    };

    if (!osData) return null;

    const codigoPeca = osData.codigo_peca;

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={isAlreadyPaused ? `Retomar Produção: ${codigoPeca}` : `Pausar O.S: ${codigoPeca}`}
            maxWidth="max-w-md"
        >
            <form onSubmit={handleSubmit} className="space-y-4">
                {isAlreadyPaused ? (
                    <div className="bg-[#181B22] border border-[#4A9D74]/30 p-8 rounded-xl text-[#E7E9ED] shadow-xl relative overflow-hidden text-center">
                        <div className="absolute top-0 left-0 w-full h-1.5 bg-kanban-green"></div>
                        <h3 className="text-2xl font-bold text-white mb-2 tracking-tight">Deseja Retomar Produção?</h3>
                        <p className="text-[#7B808F] text-sm">A workstation será reativada e o cronômetro voltará a contar.</p>
                    </div>
                ) : (
                    <>
                        <div>
                            <label className="block text-sm font-bold text-[#E7E9ED] mb-2">Atalhos Rápidos de Usinagem</label>
                            <div className="flex flex-wrap gap-1.5 mb-3">
                                {[
                                    'Envio Tratamento Térmico (Ext.)',
                                    'Troca de Inserto',
                                    'Ajuste de Offset / Zero',
                                    'Troca de Ferramenta',
                                    'Quebra de Ferramenta',
                                    'Entrada de outra O.S.',
                                ].map((quickReason) => (
                                    <button
                                        key={quickReason}
                                        type="button"
                                        onClick={() => setMotivo(quickReason)}
                                        className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                                            motivo === quickReason
                                                ? 'bg-kanban-amber text-[#111318] shadow-md scale-105'
                                                : quickReason.includes('Térmico')
                                                ? 'bg-[rgba(201,154,74,0.12)] text-[#C99A4A] border border-[#C99A4A]/40 hover:border-[#C99A4A]'
                                                : 'bg-[#181B22] text-[#E7E9ED] border border-[#262A33] hover:border-kanban-amber/60 hover:text-[#E7E9ED]'
                                        }`}
                                    >
                                        {quickReason}
                                    </button>
                                ))}
                            </div>

                            <label className="block text-sm font-bold text-[#E7E9ED] mb-2">Motivo da Pausa *</label>
                            <AppSelect
                                value={motivo}
                                onChange={(e) => setMotivo(e.target.value)}
                                required
                                className="w-full p-3 border border-[#262A33] rounded-lg focus:outline-none focus:border-kanban-amber focus:ring-0 bg-[#111318] text-[#E7E9ED] font-bold text-lg [color-scheme:dark]"
                            >
                                <option value="" disabled>Selecione um motivo...</option>
                                <option value="Envio Tratamento Térmico (Ext.)">Envio Tratamento Térmico (Externo)</option>
                                {MOTIVOS_PAUSA.map(m => (
                                    <option key={m} value={m}>{m}</option>
                                ))}
                            </AppSelect>
                        </div>

                        {motivo === 'Envio Tratamento Térmico (Ext.)' && (
                            <div className="bg-[rgba(201,154,74,0.12)] border border-[#C99A4A]/40 p-4 rounded-xl space-y-2 text-xs text-[#C99A4A] animate-in fade-in duration-200">
                                <strong className="text-[#C99A4A] flex items-center gap-1.5 font-bold uppercase text-xs">
                                    Devolução para Fila Inicial (A Fazer)
                                </strong>
                                <p className="leading-relaxed">
                                    Ao confirmar o envio para Tratamento Térmico externo, esta peça sairá da máquina atual e voltará para a coluna **&quot;A fazer&quot;** com a etiqueta <span className="px-1.5 py-0.5 rounded bg-[rgba(200,85,88,0.12)] text-[#C85558] font-bold border border-[#C85558]/40">[Aguardando Retorno T.T.]</span>.
                                </p>
                                <p className="text-[#7B808F] text-[11px]">
                                    Isso libera a máquina para receber outros componentes e não polui o fluxo ativo de corte da ferramentaria.
                                </p>
                            </div>
                        )}

                        {motivo === 'Outros' && (
                            <div>
                                <label className="block text-sm font-bold text-[#E7E9ED] mb-2">Observação Adicional *</label>
                                <textarea
                                    value={observacao}
                                    onChange={(e) => setObservacao(e.target.value)}
                                    required
                                    rows={3}
                                    placeholder="Detalhe o motivo da pausa..."
                                    className="w-full p-3 border border-[#262A33] rounded-lg focus:outline-none focus:border-kanban-amber focus:ring-0 text-[#E7E9ED] text-lg bg-[#111318] placeholder-[#565B68]"
                                />
                            </div>
                        )}

                        {motivo === 'Quebra de Ferramenta' && (
                            <div className="bg-[#181B22] border border-[#C85558]/30 p-4 rounded-xl space-y-3.5">
                                <h4 className="font-semibold text-[#E7E9ED] flex items-center gap-2 text-sm">
                                    <span className="bg-red-500 text-white px-2 py-0.5 rounded text-[10px] uppercase tracking-widest">Quebra</span>
                                    Ferramenta + substituição
                                </h4>

                                <div>
                                    <label className="block text-xs font-bold text-[#7B808F] uppercase mb-1">Ferramenta que quebrou *</label>
                                    <AppSelect
                                        value={ferramentaEstoqueId}
                                        onChange={(e) => setFerrramentaEstoqueId(e.target.value)}
                                        className="w-full p-2 border border-[#262A33] rounded-lg text-sm font-bold text-[#E7E9ED] bg-[#111318] focus:outline-none focus:border-kanban-amber [color-scheme:dark]"
                                        required
                                    >
                                        <option value="" disabled>Selecione no estoque...</option>
                                        {filteredEstoque.map((item) => (
                                            <option key={item.id} value={item.id}>
                                                {item.nome} (Disp: {formatarQtdEstoque(qtdEstoque(item), unidadeEstoque(item))} {unidadeEstoque(item)})
                                            </option>
                                        ))}
                                    </AppSelect>
                                </div>

                                {ferramentalNaMaquina.length > 0 && (
                                    <div>
                                        <label className="block text-xs font-bold text-[#7B808F] uppercase mb-1">
                                            Baixar também no Ferramental físico (alocada nesta máquina)
                                        </label>
                                        <AppSelect
                                            value={ferramentalQuebradoId}
                                            onChange={(e) => setFerramentalQuebradoId(e.target.value)}
                                            className="w-full p-2 border border-[#262A33] rounded-lg text-xs text-[#E7E9ED] bg-[#111318] [color-scheme:dark]"
                                        >
                                            <option value="">Não vincular peça física</option>
                                            {ferramentalNaMaquina.map((f) => (
                                                <option key={f.id} value={f.id}>
                                                    {f.nome}{f.codigo ? ` [${f.codigo}]` : ''} — marcar como Quebrado
                                                </option>
                                            ))}
                                        </AppSelect>
                                    </div>
                                )}

                                {/* Substituição em 1 passo */}
                                <div className="space-y-2 pt-1 border-t border-[#262A33]">
                                    <label className="block text-xs font-bold text-[#9DA2AE] uppercase">Substituição na máquina</label>
                                    <div className="grid grid-cols-3 gap-1.5">
                                        {[
                                            { id: 'igual', label: 'Repor igual (-1)' },
                                            { id: 'outra', label: 'Trocar p/ outra' },
                                            { id: 'nenhuma', label: 'Não repor agora' },
                                        ].map((opt) => (
                                            <button
                                                key={opt.id}
                                                type="button"
                                                onClick={() => setAcaoReposicao(opt.id)}
                                                className={`px-2 py-2 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                                                    acaoReposicao === opt.id
                                                        ? 'bg-kanban-amber/15 border-kanban-amber text-[#E7E9ED]'
                                                        : 'bg-[#111318] border-[#262A33] text-[#7B808F] hover:text-[#E7E9ED]'
                                                }`}
                                            >
                                                {opt.label}
                                            </button>
                                        ))}
                                    </div>

                                    {acaoReposicao === 'outra' && (
                                        <div className="grid grid-cols-3 gap-2">
                                            <div className="col-span-2">
                                                <AppSelect
                                                    value={substitutaEstoqueId}
                                                    onChange={(e) => setSubstitutaEstoqueId(e.target.value)}
                                                    required
                                                    className="w-full p-2 border border-[#262A33] rounded-lg text-xs font-semibold text-[#E7E9ED] bg-[#111318] [color-scheme:dark]"
                                                >
                                                    <option value="">Ferramenta substituta...</option>
                                                    {filteredEstoque.filter((i) => qtdEstoque(i) >= 1).map((item) => (
                                                        <option key={item.id} value={item.id}>
                                                            {item.nome} ({formatarQtdEstoque(qtdEstoque(item), unidadeEstoque(item))})
                                                        </option>
                                                    ))}
                                                </AppSelect>
                                            </div>
                                            <input
                                                type="text"
                                                value={quebraSlot}
                                                onChange={(e) => setQuebraSlot(e.target.value)}
                                                placeholder="Pos. T01"
                                                className="w-full p-2 border border-[#262A33] rounded-lg text-xs text-[#E7E9ED] bg-[#111318]"
                                            />
                                        </div>
                                    )}

                                    <p className="text-[11px] text-[#7B808F] leading-snug">
                                        {acaoReposicao === 'igual'
                                            ? `Registra a quebra em ${codigoPeca}, baixa 1 unidade igual do estoque e já deixa a substituta montada na máquina.`
                                            : acaoReposicao === 'outra'
                                                ? `Registra a quebra em ${codigoPeca}, baixa 1 unidade da ferramenta substituta e monta ela na máquina.`
                                                : `Registra a quebra e remove da máquina sem descontar nova ferramenta do estoque agora.`}
                                    </p>
                                </div>

                                <div className="grid grid-cols-2 gap-2.5">
                                    <div>
                                        <label className="block text-xs font-bold text-[#7B808F] uppercase mb-1">Máquina *</label>
                                        <AppSelect
                                            value={ferramentaMaquina}
                                            onChange={(e) => setFerramentaMaquina(e.target.value)}
                                            className="w-full p-2 border border-[#262A33] rounded-lg text-xs font-bold text-[#E7E9ED] bg-[#111318] focus:outline-none focus:border-kanban-amber [color-scheme:dark]"
                                            required
                                        >
                                            <option value="" disabled>Selecione...</option>
                                            {filteredMaquinas.map((m) => (
                                                <option key={m.id} value={m.id}>{m.nome}</option>
                                            ))}
                                        </AppSelect>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-[#7B808F] uppercase mb-1">Operador *</label>
                                        <AppSelect
                                            value={ferramentaOperador}
                                            onChange={(e) => setFerramentaOperador(e.target.value)}
                                            className="w-full p-2 border border-[#262A33] rounded-lg text-xs font-bold text-[#E7E9ED] bg-[#111318] focus:outline-none focus:border-kanban-amber [color-scheme:dark]"
                                            required
                                        >
                                            <option value="" disabled>Operador...</option>
                                            {filteredOperadores.map((o) => (
                                                <option key={o.id} value={o.nome}>{o.nome}</option>
                                            ))}
                                        </AppSelect>
                                    </div>
                                </div>

                                <div className="flex items-start gap-2 bg-[#111318]/80 border border-[#262A33] rounded-lg p-3">
                                    <input
                                        id="quebraRetroativo"
                                        type="checkbox"
                                        checked={quebraRetroativo}
                                        onChange={(e) => setQuebraRetroativo(e.target.checked)}
                                        className="mt-1 w-4 h-4 rounded border-[#333844] bg-[#181B22] text-kanban-amber focus:ring-kanban-amber"
                                    />
                                    <div>
                                        <label htmlFor="quebraRetroativo" className="text-xs font-bold text-[#E7E9ED]">
                                            Registrar tempo retroativo (operador trocou antes e lançou depois)
                                        </label>
                                        <p className="text-[11px] text-[#565B68] mt-0.5">
                                            Desconta o período da parada sem pausar a O.S. agora (aceita virada de meia-noite).
                                        </p>
                                    </div>
                                </div>

                                {quebraRetroativo && (
                                    <div className="grid grid-cols-2 gap-3">
                                        <div>
                                            <label className="block text-xs font-bold text-[#7B808F] mb-1">Início da parada</label>
                                            <input
                                                type="time"
                                                value={horaInicioQuebra}
                                                onChange={(e) => setHoraInicioQuebra(e.target.value)}
                                                required
                                                className="w-full p-2 border border-[#262A33] rounded-lg font-bold text-[#E7E9ED] bg-[#111318] focus:outline-none focus:border-kanban-amber"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-[#7B808F] mb-1">Retorno à usinagem</label>
                                            <input
                                                type="time"
                                                value={horaFimQuebra}
                                                onChange={(e) => setHoraFimQuebra(e.target.value)}
                                                required
                                                className="w-full p-2 border border-[#262A33] rounded-lg font-bold text-[#E7E9ED] bg-[#111318] focus:outline-none focus:border-kanban-amber"
                                            />
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}

                        {motivo === 'Troca de Ferramenta' && (
                            <div className="bg-[#181B22] border border-kanban-amber/30 p-4 rounded-xl space-y-4">
                                <h4 className="font-semibold text-[#E7E9ED] flex items-center gap-2">
                                    <span className="bg-kanban-amber text-[#111318] px-2 py-1 rounded text-xs uppercase tracking-widest">Setup</span>
                                    Nova ferramenta na máquina
                                </h4>
                                <p className="text-[11px] text-[#565B68]">
                                    Setup físico no torno (fim de ciclo ou nova OP). Troca automática do magazine não entra aqui — leva segundos e não vale pausar.
                                </p>

                                {ferramentasNaMaquina.length > 0 && (
                                    <div>
                                        <label className="block text-sm font-bold text-[#7B808F] mb-1">Ferramenta que saiu (fim de ciclo)</label>
                                        <AppSelect
                                            value={ferramentaSaiuId}
                                            onChange={(e) => setFerramentaSaiuId(e.target.value)}
                                            className="w-full p-2 border border-[#262A33] rounded-lg text-[#E7E9ED] bg-[#111318] [color-scheme:dark]"
                                        >
                                            <option value="">Não informar</option>
                                            {ferramentasNaMaquina.map((f) => (
                                                <option key={f.id} value={f.id}>
                                                    {f.itemNome || f.item_nome}{(f.slot || f.posicao) ? ` (${f.slot || f.posicao})` : ''}
                                                </option>
                                            ))}
                                        </AppSelect>
                                    </div>
                                )}

                                <div>
                                    <label className="block text-sm font-bold text-[#7B808F] mb-1">Ferramenta que entrou *</label>
                                    <AppSelect
                                        value={ferramentaEstoqueId}
                                        onChange={(e) => setFerramentaEstoqueId(e.target.value)}
                                        className="w-full p-2 border border-[#262A33] rounded-lg font-bold text-[#E7E9ED] bg-[#111318] [color-scheme:dark]"
                                        required
                                    >
                                        <option value="" disabled>Selecione a ferramenta...</option>
                                        {filteredEstoque.map((item) => {
                                            const saldo = qtdEstoque(item);
                                            const semSaldo = baixarEstoqueTroca && saldo < 1;
                                            return (
                                                <option key={item.id} value={item.id} disabled={semSaldo}>
                                                    {item.nome} (Estoque: {formatarQtdEstoque(saldo, unidadeEstoque(item))}){semSaldo ? ' — sem saldo' : ''}
                                                </option>
                                            );
                                        })}
                                    </AppSelect>
                                </div>
                                <label className="flex items-start gap-2.5 p-2.5 rounded-lg bg-[#111318] border border-[#262A33] text-xs text-[#E7E9ED] cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={baixarEstoqueTroca}
                                        onChange={(e) => setBaixarEstoqueTroca(e.target.checked)}
                                        className="mt-0.5 accent-[#D97D3D]"
                                    />
                                    <span>
                                        <strong>Retirei 1 unidade nova do estoque</strong> (dar baixa). Deixe desmarcado se for ferramenta reutilizável já em uso.
                                    </span>
                                </label>
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-sm font-bold text-[#7B808F] mb-1">Posição / T</label>
                                        <input type="text" placeholder="T02" value={trocaSlot} onChange={(e) => setTrocaSlot(e.target.value)} className="w-full p-2 border border-[#262A33] rounded-lg text-[#E7E9ED] bg-[#111318]" />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-bold text-[#7B808F] mb-1">Máquina *</label>
                                        <AppSelect value={ferramentaMaquina} onChange={(e) => setFerramentaMaquina(e.target.value)} className="w-full p-2 border border-[#262A33] rounded-lg font-bold text-[#E7E9ED] bg-[#111318] [color-scheme:dark]" required>
                                            <option value="" disabled>Selecione...</option>
                                            {filteredMaquinas.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
                                        </AppSelect>
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-sm font-bold text-[#7B808F] mb-1">Operador *</label>
                                    <AppSelect value={ferramentaOperador} onChange={(e) => setFerramentaOperador(e.target.value)} className="w-full p-2 border border-[#262A33] rounded-lg font-bold text-[#E7E9ED] bg-[#111318] [color-scheme:dark]" required>
                                        <option value="" disabled>Quem montou...</option>
                                        {filteredOperadores.map((o) => <option key={o.id} value={o.nome}>{o.nome}</option>)}
                                    </AppSelect>
                                </div>
                            </div>
                        )}

                        {motivo === 'Falta de Energia' && (
                            <div className="bg-[#181B22] border border-[#262A33] p-4 rounded-xl space-y-4">
                                <h4 className="font-semibold text-[#E7E9ED] flex items-center gap-2">
                                    <span className="bg-[#C85558] text-white px-2 py-1 rounded text-xs uppercase tracking-widest">Atenção</span>
                                    Registro de Horário Retrospectivo
                                </h4>
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-bold text-[#7B808F] mb-1">Hora Inicial</label>
                                        <input
                                            type="time"
                                            value={horaInicioEnergia}
                                            onChange={(e) => setHoraInicioEnergia(e.target.value)}
                                            required
                                            className="w-full p-2 border border-[#262A33] rounded-lg font-bold text-[#E7E9ED] bg-[#111318] focus:outline-none focus:border-kanban-amber"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-bold text-[#7B808F] mb-1">Hora de Retorno</label>
                                        <input
                                            type="time"
                                            value={horaFimEnergia}
                                            onChange={(e) => setHoraFimEnergia(e.target.value)}
                                            required
                                            className="w-full p-2 border border-[#262A33] rounded-lg font-bold text-[#E7E9ED] bg-[#111318] focus:outline-none focus:border-kanban-amber"
                                        />
                                    </div>
                                </div>

                                <div className="mt-3 flex items-start gap-2 bg-[#111318]/80 border border-[#262A33] rounded-lg p-3">
                                    <input
                                        id="aplicarGlobalEnergia"
                                        type="checkbox"
                                        checked={aplicarGlobal}
                                        onChange={(e) => setAplicarGlobal(e.target.checked)}
                                        className="mt-1 w-4 h-4 rounded border-[#333844] bg-[#181B22] text-kanban-amber focus:ring-kanban-amber"
                                    />
                                    <div>
                                        <label htmlFor="aplicarGlobalEnergia" className="text-xs font-bold text-[#E7E9ED]">
                                            Deseja registrar esta falta de energia para todo o sistema?
                                        </label>
                                        <p className="text-[11px] text-[#565B68] mt-0.5">
                                            Aplica este mesmo período de parada a todas as O.S. ativas em Set-up, Corte e Aferição.
                                        </p>
                                    </div>
                                </div>
                            </div>
                        )}

                        {isMotivoTrocaInsumo && (() => {
                            const maqSel = maquinas.find((m) => m.id === trocaMaquina);
                            const setorSel = maqSel ? normalizarSetorId(maqSel.setor || maqSel.tipo || osSector) : osSector;
                            const insumosDisponiveis = filtrarInsumosParaMaquina(estoque, setorSel).filter((i) => qtdEstoque(i) > 0);
                            const itemSel = estoque.find((i) => i.id === trocaInsumo);
                            const unSel = unidadeEstoque(itemSel);
                            return (
                            <div className="bg-[#181B22] border border-[#262A33] p-4 rounded-xl space-y-4">
                                <h4 className="font-semibold text-kanban-amber flex items-center gap-2">
                                    <span className="bg-kanban-amber text-[#111318] px-2 py-1 rounded text-xs uppercase tracking-widest">Insumos</span>
                                    Registro de Troca
                                </h4>

                                <div>
                                    <label className="block text-sm font-bold text-[#7B808F] mb-1">Máquina Onde Ocorreu a Troca</label>
                                    <AppSelect
                                        value={trocaMaquina}
                                        onChange={(e) => {
                                            const novaMaqId = e.target.value;
                                            setTrocaMaquina(novaMaqId);
                                            const m = maquinas.find((x) => x.id === novaMaqId);
                                            const setorM = m ? normalizarSetorId(m.setor || m.tipo || osSector) : osSector;
                                            if (trocaInsumo) {
                                                const comp = filtrarInsumosParaMaquina(estoque, setorM);
                                                if (!comp.some((i) => i.id === trocaInsumo)) setTrocaInsumo('');
                                            }
                                        }}
                                        className="w-full p-2 border border-[#262A33] rounded-lg font-bold text-[#E7E9ED] bg-[#111318] focus:outline-none focus:border-kanban-amber [color-scheme:dark]"
                                        required
                                    >
                                        <option value="" disabled>Selecione...</option>
                                        {filteredMaquinas.map(m => <option key={m.id} value={m.id}>{m.nome}</option>)}
                                    </AppSelect>
                                </div>

                                <div className="grid grid-cols-3 gap-2.5">
                                    <div className="col-span-2">
                                        <label className="block text-sm font-bold text-[#7B808F] mb-1">Insumo Utilizado</label>
                                        <AppSelect value={trocaInsumo} onChange={e => setTrocaInsumo(e.target.value)} className="w-full p-2 border border-[#262A33] rounded-lg font-bold text-[#E7E9ED] bg-[#111318] focus:outline-none focus:border-kanban-amber [color-scheme:dark]" required>
                                            <option value="" disabled>Selecione o insumo...</option>
                                            {insumosDisponiveis.map(item => (
                                                <option key={item.id} value={item.id}>{item.nome} ({formatarQtdEstoque(qtdEstoque(item), unidadeEstoque(item))} {unidadeEstoque(item)})</option>
                                            ))}
                                        </AppSelect>
                                    </div>
                                    <div>
                                        <label className="block text-sm font-bold text-[#7B808F] mb-1">Qtd. {itemSel ? `(${unSel})` : ''}</label>
                                        <input
                                            type="number"
                                            min={itemSel && unidadePermiteDecimal(unSel) ? '0.001' : '1'}
                                            step={stepUnidadeEstoque(unSel)}
                                            value={trocaQtd}
                                            onChange={(e) => setTrocaQtd(e.target.value)}
                                            required
                                            className="w-full p-2 border border-[#262A33] rounded-lg font-bold text-[#E7E9ED] bg-[#111318] focus:outline-none focus:border-kanban-amber"
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-sm font-bold text-[#7B808F] mb-1">Operador Responsável</label>
                                    <AppSelect value={trocaOperador} onChange={e => setTrocaOperador(e.target.value)} className="w-full min-h-[48px] p-3 border border-[#262A33] rounded-lg font-bold text-[#E7E9ED] bg-[#111318] focus:outline-none focus:border-kanban-amber [color-scheme:dark] touch-manipulation" required>
                                        <option value="" disabled>Quem efetuou a troca...</option>
                                        {filteredOperadores.map(o => <option key={o.id} value={o.nome}>{o.nome}</option>)}
                                    </AppSelect>
                                </div>
                            </div>
                            );
                        })()}

                        {podeSerRetroativa && (
                            <div className="bg-[#181B22] border border-[#262A33] rounded-xl p-3 space-y-2.5">
                                <label className="flex items-start gap-2 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={pausaRetroativa}
                                        onChange={(e) => setPausaRetroativa(e.target.checked)}
                                        className="mt-0.5 w-4 h-4 rounded border-[#333844] bg-[#111318] text-kanban-amber focus:ring-kanban-amber"
                                    />
                                    <div>
                                        <span className="text-xs font-bold text-[#E7E9ED] block">
                                            Registrar parada retroativa (já aconteceu antes, ex.: madrugada)
                                        </span>
                                        <span className="text-[11px] text-[#7B808F] block mt-0.5">
                                            Desconta o tempo parado do cronômetro sem pausar a O.S. agora. Aceita virada de meia-noite.
                                        </span>
                                    </div>
                                </label>
                                {pausaRetroativa && (
                                    <div className="grid grid-cols-2 gap-2.5 pt-1">
                                        <div>
                                            <label className="block text-[11px] font-bold text-[#7B808F] mb-1">Início da parada</label>
                                            <input
                                                type="time"
                                                value={horaInicioRetro}
                                                onChange={(e) => setHoraInicioRetro(e.target.value)}
                                                required
                                                className="w-full p-2 border border-[#262A33] rounded-lg font-mono font-bold text-sm text-[#E7E9ED] bg-[#111318] focus:outline-none focus:border-kanban-amber [color-scheme:dark]"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-[11px] font-bold text-[#7B808F] mb-1">Retorno à usinagem</label>
                                            <input
                                                type="time"
                                                value={horaFimRetro}
                                                onChange={(e) => setHoraFimRetro(e.target.value)}
                                                required
                                                className="w-full p-2 border border-[#262A33] rounded-lg font-mono font-bold text-sm text-[#E7E9ED] bg-[#111318] focus:outline-none focus:border-kanban-amber [color-scheme:dark]"
                                            />
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}

                        {(motivo !== '' && motivo !== 'Outros' && motivo !== 'Quebra de Ferramenta' && motivo !== 'Troca de Ferramenta') && (
                            <div>
                                <label className="block text-sm font-bold text-[#E7E9ED] mb-2">Observação Extra (Opcional)</label>
                                <input
                                    type="text"
                                    value={observacao}
                                    onChange={(e) => setObservacao(e.target.value)}
                                    placeholder="Alguma nota sobre a parada de máquina?"
                                    className="w-full p-3 border border-[#262A33] rounded-lg focus:outline-none focus:border-kanban-amber focus:ring-0 text-[#E7E9ED] text-lg bg-[#111318] placeholder-[#565B68]"
                                />
                            </div>
                        )}

                        {(motivo === 'Quebra de Ferramenta' || motivo === 'Troca de Ferramenta') && (
                            <div>
                                <label className="block text-sm font-bold text-[#E7E9ED] mb-2">Observação (opcional)</label>
                                <input
                                    type="text"
                                    value={observacao}
                                    onChange={(e) => setObservacao(e.target.value)}
                                    placeholder={motivo === 'Quebra de Ferramenta' ? 'Ex: quebrou no acabamento OP20...' : 'Ex: montou T03 broca Ø6...'}
                                    className="w-full p-3 border border-[#262A33] rounded-lg focus:outline-none focus:border-kanban-amber focus:ring-0 text-[#E7E9ED] text-lg bg-[#111318] placeholder-[#565B68]"
                                />
                            </div>
                        )}
                    </>
                )}

                <div className="pt-6 flex justify-end gap-3 border-t border-[#262A33] mt-8">
                    <Button type="button" variant="outline" size="lg" onClick={onClose} className="w-1/3">Cancelar</Button>
                    <Button
                        type="submit"
                        variant={isAlreadyPaused ? "success" : "primary"}
                        size="lg"
                        disabled={salvandoTroca}
                        className="w-2/3 shadow-md"
                    >
                        {salvandoTroca ? 'Registrando...' : (isAlreadyPaused ? 'Retomar Produção' : (
                            motivo === 'Quebra de Ferramenta'
                                ? (quebraRetroativo ? 'Registrar quebra (retroativo)' : 'Registrar quebra e pausar')
                                : (motivo === 'Troca de Ferramenta'
                                    ? 'Registrar setup e pausar'
                                    : (podeSerRetroativa && pausaRetroativa ? 'Registrar parada retroativa' : 'Confirmar Pausa'))
                        ))}
                    </Button>
                </div>
            </form>
        </Modal>
    );
}
