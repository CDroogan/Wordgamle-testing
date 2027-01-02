import React, { useState, useEffect } from 'react';
import { Modal, Button, Form, FloatingLabel } from 'react-bootstrap';
import { toast } from 'react-toastify';
import moment from 'moment-timezone';
import { isSpotleGraceActive, getSpotleGameNumber, textHasGameNumber } from '../../../../utils/gracePeriod';

const SpotleScoreModal = ({ showForm, handleFormClose, onSubmit, score, setScore, loginUsername }) => {
  const [isPasted, setIsPasted] = useState(false);
  const [gameNumber, setGameNumber] = useState(null);

  useEffect(() => {
    setGameNumber(getSpotleGameNumber());

    // Spotle's number changes at EASTERN midnight for every Gamler, not
    // each Gamler's own local midnight (unlike Wordle's equivalent check,
    // which watches the browser's own local hour) - so this watches the
    // current Eastern hour instead, via moment-timezone, or a Gamler
    // outside Eastern time could see yesterday's game number well after
    // their own clock rolls into a new local day, or the reverse.
    const interval = setInterval(() => {
      const easternNow = moment().tz('America/New_York');
      if (easternNow.hours() === 0 && easternNow.minutes() === 0) {
        setGameNumber(getSpotleGameNumber());
      }
    }, 60 * 1000);

    // Recompute immediately whenever the tab regains focus, so a paused
    // interval (mobile browsers routinely pause this while backgrounded)
    // can't leave this stale.
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        setGameNumber(getSpotleGameNumber());
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  const handlePaste = (event) => {
    const pastedData = event.clipboardData.getData('Text');
    const spotleTextExists = pastedData.includes('Spotle');
    const hasGuessRow = pastedData
      .split('\n')
      .some(l => /^[⬜🟩🟨]+$/u.test(l.trim()));
    const todaysNumberExists = textHasGameNumber(pastedData, gameNumber);
    // For up to 3 hours after Eastern midnight, also accept yesterday's
    // (Eastern) result - it still gets filed under yesterday's Eastern
    // date correctly (see SpotlePlayService.jsx's onSubmit), this just
    // lets it in the door.
    const previousNumberExists = isSpotleGraceActive() &&
        textHasGameNumber(pastedData, gameNumber - 1);

    if (!spotleTextExists) {
      toast.error('This is not a Spotle game score!', { position: 'top-center' });
    } else if (!hasGuessRow) {
      toast.error('Could not read a result grid from that paste.', { position: 'top-center' });
    } else if (!todaysNumberExists && !previousNumberExists) {
      toast.error('This is not today\'s game result', { position: 'top-center' });
    } else {
      setIsPasted(true);
      setScore(pastedData);
    }

    event.preventDefault();
  };

  const handleChange = (event) => {
    if (isPasted) {
      event.preventDefault();
    } else {
      setScore(event.target.value);
    }
  };

  return (
    <Modal show={showForm} onHide={handleFormClose}>
      <Modal.Header closeButton>
        <p>Game No: {gameNumber}</p>
      </Modal.Header>
      <Modal.Body>
        <Form onSubmit={onSubmit}>
          <Form.Group className="mb-3" controlId="formBasicName">
            <Form.Label>Name</Form.Label>
            <Form.Control type="text" placeholder="Enter Name" value={loginUsername} readOnly />
          </Form.Group>
          <Form.Group className="mb-3" controlId="formBasicScore">
            <Form.Label>Paste Result</Form.Label>
            <FloatingLabel controlId="floatingTextarea2" label="">
              <Form.Control
                as="textarea"
                value={score}
                onChange={handleChange}
                onPaste={handlePaste}
                style={{ height: '100px' }}
              />
            </FloatingLabel>
          </Form.Group>
          <Button variant="primary" type="submit">
            Submit
          </Button>
        </Form>
      </Modal.Body>
      <Modal.Footer>
        <Button variant="secondary" onClick={handleFormClose}>
          Close
        </Button>
      </Modal.Footer>
    </Modal>
  );
};

export default SpotleScoreModal;
