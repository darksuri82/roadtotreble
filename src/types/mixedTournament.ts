import type { FormationId, ManagerRouletteState, UserClubProfile } from './game';
import type { Club, LeagueId, LiveHalftimeState, TacticId } from './league';
import type { MasteryId } from './mastery';
import type { Player } from './player';
import type { PlayerTacticsConfig, RoleFamiliarityMap, TeamStyleTweaks } from './tactics';

/** v14.0 the 16-team tournament where current clubs and historical teams share one bracket. */
export type TourneyStage = 'r16' | 'qf' | 'sf' | 'final';

export type TourneyThemeId =
  | 'century_mix'
  | 'treble_dynasty'
  | 'england_eras'
  | 'spain_italy'
  | 'legends_xi'
  | 'underdog_cup'
  | 'all_out_attack'
  | 'tactician_war'
  | 'iron_wall'
  | 'big_ear_reunion';

export interface TourneyTheme {
  id: TourneyThemeId;
  name: string;
  /** one or two short sentences, true for every seed */
  blurb: string;
  /** always in the field */
  core: readonly string[];
  /** seeded picks that fill the field up to fifteen */
  draws: readonly { from: readonly string[]; count: number }[];
}

export type TourneyTeamKind = 'user' | 'current' | 'historical' | 'era';

/** One entrant, rebuilt from the game's own data; only its id is ever saved. */
export interface TourneyTeam {
  id: string;
  kind: TourneyTeamKind;
  /** ratings already carry the tournament's own correction */
  club: Club;
  leagueId: LeagueId;
  /** '14-15' for a historical team, '1970s' for an era XI, null for a current club */
  seasonLabel: string | null;
  managerName: string;
  /** exactly eleven, in formation order */
  starters: Player[];
  bench: Player[];
  /** seeding value: about the level the match engine really plays the team at */
  strength: number;
}

export interface TourneySetup {
  themeId: TourneyThemeId;
  seed: string;
  /** the Monday (KST) of the week this draw belonged to when it was opened, null for a free draw */
  weekKey: string | null;
  /** opened from a link or a typed code */
  shared: boolean;
}

export interface TourneyScorer {
  teamId: string;
  name: string;
  /** '67' or '90+2' */
  minute: string;
  ownGoal?: boolean;
  penalty?: boolean;
}

export interface TourneyMatchRecord {
  stage: TourneyStage;
  /** place in the stage, 0 at the top of the bracket */
  index: number;
  /** the user is always first; otherwise the upper slot of the bracket */
  homeId: string;
  awayId: string;
  homeGoals: number;
  awayGoals: number;
  extraTime: boolean;
  penalties: { home: number; away: number } | null;
  winnerId: string;
  scorers: TourneyScorer[];
}

export type TourneySquadSource = 'career' | 'record' | 'draft';

/** The user's team for one run. A copy: the career, the hall of fame and the draft are never written. */
export interface TourneySquad {
  source: TourneySquadSource;
  sourceLabel: string;
  userClub: UserClubProfile;
  manager: ManagerRouletteState;
  formation: FormationId;
  defaultTactic: TacticId;
  starters: Player[];
  bench: Player[];
  /** v14.1 the roles, the core axis, the takers and the substitution plan; absent or null = nothing set */
  playerTactics?: PlayerTacticsConfig | null;
  /** v14.1 the team style; absent or null = the tactic's own */
  teamStyle?: TeamStyleTweaks | null;
  /** v14.1 how well the season's men know their roles (only the season's team brings it) */
  roleFamiliarity?: RoleFamiliarityMap | null;
}

/** A user match in progress, saved at the start of each period. */
export interface TourneyLiveSave {
  stage: TourneyStage;
  halftime: LiveHalftimeState;
  formation: FormationId;
  tactic: TacticId;
  starters: Player[];
  bench: Player[];
  /** the line-up to go back to when the match is over */
  kickoff: { formation: FormationId; starters: Player[]; bench: Player[] };
  etSubIds: string[];
  /** v14.1 the squad's `playerTactics` as this match has them now */
  playerTactics?: PlayerTacticsConfig | null;
}

export interface TourneyRun {
  version: 1;
  /** one per attempt, so a finished run is counted exactly once */
  runId: string;
  setup: TourneySetup;
  /** 1 for the first try at this draw; a retry replays the same draw with new match seeds */
  attempt: number;
  /** sixteen ids in bracket order, 'user-club' for the user */
  slots: string[];
  matches: TourneyMatchRecord[];
  /** the user's next match, or the stage the run ended in */
  stage: TourneyStage;
  status: 'playing' | 'champion' | 'eliminated';
  squad: TourneySquad;
  live: TourneyLiveSave | null;
  /** mastery goals this run reached and its last screen has not shown yet */
  unlocked?: MasteryId[];
}
