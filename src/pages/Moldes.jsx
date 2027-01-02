import React, { useMemo, useState, useEffect } from 'react';
import {
    FolderKanban, Plus, CheckCircle2, Package, ChevronLeft, ChevronRight, Send, BarChart3,
    PauseCircle, ExternalLink, Clock, Cpu, Zap, Wrench, Truck,
    Search, Trash2, Archive, RotateCcw, AlertTriangle, X, Pencil,
} from 'lucide-react';
import RelatorioMoldeModal from '../components/moldes/RelatorioMoldeModal';
import { useAppStore } from '../store/useAppStore';
import { useAuthStore } from '../store/useAuthStore';
import {
    agruparCarteira, labelSetor, statusEhConcluido, kanbanEmFila,
    kanbanPrecisaProgramar, progressoKanban, progressoMolde, todosKanbans,
    horasKanban,
} from '../constants/osWorkflow';
import { nomesClienteAutocomplete } from '../constants/roles';
import { useFolhaImagemSrc } from '../services/osPrints';
import { osService } from '../services/osService';
import { formatarHoras, formatarMoedaBRL, formatarMoedaDigitacao, parseMoedaBr } from '../utils/formatters';
import NovaOSForm from '../components/kanban/NovaOSForm';
import AcompanhamentoModal from '../components/kanban/AcompanhamentoModal';
import Modal from '../components/common/Modal';
import ConfirmActionModal from '../components/common/ConfirmActionModal';
import Button from '../components/common/Button';
import AppSelect from '../components/common/AppSelect';

const SETORES_ENVIO = [
    { id: 'CNC', label: 'Centro CNC' },
    { id: 'EDM_FIO', label: 'Eletroerosão a Fio' },
    { id: 'CONVENCIONAL', label: 'Máquinas Convencionais' },
    { id: 'EXTERNO', label: 'Serviço fora' },
];

const FILTROS_MOLDES = [
    { id: 'ativos', label: 'Ativos' },
    { id: 'atrasando', label: 'Atrasando' },
    { id: 'prontos', label: 'Prontos p/ entrega' },
    { id: 'entregues', label: 'Entregues' },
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

function infoPrazoMolde(prazoStr, concluidoOuEntregue = false) {
    if (!prazoStr) return null;
    const raw = String(prazoStr).slice(0, 10);
    const parts = raw.split('-');
    if (parts.length !== 3) return { dataFmt: raw, atrasado: false, venceHoje: false, diasAtraso: 0, label: '', cls: 'text-[#7B808F]' };
    const [y, m, d] = parts.map(Number);
    const dataFmt = `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`;
    if (concluidoOuEntregue) {
        return { dataFmt, atrasado: false, venceHoje: false, diasAtraso: 0, label: '', cls: 'text-[#7B808F]' };
    }
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    const alvo = new Date(y, m - 1, d);
    alvo.setHours(0, 0, 0, 0);
    const diff = Math.round((alvo - hoje) / 86400000);
    if (diff < 0) {
        const diasAtraso = Math.abs(diff);
        return { dataFmt, atrasado: true, venceHoje: false, diasAtraso, label: `+${diasAtraso}d`, cls: 'text-[#C85558] font-semibold' };
    }
    if (diff === 0) {
        return { dataFmt, atrasado: false, venceHoje: true, diasAtraso: 0, label: 'Hoje', cls: 'text-[#C99A4A] font-semibold' };
    }
    if (diff <= 3) {
        return { dataFmt, atrasado: false, venceHoje: false, diasAtraso: 0, label: `${diff}d`, cls: 'text-[#C99A4A]' };
    }
    return { dataFmt, atrasado: false, venceHoje: false, diasAtraso: 0, label: '', cls: 'text-[#9DA2AE]' };
}

function horasReaisMolde(kanbans = []) {
    return (kanbans || []).reduce((acc, k) => {
        if ((k.setor || 'CNC') === 'EXTERNO') return acc;
        const h = horasKanban(k, { incluirAoVivo: true });
        return acc + Number(h?.reais || 0);
    }, 0);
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

function CadastroRapidoMoldeModal({ isOpen, onClose, onCreated, nomesClientes, moldeParaEditar = null }) {
    const addMolde = useAppStore((s) => s.addMolde);
    const updateMolde = useAppStore((s) => s.updateMolde);
    const garantirMolde = useAppStore((s) => s.garantirMolde);
    const garantirCliente = useAppStore((s) => s.garantirCliente);
    const notificarApp = useAppStore((s) => s.notificarApp);
    const isAdmin = useAuthStore((s) => s.role === 'admin');

    const [codigo, setCodigo] = useState('');
    const [cliente, setCliente] = useState('');
    const [prazoEntrega, setPrazoEntrega] = useState('');
    const [descricao, setDescricao] = useState('');
    const [valorOrcado, setValorOrcado] = useState('');
    const [horasOrcadas, setHorasOrcadas] = useState('');
    const [salvando, setSalvando] = useState(false);

    useEffect(() => {
        if (!isOpen) return;
        if (moldeParaEditar) {
            setCodigo(moldeParaEditar.codigo || '');
            setCliente(moldeParaEditar.cliente || '');
            setPrazoEntrega(moldeParaEditar.prazo ? String(moldeParaEditar.prazo).slice(0, 10) : '');
            setDescricao(moldeParaEditar.descricao || '');
            setValorOrcado(
                moldeParaEditar.valorOrcado != null && Number(moldeParaEditar.valorOrcado) > 0
                    ? formatarMoedaDigitacao(String(Math.round(Number(moldeParaEditar.valorOrcado) * 100)))
                    : '',
            );
            setHorasOrcadas(
                moldeParaEditar.horasOrcadas != null && Number(moldeParaEditar.horasOrcadas) > 0
                    ? String(moldeParaEditar.horasOrcadas)
                    : '',
            );
        } else {
            setCodigo('');
            setCliente('');
            setPrazoEntrega('');
            setDescricao('');
            setValorOrcado('');
            setHorasOrcadas('');
        }
    }, [isOpen, moldeParaEditar]);

    const handleClose = () => {
        setCodigo('');
        setCliente('');
        setPrazoEntrega('');
        setDescricao('');
        setValorOrcado('');
        setHorasOrcadas('');
        onClose();
    };

    const salvarMolde = async (abrirOsDepois = false) => {
        const codLimpo = codigo.trim().toUpperCase();
        const cliLimpo = cliente.trim();
        if (!codLimpo) {
            notificarApp('Informe o código do molde.', 'aviso');
            return;
        }
        if (!cliLimpo) {
            notificarApp('Informe o cliente do molde.', 'aviso');
            return;
        }
        if (salvando) return;
        setSalvando(true);
        const valorNum = isAdmin && valorOrcado.trim() ? parseMoedaBr(valorOrcado) : null;
        const horasNum = horasOrcadas.trim() ? Number(horasOrcadas.replace(',', '.')) : null;
        try {
            await garantirCliente(cliLimpo);
            if (moldeParaEditar) {
                let dbId = moldeParaEditar.moldeDbId;
                if (!dbId) {
                    const criado = await garantirMolde({ codigo: moldeParaEditar.codigo, cliente: cliLimpo, prazoEntrega });
                    dbId = criado?.id;
                }
                const atualizado = await updateMolde(dbId, {
                    cliente: cliLimpo,
                    prazoEntrega,
                    descricao: descricao.trim(),
                    horasOrcadas: Number.isFinite(horasNum) && horasNum > 0 ? horasNum : null,
                    ...(isAdmin ? { valorOrcado: valorNum } : {}),
                });
                handleClose();
                onCreated?.(atualizado || { ...moldeParaEditar, codigo: codLimpo, cliente: cliLimpo }, { editado: true });
            } else {
                const novo = await addMolde({
                    codigo: codLimpo,
                    cliente: cliLimpo,
                    prazoEntrega,
                    descricao: descricao.trim(),
                    horasOrcadas: Number.isFinite(horasNum) && horasNum > 0 ? horasNum : null,
                    ...(isAdmin ? { valorOrcado: valorNum } : {}),
                });
                handleClose();
                onCreated?.(novo, { abrirOsDepois });
            }
        } catch (err) {
            notificarApp(err?.message || 'Não foi possível salvar o molde.');
        } finally {
            setSalvando(false);
        }
    };

    const inputCls = 'w-full px-3 py-2 border border-[#333844] bg-[#111318] rounded-[7px] text-[#E7E9ED] text-[13px] placeholder-[#565B68] focus:outline-none focus:border-[#D97D3D]';
    const labelCls = 'block text-[10.5px] font-semibold text-[#7B808F] uppercase tracking-wider mb-1.5';

    return (
        <Modal isOpen={isOpen} onClose={handleClose} title={moldeParaEditar ? `Editar Molde · ${moldeParaEditar.codigo}` : 'Novo Molde'} maxWidth="max-w-lg" noScroll>
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    salvarMolde(false);
                }}
                className="space-y-3.5"
            >
                {!moldeParaEditar && (
                    <p className="text-xs text-[#7B808F]">
                        Cadastre o molde e, se quiser, já abra o formulário completo de O.S. vinculado a ele na sequência.
                    </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                        <label className={labelCls}>Código do Molde *</label>
                        <input
                            autoFocus={!moldeParaEditar}
                            value={codigo}
                            onChange={(e) => setCodigo(e.target.value)}
                            required
                            disabled={!!moldeParaEditar}
                            placeholder="Ex: M-1042 ou KINNER"
                            className={`${inputCls} uppercase ${moldeParaEditar ? 'opacity-60 cursor-not-allowed' : ''}`}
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

                <div className={`grid grid-cols-1 ${isAdmin ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-3`}>
                    <div>
                        <label className={labelCls}>Prazo previsto</label>
                        <input type="date" value={prazoEntrega} onChange={(e) => setPrazoEntrega(e.target.value)} className={inputCls} />
                    </div>
                    <div>
                        <label className={labelCls}>Horas orçadas (opc.)</label>
                        <div className="relative">
                            <input
                                type="number"
                                min="0"
                                step="0.5"
                                value={horasOrcadas}
                                onChange={(e) => setHorasOrcadas(e.target.value)}
                                placeholder="Ex: 120"
                                className={`${inputCls} font-mono pr-7`}
                            />
                            <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-mono text-[#565B68]">h</span>
                        </div>
                    </div>
                    {isAdmin && (
                        <div>
                            <label className={labelCls}>Valor orçado R$ (opc.)</label>
                            <input
                                type="text"
                                inputMode="numeric"
                                value={valorOrcado}
                                onChange={(e) => setValorOrcado(formatarMoedaDigitacao(e.target.value))}
                                placeholder="0,00"
                                className={`${inputCls} font-mono`}
                            />
                        </div>
                    )}
                </div>

                <div>
                    <label className={labelCls}>Descrição (opcional)</label>
                    <input value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="Ex: Molde tampa 4 cavidades" className={inputCls} />
                </div>

                <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-[#262A33]">
                    <Button type="button" variant="secondary" size="sm" onClick={handleClose}>
                        Cancelar
                    </Button>
                    {moldeParaEditar ? (
                        <Button type="submit" variant="primary" size="sm" disabled={salvando}>
                            {salvando ? 'Salvando…' : 'Salvar alterações'}
                        </Button>
                    ) : (
                        <>
                            <Button type="submit" variant="outline" size="sm" disabled={salvando}>
                                {salvando ? 'Salvando…' : 'Só cadastrar Molde'}
                            </Button>
                            <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                disabled={salvando}
                                onClick={() => salvarMolde(true)}
                            >
                                <Plus className="w-3.5 h-3.5 mr-1 inline" />
                                {salvando ? 'Salvando…' : 'Cadastrar e criar O.S.'}
                            </Button>
                        </>
                    )}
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
    const isAdmin = useAuthStore((s) => s.role === 'admin');

    const [novaOsNoMolde, setNovaOsNoMolde] = useState(null); // { molde, cliente } | null
    const [novoMoldeOpen, setNovoMoldeOpen] = useState(false);
    const [moldeEditando, setMoldeEditando] = useState(null);
    const [busca, setBusca] = useState('');
    const [filtro, setFiltro] = useState('ativos'); // 'ativos' | 'atrasando' | 'prontos' | 'entregues'
    const [moldeAbertoId, setMoldeAbertoId] = useState(null); // null = lista principal | 'molde::COD' = detalhe em largura total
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

    // Mescla kanban ao vivo (prioridade) + histórico completo de moldes do banco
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
                    valorOrcado: m.valor_orcado ?? existente.orcado ?? null,
                    horasOrcadas: m.horas_orcadas ?? null,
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
                    valorOrcado: m.valor_orcado ?? null,
                    horasOrcadas: m.horas_orcadas ?? null,
                    isMolde: true,
                    head: { codigo_molde: cod, cliente: m.cliente, created_at: m.created_at },
                    kanbans: [],
                    progresso: progressoMolde([]),
                    criadoEm: m.created_at || '',
                });
            }
        });

        return Array.from(porCodigo.values())
            .map((g) => {
                const prog = progressoMolde(g.kanbans || []);
                const tudoPronto = prog.total > 0 && prog.done === prog.total;
                const entregue = g.moldeStatus === 'entregue';
                const prazoInfo = infoPrazoMolde(g.prazo, entregue || tudoPronto);
                const horasReais = horasReaisMolde(g.kanbans || []);
                const pausadas = (g.kanbans || []).filter((k) => k.is_pausado && !statusEhConcluido(k)).length;
                const emTerceiro = (g.kanbans || []).filter((k) => (k.setor || '') === 'EXTERNO' && !statusEhConcluido(k)).length;
                return {
                    ...g,
                    progresso: prog,
                    tudoPronto,
                    entregue,
                    prazoInfo,
                    horasReais,
                    pausadas,
                    emTerceiro,
                };
            })
            .sort((a, b) => {
                const ta = a.criadoEm ? new Date(a.criadoEm).getTime() : 0;
                const tb = b.criadoEm ? new Date(b.criadoEm).getTime() : 0;
                return tb - ta;
            });
    }, [kanbanCompletoMoldes, moldesDb, config]);

    const contagens = useMemo(() => {
        const c = { ativos: 0, atrasando: 0, prontos: 0, entregues: 0 };
        grupos.forEach((g) => {
            if (g.entregue) {
                c.entregues += 1;
            } else {
                c.ativos += 1;
                if (g.prazoInfo?.atrasado || g.prazoInfo?.venceHoje) c.atrasando += 1;
                if (g.tudoPronto) c.prontos += 1;
            }
        });
        return c;
    }, [grupos]);

    const gruposFiltrados = useMemo(() => {
        const q = busca.trim().toUpperCase();
        const lista = grupos.filter((g) => {
            if (filtro === 'ativos' && g.entregue) return false;
            if (filtro === 'atrasando' && (g.entregue || !(g.prazoInfo?.atrasado || g.prazoInfo?.venceHoje))) return false;
            if (filtro === 'prontos' && (g.entregue || !g.tudoPronto)) return false;
            if (filtro === 'entregues' && !g.entregue) return false;
            if (!q) return true;
            return (
                g.codigo.includes(q)
                || String(g.cliente || '').toUpperCase().includes(q)
                || String(g.descricao || '').toUpperCase().includes(q)
            );
        });
        if (filtro === 'atrasando') {
            return [...lista].sort((a, b) => (b.prazoInfo?.diasAtraso || 0) - (a.prazoInfo?.diasAtraso || 0));
        }
        return lista;
    }, [grupos, busca, filtro]);

    // Deep-link vindo de outra tela (ex: Início ou Kanban)
    useEffect(() => {
        if (!moldeDeepLinkCodigo || !grupos.length) return;
        const cod = String(moldeDeepLinkCodigo).trim().toUpperCase();
        const alvo = grupos.find((g) => g.codigo === cod);
        if (alvo) {
            setFiltro(alvo.entregue ? 'entregues' : 'ativos');
            setBusca('');
            setMoldeAbertoId(alvo.grupoId);
        }
        setMoldeDeepLinkCodigo(null);
    }, [moldeDeepLinkCodigo, grupos, setMoldeDeepLinkCodigo]);

    const detalhe = useMemo(
        () => (moldeAbertoId ? grupos.find((g) => g.grupoId === moldeAbertoId) || null : null),
        [grupos, moldeAbertoId],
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
            const nomes = pecas.length === 1 ? codigoPeca(pecas[0]) : `${pecas.length} peças`;
            showToast(`${nomes} enviada(s) para ${labelSetor(setor)}. Confira no Kanban do setor.`);
        } catch (e) {
            notificarApp(e?.message || 'Falha ao enviar.');
        } finally {
            setEnviando(false);
        }
    };

    const [confirmExcluirMolde, setConfirmExcluirMolde] = useState(false);

    const handleExcluirMoldeVazio = async () => {
        if (!detalhe?.moldeDbId || detalhe.kanbans.length > 0) return;
        try {
            await removeMolde(detalhe.moldeDbId);
            setMoldeAbertoId(null);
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
            setFiltro(entregar ? 'entregues' : 'ativos');
            showToast(entregar ? `Molde ${detalhe.codigo} encerrado e marcado como entregue.` : `Molde ${detalhe.codigo} reaberto para Ativos.`);
        } catch (e) {
            notificarApp(e?.message || 'Falha ao atualizar status do molde.');
        } finally {
            setEnviando(false);
        }
    };

    const statusBadgePeca = (os) => {
        if (statusEhConcluido(os)) {
            return (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] font-semibold bg-[rgba(74,157,116,0.12)] text-[#4A9D74] border border-[#4A9D74]/35">
                    <CheckCircle2 className="w-3 h-3" /> Concluído
                </span>
            );
        }
        if (os.is_pausado) {
            return (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] font-semibold bg-[rgba(200,85,88,0.12)] text-[#C85558] border border-[#C85558]/35">
                    <PauseCircle className="w-3 h-3" /> Pausado
                </span>
            );
        }
        if (kanbanEmFila(os)) {
            return (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] font-semibold bg-[#1F232B] text-[#9DA2AE] border border-[#333844]">
                    Na fila do molde
                </span>
            );
        }
        const st = os.status || 'A fazer';
        if (st === 'Em Usinagem') {
            return (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] font-semibold bg-[rgba(92,156,230,0.12)] text-[#5C9CE6] border border-[#5C9CE6]/35">
                    Em execução
                </span>
            );
        }
        if (st === 'Set-up') {
            return (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] font-semibold bg-[rgba(201,154,74,0.12)] text-[#C99A4A] border border-[#C99A4A]/35">
                    Set-up
                </span>
            );
        }
        if (st === 'Inspeção') {
            return (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] font-semibold bg-[rgba(167,139,250,0.12)] text-[#A78BFA] border border-[#A78BFA]/35">
                    Inspeção
                </span>
            );
        }
        return (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] font-semibold bg-[#1F232B] text-[#E7E9ED] border border-[#333844]">
                {st}
            </span>
        );
    };

    return (
        <div className="flex flex-col gap-4 pb-8 w-full">
            {toast ? (
                <div className="rounded-[8px] border border-[#4A9D74]/40 bg-[#4A9D74]/10 px-4 py-2 text-[12px] text-[#E7E9ED]">
                    {toast}
                </div>
            ) : null}

            {/* ==================== VISÃO 2: DETALHE DO MOLDE EM LARGURA TOTAL ==================== */}
            {detalhe ? (
                <>
                    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[#262A33] pb-3.5">
                        <div className="min-w-0">
                            <button
                                type="button"
                                onClick={() => { setMoldeAbertoId(null); setIdsMarcados(new Set()); }}
                                className="inline-flex items-center gap-1 text-xs font-medium text-[#7B808F] hover:text-[#E7E9ED] mb-1.5 cursor-pointer"
                            >
                                <ChevronLeft className="w-3.5 h-3.5" /> Voltar para Moldes
                            </button>
                            <div className="relative pl-3.5">
                                <span
                                    aria-hidden="true"
                                    className="pointer-events-none absolute left-0 top-0.5 bottom-0.5 w-1 rounded-full bg-gradient-to-b from-[#D97D3D] via-[#D97D3D]/65 to-transparent"
                                />
                                <div className="flex flex-wrap items-center gap-2.5">
                                    <h1 className="font-['Space_Grotesk'] text-[22px] sm:text-2xl font-bold tracking-tight text-[#E7E9ED] leading-tight">
                                        {detalhe.codigo}
                                    </h1>
                                <span className={`font-mono text-[11px] font-semibold px-2 py-0.5 rounded border ${
                                    detalhe.entregue
                                        ? 'border-[#4A9D74]/40 bg-[#4A9D74]/12 text-[#4A9D74]'
                                        : detalhe.tudoPronto
                                            ? 'border-[#4A9D74]/40 bg-[#4A9D74]/12 text-[#4A9D74]'
                                            : 'border-[#D97D3D]/40 bg-[#D97D3D]/12 text-[#D97D3D]'
                                }`}>
                                    {detalhe.entregue ? 'Entregue' : `${detalhe.progresso.pct}% completo`}
                                </span>
                                {detalhe.prazoInfo && (
                                    <span className={`font-mono text-[11px] ${detalhe.prazoInfo.cls}`}>
                                        Prazo {detalhe.prazoInfo.dataFmt}{detalhe.prazoInfo.label ? ` (${detalhe.prazoInfo.label})` : ''}
                                    </span>
                                )}
                            </div>
                            <p className="text-xs text-[#7B808F] mt-1">
                                {detalhe.cliente || 'Cliente não informado'}
                                {detalhe.descricao ? ` · ${detalhe.descricao}` : ''}
                                {' · '}
                                {detalhe.progresso.done}/{detalhe.progresso.total} {detalhe.progresso.total === 1 ? 'peça concluída' : 'peças concluídas'}
                                {Number(detalhe.horasOrcadas) > 0 ? (
                                    <>
                                        {' · '}
                                        <span className={detalhe.horasReais > Number(detalhe.horasOrcadas) ? 'text-[#C85558] font-semibold' : 'text-[#9DA2AE]'}>
                                            {formatarHoras(detalhe.horasReais)} / {formatarHoras(Number(detalhe.horasOrcadas))} orçadas
                                        </span>
                                    </>
                                ) : (
                                    detalhe.horasReais > 0 ? ` · ${formatarHoras(detalhe.horasReais)} apontadas` : ''
                                )}
                                {isAdmin && Number(detalhe.valorOrcado) > 0 ? ` · Orçado: ${formatarMoedaBRL(detalhe.valorOrcado)}` : ''}
                            </p>
                            </div>
                        </div>

                        <div className="flex flex-wrap lg:flex-nowrap items-center gap-1.5 shrink-0 self-start lg:self-end">
                            <button
                                type="button"
                                onClick={() => setMoldeEditando(detalhe)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[7px] border border-[#262A33] bg-[#181B22] hover:border-[#333844] text-xs font-semibold text-[#9DA2AE] hover:text-[#E7E9ED] cursor-pointer whitespace-nowrap"
                            >
                                <Pencil className="w-3.5 h-3.5" />
                                Editar
                            </button>
                            {detalhe.kanbans.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => setRelatorioMoldeOpen(true)}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[7px] border border-[#262A33] bg-[#181B22] hover:border-[#333844] text-xs font-semibold text-[#E7E9ED] cursor-pointer whitespace-nowrap"
                                >
                                    <BarChart3 className="w-3.5 h-3.5 text-[#D97D3D]" />
                                    Horas & Custos
                                </button>
                            )}
                            {detalhe.entregue ? (
                                <button
                                    type="button"
                                    disabled={enviando}
                                    onClick={() => handleAlternarEntregaMolde(false)}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[7px] border border-[#333844] bg-[#181B22] hover:bg-[#1F232B] text-xs font-semibold text-[#E7E9ED] cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    Reabrir molde
                                </button>
                            ) : (
                                <button
                                    type="button"
                                    disabled={enviando}
                                    onClick={() => handleAlternarEntregaMolde(true)}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[7px] border border-[#4A9D74]/40 bg-[#4A9D74]/10 hover:bg-[#4A9D74]/20 text-xs font-semibold text-[#4A9D74] cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                >
                                    <Archive className="w-3.5 h-3.5" />
                                    Entregar molde
                                </button>
                            )}
                            {detalhe.moldeDbId && detalhe.kanbans.length === 0 && (
                                <button
                                    type="button"
                                    onClick={() => setConfirmExcluirMolde(true)}
                                    className="inline-flex items-center gap-1 px-2 py-1.5 rounded-[7px] border border-[#C85558]/40 text-xs font-semibold text-[#C85558] hover:bg-[#C85558]/10 cursor-pointer shrink-0"
                                    title="Excluir molde sem peças"
                                >
                                    <Trash2 className="w-3.5 h-3.5" />
                                </button>
                            )}
                            {!detalhe.entregue && (
                                <button
                                    type="button"
                                    onClick={() => setNovaOsNoMolde({ molde: detalhe.codigo, cliente: detalhe.cliente || '' })}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[7px] bg-[#D97D3D] hover:bg-[#c46d32] text-[#111318] text-xs font-semibold cursor-pointer whitespace-nowrap"
                                >
                                    <Plus className="w-3.5 h-3.5" />
                                    Adicionar peça
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Barra de progresso + resumo por etapa */}
                    <div className="rounded-[10px] border border-[#262A33] bg-[#181B22] p-4 space-y-2.5">
                        <div className="h-2 w-full rounded-full bg-[#111318] overflow-hidden border border-[#262A33]">
                            <div
                                className={`h-full rounded-full transition-all duration-300 ${
                                    detalhe.progresso.pct === 100 && detalhe.progresso.total > 0 ? 'bg-[#4A9D74]' : 'bg-[#D97D3D]'
                                }`}
                                style={{ width: `${detalhe.progresso.pct}%` }}
                            />
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#7B808F]">
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                                <span>Na fila: <strong className="font-mono text-[#E7E9ED]">{detalhe.progresso.aFazer}</strong></span>
                                <span>Set-up: <strong className="font-mono text-[#C99A4A]">{detalhe.progresso.emSetup}</strong></span>
                                <span>Em execução: <strong className="font-mono text-[#5C9CE6]">{detalhe.progresso.emCorte}</strong></span>
                                <span>Inspeção: <strong className="font-mono text-[#A78BFA]">{detalhe.progresso.emInspecao}</strong></span>
                                <span>Concluídas: <strong className="font-mono text-[#4A9D74]">{detalhe.progresso.done}</strong></span>
                            </div>
                            {detalhe.pausadas > 0 && (
                                <span className="text-[#C85558] font-semibold inline-flex items-center gap-1">
                                    <PauseCircle className="w-3.5 h-3.5" /> {detalhe.pausadas} pausada{detalhe.pausadas > 1 ? 's' : ''}
                                </span>
                            )}
                        </div>
                    </div>

                    {/* Ação em lote para peças na fila */}
                    {selecionadasNaFila.length > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-[#D97D3D]/40 bg-[#D97D3D]/10 px-4 py-2.5 text-xs text-[#E7E9ED]">
                            <span><strong>{selecionadasNaFila.length}</strong> peça(s) selecionada(s) na fila do molde</span>
                            <button
                                type="button"
                                disabled={enviando}
                                onClick={() => abrirConfirmacao(selecionadasNaFila, selecionadasNaFila[0]?.setor || 'CNC')}
                                className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#D97D3D] px-3 py-1.5 text-xs font-semibold text-[#111318] cursor-pointer disabled:opacity-50"
                            >
                                <Send className="w-3.5 h-3.5" />
                                Enviar para setor
                            </button>
                        </div>
                    )}

                    {/* Tabela de peças do molde */}
                    <div className="border border-[#262A33] rounded-[10px] overflow-hidden bg-[#181B22]">
                        {detalhe.kanbans.length === 0 ? (
                            <div className="p-10 text-center">
                                <p className="text-sm text-[#E7E9ED] font-medium">Nenhuma peça cadastrada neste molde ainda</p>
                                <p className="text-xs text-[#7B808F] mt-1">
                                    Clique em <strong>+ Adicionar peça</strong> acima para criar a primeira O.S. deste molde.
                                </p>
                            </div>
                        ) : (
                            <>
                                {/* Mobile */}
                                <div className="md:hidden divide-y divide-[#262A33]">
                                    {detalhe.kanbans.map((os) => {
                                        const done = statusEhConcluido(os);
                                        const naFila = kanbanEmFila(os);
                                        const pctOs = progressoKanban(os);
                                        const setorSug = os.setor || 'CNC';
                                        const { icon: IconSetor, cls: clsSetor } = badgeSetor(setorSug);
                                        return (
                                            <div key={os.id} onClick={() => setSelectedOs(os)} className="p-3.5 space-y-2 hover:bg-[#1F232B]/70 cursor-pointer">
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="min-w-0">
                                                        <div className="font-mono font-semibold text-sm text-[#E7E9ED] truncate">{codigoPeca(os)}</div>
                                                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                                            <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-semibold ${clsSetor}`}>
                                                                <IconSetor className="w-3 h-3" /> {labelSetor(setorSug)}
                                                            </span>
                                                            {kanbanPrecisaProgramar(os) && (
                                                                <span className="px-1.5 py-0.5 rounded border border-[#C99A4A]/40 bg-[#C99A4A]/10 text-[#C99A4A] text-[10px] font-semibold">
                                                                    Programar
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                    <div className="shrink-0">{statusBadgePeca(os)}</div>
                                                </div>
                                                <div className="flex items-center justify-between text-xs text-[#9DA2AE]">
                                                    <span className="truncate">{[os.maquina_nome, os.operador_atual].filter(Boolean).join(' · ') || 'Sem máquina alocada'}</span>
                                                    <span className="font-mono text-[#E7E9ED] shrink-0">{pctOs}%</span>
                                                </div>
                                                <div className="flex items-center justify-end gap-2 pt-1">
                                                    {naFila ? (
                                                        <button
                                                            type="button"
                                                            onClick={(e) => { e.stopPropagation(); abrirConfirmacao([os], setorSug); }}
                                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#D97D3D]/50 bg-[#D97D3D]/15 text-[#D97D3D] text-[11px] font-semibold cursor-pointer"
                                                        >
                                                            <Send className="w-3 h-3" /> Liberar
                                                        </button>
                                                    ) : !done ? (
                                                        <button
                                                            type="button"
                                                            onClick={(e) => { e.stopPropagation(); irParaKanban(os); onNavigate?.('kanban'); }}
                                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#262A33] text-[#9DA2AE] hover:text-[#D97D3D] text-[11px] font-medium cursor-pointer"
                                                        >
                                                            <ExternalLink className="w-3 h-3" /> Kanban
                                                        </button>
                                                    ) : null}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>

                                {/* Desktop */}
                                <div className="hidden md:block overflow-x-auto">
                                    <table className="w-full text-[13px] text-left">
                                        <thead className="text-[10.5px] uppercase tracking-wider text-[#6E7484] bg-[#1F232B]">
                                            <tr>
                                                <th className="px-3.5 py-2.5 font-semibold w-8"></th>
                                                <th className="px-3.5 py-2.5 font-semibold">Peça</th>
                                                <th className="px-3.5 py-2.5 font-semibold">Setor</th>
                                                <th className="px-3.5 py-2.5 font-semibold">Máquina / Operador</th>
                                                <th className="px-3.5 py-2.5 font-semibold">Status</th>
                                                <th className="px-3.5 py-2.5 font-semibold">Progresso</th>
                                                <th className="px-3.5 py-2.5 font-semibold text-right">Ações</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[#262A33]">
                                            {detalhe.kanbans.map((os) => {
                                                const done = statusEhConcluido(os);
                                                const naFila = kanbanEmFila(os);
                                                const marcado = idsMarcados.has(os.id);
                                                const pctOs = progressoKanban(os);
                                                const setorSug = os.setor || 'CNC';
                                                const { icon: IconSetor, cls: clsSetor } = badgeSetor(setorSug);
                                                const precisaCam = kanbanPrecisaProgramar(os);
                                                return (
                                                    <tr
                                                        key={os.id}
                                                        onClick={() => setSelectedOs(os)}
                                                        className="hover:bg-[#1F232B]/70 transition-colors cursor-pointer group"
                                                    >
                                                        <td className="px-3.5 py-2.5" onClick={(e) => e.stopPropagation()}>
                                                            {naFila ? (
                                                                <input
                                                                    type="checkbox"
                                                                    checked={marcado}
                                                                    onChange={() => toggleMarca(os.id)}
                                                                    className="accent-[#D97D3D] cursor-pointer"
                                                                />
                                                            ) : null}
                                                        </td>
                                                        <td className="px-3.5 py-2.5">
                                                            <div className="flex items-center gap-2.5">
                                                                {os.folha_imagem ? (
                                                                    <div className="w-10 h-7 rounded border border-[#262A33] overflow-hidden bg-[#111318] shrink-0 flex items-center justify-center">
                                                                        <Miniatura value={os.folha_imagem} />
                                                                    </div>
                                                                ) : null}
                                                                <span className="font-mono font-medium text-[#E7E9ED] group-hover:text-kanban-amber transition-colors">
                                                                    {codigoPeca(os)}
                                                                </span>
                                                            </div>
                                                        </td>
                                                        <td className="px-3.5 py-2.5">
                                                            <div className="flex items-center gap-1.5">
                                                                <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10.5px] font-semibold ${clsSetor}`}>
                                                                    <IconSetor className="w-3 h-3" /> {labelSetor(setorSug)}
                                                                </span>
                                                                {precisaCam && (
                                                                    <span className="px-1.5 py-0.5 rounded border border-[#C99A4A]/40 bg-[#C99A4A]/10 text-[#C99A4A] text-[10px] font-semibold">
                                                                        Programar
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </td>
                                                        <td className="px-3.5 py-2.5 text-[#9DA2AE]">
                                                            {[os.maquina_nome, os.operador_atual].filter(Boolean).join(' · ') || '—'}
                                                        </td>
                                                        <td className="px-3.5 py-2.5">
                                                            {statusBadgePeca(os)}
                                                        </td>
                                                        <td className="px-3.5 py-2.5">
                                                            <div className="flex items-center gap-2 w-28">
                                                                <div className="flex-1 h-1.5 rounded-full bg-[#111318] border border-[#262A33] overflow-hidden">
                                                                    <div
                                                                        className={`h-full rounded-full ${pctOs === 100 ? 'bg-[#4A9D74]' : 'bg-[#D97D3D]'}`}
                                                                        style={{ width: `${pctOs}%` }}
                                                                    />
                                                                </div>
                                                                <span className="font-mono text-[11px] text-[#9DA2AE] w-8 text-right">{pctOs}%</span>
                                                            </div>
                                                        </td>
                                                        <td className="px-3.5 py-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                                                            {naFila ? (
                                                                <button
                                                                    type="button"
                                                                    disabled={enviando}
                                                                    onClick={() => abrirConfirmacao([os], setorSug)}
                                                                    className="inline-flex items-center gap-1 rounded-[6px] border border-[#D97D3D]/50 bg-[#D97D3D]/15 px-2.5 py-1 text-[11px] font-semibold text-[#D97D3D] hover:bg-[#D97D3D]/25 disabled:opacity-50 cursor-pointer"
                                                                >
                                                                    <Send className="w-3 h-3" /> Liberar
                                                                </button>
                                                            ) : !done ? (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => { irParaKanban(os); onNavigate?.('kanban'); }}
                                                                    className="inline-flex items-center gap-1 rounded-[6px] border border-[#262A33] bg-[#111318] hover:border-[#D97D3D]/50 px-2.5 py-1 text-[11px] font-medium text-[#9DA2AE] hover:text-[#D97D3D] cursor-pointer"
                                                                >
                                                                    <ExternalLink className="w-3 h-3" /> Ver no Kanban
                                                                </button>
                                                            ) : (
                                                                <span className="text-[11px] text-[#565B68]">Concluída</span>
                                                            )}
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
                </>
            ) : (
                /* ==================== VISÃO 1: LISTA PRINCIPAL DE MOLDES ==================== */
                <>
                    {/* Cabeçalho enxuto no mesmo padrão de Ordens de Serviço */}
                    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[#262A33] pb-3.5">
                        <div className="relative pl-3.5">
                            <span
                                aria-hidden="true"
                                className="pointer-events-none absolute left-0 top-0.5 bottom-0.5 w-1 rounded-full bg-gradient-to-b from-[#D97D3D] via-[#D97D3D]/65 to-transparent"
                            />
                            <h1 className="font-['Space_Grotesk'] text-[22px] sm:text-2xl font-bold tracking-tight text-[#E7E9ED] leading-tight">Moldes</h1>
                            <p className="text-xs text-[#7B808F] mt-1">
                                {contagens.ativos} ativo{contagens.ativos !== 1 ? 's' : ''} · {contagens.entregues} entregue{contagens.entregues !== 1 ? 's' : ''} — clique no molde para gerenciar suas peças.
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => setNovoMoldeOpen(true)}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[7px] bg-[#D97D3D] hover:bg-[#c46d32] text-[#111318] text-xs font-semibold cursor-pointer self-start sm:self-auto"
                        >
                            <Plus className="w-4 h-4" /> Novo Molde
                        </button>
                    </div>

                    {/* Filtros rápidos + busca */}
                    <div className="flex flex-col gap-2.5">
                        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#111318] border border-[#262A33] rounded-[8px] self-start">
                            {FILTROS_MOLDES.map((f) => {
                                const count = contagens[f.id] ?? 0;
                                const ativo = filtro === f.id;
                                return (
                                    <button
                                        key={f.id}
                                        type="button"
                                        onClick={() => setFiltro(f.id)}
                                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-xs font-semibold cursor-pointer transition-colors ${
                                            ativo
                                                ? 'bg-[#D97D3D] text-[#111318]'
                                                : 'text-[#7B808F] hover:text-[#E7E9ED]'
                                        }`}
                                    >
                                        <span>{f.label}</span>
                                        <span className={`font-mono text-[10px] px-1 rounded ${
                                            ativo ? 'bg-black/15' : 'bg-[#181B22] text-[#565B68]'
                                        }`}>
                                            {count}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>

                        <div className="relative max-w-md">
                            <Search className="w-3.5 h-3.5 text-[#565B68] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                                type="search"
                                value={busca}
                                onChange={(e) => setBusca(e.target.value)}
                                placeholder="Buscar molde, cliente ou descrição…"
                                className="w-full pl-8 pr-3 py-1.5 border border-[#262A33] bg-[#111318] rounded-[7px] text-xs text-[#E7E9ED] placeholder-[#565B68] focus:border-[#D97D3D] outline-none"
                            />
                        </div>
                    </div>

                    {/* Tabela principal de Moldes */}
                    <div className="border border-[#262A33] rounded-[10px] overflow-hidden bg-[#181B22]">
                        {gruposFiltrados.length === 0 ? (
                            <div className="p-8 text-center">
                                <p className="text-sm text-[#7B808F]">
                                    {grupos.length === 0
                                        ? 'Nenhum molde cadastrado ainda. Clique em "+ Novo Molde" acima.'
                                        : 'Nenhum molde neste filtro.'}
                                </p>
                            </div>
                        ) : (
                            <>
                                {/* Mobile */}
                                <div className="md:hidden divide-y divide-[#262A33]">
                                    {gruposFiltrados.map((g) => (
                                        <button
                                            key={g.grupoId}
                                            type="button"
                                            onClick={() => { setMoldeAbertoId(g.grupoId); setIdsMarcados(new Set()); }}
                                            className={`w-full text-left p-3.5 space-y-2 cursor-pointer hover:bg-[#1F232B]/70 ${g.prazoInfo?.atrasado ? 'bg-[rgba(200,85,88,0.05)]' : ''}`}
                                        >
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="min-w-0">
                                                    <div className="font-['Space_Grotesk'] font-semibold text-sm text-[#E7E9ED] truncate">{g.codigo}</div>
                                                    <div className="text-[11px] text-[#7B808F] truncate">
                                                        {g.cliente || '—'}{g.descricao ? ` · ${g.descricao}` : ''}
                                                    </div>
                                                </div>
                                                <span className={`font-mono text-xs font-bold shrink-0 ${g.progresso.pct === 100 && g.progresso.total > 0 ? 'text-[#4A9D74]' : 'text-[#D97D3D]'}`}>
                                                    {g.progresso.pct}%
                                                </span>
                                            </div>
                                            <div className="h-1.5 rounded-full bg-[#111318] border border-[#262A33] overflow-hidden">
                                                <div
                                                    className={`h-full rounded-full ${g.progresso.pct === 100 && g.progresso.total > 0 ? 'bg-[#4A9D74]' : 'bg-[#D97D3D]'}`}
                                                    style={{ width: `${g.progresso.pct}%` }}
                                                />
                                            </div>
                                            <div className="flex items-center justify-between text-[11px] text-[#9DA2AE]">
                                                <span>{g.progresso.done}/{g.progresso.total} peças</span>
                                                <span className={`font-mono ${Number(g.horasOrcadas) > 0 && g.horasReais > Number(g.horasOrcadas) ? 'text-[#C85558] font-semibold' : ''}`}>
                                                    {Number(g.horasOrcadas) > 0
                                                        ? `${formatarHoras(g.horasReais)} / ${formatarHoras(Number(g.horasOrcadas))}`
                                                        : (g.horasReais > 0 ? formatarHoras(g.horasReais) : '—')}
                                                </span>
                                            </div>
                                        </button>
                                    ))}
                                </div>

                                {/* Desktop */}
                                <div className="hidden md:block overflow-x-auto">
                                    <table className="w-full text-[13px] text-left">
                                        <thead className="text-[10.5px] uppercase tracking-wider text-[#6E7484] bg-[#1F232B]">
                                            <tr>
                                                <th className="px-3.5 py-2.5 font-semibold">Molde</th>
                                                <th className="px-3.5 py-2.5 font-semibold">Cliente</th>
                                                <th className="px-3.5 py-2.5 font-semibold">Prazo</th>
                                                <th className="px-3.5 py-2.5 font-semibold">Peças</th>
                                                <th className="px-3.5 py-2.5 font-semibold">Progresso</th>
                                                <th className="px-3.5 py-2.5 font-semibold text-right">Horas</th>
                                                <th className="px-3.5 py-2.5 font-semibold text-right">Status</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[#262A33]">
                                            {gruposFiltrados.map((g) => (
                                                <tr
                                                    key={g.grupoId}
                                                    onClick={() => { setMoldeAbertoId(g.grupoId); setIdsMarcados(new Set()); }}
                                                    className={`hover:bg-[#1F232B]/70 transition-colors cursor-pointer group ${g.prazoInfo?.atrasado ? 'bg-[rgba(200,85,88,0.05)]' : ''}`}
                                                >
                                                    <td className="px-3.5 py-2.5">
                                                        <div className="font-['Space_Grotesk'] font-semibold text-[#E7E9ED] group-hover:text-kanban-amber transition-colors">
                                                            {g.codigo}
                                                        </div>
                                                        {g.descricao && (
                                                            <div className="text-[11px] text-[#7B808F] truncate max-w-xs">{g.descricao}</div>
                                                        )}
                                                    </td>
                                                    <td className="px-3.5 py-2.5 text-[#9DA2AE] whitespace-nowrap">
                                                        {g.cliente || '—'}
                                                    </td>
                                                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                                                        {g.prazoInfo ? (
                                                            <div className="flex items-center gap-1.5 font-mono text-[12px]">
                                                                <span className={g.prazoInfo.cls}>{g.prazoInfo.dataFmt}</span>
                                                                {g.prazoInfo.label && (
                                                                    <span className={`text-[10.5px] ${g.prazoInfo.cls}`}>{g.prazoInfo.label}</span>
                                                                )}
                                                            </div>
                                                        ) : (
                                                            <span className="text-[#565B68]">—</span>
                                                        )}
                                                    </td>
                                                    <td className="px-3.5 py-2.5">
                                                        <div className="flex flex-wrap items-center gap-1.5">
                                                            <span className="font-mono text-[12px] text-[#E7E9ED]">
                                                                {g.progresso.done}/{g.progresso.total}
                                                            </span>
                                                            {g.pausadas > 0 && (
                                                                <span className="px-1.5 py-0.5 rounded bg-[rgba(200,85,88,0.12)] border border-[#C85558]/35 text-[#C85558] text-[10px] font-semibold">
                                                                    {g.pausadas} pausada{g.pausadas > 1 ? 's' : ''}
                                                                </span>
                                                            )}
                                                            {g.emTerceiro > 0 && (
                                                                <span className="px-1.5 py-0.5 rounded bg-[rgba(201,154,74,0.12)] border border-[#C99A4A]/35 text-[#C99A4A] text-[10px] font-semibold">
                                                                    {g.emTerceiro} externo
                                                                </span>
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="px-3.5 py-2.5">
                                                        <div className="flex items-center gap-2 w-32">
                                                            <div className="flex-1 h-1.5 rounded-full bg-[#111318] border border-[#262A33] overflow-hidden">
                                                                <div
                                                                    className={`h-full rounded-full ${g.progresso.pct === 100 && g.progresso.total > 0 ? 'bg-[#4A9D74]' : 'bg-[#D97D3D]'}`}
                                                                    style={{ width: `${g.progresso.pct}%` }}
                                                                />
                                                            </div>
                                                            <span className="font-mono text-[11px] text-[#9DA2AE] w-8 text-right">{g.progresso.pct}%</span>
                                                        </div>
                                                    </td>
                                                    <td className="px-3.5 py-2.5 text-right font-mono text-[12px] whitespace-nowrap">
                                                        {Number(g.horasOrcadas) > 0 ? (
                                                            <span className={g.horasReais > Number(g.horasOrcadas) ? 'text-[#C85558] font-semibold' : 'text-[#E7E9ED]'}>
                                                                {formatarHoras(g.horasReais)}
                                                                <span className="text-[#565B68]"> / {formatarHoras(Number(g.horasOrcadas))}</span>
                                                            </span>
                                                        ) : (
                                                            <span className="text-[#9DA2AE]">
                                                                {g.horasReais > 0 ? formatarHoras(g.horasReais) : '—'}
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                                                        {g.entregue ? (
                                                            <span className="px-2 py-0.5 rounded text-[10.5px] font-semibold bg-[rgba(74,157,116,0.12)] text-[#4A9D74] border border-[#4A9D74]/35">
                                                                Entregue
                                                            </span>
                                                        ) : g.tudoPronto ? (
                                                            <span className="px-2 py-0.5 rounded text-[10.5px] font-semibold bg-[rgba(74,157,116,0.12)] text-[#4A9D74] border border-[#4A9D74]/35">
                                                                Pronto p/ entrega
                                                            </span>
                                                        ) : g.progresso.total === 0 ? (
                                                            <span className="px-2 py-0.5 rounded text-[10.5px] font-semibold bg-[#1F232B] text-[#7B808F] border border-[#333844]">
                                                                Sem peças
                                                            </span>
                                                        ) : (
                                                            <span className="px-2 py-0.5 rounded text-[10.5px] font-semibold bg-[rgba(217,125,61,0.12)] text-[#D97D3D] border border-[#D97D3D]/35">
                                                                Em produção
                                                            </span>
                                                        )}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </>
                        )}
                    </div>
                </>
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

            <CadastroRapidoMoldeModal
                isOpen={novoMoldeOpen || !!moldeEditando}
                onClose={() => { setNovoMoldeOpen(false); setMoldeEditando(null); }}
                moldeParaEditar={moldeEditando}
                nomesClientes={nomesClientes}
                onCreated={(novo, opts) => {
                    if (opts?.editado) {
                        showToast(`Molde ${novo?.codigo || ''} atualizado!`);
                        return;
                    }
                    if (novo?.codigo) {
                        const cod = String(novo.codigo).trim().toUpperCase();
                        setMoldeAbertoId(`molde::${cod}`);
                        if (opts?.abrirOsDepois) {
                            setNovaOsNoMolde({ molde: cod, cliente: novo.cliente || '' });
                        } else {
                            showToast(`Molde ${cod} cadastrado! Agora você pode adicionar as peças dele.`);
                        }
                    }
                }}
            />

            <NovaOSForm
                isOpen={!!novaOsNoMolde}
                onClose={() => setNovaOsNoMolde(null)}
                variante="avulsa"
                initialMolde={typeof novaOsNoMolde === 'object' ? novaOsNoMolde?.molde : undefined}
                initialCliente={typeof novaOsNoMolde === 'object' ? novaOsNoMolde?.cliente : undefined}
                onCreated={(criados) => {
                    const cod = String(criados?.[0]?.codigo_molde || '').trim().toUpperCase();
                    if (cod) setMoldeAbertoId(`molde::${cod}`);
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

            <ConfirmActionModal
                isOpen={confirmExcluirMolde && !!detalhe}
                onClose={() => setConfirmExcluirMolde(false)}
                onConfirm={handleExcluirMoldeVazio}
                title="Excluir molde"
                description="Tem certeza que deseja excluir o molde"
                itemName={detalhe?.codigo || ''}
                warning="Essa ação não pode ser desfeita."
                confirmLabel="Excluir molde"
            />
        </div>
    );
}
