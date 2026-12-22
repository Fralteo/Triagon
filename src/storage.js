// Storage and FEN helpers
if (typeof module !== 'undefined') {
    if (typeof TYPE_CODES === 'undefined') try { Object.assign(globalThis, require('./constants.js')); } catch (e) {}
    try { Object.assign(globalThis, require('./board.js')); } catch (e) {}
}

const SAVE_KEY = 'hexatrium_saves_v1';

function coordToAlg(r, c) {
    const colLetters = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'];
    return `${colLetters[c]}${9 - r}`;
}

function algToCoord(alg) {
    if (!alg || alg.length < 2) return null;
    const colLetters = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'];
    const c = colLetters.indexOf(alg[0].toLowerCase());
    const r = 9 - parseInt(alg.substring(1));
    return { r, c };
}

function generateFEN(board, pTurn, currentKo, pGameMode, pGameActive, pPlayerStatus, pNdtm, pOmniCount, pPassCount, pInitialCount, pMetaState) {
    const b = board || (typeof numericalBoard !== 'undefined' ? numericalBoard : (typeof window !== 'undefined' ? window.numericalBoard : null));
    const t = pTurn || (typeof turn !== 'undefined' ? turn : (typeof window !== 'undefined' ? window.turn : 'White'));
    const ko = (currentKo !== undefined) ? currentKo : (typeof window !== 'undefined' ? window.koState : null);
    const n = pNdtm || (typeof window !== 'undefined' && window.ndtm ? window.ndtm : (typeof ndtm !== 'undefined' ? ndtm : (typeof DEFAULT_NDTM !== 'undefined' ? DEFAULT_NDTM : 5)));
    const oc = pOmniCount !== undefined ? pOmniCount : (typeof window !== 'undefined' ? (window.omniSwapSequenceCount || 0) : 0);
    const pc = pPassCount !== undefined ? pPassCount : (typeof window !== 'undefined' ? (window.consecutivePassCount || 0) : 0);

    let fen = "";
    for (let r = 0; r < b.length; r++) {
        let emptyCount = 0;
        for (let c = 0; c < b[r].length; c++) {
            const code = b[r][c];
            if (!code || String(code) === "0000" || String(code) === "000000") {
                emptyCount++;
            } else {
                if (emptyCount > 0) { fen += emptyCount; emptyCount = 0; }
                const info = decodePiece(code);
                let char = (info.type === 'O') ? 'O' : info.pieceCode;
                if (info.height === 3 && info.middle && info.base) {
                    char = `${info.pieceCode}(${info.middle.char}(${info.base.char}))`;
                } else if (info.height === 2 && info.middle) {
                    char = `${info.pieceCode}(${info.middle.char})`;
                }
                fen += char;
            }
        }
        if (emptyCount > 0) fen += emptyCount;
        if (r < b.length - 1) fen += "/";
    }

    const turnChar = (t === 'White' ? 'w' : 'b');
    fen += ` ${turnChar}`;
    fen += ko ? ` ${coordToAlg(ko.r1, ko.c1)}-${coordToAlg(ko.r2, ko.c2)}` : " -";
    
    // Score Result (Dual 0-0, 1/2-1/2, 1-0, etc.)
    let score = "0-0";

    const active = (pGameActive !== undefined) ? pGameActive : (typeof gameActive !== 'undefined' ? gameActive : true);
    const result = (typeof gameResult !== 'undefined') ? gameResult : null;
    const statuses = pPlayerStatus || (typeof playerStatus !== 'undefined' ? playerStatus : null);

    if ((active || !result || result === 'null') && statuses) {
        const sW = (statuses['White'] === 'Alive') ? "?" : "0";
        const sB = (statuses['Black'] === 'Alive') ? "?" : "0";
        score = `${sW}-${sB}`;
    } else {
        if (result === 'Draw') {
            score = "1/2-1/2";
        } else if (result === 'WhiteWins') {
            score = "1-0";
        } else if (result === 'BlackWins') {
            score = "0-1";
        }
    }
    fen += ` ${score}`;

    // Repos compensateur de métamorphose (m-recent-prev, ex: m-b6-? ou m-b3-b6)
    const meta = (pMetaState !== undefined) ? pMetaState : (typeof window !== 'undefined' ? window.metaState : null);
    const metaOn = (typeof isMetaRefractoryEnabled === 'function') ? isMetaRefractoryEnabled() : true;
    if (metaOn && meta && (meta.recent || meta.prev)) {
        const rStr = meta.recent ? coordToAlg(meta.recent.r, meta.recent.c) : '?';
        const pStr = meta.prev ? coordToAlg(meta.prev.r, meta.prev.c) : '?';
        fen += ` m-${rStr}-${pStr}`;
    }

    // Initial Inventory (N!)
    let initCount = 0;
    
    if (pInitialCount !== undefined && pInitialCount !== null) {
        initCount = pInitialCount;
    } else if (typeof window !== 'undefined' && window.initialInventory && window.initialInventory['White']) {
         initCount = window.initialInventory['White']['C'] || 0;
    }
    if (initCount > 0) { 
        fen += ` ${initCount}!`;
    }

    fen += ` ${n}`;
    if (oc > 0 || pc > 0) fen += ` |O${oc}|P${pc}`;
    return fen;
}

function parseFEN(fenStr) {
    if (!fenStr || typeof fenStr !== 'string') return null;
    if (typeof convertFenToCanonical === 'function') {
        fenStr = convertFenToCanonical(fenStr);
    } else if (typeof window !== 'undefined' && typeof window.convertFenToCanonical === 'function') {
        fenStr = window.convertFenToCanonical(fenStr);
    }
    const parts = fenStr.trim().split(/\s+/);
    if (parts.length < 1) return null;
    const boardRows = parts[0].split('/');
    const board = [];
    for (let r = 0; r < 9; r++) {
        const rowStr = boardRows[r];
        const rowData = [];
        let i = 0;
        while (i < rowStr.length) {
            const char = rowStr[i];
            if (!isNaN(parseInt(char))) {
                const count = parseInt(char);
                for (let k = 0; k < count; k++) rowData.push("000000");
                i++;
            } else if (char === '[') {
                // Bracketed stack notation: [C|B|K] or [c|b|k]
                let endIdx = rowStr.indexOf(']', i);
                if (endIdx === -1) endIdx = rowStr.length;
                const inner = rowStr.slice(i + 1, endIdx);
                let tokens = inner.split(/[|,-]/).filter(s => s.length > 0); if (tokens.length === 1 && inner.length >= 2 && !inner.includes('|') && !inner.includes(',') && !inner.includes('-')) tokens = inner.split('');
                if (tokens.length >= 3) {
                    const baseCode = createPieceCode(tokens[2]);
                    const midCode = createPieceCode(tokens[1], baseCode);
                    const topCode = createPieceCode(tokens[0], midCode);
                    rowData.push(topCode);
                } else if (tokens.length === 2) {
                    const baseCode = createPieceCode(tokens[1]);
                    const topCode = createPieceCode(tokens[0], baseCode);
                    rowData.push(topCode);
                } else if (tokens.length === 1) {
                    rowData.push(createPieceCode(tokens[0]));
                }
                i = endIdx + 1;
            } else {
                let topChar = char;
                if (topChar === 'S' || topChar === 's') topChar = 'O';
                i++;
                if (i < rowStr.length && rowStr[i] === '(') {
                    let parenDepth = 0;
                    let parenContent = '';
                    while (i < rowStr.length) {
                        if (rowStr[i] === '(') {
                            parenDepth++;
                            if (parenDepth > 1) parenContent += '(';
                        } else if (rowStr[i] === ')') {
                            parenDepth--;
                            if (parenDepth === 0) { i++; break; }
                            parenContent += ')';
                        } else {
                            parenContent += rowStr[i];
                        }
                        i++;
                    }
                    if (parenContent.includes('(')) {
                        const midChar = parenContent.slice(0, parenContent.indexOf('('));
                        const baseChar = parenContent.slice(parenContent.indexOf('(') + 1, parenContent.indexOf(')'));
                        const baseCode = createPieceCode(baseChar);
                        const midCode = createPieceCode(midChar, baseCode);
                        rowData.push(createPieceCode(topChar, midCode));
                    } else {
                        const midChar = parenContent.replace(/[()]/g, '');
                        const midCode = createPieceCode(midChar);
                        rowData.push(createPieceCode(topChar, midCode));
                    }
                } else {
                    rowData.push(createPieceCode(topChar));
                }
            }
        }
        board.push(rowData);
    }
    const turnChar = (parts[1] && parts[1][0]) ? parts[1][0].toLowerCase() : 'w';
    const turn = (turnChar === 'b' ? 'Black' : 'White');
    
    // Parse KO (part 2)
    let ko = null;
    if (parts[2] && parts[2] !== '-') {
        const koParts = parts[2].split('-');
        if (koParts.length === 2) {
            const p1 = algToCoord(koParts[0]);
            const p2 = algToCoord(koParts[1]);
            if (p1 && p2) ko = { r1: p1.r, c1: p1.c, r2: p2.r, c2: p2.c };
        }
    }

    const score = parts[3] || "0-0";
    let ndtm = DEFAULT_NDTM;
    let omniCount = 0;
    let passCount = 0;
    let initialCount = null;

    const numericArgs = [];
    
    // ROBUST FEN PARAMETER PARSING
    // 1. Initial Inventory (N! or N°)
    const initMatch = fenStr.match(/(\d+)[!°]/);
    if (initMatch) {
         initialCount = parseInt(initMatch[1]);
    }

    // 2. Omni/Pass (|O...|P...)
    const omniPassMatch = fenStr.match(/\|O(\d+)\|P(\d+)/);
    if (omniPassMatch) {
         omniCount = parseInt(omniPassMatch[1]);
         passCount = parseInt(omniPassMatch[2]);
    }

    // 2b. Repos compensateur de métamorphose (m-recent-prev ou µ-recent-prev, vide = ? ou ∅)
    let meta = null;
    const metaMatch = fenStr.match(/(?:^|\s)[mµ]-([a-i][1-9]|[?∅])-([a-i][1-9]|[?∅])(?=\s|$)/i);
    if (metaMatch) {
        const rTok = metaMatch[1];
        const pTok = metaMatch[2];
        const recent = (rTok !== '?' && rTok !== '∅') ? algToCoord(rTok) : null;
        const prev = (pTok !== '?' && pTok !== '∅') ? algToCoord(pTok) : null;
        if (recent || prev) {
            meta = { recent, prev };
        }
    }

    // 3. NDTM (Last standalone number)
    // We scan parts reversed, find first standalone number that is NOT init/omni
    // But be careful: 2! is NOT a standalone number. 2 is.
    // Also skip Ko (-) and Score (?-?) and Turn (w)
    // Actually, just find the LAST integer in the string that is NOT strictly preceded by '*' or '|' or followed by '!' or '°'.
    // Or just check numericArgs.
    // Let's stick to numericArgs but FILTER out known special formats manually just in case.
    
    // Simplified Logic: Scan numericArgs for PLAIN numbers.
    // We already populate numericArgs with parseInt(p.replace(/[!°]/g...)).
    // If '2!' was added, it's there.
    // But we know '2!' is Initial.
    // So any REMAINING number is NDTM.
    
    // Better strategy:
    // If we found 'initMatch', we know Initial is set.
    // NDTM is the *other* number.
    // If 'numericArgs' has 2 numbers: [Init, NDTM] (in FEN order 2! 2) OR [NDTM, Init] (2 2!)?
    // Convention: NDTM is always present (standard). Init is optional extension.
    // Standard FEN: `... w - 0-0 6`. (1 number). That's NDTM.
    // Extended FEN: `... w - 0-0 6! 6`. (2 numbers).
    // So if 2 numbers found, and one had '!', that one is Init. The other is NDTM.
    // If both no '!', then ambiguous? (First is Init?).
    // Let's trust the Regex for Init.
    
    // Scan numericArgs again cleanly
    let plainNumbers = [];
    for (let j = 4; j < parts.length; j++) {
        const p = parts[j];
        if (p.includes('!') || p.includes('°')) continue; // Handled by regex
        if (p.startsWith('*')) continue;
        if (p.startsWith('|')) continue;
        if (/^[mµ]-/i.test(p)) continue;
        
        let val = parseInt(p);
        if (!isNaN(val)) plainNumbers.push(val);
    }
    
    let moveNumber = 1;
    if (plainNumbers.length >= 2) {
        ndtm = plainNumbers[0];
        moveNumber = plainNumbers[1];
    } else if (plainNumbers.length === 1) {
        ndtm = plainNumbers[0];
    }
    
    console.log("[FEN] NumericArgs:", numericArgs, "Plain:", plainNumbers, "NDTM:", ndtm, "Initial:", initialCount, "MoveNumber:", moveNumber);
    return { board, turn, ndtm, omniCount, passCount, score, ko, meta, initialCount, moveNumber };
}

function updateFenNDTM(fenStr, newNdtm) {
    if (!fenStr) return fenStr;
    const parts = fenStr.trim().split(/\s+/);
    if (parts.length < 4) return fenStr;
    
    let ndtmIdx = -1;
    for (let j = 4; j < parts.length; j++) {
        const p = parts[j];
        if (p.includes('!') || p.includes('°') || p.startsWith('*') || p.startsWith('|')) continue;
        if (!isNaN(parseInt(p, 10))) {
            ndtmIdx = j;
            break;
        }
    }
    
    if (ndtmIdx !== -1) {
        parts[ndtmIdx] = String(newNdtm);
    } else {
        let insertIdx = parts.length;
        for (let j = 4; j < parts.length; j++) {
            if (parts[j].startsWith('|')) {
                insertIdx = j;
                break;
            }
        }
        parts.splice(insertIdx, 0, String(newNdtm));
    }
    return parts.join(' ');
}

function getSaves() {
    const raw = localStorage.getItem(SAVE_KEY);
    try {
        return raw ? JSON.parse(raw) : [];
    } catch (e) {
        console.error("Erreur lecture sauvegarde", e);
        return [];
    }
}

function saveSaves(saves) {
    try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(saves));
    } catch (e) {
        console.warn("[Storage] Quota localStorage dépassé, élagage automatique des anciennes sauvegardes du cache interne...", e);
        // Si le quota de 5 Mo de localStorage est saturé :
        // Conserver les 15 sauvegardes les plus récentes pour libérer l'espace immédiatement
        try {
            const pruned = saves.slice(0, 15);
            localStorage.setItem(SAVE_KEY, JSON.stringify(pruned));
        } catch (e2) {
            try {
                const miniPruned = saves.slice(0, 5);
                localStorage.setItem(SAVE_KEY, JSON.stringify(miniPruned));
            } catch (e3) {
                console.error("[Storage] Impossible d'écrire dans localStorage même après élagage:", e3);
            }
        }
    }
    if (typeof renderSaveList === 'function') renderSaveList();
}

// --- Custom Directory Storage via File System Access API & IndexedDB ---
let customSaveDirectoryHandle = null;

function openDirectoryDB() {
    return new Promise((resolve) => {
        if (typeof indexedDB === 'undefined') return resolve(null);
        try {
            const req = indexedDB.open('HexaTriumDirDB', 1);
            req.onupgradeneeded = (e) => {
                const db = e.target.result;
                if (!db.objectStoreNames.contains('handles')) {
                    db.createObjectStore('handles');
                }
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => resolve(null);
        } catch (e) {
            resolve(null);
        }
    });
}

async function getStoredDirectoryHandle() {
    try {
        const db = await openDirectoryDB();
        if (!db) return null;
        return new Promise((resolve) => {
            const tx = db.transaction('handles', 'readonly');
            const store = tx.objectStore('handles');
            const req = store.get('customSaveDir');
            req.onsuccess = () => resolve(req.result || null);
            req.onerror = () => resolve(null);
        });
    } catch (e) {
        return null;
    }
}

async function storeDirectoryHandle(handle) {
    try {
        const db = await openDirectoryDB();
        if (!db) return false;
        return new Promise((resolve) => {
            const tx = db.transaction('handles', 'readwrite');
            const store = tx.objectStore('handles');
            if (handle) {
                store.put(handle, 'customSaveDir');
            } else {
                store.delete('customSaveDir');
            }
            tx.oncomplete = () => resolve(true);
            tx.onerror = () => resolve(false);
        });
    } catch (e) {
        return false;
    }
}

async function initCustomDirectory() {
    if (typeof window === 'undefined') return;
    if (!customSaveDirectoryHandle) {
        customSaveDirectoryHandle = await getStoredDirectoryHandle();
    }
    let permStatus = 'granted';
    if (customSaveDirectoryHandle && customSaveDirectoryHandle.queryPermission) {
        try {
            permStatus = await customSaveDirectoryHandle.queryPermission({ mode: 'readwrite' });
        } catch (e) {
            permStatus = 'prompt';
        }
    }
    updateCustomFolderUI(customSaveDirectoryHandle ? customSaveDirectoryHandle.name : null, permStatus);
}

function updateCustomFolderUI(dirName, permStatus) {
    const display = document.getElementById('customFolderNameDisplay');
    const resetBtn = document.getElementById('btnResetCustomFolder');
    if (display) {
        if (dirName) {
            if (permStatus === 'prompt') {
                display.innerHTML = `📁 Dossier : <strong>${dirName}</strong> <button type="button" onclick="requestCustomDirectoryAccess()" style="background:#ff9800; border:none; color:white; padding:2px 8px; border-radius:4px; font-size:0.75em; cursor:pointer; margin-left:6px;">🔓 Activer l'accès</button>`;
                display.style.color = '#ffa726';
            } else {
                display.textContent = `📁 Dossier : ${dirName}`;
                display.style.color = '#81c784';
            }
            display.title = `Les sauvegardes (.pgn) sont synchronisées avec : ${dirName}`;
            if (resetBtn) resetBtn.style.display = 'inline-block';
        } else {
            display.textContent = `Emplacement : Dossier par défaut (Téléchargements)`;
            display.style.color = '#bbb';
            display.title = `Emplacement standard géré par votre navigateur`;
            if (resetBtn) resetBtn.style.display = 'none';
        }
    }
}

async function requestCustomDirectoryAccess() {
    if (!customSaveDirectoryHandle) return;
    try {
        const perm = await customSaveDirectoryHandle.requestPermission({ mode: 'readwrite' });
        if (perm === 'granted') {
            updateCustomFolderUI(customSaveDirectoryHandle.name, 'granted');
            if (typeof renderSaveList === 'function') await renderSaveList();
        }
    } catch (e) {
        console.warn("Erreur activation accès dossier:", e);
    }
}

async function getCustomDirectoryFiles() {
    if (!customSaveDirectoryHandle) return [];
    try {
        let perm = 'granted';
        if (customSaveDirectoryHandle.queryPermission) {
            perm = await customSaveDirectoryHandle.queryPermission({ mode: 'read' });
            if (perm !== 'granted' && customSaveDirectoryHandle.requestPermission) {
                perm = await customSaveDirectoryHandle.requestPermission({ mode: 'read' });
            }
        }
        if (perm !== 'granted') return [];

        const files = [];
        for await (const entry of customSaveDirectoryHandle.values()) {
            if (entry.kind === 'file') {
                const lower = entry.name.toLowerCase();
                if (lower.endsWith('.pgn') || lower.endsWith('.txt')) {
                    try {
                        const fileObj = await entry.getFile();
                        files.push({
                            name: entry.name,
                            handle: entry,
                            lastModified: fileObj.lastModified,
                            size: fileObj.size
                        });
                    } catch (e) {
                        files.push({
                            name: entry.name,
                            handle: entry,
                            lastModified: Date.now(),
                            size: 0
                        });
                    }
                }
            }
        }
        // Trier les plus récents en premier
        files.sort((a, b) => b.lastModified - a.lastModified);
        return files;
    } catch (e) {
        console.warn("[Storage] Impossible de lire le dossier personnalisé:", e);
        return [];
    }
}

async function readCustomDirectoryFile(fileName) {
    if (!customSaveDirectoryHandle) return null;
    try {
        const fileHandle = await customSaveDirectoryHandle.getFileHandle(fileName);
        const file = await fileHandle.getFile();
        return await file.text();
    } catch (e) {
        console.error("Erreur lecture fichier:", fileName, e);
        alert("Impossible de lire le fichier : " + fileName);
        return null;
    }
}

async function deleteCustomDirectoryFile(fileName) {
    if (!customSaveDirectoryHandle) return false;
    try {
        await customSaveDirectoryHandle.removeEntry(fileName);
        return true;
    } catch (e) {
        console.error("Erreur suppression fichier:", fileName, e);
        alert("Impossible de supprimer le fichier : " + fileName);
        return false;
    }
}

async function chooseCustomSaveDirectory() {
    if (typeof window === 'undefined' || !window.showDirectoryPicker) {
        alert(
            "📁 Accès direct aux dossiers :\n\n" +
            "Votre navigateur restreint la sélection automatique de dossier sur le protocole local file:///\n\n" +
            "Pour choisir librement votre dossier de sauvegarde :\n" +
            "1. Ouvrez les Paramètres de votre navigateur (Edge/Chrome) > Téléchargements.\n" +
            "2. Cochez : « Toujours me demander où enregistrer chaque fichier ».\n" +
            "3. Vous pourrez ainsi pointer vers le dossier de votre choix à chaque enregistrement !"
        );
        return;
    }

    try {
        const handle = await window.showDirectoryPicker({
            mode: 'readwrite',
            startIn: 'documents'
        });

        if (handle) {
            let perm = 'granted';
            if (handle.requestPermission) {
                perm = await handle.requestPermission({ mode: 'readwrite' });
            }
            if (perm === 'granted') {
                customSaveDirectoryHandle = handle;
                await storeDirectoryHandle(handle);
                updateCustomFolderUI(handle.name, 'granted');
                if (typeof renderSaveList === 'function') await renderSaveList();
                alert(`📁 Dossier sélectionné avec succès :\n"${handle.name}"\n\nVos parties sont maintenant synchronisées avec ce dossier !`);
            }
        }
    } catch (err) {
        if (err.name !== 'AbortError') {
            console.warn("Erreur sélection dossier:", err);
            alert("Impossible d'accéder à ce dossier : " + err.message);
        }
    }
}

async function resetCustomSaveDirectory() {
    customSaveDirectoryHandle = null;
    await storeDirectoryHandle(null);
    updateCustomFolderUI(null);
    if (typeof renderSaveList === 'function') await renderSaveList();
    alert("L'emplacement de sauvegarde a été réinitialisé vers le dossier par défaut de votre navigateur.");
}

async function downloadFile(content, fileName) {
    // 0. Écriture directe dans le dossier personnalisé si défini par l'utilisateur
    if (customSaveDirectoryHandle) {
        try {
            let perm = 'granted';
            if (customSaveDirectoryHandle.queryPermission) {
                perm = await customSaveDirectoryHandle.queryPermission({ mode: 'readwrite' });
                if (perm !== 'granted' && customSaveDirectoryHandle.requestPermission) {
                    perm = await customSaveDirectoryHandle.requestPermission({ mode: 'readwrite' });
                }
            }
            if (perm === 'granted') {
                const fileHandle = await customSaveDirectoryHandle.getFileHandle(fileName, { create: true });
                const writable = await fileHandle.createWritable();
                await writable.write(content);
                await writable.close();
                console.log(`[Storage] Fichier écrit directement dans ${customSaveDirectoryHandle.name}/${fileName}`);
                alert(`📁 Export réussi !\n\nLe fichier a été enregistré directement dans votre dossier :\n"${customSaveDirectoryHandle.name}/${fileName}"`);
                return true;
            }
        } catch (err) {
            console.warn("[Storage] Échec écriture dans dossier personnalisé, repli :", err);
        }
    }

    // 1. Tenter l'API moderne File System Access (propose un "Enregistrer sous")
    if (window.showSaveFilePicker) {
        try {
            const isPgn = fileName.endsWith('.pgn');
            const handle = await window.showSaveFilePicker({
                suggestedName: fileName,
                types: [{
                    description: isPgn ? 'Partie Trium (.pgn)' : 'Partie Trium (.txt)',
                    accept: isPgn 
                        ? { 'text/plain': ['.pgn', '.txt'] } 
                        : { 'text/plain': ['.txt', '.pgn'] },
                }],
            });
            const writable = await handle.createWritable();
            await writable.write(content);
            await writable.close();
            return true;
        } catch (err) {
            if (err.name === 'AbortError') return false; // L'utilisateur a annulé
            console.warn("Échec showSaveFilePicker, repli sur méthode classique:", err);
        }
    }

    // 2. Méthode classique (téléchargement auto) en cas d'échec ou d'absence de l'API
    try {
        const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
            if (typeof document !== 'undefined') document.body.removeChild(a);
            if (typeof window !== 'undefined' && window.URL) window.URL.revokeObjectURL(url);
        }, 100);
        return true;
    } catch (e) {
        console.error("Erreur téléchargement classique:", e);
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(content);
            alert("Téléchargement bloqué par le navigateur. Le contenu PGN a été copié dans le presse-papier !");
        }
        return false;
    }
}

if (typeof window !== 'undefined') {
    window.generateFEN = generateFEN;
    window.parseFEN = parseFEN;
    window.updateFenNDTM = updateFenNDTM;
    window.coordToAlg = coordToAlg;
    window.algToCoord = algToCoord;
    window.getSaves = getSaves;
    window.saveSaves = saveSaves;
    window.downloadFile = downloadFile;
    window.chooseCustomSaveDirectory = chooseCustomSaveDirectory;
    window.resetCustomSaveDirectory = resetCustomSaveDirectory;
    window.initCustomDirectory = initCustomDirectory;
    window.getCustomDirectoryFiles = getCustomDirectoryFiles;
    window.readCustomDirectoryFile = readCustomDirectoryFile;
    window.deleteCustomDirectoryFile = deleteCustomDirectoryFile;
    window.requestCustomDirectoryAccess = requestCustomDirectoryAccess;
    window.getCustomSaveDirectoryHandle = () => customSaveDirectoryHandle;
    window.addEventListener('DOMContentLoaded', initCustomDirectory);
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        generateFEN, parseFEN, updateFenNDTM, getSaves, saveSaves, downloadFile,
        coordToAlg, algToCoord,
        chooseCustomSaveDirectory, resetCustomSaveDirectory, initCustomDirectory,
        getCustomDirectoryFiles, readCustomDirectoryFile, deleteCustomDirectoryFile,
        requestCustomDirectoryAccess
    };
}
