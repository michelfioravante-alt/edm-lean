import { create } from 'zustand';
import { osService } from '../services/osService';
import { maquinasService } from '../services/maquinasService';
import { operadoresService } from '../services/operadoresService';
import { programadoresService } from '../services/programadoresService';
import { configService } from '../services/configService';
import { estoqueService } from '../services/estoqueService';
import { historicoConsumiveisService } from '../services/historicoConsumiveisService';
import { autoKanbanService } from '../services/autoKanbanService';
import { perfisService } from '../services/perfisService';
import { convitesService } from '../services/convitesService';
import { clientesService } from '../services/clientesService';
import { moldesService } from '../services/moldesService';
import { fornecedoresService } from '../services/fornecedoresService';
import { historicoQuebrasEstoqueService } from '../services/historicoQuebrasEstoqueService';
import { movimentacoesEstoqueService } from '../services/movimentacoesEstoqueService';
import { ferramentasMaquinaService } from '../services/ferramentasMaquinaService';
import { ferramentalService } from '../services/ferramentalService';
import { eventosProducaoService } from '../services/eventosProducaoService';
import { supabase } from '../services/supabase';
import { useAuthStore } from './useAuthStore';
import { statusToColKey, colKeyToStatus } from '../constants/cncProcess';
import { novoGrupoId } from '../constants/osWorkflow';
import { novaOsRow, osPatch } from '../utils/osPayload';
import { osMovida, horasPassagemAtual, FASES_CRONOMETRADAS } from '../utils/relogioOs';
import { setTurnosCache, getTurnosCache, getHoraExtraAteMs } from '../utils/turnosRelogio';
import { chaveSku, limparNomeEstoque, normalizarItemEstoque, parseCustoUnitario, parseQtdEstoque, qtdEstoque, setorPermiteFerramental, unidadeEstoque } from '../utils/estoque';
import { applyChartTheme } from '../utils/chartTheme';
import {
    contarErrosFila,
    drenarFila,
    ehErroDeRede,
    enfileirarAcao,
    estaOnline,
    limparErrosFila,
    listarFila,
    ouvirOnline,
    removerItemFila,
    retentarItemFila,
    tamanhoFila,
} from '../utils/networkQueue';
import {
    agendarSalvarSnapshot,
    aplicarFilaNoKanban,
    lerSnapshot,
} from '../utils/offlineSnapshot';

const DEST_LABELS = {
    aFazer: 'A fazer',
    setup: 'Set-up',
    emCorte: 'Em Usinagem',
    afericao: 'Inspeção',
    concluido: 'Concluído',
};

function labelOs(kanban, osId) {
    for (const lista of Object.values(kanban || {})) {
        const achou = (lista || []).find((o) => o.id === osId);
        if (achou) return achou.codigo_peca || 'O.S.';
    }
    return 'O.S.';
}

// Normaliza um registro de historico_consumiveis (snake_case → camelCase)
const normalizarHistoricoConsumivel = (r) => ({
    ...r,
    maquinaId: r.maquina_id,
    estoqueItemId: r.estoque_item_id || null,
    itemNome: r.item_nome,
    operadorNome: r.operador_nome,
    quantidade: Number(r.quantidade ?? 1),
    observacao: r.observacao || null,
    dataInstalacao: r.data_instalacao,
    dataFim: r.data_fim,
    horasProduzidasSimuladas: Number(r.horas_produzidas || 0),
});

const normalizarHistoricoQuebraEstoque = (r) => ({
    ...r,
    estoqueItemId: r.estoque_item_id,
    ferramentalId: r.ferramental_id || null,
    itemNome: r.item_nome,
    maquinaNome: r.maquina_nome,
    operadorNome: r.operador_nome,
    codigoPeca: r.codigo_peca,
    osId: r.os_id,
    horaInicio: r.hora_inicio,
    horaFim: r.hora_fim,
});

const normalizarFerramentaMaquina = (r) => ({
    ...r,
    maquinaId: r.maquina_id,
    maquinaNome: r.maquina_nome,
    estoqueItemId: r.estoque_item_id,
    ferramentalId: r.ferramental_id || null,
    itemNome: r.item_nome,
    osId: r.os_id,
    codigoPeca: r.codigo_peca,
    slot: r.posicao || r.slot || null,
    posicao: r.posicao || r.slot || null,
    operadorNome: r.operador_nome,
    instaladoEm: r.instalado_em,
    removidoEm: r.removido_em,
    motivoRemocao: r.motivo_remocao,
});

function resolverIntervaloRetroativo(horaInicio, horaFim) {
    const base = new Date();
    const parseHora = (hstr, dia) => {
        const [h, m] = (hstr || '').split(':').map((n) => parseInt(n, 10));
        if (Number.isNaN(h) || Number.isNaN(m)) return null;
        return new Date(dia.getFullYear(), dia.getMonth(), dia.getDate(), h, m, 0, 0);
    };
    let inicio = parseHora(horaInicio, base);
    let fim = parseHora(horaFim, base);
    if (inicio && fim && fim <= inicio) {
        const ontem = new Date(base);
        ontem.setDate(ontem.getDate() - 1);
        inicio = parseHora(horaInicio, ontem);
    }
    if (!inicio || !fim || fim <= inicio) return null;
    return { inicioIso: inicio.toISOString(), fimIso: fim.toISOString() };
}

// Store global para substituir as variáveis soltas do arquivo antigo logic.js
export const useAppStore = create((set, get) => ({
    configuracoesGlobais: {
        custoHoraMaquina: 0, // opcional (R$/h)
        turnos: [
            { id: 't1', nome: 'Turno 1', inicio: '07:30', fim: '15:30' }
        ],
        pinOnboarding: '1234',
        modoMagazineDefault: 'individual',
        baixaEstoqueNoSetup: false,
        etapasPersonalizadas: [],
        onboardingConcluido: false,
    },
    configCarregada: false,
    recursosCarregados: false,
    assistenteAberto: false,
    assistenteModo: 'ajuda', // 'setup' | 'ajuda'
    abrirAssistente: (modo = 'ajuda') => set({
        assistenteAberto: true,
        assistenteModo: modo === 'setup' ? 'setup' : 'ajuda',
    }),
    fecharAssistente: () => set({ assistenteAberto: false }),
    // Array de máquinas do Supabase (snake_case: { id, nome, status })
    maquinas: [],

    // Listas para Cadastros (carregadas do Supabase)
    operadores: [],
    programadores: [],
    clientes: [],
    moldes: [],
    fornecedores: [],
    usuarios: [],
    erroOperacao: null, // Mensagem de falha (toast no layout)
    avisoOperacao: null, // Aviso de rede / validação (toast âmbar)
    sucessoOperacao: null, // Confirmação breve (toast verde)
    online: typeof navigator === 'undefined' ? true : navigator.onLine !== false,
    filaPendente: 0,
    filaErros: 0,
    filaItens: [],
    ultimaSincronizacao: null,
    _unsubNetwork: null,
    _retryTimer: null,
    _flushing: false,
    convites: [],

    // Kanbans Automáticos
    kanbansAutomaticos: [],

    // Estoque e Consumíveis (carregados do Supabase)
    // Array de { id, nome, quantidade, alerta_minimo }
    estoque: [],
    historicoConsumiveis: [],
    historicoQuebrasEstoque: [],
    movimentacoesEstoque: [],

    // Ferramentas instaladas/alocadas por máquina (magazine ativo)
    ferramentasMaquina: [],

    // Ferramental CNC
    ferramental: [],
    historicoFerramental: [],

    // Quadro Kanban
    kanban: {
        aFazer: [],
        setup: [],
        emCorte: [],
        afericao: [],
        concluido: [],
        excluido: []
    },
    isFetching: false,
    setIsFetching: (val) => set({ isFetching: val }),

    // Estado do setor produtivo ativo ('CNC', 'EDM_FIO', 'TODOS')
    activeSector: typeof window !== 'undefined' ? (localStorage.getItem('lean_active_sector') || 'CNC') : 'CNC',
    setActiveSector: (sector) => {
        if (typeof window !== 'undefined') {
            localStorage.setItem('lean_active_sector', sector);
        }
        set({ activeSector: sector });
    },

    // Estado para navegação mobile entre colunas do Kanban

    kanbanStage: 'aFazer',
    setKanbanStage: (stage) => set({ kanbanStage: stage }),

    destaqueOsId: null,
    osDeepLinkId: null,
    setOsDeepLinkId: (id) => set({ osDeepLinkId: id }),
    programarOsDeepLinkId: null,
    setProgramarOsDeepLinkId: (id) => set({ programarOsDeepLinkId: id }),
    moldeDeepLinkCodigo: null,
    setMoldeDeepLinkCodigo: (cod) => set({ moldeDeepLinkCodigo: cod }),
    carteiraFiltroPedido: null,
    carteiraSetorPedido: null,
    carteiraFichaPedido: null,
    pedirFiltroCarteira: (filtro, setor = null, fichaGrupoId = null) => set({
        carteiraFiltroPedido: filtro,
        carteiraSetorPedido: setor,
        carteiraFichaPedido: fichaGrupoId,
    }),
    theme: typeof window !== 'undefined' && localStorage.getItem('edm_theme') === 'light' ? 'light' : 'dark',
    setTheme: (nextTheme) => {
        const t = nextTheme === 'light' ? 'light' : 'dark';
        if (typeof window !== 'undefined') {
            localStorage.setItem('edm_theme', t);
            document.documentElement.dataset.theme = t;
        }
        applyChartTheme(t);
        set({ theme: t });
    },
    toggleTheme: () => {
        const next = get().theme === 'light' ? 'dark' : 'light';
        get().setTheme(next);
    },

    irParaKanban: (os) => {
        const setor = os?.setor || 'CNC';
        const stage = statusToColKey(os?.status) || 'aFazer';
        if (typeof window !== 'undefined') {
            localStorage.setItem('lean_active_sector', setor);
        }
        set({ activeSector: setor, kanbanStage: stage, destaqueOsId: os?.id || null });
    },
    limparDestaqueOs: () => set({ destaqueOsId: null }),

    // Actions Globais (apenas atualiza memória — persistida via salvarConfiguracoes)
    atualizarConfiguracoes: (novasConfigs) => set((state) => ({
        configuracoesGlobais: { ...state.configuracoesGlobais, ...novasConfigs }
    })),

    // Carrega as configurações do Supabase e sobrescreve os defaults
    fetchConfiguracoes: async () => {
        try {
            const data = await configService.fetch();
            if (data) {
                set({
                    configCarregada: true,
                    configuracoesGlobais: {
                        custoHoraMaquina: Number(data.custo_hora_maquina ?? 0) || 0,
                        custoHoraCnc: Number(data.custo_hora_cnc ?? 0) || 0,
                        custoHoraEdm: Number(data.custo_hora_edm ?? 0) || 0,
                        turnos: data.turnos || [{ id: 't1', nome: 'Turno 1', inicio: '07:30', fim: '15:30' }],
                        pinOnboarding: data.pin_onboarding || '1234',
                        limiteMaquinas: data.limite_maquinas ?? 999,
                        modoMagazineDefault: data.modo_magazine_default || 'individual',
                        baixaEstoqueNoSetup: data.baixa_estoque_setup ?? false,
                        etapasPersonalizadas: data.etapas_personalizadas || [],
                        onboardingConcluido: !!data.onboarding_concluido,
                    }
                });
            } else {
                set({ configCarregada: true });
            }
        } catch (e) {
            console.warn('fetchConfiguracoes:', e.message);
            set({ configCarregada: true });
        }
    },

    marcarOnboardingConcluido: async (concluido = true) => {
        await configService.marcarOnboarding(concluido);
        set((state) => ({
            configuracoesGlobais: {
                ...state.configuracoesGlobais,
                onboardingConcluido: !!concluido,
            },
        }));
    },

    registrarPausaRetroativaFaltaEnergia: async (osId, colKey, dados) => {
        const { horaInicioEnergia, horaFimEnergia, observacaoPausa } = dados;
        await useAppStore.getState().registrarPausaRetroativa(osId, colKey, {
            horaInicio: horaInicioEnergia,
            horaFim: horaFimEnergia,
            motivo: 'Falta de Energia',
            observacao: observacaoPausa,
        });
    },

    /** Pausa informada depois do fato, com horários HH:MM. Se fim < início, assume início no dia anterior. */
    registrarPausaRetroativa: async (osId, colKey, { horaInicio, horaFim, motivo, observacao }) => {
        const base = new Date();
        const parseHora = (hstr, dia) => {
            const [h, m] = (hstr || '').split(':').map((n) => parseInt(n, 10));
            if (Number.isNaN(h) || Number.isNaN(m)) return null;
            return new Date(dia.getFullYear(), dia.getMonth(), dia.getDate(), h, m, 0, 0);
        };
        let inicio = parseHora(horaInicio, base);
        let fim = parseHora(horaFim, base);
        if (inicio && fim && fim <= inicio) {
            // Ex.: 22:00 → 01:30 atravessa meia-noite (início = ontem)
            const ontem = new Date(base);
            ontem.setDate(ontem.getDate() - 1);
            inicio = parseHora(horaInicio, ontem);
        }
        if (!inicio || !fim || fim <= inicio) {
            set({ erroOperacao: 'Horários de pausa inválidos. Use HH:MM com fim depois do início (pode cruzar meia-noite).' });
            return;
        }
        const empresaId = useAuthStore.getState().empresaId;
        const codPeca = labelOs(useAppStore.getState().kanban, osId);
        const enfileirarRetro = () => {
            enfileirarAcao({
                empresaId,
                type: 'retroPause',
                osId,
                colKey,
                inicio: inicio.toISOString(),
                fim: fim.toISOString(),
                motivo,
                observacao,
                label: `Pausa retroativa ${codPeca} (${horaInicio}→${horaFim})`,
            });
            useAppStore.getState().sincronizarEstadoFila();
            set({
                online: false,
                avisoOperacao: 'Sem conexão — pausa retroativa na fila. Salva quando a rede voltar.',
            });
        };

        if (!estaOnline()) {
            enfileirarRetro();
            return;
        }
        try {
            const updatedOsBanco = await osService.registrarPausa(osId, {
                inicio: inicio.toISOString(),
                fim: fim.toISOString(),
                motivo,
                observacao,
            });
            useAppStore.getState().aplicarOsDoBanco(colKey, updatedOsBanco);
            agendarSalvarSnapshot(empresaId, get);

            const osAtual = updatedOsBanco || (get().kanban[colKey] || []).find((o) => o.id === osId) || {};
            eventosProducaoService.registrar({
                osId,
                codigoPeca: osAtual.codigo_peca || codPeca || null,
                codigoMolde: osAtual.codigo_molde || null,
                cliente: osAtual.cliente || null,
                setor: osAtual.setor || null,
                maquinaNome: osAtual.maquina_nome || null,
                operadorNome: pauseData.operador || osAtual.operador_atual || null,
                tipo: pauseData.isPausado
                    ? (pauseData.tipo === 'quebraFerramenta' ? 'quebra_ferramenta' : 'pausa')
                    : 'retomada',
                faseOrigem: colKey,
                faseDestino: colKey,
                detalhe: pauseData.isPausado
                    ? ([pauseData.motivoPausa, pauseData.observacaoPausa].filter(Boolean).join(' — ') || null)
                    : null,
            });
        } catch (e) {
            if (ehErroDeRede(e)) {
                enfileirarRetro();
                return;
            }
            console.error('registrarPausaRetroativa:', e);
            set({ erroOperacao: `Não foi possível registrar a pausa: ${e.message || 'erro de conexão'}` });
        }
    },

    registrarPausaRetroativaFaltaEnergiaGlobal: async (dados) => {
        try {
            const stateNow = useAppStore.getState();
            const cols = ['setup', 'emCorte', 'afericao'];
            for (const colKey of cols) {
                const lista = stateNow.kanban[colKey] || [];
                for (const os of lista) {
                    await stateNow.registrarPausaRetroativaFaltaEnergia(os.id, colKey, dados);
                }
            }
        } catch (e) {
            console.error('registrarPausaRetroativaFaltaEnergiaGlobal erro:', e);
        }
    },

    registrarPausaRetroativaQuebraFerramenta: async (osId, colKey, dados) => {
        const { horaInicioQuebra, horaFimQuebra, observacaoPausa } = dados;
        await useAppStore.getState().registrarPausaRetroativa(osId, colKey, {
            horaInicio: horaInicioQuebra,
            horaFim: horaFimQuebra,
            motivo: 'Quebra de Ferramenta',
            observacao: observacaoPausa,
        });
    },

    registrarQuebraFerramentaPausa: async (osId, colKey, dados) => {
        const state = useAppStore.getState();
        const {
            estoqueItemId,
            itemNome,
            maquinaNome,
            operadorNome,
            codigoPeca,
            observacao,
            retroativo,
            horaInicioQuebra,
            horaFimQuebra,
            acaoReposicao = 'igual', // 'igual' | 'outra' | 'nenhuma'
            substitutaEstoqueId = null,
            substitutaItemNome = '',
            slot = null,
            ferramentalQuebradoId = null,
        } = dados;

        const precisaBaixaId = acaoReposicao === 'igual'
            ? estoqueItemId
            : (acaoReposicao === 'outra' ? substitutaEstoqueId : null);

        if (precisaBaixaId) {
            const itemBaixa = state.estoque.find((i) => i.id === precisaBaixaId);
            if (!itemBaixa || qtdEstoque(itemBaixa) < 1) {
                throw new Error(`Sem saldo em estoque para repor "${itemBaixa?.nome || itemNome || 'ferramenta'}".`);
            }
        }

        let intervalo = null;
        if (retroativo) {
            intervalo = resolverIntervaloRetroativo(horaInicioQuebra, horaFimQuebra);
            if (!intervalo) {
                throw new Error('Horários da parada retroativa inválidos. Use HH:MM.');
            }
        }

        const authState = useAuthStore.getState();
        const empresaId = authState.empresaId;
        const maqObj = state.maquinas.find((m) => m.nome === maquinaNome);

        const resumoReposicao = acaoReposicao === 'igual'
            ? ' · Reposta por igual (-1 estoque)'
            : (acaoReposicao === 'outra' && substitutaItemNome
                ? ` · Substituída por ${substitutaItemNome} (-1 estoque)`
                : ' · Sem reposição imediata');

        const obsBase = `Quebra: ${itemNome} · ${maquinaNome} · ${operadorNome}${codigoPeca ? ` · peça ${codigoPeca}` : ''}${resumoReposicao}`;
        const obsFinal = observacao ? `${obsBase}. ${observacao}` : obsBase;

        try {
            // 1. Registra ocorrência no histórico de quebras
            const registro = await historicoQuebrasEstoqueService.create({
                empresaId,
                estoqueItemId: estoqueItemId || null,
                ferramentalId: ferramentalQuebradoId || null,
                itemNome,
                maquinaNome,
                operadorNome,
                codigoPeca,
                osId,
                observacao: obsFinal,
                horaInicio: intervalo ? intervalo.inicioIso : null,
                horaFim: intervalo ? intervalo.fimIso : null,
            });

            // 2. Retira a ferramenta quebrada da máquina
            if (estoqueItemId) {
                await ferramentasMaquinaService.retirarPorItem({
                    maquinaNome,
                    estoqueItemId,
                    quantidade: 1,
                    motivo: 'quebra',
                });
            }

            // 3. Se havia peça física serializada (Ferramental), marca como quebrada e vincula à quebra do estoque
            if (ferramentalQuebradoId) {
                try {
                    await state.registrarQuebraFerramenta({
                        ferramentalId: ferramentalQuebradoId,
                        maquinaId: maqObj?.id || null,
                        maquinaNome,
                        operadorNome,
                        observacao: obsFinal,
                        quebraEstoqueId: registro?.id || null,
                    });
                } catch (ferrErr) {
                    console.warn('Sincronizar quebra no Ferramental:', ferrErr?.message);
                }
            }

            // 4. Reposição em 1 clique (baixa única no estoque + monta substituta na máquina)
            if (acaoReposicao === 'igual' && estoqueItemId) {
                await state.consumirEstoqueItem(
                    estoqueItemId,
                    1,
                    `Reposição após quebra (${maquinaNome || 'máquina'})`,
                    operadorNome,
                );
                await ferramentasMaquinaService.instalar({
                    maquinaId: maqObj?.id || null,
                    maquinaNome,
                    estoqueItemId,
                    itemNome,
                    osId,
                    codigoPeca,
                    slot: slot || null,
                    quantidade: 1,
                    motivo: 'reposicao_quebra',
                    operadorNome,
                });
            } else if (acaoReposicao === 'outra' && substitutaEstoqueId) {
                const subItem = state.estoque.find((i) => i.id === substitutaEstoqueId);
                const subNome = substitutaItemNome || subItem?.nome || 'Substituta';
                await state.consumirEstoqueItem(
                    substitutaEstoqueId,
                    1,
                    `Substituição após quebra de ${itemNome} (${maquinaNome || 'máquina'})`,
                    operadorNome,
                );
                await ferramentasMaquinaService.instalar({
                    maquinaId: maqObj?.id || null,
                    maquinaNome,
                    estoqueItemId: substitutaEstoqueId,
                    itemNome: subNome,
                    osId,
                    codigoPeca,
                    slot: slot || null,
                    quantidade: 1,
                    motivo: 'substituicao_quebra',
                    operadorNome,
                });
            }

            set((s) => ({
                historicoQuebrasEstoque: [
                    normalizarHistoricoQuebraEstoque(registro),
                    ...s.historicoQuebrasEstoque,
                ],
            }));

            await state.fetchFerramentasMaquina();

            if (retroativo) {
                await state.registrarPausaRetroativaQuebraFerramenta(osId, colKey, {
                    horaInicioQuebra,
                    horaFimQuebra,
                    observacaoPausa: obsFinal,
                });
            } else {
                await state.togglePausaOrdemServico(osId, colKey, {
                    isPausado: true,
                    motivoPausa: 'Quebra de Ferramenta',
                    observacaoPausa: obsFinal,
                    dataPausa: new Date().toISOString(),
                });
            }
        } catch (e) {
            console.error('registrarQuebraFerramentaPausa:', e);
            throw e;
        }
    },

    salvarEtapasPersonalizadas: async (etapasPersonalizadas) => {
        const c = useAppStore.getState().configuracoesGlobais || {};
        try {
            await configService.upsert({
                custoHoraMaquina: c.custoHoraMaquina,
                custoHoraCnc: c.custoHoraCnc,
                custoHoraEdm: c.custoHoraEdm,
                turnos: c.turnos,
                pinOnboarding: c.pinOnboarding,
                modoMagazineDefault: c.modoMagazineDefault,
                baixaEstoqueNoSetup: c.baixaEstoqueNoSetup,
                etapasPersonalizadas,
            });
        } catch (e) {
            console.warn('salvarEtapasPersonalizadas:', e.message);
        }
        set({
            configuracoesGlobais: {
                ...c,
                etapasPersonalizadas,
            },
        });
    },

    salvarConfiguracoes: async ({ custoHoraMaquina, custoHoraCnc, custoHoraEdm, turnos, pinOnboarding, modoMagazineDefault, baixaEstoqueNoSetup, etapasPersonalizadas }) => {
        await configService.upsert({ custoHoraMaquina, custoHoraCnc, custoHoraEdm, turnos, pinOnboarding, modoMagazineDefault, baixaEstoqueNoSetup, etapasPersonalizadas });
        set((state) => ({
            configuracoesGlobais: {
                ...state.configuracoesGlobais,
                custoHoraMaquina,
                ...(custoHoraCnc !== undefined && { custoHoraCnc }),
                ...(custoHoraEdm !== undefined && { custoHoraEdm }),
                turnos,
                pinOnboarding,
                ...(modoMagazineDefault !== undefined && { modoMagazineDefault }),
                ...(baixaEstoqueNoSetup !== undefined && { baixaEstoqueNoSetup }),
                ...(etapasPersonalizadas !== undefined && { etapasPersonalizadas }),
            }
        }));
    },

    // Carrega máquinas do Supabase
    fetchMaquinas: async () => {
        try {
            const data = await maquinasService.fetchAll();
            set({ maquinas: data });
        } catch (e) {
            console.warn('fetchMaquinas:', e.message);
        }
    },

    // Carrega operadores do Supabase
    fetchOperadores: async () => {
        try {
            const data = await operadoresService.fetchAll();
            set({ operadores: data });
        } catch (e) {
            console.warn('fetchOperadores:', e.message);
        }
    },

    // Carrega programadores do Supabase
    fetchProgramadores: async () => {
        try {
            const data = await programadoresService.fetchAll();
            if (!Array.isArray(data)) return;
            // Não sobrescreve com [] se já temos itens (evita lista "sumir" em refetch/realtime)
            set((state) => ({
                programadores: data.length > 0 ? data : (state.programadores?.length ? state.programadores : data)
            }));
        } catch (e) {
            console.warn('fetchProgramadores:', e.message);
        }
    },

    // Carrega clientes do Supabase
    fetchClientes: async () => {
        try {
            const data = await clientesService.fetchAll();
            set({ clientes: data });
        } catch (e) {
            console.warn('fetchClientes:', e.message);
        }
    },

    garantirCliente: async (nome) => {
        const limpo = String(nome || '').trim();
        if (!limpo) return null;
        const norm = limpo.toLowerCase();
        const nomeEmpresa = String(useAuthStore.getState().nomeEmpresa || '').trim().toLowerCase();
        if (norm === 'outros' || norm === 'manutenção interna' || (nomeEmpresa && norm === nomeEmpresa)) {
            return null;
        }
        const jaNaLista = (useAppStore.getState().clientes || []).find(
            (c) => String(c?.nome || '').trim().toLowerCase() === norm
        );
        if (jaNaLista) return jaNaLista;
        try {
            const criado = await clientesService.ensureByNome(limpo);
            if (criado) {
                set((state) => {
                    const existe = state.clientes.some((c) => c.id === criado.id);
                    return existe ? state : {
                        clientes: [...state.clientes, criado].sort((a, b) =>
                            String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR')
                        ),
                    };
                });
            }
            return criado;
        } catch (e) {
            console.warn('garantirCliente:', e.message);
            return null;
        }
    },

    fetchMoldes: async () => {
        try {
            const data = await moldesService.fetchAll();
            set({ moldes: data });
        } catch (e) {
            console.warn('fetchMoldes:', e.message);
        }
    },

    addMolde: async (dados) => {
        const novo = await moldesService.create(dados);
        set((state) => ({
            moldes: [novo, ...state.moldes.filter((m) => m.id !== novo.id)],
        }));
        return novo;
    },

    garantirMolde: async ({ codigo, cliente, prazoEntrega }) => {
        const cod = String(codigo || '').trim().toUpperCase();
        if (!cod) return null;
        try {
            const molde = await moldesService.ensureByCodigo({ codigo: cod, cliente, prazoEntrega });
            if (molde) {
                set((state) => {
                    const jaTem = state.moldes.some((m) => m.id === molde.id);
                    return jaTem ? state : { moldes: [molde, ...state.moldes] };
                });
            }
            return molde;
        } catch (e) {
            console.warn('garantirMolde:', e.message);
            return null;
        }
    },

    updateMolde: async (id, dados) => {
        const atualizado = await moldesService.update(id, dados);
        set((state) => ({
            moldes: state.moldes.map((m) => (m.id === id ? atualizado : m)),
        }));
        return atualizado;
    },

    removeMolde: async (id) => {
        await moldesService.remove(id);
        set((state) => ({ moldes: state.moldes.filter((m) => m.id !== id) }));
    },

    fetchFornecedores: async () => {
        try {
            const data = await fornecedoresService.fetchAll();
            set({ fornecedores: data });
        } catch (e) {
            console.warn('fetchFornecedores:', e.message);
        }
    },

    addFornecedor: async (payload) => {
        const created = await fornecedoresService.create(payload);
        set((state) => ({ fornecedores: [...(state.fornecedores || []), created] }));
        return created;
    },

    editFornecedor: async (id, payload) => {
        const updated = await fornecedoresService.update(id, payload);
        set((state) => ({
            fornecedores: (state.fornecedores || []).map((f) => (f.id === id ? { ...f, ...updated } : f)),
        }));
        return updated;
    },

    removeFornecedor: async (id) => {
        await fornecedoresService.remove(id);
        set((state) => ({ fornecedores: (state.fornecedores || []).filter((f) => f.id !== id) }));
    },

    fetchClientStats: async (clienteNome) => {
        try {
            return await osService.fetchStatsByCliente(clienteNome);
        } catch (error) {
            console.error("Erro ao carregar estatísticas do cliente", error);
            return [];
        }
    },

    addCliente: async (clienteData) => {
        try {
            const novo = await clientesService.create(clienteData);
            set((state) => ({ clientes: [...state.clientes, novo] }));
        } catch (error) {
            console.error("Erro ao adicionar cliente", error);
            throw error;
        }
    },
    editCliente: async (id, clienteData) => {
        try {
            const anterior = useAppStore.getState().clientes.find((c) => c.id === id);
            const atualizado = await clientesService.update(id, clienteData);
            const nomeAntigo = String(anterior?.nome || '').trim();
            const nomeNovo = String(atualizado?.nome || clienteData?.nome || '').trim();
            // Propaga rename nas O.S. que ainda usam o texto antigo (cliente é texto livre)
            if (nomeAntigo && nomeNovo && nomeAntigo !== nomeNovo) {
                try {
                    const { data: sess } = await supabase.auth.getSession();
                    const empresaId = useAuthStore.getState().empresaId;
                    if (empresaId && sess?.session) {
                        await Promise.all([
                            supabase
                                .from('ordens_servico')
                                .update({ cliente: nomeNovo })
                                .eq('empresa_id', empresaId)
                                .eq('cliente', nomeAntigo),
                            supabase
                                .from('moldes')
                                .update({ cliente: nomeNovo })
                                .eq('empresa_id', empresaId)
                                .eq('cliente', nomeAntigo),
                        ]);
                        useAppStore.getState().fetchKanbanDadosInicial({ merge: true });
                        useAppStore.getState().fetchMoldes();
                    }
                } catch (propErr) {
                    console.warn('Propagar nome do cliente nas O.S.:', propErr?.message);
                }
            }
            set((state) => ({
                clientes: state.clientes.map(c => c.id === id ? atualizado : c)
            }));
            return atualizado;
        } catch (error) {
            console.error("Erro ao editar cliente", error);
            throw error;
        }
    },
    removeCliente: async (id) => {
        await clientesService.remove(id);
        set((state) => ({ clientes: state.clientes.filter(c => c.id !== id) }));
    },

    // Carrega histórico de consumíveis do Supabase
    fetchHistoricoConsumiveis: async () => {
        try {
            const data = await historicoConsumiveisService.fetchAll();
            const normalizado = data.map(normalizarHistoricoConsumivel);
            set({ historicoConsumiveis: normalizado });
        } catch (e) {
            console.warn('fetchHistoricoConsumiveis:', e.message);
        }
    },

    fetchHistoricoQuebrasEstoque: async () => {
        try {
            const data = await historicoQuebrasEstoqueService.fetchAll();
            set({ historicoQuebrasEstoque: (data || []).map(normalizarHistoricoQuebraEstoque) });
        } catch (e) {
            console.warn('fetchHistoricoQuebrasEstoque:', e.message);
        }
    },

    fetchFerramentasMaquina: async () => {
        try {
            const data = await ferramentasMaquinaService.fetchAtivas();
            set({ ferramentasMaquina: (data || []).map(normalizarFerramentaMaquina) });
        } catch (e) {
            console.warn('fetchFerramentasMaquina:', e.message);
        }
    },

    montarMagazineLote: async ({ maquinaNome, maquinaId, osId, codigoPeca, operadorNome, itens = [], baixarEstoque = false, ferramentalIds = [] }) => {
        const state = useAppStore.getState();
        const instalados = [];
        const maqIdFinal = maquinaId || state.maquinas.find((m) => m.nome === maquinaNome)?.id || null;

        if (baixarEstoque) {
            const acumulado = {};
            for (const item of itens) {
                if (!item.estoqueItemId || !item.quantidade) continue;
                const estoqueItem = state.estoque.find((i) => i.id === item.estoqueItemId);
                if (!estoqueItem) continue;
                const qtd = Number(item.quantidade) || 0;
                acumulado[item.estoqueItemId] = (acumulado[item.estoqueItemId] || 0) + qtd;
                if (acumulado[item.estoqueItemId] > qtdEstoque(estoqueItem)) {
                    throw new Error(`Saldo insuficiente para "${estoqueItem.nome}" (disponível: ${qtdEstoque(estoqueItem)}).`);
                }
            }
        }

        // 1. SKUs de estoque (magazine completo)
        for (const item of itens) {
            if (!item.estoqueItemId || !item.quantidade) continue;
            const estoqueItem = state.estoque.find((i) => i.id === item.estoqueItemId);
            if (!estoqueItem) continue;

            const reg = await ferramentasMaquinaService.instalar({
                maquinaId: maqIdFinal,
                maquinaNome,
                estoqueItemId: item.estoqueItemId,
                itemNome: item.itemNome || estoqueItem.nome,
                osId,
                codigoPeca,
                slot: item.slot || null,
                quantidade: item.quantidade,
                motivo: 'setup_lote',
                operadorNome,
            });

            if (baixarEstoque) {
                await state.consumirEstoqueItem(
                    item.estoqueItemId,
                    item.quantidade,
                    `Setup magazine (${maquinaNome || 'máquina'})`,
                    operadorNome,
                );
            }

            instalados.push(normalizarFerramentaMaquina(reg));
        }

        // 2. Ferramentas físicas (aba Ferramental) selecionadas no Set-up
        for (const ferrId of (ferramentalIds || [])) {
            const tool = (state.ferramental || []).find((f) => f.id === ferrId);
            if (!tool || tool.status === 'quebrado') continue;

            if (maqIdFinal && (tool.status !== 'em_uso' || tool.maquina_id !== maqIdFinal)) {
                try {
                    await useAppStore.getState().alocarFerramentalMaquina({
                        ferramentalId: tool.id,
                        maquinaId: maqIdFinal,
                        maquinaNome,
                        operadorNome,
                        observacao: codigoPeca ? `Setup O.S. ${codigoPeca}` : 'Alocada no setup',
                    });
                } catch (allocErr) {
                    console.warn('Alocar ferramental no setup:', allocErr?.message);
                }
            }

            const reg = await ferramentasMaquinaService.instalar({
                maquinaId: maqIdFinal,
                maquinaNome,
                estoqueItemId: tool.estoque_item_id || null,
                ferramentalId: tool.id,
                itemNome: tool.codigo ? `${tool.nome} [${tool.codigo}]` : tool.nome,
                osId,
                codigoPeca,
                slot: tool.codigo || null,
                quantidade: 1,
                motivo: 'setup_ferramental',
                operadorNome,
            });
            instalados.push(normalizarFerramentaMaquina(reg));
        }

        if (instalados.length) {
            set((s) => ({
                ferramentasMaquina: [...instalados, ...s.ferramentasMaquina.filter((f) => f.ativo !== false)],
            }));
        }

        return instalados;
    },

    registrarTrocaFerramentaPausa: async (osId, colKey, dados) => {
        const state = useAppStore.getState();
        const {
            estoqueItemId,
            itemNome,
            maquinaNome,
            operadorNome,
            codigoPeca,
            observacao,
            slot,
            ferramentaSaiuId,
            fimDeCiclo,
            baixarEstoque = false,
        } = dados;

        if (baixarEstoque) {
            const itemEstoque = state.estoque.find((i) => i.id === estoqueItemId);
            if (!itemEstoque || qtdEstoque(itemEstoque) < 1) {
                throw new Error('Item sem estoque disponível para dar baixa.');
            }
        }

        const prefixo = fimDeCiclo ? 'Fim de ciclo / setup nova ferramenta' : 'Troca';
        const notaBaixa = baixarEstoque ? ' (-1 estoque)' : '';
        const obsFinal = `${prefixo}: ${itemNome}${notaBaixa} · ${maquinaNome} · ${operadorNome}${slot ? ` · ${slot}` : ''}${codigoPeca ? ` · peça ${codigoPeca}` : ''}${observacao ? `. ${observacao}` : ''}`;

        try {
            const reg = await ferramentasMaquinaService.instalar({
                maquinaId: state.maquinas.find((m) => m.nome === maquinaNome)?.id,
                maquinaNome,
                estoqueItemId,
                itemNome,
                osId,
                codigoPeca,
                slot: slot || null,
                quantidade: 1,
                motivo: fimDeCiclo ? 'fim_ciclo' : 'troca',
                operadorNome,
            });

            if (ferramentaSaiuId) {
                await ferramentasMaquinaService.retirarPorId(ferramentaSaiuId, fimDeCiclo ? 'fim_ciclo' : 'troca');
            }

            if (baixarEstoque) {
                await state.consumirEstoqueItem(
                    estoqueItemId,
                    1,
                    `${fimDeCiclo ? 'Fim de ciclo / troca' : 'Troca de ferramenta'} (${maquinaNome || 'máquina'})`,
                    operadorNome,
                );
            }

            if (reg) await state.fetchFerramentasMaquina();

            await state.togglePausaOrdemServico(osId, colKey, {
                isPausado: true,
                motivoPausa: 'Troca de Ferramenta',
                observacaoPausa: obsFinal,
                dataPausa: new Date().toISOString(),
            });
        } catch (e) {
            console.error('registrarTrocaFerramentaPausa:', e);
            throw e;
        }
    },

    // Equipe / Usuários
    fetchUsuarios: async () => {
        try {
            const data = await perfisService.fetchEquipe();
            set({ usuarios: data });
        } catch (e) {
            console.warn('fetchUsuarios:', e.message);
        }
    },
    updateUserRole: async (userId, newRole) => {
        const atual = (get().usuarios || []).find((u) => u.id === userId);
        const novoSetor = newRole === 'admin'
            ? 'TODOS'
            : (!atual?.setor_padrao || atual.setor_padrao === 'TODOS' ? 'CNC' : atual.setor_padrao);
        await perfisService.updateRole(userId, newRole, novoSetor);
        set((state) => ({
            usuarios: state.usuarios.map((u) => (u.id === userId ? { ...u, funcao: newRole, setor_padrao: novoSetor } : u)),
        }));
    },
    updateUserSetor: async (userId, setorPadrao) => {
        await perfisService.updateSetorPadrao(userId, setorPadrao);
        set((state) => ({
            usuarios: state.usuarios.map((u) => (u.id === userId ? { ...u, setor_padrao: setorPadrao } : u)),
        }));
    },
    removeUserFromEquipe: async (userId) => {
        await perfisService.detachUser(userId);
        set((state) => ({
            usuarios: state.usuarios.filter(u => u.id !== userId)
        }));
    },
    fetchConvites: async () => {
        try {
            const data = await convitesService.fetchAll();
            set({ convites: data || [] });
        } catch (e) {
            console.warn('fetchConvites:', e.message);
        }
    },
    criarConvite: async ({ nome, funcao, setorPadrao, pin }) => {
        const created = await convitesService.create({ nome, funcao, setorPadrao, pin });
        set((state) => ({ convites: [created, ...(state.convites || [])] }));
        return created;
    },
    revogarConvite: async (id) => {
        await convitesService.revoke(id);
        set((state) => ({ convites: (state.convites || []).filter((c) => c.id !== id) }));
    },
    atualizarPinConvite: async (id, pin) => {
        const updated = await convitesService.updatePin(id, pin);
        set((state) => ({
            convites: (state.convites || []).map((c) => (c.id === id ? { ...c, pin: updated?.pin ?? pin } : c)),
        }));
        return updated;
    },

    // Carrega Kanbans Automáticos do Supabase
    fetchAutoKanbans: async () => {
        try {
            const data = await autoKanbanService.fetchAll();
            // Normaliza snake_case -> camelCase
            const normalizado = data.map(kb => ({
                id: kb.id,
                tipo: kb.tipo,
                descricao: kb.descricao,
                maquinaNome: kb.maquina_nome,
                diasIntervalo: kb.dias_intervalo,
                criadoEm: kb.criado_em,
                ultimaExecucao: kb.ultima_execucao || null,
            }));
            set({ kanbansAutomaticos: normalizado });
        } catch (e) {
            console.warn('fetchAutoKanbans:', e.message);
        }
    },

    sincronizarEstadoFila: () => {
        const empresaId = useAuthStore.getState().empresaId;
        const itens = listarFila(empresaId);
        set({
            filaItens: itens,
            filaPendente: itens.filter((i) => i.status !== 'erro').length,
            filaErros: itens.filter((i) => i.status === 'erro').length,
        });
    },

    hidratarSnapshotOffline: (empresaId) => {
        if (!empresaId) return false;
        const snap = lerSnapshot(empresaId);
        get().sincronizarEstadoFila();
        if (!snap?.kanban) return false;
        const fila = listarFila(empresaId);
        const kanbanComFila = aplicarFilaNoKanban(snap.kanban, fila);
        set((state) => ({
            kanban: kanbanComFila,
            maquinas: snap.maquinas?.length ? snap.maquinas : state.maquinas,
            operadores: snap.operadores?.length ? snap.operadores : state.operadores,
            programadores: snap.programadores?.length ? snap.programadores : state.programadores,
            clientes: snap.clientes?.length ? snap.clientes : state.clientes,
            moldes: snap.moldes?.length ? snap.moldes : state.moldes,
            fornecedores: snap.fornecedores?.length ? snap.fornecedores : state.fornecedores,
            estoque: snap.estoque?.length ? snap.estoque : state.estoque,
            ferramental: snap.ferramental?.length ? snap.ferramental : state.ferramental,
            ferramentasMaquina: snap.ferramentasMaquina?.length ? snap.ferramentasMaquina : state.ferramentasMaquina,
            configuracoesGlobais: snap.configuracoesGlobais
                ? { ...state.configuracoesGlobais, ...snap.configuracoesGlobais }
                : state.configuracoesGlobais,
            ultimaSincronizacao: snap.savedAt || state.ultimaSincronizacao,
            recursosCarregados: true,
            configCarregada: true,
        }));
        return true;
    },

    // Função de Boot: Carrega todas as O.S do Supabase
    // Aceita { merge: true } para polling — mescla com estado atual em vez de substituir,
    // evitando flicker e conflitos com atualizações otimistas.
    fetchKanbanDadosInicial: async ({ merge = false } = {}) => {
        const empresaId = useAuthStore.getState().empresaId;
        if (!merge) set({ isFetching: true });
        try {
            const data = await osService.fetchAllAtivas();

            const dateCache = new Map();
            const getTs = (isoStr) => {
                if (!isoStr) return 0;
                if (dateCache.has(isoStr)) return dateCache.get(isoStr);
                const ts = new Date(isoStr).getTime();
                dateCache.set(isoStr, ts);
                return ts;
            };

            const sortByPriorityAndDate = (list) => [...list].sort((a, b) => {
                if (a.is_prioridade !== b.is_prioridade) return b.is_prioridade ? 1 : -1;
                return getTs(a.created_at) - getTs(b.created_at);
            });

            const filaAtual = listarFila(empresaId);
            const nowIso = new Date().toISOString();

            if (merge) {
                // Merge: preserva campos do estado local, DB tem prioridade em campos que possui
                set((state) => {
                    // Mapa ID → card atual
                    const localMap = {};
                    for (const cards of Object.values(state.kanban)) {
                        for (const card of cards) localMap[card.id] = card;
                    }

                    const novoKanban = {
                        aFazer: [], setup: [], emCorte: [], afericao: [], concluido: [], excluido: []
                    };

                    for (const os of data) {
                        const col = statusToColKey(os.status);
                        if (!col) continue;
                        // Merge: local complementa, DB sobrescreve
                        const card = localMap[os.id] ? { ...localMap[os.id], ...os } : os;
                        novoKanban[col].push(card);
                    }

                    novoKanban.aFazer.sort((a, b) => (a.posicao || 0) - (b.posicao || 0));
                    novoKanban.setup = sortByPriorityAndDate(novoKanban.setup);
                    novoKanban.emCorte = sortByPriorityAndDate(novoKanban.emCorte);
                    novoKanban.afericao = sortByPriorityAndDate(novoKanban.afericao);
                    novoKanban.concluido = novoKanban.concluido
                        .sort((a, b) => getTs(b.created_at) - getTs(a.created_at))
                        .slice(0, 20);

                    return {
                        kanban: aplicarFilaNoKanban(novoKanban, filaAtual),
                        online: true,
                        ultimaSincronizacao: nowIso,
                    };
                });
            } else {
                // Boot completo: substitui tudo (carregamento inicial, visibilitychange)
                const novoKanban = {
                    aFazer: data.filter(os => statusToColKey(os.status) === 'aFazer'),
                    setup: sortByPriorityAndDate(data.filter(os => statusToColKey(os.status) === 'setup')),
                    emCorte: sortByPriorityAndDate(data.filter(os => statusToColKey(os.status) === 'emCorte')),
                    afericao: sortByPriorityAndDate(data.filter(os => statusToColKey(os.status) === 'afericao')),
                    concluido: data
                        .filter(os => statusToColKey(os.status) === 'concluido')
                        .sort((a, b) => getTs(b.created_at) - getTs(a.created_at))
                        .slice(0, 20),
                    excluido: []
                };
                set({
                    kanban: aplicarFilaNoKanban(novoKanban, filaAtual),
                    online: true,
                    ultimaSincronizacao: nowIso,
                });
            }
            agendarSalvarSnapshot(empresaId, get);
        } catch (error) {
            console.error("Erro ao carregar dados do Kanban", error);
            if (ehErroDeRede(error)) {
                set({ online: false });
                const totalAtual = Object.values(get().kanban || {}).reduce((acc, arr) => acc + (arr?.length || 0), 0);
                if (totalAtual === 0 && empresaId) {
                    const okSnap = get().hidratarSnapshotOffline(empresaId);
                    if (okSnap) {
                        set({ avisoOperacao: 'Modo offline — exibindo último snapshot salvo neste aparelho.' });
                    }
                }
            }
        } finally {
            set({ isFetching: false });
        }
    },

    // Inscrição em Tempo Real para Multi-Usuários
    realtimeChannel: null,
    realtimeStatus: 'IDLE', // IDLE | SUBSCRIBED | TIMED_OUT | CLOSED | CHANNEL_ERROR
    realtimeLastOkAt: null,

    subscribeToKanbanUpdates: () => {
        const state = useAppStore.getState();
        if (state.realtimeChannel) return;

        const { empresaId } = useAuthStore.getState();
        if (!empresaId) return;

        const statusToCol = (status) => statusToColKey(status);

        // Debounce de refetch para reduzir egress: várias mudanças em 2s = 1 request por tabela
        const DEBOUNCE_MS = 2000;
        const refetchTimers = {};
        const debounceRefetch = (key, fn) => {
            if (refetchTimers[key]) clearTimeout(refetchTimers[key]);
            refetchTimers[key] = setTimeout(() => {
                fn();
                delete refetchTimers[key];
            }, DEBOUNCE_MS);
        };
        const refetchOperadores = () => debounceRefetch('operadores', () => useAppStore.getState().fetchOperadores?.());
        const refetchMaquinas = () => debounceRefetch('maquinas', () => useAppStore.getState().fetchMaquinas?.());
        const refetchProgramadores = () => debounceRefetch('programadores', () => useAppStore.getState().fetchProgramadores?.());
        const refetchClientes = () => debounceRefetch('clientes', () => useAppStore.getState().fetchClientes?.());
        const refetchMoldes = () => debounceRefetch('moldes', () => useAppStore.getState().fetchMoldes?.());
        const refetchEstoque = () => debounceRefetch('estoque', () => useAppStore.getState().fetchEstoque?.());
        const refetchHistoricoConsumiveis = () => debounceRefetch('historico', () => useAppStore.getState().fetchHistoricoConsumiveis?.());
        const refetchMovimentacoes = () => debounceRefetch('movimentacoes', () => useAppStore.getState().fetchMovimentacoesEstoque?.());
        const refetchQuebrasEstoque = () => debounceRefetch('quebras', () => useAppStore.getState().fetchHistoricoQuebrasEstoque?.());
        const refetchFerramentasMaq = () => debounceRefetch('ferramentasMaq', () => useAppStore.getState().fetchFerramentasMaquina?.());
        const refetchFerramental = () => debounceRefetch('ferramental', () => useAppStore.getState().fetchFerramental?.().catch(() => {}));

        const channel = supabase
            .channel(`kanban-realtime-${empresaId}-${Date.now()}`)
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'ordens_servico', filter: `empresa_id=eq.${empresaId}` },
                (payload) => {
                    const { eventType, new: newRecord, old: oldRecord } = payload;

                    // Atualiza o timestamp do último evento recebido (prova que o canal está vivo)
                    set({ realtimeLastOkAt: Date.now() });

                    set((draft) => {
                        const newKanban = { ...draft.kanban };

                        if (eventType === 'INSERT') {
                            const col = statusToCol(newRecord.status);
                            if (col && !newKanban[col].some(os => os.id === newRecord.id)) {
                                newKanban[col] = [...newKanban[col], newRecord];
                            }
                        } else if (eventType === 'UPDATE') {
                            // 1. Localiza onde está o card atualmente no front
                            let colAtual = null;
                            let cardOriginal = null;

                            for (const k of Object.keys(newKanban)) {
                                const found = newKanban[k].find(os => os.id === newRecord.id);
                                if (found) {
                                    colAtual = k;
                                    cardOriginal = found;
                                    break;
                                }
                            }

                            const colNova = statusToCol(newRecord.status);

                            // 2. Se mudou de coluna ou não existia
                            if (colNova !== colAtual) {
                                // Remove da antiga se existia
                                if (colAtual) {
                                    newKanban[colAtual] = newKanban[colAtual].filter(os => os.id !== newRecord.id);
                                }

                                // Adiciona na nova
                                if (colNova && newRecord.status !== 'Excluído') {
                                    const cardFinal = cardOriginal ? { ...cardOriginal, ...newRecord } : newRecord;
                                    newKanban[colNova] = [...newKanban[colNova], cardFinal];
                                }
                            } else if (colAtual) {
                                // 3. Se continua na mesma coluna, apenas atualiza o item in-place para evitar flicker/re-order
                                newKanban[colAtual] = newKanban[colAtual].map(os =>
                                    os.id === newRecord.id ? { ...os, ...newRecord } : os
                                );
                            }
                        } else if (eventType === 'DELETE') {
                            for (const k of Object.keys(newKanban)) {
                                newKanban[k] = newKanban[k].filter(os => os.id !== oldRecord.id);
                            }
                        }

                        // Re-ordenação básica para manter consistência nas colunas (exceto aFazer que tem ordem customizada)
                        const sortByPriority = (list) => [...list].sort((a, b) => {
                            if (a.is_prioridade !== b.is_prioridade) return b.is_prioridade ? 1 : -1;
                            return new Date(a.created_at) - new Date(b.created_at);
                        });

                        for (const k of ['setup', 'emCorte', 'afericao']) {
                            newKanban[k] = sortByPriority(newKanban[k]);
                        }

                        // 'aFazer' mantemos ordenado por 'posicao'
                        newKanban.aFazer.sort((a, b) => (a.posicao || 0) - (b.posicao || 0));

                        return { kanban: newKanban };
                    });
                }
            )
            .on('postgres_changes', { event: '*', schema: 'public', table: 'operadores', filter: `empresa_id=eq.${empresaId}` }, refetchOperadores)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'maquinas', filter: `empresa_id=eq.${empresaId}` }, refetchMaquinas)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'programadores', filter: `empresa_id=eq.${empresaId}` }, refetchProgramadores)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'clientes', filter: `empresa_id=eq.${empresaId}` }, refetchClientes)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'moldes', filter: `empresa_id=eq.${empresaId}` }, refetchMoldes)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'estoque_itens', filter: `empresa_id=eq.${empresaId}` }, refetchEstoque)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'historico_consumiveis', filter: `empresa_id=eq.${empresaId}` }, refetchHistoricoConsumiveis)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'movimentacoes_estoque', filter: `empresa_id=eq.${empresaId}` }, refetchMovimentacoes)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'historico_quebras_estoque', filter: `empresa_id=eq.${empresaId}` }, refetchQuebrasEstoque)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'ferramentas_maquina', filter: `empresa_id=eq.${empresaId}` }, refetchFerramentasMaq)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'ferramental', filter: `empresa_id=eq.${empresaId}` }, refetchFerramental)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'historico_ferramental', filter: `empresa_id=eq.${empresaId}` }, refetchFerramental)
            .subscribe((status) => {
                set({ realtimeStatus: status });

                // Se o canal fechar/der erro, remove e tenta reconectar
                if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
                    const s = useAppStore.getState();
                    if (s.realtimeChannel) {
                        supabase.removeChannel(s.realtimeChannel);
                        set({ realtimeChannel: null });
                        setTimeout(() => useAppStore.getState().subscribeToKanbanUpdates(), 1000);
                    }
                }
            });

        set({ realtimeChannel: channel });
    },

    unsubscribeFromKanbanUpdates: () => {
        const { realtimeChannel } = useAppStore.getState();
        if (realtimeChannel) {
            supabase.removeChannel(realtimeChannel);
            set({ realtimeChannel: null, realtimeStatus: 'IDLE' });
        }
    },

    setKanban: (novoKanban) => set({ kanban: novoKanban }),

    addOrdemServico: async (os, options = {}) => {
        const { optimistic = false, onError } = options;
        const TIMEOUT_MS = 45000; // tempo generoso para o create em background

        const stateNow = useAppStore.getState();
        const currentA_Fazer = stateNow.kanban.aFazer || [];

        let novaPosicao;
        if (os.isPrioridade || os.is_prioridade) {
            novaPosicao = 1;
        } else {
            const maxPos = currentA_Fazer.reduce((max, item) => Math.max(max, item.posicao || 0), 0);
            novaPosicao = maxPos + 1;
        }

        const osComPosicao = { ...os, posicao: novaPosicao };

        const doCreate = () => {
            const timeoutPromise = new Promise((_, reject) =>
                setTimeout(() => reject(new Error('TIMEOUT')), TIMEOUT_MS)
            );
            return Promise.race([
                osService.create(osComPosicao),
                timeoutPromise
            ]);
        };

        const applySuccess = (novaOsBanco, placeholderId) => {
            set((state) => {
                const list = state.kanban.aFazer || [];
                const withoutPlaceholder = placeholderId
                    ? list.filter((o) => o.id !== placeholderId && !o._optimistic)
                    : list;
                let novaLista;
                if (novaOsBanco.is_prioridade) {
                    novaLista = [novaOsBanco, ...withoutPlaceholder];
                    osService.updatePositions(novaLista.map((o) => o.id)).catch(console.error);
                } else {
                    novaLista = [...withoutPlaceholder, novaOsBanco];
                }
                return { kanban: { ...state.kanban, aFazer: novaLista } };
            });
        };

        const removePlaceholder = (placeholderId) => {
            set((state) => {
                const list = (state.kanban.aFazer || []).filter((o) => o.id !== placeholderId && !o._optimistic);
                return { kanban: { ...state.kanban, aFazer: list } };
            });
        };

        if (optimistic) {
            const tempId = `temp-${Date.now()}`;
            const placeholder = { ...novaOsRow(osComPosicao), id: tempId, _optimistic: true };
            set((state) => {
                const currentList = state.kanban.aFazer || [];
                const novaLista = placeholder.is_prioridade
                    ? [placeholder, ...currentList]
                    : [...currentList, placeholder];
                return { kanban: { ...state.kanban, aFazer: novaLista } };
            });
            doCreate()
                .then((novaOsBanco) => applySuccess(novaOsBanco, tempId))
                .catch((err) => {
                    removePlaceholder(tempId);
                    if (typeof onError === 'function') onError(err);
                });
            return;
        }

        const novaOsBanco = await doCreate();
        applySuccess(novaOsBanco, null);
        return novaOsBanco;
    },

    criarKanbanRetrabalho: async (osOrigem, { motivo } = {}) => {
        if (!osOrigem?.id) throw new Error('O.S. de origem inválida.');
        const codigo = osOrigem.codigo_peca;
        const nota = [
            `Retrabalho da peça ${codigo || osOrigem.id}.`,
            motivo ? `Motivo do refugo: ${motivo}` : null,
        ].filter(Boolean).join(' ');
        return useAppStore.getState().addOrdemServico({
            codigo_peca: codigo,
            cliente: osOrigem.cliente,
            setor: osOrigem.setor,
            link_desenho: osOrigem.link_desenho,
            prazo_entrega: osOrigem.prazo_entrega,
            programador: osOrigem.programador,
            quantidade: osOrigem.quantidade || 1,
            programado: osOrigem.programado ?? true,
            is_retrabalho: true,
            parent_id: osOrigem.id,
            os_grupo_id: osOrigem.os_grupo_id || null,
            tempo_estimado_corte_horas: osOrigem.tempo_estimado_corte_horas,
            tempo_estimado_corte_minutos: osOrigem.tempo_estimado_corte_minutos,
            tempo_estimado_setup_horas: osOrigem.tempo_estimado_setup_horas,
            tempo_estimado_setup_minutos: osOrigem.tempo_estimado_setup_minutos,
            total_setups: osOrigem.total_setups || 1,
            setup_atual: 1,
            nomes_setups: osOrigem.nomes_setups || [],
            detalhes_setups: osOrigem.detalhes_setups || [],
            codigo_molde: osOrigem.codigo_molde,
            componente_molde: osOrigem.componente_molde,
            numero_programa: osOrigem.numero_programa,
            link_programa: osOrigem.link_programa,
            estrategia_ferramental: osOrigem.estrategia_ferramental,
            observacoes: nota,
        });
    },
    addGrupoOrdensServico: async (cabecalho, kanbans) => {
        const { addOrdemServico } = useAppStore.getState();
        const grupoId = cabecalho.os_grupo_id || novoGrupoId();
        const criados = [];
        for (let i = 0; i < kanbans.length; i++) {
            const k = kanbans[i];
            const created = await addOrdemServico({
                ...cabecalho,
                codigoPeca: k.codigoPeca || cabecalho.codigoPeca,
                componenteMolde: k.componente || k.componenteMolde || '',
                setor: k.setor,
                maquina_nome: k.maquina_nome || cabecalho.maquina_nome || null,
                quantidade: k.quantidade || cabecalho.quantidade || 1,
                tempoEstimadoCorteHoras: k.tempoEstimadoCorteHoras,
                tempoEstimadoCorteMinutos: k.tempoEstimadoCorteMinutos,
                tempoEstimadoSetupHoras: k.tempoEstimadoSetupHoras,
                tempoEstimadoSetupMinutos: k.tempoEstimadoSetupMinutos,
                programado: (k.setor === 'EXTERNO' || k.setor === 'CONVENCIONAL') ? true : (k.programado ?? cabecalho.programado ?? false),
                os_grupo_id: grupoId,
                roteiro_ordem: i + 1,
                roteiro: k.roteiro || cabecalho.roteiro || [],
                status: 'A fazer',
                // Liberação sequencial: apenas a etapa 1 entra ativa no Kanban; etapas seguintes aguardam a conclusão da anterior
                em_fila: k.em_fila ?? k.emFila ?? (i > 0 ? true : (cabecalho.em_fila ?? cabecalho.emFila ?? false)),
                nxImport: k.nxImport || k.nx_import || cabecalho.nxImport || cabecalho.nx_import || null,
                folhaBlob: k.folhaBlob || cabecalho.folhaBlob || null,
                observacoes: k.observacoes != null ? k.observacoes : cabecalho.observacoes,
            }, { optimistic: false });
            criados.push(created);
        }
        return criados;
    },

    editOrdemServico: async (id, fields) => {
        const empresaId = useAuthStore.getState().empresaId;
        const temBlob = !!(fields?.folhaBlob);
        const codPeca = labelOs(get().kanban, id);

        const aplicarPatchLocal = (patch) => {
            set((state) => {
                const newKanban = {};
                for (const col of Object.keys(state.kanban)) {
                    newKanban[col] = (state.kanban[col] || []).map((os) =>
                        os.id === id ? { ...os, ...patch } : os,
                    );
                }
                return { kanban: newKanban };
            });
        };

        const enfileirarEdicao = () => {
            aplicarPatchLocal(osPatch(fields));
            const resumoCampo = 'corte_noturno' in fields
                ? (fields.corte_noturno ? `Ativar corte noturno ${codPeca}` : `Desativar corte noturno ${codPeca}`)
                : ('entregue_em' in fields
                    ? (fields.entregue_em ? `Marcar entregue ${codPeca}` : `Reabrir entrega ${codPeca}`)
                    : `Atualizar ${codPeca}`);
            enfileirarAcao({
                empresaId,
                type: 'edit',
                osId: id,
                fields,
                label: resumoCampo,
            });
            get().sincronizarEstadoFila();
            agendarSalvarSnapshot(empresaId, get);
            set({
                online: false,
                avisoOperacao: 'Sem conexão — alteração na fila. Salva quando a rede voltar.',
            });
            return { id, ...osPatch(fields) };
        };

        if (!estaOnline() && !temBlob) {
            return enfileirarEdicao();
        }

        try {
            const updated = await osService.editOs(id, fields);
            aplicarPatchLocal(updated);
            agendarSalvarSnapshot(empresaId, get);
            return updated;
        } catch (error) {
            if (!temBlob && ehErroDeRede(error)) {
                return enfileirarEdicao();
            }
            console.error("Erro ao editar Ordem de Serviço", error);
            throw error;
        }
    },

    syncRoteiroGrupo: async (os, roteiro) => {
        const { editOrdemServico } = useAppStore.getState();
        const grupo = os?.os_grupo_id;
        const state = useAppStore.getState();
        const ids = new Set();
        if (grupo) {
            Object.values(state.kanban || {}).forEach((col) => {
                (col || []).forEach((c) => {
                    if (c.os_grupo_id === grupo) ids.add(c.id);
                });
            });
        } else if (os?.id) {
            ids.add(os.id);
        }
        await Promise.all([...ids].map((id) => editOrdemServico(id, { roteiro })));
    },

    moveOrdemServico: async (osId, sourceCol, destCol, updatedOsParams = {}) => {
        const oldState = structuredClone(useAppStore.getState().kanban);
        const empresaId = useAuthStore.getState().empresaId;
        const codPeca = labelOs(oldState, osId);

        // Calcula horas líquidas da fase respeitando turnos (exceto corte noturno ou override manual)
        const osAntesMov = (oldState[sourceCol] || []).find((o) => o.id === osId)
            || Object.values(oldState).flat().find((o) => o?.id === osId);
        let paramsEnvio = updatedOsParams;
        if (
            osAntesMov
            && FASES_CRONOMETRADAS.includes(sourceCol)
            && updatedOsParams?.horas_corte_manual == null
            && !updatedOsParams?.fim_fase_real
        ) {
            const turnosAtivos = get().configuracoesGlobais?.turnos || getTurnosCache();
            const horasTurno = horasPassagemAtual(
                osAntesMov,
                sourceCol,
                Date.now(),
                turnosAtivos,
                getHoraExtraAteMs(Date.now()),
            );
            paramsEnvio = {
                ...(updatedOsParams || {}),
                horas_fase_calculadas: Number(horasTurno.toFixed(4)),
            };
        }

        // Otimista: o servidor devolve os tempos definitivos (mover_os usa a hora do banco).
        set((draftState) => {
            const kanban = { ...draftState.kanban };
            let colAtual = sourceCol;
            let idx = (kanban[sourceCol] || []).findIndex((o) => o.id === osId);
            if (idx === -1) {
                colAtual = Object.keys(kanban).find((k) => (kanban[k] || []).some((o) => o.id === osId));
                if (!colAtual) return {};
                idx = kanban[colAtual].findIndex((o) => o.id === osId);
            }
            const origem = [...kanban[colAtual]];
            const [osToMove] = origem.splice(idx, 1);
            kanban[colAtual] = origem;
            kanban[destCol] = [...(colAtual === destCol ? origem : kanban[destCol] || []), osMovida(osToMove, destCol, paramsEnvio)];
            return { kanban };
        });

        const enfileirarMovimento = (motivoMsg) => {
            enfileirarAcao({
                empresaId,
                type: 'move',
                osId,
                destCol,
                params: paramsEnvio,
                label: `Mover ${codPeca} → ${DEST_LABELS[destCol] || destCol}`,
            });
            get().sincronizarEstadoFila();
            agendarSalvarSnapshot(empresaId, get);
            set({
                online: false,
                avisoOperacao: motivoMsg || 'Sem conexão — movimento na fila. Salva quando a rede voltar.',
            });
        };

        if (!estaOnline()) {
            enfileirarMovimento();
            return;
        }

        const MOVE_TIMEOUT_MS = 18000;
        try {
            const updatedOsBanco = await Promise.race([
                osService.moveOs(osId, destCol, paramsEnvio),
                new Promise((_, reject) =>
                    setTimeout(() => reject(new Error('Tempo esgotado ao salvar a movimentação.')), MOVE_TIMEOUT_MS)
                ),
            ]);
            set((state) => ({
                online: true,
                kanban: {
                    ...state.kanban,
                    [destCol]: state.kanban[destCol].map((o) => (o.id === osId ? { ...o, ...updatedOsBanco } : o)),
                },
            }));
            agendarSalvarSnapshot(empresaId, get);

            // Grava linha do tempo por operador/máquina/O.S. (best-effort, não bloqueia o Kanban)
            const tipoMov = destCol === 'setup'
                ? 'inicio_setup'
                : destCol === 'emCorte'
                    ? 'inicio_corte'
                    : destCol === 'afericao'
                        ? 'inicio_afericao'
                        : destCol === 'concluido'
                            ? 'conclusao'
                            : 'retorno_fila';
            const osRef = { ...(oldState[sourceCol]?.find((o) => o.id === osId) || {}), ...(updatedOsBanco || {}), ...(updatedOsParams || {}) };
            const detalheMov = destCol === 'concluido'
                ? [osRef.resultado_afericao, osRef.motivo_refugo].filter(Boolean).join(' — ') || null
                : (destCol === 'emCorte' && osRef.corte_noturno)
                    ? 'Corte noturno'
                    : (osRef.observacao_tt || null);
            eventosProducaoService.registrar({
                osId,
                codigoPeca: osRef.codigo_peca || codPeca || null,
                codigoMolde: osRef.codigo_molde || null,
                cliente: osRef.cliente || null,
                setor: osRef.setor || null,
                maquinaNome: osRef.maquina_nome || null,
                operadorNome: osRef.operador_atual || osRef.operador || null,
                tipo: tipoMov,
                faseOrigem: sourceCol,
                faseDestino: destCol,
                detalhe: detalheMov,
            });
        } catch (err) {
            if (ehErroDeRede(err)) {
                // "Falso online" (Wi-Fi ligado mas sem internet): preserva o card movido e enfileira!
                enfileirarMovimento('Sem resposta do servidor — movimento guardado na fila offline.');
                return;
            }
            console.error('Erro ao mover O.S., revertendo...', err);
            const raw = err?.message || 'erro de conexão';
            const msg = /permission denied|os_gravar_linha/i.test(raw)
                ? 'Não foi possível mover a O.S.: falha de permissão no banco. Atualize a página e tente de novo; se persistir, avise o suporte.'
                : `Não foi possível mover a O.S.: ${raw}`;
            set({ kanban: oldState, erroOperacao: msg });
            throw err;
        }

        if (destCol === 'aFazer') {
            const updatedList = useAppStore.getState().kanban.aFazer;
            osService.updatePositions(updatedList.map((o) => o.id)).catch(console.error);
            // Ao devolver para fila (ou T.T.), libera ferramentas vinculadas a esta O.S. na máquina
            ferramentasMaquinaService.limparPorOs(osId)
                .then(() => useAppStore.getState().fetchFerramentasMaquina())
                .catch(() => {});
        }

        if (destCol === 'concluido') {
            try {
                const st = useAppStore.getState();
                const osFinal = st.kanban.concluido?.find((o) => o.id === osId);
                const setorFinal = osFinal?.setor || 'CNC';
                if (setorFinal !== 'EDM_FIO' && setorFinal !== 'EXTERNO') {
                    const horasCorte = Number(osFinal?.tempos_fases?.emCorte)
                        || ((Number(osFinal?.tempo_estimado_corte_horas) || 0)
                            + (Number(osFinal?.tempo_estimado_corte_minutos) || 0) / 60);
                    const maq = (st.maquinas || []).find((m) => m.nome === osFinal?.maquina_nome);
                    const ferramentalIdsOs = (st.ferramentasMaquina || [])
                        .filter((fm) => fm.os_id === osId && fm.ativo)
                        .map((fm) => fm.ferramental_id || fm.ferramentalId)
                        .filter(Boolean);
                    if (horasCorte > 0 && (maq?.id || ferramentalIdsOs.length > 0)) {
                        const atualizadas = await ferramentalService.somarHorasUso({
                            maquinaId: maq?.id || null,
                            horasDelta: horasCorte,
                            ferramentalIds: ferramentalIdsOs,
                        });
                        if (atualizadas?.length) {
                            const mapa = new Map(atualizadas.map((f) => [f.id, f]));
                            set((s) => ({
                                ferramental: (s.ferramental || []).map((f) => mapa.get(f.id) || f),
                            }));
                        }
                    }
                }
            } catch (ferrErr) {
                console.warn('somarHorasUso ferramental:', ferrErr?.message);
            }
            await ferramentasMaquinaService.limparPorOs(osId);
            await useAppStore.getState().fetchFerramentasMaquina();

            // Liberação automática da próxima etapa sequencial (somente se não foi Refugo)
            try {
                const stAtual = useAppStore.getState();
                const osConcluida = stAtual.kanban.concluido?.find((o) => o.id === osId);
                if (osConcluida?.os_grupo_id && osConcluida.resultado_afericao !== 'Refugo') {
                    const ordemConcluida = Number(osConcluida.roteiro_ordem) || 1;
                    const proxima = (stAtual.kanban.aFazer || [])
                        .filter((o) =>
                            o.os_grupo_id === osConcluida.os_grupo_id
                            && o.id !== osId
                            && (Number(o.roteiro_ordem) || 0) > ordemConcluida
                            && (o.em_fila === true || o.emFila === true)
                        )
                        .sort((a, b) => (Number(a.roteiro_ordem) || 0) - (Number(b.roteiro_ordem) || 0))[0];
                    if (proxima) {
                        await stAtual.editOrdemServico(proxima.id, { em_fila: false });
                        stAtual.notificarApp(
                            `Etapa seguinte (${proxima.codigo_peca || 'próximo setor'}) liberada automaticamente no Kanban.`,
                            'sucesso',
                        );
                    }
                }
            } catch (seqErr) {
                console.warn('liberarProximaEtapa:', seqErr?.message);
            }
        }
    },

    ajustarTemposOs: async (osId, { setup, emCorte, afericao }, detalhe = '') => {
        const atualizada = await osService.ajustarTempos(osId, { setup, emCorte, afericao });
        if (atualizada) {
            set((state) => {
                const nextKanban = { ...state.kanban };
                Object.keys(nextKanban).forEach((col) => {
                    if (Array.isArray(nextKanban[col])) {
                        nextKanban[col] = nextKanban[col].map((o) => (o.id === osId ? { ...o, ...atualizada } : o));
                    }
                });
                return { kanban: nextKanban };
            });
            eventosProducaoService.registrar({
                osId,
                codigoPeca: atualizada.codigo_peca || null,
                codigoMolde: atualizada.codigo_molde || null,
                cliente: atualizada.cliente || null,
                setor: atualizada.setor || null,
                maquinaNome: atualizada.maquina_nome || null,
                operadorNome: atualizada.operador_atual || null,
                tipo: 'ajuste_tempo',
                detalhe: detalhe?.trim() || 'Ajuste manual pela gestão',
            });
        }
        return atualizada;
    },

    marcarEntregueGrupo: async (kanbans = [], entregue = true) => {
        const alvo = (kanbans || []).filter((k) => k?.id && k.status === 'Concluído');
        if (!alvo.length) return;
        const ts = entregue ? new Date().toISOString() : null;
        await Promise.all(
            alvo.map((k) => useAppStore.getState().editOrdemServico(k.id, { entregue_em: ts }))
        );
    },

    deleteOrdemServico: async (osId, colKey) => {
        try {
            const osRemovida = (get().kanban[colKey] || []).find((o) => o.id === osId) || null;
            await osService.delete(osId);

            set((state) => {
                const sourceList = Array.from(state.kanban[colKey] || []);
                const index = sourceList.findIndex(os => os.id === osId);
                if (index === -1) return state;

                const [os] = sourceList.splice(index, 1);
                os.status = 'Excluído';

                return {
                    kanban: {
                        ...state.kanban,
                        [colKey]: sourceList,
                        excluido: [...(state.kanban.excluido || []), os]
                    }
                };
            });

            // Libera ferramentas vinculadas a esta O.S. na máquina
            ferramentasMaquinaService.limparPorOs(osId)
                .then(() => useAppStore.getState().fetchFerramentasMaquina())
                .catch(() => {});

            // Se pertencia a um grupo multi-etapa e não sobrou nenhuma etapa ativa, libera a próxima pendente
            if (osRemovida?.os_grupo_id) {
                try {
                    const stAtual = useAppStore.getState();
                    const kb = stAtual.kanban;
                    const todasAtivasGrupo = [
                        ...(kb.aFazer || []),
                        ...(kb.setup || []),
                        ...(kb.emCorte || []),
                        ...(kb.afericao || []),
                    ].filter((o) => o.os_grupo_id === osRemovida.os_grupo_id && o.id !== osId);

                    const temEtapaLiberada = todasAtivasGrupo.some((o) => !(o.em_fila === true || o.emFila === true));
                    if (!temEtapaLiberada) {
                        const proxima = todasAtivasGrupo
                            .filter((o) => o.em_fila === true || o.emFila === true)
                            .sort((a, b) => (Number(a.roteiro_ordem) || 0) - (Number(b.roteiro_ordem) || 0))[0];
                        if (proxima) {
                            await stAtual.editOrdemServico(proxima.id, { em_fila: false });
                            stAtual.notificarApp(
                                `Etapa seguinte (${proxima.codigo_peca || 'próximo setor'}) liberada no Kanban.`,
                                'sucesso',
                            );
                        }
                    }
                } catch (seqErr) {
                    console.warn('liberarEtapaAposExclusao:', seqErr?.message);
                }
            }
        } catch (err) {
            console.error("Erro ao deletar OS no Supabase", err);
        }
    },

    togglePausaOrdemServico: async (osId, colKey, pauseData) => {
        const empresaId = useAuthStore.getState().empresaId;
        const codPeca = labelOs(get().kanban, osId);

        const aplicarPausaLocalEEnfileirar = () => {
            enfileirarAcao(
                pauseData.isPausado
                    ? {
                        empresaId,
                        type: 'pause',
                        osId,
                        motivo: pauseData.motivoPausa,
                        observacao: pauseData.observacaoPausa,
                        label: `Pausar ${codPeca}${pauseData.motivoPausa ? ` (${pauseData.motivoPausa})` : ''}`,
                    }
                    : {
                        empresaId,
                        type: 'resume',
                        osId,
                        label: `Retomar ${codPeca}`,
                    },
            );
            set((state) => ({
                online: false,
                avisoOperacao: pauseData.isPausado
                    ? 'Sem conexão — pausa na fila. Salva quando a rede voltar.'
                    : 'Sem conexão — retomada na fila. Salva quando a rede voltar.',
                kanban: {
                    ...state.kanban,
                    [colKey]: (state.kanban[colKey] || []).map((o) =>
                        o.id === osId
                            ? {
                                ...o,
                                is_pausado: !!pauseData.isPausado,
                                motivo_pausa: pauseData.isPausado ? pauseData.motivoPausa : null,
                                observacao_pausa: pauseData.isPausado ? pauseData.observacaoPausa : null,
                            }
                            : o,
                    ),
                },
            }));
            get().sincronizarEstadoFila();
            agendarSalvarSnapshot(empresaId, get);
        };

        if (!estaOnline()) {
            aplicarPausaLocalEEnfileirar();
            return;
        }

        try {
            const updatedOsBanco = pauseData.isPausado
                ? await osService.pausar(osId, pauseData.motivoPausa, pauseData.observacaoPausa)
                : await osService.retomar(osId);
            useAppStore.getState().aplicarOsDoBanco(colKey, updatedOsBanco);
            agendarSalvarSnapshot(empresaId, get);

            const osAtual = updatedOsBanco || (get().kanban[colKey] || []).find((o) => o.id === osId) || {};
            eventosProducaoService.registrar({
                osId,
                codigoPeca: osAtual.codigo_peca || codPeca || null,
                codigoMolde: osAtual.codigo_molde || null,
                cliente: osAtual.cliente || null,
                setor: osAtual.setor || null,
                maquinaNome: osAtual.maquina_nome || null,
                operadorNome: pauseData.operador || osAtual.operador_atual || null,
                tipo: pauseData.isPausado
                    ? (pauseData.tipo === 'quebraFerramenta' ? 'quebra_ferramenta' : 'pausa')
                    : 'retomada',
                faseOrigem: colKey,
                faseDestino: colKey,
                detalhe: pauseData.isPausado
                    ? ([pauseData.motivoPausa, pauseData.observacaoPausa].filter(Boolean).join(' — ') || null)
                    : null,
            });
        } catch (e) {
            if (ehErroDeRede(e)) {
                aplicarPausaLocalEEnfileirar();
                return;
            }
            console.error('Erro ao pausar/retomar O.S.', e);
            set({ erroOperacao: `Não foi possível ${pauseData.isPausado ? 'pausar' : 'retomar'} a O.S.: ${e.message || 'erro de conexão'}` });
            throw e;
        }
    },

    /** Troca o card pela linha devolvida pelo banco, preservando o que só existe no front (ex.: valor_orcado). */
    aplicarOsDoBanco: (colKey, osBanco) => {
        set((state) => ({
            kanban: {
                ...state.kanban,
                [colKey]: (state.kanban[colKey] || []).map((o) => (o.id === osBanco.id ? { ...o, ...osBanco } : o)),
            },
        }));
    },

    limparErroOperacao: () => set({ erroOperacao: null }),
    limparAvisoOperacao: () => set({ avisoOperacao: null }),
    limparSucessoOperacao: () => set({ sucessoOperacao: null }),

    /** Toast no layout do app — substitui alert() do navegador. */
    notificarApp: (mensagem, tipo = 'erro') => {
        const msg = String(mensagem || '').trim();
        if (!msg) return;
        if (tipo === 'sucesso') {
            set({ sucessoOperacao: msg, erroOperacao: null });
            return;
        }
        if (tipo === 'aviso') {
            set({ avisoOperacao: msg });
            return;
        }
        set({ erroOperacao: msg, sucessoOperacao: null });
    },

    initNetworkWatch: () => {
        get().sincronizarEstadoFila();
        if (get()._unsubNetwork) return;
        set({ online: estaOnline() });
        const unsub = ouvirOnline(
            () => {
                set({ online: true });
                get().flushActionQueue();
            },
            () => set({ online: false, avisoOperacao: 'Sem conexão. Movimentos e pausas ficam salvos na fila.' }),
        );
        // Auto-recuperação para casos de "falso online" (Wi-Fi ligado mas link caiu e depois voltou)
        const retryTimer = setInterval(() => {
            if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
            const st = get();
            if (!estaOnline()) return;
            if (!st.online || st.filaPendente > 0) {
                if (st.filaPendente > 0) {
                    st.flushActionQueue();
                } else {
                    st.fetchKanbanDadosInicial({ merge: true });
                }
            }
        }, 20000);
        set({ _unsubNetwork: unsub, _retryTimer: retryTimer });
        const empresaId = useAuthStore.getState().empresaId;
        if (estaOnline() && tamanhoFila(empresaId) > 0) get().flushActionQueue();
    },

    descartarItemFila: (id) => {
        removerItemFila(id);
        get().sincronizarEstadoFila();
        get().fetchKanbanDadosInicial({ merge: true });
    },

    retentarItemDaFila: async (id) => {
        retentarItemFila(id);
        get().sincronizarEstadoFila();
        await get().flushActionQueue({ incluirComErro: false, forcar: true });
    },

    limparConflitosFila: () => {
        const empresaId = useAuthStore.getState().empresaId;
        limparErrosFila(empresaId);
        get().sincronizarEstadoFila();
        get().fetchKanbanDadosInicial({ merge: true });
    },

    flushActionQueue: async ({ incluirComErro = false, forcar = false } = {}) => {
        if (!forcar && !estaOnline()) return;
        if (get()._flushing) return;
        const empresaId = useAuthStore.getState().empresaId;
        set({ _flushing: true });
        try {
            const { ok, erros, redeCaiu } = await drenarFila(async (item) => {
                if (item.type === 'move') {
                    const paramsComHorario = {
                        ...(item.params || {}),
                        ...(item.createdAt ? { acao_offline_em: item.createdAt } : {}),
                    };
                    const updatedOs = await osService.moveOs(item.osId, item.destCol, paramsComHorario);
                    if (item.destCol === 'concluido') {
                        try {
                            const st = get();
                            const setorFinal = updatedOs?.setor || 'CNC';
                            if (setorFinal !== 'EDM_FIO' && setorFinal !== 'EXTERNO') {
                                const horasCorte = Number(updatedOs?.tempos_fases?.emCorte)
                                    || ((Number(updatedOs?.tempo_estimado_corte_horas) || 0)
                                        + (Number(updatedOs?.tempo_estimado_corte_minutos) || 0) / 60);
                                const maq = (st.maquinas || []).find((m) => m.nome === updatedOs?.maquina_nome);
                                const ferramentalIdsOs = (st.ferramentasMaquina || [])
                                    .filter((fm) => fm.os_id === item.osId && fm.ativo)
                                    .map((fm) => fm.ferramental_id || fm.ferramentalId)
                                    .filter(Boolean);
                                if (horasCorte > 0 && (maq?.id || ferramentalIdsOs.length > 0)) {
                                    const atualizadas = await ferramentalService.somarHorasUso({
                                        maquinaId: maq?.id || null,
                                        horasDelta: horasCorte,
                                        ferramentalIds: ferramentalIdsOs,
                                    });
                                    if (atualizadas?.length) {
                                        const mapa = new Map(atualizadas.map((f) => [f.id, f]));
                                        set((s) => ({
                                            ferramental: (s.ferramental || []).map((f) => mapa.get(f.id) || f),
                                        }));
                                    }
                                }
                            }
                        } catch (ferrErr) {
                            console.warn('flushActionQueue somarHorasUso:', ferrErr?.message);
                        }
                        await ferramentasMaquinaService.limparPorOs(item.osId);
                        await get().fetchFerramentasMaquina();
                    } else if (item.destCol === 'aFazer') {
                        await ferramentasMaquinaService.limparPorOs(item.osId);
                        await get().fetchFerramentasMaquina();
                    }
                } else if (item.type === 'pause') {
                    await osService.pausar(item.osId, item.motivo, item.observacao);
                } else if (item.type === 'resume') {
                    await osService.retomar(item.osId);
                } else if (item.type === 'retroPause') {
                    await osService.registrarPausa(item.osId, {
                        inicio: item.inicio,
                        fim: item.fim,
                        motivo: item.motivo,
                        observacao: item.observacao,
                    });
                } else if (item.type === 'edit') {
                    await osService.editOs(item.osId, item.fields || {});
                } else {
                    throw new Error(`Ação desconhecida na fila: ${item.type}`);
                }
            }, { empresaId, incluirComErro });

            get().sincronizarEstadoFila();
            if (redeCaiu) {
                set({
                    online: false,
                    avisoOperacao: 'Rede ainda instável — ações preservadas na fila offline.',
                });
            } else {
                set({ online: true });
                if (ok > 0 && erros === 0) {
                    set({
                        sucessoOperacao: ok === 1
                            ? 'Conexão restaurada — 1 ação sincronizada.'
                            : `Conexão restaurada — ${ok} ações sincronizadas.`,
                    });
                } else if (erros > 0) {
                    set({
                        avisoOperacao: `${ok > 0 ? `${ok} sincronizada(s) e ` : ''}${erros} conflito(s) na fila. Clique no indicador no topo para revisar.`,
                    });
                }
                if (ok > 0 || erros > 0 || forcar) {
                    get().fetchKanbanDadosInicial({ merge: true });
                }
            }
        } catch (err) {
            get().sincronizarEstadoFila();
            set({
                online: !ehErroDeRede(err),
                erroOperacao: `Não foi possível sincronizar: ${err.message || 'erro de conexão'}.`,
            });
        } finally {
            set({ _flushing: false });
        }
    },

    updateOrdemServico: async (osId, colKeyOrUpdates, maybeUpdates) => {
        const updates = typeof colKeyOrUpdates === 'object' ? colKeyOrUpdates : maybeUpdates;
        const colKey = typeof colKeyOrUpdates === 'string' ? colKeyOrUpdates : null;
        const empresaId = useAuthStore.getState().empresaId;
        const codPeca = labelOs(get().kanban, osId);

        // --- ATUALIZAÇÃO OTIMISTA ---
        const oldKanban = structuredClone(useAppStore.getState().kanban);
        set((state) => {
            const newKanban = { ...state.kanban };
            if (colKey && newKanban[colKey]) {
                newKanban[colKey] = newKanban[colKey].map(o => o.id === osId ? { ...o, ...osPatch(updates) } : o);
            } else {
                for (const key of Object.keys(newKanban)) {
                    newKanban[key] = (newKanban[key] || []).map(o => o.id === osId ? { ...o, ...osPatch(updates) } : o);
                }
            }
            return { kanban: newKanban };
        });

        const enfileirarUpdate = () => {
            enfileirarAcao({
                empresaId,
                type: 'edit',
                osId,
                fields: updates,
                label: `Atualizar ${codPeca}`,
            });
            get().sincronizarEstadoFila();
            agendarSalvarSnapshot(empresaId, get);
            set({ online: false, avisoOperacao: 'Sem conexão — atualização na fila offline.' });
        };

        if (!estaOnline()) {
            enfileirarUpdate();
            return;
        }

        try {
            const updatedOsBanco = await osService.updateOs(osId, updates);
            // Sincroniza com dado real (contendo campos calculados pelo banco se houver)
            set((state) => {
                const newKanban = { ...state.kanban };
                for (const key of Object.keys(newKanban)) {
                    newKanban[key] = newKanban[key].map(o => o.id === osId ? { ...o, ...updatedOsBanco } : o);
                }
                return { kanban: newKanban };
            });
            agendarSalvarSnapshot(empresaId, get);
        } catch (e) {
            if (ehErroDeRede(e)) {
                enfileirarUpdate();
                return;
            }
            console.error("Erro ao atualizar os no BD, revertendo...", e);
            set({ kanban: oldKanban });
        }
    },

    splitOrdemServico: async (osId, sourceCol, destCol, splitData) => {
        const { concluidas, faltantes, updatedOsParams } = splitData;
        const state = useAppStore.getState();

        // 1. CAPTURA OS DADOS AGORA, antes do moveOrdemServico alterar o estado
        const originalOsData = state.kanban[sourceCol]?.find(o => o.id === osId);

        if (!originalOsData) {
            console.error("Split falhou: O.S. não encontrada na coluna de origem", { osId, sourceCol });
            return;
        }

        const totalOriginal = originalOsData.quantidade || 1;
        const ratioConcluidas = totalOriginal > 0 ? concluidas / totalOriginal : 1;
        const ratioFaltantes = totalOriginal > 0 ? faltantes / totalOriginal : 0;

        // Tempos estimados proporcionais (setup e corte são lineares com a quantidade)
        const setupH = parseInt(originalOsData.tempo_estimado_setup_horas || 0);
        const setupM = parseInt(originalOsData.tempo_estimado_setup_minutos || 0);
        const corteH = parseInt(originalOsData.tempo_estimado_corte_horas || 0);
        const corteM = parseInt(originalOsData.tempo_estimado_corte_minutos || 0);

        const setupTotalMin = setupH * 60 + setupM;
        const corteTotalMin = corteH * 60 + corteM;

        const setupConclMin = Math.round(setupTotalMin * ratioConcluidas);
        const corteConclMin = Math.round(corteTotalMin * ratioConcluidas);
        const setupFaltMin = Math.round(setupTotalMin * ratioFaltantes);
        const corteFaltMin = Math.round(corteTotalMin * ratioFaltantes);

        const valorOrig = Number(originalOsData.valor_orcado);
        const temValor = Number.isFinite(valorOrig) && valorOrig > 0;
        const valorConcl = temValor ? Math.round(valorOrig * ratioConcluidas * 100) / 100 : undefined;
        const valorFalt = temValor ? Math.round(valorOrig * ratioFaltantes * 100) / 100 : undefined;

        const paramsOriginal = {
            ...updatedOsParams,
            quantidade: concluidas,
            quantidade_concluida: concluidas,
            tempo_estimado_setup_horas: Math.floor(setupConclMin / 60),
            tempo_estimado_setup_minutos: setupConclMin % 60,
            tempo_estimado_corte_horas: Math.floor(corteConclMin / 60),
            tempo_estimado_corte_minutos: corteConclMin % 60,
            ...(temValor ? { valor_orcado: valorConcl } : {}),
        };

        const oldKanban = structuredClone(state.kanban);

        try {
            // 2. Move a original com quantidade e tempos proporcionais às peças concluídas
            await state.moveOrdemServico(osId, sourceCol, destCol, paramsOriginal);

            // 3. Cria a complementar limpa (sem máquina/operador/aferição da original)
            const { id, created_at, updated_at, ...cleanData } = originalOsData;
            const novaOs = {
                ...cleanData,
                quantidade: faltantes,
                quantidade_concluida: 0,
                quantidadeConcluida: 0,
                status: 'A fazer',
                parent_id: osId,
                maquina_nome: null,
                operador_atual: null,
                resultado_afericao: null,
                motivo_refugo: null,
                timestamp_entrada_setup: null,
                timestamp_entrada_emcorte: null,
                timestamp_entrada_afericao: null,
                timestamp_entrada_concluido: null,
                ...(temValor ? { valor_orcado: valorFalt, valorOrcado: valorFalt } : {}),
                tempo_estimado_setup_horas: Math.floor(setupFaltMin / 60),
                tempo_estimado_setup_minutos: setupFaltMin % 60,
                tempo_estimado_corte_horas: Math.floor(corteFaltMin / 60),
                tempo_estimado_corte_minutos: corteFaltMin % 60,
                tempos_fases: { setup: 0, emCorte: 0, afericao: 0 },
                historico_pausas: [],
                is_pausado: false,
                data_pausa: null,
                motivo_pausa: null,
                observacao_pausa: null
            };

            await state.addOrdemServico(novaOs);
        } catch (e) {
            console.error("Erro fatal no Split de OS:", e);
            set({ kanban: oldKanban });
            throw e;
        }
    },

    reorderOrdemServico: async (colKey, startIndex, endIndex, visibleIds = null) => {
        const state = useAppStore.getState();
        const fullList = Array.from(state.kanban[colKey] || []);
        if (!fullList.length) return;

        let newList;
        if (Array.isArray(visibleIds) && visibleIds.length > 0) {
            // Reordena apenas os cards visíveis (respeitando filtro de setor e cards ocultos em_fila)
            const idSet = new Set(visibleIds);
            const reorderedVisible = Array.from(visibleIds);
            if (startIndex < 0 || startIndex >= reorderedVisible.length || endIndex < 0 || endIndex >= reorderedVisible.length) {
                return;
            }
            const [movedId] = reorderedVisible.splice(startIndex, 1);
            reorderedVisible.splice(endIndex, 0, movedId);

            const byId = new Map(fullList.map((o) => [o.id, o]));
            let ptr = 0;
            newList = fullList.map((item) => {
                if (!idSet.has(item.id)) return item;
                const nextId = reorderedVisible[ptr++];
                return byId.get(nextId) || item;
            });
        } else {
            if (startIndex < 0 || startIndex >= fullList.length || endIndex < 0 || endIndex >= fullList.length) {
                return;
            }
            newList = fullList;
            const [removed] = newList.splice(startIndex, 1);
            newList.splice(endIndex, 0, removed);
        }

        // Atualiza posição local em memória para consistência imediata
        const withPositions = colKey === 'aFazer'
            ? newList.map((os, idx) => ({ ...os, posicao: idx + 1 }))
            : newList;

        // Atualiza estado local primeiro (Optimistic)
        set((s) => ({
            kanban: {
                ...s.kanban,
                [colKey]: withPositions,
            },
        }));

        // Se for a coluna 'aFazer', persiste a nova ordem no banco
        if (colKey === 'aFazer') {
            try {
                await osService.updatePositions(withPositions.map((os) => os.id));
            } catch (error) {
                console.error("Erro ao persistir ordem das OS", error);
            }
        }
    },

    // registrarFimFase was removed to prevent race conditions erasing machine data in the cloud.

    // Actions para Máquinas (Supabase)
    addMaquina: async (nomeOuDados, setor = 'CNC') => {
        const state = useAppStore.getState();
        const limite = state.configuracoesGlobais?.limiteMaquinas ?? 999;
        if (state.maquinas.length >= limite) {
            throw new Error('Limite do plano atingido. Entre em contato para adicionar mais máquinas.');
        }
        const nova = await maquinasService.create(nomeOuDados, setor);
        set((s) => ({ maquinas: [...s.maquinas, nova] }));
        return nova;
    },
    updateMaquina: async (id, patch) => {
        const anterior = useAppStore.getState().maquinas.find((m) => m.id === id);
        const atualizada = await maquinasService.update(id, patch);
        const nomeAntigo = String(anterior?.nome || '').trim();
        const nomeNovo = String(atualizada?.nome || '').trim();
        if (nomeAntigo && nomeNovo && nomeAntigo !== nomeNovo) {
            try {
                const { data: sess } = await supabase.auth.getSession();
                const empresaId = useAuthStore.getState().empresaId;
                if (empresaId && sess?.session) {
                    await supabase
                        .from('ordens_servico')
                        .update({ maquina_nome: nomeNovo })
                        .eq('empresa_id', empresaId)
                        .eq('maquina_nome', nomeAntigo);
                    useAppStore.getState().fetchKanbanDadosInicial({ merge: true });
                }
            } catch (propErr) {
                console.warn('Propagar nome da máquina nas O.S.:', propErr?.message);
            }
        }
        set((s) => ({
            maquinas: s.maquinas.map((m) => (m.id === id ? atualizada : m)),
        }));
        return atualizada;
    },
    removeMaquina: async (id) => {
        await maquinasService.remove(id);
        set((state) => ({ maquinas: state.maquinas.filter(m => m.id !== id) }));
    },

    // Actions para Operadores (Supabase)
    addOperador: async (nome, setor = 'TODOS') => {
        const novo = await operadoresService.create(nome, setor);
        set((state) => ({ operadores: [...state.operadores, novo] }));
    },
    removeOperador: async (id) => {
        await operadoresService.remove(id);
        set((state) => ({ operadores: state.operadores.filter(op => op.id !== id) }));
    },


    // Programadores (Supabase)
    addProgramador: async (nome, setor = 'CNC') => {
        const novo = await programadoresService.create(nome, setor);
        set((state) => ({ programadores: [...state.programadores, novo] }));
    },

    removeProgramador: async (id) => {
        await programadoresService.remove(id);
        set((state) => ({ programadores: state.programadores.filter(pr => pr.id !== id) }));
    },

    // Actions para Kanbans Automáticos (Supabase)
    addKanbanAutomatico: async (dados) => {
        const novo = await autoKanbanService.create({
            tipo: dados.tipo,
            descricao: dados.descricao,
            maquinaNome: dados.maquinaNome,
            diasIntervalo: dados.diasIntervalo
        });
        set((state) => ({
            kanbansAutomaticos: [
                ...state.kanbansAutomaticos,
                {
                    id: novo.id,
                    tipo: novo.tipo,
                    descricao: novo.descricao,
                    maquinaNome: novo.maquina_nome,
                    diasIntervalo: novo.dias_intervalo,
                    criadoEm: novo.criado_em
                }
            ]
        }));
    },
    removeKanbanAutomatico: async (id) => {
        await autoKanbanService.remove(id);
        set((state) => ({
            kanbansAutomaticos: state.kanbansAutomaticos.filter(kb => kb.id !== id)
        }));
    },

    // Motor de Agendamento (Cron Simulado)
    processarKanbansAutomaticos: async () => {
        const state = useAppStore.getState();
        if (!state.kanbansAutomaticos || state.kanbansAutomaticos.length === 0) return;
        const now = new Date();

        for (const kb of state.kanbansAutomaticos) {
            const dataBase = new Date(kb.ultimaExecucao || kb.criadoEm);
            const diferencaDias = Math.floor((now - dataBase) / (1000 * 60 * 60 * 24));

            if (diferencaDias >= kb.diasIntervalo) {
                try {
                    const maq = (state.maquinas || []).find((m) => m.nome === kb.maquinaNome);
                    const setor = maq?.setor || 'CNC';
                    await state.addOrdemServico({
                        codigoPeca: `MANUT-${String(setor).replace(/_/g, '').slice(0, 6)}`,
                        cliente: 'Manutenção interna',
                        maquina_nome: kb.maquinaNome,
                        setor,
                        programado: true,
                        observacoes: `Rotina automática: ${kb.descricao || kb.tipo}. A cada ${kb.diasIntervalo} dias. Não é O.S. de peça.`,
                        quantidade: 1,
                        prazo_entrega: new Date(now.getTime() + (kb.diasIntervalo * 24 * 60 * 60 * 1000)).toISOString()
                    });
                    const iso = now.toISOString();
                    try {
                        await autoKanbanService.marcarExecucao(kb.id, iso);
                    } catch (persistErr) {
                        console.warn('ultima_execucao não persistida:', persistErr?.message);
                    }
                    set((s) => ({
                        kanbansAutomaticos: s.kanbansAutomaticos.map(k =>
                            k.id === kb.id ? { ...k, ultimaExecucao: iso } : k
                        )
                    }));
                } catch (err) {
                    console.error("Erro ao criar O.S. automática no Supabase:", err);
                }
            }
        }
    },

    // Actions para Estoque (Supabase)
    fetchEstoque: async () => {
        try {
            const data = await estoqueService.fetchAll();
            set({ estoque: (data || []).map(normalizarItemEstoque) });
        } catch (e) {
            console.warn('fetchEstoque:', e.message);
        }
    },

    addEstoqueItem: async (nome, qtd, alertMin, setor = 'TODOS', unidade = 'un', categoria = 'insumo', extras = {}) => {
        try {
            const nomeLimpo = limparNomeEstoque(nome);
            if (!nomeLimpo) throw new Error('Informe o nome do item.');
            const un = unidade || 'un';
            const cat = categoria === 'ferramenta' ? 'ferramenta' : 'insumo';
            const qtdNum = parseQtdEstoque(qtd, un);
            const alertNum = parseQtdEstoque(alertMin, un);
            const espLimpa = extras?.especificacao ? String(extras.especificacao).trim() : null;
            const custoNum = parseCustoUnitario(extras?.custoUnitario ?? extras?.custo_unitario);
            const chave = chaveSku(nomeLimpo, setor, cat);
            const existente = useAppStore.getState().estoque.find((i) => chaveSku(i.nome, i.setor, i.categoria) === chave);
            if (existente) {
                // Nunca altera item existente em silêncio: o usuário deve dar entrada explicitamente.
                throw new Error(`"${existente.nome}" já está cadastrado neste setor. Use "Entrada" para somar saldo.`);
            }
            const novo = await estoqueService.create(nomeLimpo, qtdNum, alertNum, setor, un, cat, {
                especificacao: espLimpa,
                custoUnitario: custoNum,
            });
            const norm = normalizarItemEstoque(novo);
            set((state) => ({ estoque: [...state.estoque, norm] }));
            if (qtdNum > 0 && norm?.id) {
                try {
                    const auth = useAuthStore.getState();
                    const quemCadastrou = auth.userName || auth.user?.email?.split('@')[0] || 'Gestor';
                    const reg = await movimentacoesEstoqueService.create({
                        estoqueItemId: norm.id,
                        itemNome: norm.nome,
                        tipo: 'entrada',
                        quantidade: qtdNum,
                        quantidadeResultante: norm.quantidade,
                        motivo: 'Saldo inicial (cadastro)',
                        operadorNome: quemCadastrou,
                    });
                    set((state) => ({ movimentacoesEstoque: [reg, ...state.movimentacoesEstoque] }));
                } catch (movErr) {
                    console.warn('Registro saldo inicial:', movErr?.message);
                }
            }
            return norm;
        } catch (e) {
            console.error('addEstoqueItem:', e.message);
            throw e;
        }
    },

    updateEstoqueItem: async (id, patch) => {
        const lista = useAppStore.getState().estoque;
        const atual = lista.find((i) => i.id === id);
        if (!atual) throw new Error('Item não encontrado.');
        const un = patch.unidade || atual.unidade || 'un';
        if (un !== (atual.unidade || 'un') && qtdEstoque(atual) > 0) {
            throw new Error('Não é possível trocar a unidade de um item com saldo. Cadastre um novo item na unidade desejada.');
        }
        const nomeLimpo = limparNomeEstoque(patch.nome ?? atual.nome);
        if (!nomeLimpo) throw new Error('Informe o nome do item.');
        const setorFinal = patch.setor ?? atual.setor ?? 'TODOS';
        const catFinal = patch.categoria ?? atual.categoria ?? 'insumo';
        const chaveNova = chaveSku(nomeLimpo, setorFinal, catFinal);
        const duplicado = lista.find((i) => i.id !== id && chaveSku(i.nome, i.setor, i.categoria) === chaveNova);
        if (duplicado) {
            throw new Error(`Já existe "${duplicado.nome}" cadastrado neste setor.`);
        }
        const dados = {
            nome: nomeLimpo,
            setor: setorFinal,
            unidade: un,
            alerta_minimo: parseQtdEstoque(patch.alerta_minimo ?? atual.alerta_minimo, un),
            categoria: catFinal,
            especificacao: patch.especificacao !== undefined
                ? (String(patch.especificacao || '').trim() || null)
                : (atual.especificacao || null),
            custo_unitario: patch.custo_unitario !== undefined
                ? parseCustoUnitario(patch.custo_unitario)
                : (atual.custo_unitario ?? null),
        };
        const atualizado = await estoqueService.update(id, dados);
        const norm = normalizarItemEstoque({ ...atual, ...atualizado });
        set((state) => ({
            estoque: state.estoque.map((i) => (i.id === id ? norm : i)),
        }));
        return norm;
    },


    removeEstoqueItem: async (id) => {
        try {
            await estoqueService.remove(id);
            set((state) => ({ estoque: state.estoque.filter(i => i.id !== id) }));
        } catch (e) {
            console.error('removeEstoqueItem:', e.message);
            throw e;
        }
    },

    fetchMovimentacoesEstoque: async () => {
        try {
            const data = await movimentacoesEstoqueService.fetchAll();
            set({ movimentacoesEstoque: data || [] });
        } catch (e) {
            console.warn('fetchMovimentacoesEstoque:', e.message);
        }
    },

    /**
     * Entrada ou saída de estoque com motivo registrado.
     * A contagem é alterada no banco (atômica) e só então o movimento é gravado,
     * para o histórico nunca mostrar uma baixa que não aconteceu.
     */
    movimentarEstoque: async ({ itemId, tipo, quantidade, motivo, operadorNome, observacao }) => {
        const item = useAppStore.getState().estoque.find((i) => i.id === itemId);
        if (!item) throw new Error('Item não encontrado no inventário.');

        const auth = useAuthStore.getState();
        if (tipo === 'entrada' && auth.role !== 'admin') {
            throw new Error('Apenas o gestor pode dar entrada ou ajustar o saldo do estoque.');
        }

        const qtd = parseQtdEstoque(quantidade, unidadeEstoque(item));
        if (!itemId || qtd <= 0) throw new Error('Informe uma quantidade maior que zero.');

        if (tipo === 'saida' && qtd > qtdEstoque(item)) {
            throw new Error(`Saída de ${qtd} maior que o saldo atual (${qtdEstoque(item)}).`);
        }

        const responsavel = String(operadorNome || '').trim()
            || auth.userName
            || auth.user?.email?.split('@')[0]
            || (auth.role === 'admin' ? 'Gestor' : 'Operação');

        // Saldo + histórico gravados na mesma transação no banco
        const resultado = await estoqueService.movimentarComHistorico({
            itemId,
            tipo,
            quantidade: qtd,
            motivo,
            operador: responsavel,
            observacao,
        });
        const atualizado = resultado?.item;
        const registro = resultado?.movimentacao;
        if (!atualizado) throw new Error('O banco não retornou o item atualizado.');

        set((state) => ({
            estoque: state.estoque.map((i) => (i.id === itemId ? normalizarItemEstoque(atualizado) : i)),
            movimentacoesEstoque: registro ? [registro, ...state.movimentacoesEstoque] : state.movimentacoesEstoque,
        }));
        return atualizado;
    },

    consumirEstoqueItem: async (id, qtd = 1, motivo = 'Consumo', operadorNome = null) => {
        try {
            await useAppStore.getState().movimentarEstoque({
                itemId: id,
                tipo: 'saida',
                quantidade: qtd,
                motivo,
                operadorNome,
            });
        } catch (e) {
            console.error('consumirEstoqueItem:', e.message);
            throw e;
        }
    },

    // Actions para Histórico de Trocas (Consumíveis por Máquina)
    registrarTrocaConsumivel: async (maquinaId, estoqueItemId, operadorNome, opcoes = {}) => {
        const state = useAppStore.getState();
        const itemEstoque = state.estoque.find((i) => i.id === estoqueItemId);
        if (!itemEstoque) throw new Error('Selecione um insumo.');
        const un = unidadeEstoque(itemEstoque);
        const qtdBaixa = opcoes?.quantidade != null ? parseQtdEstoque(opcoes.quantidade, un) : 1;
        if (qtdBaixa <= 0) throw new Error('Informe uma quantidade maior que zero.');
        if (qtdEstoque(itemEstoque) < qtdBaixa) {
            throw new Error(`Sem saldo suficiente para essa troca (disponível: ${qtdEstoque(itemEstoque)} ${un}).`);
        }
        const itemNome = itemEstoque.nome;
        const maquinaNome = (state.maquinas || []).find((m) => m.id === maquinaId)?.nome || null;
        const obsLimpa = String(opcoes?.observacao || '').trim();

        try {
            // Baixa + movimentação + encerramento do ciclo anterior + novo ciclo: tudo numa transação no banco
            const resultado = await historicoConsumiveisService.registrarTroca({
                maquinaId,
                maquinaNome,
                estoqueItemId,
                itemNome,
                operadorNome,
                quantidade: qtdBaixa,
                observacao: obsLimpa || null,
            });

            const normalizado = normalizarHistoricoConsumivel(resultado.ciclo);
            const mapaEncerrados = new Map((resultado.encerrados || []).map((r) => [r.id, normalizarHistoricoConsumivel(r)]));

            set((s) => ({
                estoque: s.estoque.map((i) => (i.id === estoqueItemId ? normalizarItemEstoque(resultado.item) : i)),
                movimentacoesEstoque: resultado.movimentacao
                    ? [resultado.movimentacao, ...s.movimentacoesEstoque]
                    : s.movimentacoesEstoque,
                historicoConsumiveis: [
                    normalizado,
                    ...s.historicoConsumiveis.map((log) => mapaEncerrados.get(log.id) || log),
                ],
            }));
        } catch (e) {
            console.error('registrarTrocaConsumivel:', e.message);
            throw e;
        }
    },

    fetchFerramental: async () => {
        const data = await ferramentalService.fetchAll();
        const historico = await ferramentalService.fetchHistorico();
        set({ ferramental: data, historicoFerramental: historico });
    },

    addFerramentalItem: async (payload) => {
        const skuId = payload.estoqueItemId || payload.estoque_item_id;
        if (!skuId) throw new Error('Escolha o item de estoque (SKU) desta ferramenta.');
        const sku = useAppStore.getState().estoque.find((i) => i.id === skuId);
        if (!sku || qtdEstoque(sku) < 1) {
            throw new Error('Sem saldo no estoque para serializar esta ferramenta. Dê entrada no SKU primeiro.');
        }
        if (!setorPermiteFerramental(sku.setor) && sku.categoria !== 'ferramenta') {
            throw new Error('Ferramental é só para CNC/Torno/Convencional. Fio, resina e filtro ficam no Estoque (setor Eletrofio).');
        }
        const res = await ferramentalService.serializarDoEstoque({
            estoqueItemId: skuId,
            nome: payload.nome || sku.nome,
            tipo: payload.tipo,
            codigo: payload.codigo,
            vidaUtilHoras: payload.vidaUtilHoras,
            alertaHoras: payload.alertaHoras,
            observacao: payload.observacao,
            operadorNome: payload.operadorNome,
        });
        const novo = res?.ferramental;
        const itemAtualizado = res?.item ? normalizarItemEstoque(res.item) : null;
        const mov = res?.movimentacao;
        const hist = res?.historico;

        set((state) => ({
            ferramental: novo ? [...state.ferramental, novo] : state.ferramental,
            estoque: itemAtualizado
                ? state.estoque.map((i) => (i.id === itemAtualizado.id ? { ...i, ...itemAtualizado } : i))
                : state.estoque,
            movimentacoesEstoque: mov
                ? [mov, ...(state.movimentacoesEstoque || [])]
                : state.movimentacoesEstoque,
            historicoFerramental: hist
                ? [hist, ...(state.historicoFerramental || [])]
                : state.historicoFerramental,
        }));
        return novo;
    },

    updateFerramentalItem: async (id, patch) => {
        const atualizado = await ferramentalService.update(id, patch);
        set((state) => ({
            ferramental: state.ferramental.map((f) => (f.id === id ? { ...f, ...atualizado } : f)),
        }));
        return atualizado;
    },

    alocarFerramentalMaquina: async (payload) => {
        const res = await ferramentalService.alocarMaquina(payload);
        const atualizado = res?.ferramental;
        const hist = res?.historico;
        set((state) => ({
            ferramental: atualizado
                ? state.ferramental.map((f) => (f.id === atualizado.id ? atualizado : f))
                : state.ferramental,
            historicoFerramental: hist
                ? [hist, ...(state.historicoFerramental || [])]
                : state.historicoFerramental,
        }));
        useAppStore.getState().fetchFerramentasMaquina().catch(() => {});
        return atualizado;
    },

    devolverFerramentalFerramentaria: async (payload) => {
        const res = await ferramentalService.devolverFerramentaria(payload);
        const atualizado = res?.ferramental;
        const hist = res?.historico;
        set((state) => ({
            ferramental: atualizado
                ? state.ferramental.map((f) => (f.id === atualizado.id ? atualizado : f))
                : state.ferramental,
            historicoFerramental: hist
                ? [hist, ...(state.historicoFerramental || [])]
                : state.historicoFerramental,
        }));
        useAppStore.getState().fetchFerramentasMaquina().catch(() => {});
        return atualizado;
    },

    reafiarFerramental: async (payload) => {
        const res = await ferramentalService.reafiar(payload);
        const atualizado = res?.ferramental;
        const hist = res?.historico;
        set((state) => ({
            ferramental: atualizado
                ? state.ferramental.map((f) => (f.id === atualizado.id ? atualizado : f))
                : state.ferramental,
            historicoFerramental: hist
                ? [hist, ...(state.historicoFerramental || [])]
                : state.historicoFerramental,
        }));
        useAppStore.getState().fetchFerramentasMaquina().catch(() => {});
        return atualizado;
    },

    vincularFerramentalAoSku: async (ferramentalId, estoqueItemId) => {
        const sku = useAppStore.getState().estoque.find((i) => i.id === estoqueItemId);
        if (sku && !setorPermiteFerramental(sku.setor) && sku.categoria !== 'ferramenta') {
            throw new Error('Só é possível vincular SKU de CNC, Torno ou Convencional. Insumos de EDM fio ficam no Estoque.');
        }
        const patch = { estoque_item_id: estoqueItemId };
        if (sku && setorPermiteFerramental(sku.setor)) {
            patch.setor = sku.setor;
        }
        const atualizado = await ferramentalService.update(ferramentalId, patch);
        set((state) => ({
            ferramental: state.ferramental.map((f) => (f.id === ferramentalId ? { ...f, ...atualizado } : f)),
        }));
    },

    registrarQuebraFerramenta: async (payload) => {
        const res = await ferramentalService.registrarQuebra(payload);
        const atualizado = res?.ferramental;
        const hist = res?.historico;
        set((state) => ({
            ferramental: atualizado
                ? state.ferramental.map((f) => (f.id === atualizado.id ? atualizado : f))
                : state.ferramental,
            historicoFerramental: hist
                ? [hist, ...(state.historicoFerramental || [])]
                : state.historicoFerramental,
        }));
        useAppStore.getState().fetchFerramentasMaquina().catch(() => {});
        return atualizado;
    },

    removeFerramentalItem: async (id, { devolverEstoque = false, operadorNome = null } = {}) => {
        const res = await ferramentalService.remove(id, { devolverEstoque, operadorNome });
        const itemAtualizado = res?.item ? normalizarItemEstoque(res.item) : null;
        const mov = res?.movimentacao;
        set((state) => ({
            ferramental: state.ferramental.filter((f) => f.id !== id),
            estoque: itemAtualizado
                ? state.estoque.map((i) => (i.id === itemAtualizado.id ? { ...i, ...itemAtualizado } : i))
                : state.estoque,
            movimentacoesEstoque: mov
                ? [mov, ...(state.movimentacoesEstoque || [])]
                : state.movimentacoesEstoque,
        }));
        useAppStore.getState().fetchFerramentasMaquina().catch(() => {});
    },
}));

setTurnosCache(useAppStore.getState().configuracoesGlobais?.turnos || []);
useAppStore.subscribe((state, prev) => {
    if (state.configuracoesGlobais?.turnos !== prev.configuracoesGlobais?.turnos) {
        setTurnosCache(state.configuracoesGlobais?.turnos || []);
    }
});

