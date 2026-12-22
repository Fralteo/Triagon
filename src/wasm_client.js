
class WasmClient {
    constructor() {
        this.ready = false;
        this.module = null;
        this.nativeRustPort = null;
        this.scriptId = 'wasm-core-script';
        this.wasmVersion = '20261222-petrif-ui-v1';
        this.wasmPath = `src/wasm/hexatrium_core.js?v=${this.wasmVersion}`;

        // Constants Mapping (Must match project.h)
        // White=1, Black=2, Grey=3, None=0
        this.COLOR_MAP = { 'White': 1, 'Black': 2, 'Grey': 3, 'None': 0 };
        this.TYPE_MAP = { 'C': 1, 'B': 2, 'A': 3, 'K': 3, 'O': 5, '-': 0 };
        this.factoryName = 'createHexatrium';
    }

    _rustPost(path, body = '') {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', `http://127.0.0.1:${this.nativeRustPort}${path}`, false);
        xhr.setRequestHeader('Content-Type', 'text/plain; charset=utf-8');
        xhr.send(body);
        return xhr.responseText;
    }

    async init() {
        if (this.ready) return true;

        // Détection automatique du moteur natif Rust (TRIAGÔN Desktop / Tauri)
        if (typeof window !== 'undefined' && window.__TRIAGON_RUST_PORT__) {
            try {
                this.nativeRustPort = window.__TRIAGON_RUST_PORT__;
                const pong = this._rustPost('/ping');
                if (pong === 'ok') {
                    this.ready = true;
                    this.module = { _wasm_evaluate_move: true, _isNativeRust: true };
                    console.log(`[RustNative] Moteur triagon-core actif en natif sur 127.0.0.1:${this.nativeRustPort} !`);
                    return true;
                }
            } catch (e) {
                console.warn('[RustNative] Repli vers WASM :', e);
                this.nativeRustPort = null;
            }
        }

        return new Promise((resolve, reject) => {
            if (typeof window[this.factoryName] === 'function') {
                this.initModule(resolve, reject);
                return;
            }
            // 1. Inject Script if not present
            if (!document.getElementById(this.scriptId)) {
                const script = document.createElement('script');
                script.id = this.scriptId;
                script.src = this.wasmPath;
                script.onload = () => {
                    this.initModule(resolve, reject);
                };
                script.onerror = (e) => reject("Failed to load Wasm script: " + e);
                document.body.appendChild(script);
            } else {
                this.initModule(resolve, reject);
            }
        });
    }

    initModule(resolve, reject) {
        // Check if Factory Function exists
        // Since EXPORT_NAME="createHexatrium"
        if (typeof window[this.factoryName] === 'function') {
            console.log(`[WasmClient] Factory ${this.factoryName} found. Instantiating...`);
            window[this.factoryName]({
                locateFile: (file) => `src/wasm/${file}?v=${this.wasmVersion}`
            }).then(instance => {
                this.module = instance;
                this.ready = true;
                console.log("[WasmClient] Module Instantiated & Ready.");
                try { this.module._wasm_init(); } catch (e) { console.error("Init Error:", e); }
                resolve(true);
            }).catch(e => {
                console.error("[WasmClient] Instantiation Failed:", e);
                reject(e);
            });
        } else {
            // Fallback for non-modular or loading delay?
            // Poll for factory
            let attempts = 0;
            const check = () => {
                attempts++;
                if (typeof window[this.factoryName] === 'function') {
                    this.initModule(resolve, reject);
                } else {
                    if (attempts > 50) { reject("Timeout waiting for Factory " + this.factoryName); return; }
                    setTimeout(check, 50);
                }
            };
            check();
        }
    }

    // --- API ---

    translateColor(cStr) {
        return this.COLOR_MAP[cStr] !== undefined ? this.COLOR_MAP[cStr] : 3;
    }

    translateType(tStr) {
        return this.TYPE_MAP[tStr] !== undefined ? this.TYPE_MAP[tStr] : 0;
    }

    // Sync JS Board state to C/Rust memory
    sync(board, captured, turn) {
        if (!this.ready) return;

        if (this.nativeRustPort) {
            try {
                const ndtm = window.ndtm || 5;
                const mirror = (typeof isMirrorK4Enabled === 'function' ? isMirrorK4Enabled() : true) ? 1 : 0;
                const metaRef = (typeof isMetaRefractoryEnabled === 'function' ? isMetaRefractoryEnabled() : true) ? 1 : 0;
                const ko = (window.koState && typeof window.koState === 'object')
                    ? `${window.koState.r1 ?? -1},${window.koState.c1 ?? -1},${window.koState.r2 ?? -1},${window.koState.c2 ?? -1}`
                    : `-1,-1,-1,-1`;
                const ms = window.metaState;
                const ml = `${ms && ms.recent ? ms.recent.r : -1},${ms && ms.recent ? ms.recent.c : -1},${ms && ms.prev ? ms.prev.r : -1},${ms && ms.prev ? ms.prev.c : -1}`;
                const bLoss = (captured && captured['Black']) || {};
                const wLoss = (captured && captured['White']) || {};
                const capStr = [
                    bLoss['C'] || 0, (bLoss['A'] ?? bLoss['K'] ?? 0), bLoss['B'] || 0,
                    wLoss['C'] || 0, (wLoss['A'] ?? wLoss['K'] ?? 0), wLoss['B'] || 0
                ].join(',');
                const cells = [];
                for (let r = 0; r < board.length; r++) {
                    for (let c = 0; c < board[r].length; c++) {
                        const cellCode = board[r][c];
                        if (!cellCode || cellCode === '0000') continue;
                        const info = decodePiece(cellCode);
                        if (!info || info.type === '-') continue;
                        const topC = this.translateColor(info.summit ? info.summit.color : info.color);
                        const topT = this.translateType(info.summit ? info.summit.type : info.type);
                        const midC = info.middle ? this.translateColor(info.middle.color) : 0;
                        const midT = info.middle ? this.translateType(info.middle.type) : 0;
                        const baseC = info.base ? this.translateColor(info.base.color) : 0;
                        const baseT = info.base ? this.translateType(info.base.type) : 0;
                        cells.push(`${r},${c},${baseC},${baseT},${midC},${midT},${topC},${topT}`);
                    }
                }
                this._rustPost('/sync', `${ndtm}|${mirror}|${metaRef}|${ko}|${ml}|${capStr}|${cells.join(';')}`);
                return;
            } catch (e) {
                console.error('[RustNative] Sync Failed:', e);
                throw e;
            }
        }

        try {
            // Reset Board
            this.module._wasm_init();

            // 1. Sync Board cells
            for (let r = 0; r < board.length; r++) {
                for (let c = 0; c < board[r].length; c++) {
                    const cellCode = board[r][c];
                    if (!cellCode || cellCode === '0000') continue;

                    const info = decodePiece(cellCode);
                    if (!info || info.type === '-') continue;

                    let topC = 0, topT = 0;
                    let midC = 0, midT = 0;
                    let baseC = 0, baseT = 0;

                    if (info.summit) {
                        topC = this.translateColor(info.summit.color);
                        topT = this.translateType(info.summit.type);
                    } else {
                        topC = this.translateColor(info.color);
                        topT = this.translateType(info.type);
                    }

                    if (info.middle) {
                        midC = this.translateColor(info.middle.color);
                        midT = this.translateType(info.middle.type);
                    }

                    if (info.base) {
                        baseC = this.translateColor(info.base.color);
                        baseT = this.translateType(info.base.type);
                    }

                    if (this.module._wasm_set_cell_3) {
                        this.module._wasm_set_cell_3(r, c, baseC, baseT, midC, midT, topC, topT);
                    } else {
                        this.module._wasm_set_full_cell(r, c, topC, topT, midC, midT);
                    }
                }
            }

            // 2. Sync Captured
            try {
                if (captured) {
                    // In JS, captured[color] stores LOSSES of that color.
                    // In C, state->captured[color] stores PRISONERS held by that color (opponent's losses).
                    const syncMap = [
                        { cIdx: this.translateColor('White'), inv: captured['Black'] || {} },
                        { cIdx: this.translateColor('Black'), inv: captured['White'] || {} }
                    ];
                    syncMap.forEach(entry => {
                        ['C', 'B', 'A', 'O'].forEach(tStr => {
                            const count = (entry.inv[tStr] !== undefined) ? entry.inv[tStr] : (entry.inv['K'] || 0);
                            const tIdx = this.translateType(tStr);
                            this.module._wasm_set_captured(entry.cIdx, tIdx, count);
                        });
                    });
                }
            } catch (e) { console.error("Wasm SetCaptured Failed", e); }

            // 3. Sync NDTM
            try {
                const ndtm = window.ndtm || 5;
                if (this.module._wasm_set_ndtm) {
                    this.module._wasm_set_ndtm(ndtm);
                }
            } catch (e) { console.error("Wasm SetNDTM Failed", e); }

            // 4. Sync Ko State
            try {
                let r1 = -1, c1 = -1, r2 = -1, c2 = -1;
                if (window.koState && typeof window.koState === 'object') {
                    r1 = (window.koState.r1 !== undefined) ? window.koState.r1 : -1;
                    c1 = (window.koState.c1 !== undefined) ? window.koState.c1 : -1;
                    r2 = (window.koState.r2 !== undefined) ? window.koState.r2 : -1;
                    c2 = (window.koState.c2 !== undefined) ? window.koState.c2 : -1;
                }

                if (this.module._wasm_set_ko) {
                    this.module._wasm_set_ko(r1 | 0, c1 | 0, r2 | 0, c2 | 0);
                } else {
                    console.warn("_wasm_set_ko missing");
                }
            } catch (e) { console.error("Wasm SetKo Failed", e); }

            // 5. Sync Meta Refractory Lock (m-recent-prev)
            try {
                let rr = -1, rc = -1, pr = -1, pc = -1;
                if (window.metaState && typeof window.metaState === 'object') {
                    if (window.metaState.recent) {
                        rr = window.metaState.recent.r | 0;
                        rc = window.metaState.recent.c | 0;
                    }
                    if (window.metaState.prev) {
                        pr = window.metaState.prev.r | 0;
                        pc = window.metaState.prev.c | 0;
                    }
                }
                if (this.module._wasm_set_meta_lock) {
                    this.module._wasm_set_meta_lock(rr, rc, pr, pc);
                }
                if (this.module._wasm_set_meta_refractory) {
                    const metaOn = (typeof isMetaRefractoryEnabled === 'function') ? isMetaRefractoryEnabled() : true;
                    this.module._wasm_set_meta_refractory(metaOn ? 1 : 0);
                }
            } catch (e) { console.error("Wasm SetMetaLock Failed", e); }
        } catch (e) {
            console.error("[WasmClient] Sync Failed:", e);
            throw e; // Propagate to ai.js to trigger fallback
        }
    }

    // --- WRAPPERS ---

    // Returns { startR, startC, endR, endC } or null
    getBestMove(colorStr, depth) {
        if (!this.ready) return null;

        let packed, depthReached;
        const cIdx = this.translateColor(colorStr);
        if (this.nativeRustPort) {
            const resp = this._rustPost('/best', `${cIdx},${depth | 0}`).split(',');
            packed = parseInt(resp[0], 10) | 0;
            depthReached = parseInt(resp[1], 10) || depth;
        } else {
            if (this.module._wasm_set_mirror_k4) {
                const mirrorOn = (typeof isMirrorK4Enabled === 'function') ? isMirrorK4Enabled() : true;
                this.module._wasm_set_mirror_k4(mirrorOn ? 1 : 0);
            }
            if (this.module._wasm_set_meta_refractory) {
                const metaOn = (typeof isMetaRefractoryEnabled === 'function') ? isMetaRefractoryEnabled() : true;
                this.module._wasm_set_meta_refractory(metaOn ? 1 : 0);
            }
            packed = this.module._wasm_get_best_move(cIdx, depth);
            depthReached = this.module._wasm_get_last_depth ? this.module._wasm_get_last_depth() : depth;
        }

        // Check for Mate (-1) or Stalemate (-2) reported by Wasm/Rust
        const signedPacked = packed | 0;
        if (signedPacked === -1) {
            return { isMate: true };
        }
        if (signedPacked === -2) {
            return { isStalemate: true };
        }

        const startR = (packed >> 12) & 0xF;
        const startC = (packed >> 8) & 0xF;
        const endR = (packed >> 4) & 0xF;
        const endC = packed & 0xF;
        const isBloc = ((packed >> 16) & 1) === 1;
        const isomer = (packed >> 17) & 3;
        const isDoubleUnstack = ((packed >> 19) & 1) === 1;
        const isMirrorDouble = ((packed >> 28) & 1) === 1;
        const midR = isMirrorDouble ? ((packed >> 24) & 0xF) : undefined;
        const midC = isMirrorDouble ? ((packed >> 20) & 0xF) : undefined;

        if (startR === 0 && startC === 0 && endR === 0 && endC === 0) return null; // No move

        console.log(`[${this.nativeRustPort ? 'RustNative' : 'Wasm'}] Profondeur atteinte : ${depthReached}/${depth}`);
        return { startR, startC, endR, endC, isBloc, isomer, isDoubleUnstack, isMirrorDouble, midR, midC, depthReached };
    }

    canReach(r1, c1, r2, c2) {
        if (!this.ready) return false;
        if (this.nativeRustPort) {
            return this._rustPost('/can_reach', `${r1 | 0},${c1 | 0},${r2 | 0},${c2 | 0}`) === '1';
        }
        return this.module._wasm_can_reach(r1, c1, r2, c2) === 1;
    }

    getPieceScore(r, c) {
        if (!this.ready) return 0;
        if (this.nativeRustPort) {
            return parseInt(this._rustPost('/piece_score', `${r | 0},${c | 0}`), 10) || 0;
        }
        if (!this.module._wasm_get_piece_score) return 0;
        return this.module._wasm_get_piece_score(r, c);
    }

    evaluateMove(colorStr, depth, move) {
        if (!this.ready || !this.module) return null;
        const cIdx = this.translateColor(colorStr);
        const startR = move.startR | 0;
        const startC = move.startC | 0;
        const endR = move.endR | 0;
        const endC = move.endC | 0;
        const isUnstack = move.isDoubleUnstack ? 2 : (move.isUnstack ? 1 : 0);
        let isomer = -1;
        if (move.targetIsomerNumCode) {
            const iso = (move.targetIsomerNotation || '').replace(/[\[\]]/g, '').toUpperCase(); if (iso === 'ACB' || iso === 'KCB') isomer = 1;
            else if (iso === 'BAC' || iso === 'BKC') isomer = 2;
            else isomer = 0;
        } else if (move.isomer !== undefined && move.isomer !== null) {
            isomer = move.isomer | 0;
        }
        const midR = (move.isDoubleUnstack && move.midR !== undefined && move.midR !== null) ? (move.midR | 0) : -1;
        const midC = (move.isDoubleUnstack && move.midC !== undefined && move.midC !== null) ? (move.midC | 0) : -1;
        if (this.nativeRustPort) {
            return parseInt(this._rustPost('/eval_move', `${cIdx},${depth | 0},${startR},${startC},${endR},${endC},${isUnstack},${isomer},${midR},${midC}`), 10);
        }
        if (!this.module._wasm_evaluate_move) return null;
        if (this.module._wasm_set_mirror_k4) {
            const mirrorOn = (typeof isMirrorK4Enabled === 'function') ? isMirrorK4Enabled() : true;
            this.module._wasm_set_mirror_k4(mirrorOn ? 1 : 0);
        }
        if (this.module._wasm_set_meta_refractory) {
            const metaOn = (typeof isMetaRefractoryEnabled === 'function') ? isMetaRefractoryEnabled() : true;
            this.module._wasm_set_meta_refractory(metaOn ? 1 : 0);
        }
        return this.module._wasm_evaluate_move(cIdx, depth | 0, startR, startC, endR, endC, isUnstack, isomer, midR, midC);
    }

    clearTT() {
        if (!this.ready) return;
        if (this.nativeRustPort) {
            this._rustPost('/clear_tt');
            return;
        }
        if (!this.module || !this.module._wasm_clear_tt) return;
        this.module._wasm_clear_tt();
    }

    setMetaRefractory(enabled) {
        if (!this.ready || !this.module || !this.module._wasm_set_meta_refractory) return;
        this.module._wasm_set_meta_refractory(enabled ? 1 : 0);
    }
}

// Global Export
if (typeof window !== 'undefined') window.WasmClient = WasmClient;
if (typeof module !== 'undefined') module.exports = WasmClient;
