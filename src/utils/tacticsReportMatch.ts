import type { SeasonState } from '../types/game';
import type { MatchResult, TacticId } from '../types/league';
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
 * v12.83.1 what the user's own history holds of a match. The cup bracket and the UCL ties keep their own
 * copy of a result, so a detail view opened from there looks it up in the history by match id.
 */
function fromHistory<T>(
  match: MatchResult,
  season: UserMatchHistories | null | undefined,
  read: (stored: MatchResult) => T | null | undefined,
): T | null {
  const own = read(match);
  if (own) return own;
  if (!season) return null;
  const competition = match.competition ?? 'league';
  const history =
    (competition === 'cup'
      ? season.userCupMatchHistory
      : competition === 'ucl'
        ? season.userUclMatchHistory
        : season.userMatchHistory) ?? [];
  for (let i = history.length - 1; i >= 0; i--) {
    const found = history[i].fixtureId === match.fixtureId ? read(history[i]) : null;
    if (found) return found;
  }
  return null;
}

/** The stored tactics report of one of the user's matches. */
export function findStoredMatchReport(
  match: MatchResult,
  season: UserMatchHistories | null | undefined,
): PostMatchTacticsGrowthReport | null {
  return fromHistory(match, season, (m) => m.tacticsGrowthReport);
}

/** v15.8 the tactic the assistant moved away from in a skipped match, wherever its record is opened from. */
export function findStoredCoachVariation(
  match: MatchResult,
  season: UserMatchHistories | null | undefined,
): TacticId | null {
  return fromHistory(match, season, (m) => m.coachVariedFrom);
}
