if (typeof module !== 'undefined') {
    if (typeof RULES === 'undefined') try { Object.assign(globalThis, require('./constants.js')); } catch (e) { }
    try { Object.assign(globalThis, require('./board.js')); } catch (e) { }
}

function isOwnPiece(r, c, myColor, board) {
    const code = board[r][c];
    if (String(code) === '0000') return false;
    const info = decodePiece(code);
    return info.color === myColor;
}

function isOpponentPiece(r, c, myColor, board) {
    const code = board[r][c];
    if (String(code) === '0000') return false;
    const info = decodePiece(code);
    return info.color !== myColor && info.color !== null;
}

function getPieceList(board) {
    const list = [];
    for (let r = 0; r < board.length; r++) {
        for (let c = 0; c < board[r].length; c++) {
            if (board[r][c] && board[r][c] !== '0000' && board[r][c] !== '000000') {
                list.push({ r, c, info: decodePiece(board[r][c]) });
            }
        }
    }
    return list;
}

function getLegalMoves(playerColor, board, vCaptured = null, vNDTM = null, vKoState = null, vMetaState = undefined) {
    const caps = vCaptured || capturedPieces;
    const goal = vNDTM || (window.ndtm || DEFAULT_NDTM);
    const allMoves = [];
    const pieceList = getPieceList(board);

    for (const p of pieceList) {
        // Contrôle exclusif de la pile par sa pièce sommitale :
        if (p.info.color === playerColor) {
            const moves = getUnifiedMoves(p.r, p.c, playerColor, board);
            moves.forEach(m => {
                const nr = m[0];
                const nc = m[1];
                const isUnstack = !!m[2];
                const targetIsomerNumCode = m[3] || null;
                const targetIsomerNotation = m[4] || null;
                const isomerSummitType = m[5] || null;
                const isDoubleUnstack = !!m[6];
                const midR = m[7];
                const midC = m[8];
                const isMirrorDouble = !!m[9];
                const moveObj = { startR: p.r, startC: p.c, endR: nr, endC: nc, isUnstack, isDoubleUnstack, targetIsomerNumCode, targetIsomerNotation, isomerSummitType, midR, midC, isMirrorDouble };
                if (checkMoveLegality(moveObj, playerColor, board, caps, goal, vKoState, vMetaState)) {
                    allMoves.push(moveObj);
                }
            });
        }
    }
    return allMoves;
}

// Unified Legality Checker (Used by AI and UI)
function checkMoveLegality(move, playerColor, board, caps, goal, koState, metaState = undefined) {
    caps = caps || (typeof capturedPieces !== 'undefined' ? capturedPieces : (typeof window !== 'undefined' ? window.capturedPieces : null)) || { White: { C: 0, A: 0, K: 0, B: 0, O: 0 }, Black: { C: 0, A: 0, K: 0, B: 0, O: 0 } };
    goal = goal || (typeof ndtm !== 'undefined' ? ndtm : (typeof window !== 'undefined' ? window.ndtm : 5));

    // Cas de la Mue Stationnaire d'un Imago sur place (startR === endR && startC === endC) :
    // Aucun déplacement ni interaction externe, réorganisation interne des couches uniquement.
    if (move.startR === move.endR && move.startC === move.endC) {
        // Repos compensateur (période réfractaire) : interdit de métamorphoser deux fois de suite le même Imago
        if (isMetaRefractoryMove(move.startR, move.startC, metaState)) {
            return false;
        }
        const simBoard = getVirtualBoardAfterMove(board, move);
        const simPieceList = getPieceList(simBoard);
        const simCounts = getDetailedCountsForList(simPieceList);
        return !isPlayerInCheck(simBoard, playerColor, caps, goal, simCounts, simPieceList);
    }

    const startInfo = decodePiece(board[move.startR][move.startC]);
    const endInfo = decodePiece(board[move.endR][move.endC]);

    // Règle inviolable TRIAGÔN Épuré :
    // 1. Une pile double (hauteur 2, Nymphe) ne peut JAMAIS se déplacer en bloc ("stagne ou dépile") !
    if (move.isDoubleUnstack) {
        if (startInfo.height !== 3 || !startInfo.summit || !startInfo.middle || startInfo.summit.color !== playerColor || startInfo.middle.color !== playerColor) { return false; } else {

        }
        const midCoord = (typeof getDoubleUnstackMidCoord === 'function') ? getDoubleUnstackMidCoord(move.startR, move.startC, move.endR, move.endC, board, move) : null;
        if (!midCoord) return false;
        const midInfo = decodePiece(board[midCoord.r][midCoord.c]);

        const getAct = (typeof getPieceInteractionType === 'function') ? getPieceInteractionType : null;
        if (!getAct) return false;

        const summitAct = getAct(startInfo.summit, endInfo, playerColor);
        const middleAct = getAct(startInfo.middle, midInfo, playerColor);

        // Panachage des interactions (Pas, Capture, Recouvrement)



        if (true) {
            const validSummitActs = ['move', 'capture', 'cover'];
            const validMiddleActs = ['move', 'capture', 'cover', 'exchange'];
            if (!validSummitActs.includes(summitAct) || !validMiddleActs.includes(middleAct)) { return false; } else {

            }
            if (middleAct === 'exchange') {
                if (isKoMove(move.startR, move.startC, midCoord.r, midCoord.c, startInfo.middle.type, board, koState)) { return false; } else {

                }
            }



        }
    }
    if (startInfo.height === 2 && !move.isUnstack) {
        return false;
    }
    const rules = RULES[startInfo.type];

    // 2. Déplacement en bloc d'une pile triple (Imago ou Locuste) :
    // Toute pile triple peut se déplacer en bloc vers une case vide ('-') OU capturer en bloc (rules.capture).
    // En revanche, le recouvrement en bloc (qui dépasserait la hauteur maximale de 3) et l'échange de clones sont strictement interdits.
    if (startInfo.height === 3 && !move.isUnstack && endInfo.type !== '-') {
        const isCaptureTarget = rules && (endInfo.type === rules.capture || (rules.capture === 'A' && endInfo.type === 'K') || (rules.capture === 'K' && endInfo.type === 'A'));
        if (!rules || !isCaptureTarget) {

        }
    }

    // 2b. Recouvrement en bloc interdit pour toute pile (hauteur >= 2) :
    const isCoverTarget = rules && (endInfo.type === rules.cover || (rules.cover === 'A' && endInfo.type === 'K') || (rules.cover === 'K' && endInfo.type === 'A'));
    if (startInfo.height > 1 && !move.isUnstack && isCoverTarget) {
        return false;
    }

    // 3. Échange en bloc interdit pour toute pile (seul le sommet permute) :
    const isExchangeTarget = rules && (endInfo.type === rules.exchange || (['A', 'K'].includes(startInfo.type) && ['A', 'K'].includes(endInfo.type)));
    if (startInfo.height > 1 && !move.isUnstack && isExchangeTarget) {
        return false;
    }

    // KO filter
    if (isKoMove(move.startR, move.startC, move.endR, move.endC, startInfo.type, board, koState)) {
        return false;
    }

    // Self-check filter (expensive but necessary)
    const simBoard = getVirtualBoardAfterMove(board, move);
    const simPieceList = getPieceList(simBoard); // Optimized scan
    const simCounts = getDetailedCountsForList(simPieceList);

    // Calculate Simulated Captured Pieces to detect Self-Extinction / Self-Decimation
    // FIX: Must update for ALL players to detect "Kamikaze Mates" (killing the threat source)
    let simCaps = {
        White: { ...(caps.White || {}) },
        Black: { ...(caps.Black || {}) }
    };
    const colors = ['White', 'Black'];

    if (window.initialInventory) {
        colors.forEach(col => {
            const initial = window.initialInventory[col];
            if (initial) {
                simCaps[col] = { ...(caps[col] || {}) };
                ['C', 'A', 'K', 'B', 'O'].forEach(t => {
                    const current = (simCounts[col] && simCounts[col][t]) !== undefined ? simCounts[col][t] : 0;
                    simCaps[col][t] = Math.max(0, (initial[t] ?? (t === 'K' ? initial.A : initial.K) ?? 0) - current);
                });
            }
        });
    }

    // Legacy Fallback (if no initialInventory) - likely inaccurate for Kamikaze but maintains old behavior
    if (!window.initialInventory && playerColor) {
        // Keep logic sparse if we cant calc
    }

    // EXPLICIT RULE: Sanctity of the Royal
    // If the move involves capturing/destroying an Allied Royal, it is ILLEGAL.
    // Determine Royal Status based on Simulated Losses (so sacrificing to become Royal is checked)
    // Note: We MUST use CURRENT state (caps) to determine if the victim is Royal.
    // If we use FUTURE state (simCaps), a piece that becomes Royal *by dying* (Decimation)
    // would be protected from death, creating a paradox prevented legal sacrifices.
    const royalTypes = new Set();
    const pCaught = caps[playerColor];  // FIX: Use caps, not simCaps
    if (pCaught) {
        const types = ['C', 'A', 'B'];
        types.forEach(t => {
            const lost = (t === 'A') ? (pCaught['A'] ?? pCaught['K'] ?? 0) : (pCaught[t] || 0);
            if (lost >= (goal - 1)) {
                royalTypes.add(t);
                if (t === 'A') royalTypes.add('K');
            }
        });
    }

    // Check if we are capturing OURSELVES (Cannibalism / Sacrifice of Allied Royal)
    const checkTargetRoyalVictim = (tr, tc, isForcedExchange = false) => {
        const targetCode = board[tr][tc];
        if (!targetCode || targetCode === '0000' || targetCode === '000000') return false;
        const tInfo = decodePiece(targetCode);
        const attackerType = isForcedExchange ? (startInfo.middle ? startInfo.middle.type : startInfo.type) : (move.isUnstack && startInfo.summit ? startInfo.summit.type : startInfo.type);
        const isOmni = (attackerType === 'O' || tInfo.type === 'O');
        const isStandardExchange = (attackerType === tInfo.type || (['A', 'K'].includes(attackerType) && ['A', 'K'].includes(tInfo.type))) && ['C', 'A', 'K', 'B'].includes(attackerType) && tInfo.color !== playerColor;
        const tRules = (typeof RULES !== 'undefined' && RULES[attackerType]) ? RULES[attackerType] : null;
        const isCover = (tRules && (tInfo.type === tRules.cover || (tRules.cover === 'A' && tInfo.type === 'K') || (tRules.cover === 'K' && tInfo.type === 'A')) && tInfo.height < 3);

        const isSafeInteraction = (isOmni || isStandardExchange || isCover);
        if (!isSafeInteraction && tInfo.stack) {
            for (const victim of tInfo.stack) {
                if (victim.color === playerColor && (royalTypes.has(victim.type) || (victim.type === 'K' && royalTypes.has('A')) || (victim.type === 'A' && royalTypes.has('K')))) {
                    return true; // Forbidden to destroy own Royal piece
                }
                if (!window.initialInventory && victim.color) {
                    simCaps[victim.color] = simCaps[victim.color] || {};
                    simCaps[victim.color][victim.type] = (simCaps[victim.color][victim.type] || 0) + 1;
                }
            }
        }
        return false;
    };

    if (checkTargetRoyalVictim(move.endR, move.endC, false)) {
        return false;
    }
    if (move.isDoubleUnstack) {
        const midC = (typeof getDoubleUnstackMidCoord === 'function') ? getDoubleUnstackMidCoord(move.startR, move.startC, move.endR, move.endC, board, move) : null;
        if (midC && checkTargetRoyalVictim(midC.r, midC.c, true)) {
            return false;
        }
    }



    return !isPlayerInCheck(simBoard, playerColor, simCaps, goal, simCounts, simPieceList);
}


function isKoMove(startR, startC, endR, endC, type, board, vKoState = null) {
    const ko = vKoState || window.koState;
    if (!ko) return false;

    // Simplification based on User Feedback:
    // If a Ko State exists, it means the previous move was an Exchange/Swap.
    // We STRICTLY forbid touching these two exact squares in a reciprocal manner immediately.
    // We do NOT need to re-verify if the *current* move is an exchange type, 
    // because if it targets the same squares to reverse the action, it IS the forbidden move.

    // Check if the current move involves the exact same two squares as the previous exchange
    // Case 1: A->B (Re-swap immediately? Generally Ko protects against A->B then B->A)
    // Actually, usually Ko prevents returning to the state.
    // If previous was A<->B. Current is B->A (or A->B if we are at A?).
    // If we are at A and move to B, or at B and move to A.
    // Ko state stores r1,c1 (Start) and r2,c2 (End).

    const match1 = (startR === ko.r1 && startC === ko.c1 && endR === ko.r2 && endC === ko.c2);
    const match2 = (startR === ko.r2 && startC === ko.c2 && endR === ko.r1 && endC === ko.c1);

    return match1 || match2;
}

function isMetaRefractoryEnabled() {
    if (typeof window !== 'undefined' && typeof window.metaRefractoryEnabled !== 'undefined') {
        return !!window.metaRefractoryEnabled;
    }
    if (typeof globalThis !== 'undefined' && typeof globalThis.metaRefractoryEnabled !== 'undefined') {
        return !!globalThis.metaRefractoryEnabled;
    }
    return true;
}

function isMetaRefractoryMove(r, c, vMetaState = undefined) {
    if (!isMetaRefractoryEnabled()) return false;
    const meta = (vMetaState !== undefined) ? vMetaState : (typeof window !== 'undefined' ? window.metaState : null);
    if (!meta || !meta.prev) return false;
    return (meta.prev.r === r && meta.prev.c === c);
}

function advanceMetaState(currentMetaState, isMetamorphosis, r, c) {
    const newPrev = (currentMetaState && currentMetaState.recent) ? { r: currentMetaState.recent.r, c: currentMetaState.recent.c } : null;
    const newRecent = isMetamorphosis ? { r, c } : null;
    if (!newRecent && !newPrev) return null;
    return { recent: newRecent, prev: newPrev };
}

if (typeof window !== 'undefined') {
    window.isMetaRefractoryEnabled = isMetaRefractoryEnabled;
    window.isMetaRefractoryMove = isMetaRefractoryMove;
    window.advanceMetaState = advanceMetaState;
}

function getUnifiedMoves(r, c, myColor, board) {
    const moves = [];
    const startInfo = decodePiece(board[r][c]);
    if (!startInfo || startInfo.type === '-') {
        return moves;
    }

    if (startInfo.color !== myColor) {
        return moves;
    }

    // Cas d'une pièce propre : vérification des règles spécifiques
    const rules = RULES[startInfo.type];
    if (!rules) {
        return moves;
    }

    // 1. Déplacement en BLOC (isUnstack = false) :
    // Uniquement pour une pièce simple (hauteur 1, Larve) ou une triple pile (hauteur 3, Imago ou Triple Mixte).
    // Les Nymphes (hauteur 2) sont des chrysalides ancrées : elles ne peuvent JAMAIS se déplacer en bloc ("stagnent ou dépilent") !
    const canMoveWhole = (startInfo.height === 1 || startInfo.height === 3);

    // 2. DÉPILEMENT (isUnstack = true) :
    // Autorisé pour toute pile (hauteur >= 2) : seul le sommet quitte la case.
    const canUnstack = (startInfo.height >= 2);

    for (let dir = 0; dir < 6; dir++) {
        let currR = r;
        let currC = c;
        for (let step = 1; step <= 2; step++) {
            const [nextR, nextC] = getNextHexCell(currR, currC, dir);
            if (!isValidHex(nextR, nextC, board)) break;

            const targetInfo = decodePiece(board[nextR][nextC]);
            const targetType = targetInfo.type;

            if (targetType === '-') {
                if (canMoveWhole) {
                    // Pièce simple (ht 1) OU pile triple (ht 3, Imago ou Mixte) se déplaçant en bloc vers une case vide
                    // L'Imago conserve strictement son isomère actuel en déplacement !
                    moves.push([nextR, nextC, false]);
                }
                if (canUnstack) moves.push([nextR, nextC, true]);
            } else if (isOpponentPiece(nextR, nextC, myColor, board)) {
                const canCapture = (targetType === rules.capture || (rules.capture === 'A' && targetType === 'K') || (rules.capture === 'K' && targetType === 'A'));
                const canExchange = (targetType === rules.exchange || (['A', 'K'].includes(startInfo.type) && ['A', 'K'].includes(targetType)));
                const canCover = ((targetType === rules.cover || (rules.cover === 'A' && targetType === 'K') || (rules.cover === 'K' && targetType === 'A')) && targetInfo.height < 3);

                if (canCapture) {
                    if (canMoveWhole) moves.push([nextR, nextC, false]);
                    if (canUnstack) moves.push([nextR, nextC, true]);
                } else if (canExchange) {
                    // Échange standard (↔) avec un clone adverse :
                    // Seule la pièce sommitale permute avec la pièce adverse !
                    // Si c'est une pile (hauteur >= 2, y compris Imago), c'est obligatoirement un dépilement du sommet (isUnstack = true).
                    // Si c'est une pièce simple (hauteur === 1), c'est isUnstack = false.
                    if (startInfo.height === 1) {
                        moves.push([nextR, nextC, false]);



                    } else {
                        moves.push([nextR, nextC, true]);
                    }
                } else if (canCover) {
                    if (startInfo.height === 1) moves.push([nextR, nextC, false]);
                    if (canUnstack) moves.push([nextR, nextC, true]);
                }
            } else if (isOwnPiece(nextR, nextC, myColor, board)) {
                const isOwnCover = ((targetType === rules.cover || (rules.cover === 'A' && targetType === 'K') || (rules.cover === 'K' && targetType === 'A')) && targetInfo.height < 3);
                if (isOwnCover) {
                    if (startInfo.height === 1) moves.push([nextR, nextC, false]);
                    if (canUnstack) moves.push([nextR, nextC, true]);
                }
            }

            currR = nextR;
            currC = nextC;
        }
    }

    // 2b. DOUBLE DÉPILEMENT TÉLESCOPIQUE (isDoubleUnstack = true) :
    // Autorisé uniquement pour l'Imago ou le Locuste Hydre (hauteur 3 dont les 2 pièces supérieures appartiennent à myColor)
    const canDoubleUnstack = (startInfo.height === 3 && startInfo.summit && startInfo.middle && startInfo.summit.color === myColor && startInfo.middle.color === myColor);
    if (canDoubleUnstack) {
        const getAct = (typeof getPieceInteractionType === 'function') ? getPieceInteractionType : null;
        const mirrorActive = (typeof isMirrorK4Enabled === 'function') ? isMirrorK4Enabled() : false;

        const pushDoublePair = (summitR, summitC, midR, midC, isMirrorFlag, bounceR = null, bounceC = null, reflectR = null, reflectC = null) => {
            const tSummit = decodePiece(board[summitR][summitC]);
            const tMid = decodePiece(board[midR][midC]);
            if (getAct) {
                const sAct = getAct(startInfo.summit, tSummit, myColor);
                const mAct = getAct(startInfo.middle, tMid, myColor);
                if (['move', 'capture', 'cover'].includes(sAct) && ['move', 'capture', 'cover', 'exchange'].includes(mAct)) {
                    moves.push([summitR, summitC, true, null, null, null, true, midR, midC, isMirrorFlag, bounceR, bounceC, reflectR, reflectC]);
                }
            } else {
                if (tSummit.type === '-' && tMid.type === '-') {
                    moves.push([summitR, summitC, true, null, null, null, true, midR, midC, isMirrorFlag, bounceR, bounceC, reflectR, reflectC]);
                }
            }
        };

        for (let dir = 0; dir < 6; dir++) {
            const [r1, c1] = getNextHexCell(r, c, dir);
            if (!isValidHex(r1, c1, board)) continue;
            const [r2, c2] = getNextHexCell(r1, c1, dir);
            if (isValidHex(r2, c2, board)) {
                // Orientation 1 : Sommet -> (r1, c1), Milieu -> (r2, c2)
                pushDoublePair(r1, c1, r2, c2, false);
                // Orientation 2 : Sommet -> (r2, c2), Milieu -> (r1, c1)
                pushDoublePair(r2, c2, r1, c1, false);
            } else if (mirrorActive && typeof getMirrorReflectedTargets === 'function') {
                // Rebond sur le Mur Miroir Hexagonal K4 : c1 est sur le plateau (K4), c2 sort du plateau
                const reflectedTargets = getMirrorReflectedTargets(r, c, r1, c1, dir, board);
                reflectedTargets.forEach(ref => {
                    pushDoublePair(r1, c1, ref.r, ref.c, true, r1, c1, ref.r, ref.c);
                    pushDoublePair(ref.r, ref.c, r1, c1, true, r1, c1, ref.r, ref.c);
                });
            }
        }
    }

    // 3. MUE STATIONNAIRE DE L'IMAGO SUR PLACE (r, c) :
    // L'Imago peut réorganiser ses couches cycliquement sur sa case même (consomme 1 tempo)
    if (startInfo.isImago) {
        const isomers = getImagoCyclicIsomers(startInfo.isWhite);
        isomers.forEach(iso => {
            if (iso.numCode !== startInfo.numCode) {
                // Déplacement sur place (r == r, c == c), en bloc, avec le nouvel isomère
                moves.push([r, c, false, iso.numCode, iso.notation, iso.summitType]);
            }
        });
    }

    return moves;
}

function getVirtualBoardAfterMove(board, move) {
    const newBoard = board.map(row => [...row]);
    const { startR, startC, endR, endC, isUnstack } = move;

    // Mue stationnaire sur place (from == to)
    if (startR === endR && startC === endC) {
        if (move.targetIsomerNumCode) {
            newBoard[startR][startC] = move.targetIsomerNumCode;
        }
        return newBoard;
    }

    const startInfo = decodePiece(newBoard[startR][startC]);
    if (move.isDoubleUnstack && startInfo.height === 3 && startInfo.summit && startInfo.middle && startInfo.base) {
        const midCoord = (typeof getDoubleUnstackMidCoord === 'function') ? getDoubleUnstackMidCoord(startR, startC, endR, endC, newBoard, move) : null;
        if (midCoord) {
            const summit = startInfo.summit;
            const middle = startInfo.middle;
            const endInfo = decodePiece(newBoard[endR][endC]);
            const midInfo = decodePiece(newBoard[midCoord.r][midCoord.c]);

            const getAct = (typeof getPieceInteractionType === 'function') ? getPieceInteractionType : null;
            const summitAct = getAct ? getAct(summit, endInfo, summit.color) : 'move';
            const middleAct = getAct ? getAct(middle, midInfo, middle.color) : 'move';

            // 1. La base reste sur place
            if (middleAct === 'exchange') {
                const enemyCloneChar = midInfo.summit ? midInfo.summit.char : midInfo.pieceCode;
                newBoard[startR][startC] = createPieceCode(enemyCloneChar, createPieceCode(startInfo.base.char));



            } else {
                newBoard[startR][startC] = createPieceCode(startInfo.base.char);
            }

            // 2. Le sommet arrive sur (endR, endC)
            if (summitAct === 'cover') {
                newBoard[endR][endC] = createPieceCode(summit.char, endInfo.numCode);



            } else {
                newBoard[endR][endC] = createPieceCode(summit.char);
            }

            // 3. Le milieu arrive sur (midCoord.r, midCoord.c)
            if (middleAct === 'cover') {
                newBoard[midCoord.r][midCoord.c] = createPieceCode(middle.char, midInfo.numCode);



            } else {
                const midRest = (middleAct === 'exchange') ? unstackPieceCode(midInfo.numCode) : null;
                newBoard[midCoord.r][midCoord.c] = (midRest && midRest !== "000000") ? createPieceCode(middle.char, midRest) : createPieceCode(middle.char);
            }

            return newBoard;
        }
    }
    const endInfo = decodePiece(newBoard[endR][endC]);
    const rules = RULES[startInfo.type];

    if (!rules) return newBoard;

    const areEnemies = (endInfo.color && startInfo.color && endInfo.color !== startInfo.color);
    const isExchange = (areEnemies && rules && (endInfo.type === rules.exchange || (['A', 'K'].includes(startInfo.type) && ['A', 'K'].includes(endInfo.type))));

    let newStartNumCode = "000000";
    let newEndNumCode = "000000";

    if (isExchange) {
        const sTop = createPieceCode(startInfo.pieceCode);
        const eTop = createPieceCode(endInfo.pieceCode);
        const sRest = unstackPieceCode(startInfo.numCode);
        const eRest = unstackPieceCode(endInfo.numCode);
        newStartNumCode = (sRest === "000000") ? eTop : createPieceCode(endInfo.pieceCode, sRest);
        newEndNumCode = (eRest === "000000") ? sTop : createPieceCode(startInfo.pieceCode, eRest);
    } else {
        const movingNumCode = (move.targetIsomerNumCode && !isUnstack)
            ? move.targetIsomerNumCode
            : (isUnstack ? createPieceCode(startInfo.pieceCode) : startInfo.numCode);

        const isCover = (rules && (endInfo.type === rules.cover || (rules.cover === 'A' && endInfo.type === 'K') || (rules.cover === 'K' && endInfo.type === 'A')) && endInfo.height < 3);

        if (endInfo.type === '-') {
            newEndNumCode = movingNumCode;
        } else if (isCover) {
            newEndNumCode = createPieceCode(startInfo.pieceCode, endInfo.numCode);
        } else {
            newEndNumCode = movingNumCode;
        }

        if (isUnstack || (startInfo.height > 1 && isCover)) {
            newStartNumCode = unstackPieceCode(startInfo.numCode);
        } else {
            newStartNumCode = "000000";
        }
    }

    newBoard[startR][startC] = newStartNumCode;
    newBoard[endR][endC] = newEndNumCode;
    return newBoard;
}

function getDetailedCounts(board) {
    return getDetailedCountsForList(getPieceList(board));
}

function getDetailedCountsForList(pieceList) {
    const counts = {
        'White': { 'C': 0, 'A': 0, 'K': 0, 'B': 0, 'O': 0, 'Total': 0 },
        'Black': { 'C': 0, 'A': 0, 'K': 0, 'B': 0, 'O': 0, 'Total': 0 }
    };
    for (const p of pieceList) {
        const info = p.info;
        if (info.stack && info.stack.length > 0) {
            for (const item of info.stack) {
                if (item.type !== 'O' && item.color && counts[item.color]) {
                    const t = item.type;
                    counts[item.color]['Total']++;
                    if (t === 'A' || t === 'K') {
                        counts[item.color]['A']++;
                        counts[item.color]['K']++;
                    } else if (counts[item.color][t] !== undefined) {
                        counts[item.color][t]++;
                    }
                }
            }
        }
    }
    return counts;
}

function isPlayerInCheck(board, playerColor, capturedPieces, ndtm = (window.ndtm || DEFAULT_NDTM), preCounts = null, prePieceList = null) {
    const pieceList = prePieceList || getPieceList(board);
    const counts = preCounts || getDetailedCountsForList(pieceList);
    const pCounts = counts[playerColor];
    if (!pCounts) return false;

    const types = ['C', 'A', 'B'];
    const royalTypes = new Set();

    // RÈGLE DE DÉCIMATION : Une famille est Royale si Pertes[Type] >= NDTM - 1 (et éteinte si >= NDTM)
    const pCaught = capturedPieces[playerColor];
    if (pCaught) {
        for (const t of types) {
            const totalLost = (t === 'A') ? (pCaught['A'] ?? pCaught['K'] ?? 0) : (pCaught[t] || 0);
            if (totalLost >= ndtm) {
                return true; // Auto-extinction d'une famille : coup/position illégal(e)
            }
            if (totalLost >= ndtm - 1) {
                royalTypes.add(t);
                if (t === 'A') royalTypes.add('K');
            }
        }
    }

    if (royalTypes.size === 0) return false;

    let royalFound = false;

    for (const piece of pieceList) {
        if (piece.info.stack && piece.info.stack.some(p => p.color === playerColor && royalTypes.has(p.type))) {
            royalFound = true;
            if (isPieceUnderThreatQuick(piece.r, piece.c, playerColor, board, capturedPieces, ndtm)) {
                return true;
            }
        }
    }

    if (royalTypes.size > 0 && !royalFound) return true;

    return false;
}

function canPieceReach(attackerR, attackerC, targetR, targetC, board) {
    const attackerInfo = decodePiece(board[attackerR][attackerC]);
    const targetInfo = decodePiece(board[targetR][targetC]);

    // 1. Core Pacifist/Indestructible rules
    if (attackerInfo.type === 'O') return false;
    if (targetInfo.type === 'O') return false;
    if (attackerInfo.color === targetInfo.color) return false;

    const dist = getHexDistance(attackerR, attackerC, targetR, targetC);
    if (dist > 2 || dist === 0) return false;

    let dir = -1;
    for (let d = 0; d < 6; d++) {
        let r = attackerR, c = attackerC;
        for (let s = 1; s <= 2; s++) {
            const [nr, nc] = getNextHexCell(r, c, d);
            if (!isValidHex(nr, nc, board)) break;
            if (nr === targetR && nc === targetC) { dir = d; break; }
            r = nr; c = nc;
        }
        if (dir !== -1) break;
    }
    if (dir !== -1) {
        const rules = RULES[attackerInfo.type];
        if (!rules) return false;
        return (targetInfo.type === rules.capture || (rules.capture === 'A' && targetInfo.type === 'K') || (rules.capture === 'K' && targetInfo.type === 'A'));
    }
    return false;
}

// Updated Signature to allow passing simulated contexts
function isPieceUnderThreatQuick(r, c, playerColor, board, capturedContext = null, ndtmContext = null) {
    for (let dir = 0; dir < 6; dir++) {
        let currR = r, currC = c;
        for (let step = 1; step <= 2; step++) {
            const [nextR, nextC] = getNextHexCell(currR, currC, dir);
            if (!isValidHex(nextR, nextC, board)) break;
            const attacker = decodePiece(board[nextR][nextC]);
            if (attacker.color && attacker.color !== playerColor) {
                // ZOMBIE FIX 2.0: "Double Tap" with Simulation Awareness
                let isZombie = false;

                // 1. Check Global Status (Static/History)
                if (window.playerStatus && window.playerStatus[attacker.color] === 'Dead') {
                    isZombie = true;
                }
                // 2. Check Dynamic Context (Simulation or Live Fallback)
                else {
                    const caps = capturedContext || window.capturedPieces;
                    const goal = ndtmContext || window.ndtm;
                    const inv = window.initialInventory; // Inventory is generally static during a move set calculation

                    if (caps && goal && inv) {
                        const c = caps[attacker.color];
                        if (c) {
                            if ((c['C'] || 0) >= goal || (c['A'] || c['K'] || 0) >= goal || (c['B'] || 0) >= goal) {
                                isZombie = true;
                            }
                        }
                    }
                }

                if (isZombie) {
                    // Ignore threat



                } else {
                    if (canPieceReach(nextR, nextC, r, c, board)) {
                        // RÈGLE DU BOUCLIER HUMAIN / IMMUNITÉ PAR OTAGE ROYAL :
                        // L'attaquant ne peut menacer de capture cette case que si cette capture est légale,
                        // c'est-à-dire si la pile cible ne contient AUCUN otage royal de la couleur de l'attaquant !
                        const targetInfo = decodePiece(board[r][c]);
                        let hasAttackerRoyalHostage = false;
                        const attackerCaps = (capturedContext || window.capturedPieces)?.[attacker.color];
                        const goal = ndtmContext || window.ndtm || DEFAULT_NDTM;
                        if (attackerCaps && targetInfo.stack) {
                            ['C', 'A', 'B'].forEach(t => {
                                const lost = (t === 'A') ? (attackerCaps['A'] ?? attackerCaps['K'] ?? 0) : (attackerCaps[t] || 0); if (lost >= goal - 1) {
                                    if (targetInfo.stack.some(p => p.color === attacker.color && (p.type === t || (t === 'A' && p.type === 'K')))) {
                                        hasAttackerRoyalHostage = true;
                                    }
                                }
                            });
                        }
                        if (!hasAttackerRoyalHostage) {
                            return true;
                        }
                    }
                }
            }
            currR = nextR;
            currC = nextC;
        }
    }
    return false;
}

function getImagoCyclicIsomers(isWhite) {
    if (isWhite) {
        return [
            { notation: '[CBA]', numCode: '111213', summitType: 'C', desc: 'Attaque Cubes (■) | Couvre Sphères (●)' },
            { notation: '[ACB]', numCode: '131112', summitType: 'A', desc: 'Attaque Sphères (●) | Couvre Cônes (▲)' },
            { notation: '[BAC]', numCode: '121311', summitType: 'B', desc: 'Attaque Cônes (▲) | Couvre Cubes (■)' }
        ];
    } else {
        return [
            { notation: '[cba]', numCode: '010203', summitType: 'C', desc: 'Attaque Cubes (■) | Couvre Sphères (●)' },
            { notation: '[acb]', numCode: '030102', summitType: 'A', desc: 'Attaque Sphères (●) | Couvre Cônes (▲)' },
            { notation: '[bac]', numCode: '020301', summitType: 'B', desc: 'Attaque Cônes (▲) | Couvre Cubes (■)' }
        ];
    }
}

function getGotchaSubtitle(board, loserColor, capturedPieces, ndtm = (typeof window !== 'undefined' ? window.ndtm : DEFAULT_NDTM)) {
    const pCaught = (capturedPieces && capturedPieces[loserColor]) || {};
    const types = ['C', 'A', 'B'];

    // 1. Familles royales pour le camp acculé (pertes >= ndtm - 1)
    const royalTypes = types.filter(t => {
        const lost = (t === 'A') ? (pCaught['A'] ?? pCaught['K'] ?? 0) : (pCaught[t] || 0);
        return lost >= ndtm - 1;
    });
    if (royalTypes.length === 0) {
        return "Chute inévitable !";
    }

    // 2. Détection des familles royales dont au moins une pièce vivante est sous menace directe
    const pieceList = getPieceList(board);
    const threatenedRoyal = new Set();

    for (const t of royalTypes) {
        const piecesOfType = pieceList.filter(p => p.info.stack && p.info.stack.some(layer => {
            if (layer.color !== loserColor) return false;
            return layer.type === t || (t === 'A' && layer.type === 'K') || (t === 'K' && layer.type === 'A');
        }));
        if (piecesOfType.length === 0) {
            threatenedRoyal.add(t);
        } else {
            for (const piece of piecesOfType) {
                if (isPieceUnderThreatQuick(piece.r, piece.c, loserColor, board, capturedPieces, ndtm)) {
                    threatenedRoyal.add(t);
                    break;
                }
            }
        }
    }

    // Si la position est un blocage / auto-échec général où aucune pièce n'est prise immédiatement
    // mais tout coup légal est impossible, l'ensemble des familles royales actives forme la nasse
    const activeThreats = (threatenedRoyal.size > 0) ? threatenedRoyal : new Set(royalTypes);

    const hasC = activeThreats.has('C');
    const hasK = activeThreats.has('A') || activeThreats.has('K');
    const hasB = activeThreats.has('B');

    if (hasC && hasK && hasB) {
        return "Triade : l'un tombe !";
    }
    if (hasC && hasK) {
        return "▲ ou ■ : l'un tombe !";
    }
    if (hasK && hasB) {
        return "■ ou ● : l'un tombe !";
    }
    if (hasC && hasB) {
        return "▲ ou ● : l'un tombe !";
    }
    if (hasC) {
        return "Le ▲ tombe !";
    }
    if (hasK) {
        return "Le ■ tombe !";
    }
    if (hasB) {
        return "Le ● tombe !";
    }
    return "Chute inévitable !";
}


/**
 * CLASSIFICATION SYSTÉMATIQUE DES PILES (Dominique Forlot)
 * 42 états fondamentaux des piles de Triagôn (2 simples, 8 nymphes, 32 triples piles).
 * Isole les 3 dynamiques cinématiques majeures :
 *  1. 🏛️ Sarcophage Hydre-Gorgone [X°y°] : 2 pièces vitales consécutives opposées -> double verrou (dissuasion mutuelle).
 *  2. 🛡️ Sanctuaire Hydre (X y°) : otage vital adverse sous sommet/strate allié(e) non-vital(e) -> avant-poste imprenable (Art. 7.3).
 *  3. ⚓ Ancrage Gorgone {X° y} : pièce vitale alliée au sommet couvrant pièce adverse ordinaire -> entrave kinésique / sentinelle rivée.
 */
function classifyStackTaxonomy(stack, isPieceVitalFn, playerColor) {
    if (!stack || stack.length === 0) return null;
    const oppColor = (playerColor === 'White') ? 'Black' : 'White';

    const layers = stack.map(p => {
        const pType = (p.type === 'K') ? 'A' : p.type;
        const isAllied = (p.color === playerColor);
        const vital = isPieceVitalFn ? isPieceVitalFn(p.color, pType) : false;
        // Règle d'or de Triagôn / FEN : Blancs toujours en MAJUSCULES, Noirs toujours en minuscules
        const letter = (p.color === 'White') ? pType.toUpperCase() : pType.toLowerCase();
        const code = letter + (vital ? '°' : '');
        return {
            color: p.color,
            type: pType,
            isAllied,
            isVital: vital,
            letter,
            code
        };
    });

    const height = layers.length;
    let stackFamily = 'Simple';
    if (height === 2) {
        stackFamily = (layers[0].isAllied === layers[1].isAllied) ? 'Nymphe monochrome' : 'Nymphe mixte';
    } else if (height === 3) {
        const [l0, l1, l2] = layers;
        if (l0.isAllied && l1.isAllied && l2.isAllied) stackFamily = 'Imago';
        else if (l0.isAllied && l1.isAllied && !l2.isAllied) stackFamily = 'Hydre';
        else if (l0.isAllied && !l1.isAllied && l2.isAllied) stackFamily = 'Protée';
        else if (l0.isAllied && !l1.isAllied && !l2.isAllied) stackFamily = 'Gorgone';
        else if (!l0.isAllied && !l1.isAllied && !l2.isAllied) stackFamily = 'Imago adverse';
        else if (!l0.isAllied && !l1.isAllied && l2.isAllied) stackFamily = 'Hydre adverse';
        else if (!l0.isAllied && l1.isAllied && !l2.isAllied) stackFamily = 'Protée adverse';
        else stackFamily = 'Gorgone adverse';
    }

    // 1. Sarcophage Hydre-Gorgone [X°y°] ou [x°Y°] : deux pièces consécutives opposées VITALES
    let sarcophage = null;
    for (let i = 0; i < layers.length - 1; i++) {
        if (layers[i].color !== layers[i + 1].color && layers[i].isVital && layers[i + 1].isVital) {
            sarcophage = {
                layerIndex: i,
                isSurface: (i === 0),
                upper: layers[i],
                lower: layers[i + 1]
            };
            break;
        }
    }

    // 2. Sanctuaire Hydre (X y°) : sommet/strate allié(e) non-vital(e) couvrant un otage adverse vital (hors sarcophage)
    let hydraSanctuary = null;
    if (layers[0].isAllied) {
        const vitalOppCaptive = layers.slice(1).find(l => !l.isAllied && l.isVital);
        if (vitalOppCaptive && !sarcophage) {
            hydraSanctuary = {
                holder: layers[0],
                captive: vitalOppCaptive
            };
        }
    }

    let oppHydraSanctuary = null;
    if (!layers[0].isAllied) {
        const vitalAlliedCaptive = layers.slice(1).find(l => l.isAllied && l.isVital);
        if (vitalAlliedCaptive && !sarcophage) {
            oppHydraSanctuary = {
                holder: layers[0],
                captive: vitalAlliedCaptive
            };
        }
    }

    // 3. Ancrage Gorgone {X° y} : sommet allié vital couvrant directement une pièce adverse non-vitale (hors sarcophage)
    let gorgonAnchor = null;
    if (layers[0].isAllied && layers[0].isVital && height >= 2 && !layers[1].isAllied && !layers[1].isVital && !sarcophage) {
        gorgonAnchor = {
            holder: layers[0],
            captive: layers[1]
        };
    }

    let oppGorgonAnchor = null;
    if (!layers[0].isAllied && layers[0].isVital && height >= 2 && layers[1].isAllied && !layers[1].isVital && !sarcophage) {
        oppGorgonAnchor = {
            holder: layers[0],
            captive: layers[1]
        };
    }

    let rawFormula = layers.map(l => l.code).join('');
    let formula = rawFormula;
    if (sarcophage) {
        if (height === 2) formula = '[' + rawFormula + ']';
        else if (sarcophage.layerIndex === 0) formula = '[' + layers[0].code + layers[1].code + ']' + layers[2].code;
        else formula = layers[0].code + '[' + layers[1].code + layers[2].code + ']';
    } else if (gorgonAnchor || oppGorgonAnchor) {
        if (height === 2) formula = '{' + rawFormula + '}';
        else formula = '{' + layers[0].code + layers[1].code + '}' + layers[2].code;
    }

    return {
        layers,
        height,
        stackFamily,
        rawFormula,
        formula,
        sarcophage,
        hydraSanctuary,
        oppHydraSanctuary,
        gorgonAnchor,
        oppGorgonAnchor
    };
}

/**
 * Calcule les Atouts Gorgone et l'Indice d'Emprise (0% à 100%) d'un camp.
 * Analyse les otages captifs sous scellés (RDC et Sous-sol, y compris piles sandwich) et la nasse du Lasso géométrique.
 */
function formatFormula(f) {
    if (typeof formatFormulaNotation === 'function') return formatFormulaNotation(f, null, true);
    if (typeof window !== 'undefined' && typeof window.formatFormulaNotation === 'function') return window.formatFormulaNotation(f, null, true);
    return f;
}

function getPieceDescriptor(type, color, asHtml = false) {
    if (typeof formatPieceDescriptor === 'function') return formatPieceDescriptor(type, color, asHtml);
    if (typeof window !== 'undefined' && typeof window.formatPieceDescriptor === 'function') return window.formatPieceDescriptor(type, color, asHtml);
    const t = (type === 'K') ? 'A' : String(type).toUpperCase();
    const isW = (color === 'White' || color === 'white' || color === true);
    const baseNames = { 'C': 'Cône', 'V': 'Cône', 'A': 'Cube', 'P': 'Cube', 'B': 'Boule', 'O': 'Boule' };
    const base = baseNames[t] || t;
    const adj = isW ? 'blanc' : 'noir';
    const isBall = (t === 'B' || t === 'O');
    const solid = (t === 'C' || t === 'V') ? '▲' : ((t === 'A' || t === 'P') ? '■' : '●');
    const hollow = (t === 'C' || t === 'V') ? '△' : ((t === 'A' || t === 'P') ? '□' : '○');
    if (!asHtml) return `${base} ${isW ? solid : hollow} ${adj}`;
    const ballClass = isBall ? ' triagon-glyph-ball' : '';
    const colorClass = isW ? 'triagon-glyph-white' : 'triagon-glyph-black';
    return `${base} <span class="${colorClass}${ballClass}">${solid}</span> ${adj}`;
}

function computeGorgonAssets(board, playerColor, capturedPieces, ndtm) {
    if (!board) return { percentage: 0, tooltipText: '', tooltipHtml: '', heldHostages: [], ownCaptives: [], lassoActive: false };

    const oppColor = (playerColor === 'White') ? 'Black' : 'White';
    const goal = ndtm || 5;

    // Décompte de toutes les pièces vivantes de chaque couleur sur le plateau
    const aliveCounts = {
        'White': { 'C': 0, 'A': 0, 'B': 0 },
        'Black': { 'C': 0, 'A': 0, 'B': 0 }
    };
    const playerSurfaces = [];
    const oppSurfaces = [];

    for (let r = 0; r < board.length; r++) {
        for (let c = 0; c < board[r].length; c++) {
            const cell = board[r][c];
            if (!cell || cell === '0000' || cell === '000000') continue;
            const dec = decodePiece(cell);
            if (!dec || dec.type === '-' || dec.type === 'O') continue;

            const alg = (typeof coordToAlg === 'function') ? coordToAlg(r, c) : (r + ',' + c);
            if (dec.color === playerColor) {
                playerSurfaces.push({ r, c, type: dec.type, coord: alg });
            } else if (dec.color === oppColor) {
                oppSurfaces.push({ r, c, type: dec.type, coord: alg });
            }

            if (dec.stack) {
                dec.stack.forEach(layer => {
                    if (layer.color && aliveCounts[layer.color]) {
                        const t = (layer.type === 'K') ? 'A' : layer.type;
                        if (aliveCounts[layer.color][t] !== undefined) {
                            aliveCounts[layer.color][t]++;
                        }
                    }
                });
            }
        }
    }

    // Helper pour savoir si une pièce de color/type est vitale (dernière vivante ou à 1 prise du but)
    const isPieceVital = (pColor, pType) => {
        const t = (pType === 'K') ? 'A' : pType;
        const lost = (capturedPieces && capturedPieces[pColor]) ? (capturedPieces[pColor][t] || 0) : (goal - aliveCounts[pColor][t]);
        const missing = goal - lost;
        return (missing <= 1) || (aliveCounts[pColor][t] <= 1);
    };

    // 1. Analyse approfondie et systématique des Piles (Taxonomie Dominique Forlot)
    const heldHostages = []; // Otages adverses sous la coupe de playerColor
    const ownCaptives = [];  // Pièces amies prisonnières sous une pièce adverse
    const sarcophagesHydreGorgone = []; // [X°y°] consécutifs : Dissuasion mutuelle absolue
    const sanctuairesHydre = [];        // X y° : Sommet allié protégeant la pile grâce à l'otage royal adverse (Art. 7.3)
    const ancragesGorgone = [];         // {X° y} : Souverain allié rivé en sentinelle sur la pièce captive
    const oppSanctuairesHydre = [];     // x Y° : Sanctuaire adverse sur notre pièce vitale
    const oppAncragesGorgone = [];      // {x° Y} : Souverain adverse rivé sur notre pièce ordinaire
    const locustesGorgone = [];         // Locuste Gorgone allié (1 allié au sommet + 2 otages adverses)
    const oppLocustesGorgone = []; const locustesProtee = []; const oppLocustesProtee = []; const nymphesMixtes = []; const oppNymphesMixtes = [];

    for (let r = 0; r < board.length; r++) {
        for (let c = 0; c < board[r].length; c++) {
            const cell = board[r][c];
            if (!cell || cell === '0000' || cell === '000000') continue;
            const dec = decodePiece(cell);
            if (!dec || !dec.stack || dec.stack.length < 2) continue;
            const alg = (typeof coordToAlg === 'function') ? coordToAlg(r, c) : (r + ',' + c);

            // Classification systématique complète de la pile
            const tax = classifyStackTaxonomy(dec.stack, isPieceVital, playerColor);

            // 1. Sarcophages Hydre-Gorgone [X°y°]
            if (tax && tax.sarcophage) {
                sarcophagesHydreGorgone.push({
                    cell: alg,
                    topColor: tax.sarcophage.upper.color,
                    topType: tax.sarcophage.upper.type,
                    baseColor: tax.sarcophage.lower.color,
                    baseType: tax.sarcophage.lower.type,
                    isEmbedded: !tax.sarcophage.isSurface,
                    summitColor: dec.stack[0].color,
                    summitType: (dec.stack[0].type === 'K' ? 'A' : dec.stack[0].type),
                    formula: tax.formula,
                    stackFamily: tax.stackFamily,
                    layerIndex: tax.sarcophage.layerIndex
                });
            }

            // 2. Sanctuaires Hydre X y°
            if (tax && tax.hydraSanctuary) {
                sanctuairesHydre.push({
                    cell: alg,
                    holderColor: tax.hydraSanctuary.holder.color,
                    holderType: tax.hydraSanctuary.holder.type,
                    hostageColor: tax.hydraSanctuary.captive.color,
                    hostageType: tax.hydraSanctuary.captive.type,
                    formula: tax.formula,
                    stackFamily: tax.stackFamily
                });
            }
            if (tax && tax.oppHydraSanctuary) {
                oppSanctuairesHydre.push({
                    cell: alg,
                    holderColor: tax.oppHydraSanctuary.holder.color,
                    holderType: tax.oppHydraSanctuary.holder.type,
                    hostageColor: tax.oppHydraSanctuary.captive.color,
                    hostageType: tax.oppHydraSanctuary.captive.type,
                    formula: tax.formula,
                    stackFamily: tax.stackFamily
                });
            }

            // 3. Ancrages Gorgone {X° y}
            if (tax && tax.gorgonAnchor) {
                ancragesGorgone.push({
                    cell: alg,
                    holderColor: tax.gorgonAnchor.holder.color,
                    holderType: tax.gorgonAnchor.holder.type,
                    hostageColor: tax.gorgonAnchor.captive.color,
                    hostageType: tax.gorgonAnchor.captive.type,
                    formula: tax.formula,
                    stackFamily: tax.stackFamily
                });
            }
            if (tax && tax.oppGorgonAnchor) {
                oppAncragesGorgone.push({
                    cell: alg,
                    holderColor: tax.oppGorgonAnchor.holder.color,
                    holderType: tax.oppGorgonAnchor.holder.type,
                    hostageColor: tax.oppGorgonAnchor.captive.color,
                    hostageType: tax.oppGorgonAnchor.captive.type,
                    formula: tax.formula,
                    stackFamily: tax.stackFamily
                });
            }

            // 4. Locuste Gorgone (Le Rétiaire [1.2.0] : 1 sommet allié + 2 otages adverses sous scellés)
            if (tax && tax.stackFamily === 'Gorgone') {
                locustesGorgone.push({
                    r, c,
                    cell: alg,
                    summit: dec.stack[0],
                    mid: dec.stack[1],
                    base: dec.stack[2],
                    formula: tax.formula,
                    stackFamily: tax.stackFamily
                });
            } else if (tax && tax.stackFamily === 'Gorgone adverse') {
                oppLocustesGorgone.push({
                    cell: alg,
                    summit: dec.stack[0],
                    mid: dec.stack[1],
                    base: dec.stack[2],
                    formula: tax.formula,
                    stackFamily: tax.stackFamily
                });
            }

            if (tax && tax.stackFamily === 'Protée') { locustesProtee.push({ cell: alg, summit: dec.stack[0], mid: dec.stack[1], base: dec.stack[2], formula: tax.formula, stackFamily: tax.stackFamily }); } else if (tax && tax.stackFamily === 'Protée adverse') { oppLocustesProtee.push({ cell: alg, summit: dec.stack[0], mid: dec.stack[1], base: dec.stack[2], formula: tax.formula, stackFamily: tax.stackFamily }); } if (dec.stack.length === 2 && dec.stack[0].color === playerColor && dec.stack[1].color !== playerColor && !tax.sarcophage && !tax.hydraSanctuary && !tax.gorgonAnchor) { nymphesMixtes.push({ cell: alg, summit: dec.stack[0], base: dec.stack[1], formula: tax.formula, stackFamily: tax.stackFamily }); } else if (dec.stack.length === 2 && dec.stack[0].color !== playerColor && dec.stack[1].color === playerColor && !tax.sarcophage && !tax.oppHydraSanctuary && !tax.oppGorgonAnchor) { oppNymphesMixtes.push({ cell: alg, summit: dec.stack[0], base: dec.stack[1], formula: tax.formula, stackFamily: tax.stackFamily }); } // Détection détaillée couche par couche pour heldHostages et ownCaptives (rétrocompatibilité)
            for (let i = 0; i < dec.stack.length - 1; i++) {
                const upper = dec.stack[i];
                const lower = dec.stack[i + 1];

                if (upper.color && lower.color && upper.color !== lower.color) {
                    const levelName = (dec.stack.length === 2) ? 'RDC' : (i === 0 ? 'RDC' : 'Sous-sol');
                    const vital = isPieceVital(lower.color, lower.type);
                    const lType = (lower.type === 'K' ? 'A' : lower.type);
                    const oppLost = (capturedPieces && capturedPieces[lower.color])
                        ? (capturedPieces[lower.color][lType] || 0)
                        : (goal - (aliveCounts[lower.color] ? (aliveCounts[lower.color][lType] || 0) : 0));
                    const criticityMultiplier = vital ? 2.5 : Math.max(1.0, 1.0 + (oppLost / Math.max(1, goal)) * 1.5);

                    const hostageObj = {
                        pieceColor: lower.color,
                        type: (lower.type === 'K' ? 'A' : lower.type),
                        level: levelName,
                        cell: alg,
                        holderColor: upper.color,
                        holderType: (upper.type === 'K' ? 'A' : upper.type),
                        isVital: vital,
                        oppLost: oppLost,
                        criticityMultiplier: criticityMultiplier,
                        formula: tax ? tax.formula : ''
                    };

                    if (upper.color === playerColor) {
                        heldHostages.push(hostageObj);
                    } else if (lower.color === playerColor) {
                        ownCaptives.push(hostageObj);
                    }
                }
            }
        }
    }

    // 1 bis. Détection de la Loi du Verrou de Méduse [Y x° z°] + [Z] (Dominique Forlot)
    const medusaLocks = [];
    locustesGorgone.forEach(lg => {
        const midVital = isPieceVital(lg.mid.color, lg.mid.type);
        const baseVital = isPieceVital(lg.base.color, lg.base.type);
        if (midVital && baseVital) {
            const zType = (lg.base.type === 'K' ? 'A' : lg.base.type); // Compagnon [Z] ayant le même type que la base z° !
            const fellows = playerSurfaces.filter(p => (p.type === 'K' ? 'A' : p.type) === zType && (p.r !== lg.r || p.c !== lg.c));
            if (fellows.length > 0) {
                let minDist = 99;
                let closestFellow = null;
                fellows.forEach(f => {
                    const d = (typeof getHexDistance === 'function') ? getHexDistance(f.r, f.c, lg.r, lg.c) : 99;
                    if (d < minDist) {
                        minDist = d;
                        closestFellow = f;
                    }
                });
                medusaLocks.push({
                    locusteCell: lg.cell,
                    zType: zType,
                    formula: lg.formula,
                    fellowCell: closestFellow ? ((typeof coordToAlg === 'function') ? coordToAlg(closestFellow.r, closestFellow.c) : (closestFellow.r + ',' + closestFellow.c)) : '',
                    minDist: minDist,
                    isArmed: (minDist <= 2)
                });
            }
        }
    });

    const nymphesGorgones = sarcophagesHydreGorgone; // Rétrocompatibilité totale

    // 2. Détection du Lasso de Gorgone (Nasse 2+ contre 1)
    let lassoActive = false;
    let safeEscapesCount = -1;
    let isHermetic = false;

    if (oppSurfaces.length === 1 && playerSurfaces.length >= 2) {
        lassoActive = true;
        const mouse = oppSurfaces[0];
        const emptyReachable = [];
        const directions = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, 1], [1, -1]];
        for (let step = 1; step <= 2; step++) {
            for (const [dr, dc] of directions) {
                const tr = mouse.r + dr * step;
                const tc = mouse.c + dc * step;
                if (tr >= 0 && tr < board.length && tc >= 0 && tc < board[tr].length) {
                    const targetCell = board[tr][tc];
                    if (!targetCell || targetCell === '0000' || targetCell === '000000' || decodePiece(targetCell).type === '-') {
                        emptyReachable.push({ r: tr, c: tc });
                    }
                }
            }
        }

        const huntersReach = new Set();
        playerSurfaces.forEach(hunter => {
            for (let step = 1; step <= 2; step++) {
                for (const [dr, dc] of directions) {
                    const tr = hunter.r + dr * step;
                    const tc = hunter.c + dc * step;
                    if (tr >= 0 && tr < board.length && tc >= 0 && tc < board[tr].length) {
                        huntersReach.add(tr + ',' + tc);
                    }
                }
            }
        });

        const safe = emptyReachable.filter(sq => !huntersReach.has(sq.r + ',' + sq.c));
        safeEscapesCount = safe.length;
        if (safeEscapesCount === 0) isHermetic = true;
    }

    // 2 bis. Étau Territorial de Méduse & Blocus de Nimzowitsch (Dominique Forlot)
    // Mesure géométrique de l'asphyxie des pièces adverses en surface (cases coupées par nos prédateurs & nymphes paralysées)
    let totalOppEscapeCases = 0;
    let cutOppEscapeCases = 0;
    let paralyzedOppNymphs = 0;
    const oppConfinementDetails = [];

    // Cycle ternaire de prédation : Cône (C) chasse Cube (A), Cube (A) chasse Sphère (B), Sphère (B) chasse Cône (C)
    const predatorOf = { 'C': 'B', 'A': 'C', 'K': 'C', 'B': 'A' };
    const predReachMap = { 'C': new Set(), 'A': new Set(), 'B': new Set() };
    const hexDirections = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, 1], [1, -1]];

    // 1. Rayonnement d'interdiction prédatrice projeté par nos pièces alliées en surface
    playerSurfaces.forEach(hunter => {
        const hType = (hunter.type === 'K') ? 'A' : hunter.type;
        for (let step = 1; step <= 2; step++) {
            for (const [dr, dc] of hexDirections) {
                const tr = hunter.r + dr * step;
                const tc = hunter.c + dc * step;
                if (tr >= 0 && tr < board.length && tc >= 0 && tc < board[tr].length) {
                    predReachMap[hType].add(tr + ',' + tc);
                }
            }
        }
    });

    // 2. Mesure du blocus et de l'étau sur chaque pièce adverse en surface
    oppSurfaces.forEach(opp => {
        const oppDec = decodePiece(board[opp.r][opp.c]);
        const oType = (opp.type === 'K') ? 'A' : opp.type;
        const requiredPred = predatorOf[oType];
        const threatZone = predReachMap[requiredPred] || new Set();

        // Règle du Marbre : une Nymphe (hauteur 2) est physiquement paralysée en bloc ("stagne ou dépile")
        const isNymphSummit = (oppDec && oppDec.height === 2 && oppDec.stack && oppDec.stack.length === 2 && oppDec.stack[0].color !== oppDec.stack[1].color);
        if (isNymphSummit) {
            paralyzedOppNymphs++;
        }

        let pieceEscapes = 0;
        let pieceCut = 0;

        for (let step = 1; step <= 2; step++) {
            for (const [dr, dc] of hexDirections) {
                const tr = opp.r + dr * step;
                const tc = opp.c + dc * step;
                if (tr >= 0 && tr < board.length && tc >= 0 && tc < board[tr].length) {
                    const targetCell = board[tr][tc];
                    const isEmpty = (!targetCell || targetCell === '0000' || targetCell === '000000' || decodePiece(targetCell).type === '-');
                    if (isEmpty) {
                        pieceEscapes++;
                        totalOppEscapeCases++;
                        if (threatZone.has(tr + ',' + tc)) {
                            pieceCut++;
                            cutOppEscapeCases++;
                        }
                    }
                }
            }
        }

        if (pieceEscapes > 0 || isNymphSummit) {
            const pct = isNymphSummit ? 100 : Math.round((pieceCut / Math.max(1, pieceEscapes)) * 100);
            oppConfinementDetails.push({
                coord: opp.coord,
                type: oType,
                isNymph: isNymphSummit,
                escapes: pieceEscapes,
                cut: pieceCut,
                pct: pct
            });
        }
    });

    // Indice d'Asphyxie Spatiale Globale
    const globalAsphyxiaPct = (totalOppEscapeCases > 0)
        ? Math.round((cutOppEscapeCases / totalOppEscapeCases) * 100)
        : (oppSurfaces.length > 0 && paralyzedOppNymphs === oppSurfaces.length ? 100 : 0);

    // Différentiel d'armées actives en surface
    const surfaceDiff = playerSurfaces.length - oppSurfaces.length;

    // 3. Calcul du score d'emprise
    let score = 0;
    // Sanctuaires Hydre (avant-postes imprenables)
    sanctuairesHydre.forEach(() => { score += 40; });
    // Sarcophages Hydre-Gorgone (souverain adverse neutralisé)
    // Sarcophages Hydre-Gorgone [X°y°] (Dissuasion réciproque symétrique : neutralisation mutuelle)
    sarcophagesHydreGorgone.forEach(() => { score += 15; });
    // Locustes Gorgone [1.2.0] (Le Rétiaire : 1 allié au sommet + 2 otages adverses sous scellés)
    locustesGorgone.forEach(() => { score += 35; });
    oppLocustesGorgone.forEach(() => { score -= 25; }); nymphesMixtes.forEach(() => { score += 6; }); oppNymphesMixtes.forEach(() => { score -= 4; });
    // Ancrages Gorgone
    ancragesGorgone.forEach(() => { score += 20; });
    // Autres otages non vitaux sous scellés
    heldHostages.forEach(h => {
        const alreadyInSpecial = sanctuairesHydre.some(s => s.cell === h.cell) ||
            sarcophagesHydreGorgone.some(s => s.cell === h.cell) ||
            ancragesGorgone.some(a => a.cell === h.cell) || locustesGorgone.some(l => l.cell === h.cell) || locustesProtee.some(lp => lp.cell === h.cell) || nymphesMixtes.some(nm => nm.cell === h.cell);
        if (!alreadyInSpecial) {
            const baseVal = (h.level === 'Sous-sol') ? 22 : 14;
            const mult = h.criticityMultiplier || 1.0;
            score += Math.round(baseVal * mult);
        } else if (locustesGorgone.some(l => l.cell === h.cell)) {
            const baseVal = (h.level === 'Sous-sol') ? 18 : 12;
            const mult = h.criticityMultiplier || 1.0;
            score += Math.round(baseVal * mult);
        }
    });

    // Malus pour pièces amies captives sous séquestre adverse
    if (ownCaptives.length > 0) {
        ownCaptives.forEach(c => {
            const mult = c.criticityMultiplier || 1.0;
            score -= Math.round(12 * mult);
        });
    }

    // Étau Territorial & Asphyxie Spatiale (Blocus de Méduse / Nimzowitsch)
    if (globalAsphyxiaPct > 0) {
        const asphWeight = (playerSurfaces.length <= 4) ? 0.35 : 0.15;
        score += Math.round(globalAsphyxiaPct * asphWeight);
    }

    // Paralysie intrinsèque des Nymphes adverses ("stagnent ou dépilent" - Art. 7.1)
    if (paralyzedOppNymphs > 0) {
        score += (paralyzedOppNymphs * 10);
    }

    // Rayonnement et différentiel des armées actives en surface
    var isLateEndgame = (playerSurfaces.length <= 4 || oppSurfaces.length <= 4);
    if (surfaceDiff > 0) {
        score += (surfaceDiff * (isLateEndgame ? 8 : 4));
    } else if (surfaceDiff < 0) {
        score += (surfaceDiff * (isLateEndgame ? 5 : 3));
    }

    // 8. LOI DU VERROU DE MÉDUSE (Dominique Forlot)
    if (medusaLocks && medusaLocks.length > 0) {
        medusaLocks.forEach(ml => {
            if (ml.isArmed) {
                score += 150; // Gotcha forcé en <= 2 coups
            } else if (ml.minDist < 99) {
                score += Math.max(0, (8 - ml.minDist) * 15);
            }
        });
    }

    if (lassoActive) {
        if (isHermetic) score += 50;
        else if (safeEscapesCount === 1) score += 35;
        else if (safeEscapesCount === 2) score += 20;
        else if (safeEscapesCount <= 4) score += 10;
    }

    if (oppSurfaces.length === 0 && (heldHostages.length > 0 || sarcophagesHydreGorgone.length > 0)) score = 100;
    const percentage = Math.min(100, Math.max(0, Math.round(score)));

    // Formattage textuel & HTML
    const typeNames = { 'C': 'Cône ▲', 'A': 'Cube ■', 'B': 'Boule ●' };
    const colorNames = { 'White': 'blanc', 'Black': 'noir' };
    const campQualif = (playerColor === 'White') ? 'blanche' : 'noire';

    let bodyHtml = '';

    // 1. Sarcophages Hydre-Gorgone [X°y°]
    if (sarcophagesHydreGorgone.length > 0) {
        bodyHtml += '<div class="gorgon-tooltip-section" style="border-left: 3px solid #fbbf24; padding-left: 8px; margin-bottom: 8px;">' +
            '<div class="gorgon-tooltip-section-title" style="color: #fbbf24;">🏛️ Sarcophage(s) Hydre-Gorgone (' + sarcophagesHydreGorgone.length + ') :</div>' +
            '<ul class="gorgon-hostages-list">';
        sarcophagesHydreGorgone.forEach(s => {
            bodyHtml += '<li><code>' + s.cell + '</code> : <strong>' + formatFormula(s.formula) + '</strong> (' + s.stackFamily + ')<br>' +
                '<span style="font-size: 0.68rem; color: #fde68a;">🛡️ <em>Dissuasion réciproque : capture adverse bannie (Art. 7.3) & dépilement paralysé.</em></span></li>';
        });
        bodyHtml += '</ul></div>';
    }

    // 2. Sanctuaires Hydre X y°
    if (sanctuairesHydre.length > 0) {
        bodyHtml += '<div class="gorgon-tooltip-section" style="border-left: 3px solid #38bdf8; padding-left: 8px; margin-bottom: 8px;">' +
            '<div class="gorgon-tooltip-section-title" style="color: #38bdf8;">🛡️ Sanctuaire(s) Hydre Xy° (' + sanctuairesHydre.length + ') :</div>' +
            '<ul class="gorgon-hostages-list">';
        sanctuairesHydre.forEach(sh => {
            bodyHtml += '<li><code>' + sh.cell + '</code> : <strong>' + formatFormula(sh.formula) + '</strong> (' + sh.stackFamily + ')<br>' +
                '<span style="font-size: 0.68rem; color: #bae6fd;">⚔️ <em>Avant-poste imprenable : l\'otage royal adverse immunise la pile contre toute prise (Art. 7.3).</em></span></li>';
        });
        bodyHtml += '</ul></div>';
    }

    // 3. Ancrages Gorgone {X° y}
    if (ancragesGorgone.length > 0) {
        bodyHtml += '<div class="gorgon-tooltip-section" style="border-left: 3px solid #a78bfa; padding-left: 8px; margin-bottom: 8px;">' +
            '<div class="gorgon-tooltip-section-title" style="color: #a78bfa;">⚓ Ancrage(s) Gorgone {X°y} (' + ancragesGorgone.length + ') :</div>' +
            '<ul class="gorgon-hostages-list">';
        ancragesGorgone.forEach(ag => {
            bodyHtml += '<li><code>' + ag.cell + '</code> : <strong>' + formatFormula(ag.formula) + '</strong> (' + ag.stackFamily + ')<br>' +
                '<span style="font-size: 0.68rem; color: #ddd6fe;">⛓️ <em>Entrave kinésique : souverain allié rivé en sentinelle sur la pièce captive.</em></span></li>';
        });
        bodyHtml += '</ul></div>';
    }

    // 3 ter. LOI DU VERROU DE MÉDUSE [Y x° z°] + [Y] (Dominique Forlot)
    if (medusaLocks && medusaLocks.length > 0) {
        bodyHtml += '<div class="gorgon-tooltip-section" style="border-left: 3px solid #eab308; background: rgba(234, 179, 8, 0.12); padding: 6px 8px; margin-bottom: 8px; border-radius: 4px;">' +
            '<div class="gorgon-tooltip-section-title" style="color: #fde047; font-weight: bold;">⚡ Verrou de Méduse [Y x° z°] + [Z] :</div>' +
            '<ul class="gorgon-hostages-list">';
        medusaLocks.forEach(ml => {
            const badge = ml.isArmed
                ? '<span style="background: #eab308; color: #000; font-weight: bold; border-radius: 3px; padding: 1px 6px; font-size: 0.72rem;">⚡ VERROU ARMÉ (Gotcha forcé en <= 2 coups)</span>'
                : `<span style="background: #3b82f6; color: #fff; border-radius: 3px; padding: 1px 6px; font-size: 0.72rem;">🧲 Rapprochement magnétique (${ml.minDist} cases)</span>`;
            bodyHtml += `<li>Gorgone <code>${ml.locusteCell}</code> (<strong>${formatFormula(ml.formula)}</strong>) + Compagnon <code>${ml.fellowCell}</code> (${getPieceDescriptor(ml.zType, playerColor, true)})<br>${badge}</li>`;
        });
        bodyHtml += '</ul></div>';
    }

    // 3 bis. Locustes Gorgone [1.2.0] (Le Rétiaire / Geôlier d'Airain)
    if (locustesGorgone.length > 0) {
        bodyHtml += '<div class="gorgon-tooltip-section" style="border-left: 3px solid #10b981; padding-left: 8px; margin-bottom: 8px;">' +
            '<div class="gorgon-tooltip-section-title" style="color: #6ee7b7;">🦂 Gorgone(s) [1.2.0] (' + locustesGorgone.length + ') :</div>' +
            '<ul class="gorgon-hostages-list">';
        locustesGorgone.forEach(lg => {
            const midName = getPieceDescriptor(lg.mid.type, lg.mid.color, true);
            const baseName = getPieceDescriptor(lg.base.type, lg.base.color, true);
            bodyHtml += '<li><code>' + lg.cell + '</code> : <strong>' + formatFormula(lg.formula) + '</strong> (' + lg.stackFamily + ')<br>' +
                '<span style="font-size: 0.68rem; color: #a7f3d0;">🛡️ <em>Geôlier d\'Airain : 2 otages adverses emmurés vivants (' + midName + ' au RDC, ' + baseName + ' au Sous-sol).</em></span></li>';
        });
        bodyHtml += '</ul></div>';
    }

    if (locustesProtee.length > 0) { bodyHtml += '<div class="gorgon-tooltip-section" style="border-left: 3px solid #f59e0b; padding-left: 8px; margin-bottom: 8px;"><div class="gorgon-tooltip-section-title" style="color: #fbbf24;">🦎 Protée(s) [1.1.1] (' + locustesProtee.length + ') :</div><ul class="gorgon-hostages-list">'; locustesProtee.forEach(lp => { const midName = getPieceDescriptor(lp.mid.type, lp.mid.color, true); bodyHtml += '<li><code>' + lp.cell + '</code> : <strong>' + formatFormula(lp.formula) + '</strong> (' + lp.stackFamily + ')<br><span style="font-size: 0.68rem; color: #fde68a;">🥪 <em>Le Passeur : 1 otage adverse (' + midName + ') en sandwich (+20).</em></span></li>'; }); bodyHtml += '</ul></div>'; } if (nymphesMixtes.length > 0) { bodyHtml += '<div class="gorgon-tooltip-section" style="border-left: 3px solid #84cc16; padding-left: 8px; margin-bottom: 8px;"><div class="gorgon-tooltip-section-title" style="color: #a3e635;">🌱 Nymphe(s) mixte(s) [1.1.0] (' + nymphesMixtes.length + ') :</div><ul class="gorgon-hostages-list">'; nymphesMixtes.forEach(nm => { const baseName = getPieceDescriptor(nm.base.type, nm.base.color, true); bodyHtml += '<li><code>' + nm.cell + '</code> : <strong>' + formatFormula(nm.formula) + '</strong> (' + nm.stackFamily + ')<br><span style="font-size: 0.68rem; color: #d9f99d;">🔒 <em>Chrysalide ancrée : 1 otage adverse (' + baseName + ') au RDC (+15, inertie Hydre).</em></span></li>'; }); bodyHtml += '</ul></div>'; } // 4. Autres otages ordinaires sous scellés
    const otherHeldHostages = heldHostages.filter(h =>
        !sarcophagesHydreGorgone.some(s => s.cell === h.cell) &&
        !sanctuairesHydre.some(s => s.cell === h.cell) &&
        !ancragesGorgone.some(a => a.cell === h.cell) &&
        !locustesGorgone.some(l => l.cell === h.cell) && !locustesProtee.some(lp => lp.cell === h.cell) && !nymphesMixtes.some(nm => nm.cell === h.cell)
    );
    if (otherHeldHostages.length > 0) {
        bodyHtml += '<div class="gorgon-tooltip-section" style="border-left: 3px solid #38bdf8; padding-left: 8px; margin-bottom: 8px;">' +
            '<div class="gorgon-tooltip-section-title" style="color: #7dd3fc;">🔒 Autres otages captifs sous scellés (' + otherHeldHostages.length + ') :</div>' +
            '<ul class="gorgon-hostages-list">';
        otherHeldHostages.forEach(h => {
            const tName = getPieceDescriptor(h.type, h.pieceColor, true);
            const badge = (h.level === 'Sous-sol')
                ? '<span class="gorgon-badge-soussol">Sous-sol</span>'
                : '<span class="gorgon-badge-rdc">RDC</span>';
            const vitalBadge = h.isVital ? ' <span class="gorgon-badge-vital">⚠️ Vital</span>' : '';
            bodyHtml += '<li>' + tName + ' en <code>' + h.cell + '</code> ' + badge + vitalBadge + '</li>';
        });
        bodyHtml += '</ul></div>';
    } else if (heldHostages.length === 0 && sarcophagesHydreGorgone.length === 0 && sanctuairesHydre.length === 0 && ancragesGorgone.length === 0 && locustesGorgone.length === 0 && locustesProtee.length === 0 && nymphesMixtes.length === 0) {
        bodyHtml += '<div class="gorgon-tooltip-sub">Aucun otage adverse sous vos pièces.</div>';
    }

    // 5. Pièces amies sous séquestre
    if (ownCaptives.length > 0) {
        bodyHtml += '<div class="gorgon-tooltip-section" style="border-left: 3px solid #f87171; padding-left: 8px; margin-top: 8px; border-top: 1px dashed rgba(255,255,255,0.15); padding-top: 6px; margin-bottom: 8px;">' +
            '<div class="gorgon-tooltip-section-title" style="color: #fca5a5;">⚠️ Pièces amies sous séquestre (' + ownCaptives.length + ') :</div>' +
            '<ul class="gorgon-hostages-list">';
        ownCaptives.forEach(h => {
            const tName = getPieceDescriptor(h.type, h.pieceColor, true);
            const badge = (h.level === 'Sous-sol')
                ? '<span class="gorgon-badge-soussol">Sous-sol</span>'
                : '<span class="gorgon-badge-rdc">RDC</span>';
            const vitalBadge = h.isVital ? ' <span class="gorgon-badge-vital">⚠️ Vital</span>' : '';
            const oppSanctuaryAlert = oppSanctuairesHydre.some(sh => sh.cell === h.cell)
                ? ' <span style="font-size:0.68rem; color:#f87171;">(🛡️ Sanctuaire adverse imprenable)</span>'
                : '';
            bodyHtml += '<li>' + tName + ' en <code>' + h.cell + '</code> ' + badge + vitalBadge + oppSanctuaryAlert + '</li>';
        });
        bodyHtml += '</ul></div>';
    }

    // 6. Étau Territorial & Blocus de Méduse (Nimzowitsch)
    if (globalAsphyxiaPct > 0 || surfaceDiff !== 0 || paralyzedOppNymphs > 0) {
        const asphColor = (globalAsphyxiaPct >= 50) ? '#f87171' : (globalAsphyxiaPct >= 25 ? '#fbbf24' : '#94a3b8');
        const diffSign = (surfaceDiff > 0) ? `+${surfaceDiff}` : `${surfaceDiff}`;
        const diffColor = (surfaceDiff > 0) ? '#4ade80' : (surfaceDiff < 0 ? '#f87171' : '#94a3b8');

        let detailsHtml = '';
        if (oppConfinementDetails && oppConfinementDetails.length > 0) {
            const trapped = oppConfinementDetails.filter(d => d.isNymph || d.pct >= 35);
            if (trapped.length > 0) {
                detailsHtml = '<div style="font-size: 0.68rem; color: #cbd5e1; margin-top: 4px; line-height: 1.4; word-break: break-word; overflow-wrap: break-word;">' +
                    trapped.map(t => {
                        const name = getPieceDescriptor(t.type, oppColor, true);
                        if (t.isNymph) return `<span style="display:inline-block; margin: 1px 4px 1px 0;"><code>${t.coord}</code> (${name}) : <em>Nymphe pétrifiée (Art. 7.1)</em></span>`;
                        return `<span style="display:inline-block; margin: 1px 4px 1px 0;"><code>${t.coord}</code> (${name}) : <strong>${t.pct}%</strong> bloqué (${t.cut}/${t.escapes})</span>`;
                    }).join(' • ') +
                    '</div>';
            }
        }

        bodyHtml += '<div class="gorgon-tooltip-section" style="border-left: 3px solid #6366f1; padding-left: 8px; margin-top: 8px; margin-bottom: 8px;">' +
            '<div class="gorgon-tooltip-section-title" style="color: #a5b4fc;">🕸️ Étau Territorial & Blocus (Nimzowitsch) :</div>' +
            '<div style="font-size: 0.72rem; line-height: 1.35; color: #e2e8f0; word-break: break-word; overflow-wrap: break-word;">' +
            'Asphyxie des fuites adverses : <strong style="color: ' + asphColor + ';">' + globalAsphyxiaPct + '%</strong>' +
            ' (' + cutOppEscapeCases + '/' + totalOppEscapeCases + ' cases coupées)<br>' +
            'Bilan en surface : <strong style="color: ' + diffColor + ';">' + diffSign + '</strong>' +
            ' (' + playerSurfaces.length + ' amies vs ' + oppSurfaces.length + ' ennemies)' +
            (paralyzedOppNymphs > 0 ? ' • <span style="color: #fde047;">' + paralyzedOppNymphs + ' Nymphe(s) adverse(s) pétrifiée(s)</span>' : '') +
            '</div>' +
            detailsHtml +
            '</div>';
    }

    // 7. Lasso de Gorgone (chasse finale N=1)
    // Note : étau territorial et différentiel d'armée déjà consolidés dans percentage supra
    // Malus pour pièces amies captives sous séquestre adverse
    if (ownCaptives.length > 0) {
        ownCaptives.forEach(c => {
            const mult = c.criticityMultiplier || 1.0;
            score -= Math.round(12 * mult);
        });
    }

    // Étau Territorial & Asphyxie Spatiale (Blocus de Méduse / Nimzowitsch)
    if (globalAsphyxiaPct > 0) {
        const asphWeight = (playerSurfaces.length <= 4) ? 0.35 : 0.15;
        score += Math.round(globalAsphyxiaPct * asphWeight);
    }

    // Paralysie intrinsèque des Nymphes adverses ("stagnent ou dépilent" - Art. 7.1)
    if (paralyzedOppNymphs > 0) {
        score += (paralyzedOppNymphs * 10);
    }

    // Rayonnement et différentiel des armées actives en surface
    var isLateEndgame = (playerSurfaces.length <= 4 || oppSurfaces.length <= 4);
    if (surfaceDiff > 0) {
        score += (surfaceDiff * (isLateEndgame ? 8 : 4));
    } else if (surfaceDiff < 0) {
        score += (surfaceDiff * (isLateEndgame ? 5 : 3));
    }

    // 8. LOI DU VERROU DE MÉDUSE (Dominique Forlot)
    if (medusaLocks && medusaLocks.length > 0) {
        medusaLocks.forEach(ml => {
            if (ml.isArmed) {
                score += 150; // Gotcha forcé en <= 2 coups
            } else if (ml.minDist < 99) {
                score += Math.max(0, (8 - ml.minDist) * 15);
            }
        });
    }

    if (lassoActive) {
        bodyHtml += '<div class="gorgon-tooltip-section">';
        if (isHermetic) {
            bodyHtml += '<div class="gorgon-lasso-alert hermetic">🕸️ <strong>Filet hermétique fermé !</strong><br>0 issue de fuite pour la souris en <code>' + oppSurfaces[0].coord + '</code>. Pétrification imminente !</div>';
        } else {
            bodyHtml += '<div class="gorgon-lasso-alert">🪢 <strong>Lasso de Gorgone actif</strong><br>Souris adverse en <code>' + oppSurfaces[0].coord + '</code> restreinte à <strong>' + safeEscapesCount + ' issue(s)</strong> de fuite.</div>';
        }
        bodyHtml += '</div>';
    }

    const fullHtml = '<div class="gorgon-tooltip-header">' +
        '<span class="gorgon-tooltip-icon">👁️</span>' +
        '<strong>Emprise Gorgone ' + campQualif + ' : <span class="gorgon-pct-highlight">' + percentage + '%</span></strong>' +
        '</div><div class="gorgon-tooltip-body">' + bodyHtml + '</div>';

    const formatFormulaPlain = (f) => (typeof formatFormulaNotation === 'function' ? formatFormulaNotation(f, null, false) : f);
    let textLines = ['Emprise Gorgone ' + campQualif + ' : ' + percentage + '%'];
    if (sarcophagesHydreGorgone.length > 0) {
        textLines.push('Sarcophages Hydre-Gorgone : ' + sarcophagesHydreGorgone.map(s => s.cell + ' (' + formatFormulaPlain(s.formula) + ')').join(', '));
    }
    if (sanctuairesHydre.length > 0) {
        textLines.push('Sanctuaires Hydre : ' + sanctuairesHydre.map(sh => sh.cell + ' (' + formatFormulaPlain(sh.formula) + ')').join(', '));
    }
    if (ancragesGorgone.length > 0) {
        textLines.push('Ancrages Gorgone : ' + ancragesGorgone.map(ag => ag.cell + ' (' + formatFormulaPlain(ag.formula) + ')').join(', '));
    }
    if (locustesGorgone.length > 0) {
        textLines.push('Gorgones : ' + locustesGorgone.map(lg => lg.cell + ' (' + formatFormulaPlain(lg.formula) + ')').join(', '));
    }
    if (otherHeldHostages.length > 0) {
        textLines.push('Autres otages : ' + otherHeldHostages.map(h => getPieceDescriptor(h.type, h.pieceColor, false) + ' en ' + h.cell + ' [' + h.level + ']' + (h.isVital ? ' (Vital)' : '')).join(', '));
    }
    if (ownCaptives.length > 0) {
        textLines.push('Pièces amies captives : ' + ownCaptives.map(h => getPieceDescriptor(h.type, h.pieceColor, false) + ' en ' + h.cell + ' [' + h.level + ']' + (h.isVital ? ' (Vital)' : '')).join(', '));
    }
    if (globalAsphyxiaPct > 0 || surfaceDiff !== 0) {
        textLines.push('Étau territorial : ' + globalAsphyxiaPct + '% d\'asphyxie (surface ' + playerSurfaces.length + ' vs ' + oppSurfaces.length + ')');
    }

    const cleanTooltipText = textLines.join(' | ').replace(/<[^>]+>/g, '').replace(/"/g, "'");

    return {
        percentage,
        heldHostages,
        ownCaptives,
        sarcophagesHydreGorgone,
        sanctuairesHydre,
        ancragesGorgone,
        oppSanctuairesHydre,
        oppAncragesGorgone,
        locustesGorgone,
        oppLocustesGorgone,
        nymphesGorgones, // rétrocompatibilité
        globalAsphyxiaPct,
        surfaceDiff,
        paralyzedOppNymphs,
        totalOppEscapeCases,
        cutOppEscapeCases,
        oppConfinementDetails,
        lassoActive,
        safeEscapesCount,
        isHermetic,
        tooltipHtml: fullHtml,
        bodyHtml: bodyHtml,
        tooltipText: cleanTooltipText
    };
}

/**
 * Calcule les Atouts Protée et l'Indice de Métamorphose (0% à 100%) d'un camp : LE PROTÉOMÈTRE.
 * Analyse les permutations sommitales potentielles (↔), le swing de souveraineté des piles,
 * les otages libérables ou menacés, et la domination de métamorphose sur l'arène.
 * (Dominique Forlot)
 */
function computeProteusAssets(board, playerColor, capturedPieces, ndtm) {
    if (!board) return { percentage: 0, tooltipText: '', tooltipHtml: '', bodyHtml: '', transmutations: [] };

    const oppColor = (playerColor === 'White') ? 'Black' : 'White';
    const goal = ndtm || 5;

    // Décompte des pièces vivantes
    const aliveCounts = {
        'White': { 'C': 0, 'A': 0, 'B': 0 },
        'Black': { 'C': 0, 'A': 0, 'B': 0 }
    };
    const playerSurfaces = [];
    const oppSurfaces = [];
    const stacks = [];

    for (let r = 0; r < board.length; r++) {
        for (let c = 0; c < board[r].length; c++) {
            const cell = board[r][c];
            if (!cell || cell === '0000' || cell === '000000') continue;
            const dec = decodePiece(cell);
            if (!dec || dec.type === '-' || dec.type === 'O') continue;

            const alg = (typeof coordToAlg === 'function') ? coordToAlg(r, c) : (r + ',' + c);
            const topT = (dec.type === 'K') ? 'A' : dec.type;

            if (dec.color === playerColor) {
                playerSurfaces.push({ r, c, type: topT, coord: alg, h: dec.stack ? dec.stack.length : 1 });
            } else if (dec.color === oppColor) {
                oppSurfaces.push({ r, c, type: topT, coord: alg, h: dec.stack ? dec.stack.length : 1 });
            }

            if (dec.stack) {
                dec.stack.forEach(layer => {
                    const lt = (layer.type === 'K') ? 'A' : layer.type;
                    if (layer.color && aliveCounts[layer.color] && aliveCounts[layer.color][lt] !== undefined) {
                        aliveCounts[layer.color][lt]++;
                    }
                });
                if (dec.stack.length === 3) {
                    stacks.push({ r, c, coord: alg, dec });
                }
            }
        }
    }

    const isPieceVital = (pColor, pType) => {
        const t = (pType === 'K') ? 'A' : pType;
        const lost = (capturedPieces && capturedPieces[pColor]) ? (capturedPieces[pColor][t] || 0) : (goal - aliveCounts[pColor][t]);
        const missing = goal - lost;
        return (missing <= 1) || (aliveCounts[pColor][t] <= 1);
    };

    let score = 0;
    const transmutations = [];
    const vulnerabilities = [];

    stacks.forEach(s => {
        const summit = s.dec.stack[0];
        const summitType = (summit.type === 'K') ? 'A' : summit.type;
        const h = s.dec.stack.length;
        const isMixed = s.dec.stack.some(l => l.color !== summit.color);

        if (!isMixed) return;

        // A. La pile appartient à l'adversaire
        if (summit.color === oppColor) {
            const myClones = playerSurfaces.filter(p => p.type === summitType && p.h !== 2);
            if (myClones.length > 0) {
                let minD = 99;
                let closestClone = null;
                myClones.forEach(cl => {
                    const d = (typeof getHexDistance === 'function') ? getHexDistance(cl.r, cl.c, s.r, s.c) : 99;
                    if (d < minD) {
                        minD = d;
                        closestClone = cl;
                    }
                });

                let alliedHostagesFreed = 0;
                let alliedVitalFreed = false;
                s.dec.stack.slice(1).forEach(l => {
                    if (l.color === playerColor) {
                        alliedHostagesFreed++;
                        if (isPieceVital(playerColor, l.type)) alliedVitalFreed = true;
                    }
                });

                let swingValue = alliedHostagesFreed * 12 + (alliedVitalFreed ? 25 : 0) + 10;

                let proximityBonus = 0;
                if (minD <= 1) proximityBonus = 22;
                else if (minD <= 2) proximityBonus = 14;
                else if (minD <= 3) proximityBonus = 6;
                else if (minD <= 4) proximityBonus = 2;

                const transItem = {
                    pileCoord: s.coord,
                    summitType: summitType,
                    summitColor: oppColor,
                    cloneCoord: closestClone ? closestClone.coord : '',
                    minDist: minD,
                    alliedHostagesFreed,
                    alliedVitalFreed,
                    swingValue: swingValue + proximityBonus,
                    isArmed: (minD <= 2),
                    formula: s.dec.stackNotation || ''
                };
                transmutations.push(transItem);
                score += transItem.swingValue;
            }
        }
        // B. La pile nous appartient
        else if (summit.color === playerColor) {
            const oppClones = oppSurfaces.filter(p => p.type === summitType && p.h !== 2);
            if (oppClones.length > 0) {
                let minD = 99;
                let closestOppClone = null;
                oppClones.forEach(cl => {
                    const d = (typeof getHexDistance === 'function') ? getHexDistance(cl.r, cl.c, s.r, s.c) : 99;
                    if (d < minD) {
                        minD = d;
                        closestOppClone = cl;
                    }
                });

                let oppHostagesFreed = 0;
                let oppVitalFreed = false;
                s.dec.stack.slice(1).forEach(l => {
                    if (l.color === oppColor) {
                        oppHostagesFreed++;
                        if (isPieceVital(oppColor, l.type)) oppVitalFreed = true;
                    }
                });

                let dangerValue = oppHostagesFreed * 10 + (oppVitalFreed ? 22 : 0) + 8;
                let proximityMalus = 0;
                if (minD <= 1) proximityMalus = 20;
                else if (minD <= 2) proximityMalus = 12;
                else if (minD <= 3) proximityMalus = 5;

                const vulnItem = {
                    pileCoord: s.coord,
                    summitType: summitType,
                    summitColor: playerColor,
                    oppCloneCoord: closestOppClone ? closestOppClone.coord : '',
                    minDist: minD,
                    oppHostagesFreed,
                    oppVitalFreed,
                    dangerValue: dangerValue + proximityMalus,
                    isThreatened: (minD <= 2),
                    formula: s.dec.stackNotation || ''
                };
                vulnerabilities.push(vulnItem);
                score -= Math.round(vulnItem.dangerValue * 0.7);
            }
        }
    });

    ['C', 'A', 'B'].forEach(t => {
        const myClonesCount = playerSurfaces.filter(p => p.type === t && p.h !== 2).length;
        const oppClonesCount = oppSurfaces.filter(p => p.type === t && p.h !== 2).length;
        if (myClonesCount > oppClonesCount && stacks.length > 0) score += (myClonesCount - oppClonesCount) * 2;
    });

    const percentage = Math.min(100, Math.max(0, Math.round((score / 120) * 100)));
    const typeNames = { 'C': 'Cône ▲', 'A': 'Cube ■', 'B': 'Sphère ●' };
    const campQualif = (playerColor === 'White') ? 'blanche' : 'noire';

    let bodyHtml = '';
    if (transmutations.length > 0) {
        bodyHtml += '<div class="proteus-tooltip-section" style="border-left: 3px solid #00e5ff; padding-left: 8px; margin-bottom: 8px;">' +
            '<div class="proteus-tooltip-section-title" style="color: #00e5ff; font-weight: bold;">🌀 Menace(s) de Transmutation active(s) (' + transmutations.length + ') :</div>' +
            '<ul class="proteus-list" style="margin: 0; padding-left: 14px; list-style-type: square; color: #cbd5e1;">';
        transmutations.forEach(t => {
            const armedBadge = t.isArmed
                ? '<span style="background: #00e5ff; color: #000; font-weight: bold; border-radius: 3px; padding: 1px 5px; font-size: 0.68rem;">⚡ ÉCHANGE IMMINENT (≤ 2 pas)</span>'
                : `<span style="color: #67e8f9; font-size: 0.68rem;">🧲 Rapprochement (${t.minDist} pas)</span>`;
            const vitalText = t.alliedVitalFreed ? ' • <strong style="color: #fde047;">Délivrance d\'organe vital !</strong>' : '';
            const cloneDesc = getPieceDescriptor(t.summitType, playerColor, true);
            bodyHtml += `<li>Pile <code>${t.pileCoord}</code> (<strong>${formatFormula(t.formula)}</strong>) ciblée par clone <code>${t.cloneCoord}</code> (${cloneDesc})<br>${armedBadge}${vitalText}</li>`;
        });
        bodyHtml += '</ul></div>';
    }

    if (vulnerabilities.length > 0) {
        bodyHtml += '<div class="proteus-tooltip-section" style="border-left: 3px solid #f97316; padding-left: 8px; margin-bottom: 8px;">' +
            '<div class="proteus-tooltip-section-title" style="color: #fb923c; font-weight: bold;">⚠️ Vulnérabilité(s) de nos piles (' + vulnerabilities.length + ') :</div>' +
            '<ul class="proteus-list" style="margin: 0; padding-left: 14px; list-style-type: square; color: #cbd5e1;">';
        vulnerabilities.forEach(v => {
            const threatBadge = v.isThreatened
                ? '<span style="background: #f97316; color: #000; font-weight: bold; border-radius: 3px; padding: 1px 5px; font-size: 0.68rem;">⚠️ MENACE IMMINENTE</span>'
                : `<span style="color: #fdba74; font-size: 0.68rem;">Clone adverse à ${v.minDist} pas</span>`;
            const oppCloneDesc = getPieceDescriptor(v.summitType, oppColor, true);
            bodyHtml += `<li>Notre pile <code>${v.pileCoord}</code> (<strong>${formatFormula(v.formula)}</strong>) approchée par <code>${v.oppCloneCoord}</code> (${oppCloneDesc})<br>${threatBadge}</li>`;
        });
        bodyHtml += '</ul></div>';
    }

    if (transmutations.length === 0 && vulnerabilities.length === 0) {
        bodyHtml += '<div style="font-size: 0.72rem; color: #94a3b8; font-style: italic;">Aucune pile mixte sous tension de métamorphose immédiate.</div>';
    }

    const fullHtml = '<div class="proteus-tooltip-header" style="display: flex; align-items: center; gap: 7px; font-size: 0.85rem; color: #fff; padding-bottom: 6px; margin-bottom: 6px; border-bottom: 1px solid rgba(0, 229, 255, 0.25);">' +
        '<span style="font-size: 1.1rem;">🌀</span>' +
        '<strong>Indice Protée ' + campQualif + ' : <span style="color: #00e5ff; font-weight: 800;">' + percentage + '%</span></strong>' +
        '</div><div class="proteus-tooltip-body">' + bodyHtml + '</div>';

    let textLines = ['Indice Protée ' + campQualif + ' : ' + percentage + '%'];
    if (transmutations.length > 0) {
        textLines.push('Transmutations offensives : ' + transmutations.map(t => t.pileCoord + ' (d=' + t.minDist + ')').join(', '));
    }
    if (vulnerabilities.length > 0) {
        textLines.push('Piles vulnérables : ' + vulnerabilities.map(v => v.pileCoord + ' (d=' + v.minDist + ')').join(', '));
    }

    const cleanTooltipText = textLines.join(' | ').replace(/<[^>]+>/g, '').replace(/"/g, "'");

    return {
        percentage,
        transmutations,
        vulnerabilities,
        tooltipHtml: fullHtml,
        bodyHtml: bodyHtml,
        tooltipText: cleanTooltipText
    };
}

/**
 * AUTOPSIE FEN TERMINALE POST-MORTEM (Dominique Forlot)
 * Analyse didactique exhaustive de la position finale d'une partie :
 * - A. Gotcha (Décimation matérielle ou Mat échiquéen avec autopsie des 3 défenses)
 * - B. Pétrification (Asphyxie sous le Regard de Méduse, décompte des otages, auto-échec banni)
 * - C. Nulle (Triple répétition / Ko, Accord mutuel, Règle des 24 échanges)
 */
function analyzeTerminalFen(board, activeTurn, capturedPieces, ndtm, options = {}) {
    if (!board) return null;

    const goal = ndtm || (typeof window !== 'undefined' ? window.ndtm : 5);
    const caps = capturedPieces || (typeof window !== 'undefined' ? window.capturedPieces : {}) || { White: {}, Black: {} };
    const typeNames = { 'C': 'Cône ▲', 'A': 'Cube ■', 'K': 'Cube ■', 'B': 'Boule ●' };
    const colorNamesFr = { 'White': 'Blancs', 'Black': 'Noirs' };
    const colorNamesAdj = { 'White': 'blanc', 'Black': 'noir' };

    let category = 'UNKNOWN';
    let winner = options.winner || null;
    let loser = options.loser || null;

    // A. Décimation directe (Quota atteint)
    const players = ['White', 'Black'];
    let decimationType = null;
    let decimationLoser = null;
    for (const p of players) {
        const c = caps[p] || {};
        if ((c['C'] || 0) >= goal) { decimationType = 'C'; decimationLoser = p; break; }
        if (((c['A'] || 0) >= goal) || ((c['K'] || 0) >= goal)) { decimationType = 'A'; decimationLoser = p; break; }
        if ((c['B'] || 0) >= goal) { decimationType = 'B'; decimationLoser = p; break; }
    }

    if (decimationLoser) {
        category = 'GOTCHA_DECIMATION';
        loser = decimationLoser;
        winner = (loser === 'White') ? 'Black' : 'White';
    } else if (options.isRepetition) {
        category = 'DRAW_REPETITION';
    } else if (options.isMutualDraw) {
        category = 'DRAW_MUTUAL';
    } else if (options.isResign) {
        category = 'RESIGN';
        loser = options.loser || activeTurn;
        winner = (loser === 'White') ? 'Black' : 'White';
    } else {
        const candidateTurn = loser || activeTurn || 'White';
        const inCheck = isPlayerInCheck(board, candidateTurn, caps, goal);
        const legalMoves = getLegalMoves(candidateTurn, board, caps, goal);

        if (options.isParalysis) {
            category = 'PETRIFICATION';
            loser = candidateTurn;
            winner = (loser === 'White') ? 'Black' : 'White';
        } else if (options.isMate) {
            category = 'GOTCHA_MATE';
            loser = candidateTurn;
            winner = (loser === 'White') ? 'Black' : 'White';
        } else if (legalMoves.length === 0) {
            if (inCheck) {
                category = 'GOTCHA_MATE';
                loser = candidateTurn;
                winner = (loser === 'White') ? 'Black' : 'White';



            } else {
                category = 'PETRIFICATION';
                loser = candidateTurn;
                winner = (loser === 'White') ? 'Black' : 'White';
            }
        } else if (options.result === 'Draw' || options.result === '1/2-1/2') {
            category = 'DRAW_MUTUAL';
        }
    }

    const winnerFr = winner ? (colorNamesFr[winner] || winner) : '';
    const loserFr = loser ? (colorNamesFr[loser] || loser) : '';

    const pieceList = getPieceList(board);
    const aliveCounts = {
        'White': { 'C': 0, 'A': 0, 'B': 0 },
        'Black': { 'C': 0, 'A': 0, 'B': 0 }
    };
    pieceList.forEach(p => {
        if (p.info.stack) {
            p.info.stack.forEach(layer => {
                if (layer.color && aliveCounts[layer.color]) {
                    const t = (layer.type === 'K') ? 'A' : layer.type;
                    if (aliveCounts[layer.color][t] !== undefined) aliveCounts[layer.color][t]++;
                }
            });
        }
    });

    const isVital = (pColor, pType) => {
        const t = (pType === 'K') ? 'A' : pType;
        const lost = (caps[pColor] && caps[pColor][t]) ? caps[pColor][t] : (goal - aliveCounts[pColor][t]);
        const missing = goal - lost;
        return (missing <= 1) || (aliveCounts[pColor][t] <= 1);
    };

    let title = '';
    let badge = '';
    let html = '';
    let textSummary = '';

    if (category === 'GOTCHA_DECIMATION') {
        const tName = getPieceDescriptor(decimationType, loser, true);
        const tPlain = getPieceDescriptor(decimationType, loser, false);
        title = '🎯 GOTCHA PAR DÉCIMATION !';
        badge = 'Le ' + tPlain + ' est tombé !';
        textSummary = 'Victoire des ' + winnerFr + ' : Quota NDTM (' + goal + ') atteint sur les ' + tPlain + '. Extinction totale de la famille pour les ' + loserFr + '.';

        html = '<div class="autopsy-container">' +
            '<div class="autopsy-badge badge-gotcha">🎯 GOTCHA PAR DÉCIMATION</div>' +
            '<div class="autopsy-headline">Victoire des ' + winnerFr + ' — Quota NDTM (' + goal + ') atteint !</div>' +
            '<div class="autopsy-card">' +
            '<div class="autopsy-point">' +
            '<span class="autopsy-icon">☠️</span>' +
            '<div class="autopsy-text">' +
            '<strong>Extinction d\'Espèce :</strong> Toutes les pièces de type <strong>' + tName + '</strong> du camp ' + loserFr + ' (' + goal + '/' + goal + ') ont été fauchées.' +
            '</div>' +
            '</div>' +
            '<div class="autopsy-point">' +
            '<span class="autopsy-icon">📐</span>' +
            '<div class="autopsy-text">' +
            '<strong>Conséquence ontologique :</strong> Privé de cette troisième forme fondamentale, le camp ' + loserFr + ' ne pourra plus jamais former le moindre métamorphe complet (Imago ou Locuste). Le destin de la cité est scellé !' +
            '</div>' +
            '</div>' +
            '</div>' +
            '</div>';
    } else if (category === 'GOTCHA_MATE') {
        title = '🎯 GOTCHA PAR MAT ÉCHIQUÉEN !';
        textSummary = 'Victoire des ' + winnerFr + ' : Mat royal imparable. Les ' + loserFr + ' sont sous échec sans aucune parade légale.';

        const toAlg = (r, c) => {
            if (typeof coordToAlg === 'function') return coordToAlg(r, c);
            if (typeof window !== 'undefined' && typeof window.coordToAlg === 'function') return window.coordToAlg(r, c);
            const colLetters = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'];
            return (colLetters[c] || c) + (9 - r);
        };

        const loserPieces = pieceList.filter(p => p.info.stack && p.info.stack.some(l => l.color === loser));
        const threatenedRoyals = [];
        const attackerPieces = [];

        loserPieces.forEach(p => {
            const royalLayer = p.info.stack.find(l => l.color === loser && isVital(l.color, l.type));
            if (royalLayer) {
                const isUnderThreat = isPieceUnderThreatQuick(p.r, p.c, loser, board, caps, goal);
                if (isUnderThreat) {
                    const alg = toAlg(p.r, p.c);
                    threatenedRoyals.push({
                        cell: alg,
                        r: p.r,
                        c: p.c,
                        type: royalLayer.type,
                        isSurface: (p.info.color === loser),
                        stack: p.info.stack
                    });

                    pieceList.filter(att => att.info.color === winner).forEach(att => {
                        if (canPieceReach(att.r, att.c, p.r, p.c, board)) {
                            const attAlg = toAlg(att.r, att.c);
                            if (!attackerPieces.some(a => a.cell === attAlg)) {
                                attackerPieces.push({
                                    cell: attAlg,
                                    r: att.r,
                                    c: att.c,
                                    type: att.info.type,
                                    stack: att.info.stack
                                });
                            }
                        }
                    });
                }
            }
        });

        const royalTargetsHtml = threatenedRoyals.length > 0
            ? threatenedRoyals.map(tr => '<li><strong>' + getPieceDescriptor(tr.type, loser, true) + '</strong> en <code>' + tr.cell + '</code> ' + (tr.isSurface ? '(en surface)' : '(au sous-sol)') + '</li>').join('')
            : '<li>Pièce royale des ' + loserFr + ' sous menace directe</li>';

        const attackersHtml = attackerPieces.length > 0
            ? attackerPieces.map(ap => '<li><strong>' + getPieceDescriptor(ap.type, winner, true) + '</strong> en <code>' + ap.cell + '</code></li>').join('')
            : '<li>Assaillant adverse à portée de saut immédiat</li>';

        // 1. Analyse Dynamique de la Fuite (Évasion révoquée)
        let flightHtml = '';
        const hostagesThreateningFlight = [];
        const externalThreateningFlight = [];
        let allTrappedInSousSol = true;

        threatenedRoyals.forEach(tr => {
            if (tr.isSurface) {
                allTrappedInSousSol = false;
                const rawMoves = getUnifiedMoves(tr.r, tr.c, loser, board);
                rawMoves.forEach(m => {
                    const moveObj = { startR: tr.r, startC: tr.c, endR: m[0], endC: m[1], isUnstack: !!m[2] };
                    const simB = getVirtualBoardAfterMove(board, moveObj);
                    const simPieces = getPieceList(simB);
                    const simRoyals = [];
                    simPieces.forEach(sp => {
                        if (sp.info.stack) {
                            sp.info.stack.forEach(ly => {
                                if (ly.color === loser && isVital(loser, ly.type)) {
                                    simRoyals.push({ r: sp.r, c: sp.c, type: ly.type });
                                }
                            });
                        }
                    });

                    simPieces.filter(sp => sp.info.color === winner).forEach(wPiece => {
                        const wAlg = toAlg(wPiece.r, wPiece.c);
                        simRoyals.forEach(sr => {
                            if (canPieceReach(wPiece.r, wPiece.c, sr.r, sr.c, simB)) {
                                if (wPiece.r === tr.r && wPiece.c === tr.c) {
                                    if (!hostagesThreateningFlight.some(h => h.cell === wAlg)) {
                                        hostagesThreateningFlight.push({ cell: wAlg, type: wPiece.info.type });
                                    }



                                } else {
                                    if (!externalThreateningFlight.some(e => e.cell === wAlg)) {
                                        externalThreateningFlight.push({ cell: wAlg, type: wPiece.info.type });
                                    }
                                }
                            }
                        });
                    });
                });
            }
        });

        if (allTrappedInSousSol && threatenedRoyals.length > 0) {
            flightHtml = 'La pièce vitale ciblée est séquestrée au sous-sol : captive sous un geôlier adverse, elle est strictement privée de tout mouvement.';
        } else {
            let threatsDesc = [];
            if (hostagesThreateningFlight.length > 0) {
                const hDesc = hostagesThreateningFlight.map(h => "de l'otage " + getPieceDescriptor(h.type, winner, true) + ' en <code>' + h.cell + '</code>').join(', ');
                threatsDesc.push(hDesc);
            }
            if (externalThreateningFlight.length > 0) {
                const eDesc = externalThreateningFlight.map(e => getPieceDescriptor(e.type, winner, true) + ' en <code>' + e.cell + '</code>').join(', ');
                threatsDesc.push(eDesc);
            }

            if (threatsDesc.length > 0) {
                flightHtml = "Toutes les cases d'évasion sont sous le feu (" + threatsDesc.join(' et ') + ") ou saturées.";
            } else {
                flightHtml = "Toutes les cases d'évasion sont sous le feu adverse ou saturées.";
            }
        }

        // 2. Analyse Dynamique de la Riposte (Contre-prise révoquée)
        let counterTakeHtml = '';
        const counterTakeDetails = [];

        attackerPieces.forEach(att => {
            const attName = getPieceDescriptor(att.type, winner, true) + ' en <code>' + att.cell + '</code>';

            // Vérifier si l'assaillant abrite un otage royal du camp défenseur (Sanctuaire)
            const hostageUnderAtt = att.stack && att.stack.slice(1).find(l => l.color === loser && isVital(loser, l.type));
            if (hostageUnderAtt) {
                counterTakeDetails.push("L'assaillant " + attName + " est protégé par le <strong>Sanctuaire de l'Otage Royal</strong> (" + getPieceDescriptor(hostageUnderAtt.type, loser, true) + " au sous-sol : sa capture entraînerait son auto-destruction).");
                return;
            }

            // Vérifier si une unité amie peut atteindre l'assaillant
            const defenderPieces = pieceList.filter(pl => pl.info.color === loser);
            const candidates = [];
            defenderPieces.forEach(dp => {
                const dpAlg = toAlg(dp.r, dp.c);
                const rawMoves = getUnifiedMoves(dp.r, dp.c, loser, board);
                rawMoves.forEach(m => {
                    if (m[0] === att.r && m[1] === att.c) {
                        candidates.push({ dp, m, dpAlg });
                    }
                });
            });

            if (candidates.length === 0) {
                counterTakeDetails.push("L'assaillant " + attName + " est hors d'atteinte de toute unité amie.");



            } else {
                let suicideByHostage = null;
                candidates.forEach(cand => {
                    const moveObj = { startR: cand.dp.r, startC: cand.dp.c, endR: att.r, endC: att.c, isUnstack: !!cand.m[2] };
                    const simB = getVirtualBoardAfterMove(board, moveObj);
                    const simPieces = getPieceList(simB);
                    const simRoyals = [];
                    simPieces.forEach(sp => {
                        if (sp.info.stack) {
                            sp.info.stack.forEach(ly => {
                                if (ly.color === loser && isVital(loser, ly.type)) {
                                    simRoyals.push({ r: sp.r, c: sp.c, type: ly.type });
                                }
                            });
                        }
                    });

                    simPieces.filter(sp => sp.info.color === winner).forEach(wPiece => {
                        if (wPiece.r === cand.dp.r && wPiece.c === cand.dp.c) {
                            simRoyals.forEach(sr => {
                                if (canPieceReach(wPiece.r, wPiece.c, sr.r, sr.c, simB)) {
                                    suicideByHostage = { cell: cand.dpAlg, type: wPiece.info.type };
                                }
                            });
                        }
                    });
                });

                if (suicideByHostage) {
                    counterTakeDetails.push("La riposte contre l'assaillant " + attName + " est suicidaire : elle libérerait l'otage " + getPieceDescriptor(suicideByHostage.type, winner, true) + ' en <code>' + suicideByHostage.cell + '</code> qui foudroierait instantanément votre pièce (Art. 7.2 du Marbre).');



                } else {
                    counterTakeDetails.push("Toute tentative de capture de l'assaillant " + attName + " démasquerait un auto-échec suicidaire direct.");
                }
            }
        });

        if (counterTakeDetails.length > 0) {
            counterTakeHtml = counterTakeDetails.join(' ');
        } else {
            counterTakeHtml = "L'assaillant est hors d'atteinte ou protégé par le sanctuaire de l'otage.";
        }

        const sub = (typeof getGotchaSubtitle === 'function') ? getGotchaSubtitle(board, loser, caps, goal) : "Chute inévitable !";
        badge = sub;

        html = '<div class="autopsy-container">' +
            '<div class="autopsy-badge badge-gotcha">🎯 GOTCHA PAR MAT ÉCHIQUÉEN</div>' +
            '<div class="autopsy-headline">Victoire des ' + winnerFr + ' — ' + sub + '</div>' +
            '<div class="autopsy-card">' +
            '<div class="autopsy-point">' +
            '<span class="autopsy-icon">👑</span>' +
            '<div class="autopsy-text">' +
            '<strong>Cible(s) Royale(s) en Nasse :</strong>' +
            '<ul class="autopsy-list">' + royalTargetsHtml + '</ul>' +
            '</div>' +
            '</div>' +
            '<div class="autopsy-point">' +
            '<span class="autopsy-icon">⚔️</span>' +
            '<div class="autopsy-text">' +
            '<strong>Menace d\'Estocade :</strong>' +
            '<ul class="autopsy-list">' + attackersHtml + '</ul>' +
            '</div>' +
            '</div>' +
            '<div class="autopsy-point">' +
            '<span class="autopsy-icon">🛡️</span>' +
            '<div class="autopsy-text">' +
            '<strong>Autopsie des Défenses Réfutées :</strong>' +
            '<div class="autopsy-subpoint">🚫 <em>Fuite impossible :</em> ' + flightHtml + '</div>' +
            '<div class="autopsy-subpoint">🚫 <em>Contre-prise exclue :</em> ' + counterTakeHtml + '</div>' +
            '</div>' +
            '</div>' +
            '</div>' +
            '</div>';
    } else if (category === 'PETRIFICATION') {
        title = '⛓️ VICTOIRE PAR PÉTRIFICATION §';
        badge = 'Le Regard de Méduse (Art. 8.1)';
        textSummary = 'Victoire des ' + winnerFr + ' par Pétrification : Les ' + loserFr + ' sont asphyxiés sans le moindre coup légal, mais sans échec royal direct.';

        const hostages = [];
        const sarcophages = [];
        const sanctuaires = [];
        const ancrages = [];
        const freeSurfaces = [];

        pieceList.forEach(p => {
            const alg = (typeof coordToAlg === 'function') ? coordToAlg(p.r, p.c) : (p.r + ',' + p.c);
            if (p.info.color === loser) {
                freeSurfaces.push({ cell: alg, type: p.info.type });
            }
            if (p.info.stack && p.info.stack.length >= 2) {
                const tax = classifyStackTaxonomy(p.info.stack, isVital, winner);
                if (tax && tax.sarcophage) {
                    sarcophages.push({ cell: alg, formula: tax.formula, family: tax.stackFamily });
                }
                if (tax && tax.hydraSanctuary) {
                    sanctuaires.push({ cell: alg, formula: tax.formula, family: tax.stackFamily });
                }
                if (tax && tax.gorgonAnchor) {
                    ancrages.push({ cell: alg, formula: tax.formula, family: tax.stackFamily });
                }
                const underLayers = p.info.stack.slice(1).filter(l => l.color === loser);
                if (underLayers.length > 0) {
                    underLayers.forEach(ul => hostages.push({ cell: alg, type: ul.type }));
                }
            }
        });

        let entravesHtml = '';
        if (sarcophages.length > 0) {
            entravesHtml += '<li><strong>Sarcophage(s) Hydre-Gorgone [X°y°]</strong> en ' + sarcophages.map(s => '<code>' + s.cell + '</code> (' + formatFormula(s.formula) + ')').join(', ') + ' : dissuasion réciproque absolue, capture adverse bannie (Art. 7.3) et dépilement paralysé.</li>';
        }
        if (sanctuaires.length > 0) {
            entravesHtml += '<li><strong>Sanctuaire(s) Hydre Xy°</strong> en ' + sanctuaires.map(s => '<code>' + s.cell + '</code> (' + formatFormula(s.formula) + ')').join(', ') + ' : avant-poste imprenable assurant l\'immunité de la pile grâce à l\'otage royal adverse (Art. 7.3).</li>';
        }
        if (ancrages.length > 0) {
            entravesHtml += '<li><strong>Ancrage(s) Gorgone {X°y}</strong> en ' + ancrages.map(a => '<code>' + a.cell + '</code> (' + formatFormula(a.formula) + ')').join(', ') + ' : souverain en sentinelle entravé au dépilement pour maintenir la pièce captive.</li>';
        }
        if (hostages.length > 0) {
            entravesHtml += '<li><strong>' + hostages.length + ' pièce(s) amie(s)</strong> séquestrée(s) au sous-sol sous des geôliers ennemis (' + hostages.map(h => '<code>' + h.cell + '</code>').join(', ') + ').</li>';
        }
        if (freeSurfaces.length > 0) {
            entravesHtml += '<li><strong>' + freeSurfaces.length + ' unité(s) libre(s) en surface</strong> (' + freeSurfaces.map(f => getPieceDescriptor(f.type, loser, true) + ' en <code>' + f.cell + '</code>').join(', ') + ') : tout déplacement mènerait à un <em>auto-échec royal suicidaire</em> banni par l\'Art. 7.2 du Marbre !</li>';
        } else {
            entravesHtml += '<li>Aucune pièce amie n\'occupe la surface du plateau : toutes vos unités sont captives sous scellés !</li>';
        }

        html = '<div class="autopsy-container">' +
            '<div class="autopsy-badge badge-petrification">⛓️ VICTOIRE PAR PÉTRIFICATION §</div>' +
            '<div class="autopsy-headline">Victoire des ' + winnerFr + ' — Asphyxie complète des ' + loserFr + '</div>' +
            '<div class="autopsy-card">' +
            '<div class="autopsy-point">' +
            '<span class="autopsy-icon">👁️</span>' +
            '<div class="autopsy-text">' +
            '<strong>Le Regard de Méduse (Art. 8.1 du Marbre) :</strong>' +
            ' Aucun échec royal direct n\'est porté, mais le camp ' + loserFr + ' est privé du moindre coup candidat légal.' +
            '</div>' +
            '</div>' +
            '<div class="autopsy-point">' +
            '<span class="autopsy-icon">🔒</span>' +
            '<div class="autopsy-text">' +
            '<strong>Autopsie des Entraves :</strong>' +
            '<ul class="autopsy-list">' + entravesHtml + '</ul>' +
            '</div>' +
            '</div>' +
            '<div class="autopsy-point">' +
            '<span class="autopsy-icon">⚖️</span>' +
            '<div class="autopsy-text">' +
            '<strong>Verdict :</strong> L\'armée n\'est pas anéantie par le sang, mais figée dans le marbre. L\'incapacité d\'agir cède la victoire au stratège qui a fermé l\'arène !' +
            '</div>' +
            '</div>' +
            '</div>' +
            '</div>';
    } else if (category === 'DRAW_REPETITION') {
        title = '🤝 PARTIE NULLE — TRIPLE RÉPÉTITION';
        badge = 'La Paix du Ko (Art. 8.2)';
        textSummary = 'Partie déclarée nulle par triple répétition de position (Ko géométrique).';

        html = '<div class="autopsy-container">' +
            '<div class="autopsy-badge badge-draw">🤝 PARTIE NULLE — TRIPLE RÉPÉTITION</div>' +
            '<div class="autopsy-headline">La Paix du Ko (Art. 8.2 du Marbre)</div>' +
            '<div class="autopsy-card">' +
            '<div class="autopsy-point">' +
            '<span class="autopsy-icon">🔁</span>' +
            '<div class="autopsy-text">' +
            '<strong>Cycle infini rompu :</strong> La même position géométrique, le même trait et les mêmes droits d\'empilement se sont reproduits à trois reprises consécutives.' +
            '</div>' +
            '</div>' +
            '<div class="autopsy-point">' +
            '<span class="autopsy-icon">⚖️</span>' +
            '<div class="autopsy-text">' +
            '<strong>Sagesse du Marbre :</strong> Pour bannir les boucles éternelles et honorer la parité, les deux camps partagent les lauriers de l\'arène.' +
            '</div>' +
            '</div>' +
            '</div>' +
            '</div>';
    } else if (category === 'DRAW_MUTUAL') {
        title = '🤝 PARTIE NULLE PAR ACCORD MUTUEL';
        badge = 'Pacte des Stratèges';
        textSummary = 'Partie déclarée nulle d\'un commun accord entre les deux joueurs.';

        html = '<div class="autopsy-container">' +
            '<div class="autopsy-badge badge-draw">🤝 PARTIE NULLE CONCLUE</div>' +
            '<div class="autopsy-headline">Pacte d\'Armistice des Stratèges</div>' +
            '<div class="autopsy-card">' +
            '<div class="autopsy-point">' +
            '<span class="autopsy-icon">📜</span>' +
            '<div class="autopsy-text">' +
            '<strong>Accord consensuel :</strong> Les deux joueurs ont convenu que les ressources d\'attaque et de défense s\'équilibraient parfaitement.' +
            '</div>' +
            '</div>' +
            '</div>' +
            '</div>';
    } else if (category === 'RESIGN') {
        title = '🏳️ VICTOIRE PAR ABANDON';
        badge = 'Dépôt des Armes';
        textSummary = 'Abandon des ' + loserFr + '. Victoire des ' + winnerFr + '.';

        html = '<div class="autopsy-container">' +
            '<div class="autopsy-badge badge-gotcha">🏳️ VICTOIRE PAR ABANDON</div>' +
            '<div class="autopsy-headline">Victoire des ' + winnerFr + ' (' + loserFr + ' ont cédé)</div>' +
            '<div class="autopsy-card">' +
            '<div class="autopsy-point">' +
            '<span class="autopsy-icon">⚔️</span>' +
            '<div class="autopsy-text">' +
            '<strong>Dépôt des Armes :</strong> Les ' + loserFr + ' ont reconnu la supériorité positionnelle de leur adversaire et ont abrégé le combat avec dignité.' +
            '</div>' +
            '</div>' +
            '</div>' +
            '</div>';
    }

    if (category === 'DRAW_MUTUAL' || category === 'DRAW_REPETITION') {
        const theoDraw = (typeof detectTheoreticalDraw === 'function') ? detectTheoreticalDraw(board, turn, caps, goal, pieceList) : null;
        if (theoDraw && category === 'DRAW_MUTUAL') {
            title = '🤝 NULLE THÉORIQUE CERTIFIÉE ' + theoDraw.code;
            badge = 'Tablebase ' + theoDraw.code + ' • ' + theoDraw.formula;
            textSummary = 'Partie déclarée nulle — Finale théorique ' + theoDraw.code + ' (' + theoDraw.formula + ').';
            html = '<div class="autopsy-container">' +
                '<div class="autopsy-badge badge-draw">🤝 NULLE THÉORIQUE ' + theoDraw.code + '</div>' +
                '<div class="autopsy-headline">' + theoDraw.title + '</div>' +
                '<div class="autopsy-card">' +
                '<div class="autopsy-point">' +
                '<span class="autopsy-icon">📐</span>' +
                '<div class="autopsy-text">' +
                '<strong>Signature Canonique Modulo 3 :</strong> <code>' + theoDraw.formula + '</code> (' + theoDraw.detailStr + ').' +
                '</div>' +
                '</div>' +
                '<div class="autopsy-point">' +
                '<span class="autopsy-icon">🛡️</span>' +
                '<div class="autopsy-text">' +
                '<strong>Théorème d\'Impossibilité :</strong> ' + theoDraw.explanation +
                '</div>' +
                '</div>' +
                '</div>' +
                '</div>';
        }
    }
    return { category, title, badge, winner, loser, winnerFr, loserFr, html, textSummary };
}


// ============================================================================
// BASE ANALYTIQUE DE FINALES NULLES THÉORIQUES (Tablebase TRIAGÔN)
// Architecture extensible permettant d'ajouter de nouvelles finales résolues
// ============================================================================
function isCellInAxialStar(r1, c1, r2, c2, board) {
    for (let dir = 0; dir < 6; dir++) {
        let cr = r1, cc = c1;
        for (let step = 1; step <= 2; step++) {
            const [nr, nc] = getNextHexCell(cr, cc, dir);
            if (!isValidHex(nr, nc, board)) break;
            if (nr === r2 && nc === c2) return true;
            cr = nr; cc = nc;
        }
    }
    return false;
}

// Tablebase des finales nulles (TRIAGÔN)
/* ARCHIVE : Finale [112 vs 111] réfutée par le double dépilement télescopique ≡
const OLD_HYDRA_TABLEBASE = [
    {
        id: 'TO_BE_REMOVED',
        code: '[112 vs 111]',
        name: 'Duo d\'Hydres contre Clone Isolé',
        match: function(board, turn, caps, goal, pieceList) {
            const rawList = pieceList || getPieceList(board);
            const list = (rawList || []).filter(p => p && p.info && p.info.height > 0 && p.info.type !== '-');
            // Exactement 3 cases occupées sur le plateau (2 Hydres de hauteur 3 + 1 pièce isolée de hauteur 1 = 7 pièces)
            if (!list || list.length !== 3) return null;

            const hydras = list.filter(p => p.info.height === 3 && p.info.stack && p.info.stack.length === 3);
            const singles = list.filter(p => p.info.height === 1);
            if (hydras.length !== 2 || singles.length !== 1) return null;

            const lone = singles[0];
            const loneColor = lone.info.color;
            if (loneColor !== 'White' && loneColor !== 'Black') return null;
            const hydraColor = (loneColor === 'White') ? 'Black' : 'White';

            // Vérifier que les 2 piles triples sont bien des Locustes Hydres du camp hydraColor (Sommet + Milieu alliés, Base adverse)
            for (const h of hydras) {
                const st = h.info.stack;
                if (st[0].color !== hydraColor || st[1].color !== hydraColor || st[2].color !== loneColor) {
                    return null;
                }
            }

            const norm = t => (t === 'K' ? 'A' : t);
            const Y = norm(lone.info.type); // Espèce de la pièce isolée (y°)
            if (!['C', 'B', 'A'].includes(Y)) return null;

            // Dans le cycle de recouvrement C | B | A | C :
            // X est l'espèce qui recouvre Y (X | Y), et Z est l'espèce que Y recouvre (Y | Z, donc Z x Y)
            const coverPred = { 'B': 'C', 'A': 'B', 'C': 'A' };
            const coverSucc = { 'B': 'A', 'A': 'C', 'C': 'B' };
            const X = coverPred[Y];
            const Z = coverSucc[Y];

            // Identifier H1 = X°Yz° (sommet X, milieu Y, base z) et H2 = YZ°x° (sommet Y, milieu Z, base x)
            let h1 = null, h2 = null;
            for (const h of hydras) {
                const sType = norm(h.info.stack[0].type);
                const mType = norm(h.info.stack[1].type);
                const bType = norm(h.info.stack[2].type);
                if (sType === X && mType === Y && bType === Z) h1 = h;
                else if (sType === Y && mType === Z && bType === X) h2 = h;
            }
            if (!h1 || !h2) return null;

            // Vérifier la vitalité des otages adverses (sinon les Hydres ne sont pas des sanctuaires immuns !)
            const loneCaps = (caps && caps[loneColor]) ? caps[loneColor] : null;
            const effectiveGoal = goal || DEFAULT_NDTM;
            if (loneCaps) {
                const lostX = (X === 'A') ? (loneCaps['A'] ?? loneCaps['K'] ?? 0) : (loneCaps[X] || 0);
                const lostY = (Y === 'A') ? (loneCaps['A'] ?? loneCaps['K'] ?? 0) : (loneCaps[Y] || 0);
                const lostZ = (Z === 'A') ? (loneCaps['A'] ?? loneCaps['K'] ?? 0) : (loneCaps[Z] || 0);
                if (lostX < effectiveGoal - 1 || lostY < effectiveGoal - 1 || lostZ < effectiveGoal - 1) {
                    return null;
                }
            }

            // Exception tactique à 1 pli : si c'est au tour du camp des Hydres ET que la pièce isolée y°
            // est DÉJÀ dans l'étoile axiale (portée 1 ou 2) de H1 = X°Yz°, alors [X°]Yz° | y°§ gagne en 1 coup !
            if (turn === hydraColor && isCellInAxialStar(h1.r, h1.c, lone.r, lone.c, board)) {
                return null;
            }

            const fmtSym = (t, col, vital) => {
                const ch = (col === 'White') ? t.toUpperCase() : t.toLowerCase();
                return vital ? (ch + '°') : ch;
            };
            const h1Formula = fmtSym(X, hydraColor, true) + fmtSym(Y, hydraColor, false) + fmtSym(Z, loneColor, true);
            const h2Formula = fmtSym(Y, hydraColor, false) + fmtSym(Z, hydraColor, true) + fmtSym(X, loneColor, true);
            const loneFormula = fmtSym(Y, loneColor, true);

            const h1Alg = (typeof coordToAlg === 'function') ? coordToAlg(h1.r, h1.c) : '';
            const h2Alg = (typeof coordToAlg === 'function') ? coordToAlg(h2.r, h2.c) : '';
            const loneAlg = (typeof coordToAlg === 'function') ? coordToAlg(lone.r, lone.c) : '';

            const distCode = (Y === 'A') ? '[211 vs 111]' : ((Y === 'B') ? '[121 vs 111]' : '[112 vs 111]');
            return {
                id: 'HYDRA_DUO_112_VS_111_' + hydraColor + '_' + Y,
                ruleId: 'HYDRA_DUO_112_VS_111',
                code: distCode,
                hydraColor,
                loneColor,
                title: 'Finale Théorique ' + distCode + ' — Duo d\'Hydres (' + h1Formula + ' + ' + h2Formula + ') contre ' + loneFormula,
                formula: h1Formula + ' + ' + h2Formula + ' vs ' + loneFormula,
                detailStr: h1Formula + '.' + h1Alg + ' + ' + h2Formula + '.' + h2Alg + ' contre ' + loneFormula + '.' + loneAlg,
                explanation: 'Dans l\'archétype modulo 3 (X°Yz° + YZ°x° contre y°), le seul prédateur capable de capturer ' + loneFormula + ' (' + fmtSym(Z, hydraColor, true) + ') est coffré au 2e étage de ' + h2Formula + ' sous le clone ' + fmtSym(Y, hydraColor, false) + ' (exposé au contre-échange ' + loneFormula + ' ↔ [' + fmtSym(Y, hydraColor, false) + ']). Même dans l\'angle le plus exigu du plateau (6 cases), le filet de pétrification ' + h1Formula + ' ne contrôle au maximum que 5 cases sur 6 : il manque mathématiquement 1 rayon ou 1 tempo aux deux Hydres pour forcer la victoire sans erreur adverse.'
            };
        }
    },
    {
*/
const THEORETICAL_DRAW_TABLEBASE = [
    {
        id: 'TRIAD_DUEL_111_VS_111',
        code: '[111 vs 111]',
        name: 'Duel de Triades [111 vs 111] (Imagos ou Gorgones)',
        match: function (board, turn, caps, goal, pieceList) {
            const rawList = pieceList || getPieceList(board);
            const list = (rawList || []).filter(p => p && p.info && p.info.height > 0 && p.info.type !== '-');
            // Exactement 2 piles de hauteur 3 sur le plateau (6 pièces vitales au total)
            if (!list || list.length !== 2) return null;
            if (list[0].info.height !== 3 || list[1].info.height !== 3) return null;
            if (!list[0].info.stack || !list[1].info.stack) return null;

            const norm = t => (t === 'K' ? 'A' : t);
            const counts = { White: { C: 0, A: 0, B: 0 }, Black: { C: 0, A: 0, B: 0 } };
            for (const p of list) {
                for (const l of p.info.stack) {
                    const lt = norm(l.type);
                    if (!counts[l.color] || counts[l.color][lt] === undefined) return null;
                    counts[l.color][lt]++;
                }
            }
            if (counts.White.C !== 1 || counts.White.A !== 1 || counts.White.B !== 1) return null;
            if (counts.Black.C !== 1 || counts.Black.A !== 1 || counts.Black.B !== 1) return null;

            const wStack = list.find(p => p.info.color === 'White');
            const bStack = list.find(p => p.info.color === 'Black');
            if (!wStack || !bStack) return null;

            // Si ce sont deux Imagos et que le camp au trait peut capturer l'Imago adverse dès ce coup (aligné <= 3 cases avec sommet prédateur), ce n'est pas nulle !
            const bothImagos = !!(wStack.info.isImago && bStack.info.isImago);
            if (bothImagos) {
                const att = (turn === 'White') ? wStack : bStack;
                const def = (turn === 'White') ? bStack : wStack;
                const attT = norm(att.info.type);
                const defT = norm(def.info.type);
                const eats = ((attT === 'C' && defT === 'A') || (attT === 'A' && defT === 'B') || (attT === 'B' && defT === 'C'));
                if (eats) {
                    const uMoves = getUnifiedMoves(att.r, att.c, turn, board);
                    if (uMoves && uMoves.some(m => m[0] === def.r && m[1] === def.c)) {
                        return null;
                    }
                }
            }

            const wAlg = (typeof coordToAlg === 'function') ? coordToAlg(wStack.r, wStack.c) : '';
            const bAlg = (typeof coordToAlg === 'function') ? coordToAlg(bStack.r, bStack.c) : '';
            const wNot = wStack.info.stackNotation || 'CBA';
            const bNot = bStack.info.stackNotation || 'cba';

            return {
                id: 'TRIAD_DUEL_111_VS_111_' + (bothImagos ? 'IMAGO' : 'GORGON'),
                ruleId: 'TRIAD_DUEL_111_VS_111',
                code: '[111 vs 111]',
                hydraColor: 'White',
                loneColor: 'Black',
                title: bothImagos
                    ? 'Finale Théorique [111 vs 111] — Face-à-Face de Deux Imagos Souverains'
                    : 'Finale Théorique [111 vs 111] — Équilibre Mutuel de Deux Triades Gorgones',
                formula: wNot + ' vs ' + bNot,
                detailStr: wNot + '.' + wAlg + ' contre ' + bNot + '.' + bAlg,
                explanation: bothImagos
                    ? 'Deux Imagos souverains ([CBA] contre [cba]) disposant chacun de la mutation cyclique sur place et d\'une portée de 3 cases ne peuvent jamais se forcer mutuellement à la capture sans faute volontaire (tout dépilement expose les organes vitaux dépilés à un échec double par découverte).'
                    : 'Dans ce duel [111 vs 111], chaque Triade de hauteur 3 séquestre les organes vitaux adverses sous son propre sommet vital (dissuasion nucléaire réciproque), et toute permutation des sommets transforment instantanément les deux piles en deux Imagos souverains en nulle théorique.'
            };
        }
    }
];

function detectTheoreticalDraw(board, turn, capturedPiecesContext = null, ndtmContext = null, pieceListContext = null) {
    if (!board) return null;
    const caps = capturedPiecesContext || (typeof capturedPieces !== 'undefined' ? capturedPieces : (typeof window !== 'undefined' ? window.capturedPieces : null));
    const goal = ndtmContext || (typeof ndtm !== 'undefined' ? ndtm : (typeof window !== 'undefined' ? window.ndtm : DEFAULT_NDTM));
    const list = pieceListContext || getPieceList(board);

    for (const entry of THEORETICAL_DRAW_TABLEBASE) {
        const res = entry.match(board, turn, caps, goal, list);
        if (res) return res;
    }
    return null;
}

if (typeof window !== 'undefined') {
    window.THEORETICAL_DRAW_TABLEBASE = THEORETICAL_DRAW_TABLEBASE;
    window.detectTheoreticalDraw = detectTheoreticalDraw;
    window.getGotchaSubtitle = getGotchaSubtitle;
    window.classifyStackTaxonomy = classifyStackTaxonomy;
    window.computeGorgonAssets = computeGorgonAssets;
    window.computeProteusAssets = computeProteusAssets;
    window.analyzeTerminalFen = analyzeTerminalFen;
    window.getPieceDescriptor = getPieceDescriptor;
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        isOwnPiece, isOpponentPiece, getPieceList, getLegalMoves, checkMoveLegality,
        isKoMove, getUnifiedMoves, getVirtualBoardAfterMove, getDetailedCounts,
        getDetailedCountsForList, isPlayerInCheck, canPieceReach, isPieceUnderThreatQuick,
        getImagoCyclicIsomers, getGotchaSubtitle, classifyStackTaxonomy, computeGorgonAssets, computeProteusAssets, analyzeTerminalFen, detectTheoreticalDraw, THEORETICAL_DRAW_TABLEBASE,
        getPieceDescriptor
    };
}
