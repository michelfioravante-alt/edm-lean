import React, { useState, useEffect, useMemo } from 'react';
import { useAppStore } from '../store/useAppStore';
import { useAuthStore } from '../store/useAuthStore';
import { setorEfetivoProgramador } from '../constants/roles';
import { filtrarRecursosDoSetor } from '../constants/sectorConstants';
import {
    Plus, Package, AlertTriangle, RefreshCw, Clock, Trash2,
    ArrowDownCircle, ArrowUpCircle, History, Lock, Search, Pencil,
    CheckCircle2, SlidersHorizontal, DollarSign,
} from 'lucide-react';
import { formatarDataBR, formatarHoras, formatarMoedaBRL } from '../utils/formatters';
import {
    CATEGORIAS_ESTOQUE,
    UNIDADES_ESTOQUE,
    alertaEstoque,
    custoUnitarioEstoque,
    encontrarItensSemelhantes,
    equivalenteEmbalagemTexto,
    filtrarApenasInsumos,
    filtrarInsumosParaMaquina,
    formatarQtdEstoque,
    formatarUnidadeEstoque,
    labelSetorCompleto,
    labelSetorEstoque,
    normalizarTextoEstoque,
    opcoesSetorInsumo,
    parseQtdEstoque,
    placeholderEspecificacaoInsumo,
    placeholderInsumoPorSetor,
    precisaPedirEstoque,
    qtdEstoque,
    stepUnidadeEstoque,
    unidadeEstoque,
    unidadePermiteDecimal,
    unidadeSugeridaInsumo,
} from '../utils/estoque';
import ConfirmDeleteEstoqueModal from '../components/estoque/ConfirmDeleteEstoqueModal';
import MovimentarEstoqueModal from '../components/estoque/MovimentarEstoqueModal';
import EditEstoqueModal from '../components/estoque/EditEstoqueModal';
import InsumosLifeChart from '../components/dashboard/InsumosLifeChart';
import MachineConsumptionChart from '../components/dashboard/MachineConsumptionChart';
import Modal from '../components/common/Modal';
import AppSelect from '../components/common/AppSelect';

const TRINTA_DIAS_MS = 30 * 24 * 60 * 60 * 1000;

function badgeSetorCls(setor) {
    if (setor === 'EDM_FIO') return 'bg-[rgba(74,157,116,0.1)] border-[#4A9D74]/40 text-[#4A9D74]';
    if (setor === 'CNC') return 'bg-[rgba(123,128,143,0.12)] border-[#7B808F]/40 text-[#9DA2AE]';
    if (setor === 'CONVENCIONAL') return 'bg-[rgba(91,141,239,0.12)] border-[#5B8DEF]/40 text-[#8AB4F8]';
    if (setor === 'TORNO') return 'bg-amber-950/60 border-amber-500/40 text-[#D97D3D]';
    return 'bg-[#1F232B] border-[#333844] text-[#7B808F]';
}

export default function Estoque() {
    const {
        estoque,
        addEstoqueItem,
        removeEstoqueItem,
        maquinas,
        operadores,
        historicoConsumiveis,
        registrarTrocaConsumivel,
        movimentacoesEstoque,
        fetchMovimentacoesEstoque,
        notificarApp,
    } = useAppStore();

    const role = useAuthStore((s) => s.role);
    const setorPadrao = useAuthStore((s) => s.setorPadrao);
    const activeSector = useAppStore((s) => s.activeSector);
    const isAdmin = role === 'admin';
    const isProgrammerLocked = !isAdmin;
    const effectiveSector = setorEfetivoProgramador(setorPadrao, activeSector);

    useEffect(() => {
        fetchMovimentacoesEstoque();
    }, [fetchMovimentacoesEstoque]);

    // Somente insumos/consumíveis (fresas, brocas e insertos pertencem a Ferramental)
    const todosInsumos = useMemo(() => {
        const base = filtrarApenasInsumos(estoque);
        if (!isProgrammerLocked) return base;
        return base.filter((i) => {
            const s = i.setor || 'TODOS';
            return s === effectiveSector || s === 'TODOS';
        });
    }, [estoque, isProgrammerLocked, effectiveSector]);

    // Setores derivados exclusivamente das máquinas reais cadastradas pela empresa (+ insumos existentes)
    const setoresDisponiveis = useMemo(
        () => opcoesSetorInsumo(maquinas, todosInsumos),
        [maquinas, todosInsumos],
    );

    const maquinasDoPerfil = useMemo(() => {
        const lista = (maquinas || []).filter((m) => (m.setor || m.tipo) !== 'EXTERNO');
        if (!isProgrammerLocked) return lista;
        return lista.filter((m) => (m.setor || m.tipo || 'CNC') === effectiveSector);
    }, [maquinas, isProgrammerLocked, effectiveSector]);

    // Filtros
    const [setorFiltro, setSetorFiltro] = useState('TUDO');
    const [somenteBaixo, setSomenteBaixo] = useState(false);
    const [busca, setBusca] = useState('');

    useEffect(() => {
        if (isProgrammerLocked) {
            setSetorFiltro('TUDO');
            return;
        }
        if (setorFiltro !== 'TUDO' && !setoresDisponiveis.some((s) => s.id === setorFiltro && s.id !== 'TODOS')) {
            setSetorFiltro('TUDO');
        }
    }, [isProgrammerLocked, setorFiltro, setoresDisponiveis]);

    // Modais
    const [modalNovoAberto, setModalNovoAberto] = useState(false);
    const [modalTrocaAberto, setModalTrocaAberto] = useState(false);
    const [itemParaDeletar, setItemParaDeletar] = useState(null);
    const [itemParaEditar, setItemParaEditar] = useState(null);
    const [movimentacao, setMovimentacao] = useState(null);
    const [erro, setErro] = useState('');
    const [erroModalNovo, setErroModalNovo] = useState('');
    const [erroModalTroca, setErroModalTroca] = useState('');

    // Form Novo Insumo
    const [novoNome, setNovoNome] = useState('');
    const [novoSetor, setNovoSetor] = useState('EDM_FIO');
    const [novaQtd, setNovaQtd] = useState('');
    const [novoAlerta, setNovoAlerta] = useState('');
    const [novaUnidade, setNovaUnidade] = useState('rolo');
    const [novaEspecificacao, setNovaEspecificacao] = useState('');
    const [novoCusto, setNovoCusto] = useState('');
    const [salvandoNovo, setSalvandoNovo] = useState(false);

    // Form Troca na Máquina (fora de O.S.)
    const [trocaMaquina, setTrocaMaquina] = useState('');
    const [trocaInsumo, setTrocaInsumo] = useState('');
    const [trocaQtd, setTrocaQtd] = useState('1');
    const [trocaOperador, setTrocaOperador] = useState('');
    const [trocaObs, setTrocaObs] = useState('');
    const [salvandoTroca, setSalvandoTroca] = useState(false);

    const abrirModalNovo = () => {
        const setorInicial = isProgrammerLocked
            ? effectiveSector
            : (setorFiltro !== 'TUDO'
                ? setorFiltro
                : (setoresDisponiveis[0]?.id || 'EDM_FIO'));
        setNovoSetor(setorInicial);
        setNovaUnidade(unidadeSugeridaInsumo(setorInicial));
        setNovoNome('');
        setNovaQtd('');
        setNovoAlerta('');
        setNovaEspecificacao('');
        setNovoCusto('');
        setErroModalNovo('');
        setModalNovoAberto(true);
    };

    const abrirModalTroca = (maquinaIdInicial = '', insumoIdInicial = '') => {
        let maqPadrao = maquinaIdInicial;
        if (!maqPadrao && insumoIdInicial) {
            const ins = todosInsumos.find((i) => i.id === insumoIdInicial);
            const setorIns = ins?.setor || 'TODOS';
            const candidatas = setorIns === 'TODOS'
                ? maquinasDoPerfil
                : maquinasDoPerfil.filter((m) => (m.setor || m.tipo || 'CNC') === setorIns);
            if (candidatas.length === 1) maqPadrao = candidatas[0].id;
        }
        if (!maqPadrao && maquinasDoPerfil.length === 1) {
            maqPadrao = maquinasDoPerfil[0].id;
        }
        setTrocaMaquina(maqPadrao || '');
        setTrocaInsumo(insumoIdInicial || '');
        setTrocaQtd('1');
        setTrocaOperador('');
        setTrocaObs('');
        setErroModalTroca('');
        setModalTrocaAberto(true);
    };

    const maqTrocaObj = useMemo(
        () => maquinasDoPerfil.find((m) => m.id === trocaMaquina) || null,
        [maquinasDoPerfil, trocaMaquina],
    );
    const setorMaqTroca = maqTrocaObj ? (maqTrocaObj.setor || maqTrocaObj.tipo || 'CNC') : null;

    const insumosCompativeisTroca = useMemo(() => {
        if (!setorMaqTroca) return [];
        return filtrarInsumosParaMaquina(todosInsumos, setorMaqTroca);
    }, [todosInsumos, setorMaqTroca]);

    const insumoTrocaObj = useMemo(
        () => todosInsumos.find((i) => i.id === trocaInsumo) || null,
        [todosInsumos, trocaInsumo],
    );

    const operadoresTroca = useMemo(() => {
        const setorAlvo = setorMaqTroca || (isProgrammerLocked ? effectiveSector : 'TODOS');
        return filtrarRecursosDoSetor(operadores, setorAlvo).itens;
    }, [operadores, setorMaqTroca, isProgrammerLocked, effectiveSector]);

    const unTroca = unidadeEstoque(insumoTrocaObj);
    const saldoTrocaAtual = qtdEstoque(insumoTrocaObj);
    const qtdTrocaNum = parseQtdEstoque(trocaQtd, unTroca);
    const trocaSaldoInsuficiente = Boolean(insumoTrocaObj) && qtdTrocaNum > saldoTrocaAtual;
    const trocaSaldoFinal = Math.max(0, Math.round((saldoTrocaAtual - qtdTrocaNum) * 1000) / 1000);

    const handleSelecionarMaquinaTroca = (maqId) => {
        setTrocaMaquina(maqId);
        const m = maquinasDoPerfil.find((x) => x.id === maqId);
        const setorM = m ? (m.setor || m.tipo || 'CNC') : null;
        if (trocaInsumo && setorM) {
            const comp = filtrarInsumosParaMaquina(todosInsumos, setorM);
            if (!comp.some((i) => i.id === trocaInsumo)) {
                setTrocaInsumo('');
            }
        }
    };

    const setorNovoEfetivo = isProgrammerLocked ? effectiveSector : novoSetor;

    const { exato: insumoDuplicadoExato, parecidos: insumosParecidos } = useMemo(
        () => encontrarItensSemelhantes(novoNome, setorNovoEfetivo, todosInsumos),
        [novoNome, setorNovoEfetivo, todosInsumos],
    );

    const abrirEntradaItemExistente = (itemExistente) => {
        setModalNovoAberto(false);
        setMovimentacao({ item: itemExistente, tipo: 'entrada' });
    };

    const handleAddItem = async (e) => {
        e.preventDefault();
        if (!novoNome.trim() || novaQtd === '' || novoAlerta === '') return;
        if (insumoDuplicadoExato) {
            setErroModalNovo(`"${insumoDuplicadoExato.nome}" já está cadastrado neste setor. Use "Dar entrada nele" para somar saldo.`);
            return;
        }
        setSalvandoNovo(true);
        setErroModalNovo('');
        const setorSalvar = setorNovoEfetivo;
        try {
            await addEstoqueItem(
                novoNome.trim(),
                novaQtd,
                novoAlerta,
                setorSalvar,
                novaUnidade,
                CATEGORIAS_ESTOQUE.INSUMO,
                {
                    especificacao: novaEspecificacao,
                    custoUnitario: novoCusto,
                },
            );
            setModalNovoAberto(false);
            if (!isProgrammerLocked && setorFiltro !== 'TUDO' && setorFiltro !== setorSalvar) {
                setSetorFiltro(setorSalvar);
            }
            notificarApp('Insumo cadastrado com sucesso.', 'sucesso');
        } catch (err) {
            setErroModalNovo(err?.message || 'Não foi possível cadastrar o insumo.');
        }
        setSalvandoNovo(false);
    };

    const handleRegistrarTroca = async (e) => {
        e.preventDefault();
        if (salvandoTroca) return;
        if (!trocaMaquina || !trocaInsumo || !trocaOperador) return;
        if (qtdTrocaNum <= 0) {
            setErroModalTroca('Informe uma quantidade maior que zero.');
            return;
        }
        if (trocaSaldoInsuficiente) {
            setErroModalTroca(
                `Quantidade (${formatarQtdEstoque(qtdTrocaNum, unTroca)} ${formatarUnidadeEstoque(unTroca, qtdTrocaNum)}) maior que o saldo atual (${formatarQtdEstoque(saldoTrocaAtual, unTroca)} ${formatarUnidadeEstoque(unTroca, saldoTrocaAtual)}).`,
            );
            return;
        }
        setSalvandoTroca(true);
        setErroModalTroca('');
        try {
            await registrarTrocaConsumivel(trocaMaquina, trocaInsumo, trocaOperador, {
                quantidade: qtdTrocaNum,
                observacao: trocaObs,
            });
            setModalTrocaAberto(false);
            notificarApp('Troca registrada e saldo atualizado.', 'sucesso');
        } catch (err) {
            setErroModalTroca(err?.message || 'Não foi possível registrar a troca.');
        }
        setSalvandoTroca(false);
    };

    const handleConfirmDelete = async (itemId) => {
        setErro('');
        try {
            await removeEstoqueItem(itemId);
            notificarApp('Insumo removido.', 'sucesso');
        } catch (err) {
            setErro(`Não foi possível excluir o insumo: ${err.message}`);
        }
        setItemParaDeletar(null);
    };

    // Pills de filtro: apenas os setores reais das máquinas (sem botão "Geral" separado)
    const setoresPills = useMemo(
        () => setoresDisponiveis.filter((s) => s.id !== 'TODOS'),
        [setoresDisponiveis],
    );

    // Contagens por setor (itens de "Todos os setores" entram em cada setor)
    const contagemPorSetor = useMemo(() => {
        const map = { TUDO: todosInsumos.length };
        setoresPills.forEach((s) => {
            map[s.id] = todosInsumos.filter((i) => {
                const st = i.setor || 'TODOS';
                return st === s.id || st === 'TODOS';
            }).length;
        });
        return map;
    }, [todosInsumos, setoresPills]);

    const insumosDoSetor = useMemo(() => {
        if (isProgrammerLocked || setorFiltro === 'TUDO') return todosInsumos;
        return todosInsumos.filter((i) => {
            const st = i.setor || 'TODOS';
            return st === setorFiltro || st === 'TODOS';
        });
    }, [todosInsumos, isProgrammerLocked, setorFiltro]);

    const totalPrecisaPedir = useMemo(
        () => insumosDoSetor.filter(precisaPedirEstoque).length,
        [insumosDoSetor],
    );

    const insumosFiltrados = useMemo(() => {
        const q = busca.trim().toLowerCase();
        return insumosDoSetor
            .filter((i) => (!somenteBaixo || precisaPedirEstoque(i)))
            .filter((i) => !q
                || String(i.nome || '').toLowerCase().includes(q)
                || String(i.especificacao || '').toLowerCase().includes(q))
            .sort((a, b) => {
                const pa = precisaPedirEstoque(a) ? 0 : 1;
                const pb = precisaPedirEstoque(b) ? 0 : 1;
                if (pa !== pb) return pa - pb;
                return String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR');
            });
    }, [insumosDoSetor, somenteBaixo, busca]);

    // Mapas auxiliares por ID e por nome normalizado (para vincular ciclos antigos sem estoque_item_id)
    const idPorNomeNorm = useMemo(() => {
        const map = new Map();
        const ambiguos = new Set();
        todosInsumos.forEach((i) => {
            const k = normalizarTextoEstoque(i.nome);
            if (!k) return;
            if (map.has(k)) ambiguos.add(k); else map.set(k, i.id);
        });
        // Nome repetido em mais de um setor: não dá para vincular por nome com segurança
        ambiguos.forEach((k) => map.delete(k));
        return map;
    }, [todosInsumos]);

    const itemPorId = useMemo(() => {
        const map = new Map();
        (estoque || []).forEach((i) => map.set(i.id, i));
        return map;
    }, [estoque]);

    const maqPorId = useMemo(() => {
        const map = new Map();
        (maquinas || []).forEach((m) => map.set(m.id, m));
        return map;
    }, [maquinas]);

    const idsMaquinasNoFiltro = useMemo(() => {
        if (isProgrammerLocked) return new Set(maquinasDoPerfil.map((m) => m.id));
        if (setorFiltro === 'TUDO' || setorFiltro === 'TODOS') return null;
        return new Set(
            (maquinas || [])
                .filter((m) => (m.setor || m.tipo || 'CNC') === setorFiltro)
                .map((m) => m.id),
        );
    }, [isProgrammerLocked, maquinasDoPerfil, maquinas, setorFiltro]);

    const idsTodosInsumos = useMemo(() => new Set(todosInsumos.map((i) => i.id)), [todosInsumos]);
    const idsInsumosNoSetor = useMemo(() => new Set(insumosDoSetor.map((i) => i.id)), [insumosDoSetor]);

    const ciclosFiltrados = useMemo(() => {
        return (historicoConsumiveis || []).filter((log) => {
            if (!idsMaquinasNoFiltro) return true;
            return !log.maquinaId || idsMaquinasNoFiltro.has(log.maquinaId);
        });
    }, [historicoConsumiveis, idsMaquinasNoFiltro]);

    const movimentacoesInsumos = useMemo(() => {
        return (movimentacoesEstoque || []).filter((m) => {
            if (!m.estoque_item_id || !idsTodosInsumos.has(m.estoque_item_id)) return false;
            if (isProgrammerLocked || setorFiltro === 'TUDO') return true;
            return idsInsumosNoSetor.has(m.estoque_item_id);
        });
    }, [movimentacoesEstoque, idsTodosInsumos, idsInsumosNoSetor, isProgrammerLocked, setorFiltro]);

    // Métricas por item (consumo 30d, rendimento médio em corte, última troca/movimentação)
    const metricasPorItem = useMemo(() => {
        const map = new Map();
        const cutoff = Date.now() - TRINTA_DIAS_MS;

        const ensure = (id) => {
            if (!map.has(id)) {
                map.set(id, {
                    saidas30dQtd: 0,
                    saidas30dCount: 0,
                    horasAcum: 0,
                    ciclosComHoras: 0,
                    ultimaTroca: null,
                    ultimaMov: null,
                });
            }
            return map.get(id);
        };

        (movimentacoesEstoque || []).forEach((mov) => {
            const id = mov.estoque_item_id;
            if (!id || !idsTodosInsumos.has(id)) return;
            const st = ensure(id);
            const ts = mov.created_at ? new Date(mov.created_at).getTime() : NaN;
            if (!st.ultimaMov || (!Number.isNaN(ts) && ts > st.ultimaMov.ts)) {
                st.ultimaMov = { ts: Number.isNaN(ts) ? 0 : ts, mov };
            }
            if (mov.tipo === 'saida' && !Number.isNaN(ts) && ts >= cutoff) {
                const ehAjuste = /ajuste de contagem|ajuste de invent[aá]rio/i.test(mov.motivo || '');
                if (!ehAjuste) {
                    st.saidas30dQtd += Number(mov.quantidade || 0);
                    st.saidas30dCount += 1;
                }
            }
        });

        (historicoConsumiveis || []).forEach((log) => {
            const id = log.estoqueItemId || log.estoque_item_id || idPorNomeNorm.get(normalizarTextoEstoque(log.itemNome || log.item_nome));
            if (!id || !idsTodosInsumos.has(id)) return;
            const st = ensure(id);
            const ts = log.dataInstalacao ? new Date(log.dataInstalacao).getTime() : NaN;
            if (!st.ultimaTroca || (!Number.isNaN(ts) && ts > st.ultimaTroca.ts)) {
                st.ultimaTroca = { ts: Number.isNaN(ts) ? 0 : ts, log };
            }
            const h = Number(log.horasProduzidasSimuladas ?? log.horas_produzidas ?? 0);
            if (log.dataFim && h > 0) {
                st.horasAcum += h;
                st.ciclosComHoras += 1;
            }
        });

        return map;
    }, [movimentacoesEstoque, historicoConsumiveis, idsTodosInsumos, idPorNomeNorm]);

    // KPIs de topo do setor ativo (100% consistentes com a lista e os gráficos)
    const kpis = useMemo(() => {
        const cutoff = Date.now() - TRINTA_DIAS_MS;
        let valorEstoque = 0;
        let temAlgumCusto = false;
        let itensSemCusto = 0;

        insumosDoSetor.forEach((item) => {
            const custo = custoUnitarioEstoque(item);
            if (custo == null) itensSemCusto += 1;
            if (custo != null) {
                temAlgumCusto = true;
                valorEstoque += qtdEstoque(item) * custo;
            }
        });

        // Mesma fonte do gráfico "Trocas por máquina" e da lista "Ciclos de troca"
        let trocas30d = 0;
        let maquinasComTroca = new Set();
        ciclosFiltrados.forEach((log) => {
            const ts = log.dataInstalacao ? new Date(log.dataInstalacao).getTime() : NaN;
            if (Number.isNaN(ts) || ts < cutoff) return;
            trocas30d += 1;
            if (log.maquinaId) maquinasComTroca.add(log.maquinaId);
        });

        return {
            totalItens: insumosDoSetor.length,
            itensOk: Math.max(0, insumosDoSetor.length - totalPrecisaPedir),
            temAlgumCusto,
            itensSemCusto,
            valorEstoque,
            trocas30d,
            qtdMaquinasComTroca: maquinasComTroca.size,
        };
    }, [insumosDoSetor, totalPrecisaPedir, ciclosFiltrados]);

    const setorParaGraficos = isProgrammerLocked
        ? effectiveSector
        : (setorFiltro === 'TUDO' || setorFiltro === 'TODOS' ? 'TODOS' : setorFiltro);

    const itemObjDeletar = useMemo(
        () => (itemParaDeletar ? todosInsumos.find((i) => i.id === itemParaDeletar) || null : null),
        [itemParaDeletar, todosInsumos],
    );
    const itemNomeDeletar = itemObjDeletar?.nome || '';
    const itemSaldoDeletar = useMemo(() => {
        if (!itemObjDeletar) return '';
        const saldo = qtdEstoque(itemObjDeletar);
        if (saldo <= 0) return '';
        const un = unidadeEstoque(itemObjDeletar);
        return `${formatarQtdEstoque(saldo, un)} ${formatarUnidadeEstoque(un, saldo)}`;
    }, [itemObjDeletar]);

    const inputCls = 'w-full px-3 py-2 border border-[#262A33] rounded-lg focus:outline-none focus:border-[#D97D3D] text-[#E7E9ED] text-sm font-medium bg-[#111318] placeholder-[#565B68] transition-colors';
    const labelCls = 'block text-xs font-semibold uppercase tracking-wider text-[#7B808F] mb-1.5';

    return (
        <div className="flex flex-col gap-4 pb-10">
            {/* 1. Cabeçalho padrão MES */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[#262A33] pb-3">
                <div>
                    <h1 className="font-['Space_Grotesk'] text-lg font-semibold text-[#E7E9ED]">Insumos</h1>
                    <p className="text-xs text-[#7B808F] mt-1">
                        Controle de saldo por setor, rendimento real em horas de corte e auditoria de trocas e movimentações.
                    </p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <button
                        type="button"
                        onClick={() => abrirModalTroca()}
                        className={isAdmin
                            ? 'inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[7px] border border-[#333844] bg-[#181B22] hover:bg-[#1F232B] text-[#E7E9ED] text-xs font-semibold cursor-pointer transition-colors'
                            : 'inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[7px] bg-[#D97D3D] hover:bg-[#c46d32] text-[#111318] text-xs font-semibold cursor-pointer transition-colors'}
                    >
                        <RefreshCw className={`w-3.5 h-3.5 ${isAdmin ? 'text-[#D97D3D]' : ''}`} /> Registrar troca
                    </button>
                    {isAdmin && (
                        <button
                            type="button"
                            onClick={abrirModalNovo}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[7px] bg-[#D97D3D] hover:bg-[#c46d32] text-[#111318] text-xs font-semibold cursor-pointer transition-colors"
                        >
                            <Plus className="w-4 h-4" /> Novo insumo
                        </button>
                    )}
                </div>
            </div>

            {erro && (
                <div className="bg-[rgba(200,85,88,0.1)] border border-[#C85558]/30 text-[#C85558] text-xs font-semibold rounded-[8px] px-3.5 py-2.5">
                    {erro}
                </div>
            )}

            {/* 2. Filtro de Setor */}
            <div className="flex flex-wrap items-center justify-between gap-2">
                {isProgrammerLocked ? (
                    <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[7px] border border-[#262A33] bg-[#181B22] text-xs font-medium text-[#E7E9ED]">
                        <Lock className="w-3.5 h-3.5 text-[#D97D3D] shrink-0" />
                        <span>Setor: <strong>{labelSetorCompleto(effectiveSector)}</strong></span>
                    </div>
                ) : (
                    <div className="flex flex-wrap gap-1.5">
                        <button
                            type="button"
                            onClick={() => setSetorFiltro('TUDO')}
                            className={`px-2.5 py-1.5 rounded-[6px] text-xs font-medium border cursor-pointer transition-colors inline-flex items-center gap-1.5 ${
                                setorFiltro === 'TUDO'
                                    ? 'border-[#D97D3D] text-[#D97D3D] bg-[rgba(217,125,61,0.12)] font-semibold'
                                    : 'border-[#262A33] text-[#7B808F] bg-[#181B22] hover:text-[#E7E9ED]'
                            }`}
                        >
                            <span>Todos</span>
                            <span className="text-[10px] font-mono opacity-80">{contagemPorSetor.TUDO || 0}</span>
                        </button>
                        {setoresPills.map((s) => {
                            const ativo = setorFiltro === s.id;
                            return (
                                <button
                                    key={s.id}
                                    type="button"
                                    onClick={() => setSetorFiltro(s.id)}
                                    className={`px-2.5 py-1.5 rounded-[6px] text-xs font-medium border cursor-pointer transition-colors inline-flex items-center gap-1.5 ${
                                        ativo
                                            ? 'border-[#D97D3D] text-[#D97D3D] bg-[rgba(217,125,61,0.12)] font-semibold'
                                            : 'border-[#262A33] text-[#7B808F] bg-[#181B22] hover:text-[#E7E9ED]'
                                    }`}
                                >
                                    <span>{s.curto}</span>
                                    <span className="text-[10px] font-mono opacity-80">{contagemPorSetor[s.id] || 0}</span>
                                </button>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* 3. Faixa densa de KPIs (apenas números objetivos e consistentes com a tela) */}
            <div className="kpi-strip">
                <div className="kpi-cell">
                    <div className="kpi-label">
                        <Package className="w-3 h-3" /> Insumos cadastrados
                    </div>
                    <div className="kpi-value">{kpis.totalItens}</div>
                    <div className="kpi-sub">
                        {kpis.itensOk} com saldo acima do mínimo
                    </div>
                </div>

                <button
                    type="button"
                    onClick={() => setSomenteBaixo((prev) => !prev)}
                    className={`kpi-cell text-left cursor-pointer transition-colors hover:bg-[#1F232B]/50 ${
                        somenteBaixo ? 'bg-[rgba(200,85,88,0.08)]' : ''
                    }`}
                    title="Clique para filtrar somente itens abaixo do mínimo"
                >
                    <div className="kpi-label">
                        <AlertTriangle className="w-3 h-3" /> Abaixo do mínimo
                    </div>
                    <div className={`kpi-value ${totalPrecisaPedir > 0 ? 'alert' : 'ok'}`}>
                        {totalPrecisaPedir}
                    </div>
                    <div className="kpi-sub">
                        {somenteBaixo
                            ? 'Filtro ativo · clique para mostrar todos'
                            : totalPrecisaPedir > 0
                                ? 'Clique para listar itens a comprar'
                                : 'Nenhum insumo precisando de compra'}
                    </div>
                </button>

                <div className="kpi-cell">
                    <div className="kpi-label">
                        <RefreshCw className="w-3 h-3" /> Trocas nas máquinas (30d)
                    </div>
                    <div className="kpi-value">{kpis.trocas30d}</div>
                    <div className="kpi-sub">
                        {kpis.trocas30d > 0
                            ? `Em ${kpis.qtdMaquinasComTroca} máquina(s) nos últimos 30 dias`
                            : 'Nenhuma troca registrada nos últimos 30 dias'}
                    </div>
                </div>

                {isAdmin && kpis.temAlgumCusto && (
                    <div className="kpi-cell">
                        <div className="kpi-label">
                            <DollarSign className="w-3 h-3" /> Valor em estoque
                        </div>
                        <div className="kpi-value">{formatarMoedaBRL(kpis.valorEstoque)}</div>
                        <div className="kpi-sub">
                            Soma de saldo × custo unitário informado
                            {kpis.itensSemCusto > 0 ? ` · ${kpis.itensSemCusto} item(ns) sem custo não entram` : ''}
                        </div>
                    </div>
                )}
            </div>

            {/* 4. Catálogo / Saldos de Insumos com contexto operacional */}
            <section className="border border-[#262A33] rounded-[10px] bg-[#181B22] overflow-hidden">
                <div className="px-4 py-3 border-b border-[#262A33] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                        <h2 className="text-xs font-semibold uppercase tracking-wider text-[#9DA2AE]">
                            Saldos & Consumo ({insumosFiltrados.length})
                        </h2>
                    </div>
                    <div className="relative w-full sm:w-72">
                        <Search className="w-3.5 h-3.5 text-[#565B68] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                            type="search"
                            value={busca}
                            onChange={(e) => setBusca(e.target.value)}
                            placeholder="Buscar insumo ou especificação..."
                            className="w-full pl-8 pr-3 py-1.5 bg-[#111318] border border-[#262A33] rounded-[7px] text-xs text-[#E7E9ED] placeholder-[#565B68] focus:outline-none focus:border-[#D97D3D]"
                        />
                    </div>
                </div>

                {insumosFiltrados.length === 0 ? (
                    <div className="py-12 px-4 text-center space-y-2.5">
                        <Package className="w-8 h-8 text-[#565B68] mx-auto" />
                        <p className="text-sm font-medium text-[#7B808F]">
                            {somenteBaixo
                                ? 'Nenhum insumo abaixo do mínimo neste filtro.'
                                : 'Nenhum insumo cadastrado neste filtro.'}
                        </p>
                        {!somenteBaixo && isAdmin && (
                            <button
                                type="button"
                                onClick={abrirModalNovo}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[7px] bg-[#D97D3D] hover:bg-[#c46d32] text-[#111318] text-xs font-semibold cursor-pointer"
                            >
                                <Plus className="w-4 h-4" /> Cadastrar primeiro insumo
                            </button>
                        )}
                    </div>
                ) : (
                    <div className="divide-y divide-[#262A33]">
                        {insumosFiltrados.map((item) => {
                            const baixo = precisaPedirEstoque(item);
                            const un = unidadeEstoque(item);
                            const saldo = qtdEstoque(item);
                            const min = alertaEstoque(item);
                            const custo = custoUnitarioEstoque(item);
                            const equivTexto = equivalenteEmbalagemTexto(item);
                            const met = metricasPorItem.get(item.id);
                            const mediaItemH = met && met.ciclosComHoras > 0 ? met.horasAcum / met.ciclosComHoras : null;
                            const ultTroca = met?.ultimaTroca?.log || null;
                            const ultMaq = ultTroca?.maquinaId ? maqPorId.get(ultTroca.maquinaId)?.nome : null;

                            return (
                                <div
                                    key={item.id}
                                    className={`px-4 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-[#1F232B]/40 transition-colors ${
                                        baixo ? 'border-l-2 border-l-[#C85558]' : ''
                                    }`}
                                >
                                    <div className="min-w-0 flex-1 space-y-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="font-semibold text-sm text-[#E7E9ED]">{item.nome}</span>
                                            <span className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded-[5px] border shrink-0 ${badgeSetorCls(item.setor)}`}>
                                                {labelSetorEstoque(item.setor)}
                                            </span>
                                            {item.especificacao && (
                                                <span className="text-[11px] px-2 py-0.5 rounded-[5px] bg-[#111318] border border-[#262A33] text-[#9DA2AE]">
                                                    {item.especificacao}
                                                </span>
                                            )}
                                            {baixo ? (
                                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase px-2 py-0.5 rounded-[5px] border border-[#C85558]/40 bg-[rgba(200,85,88,0.1)] text-[#C85558]">
                                                    <AlertTriangle className="w-3 h-3" /> Precisa pedir
                                                </span>
                                            ) : (
                                                <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#4A9D74]">
                                                    <CheckCircle2 className="w-3 h-3" /> OK
                                                </span>
                                            )}
                                        </div>

                                        {/* Linha de inteligência operacional do item */}
                                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#7B808F]">
                                            <span>
                                                Mínimo: <strong className="text-[#9DA2AE] font-mono">{formatarQtdEstoque(min, un)} {formatarUnidadeEstoque(un, min)}</strong>
                                            </span>
                                            {met && met.saidas30dCount > 0 && (
                                                <span>
                                                    · Consumo 30d:{' '}
                                                    <strong className="text-[#E7E9ED] font-mono">
                                                        {formatarQtdEstoque(met.saidas30dQtd, un)} {formatarUnidadeEstoque(un, met.saidas30dQtd)}
                                                    </strong>
                                                </span>
                                            )}
                                            {mediaItemH != null && (
                                                <span>
                                                    · Rendimento:{' '}
                                                    <strong className="text-[#D97D3D] font-mono">
                                                        ~{formatarHoras(mediaItemH)} corte/troca
                                                    </strong>
                                                </span>
                                            )}
                                            {ultTroca && (
                                                <span>
                                                    · Última troca: {String(formatarDataBR(ultTroca.dataInstalacao)).split(',')[0]}
                                                    {ultMaq ? ` (${ultMaq})` : ''}
                                                </span>
                                            )}
                                            {isAdmin && custo != null && (
                                                <span>
                                                    · {formatarMoedaBRL(custo)}/{un}
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    <div className="flex items-center justify-between lg:justify-end gap-4 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-[#262A33]">
                                        <div className="lg:text-right min-w-[96px]">
                                            <div className="flex items-baseline gap-1.5 lg:justify-end">
                                                <span className={`text-xl font-bold tabular-nums font-mono ${baixo ? 'text-[#C85558]' : 'text-[#E7E9ED]'}`}>
                                                    {formatarQtdEstoque(saldo, un)}
                                                </span>
                                                <span className="text-xs font-medium text-[#7B808F]">{formatarUnidadeEstoque(un, saldo)}</span>
                                            </div>
                                            {equivTexto ? (
                                                <p className="text-[10.5px] font-mono text-[#7B808F]">≈ {equivTexto} total</p>
                                            ) : (isAdmin && custo != null && saldo > 0 ? (
                                                <p className="text-[10.5px] font-mono text-[#7B808F]">{formatarMoedaBRL(saldo * custo)}</p>
                                            ) : null)}
                                        </div>

                                        <div className="flex items-center gap-1.5">
                                            {isAdmin ? (
                                                <>
                                                    <button
                                                        type="button"
                                                        onClick={() => setMovimentacao({ item, tipo: 'entrada' })}
                                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[7px] border border-[#4A9D74]/40 bg-[rgba(74,157,116,0.08)] hover:bg-[rgba(74,157,116,0.16)] text-[#4A9D74] text-xs font-semibold transition-colors cursor-pointer"
                                                        title="Dar entrada (compra, reposição)"
                                                    >
                                                        <ArrowDownCircle className="w-3.5 h-3.5" />
                                                        <span>Entrada</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setMovimentacao({ item, tipo: 'ajuste' })}
                                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[7px] border border-[#333844] bg-[#111318] hover:border-[#D97D3D] text-[#9DA2AE] hover:text-[#E7E9ED] text-xs font-medium transition-colors cursor-pointer"
                                                        title="Saída manual ou ajustar contagem física"
                                                    >
                                                        <SlidersHorizontal className="w-3.5 h-3.5" />
                                                        <span className="hidden sm:inline">Ajustar</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setItemParaEditar(item)}
                                                        className="bg-[#111318] hover:bg-[#1F232B] text-[#7B808F] hover:text-[#D97D3D] p-2 rounded-[7px] border border-[#333844] transition-colors cursor-pointer"
                                                        title="Editar nome, embalagem, custo ou mínimo"
                                                    >
                                                        <Pencil className="w-3.5 h-3.5" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setItemParaDeletar(item.id)}
                                                        className="bg-[#111318] hover:bg-[rgba(200,85,88,0.1)] text-[#C85558]/70 hover:text-[#C85558] p-2 rounded-[7px] border border-[#262A33] hover:border-[#C85558]/40 transition-colors cursor-pointer"
                                                        title="Excluir insumo"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                </>
                                            ) : (
                                                <button
                                                    type="button"
                                                    disabled={saldo <= 0}
                                                    onClick={() => abrirModalTroca('', item.id)}
                                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[7px] border border-[#333844] bg-[#111318] hover:border-[#D97D3D] text-xs font-semibold text-[#E7E9ED] disabled:opacity-40 cursor-pointer transition-colors"
                                                    title="Registrar troca deste insumo na máquina"
                                                >
                                                    <RefreshCw className="w-3.5 h-3.5 text-[#D97D3D]" />
                                                    <span>Trocar</span>
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </section>

            {/* 5. Gráficos analíticos de Insumos (visíveis na própria página) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <InsumosLifeChart setorFilter={setorParaGraficos} compact />
                <MachineConsumptionChart periodo="30d" setorFilter={setorParaGraficos} compact />
            </div>

            {/* 6. Histórico operacional aberto: Ciclos de troca & Livro de Auditoria */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Ciclos nas máquinas */}
                <section className="border border-[#262A33] rounded-[10px] bg-[#181B22] overflow-hidden flex flex-col">
                    <div className="px-4 py-3 border-b border-[#262A33] flex items-center justify-between gap-2">
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-[#9DA2AE] flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-[#D97D3D]" />
                            Ciclos de troca nas máquinas ({ciclosFiltrados.length})
                        </h3>
                        <span className="text-[11px] text-[#7B808F]">Duração real em corte</span>
                    </div>
                    <div className="p-3.5 space-y-2 max-h-[380px] overflow-y-auto custom-scrollbar">
                        {ciclosFiltrados.length === 0 ? (
                            <p className="text-xs text-[#565B68] border border-dashed border-[#333844] rounded-[8px] py-8 text-center">
                                Nenhuma troca registrada nas máquinas neste filtro.
                            </p>
                        ) : (
                            ciclosFiltrados.slice(0, 25).map((log) => {
                                const isEmUso = !log.dataFim;
                                const horasReais = Number(log.horasProduzidasSimuladas ?? log.horas_produzidas ?? 0);
                                const maq = maqPorId.get(log.maquinaId);
                                const itemVinculado = log.estoqueItemId ? itemPorId.get(log.estoqueItemId) : null;
                                const nomeExibido = itemVinculado?.nome || log.itemNome;
                                const unCiclo = unidadeEstoque(itemVinculado);
                                const qtdCiclo = Number(log.quantidade || 1);

                                return (
                                    <div
                                        key={log.id}
                                        className={`p-3 border rounded-[8px] ${
                                            isEmUso
                                                ? 'bg-[#111318] border-[#4A9D74]/30'
                                                : 'bg-[#111318] border-[#262A33]'
                                        }`}
                                    >
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <p className="text-xs font-semibold text-[#E7E9ED] truncate">
                                                    {nomeExibido}
                                                    {qtdCiclo !== 1 && (
                                                        <span className="text-[#9DA2AE] font-mono font-normal">
                                                            {' '}({formatarQtdEstoque(qtdCiclo, unCiclo)} {formatarUnidadeEstoque(unCiclo, qtdCiclo)})
                                                        </span>
                                                    )}
                                                </p>
                                                <p className="text-[11px] text-[#7B808F] mt-0.5">
                                                    <strong className="text-[#9DA2AE] font-medium">
                                                        {maq ? maq.nome : (log.maquinaNome || 'Máquina')}
                                                    </strong>
                                                    {log.operadorNome && ` · ${log.operadorNome}`}
                                                </p>
                                            </div>
                                            {isEmUso ? (
                                                <span className="bg-[rgba(74,157,116,0.12)] text-[#4A9D74] border border-[#4A9D74]/30 text-[10px] font-semibold px-2 py-0.5 rounded uppercase shrink-0">
                                                    Ciclo aberto
                                                </span>
                                            ) : (
                                                <span className="text-xs font-mono font-semibold text-[#D97D3D] shrink-0">
                                                    {horasReais > 0 ? `${formatarHoras(horasReais)} corte` : '0h corte'}
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-[11px] text-[#565B68] mt-1.5">
                                            Início: {formatarDataBR(log.dataInstalacao)}
                                            {log.dataFim && ` → Fim: ${formatarDataBR(log.dataFim)}`}
                                        </p>
                                        {log.observacao && (
                                            <p className="text-[11px] text-[#7B808F] mt-1 italic">{log.observacao}</p>
                                        )}
                                    </div>
                                );
                            })
                        )}
                    </div>
                </section>

                {/* Livro de Movimentações / Auditoria */}
                <section className="border border-[#262A33] rounded-[10px] bg-[#181B22] overflow-hidden flex flex-col">
                    <div className="px-4 py-3 border-b border-[#262A33] flex items-center justify-between gap-2">
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-[#9DA2AE] flex items-center gap-1.5">
                            <History className="w-3.5 h-3.5 text-[#9DA2AE]" />
                            Auditoria de entradas e saídas ({movimentacoesInsumos.length})
                        </h3>
                        <span className="text-[11px] text-[#7B808F]">Quem, o quê e quando</span>
                    </div>
                    <div className="p-3.5 space-y-2 max-h-[380px] overflow-y-auto custom-scrollbar">
                        {movimentacoesInsumos.length === 0 ? (
                            <p className="text-xs text-[#565B68] border border-dashed border-[#333844] rounded-[8px] py-8 text-center">
                                Nenhuma movimentação registrada neste filtro.
                            </p>
                        ) : (
                            movimentacoesInsumos.slice(0, 30).map((mov) => {
                                const entrada = mov.tipo === 'entrada';
                                const itemVinc = itemPorId.get(mov.estoque_item_id);
                                const un = unidadeEstoque(itemVinc);
                                const nomeAtual = itemVinc?.nome || mov.item_nome;

                                return (
                                    <div key={mov.id} className="flex items-start gap-2.5 p-3 bg-[#111318] border border-[#262A33] rounded-[8px]">
                                        {entrada
                                            ? <ArrowDownCircle className="w-4 h-4 text-kanban-green shrink-0 mt-0.5" />
                                            : <ArrowUpCircle className="w-4 h-4 text-[#C85558] shrink-0 mt-0.5" />}
                                        <div className="min-w-0 flex-1">
                                            <p className="text-xs font-semibold text-[#E7E9ED]">
                                                <span className={entrada ? 'text-kanban-green font-mono' : 'text-[#C85558] font-mono'}>
                                                    {entrada ? '+' : '−'}{formatarQtdEstoque(mov.quantidade, un)} {formatarUnidadeEstoque(un, mov.quantidade)}
                                                </span>
                                                {' · '}{nomeAtual}
                                                {mov.quantidade_resultante != null && (
                                                    <span className="text-[#565B68] font-normal">
                                                        {' '}· saldo {formatarQtdEstoque(mov.quantidade_resultante, un)} {formatarUnidadeEstoque(un, mov.quantidade_resultante)}
                                                    </span>
                                                )}
                                            </p>
                                            <p className="text-[11px] text-[#7B808F] mt-0.5">
                                                {mov.motivo}
                                                {mov.operador_nome && <> · <strong className="text-[#9DA2AE] font-medium">{mov.operador_nome}</strong></>}
                                                <span className="text-[#565B68]">
                                                    {' '}· {formatarDataBR(mov.created_at)}
                                                </span>
                                            </p>
                                            {mov.observacao && (
                                                <p className="text-[11px] text-[#565B68] mt-0.5 italic">{mov.observacao}</p>
                                            )}
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </section>
            </div>

            {/* Modal: Novo Insumo */}
            <Modal
                isOpen={modalNovoAberto}
                onClose={() => setModalNovoAberto(false)}
                title="Novo Insumo"
                maxWidth="max-w-lg"
                noScroll
            >
                <form onSubmit={handleAddItem} className="space-y-4">
                    <p className="text-xs text-[#7B808F]">
                        Cadastre consumíveis do setor (fio, resina, filtro, óleo, graxa). Fresas, brocas e insertos ficam em Ferramental.
                    </p>

                    <div>
                        <label className={labelCls}>Setor do Insumo *</label>
                        {isProgrammerLocked ? (
                            <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-[#262A33] bg-[#111318] text-sm font-semibold text-[#E7E9ED]">
                                <Lock className="w-3.5 h-3.5 text-[#D97D3D] shrink-0" />
                                <span>{labelSetorCompleto(effectiveSector)}</span>
                            </div>
                        ) : (
                            <AppSelect
                                value={novoSetor}
                                onChange={(e) => {
                                    const s = e.target.value;
                                    setNovoSetor(s);
                                    setNovaUnidade(unidadeSugeridaInsumo(s));
                                }}
                                sheetTitle="Setor do insumo"
                                className={inputCls}
                            >
                                {setoresDisponiveis.map((s) => (
                                    <option key={s.id} value={s.id}>{s.label}</option>
                                ))}
                            </AppSelect>
                        )}
                    </div>

                    <div>
                        <label className={labelCls}>Nome do Insumo *</label>
                        <input
                            type="text"
                            value={novoNome}
                            onChange={(e) => setNovoNome(e.target.value)}
                            className={inputCls}
                            placeholder={placeholderInsumoPorSetor(setorNovoEfetivo)}
                            autoFocus
                            required
                        />

                        {insumoDuplicadoExato && (
                            <div className="mt-2 p-2.5 rounded-lg bg-[rgba(200,85,88,0.1)] border border-[#C85558]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                <div className="text-xs text-[#C85558] min-w-0">
                                    <strong>{insumoDuplicadoExato.nome}</strong> já existe neste setor (saldo:{' '}
                                    <span className="font-mono font-semibold">
                                        {formatarQtdEstoque(qtdEstoque(insumoDuplicadoExato), unidadeEstoque(insumoDuplicadoExato))} {formatarUnidadeEstoque(unidadeEstoque(insumoDuplicadoExato), qtdEstoque(insumoDuplicadoExato))}
                                    </span>).
                                </div>
                                <button
                                    type="button"
                                    onClick={() => abrirEntradaItemExistente(insumoDuplicadoExato)}
                                    className="px-2.5 py-1.5 rounded-[6px] bg-[#D97D3D] hover:bg-[#c46d32] text-[#111318] text-[11px] font-semibold shrink-0 cursor-pointer"
                                >
                                    Dar entrada nele
                                </button>
                            </div>
                        )}

                        {!insumoDuplicadoExato && insumosParecidos.length > 0 && (
                            <div className="mt-2 p-2.5 rounded-lg bg-[rgba(201,154,74,0.1)] border border-[#C99A4A]/35 space-y-2">
                                <p className="text-[11px] font-semibold text-[#C99A4A] flex items-center gap-1.5">
                                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                    <span>Já existe item parecido cadastrado — é algum destes?</span>
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                    {insumosParecidos.map((sim) => {
                                        const un = unidadeEstoque(sim);
                                        return (
                                            <button
                                                key={sim.id}
                                                type="button"
                                                onClick={() => abrirEntradaItemExistente(sim)}
                                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] border border-[#C99A4A]/45 bg-[#111318] hover:border-[#D97D3D] text-[11px] text-[#E7E9ED] cursor-pointer transition-colors"
                                                title="Abrir entrada neste item já cadastrado"
                                            >
                                                <span className="font-semibold">{sim.nome}</span>
                                                <span className="text-[#7B808F]">· {labelSetorEstoque(sim.setor)}</span>
                                                <span className="font-mono text-[#D97D3D]">
                                                    ({formatarQtdEstoque(qtdEstoque(sim), un)} {formatarUnidadeEstoque(un, qtdEstoque(sim))})
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                                <p className="text-[10.5px] text-[#7B808F]">
                                    Clique acima para somar ao item já cadastrado (evitando duplicar com outra unidade), ou continue se for outro item.
                                </p>
                            </div>
                        )}
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                        <div>
                            <label className={labelCls}>Qtd. Atual *</label>
                            <input
                                type="number"
                                step={stepUnidadeEstoque(novaUnidade)}
                                value={novaQtd}
                                onChange={(e) => setNovaQtd(e.target.value)}
                                className={inputCls}
                                min="0"
                                placeholder="0"
                                required
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Alerta Mín. *</label>
                            <input
                                type="number"
                                step={stepUnidadeEstoque(novaUnidade)}
                                value={novoAlerta}
                                onChange={(e) => setNovoAlerta(e.target.value)}
                                className={inputCls}
                                min="0"
                                placeholder="Ex: 2"
                                required
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Unidade</label>
                            <AppSelect
                                value={novaUnidade}
                                onChange={(e) => setNovaUnidade(e.target.value)}
                                sheetTitle="Unidade"
                                className={inputCls}
                            >
                                {UNIDADES_ESTOQUE.map((u) => (
                                    <option key={u.id} value={u.id}>{u.label}</option>
                                ))}
                            </AppSelect>
                        </div>
                    </div>
                    <p className="text-[11px] text-[#7B808F] -mt-2">
                        Avisa para comprar quando o saldo atingir ou ficar abaixo do alerta mínimo (use 0 para não alertar).
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className={labelCls}>Embalagem / Especif. (opcional)</label>
                            <input
                                type="text"
                                value={novaEspecificacao}
                                onChange={(e) => setNovaEspecificacao(e.target.value)}
                                placeholder={placeholderEspecificacaoInsumo(setorNovoEfetivo, novaUnidade)}
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Custo unitário R$ (opcional)</label>
                            <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={novoCusto}
                                onChange={(e) => setNovoCusto(e.target.value)}
                                placeholder={`Valor por ${novaUnidade}`}
                                className={inputCls}
                            />
                        </div>
                    </div>

                    {erroModalNovo && (
                        <p className="text-xs text-[#C85558] bg-[rgba(200,85,88,0.1)] border border-[#C85558]/30 rounded-lg px-3 py-2 font-semibold">
                            {erroModalNovo}
                        </p>
                    )}

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setModalNovoAberto(false)}
                            className="px-4 py-2 text-xs font-semibold text-[#7B808F] hover:text-[#E7E9ED] border border-[#333844] rounded-[7px] cursor-pointer"
                        >
                            Cancelar
                        </button>
                        <button
                            type="submit"
                            disabled={salvandoNovo || !novoNome.trim() || !!insumoDuplicadoExato}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[7px] bg-[#D97D3D] hover:bg-[#c46d32] text-[#111318] text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                            <Plus className="w-4 h-4" />
                            <span>{salvandoNovo ? 'Salvando...' : 'Salvar insumo'}</span>
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Modal: Registrar Troca de Insumo na Máquina */}
            <Modal
                isOpen={modalTrocaAberto}
                onClose={() => setModalTrocaAberto(false)}
                title="Registrar Troca na Máquina"
                maxWidth="max-w-lg"
                noScroll
            >
                <form onSubmit={handleRegistrarTroca} className="space-y-4">
                    <p className="text-xs text-[#7B808F]">
                        Use para trocas feitas fora de uma O.S. (máquina parada ou entre peças). Encerra o ciclo anterior com as horas cortadas e baixa do saldo.
                    </p>

                    <div>
                        <label className={labelCls}>Máquina *</label>
                        <AppSelect
                            value={trocaMaquina}
                            onChange={(e) => handleSelecionarMaquinaTroca(e.target.value)}
                            sheetTitle="Máquina"
                            className={inputCls}
                            required
                        >
                            <option value="" disabled>Selecione a máquina...</option>
                            {maquinasDoPerfil.map((m) => (
                                <option key={m.id} value={m.id}>
                                    {m.nome} · {labelSetorEstoque(m.setor || m.tipo || 'CNC')}
                                </option>
                            ))}
                        </AppSelect>
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                        <div className="col-span-2">
                            <label className={labelCls}>Insumo Instalado *</label>
                            <AppSelect
                                value={trocaInsumo}
                                onChange={(e) => setTrocaInsumo(e.target.value)}
                                sheetTitle="Insumo instalado"
                                className={inputCls}
                                disabled={!trocaMaquina}
                                required
                            >
                                <option value="" disabled>
                                    {!trocaMaquina
                                        ? 'Escolha a máquina primeiro...'
                                        : insumosCompativeisTroca.length
                                            ? 'Selecione o insumo...'
                                            : 'Nenhum insumo cadastrado para este setor'}
                                </option>
                                {insumosCompativeisTroca.map((i) => {
                                    const saldo = qtdEstoque(i);
                                    const un = unidadeEstoque(i);
                                    return (
                                        <option key={i.id} value={i.id} disabled={saldo <= 0}>
                                            {i.nome} ({formatarQtdEstoque(saldo, un)} {formatarUnidadeEstoque(un, saldo)}){saldo <= 0 ? ' — sem saldo' : ''}
                                        </option>
                                    );
                                })}
                            </AppSelect>
                        </div>

                        <div>
                            <label className={labelCls}>
                                Qtd. {insumoTrocaObj ? `(${unTroca})` : ''}
                            </label>
                            <input
                                type="number"
                                min={insumoTrocaObj && unidadePermiteDecimal(unTroca) ? '0.001' : '1'}
                                step={stepUnidadeEstoque(unTroca)}
                                value={trocaQtd}
                                onChange={(e) => {
                                    setTrocaQtd(e.target.value);
                                    setErroModalTroca('');
                                }}
                                className={`${inputCls} ${trocaSaldoInsuficiente ? 'border-[#C85558]' : ''}`}
                                required
                            />
                        </div>
                    </div>

                    {insumoTrocaObj && (
                        <div className={`text-xs px-3 py-2 rounded-lg border ${
                            trocaSaldoInsuficiente
                                ? 'bg-[rgba(200,85,88,0.1)] border-[#C85558]/40 text-[#C85558] font-semibold'
                                : 'bg-[#111318] border-[#262A33] text-[#7B808F]'
                        }`}>
                            {trocaSaldoInsuficiente ? (
                                <>Saldo insuficiente — disponível: {formatarQtdEstoque(saldoTrocaAtual, unTroca)} {formatarUnidadeEstoque(unTroca, saldoTrocaAtual)}.</>
                            ) : (
                                <>
                                    Saldo após a troca:{' '}
                                    <span className="font-mono">{formatarQtdEstoque(saldoTrocaAtual, unTroca)}</span>
                                    {' → '}
                                    <strong className="font-mono text-[#E7E9ED]">
                                        {formatarQtdEstoque(trocaSaldoFinal, unTroca)} {formatarUnidadeEstoque(unTroca, trocaSaldoFinal)}
                                    </strong>
                                </>
                            )}
                        </div>
                    )}

                    <div>
                        <label className={labelCls}>Operador Responsável *</label>
                        <AppSelect
                            value={trocaOperador}
                            onChange={(e) => setTrocaOperador(e.target.value)}
                            sheetTitle="Operador responsável"
                            className={inputCls}
                            required
                        >
                            <option value="" disabled>Quem realizou a troca...</option>
                            {operadoresTroca.map((o) => <option key={o.id} value={o.nome}>{o.nome}</option>)}
                        </AppSelect>
                    </div>

                    <div>
                        <label className={labelCls}>Observação (opcional)</label>
                        <input
                            type="text"
                            value={trocaObs}
                            onChange={(e) => setTrocaObs(e.target.value)}
                            placeholder="Ex: Fim de rolo, filtro saturado, preventiva..."
                            className={inputCls}
                        />
                    </div>

                    {erroModalTroca && (
                        <p className="text-xs text-[#C85558] bg-[rgba(200,85,88,0.1)] border border-[#C85558]/30 rounded-lg px-3 py-2 font-semibold">
                            {erroModalTroca}
                        </p>
                    )}

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setModalTrocaAberto(false)}
                            className="px-4 py-2 text-xs font-semibold text-[#7B808F] hover:text-[#E7E9ED] border border-[#333844] rounded-[7px] cursor-pointer"
                        >
                            Cancelar
                        </button>
                        <button
                            type="submit"
                            disabled={salvandoTroca || !trocaMaquina || !trocaInsumo || !trocaOperador || trocaSaldoInsuficiente || qtdTrocaNum <= 0}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[7px] bg-[#D97D3D] hover:bg-[#c46d32] text-[#111318] text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>{salvandoTroca ? 'Registrando...' : 'Confirmar troca'}</span>
                        </button>
                    </div>
                </form>
            </Modal>

            <ConfirmDeleteEstoqueModal
                isOpen={!!itemParaDeletar}
                onClose={() => setItemParaDeletar(null)}
                onConfirm={() => handleConfirmDelete(itemParaDeletar)}
                itemName={itemNomeDeletar}
                saldoTexto={itemSaldoDeletar}
            />

            <MovimentarEstoqueModal
                isOpen={!!movimentacao}
                onClose={() => setMovimentacao(null)}
                item={movimentacao?.item || null}
                tipoInicial={movimentacao?.tipo || 'entrada'}
            />

            <EditEstoqueModal
                isOpen={!!itemParaEditar}
                onClose={() => setItemParaEditar(null)}
                item={itemParaEditar}
                isProgrammerLocked={isProgrammerLocked}
                lockedSector={effectiveSector}
                setoresOpcoes={setoresDisponiveis}
            />
        </div>
    );
}
