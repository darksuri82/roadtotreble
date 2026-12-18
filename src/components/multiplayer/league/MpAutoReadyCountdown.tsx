import { Timer } from 'lucide-react';
import { useEffect, useState } from 'react';

/**
 * v12.77 a non-blocking "ready in n s" chip: it ticks on its own (the dashboard does not re-render
 * every second) and calls `onExpire` once when it reaches zero, unless it is paused.
 */
export function MpAutoReadyCountdown({
  seconds,
  paused = false,
  onExpire,
}: {
  seconds: number;
  paused?: boolean;
  onExpire: () => void;
}) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    if (paused || left <= 0) return;
    const t = window.setTimeout(() => {
      if (left - 1 <= 0) onExpire();
      setLeft(left - 1);
    }, 1000);
    return () => window.clearTimeout(t);
  }, [left, paused, onExpire]);
  return (
    <span className="hud-chip border-sky-400/35 bg-sky-500/10 text-sky-200 tabular-nums">
      <Timer className="w-3 h-3" />
      {paused ? '자동 준비 멈춤' : left > 0 ? `${left}초 후 자동 준비` : '준비 완료'}
    </span>
  );
}
