import React, { useState } from 'react';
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
  const [date, setDate] = useState(new Date(new Date().setDate(new Date().getDate() - 1)));
  const [answer, setAnswer] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!answer.trim()) {
      toast.error('Please enter the answer.');
      return;
    }

    setSaving(true);
    try {
      const res = await Axios.post(`${baseURL}/games/set-answer.php`, {
        user_id: userId,
        game,
        date: moment(date).format('YYYY-MM-DD'),
        answer: answer.trim(),
      });

      if (res.data.status === 'success') {
        toast.success('Answer saved.');
        setAnswer('');
      } else {
        toast.error(res.data.message || 'Failed to save answer.');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save answer.');
    } finally {
      setSaving(false);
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
                  maxDate={new Date(new Date().setDate(new Date().getDate() - 1))}
                  dateFormat="MMMM d, yyyy"
                  className="form-control"
                />
              </div>
            </Form.Group>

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
        </Col>
      </Row>
    </Container>
  );
}

export default AdminGameAnswers;
