// Chrome fires beforeinstallprompt asynchronously, once, often within
// moments of the page loading - if nothing is listening for it at that
// exact moment, it's gone for the rest of this page load. Capturing it
// at app startup (see main.jsx) and holding onto it here is the only way
// a soft-ask shown much later (after a Gamler actually clicks "Turn On
// Notifications") can still offer the install nudge Chrome would
// otherwise have shown unprompted.
let deferredPrompt = null;

export function captureInstallPrompt() {
    window.addEventListener('beforeinstallprompt', (event) => {
        event.preventDefault();
        deferredPrompt = event;
    });
}

export function hasInstallPromptAvailable() {
    return !!deferredPrompt;
}

// Resolves to Chrome's own { outcome: 'accepted' | 'dismissed' }, or null
// if there was nothing captured to show. Consumes the captured event -
// it can only be used once per time Chrome fires it.
export async function showInstallPrompt() {
    if (!deferredPrompt) return null;
    const prompt = deferredPrompt;
    deferredPrompt = null;
    prompt.prompt();
    return prompt.userChoice;
}
