import React, { useState, useEffect, useMemo } from 'react';
import { useAppStore } from '../store/useAppStore';
import { useAuthStore } from '../store/useAuthStore';
import Button from '../components/common/Button';
import Modal from '../components/common/Modal';
import ConfirmActionModal from '../components/common/ConfirmActionModal';
import { 
    Plus, Trash2, Settings2, Zap, ShieldCheck, Users, Monitor, 
    DollarSign, Copy, Wrench, Clock, RefreshCw, Cpu, Layers, Sparkles, Database, Pencil, Moon,
} from 'lucide-react';
import { demoSeedService } from '../services/demoSeedService';
import { TIPOS_SERVICO_EXTERNO, listaEtapasRoteiro, rotuloTipoServicoExterno, slugEtapaPersonalizada } from '../constants/osWorkflow';
import { PAPEIS_CONVITE, papelFromId, rotuloPapelConvite, gerarPinConvite, pinConviteLivre } from '../utils/papeisAcesso';
import { rotinasParaSetor, rotinaPorId, rotuloSetorMaquina, agruparMaquinasPorSetor } from '../constants/rotinasManutencao';
import AppSelect from '../components/common/AppSelect';

export default function ConfigSettings({ onNavigate }) {
    const {
        configuracoesGlobais, salvarConfiguracoes, salvarEtapasPersonalizadas,
        fetchConfiguracoes, fetchMaquinas, fetchOperadores, fetchProgramadores, fetchAutoKanbans, fetchUsuarios, fetchConvites,
        maquinas, addMaquina, updateMaquina, removeMaquina,
        operadores, addOperador, removeOperador,
        programadores, addProgramador, removeProgramador,
        kanbansAutomaticos, addKanbanAutomatico, removeKanbanAutomatico,
        usuarios, convites, criarConvite, revogarConvite, atualizarPinConvite,
        fornecedores, addFornecedor, removeFornecedor, fetchFornecedores,
    } = useAppStore();

    const { user, codigoConvite } = useAuthStore();

    const [activeTab, setActiveTab] = useState('geral'); // 'geral' | 'recursos' | 'equipe' | 'automacao'

    // Carrega dados ao montar a página
    useEffect(() => {
        fetchConfiguracoes();
        fetchMaquinas();
        fetchOperadores();
        fetchProgramadores();
        fetchAutoKanbans();
        fetchUsuarios();
        fetchConvites();
        fetchFornecedores();
    }, []);

    // Estado Local das Configs Globais
    const [custoHoraLocal, setCustoHoraLocal] = useState(
        configuracoesGlobais?.custoHoraMaquina > 0 ? String(configuracoesGlobais.custoHoraMaquina) : ''
    );
    const [custoHoraCncLocal, setCustoHoraCncLocal] = useState(
        configuracoesGlobais?.custoHoraCnc > 0 ? String(configuracoesGlobais.custoHoraCnc) : ''
    );
    const [custoHoraEdmLocal, setCustoHoraEdmLocal] = useState(
        configuracoesGlobais?.custoHoraEdm > 0 ? String(configuracoesGlobais.custoHoraEdm) : ''
    );
    const [toastMsg, setToastMsg] = useState('');
    const [turnosLocal, setTurnosLocal] = useState(configuracoesGlobais?.turnos?.length
        ? configuracoesGlobais.turnos
        : [{ id: 't1', nome: 'Turno 1', inicio: '07:30', fim: '15:30' }]);
    const [pinLocal, setPinLocal] = useState(configuracoesGlobais?.pinOnboarding ?? '1234');
    const [conviteNome, setConviteNome] = useState('');
    const [convitePapel, setConvitePapel] = useState('cnc');
    const [convitePin, setConvitePin] = useState(() => gerarPinConvite([], '1234'));
    const [pinGeradoAgora, setPinGeradoAgora] = useState(null);
    const [pinEdicao, setPinEdicao] = useState({});
    const [modoMagazineLocal, setModoMagazineLocal] = useState(configuracoesGlobais?.modoMagazineDefault || 'individual');
    const [baixaEstoqueSetupLocal, setBaixaEstoqueSetupLocal] = useState(configuracoesGlobais?.baixaEstoqueNoSetup ?? false);
    const [novaEtapaCfg, setNovaEtapaCfg] = useState('');
    const [demoBusy, setDemoBusy] = useState(false);
    const [temDemo, setTemDemo] = useState(false);
    const [confirmacao, setConfirmacao] = useState(null);

    useEffect(() => {
        demoSeedService.temDadosDemo().then(setTemDemo).catch(() => {});
    }, []);

    const recarregarTudoAposDemo = async () => {
        const s = useAppStore.getState();
        await Promise.all([
            s.fetchMaquinas?.(),
            s.fetchOperadores?.(),
            s.fetchProgramadores?.(),
            s.fetchClientes?.(),
            s.fetchFornecedores?.(),
            s.fetchMoldes?.(),
            s.fetchEstoque?.(),
            s.fetchMovimentacoesEstoque?.(),
            s.fetchHistoricoConsumiveis?.(),
            s.fetchHistoricoQuebrasEstoque?.(),
            s.fetchFerramentasMaquina?.(),
            s.fetchFerramental?.().catch(() => {}),
            s.fetchKanbanDadosInicial?.(),
        ]);
    };

    const handlePreencherDemo = async () => {
        if (demoBusy) return;
        setDemoBusy(true);
        try {
            const res = await demoSeedService.preencherDadosDemo();
            await recarregarTudoAposDemo();
            setTemDemo(true);
            setToastMsg(`Dados de exemplo carregados (${res.totalOs} O.S., moldes, máquinas, insumos e ferramental).`);
            setTimeout(() => setToastMsg(''), 5000);
        } catch (err) {
            setToastMsg('Erro ao gerar dados de exemplo: ' + (err?.message || 'falha inesperada'));
            setTimeout(() => setToastMsg(''), 5000);
        } finally {
            setDemoBusy(false);
        }
    };

    const handleLimparDemo = async () => {
        if (demoBusy) return;
        setDemoBusy(true);
        try {
            await demoSeedService.limparDadosDemo();
            await recarregarTudoAposDemo();
            setTemDemo(false);
            setToastMsg('Todos os dados de exemplo [DEMO] foram removidos.');
            setTimeout(() => setToastMsg(''), 4000);
        } catch (err) {
            setToastMsg('Erro ao limpar dados de exemplo: ' + (err?.message || 'falha inesperada'));
            setTimeout(() => setToastMsg(''), 5000);
        } finally {
            setDemoBusy(false);
        }
    };

    // Sincroniza o estado local sempre que configuracoesGlobais for carregado/atualizado
    useEffect(() => {
        if (configuracoesGlobais) {
            if (configuracoesGlobais.custoHoraMaquina !== undefined) {
                setCustoHoraLocal(Number(configuracoesGlobais.custoHoraMaquina) > 0 ? String(configuracoesGlobais.custoHoraMaquina) : '');
            }
            if (configuracoesGlobais.custoHoraCnc !== undefined) {
                setCustoHoraCncLocal(Number(configuracoesGlobais.custoHoraCnc) > 0 ? String(configuracoesGlobais.custoHoraCnc) : '');
            }
            if (configuracoesGlobais.custoHoraEdm !== undefined) {
                setCustoHoraEdmLocal(Number(configuracoesGlobais.custoHoraEdm) > 0 ? String(configuracoesGlobais.custoHoraEdm) : '');
            }
            if (Array.isArray(configuracoesGlobais.turnos) && configuracoesGlobais.turnos.length > 0) {
                setTurnosLocal(configuracoesGlobais.turnos);
            }
            if (configuracoesGlobais.pinOnboarding !== undefined) {
                setPinLocal(configuracoesGlobais.pinOnboarding);
            }
            if (configuracoesGlobais.modoMagazineDefault) {
                setModoMagazineLocal(configuracoesGlobais.modoMagazineDefault);
            }
            if (configuracoesGlobais.baixaEstoqueNoSetup !== undefined) {
                setBaixaEstoqueSetupLocal(configuracoesGlobais.baixaEstoqueNoSetup);
            }
        }
    }, [configuracoesGlobais]);

    const parseValorHoraOpcional = (valor) => {
        if (valor === '' || valor == null) return 0;
        const n = parseFloat(String(valor).replace(',', '.'));
        return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0;
    };

    const configuracaoDaTela = () => ({
        custoHoraMaquina: parseValorHoraOpcional(custoHoraLocal),
        custoHoraCnc: parseValorHoraOpcional(custoHoraCncLocal),
        custoHoraEdm: parseValorHoraOpcional(custoHoraEdmLocal),
        turnos: turnosLocal,
        pinOnboarding: pinLocal || configuracoesGlobais?.pinOnboarding || '1234',
        modoMagazineDefault: modoMagazineLocal,
        baixaEstoqueNoSetup: baixaEstoqueSetupLocal,
    });

    const removerComAviso = async (acao, rotulo) => {
        try {
            await acao();
        } catch (err) {
            setToastMsg(`Erro ao remover ${rotulo}: ${err.message}`);
            setTimeout(() => setToastMsg(''), 3500);
        }
    };

    const handleTurnoChange = (index, field, value) => {
        const novosTurnos = [...turnosLocal];
        novosTurnos[index] = { ...novosTurnos[index], [field]: value };
        setTurnosLocal(novosTurnos);
    };

    const handleAddTurno = (e) => {
        if (e) e.preventDefault();
        const nomeTrim = (novoTurnoNome || '').trim();
        if (nomeTrim) {
            setTurnosLocal(prev => [
                ...prev,
                { id: `t${Date.now()}`, nome: nomeTrim, inicio: '08:00', fim: '18:00' }
            ]);
            setNovoTurnoNome('');
            setToastMsg('Turno adicionado! Clique em "Salvar Turnos" para gravar.');
            setTimeout(() => setToastMsg(''), 3500);
        }
    };

    const handleRemoveTurno = (idToRemove) => {
        setTurnosLocal(turnosLocal.filter(t => t.id !== idToRemove));
    };

    const handleSalvarCustoHora = async (e) => {
        e.preventDefault();
        try {
            await salvarConfiguracoes(configuracaoDaTela());
            setToastMsg('Custos Hora Atualizados com Sucesso!');
        } catch (err) {
            setToastMsg('Erro ao salvar: ' + err.message);
        }
        setTimeout(() => setToastMsg(''), 3500);
    };

    const handleSalvarTurnos = async (e) => {
        e.preventDefault();
        try {
            await salvarConfiguracoes(configuracaoDaTela());
            setToastMsg('Turnos Salvos com Sucesso!');
        } catch (err) {
            setToastMsg('Erro ao salvar: ' + err.message);
        }
        setTimeout(() => setToastMsg(''), 3500);
    };

    const [novaMaquinaNome, setNovaMaquinaNome] = useState('');
    const [novaMaquinaSetor, setNovaMaquinaSetor] = useState('CNC');
    const [novaMaquinaCusto, setNovaMaquinaCusto] = useState('');
    const [novaMaquinaCap, setNovaMaquinaCap] = useState('8');
    const [novaMaquinaNoturno, setNovaMaquinaNoturno] = useState(true);
    const [novaMaquinaEsp, setNovaMaquinaEsp] = useState('');
    const [editMaquina, setEditMaquina] = useState(null);
    const [salvandoMaq, setSalvandoMaq] = useState(false);
    const [novoOperador, setNovoOperador] = useState('');
    const [novoOperadorSetor, setNovoOperadorSetor] = useState('TODOS');
    const [novoProgramador, setNovoProgramador] = useState('');
    const [novoProgramadorSetor, setNovoProgramadorSetor] = useState('CNC');
    const [novoTurnoNome, setNovoTurnoNome] = useState('');
    const [novoFornecedorNome, setNovoFornecedorNome] = useState('');
    const [novoFornecedorTipo, setNovoFornecedorTipo] = useState('tratamento');

    // Kanban Automático State
    const [kbTipo, setKbTipo] = useState('');
    const [kbOutros, setKbOutros] = useState('');
    const [kbMaquina, setKbMaquina] = useState('');
    const [kbDias, setKbDias] = useState('');

    const handleAddMaquina = async (e) => {
        e.preventDefault();
        const limite = configuracoesGlobais?.limiteMaquinas ?? 999;
        if (maquinas.length >= limite) {
            setToastMsg('Erro: Limite do plano atingido.');
            setTimeout(() => setToastMsg(''), 4000);
            return;
        }
        const nomeTrim = novaMaquinaNome.trim();
        if (!nomeTrim) return;

        if (maquinas.some(m => (m.nome || '').toLowerCase() === nomeTrim.toLowerCase())) {
            setToastMsg('Erro: Máquina "' + nomeTrim + '" já cadastrada!');
            setTimeout(() => setToastMsg(''), 3000);
            return;
        }

        try {
            await addMaquina({
                nome: nomeTrim,
                setor: novaMaquinaSetor,
                custo_hora: novaMaquinaCusto,
                horas_disponiveis_dia: novaMaquinaCap,
                roda_noturno: novaMaquinaNoturno,
                especificacao: novaMaquinaEsp,
            });
            setNovaMaquinaNome('');
            setNovaMaquinaCusto('');
            setNovaMaquinaCap('8');
            setNovaMaquinaNoturno(false);
            setNovaMaquinaEsp('');
            setToastMsg('Máquina adicionada com sucesso!');
            setTimeout(() => setToastMsg(''), 2500);
        } catch (err) {
            setToastMsg('Erro: ' + (err?.message || 'Falha ao adicionar máquina'));
            setTimeout(() => setToastMsg(''), 3500);
        }
    };

    const abrirEditarMaquina = (m) => {
        setEditMaquina({
            id: m.id,
            nome: m.nome || '',
            setor: m.setor || 'CNC',
            custo_hora: m.custo_hora != null ? String(m.custo_hora) : '',
            horas_disponiveis_dia: String(m.horas_disponiveis_dia ?? 8),
            roda_noturno: Boolean(m.roda_noturno),
            especificacao: m.especificacao || '',
        });
    };

    const handleSalvarEditMaquina = async (e) => {
        e.preventDefault();
        if (!editMaquina || !editMaquina.nome.trim() || salvandoMaq) return;
        setSalvandoMaq(true);
        try {
            await updateMaquina(editMaquina.id, editMaquina);
            setEditMaquina(null);
            setToastMsg('Máquina atualizada com sucesso!');
            setTimeout(() => setToastMsg(''), 2500);
        } catch (err) {
            setToastMsg('Erro ao atualizar máquina: ' + (err?.message || ''));
            setTimeout(() => setToastMsg(''), 3500);
        } finally {
            setSalvandoMaq(false);
        }
    };

    const handleAddFornecedor = async (e) => {
        e.preventDefault();
        const nomeTrim = novoFornecedorNome.trim();
        if (!nomeTrim) return;
        try {
            await addFornecedor({ nome: nomeTrim, tipo: novoFornecedorTipo });
            setNovoFornecedorNome('');
            setToastMsg('Fornecedor cadastrado.');
            setTimeout(() => setToastMsg(''), 2500);
        } catch (err) {
            setToastMsg('Erro: ' + (err?.message || 'Falha ao cadastrar fornecedor'));
            setTimeout(() => setToastMsg(''), 3500);
        }
    };

    const handleAddOperador = async (e) => {
        e.preventDefault();
        const nomeTrim = novoOperador.trim();
        if (!nomeTrim) return;

        if (operadores.some(o => (o.nome || '').toLowerCase() === nomeTrim.toLowerCase())) {
            setToastMsg('Erro: Operador "' + nomeTrim + '" já cadastrado!');
            setTimeout(() => setToastMsg(''), 3000);
            return;
        }

        try {
            await addOperador(nomeTrim, novoOperadorSetor);
            setNovoOperador('');
            setToastMsg('Operador adicionado com sucesso!');
            setTimeout(() => setToastMsg(''), 2500);
        } catch (err) {
            setToastMsg('Erro: ' + (err?.message || 'Falha ao adicionar operador'));
            setTimeout(() => setToastMsg(''), 3500);
        }
    };

    const handleAddProgramador = async (e) => {
        e.preventDefault();
        const nomeTrim = novoProgramador.trim();
        if (!nomeTrim) return;

        if (programadores.some(p => (p.nome || '').toLowerCase() === nomeTrim.toLowerCase())) {
            setToastMsg('Erro: Programador "' + nomeTrim + '" já cadastrado!');
            setTimeout(() => setToastMsg(''), 3000);
            return;
        }

        try {
            await addProgramador(nomeTrim, novoProgramadorSetor);
            setNovoProgramador('');
            setToastMsg('Programador adicionado com sucesso!');
            setTimeout(() => setToastMsg(''), 2500);
        } catch (err) {
            setToastMsg('Erro: ' + (err?.message || 'Falha ao adicionar programador'));
            setTimeout(() => setToastMsg(''), 3500);
        }
    };

    const pinMestre = pinLocal || configuracoesGlobais?.pinOnboarding || '1234';
    const pinsEmUso = (convites || []).map((c) => c.pin);

    const sugerirPinConvite = () => {
        setConvitePin(gerarPinConvite(pinsEmUso, pinMestre));
    };

    const handleCriarConvite = async (e) => {
        e.preventDefault();
        const nome = conviteNome.trim();
        if (!nome) return;
        const papel = papelFromId(convitePapel);
        const conflito = pinConviteLivre(convitePin, pinsEmUso, pinMestre);
        if (conflito) {
            setToastMsg(conflito);
            setTimeout(() => setToastMsg(''), 3500);
            return;
        }
        try {
            const created = await criarConvite({
                nome,
                funcao: papel.funcao,
                setorPadrao: papel.setor,
                pin: String(convitePin),
            });
            setConviteNome('');
            setConvitePin(gerarPinConvite([created.pin, ...pinsEmUso], pinMestre));
            setPinGeradoAgora({ nome: created.nome, pin: created.pin, papel: rotuloPapelConvite(created) });
            setToastMsg('Convite criado. Entregue o PIN em mãos — sem e-mail.');
            setTimeout(() => setToastMsg(''), 3500);
        } catch (err) {
            setToastMsg('Erro ao criar convite: ' + (err?.message || ''));
            setTimeout(() => setToastMsg(''), 4000);
        }
    };

    const handleSalvarPinConvite = async (convite) => {
        const novo = pinEdicao[convite.id] ?? convite.pin;
        const conflito = pinConviteLivre(novo, pinsEmUso, pinMestre, convite.pin);
        if (conflito) {
            setToastMsg(conflito);
            setTimeout(() => setToastMsg(''), 3500);
            return;
        }
        try {
            await atualizarPinConvite(convite.id, String(novo));
            setPinEdicao((prev) => {
                const next = { ...prev };
                delete next[convite.id];
                return next;
            });
            setToastMsg('PIN atualizado.');
            setTimeout(() => setToastMsg(''), 2500);
        } catch (err) {
            setToastMsg('Erro ao salvar PIN: ' + (err?.message || ''));
            setTimeout(() => setToastMsg(''), 3500);
        }
    };

    const maquinaRotina = useMemo(
        () => (maquinas || []).find((m) => m.nome === kbMaquina) || null,
        [maquinas, kbMaquina]
    );
    const setorRotina = maquinaRotina?.setor || 'CNC';
    const opcoesRotina = useMemo(() => rotinasParaSetor(setorRotina), [setorRotina]);
    const maquinasPorSetor = useMemo(() => agruparMaquinasPorSetor(maquinas), [maquinas]);

    const handleAddKanbanAuto = async (e) => {
        e.preventDefault();
        if (!kbTipo || !kbDias) {
            setToastMsg('Erro: Escolha a rotina, a máquina e o intervalo.');
            setTimeout(() => setToastMsg(''), 3000);
            return;
        }
        const diasInt = parseInt(kbDias, 10);
        if (isNaN(diasInt) || diasInt <= 0) {
            setToastMsg('Erro: Informe um número de dias maior que zero.');
            setTimeout(() => setToastMsg(''), 3000);
            return;
        }
        if (!kbMaquina) {
            setToastMsg('Erro: Vincule a rotina a uma máquina.');
            setTimeout(() => setToastMsg(''), 3000);
            return;
        }
        const rotina = rotinaPorId(kbTipo, setorRotina);
        const titulo = kbTipo === 'outros'
            ? (kbOutros.trim() || 'Rotina personalizada')
            : (rotina?.label || kbTipo);
        const descricao = kbOutros.trim() && kbTipo !== 'outros'
            ? `${titulo} — ${kbOutros.trim()}`
            : titulo;

        try {
            await addKanbanAutomatico({
                tipo: kbTipo,
                descricao,
                maquinaNome: kbMaquina,
                diasIntervalo: diasInt
            });
            setKbTipo('');
            setKbOutros('');
            setKbMaquina('');
            setKbDias('');
            setToastMsg('Rotina criada. O cartão entra no quadro do setor da máquina, no vencimento.');
            setTimeout(() => setToastMsg(''), 3500);
        } catch (err) {
            setToastMsg('Erro: ' + (err?.message || 'Falha ao adicionar rotina'));
            setTimeout(() => setToastMsg(''), 3500);
        }
    };

    const etapasDisponiveisRoteiro = useMemo(
        () => listaEtapasRoteiro(configuracoesGlobais?.etapasPersonalizadas || [], maquinas),
        [configuracoesGlobais?.etapasPersonalizadas, maquinas],
    );

    const inputClasses = "w-full px-3 py-1.5 border border-[#262A33] rounded-[7px] focus:outline-none focus:border-kanban-amber text-[#E7E9ED] text-[13px] font-medium bg-[#111318] placeholder-[#565B68] transition-colors";
    const titleClasses = "block text-[10.5px] font-semibold uppercase tracking-wider text-[#7B808F] mb-1.5";
    const cardClasses = "bg-[#181B22] rounded-[10px] border border-[#262A33] overflow-hidden";
    const headerClasses = "bg-[#1F232B]/70 px-4 py-2.5 border-b border-[#262A33] flex items-center justify-between gap-2";

    return (
        <div className="max-w-6xl mx-auto space-y-4 pb-10">
            {/* Header da Página */}
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 border-b border-[#262A33] pb-3">
                <div>
                    <h2 className="font-['Space_Grotesk'] text-lg font-semibold text-[#E7E9ED] flex items-center gap-2">
                        <Settings2 className="w-4 h-4 text-kanban-amber" />
                        Configurações da fábrica
                    </h2>
                    <p className="text-[#7B808F] mt-0.5 text-xs">
                        Parâmetros de custos, máquinas CNC/EDM/Torno, equipe e rotinas de manutenção.
                    </p>
                </div>

                {/* Seletor de Abas */}
                <div className="grid grid-cols-2 sm:flex sm:items-center gap-1 p-1 bg-[#111318] border border-[#262A33] rounded-[8px]">
                    {[
                        { id: 'geral', label: 'Fábrica & Custos', icon: DollarSign },
                        { id: 'recursos', label: 'Máquinas', icon: Cpu },
                        { id: 'equipe', label: 'Equipe & Acessos', icon: Users },
                    ].map(tab => {
                        const Icon = tab.icon;
                        const active = activeTab === tab.id;
                        return (
                            <button
                                key={tab.id}
                                onClick={() => setActiveTab(tab.id)}
                                className={`flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-[6px] text-xs font-medium transition-all whitespace-nowrap cursor-pointer ${
                                    active
                                        ? 'bg-kanban-amber text-[#111318] font-semibold'
                                        : 'text-[#7B808F] hover:text-[#E7E9ED] hover:bg-[#181B22]'
                                }`}
                            >
                                <Icon className="w-3.5 h-3.5" />
                                {tab.label}
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* ========== ABA 1: GERAL & CUSTOS ========== */}
            {activeTab === 'geral' && (
                <div className="space-y-4 animate-modal-in">
                    {/* Custos Hora */}
                    <div className={cardClasses}>
                        <div className={headerClasses}>
                            <div className="flex items-center gap-2">
                                <DollarSign className="text-[#4A9D74] w-4 h-4" />
                                <h3 className="text-[13px] font-semibold text-[#E7E9ED]">Valor hora por setor (R$/h)</h3>
                            </div>
                            <span className="text-[10px] font-mono bg-[rgba(74,157,116,0.1)] text-[#4A9D74] px-2 py-0.5 rounded border border-[#4A9D74]/30 font-semibold">
                                OPCIONAL
                            </span>
                        </div>
                        <div className="p-4">
                            <form onSubmit={handleSalvarCustoHora} className="space-y-4">
                                <p className="text-xs text-[#7B808F]">
                                    Valores padrão por setor (opcionais — deixe vazio ou 0 para trabalhar só com horas). Máquinas com custo/h próprio em Máquinas &amp; CAM sobrescrevem este padrão.
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-xl">
                                    <div className="bg-[#111318]/70 p-3 rounded-[8px] border border-[#262A33]">
                                        <label className={titleClasses}>Usinagem CNC (R$/h)</label>
                                        <div className="relative">
                                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#7B808F] font-mono text-xs">R$</span>
                                            <input
                                                type="number"
                                                min="0"
                                                step="0.01"
                                                placeholder="0,00"
                                                value={custoHoraCncLocal}
                                                onChange={e => setCustoHoraCncLocal(e.target.value)}
                                                className={`${inputClasses} pl-8 font-mono tabular-nums`}
                                            />
                                        </div>
                                    </div>

                                    <div className="bg-[#111318]/70 p-3 rounded-[8px] border border-[#262A33]">
                                        <label className={titleClasses}>Eletroerosão a Fio (R$/h)</label>
                                        <div className="relative">
                                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#4A9D74] font-mono text-xs">R$</span>
                                            <input
                                                type="number"
                                                min="0"
                                                step="0.01"
                                                placeholder="0,00"
                                                value={custoHoraEdmLocal}
                                                onChange={e => setCustoHoraEdmLocal(e.target.value)}
                                                className={`${inputClasses} pl-8 font-mono tabular-nums`}
                                            />
                                        </div>
                                    </div>
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#565B68]">
                                        <span>Serviço externo não soma hora interna.</span>
                                        <button
                                            type="button"
                                            onClick={() => setActiveTab('recursos')}
                                            className="text-[#D97D3D] hover:underline font-medium cursor-pointer"
                                        >
                                            Definir valor por máquina (ex.: Retífica / Fresadora) →
                                        </button>
                                    </div>
                                    <Button type="submit" variant="primary" size="sm" className="px-4">
                                        Salvar valor hora
                                    </Button>
                                </div>
                            </form>
                        </div>
                    </div>

                    <div className={cardClasses}>
                        <div className={headerClasses}>
                            <div className="flex items-center gap-2">
                                <Layers className="text-[#D97D3D] w-4 h-4" />
                                <h3 className="text-[13px] font-semibold text-[#E7E9ED]">Etapas do roteiro da peça</h3>
                            </div>
                            <span className="text-[10px] font-mono bg-[rgba(217,125,61,0.1)] text-[#D97D3D] px-2 py-0.5 rounded border border-[#D97D3D]/30 font-semibold">
                                CAMINHO
                            </span>
                        </div>
                        <div className="p-4">
                            {(() => {
                                const etapasKanban = etapasDisponiveisRoteiro.filter((et) => et.geraCartao !== false);
                                const etapasChecklist = etapasDisponiveisRoteiro.filter((et) => et.geraCartao === false);
                                return (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                        {/* Coluna 1: Etapas que geram cartão no Kanban */}
                                        <div className="rounded-[8px] border border-[#262A33] bg-[#111318]/60 p-3.5 space-y-2.5">
                                            <div>
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#D97D3D]">
                                                        Geram cartão no Kanban
                                                    </span>
                                                    <span className="text-[10px] font-mono text-[#565B68]">{etapasKanban.length}</span>
                                                </div>
                                                <p className="text-[11px] text-[#7B808F] mt-0.5">
                                                    Entram no quadro do setor com apontamento de horas e máquina.
                                                </p>
                                            </div>
                                            <div className="flex flex-wrap gap-1.5">
                                                {etapasKanban.map((et) => (
                                                    <span
                                                        key={et.id}
                                                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] border text-xs font-medium ${
                                                            et.convencionalMaquina
                                                                ? 'border-[#5B8DEF]/35 bg-[rgba(91,141,239,0.08)] text-[#E7E9ED]'
                                                                : 'border-[#D97D3D]/35 bg-[rgba(217,125,61,0.08)] text-[#E7E9ED]'
                                                        }`}
                                                    >
                                                        <span>{et.label}</span>
                                                        {et.convencionalMaquina && (
                                                            <span className="text-[9.5px] uppercase tracking-wider text-[#8AB4F8]">Conv.</span>
                                                        )}
                                                    </span>
                                                ))}
                                            </div>
                                        </div>

                                        {/* Coluna 2: Etapas apenas de checklist */}
                                        <div className="rounded-[8px] border border-[#262A33] bg-[#111318]/60 p-3.5 space-y-2.5 flex flex-col justify-between">
                                            <div className="space-y-2.5">
                                                <div>
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9DA2AE]">
                                                            Apenas checklist no caminho
                                                        </span>
                                                        <span className="text-[10px] font-mono text-[#565B68]">{etapasChecklist.length}</span>
                                                    </div>
                                                    <p className="text-[11px] text-[#7B808F] mt-0.5">
                                                        Passo visual na ficha da peça (sem criar cartão no quadro).
                                                    </p>
                                                </div>
                                                <div className="flex flex-wrap gap-1.5">
                                                    {etapasChecklist.map((et) => (
                                                        <span
                                                            key={et.id}
                                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] border border-[#262A33] bg-[#181B22] text-xs font-medium text-[#B4B9C5]"
                                                        >
                                                            <span>{et.label}</span>
                                                            {et.personalizada && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => salvarEtapasPersonalizadas(
                                                                        (configuracoesGlobais.etapasPersonalizadas || []).filter((x) => x.id !== et.id)
                                                                    )}
                                                                    className="ml-0.5 text-[#565B68] hover:text-[#C85558] cursor-pointer"
                                                                    title={`Remover ${et.label}`}
                                                                >
                                                                    <Trash2 className="w-3 h-3" />
                                                                </button>
                                                            )}
                                                        </span>
                                                    ))}
                                                </div>
                                            </div>

                                            <form
                                                className="flex items-center gap-2 pt-2 border-t border-[#262A33]/80"
                                                onSubmit={(e) => {
                                                    e.preventDefault();
                                                    const nome = novaEtapaCfg.trim();
                                                    if (!nome) return;
                                                    const lista = configuracoesGlobais?.etapasPersonalizadas || [];
                                                    if (lista.some((x) => x.label.toLowerCase() === nome.toLowerCase())) {
                                                        setNovaEtapaCfg('');
                                                        return;
                                                    }
                                                    let id = slugEtapaPersonalizada(nome);
                                                    if (lista.some((x) => x.id === id)) id = `${id}_${Date.now().toString(36).slice(-4)}`;
                                                    salvarEtapasPersonalizadas([...lista, { id, label: nome, kind: 'marco', geraCartao: false }]);
                                                    setNovaEtapaCfg('');
                                                }}
                                            >
                                                <input
                                                    value={novaEtapaCfg}
                                                    onChange={(e) => setNovaEtapaCfg(e.target.value)}
                                                    placeholder="Nova etapa, ex.: Polimento"
                                                    className={`${inputClasses} flex-1 min-w-0`}
                                                />
                                                <Button type="submit" variant="primary" size="sm" className="px-3 shrink-0">
                                                    <Plus className="w-3.5 h-3.5 mr-1 inline" /> Adicionar
                                                </Button>
                                            </form>
                                        </div>
                                    </div>
                                );
                            })()}
                        </div>
                    </div>

                    {/* Turnos */}
                    <div className={cardClasses}>
                        <div className={headerClasses}>
                            <div className="flex items-center gap-3">
                                <Clock className="text-[#7B808F] w-5 h-5" />
                                <h3 className="text-sm font-semibold text-white">Dimensionamento de Turnos</h3>
                            </div>
                        </div>
                        <div className="p-4">
                            <form onSubmit={handleSalvarTurnos} className="space-y-6">
                                <div className="flex gap-3 items-end bg-[#111318]/80 p-4 border border-[#262A33]/80 rounded-xl">
                                    <div className="flex-1">
                                        <label className={titleClasses}>Adicionar Novo Turno</label>
                                        <input
                                            type="text"
                                            value={novoTurnoNome}
                                            onChange={e => setNovoTurnoNome(e.target.value)}
                                            onKeyDown={e => {
                                                if (e.key === 'Enter') {
                                                    e.preventDefault();
                                                    handleAddTurno(e);
                                                }
                                            }}
                                            placeholder="Ex: Turno da Noite"
                                            className={inputClasses}
                                        />
                                    </div>
                                    <Button
                                        type="button"
                                        onClick={handleAddTurno}
                                        variant="primary"
                                        size="sm"
                                        className="px-3.5 shrink-0"
                                        disabled={!novoTurnoNome.trim()}
                                    >
                                        <Plus className="w-5 h-5" />
                                    </Button>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                                    {turnosLocal.map((turno, index) => (
                                        <div key={turno.id} className="bg-[#111318]/80 p-4 border border-[#262A33]/80 rounded-xl relative group">
                                            <div className="flex items-center justify-between mb-3">
                                                <input
                                                    type="text"
                                                    value={turno.nome}
                                                    onChange={(e) => handleTurnoChange(index, 'nome', e.target.value)}
                                                    className="font-semibold text-white bg-transparent border-b border-transparent hover:border-[#333844] focus:border-kanban-amber focus:outline-none px-1 text-sm w-2/3"
                                                />
                                                {turnosLocal.length > 1 && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRemoveTurno(turno.id)}
                                                        className="text-[#565B68] hover:text-[#C85558] transition-colors p-1"
                                                        title="Remover Turno"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                )}
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <div className="flex-1">
                                                    <label className="block text-[10px] font-semibold text-[#565B68] uppercase tracking-widest mb-1">Início</label>
                                                    <input
                                                        type="time"
                                                        value={turno.inicio}
                                                        onChange={(e) => handleTurnoChange(index, 'inicio', e.target.value)}
                                                        className="w-full p-2 border border-[#262A33] rounded-lg text-[#E7E9ED] text-xs font-bold bg-[#181B22] focus:border-kanban-amber outline-none"
                                                        required
                                                    />
                                                </div>
                                                <span className="text-[#565B68] font-bold mt-4">-</span>
                                                <div className="flex-1">
                                                    <label className="block text-[10px] font-semibold text-[#565B68] uppercase tracking-widest mb-1">Fim</label>
                                                    <input
                                                        type="time"
                                                        value={turno.fim}
                                                        onChange={(e) => handleTurnoChange(index, 'fim', e.target.value)}
                                                        className="w-full p-2 border border-[#262A33] rounded-lg text-[#E7E9ED] text-xs font-bold bg-[#181B22] focus:border-kanban-amber outline-none"
                                                        required
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                <div className="flex justify-end pt-2">
                                    <Button type="submit" variant="primary" size="sm">
                                        Salvar Turnos
                                    </Button>
                                </div>
                            </form>
                        </div>
                    </div>

                    {/* Dados de demonstração para validar gráficos e telas */}
                    <div className={cardClasses}>
                        <div className={headerClasses}>
                            <div className="flex items-center gap-3">
                                <Sparkles className="text-kanban-amber w-5 h-5" />
                                <div>
                                    <h3 className="text-sm font-semibold text-white">Dados de demonstração (testar gráficos)</h3>
                                    <p className="text-xs text-[#7B808F]">
                                        Cria O.S., moldes, máquinas, pausas, refugo, insumos e ferramental fictícios marcados com <code className="font-mono text-[#D97D3D]">[DEMO]</code>.
                                    </p>
                                </div>
                            </div>
                        </div>
                        <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <p className="text-xs text-[#9DA2AE] max-w-2xl leading-relaxed">
                                Ideal para visualizar todos os indicadores (OTD, Composição do Lead Time, Evolução de produção, Margem, Pausas, Quebras e Máquinas ao vivo) sem afetar seus registros reais. Quando terminar, clique em <strong>Limpar dados [DEMO]</strong> para apagar somente os itens de teste.
                            </p>
                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                                <Button
                                    type="button"
                                    variant="primary"
                                    size="sm"
                                    disabled={demoBusy}
                                    onClick={handlePreencherDemo}
                                >
                                    <Database className="w-4 h-4 mr-1.5" />
                                    {demoBusy ? 'Processando…' : (temDemo ? 'Recriar dados de exemplo' : 'Preencher dados de exemplo')}
                                </Button>
                                {temDemo && (
                                    <>
                                        {onNavigate && (
                                            <Button
                                                type="button"
                                                variant="secondary"
                                                size="sm"
                                                disabled={demoBusy}
                                                onClick={() => onNavigate('dashboard')}
                                            >
                                                Ver Indicadores
                                            </Button>
                                        )}
                                        <Button
                                            type="button"
                                            variant="danger"
                                            size="sm"
                                            disabled={demoBusy}
                                            onClick={() => setConfirmacao({
                                                title: 'Limpar dados de demonstração',
                                                description: 'Tem certeza que deseja apagar todos os registros marcados com [DEMO]',
                                                warning: 'Seus registros reais não serão afetados.',
                                                confirmLabel: 'Limpar dados [DEMO]',
                                                onConfirm: handleLimparDemo,
                                            })}
                                        >
                                            <Trash2 className="w-4 h-4 mr-1.5" />
                                            Limpar dados [DEMO]
                                        </Button>
                                    </>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* ========== ABA 2: MÁQUINAS ========== */}
            {activeTab === 'recursos' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 animate-modal-in">
                    {/* Máquinas */}
                    <div className={`${cardClasses} lg:col-span-12`}>
                        <div className={headerClasses}>
                            <div className="flex items-center gap-2">
                                <Monitor className="text-[#9DA2AE] w-4 h-4" />
                                <div>
                                    <h3 className="text-[13px] font-semibold text-[#E7E9ED]">Máquinas do Parque Fabril</h3>
                                    <p className="text-[11px] text-[#7B808F]">
                                        {maquinas.length} cadastradas · máquinas convencionais entram automaticamente no caminho da peça
                                    </p>
                                </div>
                            </div>
                        </div>

                        <div className="p-4 space-y-4">
                            <form onSubmit={handleAddMaquina} className="space-y-3 bg-[#111318]/70 p-3.5 border border-[#262A33] rounded-[8px]">
                                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                                    <div className="sm:col-span-7">
                                        <label className={titleClasses}>Identificação da Máquina *</label>
                                        <input
                                            type="text"
                                            value={novaMaquinaNome}
                                            onChange={e => setNovaMaquinaNome(e.target.value)}
                                            placeholder="Ex: ROMI D800, Cut 20, Retífica Plana"
                                            className={inputClasses}
                                        />
                                    </div>
                                    <div className="sm:col-span-5">
                                        <label className={titleClasses}>Setor *</label>
                                        <AppSelect
                                            value={novaMaquinaSetor}
                                            onChange={e => {
                                                const s = e.target.value;
                                                setNovaMaquinaSetor(s);
                                                setNovaMaquinaNoturno(s === 'CNC' || s === 'EDM_FIO');
                                            }}
                                            className={inputClasses}
                                        >
                                            <option value="CNC">Centro CNC</option>
                                            <option value="EDM_FIO">EDM Fio</option>
                                            <option value="CONVENCIONAL">Convencional</option>
                                            <option value="TORNO">Torno CNC</option>
                                            <option value="LASER">Laser</option>
                                        </AppSelect>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                    <div>
                                        <label className={titleClasses}>Custo/h próprio</label>
                                        <div className="relative">
                                            <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#7B808F] font-mono text-[11px]">R$</span>
                                            <input
                                                type="number"
                                                min="0"
                                                step="0.01"
                                                value={novaMaquinaCusto}
                                                onChange={e => setNovaMaquinaCusto(e.target.value)}
                                                placeholder="Padrão setor"
                                                className={`${inputClasses} pl-8 font-mono tabular-nums`}
                                            />
                                        </div>
                                    </div>
                                    <div>
                                        <label className={titleClasses}>Capacidade (h/dia)</label>
                                        <input
                                            type="number"
                                            min="1"
                                            max="24"
                                            step="0.5"
                                            value={novaMaquinaCap}
                                            onChange={e => setNovaMaquinaCap(e.target.value)}
                                            placeholder="8"
                                            className={`${inputClasses} font-mono tabular-nums`}
                                        />
                                    </div>
                                    <div>
                                        <label className={titleClasses}>Especificação</label>
                                        <input
                                            type="text"
                                            value={novaMaquinaEsp}
                                            onChange={e => setNovaMaquinaEsp(e.target.value)}
                                            placeholder="Ex: 600×400 · BT40"
                                            className={inputClasses}
                                        />
                                    </div>
                                </div>

                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
                                    <label className="inline-flex items-center gap-2 text-xs text-[#9DA2AE] cursor-pointer select-none">
                                        <input
                                            type="checkbox"
                                            checked={novaMaquinaNoturno}
                                            onChange={e => setNovaMaquinaNoturno(e.target.checked)}
                                            className="w-3.5 h-3.5 rounded accent-[#D97D3D]"
                                        />
                                        <span>Pode rodar corte noturno (sem operador)</span>
                                    </label>
                                    <Button
                                        type="submit"
                                        variant="primary"
                                        size="sm"
                                        className="px-3.5 w-full sm:w-auto shrink-0"
                                    >
                                        <Plus className="w-3.5 h-3.5 mr-1 inline" /> Adicionar máquina
                                    </Button>
                                </div>
                            </form>

                            <div className="space-y-2.5">
                                <h4 className="text-xs font-semibold text-[#565B68] uppercase tracking-widest">Máquinas Ativas</h4>
                                <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1 custom-scrollbar">
                                    {maquinas.map((m) => (
                                        <div key={m.id} className="flex items-start justify-between gap-2 bg-[#111318]/80 px-4 py-3 border border-[#262A33]/80 rounded-xl group hover:border-[#333844] transition-colors">
                                            <div className="min-w-0 flex-1 space-y-1">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <p className="font-bold text-sm text-white">{m.nome}</p>
                                                    <span className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded-md border ${
                                                        m.setor === 'EDM_FIO'
                                                            ? 'bg-[rgba(74,157,116,0.1)] border-[#4A9D74]/40 text-[#4A9D74]'
                                                            : m.setor === 'CONVENCIONAL'
                                                                ? 'bg-[rgba(91,141,239,0.12)] border-[#5B8DEF]/40 text-[#8AB4F8]'
                                                                : m.setor === 'TORNO'
                                                                    ? 'bg-amber-950/80 border-amber-500/50 text-[#D97D3D]'
                                                                    : 'bg-[rgba(123,128,143,0.12)] border-[#7B808F]/40 text-[#9DA2AE]'
                                                    }`}>
                                                        {m.setor === 'EDM_FIO' ? 'EDM Fio' : m.setor === 'CONVENCIONAL' ? 'Convencional' : m.setor === 'TORNO' ? 'Torno' : m.setor === 'LASER' ? 'Laser' : 'CNC'}
                                                    </span>
                                                    {m.roda_noturno && (
                                                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded border border-[#D97D3D]/35 bg-[#D97D3D]/10 text-[#D97D3D]" title="Opera sem operador no turno noturno">
                                                            <Moon className="w-2.5 h-2.5" /> Noturno
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[#7B808F]">
                                                    <span className="font-mono">{m.horas_disponiveis_dia ?? 8}h/dia</span>
                                                    <span>
                                                        {m.custo_hora ? <strong className="text-[#4A9D74] font-mono">R$ {Number(m.custo_hora).toFixed(2)}/h</strong> : 'Tarifa do setor'}
                                                    </span>
                                                    {m.especificacao && <span className="text-[#9DA2AE] truncate">{m.especificacao}</span>}
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-1 shrink-0">
                                                <button
                                                    type="button"
                                                    onClick={() => abrirEditarMaquina(m)}
                                                    className="text-[#7B808F] hover:text-kanban-amber p-1.5 rounded-lg transition-colors cursor-pointer"
                                                    title="Editar máquina (setor, custo/h, capacidade, especificação)"
                                                >
                                                    <Pencil className="w-4 h-4" />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setConfirmacao({
                                                        title: 'Remover máquina',
                                                        description: 'Tem certeza que deseja remover a máquina',
                                                        itemName: m.nome,
                                                        warning: 'O histórico de O.S. já concluídas nesta máquina é preservado.',
                                                        confirmLabel: 'Remover máquina',
                                                        onConfirm: () => removerComAviso(() => removeMaquina(m.id), 'máquina'),
                                                    })}
                                                    className="text-[#565B68] hover:text-[#C85558] p-1.5 rounded-lg transition-colors cursor-pointer"
                                                    title="Remover máquina"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            </div>
                                        </div>
                                    ))}

                                    {maquinas.length === 0 && (
                                        <p className="text-xs text-[#565B68] border border-dashed border-[#262A33] rounded-xl py-6 text-center">Nenhuma máquina cadastrada.</p>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Rotinas de manutenção por máquina (integrado em Máquinas) */}
                    <div className={`${cardClasses} lg:col-span-12`}>
                        <div className={headerClasses}>
                            <div className="flex items-center gap-2">
                                <Wrench className="text-[#4A9D74] w-4 h-4" />
                                <div>
                                    <h3 className="text-[13px] font-semibold text-[#E7E9ED]">Rotinas de manutenção por máquina</h3>
                                    <p className="text-[11px] text-[#7B808F]">
                                        No vencimento, gera um cartão automático no quadro do setor da máquina ({kanbansAutomaticos.length} ativa{kanbansAutomaticos.length === 1 ? '' : 's'}).
                                    </p>
                                </div>
                            </div>
                        </div>

                        <div className="p-4 space-y-4">
                            <form onSubmit={handleAddKanbanAuto} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end bg-[#111318]/70 p-3.5 border border-[#262A33] rounded-[8px]">
                                <div className="sm:col-span-3">
                                    <label className={titleClasses}>Máquina</label>
                                    <AppSelect
                                        value={kbMaquina}
                                        onChange={(e) => {
                                            const nome = e.target.value;
                                            setKbMaquina(nome);
                                            const setor = (maquinas || []).find((m) => m.nome === nome)?.setor || 'CNC';
                                            const ids = rotinasParaSetor(setor).map((r) => r.id);
                                            if (kbTipo && !ids.includes(kbTipo)) {
                                                setKbTipo('');
                                                setKbDias('');
                                            }
                                        }}
                                        className={inputClasses}
                                        required
                                    >
                                        <option value="">Selecione a máquina…</option>
                                        {maquinasPorSetor.map((g) => (
                                            <optgroup key={g.setor} label={g.label}>
                                                {g.maquinas.map((m) => (
                                                    <option key={m.id} value={m.nome}>{m.nome}</option>
                                                ))}
                                            </optgroup>
                                        ))}
                                    </AppSelect>
                                </div>

                                <div className="sm:col-span-3">
                                    <label className={titleClasses}>Serviço</label>
                                    <AppSelect
                                        value={kbTipo}
                                        onChange={(e) => {
                                            const id = e.target.value;
                                            setKbTipo(id);
                                            const r = rotinaPorId(id, setorRotina);
                                            if (r?.dias) setKbDias(String(r.dias));
                                        }}
                                        className={inputClasses}
                                        required
                                        disabled={!kbMaquina}
                                    >
                                        <option value="" disabled>{kbMaquina ? 'Selecione o serviço…' : 'Escolha a máquina'}</option>
                                        {opcoesRotina.map((r) => (
                                            <option key={r.id} value={r.id}>{r.label}</option>
                                        ))}
                                    </AppSelect>
                                </div>

                                <div className="sm:col-span-2">
                                    <label className={titleClasses}>A cada</label>
                                    <div className="relative">
                                        <input
                                            type="number"
                                            value={kbDias}
                                            onChange={(e) => setKbDias(e.target.value)}
                                            min="1"
                                            className={`${inputClasses} pr-11 font-mono tabular-nums`}
                                            placeholder="30"
                                            required
                                        />
                                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#565B68] text-[11px]">dias</span>
                                    </div>
                                </div>

                                <div className="sm:col-span-4 flex items-end gap-2">
                                    <div className="flex-1 min-w-0">
                                        <label className={titleClasses}>{kbTipo === 'outros' ? 'Descrição' : 'Obs. (opcional)'}</label>
                                        <input
                                            type="text"
                                            value={kbOutros}
                                            onChange={(e) => setKbOutros(e.target.value)}
                                            className={inputClasses}
                                            placeholder={kbTipo === 'outros' ? 'Ex: troca de encoder' : 'Detalhe opcional'}
                                            required={kbTipo === 'outros'}
                                        />
                                    </div>
                                    <Button type="submit" variant="primary" size="sm" className="px-3.5 shrink-0">
                                        <Plus className="w-3.5 h-3.5 mr-1 inline" /> Criar
                                    </Button>
                                </div>
                            </form>

                            {kanbansAutomaticos.length > 0 ? (
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                                    {kanbansAutomaticos.map((kb) => {
                                        const maq = (maquinas || []).find((m) => m.nome === kb.maquinaNome);
                                        const setor = maq?.setor || null;
                                        return (
                                            <div key={kb.id} className="flex items-start justify-between gap-2 bg-[#111318]/80 px-3.5 py-2.5 border border-[#262A33] rounded-[8px] hover:border-[#333844] transition-colors">
                                                <div className="min-w-0 space-y-1">
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        <span className="inline-flex items-center gap-1 bg-kanban-teal/10 text-[#4A9D74] border border-[#4A9D74]/25 text-[10px] font-semibold px-1.5 py-0.5 rounded uppercase tracking-wider">
                                                            <RefreshCw className="w-2.5 h-2.5" /> {kb.diasIntervalo}d
                                                        </span>
                                                        {setor && (
                                                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded uppercase tracking-wider border border-[#262A33] text-[#9DA2AE]">
                                                                {rotuloSetorMaquina(setor)}
                                                            </span>
                                                        )}
                                                    </div>
                                                    <p className="font-semibold text-[13px] text-[#E7E9ED] leading-snug truncate">{kb.descricao}</p>
                                                    <p className="text-[11px] text-[#7B808F] flex items-center gap-1 truncate">
                                                        <Monitor className="w-3 h-3 text-[#565B68] shrink-0" />
                                                        {kb.maquinaNome || 'Máquina não definida'}
                                                    </p>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => setConfirmacao({
                                                        title: 'Remover rotina de manutenção',
                                                        description: 'Tem certeza que deseja remover a rotina',
                                                        itemName: kb.descricao,
                                                        confirmLabel: 'Remover rotina',
                                                        onConfirm: () => removerComAviso(() => removeKanbanAutomatico(kb.id), 'rotina'),
                                                    })}
                                                    className="text-[#565B68] hover:text-[#C85558] p-1 rounded cursor-pointer shrink-0"
                                                    title="Remover rotina"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        );
                                    })}
                                </div>
                            ) : (
                                <p className="text-xs text-[#565B68] border border-dashed border-[#262A33] rounded-[8px] text-center py-4">
                                    Nenhuma rotina cadastrada (ex.: preventiva CNC, resina do fio, lubrificação).
                                </p>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* ========== ABA 3: EQUIPE & ACESSOS ========== */}
            {activeTab === 'equipe' && (
                <div className="space-y-4 animate-modal-in">
                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                        {/* Operadores do Chão de Fábrica */}
                        <div className={cardClasses}>
                            <div className={headerClasses}>
                                <div className="flex items-center gap-2">
                                    <Users className="text-kanban-amber w-4 h-4" />
                                    <div>
                                        <h3 className="text-[13px] font-semibold text-[#E7E9ED]">Operadores de Chão de Fábrica</h3>
                                        <p className="text-[11px] text-[#7B808F]">Usado na assinatura de setup, troca e inspeções</p>
                                    </div>
                                </div>
                            </div>

                            <div className="p-4 space-y-4">
                                <form onSubmit={handleAddOperador} className="space-y-2.5 bg-[#111318]/70 p-3.5 border border-[#262A33] rounded-[8px]">
                                    <label className={titleClasses}>Nome e Setor do Operador</label>
                                    <div className="flex flex-col sm:flex-row gap-2">
                                        <input
                                            type="text"
                                            value={novoOperador}
                                            onChange={e => setNovoOperador(e.target.value)}
                                            placeholder="Ex: Pedro Oliveira"
                                            className={inputClasses}
                                        />
                                        <AppSelect
                                            value={novoOperadorSetor}
                                            onChange={e => setNovoOperadorSetor(e.target.value)}
                                            className={inputClasses + " sm:w-44"}
                                        >
                                            <option value="TODOS">Toda Fábrica</option>
                                            <option value="CNC">Centro CNC</option>
                                            <option value="EDM_FIO">EDM Fio</option>
                                            <option value="CONVENCIONAL">Convencional</option>
                                            <option value="TORNO">Torno CNC</option>
                                        </AppSelect>
                                        <Button
                                            type="submit"
                                            variant="primary"
                                            size="sm"
                                            className="px-3.5 shrink-0"
                                        >
                                            <Plus className="w-4 h-4" />
                                        </Button>
                                    </div>
                                </form>

                                <div className="space-y-2">
                                    <h5 className="text-[10px] font-semibold text-[#565B68] uppercase tracking-widest">
                                        Operadores Registrados ({operadores.length})
                                    </h5>
                                    <div className="max-h-[300px] overflow-y-auto pr-1 space-y-1.5 custom-scrollbar">
                                        {operadores.map((op) => (
                                            <div key={op.id} className="flex items-center justify-between bg-[#111318]/80 px-3.5 py-2 border border-[#262A33] rounded-[8px] group hover:border-[#333844] transition-colors">
                                                <div className="flex items-center gap-2.5">
                                                    <span className="font-semibold text-[13px] text-[#E7E9ED]">{op.nome}</span>
                                                    <span className={`text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded border ${
                                                        op.setor === 'EDM_FIO' 
                                                            ? 'bg-[rgba(74,157,116,0.1)] border-[#4A9D74]/40 text-[#4A9D74]' 
                                                            : op.setor === 'CONVENCIONAL'
                                                            ? 'bg-[rgba(91,141,239,0.1)] border-[#5B8DEF]/35 text-[#8AB4F8]'
                                                            : op.setor === 'TORNO'
                                                            ? 'bg-amber-950/80 border-amber-500/50 text-[#D97D3D]'
                                                            : op.setor === 'CNC'
                                                            ? 'bg-[rgba(123,128,143,0.12)] border-[#7B808F]/40 text-[#9DA2AE]'
                                                            : 'bg-[#1F232B] border-[#333844] text-[#7B808F]'
                                                    }`}>
                                                        {op.setor === 'EDM_FIO' ? 'EDM Fio' : op.setor === 'CONVENCIONAL' ? 'Convencional' : op.setor === 'TORNO' ? 'Torno' : op.setor === 'CNC' ? 'CNC' : 'Toda Fábrica'}
                                                    </span>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => setConfirmacao({
                                                        title: 'Remover operador',
                                                        description: 'Tem certeza que deseja remover o operador',
                                                        itemName: op.nome,
                                                        confirmLabel: 'Remover operador',
                                                        onConfirm: () => removerComAviso(() => removeOperador(op.id), 'operador'),
                                                    })}
                                                    className="text-[#565B68] hover:text-[#C85558] p-1 rounded cursor-pointer transition-colors"
                                                    title="Remover nome"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        ))}

                                        {operadores.length === 0 && (
                                            <p className="text-xs text-[#565B68] italic text-center py-5 border border-dashed border-[#262A33] rounded-[8px]">Nenhum operador cadastrado.</p>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Programadores CAM (agora junto com Equipe!) */}
                        <div className={cardClasses}>
                            <div className={headerClasses}>
                                <div className="flex items-center gap-2">
                                    <Layers className="text-[#D97D3D] w-4 h-4" />
                                    <div>
                                        <h3 className="text-[13px] font-semibold text-[#E7E9ED]">Programadores CAM</h3>
                                        <p className="text-[11px] text-[#7B808F]">
                                            {programadores.length} programadores cadastrados
                                        </p>
                                    </div>
                                </div>
                            </div>

                            <div className="p-4 space-y-4">
                                <form onSubmit={handleAddProgramador} className="space-y-2.5 bg-[#111318]/70 p-3.5 border border-[#262A33] rounded-[8px]">
                                    <label className={titleClasses}>Nome e Setor do Programador</label>
                                    <div className="flex flex-col sm:flex-row gap-2">
                                        <input
                                            type="text"
                                            value={novoProgramador}
                                            onChange={e => setNovoProgramador(e.target.value)}
                                            placeholder="Ex: Roberto CAM"
                                            className={inputClasses}
                                        />
                                        <AppSelect
                                            value={novoProgramadorSetor}
                                            onChange={e => setNovoProgramadorSetor(e.target.value)}
                                            className={inputClasses + " sm:w-44"}
                                        >
                                            <option value="CNC">CNC</option>
                                            <option value="EDM_FIO">EDM Fio</option>
                                            <option value="TORNO">Torno</option>
                                            <option value="TODOS">Toda Fábrica</option>
                                        </AppSelect>
                                        <Button type="submit" variant="primary" size="sm" className="px-3.5 shrink-0">
                                            <Plus className="w-4 h-4" />
                                        </Button>
                                    </div>
                                </form>

                                <div className="space-y-2">
                                    <h5 className="text-[10px] font-semibold text-[#565B68] uppercase tracking-widest">
                                        Programadores Ativos ({programadores.length})
                                    </h5>
                                    <div className="max-h-[300px] overflow-y-auto pr-1 space-y-1.5 custom-scrollbar">
                                        {programadores.map((prog) => (
                                            <div key={prog.id} className="flex items-center justify-between bg-[#111318]/80 px-3.5 py-2 border border-[#262A33] rounded-[8px] group hover:border-[#333844] transition-colors">
                                                <div className="flex items-center gap-2.5">
                                                    <span className="font-semibold text-[13px] text-[#E7E9ED]">{prog.nome}</span>
                                                    <span className={`text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded border ${
                                                        prog.setor === 'EDM_FIO' 
                                                            ? 'bg-[rgba(74,157,116,0.1)] border-[#4A9D74]/40 text-[#4A9D74]' 
                                                            : prog.setor === 'TORNO'
                                                            ? 'bg-amber-950/80 border-amber-500/50 text-[#D97D3D]'
                                                            : prog.setor === 'CNC'
                                                            ? 'bg-[rgba(123,128,143,0.12)] border-[#7B808F]/40 text-[#9DA2AE]'
                                                            : 'bg-[#1F232B] border-[#333844] text-[#7B808F]'
                                                    }`}>
                                                        {prog.setor === 'EDM_FIO' ? 'EDM Fio' : prog.setor === 'TORNO' ? 'Torno' : prog.setor === 'CNC' ? 'CNC' : 'Toda Fábrica'}
                                                    </span>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => setConfirmacao({
                                                        title: 'Remover programador',
                                                        description: 'Tem certeza que deseja remover o programador',
                                                        itemName: prog.nome,
                                                        confirmLabel: 'Remover programador',
                                                        onConfirm: () => removerComAviso(() => removeProgramador(prog.id), 'programador'),
                                                    })}
                                                    className="text-[#565B68] hover:text-[#C85558] p-1 rounded cursor-pointer transition-colors"
                                                    title="Remover programador"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        ))}

                                        {programadores.length === 0 && (
                                            <p className="text-xs text-[#565B68] italic text-center py-5 border border-dashed border-[#262A33] rounded-[8px]">Nenhum programador cadastrado.</p>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                        {/* PIN Master & Link de Entrada */}
                        <div className={cardClasses}>
                            <div className={headerClasses}>
                                <div className="flex items-center gap-3">
                                    <Zap className="text-[#D97D3D] w-5 h-5" />
                                    <div>
                                        <h3 className="text-sm font-semibold text-white">Terminais de Fábrica & PIN</h3>
                                        <p className="text-xs font-bold text-[#565B68]">Acesso simplificado sem necessidade de senha</p>
                                    </div>
                                </div>
                            </div>

                            <div className="p-6 space-y-6">
                                <div className="bg-[#111318]/80 p-4 rounded-xl border border-[#262A33]/80 space-y-2">
                                    <p className="text-[10px] font-bold text-[#7B808F] uppercase tracking-widest">
                                        Link de Entrada Direta para Terminais
                                    </p>
                                    <div className="flex items-center gap-2">
                                        <code className="text-xs text-kanban-blue font-mono truncate select-all flex-1 bg-[#181B22] p-2.5 rounded-lg border border-[#262A33]">
                                            {`${window.location.origin}/join/${codigoConvite}`}
                                        </code>
                                        <button
                                            onClick={() => {
                                                navigator.clipboard.writeText(`${window.location.origin}/join/${codigoConvite}`);
                                                setToastMsg('Link copiado!');
                                                setTimeout(() => setToastMsg(''), 2000);
                                            }}
                                            className="p-2.5 bg-[#1F232B] hover:bg-[#333844] rounded-lg text-[#E7E9ED] hover:text-[#E7E9ED] transition-all shrink-0"
                                            title="Copiar Link"
                                        >
                                            <Copy className="w-4 h-4" />
                                        </button>
                                    </div>
                                </div>

                                <div className="bg-[#111318]/80 p-4 rounded-xl border border-[#262A33]/80 space-y-3">
                                    <label className="block text-xs font-semibold text-[#D97D3D] uppercase tracking-widest">PIN Master da Fábrica</label>
                                    <p className="text-xs text-[#7B808F]">PIN mestre da fábrica (tablets genéricos e autorizações). Convites individuais da equipe ficam abaixo — cada pessoa tem o próprio PIN.</p>
                                    <div className="flex items-center gap-3">
                                        <div className="relative flex-1">
                                            <ShieldCheck className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#D97D3D]" />
                                            <input
                                                type="text"
                                                maxLength={4}
                                                value={pinLocal}
                                                onChange={(e) => {
                                                    let val = e.target.value.replace(/\D/g, '').slice(0, 4);
                                                    setPinLocal(val);
                                                }}
                                                className="w-full bg-[#181B22] border border-[#262A33] rounded-xl py-2.5 pl-10 pr-3 text-white font-mono font-semibold text-lg tracking-[0.3em] focus:border-kanban-amber outline-none"
                                            />
                                        </div>
                                        <button
                                            type="button"
                                            onClick={async () => {
                                                try {
                                                    await salvarConfiguracoes(configuracaoDaTela());
                                                    setToastMsg('PIN Master atualizado!');
                                                    setTimeout(() => setToastMsg(''), 2500);
                                                } catch (err) {
                                                    setToastMsg('Erro ao salvar PIN: ' + err.message);
                                                    setTimeout(() => setToastMsg(''), 3500);
                                                }
                                            }}
                                            className="px-4 py-2.5 bg-kanban-amber text-[#111318] font-semibold rounded-xl text-xs uppercase tracking-widest hover:bg-[#c46d32] transition-colors shadow-sm"
                                        >
                                            Salvar PIN
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Convites sem e-mail */}
                    <div className={cardClasses}>
                        <div className={headerClasses}>
                            <div className="flex items-center gap-3">
                                <ShieldCheck className="text-[#4A9D74] w-5 h-5" />
                                <div>
                                    <h3 className="text-sm font-semibold text-white">Convites da equipe</h3>
                                    <p className="text-xs font-bold text-[#565B68]">Nome + setor. Sem e-mail: a pessoa abre o link da fábrica e digita o PIN.</p>
                                </div>
                            </div>
                        </div>

                        <div className="p-6 space-y-6">
                            <form onSubmit={handleCriarConvite} className="flex flex-col sm:flex-row gap-3 items-end bg-[#111318]/80 p-4 border border-[#262A33]/80 rounded-xl">
                                <div className="flex-1 w-full">
                                    <label className={titleClasses}>Nome da pessoa</label>
                                    <input
                                        type="text"
                                        value={conviteNome}
                                        onChange={(e) => setConviteNome(e.target.value)}
                                        placeholder="Ex: Ana Silva"
                                        className={inputClasses}
                                    />
                                </div>
                                <div className="w-full sm:w-52">
                                    <label className={titleClasses}>Setor / papel</label>
                                    <AppSelect
                                        value={convitePapel}
                                        onChange={(e) => setConvitePapel(e.target.value)}
                                        className={inputClasses}
                                    >
                                        {PAPEIS_CONVITE.map((p) => (
                                            <option key={p.id} value={p.id}>{p.label}</option>
                                        ))}
                                    </AppSelect>
                                </div>
                                <div className="w-full sm:w-36">
                                    <label className={titleClasses}>PIN (4 dígitos)</label>
                                    <div className="flex gap-1.5">
                                        <input
                                            type="text"
                                            inputMode="numeric"
                                            maxLength={4}
                                            value={convitePin}
                                            onChange={(e) => setConvitePin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                                            className={`${inputClasses} font-mono tracking-[0.25em] text-center`}
                                        />
                                        <button
                                            type="button"
                                            onClick={sugerirPinConvite}
                                            className="p-2.5 bg-[#1F232B] hover:bg-[#333844] rounded-xl text-[#E7E9ED] shrink-0"
                                            title="Sugerir outro PIN"
                                        >
                                            <RefreshCw className="w-4 h-4" />
                                        </button>
                                    </div>
                                </div>
                                <Button type="submit" variant="primary" size="sm" className="px-4 h-[44px] w-full sm:w-auto shrink-0" disabled={!conviteNome.trim() || String(convitePin).length !== 4}>
                                    <Plus className="w-5 h-5" />
                                </Button>
                            </form>

                            {pinGeradoAgora && (
                                <div className="bg-[rgba(74,157,116,0.1)] border border-[#4A9D74]/30 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
                                    <div>
                                        <p className="text-xs font-semibold text-[#4A9D74] uppercase tracking-widest">PIN deste convite — entregue agora</p>
                                        <p className="text-sm text-white mt-1">
                                            {pinGeradoAgora.nome} · {pinGeradoAgora.papel} · <span className="font-mono tracking-[0.3em] text-lg">{pinGeradoAgora.pin}</span>
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            navigator.clipboard.writeText(pinGeradoAgora.pin);
                                            setToastMsg('PIN copiado!');
                                            setTimeout(() => setToastMsg(''), 2000);
                                        }}
                                        className="px-3 py-2 bg-[#1F232B] rounded-lg text-xs font-semibold text-[#E7E9ED] flex items-center gap-2"
                                    >
                                        <Copy className="w-4 h-4" /> Copiar PIN
                                    </button>
                                </div>
                            )}

                            <div className="space-y-2">
                                {(convites || []).map((c) => {
                                    const pinAtual = pinEdicao[c.id] ?? c.pin;
                                    const pinMudou = String(pinAtual) !== String(c.pin);
                                    return (
                                    <div key={c.id} className="flex items-center justify-between gap-3 bg-[#111318]/80 px-4 py-3 border border-[#262A33]/80 rounded-xl">
                                        <div className="min-w-0">
                                            <p className="font-bold text-sm text-white truncate">{c.nome}</p>
                                            <p className="text-[10px] text-[#7B808F] uppercase tracking-widest">
                                                {rotuloPapelConvite(c)}
                                            </p>
                                        </div>
                                        <div className="flex items-center gap-2 shrink-0">
                                            <input
                                                type="text"
                                                inputMode="numeric"
                                                maxLength={4}
                                                value={pinAtual}
                                                onChange={(e) => setPinEdicao((prev) => ({ ...prev, [c.id]: e.target.value.replace(/\D/g, '').slice(0, 4) }))}
                                                className="w-[88px] bg-[#181B22] border border-[#262A33] rounded-lg py-1.5 px-2 text-white font-mono font-semibold tracking-[0.25em] text-center text-sm focus:border-kanban-amber outline-none"
                                                title="PIN editável"
                                            />
                                            {pinMudou && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleSalvarPinConvite(c)}
                                                    disabled={String(pinAtual).length !== 4}
                                                    className="px-2 py-1.5 bg-kanban-amber text-[#111318] text-[10px] font-semibold uppercase rounded-lg disabled:opacity-40"
                                                >
                                                    Salvar
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() => setConfirmacao({
                                                    title: 'Revogar convite',
                                                    description: 'Tem certeza que deseja revogar o acesso de',
                                                    itemName: c.nome,
                                                    confirmLabel: 'Revogar acesso',
                                                    onConfirm: async () => {
                                                        try {
                                                            await revogarConvite(c.id);
                                                            setToastMsg('Convite revogado.');
                                                        } catch (err) {
                                                            setToastMsg('Erro: ' + err.message);
                                                        }
                                                        setTimeout(() => setToastMsg(''), 2500);
                                                    },
                                                })}
                                                className="p-1.5 text-[#565B68] hover:text-[#C85558] rounded-lg cursor-pointer"
                                                title="Revogar"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </div>
                                    </div>
                                    );
                                })}
                                {(!convites || !convites.length) && (
                                    <p className="text-xs text-[#565B68] border border-dashed border-[#262A33] rounded-xl py-6 text-center">Nenhum convite ativo.</p>
                                )}
                            </div>
                        </div>
                    </div>

                    {usuarios?.length > 0 && (
                    <div className={cardClasses}>
                        <div className={headerClasses}>
                            <div className="flex items-center gap-3">
                                <Users className="text-[#7B808F] w-5 h-5" />
                                <h3 className="text-sm font-semibold text-white">Contas já vinculadas</h3>
                            </div>
                        </div>

                        <div className="p-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                {(usuarios || []).map((u) => (
                                    <div key={u.id} className="p-4 bg-[#111318]/80 border border-[#262A33]/80 rounded-xl flex items-center justify-between hover:border-[#333844] transition-all">
                                        <div className="flex items-center gap-3">
                                            <div className={`p-2.5 rounded-lg ${u.funcao === 'admin' ? 'bg-amber-500/15 text-[#D97D3D] border border-amber-500/30' : 'bg-[#1F232B] text-[#7B808F]'}`}>
                                                <Users className="w-4 h-4" />
                                            </div>
                                            <div className="overflow-hidden">
                                                <p className="text-xs font-bold text-white truncate max-w-[140px]">{u.nome || u.email || 'Usuário'}</p>
                                                <p className="text-[9px] font-semibold text-[#565B68] uppercase tracking-widest">{u.funcao === 'admin' ? 'Gestor' : 'Programador'}</p>
                                            </div>
                                        </div>

                                        {u.id !== user?.id && (
                                            <button
                                                type="button"
                                                onClick={() => setConfirmacao({
                                                    title: 'Remover conta da equipe',
                                                    description: 'Tem certeza que deseja remover',
                                                    itemName: u.email || u.nome,
                                                    warning: 'O usuário perderá acesso à empresa imediatamente.',
                                                    confirmLabel: 'Remover conta',
                                                    onConfirm: async () => {
                                                        const { removeUserFromEquipe } = useAppStore.getState();
                                                        try {
                                                            await removeUserFromEquipe(u.id);
                                                            setToastMsg('Conta removida!');
                                                        } catch (err) {
                                                            setToastMsg('Erro ao remover conta: ' + err.message);
                                                        }
                                                        setTimeout(() => setToastMsg(''), 3000);
                                                    },
                                                })}
                                                className="p-1.5 text-[#565B68] hover:text-[#C85558] rounded-lg transition-colors cursor-pointer"
                                                title="Remover conta"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                    )}
                </div>
            )}

            {/* Modal Editar Máquina */}
            <Modal
                isOpen={!!editMaquina}
                onClose={() => setEditMaquina(null)}
                title="Editar máquina"
                maxWidth="max-w-lg"
                noScroll
            >
                {editMaquina && (
                    <form onSubmit={handleSalvarEditMaquina} className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <label className={titleClasses}>Nome da máquina *</label>
                                <input
                                    type="text"
                                    value={editMaquina.nome}
                                    onChange={(e) => setEditMaquina({ ...editMaquina, nome: e.target.value })}
                                    required
                                    className={inputClasses}
                                />
                            </div>
                            <div>
                                <label className={titleClasses}>Setor produtivo *</label>
                                <AppSelect
                                    value={editMaquina.setor}
                                    onChange={(e) => setEditMaquina({ ...editMaquina, setor: e.target.value })}
                                    className={inputClasses}
                                >
                                    <option value="CNC">Centro CNC</option>
                                    <option value="EDM_FIO">EDM Fio</option>
                                    <option value="CONVENCIONAL">Convencional</option>
                                    <option value="TORNO">Torno CNC</option>
                                    <option value="LASER">Laser</option>
                                </AppSelect>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className={titleClasses}>Custo/h próprio (R$)</label>
                                <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    value={editMaquina.custo_hora}
                                    onChange={(e) => setEditMaquina({ ...editMaquina, custo_hora: e.target.value })}
                                    placeholder="Vazio = herda do setor"
                                    className={inputClasses}
                                />
                            </div>
                            <div>
                                <label className={titleClasses}>Capacidade (h/dia)</label>
                                <input
                                    type="number"
                                    min="1"
                                    max="24"
                                    step="0.5"
                                    value={editMaquina.horas_disponiveis_dia}
                                    onChange={(e) => setEditMaquina({ ...editMaquina, horas_disponiveis_dia: e.target.value })}
                                    required
                                    className={inputClasses}
                                />
                            </div>
                        </div>

                        <div>
                            <label className={titleClasses}>Especificação / Envelope útil</label>
                            <input
                                type="text"
                                value={editMaquina.especificacao}
                                onChange={(e) => setEditMaquina({ ...editMaquina, especificacao: e.target.value })}
                                placeholder="Ex: 600×400×400 · BT40 ou Fio Ø0.25mm"
                                className={inputClasses}
                            />
                        </div>

                        <label className="flex items-center gap-2 text-xs text-[#E7E9ED] cursor-pointer">
                            <input
                                type="checkbox"
                                checked={editMaquina.roda_noturno}
                                onChange={(e) => setEditMaquina({ ...editMaquina, roda_noturno: e.target.checked })}
                                className="w-4 h-4 rounded accent-[#D97D3D]"
                            />
                            <span>Pode rodar corte noturno (sem operador)</span>
                        </label>

                        <div className="flex justify-end gap-2 pt-2 border-t border-[#262A33]">
                            <Button type="button" variant="secondary" onClick={() => setEditMaquina(null)}>
                                Cancelar
                            </Button>
                            <Button type="submit" variant="primary" disabled={salvandoMaq || !editMaquina.nome.trim()}>
                                {salvandoMaq ? 'Salvando…' : 'Salvar alterações'}
                            </Button>
                        </div>
                    </form>
                )}
            </Modal>

            <ConfirmActionModal
                isOpen={!!confirmacao}
                onClose={() => setConfirmacao(null)}
                onConfirm={confirmacao?.onConfirm}
                title={confirmacao?.title}
                description={confirmacao?.description}
                itemName={confirmacao?.itemName}
                warning={confirmacao?.warning}
                confirmLabel={confirmacao?.confirmLabel}
            />

            {/* Toast Feedback */}
            {toastMsg && (
                <div className={`fixed bottom-6 right-6 ${toastMsg.startsWith('Erro') ? 'bg-[#C85558] border-red-500' : 'bg-[#4A9D74] border-[#4A9D74]'} text-white border px-5 py-3 rounded-xl shadow-2xl font-bold text-sm flex items-center gap-2.5 z-[300] animate-modal-in`}>
                    <Zap className="w-4 h-4 text-white/80" />
                    {toastMsg}
                </div>
            )}
        </div>
    );
}
