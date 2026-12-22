import type { LeagueId } from '../types/league';

/** One spelling for the five leagues on compact chips and every multiplayer screen. */
export const LEAGUE_SHORT_LABELS: Record<LeagueId, string> = {
  epl: 'EPL',
  laliga: '라리가',
  seriea: '세리에 A',
  bundesliga: '분데스리가',
  ligue1: '리그 1',
};

export function leagueShortLabel(leagueId: string): string {
  return (LEAGUE_SHORT_LABELS as Record<string, string>)[leagueId] ?? '';
}
