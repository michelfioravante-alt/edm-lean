import React, { useState, useEffect } from 'react';
import Column from './Column';
import Button from '../common/Button';
import Modal from '../common/Modal';
import NovaOSForm from './NovaOSForm';
import ProgramarKanbanModal from './ProgramarKanbanModal';
import TransitionModal from './TransitionModal';
import PauseModal from './PauseModal';
import AfericaoModal from './AfericaoModal';
import AcompanhamentoModal from './AcompanhamentoModal';
import ConfirmDeleteModal from './ConfirmDeleteModal';
import ConfirmDevolverModal from './ConfirmDevolverModal';
import ConfirmDevolverCorteModal from './ConfirmDevolverCorteModal';
import RegraAfericaoModal from './RegraAfericaoModal';
import MachineOccupiedModal from './MachineOccupiedModal';
import ExtraSetupModal from './ExtraSetupModal';
import SplitModal from './SplitModal';
import EnviarExternoModal from './EnviarExternoModal';
import FimCorteNoturnoModal from './FimCorteNoturnoModal';
import RelatorioEncerramentoModal from './RelatorioEncerramentoModal';
import { Plus, Lock, Cpu, Zap, RotateCw, Factory, AlertTriangle, CheckCircle2, Clock, Moon, Minimize2, Maximize2 } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { useAuthStore } from '../../store/useAuthStore';
import { ErrorBoundary } from '../common/ErrorBoundary';
import { KANBAN_COLUMNS } from '../../constants/cncProcess';
import { SECTORS } from '../../constants/sectorConstants';
import { kanbanPrecisaProgramar, todosKanbans, kanbanEmFila, etapaAnteriorPendente } from '../../constants/osWorkflow';
import { SETORES_PROGRAMADOR, setorPermitido, setorEfetivoProgramador } from '../../constants/roles';
import { ehInsumoEstoque, precisaPedirEstoque } from '../../utils/estoque';

export default function Board({ onNavigate }) {
    // Seletores granulares
    const kanban = useAppStore(state => state.kanban);
    const maquinas = useAppStore(state => state.maquinas);
    const estoque = useAppStore(state => state.estoque);
    const fornecedores = useAppStore(state => state.fornecedores);
    const kanbanStage = useAppStore(state => state.kanbanStage);
    const setKanbanStage = useAppStore(state => state.setKanbanStage);
    const activeSector = useAppStore(state => state.activeSector);
    const setActiveSector = useAppStore(state => state.setActiveSector);

    const role = useAuthStore(state => state.role);
    const setorPadrao = useAuthStore(state => state.setorPadrao);
    const isGestor = role === 'admin';

    useEffect(() => {
        if (['TORNO', 'RETIFICA', 'LASER', 'MONTAGEM'].includes(activeSector)) {
            setActiveSector('CNC');
            return;
        }
        if (!isGestor && !setorPermitido(role, activeSector)) {
            const fallback = SETORES_PROGRAMADOR.includes(setorPadrao) ? setorPadrao : 'CNC';
            setActiveSector(fallback);
        }
    }, [isGestor, role, activeSector, setorPadrao, setActiveSector]);

    const moveOrdemServico = useAppStore(state => state.moveOrdemServico);
    const notificarApp = useAppStore(state => state.notificarApp);
    const togglePausaOrdemServico = useAppStore(state => state.togglePausaOrdemServico);
    const deleteOrdemServico = useAppStore(state => state.deleteOrdemServico);

    // Títulos de colunas dinâmicos baseados no setor ativo
    const sectorConfig = SECTORS[activeSector] || SECTORS.CNC;
    const COLUMN_TITLES = Object.fromEntries(
        Object.values(sectorConfig.kanbanColumns).map(col => [col.key, col.label])
    );
    const COLUMN_THEMES = Object.fromEntries(
        Object.values(KANBAN_COLUMNS).map((col) => [col.key, { color: col.theme, icon: col.icon }])
    );

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [pendingTransition, setPendingTransition] = useState(null);
    const [pauseContext, setPauseContext] = useState(null);
    const [deleteContext, setDeleteContext] = useState(null);
    const [pendingAfericao, setPendingAfericao] = useState(null);
    const [selectedOs, setSelectedOs] = useState(null);
    const [showRegraAfericaoAlert, setShowRegraAfericaoAlert] = useState(false);
    const [occupiedMachineAlert, setOccupiedMachineAlert] = useState(null);
    const [extraSetupContext, setExtraSetupContext] = useState(null);
    const [splitContext, setSplitContext] = useState(null);
    const [programarOs, setProgramarOs] = useState(null);
    const [transitionError, setTransitionError] = useState(null);
    const [pendingDevolverAFazer, setPendingDevolverAFazer] = useState(null);
    const [pendingDevolverCorteSetup, setPendingDevolverCorteSetup] = useState(null);
    const [pendingEtapaAnterior, setPendingEtapaAnterior] = useState(null);
    const [pendingExternoEnvio, setPendingExternoEnvio] = useState(null);
    const [pendingFimNoturno, setPendingFimNoturno] = useState(null);
    const [pendingToggleNoturno, setPendingToggleNoturno] = useState(null);
    const [salvandoNoturno, setSalvandoNoturno] = useState(false);
    const [relatorioEncerramento, setRelatorioEncerramento] = useState(null);
    const [compactAll, setCompactAll] = useState(() => {
        if (typeof window === 'undefined') return false;
        return localStorage.getItem('edm_kanban_compact') === '1';
    });
    const [cardCompactOverrides, setCardCompactOverrides] = useState({});

    const toggleCompactAll = () => {
        const next = !compactAll;
        setCompactAll(next);
        setCardCompactOverrides({});
        if (typeof window !== 'undefined') {
            localStorage.setItem('edm_kanban_compact', next ? '1' : '0');
        }
    };

    const handleToggleCardCompact = (osId, nextCompact) => {
        setCardCompactOverrides((prev) => ({ ...prev, [osId]: nextCompact }));
    };
    const destaqueOsId = useAppStore((s) => s.destaqueOsId);
    const limparDestaqueOs = useAppStore((s) => s.limparDestaqueOs);
    const osDeepLinkId = useAppStore((s) => s.osDeepLinkId);
    const setOsDeepLinkId = useAppStore((s) => s.setOsDeepLinkId);
    const programarOsDeepLinkId = useAppStore((s) => s.programarOsDeepLinkId);
    const setProgramarOsDeepLinkId = useAppStore((s) => s.setProgramarOsDeepLinkId);
    const irParaKanban = useAppStore((s) => s.irParaKanban);

    useEffect(() => {
        if (!destaqueOsId) return;
        const t = setTimeout(() => limparDestaqueOs(), 8000);
        return () => clearTimeout(t);
    }, [destaqueOsId, limparDestaqueOs]);

    useEffect(() => {
        if (!osDeepLinkId) return;
        const found = todosKanbans(kanban).find((o) => String(o.id) === String(osDeepLinkId));
        if (!found) return;
        irParaKanban(found);
        setSelectedOs(found);
        setOsDeepLinkId(null);
    }, [osDeepLinkId, kanban, irParaKanban, setOsDeepLinkId]);

    useEffect(() => {
        if (!programarOsDeepLinkId) return;
        const found = todosKanbans(kanban).find((o) => String(o.id) === String(programarOsDeepLinkId));
        if (!found) return;
        irParaKanban(found);
        setProgramarOs(found);
        setProgramarOsDeepLinkId(null);
    }, [programarOsDeepLinkId, kanban, irParaKanban, setProgramarOsDeepLinkId]);

    // Contagem de estoque baixo coerente com o setor exibido no Kanban
    const lowStockCount = (() => {
        const setorAlvo = role === 'admin' ? activeSector : setorEfetivoProgramador(setorPadrao, activeSector);
        return (estoque || []).filter((item) => {
            if (!precisaPedirEstoque(item)) return false;
            if (!setorAlvo || setorAlvo === 'TODOS') return true;
            if (setorAlvo === 'EDM_FIO') return ehInsumoEstoque(item) && (item.setor === 'EDM_FIO' || item.setor === 'TODOS');
            return item.setor === setorAlvo || (ehInsumoEstoque(item) && item.setor === 'TODOS');
        }).length;
    })();

    const handleConfirmPause = (pauseData) => {
        if (pauseContext) {
            const state = useAppStore.getState();
            const { osData, colKey } = pauseContext;

            if (pauseData?.tipo === 'pausaRetroativaGenerica') {
                state.registrarPausaRetroativa(osData.id, colKey, {
                    horaInicio: pauseData.horaInicio,
                    horaFim: pauseData.horaFim,
                    motivo: pauseData.motivo,
                    observacao: pauseData.observacao,
                });
                setPauseContext(null);
                return;
            }

            if (pauseData?.tipo === 'faltaEnergiaRetroativa') {
                if (pauseData.aplicarGlobal) {
                    state.registrarPausaRetroativaFaltaEnergiaGlobal(pauseData);
                } else {
                    state.registrarPausaRetroativaFaltaEnergia(osData.id, colKey, pauseData);
                }
                setPauseContext(null);
                return;
            }

            if (pauseData?.tipo === 'quebraFerramenta') {
                state.registrarQuebraFerramentaPausa(osData.id, colKey, pauseData)
                    .catch((err) => {
                        notificarApp(err?.message || 'Erro ao registrar quebra de ferramenta.');
                    });
                setPauseContext(null);
                return;
            }

            if (pauseData?.tipo === 'trocaFerramentaEstoque') {
                state.registrarTrocaFerramentaPausa(osData.id, colKey, pauseData)
                    .catch((err) => {
                        notificarApp(err?.message || 'Erro ao registrar troca de ferramenta.');
                    });
                setPauseContext(null);
                return;
            }

            const motivoStr = pauseData?.motivoPausa || pauseData?.motivo || '';
            if (motivoStr.includes('Tratamento Térmico')) {
                const nowIso = new Date().toISOString();
                state.moveOrdemServico(osData.id, colKey, 'aFazer', {
                    status: 'A fazer',
                    aguardando_tt: true,
                    maquina_nome: null,
                    operador_atual: null,
                    observacao_tt: pauseData.observacaoPausa || pauseData.observacao || 'Enviado para Tratamento Térmico externo',
                    timestampEntrada_aFazer: nowIso
                }).catch((err) => {
                    console.error("Erro ao enviar para T.T.:", err);
                    notificarApp('Erro ao enviar peça para Tratamento Térmico.');
                });
                setPauseContext(null);
                return;
            }

            if (!pauseData.isPausado && (colKey === 'setup' || colKey === 'emCorte')) {
                const targetMachine = osData.maquina_nome;
                if (targetMachine) {
                    const emUso = [...(state.kanban.setup || []), ...(state.kanban.emCorte || [])];
                    const isOccupied = emUso.some(item =>
                        item.id !== osData.id &&
                        !kanbanEmFila(item) &&
                        (item.maquina_nome === targetMachine) &&
                        !(item.is_pausado)
                    );
                    if (isOccupied) {
                        setOccupiedMachineAlert({ maquinaName: targetMachine, targetCol: colKey });
                        return;
                    }
                }
            }
            const { outrasOsIds, ...pausaBase } = pauseData || {};
            togglePausaOrdemServico(osData.id, colKey, pausaBase);
            if (Array.isArray(outrasOsIds) && outrasOsIds.length > 0) {
                outrasOsIds.forEach((item) => {
                    togglePausaOrdemServico(item.id, item.colKey, pausaBase);
                });
            }
            setPauseContext(null);
        }
    };

    const handleConfirmDelete = () => {
        if (deleteContext) {
            deleteOrdemServico(deleteContext.osData.id, deleteContext.colKey);
            setDeleteContext(null);
        }
    };

    const handleDeleteFromModal = (osData) => {
        const state = useAppStore.getState();
        let foundCol = Object.keys(state.kanban).find(key => state.kanban[key].find(o => o.id === osData.id));
        if (foundCol) {
            setDeleteContext({ osData, colKey: foundCol });
            setSelectedOs(null);
        }
    };

    const getFilteredCards = (colKey, cards) => {
        if (!cards) return [];
        // Peças ainda na fila do molde ficam só na aba Moldes até liberar
        let list = cards.filter((os) => !kanbanEmFila(os));
        if (activeSector !== 'TODOS') {
            list = list.filter((os) => {
                const osSetor = os.setor || 'CNC';
                return osSetor === activeSector;
            });
        }
        if (colKey !== 'concluido') return list;
        const limiteMs = 48 * 60 * 60 * 1000;
        const now = Date.now();
        const filtered = list.filter(card => {
            const timeEntrada = card.timestamp_entrada_concluido || card.created_at;
            if (!timeEntrada) return true;
            return (now - new Date(timeEntrada).getTime()) < limiteMs;
        });
        filtered.sort((a, b) => {
            const tA = new Date(a.timestamp_entrada_concluido || a.created_at).getTime() || 0;
            const tB = new Date(b.timestamp_entrada_concluido || b.created_at).getTime() || 0;
            return tB - tA;
        });
        return filtered.slice(0, 20);
    };

    const mostrarRelatorioSeConcluido = (ctx) => {
        if (ctx?.destCol !== 'concluido') return;
        window.setTimeout(() => {
            const os = useAppStore.getState().kanban.concluido?.find((o) => o.id === ctx.osId) || ctx.osData;
            if (os) setRelatorioEncerramento(os);
        }, 350);
    };

    const handleConfirmTransition = (data) => {
        if (!pendingTransition) return;
        const state = useAppStore.getState();
        const destCol = pendingTransition.destCol;
        if (destCol === 'setup' || destCol === 'emCorte') {
            const targetMachine = data.maquina_nome || state.kanban[pendingTransition.sourceCol].find(os => os.id === pendingTransition.osId)?.maquina_nome;
            if (targetMachine) {
                const emUso = [...(state.kanban.setup || []), ...(state.kanban.emCorte || [])];
                const isOccupied = emUso.some(os =>
                    os.id !== pendingTransition.osId &&
                    !kanbanEmFila(os) &&
                    (os.maquina_nome === targetMachine) &&
                    !(os.is_pausado)
                );
                if (isOccupied) {
                    setOccupiedMachineAlert({ maquinaName: targetMachine, targetCol: destCol });
                    return;
                }
            }
        }
        setTransitionError(null);
        const ctx = { ...pendingTransition };
        setPendingTransition(null);
        const nowIso = new Date().toISOString();
        const { checklistFerramentas, magazineLote: loteMagazine, ...movePayload } = data;
        const persistChecklist = async () => {
            if (!checklistFerramentas) return;
            await useAppStore.getState().editOrdemServico(ctx.osId, { checklistFerramentas });
        };
        state.moveOrdemServico(ctx.osId, ctx.sourceCol, destCol, {
            ...movePayload,
            status: COLUMN_TITLES[destCol],
            [`timestampEntrada_${destCol}`]: nowIso
        }).then(async () => {
            await persistChecklist();
            if (loteMagazine && ((loteMagazine.itens?.length > 0) || (loteMagazine.ferramentalIds?.length > 0))) {
                const os = useAppStore.getState().kanban[destCol]?.find((o) => o.id === ctx.osId);
                await useAppStore.getState().montarMagazineLote({
                    maquinaNome: movePayload.maquina_nome,
                    osId: ctx.osId,
                    codigoPeca: os?.codigo_peca || ctx.osData?.codigo_peca,
                    operadorNome: movePayload.operador_atual,
                    itens: loteMagazine.itens || [],
                    baixarEstoque: loteMagazine.baixarEstoque,
                    ferramentalIds: loteMagazine.ferramentalIds || [],
                });
            }
            mostrarRelatorioSeConcluido(ctx);
        }).catch((err) => {
            console.error("Erro ao mover O.S.:", err);
            notificarApp(err?.message || 'Falha ao salvar. Tente novamente.');
        });
    };

    const precisaConfirmarCorteNoturno = (os) => {
        if (!os || (os.setor || 'CNC') === 'EXTERNO') return false;
        if (os.corte_noturno) return true;
        const entradaIso = os.timestamp_entrada_emcorte;
        if (!entradaIso) return false;
        const entrada = new Date(entradaIso);
        const agora = new Date();
        if (Number.isNaN(entrada.getTime())) return false;
        if (entrada.toDateString() !== agora.toDateString()) return true;
        const maq = (maquinas || []).find((m) => m.nome === os.maquina_nome);
        const decorridoH = (agora.getTime() - entrada.getTime()) / 3600000;
        return !!(maq?.roda_noturno && decorridoH >= 4);
    };

    const handleConfirmToggleNoturno = async () => {
        if (!pendingToggleNoturno || salvandoNoturno) return;
        const os = pendingToggleNoturno;
        const novo = !os.corte_noturno;
        setSalvandoNoturno(true);
        try {
            await useAppStore.getState().editOrdemServico(os.id, { corte_noturno: novo });
            setPendingToggleNoturno(null);
            notificarApp(
                novo
                    ? 'Corte noturno ativado — ao mover para Inspeção, informe as horas reais.'
                    : 'Corte noturno desativado.',
                'sucesso',
            );
        } catch (err) {
            notificarApp(err?.message || 'Não foi possível atualizar o modo noturno.');
        } finally {
            setSalvandoNoturno(false);
        }
    };

    const handleConfirmFimNoturno = (overrideParams = {}) => {
        if (!pendingFimNoturno) return;
        const ctx = pendingFimNoturno;
        const { osId, sourceCol, destCol } = ctx;
        setPendingFimNoturno(null);
        const nowIso = new Date().toISOString();
        moveOrdemServico(osId, sourceCol, destCol, {
            status: COLUMN_TITLES[destCol],
            [`timestampEntrada_${destCol}`]: nowIso,
            ...overrideParams,
        }).catch((err) => {
            console.error("Erro ao encerrar corte noturno:", err);
            setPendingFimNoturno(ctx);
            notificarApp(err?.message || 'Falha ao encerrar corte.');
        });
    };

    const handleConfirmDevolverCorteSetup = () => {
        if (!pendingDevolverCorteSetup) return;
        const ctx = pendingDevolverCorteSetup;
        const { osId, sourceCol, destCol } = ctx;
        setPendingDevolverCorteSetup(null);
        const nowIso = new Date().toISOString();
        moveOrdemServico(osId, sourceCol, destCol, {
            status: COLUMN_TITLES[destCol],
            [`timestampEntrada_${destCol}`]: nowIso
        }).catch((err) => {
            console.error("Erro ao devolver Corte para Set-up:", err);
            setPendingDevolverCorteSetup(ctx);
            notificarApp(err?.message || 'Falha ao devolver para Prep. ferramental.');
        });
    };

    const handleConfirmDevolver = () => {
        if (!pendingDevolverAFazer) return;
        const ctx = pendingDevolverAFazer;
        const { osId, sourceCol, destCol } = ctx;
        setPendingDevolverAFazer(null);
        const nowIso = new Date().toISOString();
        moveOrdemServico(osId, sourceCol, destCol, {
            status: COLUMN_TITLES[destCol],
            [`timestampEntrada_${destCol}`]: nowIso,
            maquina_nome: null,
            operador_atual: null
        }).catch((err) => {
            console.error("Erro ao devolver:", err);
            setPendingDevolverAFazer(ctx);
            notificarApp(err?.message || 'Falha ao devolver para A fazer.');
        });
    };

    const handleConfirmSplit = (choice, qtdConcluidasManual) => {
        if (!splitContext) return;
        const { osId, sourceCol, destCol, osData } = splitContext;
        const state = useAppStore.getState();
        const ctx = splitContext;
        setSplitContext(null);

        if (choice === 'all' && destCol === 'concluido') {
            setPendingAfericao({ osId, sourceCol, destCol, osData });
            return;
        }

        if (choice === 'split') {
            const total = osData.quantidade || 1;
            const concluidas = Math.max(
                1,
                Math.min(
                    total - 1,
                    qtdConcluidasManual !== undefined
                        ? qtdConcluidasManual
                        : (osData.quantidade_concluida || 1)
                )
            );
            const faltantes = total - concluidas;
            if (destCol === 'concluido') {
                setPendingAfericao({
                    osId,
                    sourceCol,
                    destCol,
                    osData,
                    splitInfo: { concluidas, faltantes },
                });
                return;
            }
            const nowIso = new Date().toISOString();
            state.splitOrdemServico(osId, sourceCol, destCol, {
                concluidas,
                faltantes,
                updatedOsParams: {
                    status: COLUMN_TITLES[destCol],
                    [`timestampEntrada_${destCol}`]: nowIso
                }
            }).catch((err) => {
                console.error("Erro ao fazer split:", err);
                setSplitContext(ctx);
                setTransitionError(err?.message || "Falha ao salvar.");
                setTimeout(() => setTransitionError(null), 4000);
            });
        } else {
            const nowIso = new Date().toISOString();
            state.moveOrdemServico(osId, sourceCol, destCol, {
                status: COLUMN_TITLES[destCol],
                [`timestampEntrada_${destCol}`]: nowIso
            }).catch((err) => {
                console.error("Erro ao avançar:", err);
                setSplitContext(ctx);
                setTransitionError(err?.message || "Falha ao salvar.");
                setTimeout(() => setTransitionError(null), 4000);
            });
        }
    };

    const handleReorder = (colKey, startIndex, endIndex, visibleIds) => {
        const { reorderOrdemServico } = useAppStore.getState();
        reorderOrdemServico(colKey, startIndex, endIndex, visibleIds);
    };

    const handleConfirmAfericao = (afericaoData) => {
        if (!pendingAfericao) return;
        const { moveOrdemServico } = useAppStore.getState();
        const ctx = pendingAfericao;
        setPendingAfericao(null);
        const nowIso = new Date().toISOString();

        if (afericaoData?.avancarProximoSetup) {
            const currentSetup = ctx.osData?.setup_atual || 1;
            const nextSetup = currentSetup + 1;
            moveOrdemServico(ctx.osId, ctx.sourceCol, 'setup', {
                status: COLUMN_TITLES['setup'],
                setup_atual: nextSetup,
                resultado_afericao: `Aprovada (${currentSetup}º Setup)`,
                timestampEntrada_setup: nowIso
            }).catch((err) => {
                console.error("Erro ao avançar para o próximo setup:", err);
                setPendingAfericao(ctx);
                setTransitionError(err?.message || "Falha ao salvar.");
                setTimeout(() => setTransitionError(null), 4000);
            });
            return;
        }

        const executarFinalizacao = ctx.splitInfo
            ? useAppStore.getState().splitOrdemServico(ctx.osId, ctx.sourceCol, ctx.destCol, {
                concluidas: ctx.splitInfo.concluidas,
                faltantes: ctx.splitInfo.faltantes,
                updatedOsParams: {
                    ...afericaoData,
                    status: COLUMN_TITLES[ctx.destCol],
                    [`timestampEntrada_${ctx.destCol}`]: nowIso,
                },
            })
            : moveOrdemServico(ctx.osId, ctx.sourceCol, ctx.destCol, {
                ...afericaoData,
                status: COLUMN_TITLES[ctx.destCol],
                [`timestampEntrada_${ctx.destCol}`]: nowIso,
            });

        executarFinalizacao.then(async () => {
            if (afericaoData?.criarRetrabalho && afericaoData?.resultadoAfericao === 'Refugo') {
                try {
                    const origemRetrabalho = ctx.splitInfo
                        ? { ...ctx.osData, quantidade: ctx.splitInfo.concluidas }
                        : ctx.osData;
                    await useAppStore.getState().criarKanbanRetrabalho(origemRetrabalho, {
                        motivo: afericaoData.motivoRefugo,
                    });
                } catch (err) {
                    console.error('Erro ao criar kanban de retrabalho:', err);
                    setTransitionError(err?.message || 'O.S. refugada, mas o retrabalho não foi criado.');
                    setTimeout(() => setTransitionError(null), 5000);
                }
            }
            mostrarRelatorioSeConcluido(ctx);
        }).catch((err) => {
            console.error("Erro na aferição:", err);
            setPendingAfericao(ctx);
            setTransitionError(err?.message || "Falha ao salvar.");
            setTimeout(() => setTransitionError(null), 4000);
        });
    };

    const handleConfirmExtraSetup = (extraTimes) => {
        if (!extraSetupContext) return;
        const ctx = extraSetupContext;
        const { osId, sourceCol, destCol, osData } = ctx;
        setExtraSetupContext(null);
        const nowIso = new Date().toISOString();
        let updatedParams = {
            status: COLUMN_TITLES[destCol],
            [`timestampEntrada_${destCol}`]: nowIso
        };
        if (extraTimes) {
            const currSetupH = parseInt(osData.tempo_estimado_setup_horas ?? 0);
            const currSetupM = parseInt(osData.tempo_estimado_setup_minutos ?? 0);
            const currCorteH = parseInt(osData.tempo_estimado_corte_horas ?? 0);
            const currCorteM = parseInt(osData.tempo_estimado_corte_minutos ?? 0);
            let totSetupM = currSetupM + extraTimes.extraSetupM;
            let totSetupH = currSetupH + extraTimes.extraSetupH + Math.floor(totSetupM / 60);
            totSetupM %= 60;
            let totCorteM = currCorteM + extraTimes.extraCorteM;
            let totCorteH = currCorteH + extraTimes.extraCorteH + Math.floor(totCorteM / 60);
            totCorteM %= 60;
            updatedParams.tempo_estimado_setup_horas = totSetupH;
            updatedParams.tempo_estimado_setup_minutos = totSetupM;
            updatedParams.tempo_estimado_corte_horas = totCorteH;
            updatedParams.tempo_estimado_corte_minutos = totCorteM;
        }
        moveOrdemServico(osId, sourceCol, destCol, updatedParams).catch((err) => {
            console.error("Erro no extra setup:", err);
            setExtraSetupContext(ctx);
            setTransitionError(err?.message || "Falha ao salvar.");
            setTimeout(() => setTransitionError(null), 4000);
        });
    };

    // Dados calculados para os KPIs
    const filteredAFazer = getFilteredCards('aFazer', kanban.aFazer || []);
    const filteredSetup = getFilteredCards('setup', kanban.setup || []);
    const filteredEmCorte = getFilteredCards('emCorte', kanban.emCorte || []);
    const filteredAfericao = getFilteredCards('afericao', kanban.afericao || []);
    const filteredConcluido = getFilteredCards('concluido', kanban.concluido || []);
    const totalAtivas = filteredAFazer.length + filteredSetup.length + filteredEmCorte.length + filteredAfericao.length;
    const totalEmAtraso = [...filteredAFazer, ...filteredSetup, ...filteredEmCorte, ...filteredAfericao].filter(os => {
        const prazo = os.prazo_entrega;
        if (!prazo) return false;
        const prazoDate = new Date(prazo.includes('T') ? prazo : `${prazo}T12:00:00`);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        return prazoDate.getTime() < today.getTime() && !(os.is_pausado);
    }).length;
    const totalConcluidasHoje = filteredConcluido.filter(os => {
        const ts = os.timestamp_entrada_concluido;
        return ts && new Date(ts).toDateString() === new Date().toDateString();
    }).length;

    const sectorLabelShort = activeSector === 'EDM_FIO'
        ? 'centro EDM'
        : activeSector === 'CONVENCIONAL'
            ? 'máquinas convencionais'
            : activeSector === 'EXTERNO'
                ? 'logística externa'
                : activeSector === 'CNC'
                    ? 'centro CNC'
                    : 'toda a fábrica';

    return (
        <ErrorBoundary>
            <div className="h-full flex flex-col relative">
                {transitionError && (
                    <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[100] bg-[#C85558] text-white px-4 py-2.5 rounded-[7px] shadow-2xl text-xs font-semibold animate-in fade-in duration-200 max-w-[90vw] border border-[#C85558]">
                        {transitionError}
                    </div>
                )}

                {/* FLOATING ACTION BUTTON (MOBILE ONLY) */}
                <button
                    onClick={() => setIsModalOpen(true)}
                    className="md:hidden fixed bottom-20 right-5 z-50 bg-[#D97D3D] text-[#111318] w-12 h-12 rounded-full shadow-2xl flex items-center justify-center hover:scale-105 active:scale-95 transition-transform border border-[#111318] cursor-pointer"
                    aria-label="Nova Ordem de Serviço"
                >
                    <Plus className="w-6 h-6 stroke-[2.5]" />
                </button>

                <div className="flex flex-col gap-4 kanban-col-animate">

                {/* 1. CABEÇALHO PADRÃO */}
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[#262A33] pb-3.5">
                    <div className="relative pl-3.5">
                        <span
                            aria-hidden="true"
                            className="pointer-events-none absolute left-0 top-0.5 bottom-0.5 w-1 rounded-full bg-gradient-to-b from-[#D97D3D] via-[#D97D3D]/65 to-transparent"
                        />
                        <h1 className="font-['Space_Grotesk'] text-[22px] sm:text-2xl font-bold tracking-tight text-[#E7E9ED] leading-tight">Kanban de Produção</h1>
                        <p className="text-xs text-[#7B808F] mt-1">
                            Acompanhamento em tempo real · {sectorLabelShort}
                        </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
                        <button
                            type="button"
                            onClick={toggleCompactAll}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-[7px] border text-xs font-semibold transition-colors cursor-pointer ${
                                compactAll
                                    ? 'border-[#D97D3D]/60 bg-[#D97D3D]/15 text-[#E7E9ED]'
                                    : 'border-[#333844] bg-[#181B22] text-[#9DA2AE] hover:text-[#E7E9ED] hover:bg-[#1F232B]'
                            }`}
                            title={compactAll ? 'Expandir todos os cartões' : 'Minimizar todos os cartões para ver mais peças'}
                        >
                            {compactAll ? <Maximize2 className="w-3.5 h-3.5" /> : <Minimize2 className="w-3.5 h-3.5" />}
                            <span>{compactAll ? 'Expandir cards' : 'Minimizar cards'}</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setIsModalOpen(true)}
                            className="hidden sm:inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[7px] bg-[#D97D3D] hover:bg-[#c46d32] text-[#111318] text-xs font-semibold cursor-pointer transition-colors"
                        >
                            <Plus className="w-4 h-4" />
                            <span>Nova O.S.</span>
                        </button>
                    </div>
                </div>

                {/* 2. KPIs */}
                <div className="kpi-strip">
                    <div className="kpi-cell">
                        <div className="kpi-label">OS Ativas</div>
                        <div className="kpi-value">{totalAtivas}</div>
                        <div className="kpi-sub">no {sectorLabelShort}</div>
                    </div>
                    <div className="kpi-cell">
                        <div className="kpi-label">Usinagem</div>
                        <div className="kpi-value ok">{filteredEmCorte.length}</div>
                    </div>
                    <div className="kpi-cell">
                        <div className="kpi-label">Concl. Hoje</div>
                        <div className="kpi-value ok">{totalConcluidasHoje}</div>
                    </div>
                    <div className="kpi-cell">
                        <div className="kpi-label">Atraso</div>
                        <div className={`kpi-value ${totalEmAtraso > 0 ? 'alert' : ''}`}>{totalEmAtraso}</div>
                    </div>
                    <div className="kpi-cell">
                        <div className="kpi-label">Alerta Estoque</div>
                        <div className={`kpi-value ${lowStockCount > 0 ? 'alert' : ''}`}>{lowStockCount}</div>
                    </div>
                </div>

                {/* 2.2 SELETOR DE SETOR (PADRÃO SEGMENTADO) */}
                <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#111318] border border-[#262A33] rounded-[8px] self-start">
                    {(isGestor
                        ? [
                            { id: 'EDM_FIO', label: 'Eletroerosão (EDM)' },
                            { id: 'CNC', label: 'Centro CNC' },
                            { id: 'CONVENCIONAL', label: 'Máquinas Convencionais' },
                            { id: 'EXTERNO', label: 'Externo' },
                            { id: 'TODOS', label: 'Visão Geral' },
                        ]
                        : [
                            { id: 'CNC', label: 'Centro CNC' },
                            { id: 'EDM_FIO', label: 'Eletroerosão (EDM)' },
                            { id: 'CONVENCIONAL', label: 'Máquinas Convencionais' },
                        ]
                    ).map((s) => {
                        const ativo = activeSector === s.id;
                        return (
                            <button
                                key={s.id}
                                type="button"
                                onClick={() => setActiveSector(s.id)}
                                className={`inline-flex items-center px-3 py-1.5 rounded-[6px] text-xs font-semibold transition-colors cursor-pointer ${
                                    ativo
                                        ? 'bg-[#D97D3D] text-[#111318]'
                                        : 'text-[#7B808F] hover:text-[#E7E9ED]'
                                }`}
                            >
                                {s.label}
                            </button>
                        );
                    })}
                </div>

                {/* 2.5 SELETOR DE ETAPAS NO MOBILE (fixo no topo do Kanban — sem mudar o menu inferior) */}
                <div className="md:hidden sticky top-[52px] z-20 px-2 py-2 bg-[#111318]/95 backdrop-blur-sm border border-[#262A33] rounded-xl">
                    <div className={`grid gap-1 ${activeSector === 'EXTERNO' ? 'grid-cols-3' : 'grid-cols-5'}`}>
                        {(activeSector === 'EXTERNO'
                            ? [
                                { key: 'aFazer', short: 'A enviar' },
                                { key: 'emCorte', short: 'No terceiro' },
                                { key: 'concluido', short: 'OK' },
                            ]
                            : [
                                { key: 'aFazer', short: 'Fila' },
                                { key: 'setup', short: 'Set-up' },
                                { key: 'emCorte', short: 'Corte' },
                                { key: 'afericao', short: 'Insp.' },
                                { key: 'concluido', short: 'OK' },
                            ]
                        ).map((st) => {
                            const count = getFilteredCards(st.key, kanban[st.key] || []).length;
                            const ativo = (activeSector === 'EXTERNO' && !['aFazer', 'emCorte', 'concluido'].includes(kanbanStage))
                                ? st.key === 'aFazer'
                                : kanbanStage === st.key;
                            return (
                                <button
                                    key={st.key}
                                    type="button"
                                    onClick={() => setKanbanStage(st.key)}
                                    className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-lg border text-center transition-colors cursor-pointer ${
                                        ativo
                                            ? 'bg-[#1F232B] border-[#D97D3D] text-[#E7E9ED]'
                                            : 'bg-[#181B22] border-[#262A33] text-[#7B808F]'
                                    }`}
                                >
                                    <span className={`text-[10px] leading-tight truncate max-w-full ${ativo ? 'font-semibold text-[#D97D3D]' : 'font-medium'}`}>
                                        {st.short}
                                    </span>
                                    <span className={`text-[11px] font-mono font-semibold leading-tight mt-0.5 ${ativo ? 'text-[#E7E9ED]' : 'text-[#565B68]'}`}>
                                        {count}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* 3. KANBAN COLUMNS */}
                <div className="w-full min-w-0 overflow-x-clip md:overflow-x-auto overflow-y-visible pb-4">
                <div className={`flex flex-col md:flex-row gap-3 pb-8 items-stretch w-full ${activeSector === 'EXTERNO' ? '' : 'md:w-max md:min-w-full'}`}>
                    {Object.entries(COLUMN_TITLES)
                        .map(([columnKey, title]) => {
                            const isStageVisivelMobile = (activeSector === 'EXTERNO' && !['aFazer', 'emCorte', 'concluido'].includes(kanbanStage))
                                ? columnKey === 'aFazer'
                                : columnKey === kanbanStage;
                            const cardsDaColuna = activeSector === 'EXTERNO'
                                ? (columnKey === 'aFazer'
                                    ? [...(kanban.aFazer || []), ...(kanban.setup || [])]
                                    : columnKey === 'emCorte'
                                        ? [...(kanban.emCorte || []), ...(kanban.afericao || [])]
                                        : (kanban[columnKey] || []))
                                : (kanban[columnKey] || []);
                            return (
                            <div
                                key={columnKey}
                                className={isStageVisivelMobile
                                    ? 'flex w-full md:w-auto'
                                    : 'hidden md:flex md:w-auto'}
                            >
                            <Column
                                id={columnKey}
                                title={title}
                                cards={getFilteredCards(columnKey, cardsDaColuna)}
                                theme={COLUMN_THEMES[columnKey]}
                                compactAll={compactAll}
                                cardCompactOverrides={cardCompactOverrides}
                                onToggleCardCompact={handleToggleCardCompact}
                                onReorderRequest={handleReorder}
                                onTransitionRequest={(osId, sourceCol, destCol) => {
                                    if (!destCol) return;
                                    if (sourceCol === 'concluido') {
                                        notificarApp('O.S. concluída não pode ser movida.', 'aviso');
                                        return;
                                    }
                                    if (sourceCol === 'emCorte' && destCol === 'concluido') {
                                        const osToMove = kanban[sourceCol]?.find(item => item.id === osId);
                                        if ((osToMove?.setor || 'CNC') !== 'EXTERNO') {
                                            setShowRegraAfericaoAlert(true);
                                            return;
                                        }
                                        const nowIso = new Date().toISOString();
                                        moveOrdemServico(osId, sourceCol, destCol, {
                                            status: COLUMN_TITLES[destCol],
                                            voltou_em: osToMove?.voltou_em || nowIso,
                                            [`timestampEntrada_${destCol}`]: nowIso,
                                        }).catch((err) => {
                                            console.error("Erro ao concluir serviço externo:", err);
                                            setTransitionError(err?.message || "Falha ao salvar.");
                                            setTimeout(() => setTransitionError(null), 4000);
                                        });
                                        return;
                                    }
                                    if (destCol === 'setup' && sourceCol === 'emCorte') {
                                        // Voltar usinagem → prep: confirmação dedicada (não o modal de avanço)
                                        const osToMove = kanban[sourceCol]?.find(item => item.id === osId);
                                        setPendingDevolverCorteSetup({ osId, sourceCol, destCol, osData: osToMove });
                                        return;
                                    }
                                    if (destCol === 'setup' || destCol === 'emCorte') {
                                        const osToMove = kanban[sourceCol]?.find(item => item.id === osId);
                                        if ((osToMove?.setor || 'CNC') === 'EXTERNO') {
                                            if (destCol === 'emCorte') {
                                                setPendingExternoEnvio({ osId, sourceCol, destCol, osData: osToMove });
                                                return;
                                            }
                                            // EXTERNO → Separação (setup) não pede máquina/operador
                                            const nowIso = new Date().toISOString();
                                            moveOrdemServico(osId, sourceCol, destCol, {
                                                status: COLUMN_TITLES[destCol],
                                                [`timestampEntrada_${destCol}`]: nowIso,
                                            }).catch((err) => {
                                                notificarApp(err?.message || 'Falha ao mover serviço externo.');
                                            });
                                            return;
                                        }
                                        if (sourceCol === 'aFazer' && kanbanPrecisaProgramar(osToMove)) {
                                            // Abre programação — sem crash; aviso curto e acionável
                                            notificarApp('Antes do set-up, complete a programação (tempos / programa).', 'aviso');
                                            setProgramarOs(osToMove || null);
                                            return;
                                        }
                                        if (sourceCol === 'aFazer') {
                                            const pend = etapaAnteriorPendente(kanban, osToMove);
                                            if (pend) {
                                                setPendingEtapaAnterior({ osId, sourceCol, destCol, osData: osToMove, pendente: pend });
                                                return;
                                            }
                                        }
                                        if (destCol === 'setup' && sourceCol === 'afericao') {
                                            setExtraSetupContext({ osId, sourceCol, destCol, osData: osToMove });
                                        } else if (sourceCol === 'afericao' && destCol === 'emCorte') {
                                            notificarApp('De Inspeção só pode voltar para Prep. ferramental (Set-up).', 'aviso');
                                            return;
                                        } else {
                                            setPendingTransition({ osId, sourceCol, destCol, osData: osToMove });
                                        }
                                    } else if (destCol === 'aFazer' && (sourceCol === 'setup' || sourceCol === 'emCorte' || sourceCol === 'afericao')) {
                                        const osToMove = kanban[sourceCol]?.find(item => item.id === osId);
                                        setPendingDevolverAFazer({ osId, sourceCol, destCol, osData: osToMove });
                                    } else if (destCol === 'concluido' && sourceCol === 'afericao') {
                                        const osToMove = kanban[sourceCol]?.find(item => item.id === osId);
                                        if ((osToMove?.quantidade || 1) > 1) {
                                            setSplitContext({ osId, sourceCol, destCol, osData: osToMove });
                                        } else {
                                            setPendingAfericao({ osId, sourceCol, destCol, osData: osToMove });
                                        }
                                    } else {
                                        const osToMove = kanban[sourceCol]?.find(item => item.id === osId);
                                        if (sourceCol === 'emCorte' && destCol === 'afericao' && precisaConfirmarCorteNoturno(osToMove)) {
                                            setPendingFimNoturno({ osId, sourceCol, destCol, osData: osToMove });
                                            return;
                                        }
                                        if ((osToMove?.quantidade || 1) > 1 && destCol === 'concluido') {
                                            setSplitContext({ osId, sourceCol, destCol, osData: osToMove });
                                        } else {
                                            const nowIso = new Date().toISOString();
                                            moveOrdemServico(osId, sourceCol, destCol, {
                                                status: COLUMN_TITLES[destCol],
                                                [`timestampEntrada_${destCol}`]: nowIso
                                            }).catch((err) => {
                                                console.error("Erro ao mover O.S.:", err);
                                                setTransitionError(err?.message || "Falha ao salvar.");
                                                setTimeout(() => setTransitionError(null), 4000);
                                            });
                                        }
                                    }
                                }}
                                onPauseRequest={(osData) => {
                                    const sourceCol = Object.keys(kanban).find(key => kanban[key].some(item => item.id === osData.id));
                                    if (sourceCol) setPauseContext({ osData, colKey: sourceCol });
                                }}
                                onCorteNoturnoRequest={(osData) => setPendingToggleNoturno(osData)}
                                onViewRequest={(osData) => setSelectedOs(osData)}
                                onProgramarRequest={(osData) => setProgramarOs(osData)}
                            />
                            </div>
                            );
                        })}
                </div>
                </div>

                {/* MODAIS DO FLUXO */}
                <NovaOSForm
                    isOpen={isModalOpen}
                    onClose={() => setIsModalOpen(false)}
                    variante="avulsa"
                    onIrParaMoldes={isGestor ? () => onNavigate?.('moldes') : undefined}
                />

                <ProgramarKanbanModal
                    isOpen={!!programarOs}
                    osData={programarOs}
                    onClose={() => setProgramarOs(null)}
                />

                {pendingEtapaAnterior && (
                    <Modal
                        isOpen={!!pendingEtapaAnterior}
                        onClose={() => setPendingEtapaAnterior(null)}
                        title="Etapa anterior ainda em aberto"
                        maxWidth="max-w-md"
                        noScroll
                    >
                        <div className="space-y-4">
                            <div className="rounded-[8px] border border-[#C99A4A]/40 bg-[rgba(201,154,74,0.1)] p-3 space-y-1.5">
                                <p className="text-xs font-semibold text-[#C99A4A] uppercase tracking-wider">Onde a peça está agora</p>
                                <p className="text-sm font-semibold text-[#E7E9ED]">
                                    {pendingEtapaAnterior.pendente.setorLabel} → {pendingEtapaAnterior.pendente.statusLabel}
                                    {pendingEtapaAnterior.pendente.isPausado ? ' (Pausado)' : ''}
                                </p>
                                {(pendingEtapaAnterior.pendente.maquina || pendingEtapaAnterior.pendente.operador) && (
                                    <p className="text-xs text-[#9DA2AE]">
                                        {[
                                            pendingEtapaAnterior.pendente.maquina ? `Máquina: ${pendingEtapaAnterior.pendente.maquina}` : null,
                                            pendingEtapaAnterior.pendente.operador ? `Operador: ${pendingEtapaAnterior.pendente.operador}` : null,
                                        ].filter(Boolean).join(' · ')}
                                    </p>
                                )}
                            </div>
                            <p className="text-xs text-[#9DA2AE] leading-relaxed">
                                A etapa anterior ainda não foi concluída no quadro. Se a peça (ou parte do lote) já chegou fisicamente no setor, você pode iniciar o set-up mesmo assim.
                            </p>
                            <div className="flex justify-end gap-2.5 pt-2 border-t border-[#262A33]">
                                <Button type="button" variant="outline" onClick={() => setPendingEtapaAnterior(null)}>
                                    Cancelar
                                </Button>
                                <Button
                                    type="button"
                                    variant="primary"
                                    onClick={() => {
                                        const { osId, sourceCol, destCol, osData } = pendingEtapaAnterior;
                                        setPendingEtapaAnterior(null);
                                        setPendingTransition({ osId, sourceCol, destCol, osData });
                                    }}
                                >
                                    Sim, iniciar assim mesmo
                                </Button>
                            </div>
                        </div>
                    </Modal>
                )}

                <EnviarExternoModal
                    isOpen={!!pendingExternoEnvio}
                    onClose={() => setPendingExternoEnvio(null)}
                    fornecedores={fornecedores}
                    onConfirm={(dados) => {
                        if (!pendingExternoEnvio) return;
                        const { osId, sourceCol, destCol } = pendingExternoEnvio;
                        setPendingExternoEnvio(null);
                        const nowIso = new Date().toISOString();
                        moveOrdemServico(osId, sourceCol, destCol, {
                            status: COLUMN_TITLES[destCol],
                            ...dados,
                            [`timestampEntrada_${destCol}`]: nowIso,
                        }).catch((err) => {
                            notificarApp(err?.message || 'Falha ao enviar para serviço externo.');
                        });
                    }}
                />

                {pendingTransition && (
                    <TransitionModal
                        isOpen={!!pendingTransition}
                        osData={pendingTransition.osData}
                        sourceCol={pendingTransition.sourceCol}
                        destCol={pendingTransition.destCol}
                        targetColumnTitle={COLUMN_TITLES[pendingTransition.destCol]}
                        onConfirm={handleConfirmTransition}
                        onClose={() => setPendingTransition(null)}
                    />
                )}

                {pauseContext && (
                    <PauseModal
                        isOpen={!!pauseContext}
                        osData={pauseContext.osData}
                        columnId={pauseContext.colKey}
                        onConfirm={handleConfirmPause}
                        onClose={() => setPauseContext(null)}
                    />
                )}

                {pendingAfericao && (
                    <AfericaoModal
                        isOpen={!!pendingAfericao}
                        osData={pendingAfericao.osData}
                        onConfirm={handleConfirmAfericao}
                        onClose={() => setPendingAfericao(null)}
                    />
                )}

                {selectedOs && (
                    <AcompanhamentoModal
                        isOpen={!!selectedOs}
                        osData={selectedOs}
                        onClose={() => setSelectedOs(null)}
                        onDelete={handleDeleteFromModal}
                        onPauseRequest={(osData) => {
                            const sourceCol = Object.keys(kanban).find(key => kanban[key].some(item => item.id === osData.id));
                            if (sourceCol) setPauseContext({ osData, colKey: sourceCol });
                        }}
                    />
                )}

                {deleteContext && (
                    <ConfirmDeleteModal
                        isOpen={!!deleteContext}
                        onConfirm={handleConfirmDelete}
                        onClose={() => setDeleteContext(null)}
                    />
                )}

                {pendingDevolverAFazer && (
                    <ConfirmDevolverModal
                        isOpen={!!pendingDevolverAFazer}
                        onConfirm={handleConfirmDevolver}
                        onClose={() => setPendingDevolverAFazer(null)}
                    />
                )}

                {pendingDevolverCorteSetup && (
                    <ConfirmDevolverCorteModal
                        isOpen={!!pendingDevolverCorteSetup}
                        onConfirm={handleConfirmDevolverCorteSetup}
                        onClose={() => setPendingDevolverCorteSetup(null)}
                    />
                )}

                {showRegraAfericaoAlert && (
                    <RegraAfericaoModal
                        isOpen={showRegraAfericaoAlert}
                        onClose={() => setShowRegraAfericaoAlert(false)}
                    />
                )}

                {occupiedMachineAlert && (
                    <MachineOccupiedModal
                        isOpen={!!occupiedMachineAlert}
                        maquinaNome={occupiedMachineAlert.maquinaName}
                        targetCol={occupiedMachineAlert.targetCol}
                        onClose={() => setOccupiedMachineAlert(null)}
                    />
                )}

                {extraSetupContext && (
                    <ExtraSetupModal
                        isOpen={!!extraSetupContext}
                        osData={extraSetupContext.osData}
                        onConfirm={handleConfirmExtraSetup}
                        onClose={() => setExtraSetupContext(null)}
                    />
                )}

                {splitContext && (
                    <SplitModal
                        isOpen={!!splitContext}
                        osData={splitContext.osData}
                        destCol={splitContext.destCol}
                        onConfirm={handleConfirmSplit}
                        onClose={() => setSplitContext(null)}
                    />
                )}

                {pendingToggleNoturno && (
                    <Modal
                        isOpen={!!pendingToggleNoturno}
                        onClose={() => !salvandoNoturno && setPendingToggleNoturno(null)}
                        title={pendingToggleNoturno.corte_noturno ? 'Desativar Corte Noturno' : 'Ativar Corte Noturno'}
                        maxWidth="max-w-md"
                        noScroll
                    >
                        <div className="space-y-4">
                            <div className="flex items-start gap-3 p-3 rounded-lg bg-[#8B7CF6]/10 border border-[#8B7CF6]/35">
                                <Moon className="w-5 h-5 text-[#B8AFFF] shrink-0 mt-0.5" />
                                <div className="text-xs text-[#E7E9ED] leading-relaxed">
                                    <p className="font-semibold mb-1">
                                        {pendingToggleNoturno.codigo_peca || 'O.S.'}
                                        {pendingToggleNoturno.maquina_nome ? ` · ${pendingToggleNoturno.maquina_nome}` : ''}
                                    </p>
                                    {pendingToggleNoturno.corte_noturno ? (
                                        <p className="text-[#9DA2AE]">
                                            Esta O.S. voltará ao cronômetro contínuo normal até ser movida para a próxima etapa.
                                        </p>
                                    ) : (
                                        <p className="text-[#9DA2AE]">
                                            Use quando a máquina vai <strong className="text-[#E7E9ED]">continuar rodando sozinha após o fim do turno</strong> (sem operador por perto).
                                        </p>
                                    )}
                                </div>
                            </div>

                            {!pendingToggleNoturno.corte_noturno && (
                                <ul className="space-y-2 text-xs text-[#9DA2AE] pl-1">
                                    <li className="flex items-start gap-2">
                                        <span className="text-[#B8AFFF] font-bold mt-0.5">1.</span>
                                        <span>O cartão e o painel <strong className="text-[#E7E9ED]">Máquinas ao vivo</strong> ficam sinalizados como <strong className="text-[#E7E9ED]">Corte noturno</strong>.</span>
                                    </li>
                                    <li className="flex items-start gap-2">
                                        <span className="text-[#B8AFFF] font-bold mt-0.5">2.</span>
                                        <span>Quando o próximo turno mover para <strong className="text-[#E7E9ED]">Inspeção</strong>, o sistema perguntará quantas horas reais ela cortou ou a hora em que parou (ex.: <span className="font-mono text-[#E7E9ED]">02:00</span>).</span>
                                    </li>
                                    <li className="flex items-start gap-2">
                                        <span className="text-[#B8AFFF] font-bold mt-0.5">3.</span>
                                        <span>As horas paradas de madrugada esperando o turno seguinte são <strong className="text-[#E7E9ED]">descartadas</strong>, mantendo eficiência CAM, custo e vida útil de ferramenta fiéis.</span>
                                    </li>
                                </ul>
                            )}

                            <div className="flex justify-end gap-2 pt-2 border-t border-[#262A33]">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="md"
                                    disabled={salvandoNoturno}
                                    onClick={() => setPendingToggleNoturno(null)}
                                >
                                    Cancelar
                                </Button>
                                <Button
                                    type="button"
                                    variant="primary"
                                    size="md"
                                    disabled={salvandoNoturno}
                                    onClick={handleConfirmToggleNoturno}
                                >
                                    {salvandoNoturno
                                        ? 'Salvando...'
                                        : (pendingToggleNoturno.corte_noturno ? 'Desativar' : 'Ativar Corte Noturno')}
                                </Button>
                            </div>
                        </div>
                    </Modal>
                )}

                {pendingFimNoturno && (
                    <FimCorteNoturnoModal
                        isOpen={!!pendingFimNoturno}
                        osData={pendingFimNoturno.osData}
                        onConfirm={handleConfirmFimNoturno}
                        onClose={() => setPendingFimNoturno(null)}
                    />
                )}

                {relatorioEncerramento && (
                    <RelatorioEncerramentoModal
                        isOpen={!!relatorioEncerramento}
                        osData={relatorioEncerramento}
                        onClose={() => setRelatorioEncerramento(null)}
                    />
                )}
            </div>
            </div>
        </ErrorBoundary>
    );
}
