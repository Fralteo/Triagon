/* ==========================================================================
   TRIAGÔN (HexaTrium)
   Copyright (c) 2026 Dominique Forlot. Tous droits réservés.

   - Conception originale, règles du jeu & univers mathématique : 
     Dominique Forlot (Athéna / La Vision Stratégique)
   - Architecture logicielle, moteur Bitboards C/WASM & IA : 
     Forgé en binôme avec Google Gemini (Héphaïstos / L'Artisan Numérique)
   ========================================================================== */

console.log(
    "%c TRIAGÔN %c © 2026 Dominique Forlot • Forgé avec Google Gemini %c",
    "background:#bf953f; color:#000; font-weight:bold; font-size:13px; padding:3px 8px; border-radius:3px 0 0 3px; font-family:'Cinzel Decorative', serif;",
    "background:#2d1b69; color:#f5e8c7; font-size:12px; padding:3px 10px; border-radius:0 3px 3px 0;",
    "background:transparent;"
);

// Main Entry Point and State Coordinator

// Global State
let numericalBoard = JSON.parse(JSON.stringify(INITIAL_BOARD_LAYOUT));
window.numericalBoard = numericalBoard;
let selectedSquare = null;
let turn = 'White';
let gameActive = true;
let boardOrientation = 0;
window.koState = null;
window.metaState = null;
window.isGameAssisted = false; // Sceau de Légalité (Ironman Mode)
let gameMode = 'PvAI';
let ndtm = DEFAULT_NDTM;
window.setNDTM = function (val) {
    const num = parseInt(val, 10);
    if (!isNaN(num) && num > 0) {
        ndtm = num;
        window.ndtm = num;

        // Propagate updated NDTM to game history positions and FEN display
        const updater = (typeof updateFenNDTM === 'function') ? updateFenNDTM : ((typeof window !== 'undefined' && typeof window.updateFenNDTM === 'function') ? window.updateFenNDTM : null);
        if (updater) {
            if (window.positionHistoryFull && window.positionHistoryFull.length > 0) {
                for (let i = 0; i < window.positionHistoryFull.length; i++) {
                    window.positionHistoryFull[i] = updater(window.positionHistoryFull[i], num);
                }
            }
            const fenInput = document.getElementById('fenInput');
            if (fenInput && fenInput.value) {
                fenInput.value = updater(fenInput.value, num);
            }
        }
    }
};
let playerStatus = { 'White': 'Alive', 'Black': 'Alive' };
let gameHistory = [];
window.gameHistory = gameHistory;
window.playerDeathNotified = { 'White': false, 'Black': false };
let omniSwapSequenceCount = 0;
let consecutivePassCount = 0; // Track consecutive passes (Pat Global)
let lastMoveState = null;
let gameResult = null; // 'Draw', 'WhiteWins', 'BlackWins'
let capturedPieces = {
    'White': { 'C': 0, 'B': 0, 'A': 0, 'K': 0, 'O': 0 },
    'Black': { 'C': 0, 'B': 0, 'A': 0, 'K': 0, 'O': 0 }
};
let initialInventory = null;
let lastOmniClick = { r: -1, c: -1, time: 0, count: 0 };
let tripleClickCount = 0;

// --- AI Scheduling & Cancellation ---
let aiMoveTimeout = null;
function scheduleAIMove(delay = 600) {
    if (!gameActive || replayState.active) return;
    cancelAIMove();
    // Auto-démarrage de la pendule en mode IA si elle était en attente
    if (clockSettings.enabled && (waitingForClockStart || !timerInterval)) {
        waitingForClockStart = false;
        if (!turnStartTime) {
            turnStartTime = performance.now();
            window.turnStartTime = turnStartTime;
        }
        startClockLoop();
    }
    aiMoveTimeout = setTimeout(playAIMove, delay);
}
function cancelAIMove() {
    if (aiMoveTimeout) {
        clearTimeout(aiMoveTimeout);
        aiMoveTimeout = null;
    }
}

// --- Clock State ---
let clockSettings = { enabled: false, initialTimeMinutes: 10, incrementSeconds: 5 };
try {
    const savedClock = localStorage.getItem('triagon_clock_settings');
    if (savedClock) {
        const parsed = JSON.parse(savedClock);
        if (parsed && typeof parsed.initialTimeMinutes === 'number') {
            clockSettings = {
                enabled: !!parsed.enabled,
                initialTimeMinutes: Math.max(1, parsed.initialTimeMinutes),
                incrementSeconds: Math.max(0, parsed.incrementSeconds || 0)
            };
        }
    }
} catch (e) {
    console.warn("Could not load clock settings from localStorage", e);
}
window.clockSettings = clockSettings; // Expose for UI
let whiteTime = clockSettings.initialTimeMinutes * 60 * 1000;
let blackTime = clockSettings.initialTimeMinutes * 60 * 1000;
let lastTime = 0;
let timerInterval = null;
let waitingForClockStart = false;
let gameMoveTimes = [];
window.gameMoveTimes = gameMoveTimes;
let turnStartTime = null;
window.turnStartTime = turnStartTime;

// --- Replay State ---
let replayState = { active: false, currentIndex: 0, history: [], gameData: null };
window.replayState = replayState; // Expose initially
window.gameHistory = gameHistory; // Expose initially

// --- Edit Mode State ---
let isEditMode = false;
let selectedEditPiece = null;

function setLoadedGameNameDisplay(name) {
    const el = document.getElementById('replay-game-name');
    if (!el) return;
    if (name && String(name).trim()) {
        const clean = String(name).replace(/\.(pgn|txt)$/i, '').trim();
        el.textContent = `📄 ${clean}`;
        el.title = `${clean} — Cliquer pour copier le nom`;
        el.style.display = 'block';
        el.onclick = () => {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(clean).then(() => {
                    el.textContent = `✅ ${clean} (copié)`;
                    setTimeout(() => { el.textContent = `📄 ${clean}`; }, 1400);
                }).catch(() => {});
            }
        };
    } else {
        el.textContent = '';
        el.style.display = 'none';
        el.onclick = null;
    }
}
window.setLoadedGameNameDisplay = setLoadedGameNameDisplay;

function initGame() {
    cancelAIMove();
    setLoadedGameNameDisplay(null);
    numericalBoard = JSON.parse(JSON.stringify(INITIAL_BOARD_LAYOUT));

    const modeSelect = document.getElementById('gameMode');
    if (modeSelect) gameMode = modeSelect.value;

    window.gameMode = gameMode;
    window.ndtm = 5;
    ndtm = 5;

    // Position officielle de départ : Le Pentathlon d'Olympie (Canon TRIAGÔN - Déclinaison de la Matrice Princeps)
    let START_FEN = "a3c/cbacba/bacbacb/8/9/8/BACBACB/CBACBA/A3C w - ?-? 5! 5";

    turn = 'White';
    window.turn = 'White';
    gameActive = true;
    omniSwapSequenceCount = 0;
    consecutivePassCount = 0;
    tripleClickCount = 0;
    gameResult = null;
    selectedSquare = null;
    gameHistory = [];
    window.playerDeathNotified = { 'White': false, 'Black': false };
    window.terminalAutopsyData = null;
    if (window.gorgonPanelState) {
        window.gorgonPanelState.isCollapsed = true;
        window.gorgonPanelState.pinnedCamp = null;
        window.gorgonPanelState.isPinned = false;
        window.gorgonPanelState.showGorgonInGameOver = false;
        window.gorgonPanelState.userManuallyCollapsedAutopsy = false;
    }

    playerStatus = {
        'White': 'Alive',
        'Black': 'Alive'
    };
    capturedPieces = {
        'White': { 'C': 0, 'B': 0, 'A': 0, 'K': 0, 'O': 0 },
        'Black': { 'C': 0, 'B': 0, 'A': 0, 'K': 0, 'O': 0 }
    };
    window.initialInventory = null;
    initialInventory = null;
    window.isGameAssisted = false;
    if (typeof updateSealUI === 'function') updateSealUI();
    if (typeof updateChaosButtonUI === 'function') updateChaosButtonUI();

    window.positionHistoryFull = [START_FEN];
    window.positionHistory = [START_FEN.split(' ').slice(0, 3).join(' ')];
    window.gameComments = {}; // Initialize Comments
    gameMoveTimes = [];
    window.gameMoveTimes = gameMoveTimes;
    turnStartTime = null;
    window.initialTurn = 'White';
    window.startMoveNumber = 1;
    loadFEN(START_FEN);
    const shouldWaitForStart = (gameMode === 'PvP' && clockSettings.enabled);
    initClock(shouldWaitForStart);
    updateUI();
    renderHistory(gameHistory, window.gameComments, gameMoveTimes);
}

function loadFEN(fen, skipRecalculate = false, forceActive = false) {
    window.loadFEN = loadFEN;
    const parsed = parseFEN(fen);
    if (parsed) {
        numericalBoard = parsed.board;
        window.numericalBoard = numericalBoard;
        turn = parsed.turn;
        window.turn = turn;
        if (!gameHistory || gameHistory.length === 0) {
            window.initialTurn = parsed.turn;
            window.startMoveNumber = parsed.moveNumber || 1;
        }
        omniSwapSequenceCount = parsed.omniCount || 0;
        consecutivePassCount = parsed.passCount || 0;
        window.koState = parsed.ko || null;
        window.metaState = parsed.meta || null;

        // Set NDTM: Use parsed value if exists, otherwise default to 5
        if (parsed.ndtm !== undefined) {
            window.ndtm = parsed.ndtm;
        } else {
            window.ndtm = 5;
        }
        ndtm = window.ndtm;

        // Restore Initial Inventory (Styx Level) if specified (N!)
        if (parsed.initialCount) {
            const ic = parsed.initialCount;
            initialInventory = {
                'White': { 'C': ic, 'B': ic, 'A': ic, 'K': ic, 'O': omniSwapSequenceCount },
                'Black': { 'C': ic, 'B': ic, 'A': ic, 'K': ic, 'O': omniSwapSequenceCount }
            };
            window.initialInventory = initialInventory; // Sync window prop too just in case
        } else {
            if (!replayState.active) {
                initialInventory = null;
                window.initialInventory = null;
            }
        }

        // Apply Game Result from FEN score
        if (parsed.score) {
            const s = parsed.score;
            const isActive = (s === "0-0" || s.includes('?'));

            gameActive = forceActive || isActive;

            if (!isActive && !forceActive) {
                if (s === "1/2-1/2" || s.includes("1/2")) gameResult = 'Draw';
                else if (s === "1-0") gameResult = 'WhiteWins';
                else if (s === "0-1") gameResult = 'BlackWins';
            } else {
                gameResult = null;
            }
        }

        let pStatus = {
            'White': 'Alive',
            'Black': 'Alive'
        };

        if (parsed.score && parsed.score.includes('?')) {
            const parts = parsed.score.split('-');
            const mapChar = (c) => (c === '?' || c === '1/2' ? 'Alive' : 'Dead');
            pStatus['White'] = mapChar(parts[0]);
            pStatus['Black'] = mapChar(parts[1]);
        } else if (parsed.score === "1-0") {
            pStatus['Black'] = 'Dead';
        } else if (parsed.score === "0-1") {
            pStatus['White'] = 'Dead';
        }

        playerStatus = pStatus;
        window.playerStatus = playerStatus; // EXPOSE TO ENGINE

        if (!skipRecalculate) {

            window.declinedTheoreticalDrawId = null;
            recalculateCapturedPieces(numericalBoard, true, false);
            if (typeof replayState === 'undefined' || !replayState || !replayState.active) checkSurvival();
            window.playerStatus = playerStatus; // Re-sync after survival check

            // Trigger AI if it's currently an AI turn, game is active and NOT in replay mode
            if (gameActive && !replayState.active) {
                if (gameMode === 'PvAI' && turn === 'Black') {
                    scheduleAIMove(600);
                } else if (gameMode === 'AIvsAI') {
                    scheduleAIMove(600);
                } else if (gameMode === 'AIvP' && turn === 'White') {
                    scheduleAIMove(600);
                }
            }
        }

        // Check for immediate stalemate on load, BUT NOT during Replay (visual only)
        if (gameActive && !skipRecalculate && !replayState.active) {
            const moves = getLegalMoves(turn, numericalBoard, capturedPieces, ndtm, window.koState);
            if (moves.length === 0) {
                const inCheck = isPlayerInCheck(numericalBoard, turn, capturedPieces, ndtm);
                handleStalemate(inCheck);
                // Ensure history is rendered if handleStalemate was called
                renderHistory(gameHistory);
            }
        }
    }
}

function updateUI() {
    if (window.ndtm) ndtm = window.ndtm;
    const inCheck = isPlayerInCheck(numericalBoard, turn, capturedPieces, ndtm);

    let highlights = [];
    if (selectedSquare) {
        const startR = selectedSquare.r;
        const startC = selectedSquare.c;
        const startInfo = decodePiece(numericalBoard[startR][startC]);
        const rules = RULES[startInfo.type];

        const rawMoves = getUnifiedMoves(startR, startC, turn, numericalBoard);
        const validCoords = new Map();
        const mirrorRays = new Map();
        const koForbiddenCoords = [];
        rawMoves.forEach(m => {
            const tr = m[0], tc = m[1], isUnstack = !!m[2];
            // Les métamorphoses stationnaires sur place (tr === startR && tc === startC)
            // sont proposées simultanément dans le bandeau de désambiguïsation sous le plateau !
            if (tr === startR && tc === startC) return;
            const targetIsomerNumCode = m[3] || null;
            const targetIsomerNotation = m[4] || null;
            const isomerSummitType = m[5] || null;
            const isDoubleUnstack = !!m[6];
            const midR = m[7];
            const midC = m[8];
            const isMirrorDouble = !!m[9];
            const moveObj = { startR, startC, endR: tr, endC: tc, isUnstack, isDoubleUnstack, targetIsomerNumCode, targetIsomerNotation, isomerSummitType, midR, midC, isMirrorDouble };
            if (checkMoveLegality(moveObj, turn, numericalBoard, capturedPieces, ndtm, window.koState)) {
                const key = `${tr},${tc}`;
                if (!validCoords.has(key)) validCoords.set(key, [tr, tc]);
                if (isMirrorDouble && m[10] !== null && m[10] !== undefined) {
                    const rayKey = `${m[10]},${m[11]}->${m[12]},${m[13]}`;
                    if (!mirrorRays.has(rayKey)) {
                        mirrorRays.set(rayKey, { r: startR, c: startC, type: 'mirror-ray', bounceR: m[10], bounceC: m[11], reflectR: m[12], reflectC: m[13] });
                    }
                }
            } else if (isKoMove(startR, startC, tr, tc, startInfo.type, numericalBoard, window.koState)) {
                koForbiddenCoords.push([tr, tc]);
            }
        });

        highlights = Array.from(validCoords.values()).map(([tr, tc]) => {
            const targetInfo = decodePiece(numericalBoard[tr][tc]);
            let type = 'target';
            if (targetInfo.type !== '-') {
                if (targetInfo.color !== turn) {
                    if (targetInfo.type === 'O') {
                        type = 'exchange';
                    } else if (targetInfo.type === rules.capture) {
                        type = 'capture';
                    } else if (targetInfo.type === rules.exchange || startInfo.type === 'O') {
                        type = 'exchange';
                    } else {
                        type = 'opp-cover';
                    }
                } else {
                    if (targetInfo.type === 'O') {
                        type = 'exchange';
                    } else {
                        type = 'cover';
                    }
                }
            }
            return { r: tr, c: tc, type };
        });

        // Ajouter les cases interdites par le Ko avec un hint distinctif
        koForbiddenCoords.forEach(([tr, tc]) => {
            highlights.push({ r: tr, c: tc, type: 'ko-forbidden' });
        });
        mirrorRays.forEach(ray => highlights.push(ray));
    }

    // --- Check/Mate Square Illumination & Styx Blessing ---
    const counts = getDetailedCounts(numericalBoard);
    const royalPositions = [];

    // RÈGLE DE DÉCIMATION : Une famille est Royale si Pertes[Type] >= NDTM - 1
    const pCaught = capturedPieces[turn];
    if (pCaught) {
        const types = ['C', 'B', 'A', 'K'];
        const myRoyalTypes = new Set();

        types.forEach(t => {
            const totalLost = (pCaught[t] || 0);
            if (totalLost >= ndtm - 1) {
                myRoyalTypes.add(t);
            }
        });

        // Collect positions for Styx Aura
        for (let r = 0; r < numericalBoard.length; r++) {
            for (let c = 0; c < numericalBoard[r].length; c++) {
                const info = decodePiece(numericalBoard[r][c]);
                if (info.stack && info.stack.some(p => p.color === turn && myRoyalTypes.has(p.type))) {
                    royalPositions.push({ r, c });
                }
            }
        }
    }

    if (inCheck || !gameActive) {
        const types = ['C', 'B', 'A', 'K'];
        const deadTypes = new Set();
        if (pCaught) {
            types.forEach(t => {
                const totalLost = (pCaught[t] || 0);
                if (totalLost >= ndtm - 1) deadTypes.add(t);
            });
        }

        for (let r = 0; r < numericalBoard.length; r++) {
            for (let c = 0; c < numericalBoard[r].length; c++) {
                const info = decodePiece(numericalBoard[r][c]);
                if (info.stack && info.stack.some(p => p.color === turn && deadTypes.has(p.type))) {
                    if (isPieceUnderThreatQuick(r, c, turn, numericalBoard)) {
                        let highlightType = (inCheck && !gameActive) ? 'mate-highlight' : 'check-highlight';
                        highlights.push({ r, c, type: highlightType });
                    }
                }
            }
        }
    }

    window.turn = turn;
    renderBoard(numericalBoard, turn, boardOrientation, lastMoveState, selectedSquare, highlights, handleSquareClick, royalPositions);
    renderScoreboard(capturedPieces, initialInventory, ndtm, gameMode);

    let msg = gameActive ? `Au tour des ${turn === 'White' ? 'Blancs' : (turn === 'Black' ? 'Noirs' : 'Gris')}.` : (window.lastGameOverSummary || "Partie terminée.");
    if (gameActive && inCheck) msg += " ATTENTION : ÉCHEC !";
    if (gameActive && !replayState.active && !isEditMode && typeof detectTheoreticalDraw === 'function') {
        const theoDraw = detectTheoreticalDraw(numericalBoard, turn, capturedPieces, ndtm);
        window.currentTheoreticalDraw = theoDraw;
        if (theoDraw) {
            msg += ` <span class="theo-draw-badge" onclick="event.stopPropagation(); openTheoreticalDrawModal(true);" style="display:inline-block; margin-left:8px; padding:2px 9px; border-radius:10px; background:rgba(2,136,209,0.28); border:1px solid #29b6f6; color:#81d4fa; font-size:0.85em; font-weight:bold; cursor:pointer;" title="${theoDraw.title} — Cliquez pour examiner ou conclure la nulle">🤝 Nulle théorique ${theoDraw.code} (${theoDraw.formula})</span>`;
            const isHumanTurn = (gameMode === 'PvAI' && turn === 'White') || (gameMode === 'AIvP' && turn === 'Black') || (gameMode === 'PvP') || (gameMode === 'AIvsAI');
            if (isHumanTurn && window.declinedTheoreticalDrawId !== theoDraw.id) {
                setTimeout(() => {
                    if (gameActive && window.currentTheoreticalDraw && window.declinedTheoreticalDrawId !== window.currentTheoreticalDraw.id) {
                        openTheoreticalDrawModal(false);
                    }
                }, 150);
            }
        } else {

        }
    }
    if (gameActive && window.koState) {
        const kAlg1 = coordToAlg(window.koState.r1, window.koState.c1);
        const kAlg2 = coordToAlg(window.koState.r2, window.koState.c2);
        msg += ` <span class="ko-status-badge" title="Règle du Ko active : échange ${kAlg1} ↔ ${kAlg2} interdit ce tour">🛑 Ko : ${kAlg1} ↔ ${kAlg2}</span>`;
    }
    if (gameActive && typeof isMetaRefractoryEnabled === 'function' && isMetaRefractoryEnabled() && window.metaState && window.metaState.prev) {
        const mAlg = coordToAlg(window.metaState.prev.r, window.metaState.prev.c);
        msg += ` <span class="ko-status-badge" style="border-color:rgba(255,171,64,0.65); color:#ffcc80; background:rgba(255,152,0,0.18);" title="Repos compensateur actif : métamorphose interdite en ${mAlg} ce tour">🧬 Repos µ : ${mAlg}</span>`;
    }

    // Override message if waiting for clock start
    const msgEl = document.getElementById('message');
    if (waitingForClockStart && gameActive) {
        msg = "🕒 EN ATTENTE... Cliquez ici (ou sur une pendule) pour DÉMARRER !";
        msgEl.style.cursor = "pointer";
        msgEl.style.backgroundColor = "rgba(255, 152, 0, 0.2)"; // Soft Orange highlight
        msgEl.title = "Cliquer pour démarrer la pendule";
    } else {
        msgEl.style.cursor = gameActive ? "pointer" : "default";
        msgEl.style.backgroundColor = "";
        msgEl.title = gameActive ? "Cliquer pour proposer la nulle ou abandonner" : "";
    }

    msgEl.innerHTML = msg;
    updateClockDisplay();
    if (typeof updateExhaustiveAnalysisIfOpen === 'function') {
        updateExhaustiveAnalysisIfOpen();
    }
    if (typeof syncFenInputDisplay === 'function') {
        syncFenInputDisplay();
    }
}

function promptImagoStationaryMetamorphosis(r, c) {
    const startInfo = decodePiece(numericalBoard[r][c]);
    if (!startInfo.isImago) return;
    if (typeof isMetaRefractoryMove === 'function' && isMetaRefractoryMove(r, c, window.metaState)) {
        hideDisambiguationBar();
        const alg = coordToAlg(r, c);
        const msgEl = document.getElementById('message');
        if (msgEl) {
            msgEl.innerHTML = `<span style="color:#ffab40; font-weight:bold;">🧬 Métamorphose en ${alg} suspendue (Repos compensateur : cet Imago vient de muer) !</span>`;
            setTimeout(() => { if (gameActive) updateUI(); }, 3500);
        }
        return;
    }
    const rawMoves = getUnifiedMoves(r, c, turn, numericalBoard);
    const mutationMoves = [];
    rawMoves.filter(m => m[0] === r && m[1] === c).forEach(m => {
        const moveObj = {
            startR: r, startC: c, endR: r, endC: c,
            isUnstack: false,
            targetIsomerNumCode: m[3],
            targetIsomerNotation: m[4],
            isomerSummitType: m[5]
        };
        moveObj.isLegal = checkMoveLegality(moveObj, turn, numericalBoard, capturedPieces, ndtm, window.koState);
        mutationMoves.push(moveObj);
    });
    if (mutationMoves.length > 0) {
        showDisambiguationModal(startInfo, mutationMoves, (chosenMove) => {
            executeMove(chosenMove.startR, chosenMove.startC, chosenMove.endR, chosenMove.endC, chosenMove.isUnstack, chosenMove.targetIsomerNumCode, chosenMove.targetIsomerNotation, !!chosenMove.isDoubleUnstack, chosenMove.midR, chosenMove.midC, !!chosenMove.isMirrorDouble);
            selectedSquare = null;
            updateUI();
        });
    }
}

function handleSquareClick(event) {
    if (isEditMode) {
        handleEditClick(parseInt(event.currentTarget.dataset.row), parseInt(event.currentTarget.dataset.col));
        return;
    }

    // Allow clicks for Inspection even if game over or replay, BUT prevent moves later.
    // if (!gameActive || replayState.active) return; // REMOVED to allow Inspection

    const r = parseInt(event.currentTarget.dataset.row);
    const c = parseInt(event.currentTarget.dataset.col);
    const info = decodePiece(numericalBoard[r][c]);

    // --- PIECE INSPECTOR (WASM) ---
    // Works in Game, Replay, and even Game Over for analysis
    if (window.wasmClient && window.wasmClient.ready) {
        // Fix: Force Sync to update C Global State with current JS board
        // Otherwise inspector reads stale/empty state.
        // In Replay, use the stored turn from the replay state if possible, or just White default?
        // Actually, sync needs a perspective color for "My Piece" vs "Enemy Piece" evaluation logic?
        // evaluate_piece uses 'state' but doesn't strictly depend on 'myColor' for the *value* of the piece itself 
        // (it returns absolute value usually, or relative?).
        // Let's use 'turn' which is updated during Replay.
        const myColor = (turn === 'White' || turn === 'Black') ? turn : 'White';
        window.wasmClient.sync(numericalBoard, window.capturedPieces, myColor);

        const score = window.wasmClient.getPieceScore(r, c);
        console.log(`[Inspector] ${info.color} ${info.type} @ (${r},${c}) => Score: ${score}`);
    }

    // --- BLOCK MOVES IF REPLAY OR GAME OVER ---
    if (!gameActive || replayState.active) return;

    // Prevent human interaction during AI turn
    if (gameMode === 'PvAI' && turn === 'Black') return;
    if (gameMode === 'AIvP' && turn === 'White') return; // AI plays White
    if (gameMode === 'AIvsAI') return; // Human cannot touch pieces in AI vs AI

    if (selectedSquare) {
        if (selectedSquare.r === r && selectedSquare.c === c) {
            // Clic répété sur la pièce sélectionnée : désélectionner et fermer le bandeau
            hideDisambiguationBar();
            selectedSquare = null;
            updateUI();
            return;
        }

        const startR = selectedSquare.r;
        const startC = selectedSquare.c;
        const startInfo = decodePiece(numericalBoard[startR][startC]);

        const allPotentialMoves = [];
        const legalCandidateMoves = [];
        const rawMoves = getUnifiedMoves(startR, startC, turn, numericalBoard);
        rawMoves.forEach(m => {
            const tr = m[0];
            const tc = m[1];
            const isUnstack = !!m[2];
            const targetIsomerNumCode = m[3] || null;
            const targetIsomerNotation = m[4] || null;
            const isomerSummitType = m[5] || null;
            const isDoubleUnstack = !!m[6];
            const midR = m[7];
            const midC = m[8];
            const isMirrorDouble = !!m[9];
            const moveObj = { startR, startC, endR: tr, endC: tc, isUnstack, isDoubleUnstack, targetIsomerNumCode, targetIsomerNotation, isomerSummitType, midR, midC, isMirrorDouble };
            const isLegal = checkMoveLegality(moveObj, turn, numericalBoard, capturedPieces, ndtm, window.koState);
            moveObj.isLegal = isLegal;
            allPotentialMoves.push(moveObj);
            if (isLegal) {
                legalCandidateMoves.push(moveObj);
            }
        });

        const matchingLegal = legalCandidateMoves.filter(m => m.endR === r && m.endC === c);
        const matchingPotential = allPotentialMoves.filter(m => m.endR === r && m.endC === c);
        const isMaelstromTarget = matchingPotential.some(m => m.targetIsomerNotation);

        if (isMaelstromTarget) {
            // Maelström de l'Imago avec OmniSwap !
            if (matchingLegal.length > 0) {
                // Au moins un isomère est légal : afficher la fenêtre de choix
                // (incluant les isomères illégaux marqués comme interdits pour l'auto-échec)
                showDisambiguationModal(startInfo, matchingPotential, (chosenMove) => {
                    executeMove(chosenMove.startR, chosenMove.startC, chosenMove.endR, chosenMove.endC, chosenMove.isUnstack, chosenMove.targetIsomerNumCode, chosenMove.targetIsomerNotation, !!chosenMove.isDoubleUnstack, chosenMove.midR, chosenMove.midC, !!chosenMove.isMirrorDouble);
                    selectedSquare = null;
                    updateUI();
                });
                return;
            } else {
                // Aucun isomère légal (tous provoqueraient un auto-échec)
                const msgEl = document.getElementById('message');
                if (msgEl) {
                    msgEl.innerHTML = `<span style="color:#ff4081; font-weight:bold;">🛑 Transmutation impossible : toutes les configurations laisseraient votre camp en échec !</span>`;
                    setTimeout(() => { if (gameActive) updateUI(); }, 3500);
                }
                return;
            }
        } else if (matchingLegal.length > 1) {
            // OPTION C: AMBIGUITY DETECTED!
            // Prompt the player to choose their intention discreetly under the board
            showDisambiguationModal(startInfo, matchingLegal, (chosenMove) => {
                executeMove(chosenMove.startR, chosenMove.startC, chosenMove.endR, chosenMove.endC, chosenMove.isUnstack, chosenMove.targetIsomerNumCode, chosenMove.targetIsomerNotation, !!chosenMove.isDoubleUnstack, chosenMove.midR, chosenMove.midC, !!chosenMove.isMirrorDouble);
                selectedSquare = null;
                updateUI();
            });
            return;
        } else if (matchingLegal.length === 1) {
            hideDisambiguationBar();
            const chosenMove = matchingLegal[0];
            executeMove(chosenMove.startR, chosenMove.startC, chosenMove.endR, chosenMove.endC, chosenMove.isUnstack, chosenMove.targetIsomerNumCode, chosenMove.targetIsomerNotation, !!chosenMove.isDoubleUnstack, chosenMove.midR, chosenMove.midC, !!chosenMove.isMirrorDouble);
            selectedSquare = null;
        } else if (isKoMove(startR, startC, r, c, startInfo.type, numericalBoard, window.koState)) {
            // Clic sur une case interdite par le Ko : alerter le joueur avec pédagogie
            const targetInfo = decodePiece(numericalBoard[r][c]);
            const isSummitSwap = (startInfo.type !== 'O' && targetInfo.type !== 'O');
            const startPieceStr = formatPieceStartNotation(startInfo, isSummitSwap);
            const targetPieceStr = formatPieceTargetNotation(targetInfo, isSummitSwap);
            const koNotation = `${startPieceStr}.${coordToAlg(startR, startC)} ↔ ${targetPieceStr}.${coordToAlg(r, c)}`;
            const msgEl = document.getElementById('message');
            if (msgEl) {
                msgEl.innerHTML = `<span style="color:#ff4081; font-weight:bold;">🛑 Coup ${koNotation} interdit par la règle du Ko (anti-répétition immédiate) !</span>`;
                setTimeout(() => { if (gameActive) updateUI(); }, 4000);
            }
            return;
        } else if ((info.color === turn && info.type !== 'O') || (info.color !== turn && info.color !== null && info.type !== 'O' && info.stack && info.stack.some(l => l.color === turn))) {
            // Change selection to another own piece or captive allied stack
            hideDisambiguationBar();
            selectedSquare = { r, c };
            updateUI();
            promptImagoStationaryMetamorphosis(r, c);
            return;
        } else {
            // Deselect if clicking something else
            hideDisambiguationBar();
            selectedSquare = null;
        }
    } else {
        hideDisambiguationBar();
        // Initial selection: pièce propre ou pile abritant un captif allié
        const isOwn = (info.color === turn && info.type !== 'O');
        const isCaptiveAlliedStack = (info.color !== turn && info.color !== null && info.type !== 'O' && info.stack && info.stack.some(l => l.color === turn));
        if (isOwn || isCaptiveAlliedStack) {
            selectedSquare = { r, c };
            updateUI();
            promptImagoStationaryMetamorphosis(r, c);
            return;
        }
    }
    updateUI();
}

function executeMove(startR, startC, endR, endC, isUnstack = false, targetIsomerNumCode = null, targetIsomerNotation = null, isDoubleUnstack = false, midR = undefined, midC = undefined, isMirrorDouble = false) {
    window.executeMove = executeMove;
    if (!gameActive) return;
    if (window.ndtm) ndtm = window.ndtm;
    if (typeof hideDisambiguationBar === 'function') hideDisambiguationBar();
    const startInfo = decodePiece(numericalBoard[startR][startC]);
    const endInfo = decodePiece(numericalBoard[endR][endC]);
    const isStationaryMutation = (startInfo.isImago && startR === endR && startC === endC);

    if (isStationaryMutation) {
        isUnstack = false;
        if (!targetIsomerNotation) {
            targetIsomerNumCode = startInfo.numCode;
            targetIsomerNotation = startInfo.stackNotation;
        }
    } else {
        // Règle inviolable Trium Épuré :
        // 1. Une pile double (hauteur 2, Nymphe) ne peut JAMAIS se déplacer en bloc ("stagne ou dépile") !
        if (startInfo.height === 2) {
            isUnstack = true;
        }
        // 2. Une pile triple (Imago ou Locuste) peut se déplacer en bloc vers une case vide ('-') OU pour une capture !
        // En revanche, pour un recouvrement ou un échange de clones, le sommet dépile obligatoirement.
        const activeTypeCheck = startInfo.summit ? startInfo.summit.type : startInfo.type;
        const rulesCheck = RULES[activeTypeCheck] || {};
        const areEnemiesPreliminary = (endInfo.color && startInfo.color && endInfo.color !== startInfo.color);
        if (startInfo.height === 3 && endInfo.type !== '-') {
            if (!rulesCheck.capture || endInfo.type !== rulesCheck.capture) {
                isUnstack = true;
            }
        }
        // 2b. Un recouvrement depuis une pile impose obligatoirement le dépilement !
        if (startInfo.height > 1 && rulesCheck.cover && endInfo.type === rulesCheck.cover && endInfo.height < 3) {
            isUnstack = true;
        }
        // 2c. Un échange standard depuis une pile impose obligatoirement le dépilement du sommet !
        if (startInfo.height > 1 && areEnemiesPreliminary && endInfo.type === rulesCheck.exchange) {
            isUnstack = true;
        }
        // 3. Maintien de l'isomère par défaut pour l'Imago se déplaçant en bloc vers une case vide
        if (startInfo.isImago && !isUnstack && !targetIsomerNotation) {
            targetIsomerNumCode = startInfo.numCode;
            targetIsomerNotation = startInfo.stackNotation;
        }
    }
    const move = { startR, startC, endR, endC, isUnstack: isUnstack && !isDoubleUnstack, isDoubleUnstack, targetIsomerNumCode, targetIsomerNotation, midR, midC, isMirrorDouble };

    let symbol = '-';
    let isCapture = false;

    const areEnemies = (endInfo.color && startInfo.color && endInfo.color !== startInfo.color);
    const activeType = isUnstack ? (startInfo.summit ? startInfo.summit.type : startInfo.type) : startInfo.type;
    const rules = RULES[activeType] || {};

    if (isStationaryMutation) {
        symbol = '=';
        soundManager.playSound('omni');
        const moverStr = (startInfo.color === 'White' ? 'des Blancs' : 'des Noirs');
        const posAlg = coordToAlg(startR, startC);
        const msgEl = document.getElementById('message');
        if (msgEl) {
            msgEl.innerHTML = `<span style="color:#ffd700; font-weight:bold;">⚜️ Mue stationnaire ${moverStr} en ${posAlg} : ${targetIsomerNotation}</span>`;
            setTimeout(() => { if (gameActive && typeof updateUI === 'function') updateUI(); }, 2500);
        }
    } else if (isDoubleUnstack) {
        // En cas de double dépilement télescopique, le doublet sonore (sommet puis sous-sommet)
        // est pris en charge ci-dessous après identification des interactions respectives !
    } else if (endInfo.type !== '-') {
        const isStandardExchange = (areEnemies && endInfo.type === rules.exchange);

        if (isStandardExchange) {
            symbol = '↔';
            soundManager.playSound('exchange');
        } else if (areEnemies) {
            if (endInfo.type === rules.capture) {
                symbol = 'x';
                soundManager.playSound('capture');
                isCapture = true;
            } else if (endInfo.type === rules.cover && endInfo.height < 3) {
                symbol = '|';
                soundManager.playSound('cover');
            } else {
                symbol = 'x';
                soundManager.playSound('capture');
                isCapture = true;
            }
        } else {
            symbol = '|';
            soundManager.playSound('cover');
        }
    } else {
        soundManager.playSound('move');
    }

    const startAlg = coordToAlg(startR, startC);
    const endAlg = coordToAlg(endR, endC);

    const nextBoard = getVirtualBoardAfterMove(numericalBoard, move);
    const resultingEndInfo = decodePiece(nextBoard[endR][endC]);

    const isSummitSwap = (symbol === '↔' && startInfo.type !== 'O' && endInfo.type !== 'O');
    const startPieceStr = formatPieceStartNotation(startInfo, isUnstack || isSummitSwap, isDoubleUnstack);
    let startStr = `${startPieceStr}.${startAlg}`;
    startStr = `${startPieceStr}.${startAlg}`;

    let isDoubleSwap = false;
    let midCoordForKo = null;
    let moveNotation = '';
    if (isDoubleUnstack) {
        const midCoord = (typeof getDoubleUnstackMidCoord === 'function')
            ? getDoubleUnstackMidCoord(startR, startC, endR, endC, numericalBoard, move)
            : null;
        if (midCoord) {
            midCoordForKo = midCoord;
        }
        const midTarget = (midCoord && midCoord.r >= 0 && midCoord.c >= 0 && numericalBoard[midCoord.r]) ? decodePiece(numericalBoard[midCoord.r][midCoord.c]) : null;
        const sAct = (startInfo.summit && endInfo && typeof getPieceInteractionType === 'function') ? (getPieceInteractionType(startInfo.summit, endInfo, startInfo.summit.color) || (endInfo.type !== '-' ? 'cover' : 'move')) : (endInfo.type !== '-' ? 'cover' : 'move');
        const mAct = (startInfo.middle && midTarget && typeof getPieceInteractionType === 'function') ? (getPieceInteractionType(startInfo.middle, midTarget, startInfo.middle.color) || (midTarget.type !== '-' ? 'cover' : 'move')) : (midTarget && midTarget.type !== '-' ? 'cover' : 'move');
        if (mAct === 'exchange') isDoubleSwap = true;
        if (sAct === 'capture' || mAct === 'capture') isCapture = true;
        if (typeof soundManager !== 'undefined') {
            if (typeof soundManager.playDoubleUnstack === 'function') soundManager.playDoubleUnstack(sAct, mAct);
            else if (typeof soundManager.playSound === 'function') { soundManager.playSound(sAct); setTimeout(() => soundManager.playSound(mAct), 180); }
        }

        const midAlg = midCoord ? coordToAlg(midCoord.r, midCoord.c) : endAlg;
        const topLetter = startInfo.summit ? (startInfo.summit.color === 'White' ? startInfo.summit.type.toUpperCase() : startInfo.summit.type.toLowerCase()) : '';
        const midLayer = (startInfo.stack && startInfo.stack.length >= 2) ? startInfo.stack[1] : null;
        const midLetter = midLayer ? (midLayer.color === 'White' ? midLayer.type.toUpperCase() : midLayer.type.toLowerCase()) : '';
        if (typeof formatDoubleUnstackNotation === 'function') {
            moveNotation = formatDoubleUnstackNotation(startPieceStr, startAlg, startInfo, endR, endC, numericalBoard, midCoord);
        } else {
            moveNotation = `${startStr} ≡ ${topLetter}.${endAlg} , ${midLetter}.${midAlg}`;
        }

        startStr = `${startPieceStr}.${startAlg}`;

    } else
        if (isStationaryMutation) {
            const formattedTargetIso = (targetIsomerNotation && !targetIsomerNotation.startsWith('['))
                ? `[${targetIsomerNotation}]`
                : targetIsomerNotation;
            moveNotation = `${startStr} = ${formattedTargetIso}`;
        } else if (symbol === '-') {
            moveNotation = `${startStr} - ${endAlg}`;
            if (targetIsomerNotation && targetIsomerNotation !== (startInfo.stackNotation || '')) {
                moveNotation += ` = ${targetIsomerNotation}`;
            }
        } else {
            const targetPieceStr = formatPieceTargetNotation(endInfo, isSummitSwap);
            moveNotation = `${startStr} ${symbol} ${targetPieceStr}.${endAlg}`;
            if (targetIsomerNotation && targetIsomerNotation !== (startInfo.stackNotation || '')) {
                moveNotation += ` = ${targetIsomerNotation}`;
            }
        }

    numericalBoard = nextBoard;
    window.numericalBoard = numericalBoard;


    // Centralized state sync: MUST happen before check/mate detection
    recalculateCapturedPieces();

    lastMoveState = move;
    gameHistory.push(moveNotation);

    // Record reflection time if timed game
    const movingPlayer = turn;
    if (clockSettings.enabled) {
        if (waitingForClockStart) {
            waitingForClockStart = false;
            if (!turnStartTime) {
                turnStartTime = performance.now();
                window.turnStartTime = turnStartTime;
            }
            startClockLoop();
        }
        const now = performance.now();
        const elapsedMs = turnStartTime ? Math.max(0, Math.round(now - turnStartTime)) : 0;
        const currentRemaining = (movingPlayer === 'White' ? whiteTime : blackTime);
        const elapsedSec = Math.round(elapsedMs / 1000);
        let elapsedStr = `${elapsedSec}s`;
        if (elapsedSec >= 60) {
            const m = Math.floor(elapsedSec / 60);
            const s = (elapsedSec % 60).toString().padStart(2, '0');
            elapsedStr = `${m}m${s}s`;
        }
        const moveTimeData = {
            elapsedMs,
            elapsedStr,
            remainingMs: Math.max(0, Math.round(currentRemaining)),
            remainingStr: formatTime(Math.max(0, Math.round(currentRemaining))),
            player: movingPlayer
        };
        if (!gameMoveTimes) gameMoveTimes = [];
        gameMoveTimes.push(moveTimeData);
        window.gameMoveTimes = gameMoveTimes;

        // Apply Fischer increment
        if (clockSettings.incrementSeconds > 0) {
            if (movingPlayer === 'White') whiteTime += clockSettings.incrementSeconds * 1000;
            else blackTime += clockSettings.incrementSeconds * 1000;
            updateClockDisplay();
        }

        turnStartTime = performance.now();
        window.turnStartTime = turnStartTime;
    }

    // Reset consecutive pass count
    consecutivePassCount = 0;

    // Update Ko State
    if (symbol === '↔') {
        window.koState = { r1: startR, c1: startC, r2: endR, c2: endC };
    } else {
        // Un double dépilement (même avec permutation sous-sommitale) déplace aussi le sommet :
        // un contre-échange au tour suivant ne reproduit donc JAMAIS la position précédente -> pas de Ko !
        window.koState = null;
    }

    // Update Meta Refractory State (registre à décalage m-recent-prev)
    const isMetaMove = (startR === endR && startC === endC);
    window.metaState = (typeof advanceMetaState === 'function')
        ? advanceMetaState(window.metaState, isMetaMove, startR, startC)
        : null;

    turn = (turn === 'White' ? 'Black' : 'White');

    const currentFen = generateFEN();
    if (window.positionHistoryFull) window.positionHistoryFull.push(currentFen);

    // Triple Repetition Check
    const fenKey = currentFen.split(' ').slice(0, 2).join(' ');
    if (!window.positionHistory) window.positionHistory = [];
    window.positionHistory.push(fenKey);

    // Check for +, # or § notation for the NEXT player
    const nextMoves = getLegalMoves(turn, numericalBoard, capturedPieces, ndtm, window.koState);
    const nextInCheck = isPlayerInCheck(numericalBoard, turn, capturedPieces, ndtm);
    if (nextInCheck) {
        if (nextMoves.length === 0) {
            gameHistory[gameHistory.length - 1] += '#';
        } else {
            gameHistory[gameHistory.length - 1] += '+';
        }
    } else if (nextMoves.length === 0) {
        gameHistory[gameHistory.length - 1] += '§';
    }

    renderHistory(gameHistory, window.gameComments, gameMoveTimes);

    if (checkRepetition()) {
        gameActive = false;
        gameResult = 'Draw';
        showGameOver("Partie Nulle par Triple Répétition", "🔁");
        return;
    }

    const loser = checkWinCondition(capturedPieces, ndtm);
    if (loser) {
        if (gameHistory.length > 0 && !gameHistory[gameHistory.length - 1].endsWith('#')) {
            gameHistory[gameHistory.length - 1] = gameHistory[gameHistory.length - 1].replace(/\+$/, '') + '#';
            renderHistory(gameHistory, window.gameComments, gameMoveTimes);
        }
        gameActive = false;
        gameResult = (loser === 'White' ? 'BlackWins' : 'WhiteWins');
        const winnerFr = (gameResult === 'WhiteWins' ? 'Blancs' : 'Noirs');

        const pCaught = capturedPieces[loser] || {};
        let decimationSubtitle = "Quota atteint !";
        if ((pCaught['C'] || 0) >= ndtm) decimationSubtitle = "Le ▲ est tombé !";
        else if (((pCaught['A'] || 0) >= ndtm) || ((pCaught['K'] || 0) >= ndtm)) decimationSubtitle = "Le ■ est tombé !";
        else if ((pCaught['B'] || 0) >= ndtm) decimationSubtitle = "Le ● est tombé !";

        const messageHtml = `
            <div style="font-size: 1.15rem; color: #ddd; margin-bottom: 6px;">Victoire des ${winnerFr}</div>
            <div style="font-size: 1.35rem; font-weight: bold; color: #ffd700;">${decimationSubtitle}</div>
        `;
        window.lastGameOverSummary = `🎯 GOTCHA ! Victoire des ${winnerFr} — ${decimationSubtitle}`;
        showGameOver(messageHtml, "🎯", "GOTCHA !");
        soundManager.playSound('win');
        return;
    }

    // Check if next player has moves (Mate/Pétrification)
    if (nextMoves.length === 0) {
        handleStalemate(nextInCheck);
        return;
    }

    // Centralized AI Trigger
    if (gameActive && !replayState.active) {
        if (playerStatus[turn] === 'Alive') {
            if (gameMode === 'PvAI' && turn === 'Black') {
                scheduleAIMove(600);
            } else if (gameMode === 'AIvP' && turn === 'White') {
                scheduleAIMove(600);
            } else if (gameMode === 'AIvsAI') {
                scheduleAIMove(600);
            }
        }
    }
}

function handleStalemate(inCheck) {
    cancelAIMove();
    if (inCheck) {
        // --- GOTCHA / MAT (DUEL STRICT) ---
        playerStatus[turn] = 'Dead';
        const subtitle = (typeof getGotchaSubtitle === 'function')
            ? getGotchaSubtitle(numericalBoard, turn, capturedPieces, ndtm)
            : "Chute inévitable !";
        gameHistory.push(`${turn === 'White' ? 'Blancs' : 'Noirs'} ☠️ Gotcha !`);
        window.playerDeathNotified[turn] = true;
        gameActive = false;

        const winner = (turn === 'White' ? 'Black' : 'White');
        gameResult = (winner === 'White' ? 'WhiteWins' : 'BlackWins');
        const winnerFr = (winner === 'White' ? 'Blancs' : 'Noirs');
        const loserFr = (turn === 'White' ? 'Blancs' : 'Noirs');

        const messageHtml = `
            <div style="font-size: 1.15rem; color: #ddd; margin-bottom: 6px;">Victoire des ${winnerFr} (${loserFr} acculés)</div>
            <div style="font-size: 1.35rem; font-weight: bold; color: #ffd700;">${subtitle}</div>
        `;
        window.lastGameOverSummary = `🎯 GOTCHA ! Victoire des ${winnerFr} — ${subtitle}`;
        showGameOver(messageHtml, "🎯", "GOTCHA !");
        soundManager.playSound('win');
        renderHistory(gameHistory);
        return;
    } else {
        // --- VICTOIRE PAR PÉTRIFICATION (AUCUN COUP LÉGAL SANS ÉCHEC DIRECT) ---
        playerStatus[turn] = 'Dead';
        window.playerDeathNotified[turn] = true;
        gameActive = false;

        const winner = (turn === 'White' ? 'Black' : 'White');
        gameResult = (winner === 'White' ? 'WhiteWins' : 'BlackWins');
        const winnerFr = (winner === 'White' ? 'Blancs' : 'Noirs');
        const loserFr = (turn === 'White' ? 'Blancs' : 'Noirs');

        if (gameHistory.length > 0 && !gameHistory[gameHistory.length - 1].endsWith('§')) {
            gameHistory[gameHistory.length - 1] = gameHistory[gameHistory.length - 1].replace(/[+#]$/, '') + '§';
        }

        const messageHtml = `
            <div style="font-size: 1.15rem; color: #ddd; margin-bottom: 6px;">Victoire des ${winnerFr} (${loserFr} pétrifiés)</div>
            <div style="font-size: 1.35rem; font-weight: bold; color: #ffd700;">Victoire par Pétrification § (aucun coup légal) !</div>
        `;
        const paralMsg = `${turn === 'White' ? 'Blancs' : 'Noirs'} ⛓️ Pétrification §`;
        gameHistory.push(paralMsg);
        window.lastGameOverSummary = `⛓️ ${winnerFr} gagnent par Pétrification § (${loserFr} sans coup légal) !`;
        showGameOver(messageHtml, "⛓️", "PÉTRIFICATION §");
        soundManager.playSound('win');
        renderHistory(gameHistory);
        return;
    }
}

function checkWinCondition(captured, goal) {
    const players = ['White', 'Black'];
    for (const p of players) {
        if (!captured[p]) continue;
        const c = captured[p];
        if (c['C'] >= goal ||
            (c['A'] || c['K'] || 0) >= goal ||
            c['B'] >= goal) {
            return p;
        }

        let activeCount = 0;
        const pieceList = getPieceList(numericalBoard);
        for (const piece of pieceList) {
            if (piece.info.color === p) activeCount++;
            if (piece.info.isCovered && piece.info.bottomColor === p) activeCount++;
        }
        if (activeCount === 0) return p;
    }
    return null;
}

function checkSurvival() {
    if (typeof replayState !== 'undefined' && replayState && replayState.active) return;
    const players = ['White', 'Black'];
    const counts = getDetailedCounts(numericalBoard);

    players.forEach(p => {
        if (playerStatus[p] === 'Dead') return;

        const pCaught = capturedPieces[p];
        if (!pCaught) return;

        let isEliminated = false;
        if (pCaught['C'] >= ndtm) isEliminated = true;
        if ((pCaught['A'] || pCaught['K'] || 0) >= ndtm) isEliminated = true;
        if (pCaught['B'] >= ndtm) isEliminated = true;

        if (counts[p]['Total'] === 0) isEliminated = true;

        if (isEliminated) {
            playerStatus[p] = 'Dead';
        }
    });

    const survivors = players.filter(p => playerStatus[p] === 'Alive');
    if (survivors.length === 1) {
        gameActive = false;
        const winner = survivors[0];
        gameResult = (winner === 'White' ? 'WhiteWins' : 'BlackWins');
        const frWinner = (winner === 'White' ? 'Blancs' : 'Noirs');
        showGameOver(`Victoire Finale des ${frWinner} ! (Dernier survivant)`, "🏆");
    } else if (survivors.length === 0) {
        gameActive = false;
        gameResult = 'Draw';
        showGameOver("Hécatombe : tout le monde est mort !", "☠️");
    }
}

function openDrawResignModal() {
    if (!gameActive || (window.replayState && window.replayState.active)) return;
    const modal = document.getElementById('drawResignModal');
    if (!modal) return;
    const playerStr = (turn === 'White' ? 'Blancs' : 'Noirs');
    const turnEl = document.getElementById('drawResignTurn');
    if (turnEl) turnEl.textContent = playerStr;
    modal.style.display = 'block';
}

function closeDrawResignModal() {
    const modal = document.getElementById('drawResignModal');
    if (modal) modal.style.display = 'none';
}

function confirmClaimDraw() {
    if (!gameActive) return;
    closeDrawResignModal();
    gameActive = false;
    gameResult = 'Draw';
    if (typeof pgnMoves !== 'undefined' && Array.isArray(pgnMoves)) {
        pgnMoves.push("1/2-1/2 (Accord mutuel)");
    }
    showGameOver("Partie déclarée Nulle d'un commun accord.", "🤝", "PARTIE NULLE");
    updateUI();
}

function confirmResign() {
    if (!gameActive) return;
    closeDrawResignModal();
    const playerStr = (turn === 'White' ? 'Blancs' : 'Noirs');
    const winnerStr = (turn === 'White' ? 'Noirs' : 'Blancs');
    gameActive = false;
    gameResult = (turn === 'White' ? 'BlackWins' : 'WhiteWins');
    if (typeof pgnMoves !== 'undefined' && Array.isArray(pgnMoves)) {
        pgnMoves.push(turn === 'White' ? "0-1 (Abandon Blancs)" : "1-0 (Abandon Noirs)");
    }
    showGameOver(`Abandon des ${playerStr}. Victoire des ${winnerStr} !`, "🏳️", "ABANDON");
    updateUI();
}

function showAbandonModal() {
    openDrawResignModal();
}

window.openDrawResignModal = openDrawResignModal;
window.closeDrawResignModal = closeDrawResignModal;
window.confirmClaimDraw = confirmClaimDraw;
function openTheoreticalDrawModal(forceOpen = false) {
    if (!gameActive) return;
    const theoDraw = window.currentTheoreticalDraw || ((typeof detectTheoreticalDraw === 'function') ? detectTheoreticalDraw(numericalBoard, turn, capturedPieces, ndtm) : null);
    if (!theoDraw) return;
    if (!forceOpen && window.declinedTheoreticalDrawId === theoDraw.id) return;

    const modal = document.getElementById('theoreticalDrawModal');
    if (!modal) return;
    const badgeEl = document.getElementById('theoDrawBadge');
    const titleEl = document.getElementById('theoDrawTitle');
    const formulaEl = document.getElementById('theoDrawFormula');
    const descEl = document.getElementById('theoDrawDesc');

    if (badgeEl) badgeEl.textContent = `TABLEBASE ANALYTIQUE ${theoDraw.code}`;
    if (titleEl) titleEl.textContent = (gameMode === 'PvP') ? 'Finale Nulle Théorique Détectée' : '🤖 L\'IA vous propose la Nulle !';
    if (formulaEl) formulaEl.innerHTML = `<span style="color:#ffd700;">${theoDraw.formula}</span> &nbsp;•&nbsp; <span style="color:#b3e5fc; font-weight:normal; font-size:0.92em;">${theoDraw.detailStr}</span>`;
    if (descEl) descEl.innerHTML = `${theoDraw.explanation}<br><br><em style="color:#aaa; font-size:0.92em;">Vous pouvez conclure l'armistice immédiatement (1/2 - 1/2) ou poursuivre librement la partie pour tenter de provoquer une erreur adverse.</em>`;

    if (gameMode === 'AIvsAI') cancelAIMove();
    modal.style.display = 'block';
}

function declineTheoreticalDraw() {
    const modal = document.getElementById('theoreticalDrawModal');
    if (modal) modal.style.display = 'none';
    if (window.currentTheoreticalDraw) {
        window.declinedTheoreticalDrawId = window.currentTheoreticalDraw.id;
    }
    if (gameActive && !replayState.active && ((gameMode === 'PvAI' && turn === 'Black') || (gameMode === 'AIvP' && turn === 'White') || (gameMode === 'AIvsAI'))) {
        scheduleAIMove(600);
    }
}

function acceptTheoreticalDraw() {
    if (!gameActive) return;
    const theoDraw = window.currentTheoreticalDraw || ((typeof detectTheoreticalDraw === 'function') ? detectTheoreticalDraw(numericalBoard, turn, capturedPieces, ndtm) : null);
    const modal = document.getElementById('theoreticalDrawModal');
    if (modal) modal.style.display = 'none';
    closeDrawResignModal();

    gameActive = false;
    gameResult = 'Draw';
    const drawTag = theoDraw ? `1/2-1/2 (Nulle théorique ${theoDraw.code})` : "1/2-1/2 (Accord mutuel)";
    if (gameHistory) {
        gameHistory.push(drawTag);
        renderHistory(gameHistory, window.gameComments, gameMoveTimes);
    }
    if (typeof pgnMoves !== 'undefined' && Array.isArray(pgnMoves)) {
        pgnMoves.push(drawTag);
    }
    const msgHtml = theoDraw
        ? `<div style="font-size: 1.05rem; color: #81d4fa; margin-bottom: 6px; font-weight: bold;">Tablebase ${theoDraw.code} — ${theoDraw.formula}</div><div style="font-size: 0.95rem; color: #ddd;">${theoDraw.detailStr}<br><span style="font-size:0.88em; color:#aaa;">Pacte de nulle théorique conclu (1/2 - 1/2).</span></div>`
        : "Partie déclarée Nulle d'un commun accord.";
    window.lastGameOverSummary = theoDraw
        ? `🤝 Nulle Théorique ${theoDraw.code} (${theoDraw.formula}) — 1/2-1/2`
        : `🤝 Partie Nulle d'un commun accord — 1/2-1/2`;
    showGameOver(msgHtml, "🤝", theoDraw ? `NULLE THÉORIQUE ${theoDraw.code}` : "PARTIE NULLE");
    updateUI();
}

window.openTheoreticalDrawModal = openTheoreticalDrawModal;
window.declineTheoreticalDraw = declineTheoreticalDraw;
window.acceptTheoreticalDraw = acceptTheoreticalDraw;
window.confirmResign = confirmResign;



function showGameOver(message, icon, title = "Partie Terminée") {
    cancelAIMove();
    if (icon === '💀' || icon === '☠️' || (typeof message === 'string' && message.includes('victoire finale'))) {
        soundManager.playSound('funeral');
    }
    const modal = document.getElementById('gameEndModal');
    if (modal) {
        document.getElementById('endGameTitle').textContent = title;
        document.getElementById('endGameMessage').innerHTML = message;
        document.getElementById('endGameIcon').textContent = icon;
        modal.style.display = 'block';
    } else {
        alert(typeof message === 'string' ? message.replace(/<[^>]+>/g, '') : message);
    }

    // AUTOPSIE FEN TERMINALE POST-MORTEM (Dominique Forlot)
    try {
        if (typeof analyzeTerminalFen === 'function' && numericalBoard) {
            const tUp = (title || '').toUpperCase();
            const mUp = (typeof message === 'string' ? message : '').toUpperCase();

            const isRep = tUp.includes('RÉPÉTITION') || tUp.includes('REPETITION') || mUp.includes('RÉPÉTITION') || mUp.includes('REPETITION');
            const isDraw = tUp.includes('NULLE') || mUp.includes('NULLE') || isRep;
            const isRes = tUp.includes('ABANDON') || mUp.includes('ABANDON');
            const isMate = tUp.includes('GOTCHA') || mUp.includes('GOTCHA') || tUp.includes('MAT');
            const isParal = tUp.includes('PÉTRIFICATION') || tUp.includes('PETRIFICATION') || mUp.includes('PÉTRIFICATION') || mUp.includes('PETRIFICATION') || mUp.includes('PARALYSIE') || tUp.includes('§');

            window.terminalAutopsyData = analyzeTerminalFen(numericalBoard, turn, capturedPieces, ndtm, {
                isRepetition: isRep,
                isMutualDraw: isDraw && !isRep,
                isResign: isRes,
                isMate: isMate,
                isParalysis: isParal,
                winner: (gameResult === 'WhiteWins' ? 'White' : (gameResult === 'BlackWins' ? 'Black' : null)),
                loser: (gameResult === 'WhiteWins' ? 'Black' : (gameResult === 'BlackWins' ? 'White' : null))
            });
            if (!window.gorgonPanelState) {
                window.gorgonPanelState = { pinnedCamp: null, previewCamp: null, isCollapsed: false, showGorgonInGameOver: false, userManuallyCollapsedAutopsy: false };
            } else {
                window.gorgonPanelState.isCollapsed = false;
                window.gorgonPanelState.showGorgonInGameOver = false;
                window.gorgonPanelState.userManuallyCollapsedAutopsy = false;
            }
            if (typeof updateGorgonDetailsPanel === 'function') {
                updateGorgonDetailsPanel();
            }
        }
    } catch (e) {
        console.error("Erreur lors de l'autopsie terminale:", e);
    }
}

function playAIMove() {
    cancelAIMove();
    if (!gameActive || replayState.active) return;

    const aiIsWhite = (turn === 'White');
    let move = findBestMove(numericalBoard, window.currentAIDepth || 3, true, aiIsWhite);

    if (!gameActive || replayState.active) return;

    if (!move) {
        // Fallback: If findBestMove returned null but legal moves exist in JS engine, pick one!
        const legalMoves = getLegalMoves(turn, numericalBoard, capturedPieces, ndtm, window.koState);
        if (legalMoves.length > 0) {
            console.warn(`[playAIMove] findBestMove returned null for ${turn} despite ${legalMoves.length} legal moves existing! Using emergency legal move.`);
            move = legalMoves[Math.floor(Math.random() * legalMoves.length)];
        }
    }

    if (!gameActive || replayState.active) return;

    if (move) {
        executeMove(move.startR, move.startC, move.endR, move.endC, move.isUnstack, move.targetIsomerNumCode, move.targetIsomerNotation, !!move.isDoubleUnstack, move.midR, move.midC, !!move.isMirrorDouble);
    } else {
        // AI is genuinely stuck (zero legal moves) -> handleStalemate (Échec et Mat or Pat)
        const inCheck = isPlayerInCheck(numericalBoard, turn, capturedPieces, ndtm);
        handleStalemate(inCheck);
    }
    updateUI();
}

// --- Clock Logic ---
// --- Clock Logic ---
function initClock(waitForStart = false) {
    // Stop any existing timer first
    if (timerInterval) {
        cancelAnimationFrame(timerInterval);
        timerInterval = null;
    }

    // Hide all clocks first
    ['white-clock', 'black-clock'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.style.display = 'none';
    });

    if (!clockSettings.enabled) return;

    // Initialize times
    const totalMs = clockSettings.initialTimeMinutes * 60 * 1000;
    whiteTime = totalMs;
    blackTime = totalMs;
    gameMoveTimes = [];
    window.gameMoveTimes = gameMoveTimes;
    turnStartTime = null;
    window.turnStartTime = null;

    // Show needed clocks
    const wc = document.getElementById('white-clock');
    const bc = document.getElementById('black-clock');

    if (wc) wc.style.display = 'block';
    if (bc) bc.style.display = 'block';

    updateClockDisplay();
    // Do not start loop immediately. Wait for user click.
    // Do not start loop immediately in PvP. Wait for user click.
    if (waitForStart) {
        waitingForClockStart = true;
        updateUI(); // To show the prompt
    } else {
        waitingForClockStart = false; // Reset if not waiting
        if (gameActive && clockSettings.enabled) {
            turnStartTime = performance.now();
            window.turnStartTime = turnStartTime;
            startClockLoop();
        }
    }
}

window.handleClockClick = function (event) {
    if (event && event.stopPropagation) event.stopPropagation();
    if (!gameActive) return;
    if (clockSettings.enabled && !timerInterval && waitingForClockStart) {
        waitingForClockStart = false;
        turnStartTime = performance.now();
        window.turnStartTime = turnStartTime;
        startClockLoop();
        const clocks = document.querySelectorAll('.embedded-clock');
        clocks.forEach(c => c.style.color = '#fff'); // Reset colors
        updateUI(); // Restore normal message
        return;
    }
    // Option 3: Clic sur le temps du joueur au trait ouvre le modal Nulle / Forfait
    openDrawResignModal();
};

function startClockLoop() {
    if (timerInterval) cancelAnimationFrame(timerInterval);
    lastTime = performance.now();
    if (!turnStartTime) {
        turnStartTime = performance.now();
        window.turnStartTime = turnStartTime;
    }
    const loop = (timestamp) => {
        if (!gameActive || !clockSettings.enabled || (window.replayState && window.replayState.active)) {
            timerInterval = null;
            return;
        }
        const delta = timestamp - lastTime;
        lastTime = timestamp;

        if (turn === 'White') whiteTime -= delta;
        else if (turn === 'Black') blackTime -= delta;

        if (whiteTime <= 0 || blackTime <= 0) {
            handleTimeOut();
        }

        updateClockDisplay();
        timerInterval = requestAnimationFrame(loop);
    };
    timerInterval = requestAnimationFrame(loop);
}

function handleTimeOut() {
    gameActive = false;
    let winner = '';
    let msg = '';

    if (whiteTime <= 0) {
        msg = "Les Blancs ont perdu au Temps !";
        winner = 'BlackWins';
    } else if (blackTime <= 0) {
        msg = "Les Noirs ont perdu au Temps !";
        winner = 'WhiteWins';
    }

    // Stop clock
    if (timerInterval) cancelAnimationFrame(timerInterval);

    gameResult = winner;
    showGameOver(msg, "⏱️");
}

function saveClockSettings() {
    const chk = document.getElementById('clockEnabled');
    const tInp = document.getElementById('clockTime');
    const iInp = document.getElementById('clockIncrement');
    const enabled = chk ? chk.checked : false;
    const time = tInp ? Math.max(1, parseInt(tInp.value, 10) || 10) : 10;
    const inc = iInp ? Math.max(0, parseInt(iInp.value, 10) || 0) : 0;
    clockSettings = { enabled, initialTimeMinutes: time, incrementSeconds: inc };
    window.clockSettings = clockSettings; // Keep global reference in sync
    try {
        localStorage.setItem('triagon_clock_settings', JSON.stringify(clockSettings));
    } catch (e) { }
    toggleClockMenu();
    if (confirm("Démarrer une nouvelle partie avec ces paramètres ?")) {
        initGame();
    } else {
        const totalMs = clockSettings.initialTimeMinutes * 60 * 1000;
        whiteTime = totalMs;
        blackTime = totalMs;
        const shouldWait = (gameMode === 'PvP' && clockSettings.enabled);
        initClock(shouldWait);
        updateUI();
    }
}

// --- Save/Load Logic ---
async function saveGame() {
    const saveBtn = document.querySelector('#saveModal button[onclick*="saveGame"]');
    const originalText = saveBtn ? saveBtn.textContent : "Sauvegarder";
    if (saveBtn) {
        saveBtn.textContent = "⏳ En cours...";
        saveBtn.disabled = true;
    }

    try {
        const gameState = await exportGameAction();
        const nameInput = document.getElementById('saveNameInput');
        if (nameInput) nameInput.value = "";
        if (typeof renderSaveList === 'function') await renderSaveList();

        if (saveBtn) {
            saveBtn.textContent = "✅ Sauvegardé !";
            saveBtn.style.backgroundColor = "#2e7d32";
            setTimeout(() => {
                saveBtn.textContent = originalText;
                saveBtn.style.backgroundColor = "#4caf50";
                saveBtn.disabled = false;
            }, 1200);
        }

        const dirHandle = typeof getCustomSaveDirectoryHandle === 'function' ? getCustomSaveDirectoryHandle() : null;
        const gName = (gameState && gameState.name) ? gameState.name : "Votre partie";
        if (!dirHandle) {
            alert(`💾 Partie sauvegardée avec succès !\n\n"${gName}" a été ajoutée à vos sauvegardes.`);
        }
    } catch (err) {
        console.error("Erreur saveGame:", err);
        alert("Erreur lors de la sauvegarde : " + err.message);
        if (saveBtn) {
            saveBtn.textContent = originalText;
            saveBtn.disabled = false;
        }
    }
}

function loadSaveStateDirectly(save, resetToStart = false) {
    if (!save) return;
    setLoadedGameNameDisplay(save.name || null);

    const startFen = save.initialFen || (save.positionHistoryFull && save.positionHistoryFull.length > 0 ? save.positionHistoryFull[0] : save.fen);
    const targetFen = resetToStart ? startFen : (save.fenFinal || save.fen || startFen);

    const initData = (typeof parseFEN === 'function' && startFen) ? parseFEN(startFen) : null;
    const finalData = (typeof parseFEN === 'function' && targetFen) ? parseFEN(targetFen) : null;

    // Synchroniser NDTM et effectif initial avec la sauvegarde (sans retomber sur le défaut 5! 5)
    const targetNdtm = save.ndtm || (finalData && finalData.ndtm) || (initData && initData.ndtm) || 5;
    window.ndtm = targetNdtm;
    ndtm = targetNdtm;

    let targetInitialCount = save.initialCount || (finalData && finalData.initialCount) || (initData && initData.initialCount) || null;
    if (!targetInitialCount && save.initialInventory && save.initialInventory.White) {
        targetInitialCount = save.initialInventory.White.C;
    }
    if (!targetInitialCount) {
        targetInitialCount = targetNdtm;
    }

    // 1. Initial Load from FEN (handles basic board/turn/score)
    if (targetFen) {
        loadFEN(targetFen, true);
    }

    // 2. Precision Restore (Override FEN with exact saved state if valid)
    const boardToRestore = resetToStart
        ? (save.initialBoard || (typeof parseFEN === 'function' && startFen ? parseFEN(startFen)?.board : null) || save.board)
        : (save.boardFinal || save.board);

    if (boardToRestore && Array.isArray(boardToRestore) && boardToRestore.length === 9) {
        numericalBoard = JSON.parse(JSON.stringify(boardToRestore));
    }
    window.numericalBoard = numericalBoard;

    window.initialTurn = (initData && initData.turn) ? initData.turn : (save.initialTurn || 'White');
    window.startMoveNumber = save.startMoveNumber || (initData && initData.moveNumber) || 1;

    turn = resetToStart
        ? window.initialTurn
        : (save.turnFinal || save.turn || (finalData && finalData.turn) || 'White');
    window.turn = turn;

    gameHistory = resetToStart
        ? []
        : [...(save.history || [])].map(m => typeof m === 'string' ? m.replace(/\(Mat\)/gi, 'Gotcha !').replace(/(?<![\p{L}\p{N}])Mat(?![\p{L}\p{N}])/gui, 'Gotcha !') : m);

    if (save.initialInventory) {
        initialInventory = JSON.parse(JSON.stringify(save.initialInventory));
        ['White', 'Black'].forEach(color => {
            if (initialInventory[color]) {
                const maxAK = Math.max(initialInventory[color]['A'] || 0, initialInventory[color]['K'] || 0);
                initialInventory[color]['A'] = maxAK;
                initialInventory[color]['K'] = maxAK;
            }
        });
    } else if (targetInitialCount) {
        initialInventory = {
            'White': { 'C': targetInitialCount, 'B': targetInitialCount, 'A': targetInitialCount, 'K': targetInitialCount, 'O': 0 },
            'Black': { 'C': targetInitialCount, 'B': targetInitialCount, 'A': targetInitialCount, 'K': targetInitialCount, 'O': 0 }
        };
    } else {
        initialInventory = null;
    }
    window.initialInventory = initialInventory;

    if (save.captured && (Object.keys(save.captured.White || {}).length > 0 || Object.keys(save.captured.Black || {}).length > 0)) {
        capturedPieces = JSON.parse(JSON.stringify(save.captured));
        ['White', 'Black'].forEach(color => {
            if (capturedPieces[color]) {
                const maxAK = Math.max(capturedPieces[color]['A'] || 0, capturedPieces[color]['K'] || 0);
                capturedPieces[color]['A'] = maxAK;
                capturedPieces[color]['K'] = maxAK;
            }
        });
    } else {
        recalculateCapturedPieces(numericalBoard, true);
    }
    window.capturedPieces = capturedPieces;

    window.koState = save.ko || null;
    window.metaState = save.meta || null;
    omniSwapSequenceCount = save.omniCount || 0;
    boardOrientation = save.orientation || 0;
    gameMode = save.mode || 'PvAI';
    window.positionHistoryFull = resetToStart
        ? [startFen]
        : (save.positionHistoryFull || (save.initialFen ? [save.initialFen, save.fen].filter(Boolean) : [save.fen]));
    window.playerDeathNotified = save.playerDeathNotified || { 'White': false, 'Black': false };

    playerStatus = save.playerStatus || {
        'White': 'Alive',
        'Black': 'Alive'
    };

    window.gameComments = resetToStart ? {} : (save.gameComments || save.comments || {});
    gameMoveTimes = resetToStart ? [] : (save.moveTimes || []);
    window.gameMoveTimes = gameMoveTimes;

    gameActive = save.gameActive !== undefined ? save.gameActive : true;
    gameResult = resetToStart ? null : (save.gameResult || null);

    if (resetToStart && startFen) {
        loadFEN(startFen, false);
    }

    if (save.timer) {
        clockSettings = save.timer.settings;
        const chk = document.getElementById('clockEnabled');
        if (chk) chk.checked = clockSettings.enabled;
        const tInp = document.getElementById('clockTime');
        if (tInp) tInp.value = clockSettings.initialTimeMinutes;
        const iInp = document.getElementById('clockIncrement');
        if (iInp) iInp.value = clockSettings.incrementSeconds;
    }

    gameActive = true;
    const saveModal = document.getElementById('saveModal');
    if (saveModal) saveModal.style.display = 'none';

    if (resetToStart) {
        document.getElementById('message').textContent = `Position Initiale chargée. Résolvez le problème !`;
    } else {
        document.getElementById('message').textContent = `Partie reprise.`;
    }

    const modeSel = document.getElementById('gameMode');
    if (modeSel) modeSel.value = gameMode;

    initClock();
    if (!resetToStart && save.timer && clockSettings.enabled) {
        whiteTime = save.timer.white;
        blackTime = save.timer.black;
    }

    updateUI();
    renderHistory(gameHistory, window.gameComments, gameMoveTimes);
}

function loadSavedGame(index, resetToStart = false) {
    const saves = getSaves();
    const save = saves[index];
    if (!save) return;

    if (!confirm(resetToStart ?
        `Charger la POSITION INITIALE de "${save.name}" ?\n(Pour résoudre le problème/étude)` :
        `Charger la PARTIE "${save.name}" ?\n(Reprendre la partie en cours)`)) return;

    loadSaveStateDirectly(save, resetToStart);
}

async function loadCustomDirectoryGame(fileName, mode) {
    if (typeof readCustomDirectoryFile !== 'function') return;
    const text = await readCustomDirectoryFile(fileName);
    if (!text) return;

    let state = null;
    try {
        const jsonState = JSON.parse(text);
        if (jsonState && (jsonState.fen || jsonState.history)) state = jsonState;
    } catch (e) { }

    if (!state) {
        state = importGameFromPGN(text);
    }

    if (!state || !state.fen) {
        alert("Impossible de charger la partie depuis le fichier : " + fileName);
        return;
    }

    const cleanName = fileName.replace(/\.(pgn|txt)$/i, '');
    state.name = cleanName;

    const fullState = {
        ...state,
        board: state.boardFinal || state.board || numericalBoard,
        turn: state.turnFinal || state.turn || (typeof parseFEN === 'function' ? parseFEN(state.fenFinal || state.fen)?.turn : 'White'),
        captured: state.captured || null,
        playerStatus: state.playerStatus || playerStatus,
        gameActive: state.gameActive !== undefined ? state.gameActive : gameActive,
        gameResult: state.gameResult || gameResult,
        initialInventory: state.initialInventory || null,
        ndtm: state.ndtm || (state.fen ? parseFEN(state.fen)?.ndtm : null) || 5,
        initialCount: state.initialCount || (state.fen ? parseFEN(state.fen)?.initialCount : null) || state.ndtm || 5,
        initialFen: state.fen,
        fen: state.fenFinal || state.fen
    };

    if (mode === 'replay') {
        launchReplayWithSave(fullState);
    } else if (mode === 'resume') {
        if (!confirm(`Charger la PARTIE "${cleanName}" ?\n(Reprendre la partie en cours)`)) return;
        loadSaveStateDirectly(fullState, false);
    } else if (mode === 'problem') {
        if (!confirm(`Charger la POSITION INITIALE de "${cleanName}" ?\n(Pour résoudre le problème/étude)`)) return;
        loadSaveStateDirectly(fullState, true);
    }
}

async function deleteCustomDirectoryGame(fileName) {
    if (!confirm(`Supprimer définitivement le fichier "${fileName}" du dossier ?`)) return;
    if (typeof deleteCustomDirectoryFile === 'function') {
        const ok = await deleteCustomDirectoryFile(fileName);
        if (ok && typeof renderSaveList === 'function') {
            await renderSaveList();
        }
    }
}

function deleteSave(index) {
    if (!confirm("Supprimer cette sauvegarde définitivement ?")) return;
    const saves = getSaves();
    saves.splice(index, 1);
    saveSaves(saves);
}

// --- Replay Logic ---
function launchReplayWithSave(save) {
    if (!save) return;
    const saveModal = document.getElementById('saveModal');
    if (saveModal) saveModal.style.display = 'none';

    const modeSelect = document.getElementById('gameMode');

    // Reset global UI state
    selectedSquare = null;
    lastMoveState = null;
    boardOrientation = save.orientation || 0;

    // Restore global gameMode
    gameMode = save.mode || 'PvAI';
    if (modeSelect) modeSelect.value = gameMode;

    // Ensure history array has the correct starting position
    let historyList = (save.positionHistoryFull && save.positionHistoryFull.length > 0)
        ? [...save.positionHistoryFull].filter(f => typeof f === 'string' && f.trim().length > 0)
        : [save.initialFen || save.fen];

    if (!historyList || historyList.length === 0) {
        historyList = [save.initialFen || save.fen || START_FEN];
    }

    // Healing check: if historyList[0] was corrupted to standard START_FEN on an edited game
    if (historyList.length > 0) {
        const isStandard0 = historyList[0].startsWith("kcgkc/bgkcgb/cbkbkbc/8/9/8/CBKBKBC/BGKCGB/KCGKC") ||
            historyList[0].startsWith("kc1kc/1g1g2/2b1b2/4k3/9/3K4/2B1B2/G1G1/CK1CK");
        if (isStandard0) {
            if (save.initialFen && !save.initialFen.startsWith("kcgkc/bgkcgb/cbkbkbc") && !save.initialFen.startsWith("kc1kc/1g1g2")) {
                historyList[0] = save.initialFen;
            } else if (save.fen && (historyList.length === 1 || (save.history && save.history.length === 0))) {
                historyList[0] = save.fen;
            }
        }
    }

    const initFen = save.initialFen || (historyList && historyList[0]) || save.fen;
    const initData = (typeof parseFEN === 'function' && initFen) ? parseFEN(initFen) : null;
    const finalData = (typeof parseFEN === 'function' && save.fenFinal) ? parseFEN(save.fenFinal) : null;

    const targetNdtm = save.ndtm || (initData && initData.ndtm) || (finalData && finalData.ndtm) || 5;
    window.ndtm = targetNdtm;
    ndtm = targetNdtm;

    let targetInitialCount = save.initialCount || (initData && initData.initialCount) || (finalData && finalData.initialCount) || null;
    if (!targetInitialCount && save.initialInventory && save.initialInventory.White) {
        targetInitialCount = save.initialInventory.White.C;
    }
    if (!targetInitialCount) {
        targetInitialCount = targetNdtm;
    }

    window.initialTurn = (initData && initData.turn) ? initData.turn : (save.initialTurn || 'White');
    window.startMoveNumber = save.startMoveNumber || (initData && initData.moveNumber) || 1;

    const sanitizeHistory = (arr) => (arr || []).map(m => typeof m === 'string' ? m.replace(/\(Mat\)/gi, 'Gotcha !').replace(/(?<![\p{L}\p{N}])Mat(?![\p{L}\p{N}])/gui, 'Gotcha !') : m);
    if (save.history) {
        save.history = sanitizeHistory(save.history);
    }

    const saveComments = save.gameComments || save.comments || (typeof window !== 'undefined' ? window.gameComments : null) || {};
    const saveMoveTimes = save.moveTimes || (typeof window !== 'undefined' ? window.moveTimes : null) || [];

    if (typeof timerInterval !== 'undefined' && timerInterval) {
        cancelAnimationFrame(timerInterval);
        timerInterval = null;
    }
    replayState = {
        active: true,
        currentIndex: 0,
        history: historyList,
        gameData: save,
        comments: saveComments,
        moveTimes: saveMoveTimes,
        originalMode: modeSelect ? modeSelect.value : (save.mode || 'PvAI')
    };
    window.replayState = replayState;

    gameHistory = sanitizeHistory(save.history);
    window.positionHistoryFull = [...historyList];
    if (save.initialInventory) {
        initialInventory = JSON.parse(JSON.stringify(save.initialInventory));
        ['White', 'Black'].forEach(color => {
            if (initialInventory[color]) {
                const maxAK = Math.max(initialInventory[color]['A'] || 0, initialInventory[color]['K'] || 0);
                initialInventory[color]['A'] = maxAK;
                initialInventory[color]['K'] = maxAK;
            }
        });
    } else if (targetInitialCount) {
        initialInventory = {
            'White': { 'C': targetInitialCount, 'B': targetInitialCount, 'A': targetInitialCount, 'K': targetInitialCount, 'O': 0 },
            'Black': { 'C': targetInitialCount, 'B': targetInitialCount, 'A': targetInitialCount, 'K': targetInitialCount, 'O': 0 }
        };
    } else {
        initialInventory = null;
    }
    window.initialInventory = initialInventory;

    const replayControls = document.getElementById('replay-controls');
    if (replayControls) replayControls.style.display = 'flex';
    const mainControls = document.getElementById('main-controls');
    if (mainControls) mainControls.style.display = 'none';

    if (window.gorgonPanelState) {
        window.gorgonPanelState.isCollapsed = true;
        window.gorgonPanelState.pinnedCamp = null;
        window.gorgonPanelState.isPinned = false;
        window.gorgonPanelState.showGorgonInGameOver = false;
        window.gorgonPanelState.userManuallyCollapsedAutopsy = false;
    }
    renderHistory(gameHistory, saveComments, saveMoveTimes, -1, window.initialTurn, window.startMoveNumber);
    setLoadedGameNameDisplay(save.name || 'Partie en replay');
    replayAction('start');
}

function startReplay(index, skipConfirm = true) {
    const save = getSaves()[index];
    if (!save) return;
    if (!skipConfirm && !confirm(`Revoir la partie "${save.name}" ?`)) return;
    launchReplayWithSave(save);
}

function replayAction(action) {
    if (!replayState.active) return;
    if (action === 'start') replayState.currentIndex = 0;
    else if (action === 'prev' && replayState.currentIndex > 0) replayState.currentIndex--;
    else if (action === 'next' && replayState.currentIndex < replayState.history.length - 1) replayState.currentIndex++;
    else if (action === 'end') replayState.currentIndex = replayState.history.length - 1;
    else if (action === 'goto') {
        // replayState.currentIndex est déjà positionné
    }
    else if (action === 'rotate') {
        boardOrientation = (boardOrientation + 1) % 6;
    }
    else if (action === 'hint') {
        triggerMainGameAnalysis();
        return; // Don't reload FEN
    }

    loadFEN(replayState.history[replayState.currentIndex], false, true); // Force manual mode during replay

    // Ensure scoreboard is accurate even if we didn't have initialInventory in FEN
    if (!initialInventory && replayState.gameData.initialInventory) {
        initialInventory = JSON.parse(JSON.stringify(replayState.gameData.initialInventory));
    }

    // 1. Détection du dernier coup joué (pour illumination dorée last-move)
    let lastMove = null;
    if (replayState.currentIndex > 0 && replayState.gameData && replayState.gameData.history) {
        const prevMoveNot = replayState.gameData.history[replayState.currentIndex - 1];
        if (prevMoveNot) {
            const algMatches = prevMoveNot.match(/[a-i]\d/g);
            if (algMatches && algMatches.length >= 2) {
                const p1 = algToCoord(algMatches[0]);
                const p2 = algToCoord(algMatches[1]);
                lastMove = { startR: p1.r, startC: p1.c, endR: p2.r, endC: p2.c };
            }
        }
    }

    // 2. Détection des familles Royales (Bénédiction du Styx) et Menaces / Échec / Mat
    const inCheck = isPlayerInCheck(numericalBoard, turn, capturedPieces, ndtm);
    const pCaught = capturedPieces[turn];
    const royalPositions = [];
    const highlights = [];

    const types = ['C', 'B', 'A', 'K'];
    const myRoyalTypes = new Set();
    if (pCaught) {
        types.forEach(t => {
            const totalLost = (pCaught[t] || 0);
            if (totalLost >= ndtm - 1) myRoyalTypes.add(t);
        });

        for (let r = 0; r < numericalBoard.length; r++) {
            for (let c = 0; c < numericalBoard[r].length; c++) {
                const info = decodePiece(numericalBoard[r][c]);
                if (info.stack && info.stack.some(p => p.color === turn && myRoyalTypes.has(p.type))) {
                    royalPositions.push({ r, c });
                }
            }
        }
    }

    let isMate = false;
    if (inCheck) {
        const legal = getLegalMoves(turn, numericalBoard, capturedPieces, ndtm, window.koState);
        if (!legal || legal.length === 0) {
            isMate = true;
        }
    }
    const isLastMoveOfGame = (replayState.currentIndex === replayState.history.length - 1);
    const gRes = replayState.gameData && (replayState.gameData.result || replayState.gameData.gameResult);
    if (isLastMoveOfGame && (gRes === 'WhiteWins' || gRes === 'BlackWins') && inCheck) {
        isMate = true;
    }

    if (inCheck || isMate) {
        for (let r = 0; r < numericalBoard.length; r++) {
            for (let c = 0; c < numericalBoard[r].length; c++) {
                const info = decodePiece(numericalBoard[r][c]);
                if (info.stack && info.stack.some(p => p.color === turn && myRoyalTypes.has(p.type))) {
                    if (isPieceUnderThreatQuick(r, c, turn, numericalBoard)) {
                        highlights.push({ r, c, type: isMate ? 'mate-highlight' : 'check-highlight' });
                    }
                }
            }
        }
    }

    renderBoard(numericalBoard, turn, boardOrientation, lastMove, null, highlights, handleSquareClick, royalPositions);
    renderScoreboard(capturedPieces, initialInventory, ndtm, gameMode);

    // 3. Synchronisation statique des pendules / temps de réflexion cumulés en mode Relecture (jamais de défilement)
    const rMoveTimes = replayState.moveTimes || (replayState.gameData && replayState.gameData.moveTimes) || [];
    const hasRemainingData = rMoveTimes.some(mt => mt && mt.remainingStr);
    const hasElapsedData = rMoveTimes.some(mt => mt && mt.elapsedStr);
    const hasClockData = hasRemainingData || hasElapsedData || (replayState.gameData && (replayState.gameData.clockSettings?.enabled || replayState.gameData.timer));
    if (hasClockData) {
        const parseElapsedMs = (str) => {
            if (!str || typeof str !== 'string') return 0;
            const s = str.trim();
            let m;
            if ((m = s.match(/^(\d+)\s*h\s*(\d+)\s*m\s*(\d+(?:\.\d+)?)\s*s?$/i))) {
                return (parseInt(m[1], 10) * 3600 + parseInt(m[2], 10) * 60 + parseFloat(m[3])) * 1000;
            }
            if ((m = s.match(/^(\d+)\s*m\s*(\d+(?:\.\d+)?)\s*s?$/i))) {
                return (parseInt(m[1], 10) * 60 + parseFloat(m[2])) * 1000;
            }
            if ((m = s.match(/^(\d+(?:\.\d+)?)\s*ms$/i))) {
                return parseFloat(m[1]);
            }
            if ((m = s.match(/^(\d+(?:\.\d+)?)\s*s$/i))) {
                return parseFloat(m[1]) * 1000;
            }
            if ((m = s.match(/^(\d+):(\d+(?:\.\d+)?)$/))) {
                return (parseInt(m[1], 10) * 60 + parseFloat(m[2])) * 1000;
            }
            return 0;
        };
        const formatCumulMs = (ms) => {
            const totalSec = Math.max(0, Math.round(ms / 1000));
            const mins = Math.floor(totalSec / 60);
            const secs = totalSec % 60;
            return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
        };

        const startsWithBlack = (window.initialTurn === 'Black');
        const upTo = replayState.currentIndex - 1;

        if (hasElapsedData && !hasRemainingData) {
            // Mode cumulatif des temps de réflexion respectifs Blancs / Noirs
            let wCumulMs = 0;
            let bCumulMs = 0;
            for (let i = 0; i <= upTo; i++) {
                const mt = rMoveTimes[i];
                if (!mt || !mt.elapsedStr) continue;
                const deltaMs = parseElapsedMs(mt.elapsedStr);
                const isWhiteMove = startsWithBlack ? (i % 2 === 1) : (i % 2 === 0);
                if (isWhiteMove) wCumulMs += deltaMs;
                else bCumulMs += deltaMs;
            }
            updateClockDisplay(formatCumulMs(wCumulMs), formatCumulMs(bCumulMs));
        } else {
            // Mode pendule à compte à rebours ([%clk])
            let initMins = (replayState.gameData.clockSettings && replayState.gameData.clockSettings.initialTimeMinutes) ||
                (replayState.gameData.timer && replayState.gameData.timer.settings && replayState.gameData.timer.settings.initialTimeMinutes) || 0;
            let initTimeStr = '';
            if (initMins > 0) {
                initTimeStr = `${initMins.toString().padStart(2, '0')}:00`;
            } else {
                // Déduire le temps initial réel depuis le 1er [%clk] + [%emt] du PGN (ex: 89:58 + 2s -> 90:00)
                const firstClk = rMoveTimes.find(mt => mt && mt.remainingStr);
                if (firstClk) {
                    const remMs = parseElapsedMs(firstClk.remainingStr);
                    const elpMs = parseElapsedMs(firstClk.elapsedStr);
                    const estTotalMs = remMs + elpMs;
                    const nearestMin = Math.round(estTotalMs / 60000);
                    if (nearestMin > 0 && Math.abs(estTotalMs - nearestMin * 60000) <= 15000) {
                        initTimeStr = `${nearestMin.toString().padStart(2, '0')}:00`;
                    } else {
                        initTimeStr = formatCumulMs(estTotalMs);
                    }
                } else {
                    initTimeStr = '10:00';
                }
            }
            let wTimeStr = initTimeStr;
            let bTimeStr = initTimeStr;
            for (let i = 0; i <= upTo; i++) {
                const mt = rMoveTimes[i];
                if (!mt || !mt.remainingStr) continue;
                const isWhiteMove = startsWithBlack ? (i % 2 === 1) : (i % 2 === 0);
                if (isWhiteMove) wTimeStr = mt.remainingStr;
                else bTimeStr = mt.remainingStr;
            }
            updateClockDisplay(wTimeStr, bTimeStr);
        }
    }

    // 4. Mise à jour de l'historique avec mise en valeur du coup actif
    const activeMoveIdx = replayState.currentIndex > 0 ? (replayState.currentIndex - 1) : -1;
    renderHistory(gameHistory, replayState.comments || {}, rMoveTimes, activeMoveIdx, window.initialTurn, window.startMoveNumber);

    // Update counter and message with round-based notation
    const counter = document.getElementById('move-counter');
    const msg = document.getElementById('message');
    const playersCount = gameMode.includes('3') ? 3 : 2;
    const totalMoves = replayState.history.length - 1;
    const totalRounds = Math.max(1, Math.ceil(totalMoves / playersCount));
    const initTurn = window.initialTurn || 'White';
    const startNum = window.startMoveNumber || 1;

    if (counter) {
        if (replayState.currentIndex === 0) {
            counter.textContent = `0 / ${totalRounds}`;
        } else {
            const moveIdx = replayState.currentIndex - 1;
            let roundNum;
            if (initTurn === 'Black') {
                roundNum = (moveIdx === 0) ? startNum : (Math.floor((moveIdx - 1) / 2) + startNum + 1);
            } else {
                roundNum = Math.floor(moveIdx / playersCount) + startNum;
            }
            counter.textContent = `${roundNum} / ${totalRounds}`;
        }
    }

    if (msg) {
        if (replayState.currentIndex === 0) {
            msg.innerHTML = "Position Initiale";
        } else if (replayState.gameData.history) {
            const moveIdx = replayState.currentIndex - 1;
            let roundNum, prefix;
            if (initTurn === 'Black') {
                if (moveIdx === 0) {
                    roundNum = startNum;
                    prefix = `${roundNum} … `;
                } else {
                    roundNum = Math.floor((moveIdx - 1) / 2) + startNum + 1;
                    prefix = (moveIdx % 2 === 1) ? `${roundNum}. ` : `${roundNum} … `;
                }
            } else {
                roundNum = Math.floor(moveIdx / playersCount) + startNum;
                const playerPos = moveIdx % playersCount;
                prefix = (playerPos === 1) ? `${roundNum}... ` : (playerPos === 2 ? `${roundNum}...*... ` : `${roundNum}. `);
            }

            const rawNotation = replayState.gameData.history[moveIdx] || '';
            const nMode = (typeof getNotationMode === 'function') ? getNotationMode() : 'glyphs';
            const displayNotation = (typeof convertMoveNotation === 'function') ? convertMoveNotation(rawNotation, nMode, true) : rawNotation;
            const moveNotation = displayNotation.replace(/\(Mat\)/gi, 'Gotcha !').replace(/(?<![\p{L}\p{N}])Mat(?![\p{L}\p{N}])/gui, 'Gotcha !');
            let timeInfo = '';
            const mt = rMoveTimes[moveIdx];
            if (mt) {
                const el = mt.elapsedStr || (mt.elapsedMs ? `${Math.round(mt.elapsedMs / 1000)}s` : '');
                const rem = mt.remainingStr || '';
                if (el && rem) timeInfo = ` <span class="move-time-tag" style="font-size:0.85em;">⏱️ ${el} (Pendule : ${rem})</span>`;
                else if (el) timeInfo = ` <span class="move-time-tag" style="font-size:0.85em;">⏱️ ${el}</span>`;
            }
            let checkMsg = '';
            const lastHistoryEntry = (replayState.gameData && replayState.gameData.history)
                ? (replayState.gameData.history[replayState.gameData.history.length - 1] || '')
                : '';
            const isParalysis = lastHistoryEntry.includes('Paralysie') || lastHistoryEntry.includes('Pat');

            if (isMate) {
                const subtitle = (typeof getGotchaSubtitle === 'function')
                    ? getGotchaSubtitle(numericalBoard, turn, capturedPieces, ndtm)
                    : "";
                const winner = (turn === 'White' ? 'Black' : 'White');
                const winnerFr = (winner === 'White' ? 'Blancs' : 'Noirs');
                const fullSubtitle = subtitle ? ` — ${subtitle}` : '';
                checkMsg = ` <span style="color:#ff5252; font-weight:bold;">🎯 GOTCHA ! Victoire des ${winnerFr}${fullSubtitle}</span>`;
            } else if (isLastMoveOfGame && isParalysis) {
                const winnerFr = (gRes === 'WhiteWins' ? 'Blancs' : (gRes === 'BlackWins' ? 'Noirs' : ''));
                if (winnerFr) {
                    checkMsg = ` <span style="color:#ffd700; font-weight:bold;">🐍 Victoire des ${winnerFr} par Paralysie !</span>`;
                }
            } else if (isLastMoveOfGame && (gRes === 'WhiteWins' || gRes === 'BlackWins')) {
                const winnerFr = (gRes === 'WhiteWins' ? 'Blancs' : 'Noirs');
                const loser = (gRes === 'WhiteWins' ? 'Black' : 'White');
                const pCaught = capturedPieces[loser] || {};
                let decimationSubtitle = "Quota atteint !";
                if ((pCaught['C'] || 0) >= ndtm) decimationSubtitle = "Le ▲ est tombé !";
                else if (((pCaught['A'] || 0) >= ndtm) || ((pCaught['K'] || 0) >= ndtm)) decimationSubtitle = "Le ■ est tombé !";
                else if ((pCaught['B'] || 0) >= ndtm) decimationSubtitle = "Le ● est tombé !";
                checkMsg = ` <span style="color:#ffd700; font-weight:bold;">🎯 GOTCHA ! Victoire des ${winnerFr} — ${decimationSubtitle}</span>`;
            } else if (inCheck) {
                checkMsg = ` <span style="color:#ff8a80; font-weight:bold;">⚠️ ÉCHEC !</span>`;
            }

            msg.innerHTML = `${prefix}<strong>${moveNotation}</strong>${timeInfo}${checkMsg}`;
        }
    }

    // Refresh Replay FEN field
    const fenDisplay = document.getElementById('replayFenDisplay');
    if (fenDisplay) {
        const curF = replayState.history[replayState.currentIndex];
        const mode = (typeof getNotationMode === 'function') ? getNotationMode() : 'glyphs';
        fenDisplay.value = (typeof convertFenNotation === 'function') ? convertFenNotation(curF, mode) : curF;
    }

    // Display Comment
    const commentDisplay = document.getElementById('replayCommentDisplay');
    if (commentDisplay) {
        commentDisplay.textContent = ""; // Reset
        const comments = (replayState.comments || (replayState.gameData && replayState.gameData.comments) || {});
        if (replayState.currentIndex > 0) {
            const moveIdx = replayState.currentIndex - 1;
            if (comments[moveIdx] || comments[String(moveIdx)]) {
                commentDisplay.textContent = comments[moveIdx] || comments[String(moveIdx)];
            }
        } else if (replayState.currentIndex === 0) {
            const initComment = comments[-1] || comments['-1'];
            if (initComment) {
                commentDisplay.textContent = initComment;
            } else {
                commentDisplay.innerHTML = '<span style="opacity: 0.6; font-size: 0.85em;">💬 Cliquer pour ajouter un commentaire d\'introduction (problème / composition)...</span>';
            }
        }
    }
    if (typeof updateExhaustiveAnalysisIfOpen === 'function') {
        updateExhaustiveAnalysisIfOpen();
    }

    // Autopsie FEN en mode Relecture sur le dernier coup
    if (isLastMoveOfGame && typeof analyzeTerminalFen === 'function') {
        const lastHist = (replayState.gameData && replayState.gameData.history)
            ? (replayState.gameData.history[replayState.gameData.history.length - 1] || '')
            : '';
        const isParalysis = lastHist.includes('Paralysie') || lastHist.includes('Pétrification') || lastHist.includes('Petrification') || lastHist.includes('Pat') || lastHist.includes('§');
        const isRepetition = lastHist.includes('Répétition') || lastHist.includes('Repetition') || (gRes === 'Draw' && lastHist.includes('Ko'));
        const isMutualDraw = (gRes === 'Draw' || gRes === '1/2-1/2') && !isRepetition;
        const isResign = lastHist.includes('Abandon');

        window.terminalAutopsyData = analyzeTerminalFen(numericalBoard, turn, capturedPieces, ndtm, {
            isMate: isMate,
            isParalysis: isParalysis,
            isRepetition: isRepetition,
            isMutualDraw: isMutualDraw,
            isResign: isResign,
            result: gRes,
            winner: (gRes === 'WhiteWins' ? 'White' : (gRes === 'BlackWins' ? 'Black' : null)),
            loser: (gRes === 'WhiteWins' ? 'Black' : (gRes === 'BlackWins' ? 'White' : null))
        });
        if (!window.gorgonPanelState) {
            window.gorgonPanelState = { pinnedCamp: null, previewCamp: null, isCollapsed: false, showGorgonInGameOver: false, userManuallyCollapsedAutopsy: false, isPinned: false };
        } else {
            window.gorgonPanelState.isCollapsed = false;
            if (!window.gorgonPanelState.pinnedCamp && !window.gorgonPanelState.isPinned) {
                window.gorgonPanelState.showGorgonInGameOver = false;
            }
            window.gorgonPanelState.userManuallyCollapsedAutopsy = false;
        }
    } else {
        window.terminalAutopsyData = null;
        if (window.gorgonPanelState) {
            const isPinned = window.gorgonPanelState.isPinned || !!window.gorgonPanelState.pinnedCamp;
            if (!isPinned) {
                window.gorgonPanelState.isCollapsed = true;
            }
            window.gorgonPanelState.userManuallyCollapsedAutopsy = false;
        }
    }
    if (typeof updateGorgonDetailsPanel === 'function') {
        updateGorgonDetailsPanel();
    }
}

function exitReplayMode() {
    const modeToRestore = replayState.originalMode;
    replayState.active = false;
    document.getElementById('replay-controls').style.display = 'none';
    document.getElementById('main-controls').style.display = ''; // Restore CSS default (grid)

    if (modeToRestore) {
        const modeSelect = document.getElementById('gameMode');
        if (modeSelect) modeSelect.value = modeToRestore;
    }

    initGame();
}

// --- Edit Mode Logic ---
function toggleEditMode() {
    isEditMode = !isEditMode;
    const btn = document.getElementById('editPosBtn');

    if (isEditMode) {
        if (!window.playerStatus) window.playerStatus = { White: 'Alive', Black: 'Alive' };
    }

    createEditPalette();
    const paletteTop = document.getElementById('edit-palette-top');
    const paletteSidebar = document.getElementById('edit-palette-sidebar');
    if (isEditMode) {
        if (btn) btn.textContent = "Terminer Édition";
        gameActive = false;
        gameResult = null; // Ensure we are in "Undecided" state for FEN generation
        if (paletteTop) paletteTop.style.display = 'flex';
        if (paletteSidebar) paletteSidebar.style.display = 'flex';
    } else {
        if (btn) btn.textContent = "Éditer Position";
        window.declinedTheoreticalDrawId = null;
        gameActive = true;
        if (paletteTop) paletteTop.style.display = 'none';
        if (paletteSidebar) paletteSidebar.style.display = 'none';

        // Recalculate captured pieces for the new custom position
        recalculateCapturedPieces(true);

        // Generate official initial FEN for this newly edited position
        const editedStartFen = generateFEN();

        // Establish this edited position as the official starting point
        window.positionHistoryFull = [editedStartFen];
        window.positionHistory = [editedStartFen.split(' ').slice(0, 3).join(' ')];
        gameHistory = [];
        window.gameHistory = gameHistory;
        window.gameComments = {};
        window.turn = turn;
        window.initialTurn = turn;
        window.startMoveNumber = 1;
        selectedSquare = null;
        lastMoveState = null;
        initialInventory = null;
        window.initialInventory = null;
        tripleClickCount = 0;
        omniSwapSequenceCount = 0;
        consecutivePassCount = 0;
        gameResult = null;
        window.koState = null;
        window.metaState = null;

        window.playerDeathNotified = { 'White': false, 'Black': false };

        recalculateCapturedPieces(true);
        initClock(true);
        updateUI();
        renderHistory(gameHistory, window.gameComments);
        const fenInput = document.getElementById('fenInput');
        if (fenInput) fenInput.value = editedStartFen;
    }
    // Sync Goal input if it exists
    const goalInput = document.querySelector('#edit-palette-top input[type=number]');
    if (goalInput) goalInput.value = ndtm;
}

function handleEditClick(r, c) {
    if (!selectedEditPiece) return;
    if (selectedEditPiece === 'Eraser') {
        numericalBoard[r][c] = "0000";
        recalculateCapturedPieces(true);
        updateUI();
        return;
    }

    const { type: newType, color: newColor } = selectedEditPiece;

    let pieceChar = newType;
    if (newColor === 'Black') pieceChar = newType.toLowerCase();

    // Auto-Revive Logic: If placing a piece for a Dead player, make them Alive
    if (window.playerStatus && window.playerStatus[newColor] === 'Dead') {
        window.playerStatus[newColor] = 'Alive';
        const paletteTop = document.getElementById('edit-palette-top');
        if (paletteTop) { paletteTop.remove(); createEditPalette(); }
    }

    const targetCode = numericalBoard[r][c];
    const targetInfo = decodePiece(targetCode);

    if (targetCode === "0000" || targetCode === "000000") {
        // Empty square, just place the piece
        numericalBoard[r][c] = createPieceCode(pieceChar, "000000");
    } else {
        // Enforce triangular covering rule in Edit Mode (C covers B, B covers K, K covers C)
        const canCover = (newType === 'C' && targetInfo.type === 'B') ||
            (newType === 'B' && (targetInfo.type === 'A' || targetInfo.type === 'K')) ||
            ((newType === 'A' || newType === 'K') && targetInfo.type === 'C');

        if (canCover && targetInfo.height < 3) {
            // Stack up to 3 levels (forms double stack or triple stack Imago / Parasite)
            numericalBoard[r][c] = createPieceCode(pieceChar, targetCode);
        } else {
            // Invalid cover or already max height 3: replace the square
            numericalBoard[r][c] = createPieceCode(pieceChar, "000000");
        }
    }
    recalculateCapturedPieces(true);
    updateUI();
}

function clearBoard() {
    if (!confirm("Voulez-vous vraiment vider tout le plateau ?")) return;
    for (let r = 0; r < numericalBoard.length; r++) {
        for (let c = 0; c < numericalBoard[r].length; c++) {
            numericalBoard[r][c] = "000000";
        }
    }
    updateUI();
}

function invertBoardColors() {
    // 1. Inversion des couleurs de toutes les pièces et de tous les niveaux de piles
    for (let r = 0; r < numericalBoard.length; r++) {
        for (let c = 0; c < numericalBoard[r].length; c++) {
            const codeStr = numericalBoard[r][c];
            if (!codeStr || codeStr === "0000" || codeStr === "000000") continue;
            let s = String(codeStr).padStart(6, '0');
            let inverted = "";
            for (let i = 0; i < 6; i += 2) {
                let colorBit = s[i];
                let typeWeight = s[i + 1];
                if (typeWeight === '0') {
                    inverted += "00";
                } else if (typeWeight === '4') {
                    // OmniSwap est neutre, conserve sa valeur
                    inverted += colorBit + typeWeight;
                } else {
                    // Inversion 1 (Blanc) <-> 0 (Noir)
                    let newColor = (colorBit === '1') ? '0' : '1';
                    inverted += newColor + typeWeight;
                }
            }
            numericalBoard[r][c] = inverted;
        }
    }

    // 2. Inversion des pièces capturées (pertes) entre Blancs et Noirs
    if (capturedPieces) {
        const tempWhite = JSON.parse(JSON.stringify(capturedPieces.White || {}));
        capturedPieces.White = JSON.parse(JSON.stringify(capturedPieces.Black || {}));
        capturedPieces.Black = tempWhite;
    }

    // 3. Inversion du trait
    turn = (turn === 'White') ? 'Black' : 'White';
    window.turn = turn;
    window.initialTurn = turn;

    // 4. Inversion du statut des joueurs (Mort / Vivant)
    if (window.playerStatus) {
        const tempStatus = window.playerStatus.White;
        window.playerStatus.White = window.playerStatus.Black;
        window.playerStatus.Black = tempStatus;
    }

    // 5. Inversion de l'inventaire initial
    if (initialInventory) {
        const tempInv = JSON.parse(JSON.stringify(initialInventory.White || {}));
        initialInventory.White = JSON.parse(JSON.stringify(initialInventory.Black || {}));
        initialInventory.Black = tempInv;
    }

    // 6. Recalcul et rafraîchissement
    recalculateCapturedPieces(true);
    updateUI();

    // 7. Synchronisation de l'affichage du trait et du FEN dans la palette
    const turnDisplay = document.getElementById('edit-turn-display');
    if (turnDisplay) {
        turnDisplay.innerHTML = (turn === 'White') ? '⚪ Blanc' : '⚫ Noir';
    }
    const fenInput = document.getElementById('fenInput');
    if (fenInput && typeof generateFEN === 'function') {
        fenInput.value = generateFEN();
    }
}

function toggleTurnInEditMode() {
    turn = (turn === 'White') ? 'Black' : 'White';
    window.turn = turn;
    window.initialTurn = turn;
    const turnDisplay = document.getElementById('edit-turn-display');
    if (turnDisplay) {
        turnDisplay.innerHTML = (turn === 'White') ? '⚪ Blanc' : '⚫ Noir';
    }
    updateUI();
    const fenInput = document.getElementById('fenInput');
    if (fenInput && typeof generateFEN === 'function') {
        fenInput.value = generateFEN();
    }
}

function recalculateCapturedPieces() {
    if (window.ndtm) ndtm = window.ndtm;
    // Detect pieces currently on board (counting all layers in stacks)
    const currentCounts = {
        'White': { 'C': 0, 'B': 0, 'A': 0, 'K': 0, 'O': 0 },
        'Black': { 'C': 0, 'B': 0, 'A': 0, 'K': 0, 'O': 0 }
    };

    for (let r = 0; r < numericalBoard.length; r++) {
        for (let c = 0; c < numericalBoard[r].length; c++) {
            const info = decodePiece(numericalBoard[r][c]);
            if (info.stack) {
                info.stack.forEach(p => {
                    if (p.color && currentCounts[p.color]) {
                        if (currentCounts[p.color][p.type] !== undefined) {
                            currentCounts[p.color][p.type]++;
                        }
                        if (p.type === 'A') {
                            currentCounts[p.color]['K'] = (currentCounts[p.color]['K'] || 0) + 1;
                        } else if (p.type === 'K') {
                            currentCounts[p.color]['A'] = (currentCounts[p.color]['A'] || 0) + 1;
                        }
                    }
                });
            }
        }
    }

    // Initialize or reconcile inventory
    if (!initialInventory || isEditMode) {
        initialInventory = JSON.parse(JSON.stringify(currentCounts));

        ['White', 'Black'].forEach(color => {
            if (playerStatus[color] !== 'Dead') {
                ['C', 'B', 'A', 'K'].forEach(type => {
                    initialInventory[color][type] = Math.max(initialInventory[color][type] || 0, ndtm);
                });
                initialInventory[color]['O'] = Math.max(initialInventory[color]['O'] || 0, 2);
            }
        });
        window.initialInventory = initialInventory;
    }

    // Sync capturedPieces based on missing pieces from initialInventory
    ['White', 'Black'].forEach(color => {
        ['C', 'B', 'A', 'K', 'O'].forEach(type => {
            const missing = (initialInventory[color][type] || 0) - (currentCounts[color][type] || 0);
            capturedPieces[color][type] = Math.max(0, missing);
        });
        const maxAK = Math.max(capturedPieces[color]['A'] || 0, capturedPieces[color]['K'] || 0);
        capturedPieces[color]['A'] = maxAK;
        capturedPieces[color]['K'] = maxAK;
        if (initialInventory[color]) {
            const maxInvAK = Math.max(initialInventory[color]['A'] || 0, initialInventory[color]['K'] || 0);
            initialInventory[color]['A'] = maxInvAK;
            initialInventory[color]['K'] = maxInvAK;
        }
    });

    const Prime_Piece = [100, 210, 320, 530, 850, 1380, 2230, 3610, 5840, 9450, 15290];

    let ValConeWhite = Prime_Piece[capturedPieces['White']['C'] || 0] || 100;
    let ValConeBlack = Prime_Piece[capturedPieces['Black']['C'] || 0] || 100;
    let ValBouleWhite = Prime_Piece[capturedPieces['White']['B'] || 0] || 100;
    let ValBouleBlack = Prime_Piece[capturedPieces['Black']['B'] || 0] || 100;
    let ValCubeWhite = Prime_Piece[capturedPieces['White']['A'] ?? capturedPieces['White']['K'] ?? 0] || 100;
    let ValCubeBlack = Prime_Piece[capturedPieces['Black']['A'] ?? capturedPieces['Black']['K'] ?? 0] || 100;

    window.initialInventory = initialInventory;
    window.capturedPieces = capturedPieces;

    renderScoreboard(capturedPieces, initialInventory, ndtm, gameMode);
}

function toggleBoardOrientation() {
    boardOrientation = (boardOrientation + 1) % 6;
    updateUI();
}
window.toggleBoardOrientation = toggleBoardOrientation;

function confirmNewGame() {
    if (confirm('Commencer une nouvelle partie ?')) {
        initGame();
    }
}
window.confirmNewGame = confirmNewGame;

function syncFenInputDisplay(customFen = null) {
    const fenInput = document.getElementById('fenInput');
    if (!fenInput) return;
    const rawFen = customFen || (typeof generateFEN === 'function' ? generateFEN() : '');
    if (!rawFen) return;
    const mode = (typeof getNotationMode === 'function') ? getNotationMode() : ((typeof window !== 'undefined' && window.getNotationMode) ? window.getNotationMode() : 'glyphs');
    const displayFen = (typeof convertFenNotation === 'function') ? convertFenNotation(rawFen, mode) : rawFen;
    fenInput.value = displayFen;

    const replayFen = document.getElementById('replayFenDisplay');
    if (replayFen && typeof replayState !== 'undefined' && replayState && replayState.active) {
        replayFen.value = displayFen;
    }
}
window.syncFenInputDisplay = syncFenInputDisplay;

function importFenAction() {
    const fenInput = document.getElementById('fenInput');
    const rawFen = fenInput ? fenInput.value.trim() : '';
    if (rawFen) {
        const fen = (typeof convertFenToCanonical === 'function') ? convertFenToCanonical(rawFen) : rawFen;
        if (typeof isEditMode !== 'undefined' && isEditMode) toggleEditMode();
        if (typeof replayState !== 'undefined' && replayState.active) exitReplayMode();

        gameHistory = [];
        window.gameHistory = gameHistory;
        window.gameComments = {};
        selectedSquare = null;
        lastMoveState = null;
        initialInventory = null;
        window.initialInventory = null;
        tripleClickCount = 0;
        omniSwapSequenceCount = 0;
        consecutivePassCount = 0;
        gameResult = null;
        gameActive = true;
        window.playerDeathNotified = { 'White': false, 'Black': false };

        window.positionHistoryFull = [fen];
        window.positionHistory = [fen.split(' ').slice(0, 3).join(' ')];
        const parsedFen = typeof parseFEN === 'function' ? parseFEN(fen) : null;
        window.initialTurn = (parsedFen && parsedFen.turn) ? parsedFen.turn : 'White';
        window.startMoveNumber = (parsedFen && parsedFen.moveNumber) ? parsedFen.moveNumber : 1;
        loadFEN(fen, false, true); // Force active for manual import
        const shouldWait = (gameMode === 'PvP' && clockSettings.enabled);
        initClock(shouldWait);
        updateUI();
        renderHistory(gameHistory, window.gameComments);
        alert("Position chargée !");
    }
}
window.importFenAction = importFenAction;

function exportFenAction() {
    const rawFen = generateFEN();
    const mode = (typeof getNotationMode === 'function') ? getNotationMode() : 'glyphs';
    const displayFen = (typeof convertFenNotation === 'function') ? convertFenNotation(rawFen, mode) : rawFen;
    const fenInput = document.getElementById('fenInput');
    if (fenInput) fenInput.value = displayFen;
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(displayFen).then(() => alert("Position copiée dans le presse-papier !"));
    }
}
window.exportFenAction = exportFenAction;

// --- UI Binding ---
window.onload = () => {
    // Synchroniser les champs du modal de pendule avec les réglages persistés
    const chk = document.getElementById('clockEnabled');
    if (chk) chk.checked = !!clockSettings.enabled;
    const tInp = document.getElementById('clockTime');
    if (tInp) tInp.value = clockSettings.initialTimeMinutes || 10;
    const iInp = document.getElementById('clockIncrement');
    if (iInp) iInp.value = clockSettings.incrementSeconds !== undefined ? clockSettings.incrementSeconds : 5;

    if (typeof updateNotationModeButton === 'function') updateNotationModeButton();
    initGame();
    if (typeof syncFenInputDisplay === 'function') syncFenInputDisplay();
    document.getElementById('newGame').onclick = () => {
        if (confirm('Commencer une nouvelle partie ?')) {
            initGame();
        }
    };
    const modeSelect = document.getElementById('gameMode');
    if (modeSelect) {
        modeSelect.onchange = (e) => {
            const newMode = e.target.value;
            if (typeof cancelAIMove === 'function') cancelAIMove();
            gameMode = newMode;
            window.gameMode = gameMode;

            const isAITurnNow = gameActive && !isEditMode && !(replayState && replayState.active) && (
                newMode === 'AIvsAI' ||
                (newMode === 'PvAI' && turn === 'Black') ||
                (newMode === 'AIvP' && turn === 'White')
            );

            if (isAITurnNow) {
                if (newMode === 'AIvsAI' && clockSettings.enabled && (waitingForClockStart || !timerInterval)) {
                    waitingForClockStart = false;
                    if (!turnStartTime) {
                        turnStartTime = performance.now();
                        window.turnStartTime = turnStartTime;
                    }
                    startClockLoop();
                }
                updateUI();
                scheduleAIMove(500);
            } else {
                updateUI();
            }
        };
    }
    window.currentScenarioIndex = -1;
    function loadScenarioByIndex(idx) {
        if (!window.SCENARIOS || !window.SCENARIOS[idx]) return;
        const scenario = window.SCENARIOS[idx];
        const shouldLoad = (gameHistory.length === 0) || confirm(`Charger le scénario "${scenario.name}" ?\n(La partie en cours sera perdue)`);

        const scenSelect = document.getElementById('scenarioSelect');
        if (!shouldLoad) {
            if (scenSelect) scenSelect.value = String(window.currentScenarioIndex);
            return;
        }

        window.currentScenarioIndex = idx;
        if (scenSelect) scenSelect.value = String(idx);

        if (isEditMode) toggleEditMode();
        if (replayState && replayState.active) exitReplayMode();

        gameHistory = [];
        window.gameHistory = gameHistory;
        window.gameComments = {};
        selectedSquare = null;
        lastMoveState = null;
        initialInventory = null;
        window.initialInventory = null;
        tripleClickCount = 0;
        omniSwapSequenceCount = 0;
        consecutivePassCount = 0;
        gameResult = null;
        gameActive = true;
        window.playerDeathNotified = { 'White': false, 'Black': false };
        window.isGameAssisted = false;
        if (typeof updateSealUI === 'function') updateSealUI();
        if (typeof updateChaosButtonUI === 'function') updateChaosButtonUI();

        window.positionHistoryFull = [scenario.fen];
        window.positionHistory = [scenario.fen.split(' ').slice(0, 3).join(' ')];
        const scenData = (typeof parseFEN === 'function') ? parseFEN(scenario.fen) : null;
        window.initialTurn = (scenData && scenData.turn) ? scenData.turn : 'White';
        window.startMoveNumber = (scenData && scenData.moveNumber) ? scenData.moveNumber : 1;

        loadFEN(scenario.fen, false, true); // Force active for scenarios
        initClock(true);
        updateUI();
        renderHistory(gameHistory, window.gameComments);

        const fenInput = document.getElementById('fenInput');
        if (fenInput) fenInput.value = scenario.fen;

        const msg = document.getElementById('message');
        if (msg) {
            if (scenario.desc) {
                let descText = scenario.desc;
                if (descText.length > 130) {
                    descText = descText.substring(0, 127).trim() + "...";
                }
                msg.innerHTML = `<div class="scenario-title">${scenario.name}</div><div class="scenario-desc">${descText}</div>`;
                msg.title = `${scenario.name} — ${scenario.desc}\n(Cliquer pour proposer la nulle ou abandonner)`;
            } else {
                msg.textContent = `Scénario "${scenario.name}" chargé.`;
                msg.title = "Cliquer pour proposer la nulle ou abandonner";
            }
        }
    }
    window.loadScenarioByIndex = loadScenarioByIndex;

    const scenSelect = document.getElementById('scenarioSelect');
    if (scenSelect) {
        // Clear and populate scenarios
        scenSelect.innerHTML = '<option value="-1">-- Choisir un Scénario --</option>';
        if (window.SCENARIOS) {
            window.SCENARIOS.forEach((scen, idx) => {
                const opt = document.createElement('option');
                opt.value = idx;
                opt.textContent = scen.name;
                scenSelect.appendChild(opt);
            });
        }

        scenSelect.onchange = (e) => {
            const val = parseInt(e.target.value, 10);
            if (val >= 0) {
                loadScenarioByIndex(val);
            }
        };
    }
    const btnOrientation = document.getElementById('toggleOrientation');
    if (btnOrientation) btnOrientation.onclick = toggleBoardOrientation;

    const btnChaos = document.getElementById('btnChaosMode');
    if (btnChaos) btnChaos.onclick = (window.toggleChaosMode || toggleChaosMode);

    const btnClock = document.getElementById('btnClockMenu');
    if (btnClock) btnClock.onclick = (window.toggleClockMenu || toggleClockMenu);

    const btnGoal = document.getElementById('btnGoalMenu');
    if (btnGoal) btnGoal.onclick = (window.toggleGoalMenu || toggleGoalMenu);

    const btnSave = document.getElementById('btnSaveMenu');
    if (btnSave) btnSave.onclick = (window.toggleSaveMenu || toggleSaveMenu);

    const btnEdit = document.getElementById('editPosBtn');
    if (btnEdit) btnEdit.onclick = toggleEditMode;

    const btnImport = document.getElementById('importFenBtn');
    if (btnImport) btnImport.onclick = importFenAction;

    const btnExport = document.getElementById('exportFenBtn');
    if (btnExport) btnExport.onclick = exportFenAction;

    // Click-to-copy for Replay FEN
    const replayFen = document.getElementById('replayFenDisplay');
    if (replayFen) {
        replayFen.onclick = () => {
            if (replayFen.value && replayFen.value !== "Position FEN...") {
                navigator.clipboard.writeText(replayFen.value).then(() => {
                    const oldVal = replayFen.value;
                    replayFen.value = "FEN COPIÉ !";
                    setTimeout(() => { if (replayFen.value === "FEN COPIÉ !") replayFen.value = oldVal; }, 800);
                });
            }
        };
    }


    // Bind Message Bar Click for Clock Start
    const msgEl = document.getElementById('message');
    if (msgEl) {
        msgEl.onclick = () => {
            if (waitingForClockStart) handleClockClick();
        };
    }
};

function toggleRules() { document.getElementById('rulesModal').style.display = (document.getElementById('rulesModal').style.display === 'block' ? 'none' : 'block'); }
function startNewGameFromModal() { document.getElementById('gameEndModal').style.display = 'none'; initGame(); }
function closeGameEndModal() {
    document.getElementById('gameEndModal').style.display = 'none';
    if (gameMode === 'AIvsAI') {
        gameMode = 'PvAI';
        const ms = document.getElementById('gameMode');
        if (ms) ms.value = 'PvAI';
    }
}

function jumpToReplayMove(moveIdx) {
    if (!replayState || !replayState.active) return;
    const targetIdx = moveIdx + 1;
    if (targetIdx >= 0 && targetIdx < replayState.history.length) {
        replayState.currentIndex = targetIdx;
        replayAction('goto');
    }
}

window.initGame = initGame;
window.toggleRules = toggleRules;
window.startNewGameFromModal = startNewGameFromModal;
window.closeGameEndModal = closeGameEndModal;
window.saveClockSettings = saveClockSettings;
window.startReplay = startReplay;
window.replayAction = replayAction;
window.jumpToReplayMove = jumpToReplayMove;
window.exitReplayMode = exitReplayMode;
window.triggerMainGameAnalysis = triggerMainGameAnalysis;
window.recalculateCapturedPieces = recalculateCapturedPieces;
window.saveGame = saveGame;
window.loadSavedGame = loadSavedGame;
window.deleteSave = deleteSave;

async function exportGameAction() {
    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, '0')}h${String(now.getMinutes()).padStart(2, '0')}`;
    let gameState;

    if (window.replayState && window.replayState.active) {
        // En mode Replay : mettre d'abord à jour la sauvegarde locale
        const saves = getSaves();
        const replayData = window.replayState.gameData;
        if (replayData) {
            replayData.comments = window.replayState.comments || {};
            replayData.gameComments = window.replayState.comments || {};
            replayData.moveTimes = window.replayState.moveTimes || (replayData && replayData.moveTimes) || [];
            const idx = saves.findIndex(s => s.timestamp === replayData.timestamp);
            if (idx >= 0) {
                saves[idx] = replayData;
            } else {
                saves.unshift(replayData);
            }
            try {
                saveSaves(saves);
            } catch (e) {
                console.warn("[Storage] Sauvegarde replay ignorée (quota):", e);
            }
        }

        // Export from Replay State (annotated version)
        gameState = {
            ...(replayData || {}),
            assisted: (replayData && replayData.assisted !== undefined) ? replayData.assisted : false,
            comments: window.replayState.comments || {}, // Use edited comments
            moveTimes: window.replayState.moveTimes || (replayData && replayData.moveTimes) || [],
            timestamp: now.getTime(), // Update timestamp
            name: ((replayData && replayData.name) || "Replay") + " (Annoté)"
        };
    } else {
        let initialFen = (window.positionHistoryFull && window.positionHistoryFull.length > 0)
            ? window.positionHistoryFull[0]
            : generateFEN();
        if (window.ndtm) {
            const updater = (typeof updateFenNDTM === 'function') ? updateFenNDTM : ((typeof window !== 'undefined' && typeof window.updateFenNDTM === 'function') ? window.updateFenNDTM : null);
            if (updater) {
                initialFen = updater(initialFen, window.ndtm);
                if (window.positionHistoryFull && window.positionHistoryFull.length > 0) {
                    window.positionHistoryFull[0] = initialFen;
                }
            }
        }

        const nameInput = document.getElementById('saveNameInput');
        const customName = nameInput ? nameInput.value.trim() : "";

        gameState = {
            board: numericalBoard,
            turn: turn,
            history: gameHistory,
            captured: capturedPieces,
            initialInventory: initialInventory,
            ko: window.koState,
            meta: window.metaState,
            omniCount: omniSwapSequenceCount,
            orientation: boardOrientation,
            mode: gameMode,
            timestamp: now.getTime(),
            fen: generateFEN(),
            initialFen: initialFen,
            positionHistoryFull: window.positionHistoryFull || [initialFen],
            playerDeathNotified: window.playerDeathNotified || {},
            playerStatus: playerStatus,
            gameActive: gameActive,
            gameResult: gameResult,
            assisted: !!window.isGameAssisted,
            comments: window.gameComments || {},
            moveTimes: gameMoveTimes || [],
            clockSettings: clockSettings,
            timer: {
                settings: clockSettings,
                white: whiteTime,
                black: blackTime
            },
            startMoveNumber: window.startMoveNumber || (typeof parseFEN === 'function' ? parseFEN(initialFen)?.moveNumber : 1) || 1,
            initialTurn: (typeof parseFEN === 'function' && initialFen ? parseFEN(initialFen)?.turn : null) || window.initialTurn || 'White',
            name: customName || `Partie ${now.toLocaleDateString()} ${timeStr}`
        };

        try {
            const saves = getSaves();
            saves.unshift(gameState);
            saveSaves(saves);
        } catch (e) {
            console.warn("[Storage] Sauvegarde interne ignorée (quota plein):", e);
        }
    }

    const pgn = exportGameToPGN(gameState);
    const fileName = (gameState.name || "Partie").replace(/[/\\?%*:|"<>]/g, '-') + ".pgn";
    await downloadFile(pgn, fileName);

    if (typeof renderSaveList === 'function') await renderSaveList();

    if (window.replayState && window.replayState.active) {
        alert(`Partie "${gameState.name}" sauvegardée et exportée avec succès !`);
    }
    return gameState;
}

function importGameAction(file) {
    if (!file) return;
    const fileInput = document.getElementById('importFileInput');
    const reader = new FileReader();

    // Error Handler for Windows Permissions/Locks
    reader.onerror = (e) => {
        console.error("FileReader Error:", e);
        alert(`Impossible de lire le fichier !\nErreur système : ${e.target.error.name}\n\nCauses possibles :\n- Fichier verrouillé par un autre programme\n- Permission Windows (Dossier protégé)\n- Fichier corrompu`);
        if (fileInput) fileInput.value = "";
    };

    reader.onload = async (e) => {
        const text = e.target.result;
        let state = null;

        // Try parsing as JSON (Legacy Format)
        try {
            const jsonState = JSON.parse(text);
            if (jsonState && (jsonState.fen || jsonState.history)) {
                state = jsonState;
                // Ensure history is hydrated if needed (for very old saves)
                if (!state.positionHistoryFull) {
                    state = hydrateGameHistory(state);
                }
            }
        } catch (err) {
            // Not JSON, ignore
        }

        // If not JSON, try PGN
        if (!state) {
            state = importGameFromPGN(text);
        }

        if (state && state.fen) {
            const cleanName = (file.name || "Partie Importée").replace(/\.(pgn|txt)$/i, '');
            state.name = cleanName;

            // Update global game mode for correct history rendering
            gameMode = state.mode || 'PvAI';
            const modeSel = document.getElementById('gameMode');
            if (modeSel) modeSel.value = gameMode;

            // Add to saves so it can be replayed or resumed
            const saves = getSaves();
            const newState = {
                ...state,
                board: state.boardFinal || state.board || numericalBoard,
                turn: state.turnFinal || state.turn || (typeof parseFEN === 'function' ? parseFEN(state.fenFinal || state.fen)?.turn : 'White'),
                captured: state.captured || capturedPieces,
                playerStatus: state.playerStatus || playerStatus,
                gameActive: state.gameActive !== undefined ? state.gameActive : gameActive,
                gameResult: state.gameResult || gameResult,
                initialInventory: state.initialInventory || initialInventory,
                initialFen: state.fen,
                fen: state.fenFinal || state.fen
            };
            saves.unshift(newState);
            saveSaves(saves);

            // Si un dossier personnalisé est configuré, copier aussi le fichier dans le dossier
            const dirHandle = (typeof getCustomSaveDirectoryHandle === 'function') ? getCustomSaveDirectoryHandle() : null;
            if (dirHandle) {
                try {
                    const destName = file.name.toLowerCase().endsWith('.pgn') ? file.name : (cleanName + '.pgn');
                    const fileHandle = await dirHandle.getFileHandle(destName, { create: true });
                    const writable = await fileHandle.createWritable();
                    await writable.write(text);
                    await writable.close();
                } catch (err) {
                    console.warn("[Storage] Impossible de copier le fichier importé dans le dossier:", err);
                }
            }

            if (typeof renderSaveList === 'function') await renderSaveList();
            if (fileInput) fileInput.value = "";

            console.log(`Partie "${cleanName}" importée.`);
            if (confirm(`Partie "${cleanName}" importée avec succès !\n\nVoulez-vous la revoir immédiatement ?`)) {
                const saveModal = document.getElementById('saveModal');
                if (saveModal) saveModal.style.display = 'none';
                launchReplayWithSave(newState);
            }
        } else {
            alert("Erreur: Format de fichier non reconnu (ni PGN valide, ni JSON valide).");
            if (fileInput) fileInput.value = "";
        }
    };
    reader.readAsText(file);
}

window.exportGameAction = exportGameAction;
window.importGameAction = importGameAction;
window.loadCustomDirectoryGame = loadCustomDirectoryGame;
window.deleteCustomDirectoryGame = deleteCustomDirectoryGame;
window.launchReplayWithSave = launchReplayWithSave;
window.loadSaveStateDirectly = loadSaveStateDirectly;
// Expose 'turn' as a live getter/setter for UI access
Object.defineProperty(window, 'turn', {
    get: () => turn,
    set: (v) => { turn = v; }
});
window.checkRepetition = checkRepetition;
window.clearBoard = clearBoard;
window.invertBoardColors = invertBoardColors;
window.toggleTurnInEditMode = toggleTurnInEditMode;
window.toggleAnalysisMode = () => {
    const isChecked = document.getElementById('chkAnalysisMode').checked;
    document.getElementById('btnAnalyze').style.display = isChecked ? 'inline-block' : 'none';
};

function checkRepetition() {
    if (!window.positionHistory || window.positionHistory.length < 3) return false;
    const lastFen = window.positionHistory[window.positionHistory.length - 1];
    let count = 0;
    for (let i = 0; i < window.positionHistory.length; i++) {
        if (window.positionHistory[i] === lastFen) {
            count++;
        }
    }
    if (count >= 2) console.log(`[Repetition] Count: ${count} for ${lastFen}`);
    return count >= 3;
}

// Phase 4 Integration: Wasm Initialization
window.addEventListener('DOMContentLoaded', () => {
    // Ensure WasmClient is loaded
    if (window.WasmClient) {
        console.log("[Integration] Initializing Wasm AI Engine...");
        window.wasmClient = new WasmClient();
        window.wasmClient.init().then(() => {
            window.useWasmAI = true;
            console.log("[Integration] Wasm AI Engine Online & Enabled (Bitboards v2).");
        }).catch(e => {
            window.useWasmAI = false;
            console.error("[Integration] Wasm Init Failed, fallback to pure JS:", e);
        });
    }
});
// Start Game (Fallback if not handled elsewhere)
if (document.readyState === 'complete') {
    // Already loaded
} else {
    window.addEventListener('load', () => {
        if (typeof initGame === 'function' && !window.gameInitialized) {
            initGame();
            window.gameInitialized = true;
        }
    });
}
