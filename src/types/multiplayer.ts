import type {
  DraftState,
  FormationId,
  ManagerAvatarConfig,
  ManagerTraitId,
  UserClubProfile,
} from './game';
import type {
  LeagueId,
  LiveHalftimeState,
  LiveTouchlineDirectives,
  LiveTouchlineSegment,
  MatchResult,
  TacticId,
} from './league';
import type { Player } from './player';
import type { PlayerTacticsConfig, TeamStyleTweaks } from './tactics';

export type MpRoomMode = '1v1' | '1v1_blind' | '1v1_blind_draft';

/** v15.4: the longest a break of a match waits, counted from the first manager's lock. */
export const MP_BREAK_WAIT_MAX_MS = 180_000;

/** Time left at a break that began to wait at `sinceMs` (0 once it is over, null when unknown). */
export function getMpBreakWaitRemainingMs(sinceMs: number | null | undefined, nowMs: number): number | null {
  if (sinceMs === null || sinceMs === undefined || !Number.isFinite(sinceMs)) return null;
  return Math.max(0, Math.min(MP_BREAK_WAIT_MAX_MS, MP_BREAK_WAIT_MAX_MS - (nowMs - sinceMs)));
}

export type MpRoomStatus =
  | 'lobby'
  | 'drafting'
  | 'tactics'
  | 'pre_match'
  | 'live_match'
  | 'live'
  | 'playing'
  | 'match'
  | 'in_match'
  | 'in_progress'
  | 'first_half'
  | 'simulating'
  | 'finished'
  | 'completed'
  | 'ended';

export function isMpTacticsStatus(status: string | undefined | null): boolean {
  return status === 'tactics' || status === 'pre_match';
}

export function isMpLiveMatchStatus(status: string | undefined | null): boolean {
  return (
    status === 'live_match' ||
    status === 'live' ||
    status === 'playing' ||
    status === 'match' ||
    status === 'in_match' ||
    status === 'in_progress' ||
    status === 'first_half' ||
    status === 'simulating'
  );
}

export function isMpFinishedStatus(status: string | undefined | null): boolean {
  return status === 'finished' || status === 'completed' || status === 'ended';
}

export interface MpRoomSettings {
  draftLeaguePool: LeagueId[];
  knockoutRules: boolean;
  /** Incremented whenever a new draft rematch starts so clients reset local draft caches */
  draftGeneration?: number;
  /** Incremented on every match start / same-team rematch */
  matchNumber?: number;
}

/**
 * Complete private squad payload uploaded ONLY after draft finishes.
 * During status === 'drafting', this remains null in DB so opponent cannot inspect picks.
 */
export interface MpLineupPayload {
  managerTraitId: ManagerTraitId;
  formation: FormationId;
  defaultTactic: TacticId;
  starters: Player[];
  bench: Player[];
  /** v12.77 individual roles · focal point · set-piece takers · sub policy (missing in older rows = none) */
  playerTactics?: PlayerTacticsConfig | null;
  /** v12.77 team style (세부 전술) offsets (missing = the tactic's preset) */
  teamStyle?: TeamStyleTweaks | null;
  submittedAt: string;
}

export type MpTacticBarrierPhase =
  | 'pre_match'
  | 'halftime'
  | 'extra_time_break'
  | 'extra_time_ht'
  /** v12.77 an order sent while a half is being played (applied a few minutes ahead, both screens agree) */
  | 'live_order'
  /** v12.77 the manager has opened the match report (the host waits for it before a rematch) */
  | 'result_ack';

/** v12.77 what a manager asked for mid-half in a synced PvP match. */
export interface MpLiveOrderRequest {
  half: 1 | 2;
  /** The match minute on the sender's screen when the order was sent */
  requestedMinute: number;
}

/** v12.77 an applied mid-half order, kept so both screens can show what changed and when. */
export interface MpLiveOrderLogItem {
  key: string;
  side: 'host' | 'guest';
  minute: number;
  label: string;
}

export interface MpTacticSubmission {
  phase: MpTacticBarrierPhase;
  /** Nonce ties submission to the specific match/barrier instance */
  barrierKey: string;
  formation: FormationId;
  tactic: TacticId;
  starters: Player[];
  bench: Player[];
  subPlayerIds: string[];
  extraTimeSubIds?: string[];
  /** Synced touchline directives submitted at pre-match/reveal/halftime/ET barriers (stored in JSONB) */
  touchlineDirectives?: LiveTouchlineDirectives;
  /** v12.77 individual roles etc. for this barrier (missing = keep the previous ones) */
  playerTactics?: PlayerTacticsConfig | null;
  /** v12.77 team style (세부 전술) offsets for this barrier (missing = keep the previous ones) */
  teamStyle?: TeamStyleTweaks | null;
  /** v12.77 present only on `phase: 'live_order'` */
  liveOrder?: MpLiveOrderRequest;
  submittedAt: string;
}

export type MpMatchPhase =
  | 'first_half'
  | 'halftime'
  | 'second_half'
  | 'extra_time_break'
  | 'extra_time'
  | 'extra_time_ht'
  | 'extra_time_2'
  | 'penalties'
  | 'finished';

/**
 * Authoritative match state calculated by Host and synced to both clients via mp_rooms.match_state.
 * Host is always homeTeamId ('mp-host'), Guest is always awayTeamId ('mp-guest').
 */
export interface MpMatchState {
  matchId: string;
  matchNumber: number;
  phase: MpMatchPhase;
  /** Host (home) & Guest (away) latest snapshot for scoreboard & broadcast */
  hostTeamId: string;
  guestTeamId: string;
  hostFormation: FormationId;
  guestFormation: FormationId;
  hostTactic: TacticId;
  guestTactic: TacticId;
  hostManagerTraitId: ManagerTraitId;
  guestManagerTraitId: ManagerTraitId;
  hostStarters: Player[];
  hostBench: Player[];
  guestStarters: Player[];
  guestBench: Player[];
  hostFirstHalfStarters: Player[];
  guestFirstHalfStarters: Player[];
  hostHalftimeSubIds: string[];
  guestHalftimeSubIds: string[];
  hostEtSubIds: string[];
  guestEtSubIds: string[];
  /** Symmetric touchline orders & timelines for both managers (host & guest) */
  hostTouchlineDirectives?: LiveTouchlineDirectives;
  guestTouchlineDirectives?: LiveTouchlineDirectives;
  hostTouchlineTimeline?: LiveTouchlineSegment[];
  guestTouchlineTimeline?: LiveTouchlineSegment[];
  /** v12.77 each manager's individual roles in play (missing = none, as before) */
  hostPlayerTactics?: PlayerTacticsConfig | null;
  guestPlayerTactics?: PlayerTacticsConfig | null;
  /** v12.77 each manager's team style (세부 전술) in play (missing = the tactic's preset) */
  hostTeamStyle?: TeamStyleTweaks | null;
  guestTeamStyle?: TeamStyleTweaks | null;
  /** v12.77 whether each side changed anything at half-time (a mid second-half order re-plays it the same) */
  hostHalftimeAdjusted?: boolean;
  guestHalftimeAdjusted?: boolean;
  /** v12.77 mid-half orders already handled (keys; a too-late one is consumed without a log line) */
  appliedLiveOrderKeys?: string[];
  liveOrderLog?: MpLiveOrderLogItem[];
  /** v12.77 the newest order seq handled per side (an older one is never played, whatever the key window kept) */
  liveOrderLastSeq?: { host?: number; guest?: number };
  /** Shared 1st-half / live broadcast timeline generated by Host */
  liveHalftime: LiveHalftimeState;
  /** Final match result once 2nd half (or ET/PK) completes */
  finalResult?: MatchResult | null;
  /** Synced rematch series tally */
  seriesWins?: {
    host: number;
    guest: number;
    draws: number;
  };
  updatedAt: string;
}

export interface MpRoomRow {
  id: string;
  code: string;
  mode: MpRoomMode;
  status: MpRoomStatus;
  host_player_id: string;
  settings: MpRoomSettings;
  match_state: MpMatchState | null;
  created_at: string;
  updated_at: string;
}

export interface MpRoomPlayerRow {
  id: string;
  room_id: string;
  player_id: string;
  seat: number;
  nickname: string;
  avatar_json: ManagerAvatarConfig;
  club_profile: UserClubProfile;
  is_ready: boolean;
  draft_progress: number;
  draft_completed: boolean;
  lineup_payload: MpLineupPayload | null;
  tactic_submission: MpTacticSubmission | null;
  updated_at: string;
}

export interface MpRoomSnapshot {
  room: MpRoomRow;
  players: MpRoomPlayerRow[];
}

export interface LocalBlindDraftCache {
  roomCode: string;
  playerId: string;
  draftGeneration: number;
  stage: 'manager' | 'draft';
  managerTraitId: ManagerTraitId | null;
  rerollsRemaining: number;
  hasSpunManager: boolean;
  formation: FormationId;
  defaultTactic: TacticId;
  starters: (Player | null)[];
  bench: (Player | null)[];
  draft?: DraftState;
  completed: boolean;
}
