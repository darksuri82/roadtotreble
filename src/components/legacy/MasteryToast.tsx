import { Medal, X } from 'lucide-react';
import { useEffect } from 'react';
import { MASTERY_BY_ID, MASTERY_REWARD_KIND_LABEL } from '../../data/masteryCodex';
import { useIsModalOpen } from '../../hooks/useBodyScrollLock';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { useGame } from '../../store/GameContext';

export const MASTERY_TOAST_MS = 6500;

export interface MasteryToastScene {
  /** achievement notices still to show: they use the same corner and go first */
  achievementCount: number;
  /** a dream match, the 16-team tournament or multiplayer is open */
  otherModeOpen: boolean;
  liveMatchOn: boolean;
  isPhone: boolean;
  modalOpen: boolean;
  /** an injury or role notice is up; on a phone it has the same place */
  noticeShown: boolean;
}

/** Whether the notice holds back. Its 6.5 seconds start only once it can be seen. */
export function isMasteryToastWaiting(scene: MasteryToastScene): boolean {
  return (
    scene.achievementCount > 0 ||
    scene.otherModeOpen ||
    scene.liveMatchOn ||
    scene.modalOpen ||
    (scene.isPhone && scene.noticeShown)
  );
}

/** v14.0 a finished mastery, in the place and size of AchievementToast. */
export function MasteryToast({ waiting: noticeShown = false }: { waiting?: boolean }) {
  const {
    state,
    masteryUnlocks,
    dismissMasteryToast,
    openLegacyModal,
    recentUnlocks,
    dreamMatchOpen,
    mixedTourneyOpen,
    multiplayerOpen,
    soloTickerPlaying,
  } = useGame();
  const isPhone = useMediaQuery('(max-width: 639px)');
  const modalOpen = useIsModalOpen();
  const waiting = isMasteryToastWaiting({
    achievementCount: recentUnlocks.length,
    otherModeOpen: dreamMatchOpen || mixedTourneyOpen || multiplayerOpen,
    liveMatchOn: soloTickerPlaying || Boolean(state.season?.liveHalftime),
    isPhone,
    modalOpen,
    noticeShown,
  });

  useEffect(() => {
    if (masteryUnlocks.length === 0 || waiting) return;
    const oldest = masteryUnlocks[0];
    const timer = window.setTimeout(() => dismissMasteryToast(oldest), MASTERY_TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [masteryUnlocks, dismissMasteryToast, waiting]);

  if (masteryUnlocks.length === 0 || waiting) return null;

  return (
    <div className="pointer-events-none fixed right-4 bottom-4 z-50 flex max-w-sm flex-col gap-2 max-sm:inset-x-3 max-sm:top-14 max-sm:bottom-auto max-sm:max-w-none">
      {masteryUnlocks.slice(0, 3).map((id) => {
        const { title, reward } = MASTERY_BY_ID[id];
        return (
          <div
            key={id}
            role="status"
            aria-live="polite"
            className="fade-up pointer-events-auto flex items-start gap-3 rounded-lg border border-amber-400/40 bg-panel p-3.5 shadow-lg max-sm:gap-2.5 max-sm:py-2.5 max-sm:[&:not(:first-child)]:hidden"
          >
            <Medal className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" aria-hidden="true" />
            <div className="min-w-0 flex-1 max-sm:flex max-sm:flex-wrap max-sm:items-center max-sm:justify-between max-sm:gap-x-2">
              <div className="max-sm:min-w-0 max-sm:flex-1">
                <div className="text-[11px] font-extrabold text-amber-300">마스터리 달성</div>
                <div className="mt-0.5 text-sm font-extrabold text-white break-keep">{title}</div>
                {reward && (
                  <p className="mt-0.5 text-[11px] leading-snug text-slate-300 break-keep">
                    {MASTERY_REWARD_KIND_LABEL[reward.kind]} · {reward.label}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  dismissMasteryToast(id);
                  openLegacyModal('mastery');
                }}
                className="mt-1 inline-flex min-h-9 shrink-0 items-center text-[11px] font-bold text-amber-300 underline-offset-2 hover:underline cursor-pointer whitespace-nowrap"
              >
                도감 보기 →
              </button>
            </div>
            <button type="button" onClick={() => dismissMasteryToast(id)} className="modal-close" aria-label="닫기">
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
