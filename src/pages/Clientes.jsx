import React, { useEffect, useState } from 'react';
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
    } = useAppStore();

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
        if (!nome.trim()) return;
        setSaving(true);
        try {
            await addCliente({
                nome: nome.trim(),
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
        if (!editNome.trim() || !editingCliente) return;
        setUpdating(true);
        try {
            await editCliente(editingCliente.id, {
                nome: editNome.trim(),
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
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[#262A33] pb-3">
                <div>
                    <h2 className="font-['Space_Grotesk'] text-lg font-semibold text-[#E7E9ED]">Clientes &amp; Fornecedores</h2>
                    <p className="text-[#7B808F] text-xs mt-0.5">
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
                    <div className="px-4 py-3 border-b border-[#262A33] bg-[#1F232B]/70 flex items-center justify-between">
                        <h3 className="font-semibold text-[#E7E9ED] text-[13px]">Fornecedores cadastrados</h3>
                        <span className="text-[11px] font-mono text-[#7B808F]">{fornecedoresFiltrados.length}</span>
                    </div>
                    {fornecedoresFiltrados.length === 0 ? (
                        <p className="p-6 text-xs text-[#565B68] text-center">
                            {busca ? 'Nenhum fornecedor encontrado para essa busca.' : 'Nenhum fornecedor externo cadastrado ainda. Clique em "+ Novo Fornecedor" acima.'}
                        </p>
                    ) : (
                        <div className="divide-y divide-[#262A33]">
                            {fornecedoresFiltrados.map((f) => {
                                const totalContatos = (f.contatos || []).length;
                                return (
                                    <div
                                        key={f.id}
                                        onClick={() => handleOpenFornecedorStats(f)}
                                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 hover:bg-[#1F232B]/50 transition-colors group cursor-pointer"
                                    >
                                        <div className="flex items-start gap-3 min-w-0">
                                            <div className="w-8 h-8 rounded-[8px] bg-[rgba(201,154,74,0.1)] border border-[#C99A4A]/30 flex items-center justify-center shrink-0 mt-0.5">
                                                <Truck className="w-3.5 h-3.5 text-[#C99A4A]" />
                                            </div>
                                            <div className="min-w-0">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <p className="font-semibold text-[13px] text-[#E7E9ED] group-hover:text-[#D97D3D] transition-colors truncate">{f.nome}</p>
                                                    <span className="text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded border border-[#C99A4A]/35 bg-[rgba(201,154,74,0.08)] text-[#C99A4A]">
                                                        {rotuloTipoServicoExterno(f.tipo)}
                                                    </span>
                                                    {totalContatos > 0 && (
                                                        <span className="text-[10px] font-semibold bg-[rgba(217,125,61,0.1)] text-[#D97D3D] border border-[#D97D3D]/30 px-1.5 py-0.5 rounded">
                                                            +{totalContatos} contato{totalContatos > 1 ? 's' : ''}
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 mt-1 text-[11.5px]">
                                                    {f.email ? (
                                                        <a href={`mailto:${f.email}`} onClick={(e) => e.stopPropagation()} className="text-[#E7E9ED] hover:text-[#D97D3D] flex items-center gap-1.5">
                                                            <Mail className="w-3.5 h-3.5 text-[#4A9D74] shrink-0" />
                                                            <span>{f.email}</span>
                                                        </a>
                                                    ) : (
                                                        <span className="text-[#565B68] italic">Sem e-mail</span>
                                                    )}
                                                    {f.telefone ? (
                                                        <a href={`tel:${f.telefone}`} onClick={(e) => e.stopPropagation()} className="text-[#E7E9ED] hover:text-[#D97D3D] flex items-center gap-1.5">
                                                            <Phone className="w-3.5 h-3.5 text-[#4A9D74] shrink-0" />
                                                            <span>{f.telefone}</span>
                                                        </a>
                                                    ) : (
                                                        <span className="text-[#565B68] italic">Sem telefone</span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center" onClick={(e) => e.stopPropagation()}>
                                            <button
                                                type="button"
                                                onClick={() => handleOpenFornecedorStats(f)}
                                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#262A33] bg-[#111318] hover:border-[#4A9D74]/50 text-[#9DA2AE] hover:text-[#E7E9ED] text-xs font-medium cursor-pointer transition-colors"
                                                title="Ver histórico de envios"
                                            >
                                                <Eye className="w-3.5 h-3.5 text-[#4A9D74]" />
                                                <span>Histórico</span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => abrirEditarFornecedor(f)}
                                                className="p-2 text-[#7B808F] hover:text-[#E7E9ED] hover:bg-[#1F232B] border border-[#262A33] rounded-lg cursor-pointer transition-colors"
                                                title={`Editar ${f.nome}`}
                                            >
                                                <Pencil className="w-4 h-4" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleRemoveFornecedor(f)}
                                                className="p-2 text-[#7B808F] hover:text-[#C85558] hover:bg-[#1F232B] border border-[#262A33] rounded-lg cursor-pointer transition-colors"
                                                title={`Remover ${f.nome}`}
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            ) : (
                <div className="bg-[#181B22] border border-[#262A33] rounded-[10px] overflow-hidden">
                        <div className="px-4 py-3 border-b border-[#262A33] bg-[#1F232B]/70 flex items-center justify-between gap-2">
                            <h3 className="font-semibold text-[#E7E9ED] text-[13px]">
                                Clientes cadastrados
                                {busca && (
                                    <span className="ml-2 text-kanban-amber font-normal text-xs">
                                        — {clientesFiltrados.length} resultado{clientesFiltrados.length !== 1 ? 's' : ''}
                                    </span>
                                )}
                            </h3>
                            <span className="text-[11px] font-mono text-[#7B808F]">
                                {clientesFiltrados.length}
                            </span>
                        </div>

                        {clientesFiltrados.length === 0 ? (
                            <p className="p-6 text-xs text-[#565B68] text-center">
                                {busca ? 'Nenhum cliente encontrado.' : 'Nenhum cliente cadastrado ainda.'}
                            </p>
                        ) : (
                            <div className="divide-y divide-[#262A33]">
                                {clientesFiltrados.map(c => {
                                    const totalContatos = (c.contatos || []).length;
                                    return (
                                        <div
                                            key={c.id}
                                            className="px-4 py-3 hover:bg-[#1F232B]/50 transition-colors group cursor-pointer"
                                            onClick={() => handleOpenStats(c)}
                                        >
                                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                                
                                                {/* Nome e Indicador */}
                                                <div className="flex items-start gap-3 min-w-0">
                                                    <div className="w-8 h-8 rounded-[8px] bg-[rgba(74,157,116,0.1)] border border-[#4A9D74]/30 flex items-center justify-center shrink-0 mt-0.5">
                                                        <span className="text-[#4A9D74] font-semibold text-xs">
                                                            {c.nome.charAt(0).toUpperCase()}
                                                        </span>
                                                    </div>
                                                    <div className="min-w-0">
                                                        <div className="flex items-center gap-2">
                                                            <h4 className="font-semibold text-[#E7E9ED] text-[13px] group-hover:text-[#D97D3D] transition-colors truncate">{c.nome}</h4>
                                                            {totalContatos > 0 && (
                                                                <span className="text-[10px] font-semibold bg-[rgba(217,125,61,0.1)] text-[#D97D3D] border border-[#D97D3D]/30 px-1.5 py-0.5 rounded">
                                                                    +{totalContatos} contato{totalContatos > 1 ? 's' : ''}
                                                                </span>
                                                            )}
                                                        </div>
                                                        
                                                        {/* Dados de Contato Visíveis no Mobile e Desktop */}
                                                        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 mt-1 text-[11.5px]">
                                                            {c.email ? (
                                                                <a
                                                                    href={`mailto:${c.email}`}
                                                                    onClick={e => e.stopPropagation()}
                                                                    className="text-[#E7E9ED] hover:text-[#D97D3D] transition-colors flex items-center gap-1.5"
                                                                >
                                                                    <Mail className="w-3.5 h-3.5 text-[#4A9D74] shrink-0" />
                                                                    <span>{c.email}</span>
                                                                </a>
                                                            ) : (
                                                                <span className="text-[#565B68] text-xs italic">Sem e-mail</span>
                                                            )}

                                                            {c.telefone ? (
                                                                <a
                                                                    href={`tel:${c.telefone}`}
                                                                    onClick={e => e.stopPropagation()}
                                                                    className="text-[#E7E9ED] hover:text-[#D97D3D] transition-colors flex items-center gap-1.5"
                                                                >
                                                                    <Phone className="w-3.5 h-3.5 text-[#4A9D74] shrink-0" />
                                                                    <span>{c.telefone}</span>
                                                                </a>
                                                            ) : (
                                                                <span className="text-[#565B68] text-xs italic">Sem telefone</span>
                                                            )}
                                                        </div>

                                                        {/* Exibição rápida de contatos secundários se existirem */}
                                                        {totalContatos > 0 && (
                                                            <div className="flex flex-wrap gap-1.5 mt-2">
                                                                {c.contatos.slice(0, 2).map((ct, i) => (
                                                                    <span key={i} className="text-[11px] bg-[#111318] border border-[#262A33] text-[#7B808F] px-2 py-0.5 rounded">
                                                                        👤 {ct.nome} {ct.cargo ? `(${ct.cargo})` : ''}: <strong className="text-[#E7E9ED]">{ct.telefone || ct.email}</strong>
                                                                    </span>
                                                                ))}
                                                                {totalContatos > 2 && (
                                                                    <span className="text-[10px] text-[#565B68] italic">+{totalContatos - 2} mais</span>
                                                                )}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>

                                                {/* Botões de Ação */}
                                                <div className="flex items-center justify-between sm:justify-end gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-[#111318]">
                                                    <span className="text-xs font-bold text-[#D97D3D] hover:underline flex items-center gap-1 sm:hidden">
                                                        Ver Histórico O.S. <ChevronRight className="w-3.5 h-3.5" />
                                                    </span>
                                                    <div className="flex items-center gap-1.5">
                                                        <button
                                                            onClick={(e) => { e.stopPropagation(); handleOpenStats(c); }}
                                                            className="p-2 bg-[#111318] hover:bg-[#1F232B] text-[#7B808F] hover:text-[#4A9D74] rounded-lg border border-[#262A33] transition-all flex items-center gap-1 text-xs font-bold"
                                                            title="Ver histórico de Kanbans"
                                                        >
                                                            <Eye className="w-4 h-4 text-[#4A9D74]" />
                                                            <span className="hidden sm:inline">Histórico</span>
                                                        </button>
                                                        <button
                                                            onClick={(e) => { e.stopPropagation(); handleOpenEdit(c); }}
                                                            className="p-2 bg-[#111318] hover:bg-[#1F232B] text-[#7B808F] hover:text-[#D97D3D] rounded-lg border border-[#262A33] transition-all"
                                                            title="Editar cliente"
                                                        >
                                                            <Pencil className="w-4 h-4" />
                                                        </button>
                                                        <button
                                                            onClick={(e) => { e.stopPropagation(); handleRemove(c.id, c.nome); }}
                                                            className="p-2 bg-[#111318] hover:bg-[#1F232B] text-[#7B808F] hover:text-[#C85558] rounded-lg border border-[#262A33] transition-all"
                                                            title="Remover cliente"
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                </div>

                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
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
            {confirmDelete && (
                <div className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] p-4 bg-black/60 backdrop-blur-sm font-sans">
                    <div className="bg-[#181B22] border border-[#333844] rounded-2xl shadow-2xl p-5 w-full max-w-sm">
                        <div className="flex items-start gap-3.5 mb-5">
                            <div className="p-2 bg-[rgba(200,85,88,0.1)] rounded-xl border border-[#C85558]/20 shrink-0">
                                <AlertTriangle className="w-5 h-5 text-[#C85558]" />
                            </div>
                            <div>
                                <h3 className="font-semibold text-white text-sm">
                                    {confirmDelete.tipo === 'fornecedor' ? 'Excluir fornecedor' : 'Excluir cliente'}
                                </h3>
                                <p className="text-[#7B808F] text-xs mt-1 leading-relaxed">
                                    Tem certeza que deseja excluir <span className="font-semibold text-white">&quot;{confirmDelete.nome}&quot;</span>?
                                </p>
                            </div>
                        </div>
                        <div className="flex gap-2 justify-end">
                            <button
                                type="button"
                                onClick={() => setConfirmDelete(null)}
                                disabled={deleting}
                                className="px-3.5 py-2 text-xs font-semibold text-[#7B808F] hover:text-[#E7E9ED] border border-[#333844] hover:border-[#424856] rounded-lg transition-colors cursor-pointer"
                            >
                                Cancelar
                            </button>
                            <button
                                type="button"
                                onClick={confirmHandleRemove}
                                disabled={deleting}
                                className="px-4 py-2 text-xs font-semibold bg-[#C85558] hover:bg-red-500 text-white rounded-lg transition-colors disabled:opacity-60 flex items-center gap-1.5 cursor-pointer"
                            >
                                <Trash2 className="w-3.5 h-3.5" />
                                {deleting ? 'Excluindo...' : 'Confirmar exclusão'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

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
                            {/* Contatos rápidos para cobrança */}
                            {temContato && (
                                <div className="bg-[#111318] border border-[#262A33] rounded-[8px] p-3 space-y-2">
                                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                                        {viewingFornecedor.email && (
                                            <a href={`mailto:${viewingFornecedor.email}`} className="text-[#E7E9ED] hover:text-[#D97D3D] flex items-center gap-1.5">
                                                <Mail className="w-3.5 h-3.5 text-[#4A9D74]" /> {viewingFornecedor.email}
                                            </a>
                                        )}
                                        {viewingFornecedor.telefone && (
                                            <a href={`tel:${viewingFornecedor.telefone}`} className="text-[#E7E9ED] hover:text-[#D97D3D] flex items-center gap-1.5">
                                                <Phone className="w-3.5 h-3.5 text-[#4A9D74]" /> {viewingFornecedor.telefone}
                                            </a>
                                        )}
                                    </div>
                                    {contatosForn.length > 0 && (
                                        <div className="flex flex-wrap gap-2 pt-1.5 border-t border-[#262A33]/70">
                                            {contatosForn.map((ct) => (
                                                <span key={ct.id || ct.nome} className="text-[11px] bg-[#181B22] border border-[#262A33] rounded px-2 py-0.5 text-[#9DA2AE]">
                                                    <strong className="text-[#E7E9ED]">{ct.nome}</strong>
                                                    {ct.cargo ? ` (${ct.cargo})` : ''}
                                                    {ct.telefone ? ` · ${ct.telefone}` : ct.email ? ` · ${ct.email}` : ''}
                                                </span>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}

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

                            {/* Abas de filtro */}
                            <div className="flex items-center gap-1.5 border-b border-[#262A33] pb-2">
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
                                                ? 'bg-kanban-amber text-[#111318]'
                                                : 'text-[#7B808F] hover:text-[#E7E9ED] bg-[#111318] border border-[#262A33]'
                                        }`}
                                    >
                                        {t.label}
                                    </button>
                                ))}
                            </div>

                            {/* Lista de O.S. */}
                            {fornStatsLoading ? (
                                <p className="text-xs text-[#7B808F] text-center py-8">Carregando histórico do fornecedor…</p>
                            ) : listaFiltrada.length === 0 ? (
                                <p className="text-xs text-[#565B68] text-center py-8 border border-dashed border-[#262A33] rounded-[8px]">
                                    Nenhum envio encontrado neste filtro.
                                </p>
                            ) : (
                                <div className="divide-y divide-[#262A33] border border-[#262A33] rounded-[8px] bg-[#111318] max-h-[320px] overflow-y-auto">
                                    {listaFiltrada.map((o) => {
                                        const dias = o.enviado_em ? diasEntre(o.enviado_em, o.voltou_em) : null;
                                        const acimaMedia = o.status !== 'Concluído' && dias != null && mediaDias != null && dias > mediaDias + 1;
                                        return (
                                            <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-2">
                                                        <span className="font-semibold text-[#E7E9ED]">{o.codigo_peca || 'O.S.'}</span>
                                                        {o.codigo_molde && (
                                                            <span className="font-mono text-[10px] text-[#9DA2AE] bg-[#181B22] border border-[#262A33] px-1.5 py-0.5 rounded">
                                                                {o.codigo_molde}
                                                            </span>
                                                        )}
                                                        <span className={`text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded border ${
                                                            o.status === 'Concluído'
                                                                ? 'border-[#4A9D74]/35 bg-[#4A9D74]/10 text-[#4A9D74]'
                                                                : 'border-[#C99A4A]/35 bg-[#C99A4A]/10 text-[#C99A4A]'
                                                        }`}>
                                                            {labelStatusExterno(o)}
                                                        </span>
                                                    </div>
                                                    <p className="text-[11px] text-[#7B808F] mt-0.5">
                                                        {o.cliente || 'Cliente não informado'}
                                                        {o.enviado_em ? ` · saiu ${format(new Date(o.enviado_em), 'dd/MM/yyyy')}` : ''}
                                                        {o.voltou_em ? ` · voltou ${format(new Date(o.voltou_em), 'dd/MM/yyyy')}` : ''}
                                                    </p>
                                                </div>
                                                {dias != null && (
                                                    <span className={`font-mono text-xs font-semibold px-2 py-0.5 rounded border ${
                                                        acimaMedia
                                                            ? 'border-[#C85558]/40 bg-[#C85558]/10 text-[#C85558]'
                                                            : 'border-[#262A33] bg-[#181B22] text-[#9DA2AE]'
                                                    }`}>
                                                        {Math.round(dias)}d
                                                    </span>
                                                )}
                                            </div>
                                        );
                                    })}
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
                title={`Histórico Completo: ${viewingStats?.nome}`}
                maxWidth="max-w-3xl"
            >
                {statsLoading ? (
                    <div className="py-20 flex flex-col items-center gap-4">
                        <div className="w-10 h-10 border-4 border-[#4A9D74]/20 border-t-[#4A9D74] rounded-full animate-spin"></div>
                        <p className="text-[#7B808F] text-sm font-medium animate-pulse">Carregando histórico de O.S....</p>
                    </div>
                ) : (
                    <div className="space-y-5 font-sans">
                        {/* Banner do Cliente */}
                        <div className="bg-[#181B22] border border-[#262A33] rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                            <div>
                                <h3 className="text-lg font-semibold text-white">{viewingStats?.nome}</h3>
                                <div className="flex flex-wrap items-center gap-3 mt-1 text-xs font-semibold text-[#7B808F]">
                                    {viewingStats?.email && <span>{viewingStats.email}</span>}
                                    {viewingStats?.telefone && <span>{viewingStats.telefone}</span>}
                                </div>
                            </div>
                            <span className="text-[10px] font-semibold bg-[rgba(74,157,116,0.1)] text-[#4A9D74] px-3 py-1 rounded-full border border-[#4A9D74]/30 uppercase">
                                Cliente Ativo
                            </span>
                        </div>

                        {/* Contatos Cadastrados do Cliente */}
                        {Array.isArray(viewingStats?.contatos) && viewingStats.contatos.length > 0 && (
                            <div className="bg-[#111318] border border-[#262A33] rounded-xl p-3.5 space-y-2">
                                <span className="text-xs font-semibold uppercase text-[#D97D3D] block tracking-wider">
                                    Contatos Cadastrados ({viewingStats.contatos.length})
                                </span>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    {viewingStats.contatos.map((ct, idx) => (
                                        <div key={idx} className="p-2 bg-[#181B22] border border-[#262A33] rounded-lg text-xs space-y-0.5">
                                            <p className="font-bold text-white">{ct.nome} {ct.cargo && <span className="text-[#7B808F] font-normal">({ct.cargo})</span>}</p>
                                            {ct.email && <p className="text-[11px] text-[#E7E9ED]">{ct.email}</p>}
                                            {ct.telefone && <p className="text-[11px] text-[#E7E9ED]">{ct.telefone}</p>}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Grid de Métricas do Cliente */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            <div className="bg-[#111318] border border-[#262A33] p-3.5 rounded-xl">
                                <FileText className="w-5 h-5 text-[#D97D3D] mb-1 opacity-60" />
                                <p className="text-2xl font-semibold text-white">{getStatsSummary()?.total || 0}</p>
                                <p className="text-[10px] font-bold text-[#7B808F] uppercase tracking-wider">Total de O.S.</p>
                            </div>
                            <div className="bg-[#111318] border border-[#262A33] p-3.5 rounded-xl border-l-[#4A9D74] border-l-2">
                                <TrendingUp className="w-5 h-5 text-[#4A9D74] mb-1 opacity-60" />
                                <p className="text-2xl font-semibold text-white">{getStatsSummary()?.last30Days || 0}</p>
                                <p className="text-[10px] font-bold text-[#7B808F] uppercase tracking-wider">Últimos 30 Dias</p>
                            </div>
                            <div className="bg-[#111318] border border-[#262A33] p-3.5 rounded-xl">
                                <Clock className="w-5 h-5 text-[#9DA2AE] mb-1 opacity-60" />
                                <p className="text-2xl font-semibold text-[#9DA2AE]">{getStatsSummary()?.active || 0}</p>
                                <p className="text-[10px] font-bold text-[#7B808F] uppercase tracking-wider">Em Andamento</p>
                            </div>
                            <div className="bg-[#111318] border border-[#262A33] p-3.5 rounded-xl">
                                <CheckCircle2 className="w-5 h-5 text-[#4A9D74] mb-1 opacity-60" />
                                <p className="text-2xl font-semibold text-[#4A9D74]">{getStatsSummary()?.concluded || 0}</p>
                                <p className="text-[10px] font-bold text-[#7B808F] uppercase tracking-wider">Concluídas</p>
                            </div>
                        </div>

                        {/* Filtros de Abas do Histórico de Kanbans */}
                        <div className="flex items-center justify-between border-b border-[#262A33] pb-2 pt-2">
                            <h4 className="font-semibold text-sm text-white uppercase tracking-wider">
                                Ordens de Serviço (Kanbans)
                            </h4>
                            <div className="flex items-center gap-1 bg-[#111318] p-1 rounded-lg border border-[#262A33] text-xs">
                                <button
                                    onClick={() => setActiveTabStats('todas')}
                                    className={`px-3 py-1 rounded font-bold transition-colors ${activeTabStats === 'todas' ? 'bg-amber-500 text-[#111318] font-semibold' : 'text-[#7B808F] hover:text-[#E7E9ED]'}`}
                                >
                                    Todas ({statsData.length})
                                </button>
                                <button
                                    onClick={() => setActiveTabStats('ativas')}
                                    className={`px-3 py-1 rounded font-bold transition-colors ${activeTabStats === 'ativas' ? 'bg-amber-500 text-[#111318] font-semibold' : 'text-[#7B808F] hover:text-[#E7E9ED]'}`}
                                >
                                    Ativas ({getStatsSummary().active})
                                </button>
                                <button
                                    onClick={() => setActiveTabStats('concluidas')}
                                    className={`px-3 py-1 rounded font-bold transition-colors ${activeTabStats === 'concluidas' ? 'bg-amber-500 text-[#111318] font-semibold' : 'text-[#7B808F] hover:text-[#E7E9ED]'}`}
                                >
                                    Concluídas ({getStatsSummary().concluded})
                                </button>
                            </div>
                        </div>

                        {/* Lista do Histórico de Kanbans */}
                        {statsData.length === 0 ? (
                            <p className="text-xs font-bold text-[#565B68] border border-dashed border-[#262A33] p-8 rounded-xl text-center">
                                Nenhum Kanban / O.S. localizado para este cliente.
                            </p>
                        ) : (
                            <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                                {statsData
                                    .filter(os => {
                                        if (activeTabStats === 'ativas') return os.status !== 'Concluído' && os.status !== 'Excluído';
                                        if (activeTabStats === 'concluidas') return os.status === 'Concluído';
                                        return true;
                                    })
                                    .map(os => {
                                        const setorName = os.setor || 'CNC';
                                        const statusColor = os.status === 'Concluído'
                                            ? 'bg-[rgba(74,157,116,0.1)] border-[#4A9D74]/40 text-[#4A9D74]'
                                            : os.status === 'Em Usinagem'
                                            ? 'bg-[rgba(123,128,143,0.12)] border-[#7B808F]/40 text-[#9DA2AE]'
                                            : os.status === 'Set-up' || os.status === 'Setup'
                                            ? 'bg-amber-950 border-amber-500/50 text-[#D97D3D]'
                                            : 'bg-[#181B22] border-[#333844] text-[#E7E9ED]';

                                        return (
                                            <div key={os.id} className="p-3.5 bg-[#111318] border border-[#262A33] rounded-xl space-y-2 hover:border-[#333844] transition-colors">
                                                <div className="flex items-center justify-between gap-2">
                                                    <div className="flex items-center gap-2">
                                                        <span className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded border ${
                                                            setorName === 'EDM_FIO'
                                                                ? 'bg-[rgba(74,157,116,0.1)] border-[#4A9D74]/40 text-[#4A9D74]'
                                                                : setorName === 'TORNO'
                                                                ? 'bg-amber-950/80 border-amber-500/50 text-[#D97D3D]'
                                                                : 'bg-[rgba(123,128,143,0.12)] border-[#7B808F]/40 text-[#9DA2AE]'
                                                        }`}>
                                                            {setorName === 'EDM_FIO' ? 'EDM Fio' : setorName === 'TORNO' ? 'Torno' : 'CNC'}
                                                        </span>
                                                        <span className="font-semibold text-white text-sm">{os.codigo_peca || 'Sem código'}</span>
                                                        {os.quantidade > 1 && (
                                                            <span className="text-xs text-[#7B808F] font-semibold">({os.quantidade_concluida || 0}/{os.quantidade} unid)</span>
                                                        )}
                                                    </div>

                                                    <span className={`text-[11px] font-semibold uppercase px-2.5 py-0.5 rounded-full border ${statusColor}`}>
                                                        {os.status}
                                                    </span>
                                                </div>

                                                <div className="flex flex-wrap items-center justify-between text-xs text-[#7B808F] pt-1 border-t border-[#262A33] gap-2">
                                                    <div>
                                                        <span>Máquina: <strong className="text-[#E7E9ED]">{os.maquina_nome || 'Não atribuída'}</strong></span>
                                                    </div>
                                                    <div className="flex items-center gap-3 text-[11px]">
                                                        <span>Criado: <strong className="text-[#E7E9ED]">{os.created_at ? format(new Date(os.created_at), 'dd/MM/yyyy') : '-'}</strong></span>
                                                        {os.prazo_entrega && (
                                                            <span>Prazo: <strong className="text-[#D97D3D]">{format(new Date(os.prazo_entrega), 'dd/MM/yyyy')}</strong></span>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                            </div>
                        )}

                        <div className="pt-3 border-t border-[#262A33] flex justify-end">
                            <button
                                onClick={() => { setViewingStats(null); setStatsData([]); }}
                                className="px-5 py-2 text-sm font-bold bg-[#1F232B] hover:bg-[#333844] text-white rounded-lg transition-colors border border-[#333844]"
                            >
                                Fechar Histórico
                            </button>
                        </div>
                    </div>
                )}
            </Modal>
        </div>
    );
}
