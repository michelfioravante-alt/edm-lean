-- 23) Tabela de Moldes / Agrupamentos por Nº de O.S.
-- Idempotente — permite cadastrar moldes antes ou durante a criação de O.S.
-- e vincula automaticamente todos os kanbans com o mesmo codigo_molde.

create table if not exists public.moldes (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  codigo text not null,
  cliente text,
  descricao text,
  prazo_entrega timestamptz,
  status text not null default 'ativo',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_moldes_empresa_codigo_unq
  on public.moldes (empresa_id, upper(trim(codigo)));

create index if not exists idx_moldes_empresa_created
  on public.moldes (empresa_id, created_at desc);

alter table public.moldes enable row level security;

drop policy if exists "Usuários gerenciam moldes da sua empresa" on public.moldes;
create policy "Usuários gerenciam moldes da sua empresa"
  on public.moldes
  for all
  to authenticated
  using (empresa_id = public.get_user_empresa_id())
  with check (empresa_id = public.get_user_empresa_id());

drop policy if exists "plano_ativo_insert" on public.moldes;
create policy "plano_ativo_insert"
  on public.moldes
  as restrictive
  for insert
  to authenticated
  with check (public.empresa_pode_escrever());

drop policy if exists "plano_ativo_update" on public.moldes;
create policy "plano_ativo_update"
  on public.moldes
  as restrictive
  for update
  to authenticated
  using (public.empresa_pode_escrever());

drop policy if exists "plano_ativo_delete" on public.moldes;
create policy "plano_ativo_delete"
  on public.moldes
  as restrictive
  for delete
  to authenticated
  using (public.empresa_pode_escrever());

-- Backfill automático de moldes já existentes em ordens_servico
insert into public.moldes (empresa_id, codigo, cliente, prazo_entrega)
select distinct on (os.empresa_id, upper(trim(os.codigo_molde)))
  os.empresa_id,
  upper(trim(os.codigo_molde)) as codigo,
  os.cliente,
  os.prazo_entrega
from public.ordens_servico os
where os.codigo_molde is not null
  and trim(os.codigo_molde) <> ''
  and coalesce(os.status, '') <> 'Excluído'
order by os.empresa_id, upper(trim(os.codigo_molde)), os.created_at asc
on conflict do nothing;

notify pgrst, 'reload schema';
