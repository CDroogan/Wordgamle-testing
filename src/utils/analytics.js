import posthog from 'posthog-js';

// Deliberately blank in this repo's own committed .env (Test's copy) -
// analytics only turn on wherever VITE_POSTHOG_KEY is actually set, the
// same per-environment-.env convention VITE_BASE_URL already uses to
// differ between Test and Live. Leaving it unset here means Test never
// sends anything to PostHog unless someone adds the key to Test's own
// .env on purpose.
const POSTHOG_KEY = import.meta.env.VITE_POSTHOG_KEY;
const POSTHOG_HOST = import.meta.env.VITE_POSTHOG_HOST || 'https://us.i.posthog.com';

let initialized = false;

export function initAnalytics() {
  if (!POSTHOG_KEY || initialized) return;
  posthog.init(POSTHOG_KEY, {
    api_host: POSTHOG_HOST,
    capture_pageview: true,
    autocapture: true,
  });
  initialized = true;

  const auth = JSON.parse(localStorage.getItem('auth') || 'null');
  if (auth?.id) {
    identifyUser(auth);
  }
}

// Ties this browser's anonymous pre-login activity (and everything
// after) to the actual Gamler, so visits before and after account
// creation can be told apart instead of all looking like strangers.
export function identifyUser(auth) {
  if (!initialized || !auth?.id) return;
  posthog.identify(String(auth.id), {
    email: auth.email,
    username: auth.username,
  });
}

// Breaks that tie back to an anonymous identity on logout, so the next
// person on this device/browser isn't attributed to whoever logged out.
export function resetAnalytics() {
  if (!initialized) return;
  posthog.reset();
}
