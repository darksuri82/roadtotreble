import type { SeasonState } from '../types/game';
import type { MatchResult } from '../types/league';
import type { PostMatchTacticsGrowthReport } from '../types/tactics';

/**
 * v12.83.1 whether a post-match tactics report belongs to this match.
 * Reports carry the match id; older saves do not and fall back to round + competition.
 */
export function isReportForMatch(
  report: PostMatchTacticsGrowthReport,
  match: MatchResult,
): boolean {
  if ((match.competition ?? 'league') !== report.competition) return false;
  if (report.fixtureId) return report.fixtureId === match.fixtureId;
  return report.round === match.round;
}

type UserMatchHistories = Pick<
  SeasonState,
  'userMatchHistory' | 'userCupMatchHistory' | 'userUclMatchHistory'
>;

/**
 * v12.83.1 the stored report of one of the user's matches. The cup bracket and the UCL ties keep
 * their own copy of a result, so a detail view opened from there looks the report up in the user's
 * history by match id.
 */
export function findStoredMatchReport(
  match: MatchResult,
  season: UserMatchHistories | null | undefined,
): PostMatchTacticsGrowthReport | null {
  if (match.tacticsGrowthReport) return match.tacticsGrowthReport;
  if (!season) return null;
  const competition = match.competition ?? 'league';
  const history =
    (competition === 'cup'
      ? season.userCupMatchHistory
      : competition === 'ucl'
        ? season.userUclMatchHistory
        : season.userMatchHistory) ?? [];
  for (let i = history.length - 1; i >= 0; i--) {
    const stored = history[i];
    if (stored.fixtureId === match.fixtureId && stored.tacticsGrowthReport) {
      return stored.tacticsGrowthReport;
    }
  }
  return null;
}
