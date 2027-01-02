import { memo, useEffect, useRef, useState } from 'react';
import { getMpBreakWaitRemainingMs } from '../../types/multiplayer';

/** How long before the limit an unsent line-up is sent as it stands on screen. */
const SEND_BEFORE_END_MS = 5_000;

interface MpWaitCountdownProps {
  /** When the first manager locked his plan (host clock). Nothing is shown without it. */
  since: number | null | undefined;
  /** Called once just before the limit (an unsent line-up goes out as it stands). */
  onBeforeEnd?: () => void;
}

/**
 * v15.4: time left at a break where one manager waits for the other. Ticks by itself, so the screen
 * around it does not re-render once a second.
 */
export const MpWaitCountdown = memo(function MpWaitCountdown({
  since,
  onBeforeEnd,
}: MpWaitCountdownProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const beforeEndRef = useRef(onBeforeEnd);
  useEffect(() => {
    beforeEndRef.current = onBeforeEnd;
  });
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const wantsBeforeEnd = Boolean(onBeforeEnd);
  useEffect(() => {
    if (!wantsBeforeEnd) return;
    const left = getMpBreakWaitRemainingMs(since, Date.now());
    if (left === null || left <= 0) return;
    const t = window.setTimeout(
      () => beforeEndRef.current?.(),
      Math.max(0, left - SEND_BEFORE_END_MS),
    );
    return () => window.clearTimeout(t);
  }, [wantsBeforeEnd, since]);

  const left = getMpBreakWaitRemainingMs(since, nowMs);
  if (left === null) return null;
  const leftSec = Math.ceil(left / 1000);
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span className="whitespace-nowrap font-mono text-[11px] font-bold tabular-nums text-amber-200">
        {leftSec > 0 ? `${Math.floor(leftSec / 60)}:${String(leftSec % 60).padStart(2, '0')}` : '곧 진행'}
      </span>
    </span>
  );
});
