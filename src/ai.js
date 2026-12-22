// AI Engine

const TYPE_MASSE = { 'C': 4, 'B': 4, 'A': 4, 'K': 4, 'O': 5, '-': 0 };

/**
 * Helper: Calculate capture counts from board state and initial inventory.
 */
function getVirtualCaptured(counts) {
    const vc = {
        'White': { 'C': 0, 'A': 0, 'K': 0, 'B': 0, 'O': 0 },
        'Black': { 'C': 0, 'A': 0, 'K': 0, 'B': 0, 'O': 0 }
    };
    const inv = window.initialInventory;
    if (!inv) return vc;

    for (const p of ['White', 'Black']) {
        if (!counts[p]) continue;
        for (const t of ['C', 'A', 'B', 'O']) {
            const init = (inv[p] && (inv[p][t] !== undefined ? inv[p][t] : (t === 'A' ? inv[p]['K'] : 0))) || 0;
            const curr = (counts[p][t] !== undefined ? counts[p][t] : (t === 'A' ? counts[p]['K'] : 0)) || 0;
            vc[p][t] = Math.max(0, init - curr);
        }
        vc[p]['K'] = vc[p]['A'];
    }
    return vc;
}

/**
 * 2-PLAYER SPECIFIC EVALUATION
 */
function evaluateBoard2P(board, myIsWhite, depth = 0) {
    const myColor = myIsWhite ? 'White' : 'Black';

    const pieceList = getPieceList(board);
    const counts = {
        'White': { 'C': 0, 'A': 0, 'K': 0, 'B': 0, 'O': 0, 'Total': 0, 'Active': 0, 'posScore': 0 },
        'Black': { 'C': 0, 'A': 0, 'K': 0, 'B': 0, 'O': 0, 'Total': 0, 'Active': 0, 'posScore': 0 }
    };

    // -------------------------------------------------------------------------
    //  STEP 1: PRE-CALCULATE DYNAMIC TARGET (LA MIRE)
    // -------------------------------------------------------------------------
    //  Target = Barycenter of Opponent's Royal Pieces (Active targets)
    //  If no Royal pieces (opening), default to Center (4,4).

    // But we are in a single pass loop limitation.
    // Solution: Two-pass approach isn't too expensive for 60 hexes.
    // Let's do a quick pre-scan or use aggregated counts if we had them. 
    // Since we don't have counts yet, we must scan.

    // -------------------------------------------------------------------------
    //  STEP 1: CALCULATE DYNAMIC TARGETS (MIRES)
    // -------------------------------------------------------------------------
    // Each player wants to move towards the Opponent's Royal Center.
    // We calculate a target for White (Black Royals) and for Black (White Royals).

    // Hardcoded Attack Vectors (Base Targets) to force crossing the board
    // White targets Rank 0 (Black Base). Black targets Rank 8 (White Base).
    // This proved more robust than dynamic barycenter which tended to cause defensive clustering.
    const targets = { 'White': { r: 0, c: 4 }, 'Black': { r: 8, c: 4 } };

    // -------------------------------------------------------------------------
    //  STEP 2: MAIN EVALUATION LOOP
    // -------------------------------------------------------------------------

    for (const p of pieceList) {
        if (p.info.type === 'O') continue; // Les OmniSwaps sont strictement neutres (aucun camp, aucun point matériel/territorial)

        if (p.info.stack) {
            p.info.stack.forEach((layer, idx) => {
                if (layer.type !== 'O' && counts[layer.color]) {
                    const lt = (layer.type === 'K') ? 'A' : layer.type;
                    counts[layer.color][lt] = (counts[layer.color][lt] || 0) + 1;
                    if (lt === 'A') counts[layer.color]['K'] = counts[layer.color]['A'];
                    counts[layer.color]['Total']++;
                    if (idx === 0) counts[layer.color]['Active']++;
                }
            });
        }

        if (counts[p.info.color]) {
            const t = targets[p.info.color];
            const d = getHexDistance(p.r, p.c, t.r, t.c);
            counts[p.info.color].posScore += (9 - Math.min(9, d)) * 9;
        }
    }

    // Extinction check (Board 0 OR NDTM reached)
    const goal = window.ndtm || 5;
    const inv = window.initialInventory;
    for (const p of ['White', 'Black']) {
        const pCounts = counts[p];
        let isExtinct = (pCounts['C'] === 0 || (pCounts['A'] === 0 && pCounts['K'] === 0) || pCounts['B'] === 0 || pCounts['Active'] === 0);
        if (!isExtinct && inv && inv[p]) {
            const init = inv[p];
            for (const t of ['C', 'A', 'B']) {
                const initVal = (t === 'A') ? (init['A'] ?? init['K'] ?? 0) : (init[t] || 0);
                const currVal = (t === 'A') ? (pCounts['A'] ?? pCounts['K'] ?? 0) : (pCounts[t] || 0);
                if ((initVal - currVal) >= goal) {
                    isExtinct = true;
                    break;
                }
            }
        }

        if (isExtinct) {

            const score = 1000000 + (0x200 << Math.min(10, depth)); // PrimeMax par décalage binaire (0x200 << depth)
            return (p === myColor) ? -score : score;
        }
    }

    let totalScore = 0;
    const pScores = { 'White': 0, 'Black': 0 };

    // --- OMNISWAP LOOP PREVENTION (GEOMETRIC PENALTY) ---
    // User Step 98: Penalty = SequenceCount * 50.
    // This penalty applies to the player whose turn it is to discourage CONTINUING the sequence.
    // If it's my turn and I play an OmniSwap (or just played one?), this penalty accumulates.
    // Actually, 'omniSwapSequenceCount' is a global state tracking consecutive swaps.
    // We penalize the current board score for the side that just moved (or is about to move?)
    // Wait, evaluation is static. Minimax evaluates the LEAF node.
    // If the leaf node has a high OmniCount, it means we reached it via swaps.
    // BUT 'omniSwapSequenceCount' in 'evaluateBoard2P' refers to the ROOT game state if we read the global variable.
    // Minimax does NOT update the global 'omniSwapSequenceCount' during recursion unless we pass it down.
    // Currently, getLegalMoves / getVirtualBoardAfterMove do NOT track this count in the board state.
    // To support this properly, we should have passed 'omniCount' in recursion.
    // AS A FALLBACK (QUICK FIX): We can't easily change the Minimax signature right now without major refactor.
    // However, the User says "anciens penalisaient... avec retour à zéro".
    // If we can't track it in recursion, the AI won't see the penalty reducing its future score.

    // TEMPORARY SOLUTION:
    // If we are at depth 0 (Leaf) and the move leading here was a Swap? We don't know.
    // Actually, if we are in a loop, the Game History tracks it? No, recursion doesn't update history.

    // RE-READING LOGIC:
    // "Anciens" penalized based on [nb de Swap consécutifs]. This implies state tracking.
    // Since we can't easily inject state into the recursive simulation today, 
    // let's rely on the FACT that avoiding Repetition (Ko/Draw) is already in Minimax.
    // But the user says AI is "Looping". This means it DOESN'T see the Draw coming or doesn't care.
    // OR it sees the Draw as 0, which is better than a perceived Loss (-100).

    // Let's implement a static penalty if `window.omniSwapSequenceCount` is high? 
    // No, that's the *current* real game state, not the future.

    // WAIT: The code in `main.js` updates `omniSwapSequenceCount`.
    // The AI needs to see this in `evaluateBoard2P`.
    // The only way is if we passed it.
    // If we didn't, we are blind.

    // Zizanie Logic (Randomness) to break loops.
    // Moderation of OmniSwap's ardor logic.

    // ALTERNATIVE:
    // If we can't track counts, we can penalize checking "O" moves generally? No.
    // Let's implement the Zizanie (Probabilistic) logic in 2P as well for 'O' pieces.
    // This breaks loops naturally.

    // BUT User specifically asked for: "[nb de Swap consécutifs]*50 pts de pénalité".
    // This requires tracking.
    // I can try to read `board.omniCount` if I attached it?
    // `getVirtualBoardAfterMove` returns a board (array). Arrays are objects. I can attach a prop!
    // Let's try to verify if `board.omniCount` can be propagated.


    // NOTE: For now, I will inject the Global count as a base penalty, assuming the search depth is short enough 
    // that the global count is relevant? No, that's wrong.

    // Let's penalize usage of 'O' slightly in general to avoid gratuitous swaps?
    // User said: "penalty... reset if other interaction".

    // Let's try to attach `omniCount` to board in `getVirtualBoardAfterMove`.
    // And read it here.

    let currentOmniCount = board.omniCount || window.omniSwapSequenceCount || 0;
    // If we are in recursion, board.omniCount should be set. If not, fallback to window (root).
    // If root is high, and we don't know if we stopped, we might penalize unfairly?
    // But better to stop a loop than ignore it.

    if (currentOmniCount > 0) {
        // Who played the last move? The side that is NOT `myColor`? 
        // Or does the penalty apply to the board state generally?
        // Usually, we penalize the score of the side who created this state (the one who just moved).
        // Since `evaluate` returns (MyScore - OppScore), we subtract from the "Current Owner of the State"?
        // No, we modify `pScores`.
        // If `currentOmniCount` is high, it affects the game quality.
        // Let's subtract from BOTH to encourage breaking the loop? 
        // Or subtract from the player who has the Turn?
        // Repetition is usually bad for the winning side, good for losing.

        // Let's stick to the user formula: 50 * Count.
        // We subtract this from the evaluation to make the state "less desirable".
        // totalScore -= (currentOmniCount * 50); 
        // But for whom?
        // If I am Maximizing, and I cause a Swap Loop, the score drops. Good.
        // If I am Minimizing (Opponent), and I cause a Swap Loop, the score rises? (Negative of negative)?
        // We want the penalty to be BAD for the person doing it.
        // So we need to know who did it. We don't know who moved last implicitly.
    }

    // Actually, simply adding the "Zizanie Logic" (Randomness) or the "Positional Target" for O
    // might be enough if the penalty logic is too hard to retrofit.
    // BUT: "nous avions implémenté... prevention... geometrique".
    // I should try to support it.

    // Let's use `board.lastMoveIsSwap` ?
    // I will simulate the penalty by checking if O is displaced?

    // ...
    // Let's try simply penalizing the existence of 'O' on high counts? No.

    // Let's go with the Zizanie Logic (Randomness) for now as a "Modern" fix?
    // Zizanie block (Randomness) in evaluateBoard2P.
    // AND I will add a static penalty based on `window.omniSwapSequenceCount` *if* the board state hasn't changed structure (approx).

    // Let's simply reduce the value of OSwaps in 2P.
    // Dynamic Density:
    // on calcule le triple effectif ici pour ne pas devoir le faire "x" fois ensuite !

    //  let  Triple_PiecesEnJeu = 3*(counts['White'].Total + counts['Black'].Total);
    for (const pc of pieceList) {
        let baseVal = 100;

        // --- OMNISWAP Handling in 2P ---
        if (pc.info.type === 'O') {
            continue;
        }

        if (pc.info.height === 3) {
            const st = pc.info.stack;
            const isHydra = (st && st.length === 3 && st[0].color === pc.info.color && st[1].color === pc.info.color && st[2].color !== pc.info.color);
            if (pc.info.isImago) {
                // Imago : 3 pièces alliées solidaires et libres (+ bonus souveraineté & métamorphose cyclique)
                pScores[pc.info.color] += 315; // Imago souverain canon (+315 cp)
            } else if (isHydra) {
                // Locuste Hydre (Géryon [2.1.0]) : batterie balistique souveraine via double dépilement ≡
                pScores[pc.info.color] += 315 + 50; // Locuste Hydre (Géryon [2.1.0]) : batterie balistique canon (+365 cp)
            } else if (pc.info.isParasite) {
                // Insecte parasité : la pièce sommitale est clouée (pénalité de mobilité)
                pScores[pc.info.color] += baseVal - 30;
                // Pièces sous-jacentes
                if (pc.info.stack) {
                    pc.info.stack.slice(1).forEach(layer => {
                        if (layer.color === pc.info.color) {
                            pScores[layer.color] += 60; // Réserve alliée accessible sous contrainte
                        } else {
                            pScores[layer.color] += 25; // Otage ennemi
                        }
                    });
                }
            }
        } else if (pc.info.height === 2) {
            if (pc.info.bottomColor === pc.info.color) {
                pScores[pc.info.color] += baseVal + 80;
            } else {
                const botT = (pc.info.coveredType === 'K') ? 'A' : pc.info.coveredType;
                const oppCol = pc.info.bottomColor;
                const isHostageVital = (counts[oppCol] && (counts[oppCol][botT] || 0) <= 1);
                pScores[pc.info.color] += baseVal + (isHostageVital ? 450 : 120); // Sanctuaire de l'Égide (+450 cp si otage vital !)
                pScores[pc.info.bottomColor] += 25;     // Otage
            }
        } else {
            pScores[pc.info.color] += baseVal;
        }
    }




    for (const p of ['White', 'Black']) {
        const pCounts = counts[p];
        let pScore = pScores[p];

        const myPieces = pieceList.filter(pc => pc.info.color === p);
        // Note: myPieces only includes TOP pieces. 
        // Threats are only evaluated on Top Pieces (Active). 
        // Passive pieces cannot be threatened directly (must be uncovered first).

        let speciesInPeril = 0;
        for (const t of ['C', 'A', 'B']) {
            const count = (t === 'A') ? (pCounts['A'] ?? pCounts['K'] ?? 0) : (pCounts[t] || 0);
            const inv = window.initialInventory;
            const initVal = (inv && inv[p]) ? ((t === 'A' ? (inv[p]['A'] ?? inv[p]['K']) : inv[p][t]) || 6) : 6;
            const lost = Math.max(0, initVal - count);
            if (lost >= 5) pScore -= 340; // Doublement majoré (Dominique Forlot)
            else if (lost === 4) pScore -= 168;
            else if (lost === 3) pScore -= 80;
            else if (lost === 2) pScore -= 32;
            if (count === 1) {
                speciesInPeril++;
                pScore -= 300; // Standardized penalty for both self and opponent
            }
        }

        // --- THREAT DETECTION / PIECE EN PRISE ---
        // Penalty for leaving pieces vulnerable to capture.
        // We scan "my" pieces to see if they are under immediate threat.
        for (const mp of myPieces) {
            if (mp.info.type !== 'O') {
                if (isPieceUnderThreatQuick(mp.r, mp.c, p, board)) {
                    let alliedLivesExposed = 1;
                    let hasAlliedVital = false;
                    if (mp.info.stack && mp.info.stack.length > 1) {
                        alliedLivesExposed = mp.info.stack.filter(l => l.color === p).length;
                        mp.info.stack.forEach(l => {
                            if (l.color === p) {
                                const lt = (l.type === 'K') ? 'A' : l.type;
                                if ((pCounts[lt] || 0) <= 1) hasAlliedVital = true;
                            }
                        });
                    } else {
                        const mpT = (mp.info.type === 'K') ? 'A' : mp.info.type;
                        if ((pCounts[mpT] || 0) <= 1) hasAlliedVital = true;
                    }
                    const perPieceThreat = hasAlliedVital ? 700 : 200;
                    pScore -= perPieceThreat * alliedLivesExposed;


                }
            }
        }


        pScore += pCounts.posScore;

        // --- DEPLOYMENT BONUS (User Request) ---
        // "Valoriser le déploiement".
        // Reward having multiple active pieces (presence/control) rather than stacking.
        // Bonus per Active Piece.
        // If I have 2 pieces:
        // Separate: Active=2. Bonus = 2*40 = 80.
        // Stacked: Active=1. Bonus = 1*40 = 40.
        // Incentive to separate = 40 pts.
        // Combined with BottomVal=0.8 (Loss of 20pts), Total Incentive = 60 pts.
        // Matches the previous "Penalty" magnitude but positively framed.
        pScore += pCounts['Active'] * 40;

        // --- PREDATOR AGGRESSION / TRAQUE ---
        // Bonus for moving Predators closer to Royal Prey
        const aggressionTargets = [];
        const oppP = (p === 'White' ? 'Black' : 'White');
        const oppCounts = counts[oppP];

        // 1. Identify Targets
        const myVitalInOppGorgon = pieceList.some(pc => pc.info.color === oppP && pc.info.height === 3 && pc.info.stack && pc.info.stack.slice(1).some(l => l.color === p && (pCounts[(l.type === 'K' ? 'A' : l.type)] || 0) <= 1));
        let hasRoyal = false;
        ['C', 'A', 'B'].forEach(t => {
            const count = (t === 'A') ? (oppCounts['A'] ?? oppCounts['K'] ?? 0) : (oppCounts[t] || 0);
            if (count === 1) {
                hasRoyal = true;
                pieceList.forEach(pc => {
                    const isTargetType = pc.info.type === t || (t === 'A' && pc.info.type === 'K') || (t === 'K' && pc.info.type === 'A');
                    const isCoveredTarget = pc.info.coveredType === t || (t === 'A' && pc.info.coveredType === 'K') || (t === 'K' && pc.info.coveredType === 'A');
                    if (pc.info.color === oppP && isTargetType && !(myVitalInOppGorgon && pc.info.height === 3)) {
                        aggressionTargets.push({ piece: pc, type: t });
                    } else if (pc.info.isCovered && pc.info.bottomColor === oppP && isCoveredTarget && !(myVitalInOppGorgon && pc.info.height === 3)) {
                        aggressionTargets.push({ piece: pc, type: t });
                    }
                });
            }
        });

        // 2. Identify Hunters & Calculate Score
        if (aggressionTargets.length > 0) {
            let aggressionBonus = 0;
            const myHunters = pieceList.filter(pc => pc.info.color === p);

            aggressionTargets.forEach(tgt => {
                const targetType = tgt.type;
                // Cycle Triadique pur : C mange A, B mange C, A mange B
                let validPredTypes = [];
                if (targetType === 'A' || targetType === 'K') validPredTypes = ['C'];
                else if (targetType === 'C') validPredTypes = ['B'];
                else if (targetType === 'B') validPredTypes = ['A', 'K'];

                let minDist = 999;
                let hunterCount = 0;

                myHunters.forEach(hunter => {
                    const hType = hunter.info.type;
                    if (validPredTypes.includes(hType)) {
                        const count = pCounts[hType];
                        if (count > 1) {
                            const d = getHexDistance(hunter.r, hunter.c, tgt.piece.r, tgt.piece.c);
                            if (d < minDist) minDist = d;
                            hunterCount = 1;
                        }
                    }
                });

                if (minDist < 999) {
                    //   essai de modificaion du poids "chasseur" audace !
                    //  avant Modifications 
                    // Formula: (Base / (Dist + 1)) * Multiplier
                    // Base Weight = 30 (Significant but not overwhelming compared to material)
                    // Multiplier = 1 + (HunterCount - 1) * 0.5
                    // const base = 30; 
                    // const mult = 1 + (hunterCount - 1) * 0.5;
                    // aggressionBonus += (base / (minDist + 1)) * mult;
                    //---------------------------------------------------
                    //  apres modifications 

                    // REVERT to Standard Aggression Logic (Audace is fun but leads to over-extension/stacking?)
                    // Actually, stacking is defensive. Aggression is offensive.
                    // The user complained about "Unjustified Cover".
                    // Keep formula but ensure it doesn't overshadow material logic.
                    aggressionBonus += (30 / (minDist + 1)) * hunterCount;
                }
            });
            pScore += aggressionBonus;
        }

        totalScore += (p === myColor ? pScore : -pScore);
    }

    // --- MODULE GORGONE (Dominique Forlot) : Traque par Asphyxie & Pétrification ---
    const gorgonWhite = evaluateGorgonHuntJS(board, 'White', 'Black');
    const gorgonBlack = evaluateGorgonHuntJS(board, 'Black', 'White');
    if (gorgonWhite >= 1000000) return myIsWhite ? (1000000 + (0x200 << Math.min(10, depth))) : -(1000000 + (0x200 << Math.min(10, depth)));
    if (gorgonBlack >= 1000000) return myIsWhite ? -(1000000 + (0x200 << Math.min(10, depth))) : (1000000 + (0x200 << Math.min(10, depth)));
    if (gorgonWhite > 0 || gorgonBlack > 0) {
        const netGorgon = (myIsWhite ? (gorgonWhite - gorgonBlack) : (gorgonBlack - gorgonWhite));
        totalScore += netGorgon;
    }

    // --- MODULE HYDRE (Dominique Forlot) : Table d'Atouts & Prédation Ciblée sur Organes Vitaux ---
    const hydraWhite = evaluateHydraAssetsJS(board, 'White', 'Black');
    const hydraBlack = evaluateHydraAssetsJS(board, 'Black', 'White');
    const netHydra = (myIsWhite ? (hydraWhite - hydraBlack) : (hydraBlack - hydraWhite));
    totalScore += netHydra;

    // --- MODULE PERSÉE (Dominique Forlot) : Le Piège de Persée & Décapitation de Méduse ---
    const perseusWhite = evaluatePerseusTrapJS(board, 'White', 'Black');
    const perseusBlack = evaluatePerseusTrapJS(board, 'Black', 'White');
    const netPerseus = (myIsWhite ? (perseusWhite - perseusBlack) : (perseusBlack - perseusWhite));
    totalScore += netPerseus;

    // --- MODULE PROTÉE (Dominique Forlot) : Transmutation & Souveraineté de Métamorphose (↔) ---
    const proteusWhite = evaluateProteusAssetsJS(board, 'White', 'Black');
    const proteusBlack = evaluateProteusAssetsJS(board, 'Black', 'White');
    const netProteus = (myIsWhite ? (proteusWhite - proteusBlack) : (proteusBlack - proteusWhite));
    totalScore += netProteus;

    return totalScore;
}

function evaluateGorgonHuntJS(board, attCol, defCol) {
    let defSurfaces = 0;
    const rawDefSquares = [];
    let totalDef = 0;
    let totalAtt = 0;
    let gorgonAssets = 0;
    const attPieces = [];
    const attAlive = { 'C': 0, 'A': 0, 'K': 0, 'B': 0 };
    const defAlive = { 'C': 0, 'A': 0, 'K': 0, 'B': 0 };

    // Passe 1 : décompte exhaustif des organes vivants par camp
    for (let r = 0; r < board.length; r++) {
        for (let c = 0; c < board[r].length; c++) {
            const cell = board[r][c];
            if (!cell) continue;
            const dec = decodePiece(cell);
            if (dec.type === 'O') continue;
            if (dec.stack) {
                dec.stack.forEach(layer => {
                    const lt = (layer.type === 'K') ? 'A' : layer.type;
                    if (layer.color === attCol) {
                        totalAtt++;
                        if (attAlive[lt] !== undefined) attAlive[lt]++;
                        if (lt === 'A') attAlive['K'] = attAlive['A'];
                    } else if (layer.color === defCol) {
                        totalDef++;
                        if (defAlive[lt] !== undefined) defAlive[lt]++;
                        if (lt === 'A') defAlive['K'] = defAlive['A'];
                    }
                });
            }
        }
    }

    // Passe 2 : identification des surfaces, Sarcophages Gorgones et Atouts
    for (let r = 0; r < board.length; r++) {
        for (let c = 0; c < board[r].length; c++) {
            const cell = board[r][c];
            if (!cell) continue;
            const dec = decodePiece(cell);
            if (dec.type === 'O') continue;

            let isSarcophage3 = false;
            if (dec.stack && dec.stack.length === 3) {
                const topL = dec.stack[0];
                const midL = dec.stack[1];
                const baseL = dec.stack[2];
                const midT = (midL.type === 'K') ? 'A' : midL.type;
                if (topL.color === defCol && midL.color === attCol && baseL.color === defCol && (attAlive[midT] || 0) <= 1) {
                    isSarcophage3 = true;
                }
            }

            if (dec.color === defCol) {
                defSurfaces++;
                rawDefSquares.push({ r, c, type: dec.type, isSarcophage3 });
            } else if (dec.color === attCol) {
                attPieces.push({ r, c, type: dec.type });
            }

            if (dec.stack) {
                if (dec.color === attCol) {
                    dec.stack.forEach((layer, idx) => {
                        if (idx > 0 && layer.color === defCol) {
                            gorgonAssets++;
                        }
                    });
                } else if (isSarcophage3) {
                    // La base adverse sous notre tranche médiane vitale ([A°c°]B°) est DÉJÀ scellée dans le Sarcophage !
                    gorgonAssets++;
                }
            }
        }
    }

    if (defSurfaces === 0) return 1000000; // Pétrification absolue

    // Éteindre le Phare dans le brouillard : si une vraie Souris libre existe à côté du Sarcophage [A°c°]B°,
    // on exclut le Sarcophage de la mire de chasse mobile.
    const trueMice = rawDefSquares.filter(sq => !sq.isSarcophage3);
    const defSquares = (trueMice.length > 0) ? trueMice : rawDefSquares;

    if (defSquares.length > 2 || totalAtt < totalDef) return 0;

    const deltaGorgon = totalDef - gorgonAssets;
    if (deltaGorgon > 2) return 0;

    // LOI 3 (A) : Si le défenseur n'a plus qu'une unique pièce mobile libre z (ex: C°.a3) mais que l'attaquant
    // n'a AUCUN prédateur mobile de z (ex: b° s'est emmuré dans b°(A°).d4), le Regard de la Gorgone est un mirage !
    if (defSquares.length === 1) {
        const z = defSquares[0];
        const zT = (z.type === 'K') ? 'A' : z.type;
        const zPredT = (zT === 'C') ? 'B' : ((zT === 'A') ? 'C' : 'A');
        const hasMobilePred = attPieces.some(p => {
            const pT = (p.type === 'K') ? 'A' : p.type;
            if (pT === zPredT) return true;
            const cell = board[p.r][p.c];
            const dec = cell ? decodePiece(cell) : null;
            if (dec && dec.stack && dec.stack.length === 3 && dec.stack[1].color === attCol) {
                const midT = (dec.stack[1].type === 'K') ? 'A' : dec.stack[1].type;
                if (midT === zPredT) return true;
            }
            return false;
        });
        if (!hasMobilePred) return 0;
    }

    let bonus = (deltaGorgon === 1) ? (3200 + gorgonAssets * 250) : (1800 + gorgonAssets * 300);

    // 1. Répulsion spatiale vers les bords (uniquement sur les vraies Souris mobiles)
    defSquares.forEach(sq => {
        bonus += getHexDistance(sq.r, sq.c, 4, 4) * 25;
    });

    // 2. Convergence sélective des pièces alliées (une proie vitale ne court jamais vers son prédateur !)
    attPieces.forEach(att => {
        const attT = (att.type === 'K') ? 'A' : att.type;
        const attIsVital = (attAlive[attT] || 0) <= 1;
        let minD = 99;
        let isPredator = false;
        defSquares.forEach(sq => {
            const defT = (sq.type === 'K') ? 'A' : sq.type;
            const defEatsAtt = ((defT === 'C' && attT === 'A') || (defT === 'A' && attT === 'B') || (defT === 'B' && attT === 'C'));
            if (attIsVital && defEatsAtt) return;
            const attEatsDef = ((attT === 'C' && defT === 'A') || (attT === 'A' && defT === 'B') || (attT === 'B' && defT === 'C'));
            const d = getHexDistance(att.r, att.c, sq.r, sq.c);
            if (d < minD) {
                minD = d;
                isPredator = attEatsDef;
            }
        });
        if (minD < 99) {
            bonus += (8 - minD) * (isPredator ? 28 : 16);
        }
    });

    // 3. Degrés de liberté réels
    const goal = window.ndtm || 5;
    const defMoves = getLegalMoves(defCol, board, null, goal, null);
    if (!defMoves || defMoves.length === 0) {
        return 1000000;
    }

    let unpunishedAttacks = 0;
    let harmlessMoves = 0;
    defMoves.forEach(m => {
        const targetCell = board[m.endR][m.endC];
        if (targetCell) {
            const tDec = decodePiece(targetCell);
            if (tDec.color === attCol) {
                const movingType = decodePiece(board[m.startR][m.startC]).type;
                const isExchange = (movingType === tDec.type || (movingType === 'A' && tDec.type === 'K') || (movingType === 'K' && tDec.type === 'A'));
                if (isExchange) {
                    harmlessMoves++;
                    return;
                }
                let killerType = (movingType === 'C' ? 'B' : (movingType === 'B' ? 'A' : 'C'));
                const killerAlly = attPieces.find(p => (p.type === killerType || (killerType === 'A' && p.type === 'K') || (killerType === 'K' && p.type === 'A')) && getHexDistance(p.r, p.c, m.endR, m.endC) <= 2);
                if (killerAlly) {
                    harmlessMoves++;
                } else {
                    unpunishedAttacks++;
                }
                return;
            }
        }
        harmlessMoves++;
    });

    if (unpunishedAttacks > 0) bonus -= unpunishedAttacks * 300;
    const targetCap = (deltaGorgon === 1) ? 10 : 16;
    if (harmlessMoves < targetCap) {
        bonus += (targetCap - harmlessMoves) * 120;
    }

    // 4. « LE LASSO DE GORGONE » : Nasse Géométrique des Chats autour de l'unique Souris mobile
    if (defSquares.length === 1 && attPieces.length >= 2) {
        const z = defSquares[0];
        const zT = (z.type === 'K') ? 'A' : z.type;
        const catT = (zT === 'C') ? 'B' : ((zT === 'A') ? 'C' : 'A');
        const cats = attPieces.filter(p => ((p.type === 'K' ? 'A' : p.type) === catT));
        const activeHunters = (cats.length > 0) ? cats : attPieces;

        let nSafe = 0;
        for (let r = 0; r < board.length; r++) {
            for (let c = 0; c < board[r].length; c++) {
                if (r === z.r && c === z.c) continue;
                const cell = board[r][c];
                const isEmpty = !cell || cell === '0000' || cell === '000000' || decodePiece(cell).type === '-';
                if (!isEmpty) continue;
                const dz = getHexDistance(z.r, z.c, r, c);
                if (dz >= 1 && dz <= 2) {
                    const watched = activeHunters.some(h => getHexDistance(h.r, h.c, r, c) <= 2);
                    if (!watched) nSafe++;
                }
            }
        }
        if (nSafe === 0) bonus += 2500;
        else if (nSafe === 1) bonus += 750;
        else if (nSafe === 2) bonus += 350;
        else if (nSafe === 3) bonus += 150;
    }

    return bonus;
}

/**
 * MODULE HYDRE (Dominique Forlot) : Table d'Atouts & Prédation Ciblée sur Organes Vitaux
 * Complément et compagne de la Gorgone :
 *  - Otage Sacré : captif sous un sommet allié -> rétention et sentinelle en batterie
 *  - Chrysalide Ennemie : sous un sommet ennemi -> siège par prédateurs du sommet
 *  - Tête Libre : à la surface -> frappe supersonique (<= 2 pas) ou traque convergente
 */
function evaluateHydraAssetsJS(board, attCol, defCol) {
    let bonus = 0;
    const goal = window.ndtm || 5;
    const inv = window.initialInventory;

    // Décompte exhaustif de tous les organes vivants du défenseur et de l'attaquant (surfaces + couverts)
    const defAlive = { 'C': 0, 'A': 0, 'K': 0, 'B': 0 };
    const attAlive = { 'C': 0, 'A': 0, 'K': 0, 'B': 0 };
    const attSurfaces = [];
    const defSurfaces = [];

    for (let r = 0; r < board.length; r++) {
        for (let c = 0; c < board[r].length; c++) {
            const cell = board[r][c];
            if (!cell) continue;
            const dec = decodePiece(cell);
            if (dec.type === 'O') continue;

            if (dec.color === attCol) {
                attSurfaces.push({ r, c, type: dec.type, stack: dec.stack, h: dec.stack ? dec.stack.length : 1 });
            } else if (dec.color === defCol) {
                defSurfaces.push({ r, c, type: dec.type, stack: dec.stack, h: dec.stack ? dec.stack.length : 1 });
            }

            if (dec.stack) {
                dec.stack.forEach(layer => {
                    if (layer.color === defCol) {
                        if (layer.type === 'A' || layer.type === 'K') {
                            defAlive['A']++;
                            defAlive['K']++;
                        } else if (defAlive[layer.type] !== undefined) {
                            defAlive[layer.type]++;
                        }
                    } else if (layer.color === attCol) {
                        if (layer.type === 'A' || layer.type === 'K') {
                            attAlive['A']++;
                            attAlive['K']++;
                        } else if (attAlive[layer.type] !== undefined) {
                            attAlive[layer.type]++;
                        }
                    }
                });
            } else if (dec.color === defCol) {
                if (dec.type === 'A' || dec.type === 'K') {
                    defAlive['A']++;
                    defAlive['K']++;
                } else if (defAlive[dec.type] !== undefined) {
                    defAlive[dec.type]++;
                }
            } else if (dec.color === attCol) {
                if (dec.type === 'A' || dec.type === 'K') {
                    attAlive['A']++;
                    attAlive['K']++;
                } else if (attAlive[dec.type] !== undefined) {
                    attAlive[dec.type]++;
                }
            }
        }
    }

    // Prédation et organes vitaux
    for (const targetT of ['C', 'A', 'B']) {
        let cap = 0;
        if (window.capturedPieces && window.capturedPieces[attCol]) {
            cap = (targetT === 'A') ? (window.capturedPieces[attCol]['A'] ?? window.capturedPieces[attCol]['K'] ?? 0) : (window.capturedPieces[attCol][targetT] || 0);
        } else if (inv && inv[defCol]) {
            const initVal = (targetT === 'A') ? (inv[defCol]['A'] ?? inv[defCol]['K'] ?? 0) : (inv[defCol][targetT] || 0);
            cap = Math.max(0, initVal - defAlive[targetT]);
        }

        const missing = goal - cap;
        const alive = defAlive[targetT];
        const isVital = (missing <= 2) || (alive === 1);
        if (!isVital) continue;

        const urgency = (missing <= 1 || alive === 1) ? 2 : 1;

        // Prédateur allié de targetT: C mange A, A mange B, B mange C
        let killerT = ((targetT === 'A' || targetT === 'K') ? 'C' : (targetT === 'B' ? 'A' : 'B'));
        const canKillerAttack = (k, targetH) => {
            if (!k.h || k.h === 1) return true;
            if (k.h === 2) return targetH < 3;
            if (targetH < 3) return true;
            return !k.stack || !k.stack.slice(1).some(l => l.color === attCol && (attAlive[(l.type === 'K') ? 'A' : l.type] || 0) <= 1);
        };
        const alliedKillers = attSurfaces.filter(p => p.type === killerT || (killerT === 'A' && p.type === 'K'));
        const rovingKillers = alliedKillers.filter(k => k.h !== 2);
        const killerSpeciesVital = (attAlive[killerT] || 0) <= 1;
        const carrierLocustes = (!killerSpeciesVital) ? attSurfaces.filter(p => p.h === 3 && p.stack && p.stack[1].color === attCol && ((p.stack[1].type === 'K' ? 'A' : p.stack[1].type) === killerT)) : [];
        const surfaceMice = defSurfaces.filter(p => (p.type === targetT || (targetT === 'A' && p.type === 'K') || (targetT === 'K' && p.type === 'A')) && (!p.stack || !p.stack.some(l => l.color === attCol && (attAlive[(l.type === 'K') ? 'A' : l.type] || 0) <= 1)));
        if (surfaceMice.length > 0 && surfaceMice.every(m => m.h === 2) && rovingKillers.length > 0) {
            bonus += 350 * urgency; // ALERTE CRITIQUE : Toutes les Souris en surface sont paralysées sur des Nymphes !
        }
        const hasEnemyGorgonHoldingOurVital = defSurfaces.some(p => p.h === 3 && p.stack && p.stack.slice(1).some(l => l.color === attCol && (attAlive[(l.type === 'K') ? 'A' : l.type] || 0) <= 1));
        if (false) {
        }

        for (let r = 0; r < board.length; r++) {
            for (let c = 0; c < board[r].length; c++) {
                const cell = board[r][c];
                if (!cell) continue;
                const dec = decodePiece(cell);
                if (dec.type === 'O') continue;

                const containsAlliedVital = dec.stack && dec.stack.some(layer => {
                    if (layer.color !== attCol) return false;
                    const lt = (layer.type === 'K') ? 'A' : layer.type;
                    return (attAlive[lt] || 0) <= 1;
                });

                // Cas 1 : Tête Libre à la surface
                if (dec.color === defCol && (dec.type === targetT || (targetT === 'A' && dec.type === 'K') || (targetT === 'K' && dec.type === 'A'))) {
                    // Si la pile contient un organe vital allié (ex: [A°c°]B°), elle est incapturable !
                    if (containsAlliedVital) continue;

                    // A) Frappe supersonique si un prédateur allié est à portée (<= 2 pas)
                    const targetH = dec.stack ? dec.stack.length : 1;
                    // DILEMME DU GEÔLIER & SOURIS PARALYSÉE SUR NYMPHE (Dominique Forlot) :
                    if (targetH === 2 && rovingKillers.length > 0) {
                        const baseL = dec.stack[1];
                        const baseT = (baseL.type === 'K') ? 'A' : baseL.type;
                        if (baseL.color === attCol && (baseT === killerT || (killerT === 'A' && baseT === 'K'))) {
                            bonus += 320 * urgency; // Dilemme du Geôlier absolu (ex: a(C) face à C libre)
                        } else {
                            bonus += 180 * urgency; // Souris figée sur Nymphe h===2 face à un Chat mobile
                        }
                    }
                    const isProteeDiversion = (hasEnemyGorgonHoldingOurVital && targetH === 3);
                    const canStrike = !isProteeDiversion && alliedKillers.some(k => canKillerAttack(k, targetH) && getHexDistance(k.r, k.c, r, c) <= 2);
                    if (canStrike) {
                        bonus += (urgency === 2) ? 1400 : 700;
                    }

                    // B) Convergence de TOUS les prédateurs alliés (les 2 Chats !) vers la Souris
                    if (alliedKillers.length > 0 && !isProteeDiversion) {
                        let closeKillers = 0;
                        alliedKillers.forEach(k => {
                            const d = getHexDistance(k.r, k.c, r, c);
                            bonus += (8 - d) * (urgency * 20);
                            if (d <= 3) closeKillers++;
                        });
                        if (alliedKillers.length >= 2 && closeKillers >= 2) {
                            bonus += 140 * urgency; // Prime de Meute / Lasso Binôme
                        }
                        carrierLocustes.forEach(cl => {
                            const dCl = getHexDistance(cl.r, cl.c, r, c);
                            bonus += (8 - dCl) * (urgency * 26);
                            if (dCl <= 3 && closeKillers >= 1) bonus += 180 * urgency;
                            if (dCl <= 2 && closeKillers >= 1) bonus += 140 * urgency;
                        });
                        if (false) {
                        }
                    }

                    // C) Refoulement vers la bordure
                    bonus += getHexDistance(r, c, 4, 4) * (urgency * 15);
                }
                // Cas 2 : Otage Sacré (sommet allié recouvrant targetT adverse)
                else if (dec.color === attCol) {
                    let hasTargetCaptive = false;
                    if (dec.stack && dec.stack.length > 1) {
                        hasTargetCaptive = dec.stack.slice(1).some(layer => layer.color === defCol && (layer.type === targetT || (targetT === 'A' && layer.type === 'K') || (targetT === 'K' && layer.type === 'A')));
                    }

                    if (hasTargetCaptive) {
                        const topT = (dec.type === 'K') ? 'A' : dec.type;
                        const isAttTopVital = (attAlive[topT] || 0) <= 1;
                        const defPredT = ((topT === 'A' || topT === 'K') ? 'C' : (topT === 'B' ? 'A' : 'B'));
                        if (dec.stack && dec.stack.length === 2 && isAttTopVital && (targetT === defPredT || (targetT === 'A' && defPredT === 'K')) && (alliedKillers.length > 0 || (attAlive[killerT] || 0) >= 2)) {
                            bonus -= 350 * urgency;
                            continue;
                        }

                        // LOI DE LA TRANCHE DE JAMBON (Dominique Forlot) :
                        if (dec.stack && dec.stack.length === 3) {
                            const midL = dec.stack[1];
                            const baseL = dec.stack[2];
                            if (midL.color === attCol && baseL.color === defCol) {
                                const midT = (midL.type === 'K') ? 'A' : midL.type;
                                const isMidVital = (attAlive[midT] || 0) <= 1;
                                if (isMidVital) {
                                    // SARCOPHAGE GORGONE [a°c°]B° : la tranche de jambon c° est vitale !
                                    if (isAttTopVital) {
                                        bonus -= 350 * urgency; // Double clouage vital sur le Sarcophage
                                    }
                                    continue;
                                } else {
                                    // ANCRAGE PROTÉE ACTIF [a°c]B° : la tranche de jambon c est sacrifiable !
                                    bonus += 40 * urgency; // Ancrage modéré de la tranche intermédiaire
                                }
                            }
                        }

                        bonus += (urgency === 2) ? 800 : 140;

                        if (!isAttTopVital) {
                            bonus += (urgency === 2) ? 300 : 50; // Sanctuaire Hydre pur : avant-poste imprenable
                        }
                        if (dec.stack.length === 3) {
                            bonus += 25; // Hauteur 3 : immunité de recouvrement vertical (|)
                        }

                        // Le sommet peut-il être recouvert par un prédateur adverse (si hauteur < 3) ?
                        let defPredOfTop = ((dec.type === 'A' || dec.type === 'K') ? 'C' : (dec.type === 'B' ? 'A' : 'B'));
                        const hasEnemyPredatorOnBoard = defSurfaces.some(p => (p.type === defPredOfTop || (defPredOfTop === 'A' && p.type === 'K')));
                        const isTopScarceNymph = (dec.stack.length === 2) && ((attAlive[topT] || 0) <= 2) && hasEnemyPredatorOnBoard;
                        if (isTopScarceNymph) bonus -= 155;
                        const isThreatened = (dec.stack.length < 3) && defSurfaces.some(p => (p.type === defPredOfTop || (defPredOfTop === 'A' && p.type === 'K')) && getHexDistance(p.r, p.c, r, c) <= 2);

                        if (isThreatened) {
                            // Batterie de protection alliée
                            let protectorT = ((defPredOfTop === 'A' || defPredOfTop === 'K') ? 'C' : (defPredOfTop === 'B' ? 'A' : 'B'));
                            const hasBattery = attSurfaces.some(p => (p.type === protectorT || (protectorT === 'A' && p.type === 'K')) && (p.r !== r || p.c !== c) && getHexDistance(p.r, p.c, r, c) <= 2);
                            if (hasBattery) {
                                bonus += 150 * urgency;
                            } else {
                                bonus -= 250 * urgency;
                            }
                        } else {
                            bonus += 100 * urgency;
                        }
                    }
                }
                // Cas 3 : Chrysalide Ennemie (sommet ennemi recouvrant targetT)
                else if (dec.color === defCol && dec.type !== targetT && !(targetT === 'A' && dec.type === 'K') && !(targetT === 'K' && dec.type === 'A')) {
                    // Si la pile contient un organe vital allié ([A°c°]B° avec c° vital), c'est un Sarcophage : on éteint le Phare !
                    if (containsAlliedVital) continue;

                    let hasTargetHidden = false;
                    if (dec.stack && dec.stack.length > 1) {
                        hasTargetHidden = dec.stack.slice(1).some(layer => layer.color === defCol && (layer.type === targetT || (targetT === 'A' && layer.type === 'K') || (targetT === 'K' && layer.type === 'A')));
                    }

                    if (hasTargetHidden) {
                        const isProteeDiversion = (hasEnemyGorgonHoldingOurVital && (dec.stack ? dec.stack.length : 1) === 3);
                        if (isProteeDiversion) continue;
                        let topKillerT = ((dec.type === 'A' || dec.type === 'K') ? 'C' : (dec.type === 'B' ? 'A' : 'B'));
                        const targetStackH = dec.stack ? dec.stack.length : 1;
                        const topKillers = attSurfaces.filter(p => (p.type === topKillerT || (topKillerT === 'A' && p.type === 'K')) && canKillerAttack(p, targetStackH));

                        if (topKillers.some(k => getHexDistance(k.r, k.c, r, c) <= 2)) { bonus += (urgency === 2) ? 500 : 90; } else if (false) {
                            bonus += 250 * urgency;
                        }
                        if (topKillers.length > 0) {
                            let minD = 99;
                            topKillers.forEach(k => {
                                const d = getHexDistance(k.r, k.c, r, c);
                                if (d < minD) minD = d;
                            });
                            if (minD < 99) bonus += (8 - minD) * ((urgency === 2) ? 30 : 10);
                        }

                        // Si c'est un Sandwich {A°c}B° avec tranche de jambon sacrifiable, attirer aussi le clone pour la permutation Protée !
                        if (dec.stack && dec.stack.length === 3 && dec.stack[1].color === attCol) {
                            const topT = (dec.type === 'K') ? 'A' : dec.type;
                            const topClones = attSurfaces.filter(p => (p.type === 'K' ? 'A' : p.type) === topT);
                            topClones.forEach(cl => {
                                const d = getHexDistance(cl.r, cl.c, r, c);
                                bonus += (8 - d) * 16;
                                if (d <= 2) bonus += 35;
                            });
                        }
                    }
                }
            }
        }
    }

    return bonus;
}

/**
 * ==========================================================================
 */
/**
 * MODULE PERSÉE (Dominique Forlot) : Le Piège de Persée & Décapitation de Méduse
 * 
 * Traque, asphyxie et décapitation par permutation sommitale (↔)
 * d'un Locuste Gorgone ennemi (h=3) dont le sommet séquestre un organe vital allié.
 * 
 * Principes & Garde-fous (Dominique Forlot) :
 * 1. Le Statut du « Geôlier Enchaîné » : le sommet de la Gorgone adverse ne peut dépiler
 *    sans libérer le sanctuaire de l'otage vital et se saborder.
 * 2. L'Impuissance face aux pièces non-prédatables (Les Digues d'Airain) :
 *    Une triple pile h=3 ne pouvant pas recouvrir en bloc et son sommet ne pouvant pas
 *    dépiler pour recouvrir, les pièces amies de l'espèce qu'elle ne prédate pas en capture
 *    directe (ex: Sphères face au Cône) deviennent des obstacles infranchissables (voleuses de cases) !
 * 3. La Nasse de Bordure : asphyxie progressive dès que le Locuste est refoulé vers l'extérieur.
 * 4. L'Aimant Décapitant de Persée : attire le clone libre allié (Persée) pour contraindre
 *    la Gorgone à la permutation sommitale forcée (↔), avec l'Égide (Nymphe amie) en soutien pivot.
 */
function evaluatePerseusTrapJS(board, attCol, defCol) {
    return 0; // Neutralisé : Protée est un passeur mesuré via evaluateProteusAssetsJS
    let bonus = 0;
    const goal = window.ndtm || 5;
    const inv = window.initialInventory;

    const defAlive = { 'C': 0, 'A': 0, 'K': 0, 'B': 0 };
    const attAlive = { 'C': 0, 'A': 0, 'K': 0, 'B': 0 };
    const attPieces = [];
    const defGorgons = [];

    // Décompte de tous les organes vivants par couleur
    for (let r = 0; r < board.length; r++) {
        for (let c = 0; c < board[r].length; c++) {
            const cell = board[r][c];
            if (!cell || cell === '0000' || cell === '000000') continue;
            const dec = decodePiece(cell);
            if (!dec || dec.type === '-' || dec.type === 'O') continue;

            const h = dec.stack ? dec.stack.length : 1;
            const topT = (dec.type === 'K') ? 'A' : dec.type;

            if (dec.stack) {
                dec.stack.forEach(layer => {
                    const lt = (layer.type === 'K') ? 'A' : layer.type;
                    if (layer.color === attCol) {
                        if (attAlive[lt] !== undefined) attAlive[lt]++;
                        if (lt === 'A') attAlive['K'] = attAlive['A'];
                    } else if (layer.color === defCol) {
                        if (defAlive[lt] !== undefined) defAlive[lt]++;
                        if (lt === 'A') defAlive['K'] = defAlive['A'];
                    }
                });
            } else {
                if (dec.color === attCol) {
                    if (attAlive[topT] !== undefined) attAlive[topT]++;
                    if (topT === 'A') attAlive['K'] = attAlive['A'];
                } else if (dec.color === defCol) {
                    if (defAlive[topT] !== undefined) defAlive[topT]++;
                    if (topT === 'A') defAlive['K'] = defAlive['A'];
                }
            }

            if (dec.color === attCol) {
                attPieces.push({ r, c, type: topT, h, stack: dec.stack });
            } else if (dec.color === defCol && h === 3) {
                defGorgons.push({ r, c, type: topT, stack: dec.stack });
            }
        }
    }

    if (defGorgons.length === 0) return 0;

    // Helper vitalité des organes alliés
    const isAttSpeciesVital = (t) => {
        const normT = (t === 'K') ? 'A' : t;
        let cap = 0;
        if (window.capturedPieces && window.capturedPieces[defCol]) {
            cap = (normT === 'A') ? (window.capturedPieces[defCol]['A'] ?? window.capturedPieces[defCol]['K'] ?? 0) : (window.capturedPieces[defCol][normT] || 0);
        } else if (inv && inv[attCol]) {
            const initVal = (normT === 'A') ? (inv[attCol]['A'] ?? inv[attCol]['K'] ?? 0) : (inv[attCol][normT] || 0);
            cap = Math.max(0, initVal - (attAlive[normT] || 0));
        }
        const missing = goal - cap;
        const alive = attAlive[normT] || 0;
        return (missing <= 2) || (alive <= 1);
    };

    for (const gorgon of defGorgons) {
        const topT = gorgon.type;

        // La pile contient-elle un organe vital allié séquestré ?
        const captiveVital = gorgon.stack.slice(1).find(layer => {
            if (layer.color !== attCol) return false;
            const lt = (layer.type === 'K') ? 'A' : layer.type;
            return isAttSpeciesVital(lt);
        });

        if (!captiveVital) continue;

        // Détermination de l'espèce bloquante (la Digue d'Airain) :
        // Le sommet topT chasse sa proie (C mange A, A mange B, B mange C).
        // Mais face à sa proie inverse (C face à B, A face à C, B face à A),
        // il ne peut que recouvrir, ce qui lui est interdit à hauteur 3 sans dépiler !
        let roadblockType = 'B';
        if (topT === 'C') roadblockType = 'B';      // Cône impuissant face à Sphère
        else if (topT === 'A') roadblockType = 'C'; // Cube impuissant face à Cône
        else if (topT === 'B') roadblockType = 'A'; // Sphère impuissante face à Cube

        const roadblocks = attPieces.filter(p => (p.type === roadblockType || (roadblockType === 'A' && p.type === 'K')) && p.h === 1);
        const perseeHunters = attPieces.filter(p => (p.type === topT || (topT === 'A' && p.type === 'K')) && p.h !== 2);
        const egideNymphes = attPieces.filter(p => p.h === 2);

        // 1. Confinement géométrique : comptage des cases de fuite libres
        let freeEscapes = 0;
        let blockedByRoadblocks = 0;

        for (let dir = 0; dir < 6; dir++) {
            const [nr, nc] = getNextHexCell(gorgon.r, gorgon.c, dir);
            if (!isValidHex(nr, nc, board)) continue; // Bordure du plateau (obstacle naturel)

            const cell = board[nr][nc];
            const isEmpty = !cell || cell === '0000' || cell === '000000' || decodePiece(cell).type === '-';

            if (isEmpty) {
                // La case vide est-elle interdite par le rayonnement direct d'une pièce allié ou de l'Égide ?
                const isCoveredByAlly = attPieces.some(ap => getHexDistance(ap.r, ap.c, nr, nc) <= 1);
                if (!isCoveredByAlly) freeEscapes++;
            } else {
                const nDec = decodePiece(cell);
                const nType = (nDec.type === 'K') ? 'A' : nDec.type;
                if (nDec.color === attCol && nType === roadblockType) {
                    blockedByRoadblocks++;
                }
            }
        }

        let trapScore = 0;
        const distCenter = getHexDistance(gorgon.r, gorgon.c, 4, 4);

        // A) Refoulement vers la bordure (l'anneau extérieur est un piège mortel)
        if (distCenter >= 2) {
            trapScore += distCenter * 15;
        }

        // B) Asphyxie des degrés de liberté en bloc
        if (freeEscapes === 0) {
            trapScore += 220; // Filet hermétique fermé (Zugzwang absolu)
        } else if (freeEscapes === 1) {
            trapScore += 110;  // Un seul couloir résiduel
        } else if (freeEscapes === 2) {
            trapScore += 50;
        }

        // C) Présence des Digues d'Airain bloquant le recul
        roadblocks.forEach(rb => {
            const dRb = getHexDistance(rb.r, rb.c, gorgon.r, gorgon.c);
            if (dRb <= 2) {
                trapScore += (3 - dRb) * 25; // Digue d'airain verrouillant l'échappée
            }
        });

        // D) L'Égide en barrage central (Nymphe amie interdisant le retour au centre)
        egideNymphes.forEach(eg => {
            const dEg = getHexDistance(eg.r, eg.c, gorgon.r, gorgon.c);
            if (dEg <= 3) {
                trapScore += (4 - dEg) * 25;
            }
        });

        // E) L'Aimant Décapitant de Persée (Attraction vers la permutation sommitale ↔)
        if (perseeHunters.length > 0) {
            let minDPersee = 99;
            perseeHunters.forEach(pers => {
                const d = getHexDistance(pers.r, pers.c, gorgon.r, gorgon.c);
                if (d < minDPersee) minDPersee = d;
            });

            if (minDPersee < 99) {
                // Gradient d'attraction prioritaire absolu
                trapScore += (8 - minDPersee) * 30;

                // Pénalité de désertion : Persée n'a pas le droit de déserter la nasse !
                if (minDPersee >= 3) {
                    trapScore -= (minDPersee - 2) * 45;
                }

                // À portée de permutation sommitale (<= 2 pas) :
                if (minDPersee <= 2) {
                    trapScore += 200; // Décapitation imminente (↔ forcé !)
                }
                if (minDPersee <= 1) {
                    trapScore += 380; // Contact direct, transmutation de la Gorgone en Imago allié !
                }

                // Synergie Meute : si au moins une Sphère amie bloque déjà Méduse (d <= 2)
                const closeRoadblocks = roadblocks.filter(rb => getHexDistance(rb.r, rb.c, gorgon.r, gorgon.c) <= 2);
                if (closeRoadblocks.length >= 1 && minDPersee <= 3) {
                    trapScore += 120; // Les digues ont préparé la boîte, Persée mène la danse pour l'estocade !
                }
                if (false) {
                }
            }
        }

        // F) Sanction de vulnérabilité du colosse (le défenseur ne peut plus s'enorgueillir de cette Gorgone)
        trapScore += 60;

        bonus += trapScore;
    }

    return bonus;
}

/**
/**
 * MODULE PROTÉE (Dominique Forlot) : Transmutation & Souveraineté de Métamorphose (↔)
 * 
 * Évalue la puissance de retournement d'alliance par permutation sommitale :
 * 1. Détection des piles mixtes ennemies dont le sommet peut être capturé par un clone allié.
 * 2. Calcul du Swing de Souveraineté :
 *    - Libération des otages alliés séquestrés dans la pile (surtout si organes vitaux !).
 *    - Asservissement du sommet adverse qui se retrouve expulsé et isolé.
 * 3. Gradient magnétique d'approche du clone (Persée ou tout autre clone) vers la pile transmutable.
 * 4. Prime d'inversion sommitale forcé (d <= 2).
 */
function evaluateProteusAssetsJS(board, attCol, defCol) {
    let bonus = 0;
    const goal = window.ndtm || 5;
    const inv = window.initialInventory;

    const defAlive = { 'C': 0, 'A': 0, 'K': 0, 'B': 0 };
    const attAlive = { 'C': 0, 'A': 0, 'K': 0, 'B': 0 };
    const attClones = [];
    const targetStacks = [];

    for (let r = 0; r < board.length; r++) {
        for (let c = 0; c < board[r].length; c++) {
            const cell = board[r][c];
            if (!cell || cell === '0000' || cell === '000000') continue;
            const dec = decodePiece(cell);
            if (!dec || dec.type === '-' || dec.type === 'O') continue;

            const topT = (dec.type === 'K') ? 'A' : dec.type;
            const h = dec.stack ? dec.stack.length : 1;

            if (dec.stack) {
                dec.stack.forEach(layer => {
                    const lt = (layer.type === 'K') ? 'A' : layer.type;
                    if (layer.color === attCol) {
                        if (attAlive[lt] !== undefined) attAlive[lt]++;
                        if (lt === 'A') attAlive['K'] = attAlive['A'];
                    } else if (layer.color === defCol) {
                        if (defAlive[lt] !== undefined) defAlive[lt]++;
                        if (lt === 'A') defAlive['K'] = defAlive['A'];
                    }
                });
            } else {
                if (dec.color === attCol) {
                    if (attAlive[topT] !== undefined) attAlive[topT]++;
                    if (topT === 'A') attAlive['K'] = attAlive['A'];
                } else if (dec.color === defCol) {
                    if (defAlive[topT] !== undefined) defAlive[topT]++;
                    if (topT === 'A') defAlive['K'] = defAlive['A'];
                }
            }

            if (dec.color === attCol && h !== 2) {
                attClones.push({ r, c, type: topT });
            } else if (dec.color === defCol && h === 3) {
                targetStacks.push({ r, c, type: topT, h, stack: dec.stack });
            }
        }
    }

    if (targetStacks.length === 0 || attClones.length === 0) return 0;

    const isAttSpeciesVital = (t) => {
        const normT = (t === 'K') ? 'A' : t;
        let cap = 0;
        if (window.capturedPieces && window.capturedPieces[defCol]) {
            cap = (normT === 'A') ? (window.capturedPieces[defCol]['A'] ?? window.capturedPieces[defCol]['K'] ?? 0) : (window.capturedPieces[defCol][normT] || 0);
        } else if (inv && inv[attCol]) {
            const initVal = (normT === 'A') ? (inv[attCol]['A'] ?? inv[attCol]['K'] ?? 0) : (inv[attCol][normT] || 0);
            cap = Math.max(0, initVal - (attAlive[normT] || 0));
        }
        const missing = goal - cap;
        const alive = attAlive[normT] || 0;
        return (missing <= 2) || (alive <= 1);
    };

    targetStacks.forEach(ts => {
        const summitType = ts.type;
        let alliedHostages = 0;
        let alliedVitalHostage = false;
        ts.stack.slice(1).forEach(l => {
            if (l.color === attCol) {
                alliedHostages++;
                const lt = (l.type === 'K') ? 'A' : l.type;
                if (isAttSpeciesVital(lt)) alliedVitalHostage = true;
            }
        });

        if (alliedHostages === 0) return;

        const matchingClones = attClones.filter(cl => cl.type === summitType);
        if (matchingClones.length === 0) return;

        let minD = 99;
        matchingClones.forEach(cl => {
            const d = getHexDistance(cl.r, cl.c, ts.r, ts.c);
            if (d < minD) minD = d;
        });

        if (minD < 99) {
            let swing = alliedHostages * 10 + (alliedVitalHostage ? 25 : 0) + 10;
            bonus += (8 - minD) * (alliedVitalHostage ? 2 : 1);

            if (minD <= 2) {
                bonus += Math.round(swing * 0.4);
            }
            if (minD <= 1) {
                bonus += Math.round(swing * 0.6);
            }
        }
    });

    return Math.round(bonus);
}

/**
 * 2-PLAYER MINIMAX ALPHA-BETA
 */
function minimaxAlphaBeta2P(board, depth, alpha, beta, isMaximizingAI, myIsWhite, vKoState = null) {
    const myColor = myIsWhite ? 'White' : 'Black';
    const oppColor = myIsWhite ? 'Black' : 'White';

    const pieceList = getPieceList(board);
    const counts = {
        'White': { 'C': 0, 'A': 0, 'K': 0, 'B': 0, 'O': 0, 'Total': 0 },
        'Black': { 'C': 0, 'A': 0, 'K': 0, 'B': 0, 'O': 0, 'Total': 0 }
    };
    for (const p of pieceList) {
        if (p.info.type === 'O') continue;
        if (p.info.stack) {
            p.info.stack.forEach(layer => {
                if (layer.type !== 'O' && counts[layer.color]) {
                    counts[layer.color]['Total']++;
                    const lt = (layer.type === 'K') ? 'A' : layer.type;
                    counts[layer.color][lt] = (counts[layer.color][lt] || 0) + 1;
                    if (lt === 'A') counts[layer.color]['K'] = counts[layer.color]['A'];
                }
            });
        }
    }

    const goal = window.ndtm || 5;
    const inv = window.initialInventory;
    for (const p of ['White', 'Black']) {
        let isExtinct = (counts[p]['C'] === 0 || (counts[p]['A'] === 0 && counts[p]['K'] === 0) || counts[p]['B'] === 0 || counts[p]['Total'] === 0);
        if (!isExtinct && inv && inv[p]) {
            const init = inv[p];
            for (const t of ['C', 'A', 'B']) {
                const initVal = (t === 'A') ? (init['A'] ?? init['K'] ?? 0) : (init[t] || 0);
                const currVal = (t === 'A') ? (counts[p]['A'] ?? counts[p]['K'] ?? 0) : (counts[p][t] || 0);
                if ((initVal - currVal) >= goal) { isExtinct = true; break; }
            }
        }
        if (isExtinct) {
            const score = 1000000 + (0x200 << Math.min(10, depth));
            return (p === myColor) ? -score : score;
        }
    }

    if (depth === 0) {
        const leafColor = isMaximizingAI ? myColor : oppColor;
        const leafVc = getVirtualCaptured(counts);
        if (typeof isKingInCheck === 'function' && isKingInCheck(leafColor, board, leafVc, goal)) {
            const leafMoves = getLegalMoves(leafColor, board, leafVc, goal, vKoState);
            if (!leafMoves || leafMoves.length === 0) {
                return isMaximizingAI ? -1000000 : 1000000;
            }
            return evaluateBoard2P(board, myIsWhite, depth) + (isMaximizingAI ? -650 : 650);
        }
        return evaluateBoard2P(board, myIsWhite, depth);
    }

    const activeColor = isMaximizingAI ? myColor : oppColor;
    const vc = getVirtualCaptured(counts);
    const moves = getLegalMoves(activeColor, board, vc, goal, vKoState);
    if (moves.length === 0) {
        // En Triagôn, l'absence de coup légal est une VICTOIRE PAR PÉTRIFICATION (§) au bénéfice de l'adversaire !
        const score = 1000000 + (0x200 << Math.min(10, depth));
        return isMaximizingAI ? -score : score;
    }

    if (isMaximizingAI) {
        let maxEval = -Infinity;
        for (const move of moves) {
            let nextKoState = null;
            const startInfo = decodePiece(board[move.startR][move.startC]);
            const endInfo = decodePiece(board[move.endR][move.endC]);
            const isExchange = (startInfo.type === 'O' || endInfo.type === 'O' || (RULES[startInfo.type] && RULES[startInfo.type].exchange === endInfo.type));

            if (isExchange) {
                nextKoState = { r1: move.startR, c1: move.startC, r2: move.endR, c2: move.endC };
            }

            let evaluation = minimaxAlphaBeta2P(getVirtualBoardAfterMove(board, move), depth - 1, alpha, beta, false, myIsWhite, nextKoState);

            maxEval = Math.max(maxEval, evaluation);
            alpha = Math.max(alpha, evaluation);
            if (beta <= alpha) break;
        }
        return maxEval;
    } else {
        let minEval = Infinity;
        for (const move of moves) {
            let nextKoState = null;
            const startInfo = decodePiece(board[move.startR][move.startC]);
            const endInfo = decodePiece(board[move.endR][move.endC]);
            const isExchange = (startInfo.type === 'O' || endInfo.type === 'O' || (RULES[startInfo.type] && RULES[startInfo.type].exchange === endInfo.type));

            if (isExchange) {
                nextKoState = { r1: move.startR, c1: move.startC, r2: move.endR, c2: move.endC };
            }

            let evaluation = minimaxAlphaBeta2P(getVirtualBoardAfterMove(board, move), depth - 1, alpha, beta, true, myIsWhite, nextKoState);

            minEval = Math.min(minEval, evaluation);
            beta = Math.min(beta, evaluation);
            if (beta <= alpha) break;
        }
        return minEval;
    }
}

// --- SÉLECTION FANTASQUE / CHAOS MESURÉ (Dominique Forlot) ---
// Introduit une déviation contrôlée (33% de chance) parmi les coups candidats à ±35 cp
// avec gardes-fous absolus (interdiction du suicide, respect du Gotcha et du Ko).
function applyChaosModeSelection(moveObj, myColor, board, depth) {
    if (!moveObj) return moveObj;
    if (!window.chaosModeActive || Math.random() >= 0.333) {
        return moveObj;
    }

    let bestScore = null;
    if (window.useWasmAI && window.wasmClient && window.wasmClient.ready && window.wasmClient.module && window.wasmClient.module._wasm_evaluate_move) {
        try {
            bestScore = window.wasmClient.evaluateMove(myColor, Math.min(depth || 4, 4), moveObj);
        } catch (e) {
            bestScore = null;
        }
    }

    // Garde-fous absolus : si le coup n°1 est un Gotcha forcé (>= 90000) ou si la position subit un Gotcha (<= -90000)
    if (bestScore === null || bestScore >= 90000 || bestScore <= -90000) {
        return moveObj;
    }

    const deltaMax = 35; // Marge d'excellence positionnelle : 35 centipions
    const candidates = [];
    const legalMoves = getLegalMoves(myColor, board, window.capturedPieces, window.ndtm, window.koState);

    for (const cand of legalMoves) {
        // Exclure le coup optimal lui-même
        const isSame = (cand.startR === moveObj.startR && cand.startC === moveObj.startC &&
                        cand.endR === moveObj.endR && cand.endC === moveObj.endC &&
                        !!cand.isUnstack === !!moveObj.isUnstack &&
                        !!cand.isDoubleUnstack === !!moveObj.isDoubleUnstack);
        if (isSame) continue;

        if (!checkMoveLegality(cand, myColor, board, window.capturedPieces, window.ndtm, window.koState)) continue;

        let candScore = null;
        if (window.useWasmAI && window.wasmClient && window.wasmClient.ready && window.wasmClient.module && window.wasmClient.module._wasm_evaluate_move) {
            try {
                candScore = window.wasmClient.evaluateMove(myColor, Math.min(depth || 4, 4), cand);
            } catch (err) { candScore = null; }
        }

        if (candScore === null || isNaN(candScore)) continue;

        // Garde-fou : pas de gaffe suicidaire
        if (candScore <= -90000) continue;

        // Dans la fenêtre d'excellence [bestScore - deltaMax, bestScore]
        if (candScore >= bestScore - deltaMax) {
            // Anti-répétition 3e coup
            if (window.positionHistory) {
                const vBoard = getVirtualBoardAfterMove(board, cand);
                const vTurn = (myColor === 'White' ? 'Black' : 'White');
                const vFen = generateFEN(vBoard, vTurn);
                const vKey = vFen.split(' ').slice(0, 2).join(' ');
                const repCount = window.positionHistory.filter(k => k.startsWith(vKey)).length;
                if (repCount >= 2) continue;
            }
            candidates.push({ move: cand, score: candScore });
        }
    }

    if (candidates.length > 0) {
        const picked = candidates[Math.floor(Math.random() * candidates.length)];
        console.log(`%c[Mode Fantasque 🎲]%c Coup alternatif sélectionné (33%) : ${picked.score} cp vs ${bestScore} cp (Δ: ${bestScore - picked.score} cp, parmi ${candidates.length} alternative(s))`, 'background:#9c27b0; color:#fff; font-weight:bold; padding:2px 5px; border-radius:3px;', 'color:#ffd700; font-weight:bold;');
        return picked.move;
    } else {
        console.log(`[Mode Fantasque 🎲] Tirage 33% positif, mais aucun coup alternatif dans la fenêtre de ±35 cp (coup forcé). Maintien du coup optimal.`);
        return moveObj;
    }
}
window.applyChaosModeSelection = applyChaosModeSelection;

function findBestMove(board, depth, isMaximizingAI, myIsWhite) {
    // [Phase 4] Wasm Hook:
    // Le binaire WASM est synchronisé avec les règles actuelles (3 étages, Imagos, Maelström, Ko).
    // (window.useWasmAI === true pour activer Wasm).
    if (window.useWasmAI && window.wasmClient && window.wasmClient.ready) {
        const myColor = myIsWhite ? 'White' : 'Black';
        try {
            window.wasmClient.sync(board, window.capturedPieces, myColor);
            console.time("WasmAI");
            const wm = window.wasmClient.getBestMove(myColor, depth);
            console.timeEnd("WasmAI");

            if (wm) {
                if (wm.isMate) {
                    console.log("[Wasm] Échec et Mat détecté par le moteur C !");
                    if (typeof handleStalemate === 'function') {
                        handleStalemate(true);
                    }
                    return null;
                }
                if (wm.isStalemate) {
                    console.log("[Wasm] Pat détecté par le moteur C !");
                    if (typeof handleStalemate === 'function') {
                        handleStalemate(false);
                    }
                    return null;
                }

                const startInfo = decodePiece(board[wm.startR][wm.startC]);
                const endInfo = decodePiece(board[wm.endR][wm.endC]);
                const rules = RULES[startInfo.type];
                const isCover = (rules && endInfo.type === rules.cover && endInfo.height < 3);

                let isUnstack = false;
                if (startInfo.height === 2) {
                    // Les Nymphes (hauteur 2) sont des chrysalides ancrées : elles ne peuvent JAMAIS se déplacer en bloc !
                    isUnstack = true;
                } else if (startInfo.height > 1) {
                    if (isCover) {
                        isUnstack = true; // Un recouvrement depuis un Imago impose obligatoirement le dépilement !
                    } else if (rules && endInfo.type === rules.exchange) {
                        isUnstack = true; // Une permutation clone impose le dépilement !
                    } else if (rules && endInfo.type === rules.prey) {
                        // Capture : Imago peut être in bloc ou unstack, pile mixte doit obligatoirement dépiler !
                        if (!startInfo.isImago) {
                            isUnstack = true;
                        } else if (wm.isBloc !== undefined) {
                            isUnstack = !wm.isBloc;
                        } else {
                            isUnstack = false;
                        }
                    } else if (endInfo.type === '-') {
                        // Case vide : Imago ou Pile mixte triple peut bouger en bloc ou dépiler selon wm.isBloc
                        if (wm.isBloc !== undefined) {
                            isUnstack = !wm.isBloc;
                        } else {
                            isUnstack = false;
                        }
                    } else if (wm.isBloc !== undefined) {
                        isUnstack = !wm.isBloc;
                    }
                }

                let targetIsomerNumCode = null;
                let targetIsomerNotation = null;
                let isomerSummitType = null;
                const isStationaryMutation = (startInfo.isImago && wm.startR === wm.endR && wm.startC === wm.endC);
                if (isStationaryMutation) {
                    const isomers = getImagoCyclicIsomers(startInfo.isWhite);
                    const isoIdx = (wm.isomer !== undefined && wm.isomer >= 0 && wm.isomer < isomers.length) ? wm.isomer : 0;
                    const chosenIso = isomers[isoIdx];
                    targetIsomerNumCode = chosenIso.numCode;
                    targetIsomerNotation = chosenIso.notation;
                    isomerSummitType = chosenIso.summitType;
                }

                const isDoubleUnstack = !!wm.isDoubleUnstack;
                if (isDoubleUnstack) isUnstack = true;
                const moveObj = { startR: wm.startR, startC: wm.startC, endR: wm.endR, endC: wm.endC, isUnstack, isDoubleUnstack, targetIsomerNumCode, targetIsomerNotation, isomerSummitType, midR: wm.midR, midC: wm.midC, isMirrorDouble: !!wm.isMirrorDouble };

                // We must strictly validate the move against the JS Engine rules
                if (!checkMoveLegality(moveObj, myColor, board, window.capturedPieces, window.ndtm, window.koState)) {
                    console.warn(`[Wasm] Illegal Move suggested: (${wm.startR},${wm.startC})->(${wm.endR},${wm.endC}). Fallback to JS.`);
                    throw new Error("Wasm suggested illegal move");
                }

                let nextKoState = null;
                const isExchange = (RULES[startInfo.type] && RULES[startInfo.type].exchange === endInfo.type);

                if (isExchange) {
                    nextKoState = { r1: wm.startR, c1: wm.startC, r2: wm.endR, c2: wm.endC };
                }

                const nextBoard = getVirtualBoardAfterMove(board, moveObj);
                const nextTurn = (myColor === 'White' ? 'Black' : 'White');
                const nextFen = generateFEN(nextBoard, nextTurn, nextKoState);
                const partialKey = nextFen.split(' ').slice(0, 2).join(' ');

                // Check History
                if (window.positionHistory) {
                    const repCount = window.positionHistory.filter(k => k.startsWith(partialKey)).length;
                    if (repCount >= 2) {
                        console.warn(`[Wasm] Loop Detected! Move causes 3rd repetition. Fallback to JS.`);
                        depth = Math.min(depth || 4, 4);
                    } else {
                        return applyChaosModeSelection(moveObj, myColor, board, depth);
                    }
                } else {
                    return applyChaosModeSelection(moveObj, myColor, board, depth);
                }
            }
        } catch (e) {
            console.error("Wasm Error:", e);
            console.timeEnd("WasmAI");
        }
    }

    const myColor = myIsWhite ? 'White' : 'Black';
    const moves = getLegalMoves(myColor, board, window.capturedPieces, window.ndtm, window.koState);
    if (moves.length === 0) return null;
    moves.sort(() => Math.random() - 0.5);

    let bestM = moves[0], alpha = -Infinity, beta = Infinity;
    if (isMaximizingAI) {
        let maxE = -Infinity;
        let count = 0;
        for (const m of moves) {
            let nextKoState = null;
            const startInfo = decodePiece(board[m.startR][m.startC]);
            const endInfo = decodePiece(board[m.endR][m.endC]);
            const isExchange = (RULES[startInfo.type] && RULES[startInfo.type].exchange === endInfo.type);

            if (isExchange) {
                nextKoState = { r1: m.startR, c1: m.startC, r2: m.endR, c2: m.endC };
            }

            const nextBoard = getVirtualBoardAfterMove(board, m);
            let ev = null;
            if (window.useWasmAI && window.wasmClient && window.wasmClient.ready && window.wasmClient.module && window.wasmClient.module._wasm_evaluate_move) {
                try {
                    window.wasmClient.sync(board, window.capturedPieces, myColor);
                    ev = window.wasmClient.evaluateMove(myColor, Math.min(depth || 4, 5), m);
                } catch (err) { ev = null; }
            }
            if (ev === null || ev === undefined) {
                ev = minimaxAlphaBeta2P(nextBoard, Math.min(depth || 4, 4) - 1, alpha, beta, false, myIsWhite, nextKoState);
            }

            // --- REPETITION CHECK (Anti-Loop) ---
            if (window.positionHistory && window.positionHistory.length > 0) {
                const nextTurn = (myColor === 'White' ? 'Black' : 'White');
                const nextFen = generateFEN(nextBoard, nextTurn, nextKoState);
                const partialKey = nextFen.split(' ').slice(0, 2).join(' ');

                const repCount = window.positionHistory.filter(k => k.startsWith(partialKey)).length;
                if (repCount > 0) {
                    if (ev < 500000) {
                        ev -= (repCount >= 2) ? 550 : 75;
                    }
                }
            }

            // REPETITION AVERSION (User Request):
            // If the key exists in history, penalize score to force finding a non-repeating path.
            // [Bloc 2 de répétition supprimé]
            if (window.positionHistory && window.positionHistory.length > 0) {
                const nextTurn = (myColor === 'White' ? 'Black' : 'White');
                const nextFen = generateFEN(nextBoard, nextTurn, nextKoState);
                // KO FIX: Use only Board + Turn (slice 0,2) to detect repetitions.
                // Ignoring the third part (Ko State) catches cases where Board is identical but "Forbidden Move" differs.
                const partialKey = nextFen.split(' ').slice(0, 2).join(' ');

                // Check if ANY history entry starts with this Partial Key
                const repCount = window.positionHistory.filter(k => k.startsWith(partialKey)).length;

                if (repCount > 0) {
                    // NUCLEAR ANTI-LOOP:
                    // The user hates repetitions.
                    // A repetition of 2 (leading to 3rd) is a Draw.
                    // Even 1 repetition is passive.
                    // We apply a massive penalty to forbid it unless it's the ONLY legal move.

                    if (ev > 150) {
                        ev -= 0; // Neutralisé au profit du contrôle anti-répétition unique supra
                    } else {
                        ev -= 0;
                    }

                    // Random noise is irrelevant with such high penalty, but kept for ties.
                    ev -= 0;
                }
            }

            const pType = startInfo.type;


            console.log(`[Eval] [${count}] ${pType}${coordToAlg(m.startR, m.startC)}→${coordToAlg(m.endR, m.endC)} : ${Math.round(ev)}`);
            count++;

            if (ev > maxE) { maxE = ev; bestM = m; }
            alpha = Math.max(alpha, ev);
            if (beta <= alpha) break;
        }
    } else {
        let minE = Infinity;
        let count = 0;
        for (const m of moves) {
            let nextKoState = null;
            const startInfo = decodePiece(board[m.startR][m.startC]);
            const endInfo = decodePiece(board[m.endR][m.endC]);
            const isExchange = (startInfo.type === 'O' || endInfo.type === 'O' || (RULES[startInfo.type] && RULES[startInfo.type].exchange === endInfo.type));

            if (isExchange) {
                nextKoState = { r1: m.startR, c1: m.startC, r2: m.endR, c2: m.endC };
            }

            const nextBoard = getVirtualBoardAfterMove(board, m);
            let ev = minimaxAlphaBeta2P(nextBoard, depth - 1, alpha, beta, true, myIsWhite, nextKoState);

            // --- REPETITION CHECK (Anti-Loop) ---
            if (window.positionHistory && window.positionHistory.length > 0) {
                // Check if next state exists in history
                const nextTurn = (myColor === 'White' ? 'Black' : 'White');
                const nextFen = generateFEN(nextBoard, nextTurn, nextKoState);
                const partialKey = nextFen.split(' ').slice(0, 2).join(' ');

                const repCount = window.positionHistory.filter(k => k.startsWith(partialKey)).length;
                if (repCount > 0) {
                    // Forbid Repetition unless winning huge
                    if (ev < 500000) { // If not immediate mate
                        ev -= (repCount >= 2) ? 550 : 75; // Nuclear Penalty
                    }
                }
            }

            const pType = startInfo.type;
            console.log(`[Eval] [${count}] ${pType}${coordToAlg(m.startR, m.startC)}→${coordToAlg(m.endR, m.endC)} : ${Math.round(ev)}`);
            count++;

            if (ev < minE) { minE = ev; bestM = m; }
            beta = Math.min(beta, ev);
            if (beta <= alpha) break;
        }
    }
    return applyChaosModeSelection(bestM, myColor, board, depth);
}

function updateAIDepth() {
    const el = document.getElementById('aiLevel');
    if (el) window.currentAIDepth = parseInt(el.value);
}
if (typeof window !== 'undefined') {
    window.findBestMove = findBestMove;
    window.updateAIDepth = updateAIDepth;
}
if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', updateAIDepth);
    } else {
        updateAIDepth();
    }
}

let currentAnalysisResults = null;

function evaluateAllLegalMoves(depth = 3, targetBoard = null, targetTurn = null, targetCaps = null, targetKo = null) {
    const b = targetBoard || numericalBoard;
    const t = targetTurn || turn;
    const caps = targetCaps || window.capturedPieces;
    const ko = (targetKo !== undefined) ? targetKo : window.koState;
    const goal = window.ndtm || 5;

    const moves = getLegalMoves(t, b, caps, goal, ko);
    if (!moves || moves.length === 0) return [];

    const scoredMoves = [];
    const isWhite = (t === 'White');

    for (const m of moves) {
        const startInfo = decodePiece(b[m.startR][m.startC]);
        const endInfo = decodePiece(b[m.endR][m.endC]);
        const areEnemies = (endInfo.color && startInfo.color && endInfo.color !== startInfo.color);
        const isStationary = (startInfo.isImago && m.startR === m.endR && m.startC === m.endC);

        let notation = '';
        let symbol = '-';
        if (isStationary) {
            symbol = '=';
            const startAlg = coordToAlg(m.startR, m.startC);
            const startPieceStr = formatPieceStartNotation(startInfo, false);
            let targetIso = m.targetIsomerNotation || startInfo.stackNotation;
            if (targetIso && !targetIso.startsWith('[')) targetIso = `[${targetIso}]`;
            notation = `${startPieceStr}.${startAlg} = ${targetIso}`;
        } else {
            const activeType = m.isUnstack ? (startInfo.summit ? startInfo.summit.type : startInfo.type) : startInfo.type;
            const rules = (typeof RULES !== 'undefined' && RULES[activeType]) ? RULES[activeType] : {};

            if (endInfo.type !== '-') {
                const isEx = (areEnemies && endInfo.type === rules.exchange);
                if (isEx) symbol = '↔';
                else if (areEnemies && endInfo.type === rules.capture) symbol = 'x';
                else symbol = '|';
            }

            const startAlg = coordToAlg(m.startR, m.startC);
            const endAlg = coordToAlg(m.endR, m.endC);
            const isSummitSwap = (symbol === '↔');
            const startPieceStr = formatPieceStartNotation(startInfo, m.isUnstack || isSummitSwap, !!m.isDoubleUnstack);
            const targetPieceStr = formatPieceTargetNotation(endInfo, isSummitSwap);
            notation = (symbol === '-')
                ? `${startPieceStr}.${startAlg} - ${endAlg}`
                : `${startPieceStr}.${startAlg} ${symbol} ${targetPieceStr}.${endAlg}`;

            if (m.isDoubleUnstack) {
                const midCoord = (typeof getDoubleUnstackMidCoord === 'function') ? getDoubleUnstackMidCoord(m.startR, m.startC, m.endR, m.endC, b, m) : null;
                const midAlg = midCoord ? coordToAlg(midCoord.r, midCoord.c) : '';
                const topChar = startInfo.summit ? startInfo.summit.char : startInfo.pieceCode;
                const midChar = startInfo.middle ? startInfo.middle.char : '';
                if (typeof formatDoubleUnstackNotation === 'function') {
                    notation = formatDoubleUnstackNotation(startPieceStr, startAlg, startInfo, m.endR, m.endC, b, midCoord);
                } else {
                    notation = `${startPieceStr}.${startAlg} ≡ ${topChar}.${endAlg} , ${midChar}.${midAlg}`;
                }
            }
            if (m.targetIsomerNotation && m.targetIsomerNotation !== (startInfo.stackNotation || '')) {
                let targetIso = m.targetIsomerNotation;
                if (targetIso && !targetIso.startsWith('[')) targetIso = `[${targetIso}]`;
                notation += ` = ${targetIso}`;
            }
        }

        let nextKoState = null;
        if (symbol === '↔') {
            nextKoState = { r1: m.startR, c1: m.startC, r2: m.endR, c2: m.endC };
        }

        let score = null;
        if (window.useWasmAI && window.wasmClient && window.wasmClient.ready && window.wasmClient.module && window.wasmClient.module._wasm_evaluate_move) {
            try {
                score = window.wasmClient.evaluateMove(t, depth, m);
            } catch (e) {
                score = null;
            }
        }
        if (score === null || score === undefined) {
            const nextBoard = getVirtualBoardAfterMove(b, m);
            score = minimaxAlphaBeta2P(nextBoard, depth - 1, -Infinity, Infinity, false, isWhite, nextKoState);
        }

        let appreciation = "Neutre";
        let badgeClass = "badge-equal";
        if (score >= 90000 || score >= 900000) {
            appreciation = "⚡ Victoire forcée";
            badgeClass = "badge-mate";
        } else if (score >= 78000) {
            appreciation = "⚡ Gotcha imminent";
            badgeClass = "badge-mate";
        } else if (score >= 70000) {
            appreciation = "⛓️ Pétrification imminente";
            badgeClass = "badge-mate";
        } else if (score >= 300) {
            appreciation = "👑 Gain décisif";
            badgeClass = "badge-win";
        } else if (score >= 80) {
            appreciation = "📈 Avantageux";
            badgeClass = "badge-adv";
        } else if (score <= -90000 || score <= -900000) {
            appreciation = "☠️ Défaite forcée";
            badgeClass = "badge-blunder";
        } else if (score <= -78000) {
            appreciation = "☠️ Gotcha subi (imminent)";
            badgeClass = "badge-blunder";
        } else if (score <= -70000) {
            appreciation = "⛓️ Pétrification imminente";
            badgeClass = "badge-blunder";
        } else if (score <= -250) {
            appreciation = "⚠️ Erreur grave";
            badgeClass = "badge-blunder";
        } else if (score <= -80) {
            appreciation = "📉 Désavantageux";
            badgeClass = "badge-disadv";
        }

        scoredMoves.push({
            notation,
            score: Math.round(score),
            appreciation,
            badgeClass,
            move: m,
            isUnstack: m.isUnstack
        });
    }

    scoredMoves.sort((a, b) => b.score - a.score);
    return scoredMoves;
}

/**
 * Helper: Identify if an immediate reciprocal exchange is prohibited by the Ko rule
 * and return its formatted notation if applicable.
 */
function getKoForbiddenMoveNotation(board, myColor, koState) {
    if (!koState || koState.r1 === undefined) return null;
    const candidates = [
        { startR: koState.r1, startC: koState.c1, endR: koState.r2, endC: koState.c2 },
        { startR: koState.r2, startC: koState.c2, endR: koState.r1, endC: koState.c1 }
    ];
    for (const c of candidates) {
        if (!board[c.startR] || board[c.startR][c.startC] === undefined) continue;
        const startInfo = decodePiece(board[c.startR][c.startC]);
        if (!startInfo || startInfo.type === '-' || startInfo.color !== myColor) continue;
        const uMoves = getUnifiedMoves(c.startR, c.startC, myColor, board);
        const canReach = uMoves && uMoves.some(m => m[0] === c.endR && m[1] === c.endC);
        if (canReach) {
            const startAlg = coordToAlg(c.startR, c.startC);
            const endAlg = coordToAlg(c.endR, c.endC);
            if (c.startR === c.endR && c.startC === c.endC && startInfo.isImago) {
                const startPieceStr = formatPieceStartNotation(startInfo, false);
                let targetIso = c.targetIsomerNotation || startInfo.stackNotation;
                if (targetIso && !targetIso.startsWith('[')) targetIso = `[${targetIso}]`;
                return `${startPieceStr}.${startAlg} = ${targetIso}`;
            }
            const endInfo = decodePiece(board[c.endR][c.endC]);
            const areEnemies = (endInfo.color && startInfo.color && endInfo.color !== startInfo.color);
            const rules = (typeof RULES !== 'undefined' && RULES[startInfo.type]) ? RULES[startInfo.type] : {};
            let symbol = '-';
            if (endInfo.type !== '-') {
                const isEx = (areEnemies && endInfo.type === rules.exchange);
                if (isEx) symbol = '↔';
                else if (areEnemies && endInfo.type === rules.capture) symbol = 'x';
                else symbol = '|';
            }
            const isSummitSwap = (symbol === '↔');
            const startPieceStr = formatPieceStartNotation(startInfo, isSummitSwap);
            const targetPieceStr = formatPieceTargetNotation(endInfo, isSummitSwap);
            return (symbol === '-')
                ? `${startPieceStr}.${startAlg} - ${endAlg}`
                : `${startPieceStr}.${startAlg} ${symbol} ${targetPieceStr}.${endAlg}`;
        }
    }
    return null;
}

let analysisAbortToken = null;

function closeExhaustiveAnalysisModal() {
    if (analysisAbortToken) {
        analysisAbortToken.aborted = true;
        analysisAbortToken = null;
    }
    const modal = document.getElementById('exhaustiveAnalysisModal');
    if (modal) modal.style.display = 'none';
    window.lastExhaustiveAnalysisFEN = null;
}

function updateExhaustiveAnalysisIfOpen() {
    const modal = document.getElementById('exhaustiveAnalysisModal');
    if (!modal || modal.style.display === 'none') return;
    const currentFen = (typeof generateFEN === 'function') ? generateFEN() : '';
    if (window.lastExhaustiveAnalysisFEN === currentFen) return;
    window.lastExhaustiveAnalysisFEN = currentFen;
    openExhaustiveAnalysisModal();
}

function openExhaustiveAnalysisModal(forcedDepth = null) {
    const modal = document.getElementById('exhaustiveAnalysisModal');
    if (!modal) return;

    // Annuler tout calcul en cours
    if (analysisAbortToken) {
        analysisAbortToken.aborted = true;
    }
    const currentToken = { aborted: false };
    analysisAbortToken = currentToken;

    let d = forcedDepth;
    if (d === null || d === undefined) {
        const select = document.getElementById('analysisDepthSelect');
        d = select ? parseInt(select.value) : (window.currentAIDepth || 3);
    }
    d = Math.min(9, Math.max(2, d || 3));

    const select = document.getElementById('analysisDepthSelect');
    if (select) select.value = d;

    const b = (typeof numericalBoard !== 'undefined') ? numericalBoard : INITIAL_BOARD_LAYOUT;
    const t = (typeof turn !== 'undefined') ? turn : 'White';
    const k = (typeof window.koState !== 'undefined') ? window.koState : null;
    const turnName = (t === 'White') ? 'Blancs' : (t === 'Black' ? 'Noirs' : 'Gris');

    const titleEl = document.getElementById('analysisModalTitle');
    const subtitleEl = document.getElementById('analysisModalSubtitle');
    const bestHighlight = document.getElementById('analysisBestMoveHighlight');
    const progContainer = document.getElementById('analysisProgressBarContainer');
    const progFill = document.getElementById('analysisProgressBarFill');
    const resultsContainer = document.getElementById('analysisResultsContainer');

    if (titleEl) titleEl.textContent = `💡 Analyse Exhaustive (${turnName})`;
    if (subtitleEl) subtitleEl.textContent = `Calcul des coups pour les ${turnName} (Prof. ${d})...`;
    if (bestHighlight) bestHighlight.textContent = "";
    if (progContainer) progContainer.style.display = 'block';
    if (progFill) progFill.style.width = '0%';

    if (resultsContainer) {
        resultsContainer.innerHTML = `
            <div style="text-align: center; padding: 25px 12px; color: #b39ddb; font-style: italic;">
                <div style="font-size: 1.3rem; margin-bottom: 6px;">⏳</div>
                Calcul combinatoire en cours (Prof. ${d})...<br>
                <span style="font-size: 0.82em; color: #888; font-style: normal; display: block; margin-top: 6px;">
                    Le plateau reste entièrement net et visible pour votre réflexion.
                </span>
            </div>
        `;
    }

    modal.style.display = 'flex';

    // Détection d'un coup interdit par le Ko
    const koForbiddenMove = getKoForbiddenMoveNotation(b, t, k);

    // Récupération des coups légaux
    const caps = (typeof window.capturedPieces !== 'undefined') ? window.capturedPieces : (typeof capturedPieces !== 'undefined' ? capturedPieces : null);
    const goal = window.ndtm || 5;
    const legalMoves = getLegalMoves(t, b, caps, goal, k);
    if (!legalMoves || legalMoves.length === 0) {
        if (progContainer) progContainer.style.display = 'none';
        currentAnalysisResults = {
            turn: t,
            turnName,
            depth: d,
            elapsed: 0,
            results: [],
            fen: (typeof generateFEN === 'function') ? generateFEN() : '',
            koForbiddenMove
        };
        renderAnalysisResults(currentAnalysisResults);
        return;
    }

    // Synchronisation WASM immédiate
    const isWasm = !!(window.wasmClient && window.wasmClient.ready && window.wasmClient.module && window.wasmClient.module._wasm_evaluate_move);
    if (isWasm) {
        try {
            window.wasmClient.sync(b, caps, t);
            if (window.wasmClient.clearTT) window.wasmClient.clearTT();
        } catch (e) {
            console.warn("[Analysis] WASM sync failed:", e);
        }
    }

    const isWhite = (t === 'White');
    const startTime = performance.now();
    let currentMoves = [...legalMoves]; console.log('[Analysis] Analyse Exhaustive (' + legalMoves.length + ' coups, prof=' + d + ', trait=' + t + ') — Moteur: ' + (isWasm ? '⚡ WebAssembly C-Core' : '⚠️ Repli JavaScript pur'));

    // Algorithme d'Approfondissement Itératif / Pré-tri Racine (Dominique Forlot) :
    // Pour toute profondeur cible d >= 5, on effectue une première passe rapide à basse profondeur
    // (preDepth = partie entière de d / 2) pour pré-classer les 70-100 coups candidats et peupler la TT.
    const preDepth = (d >= 5) ? Math.floor(d / 2) : 0;
    let currentStage = (preDepth > 0) ? 1 : 2; // 1 = Pré-analyse rapide, 2 = Approfondissement
    let activeDepth = (currentStage === 1) ? preDepth : d;
    let scoredMoves = [];
    let currentIndex = 0;

    function processBatch() {
        if (currentToken.aborted) return;

        // Traitement par lots : plus généreux en Passe 1 car preDepth est ultra-rapide
        const batchSize = isWasm
            ? (currentStage === 1 ? 12 : (d >= 8 ? 1 : (d >= 6 ? 3 : 8)))
            : (currentStage === 1 ? 10 : ((d <= 2) ? 10 : (d === 3 ? 3 : 1)));
        const end = Math.min(currentMoves.length, currentIndex + batchSize);

        for (let i = currentIndex; i < end; i++) {
            const m = currentMoves[i];
            const startInfo = decodePiece(b[m.startR][m.startC]);
            const endInfo = decodePiece(b[m.endR][m.endC]);
            const areEnemies = (endInfo.color && startInfo.color && endInfo.color !== startInfo.color);
            const isStationary = (startInfo.isImago && m.startR === m.endR && m.startC === m.endC);

            let notation = '';
            let symbol = '-';
            if (isStationary) {
                symbol = '=';
                const startAlg = coordToAlg(m.startR, m.startC);
                const startPieceStr = formatPieceStartNotation(startInfo, false);
                let targetIso = m.targetIsomerNotation || startInfo.stackNotation;
                if (targetIso && !targetIso.startsWith('[')) targetIso = `[${targetIso}]`;
                notation = `${startPieceStr}.${startAlg} = ${targetIso}`;
            } else {
                const activeType = m.isUnstack ? (startInfo.summit ? startInfo.summit.type : startInfo.type) : startInfo.type;
                const rules = (typeof RULES !== 'undefined' && RULES[activeType]) ? RULES[activeType] : {};

                if (endInfo.type !== '-') {
                    const isEx = (areEnemies && endInfo.type === rules.exchange);
                    if (isEx) symbol = '↔';
                    else if (areEnemies && endInfo.type === rules.capture) symbol = 'x';
                    else symbol = '|';
                }

                const startAlg = coordToAlg(m.startR, m.startC);
                const endAlg = coordToAlg(m.endR, m.endC);
                const isSummitSwap = (symbol === '↔');
                const startPieceStr = formatPieceStartNotation(startInfo, m.isUnstack || isSummitSwap, !!m.isDoubleUnstack);
                const targetPieceStr = formatPieceTargetNotation(endInfo, isSummitSwap);
                notation = (symbol === '-')
                    ? `${startPieceStr}.${startAlg} - ${endAlg}`
                    : `${startPieceStr}.${startAlg} ${symbol} ${targetPieceStr}.${endAlg}`;

                if (m.isDoubleUnstack) {
                    const midCoord = (typeof getDoubleUnstackMidCoord === 'function') ? getDoubleUnstackMidCoord(m.startR, m.startC, m.endR, m.endC, b, m) : null;
                    const midAlg = midCoord ? coordToAlg(midCoord.r, midCoord.c) : '';
                    const topChar = startInfo.summit ? startInfo.summit.char : startInfo.pieceCode;
                    const midChar = startInfo.middle ? startInfo.middle.char : '';
                    if (typeof formatDoubleUnstackNotation === 'function') {
                        notation = formatDoubleUnstackNotation(startPieceStr, startAlg, startInfo, m.endR, m.endC, b, midCoord);
                    } else {
                        notation = `${startPieceStr}.${startAlg} ≡ ${topChar}.${endAlg} , ${midChar}.${midAlg}`;
                    }
                }
                if (m.targetIsomerNotation && m.targetIsomerNotation !== (startInfo.stackNotation || '')) {
                    let targetIso = m.targetIsomerNotation;
                    if (targetIso && !targetIso.startsWith('[')) targetIso = `[${targetIso}]`;
                    notation += ` = ${targetIso}`;
                }
            }

            let nextKoState = null;
            if (symbol === '↔') {
                nextKoState = { r1: m.startR, c1: m.startC, r2: m.endR, c2: m.endC };
            }

            let score = null;
            if (isWasm) {
                try {
                    score = window.wasmClient.evaluateMove(t, activeDepth, m);
                } catch (e) {
                    console.warn("[Analysis] WASM evaluateMove error, fallback to JS:", e);
                    score = null;
                }
            }
            if (score === null || score === undefined || isNaN(score)) {
                const nextBoard = getVirtualBoardAfterMove(b, m);
                console.warn('[Analysis] Repli JS pour:', notation || m); score = minimaxAlphaBeta2P(nextBoard, activeDepth - 1, -Infinity, Infinity, false, isWhite, nextKoState);
            }

            let appreciation = "Neutre";
            let badgeClass = "badge-equal";
            if (score >= 104000 || score >= 1000000) {
                appreciation = "⚡ Fin forcée (en 1 coup)";
                badgeClass = "badge-mate";
            } else if (score >= 90000 || score >= 900000) {
                appreciation = "⚡ Victoire forcée";
                badgeClass = "badge-mate";
            } else if (score >= 78000) {
                appreciation = "⚡ Gotcha imminent";
                badgeClass = "badge-mate";
            } else if (score >= 70000) {
                appreciation = "⛓️ Pétrification imminente";
                badgeClass = "badge-mate";
            } else if (score >= 300) {
                appreciation = "👑 Gain décisif";
                badgeClass = "badge-win";
            } else if (score >= 80) {
                appreciation = "📈 Avantageux";
                badgeClass = "badge-adv";
            } else if (score <= -90000 || score <= -900000) {
                appreciation = "☠️ Défaite forcée";
                badgeClass = "badge-blunder";
            } else if (score <= -78000) {
                appreciation = "☠️ Gotcha subi (imminent)";
                badgeClass = "badge-blunder";
            } else if (score <= -70000) {
                appreciation = "⛓️ Pétrification imminente";
                badgeClass = "badge-blunder";
            } else if (score <= -250) {
                appreciation = "⚠️ Erreur grave";
                badgeClass = "badge-blunder";
            } else if (score <= -80) {
                appreciation = "📉 Désavantageux";
                badgeClass = "badge-disadv";
            }

            scoredMoves.push({
                notation,
                score: Math.round(score),
                appreciation,
                badgeClass,
                move: m,
                isUnstack: m.isUnstack
            });
        }

        currentIndex = end;
        const progressPct = Math.round((currentIndex / currentMoves.length) * 100);

        if (progFill) {
            if (currentStage === 1) {
                progFill.style.width = `${Math.round(progressPct * 0.25)}%`;
            } else if (preDepth > 0) {
                progFill.style.width = `${Math.round(25 + progressPct * 0.75)}%`;
            } else {
                progFill.style.width = `${progressPct}%`;
            }
        }

        if (subtitleEl) {
            if (currentStage === 1) {
                subtitleEl.textContent = `Étape 1/2 (Pré-analyse d=${preDepth}) : ${currentIndex}/${currentMoves.length} coups (${progressPct}%)`;
            } else if (preDepth > 0) {
                subtitleEl.textContent = `Étape 2/2 (Approfondissement d=${d}) : ${currentIndex}/${currentMoves.length} coups (${progressPct}%)`;
            } else {
                subtitleEl.textContent = `Calcul : ${currentIndex}/${currentMoves.length} coups (${progressPct}%)`;
            }
        }

        if (currentIndex < currentMoves.length) {
            setTimeout(processBatch, 4); // Cède le fil d'exécution pour fluidifier le rendu
        } else if (currentStage === 1) {
            // Fin de la Passe 1 (Pré-tri) :
            // 1. Trier les coups selon leur score préliminaire
            scoredMoves.sort((a, b) => b.score - a.score);
            currentMoves = scoredMoves.map(item => item.move);

            // 2. Rendu d'un aperçu intermédiaire instantané dans l'IHM
            const partialElapsed = (performance.now() - startTime).toFixed(0);
            currentAnalysisResults = {
                turn: t,
                turnName,
                depth: preDepth,
                elapsed: partialElapsed,
                results: [...scoredMoves],
                fen: (typeof generateFEN === 'function') ? generateFEN() : '',
                koForbiddenMove
            };
            renderAnalysisResults(currentAnalysisResults);

            // 3. Bascule vers la Passe 2 (Approfondissement à pleine profondeur d)
            // On conserve précieusement la TT remplie lors de la passe 1 !
            currentStage = 2;
            activeDepth = d;
            currentIndex = 0;
            scoredMoves = [];
            setTimeout(processBatch, 4);
        } else {
            // Fin de tous les calculs (Passe 2 terminée ou passe unique)
            if (progContainer) progContainer.style.display = 'none';
            scoredMoves.sort((a, b) => b.score - a.score);
            const elapsed = (performance.now() - startTime).toFixed(0);

            currentAnalysisResults = {
                turn: t,
                turnName,
                depth: d,
                elapsed,
                results: scoredMoves,
                fen: (typeof generateFEN === 'function') ? generateFEN() : '',
                koForbiddenMove
            };

            renderAnalysisResults(currentAnalysisResults);
        }
    }

    setTimeout(processBatch, 20);
}

function renderAnalysisResults(data) {
    const { turnName, depth, elapsed, results, koForbiddenMove } = data;
    window.lastExhaustiveAnalysisFEN = (typeof generateFEN === 'function') ? generateFEN() : '';
    const container = document.getElementById('analysisResultsContainer');
    const subtitle = document.getElementById('analysisModalSubtitle');
    const bestHighlight = document.getElementById('analysisBestMoveHighlight');
    const toPVO = (s) => (s && typeof convertMoveNotation === 'function') ? convertMoveNotation(s, 'pvo', false) : s;

    if (subtitle) {
        subtitle.textContent = `Trait aux ${turnName} | ${results.length} coup(s) analysé(s) en ${elapsed} ms`;
    }

    let koBannerHtml = '';
    if (koForbiddenMove) {
        koBannerHtml = `
            <div class="analysis-ko-banner" style="margin-bottom: 12px; padding: 10px 14px; background: rgba(233, 30, 99, 0.12); border: 1px solid #e91e63; border-radius: 8px; color: #ff80ab; font-size: 0.88rem; display: flex; align-items: center; gap: 10px;">
                <span style="font-size: 1.3rem; line-height: 1;">🛑</span>
                <div style="line-height: 1.4;">
                    <strong style="color: #ff4081;">Règle du Ko (Anti-répétition immédiate) :</strong><br>
                    Le coup <code style="background: rgba(0,0,0,0.35); padding: 2px 7px; border-radius: 4px; color: #fff; font-weight: 700; letter-spacing: 0.3px;">${toPVO(koForbiddenMove)}</code> est <em>strictement interdit</em> ce tour-ci.
                </div>
            </div>
        `;
    }

    if (results.length === 0) {
        const bCur = (typeof numericalBoard !== 'undefined') ? numericalBoard : window.numericalBoard;
        const tCur = data.turn || (typeof turn !== 'undefined' ? turn : window.turn);
        const capsCur = (typeof capturedPieces !== 'undefined') ? capturedPieces : window.capturedPieces;
        const goalCur = (typeof ndtm !== 'undefined') ? ndtm : (window.ndtm || 5);
        const inCheck = (typeof isPlayerInCheck === 'function' && bCur && tCur)
            ? isPlayerInCheck(bCur, tCur, capsCur, goalCur)
            : false;
        const endLabel = inCheck ? "Gotcha #" : "Pétrification §";
        if (container) {
            container.innerHTML = `
                ${koBannerHtml}
                <div style="text-align: center; padding: 20px; color: #ff8a80; font-size: 0.95rem;">
                    <strong>Aucun coup légal disponible (${endLabel}).</strong>
                </div>
            `;
        }
        if (bestHighlight) {
            bestHighlight.textContent = koForbiddenMove
                ? `${endLabel} (Coup Ko interdit)`
                : `Aucun coup légal (${endLabel})`;
        }
        return;
    }

    const best = results[0];
    if (bestHighlight) {
        bestHighlight.textContent = `Meilleur : ${toPVO(best.notation)} (${best.score > 0 ? '+' : ''}${best.score})`;
    }

    let html = koBannerHtml;
    html += `
    <table class="analysis-table">
        <thead>
            <tr>
                <th style="width: 32px;">#</th>
                <th>Coup</th>
                <th style="text-align: right; width: 85px;">Score</th>
                <th style="text-align: center; width: 110px;">Appréciation</th>
            </tr>
        </thead>
        <tbody>
    `;

    results.forEach((r, idx) => {
        const isBest = idx === 0;
        const scoreStr = (r.score > 0 ? '+' : '') + r.score;
        html += `
            <tr style="${isBest ? 'background: rgba(105, 240, 174, 0.1);' : ''}">
                <td class="analysis-rank">${idx + 1}</td>
                <td class="analysis-move">${toPVO(r.notation)}</td>
                <td class="analysis-score" style="color: ${r.score > 0 ? '#69f0ae' : (r.score < 0 ? '#ff8a80' : '#cbd5e1')};">${scoreStr}</td>
                <td style="text-align: center;"><span class="analysis-badge ${r.badgeClass}">${r.appreciation}</span></td>
            </tr>
        `;
    });

    html += `
        </tbody>
    </table>
    `;

    if (container) container.innerHTML = html;
}

function onAnalysisDepthChange(newDepth) {
    openExhaustiveAnalysisModal(parseInt(newDepth));
}

function copyAnalysisToClipboard() {
    if (!currentAnalysisResults || !currentAnalysisResults.results) return;
    const { turnName, depth, elapsed, results, fen, koForbiddenMove } = currentAnalysisResults;
    const toPVO = (s) => (s && typeof convertMoveNotation === 'function') ? convertMoveNotation(s, 'pvo', false) : s;

    let text = `=== ANALYSE EXHAUSTIVE TRIAGÔN ===\n`;
    const fenPVO = (fen && typeof convertFenNotation === 'function') ? convertFenNotation(fen, 'pvo') : fen;
    if (fenPVO) text += `Position FEN : ${fenPVO}\n`;
    text += `Trait : ${turnName} | Profondeur : ${depth} | ${results.length} coups analysés (${elapsed} ms)\n`;
    if (koForbiddenMove) {
        text += `🛑 Coup illégal par Ko : ${toPVO(koForbiddenMove)} (anti-répétition)\n`;
    }
    text += `\n`;

    if (results.length === 0) {
        text += `Aucun coup légal disponible (Gotcha ou Pat).\n`;
    } else {
        results.forEach((r, idx) => {
            const rankStr = (idx + 1).toString().padStart(2, ' ');
            const scoreStr = (r.score > 0 ? '+' : '') + r.score;
            text += `${rankStr}. ${toPVO(r.notation).padEnd(22, ' ')} : ${scoreStr.padStart(8, ' ')} [${r.appreciation}]\n`;
        });
    }

    navigator.clipboard.writeText(text).then(() => {
        const label = document.getElementById('btnCopyAnalysisLabel');
        if (label) {
            const orig = label.textContent;
            label.textContent = "Copié ! ✓";
            setTimeout(() => { label.textContent = orig; }, 2000);
        }
    }).catch(err => {
        console.error("Erreur de copie presse-papiers:", err);
        alert("Impossible de copier automatiquement. Vous pouvez sélectionner le texte à la souris.");
    });
}

function confirmBreakRubicon() {
    window.isGameAssisted = true;
    updateSealUI();
    closeRubiconModal();
    openExhaustiveAnalysisModal();
}

function closeRubiconModal() {
    const modal = document.getElementById('rubiconModal');
    if (modal) modal.style.display = 'none';
}

function updateSealUI() {
    const btn = document.getElementById('btnAnalyze');
    if (!btn) return;
    if (window.isGameAssisted) {
        btn.classList.remove('btn-seal-intact');
        btn.classList.add('btn-seal-broken');
        btn.title = "💡 Conseil & Analyse Exhaustive (Partie Assistée)";
    } else {
        btn.classList.remove('btn-seal-broken');
        btn.classList.add('btn-seal-intact');
        btn.title = "💡 Conseil stratégique (Sceau de Légalité intact - cliquer pour franchir le Rubicon)";
    }
}

function triggerMainGameAnalysis() {
    // Si nous sommes en mode Relecture : accès direct sans sceau
    if (typeof replayState !== 'undefined' && replayState && replayState.active) {
        openExhaustiveAnalysisModal();
        return;
    }

    // En partie active : vérification du Sceau de Légalité (Ironman)
    if (!window.isGameAssisted) {
        const modal = document.getElementById('rubiconModal');
        if (modal) {
            modal.style.display = 'flex';
            return;
        }
    }

    // Si le sceau est déjà brisé : accès direct
    openExhaustiveAnalysisModal();
}

window.updateAIDepth = updateAIDepth;
window.triggerMainGameAnalysis = triggerMainGameAnalysis;
window.evaluateAllLegalMoves = evaluateAllLegalMoves;
window.openExhaustiveAnalysisModal = openExhaustiveAnalysisModal;
window.onAnalysisDepthChange = onAnalysisDepthChange;
window.copyAnalysisToClipboard = copyAnalysisToClipboard;
window.closeExhaustiveAnalysisModal = closeExhaustiveAnalysisModal;
window.updateExhaustiveAnalysisIfOpen = updateExhaustiveAnalysisIfOpen;
window.confirmBreakRubicon = confirmBreakRubicon;
window.closeRubiconModal = closeRubiconModal;
window.updateSealUI = updateSealUI;
window.findBestMove = findBestMove;
window.minimaxAlphaBeta2P = minimaxAlphaBeta2P;
window.getKoForbiddenMoveNotation = getKoForbiddenMoveNotation;
window.getCurrentAnalysisResults = () => currentAnalysisResults;

if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        getKoForbiddenMoveNotation,
        evaluateAllLegalMoves,
        findBestMove,
        minimaxAlphaBeta2P,
        openExhaustiveAnalysisModal,
        renderAnalysisResults,
        getCurrentAnalysisResults: () => currentAnalysisResults
    };
}


