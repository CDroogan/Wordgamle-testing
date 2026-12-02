// Quordle's answer is 4 separate words (one per quadrant), stored as a
// single comma-separated string (e.g. "MUSES, SINEW, SCOFF, STONY") -
// simpler than Connections (no categories) and Wordle (4 words, not 1),
// but still parsed-and-templated at display time rather than shown raw,
// same principle as every other game's answer feature. Shown in ALL
// CAPS (not Title Case) for consistency with Wordle's own answer.

// Returns exactly 4 upper-case words in stored order (top-left,
// top-right, bottom-left, bottom-right), or null if the stored text
// doesn't look like 4 words.
export function parseQuordleAnswer(raw) {
    if (!raw) return null;
    const words = raw.split(',').map((w) => w.trim()).filter(Boolean);
    if (words.length !== 4) return null;
    return words.map((w) => w.toUpperCase());
}
