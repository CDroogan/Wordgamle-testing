import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

// Mobile browsers can silently discard and reload a backgrounded tab
// (confirmed elsewhere that this app's own code never triggers that
// reload itself), which otherwise sends the whole page back to the top
// even when a Gamler was scrolled down into a specific section (e.g.
// "Go To Date"). This restores the exact scroll position per page after
// such a reload - and, as a side effect, after ordinary back/forward
// navigation too, which is the same "same spot as before" behavior.
const SCROLL_KEY_PREFIX = 'wordgamle_scroll_';

export default function useScrollRestoration() {
    const location = useLocation();

    useEffect(() => {
        // Let this take over instead of the browser's own (less reliable,
        // for content that loads in asynchronously) scroll restoration.
        if ('scrollRestoration' in window.history) {
            window.history.scrollRestoration = 'manual';
        }

        const key = SCROLL_KEY_PREFIX + location.pathname;
        let cancelled = false;
        let restoreInterval = null;
        let saveTimeout = null;

        let targetY = null;
        try {
            const saved = sessionStorage.getItem(key);
            targetY = saved ? parseInt(saved, 10) : null;
        } catch (e) {
            // sessionStorage unavailable (private browsing, etc.) - the
            // page just starts at the top, same as always.
        }

        if (targetY) {
            // The page's content (scores, stats) loads in after an async
            // fetch, so the document may still be too short to scroll to
            // the saved position right at mount - keep trying for a few
            // seconds as it grows, rather than giving up after one try.
            let attempts = 0;
            const maxAttempts = 30; // ~3 seconds at 100ms each
            restoreInterval = setInterval(() => {
                if (cancelled) {
                    clearInterval(restoreInterval);
                    return;
                }
                const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
                attempts += 1;
                if (maxScroll >= targetY || attempts >= maxAttempts) {
                    window.scrollTo(0, targetY);
                    clearInterval(restoreInterval);
                }
            }, 100);
        }

        const handleScroll = () => {
            if (saveTimeout) clearTimeout(saveTimeout);
            saveTimeout = setTimeout(() => {
                try {
                    sessionStorage.setItem(key, String(window.scrollY));
                } catch (e) {
                    // See above - the page just won't remember this spot.
                }
            }, 150);
        };
        window.addEventListener('scroll', handleScroll, { passive: true });

        return () => {
            cancelled = true;
            if (restoreInterval) clearInterval(restoreInterval);
            if (saveTimeout) clearTimeout(saveTimeout);
            window.removeEventListener('scroll', handleScroll);
        };
    }, [location.pathname]);
}
