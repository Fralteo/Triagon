// Game Constants
const DEFAULT_NDTM = 5;
const TYPE_WEIGHTS = { 'C': 1, 'B': 2, 'A': 3, 'K': 3, 'O': 4, '-': 0 };
const TYPE_CODES = { 1: 'C', 2: 'B', 3: 'A', 4: 'O', 0: '-' };

const RULES = {
    'A': { capture: 'B', cover: 'C', exchange: 'A' },
    'B': { capture: 'C', cover: 'A', exchange: 'B' },
    'C': { capture: 'A', cover: 'B', exchange: 'C' },
    'K': { capture: 'B', cover: 'C', exchange: 'A' }, // Alias rétrocompatible
    'O': { capture: null, cover: null, exchange: 'ALL' }
};

const INITIAL_BOARD_LAYOUT = [
    ["0000", "0000", "0000", "0000", "0000"],
    ["0000", "0000", "0000", "0000", "0000", "0000"],
    ["0000", "0000", "0000", "0000", "0000", "0000", "0000"],
    ["0000", "0000", "0000", "0000", "0000", "0000", "0000", "0000"],
    ["0000", "0000", "0000", "0000", "0000", "0000", "0000", "0000", "0000"],
    ["0000", "0000", "0000", "0000", "0000", "0000", "0000", "0000"],
    ["0000", "0000", "0000", "0000", "0000", "0000", "0000"],
    ["0000", "0000", "0000", "0000", "0000", "0000"],
    ["0000", "0000", "0000", "0000", "0000"]
];if (typeof module !== 'undefined' && module.exports) {
    module.exports = { DEFAULT_NDTM, TYPE_WEIGHTS, TYPE_CODES, RULES, INITIAL_BOARD_LAYOUT };
}
