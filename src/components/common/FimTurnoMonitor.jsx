import React, { useEffect, useMemo, useState } from 'react';
import { Clock, Moon, PauseCircle, PlayCircle, AlertTriangle } from 'lucide-react';
import Modal from './Modal';
import { useAppStore } from '../../store/useAppStore';
import { useAuthStore } from '../../store/useAuthStore';
import { setorPermitido } from '../../constants/roles';
import { statusToColKey } from '../../constants/cncProcess';
import {
    statusTurnoAtual,
    getHoraExtraAteMs,
    ativarHoraExtraHoje,
    desativarHoraExtra,
} from '../../utils/turnosRelogio';

const SESSION_DISMISS_KEY = 'edm_fim_turno_modal_dispensado';

function chaveSessaoTurno(stTurno, agoraMs) {
    const d = new Date(agoraMs);
    const dia = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    const fase = stTurno.encerrandoEmBreve ? `enc_${stTurno.fimTurnoLabel}` : 'fora';
    return `${dia}_${fase}`;
}

export default function FimTurnoMonitor() {
    const kanban = useAppStore((s) => s.kanban);
    const maquinas = useAppStore((s) => s.maquinas);
    const configuracoesGlobais = useAppStore((s) => s.configuracoesGlobais);
    const togglePausaOrdemServico = useAppStore((s) => s.togglePausaOrdemServico);
    const editOrdemServico = useAppStore((s) => s.editOrdemServico);
    const notificarApp = useAppStore((s) => s.notificarApp);
    const role = useAuthStore((s) => s.role);
    const setorPadrao = useAuthStore((s) => s.setorPadrao);

    const [agoraMs, setAgoraMs] = useState(Date.now());
    const [horaExtraAte, setHoraExtraAte] = useState(() => getHoraExtraAteMs());
    const [modalAberto, setModalAberto] = useState(false);
    const [ocupadoId, setOcupadoId] = useState(null);
    const [pausandoTodas, setPausandoTodas] = useState(false);

    useEffect(() => {
        const id = setInterval(() => {
            const now = Date.now();
            setAgoraMs(now);
            setHoraExtraAte(getHoraExtraAteMs(now));
        }, 30000);
        return () => clearInterval(id);
    }, []);

    const stTurno = useMemo(
        () => statusTurnoAtual(configuracoesGlobais?.turnos || [], agoraMs),
        [configuracoesGlobais?.turnos, agoraMs],
    );

    const pendentes = useMemo(() => {
        const ativas = [
            ...(kanban.setup || []),
            ...(kanban.emCorte || []),
            ...(kanban.afericao || []),
        ];
        return ativas.filter((o) => {
            if (o.is_pausado || o.corte_noturno || o.setor === 'EXTERNO') return false;
            if (role !== 'admin' && !setorPermitido(setorPadrao, o.setor || 'CNC')) return false;
            return true;
        });
    }, [kanban.setup, kanban.emCorte, kanban.afericao, role, setorPadrao]);

    const horaExtraAtiva = Boolean(horaExtraAte && horaExtraAte > agoraMs);
    const alertaAtivo = pendentes.length > 0 && (stTurno.encerrandoEmBreve || stTurno.foraDoTurno);

    // Abre automaticamente uma vez por janela de fim de turno quando há O.S. aberta sem hora extra
    useEffect(() => {
        if (!alertaAtivo || horaExtraAtiva) {
            if (pendentes.length === 0 && modalAberto) setModalAberto(false);
            return;
        }
        const chave = chaveSessaoTurno(stTurno, agoraMs);
        try {
            if (sessionStorage.getItem(SESSION_DISMISS_KEY) === chave) return;
        } catch {
            // ignore
        }
        setModalAberto(true);
    }, [alertaAtivo, horaExtraAtiva, pendentes.length, stTurno.encerrandoEmBreve, stTurno.foraDoTurno, stTurno.fimTurnoLabel]);

    const dispensarModal = () => {
        try {
            sessionStorage.setItem(SESSION_DISMISS_KEY, chaveSessaoTurno(stTurno, agoraMs));
        } catch {
            // ignore
        }
        setModalAberto(false);
    };

    const maquinaPermiteNoturno = (os) => {
        if (os.status !== 'Em Usinagem' || os.setor === 'EXTERNO') return false;
        if (os.setor !== 'CONVENCIONAL') return true;
        const maq = (maquinas || []).find((m) => m.nome === os.maquina_nome);
        return Boolean(maq?.roda_noturno);
    };

    const handlePausarUma = async (os) => {
        if (ocupadoId) return;
        setOcupadoId(os.id);
        try {
            const colKey = statusToColKey(os.status) || 'setup';
            await togglePausaOrdemServico(os.id, colKey, {
                motivo: 'Fim de expediente',
                observacao: 'Pausada no encerramento do turno',
            });
            notificarApp(`O.S. ${os.codigo_peca || 'S/N'} pausada (Fim de expediente).`, 'sucesso');
        } catch (err) {
            notificarApp(err?.message || 'Erro ao pausar O.S.');
        } finally {
            setOcupadoId(null);
        }
    };

    const handleAtivarNoturno = async (os) => {
        if (ocupadoId) return;
        setOcupadoId(os.id);
        try {
            await editOrdemServico(os.id, { corte_noturno: true });
            notificarApp(`Corte noturno ativado em ${os.codigo_peca || 'O.S.'}.`, 'sucesso');
        } catch (err) {
            notificarApp(err?.message || 'Erro ao ativar corte noturno.');
        } finally {
            setOcupadoId(null);
        }
    };

    const handlePausarTodas = async () => {
        if (pausandoTodas || !pendentes.length) return;
        setPausandoTodas(true);
        try {
            for (const os of pendentes) {
                const colKey = statusToColKey(os.status) || 'setup';
                await togglePausaOrdemServico(os.id, colKey, {
                    motivo: 'Fim de expediente',
                    observacao: 'Pausada em lote no encerramento do turno',
                });
            }
            notificarApp(`${pendentes.length} O.S. pausada(s) por fim de expediente.`, 'sucesso');
            setModalAberto(false);
        } catch (err) {
            notificarApp(err?.message || 'Erro ao pausar O.S.');
        } finally {
            setPausandoTodas(false);
        }
    };

    const handleAtivarHoraExtra = () => {
        const ts = ativarHoraExtraHoje();
        setHoraExtraAte(ts);
        dispensarModal();
        notificarApp('Modo Hora Extra ativado para hoje. O cronômetro seguirá contando normalmente.', 'sucesso');
    };

    const handleEncerrarHoraExtra = () => {
        desativarHoraExtra();
        setHoraExtraAte(null);
        notificarApp('Modo Hora Extra encerrado. Cronômetro voltou a respeitar o turno.', 'sucesso');
    };

    if (!alertaAtivo && !horaExtraAtiva) return null;

    return (
        <>
            {/* Pílula discreta flutuante (visível em qualquer tela quando o modal está fechado) */}
            {!modalAberto && (alertaAtivo || horaExtraAtiva) && (
                <div className="fixed bottom-20 md:bottom-5 right-20 z-40">
                    {horaExtraAtiva ? (
                        <div className="flex items-center gap-2 px-3 py-2 rounded-full border border-[#5C9CE6]/45 bg-[#181B22]/95 shadow-xl text-xs text-[#E7E9ED] backdrop-blur-sm">
                            <Clock className="w-3.5 h-3.5 text-[#5C9CE6] shrink-0" />
                            <span className="font-semibold text-[#5C9CE6]">Hora Extra ativa</span>
                            <button
                                type="button"
                                onClick={handleEncerrarHoraExtra}
                                className="ml-1 px-2 py-0.5 rounded-full border border-[#333844] bg-[#111318] hover:border-[#C85558]/50 text-[10.5px] font-semibold text-[#9DA2AE] hover:text-[#E7E9ED] cursor-pointer"
                            >
                                Encerrar
                            </button>
                        </div>
                    ) : (
                        <button
                            type="button"
                            onClick={() => setModalAberto(true)}
                            className="flex items-center gap-2 px-3.5 py-2 rounded-full border border-[#C99A4A]/50 bg-[#181B22]/95 hover:border-[#D97D3D] shadow-xl text-xs text-[#E7E9ED] backdrop-blur-sm cursor-pointer transition-colors"
                        >
                            <AlertTriangle className="w-3.5 h-3.5 text-[#C99A4A] shrink-0" />
                            <span className="font-semibold text-[#C99A4A]">
                                {stTurno.encerrandoEmBreve
                                    ? `Turno encerra às ${stTurno.fimTurnoLabel}`
                                    : 'Fim de turno'}
                            </span>
                            <span className="font-mono text-[10.5px] px-1.5 py-0.5 rounded-full bg-[#C99A4A]/15 text-[#E7E9ED]">
                                {pendentes.length} O.S.
                            </span>
                        </button>
                    )}
                </div>
            )}

            {/* Modal global de resolução de fim de turno */}
            <Modal
                isOpen={modalAberto && pendentes.length > 0}
                onClose={dispensarModal}
                title={stTurno.encerrandoEmBreve
                    ? `Turno encerra às ${stTurno.fimTurnoLabel} (em ${stTurno.minutosParaFim} min)`
                    : 'Expediente encerrado · O.S. em andamento'}
                maxWidth="max-w-lg"
                noScroll
            >
                <div className="space-y-4">
                    <div className="flex items-start gap-3 rounded-[9px] border border-[#C99A4A]/35 bg-[rgba(201,154,74,0.08)] p-3 text-xs">
                        <Clock className="w-4 h-4 text-[#C99A4A] shrink-0 mt-0.5" />
                        <div className="space-y-1 text-[#D8DCE3] leading-relaxed">
                            <p>
                                Há <strong className="text-white">{pendentes.length} O.S.</strong> rodando sem <strong>Corte noturno</strong>.
                                Pause o que vai parar hoje, ative <strong>Noturno</strong> nas máquinas que vão rodar sozinhas ou clique em <strong>Hora Extra</strong> se a equipe vai continuar.
                            </p>
                            <p className="text-[11px] text-[#9DA2AE]">
                                Se fechar sem pausar, o cronômetro congela automaticamente no fim do turno.
                            </p>
                        </div>
                    </div>

                    {/* Lista de O.S. abertas com resolução em 1 clique */}
                    <div className="max-h-[260px] overflow-y-auto custom-scrollbar divide-y divide-[#262A33] rounded-[9px] border border-[#262A33] bg-[#111318]">
                        {pendentes.map((os) => {
                            const podeNoturno = maquinaPermiteNoturno(os);
                            const busy = ocupadoId === os.id || pausandoTodas;
                            return (
                                <div key={os.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-2">
                                            <span className="font-mono text-xs font-semibold text-[#E7E9ED] truncate">
                                                {os.codigo_peca || 'S/N'}
                                            </span>
                                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded border border-[#333844] bg-[#181B22] text-[#9DA2AE]">
                                                {os.status}
                                            </span>
                                        </div>
                                        <p className="text-[11px] text-[#7B808F] truncate mt-0.5">
                                            {os.cliente || 'Sem cliente'}
                                            {os.maquina_nome ? ` · ${os.maquina_nome}` : ''}
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                        {podeNoturno && (
                                            <button
                                                type="button"
                                                disabled={busy}
                                                onClick={() => handleAtivarNoturno(os)}
                                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[6px] border border-[#5C9CE6]/40 bg-[rgba(92,156,230,0.1)] hover:bg-[rgba(92,156,230,0.2)] text-[11px] font-semibold text-[#7BB5F5] cursor-pointer disabled:opacity-50"
                                                title="Máquina vai continuar cortando sozinha à noite"
                                            >
                                                <Moon className="w-3 h-3" />
                                                Noturno
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            disabled={busy}
                                            onClick={() => handlePausarUma(os)}
                                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[6px] border border-[#C99A4A]/40 bg-[rgba(201,154,74,0.1)] hover:bg-[rgba(201,154,74,0.2)] text-[11px] font-semibold text-[#DFB262] cursor-pointer disabled:opacity-50"
                                            title="Pausar esta O.S. por fim de turno"
                                        >
                                            <PauseCircle className="w-3 h-3" />
                                            Pausar
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    {/* Ações globais */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#262A33]">
                        <button
                            type="button"
                            disabled={pausandoTodas}
                            onClick={dispensarModal}
                            className="px-3 py-2 rounded-[7px] border border-[#262A33] text-xs font-medium text-[#7B808F] hover:text-[#E7E9ED] cursor-pointer"
                        >
                            Agora não
                        </button>
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                disabled={pausandoTodas}
                                onClick={handlePausarTodas}
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[7px] border border-[#C99A4A]/45 bg-[rgba(201,154,74,0.12)] hover:bg-[rgba(201,154,74,0.2)] text-xs font-semibold text-[#DFB262] cursor-pointer disabled:opacity-50"
                            >
                                <PauseCircle className="w-3.5 h-3.5" />
                                {pausandoTodas ? 'Pausando…' : `Pausar todas (${pendentes.length})`}
                            </button>
                            <button
                                type="button"
                                disabled={pausandoTodas}
                                onClick={handleAtivarHoraExtra}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[7px] bg-[#D97D3D] hover:bg-[#e58a4b] text-[#111318] text-xs font-semibold cursor-pointer disabled:opacity-50"
                            >
                                <PlayCircle className="w-3.5 h-3.5" />
                                Continuar em Hora Extra
                            </button>
                        </div>
                    </div>
                </div>
            </Modal>
        </>
    );
}
