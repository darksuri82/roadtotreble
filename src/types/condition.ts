import type { Position, SubPosition } from './player';

export type InjurySeverity = 'minor' | 'moderate' | 'severe';

export type MoraleTier = 'ecstatic' | 'high' | 'normal' | 'low' | 'frozen';

export interface PlayerInjury {
  id: string;
  name: string;
  severity: InjurySeverity;
  matchesRemaining: number;
  initialMatches: number;
  canPlayThrough: boolean;
  playThroughPenalty: number; // -2..-4 for minor injury if forced to play
  recoveryMatchesRemaining: number; // post-return rust matches (2 for moderate, 3 for severe)
  occurredRound?: number;
  occurredCompetition?: 'league' | 'cup' | 'ucl';
}

export interface PlayerConditionState {
  morale: number; // -5..+5
  injury: PlayerInjury | null;
  consecutiveBenchMatches: number;
  consecutiveMatchesPlayed: number;
  recentGoalDrought: number;
  lastMatchRating?: number;
  /** v12.89.0: tired legs from a friendly — `fatigueOvr` applies for this many more team matches */
  fatigueMatches?: number;
  fatigueOvr?: number;
  /** v15.4 sent off: team matches still to sit out (any competition) */
  suspendedMatches?: number;
}

export type PlayerConditionMap = Record<string, PlayerConditionState>;

export interface InjuryAlertItem {
  playerId: string;
  playerName: string;
  nationality: string;
  nationalityCode: string;
  position: Position;
  mainPosition: SubPosition;
  ovr: number;
  isStarter: boolean;
  starterSlotIndex: number | null;
  injury: PlayerInjury;
  wasAggravated?: boolean;
}

export interface InjuryAutoReturnEntry {
  injuredPlayerId: string;
  injuredPlayerName: string;
  originalSlotIndex: number;
  replacementPlayerId: string | null;
}

export interface InjuryReturnNotification {
  id: string;
  playerId: string;
  playerName: string;
  slotLabel?: string;
  /** v12.91 'cover': the player was out and `coverName` started for him (null: nobody could, he played hurt) */
  kind?: 'returned' | 'cover';
  coverName?: string | null;
  /** v15.4 a 'cover' line for a suspended man (not an injured one) */
  suspended?: boolean;
}

export type ManagerEventCategory =
  | 'press_conference'
  | 'locker_room'
  | 'commercial';

export type ManagerEventTargetScope = 'team' | 'position_group' | 'player';

export type PositionGroupId = 'FW' | 'MF' | 'DF_GK';

export type ManagerEventTriggerType =
  | 'any'
  | 'win_streak'
  | 'lose_streak'
  | 'big_win'
  | 'heavy_loss'
  | 'big_match'
  | 'cup_or_ucl'
  | 'fatigue_overload'
  | 'xg_underperform'
  | 'clean_sheet_streak'
  | 'conceded_many'
  | 'player_poor_rating'
  | 'player_mom_or_hattrick'
  | 'player_goal_drought'
  | 'player_bench_unhappy'
  | 'player_injury_cover'
  | 'player_big_game_ace'
  | 'player_returning_injury'
  | 'transfer_rumor'
  | 'title_race'
  | 'unbeaten_run'
  | 'comeback_win'
  | 'commercial_opportunity';

export type CommercialNewsTone = 'positive' | 'mixed' | 'scandal' | 'deficit';

export interface ManagerEventChoiceEffect {
  targetMoraleDelta?: number;
  teamMoraleDelta?: number;
  benchMoraleDelta?: number;
  starterMoraleDelta?: number;
  secondaryGroup?: PositionGroupId;
  secondaryGroupDelta?: number;
  frozenReliefBonus?: number;
  /** v11.4.0: Deferred offseason settlement cash impact (€M, signed; never applied to mid-season transferCashM) */
  deferredCashDeltaM?: number;
  /** v11.4.0: Season matchday/ticket revenue modifier (€M, signed) */
  ticketRevenueDeltaM?: number;
  /** v11.4.0: Optional news headline template triggered in [뉴스 · 여론] */
  newsHeadlineTemplate?: string;
  /** v11.4.0: Editorial tone for commercial news reaction */
  newsTone?: CommercialNewsTone;
  reactionText: string;
}

export type ManagerChoiceRiskTier = 'high' | 'medium' | 'safe';

export interface ManagerEventChoiceDef {
  id: string;
  label: string;
  toneTag: string;
  quote: string;
  riskTier?: ManagerChoiceRiskTier;
  riskLabel?: string;
  /** v11.4.0: Concise commercial financial/risk preview tag shown on choice card */
  previewCashTag?: string;
  successChance?: number; // 0..1, omitted => deterministic success
  successEffect: ManagerEventChoiceEffect;
  failEffect?: ManagerEventChoiceEffect;
}

/** Another wording of the same event for a moment the default text does not fit. Only what differs is written. */
export interface ManagerEventTextVariant {
  id: string;
  title?: string;
  prompt?: string;
  choices?: Record<string, { label?: string; quote?: string; reactionText?: string; failReactionText?: string }>;
}

export interface ManagerEventTemplate {
  id: string;
  category: ManagerEventCategory;
  targetScope: ManagerEventTargetScope;
  positionGroup?: PositionGroupId;
  trigger: ManagerEventTriggerType;
  /** Player-scoped templates written about a young player: only a target this age or younger fits. */
  targetMaxAge?: number;
  /** Player-scoped templates that take a role for granted: only a target in one of these positions fits. */
  targetPositions?: readonly Position[];
  /** Other wordings; `resolveManagerEventVariantId` in managerEventGuards decides which one fits. */
  variants?: readonly ManagerEventTextVariant[];
  /** v11.4.0: Explicit pixel scene override (used by commercial/sponsor scenarios) */
  sceneIdOverride?: ManagerEventSceneId;
  title: string;
  speakerLabel: string;
  prompt: string;
  choices: [ManagerEventChoiceDef, ManagerEventChoiceDef, ManagerEventChoiceDef];
}

export type ManagerEventSceneId =
  | 'press_official'
  | 'press_ucl_night'
  | 'press_mixed_zone'
  | 'tv_broadcast_studio'
  | 'press_rainy_pitch'
  | 'club_boardroom'
  | 'locker_home'
  | 'stadium_tunnel'
  | 'manager_office'
  | 'training_pitch'
  | 'celebration_locker'
  | 'team_bus_away'
  | 'video_analysis_room'
  | 'medical_rehab_room'
  // v11.8.4 (1-B-2): 8 new high-density (360x144) Press / Locker / Club scenes (30 total)
  | 'press_hostile_away'
  | 'press_night_flash'
  | 'locker_prematch_tactics'
  | 'locker_defeat_silence'
  | 'training_rainy_ground'
  | 'team_charter_lounge'
  | 'club_trophy_corridor'
  | 'fan_open_training'
  // v11.4.0: 8 high-density (360x144) Club Commercial / Sponsor / Investment scenes
  | 'commercial_boardroom'
  | 'commercial_sponsor_wall'
  | 'commercial_stadium_vip'
  | 'commercial_megastore'
  | 'commercial_ott_studio'
  | 'commercial_finance_desk'
  | 'commercial_concert_pitch'
  | 'commercial_tour_stage';

export interface ManagerEventPlayerMatchStat {
  playerId: string;
  playerName: string;
  position: Position;
  subPosition: SubPosition;
  ovr: number;
  rating: number;
  goals: number;
  assists: number;
  xg: number;
  minutesPlayed: number;
  isMom: boolean;
  dribbleBeats: number;
  savesCount: number;
  keyMoments: string[];
}

export interface ManagerEventMatchContext {
  competitionLabel: string; // e.g. "리그 14R", "FA컵 8강", "UCL 4R"
  userTeamName: string;
  opponentName: string;
  userGoals: number;
  oppGoals: number;
  outcome: 'W' | 'D' | 'L';
  note?: string; // e.g. "PK 5-4", "연장"
  userXg: number;
  oppXg: number;
  userPossession: number;
  userShots: number;
  userShotsOnTarget: number;
  momPlayerName?: string;
  momRating?: number;
  playerStats?: ManagerEventPlayerMatchStat | null;
}

export interface ActiveManagerEvent {
  templateId: string;
  category: ManagerEventCategory;
  sceneId?: ManagerEventSceneId;
  targetScope: ManagerEventTargetScope;
  positionGroup?: PositionGroupId;
  targetPlayerId?: string;
  targetPlayerName?: string;
  targetPlayerNationality?: string;
  targetPlayerNationalityCode?: string;
  targetPlayerOvr?: number;
  targetPlayerPosition?: Position;
  targetPlayerMainPosition?: SubPosition;
  /** with the id and position it decides how the player looks in the scene */
  targetPlayerAge?: number;
  targetPlayerMorale?: number;
  targetPlayerInjured?: boolean;
  title: string;
  speakerLabel: string;
  contextBadge: string;
  prompt: string;
  choices: ManagerEventChoiceDef[];
  matchContext?: ManagerEventMatchContext | null;
  /** the match a scene looks ahead to, for scenes that take place before it ("UCL 16강 2차전 첼시전") */
  nextMatchLabel?: string;
  /** players low enough for the relief some answers bring (missing in older saves: not counted) */
  slumpedPlayers?: number;
  /** v13.1.0 the rival manager who stands next to ours in the scene */
  rivalBench?: { manager: string; primary: string; secondary: string; away?: true; neutral?: true };
}

export interface ManagerEventOutcomeItem {
  label: string;
  delta: number;
  note: string;
  /** why it moved less than the card said: someone was already at the bottom, or too high for this answer */
  limit?: string;
}

export interface ManagerEventResolution {
  eventTitle: string;
  category: ManagerEventCategory;
  sceneId?: ManagerEventSceneId;
  /** result of the match the scene followed: the manager keeps the same face after the answer */
  matchOutcome?: ManagerEventMatchContext['outcome'];
  chosenLabel: string;
  chosenQuote: string;
  wasRisky: boolean;
  riskSucceeded: boolean;
  reactionText: string;
  outcomes: ManagerEventOutcomeItem[];
  /** v11.4.0: Deferred offseason cash impact (€M, signed) */
  deferredCashDeltaM?: number;
  /** v11.4.0: Matchday/ticket revenue impact (€M, signed) */
  ticketRevenueDeltaM?: number;
  /** v11.4.0: News cue metadata for [뉴스 · 여론] */
  commercialNewsHeadline?: string;
  commercialNewsTone?: CommercialNewsTone;
  /** v12.88 who the event was about, so the result banner shows the same target as the question */
  target?: Pick<
    ActiveManagerEvent,
    | 'targetScope'
    | 'nextMatchLabel'
    | 'rivalBench'
    | 'positionGroup'
    | 'targetPlayerId'
    | 'targetPlayerAge'
    | 'targetPlayerName'
    | 'targetPlayerNationality'
    | 'targetPlayerNationalityCode'
    | 'targetPlayerOvr'
    | 'targetPlayerPosition'
    | 'targetPlayerMainPosition'
  > & {
    /** v12.91 the picture stays the same after the answer (missing in older saves) */
    templateId?: string;
  };
}

export interface ManagerEventsState {
  usedEventIds: string[];
  matchesSinceLastEvent: number;
  activeEvent: ActiveManagerEvent | null;
  lastResolution: ManagerEventResolution | null;
  teamMorale: number; // -5..+5
  recentWinStreak: number;
  recentLossStreak: number;
  recentCleanSheetStreak: number;
  recentUnbeatenStreak: number;
  /** v12.91 face-to-face scenes shown this season */
  popupsThisSeason?: number;
  /** v12.91 events met in earlier seasons (or other story scenarios): unseen ones come first */
  seenBeforeIds?: string[];
}
