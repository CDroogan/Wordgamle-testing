import React, { useState } from 'react';
import { Modal, Alert, Button } from 'react-bootstrap';
import { toast } from 'react-toastify';
import Axios from 'axios';
import { isIosNotStandalone, isAndroidNotStandalone, subscribeToPush } from '../../utils/pushNotifications';
import { hasInstallPromptAvailable, showInstallPrompt } from '../../utils/installPrompt';

// Shown in place of whichever soft-ask's own title brought the Gamler
// here, once they're on the "Add to Home Screen" instructions screen -
// repeating that title again (e.g. "Congrats on your first WordGAMLE
// entry!") didn't make sense a second time in a row.
const IOS_INSTALL_TITLE = 'WordGAMLE not yet installed.';

// Shared by all three soft-asks (see Push_Notification_Opt-In_Touchpoints.pdf) -
// same iPhone-not-installed swap, same enable/dismiss behavior, just
// rendered as a modal (Soft-Ask #1) or an inline banner (Soft-Ask #2).
// Soft-Ask #3 (the Settings page toggle) is its own component - it's a
// persistent on/off control, not a one-time dismissable ask.
function PushSoftAskPrompt({ as, title, body, enableLabel, dismissLabel, onDismiss }) {
    const baseURL = import.meta.env.VITE_BASE_URL;
    const authData = JSON.parse(localStorage.getItem('auth')) || {};
    const useremail = authData.email;
    const userId = authData.id;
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
            // Set as soon as the install instructions are shown, not only
            // if "Got it" is later tapped - the instructions themselves
            // send the person away to Safari's Share menu to actually
            // install, and there's no guarantee they come back and tap
            // anything here first (they may swipe away mid-read, close
            // the modal some other way, or just get interrupted). Setting
            // it here instead means the "Boom!" follow-up still fires on
            // their next standalone relaunch no matter how they leave
            // this screen.
            Axios.post(`${baseURL}/push/set-ios-reprompt-pending.php`, { user_id: userId }).catch(() => {});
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

    // The reprompt-pending flag itself is already set the moment the
    // install instructions are shown (see handleEnable above) - this just
    // closes the modal once the person has read them.
    const handleIosInstructionsAcknowledge = () => {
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
                <p className="mb-2">
                    For <strong>quick access</strong> and in order to <strong>enable Notifications</strong>, add WordGAMLE to
                    your <strong>Home Screen</strong>. Here's how:
                </p>
                <p className="text-muted mb-2" style={{ fontSize: '0.9rem' }}>
                    While on the WordGAMLE site, tap your browser's bottom menu and click <strong>Share</strong>, then{' '}
                    <strong>Options</strong>, then <strong>Add to Home Screen</strong>.
                </p>
                <p className="text-muted mb-3" style={{ fontSize: '0.9rem' }}>
                    Once added, <strong>open WordGAMLE from your Home Screen</strong> icon.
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

    const displayTitle = showIosInstallPrompt ? IOS_INSTALL_TITLE : title;

    if (as === 'banner') {
        return (
            <Alert variant="light" className="border shadow-sm mb-3">
                {displayTitle && <div className="fw-bold mb-1">{displayTitle}</div>}
                {content}
            </Alert>
        );
    }

    return (
        <Modal show onHide={onDismiss} centered>
            <Modal.Body>
                {displayTitle && <h5 className="mb-3">{displayTitle}</h5>}
                {content}
            </Modal.Body>
        </Modal>
    );
}

export default PushSoftAskPrompt;
