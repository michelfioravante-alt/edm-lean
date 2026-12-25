import React, { useMemo, useState, useEffect } from 'react';
import {
    FolderKanban, Plus, CheckCircle2, Package, ChevronRight, Send, BarChart3,
    LayoutGrid, List, PauseCircle, ExternalLink, Clock, Cpu, Zap, Wrench, Truck,
    Search, Trash2, Archive, RotateCcw,
} from 'lucide-react';
import RelatorioMoldeModal from '../components/moldes/RelatorioMoldeModal';
import { useAppStore } from '../store/useAppStore';
import { useAuthStore } from '../store/useAuthStore';
import {
    agruparCarteira, labelSetor, statusEhConcluido, kanbanEmFila,
    kanbanPrecisaProgramar, progressoKanban, progressoMolde, todosKanbans,
} from '../constants/osWorkflow';
import { nomesClienteAutocomplete } from '../constants/roles';
import { useFolhaImagemSrc } from '../services/osPrints';
import { osService } from '../services/osService';
import NovaOSForm from '../components/kanban/NovaOSForm';
import AcompanhamentoModal from '../components/kanban/AcompanhamentoModal';
import Modal from '../components/common/Modal';
import Button from '../components/common/Button';
import AppSelect from '../components/common/AppSelect';

const SETORES_ENVIO = [
    { id: 'CNC', label: 'Centro CNC' },
    { id: 'EDM_FIO', label: 'Eletroerosão a Fio' },
    { id: 'CONVENCIONAL', label: 'Convencional' },
    { id: 'EXTERNO', label: 'Serviço fora' },
];

const COLUNAS_QUADRO_MOLDE = [
    { id: 'aFazer', titulo: 'Fila / A fazer', dot: 'bg-[#7B808F]', match: (os) => kanbanEmFila(os) || (!statusEhConcluido(os) && (!os.status || os.status === 'A fazer')) },
    { id: 'setup', titulo: 'Set-up', dot: 'bg-[#C99A4A]', match: (os) => !kanbanEmFila(os) && os.status === 'Set-up' },
    { id: 'emCorte', titulo: 'Em execução', dot: 'bg-[#5C9CE6]', match: (os) => !kanbanEmFila(os) && os.status === 'Em Usinagem' },
    { id: 'afericao', titulo: 'Inspeção', dot: 'bg-[#A78BFA]', match: (os) => !kanbanEmFila(os) && os.status === 'Inspeção' },
    { id: 'concluido', titulo: 'Concluído', dot: 'bg-[#4A9D74]', match: (os) => statusEhConcluido(os) },
];

function Miniatura({ value, vazio = null }) {
    const src = useFolhaImagemSrc(value);
    return src ? <img src={src} alt="" className="max-w-full max-h-full object-contain" /> : vazio;
}

function badgeSetor(setor) {
    if (setor === 'EDM_FIO') return { icon: Zap, cls: 'text-[#D97D3D] border-[#D97D3D]/35 bg-[#D97D3D]/10' };
    if (setor === 'CONVENCIONAL') return { icon: Wrench, cls: 'text-[#4A9D74] border-[#4A9D74]/35 bg-[#4A9D74]/10' };
    if (setor === 'EXTERNO') return { icon: Truck, cls: 'text-[#C99A4A] border-[#C99A4A]/35 bg-[#C99A4A]/10' };
    return { icon: Cpu, cls: 'text-[#5C9CE6] border-[#5C9CE6]/35 bg-[#5C9CE6]/10' };
}

function codigoPeca(os) {
    return os.codigo_peca || '—';
}

function ConfirmEnviarSetorModal({
    open, pecas, setor, onSetor, onConfirm, onCancel, enviando,
}) {
    if (!open || !pecas?.length) return null;
    const uma = pecas.length === 1;
    const lista = pecas.slice(0, 5).map(codigoPeca).join(', ');
    const extra = pecas.length > 5 ? ` e mais ${pecas.length - 5}` : '';

    return (
        <div className="fixed inset-0 z-[90] flex items-center justify-center p-4">
            <button type="button" className="absolute inset-0 bg-black/75" aria-label="Fechar" onClick={onCancel} />
            <div className="relative z-10 w-full max-w-md rounded-xl border border-[#262A33] bg-[#181B22] p-5 shadow-xl">
                <p className="font-['Space_Grotesk'] text-[15px] font-semibold text-[#E7E9ED]">Enviar para o setor</p>
                <p className="mt-3 text-[13px] text-[#E7E9ED] leading-relaxed">
                    {uma ? (
                        <>
                            Deseja enviar a peça <span className="font-semibold text-[#D97D3D]">{codigoPeca(pecas[0])}</span>
                            {' '}para o setor de <span className="font-semibold">{labelSetor(setor)}</span>?
                        </>
                    ) : (
                        <>
                            Deseja enviar <span className="font-semibold">{pecas.length} peças</span>
                            {' '}({lista}{extra}) para o setor de <span className="font-semibold">{labelSetor(setor)}</span>?
                        </>
                    )}
                </p>
                <p className="mt-2 text-[12px] text-[#7B808F]">
                    A peça sai da fila do molde e passa a aparecer no Kanban do setor escolhido.
                </p>
                <label className="mt-4 block text-[11px] text-[#7B808F]">
                    Setor de destino
                    <AppSelect
                        value={setor}
                        onChange={(e) => onSetor(e.target.value)}
                        sheetTitle="Setor de destino"
                        className="mt-1 w-full rounded-md border border-[#333844] bg-[#111318] px-3 py-2 text-sm text-[#E7E9ED]"
                    >
                        {SETORES_ENVIO.map((s) => (
                            <option key={s.id} value={s.id}>{s.label}</option>
                        ))}
                    </AppSelect>
                </label>
                <div className="mt-5 flex gap-2 justify-end">
                    <button
                        type="button"
                        onClick={onCancel}
                        disabled={enviando}
                        className="rounded-md border border-[#333844] px-4 py-2 text-[13px] text-[#E7E9ED] cursor-pointer"
                    >
                        Cancelar
                    </button>
                    <button
                        type="button"
                        onClick={onConfirm}
                        disabled={enviando}
                        className="rounded-md bg-[#D97D3D] px-4 py-2 text-[13px] font-semibold text-[#111318] disabled:opacity-50 cursor-pointer"
                    >
                        {enviando ? 'Enviando…' : 'Sim, enviar'}
                    </button>
                </div>
            </div>
        </div>
    );
}

function CadastroRapidoMoldeModal({ isOpen, onClose, onCreated, nomesClientes }) {
    const addMolde = useAppStore((s) => s.addMolde);
    const garantirCliente = useAppStore((s) => s.garantirCliente);
    const notificarApp = useAppStore((s) => s.notificarApp);

    const [codigo, setCodigo] = useState('');
    const [cliente, setCliente] = useState('');
    const [prazoEntrega, setPrazoEntrega] = useState('');
    const [descricao, setDescricao] = useState('');
    const [salvando, setSalvando] = useState(false);

    const handleClose = () => {
        setCodigo('');
        setCliente('');
        setPrazoEntrega('');
        setDescricao('');
        onClose();
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!codigo.trim() || salvando) return;
        setSalvando(true);
        try {
            if (cliente.trim()) {
                await garantirCliente(cliente.trim());
            }
            const novo = await addMolde({
                codigo: codigo.trim().toUpperCase(),
                cliente: cliente.trim(),
                prazoEntrega,
                descricao: descricao.trim(),
            });
            handleClose();
            onCreated?.(novo);
        } catch (err) {
            notificarApp(err?.message || 'Não foi possível cadastrar o molde.');
        } finally {
            setSalvando(false);
        }
    };

    const inputCls = 'w-full px-3 py-2 border border-[#262A33] bg-[#111318] rounded-[7px] text-[#E7E9ED] text-sm placeholder-[#565B68] focus:outline-none focus:border-[#D97D3D]';
    const labelCls = 'block text-[10px] font-semibold text-[#565B68] uppercase tracking-wider mb-1';

    return (
        <Modal isOpen={isOpen} onClose={handleClose} title="Novo Molde / Grupo de O.S." maxWidth="max-w-lg" noScroll>
            <form onSubmit={handleSubmit} className="space-y-3.5">
                <p className="text-xs text-[#9DA2AE]">
                    Cadastre o código do molde ou número da O.S. Depois, qualquer O.S. criada com esse código aparece automaticamente no quadro dele.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                        <label className={labelCls}>Código do Molde / Nº O.S. *</label>
                        <input
                            autoFocus
                            value={codigo}
                            onChange={(e) => setCodigo(e.target.value)}
                            required
                            placeholder="Ex: KINNER ou OS-1042"
                            className={`${inputCls} uppercase`}
                        />
                    </div>
                    <div>
                        <label className={labelCls}>Cliente *</label>
                        <input
                            list="molde-clientes-nomes"
                            value={cliente}
                            onChange={(e) => setCliente(e.target.value)}
                            required
                            placeholder="Nome do cliente"
                            className={inputCls}
                        />
                        <datalist id="molde-clientes-nomes">
                            {nomesClientes.map((nome) => <option key={nome} value={nome} />)}
                        </datalist>
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                        <label className={labelCls}>Prazo previsto</label>
                        <input type="date" value={prazoEntrega} onChange={(e) => setPrazoEntrega(e.target.value)} className={inputCls} />
                    </div>
                    <div>
                        <label className={labelCls}>Descrição (opcional)</label>
                        <input value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="Ex: Molde tampa 4 cavidades" className={inputCls} />
                    </div>
                </div>

                <div className="flex justify-end gap-2.5 pt-2 border-t border-[#262A33]">
                    <Button type="button" variant="outline" onClick={handleClose}>Cancelar</Button>
                    <Button type="submit" variant="primary" disabled={salvando || !codigo.trim()}>
                        {salvando ? 'Salvando…' : 'Cadastrar Molde'}
                    </Button>
                </div>
            </form>
        </Modal>
    );
}

export default function Moldes({ onNavigate }) {
    const kanban = useAppStore((s) => s.kanban);
    const moldesDb = useAppStore((s) => s.moldes);
    const moldeDeepLinkCodigo = useAppStore((s) => s.moldeDeepLinkCodigo);
    const setMoldeDeepLinkCodigo = useAppStore((s) => s.setMoldeDeepLinkCodigo);
    const clientes = useAppStore((s) => s.clientes);
    const config = useAppStore((s) => s.configuracoesGlobais);
    const editOrdemServico = useAppStore((s) => s.editOrdemServico);
    const updateMolde = useAppStore((s) => s.updateMolde);
    const garantirMolde = useAppStore((s) => s.garantirMolde);
    const marcarEntregueGrupo = useAppStore((s) => s.marcarEntregueGrupo);
    const removeMolde = useAppStore((s) => s.removeMolde);
    const setActiveSector = useAppStore((s) => s.setActiveSector);
    const irParaKanban = useAppStore((s) => s.irParaKanban);
    const notificarApp = useAppStore((s) => s.notificarApp);
    const nomeEmpresa = useAuthStore((s) => s.nomeEmpresa);

    const [novaOsNoMolde, setNovaOsNoMolde] = useState(null); // { molde, cliente } | 'livre' | null
    const [novoMoldeOpen, setNovoMoldeOpen] = useState(false);
    const [busca, setBusca] = useState('');
    const [abaStatus, setAbaStatus] = useState('ativos'); // 'ativos' | 'entregues'
    const [visao, setVisao] = useState('quadro'); // 'quadro' | 'lista'
    const [selecionado, setSelecionado] = useState(null);
    const [idsMarcados, setIdsMarcados] = useState(() => new Set());
    const [enviando, setEnviando] = useState(false);
    const [selectedOs, setSelectedOs] = useState(null);
    const [toast, setToast] = useState('');
    const [confirmEnvio, setConfirmEnvio] = useState(null);
    const [relatorioMoldeOpen, setRelatorioMoldeOpen] = useState(false);
    const [osMoldesHistorico, setOsMoldesHistorico] = useState([]);

    // Carrega todas as O.S. com codigo_molde do banco (sem corte de 48h) para % e horas exatas
    useEffect(() => {
        let ativo = true;
        osService.fetchTodasDeMoldes()
            .then((rows) => { if (ativo) setOsMoldesHistorico(rows || []); })
            .catch(() => {});
        return () => { ativo = false; };
    }, [moldesDb.length]);

    const nomesClientes = useMemo(
        () => nomesClienteAutocomplete(clientes, nomeEmpresa),
        [clientes, nomeEmpresa],
    );

    // Mescla kanban ao vivo (prioridade) + histórico completo de moldes do banco (sem limite de 48h)
    const kanbanCompletoMoldes = useMemo(() => {
        const vivos = todosKanbans(kanban);
        const idsVivos = new Set(vivos.map((o) => o.id));
        const antigos = (osMoldesHistorico || []).filter((o) => !idsVivos.has(o.id));
        return {
            ...kanban,
            concluido: [...(kanban.concluido || []), ...antigos.filter(statusEhConcluido)],
            aFazer: [...(kanban.aFazer || []), ...antigos.filter((o) => !statusEhConcluido(o))],
        };
    }, [kanban, osMoldesHistorico]);

    // Mescla tabela `moldes` do Supabase com todos os kanbans agrupados por `codigo_molde`
    const grupos = useMemo(() => {
        const gruposKanban = agruparCarteira(kanbanCompletoMoldes, config || {}).filter((g) => g.isMolde);
        const porCodigo = new Map();

        gruposKanban.forEach((g) => {
            const cod = String(g.head?.codigo_molde || g.titulo || '').trim().toUpperCase();
            if (!cod) return;
            porCodigo.set(cod, {
                ...g,
                grupoId: `molde::${cod}`,
                codigo: cod,
                moldeDbId: null,
                moldeStatus: g.entregue ? 'entregue' : 'ativo',
                descricao: '',
                criadoEm: g.head?.created_at || '',
            });
        });

        (moldesDb || []).forEach((m) => {
            const cod = String(m.codigo || '').trim().toUpperCase();
            if (!cod) return;
            const existente = porCodigo.get(cod);
            const statusDb = m.status === 'entregue' || m.status === 'arquivado' ? 'entregue' : 'ativo';
            if (existente) {
                porCodigo.set(cod, {
                    ...existente,
                    moldeDbId: m.id,
                    moldeStatus: statusDb === 'entregue' || existente.entregue ? 'entregue' : 'ativo',
                    cliente: m.cliente || existente.cliente,
                    descricao: m.descricao || '',
                    prazo: m.prazo_entrega || existente.prazo,
                    criadoEm: m.created_at || existente.criadoEm,
                });
            } else {
                porCodigo.set(cod, {
                    grupoId: `molde::${cod}`,
                    codigo: cod,
                    moldeDbId: m.id,
                    moldeStatus: statusDb,
                    titulo: cod,
                    cliente: m.cliente || '',
                    descricao: m.descricao || '',
                    prazo: m.prazo_entrega || '',
                    isMolde: true,
                    head: { codigo_molde: cod, cliente: m.cliente, created_at: m.created_at },
                    kanbans: [],
                    progresso: progressoMolde([]),
                    criadoEm: m.created_at || '',
                });
            }
        });

        return Array.from(porCodigo.values()).sort((a, b) => {
            const ta = a.criadoEm ? new Date(a.criadoEm).getTime() : 0;
            const tb = b.criadoEm ? new Date(b.criadoEm).getTime() : 0;
            return tb - ta;
        });
    }, [kanban, moldesDb, config]);

    const gruposFiltrados = useMemo(() => {
        const q = busca.trim().toUpperCase();
        return grupos.filter((g) => {
            const isEntregue = g.moldeStatus === 'entregue';
            if (abaStatus === 'ativos' && isEntregue) return false;
            if (abaStatus === 'entregues' && !isEntregue) return false;
            if (!q) return true;
            return (
                g.codigo.includes(q)
                || String(g.cliente || '').toUpperCase().includes(q)
                || String(g.descricao || '').toUpperCase().includes(q)
            );
        });
    }, [grupos, busca, abaStatus]);

    const contagemAtivos = useMemo(() => grupos.filter((g) => g.moldeStatus !== 'entregue').length, [grupos]);
    const contagemEntregues = useMemo(() => grupos.filter((g) => g.moldeStatus === 'entregue').length, [grupos]);

    useEffect(() => {
        if (!moldeDeepLinkCodigo || !grupos.length) return;
        const cod = String(moldeDeepLinkCodigo).trim().toUpperCase();
        const alvo = grupos.find((g) => g.codigo === cod);
        if (alvo) {
            setAbaStatus(alvo.moldeStatus === 'entregue' ? 'entregues' : 'ativos');
            setBusca('');
            setSelecionado(alvo.grupoId);
        }
        setMoldeDeepLinkCodigo(null);
    }, [moldeDeepLinkCodigo, grupos, setMoldeDeepLinkCodigo]);

    useEffect(() => {
        if (!gruposFiltrados.length) {
            setSelecionado(null);
            return;
        }
        if (!selecionado || !gruposFiltrados.some((g) => g.grupoId === selecionado)) {
            setSelecionado(gruposFiltrados[0].grupoId);
        }
    }, [gruposFiltrados, selecionado]);

    const detalhe = useMemo(
        () => grupos.find((g) => g.grupoId === selecionado) || null,
        [grupos, selecionado],
    );

    const progDetalhe = useMemo(
        () => progressoMolde(detalhe?.kanbans || []),
        [detalhe],
    );

    const selecionadasNaFila = useMemo(() => {
        if (!detalhe || !idsMarcados.size) return [];
        return detalhe.kanbans.filter((k) => idsMarcados.has(k.id) && kanbanEmFila(k));
    }, [detalhe, idsMarcados]);

    const showToast = (msg) => {
        setToast(msg);
        window.setTimeout(() => setToast(''), 4000);
    };

    const toggleMarca = (id) => {
        setIdsMarcados((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const abrirConfirmacao = (pecas, setorSugerido) => {
        if (!pecas.length) return;
        setConfirmEnvio({
            pecas,
            setor: setorSugerido || pecas[0]?.setor || 'CNC',
        });
    };

    const executarEnvio = async () => {
        if (!confirmEnvio?.pecas?.length) return;
        const { pecas, setor } = confirmEnvio;
        setEnviando(true);
        try {
            await Promise.all(pecas.map(async (os) => {
                await editOrdemServico(os.id, {
                    setor,
                    programado: setor === 'EXTERNO' || setor === 'CONVENCIONAL',
                    em_fila: false,
                });
            }));
            setIdsMarcados(new Set());
            setConfirmEnvio(null);
            setActiveSector(setor === 'EXTERNO' ? 'TODOS' : setor);
            const nomes = pecas.length === 1
                ? codigoPeca(pecas[0])
                : `${pecas.length} peças`;
            showToast(`${nomes} enviada(s) para ${labelSetor(setor)}. Confira no Kanban do setor.`);
        } catch (e) {
            notificarApp(e?.message || 'Falha ao enviar.');
        } finally {
            setEnviando(false);
        }
    };

    const handleExcluirMoldeVazio = async () => {
        if (!detalhe?.moldeDbId || detalhe.kanbans.length > 0) return;
        try {
            await removeMolde(detalhe.moldeDbId);
            showToast(`Molde ${detalhe.codigo} removido.`);
        } catch (e) {
            notificarApp(e?.message || 'Falha ao remover molde.');
        }
    };

    const handleAlternarEntregaMolde = async (entregar) => {
        if (!detalhe || enviando) return;
        setEnviando(true);
        try {
            let dbId = detalhe.moldeDbId;
            if (!dbId) {
                const criado = await garantirMolde({
                    codigo: detalhe.codigo,
                    cliente: detalhe.cliente,
                    prazoEntrega: detalhe.prazo,
                });
                dbId = criado?.id;
            }
            if (dbId) {
                await updateMolde(dbId, { status: entregar ? 'entregue' : 'ativo' });
            }
            if (detalhe.kanbans.length > 0) {
                await marcarEntregueGrupo(detalhe.kanbans, entregar);
            }
            setAbaStatus(entregar ? 'entregues' : 'ativos');
            showToast(entregar ? `Molde ${detalhe.codigo} encerrado e marcado como entregue.` : `Molde ${detalhe.codigo} reaberto para Ativos.`);
        } catch (e) {
            notificarApp(e?.message || 'Falha ao atualizar status do molde.');
        } finally {
            setEnviando(false);
        }
    };

    return (
        <div className="flex flex-col gap-4 pb-6 w-full">
            {/* Cabeçalho */}
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 bg-[#181B22] p-5 rounded-[10px] border border-[#262A33]">
                <div className="flex items-center gap-3">
                    <div className="p-2.5 bg-[rgba(217,125,61,0.1)] rounded-[8px] border border-[#D97D3D]/20 text-[#D97D3D] shrink-0">
                        <FolderKanban className="w-5 h-5" />
                    </div>
                    <div>
                        <h2 className="font-['Space_Grotesk'] text-lg font-semibold text-[#E7E9ED]">Moldes & Grupos de O.S.</h2>
                        <p className="text-[#7B808F] mt-0.5 text-xs max-w-2xl">
                            Cadastre um molde aqui ou agrupe direto ao abrir uma <strong className="text-[#E7E9ED]">Nova O.S.</strong> — clique em um molde para ver o quadro completo dos seus kanbans e a % de conclusão.
                        </p>
                    </div>
                </div>
                <div className="flex flex-wrap gap-2">
                    <button
                        type="button"
                        onClick={() => setNovoMoldeOpen(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[7px] border border-[#333844] text-[#E7E9ED] hover:bg-[#1F232B] text-xs font-semibold cursor-pointer"
                    >
                        <FolderKanban className="w-3.5 h-3.5 text-[#D97D3D]" />
                        Novo Molde
                    </button>
                    <button
                        type="button"
                        onClick={() => setNovaOsNoMolde(detalhe ? { molde: detalhe.codigo, cliente: detalhe.cliente || '' } : 'livre')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[7px] bg-[#D97D3D] text-[#111318] text-xs font-semibold cursor-pointer"
                    >
                        <Plus className="w-4 h-4" />
                        Nova O.S.
                    </button>
                </div>
            </div>

            {!grupos.length ? (
                <div className="rounded-[10px] border border-dashed border-[#333844] bg-[#181B22] px-6 py-14 text-center">
                    <Package className="w-8 h-8 text-[#D97D3D] mx-auto mb-3" />
                    <p className="text-sm text-[#E7E9ED] font-medium">Nenhum molde cadastrado ainda</p>
                    <p className="text-[12px] text-[#7B808F] mt-2 max-w-md mx-auto leading-relaxed">
                        Cadastre seu primeiro molde (ex.: <strong className="text-[#E7E9ED]">KINNER</strong> ou <strong className="text-[#E7E9ED]">OS-1042</strong>) e ele já aparece automaticamente como opção na hora de criar qualquer <strong className="text-[#E7E9ED]">Nova O.S.</strong>
                    </p>
                    <div className="mt-4 flex flex-wrap justify-center gap-2">
                        <button
                            type="button"
                            onClick={() => setNovoMoldeOpen(true)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[7px] bg-[#D97D3D] text-[#111318] text-xs font-semibold cursor-pointer"
                        >
                            <Plus className="w-4 h-4" />
                            Cadastrar primeiro molde
                        </button>
                    </div>
                </div>
            ) : (
                <div className="grid grid-cols-1 xl:grid-cols-[290px_minmax(0,1fr)] gap-4 items-start">
                    {toast ? (
                        <div className="xl:col-span-2 rounded-[8px] border border-[#4A9D74]/40 bg-[#4A9D74]/10 px-4 py-2 text-[12px] text-[#E7E9ED]">
                            {toast}
                        </div>
                    ) : null}

                    {/* Lista de Moldes / Grupos */}
                    <div className="space-y-2.5">
                        <div className="grid grid-cols-2 gap-1 p-1 rounded-[8px] border border-[#262A33] bg-[#181B22]">
                            <button
                                type="button"
                                onClick={() => setAbaStatus('ativos')}
                                className={`py-1.5 rounded-[6px] text-[11px] font-semibold cursor-pointer transition-colors ${
                                    abaStatus === 'ativos' ? 'bg-[#1F232B] text-[#E7E9ED]' : 'text-[#7B808F] hover:text-[#E7E9ED]'
                                }`}
                            >
                                Ativos ({contagemAtivos})
                            </button>
                            <button
                                type="button"
                                onClick={() => setAbaStatus('entregues')}
                                className={`py-1.5 rounded-[6px] text-[11px] font-semibold cursor-pointer transition-colors ${
                                    abaStatus === 'entregues' ? 'bg-[#1F232B] text-[#4A9D74]' : 'text-[#7B808F] hover:text-[#E7E9ED]'
                                }`}
                            >
                                Entregues ({contagemEntregues})
                            </button>
                        </div>

                        <div className="relative">
                            <Search className="w-3.5 h-3.5 text-[#565B68] absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                                type="text"
                                value={busca}
                                onChange={(e) => setBusca(e.target.value)}
                                placeholder="Buscar molde ou cliente…"
                                className="w-full pl-8 pr-3 py-2 rounded-[8px] border border-[#262A33] bg-[#181B22] text-xs text-[#E7E9ED] placeholder-[#565B68] focus:outline-none focus:border-[#D97D3D]"
                            />
                        </div>

                        <div className="space-y-2">
                            {gruposFiltrados.map((g) => {
                                const prog = g.progresso || progressoMolde(g.kanbans);
                                const ativo = selecionado === g.grupoId;
                                const thumb = g.kanbans.find((k) => k.folha_imagem)?.folha_imagem;
                                const corBarra = prog.pct === 100 && prog.total > 0 ? 'bg-[#4A9D74]' : 'bg-[#D97D3D]';
                                return (
                                    <button
                                        key={g.grupoId}
                                        type="button"
                                        onClick={() => {
                                            setSelecionado(g.grupoId);
                                            setIdsMarcados(new Set());
                                        }}
                                        className={`w-full text-left rounded-[10px] border p-3.5 transition-colors cursor-pointer ${
                                            ativo ? 'border-[#D97D3D] bg-[#D97D3D]/10' : 'border-[#262A33] bg-[#181B22] hover:border-[#333844]'
                                        }`}
                                    >
                                        <div className="flex gap-3 items-start">
                                            <div className="w-11 h-10 rounded-md border border-[#262A33] bg-[#111318] overflow-hidden shrink-0 flex items-center justify-center">
                                                <Miniatura
                                                    value={thumb}
                                                    vazio={<FolderKanban className="w-4 h-4 text-[#D97D3D]/70" />}
                                                />
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-start justify-between gap-2">
                                                    <p className="font-['Space_Grotesk'] text-sm font-semibold text-[#E7E9ED] truncate">
                                                        {g.codigo}
                                                    </p>
                                                    <span className={`font-mono text-xs font-bold shrink-0 ${prog.pct === 100 && prog.total > 0 ? 'text-[#4A9D74]' : 'text-[#D97D3D]'}`}>
                                                        {prog.pct}%
                                                    </span>
                                                </div>
                                                <p className="text-[11px] text-[#7B808F] truncate mt-0.5">
                                                    {g.cliente || 'Cliente não informado'} · {prog.total} {prog.total === 1 ? 'kanban' : 'kanbans'}
                                                </p>

                                                <div className="mt-2 h-1.5 w-full rounded-full bg-[#111318] overflow-hidden border border-[#262A33]/60">
                                                    <div
                                                        className={`h-full rounded-full transition-all duration-300 ${corBarra}`}
                                                        style={{ width: `${prog.pct}%` }}
                                                    />
                                                </div>

                                                <p className="text-[10px] text-[#565B68] mt-1.5">
                                                    {prog.total === 0
                                                        ? 'Aguardando primeira O.S.'
                                                        : `${prog.done}/${prog.total} concluído${prog.done === 1 ? '' : 's'}${
                                                            (prog.emSetup + prog.emCorte + prog.emInspecao) > 0
                                                                ? ` · ${prog.emSetup + prog.emCorte + prog.emInspecao} em andamento`
                                                                : ''
                                                        }`}
                                                </p>
                                            </div>
                                        </div>
                                    </button>
                                );
                            })}
                            {!gruposFiltrados.length && (
                                <p className="text-xs text-[#7B808F] text-center py-6">Nenhum molde encontrado para “{busca}”.</p>
                            )}
                        </div>
                    </div>

                    {/* Quadro do Molde selecionado */}
                    <div className="rounded-[10px] border border-[#262A33] bg-[#181B22] min-h-[380px] flex flex-col overflow-hidden">
                        {!detalhe ? (
                            <p className="p-6 text-sm text-[#7B808F]">Selecione um molde à esquerda para abrir seu quadro.</p>
                        ) : (
                            <>
                                {/* Header do Molde + Barra de evolução geral */}
                                <div className="p-4 border-b border-[#262A33] space-y-3">
                                    <div className="flex flex-wrap items-start justify-between gap-3">
                                        <div>
                                            <div className="flex items-center gap-2.5 flex-wrap">
                                                <h3 className="font-['Space_Grotesk'] text-base font-semibold text-[#E7E9ED]">
                                                    {detalhe.codigo}
                                                </h3>
                                                <span className={`font-mono text-xs font-bold px-2 py-0.5 rounded-[5px] border ${
                                                    progDetalhe.pct === 100 && progDetalhe.total > 0
                                                        ? 'border-[#4A9D74]/40 bg-[#4A9D74]/15 text-[#4A9D74]'
                                                        : 'border-[#D97D3D]/40 bg-[#D97D3D]/15 text-[#D97D3D]'
                                                }`}>
                                                    {progDetalhe.pct}% completo
                                                </span>
                                            </div>
                                            <p className="text-xs text-[#7B808F] mt-0.5">
                                                {detalhe.cliente || 'Cliente não informado'}
                                                {detalhe.descricao ? ` · ${detalhe.descricao}` : ''}
                                                {' '}· {progDetalhe.done} de {progDetalhe.total} kanbans concluídos
                                            </p>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-2">
                                            {detalhe.kanbans.length > 0 && (
                                                <>
                                                    <div className="inline-flex rounded-[6px] border border-[#333844] bg-[#111318] p-0.5">
                                                        <button
                                                            type="button"
                                                            onClick={() => setVisao('quadro')}
                                                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[5px] text-[11px] font-medium cursor-pointer ${
                                                                visao === 'quadro' ? 'bg-[#1F232B] text-[#E7E9ED]' : 'text-[#7B808F] hover:text-[#E7E9ED]'
                                                            }`}
                                                        >
                                                            <LayoutGrid className="w-3.5 h-3.5" />
                                                            Quadro
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => setVisao('lista')}
                                                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[5px] text-[11px] font-medium cursor-pointer ${
                                                                visao === 'lista' ? 'bg-[#1F232B] text-[#E7E9ED]' : 'text-[#7B808F] hover:text-[#E7E9ED]'
                                                            }`}
                                                        >
                                                            <List className="w-3.5 h-3.5" />
                                                            Lista
                                                        </button>
                                                    </div>

                                                    <button
                                                        type="button"
                                                        onClick={() => setRelatorioMoldeOpen(true)}
                                                        className="inline-flex items-center gap-1.5 rounded-md border border-[#333844] px-2.5 py-1.5 text-[11px] font-medium text-[#E7E9ED] hover:bg-[#1F232B] cursor-pointer"
                                                    >
                                                        <BarChart3 className="w-3.5 h-3.5 text-[#D97D3D]" />
                                                        Horas
                                                    </button>
                                                </>
                                            )}

                                            {detalhe.moldeDbId && detalhe.kanbans.length === 0 && (
                                                <button
                                                    type="button"
                                                    onClick={handleExcluirMoldeVazio}
                                                    className="inline-flex items-center gap-1 rounded-md border border-[#333844] px-2.5 py-1.5 text-[11px] font-medium text-[#7B808F] hover:text-[#C85558] hover:border-[#C85558]/40 cursor-pointer"
                                                    title="Excluir molde sem O.S."
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                    Excluir
                                                </button>
                                            )}

                                            {detalhe.moldeStatus === 'entregue' ? (
                                                <button
                                                    type="button"
                                                    disabled={enviando}
                                                    onClick={() => handleAlternarEntregaMolde(false)}
                                                    className="inline-flex items-center gap-1 rounded-md border border-[#333844] px-2.5 py-1.5 text-[11px] font-medium text-[#E7E9ED] hover:bg-[#1F232B] cursor-pointer disabled:opacity-50"
                                                >
                                                    <RotateCcw className="w-3.5 h-3.5" />
                                                    Reabrir
                                                </button>
                                            ) : (
                                                <>
                                                    {detalhe.kanbans.length > 0 && (
                                                        <button
                                                            type="button"
                                                            disabled={enviando}
                                                            onClick={() => handleAlternarEntregaMolde(true)}
                                                            className="inline-flex items-center gap-1 rounded-md border border-[#4A9D74]/40 bg-[#4A9D74]/10 px-2.5 py-1.5 text-[11px] font-semibold text-[#4A9D74] hover:bg-[#4A9D74]/20 cursor-pointer disabled:opacity-50"
                                                            title="Marcar molde como entregue / encerrado"
                                                        >
                                                            <Archive className="w-3.5 h-3.5" />
                                                            Entregar molde
                                                        </button>
                                                    )}
                                                    <button
                                                        type="button"
                                                        onClick={() => setNovaOsNoMolde({
                                                            molde: detalhe.codigo,
                                                            cliente: detalhe.cliente || '',
                                                        })}
                                                        className="inline-flex items-center gap-1 rounded-md bg-[#D97D3D] px-2.5 py-1.5 text-[11px] font-semibold text-[#111318] cursor-pointer"
                                                    >
                                                        <Plus className="w-3.5 h-3.5" />
                                                        Adicionar O.S.
                                                    </button>
                                                </>
                                            )}
                                        </div>
                                    </div>

                                    {/* Barra de progresso + contadores por fase */}
                                    <div className="space-y-1.5">
                                        <div className="h-2 w-full rounded-full bg-[#111318] overflow-hidden border border-[#262A33]">
                                            <div
                                                className={`h-full rounded-full transition-all duration-300 ${progDetalhe.pct === 100 && progDetalhe.total > 0 ? 'bg-[#4A9D74]' : 'bg-[#D97D3D]'}`}
                                                style={{ width: `${progDetalhe.pct}%` }}
                                            />
                                        </div>
                                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[10.5px] text-[#7B808F]">
                                            {progDetalhe.naFila > 0 && <span>Na fila: <strong className="text-[#E7E9ED]">{progDetalhe.naFila}</strong></span>}
                                            <span>A fazer: <strong className="text-[#E7E9ED]">{progDetalhe.aFazer}</strong></span>
                                            <span>Set-up: <strong className="text-[#C99A4A]">{progDetalhe.emSetup}</strong></span>
                                            <span>Em execução: <strong className="text-[#5C9CE6]">{progDetalhe.emCorte}</strong></span>
                                            <span>Inspeção: <strong className="text-[#A78BFA]">{progDetalhe.emInspecao}</strong></span>
                                            <span>Concluído: <strong className="text-[#4A9D74]">{progDetalhe.done}</strong></span>
                                        </div>
                                    </div>
                                </div>

                                {detalhe.kanbans.length === 0 ? (
                                    <div className="p-10 text-center flex-1 flex flex-col items-center justify-center">
                                        <FolderKanban className="w-7 h-7 text-[#D97D3D]/70 mb-2.5" />
                                        <p className="text-sm font-medium text-[#E7E9ED]">Molde {detalhe.codigo} pronto para receber O.S.</p>
                                        <p className="text-xs text-[#7B808F] mt-1 max-w-sm">
                                            Adicione os kanbans (CNC, Eletrofio, Convencional ou Externo) para acompanhar a evolução percentual aqui.
                                        </p>
                                        <button
                                            type="button"
                                            onClick={() => setNovaOsNoMolde({
                                                molde: detalhe.codigo,
                                                cliente: detalhe.cliente || '',
                                            })}
                                            className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[7px] bg-[#D97D3D] text-[#111318] text-xs font-semibold cursor-pointer"
                                        >
                                            <Plus className="w-4 h-4" />
                                            Adicionar primeira O.S.
                                        </button>
                                    </div>
                                ) : (
                                <>
                                {progDetalhe.naFila > 0 && (
                                    <div className="px-4 py-2 border-b border-[#262A33] bg-[rgba(217,125,61,0.08)] flex flex-wrap items-center justify-between gap-2">
                                        <span className="text-[11px] text-[#E7E9ED]">
                                            <strong className="text-[#D97D3D]">{progDetalhe.naFila}</strong> {progDetalhe.naFila === 1 ? 'peça está' : 'peças estão'} na fila aguardando liberação para o Kanban.
                                        </span>
                                        <button
                                            type="button"
                                            disabled={enviando}
                                            onClick={() => {
                                                const fila = detalhe.kanbans.filter(kanbanEmFila);
                                                abrirConfirmacao(fila, fila[0]?.setor || 'CNC');
                                            }}
                                            className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-md bg-[#D97D3D] text-[#111318] font-semibold cursor-pointer disabled:opacity-50"
                                        >
                                            <Send className="w-3 h-3" />
                                            Liberar fila ({progDetalhe.naFila})
                                        </button>
                                    </div>
                                )}

                                {visao === 'quadro' ? (
                                    <div className="p-3 overflow-x-clip md:overflow-x-auto custom-scrollbar">
                                        <div className="grid grid-cols-1 md:grid-cols-5 gap-2.5 md:min-w-[720px]">
                                            {COLUNAS_QUADRO_MOLDE.map((col) => {
                                                const cards = detalhe.kanbans.filter(col.match);
                                                return (
                                                    <div key={col.id} className="rounded-[8px] border border-[#262A33] bg-[#111318] flex flex-col min-h-0 md:min-h-[260px]">
                                                        <div className="px-2.5 py-2 border-b border-[#262A33] flex items-center justify-between">
                                                            <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[#E7E9ED]">
                                                                <span className={`w-2 h-2 rounded-full ${col.dot}`} />
                                                                {col.titulo}
                                                            </span>
                                                            <span className="font-mono text-[10px] text-[#7B808F] bg-[#181B22] px-1.5 py-0.5 rounded">
                                                                {cards.length}
                                                            </span>
                                                        </div>

                                                        <div className="p-2 space-y-2 flex-1">
                                                            {cards.map((os) => {
                                                                const pctOs = progressoKanban(os);
                                                                const naFila = kanbanEmFila(os);
                                                                const precisaProg = !naFila && kanbanPrecisaProgramar(os);
                                                                const badge = badgeSetor(os.setor);
                                                                const SetorIcon = badge.icon;
                                                                return (
                                                                    <div
                                                                        key={os.id}
                                                                        onClick={() => setSelectedOs(os)}
                                                                        className="rounded-[7px] border border-[#262A33] bg-[#181B22] hover:border-[#D97D3D]/60 p-2.5 space-y-2 cursor-pointer transition-colors"
                                                                    >
                                                                        <div className="flex items-start justify-between gap-1.5">
                                                                            <p className="text-xs font-semibold text-[#E7E9ED] leading-snug break-words">
                                                                                {codigoPeca(os)}
                                                                            </p>
                                                                            <span className="font-mono text-[10px] text-[#9DA2AE] shrink-0">
                                                                                {pctOs}%
                                                                            </span>
                                                                        </div>

                                                                        <div className="flex flex-wrap items-center gap-1">
                                                                            <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9.5px] font-semibold ${badge.cls}`}>
                                                                                <SetorIcon className="w-2.5 h-2.5" />
                                                                                {labelSetor(os.setor)}
                                                                            </span>
                                                                            {naFila && (
                                                                                <span className="text-[9.5px] px-1.5 py-0.5 rounded bg-[#D97D3D]/15 text-[#D97D3D] font-semibold">
                                                                                    Na fila
                                                                                </span>
                                                                            )}
                                                                            {precisaProg && (
                                                                                <span className="text-[9.5px] px-1.5 py-0.5 rounded bg-[#C99A4A]/15 text-[#C99A4A] font-semibold">
                                                                                    Programar
                                                                                </span>
                                                                            )}
                                                                            {os.is_pausado && (
                                                                                <span className="inline-flex items-center gap-0.5 text-[9.5px] px-1.5 py-0.5 rounded bg-[#C85558]/15 text-[#C85558] font-semibold">
                                                                                    <PauseCircle className="w-2.5 h-2.5" />
                                                                                    Pausado
                                                                                </span>
                                                                            )}
                                                                        </div>

                                                                        {(os.maquina_nome || os.operador_atual) && (
                                                                            <p className="text-[10px] text-[#7B808F] truncate flex items-center gap-1">
                                                                                <Clock className="w-2.5 h-2.5 shrink-0" />
                                                                                {[os.maquina_nome, os.operador_atual].filter(Boolean).join(' · ')}
                                                                            </p>
                                                                        )}

                                                                        <div className="pt-1.5 border-t border-[#262A33]/70 flex items-center justify-between gap-1">
                                                                            {naFila ? (
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={(e) => {
                                                                                        e.stopPropagation();
                                                                                        abrirConfirmacao([os], os.setor || 'CNC');
                                                                                    }}
                                                                                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#D97D3D] hover:underline cursor-pointer"
                                                                                >
                                                                                    <Send className="w-2.5 h-2.5" />
                                                                                    Liberar
                                                                                </button>
                                                                            ) : (
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={(e) => {
                                                                                        e.stopPropagation();
                                                                                        irParaKanban(os);
                                                                                        onNavigate?.('kanban');
                                                                                    }}
                                                                                    className="inline-flex items-center gap-1 text-[10px] text-[#9DA2AE] hover:text-[#D97D3D] cursor-pointer"
                                                                                >
                                                                                    <ExternalLink className="w-2.5 h-2.5" />
                                                                                    Ver no Kanban
                                                                                </button>
                                                                            )}
                                                                            {os.quantidade > 1 && (
                                                                                <span className="font-mono text-[9.5px] text-[#565B68]">
                                                                                    {os.quantidade_concluida || 0}/{os.quantidade} pç
                                                                                </span>
                                                                            )}
                                                                        </div>
                                                                    </div>
                                                                );
                                                            })}
                                                            {!cards.length && (
                                                                <p className="text-[10.5px] text-[#565B68] text-center py-6">—</p>
                                                            )}
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                ) : (
                                    <>
                                        {selecionadasNaFila.length > 0 && (
                                            <div className="px-4 py-2.5 border-b border-[#262A33] bg-[#111318] flex flex-wrap items-center gap-2">
                                                <span className="text-[11px] text-[#9DA2AE]">{selecionadasNaFila.length} na fila selecionada(s)</span>
                                                <button
                                                    type="button"
                                                    disabled={enviando}
                                                    onClick={() => abrirConfirmacao(
                                                        selecionadasNaFila,
                                                        selecionadasNaFila[0]?.setor || 'CNC',
                                                    )}
                                                    className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1.5 rounded-md bg-[#D97D3D] text-[#111318] font-semibold disabled:opacity-50 cursor-pointer"
                                                >
                                                    <Send className="w-3 h-3" />
                                                    Liberar selecionadas…
                                                </button>
                                                <button type="button" onClick={() => setIdsMarcados(new Set())} className="text-[11px] text-[#7B808F] cursor-pointer">
                                                    Limpar seleção
                                                </button>
                                            </div>
                                        )}

                                        <ul className="divide-y divide-[#262A33] overflow-y-auto max-h-[55vh]">
                                            {detalhe.kanbans.map((os) => {
                                                const done = statusEhConcluido(os);
                                                const naFila = kanbanEmFila(os);
                                                const marcado = idsMarcados.has(os.id);
                                                const pctOs = progressoKanban(os);
                                                const setorSug = os.setor || 'CNC';
                                                return (
                                                    <li key={os.id} className="flex items-center gap-2.5 px-4 py-2.5 hover:bg-[#1F232B]">
                                                        <input
                                                            type="checkbox"
                                                            checked={marcado}
                                                            onChange={() => toggleMarca(os.id)}
                                                            className="accent-[#D97D3D] shrink-0"
                                                        />
                                                        <button
                                                            type="button"
                                                            onClick={() => setSelectedOs(os)}
                                                            className="w-14 h-9 rounded border border-[#262A33] overflow-hidden bg-[#111318] shrink-0 flex items-center justify-center cursor-pointer"
                                                        >
                                                            <Miniatura value={os.folha_imagem} />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className="flex-1 min-w-0 text-left flex items-center justify-between gap-2 cursor-pointer"
                                                            onClick={() => setSelectedOs(os)}
                                                        >
                                                            <div className="min-w-0">
                                                                <p className="text-sm text-[#E7E9ED] truncate font-medium">{codigoPeca(os)}</p>
                                                                <p className="text-[11px] text-[#7B808F] truncate">
                                                                    {labelSetor(setorSug)} · {naFila ? 'Na fila' : (os.status || 'A fazer')}
                                                                </p>
                                                            </div>
                                                            <span className="font-mono text-xs text-[#9DA2AE] shrink-0">{pctOs}%</span>
                                                            <ChevronRight className="w-4 h-4 text-[#565B68] shrink-0" />
                                                        </button>
                                                        {done ? (
                                                            <CheckCircle2 className="w-4 h-4 text-[#4A9D74] shrink-0" />
                                                        ) : naFila ? (
                                                            <button
                                                                type="button"
                                                                disabled={enviando}
                                                                onClick={() => abrirConfirmacao([os], setorSug)}
                                                                className="inline-flex items-center gap-0.5 shrink-0 rounded-md border border-[#D97D3D]/50 bg-[#D97D3D]/15 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-[#D97D3D] hover:bg-[#D97D3D]/25 disabled:opacity-50 cursor-pointer"
                                                            >
                                                                <Send className="w-3 h-3" />
                                                                Liberar
                                                            </button>
                                                        ) : (
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    irParaKanban(os);
                                                                    onNavigate?.('kanban');
                                                                }}
                                                                className="text-[10px] uppercase tracking-wider text-[#9DA2AE] shrink-0 hover:text-[#D97D3D] px-1 cursor-pointer"
                                                            >
                                                                Kanban
                                                            </button>
                                                        )}
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    </>
                                )}
                                </>
                                )}
                            </>
                        )}
                    </div>
                </div>
            )}

            <ConfirmEnviarSetorModal
                open={!!confirmEnvio}
                pecas={confirmEnvio?.pecas || []}
                setor={confirmEnvio?.setor || 'CNC'}
                onSetor={(setor) => setConfirmEnvio((c) => (c ? { ...c, setor } : c))}
                onConfirm={executarEnvio}
                onCancel={() => setConfirmEnvio(null)}
                enviando={enviando}
            />

            {/* Cadastro rápido de Molde (sem rolagem) */}
            <CadastroRapidoMoldeModal
                isOpen={novoMoldeOpen}
                onClose={() => setNovoMoldeOpen(false)}
                nomesClientes={nomesClientes}
                onCreated={(novo) => {
                    if (novo?.codigo) {
                        setSelecionado(`molde::${String(novo.codigo).trim().toUpperCase()}`);
                        showToast(`Molde ${novo.codigo} cadastrado! Já está disponível em Nova O.S.`);
                    }
                }}
            />

            {/* Nova O.S. (livre ou já vinculada ao molde selecionado) */}
            <NovaOSForm
                isOpen={!!novaOsNoMolde}
                onClose={() => setNovaOsNoMolde(null)}
                variante="avulsa"
                initialMolde={typeof novaOsNoMolde === 'object' ? novaOsNoMolde?.molde : undefined}
                initialCliente={typeof novaOsNoMolde === 'object' ? novaOsNoMolde?.cliente : undefined}
                onCreated={(criados) => {
                    const cod = String(criados?.[0]?.codigo_molde || '').trim().toUpperCase();
                    if (cod) setSelecionado(`molde::${cod}`);
                }}
            />

            {selectedOs ? (
                <AcompanhamentoModal
                    isOpen={!!selectedOs}
                    osData={selectedOs}
                    onClose={() => setSelectedOs(null)}
                />
            ) : null}

            <RelatorioMoldeModal
                open={relatorioMoldeOpen && !!detalhe}
                grupo={detalhe}
                onClose={() => setRelatorioMoldeOpen(false)}
            />
        </div>
    );
}
