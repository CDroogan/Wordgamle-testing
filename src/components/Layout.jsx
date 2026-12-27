import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import Axios from 'axios';
import Header from './Header/Headerbar';
import CasaGate from './CasaGate';
import { SITE_PASSWORD_ENABLED } from '../config/sitePassword';
import { usePushSoftAsk } from '../context/PushSoftAskContext';
import PushSoftAskPrompt from './PushSoftAsk/PushSoftAskPrompt';
import { isRunningStandalone } from '../utils/pushNotifications';

// Login must stay reachable while locked - it's how someone with a real
// account (but an unrecognized browser/device) gets in without needing to
// know the site password at all. Register must too, so an Invite Friends
// or group-invite link takes its recipient straight to the signup form
// rather than making them also know Casa (the invite message itself now
// notes the site is password-protected, in case it's forwarded without
// the link).
const ALWAYS_UNLOCKED_ROUTES = ['/login', '/register'];

const isAlreadyUnlocked = () => {
  if (!SITE_PASSWORD_ENABLED) return true;
  const hasAccount = !!localStorage.getItem('auth');
  const pageUnlocked = localStorage.getItem('pageUnlocked') === 'true';
  return hasAccount || pageUnlocked;
};

const Layout = ({ children }) => {
  const location = useLocation();
  const { activeSoftAsk, dismiss, triggerMigration, triggerIosReprompt } = usePushSoftAsk();
  const baseURL = import.meta.env.VITE_BASE_URL;

  // Checked once per app load (not tied to any specific page or action)
  // since a Gamler who stays logged in for weeks might never hit the
  // login endpoint again - this is the most reliable "they're back and
  // doing something" moment available. The backend itself is the one
  // that decides eligibility (pre-existing account, not yet shown) and
  // marks it seen, so this is safe to call on every load.
  useEffect(() => {
    const userId = JSON.parse(localStorage.getItem('auth') || 'null')?.id;
    if (!userId) return;
    Axios.get(`${baseURL}/push/check-migration-soft-ask.php`, { params: { user_id: userId } })
      .then((res) => {
        if (res.data?.showMigrationSoftAsk) {
          triggerMigration();
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Picks up right where any of the four soft-asks below left off, for
  // an iPhone Gamler who followed the "Add to Home Screen" instructions
  // and is now opening WordGAMLE from the Home Screen icon for the
  // first time - see Push_Notification_Opt-In_Touchpoints.pdf's "Well
  // done!" step. This flag lives on the server (not localStorage)
  // because a Home Screen web app gets its own isolated storage,
  // separate from the Safari tab the install instructions were shown
  // in and the flag was set from - a client-side flag would never be
  // visible once relaunched standalone from the Home Screen icon.
  useEffect(() => {
    if (!isRunningStandalone()) return;
    const userId = JSON.parse(localStorage.getItem('auth') || 'null')?.id;
    if (!userId) return;
    Axios.get(`${baseURL}/push/check-ios-reprompt.php`, { params: { user_id: userId } })
      .then((res) => {
        if (res.data?.showIosReprompt) {
          triggerIosReprompt();
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Computed synchronously (not via useEffect) so an already-unlocked
  // returning Gamler never sees a flash of the gate before this settles.
  const [unlocked, setUnlocked] = useState(isAlreadyUnlocked);

  // isAlreadyUnlocked() was only ever read once, at Layout's very first
  // mount - typically while still sitting on /login, before a successful
  // login has set localStorage's 'auth' key, so hasAccount was false at
  // that moment and never gets rechecked. Logging in then navigates away
  // from /login (an always-unlocked route) to a normal page, which re-ran
  // showGate's check against that same stale `unlocked = false` and put
  // the Casa gate right back up in front of a freshly logged-in Gamler.
  // Re-checking on every route change (not just mount) catches that
  // transition without needing Loginform.jsx to know anything about this
  // gate at all.
  useEffect(() => {
    if (!unlocked && isAlreadyUnlocked()) {
      setUnlocked(true);
    }
  }, [location.pathname]);

  const showGate = SITE_PASSWORD_ENABLED && !unlocked && !ALWAYS_UNLOCKED_ROUTES.includes(location.pathname);

  return (
    <div>
      <Header locked={showGate} />
      <main className='my-3'>
        {showGate ? <CasaGate onUnlock={() => setUnlocked(true)} /> : children}
      </main>
      {/* Rendered here (not on whatever page a score was just submitted
          from) so it still shows up after the post-score redirect to the
          game's stats page - see Soft-Ask #1 in
          Push_Notification_Opt-In_Touchpoints.pdf. Soft-Ask #2 (first
          Group) is rendered on the Group page itself instead (see
          GroupInfo.jsx), since that's the moment it's tied to. */}
      {!showGate && activeSoftAsk === 'first-score' && (
        <PushSoftAskPrompt
          as="modal"
          title="Congrats on your first WordGAMLE entry!"
          body="Want a reminder to play tomorrow?"
          enableLabel="Enable Reminders"
          dismissLabel="Maybe Later"
          onDismiss={dismiss}
        />
      )}
      {/* The "Well done!" follow-up for any of the four soft-asks above,
          once an iPhone Gamler who was sent to install instructions
          relaunches standalone from the Home Screen - see the useEffect
          above and Push_Notification_Opt-In_Touchpoints.pdf. Same
          wording regardless of which one originally triggered it. */}
      {!showGate && activeSoftAsk === 'ios-reprompt' && (
        <PushSoftAskPrompt
          as="modal"
          title="Boom!"
          body="Now you're all set for reminders and Group updates. You can opt out any time."
          enableLabel="Enable Notifications"
          dismissLabel="Maybe Later"
          onDismiss={dismiss}
        />
      )}
      {/* Soft-Ask "first post/message" - also rendered globally rather
          than on whichever of GameFeed/Group Chat/Private Messages it
          fired from, same reasoning as Soft-Ask #1 above. */}
      {!showGate && activeSoftAsk === 'first-post' && (
        <PushSoftAskPrompt
          as="modal"
          title="Congrats on being one of the first Gamlers!"
          body="Want to be notified of responses to your post? You can opt out any time."
          enableLabel="Enable Notifications"
          dismissLabel="Maybe Later"
          onDismiss={dismiss}
        />
      )}
      {/* One-time soft-ask for accounts that predate push notifications
          entirely - see the useEffect above. */}
      {!showGate && activeSoftAsk === 'migration' && (
        <PushSoftAskPrompt
          as="modal"
          title="Congrats on being one of the first Gamlers!"
          body="Want reminders to play and Group updates? You can opt out any time."
          enableLabel="Enable Notifications"
          dismissLabel="Maybe Later"
          onDismiss={dismiss}
        />
      )}
    </div>
  );
};

export default Layout;
