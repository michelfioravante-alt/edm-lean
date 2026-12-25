# ARCHITECTURE — EDM Lean

Guia técnico curto e objetivo para desenvolvedores e agentes de IA entenderem rapidamente a arquitetura, as regras de negócio e o ciclo dos dados do projeto.

---

## 1. Stack & Deploy
- **Front**: React 18, Vite 5, TailwindCSS 3, Zustand, Lucide, Chart.js, ExcelJS (lazy).
- **Back**: Supabase (PostgreSQL 17, Auth, RLS, Realtime, Storage `os-prints`).
- **Deploy**: Vercel automático a cada push na branch `main` (`https://edmlean.com.br`).
- **Dev local**: `npm run dev` → `http://localhost:5174` (`vite.config.js`).

---

## 2. Mapa de Pastas (`src/`)

| Caminho | Responsabilidade |
|---|---|
| `src/App.jsx` | Roteamento por view + guard de sessão, trial (`30d` no plano `piloto`) e `/join/{codigo}` |
| `src/store/useAuthStore.js` | Auth Supabase, perfil (`admin` / `programmer`), empresa, login por PIN |
| `src/store/useAppStore.js` | Estado global (Kanban, Moldes, Clientes, Estoque, Ferramental, Realtime, fila offline) |
| `src/services/*.js` | Camada de acesso ao Supabase (um serviço por domínio; `osService.js` chama RPCs de OS) |
| `src/utils/osPayload.js` | Fronteira única camelCase ↔ snake_case para `ordens_servico` |
| `src/constants/osWorkflow.js` | Regras de negócio puras: roteiros, `kanbanPrecisaProgramar`, `progressoMolde`, `etapaAnteriorPendente`, `horasKanban`, `agruparCarteira` |
| `src/constants/sectorConstants.js` | Definição dos setores (`CNC`, `EDM_FIO`, `CONVENCIONAL`, `EXTERNO`, `TODOS`), colunas e pausas |
| `src/pages/` | Telas: `HomeGerente`, `Carteira`, `Moldes`, `Dashboard`, `Registros`, `Estoque`, `Ferramental`, `Clientes`, `ConfigSettings`, `LandingPage`, `Login`, `JoinCompany` |
| `src/components/kanban/` | `Board`, `Card`, `NovaOSForm`, `EditOSModal`, `ProgramarKanbanModal`, `TransitionModal`, `PauseModal`, `FimCorteNoturnoModal`, `AfericaoModal`, `AcompanhamentoModal`, `RelatorioEncerramentoModal` |
| `supabase/sql/01..29` | Scripts SQL idempotentes aplicados em ordem no Supabase |

---

## 3. Regras de Negócio Essenciais

### Setores & Programação CAM
- **`CNC` e `EDM_FIO`**: exigem `programado = true` antes de entrar em `Set-up` (validado no front e na RPC `mover_os`).
- **`CONVENCIONAL`** (fresa, torno, retífica, furadeira): nasce com `programado = true` e é isento de CAM na `mover_os`.
- **`EXTERNO`** (tratamento térmico / terceiros): isento de CAM e pode concluir direto de `Em Usinagem (No terceiro) → Concluído`.

### Transições, Trava de Máquina & Qualidade
- **Colunas**: `aFazer` (`A fazer`) → `setup` (`Set-up`) → `emCorte` (`Em Usinagem`) → `afericao` (`Inspeção`) → `concluido` (`Concluído`).
- **Máquina ocupada**: a mesma máquina não pode ter duas O.S. ativas (não pausadas) simultaneamente em **`setup` OU `emCorte`** (validado no `Board.jsx` e nas RPCs `mover_os` / `retomar_os`).
- **Inspeção obrigatória**: `emCorte → concluido` exige passar por `afericao` (exceto `EXTERNO`), gravando `resultado_afericao` (`Aprovada` / `Refugo`) e opcionalmente gerando retrabalho.
- **Split de lote (`quantidade > 1`)**: ao dividir na conclusão, passa pelo `AfericaoModal`, divide tempos e `valor_orcado` proporcionalmente e limpa máquina/operador/aferição no cartão restante.
- **Encadeamento multi-etapa**: quando uma peça tem várias etapas (`os_grupo_id` + `roteiro_ordem`), cartões dependentes em `A fazer` exibem `Aguardando <setor> · <status> (máquina)` e pedem confirmação caso alguém tente iniciar set-up antes da etapa anterior concluir.
- **Corte Noturno & Pausa Retroativa**: cartões em `Em Usinagem` podem ser marcados como `Corte noturno` (`ordens_servico.corte_noturno`). Ao mover de `Em Usinagem → Inspeção` (se noturno, se virou meia-noite ou se máquina `roda_noturno` rodou `>= 4h`), abre `FimCorteNoturnoModal` para informar as horas reais cortadas ou o horário exato de parada (via `horas_corte_manual` / `fim_fase_real` na RPC `mover_os`), descartando horas ociosas da madrugada. O `PauseModal` também permite lançar paradas retroativas (com virada de meia-noite) para qualquer motivo padrão via `registrar_pausa_os`.
- **Resiliência Offline (Nível 1 + 2)**: Service Worker PWA (`public/sw.js`), cache do perfil de auth (`useAuthStore`) e snapshot local por empresa (`offlineSnapshot.js`) permitem abrir/dar F5 sem internet; fila persistente em `localStorage` (`networkQueue.js`) captura tanto offline real quanto "falso online" (timeout / `Failed to fetch`) para mover, pausar, retomar, pausa retroativa e edições rápidas (`corte_noturno`, `entregue_em`, lote), preservando o horário real do clique (`acao_offline_em` em `mover_os`) e isolando conflitos por item sem travar a fila (`FilaOfflineModal` acessível pelo indicador de rede no `Header`).

### Moldes, Entrega & Ferramental
- **Moldes (`public.moldes` + `ordens_servico.codigo_molde`)**: qualquer O.S. criada ou editada com o mesmo `codigo_molde` agrupa automaticamente no mesmo Molde (`molde::<CODIGO>`).
- **Progresso do Molde**: média ponderada dos kanbans (`Fila/A programar: 0%`, `A fazer programado: 15%`, `Set-up: 35%`, `Em Usinagem: 65%`, `Inspeção: 85%`, `Concluído: 100%`).
- **Ciclo de Entrega (`entregue_em`)**: peças/moldes concluídos entram em *Prontas p/ retirada* até o gestor clicar em **Marcar entregue** (Carteira) ou **Entregar molde** (Moldes).
- **Entrada unificada**: criar/editar O.S. ou Molde garante automaticamente o registro em `public.clientes` (`garantirCliente`) e `public.moldes` (`garantirMolde`).
- **Ferramental CNC & Usinagem**: serializa 1 unidade do SKU (`CNC`, `TORNO` ou `CONVENCIONAL`), suporta ciclo completo (**Alocar na máquina `em_uso` — direto no Set-up do Kanban ou na aba Ferramental → somar horas de corte ao concluir O.S. → Devolver à ferramentaria / Reafiar zerando horas / Quebra + Substituição em 1 clique no PauseModal sem baixa dupla / Remover com opção de devolução ao estoque**) e exibe o histórico de **Ferramentas & Quebras** na Ficha da O.S., no Relatório de Encerramento e no Relatório do Molde.
- **Estoque & Insumos**: quantidades `numeric(12,3)` suportando decimais (`kg`, `L`, `m`), edição de SKU, auditoria desde o saldo inicial em `movimentacoes_estoque`, bloqueio de saldo negativo na RPC `movimentar_estoque`, troca de consumível encerrando o ciclo anterior com `horas_produzidas` reais da máquina e Realtime ativo em todas as tabelas de insumos/ferramental.
- **Indicadores, Tema & Demo**: Dashboard com OTD (% no prazo), Composição do Lead Time, Evolução diária de produção, Eficiência CAM, Margem (somente O.S. precificadas), Quebras de ferramenta e Saúde dos Moldes; alternador **Modo Claro / Escuro** no Header (`data-theme` + `chartTheme.js`), atalho da **Calculadora EDM** e gerador/limpador `[DEMO]` em `Configurações` (`demoSeedService.js`).

---

## 4. Ciclo dos Dados (Sem perda após 48h)

| Tela / Consulta | Fonte de dados (`osService.js`) |
|---|---|
| **Kanban (coluna Concluído)** | Filtra visualmente últimas `48h` (máx. 20 cards) para manter o quadro leve |
| **Workspace inicial (`fetchAllAtivas`)** | Todas abertas + todas concluídas **ainda não entregues** (`entregue_em is null`) + últimas `48h` |
| **Moldes (`fetchTodasDeMoldes`)** | Todas as O.S. com `codigo_molde` preenchido (sem corte de 48h), mescladas ao estado ao vivo |
| **Dashboard (`fetchConcluidasPeriodo`)** | Concluídas direto do banco no período (`hoje`, `semana`, `mes`, `YYYY-MM`) |
| **Carteira → Entregues (`fetchEntregues`)** | Todas as O.S. com `entregue_em` preenchido sob demanda |
| **Registros (`fetchHistoricoRegistros`)** | Histórico completo do banco por mês (`YYYY-MM`) ou recentes + busca textual (`searchHistorico`) |

---

## 5. Contrato do Banco (Supabase / PostgreSQL)

- **Multi-tenant**: todas as 23 tabelas em `public` têm `empresa_id` e **RLS ativo (`TO authenticated`)** usando `public.get_user_empresa_id()` + policies restritivas `plano_ativo_*` (`public.empresa_pode_escrever()`).
- **Proteção de estado por triggers**:
  - `trg_os_proteger_estado`: bloqueia `UPDATE` direto em `status`, `tempos_fases`, `pausas` e `timestamp_entrada_*`; mudanças de estado passam obrigatoriamente pelas RPCs `SECURITY DEFINER`: `mover_os`, `pausar_os`, `retomar_os`, `registrar_pausa_os`, `excluir_os`.
  - `trg_estoque_proteger_quantidade`: saldo só muda via `movimentar_estoque` / `decrementar_estoque`.
- **Segurança financeira**: `valor_orcado` fica isolado em `public.os_valores` (RLS exclusivo `usuario_e_admin()`).
- **Migrations**: sempre adicionar novo script numerado e idempotente em `supabase/sql/` (`30_...sql`), aplicar no Supabase e rodar os Advisors (`security` + `performance`).
