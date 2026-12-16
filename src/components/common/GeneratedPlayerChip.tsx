import type { Player } from '../../types/player';

/** Fictional depth players (club list fillers, emergency FA backups) — academy youth are excluded. */
export function isFictionalDepthPlayer(
  player: Pick<Player, 'isGenerated' | 'isYouthAcademy' | 'isHomegrownYouth'>,
): boolean {
  return Boolean(player.isGenerated) && !player.isYouthAcademy && !player.isHomegrownYouth;
}

/**
 * v12.61: marks a fictional depth player generated to complete a real club's list, so it is never
 * mistaken for a real squad member.
 */
export function GeneratedPlayerChip({
  player,
}: {
  player: Pick<Player, 'isGenerated' | 'isYouthAcademy' | 'isHomegrownYouth'>;
}) {
  if (!isFictionalDepthPlayer(player)) return null;
  return (
    <span
      className="shrink-0 rounded border border-slate-500/40 px-1 py-px text-[9px] font-bold leading-none text-slate-400"
      title="실존 명단을 채우기 위한 가상 선수"
    >
      가상
    </span>
  );
}
