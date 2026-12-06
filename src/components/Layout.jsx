import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import Header from './Header/Headerbar';
import CasaGate from './CasaGate';
import { SITE_PASSWORD_ENABLED } from '../config/sitePassword';
import { usePushSoftAsk } from '../context/PushSoftAskContext';
import PushSoftAskPrompt from './PushSoftAsk/PushSoftAskPrompt';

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
  const { activeSoftAsk, dismiss } = usePushSoftAsk();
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
          Group) is its own banner on the Group page instead, since the
          design calls for that one to live there specifically. */}
      {!showGate && activeSoftAsk === 'first-score' && (
        <PushSoftAskPrompt
          as="modal"
          title="Nice start!"
          body="Want a reminder before you forget to play tomorrow?"
          enableLabel="Turn On Reminders"
          dismissLabel="Not now"
          onDismiss={dismiss}
        />
      )}
    </div>
  );
};

export default Layout;
