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
        movimentarEstoque,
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

    // Abas e filtros
    const [abaAtiva, setAbaAtiva] = useState('estoque');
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

    // Form Novo Insumo / Nova Entrada unificada
    const [modoNovaEntrada, setModoNovaEntrada] = useState('existente'); // 'existente' | 'novo'
    const [entradaItemId, setEntradaItemId] = useState('');
    const [entradaQtd, setEntradaQtd] = useState('');
    const [entradaMotivo, setEntradaMotivo] = useState('Compra / recebimento');
    const [entradaObs, setEntradaObs] = useState('');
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

    const abrirModalNovo = (modoInicial = null) => {
        const setorInicial = isProgrammerLocked
            ? effectiveSector
            : (setorFiltro !== 'TUDO'
                ? setorFiltro
                : (setoresDisponiveis[0]?.id || 'EDM_FIO'));
        setModoNovaEntrada(modoInicial || (todosInsumos.length > 0 ? 'existente' : 'novo'));
        setEntradaItemId('');
        setEntradaQtd('');
        setEntradaMotivo('Compra / recebimento');
        setEntradaObs('');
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
        setModoNovaEntrada('existente');
        setEntradaItemId(itemExistente.id);
        setEntradaQtd('');
        setErroModalNovo('');
    };

    const entradaItemObj = useMemo(
        () => todosInsumos.find((i) => i.id === entradaItemId) || null,
        [todosInsumos, entradaItemId],
    );

    const handleRegistrarEntradaExistente = async (e) => {
        e.preventDefault();
        if (!entradaItemObj) {
            setErroModalNovo('Selecione um insumo cadastrado.');
            return;
        }
        const un = unidadeEstoque(entradaItemObj);
        const qtd = parseQtdEstoque(entradaQtd, un);
        if (qtd <= 0) {
            setErroModalNovo('Informe uma quantidade maior que zero.');
            return;
        }
        setSalvandoNovo(true);
        setErroModalNovo('');
        try {
            await movimentarEstoque({
                itemId: entradaItemObj.id,
                tipo: 'entrada',
                quantidade: qtd,
                motivo: entradaMotivo,
                observacao: entradaObs.trim() || null,
            });
            setModalNovoAberto(false);
            notificarApp(`Entrada registrada em "${entradaItemObj.nome}".`, 'sucesso');
        } catch (err) {
            setErroModalNovo(err?.message || 'Não foi possível registrar a entrada.');
        }
        setSalvandoNovo(false);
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
        if (itemBloqueioDeletar) {
            setItemParaDeletar(null);
            return;
        }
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

    const itemBloqueioDeletar = useMemo(() => {
        if (!itemObjDeletar) return '';
        const abertos = (historicoConsumiveis || []).filter((log) => {
            if (log.dataFim) return false;
            const idLog = log.estoqueItemId || log.estoque_item_id;
            if (idLog) return idLog === itemObjDeletar.id;
            return normalizarTextoEstoque(log.itemNome || log.item_nome) === normalizarTextoEstoque(itemObjDeletar.nome);
        });
        if (!abertos.length) return '';
        const nomesMaq = [...new Set(abertos.map((l) => maqPorId.get(l.maquinaId)?.nome || l.maquinaNome || 'Máquina'))];
        return `Este insumo está com ciclo aberto em uso em: ${nomesMaq.join(', ')}. Registre a troca para encerrar o ciclo antes de excluir.`;
    }, [itemObjDeletar, historicoConsumiveis, maqPorId]);

    const inputCls = 'w-full px-3 py-2 border border-[#262A33] rounded-lg focus:outline-none focus:border-[#D97D3D] text-[#E7E9ED] text-sm font-medium bg-[#111318] placeholder-[#565B68] transition-colors';
    const labelCls = 'block text-xs font-semibold uppercase tracking-wider text-[#7B808F] mb-1.5';

    return (
        <div className="flex flex-col gap-4 pb-10">
            {/* 1. Cabeçalho limpo com CTA contextual */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[#262A33] pb-3.5">
                <div className="relative pl-3.5">
                    <span
                        aria-hidden="true"
                        className="pointer-events-none absolute left-0 top-0.5 bottom-0.5 w-1 rounded-full bg-gradient-to-b from-[#D97D3D] via-[#D97D3D]/65 to-transparent"
                    />
                    <h1 className="font-['Space_Grotesk'] text-[22px] sm:text-2xl font-bold tracking-tight text-[#E7E9ED] leading-tight">Insumos</h1>
                    <p className="text-xs text-[#7B808F] mt-1">
                        {kpis.totalItens} {kpis.totalItens === 1 ? 'item cadastrado' : 'itens cadastrados'} · {kpis.trocas30d} {kpis.trocas30d === 1 ? 'troca' : 'trocas'} nos últimos 30 dias
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                    {abaAtiva === 'trocas' ? (
                        <button
                            type="button"
                            onClick={() => abrirModalTroca()}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[7px] bg-[#D97D3D] hover:bg-[#c46d32] text-[#111318] text-xs font-semibold cursor-pointer transition-colors"
                            title="Registrar troca com máquina parada (fora de O.S.)"
                        >
                            <RefreshCw className="w-3.5 h-3.5" /> Registrar troca avulsa
                        </button>
                    ) : isAdmin ? (
                        <button
                            type="button"
                            onClick={() => abrirModalNovo()}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[7px] bg-[#D97D3D] hover:bg-[#c46d32] text-[#111318] text-xs font-semibold cursor-pointer transition-colors"
                        >
                            <Plus className="w-4 h-4" /> Nova entrada
                        </button>
                    ) : null}
                </div>
            </div>

            {erro && (
                <div className="bg-[rgba(200,85,88,0.1)] border border-[#C85558]/30 text-[#C85558] text-xs font-semibold rounded-[8px] px-3.5 py-2.5">
                    {erro}
                </div>
            )}

            {/* 2. KPIs compactos (mesma grade 4 colunas de Ferramental — sem salto visual) */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                <button
                    type="button"
                    onClick={() => { setAbaAtiva('estoque'); setSomenteBaixo(false); }}
                    className="text-left rounded-[10px] border border-[#262A33] bg-[#181B22] hover:border-[#333844] px-3.5 py-3 cursor-pointer transition-colors"
                >
                    <div className="text-[10px] uppercase tracking-wider text-[#7B808F] font-semibold">
                        Itens cadastrados
                    </div>
                    <div className="mt-1 text-xl font-mono font-semibold text-[#E7E9ED]">{kpis.totalItens}</div>
                    <div className="text-[10.5px] text-[#565B68] mt-0.5">
                        {kpis.itensOk} acima do mínimo
                    </div>
                </button>

                <button
                    type="button"
                    onClick={() => { setAbaAtiva('estoque'); setSomenteBaixo((prev) => !prev); }}
                    className={`text-left rounded-[10px] border px-3.5 py-3 cursor-pointer transition-colors ${
                        somenteBaixo
                            ? 'border-[#C85558] bg-[rgba(200,85,88,0.12)]'
                            : totalPrecisaPedir > 0
                                ? 'border-[#C85558]/40 bg-[rgba(200,85,88,0.06)] hover:border-[#C85558]'
                                : 'border-[#262A33] bg-[#181B22] hover:border-[#333844]'
                    }`}
                    title="Clique para filtrar itens abaixo do mínimo"
                >
                    <div className="text-[10px] uppercase tracking-wider text-[#7B808F] font-semibold">
                        Abaixo do mínimo
                    </div>
                    <div className={`mt-1 text-xl font-mono font-semibold ${totalPrecisaPedir > 0 ? 'text-[#C85558]' : 'text-[#4A9D74]'}`}>
                        {totalPrecisaPedir}
                    </div>
                    <div className="text-[10.5px] text-[#565B68] mt-0.5">
                        {somenteBaixo
                            ? 'Filtro ativo · clique para limpar'
                            : totalPrecisaPedir > 0
                                ? 'Clique para listar itens a comprar'
                                : 'Nenhum insumo precisando de compra'}
                    </div>
                </button>

                <button
                    type="button"
                    onClick={() => setAbaAtiva('trocas')}
                    className={`text-left rounded-[10px] border px-3.5 py-3 cursor-pointer transition-colors ${
                        abaAtiva === 'trocas'
                            ? 'border-[#D97D3D]/50 bg-[rgba(217,125,61,0.06)]'
                            : 'border-[#262A33] bg-[#181B22] hover:border-[#333844]'
                    }`}
                >
                    <div className="text-[10px] uppercase tracking-wider text-[#7B808F] font-semibold">
                        Trocas nas máquinas (30d)
                    </div>
                    <div className="mt-1 text-xl font-mono font-semibold text-[#E7E9ED]">{kpis.trocas30d}</div>
                    <div className="text-[10.5px] text-[#565B68] mt-0.5">
                        {kpis.trocas30d > 0
                            ? `Em ${kpis.qtdMaquinasComTroca} máquina(s)`
                            : 'Nenhuma troca nos últimos 30 dias'}
                    </div>
                </button>

                {isAdmin && kpis.temAlgumCusto ? (
                    <div className="text-left rounded-[10px] border border-[#262A33] bg-[#181B22] px-3.5 py-3">
                        <div className="text-[10px] uppercase tracking-wider text-[#7B808F] font-semibold">
                            Valor em estoque
                        </div>
                        <div className="mt-1 text-xl font-mono font-semibold text-[#E7E9ED]">{formatarMoedaBRL(kpis.valorEstoque)}</div>
                        <div className="text-[10.5px] text-[#565B68] mt-0.5">
                            {kpis.itensSemCusto > 0 ? `${kpis.itensSemCusto} item(ns) sem custo` : 'Todos os itens precificados'}
                        </div>
                    </div>
                ) : (
                    <button
                        type="button"
                        onClick={() => setAbaAtiva('movimentacoes')}
                        className="text-left rounded-[10px] border border-[#262A33] bg-[#181B22] hover:border-[#333844] px-3.5 py-3 cursor-pointer transition-colors"
                    >
                        <div className="text-[10px] uppercase tracking-wider text-[#7B808F] font-semibold">
                            Movimentações
                        </div>
                        <div className="mt-1 text-xl font-mono font-semibold text-[#E7E9ED]">{movimentacoesInsumos.length}</div>
                        <div className="text-[10.5px] text-[#565B68] mt-0.5">
                            Entradas e saídas registradas
                        </div>
                    </button>
                )}
            </div>

            {/* 4. Barra de abas + busca */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#111318] border border-[#262A33] rounded-[8px] self-start">
                    {[
                        { id: 'estoque', label: 'Estoque', count: insumosDoSetor.length, icon: Package },
                        { id: 'trocas', label: 'Trocas & Duração', count: ciclosFiltrados.length, icon: RefreshCw },
                        { id: 'movimentacoes', label: 'Movimentações', count: movimentacoesInsumos.length, icon: History },
                    ].map((tab) => {
                        const Icon = tab.icon;
                        const ativo = abaAtiva === tab.id;
                        return (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setAbaAtiva(tab.id)}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-xs font-semibold transition-colors cursor-pointer ${
                                    ativo
                                        ? 'bg-[#D97D3D] text-[#111318]'
                                        : 'text-[#7B808F] hover:text-[#E7E9ED]'
                                }`}
                            >
                                <Icon className="w-3.5 h-3.5" />
                                <span>{tab.label}</span>
                                <span className={`text-[10px] font-mono ${ativo ? 'opacity-80' : 'text-[#565B68]'}`}>
                                    {tab.count}
                                </span>
                            </button>
                        );
                    })}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {isProgrammerLocked ? (
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[7px] border border-[#262A33] bg-[#181B22] text-xs font-medium text-[#E7E9ED]">
                            <Lock className="w-3 h-3 text-[#D97D3D] shrink-0" />
                            <span>{labelSetorCompleto(effectiveSector)}</span>
                        </div>
                    ) : setoresPills.length > 1 && (
                        <AppSelect
                            value={setorFiltro}
                            onChange={(e) => setSetorFiltro(e.target.value)}
                            sheetTitle="Filtrar por setor"
                            className="px-2.5 py-1.5 bg-[#181B22] border border-[#262A33] rounded-[7px] text-xs text-[#E7E9ED] focus:outline-none focus:border-[#D97D3D] w-44"
                        >
                            <option value="TUDO">Todos os setores ({contagemPorSetor.TUDO || 0})</option>
                            {setoresPills.map((s) => (
                                <option key={s.id} value={s.id}>
                                    {s.curto} ({contagemPorSetor[s.id] || 0})
                                </option>
                            ))}
                        </AppSelect>
                    )}

                    {abaAtiva === 'estoque' && (
                        <div className="relative w-full sm:w-60">
                            <Search className="w-3.5 h-3.5 text-[#565B68] absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                                type="search"
                                value={busca}
                                onChange={(e) => setBusca(e.target.value)}
                                placeholder="Buscar insumo..."
                                className="w-full pl-8 pr-3 py-1.5 bg-[#181B22] border border-[#262A33] rounded-[7px] text-xs text-[#E7E9ED] placeholder-[#565B68] focus:outline-none focus:border-[#D97D3D]"
                            />
                        </div>
                    )}
                </div>
            </div>

            {/* ABA 1: ESTOQUE DE INSUMOS */}
            {abaAtiva === 'estoque' && (
                <section className="border border-[#262A33] rounded-[10px] bg-[#181B22] overflow-hidden">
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
                        <>
                            {/* Mobile */}
                            <div className="md:hidden divide-y divide-[#262A33]">
                                {insumosFiltrados.map((item) => {
                                    const baixo = precisaPedirEstoque(item);
                                    const un = unidadeEstoque(item);
                                    const saldo = qtdEstoque(item);
                                    const min = alertaEstoque(item);
                                    const met = metricasPorItem.get(item.id);
                                    const mediaItemH = met && met.ciclosComHoras > 0 ? met.horasAcum / met.ciclosComHoras : null;
                                    return (
                                        <div key={item.id} className={`p-3.5 space-y-2.5 ${baixo ? 'border-l-2 border-l-[#C85558]' : ''}`}>
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="min-w-0">
                                                    <div className="font-semibold text-sm text-[#E7E9ED] truncate">{item.nome}</div>
                                                    <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                                        <span className={`text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded border ${badgeSetorCls(item.setor)}`}>
                                                            {labelSetorEstoque(item.setor)}
                                                        </span>
                                                        {mediaItemH != null && (
                                                            <span className="text-[10.5px] font-mono text-[#D97D3D]" title="Média de horas de corte na máquina entre uma troca e outra">
                                                                ~{formatarHoras(mediaItemH)} de corte
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                                <div className="text-right shrink-0">
                                                    <div className={`font-mono text-base font-bold ${baixo ? 'text-[#C85558]' : 'text-[#E7E9ED]'}`}>
                                                        {formatarQtdEstoque(saldo, un)} <span className="text-xs font-normal text-[#7B808F]">{formatarUnidadeEstoque(un, saldo)}</span>
                                                    </div>
                                                    <div className="text-[10.5px] text-[#7B808F] font-mono">mín. {formatarQtdEstoque(min, un)}</div>
                                                </div>
                                            </div>
                                            <div className="flex items-center justify-end gap-1.5 pt-1">
                                                {isAdmin ? (
                                                    <>
                                                        <button type="button" onClick={() => setMovimentacao({ item, tipo: 'ajuste' })} className="p-1.5 rounded-[6px] border border-[#333844] bg-[#111318] text-[#9DA2AE] cursor-pointer" title="Movimentar / Ajustar contagem">
                                                            <SlidersHorizontal className="w-3.5 h-3.5" />
                                                        </button>
                                                        <button type="button" onClick={() => setItemParaEditar(item)} className="p-1.5 rounded-[6px] border border-[#333844] bg-[#111318] text-[#7B808F] cursor-pointer" title="Editar">
                                                            <Pencil className="w-3.5 h-3.5" />
                                                        </button>
                                                        <button type="button" onClick={() => setItemParaDeletar(item.id)} className="p-1.5 rounded-[6px] border border-[#262A33] bg-[#111318] text-[#C85558] cursor-pointer" title="Excluir">
                                                            <Trash2 className="w-3.5 h-3.5" />
                                                        </button>
                                                    </>
                                                ) : (
                                                    <button type="button" disabled={saldo <= 0} onClick={() => abrirModalTroca('', item.id)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] border border-[#333844] bg-[#111318] text-xs font-semibold text-[#E7E9ED] disabled:opacity-40 cursor-pointer">
                                                        <RefreshCw className="w-3.5 h-3.5 text-[#D97D3D]" /> Trocar
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            {/* Desktop — Tabela padronizada */}
                            <div className="hidden md:block overflow-x-auto">
                                <table className="w-full text-[13px] text-left">
                                    <thead className="text-[10.5px] uppercase tracking-wider text-[#6E7484] bg-[#1F232B] border-b border-[#262A33]">
                                        <tr>
                                            <th className="px-4 py-2.5 font-semibold">Insumo</th>
                                            <th className="px-4 py-2.5 font-semibold">Setor</th>
                                            <th className="px-4 py-2.5 font-semibold">Situação</th>
                                            <th className="px-4 py-2.5 font-semibold">Estoque / Mín.</th>
                                            <th className="px-4 py-2.5 font-semibold">Consumo (30d)</th>
                                            <th className="px-4 py-2.5 font-semibold" title="Média de horas de corte na máquina entre uma troca e outra">Duração média</th>
                                            <th className="px-4 py-2.5 font-semibold">Última troca</th>
                                            {isAdmin && kpis.temAlgumCusto && (
                                                <th className="px-4 py-2.5 font-semibold">Custo unit.</th>
                                            )}
                                            <th className="px-4 py-2.5 font-semibold text-right">Ações</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#262A33]">
                                        {insumosFiltrados.map((item) => {
                                            const baixo = precisaPedirEstoque(item);
                                            const un = unidadeEstoque(item);
                                            const saldo = qtdEstoque(item);
                                            const min = alertaEstoque(item);
                                            const custo = custoUnitarioEstoque(item);
                                            const equivTexto = equivalenteEmbalagemTexto(item);
                                            const met = metricasPorItem.get(item.id);
                                            const saidas30d = met?.saidas30dQtd || 0;
                                            const mediaItemH = met && met.ciclosComHoras > 0 ? met.horasAcum / met.ciclosComHoras : null;
                                            const ultTroca = met?.ultimaTroca?.log || null;
                                            const ultMaq = ultTroca?.maquinaId ? maqPorId.get(ultTroca.maquinaId)?.nome : null;

                                            return (
                                                <tr
                                                    key={item.id}
                                                    className={`hover:bg-[#1F232B]/70 transition-colors ${baixo ? 'bg-[rgba(200,85,88,0.04)]' : ''}`}
                                                >
                                                    <td className="px-4 py-2.5">
                                                        <div className="font-semibold text-[#E7E9ED]">{item.nome}</div>
                                                        {item.especificacao && (
                                                            <div className="text-[11px] text-[#7B808F] mt-0.5">{item.especificacao}</div>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-2.5 whitespace-nowrap align-middle">
                                                        <span className={`inline-flex items-center h-[22px] text-[10px] font-semibold uppercase leading-none px-2 rounded border ${badgeSetorCls(item.setor)}`}>
                                                            {labelSetorEstoque(item.setor)}
                                                        </span>
                                                    </td>
                                                    <td className="px-4 py-2.5 whitespace-nowrap align-middle">
                                                        {baixo ? (
                                                            <span className="inline-flex items-center gap-1 h-[22px] text-[10.5px] font-semibold leading-none px-2 rounded border border-[#C85558]/40 bg-[rgba(200,85,88,0.1)] text-[#C85558]">
                                                                <AlertTriangle className="w-3 h-3 shrink-0" /> Pedir
                                                            </span>
                                                        ) : (
                                                            <span className="inline-flex items-center gap-1 h-[22px] text-[10.5px] font-medium leading-none px-2 rounded border border-[#4A9D74]/30 bg-[rgba(74,157,116,0.08)] text-[#4A9D74]">
                                                                <CheckCircle2 className="w-3 h-3 shrink-0" /> OK
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-2.5 whitespace-nowrap">
                                                        <div className={`font-mono font-semibold tabular-nums ${baixo ? 'text-[#C85558]' : 'text-[#E7E9ED]'}`}>
                                                            {formatarQtdEstoque(saldo, un)} {formatarUnidadeEstoque(un, saldo)}
                                                        </div>
                                                        <div className="text-[11px] text-[#7B808F] font-mono">
                                                            Mín. {formatarQtdEstoque(min, un)} {formatarUnidadeEstoque(un, min)}
                                                            {equivTexto ? ` · ≈ ${equivTexto}` : ''}
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-2.5 whitespace-nowrap font-mono text-xs tabular-nums">
                                                        {saidas30d > 0 ? (
                                                            <span className="text-[#E7E9ED]">
                                                                {formatarQtdEstoque(saidas30d, un)} {formatarUnidadeEstoque(un, saidas30d)}
                                                            </span>
                                                        ) : (
                                                            <span className="text-[#565B68]">—</span>
                                                        )}
                                                    </td>
                                                    <td
                                                        className="px-4 py-2.5 whitespace-nowrap font-mono text-xs"
                                                        title={mediaItemH != null ? 'Média de horas de corte na máquina entre uma troca e outra' : 'Sem ciclos completos de troca com horas de corte registradas'}
                                                    >
                                                        {mediaItemH != null ? (
                                                            <span className="font-semibold text-[#D97D3D]">~{formatarHoras(mediaItemH)} de corte</span>
                                                        ) : (
                                                            <span className="text-[#565B68]">—</span>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-2.5 whitespace-nowrap">
                                                        {ultTroca ? (
                                                            <div>
                                                                <div className="font-mono text-xs text-[#E7E9ED]">
                                                                    {String(formatarDataBR(ultTroca.dataInstalacao)).split(',')[0]}
                                                                </div>
                                                                {ultMaq && (
                                                                    <div className="text-[11px] text-[#7B808F] truncate max-w-[160px]">{ultMaq}</div>
                                                                )}
                                                            </div>
                                                        ) : (
                                                            <span className="text-xs text-[#565B68]">—</span>
                                                        )}
                                                    </td>
                                                    {isAdmin && kpis.temAlgumCusto && (
                                                        <td className="px-4 py-2.5 whitespace-nowrap font-mono text-xs text-[#9DA2AE] tabular-nums">
                                                            {custo != null ? `${formatarMoedaBRL(custo)}/${un}` : <span className="text-[#565B68]">—</span>}
                                                        </td>
                                                    )}
                                                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                                                        <div className="inline-flex items-center gap-1">
                                                            {isAdmin ? (
                                                                <>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => setMovimentacao({ item, tipo: 'ajuste' })}
                                                                        className="p-1.5 rounded-[6px] text-[#7B808F] hover:text-[#E7E9ED] hover:bg-[#1F232B] transition-colors cursor-pointer"
                                                                        title="Movimentar estoque (entrada, saída ou ajuste)"
                                                                    >
                                                                        <SlidersHorizontal className="w-3.5 h-3.5" />
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => setItemParaEditar(item)}
                                                                        className="p-1.5 rounded-[6px] text-[#7B808F] hover:text-[#D97D3D] hover:bg-[#1F232B] transition-colors cursor-pointer"
                                                                        title="Editar nome, embalagem, custo ou mínimo"
                                                                    >
                                                                        <Pencil className="w-3.5 h-3.5" />
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => setItemParaDeletar(item.id)}
                                                                        className="p-1.5 rounded-[6px] text-[#7B808F] hover:text-[#C85558] hover:bg-[#1F232B] transition-colors cursor-pointer"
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
                                                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] border border-[#333844] bg-[#111318] hover:border-[#D97D3D] text-xs font-semibold text-[#E7E9ED] disabled:opacity-40 cursor-pointer transition-colors"
                                                                    title="Registrar troca deste insumo na máquina"
                                                                >
                                                                    <RefreshCw className="w-3.5 h-3.5 text-[#D97D3D]" />
                                                                    <span>Trocar</span>
                                                                </button>
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </>
                    )}
                </section>
            )}

            {/* ABA 2: TROCAS & DURAÇÃO */}
            {abaAtiva === 'trocas' && (
                <div className="space-y-4">
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <InsumosLifeChart setorFilter={setorParaGraficos} compact />
                        <MachineConsumptionChart periodo="30d" setorFilter={setorParaGraficos} compact />
                    </div>

                    <section className="border border-[#262A33] rounded-[10px] bg-[#181B22] overflow-hidden">
                        <div className="px-4 py-2.5 border-b border-[#262A33] flex items-center justify-between gap-2">
                            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#9DA2AE] flex items-center gap-1.5">
                                <Clock className="w-3.5 h-3.5 text-[#D97D3D]" />
                                Ciclos de troca nas máquinas ({ciclosFiltrados.length})
                            </h3>
                            <span className="text-[11px] text-[#7B808F]">Horas de corte por ciclo</span>
                        </div>
                        {ciclosFiltrados.length === 0 ? (
                            <div className="py-10 px-4 text-center text-xs text-[#565B68]">
                                Nenhuma troca registrada nas máquinas neste filtro.
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-[13px] text-left">
                                    <thead className="text-[10.5px] uppercase tracking-wider text-[#6E7484] bg-[#1F232B] border-b border-[#262A33]">
                                        <tr>
                                            <th className="px-4 py-2.5 font-semibold">Insumo</th>
                                            <th className="px-4 py-2.5 font-semibold">Máquina</th>
                                            <th className="px-4 py-2.5 font-semibold">Operador</th>
                                            <th className="px-4 py-2.5 font-semibold">Período</th>
                                            <th className="px-4 py-2.5 font-semibold">Duração em corte</th>
                                            <th className="px-4 py-2.5 font-semibold text-right">Status</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#262A33]">
                                        {ciclosFiltrados.slice(0, 40).map((log) => {
                                            const isEmUso = !log.dataFim;
                                            const horasReais = Number(log.horasProduzidasSimuladas ?? log.horas_produzidas ?? 0);
                                            const maq = maqPorId.get(log.maquinaId);
                                            const itemVinculado = log.estoqueItemId ? itemPorId.get(log.estoqueItemId) : null;
                                            const nomeExibido = itemVinculado?.nome || log.itemNome;
                                            const unCiclo = unidadeEstoque(itemVinculado);
                                            const qtdCiclo = Number(log.quantidade || 1);

                                            return (
                                                <tr key={log.id} className="hover:bg-[#1F232B]/70 transition-colors">
                                                    <td className="px-4 py-2.5">
                                                        <div className="font-semibold text-[#E7E9ED]">
                                                            {nomeExibido}
                                                            {qtdCiclo !== 1 && (
                                                                <span className="text-[#9DA2AE] font-mono font-normal text-xs">
                                                                    {' '}({formatarQtdEstoque(qtdCiclo, unCiclo)} {formatarUnidadeEstoque(unCiclo, qtdCiclo)})
                                                                </span>
                                                            )}
                                                        </div>
                                                        {log.observacao && (
                                                            <div className="text-[11px] text-[#7B808F] italic mt-0.5">{log.observacao}</div>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-2.5 whitespace-nowrap text-xs text-[#E7E9ED]">
                                                        {maq ? maq.nome : (log.maquinaNome || '—')}
                                                    </td>
                                                    <td className="px-4 py-2.5 whitespace-nowrap text-xs text-[#9DA2AE]">
                                                        {log.operadorNome || '—'}
                                                    </td>
                                                    <td className="px-4 py-2.5 whitespace-nowrap font-mono text-xs text-[#7B808F]">
                                                        {String(formatarDataBR(log.dataInstalacao)).split(',')[0]}
                                                        {log.dataFim ? ` → ${String(formatarDataBR(log.dataFim)).split(',')[0]}` : ' → atual'}
                                                    </td>
                                                    <td className="px-4 py-2.5 whitespace-nowrap font-mono text-xs">
                                                        {!isEmUso ? (
                                                            <span className="font-semibold text-[#D97D3D]">
                                                                {horasReais > 0 ? formatarHoras(horasReais) : '0h'}
                                                            </span>
                                                        ) : (
                                                            <span className="text-[#565B68]">Em andamento</span>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-2.5 whitespace-nowrap text-right">
                                                        {isEmUso ? (
                                                            <span className="bg-[rgba(74,157,116,0.12)] text-[#4A9D74] border border-[#4A9D74]/30 text-[10px] font-semibold px-2 py-0.5 rounded uppercase">
                                                                Em uso
                                                            </span>
                                                        ) : (
                                                            <span className="bg-[#1F232B] text-[#7B808F] border border-[#333844] text-[10px] font-semibold px-2 py-0.5 rounded uppercase">
                                                                Encerrado
                                                            </span>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </section>
                </div>
            )}

            {/* ABA 3: MOVIMENTAÇÕES (ENTRADAS E SAÍDAS) */}
            {abaAtiva === 'movimentacoes' && (
                <section className="border border-[#262A33] rounded-[10px] bg-[#181B22] overflow-hidden">
                    {movimentacoesInsumos.length === 0 ? (
                        <div className="py-12 px-4 text-center text-xs text-[#565B68]">
                            Nenhuma movimentação registrada neste filtro.
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-[13px] text-left">
                                <thead className="text-[10.5px] uppercase tracking-wider text-[#6E7484] bg-[#1F232B] border-b border-[#262A33]">
                                    <tr>
                                        <th className="px-4 py-2.5 font-semibold">Data</th>
                                        <th className="px-4 py-2.5 font-semibold">Insumo</th>
                                        <th className="px-4 py-2.5 font-semibold">Movimento</th>
                                        <th className="px-4 py-2.5 font-semibold">Estoque após</th>
                                        <th className="px-4 py-2.5 font-semibold">Motivo / Responsável</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#262A33]">
                                    {movimentacoesInsumos.slice(0, 50).map((mov) => {
                                        const entrada = mov.tipo === 'entrada';
                                        const itemVinc = itemPorId.get(mov.estoque_item_id);
                                        const un = unidadeEstoque(itemVinc);
                                        const nomeAtual = itemVinc?.nome || mov.item_nome;

                                        return (
                                            <tr key={mov.id} className="hover:bg-[#1F232B]/70 transition-colors">
                                                <td className="px-4 py-2.5 whitespace-nowrap font-mono text-xs text-[#7B808F]">
                                                    {formatarDataBR(mov.created_at)}
                                                </td>
                                                <td className="px-4 py-2.5 font-semibold text-[#E7E9ED]">
                                                    {nomeAtual}
                                                </td>
                                                <td className="px-4 py-2.5 whitespace-nowrap">
                                                    <span className={`inline-flex items-center gap-1 font-mono text-xs font-semibold ${entrada ? 'text-[#4A9D74]' : 'text-[#C85558]'}`}>
                                                        {entrada
                                                            ? <ArrowDownCircle className="w-3.5 h-3.5" />
                                                            : <ArrowUpCircle className="w-3.5 h-3.5" />}
                                                        {entrada ? '+' : '−'}{formatarQtdEstoque(mov.quantidade, un)} {formatarUnidadeEstoque(un, mov.quantidade)}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-2.5 whitespace-nowrap font-mono text-xs text-[#9DA2AE] tabular-nums">
                                                    {mov.quantidade_resultante != null
                                                        ? `${formatarQtdEstoque(mov.quantidade_resultante, un)} ${formatarUnidadeEstoque(un, mov.quantidade_resultante)}`
                                                        : '—'}
                                                </td>
                                                <td className="px-4 py-2.5 text-xs text-[#9DA2AE]">
                                                    <span>{mov.motivo}</span>
                                                    {mov.operador_nome && (
                                                        <span className="text-[#7B808F]"> · <strong className="text-[#E7E9ED] font-medium">{mov.operador_nome}</strong></span>
                                                    )}
                                                    {mov.observacao && (
                                                        <div className="text-[11px] text-[#565B68] italic mt-0.5">{mov.observacao}</div>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>
            )}

            {/* Modal unificado: Nova Entrada (item já cadastrado ou novo cadastro) */}
            <Modal
                isOpen={modalNovoAberto}
                onClose={() => setModalNovoAberto(false)}
                title="Nova entrada de insumo"
                maxWidth="max-w-lg"
                noScroll
            >
                <div className="space-y-4">
                    {/* Seletor: Já cadastrado vs Novo cadastro */}
                    <div className="grid grid-cols-2 gap-1 p-1 bg-[#111318] border border-[#262A33] rounded-[8px]">
                        <button
                            type="button"
                            disabled={todosInsumos.length === 0}
                            onClick={() => { setModoNovaEntrada('existente'); setErroModalNovo(''); }}
                            className={`py-1.5 px-2.5 rounded-[6px] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                                modoNovaEntrada === 'existente'
                                    ? 'bg-[#D97D3D] text-[#111318]'
                                    : 'text-[#7B808F] hover:text-[#E7E9ED]'
                            }`}
                        >
                            Insumo já cadastrado ({todosInsumos.length})
                        </button>
                        <button
                            type="button"
                            onClick={() => { setModoNovaEntrada('novo'); setErroModalNovo(''); }}
                            className={`py-1.5 px-2.5 rounded-[6px] text-xs font-semibold transition-colors cursor-pointer ${
                                modoNovaEntrada === 'novo'
                                    ? 'bg-[#D97D3D] text-[#111318]'
                                    : 'text-[#7B808F] hover:text-[#E7E9ED]'
                            }`}
                        >
                            + Novo cadastro
                        </button>
                    </div>

                    {modoNovaEntrada === 'existente' ? (
                        <form onSubmit={handleRegistrarEntradaExistente} className="space-y-3.5">
                            <div>
                                <label className={labelCls}>Insumo *</label>
                                <AppSelect
                                    value={entradaItemId}
                                    onChange={(e) => { setEntradaItemId(e.target.value); setErroModalNovo(''); }}
                                    sheetTitle="Selecionar insumo"
                                    className={inputCls}
                                    required
                                >
                                    <option value="" disabled>Selecione o insumo...</option>
                                    {todosInsumos.map((i) => {
                                        const un = unidadeEstoque(i);
                                        const s = qtdEstoque(i);
                                        return (
                                            <option key={i.id} value={i.id}>
                                                {i.nome} · {labelSetorEstoque(i.setor)} ({formatarQtdEstoque(s, un)} {formatarUnidadeEstoque(un, s)})
                                            </option>
                                        );
                                    })}
                                </AppSelect>
                            </div>

                            {(() => {
                                const un = unidadeEstoque(entradaItemObj);
                                const atual = qtdEstoque(entradaItemObj);
                                const qtd = parseQtdEstoque(entradaQtd, un);
                                const final = Math.round((atual + qtd) * 1000) / 1000;
                                return (
                                    <div className="grid grid-cols-2 gap-3">
                                        <div>
                                            <label className={labelCls}>Quantidade {entradaItemObj ? `(${un})` : ''} *</label>
                                            <input
                                                type="number"
                                                min={entradaItemObj && unidadePermiteDecimal(un) ? '0.001' : '1'}
                                                step={stepUnidadeEstoque(un)}
                                                value={entradaQtd}
                                                onChange={(e) => setEntradaQtd(e.target.value)}
                                                placeholder={entradaItemObj && unidadePermiteDecimal(un) ? 'Ex: 5.0' : 'Ex: 10'}
                                                className={`${inputCls} font-mono`}
                                                required
                                            />
                                        </div>
                                        <div>
                                            <label className={labelCls}>Estoque após</label>
                                            <div className="px-3 py-2 bg-[#111318] border border-[#262A33] rounded-lg text-sm font-mono">
                                                {entradaItemObj ? (
                                                    <>
                                                        <span className="text-[#7B808F]">{formatarQtdEstoque(atual, un)}</span>
                                                        <span className="text-[#565B68] mx-1.5">→</span>
                                                        <span className="text-[#4A9D74] font-semibold">
                                                            {formatarQtdEstoque(final, un)} {formatarUnidadeEstoque(un, final)}
                                                        </span>
                                                    </>
                                                ) : (
                                                    <span className="text-[#565B68]">—</span>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                );
                            })()}

                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className={labelCls}>Motivo</label>
                                    <AppSelect value={entradaMotivo} onChange={(e) => setEntradaMotivo(e.target.value)} className={inputCls}>
                                        <option value="Compra / recebimento">Compra / recebimento</option>
                                        <option value="Devolução da produção">Devolução da produção</option>
                                        <option value="Ajuste de inventário">Ajuste de inventário</option>
                                    </AppSelect>
                                </div>
                                <div>
                                    <label className={labelCls}>Observação (opcional)</label>
                                    <input
                                        type="text"
                                        value={entradaObs}
                                        onChange={(e) => setEntradaObs(e.target.value)}
                                        placeholder="Ex: NF 1234"
                                        className={inputCls}
                                    />
                                </div>
                            </div>

                            {erroModalNovo && (
                                <p className="text-xs text-[#C85558] bg-[rgba(200,85,88,0.1)] border border-[#C85558]/30 rounded-lg px-3 py-2 font-semibold">
                                    {erroModalNovo}
                                </p>
                            )}

                            <div className="flex justify-end gap-2 pt-2 border-t border-[#262A33]">
                                <button
                                    type="button"
                                    onClick={() => setModalNovoAberto(false)}
                                    className="px-4 py-2 text-xs font-semibold text-[#7B808F] hover:text-[#E7E9ED] border border-[#333844] rounded-[7px] cursor-pointer"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="submit"
                                    disabled={salvandoNovo || !entradaItemId || !entradaQtd}
                                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[7px] bg-[#D97D3D] hover:bg-[#c46d32] text-[#111318] text-xs font-semibold cursor-pointer disabled:opacity-50"
                                >
                                    <ArrowDownCircle className="w-3.5 h-3.5" />
                                    <span>{salvandoNovo ? 'Salvando...' : 'Confirmar entrada'}</span>
                                </button>
                            </div>
                        </form>
                    ) : (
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
                    )}
                </div>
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
                bloqueioMotivo={itemBloqueioDeletar}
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
