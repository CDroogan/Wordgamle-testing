import React, { useState, useEffect, useCallback } from 'react';
import { Modal, Button, Form, Spinner } from 'react-bootstrap';
import Axios from 'axios';
import { toast } from 'react-toastify';
import {
    isPushSupported,
    isIosNotStandalone,
    isAndroidNotStandalone,
    getNotificationPermission,
    hasAccountPushSubscription,
    subscribeToPush,
} from '../../utils/pushNotifications';
import { hasInstallPromptAvailable, showInstallPrompt } from '../../utils/installPrompt';

// Labels shown next to each preference key - same wording as the
// Manage Notifications mockup (slides 2-3 of the push notification
// design), in the same General/Groups grouping and order.
const GENERAL_LABELS = {
    reminders_to_play: 'Reminders to Play Active Games',
    friend_requests: 'GamleFriend Requests',
    private_messages: 'Private Messages',
    mentions: '@Mentions to you',
};

const GROUP_LABELS = {
    group_game_complete: 'Group Member Game Played',
    period_winner: 'Game Period Leaderboard Complete',
    cumulative_period_winner: 'Cumulative Period (Week, Month, Year) Winner Announcement',
    chat_message: 'New Group Chat Message',
    group_invitations: 'New Group Invitations',
    member_joined: 'New Group Member joins your Group',
    group_renamed: 'Group Renamed',
    scoring_method_change: 'Scoring Method Change',
    game_preference_change: 'Group Member Leaderboard Game Preference change',
    member_removed: 'Member Removed from Group',
    group_deleted: 'Group Deleted',
};

const GENERAL_KEYS = Object.keys(GENERAL_LABELS);
const GROUP_KEYS = Object.keys(GROUP_LABELS);

function ManageNotificationsModal({ show, onHide }) {
    const baseURL = import.meta.env.VITE_BASE_URL;
    const USER_AUTH_DATA = JSON.parse(localStorage.getItem('auth')) || {};
    const userId = USER_AUTH_DATA?.id;

    const [loading, setLoading] = useState(true);
    const [pushEnabled, setPushEnabled] = useState(false);
    const [enabling, setEnabling] = useState(false);
    const [generalPrefs, setGeneralPrefs] = useState({});
    const [groups, setGroups] = useState([]);
    const [selectedGroupId, setSelectedGroupId] = useState(null);

    const loadPreferences = useCallback(async () => {
        if (!userId) return;
        try {
            const res = await Axios.get(`${baseURL}/push/get-preferences.php`, { params: { user_id: userId } });
            if (res.data.status === 'success') {
                setGeneralPrefs(res.data.general || {});
                setGroups(res.data.groups || []);
                setSelectedGroupId((prev) => prev ?? res.data.groups?.[0]?.group_id ?? null);
            }
        } catch (err) {
            // A failed fetch just leaves every toggle at its safe,
            // everything-enabled default until the next time this
            // modal opens - never worth blocking the page over.
        }
    }, [baseURL, userId]);

    useEffect(() => {
        if (!show) return;
        let cancelled = false;
        setLoading(true);
        (async () => {
            const active = await hasAccountPushSubscription(baseURL, USER_AUTH_DATA?.email);
            await loadPreferences();
            if (!cancelled) {
                setPushEnabled(active);
                setLoading(false);
            }
        })();
        return () => { cancelled = true; };
    }, [show, loadPreferences]);

    const needsInstallFirst = isIosNotStandalone();

    // The same server-side flag PushSoftAskPrompt's "Got it" sets after
    // its own install instructions - without it, someone who discovers
    // the need to install by coming straight to this page (rather than
    // via one of the automatic soft-asks) would add WordGAMLE to their
    // Home Screen, relaunch, and never get picked back up, since nothing
    // here would have told the server to expect that. See
    // check-ios-reprompt.php for where this gets read and cleared.
    useEffect(() => {
        if (!show || !needsInstallFirst || !userId) return;
        Axios.post(`${baseURL}/push/set-ios-reprompt-pending.php`, { user_id: userId }).catch(() => {});
    }, [show, needsInstallFirst, userId, baseURL]);

    // Shared by the big "Enable Notifications" button and by clicking any
    // individual checkbox while notifications aren't on yet - either way
    // the result is the same real subscription, with nothing yet opted
    // out of (a fresh account/device has no opt-out rows at all), so a
    // single checkbox click can't end up "the only one checked" the way
    // it might first appear to - everything else is already on by
    // default underneath it.
    const handleEnable = async () => {
        setEnabling(true);
        try {
            await subscribeToPush(baseURL, USER_AUTH_DATA?.email);
            setPushEnabled(true);
            toast.success("You're all set - reminders are on.");
            if (isAndroidNotStandalone() && hasInstallPromptAvailable()) {
                const choice = await showInstallPrompt();
                if (choice) {
                    // Nothing further to do either way - Chrome's own UI
                    // already told the Gamler what happened.
                }
            }
        } catch (err) {
            toast.error(err.message || 'Could not enable push notifications.');
        } finally {
            setEnabling(false);
        }
    };

    const handleToggleGeneral = async (key, nextValue) => {
        if (!pushEnabled) {
            if (needsInstallFirst) {
                toast.error('Push Notifications cannot be enabled until WordGAMLE is added to your Home Screen.');
                return;
            }
            handleEnable();
            return;
        }
        setGeneralPrefs((prev) => ({ ...prev, [key]: nextValue }));
        try {
            await Axios.post(`${baseURL}/push/update-preference.php`, {
                user_id: userId,
                pref_key: key,
                enabled: nextValue,
            });
        } catch (err) {
            setGeneralPrefs((prev) => ({ ...prev, [key]: !nextValue }));
            toast.error('Could not save that - please try again.');
        }
    };

    const handleToggleGroup = async (key, nextValue) => {
        if (!pushEnabled) {
            if (needsInstallFirst) {
                toast.error('Push Notifications cannot be enabled until WordGAMLE is added to your Home Screen.');
                return;
            }
            handleEnable();
            return;
        }
        if (!selectedGroupId) return;
        setGroups((prev) =>
            prev.map((g) =>
                g.group_id === selectedGroupId ? { ...g, prefs: { ...g.prefs, [key]: nextValue } } : g
            )
        );
        try {
            await Axios.post(`${baseURL}/push/update-preference.php`, {
                user_id: userId,
                pref_key: key,
                group_id: selectedGroupId,
                enabled: nextValue,
            });
        } catch (err) {
            setGroups((prev) =>
                prev.map((g) =>
                    g.group_id === selectedGroupId ? { ...g, prefs: { ...g.prefs, [key]: !nextValue } } : g
                )
            );
            toast.error('Could not save that - please try again.');
        }
    };

    const selectedGroup = groups.find((g) => g.group_id === selectedGroupId);

    return (
        <Modal show={show} onHide={onHide} centered scrollable>
            <Modal.Header closeButton>
                <Modal.Title>Manage Notifications</Modal.Title>
            </Modal.Header>
            <Modal.Body>
                {loading ? (
                    <div className="text-center py-3">
                        <Spinner animation="border" size="sm" />
                    </div>
                ) : (
                    <>
                        <p className="text-muted mb-3" style={{ fontSize: '0.85rem' }}>
                            Opt in or out of any Push Notification below at any time. These are separate from your Bell
                            Notifications and emails, which you'll always keep receiving.
                        </p>

                        {needsInstallFirst && (
                            <div className="mb-3 p-3 border rounded bg-light">
                                <p className="mb-2">
                                    In order to <strong>Enable Notifications</strong>, you'll need to add WordGAMLE to
                                    your <strong>Home Screen</strong>. Here's how:
                                </p>
                                <p className="text-muted mb-2" style={{ fontSize: '0.9rem' }}>
                                    Tap your browser's bottom menu and click <strong>Share</strong>, then{' '}
                                    <strong>Options</strong>, then <strong>Add to Home Screen</strong>.
                                </p>
                                <p className="text-muted mb-0" style={{ fontSize: '0.9rem' }}>
                                    Once added, <strong>open WordGAMLE from your Home Screen</strong> icon.
                                </p>
                            </div>
                        )}

                        {!pushEnabled && !needsInstallFirst && isPushSupported() && (
                            <div className="mb-3 p-3 border rounded bg-light">
                                <Button variant="primary" size="sm" onClick={handleEnable} disabled={enabling} className="me-2">
                                    {enabling ? 'Turning On...' : 'Enable Notifications'}
                                </Button>
                                <Button variant="outline-secondary" size="sm" onClick={onHide}>
                                    Not now
                                </Button>
                                <div className="text-muted mt-2" style={{ fontSize: '0.85rem' }}>
                                    Opt out of any at any time.
                                </div>
                            </div>
                        )}

                        {!pushEnabled && !needsInstallFirst && !isPushSupported() && (
                            <p className="text-danger mb-3" style={{ fontSize: '0.9rem' }}>
                                Push notifications are not supported in this browser.
                            </p>
                        )}

                        <div className="fw-bold mb-2">General</div>
                        {GENERAL_KEYS.map((key) => (
                            <Form.Check
                                key={key}
                                type="checkbox"
                                id={`pref-general-${key}`}
                                label={GENERAL_LABELS[key]}
                                className="mb-2"
                                checked={pushEnabled && !!generalPrefs[key]}
                                onChange={(e) => handleToggleGeneral(key, e.target.checked)}
                            />
                        ))}

                        <div className="fw-bold mt-4 mb-2">Groups</div>
                        {groups.length === 0 ? (
                            <p className="text-muted" style={{ fontSize: '0.9rem' }}>
                                You're not in any groups yet.
                            </p>
                        ) : (
                            <>
                                <Form.Select
                                    size="sm"
                                    className="mb-3"
                                    value={selectedGroupId ?? ''}
                                    onChange={(e) => setSelectedGroupId(Number(e.target.value))}
                                >
                                    {groups.map((g) => (
                                        <option key={g.group_id} value={g.group_id}>
                                            {g.group_name}
                                        </option>
                                    ))}
                                </Form.Select>
                                {GROUP_KEYS.map((key) => (
                                    <Form.Check
                                        key={key}
                                        type="checkbox"
                                        id={`pref-group-${key}`}
                                        label={GROUP_LABELS[key]}
                                        className="mb-2"
                                        checked={pushEnabled && !!selectedGroup?.prefs?.[key]}
                                        onChange={(e) => handleToggleGroup(key, e.target.checked)}
                                    />
                                ))}
                            </>
                        )}
                    </>
                )}
            </Modal.Body>
        </Modal>
    );
}

export default ManageNotificationsModal;
