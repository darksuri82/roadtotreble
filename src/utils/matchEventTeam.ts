import { readFormationText } from '../data/formations';
import type { MatchEvent } from '../types/league';

/**
 * v12.91 records saved before this version still carry the old "[전술 파훼 발동]" head and a shoot-out told
 * as if it were still to come: they read like the new lines.
 */
export function readMatchLine(text: string): string {
  return readFormationText(
    text
      .replace('[전술 파훼 발동] ', '상대가 전술을 읽었습니다 · ')
      .replace(/! (?:운명의 )?승부차기\((\d+-\d+)\)(?:까지 갑니다|로 돌입합니다)!$/, '. 승부차기 $1'),
  );
}

/**
 * v12.88 the side a timeline line belongs to on screen. A save is stored under the saving side (the
 * stats count it there) but usually reads as the shooter's chance, so it wears the shooting side's badge.
 * v12.91 the one save line written about the keeper himself ("OOO, 결정적인 선방!") names no shooter, so
 * it keeps the keeper's side. Every match record list goes through here.
 */
export function displayTeamIdForEvent(
  ev: Pick<MatchEvent, 'type' | 'teamId'> & Partial<Pick<MatchEvent, 'scorerName' | 'description'>>,
  homeTeamId: string,
  awayTeamId: string,
): string {
  if (ev.type !== 'save') return ev.teamId;
  const aboutKeeper = Boolean(ev.description) && !ev.scorerName;
  if (aboutKeeper) return ev.teamId;
  return ev.teamId === homeTeamId ? awayTeamId : homeTeamId;
}
