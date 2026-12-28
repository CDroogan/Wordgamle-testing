import { precacheAndRoute } from 'workbox-precaching';
import { clientsClaim } from 'workbox-core';

// Everything the old generateSW setup did automatically (precaching the
// build's own static assets so a deploy takes effect for an already-open
// tab - see main.jsx's registerSW/onNeedRefresh) still happens here;
// injectManifest just means this file is now hand-written instead of
// fully auto-generated, so a push event handler can be added below -
// generateSW has no way to add custom runtime logic like that at all.
// Unlike generateSW, injectManifest doesn't add these two calls on its
// own - skip the usual wait for every other tab to close, and take
// control of already-open pages immediately, same as before.
self.skipWaiting();
clientsClaim();

precacheAndRoute(self.__WB_MANIFEST);

// A push message never carries anything to look at by itself - it's
// just the trigger; the actual title/body/link ride along in the
// payload the server sent (see push/_push_helpers.php's
// push_send_to_user), which this turns into the notification the
// Gamler actually sees.
self.addEventListener('push', (event) => {
    let data = {};
    try {
        data = event.data ? event.data.json() : {};
    } catch (e) {
        data = {};
    }

    const title = data.title || 'WordGAMLE';
    const options = {
        body: data.body || '',
        icon: '/pwa-192x192.png',
        // Android renders the status bar's small icon as a plain white
        // silhouette using only this image's alpha channel - pwa-192x192.png
        // is fully opaque everywhere (including its white background), so
        // Android had nothing but a solid filled square to draw, which
        // showed up as a blank white box instead of the logo's shape.
        // badge-icon-192x192.png is the same logo with everything outside
        // its ink made transparent instead.
        badge: '/badge-icon-192x192.png',
        data: { url: data.url || '/' },
    };

    // Optional avatar override for the small icon (replaces the default
    // WordGAMLE logo with the Gamler's own profile photo) - distinct
    // from the large banner image below. A full-size photo rendered as
    // that large banner looked stretched/odd for a small square avatar,
    // especially on desktop, so avatars use this smaller slot instead.
    if (data.icon) {
        options.icon = data.icon;
    }

    // Optional large banner image (an Award graphic) - the server only
    // includes this field for notification types that actually have
    // one (see push/_push_helpers.php and each game's create-score.php),
    // so most pushes simply omit it.
    if (data.image) {
        options.image = data.image;
    }

    event.waitUntil(self.registration.showNotification(title, options));
});

// Tapping the notification should bring an already-open WordGAMLE tab to
// the front rather than opening a duplicate one, and only open a new tab
// if there's genuinely none open.
self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const targetUrl = (event.notification.data && event.notification.data.url) || '/';

    event.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
            for (const client of clientList) {
                if (client.url.includes(targetUrl) && 'focus' in client) {
                    return client.focus();
                }
            }
            if (self.clients.openWindow) {
                return self.clients.openWindow(targetUrl);
            }
        })
    );
});
