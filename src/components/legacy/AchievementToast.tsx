import { useEffect } from 'react';
import { Trophy, X } from 'lucide-react';
import { HIDDEN_ACHIEVEMENTS_BY_ID } from '../../data/achievements';
import { useIsModalOpen } from '../../hooks/useBodyScrollLock';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { useGame } from '../../store/GameContext';

/**
 * v12.91.0 phones: right under the header like the other notices (the bottom edge holds the fixed 경기 진행 ·
 * 스킵 bar), one at a time. `waiting` holds it back while another notice has that place, and
 * so does an open window: its title and 닫기 sit right there.
 */
export function AchievementToast({ waiting: noticeShown = false }: { waiting?: boolean }) {
  const { recentUnlocks, dismissUnlockToast, openLegacyModal } = useGame();
  const isPhone = useMediaQuery('(max-width: 639px)');
  const modalOpen = useIsModalOpen();
  const waiting = noticeShown || (isPhone && modalOpen);

  useEffect(() => {
    if (recentUnlocks.length === 0 || waiting) return;
    const latestId = recentUnlocks[0];
    const timer = window.setTimeout(() => {
      dismissUnlockToast(latestId);
    }, 6500);
    return () => window.clearTimeout(timer);
  }, [recentUnlocks, dismissUnlockToast, waiting]);

  if (recentUnlocks.length === 0) return null;

  return (
    <div
      className={`pointer-events-none fixed right-4 bottom-4 z-50 flex max-w-sm flex-col gap-2 max-sm:inset-x-3 max-sm:top-14 max-sm:bottom-auto max-sm:max-w-none ${
        waiting ? 'max-sm:hidden' : ''
      }`}
    >
      {recentUnlocks.slice(0, 3).map((id) => {
        const def = HIDDEN_ACHIEVEMENTS_BY_ID[id];
        if (!def) return null;

        return (
          <div
            key={id}
            className="fade-up pointer-events-auto flex items-start gap-3 rounded-lg border border-amber-400/40 bg-panel p-3.5 shadow-lg max-sm:gap-2.5 max-sm:py-2.5 max-sm:[&:not(:first-child)]:hidden"
          >
            <Trophy className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
            <div className="min-w-0 flex-1 max-sm:flex max-sm:flex-wrap max-sm:items-center max-sm:justify-between max-sm:gap-x-2">
              <div className="max-sm:min-w-0 max-sm:flex-1">
                <div className="text-[11px] font-extrabold text-amber-300">
                  {def.isEasterEgg ? '이스터에그 발견' : '업적 달성'}
                </div>
                <div className="mt-0.5 text-sm font-extrabold text-white break-keep">
                  {def.title}
                </div>
                <p className="mt-0.5 text-[11px] leading-snug text-slate-300 break-keep">
                  {def.conditionText}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  dismissUnlockToast(id);
                  openLegacyModal('achievements');
                }}
                className="mt-1 inline-flex min-h-9 shrink-0 items-center text-[11px] font-bold text-amber-300 underline-offset-2 hover:underline cursor-pointer whitespace-nowrap"
              >
                업적 보기 →
              </button>
            </div>
            <button
              type="button"
              onClick={() => dismissUnlockToast(id)}
              className="modal-close"
              aria-label="닫기"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
