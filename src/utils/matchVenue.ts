import type { MatchResult } from '../types/league';

/**
 * v12.91 where a match was played, seen from one club. A one-off final (domestic cup, UCL) is on neutral
 * ground: the first club listed is only an order on the sheet, so it is neither a home nor an away match.
 */
export type MatchVenue = 'home' | 'away' | 'neutral';

type VenueSource = Partial<
  Pick<MatchResult, 'neutralVenue' | 'competition' | 'competitionLabel' | 'fixtureId'>
>;

/** Saves from before the flag are read by the competition label ("DFB-포칼 결승") or the fixture id. */
export function isNeutralVenueMatch(match: VenueSource | null | undefined): boolean {
  if (!match) return false;
  if (match.neutralVenue) return true;
  if (match.competition !== 'cup' && match.competition !== 'ucl') return false;
  return (
    /(^|\s)결승(전)?$/.test(match.competitionLabel ?? '') ||
    /-final(-\d+)?$/.test(match.fixtureId ?? '')
  );
}

export function resolveMatchVenue(
  match: VenueSource & Pick<MatchResult, 'homeTeamId'>,
  clubId: string,
): MatchVenue {
  if (isNeutralVenueMatch(match)) return 'neutral';
  return match.homeTeamId === clubId ? 'home' : 'away';
}

const MATCH_VENUE_LABELS: Record<MatchVenue, string> = {
  home: '홈',
  away: '원정',
  neutral: '중립',
};

export function matchVenueLabel(venue: MatchVenue): string {
  return MATCH_VENUE_LABELS[venue];
}

/** The same word for a line of a stored season history, which keeps only the competition, label and side. */
export function historyVenueLabel(entry: {
  competition: 'league' | 'cup' | 'ucl';
  label: string;
  isHome: boolean;
}): string {
  if (isNeutralVenueMatch({ competition: entry.competition, competitionLabel: entry.label })) {
    return MATCH_VENUE_LABELS.neutral;
  }
  return entry.isHome ? MATCH_VENUE_LABELS.home : MATCH_VENUE_LABELS.away;
}
