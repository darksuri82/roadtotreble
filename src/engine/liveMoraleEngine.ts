/**
 * v12.78 live morale and the touchline encouragement.
 *
 * - Morale is read from the match's own events only (goals, assists, key saves, conceded goals, big
 *   chances missed, bookings, own goals), so the same events always give the same morale: pure, no RNG,
 *   no clock. A setback wears off minute by minute (faster under a manager who motivates well), a lift
 *   lasts longer.
 * - An encouragement is a touchline call with a limit and a cooldown. Its order (lift / demand / calm)
 *   moves the side for `ENCOURAGE_EFFECT_MINUTES`; demanding more costs legs and a little shape.
 * - What reaches the match: the remaining-time result engine reads the side's average morale and the
 *   active order as small attack / midfield / defence shifts; the 2D match plays the active order
 *   (press trigger, tempo, composure, stamina) for its window.
 */
import type { LiveEncouragementKind, LiveEncouragementRecord, MatchEvent } from '../types/league';
import {
  resolveEncouragementEfficiency,
  resolveMoraleRecoveryRate,
  type ManagerCommandProfile,
} from './managerCommandEngine';

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export const LIVE_MORALE_MIN = -3;
export const LIVE_MORALE_MAX = 3;

/** Event weights (morale points). */
export const MORALE_GOAL_SCORER = 1.6;
export const MORALE_GOAL_ASSIST = 1.0;
export const MORALE_TEAM_GOAL = 0.35;
export const MORALE_KEY_SAVE = 0.9;
export const MORALE_TEAM_CONCEDED = -0.45;
export const MORALE_KEEPER_CONCEDED = -0.35;
export const MORALE_BIG_CHANCE_XG = 0.2;
export const MORALE_BIG_CHANCE_MISS = -0.7;
/** each earlier miss of his adds this much more (a striker who keeps missing goes into himself) */
export const MORALE_REPEAT_MISS_STEP = -0.25;
export const MORALE_OWN_GOAL = -1.2;
export const MORALE_YELLOW = -0.3;
export const MORALE_OPP_RED = 0.2;
/** per minute: a setback wears off (x the manager's recovery rate); a lift fades slower */
export const MORALE_RECOVERY_PER_MIN = 0.035;
export const MORALE_LIFT_FADE_PER_MIN = 0.012;

export type LiveMoraleTier = 'inspired' | 'good' | 'steady' | 'subdued' | 'shaken';

export const LIVE_MORALE_TIER_LABEL: Readonly<Record<LiveMoraleTier, string>> = {
  inspired: '각성',
  good: '좋음',
  steady: '보통',
  subdued: '위축',
  shaken: '흔들림',
};

export function liveMoraleTier(v: number): LiveMoraleTier {
  if (v >= 1.5) return 'inspired';
  if (v >= 0.5) return 'good';
  if (v > -0.5) return 'steady';
  if (v > -1.5) return 'subdued';
  return 'shaken';
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Encouragement: limits and what each order does
// ─────────────────────────────────────────────────────────────────────────────────────────────

export const TEAM_ENCOURAGE_MAX = 3;
export const TEAM_ENCOURAGE_COOLDOWN_MIN = 10;
export const PLAYER_ENCOURAGE_MAX = 3;
export const PLAYER_ENCOURAGE_COOLDOWN_MIN = 5;
/** an order shapes the side for this many minutes */
export const ENCOURAGE_EFFECT_MINUTES = 12;

export const TEAM_ENCOURAGE_KINDS: readonly Exclude<LiveEncouragementKind, 'player'>[] = ['lift', 'demand', 'calm'];

export interface EncouragementOrderMeta {
  kind: LiveEncouragementKind;
  label: string;
  /** morale lift to each player (low-morale players get `lowLift` instead when it is larger) */
  lift: number;
  lowLift: number;
  /** result-engine shifts while the order is active (before the manager's efficiency) */
  attDelta: number;
  midDelta: number;
  defDelta: number;
  xgBonus: number;
  /** + = the opponent's xG falls */
  oppXgPenalty: number;
  possessionBonus: number;
  /** stamina drain multiplier while active */
  staminaMult: number;
  /** 2D doctrine nudges while active */
  pressTrigger: number;
  tempo: number;
  composure: number;
  patience: number;
}

export const ENCOURAGEMENT_ORDERS: Readonly<Record<LiveEncouragementKind, EncouragementOrderMeta>> = {
  lift: {
    kind: 'lift',
    label: '격려',
    lift: 0.25,
    lowLift: 0.9,
    attDelta: 0,
    midDelta: 0.4,
    defDelta: 0.3,
    xgBonus: 0,
    oppXgPenalty: 0.02,
    possessionBonus: 0,
    staminaMult: 1,
    pressTrigger: 0,
    tempo: 0,
    composure: 0.05,
    patience: 0,
  },
  demand: {
    kind: 'demand',
    label: '투지 요구',
    lift: 0.5,
    lowLift: 0.5,
    attDelta: 0.8,
    midDelta: 0.4,
    defDelta: -0.3,
    xgBonus: 0.06,
    oppXgPenalty: -0.03,
    possessionBonus: 1,
    staminaMult: 1.08,
    pressTrigger: 0.02,
    tempo: 0.05,
    composure: -0.03,
    patience: -0.05,
  },
  calm: {
    kind: 'calm',
    label: '침착 유지',
    lift: 0,
    lowLift: 0.6,
    attDelta: -0.4,
    midDelta: 0.2,
    defDelta: 0.6,
    xgBonus: -0.03,
    oppXgPenalty: 0.04,
    possessionBonus: 2,
    staminaMult: 0.97,
    pressTrigger: -0.01,
    tempo: -0.04,
    composure: 0.08,
    patience: 0.08,
  },
  player: {
    kind: 'player',
    label: '개인 격려',
    lift: 1.1,
    lowLift: 1.1,
    attDelta: 0,
    midDelta: 0,
    defDelta: 0,
    xgBonus: 0,
    oppXgPenalty: 0,
    possessionBonus: 0,
    staminaMult: 1,
    pressTrigger: 0,
    tempo: 0,
    composure: 0,
    patience: 0,
  },
};

export interface EncouragementAvailability {
  teamLeft: number;
  playerLeft: number;
  /** minutes until the next team order is allowed (0 = now) */
  teamCooldown: number;
  /** minutes until the next individual one is allowed (0 = now) */
  playerCooldown: number;
}

export function resolveEncouragementAvailability(
  records: readonly LiveEncouragementRecord[] | null | undefined,
  minute: number,
): EncouragementAvailability {
  const list = records ?? [];
  const team = list.filter((r) => r.kind !== 'player');
  const player = list.filter((r) => r.kind === 'player');
  const lastTeam = team.length > 0 ? Math.max(...team.map((r) => r.minute)) : -Infinity;
  const lastPlayer = player.length > 0 ? Math.max(...player.map((r) => r.minute)) : -Infinity;
  return {
    teamLeft: Math.max(0, TEAM_ENCOURAGE_MAX - team.length),
    playerLeft: Math.max(0, PLAYER_ENCOURAGE_MAX - player.length),
    teamCooldown: Math.max(0, Math.ceil(lastTeam + TEAM_ENCOURAGE_COOLDOWN_MIN - minute)),
    playerCooldown: Math.max(0, Math.ceil(lastPlayer + PLAYER_ENCOURAGE_COOLDOWN_MIN - minute)),
  };
}

export function canEncourage(
  records: readonly LiveEncouragementRecord[] | null | undefined,
  minute: number,
  kind: LiveEncouragementKind,
): boolean {
  const a = resolveEncouragementAvailability(records, minute);
  return kind === 'player' ? a.playerLeft > 0 && a.playerCooldown === 0 : a.teamLeft > 0 && a.teamCooldown === 0;
}

/** The team order in force at `minute` (the latest one within its window), or null. */
export function resolveActiveTeamOrder(
  records: readonly LiveEncouragementRecord[] | null | undefined,
  minute: number,
): LiveEncouragementRecord | null {
  let best: LiveEncouragementRecord | null = null;
  for (const r of records ?? []) {
    if (r.kind === 'player') continue;
    if (r.minute > minute || minute - r.minute >= ENCOURAGE_EFFECT_MINUTES) continue;
    if (!best || r.minute >= best.minute) best = r;
  }
  return best;
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Morale from the events
// ─────────────────────────────────────────────────────────────────────────────────────────────

interface MoralePoint {
  minute: number;
  order: number;
  apply: (m: Map<string, number>) => void;
}

/**
 * Morale of each of the side's players at `minute` (players never involved and on 0 are included when
 * listed in `playerIds`). `keeperId` takes the conceded-goal knock and the save lift.
 */
export function computeLiveMorale(params: {
  events: readonly MatchEvent[];
  userTeamId: string;
  playerIds: readonly string[];
  keeperId?: string | null;
  minute: number;
  encouragements?: readonly LiveEncouragementRecord[] | null;
  command?: ManagerCommandProfile | null;
}): Record<string, number> {
  const { events, userTeamId, playerIds, keeperId, minute } = params;
  const recovery = MORALE_RECOVERY_PER_MIN * resolveMoraleRecoveryRate(params.command);
  const eff = resolveEncouragementEfficiency(params.command);
  const ids = new Set(playerIds);
  const points: MoralePoint[] = [];
  const addAll = (m: Map<string, number>, d: number) => {
    for (const id of ids) m.set(id, (m.get(id) ?? 0) + d);
  };
  const add = (m: Map<string, number>, id: string | undefined | null, d: number) => {
    if (!id || !ids.has(id)) return;
    m.set(id, (m.get(id) ?? 0) + d);
  };
  const misses = new Map<string, number>();

  events.forEach((e, order) => {
    if (e.minute > minute) return;
    const mine = e.teamId === userTeamId;
    if (e.type === 'goal') {
      if (mine) {
        points.push({
          minute: e.minute,
          order,
          apply: (m) => {
            addAll(m, MORALE_TEAM_GOAL);
            if (!e.isOwnGoal) {
              add(m, e.scorerId, MORALE_GOAL_SCORER);
              add(m, e.assistId, MORALE_GOAL_ASSIST);
            }
          },
        });
      } else {
        points.push({
          minute: e.minute,
          order,
          apply: (m) => {
            addAll(m, MORALE_TEAM_CONCEDED);
            add(m, keeperId, MORALE_KEEPER_CONCEDED);
            if (e.isOwnGoal) add(m, e.ownGoalPlayerId, MORALE_OWN_GOAL);
          },
        });
      }
    } else if (e.type === 'save' && mine) {
      points.push({ minute: e.minute, order, apply: (m) => add(m, e.scorerId ?? keeperId, MORALE_KEY_SAVE) });
    } else if (e.type === 'chance' && mine && (e.xgDelta ?? 0) >= MORALE_BIG_CHANCE_XG && e.scorerId) {
      const shooter = e.scorerId;
      points.push({
        minute: e.minute,
        order,
        apply: (m) => {
          const prior = misses.get(shooter) ?? 0;
          misses.set(shooter, prior + 1);
          add(m, shooter, MORALE_BIG_CHANCE_MISS + MORALE_REPEAT_MISS_STEP * prior);
        },
      });
    } else if (e.type === 'yellow' && mine) {
      points.push({ minute: e.minute, order, apply: (m) => add(m, e.scorerId, MORALE_YELLOW) });
    } else if (e.type === 'red' && !mine) {
      points.push({ minute: e.minute, order, apply: (m) => addAll(m, MORALE_OPP_RED) });
    }
  });

  (params.encouragements ?? []).forEach((r, k) => {
    if (r.minute > minute) return;
    const meta = ENCOURAGEMENT_ORDERS[r.kind];
    points.push({
      minute: r.minute,
      order: events.length + k,
      apply: (m) => {
        if (r.kind === 'player') {
          add(m, r.playerId, meta.lift * eff);
          return;
        }
        for (const id of ids) {
          const cur = m.get(id) ?? 0;
          const lift = cur < 0 ? Math.max(meta.lift, meta.lowLift) : meta.lift;
          // a calming word takes the edge off a setback but adds nothing to a player already flying
          const capped = r.kind === 'calm' ? Math.min(cur + lift * eff, Math.max(cur, 0)) : cur + lift * eff;
          m.set(id, capped);
        }
      },
    });
  });

  points.sort((a, b) => a.minute - b.minute || a.order - b.order);
  const m = new Map<string, number>();
  for (const id of ids) m.set(id, 0);
  let t = 0;
  const drift = (to: number) => {
    const dt = Math.max(0, to - t);
    if (dt <= 0) return;
    for (const [id, v] of m) {
      if (v < 0) m.set(id, Math.min(0, v + recovery * dt));
      else if (v > 0) m.set(id, Math.max(0, v - MORALE_LIFT_FADE_PER_MIN * dt));
    }
    t = to;
  };
  for (const p of points) {
    drift(p.minute);
    p.apply(m);
    for (const [id, v] of m) m.set(id, clamp(v, LIVE_MORALE_MIN, LIVE_MORALE_MAX));
  }
  drift(minute);
  const out: Record<string, number> = {};
  for (const [id, v] of m) out[id] = Math.round(v * 100) / 100;
  return out;
}

export function averageLiveMorale(morale: Record<string, number>, ids: readonly string[]): number {
  if (ids.length === 0) return 0;
  let s = 0;
  for (const id of ids) s += morale[id] ?? 0;
  return s / ids.length;
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// What the remaining-time result engine reads
// ─────────────────────────────────────────────────────────────────────────────────────────────

/** Attack / midfield / defence shift per point of the side's average morale. */
export const MORALE_RATING_PER_POINT = 0.3;

export interface MoraleMatchImpact {
  attDelta: number;
  midDelta: number;
  defDelta: number;
  xgBonus: number;
  oppXgPenalty: number;
  possessionBonus: number;
}

/**
 * The side's morale and its active order over the rest of the match from `fromMinute` to `endMinute`
 * (an order's 12 minutes are a share of what is left).
 */
export function evaluateMoraleMatchImpact(params: {
  averageMorale: number;
  encouragements?: readonly LiveEncouragementRecord[] | null;
  fromMinute: number;
  endMinute: number;
  command?: ManagerCommandProfile | null;
}): MoraleMatchImpact {
  const { averageMorale, fromMinute, endMinute } = params;
  const mor = clamp(averageMorale, LIVE_MORALE_MIN, LIVE_MORALE_MAX) * MORALE_RATING_PER_POINT;
  const out: MoraleMatchImpact = {
    attDelta: mor,
    midDelta: mor,
    defDelta: mor,
    xgBonus: 0,
    oppXgPenalty: 0,
    possessionBonus: 0,
  };
  const order = resolveActiveTeamOrder(params.encouragements, fromMinute);
  if (order) {
    const meta = ENCOURAGEMENT_ORDERS[order.kind];
    const left = Math.max(0, order.minute + ENCOURAGE_EFFECT_MINUTES - fromMinute);
    const span = Math.max(1, endMinute - fromMinute);
    const share = clamp(left / span, 0, 1) * resolveEncouragementEfficiency(params.command);
    out.attDelta += meta.attDelta * share;
    out.midDelta += meta.midDelta * share;
    out.defDelta += meta.defDelta * share;
    out.xgBonus += meta.xgBonus * share;
    out.oppXgPenalty += meta.oppXgPenalty * share;
    out.possessionBonus += meta.possessionBonus * share;
  }
  const r3 = (v: number) => Math.round(v * 1000) / 1000;
  return {
    attDelta: r3(out.attDelta),
    midDelta: r3(out.midDelta),
    defDelta: r3(out.defDelta),
    xgBonus: r3(out.xgBonus),
    oppXgPenalty: r3(out.oppXgPenalty),
    possessionBonus: r3(out.possessionBonus),
  };
}

/** The order's trade-off in one line (the guide and the button's tooltip read the same numbers). */
export function describeEncouragementOrder(kind: LiveEncouragementKind): string {
  const o = ENCOURAGEMENT_ORDERS[kind];
  const sg = (v: number) => `${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}`;
  const parts: string[] = [];
  if (kind === 'player') return `그 선수 사기 +${o.lift.toFixed(1)}`;
  if (o.lowLift > o.lift) parts.push('처진 선수 사기 회복');
  else if (o.lift > 0) parts.push(`사기 +${o.lift.toFixed(1)}`);
  if (o.attDelta) parts.push(`공격 ${sg(o.attDelta)}`);
  if (o.midDelta) parts.push(`중원 ${sg(o.midDelta)}`);
  if (o.defDelta) parts.push(`수비 ${sg(o.defDelta)}`);
  if (o.staminaMult !== 1) {
    const pct = Math.round((o.staminaMult - 1) * 100);
    parts.push(`체력 소모 ${pct > 0 ? '+' : '−'}${Math.abs(pct)}%`);
  }
  return parts.join(' · ');
}
