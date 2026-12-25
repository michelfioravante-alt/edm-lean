-- ============================================================================
-- 29_offline_fim_fase.sql
-- Preserva o horário real de ações enfileiradas offline em mover_os:
--   - `acao_offline_em` (timestamptz opcional): quando a ação foi clicada offline,
--     usado para encerrar a fase anterior (se não houver horas_corte_manual / fim_fase_real)
--     e para registrar o timestamp de entrada da nova fase, evitando inflar horas pelo tempo sem internet.
--   - Limite de segurança: sempre preso ao intervalo [v_entrada, now()].
-- ============================================================================

CREATE OR REPLACE FUNCTION public.mover_os(
    p_os_id uuid,
    p_destino text,
    p_campos jsonb DEFAULT '{}'::jsonb
)
RETURNS public.ordens_servico
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $function$
declare
  v_os public.ordens_servico;
  v_agora timestamptz := now();
  v_acao_ts timestamptz := v_agora;
  v_offline_raw text;
  v_status text := public.os_status_da_coluna(p_destino);
  v_origem text;
  v_entrada timestamptz;
  v_campos jsonb := public.os_campos_livres(p_campos) - array['fim_fase_real', 'horas_corte_manual', 'acao_offline_em'];
  v_fim_real timestamptz;
  v_horas_manual numeric;
  v_max_h numeric;
  v_ref_fim timestamptz;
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

  if v_origem = 'emCorte'
     and p_destino = 'concluido'
     and coalesce(v_os.setor, 'CNC') <> 'EXTERNO'
  then
    raise exception 'De usinagem vá para inspeção antes de concluir.';
  end if;

  if v_origem = 'aFazer'
     and p_destino in ('setup', 'emCorte')
     and coalesce(v_os.setor, 'CNC') not in ('EXTERNO', 'CONVENCIONAL')
     and v_os.programado is distinct from true
  then
    raise exception 'Este kanban ainda não foi programado.';
  end if;

  -- Timestamp real da ação quando veio da fila offline (limitado a no máximo now() e nunca anterior à entrada da fase)
  v_offline_raw := nullif(trim(coalesce(p_campos->>'acao_offline_em', '')), '');
  if v_offline_raw is not null then
    v_acao_ts := least(v_offline_raw::timestamptz, v_agora);
  end if;

  if v_origem in ('setup', 'emCorte', 'afericao') then
    v_entrada := public.os_entrada_fase(v_os, v_origem);
    if v_acao_ts < v_entrada then
      v_acao_ts := v_entrada;
    end if;
  end if;

  v_os.historico_pausas := public.os_historico_com_pausa_fechada(v_os, v_acao_ts);

  if v_origem in ('setup', 'emCorte', 'afericao') then
    v_max_h := greatest(0, extract(epoch from v_agora - v_entrada) / 3600);

    -- Override opcional ao sair de emCorte (corte noturno / parada na madrugada)
    if v_origem = 'emCorte' and p_campos is not null then
      if nullif(trim(coalesce(p_campos->>'horas_corte_manual', '')), '') is not null then
        v_horas_manual := (p_campos->>'horas_corte_manual')::numeric;
        if v_horas_manual < 0 then
          raise exception 'Horas de corte informadas não podem ser negativas.';
        end if;
        v_horas := least(round(v_horas_manual, 3), round(v_max_h + 0.25, 3));
      elsif nullif(trim(coalesce(p_campos->>'fim_fase_real', '')), '') is not null then
        v_fim_real := (p_campos->>'fim_fase_real')::timestamptz;
        if v_fim_real < v_entrada then
          raise exception 'Horário de término não pode ser anterior ao início do corte.';
        end if;
        v_ref_fim := least(v_fim_real, v_agora);
        v_horas := greatest(0,
          extract(epoch from v_ref_fim - v_entrada) / 3600
          - public.os_horas_pausadas(v_os.historico_pausas, v_origem, v_entrada, v_ref_fim));
      else
        v_horas := greatest(0,
          extract(epoch from v_acao_ts - v_entrada) / 3600
          - public.os_horas_pausadas(v_os.historico_pausas, v_origem, v_entrada, v_acao_ts));
      end if;
    else
      v_horas := greatest(0,
        extract(epoch from v_acao_ts - v_entrada) / 3600
        - public.os_horas_pausadas(v_os.historico_pausas, v_origem, v_entrada, v_acao_ts));
    end if;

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
  if v_origem = 'emCorte' and p_destino <> 'emCorte' then
    v_os.corte_noturno := false;
  end if;

  case p_destino
    when 'setup' then v_os.timestamp_entrada_setup := v_acao_ts;
    when 'emCorte' then v_os.timestamp_entrada_emcorte := v_acao_ts;
    when 'afericao' then v_os.timestamp_entrada_afericao := v_acao_ts;
    when 'concluido' then v_os.timestamp_entrada_concluido := v_acao_ts;
    else null;
  end case;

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
$function$;

REVOKE ALL ON FUNCTION public.mover_os(uuid, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mover_os(uuid, text, jsonb) TO authenticated;
