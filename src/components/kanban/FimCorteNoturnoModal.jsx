import React, { useEffect, useMemo, useState } from 'react';
import Modal from '../common/Modal';
import Button from '../common/Button';
import { Clock, Moon } from 'lucide-react';
import { formatarHoras } from '../../utils/formatters';
import { entradaFase, horasPassagemAtual } from '../../utils/relogioOs';

function resolverTimestampParada(horaStr, entradaIso, agoraMs) {
    if (!horaStr || !/^\d{2}:\d{2}$/.test(horaStr)) return null;
    const [h, m] = horaStr.split(':').map(Number);
    const agora = new Date(agoraMs);
    const entradaMs = entradaIso ? new Date(entradaIso).getTime() : NaN;

    // Tenta hoje com HH:MM; se ficar no futuro, tenta ontem
    let cand = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate(), h, m, 0, 0);
    if (cand.getTime() > agoraMs + 60000) {
        cand.setDate(cand.getDate() - 1);
    }
    if (!Number.isNaN(entradaMs) && cand.getTime() < entradaMs) {
        return null;
    }
    return cand;
}

export default function FimCorteNoturnoModal({ isOpen, onClose, onConfirm, osData }) {
    const agoraMs = useMemo(() => (isOpen ? Date.now() : Date.now()), [isOpen, osData?.id]);
    const entradaIso = osData ? entradaFase(osData, 'emCorte') : null;
    const decorridoH = useMemo(
        () => (osData ? horasPassagemAtual(osData, 'emCorte', agoraMs) : 0),
        [osData, agoraMs],
    );

    const estH = (Number(osData?.tempo_estimado_corte_horas) || 0)
        + (Number(osData?.tempo_estimado_corte_minutos) || 0) / 60;

    const [modo, setModo] = useState('manual'); // 'manual' | 'horario' | 'agora'
    const [horas, setHoras] = useState('0');
    const [minutos, setMinutos] = useState('0');
    const [horaParada, setHoraParada] = useState('02:00');
    const [erro, setErro] = useState('');

    useEffect(() => {
        if (!isOpen || !osData) return;
        // Sugere o tempo estimado de corte se for coerente (menor que o decorrido), senão o decorrido
        const sugestao = estH > 0 && estH <= decorridoH ? estH : decorridoH;
        const hInt = Math.floor(sugestao);
        const mInt = Math.round((sugestao - hInt) * 60);
        setModo('manual');
        setHoras(String(mInt === 60 ? hInt + 1 : hInt));
        setMinutos(String(mInt === 60 ? 0 : mInt));
        setHoraParada('02:00');
        setErro('');
    }, [isOpen, osData?.id, estH, decorridoH]);

    if (!isOpen || !osData) return null;

    const manualH = Math.max(0, (parseInt(horas, 10) || 0) + (parseInt(minutos, 10) || 0) / 60);
    const paradaDate = modo === 'horario' ? resolverTimestampParada(horaParada, entradaIso, agoraMs) : null;
    const horasPorHorario = paradaDate ? horasPassagemAtual(osData, 'emCorte', paradaDate.getTime()) : null;

    const horasFinais = modo === 'manual'
        ? manualH
        : (modo === 'horario' ? (horasPorHorario ?? 0) : decorridoH);

    const ociosoDescartado = Math.max(0, decorridoH - horasFinais);
    const entradaLabel = entradaIso
        ? new Date(entradaIso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
        : '—';

    const handleSubmit = (e) => {
        e.preventDefault();
        setErro('');

        if (modo === 'manual') {
            if (manualH > decorridoH + 0.25) {
                setErro(`As horas informadas (${formatarHoras(manualH)}) superam o tempo total desde o início (${formatarHoras(decorridoH)}).`);
                return;
            }
            onConfirm({ horas_corte_manual: Number(manualH.toFixed(3)) });
            return;
        }

        if (modo === 'horario') {
            if (!paradaDate) {
                setErro('Horário de parada inválido (precisa estar entre o início do corte e agora).');
                return;
            }
            onConfirm({ fim_fase_real: paradaDate.toISOString() });
            return;
        }

        onConfirm({});
    };

    const inputCls = 'w-full px-3 py-2 border border-[#333844] bg-[#111318] rounded-lg text-[#E7E9ED] text-sm font-mono font-semibold focus:outline-none focus:border-kanban-amber';

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={`Encerrar corte noturno — ${osData.codigo_peca || 'O.S.'}`}
            maxWidth="max-w-lg"
            noScroll
        >
            <form onSubmit={handleSubmit} className="space-y-4">
                <div className="flex items-start gap-2.5 p-3 rounded-lg border border-[#5B8DEF]/35 bg-[rgba(91,141,239,0.08)] text-xs text-[#E7E9ED]">
                    <Moon className="w-4 h-4 text-[#5B8DEF] shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                        <p className="font-semibold">
                            {osData.maquina_nome || 'Máquina'} · iniciou em {entradaLabel}
                        </p>
                        <p className="text-[#9DA2AE]">
                            Decorrido no relógio: <strong className="font-mono text-[#E7E9ED]">{formatarHoras(decorridoH)}</strong>
                            {estH > 0 ? ` · Previsto CAM: ${formatarHoras(estH)}` : ''}
                        </p>
                    </div>
                </div>

                {/* Escolha rápida de como informar */}
                <div className="grid grid-cols-3 gap-1.5">
                    {[
                        { id: 'manual', label: 'Digitar horas' },
                        { id: 'horario', label: 'Hora que parou' },
                        { id: 'agora', label: 'Rodou até agora' },
                    ].map((opt) => (
                        <button
                            key={opt.id}
                            type="button"
                            onClick={() => { setModo(opt.id); setErro(''); }}
                            className={`py-2 px-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                                modo === opt.id
                                    ? 'bg-kanban-amber/15 border-kanban-amber text-[#E7E9ED]'
                                    : 'bg-[#111318] border-[#262A33] text-[#7B808F] hover:text-[#E7E9ED]'
                            }`}
                        >
                            {opt.label}
                        </button>
                    ))}
                </div>

                {modo === 'manual' && (
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="block text-[11px] font-bold uppercase text-[#7B808F] mb-1">Horas reais rodadas</label>
                            <input
                                type="number"
                                min="0"
                                max="240"
                                value={horas}
                                onChange={(e) => setHoras(e.target.value)}
                                className={inputCls}
                                autoFocus
                            />
                        </div>
                        <div>
                            <label className="block text-[11px] font-bold uppercase text-[#7B808F] mb-1">Minutos</label>
                            <input
                                type="number"
                                min="0"
                                max="59"
                                value={minutos}
                                onChange={(e) => setMinutos(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                    </div>
                )}

                {modo === 'horario' && (
                    <div>
                        <label className="block text-[11px] font-bold uppercase text-[#7B808F] mb-1">
                            Que horas a máquina terminou / parou?
                        </label>
                        <input
                            type="time"
                            value={horaParada}
                            onChange={(e) => setHoraParada(e.target.value)}
                            required
                            className={inputCls}
                        />
                        <p className="text-[11px] text-[#7B808F] mt-1">
                            Ex.: se parou às 02:00 da madrugada, o período 02:00 → agora não entra como corte.
                        </p>
                    </div>
                )}

                {modo === 'agora' && (
                    <p className="text-xs text-[#9DA2AE] bg-[#111318] border border-[#262A33] rounded-lg p-3">
                        A máquina ficou usinando continuamente sem parar até este momento — será gravado o tempo inteiro decorrido.
                    </p>
                )}

                {/* Prévia do resultado */}
                <div className="grid grid-cols-2 gap-2.5 p-3 rounded-lg bg-[#111318] border border-[#262A33] text-xs">
                    <div>
                        <span className="text-[10px] uppercase text-[#7B808F] block">Vai gravar em Corte</span>
                        <span className="text-base font-mono font-semibold text-[#4A9D74] flex items-center gap-1 mt-0.5">
                            <Clock className="w-3.5 h-3.5" />
                            {formatarHoras(horasFinais)}
                        </span>
                    </div>
                    <div className="border-l border-[#262A33] pl-3">
                        <span className="text-[10px] uppercase text-[#7B808F] block">Parada aguardando retirada</span>
                        <span className="text-base font-mono font-semibold text-[#9DA2AE] mt-0.5 block">
                            {formatarHoras(ociosoDescartado)}
                        </span>
                    </div>
                </div>

                {erro && (
                    <p className="text-xs font-semibold text-[#C85558] bg-[rgba(200,85,88,0.1)] border border-[#C85558]/30 rounded-lg px-3 py-2">
                        {erro}
                    </p>
                )}

                <div className="flex justify-end gap-2.5 pt-1 border-t border-[#262A33]">
                    <Button type="button" variant="secondary" onClick={onClose}>
                        Cancelar
                    </Button>
                    <Button type="submit" variant="primary">
                        Confirmar e ir para Inspeção
                    </Button>
                </div>
            </form>
        </Modal>
    );
}
