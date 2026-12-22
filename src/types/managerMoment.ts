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
  /** league table place, null when the opponent is not in the user's table */
  opponentRank: number | null;
  isHome: boolean;
  /** semi-final or final */
  isLateRound: boolean;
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
  /** places in the table before this result (null before the table means something) */
  opponentRankGap: number | null;
  userRank: number;
  pointsBehindLeader: number;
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
}

export interface EligibleManagerEvent {
  templateId: string;
  target?: Player;
  streak: number;
}
