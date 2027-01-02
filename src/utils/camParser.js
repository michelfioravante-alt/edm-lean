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

/** Extrai tempo estimado de corte em minutos a partir de comentários/cabeçalhos de CAM. */
function extrairTempoEstimadoMinutos(texto) {
    const linhas = texto.split(/\r?\n/).slice(0, 600);
    const padraoChave = /(tempo|time|cycle|usinagem|machining|cut(?:ting)?\s*time|dura[cç][aã]o|estimad[oa]|total\s*time)/i;

    for (const linha of linhas) {
        if (!padraoChave.test(linha)) continue;

        // Formato HH:MM:SS ou HH:MM
        const hms = linha.match(/\b(\d{1,2})\s*:\s*(\d{2})(?:\s*:\s*(\d{2}))?\b/);
        if (hms) {
            const h = Number(hms[1]);
            const m = Number(hms[2]);
            const s = Number(hms[3] || 0);
            const totalMin = Math.round(h * 60 + m + s / 60);
            if (totalMin > 0 && totalMin < 20000) return totalMin;
        }

        // Formato "1h 25m" ou "2h30min"
        const hm = linha.match(/(\d+(?:[.,]\d+)?)\s*h(?:oras?|rs?)?\s*(?:(\d+)\s*m(?:in)?)?/i);
        if (hm) {
            const h = Number(hm[1].replace(',', '.'));
            const m = Number(hm[2] || 0);
            const totalMin = Math.round(h * 60 + m);
            if (totalMin > 0 && totalMin < 20000) return totalMin;
        }

        // Formato "85 min" / "42.5 minutes"
        const minOnly = linha.match(/(\d+(?:[.,]\d+)?)\s*m(?:in(?:utos?|utes?)?)?\b/i);
        if (minOnly) {
            const totalMin = Math.round(Number(minOnly[1].replace(',', '.')));
            if (totalMin > 0 && totalMin < 20000) return totalMin;
        }
    }

    return null;
}

/**
 * Parser universal de programas NC (.nc, .tap, .mpf, .txt), folhas de processo (.html)
 * e listas coladas (Ctrl+V) de NX, EdgeCAM, PowerMill, Mastercam, Fusion, SolidCAM etc.
 *
 * Retorna { ferramentas: Array<ChecklistRow>, tempoMinutos: number | null, avisos: string[] }
 */
export function parsearConteudoCam(conteudoBruto, itensEstoque = []) {
    const texto = limparHtmlSeNecessario(conteudoBruto);
    const linhas = texto.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

    const porSlot = new Map();
    const semSlot = [];

    const registrar = (slotRaw, descRaw) => {
        const slot = formatarSlot(slotRaw);
        const descLimpa = String(descRaw || '')
            .replace(/^[\s\-:|;,()[\]]+/, '')
            .replace(/[\s\-:|;,()[\]]+$/, '')
            .replace(/\s+/g, ' ')
            .trim();

        if (slot) {
            const atual = porSlot.get(slot);
            if (!atual) {
                porSlot.set(slot, descLimpa);
            } else if (!atual && descLimpa) {
                porSlot.set(slot, descLimpa);
            } else if (descLimpa.length > atual.length && !/^(m0?6|g\d+)/i.test(descLimpa)) {
                porSlot.set(slot, descLimpa);
            }
        } else if (descLimpa && descLimpa.length >= 3) {
            semSlot.push(descLimpa);
        }
    };

    const ehGcode = /\b(G0?[0123]|M0?[356]|G54|G90|G43)\b/i.test(texto);

    for (let i = 0; i < linhas.length; i++) {
        const l = linhas[i];

        // 1. Comentário com ferramenta: (T1 FRESA TOPO D10) ou ; T02 - BROCA D8.5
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

        // 3. Siemens Sinumerik: T="FRESA_D10" ou T="D10_R05"
        const siemensTool = l.match(/\bT\s*=\s*"([^"]+)"/i);
        if (siemensTool) {
            registrar('', siemensTool[1].replace(/_/g, ' '));
            continue;
        }

        // 4. Heidenhain: TOOL CALL 1 Z S4000 ; FRESA D10
        const heidTool = l.match(/\bTOOL\s+CALL\s+(\d{1,3})\b(?:[^;]*;\s*(.+))?/i);
        if (heidTool) {
            registrar(heidTool[1], heidTool[2] || '');
            continue;
        }

        // 5. Texto colado / tabela HTML (não G-code puro): linha com "T1 | Fresa Ø10" ou "1 | Broca Ø8" ou palavras-chave de ferramenta
        if (!ehGcode) {
            const tabSlot = l.match(/^(?:T\s*0*(\d{1,3})|#\s*0*(\d{1,3}))\s*[\t|;,\-–:]+\s*(.+)$/i);
            if (tabSlot) {
                registrar(tabSlot[1] || tabSlot[2], tabSlot[3]);
                continue;
            }
            if (/\b(fresa|broca|macho|alargador|escariador|cabe[cç]ote|bedame|inserto|esf[eé]rica|toroidal|endmill|ball|drill|tap|chamfer|bullnose)\b/i.test(l)) {
                const tInLine = l.match(/\bT\s*0*(\d{1,3})\b/i);
                const descLimpa = l.replace(/\bT\s*0*\d{1,3}\b/i, '').replace(/\|/g, ' ').trim();
                registrar(tInLine ? tInLine[1] : '', descLimpa);
            }
        }
    }

    const ferramentas = [];
    const chavesVistas = new Set();

    // Primeiro as ferramentas com posição no magazine (ordenadas T01, T02...)
    Array.from(porSlot.entries())
        .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
        .forEach(([slot, desc]) => {
            const nomeFinal = desc || `Ferramenta ${slot}`;
            const match = casarFerramentaEstoque(nomeFinal, itensEstoque);
            const linha = novaLinhaChecklist(match, slot);
            if (!match) linha.nome = nomeFinal;
            ferramentas.push(linha);
            chavesVistas.add(`${slot}|${normalizar(linha.nome)}`);
        });

    // Depois ferramentas sem slot explícito (deduplicadas)
    semSlot.forEach((desc) => {
        const match = casarFerramentaEstoque(desc, itensEstoque);
        const nomeFinal = match ? match.nome : desc.slice(0, 80);
        const key = `|${normalizar(nomeFinal)}`;
        if (chavesVistas.has(key)) return;
        chavesVistas.add(key);
        const linha = novaLinhaChecklist(match, '');
        if (!match) linha.nome = nomeFinal;
        ferramentas.push(linha);
    });

    const tempoMinutos = extrairTempoEstimadoMinutos(texto);
    const avisos = [];
    if (ferramentas.length === 0) {
        avisos.push('Nenhuma ferramenta reconhecida automaticamente — você pode adicionar manualmente abaixo.');
    }

    return { ferramentas, tempoMinutos, avisos };
}
