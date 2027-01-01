import React, { useState, useEffect } from 'react';
import Modal from '../common/Modal';
import Button from '../common/Button';
import { useAppStore } from '../../store/useAppStore';

import { MOTIVOS_PAUSA_CNC, statusToColKey } from '../../constants/cncProcess';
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
    const { kanban, estoque, maquinas, operadores, ferramental, registrarTrocaConsumivel, configuracoesGlobais, ferramentasMaquina, activeSector, notificarApp } = useAppStore();

    const osSector = normalizarSetorId(osData?.setor || activeSector || 'CNC');
    const osCol = statusToColKey(osData?.status) || 'emCorte';

    const { atalhosRapidos, motivosDisponiveis } = (() => {
        if (osCol === 'afericao') {
            const atalhos = [
                'Aguardando instrumento / CMM',
                'Dúvida de desenho / tolerância',
                'Entrada de outra O.S.',
                'Intervalo',
            ];
            return {
                atalhosRapidos: atalhos,
                motivosDisponiveis: [...atalhos, 'Falta de Operador', 'Falta de Energia', 'Outros'],
            };
        }

        if (osCol === 'setup') {
            if (osSector === 'EDM_FIO') {
                const atalhos = [
                    'Ajuste de Zero / Referência',
                    'Troca de Resina / Filtro',
                    'Falta de Material / Fixação',
                    'Entrada de outra O.S.',
                ];
                return {
                    atalhosRapidos: atalhos,
                    motivosDisponiveis: [
                        ...atalhos,
                        'Troca de Insumo',
                        'Aguardando Programa / Desenho',
                        'Manutenção Corretiva',
                        'Intervalo',
                        'Falta de Energia',
                        'Falta de Operador',
                        'Outros',
                    ],
                };
            }
            const atalhos = [
                'Ajuste de Offset / Zero',
                'Troca de Ferramenta',
                'Falta de Material / Fixação',
                'Entrada de outra O.S.',
            ];
            return {
                atalhosRapidos: atalhos,
                motivosDisponiveis: [
                    ...atalhos,
                    'Aguardando Programa / Desenho',
                    'Troca de Insumo',
                    'Manutenção Corretiva',
                    'Intervalo',
                    'Falta de Energia',
                    'Falta de Operador',
                    'Outros',
                ],
            };
        }

        // Em Usinagem / Em Corte
        if (osSector === 'EDM_FIO') {
            const atalhos = [
                'Quebra de Fio',
                'Troca de Resina / Filtro',
                'Troca de Insumo',
                'Ajuste de Parâmetros',
                'Entrada de outra O.S.',
                'Falta de Energia',
            ];
            return {
                atalhosRapidos: atalhos,
                motivosDisponiveis: [
                    ...atalhos,
                    'Manutenção Corretiva',
                    'Intervalo',
                    'Falta de Operador',
                    'Outros',
                ],
            };
        }

        const baseSetor = SECTORS[osSector]?.motivosPausa || MOTIVOS_PAUSA_CNC;
        const atalhos = [
            'Troca de Inserto',
            'Troca de Ferramenta',
            'Quebra de Ferramenta',
            'Ajuste de Offset / Zero',
            'Entrada de outra O.S.',
            'Envio Tratamento Térmico (Ext.)',
        ];
        const extras = baseSetor.filter((m) => !atalhos.includes(m));
        return {
            atalhosRapidos: atalhos,
            motivosDisponiveis: [...atalhos, ...extras],
        };
    })();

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
    const [baixarEstoqueInsumo, setBaixarEstoqueInsumo] = useState(true);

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
    const [pausarOutrasDoOperador, setPausarOutrasDoOperador] = useState(true);

    const operadorAtualOs = (osData?.operador_atual || osData?.operador || '').trim();
    const outrasOsDoOperador = !operadorAtualOs
        ? []
        : [...(kanban?.setup || []), ...(kanban?.emCorte || []), ...(kanban?.afericao || [])]
            .filter((o) =>
                o.id !== osData?.id
                && !o.is_pausado
                && !o.corte_noturno
                && o.setor !== 'EXTERNO'
                && (o.operador_atual || o.operador || '').trim() === operadorAtualOs
            );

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
    const maqVinculada = maquinaOsNome ? maquinas.find((x) => x.nome === maquinaOsNome) : null;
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
        setBaixarEstoqueInsumo(true);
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
        setPausarOutrasDoOperador(true);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (salvandoTroca) return;
        let obsFinal = observacao;

        if (!isAlreadyPaused && isMotivoTrocaInsumo) {
            if (podeSerRetroativa && pausaRetroativa) {
                if (!horaInicioRetro || !horaFimRetro) {
                    notificarApp('Informe o horário de início e retorno da parada retroativa.', 'aviso');
                    return;
                }
                if (horaInicioRetro === horaFimRetro) {
                    notificarApp('Horário de retorno deve ser diferente do início.', 'aviso');
                    return;
                }
            }

            if (baixarEstoqueInsumo) {
                if (!trocaMaquina || !trocaInsumo || !trocaOperador) {
                    notificarApp('Preencha a máquina, o insumo e o operador para registrar a troca (ou desmarque a baixa de estoque).', 'aviso');
                    return;
                }
                const itemObj = estoque.find((i) => i.id === trocaInsumo);
                const unItem = unidadeEstoque(itemObj);
                const qtdBaixa = parseQtdEstoque(trocaQtd, unItem);
                if (!itemObj || qtdBaixa <= 0 || qtdEstoque(itemObj) < qtdBaixa) {
                    notificarApp('Sem saldo suficiente no estoque. Desmarque a baixa de estoque se quiser pausar sem movimentar saldo.', 'aviso');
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
            } else {
                obsFinal = `${motivo} (sem baixa de estoque). ${observacao}`.trim();
            }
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
            const outrasOsIds = motivo === 'Intervalo' && pausarOutrasDoOperador && outrasOsDoOperador.length > 0
                ? outrasOsDoOperador
                    .map((o) => ({ id: o.id, colKey: statusToColKey(o.status) }))
                    .filter((x) => x.colKey)
                : [];
            onConfirm({
                isPausado: true,
                motivoPausa: motivo,
                observacaoPausa: obsFinal,
                dataPausa: new Date().toISOString(),
                outrasOsIds,
            });
        }

        resetForm();
    };

    if (!osData) return null;

    const codigoPeca = osData.codigo_peca;
    const labelCls = 'block text-[10.5px] font-semibold uppercase tracking-wider text-[#7B808F] mb-1.5';
    const inputCls = 'w-full px-3 py-2 border border-[#262A33] rounded-[7px] bg-[#111318] text-[13px] text-[#E7E9ED] placeholder-[#565B68] focus:outline-none focus:border-[#D97D3D] transition-colors';

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={isAlreadyPaused ? `Retomar O.S. ${codigoPeca || ''}` : `Pausar O.S. ${codigoPeca || ''}`}
            maxWidth="max-w-md"
        >
            <form onSubmit={handleSubmit} className="space-y-4">
                {isAlreadyPaused ? (
                    <div className="rounded-[9px] border border-[#4A9D74]/35 bg-[rgba(74,157,116,0.08)] p-4 text-center space-y-1">
                        <h3 className="text-sm font-semibold text-[#E7E9ED]">Retomar produção desta O.S.?</h3>
                        <p className="text-xs text-[#9DA2AE]">A máquina será reativada e o cronômetro voltará a contar.</p>
                    </div>
                ) : (
                    <>
                        <div className="space-y-3">
                            <div>
                                <label className={labelCls}>Atalhos rápidos</label>
                                <div className="grid grid-cols-2 gap-1.5">
                                    {atalhosRapidos.map((quickReason) => {
                                        const ativo = motivo === quickReason;
                                        return (
                                            <button
                                                key={quickReason}
                                                type="button"
                                                onClick={() => setMotivo(quickReason)}
                                                className={`px-2.5 py-2 rounded-[7px] text-xs font-medium text-left truncate border transition-colors cursor-pointer ${
                                                    ativo
                                                        ? 'border-[#D97D3D] bg-[rgba(217,125,61,0.14)] text-[#E7E9ED] font-semibold'
                                                        : 'border-[#262A33] bg-[#111318] text-[#9DA2AE] hover:border-[#333844] hover:text-[#E7E9ED]'
                                                }`}
                                                title={quickReason}
                                            >
                                                {quickReason}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            <div>
                                <label className={labelCls}>Motivo da pausa *</label>
                                <AppSelect
                                    value={motivo}
                                    onChange={(e) => setMotivo(e.target.value)}
                                    required
                                    className={`${inputCls} [color-scheme:dark]`}
                                >
                                    <option value="" disabled>Selecione um motivo…</option>
                                    {motivosDisponiveis.map((m) => (
                                        <option key={m} value={m}>{m}</option>
                                    ))}
                                </AppSelect>
                            </div>
                        </div>

                        {motivo === 'Envio Tratamento Térmico (Ext.)' && (
                            <div className="bg-[rgba(201,154,74,0.09)] border border-[#C99A4A]/35 p-3 rounded-[9px] space-y-1.5 text-xs text-[#DFB262]">
                                <strong className="block text-[11px] uppercase tracking-wider">Devolução para fila (A fazer)</strong>
                                <p className="text-[#D8DCE3] leading-relaxed">
                                    A peça sairá da máquina atual e voltará para <strong>A fazer</strong> com a etiqueta <span className="px-1.5 py-0.5 rounded bg-[rgba(200,85,88,0.14)] text-[#C85558] font-semibold border border-[#C85558]/35 text-[10.5px]">Aguardando T.T.</span>, liberando a máquina.
                                </p>
                            </div>
                        )}

                        {motivo === 'Outros' && (
                            <div>
                                <label className={labelCls}>Detalhe do motivo *</label>
                                <textarea
                                    value={observacao}
                                    onChange={(e) => setObservacao(e.target.value)}
                                    required
                                    rows={2}
                                    placeholder="Detalhe o motivo da pausa…"
                                    className={`${inputCls} resize-none`}
                                />
                            </div>
                        )}

                        {motivo === 'Quebra de Ferramenta' && (
                            <div className="bg-[#111318] border border-[#C85558]/35 p-3 rounded-[9px] space-y-3">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#C85558]">
                                        Quebra + substituição
                                    </span>
                                    {maqVinculada && (
                                        <span className="text-[10.5px] font-mono px-2 py-0.5 rounded border border-[#262A33] bg-[#181B22] text-[#9DA2AE]">
                                            {maqVinculada.nome}
                                        </span>
                                    )}
                                </div>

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

                                <div className={`grid gap-2.5 ${maqVinculada ? 'grid-cols-1' : 'grid-cols-2'}`}>
                                    {!maqVinculada && (
                                        <div>
                                            <label className={labelCls}>Máquina *</label>
                                            <AppSelect
                                                value={ferramentaMaquina}
                                                onChange={(e) => setFerramentaMaquina(e.target.value)}
                                                className={`${inputCls} [color-scheme:dark]`}
                                                required
                                            >
                                                <option value="" disabled>Selecione…</option>
                                                {filteredMaquinas.map((m) => (
                                                    <option key={m.id} value={m.id}>{m.nome}</option>
                                                ))}
                                            </AppSelect>
                                        </div>
                                    )}
                                    <div>
                                        <label className={labelCls}>Operador *</label>
                                        <AppSelect
                                            value={ferramentaOperador}
                                            onChange={(e) => setFerramentaOperador(e.target.value)}
                                            className={`${inputCls} [color-scheme:dark]`}
                                            required
                                        >
                                            <option value="" disabled>Operador…</option>
                                            {filteredOperadores.map((o) => (
                                                <option key={o.id} value={o.nome}>{o.nome}</option>
                                            ))}
                                        </AppSelect>
                                    </div>
                                </div>

                                <label className="flex items-start gap-2 bg-[#181B22] border border-[#262A33] rounded-[7px] p-2.5 cursor-pointer">
                                    <input
                                        id="quebraRetroativo"
                                        type="checkbox"
                                        checked={quebraRetroativo}
                                        onChange={(e) => setQuebraRetroativo(e.target.checked)}
                                        className="mt-0.5 w-3.5 h-3.5 rounded accent-[#D97D3D]"
                                    />
                                    <span className="text-[11.5px] text-[#D8DCE3] leading-snug">
                                        <strong>Essa quebra já aconteceu antes</strong> — informe o horário para descontar do tempo sem pausar agora.
                                    </span>
                                </label>

                                {quebraRetroativo && (
                                    <div className="grid grid-cols-2 gap-2.5">
                                        <div>
                                            <label className={labelCls}>Início</label>
                                            <input type="time" value={horaInicioQuebra} onChange={(e) => setHoraInicioQuebra(e.target.value)} required className={`${inputCls} font-mono [color-scheme:dark]`} />
                                        </div>
                                        <div>
                                            <label className={labelCls}>Retorno</label>
                                            <input type="time" value={horaFimQuebra} onChange={(e) => setHoraFimQuebra(e.target.value)} required className={`${inputCls} font-mono [color-scheme:dark]`} />
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}

                        {motivo === 'Troca de Ferramenta' && (
                            <div className="bg-[#111318] border border-[#D97D3D]/35 p-3 rounded-[9px] space-y-3">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#D97D3D]">
                                        Nova ferramenta na máquina
                                    </span>
                                    {maqVinculada && (
                                        <span className="text-[10.5px] font-mono px-2 py-0.5 rounded border border-[#262A33] bg-[#181B22] text-[#9DA2AE]">
                                            {maqVinculada.nome}
                                        </span>
                                    )}
                                </div>

                                {ferramentasNaMaquina.length > 0 && (
                                    <div>
                                        <label className={labelCls}>Ferramenta que saiu (opc.)</label>
                                        <AppSelect
                                            value={ferramentaSaiuId}
                                            onChange={(e) => setFerramentaSaiuId(e.target.value)}
                                            className={`${inputCls} [color-scheme:dark]`}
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
                                    <label className={labelCls}>Ferramenta que entrou *</label>
                                    <AppSelect
                                        value={ferramentaEstoqueId}
                                        onChange={(e) => setFerramentaEstoqueId(e.target.value)}
                                        className={`${inputCls} [color-scheme:dark]`}
                                        required
                                    >
                                        <option value="" disabled>Selecione a ferramenta…</option>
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

                                <label className="flex items-start gap-2 p-2.5 rounded-[7px] bg-[#181B22] border border-[#262A33] text-[11.5px] text-[#D8DCE3] cursor-pointer leading-snug">
                                    <input
                                        type="checkbox"
                                        checked={baixarEstoqueTroca}
                                        onChange={(e) => setBaixarEstoqueTroca(e.target.checked)}
                                        className="mt-0.5 w-3.5 h-3.5 accent-[#D97D3D]"
                                    />
                                    <span>
                                        <strong>Retirei 1 unidade nova do estoque</strong> (dar baixa). Desmarcado = ferramenta já em uso.
                                    </span>
                                </label>

                                <div className={`grid gap-2.5 ${maqVinculada ? 'grid-cols-2' : 'grid-cols-3'}`}>
                                    <div>
                                        <label className={labelCls}>Posição / T</label>
                                        <input type="text" placeholder="T02" value={trocaSlot} onChange={(e) => setTrocaSlot(e.target.value)} className={inputCls} />
                                    </div>
                                    {!maqVinculada && (
                                        <div>
                                            <label className={labelCls}>Máquina *</label>
                                            <AppSelect value={ferramentaMaquina} onChange={(e) => setFerramentaMaquina(e.target.value)} className={`${inputCls} [color-scheme:dark]`} required>
                                                <option value="" disabled>Selecione…</option>
                                                {filteredMaquinas.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
                                            </AppSelect>
                                        </div>
                                    )}
                                    <div>
                                        <label className={labelCls}>Operador *</label>
                                        <AppSelect value={ferramentaOperador} onChange={(e) => setFerramentaOperador(e.target.value)} className={`${inputCls} [color-scheme:dark]`} required>
                                            <option value="" disabled>Quem montou…</option>
                                            {filteredOperadores.map((o) => <option key={o.id} value={o.nome}>{o.nome}</option>)}
                                        </AppSelect>
                                    </div>
                                </div>
                            </div>
                        )}

                        {motivo === 'Falta de Energia' && (
                            <div className="bg-[#111318] border border-[#C85558]/35 p-3 rounded-[9px] space-y-3">
                                <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#C85558]">
                                    Período sem energia
                                </span>
                                <div className="grid grid-cols-2 gap-2.5">
                                    <div>
                                        <label className={labelCls}>Início</label>
                                        <input type="time" value={horaInicioEnergia} onChange={(e) => setHoraInicioEnergia(e.target.value)} required className={`${inputCls} font-mono [color-scheme:dark]`} />
                                    </div>
                                    <div>
                                        <label className={labelCls}>Retorno</label>
                                        <input type="time" value={horaFimEnergia} onChange={(e) => setHoraFimEnergia(e.target.value)} required className={`${inputCls} font-mono [color-scheme:dark]`} />
                                    </div>
                                </div>
                                <label className="flex items-start gap-2 bg-[#181B22] border border-[#262A33] rounded-[7px] p-2.5 cursor-pointer">
                                    <input
                                        id="aplicarGlobalEnergia"
                                        type="checkbox"
                                        checked={aplicarGlobal}
                                        onChange={(e) => setAplicarGlobal(e.target.checked)}
                                        className="mt-0.5 w-3.5 h-3.5 accent-[#D97D3D]"
                                    />
                                    <span className="text-[11.5px] text-[#D8DCE3] leading-snug">
                                        <strong>Aplicar a todas as O.S. ativas</strong> (desconta o mesmo período em toda a fábrica).
                                    </span>
                                </label>
                            </div>
                        )}

                        {isMotivoTrocaInsumo && (() => {
                            const maqSel = maqVinculada || maquinas.find((m) => m.id === trocaMaquina);
                            const setorSel = maqSel ? normalizarSetorId(maqSel.setor || maqSel.tipo || osSector) : osSector;
                            const insumosDisponiveis = filtrarInsumosParaMaquina(estoque, setorSel).filter((i) => qtdEstoque(i) > 0);
                            const itemSel = estoque.find((i) => i.id === trocaInsumo);
                            const unSel = unidadeEstoque(itemSel);
                            return (
                            <div className="bg-[#111318] border border-[#D97D3D]/35 p-3 rounded-[9px] space-y-3">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#D97D3D]">
                                        Registro de troca de insumo
                                    </span>
                                    {maqVinculada && (
                                        <span className="text-[10.5px] font-mono px-2 py-0.5 rounded border border-[#262A33] bg-[#181B22] text-[#9DA2AE]">
                                            {maqVinculada.nome}
                                        </span>
                                    )}
                                </div>

                                <label className="flex items-center gap-2 text-xs text-[#E7E9ED] cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={baixarEstoqueInsumo}
                                        onChange={(e) => setBaixarEstoqueInsumo(e.target.checked)}
                                        className="w-3.5 h-3.5 rounded accent-[#D97D3D]"
                                    />
                                    <span>Dar baixa no estoque e registrar ciclo na máquina</span>
                                </label>

                                {baixarEstoqueInsumo && insumosDisponiveis.length === 0 && (
                                    <div className="text-[11px] text-[#C99A4A] bg-[rgba(201,154,74,0.1)] border border-[#C99A4A]/35 rounded-[7px] px-2.5 py-2 leading-snug">
                                        Nenhum insumo com saldo disponível neste setor. Desmarque a opção acima para pausar sem movimentar o estoque.
                                    </div>
                                )}

                                {baixarEstoqueInsumo && insumosDisponiveis.length > 0 && (
                                    <>
                                        {!maqVinculada && (
                                            <div>
                                                <label className={labelCls}>Máquina *</label>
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
                                                    className={`${inputCls} [color-scheme:dark]`}
                                                    required
                                                >
                                                    <option value="" disabled>Selecione…</option>
                                                    {filteredMaquinas.map(m => <option key={m.id} value={m.id}>{m.nome}</option>)}
                                                </AppSelect>
                                            </div>
                                        )}

                                        <div className="grid grid-cols-3 gap-2">
                                            <div className="col-span-2">
                                                <label className={labelCls}>Insumo *</label>
                                                <AppSelect value={trocaInsumo} onChange={e => setTrocaInsumo(e.target.value)} className={`${inputCls} [color-scheme:dark]`} required>
                                                    <option value="" disabled>Selecione…</option>
                                                    {insumosDisponiveis.map(item => (
                                                        <option key={item.id} value={item.id}>{item.nome} ({formatarQtdEstoque(qtdEstoque(item), unidadeEstoque(item))} {unidadeEstoque(item)})</option>
                                                    ))}
                                                </AppSelect>
                                            </div>
                                            <div>
                                                <label className={labelCls}>Qtd. {itemSel ? `(${unSel})` : ''}</label>
                                                <input
                                                    type="number"
                                                    min={itemSel && unidadePermiteDecimal(unSel) ? '0.001' : '1'}
                                                    step={stepUnidadeEstoque(unSel)}
                                                    value={trocaQtd}
                                                    onChange={(e) => setTrocaQtd(e.target.value)}
                                                    required
                                                    className={`${inputCls} font-mono`}
                                                />
                                            </div>
                                        </div>

                                        <div>
                                            <label className={labelCls}>Operador *</label>
                                            <AppSelect value={trocaOperador} onChange={e => setTrocaOperador(e.target.value)} className={`${inputCls} [color-scheme:dark]`} required>
                                                <option value="" disabled>Quem efetuou a troca…</option>
                                                {filteredOperadores.map(o => <option key={o.id} value={o.nome}>{o.nome}</option>)}
                                            </AppSelect>
                                        </div>
                                    </>
                                )}
                            </div>
                            );
                        })()}

                        {motivo === 'Intervalo' && !pausaRetroativa && outrasOsDoOperador.length > 0 && (
                            <label className="flex items-start gap-2 bg-[#111318] border border-[#D97D3D]/35 rounded-[9px] p-3 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={pausarOutrasDoOperador}
                                    onChange={(e) => setPausarOutrasDoOperador(e.target.checked)}
                                    className="mt-0.5 w-3.5 h-3.5 rounded accent-[#D97D3D]"
                                />
                                <div>
                                    <span className="text-xs font-semibold text-[#E7E9ED] block">
                                        Pausar também outras {outrasOsDoOperador.length} O.S. de {operadorAtualOs}
                                    </span>
                                    <span className="text-[11px] text-[#7B808F] block mt-0.5 font-mono">
                                        {outrasOsDoOperador.map((o) => o.codigo_peca || 'S/N').join(', ')}
                                    </span>
                                </div>
                            </label>
                        )}

                        {podeSerRetroativa && (
                            <div className="bg-[#111318] border border-[#262A33] rounded-[9px] p-3 space-y-2.5">
                                <label className="flex items-start gap-2 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={pausaRetroativa}
                                        onChange={(e) => setPausaRetroativa(e.target.checked)}
                                        className="mt-0.5 w-3.5 h-3.5 rounded accent-[#D97D3D]"
                                    />
                                    <div>
                                        <span className="text-xs font-semibold text-[#E7E9ED] block">
                                            Essa parada já aconteceu antes
                                        </span>
                                        <span className="text-[11px] text-[#7B808F] block mt-0.5 leading-snug">
                                            Esqueceu de pausar na hora? Informe o início e o retorno para descontar do tempo sem pausar agora.
                                        </span>
                                    </div>
                                </label>
                                {pausaRetroativa && (
                                    <div className="grid grid-cols-2 gap-2.5 pt-1">
                                        <div>
                                            <label className={labelCls}>Início</label>
                                            <input
                                                type="time"
                                                value={horaInicioRetro}
                                                onChange={(e) => setHoraInicioRetro(e.target.value)}
                                                required
                                                className={`${inputCls} font-mono [color-scheme:dark]`}
                                            />
                                        </div>
                                        <div>
                                            <label className={labelCls}>Retorno</label>
                                            <input
                                                type="time"
                                                value={horaFimRetro}
                                                onChange={(e) => setHoraFimRetro(e.target.value)}
                                                required
                                                className={`${inputCls} font-mono [color-scheme:dark]`}
                                            />
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}

                        {(motivo !== '' && motivo !== 'Outros' && motivo !== 'Quebra de Ferramenta' && motivo !== 'Troca de Ferramenta') && (
                            <div>
                                <label className={labelCls}>Observação (opcional)</label>
                                <input
                                    type="text"
                                    value={observacao}
                                    onChange={(e) => setObservacao(e.target.value)}
                                    placeholder="Alguma nota sobre a parada?"
                                    className={inputCls}
                                />
                            </div>
                        )}

                        {(motivo === 'Quebra de Ferramenta' || motivo === 'Troca de Ferramenta') && (
                            <div>
                                <label className={labelCls}>Observação (opcional)</label>
                                <input
                                    type="text"
                                    value={observacao}
                                    onChange={(e) => setObservacao(e.target.value)}
                                    placeholder={motivo === 'Quebra de Ferramenta' ? 'Ex: quebrou no acabamento OP20…' : 'Ex: montou T03 broca Ø6…'}
                                    className={inputCls}
                                />
                            </div>
                        )}
                    </>
                )}

                <div className="pt-3.5 flex items-center justify-end gap-2 border-t border-[#262A33]">
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-3.5 py-2 rounded-[7px] border border-[#262A33] bg-[#111318] hover:border-[#333844] text-xs font-semibold text-[#9DA2AE] hover:text-[#E7E9ED] cursor-pointer transition-colors"
                    >
                        Cancelar
                    </button>
                    <Button
                        type="submit"
                        variant={isAlreadyPaused ? 'success' : 'primary'}
                        size="sm"
                        disabled={salvandoTroca || (!isAlreadyPaused && !motivo)}
                        className="px-4"
                    >
                        {salvandoTroca ? 'Registrando…' : (isAlreadyPaused ? 'Retomar produção' : (
                            motivo === 'Quebra de Ferramenta'
                                ? (quebraRetroativo ? 'Registrar quebra anterior' : 'Registrar quebra e pausar')
                                : (motivo === 'Troca de Ferramenta'
                                    ? 'Registrar setup e pausar'
                                    : (podeSerRetroativa && pausaRetroativa ? 'Lançar parada anterior' : 'Confirmar pausa'))
                        ))}
                    </Button>
                </div>
            </form>
        </Modal>
    );
}
