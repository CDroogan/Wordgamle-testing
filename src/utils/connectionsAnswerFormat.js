// Connections' real answer is 4 categories (one per difficulty color),
// each with 4 words - not a single word like Wordle's. The admin stores
// the answer exactly as pasted from the source site - which, as actually
// copied in a browser, is plain text with NO emoji square at all, just
// e.g. "Yellow Group: SELL: HAWK, MOVE, PEDDLE, VEND" per line, one line
// per color (a square character only ever shows up if it's typed in by
// hand or reconstructed by this app itself). This parses + reformats it
// at display time: maps the color NAME to its square (dropping the
// redundant "Group:" text), bolds the category name, and converts the
// ALL-CAPS word list to Title Case.

const COLOR_SQUARES = {
    yellow: '🟨',
    green: '🟩',
    blue: '🟦',
    purple: '🟪',
};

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
        // Strip any leading non-letter decoration (e.g. an emoji square,
        // if one happens to be present) - what actually identifies the
        // color is the color NAME word itself, since the real pasted
        // text never has an emoji at all.
        const cleanedLine = line.replace(/^[^A-Za-z]+/, '');
        const m = cleanedLine.match(/^(Yellow|Green|Blue|Purple)\s+Group:\s*(.+?):\s*(.+)$/i);
        if (!m) continue;
        const [, colorName, category, wordsRaw] = m;
        const square = COLOR_SQUARES[colorName.toLowerCase()];
        const words = wordsRaw.split(',').map((w) => titleCasePhrase(w.trim()));
        groups.push({ square, category: category.trim(), words });
    }

    return groups.length > 0 ? groups : null;
}
