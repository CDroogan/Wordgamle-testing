import React, { useState, useEffect } from 'react';
import Axios from 'axios';
import { Container, Row, Col, Form, Button } from 'react-bootstrap';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import { toast } from 'react-toastify';
import moment from 'moment-timezone';

// Admin-only (gated by AdminRoute in App.jsx) - lets Cassandra type in
// each day's real answer by hand once that game period is over. Starting
// with Wordle; the Game dropdown is ready for more games later.
function AdminGameAnswers() {
  const baseURL = import.meta.env.VITE_BASE_URL;
  const USER_AUTH_DATA = JSON.parse(localStorage.getItem('auth')) || {};
  const userId = USER_AUTH_DATA?.id;

  const [game, setGame] = useState('wordle');
  const [date, setDate] = useState(new Date());
  const [answer, setAnswer] = useState('');
  const [saving, setSaving] = useState(false);

  const [bulkText, setBulkText] = useState('');
  const [bulkSaving, setBulkSaving] = useState(false);

  // Read-only check for wordle_scores rows whose own embedded game number
  // doesn't match the date they're actually stored under - catches
  // mis-dated rows even when nothing else collides with them on that
  // date (see find-misdated-scores.php for why that's not the same thing
  // as the duplicate check below).
  const [misdated, setMisdated] = useState(null);
  const [checkingMisdated, setCheckingMisdated] = useState(false);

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
    try {
      const res = await Axios.get(`${baseURL}/games/get-answer.php`, {
        params: { game: gameArg, date: moment(dateArg).format('YYYY-MM-DD') },
      });
      setSavedAnswer(res.data.status === 'success' ? res.data.answer : null);
    } catch (err) {
      setSavedAnswer(null);
    } finally {
      setCheckingSaved(false);
    }
  };

  useEffect(() => {
    checkSavedAnswer(game, date);
  }, [game, date]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!answer.trim()) {
      toast.error('Please enter the answer.');
      return;
    }

    const trimmedAnswer = answer.trim();
    setSaving(true);
    try {
      const res = await Axios.post(`${baseURL}/games/set-answer.php`, {
        user_id: userId,
        game,
        date: moment(date).format('YYYY-MM-DD'),
        answer: trimmedAnswer,
      });

      if (res.data.status === 'success') {
        toast.success('Answer saved.');
        setAnswer('');
        setSavedAnswer(trimmedAnswer);
      } else {
        toast.error(res.data.message || 'Failed to save answer.');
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

  const handleBulkSubmit = async (e) => {
    e.preventDefault();
    const { entries, badLines } = parseBulkText(bulkText);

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
              </Form.Select>
            </Form.Group>

            <Form.Group className="mb-3">
              <Form.Label>Date</Form.Label>
              <div>
                <DatePicker
                  selected={date}
                  onChange={setDate}
                  maxDate={new Date()}
                  dateFormat="MMMM d, yyyy"
                  className="form-control"
                />
              </div>
            </Form.Group>

            <p className="text-muted mb-3" style={{ fontSize: '0.9rem' }}>
              {checkingSaved
                ? 'Checking for a saved answer...'
                : savedAnswer
                  ? `Currently saved for ${moment(date).format('MMMM D, YYYY')}: ${savedAnswer}`
                  : `No answer saved yet for ${moment(date).format('MMMM D, YYYY')}.`}
            </p>

            <Form.Group className="mb-3">
              <Form.Label>Answer</Form.Label>
              <Form.Control
                type="text"
                value={answer}
                onChange={(e) => setAnswer(e.target.value.toUpperCase())}
                placeholder="e.g. PROVE"
              />
            </Form.Group>

            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save Answer'}
            </Button>
          </Form>

          <hr className="my-4" />

          <h4 className="mb-3">Bulk Import</h4>
          <p className="text-muted" style={{ fontSize: '0.9rem' }}>
            For backfilling many dates at once. One per line: a date, then the answer, e.g.
          </p>
          <pre className="bg-light p-2 rounded" style={{ fontSize: '0.85rem' }}>2026-11-27 SHEAF{"\n"}2026-11-28 WOOZY</pre>
          <Form onSubmit={handleBulkSubmit}>
            <Form.Group className="mb-3">
              <Form.Control
                as="textarea"
                rows={8}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder="2026-11-27 SHEAF&#10;2026-11-28 WOOZY"
              />
            </Form.Group>
            <Button type="submit" variant="primary" disabled={bulkSaving}>
              {bulkSaving ? 'Saving...' : 'Import All'}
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
        </Col>
      </Row>
    </Container>
  );
}

export default AdminGameAnswers;
