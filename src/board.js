// Hexagonal Geometry and Piece Decoding
if (typeof module !== 'undefined' && typeof TYPE_CODES === 'undefined') {
    try { Object.assign(globalThis, require('./constants.js')); } catch (e) {}
}

function decodePiece(code) {
    try {
        if (!code || code === '0000' || code === '000000') {
            return {
                numCode: "000000", pieceCode: '-', color: null, type: '-', 
                height: 0, stack: [], stackNotation: '-',
                isCovering: false, coveredType: '-', isCovered: false, 
                isCoveredByOwn: false, bottomColor: null, isWhite: false,
                isStack: false, isImago: false, isParasite: false,
                summit: null, middle: null, base: null
            };
        }

        const codeStr = String(code).padStart(4, '0').padEnd(6, '0');

        // --- Niveau 3 : Sommet (Actif) ---
        const c3 = codeStr[0];
        const t3 = parseInt(codeStr[1]) || 0;
        const typeSommet = TYPE_CODES[t3] || '-';
        if (typeSommet === '-') {
            return {
                numCode: "000000", pieceCode: '-', color: null, type: '-', 
                height: 0, stack: [], stackNotation: '-',
                isCovering: false, coveredType: '-', isCovered: false, 
                isCoveredByOwn: false, bottomColor: null, isWhite: false,
                isStack: false, isImago: false, isParasite: false,
                summit: null, middle: null, base: null
            };
        }

        const isWhite = (c3 === '1' && typeSommet !== 'O');
        const colorSommet = (typeSommet === 'O') ? null : (isWhite ? 'White' : 'Black');
        const pieceCodeSommet = (typeSommet === 'O') ? 'O' : (isWhite ? typeSommet : typeSommet.toLowerCase());

        // --- Niveau 2 : Étage intermédiaire ---
        const c2 = codeStr[2];
        const t2 = parseInt(codeStr[3]) || 0;
        const typeMilieu = TYPE_CODES[t2] || '-';
        const hasMilieu = (t2 !== 0 && typeMilieu !== '-');
        const colorMilieu = hasMilieu ? (c2 === '1' ? 'White' : 'Black') : null;
        const pieceCodeMilieu = hasMilieu ? (colorMilieu === 'White' ? typeMilieu : typeMilieu.toLowerCase()) : null;

        // --- Niveau 1 : Base ---
        const c1 = codeStr[4];
        const t1 = parseInt(codeStr[5]) || 0;
        const typeBase = TYPE_CODES[t1] || '-';
        const hasBase = (t1 !== 0 && typeBase !== '-');
        const colorBase = hasBase ? (c1 === '1' ? 'White' : 'Black') : null;
        const pieceCodeBase = hasBase ? (colorBase === 'White' ? typeBase : typeBase.toLowerCase()) : null;

        // Calcul de la hauteur et du tableau de pile
        let height = 1;
        const stack = [{ color: colorSommet, type: typeSommet, char: pieceCodeSommet }];
        let stackNotation = pieceCodeSommet;
        let stackCode = pieceCodeSommet;

        if (hasMilieu) {
            height = 2;
            stack.push({ color: colorMilieu, type: typeMilieu, char: pieceCodeMilieu });
            stackNotation = `${pieceCodeSommet}${pieceCodeMilieu}`;
            stackCode = `${pieceCodeSommet}${pieceCodeMilieu}`;
            if (hasBase) {
                height = 3;
                stack.push({ color: colorBase, type: typeBase, char: pieceCodeBase });
                stackCode = `${pieceCodeSommet}${pieceCodeMilieu}${pieceCodeBase}`;
                const isPureImago = (colorSommet === colorMilieu && colorSommet === colorBase);
                if (isPureImago) {
                    stackNotation = `[${pieceCodeSommet}${pieceCodeMilieu}${pieceCodeBase}]`;
                } else {
                    stackNotation = `${pieceCodeSommet}${pieceCodeMilieu}${pieceCodeBase}`;
                }
            }
        }

        const isImago = (height === 3 && colorSommet === colorMilieu && colorSommet === colorBase);
        const isParasite = (height === 3 && !isImago);
        const isCovered = (height >= 2);
        const coveredType = hasMilieu ? typeMilieu : '-';
        const bottomColor = hasMilieu ? colorMilieu : null;
        const isCoveredByOwn = isCovered && (colorSommet === bottomColor);

        return {
            numCode: codeStr,
            pieceCode: pieceCodeSommet,
            isWhite,
            color: colorSommet,
            type: typeSommet,
            height,
            stack,
            stackNotation,
            stackCode,
            isStack: (height > 1),
            isImago,
            isParasite,
            // Rétrocompatibilité avec le code existant
            isCovering: isCovered,
            coveredType,
            isCovered,
            isCoveredByOwn,
            bottomColor,
            // Niveaux détaillés
            summit: { color: colorSommet, type: typeSommet, char: pieceCodeSommet },
            middle: hasMilieu ? { color: colorMilieu, type: typeMilieu, char: pieceCodeMilieu } : null,
            base: hasBase ? { color: colorBase, type: typeBase, char: pieceCodeBase } : null
        };
    } catch (e) {
        console.error("Error decoding piece:", code, e);
        return {
            numCode: "000000", pieceCode: '-', color: null, type: '-', 
            height: 0, stack: [], stackNotation: '-',
            isCovering: false, coveredType: '-', isCovered: false, 
            isCoveredByOwn: false, bottomColor: null, isWhite: false,
            isStack: false, isImago: false, isParasite: false,
            summit: null, middle: null, base: null
        };
    }
}

function createPieceCode(pieceCodeDessus, numCodeDessous = "000000") {
    let type = 'C';
    let colorVal = 1; // 1=White, 0=Black
    let char = pieceCodeDessus;
    const pvoGlyphMap = { 'P':'A','p':'a','V':'C','v':'c','O':'B','o':'b','□':'A','■':'a','△':'C','▲':'c','○':'B','●':'b','K':'A','k':'a' };
    if (char === 'S' || char === 's') {
        type = 'O';
        colorVal = 0;
    } else {
        const resChar = pvoGlyphMap[char] || char;
        if (['C', 'A', 'B'].includes(resChar)) {
            type = resChar;
            colorVal = 1;
        } else if (['c', 'a', 'b'].includes(resChar)) {
            type = resChar.toUpperCase();
            colorVal = 0;
        } else if (resChar === 'O') {
            type = 'O';
            colorVal = 0;
        } else {
            type = (resChar.toUpperCase() === 'K') ? 'A' : resChar.toUpperCase();
            colorVal = (char === char.toUpperCase() && char !== char.toLowerCase()) ? 1 : 0;
        }
    }

    /*
        type = 'O';
        colorVal = 0; } if (false) {
    } else {
        type = (char === 'K') ? 'A' : char; } if (false) {
        colorVal = 1;
    } else {
        type = (char.toUpperCase() === 'K') ? 'A' : char.toUpperCase(); } if (false) {
        colorVal = 0;
    } else {
        type = char.toUpperCase();
        if (type === 'K') type = 'A';
        colorVal = 1;
    }

    */ const weightDessus = TYPE_WEIGHTS[type] || 0;
    const codeStrDessous = String(numCodeDessous).padStart(4, '0').padEnd(6, '0');

    // Les pièces sous-jacentes glissent d'un niveau (Sommet devient Milieu, Milieu devient Base)
    const c_mid = codeStrDessous[0];
    const t_mid = codeStrDessous[1];
    const c_bot = codeStrDessous[2];
    const t_bot = codeStrDessous[3];

    return `${colorVal}${weightDessus}${c_mid}${t_mid}${c_bot}${t_bot}`;
}

function unstackPieceCode(numCode) {
    const codeStr = String(numCode).padStart(4, '0').padEnd(6, '0');
    const c_mid = codeStr[2];
    const t_mid = codeStr[3];
    const c_bot = codeStr[4];
    const t_bot = codeStr[5];
    if (t_mid === '0') return "000000";
    return `${c_mid}${t_mid}${c_bot}${t_bot}00`;
}

function coordToAlg(r, c) {
    const colLetter = String.fromCharCode(97 + c);
    return `${colLetter}${9 - r}`;
}

function algToCoord(alg) {
    if (!alg || alg.length < 2) return null;
    const col = alg.charCodeAt(0) - 97;
    const row = 9 - parseInt(alg.slice(1));
    return { r: row, c: col };
}

function arrayToCube(row, col) {
    const z = row - 4;
    const x = col - 4 - Math.min(0, z);
    const y = -x - z;
    return { x, y, z };
}

function getHexDistance(r1, c1, r2, c2) {
    const p1 = arrayToCube(r1, c1);
    const p2 = arrayToCube(r2, c2);
    return Math.max(Math.abs(p1.x - p2.x), Math.abs(p1.y - p2.y), Math.abs(p1.z - p2.z));
}

function cubeToArray(x, y, z) {
    const row = z + 4;
    const col = x + 4 + Math.min(0, z);
    return { r: row, c: col };
}

function getRotatedCoords(r, c, orientation) {
    // orientation as an integer 0-5 (0=0°, 1=60°, 2=120°, 3=180°, 4=240°, 5=300°)
    if (!orientation || orientation === 0 || orientation === 'White') return { r, c };
    
    // Map old string orientations if still present in some calls (backward compatibility)
    if (orientation === 'Black') orientation = 2; // 120°
    else if (orientation === 'Black180') orientation = 3; // 180°
    
    const cube = arrayToCube(r, c);
    let newCube = { ...cube };

    const n = parseInt(orientation) % 6;
    if (n === 0) return { r, c };

    // Cube rotation for hex grid: 
    // A 60° rotation is a permutation and sign flip: (x, y, z) -> (-z, -x, -y)
    // Applying this N times:
    for (let i = 0; i < n; i++) {
        const x = newCube.x;
        const y = newCube.y;
        const z = newCube.z;
        newCube.x = -z;
        newCube.y = -x;
        newCube.z = -y;
    }
    
    return cubeToArray(newCube.x, newCube.y, newCube.z);
}

function isValidHex(r, c, board) {
    return r >= 0 && r < board.length && c >= 0 && c < board[r].length;
}

function getNextHexCell(r, c, dir) {
    let nr = r, nc = c;
    switch (dir) {
        case 0: nc++; break;
        case 3: nc--; break;
        case 1: nr++; if (r < 4) nc++; break;
        case 2: nr++; if (r >= 4) nc--; break;
        case 4: nr--; if (r <= 4) nc--; break;
        case 5: nr--; if (r > 4) nc++; break;
    }
    return [nr, nc];
}

/**
 * Formate la représentation de la pièce/pile sur sa case de départ
 * @param {Object} info - Objet issu de decodePiece
 * @param {boolean} isUnstack - Vrai si seul le sommet se détache (dépilement)
 * @returns {string} Notation du départ (ex: 'B', 'kC', '[KCB]', '[K]CB', 'kCb')
 */
function formatPieceStartNotation(info, isUnstack, isDoubleUnstack = false) {
    if (!info || info.type === '-') return '';
    if (info.height === 3 && isDoubleUnstack) {
        const s = info.summit ? info.summit.char : info.pieceCode;
        const m = info.middle ? info.middle.char : '';
        const b = info.base ? info.base.char : '';
        return `[${s}][${m}]${b}`;
    }
    if (!info || info.type === '-') return '';
    if (info.height === 1) {
        return info.pieceCode;
    }
    if (info.height === 2) {
        if (isUnstack) {
            const s = info.summit ? info.summit.char : info.pieceCode;
            const b = (info.stack && info.stack[1]) ? info.stack[1].char : (info.middle ? info.middle.char : (info.base ? info.base.char : ''));
            return `[${s}]${b}`;
        } else {
            return info.stackCode;
        }
    }
    if (info.height === 3) {
        if (info.isImago) {
            if (isUnstack) {
                const s = info.summit ? info.summit.char : info.pieceCode;
                const m = info.middle ? info.middle.char : '';
                const b = info.base ? info.base.char : '';
                return `[${s}]${m}${b}`;
            } else {
                return `[${info.stackCode}]`;
            }
        } else {
            // Parasite / pile triple mixte
            if (isUnstack) {
                const s = info.summit ? info.summit.char : info.pieceCode;
                const m = info.middle ? info.middle.char : '';
                const b = info.base ? info.base.char : '';
                return `[${s}]${m}${b}`;
            } else {
                return info.stackCode;
            }
        }
    }
    return info.pieceCode;
}

/**
 * Formate la représentation de la pièce/pile sur sa case cible (avant le coup)
 * @param {Object} info - Objet issu de decodePiece
 * @param {boolean} isSummitSwap - Vrai s'il s'agit d'un échange standard de sommets (non-OmniSwap)
 * @returns {string} Notation de la cible (ex: 'b', 'kC', '[kcb]', '[k]cb', 'kCb', 'O')
 */
function formatPieceTargetNotation(info, isSummitSwap = false) {
    if (!info || info.type === '-') return '';
    if (info.height === 1) {
        return info.pieceCode;
    }
    if (info.height === 2) {
        if (isSummitSwap) {
            const s = info.summit ? info.summit.char : info.pieceCode;
            const b = (info.stack && info.stack[1]) ? info.stack[1].char : (info.middle ? info.middle.char : (info.base ? info.base.char : ''));
            return `[${s}]${b}`;
        }
        return info.stackCode;
    }
    if (info.height === 3) {
        if (isSummitSwap) {
            const s = info.summit ? info.summit.char : info.pieceCode;
            const m = info.middle ? info.middle.char : '';
            const b = info.base ? info.base.char : '';
            return `[${s}]${m}${b}`;
        }
        if (info.isImago) {
            return `[${info.stackCode}]`;
        } else {
            return info.stackCode;
        }
    }
    return info.pieceCode;
}

function isMirrorK4Enabled() {
    if (typeof window !== 'undefined' && typeof window.mirrorK4Enabled !== 'undefined') {
        return !!window.mirrorK4Enabled;
    }
    return !!(typeof globalThis !== 'undefined' && globalThis.mirrorK4Enabled);
}

function getMirrorReflectedTargets(startR, startC, r1, c1, dir, board) {
    const cOrig = arrayToCube(startR, startC);
    const c1Cube = arrayToCube(r1, c1);
    // Direction vector in cube space
    const dx = c1Cube.x - cOrig.x;
    const dy = c1Cube.y - cOrig.y;
    const dz = c1Cube.z - cOrig.z;
    const c2Cube = { x: c1Cube.x + dx, y: c1Cube.y + dy, z: c1Cube.z + dz };

    const results = [];
    const seen = new Set();
    const pushIfValid = (rx, ry, rz) => {
        const arr = cubeToArray(rx, ry, rz);
        if (!isValidHex(arr.r, arr.c, board)) return;
        if (arr.r === startR && arr.c === startC) return;
        if (arr.r === r1 && arr.c === c1) return;
        const key = `${arr.r},${arr.c}`;
        if (!seen.has(key)) {
            seen.add(key);
            results.push({ r: arr.r, c: arr.c, 0: arr.r, 1: arr.c });
        }
    };

    // 6 plans frontières de la couronne K4 (x=±4, y=±4, z=±4)
    if (c1Cube.z === -4) {
        const z2 = -8 - c2Cube.z;
        const x2 = c2Cube.x + (c2Cube.z - z2) / 2;
        pushIfValid(x2, -x2 - z2, z2);
    }
    if (c1Cube.z === 4) {
        const z2 = 8 - c2Cube.z;
        const x2 = c2Cube.x + (c2Cube.z - z2) / 2;
        pushIfValid(x2, -x2 - z2, z2);
    }
    if (c1Cube.x === -4) {
        const x2 = -8 - c2Cube.x;
        const z2 = c2Cube.z + (c2Cube.x - x2) / 2;
        pushIfValid(x2, -x2 - z2, z2);
    }
    if (c1Cube.x === 4) {
        const x2 = 8 - c2Cube.x;
        const z2 = c2Cube.z + (c2Cube.x - x2) / 2;
        pushIfValid(x2, -x2 - z2, z2);
    }
    if (c1Cube.y === 4) {
        const y2 = 8 - c2Cube.y;
        const x2 = c2Cube.x + (c2Cube.y - y2) / 2;
        pushIfValid(x2, y2, -x2 - y2);
    }
    if (c1Cube.y === -4) {
        const y2 = -8 - c2Cube.y;
        const x2 = c2Cube.x + (c2Cube.y - y2) / 2;
        pushIfValid(x2, y2, -x2 - y2);
    }
    return results;
}

function getDoubleUnstackMidCoord(startR, startC, endR, endC, board, move = null) {
    if (move && move.midR !== undefined && move.midC !== undefined) {
        return { r: move.midR, c: move.midC, 0: move.midR, 1: move.midC };
    }
    for (let dir = 0; dir < 6; dir++) {
        const [r1, c1] = getNextHexCell(startR, startC, dir);
        if (!isValidHex(r1, c1, board)) continue;
        const [r2, c2] = getNextHexCell(r1, c1, dir);
        if (!isValidHex(r2, c2, board)) continue;
        if (endR === r1 && endC === c1) return { r: r2, c: c2, 0: r2, 1: c2 };
        if (endR === r2 && endC === c2) return { r: r1, c: c1, 0: r1, 1: c1 };
    }
    return null;
}

function getPieceInteractionType(piece, targetInfo, playerColor) {
    if (!piece || !targetInfo) return null;
    if (targetInfo.type === '-') return 'move'; // Pas / case vide

    const pType = piece.type;
    const rules = (typeof RULES !== 'undefined' && RULES[pType]) ? RULES[pType] : (globalThis.RULES ? globalThis.RULES[pType] : null);
    if (!rules) return null;

    const areEnemies = (targetInfo.color && targetInfo.color !== playerColor);

    // 1. Capture : cible ennemie et type correspondant au cycle de capture
    const isCapture = areEnemies && (targetInfo.type === rules.capture || (['A','K'].includes(rules.capture) && ['A','K'].includes(targetInfo.type)));
    if (isCapture) return 'capture';

    // 2. Couverture : hauteur < 3 et type correspondant au cycle de recouvrement
    const isCover = (targetInfo.height < 3) && (targetInfo.type === rules.cover || (['A','K'].includes(rules.cover) && ['A','K'].includes(targetInfo.type)));
    if (isCover) return 'cover';

    // 3. Échange : sosie adverse (exclu du double dépilement)
    const isExchange = areEnemies && (targetInfo.type === rules.exchange || (['A','K'].includes(pType) && ['A','K'].includes(targetInfo.type)));
    if (isExchange) return 'exchange';

    return null;
}

function formatDoubleUnstackNotation(startPieceStr, startAlg, startInfo, endR, endC, board, midCoordOverride = null) {
    const startCoord = (typeof algToCoord === 'function') ? algToCoord(startAlg) : null;
    const startR = startCoord ? startCoord.r : -1;
    const startC = startCoord ? startCoord.c : -1;
    const midCoord = midCoordOverride || ((typeof getDoubleUnstackMidCoord === 'function')
        ? getDoubleUnstackMidCoord(startR, startC, endR, endC, board)
        : null);
    const endAlg = (typeof coordToAlg === 'function') ? coordToAlg(endR, endC) : '';
    const midAlg = (midCoord && typeof coordToAlg === 'function') ? coordToAlg(midCoord.r, midCoord.c) : '';

    const topLetter = startInfo.summit ? (startInfo.summit.color === 'White' ? startInfo.summit.type.toUpperCase() : startInfo.summit.type.toLowerCase()) : '';
    const midLayer = (startInfo.stack && startInfo.stack.length >= 2) ? startInfo.stack[1] : null;
    const midLetter = midLayer ? (midLayer.color === 'White' ? midLayer.type.toUpperCase() : midLayer.type.toLowerCase()) : '';

    const endTarget = (endR >= 0 && endC >= 0 && board[endR]) ? decodePiece(board[endR][endC]) : null;
    const midTarget = (midCoord && midCoord.r >= 0 && midCoord.c >= 0 && board[midCoord.r]) ? decodePiece(board[midCoord.r][midCoord.c]) : null;

    const sAct = (startInfo.summit && endTarget) ? getPieceInteractionType(startInfo.summit, endTarget, startInfo.summit.color) : 'move';
    const mAct = (startInfo.middle && midTarget) ? getPieceInteractionType(startInfo.middle, midTarget, startInfo.middle.color) : 'move';

    const endTargetStr = (typeof formatPieceTargetNotation === 'function' && endTarget) ? formatPieceTargetNotation(endTarget) : endAlg;
    const midTargetStr = (typeof formatPieceTargetNotation === 'function' && midTarget) ? formatPieceTargetNotation(midTarget) : midAlg;

    let sPart = `${topLetter}.${endAlg}`;
    if (sAct === 'capture') sPart = `x ${endTargetStr}.${endAlg}`;
    else if (sAct === 'cover') sPart = `| ${endTargetStr}.${endAlg}`;

    let mPart = `${midLetter}.${midAlg}`;
    if (mAct === 'capture') mPart = `x ${midTargetStr}.${midAlg}`;
    else if (mAct === 'cover') mPart = `| ${midTargetStr}.${midAlg}`;
    else if (mAct === 'exchange') mPart = `↔ ${midTargetStr}.${midAlg}`;

    // Indice typographique '*' devant la pièce qui rebondit sur le mur K4
    if (startR >= 0 && midCoord && getHexDistance(startR, startC, endR, endC) === 1 && getHexDistance(startR, startC, midCoord.r, midCoord.c) === 1) {
        const isK4Corner = (rc) => {
            const cb = arrayToCube(rc.r, rc.c);
            let eq4 = 0;
            if (Math.abs(cb.x) === 4) eq4++;
            if (Math.abs(cb.y) === 4) eq4++;
            if (Math.abs(cb.z) === 4) eq4++;
            return eq4 >= 2;
        };
        const endRing = Math.max(Math.abs(arrayToCube(endR, endC).x), Math.abs(arrayToCube(endR, endC).y), Math.abs(arrayToCube(endR, endC).z));
        const midRing = Math.max(Math.abs(arrayToCube(midCoord.r, midCoord.c).x), Math.abs(arrayToCube(midCoord.r, midCoord.c).y), Math.abs(arrayToCube(midCoord.r, midCoord.c).z));
        const endIsBounce = (endRing === 4 && midRing < 4) || (endRing === 4 && midRing === 4 && isK4Corner({ r: endR, c: endC }) && !isK4Corner(midCoord));
        if (endIsBounce) {
            mPart = `*${mPart}`;
        } else {
            sPart = `*${sPart}`;
        }
    }

    return `${startPieceStr}.${startAlg} ≡ ${sPart} , ${mPart}`;
}

if (typeof window !== 'undefined') {
    window.isMirrorK4Enabled = isMirrorK4Enabled;
    window.getMirrorReflectedTargets = getMirrorReflectedTargets;
    window.getDoubleUnstackMidCoord = getDoubleUnstackMidCoord;
    window.formatPieceStartNotation = formatPieceStartNotation;
    window.formatPieceTargetNotation = formatPieceTargetNotation;
    window.getPieceInteractionType = getPieceInteractionType;
    window.formatDoubleUnstackNotation = formatDoubleUnstackNotation;
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        decodePiece, createPieceCode, unstackPieceCode, coordToAlg, algToCoord,
        getHexDistance, arrayToCube, cubeToArray, getRotatedCoords, isValidHex, getNextHexCell,
        isMirrorK4Enabled, getMirrorReflectedTargets,
        formatPieceStartNotation, formatPieceTargetNotation, getDoubleUnstackMidCoord,
        getPieceInteractionType, formatDoubleUnstackNotation
    };
}
