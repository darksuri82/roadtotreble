import { Crown, Trophy, X } from 'lucide-react';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useModalEscape } from '../../hooks/useTabSwipeAndKeys';
import { GLOBAL_DAILY_TOP_LIMIT } from '../../services/globalRankingService';
import type { GlobalTop15CelebrationPayload } from '../../types/legacy';
import { formatManagerTitle } from '../../utils/managerTitle';

interface GlobalTop15CelebrationModalProps {
  payload: GlobalTop15CelebrationPayload;
  onViewRankings: () => void;
  onClose: () => void;
}

function getRankStyle(rank: number): {
  badgeClass: string;
  ringClass: string;
  label: string;
} {
  if (rank === 1) {
    return {
      badgeClass:
        'bg-amber-400 text-slate-950',
      ringClass: 'border-amber-400/50',
      label: '일일 랭킹 1위',
    };
  }
  if (rank === 2) {
    return {
      badgeClass:
        'bg-slate-300 text-slate-950',
      ringClass: 'border-slate-300/45',
      label: '일일 랭킹 2위',
    };
  }
  if (rank === 3) {
    return {
      badgeClass:
        'bg-amber-600 text-slate-950',
      ringClass: 'border-amber-500/45',
      label: '일일 랭킹 3위',
    };
  }
  return {
    badgeClass:
      'border border-emerald-400/45 bg-emerald-500/12 text-emerald-200',
    ringClass: 'border-emerald-400/45',
    label: `일일 랭킹 TOP ${GLOBAL_DAILY_TOP_LIMIT} 진입`,
  };
}

export function GlobalTop15CelebrationModal({
  payload,
  onViewRankings,
  onClose,
}: GlobalTop15CelebrationModalProps) {
  useBodyScrollLock(true);
  useModalEscape(onClose);
  const rankStyle = getRankStyle(payload.rank);

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[75] flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="global-top15-celebration-title"
    >
      <div
        className={`modal-panel modal-panel--ceremony modal-panel--gold relative flex w-full max-w-md max-h-[90dvh] flex-col overflow-hidden ${rankStyle.ringClass}`}
      >
        <div className="modal-header shrink-0">
          <span className="hud-eyebrow uppercase tabular-nums">
            Daily Ranking · TOP {GLOBAL_DAILY_TOP_LIMIT} (KST)
          </span>
          <button
            type="button"
            onClick={onClose}
            className="modal-close"
            aria-label="닫기"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="modal-scroll stagger-in flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y px-5 py-6 text-center space-y-5">
          {/* Rank Medallion */}
          <div className="flex flex-col items-center gap-2.5">
            <div
              className={`sheen-sweep inline-flex h-20 w-20 items-center justify-center rounded-lg font-display text-3xl font-black tabular-nums ${rankStyle.badgeClass}`}
            >
              #{payload.rank}
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-md border border-amber-400/35 bg-amber-500/10 px-3 py-1 text-[11px] font-extrabold text-amber-300 tabular-nums">
              <span>{rankStyle.label}</span>
            </div>
          </div>

          <div className="space-y-1">
            <h2
              id="global-top15-celebration-title"
              className="text-xl sm:text-2xl font-black text-white break-keep"
            >
              오늘의 랭킹 #{payload.rank}위 등재!
            </h2>
            <p className="text-xs font-semibold text-slate-300 break-keep">
              {payload.clubName} · {formatManagerTitle(payload.managerName)}
            </p>
          </div>

          {/* Score Pill */}
          <div className="mx-auto flex items-center justify-center gap-3 rounded-lg border border-line bg-canvas px-4 py-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-amber-400/45 bg-amber-500/10 font-display text-base font-black text-amber-200">
              {payload.grade}
            </span>
            <div className="text-left">
              <div className="text-[10px] font-bold text-slate-400">
                공식 시즌 스코어
              </div>
              <div className="font-mono text-2xl font-black text-white tabular-nums leading-tight">
                {payload.totalScore.toLocaleString()}{' '}
                <span className="text-xs font-bold text-amber-300">PTS</span>
              </div>
            </div>
          </div>

          {/* Trophies & Treble Badges */}
          {(payload.isTreble || payload.trophies.length > 0) && (
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {payload.isTreble && (
                <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/60 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-100 whitespace-nowrap">
                  <Crown className="h-3 w-3" />
                  트레블 달성
                </span>
              )}
              {payload.trophies.map((tr) => (
                <span
                  key={tr}
                  className="inline-flex items-center gap-1 rounded-md border border-amber-400/30 bg-amber-500/[0.07] px-2 py-0.5 text-[11px] font-bold text-amber-200 whitespace-nowrap"
                >
                  <Trophy className="h-3 w-3 text-amber-400" />
                  {tr}
                </span>
              ))}
            </div>
          )}

        </div>

        {/* Action Buttons */}
        <div className="modal-footer shrink-0 flex-col-reverse sm:flex-row">
          <button
            type="button"
            onClick={onClose}
            className="btn-ghost w-full sm:w-auto px-4 py-2.5 text-xs touch-manipulation"
          >
            닫기
          </button>
          <button
            id="global-top15-celebration-view-btn"
            type="button"
            onClick={onViewRankings}
            className="btn-primary w-full sm:w-auto px-5 py-2.5 text-xs sm:text-sm touch-manipulation"
          >
            <span>글로벌 랭킹 보기</span>
          </button>
        </div>
      </div>
    </div>
  );
}
