import type { DynastySeasonNumber } from './dynasty';
import type { MatchCompetitionType } from './league';

/**
 * v13.1.0 rivals and old pupils of a dynasty run. Only facts are kept (scores, minutes, names, fees):
 * every sentence about them is written when it is shown.
 */
export type RivalryStage = 0 | 1 | 2 | 3;

export type RivalryMomentKind =
  /** we scored the goal that decided it at 85' or later / they did */
  | 'late_win'
  | 'late_loss'
  /** we were behind and won / they did it to us */
  | 'comeback'
  | 'collapse'
  /** decided by three goals or more */
  | 'heavy_win'
  | 'heavy_loss'
  /** somebody was sent off */
  | 'red'
  /** a knockout tie: we went through / we went out */
  | 'ko_win'
  | 'ko_loss'
  | 'final_win'
  | 'final_loss'
  /** they took a player we had agreed a deal for */
  | 'hijack'
  /** a key player of ours left straight for them */
  | 'betrayal';

export type RivalryDuelKind = 'title' | 'top4' | 'relegation';

/** One thing both sets of fans still talk about */
export interface RivalryMoment {
  s: DynastySeasonNumber;
  k: RivalryMomentKind;
  /** competition and round (league round, cup stage number, UCL round); missing for a transfer */
  c?: MatchCompetitionType;
  r?: number;
  /** our goals and theirs */
  gf?: number;
  ga?: number;
  /** the minute it turned on */
  m?: number;
  /** who did it (scorer, the man sent off, the player who moved) */
  n?: string;
  /** a shoot-out decided it: our kicks and theirs */
  pf?: number;
  pa?: number;
  /** how many of our meetings had been played by then, this one included: `seq` from here on is what came later */
  i?: number;
}

export interface RivalryLastMeeting {
  s: DynastySeasonNumber;
  c: MatchCompetitionType;
  r: number;
  gf: number;
  ga: number;
  /** it settled a knockout tie: for us or for them */
  ko?: 'w' | 'l';
  /** the shoot-out that did it: our kicks and theirs */
  pf?: number;
  pa?: number;
}

/** Everything counted in goals: a shoot-out is a draw here and a knockout win or loss in `ko` */
export interface RivalryClubRecord {
  p: number;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
  /** wins in a row (+) or defeats in a row (-) against them; 0 after a draw */
  streak: number;
  /** what the meetings add up to; the stage is read from it */
  heat: number;
  /** direct duels for the same prize */
  duels?: Partial<Record<RivalryDuelKind, number>>;
  /** knockout ties won and lost */
  ko?: { w: number; l: number };
  last?: RivalryLastMeeting;
  /** the meeting before that one */
  prev?: RivalryLastMeeting;
  /** the strongest memories, newest last */
  moments?: RivalryMoment[];
  /** every meeting in order: W D L by goals, w / l when the tie went the other way than the score says */
  seq?: string;
}

export interface DynastyRivalryState {
  /** user matches of season `s` already counted, per competition */
  cursor: { s: DynastySeasonNumber; league: number; cup: number; ucl: number };
  clubs: Record<string, RivalryClubRecord>;
  /** the first season counted, when the run is older than these records (a save from before v13.1.0) */
  since?: DynastySeasonNumber;
}

/** How he left us. Loans that ended are not departures. */
export type AlumniExit = 'sell' | 'release' | 'expire';

export interface AlumniVersusUs {
  p: number;
  g: number;
  a: number;
  /** the last time he played against us */
  last?: {
    s: DynastySeasonNumber;
    c: MatchCompetitionType;
    r: number;
    g: number;
    a: number;
    /** rating x10, as an integer */
    rt: number;
    mom?: true;
    gf: number;
    ga: number;
  };
}

/** A player who really wore our shirt and left. Name, matches and goals for us come from the career ledger. */
export interface AlumniRecord {
  /** the season he left in and the league round (0 = the summer before that season) */
  s: DynastySeasonNumber;
  r: number;
  via: AlumniExit;
  ovr: number;
  feeM?: number;
  /** the club he went to first */
  to?: string;
  vs?: AlumniVersusUs;
  /** only the departure list of an older save knows him: the season is right, the time of year is not known */
  seeded?: true;
  /** he may have met us in a match whose line-ups were not kept: `vs` can lack a meeting */
  open?: true;
}

/** What a manager said on the phone about the next meeting with a club: it is settled when that match is over */
export type RivalStance = 'calm' | 'bold' | 'silent';
