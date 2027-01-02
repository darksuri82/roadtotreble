import type { PenaltyKickLog } from './league';

/** One finished match as the live scoreboards replay it (season multicast and the UCL board). */
export interface CastMatch {
  key: string;
  label: string;
  homeTeamId: string;
  awayTeamId: string;
  /** 2nd leg only: aggregate before this match (home/away of THIS match) */
  aggHomeBefore?: number;
  aggAwayBefore?: number;
  goals: { minute: number; teamId: string; scorer: string }[];
  homeGoals: number;
  awayGoals: number;
  extraTime: boolean;
  penalties?: {
    home: number;
    away: number;
    winnerId: string;
    kicks?: PenaltyKickLog[];
  } | null;
  winnerId?: string | null;
  /** Key moments (goals, big saves, chances) under the score */
  feed?: CastFeedItem[];
  stats?: CastMatchStats;
  /** Knockout tie ID when this cast match corresponds to a UCL bracket tie */
  tieId?: string;
}

export interface CastFeedItem {
  minute: number;
  teamId: string;
  kind: 'goal' | 'save' | 'chance' | 'var' | 'tactic';
  text: string;
}

export interface CastMatchStats {
  homePossession: number;
  homeShots: number;
  awayShots: number;
  homeXg: number;
  awayXg: number;
}

/** The matches one scoreboard plays at the same time. */
export interface MatchCast {
  key: string;
  title: string;
  matches: CastMatch[];
}
