import { useCallback, useEffect, useRef } from 'react';

/**
 * The fewest real milliseconds a synced 2x broadcast spends on one match minute. Hidden time divided by
 * this over-estimates how far a screen fell behind, which only ever plays an order later, never earlier.
 */
const MP_SYNC_MIN_MS_PER_MINUTE = 450;

/**
 * v12.77 synced PvP: how many match minutes this screen is behind the other manager's.
 *
 * A screen in the background stops its pitch, so it plays behind by about the time it was hidden; its
 * mid-half orders are timed that much later. A screen that came in mid-half (a reload replays the half
 * from its start) cannot tell how far behind it is: `null`, and its orders wait for the next break —
 * played at its own minute they would rewrite minutes the other manager has already watched.
 *
 * `liveHalfKey` names the half this screen is playing (null in lockers / before kickoff). The returned
 * function is for event handlers only (it reads a ref).
 */
export function useMpLiveSyncLag(liveHalfKey: string | null): () => number | null {
  const stateRef = useRef<{
    key: string | null | undefined;
    known: boolean;
    sawBreak: boolean;
    hiddenMs: number;
    hiddenAt: number | null;
  }>({ key: undefined, known: false, sawBreak: false, hiddenMs: 0, hiddenAt: null });
  useEffect(() => {
    const st = stateRef.current;
    if (liveHalfKey === st.key) return;
    const hiddenNow = document.visibilityState === 'hidden';
    if (liveHalfKey === null) {
      st.key = null;
      st.known = false;
      st.sawBreak = true;
      return;
    }
    // Known only when this screen saw the break before this half (both screens start it together)
    st.known = st.sawBreak;
    st.key = liveHalfKey;
    st.sawBreak = false;
    st.hiddenMs = 0;
    st.hiddenAt = hiddenNow ? Date.now() : null;
  }, [liveHalfKey]);
  useEffect(() => {
    const onVisibility = () => {
      const st = stateRef.current;
      if (document.visibilityState === 'hidden') {
        if (st.hiddenAt === null) st.hiddenAt = Date.now();
        return;
      }
      if (st.hiddenAt !== null && st.key) st.hiddenMs += Date.now() - st.hiddenAt;
      st.hiddenAt = null;
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);
  return useCallback(() => {
    const st = stateRef.current;
    if (!st.known) return null;
    const pendingHidden = st.hiddenAt !== null ? Date.now() - st.hiddenAt : 0;
    return Math.ceil((st.hiddenMs + pendingHidden) / MP_SYNC_MIN_MS_PER_MINUTE);
  }, []);
}
