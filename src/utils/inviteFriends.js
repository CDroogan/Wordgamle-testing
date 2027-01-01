import Axios from 'axios';

// Shares a block of text via the OS share sheet on mobile devices, or
// copies it to the clipboard on Desktop. Desktop skips navigator.share()
// entirely even when the browser supports it, because Windows' native
// Share panel only accepts a separate `url` field and silently drops
// `text` - no combination of fields can make it show a full message, so
// copying straight to the clipboard is the only way to guarantee Desktop
// gets the complete text every time.
export async function shareText(message, title = 'Join WordGAMLE!') {
    const shareData = { title, text: message };
    const isMobileDevice = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

    if (isMobileDevice && navigator.share) {
        try {
            await navigator.share(shareData);
        } catch (err) {
            console.error('Share failed:', err);
        }
    } else {
        try {
            await navigator.clipboard.writeText(message);
            alert('Invite message copied to clipboard!');
        } catch (err) {
            alert('Could not copy. Please share manually.');
        }
    }
}

// Shared "Invite Friends" (site-only, no group) share-sheet logic used by
// both the Home page's clickable link (Home.jsx) and the header menu's
// button (Headerbar.jsx), so the two entry points can never drift apart.
// Looks up the inviter's OWN current name/privacy status fresh (rather
// than trusting whatever the caller already has on hand, which may be
// stale) so a Gamler with Privacy Please on never has their full name
// embedded in a message they send out, even though it's their own name
// they'd be sharing by choice - the setting means "never shown", full stop.
export async function shareInviteFriends({ userId }) {
    const frontendURL = window.location.origin;
    const baseURL = import.meta.env.VITE_BASE_URL;
    let fullName = 'A friend';
    if (userId) {
        try {
            const res = await Axios.get(`${baseURL}/user/get-user-by-id.php`, { params: { user_id: userId } });
            if (res.data.success) {
                const { username, first_name, last_name, hide_full_name } = res.data.user;
                if (hide_full_name) {
                    fullName = username || 'A friend';
                } else if (first_name && last_name) {
                    fullName = `${first_name} ${last_name}`;
                }
            }
        } catch (e) {
            // Falls back to "A friend" - never worth blocking the invite over.
        }
    }
    const registerUrl = userId
        ? `${frontendURL}/register?invited_by=${btoa(userId)}`
        : frontendURL;

    // This link already bypasses the site's Casa password gate (see
    // Layout.jsx's always-unlocked routes), so the note below is purely
    // informational - for if this message gets forwarded on its own,
    // without the link, to someone who then tries to visit the site
    // directly.
    const message = `${fullName} has invited you to create an account on WordGAMLE!\n${registerUrl}\n\n👉 Note that WordGAMLE is password protected. Anyone who logs on without an Invite from an existing Gamler will need to enter ‘Casa’ (case sensitive) to gain access.`;

    await shareText(message);
}
