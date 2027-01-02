import type { AiManagerProfile, FormationId } from './game';
import type { Player, Position, SubPosition } from './player';

export type LeagueId = 'epl' | 'laliga' | 'seriea' | 'bundesliga' | 'ligue1';

export type JerseyPattern =
  | 'solid'
  | 'stripes'
  | 'hoops'
  | 'sash'
  | 'half'
  | 'pinstripes'
  | 'chevron'
  | 'quarters'
  | 'center_band'
  | 'chest_band'
  | 'checkered'
  | 'gradient';

export type TacticId =
  | 'possession'
  | 'gegenpressing'
  | 'counter'
  | 'wingplay'
  | 'balanced';

export interface Club {
  id: string;
  name: string;
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  pattern?: JerseyPattern;
  formation: FormationId;
  defaultTactic: TacticId;
  att: number;
  mid: number;
  def: number;
  topScorers: [string, string, string];
  isUser?: boolean;
  manager?: AiManagerProfile;
}

export interface LeagueData {
  id: LeagueId;
  name: string;
  koreanName: string;
  country: string;
  accentColor: string;
  totalRounds: number;
  transferWindows: [number, number, number];
  uclSpots: number;
  relegationSpots: number;
  clubs: Club[];
}

export type MatchEventType =
  | 'goal'
  | 'chance'
  | 'save'
  | 'var_offside'
  | 'yellow'
  | 'red'
  | 'kickoff'
  | 'halftime'
  | 'fulltime'
  | 'sub';

export type HighlightPatternId =
  | 'wing_cross_header'
  | 'cutback_finish'
  | 'through_ball_1v1'
  | 'cut_inside_curler'
  | 'corner_kick'
  | 'direct_free_kick'
  | 'high_press_counter'
  | 'u_buildup_switch'
  | 'rebound_finish'
  | 'penalty_kick';

export type HighlightOutcomeType =
  | 'goal'
  | 'save'
  | 'woodwork'
  | 'blocked'
  | 'near_miss'
  | 'var_offside';

export type ShotAngleType =
  | 'near_post'
  | 'far_post'
  | 'acute_left'
  | 'acute_right'
  | 'center';

export type AttackRouteId =
  | 'early_cross'
  | 'cutback'
  | 'through_ball'
  | 'solo_dribble'
  | 'cut_inside_curler'
  | 'long_range_cannon'
  | 'tiki_taka_triangle'
  | 'u_buildup_switch'
  | 'gegenpress_steal'
  | 'low_block_counter'
  | 'corner_header'
  | 'direct_fk'
  | 'rebound_poach'
  | 'penalty_kick';

export type FinishTypeId =
  | 'inside_shot'
  | 'one_touch'
  | 'curler'
  | 'power_drive'
  | 'long_cannon'
  | 'header'
  | 'volley'
  | 'chip_1v1'
  | 'solo_finish'
  | 'free_kick'
  | 'penalty';

export interface MatchEvent {
  minute: number;
  half: 1 | 2;
  type: MatchEventType;
  teamId: string;
  teamShortName?: string;
  teamColor?: string;
  isUserTeam?: boolean;
  scorerName?: string;
  scorerId?: string;
  assistName?: string;
  assistId?: string;
  xgDelta?: number;
  highlightPattern?: HighlightPatternId;
  highlightOutcome?: HighlightOutcomeType;
  attackRoute?: AttackRouteId;
  finishType?: FinishTypeId;
  dribbleBeatCount?: number;
  /** v12.56 minute of the half's added time it came in (shown as 45+N / 90+N; `minute` stays the half's last). */
  addedMinute?: number;
  contestDefenderName?: string;
  shotAngle?: ShotAngleType;
  isPenalty?: boolean;
  pkDirection?: 'left' | 'center' | 'right';
  reboundOrigin?: 'save' | 'woodwork' | 'blocked';
  secondaryShooterName?: string;
  subOutName?: string;
  subInName?: string;
  /** v12.51 a goal put in by a defender of the other side: no scorer / assist credit (`scorerId` unset). */
  isOwnGoal?: boolean;
  ownGoalPlayerId?: string;
  ownGoalPlayerName?: string;
  /** v12.51 a red card that is a second booking (`type: 'red'`). */
  isSecondYellow?: boolean;
  description: string;
}

export interface MatchPlayerRating {
  playerId: string;
  playerName: string;
  teamId: string;
  position: Position;
  subPosition: SubPosition;
  rating: number; // 1.0 .. 10.0
  goals: number;
  assists: number;
  xg: number;
  minutesPlayed: number;
  isSub?: boolean;
  isLegend?: boolean;
  classicEra?: import('./player').ClassicEra;
}

export type MatchCompetitionType = 'league' | 'cup' | 'ucl';

export interface PenaltyKickLog {
  round: number; // 1..5+
  teamId: string;
  teamShortName: string;
  kickerName: string;
  scored: boolean;
  homeScoreAfter: number;
  awayScoreAfter: number;
}

export interface ExtraTimeInfo {
  homeEtGoals: number; // Goals scored during 91'~120'
  awayEtGoals: number;
  etEvents: MatchEvent[];
  penalties?: {
    homePenGoals: number;
    awayPenGoals: number;
    kicks: PenaltyKickLog[];
    winnerTeamId: string;
  };
  winnerTeamId: string;
}

export interface AiPreMatchCounterInfo {
  managerName: string;
  managerOvr: number;
  originalTactic: TacticId;
  appliedTactic: TacticId;
  timing: 'kickoff' | 'first_half';
  minute: number; // 0 for kickoff, 18..28 for 1st-half tactical shift
  exposureScore: number;
  responseLevelLabel: '제한적' | '맞춤 대응' | '정밀 파훼';
  headline: string;
}

export interface AiHalftimeAdjustment {
  managerName: string;
  managerOvr: number;
  changedFormation: boolean;
  previousFormation: FormationId;
  newFormation: FormationId;
  changedTactic: boolean;
  previousTactic: TacticId;
  newTactic: TacticId;
  subsMade: { outPlayerName: string; inPlayerName: string }[];
  headline: string; // e.g. "⚡ 한지 플릭 감독 하프타임 대응: 3-5-2 DM 전환 · 역습 전술"
  updatedStarters?: Player[];
  updatedBench?: Player[];
}

export interface MatchResult {
  fixtureId: string;
  round: number;
  competition?: MatchCompetitionType;
  competitionLabel?: string;
  homeTeamId: string;
  awayTeamId: string;
  /** v12.91 played on neutral ground (a one-off final): no home edge, and counted as neither home nor away */
  neutralVenue?: boolean;
  homeGoals: number; // Total goals including ET if played
  awayGoals: number;
  homeGoals90?: number;
  awayGoals90?: number;
  homeXg: number;
  awayXg: number;
  homePossession: number;
  homeShots: number;
  awayShots: number;
  homeShotsOnTarget: number;
  awayShotsOnTarget: number;
  homeTactic: TacticId;
  awayTactic: TacticId;
  homeFormation: FormationId;
  awayFormation: FormationId;
  homeTacticBonus: number;
  awayTacticBonus: number;
  /** the tactic, the shape or a man was changed at half time (automatic second-half subs do not count) */
  halftimeAdjusted?: boolean;
  /** v12.91 a live order or sub in the second half re-played the rest of it */
  secondHalfAdjusted?: boolean;
  /** v12.91 a skipped match the assistant played with another tactic: the default he moved away from */
  coachVariedFrom?: TacticId;
  aiPreMatchCounter?: AiPreMatchCounterInfo;
  aiHalftimeAdjustment?: AiHalftimeAdjustment;
  halftimeHomeGoals?: number;
  halftimeAwayGoals?: number;
  extraTime?: ExtraTimeInfo;
  events: MatchEvent[];
  playerRatings: MatchPlayerRating[];
  momPlayerId: string;
  momPlayerName: string;
  momRating: number;
  /** v12.14.0: Post-match tactics resonance & age-open role growth report (optional for legacy saves) */
  tacticsGrowthReport?: import('./tactics').PostMatchTacticsGrowthReport;
  /** v12.41.0: user-side role counter turning points (computed by the match engine) */
  roleTurningPoints?: import('./tactics').TacticalTurningPoint[];
  /** v12.15.0: Big-match spotlight tag/badge, applied 1-match gambit, and 1-line post-match outcome note */
  spotlightTag?: import('./game').BigMatchSpotlightTag;
  spotlightBadge?: string;
  appliedGambit?: import('./game').PreMatchGambitId;
  spotlightOutcomeNote?: string;
}

export interface LiveSubRecord {
  minute: number;
  outPlayerId: string;
  outPlayerName: string;
  inPlayerId: string;
  inPlayerName: string;
  slotIndex: number;
}

export type LiveTempoMode = 'park' | 'balanced' | 'all_out';

export interface LiveManMarkAssignment {
  markerPlayerId: string;
  markerPlayerName: string;
  targetPlayerId: string;
  targetPlayerName: string;
}

/**
 * v12.60.0 one-click live focus on top of the tempo switch (one at a time, `null` = none):
 * `hold` slow it down and keep the ball, `flank_top` / `flank_bottom` overload the flank on the top /
 * bottom of the broadcast screen, `behind` go in behind the line, `press` push up and hunt the ball.
 */
export type LiveFocusId = 'hold' | 'flank_top' | 'flank_bottom' | 'behind' | 'press';

export const LIVE_FOCUS_IDS: readonly LiveFocusId[] = ['hold', 'flank_top', 'flank_bottom', 'behind', 'press'];

/** v12.78 touchline encouragement: three team orders and one for a single player. */
export type LiveEncouragementKind = 'lift' | 'demand' | 'calm' | 'player';

export interface LiveEncouragementRecord {
  kind: LiveEncouragementKind;
  minute: number;
  /** the player spoken to (`kind: 'player'` only) */
  playerId?: string | null;
}

export interface LiveTouchlineDirectives {
  tempo: LiveTempoMode;
  manMark: LiveManMarkAssignment | null;
  /** v12.60.0 live focus (missing in older saves = none) */
  focus?: LiveFocusId | null;
  /** v12.78 every encouragement given this match, in order (missing in older saves = none) */
  encouragements?: LiveEncouragementRecord[];
}

/** v12.78 one of my in-match interventions, as it landed (the post-match report reads its before / after). */
export type LiveInterventionKind = 'tempo' | 'mark' | 'focus' | 'role' | 'sub' | 'encourage';
export interface LiveInterventionLogEntry {
  minute: number;
  kind: LiveInterventionKind;
  label: string;
  /** v12.79 a substitution: the player who came on (his goals / assists after it are the joker line); a role
   * change: the player whose role changed */
  playerId?: string;
  playerName?: string;
  /** v12.79 a role change: the role he took (null = role cleared) */
  roleId?: import('./tactics').PlayerRoleId | null;
}

export interface LiveTouchlineSegment {
  fromMinute: number;
  tempo: LiveTempoMode;
  markerPlayerId: string | null;
  /** Team tactic active starting at `fromMinute` so past stamina drain never retroactively shifts */
  tactic?: TacticId;
  /** v12.60.0 live focus active from `fromMinute` (a press costs legs, holding the ball saves them) */
  focus?: LiveFocusId | null;
}

/** v12.82.0 one player's counts on the 2D pitch (live-played halves). */
export interface LivePitchPlayerTrace {
  touches: number;
  passes: number;
  shots: number;
  takeOns: number;
  /** v12.84.0 balls won back (tackle, interception, loose ball, claim); older traces omit it */
  regains?: number;
  /** v12.84.0 of them, won in our own third (the danger area) */
  deepRegains?: number;
}

/** v12.84.0 the opposing ace on the 2D pitch (the man the breakwater core axis was there to stop). */
export interface LivePitchAceTrace {
  playerId: string;
  name: string;
  touches: number;
  shots: number;
}

/** v12.82.0 one side's per-player counts on the 2D pitch. */
export interface LivePitchTrace {
  byPlayerId: Record<string, LivePitchPlayerTrace>;
  /** All outfield touches of the side (the base of a touch share). */
  teamTouches: number;
  /** All open-play shots of the side. */
  teamShots: number;
  /** v12.84.0 the side's offside-trap line steps / offsides it drew from them (older traces omit them) */
  trapSteps?: number;
  oppOffsides?: number;
  /** v12.84.0 their outfield touches and open-play shots, and their ace's share */
  oppTouches?: number;
  oppShots?: number;
  oppAce?: LivePitchAceTrace | null;
  /** v15.7 what each side did of the things the tactics are about */
  marks?: LiveTacticMarks;
  oppMarks?: LiveTacticMarks;
  /** the tactic they were counted under, and the half it was switched to (absent: played from the start) */
  marksTactic?: TacticId;
  marksSince?: 2 | 3 | 4;
}

export interface LiveTacticMarks {
  /** one-touch passes that found their man */
  oneTouch: number;
  /** balls won in the other side's half */
  oppHalfWins: number;
  behindAttacks: number;
  wideAttacks: number;
}

/** v12.87 a match's shot counts, xG and possession at one moment (the start of an extra-time half). */
export interface LivePeriodMetrics {
  homeShots: number;
  awayShots: number;
  homeShotsOnTarget: number;
  awayShotsOnTarget: number;
  homeXg: number;
  awayXg: number;
  homePossession: number;
}

/** v12.84.0 the half-time read's inputs other than the score and xG. */
export interface LiveHalftimeHintContext {
  oppManagerName?: string;
  oppManagerOvr?: number;
  weakestZoneLabel?: string;
  strongestZoneLabel?: string;
  /** v12.91 whose weakest / strongest zones these are (older saves omit it: the side the match was built for) */
  zonesFor?: 'home' | 'away';
}

export interface LiveHalftimeState {
  fixtureId: string;
  /** v12.62 the match's own random seed, drawn at kick-off and saved (every later stage draws from it) */
  resultSeed?: string;
  round: number;
  competition?: MatchCompetitionType;
  competitionLabel?: string;
  isKnockoutDecider?: boolean; // Single-leg cup/final OR 2nd-leg UCL tie
  aggHomeBeforeMatch?: number; // For 2nd-leg UCL tie: home team's 1st-leg goals
  aggAwayBeforeMatch?: number; // For 2nd-leg UCL tie: away team's 1st-leg goals
  /** v12.72.0: 원정 다득점 규정(2021-22 이전 시즌의 스토리 UCL 2차전) */
  awayGoalsRule?: boolean;
  homeTeamId: string;
  awayTeamId: string;
  /** v12.91 carried from the fixture so every later stage (second half, live orders, extra time) agrees */
  neutralVenue?: boolean;
  isUserHome: boolean;
  homeGoals: number;
  awayGoals: number;
  homeXg: number;
  awayXg: number;
  homePossession: number;
  homeShots: number;
  awayShots: number;
  homeShotsOnTarget: number;
  awayShotsOnTarget: number;
  homeTactic: TacticId;
  awayTactic: TacticId;
  homeFormation: FormationId;
  awayFormation: FormationId;
  firstHalfEvents: MatchEvent[];
  tacticalHint: string;
  recommendedTactic: TacticId;
  recommendedFormation?: FormationId;
  /**
   * v12.84.0 what the half-time read was built on besides the score (their manager, our weakest / strongest
   * zone), so the read is rebuilt from the half the pitch actually played (older saves omit it)
   */
  tacticalHintContext?: LiveHalftimeHintContext;
  halftimeSubsMade: number;
  liveSubs?: LiveSubRecord[];
  /** v12.78 my touchline interventions this match (tempo · mark · focus · role · encouragement) */
  interventionLog?: LiveInterventionLogEntry[];
  /** v12.82.0 my side's per-player counts of the halves played on the 2D pitch (the 내 전술 흔적 line) */
  liveTrace?: LivePitchTrace | null;
  /** v15.7 how far the pitch has decided this match */
  livePlayedTo?: { half: 1 | 2 | 3 | 4; minute: number };
  preMatchStarters?: (Player | null)[];
  preMatchBench?: (Player | null)[];
  /** v12.91 the eleven and bench that kicked off, kept only when a bench man covered for an injured starter */
  kickoffStarters?: (Player | null)[];
  kickoffBench?: (Player | null)[];
  preMatchFormation?: FormationId;
  userTacticAtKickoff: TacticId;
  userFormationAtKickoff: FormationId;
  aiPreMatchCounter?: AiPreMatchCounterInfo;
  aiHalftimeAdjustment?: AiHalftimeAdjustment;
  /** Live touchline orders (tempo 3-step switch + 1v1 man-marking) */
  touchlineDirectives?: LiveTouchlineDirectives;
  /** Piecewise timeline of touchline orders & team tactics for monotonic stamina calculation */
  touchlineTimeline?: LiveTouchlineSegment[];
  /** Immutable remaining stamina % snapshot frozen at the last completed checkpoint (45', 90', 105') */
  staminaSnapshotByPlayerId?: Record<string, number>;
  /** Match minute at which `staminaSnapshotByPlayerId` was frozen (45 | 90 | 105) */
  staminaSnapshotMinute?: number;
  phase:
    | 'first_half'
    | 'halftime'
    | 'second_half'
    | 'extra_time_break'
    | 'extra_time'
    | 'extra_time_ht'
    | 'extra_time_2'
    | 'penalties';
  fullMatchResult?: MatchResult;
  etFirstHalfResult?: MatchResult;
  /**
   * v12.87 the match's counts when each extra-time half kicked off (90' and 105'): a live-decided
   * extra-time half starts its pitch from them. Absent in older saves: such a half is played as before.
   */
  etBaseMetrics?: { at90?: LivePeriodMetrics; at105?: LivePeriodMetrics };
  /** True while solo live scoreboard is streaming this match before committing (hides fullscreen 2D modal). */
  streamAutoMode?: boolean;
  /** If user jumps into 2D broadcast mid-stream, start playback from this match minute. */
  resumeFromMinute?: number;
  /** Preserved 90-minute result before precomputed ET so mid-2nd-half takeover can play fresh ET/subs. */
  streamResult90?: MatchResult;
  /** v12.15.0: Pre-match spotlight gambit & metadata locked in at kickoff for this single match */
  preMatchGambit?: import('./game').PreMatchGambitId | null;
  spotlightInfo?: import('./game').BigMatchSpotlightInfo | null;
}

export interface Fixture {
  id: string;
  round: number;
  homeTeamId: string;
  awayTeamId: string;
  /** v12.91 a one-off final on neutral ground: the first club listed gets no home edge */
  neutralVenue?: boolean;
  played: boolean;
  result?: MatchResult;
  /**
   * v12.91 [home, away] goals of a played fixture. The save drops `result` to stay small, and the
   * score keeps streaks and the round-by-round table working after a reload.
   */
  score?: readonly [number, number];
}

export interface StandingRow {
  teamId: string;
  teamName: string;
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  isUser: boolean;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  form: ('W' | 'D' | 'L')[];
}

export interface PlayerTransferRecord {
  fromClubId: string;
  fromClubName: string;
  toClubId: string;
  toClubName: string;
  round: number;
  competition?: 'league' | 'ucl';
  type?: 'transfer' | 'trade';
  counterpartyClub?: string;
  windowLabel?: string;
}

export interface PlayerCompetitionStintStats {
  appearances: number;
  starts: number;
  subAppearances: number;
  minutesPlayed: number;
  goals: number;
  assists: number;
  xgSum: number;
  cleanSheets: number;
  momCount: number;
  ratingSum: number;
  avgRating: number;
}

export interface PlayerClubStintStats {
  teamId: string;
  teamName: string;
  teamShortName: string;
  teamPrimaryColor: string;
  teamSecondaryColor: string;
  isUserTeam: boolean;
  appearances: number;
  starts: number;
  subAppearances: number;
  minutesPlayed: number;
  goals: number;
  assists: number;
  xgSum: number;
  cleanSheets: number;
  momCount: number;
  ratingSum: number;
  avgRating: number;
  positionCounts: Partial<Record<SubPosition, number>>;
  byCompetition?: Partial<Record<MatchCompetitionType, PlayerCompetitionStintStats>>;
}

export interface PlayerSeasonStats {
  playerId: string;
  playerName: string;
  teamId: string;
  teamName: string;
  teamShortName: string;
  teamPrimaryColor: string;
  teamSecondaryColor: string;
  isUserTeam: boolean;
  position: Position;
  mainPositions: SubPosition[];
  ovr: number;
  appearances: number;
  starts: number;
  subAppearances: number;
  minutesPlayed: number;
  goals: number;
  assists: number;
  xgSum: number;
  cleanSheets: number;
  momCount: number;
  ratingSum: number;
  avgRating: number;
  positionCounts: Partial<Record<SubPosition, number>>;
  isLegend: boolean;
  classicEra?: import('./player').ClassicEra;
  transferHistory?: PlayerTransferRecord[];
  /** Per-club stint breakdown keyed by clubId (separates previous club vs user club stats) */
  clubStints?: Record<string, PlayerClubStintStats>;
  /** Competitions in which this player was officially registered for each clubId (controls trophy attribution) */
  registeredCompetitionsByClub?: Record<string, MatchCompetitionType[]>;
}

export interface BestXiEntry {
  slotLabel: SubPosition;
  slotIndex: number;
  stats: PlayerSeasonStats;
}

export interface SeasonAwards {
  topScorers: PlayerSeasonStats[];
  topAssisters: PlayerSeasonStats[];
  topCleanSheets: PlayerSeasonStats[];
  topRatings: PlayerSeasonStats[];
  bestXi: BestXiEntry[]; // 4-3-3 11 players
  poty: PlayerSeasonStats | null;
  bestGoalkeeper?: PlayerSeasonStats | null; // Strictly GK (cleanSheets -> avgRating)
  bestDefender?: PlayerSeasonStats | null; // Strictly DF (highest defender award score)
  /**
   * v12.59.0 every goalkeeper level on the most clean sheets (the Golden Glove is shared). Older saves
   * leave it out: `getSeasonTitleWinners` rebuilds it from the lists.
   */
  goldenGloveWinners?: PlayerSeasonStats[];
}

export interface BallonDorCandidate {
  rank: number; // 1..5
  stats: PlayerSeasonStats;
  ballonScore: number;
  trophies: string[];
  reason: string;
}

export interface GlobalSeasonAwards {
  ballonDorWinner: BallonDorCandidate | null;
  ballonDorTop5: BallonDorCandidate[];
  worldBestXi: BestXiEntry[]; // 4-3-3 global best 11
}

export interface TeamSeasonAnalytics {
  competitionScope?: 'league' | 'cup' | 'ucl' | 'combined';
  finalRank: number;
  rankLabel?: string; // e.g. '1위', '우승', '4강' for cup/UCL/combined displays
  points: number; // Strictly regular league points (0 for knockout-only cup/UCL tabs)
  leaguePoints?: number | null; // Explicit pure regular league points reference
  winRatePct?: number; // 0..100
  played: number;
  won: number;
  drawn: number;
  lost: number;
  homeRecord: { played: number; won: number; drawn: number; lost: number; gf: number; ga: number };
  awayRecord: { played: number; won: number; drawn: number; lost: number; gf: number; ga: number };
  /** v12.91.0: one-off finals (domestic cup, UCL) are neither home nor away */
  neutralRecord?: { played: number; won: number; drawn: number; lost: number; gf: number; ga: number };
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  totalXg: number;
  totalXga: number;
  finishingDiff: number; // goalsFor - totalXg
  preventedDiff: number; // totalXga - goalsAgainst
  avgPossession: number;
  avgShots: number;
  avgShotsOnTarget: number;
  cleanSheets: number;
  maxWinStreak: number;
  maxUnbeatenStreak: number;
  /** v12.91.0: ties settled on penalties. They count as draws in W-D-L, so the screen names them. */
  shootoutWins?: number;
  shootoutLosses?: number;
  biggestWin: {
    round: number;
    /** v12.91.0: '12R' · '16강' · '리그 페이즈 3R' (cup and UCL rounds are not league rounds) */
    roundLabel: string;
    opponentName: string;
    opponentShortName: string;
    userGoals: number;
    oppGoals: number;
    isHome: boolean;
    venue?: 'home' | 'away' | 'neutral';
  } | null;
}

export interface SquadPlayerAnalyticsRow {
  playerId: string;
  playerName: string;
  ovr: number;
  stamina: number;
  isLegend: boolean;
  classicEra?: import('./player').ClassicEra;
  position: Position;
  mainPositions: SubPosition[];
  primaryDeployedPosition: SubPosition;
  appearances: number;
  starts: number;
  subAppearances: number;
  minutesPlayed: number;
  goals: number;
  assists: number;
  goalContributions: number;
  xg: number;
  cleanSheets: number;
  momCount: number;
  avgRating: number;
  /** Optional full-season totals across all clubs when player transferred mid-season */
  seasonTotalAppearances?: number;
  seasonTotalGoals?: number;
  seasonTotalAssists?: number;
}
