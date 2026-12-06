import { Sparkles, X } from 'lucide-react';
import { useEffect } from 'react';
import type { PostMatchPlaystyleUnlockItem } from '../../types/tactics';

interface RolePlaystyleUnlockToastProps {
  toasts: PostMatchPlaystyleUnlockItem[];
  onDismiss: (id?: string) => void;
}

/**
 * Celebration toast displayed when a player permanently unlocks a new playstyle
 * by passing all 3 performance-gated role mastery conditions.
 */
export function RolePlaystyleUnlockToast({
  toasts,
  onDismiss,
}: RolePlaystyleUnlockToastProps) {
  const latestId = toasts[0]?.id;

  useEffect(() => {
    if (!latestId) return;
    const timer = window.setTimeout(() => {
      onDismiss(latestId);
    }, 6400);
    return () => window.clearTimeout(timer);
  }, [latestId, onDismiss]);

  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed top-14 left-1/2 z-[76] flex w-full max-w-md -translate-x-1/2 flex-col gap-2 px-3">
      {toasts.slice(0, 2).map((item) => (
        <div
          key={item.id}
          role="status"
          aria-live="polite"
          className="pointer-events-auto flex items-center justify-between gap-2.5 rounded-lg border border-amber-400/60 bg-raised px-3.5 py-2.5 shadow-[0_10px_28px_rgba(0,0,0,0.55)]"
        >
          <div className="flex items-start gap-2 min-w-0">
            <Sparkles className="mt-0.5 h-4 w-4 text-amber-300 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-amber-100 leading-snug break-keep">
                <span className="text-white">{item.playerName}</span> · 「{item.playstyleName}」 스타일 영구 해금!
              </p>
              <p className="mt-0.5 text-[10.5px] text-slate-300 tabular-nums break-keep">
                {item.roleLabel} {item.matches}경기 · 평균 평점 {item.avgRating.toFixed(2)} 달성
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onDismiss(item.id)}
            aria-label="알림 닫기"
            className="modal-close shrink-0"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
