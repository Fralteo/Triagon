// UI and Rendering Logic

/**
 * Génère l'auréole visuelle adaptée au profil géométrique du sommet de pile :
 * - Sphère ('B') : Cercle (Or pour Imago, Bleu Roi pour Locuste)
 * - Cube ('K') : Carré (Or pour Imago, Bleu Roi pour Locuste)
 * - Cône ('C') : Triangle (Or pour Imago, Bleu Roi pour Locuste)
 */
function createAureoleElement(summitType, isImago) {
    const halo = document.createElement('div');
    const colorClass = isImago ? 'halo-gold' : 'halo-royal-blue';

    if (summitType === 'K' || summitType === 'A') {
        // Cube : Carré assorti
        halo.className = `${colorClass} halo-square`;
    } else if (summitType === 'C') {
        // Cône : Triangle assorti
        halo.className = `${colorClass} halo-triangle`;
        halo.innerHTML = '<svg viewBox="0 0 46 48" class="halo-triangle-svg"><polygon points="23,2 44,46 2,46" /></svg>';
    } else {
        // Sphère ('B') ou autre profil : Cercle classique
        halo.className = `${colorClass} halo-circle`;
    }
    return halo;
}

function renderBoard(board, turn, orientation, lastMove, selectedSquare, patSquares, handleMoveCallback, royalPositions = []) {
    const chessboard = document.getElementById('chessboard');
    if (!chessboard) return;

    if (!board || !Array.isArray(board) || board.length !== 9) {
        console.warn("RenderBoard: Board is null/invalid, attempting fallback to numericalBoard or INITIAL_BOARD_LAYOUT", board);
        if (typeof numericalBoard !== 'undefined' && Array.isArray(numericalBoard) && numericalBoard.length === 9) {
            board = numericalBoard;
        } else if (typeof INITIAL_BOARD_LAYOUT !== 'undefined') {
            board = INITIAL_BOARD_LAYOUT;
        } else {
            return;
        }
    }

    chessboard.innerHTML = '';

    const BOARD_SHAPE = [5, 6, 7, 8, 9, 8, 7, 6, 5];
    BOARD_SHAPE.forEach((len, visualR) => {
        const rowDiv = document.createElement('div');
        rowDiv.className = 'hex-row';
        for (let visualC = 0; visualC < len; visualC++) {
            const { r, c } = getRotatedCoords(visualR, visualC, orientation);
            const code = board[r][c];
            const square = document.createElement('div');
            square.className = 'square ' + (c % 2 === 1 ? 'dark' : 'light');
            square.title = coordToAlg(r, c); // Mouse over coordinates

            const isMirrorReboundTarget = (patSquares || []).some(p => p.type === 'mirror-ray' && p.reflectR === r && p.reflectC === c);

            // Highlights
            patSquares.forEach(p => {
                if (p.r === r && p.c === c) {
                    if (p.type === 'target') square.classList.add('move-hint');
                    else if (p.type === 'capture') square.classList.add('capture-hint');
                    else if (p.type === 'exchange') square.classList.add('exchange-hint');
                    else if (p.type === 'cover') square.classList.add('cover-hint');
                    else if (p.type === 'opp-cover') square.classList.add('opp-cover-hint');
                    else if (p.type === 'pat-highlight') square.classList.add('pat-highlight');
                    else if (p.type === 'check-highlight') square.classList.add('check-highlight');
                    else if (p.type === 'mate-highlight') square.classList.add('mate-highlight');
                    else if (p.type === 'ko-forbidden') {
                        square.classList.add('ko-forbidden-hint');
                        square.title = `🚫 Coup interdit par la règle du Ko (Anti-répétition immédiate)`;
                    }
                }
            });

            if (lastMove && ((r === lastMove.startR && c === lastMove.startC) || (r === lastMove.endR && c === lastMove.endC))) square.classList.add('last-move');
            if (selectedSquare && selectedSquare.r === r && selectedSquare.c === c) square.classList.add('selected');

            square.dataset.row = r;
            square.dataset.col = c;

            const info = decodePiece(code);
            if (info.type !== '-') {
                const piece = document.createElement('div');
                const colorClass = info.color ? `${info.color.toLowerCase()}-piece` : 'neutral-piece';
                piece.className = `piece shape-${info.type.toLowerCase()} ${colorClass}`;
                if (info.type === 'O') piece.classList.add('shape-omni');
                if (info.type === 'C') piece.classList.add('shape-cone');
                if (info.type === 'K' || info.type === 'A') piece.classList.add('shape-cube');
                if (info.type === 'B') piece.classList.add('shape-ball');

                // Stygean Blessing for Royal pieces
                if (royalPositions.some(p => p.r === r && p.c === c)) {
                    piece.classList.add('styx-aura');
                }

                if (info.height === 3) {
                    piece.classList.add('stacked-piece');
                    const summitType = (info.summit && info.summit.type) ? info.summit.type : info.type;
                    if (info.isImago) {
                        piece.classList.add('imago-piece');
                        const fmtStack = (typeof formatFormulaNotation === 'function') ? formatFormulaNotation(info.stackNotation) : info.stackNotation; piece.title = `Imago ${info.color === 'White' ? 'Blanc' : 'Noir'} ${fmtStack} (Libre : bloc ou dépilement)`;
                        const halo = createAureoleElement(summitType, true);
                        piece.appendChild(halo);
                    } else if (info.isParasite) {
                        piece.classList.add('parasite-piece');
                        piece.title = `Insecte parasité ${(typeof formatFormulaNotation === 'function') ? formatFormulaNotation(info.stackNotation) : info.stackNotation} (Clouée : dépile ou stagne)`;
                        const cage = createAureoleElement(summitType, false);
                        piece.appendChild(cage);
                    }

                    // Middle piece (Étage 2)
                    if (info.stack && info.stack[1]) {
                        const midP = info.stack[1];
                        const midDiv = document.createElement('div');
                        const midColorClass = midP.color ? `${midP.color.toLowerCase()}-inner` : '';
                        midDiv.className = `inner-piece middle-piece inner-${midP.type.toLowerCase()} ${midColorClass}`;
                        piece.appendChild(midDiv);
                    }

                    // Base piece (Étage 1)
                    if (info.stack && info.stack[2]) {
                        const botP = info.stack[2];
                        const botDiv = document.createElement('div');
                        const botColorClass = botP.color ? `${botP.color.toLowerCase()}-inner` : '';
                        botDiv.className = `inner-piece base-piece inner-${botP.type.toLowerCase()} ${botColorClass}`;
                        piece.appendChild(botDiv);
                    }

                } else if (info.height === 2) {
                    piece.classList.add('stacked-piece');
                    piece.title = `Double pile ${info.stackNotation}`;
                    if (info.stack && info.stack[1]) {
                        const botP = info.stack[1];
                        const inner = document.createElement('div');
                        const innerColorClass = botP.color ? `${botP.color.toLowerCase()}-inner` : '';
                        inner.className = `inner-piece inner-${botP.type.toLowerCase()} ${innerColorClass}`;
                        piece.appendChild(inner);
                    }
                } else {
                    piece.title = (info.type === 'O') ? 'OmniSwap (Portail Neutre)' : `${info.color === 'White' ? 'Blanc' : 'Noir'} ${info.type}`;
                }

                square.appendChild(piece);
            }
            if (isMirrorReboundTarget) {
                const seal = document.createElement('div');
                seal.className = 'mirror-hermes-seal';
                square.appendChild(seal);
                square.title = `${square.title} (Visée virtuelle : Rebond Miroir K4)`;
            }
            square.addEventListener('click', handleMoveCallback);
            rowDiv.appendChild(square);
        }
        chessboard.appendChild(rowDiv);
    });

    // Prototype Mur Miroir Hexagonal K4 : tracé vectoriel sur les centres des 6 sommets de K4 + rayons en coude
    const mirrorOn = (typeof isMirrorK4Enabled === 'function') && isMirrorK4Enabled();
    chessboard.classList.toggle('mirror-k4-active', !!mirrorOn);
    if (mirrorOn) {
        const k4Corners = [
            [0, 0], [0, 4], [4, 8], [8, 4], [8, 0], [4, 0]
        ];
        const mirrorRayHints = (patSquares || []).filter(p => p.type === 'mirror-ray');
        requestAnimationFrame(() => {
            const oldSvg = chessboard.querySelector('.mirror-k4-overlay');
            if (oldSvg) oldSvg.remove();
            const localW = chessboard.clientWidth;
            const localH = chessboard.clientHeight;
            if (!localW || !localH) return;

            const getLocalCenter = (rCoord, cCoord) => {
                const sqEl = chessboard.querySelector(`.square[data-row="${rCoord}"][data-col="${cCoord}"]`);
                if (!sqEl) return null;
                let x = sqEl.offsetWidth / 2;
                let y = sqEl.offsetHeight / 2;
                let el = sqEl;
                while (el && el !== chessboard) {
                    x += el.offsetLeft;
                    y += el.offsetTop;
                    el = el.offsetParent;
                }
                return { x, y };
            };

            const pts = [];
            for (const [kr, kc] of k4Corners) {
                const pt = getLocalCenter(kr, kc);
                if (!pt) return;
                pts.push(pt);
            }

            const svgNS = 'http://www.w3.org/2000/svg';
            const svg = document.createElementNS(svgNS, 'svg');
            svg.setAttribute('class', 'mirror-k4-overlay');
            svg.setAttribute('width', localW);
            svg.setAttribute('height', localH);
            svg.style.cssText = 'position:absolute; left:0; top:0; pointer-events:none; z-index:4; overflow:visible;';

            const poly = document.createElementNS(svgNS, 'polygon');
            poly.setAttribute('points', pts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '));
            poly.setAttribute('fill', 'none');
            poly.setAttribute('stroke', 'rgba(103, 232, 249, 0.72)');
            poly.setAttribute('stroke-width', '1.5');
            poly.style.filter = 'drop-shadow(0 0 3px rgba(34, 211, 238, 0.5))';
            svg.appendChild(poly);

            pts.forEach(p => {
                const dot = document.createElementNS(svgNS, 'circle');
                dot.setAttribute('cx', p.x.toFixed(1));
                dot.setAttribute('cy', p.y.toFixed(1));
                dot.setAttribute('r', '2.8');
                dot.setAttribute('fill', '#e0f2fe');
                dot.setAttribute('stroke', '#06b6d4');
                dot.setAttribute('stroke-width', '1.2');
                svg.appendChild(dot);
            });

            // Tracé des "rayons en coude" pour les doubles dépilements miroirs légaux de la pièce sélectionnée
            mirrorRayHints.forEach(ray => {
                const pOrig = getLocalCenter(ray.r, ray.c);
                const pBounce = getLocalCenter(ray.bounceR, ray.bounceC);
                const pReflect = getLocalCenter(ray.reflectR, ray.reflectC);
                if (!pOrig || !pBounce || !pReflect) return;

                const rayLine = document.createElementNS(svgNS, 'polyline');
                rayLine.setAttribute('points', `${pOrig.x.toFixed(1)},${pOrig.y.toFixed(1)} ${pBounce.x.toFixed(1)},${pBounce.y.toFixed(1)} ${pReflect.x.toFixed(1)},${pReflect.y.toFixed(1)}`);
                rayLine.setAttribute('fill', 'none');
                rayLine.setAttribute('stroke', 'rgba(250, 204, 21, 0.75)');
                rayLine.setAttribute('stroke-width', '1.5');
                rayLine.setAttribute('stroke-linecap', 'round');
                rayLine.setAttribute('stroke-linejoin', 'round');
                rayLine.style.filter = 'drop-shadow(0 0 3px rgba(250, 204, 21, 0.5))';
                svg.appendChild(rayLine);

                // Étincelle de rebond sur le mur K4
                const spark = document.createElementNS(svgNS, 'circle');
                spark.setAttribute('cx', pBounce.x.toFixed(1));
                spark.setAttribute('cy', pBounce.y.toFixed(1));
                spark.setAttribute('r', '3.5');
                spark.setAttribute('fill', '#fef08a');
                spark.setAttribute('stroke', '#06b6d4');
                spark.setAttribute('stroke-width', '1.4');
                svg.appendChild(spark);

                // Point d'arrivée réfléchi
                const targetDot = document.createElementNS(svgNS, 'circle');
                targetDot.setAttribute('cx', pReflect.x.toFixed(1));
                targetDot.setAttribute('cy', pReflect.y.toFixed(1));
                targetDot.setAttribute('r', '3');
                targetDot.setAttribute('fill', '#38bdf8');
                targetDot.setAttribute('stroke', '#fef08a');
                targetDot.setAttribute('stroke-width', '1.2');
                svg.appendChild(targetDot);
            });

            chessboard.appendChild(svg);
        });
    }
}

function renderHistory(history, comments = {}, moveTimes = [], activeMoveIndex = -1, initialTurn = null, startMoveNumber = null) {
    const list = document.getElementById('history-list');
    if (!list) return;

    let html = '';
    const introComment = comments[-1] || comments['-1'];
    if (introComment) {
        const safeIntro = introComment.replace(/</g, '&lt;').replace(/>/g, '&gt;');
        html += `
            <div onclick="editComment(event, -1)" title="Commentaire d'introduction (Cliquer pour modifier)" 
                 style="background: rgba(49, 27, 146, 0.15); border-left: 3px solid #311b92; border-radius: 4px; padding: 6px 10px; margin-bottom: 8px; font-style: italic; font-size: 0.85em; color: #1e1b4b; cursor: pointer; word-break: break-word;">
                <span style="font-style: normal; margin-right: 4px;">💬</span>${safeIntro}
            </div>
        `;
    }

    html += '<table style="width:100%; font-size: 0.9em; border-collapse: collapse; color: #1e1b4b; table-layout: fixed;">';

    const formatMove = (move, color, index) => {
        if (!move) return '';
        const notationMode = (typeof getNotationMode === 'function') ? getNotationMode() : 'glyphs';
        const cleanMoveStr = move.replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\(Mat\)/gi, 'Gotcha !').replace(/(?<![\p{L}\p{N}])Mat(?![\p{L}\p{N}])/gui, 'Gotcha !');
        const displayMove = (typeof convertMoveNotation === 'function') ? convertMoveNotation(cleanMoveStr, notationMode, true) : cleanMoveStr;
        let content = '';

        if (move.includes('☠️')) {
            content = `<span style="color: #c62828; font-weight: bold; font-size: 0.85em;">${displayMove}</span>`;
        } else if (move.includes('⛓️')) {
            content = `<span style="color: #4a148c; font-weight: bold; font-size: 0.85em;">${displayMove}</span>`;
        } else if (move === '…') {
            content = `<span style="color: #4a148c; font-weight: bold;">…</span>`;
        } else if (move.includes('Ø')) {
            content = `<span style="color: #bf360c; font-style: italic; font-weight: 600;">${displayMove}</span>`;
        } else if (move.includes('≡')) {
            content = `<span style="color: #004d40; font-weight: bold;" title="Double dépilement télescopique">${displayMove}</span>`;
        } else if (move.includes('=')) {
            // Métamorphose de l'Imago (marche ou mue sur place)
            content = `<span style="color: #e65100; font-weight: bold;" title="Métamorphose de l'Imago">${displayMove}</span>`;
        } else {
            // Standard Move logic : Blanc en plein blanc avec relief, Noir en noir pur
            let baseColor = color === 'White' ? '#ffffff' : '#000000';
            let extraStyle = color === 'White' ? 'text-shadow: 0 1px 2px rgba(0,0,0,0.5); font-weight: bold;' : 'font-weight: bold;';
            let style = `color: ${baseColor}; ${extraStyle}`;
            content = `<span style="${style}">${displayMove}</span>`;
        }

        // Add Comment Indicator
        const comment = comments[index];
        const hasComment = comment && comment.trim().length > 0;
        const icon = hasComment ? ' <span title="' + comment.replace(/"/g, '&quot;') + '" style="cursor:help; font-size:0.8em;">💬</span>' : '';

        // Add Move Reflection Time Tag if available
        let timeTag = '';
        const t = moveTimes && moveTimes[index];
        if (t) {
            const elapsed = t.elapsedStr || (typeof t === 'string' ? t : (t.elapsedMs ? `${Math.round(t.elapsedMs / 1000)}s` : ''));
            const remaining = t.remainingStr || '';
            const title = remaining ? `Réflexion : ${elapsed} (Pendule : ${remaining})` : `Réflexion : ${elapsed}`;
            if (elapsed) {
                timeTag = `<span class="move-time-tag" title="${title}">⏱️${elapsed}</span>`;
            }
        }

        // Render content
        return `<span style="padding:2px; display:inline-flex; align-items:center; border-radius:3px;">${content}${icon}${timeTag}</span>`;
    };

    // Détermination du trait initial et du numéro de coup de départ
    let resolvedInitialTurn = initialTurn;
    if (!resolvedInitialTurn) {
        if (typeof window !== 'undefined' && window.positionHistoryFull && window.positionHistoryFull.length > 0) {
            const initData = typeof parseFEN === 'function' ? parseFEN(window.positionHistoryFull[0]) : null;
            if (initData && initData.turn) resolvedInitialTurn = initData.turn;
        }
        if (!resolvedInitialTurn && typeof window !== 'undefined' && window.initialTurn) {
            resolvedInitialTurn = window.initialTurn;
        }
        if (!resolvedInitialTurn) {
            resolvedInitialTurn = 'White';
        }
    }

    let resolvedStartMoveNum = startMoveNumber;
    if (!resolvedStartMoveNum) {
        if (typeof window !== 'undefined' && window.positionHistoryFull && window.positionHistoryFull.length > 0) {
            const initData = typeof parseFEN === 'function' ? parseFEN(window.positionHistoryFull[0]) : null;
            if (initData && initData.moveNumber) resolvedStartMoveNum = initData.moveNumber;
        }
        if (!resolvedStartMoveNum && typeof window !== 'undefined' && window.startMoveNumber) {
            resolvedStartMoveNum = window.startMoveNumber;
        }
        if (!resolvedStartMoveNum) {
            resolvedStartMoveNum = 1;
        }
    }

    // Mode DUEL (2 colonnes Blanc / Noir)
    if (resolvedInitialTurn === 'Black' && history.length > 0 && history[0] !== '…') {
        // La partie s'ouvre au trait aux Noirs :
        // Le 1er coup joué (history[0]) est Noir. Les Blancs sont notés "…"
        const isB0Active = (0 === activeMoveIndex);
        html += `
            <tr style="border-bottom: 1px solid rgba(49, 27, 146, 0.15);">
                <td style="width: 30px; color: #4a148c; font-weight: bold; text-align: left; padding: 6px 4px; font-size:0.8em; font-family: monospace;">${resolvedStartMoveNum}.</td>
                <td class="history-move-cell">${formatMove('…', 'White', -1)}</td>
                <td class="history-move-cell${isB0Active ? ' active-replay-move' : ''}" onclick="if(window.replayState && window.replayState.active && typeof window.jumpToReplayMove === 'function') window.jumpToReplayMove(0);">${formatMove(history[0], 'Black', 0)}</td>
            </tr>
        `;

        for (let i = 1; i < history.length; i += 2) {
            const moveNum = Math.floor((i - 1) / 2) + resolvedStartMoveNum + 1;
            const w = history[i];
            const b = history[i + 1];
            const isWActive = (i === activeMoveIndex);
            const isBActive = (i + 1 === activeMoveIndex);

            html += `
                <tr style="border-bottom: 1px solid rgba(49, 27, 146, 0.15);">
                    <td style="width: 30px; color: #4a148c; font-weight: bold; text-align: left; padding: 6px 4px; font-size:0.8em; font-family: monospace;">${moveNum}.</td>
                    <td class="history-move-cell${isWActive ? ' active-replay-move' : ''}" onclick="if(window.replayState && window.replayState.active && typeof window.jumpToReplayMove === 'function') window.jumpToReplayMove(${i});">${formatMove(w, 'White', i)}</td>
                    <td class="history-move-cell${isBActive ? ' active-replay-move' : ''}" ${b ? `onclick="if(window.replayState && window.replayState.active && typeof window.jumpToReplayMove === 'function') window.jumpToReplayMove(${i + 1});"` : ''}>${formatMove(b, 'Black', i + 1)}</td>
                </tr>
            `;
        }
    } else {
        // Trait initial aux Blancs (ou history contient déjà '…' en tête)
        for (let i = 0; i < history.length; i += 2) {
            const moveNum = Math.floor(i / 2) + resolvedStartMoveNum;
            const w = history[i];
            const b = history[i + 1];
            const isWActive = (i === activeMoveIndex);
            const isBActive = (i + 1 === activeMoveIndex);

            html += `
                <tr style="border-bottom: 1px solid rgba(49, 27, 146, 0.15);">
                    <td style="width: 30px; color: #4a148c; font-weight: bold; text-align: left; padding: 6px 4px; font-size:0.8em; font-family: monospace;">${moveNum}.</td>
                    <td class="history-move-cell${isWActive ? ' active-replay-move' : ''}" onclick="if(window.replayState && window.replayState.active && typeof window.jumpToReplayMove === 'function') window.jumpToReplayMove(${i});">${formatMove(w, 'White', i)}</td>
                    <td class="history-move-cell${isBActive ? ' active-replay-move' : ''}" ${b ? `onclick="if(window.replayState && window.replayState.active && typeof window.jumpToReplayMove === 'function') window.jumpToReplayMove(${i + 1});"` : ''}>${formatMove(b, 'Black', i + 1)}</td>
                </tr>
            `;
        }
    }

    html += '</table>';
    list.innerHTML = html;
    if (activeMoveIndex < 0) {
        list.scrollTop = list.scrollHeight;
    }
}

window.editComment = function (event, index) {
    if (event && event.stopPropagation) event.stopPropagation();
    if (index === undefined || index === null) {
        console.error("editComment: No index provided");
        return;
    }

    console.log("editComment called for index:", index);

    // Use setTimeout to detach prompt from the event handler context
    setTimeout(() => {
        // Determine context (Live or Replay)
        let commentsObj = window.gameComments;
        let historyArr = window.gameHistory;

        if (window.replayState && window.replayState.active) {
            commentsObj = window.replayState.comments;
            historyArr = (window.replayState.gameData && window.replayState.gameData.history) || window.gameHistory;
        }

        if (!commentsObj) {
            commentsObj = {};
            if (window.replayState && window.replayState.active) {
                window.replayState.comments = commentsObj;
            } else {
                window.gameComments = commentsObj;
            }
        }

        if (index >= 0 && index >= historyArr.length) return; // Invalid index

        const currentText = (commentsObj[index] || commentsObj[String(index)]) || "";

        let promptMsg = "";
        if (index === -1) {
            promptMsg = "Commentaire d'introduction (position initiale / défi / énoncé du problème) :";
        } else {
            const moveName = historyArr[index];
            promptMsg = `Commentaire pour le coup ${Math.floor(index / 2) + 1}${index % 2 == 0 ? '.' : '...'} (${moveName}) :`;
        }

        const newText = prompt(promptMsg, currentText);

        if (newText !== null) {
            if (newText.trim() === "") {
                delete commentsObj[index];
                if (index === -1) delete commentsObj['-1'];
            } else {
                commentsObj[index] = newText.trim();
            }

            // Sync with gameData
            if (window.replayState && window.replayState.gameData) {
                window.replayState.gameData.comments = commentsObj;
                window.replayState.gameData.gameComments = commentsObj;
            }

            // Update UI
            if (window.replayState && window.replayState.active) {
                const activeMoveIdx = window.replayState.currentIndex > 0 ? (window.replayState.currentIndex - 1) : -1;
                renderHistory(historyArr, commentsObj, window.replayState.moveTimes || [], activeMoveIdx);

                // Update replayCommentDisplay immediately
                const commentDisplay = document.getElementById('replayCommentDisplay');
                if (commentDisplay) {
                    const targetIdx = window.replayState.currentIndex > 0 ? (window.replayState.currentIndex - 1) : -1;
                    if (targetIdx === index) {
                        const updated = commentsObj[index] || commentsObj[String(index)];
                        if (updated) {
                            commentDisplay.textContent = updated;
                        } else if (index === -1) {
                            commentDisplay.innerHTML = '<span style="opacity: 0.6; font-size: 0.85em;">💬 Cliquer pour ajouter un commentaire d\'introduction (problème / composition)...</span>';
                        } else {
                            commentDisplay.textContent = "";
                        }
                    }
                }
            } else {
                window.gameComments = commentsObj;
                renderHistory(window.gameHistory, window.gameComments, window.gameMoveTimes || []);
            }
        }
    }, 10);
};

window.editCurrentReplayComment = function () {
    console.log("editCurrentReplayComment triggered"); // DEBUG
    if (window.replayState && window.replayState.active) {
        // currentIndex is the FEN index.
        // FEN 0 = Start Position (index = -1).
        // FEN 1 = After Move 0 (index = 0).
        if (window.replayState.currentIndex > 0) {
            const moveIndex = window.replayState.currentIndex - 1;
            console.log("Editing comment for move index:", moveIndex);
            window.editComment(null, moveIndex);
        } else {
            console.log("Start position: Editing intro comment (index -1)");
            window.editComment(null, -1);
        }
    } else {
        console.error("Replay state not active");
    }
};

function renderScoreboard(capturedPieces, initialInventory, ndtm, gameMode) {
    const scoreboard = document.getElementById('scoreboard');
    if (!scoreboard || !initialInventory) return;

    const createStack = (type, color, caughtCount, initialCount, isRoyal) => {
        let html = `<div class="stack-col">`;
        const shape = type === 'C' ? 'cone' : ((type === 'K' || type === 'A') ? 'cube' : (type === 'B' ? 'ball' : 'omni'));
        const pieceColor = color.toLowerCase();
        const totalInitial = initialCount;
        const totalRemaining = initialCount - caughtCount;

        for (let i = 0; i < totalInitial; i++) {
            const isPresent = i < totalRemaining;
            html += `<div class="piece-slot">`;
            if (isPresent) {
                let classes = `piece captured-piece shape-${shape} ${pieceColor}-piece`;
                if (isRoyal) classes += ' styx-aura';
                html += `<div class="${classes}"></div>`;
            } else {
                html += `<div class="piece captured-piece ghost-piece"></div>`;
            }
            html += `</div>`;
        }
        return html + '</div>';
    };

    const renderSection = (title, color, typeKey, isActive) => {
        const caught = capturedPieces[typeKey] || { C: 0, A: 0, K: 0, B: 0 };
        const initial = initialInventory[typeKey] || { C: 0, A: 0, K: 0, B: 0 };
        const totalInit = initial.C || ndtm;

        // Check for Royalty (Decimation peril: Lost >= NDTM - 1)
        const isRoyal = (type) => {
            const lost = (type === 'A' || type === 'K') ? (caught['A'] ?? caught['K'] ?? 0) : (caught[type] || 0);
            return lost >= ndtm - 1;
        };

        // Position de la ligne du Styx (30px par slot + 2px de padding-bottom du conteneur)
        const styxPos = ((totalInit - ndtm) * 30) + 2;

        const isReplayClock = window.replayState && window.replayState.active && window.replayState.gameData &&
            (window.replayState.gameData.clockSettings?.enabled || window.replayState.gameData.timer?.settings?.enabled ||
                (window.replayState.moveTimes && window.replayState.moveTimes.length > 0) ||
                (window.replayState.gameData.moveTimes && window.replayState.gameData.moveTimes.length > 0));
        const clockEnabled = (window.clockSettings && window.clockSettings.enabled) || isReplayClock;
        const clockId = `${color}-clock`;
        const clockClickAttr = (window.replayState && window.replayState.active)
            ? `title="Temps de réflexion / Pendule en mode Relecture" style="font-family:monospace; font-size:1.1em; color:${color === 'black' ? '#aaa' : '#fff'}; margin-top:2px;"`
            : `onclick="handleClockClick(event)" title="${isActive ? 'Temps du joueur au trait — Cliquer pour Nulle ou Abandon' : 'Cliquez pour DÉMARRER la pendule'}" style="font-family:monospace; font-size:1.1em; color:${color === 'black' ? '#aaa' : '#fff'}; cursor:pointer; margin-top:2px;"`;
        const initialClockVal = (typeof formatTime === 'function' && window.clockSettings && window.clockSettings.initialTimeMinutes)
            ? formatTime(window.clockSettings.initialTimeMinutes * 60 * 1000)
            : '--:--';
        const displayVal = (color === 'white' && typeof whiteTime !== 'undefined' && whiteTime > 0)
            ? (typeof formatTime === 'function' ? formatTime(whiteTime) : initialClockVal)
            : ((color === 'black' && typeof blackTime !== 'undefined' && blackTime > 0)
                ? (typeof formatTime === 'function' ? formatTime(blackTime) : initialClockVal)
                : initialClockVal);
        const clockHtml = clockEnabled
            ? `<div id="${clockId}" class="clock-display embedded-clock" ${clockClickAttr}>${displayVal}</div>`
            : '';

        const isReplayActive = !!(window.replayState && window.replayState.active);
        const headerClickAttr = (isActive && !isReplayActive)
            ? `onclick="openDrawResignModal()" title="Bandeau du joueur au trait — Cliquer pour proposer la Nulle ou Abandonner" style="display:flex; flex-direction:column; align-items:center; justify-content:center; padding: 2px 0; margin-bottom: 5px; cursor:pointer;"`
            : `style="display:flex; flex-direction:column; align-items:center; justify-content:center; padding: 2px 0; margin-bottom: 5px;"`;

        const b = (typeof window !== 'undefined' && window.numericalBoard) || (typeof numericalBoard !== 'undefined' ? numericalBoard : null);
        const gorgonData = (typeof computeGorgonAssets === 'function' && b)
            ? computeGorgonAssets(b, typeKey, capturedPieces, ndtm)
            : { percentage: 0, tooltipHtml: '', tooltipText: '' };
        const proteusData = (typeof computeProteusAssets === 'function' && b)
            ? computeProteusAssets(b, typeKey, capturedPieces, ndtm)
            : { percentage: 0, tooltipHtml: '', tooltipText: '' };

        const safeGorgonTitle = ((gorgonData && gorgonData.tooltipText) ? gorgonData.tooltipText : '')
            .replace(/"/g, '&quot;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
        const safeProteusTitle = ((proteusData && proteusData.tooltipText) ? proteusData.tooltipText : '')
            .replace(/"/g, '&quot;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');

        return `
            <div class="captures-section">
                <!-- Thermomètre Gorgone (Bord gauche) -->
                <div class="gorgon-gauge-container gorgon-gauge-${color}" 
                     title="${safeGorgonTitle} (Cliquer pour épingler sous les effectifs)"
                     onmouseenter="previewGorgonPanel('${typeKey}')"
                     onmouseleave="resetGorgonPreview()"
                     onclick="toggleGorgonPanelPin('${typeKey}')">
                    <div class="gorgon-gauge-label" title="Indice d'emprise Gorgone (Otages & Lasso)">👁️</div>
                    <div class="gorgon-gauge-track">
                        <div class="gorgon-gauge-fill gorgon-fill-${color}" style="height: ${gorgonData.percentage}%;"></div>
                    </div>
                    <div class="gorgon-gauge-value">${gorgonData.percentage}%</div>
                </div>

                <!-- Header: Column Layout -->
                <div class="header-row" ${headerClickAttr}>
                    <div class="capture-title${isActive ? ' active-turn' : ''}" style="overflow:visible; text-align:center; font-size: 0.9em; white-space: nowrap;">${title}</div>
                    ${clockHtml}
                </div>
                <!-- Stacks Row : Ordre canonique A (Cube), B (Sphère), C (Cône) -->
                <div class="stacks-row">
                    <div class="styx-line-continuous" style="bottom: ${styxPos}px;" title="Ligne du Styx (But ${ndtm})"></div>
                    ${createStack('A', color, caught.A ?? caught.K ?? 0, initial.A ?? initial.K ?? ndtm, isRoyal('A'))}
                    ${createStack('B', color, caught.B || 0, initial.B || ndtm, isRoyal('B'))}
                    ${createStack('C', color, caught.C || 0, initial.C || ndtm, isRoyal('C'))}
                </div>

                <!-- Protéomètre (Bord droit - Dominique Forlot) -->
                <div class="proteus-gauge-container proteus-gauge-${color}" 
                     title="${safeProteusTitle} (Cliquer pour épingler l'analyse Protée R*)"
                     onmouseenter="previewProteusPanel('${typeKey}')"
                     onmouseleave="resetGorgonPreview()"
                     onclick="toggleGorgonPanelPin('${typeKey}', 'proteus')" style="cursor: pointer;">
                    <div class="proteus-gauge-label" title="Indice Protée (Transmutations ↔ & Métamorphoses)">🌀</div>
                    <div class="proteus-gauge-track">
                        <div class="proteus-gauge-fill proteus-fill-${color}" style="height: ${proteusData.percentage}%;"></div>
                    </div>
                    <div class="proteus-gauge-value">${proteusData.percentage}%</div>
                </div>
            </div>
        `;
    };

    const cur = window.turn || 'White';
    scoreboard.innerHTML = renderSection('Effectif Blanc', 'white', 'White', cur === 'White') +
        renderSection('Effectif Noir', 'black', 'Black', cur === 'Black');

    // Mise à jour du panel d'Emprise Gorgone centré sous les effectifs
    updateGorgonDetailsPanel();
}

function updateGorgonDetailsPanel(overrideCamp = null) {
    const panel = document.getElementById('gorgon-details-panel');
    if (!panel) return;

    if (!window.gorgonPanelState) {
        window.gorgonPanelState = {
            pinnedCamp: null,
            isPinned: false, // Épingle de maintien d'ouverture de la fenêtre
            previewCamp: null,
            isCollapsed: true, // Clos / replié par défaut au début de partie (Dominique Forlot)
            showGorgonInGameOver: false,
            userManuallyCollapsedAutopsy: false,
            activeTab: 'gorgon'
        };
    }

    const state = window.gorgonPanelState;
    if (!state.activeTab) state.activeTab = 'gorgon';
    const autopsy = window.terminalAutopsyData;

    // Déploiement spontané de l'autopsie lors de tout dénouement (Gotcha, Pétrification, Nulle)
    if (autopsy && !state.userManuallyCollapsedAutopsy) {
        state.isCollapsed = false;
    }

    const b = (typeof window !== 'undefined' && window.numericalBoard) || (typeof numericalBoard !== 'undefined' ? numericalBoard : null);
    const curTurn = window.turn || 'White';
    const campToShow = overrideCamp || state.previewCamp || (state.pinnedCamp ? state.pinnedCamp : curTurn);
    const isWhite = (campToShow === 'White');

    const captured = (typeof capturedPieces !== 'undefined') ? capturedPieces : (window.capturedPieces || {});
    const goal = (typeof ndtm !== 'undefined') ? ndtm : (window.ndtm || 5);

    const gorgonData = (typeof computeGorgonAssets === 'function' && b)
        ? computeGorgonAssets(b, campToShow, captured, goal)
        : { percentage: 0, tooltipHtml: '', bodyHtml: '', tooltipText: '' };

    const proteusData = (typeof computeProteusAssets === 'function' && b)
        ? computeProteusAssets(b, campToShow, captured, goal)
        : { percentage: 0, tooltipHtml: '', bodyHtml: '', tooltipText: '' };

    // 1. Si le panel est replié
    if (state.isCollapsed && !overrideCamp && !state.previewCamp) {
        panel.className = 'gorgon-details-panel collapsed';
        if (autopsy) {
            panel.innerHTML = `<span style="font-size: 0.72rem; color: #f59e0b; cursor: pointer;" onclick="toggleGorgonPanelCollapse()" title="Cliquer pour déployer l'autopsie terminale">🔬 <strong>${autopsy.badge || autopsy.title || 'Autopsie FEN'}</strong> (déployer ⌃)</span>`;
        } else {
            panel.innerHTML = `<span style="font-size: 0.72rem; color: #a78bfa; cursor: pointer;" onclick="toggleGorgonPanelCollapse()" title="Cliquer pour déployer l'analyse d'emprise Gorgone et Protée">👁️ <strong>Gorgone</strong> <span class="gorgon-pct-highlight">${gorgonData.percentage}%</span> & 🌀 <strong>Protée</strong> <span style="color:#00e5ff; font-weight:bold;">${proteusData.percentage}%</span> <span style="opacity: 0.7; font-size: 0.68rem;">(déployer ⌃)</span></span>`;
        }
        return;
    }

    // 2. Si une autopsie de fin de partie est active et non masquée volontairement
    if (autopsy && !state.showGorgonInGameOver && !overrideCamp && !state.previewCamp) {
        panel.className = 'gorgon-details-panel autopsy-theme';
        panel.innerHTML = `
            <div class="gorgon-panel-header">
                <div style="display: flex; align-items: center; gap: 7px;">
                    <span class="gorgon-tooltip-icon">🔬</span>
                    <strong>Autopsie Post-Mortem</strong>
                </div>
                <div class="gorgon-panel-tools" style="display: flex; align-items: center; gap: 6px;">
                    <button class="gorgon-tool-btn" onclick="toggleAutopsyViewMode()" title="Basculer vers les jauges d'emprise Gorgone / Protée">
                        👁️ Emprise
                    </button>
                    <button class="gorgon-tool-btn" onclick="toggleGorgonPanelCollapse()" title="Réduire / Masquer le panel">
                        ⌄
                    </button>
                </div>
            </div>
            <div class="gorgon-tooltip-body" style="padding: 4px 2px 2px 2px;">
                ${autopsy.html}
            </div>
        `;
        return;
    }

    // 3. Affichage standard : onglets Gorgone (G*) et Protée (R*)
    const isPinned = !!(state.isPinned || (state.pinnedCamp && state.pinnedCamp === campToShow));
    const isProteus = (state.activeTab === 'proteus');

    let themeClass = isWhite ? 'theme-white' : 'theme-black';
    if (isProteus) {
        themeClass = isWhite ? 'theme-proteus-white' : 'theme-proteus-black';
    }

    let pinTitle = "";
    if (state.pinnedCamp) {
        pinTitle = "Détacher ce camp (revenir au suivi automatique au trait)";
    } else if (state.isPinned) {
        pinTitle = "Détacher l'épingle (refermer automatiquement lors de la navigation)";
    } else {
        pinTitle = "Épingler la fenêtre (maintenir le panel ouvert lors de la navigation)";
    }

    const currentData = isProteus ? proteusData : gorgonData;
    const bodyContent = (currentData.bodyHtml !== undefined && currentData.bodyHtml !== '')
        ? currentData.bodyHtml
        : (currentData.tooltipHtml || '<div class="gorgon-tooltip-sub">Aucune donnée disponible.</div>');

    let autopsyToggleBtn = '';
    if (autopsy) {
        autopsyToggleBtn = `
            <button class="gorgon-tool-btn" onclick="toggleAutopsyViewMode()" title="Revenir à l'Autopsie Post-Mortem">
                🔬 Autopsie
            </button>
        `;
    }

    panel.className = 'gorgon-details-panel ' + themeClass;
    panel.innerHTML = `
        <div class="gorgon-panel-header">
            <div style="display: flex; align-items: center; gap: 6px;">
                <button class="gorgon-tool-btn ${!isProteus ? 'active-tab' : ''}" onclick="switchGorgonPanelTab('gorgon')" title="Afficher l'Emprise Gorgone G* (Asphyxie & Sarcophages)">
                    👁️ Gorgone <span class="gorgon-pct-highlight">${gorgonData.percentage}%</span>
                </button>
                <span style="opacity: 0.35; font-size: 0.72rem;">|</span>
                <button class="gorgon-tool-btn ${isProteus ? 'active-tab' : ''}" onclick="switchGorgonPanelTab('proteus')" title="Afficher l'Analyse Protée R* (Transmutations ↔ & Vulnérabilités)">
                    🌀 Protée <span style="color: #00e5ff; font-weight: 800;">${proteusData.percentage}%</span>
                </button>
                <span style="opacity: 0.5; font-size: 0.7rem; margin-left: 2px;">(${isWhite ? 'Blanc' : 'Noir'})</span>
            </div>
            <div class="gorgon-panel-tools" style="display: flex; align-items: center; gap: 6px;">
                ${autopsyToggleBtn}
                <button class="gorgon-tool-btn" onclick="toggleGorgonPanelPin()" title="${pinTitle}">
                    ${isPinned ? '📌' : '📍'}
                </button>
                <button class="gorgon-tool-btn" onclick="toggleGorgonPanelCollapse()" title="Réduire / Masquer le panel">
                    ⌄
                </button>
            </div>
        </div>
        <div class="gorgon-tooltip-body">
            ${bodyContent}
        </div>
    `;
}

function switchGorgonPanelTab(tab) {
    if (!window.gorgonPanelState) {
        window.gorgonPanelState = { pinnedCamp: null, previewCamp: null, isCollapsed: false, showGorgonInGameOver: false, userManuallyCollapsedAutopsy: false, isPinned: false, activeTab: 'gorgon' };
    }
    window.gorgonPanelState.activeTab = tab;
    window.gorgonPanelState.isCollapsed = false;
    updateGorgonDetailsPanel();
}

function previewProteusPanel(camp) {
    if (!window.gorgonPanelState) {
        window.gorgonPanelState = { pinnedCamp: null, previewCamp: null, isCollapsed: true, showGorgonInGameOver: false, userManuallyCollapsedAutopsy: false, isPinned: false, activeTab: 'proteus' };
    }
    window.gorgonPanelState.previewCamp = camp;
    window.gorgonPanelState.activeTab = 'proteus';
    updateGorgonDetailsPanel(camp);
}

function previewGorgonPanel(camp) {
    if (!window.gorgonPanelState) {
        window.gorgonPanelState = { pinnedCamp: null, previewCamp: null, isCollapsed: true, showGorgonInGameOver: false, userManuallyCollapsedAutopsy: false, isPinned: false, activeTab: 'gorgon' };
    }
    window.gorgonPanelState.previewCamp = camp;
    window.gorgonPanelState.activeTab = 'gorgon';
    updateGorgonDetailsPanel(camp);
}

function resetGorgonPreview() {
    if (!window.gorgonPanelState) return;
    window.gorgonPanelState.previewCamp = null;
    updateGorgonDetailsPanel();
}

function toggleGorgonPanelPin(camp, tab = null) {
    if (!window.gorgonPanelState) {
        window.gorgonPanelState = { pinnedCamp: null, previewCamp: null, isCollapsed: true, showGorgonInGameOver: false, userManuallyCollapsedAutopsy: false, isPinned: false, activeTab: tab || 'gorgon' };
    }
    const state = window.gorgonPanelState;
    if (tab) {
        state.activeTab = tab;
    }

    if (camp === 'White' || camp === 'Black') {
        // Clic spécifique depuis le thermomètre du scoreboard
        if (state.pinnedCamp === camp && (!tab || state.activeTab === tab) && state.isPinned) {
            state.pinnedCamp = null;
            state.isPinned = false;
        } else {
            state.pinnedCamp = camp;
            state.isPinned = true;
            state.isCollapsed = false;
        }
    } else {
        // Clic depuis l'en-tête du panel Gorgone (maintien d'ouverture de fenêtre)
        if (state.isPinned) {
            state.isPinned = false;
            state.pinnedCamp = null;
        } else {
            state.isPinned = true;
            state.pinnedCamp = null;
            state.isCollapsed = false;
        }
    }
    updateGorgonDetailsPanel();
}

function toggleGorgonPanelCollapse() {
    if (!window.gorgonPanelState) {
        window.gorgonPanelState = { pinnedCamp: null, previewCamp: null, isCollapsed: true, showGorgonInGameOver: false, userManuallyCollapsedAutopsy: false, isPinned: false, activeTab: 'gorgon' };
    }
    window.gorgonPanelState.isCollapsed = !window.gorgonPanelState.isCollapsed;
    if (window.gorgonPanelState.isCollapsed) {
        // En repliant volontairement le panel via ⌄, on retire l'épingle
        window.gorgonPanelState.pinnedCamp = null;
        window.gorgonPanelState.isPinned = false;
        if (window.terminalAutopsyData) {
            window.gorgonPanelState.userManuallyCollapsedAutopsy = true;
        }
    }
    updateGorgonDetailsPanel();
}

function toggleAutopsyViewMode() {
    if (!window.gorgonPanelState) {
        window.gorgonPanelState = { pinnedCamp: null, previewCamp: null, isCollapsed: false, showGorgonInGameOver: false };
    }
    window.gorgonPanelState.showGorgonInGameOver = !window.gorgonPanelState.showGorgonInGameOver;
    updateGorgonDetailsPanel();
}

if (typeof window !== 'undefined') {
    window.updateGorgonDetailsPanel = updateGorgonDetailsPanel;
    window.switchGorgonPanelTab = switchGorgonPanelTab;
    window.previewGorgonPanel = previewGorgonPanel;
    window.previewProteusPanel = previewProteusPanel;
    window.resetGorgonPreview = resetGorgonPreview;
    window.toggleGorgonPanelPin = toggleGorgonPanelPin;
    window.toggleGorgonPanelCollapse = toggleGorgonPanelCollapse;
    window.toggleAutopsyViewMode = toggleAutopsyViewMode;
}
function formatTime(ms) {
    if (ms < 0) ms = 0;
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    const deciseconds = Math.floor((ms % 1000) / 100);
    if (totalSeconds < 10) return `00:0${seconds}.${deciseconds}`;
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
}

function updateClockDisplay(overrideWhite = null, overrideBlack = null) {
    const wClock = document.getElementById('white-clock');
    const bClock = document.getElementById('black-clock');

    if (wClock) {
        if (overrideWhite !== null) {
            wClock.textContent = typeof overrideWhite === 'number' ? formatTime(overrideWhite) : overrideWhite;
        } else if (typeof whiteTime !== 'undefined') {
            wClock.textContent = formatTime(whiteTime);
        }
    }

    if (bClock) {
        if (overrideBlack !== null) {
            bClock.textContent = typeof overrideBlack === 'number' ? formatTime(overrideBlack) : overrideBlack;
        } else if (typeof blackTime !== 'undefined') {
            bClock.textContent = formatTime(blackTime);
        }
    }
}

function toggleClockMenu() {
    const modal = document.getElementById('clockModal');
    if (!modal) return;
    const isOpening = (modal.style.display !== "block");
    modal.style.display = isOpening ? "block" : "none";
    if (isOpening) {
        const cs = window.clockSettings || (typeof clockSettings !== 'undefined' ? clockSettings : null);
        if (cs) {
            const chk = document.getElementById('clockEnabled');
            if (chk) chk.checked = !!cs.enabled;
            const tInp = document.getElementById('clockTime');
            if (tInp) tInp.value = cs.initialTimeMinutes || 10;
            const iInp = document.getElementById('clockIncrement');
            if (iInp) iInp.value = cs.incrementSeconds !== undefined ? cs.incrementSeconds : 5;
        }
    }
}

function getDefaultGoal() {
    if (window.initialInventory && window.initialInventory['White'] && window.initialInventory['White']['C']) {
        return window.initialInventory['White']['C'];
    }
    return 5;
}

function toggleGoalMenu() {
    const modal = document.getElementById('goalModal');
    if (!modal) return;
    const isOpening = (modal.style.display !== "block");
    if (isOpening) {
        const defGoal = getDefaultGoal();
        const currentGoal = window.ndtm || 5;
        const slider = document.getElementById('goalSlider');
        const valDisp = document.getElementById('goalValueDisplay');
        const defDisp = document.getElementById('goalDefaultDisplay');

        if (defDisp) defDisp.textContent = defGoal;
        if (slider) {
            slider.max = Math.max(10, defGoal + 2);
            slider.value = currentGoal;
        }
        if (valDisp) valDisp.textContent = currentGoal;
        checkGoalModalWarning(currentGoal);
        modal.style.display = "block";
    } else {
        modal.style.display = "none";
    }
}

function updateGoalModalSlider(val) {
    val = parseInt(val, 10);
    const valDisp = document.getElementById('goalValueDisplay');
    if (valDisp) valDisp.textContent = val;
    checkGoalModalWarning(val);
}

function setGoalModalValue(val) {
    const slider = document.getElementById('goalSlider');
    if (slider) slider.value = val;
    updateGoalModalSlider(val);
}

function resetGoalModalToDefault() {
    const def = getDefaultGoal();
    setGoalModalValue(def);
}

function checkGoalModalWarning(targetGoal) {
    const warnBox = document.getElementById('goalModalWarning');
    if (!warnBox) return;

    let maxLost = 0;
    if (window.capturedPieces) {
        ['White', 'Black'].forEach(col => {
            if (window.capturedPieces[col]) {
                ['C', 'A', 'B'].forEach(t => {
                    const c = (t === 'A') ? ((window.capturedPieces[col]['A'] !== undefined ? window.capturedPieces[col]['A'] : window.capturedPieces[col]['K']) || 0) : (window.capturedPieces[col][t] || 0);
                    if (c > maxLost) maxLost = c;
                });
            }
        });
    }

    if (maxLost >= targetGoal) {
        warnBox.innerHTML = `⚠️ <strong>Attention :</strong> Un joueur a déjà perdu ${maxLost} pièce(s) de même type. Appliquer ce but (${targetGoal}) conclura immédiatement la partie !`;
        warnBox.style.display = "block";
    } else if (targetGoal === 1) {
        warnBox.innerHTML = `⚡ <strong>Mort Subite :</strong> Dès qu'une seule pièce adverse est capturée, la partie est gagnée (toutes les pièces débutent avec le statut royal).`;
        warnBox.style.display = "block";
    } else {
        warnBox.style.display = "none";
    }
}

function applyGoalSettings() {
    const slider = document.getElementById('goalSlider');
    if (!slider) return;
    const newGoal = parseInt(slider.value, 10);
    if (isNaN(newGoal) || newGoal <= 0) return;

    if (typeof window.setNDTM === 'function') {
        window.setNDTM(newGoal);
    } else {
        window.ndtm = newGoal;
        if (typeof ndtm !== 'undefined') ndtm = newGoal;
    }

    // Synchronisation WASM
    if (window.wasmClient && window.wasmClient.module && window.wasmClient.module._wasm_set_ndtm) {
        try {
            window.wasmClient.module._wasm_set_ndtm(newGoal);
        } catch (e) {
            console.error("Wasm SetNDTM Error:", e);
        }
    }

    // Mise à jour de l'inventaire et du rendu Styx
    if (typeof window.recalculateCapturedPieces === 'function') {
        window.recalculateCapturedPieces(false);
    }
    if (typeof window.updateUI === 'function') {
        window.updateUI();
    }

    // Mise à jour du FEN et de l'historique des positions
    const fenInput = document.getElementById('fenInput');
    const updater = (typeof window.updateFenNDTM === 'function') ? window.updateFenNDTM : (typeof updateFenNDTM === 'function' ? updateFenNDTM : null);

    if (updater) {
        if (window.positionHistoryFull && window.positionHistoryFull.length > 0) {
            for (let i = 0; i < window.positionHistoryFull.length; i++) {
                window.positionHistoryFull[i] = updater(window.positionHistoryFull[i], newGoal);
            }
            if (fenInput) fenInput.value = window.positionHistoryFull[window.positionHistoryFull.length - 1];
            if (window.positionHistory) {
                window.positionHistory = window.positionHistoryFull.map(f => f.split(' ').slice(0, 3).join(' '));
            }
        } else if (typeof generateFEN === 'function' || (typeof window !== 'undefined' && typeof window.generateFEN === 'function')) {
            const gen = (typeof generateFEN === 'function') ? generateFEN : window.generateFEN;
            const newFen = gen(null, null, null, null, null, null, newGoal);
            if (fenInput) fenInput.value = newFen;
            window.positionHistoryFull = [newFen];
            if (window.positionHistory) window.positionHistory = [newFen.split(' ').slice(0, 3).join(' ')];
        }
    } else if (typeof generateFEN === 'function' || (typeof window !== 'undefined' && typeof window.generateFEN === 'function')) {
        const gen = (typeof generateFEN === 'function') ? generateFEN : window.generateFEN;
        const newFen = gen(null, null, null, null, null, null, newGoal);
        if (fenInput) fenInput.value = newFen;
        if (!window.gameHistory || window.gameHistory.length === 0) {
            window.positionHistoryFull = [newFen];
            if (window.positionHistory) window.positionHistory = [newFen.split(' ').slice(0, 3).join(' ')];
        }
    }

    toggleGoalMenu();

    // Message informatif temporaire
    const msg = document.getElementById('message');
    if (msg) {
        msg.textContent = `🎯 But ajusté : ${newGoal} capture(s) requise(s). Ligne du Styx repositionnée.`;
        setTimeout(() => {
            if (msg.textContent.includes('But ajusté')) {
                if (typeof window.updateTurnMessage === 'function') window.updateTurnMessage();
            }
        }, 2500);
    }

    // Vérifier si ce nouveau but déclenche immédiatement la victoire
    if (typeof window.checkWinCondition === 'function' && typeof window.showGameOver === 'function') {
        const loser = window.checkWinCondition(window.capturedPieces, newGoal);
        if (loser) {
            const winner = (loser === 'White' ? 'Black' : 'White');
            const winnerFr = (winner === 'White' ? 'Blancs' : 'Noirs');
            const pCaught = (window.capturedPieces && window.capturedPieces[loser]) || {};
            let decimationSubtitle = `Quota de ${newGoal} atteint !`;
            if ((pCaught['C'] || 0) >= newGoal) decimationSubtitle = "Le ▲ est tombé !";
            else if (((pCaught['A'] ?? pCaught['K']) || 0) >= newGoal) decimationSubtitle = "Le ■ est tombé !";
            else if ((pCaught['B'] || 0) >= newGoal) decimationSubtitle = "Le ● est tombé !";

            const messageHtml = `
                <div style="font-size: 1.15rem; color: #ddd; margin-bottom: 6px;">Victoire des ${winnerFr}</div>
                <div style="font-size: 1.35rem; font-weight: bold; color: #ffd700;">${decimationSubtitle}</div>
            `;
            window.showGameOver(messageHtml, "🎯", "GOTCHA !");
        }
    }
}

async function toggleSaveMenu() {
    const modal = document.getElementById('saveModal');
    if (!modal) return;
    if (modal.style.display === "block") {
        modal.style.display = "none";
        return;
    }
    // Ouvrir la fenêtre immédiatement pour éviter tout blocage si le dossier personnalisé demande une autorisation
    modal.style.display = "block";
    try {
        if (typeof initCustomDirectory === 'function') await initCustomDirectory();
    } catch (e) {
        console.warn("[SaveMenu] initCustomDirectory:", e);
    }
    try {
        await renderSaveList();
    } catch (e) {
        console.warn("[SaveMenu] renderSaveList:", e);
    }
}

async function renderSaveList() {
    const list = document.getElementById('savesList');
    if (!list) return;

    let customFiles = [];
    if (typeof getCustomDirectoryFiles === 'function') {
        customFiles = await getCustomDirectoryFiles();
    }

    const dirHandle = typeof getCustomSaveDirectoryHandle === 'function' ? getCustomSaveDirectoryHandle() : null;

    if (dirHandle && customFiles && customFiles.length > 0) {
        let html = `
            <div style="font-size:0.75em; color:#81c784; padding:5px 8px; margin-bottom:8px; background:rgba(76,175,80,0.12); border-radius:6px; display:flex; justify-content:space-between; align-items:center; border:1px solid rgba(76,175,80,0.25);">
                <span>📁 Dossier <strong>${dirHandle.name}</strong> : ${customFiles.length} partie${customFiles.length > 1 ? 's' : ''}</span>
                <button type="button" onclick="renderSaveList()" style="background:none; border:none; color:#81c784; cursor:pointer; font-size:1em;" title="Rafraîchir la liste">🔄 Rafraîchir</button>
            </div>
        `;
        customFiles.forEach((file) => {
            const dateStr = file.lastModified ? new Date(file.lastModified).toLocaleString() : '';
            const sizeStr = file.size ? `${(file.size / 1024).toFixed(1)} Ko` : '';
            const cleanName = file.name.replace(/\.(pgn|txt)$/i, '');
            const safeFileName = encodeURIComponent(file.name);
            html += `
                <div class="save-item">
                    <div class="save-info" style="overflow:hidden; flex:1; min-width:0;">
                        <span class="save-name" title="${file.name}" style="text-overflow:ellipsis; overflow:hidden; white-space:nowrap; display:block;">${cleanName}</span>
                        <span class="save-meta">${dateStr} ${sizeStr ? '• ' + sizeStr : ''}</span>
                    </div>
                    <div class="save-actions" style="display:flex; flex-wrap:wrap; gap:4px; align-items:center; flex-shrink:0;">
                        <button class="btn-load" onclick="loadCustomDirectoryGame(decodeURIComponent('${safeFileName}'), 'resume')" title="Reprendre la partie" style="background:#2196f3; padding: 4px 7px; font-size: 0.78em;">Reprendre</button>
                        <button class="btn-load" onclick="loadCustomDirectoryGame(decodeURIComponent('${safeFileName}'), 'problem')" title="Jouer la position (Problème)" style="background:#00bcd4; padding: 4px 7px; font-size: 0.78em;">Jouer</button>
                        <button class="btn-replay" onclick="loadCustomDirectoryGame(decodeURIComponent('${safeFileName}'), 'replay')" title="Revoir" style="background:#ff9800; border:none; color:white; padding:4px 7px; font-size: 0.78em; border-radius:3px; cursor:pointer;">Revoir</button>
                        <button class="btn-delete" onclick="deleteCustomDirectoryGame(decodeURIComponent('${safeFileName}'))" title="Supprimer le fichier" style="padding: 4px 7px; font-size:0.78em;">🗑️</button>
                    </div>
                </div>`;
        });
        list.innerHTML = html;
        return;
    }

    if (dirHandle && (!customFiles || customFiles.length === 0)) {
        list.innerHTML = `
            <div style="text-align: center; color: #aaa; padding: 15px; font-size:0.85em;">
                📁 Dossier <strong>${dirHandle.name}</strong> connecté.<br>
                <span style="font-size:0.8em; color:#777;">Aucun fichier .pgn trouvé dans ce dossier pour l'instant.</span>
            </div>`;
        return;
    }

    // Fallback: sauvegardes internes du navigateur (localStorage)
    const saves = getSaves();
    if (saves.length === 0) {
        list.innerHTML = '<div style="text-align: center; color: #aaa; padding: 20px;">Aucune sauvegarde trouvée.</div>';
        return;
    }

    let html = `
        <div style="font-size:0.72em; color:#aaa; padding:4px 8px; margin-bottom:6px;">
            <span>Sauvegardes internes du navigateur (${saves.length}) :</span>
        </div>
    `;
    saves.forEach((save, index) => {
        const dateStr = save.timestamp ? new Date(save.timestamp).toLocaleString() : '';
        const tourCount = (save.history && save.history.length) ? (save.history.length / 2 | 0) : 0;
        html += `
            <div class="save-item">
                <div class="save-info" style="overflow:hidden; flex:1; min-width:0;">
                    <span class="save-name" style="text-overflow:ellipsis; overflow:hidden; white-space:nowrap; display:block;">${save.name || 'Partie sans nom'}</span>
                    <span class="save-meta">${dateStr} - Tour ${tourCount}</span>
                </div>
                <div class="save-actions" style="display:flex; flex-wrap:wrap; gap:4px; align-items:center; flex-shrink:0;">
                    <button class="btn-load" onclick="loadSavedGame(${index}, false)" title="Reprendre la partie" style="background:#2196f3; padding: 4px 7px; font-size: 0.78em;">Reprendre</button>
                    <button class="btn-load" onclick="loadSavedGame(${index}, true)" title="Jouer la position (Problème)" style="background:#00bcd4; padding: 4px 7px; font-size: 0.78em;">Jouer</button>
                    <button class="btn-replay" onclick="startReplay(${index})" title="Revoir" style="background:#ff9800; border:none; color:white; padding:4px 7px; font-size: 0.78em; border-radius:3px; cursor:pointer;">Revoir</button>
                    <button class="btn-delete" onclick="deleteSave(${index})" title="Supprimer" style="padding: 4px 7px; font-size:0.78em;">🗑️</button>
                </div>
            </div>`;
    });
    list.innerHTML = html;
}

function createEditPalette() {
    if (document.getElementById('edit-palette-top')) return;

    const centerPanel = document.querySelector('.center-panel');
    const boardDiv = document.getElementById('chessboard');
    if (!centerPanel || !boardDiv) return;

    // --- TOP PALETTE (Management) ---
    const topPalette = document.createElement('div');
    topPalette.id = 'edit-palette-top';
    topPalette.className = 'edit-palette';
    topPalette.style = "display:none; justify-content:center; gap:20px; margin-bottom:15px; padding:12px; background:rgba(0,0,0,0.5); backdrop-filter:blur(8px); border:1px solid rgba(255,255,255,0.15); border-radius:15px; flex-wrap:wrap; z-index:1000;";

    // Eraser (Supprimer)
    const eraser = document.createElement('div');
    eraser.className = 'edit-item square';
    eraser.style = "width:54px; height:54px; cursor:pointer; display:flex; align-items:center; justify-content:center; border:2px solid transparent; background:rgba(255,100,0,0.2); border-radius:12px;";
    eraser.innerHTML = '<span style="font-size: 1.5rem;">🗑️</span>';
    eraser.title = "Gomme (Supprimer une pièce)";
    eraser.onclick = () => {
        document.querySelectorAll('.edit-item').forEach(el => el.style.borderColor = 'transparent');
        eraser.style.borderColor = '#ff4444';
        selectedEditPiece = 'Eraser';
    };
    topPalette.appendChild(eraser);

    // Clear All (Vider écran)
    const clearAll = document.createElement('button');
    clearAll.className = 'btn-secondary';
    clearAll.style = "height:54px; padding:0 15px; font-weight:bold; border-radius:12px; font-size: 0.8em;";
    clearAll.innerHTML = '✨ VIDER';
    clearAll.title = "Vider tout le plateau";
    clearAll.onclick = () => { if (typeof window.clearBoard === 'function') window.clearBoard(); };
    topPalette.appendChild(clearAll);

    // Invert Colors (Inverser toutes les couleurs du plateau)
    const invertBtn = document.createElement('button');
    invertBtn.className = 'btn-secondary';
    invertBtn.id = 'edit-invert-btn';
    invertBtn.style = "height:54px; padding:0 15px; font-weight:bold; border-radius:12px; font-size: 0.8em; background:rgba(100,149,237,0.2); border:1px solid rgba(100,149,237,0.4); color:#e0e8ff; display:flex; align-items:center; gap:6px;";
    invertBtn.innerHTML = '<span style="font-size:1.3em;">☯️</span> INVERSER';
    invertBtn.title = "Inverser toutes les pièces du plateau (Blancs ↔ Noirs), les piles et le trait";
    invertBtn.onclick = () => { if (typeof window.invertBoardColors === 'function') window.invertBoardColors(); };
    topPalette.appendChild(invertBtn);

    // Turn (Trait) Selector
    const turnWrapper = document.createElement('div');
    turnWrapper.style = "display:flex; flex-direction:column; align-items:center; justify-content:center; background:rgba(255,255,255,0.08); padding:5px 12px; border-radius:12px; border:1px solid rgba(255,255,255,0.15); cursor:pointer; min-width:70px;";
    turnWrapper.title = "Cliquer pour changer le camp au trait (Blanc / Noir)";
    const turnLabel = document.createElement('label');
    turnLabel.textContent = "TRAIT";
    turnLabel.style = "font-size:0.65em; color:#81d4fa; font-weight:bold; margin-bottom:2px;";
    const turnDisplay = document.createElement('div');
    turnDisplay.id = 'edit-turn-display';
    const isW = (window.turn === 'White');
    turnDisplay.innerHTML = isW ? '⚪ Blanc' : '⚫ Noir';
    turnDisplay.style = "font-size:0.95em; font-weight:bold; color:white;";
    turnWrapper.onclick = () => {
        if (typeof window.toggleTurnInEditMode === 'function') {
            window.toggleTurnInEditMode();
        }
    };
    turnWrapper.appendChild(turnLabel);
    turnWrapper.appendChild(turnDisplay);
    topPalette.appendChild(turnWrapper);

    // Goal (NDTM) Editor
    const goalContainer = document.createElement('div');
    goalContainer.style = "display:flex; flex-direction:column; align-items:center; justify-content:center; background:rgba(255,255,255,0.1); padding:5px 12px; border-radius:12px; border:1px solid rgba(255,255,255,0.2);";
    const goalLabel = document.createElement('label');
    goalLabel.textContent = "🏆 BUT";
    goalLabel.style = "font-size:0.65em; color:#ffca28; font-weight:bold; margin-bottom:2px;";
    const goalInput = document.createElement('input');
    goalInput.type = 'number';
    goalInput.min = 1;
    goalInput.max = 30;
    goalInput.value = ndtm;
    goalInput.style = "width:35px; background:none; border:none; color:white; font-weight:bold; text-align:center; font-size:1.1em; outline:none;";
    goalInput.onchange = (e) => {
        const val = parseInt(e.target.value);
        if (!isNaN(val) && val > 0) {
            ndtm = val;
            if (typeof window.recalculateCapturedPieces === 'function') window.recalculateCapturedPieces(true);
            if (typeof window.updateUI === 'function') window.updateUI();
        }
    };
    goalContainer.appendChild(goalLabel);
    goalContainer.appendChild(goalInput);
    topPalette.appendChild(goalContainer);

    // --- STATUS & KO ---
    const stateContainer = document.createElement('div');
    stateContainer.style = "display:flex; gap:15px; align-items:center; background:rgba(255,255,255,0.05); padding:5px 12px; border-radius:12px; border:1px solid rgba(255,255,255,0.1);";

    // Status Toggles
    const statusGroup = document.createElement('div');
    statusGroup.style = "display:flex; gap:8px;";
    ['White', 'Black'].forEach(p => {
        const wrapper = document.createElement('div');
        wrapper.style = "display:flex; flex-direction:column; align-items:center; cursor:pointer;";
        wrapper.title = `Statut ${p} (Clic pour changer)`;

        const label = document.createElement('span');
        label.textContent = p[0];
        label.style = `font-size:0.7em; font-weight:bold; color:${p === 'White' ? '#fff' : '#aaa'};`;

        const icon = document.createElement('div');
        // Check current status
        const isAlive = (!playerStatus || playerStatus[p] !== 'Dead');
        icon.textContent = isAlive ? '?' : '0';
        icon.style = "font-size:1.2em; font-family:monospace; font-weight:bold;";

        wrapper.onclick = () => {
            const current = icon.textContent === '?'; // true if alive
            const newState = current ? 'Dead' : 'Alive'; // Toggle
            icon.textContent = newState === 'Alive' ? '?' : '0';

            if (!window.playerStatus) window.playerStatus = { White: 'Alive', Black: 'Alive' };
            window.playerStatus[p] = newState;
        };

        wrapper.appendChild(label);
        wrapper.appendChild(icon);
        statusGroup.appendChild(wrapper);
    });
    stateContainer.appendChild(statusGroup);

    // Ko Input
    const koWrapper = document.createElement('div');
    koWrapper.style = "display:flex; flex-direction:column; align-items:center; border-left:1px solid rgba(255,255,255,0.2); padding-left:15px;";
    const koLabel = document.createElement('label');
    koLabel.textContent = "KO";
    koLabel.style = "font-size:0.65em; color:#e91e63; font-weight:bold;";
    const koInput = document.createElement('input');
    koInput.type = 'text';
    koInput.placeholder = "--";
    koInput.value = (window.koState ? `${coordToAlg(window.koState.r1, window.koState.c1)}-${coordToAlg(window.koState.r2, window.koState.c2)}` : "");
    koInput.style = "width:50px; background:none; border:none; border-bottom:1px solid #555; color:white; font-size:0.9em; text-align:center; outline:none;";
    koInput.onchange = (e) => {
        const val = e.target.value.trim();
        if (!val || val === '--') {
            window.koState = null;
        } else {
            // Parse "a1-b2"
            const parts = val.split('-');
            if (parts.length === 2) {
                const p1 = algToCoord(parts[0]);
                const p2 = algToCoord(parts[1]);
                if (p1 && p2) {
                    window.koState = { r1: p1.r, c1: p1.c, r2: p2.r, c2: p2.c };
                }
            }
        }
    };
    koWrapper.appendChild(koLabel);
    koWrapper.appendChild(koInput);
    stateContainer.appendChild(koWrapper);

    topPalette.appendChild(stateContainer);

    centerPanel.insertBefore(topPalette, boardDiv);

    // --- SIDEBAR PALETTE (Pieces) ---
    const sidePalette = document.createElement('div');
    sidePalette.id = 'edit-palette-sidebar';
    sidePalette.className = 'edit-palette';
    sidePalette.style = "display:none; flex-direction:column; gap:10px; padding:15px; background:rgba(0,0,0,0.5); backdrop-filter:blur(8px); border:1px solid rgba(255,255,255,0.15); border-radius:20px; z-index:1000; position: absolute; right: -190px; top: 20px;";

    const grid = document.createElement('div');
    grid.style = "display:grid; grid-template-columns: repeat(2, 1fr); gap: 10px;";

    const itemOrder = [
        { type: 'A', color: 'White' }, { type: 'A', color: 'Black' },
        { type: 'B', color: 'White' }, { type: 'B', color: 'Black' },
        { type: 'C', color: 'White' }, { type: 'C', color: 'Black' },
        { type: 'O', color: 'White' }, { placeholder: true }
    ];

    itemOrder.forEach(p => {
        const item = document.createElement('div');

        if (p.placeholder) {
            // Empty slot for alignment
            item.style = "width:42px; height:42px; visibility:hidden;";
            grid.appendChild(item);
            return;
        }

        item.className = 'edit-item square';
        item.style = "width:42px; height:42px; cursor:pointer; border:2px solid transparent; position:relative;";
        const pieceLabel = (p.type === 'O') ? `OmniSwap (Neutre)` :
            (p.type === 'A' || p.type === 'K') ? `Cube (${p.color === 'White' ? 'Blanc' : 'Noir'})` :
                (p.type === 'B') ? `Boule (${p.color === 'White' ? 'Blanche' : 'Noire'})` :
                    `Cône (${p.color === 'White' ? 'Blanc' : 'Noir'})`;
        item.title = pieceLabel;

        const inner = document.createElement('div');
        inner.className = `piece shape-${p.type.toLowerCase()} ${p.color.toLowerCase()}-piece`;
        inner.style.width = "28px";
        inner.style.height = "28px";

        if (p.type === 'O') inner.classList.add('shape-omni');
        if (p.type === 'C') inner.classList.add('shape-cone');
        if (p.type === 'K' || p.type === 'A') inner.classList.add('shape-cube');
        if (p.type === 'B') inner.classList.add('shape-ball');

        inner.style.pointerEvents = 'none';
        item.appendChild(inner);
        item.onclick = (e) => {
            e.stopPropagation();
            document.querySelectorAll('.edit-item').forEach(el => el.style.borderColor = 'transparent');
            item.style.borderColor = '#00ff88';
            selectedEditPiece = p;
        };
        grid.appendChild(item);
    });

    sidePalette.appendChild(grid);

    let boardWrapper = document.getElementById('board-wrapper');
    if (!boardWrapper) {
        boardWrapper = document.createElement('div');
        boardWrapper.id = 'board-wrapper';
        boardWrapper.style = "position:relative; display:inline-block;";
        boardDiv.parentNode.insertBefore(boardWrapper, boardDiv);
        boardWrapper.appendChild(boardDiv);
    }
    boardWrapper.appendChild(sidePalette);
}

window.toggleClockMenu = toggleClockMenu;
window.toggleGoalMenu = toggleGoalMenu;
window.updateGoalModalSlider = updateGoalModalSlider;
window.setGoalModalValue = setGoalModalValue;
window.resetGoalModalToDefault = resetGoalModalToDefault;
window.applyGoalSettings = applyGoalSettings;
window.toggleSaveMenu = toggleSaveMenu;
window.renderSaveList = renderSaveList;
window.createEditPalette = createEditPalette;

function confirmQuit() {
    if (confirm("Voulez-vous vraiment quitter Trium ?\n(Assurez-vous d'avoir sauvegardé votre partie)")) {
        window.close();
        // Fallback for browsers that block window.close()
        setTimeout(() => {
            alert("Veuillez fermer l'onglet ou la fenêtre manuellement.");
        }, 500);
    }
}

window.confirmQuit = confirmQuit;

function hideDisambiguationBar() {
    const bar = document.getElementById('disambiguation-bar');
    if (bar) {
        bar.style.display = 'none';
        bar.innerHTML = '';
    }
    const msg = document.getElementById('message');
    if (msg) msg.style.display = '';
}
window.hideDisambiguationBar = hideDisambiguationBar;

function showDisambiguationModal(startInfo, candidateMoves, onChoose) {
    let bar = document.getElementById('disambiguation-bar');
    if (!bar) {
        const board = document.getElementById('chessboard');
        bar = document.createElement('div');
        bar.id = 'disambiguation-bar';
        bar.className = 'disambiguation-bar';
        if (board && board.parentNode) {
            board.parentNode.insertBefore(bar, board.nextSibling);
        } else {
            document.body.appendChild(bar);
        }
    }

    const isMaelstrom = candidateMoves.some(m => m.targetIsomerNotation);

    if (isMaelstrom) {
        const summitNames = { 'C': 'Cône', 'A': 'Cube', 'K': 'Cube', 'B': 'Sphère' };
        const summitSymbols = { 'C': '▲', 'A': '■', 'K': '■', 'B': '●' };

        let actionsHtml = candidateMoves.map((m, idx) => {
            const isLegal = (m.isLegal !== false);
            const disabledAttr = isLegal ? '' : 'disabled';

            if (m.isUnstack) {
                const summitType = (startInfo.summit ? startInfo.summit.type : startInfo.type) || 'C';
                const summitName = summitNames[summitType] || 'Sommet';
                const sym = summitSymbols[summitType] || '▲';
                const desc = isLegal
                    ? `Le sommet se détache, laissant 2 pièces à l'origine`
                    : `<span style="color:#ef4444; font-weight:bold;">⚠️ Auto-échec interdit</span>`;
                return `
                    <button id="btn-iso-${idx}" class="action-btn unstack-action" ${disabledAttr} title="Dépiler le ${summitName}">
                        <span class="action-icon">${sym}</span>
                        <div class="action-content">
                            <span class="action-title">Dépiler le ${summitName}</span>
                            <span class="action-desc">${desc}</span>
                        </div>
                    </button>
                `;
            }

            const sym = summitSymbols[m.isomerSummitType] || '🌀';
            const name = summitNames[m.isomerSummitType] || m.isomerSummitType;
            const not = (typeof formatFormulaNotation === 'function')
                ? formatFormulaNotation(m.targetIsomerNotation || '')
                : (m.targetIsomerNotation || '');
            const desc = isLegal
                ? (m.desc || `${m.isomerSummitType === 'C' ? 'Attaque Cubes (■) | Couvre Sphères (●)' : (m.isomerSummitType === 'A' || m.isomerSummitType === 'K') ? 'Attaque Sphères (●) | Couvre Cônes (▲)' : 'Attaque Cônes (▲) | Couvre Cubes (■)'}`)
                : `<span style="color:#ef4444; font-weight:bold;">⚠️ Auto-échec interdit</span>`;

            return `
                <button id="btn-iso-${idx}" class="action-btn maelstrom-action" ${disabledAttr} title="${isLegal ? 'Transmuter en ' + not : 'Coup illégal (Roi en prise)'}">
                    <span class="action-icon">${sym}</span>
                    <div class="action-content">
                        <span class="action-title">${name} au sommet ${not}</span>
                        <span class="action-desc">${desc}</span>
                    </div>
                </button>
            `;
        }).join('');

        actionsHtml += `<button id="btn-cancel-modal" class="action-btn cancel-action" title="Annuler le déplacement">✕</button>`;

        const fmtHeaderStack = (typeof formatFormulaNotation === 'function')
            ? formatFormulaNotation(startInfo.stackNotation || '')
            : (startInfo.stackNotation || '');
        const headerTitle = `<span>⚜️</span> Mue Stationnaire de l'Imago ${fmtHeaderStack}`;
        const headerSub = `L'Imago s'immobilise pour réorganiser ses couches (consomme 1 tempo) :`;

        bar.innerHTML = `
            <div class="disambiguation-header">
                <span class="disambiguation-title">${headerTitle}</span>
                <span class="disambiguation-sub">${headerSub}</span>
            </div>
            <div class="disambiguation-actions">
                ${actionsHtml}
            </div>
        `;

        bar.style.display = 'flex';
        const msg = document.getElementById('message');
        if (msg) msg.style.display = 'none';

        candidateMoves.forEach((m, idx) => {
            const btn = document.getElementById(`btn-iso-${idx}`);
            if (btn && m.isLegal !== false) {
                btn.onclick = () => {
                    hideDisambiguationBar();
                    onChoose(m);
                };
            }
        });

        const cancelBtn = document.getElementById('btn-cancel-modal');
        if (cancelBtn) {
            cancelBtn.onclick = () => {
                hideDisambiguationBar();
                if (typeof selectedSquare !== 'undefined') {
                    selectedSquare = null;
                    if (typeof updateUI === 'function') updateUI();
                }
            };
        }

        return;
    }

    const summitType = (startInfo.summit ? startInfo.summit.type : startInfo.type) || 'C';
    const summitNames = { 'C': 'Cône', 'A': 'Cube', 'K': 'Cube', 'B': 'Sphère' };
    const summitSymbols = { 'C': '▲', 'A': '■', 'K': '■', 'B': '●' };
    const summitName = summitNames[summitType] || 'Sommet';
    const summitSymbol = summitSymbols[summitType] || '▲';

    const blocMove = candidateMoves.find(m => !m.isUnstack && !m.isDoubleUnstack);
    const unstackMove = candidateMoves.find(m => m.isUnstack && !m.isDoubleUnstack);
    const doubleUnstackMoves = candidateMoves.filter(m => m.isDoubleUnstack);
    const availableTacticalMoves = [blocMove, unstackMove, ...doubleUnstackMoves].filter(Boolean);
    if (availableTacticalMoves.length === 1) {
        onChoose(availableTacticalMoves[0]);
        return;
    }

    const isImago = !!startInfo.isImago;
    const isLocuste = (startInfo.height === 3 && !startInfo.isImago);
    const fmtModalStack = (typeof formatFormulaNotation === 'function') ? formatFormulaNotation(startInfo.stackNotation || '') : (startInfo.stackNotation || '');
    const title = isImago
        ? `<span>⚜️</span> Mobilisation de l'Imago ${fmtModalStack}`
        : (isLocuste
            ? `<span>🦂</span> Mobilisation du Locuste ${fmtModalStack}`
            : `<span>📦</span> Mobilisation de la pile ${fmtModalStack}`);
    const blocText = isImago
        ? `Déplacer l'Imago en bloc`
        : (isLocuste ? `Actionner le Locuste en bloc` : `Déplacer la pile en bloc`);
    const blocDesc = isImago
        ? `Les 3 pièces se déplacent solidairement`
        : (isLocuste
            ? `Le sommet emporte la triple pile et ses otages`
            : `Le sommet transporte la pile (${startInfo.height} pièces)`);

    let doubleUnstackBtnHtml = '';
    doubleUnstackMoves.forEach((doubleUnstackMove, dIdx) => {
        const midCoord = (typeof getDoubleUnstackMidCoord === 'function' && typeof numericalBoard !== 'undefined')
            ? getDoubleUnstackMidCoord(doubleUnstackMove.startR, doubleUnstackMove.startC, doubleUnstackMove.endR, doubleUnstackMove.endC, numericalBoard, doubleUnstackMove)
            : null;
        const endAlg = (typeof coordToAlg === 'function') ? coordToAlg(doubleUnstackMove.endR, doubleUnstackMove.endC) : '';
        const midAlg = (midCoord && typeof coordToAlg === 'function') ? coordToAlg(midCoord.r, midCoord.c) : '';
        const rawTopLetter = startInfo.summit ? (startInfo.summit.color === 'White' ? startInfo.summit.type.toUpperCase() : startInfo.summit.type.toLowerCase()) : '';
        const topLetter = (typeof formatFormulaNotation === 'function') ? formatFormulaNotation(rawTopLetter) : rawTopLetter;
        const midLayer = (startInfo.stack && startInfo.stack.length >= 2) ? startInfo.stack[1] : null;
        const rawMidLetter = midLayer ? (midLayer.color === 'White' ? midLayer.type.toUpperCase() : midLayer.type.toLowerCase()) : '';
        const midLetter = (typeof formatFormulaNotation === 'function') ? formatFormulaNotation(rawMidLetter) : rawMidLetter;
        const midName = midLayer ? (summitNames[midLayer.type] || 'Étage') : 'Étage';
        const midSymbol = midLayer ? (summitSymbols[midLayer.type] || '■') : '■';
        const endTarget = (typeof decodePiece === 'function' && typeof numericalBoard !== 'undefined') ? decodePiece(numericalBoard[doubleUnstackMove.endR][doubleUnstackMove.endC]) : null;
        const midTarget = (midCoord && typeof decodePiece === 'function' && typeof numericalBoard !== 'undefined') ? decodePiece(numericalBoard[midCoord.r][midCoord.c]) : null;
        const sAct = (typeof getPieceInteractionType === 'function' && startInfo.summit && endTarget) ? getPieceInteractionType(startInfo.summit, endTarget, startInfo.summit.color) : 'move';
        const mirrorTag = doubleUnstackMove.isMirrorDouble ? ' 🪞 Miroir K4' : '';

        let doubleTitle = `Double pas Protée${mirrorTag} (≡ ${topLetter}.${endAlg} , ${midLetter}.${midAlg})`;
        let doubleDesc = `${summitName} en ${endAlg} et ${midName} en ${midAlg}${doubleUnstackMove.isMirrorDouble ? ' (rebond sur mur K4)' : ' (base sur place)'}`;
        let doubleBg = doubleUnstackMove.isMirrorDouble ? 'linear-gradient(135deg, #0e7490, #06b6d4)' : 'linear-gradient(135deg, #004d40, #00bfa5)';

        if (sAct === 'capture') {
            const endTargetStr = (typeof formatPieceTargetNotation === 'function') ? formatPieceTargetNotation(endTarget) : endAlg;
            const midTargetStr = (typeof formatPieceTargetNotation === 'function' && midTarget) ? formatPieceTargetNotation(midTarget) : midAlg;
            doubleTitle = `Double capture Hydre${mirrorTag} (≡ x ${endTargetStr}.${endAlg} , x ${midTargetStr}.${midAlg})`;
            doubleDesc = `Double morsure de l'Hydre : captures en ${endAlg} et ${midAlg}${doubleUnstackMove.isMirrorDouble ? ' (rebond K4)' : ''}`;
            doubleBg = 'linear-gradient(135deg, #880e4f, #d32f2f)';
        } else if (sAct === 'cover') {
            const endTargetStr = (typeof formatPieceTargetNotation === 'function') ? formatPieceTargetNotation(endTarget) : endAlg;
            const midTargetStr = (typeof formatPieceTargetNotation === 'function' && midTarget) ? formatPieceTargetNotation(midTarget) : midAlg;
            doubleTitle = `Double bouclier Gorgone${mirrorTag} (≡ | ${endTargetStr}.${endAlg} , | ${midTargetStr}.${midAlg})`;
            doubleDesc = `Double pétrification de Méduse : recouvrements en ${endAlg} et ${midAlg}${doubleUnstackMove.isMirrorDouble ? ' (rebond K4)' : ''}`;
            doubleBg = 'linear-gradient(135deg, #1a237e, #303f9f)';
        }

        doubleUnstackBtnHtml += `
            <button id="btn-move-double-unstack-${dIdx}" class="action-btn unstack-action" style="background: ${doubleBg}; color: #fff; font-weight: bold;">
                <span class="action-icon">${doubleUnstackMove.isMirrorDouble ? '🪞' : ''}${summitSymbol}${midSymbol}</span>
                <div class="action-content">
                    <span class="action-title">${doubleTitle}</span>
                    <span class="action-desc">${doubleDesc}</span>
                </div>
            </button>
        `;
    });
    bar.innerHTML = `
        <div class="disambiguation-header">
            <span class="disambiguation-title">${title}</span>
            <span class="disambiguation-sub">Choisissez l'intention tactique :</span>
        </div>
        <div class="disambiguation-actions">
            <button id="btn-move-bloc" class="action-btn imago-bloc-action" style="${blocMove ? '' : 'display:none; '}background: linear-gradient(135deg, #b8860b, #ffd700); color: #000; font-weight: bold;">
                <span class="action-icon">${isImago ? '⚜️' : (isLocuste ? '🦂' : '📦')}</span>
                <div class="action-content">
                    <span class="action-title">${blocText}</span>
                    <span class="action-desc">${blocDesc}</span>
                </div>
            </button>
            <button id="btn-move-unstack" class="action-btn unstack-action" style="${unstackMove ? '' : 'display:none;'}">
                <span class="action-icon">${summitSymbol}</span>
                <div class="action-content">
                    <span class="action-title">Dépiler le ${summitName}</span>
                    <span class="action-desc">Le sommet se détache, laissant ${startInfo.height - 1} pièce(s) à l'origine</span>
                </div>
            </button>
            ${doubleUnstackBtnHtml}
            <button id="btn-cancel-modal" class="action-btn cancel-action" title="Annuler le déplacement">✕</button>
        </div>
    `;

    bar.style.display = 'flex';
    const msg = document.getElementById('message');
    if (msg) msg.style.display = 'none';

    document.getElementById('btn-move-bloc').onclick = () => {
        hideDisambiguationBar();
        if (blocMove) onChoose(blocMove);
    };

    document.getElementById('btn-move-unstack').onclick = () => {
        hideDisambiguationBar();
        if (unstackMove) onChoose(unstackMove);
    };

    doubleUnstackMoves.forEach((dm, dIdx) => {
        const btnDouble = document.getElementById(`btn-move-double-unstack-${dIdx}`);
        if (btnDouble) {
            btnDouble.onclick = () => {
                hideDisambiguationBar();
                onChoose(dm);
            };
        }
    });
    document.getElementById('btn-cancel-modal').onclick = () => {
        hideDisambiguationBar();
        if (typeof selectedSquare !== 'undefined') {
            selectedSquare = null;
            if (typeof updateUI === 'function') updateUI();
        }
    };
}

window.showDisambiguationModal = showDisambiguationModal;

// Synchronisation dynamique de la hauteur de l'historique calée au bas de main-controls
function syncHistoryPanelHeight() {
    const mainControls = document.getElementById('main-controls');
    const historyPanel = document.querySelector('.history-panel');
    if (!mainControls || !historyPanel) return;

    // Mesurer la position actuelle
    const mainRect = mainControls.getBoundingClientRect();
    const panelRect = historyPanel.getBoundingClientRect();
    const targetHeight = Math.round(mainRect.bottom - panelRect.top);

    if (targetHeight > 120) {
        historyPanel.style.height = `${targetHeight}px`;
        historyPanel.style.maxHeight = `${targetHeight}px`;
        historyPanel.style.flex = '0 0 auto';
    }
}
window.syncHistoryPanelHeight = syncHistoryPanelHeight;

window.addEventListener('resize', syncHistoryPanelHeight);
window.addEventListener('load', () => {
    setTimeout(syncHistoryPanelHeight, 50);
});

document.addEventListener('DOMContentLoaded', () => {
    setTimeout(syncHistoryPanelHeight, 50);
    if (typeof initMirrorK4Mode === 'function') initMirrorK4Mode();
    if (typeof initMetaRefractoryMode === 'function') initMetaRefractoryMode();
    const synopticImg = document.querySelector('.synoptic-img');
    if (synopticImg) {
        if (synopticImg.complete) {
            syncHistoryPanelHeight();
        } else {
            synopticImg.addEventListener('load', syncHistoryPanelHeight);
        }
    }
});

if (typeof ResizeObserver !== 'undefined') {
    const centerPanel = document.querySelector('.center-panel');
    if (centerPanel) {
        const ro = new ResizeObserver(() => {
            syncHistoryPanelHeight();
        });
        ro.observe(centerPanel);
    }
}

// --- MODULE DESIGN : RATIO D'OR DES PILES (1.000 -> 0.618 -> 0.382) ---
function toggleStackRatio() {
    const isClassic = document.body.classList.toggle('classic-stacks');
    localStorage.setItem('triagon_stack_ratio', isClassic ? 'classic' : 'golden');
    const btn = document.getElementById('btnToggleRatio');
    if (btn) {
        btn.innerHTML = isClassic ? '📦' : '⚜️ Φ';
        btn.title = isClassic
            ? "Affichage des piles : Classique (44.7% / 23.7%). Cliquez pour passer au Nombre d'or (Φ 61.8% / 38.2%)."
            : "Affichage des piles : Nombre d'or (Φ 61.8% / 38.2%). Cliquez pour passer au Classique (44.7% / 23.7%).";
    }
    const msg = document.getElementById('message');
    if (msg) {
        msg.innerHTML = isClassic
            ? `<span style="color:#b39ddb;">📦 Mode Piles Classique actif (44.7% / 23.7%)</span>`
            : `<span style="color:#ffd700; font-weight:bold;">⚜️ Mode Piles Ratio d'Or actif (Φ 61.8% / 38.2%)</span>`;
        setTimeout(() => { if (typeof updateUI === 'function') updateUI(); }, 2200);
    }
}
window.toggleStackRatio = toggleStackRatio;

function loadGoldenRatioTestPosition() {

    // const fen = "K(C(b))1B(K)1b(k)/K(c(b))1K(C)1k(c)1/K(c(B))1C(B)1c(b)1k(c(B))/C(b(K))1B(K(C))1b(k(c))1k(C(B))c(B(k))/C(B(k))1C(B(K))1c(b(k))1k(C(b))c(b(K))b(k(C))/C(b(k))1K(C(B))1k(c(b))1c(B(K))b(K(c))/B(K(c))1B(k)1b(K)1b(K(C))/B(k(C))1C(b)1c(B)1/B(k(c))1K(c)1k(C) w - ?-? 16! 5";
    const fen = "A(C(b))1B(A)1b(a)/A(c(b))1A(C)1a(c)1/A(c(B))1C(B)1c(b)1a(c(B))/C(b(A))1B(A(C))1b(a(c))1a(C(B))c(B(a))/C(B(a))AC(B(A))1c(b(a))aa(C(b))c(b(A))b(a(C))/C(b(a))CA(C(B))1a(c(b))cc(B(A))b(A(c))/B(A(c))BB(a)1b(A)bb(A(C))/B(a(C))1C(b)1c(B)1/B(a(c))1A(c)1a(C) w - ?-? 17! 5";

    const fenInput = document.getElementById('fenInput');
    if (fenInput) fenInput.value = fen;
    const importBtn = document.getElementById('importFenBtn');
    if (importBtn) {
        importBtn.click();
    }
    const msg = document.getElementById('message');
    if (msg) {
        msg.innerHTML = `<span style="color:#ffd700; font-weight:bold;">⚜️ Échiquier de test des 36 Piles chargé (Dégression Dorée Φ)</span>`;
    }
}
window.loadGoldenRatioTestPosition = loadGoldenRatioTestPosition;
window.renderScoreboard = renderScoreboard;

// Initialiser l'état au démarrage
document.addEventListener('DOMContentLoaded', () => {
    const saved = localStorage.getItem('triagon_stack_ratio');
    if (saved === 'classic') {
        document.body.classList.add('classic-stacks');
        const btn = document.getElementById('btnToggleRatio');
        if (btn) {
            btn.innerHTML = '📦';
            btn.title = "Affichage des piles : Classique. Cliquez pour activer le Nombre d'or (Φ).";
        }
    }
    updateNotationModeButton();
    if (typeof initChaosMode === 'function') initChaosMode();
});

// --- MODULE STRATÉGIQUE : MODE FANTASQUE / CHAOS MESURÉ (33% d'improvisation à ±35 cp) ---
window.chaosModeActive = false;

function initChaosMode() {
    const saved = localStorage.getItem('triagon_chaos_mode');
    window.chaosModeActive = (saved === 'true');
    updateChaosButtonUI();
}

function updateChaosButtonUI() {
    const btn = document.getElementById('btnChaosMode');
    if (!btn) return;
    if (window.chaosModeActive) {
        btn.classList.add('btn-chaos-active');
        btn.title = "Mode Fantasque (Chaos mesuré) : ACTIF (33% d'improvisation raisonnée parmi les coups candidats à ±35 cp). Cliquez pour désactiver.";
    } else {
        btn.classList.remove('btn-chaos-active');
        btn.title = "Mode Fantasque (Chaos mesuré) : INACTIF (Moteur strictement optimal). Cliquez pour activer (33% d'improvisation raisonnée à ±35 cp).";
    }
}

function toggleChaosMode() {
    window.chaosModeActive = !window.chaosModeActive;
    localStorage.setItem('triagon_chaos_mode', window.chaosModeActive ? 'true' : 'false');
    updateChaosButtonUI();
    const msg = document.getElementById('message');
    if (msg) {
        msg.innerHTML = window.chaosModeActive
            ? `<span style="color:#e040fb; font-weight:bold;">🎲 Mode Fantasque ACTIF</span> <span style="color:#ffd700;">(33% d'improvisation raisonnée à ±35 cp)</span>`
            : `<span style="color:#b39ddb;">⚖️ Mode Strict ACTIF (Calcul logique optimal 100%)</span>`;
        setTimeout(() => { if (typeof updateUI === 'function') updateUI(); }, 2200);
    }
}
window.initChaosMode = initChaosMode;
window.updateChaosButtonUI = updateChaosButtonUI;
window.toggleChaosMode = toggleChaosMode;

// --- RÈGLE OFFICIELLE : MUR MIROIR HEXAGONAL K4 (PERMANENT) ---
function initMirrorK4Mode() {
    window.mirrorK4Enabled = true;
    if (typeof wasmClient !== 'undefined' && wasmClient && typeof wasmClient.setMirrorK4 === 'function') {
        wasmClient.setMirrorK4(true);
    }
}
window.initMirrorK4Mode = initMirrorK4Mode;

// --- RÈGLE OFFICIELLE : REPOS COMPENSATEUR DE MÉTAMORPHOSE (PÉRIODE RÉFRACTAIRE µ) ---
function initMetaRefractoryMode() {
    window.metaRefractoryEnabled = (localStorage.getItem('triagon_meta_refractory') !== 'false');
    if (typeof wasmClient !== 'undefined' && wasmClient && typeof wasmClient.setMetaRefractory === 'function') {
        wasmClient.setMetaRefractory(window.metaRefractoryEnabled);
    }
    updateMetaRefractoryButtonUI();
}

function updateMetaRefractoryButtonUI() {
    const btn = document.getElementById('btnMetaRefractory');
    if (!btn) return;
    if (window.metaRefractoryEnabled) {
        btn.classList.add('btn-mirror-k4-active');
        btn.title = "Repos compensateur de métamorphose (Règle officielle µ) : ACTIF. Un Imago qui vient de muer doit attendre 1 tour avant de muer de nouveau. Cliquez pour désactiver.";
    } else {
        btn.classList.remove('btn-mirror-k4-active');
        btn.title = "Repos compensateur de métamorphose (Règle officielle µ) : INACTIF (mode historique sans repos). Cliquez pour réactiver.";
    }
}

function toggleMetaRefractoryMode() {
    window.metaRefractoryEnabled = !window.metaRefractoryEnabled;
    localStorage.setItem('triagon_meta_refractory', window.metaRefractoryEnabled ? 'true' : 'false');
    if (typeof wasmClient !== 'undefined' && wasmClient) {
        if (typeof wasmClient.setMetaRefractory === 'function') wasmClient.setMetaRefractory(window.metaRefractoryEnabled);
        if (typeof wasmClient.clearTT === 'function') wasmClient.clearTT();
    }
    updateMetaRefractoryButtonUI();
    if (typeof updateUI === 'function') updateUI();
    const msg = document.getElementById('message');
    if (msg) {
        msg.innerHTML = window.metaRefractoryEnabled
            ? `<span style="color:#ffab40; font-weight:bold;">🧬 Repos compensateur µ ACTIF</span> <span style="color:#ffe0b2;">(Un Imago ne peut muer deux tours de suite)</span>`
            : `<span style="color:#b39ddb;">🛑 Repos compensateur µ INACTIF (Métamorphoses consécutives autorisées)</span>`;
        setTimeout(() => { if (typeof updateUI === 'function') updateUI(); }, 2500);
    }
}
window.initMetaRefractoryMode = initMetaRefractoryMode;
window.updateMetaRefractoryButtonUI = updateMetaRefractoryButtonUI;
window.toggleMetaRefractoryMode = toggleMetaRefractoryMode;

// --- MODULE DESIGN : NOTATION DE L'HISTORIQUE (Glyphes Géométriques □ △ ○ vs Lettres PVO) ---
function getNotationMode() {
    return localStorage.getItem('triagon_notation_mode') || 'glyphs';
}

function updateNotationModeButton() {
    const mode = getNotationMode();
    const btn = document.getElementById('btnToggleNotation');
    if (btn) {
        if (mode === 'glyphs') {
            btn.innerHTML = '⚜️ Glyphes (□△○)';
            btn.title = "Mode actif : Glyphes Géométriques (□ △ ○). Cliquer pour basculer en Lettres PVO (P, V, O).";
        } else {
            btn.innerHTML = '🔤 Lettres (PVO)';
            btn.title = "Mode actif : Lettres PVO (P, V, O). Cliquer pour basculer en Glyphes Géométriques (□ △ ○).";
        }
    }
}

function toggleNotationMode() {
    const currentMode = getNotationMode();
    const newMode = (currentMode === 'glyphs') ? 'pvo' : 'glyphs';
    localStorage.setItem('triagon_notation_mode', newMode);
    updateNotationModeButton();

    const msg = document.getElementById('message');
    if (msg) {
        msg.innerHTML = (newMode === 'glyphs')
            ? `<span style="color:#ffd700; font-weight:bold;">⚜️ Notation : Glyphes Géométriques (□ △ ○)</span>`
            : `<span style="color:#69f0ae; font-weight:bold;">🔤 Notation : Lettres Triagôn (P, V, O)</span>`;
        setTimeout(() => { if (typeof updateUI === 'function') updateUI(); }, 2000);
    }

    // 1. Synchronisation dynamique du bandeau FEN
    if (typeof syncFenInputDisplay === 'function') {
        syncFenInputDisplay();
    } else if (typeof window !== 'undefined' && typeof window.syncFenInputDisplay === 'function') {
        window.syncFenInputDisplay();
    }

    // 2. Mise à jour de l'historique des coups
    if (typeof gameHistory !== 'undefined') {
        const comments = (typeof window !== 'undefined' && window.gameComments) || {};
        const moveTimes = (typeof window !== 'undefined' && window.gameMoveTimes) || [];
        const activeIdx = (typeof replayState !== 'undefined' && replayState.active) ? (replayState.currentIndex - 1) : -1;
        renderHistory(gameHistory, comments, moveTimes, activeIdx);
    }

    // 3. Mise à jour du panel d'Emprise Gorgone G* et Protée R* (pour basculer Acb <-> □▲●)
    if (typeof updateGorgonDetailsPanel === 'function') {
        updateGorgonDetailsPanel();
    } else if (typeof window !== 'undefined' && typeof window.updateGorgonDetailsPanel === 'function') {
        window.updateGorgonDetailsPanel();
    }
}
window.getNotationMode = getNotationMode;
window.toggleNotationMode = toggleNotationMode;
window.updateNotationModeButton = updateNotationModeButton;

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { renderBoard, renderHistory, createAureoleElement, renderScoreboard, updateGorgonDetailsPanel, previewGorgonPanel, resetGorgonPreview, toggleGorgonPanelPin, toggleGorgonPanelCollapse, toggleAutopsyViewMode, getNotationMode, toggleNotationMode, updateNotationModeButton, toggleChaosMode, initChaosMode, updateChaosButtonUI };
}
