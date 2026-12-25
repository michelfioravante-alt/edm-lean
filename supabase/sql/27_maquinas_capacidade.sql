-- ============================================================================
-- 27_maquinas_capacidade.sql
-- Campos opcionais de capacidade, custo próprio, turno noturno e especificação
-- técnica por máquina para cálculo real de custo/margem e taxa de ocupação.
-- ============================================================================

ALTER TABLE public.maquinas
    ADD COLUMN IF NOT EXISTS custo_hora numeric(10,2),
    ADD COLUMN IF NOT EXISTS horas_disponiveis_dia numeric(4,1) NOT NULL DEFAULT 8,
    ADD COLUMN IF NOT EXISTS roda_noturno boolean NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS especificacao text;

COMMENT ON COLUMN public.maquinas.custo_hora IS 'Tarifa hora-máquina própria (R$/h). Quando NULL, herda a tarifa do setor.';
COMMENT ON COLUMN public.maquinas.horas_disponiveis_dia IS 'Capacidade produtiva diária esperada da máquina em horas (ex.: 8, 16, 24).';
COMMENT ON COLUMN public.maquinas.roda_noturno IS 'Indica se a máquina pode operar sem operador no turno noturno.';
COMMENT ON COLUMN public.maquinas.especificacao IS 'Envelope útil / especificações técnicas (ex.: 600x400x400 BT40 ou Fio 0.25mm).';
