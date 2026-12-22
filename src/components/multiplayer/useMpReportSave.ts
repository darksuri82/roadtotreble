import { useCallback, useEffect, useRef, useState } from 'react';
import {
  mpReportRetryDelayMs,
  sendMpReportSave,
  storeUnsavedMpResult,
} from '../../services/multiplayerResultSave';
import type { MpReportSave } from '../../services/multiplayerResultSave';
import type { MpRoomSnapshot } from '../../types/multiplayer';

/**
 * Sends the end of a 1v1 (my "report open" signal and, for the host, the result) until the server has
 * it. `failing` is true from the first failed try to the one that gets through.
 */
export function useMpReportSave(onSaved: (snapshot: MpRoomSnapshot) => void): {
  /** What is still being sent, or null. */
  pending: MpReportSave | null;
  failing: boolean;
  start: (save: MpReportSave) => void;
  stop: () => void;
  retryNow: () => void;
} {
  const [pending, setPending] = useState<MpReportSave | null>(null);
  const [failing, setFailing] = useState(false);
  const runRef = useRef<{ token: number; wake: (() => void) | null }>({ token: 0, wake: null });
  const onSavedRef = useRef(onSaved);
  useEffect(() => {
    onSavedRef.current = onSaved;
  }, [onSaved]);

  const stop = useCallback(() => {
    runRef.current.token += 1;
    runRef.current.wake?.();
    runRef.current.wake = null;
    setPending(null);
    setFailing(false);
  }, []);

  const start = useCallback((save: MpReportSave) => {
    runRef.current.wake?.();
    const token = runRef.current.token + 1;
    runRef.current.token = token;
    runRef.current.wake = null;
    const alive = () => runRef.current.token === token;
    setPending(save);
    setFailing(false);
    void (async () => {
      let left: MpReportSave | null = save;
      let failures = 0;
      while (left && alive()) {
        const res: Awaited<ReturnType<typeof sendMpReportSave>> | null = await sendMpReportSave(left, failures > 0).catch(() => null);
        if (!alive()) return;
        if (res) {
          left = res.left;
          if (save.finished && !left?.finished) storeUnsavedMpResult(null);
          if (res.snapshot) onSavedRef.current(res.snapshot);
          setPending(left);
        }
        if (!left) break;
        failures += 1;
        setFailing(true);
        await new Promise<void>((resolve) => {
          const t = window.setTimeout(resolve, mpReportRetryDelayMs(failures));
          runRef.current.wake = () => {
            window.clearTimeout(t);
            resolve();
          };
        });
      }
      if (alive()) setFailing(false);
    })();
  }, []);

  const retryNow = useCallback(() => {
    runRef.current.wake?.();
  }, []);

  // Back online: do not sit out the rest of the wait
  useEffect(() => {
    const run = runRef.current;
    const wake = () => runRef.current.wake?.();
    window.addEventListener('online', wake);
    return () => {
      window.removeEventListener('online', wake);
      // the arena closed: stop sending
      run.token += 1;
      run.wake?.();
    };
  }, []);

  return { pending, failing, start, stop, retryNow };
}
