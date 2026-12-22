// PGN-like Format Handler for HexaTrium
// Supports: Headers, MoveText, Comments {}, NAGs $, Variations ()

/**
 * Export Game State to PGN format
 * @param {Object} gameState - The game state object (history, fen, etc.)
 * @returns {string} PGN string
 */
function exportGameToPGN(gameState) {
    const now = new Date(gameState.timestamp || Date.now());
    const dateStr = now.getFullYear() + "." +
        String(now.getMonth() + 1).padStart(2, '0') + "." +
        String(now.getDate()).padStart(2, '0');
    const timeStr = String(now.getHours()).padStart(2, '0') + ":" +
        String(now.getMinutes()).padStart(2, '0');

    let pgn = `[Event "${gameState.name || 'Partie TRIAGÔN'}"]\n`;
    pgn += `[Site "TRIAGÔN Arena"]\n`;
    pgn += `[Date "${dateStr}"]\n`;
    pgn += `[Time "${timeStr}"]\n`;
    pgn += `[White "${gameState.whitePlayer || 'Joueur 1'}"]\n`;
    pgn += `[Black "${gameState.blackPlayer || (gameState.mode === 'PvAI' ? 'IA' : 'Joueur 2')}"]\n`;
    pgn += `[GameDesign "© Dominique Forlot"]\n`;
    pgn += `[Rules "TRIAGÔN"]\n`;
    pgn += `[Variant "Standard"]\n`;

    // Initial FEN
    const initialFen = gameState.initialFen ||
        ((gameState.positionHistoryFull && gameState.positionHistoryFull.length > 0)
            ? gameState.positionHistoryFull[0]
            : gameState.fen);
    pgn += `[FEN "${initialFen}"]\n`;

    // Result
    let result = "*";
    if (gameState.gameResult === 'WhiteWins') result = "1-0";
    else if (gameState.gameResult === 'BlackWins') result = "0-1";
    else if (gameState.gameResult === 'Draw') result = "1/2-1/2";

    pgn += `[Result "${result}"]\n`;
    if (gameState.assisted !== undefined) {
        pgn += `[Assisted "${gameState.assisted ? 'Yes' : 'No'}"]\n`;
    }
    pgn += `\n`;

    // Move Text Generation
    const history = gameState.history || [];
    const comments = gameState.comments || {}; // Map: moveIndex -> string
    const nags = gameState.nags || {};         // Map: moveIndex -> int (NAG)

    const initFen = gameState.initialFen ||
        ((gameState.positionHistoryFull && gameState.positionHistoryFull.length > 0)
            ? gameState.positionHistoryFull[0]
            : gameState.fen);
    const initData = (typeof parseFEN === 'function') ? parseFEN(initFen) : null;
    const initialTurn = (initData && initData.turn) ? initData.turn : (gameState.initialTurn || 'White');
    const startNum = gameState.startMoveNumber || (initData && initData.moveNumber) || 1;

    let line = "";

    // Commentaire d'introduction / position initiale (index -1)
    const initComment = (comments[-1] || comments['-1']);
    if (initComment && initComment.trim().length > 0) {
        line += `{${initComment.trim()}} `;
    }

    const isBlackStart = (initialTurn === 'Black' && history.length > 0 && history[0] !== '…');

    for (let i = 0; i < history.length; i++) {
        // Turn Number
        if (isBlackStart) {
            if (i === 0) {
                line += `${startNum} … `;
            } else if (i % 2 === 1) { // White move
                const roundNum = Math.floor((i - 1) / 2) + startNum + 1;
                line += `${roundNum}. `;
            }
        } else {
            if (i % 2 === 0) {
                const roundNum = Math.floor(i / 2) + startNum;
                line += `${roundNum}. `;
            }
        }

        // Move
        let moveStr = history[i] || '';
        // Normaliser toute ancienne notation redondante pour la déshydratation du PGN :
        // ex : [CBK].e5 | [CBK].e5 = [BKC] -> [CBK].e5 = [BKC]
        // ex : [C]BK.e5 = [BKC] -> [CBK].e5 = [BKC]
        moveStr = moveStr.replace(/^(\[?[A-Za-z]{3}\]?)\.([a-i]\d)\s+[-–|]\s+(?:\[?[A-Za-z]{3}\]?)\.\2\s*=\s*(\[?[A-Za-z]{3}\]?)/, (m, p1, p2, p3) => {
            const startIso = p1.startsWith('[') ? p1 : `[${p1}]`;
            const targetIso = p3.startsWith('[') ? p3 : `[${p3}]`;
            return `${startIso}.${p2} = ${targetIso}`;
        });
        moveStr = moveStr.replace(/^\[([A-Za-z])\]([A-Za-z]{2})\.([a-i]\d)\s*=\s*(\[?[A-Za-z]{3}\]?)/, (m, s, mb, alg, tgt) => {
            const targetIso = tgt.startsWith('[') ? tgt : `[${tgt}]`;
            return `[${s}${mb}].${alg} = ${targetIso}`;
        });
        const exportMove = (typeof convertMoveNotation === 'function') ? convertMoveNotation(moveStr, 'pvo') : moveStr;
        line += exportMove;

        // NAG (Numeric Annotation Glyph)
        if (nags[i]) {
            line += ` $${nags[i]}`;
        }

        // Comment & Move Reflection Time
        const userComment = comments[i] || '';
        const mt = (gameState.moveTimes && gameState.moveTimes[i]);
        let timeAnnotation = '';
        if (mt) {
            const clkPart = mt.remainingStr ? `[%clk ${mt.remainingStr}]` : '';
            const emtPart = mt.elapsedStr ? `[%emt ${mt.elapsedStr}]` : '';
            timeAnnotation = [clkPart, emtPart].filter(Boolean).join(' ');
        }
        const fullComment = [userComment, timeAnnotation].filter(Boolean).join(' ').trim();
        if (fullComment) {
            line += ` {${fullComment}}`;
        }

        line += " ";

        // Wrap lines
        if (line.length > 80) {
            pgn += line.trim() + "\n";
            line = "";
        }
    }

    if (line.length > 0) pgn += line.trim();

    pgn += ` ${result}\n`;

    return pgn;
}

/**
 * Hydrate a raw imported state with full history replay
 */
function hydrateGameHistory(state) {
    // If no FEN provided, assume Standard Start
    if (!state.fen) {
        state.fen = "a3c/cbacba/bacbacb/8/9/8/BACBACB/CBACBA/A3C w - ?-? 5! 5";
    }

    if (!state.history) return state;

    let currentFen = state.fen;
    let data = parseFEN(currentFen);
    if (!data) return state;

    // Use parameters from the initial FEN
    let ndtm = data.ndtm || 5;
    let initialCount = data.initialCount;
    if (!initialCount) {
        let maxCount = ndtm;
        for (let r = 0; r < data.board.length; r++) {
            for (let c = 0; c < data.board[r].length; c++) {
                const code = data.board[r][c];
                if (!code || code === '0000' || code === '000000') continue;
                const info = decodePiece(code);
                if (info && info.stack) {
                    maxCount = Math.max(maxCount, info.stack.length);
                }
            }
        }
        initialCount = maxCount;
    }

    let board = data.board;
    let turn = data.turn;
    let ko = data.ko || null;
    let meta = data.meta || null;
    let omniCount = data.omniCount || 0;
    let passCount = data.passCount || 0;
    let playerStatus = {
        'White': 'Alive',
        'Black': 'Alive'
    };

    state.positionHistoryFull = [state.fen]; // Initialize with the imported Initial FEN

    for (const moveStr of state.history) {
        if (moveStr.trim() === '…' || moveStr.trim() === '...') {
            // Marqueur de début de partie aux Noirs : aucun coup blanc joué, ne pas avancer le trait
            continue;
        }
        let isMetaMove = false;
        let metaSq = null;
        if (moveStr.includes('Ø')) {
            passCount++;
        } else if (moveStr.includes('☠️')) {
            const low = moveStr.toLowerCase();
            if (low.includes('blanc')) playerStatus['White'] = 'Dead';
            if (low.includes('noir')) playerStatus['Black'] = 'Dead';
        } else {
            // Standard move parsing (supporte la nouvelle notation et l'ancienne notation)
            const cleanMove = moveStr.replace(/<->/g, '↔');
            const symMatch = cleanMove.match(/([-–x↔|≡])/);
            const coords = cleanMove.match(/[a-i]\d/g);

            if (symMatch && coords && coords.length >= 2) {
                let symbol = cleanMove.includes('≡') ? '≡' : symMatch[1];
                if (symbol === '–') symbol = '-';
                const startAlg = coords[0];
                const endAlg = (symbol === '≡') ? coords[1] : coords[coords.length - 1];
                const start = algToCoord(startAlg);
                const end = algToCoord(endAlg);

                if (start && end) {
                    // Safety Check: Ensure piece exists at start
                    if (!board[start.r] || !board[start.r][start.c]) {
                        console.warn(`Coup invalide ignoré (Case vide ou hors limite): ${moveStr}`);
                        continue;
                    }

                    const startInfo = decodePiece(board[start.r][start.c]);
                    const isDoubleUnstack = (symbol === '≡') || /^\[[A-Za-z□■△▲○●]\]\[[A-Za-z□■△▲○●]\]/.test(cleanMove);
                    let isUnstack = !isDoubleUnstack && (cleanMove.startsWith('(') || /^\[[A-Za-z□■△▲○●]\]/.test(cleanMove));
                    if (startInfo.height === 2) {
                        isUnstack = true;
                    } else if (!isUnstack && !isDoubleUnstack && startInfo.isStack && !startInfo.isImago) {
                        if (symbol !== '-' && symbol !== 'x') {
                            isUnstack = true;
                        }
                    }

                    const mid = (isDoubleUnstack && coords.length >= 3) ? algToCoord(coords[2]) : null;
                    const move = {
                        startR: start.r, startC: start.c,
                        endR: end.r, endC: end.c,
                        isUnstack, isDoubleUnstack,
                        midR: mid ? mid.r : undefined,
                        midC: mid ? mid.c : undefined,
                        isMirrorDouble: cleanMove.includes('*')
                    };

                    // Détection de la transmutation isomérique Maelström : ex. " = [CBK]" ou "=[cbk]"
                    const isomerMatch = cleanMove.match(/=\s*\[?([A-Za-z□■△▲○●]{3})\]?/);
                    if (isomerMatch) {
                        const rawIso = (typeof convertMoveNotation === 'function') ? convertMoveNotation(isomerMatch[1], 'classic') : isomerMatch[1];
                        const isoLetters = rawIso.toUpperCase();
                        const isWhite = (turn === 'White');
                        const isomerMap = isWhite ? {
                            'CBA': { numCode: '111213', notation: '[CBA]' },
                            'ACB': { numCode: '131112', notation: '[ACB]' },
                            'BAC': { numCode: '121311', notation: '[BAC]' },
                            'CBK': { numCode: '111213', notation: '[CBA]' },
                            'KCB': { numCode: '131112', notation: '[ACB]' },
                            'BKC': { numCode: '121311', notation: '[BAC]' }
                        } : {
                            'CBA': { numCode: '010203', notation: '[cba]' },
                            'ACB': { numCode: '030102', notation: '[acb]' },
                            'BAC': { numCode: '020301', notation: '[bac]' },
                            'CBK': { numCode: '010203', notation: '[cba]' },
                            'KCB': { numCode: '030102', notation: '[acb]' },
                            'BKC': { numCode: '020301', notation: '[bac]' }
                        };
                        if (isomerMap[isoLetters]) {
                            move.targetIsomerNumCode = isomerMap[isoLetters].numCode;
                            move.targetIsomerNotation = isomerMap[isoLetters].notation;
                        }
                    }

                    // Update counters
                    if (symbol === '↔') {
                        ko = { r1: start.r, c1: start.c, r2: end.r, c2: end.c };
                    } else {
                        ko = null;
                        passCount = 0;
                    }

                    if (symbol === 'x') passCount = 0;

                    board = getVirtualBoardAfterMove(board, move);
                }
            } else if (cleanMove.includes('=') && coords && coords.length >= 1) {
                // Mue stationnaire sur place (ex: [k]cb.e7 = [cbk])
                const startAlg = coords[0];
                const start = algToCoord(startAlg);
                if (start && board[start.r] && board[start.r][start.c]) {
                    const isomerMatch = cleanMove.match(/=\s*\[?([A-Za-z□■△▲○●]{3})\]?/);
                    let targetIsomerNumCode = null;
                    let targetIsomerNotation = null;
                    if (isomerMatch) {
                        const rawIso = (typeof convertMoveNotation === 'function') ? convertMoveNotation(isomerMatch[1], 'classic') : isomerMatch[1];
                        const isoLetters = rawIso.toUpperCase();
                        const isWhite = (turn === 'White');
                        const isomerMap = isWhite ? {
                            'CBA': { numCode: '111213', notation: '[CBA]' },
                            'ACB': { numCode: '131112', notation: '[ACB]' },
                            'BAC': { numCode: '121311', notation: '[BAC]' },
                            'CBK': { numCode: '111213', notation: '[CBA]' },
                            'KCB': { numCode: '131112', notation: '[ACB]' },
                            'BKC': { numCode: '121311', notation: '[BAC]' }
                        } : {
                            'CBA': { numCode: '010203', notation: '[cba]' },
                            'ACB': { numCode: '030102', notation: '[acb]' },
                            'BAC': { numCode: '020301', notation: '[bac]' },
                            'CBK': { numCode: '010203', notation: '[cba]' },
                            'KCB': { numCode: '030102', notation: '[acb]' },
                            'BKC': { numCode: '020301', notation: '[bac]' }
                        };
                        if (isomerMap[isoLetters]) {
                            targetIsomerNumCode = isomerMap[isoLetters].numCode;
                            targetIsomerNotation = isomerMap[isoLetters].notation;
                        }
                    }
                    const move = {
                        startR: start.r, startC: start.c,
                        endR: start.r, endC: start.c,
                        isUnstack: false,
                        targetIsomerNumCode,
                        targetIsomerNotation
                    };
                    ko = null;
                    passCount = 0;
                    isMetaMove = true;
                    metaSq = start;
                    board = getVirtualBoardAfterMove(board, move);
                }
            }
        }

        // Advance turn & Meta Refractory shift register
        turn = (turn === 'White' ? 'Black' : 'White');
        meta = (typeof advanceMetaState === 'function')
            ? advanceMetaState(meta, isMetaMove, metaSq ? metaSq.r : -1, metaSq ? metaSq.c : -1)
            : null;

        const nextFen = generateFEN(board, turn, ko, state.mode, true, playerStatus, ndtm, omniCount, passCount, data.initialCount, meta);
        state.positionHistoryFull.push(nextFen);
        currentFen = nextFen;
    }

    // Set final state
    state.fenFinal = currentFen;
    state.boardFinal = board;
    state.turnFinal = turn;

    state.board = board;
    state.turn = turn;
    state.ndtm = ndtm;
    state.ko = ko;
    state.meta = meta;
    state.initialCount = initialCount;
    state.initialInventory = {
        'White': { 'C': initialCount, 'A': initialCount, 'K': initialCount, 'B': initialCount, 'O': 0 },
        'Black': { 'C': initialCount, 'A': initialCount, 'K': initialCount, 'B': initialCount, 'O': 0 }
    };

    // Calcul précis des pièces capturées à la fin de la partie réhydratée
    const finalCounts = {
        'White': { 'C': 0, 'A': 0, 'K': 0, 'B': 0 },
        'Black': { 'C': 0, 'A': 0, 'K': 0, 'B': 0 }
    };
    for (let r = 0; r < board.length; r++) {
        for (let c = 0; c < board[r].length; c++) {
            const code = board[r][c];
            if (!code || code === '0000' || code === '000000') continue;
            const info = decodePiece(code);
            if (info && info.stack) {
                for (const item of info.stack) {
                    if (item.type !== 'O' && item.color && finalCounts[item.color]) {
                        if (item.type === 'A' || item.type === 'K') {
                            finalCounts[item.color]['A']++;
                            finalCounts[item.color]['K']++;
                        } else if (finalCounts[item.color][item.type] !== undefined) {
                            finalCounts[item.color][item.type]++;
                        }
                    }
                }
            }
        }
    }
    const whiteA = Math.max(0, initialCount - finalCounts.White.A);
    const blackA = Math.max(0, initialCount - finalCounts.Black.A);
    state.captured = {
        'White': {
            'C': Math.max(0, initialCount - finalCounts.White.C),
            'A': whiteA,
            'K': whiteA,
            'B': Math.max(0, initialCount - finalCounts.White.B),
            'O': 0
        },
        'Black': {
            'C': Math.max(0, initialCount - finalCounts.Black.C),
            'A': blackA,
            'K': blackA,
            'B': Math.max(0, initialCount - finalCounts.Black.B),
            'O': 0
        }
    };
    if (state.history) {
        state.history = state.history.filter(m => typeof m === 'string' && m.trim() !== '…' && m.trim() !== '...');
    }

    return state;
}

/**
 * Import Game from PGN Text
 * Supports Comments {} and Recursive Variations ()
 */
function importGameFromPGN(pgnText) {
    // Normalize OmniSwap notation
    pgnText = pgnText.replace(/<->/g, '↔');

    const gameState = {
        history: [],
        comments: {},
        nags: {},
        variations: {}, // Map: moveIndex -> Array of variation histories (not fully supported in UI yet)
        name: "Partie Importée",
        timestamp: Date.now(),
        mode: 'PvAI',
        fen: null
    };

    // 1. Parse Headers
    const lines = pgnText.split('\n');
    let moveText = "";
    let inHeaders = true;

    for (let line of lines) {
        line = line.trim();
        if (!line) {
            // An empty line marks the end of the PGN header block
            if (inHeaders && (gameState.name !== "Partie Importée" || gameState.fen)) {
                inHeaders = false;
            }
            continue;
        }

        // If in header section, check if it's a valid header
        if (inHeaders) {
            let key = "", val = "";

            // 1. Custom Format: [Key] "Value"
            const customMatch = line.match(/^\[([A-Za-z0-9_ ]+)\]\s+"([^"]*)"/);
            // 2. Standard PGN: [Key "Value"]
            const stdMatch = line.match(/^\[([A-Za-z0-9_ ]+)\s+"([^"]*)"\]/);

            if (customMatch) {
                key = customMatch[1].trim();
                val = customMatch[2];
            } else if (stdMatch) {
                key = stdMatch[1].trim();
                val = stdMatch[2];
            }

            if (key) {
                if (key === "Event" || key === "Contexte") gameState.name = val;
                else if (key === "FEN" || key === "FEN Initial") gameState.fen = val;
                else if (key === "White" || key === "Blancs") gameState.whitePlayer = val;
                else if (key === "Black" || key === "Noirs") gameState.blackPlayer = val;
                else if (key === "Assisted" || key === "Assisté") gameState.assisted = (val.toLowerCase() === 'yes' || val.toLowerCase() === 'oui' || val === 'true');
                continue;
            } else {
                // Not a valid header tag -> header section has ended!
                inHeaders = false;
            }
        }

        // Accumulate move text
        moveText += line + " ";
    }

    // Détection du numéro de coup de départ et trait initial (ex: 14... ou 14 … ou 1.)
    const blackStartMatch = moveText.match(/\b(\d+)\s*(?:\.{3}|…)/);
    if (blackStartMatch) {
        gameState.initialTurn = 'Black';
        gameState.startMoveNumber = parseInt(blackStartMatch[1], 10);
    } else {
        const startMoveMatch = moveText.match(/\b(\d+)\s*(?:\.{1,3}|\…)/);
        if (startMoveMatch) {
            gameState.startMoveNumber = parseInt(startMoveMatch[1], 10);
        }
    }

    if (gameState.fen && typeof parseFEN === 'function') {
        const fenData = parseFEN(gameState.fen);
        if (fenData) {
            if (fenData.turn === 'Black' && !gameState.initialTurn) gameState.initialTurn = 'Black';
            if (fenData.moveNumber && !gameState.startMoveNumber) gameState.startMoveNumber = fenData.moveNumber;
        }
    }

    // 2. Parse Move Text (Tokenizer universel pour nouvelle et ancienne notation + mues stationnaires)
    const tokenRegex = /\{([^}]*)\}|\$(\d+)|\b\d+\s*(?:\.{1,3}|…)\b|\b\d+\.+|\b(1-0|0-1|1\/2-1\/2|\*)\b|((?:\[[^\]]+\]|[A-Za-z□■△▲○●])+\.[a-i]\d\s+(?:(?:[-–x|↔]|<->)\s+(?:(?:\[[^\]]+\]|[A-Za-z□■△▲○●])+\.)?[a-i]\d(?:\s*=\s*\[?[A-Za-z□■△▲○●]+\]?)?|≡\s*\*?(?:(?:[xX|↔]|<->)\s*\*?)?(?:\[[^\]]+\]|[A-Za-z□■△▲○●])*\.?[a-i]\d\s*,\s*\*?(?:(?:[xX|↔]|<->)\s*\*?)?(?:\[[^\]]+\]|[A-Za-z□■△▲○●])*\.?[a-i]\d)[+#=§]?)|((?:\([A-Za-z□■△▲○●]\)|\[[^\]]+\]|[A-Za-z□■△▲○●|]+)?[a-i]\d(?:[-–x|↔]|<->)[a-i]\d(?:\[[^\]]+\]|[A-Za-z□■△▲○●|]+)?(?:\s*=\s*\[?[A-Za-z□■△▲○●]+\]?)?[+#=§]?)|((?:(?:\[[A-Za-z□■△▲○●]+\][A-Za-z□■△▲○●]*|\([A-Za-z□■△▲○●]\)|[A-Za-z□■△▲○●]+)\.)?[a-i]\d\s*=\s*\[?[A-Za-z□■△▲○●]+\]?[+#=§]?)|((?:(?:Blancs|Noirs|Gris)\s+)?(?:☠️(?:\s*(?:Gotcha\s*!|\(Mat\)|Mat))?|⛓️(?:\s*(?:Pétrification(?:\s*§)?|Paralysie))?|Ø|…))/g;

    let match;
    while ((match = tokenRegex.exec(moveText)) !== null) {
        if (match[1] !== undefined) {
            // Commentaire { ... }
            let comment = match[1].trim();
            const clkMatch = comment.match(/\[%clk\s+([0-9:.]+)\]/);
            const emtMatch = comment.match(/\[%emt\s+([0-9:.\w]+)\]/);
            if (clkMatch || emtMatch) {
                const moveIdx = gameState.history.length - 1;
                if (moveIdx >= 0) {
                    if (!gameState.moveTimes) gameState.moveTimes = [];
                    gameState.moveTimes[moveIdx] = {
                        remainingStr: clkMatch ? clkMatch[1] : '',
                        elapsedStr: emtMatch ? emtMatch[1] : ''
                    };
                }
                comment = comment.replace(/\[%clk\s+[^\]]+\]/g, '').replace(/\[%emt\s+[^\]]+\]/g, '').trim();
            }
            if (comment) {
                if (gameState.history.length > 0) {
                    gameState.comments[gameState.history.length - 1] = comment;
                } else {
                    gameState.comments[-1] = comment;
                }
            }
        } else if (match[2] !== undefined) {
            // NAG $n
            const nag = parseInt(match[2]);
            if (gameState.history.length > 0) {
                gameState.nags[gameState.history.length - 1] = nag;
            }
        } else if (match[3] !== undefined) {
            // Résultat final
            const res = match[3];
            if (res === '1-0') gameState.gameResult = 'WhiteWins';
            else if (res === '0-1') gameState.gameResult = 'BlackWins';
            else if (res === '1/2-1/2') gameState.gameResult = 'Draw';
        } else if (match[4] !== undefined) {
            // Coup nouveau format (ex: B.b4 | kC.c4, B.d8 - d6)
            let moveStr = match[4].trim();
            // Normalisation si ancienne notation redondante de mue stationnaire (ex: [CBK].e5 | [CBK].e5 = [BKC])
            const redMatch = moveStr.match(/^(\[?[A-Za-z]{3}\]?)\.([a-i]\d)\s+[-–|]\s+(?:\[?[A-Za-z]{3}\]?)\.\2\s*=\s*(\[?[A-Za-z]{3}\]?)/);
            if (redMatch) {
                const startIso = redMatch[1].startsWith('[') ? redMatch[1] : `[${redMatch[1]}]`;
                const targetIso = redMatch[3].startsWith('[') ? redMatch[3] : `[${redMatch[3]}]`;
                moveStr = `${startIso}.${redMatch[2]} = ${targetIso}`;
            }
            gameState.history.push((typeof convertMoveNotation === 'function') ? convertMoveNotation(moveStr, 'classic') : moveStr);
        } else if (match[5] !== undefined) {
            // Coup ancien format (ex: Cd8-d6, Bc6|d4B|k)
            const m5 = match[5].trim();
            gameState.history.push((typeof convertMoveNotation === 'function') ? convertMoveNotation(m5, 'classic') : m5);
        } else if (match[6] !== undefined) {
            // Mue stationnaire sur place de l'Imago (ex: [CBK].e5 = [BKC], CBK.e5 = BKC, [k]cb.e7 = [cbk])
            let moveStr = match[6].trim();
            // Nettoyage si format désuet [C]BK.e5 = [BKC] -> [CBK].e5 = [BKC]
            moveStr = moveStr.replace(/^\[([A-Za-z])\]([A-Za-z]{2})\.([a-i]\d)\s*=\s*(\[?[A-Za-z]{3}\]?)/, (m, s, mb, alg, tgt) => {
                const targetIso = tgt.startsWith('[') ? tgt : `[${tgt}]`;
                return `[${s}${mb}].${alg} = ${targetIso}`;
            });
            gameState.history.push((typeof convertMoveNotation === 'function') ? convertMoveNotation(moveStr, 'classic') : moveStr);
        } else if (match[7] !== undefined) {
            // Coup spécial (Ø, ☠️ Gotcha !, …)
            const cleanSpecial = match[7].trim().replace(/\(Mat\)/gi, 'Gotcha !').replace(/(?<![\p{L}\p{N}])Mat(?![\p{L}\p{N}])/gui, 'Gotcha !');
            if (cleanSpecial === '…' || cleanSpecial === '...') {
                if (gameState.history.length === 0) {
                    gameState.initialTurn = 'Black';
                }
            } else {
                gameState.history.push(cleanSpecial);
            }
        }
    }

    try {
        // Hydrate History
        return hydrateGameHistory(gameState);
    } catch (e) {
        console.error("Erreur critique Import PGN:", e);
        alert("Erreur lors de l'importation de la partie :\n" + e.message);
        return null;
    }
}

if (typeof window !== 'undefined') {
    window.exportGameToPGN = exportGameToPGN;
    window.importGameFromPGN = importGameFromPGN;
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { exportGameToPGN, importGameFromPGN, hydrateGameHistory };
}
