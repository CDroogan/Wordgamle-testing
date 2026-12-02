// Octordle's answer is 8 separate words (one per board), stored as a
// single comma-separated string (e.g. "BROIL, TWEET, STUFF, TASTE, PINTO,
// PROBE, TAMER, SMALL") - same shape as Quordle's answer, just twice as
// many words. Shown in ALL CAPS, same as Quordle/Wordle.

// Returns exactly 8 upper-case words in stored order (row by row, left
// then right, matching the display grid), or null if the stored text
// doesn't look like 8 words.
export function parseOctordleAnswer(raw) {
    if (!raw) return null;
    const words = raw.split(',').map((w) => w.trim()).filter(Boolean);
    if (words.length !== 8) return null;
    return words.map((w) => w.toUpperCase());
}
