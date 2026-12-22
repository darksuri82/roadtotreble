import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Coins,
  Dumbbell,
  Flame,
  Star,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { MAX_FOCUSED_DEVELOPMENT_PLAYERS } from '../../engine/awakeningEngine';
import { useGame } from '../../store/GameContext';

const TRACKER_EXPANDED_KEY = 'rtt_story_tracker_expanded_v1';

/** v12.77 the user's last choice wins; with none, phones start folded (the three rows push the match card down). */
function readInitialExpanded(): boolean {
  try {
    if (typeof window === 'undefined') return true;
    const saved = window.localStorage?.getItem(TRACKER_EXPANDED_KEY);
    if (saved === '1') return true;
    if (saved === '0') return false;
    return window.matchMedia?.('(min-width: 640px)').matches ?? true;
  } catch {
    return true;
  }
}

export function StoryChecklistTracker() {
  const { state, storyChecklist } = useGame();
  const [expanded, setExpandedRaw] = useState(readInitialExpanded);
  const setExpanded = (next: boolean) => {
    setExpandedRaw(next);
    try {
      window.localStorage?.setItem(TRACKER_EXPANDED_KEY, next ? '1' : '0');
    } catch {
      // ignore
    }
  };

  if (!state.storyMode || !state.season || !storyChecklist) return null;

  const cashM = state.season.budgetState?.transferCashM ?? 0;
  const focusedCount = state.season.focusedDevelopmentPlayerIds?.length ?? 0;
  const premonitionCount = state.season.awakeningPremonitions
    ? Object.keys(state.season.awakeningPremonitions).length
    : 0;
  const awakenedCount = state.season.awakenedPlayers
    ? Object.keys(state.season.awakenedPlayers).length
    : 0;

  return (
    <section
      id="story-checklist-tracker"
      className="rounded-lg border border-line bg-panel px-3 py-2 sm:px-4 sm:py-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <span className="hud-eyebrow font-mono text-amber-300/80 whitespace-nowrap shrink-0">
            STORY {state.storyMode.seasonLabel}
          </span>
          <span className="truncate text-xs sm:text-[13px] font-extrabold text-white">
            《{state.storyMode.title}》
          </span>
          <span className="inline-flex items-center gap-0.5 shrink-0">
            {[1, 2, 3].map((starIdx) => {
              const item = storyChecklist.items[starIdx - 1];
              const achieved = item?.status === 'achieved';
              return (
                <Star
                  key={starIdx}
                  className={`h-3.5 w-3.5 ${
                    achieved
                      ? 'fill-amber-400 text-amber-300'
                      : 'text-slate-600'
                  }`}
                />
              );
            })}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0 tabular-nums">
          <span
            title={`훈련장 집중 육성 (${focusedCount}/${MAX_FOCUSED_DEVELOPMENT_PLAYERS})`}
            className="hud-chip border-teal-500/35 bg-teal-500/10 font-mono text-teal-200"
          >
            <Dumbbell className="h-3 w-3 shrink-0 text-teal-300" />
            <span className="font-sans">육성</span>
            {focusedCount}/{MAX_FOCUSED_DEVELOPMENT_PLAYERS}
          </span>
          {premonitionCount > 0 && (
            <span className="inline-flex items-center rounded border border-violet-400/40 bg-violet-500/10 px-1.5 py-px text-[10px] font-bold leading-[1.4] text-cyan-200 whitespace-nowrap">
              ⚡꿈틀 {premonitionCount}
            </span>
          )}
          {awakenedCount > 0 && (
            <span className="inline-flex items-center gap-0.5 rounded border border-orange-500/35 bg-orange-500/10 px-1.5 py-px font-mono text-[10px] font-bold leading-[1.4] text-orange-200 whitespace-nowrap">
              <Flame className="h-3 w-3 text-orange-400 shrink-0" />
              {awakenedCount}
            </span>
          )}
          <span className="hud-chip border-emerald-500/30 bg-emerald-500/10 font-mono text-emerald-300">
            <Coins className="h-3 w-3 shrink-0 text-emerald-300" />
            €{cashM}M
          </span>
          <button
            type="button"
            onClick={() => setExpanded(!expanded)}
            aria-expanded={expanded}
            className="btn-ghost min-h-9 gap-1 px-2.5 text-[11px] text-slate-300 hover:text-white tabular-nums"
          >
            미션 {storyChecklist.starsEarned}/3
            {expanded ? (
              <ChevronUp className="h-3 w-3" />
            ) : (
              <ChevronDown className="h-3 w-3" />
            )}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="mt-2 grid grid-cols-1 divide-y divide-line border-t border-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {storyChecklist.items.map((item) => {
            const isOk = item.status === 'achieved';
            const isFail = item.status === 'failed';
            return (
              <div
                key={item.id}
                className={`flex min-w-0 items-start gap-1.5 py-1.5 text-[11px] leading-snug sm:px-3 sm:pt-2 sm:pb-0.5 sm:first:pl-0 sm:last:pr-0 ${
                  isOk
                    ? 'text-emerald-100'
                    : isFail
                      ? 'text-rose-200/85'
                      : 'text-slate-200'
                }`}
              >
                {isOk ? (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                ) : isFail ? (
                  <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                ) : (
                  <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400/75" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="font-bold truncate">
                    ★{item.starIndex} {item.shortLabel}
                  </div>
                  <div className="font-mono text-[10px] text-slate-400 tabular-nums break-keep leading-snug">
                    {item.progressText}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
