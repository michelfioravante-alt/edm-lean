import React, { useEffect, useMemo, useState } from 'react';
import { Plus, ArrowUpRight, CheckCircle2, RotateCcw } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import Modal from '../components/common/Modal';
import Button from '../components/common/Button';
import AppSelect from '../components/common/AppSelect';
import NovaOSForm from '../components/kanban/NovaOSForm';
import {
    agruparCarteira,
    labelSetor,
    labelStatusExterno,
    kanbanPrecisaProgramar,
    custoHoraKanban,
    colKeyDoKanban,
    rankingFornecedoresExternos,
    diasEntre,
    todosKanbans,
    venceHojeOs,
} from '../constants/osWorkflow';
import { osService } from '../services/osService';
import RoteiroFluxo from '../components/kanban/RoteiroFluxo';
import EnviarExternoModal from '../components/kanban/EnviarExternoModal';
import { formatarMoedaBRL } from '../utils/formatters';

const FILTROS = [
    { id: 'todas', label: 'Todas' },
    { id: 'atrasando', label: 'Atrasadas / hoje' },
    { id: 'travadas', label: 'Travadas' },
    { id: 'a_programar', label: 'A programar' },
    { id: 'em_terceiro', label: 'Em terceiro' },
    { id: 'peca_pronta', label: 'Pronta p/ retirada' },
    { id: 'entregues', label: 'Entregues' },
];

const SETORES_CARTEIRA = [
    { id: 'TODOS', label: 'Todos setores' },
    { id: 'CNC', label: 'CNC' },
    { id: 'EDM_FIO', label: 'Fio' },
    { id: 'CONVENCIONAL', label: 'Convencional' },
    { id: 'EXTERNO', label: 'Externo' },
];

function gargaloTexto(row) {
    if (row.entregue) return 'Entregue ao cliente';
    if (row.tudoPronto) return 'Conjunto pronto p/ retirada';
    const p = row.passoAberto;
    if (p?.kind === 'marco') return `${p.label} (marco)`;
    const g = p?.os || row.gargalo;
    if (!g) return '—';
    const peca = g.codigo_peca || 'kanban';
    const extra = kanbanPrecisaProgramar(g) ? ' · a programar' : '';
    const ext = (g.setor) === 'EXTERNO' && g.fornecedor_nome
        ? ` · ${g.fornecedor_nome}`
        : '';
    const dias = (g.setor) === 'EXTERNO' && g.enviado_em
        ? ` · ${Math.round(diasEntre(g.enviado_em, g.voltou_em) || 0)}d`
        : '';
    return `${labelSetor(g.setor)} — ${peca}${extra}${ext}${dias}`;
}

export default function Carteira({ onNavigate }) {
    const kanban = useAppStore((s) => s.kanban);
    const maquinas = useAppStore((s) => s.maquinas);
    const config = useAppStore((s) => s.configuracoesGlobais);
    const irParaKanban = useAppStore((s) => s.irParaKanban);
    const moveOrdemServico = useAppStore((s) => s.moveOrdemServico);
    const syncRoteiroGrupo = useAppStore((s) => s.syncRoteiroGrupo);
    const fornecedores = useAppStore((s) => s.fornecedores);
    const moldes = useAppStore((s) => s.moldes);
    const updateMolde = useAppStore((s) => s.updateMolde);
    const marcarEntregueGrupo = useAppStore((s) => s.marcarEntregueGrupo);
    const notificarApp = useAppStore((s) => s.notificarApp);
    const [salvandoEntrega, setSalvandoEntrega] = useState(false);
    const [filtro, setFiltro] = useState('todas');
    const [setorFiltro, setSetorFiltro] = useState('TODOS');
    const [busca, setBusca] = useState('');
    const [ficha, setFicha] = useState(null);
    const [novaOs, setNovaOs] = useState(false);
    const [envioExterno, setEnvioExterno] = useState(null);
    const [entreguesBanco, setEntreguesBanco] = useState([]);
    const filtroPedido = useAppStore((s) => s.carteiraFiltroPedido);
    const setorPedido = useAppStore((s) => s.carteiraSetorPedido);
    const fichaPedido = useAppStore((s) => s.carteiraFichaPedido);

    useEffect(() => {
        if (!filtroPedido && !setorPedido) return;
        if (filtroPedido) setFiltro(filtroPedido);
        if (setorPedido) setSetorFiltro(setorPedido);
        useAppStore.setState({ carteiraFiltroPedido: null, carteiraSetorPedido: null });
    }, [filtroPedido, setorPedido]);

    useEffect(() => {
        if (filtro !== 'entregues') return undefined;
        let ativo = true;
        osService.fetchEntregues(200)
            .then((rows) => { if (ativo) setEntreguesBanco(rows || []); })
            .catch(() => {});
        return () => { ativo = false; };
    }, [filtro]);

    const kanbanComEntregues = useMemo(() => {
        if (filtro !== 'entregues' || !entreguesBanco.length) return kanban;
        const idsVivos = new Set(todosKanbans(kanban).map((o) => o.id));
        const antigos = entreguesBanco.filter((o) => !idsVivos.has(o.id));
        return {
            ...kanban,
            concluido: [...(kanban.concluido || []), ...antigos],
        };
    }, [kanban, filtro, entreguesBanco]);

    const carteira = useMemo(
        () => agruparCarteira(kanbanComEntregues, { ...(config || {}), maquinas }),
        [kanbanComEntregues, config, maquinas],
    );

    useEffect(() => {
        if (!fichaPedido || !carteira.length) return;
        const found = carteira.find((r) => r.grupoId === fichaPedido);
        if (found) setFicha(found);
        useAppStore.setState({ carteiraFichaPedido: null });
    }, [fichaPedido, carteira]);

    const linhas = useMemo(() => {
        const q = busca.trim().toLowerCase();
        return carteira.filter((row) => {
            if (setorFiltro !== 'TODOS') {
                const temSetor = (row.kanbans || []).some((k) => (k.setor || 'CNC') === setorFiltro);
                if (!temSetor) return false;
            }
            if (filtro === 'todas' && row.entregue) return false;
            if (filtro === 'atrasando') {
                const venceHj = !row.tudoPronto && (venceHojeOs(row.head) || (row.kanbans || []).some(venceHojeOs));
                if (!row.atrasada && !venceHj) return false;
            }
            if (filtro === 'travadas') {
                const pausada = (row.kanbans || []).some((k) => k.is_pausado && k.status !== 'Concluído');
                if (row.tudoPronto || !(row.aProgramar || row.emTerceiro || pausada)) return false;
            }
            if (filtro === 'a_programar' && !row.aProgramar) return false;
            if (filtro === 'em_terceiro' && !row.emTerceiro) return false;
            if (filtro === 'peca_pronta' && !((row.pecaPronta || row.tudoPronto) && !row.entregue)) return false;
            if (filtro === 'entregues' && !row.entregue) return false;
            if (!q) return true;
            return (
                (row.titulo || '').toLowerCase().includes(q)
                || (row.cliente || '').toLowerCase().includes(q)
            );
        });
    }, [carteira, filtro, setorFiltro, busca]);

    const filaExterna = useMemo(() => {
        return carteira.flatMap((row) =>
            row.externos
                .filter((k) => k.status !== 'Concluído')
                .map((k) => ({ row, kanban: k }))
        );
    }, [carteira]);

    const ranking = useMemo(() => rankingFornecedoresExternos(kanban), [kanban]);

    const verQuadro = (os) => {
        irParaKanban(os);
        onNavigate?.('kanban');
    };

    const moverExterno = (os, destCol, extra = {}) => {
        const source = colKeyDoKanban(kanban, os.id);
        if (!source || source === destCol) return;
        const statusMap = {
            aFazer: 'A fazer',
            emCorte: 'Em Usinagem',
            concluido: 'Concluído',
        };
        const params = { status: statusMap[destCol], ...extra };
        if (destCol === 'concluido' && !params.voltou_em) params.voltou_em = new Date().toISOString();
        moveOrdemServico(os.id, source, destCol, params);
    };

    const pedirNoTerceiro = (k) => {
        if (!k.fornecedor_id && !(fornecedores || []).length) {
            notificarApp('Cadastre um fornecedor em Configurações → Máquinas & CAM.', 'aviso');
            return;
        }
        if (k.fornecedor_id) {
            moverExterno(k, 'emCorte', {
                enviado_em: k.enviado_em || new Date().toISOString(),
                fornecedor_id: k.fornecedor_id,
                fornecedor_nome: k.fornecedor_nome,
            });
            return;
        }
        setEnvioExterno(k);
    };

    const alternarEntregaFicha = async (row, entregar) => {
        if (!row || salvandoEntrega) return;
        setSalvandoEntrega(true);
        try {
            await marcarEntregueGrupo(row.kanbans, entregar);
            if (row.isMolde) {
                const cod = String(row.head?.codigo_molde || row.titulo || '').trim().toUpperCase();
                const moldeRow = (moldes || []).find((m) => String(m.codigo || '').trim().toUpperCase() === cod);
                if (moldeRow && row.tudoPronto) {
                    await updateMolde(moldeRow.id, { status: entregar ? 'entregue' : 'ativo' });
                }
            }
            notificarApp(entregar ? `${row.titulo} marcado como entregue.` : `Entrega de ${row.titulo} reaberta.`, 'sucesso');
            setFicha(null);
        } catch (err) {
            notificarApp(err?.message || 'Não foi possível atualizar a entrega.');
        } finally {
            setSalvandoEntrega(false);
        }
    };

    return (
        <div className="flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[#262A33] pb-3">
                <div>
                    <h1 className="font-['Space_Grotesk'] text-lg font-semibold text-[#E7E9ED]">Ordens de Serviço</h1>
                    <p className="text-xs text-[#7B808F] mt-1">
                        Acompanha todas as ordens de serviço ativas, prontas para retirada e entregues.
                    </p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <button
                        type="button"
                        onClick={() => setNovaOs(true)}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[7px] bg-[#D97D3D] text-[#111318] text-xs font-semibold cursor-pointer"
                    >
                        <Plus className="w-4 h-4" /> Nova O.S.
                    </button>
                </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                    {FILTROS.map((f) => (
                        <button
                            key={f.id}
                            type="button"
                            onClick={() => setFiltro(f.id)}
                            className={`px-2.5 py-1 rounded-[6px] text-[11px] font-medium border cursor-pointer ${
                                filtro === f.id
                                    ? 'border-[#D97D3D] text-[#D97D3D] bg-[rgba(217,125,61,0.12)]'
                                    : 'border-[#262A33] text-[#7B808F] bg-[#181B22]'
                            }`}
                        >
                            {f.label}
                        </button>
                    ))}
                </div>
                <AppSelect
                    value={setorFiltro}
                    onChange={(e) => setSetorFiltro(e.target.value)}
                    sheetTitle="Filtrar por setor"
                    className="px-2.5 py-1.5 rounded-[6px] text-xs border border-[#262A33] bg-[#181B22] text-[#E7E9ED] cursor-pointer self-start sm:self-auto"
                >
                    {SETORES_CARTEIRA.map((s) => (
                        <option key={s.id} value={s.id}>{s.label}</option>
                    ))}
                </AppSelect>
            </div>

            <input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar cliente ou código"
                className="w-full max-w-md px-3 py-2 border border-[#262A33] bg-[#111318] rounded-[8px] text-sm text-[#E7E9ED] placeholder-[#565B68]"
            />

            {filtro === 'em_terceiro' ? (
                <div className="border border-[#262A33] rounded-[10px] overflow-hidden bg-[#181B22]">
                    <div className="px-4 py-2.5 border-b border-[#262A33] text-[10px] font-semibold uppercase tracking-wider text-[#565B68]">
                        Fila externo — fornecedor, saída e retorno
                    </div>
                    {ranking.length > 0 && (
                        <div className="px-4 py-3 border-b border-[#262A33] flex flex-wrap gap-2">
                            {ranking.map((r) => (
                                <span key={r.nome} className="text-[11px] px-2 py-1 rounded-[6px] border border-[#262A33] text-[#9DA2AE]">
                                    {r.nome}: {r.mediaDias != null ? `${r.mediaDias.toFixed(1)} d médios` : 'sem ciclo fechado'}
                                    {r.laAgora ? ` · ${r.laAgora} lá agora` : ''}
                                </span>
                            ))}
                        </div>
                    )}
                    {filaExterna.length === 0 ? (
                        <p className="p-4 text-sm text-[#7B808F]">Nenhum kanban de serviço externo aberto.</p>
                    ) : (
                        <>
                        {/* Cartões mobile (sem rolagem lateral) */}
                        <div className="md:hidden divide-y divide-[#262A33]">
                            {filaExterna.map(({ row, kanban: k }) => (
                                <div key={k.id} className="p-3.5 space-y-2 text-[#E7E9ED]">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0">
                                            <div className="font-medium text-sm truncate">{row.titulo}</div>
                                            <div className="text-[11px] text-[#7B808F] truncate">
                                                {k.codigo_peca}{row.cliente ? ` · ${row.cliente}` : ''}
                                            </div>
                                        </div>
                                        <span className="text-[11px] font-semibold text-[#C99A4A] shrink-0">{labelStatusExterno(k)}</span>
                                    </div>
                                    <div className="text-[11px] text-[#9DA2AE]">
                                        Fornecedor: {k.fornecedor_nome || '—'}
                                        {k.enviado_em ? ` · saiu ${String(k.enviado_em).slice(0, 10)}` : ''}
                                    </div>
                                    <div className="flex flex-wrap gap-1.5 pt-1">
                                        <button type="button" onClick={() => moverExterno(k, 'aFazer')} className="text-[11px] px-2.5 py-1 rounded border border-[#262A33] text-[#7B808F] cursor-pointer">A enviar</button>
                                        <button type="button" onClick={() => pedirNoTerceiro(k)} className="text-[11px] px-2.5 py-1 rounded border border-[#262A33] text-[#7B808F] cursor-pointer">No terceiro</button>
                                        <button type="button" onClick={() => moverExterno(k, 'concluido')} className="text-[11px] px-2.5 py-1 rounded border border-[#262A33] text-[#7B808F] cursor-pointer">Voltou</button>
                                        <button type="button" onClick={() => setFicha(row)} className="text-[11px] px-2.5 py-1 rounded border border-[#D97D3D]/40 text-[#D97D3D] cursor-pointer">Ficha</button>
                                    </div>
                                </div>
                            ))}
                        </div>
                        <div className="hidden md:block overflow-x-auto">
                            <table className="w-full text-sm text-left">
                                <thead className="text-[10px] uppercase text-[#565B68] bg-[#1F232B]">
                                    <tr>
                                        <th className="px-3 py-2 font-medium">O.S. / peça</th>
                                        <th className="px-3 py-2 font-medium">Cliente</th>
                                        <th className="px-3 py-2 font-medium">Status</th>
                                        <th className="px-3 py-2 font-medium">Fornecedor</th>
                                        <th className="px-3 py-2 font-medium">Ações</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#262A33]">
                                    {filaExterna.map(({ row, kanban: k }) => (
                                        <tr key={k.id} className="text-[#E7E9ED]">
                                            <td className="px-3 py-2.5">
                                                <div className="font-medium">{row.titulo}</div>
                                                <div className="text-[11px] text-[#7B808F]">{k.codigo_peca}</div>
                                            </td>
                                            <td className="px-3 py-2.5 text-[#9DA2AE]">{row.cliente || '—'}</td>
                                            <td className="px-3 py-2.5 text-[#C99A4A]">{labelStatusExterno(k)}</td>
                                            <td className="px-3 py-2.5 text-[#9DA2AE] text-[11px]">
                                                {k.fornecedor_nome || '—'}
                                                {k.enviado_em ? ` · saiu ${String(k.enviado_em).slice(0, 10)}` : ''}
                                            </td>
                                            <td className="px-3 py-2.5">
                                                <div className="flex flex-wrap gap-1">
                                                    <button type="button" onClick={() => moverExterno(k, 'aFazer')} className="text-[10px] px-2 py-1 rounded border border-[#262A33] text-[#7B808F] cursor-pointer">A enviar</button>
                                                    <button type="button" onClick={() => pedirNoTerceiro(k)} className="text-[10px] px-2 py-1 rounded border border-[#262A33] text-[#7B808F] cursor-pointer">No terceiro</button>
                                                    <button type="button" onClick={() => moverExterno(k, 'concluido')} className="text-[10px] px-2 py-1 rounded border border-[#262A33] text-[#7B808F] cursor-pointer">Voltou</button>
                                                    <button type="button" onClick={() => setFicha(row)} className="text-[10px] px-2 py-1 rounded border border-[#D97D3D]/40 text-[#D97D3D] cursor-pointer">Ficha</button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        </>
                    )}
                </div>
            ) : (
                <div className="border border-[#262A33] rounded-[10px] overflow-hidden bg-[#181B22]">
                    {linhas.length === 0 ? (
                        <p className="p-6 text-sm text-[#7B808F]">Nenhuma O.S. neste filtro. Crie uma O.S. ou solte o filtro.</p>
                    ) : (
                        <>
                            {/* Cartões mobile (< md) */}
                            <div className="md:hidden divide-y divide-[#262A33]">
                                {linhas.map((row) => (
                                    <button
                                        key={row.grupoId}
                                        type="button"
                                        onClick={() => setFicha(row)}
                                        className={`w-full text-left p-3.5 space-y-1.5 cursor-pointer hover:bg-[#1F232B]/70 ${row.atrasada ? 'bg-[rgba(200,85,88,0.06)]' : ''}`}
                                    >
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <div className="font-medium text-sm text-[#E7E9ED] truncate">{row.titulo || 'S/N'}</div>
                                                <div className="text-[11px] text-[#7B808F] truncate">
                                                    {row.cliente || '—'} · {row.isMolde ? `Molde (${row.kanbans.length})` : 'Avulsa'}
                                                </div>
                                            </div>
                                            {row.prazo && (
                                                <span className={`text-[11px] font-mono shrink-0 ${row.atrasada ? 'text-[#C85558] font-semibold' : 'text-[#9DA2AE]'}`}>
                                                    {String(row.prazo).slice(0, 10)}
                                                </span>
                                            )}
                                        </div>
                                        <div className="text-xs text-[#9DA2AE] truncate">{gargaloTexto(row)}</div>
                                        <div className="flex items-center justify-between text-xs pt-0.5">
                                            <span className="text-[#D97D3D] font-mono">{formatarMoedaBRL(row.custoHora)}</span>
                                            {row.orcado != null && (
                                                <span className="text-[#565B68] font-mono">Orç. {formatarMoedaBRL(row.orcado)}</span>
                                            )}
                                        </div>
                                    </button>
                                ))}
                            </div>

                            {/* Tabela desktop (md+) */}
                            <div className="hidden md:block overflow-x-auto">
                                <table className="w-full text-sm text-left">
                                <thead className="text-[10px] uppercase text-[#565B68] bg-[#1F232B]">
                                    <tr>
                                        <th className="px-3 py-2 font-medium">O.S.</th>
                                        <th className="px-3 py-2 font-medium">Cliente</th>
                                        <th className="px-3 py-2 font-medium">Prazo</th>
                                        <th className="px-3 py-2 font-medium">Gargalo agora</th>
                                        <th className="px-3 py-2 font-medium">Externos</th>
                                        <th className="px-3 py-2 font-medium">Hora / orçado</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#262A33]">
                                    {linhas.map((row) => (
                                        <tr
                                            key={row.grupoId}
                                            onClick={() => setFicha(row)}
                                            className={`cursor-pointer hover:bg-[#1F232B]/80 ${row.atrasada ? 'bg-[rgba(200,85,88,0.06)]' : ''}`}
                                        >
                                            <td className="px-3 py-2.5">
                                                <div className="font-medium text-[#E7E9ED]">{row.titulo || 'S/N'}</div>
                                                <div className="text-[10px] text-[#565B68] uppercase tracking-wider">
                                                    {row.isMolde ? `Molde · ${row.kanbans.length} peça${row.kanbans.length === 1 ? '' : 's'}` : 'Peça avulsa'}
                                                </div>
                                            </td>
                                            <td className="px-3 py-2.5 text-[#9DA2AE]">{row.cliente || '—'}</td>
                                            <td className={`px-3 py-2.5 ${row.atrasada ? 'text-[#C85558]' : 'text-[#9DA2AE]'}`}>
                                                {row.prazo ? String(row.prazo).slice(0, 10) : '—'}
                                            </td>
                                            <td className="px-3 py-2.5 text-[#E7E9ED]">{gargaloTexto(row)}</td>
                                            <td className="px-3 py-2.5 text-[#7B808F]">
                                                {row.emTerceiro
                                                    ? row.externos.filter((x) => x.status === 'Em Usinagem').map((x) => x.fornecedor_nome || 'terceiro').join(', ')
                                                    : (row.externos.length ? 'externo ok' : '—')}
                                            </td>
                                            <td className="px-3 py-2.5">
                                                <span className="text-[#D97D3D]">{formatarMoedaBRL(row.custoHora)}</span>
                                                <span className="text-[#565B68] text-xs">
                                                    {row.orcado != null ? ` / ${formatarMoedaBRL(row.orcado)}` : ''}
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                            </div>
                        </>
                    )}
                </div>
            )}

            <NovaOSForm
                isOpen={novaOs}
                onClose={() => setNovaOs(false)}
                variante="avulsa"
                onIrParaMoldes={() => onNavigate?.('moldes')}
            />
            <EnviarExternoModal
                isOpen={!!envioExterno}
                onClose={() => setEnvioExterno(null)}
                fornecedores={fornecedores}
                onConfirm={(dados) => {
                    if (envioExterno) moverExterno(envioExterno, 'emCorte', dados);
                    setEnvioExterno(null);
                }}
            />

            <Modal
                isOpen={!!ficha}
                onClose={() => setFicha(null)}
                title={ficha ? `Ficha · ${ficha.titulo}` : ''}
                maxWidth="max-w-2xl"
            >
                {ficha && (
                    <div className="space-y-4">
                        <div className="flex flex-wrap gap-2 text-xs text-[#7B808F]">
                            <span>Cliente: <b className="text-[#E7E9ED]">{ficha.cliente || '—'}</b></span>
                            <span>Prazo do {ficha.isMolde ? 'molde' : 'item'}: <b className="text-[#E7E9ED]">{ficha.prazo ? String(ficha.prazo).slice(0, 10) : '—'}</b></span>
                            {ficha.orcado != null && (
                                <span>Orçado: <b className="text-[#E7E9ED]">{formatarMoedaBRL(ficha.orcado)}</b></span>
                            )}
                            <span>Custo hora: <b className="text-[#D97D3D]">{formatarMoedaBRL(ficha.custoHora)}</b></span>
                        </div>
                        <RoteiroFluxo
                            os={ficha.head}
                            irmaos={ficha.kanbans}
                            onToggleMarco={async (passoId, feito) => {
                                const base = ficha.head.roteiro || ficha.kanbans.find((k) => Array.isArray(k.roteiro) && k.roteiro.length)?.roteiro;
                                if (!Array.isArray(base) || !base.length) return;
                                const next = base.map((p) => (p.id === passoId ? { ...p, feito } : p));
                                await syncRoteiroGrupo(ficha.head, next);
                            }}
                        />
                        <ul className="space-y-2">
                            {ficha.kanbans.map((k, i) => {
                                const custo = custoHoraKanban(k, config || {});
                                const setor = k.setor;
                                const alternarEntregaFicha = async (row, entregar) => {
        if (!row || salvandoEntrega) return;
        setSalvandoEntrega(true);
        try {
            await marcarEntregueGrupo(row.kanbans, entregar);
            if (row.isMolde) {
                const cod = String(row.head?.codigo_molde || row.titulo || '').trim().toUpperCase();
                const moldeRow = (moldes || []).find((m) => String(m.codigo || '').trim().toUpperCase() === cod);
                if (moldeRow && row.tudoPronto) {
                    await updateMolde(moldeRow.id, { status: entregar ? 'entregue' : 'ativo' });
                }
            }
            notificarApp(entregar ? `${row.titulo} marcado como entregue.` : `Entrega de ${row.titulo} reaberta.`, 'sucesso');
            setFicha(null);
        } catch (err) {
            notificarApp(err?.message || 'Não foi possível atualizar a entrega.');
        } finally {
            setSalvandoEntrega(false);
        }
    };

    return (
                                    <li key={k.id} className="flex flex-col sm:flex-row sm:items-center gap-2 justify-between border border-[#262A33] rounded-[8px] px-3 py-2 bg-[#111318]">
                                        <div>
                                            <div className="text-sm text-[#E7E9ED]">
                                                {i + 1}. {k.codigo_peca} · {labelSetor(setor)}
                                            </div>
                                            <div className="text-[11px] text-[#7B808F]">
                                                {setor === 'EXTERNO' ? labelStatusExterno(k) : (k.status || '—')}
                                                {kanbanPrecisaProgramar(k) ? ' · a programar' : ''}
                                                {custo.custo > 0 ? ` · R$ ${custo.custo.toFixed(2)}` : ''}
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => verQuadro(k)}
                                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#D97D3D] cursor-pointer shrink-0"
                                        >
                                            Ver no quadro <ArrowUpRight className="w-3.5 h-3.5" />
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#262A33]">
                            <Button type="button" variant="outline" onClick={() => setFicha(null)}>Fechar</Button>
                            {ficha.entregue ? (
                                <Button
                                    type="button"
                                    variant="outline"
                                    disabled={salvandoEntrega}
                                    onClick={() => alternarEntregaFicha(ficha, false)}
                                    className="gap-1.5"
                                >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    {salvandoEntrega ? 'Salvando…' : 'Desfazer entrega'}
                                </Button>
                            ) : (ficha.pecaPronta || ficha.tudoPronto) ? (
                                <Button
                                    type="button"
                                    variant="primary"
                                    disabled={salvandoEntrega}
                                    onClick={() => alternarEntregaFicha(ficha, true)}
                                    className="gap-1.5"
                                >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    {salvandoEntrega ? 'Salvando…' : 'Marcar entregue ao cliente'}
                                </Button>
                            ) : null}
                        </div>
                    </div>
                )}
            </Modal>
        </div>
    );
}
