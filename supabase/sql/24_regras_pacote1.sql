-- 24) Pacote 1 de integridade de regras de negócio no banco:
--   1. Máquina ocupada em mover_os e retomar_os checa setup E emCorte simultaneamente
--      (uma máquina não pode fazer setup numa O.S. e usinar outra ao mesmo tempo).
--   2. Setor CONVENCIONAL dispensado de programação CAM prévia em mover_os (igual EXTERNO).

create or replace function public.mover_os(p_os_id uuid, p_destino text, p_campos jsonb default '{}'::jsonb)
returns public.ordens_servico
language plpgsql
security definer
set search_path = public
as $$
declare
  v_os public.ordens_servico;
  v_agora timestamptz := now();
  v_status text := public.os_status_da_coluna(p_destino);
  v_origem text;
  v_entrada timestamptz;
  v_campos jsonb := public.os_campos_livres(p_campos);
  v_horas numeric;
  v_maquina text;
  v_ocupada boolean;
begin
  if not public.empresa_pode_escrever() then
    raise exception 'Plano/piloto não permite escrita.';
  end if;

  if v_status is null then
    raise exception 'Coluna de destino inválida: %', p_destino;
  end if;

  select * into v_os
  from public.ordens_servico
  where id = p_os_id and empresa_id = public.get_user_empresa_id()
  for update;

  if not found then
    raise exception 'O.S. não encontrada.';
  end if;

  if v_os.status = 'Excluído' then
    raise exception 'O.S. excluída não pode ser movida.';
  end if;

  if coalesce(v_os.em_fila, false) then
    raise exception 'Peça ainda na fila do molde. Liberar na aba Moldes antes de mover.';
  end if;

  v_origem := public.os_coluna(v_os.status);

  if not public.os_transicao_permitida(v_origem, p_destino) then
    raise exception 'Transição inválida: % → %', coalesce(v_origem, v_os.status), p_destino;
  end if;

  -- CNC/EDM/CONVENCIONAL: usinagem → concluído só via inspeção. EXTERNO pode concluir direto.
  if v_origem = 'emCorte'
     and p_destino = 'concluido'
     and coalesce(v_os.setor, 'CNC') <> 'EXTERNO'
  then
    raise exception 'De usinagem vá para inspeção antes de concluir.';
  end if;

  -- CNC/EDM precisam estar programados antes do setup; EXTERNO e CONVENCIONAL não exigem CAM.
  if v_origem = 'aFazer'
     and p_destino in ('setup', 'emCorte')
     and coalesce(v_os.setor, 'CNC') not in ('EXTERNO', 'CONVENCIONAL')
     and v_os.programado is distinct from true
  then
    raise exception 'Este kanban ainda não foi programado.';
  end if;

  v_os.historico_pausas := public.os_historico_com_pausa_fechada(v_os, v_agora);

  if v_origem in ('setup', 'emCorte', 'afericao') then
    v_entrada := public.os_entrada_fase(v_os, v_origem);
    v_horas := greatest(0,
      extract(epoch from v_agora - v_entrada) / 3600
      - public.os_horas_pausadas(v_os.historico_pausas, v_origem, v_entrada, v_agora));
    v_os.tempos_fases := jsonb_set(
      coalesce(v_os.tempos_fases, '{}'::jsonb),
      array[v_origem],
      to_jsonb(coalesce((v_os.tempos_fases->>v_origem)::numeric, 0) + v_horas)
    );
  end if;

  if p_destino = 'aFazer' then
    v_os.maquina_nome := null;
    v_os.operador_atual := null;
  elsif v_os.aguardando_tt and not (v_campos ? 'aguardando_tt') then
    v_os.aguardando_tt := false;
    v_os.observacao_tt := null;
  end if;

  v_os := jsonb_populate_record(v_os, v_campos);
  v_os.status := v_status;
  v_os.is_pausado := false;
  v_os.data_pausa := null;
  v_os.motivo_pausa := null;
  v_os.observacao_pausa := null;

  case p_destino
    when 'setup' then v_os.timestamp_entrada_setup := v_agora;
    when 'emCorte' then v_os.timestamp_entrada_emcorte := v_agora;
    when 'afericao' then v_os.timestamp_entrada_afericao := v_agora;
    when 'concluido' then v_os.timestamp_entrada_concluido := v_agora;
    else null;
  end case;

  -- Máquina ocupada em setup OU usinagem (nenhuma outra O.S. ativa na mesma máquina)
  if p_destino in ('setup', 'emCorte') then
    v_maquina := nullif(trim(coalesce(v_os.maquina_nome, '')), '');
    if v_maquina is not null then
      select exists (
        select 1
        from public.ordens_servico o
        where o.empresa_id = v_os.empresa_id
          and o.id <> v_os.id
          and public.os_coluna(o.status) in ('setup', 'emCorte')
          and coalesce(o.is_pausado, false) = false
          and coalesce(o.em_fila, false) = false
          and o.maquina_nome = v_maquina
      ) into v_ocupada;
      if v_ocupada then
        raise exception 'Máquina "%" já está ocupada em set-up ou usinagem.', v_maquina;
      end if;
    end if;
  end if;

  return public.os_gravar_linha(v_os);
end;
$$;

create or replace function public.retomar_os(p_os_id uuid)
returns public.ordens_servico
language plpgsql
security definer
set search_path = public
as $$
declare
  v_os public.ordens_servico;
  v_col text;
  v_maquina text;
  v_ocupada boolean;
begin
  if not public.empresa_pode_escrever() then
    raise exception 'Plano/piloto não permite escrita.';
  end if;

  select * into v_os
  from public.ordens_servico
  where id = p_os_id and empresa_id = public.get_user_empresa_id()
  for update;

  if not found then
    raise exception 'O.S. não encontrada.';
  end if;

  v_col := public.os_coluna(v_os.status);
  v_maquina := nullif(trim(coalesce(v_os.maquina_nome, '')), '');
  if v_col in ('setup', 'emCorte') and v_maquina is not null then
    select exists (
      select 1
      from public.ordens_servico o
      where o.empresa_id = v_os.empresa_id
        and o.id <> v_os.id
        and public.os_coluna(o.status) in ('setup', 'emCorte')
        and coalesce(o.is_pausado, false) = false
        and coalesce(o.em_fila, false) = false
        and o.maquina_nome = v_maquina
    ) into v_ocupada;
    if v_ocupada then
      raise exception 'Máquina "%" já está ocupada em set-up ou usinagem. Pause a outra O.S. antes de retomar.', v_maquina;
    end if;
  end if;

  v_os.historico_pausas := public.os_historico_com_pausa_fechada(v_os, now());
  v_os.is_pausado := false;
  v_os.data_pausa := null;
  v_os.motivo_pausa := null;
  v_os.observacao_pausa := null;
  return public.os_gravar_linha(v_os);
end;
$$;

alter function public.mover_os(uuid, text, jsonb) owner to postgres;
alter function public.retomar_os(uuid) owner to postgres;
revoke all on function public.mover_os(uuid, text, jsonb) from public, anon;
revoke all on function public.retomar_os(uuid) from public, anon;
grant execute on function public.mover_os(uuid, text, jsonb) to authenticated;
grant execute on function public.retomar_os(uuid) to authenticated;

notify pgrst, 'reload schema';
