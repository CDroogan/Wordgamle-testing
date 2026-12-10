import React, { useState } from 'react';
import { Modal, Alert, Button } from 'react-bootstrap';
import { toast } from 'react-toastify';
import { isIosNotStandalone, isAndroidNotStandalone, subscribeToPush, markIosInstallRepromptPending } from '../../utils/pushNotifications';
import { hasInstallPromptAvailable, showInstallPrompt } from '../../utils/installPrompt';

// Shared by all three soft-asks (see Push_Notification_Opt-In_Touchpoints.pdf) -
// same iPhone-not-installed swap, same enable/dismiss behavior, just
// rendered as a modal (Soft-Ask #1) or an inline banner (Soft-Ask #2).
// Soft-Ask #3 (the Settings page toggle) is its own component - it's a
// persistent on/off control, not a one-time dismissable ask.
function PushSoftAskPrompt({ as, title, body, enableLabel, dismissLabel, onDismiss }) {
    const baseURL = import.meta.env.VITE_BASE_URL;
    const useremail = JSON.parse(localStorage.getItem('auth'))?.email;
    const [subscribing, setSubscribing] = useState(false);
    // Android doesn't need installing for push to work at all - this is
    // only shown as a separate, purely optional nudge once notifications
    // are already on, never instead of the real enable button.
    const [showAndroidInstallNudge, setShowAndroidInstallNudge] = useState(false);
    // iOS DOES need installing first - the real permission prompt is a
    // dead end otherwise - but that's a second screen shown only after
    // the person has already seen the normal "Congrats.../Enable
    // Notifications" ask and clicked it, same as Android's nudge above.
    // This used to be computed eagerly and used to pick the FIRST thing
    // shown, which skipped the initial ask entirely for any non-
    // installed iPhone (see Push_Notification_Opt-In_Touchpoints.pdf -
    // the install instructions are step 2, never step 1).
    const [showIosInstallPrompt, setShowIosInstallPrompt] = useState(false);

    const handleEnable = async () => {
        if (isIosNotStandalone()) {
            setShowIosInstallPrompt(true);
            return;
        }
        setSubscribing(true);
        try {
            await subscribeToPush(baseURL, useremail);
            toast.success("You're all set - reminders are on.");
            if (isAndroidNotStandalone() && hasInstallPromptAvailable()) {
                setShowAndroidInstallNudge(true);
            } else {
                onDismiss();
            }
        } catch (err) {
            toast.error(err.message || 'Could not enable push notifications.');
        } finally {
            setSubscribing(false);
        }
    };

    const handleInstall = async () => {
        await showInstallPrompt();
        onDismiss();
    };

    // iOS has no equivalent "Install" button - installing is the manual
    // Share -> Add to Home Screen steps shown below, and the only way to
    // pick the thread back up afterward is the pending flag consumed by
    // Layout.jsx on the next standalone launch (see
    // markIosInstallRepromptPending's own comment).
    const handleIosInstructionsAcknowledge = () => {
        markIosInstallRepromptPending();
        onDismiss();
    };

    let content;
    if (showAndroidInstallNudge) {
        content = (
            <>
                <p className="mb-3">
                    Add WordGAMLE to your Home Screen (like an app!) for convenience and quick access.
                </p>
                <Button variant="primary" size="sm" className="me-2" onClick={handleInstall}>
                    Install
                </Button>
                <Button variant="outline-secondary" size="sm" onClick={onDismiss}>
                    Cancel
                </Button>
            </>
        );
    } else if (showIosInstallPrompt) {
        content = (
            <>
                <p className="mb-2">Add WordGAMLE to your Home Screen for quick access and to enable Notifications.</p>
                <p className="text-muted mb-3" style={{ fontSize: '0.9rem' }}>
                    Tap Share on your browser's menu, then <strong>Add to Home Screen</strong>. Once added, open WordGAMLE from your Home Screen icon.
                </p>
                <Button variant="outline-secondary" size="sm" onClick={handleIosInstructionsAcknowledge}>
                    Got it
                </Button>
            </>
        );
    } else {
        content = (
            <>
                <p className="mb-3">{body}</p>
                <Button variant="primary" size="sm" className="me-2" onClick={handleEnable} disabled={subscribing}>
                    {subscribing ? 'Turning On...' : enableLabel}
                </Button>
                <Button variant="outline-secondary" size="sm" onClick={onDismiss}>
                    {dismissLabel}
                </Button>
            </>
        );
    }

    if (as === 'banner') {
        return (
            <Alert variant="light" className="border shadow-sm mb-3">
                {title && <div className="fw-bold mb-1">{title}</div>}
                {content}
            </Alert>
        );
    }

    return (
        <Modal show onHide={onDismiss} centered>
            <Modal.Body>
                {title && <h5 className="mb-3">{title}</h5>}
                {content}
            </Modal.Body>
        </Modal>
    );
}

export default PushSoftAskPrompt;
