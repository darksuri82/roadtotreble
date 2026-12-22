/**
 * v12.41.0 — Opposing manager player-centric tactics.
 *
 * Non-human clubs now field the same individual roles / focal point system as the user,
 * chosen deterministically from their own starting XI, formation, tactic and manager OVR.
 * Also hosts the opposing manager's "read" of the user's focal point (4-match streak),
 * the ace man-mark tradeoff, and the post-match role counter turning points.
 */
import { FORMATIONS } from '../data/formations';
import type { FormationId, ManagerTraitId, TacticalHistoryEntry } from '../types/game';
import type { TacticId } from '../types/league';
import type { Player, Position, SubPosition } from '../types/player';
import {
  createDefaultPlayerTacticsConfig,
  FOCAL_POINT_MODES,
  getFocalFamiliarityKey,
  getRoleFamiliarityKey,
  isDefensiveFocalMode,
  isGoalkeeperRoleId,
  MAX_INDIVIDUAL_ROLES,
  PLAYER_ROLE_DEFINITIONS,
  PLAYER_ROLE_IDS,
  type FocalPointMode,
  type PlayerIndividualRoleAssignment,
  type PlayerRoleId,
  type PlayerTacticsConfig,
  type RoleAttributeKey,
  type RoleFamiliarityMap,
  type TacticalTurningPoint,
} from '../types/tactics';
import { getPlayerAttributes } from './attributeEngine';
import {
  evaluateFocalPointSuitability,
  evaluatePlayerRoleSuitability,
  evaluateTacticFormationRoleFit,
  getRoleCounterDelta,
  getRoleCounterReason,
  ROLE_COUNTER_PAIRS,
  type PlayerRoleMatchupReport,
  type PlayerShareModifier,
  type RoleSuitabilityGrade,
  type RoleSuitabilityResult,
} from './playerRoleTacticsEngine';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function hashString(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i += 1) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// ============================================================================
// 1. ROLE PLAN
// ============================================================================

export type AiPlayerTacticsTier = 'strong' | 'mid' | 'low';

export interface AiPlayerTacticsPlan {
  config: PlayerTacticsConfig;
  roleFamiliarity: RoleFamiliarityMap;
  /** Execution proficiency applied to every role & focal (82..98%) */
  proficiencyPct: number;
  /**
   * Weight on the plan's own positive gains (zones / fit / xG). Club ratings already carry
   * the side's identity, so the plan mostly bites through direct role counters.
   */
  roleImpactScale: number;
  tier: AiPlayerTacticsTier;
}

/** Minimum suitability for a role candidate to be considered */
export const AI_ROLE_MIN_SUITABILITY = 70;
/** Minimum suitability for a focal candidate */
export const AI_FOCAL_MIN_SUITABILITY = 72;
/**
 * v12.84.0 a defensive core axis (line commander / breakwater) is weighed a little lower than an
 * attacking one, so most benches still build around a forward and only a fitting defender leads
 * (96 clubs: 4 defensive cores, 75 attacking, 17 without one).
 */
export const AI_DEFENSIVE_FOCAL_PENALTY = 1.5;

const TACTIC_ROLE_PREFERENCES: Record<TacticId, readonly PlayerRoleId[]> = {
  possession: [
    'regista',
    'inverted_fb',
    'ball_playing_cb',
    'free_roam_10',
    'sweeper_keeper',
    'mezzala',
    'false_nine',
    'tuck_in_fb',
  ],
  gegenpressing: [
    'ball_winner_anchor',
    'mezzala',
    'line_breaker_st',
    'sweeper_keeper',
    'overlapping_wb',
    'box_to_box',
    'false_nine',
  ],
  counter: ['covering_stopper', 'ball_winner_anchor', 'line_breaker_st', 'line_shot_stopper', 'shadow_striker', 'tuck_in_fb'],
  wingplay: ['overlapping_wb', 'touchline_winger', 'target_man', 'tuck_in_fb'],
  balanced: [],
};

const TACTIC_FOCAL_BONUS: Record<TacticId, Partial<Record<FocalPointMode, number>>> = {
  possession: { playmaking: 4, finish: 1 },
  gegenpressing: { finish: 3, iso_crack: 1, line_marshal: 2 },
  counter: { finish: 3, iso_crack: 2, breakwater: 2 },
  wingplay: { iso_crack: 3, finish: 2 },
  balanced: { finish: 2, playmaking: 1 },
};

const TACTIC_PREF_BONUS = 4;

/**
 * Weight on the opposing plan's own positive role gains by manager OVR on a convex curve.
 * v12.43.0: `0.05~0.10` → `0.10~0.24` (74 → 0.10 · 78 → 0.12 · 84 → 0.165 · 88 → 0.20 · 92+ → 0.24).
 * Lower-table benches stay restrained (0.10~0.13) so the OVR 79 survival band holds, while
 * top clubs and elite managers clearly carry a finished role plan. Counters against the human
 * roles stay unscaled as before.
 */
export const AI_ROLE_IMPACT_BASE = 0.1;
export const AI_ROLE_IMPACT_SPAN = 0.14;
export const AI_ROLE_IMPACT_CURVE = 1.3;
export function getAiRoleImpactScale(managerOvr: number): number {
  const t = clamp((managerOvr - 74) / 18, 0, 1);
  const v = AI_ROLE_IMPACT_BASE + Math.pow(t, AI_ROLE_IMPACT_CURVE) * AI_ROLE_IMPACT_SPAN;
  return Math.round(v * 1000) / 1000;
}

/** Opposing manager role execution proficiency by manager OVR (74 → 82%, 92+ → 98%) */
export function getAiRoleProficiencyPct(managerOvr: number): number {
  return Math.round(clamp(82 + ((managerOvr - 74) * 16) / 18, 82, 98));
}

export function resolveAiPlayerTacticsTier(params: {
  managerOvr: number;
  squadAvgOvr: number;
  clubTier?: AiPlayerTacticsTier;
}): AiPlayerTacticsTier {
  const { managerOvr, squadAvgOvr, clubTier } = params;
  if (clubTier === 'strong' || managerOvr >= 84 || squadAvgOvr >= 83) return 'strong';
  if (clubTier === 'mid' || managerOvr >= 79 || squadAvgOvr >= 79) return 'mid';
  return 'low';
}

const MAX_AI_PLAN_CACHE = 320;
const aiPlanCache = new Map<string, AiPlayerTacticsPlan>();

/**
 * Deterministic role/focal plan for a non-human club.
 *  - strong (manager OVR 84+ or squad 83+): 3 roles + 1 focal
 *  - mid    (manager OVR 79+ or squad 79+): 2 roles + 1 focal
 *  - low: 1~2 roles + 0~1 focal (hash-seeded, stable per XI)
 */
export function buildAiPlayerTacticsConfig(params: {
  starters: readonly (Player | null)[];
  formation: FormationId;
  tactic: TacticId;
  managerOvr: number;
  managerTraitId: ManagerTraitId | null;
  clubTier?: AiPlayerTacticsTier;
}): AiPlayerTacticsPlan {
  const { starters, formation, tactic, managerOvr, managerTraitId, clubTier } = params;
  const xi = starters.slice(0, 11);
  const cacheKey = `${formation}|${tactic}|${managerOvr}|${managerTraitId ?? '-'}|${clubTier ?? '-'}|${xi
    .map((p) => (p ? `${p.id}:${p.ovr}` : '_'))
    .join(',')}`;
  const cached = aiPlanCache.get(cacheKey);
  if (cached) return cached;

  const filled = xi.filter((p): p is Player => p !== null);
  const squadAvgOvr =
    filled.length > 0 ? filled.reduce((s, p) => s + p.ovr, 0) / filled.length : 75;
  const tier = resolveAiPlayerTacticsTier({ managerOvr, squadAvgOvr, clubTier });
  const seed = hashString(cacheKey);
  const roleCount = tier === 'strong' ? 3 : tier === 'mid' ? 2 : 1 + (seed % 2);
  const wantFocal = tier !== 'low' || ((seed >>> 3) & 1) === 1;
  const proficiencyPct = getAiRoleProficiencyPct(managerOvr);

  const formCfg = FORMATIONS[formation] ?? FORMATIONS['4-3-3'];
  const prefList = TACTIC_ROLE_PREFERENCES[tactic] ?? [];

  type Candidate = { playerId: string; roleId: PlayerRoleId; score: number; order: number };
  const candidates: Candidate[] = [];
  const subByPlayerId = new Map<string, SubPosition>();
  for (let i = 0; i < formCfg.slots.length && i < xi.length; i += 1) {
    const p = xi[i];
    if (!p) continue;
    const sub = formCfg.slots[i].subPosition;
    subByPlayerId.set(p.id, sub);
    const isKeeperSlot = sub === 'GK';
    for (let r = 0; r < PLAYER_ROLE_IDS.length; r += 1) {
      const roleId = PLAYER_ROLE_IDS[r];
      if (isGoalkeeperRoleId(roleId) !== isKeeperSlot) continue;
      if (isKeeperSlot && p.position !== 'GK') continue;
      const def = PLAYER_ROLE_DEFINITIONS[roleId];
      if (!def.allowedSubPositions.includes(sub)) continue;
      const suit = evaluatePlayerRoleSuitability(p, sub, roleId, managerTraitId);
      if (suit.score < AI_ROLE_MIN_SUITABILITY) continue;
      const prefBonus = prefList.includes(roleId) ? TACTIC_PREF_BONUS : 0;
      candidates.push({
        playerId: p.id,
        roleId,
        score: suit.score + prefBonus,
        order: hashString(`${seed}|${p.id}|${roleId}`) % 997,
      });
    }
  }
  candidates.sort((a, b) => b.score - a.score || a.order - b.order);

  const baseConfig = createDefaultPlayerTacticsConfig();
  const picked: PlayerIndividualRoleAssignment[] = [];
  const usedPlayers = new Set<string>();
  const usedRoles = new Set<PlayerRoleId>();
  let currentNet = 0;
  let attempts = 0;
  const target = Math.min(roleCount, MAX_INDIVIDUAL_ROLES);
  for (const c of candidates) {
    if (picked.length >= target || attempts >= 14) break;
    if (usedPlayers.has(c.playerId) || usedRoles.has(c.roleId)) continue;
    attempts += 1;
    const trial = [...picked, { playerId: c.playerId, roleId: c.roleId }];
    const fit = evaluateTacticFormationRoleFit({
      starters: xi,
      formation,
      tactic,
      playerTactics: { ...baseConfig, individualRoles: trial },
    });
    // Skip a role that clearly contradicts the team tactic / formation
    if (fit.netScore < currentNet - 0.05) continue;
    picked.push({ playerId: c.playerId, roleId: c.roleId });
    usedPlayers.add(c.playerId);
    usedRoles.add(c.roleId);
    currentNet = fit.netScore;
  }

  let focal: { playerId: string; mode: FocalPointMode } | null = null;
  if (wantFocal) {
    let bestScore = -Infinity;
    const focalBonus = TACTIC_FOCAL_BONUS[tactic] ?? {};
    for (const p of filled) {
      if (p.position === 'GK') continue;
      const sub = subByPlayerId.get(p.id);
      if (!sub || sub === 'GK') continue;
      for (const mode of FOCAL_POINT_MODES) {
        const suit = evaluateFocalPointSuitability(p, sub, mode, managerTraitId);
        if (suit.score < AI_FOCAL_MIN_SUITABILITY) continue;
        const score =
          suit.score +
          (focalBonus[mode] ?? 0) +
          p.ovr * 0.05 -
          (isDefensiveFocalMode(mode) ? AI_DEFENSIVE_FOCAL_PENALTY : 0);
        if (score > bestScore) {
          bestScore = score;
          focal = { playerId: p.id, mode };
        }
      }
    }
  }

  const config: PlayerTacticsConfig = {
    ...baseConfig,
    individualRoles: picked,
    focalPoint: focal,
  };
  const roleFamiliarity: RoleFamiliarityMap = {};
  for (const r of picked) {
    roleFamiliarity[getRoleFamiliarityKey(r.playerId, r.roleId)] = proficiencyPct;
  }
  if (focal) {
    roleFamiliarity[getFocalFamiliarityKey(focal.playerId, focal.mode)] = proficiencyPct;
  }

  const plan: AiPlayerTacticsPlan = {
    config,
    roleFamiliarity,
    proficiencyPct,
    roleImpactScale: getAiRoleImpactScale(managerOvr),
    tier,
  };
  if (aiPlanCache.size >= MAX_AI_PLAN_CACHE) aiPlanCache.clear();
  aiPlanCache.set(cacheKey, plan);
  return plan;
}

// ============================================================================
// 2. FOCAL POINT 4-MATCH READ
// ============================================================================

/** Straight matches (including the upcoming one) with the same focal player before it is read */
export const FOCAL_STREAK_READ_THRESHOLD = 4;
/** Minimum opposing manager OVR able to read the pattern */
export const FOCAL_STREAK_READ_MIN_OVR = 82;

export interface FocalPointStreakRead {
  active: boolean;
  /** Straight matches including the upcoming one */
  streak: number;
  /** Fraction (0..0.65) of the focal xG / build-up bonus removed */
  cutPct: number;
  warning: string | null;
}

/** Counts trailing history entries (most recent first) that used the same focal player. */
export function countFocalPointStreak(
  history: readonly TacticalHistoryEntry[] | null | undefined,
  focalPlayerId: string | null | undefined,
): number {
  if (!history || !focalPlayerId) return 0;
  let streak = 0;
  for (let i = history.length - 1; i >= 0; i -= 1) {
    if (history[i].focalPointPlayerId === focalPlayerId) streak += 1;
    else break;
  }
  return streak;
}

export function evaluateFocalPointStreakRead(params: {
  history: readonly TacticalHistoryEntry[] | null | undefined;
  focalPlayerId: string | null | undefined;
  opponentManagerOvr: number | null | undefined;
}): FocalPointStreakRead {
  const { history, focalPlayerId, opponentManagerOvr } = params;
  const none: FocalPointStreakRead = { active: false, streak: 0, cutPct: 0, warning: null };
  if (!focalPlayerId) return none;
  const streak = countFocalPointStreak(history, focalPlayerId) + 1;
  const ovr = opponentManagerOvr ?? 0;
  if (streak < FOCAL_STREAK_READ_THRESHOLD || ovr < FOCAL_STREAK_READ_MIN_OVR) {
    return { active: false, streak, cutPct: 0, warning: null };
  }
  const extra = Math.min(0.06, (streak - FOCAL_STREAK_READ_THRESHOLD) * 0.02);
  const cutPct =
    Math.round(
      clamp(0.35 + clamp((ovr - FOCAL_STREAK_READ_MIN_OVR) / 10, 0, 1) * 0.3 + extra, 0.35, 0.65) *
        100,
    ) / 100;
  return {
    active: true,
    streak,
    cutPct,
    warning: `${streak}경기째 같은 중심축입니다. 상대 감독이 움직임을 읽어 효과가 ${Math.round(cutPct * 100)}% 줄어듭니다`,
  };
}

// ============================================================================
// 3. ACE MAN-MARK TRADEOFF (opposing manager marks the user's focal point)
// ============================================================================

export const AI_ACE_MARK_MIN_OVR = 83;

export interface AiAceMarkPlan {
  targetId: string;
  targetName: string;
  secondOptionId: string | null;
  secondOptionName: string | null;
  /** Subtracted from the marked team's xG bonus (0.12..0.22) */
  xgPenalty: number;
  /** Marking team's defensive cost (shape broken, marker drifts) */
  markerDefDelta: number;
  targetGoalMult: number;
  secondGoalMult: number;
  secondAssistMult: number;
}

export function resolveAiAceMark(params: {
  managerOvr: number | null | undefined;
  userPlayerTactics: PlayerTacticsConfig | null | undefined;
  userStarters: readonly Player[];
  isSecondHalf?: boolean;
}): AiAceMarkPlan | null {
  const { managerOvr, userPlayerTactics, userStarters, isSecondHalf = false } = params;
  const ovr = managerOvr ?? 0;
  if (ovr < AI_ACE_MARK_MIN_OVR) return null;
  const focalId = userPlayerTactics?.focalPoint?.playerId;
  if (!focalId) return null;
  // v12.84.0 a defensive core axis is not a scorer to man-mark
  if (isDefensiveFocalMode(userPlayerTactics?.focalPoint?.mode)) return null;
  const target = userStarters.find((p) => p.id === focalId && p.position !== 'GK');
  if (!target) return null;

  let second: Player | null = null;
  let bestScore = -Infinity;
  for (const p of userStarters) {
    if (p.id === target.id || p.position === 'GK' || p.position === 'DF') continue;
    const a = getPlayerAttributes(p);
    const score = a.sho * 0.55 + a.dri * 0.25 + p.ovr * 0.2;
    if (score > bestScore) {
      bestScore = score;
      second = p;
    }
  }

  const strength = clamp((ovr - AI_ACE_MARK_MIN_OVR) / 9, 0, 1);
  return {
    targetId: target.id,
    targetName: target.name,
    secondOptionId: second?.id ?? null,
    secondOptionName: second?.name ?? null,
    xgPenalty: Math.round((0.12 + 0.1 * strength) * 100) / 100,
    markerDefDelta: isSecondHalf ? -0.45 : -0.25,
    targetGoalMult: 0.78,
    secondGoalMult: 1.2,
    secondAssistMult: 1.1,
  };
}

/** Applies the ace mark goal/assist share shift to the marked team's share modifiers. */
export function applyAiAceMarkToShares(
  shares: Record<string, PlayerShareModifier> | undefined,
  mark: AiAceMarkPlan | null,
): Record<string, PlayerShareModifier> | undefined {
  if (!mark) return shares;
  const next: Record<string, PlayerShareModifier> = { ...shares };
  const base = (id: string): PlayerShareModifier =>
    next[id] ?? {
      goalMult: 1,
      assistMult: 1,
      ratingMod: 0,
      routeGoalBonus: {},
      routeAssistBonus: {},
    };
  const t = base(mark.targetId);
  next[mark.targetId] = {
    ...t,
    goalMult: Math.round(t.goalMult * mark.targetGoalMult * 100) / 100,
  };
  if (mark.secondOptionId) {
    const s = base(mark.secondOptionId);
    next[mark.secondOptionId] = {
      ...s,
      goalMult: Math.round(s.goalMult * mark.secondGoalMult * 100) / 100,
      assistMult: Math.round(s.assistMult * mark.secondAssistMult * 100) / 100,
    };
  }
  return next;
}

// ============================================================================
// 4. POST-MATCH ROLE COUNTER TURNING POINTS
// ============================================================================

export const TURNING_POINT_MIN_DELTA = 0.12;

export function buildRoleCounterTurningPoints(
  report: PlayerRoleMatchupReport | null | undefined,
  max = 3,
): TacticalTurningPoint[] {
  if (!report) return [];
  const out: TacticalTurningPoint[] = [];
  for (const item of report.playerMatchups) {
    if (
      item.kind !== 'role' ||
      !item.roleId ||
      !item.counterRoleId ||
      item.counterDelta === undefined ||
      Math.abs(item.counterDelta) < TURNING_POINT_MIN_DELTA
    ) {
      continue;
    }
    out.push({
      kind: item.counterDelta > 0 ? 'counter_hit' : 'counter_struggle',
      playerId: item.playerId,
      playerName: item.playerName,
      roleId: item.roleId,
      oppPlayerName: item.counterOppPlayerName ?? '',
      oppRoleId: item.counterRoleId,
      delta: Math.round(item.counterDelta * 100) / 100,
    });
  }
  out.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  return out.slice(0, max);
}

// ============================================================================
// 5. MATCH PREVIEW — OPPONENT PLAYER ROLE SCOUT (v12.43.0)
// ============================================================================

/**
 * Roles that cover an opposing focal point (same rule the matchup briefing uses:
 * a holding anchor or covering stopper absorbs the focal player's zone).
 */
export const FOCAL_COVER_ROLE_IDS: readonly PlayerRoleId[] = ['ball_winner_anchor', 'covering_stopper'];

const FOCAL_THREAT_TEXT: Record<FocalPointMode, string> = {
  finish: '박스 안 슛 기회가 이 선수에게 몰린다',
  playmaking: '마지막 패스가 거의 이 선수를 거친다',
  iso_crack: '측면에서 1대1을 계속 걸어 온다',
  line_marshal: '수비 라인을 지휘하며 오프사이드를 노린다',
  breakwater: '우리 에이스를 박스 앞에서 막아선다',
};

/**
 * v12.84.0 roles that get round an opposing defensive core axis: a dropping 9 drags the commanded
 * line out of shape; a second runner off the marked ace finds the space the breakwater leaves.
 */
export const DEFENSIVE_FOCAL_ANSWER_ROLE_IDS: Record<'line_marshal' | 'breakwater', readonly PlayerRoleId[]> = {
  line_marshal: ['false_nine', 'free_roam_10'],
  breakwater: ['shadow_striker', 'inside_forward'],
};

export type OpponentRoleScoutStatus = 'countered' | 'reverse' | 'unanswered' | 'neutral';

export interface OpponentRoleScoutItem {
  kind: 'role' | 'focal';
  playerId: string;
  playerName: string;
  position: Position;
  subPosition: SubPosition;
  ovr: number;
  roleId?: PlayerRoleId;
  focalMode?: FocalPointMode;
  /** Key stats of the role/focal (2..3) read from the opposing player */
  keyStats: { key: RoleAttributeKey; value: number }[];
  grade: RoleSuitabilityGrade;
  status: OpponentRoleScoutStatus;
  /** Our player/role answering (countered) or losing to (reverse) this role */
  myPlayerId?: string;
  myPlayerName?: string;
  myRoleId?: PlayerRoleId;
  counterDelta?: number;
  /** Counter pair reason (countered / reverse) */
  reason?: string;
  /** What this player does when left alone */
  threat: string;
  /** Roles that beat this opposing role, strongest first */
  recommendedRoleIds: PlayerRoleId[];
  /** Best placed starter for the top feasible recommendation (null when none fits) */
  recommendedPlayerId: string | null;
  recommendedPlayerName: string | null;
  recommendedRoleId: PlayerRoleId | null;
}

export interface OpponentRoleScoutReport {
  items: OpponentRoleScoutItem[];
  counteredCount: number;
  /** unanswered + reverse */
  exposedCount: number;
  proficiencyPct: number;
  tacticFitTone: 'resonance' | 'dissonance' | 'neutral';
  tacticFitLine: string;
}

function pickScoutKeyStats(suit: RoleSuitabilityResult): { key: RoleAttributeKey; value: number }[] {
  return [...suit.keyStats.slice(0, 2), ...suit.prefStats.slice(0, 1)].map((k) => ({
    key: k.key,
    value: k.value,
  }));
}

function findCounterCandidate(params: {
  roleIds: readonly PlayerRoleId[];
  myStarters: readonly (Player | null)[];
  myFormation: FormationId;
  myPlayerTactics: PlayerTacticsConfig | null | undefined;
  managerTraitId: ManagerTraitId | null;
}): { playerId: string; playerName: string; roleId: PlayerRoleId } | null {
  const formCfg = FORMATIONS[params.myFormation] ?? FORMATIONS['4-3-3'];
  const assigned = new Map(
    (params.myPlayerTactics?.individualRoles ?? []).map((r) => [r.playerId, r.roleId] as const),
  );
  for (const roleId of params.roleIds) {
    const def = PLAYER_ROLE_DEFINITIONS[roleId];
    const keeperRole = isGoalkeeperRoleId(roleId);
    let best: { playerId: string; playerName: string; score: number } | null = null;
    for (let i = 0; i < formCfg.slots.length && i < params.myStarters.length; i += 1) {
      const p = params.myStarters[i];
      if (!p) continue;
      const sub = formCfg.slots[i].subPosition;
      if ((sub === 'GK') !== keeperRole) continue;
      if (!def.allowedSubPositions.includes(sub)) continue;
      const suit = evaluatePlayerRoleSuitability(p, sub, roleId, params.managerTraitId);
      const otherRole = assigned.get(p.id);
      const score = suit.score - (otherRole && otherRole !== roleId ? 12 : 0);
      if (suit.score >= 60 && (!best || score > best.score)) {
        best = { playerId: p.id, playerName: p.name, score };
      }
    }
    if (best) return { playerId: best.playerId, playerName: best.playerName, roleId };
  }
  return null;
}

/**
 * Per-player scout of the opposing manager's role plan for the match preview tab:
 * every opposing role (GK included, max 3) and focal point, with our counter status.
 * Uses the very plan `buildAiPlayerTacticsConfig` fields in the match.
 */
export function buildOpponentRoleScoutReport(params: {
  plan: AiPlayerTacticsPlan;
  oppStarters: readonly (Player | null)[];
  oppFormation: FormationId;
  oppTactic: TacticId;
  oppManagerTraitId: ManagerTraitId | null;
  myStarters: readonly (Player | null)[];
  myFormation: FormationId;
  myPlayerTactics: PlayerTacticsConfig | null | undefined;
  myManagerTraitId: ManagerTraitId | null;
}): OpponentRoleScoutReport {
  const { plan, oppStarters, oppFormation, oppTactic } = params;
  const xi = oppStarters.slice(0, 11);
  const oppForm = FORMATIONS[oppFormation] ?? FORMATIONS['4-3-3'];
  const slotById = new Map<string, { player: Player; sub: SubPosition }>();
  for (let i = 0; i < oppForm.slots.length && i < xi.length; i += 1) {
    const p = xi[i];
    if (p) slotById.set(p.id, { player: p, sub: oppForm.slots[i].subPosition });
  }
  const myById = new Map(
    params.myStarters.filter((p): p is Player => p !== null).map((p) => [p.id, p] as const),
  );
  const myRoles = (params.myPlayerTactics?.individualRoles ?? []).filter((r) => myById.has(r.playerId));

  const items: OpponentRoleScoutItem[] = [];
  for (const r of plan.config.individualRoles) {
    const slot = slotById.get(r.playerId);
    if (!slot) continue;
    const def = PLAYER_ROLE_DEFINITIONS[r.roleId];
    const suit = evaluatePlayerRoleSuitability(slot.player, slot.sub, r.roleId, params.oppManagerTraitId);
    let bestPos: { playerId: string; roleId: PlayerRoleId; delta: number } | null = null;
    let worstNeg: { playerId: string; roleId: PlayerRoleId; delta: number } | null = null;
    for (const mine of myRoles) {
      const delta = getRoleCounterDelta(mine.roleId, r.roleId);
      if (delta > 0 && (!bestPos || delta > bestPos.delta)) {
        bestPos = { playerId: mine.playerId, roleId: mine.roleId, delta };
      } else if (delta < 0 && (!worstNeg || delta < worstNeg.delta)) {
        worstNeg = { playerId: mine.playerId, roleId: mine.roleId, delta };
      }
    }
    const recommendedRoleIds = ROLE_COUNTER_PAIRS.filter((pair) => pair.loser === r.roleId)
      .sort((a, b) => b.delta - a.delta)
      .map((pair) => pair.winner);
    const status: OpponentRoleScoutStatus = bestPos
      ? 'countered'
      : worstNeg
        ? 'reverse'
        : recommendedRoleIds.length > 0
          ? 'unanswered'
          : 'neutral';
    const link = bestPos ?? worstNeg;
    const rec =
      status === 'countered'
        ? null
        : findCounterCandidate({
            roleIds: recommendedRoleIds,
            myStarters: params.myStarters,
            myFormation: params.myFormation,
            myPlayerTactics: params.myPlayerTactics,
            managerTraitId: params.myManagerTraitId,
          });
    items.push({
      kind: 'role',
      playerId: slot.player.id,
      playerName: slot.player.name,
      position: slot.player.position,
      subPosition: slot.sub,
      ovr: slot.player.ovr,
      roleId: r.roleId,
      keyStats: pickScoutKeyStats(suit),
      grade: suit.grade,
      status,
      ...(link
        ? {
            myPlayerId: link.playerId,
            myPlayerName: myById.get(link.playerId)?.name ?? '',
            myRoleId: link.roleId,
            counterDelta: Math.round(link.delta * 100) / 100,
            reason: getRoleCounterReason(link.roleId, r.roleId) ?? undefined,
          }
        : {}),
      threat: def.ipSummary,
      recommendedRoleIds,
      recommendedPlayerId: rec?.playerId ?? null,
      recommendedPlayerName: rec?.playerName ?? null,
      recommendedRoleId: rec?.roleId ?? null,
    });
  }

  const focal = plan.config.focalPoint;
  const focalSlot = focal ? slotById.get(focal.playerId) : undefined;
  if (focal && focalSlot) {
    const suit = evaluateFocalPointSuitability(
      focalSlot.player,
      focalSlot.sub,
      focal.mode,
      params.oppManagerTraitId,
    );
    // v12.84.0 an attacking core axis is covered; a defensive one is played round
    const answerRoleIds: readonly PlayerRoleId[] = isDefensiveFocalMode(focal.mode)
      ? DEFENSIVE_FOCAL_ANSWER_ROLE_IDS[focal.mode]
      : FOCAL_COVER_ROLE_IDS;
    const cover = myRoles.find((r) => answerRoleIds.includes(r.roleId));
    const rec = cover
      ? null
      : findCounterCandidate({
          roleIds: answerRoleIds,
          myStarters: params.myStarters,
          myFormation: params.myFormation,
          myPlayerTactics: params.myPlayerTactics,
          managerTraitId: params.myManagerTraitId,
        });
    items.push({
      kind: 'focal',
      playerId: focalSlot.player.id,
      playerName: focalSlot.player.name,
      position: focalSlot.player.position,
      subPosition: focalSlot.sub,
      ovr: focalSlot.player.ovr,
      focalMode: focal.mode,
      keyStats: pickScoutKeyStats(suit),
      grade: suit.grade,
      status: cover ? 'countered' : 'unanswered',
      ...(cover
        ? {
            myPlayerId: cover.playerId,
            myPlayerName: myById.get(cover.playerId)?.name ?? '',
            myRoleId: cover.roleId,
            reason: isDefensiveFocalMode(focal.mode)
              ? '이 선수가 지키는 자리를 피해 공격 길을 연다'
              : '이 선수가 공을 받을 자리를 먼저 막아선다',
          }
        : {}),
      threat: FOCAL_THREAT_TEXT[focal.mode],
      recommendedRoleIds: [...answerRoleIds],
      recommendedPlayerId: rec?.playerId ?? null,
      recommendedPlayerName: rec?.playerName ?? null,
      recommendedRoleId: rec?.roleId ?? null,
    });
  }

  const fit = evaluateTacticFormationRoleFit({
    starters: xi,
    formation: oppFormation,
    tactic: oppTactic,
    playerTactics: plan.config,
    roleFamiliarity: plan.roleFamiliarity,
  });

  return {
    items,
    counteredCount: items.filter((i) => i.status === 'countered').length,
    exposedCount: items.filter((i) => i.status === 'unanswered' || i.status === 'reverse').length,
    proficiencyPct: plan.proficiencyPct,
    tacticFitTone: fit.tone,
    tacticFitLine: fit.summaryLine,
  };
}
