import React, { useEffect, useMemo, useState } from 'react';
import { useAppStore } from '../store/useAppStore';
import {
    Plus, Trash2, Search, Briefcase, Mail, Phone, Users, AlertTriangle,
    Pencil, Eye, Calendar, FileText, TrendingUp, Clock, UserPlus, X,
    CheckCircle2, Cpu, Zap, RotateCw, ExternalLink, ChevronRight, Truck
} from 'lucide-react';
import Modal from '../components/common/Modal';
import AppSelect from '../components/common/AppSelect';
import { TIPOS_SERVICO_EXTERNO, diasEntre, labelStatusExterno, rotuloTipoServicoExterno } from '../constants/osWorkflow';
import { osService } from '../services/osService';
import { format } from 'date-fns';

export default function Clientes() {
    const {
        clientes, addCliente, editCliente, removeCliente, fetchClientStats, notificarApp,
        fornecedores, addFornecedor, editFornecedor, removeFornecedor, fetchFornecedores,
        kanban,
    } = useAppStore();

    // Contagens operacionais em tempo real a partir do Kanban
    const { osAtivasPorCliente, pecasNoTerceiroPorForn } = useMemo(() => {
        const porCliente = new Map();
        const porForn = new Map();
        const ativas = [
            ...(kanban?.aFazer || []),
            ...(kanban?.programacao || []),
            ...(kanban?.aguardandoSetup || []),
            ...(kanban?.setup || []),
            ...(kanban?.emCorte || []),
            ...(kanban?.afericao || []),
        ];
        ativas.forEach((os) => {
            const cKey = String(os.cliente || '').trim().toLowerCase();
            if (cKey) porCliente.set(cKey, (porCliente.get(cKey) || 0) + 1);
        });
        (kanban?.emCorte || []).forEach((os) => {
            if (os.setor !== 'EXTERNO') return;
            if (os.fornecedor_id) {
                porForn.set(os.fornecedor_id, (porForn.get(os.fornecedor_id) || 0) + 1);
            }
            const fKey = String(os.fornecedor_nome || '').trim().toLowerCase();
            if (fKey) porForn.set(`nome:${fKey}`, (porForn.get(`nome:${fKey}`) || 0) + 1);
        });
        return { osAtivasPorCliente: porCliente, pecasNoTerceiroPorForn: porForn };
    }, [kanban]);

    const [abaAtiva, setAbaAtiva] = useState('clientes'); // 'clientes' | 'fornecedores'
    const [modalNovoCliente, setModalNovoCliente] = useState(false);
    const [modalNovoFornecedor, setModalNovoFornecedor] = useState(false);
    const [editandoFornecedor, setEditandoFornecedor] = useState(null);
    const [novoFornecedorNome, setNovoFornecedorNome] = useState('');
    const [novoFornecedorTipo, setNovoFornecedorTipo] = useState('tratamento');
    const [novoFornecedorOutroTipo, setNovoFornecedorOutroTipo] = useState('');
    const [novoFornecedorEmail, setNovoFornecedorEmail] = useState('');
    const [novoFornecedorTelefone, setNovoFornecedorTelefone] = useState('');
    const [fornecedorContatos, setFornecedorContatos] = useState([]);
    const [showAddFornContato, setShowAddFornContato] = useState(false);
    const [fornCtNome, setFornCtNome] = useState('');
    const [fornCtCargo, setFornCtCargo] = useState('');
    const [fornCtEmail, setFornCtEmail] = useState('');
    const [fornCtTelefone, setFornCtTelefone] = useState('');
    const [salvandoFornecedor, setSalvandoFornecedor] = useState(false);

    useEffect(() => {
        fetchFornecedores?.().catch(() => {});
    }, [fetchFornecedores]);

    // Form state for adding primary client info
    const [nome, setNome] = useState('');
    const [email, setEmail] = useState('');
    const [telefone, setTelefone] = useState('');
    const [contatos, setContatos] = useState([]); // [{ id, nome, cargo, email, telefone }]
    const [newContatoNome, setNewContatoNome] = useState('');
    const [newContatoCargo, setNewContatoCargo] = useState('');
    const [newContatoEmail, setNewContatoEmail] = useState('');
    const [newContatoTelefone, setNewContatoTelefone] = useState('');
    const [showAddContatoForm, setShowAddContatoForm] = useState(false);

    const [saving, setSaving] = useState(false);
    const [feedback, setFeedback] = useState('');

    // State for editing
    const [editingCliente, setEditingCliente] = useState(null);
    const [editNome, setEditNome] = useState('');
    const [editEmail, setEditEmail] = useState('');
    const [editTelefone, setEditTelefone] = useState('');
    const [editContatos, setEditContatos] = useState([]);
    const [editContatoNome, setEditContatoNome] = useState('');
    const [editContatoCargo, setEditContatoCargo] = useState('');
    const [editContatoEmail, setEditContatoEmail] = useState('');
    const [editContatoTelefone, setEditContatoTelefone] = useState('');
    const [showEditContatoForm, setShowEditContatoForm] = useState(false);
    const [updating, setUpdating] = useState(false);

    // Custom delete confirmation state
    const [confirmDelete, setConfirmDelete] = useState(null);
    const [deleting, setDeleting] = useState(false);

    // Search/filter
    const [busca, setBusca] = useState('');

    // Details / Kanban History Modal State (Fornecedor)
    const [viewingFornecedor, setViewingFornecedor] = useState(null);
    const [fornStatsData, setFornStatsData] = useState([]);
    const [fornStatsLoading, setFornStatsLoading] = useState(false);
    const [fornTabStats, setFornTabStats] = useState('todas'); // 'todas' | 'ativas' | 'concluidas'

    // Details / Kanban History Modal State (Cliente)
    const [viewingStats, setViewingStats] = useState(null); // client object
    const [statsData, setStatsData] = useState([]);
    const [statsLoading, setStatsLoading] = useState(false);
    const [activeTabStats, setActiveTabStats] = useState('todas'); // 'todas' | 'ativas' | 'concluidas'

    const clientesFiltrados = clientes.filter(c => {
        const term = busca.toLowerCase();
        const matchName = c.nome.toLowerCase().includes(term);
        const matchEmail = (c.email || '').toLowerCase().includes(term);
        const matchPhone = (c.telefone || '').includes(term);
        const matchContatos = (c.contatos || []).some(ct =>
            (ct.nome || '').toLowerCase().includes(term) ||
            (ct.email || '').toLowerCase().includes(term) ||
            (ct.telefone || '').includes(term)
        );
        return matchName || matchEmail || matchPhone || matchContatos;
    });

    const handleAddContatoToList = () => {
        if (!newContatoNome.trim()) return;
        setContatos(prev => [
            ...prev,
            {
                id: String(Date.now()),
                nome: newContatoNome.trim(),
                cargo: newContatoCargo.trim(),
                email: newContatoEmail.trim(),
                telefone: newContatoTelefone.trim()
            }
        ]);
        setNewContatoNome('');
        setNewContatoCargo('');
        setNewContatoEmail('');
        setNewContatoTelefone('');
        setShowAddContatoForm(false);
    };

    const handleRemoveContatoFromList = (id) => {
        setContatos(prev => prev.filter(c => c.id !== id));
    };

    const handleAdd = async (e) => {
        e.preventDefault();
        const nomeLimpo = nome.trim();
        if (!nomeLimpo) return;
        const jaExiste = clientes.some((c) => c.nome.trim().toLowerCase() === nomeLimpo.toLowerCase());
        if (jaExiste) {
            notificarApp(`Já existe um cliente cadastrado como "${nomeLimpo}".`, 'aviso');
            return;
        }
        setSaving(true);
        try {
            await addCliente({
                nome: nomeLimpo,
                email: email.trim(),
                telefone: telefone.trim(),
                contatos: contatos
            });
            setNome('');
            setEmail('');
            setTelefone('');
            setContatos([]);
            setShowAddContatoForm(false);
            setModalNovoCliente(false);
            notificarApp('Cliente cadastrado com sucesso!', 'sucesso');
        } catch (err) {
            setFeedback('Erro: ' + (err?.message || 'Falha ao salvar.'));
            setTimeout(() => setFeedback(''), 3500);
        } finally {
            setSaving(false);
        }
    };

    const handleOpenEdit = (c) => {
        setEditingCliente(c);
        setEditNome(c.nome);
        setEditEmail(c.email || '');
        setEditTelefone(c.telefone || '');
        setEditContatos(Array.isArray(c.contatos) ? [...c.contatos] : []);
        setShowEditContatoForm(false);
    };

    const handleAddEditContatoToList = () => {
        if (!editContatoNome.trim()) return;
        setEditContatos(prev => [
            ...prev,
            {
                id: String(Date.now()),
                nome: editContatoNome.trim(),
                cargo: editContatoCargo.trim(),
                email: editContatoEmail.trim(),
                telefone: editContatoTelefone.trim()
            }
        ]);
        setEditContatoNome('');
        setEditContatoCargo('');
        setEditContatoEmail('');
        setEditContatoTelefone('');
        setShowEditContatoForm(false);
    };

    const handleRemoveEditContatoFromList = (id) => {
        setEditContatos(prev => prev.filter(c => c.id !== id));
    };

    const handleUpdate = async (e) => {
        e.preventDefault();
        const nomeLimpo = editNome.trim();
        if (!nomeLimpo || !editingCliente) return;
        const jaExiste = clientes.some(
            (c) => c.id !== editingCliente.id && c.nome.trim().toLowerCase() === nomeLimpo.toLowerCase(),
        );
        if (jaExiste) {
            notificarApp(`Já existe outro cliente cadastrado como "${nomeLimpo}".`, 'aviso');
            return;
        }
        setUpdating(true);
        try {
            await editCliente(editingCliente.id, {
                nome: nomeLimpo,
                email: editEmail.trim(),
                telefone: editTelefone.trim(),
                contatos: editContatos
            });
            setEditingCliente(null);
            setFeedback('Cliente atualizado com sucesso!');
            setTimeout(() => setFeedback(''), 2500);
        } catch (err) {
            notificarApp('Erro ao atualizar: ' + err.message);
        }
        setUpdating(false);
    };

    const handleRemove = (id, nomeCliente) => {
        setConfirmDelete({ id, nome: nomeCliente });
    };

    const confirmHandleRemove = async () => {
        if (!confirmDelete) return;
        setDeleting(true);
        try {
            if (confirmDelete.tipo === 'fornecedor') {
                await removeFornecedor(confirmDelete.id);
                notificarApp(`Fornecedor "${confirmDelete.nome}" removido.`, 'sucesso');
            } else {
                await removeCliente(confirmDelete.id);
            }
        } catch (err) {
            notificarApp(err?.message || 'Erro ao excluir registro.');
        } finally {
            setDeleting(false);
            setConfirmDelete(null);
        }
    };

    const handleOpenStats = async (client) => {
        setViewingStats(client);
        setStatsLoading(true);
        setActiveTabStats('todas');
        try {
            const data = await fetchClientStats(client.nome);
            setStatsData(Array.isArray(data) ? data : []);
        } catch (err) {
            console.error("Erro ao carregar histórico do cliente:", err);
            setStatsData([]);
        } finally {
            setStatsLoading(false);
        }
    };

    const getStatsSummary = () => {
        if (!statsData) return { total: 0, last30Days: 0, concluded: 0, active: 0 };
        const now = new Date();
        const thirtyDaysAgo = new Date(now.getTime() - (30 * 24 * 60 * 60 * 1000));

        return {
            total: statsData.length,
            last30Days: statsData.filter(os => os.created_at && new Date(os.created_at) >= thirtyDaysAgo).length,
            concluded: statsData.filter(os => os.status === 'Concluído').length,
            active: statsData.filter(os => os.status !== 'Concluído' && os.status !== 'Excluído').length
        };
    };

    const fornecedoresFiltrados = (fornecedores || []).filter((f) => {
        const term = busca.toLowerCase();
        if (!term) return true;
        return (
            (f.nome || '').toLowerCase().includes(term)
            || rotuloTipoServicoExterno(f.tipo).toLowerCase().includes(term)
            || (f.email || '').toLowerCase().includes(term)
            || (f.telefone || '').includes(term)
            || (f.contatos || []).some((ct) =>
                (ct.nome || '').toLowerCase().includes(term)
                || (ct.email || '').toLowerCase().includes(term)
                || (ct.telefone || '').includes(term)
            )
        );
    });

    const resetFornecedorForm = () => {
        setEditandoFornecedor(null);
        setNovoFornecedorNome('');
        setNovoFornecedorTipo('tratamento');
        setNovoFornecedorOutroTipo('');
        setNovoFornecedorEmail('');
        setNovoFornecedorTelefone('');
        setFornecedorContatos([]);
        setShowAddFornContato(false);
        setFornCtNome('');
        setFornCtCargo('');
        setFornCtEmail('');
        setFornCtTelefone('');
    };

    const abrirNovoFornecedor = () => {
        resetFornecedorForm();
        setModalNovoFornecedor(true);
    };

    const abrirEditarFornecedor = (f) => {
        setEditandoFornecedor(f);
        setNovoFornecedorNome(f.nome || '');
        const rawTipo = String(f.tipo || '').trim();
        const ehPadrao = TIPOS_SERVICO_EXTERNO.some((t) => t.id === rawTipo.toLowerCase());
        if (!rawTipo) {
            setNovoFornecedorTipo('tratamento');
            setNovoFornecedorOutroTipo('');
        } else if (ehPadrao) {
            setNovoFornecedorTipo(rawTipo.toLowerCase());
            setNovoFornecedorOutroTipo('');
        } else {
            setNovoFornecedorTipo('outro');
            setNovoFornecedorOutroTipo(rawTipo);
        }
        setNovoFornecedorEmail(f.email || '');
        setNovoFornecedorTelefone(f.telefone || '');
        setFornecedorContatos(Array.isArray(f.contatos) ? [...f.contatos] : []);
        setShowAddFornContato(false);
        setFornCtNome('');
        setFornCtCargo('');
        setFornCtEmail('');
        setFornCtTelefone('');
        setModalNovoFornecedor(true);
    };

    const handleAddFornContatoToList = () => {
        if (!fornCtNome.trim()) return;
        setFornecedorContatos((prev) => [
            ...prev,
            {
                id: String(Date.now()),
                nome: fornCtNome.trim(),
                cargo: fornCtCargo.trim(),
                email: fornCtEmail.trim(),
                telefone: fornCtTelefone.trim(),
            },
        ]);
        setFornCtNome('');
        setFornCtCargo('');
        setFornCtEmail('');
        setFornCtTelefone('');
        setShowAddFornContato(false);
    };

    const handleRemoveFornContato = (id) => {
        setFornecedorContatos((prev) => prev.filter((c) => c.id !== id));
    };

    const handleSalvarFornecedor = async (e) => {
        e.preventDefault();
        const n = novoFornecedorNome.trim();
        if (!n) {
            notificarApp('Informe o nome da empresa fornecedora.', 'aviso');
            return;
        }
        const jaExisteForn = (fornecedores || []).some(
            (f) => f.id !== editandoFornecedor?.id && String(f.nome || '').trim().toLowerCase() === n.toLowerCase(),
        );
        if (jaExisteForn) {
            notificarApp(`Já existe um fornecedor cadastrado como "${n}".`, 'aviso');
            return;
        }
        const tipoFinal = novoFornecedorTipo === 'outro'
            ? novoFornecedorOutroTipo.trim()
            : novoFornecedorTipo;
        if (novoFornecedorTipo === 'outro' && !tipoFinal) {
            notificarApp('Informe qual é o tipo de serviço.', 'aviso');
            return;
        }
        if (salvandoFornecedor) return;
        setSalvandoFornecedor(true);
        try {
            const payload = {
                nome: n,
                tipo: tipoFinal,
                email: novoFornecedorEmail.trim() || null,
                telefone: novoFornecedorTelefone.trim() || null,
                contatos: fornecedorContatos,
            };
            if (editandoFornecedor) {
                await editFornecedor(editandoFornecedor.id, payload);
                notificarApp(`Fornecedor "${n}" atualizado.`, 'sucesso');
            } else {
                await addFornecedor(payload);
                notificarApp(`Fornecedor "${n}" cadastrado.`, 'sucesso');
            }
            resetFornecedorForm();
            setModalNovoFornecedor(false);
        } catch (err) {
            notificarApp(err?.message || 'Erro ao salvar fornecedor.');
        } finally {
            setSalvandoFornecedor(false);
        }
    };

    const handleOpenFornecedorStats = async (f) => {
        setViewingFornecedor(f);
        setFornTabStats('todas');
        setFornStatsLoading(true);
        try {
            const rows = await osService.fetchStatsByFornecedor(f.id, f.nome);
            setFornStatsData(rows || []);
        } catch (err) {
            console.error(err);
            setFornStatsData([]);
        } finally {
            setFornStatsLoading(false);
        }
    };

    const handleRemoveFornecedor = (f) => {
        setConfirmDelete({ id: f.id, nome: f.nome, tipo: 'fornecedor' });
    };

    const inputCls = 'w-full px-3 py-2 border border-[#333844] bg-[#111318] rounded-[7px] focus:outline-none focus:border-kanban-amber text-[#E7E9ED] text-[13px] placeholder-[#565B68] transition-colors';
    const labelCls = 'block text-[10.5px] font-semibold text-[#7B808F] uppercase tracking-wider mb-1.5';

    return (
        <div className="min-h-full flex flex-col gap-5 w-full pb-8 font-sans">

            {/* Header no mesmo padrão de Ordens de Serviço */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[#262A33] pb-3.5">
                <div className="relative pl-3.5">
                    <span
                        aria-hidden="true"
                        className="pointer-events-none absolute left-0 top-0.5 bottom-0.5 w-1 rounded-full bg-gradient-to-b from-[#D97D3D] via-[#D97D3D]/65 to-transparent"
                    />
                    <h1 className="font-['Space_Grotesk'] text-[22px] sm:text-2xl font-bold tracking-tight text-[#E7E9ED] leading-tight">Clientes &amp; Fornecedores</h1>
                    <p className="text-[#7B808F] text-xs mt-1">
                        {clientes.length} cliente{clientes.length !== 1 ? 's' : ''} · {(fornecedores || []).length} fornecedor{(fornecedores || []).length !== 1 ? 'es' : ''} externo{(fornecedores || []).length !== 1 ? 's' : ''}
                    </p>
                </div>
                <button
                    type="button"
                    onClick={() => (abaAtiva === 'clientes' ? setModalNovoCliente(true) : abrirNovoFornecedor())}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[7px] bg-[#D97D3D] hover:bg-[#c46d32] text-[#111318] text-xs font-semibold cursor-pointer transition-colors self-start sm:self-auto"
                >
                    <Plus className="w-4 h-4" />
                    {abaAtiva === 'clientes' ? 'Novo Cliente' : 'Novo Fornecedor'}
                </button>
            </div>

            {/* Barra de abas + busca */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="inline-flex items-center gap-1 p-1 bg-[#111318] border border-[#262A33] rounded-[8px] self-start">
                    <button
                        type="button"
                        onClick={() => setAbaAtiva('clientes')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-xs font-semibold transition-colors cursor-pointer ${
                            abaAtiva === 'clientes'
                                ? 'bg-kanban-amber text-[#111318]'
                                : 'text-[#7B808F] hover:text-[#E7E9ED]'
                        }`}
                    >
                        <Users className="w-3.5 h-3.5" />
                        Clientes
                        <span className={`font-mono text-[10px] px-1 rounded ${abaAtiva === 'clientes' ? 'bg-black/15' : 'bg-[#181B22] text-[#565B68]'}`}>
                            {clientes.length}
                        </span>
                    </button>
                    <button
                        type="button"
                        onClick={() => setAbaAtiva('fornecedores')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-xs font-semibold transition-colors cursor-pointer ${
                            abaAtiva === 'fornecedores'
                                ? 'bg-kanban-amber text-[#111318]'
                                : 'text-[#7B808F] hover:text-[#E7E9ED]'
                        }`}
                    >
                        <Truck className="w-3.5 h-3.5" />
                        Fornecedores
                        <span className={`font-mono text-[10px] px-1 rounded ${abaAtiva === 'fornecedores' ? 'bg-black/15' : 'bg-[#181B22] text-[#565B68]'}`}>
                            {(fornecedores || []).length}
                        </span>
                    </button>
                </div>

                {/* Search */}
                <div className="relative flex-1 max-w-md">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#565B68]" />
                    <input
                        type="text"
                        value={busca}
                        onChange={e => setBusca(e.target.value)}
                        placeholder={abaAtiva === 'clientes' ? 'Buscar cliente ou contato...' : 'Buscar fornecedor ou serviço...'}
                        className="w-full pl-8 pr-3 py-1.5 bg-[#111318] border border-[#262A33] rounded-[7px] text-xs text-[#E7E9ED] placeholder-[#565B68] focus:outline-none focus:border-kanban-amber transition-colors"
                    />
                </div>
            </div>

            {abaAtiva === 'fornecedores' ? (
                <div className="bg-[#181B22] border border-[#262A33] rounded-[10px] overflow-hidden">
                    {fornecedoresFiltrados.length === 0 ? (
                        <p className="p-8 text-xs text-[#565B68] text-center">
                            {busca ? 'Nenhum fornecedor encontrado para essa busca.' : 'Nenhum fornecedor externo cadastrado ainda. Clique em "+ Novo Fornecedor" acima.'}
                        </p>
                    ) : (
                        <>
                            {/* Mobile */}
                            <div className="md:hidden divide-y divide-[#262A33]">
                                {fornecedoresFiltrados.map((f) => {
                                    const totalContatos = (f.contatos || []).length;
                                    const qtdNoTerceiro = pecasNoTerceiroPorForn.get(f.id)
                                        || pecasNoTerceiroPorForn.get(`nome:${String(f.nome || '').trim().toLowerCase()}`)
                                        || 0;
                                    return (
                                        <div
                                            key={f.id}
                                            onClick={() => handleOpenFornecedorStats(f)}
                                            className="p-3.5 space-y-2 hover:bg-[#1F232B]/50 cursor-pointer"
                                        >
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="min-w-0">
                                                    <div className="font-semibold text-sm text-[#E7E9ED] truncate">{f.nome}</div>
                                                    <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                                        <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded border border-[#C99A4A]/35 bg-[rgba(201,154,74,0.08)] text-[#C99A4A]">
                                                            {rotuloTipoServicoExterno(f.tipo)}
                                                        </span>
                                                        {qtdNoTerceiro > 0 && (
                                                            <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded border border-[#D97D3D]/35 bg-[rgba(217,125,61,0.1)] text-[#D97D3D]">
                                                                {qtdNoTerceiro} lá agora
                                                            </span>
                                                        )}
                                                        {totalContatos > 0 && (
                                                            <span className="text-[10px] text-[#7B808F]">+{totalContatos} contato{totalContatos > 1 ? 's' : ''}</span>
                                                        )}
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                                                    <button type="button" onClick={() => abrirEditarFornecedor(f)} className="p-1.5 text-[#7B808F] hover:text-[#D97D3D] rounded-[6px] cursor-pointer" title="Editar">
                                                        <Pencil className="w-3.5 h-3.5" />
                                                    </button>
                                                    <button type="button" onClick={() => handleRemoveFornecedor(f)} className="p-1.5 text-[#7B808F] hover:text-[#C85558] rounded-[6px] cursor-pointer" title="Remover">
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                            </div>
                                            {(f.email || f.telefone) && (
                                                <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[#9DA2AE]">
                                                    {f.email && <span>{f.email}</span>}
                                                    {f.telefone && <span className="font-mono">{f.telefone}</span>}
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
                                            <th className="px-4 py-2.5 font-semibold">Fornecedor</th>
                                            <th className="px-4 py-2.5 font-semibold">Serviço</th>
                                            <th className="px-4 py-2.5 font-semibold">E-mail</th>
                                            <th className="px-4 py-2.5 font-semibold">Telefone</th>
                                            <th className="px-4 py-2.5 font-semibold">Contatos</th>
                                            <th className="px-4 py-2.5 font-semibold">No terceiro</th>
                                            <th className="px-4 py-2.5 font-semibold text-right">Ações</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#262A33]">
                                        {fornecedoresFiltrados.map((f) => {
                                            const totalContatos = (f.contatos || []).length;
                                            const primeiroContato = totalContatos > 0 ? f.contatos[0] : null;
                                            const qtdNoTerceiro = pecasNoTerceiroPorForn.get(f.id)
                                                || pecasNoTerceiroPorForn.get(`nome:${String(f.nome || '').trim().toLowerCase()}`)
                                                || 0;
                                            return (
                                                <tr
                                                    key={f.id}
                                                    onClick={() => handleOpenFornecedorStats(f)}
                                                    className="hover:bg-[#1F232B]/70 transition-colors cursor-pointer group"
                                                >
                                                    <td className="px-4 py-2.5 font-semibold text-[#E7E9ED] group-hover:text-[#D97D3D] transition-colors">
                                                        {f.nome}
                                                    </td>
                                                    <td className="px-4 py-2.5 whitespace-nowrap">
                                                        <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded border border-[#C99A4A]/35 bg-[rgba(201,154,74,0.08)] text-[#C99A4A]">
                                                            {rotuloTipoServicoExterno(f.tipo)}
                                                        </span>
                                                    </td>
                                                    <td className="px-4 py-2.5 whitespace-nowrap text-xs">
                                                        {f.email ? (
                                                            <a
                                                                href={`mailto:${f.email}`}
                                                                onClick={(e) => e.stopPropagation()}
                                                                className="text-[#9DA2AE] hover:text-[#D97D3D] transition-colors"
                                                            >
                                                                {f.email}
                                                            </a>
                                                        ) : (
                                                            <span className="text-[#565B68]">—</span>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-2.5 whitespace-nowrap font-mono text-xs">
                                                        {f.telefone ? (
                                                            <a
                                                                href={`tel:${f.telefone}`}
                                                                onClick={(e) => e.stopPropagation()}
                                                                className="text-[#9DA2AE] hover:text-[#D97D3D] transition-colors"
                                                            >
                                                                {f.telefone}
                                                            </a>
                                                        ) : (
                                                            <span className="text-[#565B68]">—</span>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-2.5 whitespace-nowrap text-xs">
                                                        {totalContatos > 0 ? (
                                                            <div>
                                                                <span className="text-[#E7E9ED]">{primeiroContato.nome}</span>
                                                                {totalContatos > 1 && (
                                                                    <span className="ml-1.5 text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-[rgba(217,125,61,0.1)] text-[#D97D3D] border border-[#D97D3D]/30">
                                                                        +{totalContatos - 1}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        ) : (
                                                            <span className="text-[#565B68]">—</span>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-2.5 whitespace-nowrap font-mono text-xs">
                                                        {qtdNoTerceiro > 0 ? (
                                                            <span className="inline-flex items-center px-2 py-0.5 rounded border border-[#D97D3D]/35 bg-[rgba(217,125,61,0.1)] text-[#D97D3D] font-semibold">
                                                                {qtdNoTerceiro} {qtdNoTerceiro === 1 ? 'peça' : 'peças'}
                                                            </span>
                                                        ) : (
                                                            <span className="text-[#565B68]">—</span>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-2.5 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                                                        <div className="inline-flex items-center gap-1">
                                                            <button
                                                                type="button"
                                                                onClick={() => handleOpenFornecedorStats(f)}
                                                                className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] border border-[#262A33] bg-[#111318] hover:border-[#4A9D74]/50 text-[#9DA2AE] hover:text-[#E7E9ED] text-xs font-medium cursor-pointer transition-colors"
                                                                title="Ver histórico de envios"
                                                            >
                                                                <Eye className="w-3.5 h-3.5 text-[#4A9D74]" />
                                                                <span>Histórico</span>
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => abrirEditarFornecedor(f)}
                                                                className="p-1.5 text-[#7B808F] hover:text-[#D97D3D] hover:bg-[#1F232B] rounded-[6px] cursor-pointer transition-colors"
                                                                title={`Editar ${f.nome}`}
                                                            >
                                                                <Pencil className="w-3.5 h-3.5" />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleRemoveFornecedor(f)}
                                                                className="p-1.5 text-[#7B808F] hover:text-[#C85558] hover:bg-[#1F232B] rounded-[6px] cursor-pointer transition-colors"
                                                                title={`Remover ${f.nome}`}
                                                            >
                                                                <Trash2 className="w-3.5 h-3.5" />
                                                            </button>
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
                </div>
            ) : (
                <div className="bg-[#181B22] border border-[#262A33] rounded-[10px] overflow-hidden">
                    {clientesFiltrados.length === 0 ? (
                        <p className="p-8 text-xs text-[#565B68] text-center">
                            {busca ? 'Nenhum cliente encontrado.' : 'Nenhum cliente cadastrado ainda.'}
                        </p>
                    ) : (
                        <>
                            {/* Mobile */}
                            <div className="md:hidden divide-y divide-[#262A33]">
                                {clientesFiltrados.map((c) => {
                                    const totalContatos = (c.contatos || []).length;
                                    const qtdAtivas = osAtivasPorCliente.get(String(c.nome || '').trim().toLowerCase()) || 0;
                                    return (
                                        <div
                                            key={c.id}
                                            onClick={() => handleOpenStats(c)}
                                            className="p-3.5 space-y-2 hover:bg-[#1F232B]/50 cursor-pointer"
                                        >
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="min-w-0">
                                                    <div className="font-semibold text-sm text-[#E7E9ED] truncate">{c.nome}</div>
                                                    <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                                        {qtdAtivas > 0 && (
                                                            <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded border border-[#4A9D74]/35 bg-[rgba(74,157,116,0.1)] text-[#4A9D74]">
                                                                {qtdAtivas} O.S. ativa{qtdAtivas > 1 ? 's' : ''}
                                                            </span>
                                                        )}
                                                        {totalContatos > 0 && (
                                                            <span className="text-[10px] text-[#7B808F]">+{totalContatos} contato{totalContatos > 1 ? 's' : ''}</span>
                                                        )}
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                                                    <button type="button" onClick={() => handleOpenEdit(c)} className="p-1.5 text-[#7B808F] hover:text-[#D97D3D] rounded-[6px] cursor-pointer" title="Editar">
                                                        <Pencil className="w-3.5 h-3.5" />
                                                    </button>
                                                    <button type="button" onClick={() => handleRemove(c.id, c.nome)} className="p-1.5 text-[#7B808F] hover:text-[#C85558] rounded-[6px] cursor-pointer" title="Remover">
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                            </div>
                                            {(c.email || c.telefone) && (
                                                <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[#9DA2AE]">
                                                    {c.email && <span>{c.email}</span>}
                                                    {c.telefone && <span className="font-mono">{c.telefone}</span>}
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
                                            <th className="px-4 py-2.5 font-semibold">Cliente</th>
                                            <th className="px-4 py-2.5 font-semibold">E-mail</th>
                                            <th className="px-4 py-2.5 font-semibold">Telefone</th>
                                            <th className="px-4 py-2.5 font-semibold">Contatos</th>
                                            <th className="px-4 py-2.5 font-semibold">O.S. ativas</th>
                                            <th className="px-4 py-2.5 font-semibold text-right">Ações</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#262A33]">
                                        {clientesFiltrados.map((c) => {
                                            const totalContatos = (c.contatos || []).length;
                                            const primeiroContato = totalContatos > 0 ? c.contatos[0] : null;
                                            const qtdAtivas = osAtivasPorCliente.get(String(c.nome || '').trim().toLowerCase()) || 0;
                                            return (
                                                <tr
                                                    key={c.id}
                                                    onClick={() => handleOpenStats(c)}
                                                    className="hover:bg-[#1F232B]/70 transition-colors cursor-pointer group"
                                                >
                                                    <td className="px-4 py-2.5 font-semibold text-[#E7E9ED] group-hover:text-[#D97D3D] transition-colors">
                                                        {c.nome}
                                                    </td>
                                                    <td className="px-4 py-2.5 whitespace-nowrap text-xs">
                                                        {c.email ? (
                                                            <a
                                                                href={`mailto:${c.email}`}
                                                                onClick={(e) => e.stopPropagation()}
                                                                className="text-[#9DA2AE] hover:text-[#D97D3D] transition-colors"
                                                            >
                                                                {c.email}
                                                            </a>
                                                        ) : (
                                                            <span className="text-[#565B68]">—</span>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-2.5 whitespace-nowrap font-mono text-xs">
                                                        {c.telefone ? (
                                                            <a
                                                                href={`tel:${c.telefone}`}
                                                                onClick={(e) => e.stopPropagation()}
                                                                className="text-[#9DA2AE] hover:text-[#D97D3D] transition-colors"
                                                            >
                                                                {c.telefone}
                                                            </a>
                                                        ) : (
                                                            <span className="text-[#565B68]">—</span>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-2.5 whitespace-nowrap text-xs">
                                                        {totalContatos > 0 ? (
                                                            <div>
                                                                <span className="text-[#E7E9ED]">{primeiroContato.nome}</span>
                                                                {primeiroContato.cargo && (
                                                                    <span className="text-[#7B808F]"> · {primeiroContato.cargo}</span>
                                                                )}
                                                                {totalContatos > 1 && (
                                                                    <span className="ml-1.5 text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-[rgba(217,125,61,0.1)] text-[#D97D3D] border border-[#D97D3D]/30">
                                                                        +{totalContatos - 1}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        ) : (
                                                            <span className="text-[#565B68]">—</span>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-2.5 whitespace-nowrap font-mono text-xs">
                                                        {qtdAtivas > 0 ? (
                                                            <span className="inline-flex items-center px-2 py-0.5 rounded border border-[#4A9D74]/35 bg-[rgba(74,157,116,0.08)] text-[#4A9D74] font-semibold">
                                                                {qtdAtivas} ativa{qtdAtivas > 1 ? 's' : ''}
                                                            </span>
                                                        ) : (
                                                            <span className="text-[#565B68]">—</span>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-2.5 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                                                        <div className="inline-flex items-center gap-1">
                                                            <button
                                                                type="button"
                                                                onClick={() => handleOpenStats(c)}
                                                                className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] border border-[#262A33] bg-[#111318] hover:border-[#4A9D74]/50 text-[#9DA2AE] hover:text-[#E7E9ED] text-xs font-medium cursor-pointer transition-colors"
                                                                title="Ver histórico de O.S."
                                                            >
                                                                <Eye className="w-3.5 h-3.5 text-[#4A9D74]" />
                                                                <span>Histórico</span>
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleOpenEdit(c)}
                                                                className="p-1.5 text-[#7B808F] hover:text-[#D97D3D] hover:bg-[#1F232B] rounded-[6px] cursor-pointer transition-colors"
                                                                title="Editar cliente"
                                                            >
                                                                <Pencil className="w-3.5 h-3.5" />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleRemove(c.id, c.nome)}
                                                                className="p-1.5 text-[#7B808F] hover:text-[#C85558] hover:bg-[#1F232B] rounded-[6px] cursor-pointer transition-colors"
                                                                title="Remover cliente"
                                                            >
                                                                <Trash2 className="w-3.5 h-3.5" />
                                                            </button>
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
                </div>
            )}

            {/* Modal Novo Cliente */}
            <Modal
                isOpen={modalNovoCliente}
                onClose={() => setModalNovoCliente(false)}
                title="Novo Cliente"
                maxWidth="max-w-lg"
            >
                <form onSubmit={handleAdd} className="space-y-4">
                    <div>
                        <label className={labelCls}>
                            Nome da Empresa / Razão Social <span className="text-kanban-amber">*</span>
                        </label>
                        <div className="relative">
                            <Briefcase className="absolute left-3 top-2.5 w-4 h-4 text-[#565B68]" />
                            <input
                                type="text"
                                value={nome}
                                onChange={e => setNome(e.target.value)}
                                placeholder="Ex: Stihl do Brasil"
                                className={`${inputCls} pl-9`}
                                required
                                autoFocus
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className={labelCls}>E-mail Principal</label>
                            <div className="relative">
                                <Mail className="absolute left-3 top-2.5 w-4 h-4 text-[#565B68]" />
                                <input
                                    type="email"
                                    value={email}
                                    onChange={e => setEmail(e.target.value)}
                                    placeholder="contato@empresa.com"
                                    className={`${inputCls} pl-9`}
                                />
                            </div>
                        </div>

                        <div>
                            <label className={labelCls}>Telefone Principal</label>
                            <div className="relative">
                                <Phone className="absolute left-3 top-2.5 w-4 h-4 text-[#565B68]" />
                                <input
                                    type="tel"
                                    value={telefone}
                                    onChange={e => setTelefone(e.target.value)}
                                    placeholder="(11) 99999-9999"
                                    className={`${inputCls} pl-9`}
                                />
                            </div>
                        </div>
                    </div>

                    {/* Contatos Adicionais */}
                    <div className="pt-3 border-t border-[#262A33] space-y-2.5">
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold uppercase tracking-wider text-[#7B808F] flex items-center gap-1.5">
                                <UserPlus className="w-3.5 h-3.5 text-[#4A9D74]" /> Contatos Adicionais ({contatos.length})
                            </span>
                            {!showAddContatoForm && (
                                <button
                                    type="button"
                                    onClick={() => setShowAddContatoForm(true)}
                                    className="text-xs font-semibold text-kanban-amber hover:underline flex items-center gap-1 cursor-pointer"
                                >
                                    <Plus className="w-3.5 h-3.5" /> Adicionar Contato
                                </button>
                            )}
                        </div>

                        {contatos.length > 0 && (
                            <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                                {contatos.map(ct => (
                                    <div key={ct.id} className="flex items-center justify-between p-2 bg-[#111318] border border-[#262A33] rounded-[7px]">
                                        <div className="min-w-0 pr-2">
                                            <p className="text-xs font-semibold text-[#E7E9ED] truncate">
                                                {ct.nome} {ct.cargo && <span className="text-[#7B808F] font-normal">({ct.cargo})</span>}
                                            </p>
                                            <p className="text-[11px] text-[#7B808F] truncate">
                                                {ct.email || ct.telefone || 'Sem contato direto'}
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => handleRemoveContatoFromList(ct.id)}
                                            className="p-1 text-[#565B68] hover:text-[#C85558] transition-colors shrink-0 cursor-pointer"
                                        >
                                            <X className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}

                        {showAddContatoForm && (
                            <div className="p-3 bg-[#111318] border border-kanban-amber/40 rounded-[8px] space-y-2">
                                <div className="flex items-center justify-between">
                                    <span className="text-[11px] font-semibold text-kanban-amber uppercase">Novo Contato</span>
                                    <button type="button" onClick={() => setShowAddContatoForm(false)} className="text-[#565B68] hover:text-white cursor-pointer">
                                        <X className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                    <input
                                        type="text"
                                        placeholder="Nome (ex: João)"
                                        value={newContatoNome}
                                        onChange={e => setNewContatoNome(e.target.value)}
                                        className="px-2.5 py-1.5 bg-[#181B22] border border-[#333844] rounded text-xs text-white"
                                    />
                                    <input
                                        type="text"
                                        placeholder="Cargo (ex: PCP/Compras)"
                                        value={newContatoCargo}
                                        onChange={e => setNewContatoCargo(e.target.value)}
                                        className="px-2.5 py-1.5 bg-[#181B22] border border-[#333844] rounded text-xs text-white"
                                    />
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                    <input
                                        type="email"
                                        placeholder="E-mail"
                                        value={newContatoEmail}
                                        onChange={e => setNewContatoEmail(e.target.value)}
                                        className="px-2.5 py-1.5 bg-[#181B22] border border-[#333844] rounded text-xs text-white"
                                    />
                                    <input
                                        type="tel"
                                        placeholder="Telefone/WhatsApp"
                                        value={newContatoTelefone}
                                        onChange={e => setNewContatoTelefone(e.target.value)}
                                        className="px-2.5 py-1.5 bg-[#181B22] border border-[#333844] rounded text-xs text-white"
                                    />
                                </div>
                                <button
                                    type="button"
                                    onClick={handleAddContatoToList}
                                    disabled={!newContatoNome.trim()}
                                    className="w-full py-1.5 bg-[#4A9D74] hover:bg-[#3d8763] disabled:opacity-50 text-[#111318] font-semibold rounded text-xs cursor-pointer"
                                >
                                    Confirmar Contato
                                </button>
                            </div>
                        )}
                    </div>

                    {feedback && !editingCliente && (
                        <p className={`text-xs font-semibold text-center py-2 rounded-[7px] ${feedback.startsWith('Erro') ? 'text-[#C85558] bg-[rgba(200,85,88,0.1)]' : 'text-[#4A9D74] bg-[rgba(74,157,116,0.1)]'}`}>
                            {feedback}
                        </p>
                    )}

                    <div className="flex justify-end gap-2 pt-2 border-t border-[#262A33]">
                        <button
                            type="button"
                            onClick={() => setModalNovoCliente(false)}
                            className="px-3.5 py-2 rounded-[7px] border border-[#333844] text-xs font-semibold text-[#9DA2AE] hover:text-white cursor-pointer"
                        >
                            Cancelar
                        </button>
                        <button
                            type="submit"
                            disabled={saving}
                            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-[7px] bg-kanban-amber hover:bg-[#c46d32] disabled:opacity-60 text-[#111318] text-xs font-semibold transition-colors cursor-pointer"
                        >
                            <Plus className="w-3.5 h-3.5" />
                            {saving ? 'Salvando...' : 'Cadastrar cliente'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Modal Novo / Editar Fornecedor */}
            <Modal
                isOpen={modalNovoFornecedor}
                onClose={() => { setModalNovoFornecedor(false); resetFornecedorForm(); }}
                title={editandoFornecedor ? `Editar: ${editandoFornecedor.nome}` : 'Novo Fornecedor Externo'}
                maxWidth="max-w-lg"
            >
                <form onSubmit={handleSalvarFornecedor} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                        <div className="sm:col-span-7">
                            <label className={labelCls}>Empresa / Prestador <span className="text-kanban-amber">*</span></label>
                            <div className="relative">
                                <Briefcase className="absolute left-3 top-2.5 w-4 h-4 text-[#565B68]" />
                                <input
                                    type="text"
                                    value={novoFornecedorNome}
                                    onChange={(e) => setNovoFornecedorNome(e.target.value)}
                                    placeholder="Ex: TT Vale do Sinos"
                                    className={`${inputCls} pl-9`}
                                    required
                                    autoFocus
                                />
                            </div>
                        </div>
                        <div className="sm:col-span-5">
                            <label className={labelCls}>Tipo de Serviço</label>
                            <AppSelect
                                value={novoFornecedorTipo}
                                onChange={(e) => {
                                    setNovoFornecedorTipo(e.target.value);
                                    if (e.target.value !== 'outro') setNovoFornecedorOutroTipo('');
                                }}
                                className={inputCls}
                            >
                                {TIPOS_SERVICO_EXTERNO.map((t) => (
                                    <option key={t.id} value={t.id}>{t.label}</option>
                                ))}
                            </AppSelect>
                        </div>
                    </div>

                    {novoFornecedorTipo === 'outro' && (
                        <div>
                            <label className={labelCls}>Qual o tipo de serviço? <span className="text-kanban-amber">*</span></label>
                            <input
                                type="text"
                                value={novoFornecedorOutroTipo}
                                onChange={(e) => setNovoFornecedorOutroTipo(e.target.value)}
                                placeholder="Ex: Retífica cilíndrica, Solda laser, Banho de cromo..."
                                className={inputCls}
                                required
                            />
                        </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className={labelCls}>E-mail Principal</label>
                            <div className="relative">
                                <Mail className="absolute left-3 top-2.5 w-4 h-4 text-[#565B68]" />
                                <input
                                    type="email"
                                    value={novoFornecedorEmail}
                                    onChange={(e) => setNovoFornecedorEmail(e.target.value)}
                                    placeholder="contato@fornecedor.com"
                                    className={`${inputCls} pl-9`}
                                />
                            </div>
                        </div>
                        <div>
                            <label className={labelCls}>Telefone Principal</label>
                            <div className="relative">
                                <Phone className="absolute left-3 top-2.5 w-4 h-4 text-[#565B68]" />
                                <input
                                    type="tel"
                                    value={novoFornecedorTelefone}
                                    onChange={(e) => setNovoFornecedorTelefone(e.target.value)}
                                    placeholder="(11) 99999-9999"
                                    className={`${inputCls} pl-9`}
                                />
                            </div>
                        </div>
                    </div>

                    {/* Contatos Adicionais do Fornecedor */}
                    <div className="pt-3 border-t border-[#262A33] space-y-2.5">
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold uppercase tracking-wider text-[#7B808F] flex items-center gap-1.5">
                                <UserPlus className="w-3.5 h-3.5 text-[#4A9D74]" /> Contatos Adicionais ({fornecedorContatos.length})
                            </span>
                            {!showAddFornContato && (
                                <button
                                    type="button"
                                    onClick={() => setShowAddFornContato(true)}
                                    className="text-xs font-semibold text-kanban-amber hover:underline flex items-center gap-1 cursor-pointer"
                                >
                                    <Plus className="w-3.5 h-3.5" /> Adicionar Contato
                                </button>
                            )}
                        </div>

                        {fornecedorContatos.length > 0 && (
                            <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                                {fornecedorContatos.map((ct) => (
                                    <div key={ct.id} className="flex items-center justify-between p-2 bg-[#111318] border border-[#262A33] rounded-[7px]">
                                        <div className="min-w-0 pr-2">
                                            <p className="text-xs font-semibold text-[#E7E9ED] truncate">
                                                {ct.nome} {ct.cargo && <span className="text-[#7B808F] font-normal">({ct.cargo})</span>}
                                            </p>
                                            <p className="text-[11px] text-[#7B808F] truncate">
                                                {[ct.email, ct.telefone].filter(Boolean).join(' • ') || 'Sem contato direto'}
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => handleRemoveFornContato(ct.id)}
                                            className="p-1 text-[#565B68] hover:text-[#C85558] transition-colors shrink-0 cursor-pointer"
                                        >
                                            <X className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}

                        {showAddFornContato && (
                            <div className="p-3 bg-[#111318] border border-kanban-amber/40 rounded-[8px] space-y-2">
                                <div className="flex items-center justify-between">
                                    <span className="text-[11px] font-semibold text-kanban-amber uppercase">Novo Contato</span>
                                    <button type="button" onClick={() => setShowAddFornContato(false)} className="text-[#565B68] hover:text-white cursor-pointer">
                                        <X className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                    <input
                                        type="text"
                                        placeholder="Nome (ex: Carlos)"
                                        value={fornCtNome}
                                        onChange={(e) => setFornCtNome(e.target.value)}
                                        className="px-2.5 py-1.5 bg-[#181B22] border border-[#333844] rounded text-xs text-white"
                                    />
                                    <input
                                        type="text"
                                        placeholder="Cargo (ex: Comercial/Coleta)"
                                        value={fornCtCargo}
                                        onChange={(e) => setFornCtCargo(e.target.value)}
                                        className="px-2.5 py-1.5 bg-[#181B22] border border-[#333844] rounded text-xs text-white"
                                    />
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                    <input
                                        type="email"
                                        placeholder="E-mail"
                                        value={fornCtEmail}
                                        onChange={(e) => setFornCtEmail(e.target.value)}
                                        className="px-2.5 py-1.5 bg-[#181B22] border border-[#333844] rounded text-xs text-white"
                                    />
                                    <input
                                        type="tel"
                                        placeholder="Telefone/WhatsApp"
                                        value={fornCtTelefone}
                                        onChange={(e) => setFornCtTelefone(e.target.value)}
                                        className="px-2.5 py-1.5 bg-[#181B22] border border-[#333844] rounded text-xs text-white"
                                    />
                                </div>
                                <button
                                    type="button"
                                    onClick={handleAddFornContatoToList}
                                    disabled={!fornCtNome.trim()}
                                    className="w-full py-1.5 bg-[#4A9D74] hover:bg-[#3d8763] disabled:opacity-50 text-[#111318] font-semibold rounded text-xs cursor-pointer"
                                >
                                    Confirmar Contato
                                </button>
                            </div>
                        )}
                    </div>

                    <div className="flex justify-end gap-2 pt-2 border-t border-[#262A33]">
                        <button
                            type="button"
                            onClick={() => { setModalNovoFornecedor(false); resetFornecedorForm(); }}
                            className="px-3.5 py-2 rounded-[7px] border border-[#333844] text-xs font-semibold text-[#9DA2AE] hover:text-white cursor-pointer"
                        >
                            Cancelar
                        </button>
                        <button
                            type="submit"
                            disabled={salvandoFornecedor}
                            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-[7px] bg-kanban-amber hover:bg-[#c46d32] disabled:opacity-60 text-[#111318] text-xs font-semibold transition-colors cursor-pointer"
                        >
                            <Plus className="w-3.5 h-3.5" />
                            {salvandoFornecedor ? 'Salvando...' : (editandoFornecedor ? 'Salvar alterações' : 'Cadastrar fornecedor')}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Edit Client Modal */}
            <Modal
                isOpen={!!editingCliente}
                onClose={() => setEditingCliente(null)}
                title={`Editar: ${editingCliente?.nome}`}
                maxWidth="max-w-lg"
            >
                <form onSubmit={handleUpdate} className="space-y-4 font-sans">
                    <div>
                        <label className={labelCls}>Nome da Empresa <span className="text-kanban-amber">*</span></label>
                        <div className="relative">
                            <Briefcase className="absolute left-3 top-2.5 w-4 h-4 text-[#565B68]" />
                            <input
                                type="text"
                                value={editNome}
                                onChange={e => setEditNome(e.target.value)}
                                className={`${inputCls} pl-9`}
                                required
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className={labelCls}>E-mail Principal</label>
                            <div className="relative">
                                <Mail className="absolute left-3 top-2.5 w-4 h-4 text-[#565B68]" />
                                <input
                                    type="email"
                                    value={editEmail}
                                    onChange={e => setEditEmail(e.target.value)}
                                    className={`${inputCls} pl-9`}
                                    placeholder="opcional"
                                />
                            </div>
                        </div>

                        <div>
                            <label className={labelCls}>Telefone Principal</label>
                            <div className="relative">
                                <Phone className="absolute left-3 top-2.5 w-4 h-4 text-[#565B68]" />
                                <input
                                    type="tel"
                                    value={editTelefone}
                                    onChange={e => setEditTelefone(e.target.value)}
                                    className={`${inputCls} pl-9`}
                                    placeholder="opcional"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Editar Contatos Secundários */}
                    <div className="pt-3 border-t border-[#262A33] space-y-3">
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold uppercase tracking-wider text-[#7B808F] flex items-center gap-1.5">
                                <UserPlus className="w-4 h-4 text-[#4A9D74]" /> Contatos Adicionais ({editContatos.length})
                            </span>
                            {!showEditContatoForm && (
                                <button
                                    type="button"
                                    onClick={() => setShowEditContatoForm(true)}
                                    className="text-xs font-bold text-[#D97D3D] hover:underline flex items-center gap-1"
                                >
                                    <Plus className="w-3.5 h-3.5" /> Adicionar Contato
                                </button>
                            )}
                        </div>

                        {editContatos.length > 0 && (
                            <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                                {editContatos.map(ct => (
                                    <div key={ct.id} className="flex items-center justify-between p-2.5 bg-[#111318] border border-[#262A33] rounded-lg text-xs">
                                        <div>
                                            <p className="font-bold text-[#E7E9ED]">{ct.nome} {ct.cargo && <span className="text-[#565B68] font-normal">({ct.cargo})</span>}</p>
                                            <p className="text-[11px] text-[#7B808F] mt-0.5">{ct.email || ct.telefone || 'Sem contato direto'}</p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => handleRemoveEditContatoFromList(ct.id)}
                                            className="p-1 text-[#565B68] hover:text-[#C85558] transition-colors"
                                        >
                                            <X className="w-4 h-4" />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}

                        {showEditContatoForm && (
                            <div className="p-3 bg-[#111318] border border-[#262A33] rounded-xl space-y-2.5">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-bold text-[#D97D3D] uppercase">Novo Contato</span>
                                    <button type="button" onClick={() => setShowEditContatoForm(false)} className="text-[#565B68] hover:text-[#E7E9ED]">
                                        <X className="w-4 h-4" />
                                    </button>
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                    <input
                                        type="text"
                                        placeholder="Nome"
                                        value={editContatoNome}
                                        onChange={e => setEditContatoNome(e.target.value)}
                                        className="px-2.5 py-1.5 bg-[#181B22] border border-[#333844] rounded text-xs text-white"
                                    />
                                    <input
                                        type="text"
                                        placeholder="Cargo"
                                        value={editContatoCargo}
                                        onChange={e => setEditContatoCargo(e.target.value)}
                                        className="px-2.5 py-1.5 bg-[#181B22] border border-[#333844] rounded text-xs text-white"
                                    />
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                    <input
                                        type="email"
                                        placeholder="E-mail"
                                        value={editContatoEmail}
                                        onChange={e => setEditContatoEmail(e.target.value)}
                                        className="px-2.5 py-1.5 bg-[#181B22] border border-[#333844] rounded text-xs text-white"
                                    />
                                    <input
                                        type="tel"
                                        placeholder="Telefone"
                                        value={editContatoTelefone}
                                        onChange={e => setEditContatoTelefone(e.target.value)}
                                        className="px-2.5 py-1.5 bg-[#181B22] border border-[#333844] rounded text-xs text-white"
                                    />
                                </div>
                                <button
                                    type="button"
                                    onClick={handleAddEditContatoToList}
                                    disabled={!editContatoNome.trim()}
                                    className="w-full py-1.5 bg-[#4A9D74] hover:bg-[#3d8763] disabled:opacity-50 text-[#111318] font-semibold rounded text-xs uppercase"
                                >
                                    Incluir na Lista
                                </button>
                            </div>
                        )}
                    </div>

                    <div className="flex justify-end gap-3 pt-4 border-t border-[#262A33]">
                        <button
                            type="button"
                            onClick={() => setEditingCliente(null)}
                            className="px-4 py-2 text-sm font-bold text-[#7B808F] hover:text-[#E7E9ED] border border-[#333844] hover:border-[#424856] rounded-lg transition-colors"
                        >
                            Cancelar
                        </button>
                        <button
                            type="submit"
                            disabled={updating || !editNome.trim()}
                            className="px-6 py-2 text-sm font-semibold bg-kanban-amber hover:bg-[#c46d32] text-[#111318] rounded-lg transition-colors disabled:opacity-60 flex items-center gap-2"
                        >
                            <Plus className="w-4 h-4" />
                            {updating ? 'Salvando...' : 'Salvar Alterações'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Custom Delete Confirmation Modal */}
            {confirmDelete && (() => {
                const ehForn = confirmDelete.tipo === 'fornecedor';
                const qtdPend = ehForn
                    ? (pecasNoTerceiroPorForn.get(confirmDelete.id)
                        || pecasNoTerceiroPorForn.get(`nome:${String(confirmDelete.nome || '').trim().toLowerCase()}`)
                        || 0)
                    : (osAtivasPorCliente.get(String(confirmDelete.nome || '').trim().toLowerCase()) || 0);
                const bloqueado = ehForn && qtdPend > 0;
                return (
                    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] p-4 bg-black/60 backdrop-blur-sm font-sans">
                        <div className="bg-[#181B22] border border-[#333844] rounded-2xl shadow-2xl p-5 w-full max-w-sm">
                            <div className="flex items-start gap-3.5 mb-4">
                                <div className="p-2 bg-[rgba(200,85,88,0.1)] rounded-xl border border-[#C85558]/20 shrink-0">
                                    <AlertTriangle className="w-5 h-5 text-[#C85558]" />
                                </div>
                                <div>
                                    <h3 className="font-semibold text-[#E7E9ED] text-sm">
                                        {bloqueado
                                            ? 'Não é possível excluir fornecedor'
                                            : (ehForn ? 'Excluir fornecedor' : 'Excluir cliente')}
                                    </h3>
                                    <p className="text-[#7B808F] text-xs mt-1 leading-relaxed">
                                        {bloqueado ? (
                                            <>
                                                <span className="font-semibold text-[#E7E9ED]">&quot;{confirmDelete.nome}&quot;</span> ainda tem{' '}
                                                <strong className="text-[#C85558]">{qtdPend} {qtdPend === 1 ? 'peça' : 'peças'} no terceiro</strong>. Registre o retorno antes de excluir.
                                            </>
                                        ) : (
                                            <>
                                                Tem certeza que deseja excluir <span className="font-semibold text-[#E7E9ED]">&quot;{confirmDelete.nome}&quot;</span>?
                                            </>
                                        )}
                                    </p>
                                </div>
                            </div>
                            {!bloqueado && !ehForn && qtdPend > 0 && (
                                <div className="mb-4 px-3 py-2 rounded-lg bg-[rgba(201,154,74,0.1)] border border-[#C99A4A]/35 text-[11.5px] text-[#C99A4A] leading-snug">
                                    Atenção: há <strong>{qtdPend} O.S. ativa{qtdPend > 1 ? 's' : ''}</strong> para este cliente. O histórico das O.S. será mantido, mas ele sairá do cadastro.
                                </div>
                            )}
                            <div className="flex gap-2 justify-end">
                                <button
                                    type="button"
                                    onClick={() => setConfirmDelete(null)}
                                    disabled={deleting}
                                    className="px-3.5 py-2 text-xs font-semibold text-[#7B808F] hover:text-[#E7E9ED] border border-[#333844] hover:border-[#424856] rounded-lg transition-colors cursor-pointer"
                                >
                                    {bloqueado ? 'Entendi' : 'Cancelar'}
                                </button>
                                {!bloqueado && (
                                    <button
                                        type="button"
                                        onClick={confirmHandleRemove}
                                        disabled={deleting}
                                        className="px-4 py-2 text-xs font-semibold bg-[#C85558] hover:bg-red-500 text-white rounded-lg transition-colors disabled:opacity-60 flex items-center gap-1.5 cursor-pointer"
                                    >
                                        <Trash2 className="w-3.5 h-3.5" />
                                        {deleting ? 'Excluindo...' : 'Confirmar exclusão'}
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                );
            })()}

            {/* Modal Histórico & Indicadores do Fornecedor */}
            <Modal
                isOpen={!!viewingFornecedor}
                onClose={() => { setViewingFornecedor(null); setFornStatsData([]); }}
                title={viewingFornecedor ? `${viewingFornecedor.nome} · ${rotuloTipoServicoExterno(viewingFornecedor.tipo)}` : ''}
                maxWidth="max-w-3xl"
            >
                {viewingFornecedor && (() => {
                    const ativasForn = fornStatsData.filter((o) => o.status !== 'Concluído');
                    const concluidasForn = fornStatsData.filter((o) => o.status === 'Concluído');
                    const diasRetornadas = concluidasForn
                        .map((o) => (o.enviado_em && o.voltou_em ? diasEntre(o.enviado_em, o.voltou_em) : null))
                        .filter((d) => d != null && d >= 0);
                    const mediaDias = diasRetornadas.length
                        ? diasRetornadas.reduce((a, b) => a + b, 0) / diasRetornadas.length
                        : null;
                    const diasAbertas = ativasForn
                        .map((o) => (o.enviado_em ? diasEntre(o.enviado_em, null) : null))
                        .filter((d) => d != null && d >= 0);
                    const maiorTempoFora = diasAbertas.length ? Math.max(...diasAbertas) : null;

                    const listaFiltrada = fornTabStats === 'ativas'
                        ? ativasForn
                        : fornTabStats === 'concluidas'
                            ? concluidasForn
                            : fornStatsData;

                    const contatosForn = Array.isArray(viewingFornecedor.contatos) ? viewingFornecedor.contatos : [];
                    const temContato = viewingFornecedor.email || viewingFornecedor.telefone || contatosForn.length > 0;

                    return (
                        <div className="space-y-4">
                            {/* Faixa compacta de contato (sempre visível para manter padrão com Clientes) */}
                            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-[8px] bg-[#111318] border border-[#262A33] text-xs">
                                {temContato ? (
                                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                                        {viewingFornecedor.email && (
                                            <a href={`mailto:${viewingFornecedor.email}`} className="text-[#9DA2AE] hover:text-[#D97D3D] inline-flex items-center gap-1.5">
                                                <Mail className="w-3.5 h-3.5 text-[#4A9D74]" />
                                                <span>{viewingFornecedor.email}</span>
                                            </a>
                                        )}
                                        {viewingFornecedor.telefone && (
                                            <a href={`tel:${viewingFornecedor.telefone}`} className="text-[#9DA2AE] hover:text-[#D97D3D] font-mono inline-flex items-center gap-1.5">
                                                <Phone className="w-3.5 h-3.5 text-[#4A9D74]" />
                                                <span>{viewingFornecedor.telefone}</span>
                                            </a>
                                        )}
                                        {contatosForn.map((ct, idx) => (
                                            <span key={ct.id || idx} className="text-[11px] text-[#7B808F] bg-[#181B22] border border-[#262A33] px-2 py-0.5 rounded">
                                                <strong className="text-[#E7E9ED] font-medium">{ct.nome}</strong>
                                                {ct.cargo ? ` (${ct.cargo})` : ''}
                                                {ct.telefone || ct.email ? ` · ${ct.telefone || ct.email}` : ''}
                                            </span>
                                        ))}
                                    </div>
                                ) : (
                                    <span className="text-[#565B68]">Sem e-mail ou telefone cadastrado</span>
                                )}
                                <button
                                    type="button"
                                    onClick={() => {
                                        const alvo = viewingFornecedor;
                                        setViewingFornecedor(null);
                                        abrirEditarFornecedor(alvo);
                                    }}
                                    className="text-[11px] font-semibold text-[#D97D3D] hover:underline shrink-0 cursor-pointer"
                                >
                                    {temContato ? 'Editar' : '+ Adicionar contato'}
                                </button>
                            </div>

                            {/* KPIs do fornecedor */}
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                                <div className="bg-[#111318] border border-[#262A33] rounded-[8px] p-3">
                                    <p className="text-[10px] uppercase tracking-wider text-[#7B808F] font-semibold">Peças lá agora</p>
                                    <p className={`text-xl font-mono font-semibold mt-1 ${ativasForn.length > 0 ? 'text-[#C99A4A]' : 'text-[#E7E9ED]'}`}>
                                        {ativasForn.length}
                                    </p>
                                </div>
                                <div className="bg-[#111318] border border-[#262A33] rounded-[8px] p-3">
                                    <p className="text-[10px] uppercase tracking-wider text-[#7B808F] font-semibold">Tempo médio</p>
                                    <p className="text-xl font-mono font-semibold mt-1 text-[#E7E9ED]">
                                        {mediaDias != null ? `${mediaDias.toFixed(1)}d` : '—'}
                                    </p>
                                </div>
                                <div className="bg-[#111318] border border-[#262A33] rounded-[8px] p-3">
                                    <p className="text-[10px] uppercase tracking-wider text-[#7B808F] font-semibold">Total de envios</p>
                                    <p className="text-xl font-mono font-semibold mt-1 text-[#E7E9ED]">
                                        {fornStatsData.length}
                                    </p>
                                </div>
                                <div className="bg-[#111318] border border-[#262A33] rounded-[8px] p-3">
                                    <p className="text-[10px] uppercase tracking-wider text-[#7B808F] font-semibold">Mais tempo fora</p>
                                    <p className={`text-xl font-mono font-semibold mt-1 ${
                                        maiorTempoFora != null && mediaDias != null && maiorTempoFora > mediaDias + 1
                                            ? 'text-[#C85558]'
                                            : 'text-[#E7E9ED]'
                                    }`}>
                                        {maiorTempoFora != null ? `${Math.round(maiorTempoFora)}d` : '—'}
                                    </p>
                                </div>
                            </div>

                            {/* Abas de filtro (padrão segmentado) */}
                            <div className="flex items-center justify-between gap-2">
                                <div className="inline-flex items-center gap-1 p-1 bg-[#111318] border border-[#262A33] rounded-[8px]">
                                    {[
                                        { id: 'todas', label: `Todas (${fornStatsData.length})` },
                                        { id: 'ativas', label: `Lá agora (${ativasForn.length})` },
                                        { id: 'concluidas', label: `Retornaram (${concluidasForn.length})` },
                                    ].map((t) => (
                                        <button
                                            key={t.id}
                                            type="button"
                                            onClick={() => setFornTabStats(t.id)}
                                            className={`px-2.5 py-1 rounded-[6px] text-xs font-semibold cursor-pointer transition-colors ${
                                                fornTabStats === t.id
                                                    ? 'bg-[#D97D3D] text-[#111318]'
                                                    : 'text-[#7B808F] hover:text-[#E7E9ED]'
                                            }`}
                                        >
                                            {t.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Tabela compacta de envios */}
                            {fornStatsLoading ? (
                                <p className="text-xs text-[#7B808F] text-center py-8">Carregando histórico do fornecedor…</p>
                            ) : listaFiltrada.length === 0 ? (
                                <p className="text-xs text-[#565B68] text-center py-8 border border-dashed border-[#262A33] rounded-[8px]">
                                    Nenhum envio encontrado neste filtro.
                                </p>
                            ) : (
                                <div className="border border-[#262A33] rounded-[8px] bg-[#111318] overflow-x-auto max-h-[340px] overflow-y-auto">
                                    <table className="w-full text-xs text-left">
                                        <thead className="text-[10px] uppercase tracking-wider text-[#6E7484] bg-[#1F232B] border-b border-[#262A33] sticky top-0">
                                            <tr>
                                                <th className="px-3 py-2 font-semibold">Peça</th>
                                                <th className="px-3 py-2 font-semibold">Cliente</th>
                                                <th className="px-3 py-2 font-semibold">Saiu</th>
                                                <th className="px-3 py-2 font-semibold">Voltou</th>
                                                <th className="px-3 py-2 font-semibold">Tempo</th>
                                                <th className="px-3 py-2 font-semibold text-right">Status</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[#262A33]">
                                            {listaFiltrada.map((o) => {
                                                const dias = o.enviado_em ? diasEntre(o.enviado_em, o.voltou_em) : null;
                                                const acimaMedia = o.status !== 'Concluído' && dias != null && mediaDias != null && dias > mediaDias + 1;
                                                return (
                                                    <tr key={o.id} className="hover:bg-[#181B22] transition-colors">
                                                        <td className="px-3 py-2 whitespace-nowrap">
                                                            <span className="font-semibold text-[#E7E9ED]">{o.codigo_peca || 'O.S.'}</span>
                                                            {o.codigo_molde && (
                                                                <span className="ml-1.5 font-mono text-[10px] text-[#9DA2AE] bg-[#181B22] border border-[#262A33] px-1.5 py-0.5 rounded">
                                                                    {o.codigo_molde}
                                                                </span>
                                                            )}
                                                        </td>
                                                        <td className="px-3 py-2 text-[#9DA2AE] truncate max-w-[160px]">
                                                            {o.cliente || <span className="text-[#565B68]">—</span>}
                                                        </td>
                                                        <td className="px-3 py-2 whitespace-nowrap font-mono text-[#9DA2AE]">
                                                            {o.enviado_em ? format(new Date(o.enviado_em), 'dd/MM/yyyy') : <span className="text-[#565B68]">—</span>}
                                                        </td>
                                                        <td className="px-3 py-2 whitespace-nowrap font-mono text-[#9DA2AE]">
                                                            {o.voltou_em ? format(new Date(o.voltou_em), 'dd/MM/yyyy') : <span className="text-[#565B68]">—</span>}
                                                        </td>
                                                        <td className="px-3 py-2 whitespace-nowrap font-mono">
                                                            {dias != null ? (
                                                                <span className={`font-semibold ${acimaMedia ? 'text-[#C85558]' : 'text-[#E7E9ED]'}`}>
                                                                    {Math.round(dias)}d
                                                                </span>
                                                            ) : (
                                                                <span className="text-[#565B68]">—</span>
                                                            )}
                                                        </td>
                                                        <td className="px-3 py-2 whitespace-nowrap text-right">
                                                            <span className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded border ${
                                                                o.status === 'Concluído'
                                                                    ? 'border-[#4A9D74]/35 bg-[#4A9D74]/10 text-[#4A9D74]'
                                                                    : 'border-[#C99A4A]/35 bg-[#C99A4A]/10 text-[#C99A4A]'
                                                            }`}>
                                                                {labelStatusExterno(o)}
                                                            </span>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    );
                })()}
            </Modal>

            {/* Client Stats & Full Kanban History Modal */}
            <Modal
                isOpen={!!viewingStats}
                onClose={() => { setViewingStats(null); setStatsData([]); }}
                title={viewingStats?.nome || 'Histórico do cliente'}
                maxWidth="max-w-3xl"
            >
                {statsLoading ? (
                    <p className="text-xs text-[#7B808F] text-center py-10">Carregando histórico de O.S.…</p>
                ) : (() => {
                    const sum = getStatsSummary();
                    const listaFiltrada = (statsData || []).filter((os) => {
                        if (activeTabStats === 'ativas') return os.status !== 'Concluído' && os.status !== 'Excluído';
                        if (activeTabStats === 'concluidas') return os.status === 'Concluído';
                        return true;
                    });
                    const labelSetorOs = (s) => {
                        if (s === 'EDM_FIO') return 'EDM Fio';
                        if (s === 'CONVENCIONAL') return 'Máq. Conv.';
                        if (s === 'EXTERNO') return 'Externo';
                        if (s === 'TORNO') return 'Torno';
                        return 'CNC';
                    };
                    const clsSetorOs = (s) => {
                        if (s === 'EDM_FIO') return 'bg-[rgba(74,157,116,0.1)] border-[#4A9D74]/40 text-[#4A9D74]';
                        if (s === 'CONVENCIONAL') return 'bg-[rgba(91,141,239,0.12)] border-[#5B8DEF]/40 text-[#8AB4F8]';
                        if (s === 'EXTERNO') return 'bg-[rgba(201,154,74,0.1)] border-[#C99A4A]/40 text-[#C99A4A]';
                        return 'bg-[rgba(123,128,143,0.12)] border-[#7B808F]/40 text-[#9DA2AE]';
                    };

                    return (
                        <div className="space-y-4 font-sans">
                            {/* Faixa compacta de contato (sempre visível para manter padrão com Fornecedores) */}
                            {(() => {
                                const temContatoCli = Boolean(viewingStats?.email || viewingStats?.telefone || (viewingStats?.contatos || []).length > 0);
                                return (
                                    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-[8px] bg-[#111318] border border-[#262A33] text-xs">
                                        {temContatoCli ? (
                                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                                                {viewingStats?.email && (
                                                    <a href={`mailto:${viewingStats.email}`} className="text-[#9DA2AE] hover:text-[#D97D3D] inline-flex items-center gap-1.5">
                                                        <Mail className="w-3.5 h-3.5 text-[#4A9D74]" />
                                                        <span>{viewingStats.email}</span>
                                                    </a>
                                                )}
                                                {viewingStats?.telefone && (
                                                    <a href={`tel:${viewingStats.telefone}`} className="text-[#9DA2AE] hover:text-[#D97D3D] font-mono inline-flex items-center gap-1.5">
                                                        <Phone className="w-3.5 h-3.5 text-[#4A9D74]" />
                                                        <span>{viewingStats.telefone}</span>
                                                    </a>
                                                )}
                                                {Array.isArray(viewingStats?.contatos) && viewingStats.contatos.map((ct, idx) => (
                                                    <span key={idx} className="text-[11px] text-[#7B808F] bg-[#181B22] border border-[#262A33] px-2 py-0.5 rounded">
                                                        <strong className="text-[#E7E9ED] font-medium">{ct.nome}</strong>
                                                        {ct.cargo ? ` (${ct.cargo})` : ''}
                                                        {ct.telefone || ct.email ? ` · ${ct.telefone || ct.email}` : ''}
                                                    </span>
                                                ))}
                                            </div>
                                        ) : (
                                            <span className="text-[#565B68]">Sem e-mail ou telefone cadastrado</span>
                                        )}
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const alvo = viewingStats;
                                                setViewingStats(null);
                                                handleOpenEdit(alvo);
                                            }}
                                            className="text-[11px] font-semibold text-[#D97D3D] hover:underline shrink-0 cursor-pointer"
                                        >
                                            {temContatoCli ? 'Editar' : '+ Adicionar contato'}
                                        </button>
                                    </div>
                                );
                            })()}

                            {/* KPIs compactos no padrão Fornecedor */}
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                                <div className="bg-[#111318] border border-[#262A33] rounded-[8px] p-3">
                                    <p className="text-[10px] uppercase tracking-wider text-[#7B808F] font-semibold">Total de O.S.</p>
                                    <p className="text-xl font-mono font-semibold mt-1 text-[#E7E9ED]">{sum.total}</p>
                                </div>
                                <div className="bg-[#111318] border border-[#262A33] rounded-[8px] p-3">
                                    <p className="text-[10px] uppercase tracking-wider text-[#7B808F] font-semibold">Últimos 30d</p>
                                    <p className="text-xl font-mono font-semibold mt-1 text-[#E7E9ED]">{sum.last30Days}</p>
                                </div>
                                <div className="bg-[#111318] border border-[#262A33] rounded-[8px] p-3">
                                    <p className="text-[10px] uppercase tracking-wider text-[#7B808F] font-semibold">Em andamento</p>
                                    <p className={`text-xl font-mono font-semibold mt-1 ${sum.active > 0 ? 'text-[#D97D3D]' : 'text-[#E7E9ED]'}`}>{sum.active}</p>
                                </div>
                                <div className="bg-[#111318] border border-[#262A33] rounded-[8px] p-3">
                                    <p className="text-[10px] uppercase tracking-wider text-[#7B808F] font-semibold">Concluídas</p>
                                    <p className="text-xl font-mono font-semibold mt-1 text-[#4A9D74]">{sum.concluded}</p>
                                </div>
                            </div>

                            {/* Abas de filtro */}
                            <div className="flex items-center justify-between gap-2">
                                <div className="inline-flex items-center gap-1 p-1 bg-[#111318] border border-[#262A33] rounded-[8px]">
                                    {[
                                        { id: 'todas', label: `Todas (${statsData.length})` },
                                        { id: 'ativas', label: `Ativas (${sum.active})` },
                                        { id: 'concluidas', label: `Concluídas (${sum.concluded})` },
                                    ].map((t) => (
                                        <button
                                            key={t.id}
                                            type="button"
                                            onClick={() => setActiveTabStats(t.id)}
                                            className={`px-2.5 py-1 rounded-[6px] text-xs font-semibold cursor-pointer transition-colors ${
                                                activeTabStats === t.id
                                                    ? 'bg-[#D97D3D] text-[#111318]'
                                                    : 'text-[#7B808F] hover:text-[#E7E9ED]'
                                            }`}
                                        >
                                            {t.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Tabela compacta de O.S. */}
                            {listaFiltrada.length === 0 ? (
                                <p className="text-xs text-[#565B68] text-center py-8 border border-dashed border-[#262A33] rounded-[8px]">
                                    Nenhuma O.S. encontrada neste filtro.
                                </p>
                            ) : (
                                <div className="border border-[#262A33] rounded-[8px] bg-[#111318] overflow-x-auto max-h-[340px] overflow-y-auto">
                                    <table className="w-full text-xs text-left">
                                        <thead className="text-[10px] uppercase tracking-wider text-[#6E7484] bg-[#1F232B] border-b border-[#262A33] sticky top-0">
                                            <tr>
                                                <th className="px-3 py-2 font-semibold">Peça</th>
                                                <th className="px-3 py-2 font-semibold">Setor</th>
                                                <th className="px-3 py-2 font-semibold">Máquina</th>
                                                <th className="px-3 py-2 font-semibold">Prazo</th>
                                                <th className="px-3 py-2 font-semibold text-right">Status</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[#262A33]">
                                            {listaFiltrada.map((os) => {
                                                const setorName = os.setor || 'CNC';
                                                const statusColor = os.status === 'Concluído'
                                                    ? 'bg-[rgba(74,157,116,0.1)] border-[#4A9D74]/40 text-[#4A9D74]'
                                                    : os.status === 'Em Usinagem' || os.status === 'Em Corte'
                                                    ? 'bg-[rgba(123,128,143,0.12)] border-[#7B808F]/40 text-[#9DA2AE]'
                                                    : os.status === 'Set-up' || os.status === 'Setup'
                                                    ? 'bg-[rgba(217,125,61,0.12)] border-[#D97D3D]/40 text-[#D97D3D]'
                                                    : 'bg-[#181B22] border-[#333844] text-[#9DA2AE]';

                                                return (
                                                    <tr key={os.id} className="hover:bg-[#181B22] transition-colors">
                                                        <td className="px-3 py-2">
                                                            <span className="font-semibold text-[#E7E9ED]">{os.codigo_peca || 'S/N'}</span>
                                                            {os.quantidade > 1 && (
                                                                <span className="ml-1.5 text-[10.5px] font-mono text-[#7B808F]">
                                                                    {os.quantidade_concluida || 0}/{os.quantidade}
                                                                </span>
                                                            )}
                                                        </td>
                                                        <td className="px-3 py-2 whitespace-nowrap">
                                                            <span className={`text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded border ${clsSetorOs(setorName)}`}>
                                                                {labelSetorOs(setorName)}
                                                            </span>
                                                        </td>
                                                        <td className="px-3 py-2 whitespace-nowrap text-[#9DA2AE]">
                                                            {os.maquina_nome || <span className="text-[#565B68]">—</span>}
                                                        </td>
                                                        <td className="px-3 py-2 whitespace-nowrap font-mono text-[#9DA2AE]">
                                                            {os.prazo_entrega ? format(new Date(os.prazo_entrega), 'dd/MM/yyyy') : <span className="text-[#565B68]">—</span>}
                                                        </td>
                                                        <td className="px-3 py-2 whitespace-nowrap text-right">
                                                            <span className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded border ${statusColor}`}>
                                                                {os.status}
                                                            </span>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    );
                })()}
            </Modal>
        </div>
    );
}
