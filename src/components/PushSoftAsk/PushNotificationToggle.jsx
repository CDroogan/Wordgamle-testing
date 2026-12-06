import React, { useState, useEffect } from 'react';
import { Form, Spinner } from 'react-bootstrap';
import { toast } from 'react-toastify';
import {
    isPushSupported,
    isIosNotStandalone,
    getNotificationPermission,
    hasActivePushSubscription,
    subscribeToPush,
    unsubscribeFromPush,
} from '../../utils/pushNotifications';

// Soft-Ask #3 from Push_Notification_Opt-In_Touchpoints.pdf - the
// standing toggle on the Settings/Account page, for anyone who dismissed
// (or never saw) the other two soft-asks. Unlike those, this one is a
// real on/off control, not a one-time dismissable ask.
function PushNotificationToggle() {
    const baseURL = import.meta.env.VITE_BASE_URL;
    const useremail = JSON.parse(localStorage.getItem('auth'))?.email;
    const [checking, setChecking] = useState(true);
    const [enabled, setEnabled] = useState(false);
    const [working, setWorking] = useState(false);
    const needsInstallFirst = isIosNotStandalone();
    const permission = getNotificationPermission();

    useEffect(() => {
        let cancelled = false;
        (async () => {
            const active = await hasActivePushSubscription();
            if (!cancelled) {
                setEnabled(active);
                setChecking(false);
            }
        })();
        return () => { cancelled = true; };
    }, []);

    const handleToggle = async (e) => {
        const turnOn = e.target.checked;
        setWorking(true);
        try {
            if (turnOn) {
                await subscribeToPush(baseURL, useremail);
                setEnabled(true);
                toast.success('Push notifications are on.');
            } else {
                await unsubscribeFromPush(baseURL);
                setEnabled(false);
                toast.success('Push notifications are off for this device.');
            }
        } catch (err) {
            toast.error(err.message || 'Could not update push notifications.');
        } finally {
            setWorking(false);
        }
    };

    if (needsInstallFirst) {
        return (
            <div>
                <div className="fw-bold">Push Notifications</div>
                <p className="text-muted mb-0" style={{ fontSize: '0.9rem' }}>
                    Add WordGAMLE to your Home Screen to enable reminders. Tap Share &rarr;{' '}
                    <strong>Add to Home Screen</strong>, then open WordGAMLE from your Home Screen.
                </p>
            </div>
        );
    }

    if (!isPushSupported()) {
        return (
            <div>
                <div className="fw-bold">Push Notifications</div>
                <p className="text-muted mb-0" style={{ fontSize: '0.9rem' }}>
                    Not supported in this browser.
                </p>
            </div>
        );
    }

    return (
        <Form.Check
            type="switch"
            id="push-notifications-toggle"
            label={
                <div>
                    <div className="fw-bold">Push Notifications</div>
                    <div className="text-muted" style={{ fontSize: '0.9rem' }}>
                        {permission === 'denied'
                            ? "Blocked in your browser's site settings - update it there to turn these back on."
                            : 'Reminders to play, Group updates, and more'}
                    </div>
                </div>
            }
            checked={enabled}
            disabled={checking || working || permission === 'denied'}
            onChange={handleToggle}
        />
    );
}

export default PushNotificationToggle;
