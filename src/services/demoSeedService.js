import { supabase } from './supabase';
import { useAuthStore } from '../store/useAuthStore';

const TAG = '[DEMO]';

function getEmpresaId() {
    const { user, empresaId } = useAuthStore.getState();
    if (!user || !empresaId) throw new Error('Usuário não autenticado.');
    return empresaId;
}

function diasAtrasIso(dias, hora = 10) {
    const d = new Date();
    d.setDate(d.getDate() - dias);
    d.setHours(hora, 0, 0, 0);
    return d.toISOString();
}

function dataYmd(offsetDias) {
    const d = new Date();
    d.setDate(d.getDate() + offsetDias);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

export const demoSeedService = {
    async temDadosDemo() {
        const empresaId = getEmpresaId();
        const { count, error } = await supabase
            .from('ordens_servico')
            .select('id', { count: 'exact', head: true })
            .eq('empresa_id', empresaId)
            .ilike('observacoes', `%${TAG}%`);
        if (error) return false;
        return (count || 0) > 0;
    },

    async limparDadosDemo() {
        const empresaId = getEmpresaId();

        // 1. O.S. demo (CASCADE limpa os_valores e os_eventos)
        await supabase.from('ordens_servico').delete().eq('empresa_id', empresaId).ilike('observacoes', `%${TAG}%`);

        // 2. Moldes demo
        await supabase.from('moldes').delete().eq('empresa_id', empresaId).ilike('codigo', 'M-DEMO-%');

        // 3. Históricos e ferramental demo
        await supabase.from('historico_quebras_estoque').delete().eq('empresa_id', empresaId).ilike('item_nome', `%${TAG}%`);
        await supabase.from('historico_consumiveis').delete().eq('empresa_id', empresaId).ilike('item_nome', `%${TAG}%`);
        await supabase.from('movimentacoes_estoque').delete().eq('empresa_id', empresaId).ilike('item_nome', `%${TAG}%`);
        await supabase.from('ferramentas_maquina').delete().eq('empresa_id', empresaId).ilike('item_nome', `%${TAG}%`);
        await supabase.from('historico_ferramental').delete().eq('empresa_id', empresaId).ilike('observacao', `%${TAG}%`);
        await supabase.from('ferramental').delete().eq('empresa_id', empresaId).ilike('nome', `%${TAG}%`);
        await supabase.from('estoque_itens').delete().eq('empresa_id', empresaId).ilike('nome', `%${TAG}%`);

        // 4. Cadastros base demo
        await supabase.from('fornecedores').delete().eq('empresa_id', empresaId).ilike('nome', `%${TAG}%`);
        await supabase.from('clientes').delete().eq('empresa_id', empresaId).ilike('nome', `%${TAG}%`);
        await supabase.from('programadores').delete().eq('empresa_id', empresaId).ilike('nome', `%${TAG}%`);
        await supabase.from('operadores').delete().eq('empresa_id', empresaId).ilike('nome', `%${TAG}%`);
        await supabase.from('maquinas').delete().eq('empresa_id', empresaId).ilike('nome', `%${TAG}%`);
    },

    async preencherDadosDemo() {
        const empresaId = getEmpresaId();
        const role = useAuthStore.getState().role;

        // Limpa eventual demo anterior para não duplicar
        await demoSeedService.limparDadosDemo();

        // 1. Máquinas
        const { data: maqs, error: errMaq } = await supabase
            .from('maquinas')
            .insert([
                { empresa_id: empresaId, nome: `ROMI D600 ${TAG}`, setor: 'CNC', custo_hora: 95, horas_disponiveis_dia: 16, roda_noturno: false, especificacao: '600×530×580 · BT40' },
                { empresa_id: empresaId, nome: `Doosan DNM 5700 ${TAG}`, setor: 'CNC', custo_hora: 125, horas_disponiveis_dia: 16, roda_noturno: true, especificacao: '1050×570×510 · BT40 · Magazine 30T' },
                { empresa_id: empresaId, nome: `AgieCharmilles FI240 ${TAG}`, setor: 'EDM_FIO', custo_hora: 140, horas_disponiveis_dia: 20, roda_noturno: true, especificacao: '350×250×256 · Fio Ø0.25mm' },
                { empresa_id: empresaId, nome: `Fresadora Ferramenteira ${TAG}`, setor: 'CONVENCIONAL', custo_hora: null, horas_disponiveis_dia: 8, roda_noturno: false, especificacao: 'ISO 40 · Mesa 1270×254' },
            ])
            .select();
        if (errMaq) throw errMaq;

        const maqCnc1 = maqs.find((m) => m.nome.startsWith('ROMI'));
        const maqCnc2 = maqs.find((m) => m.nome.startsWith('Doosan'));
        const maqEdm = maqs.find((m) => m.nome.startsWith('Agie'));
        const maqConv = maqs.find((m) => m.nome.startsWith('Fresadora'));

        // 2. Operadores & Programadores
        await supabase.from('operadores').insert([
            { empresa_id: empresaId, nome: `Carlos Silva ${TAG}`, setor: 'CNC' },
            { empresa_id: empresaId, nome: `Marcos Souza ${TAG}`, setor: 'EDM_FIO' },
            { empresa_id: empresaId, nome: `Rafael Lima ${TAG}`, setor: 'CONVENCIONAL' },
        ]);

        await supabase.from('programadores').insert([
            { empresa_id: empresaId, nome: `André CAM ${TAG}`, setor: 'CNC' },
            { empresa_id: empresaId, nome: `Lucas Fio ${TAG}`, setor: 'EDM_FIO' },
        ]);

        // 3. Clientes & Fornecedores
        await supabase.from('clientes').insert([
            { empresa_id: empresaId, nome: `Metalúrgica Alfa ${TAG}`, email: 'engenharia@alfa-demo.com.br', telefone: '(54) 99911-0001' },
            { empresa_id: empresaId, nome: `Plásticos Beta ${TAG}`, email: 'compras@beta-demo.com.br', telefone: '(54) 99911-0002' },
            { empresa_id: empresaId, nome: `AutoPeças Gama ${TAG}`, email: 'pcp@gama-demo.com.br', telefone: '(54) 99911-0003' },
        ]);

        const { data: forns } = await supabase
            .from('fornecedores')
            .insert([
                { empresa_id: empresaId, nome: `Térmica Precisão ${TAG}`, tipo: 'tratamento_termico' },
                { empresa_id: empresaId, nome: `Retífica Sul ${TAG}`, tipo: 'retifica' },
            ])
            .select();
        const fornTT = forns?.[0];
        const fornRet = forns?.[1];

        // 4. Moldes
        await supabase.from('moldes').insert([
            {
                empresa_id: empresaId,
                codigo: 'M-DEMO-01',
                cliente: `Metalúrgica Alfa ${TAG}`,
                prazo_entrega: dataYmd(5),
                descricao: `Molde injeção tampa técnica ${TAG}`,
                status: 'ativo',
            },
            {
                empresa_id: empresaId,
                codigo: 'M-DEMO-02',
                cliente: `Plásticos Beta ${TAG}`,
                prazo_entrega: dataYmd(-1),
                descricao: `Molde sopro frasco 500ml ${TAG}`,
                status: 'ativo',
            },
        ]);

        // 5. Ordens de Serviço (dentro do mês atual para acender todos os gráficos do Dashboard!)
        const diaMes = new Date().getDate();
        const clampDia = (d) => Math.min(d, Math.max(1, diaMes - 1));
        const d1 = clampDia(1);
        const d2 = clampDia(2);
        const d3 = clampDia(4);
        const d4 = clampDia(6);
        const d5 = clampDia(8);
        const d6 = clampDia(10);

        const osRows = [
            // --- CONCLUÍDAS ---
            {
                empresa_id: empresaId,
                codigo_peca: 'CAV-01',
                cliente: `Metalúrgica Alfa ${TAG}`,
                codigo_molde: 'M-DEMO-01',
                componente_molde: 'Cavidade Superior',
                setor: 'CNC',
                status: 'Concluído',
                quantidade: 2,
                quantidade_concluida: 2,
                programado: true,
                programador: `André CAM ${TAG}`,
                maquina_nome: maqCnc1.nome,
                operador_atual: `Carlos Silva ${TAG}`,
                resultado_afericao: 'Aprovada',
                prazo_entrega: dataYmd(-d5 + 1),
                tempo_estimado_setup_horas: 1,
                tempo_estimado_setup_minutos: 0,
                tempo_estimado_corte_horas: 6,
                tempo_estimado_corte_minutos: 30,
                tempos_fases: { setup: 0.9, emCorte: 5.8, afericao: 0.5 },
                historico_pausas: [{ motivo: 'Ajuste de Offset / Zero', duracaoHoras: 0.4 }],
                created_at: diasAtrasIso(d6, 8),
                timestamp_entrada_setup: diasAtrasIso(d5, 8),
                timestamp_entrada_emcorte: diasAtrasIso(d5, 9),
                timestamp_entrada_afericao: diasAtrasIso(d5, 15),
                timestamp_entrada_concluido: diasAtrasIso(d5, 16),
                entregue_em: diasAtrasIso(d4, 10),
                observacoes: `Peça de exemplo ${TAG}`,
                _valor: 1450,
            },
            {
                empresa_id: empresaId,
                codigo_peca: 'MAT-04',
                cliente: `Plásticos Beta ${TAG}`,
                codigo_molde: 'M-DEMO-02',
                componente_molde: 'Matriz Corte',
                setor: 'EDM_FIO',
                status: 'Concluído',
                quantidade: 4,
                quantidade_concluida: 4,
                programado: true,
                programador: `Lucas Fio ${TAG}`,
                maquina_nome: maqEdm.nome,
                operador_atual: `Marcos Souza ${TAG}`,
                resultado_afericao: 'Aprovada',
                prazo_entrega: dataYmd(-d4 + 2),
                tempo_estimado_setup_horas: 0,
                tempo_estimado_setup_minutos: 45,
                tempo_estimado_corte_horas: 8,
                tempo_estimado_corte_minutos: 0,
                tempos_fases: { setup: 0.7, emCorte: 7.6, afericao: 0.4 },
                historico_pausas: [{ motivo: 'Troca de Insumo', duracaoHoras: 0.5 }],
                created_at: diasAtrasIso(d5, 9),
                timestamp_entrada_setup: diasAtrasIso(d4, 7),
                timestamp_entrada_emcorte: diasAtrasIso(d4, 8),
                timestamp_entrada_afericao: diasAtrasIso(d4, 16),
                timestamp_entrada_concluido: diasAtrasIso(d4, 17),
                entregue_em: diasAtrasIso(d3, 11),
                observacoes: `Corte fio 3 passes ${TAG}`,
                _valor: 1980,
            },
            {
                empresa_id: empresaId,
                codigo_peca: 'PUN-12',
                cliente: `AutoPeças Gama ${TAG}`,
                setor: 'CNC',
                status: 'Concluído',
                quantidade: 6,
                quantidade_concluida: 6,
                programado: true,
                programador: `André CAM ${TAG}`,
                maquina_nome: maqCnc2.nome,
                operador_atual: `Carlos Silva ${TAG}`,
                resultado_afericao: 'Refugo',
                motivo_refugo: 'Medida fora de tolerância (+0.08mm)',
                prazo_entrega: dataYmd(-d4),
                tempo_estimado_setup_horas: 1,
                tempo_estimado_setup_minutos: 0,
                tempo_estimado_corte_horas: 3,
                tempo_estimado_corte_minutos: 30,
                tempos_fases: { setup: 1.2, emCorte: 4.1, afericao: 0.6 },
                historico_pausas: [{ motivo: 'Quebra de Ferramenta', duracaoHoras: 0.8 }],
                created_at: diasAtrasIso(d4, 8),
                timestamp_entrada_setup: diasAtrasIso(d3, 8),
                timestamp_entrada_emcorte: diasAtrasIso(d3, 9),
                timestamp_entrada_afericao: diasAtrasIso(d3, 14),
                timestamp_entrada_concluido: diasAtrasIso(d3, 15),
                entregue_em: diasAtrasIso(d3, 16),
                observacoes: `Exemplo com refugo ${TAG}`,
                _valor: 920,
            },
            {
                empresa_id: empresaId,
                codigo_peca: 'PUN-12-R',
                cliente: `AutoPeças Gama ${TAG}`,
                setor: 'CNC',
                status: 'Concluído',
                is_retrabalho: true,
                quantidade: 6,
                quantidade_concluida: 6,
                programado: true,
                programador: `André CAM ${TAG}`,
                maquina_nome: maqCnc1.nome,
                operador_atual: `Carlos Silva ${TAG}`,
                resultado_afericao: 'Aprovada',
                prazo_entrega: dataYmd(-d2 + 1),
                tempo_estimado_setup_horas: 0,
                tempo_estimado_setup_minutos: 45,
                tempo_estimado_corte_horas: 3,
                tempo_estimado_corte_minutos: 15,
                tempos_fases: { setup: 0.6, emCorte: 3.1, afericao: 0.4 },
                historico_pausas: [],
                created_at: diasAtrasIso(d3, 15),
                timestamp_entrada_setup: diasAtrasIso(d2, 8),
                timestamp_entrada_emcorte: diasAtrasIso(d2, 9),
                timestamp_entrada_afericao: diasAtrasIso(d2, 13),
                timestamp_entrada_concluido: diasAtrasIso(d2, 14),
                entregue_em: null, // Pronta p/ retirada!
                observacoes: `Retrabalho aprovado ${TAG}`,
                _valor: 920,
            },
            {
                empresa_id: empresaId,
                codigo_peca: 'BUC-08',
                cliente: `AutoPeças Gama ${TAG}`,
                setor: 'CONVENCIONAL',
                status: 'Concluído',
                quantidade: 10,
                quantidade_concluida: 10,
                programado: true,
                maquina_nome: maqConv.nome,
                operador_atual: `Rafael Lima ${TAG}`,
                resultado_afericao: 'Aprovada',
                prazo_entrega: dataYmd(-d2 + 2),
                tempo_estimado_setup_horas: 0,
                tempo_estimado_setup_minutos: 30,
                tempo_estimado_corte_horas: 2,
                tempo_estimado_corte_minutos: 30,
                tempos_fases: { setup: 0.5, emCorte: 2.3, afericao: 0.3 },
                historico_pausas: [{ motivo: 'Troca de Inserto', duracaoHoras: 0.3 }],
                created_at: diasAtrasIso(d3, 9),
                timestamp_entrada_setup: diasAtrasIso(d2, 10),
                timestamp_entrada_emcorte: diasAtrasIso(d2, 11),
                timestamp_entrada_afericao: diasAtrasIso(d2, 14),
                timestamp_entrada_concluido: diasAtrasIso(d2, 15),
                entregue_em: diasAtrasIso(d1, 9),
                observacoes: `Usinagem convencional ${TAG}`,
                _valor: 640,
            },
            {
                empresa_id: empresaId,
                codigo_peca: 'INS-22',
                cliente: `Metalúrgica Alfa ${TAG}`,
                codigo_molde: 'M-DEMO-01',
                componente_molde: 'Postiço Refrigeração',
                setor: 'EDM_FIO',
                status: 'Concluído',
                quantidade: 3,
                quantidade_concluida: 3,
                programado: true,
                programador: `Lucas Fio ${TAG}`,
                maquina_nome: maqEdm.nome,
                operador_atual: `Marcos Souza ${TAG}`,
                resultado_afericao: 'Aprovada',
                prazo_entrega: dataYmd(-d1 + 2),
                tempo_estimado_setup_horas: 0,
                tempo_estimado_setup_minutos: 30,
                tempo_estimado_corte_horas: 5,
                tempo_estimado_corte_minutos: 0,
                tempos_fases: { setup: 0.5, emCorte: 4.8, afericao: 0.4 },
                historico_pausas: [],
                created_at: diasAtrasIso(d2, 8),
                timestamp_entrada_setup: diasAtrasIso(d1, 8),
                timestamp_entrada_emcorte: diasAtrasIso(d1, 9),
                timestamp_entrada_afericao: diasAtrasIso(d1, 14),
                timestamp_entrada_concluido: diasAtrasIso(d1, 15),
                entregue_em: null, // Pronta p/ retirada!
                observacoes: `Eletrofio concluído ${TAG}`,
                _valor: 1320,
            },
            {
                empresa_id: empresaId,
                codigo_peca: 'TT-CAV-01',
                cliente: `Metalúrgica Alfa ${TAG}`,
                codigo_molde: 'M-DEMO-01',
                componente_molde: 'Têmpera Cavidade',
                setor: 'EXTERNO',
                status: 'Concluído',
                quantidade: 2,
                quantidade_concluida: 2,
                programado: true,
                fornecedor_id: fornTT?.id || null,
                fornecedor_nome: fornTT?.nome || `Térmica Precisão ${TAG}`,
                enviado_em: diasAtrasIso(d5, 10),
                voltou_em: diasAtrasIso(d2, 14),
                prazo_entrega: dataYmd(-d1),
                resultado_afericao: 'Aprovada',
                tempos_fases: { setup: 0, emCorte: 0, afericao: 0.2 },
                historico_pausas: [],
                created_at: diasAtrasIso(d5, 9),
                timestamp_entrada_emcorte: diasAtrasIso(d5, 10),
                timestamp_entrada_concluido: diasAtrasIso(d2, 14),
                entregue_em: diasAtrasIso(d1, 10),
                observacoes: `Têmpera a vácuo 52 HRC ${TAG}`,
                _valor: null, // Sem preço — testa aviso "(1 sem preço fora do cálculo)"!
            },
            {
                empresa_id: empresaId,
                codigo_peca: 'RET-09',
                cliente: `Plásticos Beta ${TAG}`,
                setor: 'EXTERNO',
                status: 'Concluído',
                quantidade: 4,
                quantidade_concluida: 4,
                programado: true,
                fornecedor_id: fornRet?.id || null,
                fornecedor_nome: fornRet?.nome || `Retífica Sul ${TAG}`,
                enviado_em: diasAtrasIso(d4, 9),
                voltou_em: diasAtrasIso(d1, 16),
                prazo_entrega: dataYmd(-d2), // Concluída com 1 dia de atraso -> entra no OTD atrasadas!
                resultado_afericao: 'Aprovada',
                tempos_fases: { setup: 0, emCorte: 0, afericao: 0.3 },
                historico_pausas: [],
                created_at: diasAtrasIso(d4, 8),
                timestamp_entrada_emcorte: diasAtrasIso(d4, 9),
                timestamp_entrada_concluido: diasAtrasIso(d1, 16),
                entregue_em: diasAtrasIso(0, 9),
                observacoes: `Retífica plana externa ${TAG}`,
                _valor: 780,
            },

            // --- ATIVAS (Chão ao vivo) ---
            {
                empresa_id: empresaId,
                codigo_peca: 'NUC-02',
                cliente: `Metalúrgica Alfa ${TAG}`,
                codigo_molde: 'M-DEMO-01',
                componente_molde: 'Núcleo Inferior',
                setor: 'CNC',
                status: 'Em Usinagem',
                quantidade: 2,
                programado: true,
                programador: `André CAM ${TAG}`,
                maquina_nome: maqCnc1.nome,
                operador_atual: `Carlos Silva ${TAG}`,
                prazo_entrega: dataYmd(2),
                tempo_estimado_setup_horas: 1,
                tempo_estimado_setup_minutos: 0,
                tempo_estimado_corte_horas: 5,
                tempo_estimado_corte_minutos: 0,
                tempos_fases: { setup: 0.8, emCorte: 2.1, afericao: 0 },
                historico_pausas: [],
                created_at: diasAtrasIso(2, 8),
                timestamp_entrada_setup: diasAtrasIso(1, 14),
                timestamp_entrada_emcorte: new Date(Date.now() - 2 * 3600000).toISOString(),
                observacoes: `Em usinagem agora ${TAG}`,
                _valor: 1650,
            },
            {
                empresa_id: empresaId,
                codigo_peca: 'FIO-77',
                cliente: `Plásticos Beta ${TAG}`,
                codigo_molde: 'M-DEMO-02',
                componente_molde: 'Gaveta Lateral',
                setor: 'EDM_FIO',
                status: 'Em Usinagem',
                quantidade: 2,
                programado: true,
                programador: `Lucas Fio ${TAG}`,
                maquina_nome: maqEdm.nome,
                operador_atual: `Marcos Souza ${TAG}`,
                is_pausado: true,
                motivo_pausa: 'Falta de Material',
                observacao_pausa: `Aguardando verificação de bloco ${TAG}`,
                data_pausa: new Date(Date.now() - 2.6 * 3600000).toISOString(),
                prazo_entrega: dataYmd(0), // Vence hoje!
                tempo_estimado_setup_horas: 0,
                tempo_estimado_setup_minutos: 40,
                tempo_estimado_corte_horas: 7,
                tempo_estimado_corte_minutos: 0,
                tempos_fases: { setup: 0.6, emCorte: 1.5, afericao: 0 },
                historico_pausas: [],
                created_at: diasAtrasIso(2, 10),
                timestamp_entrada_setup: diasAtrasIso(1, 10),
                timestamp_entrada_emcorte: diasAtrasIso(1, 11),
                observacoes: `Pausada há +2h (gera aviso automático) ${TAG}`,
                _valor: 1850,
            },
            {
                empresa_id: empresaId,
                codigo_peca: 'PLA-15',
                cliente: `AutoPeças Gama ${TAG}`,
                setor: 'CNC',
                status: 'Set-up',
                quantidade: 4,
                programado: true,
                programador: `André CAM ${TAG}`,
                maquina_nome: maqCnc2.nome,
                operador_atual: `Carlos Silva ${TAG}`,
                prazo_entrega: dataYmd(3),
                tempo_estimado_setup_horas: 1,
                tempo_estimado_setup_minutos: 15,
                tempo_estimado_corte_horas: 4,
                tempo_estimado_corte_minutos: 0,
                tempos_fases: { setup: 0, emCorte: 0, afericao: 0 },
                historico_pausas: [],
                created_at: diasAtrasIso(1, 9),
                timestamp_entrada_setup: new Date(Date.now() - 40 * 60000).toISOString(),
                observacoes: `Em preparação de setup ${TAG}`,
                _valor: 1120,
            },
            {
                empresa_id: empresaId,
                codigo_peca: 'PIN-30',
                cliente: `Metalúrgica Alfa ${TAG}`,
                codigo_molde: 'M-DEMO-01',
                componente_molde: 'Pinos Extratores',
                setor: 'CONVENCIONAL',
                status: 'Inspeção',
                quantidade: 8,
                programado: true,
                maquina_nome: maqConv.nome,
                operador_atual: `Rafael Lima ${TAG}`,
                prazo_entrega: dataYmd(1),
                tempo_estimado_setup_horas: 0,
                tempo_estimado_setup_minutos: 30,
                tempo_estimado_corte_horas: 2,
                tempo_estimado_corte_minutos: 0,
                tempos_fases: { setup: 0.4, emCorte: 1.9, afericao: 0 },
                historico_pausas: [],
                created_at: diasAtrasIso(1, 8),
                timestamp_entrada_afericao: new Date(Date.now() - 25 * 60000).toISOString(),
                observacoes: `Aguardando inspeção dimensional ${TAG}`,
                _valor: 540,
            },
            {
                empresa_id: empresaId,
                codigo_peca: 'CAV-99',
                cliente: `Plásticos Beta ${TAG}`,
                codigo_molde: 'M-DEMO-02',
                componente_molde: 'Tampa Bico',
                setor: 'CNC',
                status: 'A fazer',
                quantidade: 1,
                programado: false, // A programar!
                prazo_entrega: dataYmd(-1), // Atrasada!
                tempo_estimado_setup_horas: 0,
                tempo_estimado_setup_minutos: 0,
                tempo_estimado_corte_horas: 0,
                tempo_estimado_corte_minutos: 0,
                tempos_fases: { setup: 0, emCorte: 0, afericao: 0 },
                historico_pausas: [],
                created_at: diasAtrasIso(3, 8),
                observacoes: `Pendente de programação CAM ${TAG}`,
                _valor: 1300,
            },
            {
                empresa_id: empresaId,
                codigo_peca: 'NIT-05',
                cliente: `AutoPeças Gama ${TAG}`,
                setor: 'EXTERNO',
                status: 'Em Usinagem',
                quantidade: 3,
                programado: true,
                fornecedor_id: fornTT?.id || null,
                fornecedor_nome: fornTT?.nome || `Térmica Precisão ${TAG}`,
                enviado_em: diasAtrasIso(3, 10),
                prazo_entrega: dataYmd(4),
                tempos_fases: { setup: 0, emCorte: 0, afericao: 0 },
                historico_pausas: [],
                created_at: diasAtrasIso(3, 9),
                timestamp_entrada_emcorte: diasAtrasIso(3, 10),
                observacoes: `Nitretação em andamento no terceiro ${TAG}`,
                _valor: 490,
            },
        ];

        const payloads = osRows.map(({ _valor, ...row }) => row);
        const { data: insertedOs, error: errOs } = await supabase
            .from('ordens_servico')
            .insert(payloads)
            .select('id, codigo_peca');
        if (errOs) throw errOs;

        // Valores orçados (apenas gestor tem RLS em os_valores)
        if (role === 'admin' && insertedOs?.length) {
            const mapaValor = new Map(osRows.map((r) => [r.codigo_peca, r._valor]));
            const valores = insertedOs
                .map((o) => ({ os_id: o.id, empresa_id: empresaId, valor_orcado: mapaValor.get(o.codigo_peca) }))
                .filter((v) => v.valor_orcado != null);
            if (valores.length) {
                await supabase.from('os_valores').upsert(valores, { onConflict: 'os_id' });
            }
        }

        // 6. Estoque + Movimentações + Consumíveis + Quebras + Ferramental
        const { data: itensEst, error: errEst } = await supabase
            .from('estoque_itens')
            .insert([
                { empresa_id: empresaId, nome: `Fresa Topo Ø10mm ${TAG}`, setor: 'CNC', categoria: 'ferramenta', quantidade: 6, alerta_minimo: 3, unidade: 'un', custo_unitario: 145 },
                { empresa_id: empresaId, nome: `Fio Latão Ø0.25mm ${TAG}`, setor: 'EDM_FIO', categoria: 'insumo', quantidade: 2, alerta_minimo: 3, unidade: 'rolo', especificacao: 'Rolo 5 kg', custo_unitario: 310 },
                { empresa_id: empresaId, nome: `Resina Deionizadora ${TAG}`, setor: 'EDM_FIO', categoria: 'insumo', quantidade: 25, alerta_minimo: 10, unidade: 'L', especificacao: 'Saco 25 L', custo_unitario: 18 },
                { empresa_id: empresaId, nome: `Broca HSS Ø8mm ${TAG}`, setor: 'CONVENCIONAL', categoria: 'ferramenta', quantidade: 8, alerta_minimo: 2, unidade: 'un', custo_unitario: 38 },
            ])
            .select();
        if (errEst) throw errEst;

        const estFresa = itensEst.find((i) => i.nome.startsWith('Fresa'));
        const estFio = itensEst.find((i) => i.nome.startsWith('Fio'));
        const estResina = itensEst.find((i) => i.nome.startsWith('Resina'));

        await supabase.from('movimentacoes_estoque').insert([
            { empresa_id: empresaId, estoque_item_id: estFresa?.id, item_nome: estFresa?.nome, tipo: 'entrada', quantidade: 8, quantidade_resultante: 8, motivo: 'Compra / recebimento', operador_nome: `Gestor ${TAG}` },
            { empresa_id: empresaId, estoque_item_id: estFresa?.id, item_nome: estFresa?.nome, tipo: 'saida', quantidade: 2, quantidade_resultante: 6, motivo: 'Consumo na produção', operador_nome: `Carlos Silva ${TAG}` },
            { empresa_id: empresaId, estoque_item_id: estFio?.id, item_nome: estFio?.nome, tipo: 'saida', quantidade: 1, quantidade_resultante: 2, motivo: `Troca na máquina (${maqEdm.nome})`, operador_nome: `Marcos Souza ${TAG}` },
        ]);

        // Ciclos de consumíveis com horas reais e estoque_item_id
        await supabase.from('historico_consumiveis').insert([
            {
                empresa_id: empresaId,
                maquina_id: maqEdm.id,
                estoque_item_id: estFio?.id || null,
                item_nome: estFio?.nome || `Fio Latão Ø0.25mm ${TAG}`,
                operador_nome: `Marcos Souza ${TAG}`,
                quantidade: 1,
                data_instalacao: diasAtrasIso(d6, 8),
                data_fim: diasAtrasIso(d3, 14),
                horas_produzidas: 18.4,
            },
            {
                empresa_id: empresaId,
                maquina_id: maqEdm.id,
                estoque_item_id: estResina?.id || null,
                item_nome: estResina?.nome || `Resina Deionizadora ${TAG}`,
                operador_nome: `Marcos Souza ${TAG}`,
                quantidade: 25,
                data_instalacao: diasAtrasIso(d6, 8),
                data_fim: diasAtrasIso(d1, 10),
                horas_produzidas: 29.6,
            },
            {
                empresa_id: empresaId,
                maquina_id: maqEdm.id,
                estoque_item_id: estFio?.id || null,
                item_nome: estFio?.nome || `Fio Latão Ø0.25mm ${TAG}`,
                operador_nome: `Marcos Souza ${TAG}`,
                quantidade: 1,
                data_instalacao: diasAtrasIso(d3, 14),
                data_fim: null,
                horas_produzidas: 0,
            },
        ]);

        // Quebras de ferramenta (alimenta o gráfico novo Quebras de Ferramenta)
        await supabase.from('historico_quebras_estoque').insert([
            {
                empresa_id: empresaId,
                estoque_item_id: estFresa?.id || null,
                item_nome: estFresa?.nome || `Fresa Topo Ø10mm ${TAG}`,
                maquina_nome: maqCnc2.nome,
                operador_nome: `Carlos Silva ${TAG}`,
                codigo_peca: 'PUN-12',
                observacao: `Quebra no desbaste de aço H13 ${TAG}`,
                created_at: diasAtrasIso(d3, 11),
            },
            {
                empresa_id: empresaId,
                estoque_item_id: estFresa?.id || null,
                item_nome: estFresa?.nome || `Fresa Topo Ø10mm ${TAG}`,
                maquina_nome: maqCnc1.nome,
                operador_nome: `Carlos Silva ${TAG}`,
                codigo_peca: 'CAV-01',
                observacao: `Lascamento no canto vivo ${TAG}`,
                created_at: diasAtrasIso(d5, 13),
            },
        ]);

        // Ferramental físico (1 alocado em máquina perto do alerta de vida útil, 1 disponível)
        const { data: ferrs } = await supabase
            .from('ferramental')
            .insert([
                {
                    empresa_id: empresaId,
                    nome: `Fresa Topo Ø10mm Metal Duro ${TAG}`,
                    tipo: 'Fresa',
                    codigo: 'FR-DEMO-01',
                    vida_util_horas: 40,
                    alerta_horas: 5,
                    horas_usadas: 36.5,
                    status: 'em_uso',
                    maquina_id: maqCnc1.id,
                    estoque_item_id: estFresa?.id || null,
                    observacao: `Alocada na ROMI D600 ${TAG}`,
                },
                {
                    empresa_id: empresaId,
                    nome: `Broca HSS Ø8mm ${TAG}`,
                    tipo: 'Broca',
                    codigo: 'BR-DEMO-02',
                    vida_util_horas: 30,
                    alerta_horas: 4,
                    horas_usadas: 11.2,
                    status: 'disponivel',
                    maquina_id: null,
                    observacao: `Disponível na ferramentaria ${TAG}`,
                },
            ])
            .select();

        if (ferrs?.[0]) {
            await supabase.from('historico_ferramental').insert({
                empresa_id: empresaId,
                ferramental_id: ferrs[0].id,
                evento: 'alocacao',
                maquina_nome: maqCnc1.nome,
                operador_nome: `Carlos Silva ${TAG}`,
                horas_no_evento: 36.5,
                observacao: `Alocada para demonstração ${TAG}`,
            });
        }

        return { totalOs: insertedOs?.length || 0 };
    },
};
