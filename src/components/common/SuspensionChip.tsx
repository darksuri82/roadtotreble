import { isPlayerSuspended } from '../../engine/conditionEngine';
import type { PlayerConditionState } from '../../types/condition';

/** v15.4 sent off in the last match: shown until he has sat out the next one. */
export function SuspensionChip({
  condition,
  compact = false,
}: {
  condition: PlayerConditionState | undefined | null;
  compact?: boolean;
}) {
  if (!isPlayerSuspended(condition)) return null;
  const matches = condition?.suspendedMatches ?? 0;
  return (
    <span
      title={`퇴장으로 다음 ${matches}경기 출전 정지`}
      className={`inline-flex shrink-0 items-center gap-0.5 rounded border border-rose-400/45 bg-canvas text-[11px] font-bold leading-none text-rose-300 whitespace-nowrap ${
        compact ? 'px-0.5' : 'px-1 py-0.5'
      }`}
    >
      <span aria-hidden className="h-2 w-1.5 rounded-[1px] bg-rose-500" />
      {compact ? '정지' : `정지 ${matches}경기`}
    </span>
  );
}
