import React, { useState, useEffect, useMemo } from 'react';
import AppSelect from '../components/common/AppSelect';
import { useAppStore } from '../store/useAppStore';
import { useAuthStore } from '../store/useAuthStore';
import Button from '../components/common/Button';
import Modal from '../components/common/Modal';
import MovimentarEstoqueModal from '../components/estoque/MovimentarEstoqueModal';
import EditEstoqueModal from '../components/estoque/EditEstoqueModal';
import ConfirmDeleteEstoqueModal from '../components/estoque/ConfirmDeleteEstoqueModal';
import {
    Plus, Wrench, AlertTriangle, Trash2, History, MapPin, User, Cpu, Info,
    Clock, RotateCcw, ArrowRightLeft, Pencil, Search, CheckCircle2, Package,
    ArrowDownToLine, ArrowUpFromLine, Layers,
} from 'lucide-react';
import { TIPOS_FERRAMENTAL, STATUS_FERRAMENTAL } from '../constants/cncProcess';
import { formatarDataBR, formatarHoras, formatarMoedaBRL } from '../utils/formatters';
import {
    CATEGORIAS_ESTOQUE,
    SETORES_FERRAMENTAL,
    alertaEstoque,
    custoUnitarioEstoque,
    encontrarItensSemelhantes,
    estoqueParaFerramental,
    formatarQtdEstoque,
    labelSetorEstoque,
    precisaPedirEstoque,
    qtdEstoque,
    setorPermiteFerramental,
    unidadeEstoque,
} from '../utils/estoque';

const DIA_MS = 24 * 60 * 60 * 1000;
const TRINTA_DIAS_MS = 30 * DIA_MS;

const EVENTO_STYLE = {
    serializacao: { label: 'Controle de vida', cls: 'text-[#6C8AE4]' },
    quebra: { label: 'Quebra', cls: 'text-[#C85558]' },
    alocacao: { label: 'Alocação', cls: 'text-[#4A9D74]' },
    devolucao: { label: 'Devolução', cls: 'text-[#9DA2AE]' },
    reafiacao: { label: 'Reafiação', cls: 'text-[#D97D3D]' },
};

function textoDiasAtras(dias) {
    if (dias == null || Number.isNaN(dias)) return null;
    if (dias <= 0) return 'hoje';
    if (dias === 1) return 'há 1 dia';
    return `há ${dias} dias`;
}

const inputCls = 'w-full px-3 py-2 border border-[#333844] bg-[#111318] rounded-[7px] text-[13px] text-[#E7E9ED] placeholder-[#565B68] focus:outline-none focus:border-kanban-amber transition-colors';
const labelCls = 'block text-[10.5px] font-semibold uppercase tracking-wider text-[#7B808F] mb-1.5';

export default function Ferramental() {
    const isAdmin = useAuthStore((s) => s.role === 'admin');
    const {
        ferramental,
        historicoFerramental,
        maquinas,
        operadores,
        kanban,
        fetchFerramental,
        addFerramentalItem,
        updateFerramentalItem,
        alocarFerramentalMaquina,
        devolverFerramentalFerramentaria,
        reafiarFerramental,
        registrarQuebraFerramenta,
        removeFerramentalItem,
        vincularFerramentalAoSku,
        estoque,
        addEstoqueItem,
        removeEstoqueItem,
        movimentacoesEstoque,
        fetchMovimentacoesEstoque,
        movimentarEstoque,
        notificarApp,
    } = useAppStore();

    const skusFerramental = useMemo(() => estoqueParaFerramental(estoque), [estoque]);
    const maquinasUsinagem = useMemo(
        () => (maquinas || []).filter((m) => SETORES_FERRAMENTAL.includes(m.setor || m.tipo || 'CNC')),
        [maquinas],
    );

    // Visão e filtros: 'todas' (lista principal de estoque) | 'vida_util' (monitoradas por hora) | 'repor' (saldo baixo)
    const [filtroVisao, setFiltroVisao] = useState('todas');
    const [busca, setBusca] = useState('');
    const [statusFiltro, setStatusFiltro] = useState('TODOS');
    const [schemaMissing, setSchemaMissing] = useState(false);

    // Modal Serializar peça física
    const [modalSerializar, setModalSerializar] = useState(false);
    const [nome, setNome] = useState('');
    const [skuId, setSkuId] = useState('');
    const [tipo, setTipo] = useState('Fresa');
    const [registrarCodigo, setRegistrarCodigo] = useState(false);
    const [codigo, setCodigo] = useState('');
    const [motivoCodigo, setMotivoCodigo] = useState('');
    const [vidaUtil, setVidaUtil] = useState('');
    const [alertaHoras, setAlertaHoras] = useState('');
    const [salvandoSerializacao, setSalvandoSerializacao] = useState(false);

    // Modal Registrar quebra
    const [modalQuebra, setModalQuebra] = useState(false);
    const [quebraId, setQuebraId] = useState('');
    const [quebraMaquina, setQuebraMaquina] = useState('');
    const [quebraOperador, setQuebraOperador] = useState('');
    const [quebraObs, setQuebraObs] = useState('');
    const [salvandoQuebra, setSalvandoQuebra] = useState(false);

    // Modal Nova entrada (Ferramenta já cadastrada ou Novo cadastro + opção de controlar vida útil)
    const [modalNovoSku, setModalNovoSku] = useState(false);
    const [modoNovaEntradaSku, setModoNovaEntradaSku] = useState('existente'); // 'existente' | 'novo'
    const [entradaSkuId, setEntradaSkuId] = useState('');
    const [entradaSkuQtd, setEntradaSkuQtd] = useState('');
    const [entradaSkuMotivo, setEntradaSkuMotivo] = useState('Compra / recebimento');
    const [entradaSkuObs, setEntradaSkuObs] = useState('');
    const [erroEntradaSku, setErroEntradaSku] = useState('');
    const [novoSkuNome, setNovoSkuNome] = useState('');
    const [novoSkuSetor, setNovoSkuSetor] = useState('CNC');
    const [novoSkuQtd, setNovoSkuQtd] = useState('1');
    const [novoSkuMin, setNovoSkuMin] = useState('2');
    const [novoSkuEsp, setNovoSkuEsp] = useState('');
    const [novoSkuCusto, setNovoSkuCusto] = useState('');
    const [controlarVidaNovoSku, setControlarVidaNovoSku] = useState(false);
    const [novoSkuTipo, setNovoSkuTipo] = useState('Fresa');
    const [novoSkuVida, setNovoSkuVida] = useState('');
    const [novoSkuAlertaVida, setNovoSkuAlertaVida] = useState('');
    const [novoSkuCodigo, setNovoSkuCodigo] = useState('');
    const [salvandoSku, setSalvandoSku] = useState(false);

    const abrirModalNovaEntrada = () => {
        setModoNovaEntradaSku(skusFerramental.length > 0 ? 'existente' : 'novo');
        setEntradaSkuId('');
        setEntradaSkuQtd('');
        setEntradaSkuMotivo('Compra / recebimento');
        setEntradaSkuObs('');
        setErroEntradaSku('');
        setModalNovoSku(true);
    };

    const entradaSkuObj = useMemo(
        () => skusFerramental.find((i) => i.id === entradaSkuId) || null,
        [skusFerramental, entradaSkuId],
    );

    const handleRegistrarEntradaSkuExistente = async (e) => {
        e.preventDefault();
        if (!entradaSkuObj) {
            setErroEntradaSku('Selecione uma ferramenta cadastrada.');
            return;
        }
        const qtd = Number(String(entradaSkuQtd || '').replace(',', '.'));
        if (!Number.isFinite(qtd) || qtd <= 0) {
            setErroEntradaSku('Informe uma quantidade maior que zero.');
            return;
        }
        setSalvandoSku(true);
        setErroEntradaSku('');
        try {
            await movimentarEstoque({
                itemId: entradaSkuObj.id,
                tipo: 'entrada',
                quantidade: qtd,
                motivo: entradaSkuMotivo,
                observacao: entradaSkuObs.trim() || null,
            });
            setModalNovoSku(false);
            notificarApp(`Entrada registrada em "${entradaSkuObj.nome}".`, 'sucesso');
        } catch (err) {
            setErroEntradaSku(err?.message || 'Não foi possível registrar a entrada.');
        }
        setSalvandoSku(false);
    };

    // Modais reutilizados de Estoque para SKUs
    const [movModal, setMovModal] = useState(null); // { item, tipo }
    const [editSkuItem, setEditSkuItem] = useState(null);
    const [deleteSkuItem, setDeleteSkuItem] = useState(null);

    // Modal de detalhes e ações da peça física
    const [selectedToolId, setSelectedToolId] = useState(null);
    const [alocarMaqId, setAlocarMaqId] = useState('');
    const [alocarOp, setAlocarOp] = useState('');
    const [reafiarVida, setReafiarVida] = useState('');
    const [reafiarOp, setReafiarOp] = useState('');
    const [reafiarObs, setReafiarObs] = useState('');
    const [modoAcao, setModoAcao] = useState(null); // null | 'alocar' | 'reafiar' | 'editar'
    const [editNome, setEditNome] = useState('');
    const [editTipo, setEditTipo] = useState('Fresa');
    const [editCodigo, setEditCodigo] = useState('');
    const [editVida, setEditVida] = useState('');
    const [editAlerta, setEditAlerta] = useState('');
    const [editObs, setEditObs] = useState('');
    const [salvandoAcao, setSalvandoAcao] = useState(false);

    // Modal de confirmação de exclusão da peça física
    const [toolParaDeletar, setToolParaDeletar] = useState(null);
    const [devolverAoEstoque, setDevolverAoEstoque] = useState(true);

    useEffect(() => {
        fetchFerramental().catch((err) => {
            if (err?.message?.includes('ferramental') || err?.code === '42P01') {
                setSchemaMissing(true);
            }
        });
        fetchMovimentacoesEstoque();
    }, [fetchFerramental, fetchMovimentacoesEstoque]);

    const selectedTool = useMemo(
        () => (selectedToolId ? ferramental.find((f) => f.id === selectedToolId) || null : null),
        [selectedToolId, ferramental],
    );

    const pctVida = (f) => {
        if (!f || !f.vida_util_horas || f.vida_util_horas <= 0) return 0;
        return Math.min(100, (Number(f.horas_usadas || 0) / Number(f.vida_util_horas)) * 100);
    };

    const emAlertaVida = (f) => (
        f && f.status !== 'quebrado'
        && Number(f.vida_util_horas || 0) > 0
        && Number(f.alerta_horas || 0) > 0
        && (Number(f.vida_util_horas) - Number(f.horas_usadas || 0)) <= Number(f.alerta_horas)
    );

    // Contadores e KPIs
    const stats = useMemo(() => {
        const lista = ferramental || [];
        let disponivel = 0;
        let emUso = 0;
        let alerta = 0;
        let quebrado = 0;
        lista.forEach((f) => {
            if (f.status === 'em_uso') emUso += 1;
            else if (f.status === 'quebrado') quebrado += 1;
            else disponivel += 1;
            if (emAlertaVida(f)) alerta += 1;
        });
        const skusRepor = skusFerramental.filter((i) => precisaPedirEstoque(i)).length;
        return { total: lista.length, disponivel, emUso, alerta, quebrado, skusRepor };
    }, [ferramental, skusFerramental]);

    const abrirModalSerializar = (skuPreSelecionado = null) => {
        setSkuId(skuPreSelecionado?.id || '');
        setNome(skuPreSelecionado?.nome || '');
        setTipo('Fresa');
        setRegistrarCodigo(false);
        setCodigo('');
        setMotivoCodigo('');
        setVidaUtil('');
        setAlertaHoras('');
        setModalSerializar(true);
    };

    const abrirModalQuebra = (toolPreSelecionada = null) => {
        setQuebraId(toolPreSelecionada?.id || '');
        setQuebraMaquina(toolPreSelecionada?.maquina_id || '');
        setQuebraOperador('');
        setQuebraObs('');
        setModalQuebra(true);
    };

    const abrirDetalhes = (tool) => {
        setSelectedToolId(tool.id);
        setModoAcao(null);
        setAlocarMaqId('');
        setAlocarOp('');
        setReafiarVida(tool.vida_util_horas ? String(tool.vida_util_horas) : '');
        setReafiarOp('');
        setReafiarObs('');
        setEditNome(tool.nome || '');
        setEditTipo(tool.tipo || 'Fresa');
        setEditCodigo(tool.codigo || '');
        setEditVida(tool.vida_util_horas ? String(tool.vida_util_horas) : '');
        setEditAlerta(tool.alerta_horas ? String(tool.alerta_horas) : '');
        setEditObs(tool.observacao || '');
    };

    const abrirExclusao = (tool, e) => {
        e.stopPropagation();
        setToolParaDeletar(tool);
        setDevolverAoEstoque(Boolean(tool.estoque_item_id && tool.status !== 'quebrado'));
    };

    const handleAdd = async (e) => {
        e.preventDefault();
        if (!skuId) {
            notificarApp('Escolha o SKU do estoque. Ferramental é a peça física; o saldo fica no estoque.', 'aviso');
            return;
        }
        const sku = skusFerramental.find((i) => i.id === skuId) || estoque.find((i) => i.id === skuId);
        if (!setorPermiteFerramental(sku?.setor) && sku?.categoria !== 'ferramenta') {
            notificarApp('Ferramental é só CNC/Torno/Convencional. Fio, resina e filtro ficam em Insumos.', 'aviso');
            return;
        }
        const vidaNum = parseFloat(vidaUtil) || 0;
        const alertaNum = parseFloat(alertaHoras) || 0;
        if (vidaNum > 0 && alertaNum > vidaNum) {
            notificarApp(`O alerta (${alertaNum} h) não pode ser maior que a vida útil (${vidaNum} h).`, 'aviso');
            return;
        }
        setSalvandoSerializacao(true);
        try {
            await addFerramentalItem({
                nome: nome.trim() || sku?.nome,
                tipo,
                codigo: registrarCodigo ? codigo.trim() : '',
                observacao: registrarCodigo ? motivoCodigo.trim() : '',
                vidaUtilHoras: vidaUtil,
                alertaHoras: alertaHoras,
                estoqueItemId: skuId,
            });
            setModalSerializar(false);
            setSchemaMissing(false);
            notificarApp('Ferramenta serializada e 1 unidade baixada do estoque.', 'sucesso');
        } catch (err) {
            console.error(err);
            notificarApp(err.message || 'Erro ao cadastrar ferramenta.');
        } finally {
            setSalvandoSerializacao(false);
        }
    };

    const handleQuebra = async (e) => {
        e.preventDefault();
        if (!quebraId || !quebraMaquina || !quebraOperador) return;
        const maquinaNome = maquinas.find((m) => m.id === quebraMaquina)?.nome || '';
        setSalvandoQuebra(true);
        try {
            await registrarQuebraFerramenta({
                ferramentalId: quebraId,
                maquinaId: quebraMaquina,
                maquinaNome,
                operadorNome: quebraOperador,
                observacao: quebraObs,
            });
            setModalQuebra(false);
            notificarApp('Quebra registrada no histórico da ferramenta.', 'sucesso');
        } catch (err) {
            console.error(err);
            notificarApp(err?.message || 'Erro ao registrar quebra.');
        } finally {
            setSalvandoQuebra(false);
        }
    };

    const handleAddSku = async (e) => {
        e.preventDefault();
        const nomeLimpo = novoSkuNome.trim();
        if (!nomeLimpo) {
            notificarApp('Informe o nome da ferramenta.', 'aviso');
            return;
        }
        const qtdInicial = Number(novoSkuQtd || 0);
        if (controlarVidaNovoSku && qtdInicial < 1) {
            notificarApp('Para iniciar o controle de vida útil, informe Qtd inicial de pelo menos 1.', 'aviso');
            return;
        }
        if (controlarVidaNovoSku) {
            const vidaNum = parseFloat(novoSkuVida) || 0;
            const alertaNum = parseFloat(novoSkuAlertaVida) || 0;
            if (vidaNum > 0 && alertaNum > vidaNum) {
                notificarApp(`O alerta (${alertaNum} h) não pode ser maior que a vida útil (${vidaNum} h).`, 'aviso');
                return;
            }
        }
        setSalvandoSku(true);
        try {
            const novoItem = await addEstoqueItem(
                nomeLimpo,
                novoSkuQtd,
                novoSkuMin,
                novoSkuSetor,
                'un',
                CATEGORIAS_ESTOQUE.FERRAMENTA,
                {
                    especificacao: novoSkuEsp.trim() || null,
                    custoUnitario: novoSkuCusto,
                },
            );
            if (controlarVidaNovoSku && novoItem?.id) {
                await addFerramentalItem({
                    nome: nomeLimpo,
                    tipo: novoSkuTipo,
                    codigo: novoSkuCodigo.trim(),
                    observacao: '',
                    vidaUtilHoras: novoSkuVida,
                    alertaHoras: novoSkuAlertaVida,
                    estoqueItemId: novoItem.id,
                });
                notificarApp(`"${nomeLimpo}" cadastrada no estoque e 1 un. colocada em controle de vida útil.`, 'sucesso');
            } else {
                notificarApp(`"${nomeLimpo}" cadastrada no estoque de ferramentas.`, 'sucesso');
            }
            setNovoSkuNome('');
            setNovoSkuQtd('1');
            setNovoSkuMin('2');
            setNovoSkuEsp('');
            setNovoSkuCusto('');
            setControlarVidaNovoSku(false);
            setNovoSkuTipo('Fresa');
            setNovoSkuVida('');
            setNovoSkuAlertaVida('');
            setNovoSkuCodigo('');
            setModalNovoSku(false);
        } catch (err) {
            notificarApp(err?.message || 'Não foi possível cadastrar a ferramenta.');
        } finally {
            setSalvandoSku(false);
        }
    };

    const handleAlocar = async (e) => {
        e.preventDefault();
        if (!selectedTool || !alocarMaqId) return;
        const maq = maquinas.find((m) => m.id === alocarMaqId);
        setSalvandoAcao(true);
        try {
            await alocarFerramentalMaquina({
                ferramentalId: selectedTool.id,
                maquinaId: alocarMaqId,
                maquinaNome: maq?.nome || '',
                operadorNome: alocarOp || null,
            });
            setModoAcao(null);
            setAlocarMaqId('');
            setAlocarOp('');
            notificarApp(`Ferramenta alocada em ${maq?.nome || 'máquina'}. As horas de corte passam a somar automaticamente.`, 'sucesso');
        } catch (err) {
            notificarApp(err?.message || 'Não foi possível alocar a ferramenta.');
        }
        setSalvandoAcao(false);
    };

    const handleDevolver = async () => {
        if (!selectedTool) return;
        const maq = selectedTool.maquina_id ? maquinas.find((m) => m.id === selectedTool.maquina_id) : null;
        setSalvandoAcao(true);
        try {
            await devolverFerramentalFerramentaria({
                ferramentalId: selectedTool.id,
                maquinaNome: maq?.nome || null,
            });
            notificarApp('Ferramenta devolvida à ferramentaria (Disponível).', 'sucesso');
        } catch (err) {
            notificarApp(err?.message || 'Não foi possível devolver a ferramenta.');
        }
        setSalvandoAcao(false);
    };

    const handleReafiar = async (e) => {
        e.preventDefault();
        if (!selectedTool) return;
        setSalvandoAcao(true);
        try {
            await reafiarFerramental({
                ferramentalId: selectedTool.id,
                operadorNome: reafiarOp || null,
                observacao: reafiarObs.trim() || 'Reafiação concluída — contador zerado',
                novaVidaUtil: reafiarVida,
            });
            setModoAcao(null);
            setReafiarObs('');
            notificarApp('Reafiação registrada e contador de horas zerado.', 'sucesso');
        } catch (err) {
            notificarApp(err?.message || 'Não foi possível registrar a reafiação.');
        }
        setSalvandoAcao(false);
    };

    const handleSalvarEdicao = async (e) => {
        e.preventDefault();
        if (!selectedTool || !editNome.trim()) return;
        const vidaNum = parseFloat(editVida) || 0;
        const alertaNum = parseFloat(editAlerta) || 0;
        if (vidaNum > 0 && alertaNum > vidaNum) {
            notificarApp(`O alerta (${alertaNum} h) não pode ser maior que a vida útil (${vidaNum} h).`, 'aviso');
            return;
        }
        setSalvandoAcao(true);
        try {
            await updateFerramentalItem(selectedTool.id, {
                nome: editNome.trim(),
                tipo: editTipo,
                codigo: editCodigo.trim() || null,
                vida_util_horas: vidaNum,
                alerta_horas: alertaNum,
                observacao: editObs.trim() || null,
            });
            setModoAcao(null);
            notificarApp('Dados da ferramenta atualizados.', 'sucesso');
        } catch (err) {
            notificarApp(err?.message || 'Não foi possível salvar as alterações.');
        }
        setSalvandoAcao(false);
    };

    const handleConfirmDeleteTool = async () => {
        if (!toolParaDeletar) return;
        try {
            await removeFerramentalItem(toolParaDeletar.id, { devolverEstoque: devolverAoEstoque });
            if (selectedToolId === toolParaDeletar.id) setSelectedToolId(null);
            notificarApp(
                devolverAoEstoque && toolParaDeletar.estoque_item_id
                    ? 'Ferramenta removida e 1 unidade devolvida ao estoque.'
                    : 'Ferramenta removida.',
                'sucesso',
            );
        } catch (err) {
            notificarApp(err?.message || 'Erro ao remover ferramenta.');
        }
        setToolParaDeletar(null);
    };

    const { exato: skuDuplicadoExato, parecidos: skusParecidos } = useMemo(
        () => encontrarItensSemelhantes(novoSkuNome, novoSkuSetor, skusFerramental),
        [novoSkuNome, novoSkuSetor, skusFerramental],
    );

    const bloqueioDeleteSku = useMemo(() => {
        if (!deleteSkuItem) return '';
        const emUso = (ferramental || []).filter(
            (f) => (f.estoque_item_id || f.estoqueItemId) === deleteSkuItem.id && f.status === 'em_uso',
        );
        if (!emUso.length) return '';
        const nomesMaq = [...new Set(emUso.map((f) => maquinas.find((m) => m.id === f.maquina_id)?.nome || 'Máquina'))];
        return `Esta ferramenta tem ${emUso.length} unidade(s) física(s) em uso em: ${nomesMaq.join(', ')}. Devolva ou encerre o uso antes de excluir do estoque.`;
    }, [deleteSkuItem, ferramental, maquinas]);

    const handleConfirmDeleteSku = async () => {
        if (!deleteSkuItem) return;
        if (bloqueioDeleteSku) {
            setDeleteSkuItem(null);
            return;
        }
        try {
            await removeEstoqueItem(deleteSkuItem.id);
            notificarApp(`SKU "${deleteSkuItem.nome}" removido.`, 'sucesso');
        } catch (err) {
            notificarApp(err?.message || 'Não foi possível remover o SKU.');
        }
        setDeleteSkuItem(null);
    };

    const ferramentalFiltrado = useMemo(() => {
        const q = busca.trim().toLowerCase();
        return (ferramental || []).filter((f) => {
            if (statusFiltro === 'alerta') {
                if (!emAlertaVida(f)) return false;
            } else if (statusFiltro !== 'TODOS' && f.status !== statusFiltro) {
                return false;
            }
            if (!q) return true;
            return (
                String(f.nome || '').toLowerCase().includes(q)
                || String(f.codigo || '').toLowerCase().includes(q)
                || String(f.tipo || '').toLowerCase().includes(q)
            );
        });
    }, [ferramental, busca, statusFiltro]);

    const skusFiltrados = useMemo(() => {
        const q = busca.trim().toLowerCase();
        return skusFerramental.filter((i) => {
            if (filtroVisao === 'repor' && !precisaPedirEstoque(i)) return false;
            if (!q) return true;
            return (
                String(i.nome || '').toLowerCase().includes(q)
                || String(i.especificacao || '').toLowerCase().includes(q)
                || labelSetorEstoque(i.setor).toLowerCase().includes(q)
            );
        });
    }, [skusFerramental, busca, filtroVisao]);

    // Agrupa ferramentas com controle de vida útil por SKU para exibir direto na linha do estoque
    const { ferramentalPorSku, ferramentalSemSku } = useMemo(() => {
        const porSku = new Map();
        const semSku = [];
        const idsSkus = new Set(skusFerramental.map((s) => s.id));
        const q = busca.trim().toLowerCase();

        (ferramental || []).forEach((f) => {
            const sid = f.estoque_item_id || f.estoqueItemId;
            if (sid && idsSkus.has(sid)) {
                if (!porSku.has(sid)) porSku.set(sid, []);
                porSku.get(sid).push(f);
            } else {
                const matchBusca = !q
                    || String(f.nome || '').toLowerCase().includes(q)
                    || String(f.codigo || '').toLowerCase().includes(q)
                    || String(f.tipo || '').toLowerCase().includes(q);
                if (matchBusca) semSku.push(f);
            }
        });
        return { ferramentalPorSku: porSku, ferramentalSemSku: semSku };
    }, [ferramental, skusFerramental, busca]);

    // Giro, consumo mensal e intervalo entre compras por SKU (a partir de movimentacoesEstoque)
    const giroPorSku = useMemo(() => {
        const agora = Date.now();
        const cutoff30d = agora - TRINTA_DIAS_MS;
        const idsSkus = new Set(skusFerramental.map((s) => s.id));
        const buckets = new Map();

        const ensure = (id) => {
            if (!buckets.has(id)) {
                buckets.set(id, { entradas: [], saidas30dQtd: 0, entradas30dQtd: 0 });
            }
            return buckets.get(id);
        };

        (movimentacoesEstoque || []).forEach((mov) => {
            const id = mov.estoque_item_id;
            if (!id || !idsSkus.has(id)) return;
            const ehAjuste = /ajuste de contagem|ajuste de invent[aá]rio/i.test(mov.motivo || '');
            if (ehAjuste) return;
            const ts = mov.created_at ? new Date(mov.created_at).getTime() : NaN;
            if (Number.isNaN(ts)) return;
            const qtd = Number(mov.quantidade || 0);
            if (qtd <= 0) return;

            const b = ensure(id);
            if (mov.tipo === 'entrada') {
                b.entradas.push({ ts, qtd });
                if (ts >= cutoff30d) b.entradas30dQtd += qtd;
            } else if (mov.tipo === 'saida') {
                if (ts >= cutoff30d) b.saidas30dQtd += qtd;
            }
        });

        const result = new Map();
        skusFerramental.forEach((item) => {
            const b = buckets.get(item.id) || { entradas: [], saidas30dQtd: 0, entradas30dQtd: 0 };
            const entradasOrd = [...b.entradas].sort((a, c) => a.ts - c.ts);
            const ultima = entradasOrd.length ? entradasOrd[entradasOrd.length - 1] : null;
            const diasDesdeUltimaCompra = ultima ? Math.max(0, Math.floor((agora - ultima.ts) / DIA_MS)) : null;

            let mediaDiasEntreCompras = null;
            if (entradasOrd.length >= 2) {
                const spanDias = (entradasOrd[entradasOrd.length - 1].ts - entradasOrd[0].ts) / DIA_MS;
                const media = Math.round(spanDias / (entradasOrd.length - 1));
                if (media >= 1) mediaDiasEntreCompras = media;
            }

            const saldo = qtdEstoque(item);
            const diasAutonomia = b.saidas30dQtd > 0 && saldo > 0
                ? Math.max(1, Math.round(saldo / (b.saidas30dQtd / 30)))
                : null;

            const createdTs = item.created_at ? new Date(item.created_at).getTime() : NaN;
            const diasDesdeCadastro = !Number.isNaN(createdTs)
                ? Math.max(0, Math.floor((agora - createdTs) / DIA_MS))
                : null;

            result.set(item.id, {
                saidas30dQtd: Math.round(b.saidas30dQtd * 100) / 100,
                entradas30dQtd: Math.round(b.entradas30dQtd * 100) / 100,
                ultimaCompraQtd: ultima ? ultima.qtd : null,
                diasDesdeUltimaCompra,
                mediaDiasEntreCompras,
                diasAutonomia,
                diasDesdeCadastro,
            });
        });
        return result;
    }, [skusFerramental, movimentacoesEstoque]);

    const nomeFerramentaPorId = useMemo(() => {
        const map = new Map();
        (ferramental || []).forEach((f) => map.set(f.id, f.codigo ? `${f.nome} (${f.codigo})` : f.nome));
        return map;
    }, [ferramental]);

    const maquinaAlocada = selectedTool?.maquina_id
        ? maquinas.find((m) => m.id === selectedTool.maquina_id)
        : null;

    const osAtivaNaMaquina = maquinaAlocada
        ? ((kanban?.emCorte || []).find((os) => os.maquina_nome === maquinaAlocada.nome)
            || (kanban?.setup || []).find((os) => os.maquina_nome === maquinaAlocada.nome))
        : null;

    const historicoDaFerramenta = selectedTool
        ? historicoFerramental.filter((h) => h.ferramental_id === selectedTool.id || h.ferramentalId === selectedTool.id)
        : [];

    const maquinasDisponiveisAloc = maquinasUsinagem.length ? maquinasUsinagem : maquinas;

    return (
        <div className="w-full flex flex-col gap-4 pb-10">
            {/* Header no mesmo padrão de Ordens de Serviço e Clientes */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[#262A33] pb-3.5">
                <div className="relative pl-3.5">
                    <span
                        aria-hidden="true"
                        className="pointer-events-none absolute left-0 top-0.5 bottom-0.5 w-1 rounded-full bg-gradient-to-b from-[#D97D3D] via-[#D97D3D]/65 to-transparent"
                    />
                    <h1 className="font-['Space_Grotesk'] text-[22px] sm:text-2xl font-bold tracking-tight text-[#E7E9ED] leading-tight">Ferramental</h1>
                    <p className="text-[#7B808F] text-xs mt-1">
                        {stats.total} em controle de vida útil · {skusFerramental.length} {skusFerramental.length === 1 ? 'item' : 'itens'} no estoque de ferramentas
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                    {filtroVisao === 'vida_util' ? (
                        <button
                            type="button"
                            onClick={() => abrirModalSerializar()}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[7px] bg-[#D97D3D] hover:bg-[#c46d32] text-[#111318] text-xs font-semibold cursor-pointer transition-colors"
                        >
                            <Plus className="w-4 h-4" />
                            Controlar vida útil
                        </button>
                    ) : isAdmin ? (
                        <button
                            type="button"
                            onClick={abrirModalNovaEntrada}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[7px] bg-[#D97D3D] hover:bg-[#c46d32] text-[#111318] text-xs font-semibold cursor-pointer transition-colors"
                        >
                            <Plus className="w-4 h-4" />
                            Nova entrada
                        </button>
                    ) : (
                        <button
                            type="button"
                            onClick={() => abrirModalSerializar()}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[7px] bg-[#D97D3D] hover:bg-[#c46d32] text-[#111318] text-xs font-semibold cursor-pointer transition-colors"
                        >
                            <Plus className="w-4 h-4" />
                            Controlar vida útil
                        </button>
                    )}
                </div>
            </div>

            {schemaMissing && (
                <div className="bg-kanban-amber/10 border border-kanban-amber/30 rounded-[10px] p-3.5 flex gap-3 items-start">
                    <AlertTriangle className="text-kanban-amber shrink-0 mt-0.5 w-4 h-4" />
                    <div className="text-xs text-[#E7E9ED]">
                        <strong className="text-kanban-amber">Tabelas não encontradas.</strong>{' '}
                        Execute os arquivos <code className="text-white bg-[#1F232B] px-1 rounded">04_ferramental.sql</code> e <code className="text-white bg-[#1F232B] px-1 rounded">34_ferramental_regras.sql</code> no SQL Editor do Supabase.
                    </div>
                </div>
            )}

            {/* KPIs rápidos */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                <button
                    type="button"
                    onClick={() => { setFiltroVisao('vida_util'); setStatusFiltro('em_uso'); }}
                    className="text-left rounded-[10px] border border-[#262A33] bg-[#181B22] hover:border-[#333844] px-3.5 py-3 cursor-pointer transition-colors"
                >
                    <div className="text-[10px] uppercase tracking-wider text-[#7B808F] font-semibold">Em uso na máquina</div>
                    <div className="mt-1 text-xl font-mono font-semibold text-[#4A9D74]">{stats.emUso}</div>
                    <div className="text-[10.5px] text-[#565B68] mt-0.5">Somando horas de corte</div>
                </button>
                <button
                    type="button"
                    onClick={() => { setFiltroVisao('vida_util'); setStatusFiltro('disponivel'); }}
                    className="text-left rounded-[10px] border border-[#262A33] bg-[#181B22] hover:border-[#333844] px-3.5 py-3 cursor-pointer transition-colors"
                >
                    <div className="text-[10px] uppercase tracking-wider text-[#7B808F] font-semibold">Disponíveis</div>
                    <div className="mt-1 text-xl font-mono font-semibold text-[#E7E9ED]">{stats.disponivel}</div>
                    <div className="text-[10.5px] text-[#565B68] mt-0.5">Prontas na ferramentaria</div>
                </button>
                <button
                    type="button"
                    onClick={() => { setFiltroVisao('vida_util'); setStatusFiltro('alerta'); }}
                    className={`text-left rounded-[10px] border px-3.5 py-3 cursor-pointer transition-colors ${
                        stats.alerta > 0
                            ? 'border-[#C99A4A]/45 bg-[rgba(201,154,74,0.08)] hover:border-[#C99A4A]'
                            : 'border-[#262A33] bg-[#181B22] hover:border-[#333844]'
                    }`}
                >
                    <div className="text-[10px] uppercase tracking-wider text-[#7B808F] font-semibold">Alerta vida útil</div>
                    <div className={`mt-1 text-xl font-mono font-semibold ${stats.alerta > 0 ? 'text-[#C99A4A]' : 'text-[#E7E9ED]'}`}>
                        {stats.alerta}
                    </div>
                    <div className="text-[10.5px] text-[#565B68] mt-0.5">Perto de reafiar/trocar</div>
                </button>
                <button
                    type="button"
                    onClick={() => setFiltroVisao('repor')}
                    className={`text-left rounded-[10px] border px-3.5 py-3 cursor-pointer transition-colors ${
                        stats.skusRepor > 0
                            ? 'border-[#C85558]/40 bg-[rgba(200,85,88,0.08)] hover:border-[#C85558]'
                            : 'border-[#262A33] bg-[#181B22] hover:border-[#333844]'
                    }`}
                >
                    <div className="text-[10px] uppercase tracking-wider text-[#7B808F] font-semibold">Estoque p/ repor</div>
                    <div className={`mt-1 text-xl font-mono font-semibold ${stats.skusRepor > 0 ? 'text-[#C85558]' : 'text-[#E7E9ED]'}`}>
                        {stats.skusRepor}
                    </div>
                    <div className="text-[10.5px] text-[#565B68] mt-0.5">Saldo baixo ou zerado</div>
                </button>
            </div>

            {/* Barra de filtros + busca */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#111318] border border-[#262A33] rounded-[8px] self-start">
                    <button
                        type="button"
                        onClick={() => setFiltroVisao('todas')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-xs font-semibold transition-colors cursor-pointer ${
                            filtroVisao === 'todas'
                                ? 'bg-kanban-amber text-[#111318]'
                                : 'text-[#7B808F] hover:text-[#E7E9ED]'
                        }`}
                    >
                        <Package className="w-3.5 h-3.5" />
                        Todas
                        <span className={`font-mono text-[11px] ${filtroVisao === 'todas' ? 'opacity-75' : 'text-[#565B68]'}`}>
                            {skusFerramental.length}
                        </span>
                    </button>
                    <button
                        type="button"
                        onClick={() => { setFiltroVisao('vida_util'); setStatusFiltro('TODOS'); }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-xs font-semibold transition-colors cursor-pointer ${
                            filtroVisao === 'vida_util'
                                ? 'bg-kanban-amber text-[#111318]'
                                : 'text-[#7B808F] hover:text-[#E7E9ED]'
                        }`}
                    >
                        <Wrench className="w-3.5 h-3.5" />
                        Vida útil
                        <span className={`font-mono text-[11px] ${filtroVisao === 'vida_util' ? 'opacity-75' : 'text-[#565B68]'}`}>
                            {stats.total}
                        </span>
                    </button>
                    <button
                        type="button"
                        onClick={() => setFiltroVisao('repor')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-xs font-semibold transition-colors cursor-pointer ${
                            filtroVisao === 'repor'
                                ? 'bg-kanban-amber text-[#111318]'
                                : 'text-[#7B808F] hover:text-[#E7E9ED]'
                        }`}
                    >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Repor estoque
                        <span className={`font-mono text-[11px] ${
                            filtroVisao === 'repor'
                                ? 'opacity-75'
                                : stats.skusRepor > 0
                                    ? 'text-[#C85558] font-bold'
                                    : 'text-[#565B68]'
                        }`}>
                            {stats.skusRepor}
                        </span>
                    </button>
                </div>

                <div className="relative flex-1 max-w-md">
                    <Search className="w-3.5 h-3.5 text-[#565B68] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                        type="search"
                        value={busca}
                        onChange={(e) => setBusca(e.target.value)}
                        placeholder={filtroVisao === 'vida_util' ? 'Buscar ferramenta, código ou tipo…' : 'Buscar ferramenta ou especificação…'}
                        className="w-full pl-8 pr-3 py-1.5 bg-[#111318] border border-[#262A33] rounded-[7px] text-xs text-[#E7E9ED] placeholder-[#565B68] focus:outline-none focus:border-kanban-amber"
                    />
                </div>
            </div>

            {/* ========== VISÃO: VIDA ÚTIL (LISTA DE FERRAMENTAS MONITORADAS POR HORA) ========== */}
            {filtroVisao === 'vida_util' ? (
                <>
                    <section className="bg-[#181B22] border border-[#262A33] rounded-[10px] overflow-hidden">
                        <div className="px-4 py-2.5 border-b border-[#262A33] flex flex-col md:flex-row md:items-center justify-between gap-2">
                            <span className="text-xs font-semibold uppercase tracking-wider text-[#9DA2AE]">
                                Controle de vida útil ({ferramentalFiltrado.length}/{ferramental.length})
                            </span>
                            <div className="flex flex-wrap bg-[#111318] p-1 rounded-[7px] border border-[#262A33] text-[11px] font-semibold gap-1 self-start md:self-auto">
                                {[
                                    { id: 'TODOS', label: 'Todas', count: stats.total },
                                    { id: 'disponivel', label: 'Disponível', count: stats.disponivel },
                                    { id: 'em_uso', label: 'Em uso', count: stats.emUso },
                                    { id: 'alerta', label: 'Alerta', count: stats.alerta },
                                    { id: 'quebrado', label: 'Quebrado', count: stats.quebrado },
                                ].map((t) => (
                                    <button
                                        key={t.id}
                                        type="button"
                                        onClick={() => setStatusFiltro(t.id)}
                                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-[5px] transition-colors cursor-pointer ${
                                            statusFiltro === t.id ? 'bg-[#D97D3D] text-[#111318]' : 'text-[#7B808F] hover:text-[#E7E9ED]'
                                        }`}
                                    >
                                        <span>{t.label}</span>
                                        <span className={`font-mono text-[10px] ${statusFiltro === t.id ? 'opacity-80' : 'text-[#565B68]'}`}>{t.count}</span>
                                    </button>
                                ))}
                            </div>
                        </div>

                        {ferramentalFiltrado.length === 0 ? (
                            <p className="p-8 text-[#565B68] text-xs text-center">
                                Nenhuma ferramenta neste filtro. Clique em <strong>+ Nova ferramenta</strong> acima (marcando <em>Controlar vida útil</em>) ou use <strong>+ Controlar vida útil</strong> acima.
                            </p>
                        ) : (
                            <>
                                {/* Mobile */}
                                <div className="md:hidden divide-y divide-[#262A33]">
                                    {ferramentalFiltrado.map((f) => {
                                        const statusInfo = STATUS_FERRAMENTAL[f.status] || STATUS_FERRAMENTAL.disponivel;
                                        const pct = pctVida(f);
                                        const emAlerta = emAlertaVida(f);
                                        const maq = f.maquina_id ? maquinas.find((m) => m.id === f.maquina_id) : null;
                                        return (
                                            <div
                                                key={f.id}
                                                onClick={() => abrirDetalhes(f)}
                                                className={`p-3.5 space-y-2 cursor-pointer hover:bg-[#1F232B]/50 ${emAlerta ? 'bg-[rgba(201,154,74,0.04)]' : ''}`}
                                            >
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="min-w-0">
                                                        <div className="font-semibold text-sm text-[#E7E9ED] truncate">{f.nome}</div>
                                                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                                            {f.codigo && <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-kanban-amber/15 text-kanban-amber border border-kanban-amber/30">{f.codigo}</span>}
                                                            <span className="text-[11px] text-[#7B808F]">{f.tipo}{maq ? ` · ${maq.nome}` : ''}</span>
                                                        </div>
                                                    </div>
                                                    <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded border shrink-0 ${
                                                        f.status === 'quebrado'
                                                            ? 'bg-[rgba(200,85,88,0.12)] text-[#C85558] border-[#C85558]/40'
                                                            : emAlerta
                                                                ? 'bg-[rgba(201,154,74,0.14)] text-[#C99A4A] border-[#C99A4A]/40'
                                                                : f.status === 'em_uso'
                                                                    ? 'bg-[rgba(74,157,116,0.12)] text-[#4A9D74] border-[#4A9D74]/40'
                                                                    : 'bg-[#111318] text-[#9DA2AE] border-[#262A33]'
                                                    }`}>
                                                        {emAlerta ? 'Alerta' : statusInfo.label}
                                                    </span>
                                                </div>
                                                {Number(f.vida_util_horas || 0) > 0 && (
                                                    <div>
                                                        <div className="flex justify-between text-[10px] font-mono text-[#7B808F] mb-1">
                                                            <span className={pct >= 90 ? 'text-[#C85558] font-semibold' : 'text-[#E7E9ED]'}>{formatarHoras(f.horas_usadas)}</span>
                                                            <span>{formatarHoras(f.vida_util_horas)}</span>
                                                        </div>
                                                        <div className="h-1.5 bg-[#111318] border border-[#262A33] rounded-full overflow-hidden">
                                                            <div className={`h-full rounded-full ${pct >= 90 ? 'bg-[#C85558]' : pct >= 70 ? 'bg-kanban-amber' : 'bg-[#4A9D74]'}`} style={{ width: `${pct}%` }} />
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>

                                {/* Desktop — Tabela padronizada */}
                                <div className="hidden md:block overflow-x-auto">
                                    <table className="w-full text-[13px] text-left">
                                        <thead className="text-[10.5px] uppercase tracking-wider text-[#6E7484] bg-[#1F232B] border-b border-[#262A33]">
                                            <tr>
                                                <th className="px-4 py-2.5 font-semibold">Ferramenta</th>
                                                <th className="px-4 py-2.5 font-semibold">Status</th>
                                                <th className="px-4 py-2.5 font-semibold">Setor / Máquina</th>
                                                <th className="px-4 py-2.5 font-semibold">Vínculo estoque</th>
                                                <th className="px-4 py-2.5 font-semibold">Vida útil</th>
                                                <th className="px-4 py-2.5 font-semibold text-right">Ações</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[#262A33]">
                                            {ferramentalFiltrado.map((f) => {
                                                const statusInfo = STATUS_FERRAMENTAL[f.status] || STATUS_FERRAMENTAL.disponivel;
                                                const pct = pctVida(f);
                                                const emAlerta = emAlertaVida(f);
                                                const sku = estoque.find((i) => i.id === (f.estoque_item_id || f.estoqueItemId));
                                                const maq = f.maquina_id ? maquinas.find((m) => m.id === f.maquina_id) : null;

                                                return (
                                                    <tr
                                                        key={f.id}
                                                        onClick={() => abrirDetalhes(f)}
                                                        className={`hover:bg-[#1F232B]/70 transition-colors cursor-pointer group ${
                                                            emAlerta ? 'bg-[rgba(201,154,74,0.04)]' : ''
                                                        }`}
                                                    >
                                                        <td className="px-4 py-2.5">
                                                            <div className="flex items-center gap-2">
                                                                <span className="font-semibold text-[#E7E9ED] group-hover:text-[#D97D3D] transition-colors">
                                                                    {f.nome}
                                                                </span>
                                                                {f.codigo && (
                                                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-kanban-amber/15 text-kanban-amber border border-kanban-amber/30">
                                                                        {f.codigo}
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <div className="text-[11px] text-[#7B808F] mt-0.5">
                                                                {f.tipo}{f.observacao ? ` · ${f.observacao}` : ''}
                                                            </div>
                                                        </td>
                                                        <td className="px-4 py-2.5 whitespace-nowrap">
                                                            <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${
                                                                f.status === 'quebrado'
                                                                    ? 'bg-[rgba(200,85,88,0.12)] text-[#C85558] border-[#C85558]/40'
                                                                    : emAlerta
                                                                        ? 'bg-[rgba(201,154,74,0.14)] text-[#C99A4A] border-[#C99A4A]/40'
                                                                        : f.status === 'em_uso'
                                                                            ? 'bg-[rgba(74,157,116,0.12)] text-[#4A9D74] border-[#4A9D74]/40'
                                                                            : 'bg-[#111318] text-[#9DA2AE] border-[#262A33]'
                                                            }`}>
                                                                {emAlerta ? 'Alerta vida útil' : statusInfo.label}
                                                            </span>
                                                        </td>
                                                        <td className="px-4 py-2.5 whitespace-nowrap text-xs">
                                                            {maq ? (
                                                                <span className="text-[#E7E9ED] font-medium inline-flex items-center gap-1">
                                                                    <Cpu className="w-3 h-3 text-[#4A9D74]" /> {maq.nome}
                                                                </span>
                                                            ) : f.setor ? (
                                                                <span className="px-1.5 py-0.5 rounded bg-[#111318] border border-[#262A33] text-[10px] font-semibold uppercase text-[#9DA2AE]">
                                                                    {labelSetorEstoque(f.setor)}
                                                                </span>
                                                            ) : (
                                                                <span className="text-[#565B68]">—</span>
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-2.5 whitespace-nowrap text-xs">
                                                            {sku ? (
                                                                <span className="text-[#4A9D74]">{sku.nome}</span>
                                                            ) : (
                                                                <span className="text-[#C99A4A]">Sem vínculo</span>
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-2.5 whitespace-nowrap">
                                                            {Number(f.vida_util_horas || 0) > 0 ? (
                                                                <div className="w-36">
                                                                    <div className="flex justify-between text-[10.5px] font-mono text-[#7B808F] mb-1">
                                                                        <span className={pct >= 90 ? 'text-[#C85558] font-semibold' : 'text-[#E7E9ED]'}>
                                                                            {formatarHoras(f.horas_usadas)}
                                                                        </span>
                                                                        <span>{formatarHoras(f.vida_util_horas)}</span>
                                                                    </div>
                                                                    <div className="h-1.5 bg-[#111318] border border-[#262A33] rounded-full overflow-hidden">
                                                                        <div
                                                                            className={`h-full rounded-full ${pct >= 90 ? 'bg-[#C85558]' : pct >= 70 ? 'bg-kanban-amber' : 'bg-[#4A9D74]'}`}
                                                                            style={{ width: `${pct}%` }}
                                                                        />
                                                                    </div>
                                                                </div>
                                                            ) : (
                                                                <span className="text-xs font-mono text-[#7B808F]">
                                                                    {formatarHoras(f.horas_usadas)} usadas
                                                                </span>
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-2.5 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                                                            <div className="inline-flex items-center gap-1">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => abrirDetalhes(f)}
                                                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] border border-[#262A33] bg-[#111318] hover:border-[#D97D3D]/50 text-[#9DA2AE] hover:text-[#E7E9ED] text-xs font-medium cursor-pointer transition-colors"
                                                                >
                                                                    <Info className="w-3.5 h-3.5" /> Gerenciar
                                                                </button>
                                                                {isAdmin && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={(e) => abrirExclusao(f, e)}
                                                                        className="p-1.5 text-[#7B808F] hover:text-[#C85558] hover:bg-[#1F232B] rounded-[6px] cursor-pointer transition-colors"
                                                                        title="Remover ferramenta (somente Gestor)"
                                                                    >
                                                                        <Trash2 className="w-3.5 h-3.5" />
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

                    {historicoFerramental.length > 0 && (
                        <section className="bg-[#181B22] border border-[#262A33] rounded-[10px] overflow-hidden">
                            <div className="px-4 py-2.5 border-b border-[#262A33] flex items-center gap-2">
                                <History className="w-3.5 h-3.5 text-[#9DA2AE]" />
                                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#9DA2AE]">Histórico recente de ferramentas</h2>
                            </div>
                            <div className="overflow-x-auto">
                                <table className="w-full text-xs text-left">
                                    <thead className="text-[10px] uppercase tracking-wider text-[#6E7484] bg-[#1F232B] border-b border-[#262A33]">
                                        <tr>
                                            <th className="px-4 py-2 font-semibold">Data</th>
                                            <th className="px-4 py-2 font-semibold">Evento</th>
                                            <th className="px-4 py-2 font-semibold">Ferramenta</th>
                                            <th className="px-4 py-2 font-semibold">Máquina / Operador</th>
                                            <th className="px-4 py-2 font-semibold text-right">Horas</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#262A33]">
                                        {historicoFerramental.slice(0, 15).map((h) => {
                                            const ev = EVENTO_STYLE[h.evento] || { label: h.evento, cls: 'text-[#C85558]' };
                                            const nomeFerr = h.ferramental_nome || nomeFerramentaPorId.get(h.ferramental_id) || 'Ferramenta removida';
                                            return (
                                                <tr key={h.id} className="hover:bg-[#1F232B]/70 transition-colors">
                                                    <td className="px-4 py-2 whitespace-nowrap font-mono text-[#7B808F]">
                                                        {formatarDataBR(h.created_at)}
                                                    </td>
                                                    <td className="px-4 py-2 whitespace-nowrap">
                                                        <span className={`font-bold uppercase text-[10px] ${ev.cls}`}>{ev.label}</span>
                                                    </td>
                                                    <td className="px-4 py-2">
                                                        <div className="font-semibold text-[#E7E9ED]">{nomeFerr}</div>
                                                        {h.observacao && <div className="text-[11px] text-[#565B68]">{h.observacao}</div>}
                                                    </td>
                                                    <td className="px-4 py-2 whitespace-nowrap text-[#9DA2AE]">
                                                        {[h.maquina_nome, h.operador_nome].filter(Boolean).join(' · ') || <span className="text-[#565B68]">—</span>}
                                                    </td>
                                                    <td className="px-4 py-2 whitespace-nowrap text-right font-mono text-[#D97D3D]">
                                                        {Number(h.horas_no_evento || 0) > 0 ? formatarHoras(h.horas_no_evento) : <span className="text-[#565B68]">—</span>}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </section>
                    )}
                </>
            ) : (
                /* ========== VISÃO PRINCIPAL: ESTOQUE DE FERRAMENTAS (TODAS / REPOR) ========== */
                <>
                    <section className="bg-[#181B22] border border-[#262A33] rounded-[10px] overflow-hidden">
                        {skusFiltrados.length === 0 ? (
                            <p className="p-8 text-xs text-[#565B68] text-center">
                                {filtroVisao === 'repor'
                                    ? 'Nenhuma ferramenta com estoque baixo no momento.'
                                    : busca
                                        ? 'Nenhuma ferramenta encontrada para essa busca.'
                                        : isAdmin
                                            ? 'Nenhuma ferramenta cadastrada no estoque. Clique em "+ Nova ferramenta" acima.'
                                            : 'Nenhuma ferramenta cadastrada no estoque. Peça ao gestor para cadastrar.'}
                            </p>
                        ) : (
                            <>
                                {/* Mobile */}
                                <div className="md:hidden divide-y divide-[#262A33]">
                                    {skusFiltrados.map((item) => {
                                        const saldo = qtdEstoque(item);
                                        const un = unidadeEstoque(item);
                                        const min = alertaEstoque(item);
                                        const baixo = precisaPedirEstoque(item);
                                        const giro = giroPorSku.get(item.id) || {};
                                        const unidadesVida = ferramentalPorSku.get(item.id) || [];
                                        return (
                                            <div key={item.id} className={`p-3.5 space-y-2.5 ${baixo ? 'border-l-2 border-l-[#C85558]' : ''}`}>
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="min-w-0">
                                                        <div className="font-semibold text-sm text-[#E7E9ED] truncate">{item.nome}</div>
                                                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                                            <span className="px-1.5 py-0.5 rounded bg-[#111318] border border-[#262A33] text-[10px] font-semibold uppercase text-[#9DA2AE]">
                                                                {labelSetorEstoque(item.setor)}
                                                            </span>
                                                            <span className="text-[11px] font-mono text-[#7B808F]">
                                                                {formatarQtdEstoque(giro.saidas30dQtd || 0, un)} {un}/mês
                                                            </span>
                                                        </div>
                                                    </div>
                                                    <div className="text-right shrink-0">
                                                        <div className={`font-mono text-base font-bold ${baixo ? 'text-[#C85558]' : 'text-[#E7E9ED]'}`}>
                                                            {formatarQtdEstoque(saldo, un)} <span className="text-xs font-normal text-[#7B808F]">{un}</span>
                                                        </div>
                                                        {min > 0 && <div className="text-[10.5px] font-mono text-[#7B808F]">mín. {formatarQtdEstoque(min, un)}</div>}
                                                    </div>
                                                </div>
                                                {unidadesVida.length > 0 && (
                                                    <div className="flex flex-wrap gap-1.5">
                                                        {unidadesVida.map((u) => (
                                                            <button key={u.id} type="button" onClick={() => abrirDetalhes(u)} className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[#262A33] bg-[#111318] text-[10.5px] font-mono text-[#9DA2AE] cursor-pointer">
                                                                <Wrench className="w-3 h-3" /> {u.codigo || u.nome}
                                                            </button>
                                                        ))}
                                                    </div>
                                                )}
                                                <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1">
                                                    <button type="button" disabled={saldo <= 0} onClick={() => setMovModal({ item, tipo: 'saida' })} className="p-1.5 rounded-[6px] border border-[#262A33] bg-[#111318] text-[#9DA2AE] disabled:opacity-40 cursor-pointer" title="Saída / Ajustar">
                                                        <ArrowUpFromLine className="w-3.5 h-3.5" />
                                                    </button>
                                                    {isAdmin && (
                                                        <>
                                                            <button type="button" onClick={() => setEditSkuItem(item)} className="p-1.5 rounded-[6px] border border-[#262A33] bg-[#111318] text-[#7B808F] cursor-pointer" title="Editar">
                                                                <Pencil className="w-3.5 h-3.5" />
                                                            </button>
                                                            <button type="button" onClick={() => setDeleteSkuItem(item)} className="p-1.5 rounded-[6px] border border-[#262A33] bg-[#111318] text-[#C85558] cursor-pointer" title="Remover">
                                                                <Trash2 className="w-3.5 h-3.5" />
                                                            </button>
                                                        </>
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
                                                <th className="px-4 py-2.5 font-semibold">Ferramenta</th>
                                                <th className="px-4 py-2.5 font-semibold">Setor</th>
                                                <th className="px-4 py-2.5 font-semibold">Situação</th>
                                                <th className="px-4 py-2.5 font-semibold">Estoque / Mín.</th>
                                                <th className="px-4 py-2.5 font-semibold">Consumo (30d)</th>
                                                <th className="px-4 py-2.5 font-semibold">Última compra</th>
                                                {isAdmin && skusFiltrados.some((i) => custoUnitarioEstoque(i) != null) && (
                                                    <th className="px-4 py-2.5 font-semibold">Custo unit.</th>
                                                )}
                                                <th className="px-4 py-2.5 font-semibold text-right">Ações</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[#262A33]">
                                            {skusFiltrados.map((item) => {
                                                const saldo = qtdEstoque(item);
                                                const un = unidadeEstoque(item);
                                                const min = alertaEstoque(item);
                                                const baixo = precisaPedirEstoque(item);
                                                const custo = custoUnitarioEstoque(item);
                                                const giro = giroPorSku.get(item.id) || {};
                                                const unidadesVida = ferramentalPorSku.get(item.id) || [];

                                                return (
                                                    <tr
                                                        key={item.id}
                                                        className={`hover:bg-[#1F232B]/70 transition-colors ${baixo ? 'bg-[rgba(200,85,88,0.04)]' : ''}`}
                                                    >
                                                        <td className="px-4 py-2.5">
                                                            <div className="font-semibold text-[#E7E9ED]">{item.nome}</div>
                                                            {item.especificacao && (
                                                                <div className="text-[11px] text-[#7B808F] mt-0.5">
                                                                    {item.especificacao}
                                                                </div>
                                                            )}
                                                            {unidadesVida.length > 0 && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => (unidadesVida.length === 1 ? abrirDetalhes(unidadesVida[0]) : setFiltroVisao('vida_util'))}
                                                                    className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#D97D3D] hover:underline cursor-pointer"
                                                                >
                                                                    <Wrench className="w-3 h-3 shrink-0" />
                                                                    <span>
                                                                        {unidadesVida.length === 1
                                                                            ? `1 unidade em vida útil (${unidadesVida[0].codigo || 'ver'})`
                                                                            : `${unidadesVida.length} unidades em vida útil →`}
                                                                    </span>
                                                                </button>
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-2.5 whitespace-nowrap align-middle">
                                                            <span className="inline-flex items-center h-[22px] px-2 rounded bg-[#111318] border border-[#262A33] text-[10px] font-semibold uppercase leading-none text-[#9DA2AE]">
                                                                {labelSetorEstoque(item.setor)}
                                                            </span>
                                                        </td>
                                                        <td className="px-4 py-2.5 whitespace-nowrap align-middle">
                                                            {baixo ? (
                                                                <span className="inline-flex items-center gap-1 h-[22px] text-[10.5px] font-semibold leading-none px-2 rounded border border-[#C85558]/40 bg-[rgba(200,85,88,0.1)] text-[#C85558]">
                                                                    <AlertTriangle className="w-3 h-3 shrink-0" /> {saldo <= 0 ? 'Zerado' : 'Repor'}
                                                                </span>
                                                            ) : (
                                                                <span className="inline-flex items-center gap-1 h-[22px] text-[10.5px] font-medium leading-none px-2 rounded border border-[#4A9D74]/30 bg-[rgba(74,157,116,0.08)] text-[#4A9D74]">
                                                                    <CheckCircle2 className="w-3 h-3 shrink-0" /> OK
                                                                </span>
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-2.5 whitespace-nowrap">
                                                            <div className={`font-mono font-semibold tabular-nums ${baixo ? 'text-[#C85558]' : 'text-[#E7E9ED]'}`}>
                                                                {formatarQtdEstoque(saldo, un)} {un}
                                                            </div>
                                                            {min > 0 && (
                                                                <div className="text-[11px] font-mono text-[#7B808F]">
                                                                    Mín. {formatarQtdEstoque(min, un)} {un}
                                                                </div>
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-2.5 whitespace-nowrap">
                                                            <div className="font-mono text-xs text-[#E7E9ED]">
                                                                {giro.saidas30dQtd > 0 ? `${formatarQtdEstoque(giro.saidas30dQtd, un)} ${un}/mês` : <span className="text-[#565B68]">—</span>}
                                                            </div>
                                                            {giro.diasAutonomia != null && (
                                                                <span className={`inline-block mt-0.5 px-1.5 py-0.5 rounded font-mono text-[10px] font-semibold ${
                                                                    giro.diasAutonomia <= 7
                                                                        ? 'bg-[rgba(201,154,74,0.14)] text-[#C99A4A] border border-[#C99A4A]/35'
                                                                        : 'bg-[#111318] text-[#4A9D74] border border-[#262A33]'
                                                                }`}>
                                                                    Dura ~{giro.diasAutonomia}d
                                                                </span>
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-2.5 whitespace-nowrap text-xs">
                                                            {giro.diasDesdeUltimaCompra != null ? (
                                                                <div>
                                                                    <div className="font-mono text-[#E7E9ED]">+{formatarQtdEstoque(giro.ultimaCompraQtd, un)} {un}</div>
                                                                    <div className="text-[11px] text-[#7B808F]">
                                                                        {textoDiasAtras(giro.diasDesdeUltimaCompra)}
                                                                        {giro.mediaDiasEntreCompras != null ? ` · ~${giro.mediaDiasEntreCompras}d` : ''}
                                                                    </div>
                                                                </div>
                                                            ) : (
                                                                <span className="text-[#565B68]">—</span>
                                                            )}
                                                        </td>
                                                        {isAdmin && skusFiltrados.some((i) => custoUnitarioEstoque(i) != null) && (
                                                            <td className="px-4 py-2.5 whitespace-nowrap font-mono text-xs text-[#9DA2AE]">
                                                                {custo != null ? `${formatarMoedaBRL(custo)}/${un}` : <span className="text-[#565B68]">—</span>}
                                                            </td>
                                                        )}
                                                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                                                            <div className="inline-flex items-center gap-1">
                                                                <button
                                                                    type="button"
                                                                    disabled={saldo <= 0}
                                                                    onClick={() => setMovModal({ item, tipo: 'saida' })}
                                                                    className="p-1.5 text-[#7B808F] hover:text-[#E7E9ED] hover:bg-[#1F232B] disabled:opacity-40 rounded-[6px] cursor-pointer disabled:cursor-not-allowed transition-colors"
                                                                    title="Movimentar estoque (saída ou ajuste)"
                                                                >
                                                                    <ArrowUpFromLine className="w-3.5 h-3.5" />
                                                                </button>
                                                                {isAdmin && (
                                                                    <>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => setEditSkuItem(item)}
                                                                            className="p-1.5 text-[#7B808F] hover:text-[#D97D3D] hover:bg-[#1F232B] rounded-[6px] cursor-pointer transition-colors"
                                                                            title="Editar ferramenta"
                                                                        >
                                                                            <Pencil className="w-3.5 h-3.5" />
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => setDeleteSkuItem(item)}
                                                                            className="p-1.5 text-[#7B808F] hover:text-[#C85558] hover:bg-[#1F232B] rounded-[6px] cursor-pointer transition-colors"
                                                                            title="Remover ferramenta"
                                                                        >
                                                                            <Trash2 className="w-3.5 h-3.5" />
                                                                        </button>
                                                                    </>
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

                    {filtroVisao === 'todas' && ferramentalSemSku.length > 0 && (
                        <section className="bg-[#181B22] border border-[#262A33] rounded-[10px] overflow-hidden">
                            <div className="px-4 py-2.5 border-b border-[#262A33] bg-[#1F232B]/70 flex items-center justify-between gap-2">
                                <span className="text-[12px] font-semibold text-[#9DA2AE]">
                                    Em controle de vida útil sem vínculo de estoque ({ferramentalSemSku.length})
                                </span>
                                <span className="text-[11px] text-[#565B68]">Clique para gerenciar ou vincular</span>
                            </div>
                            <div className="divide-y divide-[#262A33]">
                                {ferramentalSemSku.map((f) => {
                                    const statusInfo = STATUS_FERRAMENTAL[f.status] || STATUS_FERRAMENTAL.disponivel;
                                    return (
                                        <div
                                            key={f.id}
                                            onClick={() => abrirDetalhes(f)}
                                            className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-[#1F232B]/40 cursor-pointer transition-colors"
                                        >
                                            <div className="flex flex-wrap items-center gap-2 min-w-0">
                                                <span className="font-semibold text-[13px] text-[#E7E9ED] truncate">{f.nome}</span>
                                                {f.codigo && (
                                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-kanban-amber/15 text-kanban-amber border border-kanban-amber/30">
                                                        {f.codigo}
                                                    </span>
                                                )}
                                                <span className={`text-[10px] font-bold uppercase ${statusInfo.color}`}>{statusInfo.label}</span>
                                            </div>
                                            <span className="text-[11px] font-mono text-[#7B808F] shrink-0">
                                                {formatarHoras(f.horas_usadas)}{Number(f.vida_util_horas || 0) > 0 ? ` / ${formatarHoras(f.vida_util_horas)}` : ''}
                                            </span>
                                        </div>
                                    );
                                })}
                            </div>
                        </section>
                    )}
                </>
            )}

            {/* MODAL: CONTROLAR VIDA ÚTIL DE FERRAMENTA ESPECIAL */}
            <Modal
                isOpen={modalSerializar}
                onClose={() => setModalSerializar(false)}
                title="Controlar vida útil de ferramenta"
                maxWidth="max-w-lg"
            >
                <form onSubmit={handleAdd} className="space-y-3.5">
                    <p className="text-xs text-[#7B808F]">
                        Indicado para ferramentas especiais (fresas inteiriças, brocas especiais, machos). Baixa 1 unidade do estoque e passa a somar horas de corte por máquina.
                    </p>
                    <div>
                        <label className={labelCls}>Ferramenta do estoque *</label>
                        <AppSelect
                            className={inputCls}
                            value={skuId}
                            onChange={(e) => {
                                setSkuId(e.target.value);
                                const sku = skusFerramental.find((i) => i.id === e.target.value);
                                if (sku) setNome(sku.nome);
                            }}
                            required
                        >
                            <option value="">Selecione a ferramenta…</option>
                            {skusFerramental.length === 0 ? (
                                <option value="" disabled>Nenhuma ferramenta cadastrada — cadastre na aba Estoque de ferramentas</option>
                            ) : (
                                skusFerramental.map((i) => {
                                    const saldo = qtdEstoque(i);
                                    const un = unidadeEstoque(i);
                                    return (
                                        <option key={i.id} value={i.id} disabled={saldo < 1}>
                                            {i.nome} · {labelSetorEstoque(i.setor)} · {formatarQtdEstoque(saldo, un)} {un} {saldo < 1 ? '(sem saldo)' : ''}
                                        </option>
                                    );
                                })
                            )}
                        </AppSelect>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className={labelCls}>Nome desta peça (opcional)</label>
                            <input
                                className={inputCls}
                                placeholder="Ex: Fresa Ø10 #1"
                                value={nome}
                                onChange={(e) => setNome(e.target.value)}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Tipo</label>
                            <AppSelect className={inputCls} value={tipo} onChange={(e) => setTipo(e.target.value)}>
                                {TIPOS_FERRAMENTAL.map((t) => (
                                    <option key={t} value={t}>{t}</option>
                                ))}
                            </AppSelect>
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className={labelCls}>Vida útil (h) — opcional</label>
                            <input
                                type="number"
                                step="0.1"
                                min="0"
                                className={inputCls}
                                placeholder="Ex: 40"
                                value={vidaUtil}
                                onChange={(e) => setVidaUtil(e.target.value)}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Alertar restando (h)</label>
                            <input
                                type="number"
                                step="0.1"
                                min="0"
                                className={inputCls}
                                placeholder="Ex: 5"
                                value={alertaHoras}
                                onChange={(e) => setAlertaHoras(e.target.value)}
                            />
                        </div>
                    </div>
                    <label className="flex items-center gap-2 text-xs text-[#E7E9ED] font-medium cursor-pointer select-none">
                        <input
                            type="checkbox"
                            checked={registrarCodigo}
                            onChange={(e) => setRegistrarCodigo(e.target.checked)}
                            className="w-3.5 h-3.5 rounded accent-[#D97D3D]"
                        />
                        Registrar código / rastreio individual
                    </label>
                    {registrarCodigo && (
                        <div className="space-y-2 p-3 bg-[#111318] border border-[#262A33] rounded-[8px]">
                            <input
                                className={inputCls}
                                placeholder="Código / ID (Ex: T-104 / FR-009)"
                                value={codigo}
                                onChange={(e) => setCodigo(e.target.value)}
                            />
                            <input
                                className={inputCls}
                                placeholder="Observação (opcional)"
                                value={motivoCodigo}
                                onChange={(e) => setMotivoCodigo(e.target.value)}
                            />
                        </div>
                    )}
                    <div className="flex justify-end gap-2 pt-2 border-t border-[#262A33]">
                        <Button type="button" variant="secondary" size="sm" onClick={() => setModalSerializar(false)}>
                            Cancelar
                        </Button>
                        <Button type="submit" variant="primary" size="sm" disabled={salvandoSerializacao}>
                            <Plus className="w-3.5 h-3.5 mr-1 inline" />
                            {salvandoSerializacao ? 'Iniciando controle...' : 'Iniciar controle (-1 estoque)'}
                        </Button>
                    </div>
                </form>
            </Modal>

            {/* MODAL: REGISTRAR QUEBRA */}
            <Modal
                isOpen={modalQuebra}
                onClose={() => setModalQuebra(false)}
                title="Registrar quebra de ferramenta"
                maxWidth="max-w-md"
            >
                <form onSubmit={handleQuebra} className="space-y-3.5">
                    <p className="text-xs text-[#7B808F]">
                        Marca a ferramenta física como quebrada e grava a ocorrência no histórico da ferramentaria.
                    </p>
                    <div>
                        <label className={labelCls}>Ferramenta *</label>
                        <AppSelect
                            className={inputCls}
                            value={quebraId}
                            onChange={(e) => {
                                const id = e.target.value;
                                setQuebraId(id);
                                const ferr = ferramental.find((f) => f.id === id);
                                if (ferr?.maquina_id) setQuebraMaquina(ferr.maquina_id);
                            }}
                            required
                        >
                            <option value="">Selecione a ferramenta…</option>
                            {ferramental.filter((f) => f.status !== 'quebrado').map((f) => (
                                <option key={f.id} value={f.id}>
                                    {f.nome}{f.codigo ? ` [${f.codigo}]` : ''} ({f.tipo})
                                </option>
                            ))}
                        </AppSelect>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className={labelCls}>Máquina *</label>
                            <AppSelect
                                className={inputCls}
                                value={quebraMaquina}
                                onChange={(e) => setQuebraMaquina(e.target.value)}
                                required
                            >
                                <option value="">Máquina…</option>
                                {maquinasDisponiveisAloc.map((m) => (
                                    <option key={m.id} value={m.id}>{m.nome}</option>
                                ))}
                            </AppSelect>
                        </div>
                        <div>
                            <label className={labelCls}>Operador *</label>
                            <AppSelect
                                className={inputCls}
                                value={quebraOperador}
                                onChange={(e) => setQuebraOperador(e.target.value)}
                                required
                            >
                                <option value="">Operador…</option>
                                {operadores.map((op) => (
                                    <option key={op.id} value={op.nome}>{op.nome}</option>
                                ))}
                            </AppSelect>
                        </div>
                    </div>
                    <div>
                        <label className={labelCls}>Observação (opcional)</label>
                        <textarea
                            className={`${inputCls} min-h-[70px]`}
                            placeholder="Ex: quebrou inserto no acabamento OP20"
                            value={quebraObs}
                            onChange={(e) => setQuebraObs(e.target.value)}
                        />
                    </div>
                    <div className="flex justify-end gap-2 pt-2 border-t border-[#262A33]">
                        <Button type="button" variant="secondary" size="sm" onClick={() => setModalQuebra(false)}>
                            Cancelar
                        </Button>
                        <Button type="submit" variant="danger" size="sm" disabled={salvandoQuebra}>
                            {salvandoQuebra ? 'Salvando...' : 'Confirmar quebra'}
                        </Button>
                    </div>
                </form>
            </Modal>

            {/* MODAL UNIFICADO: NOVA ENTRADA (FERRAMENTA JÁ CADASTRADA OU NOVO CADASTRO) */}
            <Modal
                isOpen={modalNovoSku}
                onClose={() => setModalNovoSku(false)}
                title="Nova entrada de ferramenta"
                maxWidth="max-w-lg"
            >
                <div className="space-y-4">
                    {/* Seletor: Já cadastrada vs Novo cadastro */}
                    <div className="grid grid-cols-2 gap-1 p-1 bg-[#111318] border border-[#262A33] rounded-[8px]">
                        <button
                            type="button"
                            disabled={skusFerramental.length === 0}
                            onClick={() => { setModoNovaEntradaSku('existente'); setErroEntradaSku(''); }}
                            className={`py-1.5 px-2.5 rounded-[6px] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                                modoNovaEntradaSku === 'existente'
                                    ? 'bg-[#D97D3D] text-[#111318]'
                                    : 'text-[#7B808F] hover:text-[#E7E9ED]'
                            }`}
                        >
                            Ferramenta já cadastrada ({skusFerramental.length})
                        </button>
                        <button
                            type="button"
                            onClick={() => { setModoNovaEntradaSku('novo'); setErroEntradaSku(''); }}
                            className={`py-1.5 px-2.5 rounded-[6px] text-xs font-semibold transition-colors cursor-pointer ${
                                modoNovaEntradaSku === 'novo'
                                    ? 'bg-[#D97D3D] text-[#111318]'
                                    : 'text-[#7B808F] hover:text-[#E7E9ED]'
                            }`}
                        >
                            + Novo cadastro
                        </button>
                    </div>

                    {modoNovaEntradaSku === 'existente' ? (
                        <form onSubmit={handleRegistrarEntradaSkuExistente} className="space-y-3.5">
                            <div>
                                <label className={labelCls}>Ferramenta *</label>
                                <AppSelect
                                    value={entradaSkuId}
                                    onChange={(e) => { setEntradaSkuId(e.target.value); setErroEntradaSku(''); }}
                                    sheetTitle="Selecionar ferramenta"
                                    className={inputCls}
                                    required
                                >
                                    <option value="" disabled>Selecione a ferramenta...</option>
                                    {skusFerramental.map((i) => {
                                        const un = unidadeEstoque(i);
                                        const s = qtdEstoque(i);
                                        return (
                                            <option key={i.id} value={i.id}>
                                                {i.nome} · {labelSetorEstoque(i.setor)} ({formatarQtdEstoque(s, un)} {un})
                                            </option>
                                        );
                                    })}
                                </AppSelect>
                            </div>

                            {(() => {
                                const un = unidadeEstoque(entradaSkuObj);
                                const atual = qtdEstoque(entradaSkuObj);
                                const qtd = Number(String(entradaSkuQtd || '').replace(',', '.')) || 0;
                                const final = Math.round((atual + Math.max(0, qtd)) * 1000) / 1000;
                                return (
                                    <div className="grid grid-cols-2 gap-3">
                                        <div>
                                            <label className={labelCls}>Quantidade {entradaSkuObj ? `(${un})` : ''} *</label>
                                            <input
                                                type="number"
                                                min="1"
                                                step="1"
                                                value={entradaSkuQtd}
                                                onChange={(e) => setEntradaSkuQtd(e.target.value)}
                                                placeholder="Ex: 10"
                                                className={`${inputCls} font-mono`}
                                                required
                                            />
                                        </div>
                                        <div>
                                            <label className={labelCls}>Estoque após</label>
                                            <div className="px-3 py-2 bg-[#111318] border border-[#262A33] rounded-[7px] text-sm font-mono">
                                                {entradaSkuObj ? (
                                                    <>
                                                        <span className="text-[#7B808F]">{formatarQtdEstoque(atual, un)}</span>
                                                        <span className="text-[#565B68] mx-1.5">→</span>
                                                        <span className="text-[#4A9D74] font-semibold">
                                                            {formatarQtdEstoque(final, un)} {un}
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
                                    <AppSelect value={entradaSkuMotivo} onChange={(e) => setEntradaSkuMotivo(e.target.value)} className={inputCls}>
                                        <option value="Compra / recebimento">Compra / recebimento</option>
                                        <option value="Devolução da produção">Devolução da produção</option>
                                        <option value="Ajuste de inventário">Ajuste de inventário</option>
                                    </AppSelect>
                                </div>
                                <div>
                                    <label className={labelCls}>Observação (opcional)</label>
                                    <input
                                        type="text"
                                        value={entradaSkuObs}
                                        onChange={(e) => setEntradaSkuObs(e.target.value)}
                                        placeholder="Ex: NF 1234"
                                        className={inputCls}
                                    />
                                </div>
                            </div>

                            {erroEntradaSku && (
                                <p className="text-xs text-[#C85558] bg-[rgba(200,85,88,0.1)] border border-[#C85558]/30 rounded-lg px-3 py-2 font-semibold">
                                    {erroEntradaSku}
                                </p>
                            )}

                            <div className="flex justify-end gap-2 pt-2 border-t border-[#262A33]">
                                <Button type="button" variant="secondary" size="sm" onClick={() => setModalNovoSku(false)}>
                                    Cancelar
                                </Button>
                                <Button type="submit" variant="primary" size="sm" disabled={salvandoSku || !entradaSkuId || !entradaSkuQtd}>
                                    <ArrowDownToLine className="w-3.5 h-3.5 mr-1 inline" />
                                    {salvandoSku ? 'Salvando...' : 'Confirmar entrada'}
                                </Button>
                            </div>
                        </form>
                    ) : (
                <form onSubmit={handleAddSku} className="space-y-3.5">
                    <p className="text-xs text-[#7B808F]">
                        Cadastre insertos, pastilhas, brocas ou fresas no estoque. Para ferramentas especiais, ative o controle de vida útil abaixo.
                    </p>
                    <div>
                        <label className={labelCls}>Nome da ferramenta *</label>
                        <input
                            className={inputCls}
                            placeholder="Ex: Inserto APMT 1604 ou Fresa Topo Ø10mm Metal Duro"
                            value={novoSkuNome}
                            onChange={(e) => setNovoSkuNome(e.target.value)}
                            required
                            autoFocus
                        />
                        {skuDuplicadoExato && (
                            <div className="mt-2 p-2.5 rounded-lg bg-[rgba(200,85,88,0.1)] border border-[#C85558]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                <span className="text-xs text-[#C85558]">
                                    <strong>{skuDuplicadoExato.nome}</strong> já está cadastrada neste setor (saldo:{' '}
                                    <span className="font-mono font-semibold">{formatarQtdEstoque(qtdEstoque(skuDuplicadoExato), unidadeEstoque(skuDuplicadoExato))} {unidadeEstoque(skuDuplicadoExato)}</span>).
                                </span>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setModoNovaEntradaSku('existente');
                                        setEntradaSkuId(skuDuplicadoExato.id);
                                        setEntradaSkuQtd('');
                                    }}
                                    className="px-2.5 py-1.5 rounded-[6px] bg-[#D97D3D] hover:bg-[#c46d32] text-[#111318] text-[11px] font-semibold shrink-0 cursor-pointer"
                                >
                                    Dar entrada nela
                                </button>
                            </div>
                        )}
                        {!skuDuplicadoExato && skusParecidos.length > 0 && (
                            <div className="mt-2 p-2.5 rounded-lg bg-[rgba(201,154,74,0.1)] border border-[#C99A4A]/35 space-y-1.5">
                                <p className="text-[11px] font-semibold text-[#C99A4A]">Já existe ferramenta parecida — é alguma destas?</p>
                                <div className="flex flex-wrap gap-1.5">
                                    {skusParecidos.map((sim) => (
                                        <button
                                            key={sim.id}
                                            type="button"
                                            onClick={() => {
                                                setModoNovaEntradaSku('existente');
                                                setEntradaSkuId(sim.id);
                                                setEntradaSkuQtd('');
                                            }}
                                            className="px-2 py-1 rounded-[5px] bg-[#111318] border border-[#C99A4A]/40 text-[11px] text-[#E7E9ED] hover:border-[#D97D3D] cursor-pointer"
                                        >
                                            {sim.nome} ({formatarQtdEstoque(qtdEstoque(sim), unidadeEstoque(sim))} {unidadeEstoque(sim)})
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                    <div className="grid grid-cols-3 gap-2.5">
                        <div>
                            <label className={labelCls}>Setor</label>
                            <AppSelect className={inputCls} value={novoSkuSetor} onChange={(e) => setNovoSkuSetor(e.target.value)}>
                                <option value="CNC">CNC</option>
                                <option value="TORNO">Torno</option>
                                <option value="CONVENCIONAL">Máquinas Convencionais</option>
                            </AppSelect>
                        </div>
                        <div>
                            <label className={labelCls}>Qtd inicial</label>
                            <input
                                type="number"
                                min="0"
                                step="1"
                                className={`${inputCls} font-mono`}
                                value={novoSkuQtd}
                                onChange={(e) => setNovoSkuQtd(e.target.value)}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Alerta mín.</label>
                            <input
                                type="number"
                                min="0"
                                step="1"
                                className={`${inputCls} font-mono`}
                                value={novoSkuMin}
                                onChange={(e) => setNovoSkuMin(e.target.value)}
                            />
                        </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className={labelCls}>Especificação (opcional)</label>
                            <input
                                className={inputCls}
                                placeholder="Ex: 4 cortes · haste Ø10"
                                value={novoSkuEsp}
                                onChange={(e) => setNovoSkuEsp(e.target.value)}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Custo unitário R$ (opcional)</label>
                            <input
                                type="number"
                                min="0"
                                step="0.01"
                                className={`${inputCls} font-mono`}
                                placeholder="0,00"
                                value={novoSkuCusto}
                                onChange={(e) => setNovoSkuCusto(e.target.value)}
                            />
                        </div>
                    </div>

                    {/* Opção: Controlar vida útil em horas (ferramenta especial) */}
                    <div className={`rounded-[8px] border p-3 transition-colors ${
                        controlarVidaNovoSku
                            ? 'border-kanban-amber/45 bg-[rgba(217,125,61,0.06)]'
                            : 'border-[#262A33] bg-[#111318]'
                    }`}>
                        <label className="flex items-start gap-2.5 cursor-pointer select-none">
                            <input
                                type="checkbox"
                                checked={controlarVidaNovoSku}
                                onChange={(e) => setControlarVidaNovoSku(e.target.checked)}
                                className="mt-0.5 w-3.5 h-3.5 rounded accent-[#D97D3D]"
                            />
                            <div>
                                <div className="text-xs font-semibold text-[#E7E9ED]">
                                    Controlar vida útil em horas (ferramenta especial)
                                </div>
                                <div className="text-[11px] text-[#7B808F] mt-0.5">
                                    Indicado para fresas inteiriças, brocas especiais e machos. Retira 1 un. do saldo inicial para acompanhar horas de corte, máquina e reafiação.
                                </div>
                            </div>
                        </label>

                        {controlarVidaNovoSku && (
                            <div className="mt-3 pt-3 border-t border-[#262A33] space-y-2.5">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    <div>
                                        <label className={labelCls}>Tipo</label>
                                        <AppSelect className={inputCls} value={novoSkuTipo} onChange={(e) => setNovoSkuTipo(e.target.value)}>
                                            {TIPOS_FERRAMENTAL.map((t) => <option key={t} value={t}>{t}</option>)}
                                        </AppSelect>
                                    </div>
                                    <div>
                                        <label className={labelCls}>Código individual (opcional)</label>
                                        <input
                                            className={inputCls}
                                            placeholder="Ex: FR-001"
                                            value={novoSkuCodigo}
                                            onChange={(e) => setNovoSkuCodigo(e.target.value)}
                                        />
                                    </div>
                                </div>
                                <div className="grid grid-cols-2 gap-2.5">
                                    <div>
                                        <label className={labelCls}>Vida útil (h) — opcional</label>
                                        <input
                                            type="number"
                                            min="0"
                                            step="0.5"
                                            className={`${inputCls} font-mono`}
                                            placeholder="Ex: 40"
                                            value={novoSkuVida}
                                            onChange={(e) => setNovoSkuVida(e.target.value)}
                                        />
                                    </div>
                                    <div>
                                        <label className={labelCls}>Alertar restando (h)</label>
                                        <input
                                            type="number"
                                            min="0"
                                            step="0.5"
                                            className={`${inputCls} font-mono`}
                                            placeholder="Ex: 5"
                                            value={novoSkuAlertaVida}
                                            onChange={(e) => setNovoSkuAlertaVida(e.target.value)}
                                        />
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="flex justify-end gap-2 pt-2 border-t border-[#262A33]">
                        <Button type="button" variant="secondary" size="sm" onClick={() => setModalNovoSku(false)}>
                            Cancelar
                        </Button>
                        <Button type="submit" variant="primary" size="sm" disabled={salvandoSku || !!skuDuplicadoExato}>
                            <Plus className="w-3.5 h-3.5 mr-1 inline" />
                            {salvandoSku ? 'Salvando...' : 'Salvar ferramenta'}
                        </Button>
                    </div>
                </form>
                    )}
                </div>
            </Modal>

            {/* MODAL DE DETALHES + CICLO DE VIDA DA FERRAMENTA */}
            <Modal
                isOpen={!!selectedTool}
                onClose={() => setSelectedToolId(null)}
                title={selectedTool ? `${selectedTool.nome}${selectedTool.codigo ? ` · ${selectedTool.codigo}` : ''}` : ''}
                maxWidth="max-w-2xl"
            >
                {selectedTool && (
                    <div className="space-y-4">
                        {/* 1. Resumo compacto em 2 colunas: Localização + Vida útil */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div className="bg-[#111318] border border-[#262A33] rounded-[8px] p-3 space-y-1.5">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[#7B808F]">
                                        {selectedTool.tipo} · Localização
                                    </span>
                                    <span className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded border ${
                                        selectedTool.status === 'quebrado'
                                            ? 'bg-[rgba(200,85,88,0.12)] text-[#C85558] border-[#C85558]/40'
                                            : selectedTool.status === 'em_uso'
                                                ? 'bg-[rgba(74,157,116,0.12)] text-[#4A9D74] border-[#4A9D74]/40'
                                                : 'bg-[#181B22] text-[#9DA2AE] border-[#262A33]'
                                    }`}>
                                        {STATUS_FERRAMENTAL[selectedTool.status]?.label || selectedTool.status}
                                    </span>
                                </div>
                                <div className="text-sm font-semibold text-[#E7E9ED] flex items-center gap-1.5">
                                    <Cpu className="w-3.5 h-3.5 text-[#7B808F] shrink-0" />
                                    <span className="truncate">{maquinaAlocada?.nome || 'Ferramentaria'}</span>
                                </div>
                                {osAtivaNaMaquina ? (
                                    <div className="text-[11px] text-[#9DA2AE] truncate">
                                        O.S. <strong className="text-[#E7E9ED]">{osAtivaNaMaquina.codigo_peca}</strong> · {osAtivaNaMaquina.status}
                                        {osAtivaNaMaquina.operador_atual ? ` · ${osAtivaNaMaquina.operador_atual}` : ''}
                                    </div>
                                ) : (
                                    <div className="text-[11px] text-[#565B68]">Sem O.S. ativa no momento</div>
                                )}
                            </div>

                            <div className="bg-[#111318] border border-[#262A33] rounded-[8px] p-3 flex flex-col justify-between gap-2">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[#7B808F]">
                                        Vida útil
                                    </span>
                                    {Number(selectedTool.vida_util_horas || 0) > 0 && (
                                        <span className="text-[10.5px] font-mono text-[#7B808F]">
                                            {Math.round(pctVida(selectedTool))}%
                                        </span>
                                    )}
                                </div>
                                {Number(selectedTool.vida_util_horas || 0) > 0 ? (
                                    <div className="space-y-1.5">
                                        <div className="flex items-baseline justify-between text-xs font-mono">
                                            <span className="text-base font-semibold text-[#E7E9ED]">{formatarHoras(selectedTool.horas_usadas)}</span>
                                            <span className="text-[#7B808F]">de {formatarHoras(selectedTool.vida_util_horas)}</span>
                                        </div>
                                        <div className="h-1.5 bg-[#181B22] rounded-full overflow-hidden border border-[#262A33]">
                                            <div
                                                className={`h-full rounded-full ${pctVida(selectedTool) >= 90 ? 'bg-[#C85558]' : pctVida(selectedTool) >= 70 ? 'bg-[#D97D3D]' : 'bg-[#4A9D74]'}`}
                                                style={{ width: `${pctVida(selectedTool)}%` }}
                                            />
                                        </div>
                                    </div>
                                ) : (
                                    <div className="text-base font-mono font-semibold text-[#E7E9ED]">
                                        {formatarHoras(selectedTool.horas_usadas)} <span className="text-xs font-normal text-[#7B808F]">usadas (sem limite)</span>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* 2. Faixa discreta de vínculo com estoque (somente se não vinculada) */}
                        {!(selectedTool.estoque_item_id || selectedTool.estoqueItemId) && skusFerramental.length > 0 && (
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2 rounded-[8px] bg-[#111318] border border-[#C99A4A]/30">
                                <span className="text-[11px] font-medium text-[#C99A4A] shrink-0">
                                    Sem vínculo de estoque:
                                </span>
                                <AppSelect
                                    className="px-2.5 py-1 border border-[#333844] bg-[#181B22] rounded-[6px] text-xs text-[#E7E9ED] sm:w-64"
                                    defaultValue=""
                                    onChange={async (e) => {
                                        if (!e.target.value) return;
                                        try {
                                            await vincularFerramentalAoSku(selectedTool.id, e.target.value);
                                            notificarApp('Ferramenta vinculada ao estoque.', 'sucesso');
                                        } catch (err) {
                                            notificarApp(err.message || 'Não foi possível vincular ao estoque.');
                                        }
                                    }}
                                >
                                    <option value="">Vincular a um item (sem baixar saldo)…</option>
                                    {skusFerramental.map((i) => (
                                        <option key={i.id} value={i.id}>{i.nome} · {labelSetorEstoque(i.setor)}</option>
                                    ))}
                                </AppSelect>
                            </div>
                        )}

                        {/* 3. Barra de ações em uma linha */}
                        <div className="flex flex-wrap items-center gap-1.5">
                            {selectedTool.status === 'disponivel' && (
                                <button
                                    type="button"
                                    onClick={() => setModoAcao(modoAcao === 'alocar' ? null : 'alocar')}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[7px] text-xs font-semibold bg-[#4A9D74]/15 text-[#4A9D74] border border-[#4A9D74]/40 hover:bg-[#4A9D74]/25 cursor-pointer transition-colors"
                                >
                                    <Cpu className="w-3.5 h-3.5" /> Alocar na máquina
                                </button>
                            )}
                            {selectedTool.status === 'em_uso' && (
                                <button
                                    type="button"
                                    disabled={salvandoAcao}
                                    onClick={handleDevolver}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[7px] text-xs font-semibold bg-[#1F232B] text-[#E7E9ED] border border-[#333844] hover:border-[#9DA2AE] cursor-pointer disabled:opacity-50 transition-colors"
                                >
                                    <ArrowRightLeft className="w-3.5 h-3.5" /> Devolver
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => setModoAcao(modoAcao === 'reafiar' ? null : 'reafiar')}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[7px] text-xs font-semibold bg-kanban-amber/15 text-kanban-amber border border-kanban-amber/40 hover:bg-kanban-amber/25 cursor-pointer transition-colors"
                                title="Registra a reafiação no histórico e zera o contador para um novo ciclo"
                            >
                                <RotateCcw className="w-3.5 h-3.5" /> {selectedTool.status === 'quebrado' ? 'Recuperar / Reafiar' : 'Reafiar'}
                            </button>
                            {selectedTool.status !== 'quebrado' && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        const tool = selectedTool;
                                        setSelectedToolId(null);
                                        abrirModalQuebra(tool);
                                    }}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[7px] text-xs font-semibold bg-[rgba(200,85,88,0.12)] text-[#C85558] border border-[#C85558]/40 hover:bg-[rgba(200,85,88,0.2)] cursor-pointer transition-colors"
                                >
                                    <AlertTriangle className="w-3.5 h-3.5" /> Quebra
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => setModoAcao(modoAcao === 'editar' ? null : 'editar')}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[7px] text-xs font-semibold bg-[#111318] text-[#9DA2AE] border border-[#262A33] hover:text-[#E7E9ED] hover:border-[#333844] cursor-pointer transition-colors ml-auto"
                            >
                                <Pencil className="w-3.5 h-3.5" /> Editar
                            </button>
                        </div>

                        {/* Formulários inline da ação selecionada */}
                        {modoAcao === 'alocar' && (
                            <form onSubmit={handleAlocar} className="p-3 rounded-[8px] bg-[#111318] border border-[#4A9D74]/35 space-y-2.5">
                                <p className="text-xs font-semibold text-[#4A9D74]">Alocar em máquina (passa a somar horas de corte)</p>
                                <div className="grid grid-cols-2 gap-2.5">
                                    <AppSelect value={alocarMaqId} onChange={(e) => setAlocarMaqId(e.target.value)} required className={inputCls}>
                                        <option value="">Máquina...</option>
                                        {maquinasDisponiveisAloc.map((m) => (
                                            <option key={m.id} value={m.id}>{m.nome}</option>
                                        ))}
                                    </AppSelect>
                                    <AppSelect value={alocarOp} onChange={(e) => setAlocarOp(e.target.value)} className={inputCls}>
                                        <option value="">Operador (opcional)</option>
                                        {operadores.map((o) => (
                                            <option key={o.id} value={o.nome}>{o.nome}</option>
                                        ))}
                                    </AppSelect>
                                </div>
                                <div className="flex justify-end gap-2">
                                    <button type="button" onClick={() => setModoAcao(null)} className="px-3 py-1.5 text-xs text-[#7B808F] cursor-pointer">Cancelar</button>
                                    <button type="submit" disabled={salvandoAcao} className="px-3 py-1.5 rounded-[7px] text-xs font-semibold bg-[#4A9D74] text-[#111318] cursor-pointer disabled:opacity-50">
                                        Confirmar alocação
                                    </button>
                                </div>
                            </form>
                        )}

                        {modoAcao === 'reafiar' && (
                            <form onSubmit={handleReafiar} className="p-3 rounded-[8px] bg-[#111318] border border-kanban-amber/35 space-y-2.5">
                                <p className="text-xs font-semibold text-kanban-amber">Registrar reafiação (salva horas do ciclo no histórico e inicia novo relógio)</p>
                                <div className="grid grid-cols-2 gap-2.5">
                                    <input
                                        type="number"
                                        step="0.1"
                                        min="0"
                                        value={reafiarVida}
                                        onChange={(e) => setReafiarVida(e.target.value)}
                                        placeholder="Nova vida útil (h) opcional"
                                        className={inputCls}
                                    />
                                    <AppSelect value={reafiarOp} onChange={(e) => setReafiarOp(e.target.value)} className={inputCls}>
                                        <option value="">Responsável (opcional)</option>
                                        {operadores.map((o) => (
                                            <option key={o.id} value={o.nome}>{o.nome}</option>
                                        ))}
                                    </AppSelect>
                                </div>
                                <input
                                    type="text"
                                    value={reafiarObs}
                                    onChange={(e) => setReafiarObs(e.target.value)}
                                    placeholder="Observação (ex: 1ª reafiação externa)"
                                    className={inputCls}
                                />
                                <div className="flex justify-end gap-2">
                                    <button type="button" onClick={() => setModoAcao(null)} className="px-3 py-1.5 text-xs text-[#7B808F] cursor-pointer">Cancelar</button>
                                    <button type="submit" disabled={salvandoAcao} className="px-3 py-1.5 rounded-[7px] text-xs font-semibold bg-[#D97D3D] text-[#111318] cursor-pointer disabled:opacity-50">
                                        Confirmar reafiação
                                    </button>
                                </div>
                            </form>
                        )}

                        {modoAcao === 'editar' && (
                            <form onSubmit={handleSalvarEdicao} className="p-3 rounded-[8px] bg-[#111318] border border-[#333844] space-y-2.5">
                                <div className="grid grid-cols-2 gap-2.5">
                                    <input type="text" value={editNome} onChange={(e) => setEditNome(e.target.value)} required placeholder="Nome" className={inputCls} />
                                    <AppSelect value={editTipo} onChange={(e) => setEditTipo(e.target.value)} className={inputCls}>
                                        {TIPOS_FERRAMENTAL.map((t) => <option key={t} value={t}>{t}</option>)}
                                    </AppSelect>
                                    <input type="text" value={editCodigo} onChange={(e) => setEditCodigo(e.target.value)} placeholder="Código / ID" className={inputCls} />
                                    <input type="text" value={editObs} onChange={(e) => setEditObs(e.target.value)} placeholder="Observação" className={inputCls} />
                                    <input type="number" step="0.1" min="0" value={editVida} onChange={(e) => setEditVida(e.target.value)} placeholder="Vida útil (h)" className={inputCls} />
                                    <input type="number" step="0.1" min="0" value={editAlerta} onChange={(e) => setEditAlerta(e.target.value)} placeholder="Alerta restando (h)" className={inputCls} />
                                </div>
                                <div className="flex justify-end gap-2">
                                    <button type="button" onClick={() => setModoAcao(null)} className="px-3 py-1.5 text-xs text-[#7B808F] cursor-pointer">Cancelar</button>
                                    <button type="submit" disabled={salvandoAcao} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[7px] text-xs font-semibold bg-[#D97D3D] text-[#111318] cursor-pointer disabled:opacity-50">
                                        <CheckCircle2 className="w-3.5 h-3.5" /> Salvar
                                    </button>
                                </div>
                            </form>
                        )}

                        {/* 4. Histórico compacto */}
                        <div className="border border-[#262A33] rounded-[8px] bg-[#111318] overflow-hidden">
                            <div className="px-3 py-2 border-b border-[#262A33] bg-[#1F232B] flex items-center justify-between">
                                <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#6E7484] flex items-center gap-1.5">
                                    <History className="w-3 h-3" /> Histórico ({historicoDaFerramenta.length})
                                </span>
                            </div>
                            {historicoDaFerramenta.length === 0 ? (
                                <p className="text-xs text-[#565B68] text-center py-6">Nenhum evento registrado para esta ferramenta.</p>
                            ) : (
                                <div className="divide-y divide-[#262A33] max-h-48 overflow-y-auto">
                                    {historicoDaFerramenta.map((h) => {
                                        const ev = EVENTO_STYLE[h.evento] || { label: h.evento, cls: 'text-[#C85558]' };
                                        return (
                                            <div key={h.id} className="px-3 py-2 text-xs flex items-start justify-between gap-2">
                                                <div className="min-w-0">
                                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                                        <span className={`font-bold uppercase text-[10px] ${ev.cls}`}>{ev.label}</span>
                                                        {h.maquina_nome && <span className="text-[#E7E9ED]">{h.maquina_nome}</span>}
                                                        {h.operador_nome && <span className="text-[#7B808F]">· {h.operador_nome}</span>}
                                                        {Number(h.horas_no_evento || 0) > 0 && (
                                                            <span className="text-[#D97D3D] font-mono">· {formatarHoras(h.horas_no_evento)}</span>
                                                        )}
                                                    </div>
                                                    {h.observacao && <div className="text-[11px] text-[#7B808F] mt-0.5">{h.observacao}</div>}
                                                </div>
                                                <span className="text-[11px] font-mono text-[#565B68] shrink-0">
                                                    {formatarDataBR(h.created_at)}
                                                </span>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </Modal>

            {/* MODAL CONFIRMAR EXCLUSÃO DE PEÇA FÍSICA */}
            <Modal
                isOpen={!!toolParaDeletar}
                onClose={() => setToolParaDeletar(null)}
                title="Remover ferramenta"
                maxWidth="max-w-md"
                noScroll
            >
                {toolParaDeletar && (
                    <div className="space-y-4">
                        <p className="text-sm text-[#E7E9ED]">
                            Deseja remover <strong className="text-white">{toolParaDeletar.nome}</strong> do inventário de ferramental?
                        </p>
                        {toolParaDeletar.estoque_item_id && toolParaDeletar.status !== 'quebrado' && (
                            <label className="flex items-start gap-2.5 p-3 rounded-lg bg-[#111318] border border-[#262A33] text-xs text-[#E7E9ED] cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={devolverAoEstoque}
                                    onChange={(e) => setDevolverAoEstoque(e.target.checked)}
                                    className="mt-0.5 accent-[#4A9D74]"
                                />
                                <span>
                                    <strong>Devolver 1 unidade ao estoque</strong> (registra entrada no SKU vinculado). Desmarque se a ferramenta foi descartada.
                                </span>
                            </label>
                        )}
                        {toolParaDeletar.estoque_item_id && toolParaDeletar.status === 'quebrado' && (
                            <p className="text-xs text-[#7B808F] bg-[#111318] border border-[#262A33] rounded-lg p-3">
                                Ferramenta marcada como quebrada não pode voltar para o saldo bom do estoque.
                            </p>
                        )}
                        <div className="flex justify-end gap-2 pt-1">
                            <Button type="button" variant="secondary" size="sm" onClick={() => setToolParaDeletar(null)}>
                                Cancelar
                            </Button>
                            <Button type="button" variant="danger" size="sm" onClick={handleConfirmDeleteTool}>
                                Remover
                            </Button>
                        </div>
                    </div>
                )}
            </Modal>

            {/* MODAIS REUTILIZADOS PARA SKUs DE FERRAMENTAS */}
            <MovimentarEstoqueModal
                isOpen={!!movModal}
                onClose={() => setMovModal(null)}
                item={movModal?.item || null}
                tipoInicial={movModal?.tipo || 'entrada'}
            />
            <EditEstoqueModal
                isOpen={!!editSkuItem}
                onClose={() => setEditSkuItem(null)}
                item={editSkuItem}
            />
            <ConfirmDeleteEstoqueModal
                isOpen={!!deleteSkuItem}
                onClose={() => setDeleteSkuItem(null)}
                onConfirm={handleConfirmDeleteSku}
                itemName={deleteSkuItem?.nome || ''}
                saldoTexto={deleteSkuItem ? `${formatarQtdEstoque(qtdEstoque(deleteSkuItem), unidadeEstoque(deleteSkuItem))} ${unidadeEstoque(deleteSkuItem)}` : ''}
                bloqueioMotivo={bloqueioDeleteSku}
            />
        </div>
    );
}
