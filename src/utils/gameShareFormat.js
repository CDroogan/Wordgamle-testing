// Each game's real share text can carry extra lines or banners that have
// nothing to do with the result itself - e.g. NYT's Archive feature (used
// to replay an old missed puzzle) prepends a "Wordle 5-for-5 Challenge
// Complete" line before the real "Wordle N X/6" line. Displaying the raw
// pasted/stored text verbatim (after just stripping emoji) lets whatever
// extra text the source site happened to add that day leak into the
// display. These functions instead extract just the game number (and
// guess count, for the games that have one) and always render the same
// fixed one-line header, regardless of what else surrounds it.
//
// Comma-tolerant throughout: a game number is sometimes written with a
// thousands comma ("1,991") and sometimes without ("1991", e.g. if
// manually retyped) - stripping commas before matching means either is
// recognized, rather than assuming one specific format. This is the same
// gap that let Wordle's own game #1,000 get wrongly rejected elsewhere in
// the app (see gracePeriod.js's textHasGameNumber).

function stripCommas(text) {
    return (text || '').replace(/,/g, '');
}

// Only Wordle's own share text uses a thousands comma in its number -
// Connections/Phrazle/Quordle/Octordle never do, even past 999 (matches
// each game's own real formatting, not a rule imposed by this app).
function formatNumber(n, withComma) {
    return withComma ? n.toLocaleString('en-US') : String(n);
}

export function parseWordleShare(raw) {
    const m = stripCommas(raw).match(/Wordle\s+(\d+)\s+([\dXx]+)\/(\d+)/);
    if (!m) return null;
    return { number: parseInt(m[1], 10), guesses: m[2], total: m[3] };
}
export function formatWordleHeader(raw) {
    const p = parseWordleShare(raw);
    return p ? `Wordle ${formatNumber(p.number, true)} ${p.guesses}/${p.total}` : null;
}

export function parseConnectionsShare(raw) {
    const m = stripCommas(raw).match(/Puzzle\s*#\s*(\d+)/);
    if (!m) return null;
    return { number: parseInt(m[1], 10) };
}
export function formatConnectionsHeader(raw) {
    const p = parseConnectionsShare(raw);
    return p ? `Connections Puzzle #${formatNumber(p.number, false)}` : null;
}

export function parsePhrazleShare(raw) {
    const m = stripCommas(raw).match(/Phrazle\s+(\d+)\s*:\s*([\dXx]+)\/(\d+)/);
    if (!m) return null;
    return { number: parseInt(m[1], 10), guesses: m[2], total: m[3] };
}
export function formatPhrazleHeader(raw) {
    const p = parsePhrazleShare(raw);
    return p ? `Phrazle ${formatNumber(p.number, false)}: ${p.guesses}/${p.total}` : null;
}

export function parseQuordleShare(raw) {
    const m = stripCommas(raw).match(/Daily Quordle\s+(\d+)/);
    if (!m) return null;
    return { number: parseInt(m[1], 10) };
}
export function formatQuordleHeader(raw) {
    const p = parseQuordleShare(raw);
    return p ? `Daily Quordle ${formatNumber(p.number, false)}` : null;
}

export function parseOctordleShare(raw) {
    const m = stripCommas(raw).match(/Daily Octordle\s*#\s*(\d+)/);
    if (!m) return null;
    return { number: parseInt(m[1], 10) };
}
export function formatOctordleHeader(raw) {
    const p = parseOctordleShare(raw);
    return p ? `Daily Octordle #${formatNumber(p.number, false)}` : null;
}

export function parseSpotleShare(raw) {
    const m = stripCommas(raw).match(/Spotle\.io\s*#\s*(\d+)/);
    if (!m) return null;
    return { number: parseInt(m[1], 10) };
}
export function formatSpotleHeader(raw) {
    const p = parseSpotleShare(raw);
    return p ? `Spotle.io #${formatNumber(p.number, false)}` : null;
}
