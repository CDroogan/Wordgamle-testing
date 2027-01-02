import React, { useState } from 'react';
import { Modal, Button, Form, FloatingLabel } from 'react-bootstrap';
import { toast } from 'react-toastify';

// Unlike every other game's Score Modal, this one has no "does the pasted
// number match today's expected number" check - Spotle has no known
// epoch/launch date to calculate an expected number from (see
// gracePeriod.js's isSpotleGraceActive note), so any Spotle-shaped paste
// is accepted and its own number is just extracted/stored as-is.
const SpotleScoreModal = ({ showForm, handleFormClose, onSubmit, score, setScore, loginUsername }) => {
  const [isPasted, setIsPasted] = useState(false);

  const handlePaste = (event) => {
    const pastedData = event.clipboardData.getData('Text');
    const spotleTextExists = pastedData.includes('Spotle.io');
    const hasGuessRow = pastedData
      .split('\n')
      .some(l => /^[⬜🟩🟨]+$/u.test(l.trim()));

    if (!spotleTextExists) {
      toast.error('This is not a Spotle game score!', { position: 'top-center' });
    } else if (!hasGuessRow) {
      toast.error('Could not read a result grid from that paste.', { position: 'top-center' });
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
        <p>Spotle</p>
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
