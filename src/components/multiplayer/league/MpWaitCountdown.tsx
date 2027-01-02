import { memo, useEffect, useRef, useState } from 'react';
import {
  getMpLeagueWaitRemainingMs,
  MP_LEAGUE_FORCE_AFTER_MS,
  MP_LEAGUE_WAIT_MAX_MS,
} from '../../../types/mpLeague';
import type { MpLeagueWaitKind } from '../../../types/mpLeague';

/** How long before the limit an unsent line-up is sent as it stands on screen. */
const SEND_BEFORE_END_MS = 5_000;

interface MpWaitCountdownProps {
  kind: MpLeagueWaitKind;
  /** When the room reached this step (host clock). Nothing is shown without it. */
  since: number | null | undefined;
  /** Host only: play on without the friends who have not answered. */
  onForce?: () => void;
  /** Called once just before the limit (an unsent line-up goes out as it stands). */
  onBeforeEnd?: () => void;
  className?: string;
}

/**
 * v15.4: time left at a step where the room waits for everyone. Ticks by itself, so the screen
 * around it does not re-render once a second.
 */
export const MpWaitCountdown = memo(function MpWaitCountdown({
  kind,
  since,
  onForce,
  onBeforeEnd,
  className = '',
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
    const left = getMpLeagueWaitRemainingMs(kind, since, Date.now());
    if (left === null || left <= 0) return;
    const t = window.setTimeout(
      () => beforeEndRef.current?.(),
      Math.max(0, left - SEND_BEFORE_END_MS),
    );
    return () => window.clearTimeout(t);
  }, [wantsBeforeEnd, kind, since]);

  const left = getMpLeagueWaitRemainingMs(kind, since, nowMs);
  if (left === null) return null;
  const leftSec = Math.ceil(left / 1000);
  const canForce = Boolean(onForce) && MP_LEAGUE_WAIT_MAX_MS[kind] - left >= MP_LEAGUE_FORCE_AFTER_MS;
  return (
    <span className={`inline-flex flex-wrap items-center gap-1.5 ${className}`}>
      <span className="whitespace-nowrap font-mono text-[11px] font-bold tabular-nums text-amber-200">
        {leftSec > 0 ? `${Math.floor(leftSec / 60)}:${String(leftSec % 60).padStart(2, '0')}` : '곧 진행'}
      </span>
      {canForce && (
        <button
          type="button"
          onClick={onForce}
          className="min-h-9 whitespace-nowrap rounded-lg border border-amber-400/45 px-2.5 py-1.5 text-[11px] font-bold text-amber-200 transition-colors duration-150 hover:bg-amber-500/15 cursor-pointer"
        >
          기다리지 않고 진행
        </button>
      )}
    </span>
  );
});
