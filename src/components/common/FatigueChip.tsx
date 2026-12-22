import { getFatigueOvrPenalty } from '../../engine/conditionEngine';
import type { PlayerConditionState } from '../../types/condition';

/** v12.89 friendly fatigue: shown only while it lasts. */
export function FatigueChip({
  condition,
  compact = false,
}: {
  condition: PlayerConditionState | undefined | null;
  compact?: boolean;
}) {
  const penalty = getFatigueOvrPenalty(condition);
  const matches = condition?.fatigueMatches ?? 0;
  if (penalty >= 0 || matches <= 0) return null;
  return (
    <span
      title={`친선 경기 피로 ${matches}경기 · OVR ${penalty}`}
      className={`inline-flex shrink-0 items-center rounded border border-orange-400/45 bg-canvas font-bold leading-none text-orange-300 tabular-nums whitespace-nowrap ${
        compact ? 'px-0.5 py-px text-[8px]' : 'px-1 py-0.5 text-[9.5px]'
      }`}
    >
      {compact ? `피로${matches}` : `피로 ${matches}경기`}
    </span>
  );
}
