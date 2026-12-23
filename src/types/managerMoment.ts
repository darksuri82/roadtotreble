import type { Player } from './player';

export type MatchCompetition = 'league' | 'cup' | 'ucl';

/** Matches worth stopping the season for. */
export type ManagerMomentKind =
  | 'losing_streak'
  | 'heavy_loss'
  | 'knockout_eve'
  | 'title_decider'
  | 'relegation_decider'
  | 'ucl_decider'
  | 'giant_killing'
  | 'comeback'
  | 'big_win'
  | 'unbeaten_milestone'
  | 'star_benched';

export type NextFixtureKind = 'league' | 'cup' | 'ucl_league' | 'ucl_knockout';

export interface NextFixtureContext {
  kind: NextFixtureKind;
  opponentName: string;
  /** v13.1.0 the club behind the name (the multiplayer league builds this type without it) */
  opponentId?: string;
  /** league table place, null when the opponent is not in the user's table */
  opponentRank: number | null;
  isHome: boolean;
  /** semi-final or final */
  isLateRound: boolean;
  /** one match decides it: there is no round after this one */
  isFinal?: boolean;
  /** knockout ties: one match, or the first or second of two */
  leg?: 'single' | 'first' | 'second';
  /** goals ahead on aggregate before a second leg (negative: behind) */
  aggregateLead?: number;
  /** competition and round of that match, for the line under a scene that looks ahead ("UCL 16강 2차전") */
  label?: string;
}

/** Everything the event rules know about the match just played and the one ahead. */
export interface ManagerMomentContext {
  competition: MatchCompetition;
  round: number;
  totalRounds: number;
  leagueSize: number;
  outcome: 'W' | 'D' | 'L';
  userGoals: number;
  oppGoals: number;
  userXg: number;
  decidedOnPenalties: boolean;
  comeback: boolean;
  wasHome: boolean;
  /** a final: neither club played at home */
  wasNeutral?: boolean;
  /** places in the table before this result (null before the table means something) */
  opponentRankGap: number | null;
  userRank: number;
  pointsBehindLeader: number;
  /** points ahead of the second club, only while first (missing: not known, read as level) */
  leadOverSecond?: number;
  /** points between the club and the last European place (negative: outside) */
  pointsAboveUclLine: number;
  /** points between the club and the relegation places (negative: inside) */
  pointsAboveDrop: number;
  winStreak: number;
  lossStreak: number;
  cleanSheetStreak: number;
  unbeatenStreak: number;
  next: NextFixtureContext | null;
  isStoryMode: boolean;
  /** the last season of the career: no summer, no offseason settlement and no next season follow it */
  isLastSeason?: boolean;
}

export interface EligibleManagerEvent {
  templateId: string;
  /** which wording of the template fits this moment; none means the default text */
  variantId?: string;
  target?: Player;
  streak: number;
}
