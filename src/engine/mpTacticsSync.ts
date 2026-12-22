import type {
  Club,
  LiveFocusId,
  LiveTouchlineDirectives,
  MatchResult,
  TacticId,
} from '../types/league';
import type { MpLiveOrderLogItem, MpMatchState, MpTacticSubmission } from '../types/multiplayer';
import type { Player } from '../types/player';
import type {
  FocalPointMode,
  PlayerRoleId,
  PlayerTacticsConfig,
  SubstitutionPolicy,
  TeamStyleTweaks,
} from '../types/tactics';
import {
  createDefaultPlayerTacticsConfig,
  isPlayerTacticsCustomized,
  MAX_INDIVIDUAL_ROLES,
  MAX_PROTECTED_PLAYERS,
  sanitizePlayerTactics,
} from '../types/tactics';
import type { UserMatchContext } from './matchEngine';
import { resimulateRemainingFirstHalf, resimulateRemainingSecondHalf } from './matchEngine';
import { appendTouchlineSegment, sanitizeTouchlineDirectives } from './staminaEngine';
import { isNeutralTeamStyle, sanitizeTeamStyleTweaks } from './teamStyleEngine';

/**
 * v12.77 the multiplayer side of the single-player tactics: individual roles, team style and mid-half
 * touchline orders, shared by the 1v1 arena and multi-league friend matches.
 */

// ─────────────────────────────────────────────────────────────────────────────────────────────
// 1. Player tactics & team style that travel over the network
// ─────────────────────────────────────────────────────────────────────────────────────────────

/**
 * A row's player tactics, cleaned against the squad it rides with. Network JSON is untrusted, so
 * anything broken reads as none. Returns null when nothing is set, so an untouched squad plays exactly
 * as it always did (and old rows without the field keep their results).
 */
export function sanitizeMpPlayerTactics(
  raw: unknown,
  starters: readonly (Player | null)[],
  bench: readonly (Player | null)[],
  options?: { includeBench?: boolean },
): PlayerTacticsConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const cfg = sanitizePlayerTactics(raw as PlayerTacticsConfig, starters, bench, options);
  return isPlayerTacticsCustomized(cfg) ? cfg : null;
}

/** A row's team style offsets, or null for the tactic's own preset. */
export function sanitizeMpTeamStyle(raw: unknown): TeamStyleTweaks | null {
  const tweaks = sanitizeTeamStyleTweaks(raw);
  return isNeutralTeamStyle(tweaks) ? null : tweaks;
}

/** The edits the player tactics panel can make (the single-player reducer rules, without GameContext). */
export type PlayerTacticsEdit =
  | { kind: 'role'; playerId: string; roleId: PlayerRoleId | null }
  | { kind: 'focal'; focalPoint: { playerId: string; mode: FocalPointMode } | null }
  | { kind: 'set_piece'; setPiece: 'penalty' | 'directFk' | 'cornerFk'; playerId: string | null }
  | { kind: 'sub_policy'; patch: Partial<SubstitutionPolicy> }
  | { kind: 'reset' };

/**
 * Applies one edit to a local player tactics config, with the same caps as single player (3 roles,
 * 2 protected players) and the same clean-up against the current XI and bench.
 */
export function applyPlayerTacticsEdit(
  current: PlayerTacticsConfig | null | undefined,
  edit: PlayerTacticsEdit,
  starters: readonly (Player | null)[],
  bench: readonly (Player | null)[],
  options?: { includeBench?: boolean },
): PlayerTacticsConfig {
  const base = current ?? createDefaultPlayerTacticsConfig();
  let next: PlayerTacticsConfig = base;
  if (edit.kind === 'reset') {
    return createDefaultPlayerTacticsConfig();
  }
  if (edit.kind === 'role') {
    const filtered = base.individualRoles.filter((r) => r.playerId !== edit.playerId);
    if (edit.roleId !== null && filtered.length >= MAX_INDIVIDUAL_ROLES) return base;
    next = {
      ...base,
      individualRoles:
        edit.roleId === null ? filtered : [...filtered, { playerId: edit.playerId, roleId: edit.roleId }],
    };
  } else if (edit.kind === 'focal') {
    next = { ...base, focalPoint: edit.focalPoint };
  } else if (edit.kind === 'set_piece') {
    const takers = { ...base.setPieceTakers };
    if (edit.setPiece === 'penalty') takers.penaltyPlayerId = edit.playerId;
    else if (edit.setPiece === 'directFk') takers.directFkPlayerId = edit.playerId;
    else takers.cornerFkPlayerId = edit.playerId;
    next = { ...base, setPieceTakers: takers };
  } else if (edit.kind === 'sub_policy') {
    const merged: SubstitutionPolicy = {
      ...base.substitutionPolicy,
      ...edit.patch,
      ...(edit.patch.protectedPlayerIds
        ? {
            protectedPlayerIds: Array.from(new Set(edit.patch.protectedPlayerIds)).slice(
              0,
              MAX_PROTECTED_PLAYERS,
            ),
          }
        : {}),
    };
    next = { ...base, substitutionPolicy: merged };
  }
  return sanitizePlayerTactics(next, starters, bench, options);
}

/** Stable comparison key (role order does not matter). */
export function playerTacticsSignature(cfg: PlayerTacticsConfig | null | undefined): string {
  if (!cfg || !isPlayerTacticsCustomized(cfg)) return '';
  const roles = [...cfg.individualRoles]
    .map((r) => `${r.playerId}:${r.roleId}`)
    .sort()
    .join(',');
  const fp = cfg.focalPoint ? `${cfg.focalPoint.playerId}:${cfg.focalPoint.mode}` : '';
  const sp = cfg.setPieceTakers;
  const sub = cfg.substitutionPolicy;
  return [
    roles,
    fp,
    sp.penaltyPlayerId ?? '',
    sp.directFkPlayerId ?? '',
    sp.cornerFkPlayerId ?? '',
    sub.frequency,
    sub.priority,
    [...sub.protectedPlayerIds].sort().join(','),
  ].join('|');
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// 2. Mid-half touchline orders in a synced PvP match
// ─────────────────────────────────────────────────────────────────────────────────────────────

/**
 * An order takes effect this many match minutes after the sender's screen (about 2.4 s at the synced
 * 2x speed: two realtime hops and the host's re-simulation), so the other manager's screen has the new
 * match plan before it reaches that minute.
 */
export const MP_LIVE_ORDER_LEAD_MINUTES = 4;
/** The last minute an order can still be played in its half (later ones wait for the locker room). */
export const MP_LIVE_ORDER_LAST_MINUTE: Record<1 | 2, number> = { 1: 42, 2: 87 };
const MP_LIVE_ORDER_FIRST_MINUTE: Record<1 | 2, number> = { 1: 1, 2: 46 };
/** Guard against a flood: the most orders one manager can have played in a single match. */
export const MP_LIVE_ORDER_MAX_PER_SIDE = 12;

/** Key of one mid-half order (unique per sender, counter starts at 1). */
export function mpLiveOrderKey(matchId: string, side: 'host' | 'guest', seq: number): string {
  return `live:${matchId}:${side}:${seq}`;
}

/** The seq for a side's next order: the clock, kept above every order of that side already handled. */
export function nextMpLiveOrderSeq(match: MpMatchState, side: 'host' | 'guest', nowMs: number): number {
  return Math.max(Math.floor(nowMs), (match.liveOrderLastSeq?.[side] ?? 0) + 1);
}

function parseMpLiveOrderKey(
  matchId: string,
  key: string,
): { side: 'host' | 'guest'; seq: number } | null {
  const prefix = `live:${matchId}:`;
  if (!key.startsWith(prefix)) return null;
  const [side, seqText] = key.slice(prefix.length).split(':');
  const seq = Number(seqText);
  if ((side !== 'host' && side !== 'guest') || !Number.isFinite(seq)) return null;
  return { side, seq };
}

/** Whether an order was already played or consumed (by key, or as older than its side's newest handled one). */
export function isMpLiveOrderHandled(match: MpMatchState, key: string): boolean {
  if ((match.appliedLiveOrderKeys ?? []).includes(key)) return true;
  const parsed = parseMpLiveOrderKey(match.matchId, key);
  if (!parsed) return false;
  const last = match.liveOrderLastSeq?.[parsed.side];
  return typeof last === 'number' && parsed.seq <= last;
}

function withHandledLiveOrder(
  match: MpMatchState,
  key: string,
): Pick<MpMatchState, 'appliedLiveOrderKeys' | 'liveOrderLastSeq'> {
  const parsed = parseMpLiveOrderKey(match.matchId, key);
  const lastSeq: NonNullable<MpMatchState['liveOrderLastSeq']> = { ...match.liveOrderLastSeq };
  if (parsed) lastSeq[parsed.side] = Math.max(lastSeq[parsed.side] ?? 0, parsed.seq);
  return {
    appliedLiveOrderKeys: [...(match.appliedLiveOrderKeys ?? []), key].slice(-40),
    liveOrderLastSeq: lastSeq,
  };
}

/**
 * v12.91 the break a returning (reloaded) screen opens on: once either manager has handed in the plan for the
 * break after this part, the part itself is over and must not be played from its start again.
 */
export function resolveMpReentryBreak(
  matchId: string,
  phase: MpMatchState['phase'],
  barrierKeys: readonly (string | null | undefined)[],
): 'halftime' | 'extra_time_break' | 'extra_time_ht' | null {
  const nextBreak =
    phase === 'first_half'
      ? 'halftime'
      : phase === 'second_half'
        ? 'extra_time_break'
        : phase === 'extra_time'
          ? 'extra_time_ht'
          : null;
  return nextBreak && barrierKeys.includes(`${nextBreak}:${matchId}`) ? nextBreak : null;
}

/** The half a match phase is playing, or null when no half is being played. */
export function mpLiveHalfOf(phase: MpMatchState['phase'] | string | null | undefined): 1 | 2 | null {
  if (phase === 'first_half') return 1;
  if (phase === 'second_half') return 2;
  return null;
}

/**
 * The minute an order sent at `requestedMinute` is played from (the latest of what both screens have
 * seen, plus the lead), or null when it is too late for this half.
 */
export function resolveMpLiveOrderMinute(params: {
  half: 1 | 2;
  requestedMinute: number;
  observedMinute?: number | null;
}): number | null {
  const req = Number.isFinite(params.requestedMinute) ? params.requestedMinute : 0;
  const seen = Number.isFinite(params.observedMinute ?? NaN) ? (params.observedMinute as number) : 0;
  const from = Math.max(MP_LIVE_ORDER_FIRST_MINUTE[params.half], Math.floor(Math.max(req, seen)));
  const at = from + MP_LIVE_ORDER_LEAD_MINUTES;
  return at > MP_LIVE_ORDER_LAST_MINUTE[params.half] ? null : at;
}

const TEMPO_LABEL: Record<LiveTouchlineDirectives['tempo'], string> = {
  park: '잠그기',
  balanced: '균형',
  all_out: '총공세',
};
const FOCUS_LABEL: Record<LiveFocusId, string> = {
  hold: '점유',
  flank_top: '측면',
  flank_bottom: '측면',
  behind: '뒷공간',
  press: '전방 압박',
};

/** One short line for what changed between two orders (empty when nothing visible changed). */
export function describeTouchlineChange(
  prev: LiveTouchlineDirectives | null | undefined,
  next: LiveTouchlineDirectives,
  rolesChanged = false,
): string {
  const parts: string[] = [];
  if ((prev?.tempo ?? 'balanced') !== next.tempo) parts.push(TEMPO_LABEL[next.tempo]);
  const prevFocus = prev?.focus ?? null;
  const nextFocus = next.focus ?? null;
  if (prevFocus !== nextFocus) parts.push(nextFocus ? `${FOCUS_LABEL[nextFocus]} 지시` : '지시 해제');
  const prevMark = prev?.manMark?.targetPlayerId ?? null;
  const nextMark = next.manMark?.targetPlayerId ?? null;
  if (prevMark !== nextMark) {
    parts.push(next.manMark ? `${next.manMark.targetPlayerName} 마크` : '마크 해제');
  }
  if (rolesChanged) parts.push('역할 변경');
  return parts.join(' · ');
}

/** The tactic a side is playing at a minute, read off its timeline (the match tactic as a fallback). */
function tacticOnTimeline(
  timeline: readonly { fromMinute: number; tactic?: TacticId }[] | undefined,
  minute: number,
  fallback: TacticId,
): TacticId {
  let t = fallback;
  for (const seg of timeline ?? []) {
    if (seg.fromMinute <= minute && seg.tactic) t = seg.tactic;
  }
  return t;
}

export interface MpLiveOrderSideState {
  directives: LiveTouchlineDirectives;
  playerTactics: PlayerTacticsConfig | null;
}

/**
 * The host plays one manager's mid-half order: the rest of the current half is simulated again from
 * `atMinute` with both managers' live contexts (the other side keeps exactly what it had). Everything
 * up to `atMinute` stays as both screens already showed it.
 *
 * `buildCtx` builds a side's match context the same way the barrier that started this half did, with
 * the given directives / timeline / player tactics on top.
 */
export function playMpLiveOrder(params: {
  match: MpMatchState;
  side: 'host' | 'guest';
  orderKey: string;
  atMinute: number;
  directives: LiveTouchlineDirectives;
  playerTactics?: PlayerTacticsConfig | null;
  homeClub: Club;
  awayClub: Club;
  buildCtx: (
    side: 'host' | 'guest',
    extra: {
      touchlineDirectives: LiveTouchlineDirectives;
      touchlineTimeline: NonNullable<MpMatchState['hostTouchlineTimeline']>;
      playerTactics: PlayerTacticsConfig | null;
    },
  ) => UserMatchContext;
  rng: () => number;
}): MpMatchState | null {
  const { match, side, orderKey, atMinute, homeClub, awayClub, buildCtx, rng } = params;
  const half = mpLiveHalfOf(match.phase);
  if (!half) return null;
  if (isMpLiveOrderHandled(match, orderKey)) return null;
  const sideCount = (match.liveOrderLog ?? []).filter((l) => l.side === side).length;
  if (sideCount >= MP_LIVE_ORDER_MAX_PER_SIDE) return null;
  if (half === 2 && !match.liveHalftime.fullMatchResult) return null;

  const isHost = side === 'host';
  const myStarters = isHost ? match.hostStarters : match.guestStarters;
  const myBench = isHost ? match.hostBench : match.guestBench;
  const oppStarters = isHost ? match.guestStarters : match.hostStarters;
  const prevDirectives = isHost ? match.hostTouchlineDirectives : match.guestTouchlineDirectives;
  const prevTactics = (isHost ? match.hostPlayerTactics : match.guestPlayerTactics) ?? null;

  const safeDirectives = sanitizeTouchlineDirectives(params.directives, myStarters, oppStarters);
  const nextTactics =
    params.playerTactics === undefined
      ? prevTactics
      : sanitizeMpPlayerTactics(params.playerTactics, myStarters, myBench);
  const rolesChanged = playerTacticsSignature(nextTactics) !== playerTacticsSignature(prevTactics);
  const label = describeTouchlineChange(prevDirectives, safeDirectives, rolesChanged);
  if (!label) {
    // Nothing that plays differently: remember the key so it is never played twice
    return markMpLiveOrderConsumed(match, orderKey);
  }

  const myTimelineBefore = isHost ? match.hostTouchlineTimeline : match.guestTouchlineTimeline;
  const myTactic = isHost ? match.hostTactic : match.guestTactic;
  const nextTimeline = appendTouchlineSegment(
    myTimelineBefore,
    atMinute,
    safeDirectives,
    tacticOnTimeline(myTimelineBefore, atMinute, myTactic),
    myTactic,
  );

  const hostExtra = {
    touchlineDirectives: isHost ? safeDirectives : (match.hostTouchlineDirectives ?? { tempo: 'balanced' as const, manMark: null }),
    touchlineTimeline: isHost ? nextTimeline : (match.hostTouchlineTimeline ?? []),
    playerTactics: isHost ? nextTactics : (match.hostPlayerTactics ?? null),
  };
  const guestExtra = {
    touchlineDirectives: !isHost ? safeDirectives : (match.guestTouchlineDirectives ?? { tempo: 'balanced' as const, manMark: null }),
    touchlineTimeline: !isHost ? nextTimeline : (match.guestTouchlineTimeline ?? []),
    playerTactics: !isHost ? nextTactics : (match.guestPlayerTactics ?? null),
  };
  // In the 2nd half the sender's own change counts as an adjustment, as a live change does in single play;
  // the other side keeps the half-time state its barrier gave it.
  const markSender = (ctx: UserMatchContext, isSender: boolean): UserMatchContext =>
    half === 2 && isSender ? { ...ctx, halftimeAdjusted: true } : ctx;
  const hostCtx = markSender(buildCtx('host', hostExtra), isHost);
  const guestCtx = markSender(buildCtx('guest', guestExtra), !isHost);

  let liveHalftime = match.liveHalftime;
  let finalResult: MatchResult | null | undefined = match.finalResult;
  if (half === 1) {
    const resim = resimulateRemainingFirstHalf({
      halftime: { ...match.liveHalftime, isUserHome: true },
      fromMinute: atMinute,
      homeClub,
      awayClub,
      homeRoster: hostCtx.starters,
      awayRoster: guestCtx.starters,
      userContext: hostCtx,
      opponentUserContext: guestCtx,
      rng,
    });
    liveHalftime = {
      ...match.liveHalftime,
      homeGoals: resim.homeGoals,
      awayGoals: resim.awayGoals,
      homeXg: resim.homeXg,
      awayXg: resim.awayXg,
      homePossession: resim.homePossession,
      homeShots: resim.homeShots,
      awayShots: resim.awayShots,
      homeShotsOnTarget: resim.homeShotsOnTarget,
      awayShotsOnTarget: resim.awayShotsOnTarget,
      firstHalfEvents: resim.firstHalfEvents,
    };
  } else {
    const current = match.liveHalftime.fullMatchResult as MatchResult;
    const resim = resimulateRemainingSecondHalf({
      halftime: { ...match.liveHalftime, isUserHome: true },
      currentResult: current,
      fromMinute: atMinute,
      newSubs: [],
      allSubsSoFar: [],
      homeClub,
      awayClub,
      homeRoster: hostCtx.starters,
      awayRoster: guestCtx.starters,
      userContext: hostCtx,
      opponentUserContext: guestCtx,
      rng,
    });
    const labeled: MatchResult = {
      ...resim,
      competition: current.competition,
      competitionLabel: current.competitionLabel,
    };
    liveHalftime = { ...match.liveHalftime, fullMatchResult: labeled };
    finalResult = labeled;
  }

  const logItem: MpLiveOrderLogItem = { key: orderKey, side, minute: atMinute, label };
  return {
    ...match,
    liveHalftime,
    finalResult,
    ...(isHost
      ? {
          hostTouchlineDirectives: safeDirectives,
          hostTouchlineTimeline: nextTimeline,
          hostPlayerTactics: nextTactics,
        }
      : {
          guestTouchlineDirectives: safeDirectives,
          guestTouchlineTimeline: nextTimeline,
          guestPlayerTactics: nextTactics,
        }),
    ...withHandledLiveOrder(match, orderKey),
    liveOrderLog: [...(match.liveOrderLog ?? []), logItem].slice(-24),
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Marks an order as handled without playing it (too late for this half, over the cap, or nothing that
 * plays differently). The sender's screen reads a consumed key with no log line as "applied at the next
 * break" — its directives still ride on the next locker-room barrier.
 */
export function markMpLiveOrderConsumed(match: MpMatchState, orderKey: string): MpMatchState {
  if (isMpLiveOrderHandled(match, orderKey)) return match;
  return {
    ...match,
    ...withHandledLiveOrder(match, orderKey),
    updatedAt: new Date().toISOString(),
  };
}

/** What the sender's chip shows for one of its orders, read off the published match. */
export function readMpLiveOrderOutcome(
  match: MpMatchState | null | undefined,
  orderKey: string,
): 'pending' | 'played' | 'deferred' {
  if (!match || !isMpLiveOrderHandled(match, orderKey)) return 'pending';
  return (match.liveOrderLog ?? []).some((l) => l.key === orderKey) ? 'played' : 'deferred';
}

/** A pending mid-half order on a row's submission for this match, or null. */
export function readPendingMpLiveOrder(
  sub: MpTacticSubmission | null | undefined,
  match: MpMatchState,
): { key: string; half: 1 | 2; requestedMinute: number; sub: MpTacticSubmission } | null {
  if (!sub || sub.phase !== 'live_order' || !sub.liveOrder) return null;
  if (!sub.barrierKey.startsWith(`live:${match.matchId}:`)) return null;
  if (isMpLiveOrderHandled(match, sub.barrierKey)) return null;
  const half = mpLiveHalfOf(match.phase);
  if (!half || sub.liveOrder.half !== half) return null;
  return {
    key: sub.barrierKey,
    half,
    requestedMinute: Number(sub.liveOrder.requestedMinute) || 0,
    sub,
  };
}
