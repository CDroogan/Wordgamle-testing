import React from 'react';
import { Modal } from 'react-bootstrap';

// Shared by every "award" stat tile (One Hit Wordler, One Hit Phrazler,
// Deuces) that's clickable to show exactly which dates earned it,
// instead of just the total count. Takes already-formatted, already-
// sorted display strings rather than raw dates, since Phrazle's own
// AM/PM split needs a different label than Wordle's plain date - each
// caller knows its own format, this modal just lists whatever it's given.
function AwardDatesModal({ show, onHide, title, items }) {
  return (
    <Modal show={show} onHide={onHide} centered>
      <Modal.Header closeButton>
        <Modal.Title>{title}</Modal.Title>
      </Modal.Header>
      <Modal.Body style={{ maxHeight: '60vh', overflowY: 'auto' }}>
        {!items || items.length === 0 ? (
          <p className="text-muted mb-0">No dates to show yet.</p>
        ) : (
          <ul className="mb-0 ps-3">
            {items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        )}
      </Modal.Body>
    </Modal>
  );
}

export default AwardDatesModal;
