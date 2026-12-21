import type { MatchEvent } from '../types/league';

/**
 * v12.88 the side a timeline line belongs to on screen. A save is stored under the saving side (the
 * stats count it there) but reads as the shooter's chance, so it wears the shooting side's badge; the
 * live list, the hub report and the match detail all show it the same way.
 */
export function displayTeamIdForEvent(
  ev: Pick<MatchEvent, 'type' | 'teamId'>,
  homeTeamId: string,
  awayTeamId: string,
): string {
  if (ev.type !== 'save') return ev.teamId;
  return ev.teamId === homeTeamId ? awayTeamId : homeTeamId;
}
