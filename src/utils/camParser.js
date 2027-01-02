import { novaLinhaChecklist } from './ferramentasChecklist';

function normalizar(str) {
    return String(str || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\[demo\]/gi, '')
        .replace(/[^a-z0-9.,]+/g, ' ')
        .trim();
}

function extrairDiametro(str) {
    const m = String(str || '').match(/(?:ø|d|dia\.?|diam\.?|fresa|broca|macho)\s*[:=]?\s*(\d+(?:[.,]\d+)?)/i);
    if (!m) return null;
    const n = Number(m[1].replace(',', '.'));
    return Number.isFinite(n) && n > 0 ? n : null;
}

/** Tenta vincular uma descrição extraída do CAM a um item do estoque de ferramental. */
export function casarFerramentaEstoque(descricao, itensEstoque = []) {
    if (!descricao || !itensEstoque?.length) return null;
    const normDesc = normalizar(descricao);
    if (!normDesc) return null;

    const diamDesc = extrairDiametro(descricao);
    const tokensDesc = new Set(normDesc.split(/\s+/).filter((t) => t.length >= 2));

    let melhor = null;
    let melhorScore = 0;

    for (const item of itensEstoque) {
        const normItem = normalizar(`${item.nome || ''} ${item.especificacao || ''}`);
        if (!normItem) continue;
        if (normItem === normDesc) return item;

        const diamItem = extrairDiametro(`${item.nome || ''} ${item.especificacao || ''}`);
        if (diamDesc != null && diamItem != null && Math.abs(diamDesc - diamItem) > 0.05) {
            continue;
        }

        let score = 0;
        if (diamDesc != null && diamItem != null && Math.abs(diamDesc - diamItem) <= 0.05) {
            score += 4;
        }
        const tokensItem = normItem.split(/\s+/).filter((t) => t.length >= 2);
        for (const t of tokensItem) {
            if (tokensDesc.has(t)) score += 2;
        }
        if (score > melhorScore) {
            melhorScore = score;
            melhor = item;
        }
    }

    return melhorScore >= 4 ? melhor : null;
}

function formatarSlot(numStr) {
    const n = parseInt(String(numStr || '').replace(/\D/g, ''), 10);
    if (!Number.isFinite(n) || n <= 0) return '';
    return `T${String(n).padStart(2, '0')}`;
}

/** Converte texto de HTML de folha de processo (NX, EdgeCAM, PowerMill, Fusion, Mastercam) para linhas limpas. */
function limparHtmlSeNecessario(conteudo) {
    const raw = String(conteudo || '');
    if (!/<(html|body|table|tr|td|div|p)\b/i.test(raw)) return raw;
    return raw
        .replace(/<script[\s\S]*?<\/script>/gi, '\n')
        .replace(/<style[\s\S]*?<\/style>/gi, '\n')
        .replace(/<\/(tr|p|div|li|h[1-6]|br)>/gi, '\n')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/(td|th)>/gi, ' | ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&oslash;|&#216;|&#x00d8;/gi, 'Ø')
        .replace(/&amp;/gi, '&')
        .replace(/[ \t]+/g, ' ');
}

/** Extrai duração em minutos de um trecho de linha (ex.: "01:25:00", "1h 25m", "25 min", "12.5m"). */
export function extrairDuracaoTrechoMinutos(trecho) {
    const s = String(trecho || '');
    if (!s) return null;

    // HH:MM:SS ou HH:MM
    const hms = s.match(/\b(\d{1,2})\s*:\s*(\d{2})(?:\s*:\s*(\d{2}))?\b/);
    if (hms) {
        const h = Number(hms[1]);
        const m = Number(hms[2]);
        const seg = Number(hms[3] || 0);
        const total = Math.round(h * 60 + m + seg / 60);
        if (total > 0 && total < 20000) return total;
    }

    // "1h 25m" ou "1h25" ou "2,5h"
    const hm = s.match(/\b(\d+(?:[.,]\d+)?)\s*h(?:oras?|rs?)?\s*(?:(\d+)\s*m(?:in)?)?\b/i);
    if (hm) {
        const h = Number(hm[1].replace(',', '.'));
        const m = Number(hm[2] || 0);
        const total = Math.round(h * 60 + m);
        if (total > 0 && total < 20000) return total;
    }

    // "25 min" / "12.5 minutes" / "18m"
    const minOnly = s.match(/\b(\d+(?:[.,]\d+)?)\s*m(?:in(?:utos?|utes?)?)?\b/i);
    if (minOnly) {
        const total = Math.round(Number(minOnly[1].replace(',', '.')));
        if (total > 0 && total < 20000) return total;
    }

    return null;
}

/** Remove a porção de tempo da descrição da ferramenta para deixar o nome limpo. */
function limparTempoDaDescricao(desc) {
    return String(desc || '')
        .replace(/[-–:|(\s]*\b\d{1,2}\s*:\s*\d{2}(?:\s*:\s*\d{2})?\b[)\s]*/g, ' ')
        .replace(/[-–:|(\s]*\b\d+(?:[.,]\d+)?\s*h(?:oras?|rs?)?\s*(?:\d+\s*m(?:in)?)?\b[)\s]*/gi, ' ')
        .replace(/[-–:|(\s]*\b\d+(?:[.,]\d+)?\s*m(?:in(?:utos?|utes?)?)?\b[)\s]*/gi, ' ')
        .replace(/\s+/g, ' ')
        .replace(/^[\s\-–:|;,()[\]]+|[\s\-–:|;,()[\]]+$/g, '')
        .trim();
}

/** Extrai tempo total explícito de cabeçalhos/rodapés de CAM. */
function extrairTempoTotalExplicito(texto) {
    const linhas = texto.split(/\r?\n/).slice(0, 600);
    const padraoChave = /(tempo\s*(total|estimado|de\s*usinagem|de\s*corte)?|total\s*time|cycle\s*time|machining\s*time|cut(?:ting)?\s*time|dura[cç][aã]o\s*total)/i;

    for (const linha of linhas) {
        if (!padraoChave.test(linha)) continue;
        // Ignora linhas que claramente pertencem a uma ferramenta específica (T01...)
        if (/\bT\s*0*\d{1,3}\b/i.test(linha) && !/total/i.test(linha)) continue;
        const min = extrairDuracaoTrechoMinutos(linha);
        if (min) return min;
    }
    return null;
}

/**
 * Converte resultado padronizado (seja do parser local ou de uma futura API de IA)
 * em linhas prontas para `checklist_ferramentas`, tentando vincular cada uma ao estoque.
 */
export function normalizarResultadoCam({ ferramentas = [], tempoMinutos = null, origem = 'local' }, itensEstoque = []) {
    const linhas = (ferramentas || []).map((f) => {
        const slot = formatarSlot(f.slot);
        const descLimpa = String(f.nome || '').trim() || (slot ? `Ferramenta ${slot}` : 'Ferramenta');
        const match = casarFerramentaEstoque(descLimpa, itensEstoque);
        const row = novaLinhaChecklist(match, slot);
        if (!match) row.nome = descLimpa;
        row.tempoMinutos = Math.max(0, Math.round(Number(f.tempoMinutos) || 0));
        return row;
    });

    const somaPorFerramenta = linhas.reduce((acc, r) => acc + (Number(r.tempoMinutos) || 0), 0);
    const tempoFinal = tempoMinutos && tempoMinutos > 0
        ? tempoMinutos
        : (somaPorFerramenta > 0 ? somaPorFerramenta : null);
    const tempoVeioDaSoma = !(tempoMinutos && tempoMinutos > 0) && somaPorFerramenta > 0;

    return {
        ferramentas: linhas,
        tempoMinutos: tempoFinal,
        tempoVeioDaSoma,
        origem,
        avisos: linhas.length === 0
            ? ['Nenhuma ferramenta reconhecida automaticamente — adicione manualmente abaixo.']
            : [],
    };
}

/**
 * Ponto único de extensão para leitura via IA multimodal (print de tela, foto ou PDF de folha CAM).
 * Quando uma Edge Function de IA (ex.: Gemini Flash) for conectada no futuro, basta retorná-la
 * aqui no formato { ferramentas: [{ slot, nome, tempoMinutos }], tempoMinutos } e passar em `normalizarResultadoCam`.
 */
export async function extrairCamComIA(_entrada, _itensEstoque = []) {
    return null;
}

/**
 * Parser universal de programas NC (.nc, .tap, .mpf, .txt), folhas de processo (.html)
 * e listas coladas (Ctrl+V) de NX, EdgeCAM, PowerMill, Mastercam, Fusion, SolidCAM etc.
 * Suporta tanto tempo total explícito quanto soma automática dos tempos por ferramenta.
 */
export function parsearConteudoCam(conteudoBruto, itensEstoque = []) {
    const texto = limparHtmlSeNecessario(conteudoBruto);
    const linhas = texto.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

    const porSlot = new Map(); // slot -> { nome, tempoMinutos }
    const semSlot = []; // { nome, tempoMinutos }

    const registrar = (slotRaw, descRaw, tempoLinhaRaw = null) => {
        const slot = formatarSlot(slotRaw);
        const tempoMin = tempoLinhaRaw ?? extrairDuracaoTrechoMinutos(descRaw) ?? 0;
        const descLimpa = limparTempoDaDescricao(descRaw);

        if (slot) {
            const atual = porSlot.get(slot);
            if (!atual) {
                porSlot.set(slot, { nome: descLimpa, tempoMinutos: tempoMin });
            } else {
                const novoNome = (descLimpa.length > atual.nome.length && !/^(m0?6|g\d+)/i.test(descLimpa))
                    ? descLimpa
                    : atual.nome;
                // Se a mesma ferramenta aparecer em 2 operações com tempo, soma os tempos
                const novoTempo = atual.tempoMinutos + (tempoMin > 0 && tempoMin !== atual.tempoMinutos ? tempoMin : 0);
                porSlot.set(slot, { nome: novoNome, tempoMinutos: novoTempo });
            }
        } else if (descLimpa && descLimpa.length >= 3) {
            semSlot.push({ nome: descLimpa, tempoMinutos: tempoMin });
        }
    };

    const ehGcode = /\b(G0?[0123]|M0?[356]|G54|G90|G43)\b/i.test(texto);

    for (let i = 0; i < linhas.length; i++) {
        const l = linhas[i];

        // 1. Comentário com ferramenta: (T1 FRESA TOPO D10 - 25 min) ou ; T02 - BROCA D8.5
        const comTool = l.match(/^[;(/*#\s]*(?:TOOL|FERRAMENTA)?\s*T\s*0*(\d{1,3})\b\s*[=,:|-]?\s*(.+?)\)?$/i);
        if (comTool && !/\bM0?6\b/i.test(comTool[2]) && !/^[XYZ]-?\d/i.test(comTool[2])) {
            const desc = comTool[2].replace(/\)\s*$/, '').trim();
            if (desc && !/^H\d+$/i.test(desc) && !/^D\d+$/i.test(desc)) {
                registrar(comTool[1], desc);
                continue;
            }
        }

        // 2. Chamada G-code T01 M06 (com comentário na mesma linha ou linha anterior)
        const gcodeTool = l.match(/\bT\s*0*(\d{1,3})\b(?=.*\bM0?6\b)/i) || l.match(/\bM0?6\b.*\bT\s*0*(\d{1,3})\b/i);
        if (gcodeTool) {
            const num = gcodeTool[1];
            const commentInline = l.match(/\(([^)]+)\)/) || l.match(/;\s*(.+)$/);
            let desc = commentInline ? commentInline[1].trim() : '';
            if (!desc && i > 0) {
                const prev = linhas[i - 1];
                const prevComment = prev.match(/^\(([^)]+)\)$/) || prev.match(/^;\s*(.+)$/);
                if (prevComment && !/(program|date|data|post|machine|material|author)/i.test(prevComment[1])) {
                    desc = prevComment[1].trim();
                }
            }
            registrar(num, desc);
            continue;
        }

        // 3. Siemens Sinumerik: T="FRESA_D10"
        const siemensTool = l.match(/\bT\s*=\s*"([^"]+)"/i);
        if (siemensTool) {
            registrar('', siemensTool[1].replace(/_/g, ' '), extrairDuracaoTrechoMinutos(l));
            continue;
        }

        // 4. Heidenhain: TOOL CALL 1 Z S4000 ; FRESA D10
        const heidTool = l.match(/\bTOOL\s+CALL\s+(\d{1,3})\b(?:[^;]*;\s*(.+))?/i);
        if (heidTool) {
            registrar(heidTool[1], heidTool[2] || '');
            continue;
        }

        // 5. Texto colado / tabela HTML (não G-code puro)
        if (!ehGcode) {
            const tabSlot = l.match(/^(?:T\s*0*(\d{1,3})|#\s*0*(\d{1,3}))\s*[\t|;,\-–:]+\s*(.+)$/i);
            if (tabSlot) {
                registrar(tabSlot[1] || tabSlot[2], tabSlot[3]);
                continue;
            }
            if (/\b(fresa|broca|macho|alargador|escariador|cabe[cç]ote|bedame|inserto|esf[eé]rica|toroidal|endmill|ball|drill|tap|chamfer|bullnose)\b/i.test(l)) {
                const tInLine = l.match(/\bT\s*0*(\d{1,3})\b/i);
                const tempoLinha = extrairDuracaoTrechoMinutos(l);
                const descLimpa = l.replace(/\bT\s*0*\d{1,3}\b/i, '').replace(/\|/g, ' ').trim();
                registrar(tInLine ? tInLine[1] : '', descLimpa, tempoLinha);
            }
        }
    }

    const brutas = [];
    const chavesVistas = new Set();

    Array.from(porSlot.entries())
        .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
        .forEach(([slot, info]) => {
            brutas.push({ slot, nome: info.nome || `Ferramenta ${slot}`, tempoMinutos: info.tempoMinutos || 0 });
            chavesVistas.add(`${slot}|${normalizar(info.nome)}`);
        });

    semSlot.forEach((info) => {
        const key = `|${normalizar(info.nome)}`;
        if (chavesVistas.has(key)) return;
        chavesVistas.add(key);
        brutas.push({ slot: '', nome: info.nome.slice(0, 80), tempoMinutos: info.tempoMinutos || 0 });
    });

    const tempoExplicito = extrairTempoTotalExplicito(texto);
    return normalizarResultadoCam({ ferramentas: brutas, tempoMinutos: tempoExplicito, origem: 'local' }, itensEstoque);
}
