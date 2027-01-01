/**
 * Cálculo de horas trabalhadas respeitando os Turnos cadastrados em Configurações,
 * com suporte a Corte Noturno (24h contínuo) e Hora Extra do dia.
 *
 * Regras:
 * 1. Se não há turnos configurados OU corteNoturno === true -> tempo corrido 24h.
 * 2. Se o operador ativou "Continuar em Hora Extra" hoje -> estende o expediente do dia até 23:59:59.
 * 3. Se uma fase começou fora do turno e terminou no mesmo dia (ex.: sábado ou hora extra espontânea)
 *    com duração <= 14h -> conta o tempo cheio normalmente.
 * 4. Se virou a noite / fim de semana sem corte noturno -> conta apenas as janelas de turno
 *    (descontando fábrica fechada e domingos sem atividade).
 */

const HORA_MS = 60 * 60 * 1000;
const MIN_MS = 60 * 1000;
const STORAGE_KEY_HORA_EXTRA = 'edm_lean_hora_extra_ate';

let _turnosCache = [];

export function setTurnosCache(turnos) {
    _turnosCache = Array.isArray(turnos) ? turnos : [];
}

export function getTurnosCache() {
    return _turnosCache;
}

export function getHoraExtraAteMs(agoraMs = Date.now()) {
    try {
        const raw = localStorage.getItem(STORAGE_KEY_HORA_EXTRA);
        if (!raw) return null;
        const ts = Number(raw);
        if (!Number.isFinite(ts) || ts <= agoraMs) return null;
        return ts;
    } catch {
        return null;
    }
}

export function ativarHoraExtraHoje(agoraMs = Date.now()) {
    const fimHoje = new Date(agoraMs);
    fimHoje.setHours(23, 59, 59, 999);
    const ts = fimHoje.getTime();
    try {
        localStorage.setItem(STORAGE_KEY_HORA_EXTRA, String(ts));
    } catch {
        // ignore storage errors
    }
    return ts;
}

export function desativarHoraExtra() {
    try {
        localStorage.removeItem(STORAGE_KEY_HORA_EXTRA);
    } catch {
        // ignore storage errors
    }
}

function parseHM(str) {
    if (!str || typeof str !== 'string') return null;
    const [h, m] = str.split(':').map(Number);
    if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
    return { h, m };
}

function janelasDoDia(diaDate, turnos, horaExtraAteMs = null) {
    const y = diaDate.getFullYear();
    const mo = diaDate.getMonth();
    const da = diaDate.getDate();
    const intervalos = [];

    for (const t of turnos || []) {
        const ini = parseHM(t?.inicio);
        const fim = parseHM(t?.fim);
        if (!ini || !fim) continue;
        const s = new Date(y, mo, da, ini.h, ini.m, 0, 0).getTime();
        let e = new Date(y, mo, da, fim.h, fim.m, 0, 0).getTime();
        if (e <= s) {
            // Turno noturno que vira a meia-noite
            e += 24 * HORA_MS;
        }
        intervalos.push([s, e]);
    }

    // Se Hora Extra está ativa neste dia, estende do último fim de turno até horaExtraAteMs
    if (horaExtraAteMs) {
        const heDate = new Date(horaExtraAteMs);
        if (heDate.getFullYear() === y && heDate.getMonth() === mo && heDate.getDate() === da) {
            const inicioDia = new Date(y, mo, da, 0, 0, 0, 0).getTime();
            const inicioExtra = intervalos.length > 0
                ? Math.min(...intervalos.map(([s]) => s))
                : inicioDia;
            intervalos.push([inicioExtra, horaExtraAteMs]);
        }
    }

    return mesclarIntervalos(intervalos);
}

function mesclarIntervalos(lista) {
    if (!lista.length) return [];
    const sorted = [...lista].sort((a, b) => a[0] - b[0]);
    const out = [sorted[0]];
    for (let i = 1; i < sorted.length; i += 1) {
        const [s, e] = sorted[i];
        const prev = out[out.length - 1];
        if (s <= prev[1]) {
            prev[1] = Math.max(prev[1], e);
        } else {
            out.push([s, e]);
        }
    }
    return out;
}

function mesmoDiaCalendario(aMs, bMs) {
    const a = new Date(aMs);
    const b = new Date(bMs);
    return a.getFullYear() === b.getFullYear()
        && a.getMonth() === b.getMonth()
        && a.getDate() === b.getDate();
}

/**
 * Retorna o status do turno no instante `agoraMs`:
 * - emTurno: está dentro de algum turno agora
 * - encerrandoEmBreve: faltam <= 15 min para o turno atual acabar
 * - minutosParaFim: minutos restantes até o fim do turno atual
 * - fimTurnoLabel: "17:30"
 * - foraDoTurno: existe turno configurado e estamos fora dele
 */
export function statusTurnoAtual(turnos = _turnosCache, agoraMs = Date.now()) {
    const lista = Array.isArray(turnos) ? turnos.filter((t) => parseHM(t?.inicio) && parseHM(t?.fim)) : [];
    if (!lista.length) {
        return {
            temTurnos: false,
            emTurno: true,
            foraDoTurno: false,
            encerrandoEmBreve: false,
            minutosParaFim: null,
            fimTurnoLabel: null,
            turnoNome: null,
        };
    }

    const agora = new Date(agoraMs);
    const ontem = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() - 1);
    const hoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());

    // Verifica turnos iniciados hoje ou ontem (caso turno vire a meia-noite)
    const candidatos = [];
    for (const base of [ontem, hoje]) {
        const y = base.getFullYear();
        const mo = base.getMonth();
        const da = base.getDate();
        for (const t of lista) {
            const ini = parseHM(t.inicio);
            const fim = parseHM(t.fim);
            const s = new Date(y, mo, da, ini.h, ini.m, 0, 0).getTime();
            let e = new Date(y, mo, da, fim.h, fim.m, 0, 0).getTime();
            if (e <= s) e += 24 * HORA_MS;
            candidatos.push({ nome: t.nome || 'Turno', inicio: t.inicio, fim: t.fim, s, e });
        }
    }

    // Domingo não conta como turno regular (a menos que seja hora extra)
    const ehDomingo = agora.getDay() === 0;
    const ativos = ehDomingo
        ? []
        : candidatos.filter((c) => agoraMs >= c.s && agoraMs < c.e);

    if (ativos.length > 0) {
        // Se há turnos sobrepostos/sequenciais, pega o maior fim contínuo
        const melhor = ativos.sort((a, b) => b.e - a.e)[0];
        // Verifica se outro turno começa imediatamente após `melhor.e` (ex.: Turno 1 -> Turno 2)
        const emenda = candidatos.find((c) => c.s <= melhor.e + 5 * MIN_MS && c.e > melhor.e);
        const fimEfetivo = emenda ? emenda.e : melhor.e;
        const fimLabel = emenda ? emenda.fim : melhor.fim;
        const minutosParaFim = Math.ceil((fimEfetivo - agoraMs) / MIN_MS);
        return {
            temTurnos: true,
            emTurno: true,
            foraDoTurno: false,
            encerrandoEmBreve: minutosParaFim > 0 && minutosParaFim <= 15,
            minutosParaFim,
            fimTurnoLabel: fimLabel,
            turnoNome: melhor.nome,
        };
    }

    return {
        temTurnos: true,
        emTurno: false,
        foraDoTurno: true,
        encerrandoEmBreve: false,
        minutosParaFim: null,
        fimTurnoLabel: null,
        turnoNome: null,
    };
}

/**
 * Calcula horas úteis dentro dos turnos configurados no intervalo [inicioMs, fimMs].
 * - Se `corteNoturno` = true ou sem turnos: retorna tempo corrido normal.
 * - Se começou fora do turno e terminou no mesmo dia (<= 14h): conta tempo corrido (hora extra espontânea / sábado).
 * - Caso contrário: soma interseções com janelas de turno (e hora extra ativa do dia).
 */
export function calcularHorasNoExpediente(
    inicioMs,
    fimMs,
    turnos = _turnosCache,
    { corteNoturno = false, horaExtraAteMs = getHoraExtraAteMs(fimMs) } = {},
) {
    if (!Number.isFinite(inicioMs) || !Number.isFinite(fimMs) || fimMs <= inicioMs) return 0;
    const brutoH = (fimMs - inicioMs) / HORA_MS;

    const lista = Array.isArray(turnos) ? turnos.filter((t) => parseHM(t?.inicio) && parseHM(t?.fim)) : [];
    if (corteNoturno || !lista.length) return brutoH;

    // Hora extra espontânea / sábado: começou fora do turno e está no mesmo dia (<= 14h)
    const stInicio = statusTurnoAtual(lista, inicioMs);
    if (stInicio.foraDoTurno && mesmoDiaCalendario(inicioMs, fimMs) && brutoH <= 14) {
        return brutoH;
    }

    // Limita varredura a 60 dias para evitar loop longo em registros legados muito antigos
    const inicioEfetivo = Math.max(inicioMs, fimMs - 60 * 24 * HORA_MS);
    const dCursor = new Date(inicioEfetivo);
    dCursor.setHours(0, 0, 0, 0);
    // Começa 1 dia antes para cobrir turnos que viram a meia-noite
    dCursor.setDate(dCursor.getDate() - 1);

    const fimDia = new Date(fimMs);
    fimDia.setHours(23, 59, 59, 999);

    const todasJanelas = [];
    while (dCursor.getTime() <= fimDia.getTime()) {
        const ehDomingo = dCursor.getDay() === 0;
        const temHoraExtraNoDia = horaExtraAteMs && mesmoDiaCalendario(dCursor.getTime(), horaExtraAteMs);
        if (!ehDomingo || temHoraExtraNoDia) {
            const janelas = janelasDoDia(dCursor, ehDomingo ? [] : lista, horaExtraAteMs);
            todasJanelas.push(...janelas);
        }
        dCursor.setDate(dCursor.getDate() + 1);
    }

    const mescladas = mesclarIntervalos(todasJanelas);
    let totalMs = 0;
    for (const [s, e] of mescladas) {
        const a = Math.max(s, inicioMs);
        const b = Math.min(e, fimMs);
        if (b > a) totalMs += (b - a);
    }

    return totalMs / HORA_MS;
}
