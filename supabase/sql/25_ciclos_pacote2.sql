-- 25) Pacote 2 — Fechamento de ciclo de entrega nas O.S.
-- Idempotente — permite marcar O.S. concluídas como entregues/faturadas ao cliente,
-- tirando-as da fila "Pronto / a cobrar" sem apagar do histórico.

alter table public.ordens_servico
  add column if not exists entregue_em timestamptz;

comment on column public.ordens_servico.entregue_em is
  'Data/hora em que a peça/O.S. concluída foi entregue ou faturada ao cliente';

create index if not exists idx_ordens_servico_entregue_em
  on public.ordens_servico (empresa_id, entregue_em)
  where entregue_em is not null;

notify pgrst, 'reload schema';
