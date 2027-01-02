import React, { useState, useEffect } from 'react';
import Axios from 'axios';
import { Container, Row, Col, Form, Button } from 'react-bootstrap';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import { toast } from 'react-toastify';
import moment from 'moment-timezone';
import { getConnectionsGameNumber, getQuordleGameNumber, getOctordleGameNumber } from '../utils/gracePeriod';

const MULTILINE_ANSWER_GAMES = ['connections'];
const CONNECTIONS_COLORS = ['Yellow', 'Green', 'Blue', 'Purple'];
// Phrazle is twice-daily, not once-daily like every other game here - one
// calendar date has an independent AM answer and an independent PM
// answer, not a single combined one. Stored as two separate game_name
// values ("phrazle-am"/"phrazle-pm") rather than a schema change, since
// nothing in game_answers' design enforces which game names are valid.
const DUAL_PERIOD_ANSWER_GAMES = ['phrazle'];
const PHRAZLE_PERIODS = ['AM', 'PM'];
// Quordle's answer is 4 separate words, one per quadrant - not a single
// value like Wordle, but also not multiple categories like Connections.
// Stored as one comma-separated string (see quordleAnswerFormat.js on the
// display side), built here from 4 individual word fields labeled by
// their position in the 2x2 grid, matching the display order.
const WORD_GRID_ANSWER_GAMES = ['quordle'];
const QUORDLE_POSITIONS = ['Top Left', 'Top Right', 'Bottom Left', 'Bottom Right'];
// Octordle's answer is the same shape as Quordle's (one comma-separated
// string, one word per board) just twice as many boards - 8 words
// instead of 4, displayed as 4 rows of 2 instead of 2 rows of 2.
const EIGHT_WORD_ANSWER_GAMES = ['octordle'];
const OCTORDLE_POSITIONS = ['Row 1 Left', 'Row 1 Right', 'Row 2 Left', 'Row 2 Right', 'Row 3 Left', 'Row 3 Right', 'Row 4 Left', 'Row 4 Right'];

// The real text copied from a source site has no emoji square at all -
// just e.g. "Yellow Group: SELL: HAWK, MOVE, PEDDLE, VEND" per line, one
// per color (see connectionsAnswerFormat.js's parser for the same
// pattern, used again here just to split a pasted block into its 4
// categories/word-lists for the editable fields below, without the
// Title Case/emoji-mapping that parser also does for display - these
// fields keep whatever's actually typed or pasted in, as-is, for review
// before saving).
function parsePastedConnectionsIntoFields(raw) {
  const lines = (raw || '').split('\n').map((l) => l.trim()).filter(Boolean);
  const byColor = {};
  for (const line of lines) {
    const cleanedLine = line.replace(/^[^A-Za-z]+/, '');
    const m = cleanedLine.match(/^(Yellow|Green|Blue|Purple)\s+Group:\s*(.+?):\s*(.+)$/i);
    if (!m) continue;
    const [, colorName, category, words] = m;
    const matchedColor = CONNECTIONS_COLORS.find((c) => c.toLowerCase() === colorName.toLowerCase());
    if (matchedColor) {
      byColor[matchedColor] = { category: category.trim(), words: words.trim() };
    }
  }
  return byColor;
}

// The source site's own text always starts with a date header, e.g.
// "November 29, 2026, #1267" - reading it back out lets a mismatch
// against the Date field above get caught automatically, instead of
// relying on remembering to keep the two in sync by hand (which is
// exactly how November 29's answer ended up saved under November 30).
function extractConnectionsHeaderDate(raw) {
  const lines = (raw || '').split('\n').map((l) => l.trim()).filter(Boolean);
  for (const line of lines) {
    const m = line.match(/^(.+?),\s*#(\d+)\s*$/);
    if (!m) continue;
    const parsedDate = moment(m[1].trim(), ['MMMM D, YYYY', 'MMM D, YYYY', 'YYYY-MM-DD', 'M/D/YYYY'], true);
    if (parsedDate.isValid()) return parsedDate.format('YYYY-MM-DD');
  }
  return null;
}

// One line = one calendar date's AM and PM answers together, e.g.
// "November 30th, 2026 – Turn the Tables / Hit a Wall" (as copied from
// the source list) or "2026-11-30 – Turn the Tables / Hit a Wall"
// (already-trusted, e.g. from Export for Another Site). Always split on
// an EN DASH specifically (never a plain hyphen), since a phrase itself
// could contain one.
function parsePhrazleLine(line) {
  const m = line.match(/^(.+?)\s*–\s*(.+?)\s*\/\s*(.+)$/);
  if (!m) return null;
  const [, dateTextRaw, amPhrase, pmPhrase] = m;
  const dateText = dateTextRaw.replace(/,/g, '').replace(/(\d+)(st|nd|rd|th)\b/gi, '$1').trim();
  const parsedDate = moment(dateText, ['MMMM D YYYY', 'MMM D YYYY', 'YYYY-MM-DD', 'M/D/YYYY'], true);
  if (!parsedDate.isValid()) return null;
  return { date: parsedDate.format('YYYY-MM-DD'), amPhrase: amPhrase.trim(), pmPhrase: pmPhrase.trim() };
}

// One line per calendar date, e.g.
// "Nov 30, 2026	#1771	SHUNT · SMEAR · MINER · WINCH" (as copied from
// minutecryptic.org's archive table - tab or space separated columns; a
// markdown link around the date, if the copy includes one, is stripped
// first). Unlike quordle.uk's "Daily #N" (confirmed NOT to match this
// app's real Quordle numbering), minutecryptic.org's puzzle number WAS
// confirmed to match this app's own epoch math exactly, so it's cross-
// checked the same way Connections' puzzle number is. Also accepts the
// plain "YYYY-MM-DD word1, word2, word3, word4" single line Export
// produces (already-trusted, no number to check), so Export output can be
// pasted straight back into Bulk Import.
function parseQuordleAnswerLine(line) {
  const exportMatch = line.match(/^(\d{4}-\d{2}-\d{2})\s+(.+)$/);
  if (exportMatch) {
    const words = exportMatch[2].split(',').map((w) => w.trim()).filter(Boolean);
    if (words.length !== 4) return null;
    return { date: exportMatch[1], words: words.map((w) => w.toUpperCase()), number: null };
  }

  const cleaned = line.replace(/\[([^\]]+)\]\([^)]*\)/, '$1').trim();
  const m = cleaned.match(/^(.+?)\s+#(\d+)\s+(.+)$/);
  if (!m) return null;
  const [, dateTextRaw, numberText, wordsText] = m;
  const parsedDate = moment(dateTextRaw.trim(), ['MMMM D, YYYY', 'MMM D, YYYY', 'YYYY-MM-DD', 'M/D/YYYY'], true);
  if (!parsedDate.isValid()) return null;
  const words = wordsText.split('·').map((w) => w.trim()).filter(Boolean);
  if (words.length !== 4) return null;
  return { date: parsedDate.format('YYYY-MM-DD'), words: words.map((w) => w.toUpperCase()), number: parseInt(numberText, 10) };
}

// Cross-checks a parsed line's puzzle number (when it has one) against
// the date via the same epoch math the rest of the app uses - returns an
// error string, or null if it's fine (or there's no number to check).
// Wordle, Quordle and Octordle answers are always exactly 5 letters -
// catches a stray typo (extra/missing letter, a word pasted from the
// wrong game) before it's saved, rather than only surfacing later when
// players' guesses can never match it.
function isFiveLetterWord(word) {
  return /^[A-Za-z]{5}$/.test((word || '').trim());
}

function quordleNumberMismatch(parsed) {
  if (parsed.number === null) return null;
  const expectedNumber = getQuordleGameNumber(moment(parsed.date, 'YYYY-MM-DD').toDate());
  if (expectedNumber === parsed.number) return null;
  return `expected #${expectedNumber} for that date, not #${parsed.number}`;
}

function parseBulkQuordleText(text) {
  const entries = [];
  const badLines = [];
  (text || '').split('\n').forEach((rawLine) => {
    const line = rawLine.trim();
    if (!line) return;
    const parsed = parseQuordleAnswerLine(line);
    if (!parsed) {
      badLines.push(line);
      return;
    }
    const mismatch = quordleNumberMismatch(parsed);
    if (mismatch) {
      badLines.push(`${line} (${mismatch})`);
      return;
    }
    entries.push({ date: parsed.date, words: parsed.words });
  });
  return { entries, badLines };
}

// One line per calendar date, e.g.
// "Octordle 1771 - 30/11/2026 - MOUTH, DINER, FLUME, FOLIO, FLYER, EAGLE,
// THORN, GUARD" (as copied from ggrecon.com's archive list - a leading
// "* " bullet, if the copy includes one, is stripped first). Its puzzle
// number uses the same Jan 24, 2022 epoch as Quordle and was confirmed to
// match this app's own Octordle numbering exactly, so it's cross-checked
// the same way. Note the source's date is DD/MM/YYYY, not MM/DD/YYYY.
// Also accepts the plain "YYYY-MM-DD word1, ..., word8" single line
// Export produces (already-trusted, no number to check).
function parseOctordleAnswerLine(line) {
  const exportMatch = line.match(/^(\d{4}-\d{2}-\d{2})\s+(.+)$/);
  if (exportMatch) {
    const words = exportMatch[2].split(',').map((w) => w.trim()).filter(Boolean);
    if (words.length !== 8) return null;
    return { date: exportMatch[1], words: words.map((w) => w.toUpperCase()), number: null };
  }

  const cleaned = line.replace(/^[•\-*]\s*/, '').trim();
  const m = cleaned.match(/^Octordle\s+(\d+)\s*-\s*(\d{1,2}\/\d{1,2}\/\d{4})\s*-\s*(.+)$/i);
  if (!m) return null;
  const [, numberText, dateText, wordsText] = m;
  const parsedDate = moment(dateText, 'DD/MM/YYYY', true);
  if (!parsedDate.isValid()) return null;
  const words = wordsText.split(',').map((w) => w.trim()).filter(Boolean);
  if (words.length !== 8) return null;
  return { date: parsedDate.format('YYYY-MM-DD'), words: words.map((w) => w.toUpperCase()), number: parseInt(numberText, 10) };
}

function octordleNumberMismatch(parsed) {
  if (parsed.number === null) return null;
  const expectedNumber = getOctordleGameNumber(moment(parsed.date, 'YYYY-MM-DD').toDate());
  if (expectedNumber === parsed.number) return null;
  return `expected #${expectedNumber} for that date, not #${parsed.number}`;
}

function parseBulkOctordleText(text) {
  const entries = [];
  const badLines = [];
  (text || '').split('\n').forEach((rawLine) => {
    const line = rawLine.trim();
    if (!line) return;
    const parsed = parseOctordleAnswerLine(line);
    if (!parsed) {
      badLines.push(line);
      return;
    }
    const mismatch = octordleNumberMismatch(parsed);
    if (mismatch) {
      badLines.push(`${line} (${mismatch})`);
      return;
    }
    entries.push({ date: parsed.date, words: parsed.words });
  });
  return { entries, badLines };
}

// Admin-only (gated by AdminRoute in App.jsx) - lets Cassandra type in
// each day's real answer by hand once that game period is over. Starting
// with Wordle; the Game dropdown is ready for more games later.
function AdminGameAnswers() {
  const baseURL = import.meta.env.VITE_BASE_URL;
  const USER_AUTH_DATA = JSON.parse(localStorage.getItem('auth')) || {};
  const userId = USER_AUTH_DATA?.id;

  // A refresh (deliberate, or an accidental mobile background/reload -
  // see the same concern on the Correct a Score fields further down)
  // used to silently wipe whatever Game/Date was selected and any
  // paste/draft text not yet saved. Same sessionStorage-per-field
  // approach as that section, just covering the single-entry form here.
  const GAME_ANSWER_STORAGE_KEYS = {
    game: 'adminGameAnswers_game',
    date: 'adminGameAnswers_date',
    answer: 'adminGameAnswers_answer',
    connectionsFields: 'adminGameAnswers_connectionsFields',
    connectionsPasteHelper: 'adminGameAnswers_connectionsPasteHelper',
    phrazleFields: 'adminGameAnswers_phrazleFields',
    phrazlePasteHelper: 'adminGameAnswers_phrazlePasteHelper',
    quordleFields: 'adminGameAnswers_quordleFields',
    quordlePasteHelper: 'adminGameAnswers_quordlePasteHelper',
    octordleFields: 'adminGameAnswers_octordleFields',
    octordlePasteHelper: 'adminGameAnswers_octordlePasteHelper',
  };

  const [game, setGame] = useState(() => sessionStorage.getItem(GAME_ANSWER_STORAGE_KEYS.game) || 'wordle');
  const [date, setDate] = useState(() => {
    const saved = sessionStorage.getItem(GAME_ANSWER_STORAGE_KEYS.date);
    return saved ? new Date(saved) : new Date();
  });
  const [answer, setAnswer] = useState(() => sessionStorage.getItem(GAME_ANSWER_STORAGE_KEYS.answer) || '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    sessionStorage.setItem(GAME_ANSWER_STORAGE_KEYS.game, game);
  }, [game]);

  useEffect(() => {
    sessionStorage.setItem(GAME_ANSWER_STORAGE_KEYS.date, date.toISOString());
  }, [date]);

  useEffect(() => {
    if (answer) sessionStorage.setItem(GAME_ANSWER_STORAGE_KEYS.answer, answer);
    else sessionStorage.removeItem(GAME_ANSWER_STORAGE_KEYS.answer);
  }, [answer]);

  // Connections' single-entry fields: typed directly, one Category +
  // Words pair per fixed color. The paste box below is purely a
  // convenience that fills these in from a source site's text - what
  // actually gets saved is always built from these fields, never the raw
  // paste itself, so there's nothing hidden about what's being stored.
  const emptyConnectionsFields = () => Object.fromEntries(CONNECTIONS_COLORS.map((c) => [c, { category: '', words: '' }]));
  const [connectionsFields, setConnectionsFields] = useState(() => {
    const saved = sessionStorage.getItem(GAME_ANSWER_STORAGE_KEYS.connectionsFields);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        // fall through to blank
      }
    }
    return emptyConnectionsFields();
  });
  const [connectionsPasteHelper, setConnectionsPasteHelper] = useState(() => sessionStorage.getItem(GAME_ANSWER_STORAGE_KEYS.connectionsPasteHelper) || '');

  useEffect(() => {
    sessionStorage.setItem(GAME_ANSWER_STORAGE_KEYS.connectionsFields, JSON.stringify(connectionsFields));
  }, [connectionsFields]);

  useEffect(() => {
    if (connectionsPasteHelper) sessionStorage.setItem(GAME_ANSWER_STORAGE_KEYS.connectionsPasteHelper, connectionsPasteHelper);
    else sessionStorage.removeItem(GAME_ANSWER_STORAGE_KEYS.connectionsPasteHelper);
  }, [connectionsPasteHelper]);

  const handleFillFromPaste = () => {
    const headerDate = extractConnectionsHeaderDate(connectionsPasteHelper);
    const selectedDateStr = moment(date).format('YYYY-MM-DD');
    if (headerDate && headerDate !== selectedDateStr) {
      toast.error(`This paste is for ${moment(headerDate).format('MMMM D, YYYY')}, but the Date field above is set to ${moment(date).format('MMMM D, YYYY')}. Fix one or the other before filling in.`);
      return;
    }

    const byColor = parsePastedConnectionsIntoFields(connectionsPasteHelper);
    if (Object.keys(byColor).length === 0) {
      toast.error("Couldn't find any recognizable color lines in that paste.");
      return;
    }
    setConnectionsFields((prev) => {
      const next = { ...prev };
      CONNECTIONS_COLORS.forEach((color) => {
        if (byColor[color]) next[color] = byColor[color];
      });
      return next;
    });
    toast.success('Filled in - review each field below, then Save.');
  };

  // Phrazle's single-entry fields: AM Phrase + PM Phrase, typed directly
  // (same paste-is-just-a-convenience principle as Connections).
  const [phrazleFields, setPhrazleFields] = useState(() => {
    const saved = sessionStorage.getItem(GAME_ANSWER_STORAGE_KEYS.phrazleFields);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        // fall through to blank
      }
    }
    return { AM: '', PM: '' };
  });
  const [phrazlePasteHelper, setPhrazlePasteHelper] = useState(() => sessionStorage.getItem(GAME_ANSWER_STORAGE_KEYS.phrazlePasteHelper) || '');

  useEffect(() => {
    sessionStorage.setItem(GAME_ANSWER_STORAGE_KEYS.phrazleFields, JSON.stringify(phrazleFields));
  }, [phrazleFields]);

  useEffect(() => {
    if (phrazlePasteHelper) sessionStorage.setItem(GAME_ANSWER_STORAGE_KEYS.phrazlePasteHelper, phrazlePasteHelper);
    else sessionStorage.removeItem(GAME_ANSWER_STORAGE_KEYS.phrazlePasteHelper);
  }, [phrazlePasteHelper]);

  const handleFillPhrazleFromPaste = () => {
    const parsed = parsePhrazleLine(phrazlePasteHelper.trim());
    if (!parsed) {
      toast.error("Couldn't read that line - expected \"Month D, YYYY – AM phrase / PM phrase\".");
      return;
    }
    const selectedDateStr = moment(date).format('YYYY-MM-DD');
    if (parsed.date !== selectedDateStr) {
      toast.error(`This paste is for ${moment(parsed.date).format('MMMM D, YYYY')}, but the Date field above is set to ${moment(date).format('MMMM D, YYYY')}. Fix one or the other before filling in.`);
      return;
    }
    setPhrazleFields({ AM: parsed.amPhrase, PM: parsed.pmPhrase });
    toast.success('Filled in - review each field below, then Save.');
  };

  // Quordle's single-entry fields: one word per quadrant position (same
  // paste-is-just-a-convenience principle as Connections/Phrazle).
  const emptyQuordleFields = () => Object.fromEntries(QUORDLE_POSITIONS.map((p) => [p, '']));
  const [quordleFields, setQuordleFields] = useState(() => {
    const saved = sessionStorage.getItem(GAME_ANSWER_STORAGE_KEYS.quordleFields);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        // fall through to blank
      }
    }
    return emptyQuordleFields();
  });
  const [quordlePasteHelper, setQuordlePasteHelper] = useState(() => sessionStorage.getItem(GAME_ANSWER_STORAGE_KEYS.quordlePasteHelper) || '');

  useEffect(() => {
    sessionStorage.setItem(GAME_ANSWER_STORAGE_KEYS.quordleFields, JSON.stringify(quordleFields));
  }, [quordleFields]);

  useEffect(() => {
    if (quordlePasteHelper) sessionStorage.setItem(GAME_ANSWER_STORAGE_KEYS.quordlePasteHelper, quordlePasteHelper);
    else sessionStorage.removeItem(GAME_ANSWER_STORAGE_KEYS.quordlePasteHelper);
  }, [quordlePasteHelper]);

  const handleFillQuordleFromPaste = () => {
    const parsed = parseQuordleAnswerLine(quordlePasteHelper.trim());
    if (!parsed) {
      toast.error('Couldn\'t read that line - expected "Month D, YYYY  #N  WORD1 · WORD2 · WORD3 · WORD4".');
      return;
    }
    const mismatch = quordleNumberMismatch(parsed);
    if (mismatch) {
      toast.error(`That line looks off: ${mismatch}. Double check it before filling in.`);
      return;
    }
    const selectedDateStr = moment(date).format('YYYY-MM-DD');
    if (parsed.date !== selectedDateStr) {
      toast.error(`This paste is for ${moment(parsed.date).format('MMMM D, YYYY')}, but the Date field above is set to ${moment(date).format('MMMM D, YYYY')}. Fix one or the other before filling in.`);
      return;
    }
    setQuordleFields(Object.fromEntries(QUORDLE_POSITIONS.map((p, i) => [p, parsed.words[i]])));
    toast.success('Filled in - review each field below, then Save.');
  };

  // Octordle's single-entry fields: one word per board position, 8 total
  // (same paste-is-just-a-convenience principle as the others above).
  const emptyOctordleFields = () => Object.fromEntries(OCTORDLE_POSITIONS.map((p) => [p, '']));
  const [octordleFields, setOctordleFields] = useState(() => {
    const saved = sessionStorage.getItem(GAME_ANSWER_STORAGE_KEYS.octordleFields);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        // fall through to blank
      }
    }
    return emptyOctordleFields();
  });
  const [octordlePasteHelper, setOctordlePasteHelper] = useState(() => sessionStorage.getItem(GAME_ANSWER_STORAGE_KEYS.octordlePasteHelper) || '');

  useEffect(() => {
    sessionStorage.setItem(GAME_ANSWER_STORAGE_KEYS.octordleFields, JSON.stringify(octordleFields));
  }, [octordleFields]);

  useEffect(() => {
    if (octordlePasteHelper) sessionStorage.setItem(GAME_ANSWER_STORAGE_KEYS.octordlePasteHelper, octordlePasteHelper);
    else sessionStorage.removeItem(GAME_ANSWER_STORAGE_KEYS.octordlePasteHelper);
  }, [octordlePasteHelper]);

  const handleFillOctordleFromPaste = () => {
    const parsed = parseOctordleAnswerLine(octordlePasteHelper.trim());
    if (!parsed) {
      toast.error('Couldn\'t read that line - expected "Octordle N - DD/MM/YYYY - WORD1, WORD2, ..., WORD8".');
      return;
    }
    const mismatch = octordleNumberMismatch(parsed);
    if (mismatch) {
      toast.error(`That line looks off: ${mismatch}. Double check it before filling in.`);
      return;
    }
    const selectedDateStr = moment(date).format('YYYY-MM-DD');
    if (parsed.date !== selectedDateStr) {
      toast.error(`This paste is for ${moment(parsed.date).format('MMMM D, YYYY')}, but the Date field above is set to ${moment(date).format('MMMM D, YYYY')}. Fix one or the other before filling in.`);
      return;
    }
    setOctordleFields(Object.fromEntries(OCTORDLE_POSITIONS.map((p, i) => [p, parsed.words[i]])));
    toast.success('Filled in - review each field below, then Save.');
  };

  const [bulkText, setBulkText] = useState('');
  const [bulkSaving, setBulkSaving] = useState(false);

  // Pulls everything already backfilled on this environment (e.g. Test)
  // into one paste-ready block, for moving to another environment (e.g.
  // Live) via its own Bulk Import box, instead of re-finding every
  // historical batch by hand. See export-answers.php.
  const [exportedText, setExportedText] = useState(null);
  const [exporting, setExporting] = useState(false);

  const handleExportAnswers = async () => {
    setExporting(true);
    try {
      if (DUAL_PERIOD_ANSWER_GAMES.includes(game)) {
        // Each period exports its own simple "date answer" lines (a
        // phrase never has an embedded newline) - merge them back
        // together by date into the same "date – AM / PM" shape Bulk
        // Import expects, rather than exposing the two halves separately.
        const [amRes, pmRes] = await Promise.all(
          PHRAZLE_PERIODS.map((p) => Axios.get(`${baseURL}/games/export-answers.php`, { params: { user_id: userId, game: `${game}-${p.toLowerCase()}` } }))
        );
        const byDate = {};
        const lineRe = /^(\d{4}-\d{2}-\d{2})\s+(.+)$/;
        (amRes.data.text || '').split('\n').forEach((l) => {
          const m = l.match(lineRe);
          if (m) byDate[m[1]] = { ...(byDate[m[1]] || {}), AM: m[2] };
        });
        (pmRes.data.text || '').split('\n').forEach((l) => {
          const m = l.match(lineRe);
          if (m) byDate[m[1]] = { ...(byDate[m[1]] || {}), PM: m[2] };
        });
        const dates = Object.keys(byDate).sort();
        const incomplete = dates.filter((d) => !byDate[d].AM || !byDate[d].PM);
        if (incomplete.length > 0) {
          toast.error(`${incomplete.length} date(s) have only one period saved, not both - skipped: ${incomplete.slice(0, 3).join(', ')}`);
        }
        const lines = dates.filter((d) => byDate[d].AM && byDate[d].PM).map((d) => `${d} – ${byDate[d].AM} / ${byDate[d].PM}`);
        setExportedText(lines.join('\n'));
        toast.success(`Exported ${lines.length} date(s).`);
      } else {
        const res = await Axios.get(`${baseURL}/games/export-answers.php`, {
          params: { user_id: userId, game },
        });
        if (res.data.status === 'success') {
          setExportedText(res.data.text);
          toast.success(`Exported ${res.data.count} answer(s).`);
        } else {
          toast.error(res.data.message || 'Export failed.');
        }
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Export failed.');
    } finally {
      setExporting(false);
    }
  };

  // Directly corrects a specific date's score content (not its date) -
  // for a row whose date is already right but whose content is wrong or
  // missing entirely. See correct-score.php. Any real account can be
  // corrected (see list-correctable-accounts.php for why this list isn't
  // hard-coded the way repair-misdated-scores.php's is).
  // Mobile browsers can silently discard and reload this page if it's
  // backgrounded for even a few seconds (switching over to the NYT app to
  // find a score, then back) - not something this site's code triggers,
  // but it does wipe React state when it happens. Keeping these 3 fields
  // in sessionStorage means a surprise reload brings them right back
  // instead of losing the in-progress entry.
  const CORRECT_SCORE_STORAGE_KEYS = {
    email: 'adminCorrectScore_email',
    date: 'adminCorrectScore_date',
    pastedScore: 'adminCorrectScore_pastedScore',
  };

  const [accounts, setAccounts] = useState([]);
  const [correctEmail, setCorrectEmail] = useState(() => sessionStorage.getItem(CORRECT_SCORE_STORAGE_KEYS.email) || '');
  const [correctDate, setCorrectDate] = useState(() => {
    const saved = sessionStorage.getItem(CORRECT_SCORE_STORAGE_KEYS.date);
    return saved ? new Date(saved) : new Date();
  });
  const [pastedScore, setPastedScore] = useState(() => sessionStorage.getItem(CORRECT_SCORE_STORAGE_KEYS.pastedScore) || '');
  const [correcting, setCorrecting] = useState(false);

  useEffect(() => {
    if (correctEmail) sessionStorage.setItem(CORRECT_SCORE_STORAGE_KEYS.email, correctEmail);
    else sessionStorage.removeItem(CORRECT_SCORE_STORAGE_KEYS.email);
  }, [correctEmail]);

  useEffect(() => {
    sessionStorage.setItem(CORRECT_SCORE_STORAGE_KEYS.date, correctDate.toISOString());
  }, [correctDate]);

  useEffect(() => {
    if (pastedScore) sessionStorage.setItem(CORRECT_SCORE_STORAGE_KEYS.pastedScore, pastedScore);
    else sessionStorage.removeItem(CORRECT_SCORE_STORAGE_KEYS.pastedScore);
  }, [pastedScore]);

  useEffect(() => {
    Axios.get(`${baseURL}/games/wordle/list-correctable-accounts.php`, { params: { user_id: userId } })
      .then((res) => {
        if (res.data.status === 'success') {
          setAccounts(res.data.accounts);
          // Deliberately NOT auto-selecting the first account here - this
          // dropdown starts blank until someone actually picks a name, so
          // a correction can never go to the wrong account just because
          // nobody noticed which one was pre-selected.
        }
      })
      .catch(() => {
        // Account dropdown just stays empty - the rest of the page still works.
      });
  }, []);

  const handleCorrectScore = async (e) => {
    e.preventDefault();
    if (!correctEmail) {
      toast.error('Choose an account first.');
      return;
    }
    if (!pastedScore.trim()) {
      toast.error('Paste the real NYT share text first.');
      return;
    }
    setCorrecting(true);
    try {
      const res = await Axios.post(`${baseURL}/games/wordle/correct-score.php`, {
        user_id: userId,
        useremail: correctEmail,
        date: moment(correctDate).format('YYYY-MM-DD'),
        pastedScore: pastedScore.trim(),
      });
      if (res.data.status === 'success') {
        toast.success(`${res.data.action === 'inserted' ? 'Added' : 'Updated'} Wordle #${res.data.gameNumber}.`);
        setPastedScore('');
      } else {
        toast.error(res.data.message || 'Correction failed.');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Correction failed.');
    } finally {
      setCorrecting(false);
    }
  };

  // Read-only check for wordle_scores rows whose own embedded game number
  // doesn't match the date they're actually stored under - catches
  // mis-dated rows even when nothing else collides with them on that
  // date (see find-misdated-scores.php for why that's not the same thing
  // as the duplicate check below).
  const [misdated, setMisdated] = useState(null);
  const [checkingMisdated, setCheckingMisdated] = useState(false);

  // Actually applies the fix - see repair-misdated-scores.php. Only ever
  // touches the hard-coded allowlist of real accounts on the backend,
  // regardless of what's sent here.
  const [repairResult, setRepairResult] = useState(null);
  const [repairing, setRepairing] = useState(false);

  const handleApplyRepair = async () => {
    if (!window.confirm('This will move or delete rows in wordle_scores for the reviewed accounts. Continue?')) {
      return;
    }
    setRepairing(true);
    try {
      const res = await Axios.post(`${baseURL}/games/wordle/repair-misdated-scores.php`, {
        user_id: userId,
      });
      if (res.data.status === 'success') {
        setRepairResult(res.data);
        toast.success(`Done - moved ${res.data.moved.length}, deleted ${res.data.deleted.length}.`);
      } else {
        toast.error(res.data.message || 'Repair failed.');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Repair failed.');
    } finally {
      setRepairing(false);
    }
  };

  const handleCheckMisdated = async () => {
    setCheckingMisdated(true);
    try {
      const res = await Axios.get(`${baseURL}/games/wordle/find-misdated-scores.php`, {
        params: { user_id: userId },
      });
      if (res.data.status === 'success') {
        setMisdated(res.data.misdatedRows);
      } else {
        toast.error(res.data.message || 'Failed to check for mis-dated scores.');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to check for mis-dated scores.');
    } finally {
      setCheckingMisdated(false);
    }
  };

  // Read-only check for wordle_scores rows that share a useremail/date -
  // see find-duplicate-scores.php. This never deletes anything by itself;
  // it's just a way to see the actual scope before any cleanup.
  const [duplicates, setDuplicates] = useState(null);
  const [checkingDuplicates, setCheckingDuplicates] = useState(false);

  const handleCheckDuplicates = async () => {
    setCheckingDuplicates(true);
    try {
      const res = await Axios.get(`${baseURL}/games/wordle/find-duplicate-scores.php`, {
        params: { user_id: userId },
      });
      if (res.data.status === 'success') {
        setDuplicates(res.data.duplicateGroups);
      } else {
        toast.error(res.data.message || 'Failed to check for duplicates.');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to check for duplicates.');
    } finally {
      setCheckingDuplicates(false);
    }
  };

  // What's actually saved right now for the selected game/date - re-checked
  // whenever either changes, and right after a save, so there's always a
  // standing answer to "did that go through" beyond the toast, which is
  // easy to miss or to have already faded by the time you look back.
  const [savedAnswer, setSavedAnswer] = useState(null);
  const [checkingSaved, setCheckingSaved] = useState(false);

  const checkSavedAnswer = async (gameArg, dateArg) => {
    setCheckingSaved(true);
    const dateStr = moment(dateArg).format('YYYY-MM-DD');
    try {
      if (DUAL_PERIOD_ANSWER_GAMES.includes(gameArg)) {
        const results = await Promise.all(
          PHRAZLE_PERIODS.map((p) => Axios.get(`${baseURL}/games/get-answer.php`, { params: { game: `${gameArg}-${p.toLowerCase()}`, date: dateStr } }))
        );
        const lines = PHRAZLE_PERIODS.map((p, i) => `${p}: ${results[i].data.status === 'success' ? results[i].data.answer : '(none)'}`);
        const anySaved = results.some((r) => r.data.status === 'success');
        setSavedAnswer(anySaved ? lines.join('\n') : null);
      } else {
        const res = await Axios.get(`${baseURL}/games/get-answer.php`, {
          params: { game: gameArg, date: dateStr },
        });
        setSavedAnswer(res.data.status === 'success' ? res.data.answer : null);
      }
    } catch (err) {
      setSavedAnswer(null);
    } finally {
      setCheckingSaved(false);
    }
  };

  useEffect(() => {
    checkSavedAnswer(game, date);
  }, [game, date]);

  // Builds the one string that's actually stored, from the 4 structured
  // Category/Words fields - always this shape regardless of whether each
  // field was typed by hand or filled in from a paste, so there's only
  // ever one format the display parser needs to understand.
  const buildConnectionsAnswerText = () => {
    return CONNECTIONS_COLORS
      .map((color) => `${color} Group: ${connectionsFields[color].category.trim()}: ${connectionsFields[color].words.trim()}`)
      .join('\n');
  };

  // Builds the one comma-separated string that's actually stored, from
  // the 4 structured word fields - same "always this shape" principle as
  // Connections above.
  const buildQuordleAnswerText = () => {
    return QUORDLE_POSITIONS.map((p) => quordleFields[p].trim().toUpperCase()).join(', ');
  };

  // Same shape as Quordle's, just 8 positions instead of 4.
  const buildOctordleAnswerText = () => {
    return OCTORDLE_POSITIONS.map((p) => octordleFields[p].trim().toUpperCase()).join(', ');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const isMultiline = MULTILINE_ANSWER_GAMES.includes(game);
    const isDualPeriod = DUAL_PERIOD_ANSWER_GAMES.includes(game);
    const isWordGrid = WORD_GRID_ANSWER_GAMES.includes(game);
    const isEightWord = EIGHT_WORD_ANSWER_GAMES.includes(game);
    const selectedDateStr = moment(date).format('YYYY-MM-DD');

    if (isMultiline) {
      const incomplete = CONNECTIONS_COLORS.some((c) => !connectionsFields[c].category.trim() || !connectionsFields[c].words.trim());
      if (incomplete) {
        toast.error('Please fill in the category and words for all 4 colors.');
        return;
      }
      // Catches the Date field having been changed (or the paste box
      // edited) after "Fill In Fields" was clicked, without needing to
      // re-click it - same check, just re-run right before saving too.
      const headerDate = extractConnectionsHeaderDate(connectionsPasteHelper);
      if (headerDate && headerDate !== selectedDateStr) {
        toast.error(`The pasted text above is for ${moment(headerDate).format('MMMM D, YYYY')}, but you're about to save under ${moment(date).format('MMMM D, YYYY')}. Fix one before saving.`);
        return;
      }
    } else if (isDualPeriod) {
      if (!phrazleFields.AM.trim() && !phrazleFields.PM.trim()) {
        toast.error('Please fill in at least one of the AM/PM phrases.');
        return;
      }
      const pastedLine = phrazlePasteHelper.trim();
      if (pastedLine) {
        const parsed = parsePhrazleLine(pastedLine);
        if (parsed && parsed.date !== selectedDateStr) {
          toast.error(`The pasted line above is for ${moment(parsed.date).format('MMMM D, YYYY')}, but you're about to save under ${moment(date).format('MMMM D, YYYY')}. Fix one before saving.`);
          return;
        }
      }
    } else if (isWordGrid) {
      const incomplete = QUORDLE_POSITIONS.some((p) => !quordleFields[p].trim());
      if (incomplete) {
        toast.error('Please fill in all 4 words.');
        return;
      }
      const invalidWord = QUORDLE_POSITIONS.find((p) => !isFiveLetterWord(quordleFields[p]));
      if (invalidWord) {
        toast.error(`Quordle answers must be exactly 5 letters each - check "${invalidWord}".`);
        return;
      }
      // Same re-check as Connections above, in case the Date field or the
      // paste box changed after "Fill In Fields" was clicked.
      const pastedLine = quordlePasteHelper.trim();
      if (pastedLine) {
        const parsed = parseQuordleAnswerLine(pastedLine);
        if (parsed && parsed.date !== selectedDateStr) {
          toast.error(`The pasted text above is for ${moment(parsed.date).format('MMMM D, YYYY')}, but you're about to save under ${moment(date).format('MMMM D, YYYY')}. Fix one before saving.`);
          return;
        }
      }
    } else if (isEightWord) {
      const incomplete = OCTORDLE_POSITIONS.some((p) => !octordleFields[p].trim());
      if (incomplete) {
        toast.error('Please fill in all 8 words.');
        return;
      }
      const invalidWord = OCTORDLE_POSITIONS.find((p) => !isFiveLetterWord(octordleFields[p]));
      if (invalidWord) {
        toast.error(`Octordle answers must be exactly 5 letters each - check "${invalidWord}".`);
        return;
      }
      const pastedLine = octordlePasteHelper.trim();
      if (pastedLine) {
        const parsed = parseOctordleAnswerLine(pastedLine);
        if (parsed && parsed.date !== selectedDateStr) {
          toast.error(`The pasted text above is for ${moment(parsed.date).format('MMMM D, YYYY')}, but you're about to save under ${moment(date).format('MMMM D, YYYY')}. Fix one before saving.`);
          return;
        }
      }
    } else if (!answer.trim()) {
      toast.error('Please enter the answer.');
      return;
    } else if (game === 'wordle' && !isFiveLetterWord(answer)) {
      toast.error('Wordle answers must be exactly 5 letters.');
      return;
    }

    setSaving(true);
    try {
      if (isDualPeriod) {
        // Only the periods actually filled in get sent - saving a blank
        // string for the other would either be rejected outright or, if
        // it were ever accepted, would wipe out whatever was already
        // saved there. Leaving a field empty means "don't touch this
        // period," not "clear it."
        const periodsToSave = PHRAZLE_PERIODS.filter((p) => phrazleFields[p].trim());
        const results = await Promise.all(
          periodsToSave.map((p) => Axios.post(`${baseURL}/games/set-answer.php`, {
            user_id: userId,
            game: `${game}-${p.toLowerCase()}`,
            date: selectedDateStr,
            answer: phrazleFields[p].trim(),
          }))
        );
        const allOk = results.every((r) => r.data.status === 'success');
        if (allOk) {
          toast.success(`${periodsToSave.join(' and ')} answer${periodsToSave.length > 1 ? 's' : ''} saved.`);
          setPhrazleFields({ AM: '', PM: '' });
          setPhrazlePasteHelper('');
          // Re-check from the server rather than guessing at the combined
          // state client-side - the untouched period (if any) may already
          // have its own previously-saved value this save never touched.
          checkSavedAnswer(game, date);
        } else {
          const failedIndex = results.findIndex((r) => r.data.status !== 'success');
          toast.error(`Failed to save the ${periodsToSave[failedIndex]} answer: ${results[failedIndex].data.message || 'unknown error'}`);
        }
      } else {
        const answerToSave = isMultiline ? buildConnectionsAnswerText() : isWordGrid ? buildQuordleAnswerText() : isEightWord ? buildOctordleAnswerText() : answer.trim();
        const res = await Axios.post(`${baseURL}/games/set-answer.php`, {
          user_id: userId,
          game,
          date: selectedDateStr,
          answer: answerToSave,
        });

        if (res.data.status === 'success') {
          toast.success('Answer saved.');
          if (isMultiline) {
            setConnectionsFields(emptyConnectionsFields());
            setConnectionsPasteHelper('');
          } else if (isWordGrid) {
            setQuordleFields(emptyQuordleFields());
            setQuordlePasteHelper('');
          } else if (isEightWord) {
            setOctordleFields(emptyOctordleFields());
            setOctordlePasteHelper('');
          } else {
            setAnswer('');
          }
          setSavedAnswer(answerToSave);
        } else {
          toast.error(res.data.message || 'Failed to save answer.');
        }
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save answer.');
    } finally {
      setSaving(false);
    }
  };

  // Each non-empty line: a date, then whitespace, then the answer (the
  // last word on the line) - e.g. "2026-11-27 SHEAF" or
  // "November 27, 2026 SHEAF". Tolerant of either so a pasted list in
  // roughly either shape still parses.
  const parseBulkText = (text) => {
    const entries = [];
    const badLines = [];
    text.split('\n').forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      const match = trimmed.match(/^(.*\S)\s+(\S+)$/);
      if (!match) {
        badLines.push(trimmed);
        return;
      }
      const [, dateText, answerText] = match;
      const parsedDate = moment(dateText.replace(/,/g, ''), [
        'YYYY-MM-DD',
        'MMMM D YYYY',
        'MMM D YYYY',
        'M/D/YYYY',
      ], true);
      if (!parsedDate.isValid()) {
        badLines.push(trimmed);
        return;
      }
      entries.push({ date: parsedDate.format('YYYY-MM-DD'), answer: answerText.toUpperCase() });
    });
    return { entries, badLines };
  };

  // Connections' answer is multiple lines (one per color), not one word
  // per date line, so each date needs its own header line to say where
  // its block starts and ends. Two header shapes are recognized:
  //  - "November 27, 2026, #1265" (as copied from the source site) - the
  //    puzzle number is cross-checked against the date via the same
  //    epoch math the rest of the app uses, so a mismatched date/number
  //    pairing is caught rather than silently saved.
  //  - a bare "2026-11-27" on its own line (what Export for Another Site
  //    produces) - already-trusted data, so no re-validation needed.
  const parseBulkConnectionsText = (text) => {
    const entries = [];
    const badLines = [];
    let currentDate = null;
    let currentLines = [];

    const flush = () => {
      if (currentDate && currentLines.length > 0) {
        entries.push({ date: currentDate, answer: currentLines.join('\n') });
      }
      currentLines = [];
    };

    text.split('\n').forEach((rawLine) => {
      const line = rawLine.trim();
      if (!line) return;

      const isoMatch = line.match(/^(\d{4}-\d{2}-\d{2})$/);
      const labeledMatch = line.match(/^(.+?),\s*#(\d+)\s*$/);

      if (isoMatch) {
        flush();
        currentDate = isoMatch[1];
        return;
      }
      if (labeledMatch) {
        flush();
        const [, dateText, numberText] = labeledMatch;
        const parsedDate = moment(dateText.trim(), ['MMMM D, YYYY', 'MMM D, YYYY', 'YYYY-MM-DD', 'M/D/YYYY'], true);
        if (!parsedDate.isValid()) {
          badLines.push(line);
          currentDate = null;
          return;
        }
        const expectedNumber = getConnectionsGameNumber(parsedDate.toDate());
        if (String(expectedNumber) !== numberText) {
          badLines.push(`${line} (expected #${expectedNumber} for that date)`);
          currentDate = null;
          return;
        }
        currentDate = parsedDate.format('YYYY-MM-DD');
        return;
      }

      if (currentDate) {
        currentLines.push(line);
      } else {
        badLines.push(line);
      }
    });
    flush();

    return { entries, badLines };
  };

  // One line per calendar date, each with both periods' phrases together
  // (see parsePhrazleLine) - splits into two separate entry lists, one
  // per period, since they're saved as two independent game_name values.
  const parseBulkPhrazleText = (text) => {
    const amEntries = [];
    const pmEntries = [];
    const badLines = [];
    text.split('\n').forEach((rawLine) => {
      const line = rawLine.trim().replace(/^[•\-*]\s*/, '');
      if (!line) return;
      const parsed = parsePhrazleLine(line);
      if (!parsed) {
        badLines.push(line);
        return;
      }
      amEntries.push({ date: parsed.date, answer: parsed.amPhrase });
      pmEntries.push({ date: parsed.date, answer: parsed.pmPhrase });
    });
    return { amEntries, pmEntries, badLines };
  };

  const handleBulkSubmit = async (e) => {
    e.preventDefault();
    const isDualPeriod = DUAL_PERIOD_ANSWER_GAMES.includes(game);
    const isWordGrid = WORD_GRID_ANSWER_GAMES.includes(game);
    const isEightWord = EIGHT_WORD_ANSWER_GAMES.includes(game);

    if (isEightWord) {
      const { entries: parsedEntries, badLines } = parseBulkOctordleText(bulkText);
      if (badLines.length > 0) {
        toast.error(`Couldn't read ${badLines.length} line(s) - fix or remove them and try again: ${badLines.slice(0, 3).join(' | ')}`);
        return;
      }
      if (parsedEntries.length === 0) {
        toast.error('Paste at least one date.');
        return;
      }

      setBulkSaving(true);
      try {
        const entries = parsedEntries.map((e2) => ({ date: e2.date, answer: e2.words.join(', ') }));
        const res = await Axios.post(`${baseURL}/games/set-answers-bulk.php`, { user_id: userId, game, entries });
        if (res.data.status === 'success') {
          toast.success(`Saved ${res.data.saved} answer(s).`);
          setBulkText('');
        } else {
          toast.error(res.data.message || 'Failed to save answers.');
        }
      } catch (err) {
        toast.error(err.response?.data?.message || 'Failed to save answers.');
      } finally {
        setBulkSaving(false);
      }
      return;
    }

    if (isWordGrid) {
      const { entries: parsedEntries, badLines } = parseBulkQuordleText(bulkText);
      if (badLines.length > 0) {
        toast.error(`Couldn't read ${badLines.length} line(s) - fix or remove them and try again: ${badLines.slice(0, 3).join(' | ')}`);
        return;
      }
      if (parsedEntries.length === 0) {
        toast.error('Paste at least one date.');
        return;
      }

      setBulkSaving(true);
      try {
        const entries = parsedEntries.map((e2) => ({ date: e2.date, answer: e2.words.join(', ') }));
        const res = await Axios.post(`${baseURL}/games/set-answers-bulk.php`, { user_id: userId, game, entries });
        if (res.data.status === 'success') {
          toast.success(`Saved ${res.data.saved} answer(s).`);
          setBulkText('');
        } else {
          toast.error(res.data.message || 'Failed to save answers.');
        }
      } catch (err) {
        toast.error(err.response?.data?.message || 'Failed to save answers.');
      } finally {
        setBulkSaving(false);
      }
      return;
    }

    if (isDualPeriod) {
      const { amEntries, pmEntries, badLines } = parseBulkPhrazleText(bulkText);
      if (badLines.length > 0) {
        toast.error(`Couldn't read ${badLines.length} line(s) - fix or remove them and try again: ${badLines.slice(0, 3).join(' | ')}`);
        return;
      }
      if (amEntries.length === 0) {
        toast.error('Paste at least one line.');
        return;
      }

      setBulkSaving(true);
      try {
        const [amRes, pmRes] = await Promise.all([
          Axios.post(`${baseURL}/games/set-answers-bulk.php`, { user_id: userId, game: `${game}-am`, entries: amEntries }),
          Axios.post(`${baseURL}/games/set-answers-bulk.php`, { user_id: userId, game: `${game}-pm`, entries: pmEntries }),
        ]);
        if (amRes.data.status === 'success' && pmRes.data.status === 'success') {
          toast.success(`Saved ${amRes.data.saved} AM and ${pmRes.data.saved} PM answer(s).`);
          setBulkText('');
        } else {
          toast.error(amRes.data.message || pmRes.data.message || 'Failed to save answers.');
        }
      } catch (err) {
        toast.error(err.response?.data?.message || 'Failed to save answers.');
      } finally {
        setBulkSaving(false);
      }
      return;
    }

    const { entries, badLines } = MULTILINE_ANSWER_GAMES.includes(game)
      ? parseBulkConnectionsText(bulkText)
      : parseBulkText(bulkText);

    if (badLines.length > 0) {
      toast.error(`Couldn't read ${badLines.length} line(s) - fix or remove them and try again: ${badLines.slice(0, 3).join(' | ')}`);
      return;
    }
    if (entries.length === 0) {
      toast.error('Paste at least one line.');
      return;
    }

    setBulkSaving(true);
    try {
      const res = await Axios.post(`${baseURL}/games/set-answers-bulk.php`, {
        user_id: userId,
        game,
        entries,
      });

      if (res.data.status === 'success') {
        toast.success(`Saved ${res.data.saved} answer(s).`);
        setBulkText('');
      } else {
        toast.error(res.data.message || 'Failed to save answers.');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save answers.');
    } finally {
      setBulkSaving(false);
    }
  };

  return (
    <Container className="mt-5">
      <Row className="justify-content-center">
        <Col md={6}>
          <h2 className="mb-4">Game Answers</h2>
          <Form onSubmit={handleSubmit}>
            <Form.Group className="mb-3">
              <Form.Label>Game</Form.Label>
              <Form.Select value={game} onChange={(e) => setGame(e.target.value)}>
                <option value="wordle">Wordle</option>
                <option value="connections">Connections</option>
                <option value="phrazle">Phrazle</option>
                <option value="quordle">Quordle</option>
                <option value="octordle">Octordle</option>
                <option value="spotle">Spotle</option>
              </Form.Select>
            </Form.Group>

            <Form.Group className="mb-3">
              <Form.Label>Date</Form.Label>
              <div className="d-flex align-items-center gap-2">
                <Button
                  variant="outline-secondary"
                  size="sm"
                  onClick={() => setDate((prev) => moment(prev).subtract(1, 'day').toDate())}
                >
                  ◀
                </Button>
                <DatePicker
                  selected={date}
                  onChange={setDate}
                  maxDate={new Date()}
                  dateFormat="MMMM d, yyyy"
                  className="form-control"
                />
                <Button
                  variant="outline-secondary"
                  size="sm"
                  disabled={moment(date).format('YYYY-MM-DD') >= moment().format('YYYY-MM-DD')}
                  onClick={() => setDate((prev) => moment(prev).add(1, 'day').toDate())}
                >
                  ▶
                </Button>
              </div>
            </Form.Group>

            <p className="text-muted mb-3" style={{ fontSize: '0.9rem', whiteSpace: 'pre-line' }}>
              {checkingSaved
                ? 'Checking for a saved answer...'
                : savedAnswer
                  ? `Currently saved for ${moment(date).format('MMMM D, YYYY')}:\n${savedAnswer}`
                  : `No answer saved yet for ${moment(date).format('MMMM D, YYYY')}.`}
            </p>

            {MULTILINE_ANSWER_GAMES.includes(game) ? (
              <>
                <Form.Group className="mb-3">
                  <Form.Label>Paste From Source (optional - just to fill in the fields below)</Form.Label>
                  <Form.Control
                    as="textarea"
                    rows={5}
                    value={connectionsPasteHelper}
                    onChange={(e) => setConnectionsPasteHelper(e.target.value)}
                    placeholder={'Paste exactly as copied from the source site, e.g.\nYellow Group: SELL: HAWK, MOVE, PEDDLE, VEND\nGreen Group: ...'}
                  />
                  <Button variant="outline-secondary" size="sm" className="mt-2" onClick={handleFillFromPaste}>
                    Fill In Fields Below From Paste
                  </Button>
                </Form.Group>

                <p className="text-muted mb-2" style={{ fontSize: '0.9rem' }}>
                  This is what actually gets saved - type directly, or review/edit what the paste above filled in.
                </p>
                {CONNECTIONS_COLORS.map((color) => (
                  <Form.Group className="mb-3" key={color}>
                    <Form.Label className="fw-bold">{color}</Form.Label>
                    <Form.Control
                      type="text"
                      className="mb-2"
                      value={connectionsFields[color].category}
                      onChange={(e) => setConnectionsFields((prev) => ({ ...prev, [color]: { ...prev[color], category: e.target.value } }))}
                      placeholder="Category, e.g. TOUCH LIGHTLY"
                    />
                    <Form.Control
                      type="text"
                      value={connectionsFields[color].words}
                      onChange={(e) => setConnectionsFields((prev) => ({ ...prev, [color]: { ...prev[color], words: e.target.value } }))}
                      placeholder="Words, comma-separated, e.g. BRUSH, GRAZE, KISS, SKIM"
                    />
                  </Form.Group>
                ))}
              </>
            ) : DUAL_PERIOD_ANSWER_GAMES.includes(game) ? (
              <>
                <Form.Group className="mb-3">
                  <Form.Label>Paste From Source (optional - just to fill in the fields below)</Form.Label>
                  <Form.Control
                    type="text"
                    value={phrazlePasteHelper}
                    onChange={(e) => setPhrazlePasteHelper(e.target.value)}
                    placeholder={'November 30th, 2026 – Turn the Tables / Hit a Wall'}
                  />
                  <Button variant="outline-secondary" size="sm" className="mt-2" onClick={handleFillPhrazleFromPaste}>
                    Fill In Fields Below From Paste
                  </Button>
                </Form.Group>

                <p className="text-muted mb-2" style={{ fontSize: '0.9rem' }}>
                  This is what actually gets saved - type directly, or review/edit what the paste above filled in.
                </p>
                {PHRAZLE_PERIODS.map((p) => (
                  <Form.Group className="mb-3" key={p}>
                    <Form.Label className="fw-bold">{p} Phrase</Form.Label>
                    <Form.Control
                      type="text"
                      value={phrazleFields[p]}
                      onChange={(e) => setPhrazleFields((prev) => ({ ...prev, [p]: e.target.value }))}
                      placeholder="e.g. Turn the Tables"
                    />
                  </Form.Group>
                ))}
              </>
            ) : WORD_GRID_ANSWER_GAMES.includes(game) ? (
              <>
                <Form.Group className="mb-3">
                  <Form.Label>Paste From Source (optional - just to fill in the fields below)</Form.Label>
                  <Form.Control
                    as="textarea"
                    rows={6}
                    value={quordlePasteHelper}
                    onChange={(e) => setQuordlePasteHelper(e.target.value)}
                    placeholder={'Paste exactly as copied from the source site, e.g.\nNov 30, 2026\t#1771\tSHUNT · SMEAR · MINER · WINCH'}
                  />
                  <Button variant="outline-secondary" size="sm" className="mt-2" onClick={handleFillQuordleFromPaste}>
                    Fill In Fields Below From Paste
                  </Button>
                </Form.Group>

                <p className="text-muted mb-2" style={{ fontSize: '0.9rem' }}>
                  This is what actually gets saved - type directly, or review/edit what the paste above filled in.
                </p>
                <Row>
                  {QUORDLE_POSITIONS.map((p) => (
                    <Col xs={6} key={p}>
                      <Form.Group className="mb-3">
                        <Form.Label className="fw-bold">{p}</Form.Label>
                        <Form.Control
                          type="text"
                          value={quordleFields[p]}
                          onChange={(e) => setQuordleFields((prev) => ({ ...prev, [p]: e.target.value.toUpperCase() }))}
                          placeholder="e.g. MUSES"
                        />
                      </Form.Group>
                    </Col>
                  ))}
                </Row>
              </>
            ) : EIGHT_WORD_ANSWER_GAMES.includes(game) ? (
              <>
                <Form.Group className="mb-3">
                  <Form.Label>Paste From Source (optional - just to fill in the fields below)</Form.Label>
                  <Form.Control
                    as="textarea"
                    rows={3}
                    value={octordlePasteHelper}
                    onChange={(e) => setOctordlePasteHelper(e.target.value)}
                    placeholder={'Paste exactly as copied from the source site, e.g.\nOctordle 1771 - 30/11/2026 - MOUTH, DINER, FLUME, FOLIO, FLYER, EAGLE, THORN, GUARD'}
                  />
                  <Button variant="outline-secondary" size="sm" className="mt-2" onClick={handleFillOctordleFromPaste}>
                    Fill In Fields Below From Paste
                  </Button>
                </Form.Group>

                <p className="text-muted mb-2" style={{ fontSize: '0.9rem' }}>
                  This is what actually gets saved - type directly, or review/edit what the paste above filled in.
                </p>
                <Row>
                  {OCTORDLE_POSITIONS.map((p) => (
                    <Col xs={6} key={p}>
                      <Form.Group className="mb-3">
                        <Form.Label className="fw-bold">{p}</Form.Label>
                        <Form.Control
                          type="text"
                          value={octordleFields[p]}
                          onChange={(e) => setOctordleFields((prev) => ({ ...prev, [p]: e.target.value.toUpperCase() }))}
                          placeholder="e.g. MOUTH"
                        />
                      </Form.Group>
                    </Col>
                  ))}
                </Row>
              </>
            ) : (
              <Form.Group className="mb-3">
                <Form.Label>Answer</Form.Label>
                <Form.Control
                  type="text"
                  value={answer}
                  // Spotle's answer is a person's name, not a single
                  // word to force-uppercase the way Wordle's is - every
                  // other game hitting this default branch keeps the
                  // existing uppercase behavior.
                  onChange={(e) => setAnswer(game === 'spotle' ? e.target.value : e.target.value.toUpperCase())}
                  placeholder={game === 'spotle' ? 'e.g. Charlie Puth' : 'e.g. PROVE'}
                />
              </Form.Group>
            )}

            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save Answer'}
            </Button>
          </Form>

          <hr className="my-4" />

          <h4 className="mb-3">Bulk Import</h4>
          {MULTILINE_ANSWER_GAMES.includes(game) ? (
            <>
              <p className="text-muted" style={{ fontSize: '0.9rem' }}>
                For backfilling many dates at once. Paste directly from the source site - a date header line (either "Month D, YYYY, #N" or a bare "YYYY-MM-DD"), then that day's 4 color lines, repeated per date:
              </p>
              <pre className="bg-light p-2 rounded" style={{ fontSize: '0.85rem', whiteSpace: 'pre-wrap' }}>
                {'November 27, 2026, #1265\n🟨 Yellow Group: TOUCH LIGHTLY: BRUSH, GRAZE, KISS, SKIM\n🟩 Green Group: FEMALE ANIMALS: LEOPARDESS, PEAHEN, QUEEN, VIXEN\n🟦 Blue Group: ENDING IN PARTS OF THE FOOT: CAMISOLE, MISTLETOE, MONARCH, PINWHEEL\n🟪 Purple Group: ASSOCIATED WITH THE COLOR PURPLE: ALICE WALKER, FLOWERY LANGUAGE, PRINCE, ROYALTY'}
              </pre>
            </>
          ) : DUAL_PERIOD_ANSWER_GAMES.includes(game) ? (
            <>
              <p className="text-muted" style={{ fontSize: '0.9rem' }}>
                For backfilling many dates at once. One line per date, with both periods' phrases together, e.g.
              </p>
              <pre className="bg-light p-2 rounded" style={{ fontSize: '0.85rem', whiteSpace: 'pre-wrap' }}>
                {'November 30th, 2026 – Turn the Tables / Hit a Wall\nNovember 29th, 2026 – Drawing a Blank / Cry Your Eyes Out'}
              </pre>
            </>
          ) : WORD_GRID_ANSWER_GAMES.includes(game) ? (
            <>
              <p className="text-muted" style={{ fontSize: '0.9rem' }}>
                For backfilling many dates at once. Paste directly from the source site - one line per date (date, puzzle number, and the 4 words separated by middle dots). The puzzle number is cross-checked against the date, same safety net as Connections' puzzle number:
              </p>
              <pre className="bg-light p-2 rounded" style={{ fontSize: '0.85rem', whiteSpace: 'pre-wrap' }}>
                {'Nov 30, 2026\t#1771\tSHUNT · SMEAR · MINER · WINCH\nNov 29, 2026\t#1770\tDELAY · LATTE · NERVE · SHEIK'}
              </pre>
            </>
          ) : EIGHT_WORD_ANSWER_GAMES.includes(game) ? (
            <>
              <p className="text-muted" style={{ fontSize: '0.9rem' }}>
                For backfilling many dates at once. Paste directly from the source site - one line per date (a leading "- " bullet is fine). The puzzle number is cross-checked against the date, same safety net as Quordle's. Note the source's date is day/month/year:
              </p>
              <pre className="bg-light p-2 rounded" style={{ fontSize: '0.85rem', whiteSpace: 'pre-wrap' }}>
                {'Octordle 1771 - 30/11/2026 - MOUTH, DINER, FLUME, FOLIO, FLYER, EAGLE, THORN, GUARD\nOctordle 1770 - 29/11/2026 - PIXIE, YEAST, SATYR, SHYLY, FRISK, BLAME, AUDIT, GOOSE'}
              </pre>
            </>
          ) : (
            <>
              <p className="text-muted" style={{ fontSize: '0.9rem' }}>
                For backfilling many dates at once. One per line: a date, then the answer, e.g.
              </p>
              <pre className="bg-light p-2 rounded" style={{ fontSize: '0.85rem' }}>2026-11-27 SHEAF{"\n"}2026-11-28 WOOZY</pre>
            </>
          )}
          <Form onSubmit={handleBulkSubmit}>
            <Form.Group className="mb-3">
              <Form.Control
                as="textarea"
                rows={8}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder={MULTILINE_ANSWER_GAMES.includes(game)
                  ? 'November 27, 2026, #1265\n🟨 Yellow Group: ...'
                  : DUAL_PERIOD_ANSWER_GAMES.includes(game)
                    ? 'November 30th, 2026 – Turn the Tables / Hit a Wall'
                    : WORD_GRID_ANSWER_GAMES.includes(game)
                      ? 'Nov 30, 2026\t#1771\tSHUNT · SMEAR · MINER · WINCH'
                      : EIGHT_WORD_ANSWER_GAMES.includes(game)
                        ? 'Octordle 1771 - 30/11/2026 - MOUTH, DINER, FLUME, FOLIO, FLYER, EAGLE, THORN, GUARD'
                        : '2026-11-27 SHEAF\n2026-11-28 WOOZY'}
              />
            </Form.Group>
            <Button type="submit" variant="primary" disabled={bulkSaving}>
              {bulkSaving ? 'Saving...' : 'Import All'}
            </Button>
          </Form>

          <hr className="my-4" />

          <h4 className="mb-3">Export for Another Site</h4>
          <p className="text-muted" style={{ fontSize: '0.9rem' }}>
            Pulls every answer already saved here into one block, formatted exactly like Bulk Import expects - copy it and paste it into another site's (e.g. Live's) own Bulk Import box.
          </p>
          <Button variant="outline-primary" onClick={handleExportAnswers} disabled={exporting}>
            {exporting ? 'Exporting...' : 'Export All Answers'}
          </Button>

          {exportedText !== null && (
            <div className="mt-3">
              <p className="mb-2">{exportedText ? 'Copy this whole block and paste it into Bulk Import on the other site:' : 'Nothing saved yet for this game.'}</p>
              {exportedText && (
                <>
                  <Form.Control as="textarea" rows={10} readOnly value={exportedText} className="mb-2" />
                  <Button
                    variant="outline-secondary"
                    size="sm"
                    onClick={() => {
                      navigator.clipboard.writeText(exportedText)
                        .then(() => toast.success('Copied.'))
                        .catch(() => toast.error('Could not copy - select the text above manually.'));
                    }}
                  >
                    Copy to Clipboard
                  </Button>
                </>
              )}
            </div>
          )}

          <hr className="my-4" />

          <h4 className="mb-3">Correct Score Content</h4>
          <p className="text-muted" style={{ fontSize: '0.9rem' }}>
            For a date that's already correct but whose score is wrong (altered during early testing) or missing entirely. Paste the real NYT share text - it's checked against the date before saving, and either replaces the existing row's content or adds a new one if none exists. Only the accounts below can be corrected.
          </p>
          <Form onSubmit={handleCorrectScore}>
            <Form.Group className="mb-3">
              <Form.Label>Account</Form.Label>
              <Form.Select value={correctEmail} onChange={(e) => setCorrectEmail(e.target.value)}>
                <option value="">Select an account...</option>
                {accounts.map((acct) => (
                  <option key={acct.email} value={acct.email}>{acct.email} ({acct.username})</option>
                ))}
              </Form.Select>
            </Form.Group>
            <Form.Group className="mb-3">
              <Form.Label>Date</Form.Label>
              <div>
                <DatePicker
                  selected={correctDate}
                  onChange={setCorrectDate}
                  maxDate={new Date()}
                  dateFormat="MMMM d, yyyy"
                  className="form-control"
                />
              </div>
            </Form.Group>
            <Form.Group className="mb-3">
              <Form.Label>Pasted NYT Result</Form.Label>
              <Form.Control
                as="textarea"
                rows={6}
                value={pastedScore}
                onChange={(e) => setPastedScore(e.target.value)}
                placeholder={'Paste the full result copied from the NYT app here - the "Wordle N X/6" line, then the colored grid.'}
              />
            </Form.Group>
            <Button type="submit" variant="warning" disabled={correcting}>
              {correcting ? 'Saving...' : 'Correct This Date'}
            </Button>
          </Form>

          <hr className="my-4" />

          <h4 className="mb-3">Duplicate Wordle Score Check</h4>
          <p className="text-muted" style={{ fontSize: '0.9rem' }}>
            Looks for any Gamler/date that has more than one row in wordle_scores. Read-only - doesn't change or delete anything.
          </p>
          <Button variant="secondary" onClick={handleCheckDuplicates} disabled={checkingDuplicates}>
            {checkingDuplicates ? 'Checking...' : 'Check for Duplicate Wordle Scores'}
          </Button>

          {duplicates !== null && (
            duplicates.length === 0 ? (
              <p className="mt-3 mb-0">No duplicates found.</p>
            ) : (
              <div className="mt-3">
                <p className="mb-2">{duplicates.length} Gamler/date combination(s) with more than one row:</p>
                <div style={{ maxHeight: '500px', overflowY: 'auto' }}>
                  <table className="table table-sm table-bordered">
                    <thead>
                      <tr>
                        <th>Email</th>
                        <th>Date</th>
                        <th>Row ID</th>
                        <th>Score Line</th>
                        <th>Gamle Score</th>
                        <th>Win?</th>
                        <th>game_played</th>
                        <th>createdat</th>
                      </tr>
                    </thead>
                    <tbody>
                      {duplicates.map((group) => (
                        group.rows.map((row, rowIdx) => (
                          <tr key={row.id}>
                            {rowIdx === 0 && (
                              <>
                                <td rowSpan={group.rows.length}>{group.useremail}</td>
                                <td rowSpan={group.rows.length}>{group.date}</td>
                              </>
                            )}
                            <td>{row.id}</td>
                            <td>{row.scoreLine}</td>
                            <td>{row.gamlescore}</td>
                            <td>{row.iswin}</td>
                            <td>{row.gamePlayed ?? '(null)'}</td>
                            <td>{row.createdat}</td>
                          </tr>
                        ))
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )
          )}

          <hr className="my-4" />

          <h4 className="mb-3">Mis-dated Wordle Score Check</h4>
          <p className="text-muted" style={{ fontSize: '0.9rem' }}>
            Checks every row's own game number against the date it's stored under, so it catches a mis-filed row even when nothing else collides with it on that date. Read-only - doesn't change or delete anything.
          </p>
          <Button variant="secondary" onClick={handleCheckMisdated} disabled={checkingMisdated}>
            {checkingMisdated ? 'Checking...' : 'Check for Mis-dated Wordle Scores'}
          </Button>

          {misdated !== null && (
            misdated.length === 0 ? (
              <p className="mt-3 mb-0">No mis-dated rows found.</p>
            ) : (
              <div className="mt-3">
                <p className="mb-2">{misdated.length} mis-dated row(s):</p>
                <Button
                  variant="outline-secondary"
                  size="sm"
                  className="mb-2"
                  onClick={() => {
                    const lines = misdated.map((row) =>
                      `${row.useremail} | id ${row.id} | game ${row.gameNumber} | stored ${row.storedDate} | true ${row.trueDate} | ${
                        row.conflictAtTrueDate
                          ? `conflict: row ${row.conflictAtTrueDate.id} (${row.conflictAtTrueDate.wordlescore})`
                          : 'clear to move'
                      }`
                    );
                    navigator.clipboard.writeText(lines.join('\n'))
                      .then(() => toast.success('Copied - paste it into the chat.'))
                      .catch(() => toast.error('Could not copy - try selecting the table text manually.'));
                  }}
                >
                  Copy All as Text
                </Button>
                <div style={{ maxHeight: '500px', overflowY: 'auto' }}>
                  <table className="table table-sm table-bordered">
                    <thead>
                      <tr>
                        <th>Email</th>
                        <th>Row ID</th>
                        <th>Game #</th>
                        <th>Stored Date</th>
                        <th>True Date</th>
                        <th>Already something at True Date?</th>
                      </tr>
                    </thead>
                    <tbody>
                      {misdated.map((row) => (
                        <tr key={row.id}>
                          <td>{row.useremail}</td>
                          <td>{row.id}</td>
                          <td>{row.gameNumber}</td>
                          <td>{row.storedDate}</td>
                          <td>{row.trueDate}</td>
                          <td>
                            {row.conflictAtTrueDate
                              ? `Yes - row ${row.conflictAtTrueDate.id}: ${row.conflictAtTrueDate.wordlescore}`
                              : 'No - clear to move'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )
          )}

          <hr className="my-4" />

          <h4 className="mb-3">Apply Wordle Date Repair</h4>
          <p className="text-muted" style={{ fontSize: '0.9rem' }}>
            Applies the reviewed fix: moves a mis-dated row to its true date if that date is empty, or deletes it if the true date already has the identical game number recorded. Only ever touches cassandra.droogan@pysis.com, cassandradroogan@gmail.com, courtney.droogan@gmail.com, droogan14@gmail.com, leiaginger@hotmail.com and tinaflynn@optonline.net - hard-coded on the backend, nothing else can be affected. This writes to the database.
          </p>
          <Button variant="danger" onClick={handleApplyRepair} disabled={repairing}>
            {repairing ? 'Applying...' : 'Apply Wordle Date Repair'}
          </Button>

          {repairResult && (
            <div className="mt-3">
              <p className="mb-2">Ran {repairResult.passes} pass(es). Moved {repairResult.moved.length}, deleted {repairResult.deleted.length}.</p>
              {repairResult.remainingUnresolved.length > 0 && (
                <p className="text-danger mb-2">
                  {repairResult.remainingUnresolved.length} row(s) still unresolved after all passes - these need a closer look, not another click.
                </p>
              )}
              <div style={{ maxHeight: '400px', overflowY: 'auto' }}>
                <table className="table table-sm table-bordered">
                  <thead>
                    <tr><th>Action</th><th>Email</th><th>Game #</th><th>Detail</th></tr>
                  </thead>
                  <tbody>
                    {repairResult.moved.map((m, i) => (
                      <tr key={`m${i}`}>
                        <td>Moved</td>
                        <td>{m.useremail}</td>
                        <td>{m.game}</td>
                        <td>{m.from} → {m.to}</td>
                      </tr>
                    ))}
                    {repairResult.deleted.map((d, i) => (
                      <tr key={`d${i}`}>
                        <td>Deleted</td>
                        <td>{d.useremail}</td>
                        <td>{d.game}</td>
                        <td>id {d.id} (was {d.storedDate}) - kept row {d.keptRowId}</td>
                      </tr>
                    ))}
                    {repairResult.remainingUnresolved.map((u, i) => (
                      <tr key={`u${i}`} className="table-danger">
                        <td>Unresolved</td>
                        <td>{u.useremail}</td>
                        <td>{u.game}</td>
                        <td>stored {u.storedDate}, true {u.trueDate}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </Col>
      </Row>
    </Container>
  );
}

export default AdminGameAnswers;
