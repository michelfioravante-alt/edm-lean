import React, { useEffect, useMemo, useState } from 'react';
import {
    AlertTriangle, ArrowRight, CheckCircle2, Code2, Cpu,
    ListTodo, Moon, PauseCircle, Plus, Sun, Sunset, Wrench,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { useAuthStore } from '../store/useAuthStore';
import NovaOSForm from '../components/kanban/NovaOSForm';
import {
    atrasadaOs, kanbanEmFila, kanbanPrecisaProgramar, labelSetor, venceHojeOs, horasKanban,
} from '../constants/osWorkflow';
import { setorEfetivoProgramador } from '../constants/roles';
import { formatarDuracaoCurta, montarMaquinasAoVivo } from '../utils/homeGerente';

const MAQ_ESTADO_CLS = {
    corte: { dot: 'bg-[#4A9D74]', badge: 'text-[#4A9D74] border-[#4A9D74]/40 bg-[#4A9D74]/10' },
    setup: { dot: 'bg-[#C99A4A]', badge: 'text-[#C99A4A] border-[#C99A4A]/40 bg-[#C99A4A]/10' },
    pausada: { dot: 'bg-[#C85558]', badge: 'text-[#C85558] border-[#C85558]/40 bg-[#C85558]/10' },
    livre: { dot: 'bg-[#565B68]', badge: 'text-[#7B808F] border-[#262A33] bg-[#111318]' },
};

function saudacaoAtual() {
    const h = new Date().getHours();
    if (h >= 5 && h < 12) return { texto: 'Bom dia', Icon: Sun };
    if (h >= 12 && h < 18) return { texto: 'Boa tarde', Icon: Sunset };
    return { texto: 'Boa noite', Icon: Moon };
}

function primeiroNome(userName, email) {
    const raw = (userName || '').trim() || (email ? email.split('@')[0] : '');
    if (!raw) return '';
    const first = raw.split(/[\s._-]+/).filter(Boolean)[0] || '';
    if (!first) return '';
    return first.charAt(0).toUpperCase() + first.slice(1).toLowerCase();
}

function mesmoDia(iso, ref) {
    if (!iso) return false;
    const d = new Date(iso);
    return !Number.isNaN(d.getTime()) && d.toDateString() === ref.toDateString();
}

/**
 * Tela inicial dedicada ao Programador / Operação:
 * - Zero valores financeiros (R$) ou dados restritos de gestão.
 * - Foco 100% operacional no setor do programador: máquinas ao vivo, fila a programar e urgências.
 */
export default function HomeProgramador({ onNavigate }) {
    const kanban = useAppStore((s) => s.kanban);
    const maquinas = useAppStore((s) => s.maquinas);
    const activeSector = useAppStore((s) => s.activeSector);
    const setActiveSector = useAppStore((s) => s.setActiveSector);
    const irParaKanban = useAppStore((s) => s.irParaKanban);
    const setProgramarOsDeepLinkId = useAppStore((s) => s.setProgramarOsDeepLinkId);
    const userName = useAuthStore((s) => s.userName);
    const userEmail = useAuthStore((s) => s.user?.email);
    const setorPadrao = useAuthStore((s) => s.setorPadrao);

    const [novaOs, setNovaOs] = useState(false);
    const [abaLateral, setAbaLateral] = useState('programar'); // 'programar' | 'atencao'
    const [agoraMs, setAgoraMs] = useState(() => Date.now());

    useEffect(() => {
        const id = setInterval(() => setAgoraMs(Date.now()), 30000);
        return () => clearInterval(id);
    }, []);

    const setorEfetivo = setorEfetivoProgramador(setorPadrao, activeSector);

    const maquinasAoVivo = useMemo(
        () => montarMaquinasAoVivo(maquinas, kanban, setorEfetivo, agoraMs),
        [maquinas, kanban, setorEfetivo, agoraMs],
    );

    const dadosSetor = useMemo(() => {
        const doSetor = (lista) => (lista || []).filter((o) => !kanbanEmFila(o) && (o.setor || 'CNC') === setorEfetivo);
        const aFazer = doSetor(kanban?.aFazer);
        const setup = doSetor(kanban?.setup);
        const emCorte = doSetor(kanban?.emCorte);
        const afericao = doSetor(kanban?.afericao);
        const abertas = [...aFazer, ...setup, ...emCorte, ...afericao];

        const paraProgramar = aFazer.filter((o) => kanbanPrecisaProgramar(o));
        const rodando = [...setup, ...emCorte];
        const pausadas = abertas.filter((o) => o.is_pausado);
        const atrasadasOuHoje = abertas.filter((o) => atrasadaOs(o) || venceHojeOs(o));

        const agora = new Date(agoraMs);
        const concluidasHoje = (kanban?.concluido || []).filter(
            (o) => (o.setor || 'CNC') === setorEfetivo && mesmoDia(o.timestamp_entrada_concluido || o.created_at, agora),
        );
        const horasHoje = concluidasHoje.reduce((acc, o) => {
            const h = horasKanban(o);
            return acc + (h.reais > 0 ? h.reais : h.estimadas);
        }, 0);

        // Atenção: pausadas primeiro, depois atrasadas/vence hoje sem duplicar
        const idsVistos = new Set();
        const atencao = [];
        pausadas.forEach((os) => {
            idsVistos.add(os.id);
            atencao.push({ os, tipo: 'pausada', tag: os.motivo_pausa || 'Pausada' });
        });
        atrasadasOuHoje.forEach((os) => {
            if (idsVistos.has(os.id)) return;
            idsVistos.add(os.id);
            atencao.push({
                os,
                tipo: atrasadaOs(os) ? 'atrasada' : 'hoje',
                tag: atrasadaOs(os) ? 'Atrasada' : 'Vence hoje',
            });
        });

        return { paraProgramar, rodando, pausadas, atrasadasOuHoje, concluidasHoje, horasHoje, atencao };
    }, [kanban, setorEfetivo, agoraMs]);

    const { texto: saudacao, Icon: SaudacaoIcon } = saudacaoAtual();
    const nome = primeiroNome(userName, userEmail);
    const hojeRaw = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
    const hoje = hojeRaw.charAt(0).toUpperCase() + hojeRaw.slice(1);
    const maquinasOcupadas = maquinasAoVivo.filter((m) => m.estado !== 'livre').length;

    const abrirKanbanSetor = () => {
        setActiveSector(setorEfetivo);
        onNavigate?.('kanban');
    };

    const abrirPecaNoKanban = (os) => {
        if (!os) return;
        irParaKanban(os);
        onNavigate?.('kanban');
    };

    const abrirProgramarPeca = (os) => {
        if (!os?.id) return;
        setActiveSector(os.setor || setorEfetivo);
        setProgramarOsDeepLinkId(os.id);
        onNavigate?.('kanban');
    };

    return (
        <div className="flex flex-col gap-4 pb-6">
            {/* 1. Banner de boas-vindas operacional (mesma assinatura visual do Início) */}
            <div className="relative overflow-hidden rounded-[12px] border border-[#262A33] bg-[#181B22] px-4 py-5 sm:px-8 sm:py-8">
                <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-10 -top-14 h-64 w-[420px] rounded-full bg-[#D97D3D]/16 blur-3xl"
                />
                <div
                    aria-hidden="true"
                    className="pointer-events-none absolute left-0 top-0 bottom-0 w-1.5 bg-gradient-to-b from-[#D97D3D] via-[#D97D3D]/60 to-transparent"
                />
                <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#D97D3D]">
                            <span className="inline-flex items-center gap-1.5">
                                <SaudacaoIcon className="w-4 h-4 shrink-0" />
                                <span>{hoje}</span>
                            </span>
                            <span className="text-[10.5px] font-mono uppercase px-2 py-0.5 rounded-full bg-[#D97D3D]/12 border border-[#D97D3D]/35 text-[#D97D3D]">
                                {labelSetor(setorEfetivo)}
                            </span>
                        </div>
                        <h1 className="font-['Space_Grotesk'] text-2xl sm:text-[32px] font-bold tracking-tight text-[#E7E9ED] mt-1.5 leading-tight break-words">
                            {saudacao}{nome ? `, ${nome}` : ''}
                        </h1>
                        <p className="text-sm text-[#7B808F] mt-2">
                            {maquinasAoVivo.length > 0
                                ? `${maquinasOcupadas} de ${maquinasAoVivo.length} máquinas operando no setor`
                                : `Painel operacional · ${labelSetor(setorEfetivo)}`}
                            {dadosSetor.paraProgramar.length > 0
                                ? ` · ${dadosSetor.paraProgramar.length} O.S. aguardando programação`
                                : ' · fila de programação em dia'}
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                        <button
                            type="button"
                            onClick={abrirKanbanSetor}
                            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-[8px] border border-[#333844] bg-[#111318] hover:border-[#D97D3D]/60 text-[#E7E9ED] text-[13px] font-semibold cursor-pointer transition-colors"
                        >
                            <ListTodo className="w-4 h-4 text-[#D97D3D]" /> Abrir Kanban
                        </button>
                        <button
                            type="button"
                            onClick={() => setNovaOs(true)}
                            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-[8px] bg-[#D97D3D] hover:bg-[#c46d32] text-[#111318] text-[13px] font-semibold cursor-pointer transition-colors shadow-sm"
                        >
                            <Plus className="w-4 h-4" /> Nova O.S.
                        </button>
                    </div>
                </div>
            </div>

            {/* 2. KPIs operacionais do setor (zero R$) */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                <button
                    type="button"
                    onClick={() => setAbaLateral('programar')}
                    className="min-w-0 text-left rounded-[10px] border border-[#262A33] bg-[#181B22] hover:border-[#333844] px-3.5 py-3 cursor-pointer transition-colors"
                >
                    <div className="text-[10px] uppercase tracking-wider text-[#7B808F] font-semibold truncate">
                        A programar
                    </div>
                    <div className={`mt-1 text-xl font-semibold font-mono tabular-nums ${dadosSetor.paraProgramar.length > 0 ? 'text-[#D97D3D]' : 'text-[#4A9D74]'}`}>
                        {dadosSetor.paraProgramar.length}
                    </div>
                    <div className="text-[10.5px] text-[#565B68] mt-0.5 truncate">
                        {dadosSetor.paraProgramar.length > 0 ? 'Aguardando programa' : 'Tudo programado'}
                    </div>
                </button>

                <button
                    type="button"
                    onClick={() => setAbaLateral('atencao')}
                    className="min-w-0 text-left rounded-[10px] border border-[#262A33] bg-[#181B22] hover:border-[#333844] px-3.5 py-3 cursor-pointer transition-colors"
                >
                    <div className="text-[10px] uppercase tracking-wider text-[#7B808F] font-semibold truncate">
                        Atrasadas / hoje
                    </div>
                    <div className={`mt-1 text-xl font-semibold font-mono tabular-nums ${dadosSetor.atrasadasOuHoje.length > 0 ? 'text-[#C85558]' : 'text-[#4A9D74]'}`}>
                        {dadosSetor.atrasadasOuHoje.length}
                    </div>
                    <div className="text-[10.5px] text-[#565B68] mt-0.5 truncate">
                        {dadosSetor.pausadas.length > 0 ? `${dadosSetor.pausadas.length} pausada(s) agora` : 'Sem urgências'}
                    </div>
                </button>

                <button
                    type="button"
                    onClick={abrirKanbanSetor}
                    className="min-w-0 text-left rounded-[10px] border border-[#262A33] bg-[#181B22] hover:border-[#333844] px-3.5 py-3 cursor-pointer transition-colors"
                >
                    <div className="text-[10px] uppercase tracking-wider text-[#7B808F] font-semibold truncate">
                        Em máquina agora
                    </div>
                    <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-[#4A9D74]">
                        {dadosSetor.rodando.length}
                    </div>
                    <div className="text-[10.5px] text-[#565B68] mt-0.5 truncate">
                        Set-up e usinagem ativos
                    </div>
                </button>

                <button
                    type="button"
                    onClick={() => onNavigate?.('registros')}
                    className="min-w-0 text-left rounded-[10px] border border-[#262A33] bg-[#181B22] hover:border-[#333844] px-3.5 py-3 cursor-pointer transition-colors"
                >
                    <div className="text-[10px] uppercase tracking-wider text-[#7B808F] font-semibold truncate">
                        Concluídas hoje
                    </div>
                    <div className={`mt-1 text-xl font-semibold font-mono tabular-nums ${dadosSetor.concluidasHoje.length > 0 ? 'text-[#4A9D74]' : 'text-[#E7E9ED]'}`}>
                        {dadosSetor.concluidasHoje.length}
                    </div>
                    <div className="text-[10.5px] text-[#565B68] mt-0.5 truncate">
                        {dadosSetor.horasHoje > 0 ? `${dadosSetor.horasHoje.toFixed(1).replace('.', ',')}h produzidas` : 'Nenhuma entrega hoje'}
                    </div>
                </button>
            </div>

            {/* 3. Corpo principal em 2 colunas equilibradas */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
                {/* Esquerda: Máquinas do setor ao vivo */}
                <section className="xl:col-span-7 border border-[#262A33] rounded-[10px] bg-[#181B22] overflow-hidden">
                    <div className="px-4 py-2.5 border-b border-[#262A33] flex items-center justify-between gap-2">
                        <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#9DA2AE] flex items-center gap-1.5">
                            <Cpu className="w-3.5 h-3.5 text-[#4A9D74]" /> Máquinas do setor ao vivo
                        </h2>
                        <span className="text-[11px] font-mono text-[#7B808F]">
                            {maquinasOcupadas}/{maquinasAoVivo.length} ocupadas
                        </span>
                    </div>

                    {maquinasAoVivo.length === 0 ? (
                        <p className="p-6 text-xs text-[#7B808F] text-center">
                            Nenhuma máquina cadastrada em {labelSetor(setorEfetivo)}.
                        </p>
                    ) : (
                        <div className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {maquinasAoVivo.map((m) => {
                                const cls = MAQ_ESTADO_CLS[m.estado] || MAQ_ESTADO_CLS.livre;
                                return (
                                    <button
                                        key={m.id}
                                        type="button"
                                        onClick={() => (m.os ? abrirPecaNoKanban(m.os) : abrirKanbanSetor())}
                                        className={`text-left rounded-[9px] border p-3 transition-colors cursor-pointer ${
                                            m.estado === 'pausada'
                                                ? 'border-[#C85558]/40 bg-[rgba(200,85,88,0.05)] hover:border-[#C85558]/70'
                                                : 'border-[#262A33] bg-[#111318] hover:border-[#333844]'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="inline-flex items-center gap-2 min-w-0">
                                                <span className={`w-2 h-2 rounded-full shrink-0 ${cls.dot}`} />
                                                <span className="text-[13px] font-semibold text-[#E7E9ED] truncate">{m.nome}</span>
                                            </span>
                                            <span className={`inline-flex items-center text-[10px] font-semibold px-1.5 py-0.5 rounded border shrink-0 ${cls.badge}`}>
                                                {m.label}
                                            </span>
                                        </div>

                                        {m.os ? (
                                            <div className="mt-2 space-y-1.5">
                                                <div className="text-[12px] text-[#E7E9ED] truncate">
                                                    <span className="font-mono font-semibold">{m.os.codigo_peca || 'S/N'}</span>
                                                    {m.os.operador_atual ? <span className="text-[#9DA2AE]"> · {m.os.operador_atual}</span> : null}
                                                </div>
                                                <div className="text-[11px] text-[#7B808F] truncate">
                                                    {m.cliente || '—'}{m.codigoMolde ? ` · ${m.codigoMolde}` : ''}
                                                </div>
                                                {m.horasEstimadas > 0 && (
                                                    <div className="pt-0.5">
                                                        <div className="flex items-center justify-between text-[10px] font-mono mb-1">
                                                            <span className={m.estourouTempo ? 'text-[#C85558] font-semibold' : 'text-[#9DA2AE]'}>
                                                                {formatarDuracaoCurta(m.horasDecorridas)} / {formatarDuracaoCurta(m.horasEstimadas)}
                                                            </span>
                                                            <span className={m.estourouTempo ? 'text-[#C85558] font-semibold' : 'text-[#7B808F]'}>
                                                                {m.estourouTempo ? 'estourou' : `${m.progressoPct}%`}
                                                            </span>
                                                        </div>
                                                        <div className="h-1.5 w-full rounded-full bg-[#1F232B] overflow-hidden">
                                                            <div
                                                                className={`h-full rounded-full transition-all ${
                                                                    m.estourouTempo
                                                                        ? 'bg-[#C85558]'
                                                                        : m.estado === 'pausada'
                                                                            ? 'bg-[#C99A4A]'
                                                                            : 'bg-[#4A9D74]'
                                                                }`}
                                                                style={{ width: `${m.estourouTempo ? 100 : (m.progressoPct ?? 0)}%` }}
                                                            />
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        ) : (
                                            <p className="mt-2 text-[11px] text-[#565B68]">Disponível para set-up</p>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </section>

                {/* Direita: Fila para programar + Pausas/Atrasos */}
                <section className="xl:col-span-5 border border-[#262A33] rounded-[10px] bg-[#181B22] overflow-hidden">
                    <div className="px-3 py-2 border-b border-[#262A33]">
                        <div className="flex items-center gap-1 p-0.5 rounded-[7px] bg-[#111318] border border-[#262A33]">
                            {[
                                { id: 'programar', label: 'A programar', count: dadosSetor.paraProgramar.length },
                                { id: 'atencao', label: 'Atenção', count: dadosSetor.atencao.length },
                            ].map((tab) => {
                                const ativo = abaLateral === tab.id;
                                return (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        onClick={() => setAbaLateral(tab.id)}
                                        className={`flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-[5px] text-xs font-semibold transition-colors cursor-pointer ${
                                            ativo
                                                ? 'bg-[#D97D3D] text-[#111318]'
                                                : 'text-[#7B808F] hover:text-[#E7E9ED]'
                                        }`}
                                    >
                                        <span>{tab.label}</span>
                                        <span className={`font-mono text-[11px] ${ativo ? 'opacity-75' : 'text-[#565B68]'}`}>
                                            {tab.count}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {abaLateral === 'programar' && (
                        dadosSetor.paraProgramar.length === 0 ? (
                            <div className="p-8 text-center">
                                <CheckCircle2 className="w-6 h-6 text-[#4A9D74] mx-auto mb-2" />
                                <p className="text-xs font-medium text-[#E7E9ED]">Fila de programação zerada</p>
                                <p className="text-[11px] text-[#7B808F] mt-0.5">Todas as O.S. do setor já estão liberadas para set-up.</p>
                            </div>
                        ) : (
                            <ul className="divide-y divide-[#262A33] max-h-[420px] overflow-y-auto custom-scrollbar">
                                {dadosSetor.paraProgramar.map((os) => (
                                    <li key={os.id}>
                                        <button
                                            type="button"
                                            onClick={() => abrirProgramarPeca(os)}
                                            className="w-full text-left px-4 py-3 hover:bg-[#D97D3D]/[0.06] cursor-pointer transition-colors"
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-[13px] font-semibold text-[#E7E9ED] truncate">
                                                    {os.codigo_peca || 'S/N'}
                                                    {os.codigo_molde ? <span className="text-[11px] font-mono text-[#D97D3D]"> · {os.codigo_molde}</span> : null}
                                                </span>
                                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#D97D3D] shrink-0">
                                                    <Code2 className="w-3 h-3" /> Programar <ArrowRight className="w-3 h-3" />
                                                </span>
                                            </div>
                                            <p className="text-[11px] text-[#7B808F] truncate mt-0.5">
                                                {os.cliente || '—'} · Qtd: {os.quantidade || 1}
                                                {os.prazo_entrega ? ` · Prazo ${String(os.prazo_entrega).slice(0, 10).split('-').reverse().join('/')}` : ''}
                                            </p>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )
                    )}

                    {abaLateral === 'atencao' && (
                        dadosSetor.atencao.length === 0 ? (
                            <div className="p-8 text-center">
                                <CheckCircle2 className="w-6 h-6 text-[#4A9D74] mx-auto mb-2" />
                                <p className="text-xs font-medium text-[#E7E9ED]">Tudo dentro do ritmo</p>
                                <p className="text-[11px] text-[#7B808F] mt-0.5">Nenhuma O.S. pausada ou atrasada no setor.</p>
                            </div>
                        ) : (
                            <ul className="divide-y divide-[#262A33] max-h-[420px] overflow-y-auto custom-scrollbar">
                                {dadosSetor.atencao.map(({ os, tipo, tag }) => (
                                    <li key={os.id}>
                                        <button
                                            type="button"
                                            onClick={() => abrirPecaNoKanban(os)}
                                            className="w-full text-left px-4 py-3 hover:bg-[#D97D3D]/[0.06] cursor-pointer transition-colors"
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-[13px] font-semibold text-[#E7E9ED] truncate">
                                                    {os.codigo_peca || 'S/N'}
                                                </span>
                                                <span className={`inline-flex items-center gap-1 text-[10.5px] font-semibold px-2 py-0.5 rounded border shrink-0 ${
                                                    tipo === 'pausada' || tipo === 'atrasada'
                                                        ? 'border-[#C85558]/40 bg-[#C85558]/10 text-[#C85558]'
                                                        : 'border-[#C99A4A]/40 bg-[#C99A4A]/10 text-[#C99A4A]'
                                                }`}>
                                                    {tipo === 'pausada' ? <PauseCircle className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
                                                    {tag}
                                                </span>
                                            </div>
                                            <p className="text-[11px] text-[#7B808F] truncate mt-0.5">
                                                {os.cliente || '—'} · {os.status}{os.maquina_nome ? ` · ${os.maquina_nome}` : ''}
                                            </p>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )
                    )}
                </section>
            </div>

            <NovaOSForm
                isOpen={novaOs}
                onClose={() => setNovaOs(false)}
                variante="avulsa"
            />
        </div>
    );
}
