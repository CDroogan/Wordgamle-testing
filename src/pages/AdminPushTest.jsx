import React, { useState } from 'react';
import Axios from 'axios';
import { Container, Row, Col, Form, Button } from 'react-bootstrap';
import { toast } from 'react-toastify';
import { isPushSupported, subscribeToPush } from '../utils/pushNotifications';

// Admin-only (gated by AdminRoute in App.jsx), and purely a test tool for
// trying out the push notification foundation end to end - not part of
// the real soft-ask flows planned for later. Two steps, matching the two
// things that have to work before any of those flows mean anything:
// actually getting a subscription saved, and actually getting a real
// notification to arrive from it.
function AdminPushTest() {
    const baseURL = import.meta.env.VITE_BASE_URL;
    const USER_AUTH_DATA = JSON.parse(localStorage.getItem('auth')) || {};
    const userId = USER_AUTH_DATA?.id;
    const loginuserEmail = USER_AUTH_DATA?.email;

    const [subscribing, setSubscribing] = useState(false);
    const [subscribed, setSubscribed] = useState(false);

    const [targetEmail, setTargetEmail] = useState(loginuserEmail || '');
    const [title, setTitle] = useState('WordGAMLE');
    const [body, setBody] = useState('If you can see this, push notifications are working!');
    const [sending, setSending] = useState(false);
    const [lastResult, setLastResult] = useState(null);

    const handleEnable = async () => {
        setSubscribing(true);
        try {
            await subscribeToPush(baseURL, loginuserEmail);
            setSubscribed(true);
            toast.success('Subscribed - this browser can now receive a test push.');
        } catch (err) {
            toast.error(err.message || 'Could not enable push notifications.');
        } finally {
            setSubscribing(false);
        }
    };

    const handleSendTest = async (e) => {
        e.preventDefault();
        setSending(true);
        setLastResult(null);
        try {
            const res = await Axios.post(`${baseURL}/push/send-test-push.php`, {
                user_id: userId,
                target_useremail: targetEmail.trim(),
                title: title.trim(),
                body: body.trim(),
            });
            setLastResult(res.data);
            if (res.data.status === 'success') {
                toast.success(`Sent to ${res.data.sent} device(s)${res.data.failed ? `, ${res.data.failed} failed` : ''}.`);
            } else {
                toast.error(res.data.message || 'Send failed.');
            }
        } catch (err) {
            toast.error(err.response?.data?.message || 'Send failed.');
        } finally {
            setSending(false);
        }
    };

    return (
        <Container className="mt-5">
            <Row className="justify-content-center">
                <Col md={6}>
                    <h2 className="mb-4">Push Notifications - Test</h2>
                    <p className="text-muted" style={{ fontSize: '0.9rem' }}>
                        A test tool for the push notification foundation - not one of the real soft-ask prompts planned
                        later. Step 1 saves a subscription for this browser/device. Step 2 sends a real push to any
                        account's saved subscriptions, to confirm one actually arrives.
                    </p>

                    <hr className="my-4" />

                    <h4 className="mb-3">1. Enable Push Notifications (this device)</h4>
                    {!isPushSupported() ? (
                        <p className="text-danger">
                            This browser doesn't support push notifications right now - on iPhone, that means either iOS
                            is below 16.4, or WordGAMLE hasn't been added to the Home Screen yet (Safari only allows push
                            for an installed, standalone app).
                        </p>
                    ) : (
                        <>
                            <p className="mb-2"><strong>Account:</strong> {loginuserEmail}</p>
                            <Button variant="primary" onClick={handleEnable} disabled={subscribing}>
                                {subscribing ? 'Enabling...' : subscribed ? 'Enabled - Re-check' : 'Enable Push Notifications'}
                            </Button>
                        </>
                    )}

                    <hr className="my-4" />

                    <h4 className="mb-3">2. Send a Test Push</h4>
                    <Form onSubmit={handleSendTest}>
                        <Form.Group className="mb-3">
                            <Form.Label>Send To (account email)</Form.Label>
                            <Form.Control
                                type="text"
                                value={targetEmail}
                                onChange={(e) => setTargetEmail(e.target.value)}
                                placeholder="e.g. cassandradroogan@gmail.com"
                            />
                        </Form.Group>
                        <Form.Group className="mb-3">
                            <Form.Label>Title</Form.Label>
                            <Form.Control type="text" value={title} onChange={(e) => setTitle(e.target.value)} />
                        </Form.Group>
                        <Form.Group className="mb-3">
                            <Form.Label>Body</Form.Label>
                            <Form.Control
                                as="textarea"
                                rows={2}
                                value={body}
                                onChange={(e) => setBody(e.target.value)}
                            />
                        </Form.Group>
                        <Button type="submit" variant="warning" disabled={sending}>
                            {sending ? 'Sending...' : 'Send Test Push'}
                        </Button>
                    </Form>

                    {lastResult && (
                        <div className="mt-3">
                            <pre className="bg-light p-2 rounded" style={{ fontSize: '0.85rem' }}>
                                {JSON.stringify(lastResult, null, 2)}
                            </pre>
                        </div>
                    )}
                </Col>
            </Row>
        </Container>
    );
}

export default AdminPushTest;
