// Connections' real answer is 4 categories (one per difficulty color),
// each with 4 words - not a single word like Wordle's. The admin stores
// the answer exactly as pasted from the source site (e.g. "🟨 Yellow
// Group: SELL: HAWK, MOVE, PEDDLE, VEND" per line, one line per color),
// and this parses + reformats it at display time: drops the "{Color}
// Group:" text (the square itself already carries the color), bolds the
// category name, and converts the ALL-CAPS word list to Title Case.

function titleCaseWord(word) {
    if (!word) return word;
    return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

function titleCasePhrase(phrase) {
    return phrase.split(' ').map(titleCaseWord).join(' ');
}

// Returns an array of { square, category, words } - one per color line -
// or null if nothing recognizable was found (caller falls back to
// whatever it showed before this existed).
export function parseConnectionsAnswer(raw) {
    if (!raw) return null;
    const lines = raw.split('\n').map((l) => l.trim()).filter(Boolean);
    const groups = [];

    for (const line of lines) {
        // e.g. "🟨 Yellow Group: SELL: HAWK, MOVE, PEDDLE, VEND" - the
        // leading emoji is the actual color square, "{ColorName} Group:"
        // is redundant with it and dropped, then category, then words.
        const m = line.match(/^(\S+)\s+\w+\s+Group:\s*(.+?):\s*(.+)$/i);
        if (!m) continue;
        const [, square, category, wordsRaw] = m;
        const words = wordsRaw.split(',').map((w) => titleCasePhrase(w.trim()));
        groups.push({ square, category: category.trim(), words });
    }

    return groups.length > 0 ? groups : null;
}
