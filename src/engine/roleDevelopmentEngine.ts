import { FORMATIONS } from '../data/formations';
import { PLAYSTYLES } from '../data/playstyles';
import { ROLE_UNLOCK_PLAYSTYLE_MAP } from '../data/roleUnlockPlaystyles';
import type { FormationId, ManagerTraitId } from '../types/game';
import type { TacticId } from '../types/league';
import type {
  Player,
  PlayerAttributes,
  PlayerRoleDevelopmentState,
  PlayerRoleMasteryEntry,
  PlaystyleId,
  RoleGrowableStatKey,
  RoleGrowthBracket,
  PlayerGrowthLogEntry,
} from '../types/player';
import {
  getFocalFamiliarityKey,
  getRoleFamiliarityKey,
  hasActiveOnPitchTactics,
  PLAYER_ROLE_DEFINITIONS,
  ROLE_FAMILIARITY_MAX,
  type FocalPointMode,
  type PlayerRoleId,
  type PlayerTacticsConfig,
  type PostMatchPlaystyleUnlockItem,
  type PostMatchPressureEventItem,
  type PostMatchRoleStatGainItem,
  type PostMatchTacticsGrowthReport,
  type RoleFamiliarityMap,
} from '../types/tactics';
import {
  computePositionWeightedAttributeOvr,
  readFieldAttr,
  getPlayerAttributes,
} from './attributeEngine';
import { getPlayerAge, getPlayerPotentialCap } from './dynastyAgingEngine';
import {
  appendPlayerGrowthLog,
  buildPlaystyleUnlockGrowthEntry,
  buildRoleStatGrowthEntry,
} from './growthLogEngine';
import {
  evaluateFocalPointSuitability,
  evaluateHighPressureRoleContext,
  evaluatePlayerRoleSuitability,
  evaluateTacticFormationRoleFit,
  getFocalFamiliarityPct,
  getRoleFamiliarityPct,
} from './playerRoleTacticsEngine';
import { getPrimaryPosition } from './positionEngine';
import { isHomegrownYouthPlayer } from './youthAcademyEngine';

// ============================================================================
// CONSTANTS & 4-LAYER ANTI-INFLATION HARD CAPS
// ============================================================================

/** v12.43.0: `4.5 → 5.5` (~22% 완만화) — 시즌을 꾸준히 뛰어야 시즌 상한 `+3`에 닿는다 */
export const ROLE_DEV_PROGRESS_THRESHOLD = 5.5;
/** Guard 1: Max sub-stat gains per player per season via role growth */
export const ROLE_DEV_SEASON_STAT_CAP = 3;
/** Guard 1B: Max gain for a single sub-stat per season via role growth */
export const ROLE_DEV_SEASON_SINGLE_STAT_CAP = 2;
/** Guard 2: Max cumulative sub-stat gains per player across a 3-season dynasty */
export const ROLE_DEV_CAREER_STAT_CAP = 6;
/** Guard 3: Max non-youth OVR gain per season via role growth */
export const ROLE_DEV_NON_YOUTH_SEASON_OVR_CAP = 1;
/** Guard 3B: Superstars (OVR 88+) and veterans (30+) are completely excluded from role stat growth & playstyle unlock */
export const ROLE_DEV_MAX_ELIGIBLE_OVR = 87;
export const ROLE_DEV_MAX_ELIGIBLE_AGE = 29;
/** Playstyle unlock hard caps */
export const ROLE_DEV_MAX_PLAYSTYLES_PER_PLAYER = 3;
export const ROLE_DEV_MAX_UNLOCKED_PLAYSTYLES = 1;

/** Performance-gated playstyle mastery thresholds (v12.43.0: 10경기·12.0·10.0 → 11경기·13.5·11.25, 유망주 비율 그대로) */
export const ROLE_MASTERY_MIN_MATCHES = 11;
export const ROLE_MASTERY_POINTS_TARGET = 13.5;
export const ROLE_MASTERY_POINTS_TARGET_YOUTH = 11.25;
export const ROLE_MASTERY_MIN_AVG_RATING = 7.1;

/** Familiarity increments per match (starts at 75 -> reaches 100 in 3 starts) */
export const ROLE_FAMILIARITY_GAIN_STARTER_HIGH = 10;
export const ROLE_FAMILIARITY_GAIN_STARTER_BASE = 9;
export const ROLE_FAMILIARITY_GAIN_STARTER_LOW = 8;
export const ROLE_FAMILIARITY_GAIN_SUB = 5;

/** Conservative focused-dev awakening gauge bonus when starting in role/focal with 7.4+ rating (+8% <= 10%) */
export const ROLE_AWAKENING_HIGH_FORM_MULT = 1.08;

/**
 * v12.53.0: 속도형 역할(오버래핑 윙백 · 터치라인 윙어 · 라인 브레이커 · 커버 스토퍼)은 PAC, 힘·경합형 역할은 PHY가 자란다.
 * v12.40.0: 판단 중심 역할(레지스타 · 프리롤 10번 · 인버티드 풀백 · 빌드업 CB · 커버 스토퍼)은
 * 실전에서 IQ(판단·침착)도 함께 성숙한다. IQ는 `ROLE_IQ_PICK_HANDICAP`만큼 늦게 선택돼 기술 능력치 성장을 밀어내지 않는다.
 */
export const ROLE_KEY_GROWTH_STATS: Record<PlayerRoleId, readonly RoleGrowableStatKey[]> = {
  regista: ['pas', 'dri', 'iq'],
  ball_winner_anchor: ['def', 'phy'],
  mezzala: ['pas', 'dri', 'pac'],
  free_roam_10: ['pas', 'dri', 'iq'],
  overlapping_wb: ['cro', 'pac'],
  inverted_fb: ['pas', 'def', 'iq'],
  ball_playing_cb: ['pas', 'def', 'iq'],
  covering_stopper: ['def', 'aer', 'pac', 'iq'],
  touchline_winger: ['cro', 'dri', 'pac'],
  inside_forward: ['sho', 'dri'],
  target_man: ['aer', 'phy', 'sho'],
  line_breaker_st: ['pac', 'sho'],
  // v12.41.0: GK 역할은 진짜 `attrs.gk` 능력치(+IQ)로 성장
  sweeper_keeper: ['gk_kic', 'gk_pos', 'iq'],
  line_shot_stopper: ['gk_ref', 'gk_div', 'gk_han'],
  // v12.54.0
  false_nine: ['pas', 'dri', 'iq'],
  box_to_box: ['pas', 'def', 'phy'],
  shadow_striker: ['sho', 'pac'],
  tuck_in_fb: ['def', 'pac', 'iq'],
};

export const FOCAL_KEY_GROWTH_STATS: Record<FocalPointMode, readonly RoleGrowableStatKey[]> = {
  finish: ['sho'],
  playmaking: ['pas', 'dri'],
  iso_crack: ['dri', 'cro'],
  // v12.84.0 defensive core axes grow what they lead with (a keeper commander: positioning, reading)
  line_marshal: ['def', 'iq', 'gk_pos'],
  breakwater: ['def', 'phy'],
};

/** v12.43.0: moved to `data/roleUnlockPlaystyles.ts` (shared with the growth log) — re-exported here */
export { ROLE_UNLOCK_PLAYSTYLE_MAP };

/** v12.40.0: 역할 성장 후보에서 IQ를 고를 때 더하는 가산치(기술 능력치보다 한 박자 늦게 성장) */
export const ROLE_IQ_PICK_HANDICAP = 3;

const STAT_SHORT_LABELS: Record<RoleGrowableStatKey, string> = {
  sho: 'SHO',
  pas: 'PAS',
  cro: 'CRO',
  dri: 'DRI',
  aer: 'AER',
  def: 'DEF',
  pac: 'PAC',
  phy: 'PHY',
  iq: 'IQ',
  gk_div: 'DIV',
  gk_han: 'HAN',
  gk_ref: 'REF',
  gk_kic: 'KIC',
  gk_pos: 'POS',
};

type GoalkeeperGrowableKey = 'gk_div' | 'gk_han' | 'gk_ref' | 'gk_kic' | 'gk_pos';

function isGoalkeeperGrowableKey(key: RoleGrowableStatKey): key is GoalkeeperGrowableKey {
  return (
    key === 'gk_div' ||
    key === 'gk_han' ||
    key === 'gk_ref' ||
    key === 'gk_kic' ||
    key === 'gk_pos'
  );
}

/** v12.41.0: reads any role-growable stat, including keeper skills in `attrs.gk`. */
export function readRoleGrowableAttr(attrs: PlayerAttributes, key: RoleGrowableStatKey): number {
  if (isGoalkeeperGrowableKey(key)) {
    const gk = attrs.gk;
    if (!gk) return attrs.def;
    return gk[key.slice(3) as 'div' | 'han' | 'ref' | 'kic' | 'pos'];
  }
  return readFieldAttr(attrs, key);
}

/** v12.41.0: returns a copy of `attrs` with one role-growable stat set to `value`. */
function withRoleGrowableAttr(
  attrs: PlayerAttributes,
  key: RoleGrowableStatKey,
  value: number,
): PlayerAttributes {
  if (isGoalkeeperGrowableKey(key)) {
    if (!attrs.gk) return attrs;
    const sub = key.slice(3) as 'div' | 'han' | 'ref' | 'kic' | 'pos';
    return { ...attrs, gk: { ...attrs.gk, [sub]: value } };
  }
  return { ...attrs, [key]: value };
}

const FOCAL_KOREAN_LABELS: Record<FocalPointMode, string> = {
  finish: '피니시 중심축',
  playmaking: '전개 중심축',
  iso_crack: '측면 크랙 중심축',
  line_marshal: '라인 지휘 중심축',
  breakwater: '방파제 중심축',
};

const ATTACK_IMPACT_ROLES = new Set<PlayerRoleId>([
  'inside_forward',
  'line_breaker_st',
  'target_man',
  'shadow_striker',
]);

const CREATOR_IMPACT_ROLES = new Set<PlayerRoleId>([
  'regista',
  'mezzala',
  'free_roam_10',
  'touchline_winger',
  'false_nine',
  'box_to_box',
]);

const DEFENSIVE_ROLES = new Set<PlayerRoleId>([
  'overlapping_wb',
  'inverted_fb',
  'ball_playing_cb',
  'covering_stopper',
  'tuck_in_fb',
  'ball_winner_anchor',
  'sweeper_keeper',
  'line_shot_stopper',
]);

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

export function createEmptyRoleDevelopmentState(): PlayerRoleDevelopmentState {
  return {
    progress: 0,
    seasonStatGains: 0,
    seasonStatGainsByKey: {},
    careerStatGains: 0,
    seasonOvrGain: 0,
    unlockedPlaystylesCount: 0,
    unlockedPlaystyles: [],
    masteryByRole: {},
    pressureBreakthroughs: 0,
  };
}

export function createEmptyRoleMasteryEntry(): PlayerRoleMasteryEntry {
  return {
    matches: 0,
    qualityPoints: 0,
    ratingSum: 0,
    goals: 0,
    assists: 0,
    cleanSheets: 0,
    momCount: 0,
    highRating75Count: 0,
    highRating74Count: 0,
    highRating73Count: 0,
  };
}

/**
 * Normalizes a potentially missing or legacy `player.roleDev` object safely (100% backward compatible).
 */
export function normalizePlayerRoleDev(
  raw: PlayerRoleDevelopmentState | null | undefined,
): PlayerRoleDevelopmentState {
  if (!raw) return createEmptyRoleDevelopmentState();
  const masteryCopy: PlayerRoleDevelopmentState['masteryByRole'] = {};
  if (raw.masteryByRole && typeof raw.masteryByRole === 'object') {
    for (const [k, v] of Object.entries(raw.masteryByRole)) {
      if (!v) continue;
      masteryCopy[k as PlayerRoleId] = {
        matches: Math.max(0, Math.floor(v.matches ?? 0)),
        qualityPoints: Math.max(0, round2(v.qualityPoints ?? 0)),
        ratingSum: Math.max(0, round2(v.ratingSum ?? 0)),
        goals: Math.max(0, Math.floor(v.goals ?? 0)),
        assists: Math.max(0, Math.floor(v.assists ?? 0)),
        cleanSheets: Math.max(0, Math.floor(v.cleanSheets ?? 0)),
        momCount: Math.max(0, Math.floor(v.momCount ?? 0)),
        highRating75Count: Math.max(0, Math.floor(v.highRating75Count ?? 0)),
        highRating74Count: Math.max(0, Math.floor(v.highRating74Count ?? 0)),
        highRating73Count: Math.max(0, Math.floor(v.highRating73Count ?? 0)),
      };
    }
  }
  return {
    progress: Number.isFinite(raw.progress) ? Math.max(0, round2(raw.progress)) : 0,
    seasonStatGains: Math.max(0, Math.floor(raw.seasonStatGains ?? 0)),
    seasonStatGainsByKey: { ...raw.seasonStatGainsByKey },
    careerStatGains: Math.max(0, Math.floor(raw.careerStatGains ?? 0)),
    seasonOvrGain: Math.max(0, Math.floor(raw.seasonOvrGain ?? 0)),
    unlockedPlaystylesCount: Math.max(0, Math.floor(raw.unlockedPlaystylesCount ?? 0)),
    unlockedPlaystyles: Array.isArray(raw.unlockedPlaystyles)
      ? [...raw.unlockedPlaystyles]
      : [],
    masteryByRole: masteryCopy,
    pressureBreakthroughs: Math.max(0, Math.floor(raw.pressureBreakthroughs ?? 0)),
  };
}

/**
 * Resets per-season role growth caps at new season kickoff while strictly preserving
 * dynasty cumulative caps (`careerStatGains <= 6`, `unlockedPlaystylesCount <= 1`) and mastery history.
 */
export function resetRoleDevForNewSeason(player: Player): Player {
  if (!player.roleDev) return player;
  const norm = normalizePlayerRoleDev(player.roleDev);
  return {
    ...player,
    roleDev: {
      ...norm,
      seasonStatGains: 0,
      seasonStatGainsByKey: {},
      seasonOvrGain: 0,
    },
  };
}

// ============================================================================
// 1. AGE-OPEN GROWTH BRACKET & RATE CLASSIFICATION
// ============================================================================

export interface RoleGrowthBracketInfo {
  bracket: RoleGrowthBracket;
  badgeLabel: '유망주' | '전성기 도약' | '늦게 핀 꽃' | '완성형';
  baseRate: number;
  bloomFormRate: number;
  canGrowStats: boolean;
  canUnlockPlaystyle: boolean;
}

export function classifyRoleGrowthBracket(player: Player): RoleGrowthBracketInfo {
  const age = getPlayerAge(player);
  if (
    player.isLegend ||
    age > ROLE_DEV_MAX_ELIGIBLE_AGE ||
    player.ovr > ROLE_DEV_MAX_ELIGIBLE_OVR ||
    player.isRetiringThisSeason
  ) {
    return {
      bracket: 'complete',
      badgeLabel: '완성형',
      baseRate: 0,
      bloomFormRate: 0,
      canGrowStats: false,
      canUnlockPlaystyle: false,
    };
  }

  if (age <= 21) {
    const rate = isHomegrownYouthPlayer(player) ? 1.2 : 1.0;
    return {
      bracket: 'youth',
      badgeLabel: '유망주',
      baseRate: rate,
      bloomFormRate: rate,
      canGrowStats: true,
      canUnlockPlaystyle: true,
    };
  }

  if (age <= 26) {
    if (player.ovr <= 84) {
      return {
        bracket: 'prime_entry',
        badgeLabel: '전성기 도약',
        baseRate: 0.72,
        bloomFormRate: 0.72,
        canGrowStats: true,
        canUnlockPlaystyle: true,
      };
    }
    if (player.ovr <= 86) {
      return {
        bracket: 'prime_entry',
        badgeLabel: '전성기 도약',
        baseRate: 0.45,
        bloomFormRate: 0.45,
        canGrowStats: true,
        canUnlockPlaystyle: true,
      };
    }
    // 22..26 & OVR 87: no extra sub-stat growth, still eligible for playstyle mastery
    return {
      bracket: 'complete',
      badgeLabel: '완성형',
      baseRate: 0,
      bloomFormRate: 0,
      canGrowStats: false,
      canUnlockPlaystyle: true,
    };
  }

  // 27..29 Late Bloomer bracket
  if (player.ovr <= 84) {
    return {
      bracket: 'late_bloomer',
      badgeLabel: '늦게 핀 꽃',
      baseRate: 0.45,
      bloomFormRate: 0.68,
      canGrowStats: true,
      canUnlockPlaystyle: true,
    };
  }

  // 27..29 & OVR 85..87: no extra sub-stat growth, still eligible for playstyle mastery
  return {
    bracket: 'complete',
    badgeLabel: '완성형',
    baseRate: 0,
    bloomFormRate: 0,
    canGrowStats: false,
    canUnlockPlaystyle: true,
  };
}

/**
 * Returns the ordered priority list of growable sub-stats for a player's current role/focal assignment.
 */
export function getAssignedRoleGrowthStats(
  roleId?: PlayerRoleId | null,
  focalMode?: FocalPointMode | null,
): RoleGrowableStatKey[] {
  const out: RoleGrowableStatKey[] = [];
  if (roleId) {
    for (const k of ROLE_KEY_GROWTH_STATS[roleId]) {
      if (!out.includes(k)) out.push(k);
    }
  }
  if (focalMode) {
    for (const k of FOCAL_KEY_GROWTH_STATS[focalMode]) {
      if (!out.includes(k)) out.push(k);
    }
  }
  return out;
}

/**
 * v12.84.0 the growth keys a player can really take: a keeper grows keeper skills (never outfield
 * DEF through the line commander axis), an outfielder never grows keeper skills.
 */
export function filterGrowthKeysForPlayer(
  player: Pick<Player, 'position'>,
  keys: readonly RoleGrowableStatKey[],
): RoleGrowableStatKey[] {
  const keeper = player.position === 'GK';
  return keys.filter((k) => (keeper ? k !== 'def' : !isGoalkeeperGrowableKey(k)));
}

/**
 * Returns the key sub-stats for a player from a PlayerTacticsConfig (used by youthMatchExp integration).
 */
export function getPlayerAssignedRoleKeyStats(
  playerTactics: PlayerTacticsConfig | null | undefined,
  playerId: string,
): RoleGrowableStatKey[] {
  if (!playerTactics) return [];
  const roleId =
    playerTactics.individualRoles.find((r) => r.playerId === playerId)?.roleId ?? null;
  const focalMode =
    playerTactics.focalPoint?.playerId === playerId
      ? playerTactics.focalPoint.mode
      : null;
  return getAssignedRoleGrowthStats(roleId, focalMode);
}

// ============================================================================
// 2. PERFORMANCE-GATED 3-GATE PLAYSTYLE MASTERY EVALUATOR
// ============================================================================

export interface RoleMasteryProgressSummary {
  roleId: PlayerRoleId;
  targetPlaystyleId: PlaystyleId;
  targetPlaystyleName: string;
  eligible: boolean;
  alreadyOwned: boolean;
  blockedReason: string | null;
  matches: number;
  minMatches: number;
  qualityPoints: number;
  qualityTarget: number;
  avgRating: number;
  minAvgRating: number;
  impactCurrent: number;
  impactTarget: number;
  impactLabel: string;
  gateAPassed: boolean;
  gateBPassed: boolean;
  gateCPassed: boolean;
  allGatesPassed: boolean;
}

export function evaluateRoleMasteryProgress(
  player: Player,
  roleId: PlayerRoleId,
): RoleMasteryProgressSummary {
  const targetPlaystyleId = ROLE_UNLOCK_PLAYSTYLE_MAP[roleId];
  const targetPlaystyleName =
    PLAYSTYLES[targetPlaystyleId]?.shortName ??
    PLAYSTYLES[targetPlaystyleId]?.name ??
    targetPlaystyleId;
  const bracket = classifyRoleGrowthBracket(player);
  const dev = normalizePlayerRoleDev(player.roleDev);
  const entry = dev.masteryByRole[roleId] ?? createEmptyRoleMasteryEntry();
  const age = getPlayerAge(player);
  const qualityTarget =
    age <= 21 ? ROLE_MASTERY_POINTS_TARGET_YOUTH : ROLE_MASTERY_POINTS_TARGET;

  const alreadyOwned = player.playstyles.includes(targetPlaystyleId);
  let blockedReason: string | null = null;
  if (alreadyOwned) {
    blockedReason = '보유 중';
  } else if (!bracket.canUnlockPlaystyle) {
    blockedReason = '완성형 · 새 스타일 없음';
  } else if (dev.unlockedPlaystylesCount >= ROLE_DEV_MAX_UNLOCKED_PLAYSTYLES) {
    blockedReason = '통산 1개 이미 얻음';
  } else if (player.playstyles.length >= ROLE_DEV_MAX_PLAYSTYLES_PER_PLAYER) {
    blockedReason = '스타일 3개로 꽉 참';
  }

  const eligible = blockedReason === null;
  const avgRating =
    entry.matches > 0 ? round2(entry.ratingSum / entry.matches) : 0;

  const gateAPassed =
    entry.matches >= ROLE_MASTERY_MIN_MATCHES &&
    entry.qualityPoints >= qualityTarget - 0.001;
  const gateBPassed =
    entry.matches >= ROLE_MASTERY_MIN_MATCHES &&
    avgRating >= ROLE_MASTERY_MIN_AVG_RATING - 0.0001;

  const ga = entry.goals + entry.assists;
  let gateCPassed = false;
  let impactCurrent = 0;
  let impactTarget = 6;
  let impactLabel = '';

  if (ATTACK_IMPACT_ROLES.has(roleId)) {
    const gaRatio = ga / 8;
    const hrRatio = entry.highRating75Count / 5;
    gateCPassed = ga >= 8 || entry.highRating75Count >= 5;
    if (gaRatio >= hrRatio) {
      impactCurrent = ga;
      impactTarget = 8;
      impactLabel = `공격포인트 ${ga}/8`;
    } else {
      impactCurrent = entry.highRating75Count;
      impactTarget = 5;
      impactLabel = `7.5+ ${entry.highRating75Count}/5`;
    }
  } else if (CREATOR_IMPACT_ROLES.has(roleId)) {
    const gaRatio = ga / 6;
    const hrRatio = entry.highRating74Count / 6;
    const momRatio = entry.momCount / 2;
    gateCPassed = ga >= 6 || entry.highRating74Count >= 6 || entry.momCount >= 2;
    if (momRatio >= gaRatio && momRatio >= hrRatio && entry.momCount > 0) {
      impactCurrent = entry.momCount;
      impactTarget = 2;
      impactLabel = `MOM ${entry.momCount}/2`;
    } else if (gaRatio >= hrRatio) {
      impactCurrent = ga;
      impactTarget = 6;
      impactLabel = `공격포인트 ${ga}/6`;
    } else {
      impactCurrent = entry.highRating74Count;
      impactTarget = 6;
      impactLabel = `7.4+ ${entry.highRating74Count}/6`;
    }
  } else {
    // Defensive / buildup / wingback group
    const csRatio = entry.cleanSheets / 5;
    const hrRatio = entry.highRating73Count / 6;
    const wbGaRatio = roleId === 'overlapping_wb' ? ga / 4 : -1;
    gateCPassed =
      entry.cleanSheets >= 5 ||
      entry.highRating73Count >= 6 ||
      (roleId === 'overlapping_wb' && ga >= 4);
    if (wbGaRatio >= csRatio && wbGaRatio >= hrRatio && roleId === 'overlapping_wb') {
      impactCurrent = ga;
      impactTarget = 4;
      impactLabel = `공격포인트 ${ga}/4`;
    } else if (csRatio >= hrRatio) {
      impactCurrent = entry.cleanSheets;
      impactTarget = 5;
      impactLabel = `무실점 ${entry.cleanSheets}/5`;
    } else {
      impactCurrent = entry.highRating73Count;
      impactTarget = 6;
      impactLabel = `7.3+ ${entry.highRating73Count}/6`;
    }
  }

  return {
    roleId,
    targetPlaystyleId,
    targetPlaystyleName,
    eligible,
    alreadyOwned,
    blockedReason,
    matches: entry.matches,
    minMatches: ROLE_MASTERY_MIN_MATCHES,
    qualityPoints: round2(entry.qualityPoints),
    qualityTarget,
    avgRating,
    minAvgRating: ROLE_MASTERY_MIN_AVG_RATING,
    impactCurrent,
    impactTarget,
    impactLabel,
    gateAPassed,
    gateBPassed,
    gateCPassed,
    allGatesPassed: eligible && gateAPassed && gateBPassed && gateCPassed,
  };
}

/**
 * Helper for UI: returns next stat growth progress % and target stat code label.
 */
export function getRoleStatProgressSummary(
  player: Player,
  roleId?: PlayerRoleId | null,
  focalMode?: FocalPointMode | null,
): {
  bracket: RoleGrowthBracketInfo;
  progressPct: number;
  targetStatsLabel: string;
  seasonStatGains: number;
  careerStatGains: number;
  cappedReason: string | null;
} {
  const bracket = classifyRoleGrowthBracket(player);
  const dev = normalizePlayerRoleDev(player.roleDev);
  const keys = filterGrowthKeysForPlayer(player, getAssignedRoleGrowthStats(roleId, focalMode));
  const targetStatsLabel =
    keys.length > 0
      ? keys.slice(0, 2).map((k) => STAT_SHORT_LABELS[k]).join('/')
      : '핵심';

  let cappedReason: string | null = null;
  if (!bracket.canGrowStats) {
    cappedReason = '완성형 · 더 오르지 않음';
  } else if (dev.careerStatGains >= ROLE_DEV_CAREER_STAT_CAP) {
    cappedReason = `왕조 전체 상한 (${dev.careerStatGains}/${ROLE_DEV_CAREER_STAT_CAP})`;
  } else if (dev.seasonStatGains >= ROLE_DEV_SEASON_STAT_CAP) {
    cappedReason = `이번 시즌 상한 (${dev.seasonStatGains}/${ROLE_DEV_SEASON_STAT_CAP})`;
  }

  const progressPct = cappedReason
    ? 100
    : Math.min(99, Math.round((dev.progress / ROLE_DEV_PROGRESS_THRESHOLD) * 100));

  return {
    bracket,
    progressPct,
    targetStatsLabel,
    seasonStatGains: dev.seasonStatGains,
    careerStatGains: dev.careerStatGains,
    cappedReason,
  };
}

// ============================================================================
// 3. POST-MATCH ROLE FAMILIARITY & DEVELOPMENT PROCESSOR
// ============================================================================

export function computeMasteryQualityDelta(rating: number, isMom: boolean): number {
  if (rating >= 7.7 || isMom) return 1.8;
  if (rating >= 7.2) return 1.2;
  if (rating >= 6.8) return 0.7;
  if (rating >= 6.3) return 0;
  return -0.5;
}

function pickNextGrowableKeyStat(
  player: Player,
  attrs: PlayerAttributes,
  candidateKeys: readonly RoleGrowableStatKey[],
  dev: PlayerRoleDevelopmentState,
): RoleGrowableStatKey | null {
  const potCap = getPlayerPotentialCap(player);
  const statCeiling = Math.min(96, potCap + 4);
  let bestKey: RoleGrowableStatKey | null = null;
  let bestVal = Infinity;

  for (const key of candidateKeys) {
    const seasonSingle = dev.seasonStatGainsByKey[key] ?? 0;
    if (seasonSingle >= ROLE_DEV_SEASON_SINGLE_STAT_CAP) continue;
    if (isGoalkeeperGrowableKey(key) && !attrs.gk) continue;
    // v12.84.0 a keeper commanding the line grows his keeper skills, not outfield DEF
    if (key === 'def' && player.position === 'GK') continue;
    const currentVal = readRoleGrowableAttr(attrs, key);
    if (currentVal >= statCeiling) continue;
    const pickVal = key === 'iq' ? currentVal + ROLE_IQ_PICK_HANDICAP : currentVal;
    if (pickVal < bestVal) {
      bestVal = pickVal;
      bestKey = key;
    }
  }
  return bestKey;
}

export interface ComputePostMatchRoleGrowthParams {
  starters: readonly (Player | null)[];
  bench: readonly (Player | null)[];
  formation: FormationId;
  tactic: TacticId;
  managerTraitId: ManagerTraitId | null;
  playerTactics: PlayerTacticsConfig | null | undefined;
  roleFamiliarity?: RoleFamiliarityMap | null;
  starterIds: ReadonlySet<string>;
  minutesByPlayerId: Record<string, number>;
  ratingsByPlayerId: Record<string, number>;
  goalsByPlayerId: Record<string, number>;
  assistsByPlayerId: Record<string, number>;
  momPlayerId: string | null;
  cleanSheet: boolean;
  round: number;
  competition: 'league' | 'cup' | 'ucl';
  opponentAvgOvr?: number;
  opponentRank?: number;
  /** v12.43.0: 성장 기록 스탬프용 시즌 번호 (생략 시 1) */
  seasonNumber?: number;
  /** v12.43.0: 성장 기록 정렬용 유저 통산 경기 순번 (컵·UCL 포함) */
  matchIndex?: number;
}

export interface ComputePostMatchRoleGrowthResult {
  starters: (Player | null)[];
  bench: (Player | null)[];
  updatedPlayersById: Record<string, Player>;
  nextRoleFamiliarity: RoleFamiliarityMap;
  moraleDeltaByPlayerId: Record<string, number>;
  statGains: PostMatchRoleStatGainItem[];
  pressureEvents: PostMatchPressureEventItem[];
  playstyleUnlocks: PostMatchPlaystyleUnlockItem[];
  report: PostMatchTacticsGrowthReport | null;
  changed: boolean;
}

/**
 * Processes all post-match player-centric tactical progressions cleanly on cloned instances:
 * 1) Tactical role familiarity progression (75% -> 100% in 3 starts)
 * 2) Age-open role-specialized sub-stat development (Youth / Prime Entry / Late Bloomer)
 *    with strict 4-layer anti-inflation caps (+3/season, +2/stat, +6/career, +1 non-youth OVR, <=potentialCap, OVR 88+/30+ blocked)
 * 3) High-pressure big-match breakthrough (+45% exp) vs strain (morale -1)
 * 4) Performance-gated 3-gate permanent playstyle unlock (never unlocked by raw appearances alone)
 * NEVER mutates input players or static player DB!
 */
export function computePostMatchRoleGrowth(
  params: ComputePostMatchRoleGrowthParams,
): ComputePostMatchRoleGrowthResult {
  const {
    starters,
    bench,
    formation,
    tactic,
    managerTraitId,
    playerTactics,
    roleFamiliarity,
    starterIds,
    minutesByPlayerId,
    ratingsByPlayerId,
    goalsByPlayerId,
    assistsByPlayerId,
    momPlayerId,
    cleanSheet,
    round,
    competition,
    opponentAvgOvr = 80,
    opponentRank,
    seasonNumber = 1,
    matchIndex,
  } = params;

  const nextRoleFamiliarity: RoleFamiliarityMap = { ...roleFamiliarity };

  if (!hasActiveOnPitchTactics(playerTactics) || !playerTactics) {
    return {
      starters: [...starters],
      bench: [...bench],
      updatedPlayersById: {},
      nextRoleFamiliarity,
      moraleDeltaByPlayerId: {},
      statGains: [],
      pressureEvents: [],
      playstyleUnlocks: [],
      report: null,
      changed: false,
    };
  }

  const tripleFit = evaluateTacticFormationRoleFit({
    starters,
    formation,
    tactic,
    playerTactics,
    roleFamiliarity: nextRoleFamiliarity,
  });

  const formCfg = FORMATIONS[formation] ?? FORMATIONS['4-3-3'];
  const roleByPlayerId = new Map<string, PlayerRoleId>();
  for (const r of playerTactics.individualRoles) {
    roleByPlayerId.set(r.playerId, r.roleId);
  }
  const focal = playerTactics.focalPoint;

  const updatedPlayersById: Record<string, Player> = {};
  const moraleDeltaByPlayerId: Record<string, number> = {};
  const statGains: PostMatchRoleStatGainItem[] = [];
  const pressureEvents: PostMatchPressureEventItem[] = [];
  const playstyleUnlocks: PostMatchPlaystyleUnlockItem[] = [];
  let changed = false;

  const processPlayer = (player: Player | null, slotIndex: number | null): Player | null => {
    if (!player) return player;
    const assignedRole = roleByPlayerId.get(player.id) ?? null;
    const assignedFocalMode =
      focal && focal.playerId === player.id ? focal.mode : null;
    if (!assignedRole && !assignedFocalMode) return player;

    const mins = minutesByPlayerId[player.id] ?? 0;
    const isStarter = starterIds.has(player.id);
    if (!isStarter && mins <= 0) return player;

    const rating = ratingsByPlayerId[player.id] ?? 6.7;
    const goals = goalsByPlayerId[player.id] ?? 0;
    const assists = assistsByPlayerId[player.id] ?? 0;
    const isMom = momPlayerId === player.id;

    // 1) Update Tactical Role Familiarity (0..100%) — applies to ALL ages/OVRs/classics!
    const famGain = isStarter
      ? rating >= 7.2
        ? ROLE_FAMILIARITY_GAIN_STARTER_HIGH
        : rating < 6.5
          ? ROLE_FAMILIARITY_GAIN_STARTER_LOW
          : ROLE_FAMILIARITY_GAIN_STARTER_BASE
      : ROLE_FAMILIARITY_GAIN_SUB;

    if (assignedRole) {
      const key = getRoleFamiliarityKey(player.id, assignedRole);
      const cur = getRoleFamiliarityPct(nextRoleFamiliarity, player.id, assignedRole);
      nextRoleFamiliarity[key] = Math.min(ROLE_FAMILIARITY_MAX, cur + famGain);
    }
    if (assignedFocalMode) {
      const key = getFocalFamiliarityKey(player.id, assignedFocalMode);
      const cur = getFocalFamiliarityPct(nextRoleFamiliarity, player.id, assignedFocalMode);
      nextRoleFamiliarity[key] = Math.min(ROLE_FAMILIARITY_MAX, cur + famGain);
    }

    // Role growth & playstyle mastery require starting the match
    if (!isStarter) return player;

    const subPos =
      slotIndex !== null && formCfg.slots[slotIndex]
        ? formCfg.slots[slotIndex].subPosition
        : getPrimaryPosition(player);

    const roleSuit = assignedRole
      ? evaluatePlayerRoleSuitability(player, subPos, assignedRole, managerTraitId)
      : null;
    const focalSuit = assignedFocalMode
      ? evaluateFocalPointSuitability(player, subPos, assignedFocalMode, managerTraitId)
      : null;
    const effectiveSuitScore = Math.min(
      roleSuit?.score ?? 100,
      focalSuit?.score ?? 100,
    );
    const primaryRoleLabel = assignedRole
      ? PLAYER_ROLE_DEFINITIONS[assignedRole].shortName
      : assignedFocalMode
        ? FOCAL_KOREAN_LABELS[assignedFocalMode]
        : '역할';

    // High-pressure test check
    const pressureCtx = evaluateHighPressureRoleContext({
      player,
      suitabilityScore: effectiveSuitScore,
      starters,
      playerTactics,
      opponentAvgOvr,
      opponentRank,
      competition,
    });

    const bracket = classifyRoleGrowthBracket(player);
    let cloned: Player = {
      ...player,
      playstyles: [...player.playstyles],
      attrs: { ...getPlayerAttributes(player) },
      roleDev: normalizePlayerRoleDev(player.roleDev),
    };
    const dev = cloned.roleDev!;
    let playerModified = false;
    const growthEntries: PlayerGrowthLogEntry[] = [];

    // 2) Age-Open Role Sub-Stat Development
    if (
      bracket.canGrowStats &&
      dev.seasonStatGains < ROLE_DEV_SEASON_STAT_CAP &&
      dev.careerStatGains < ROLE_DEV_CAREER_STAT_CAP &&
      cloned.ovr <= ROLE_DEV_MAX_ELIGIBLE_OVR
    ) {
      // Late bloomer "Full Bloom Form" (0.68x) on rating 7.2+ or G/A or defensive clean sheet
      const isLateBloomHit =
        bracket.bracket === 'late_bloomer' &&
        (rating >= 7.2 ||
          goals + assists >= 1 ||
          (cleanSheet &&
            (cloned.position === 'DF' ||
              (assignedRole !== null && DEFENSIVE_ROLES.has(assignedRole)))));
      const ageRate = isLateBloomHit ? bracket.bloomFormRate : bracket.baseRate;

      const ratingMult = rating >= 7.3 ? 1.35 : rating < 6.0 ? 0.45 : 1.0;

      // Base exp: role = 1.0, focal = 1.25; dual role+focal capped at max(1.0, 1.25) + 0.25 = 1.50
      const baseExp =
        assignedRole && assignedFocalMode
          ? Math.max(1.0, 1.25) + 0.25
          : assignedFocalMode
            ? 1.25
            : 1.0;

      let expGain = baseExp * ageRate * ratingMult;

      // High-pressure risk & return
      if (pressureCtx.isHighPressureTest) {
        if (rating >= 7.0) {
          expGain *= 1.45;
          dev.pressureBreakthroughs = (dev.pressureBreakthroughs ?? 0) + 1;
          pressureEvents.push({
            playerId: cloned.id,
            playerName: cloned.name,
            roleLabel: primaryRoleLabel,
            outcome: 'breakthrough',
            rating,
            summary: `${cloned.name}(${primaryRoleLabel}), 큰 경기에서 제 몫을 했다 · 평점 ${rating.toFixed(1)} · 경험치 +45%`,
          });
        } else if (rating < 6.0) {
          moraleDeltaByPlayerId[cloned.id] = (moraleDeltaByPlayerId[cloned.id] ?? 0) - 1;
          pressureEvents.push({
            playerId: cloned.id,
            playerName: cloned.name,
            roleLabel: primaryRoleLabel,
            outcome: 'strain',
            rating,
            summary: `${cloned.name}(${primaryRoleLabel}), 큰 경기의 무게에 눌렸다 · 평점 ${rating.toFixed(1)} · 사기 -1`,
          });
        }
      }

      dev.progress = round2(dev.progress + expGain);
      playerModified = true;

      const candidateKeys = getAssignedRoleGrowthStats(assignedRole, assignedFocalMode);

      while (
        dev.progress >= ROLE_DEV_PROGRESS_THRESHOLD - 0.0001 &&
        dev.seasonStatGains < ROLE_DEV_SEASON_STAT_CAP &&
        dev.careerStatGains < ROLE_DEV_CAREER_STAT_CAP &&
        cloned.ovr <= ROLE_DEV_MAX_ELIGIBLE_OVR
      ) {
        const chosenKey = pickNextGrowableKeyStat(
          cloned,
          cloned.attrs!,
          candidateKeys,
          dev,
        );
        if (!chosenKey) {
          dev.progress = Math.min(dev.progress, ROLE_DEV_PROGRESS_THRESHOLD - 0.1);
          break;
        }

        dev.progress = Math.max(0, round2(dev.progress - ROLE_DEV_PROGRESS_THRESHOLD));
        const beforeVal = readRoleGrowableAttr(cloned.attrs!, chosenKey);
        const afterVal = beforeVal + 1;
        cloned.attrs = withRoleGrowableAttr(cloned.attrs!, chosenKey, afterVal);
        dev.seasonStatGains += 1;
        dev.seasonStatGainsByKey[chosenKey] =
          (dev.seasonStatGainsByKey[chosenKey] ?? 0) + 1;
        dev.careerStatGains += 1;

        const ovrBefore = cloned.ovr;
        let ovrAfter: number | undefined;

        // Guard 3: Non-youth OVR bump max +1/season, NEVER above potentialCap, NEVER above 87->88 stop
        // Homegrown youth shares youthMatchExp season cap (no double OVR inflation!)
        if (!isHomegrownYouthPlayer(cloned)) {
          const potCap = getPlayerPotentialCap(cloned);
          const weightedOvr = computePositionWeightedAttributeOvr(cloned, cloned.attrs);
          const qualifiesForOvrStep =
            weightedOvr > cloned.ovr ||
            (dev.seasonStatGains >= ROLE_DEV_SEASON_STAT_CAP &&
              weightedOvr >= cloned.ovr);
          if (
            qualifiesForOvrStep &&
            dev.seasonOvrGain < ROLE_DEV_NON_YOUTH_SEASON_OVR_CAP &&
            cloned.ovr < potCap &&
            cloned.ovr <= ROLE_DEV_MAX_ELIGIBLE_OVR
          ) {
            cloned = {
              ...cloned,
              ovr: cloned.ovr + 1,
              att:
                chosenKey === 'sho' || chosenKey === 'dri' || chosenKey === 'cro'
                  ? clamp(cloned.att + 1, 30, 97)
                  : cloned.att,
              mid:
                chosenKey === 'pas' || chosenKey === 'dri' || chosenKey === 'iq'
                  ? clamp(cloned.mid + 1, 35, 97)
                  : cloned.mid,
              def:
                chosenKey === 'def' ||
                chosenKey === 'aer' ||
                chosenKey === 'phy' ||
                chosenKey === 'pac' ||
                isGoalkeeperGrowableKey(chosenKey)
                  ? clamp(cloned.def + 1, 30, 97)
                  : cloned.def,
            };
            dev.seasonOvrGain += 1;
            ovrAfter = cloned.ovr;
          }
        }

        statGains.push({
          playerId: cloned.id,
          playerName: cloned.name,
          roleLabel: primaryRoleLabel,
          statKey: chosenKey,
          statLabel: STAT_SHORT_LABELS[chosenKey],
          before: beforeVal,
          after: afterVal,
          ...(ovrAfter !== undefined ? { ovrBefore, ovrAfter } : {}),
        });
        growthEntries.push(
          buildRoleStatGrowthEntry({
            playerId: cloned.id,
            season: seasonNumber,
            round,
            ...(matchIndex !== undefined ? { matchIndex } : {}),
            competition,
            roleLabel: primaryRoleLabel,
            statKey: chosenKey,
            before: beforeVal,
            after: afterVal,
            ovrBefore,
            ovrAfter: ovrAfter ?? ovrBefore,
          }),
        );
      }

      // Clamp leftover progress once seasonal/career cap is hit
      if (
        dev.seasonStatGains >= ROLE_DEV_SEASON_STAT_CAP ||
        dev.careerStatGains >= ROLE_DEV_CAREER_STAT_CAP ||
        cloned.ovr > ROLE_DEV_MAX_ELIGIBLE_OVR
      ) {
        dev.progress = Math.min(dev.progress, ROLE_DEV_PROGRESS_THRESHOLD - 0.1);
      }
    } else if (pressureCtx.isHighPressureTest && rating < 6.0) {
      // Even if stat cap reached, record high-pressure strain honestly
      moraleDeltaByPlayerId[cloned.id] = (moraleDeltaByPlayerId[cloned.id] ?? 0) - 1;
      pressureEvents.push({
        playerId: cloned.id,
        playerName: cloned.name,
        roleLabel: primaryRoleLabel,
        outcome: 'strain',
        rating,
        summary: `${cloned.name}(${primaryRoleLabel}), 큰 경기의 무게에 눌렸다 · 평점 ${rating.toFixed(1)} · 사기 -1`,
      });
    }

    // 3) Performance-Gated 3-Gate Playstyle Mastery Tracker & Unlock
    if (assignedRole) {
      const preCheck = evaluateRoleMasteryProgress(cloned, assignedRole);
      if (preCheck.eligible) {
        const prevEntry =
          dev.masteryByRole[assignedRole] ?? createEmptyRoleMasteryEntry();
        const qDelta = computeMasteryQualityDelta(rating, isMom);
        const nextEntry: PlayerRoleMasteryEntry = {
          matches: prevEntry.matches + 1,
          qualityPoints: Math.max(0, round2(prevEntry.qualityPoints + qDelta)),
          ratingSum: round2(prevEntry.ratingSum + rating),
          goals: prevEntry.goals + goals,
          assists: prevEntry.assists + assists,
          cleanSheets: prevEntry.cleanSheets + (cleanSheet ? 1 : 0),
          momCount: prevEntry.momCount + (isMom ? 1 : 0),
          highRating75Count: prevEntry.highRating75Count + (rating >= 7.5 ? 1 : 0),
          highRating74Count: prevEntry.highRating74Count + (rating >= 7.4 ? 1 : 0),
          highRating73Count: prevEntry.highRating73Count + (rating >= 7.3 ? 1 : 0),
        };
        dev.masteryByRole = {
          ...dev.masteryByRole,
          [assignedRole]: nextEntry,
        };
        playerModified = true;

        const postCheck = evaluateRoleMasteryProgress(cloned, assignedRole);
        if (postCheck.allGatesPassed) {
          const unlockedId = postCheck.targetPlaystyleId;
          cloned = {
            ...cloned,
            playstyles: [...cloned.playstyles, unlockedId],
          };
          dev.unlockedPlaystylesCount += 1;
          dev.unlockedPlaystyles = [
            ...(dev.unlockedPlaystyles ?? []),
            unlockedId,
          ];
          const headline = `${cloned.name}, ${PLAYER_ROLE_DEFINITIONS[assignedRole].shortName} 역할이 몸에 익어 「${postCheck.targetPlaystyleName}」 스타일을 얻었다!`;
          playstyleUnlocks.push({
            id: `role-ps-${competition}-r${round}-${cloned.id}-${unlockedId}`,
            playerId: cloned.id,
            playerName: cloned.name,
            roleId: assignedRole,
            roleLabel: PLAYER_ROLE_DEFINITIONS[assignedRole].shortName,
            playstyleId: unlockedId,
            playstyleName: postCheck.targetPlaystyleName,
            avgRating: postCheck.avgRating,
            matches: postCheck.matches,
            headline,
          });
          growthEntries.push(
            buildPlaystyleUnlockGrowthEntry({
              playerId: cloned.id,
              season: seasonNumber,
              round,
              ...(matchIndex !== undefined ? { matchIndex } : {}),
              competition,
              roleLabel: PLAYER_ROLE_DEFINITIONS[assignedRole].shortName,
              playstyleId: unlockedId,
              playstyleName: postCheck.targetPlaystyleName,
              avgRating: postCheck.avgRating,
            }),
          );
        }
      }
    }

    if (playerModified) {
      changed = true;
      cloned = appendPlayerGrowthLog(cloned, growthEntries);
      updatedPlayersById[cloned.id] = cloned;
      return cloned;
    }
    return player;
  };

  const nextStarters = starters.map((p, idx) => processPlayer(p, idx));
  const nextBench = bench.map((p) => processPlayer(p, null));

  const report: PostMatchTacticsGrowthReport = {
    round,
    competition,
    resonanceTone: tripleFit.tone,
    resonanceSummary: tripleFit.summaryLine,
    resonanceXgDelta: tripleFit.xgDelta,
    statGains,
    pressureEvents,
    playstyleUnlocks,
  };

  return {
    starters: changed ? nextStarters : [...starters],
    bench: changed ? nextBench : [...bench],
    updatedPlayersById,
    nextRoleFamiliarity,
    moraleDeltaByPlayerId,
    statGains,
    pressureEvents,
    playstyleUnlocks,
    report,
    changed,
  };
}
