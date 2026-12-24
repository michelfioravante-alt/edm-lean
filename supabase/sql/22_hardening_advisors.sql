-- 22) Hardening e limpeza dos Advisors (Segurança + Performance)
-- Idempotente — seguro reaplicar em bancos novos ou já existentes.

-- 1. Fixar search_path em funções auxiliares (lint 0011)
alter function public._client_ip() set search_path = public;
alter function public.os_rpc_ativo() set search_path = public;
alter function public.os_transicao_permitida(text, text) set search_path = public;

-- 2. Revogar EXECUTE de anon em funções SECURITY DEFINER que exigem sessão (lint 0028)
-- Mantém anon apenas em buscar_empresa_por_codigo (/join/{codigo}) e registrar_conta_inicial (signUp sem sessão).
revoke execute on function public.marcar_onboarding_concluido(boolean) from anon;
revoke execute on function public.get_user_empresa_id() from anon;
revoke execute on function public.usuario_e_admin() from anon;

-- 3. Remover políticas RLS duplicadas/redundantes (lint 0006)
drop policy if exists "Usuários veem a própria empresa" on public.empresas;
drop policy if exists "Usuários veem ferramental da própria empresa" on public.ferramental;
drop policy if exists "Usuários veem fornecedores da sua empresa" on public.fornecedores;

-- 4. Unificar UPDATE em perfis + otimizar initplan com (select auth.uid()) (lints 0003 e 0006)
drop policy if exists "Admins atualizam perfis da mesma empresa" on public.perfis;
drop policy if exists "Usuários atualizam próprio perfil" on public.perfis;
drop policy if exists "Perfis atualizacao propria ou admin" on public.perfis;

create policy "Perfis atualizacao propria ou admin"
  on public.perfis
  for update
  to authenticated
  using (
    (id = (select auth.uid()))
    or ((empresa_id = public.get_user_empresa_id()) and public.usuario_e_admin())
  )
  with check (
    (id = (select auth.uid()))
    or (((empresa_id = public.get_user_empresa_id()) or (empresa_id is null)) and public.usuario_e_admin())
  );

-- 5. Otimizar initplan em convites_acesso com (select auth.uid()) e restringir a authenticated (lint 0003)
drop policy if exists "Gestores gerenciam convites" on public.convites_acesso;

create policy "Gestores gerenciam convites"
  on public.convites_acesso
  for all
  to authenticated
  using (
    exists (
      select 1
      from public.perfis p
      where p.id = (select auth.uid())
        and p.empresa_id = convites_acesso.empresa_id
        and p.funcao = 'admin'
    )
  )
  with check (
    exists (
      select 1
      from public.perfis p
      where p.id = (select auth.uid())
        and p.empresa_id = convites_acesso.empresa_id
        and p.funcao = 'admin'
    )
  );

-- 6. Restringir demais policies permissivas de {public} para TO authenticated
alter policy "Usuários gerenciam Clientes da sua empresa" on public.clientes to authenticated;
alter policy "Admins atualizam configuracoes da empresa" on public.configuracoes_empresa to authenticated;
alter policy "Usuários veem configurações da própria empresa" on public.configuracoes_empresa to authenticated;
alter policy "Usuários gerenciam Estoque da sua empresa" on public.estoque_itens to authenticated;
alter policy "Usuários gerenciam ferramental da própria empresa" on public.ferramental to authenticated;
alter policy "ftm_all" on public.ferramentas_maquina to authenticated;
alter policy "Usuários gerenciam fornecedores da sua empresa" on public.fornecedores to authenticated;
alter policy "Usuários gerenciam Histórico da sua empresa" on public.historico_consumiveis to authenticated;
alter policy "Usuários registram histórico ferramental da própria empresa" on public.historico_ferramental to authenticated;
alter policy "Usuários veem histórico ferramental da própria empresa" on public.historico_ferramental to authenticated;
alter policy "hqe_all" on public.historico_quebras_estoque to authenticated;
alter policy "Usuários gerenciam Kanban Auto da sua empresa" on public.kanbans_automaticos to authenticated;
alter policy "Usuários gerenciam Máquinas da sua empresa" on public.maquinas to authenticated;
alter policy "mov_est_insert" on public.movimentacoes_estoque to authenticated;
alter policy "mov_est_select" on public.movimentacoes_estoque to authenticated;
alter policy "Usuários atualizam Operadores da sua empresa" on public.operadores to authenticated;
alter policy "Usuários deletam Operadores da sua empresa" on public.operadores to authenticated;
alter policy "Usuários inserem Operadores na sua empresa" on public.operadores to authenticated;
alter policy "Usuários veem apenas Operadores da sua empresa" on public.operadores to authenticated;
alter policy "Usuários atualizam OS da sua empresa" on public.ordens_servico to authenticated;
alter policy "Usuários deletam OS da sua empresa" on public.ordens_servico to authenticated;
alter policy "Usuários inserem OS na sua empresa" on public.ordens_servico to authenticated;
alter policy "Usuários veem apenas OS da sua empresa" on public.ordens_servico to authenticated;
alter policy "os_eventos_insert" on public.os_eventos to authenticated;
alter policy "os_eventos_select" on public.os_eventos to authenticated;
alter policy "Usuários veem perfis da mesma empresa" on public.perfis to authenticated;
alter policy "Usuários gerenciam Programadores da sua empresa" on public.programadores to authenticated;

-- 7. Remover índices duplicados em ordens_servico (lint 0009)
drop index if exists public.idx_os_grupo;
drop index if exists public.idx_os_parent;

-- 8. Criar índices nas 12 foreign keys sem índice (lint 0001)
create index if not exists idx_ferramental_maquina_id on public.ferramental (maquina_id);
create index if not exists idx_ferramentas_maquina_empresa_id on public.ferramentas_maquina (empresa_id);
create index if not exists idx_ferramentas_maquina_estoque_item_id on public.ferramentas_maquina (estoque_item_id);
create index if not exists idx_ferramentas_maquina_maquina_id on public.ferramentas_maquina (maquina_id);
create index if not exists idx_ferramentas_maquina_os_id on public.ferramentas_maquina (os_id);
create index if not exists idx_historico_ferramental_ferramental_id on public.historico_ferramental (ferramental_id);
create index if not exists idx_historico_quebras_estoque_empresa_id on public.historico_quebras_estoque (empresa_id);
create index if not exists idx_historico_quebras_estoque_estoque_item_id on public.historico_quebras_estoque (estoque_item_id);
create index if not exists idx_historico_quebras_estoque_os_id on public.historico_quebras_estoque (os_id);
create index if not exists idx_movimentacoes_estoque_empresa_id on public.movimentacoes_estoque (empresa_id);
create index if not exists idx_movimentacoes_estoque_estoque_item_id on public.movimentacoes_estoque (estoque_item_id);
create index if not exists idx_os_eventos_empresa_id on public.os_eventos (empresa_id);

notify pgrst, 'reload schema';
