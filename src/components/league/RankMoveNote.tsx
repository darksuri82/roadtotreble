import { useEffect } from 'react';
import { useIsModalOpen } from '../../hooks/useBodyScrollLock';

const SHOWN_MS = 5000;

/**
 * v15.8 what a match watched to the end did to the table, said once back on the season screen. The other fixtures of
 * the round are only played when the result is confirmed, so the whistle itself cannot say it. It waits behind any
 * open window, needs no tap and leaves by itself (the match tab's 순위 line keeps the same words).
 */
export function RankMoveNote({
  place,
  gap,
  climbed,
  onSaid,
}: {
  place: string;
  gap: string;
  climbed: number;
  /** keep it stable: a new function restarts the clock */
  onSaid: () => void;
}) {
  const waiting = useIsModalOpen();

  useEffect(() => {
    if (waiting) return;
    const timer = window.setTimeout(onSaid, SHOWN_MS);
    return () => window.clearTimeout(timer);
  }, [waiting, onSaid]);

  if (waiting) return null;
  return (
    <div
      id="watched-rank-move"
      role="status"
      className="pointer-events-none fixed inset-x-0 bottom-20 z-40 flex justify-center px-3 sm:bottom-6"
    >
      <p className="fade-up flex flex-wrap items-baseline justify-center gap-x-2 rounded-lg border border-line-strong bg-panel px-4 py-2 text-center shadow-lg tabular-nums break-keep">
        <strong
          className={`text-base font-bold ${
            climbed > 0 ? 'text-emerald-300' : climbed < 0 ? 'text-rose-300' : 'text-white'
          }`}
        >
          {place}
        </strong>
        {gap && <span className="text-xs text-slate-300">{gap}</span>}
      </p>
    </div>
  );
}
