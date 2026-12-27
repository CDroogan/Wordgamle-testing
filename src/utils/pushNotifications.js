import axios from 'axios';

// iPadOS 13+ identifies itself as a Mac in the user agent - the extra
// touch-points check is what actually tells a real Mac apart from an
// iPad pretending to be one.
function isIosDevice() {
    if (typeof navigator === 'undefined') return false;
    return (
        /iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
    );
}

export function isRunningStandalone() {
    if (typeof window === 'undefined') return false;
    return (
        window.matchMedia?.('(display-mode: standalone)').matches ||
        window.navigator.standalone === true
    );
}

// The one case a soft-ask needs to detect and route differently: an
// iPhone/iPad that hasn't been added to the Home Screen yet, where the
// real permission prompt is a dead end no matter what - see
// Push_Notification_Opt-In_Touchpoints.pdf's "iPhone Wrinkle".
export function isIosNotStandalone() {
    return isIosDevice() && !isRunningStandalone();
}

// Android doesn't need to be installed for push to work at all (unlike
// iOS) - this is only for the separate, purely-optional "Add to Home
// Screen" nudge offered right after enabling notifications.
export function isAndroidNotStandalone() {
    return typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent) && !isRunningStandalone();
}

// An iPhone that just got shown the "Add to Home Screen" instructions
// has no way to finish enabling push in that same visit - the real
// permission prompt is unavailable until the next launch, from the
// Home Screen icon (see Push_Notification_Opt-In_Touchpoints.pdf's
// "Well done!" step). This persists across that gap (closing Safari,
// adding the icon, relaunching standalone) so the app can pick the
// thread back up and finish the job, instead of leaving the Gamler
// installed but still not actually subscribed with no further nudge.
const IOS_REPROMPT_PENDING_KEY = 'wordgamle_ios_push_reprompt_pending';

export function markIosInstallRepromptPending() {
    try {
        localStorage.setItem(IOS_REPROMPT_PENDING_KEY, '1');
    } catch (e) {
        // localStorage unavailable (private browsing, etc.) - the Gamler
        // just won't get the automatic follow-up; Manage Notifications
        // is still there to turn it on by hand.
    }
}

export function consumeIosInstallRepromptPending() {
    try {
        const pending = localStorage.getItem(IOS_REPROMPT_PENDING_KEY) === '1';
        if (pending) localStorage.removeItem(IOS_REPROMPT_PENDING_KEY);
        return pending;
    } catch (e) {
        return false;
    }
}

// Safe to call even where the Notification API doesn't exist at all
// (older browsers, or iOS before it's installed) - callers shouldn't
// need their own typeof guard just to read this.
export function getNotificationPermission() {
    if (typeof Notification === 'undefined') return 'unsupported';
    return Notification.permission;
}

// Whether a soft-ask should be offered at all right now: never once the
// browser has already decided (granted or denied - re-asking either one
// is either pointless or against policy), and otherwise only where
// there's a real path to a working subscription - either push is
// supported outright, or this is the iPhone-not-yet-installed case the
// soft-ask can route to install instructions instead.
export function shouldOfferSoftAsk() {
    const permission = getNotificationPermission();
    if (permission === 'granted' || permission === 'denied') return false;
    return isPushSupported() || isIosNotStandalone();
}

// Whether THIS device already has a saved subscription - used so a
// return visit to the Settings toggle (or a soft-ask) reflects reality
// instead of always starting from "off".
export async function hasActivePushSubscription() {
    if (!isPushSupported()) return false;
    try {
        const registration = await navigator.serviceWorker.getRegistration();
        if (!registration) return false;
        const subscription = await registration.pushManager.getSubscription();
        return !!subscription;
    } catch (e) {
        return false;
    }
}

// Whether the Gamler CURRENTLY LOGGED IN has their own saved
// subscription matching this browser's PushManager subscription - unlike
// hasActivePushSubscription() above, which only knows the browser holds
// *some* subscription (quite possibly saved under a different account,
// on a shared device several Gamlers log into), this confirms the
// server actually has a row for this specific account. Without this
// distinction, once any one account on a device subscribes, every other
// account that ever logs in on that same browser would see "already
// enabled" and never get an Enable button to click - leaving it with no
// subscription of its own, forever.
export async function hasAccountPushSubscription(baseURL, useremail) {
    if (!isPushSupported() || !useremail) return false;
    try {
        const registration = await navigator.serviceWorker.getRegistration();
        if (!registration) return false;
        const subscription = await registration.pushManager.getSubscription();
        if (!subscription) return false;
        const res = await axios.post(`${baseURL}/push/check-subscription.php`, {
            useremail,
            endpoint: subscription.endpoint,
        });
        return !!(res.data.status === 'success' && res.data.subscribed);
    } catch (e) {
        return false;
    }
}

// The reverse of subscribeToPush: removes THIS device's subscription
// only (both locally and from the backend), leaving any other device's
// subscription for the same account untouched.
export async function unsubscribeFromPush(baseURL) {
    if (!isPushSupported()) return;
    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration) return;
    const subscription = await registration.pushManager.getSubscription();
    if (!subscription) return;

    const endpoint = subscription.endpoint;
    await subscription.unsubscribe();
    await axios.post(`${baseURL}/push/delete-subscription.php`, { endpoint });
}

// Whether THIS visit could possibly receive a push at all - not "has
// this Gamler ever enabled it," just "does the browser support the
// pieces this needs, right now." On iPhone this is false unless the
// site is both on iOS 16.4+ AND currently running standalone (launched
// from the Home Screen icon, not a regular Safari tab) - both have to
// be true, and this single check already captures both, since Safari
// simply doesn't expose PushManager at all outside that combination.
export function isPushSupported() {
    return (
        typeof window !== 'undefined' &&
        'serviceWorker' in navigator &&
        'PushManager' in window &&
        'Notification' in window
    );
}

// pushManager.subscribe() needs the VAPID public key as a raw byte
// array, not the base64url text form it's stored/transmitted as.
function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; i++) {
        outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
}

// Full round trip: ask the phone for permission (if not already
// decided), subscribe this browser with our VAPID key, and save that
// subscription against the Gamler's account so the backend has
// somewhere to actually send to. Throws with a message meant to be
// shown as-is (toast.error(err.message)) on anything that stops this
// from completing.
export async function subscribeToPush(baseURL, useremail) {
    if (!isPushSupported()) {
        throw new Error('Push notifications are not supported in this browser.');
    }

    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
        throw new Error('Permission was not granted.');
    }

    const keyRes = await axios.get(`${baseURL}/push/get-vapid-public-key.php`);
    if (keyRes.data.status !== 'success') {
        throw new Error(keyRes.data.message || 'Push notifications are not configured on the server yet.');
    }

    const registration = await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
        subscription = await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(keyRes.data.publicKey),
        });
    }

    await axios.post(`${baseURL}/push/save-subscription.php`, {
        useremail,
        subscription: subscription.toJSON(),
    });

    return subscription;
}
