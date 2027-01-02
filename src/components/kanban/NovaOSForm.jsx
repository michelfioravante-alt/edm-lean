import React, { useState, useEffect, useCallback } from 'react';
import Button from '../common/Button';
import Modal from '../common/Modal';
import DuracaoInput from '../common/DuracaoInput';
import AppSelect from '../common/AppSelect';
import { useAppStore } from '../../store/useAppStore';
import { useAuthStore } from '../../store/useAuthStore';
import { listaEtapasRoteiro, defEtapa, ehEtapaMaquinaConvencional, labelSetor, geraCartaoEtapa, montarRoteiro, slugEtapaPersonalizada, agruparCarteira, progressoMolde } from '../../constants/osWorkflow';
import MoldeCombobox from '../common/MoldeCombobox';
import { nomesClienteAutocomplete } from '../../constants/roles';
import {
    Plus, Trash2, Flag, ArrowRight, X, Calculator, History, Loader2,
    Cpu, Zap, Wrench, Truck, ArrowLeft, ChevronLeft, ChevronRight, ImagePlus, Clock,
} from 'lucide-react';
import { compressImageFile } from '../../utils/folhaProcesso';
import CalculadoraTempoModal from '../common/CalculadoraTempoModal';
import FerramentasProgramaEditor from './FerramentasProgramaEditor';
import { estoqueFerramentasDoSetor, serializarChecklistFerramentas } from '../../utils/ferramentasChecklist';
import { formatarMoedaDigitacao, parseMoedaBr } from '../../utils/formatters';
import { osService } from '../../services/osService';
import { dadosFormularioRepetirPeca } from '../../utils/horasProducao';

const novaPeca = (etapaInicial = null) => ({
    nome: '',
    etapas: etapaInicial ? [etapaInicial] : [],
    quantidade: 1,
});

function parseDuracaoTexto(raw) {
    const s = String(raw || '').trim().toLowerCase().replace(/\s+/g, '');
    if (!s) return { h: 0, m: 0 };
    // Formato HH:MM (ex: 1:30, 02:15)
    const colon = s.match(/^(\d+):(\d{1,2})$/);
    if (colon) {
        const h = parseInt(colon[1], 10) || 0;
        const m = Math.min(59, parseInt(colon[2], 10) || 0);
        return { h, m };
    }
    // Formato XhYm ou Xh ou Ym (ex: 1h30, 2h, 45m, 1h30m)
    const hm = s.match(/^(?:(\d+)h)?(?:(\d+)(?:m|min)?)?$/);
    if (hm && (hm[1] !== undefined || hm[2] !== undefined)) {
        if (s.includes('h')) {
            return { h: parseInt(hm[1], 10) || 0, m: Math.min(59, parseInt(hm[2], 10) || 0) };
        }
        if (s.includes('m')) {
            const totalMin = parseInt(hm[2], 10) || 0;
            return { h: Math.floor(totalMin / 60), m: totalMin % 60 };
        }
    }
    // Número decimal ou inteiro em horas (ex: 1,5 ou 2.5 ou 2)
    const num = parseFloat(s.replace(',', '.'));
    if (!Number.isNaN(num) && num >= 0) {
        const h = Math.floor(num);
        const m = Math.round((num - h) * 60);
        return m >= 60 ? { h: h + 1, m: 0 } : { h, m };
    }
    return { h: 0, m: 0 };
}

function formatDuracaoTexto(h, m) {
    const hh = parseInt(h, 10) || 0;
    const mm = parseInt(m, 10) || 0;
    if (hh > 0 && mm > 0) return `${hh}h${String(mm).padStart(2, '0')}`;
    if (hh > 0) return `${hh}h`;
    if (mm > 0) return `${mm}m`;
    return '';
}

function CampoTempo({ label, value, onChange }) {
    const parsed = parseDuracaoTexto(value);
    return (
        <DuracaoInput
            label={label}
            horas={parsed.h}
            minutos={parsed.m}
            onChange={({ h, m }) => onChange(formatDuracaoTexto(h, m))}
        />
    );
}

const PROCESSOS_META = {
    CNC: {
        titulo: 'Centro CNC',
        subtitulo: 'Usinagem CNC · programação CAM e tempos',
        icon: Cpu,
        accent: 'text-[#5C9CE6] border-[#5C9CE6]/30 bg-[#5C9CE6]/10',
    },
    EDM_FIO: {
        titulo: 'Eletroerosão a Fio',
        subtitulo: 'Corte a fio (WEDM) · calculadora EDM integrada',
        icon: Zap,
        accent: 'text-[#D97D3D] border-[#D97D3D]/35 bg-[#D97D3D]/10',
    },
    CONVENCIONAL: {
        titulo: 'Máquinas Convencionais',
        subtitulo: 'Fresa, torno, retífica · direto para setup (sem CAM)',
        icon: Wrench,
        accent: 'text-[#4A9D74] border-[#4A9D74]/35 bg-[#4A9D74]/10',
    },
    EXTERNO: {
        titulo: 'Serviço Externo',
        subtitulo: 'T.T., retífica ou terceiro · controle de envio e retorno',
        icon: Truck,
        accent: 'text-[#C99A4A] border-[#C99A4A]/35 bg-[#C99A4A]/10',
    },
};

const PROCESSOS_PRINCIPAIS = ['CNC', 'EDM_FIO', 'CONVENCIONAL', 'EXTERNO'];

/**
 * variante:
 * - 'avulsa' — Nova O.S.: escolhe processo (CNC / Eletroerosão a Fio / Convencional / Externo) e abre modal compacto sem rolagem.
 * - 'molde'  — conjunto de peças da mesma ferramenta (aba Moldes).
 */
export default function NovaOSForm({
    isOpen,
    onClose,
    onCreated,
    initialFromHistorico,
    initialModo,
    variante,
    onIrParaMoldes,
    initialMolde,
    initialCliente,
}) {
    const clientes = useAppStore((s) => s.clientes);
    const moldes = useAppStore((s) => s.moldes);
    const kanban = useAppStore((s) => s.kanban);
    const config = useAppStore((s) => s.configuracoesGlobais);
    const activeSector = useAppStore((s) => s.activeSector);
    const addOrdemServico = useAppStore((s) => s.addOrdemServico);
    const addGrupoOrdensServico = useAppStore((s) => s.addGrupoOrdensServico);
    const garantirMolde = useAppStore((s) => s.garantirMolde);
    const garantirCliente = useAppStore((s) => s.garantirCliente);
    const notificarApp = useAppStore((s) => s.notificarApp);
    const etapasPersonalizadas = useAppStore((s) => s.configuracoesGlobais?.etapasPersonalizadas) || [];
    const maquinas = useAppStore((s) => s.maquinas) || [];
    const estoque = useAppStore((s) => s.estoque) || [];
    const salvarEtapasPersonalizadas = useAppStore((s) => s.salvarEtapasPersonalizadas);
    const role = useAuthStore((s) => s.role);
    const nomeEmpresa = useAuthStore((s) => s.nomeEmpresa);
    const isGestor = role === 'admin';

    const varianteEfetiva = variante || (initialModo === 'molde' ? 'molde' : 'avulsa');
    const setorPadrao = activeSector && activeSector !== 'TODOS' ? activeSector : 'CNC';

    const [isSubmitting, setIsSubmitting] = useState(false);
    const [modo, setModo] = useState(varianteEfetiva === 'molde' ? 'molde' : 'avulsa');
    const [processo, setProcesso] = useState(null);
    const [showRoteiroModal, setShowRoteiroModal] = useState(false);
    const [showCaminhoOpcional, setShowCaminhoOpcional] = useState(false);
    const [showMarcosInline, setShowMarcosInline] = useState(false);

    const [cliente, setCliente] = useState('');
    const [codigoPeca, setCodigoPeca] = useState('');
    const [codigoMolde, setCodigoMolde] = useState('');
    const [prazoEntrega, setPrazoEntrega] = useState('');
    const [valorOrcado, setValorOrcado] = useState('');
    const [setupCncTxt, setSetupCncTxt] = useState('');
    const [corteCncTxt, setCorteCncTxt] = useState('');
    const [setupEdmTxt, setSetupEdmTxt] = useState('');
    const [corteEdmTxt, setCorteEdmTxt] = useState('');
    const [setupConvTxt, setSetupConvTxt] = useState('');
    const [corteConvTxt, setCorteConvTxt] = useState('');
    const [quantidade, setQuantidade] = useState(1);
    const [isPrioridade, setIsPrioridade] = useState(false);
    const [pecas, setPecas] = useState([novaPeca()]);
    const [showEdmCalc, setShowEdmCalc] = useState(false);
    const [edmTempo, setEdmTempo] = useState(null);
    const [ferramentasCnc, setFerramentasCnc] = useState([]);
    const [observacoes, setObservacoes] = useState('');
    const [linkDesenho, setLinkDesenho] = useState('');
    const [folhaBlob, setFolhaBlob] = useState(null);
    const [folhaPreview, setFolhaPreview] = useState('');
    const [isDraggingImg, setIsDraggingImg] = useState(false);
    const [novaEtapaNome, setNovaEtapaNome] = useState('');
    const [editandoEtapaIdx, setEditandoEtapaIdx] = useState(null);
    const [editandoEtapaTexto, setEditandoEtapaTexto] = useState('');
    const [historicoOrigemId, setHistoricoOrigemId] = useState(null);
    const [historicoSugestao, setHistoricoSugestao] = useState(null);
    const [loadingHistoricoCodigo, setLoadingHistoricoCodigo] = useState(false);
    const nomesClientes = nomesClienteAutocomplete(clientes, nomeEmpresa);

    const opcoesMoldes = React.useMemo(() => {
        const mapa = new Map();
        const gruposAtivos = agruparCarteira(kanban, config || {}).filter((g) => g.isMolde);
        const porCodigo = new Map();
        gruposAtivos.forEach((g) => {
            const cod = String(g.head?.codigo_molde || '').trim().toUpperCase();
            if (cod) porCodigo.set(cod, g);
        });

        (moldes || []).forEach((m) => {
            const cod = String(m.codigo || '').trim().toUpperCase();
            if (!cod) return;
            const grp = porCodigo.get(cod);
            const prog = grp ? (grp.progresso || progressoMolde(grp.kanbans)) : { total: 0, pct: 0 };
            mapa.set(cod, {
                id: m.id,
                codigo: cod,
                cliente: m.cliente || grp?.cliente || '',
                prazo_entrega: m.prazo_entrega || grp?.prazo || '',
                totalKanbans: prog.total,
                pct: prog.pct,
            });
        });

        porCodigo.forEach((grp, cod) => {
            if (mapa.has(cod)) return;
            const prog = grp.progresso || progressoMolde(grp.kanbans);
            mapa.set(cod, {
                codigo: cod,
                cliente: grp.cliente || '',
                prazo_entrega: grp.prazo || '',
                totalKanbans: prog.total,
                pct: prog.pct,
            });
        });

        return Array.from(mapa.values()).sort((a, b) => a.codigo.localeCompare(b.codigo, 'pt-BR'));
    }, [moldes, kanban, config]);

    const selecionarProcesso = useCallback((proc) => {
        setProcesso(proc);
        setPecas((prev) => {
            const atual = prev[0] || novaPeca();
            const outras = (atual.etapas || []).filter(
                (e) => !PROCESSOS_PRINCIPAIS.includes(e) && !ehEtapaMaquinaConvencional(e),
            );
            return [{ ...atual, etapas: [proc, ...outras] }];
        });
    }, []);

    const aplicarTemposSetor = useCallback((setor, setupHm, corteHm) => {
        const sTxt = formatDuracaoTexto(setupHm.horas, setupHm.minutos);
        const cTxt = formatDuracaoTexto(corteHm.horas, corteHm.minutos);
        if (setor === 'EDM_FIO') {
            setSetupEdmTxt(sTxt); setCorteEdmTxt(cTxt);
            setEdmTempo(null);
        } else if (setor === 'CONVENCIONAL') {
            setSetupConvTxt(sTxt); setCorteConvTxt(cTxt);
        } else if (setor === 'CNC') {
            setSetupCncTxt(sTxt); setCorteCncTxt(cTxt);
        }
    }, []);

    const preencherComHistorico = useCallback((os) => {
        if (!os) return;
        const dados = dadosFormularioRepetirPeca(os, config || {});
        const setorInicial = dados.setor || setorPadrao || 'CNC';
        setModo('avulsa');
        setProcesso(setorInicial);
        setHistoricoOrigemId(dados.origemId);
        setCliente(dados.cliente);
        setCodigoPeca(dados.codigoPeca);
        setCodigoMolde('');
        setLinkDesenho(dados.linkDesenho);
        setQuantidade(dados.quantidade);
        setObservacoes(dados.observacoes);
        if (dados.valorOrcado != null && dados.valorOrcado !== '') {
            setValorOrcado(formatarMoedaDigitacao(String(Math.round(Number(dados.valorOrcado) * 100))));
        }
        const etapasHist = dados.etapas.length ? dados.etapas : [setorInicial];
        setPecas([{
            nome: dados.componente,
            etapas: etapasHist,
            quantidade: dados.quantidade,
        }]);
        aplicarTemposSetor(setorInicial, dados.setupHm, dados.corteHm);
        setHistoricoSugestao(null);
    }, [aplicarTemposSetor, config, setorPadrao]);

    useEffect(() => {
        if (!isOpen || !initialFromHistorico) return;
        preencherComHistorico(initialFromHistorico);
    }, [isOpen, initialFromHistorico, preencherComHistorico]);

    useEffect(() => {
        if (!isOpen) return;
        const nextModo = varianteEfetiva === 'molde' ? 'molde' : 'avulsa';
        setModo(nextModo);
        if (initialMolde) setCodigoMolde(String(initialMolde).trim().toUpperCase());
        if (initialCliente) setCliente(String(initialCliente).trim());
        if (nextModo === 'avulsa' && !initialFromHistorico) {
            const procInicial = setorPadrao || 'CNC';
            setProcesso(procInicial);
            setPecas([novaPeca(procInicial)]);
            setShowRoteiroModal(false);
            setShowCaminhoOpcional(false);
            setShowMarcosInline(false);
            setFerramentasCnc([]);
        }
    }, [isOpen, varianteEfetiva, initialFromHistorico, initialMolde, initialCliente, setorPadrao]);

    const processarImagemAnexo = useCallback(async (file) => {
        if (!file || !String(file.type || '').startsWith('image/')) return;
        try {
            const blob = await compressImageFile(file);
            setFolhaPreview((prev) => {
                if (prev) URL.revokeObjectURL(prev);
                return URL.createObjectURL(blob);
            });
            setFolhaBlob(blob);
        } catch (err) {
            notificarApp(err?.message || 'Não foi possível ler a imagem.');
        }
    }, [notificarApp]);

    // Ctrl+V em qualquer lugar do modal cola o print direto da área de transferência
    useEffect(() => {
        if (!isOpen || showEdmCalc || showRoteiroModal) return undefined;
        if (modo === 'avulsa' && !processo) return undefined;

        const handlePaste = (e) => {
            const items = Array.from(e.clipboardData?.items || []);
            const imgItem = items.find((it) => it.type && it.type.startsWith('image/'));
            const file = imgItem?.getAsFile?.()
                || Array.from(e.clipboardData?.files || []).find((f) => f.type?.startsWith('image/'));
            if (!file) return;
            e.preventDefault();
            processarImagemAnexo(file);
        };

        window.addEventListener('paste', handlePaste);
        return () => window.removeEventListener('paste', handlePaste);
    }, [isOpen, modo, processo, showEdmCalc, showRoteiroModal, processarImagemAnexo]);

    useEffect(() => {
        if (!isOpen || modo !== 'avulsa' || !processo) {
            setHistoricoSugestao(null);
            return undefined;
        }
        const cod = codigoPeca.trim();
        if (cod.length < 3) {
            setHistoricoSugestao(null);
            return undefined;
        }
        const timer = window.setTimeout(() => {
            setLoadingHistoricoCodigo(true);
            osService.searchHistorico({ codigoPeca: cod, limit: 8 })
                .then((rows) => {
                    const norm = (r) => String(r.codigo_peca || r.codigoPeca || '').trim().toLowerCase();
                    const alvo = cod.toLowerCase();
                    const matches = rows.filter((r) => norm(r) === alvo || norm(r).includes(alvo));
                    if (!matches.length) {
                        setHistoricoSugestao(null);
                        return;
                    }
                    const concluida = (r) => r.status === 'Concluído';
                    const pick = matches.find(concluida) || matches[0];
                    setHistoricoSugestao({
                        os: pick,
                        execucoes: matches.length,
                        dados: dadosFormularioRepetirPeca(pick, config || {}),
                    });
                })
                .catch(() => setHistoricoSugestao(null))
                .finally(() => setLoadingHistoricoCodigo(false));
        }, 450);
        return () => window.clearTimeout(timer);
    }, [codigoPeca, isOpen, modo, processo, config]);

    if (!isOpen) return null;

    const reset = () => {
        setModo('avulsa');
        setProcesso(null);
        setShowRoteiroModal(false);
        setCliente('');
        setCodigoPeca('');
        setCodigoMolde('');
        setPrazoEntrega('');
        setValorOrcado('');
        setSetupCncTxt(''); setCorteCncTxt('');
        setSetupEdmTxt(''); setCorteEdmTxt('');
        setSetupConvTxt(''); setCorteConvTxt('');
        setShowCaminhoOpcional(false);
        setShowMarcosInline(false);
        setQuantidade(1);
        setIsPrioridade(false);
        setPecas([novaPeca()]);
        setShowEdmCalc(false);
        setEdmTempo(null);
        setObservacoes('');
        setLinkDesenho('');
        setFolhaBlob(null);
        setHistoricoOrigemId(null);
        setHistoricoSugestao(null);
        setLoadingHistoricoCodigo(false);
        setFolhaPreview((prev) => {
            if (prev) URL.revokeObjectURL(prev);
            return '';
        });
    };

    const handleClose = () => {
        reset();
        onClose();
    };

    const addEtapa = (idx, setor) => {
        setPecas((p) => p.map((row, i) => (
            i === idx ? { ...row, etapas: [...row.etapas, setor] } : row
        )));
    };

    const catalogoEtapas = listaEtapasRoteiro(etapasPersonalizadas, maquinas);

    const removeEtapa = (idx, ei) => {
        setPecas((p) => p.map((row, i) => {
            if (i !== idx) return row;
            const etapas = row.etapas.filter((_, j) => j !== ei);
            return { ...row, etapas };
        }));
        setEditandoEtapaIdx(null);
    };

    const criarEtapaPersonalizada = async (idx) => {
        const nome = novaEtapaNome.trim();
        if (!nome) return;
        const existente = catalogoEtapas.find((t) => t.label.toLowerCase() === nome.toLowerCase());
        if (existente) {
            addEtapa(idx, existente.id);
            setNovaEtapaNome('');
            return;
        }
        let id = slugEtapaPersonalizada(nome);
        if (catalogoEtapas.some((t) => t.id === id)) id = `${id}_${Date.now().toString(36).slice(-4)}`;
        const nova = { id, label: nome, kind: 'marco', geraCartao: false };
        await salvarEtapasPersonalizadas([...(etapasPersonalizadas || []), nova]);
        addEtapa(idx, id);
        setNovaEtapaNome('');
    };

    const salvarNomeEtapaChip = async (pecaIdx, ei) => {
        const peca = pecas[pecaIdx];
        const setor = peca?.etapas?.[ei];
        const nome = editandoEtapaTexto.trim();
        setEditandoEtapaIdx(null);
        if (!setor || !nome) return;
        if (!String(setor).startsWith('PX_')) return;
        const next = (etapasPersonalizadas || []).map((e) => (e.id === setor ? { ...e, label: nome } : e));
        if (!next.some((e) => e.id === setor)) next.push({ id: setor, label: nome, kind: 'marco', geraCartao: false });
        await salvarEtapasPersonalizadas(next);
    };

    const temposDoSetor = (setor) => {
        if (setor === 'EDM_FIO') {
            const s = parseDuracaoTexto(setupEdmTxt);
            const c = edmTempo ? { h: edmTempo.horas, m: edmTempo.minutos } : parseDuracaoTexto(corteEdmTxt);
            return {
                tempoEstimadoSetupHoras: s.h,
                tempoEstimadoSetupMinutos: s.m,
                tempoEstimadoCorteHoras: c.h,
                tempoEstimadoCorteMinutos: c.m,
            };
        }
        if (setor === 'CONVENCIONAL') {
            const s = parseDuracaoTexto(setupConvTxt);
            const c = parseDuracaoTexto(corteConvTxt);
            return {
                tempoEstimadoSetupHoras: s.h,
                tempoEstimadoSetupMinutos: s.m,
                tempoEstimadoCorteHoras: c.h,
                tempoEstimadoCorteMinutos: c.m,
            };
        }
        if (setor === 'CNC') {
            const s = parseDuracaoTexto(setupCncTxt);
            const c = parseDuracaoTexto(corteCncTxt);
            const checklist = serializarChecklistFerramentas(
                (ferramentasCnc || []).filter((r) => r.estoqueItemId || r.estoque_item_id || r.nome),
            );
            return {
                tempoEstimadoSetupHoras: s.h,
                tempoEstimadoSetupMinutos: s.m,
                tempoEstimadoCorteHoras: c.h,
                tempoEstimadoCorteMinutos: c.m,
                ...(checklist.length > 0 ? { checklist_ferramentas: checklist } : {}),
            };
        }
        return {};
    };

    const flattenKanbans = () => {
        const setorEscolhido = processo || setorPadrao;
        if (!isGestor) {
            return [{
                componente: '',
                setor: setorEscolhido,
                codigoPeca: (codigoPeca || 'S/N').toUpperCase(),
                quantidade: parseInt(quantidade, 10) || 1,
                roteiro: montarRoteiro([setorEscolhido], etapasPersonalizadas),
                ...temposDoSetor(setorEscolhido),
            }];
        }
        const lista = modo === 'molde'
            ? pecas
            : [pecas[0]?.etapas?.length ? pecas[0] : novaPeca(setorEscolhido)];
        const linhas = [];
        lista.forEach((peca, pi) => {
            const qtd = parseInt(modo === 'molde' ? peca.quantidade : quantidade, 10) || 1;
            const nome = (peca.nome || codigoPeca || codigoMolde || `P${pi + 1}`).trim();
            const roteiro = montarRoteiro(peca.etapas || [], etapasPersonalizadas, maquinas);
            const etapasCard = (peca.etapas || []).filter((s) => geraCartaoEtapa(s, etapasPersonalizadas, maquinas));
            etapasCard.forEach((etapaId) => {
                const def = defEtapa(etapaId, etapasPersonalizadas, maquinas);
                const setorReal = def.setorKanban || def.id;
                const sufixo = (etapasCard.length > 1) ? ` · ${def.label}` : '';
                linhas.push({
                    componente: peca.nome?.trim() || '',
                    setor: setorReal,
                    maquina_nome: def.maquinaNome || null,
                    quantidade: qtd,
                    codigoPeca: modo === 'molde'
                        ? `${codigoMolde || 'MOLDE'}-${nome}${sufixo}`
                        : `${(codigoPeca || nome).toUpperCase()}${etapasCard.length > 1 ? sufixo : ''}`,
                    roteiro,
                    ...temposDoSetor(setorReal),
                });
            });
        });
        return linhas;
    };

    const cabecalho = () => ({
        cliente: cliente.trim(),
        codigoPeca: codigoPeca.trim() || codigoMolde.trim() || 'S/N',
        codigoMolde: codigoMolde.trim().toUpperCase(),
        prazoEntrega,
        valorOrcado: valorOrcado === '' ? null : parseMoedaBr(valorOrcado),
        quantidade: parseInt(quantidade, 10) || 1,
        status: 'A fazer',
        programado: false,
        em_fila: modo === 'molde',
        emFila: modo === 'molde',
        isPrioridade,
        is_prioridade: isPrioridade,
        observacoes: observacoes.trim(),
        linkDesenho: linkDesenho.trim(),
        folhaBlob,
        parent_id: historicoOrigemId || null,
    });

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (isSubmitting || !cliente.trim()) return;
        setIsSubmitting(true);
        try {
            const linhas = flattenKanbans().filter((k) => k.setor);
            if (linhas.length === 0) {
                notificarApp('Inclua pelo menos CNC, eletrofio, convencional ou serviço externo.', 'aviso');
                setIsSubmitting(false);
                return;
            }
            if (cliente.trim()) {
                await garantirCliente(cliente.trim());
            }
            if (codigoMolde.trim()) {
                await garantirMolde({
                    codigo: codigoMolde.trim().toUpperCase(),
                    cliente: cliente.trim(),
                    prazoEntrega,
                });
            }
            const precisaGrupo = linhas.length > 1;
            let criados = [];
            if (precisaGrupo) {
                criados = await addGrupoOrdensServico(cabecalho(), linhas);
            } else {
                const cab = cabecalho();
                const setorUnico = linhas[0].setor;
                const one = await addOrdemServico({
                    ...cab,
                    setor: setorUnico,
                    maquina_nome: linhas[0].maquina_nome || null,
                    componenteMolde: linhas[0].componente,
                    quantidade: linhas[0].quantidade || cab.quantidade,
                    tempoEstimadoCorteHoras: linhas[0].tempoEstimadoCorteHoras,
                    tempoEstimadoCorteMinutos: linhas[0].tempoEstimadoCorteMinutos,
                    tempoEstimadoSetupHoras: linhas[0].tempoEstimadoSetupHoras,
                    tempoEstimadoSetupMinutos: linhas[0].tempoEstimadoSetupMinutos,
                    checklist_ferramentas: linhas[0].checklist_ferramentas || [],
                    programado: setorUnico === 'EXTERNO' || setorUnico === 'CONVENCIONAL',
                    em_fila: cab.em_fila,
                    roteiro_ordem: 1,
                    roteiro: linhas[0].roteiro || montarRoteiro([setorUnico], etapasPersonalizadas, maquinas),
                }, { optimistic: false });
                criados = one ? [one] : [];
            }
            handleClose();
            if (criados?.length) onCreated?.(criados);
        } catch (err) {
            notificarApp(err?.message || 'Falha ao criar O.S.');
        }
        setIsSubmitting(false);
    };

    const etapasAtivas = modo === 'molde'
        ? pecas.flatMap((p) => p?.etapas || [])
        : (isGestor && pecas[0]?.etapas?.length ? pecas[0].etapas : (processo ? [processo] : []));

    const temCnc = etapasAtivas.includes('CNC');
    const temEdm = etapasAtivas.includes('EDM_FIO');
    const temConv = etapasAtivas.some((e) => e === 'CONVENCIONAL' || ehEtapaMaquinaConvencional(e));

    const inputCls = 'w-full px-2.5 py-2 border border-[#262A33] bg-[#111318] rounded-[7px] text-[#E7E9ED] text-[13px] placeholder-[#565B68] focus:outline-none focus:border-[#D97D3D]';
    const labelCls = 'block text-[10px] font-semibold text-[#565B68] uppercase tracking-wider mb-1';

    const renderRoteiroPeca = (peca, idx, { showNome }) => (
        <div key={idx} className="border border-[#262A33] rounded-[8px] p-3 bg-[#111318] space-y-2">
            {showNome && (
                <div className="flex gap-2 items-center">
                    <input
                        value={peca.nome}
                        onChange={(e) => setPecas((p) => p.map((row, i) => i === idx ? { ...row, nome: e.target.value } : row))}
                        placeholder="Nome da peça (cavidade, macho…)"
                        className={`${inputCls} flex-1`}
                    />
                    <div className="w-[80px] shrink-0">
                        <input
                            type="number"
                            min="1"
                            value={peca.quantidade || 1}
                            onChange={(e) => setPecas((p) => p.map((row, i) => i === idx ? { ...row, quantidade: e.target.value } : row))}
                            className={inputCls}
                            title="Qtd. iguais deste tipo"
                        />
                    </div>
                    {pecas.length > 1 && (
                        <button type="button" onClick={() => setPecas((p) => p.filter((_, i) => i !== idx))} className="p-2 text-[#565B68] hover:text-[#C85558] cursor-pointer">
                            <Trash2 className="w-4 h-4" />
                        </button>
                    )}
                </div>
            )}
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#565B68]">Caminho nesta peça</p>
            <div className="flex flex-wrap items-center gap-1.5 min-h-[28px]">
                {peca.etapas.length === 0 && (
                    <span className="text-[11px] text-[#565B68]">Nenhuma etapa — escolha o setor na ordem do processo.</span>
                )}
                {peca.etapas.map((setor, ei) => (
                    <React.Fragment key={`${setor}-${ei}`}>
                        {ei > 0 && <ArrowRight className="w-3.5 h-3.5 text-[#565B68] shrink-0" />}
                        <span className={`inline-flex items-center gap-1 pl-2 pr-1 py-1 rounded-[6px] border text-[11px] font-semibold ${
                            geraCartaoEtapa(setor, etapasPersonalizadas, maquinas)
                                ? 'border-[#D97D3D]/40 bg-[rgba(217,125,61,0.1)] text-[#D97D3D]'
                                : 'border-[#C99A4A]/40 bg-[rgba(201,154,74,0.08)] text-[#C99A4A]'
                        }`}>
                            {editandoEtapaIdx === `${idx}-${ei}` && String(setor).startsWith('PX_') ? (
                                <input
                                    autoFocus
                                    value={editandoEtapaTexto}
                                    onChange={(e) => setEditandoEtapaTexto(e.target.value)}
                                    onBlur={() => salvarNomeEtapaChip(idx, ei)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') { e.preventDefault(); salvarNomeEtapaChip(idx, ei); }
                                        if (e.key === 'Escape') setEditandoEtapaIdx(null);
                                    }}
                                    className="w-[110px] bg-transparent border-0 text-[11px] font-semibold text-[#C99A4A] focus:outline-none"
                                />
                            ) : (
                                <button
                                    type="button"
                                    className="cursor-pointer text-left"
                                    title={String(setor).startsWith('PX_') ? 'Clique para renomear' : undefined}
                                    onClick={() => {
                                        if (!String(setor).startsWith('PX_')) return;
                                        setEditandoEtapaIdx(`${idx}-${ei}`);
                                        setEditandoEtapaTexto(labelSetor(setor, etapasPersonalizadas, maquinas));
                                    }}
                                >
                                    {ei + 1}. {labelSetor(setor, etapasPersonalizadas, maquinas)}{!geraCartaoEtapa(setor, etapasPersonalizadas, maquinas) ? ' · marco' : ''}
                                </button>
                            )}
                            <button type="button" onClick={() => removeEtapa(idx, ei)} className="p-0.5 text-[#7B808F] hover:text-[#C85558] cursor-pointer">
                                <X className="w-3 h-3" />
                            </button>
                        </span>
                    </React.Fragment>
                ))}
            </div>
            <div>
                <p className="text-[10px] text-[#565B68] mb-1.5">{peca.etapas.length === 0 ? 'Adicionar etapa' : 'Próxima etapa'}</p>
                <div className="flex flex-wrap gap-1.5">
                    {catalogoEtapas.map((t) => (
                        <button
                            key={t.id}
                            type="button"
                            onClick={() => addEtapa(idx, t.id)}
                            className="px-2 py-1 rounded-[6px] border border-[#262A33] text-[10px] font-semibold text-[#7B808F] hover:border-[#D97D3D] hover:text-[#D97D3D] cursor-pointer"
                        >
                            + {t.label}{t.geraCartao === false ? ' (marco)' : ''}
                        </button>
                    ))}
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5 items-center">
                    <input
                        placeholder="Nova etapa, ex.: Corte a laser"
                        value={novaEtapaNome}
                        onChange={(e) => setNovaEtapaNome(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); criarEtapaPersonalizada(idx); } }}
                        className={`${inputCls} flex-1 min-w-[160px] py-1.5 text-[12px]`}
                    />
                    <button
                        type="button"
                        onClick={() => criarEtapaPersonalizada(idx)}
                        className="px-2.5 py-1.5 rounded-[6px] border border-[#D97D3D]/40 text-[10px] font-semibold text-[#D97D3D] cursor-pointer hover:bg-[rgba(217,125,61,0.1)]"
                    >
                        Criar e adicionar
                    </button>
                </div>
            </div>
        </div>
    );

    const moverEtapa = (pecaIdx, ei, delta) => {
        setPecas((prev) => prev.map((row, i) => {
            if (i !== pecaIdx) return row;
            const target = ei + delta;
            if (target < 0 || target >= row.etapas.length) return row;
            const next = [...row.etapas];
            const [moved] = next.splice(ei, 1);
            next.splice(target, 0, moved);
            return { ...row, etapas: next };
        }));
    };

    const estiloChipEtapa = (etapaId) => {
        if (etapaId === 'CNC') return { icon: Cpu, cls: 'border-[#5C9CE6]/55 bg-[#5C9CE6]/14 text-[#7BB5F5]' };
        if (etapaId === 'EDM_FIO') return { icon: Zap, cls: 'border-[#D97D3D]/60 bg-[#D97D3D]/15 text-[#E8955A]' };
        if (etapaId === 'CONVENCIONAL' || ehEtapaMaquinaConvencional(etapaId)) {
            return { icon: Wrench, cls: 'border-[#4A9D74]/55 bg-[#4A9D74]/14 text-[#64BA8F]' };
        }
        if (etapaId === 'EXTERNO') return { icon: Truck, cls: 'border-[#C99A4A]/55 bg-[#C99A4A]/14 text-[#DFB262]' };
        return { icon: null, cls: 'border-[#333844] bg-[#1F232B] text-[#9DA2AE]' };
    };

    const etapasKanbanCatalogo = catalogoEtapas.filter((t) => t.geraCartao !== false);
    const marcosCatalogo = catalogoEtapas.filter((t) => t.geraCartao === false);

    const adicionarOuSelecionarEtapa = (etapaId) => {
        if (!isGestor) {
            selecionarProcesso(etapaId);
            return;
        }
        setPecas((prev) => {
            const atual = prev[0] || novaPeca();
            const novas = [...(atual.etapas || []), etapaId];
            const primeiro = novas.find((e) => PROCESSOS_PRINCIPAIS.includes(e))
                || (novas.some(ehEtapaMaquinaConvencional) ? 'CONVENCIONAL' : null);
            setProcesso(primeiro || 'CNC');
            return [{ ...atual, etapas: novas }];
        });
    };

    const modalTitle = modo === 'molde'
        ? 'Novo molde'
        : codigoMolde.trim()
            ? `Nova O.S. · ${codigoMolde.trim().toUpperCase()}`
            : 'Nova O.S.';

    const etapasPeca0 = pecas[0]?.etapas || [];

    const pillsProcessoNonGestor = [
        { id: 'CNC', label: 'CNC', icon: Cpu, ativoCls: 'border-[#5C9CE6]/70 bg-[#5C9CE6]/18 text-[#7BB5F5]' },
        { id: 'EDM_FIO', label: 'Eletrofio', icon: Zap, ativoCls: 'border-[#D97D3D]/70 bg-[#D97D3D]/18 text-[#E8955A]' },
        { id: 'CONVENCIONAL', label: 'Máquinas Convencionais', icon: Wrench, ativoCls: 'border-[#4A9D74]/70 bg-[#4A9D74]/18 text-[#64BA8F]' },
    ];

    return (
        <>
        <Modal
            isOpen={isOpen}
            onClose={handleClose}
            title={modalTitle}
            maxWidth={modo === 'molde' ? 'max-w-2xl' : 'max-w-3xl'}
            noScroll={modo === 'avulsa'}
        >
            {modo === 'molde' ? (
            /* FORMULÁRIO DE MOLDE (aba Moldes) */
            <form onSubmit={handleSubmit} className="space-y-3.5">
                <div className="rounded-[8px] border border-[#D97D3D]/25 bg-[rgba(217,125,61,0.08)] px-3 py-2">
                    <p className="text-[12px] text-[#E7E9ED] leading-relaxed">
                        <strong className="text-[#D97D3D]">Molde</strong> = peças da mesma ferramenta. Cada peça vira um cartão na fila até você liberar.
                    </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                        <label className={labelCls}>Cliente *</label>
                        <input list="os-clientes-nomes" value={cliente} onChange={(e) => setCliente(e.target.value)} required placeholder="Nome do cliente" className={inputCls} />
                        <datalist id="os-clientes-nomes">
                            {nomesClientes.map((nome) => <option key={nome} value={nome} />)}
                        </datalist>
                    </div>
                    <div>
                        <label className={labelCls}>Código do molde *</label>
                        <input value={codigoMolde} onChange={(e) => setCodigoMolde(e.target.value)} placeholder="Ex: KINNER" className={inputCls} required />
                    </div>
                    <div>
                        <label className={labelCls}>Prazo do molde</label>
                        <input type="date" value={prazoEntrega} onChange={(e) => setPrazoEntrega(e.target.value)} className={inputCls} />
                    </div>
                    <div>
                        <label className={labelCls}>Valor orçado (R$)</label>
                        <input type="text" inputMode="numeric" value={valorOrcado} onChange={(e) => setValorOrcado(formatarMoedaDigitacao(e.target.value))} placeholder="12.500,00" className={inputCls} />
                    </div>
                </div>

                <div className="space-y-2">
                    <div className="flex items-center justify-between">
                        <label className={labelCls}>Peças do molde e o caminho de cada uma</label>
                        <button type="button" onClick={() => setPecas((p) => [...p, novaPeca()])} className="text-[11px] font-semibold text-[#D97D3D] flex items-center gap-1 cursor-pointer">
                            <Plus className="w-3.5 h-3.5" /> Peça
                        </button>
                    </div>
                    {pecas.map((peca, idx) => renderRoteiroPeca(peca, idx, { showNome: true }))}
                </div>

                <div>
                    <label className={labelCls}>Observações</label>
                    <textarea value={observacoes} onChange={(e) => setObservacoes(e.target.value)} rows={2} placeholder="Observações gerais do molde…" className={`${inputCls} resize-none`} />
                </div>

                <div className="flex gap-3 pt-2 border-t border-[#262A33]">
                    <Button type="button" variant="outline" className="flex-1" onClick={handleClose}>Cancelar</Button>
                    <Button type="submit" variant="primary" className="flex-[2]" disabled={isSubmitting}>
                        {isSubmitting ? 'Criando...' : 'Criar Molde'}
                    </Button>
                </div>
            </form>
            ) : (
            /* FORMULÁRIO ÚNICO EM 2 COLUNAS — DADOS PRIMEIRO, CAMINHO OPCIONAL EMBAIXO */
            <form onSubmit={handleSubmit} className="space-y-3.5">
                {/* Grid 2 colunas: Dados da O.S. + Setor inicial + Tempos à esquerda | Desenho, Obs, Print à direita */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                    {/* COLUNA ESQUERDA: Dados principais + Setor inicial + Tempos */}
                    <div className="space-y-3">
                        {/* Destino no Kanban (largura total da coluna para caber nomes longos de máquinas) */}
                        <div>
                            <label className="block text-[10px] font-semibold text-[#D97D3D] uppercase tracking-wider mb-1">
                                Quadro Kanban *
                            </label>
                            <AppSelect
                                value={processo || 'CNC'}
                                onChange={(e) => selecionarProcesso(e.target.value)}
                                sheetTitle="Quadro Kanban (destino)"
                                className="w-full px-2.5 py-2 border border-[#D97D3D]/50 bg-[#181B22] rounded-[7px] text-[#E7E9ED] text-[13px] font-semibold focus:outline-none focus:border-[#D97D3D]"
                            >
                                {etapasKanbanCatalogo
                                    .filter((t) => isGestor || t.id !== 'EXTERNO')
                                    .map((t) => (
                                        <option key={t.id} value={t.id}>
                                            {t.id === 'CNC'
                                                ? 'Centro CNC'
                                                : t.id === 'EDM_FIO'
                                                    ? 'Eletroerosão a Fio'
                                                    : t.id === 'EXTERNO'
                                                        ? 'Serviço externo'
                                                        : t.convencionalMaquina
                                                            ? `${t.label} (Conv.)`
                                                            : t.label}
                                        </option>
                                    ))}
                            </AppSelect>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                            <div>
                                <label className={labelCls}>Cliente *</label>
                                <input
                                    autoFocus
                                    list="os-clientes-nomes"
                                    value={cliente}
                                    onChange={(e) => setCliente(e.target.value)}
                                    required
                                    placeholder="Nome do cliente"
                                    className={inputCls}
                                />
                                <datalist id="os-clientes-nomes">
                                    {nomesClientes.map((nome) => <option key={nome} value={nome} />)}
                                </datalist>
                            </div>
                            <div>
                                <label className={labelCls}>Molde / Nº O.S.</label>
                                <MoldeCombobox
                                    value={codigoMolde}
                                    onChange={setCodigoMolde}
                                    opcoes={opcoesMoldes}
                                    placeholder="Opcional…"
                                    inputCls={inputCls}
                                    onSelectMolde={(m) => {
                                        if (m?.cliente && !cliente.trim()) setCliente(m.cliente);
                                        if (m?.prazo_entrega && !prazoEntrega) {
                                            setPrazoEntrega(String(m.prazo_entrega).slice(0, 10));
                                        }
                                    }}
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2.5">
                            <div className="col-span-2">
                                <label className={labelCls}>Código da peça</label>
                                <input value={codigoPeca} onChange={(e) => setCodigoPeca(e.target.value)} placeholder="Ex: PN-123" className={`${inputCls} uppercase`} />
                            </div>
                            <div>
                                <label className={labelCls}>Qtd.</label>
                                <input type="number" min="1" value={quantidade} onChange={(e) => setQuantidade(e.target.value)} className={inputCls} />
                            </div>
                        </div>

                        {(loadingHistoricoCodigo || historicoSugestao) && (
                            <div className="rounded-[7px] border border-[#333844] bg-[#111318] px-2.5 py-1.5 flex items-center justify-between gap-2">
                                {loadingHistoricoCodigo ? (
                                    <span className="text-[11px] text-[#7B808F] flex items-center gap-1.5">
                                        <Loader2 className="w-3 h-3 animate-spin" /> Buscando histórico…
                                    </span>
                                ) : (
                                    <>
                                        <span className="text-[10.5px] text-[#9DA2AE] flex items-center gap-1.5 truncate">
                                            <History className="w-3 h-3 text-[#D97D3D] shrink-0" />
                                            Última ref.: {historicoSugestao.dados.resumo.formatado.totalReal}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => preencherComHistorico(historicoSugestao.os)}
                                            className="text-[10.5px] font-semibold text-[#D97D3D] hover:underline cursor-pointer shrink-0"
                                        >
                                            Reaproveitar
                                        </button>
                                    </>
                                )}
                            </div>
                        )}

                        <div className={`grid ${isGestor ? 'grid-cols-2' : 'grid-cols-1'} gap-2.5`}>
                            <div>
                                <label className={labelCls}>Prazo</label>
                                <input type="date" value={prazoEntrega} onChange={(e) => setPrazoEntrega(e.target.value)} className={inputCls} />
                            </div>
                            {isGestor && (
                                <div>
                                    <label className={labelCls}>Valor orçado (R$)</label>
                                    <input
                                        type="text"
                                        inputMode="numeric"
                                        value={valorOrcado}
                                        onChange={(e) => setValorOrcado(formatarMoedaDigitacao(e.target.value))}
                                        placeholder="0,00"
                                        className={inputCls}
                                    />
                                </div>
                            )}
                        </div>

                        {/* Tempos previstos em inputs únicos limpos (Ex: 30m, 1h30, 2,5) */}
                        {(temCnc || temEdm || temConv) ? (
                            <div className="space-y-2.5 pt-0.5">
                                {temCnc && (
                                    <div className="space-y-2">
                                        <div className="grid grid-cols-2 gap-2.5">
                                            <CampoTempo label="Setup CNC (opc.)" value={setupCncTxt} onChange={setSetupCncTxt} placeholder="Ex: 30m" inputCls={inputCls} />
                                            <CampoTempo label="Usinagem CNC (opc.)" value={corteCncTxt} onChange={setCorteCncTxt} placeholder="Ex: 2h30" inputCls={inputCls} />
                                        </div>
                                        <FerramentasProgramaEditor
                                            compact
                                            value={ferramentasCnc}
                                            onChange={setFerramentasCnc}
                                            itensEstoque={estoqueFerramentasDoSetor(estoque, 'CNC')}
                                            onTempoExtraido={({ horas, minutos }) => setCorteCncTxt(formatDuracaoTexto(horas, minutos))}
                                        />
                                    </div>
                                )}

                                {temEdm && (
                                    <div className="space-y-1.5">
                                        <div className="grid grid-cols-2 gap-2.5">
                                            <CampoTempo label="Setup fio (opc.)" value={setupEdmTxt} onChange={setSetupEdmTxt} placeholder="Ex: 20m" inputCls={inputCls} />
                                            <CampoTempo
                                                label="Corte a fio (opc.)"
                                                value={edmTempo ? formatDuracaoTexto(edmTempo.horas, edmTempo.minutos) : corteEdmTxt}
                                                onChange={(v) => { setEdmTempo(null); setCorteEdmTxt(v); }}
                                                placeholder="Ex: 3h15"
                                                inputCls={inputCls}
                                            />
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setShowEdmCalc(true)}
                                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#D97D3D] hover:underline cursor-pointer"
                                        >
                                            <Calculator className="w-3 h-3" />
                                            Calcular tempo pelo perímetro (Calculadora EDM)
                                        </button>
                                    </div>
                                )}

                                {temConv && (
                                    <div className="grid grid-cols-2 gap-2.5">
                                        <CampoTempo label="Setup conv. (opc.)" value={setupConvTxt} onChange={setSetupConvTxt} placeholder="Ex: 15m" inputCls={inputCls} />
                                        <CampoTempo label="Usinagem conv. (opc.)" value={corteConvTxt} onChange={setCorteConvTxt} placeholder="Ex: 1h30" inputCls={inputCls} />
                                    </div>
                                )}
                            </div>
                        ) : (
                            <p className="text-[11px] text-[#7B808F] bg-[#111318] border border-[#262A33] rounded-[7px] px-3 py-2">
                                Serviço externo entra direto em <strong className="text-[#E7E9ED]">A enviar</strong> (sem etapa de CAM).
                            </p>
                        )}
                    </div>

                    {/* COLUNA DIREITA: Desenho, Observações e Print */}
                    <div className="space-y-3">
                        <div>
                            <label className={labelCls}>Caminho / link do desenho</label>
                            <input value={linkDesenho} onChange={(e) => setLinkDesenho(e.target.value)} placeholder="Pasta de rede, URL ou caminho do arquivo" className={inputCls} />
                        </div>

                        <div>
                            <label className={labelCls}>Observações (cartão e folha A4)</label>
                            <textarea
                                value={observacoes}
                                onChange={(e) => setObservacoes(e.target.value)}
                                rows={4}
                                placeholder={
                                    processo === 'CONVENCIONAL'
                                        ? 'Material, sobremetal, máquina/ferramenta, tolerâncias…'
                                        : processo === 'EDM_FIO'
                                            ? 'Diâmetro do fio, passes, acabamento, cuidado no setup…'
                                            : 'Sobremetal, cuidado no setup, pedido do cliente…'
                                }
                                className={`${inputCls} resize-none`}
                            />
                        </div>

                        <div>
                            <label className={labelCls}>Print / anexo da peça</label>
                            <div
                                onDragOver={(e) => { e.preventDefault(); setIsDraggingImg(true); }}
                                onDragLeave={() => setIsDraggingImg(false)}
                                onDrop={(e) => {
                                    e.preventDefault();
                                    setIsDraggingImg(false);
                                    const f = e.dataTransfer?.files?.[0];
                                    if (f) processarImagemAnexo(f);
                                }}
                                className={`relative h-[132px] rounded-[9px] border border-dashed transition-colors overflow-hidden flex items-center justify-center ${
                                    isDraggingImg
                                        ? 'border-[#D97D3D] bg-[rgba(217,125,61,0.1)]'
                                        : folhaPreview
                                            ? 'border-[#4A9D74]/50 bg-[#0d0f13]'
                                            : 'border-[#333844] bg-[#111318] hover:border-[#D97D3D]/60 hover:bg-[#14171E]'
                                }`}
                            >
                                {folhaPreview ? (
                                    <>
                                        <img
                                            src={folhaPreview}
                                            alt="Print anexado"
                                            className="max-w-full max-h-full object-contain p-2"
                                        />
                                        <div className="absolute top-2 right-2 flex items-center gap-1.5">
                                            <label className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] bg-[#181B22]/90 border border-[#333844] hover:border-[#D97D3D]/60 text-[#E7E9ED] text-[10.5px] font-semibold cursor-pointer backdrop-blur-sm transition-colors">
                                                <ImagePlus className="w-3 h-3 text-[#D97D3D]" />
                                                Trocar
                                                <input
                                                    type="file"
                                                    accept="image/*"
                                                    className="hidden"
                                                    onChange={(e) => {
                                                        const f = e.target.files?.[0];
                                                        if (f) processarImagemAnexo(f);
                                                        e.target.value = '';
                                                    }}
                                                />
                                            </label>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    URL.revokeObjectURL(folhaPreview);
                                                    setFolhaPreview('');
                                                    setFolhaBlob(null);
                                                }}
                                                className="p-1 rounded-[6px] bg-[#181B22]/90 border border-[#333844] text-[#9DA2AE] hover:text-[#C85558] hover:border-[#C85558]/50 cursor-pointer backdrop-blur-sm transition-colors"
                                                title="Remover anexo"
                                            >
                                                <X className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                        <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-[#181B22]/85 border border-[#4A9D74]/40 text-[10px] font-medium text-[#4A9D74] backdrop-blur-sm">
                                            Print anexado · Ctrl+V substitui
                                        </span>
                                    </>
                                ) : (
                                    <label className="w-full h-full flex flex-col items-center justify-center gap-1.5 px-4 text-center cursor-pointer select-none">
                                        <div className="w-9 h-9 rounded-[8px] border border-[#262A33] bg-[#181B22] flex items-center justify-center">
                                            <ImagePlus className="w-4 h-4 text-[#D97D3D]" />
                                        </div>
                                        <p className="text-xs font-medium text-[#E7E9ED]">
                                            Arraste a imagem aqui ou <span className="text-[#D97D3D] underline underline-offset-2">clique para escolher</span>
                                        </p>
                                        <p className="text-[11px] text-[#7B808F]">
                                            Ou dê <kbd className="px-1.5 py-0.5 rounded bg-[#1F232B] border border-[#333844] text-[#E7E9ED] text-[10px] font-mono">Ctrl+V</kbd> direto no print da tela
                                        </p>
                                        <input
                                            type="file"
                                            accept="image/*"
                                            className="hidden"
                                            onChange={(e) => {
                                                const f = e.target.files?.[0];
                                                if (f) processarImagemAnexo(f);
                                                e.target.value = '';
                                            }}
                                        />
                                    </label>
                                )}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Caminho / Próximas etapas (OPCIONAL e recolhido por padrão) */}
                {isGestor && (
                    <div className="rounded-[8px] border border-[#262A33] bg-[#111318] overflow-hidden">
                        <button
                            type="button"
                            onClick={() => setShowCaminhoOpcional((v) => !v)}
                            className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-[#181B22]/60 cursor-pointer transition-colors"
                        >
                            <div className="flex items-center gap-2 min-w-0">
                                <span className="text-[11px] font-semibold text-[#9DA2AE]">
                                    Próximas etapas / caminho da peça (opcional)
                                </span>
                                {etapasPeca0.length > 1 && (
                                    <span className="text-[10.5px] text-[#D97D3D] font-medium truncate">
                                        · {etapasPeca0.map((e) => labelSetor(e, etapasPersonalizadas, maquinas)).join(' → ')}
                                    </span>
                                )}
                            </div>
                            <span className="text-[10.5px] font-semibold text-[#D97D3D] shrink-0">
                                {showCaminhoOpcional ? 'Ocultar' : '+ Configurar'}
                            </span>
                        </button>

                        {showCaminhoOpcional && (
                            <div className="px-3 pb-3 pt-2 border-t border-[#262A33] space-y-2.5">
                                <p className="text-[11px] text-[#7B808F]">
                                    Guia informativo para saber se ainda falta alguma etapa antes de encerrar a peça.
                                </p>
                                <div className="flex flex-wrap items-center gap-1.5">
                                    {etapasKanbanCatalogo.map((t) => {
                                        const { icon: IconT } = estiloChipEtapa(t.id);
                                        return (
                                            <button
                                                key={t.id}
                                                type="button"
                                                onClick={() => adicionarOuSelecionarEtapa(t.id)}
                                                className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] border border-[#262A33] bg-[#181B22] hover:border-[#D97D3D]/60 text-[11px] font-semibold text-[#9DA2AE] hover:text-[#E7E9ED] cursor-pointer"
                                            >
                                                <Plus className="w-3 h-3 text-[#D97D3D]" />
                                                {IconT && <IconT className="w-3 h-3 opacity-80" />}
                                                <span>{t.label}</span>
                                            </button>
                                        );
                                    })}
                                    <button
                                        type="button"
                                        onClick={() => setShowMarcosInline((v) => !v)}
                                        className={`px-2 py-1 rounded-[6px] border text-[11px] font-medium cursor-pointer ${
                                            showMarcosInline
                                                ? 'border-[#C99A4A]/50 bg-[#C99A4A]/12 text-[#C99A4A]'
                                                : 'border-dashed border-[#333844] text-[#7B808F] hover:text-[#E7E9ED]'
                                        }`}
                                    >
                                        + Marco
                                    </button>
                                </div>

                                {showMarcosInline && (
                                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                        {marcosCatalogo.map((m) => (
                                            <button
                                                key={m.id}
                                                type="button"
                                                onClick={() => adicionarOuSelecionarEtapa(m.id)}
                                                className="px-2 py-0.5 rounded-[5px] border border-[#333844] bg-[#181B22] hover:border-[#C99A4A]/60 text-[10.5px] font-medium text-[#9DA2AE] hover:text-[#E7E9ED] cursor-pointer"
                                            >
                                                + {m.label}
                                            </button>
                                        ))}
                                        <div className="flex items-center gap-1 ml-auto">
                                            <input
                                                placeholder="Novo marco…"
                                                value={novaEtapaNome}
                                                onChange={(e) => setNovaEtapaNome(e.target.value)}
                                                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); criarEtapaPersonalizada(0); } }}
                                                className="w-28 px-2 py-0.5 rounded-[5px] border border-[#333844] bg-[#181B22] text-[11px] text-[#E7E9ED] placeholder-[#565B68] focus:outline-none focus:border-[#D97D3D]"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => criarEtapaPersonalizada(0)}
                                                className="px-2 py-0.5 rounded-[5px] bg-[#D97D3D]/15 border border-[#D97D3D]/40 text-[10.5px] font-semibold text-[#D97D3D] cursor-pointer"
                                            >
                                                Ok
                                            </button>
                                        </div>
                                    </div>
                                )}

                                {etapasPeca0.length > 0 && (
                                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                        {etapasPeca0.map((etapaId, ei) => {
                                            const { icon: IconE, cls } = estiloChipEtapa(etapaId);
                                            const ehMarco = !geraCartaoEtapa(etapaId, etapasPersonalizadas, maquinas);
                                            return (
                                                <React.Fragment key={`${etapaId}-${ei}`}>
                                                    {ei > 0 && <ArrowRight className="w-3.5 h-3.5 text-[#565B68] shrink-0" />}
                                                    <span className={`inline-flex items-center gap-1 pl-2 pr-1 py-1 rounded-[6px] border text-[11px] font-semibold ${cls}`}>
                                                        <span className="font-mono text-[10px] opacity-70">{ei + 1}.</span>
                                                        {IconE && <IconE className="w-3 h-3 shrink-0" />}
                                                        <span>{labelSetor(etapaId, etapasPersonalizadas, maquinas)}</span>
                                                        {ehMarco && <span className="text-[9.5px] opacity-70 font-normal">marco</span>}
                                                        {etapasPeca0.length > 1 && ei > 0 && (
                                                            <button type="button" onClick={() => moverEtapa(0, ei, -1)} className="p-0.5 opacity-60 hover:opacity-100 cursor-pointer" title="Mover antes">
                                                                <ChevronLeft className="w-3 h-3" />
                                                            </button>
                                                        )}
                                                        {etapasPeca0.length > 1 && ei < etapasPeca0.length - 1 && (
                                                            <button type="button" onClick={() => moverEtapa(0, ei, 1)} className="p-0.5 opacity-60 hover:opacity-100 cursor-pointer" title="Mover depois">
                                                                <ChevronRight className="w-3 h-3" />
                                                            </button>
                                                        )}
                                                        <button type="button" onClick={() => removeEtapa(0, ei)} className="p-0.5 opacity-60 hover:opacity-100 hover:text-[#C85558] cursor-pointer" title="Remover">
                                                            <X className="w-3 h-3" />
                                                        </button>
                                                    </span>
                                                </React.Fragment>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}

                {/* Rodapé fixo */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-[#262A33]">
                    <button
                        type="button"
                        onClick={() => setIsPrioridade((v) => !v)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[7px] border text-xs font-semibold cursor-pointer transition-colors ${
                            isPrioridade
                                ? 'border-[#C85558]/60 bg-[rgba(200,85,88,0.14)] text-[#C85558]'
                                : 'border-[#262A33] bg-[#111318] text-[#7B808F] hover:text-[#E7E9ED] hover:border-[#333844]'
                        }`}
                        title="Destacar como prioridade no Kanban"
                    >
                        <Flag className="w-3.5 h-3.5" />
                        {isPrioridade ? 'Marcada como prioridade' : 'Marcar como prioridade'}
                    </button>
                    <div className="flex items-center gap-2">
                        <Button type="button" variant="outline" size="sm" onClick={handleClose}>Cancelar</Button>
                        <Button type="submit" variant="primary" size="sm" disabled={isSubmitting}>
                            {isSubmitting ? 'Criando...' : 'Criar O.S.'}
                        </Button>
                    </div>
                </div>
            </form>
            )}
        </Modal>

        {/* Sub-modal: Calculadora EDM */}
        <Modal
            isOpen={showEdmCalc}
            onClose={() => setShowEdmCalc(false)}
            title="Calculadora EDM"
            maxWidth="max-w-md"
            overlayClassName="z-[210]"
        >
            <CalculadoraTempoModal
                initialQuantidade={parseInt(quantidade, 10) || 1}
                onCalculate={(h, m, qtd) => {
                    setEdmTempo({ horas: h, minutos: m });
                    setCorteEdmTxt(formatDuracaoTexto(h, m));
                    if (qtd) setQuantidade(qtd);
                    setShowEdmCalc(false);
                }}
                onClose={() => setShowEdmCalc(false)}
            />
        </Modal>

        {/* Sub-modal: Roteiro multi-etapa (para não alongar/rolar o modal principal) */}
        <Modal
            isOpen={showRoteiroModal}
            onClose={() => setShowRoteiroModal(false)}
            title="Roteiro da peça"
            maxWidth="max-w-lg"
            overlayClassName="z-[210]"
        >
            <div className="space-y-3">
                {renderRoteiroPeca(pecas[0] || novaPeca(processo), 0, { showNome: false })}
                <div className="flex justify-end pt-2 border-t border-[#262A33]">
                    <Button type="button" variant="primary" onClick={() => setShowRoteiroModal(false)}>
                        Concluir roteiro
                    </Button>
                </div>
            </div>
        </Modal>
        </>
    );
}
