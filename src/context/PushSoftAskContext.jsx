import { createContext, useContext, useState, useCallback } from "react";
import { shouldOfferSoftAsk } from "../utils/pushNotifications";

const PushSoftAskContext = createContext();

// A simple one-at-a-time queue, not just a single flag - a Gamler could
// in principle trigger "first score" and "first group" close together
// (e.g. accepting an invite right after their first-ever score), and the
// second shouldn't just get silently dropped because the first soft-ask
// was already showing.
export const PushSoftAskProvider = ({ children }) => {
  const [queue, setQueue] = useState([]);

  const enqueue = useCallback((kind) => {
    if (!shouldOfferSoftAsk()) return;
    setQueue((prev) => (prev.includes(kind) ? prev : [...prev, kind]));
  }, []);

  const triggerFirstScore = useCallback(() => enqueue('first-score'), [enqueue]);
  const triggerFirstGroup = useCallback(() => enqueue('first-group'), [enqueue]);
  const triggerFirstPost = useCallback(() => enqueue('first-post'), [enqueue]);
  const triggerMigration = useCallback(() => enqueue('migration'), [enqueue]);
  const dismiss = useCallback(() => setQueue((prev) => prev.slice(1)), []);

  return (
    <PushSoftAskContext.Provider
      value={{
        activeSoftAsk: queue[0] || null,
        triggerFirstScore,
        triggerFirstGroup,
        triggerFirstPost,
        triggerMigration,
        dismiss,
      }}
    >
      {children}
    </PushSoftAskContext.Provider>
  );
};

export const usePushSoftAsk = () => useContext(PushSoftAskContext);
