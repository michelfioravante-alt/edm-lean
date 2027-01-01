import React, { useState, useEffect, useMemo } from 'react';
import AppSelect from '../components/common/AppSelect';
import { useAppStore } from '../store/useAppStore';
import { useAuthStore } from '../store/useAuthStore';
import Button from '../components/common/Button';
import Modal from '../components/common/Modal';
import {
    Plus, Wrench, AlertTriangle, Trash2, History, MapPin, User, Cpu, Info,
    Clock, RotateCcw, ArrowRightLeft, Pencil, Search, CheckCircle2,
} from 'lucide-react';
import { TIPOS_FERRAMENTAL, STATUS_FERRAMENTAL } from '../constants/cncProcess';
import { formatarDataBR, formatarHoras } from '../utils/formatters';
import {
    SETORES_FERRAMENTAL,
    estoqueParaFerramental,
    formatarQtdEstoque,
    labelSetorEstoque,
    qtdEstoque,
    setorPermiteFerramental,
    unidadeEstoque,
} from '../utils/estoque';

const EVENTO_STYLE = {
    serializacao: { label: 'Serialização', cls: 'text-[#6C8AE4]' },
    quebra: { label: 'Quebra', cls: 'text-[#C85558]' },
    alocacao: { label: 'Alocação', cls: 'text-[#4A9D74]' },
    devolucao: { label: 'Devolução', cls: 'text-[#9DA2AE]' },
    reafiacao: { label: 'Reafiação', cls: 'text-[#D97D3D]' },
};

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
        notificarApp,
    } = useAppStore();

    const skusFerramental = estoqueParaFerramental(estoque);
    const maquinasUsinagem = (maquinas || []).filter((m) =>
        SETORES_FERRAMENTAL.includes(m.setor || m.tipo || 'CNC'),
    );

    const [nome, setNome] = useState('');
    const [skuId, setSkuId] = useState('');
    const [tipo, setTipo] = useState('Fresa');
    const [registrarCodigo, setRegistrarCodigo] = useState(false);
    const [codigo, setCodigo] = useState('');
    const [motivoCodigo, setMotivoCodigo] = useState('');
    const [vidaUtil, setVidaUtil] = useState('');
    const [alertaHoras, setAlertaHoras] = useState('');
    const [schemaMissing, setSchemaMissing] = useState(false);

    const [quebraId, setQuebraId] = useState('');
    const [quebraMaquina, setQuebraMaquina] = useState('');
    const [quebraOperador, setQuebraOperador] = useState('');
    const [quebraObs, setQuebraObs] = useState('');

    // Filtros da lista
    const [busca, setBusca] = useState('');
    const [statusFiltro, setStatusFiltro] = useState('TODOS');

    // Modal de detalhes e ações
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

    // Modal de confirmação de exclusão
    const [toolParaDeletar, setToolParaDeletar] = useState(null);
    const [devolverAoEstoque, setDevolverAoEstoque] = useState(true);

    useEffect(() => {
        fetchFerramental().catch((err) => {
            if (err?.message?.includes('ferramental') || err?.code === '42P01') {
                setSchemaMissing(true);
            }
        });
    }, [fetchFerramental]);

    const selectedTool = useMemo(
        () => (selectedToolId ? ferramental.find((f) => f.id === selectedToolId) || null : null),
        [selectedToolId, ferramental],
    );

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
        try {
            const sku = skusFerramental.find((i) => i.id === skuId) || estoque.find((i) => i.id === skuId);
            if (!setorPermiteFerramental(sku?.setor) && sku?.categoria !== 'ferramenta') {
                notificarApp('Ferramental é só CNC/Torno/Convencional. Fio, resina e filtro ficam no Estoque (Eletrofio).', 'aviso');
                return;
            }
            const vidaNum = parseFloat(vidaUtil) || 0;
            const alertaNum = parseFloat(alertaHoras) || 0;
            if (vidaNum > 0 && alertaNum > vidaNum) {
                notificarApp(`O alerta (${alertaNum} h) não pode ser maior que a vida útil (${vidaNum} h).`, 'aviso');
                return;
            }
            await addFerramentalItem({
                nome: nome.trim() || sku?.nome,
                tipo,
                codigo: registrarCodigo ? codigo.trim() : '',
                observacao: registrarCodigo ? motivoCodigo.trim() : '',
                vidaUtilHoras: vidaUtil,
                alertaHoras: alertaHoras,
                estoqueItemId: skuId,
            });
            setNome('');
            setSkuId('');
            setRegistrarCodigo(false);
            setCodigo('');
            setMotivoCodigo('');
            setVidaUtil('');
            setAlertaHoras('');
            setSchemaMissing(false);
            notificarApp('Ferramenta serializada e 1 unidade baixada do estoque.', 'sucesso');
        } catch (err) {
            console.error(err);
            notificarApp(err.message || 'Erro ao cadastrar ferramenta.');
        }
    };

    const handleQuebra = async (e) => {
        e.preventDefault();
        if (!quebraId || !quebraMaquina || !quebraOperador) return;
        const maquinaNome = maquinas.find((m) => m.id === quebraMaquina)?.nome || '';
        try {
            await registrarQuebraFerramenta({
                ferramentalId: quebraId,
                maquinaId: quebraMaquina,
                maquinaNome,
                operadorNome: quebraOperador,
                observacao: quebraObs,
            });
            setQuebraId('');
            setQuebraMaquina('');
            setQuebraOperador('');
            setQuebraObs('');
            notificarApp('Quebra registrada no histórico da ferramenta.', 'sucesso');
        } catch (err) {
            console.error(err);
            notificarApp(err?.message || 'Erro ao registrar quebra.');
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
        <div className="w-full space-y-6 pb-10">
            <div className="flex items-start gap-3 bg-[#181B22] p-4 rounded-xl border border-[#262A33]">
                <div className="p-2 bg-kanban-amber/10 rounded-lg border border-kanban-amber/30 shrink-0">
                    <Wrench className="text-kanban-amber w-5 h-5" />
                </div>
                <div>
                    <h1 className="text-xl font-semibold text-white">Ferramental</h1>
                    <p className="text-[#7B808F] text-xs mt-0.5 max-w-2xl">
                        Peça física (fresa, broca, inserto, macho) com vida útil, alocação em máquina e reafiação. Aceita SKUs de CNC, Torno e Convencional. Quando alocada em uma máquina, soma automaticamente as horas de corte das O.S. concluídas.
                    </p>
                </div>
            </div>

            {schemaMissing && (
                <div className="bg-kanban-amber/10 border border-kanban-amber/30 rounded-2xl p-4 flex gap-3 items-start">
                    <AlertTriangle className="text-kanban-amber shrink-0 mt-0.5" />
                    <div className="text-sm text-[#E7E9ED]">
                        <strong className="text-kanban-amber">Tabelas não encontradas.</strong>{' '}
                        Execute o arquivo <code className="text-white bg-[#1F232B] px-1 rounded">supabase/sql/04_ferramental.sql</code> no SQL Editor do Supabase para habilitar este módulo.
                    </div>
                </div>
            )}

            <div className="grid lg:grid-cols-2 gap-5">
                <section className="bg-[#181B22] border border-[#262A33] rounded-xl p-4">
                    <h2 className="text-sm font-semibold text-white mb-1">Serializar do estoque (CNC / Torno / Conv.)</h2>
                    <p className="text-xs text-[#565B68] mb-4">Escolha o SKU de usinagem. Baixa 1 unidade e cria a peça física com controle de horas.</p>
                    <form onSubmit={handleAdd} className="space-y-3">
                        <AppSelect
                            className="w-full bg-[#111318] border border-[#333844] rounded-xl px-4 py-2.5 text-sm text-white focus:border-kanban-amber outline-none"
                            value={skuId}
                            onChange={(e) => {
                                setSkuId(e.target.value);
                                const sku = skusFerramental.find((i) => i.id === e.target.value);
                                if (sku && !nome) setNome(sku.nome);
                            }}
                            required
                        >
                            <option value="">SKU de usinagem…</option>
                            {skusFerramental.length === 0 ? (
                                <option value="" disabled>Nenhum SKU CNC/Torno/Convencional — cadastre no Estoque</option>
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
                        <div className="grid grid-cols-2 gap-3">
                            <input
                                className="w-full bg-[#111318] border border-[#333844] rounded-xl px-3 py-2.5 text-sm text-white focus:border-kanban-amber outline-none"
                                placeholder="Nome desta peça (opcional)"
                                value={nome}
                                onChange={(e) => setNome(e.target.value)}
                            />
                            <AppSelect
                                className="w-full bg-[#111318] border border-[#333844] rounded-xl px-3 py-2.5 text-sm text-white focus:border-kanban-amber outline-none"
                                value={tipo}
                                onChange={(e) => setTipo(e.target.value)}
                            >
                                {TIPOS_FERRAMENTAL.map((t) => (
                                    <option key={t} value={t}>{t}</option>
                                ))}
                            </AppSelect>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="block text-[11px] text-[#7B808F] mb-1">Vida útil (horas) — opcional</label>
                                <input
                                    type="number"
                                    step="0.1"
                                    min="0"
                                    className="w-full bg-[#111318] border border-[#333844] rounded-xl px-3 py-2 text-sm text-white focus:border-kanban-amber outline-none"
                                    placeholder="Ex: 40"
                                    value={vidaUtil}
                                    onChange={(e) => setVidaUtil(e.target.value)}
                                />
                            </div>
                            <div>
                                <label className="block text-[11px] text-[#7B808F] mb-1">Alertar restando (h) — opcional</label>
                                <input
                                    type="number"
                                    step="0.1"
                                    min="0"
                                    className="w-full bg-[#111318] border border-[#333844] rounded-xl px-3 py-2 text-sm text-white focus:border-kanban-amber outline-none"
                                    placeholder="Ex: 5"
                                    value={alertaHoras}
                                    onChange={(e) => setAlertaHoras(e.target.value)}
                                />
                            </div>
                        </div>

                        {/* Opção para registrar código */}
                        <div className="pt-1">
                            <label className="flex items-center gap-2 text-xs text-[#E7E9ED] font-semibold cursor-pointer select-none">
                                <input
                                    type="checkbox"
                                    checked={registrarCodigo}
                                    onChange={(e) => setRegistrarCodigo(e.target.checked)}
                                    className="w-4 h-4 rounded border-[#333844] bg-[#111318] text-kanban-amber focus:ring-0"
                                />
                                Registrar código / rastreio individual
                            </label>
                        </div>

                        {registrarCodigo && (
                            <div className="space-y-2.5 p-3 bg-[#111318]/80 border border-[#262A33] rounded-xl">
                                <input
                                    className="w-full bg-[#111318] border border-[#333844] rounded-xl px-3 py-2 text-sm text-white focus:border-kanban-amber outline-none"
                                    placeholder="Código / ID (Ex: T-104 / FR-009)"
                                    value={codigo}
                                    onChange={(e) => setCodigo(e.target.value)}
                                />
                                <input
                                    className="w-full bg-[#111318] border border-[#333844] rounded-xl px-3 py-2 text-sm text-white focus:border-kanban-amber outline-none"
                                    placeholder="Observação / motivo do rastreio (opcional)"
                                    value={motivoCodigo}
                                    onChange={(e) => setMotivoCodigo(e.target.value)}
                                />
                            </div>
                        )}

                        <Button type="submit" className="w-full">
                            <Plus className="w-4 h-4 mr-2" /> Cadastrar Ferramenta
                        </Button>
                    </form>
                </section>

                <section className="bg-[#181B22] border border-[#262A33] rounded-xl p-4">
                    <h2 className="text-sm font-semibold text-white mb-1 flex items-center gap-2">
                        <AlertTriangle className="text-[#C85558] w-4 h-4" />
                        Registrar quebra
                    </h2>
                    <p className="text-xs text-[#565B68] mb-4">Registre incidentes diretos com máquina e operador para histórico da ferramentaria.</p>
                    <form onSubmit={handleQuebra} className="space-y-3">
                        <AppSelect
                            className="w-full bg-[#111318] border border-[#333844] rounded-xl px-4 py-2.5 text-sm text-white"
                            value={quebraId}
                            onChange={(e) => {
                                const id = e.target.value;
                                setQuebraId(id);
                                const ferr = ferramental.find((f) => f.id === id);
                                if (ferr?.maquina_id) setQuebraMaquina(ferr.maquina_id);
                            }}
                            required
                        >
                            <option value="">Selecione a ferramenta</option>
                            {ferramental.filter((f) => f.status !== 'quebrado').map((f) => (
                                <option key={f.id} value={f.id}>
                                    {f.nome}{f.codigo ? ` [${f.codigo}]` : ''} ({f.tipo})
                                </option>
                            ))}
                        </AppSelect>
                        <AppSelect
                            className="w-full bg-[#111318] border border-[#333844] rounded-xl px-4 py-2.5 text-sm text-white"
                            value={quebraMaquina}
                            onChange={(e) => setQuebraMaquina(e.target.value)}
                            required
                        >
                            <option value="">Máquina</option>
                            {maquinasDisponiveisAloc.map((m) => (
                                <option key={m.id} value={m.id}>{m.nome}</option>
                            ))}
                        </AppSelect>
                        <AppSelect
                            className="w-full bg-[#111318] border border-[#333844] rounded-xl px-4 py-2.5 text-sm text-white"
                            value={quebraOperador}
                            onChange={(e) => setQuebraOperador(e.target.value)}
                            required
                        >
                            <option value="">Operador</option>
                            {operadores.map((op) => (
                                <option key={op.id} value={op.nome}>{op.nome}</option>
                            ))}
                        </AppSelect>
                        <textarea
                            className="w-full bg-[#111318] border border-[#333844] rounded-xl px-4 py-2.5 text-sm text-white min-h-[72px]"
                            placeholder="Observação (ex: quebrou inserto no acabamento OP20)"
                            value={quebraObs}
                            onChange={(e) => setQuebraObs(e.target.value)}
                        />
                        <Button type="submit" variant="danger" className="w-full">
                            Registrar quebra
                        </Button>
                    </form>
                </section>
            </div>

            <section className="bg-[#181B22] border border-[#262A33] rounded-xl p-4 space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div>
                        <h2 className="text-sm font-semibold text-white">Inventário ({ferramentalFiltrado.length}/{ferramental.length})</h2>
                        <span className="text-xs text-[#565B68]">Clique no card para alocar em máquina, devolver, reafiar ou editar</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <div className="flex bg-[#111318] p-1 rounded-lg border border-[#262A33] text-xs font-bold gap-1">
                            {[
                                { id: 'TODOS', label: 'Todas' },
                                { id: 'disponivel', label: 'Disponível' },
                                { id: 'em_uso', label: 'Em uso' },
                                { id: 'alerta', label: 'Alerta' },
                                { id: 'quebrado', label: 'Quebrado' },
                            ].map((t) => (
                                <button
                                    key={t.id}
                                    type="button"
                                    onClick={() => setStatusFiltro(t.id)}
                                    className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                                        statusFiltro === t.id ? 'bg-[#1F232B] text-white' : 'text-[#7B808F] hover:text-[#E7E9ED]'
                                    }`}
                                >
                                    {t.label}
                                </button>
                            ))}
                        </div>
                        <div className="relative">
                            <Search className="w-3.5 h-3.5 text-[#565B68] absolute left-2.5 top-1/2 -translate-y-1/2" />
                            <input
                                type="search"
                                value={busca}
                                onChange={(e) => setBusca(e.target.value)}
                                placeholder="Buscar nome ou código…"
                                className="pl-8 pr-3 py-1.5 bg-[#111318] border border-[#262A33] rounded-lg text-xs text-[#E7E9ED] placeholder-[#565B68]"
                            />
                        </div>
                    </div>
                </div>

                {ferramentalFiltrado.length === 0 ? (
                    <p className="text-[#565B68] text-sm text-center py-6 border border-dashed border-[#333844] rounded-xl">
                        Nenhuma ferramenta neste filtro.
                    </p>
                ) : (
                    <div className="grid md:grid-cols-2 gap-4">
                        {ferramentalFiltrado.map((f) => {
                            const statusInfo = STATUS_FERRAMENTAL[f.status] || STATUS_FERRAMENTAL.disponivel;
                            const pct = pctVida(f);
                            const emAlerta = emAlertaVida(f);
                            const sku = estoque.find((i) => i.id === (f.estoque_item_id || f.estoqueItemId));
                            const maq = f.maquina_id ? maquinas.find((m) => m.id === f.maquina_id) : null;
                            return (
                                <div
                                    key={f.id}
                                    onClick={() => abrirDetalhes(f)}
                                    className={`bg-[#111318]/80 border rounded-xl p-4 flex flex-col gap-3 cursor-pointer transition-all hover:bg-[#181B22]/70 group shadow-sm hover:shadow-md ${
                                        emAlerta ? 'border-[#C99A4A]/60' : 'border-[#262A33] hover:border-kanban-amber/60'
                                    }`}
                                >
                                    <div className="flex justify-between items-start gap-2">
                                        <div className="min-w-0">
                                            <div className="font-medium text-sm text-white group-hover:text-kanban-amber transition-colors flex flex-wrap items-center gap-2">
                                                <span>{f.nome}</span>
                                                {f.codigo && (
                                                    <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-kanban-amber/20 text-kanban-amber border border-kanban-amber/30">
                                                        {f.codigo}
                                                    </span>
                                                )}
                                            </div>
                                            <div className="text-xs text-[#565B68] mt-0.5 flex flex-wrap items-center gap-2">
                                                <span>{f.tipo}</span>
                                                {f.setor && (
                                                    <span className="px-1.5 py-0.5 rounded bg-[#181B22] border border-[#262A33] text-[10px] text-[#9DA2AE]">
                                                        {labelSetorEstoque(f.setor)}
                                                    </span>
                                                )}
                                                {sku ? (
                                                    <span className="text-[#4A9D74]">· SKU {sku.nome}</span>
                                                ) : (
                                                    <span className="text-[#C99A4A]">· sem SKU</span>
                                                )}
                                                {maq && (
                                                    <span className="text-[#E7E9ED] font-semibold flex items-center gap-1">
                                                        · <Cpu className="w-3 h-3 text-[#4A9D74]" /> {maq.nome}
                                                    </span>
                                                )}
                                            </div>
                                            {!sku && (
                                                <AppSelect
                                                    className="mt-2 w-full bg-[#111318] border border-[#333844] rounded-lg px-2 py-1.5 text-[11px] text-white"
                                                    defaultValue=""
                                                    onClick={(e) => e.stopPropagation()}
                                                    onChange={async (e) => {
                                                        e.stopPropagation();
                                                        if (!e.target.value) return;
                                                        try {
                                                            await vincularFerramentalAoSku(f.id, e.target.value);
                                                        } catch (err) {
                                                            notificarApp(err.message || 'Não foi possível vincular o SKU.');
                                                        }
                                                    }}
                                                >
                                                    <option value="">Vincular SKU de usinagem (sem baixar)</option>
                                                    {skusFerramental.map((i) => (
                                                        <option key={i.id} value={i.id}>{i.nome} · {labelSetorEstoque(i.setor)}</option>
                                                    ))}
                                                </AppSelect>
                                            )}
                                            {f.observacao ? (
                                                <div className="text-xs text-[#7B808F] bg-[#181B22]/80 p-2 rounded-lg mt-2 border border-[#262A33]">
                                                    {f.observacao}
                                                </div>
                                            ) : null}
                                        </div>
                                        {isAdmin && (
                                            <button
                                                type="button"
                                                onClick={(e) => abrirExclusao(f, e)}
                                                className="text-[#565B68] hover:text-[#C85558] p-1 cursor-pointer shrink-0"
                                                title="Remover ferramenta (somente Gestor)"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        )}
                                    </div>
                                    <div className="flex items-center justify-between pt-1">
                                        <div className={`text-xs font-bold uppercase tracking-wider ${statusInfo.color}`}>
                                            {statusInfo.label}{emAlerta ? ' · ALERTA VIDA ÚTIL' : ''}
                                        </div>
                                        <span className="text-[11px] text-[#565B68] group-hover:text-[#E7E9ED] transition-colors flex items-center gap-1 font-semibold">
                                            <Info className="w-3.5 h-3.5" /> Gerenciar
                                        </span>
                                    </div>
                                    {Number(f.vida_util_horas || 0) > 0 && (
                                        <div>
                                            <div className="flex justify-between text-[10px] text-[#565B68] mb-1">
                                                <span>{formatarHoras(f.horas_usadas)} usadas</span>
                                                <span>{formatarHoras(f.vida_util_horas)} total</span>
                                            </div>
                                            <div className="h-1.5 bg-[#1F232B] rounded-full overflow-hidden">
                                                <div
                                                    className={`h-full rounded-full ${pct >= 90 ? 'bg-red-500' : pct >= 70 ? 'bg-kanban-amber' : 'bg-kanban-teal'}`}
                                                    style={{ width: `${pct}%` }}
                                                />
                                            </div>
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </section>

            {historicoFerramental.length > 0 && (
                <section className="bg-[#181B22] border border-[#262A33] rounded-xl p-4">
                    <h2 className="text-sm font-semibold text-white mb-3 flex items-center gap-2">
                        <History className="w-5 h-5 text-kanban-violet" />
                        Histórico recente de ferramentas
                    </h2>
                    <div className="space-y-2">
                        {historicoFerramental.slice(0, 12).map((h) => {
                            const ev = EVENTO_STYLE[h.evento] || { label: h.evento, cls: 'text-[#C85558]' };
                            const nomeFerr = h.ferramental_nome || nomeFerramentaPorId.get(h.ferramental_id) || 'Ferramenta removida';
                            return (
                                <div key={h.id} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm border-b border-[#262A33]/60 pb-2">
                                    <span className={`font-bold uppercase text-xs ${ev.cls}`}>{ev.label}</span>
                                    <span className="font-semibold text-white">{nomeFerr}</span>
                                    <span className="text-[#7B808F] text-xs">{formatarDataBR(h.created_at)}</span>
                                    {h.maquina_nome && <span className="text-[#E7E9ED] text-xs">· {h.maquina_nome}</span>}
                                    {h.operador_nome && <span className="text-[#565B68] text-xs">· {h.operador_nome}</span>}
                                    {Number(h.horas_no_evento || 0) > 0 && (
                                        <span className="text-[#D97D3D] text-xs font-mono">· {formatarHoras(h.horas_no_evento)}</span>
                                    )}
                                    {h.observacao && <span className="text-[#565B68] w-full text-xs">{h.observacao}</span>}
                                </div>
                            );
                        })}
                    </div>
                </section>
            )}

            {/* MODAL DE DETALHES + CICLO DE VIDA DA FERRAMENTA */}
            <Modal
                isOpen={!!selectedTool}
                onClose={() => setSelectedToolId(null)}
                title={selectedTool ? `${selectedTool.nome}${selectedTool.codigo ? ` · ${selectedTool.codigo}` : ''}` : ''}
                maxWidth="max-w-xl"
            >
                {selectedTool && (
                    <div className="space-y-4">
                        {/* Cabeçalho + Ações Rápidas de Ciclo */}
                        <div className="bg-[#181B22] border border-[#262A33] p-4 rounded-xl space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-bold text-[#7B808F] uppercase tracking-wider">
                                    Tipo: {selectedTool.tipo}
                                </span>
                                <span className={`text-xs font-semibold uppercase tracking-wider px-2.5 py-1 rounded-md border ${
                                    selectedTool.status === 'quebrado'
                                        ? 'bg-[rgba(200,85,88,0.12)] text-[#C85558] border-[#C85558]/40'
                                        : selectedTool.status === 'em_uso'
                                            ? 'bg-kanban-teal/20 text-[#4A9D74] border-kanban-teal/40'
                                            : 'bg-kanban-green/20 text-kanban-green border-kanban-green/40'
                                }`}>
                                    {STATUS_FERRAMENTAL[selectedTool.status]?.label || selectedTool.status}
                                </span>
                            </div>

                            {/* Botões de ação de ciclo de vida */}
                            <div className="flex flex-wrap gap-2 pt-1">
                                {selectedTool.status === 'disponivel' && (
                                    <button
                                        type="button"
                                        onClick={() => setModoAcao(modoAcao === 'alocar' ? null : 'alocar')}
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#4A9D74]/15 text-[#4A9D74] border border-[#4A9D74]/40 hover:bg-[#4A9D74]/25 cursor-pointer"
                                    >
                                        <Cpu className="w-3.5 h-3.5" /> Alocar na máquina
                                    </button>
                                )}
                                {selectedTool.status === 'em_uso' && (
                                    <button
                                        type="button"
                                        disabled={salvandoAcao}
                                        onClick={handleDevolver}
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#1F232B] text-[#E7E9ED] border border-[#333844] hover:border-[#9DA2AE] cursor-pointer disabled:opacity-50"
                                    >
                                        <ArrowRightLeft className="w-3.5 h-3.5" /> Devolver à ferramentaria
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={() => setModoAcao(modoAcao === 'reafiar' ? null : 'reafiar')}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-kanban-amber/15 text-kanban-amber border border-kanban-amber/40 hover:bg-kanban-amber/25 cursor-pointer"
                                >
                                    <RotateCcw className="w-3.5 h-3.5" /> {selectedTool.status === 'quebrado' ? 'Reafiar / recuperar' : 'Reafiar (zerar horas)'}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setModoAcao(modoAcao === 'editar' ? null : 'editar')}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#111318] text-[#9DA2AE] border border-[#262A33] hover:text-white cursor-pointer"
                                >
                                    <Pencil className="w-3.5 h-3.5" /> Editar
                                </button>
                            </div>

                            {/* Form inline: Alocar na máquina */}
                            {modoAcao === 'alocar' && (
                                <form onSubmit={handleAlocar} className="pt-3 border-t border-[#262A33] space-y-2.5">
                                    <p className="text-xs font-semibold text-[#4A9D74]">Alocar em máquina (passa a somar horas de corte)</p>
                                    <div className="grid grid-cols-2 gap-2.5">
                                        <AppSelect
                                            value={alocarMaqId}
                                            onChange={(e) => setAlocarMaqId(e.target.value)}
                                            required
                                            className="w-full bg-[#111318] border border-[#333844] rounded-lg px-3 py-2 text-xs text-white"
                                        >
                                            <option value="">Máquina...</option>
                                            {maquinasDisponiveisAloc.map((m) => (
                                                <option key={m.id} value={m.id}>{m.nome}</option>
                                            ))}
                                        </AppSelect>
                                        <AppSelect
                                            value={alocarOp}
                                            onChange={(e) => setAlocarOp(e.target.value)}
                                            className="w-full bg-[#111318] border border-[#333844] rounded-lg px-3 py-2 text-xs text-white"
                                        >
                                            <option value="">Operador (opcional)</option>
                                            {operadores.map((o) => (
                                                <option key={o.id} value={o.nome}>{o.nome}</option>
                                            ))}
                                        </AppSelect>
                                    </div>
                                    <div className="flex justify-end gap-2">
                                        <button type="button" onClick={() => setModoAcao(null)} className="px-3 py-1.5 text-xs text-[#7B808F] cursor-pointer">Cancelar</button>
                                        <button type="submit" disabled={salvandoAcao} className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#4A9D74] text-[#111318] cursor-pointer disabled:opacity-50">
                                            Confirmar alocação
                                        </button>
                                    </div>
                                </form>
                            )}

                            {/* Form inline: Reafiar */}
                            {modoAcao === 'reafiar' && (
                                <form onSubmit={handleReafiar} className="pt-3 border-t border-[#262A33] space-y-2.5">
                                    <p className="text-xs font-semibold text-kanban-amber">Registrar reafiação (zera horas usadas e libera ferramenta)</p>
                                    <div className="grid grid-cols-2 gap-2.5">
                                        <input
                                            type="number"
                                            step="0.1"
                                            min="0"
                                            value={reafiarVida}
                                            onChange={(e) => setReafiarVida(e.target.value)}
                                            placeholder="Nova vida útil (h) opcional"
                                            className="w-full bg-[#111318] border border-[#333844] rounded-lg px-3 py-2 text-xs text-white"
                                        />
                                        <AppSelect
                                            value={reafiarOp}
                                            onChange={(e) => setReafiarOp(e.target.value)}
                                            className="w-full bg-[#111318] border border-[#333844] rounded-lg px-3 py-2 text-xs text-white"
                                        >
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
                                        className="w-full bg-[#111318] border border-[#333844] rounded-lg px-3 py-2 text-xs text-white"
                                    />
                                    <div className="flex justify-end gap-2">
                                        <button type="button" onClick={() => setModoAcao(null)} className="px-3 py-1.5 text-xs text-[#7B808F] cursor-pointer">Cancelar</button>
                                        <button type="submit" disabled={salvandoAcao} className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-kanban-amber text-[#111318] cursor-pointer disabled:opacity-50">
                                            Confirmar reafiação
                                        </button>
                                    </div>
                                </form>
                            )}

                            {/* Form inline: Editar */}
                            {modoAcao === 'editar' && (
                                <form onSubmit={handleSalvarEdicao} className="pt-3 border-t border-[#262A33] space-y-2.5">
                                    <div className="grid grid-cols-2 gap-2.5">
                                        <input
                                            type="text"
                                            value={editNome}
                                            onChange={(e) => setEditNome(e.target.value)}
                                            required
                                            placeholder="Nome"
                                            className="w-full bg-[#111318] border border-[#333844] rounded-lg px-3 py-2 text-xs text-white"
                                        />
                                        <AppSelect
                                            value={editTipo}
                                            onChange={(e) => setEditTipo(e.target.value)}
                                            className="w-full bg-[#111318] border border-[#333844] rounded-lg px-3 py-2 text-xs text-white"
                                        >
                                            {TIPOS_FERRAMENTAL.map((t) => <option key={t} value={t}>{t}</option>)}
                                        </AppSelect>
                                        <input
                                            type="text"
                                            value={editCodigo}
                                            onChange={(e) => setEditCodigo(e.target.value)}
                                            placeholder="Código / ID"
                                            className="w-full bg-[#111318] border border-[#333844] rounded-lg px-3 py-2 text-xs text-white"
                                        />
                                        <input
                                            type="text"
                                            value={editObs}
                                            onChange={(e) => setEditObs(e.target.value)}
                                            placeholder="Observação"
                                            className="w-full bg-[#111318] border border-[#333844] rounded-lg px-3 py-2 text-xs text-white"
                                        />
                                        <input
                                            type="number"
                                            step="0.1"
                                            min="0"
                                            value={editVida}
                                            onChange={(e) => setEditVida(e.target.value)}
                                            placeholder="Vida útil (h)"
                                            className="w-full bg-[#111318] border border-[#333844] rounded-lg px-3 py-2 text-xs text-white"
                                        />
                                        <input
                                            type="number"
                                            step="0.1"
                                            min="0"
                                            value={editAlerta}
                                            onChange={(e) => setEditAlerta(e.target.value)}
                                            placeholder="Alerta restando (h)"
                                            className="w-full bg-[#111318] border border-[#333844] rounded-lg px-3 py-2 text-xs text-white"
                                        />
                                    </div>
                                    <div className="flex justify-end gap-2">
                                        <button type="button" onClick={() => setModoAcao(null)} className="px-3 py-1.5 text-xs text-[#7B808F] cursor-pointer">Cancelar</button>
                                        <button type="submit" disabled={salvandoAcao} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-kanban-amber text-[#111318] cursor-pointer disabled:opacity-50">
                                            <CheckCircle2 className="w-3.5 h-3.5" /> Salvar
                                        </button>
                                    </div>
                                </form>
                            )}
                        </div>

                        {/* Localização Atual e Operação em Andamento */}
                        <div className="bg-[#181B22]/80 border border-[#262A33] p-4 rounded-xl space-y-2.5">
                            <h3 className="text-xs font-semibold text-[#7B808F] uppercase tracking-widest flex items-center gap-2">
                                <MapPin className="w-4 h-4 text-[#4A9D74]" />
                                Localização e O.S. Atual
                            </h3>

                            <div className="flex items-center gap-2 text-sm text-[#E7E9ED]">
                                <Cpu className="w-4 h-4 text-[#7B808F]" />
                                <span className="text-[#7B808F]">Máquina Alocada:</span>
                                <strong className="text-white">{maquinaAlocada?.nome || 'Ferramentaria / Disponível'}</strong>
                            </div>

                            {osAtivaNaMaquina ? (
                                <div className="bg-[#111318] p-3 rounded-lg border border-[#262A33] space-y-1">
                                    <div className="flex justify-between text-xs text-[#7B808F]">
                                        <span>O.S. em Execução:</span>
                                        <span className="font-bold text-kanban-amber">{osAtivaNaMaquina.status}</span>
                                    </div>
                                    <div className="font-bold text-white text-sm">
                                        {osAtivaNaMaquina.codigo_peca} — <span className="text-[#E7E9ED] font-normal">{osAtivaNaMaquina.cliente}</span>
                                    </div>
                                    {osAtivaNaMaquina.operador_atual && (
                                        <div className="text-xs text-[#7B808F] flex items-center gap-1.5">
                                            <User className="w-3.5 h-3.5 text-[#4A9D74]" /> Operador: <strong className="text-white">{osAtivaNaMaquina.operador_atual}</strong>
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <p className="text-xs text-[#565B68] italic">
                                    Nenhuma O.S. ativa nesta máquina no momento.
                                </p>
                            )}
                        </div>

                        {/* Vida Útil */}
                        {Number(selectedTool.vida_util_horas || 0) > 0 && (
                            <div className="bg-[#181B22]/80 border border-[#262A33] p-4 rounded-xl space-y-2">
                                <h3 className="text-xs font-semibold text-[#7B808F] uppercase tracking-widest flex items-center gap-2">
                                    <Clock className="w-4 h-4 text-kanban-amber" />
                                    Controle de Vida Útil
                                </h3>
                                <div className="flex justify-between text-xs text-[#E7E9ED]">
                                    <span>Horas Usadas: <strong>{formatarHoras(selectedTool.horas_usadas)}</strong></span>
                                    <span>Vida Útil Total: <strong>{formatarHoras(selectedTool.vida_util_horas)}</strong></span>
                                </div>
                                <div className="h-2 bg-[#111318] rounded-full overflow-hidden border border-[#262A33]">
                                    <div
                                        className={`h-full rounded-full ${pctVida(selectedTool) >= 90 ? 'bg-red-500' : pctVida(selectedTool) >= 70 ? 'bg-kanban-amber' : 'bg-kanban-teal'}`}
                                        style={{ width: `${pctVida(selectedTool)}%` }}
                                    />
                                </div>
                            </div>
                        )}

                        {/* Ocorrências e Histórico */}
                        <div className="bg-[#181B22]/80 border border-[#262A33] p-4 rounded-xl space-y-2.5">
                            <h3 className="text-xs font-semibold text-[#7B808F] uppercase tracking-widest flex items-center gap-2">
                                <History className="w-4 h-4 text-kanban-violet" />
                                Histórico da Ferramenta
                            </h3>

                            {historicoDaFerramenta.length === 0 ? (
                                <p className="text-xs text-[#565B68] italic">Nenhum evento registrado para esta ferramenta.</p>
                            ) : (
                                <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                                    {historicoDaFerramenta.map((h) => {
                                        const ev = EVENTO_STYLE[h.evento] || { label: h.evento, cls: 'text-[#C85558]' };
                                        return (
                                            <div key={h.id} className="bg-[#111318] p-2.5 rounded-lg border border-[#262A33] text-xs space-y-0.5">
                                                <div className="flex justify-between items-center">
                                                    <span className={`font-bold uppercase tracking-wider ${ev.cls}`}>{ev.label}</span>
                                                    <span className="text-[#565B68] text-[11px]">{formatarDataBR(h.created_at)}</span>
                                                </div>
                                                <div className="text-[#E7E9ED]">
                                                    {h.operador_nome && <span>Operador: <strong className="text-white">{h.operador_nome}</strong></span>}
                                                    {h.maquina_nome && <span className={h.operador_nome ? 'ml-2' : ''}>Máquina: <strong className="text-white">{h.maquina_nome}</strong></span>}
                                                    {Number(h.horas_no_evento || 0) > 0 && (
                                                        <span className="ml-2 text-[#D97D3D] font-mono">({formatarHoras(h.horas_no_evento)})</span>
                                                    )}
                                                </div>
                                                {h.observacao && (
                                                    <div className="text-[#7B808F] italic text-[11px]">
                                                        &quot;{h.observacao}&quot;
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </Modal>

            {/* MODAL CONFIRMAR EXCLUSÃO DE FERRAMENTA */}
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
                            <Button type="button" variant="secondary" onClick={() => setToolParaDeletar(null)}>
                                Cancelar
                            </Button>
                            <Button type="button" variant="danger" onClick={handleConfirmDeleteTool}>
                                Remover
                            </Button>
                        </div>
                    </div>
                )}
            </Modal>
        </div>
    );
}
