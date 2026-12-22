import type { AttackRouteId, MatchPlayerRating, MatchResult } from '../types/league';
import { getAllMatchEvents } from './matchEventList';

/**
 * v12.91.0: what the match record says, in the form the news and the fan board need it. A line that names
 * a moment ("caught on the break", "tired after 65 minutes") asks here first, so no text tells another match.
 */
export interface MatchTextFacts {
  /** Minutes of our goals and of the ones we let in, in order (own goals count for the side that got them) */
  scoredAt: number[];
  concededAt: number[];
  concededOnCounter: boolean;
  concededInBehind: boolean;
  concededFromWide: boolean;
  /** Two of our goals within three minutes */
  scoredTwiceQuickly: boolean;
  /** Our lead at half time (negative = behind) */
  halfTimeLead: number;
  ourPossession: number;
  oppShotsOnTarget: number;
}

/** A counter from deep, or a ball won high up and finished straight away: both catch the defence running back */
const ON_THE_BREAK: ReadonlySet<AttackRouteId> = new Set(['low_block_counter', 'gegenpress_steal']);
const IN_BEHIND: ReadonlySet<AttackRouteId> = new Set(['low_block_counter', 'gegenpress_steal', 'through_ball']);
const FROM_WIDE: ReadonlySet<AttackRouteId> = new Set(['early_cross', 'cutback']);

export function readMatchTextFacts(match: MatchResult, clubId: string): MatchTextFacts {
  const isHome = match.homeTeamId === clubId;
  const goals = getAllMatchEvents(match)
    .filter((e) => e.type === 'goal')
    .sort((a, b) => a.minute - b.minute);
  const scoredAt = goals.filter((e) => e.teamId === clubId).map((e) => e.minute);
  const conceded = goals.filter((e) => e.teamId !== clubId);
  // a penalty or an own goal tells nothing about how the move began
  const letInBy = (routes: ReadonlySet<AttackRouteId>) =>
    conceded.some((e) => !e.isPenalty && !e.isOwnGoal && e.attackRoute !== undefined && routes.has(e.attackRoute));
  const halfHome = match.halftimeHomeGoals ?? 0;
  const halfAway = match.halftimeAwayGoals ?? 0;
  return {
    scoredAt,
    concededAt: conceded.map((e) => e.minute),
    concededOnCounter: letInBy(ON_THE_BREAK),
    concededInBehind: letInBy(IN_BEHIND),
    concededFromWide: letInBy(FROM_WIDE),
    scoredTwiceQuickly: scoredAt.some((m, i) => i > 0 && m - scoredAt[i - 1] <= 3),
    halfTimeLead: isHome ? halfHome - halfAway : halfAway - halfHome,
    ourPossession: isHome ? match.homePossession : 100 - match.homePossession,
    oppShotsOnTarget: isHome ? match.awayShotsOnTarget : match.homeShotsOnTarget,
  };
}

/** One player's line on the match sheet, or undefined when he did not play. */
export function readPlayerLastMatch(
  match: MatchResult | null | undefined,
  playerId: string,
): { rating: number; goals: number; assists: number; minutes: number; isMom: boolean } | undefined {
  const row: MatchPlayerRating | undefined = match?.playerRatings.find((r) => r.playerId === playerId);
  if (!match || !row) return undefined;
  return {
    rating: row.rating,
    goals: row.goals,
    assists: row.assists,
    minutes: row.minutesPlayed,
    isMom: match.momPlayerId === playerId,
  };
}
