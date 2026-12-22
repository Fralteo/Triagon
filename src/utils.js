// Utility functions
function cloneBoard(board) {
    return board.map(row => [...row]);
}

function getMyColor(arg) {
    if (arg === true) return 'White';
    if (arg === false) return 'Black';
    return arg; // String 'White' or 'Black'
}

// --- TRIAGÔN NOTATION TRANSCODER (Classic ABC/K <-> PVO <-> Glyphes Géométriques) ---
// Règle visuelle Dominique Forlot (Thème sombre) :
// - Pièces Blanches en Plein Blanc : glyphes pleins blancs (■, ▲, ●)
// - Pièces Noires en Plein Noir : glyphes pleins noirs (contour blanc en HTML, glyphes creux en FEN texte)
const TRIAGON_NOTATION_MAPS = {
    glyphs: {
        'A': '■', 'K': '■', 'P': '■',
        'a': '□', 'k': '□', 'p': '□',
        'C': '▲', 'V': '▲',
        'c': '△', 'v': '△',
        'B': '●', 'O': '●',
        'b': '○', 'o': '○'
    },
    pvo: {
        'A': 'P', 'K': 'P', '■': 'P', '□': 'p',
        'a': 'p', 'k': 'p',
        'C': 'V', '▲': 'V', '△': 'v',
        'c': 'v',
        'B': 'O', '●': 'O', '○': 'o',
        'b': 'o'
    },
    classic: {
        'P': 'A', '■': 'A', '□': 'a', 'K': 'A',
        'p': 'a', 'k': 'a',
        'V': 'C', '▲': 'C', '△': 'c',
        'v': 'c',
        'O': 'B', '●': 'B', '○': 'b',
        'o': 'b'
    }
};

function convertMoveNotation(moveStr, targetMode = 'glyphs', asHtml = false) {
    if (!moveStr || typeof moveStr !== 'string') return moveStr;
    if (moveStr === '…' || moveStr === '...' || moveStr.includes('Ø')) return moveStr;

    const map = TRIAGON_NOTATION_MAPS[targetMode] || TRIAGON_NOTATION_MAPS.glyphs;

    const formatGlyphHtml = (ch) => {
        if (!asHtml || targetMode !== 'glyphs') return (map[ch] || ch);
        const isUpper = (ch >= 'A' && ch <= 'Z') || (ch === '■' || ch === '▲' || ch === '●');
        const isLower = (ch >= 'a' && ch <= 'z') || (ch === '□' || ch === '△' || ch === '○');
        if (isUpper || isLower) {
            const upperCh = ch.toUpperCase();
            const isBall = (upperCh === 'B' || upperCh === 'O' || ch === '●' || ch === '○');
            const solid = (upperCh === 'C' || upperCh === 'V' || ch === '▲' || ch === '△') ? '▲' : ((upperCh === 'A' || upperCh === 'P' || upperCh === 'K' || ch === '■' || ch === '□') ? '■' : '●');
            const ballClass = isBall ? ' triagon-glyph-ball' : '';
            const colorClass = isUpper ? 'triagon-glyph-white' : 'triagon-glyph-black';
            return `<span class="${colorClass}${ballClass}">${solid}</span>`;
        }
        return (map[ch] || ch);
    };

    // 1. Conversion de tout le contenu des crochets : [ABC] -> [PVO] ou [■▲●]
    let result = moveStr.replace(/\[([^\]]+)\]/g, (match, inner) => {
        let converted = '';
        for (let i = 0; i < inner.length; i++) {
            converted += formatGlyphHtml(inner[i]);
        }
        return `[${converted}]`;
    });

    // 2. Conversion des lettres de pièces précédant immédiatement un point et une coordonnée (ex: A.a1, c.c7, ba.g5)
    result = result.replace(/([A-Za-z□■△▲○●]+)\.([a-i]\d)/g, (match, pieces, coord) => {
        let converted = '';
        for (let i = 0; i < pieces.length; i++) {
            converted += formatGlyphHtml(pieces[i]);
        }
        return `${converted}.${coord}`;
    });

    return result;
}

function convertFenNotation(fenStr, targetMode = 'glyphs') {
    if (!fenStr || typeof fenStr !== 'string') return fenStr;
    const parts = fenStr.trim().split(/\s+/);
    if (parts.length === 0) return fenStr;
    const boardPart = parts[0];
    if (targetMode === 'classic') {
        return convertFenToCanonical(fenStr);
    }
    const map = TRIAGON_NOTATION_MAPS[targetMode] || TRIAGON_NOTATION_MAPS.glyphs;
    let convertedBoard = '';
    for (let i = 0; i < boardPart.length; i++) {
        const ch = boardPart[i];
        convertedBoard += (map[ch] || ch);
    }
    parts[0] = convertedBoard;
    return parts.join(' ');
}

function convertFenToCanonical(fenStr) {
    if (!fenStr || typeof fenStr !== 'string') return fenStr;
    const parts = fenStr.trim().split(/\s+/);
    if (parts.length === 0) return fenStr;
    const boardPart = parts[0];
    const canonicalMap = TRIAGON_NOTATION_MAPS.classic;
    let canonicalBoard = '';
    for (let i = 0; i < boardPart.length; i++) {
        const ch = boardPart[i];
        canonicalBoard += (canonicalMap[ch] || ch);
    }
    parts[0] = canonicalBoard;
    return parts.join(' ');
}

function formatFormulaNotation(formula, targetMode = null, asHtml = false) {
    if (!formula || typeof formula !== 'string') return formula;
    const mode = targetMode || ((typeof window !== 'undefined' && typeof window.getNotationMode === 'function') 
        ? window.getNotationMode() 
        : (typeof getNotationMode === 'function' ? getNotationMode() : 'glyphs'));
    if (mode === 'classic') return formula;
    const map = TRIAGON_NOTATION_MAPS[mode] || TRIAGON_NOTATION_MAPS.glyphs;
    let res = '';
    for (let i = 0; i < formula.length; i++) {
        const ch = formula[i];
        if (mode === 'glyphs' && asHtml) {
            if (ch >= 'A' && ch <= 'Z') {
                const isBall = (ch === 'B' || ch === 'O');
                const solid = (ch === 'C' || ch === 'V') ? '▲' : ((ch === 'A' || ch === 'P' || ch === 'K') ? '■' : '●');
                const ballClass = isBall ? ' triagon-glyph-ball' : '';
                res += `<span class="triagon-glyph-white${ballClass}">${solid}</span>`;
            } else if (ch >= 'a' && ch <= 'z') {
                const isBall = (ch === 'b' || ch === 'o');
                const solid = (ch === 'c' || ch === 'v') ? '▲' : ((ch === 'a' || ch === 'p' || ch === 'k') ? '■' : '●');
                const ballClass = isBall ? ' triagon-glyph-ball' : '';
                res += `<span class="triagon-glyph-black${ballClass}">${solid}</span>`;
            } else {
                res += ch;
            }
        } else {
            res += (map[ch] || ch);
        }
    }
    return res;
}

function formatPieceGlyph(type, color, asHtml = false) {
    if (!type) return '';
    const t = (type === 'K') ? 'A' : String(type).toUpperCase();
    const isW = (color === 'White' || color === 'white' || color === true);
    
    // Forme fondamentale de l'espèce (Cube ■, Cône ▲, Boule ●)
    const isBall = (t === 'B' || t === 'O');
    const solid = (t === 'C' || t === 'V') ? '▲' : ((t === 'A' || t === 'P') ? '■' : '●');
    const hollow = (t === 'C' || t === 'V') ? '△' : ((t === 'A' || t === 'P') ? '□' : '○');

    if (!asHtml) {
        // En texte brut : Blanc = Plein (■), Noir = Creux (□) pour lecture FEN / texte sur fond sombre
        return isW ? solid : hollow;
    }
    // En HTML (Dominique Forlot) : Blanc = Plein Blanc (#fff), Noir = Plein Noir (#000 sans aucun liseré)
    const ballClass = isBall ? ' triagon-glyph-ball' : '';
    const colorClass = isW ? 'triagon-glyph-white' : 'triagon-glyph-black';
    return `<span class="${colorClass}${ballClass}">${solid}</span>`;
}

function formatPieceDescriptor(type, color, asHtml = false) {
    if (!type) return '';
    const t = (type === 'K') ? 'A' : String(type).toUpperCase();
    const isW = (color === 'White' || color === 'white' || color === true);
    const baseNames = { 'C': 'Cône', 'V': 'Cône', 'A': 'Cube', 'P': 'Cube', 'B': 'Boule', 'O': 'Boule' };
    const base = baseNames[t] || t;
    const adj = isW ? 'blanc' : 'noir';
    const glyphStr = formatPieceGlyph(t, color, asHtml);
    return `${base} ${glyphStr} ${adj}`;
}

if (typeof window !== 'undefined') {
    window.TRIAGON_NOTATION_MAPS = TRIAGON_NOTATION_MAPS;
    window.convertMoveNotation = convertMoveNotation;
    window.convertFenNotation = convertFenNotation;
    window.convertFenToCanonical = convertFenToCanonical;
    window.formatFormulaNotation = formatFormulaNotation;
    window.formatPieceGlyph = formatPieceGlyph;
    window.formatPieceDescriptor = formatPieceDescriptor;
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { 
        cloneBoard, 
        getMyColor, 
        TRIAGON_NOTATION_MAPS, 
        convertMoveNotation,
        convertFenNotation,
        convertFenToCanonical,
        formatFormulaNotation,
        formatPieceGlyph,
        formatPieceDescriptor
    };
}
