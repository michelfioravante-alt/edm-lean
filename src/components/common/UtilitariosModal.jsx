import React, { useEffect, useMemo, useState } from 'react';
import {
    Calculator, Cpu, Search, Table2, Zap,
} from 'lucide-react';
import Modal from './Modal';
import CalculadoraTempoModal from './CalculadoraTempoModal';

// Presets de usinagem CNC (fresa metal duro — valores típicos de referência)
const PRESETS_MATERIAIS = [
    { id: '1045', label: 'Aço 1045', vc: 120, fz: 0.05 },
    { id: 'p20', label: 'Aço P20', vc: 110, fz: 0.045 },
    { id: 'h13', label: 'Aço H13', vc: 80, fz: 0.04 },
    { id: 'd2', label: 'D2 / VC131', vc: 65, fz: 0.035 },
    { id: 'al', label: 'Alumínio', vc: 300, fz: 0.08 },
    { id: 'cu', label: 'Cobre / Grafite', vc: 220, fz: 0.06 },
];

// Tabela de roscas métricas (ISO DIN 13 — broca pré-furo padrão)
const TABELA_ROSCAS = [
    { rosca: 'M2', passoG: '0,40', brocaG: '1,60', passoF: '—', brocaF: '—' },
    { rosca: 'M2.5', passoG: '0,45', brocaG: '2,05', passoF: '—', brocaF: '—' },
    { rosca: 'M3', passoG: '0,50', brocaG: '2,50', passoF: '0,35', brocaF: '2,65' },
    { rosca: 'M4', passoG: '0,70', brocaG: '3,30', passoF: '0,50', brocaF: '3,50' },
    { rosca: 'M5', passoG: '0,80', brocaG: '4,20', passoF: '0,50', brocaF: '4,50' },
    { rosca: 'M6', passoG: '1,00', brocaG: '5,00', passoF: '0,75', brocaF: '5,25' },
    { rosca: 'M8', passoG: '1,25', brocaG: '6,80', passoF: '1,00', brocaF: '7,00' },
    { rosca: 'M10', passoG: '1,50', brocaG: '8,50', passoF: '1,25', brocaF: '8,80' },
    { rosca: 'M12', passoG: '1,75', brocaG: '10,20', passoF: '1,25', brocaF: '10,80' },
    { rosca: 'M14', passoG: '2,00', brocaG: '12,00', passoF: '1,50', brocaF: '12,50' },
    { rosca: 'M16', passoG: '2,00', brocaG: '14,00', passoF: '1,50', brocaF: '14,50' },
    { rosca: 'M18', passoG: '2,50', brocaG: '15,50', passoF: '1,50', brocaF: '16,50' },
    { rosca: 'M20', passoG: '2,50', brocaG: '17,50', passoF: '1,50', brocaF: '18,50' },
    { rosca: 'M22', passoG: '2,50', brocaG: '19,50', passoF: '1,50', brocaF: '20,50' },
    { rosca: 'M24', passoG: '3,00', brocaG: '21,00', passoF: '2,00', brocaF: '22,00' },
];

const FRACOES_POL = [
    { frac: '1/16"', dec: 0.0625 },
    { frac: '1/8"', dec: 0.125 },
    { frac: '3/16"', dec: 0.1875 },
    { frac: '1/4"', dec: 0.25 },
    { frac: '5/16"', dec: 0.3125 },
    { frac: '3/8"', dec: 0.375 },
    { frac: '7/16"', dec: 0.4375 },
    { frac: '1/2"', dec: 0.5 },
    { frac: '5/8"', dec: 0.625 },
    { frac: '3/4"', dec: 0.75 },
    { frac: '7/8"', dec: 0.875 },
    { frac: '1"', dec: 1.0 },
];

const FAIXAS_ISO = [
    { min: 0, max: 3, label: 'até 3', H7: [0, 10], g6: [-8, -2], f7: [-16, -6], k6: [0, 6], m6: [2, 8] },
    { min: 3, max: 6, label: '3 – 6', H7: [0, 12], g6: [-12, -4], f7: [-22, -10], k6: [1, 9], m6: [4, 12] },
    { min: 6, max: 10, label: '6 – 10', H7: [0, 15], g6: [-14, -5], f7: [-28, -13], k6: [1, 10], m6: [6, 15] },
    { min: 10, max: 18, label: '10 – 18', H7: [0, 18], g6: [-17, -6], f7: [-34, -16], k6: [1, 12], m6: [7, 18] },
    { min: 18, max: 30, label: '18 – 30', H7: [0, 21], g6: [-20, -7], f7: [-41, -20], k6: [2, 15], m6: [8, 21] },
    { min: 30, max: 50, label: '30 – 50', H7: [0, 25], g6: [-25, -9], f7: [-50, -25], k6: [2, 18], m6: [9, 25] },
    { min: 50, max: 80, label: '50 – 80', H7: [0, 30], g6: [-29, -10], f7: [-60, -30], k6: [2, 21], m6: [11, 30] },
    { min: 80, max: 120, label: '80 – 120', H7: [0, 35], g6: [-34, -12], f7: [-71, -36], k6: [3, 25], m6: [13, 35] },
];

const CLASSES_ISO = [
    { id: 'H7', label: 'H7', desc: 'Furo / Bucha padrão' },
    { id: 'g6', label: 'g6', desc: 'Pino deslizante' },
    { id: 'f7', label: 'f7', desc: 'Folga livre' },
    { id: 'k6', label: 'k6', desc: 'Transição justa' },
    { id: 'm6', label: 'm6', desc: 'Interferência leve' },
];

function parseNum(v) {
    const raw = String(v ?? '').trim().replace(',', '.');
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
}

function parsePolegada(raw) {
    const s = String(raw || '').trim().replace('"', '').replace(',', '.');
    if (!s) return null;
    const mix = s.match(/^(\d+)\s+(\d+)\s*\/\s*(\d+)$/);
    if (mix) {
        const den = Number(mix[3]);
        return den ? Number(mix[1]) + Number(mix[2]) / den : null;
    }
    const frac = s.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
    if (frac) {
        const den = Number(frac[2]);
        return den ? Number(frac[1]) / den : null;
    }
    return parseNum(s);
}

function fmtNum(n, casas = 3) {
    if (n == null || !Number.isFinite(n)) return '—';
    const fixed = Number(n.toFixed(casas));
    return String(fixed).replace('.', ',');
}

export const UTILITARIOS_ITENS = [
    { id: 'calc', label: 'Calculadora', desc: 'Conta rápida e ÷ 2 (Centro)' },
    { id: 'cnc', label: 'CNC', desc: 'Rotação (RPM) e avanço' },
    { id: 'edm', label: 'Eletrofio', desc: 'Tempo e custo WEDM' },
    { id: 'tabelas', label: 'Tabelas', desc: 'Roscas, pol ↔ mm e ISO' },
];

const MODAL_CONFIG = {
    calc: { title: 'Calculadora', maxWidth: 'max-w-md', noScroll: true },
    cnc: { title: 'Parâmetros CNC (RPM & Avanço)', maxWidth: 'max-w-lg', noScroll: true },
    edm: { title: 'Calculadora EDM', maxWidth: 'max-w-sm', noScroll: true },
    tabelas: { title: 'Tabelas de Ferramentaria', maxWidth: 'max-w-xl', noScroll: false },
};

export default function UtilitariosModal({ isOpen, onClose, initialTab = 'calc' }) {
    const aba = initialTab || 'calc';
    const cfg = MODAL_CONFIG[aba] || MODAL_CONFIG.calc;

    // --- Aba 1: Calculadora Rápida (com ÷2 e histórico) ---
    const [visor, setVisor] = useState('0');
    const [acumulador, setAcumulador] = useState(null);
    const [operador, setOperador] = useState(null);
    const [limparProximo, setLimparProximo] = useState(false);
    const [historicoCalc, setHistoricoCalc] = useState([]);

    // --- Aba 2: CNC (RPM & Avanço) ---
    const [diamFerr, setDiamFerr] = useState('10');
    const [vc, setVc] = useState('120');
    const [numFacas, setNumFacas] = useState('4');
    const [fz, setFz] = useState('0.05');
    const [presetAtivo, setPresetAtivo] = useState('1045');

    // --- Aba 4: Tabelas ---
    const [subTabela, setSubTabela] = useState('roscas');
    const [buscaRosca, setBuscaRosca] = useState('');
    const [polInput, setPolInput] = useState('3/8');
    const [mmInput, setMmInput] = useState('9,525');
    const [polInvertido, setPolInvertido] = useState(false);
    const [isoDiam, setIsoDiam] = useState('20');
    const [isoClasse, setIsoClasse] = useState('H7');

    // Cálculos CNC
    const cncCalc = useMemo(() => {
        const D = parseNum(diamFerr);
        const Vc = parseNum(vc);
        const Z = parseNum(numFacas);
        const fzVal = parseNum(fz);
        if (!D || D <= 0 || !Vc || Vc <= 0) return null;
        const rpm = Math.round((1000 * Vc) / (Math.PI * D));
        const fn = Z && Z > 0 && fzVal && fzVal > 0 ? Z * fzVal : null;
        const vf = fn ? Math.round(rpm * fn) : null;
        return { rpm, vf, fn };
    }, [diamFerr, vc, numFacas, fz]);

    // Calculadora rápida
    const executarOp = (a, b, op) => {
        if (op === '+') return a + b;
        if (op === '-') return a - b;
        if (op === '*') return a * b;
        if (op === '/') return b !== 0 ? a / b : 0;
        return b;
    };

    const simboloOp = (op) => (op === '*' ? '×' : op === '/' ? '÷' : op === '-' ? '−' : '+');

    const registrarHistorico = (expr, resStr) => {
        setHistoricoCalc((prev) => [{ expr, res: resStr }, ...prev].slice(0, 6));
    };

    const calcDigito = (d) => {
        if (limparProximo) {
            setVisor(d === '.' ? '0.' : d);
            setLimparProximo(false);
            return;
        }
        if (d === '.' && visor.includes('.')) return;
        setVisor((prev) => (prev === '0' && d !== '.' ? d : prev + d));
    };

    const calcOperador = (op) => {
        const atual = parseFloat(visor) || 0;
        if (acumulador != null && operador && !limparProximo) {
            const res = executarOp(acumulador, atual, operador);
            const resStr = String(Number(res.toFixed(4)));
            registrarHistorico(`${fmtNum(acumulador, 4)} ${simboloOp(operador)} ${fmtNum(atual, 4)}`, resStr);
            setVisor(resStr);
            setAcumulador(res);
        } else {
            setAcumulador(atual);
        }
        setOperador(op);
        setLimparProximo(true);
    };

    const calcIgual = () => {
        if (acumulador == null || !operador) return;
        const atual = parseFloat(visor) || 0;
        const res = executarOp(acumulador, atual, operador);
        const resStr = String(Number(res.toFixed(4)));
        registrarHistorico(`${fmtNum(acumulador, 4)} ${simboloOp(operador)} ${fmtNum(atual, 4)}`, resStr);
        setVisor(resStr);
        setAcumulador(null);
        setOperador(null);
        setLimparProximo(true);
    };

    const calcDividirPor2 = () => {
        const atual = parseFloat(visor) || 0;
        const res = atual / 2;
        const resStr = String(Number(res.toFixed(4)));
        registrarHistorico(`${fmtNum(atual, 4)} ÷ 2`, resStr);
        setVisor(resStr);
        setLimparProximo(true);
    };

    const calcLimpar = () => {
        setVisor('0');
        setAcumulador(null);
        setOperador(null);
        setLimparProximo(false);
    };

    const calcBackspace = () => {
        if (limparProximo) return;
        setVisor((prev) => (prev.length <= 1 ? '0' : prev.slice(0, -1)));
    };

    // Suporte a teclado quando estiver na aba Calculadora
    useEffect(() => {
        if (!isOpen || aba !== 'calc') return undefined;
        const onKey = (e) => {
            if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
            if (/^[0-9]$/.test(e.key)) { e.preventDefault(); calcDigito(e.key); }
            else if (e.key === '.' || e.key === ',') { e.preventDefault(); calcDigito('.'); }
            else if (['+', '-', '*', '/'].includes(e.key)) { e.preventDefault(); calcOperador(e.key); }
            else if (e.key === 'Enter' || e.key === '=') { e.preventDefault(); calcIgual(); }
            else if (e.key === 'Backspace') { e.preventDefault(); calcBackspace(); }
            else if (e.key === 'Delete') { e.preventDefault(); calcLimpar(); }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    });

    const roscasFiltradas = useMemo(() => {
        const q = buscaRosca.trim().toLowerCase();
        if (!q) return TABELA_ROSCAS;
        return TABELA_ROSCAS.filter(
            (r) => r.rosca.toLowerCase().includes(q)
                || r.brocaG.includes(q)
                || r.brocaF.includes(q)
                || r.passoG.includes(q),
        );
    }, [buscaRosca]);

    const isoResultado = useMemo(() => {
        const d = parseNum(isoDiam);
        if (!d || d <= 0 || d > 120) return null;
        const faixa = FAIXAS_ISO.find((f) => d > f.min && d <= f.max);
        if (!faixa) return null;
        const [infUm, supUm] = faixa[isoClasse] || [0, 0];
        return {
            faixa,
            infUm,
            supUm,
            minMm: d + infUm / 1000,
            maxMm: d + supUm / 1000,
        };
    }, [isoDiam, isoClasse]);

    const inputCls = 'w-full px-3 py-2 border border-[#262A33] bg-[#111318] rounded-[7px] text-[#E7E9ED] text-[13px] font-mono placeholder-[#565B68] focus:outline-none focus:border-[#D97D3D] transition-colors';
    const labelCls = 'block text-[10px] font-semibold uppercase tracking-wider text-[#7B808F] mb-1';

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={cfg.title}
            maxWidth={cfg.maxWidth}
            noScroll={cfg.noScroll}
        >
            <div>
                {/* CALCULADORA RÁPIDA (COM ÷2 E TECLADO) */}
                {aba === 'calc' && (
                    <div className="grid grid-cols-1 sm:grid-cols-5 gap-3.5">
                        <div className="sm:col-span-3 space-y-2.5">
                            <div className="rounded-[9px] border border-[#262A33] bg-[#111318] px-3.5 py-3 text-right">
                                <div className="text-[11px] font-mono text-[#7B808F] h-4">
                                    {acumulador != null && operador ? `${fmtNum(acumulador, 4)} ${simboloOp(operador)}` : ''}
                                </div>
                                <div className="text-3xl font-mono font-semibold text-[#E7E9ED] truncate mt-0.5">
                                    {visor.replace('.', ',')}
                                </div>
                            </div>

                            <div className="grid grid-cols-4 gap-1.5">
                                <button type="button" onClick={calcDividirPor2} className="col-span-2 py-2.5 rounded-[7px] bg-[#D97D3D] hover:bg-[#c46d32] text-[#111318] font-mono text-xs font-bold cursor-pointer transition-colors">
                                    ÷ 2 (Centro)
                                </button>
                                <button type="button" onClick={calcBackspace} className="py-2.5 rounded-[7px] border border-[#262A33] bg-[#111318] hover:bg-[#1F232B] text-[#9DA2AE] font-mono text-xs font-semibold cursor-pointer">
                                    ⌫
                                </button>
                                <button type="button" onClick={calcLimpar} className="py-2.5 rounded-[7px] border border-[#C85558]/40 bg-[rgba(200,85,88,0.1)] hover:bg-[rgba(200,85,88,0.2)] text-[#C85558] font-mono text-xs font-bold cursor-pointer">
                                    C
                                </button>

                                {['7', '8', '9'].map((n) => (
                                    <button key={n} type="button" onClick={() => calcDigito(n)} className="py-2.5 rounded-[7px] border border-[#262A33] bg-[#111318] hover:bg-[#1F232B] text-[#E7E9ED] font-mono text-sm font-semibold cursor-pointer">
                                        {n}
                                    </button>
                                ))}
                                <button type="button" onClick={() => calcOperador('/')} className="py-2.5 rounded-[7px] border border-[#333844] bg-[#1F232B] hover:border-[#D97D3D] text-[#D97D3D] font-mono text-sm font-bold cursor-pointer">
                                    ÷
                                </button>

                                {['4', '5', '6'].map((n) => (
                                    <button key={n} type="button" onClick={() => calcDigito(n)} className="py-2.5 rounded-[7px] border border-[#262A33] bg-[#111318] hover:bg-[#1F232B] text-[#E7E9ED] font-mono text-sm font-semibold cursor-pointer">
                                        {n}
                                    </button>
                                ))}
                                <button type="button" onClick={() => calcOperador('*')} className="py-2.5 rounded-[7px] border border-[#333844] bg-[#1F232B] hover:border-[#D97D3D] text-[#D97D3D] font-mono text-sm font-bold cursor-pointer">
                                    ×
                                </button>

                                {['1', '2', '3'].map((n) => (
                                    <button key={n} type="button" onClick={() => calcDigito(n)} className="py-2.5 rounded-[7px] border border-[#262A33] bg-[#111318] hover:bg-[#1F232B] text-[#E7E9ED] font-mono text-sm font-semibold cursor-pointer">
                                        {n}
                                    </button>
                                ))}
                                <button type="button" onClick={() => calcOperador('-')} className="py-2.5 rounded-[7px] border border-[#333844] bg-[#1F232B] hover:border-[#D97D3D] text-[#D97D3D] font-mono text-sm font-bold cursor-pointer">
                                    −
                                </button>

                                <button type="button" onClick={() => calcDigito('0')} className="py-2.5 rounded-[7px] border border-[#262A33] bg-[#111318] hover:bg-[#1F232B] text-[#E7E9ED] font-mono text-sm font-semibold cursor-pointer">
                                    0
                                </button>
                                <button type="button" onClick={() => calcDigito('.')} className="py-2.5 rounded-[7px] border border-[#262A33] bg-[#111318] hover:bg-[#1F232B] text-[#E7E9ED] font-mono text-sm font-semibold cursor-pointer">
                                    ,
                                </button>
                                <button type="button" onClick={calcIgual} className="py-2.5 rounded-[7px] bg-[#4A9D74] hover:bg-[#3f8a65] text-[#111318] font-mono text-sm font-bold cursor-pointer">
                                    =
                                </button>
                                <button type="button" onClick={() => calcOperador('+')} className="py-2.5 rounded-[7px] border border-[#333844] bg-[#1F232B] hover:border-[#D97D3D] text-[#D97D3D] font-mono text-sm font-bold cursor-pointer">
                                    +
                                </button>
                            </div>
                        </div>

                        {/* Histórico das últimas contas (no mobile só aparece quando há contas, mantendo a calculadora compacta) */}
                        <div className={`sm:col-span-2 rounded-[9px] border border-[#262A33] bg-[#111318] p-3 flex flex-col justify-between ${historicoCalc.length === 0 ? 'hidden sm:flex' : ''}`}>
                            <div>
                                <div className="flex items-center justify-between mb-2">
                                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[#7B808F]">
                                        Últimas contas
                                    </span>
                                    {historicoCalc.length > 0 && (
                                        <button type="button" onClick={() => setHistoricoCalc([])} className="text-[10.5px] text-[#565B68] hover:text-[#E7E9ED] cursor-pointer">
                                            Limpar
                                        </button>
                                    )}
                                </div>
                                {historicoCalc.length === 0 ? (
                                    <p className="text-[11px] text-[#565B68] py-8 text-center">
                                        Você também pode digitar direto no teclado numérico.
                                    </p>
                                ) : (
                                    <div className="space-y-1.5">
                                        {historicoCalc.map((item, idx) => (
                                            <button
                                                key={idx}
                                                type="button"
                                                onClick={() => { setVisor(item.res); setLimparProximo(false); }}
                                                className="w-full text-right px-2.5 py-1.5 rounded-[6px] border border-[#262A33] bg-[#181B22] hover:border-[#D97D3D]/50 cursor-pointer transition-colors"
                                                title="Clique para usar este resultado"
                                            >
                                                <div className="text-[10px] font-mono text-[#7B808F]">{item.expr}</div>
                                                <div className="text-xs font-mono font-bold text-[#E7E9ED]">= {item.res.replace('.', ',')}</div>
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                            <p className="text-[10px] text-[#565B68] mt-2">Clique em um resultado para reaproveitar.</p>
                        </div>
                    </div>
                )}

                {/* ABA 3: CNC — ROTAÇÃO (RPM) & AVANÇO (F) */}
                {aba === 'cnc' && (
                    <div className="space-y-3.5">
                        {/* Resultados em destaque no topo */}
                        <div className="grid grid-cols-3 gap-1.5 sm:gap-2.5">
                            <div className="min-w-0 rounded-[9px] border border-[#D97D3D]/40 bg-[#111318] p-2 sm:p-3">
                                <span className="text-[9.5px] sm:text-[10px] font-semibold uppercase tracking-wider text-[#7B808F] block truncate">Rotação (S)</span>
                                <span className="text-lg sm:text-2xl font-mono font-bold text-[#D97D3D] block truncate">
                                    {cncCalc ? cncCalc.rpm.toLocaleString('pt-BR') : '—'}
                                </span>
                                <span className="text-[10px] font-mono text-[#7B808F] block">RPM</span>
                            </div>

                            <div className="min-w-0 rounded-[9px] border border-[#4A9D74]/40 bg-[#111318] p-2 sm:p-3">
                                <span className="text-[9.5px] sm:text-[10px] font-semibold uppercase tracking-wider text-[#7B808F] block truncate">Avanço (F)</span>
                                <span className="text-lg sm:text-2xl font-mono font-bold text-[#4A9D74] block truncate">
                                    {cncCalc?.vf != null ? cncCalc.vf.toLocaleString('pt-BR') : '—'}
                                </span>
                                <span className="text-[10px] font-mono text-[#7B808F] block">mm/min</span>
                            </div>

                            <div className="min-w-0 rounded-[9px] border border-[#262A33] bg-[#111318] p-2 sm:p-3">
                                <span className="text-[9.5px] sm:text-[10px] font-semibold uppercase tracking-wider text-[#7B808F] block truncate">Avanço / volta</span>
                                <span className="text-lg sm:text-2xl font-mono font-bold text-[#E7E9ED] block truncate">
                                    {cncCalc?.fn != null ? fmtNum(cncCalc.fn, 3) : '—'}
                                </span>
                                <span className="text-[10px] font-mono text-[#7B808F] block">mm/rot</span>
                            </div>
                        </div>

                        {/* Presets de material — grade 2x3 mobile / 3x2 desktop */}
                        <div>
                            <span className={labelCls}>Atalho por material (fresa metal duro)</span>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                                {PRESETS_MATERIAIS.map((mat) => {
                                    const ativo = presetAtivo === mat.id;
                                    return (
                                        <button
                                            key={mat.id}
                                            type="button"
                                            onClick={() => {
                                                setPresetAtivo(mat.id);
                                                setVc(String(mat.vc));
                                                setFz(String(mat.fz));
                                            }}
                                            className={`px-2.5 py-1.5 rounded-[6px] text-xs font-medium border cursor-pointer transition-colors text-center ${
                                                ativo
                                                    ? 'border-[#D97D3D] bg-[#D97D3D] text-[#111318] font-semibold'
                                                    : 'border-[#262A33] bg-[#111318] text-[#9DA2AE] hover:text-[#E7E9ED]'
                                            }`}
                                        >
                                            {mat.label}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* 4 entradas alinhadas */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                            <div>
                                <label className={labelCls}>Ø Ferramenta (mm)</label>
                                <input type="text" inputMode="decimal" value={diamFerr} onChange={(e) => setDiamFerr(e.target.value)} className={inputCls} />
                            </div>
                            <div>
                                <label className={labelCls}>Vc (m/min)</label>
                                <input type="text" inputMode="decimal" value={vc} onChange={(e) => { setPresetAtivo(''); setVc(e.target.value); }} className={inputCls} />
                            </div>
                            <div>
                                <label className={labelCls}>Nº de cortes (Z)</label>
                                <input type="text" inputMode="numeric" value={numFacas} onChange={(e) => setNumFacas(e.target.value)} className={inputCls} />
                            </div>
                            <div>
                                <label className={labelCls}>fz (mm/dente)</label>
                                <input type="text" inputMode="decimal" value={fz} onChange={(e) => { setPresetAtivo(''); setFz(e.target.value); }} className={inputCls} />
                            </div>
                        </div>

                        <p className="text-[11px] text-[#565B68] font-mono">
                            n = (1000 × Vc) ÷ (π × D) · F = n × Z × fz
                        </p>
                    </div>
                )}

                {/* ABA 4: ELETROFIO (EDM) */}
                {aba === 'edm' && (
                    <CalculadoraTempoModal onClose={onClose} />
                )}

                {/* ABA 5: TABELAS */}
                {aba === 'tabelas' && (
                    <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="inline-flex items-center gap-1 p-1 bg-[#111318] border border-[#262A33] rounded-[8px]">
                                {[
                                    { id: 'roscas', label: 'Roscas' },
                                    { id: 'pol', label: 'mm ↔ Pol' },
                                    { id: 'iso', label: 'Ajustes ISO' },
                                ].map((st) => (
                                    <button
                                        key={st.id}
                                        type="button"
                                        onClick={() => setSubTabela(st.id)}
                                        className={`px-2.5 py-1 rounded-[6px] text-xs font-semibold cursor-pointer transition-colors ${
                                            subTabela === st.id
                                                ? 'bg-[#D97D3D] text-[#111318]'
                                                : 'text-[#7B808F] hover:text-[#E7E9ED]'
                                        }`}
                                    >
                                        {st.label}
                                    </button>
                                ))}
                            </div>

                            {subTabela === 'roscas' && (
                                <div className="relative w-full sm:w-44">
                                    <Search className="w-3.5 h-3.5 text-[#565B68] absolute left-2.5 top-1/2 -translate-y-1/2" />
                                    <input
                                        type="search"
                                        value={buscaRosca}
                                        onChange={(e) => setBuscaRosca(e.target.value)}
                                        placeholder="Ex: M8 ou 6,8..."
                                        className="w-full pl-8 pr-2.5 py-1.5 bg-[#111318] border border-[#262A33] rounded-[7px] text-xs text-[#E7E9ED] placeholder-[#565B68] focus:outline-none focus:border-[#D97D3D]"
                                    />
                                </div>
                            )}
                        </div>

                        {subTabela === 'roscas' && (
                            <div className="border border-[#262A33] rounded-[8px] bg-[#111318] overflow-x-auto max-h-[300px] overflow-y-auto">
                                <table className="w-full text-xs text-left">
                                    <thead className="text-[10px] uppercase tracking-wider text-[#6E7484] bg-[#1F232B] border-b border-[#262A33] sticky top-0">
                                        <tr>
                                            <th className="px-3 py-2 font-semibold">Rosca</th>
                                            <th className="px-3 py-2 font-semibold">Passo</th>
                                            <th className="px-3 py-2 font-semibold">Ø Broca</th>
                                            <th className="px-3 py-2 font-semibold">Fino</th>
                                            <th className="px-3 py-2 font-semibold">Ø Broca fino</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#262A33] font-mono">
                                        {roscasFiltradas.map((r) => (
                                            <tr key={r.rosca} className="hover:bg-[#181B22]">
                                                <td className="px-3 py-1.5 font-bold text-[#E7E9ED]">{r.rosca}</td>
                                                <td className="px-3 py-1.5 text-[#9DA2AE]">{r.passoG}</td>
                                                <td className="px-3 py-1.5 font-semibold text-[#D97D3D]">{r.brocaG} mm</td>
                                                <td className="px-3 py-1.5 text-[#7B808F]">{r.passoF}</td>
                                                <td className="px-3 py-1.5 text-[#4A9D74]">{r.brocaF !== '—' ? `${r.brocaF} mm` : '—'}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}

                        {subTabela === 'pol' && (() => {
                            const campoMm = (
                                <div>
                                    <label className={labelCls}>Milímetros (mm)</label>
                                    <input
                                        type="text"
                                        inputMode="decimal"
                                        value={mmInput}
                                        onChange={(e) => {
                                            const v = e.target.value;
                                            setMmInput(v);
                                            const m = parseNum(v);
                                            setPolInput(m != null ? fmtNum(m / 25.4, 4) : '');
                                        }}
                                        placeholder="Ex: 9,525"
                                        className={inputCls}
                                    />
                                </div>
                            );
                            const campoPol = (
                                <div>
                                    <label className={labelCls}>Polegada (fração ou decimal)</label>
                                    <input
                                        type="text"
                                        value={polInput}
                                        onChange={(e) => {
                                            const v = e.target.value;
                                            setPolInput(v);
                                            const p = parsePolegada(v);
                                            setMmInput(p != null ? fmtNum(p * 25.4, 3) : '');
                                        }}
                                        placeholder="Ex: 3/8 ou 0.5"
                                        className={inputCls}
                                    />
                                </div>
                            );
                            return (
                            <div className="space-y-3">
                                <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2.5 p-3 rounded-[8px] border border-[#262A33] bg-[#111318]">
                                    {polInvertido ? campoPol : campoMm}
                                    <button
                                        type="button"
                                        onClick={() => setPolInvertido((v) => !v)}
                                        className="mb-0.5 p-2 rounded-[7px] border border-[#262A33] bg-[#181B22] hover:border-[#D97D3D] text-[#7B808F] hover:text-[#D97D3D] text-sm font-mono leading-none cursor-pointer transition-colors"
                                        title="Inverter lados (mm ⇄ Polegada)"
                                    >
                                        ⇄
                                    </button>
                                    {polInvertido ? campoMm : campoPol}
                                </div>

                                <div>
                                    <span className={labelCls}>Frações comuns (clique para preencher)</span>
                                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                                        {FRACOES_POL.map((f) => (
                                            <button
                                                key={f.frac}
                                                type="button"
                                                onClick={() => {
                                                    setPolInput(f.frac.replace('"', ''));
                                                    setMmInput(fmtNum(f.dec * 25.4, 3));
                                                }}
                                                className="px-2.5 py-2 rounded-[7px] border border-[#262A33] bg-[#111318] hover:border-[#D97D3D] flex items-baseline justify-between gap-1 cursor-pointer transition-colors"
                                            >
                                                <span className="font-mono text-xs font-bold text-[#E7E9ED]">{f.frac}</span>
                                                <span className="font-mono text-[11px] font-semibold text-[#D97D3D]">{fmtNum(f.dec * 25.4, 2)} mm</span>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>
                            );
                        })()}

                        {subTabela === 'iso' && (
                            <div className="space-y-3">
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3 rounded-[8px] border border-[#262A33] bg-[#111318]">
                                    <div>
                                        <label className={labelCls}>Ø Nominal (mm)</label>
                                        <input type="text" inputMode="decimal" value={isoDiam} onChange={(e) => setIsoDiam(e.target.value)} className={inputCls} />
                                    </div>
                                    <div className="sm:col-span-2">
                                        <label className={labelCls}>Classe ISO (maiúscula = furo · minúscula = eixo)</label>
                                        <div className="grid grid-cols-5 gap-1.5">
                                            {CLASSES_ISO.map((c) => (
                                                <button
                                                    key={c.id}
                                                    type="button"
                                                    onClick={() => setIsoClasse(c.id)}
                                                    title={c.desc}
                                                    className={`py-1.5 rounded-[6px] text-xs font-mono font-semibold border cursor-pointer transition-colors text-center ${
                                                        isoClasse === c.id
                                                            ? 'border-[#D97D3D] bg-[#D97D3D] text-[#111318]'
                                                            : 'border-[#262A33] bg-[#181B22] text-[#9DA2AE] hover:text-[#E7E9ED]'
                                                    }`}
                                                >
                                                    {c.label}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                </div>

                                {isoResultado && (
                                    <div className="rounded-[8px] border border-[#4A9D74]/40 bg-[#111318] p-3 flex flex-wrap items-center justify-between gap-2">
                                        <div>
                                            <span className="text-[10px] uppercase tracking-wider text-[#7B808F] font-semibold block">
                                                Ø{isoDiam} {isoClasse} · {CLASSES_ISO.find((c) => c.id === isoClasse)?.desc}
                                            </span>
                                            <span className="text-base font-mono font-bold text-[#4A9D74]">
                                                {fmtNum(isoResultado.minMm, 3)} a {fmtNum(isoResultado.maxMm, 3)} mm
                                            </span>
                                        </div>
                                        <span className="font-mono text-xs px-2.5 py-1 rounded bg-[#181B22] border border-[#262A33] text-[#E7E9ED]">
                                            {isoResultado.infUm > 0 ? `+${isoResultado.infUm}` : isoResultado.infUm} / {isoResultado.supUm > 0 ? `+${isoResultado.supUm}` : isoResultado.supUm} µm
                                        </span>
                                    </div>
                                )}

                                <div className="border border-[#262A33] rounded-[8px] bg-[#111318] overflow-x-auto">
                                    <table className="w-full text-[11.5px] text-left font-mono tabular-nums">
                                        <thead className="text-[10.5px] text-[#6E7484] bg-[#1F232B] border-b border-[#262A33]">
                                            <tr>
                                                <th className="px-3 py-2 font-semibold uppercase tracking-wider">Faixa Ø (mm)</th>
                                                {CLASSES_ISO.map((c) => (
                                                    <th
                                                        key={c.id}
                                                        className={`px-2.5 py-2 font-semibold text-center ${
                                                            isoClasse === c.id ? 'text-[#D97D3D]' : ''
                                                        }`}
                                                    >
                                                        {c.label}
                                                    </th>
                                                ))}
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[#262A33]">
                                            {FAIXAS_ISO.map((f) => {
                                                const ativa = isoResultado?.faixa.label === f.label;
                                                const fmtPar = ([a, b]) => `${a > 0 ? `+${a}` : a} / ${b > 0 ? `+${b}` : b}`;
                                                return (
                                                    <tr key={f.label} className={ativa ? 'bg-[rgba(217,125,61,0.1)]' : 'hover:bg-[#181B22]'}>
                                                        <td className={`px-3 py-1.5 font-semibold whitespace-nowrap ${ativa ? 'text-[#D97D3D]' : 'text-[#E7E9ED]'}`}>
                                                            {f.label}
                                                        </td>
                                                        {CLASSES_ISO.map((c) => {
                                                            const colAtiva = isoClasse === c.id;
                                                            return (
                                                                <td
                                                                    key={c.id}
                                                                    className={`px-2.5 py-1.5 text-center whitespace-nowrap ${
                                                                        ativa && colAtiva
                                                                            ? 'font-bold text-[#4A9D74]'
                                                                            : colAtiva
                                                                                ? 'text-[#E7E9ED] bg-[#181B22]/60'
                                                                                : 'text-[#7B808F]'
                                                                    }`}
                                                                >
                                                                    {fmtPar(f[c.id])}
                                                                </td>
                                                            );
                                                        })}
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </Modal>
    );
}
