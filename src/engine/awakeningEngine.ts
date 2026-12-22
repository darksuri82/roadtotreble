import { FORMATIONS } from '../data/formations';
import { evaluateManagerPlayerSynergy } from '../data/managerTraits';
import type { PlayerConditionMap } from '../types/condition';
import type {
  AwakeningAlertItem,
  AwakeningPremonitionAlertItem,
  AwakeningPremonitionRecord,
  FormationId,
  ManagerTraitId,
  PlayerSlotSynergy,
  StaffCoachId,
} from '../types/game';
import type { PlayerSeasonStats } from '../types/league';
import type {
  GoalkeeperAttributes,
  Player,
  PlayerAttributes,
  PlayerAwakeningRecord,
  Position,
} from '../types/player';
import {
  FIELD_ATTR_META,
  getPlayerAttributes,
  getPositionWeights,
  getPrimarySubPosition,
  GK_ATTR_META,
} from './attributeEngine';
import { evaluatePositionFit } from './positionEngine';
import { STAFF_COACH_DEV_AWAKENING_MULT, STAFF_COACH_DEV_FOCUSED_TRAINING_MULT } from './staffCoachEngine';
import { josa, josaOf } from '../utils/josa';

/**
 * Permanent Potential Breakthrough (Awakening) Engine
 *
 * Strict Balance & Integrity Rules:
 * - Era Classics (`isLegend === true`): 0% (NEVER awaken).
 * - Superstars / Top Worldclass (`baseOvr >= 88`): ultra-rare (`x0.04` = 1/25), fixed `+2` OVR cap (max 94).
 * - Focused Development (up to 2 active non-legend players, OVR <= 89):
 *   - Core Gems (`baseOvr <= 84`): 3-stage intentional arc: Designation -> Cultivation Progress & "Potential Stirring" Premonition
 *     -> High-confidence Awakening explosion on decisive performances.
 *   - Late-80s Stars (`baseOvr 85..89`): allowed in Focused Development slots, but heavily attenuated in both
 *     cultivation pace and ignition chance so breakthroughs remain rare and hard-earned.
 * - Synergy Line Threshold (`AWAKENING_FULL_SYNERGY_MIN_LINES = 4`):
 *   - 4+ connected synergy lines (`neighborBonus >= 2`) unlock full resonance.
 *   - Under 4 synergy lines (0~3 lines) are noticeably suppressed in both cultivation speed and awakening probability.
 * - Unfocused players are strongly suppressed unless delivering a historic League MVP-caliber season.
 * - Season Target Distribution: 0~3 players/season (1st x1.00, 2nd x0.78, 3rd x0.48, 4th+ x0.05).
 * - Permanent pure OVR +2..+10 growth (low-OVR <= 79 can rarely hit +9/+10 jackpot) + position-tailored sub-attribute growth
 *   applied ONLY to freshly cloned player instances — static DB is NEVER mutated.
 */
/** v12.40.0: 각성 시 IQ(판단·침착) 상승 배수 (OVR 상승폭 × 0.6, 최소 +1) */
export const AWAKENING_IQ_GAIN_MULT = 0.6;

export const AWAKENING_MIN_GAIN = 2;
export const AWAKENING_MAX_GAIN = 10;
export const AWAKENING_SUPERSTAR_OVR_THRESHOLD = 88;
export const AWAKENING_SUPERSTAR_MAX_GAIN = 2;
export const AWAKENING_SUPERSTAR_RATE_MULT = 0.04; // 1/25th of normal rate
export const AWAKENING_OVR_HARD_CAP = 94;
export const AWAKENING_MIN_SEASON_MATCH = 8;
export const AWAKENING_MIN_APPEARANCES = 6;
export const AWAKENING_SECOND_COUNT_MULT = 0.78;
export const AWAKENING_THIRD_COUNT_MULT = 0.48;
export const AWAKENING_THIRD_PLUS_MULT = 0.05; // 4th+ strong attenuation (kept exported name for backward compatibility)
export const AWAKENING_FOURTH_PLUS_MULT = AWAKENING_THIRD_PLUS_MULT;
export const AWAKENING_MAX_VALID_PER_TEAM = 4;
export const AWAKENING_BASE_ELIGIBLE_PROB = 0.0026;
export const AWAKENING_MAX_CANDIDATE_PROB = 0.044;
export const AWAKENING_LOW_OVR_MAX_CANDIDATE_PROB = 0.052;
export const AWAKENING_FULL_SYNERGY_MIN_LINES = 4;
export const MAX_FOCUSED_DEVELOPMENT_PLAYERS = 2;
export const FOCUSED_DEVELOPMENT_STANDARD_MAX_OVR = 84;
export const FOCUSED_DEVELOPMENT_MAX_OVR = 89;
export const PREMONITION_PROGRESS_THRESHOLD = 100;

/**
 * v12.64.0 — squad saturation: every awakening already earned this season slows the next one's
 * focused-development pace (1st: ×1.00, 2nd: ×0.56, 3rd: ×0.38 …). Continuous in the count, never a block.
 */
export const AWAKENING_SEASON_SATURATION = 0.8;
/** v12.64.0: overall focused-development pace (with the season carry below, awakening stays a ~1-per-season reward). */
export const AWAKENING_PACE_MULT = 0.85;
export function getAwakeningSeasonSaturationMult(awakenedThisSeason: number): number {
  const n = Number.isFinite(awakenedThisSeason) ? Math.max(0, awakenedThisSeason) : 0;
  return 1 / (1 + AWAKENING_SEASON_SATURATION * n);
}

/**
 * v12.64.0 — season carry: 25% of an unfinished development gauge (at most 30) stays with players who are
 * still at the club and have not awakened yet. Work on a player is not wiped by the summer.
 */
export const AWAKENING_SEASON_CARRY_RATIO = 0.25;
export const AWAKENING_SEASON_CARRY_CAP = 30;
export function carryAwakeningProgressIntoNewSeason(
  prev: Record<string, number> | undefined,
  squad: readonly (Pick<Player, 'id' | 'awakening'> | null | undefined)[],
): Record<string, number> {
  const out: Record<string, number> = {};
  if (!prev) return out;
  for (const p of squad) {
    if (!p || p.awakening) continue;
    const v = prev[p.id];
    if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) continue;
    const carried = Math.round(Math.min(AWAKENING_SEASON_CARRY_CAP, v * AWAKENING_SEASON_CARRY_RATIO) * 100) / 100;
    if (carried > 0) out[p.id] = carried;
  }
  return out;
}
/**
 * v12.43.0: 집중 육성 페이스 소폭 절제(~15% 감속) — 3박자 풀 공명 `1.18 → 0.98`
 * (일반 약 26~33경기 · 성골 유스 약 20~26경기). 점화 확률·`+OVR` 보상 폭은 그대로.
 */
export const FOCUSED_DEV_FULL_RESONANCE_TIER_MULT = 0.98;
/** v12.43.0: 2박자 균형 페어 기준 배율(`0.52 → 0.45`, ~14% 감속) — 페어 A·B 기본값 */
export const FOCUSED_DEV_BALANCED_PAIR_TIER_MULT = 0.45;
/** 성골 유스 집중 육성 가속 `×1.30` (화면 표기 "훈련 +30%") — v12.43.0 전체 감속 후에도 일반 대비 비율 유지 */
export const HOMEGROWN_FOCUSED_DEV_ACCEL_MULT = 1.3;
export const HOMEGROWN_FOCUSED_DEV_ACCEL_PCT = Math.round((HOMEGROWN_FOCUSED_DEV_ACCEL_MULT - 1) * 100);
/**
 * v12.91.0: 화면에 적는 '꿈틀까지 걸리는 경기 수' (제자리 선발 65분 이상). 훈련장·가이드북·튜토리얼·유스 가이드가 모두 이 값을 쓴다.
 * 위 배율 × `AWAKENING_PACE_MULT` 에서 나온 범위라, 배율을 바꾸면 함께 고친다(v1291Round2Words 가 대조한다).
 */
export const AWAKENING_PACE_MATCHES = {
  full: '30~38',
  pair: '66~89',
  homegrownFull: '24~31',
  homegrownPair: '47~65',
} as const;

/**
 * Returns connected synergy line count for a slot. Falls back to `neighborBonus`
 * thresholds (2 lines -> +1, 4 lines -> +2, 8 lines -> +3) when `lineCount` is omitted.
 */
export function getEffectiveSynergyLineCount(
  slotSynergy?: PlayerSlotSynergy | null,
): number {
  if (!slotSynergy) return 0;
  if (
    typeof slotSynergy.lineCount === 'number' &&
    Number.isFinite(slotSynergy.lineCount)
  ) {
    return Math.max(0, Math.floor(slotSynergy.lineCount));
  }
  if (slotSynergy.neighborBonus >= 3) return 8;
  if (slotSynergy.neighborBonus >= 2) return 4;
  if (slotSynergy.neighborBonus === 1) return 2;
  return 0;
}

export function isEligibleForFocusedDevelopment(
  player:
    | Pick<Player, 'id' | 'ovr' | 'isLegend' | 'awakening' | 'awakeningSpent'>
    | null
    | undefined,
  existingAwakenedPlayers?: Record<string, PlayerAwakeningRecord>,
): boolean {
  if (!player) return false;
  return (
    !player.isLegend &&
    !player.awakening &&
    !player.awakeningSpent &&
    !existingAwakenedPlayers?.[player.id] &&
    player.ovr <= FOCUSED_DEVELOPMENT_MAX_OVR
  );
}

export interface FocusedDevConditionSummary {
  isStarter: boolean;
  isNaturalPos: boolean;
  hasManagerFit: boolean;
  neighborBonus: number;
  lineCount: number;
  hasStrongSynergy: boolean;
  hasAnySynergy: boolean;
  hasCoachBoost: boolean;
  /** True for late-80s (OVR 85..89) stars placed in Focused Development (heavily attenuated pace & odds) */
  isHighOvrHardMode: boolean;
  /** True when the player is a Story Mode narrative focus star (eased OVR 85-89 & 2-line synergy gate) */
  isStoryFocusResonance?: boolean;
  /** Number of core conditions met out of 3: natural pos, manager fit, neighbor synergy >= 4 lines (+2) */
  metCoreCount: number;
  /** True if player has enough support conditions to cross from 95% -> Premonition (100%) */
  canReachPremonition: boolean;
  /** Human-readable pace label for the Training Ground UI */
  paceLabel:
    | '육성 아주 빠름'
    | '육성 보통'
    | '육성 느림 · 시너지 4선 권장'
    | 'OVR이 높아 육성 느림'
    | '육성 거의 안 됨'
    | '스토리 공명 · 빠름'
    | '스토리 공명 · 보통'
    | '스토리 공명 · 시너지 부족'
    | '벤치 대기';
  paceTone: 'emerald' | 'sky' | 'amber' | 'slate';
}

export function evaluateFocusedDevConditionStatus(params: {
  player: Player;
  slotIndex: number | null; // null if on bench
  formation: FormationId;
  slotSynergy?: PlayerSlotSynergy | null;
  managerTraitId: ManagerTraitId | null;
  staffCoachId?: StaffCoachId | null;
  seasonAvgRating?: number;
  isStoryFocus?: boolean;
}): FocusedDevConditionSummary {
  const {
    player,
    slotIndex,
    formation,
    slotSynergy,
    managerTraitId,
    staffCoachId,
    seasonAvgRating = 0,
    isStoryFocus = false,
  } = params;

  const isStarter = slotIndex !== null && slotIndex >= 0;
  let isNaturalPos = false;
  if (isStarter) {
    const fCfg = FORMATIONS[formation] ?? FORMATIONS['4-3-3'];
    const slot = fCfg.slots[slotIndex];
    if (slot) {
      const fit = evaluatePositionFit(
        player,
        slot.subPosition,
        managerTraitId,
        slot.alternateSubPositions,
      );
      isNaturalPos = fit.penalty === 0;
    }
  }

  const hasManagerFit = evaluateManagerPlayerSynergy(player, managerTraitId).isMatch;
  const neighborBonus = isStarter ? (slotSynergy?.neighborBonus ?? 0) : 0;
  const lineCount = isStarter ? getEffectiveSynergyLineCount(slotSynergy) : 0;
  const hasAnySynergy = lineCount >= 2;
  const hasStrongSynergy = lineCount >= AWAKENING_FULL_SYNERGY_MIN_LINES;
  const hasCoachBoost = staffCoachId === 'sys_potential_dev';
  const isHighOvrHardMode =
    !isStoryFocus && player.ovr > FOCUSED_DEVELOPMENT_STANDARD_MAX_OVR;

  const metCoreCount =
    (isNaturalPos ? 1 : 0) +
    (hasManagerFit ? 1 : 0) +
    (hasStrongSynergy || (isStoryFocus && hasAnySynergy) ? 1 : 0);

  const ovrOffset =
    player.ovr <= 77 ? 0.45 : player.ovr <= 80 ? 0.3 : player.ovr <= 83 ? 0.15 : 0;
  const seasonAdjAvg = seasonAvgRating > 0 ? seasonAvgRating + ovrOffset * 0.7 : 0;

  const canReachPremonition = isStoryFocus
    ? isNaturalPos && (hasAnySynergy || hasManagerFit || seasonAdjAvg >= 7.3)
    : player.ovr >= AWAKENING_SUPERSTAR_OVR_THRESHOLD
      ? isNaturalPos && hasStrongSynergy && hasManagerFit && seasonAdjAvg >= 7.75
      : isHighOvrHardMode
        ? isNaturalPos && hasStrongSynergy && (hasManagerFit || seasonAdjAvg >= 7.6)
        : isNaturalPos && (hasStrongSynergy || hasManagerFit);

  if (!isStarter) {
    return {
      isStarter: false,
      isNaturalPos: false,
      hasManagerFit,
      neighborBonus: 0,
      lineCount: 0,
      hasStrongSynergy: false,
      hasAnySynergy: false,
      hasCoachBoost,
      isHighOvrHardMode,
      isStoryFocusResonance: isStoryFocus,
      metCoreCount: hasManagerFit ? 1 : 0,
      canReachPremonition: false,
      paceLabel: '벤치 대기',
      paceTone: 'slate',
    };
  }

  if (isStoryFocus) {
    if (isNaturalPos && (hasStrongSynergy || (hasManagerFit && hasAnySynergy))) {
      return {
        isStarter: true,
        isNaturalPos,
        hasManagerFit,
        neighborBonus,
        lineCount,
        hasStrongSynergy,
        hasAnySynergy,
        hasCoachBoost,
        isHighOvrHardMode: false,
        isStoryFocusResonance: true,
        metCoreCount,
        canReachPremonition,
        paceLabel: '스토리 공명 · 빠름',
        paceTone: 'emerald',
      };
    }
    if (isNaturalPos && (hasAnySynergy || hasManagerFit)) {
      return {
        isStarter: true,
        isNaturalPos,
        hasManagerFit,
        neighborBonus,
        lineCount,
        hasStrongSynergy,
        hasAnySynergy,
        hasCoachBoost,
        isHighOvrHardMode: false,
        isStoryFocusResonance: true,
        metCoreCount,
        canReachPremonition,
        paceLabel: '스토리 공명 · 보통',
        paceTone: 'sky',
      };
    }
    return {
      isStarter: true,
      isNaturalPos,
      hasManagerFit,
      neighborBonus,
      lineCount,
      hasStrongSynergy,
      hasAnySynergy,
      hasCoachBoost,
      isHighOvrHardMode: false,
      isStoryFocusResonance: true,
      metCoreCount,
      canReachPremonition,
      paceLabel: '스토리 공명 · 시너지 부족',
      paceTone: 'amber',
    };
  }

  if (player.ovr >= AWAKENING_SUPERSTAR_OVR_THRESHOLD) {
    return {
      isStarter: true,
      isNaturalPos,
      hasManagerFit,
      neighborBonus,
      lineCount,
      hasStrongSynergy,
      hasAnySynergy,
      hasCoachBoost,
      isHighOvrHardMode: true,
      metCoreCount,
      canReachPremonition,
      paceLabel: '육성 거의 안 됨',
      paceTone: 'amber',
    };
  }

  if (isHighOvrHardMode) {
    return {
      isStarter: true,
      isNaturalPos,
      hasManagerFit,
      neighborBonus,
      lineCount,
      hasStrongSynergy,
      hasAnySynergy,
      hasCoachBoost,
      isHighOvrHardMode: true,
      metCoreCount,
      canReachPremonition,
      paceLabel: 'OVR이 높아 육성 느림',
      paceTone: 'amber',
    };
  }

  if (isNaturalPos && hasManagerFit && hasStrongSynergy) {
    return {
      isStarter: true,
      isNaturalPos,
      hasManagerFit,
      neighborBonus,
      lineCount,
      hasStrongSynergy,
      hasAnySynergy,
      hasCoachBoost,
      isHighOvrHardMode: false,
      metCoreCount,
      canReachPremonition,
      paceLabel: '육성 아주 빠름',
      paceTone: 'emerald',
    };
  }
  if (isNaturalPos && (hasStrongSynergy || hasManagerFit)) {
    return {
      isStarter: true,
      isNaturalPos,
      hasManagerFit,
      neighborBonus,
      lineCount,
      hasStrongSynergy,
      hasAnySynergy,
      hasCoachBoost,
      isHighOvrHardMode: false,
      metCoreCount,
      canReachPremonition,
      paceLabel: '육성 보통',
      paceTone: 'sky',
    };
  }
  return {
    isStarter: true,
    isNaturalPos,
    hasManagerFit,
    neighborBonus,
    lineCount,
    hasStrongSynergy,
    hasAnySynergy,
    hasCoachBoost,
    isHighOvrHardMode: false,
    metCoreCount,
    canReachPremonition,
    paceLabel: '육성 느림 · 시너지 4선 권장',
    paceTone: 'amber',
  };
}

export function buildPremonitionTriggerHint(position: Position): string {
  if (position === 'GK' || position === 'DF') {
    return '강팀전 높은 평점, MOM, 무실점 가운데 하나면 각성 기회가 옵니다. 시너지 4선 이상이면 더 잘 됩니다.';
  }
  return '강팀전 높은 평점, MOM, 연속 공격포인트 가운데 하나면 각성 기회가 옵니다. 시너지 4선 이상이면 더 잘 됩니다.';
}

export function getAwakeningTierRateMultiplier(baseOvr: number): number {
  if (baseOvr >= AWAKENING_SUPERSTAR_OVR_THRESHOLD) {
    return AWAKENING_SUPERSTAR_RATE_MULT; // 88+: 0.04 (1/25)
  }
  if (baseOvr >= 85) return 0.78; // 85..87: solid starter
  if (baseOvr >= 82) return 1.4; // 82..84: mid-table core / key gem
  if (baseOvr >= 80) return 1.65; // 80..81: high-upside rotation gem
  if (baseOvr >= 77) return 2.0; // 77..79: underrated gem
  return 2.3; // <=76: raw hidden diamond
}

/**
 * OVR-relative minimum match rating required to qualify for post-match awakening.
 * Well-utilized players (manager fit + 4+ synergy lines + natural position)
 * can trigger on strong relative displays without needing superstar 7.4+ match ratings.
 */
export function getAwakeningMinMatchRating(
  baseOvr: number,
  wellUtilized: boolean,
): number {
  if (baseOvr <= 77) return wellUtilized ? 6.75 : 6.9;
  if (baseOvr <= 80) return wellUtilized ? 6.9 : 7.05;
  if (baseOvr <= 83) return wellUtilized ? 7.1 : 7.25;
  if (baseOvr <= 86) return wellUtilized ? 7.25 : 7.35;
  return 7.4;
}

export function getAwakeningExpectedGainRange(
  baseOvr: number,
): { min: number; max: number } {
  const maxAllowed = Math.max(0, AWAKENING_OVR_HARD_CAP - baseOvr);
  if (maxAllowed < AWAKENING_MIN_GAIN) return { min: 0, max: 0 };
  if (baseOvr >= AWAKENING_SUPERSTAR_OVR_THRESHOLD) {
    const cap = Math.min(AWAKENING_SUPERSTAR_MAX_GAIN, maxAllowed);
    return { min: cap, max: cap };
  }
  if (baseOvr <= 76) return { min: 6, max: Math.min(10, maxAllowed) };
  if (baseOvr <= 79) return { min: 5, max: Math.min(10, maxAllowed) };
  if (baseOvr <= 81) return { min: 4, max: Math.min(9, maxAllowed) };
  if (baseOvr <= 83) return { min: 3, max: Math.min(7, maxAllowed) };
  if (baseOvr <= 84) return { min: 3, max: Math.min(6, maxAllowed) };
  return { min: 2, max: Math.min(4, maxAllowed) };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function pickWeightedInt(
  entries: [number, number][],
  rng: () => number,
): number {
  const total = entries.reduce((sum, [, w]) => sum + w, 0);
  let r = rng() * total;
  for (const [val, w] of entries) {
    r -= w;
    if (r <= 0) return val;
  }
  return entries[entries.length - 1][0];
}

/**
 * Rolls the permanent OVR gain (+2..+10) conditioned on the player's base OVR.
 * - baseOvr >= 88: strictly +2 (capped at 94)
 * - Low-OVR gems (<= 79) can rarely hit a massive +9 or +10 breakthrough jackpot!
 * - Early-80s gems (80..81: +4..+9, 82..83: +3..+7) also enjoy meaningful high-upside rolls.
 */
export function rollAwakeningOvrGain(
  baseOvr: number,
  rng: () => number = Math.random,
): number {
  const maxAllowed = Math.max(0, AWAKENING_OVR_HARD_CAP - baseOvr);
  if (maxAllowed < AWAKENING_MIN_GAIN) {
    return Math.max(0, maxAllowed);
  }
  if (baseOvr >= AWAKENING_SUPERSTAR_OVR_THRESHOLD) {
    return Math.min(AWAKENING_SUPERSTAR_MAX_GAIN, maxAllowed);
  }

  let table: [number, number][];
  if (baseOvr <= 76) {
    table = [
      [6, 24],
      [7, 38],
      [8, 27],
      [9, 7],
      [10, 4],
    ];
  } else if (baseOvr <= 79) {
    table = [
      [5, 20],
      [6, 34],
      [7, 28],
      [8, 13],
      [9, 3.5],
      [10, 1.5],
    ];
  } else if (baseOvr <= 81) {
    table = [
      [4, 18],
      [5, 30],
      [6, 26],
      [7, 16],
      [8, 7],
      [9, 3],
    ];
  } else if (baseOvr <= 83) {
    table = [
      [3, 18],
      [4, 34],
      [5, 26],
      [6, 15],
      [7, 7],
    ];
  } else if (baseOvr <= 84) {
    table = [
      [3, 24],
      [4, 38],
      [5, 26],
      [6, 12],
    ];
  } else {
    // 85..87
    table = [
      [2, 35],
      [3, 45],
      [4, 20],
    ];
  }

  const rolled = pickWeightedInt(table, rng);
  return clamp(rolled, AWAKENING_MIN_GAIN, Math.min(AWAKENING_MAX_GAIN, maxAllowed));
}

/**
 * Validates whether an awakening record is legal against the canonical DB player
 * (used on save hydration, HOF reconstruction, and Global TOP 15 anti-cheat checks).
 */
export function isValidAwakeningRecord(
  canonicalPlayer: Pick<Player, 'ovr' | 'isLegend'>,
  record: PlayerAwakeningRecord | undefined | null,
): record is PlayerAwakeningRecord {
  if (!record || canonicalPlayer.isLegend) return false;
  const expectedRange = getAwakeningExpectedGainRange(canonicalPlayer.ovr);
  const tierMaxGain = Math.min(AWAKENING_MAX_GAIN, Math.max(AWAKENING_MIN_GAIN, expectedRange.max));
  if (
    typeof record.ovrGain !== 'number' ||
    !Number.isFinite(record.ovrGain) ||
    record.ovrGain < AWAKENING_MIN_GAIN ||
    record.ovrGain > tierMaxGain
  ) {
    return false;
  }
  if (
    canonicalPlayer.ovr >= AWAKENING_SUPERSTAR_OVR_THRESHOLD &&
    record.ovrGain > AWAKENING_SUPERSTAR_MAX_GAIN
  ) {
    return false;
  }
  if (canonicalPlayer.ovr + record.ovrGain > AWAKENING_OVR_HARD_CAP) {
    return false;
  }
  return true;
}

/**
 * Computes position-tailored permanent attribute growth and returns a brand-new immutable
 * `Player` clone (NEVER mutating the input or static DB object).
 */
export function applyAwakeningToPlayer(
  basePlayer: Player,
  record: PlayerAwakeningRecord,
): Player {
  if (basePlayer.isLegend) return basePlayer;
  const originalOvr = basePlayer.awakening?.originalOvr ?? basePlayer.ovr;
  const ovrGain = clamp(
    Math.round(record.ovrGain),
    AWAKENING_MIN_GAIN,
    Math.min(
      originalOvr >= AWAKENING_SUPERSTAR_OVR_THRESHOLD
        ? AWAKENING_SUPERSTAR_MAX_GAIN
        : AWAKENING_MAX_GAIN,
      Math.max(AWAKENING_MIN_GAIN, AWAKENING_OVR_HARD_CAP - originalOvr),
    ),
  );
  const newOvr = clamp(originalOvr + ovrGain, 50, AWAKENING_OVR_HARD_CAP);

  // Idempotency guard: never re-apply att/mid/def gains onto an already-awakened player clone
  if (
    basePlayer.awakening &&
    basePlayer.awakening.ovrGain === ovrGain &&
    basePlayer.ovr === newOvr
  ) {
    return basePlayer;
  }

  // Derive base attributes from untouched pre-awakening baseline
  const baselineForAttrs: Player = basePlayer.awakening
    ? { ...basePlayer, ovr: originalOvr, attrs: undefined, awakening: undefined }
    : basePlayer;
  const baseAttrs = getPlayerAttributes(baselineForAttrs);
  const sub = getPrimarySubPosition(basePlayer);
  const weights = getPositionWeights(sub);

  const statDeltas: { key: string; label: string; before: number; after: number }[] = [];
  let nextAttrs: PlayerAttributes;
  let attGain = ovrGain;
  let midGain = ovrGain;
  let defGain = ovrGain;

  if (basePlayer.position === 'GK' && baseAttrs.gk) {
    const gkWeights: { key: keyof GoalkeeperAttributes; mult: number }[] = [
      { key: 'ref', mult: 1.25 },
      { key: 'div', mult: 1.2 },
      { key: 'pos', mult: 1.15 },
      { key: 'han', mult: 1.05 },
      { key: 'kic', mult: 0.95 },
    ];
    const nextGk: GoalkeeperAttributes = { ...baseAttrs.gk };
    for (const { key, mult } of gkWeights) {
      const before = baseAttrs.gk[key];
      const delta = Math.max(1, Math.round(ovrGain * mult));
      const after = clamp(before + delta, 40, 99);
      nextGk[key] = after;
      const meta = GK_ATTR_META.find((m) => m.key === key);
      statDeltas.push({
        key: meta?.shortLabel ?? key.toUpperCase(),
        label: meta?.fullLabel ?? key,
        before,
        after,
      });
    }
    // v12.40.0: 각성 키퍼는 판단·침착(IQ)도 함께 오른다
    const iqBefore = baseAttrs.iq;
    const iqAfter = clamp(iqBefore + Math.max(1, Math.round(ovrGain * AWAKENING_IQ_GAIN_MULT)), 40, 99);
    if (statDeltas.length >= 4 && iqAfter > iqBefore) {
      statDeltas.splice(3, 0, { key: 'IQ', label: '판단/침착', before: iqBefore, after: iqAfter });
    }
    nextAttrs = {
      sho: baseAttrs.sho,
      pas: clamp(baseAttrs.pas + Math.round(ovrGain * 0.7), 40, 99),
      cro: baseAttrs.cro,
      dri: baseAttrs.dri,
      aer: clamp(baseAttrs.aer + Math.round(ovrGain * 0.8), 40, 99),
      def: clamp(baseAttrs.def + ovrGain, 40, 99),
      pac: clamp(baseAttrs.pac + Math.round(ovrGain * 0.3), 40, 99),
      phy: clamp(baseAttrs.phy + Math.round(ovrGain * 0.7), 40, 99),
      iq: iqAfter,
      gk: nextGk,
    };
    attGain = Math.round(ovrGain * 0.35);
    midGain = Math.round(ovrGain * 0.55);
    defGain = ovrGain;
  } else {
    const fieldKeys: (keyof Omit<PlayerAttributes, 'gk'>)[] = [
      'sho',
      'pas',
      'cro',
      'dri',
      'aer',
      'def',
      'pac',
      'phy',
    ];
    const nextField: PlayerAttributes = { ...baseAttrs };
    const rankedDeltas: {
      key: string;
      label: string;
      before: number;
      after: number;
      weight: number;
    }[] = [];

    // v12.40.0: 8대 가중치에서 IQ 몫을 걷어낸 7대 기준 가중치로 기존 성장 배수를 그대로 유지
    const sevenScale = 1 / (1 - weights.iq);
    for (const key of fieldKeys) {
      const w = weights[key] * sevenScale;
      const before = baseAttrs[key];
      // Core position stats (w >= 0.20) grow 1.15~1.30x; secondary stats grow 0.85~1.05x; non-core grow ~0.35x
      const mult = w >= 0.25 ? 1.28 : w >= 0.16 ? 1.1 : w > 0 ? 0.85 : 0.35;
      const delta = w > 0 ? Math.max(1, Math.round(ovrGain * mult)) : Math.round(ovrGain * mult);
      const after = clamp(before + delta, 40, 99);
      nextField[key] = after;
      if (after > before) {
        const meta = FIELD_ATTR_META.find((m) => m.key === key);
        rankedDeltas.push({
          key: meta?.shortLabel ?? key.toUpperCase(),
          label: meta?.fullLabel ?? key,
          before,
          after,
          weight: w,
        });
      }
    }
    rankedDeltas.sort((a, b) => b.weight - a.weight || (b.after - b.before) - (a.after - a.before));
    // v12.40.0: 상위 3개 핵심 능력치 + IQ(판단·침착) 각성 델타를 함께 표시
    const iqBefore = baseAttrs.iq;
    const iqAfter = clamp(iqBefore + Math.max(1, Math.round(ovrGain * AWAKENING_IQ_GAIN_MULT)), 40, 99);
    nextField.iq = iqAfter;
    const topCore = rankedDeltas.slice(0, iqAfter > iqBefore ? 3 : 4);
    for (const d of topCore) {
      statDeltas.push({
        key: d.key,
        label: d.label,
        before: d.before,
        after: d.after,
      });
    }
    if (iqAfter > iqBefore) {
      statDeltas.push({ key: 'IQ', label: '판단/침착', before: iqBefore, after: iqAfter });
    }
    nextAttrs = nextField;

    // Tailor A/M/D line growths by broad position
    if (basePlayer.position === 'FW') {
      attGain = Math.max(ovrGain, Math.round(ovrGain * 1.15));
      midGain = Math.max(1, Math.round(ovrGain * 0.85));
      defGain = Math.round(ovrGain * 0.4);
    } else if (basePlayer.position === 'MF') {
      attGain = Math.max(1, Math.round(ovrGain * 0.9));
      midGain = Math.max(ovrGain, Math.round(ovrGain * 1.15));
      defGain = Math.max(1, Math.round(ovrGain * 0.85));
    } else {
      attGain = Math.round(ovrGain * 0.5);
      midGain = Math.max(1, Math.round(ovrGain * 0.85));
      defGain = Math.max(ovrGain, Math.round(ovrGain * 1.15));
    }
  }

  const finalRecord: PlayerAwakeningRecord = {
    originalOvr,
    ovrGain,
    round: record.round,
    competition: record.competition,
    ...(record.awakenedSeasonNumber !== undefined
      ? { awakenedSeasonNumber: record.awakenedSeasonNumber }
      : {}),
    ...(record.matchIndex !== undefined ? { matchIndex: record.matchIndex } : {}),
    statDeltas:
      record.statDeltas && record.statDeltas.length > 0
        ? record.statDeltas
        : statDeltas.slice(0, 4),
  };

  return {
    ...basePlayer,
    ovr: newOvr,
    att: clamp(basePlayer.att + attGain, 30, 99),
    mid: clamp(basePlayer.mid + midGain, 30, 99),
    def: clamp(basePlayer.def + defGain, 30, 99),
    attrs: nextAttrs,
    awakening: finalRecord,
  };
}

export interface CheckPostMatchAwakeningParams {
  starters: (Player | null)[];
  bench: (Player | null)[];
  formation?: FormationId;
  matchPlayedNumber: number; // total user matches played so far in season
  round: number;
  competition: 'league' | 'cup' | 'ucl';
  /** Current Dynasty season number (1..3) stamped onto new awakening records */
  seasonNumber?: 1 | 2 | 3;
  ratingsByPlayerId: Record<string, number>;
  goalsByPlayerId: Record<string, number>;
  assistsByPlayerId: Record<string, number>;
  minutesByPlayerId: Record<string, number>;
  cleanSheet: boolean;
  allPlayerStats: Record<string, PlayerSeasonStats>;
  slotSynergies?: Record<number, PlayerSlotSynergy>;
  conditionMap?: PlayerConditionMap;
  managerTraitId: ManagerTraitId | null;
  staffCoachId?: StaffCoachId | null;
  existingAwakenedPlayers?: Record<string, PlayerAwakeningRecord>;
  /** Optional Story Mode mission focus player IDs (e.g. Park Ji-sung, Leicester trio) */
  storyFocusPlayerIds?: string[];
  /** Manager-designated Focused Development player IDs (max 2, OVR <= 84 active) */
  focusedPlayerIds?: string[];
  /** Existing players currently in "Potential Stirring" premonition state */
  existingPremonitions?: Record<string, AwakeningPremonitionRecord>;
  /** Cumulative focused cultivation gauge (0..100) by playerId */
  awakeningProgressByPlayerId?: Record<string, number>;
  /** Match MOM playerId (helps ignite premonition -> awakening explosion) */
  momPlayerId?: string | null;
  /** True when facing a strong opponent (e.g. Top 6, Cup SF/Final, or UCL opponent) */
  isStrongOpponent?: boolean;
  /** Optional map of playerIds who recorded G/A in the immediately preceding match */
  hadPreviousMatchGaByPlayerId?: Record<string, boolean>;
  /** v12.14.0: Optional set of starters holding an individual role or focal point (conservative +8% gauge ONLY on rating 7.4+) */
  roleActivePlayerIds?: ReadonlySet<string>;
  rng?: () => number;
}

export interface AwakeningCandidateEvaluation {
  perfMult: number;
  utilMult: number;
  positionPenalty: number;
  teamCountMult: number;
  coachMult: number;
  tierMult: number;
  finalProb: number;
}

export interface PostMatchAwakeningResult {
  triggered: boolean;
  awakenedPlayer: Player | null;
  record: PlayerAwakeningRecord | null;
  alert: AwakeningAlertItem | null;
  /** Updated cumulative cultivation progress map for focused development players */
  nextProgressByPlayerId?: Record<string, number>;
  /** True when a focused player crosses 100% cultivation and enters premonition state */
  premonitionTriggered?: boolean;
  newPremonition?: AwakeningPremonitionRecord | null;
  premonitionAlert?: AwakeningPremonitionAlertItem | null;
}

/**
 * Pure probability breakdown for a single eligible candidate combining:
 * 1) Real match & season performance (rating, goals, assists, clean sheet, minutes, season stats)
 * 2) Manager utilization quality (neighbor synergy, manager fit, morale, stamina/condition, position fit)
 * 3) Team season-count attenuation, potential coach bonus, and OVR 89+ tier rarity.
 */
export function computeAwakeningCandidateProbability(params: {
  player: Player;
  rating: number;
  goals: number;
  assists: number;
  minutes: number;
  cleanSheet: boolean;
  seasonStats?: PlayerSeasonStats;
  synergy?: PlayerSlotSynergy;
  hasSynergyContext: boolean;
  condition?: PlayerConditionMap[string];
  managerTraitId: ManagerTraitId | null;
  positionPenalty?: number;
  teamCountMult: number;
  coachMult: number;
}): AwakeningCandidateEvaluation {
  const {
    player,
    rating,
    goals,
    assists,
    minutes,
    cleanSheet,
    seasonStats: st,
    synergy: syn,
    hasSynergyContext,
    condition: cond,
    managerTraitId,
    positionPenalty = 0,
    teamCountMult,
    coachMult,
  } = params;

  if (player.isLegend || player.ovr >= AWAKENING_OVR_HARD_CAP) {
    return {
      perfMult: 0,
      utilMult: 0,
      positionPenalty,
      teamCountMult,
      coachMult,
      tierMult: 0,
      finalProb: 0,
    };
  }

  const mgrFit = evaluateManagerPlayerSynergy(player, managerTraitId);
  const synLines = getEffectiveSynergyLineCount(syn);
  const hasFullSynergy = synLines >= AWAKENING_FULL_SYNERGY_MIN_LINES;
  const wellUtilized = mgrFit.isMatch && hasFullSynergy && positionPenalty === 0;

  // OVR-relative rating expectation: a 74 OVR player delivering 7.1~7.3 is outperforming their baseline
  const ovrExpectationOffset =
    player.ovr <= 77 ? 0.45 : player.ovr <= 80 ? 0.3 : player.ovr <= 83 ? 0.15 : 0;
  const adjRating = rating + ovrExpectationOffset;

  // 1) Actual match + season performance multiplier (OVR-relative)
  let perfMult = 0.9;
  if (adjRating >= 8.5) perfMult = 2.25;
  else if (adjRating >= 8.1) perfMult = 1.75;
  else if (adjRating >= 7.8) perfMult = 1.42;
  else if (adjRating >= 7.55) perfMult = 1.18;
  else if (adjRating >= 7.25) perfMult = 1.02;

  const isDefensiveCleanSheet =
    cleanSheet &&
    (player.position === 'GK' || player.position === 'DF') &&
    adjRating >= 7.35;
  const directGA = goals + assists;
  if (directGA >= 2) {
    perfMult *= 1.42;
  } else if (directGA === 1 || isDefensiveCleanSheet) {
    perfMult *= 1.24;
  } else if (
    (player.position === 'GK' || player.position === 'DF') &&
    adjRating >= 7.35
  ) {
    // GK/DF delivering strong displays without a clean sheet should not be overly penalized
    perfMult *= 0.98;
  } else if (player.ovr <= 83 && wellUtilized) {
    // Well-nurtured low/mid-OVR connective players (DM/CM/FB/CB) shouldn't be harshly taxed for non-G/A displays
    perfMult *= 0.98;
  } else {
    perfMult *= 0.86;
  }

  if (minutes >= 80) perfMult *= 1.12;
  else if (minutes < 60) perfMult *= 0.82;

  const isSuperstarTier = player.ovr >= AWAKENING_SUPERSTAR_OVR_THRESHOLD;
  let eliteSeasonForm = false;
  let mvpSeasonForm = false;

  if (st && st.appearances >= AWAKENING_MIN_APPEARANCES) {
    const seasonAdjAvg = st.avgRating + ovrExpectationOffset * 0.7;
    if (st.appearances >= 8 && seasonAdjAvg >= 7.4) perfMult *= 1.32;
    else if (seasonAdjAvg >= 7.12) perfMult *= 1.15;
    else if (seasonAdjAvg < 6.75) perfMult *= 0.62;

    const gaPerApp = (st.goals + st.assists) / Math.max(1, st.appearances);
    const totalGA = st.goals + st.assists;
    const csRate = st.cleanSheets / Math.max(1, st.appearances);
    const momCount = st.momCount ?? 0;
    if ((player.position === 'FW' || player.position === 'MF') && gaPerApp >= 0.65) {
      perfMult *= 1.18;
    } else if ((player.position === 'GK' || player.position === 'DF') && csRate >= 0.4) {
      perfMult *= 1.15;
    }

    // v10.1.3 Sustained Elite / MVP-Caliber Season Ramp (eligible < 88 active players only)
    // Requires natural position + 4+ synergy lines (or full utilization) so isolated players can't freeload.
    const hasActiveSupport = wellUtilized || hasFullSynergy;
    if (!isSuperstarTier && positionPenalty === 0 && !cond?.injury && hasActiveSupport) {
      const isAttOrMid = player.position === 'FW' || player.position === 'MF';
      const isDefOrGk = player.position === 'GK' || player.position === 'DF';
      eliteSeasonForm =
        st.appearances >= 12 &&
        (seasonAdjAvg >= 7.75 ||
          (isAttOrMid && gaPerApp >= 0.85 && seasonAdjAvg >= 7.55) ||
          (isDefOrGk && csRate >= 0.5 && seasonAdjAvg >= 7.6));
      mvpSeasonForm =
        st.appearances >= 16 &&
        (seasonAdjAvg >= 7.95 ||
          (isAttOrMid && totalGA >= 20 && seasonAdjAvg >= 7.75) ||
          (momCount >= 8 && seasonAdjAvg >= 7.75) ||
          (isDefOrGk && csRate >= 0.55 && seasonAdjAvg >= 7.8));

      if (mvpSeasonForm) {
        perfMult *= st.appearances >= 24 && wellUtilized ? 4.8 : 3.8;
      } else if (eliteSeasonForm) {
        perfMult *= 2.0;
      }
    }
  }

  // 2) Comprehensive manager utilization multiplier
  let utilMult = 1.0;

  // 2a. Neighbor synergy lines (4+ lines unlock full resonance; under 4 lines taper smoothly without a hard cliff)
  if (syn) {
    if (synLines >= 8) utilMult *= 1.48;
    else if (synLines >= AWAKENING_FULL_SYNERGY_MIN_LINES) utilMult *= 1.32;
    else if (synLines === 3) utilMult *= 0.68;
    else if (synLines === 2) utilMult *= 0.52;
    else if (synLines === 1) utilMult *= 0.28;
    else utilMult *= 0.18;
  } else if (hasSynergyContext) {
    utilMult *= 0.18;
  }

  // 2b. Manager trait compatibility (balanced weight on par with Synergy 4+ and OVR <= 84)
  if (mgrFit.isMatch) {
    utilMult *= 1.45;
  } else if (managerTraitId !== null) {
    utilMult *= 0.62;
  }

  // 2c. Morale
  const morale = cond?.morale ?? 0;
  if (morale >= 4) utilMult *= 1.32;
  else if (morale >= 2) utilMult *= 1.15;
  else if (morale >= 0) utilMult *= 0.96;
  else if (morale >= -2) utilMult *= 0.55;
  else utilMult *= 0.25;

  // 2d. Physical condition / rotation workload care & injury check
  // Regular league starters naturally accumulate consecutive starts; reward proactive rotation
  // without harshly penalizing normal regular play, while still suppressing injured/extreme overwork.
  if (cond?.injury) {
    utilMult *= 0.25;
  } else if (cond) {
    let workloadMult = 0.8;
    if (cond.consecutiveMatchesPlayed <= 6) {
      workloadMult = 1.14;
    } else if (cond.consecutiveMatchesPlayed <= 14) {
      workloadMult = 1.02;
    } else if (cond.consecutiveMatchesPlayed <= 22) {
      workloadMult = 0.9;
    }
    // Ironman players sustaining healthy elite/MVP-caliber form shouldn't be penalized for starting every match
    if (eliteSeasonForm || mvpSeasonForm) {
      workloadMult = Math.max(0.98, workloadMult);
    }
    utilMult *= workloadMult;
  }

  // 2e. Position fit (natural role vs forced out-of-position)
  if (positionPenalty === 0) {
    utilMult *= 1.22;
  } else if (positionPenalty >= -3) {
    utilMult *= 0.85;
  } else if (positionPenalty >= -8) {
    utilMult *= 0.35;
  } else {
    utilMult *= 0.14;
  }

  // 2f. Low-OVR Cultivation Resonance: rewards pairing low-OVR gems with manager fit + 4+ synergy lines + natural role
  if (wellUtilized) {
    if (player.ovr <= 77) utilMult *= 1.24;
    else if (player.ovr <= 80) utilMult *= 1.18;
    else if (player.ovr <= 83) utilMult *= 1.1;
  }

  // 3) Tier multiplier (<=76 x2.30, 77..79 x2.00, 80..81 x1.65, 82..84 x1.40, 85..87 x0.78, 88+ x0.04)
  const tierMult = getAwakeningTierRateMultiplier(player.ovr);
  const baseMaxCandidateProb =
    player.ovr <= 80
      ? AWAKENING_LOW_OVR_MAX_CANDIDATE_PROB
      : AWAKENING_MAX_CANDIDATE_PROB;
  const rawMaxCandidateProb = mvpSeasonForm
    ? (st?.appearances ?? 0) >= 24 && wellUtilized
      ? 0.22
      : 0.16
    : eliteSeasonForm
      ? 0.095
      : baseMaxCandidateProb;
  // Even low-OVR players require 4+ synergy lines to access full awakening probability ceiling
  const maxCandidateProb =
    hasSynergyContext && !hasFullSynergy && !mvpSeasonForm
      ? rawMaxCandidateProb * 0.55
      : rawMaxCandidateProb;

  const finalProb = clamp(
    AWAKENING_BASE_ELIGIBLE_PROB *
      perfMult *
      utilMult *
      teamCountMult *
      coachMult *
      tierMult,
    0,
    maxCandidateProb,
  );

  return {
    perfMult,
    utilMult,
    positionPenalty,
    teamCountMult,
    coachMult,
    tierMult,
    finalProb,
  };
}

/**
 * Evaluates post-match awakening progress, "Potential Stirring" premonition triggers,
 * and permanent breakthrough rolls (at most 1 awakening per match).
 *
 * 3-Stage Intentional Cultivation (v10.3.0):
 * 1) Manager designates up to 2 Focused Development prospects (`OVR <= 84`, active).
 * 2) Playing in natural position + synergy + manager fit + solid form accumulates cultivation gauge
 *    until `>= 100`, firing a 1-time "Potential Stirring" premonition alert.
 * 3) Once in premonition, a decisive match (big-match high rating, MOM, consecutive G/A, or
 *    DF/GK clean-sheet display) ignites permanent awakening with high confidence.
 * Meanwhile, unfocused players are strongly suppressed unless delivering a historic League MVP season.
 */
export function evaluatePostMatchAwakening(
  params: CheckPostMatchAwakeningParams,
): PostMatchAwakeningResult {
  const {
    starters,
    bench,
    formation,
    matchPlayedNumber,
    round,
    competition,
    seasonNumber,
    ratingsByPlayerId,
    goalsByPlayerId,
    assistsByPlayerId,
    minutesByPlayerId,
    cleanSheet,
    allPlayerStats,
    slotSynergies,
    conditionMap,
    managerTraitId,
    staffCoachId = null,
    existingAwakenedPlayers = {},
    storyFocusPlayerIds,
    focusedPlayerIds,
    existingPremonitions = {},
    awakeningProgressByPlayerId = {},
    momPlayerId = null,
    isStrongOpponent = false,
    hadPreviousMatchGaByPlayerId = {},
    roleActivePlayerIds,
    rng = Math.random,
  } = params;

  const storyFocusSet =
    storyFocusPlayerIds && storyFocusPlayerIds.length > 0
      ? new Set(storyFocusPlayerIds)
      : null;
  const focusedModeActive = focusedPlayerIds !== undefined;
  const focusedSet = new Set(
    (focusedPlayerIds ?? []).slice(0, MAX_FOCUSED_DEVELOPMENT_PLAYERS),
  );
  const nextProgressByPlayerId: Record<string, number> = {
    ...awakeningProgressByPlayerId,
  };
  const awakenedThisSeasonCount = Object.values(existingAwakenedPlayers).filter((record) =>
    seasonNumber === undefined ? Boolean(record) : isAwakeningRecordFromSeason(record, seasonNumber),
  ).length;
  const seasonSaturationMult = getAwakeningSeasonSaturationMult(awakenedThisSeasonCount);

  const hasSynergyContext = Boolean(
    slotSynergies && Object.keys(slotSynergies).length > 0,
  );
  const synergyByPlayerId = new Map<string, PlayerSlotSynergy>();
  if (slotSynergies) {
    for (const s of Object.values(slotSynergies)) {
      synergyByPlayerId.set(s.playerId, s);
    }
  }

  // Precompute starter position-fit penalty when formation is available
  const positionPenaltyByPlayerId = new Map<string, number>();
  if (formation && FORMATIONS[formation]) {
    const slots = FORMATIONS[formation].slots;
    for (let i = 0; i < starters.length && i < slots.length; i += 1) {
      const p = starters[i];
      if (!p) continue;
      const slot = slots[i];
      const fit = evaluatePositionFit(
        p,
        slot.subPosition,
        managerTraitId,
        slot.alternateSubPositions,
      );
      positionPenaltyByPlayerId.set(p.id, fit.penalty);
    }
  }

  const allPlayers = [
    ...starters.filter((p): p is Player => p !== null),
    ...bench.filter((p): p is Player => p !== null),
  ];

  // Stage 1 -> 2: Accumulate cultivation progress for Focused Development prospects
  let premonitionTriggered = false;
  let newPremonition: AwakeningPremonitionRecord | null = null;
  let premonitionAlert: AwakeningPremonitionAlertItem | null = null;

  const alreadyCount = Object.keys(existingAwakenedPlayers).length;

  if (focusedSet.size > 0 && alreadyCount < AWAKENING_MAX_VALID_PER_TEAM) {
    for (const p of allPlayers) {
      if (!focusedSet.has(p.id)) continue;
      if (!isEligibleForFocusedDevelopment(p)) continue;
      if (existingAwakenedPlayers[p.id]) continue;
      if (existingPremonitions[p.id]) continue;

      const mins = minutesByPlayerId[p.id] ?? 0;
      if (mins < 30) continue;

      const rating = ratingsByPlayerId[p.id] ?? 6.5;
      const goals = goalsByPlayerId[p.id] ?? 0;
      const assists = assistsByPlayerId[p.id] ?? 0;
      const syn = synergyByPlayerId.get(p.id);
      const posPen = positionPenaltyByPlayerId.get(p.id) ?? 0;
      const mgrFit = evaluateManagerPlayerSynergy(p, managerTraitId);
      const cond = conditionMap?.[p.id];
      const st = allPlayerStats[p.id];

      // v12.12.0 Core Balance Overhaul — Tiered 3-Condition Cultivation Pace:
      // - Three core conditions carry strictly symmetric weight:
      //   ① Synergy 4+ lines  ② OVR <= 84  ③ Manager Fit
      // - 3-of-3 Full Resonance unlocks a clear synergy multiplier (>2.2x faster than 2-of-3):
      //   v12.43.0: Normal ~26~33 matches | Homegrown Youth (+30%) ~20~26 matches (never <12G early pop)
      // - 2-of-3 Balanced Pairs (all 3 pairs tightly balanced, >2x slower than 3-of-3):
      //   v12.43.0: Normal ~56~76 matches | Homegrown Youth (+30%) ~40~55 matches
      // - 1-of-3 or 0-of-3: Near-impossible trickle (~125~170+ matches; 38G stays well under 50%)
      // - Post-premonition ignition odds stay intact (no RNG nerf).
      let perfBase = mins >= 65 ? 1.8 : 0.75;
      if (posPen === 0) perfBase += 0.9;
      else if (posPen >= -3) perfBase += 0;
      else perfBase -= 1.2;

      if (rating >= 8.0) perfBase += 2.4;
      else if (rating >= 7.6) perfBase += 1.6;
      else if (rating >= 7.3) perfBase += 1.0;
      else if (rating >= 7.0) perfBase += 0.45;
      else if (rating < 6.5) perfBase -= 0.6;

      if (
        goals + assists >= 1 ||
        (cleanSheet && (p.position === 'GK' || p.position === 'DF'))
      ) {
        perfBase += 0.9;
      }
      perfBase = Math.max(0.4, perfBase);

      const isStoryFocusPlayer = Boolean(storyFocusSet?.has(p.id));
      const synLines = getEffectiveSynergyLineCount(syn);
      const hasFullSynergy = synLines >= AWAKENING_FULL_SYNERGY_MIN_LINES;
      const isUnderStandardOvr = p.ovr <= FOCUSED_DEVELOPMENT_STANDARD_MAX_OVR;
      const hasManagerFit = managerTraitId === null ? true : mgrFit.isMatch;
      const isHighOvrHardMode = !isStoryFocusPlayer && !isUnderStandardOvr;

      let delta: number;
      if (isStoryFocusPlayer) {
        // Story Mode narrative focus stars keep reliable single-season resonance
        const storySynMult =
          synLines >= 4
            ? 1.85
            : synLines === 3
              ? 1.7
              : synLines === 2
                ? 1.6
                : 0.75;
        const storyOvrMult =
          p.ovr >= AWAKENING_SUPERSTAR_OVR_THRESHOLD
            ? 0.9
            : p.ovr >= 85
              ? 0.96
              : 1.08;
        delta = perfBase * storySynMult * storyOvrMult;
      } else {
        const metCoreConditions =
          (hasFullSynergy ? 1 : 0) +
          (isUnderStandardOvr ? 1 : 0) +
          (hasManagerFit ? 1 : 0);

        let tierMult: number;
        if (metCoreConditions === 3) {
          // 3-of-3 Full Resonance: clear synergy bonus (>2.2x vs 2-of-3)
          tierMult = FOCUSED_DEV_FULL_RESONANCE_TIER_MULT;
          if (synLines >= 8) tierMult *= 1.08;
          if (p.ovr <= 78) tierMult *= 1.05;
          else if (p.ovr <= 81) tierMult *= 1.02;
        } else if (metCoreConditions === 2) {
          // 2-of-3 Balanced Pairs: all 3 combinations stay tightly balanced
          if (!hasFullSynergy) {
            // Pair C: OVR <= 84 + Manager Fit (Synergy < 4)
            tierMult =
              synLines === 3
                ? 0.47
                : synLines === 2
                  ? 0.43
                  : synLines === 1
                    ? 0.36
                    : 0.31;
          } else if (!isUnderStandardOvr) {
            // Pair B: Synergy 4+ + Manager Fit (OVR 85..89)
            tierMult =
              p.ovr >= AWAKENING_SUPERSTAR_OVR_THRESHOLD
                ? 0.19
                : p.ovr === 87
                  ? 0.33
                  : FOCUSED_DEV_BALANCED_PAIR_TIER_MULT;
          } else {
            // Pair A: Synergy 4+ + OVR <= 84 (Manager Mismatch)
            tierMult = FOCUSED_DEV_BALANCED_PAIR_TIER_MULT;
          }
          if (synLines >= 8) tierMult *= 1.06;
        } else if (metCoreConditions === 1) {
          // 1-of-3: Near-impossible trickle (~125~170+ matches)
          tierMult = !hasFullSynergy && synLines === 0 ? 0.12 : 0.15;
          if (p.ovr >= AWAKENING_SUPERSTAR_OVR_THRESHOLD) tierMult *= 0.45;
          else if (p.ovr === 87) tierMult *= 0.75;
        } else {
          // 0-of-3: Virtually frozen (~250+ matches)
          tierMult = 0.09;
        }
        delta = perfBase * tierMult;
      }

      // v12.64.0: the more of the squad already awakened this season, the slower the next one (story focus exempt)
      if (!isStoryFocusPlayer) delta *= seasonSaturationMult * AWAKENING_PACE_MULT;
      if (cond?.injury) delta *= 0.4;
      if (staffCoachId === 'sys_potential_dev') {
        delta *= STAFF_COACH_DEV_FOCUSED_TRAINING_MULT;
      }
      // Phase 2 Homegrown Youth Perk #2: +30% training & potential cultivation acceleration
      // (v12.43.0: base pace slows for everyone, the homegrown +30% ratio stays)
      if (p.isHomegrownYouth || p.isYouthAcademy) {
        delta *= HOMEGROWN_FOCUSED_DEV_ACCEL_MULT;
      }
      // v12.14.0 Guard #4: Conservative +8% (<= 10%) bonus ONLY when active role/focal starter delivers rating 7.4+
      if (roleActivePlayerIds?.has(p.id) && rating >= 7.4) {
        delta *= 1.08;
      }

      const safeDelta = Number.isFinite(delta) ? Math.max(0, delta) : 0;
      const roundedDelta = Math.round(safeDelta * 100) / 100;
      const ovrOffset =
        p.ovr <= 77 ? 0.45 : p.ovr <= 80 ? 0.3 : p.ovr <= 83 ? 0.15 : 0;
      const seasonAdjAvg =
        st && st.appearances > 0 ? st.avgRating + ovrOffset * 0.7 : 0;
      const meetsPremonitionSupportGate = isStoryFocusPlayer
        ? posPen === 0 && (synLines >= 2 || mgrFit.isMatch || seasonAdjAvg >= 7.3)
        : p.ovr >= AWAKENING_SUPERSTAR_OVR_THRESHOLD
          ? posPen === 0 && hasFullSynergy && mgrFit.isMatch && seasonAdjAvg >= 7.75
          : isHighOvrHardMode
            ? posPen === 0 && hasFullSynergy && (mgrFit.isMatch || seasonAdjAvg >= 7.6)
            : posPen === 0 && (hasFullSynergy || mgrFit.isMatch);

      const rawPrevProg = nextProgressByPlayerId[p.id];
      const prevProg =
        typeof rawPrevProg === 'number' && Number.isFinite(rawPrevProg)
          ? Math.max(0, rawPrevProg)
          : 0;
      const maxCap = meetsPremonitionSupportGate
        ? PREMONITION_PROGRESS_THRESHOLD
        : PREMONITION_PROGRESS_THRESHOLD - 5; // Hold at 95% until real tactical/form condition is met
      const updatedProg = Math.round(clamp(prevProg + roundedDelta, 0, maxCap) * 100) / 100;
      nextProgressByPlayerId[p.id] = updatedProg;

      const playerApps = st?.appearances ?? matchPlayedNumber;
      if (
        !premonitionTriggered &&
        meetsPremonitionSupportGate &&
        updatedProg >= PREMONITION_PROGRESS_THRESHOLD &&
        matchPlayedNumber >= AWAKENING_MIN_SEASON_MATCH &&
        playerApps >= AWAKENING_MIN_APPEARANCES
      ) {
        const hintText = buildPremonitionTriggerHint(p.position);
        const range = getAwakeningExpectedGainRange(p.ovr);
        const expectedGainText =
          range.min === range.max
            ? `+${range.min}`
            : `+${range.min}~+${range.max}`;
        newPremonition = {
          playerId: p.id,
          playerName: p.name,
          triggeredRound: round,
          competition,
          progressScore: updatedProg,
          hintText,
        };
        premonitionAlert = {
          id: `prem-${competition}-r${round}-${p.id}`,
          playerId: p.id,
          playerName: p.name,
          position: p.position,
          mainPosition:
            p.mainPositions[0] ?? (p.position === 'GK' ? 'GK' : 'CM'),
          nationality: p.nationality,
          nationalityCode: p.nationalityCode,
          ovr: p.ovr,
          expectedGainText,
          round,
          competition,
          hintText,
        };
        premonitionTriggered = true;
      }
    }
  }

  const none: PostMatchAwakeningResult = {
    triggered: false,
    awakenedPlayer: null,
    record: null,
    alert: null,
    nextProgressByPlayerId,
    premonitionTriggered,
    newPremonition,
    premonitionAlert,
  };

  if (matchPlayedNumber < AWAKENING_MIN_SEASON_MATCH) return none;
  if (alreadyCount >= AWAKENING_MAX_VALID_PER_TEAM) return none;

  // Team-level count scaling for 0~3 players/season:
  // 1st x1.00, 2nd x0.78, 3rd x0.48, 4th+ x0.05 strong attenuation
  const teamCountMult =
    alreadyCount === 0
      ? 1.0
      : alreadyCount === 1
        ? AWAKENING_SECOND_COUNT_MULT
        : alreadyCount === 2
          ? AWAKENING_THIRD_COUNT_MULT
          : AWAKENING_FOURTH_PLUS_MULT;

  const coachMult =
    staffCoachId === 'sys_potential_dev' && alreadyCount < 3
      ? STAFF_COACH_DEV_AWAKENING_MULT
      : 1.0;

  // Evaluate candidates: prioritize premonition players first, then highest match rating
  const candidates = allPlayers
    .filter((p) => {
      if (p.isLegend) return false; // Hard guard: Era Classics 0%
      if (p.awakening || p.awakeningSpent || existingAwakenedPlayers[p.id]) return false;
      if (p.ovr >= AWAKENING_OVR_HARD_CAP) return false;
      const mins = minutesByPlayerId[p.id] ?? 0;
      if (mins < 45) return false;
      const rating = ratingsByPlayerId[p.id] ?? 0;
      const syn = synergyByPlayerId.get(p.id);
      const synLines = getEffectiveSynergyLineCount(syn);
      const posPen = positionPenaltyByPlayerId.get(p.id) ?? 0;
      const mgrFit = evaluateManagerPlayerSynergy(p, managerTraitId);
      const wellUtilized =
        mgrFit.isMatch &&
        synLines >= AWAKENING_FULL_SYNERGY_MIN_LINES &&
        posPen === 0;
      const isStoryFocus = Boolean(storyFocusSet?.has(p.id) && posPen === 0);
      const inPremonition = Boolean(existingPremonitions[p.id]);
      const baseMinRating = getAwakeningMinMatchRating(p.ovr, wellUtilized);
      const minRating = inPremonition
        ? Math.max(6.8, baseMinRating - 0.15)
        : isStoryFocus
          ? Math.max(6.6, baseMinRating - 0.15)
          : baseMinRating;
      if (rating < minRating) return false;
      const st = allPlayerStats[p.id];
      const apps = st?.appearances ?? matchPlayedNumber;
      if (!inPremonition && apps < AWAKENING_MIN_APPEARANCES) return false;
      return true;
    })
    .sort((a, b) => {
      const aPrem = existingPremonitions[a.id] ? 1 : 0;
      const bPrem = existingPremonitions[b.id] ? 1 : 0;
      if (aPrem !== bPrem) return bPrem - aPrem;
      return (ratingsByPlayerId[b.id] ?? 0) - (ratingsByPlayerId[a.id] ?? 0);
    });

  for (const player of candidates) {
    const rating = ratingsByPlayerId[player.id] ?? 7.4;
    const goals = goalsByPlayerId[player.id] ?? 0;
    const assists = assistsByPlayerId[player.id] ?? 0;
    const minutes = minutesByPlayerId[player.id] ?? 90;
    const st = allPlayerStats[player.id];
    const syn = synergyByPlayerId.get(player.id);
    const synLines = getEffectiveSynergyLineCount(syn);
    const hasFullSynergy = synLines >= AWAKENING_FULL_SYNERGY_MIN_LINES;
    const cond = conditionMap?.[player.id];
    const mgrFit = evaluateManagerPlayerSynergy(player, managerTraitId);
    const positionPenalty = positionPenaltyByPlayerId.get(player.id) ?? 0;
    const wellUtilized = mgrFit.isMatch && hasFullSynergy && positionPenalty === 0;
    const isFocused = focusedSet.has(player.id);
    const inPremonition = Boolean(existingPremonitions[player.id]);
    const isMom = Boolean(momPlayerId && momPlayerId === player.id);

    // Check historic MVP-caliber season status
    let isHistoricMvpSeason = false;
    let candidateTeamCountMult = teamCountMult;
    if (
      st &&
      !player.isLegend &&
      player.ovr < AWAKENING_SUPERSTAR_OVR_THRESHOLD &&
      wellUtilized &&
      !cond?.injury &&
      st.appearances >= 16
    ) {
      const ovrOffset =
        player.ovr <= 77 ? 0.45 : player.ovr <= 80 ? 0.3 : player.ovr <= 83 ? 0.15 : 0;
      const seasonAdjAvg = st.avgRating + ovrOffset * 0.7;
      const totalGA = st.goals + st.assists;
      const csRate = st.cleanSheets / Math.max(1, st.appearances);
      const isAttOrMid = player.position === 'FW' || player.position === 'MF';
      const isDefOrGk = player.position === 'GK' || player.position === 'DF';
      isHistoricMvpSeason =
        seasonAdjAvg >= 7.95 ||
        (isAttOrMid && totalGA >= 20 && seasonAdjAvg >= 7.75) ||
        ((st.momCount ?? 0) >= 8 && seasonAdjAvg >= 7.75) ||
        (isDefOrGk && csRate >= 0.55 && seasonAdjAvg >= 7.8);

      if (isHistoricMvpSeason) {
        if (alreadyCount < 3) {
          candidateTeamCountMult = Math.max(
            teamCountMult,
            AWAKENING_SECOND_COUNT_MULT,
          );
        } else if (alreadyCount === 3 && st.appearances >= 20) {
          candidateTeamCountMult = Math.max(teamCountMult, 0.35);
        }
      }
    }

    const evalRes = computeAwakeningCandidateProbability({
      player,
      rating,
      goals,
      assists,
      minutes,
      cleanSheet,
      seasonStats: st,
      synergy: syn,
      hasSynergyContext,
      condition: cond,
      managerTraitId,
      positionPenalty,
      teamCountMult: candidateTeamCountMult,
      coachMult,
    });

    const isStoryFocus = Boolean(
      storyFocusSet?.has(player.id) && positionPenalty === 0,
    );

    let effectiveProb = isStoryFocus
      ? clamp(evalRes.finalProb * 1.75, 0, 0.085)
      : evalRes.finalProb;

    let decisivePremonitionReason: string | null = null;

    if (inPremonition && alreadyCount < 3) {
      // Stage 2 -> 3: Premonition state -> decisive performance ignites awakening!
      // v10.3.4: <4 synergy lines sharply attenuate ignition; 85..89 late-80s stars face heavy difficulty scaling.
      const isAttOrMid = player.position === 'FW' || player.position === 'MF';
      const isDefOrGk = player.position === 'GK' || player.position === 'DF';
      const directGA = goals + assists;
      const consecutiveGA =
        directGA >= 1 && Boolean(hadPreviousMatchGaByPlayerId[player.id]);
      const decisiveBigMatch = isStrongOpponent && rating >= 7.5;
      const decisiveAttack =
        isAttOrMid &&
        (directGA >= 2 || consecutiveGA || (directGA >= 1 && rating >= 7.6));
      const decisiveDefense =
        isDefOrGk && ((cleanSheet && rating >= 7.25) || rating >= 7.75);
      const isDecisive =
        isMom || decisiveBigMatch || decisiveAttack || decisiveDefense;

      const hasIgniteSupport = isStoryFocus
        ? synLines >= 2 || mgrFit.isMatch
        : hasFullSynergy || mgrFit.isMatch;
      const synergyBonus =
        synLines >= 8
          ? 0.12
          : hasFullSynergy
            ? 0.09
            : isStoryFocus && synLines >= 2
              ? 0.05
              : synLines === 3
                ? 0.04
                : synLines === 2
                  ? 0.02
                  : 0;
      const synergyScale = isStoryFocus
        ? synLines >= 8
          ? 1.1
          : hasFullSynergy
            ? 1.0
            : synLines >= 2
              ? 0.78
              : 0.35
        : synLines >= 8
          ? 1.1
          : hasFullSynergy
            ? 1.0
            : synLines === 3
              ? 0.68
              : synLines === 2
                ? 0.6
                : 0.34;
      const mgrFitScale = isStoryFocus
        ? 1.0
        : mgrFit.isMatch
          ? 1.0
          : managerTraitId !== null
            ? 0.68
            : 1.0;
      // Low-OVR gems enjoy modest extra ignition odds when supported tactically;
      // OVR 85-86 balances cleanly with missing Synergy or missing Manager Fit.
      // Story focus stars keep healthy single-season ignition odds even at OVR 85-89.
      const ovrIgniteScale = isStoryFocus
        ? player.ovr >= AWAKENING_SUPERSTAR_OVR_THRESHOLD
          ? 0.72
          : player.ovr >= 85
            ? 0.82
            : 1.05
        : player.ovr >= AWAKENING_SUPERSTAR_OVR_THRESHOLD
          ? 0.1
          : player.ovr === 87
            ? 0.38
            : player.ovr >= 85
              ? 0.62
              : hasIgniteSupport
                ? player.ovr <= 76
                  ? 1.15
                  : player.ovr <= 79
                    ? 1.1
                    : player.ovr <= 81
                      ? 1.05
                      : 1.0
                : 1.0;

      if (isDecisive && positionPenalty >= -3 && !cond?.injury) {
        const baseIgnite = 0.34;
        const fitBoost = (mgrFit.isMatch ? 0.09 : 0) + synergyBonus;
        const coachBoost = staffCoachId === 'sys_potential_dev' ? 0.07 : 0;
        const momBonus = isMom ? 0.08 : 0;
        const rawProb =
          (baseIgnite + fitBoost + coachBoost + momBonus) *
          synergyScale *
          mgrFitScale *
          ovrIgniteScale *
          Math.max(0.55, teamCountMult);
        const minFloor = isStoryFocus
          ? synLines >= 2
            ? 0.16
            : 0.05
          : hasFullSynergy && player.ovr <= FOCUSED_DEVELOPMENT_STANDARD_MAX_OVR
            ? 0.14
            : hasIgniteSupport && player.ovr <= FOCUSED_DEVELOPMENT_STANDARD_MAX_OVR
              ? 0.09
              : 0.01;
        effectiveProb = clamp(rawProb, minFloor, 0.68);
        if (isMom) decisivePremonitionReason = 'MOM 활약';
        else if (decisiveBigMatch) decisivePremonitionReason = '강팀전 활약';
        else if (consecutiveGA) decisivePremonitionReason = '연속 공격포인트';
        else if (decisiveDefense) decisivePremonitionReason = cleanSheet ? '무실점 경기' : '수비 활약';
      } else if (
        rating >= 7.2 &&
        positionPenalty === 0 &&
        !cond?.injury
      ) {
        const passiveProb =
          0.18 *
          synergyScale *
          mgrFitScale *
          ovrIgniteScale *
          Math.max(0.55, teamCountMult);
        effectiveProb = clamp(passiveProb, 0.005, 0.22);
      }
    } else if (focusedModeActive) {
      if (isFocused && !inPremonition && !isHistoricMvpSeason) {
        // Focused prospect still building up to premonition: Story focus stars are not harshly suppressed
        effectiveProb *= isStoryFocus ? 0.55 : 0.12;
      } else if (!isFocused && !isStoryFocus && !isHistoricMvpSeason) {
        // Suppress random unfocused players from stealing awakening slots!
        effectiveProb *= focusedSet.size > 0 ? 0.14 : 0.24;
      }
    }

    if (rng() < effectiveProb) {
      const ovrGain = rollAwakeningOvrGain(player.ovr, rng);
      if (ovrGain < AWAKENING_MIN_GAIN) continue;
      const draftRecord: PlayerAwakeningRecord = {
        originalOvr: player.ovr,
        ovrGain,
        round,
        competition,
        ...(seasonNumber !== undefined ? { awakenedSeasonNumber: seasonNumber } : {}),
        matchIndex: matchPlayedNumber,
        statDeltas: [],
      };
      const awakenedPlayer = applyAwakeningToPlayer(player, draftRecord);
      const finalRecord = awakenedPlayer.awakening!;
      const reasonParts: string[] = [];
      if (decisivePremonitionReason) {
        reasonParts.push(decisivePremonitionReason);
      } else if (goals >= 1 && assists >= 1) reasonParts.push(`${goals}골 ${assists}도움`);
      else if (goals >= 1) reasonParts.push(`${goals}골`);
      else if (assists >= 1) reasonParts.push(`${assists}도움`);
      else if (cleanSheet && (player.position === 'GK' || player.position === 'DF')) {
        reasonParts.push('무실점 경기');
      }
      if (rating >= 8.0) reasonParts.push(`평점 ${rating.toFixed(1)}`);
      if (mgrFit.isMatch) reasonParts.push('감독 궁합');
      else if (hasFullSynergy) reasonParts.push('팀 호흡');
      else if (
        formation &&
        positionPenalty === 0 &&
        !cond?.injury &&
        (cond?.consecutiveMatchesPlayed ?? 0) <= 5
      ) {
        reasonParts.push('주포지션 출전');
      }
      if (staffCoachId === 'sys_potential_dev') reasonParts.push('육성 코치의 지도');
      const [firstPart = '꾸준한 출전', secondPart] = reasonParts;
      const reasonLead = secondPart
        ? `${josa(firstPart, '과/와')} ${josa(secondPart, '으로/로')}`
        : josa(firstPart, '으로/로');
      const rareGainNote =
        finalRecord.ovrGain >= 9 ? ' 한 번에 이만큼 오르는 선수는 드뭅니다.' : '';
      const reason = `${reasonLead} 각성했습니다. 기본 OVR이 ${finalRecord.originalOvr}에서 ${awakenedPlayer.ovr}(+${finalRecord.ovrGain})${josaOf(awakenedPlayer.ovr, '으로/로')} 올랐습니다.${rareGainNote}`;

      const alert: AwakeningAlertItem = {
        id: `awk-${competition}-r${round}-${player.id}`,
        playerId: player.id,
        playerName: player.name,
        position: player.position,
        mainPosition: player.mainPositions[0] ?? (player.position === 'GK' ? 'GK' : 'CM'),
        age: player.age,
        nationality: player.nationality,
        nationalityCode: player.nationalityCode,
        originalOvr: finalRecord.originalOvr,
        newOvr: awakenedPlayer.ovr,
        ovrGain: finalRecord.ovrGain,
        round,
        competition,
        statDeltas: finalRecord.statDeltas,
        reason,
      };
      return {
        triggered: true,
        awakenedPlayer,
        record: finalRecord,
        alert,
        nextProgressByPlayerId,
        premonitionTriggered,
        newPremonition,
        premonitionAlert,
      };
    }
  }

  return none;
}

export interface DraftAwakeningPotentialHint {
  level: 'high' | 'good';
  shortLabel: string; // '포텐↑' | '육성'
  expectedGainText: string; // e.g. '+3~+6'
  tooltip: string;
}

/**
 * Computes a concise, restrained awakening-potential hint for draft candidate cards.
 * Returns null for Classics (`isLegend`), already-awakened players, or high-OVR stars (`>= 85`)
 * so cards stay clean and clutter-free while clearly flagging high-efficiency Focused Development gems.
 */
export function evaluateDraftAwakeningPotential(
  player: Pick<
    Player,
    | 'ovr'
    | 'isLegend'
    | 'awakening'
    | 'position'
    | 'mainPositions'
    | 'secondaryPositions'
    | 'playstyles'
  >,
  options: {
    managerTraitId: ManagerTraitId | null;
    targetSubPosition?: import('../types/player').SubPosition;
    expectedLinkCount?: number;
    /** True when the candidate is currently previewed on a bench slot (no active starter synergy lines) */
    isBenchSlot?: boolean;
  },
): DraftAwakeningPotentialHint | null {
  if (
    player.isLegend ||
    player.awakening ||
    player.ovr > FOCUSED_DEVELOPMENT_STANDARD_MAX_OVR
  ) {
    return null;
  }
  if (options.isBenchSlot) return null;

  const { managerTraitId, targetSubPosition, expectedLinkCount = 0 } = options;
  const mgrFit = evaluateManagerPlayerSynergy(
    player as Player,
    managerTraitId,
  );
  const posFit = targetSubPosition
    ? evaluatePositionFit(player as Player, targetSubPosition, managerTraitId)
    : null;
  const naturalFit = !posFit || posFit.penalty === 0;
  if (!naturalFit) return null;

  const range = getAwakeningExpectedGainRange(player.ovr);
  const expectedGainText =
    range.min === range.max ? `+${range.min}` : `+${range.min}~+${range.max}`;

  const reasons: string[] = [];
  if (player.ovr <= 76) reasons.push('숨은 원석');
  else if (player.ovr <= 79) reasons.push('아주 높은 잠재력');
  else if (player.ovr <= 81) reasons.push('높은 잠재력');
  else reasons.push('잠재력 있음');
  if (mgrFit.isMatch) reasons.push('감독 궁합 ✓');
  if (expectedLinkCount >= AWAKENING_FULL_SYNERGY_MIN_LINES) {
    reasons.push(`시너지 ${expectedLinkCount}선 ✓`);
  } else if (expectedLinkCount >= 2) {
    reasons.push(`시너지 ${expectedLinkCount}선 (4선 이상 권장)`);
  }
  if (posFit) reasons.push('주포지션 ✓');

  // High tier: low/mid OVR + natural fit + manager match + (4+ links or <=81 raw gem) -> top Focused Dev pick
  if (
    mgrFit.isMatch &&
    (expectedLinkCount >= AWAKENING_FULL_SYNERGY_MIN_LINES || player.ovr <= 81)
  ) {
    return {
      level: 'high',
      shortLabel: '포텐↑',
      expectedGainText,
      tooltip: `집중 육성 1순위, 각성하면 OVR ${expectedGainText} (${reasons.join(' · ')})`,
    };
  }

  // Good tier: low/mid OVR + natural fit + (manager match OR 4+ synergy links OR <=79 raw gem)
  if (
    mgrFit.isMatch ||
    expectedLinkCount >= AWAKENING_FULL_SYNERGY_MIN_LINES ||
    player.ovr <= 79
  ) {
    return {
      level: 'good',
      shortLabel: '육성',
      expectedGainText,
      tooltip: `집중 육성 추천, 각성하면 OVR ${expectedGainText} (${reasons.join(' · ')})`,
    };
  }

  return null;
}

export interface SquadAwakeningReadinessSummary {
  eligible: boolean;
  canDesignateFocused: boolean;
  tierLabel: string;
  /** awakening-rate multiplier of the OVR tier (shown only in a tooltip) */
  tierRateMultiplier: number;
  expectedGainText: string;
  checks: { label: string; ok: boolean }[];
}

/**
 * Compact 1-line awakening readiness breakdown for PlayerDetailModal.
 */
export function evaluateSquadAwakeningReadiness(params: {
  player: Player;
  managerTraitId: ManagerTraitId | null;
  slotSynergy?: PlayerSlotSynergy | null;
  condition?: PlayerConditionMap[string] | null;
  positionPenalty?: number;
}): SquadAwakeningReadinessSummary | null {
  const { player, managerTraitId, slotSynergy, condition, positionPenalty = 0 } = params;
  if (player.isLegend || player.awakening || player.ovr > FOCUSED_DEVELOPMENT_MAX_OVR) {
    return null;
  }

  const range = getAwakeningExpectedGainRange(player.ovr);
  const expectedGainText =
    range.min === range.max ? `+${range.min}` : `+${range.min}~+${range.max}`;
  const mgrFit = evaluateManagerPlayerSynergy(player, managerTraitId);
  const synOk = getEffectiveSynergyLineCount(slotSynergy) >= AWAKENING_FULL_SYNERGY_MIN_LINES;
  const posOk = positionPenalty === 0;
  const moraleOk = (condition?.morale ?? 0) >= 0 && !condition?.injury;

  const mult = getAwakeningTierRateMultiplier(player.ovr);
  const tierLabel =
    player.ovr <= 76
      ? '숨은 원석'
      : player.ovr <= 79
        ? '아주 높은 잠재력'
        : player.ovr <= 81
          ? '높은 잠재력'
          : player.ovr <= 84
            ? '잠재력 있음'
            : player.ovr <= 87
              ? 'OVR이 높아 육성 느림'
              : '육성 거의 안 됨';

  return {
    eligible: true,
    canDesignateFocused: isEligibleForFocusedDevelopment(player),
    tierLabel,
    tierRateMultiplier: mult,
    expectedGainText,
    checks: [
      { label: '감독 궁합', ok: mgrFit.isMatch },
      { label: `시너지 ${AWAKENING_FULL_SYNERGY_MIN_LINES}선 이상`, ok: synOk },
      { label: '주포지션', ok: posOk },
      { label: '컨디션·사기', ok: moraleOk },
    ],
  };
}


// ── v11.3.0 Season-scoped awakening helpers (single source of truth) ─────────
//
// A player's `awakening` record is PERMANENT (boosted OVR/attrs, ember card frame, lifetime 1x lock)
// and stays on the player in Seasons 2 and 3. "This season's awakening" lists (training ground,
// season summary, harvest showcase, team story, news) must only contain players whose record was
// created in the current dynasty season. Every such list goes through these helpers.

export type AwakeningSeasonNumber = 1 | 2 | 3;

/** Season the record belongs to. Unstamped records predate season stamping and count as Season 1. */
export function resolveAwakenedSeasonNumber(
  record: PlayerAwakeningRecord | null | undefined,
): AwakeningSeasonNumber | null {
  if (!record) return null;
  return record.awakenedSeasonNumber ?? 1;
}

/** True only when the record was created in `seasonNumber` (the player's lifetime boost is irrelevant). */
export function isAwakeningRecordFromSeason(
  record: PlayerAwakeningRecord | null | undefined,
  seasonNumber: number,
): boolean {
  const resolved = resolveAwakenedSeasonNumber(record);
  return resolved !== null && resolved === seasonNumber;
}

/** True when the player newly awakened in `seasonNumber`. */
export function isAwakenedThisSeason(
  player: Pick<Player, 'awakening'> | null | undefined,
  seasonNumber: number,
): boolean {
  return Boolean(player && isAwakeningRecordFromSeason(player.awakening, seasonNumber));
}

/** True when the player carries an awakening from an EARLIER season (franchise star, not "this season"). */
export function isAwakenedPriorSeason(
  player: Pick<Player, 'awakening'> | null | undefined,
  seasonNumber: number,
): boolean {
  const resolved = resolveAwakenedSeasonNumber(player?.awakening);
  return resolved !== null && resolved < seasonNumber;
}

/** Players of the squad who awakened in `seasonNumber`, biggest gain first. */
export function getThisSeasonAwakenedPlayers<T extends Pick<Player, 'awakening'>>(
  squad: readonly (T | null | undefined)[],
  seasonNumber: number,
): T[] {
  return squad
    .filter((p): p is T => Boolean(p) && isAwakenedThisSeason(p, seasonNumber))
    .sort((a, b) => (b.awakening?.ovrGain ?? 0) - (a.awakening?.ovrGain ?? 0));
}

/** Season map (`season.awakenedPlayers`) restricted to records created in `seasonNumber`. */
export function filterAwakenedMapToSeason(
  map: Record<string, PlayerAwakeningRecord> | null | undefined,
  seasonNumber: number,
): Record<string, PlayerAwakeningRecord> {
  const out: Record<string, PlayerAwakeningRecord> = {};
  for (const [id, rec] of Object.entries(map ?? {})) {
    if (isAwakeningRecordFromSeason(rec, seasonNumber)) out[id] = rec;
  }
  return out;
}

/**
 * Save-restore repair: infers the season of an unstamped record from the frozen end-of-season
 * dynasty snapshots (a player who already carried the awakening when Season N ended awakened in
 * Season N or earlier). Records with no snapshot evidence are left as-is.
 */
export function inferAwakeningSeasonFromSnapshots(
  playerId: string,
  record: PlayerAwakeningRecord,
  snapshots: readonly {
    seasonNumber: AwakeningSeasonNumber;
    startersSnapshot?: { id: string; awakening?: PlayerAwakeningRecord }[];
    benchSnapshot?: { id: string; awakening?: PlayerAwakeningRecord }[];
  }[],
): PlayerAwakeningRecord {
  if (record.awakenedSeasonNumber !== undefined) return record;
  const ordered = [...snapshots].sort((a, b) => a.seasonNumber - b.seasonNumber);
  for (const snap of ordered) {
    const members = [...(snap.startersSnapshot ?? []), ...(snap.benchSnapshot ?? [])];
    if (members.some((m) => m.id === playerId && m.awakening)) {
      return { ...record, awakenedSeasonNumber: snap.seasonNumber };
    }
  }
  return record;
}

// ── v11.5.0 Awakening is the user's club's system only ───────────────────────
//
// `player.awakening` (ember frame, upkeep discount, training-ground history, lifetime 1x lock) may only
// sit on players the user's own training ground awakened. Other clubs' prospects grow through plain
// offseason growth and never receive a record.

/**
 * Signature of the pre-v11.5 other-club offseason breakout record (`round: 0` league, never produced
 * by a real match: user awakenings always carry the match round, which starts at 1).
 */
export function isForeignAwakeningRecord(
  record: PlayerAwakeningRecord | null | undefined,
): boolean {
  return Boolean(record && record.round === 0 && record.competition === 'league');
}

/**
 * Player as he exists at a club other than the user's: grown stats stay, the awakening record is
 * dropped. A record the user's club created leaves `awakeningSpent` behind (lifetime lock on return);
 * a foreign record leaves nothing, so the user may still develop him.
 */
export function stripAwakeningForOtherClub(player: Player): Player {
  if (!player.awakening) return player;
  const { awakening, ...rest } = player;
  return isForeignAwakeningRecord(awakening) ? rest : { ...rest, awakeningSpent: true };
}

/** Roster map with every awakening record dropped (same reference when nothing changes). */
export function stripAwakeningFromOtherClubRosters(
  rosters: Record<string, Player[]>,
): Record<string, Player[]> {
  let changed = false;
  const out: Record<string, Player[]> = {};
  for (const [clubId, roster] of Object.entries(rosters)) {
    if (roster.some((p) => p.awakening)) {
      changed = true;
      out[clubId] = roster.map(stripAwakeningForOtherClub);
    } else {
      out[clubId] = roster;
    }
  }
  return changed ? out : rosters;
}

/**
 * Old-save repair for a user squad member: a foreign-origin record is converted to plain grown stats
 * (OVR/attributes untouched). Records created by the user's training ground are returned as-is.
 */
export function dropForeignAwakeningFromUserPlayer<T extends Pick<Player, 'awakening'>>(
  player: T,
): T {
  if (!isForeignAwakeningRecord(player.awakening)) return player;
  const { awakening: _foreign, ...rest } = player;
  return rest as T;
}
