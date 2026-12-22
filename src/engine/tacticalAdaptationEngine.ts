import type {
  AiManagerProfile,
  FormationId,
  ManagerTraitId,
  StaffCoachId,
  TacticalAdaptationAlert,
  TacticalAdaptationState,
  TacticalExposureTier,
  TacticalHistoryEntry,
} from '../types/game';
import type { TacticId } from '../types/league';
import { josa } from '../utils/josa';
import { getBestCounterTactic, TACTICS } from './tacticEngine';

/**
 * AI Pre-Match Tactical Adaptation (Repeated Pattern Counter) Engine
 *
 * Tracks the user's recent 8 matches of `(formation, tactic)` usage.
 * - Repeating the exact same `(formation, tactic)` builds `exposureScore` (0..100) gradually,
 *   entering `'warning'` around 5 consecutive matches and reaching `'danger'` (`파훼 경계`, >= 72)
 *   at 8 consecutive identical matches.
 * - Varying either the formation or the tactic naturally drops exposure back to `'low'`.
 * - Higher-OVR AI managers (`aiManagers.ts`, especially elite OVR 85+ tacticians) read high exposure
 *   and deploy unpredicted kickoff or 1st-half counter tactics plus calibrated pattern-read penalties.
 * - `sys_tactical_mastery` assistant coach mitigates exposure buildup by 45%.
 * - `total_football` manager mitigates buildup by 38%, halves partial-variation residue and takes
 *   40% less counter damage (coach + manager buildup mitigation capped at 60% combined).
 */
export const ADAPTATION_HISTORY_WINDOW = 8;
export const EXPOSURE_WARNING_THRESHOLD = 45;
export const EXPOSURE_DANGER_THRESHOLD = 72;
export const EXPOSURE_RESET_ALERT_BELOW = 35;
export const ELITE_AI_COUNTER_OVR_THRESHOLD = 85;
export const COACH_ADAPTATION_MITIGATION = 0.45; // -45% buildup with Tactical Mastery Coach
// v11.5 Total Football identity: fluid positional switching neutralises opponent analysis
export const TOTAL_FOOTBALL_EXPOSURE_MITIGATION = 0.38; // -38% exposure buildup
export const TOTAL_FOOTBALL_VARIATION_RESIDUAL_MULT = 0.5; // partial (formation-only / tactic-only) residue halved
export const TOTAL_FOOTBALL_COUNTER_DAMAGE_REDUCTION = 0.4; // -40% counter penalties / xG damage
export const MAX_COMBINED_EXPOSURE_MITIGATION = 0.6; // Coach + Total Football combined cap (-60%)

/**
 * Share of raw exposure that remains (0.40..1.00) after the Tactical Mastery coach and the Total Football manager.
 * Multiplicative stacking (0.55 * 0.62 = 0.341) is floored at 0.40, i.e. combined mitigation is capped at -60%.
 */
export function getExposureKeepMultiplier(
  staffCoachId?: StaffCoachId | null,
  managerTraitId?: ManagerTraitId | null,
): number {
  const coachKeep =
    staffCoachId === 'sys_tactical_mastery' ? 1 - COACH_ADAPTATION_MITIGATION : 1;
  const traitKeep =
    managerTraitId === 'total_football' ? 1 - TOTAL_FOOTBALL_EXPOSURE_MITIGATION : 1;
  return Math.max(1 - MAX_COMBINED_EXPOSURE_MITIGATION, coachKeep * traitKeep);
}

const RECENCY_WEIGHTS = [1.15, 1.05, 0.95, 0.88, 0.82, 0.76, 0.7, 0.64] as const;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function smoothstep01(t: number): number {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

/**
 * v12.63.0 — continuous counter curves (no 45 gate, no 72 / OVR 85 / streak 10 · 14 steps).
 * Severity starts at exposure 36 (four straight matches) and reaches 1.0 at 74, smoothly.
 */
export const COUNTER_SEVERITY_START = 36;
export const COUNTER_SEVERITY_FULL = 74;

export function counterSeverityCurve(exposureScore: number): number {
  return smoothstep01(
    (exposureScore - COUNTER_SEVERITY_START) / (COUNTER_SEVERITY_FULL - COUNTER_SEVERITY_START),
  );
}

/** 0 at exposure 45 → 1 at 76: how deep into "danger" the read is (replaces the tier === 'danger' gate). */
export function counterDangerRamp(exposureScore: number): number {
  return smoothstep01((exposureScore - EXPOSURE_WARNING_THRESHOLD) / 31);
}

/** Manager reading ability 0.30..1.00 from OVR (unchanged line: (ovr - 70) / 16). */
export function counterIntelScale(aiManagerOvr: number): number {
  return clamp((aiManagerOvr - 70) / 16, 0.3, 1.0);
}

/** Sharp-read multiplier 1.00..1.15: grows with both danger depth and manager OVR 78 → 86. */
export function counterEliteReadMult(exposureScore: number, aiManagerOvr: number): number {
  return 1 + 0.15 * counterDangerRamp(exposureScore) * clamp((aiManagerOvr - 78) / 8, 0, 1);
}

/** Rigidity escalation 1.00..1.35: grows from 8 to 14 straight identical matches, scaled by danger depth. */
export function counterRigidityMult(exposureScore: number, consecutiveExactStreak: number): number {
  return 1 + 0.35 * clamp((consecutiveExactStreak - 8) / 6, 0, 1) * counterDangerRamp(exposureScore);
}

/**
 * Chance (0..0.98) that the opposing manager deploys the ideal counter tactic instead of the previewed one.
 * Continuous in exposure, manager OVR and rigidity (replaces the OVR 88 / 85 / 80 tiers).
 */
export function estimateCounterSwitchChance(params: {
  exposureScore: number;
  aiManagerOvr: number;
  consecutiveExactStreak?: number;
}): number {
  const { exposureScore, aiManagerOvr, consecutiveExactStreak = 0 } = params;
  const readiness = smoothstep01((exposureScore - COUNTER_SEVERITY_START) / 20);
  if (readiness <= 0) return 0;
  const t = clamp((aiManagerOvr - 72) / 18, 0, 1);
  const danger = counterDangerRamp(exposureScore);
  const rigidity = clamp((consecutiveExactStreak - 8) / 6, 0, 1) * danger;
  const base = 0.05 + 0.55 * t + danger * (0.15 + 0.35 * t) + 0.12 * rigidity;
  return round2(clamp(readiness * base, 0, 0.98));
}

export function createInitialTacticalAdaptationState(): TacticalAdaptationState {
  return {
    history: [],
    highestAlertedTier: 'low',
    pendingAlert: null,
  };
}

/**
 * Seeds mild initial tactical exposure (~3 recent matches equivalent) for a defending league champion
 * entering Dynasty Season 2 or 3, reflecting opponents studying the champion's title-winning blueprint.
 */
export function createDefendingChampionTacticalAdaptationState(
  formation: FormationId,
  tactic: TacticId,
): TacticalAdaptationState {
  return {
    history: [
      { formation, tactic, round: 0, competition: 'league' },
      { formation, tactic, round: 0, competition: 'league' },
      { formation, tactic, round: 0, competition: 'league' },
    ],
    highestAlertedTier: 'low',
    pendingAlert: null,
  };
}

export interface TacticalExposureEvaluation {
  rawExposureScore: number; // 0..100 before coach mitigation
  exposureScore: number; // 0..100 effective exposure
  tier: TacticalExposureTier;
  tierLabel: string;
  consecutiveExactStreak: number;
  exactMatchesInWindow: number;
  mitigatedByCoach: boolean;
  /** True when the Total Football manager trait reduced exposure buildup */
  mitigatedByManager?: boolean;
}

export function getExposureTier(score: number): TacticalExposureTier {
  if (score >= EXPOSURE_DANGER_THRESHOLD) return 'danger';
  if (score >= EXPOSURE_WARNING_THRESHOLD) return 'warning';
  return 'low';
}

export function getExposureTierLabel(tier: TacticalExposureTier): string {
  if (tier === 'danger') return '파훼 경계';
  if (tier === 'warning') return '주의';
  return '낮음';
}

/**
 * Evaluates how predictable the user's upcoming `(formation, tactic)` is based on
 * the recent 8-match history.
 * Calibrated progression for consecutive identical `(formation, tactic)`:
 * 1:10, 2:19, 3:27, 4:36 (low) -> 5:46, 6:57, 7:67 (warning) -> 8:76 (danger).
 */
export function evaluateTacticalExposure(params: {
  history: readonly TacticalHistoryEntry[];
  formation: FormationId;
  tactic: TacticId;
  staffCoachId?: StaffCoachId | null;
  managerTraitId?: ManagerTraitId | null;
}): TacticalExposureEvaluation {
  const {
    history,
    formation,
    tactic,
    staffCoachId = null,
    managerTraitId = null,
  } = params;
  const recent = history.slice(-ADAPTATION_HISTORY_WINDOW);
  const mitigatedByCoach = staffCoachId === 'sys_tactical_mastery';
  const mitigatedByManager = managerTraitId === 'total_football';
  const partialMult = mitigatedByManager
    ? TOTAL_FOOTBALL_VARIATION_RESIDUAL_MULT
    : 1;

  if (recent.length === 0) {
    return {
      rawExposureScore: 0,
      exposureScore: 0,
      tier: 'low',
      tierLabel: getExposureTierLabel('low'),
      consecutiveExactStreak: 0,
      exactMatchesInWindow: 0,
      mitigatedByCoach,
      mitigatedByManager,
    };
  }

  let raw = 0;
  let exactMatchesInWindow = 0;

  // Iterate newest -> oldest
  for (let lag = 0; lag < recent.length; lag += 1) {
    const entry = recent[recent.length - 1 - lag];
    const w = RECENCY_WEIGHTS[lag] ?? 0.6;
    const sameForm = entry.formation === formation;
    const sameTac = entry.tactic === tactic;
    if (sameForm && sameTac) {
      raw += 8.5 * w;
      exactMatchesInWindow += 1;
    } else if (sameTac) {
      raw += 3.0 * w * partialMult;
    } else if (sameForm) {
      raw += 2.4 * w * partialMult;
    }
  }

  // Consecutive identical `(formation, tactic)` streak looking backwards across stored history (up to 18 matches)
  let consecutiveExactStreak = 0;
  for (let i = history.length - 1; i >= 0; i -= 1) {
    if (history[i].formation === formation && history[i].tactic === tactic) {
      consecutiveExactStreak += 1;
    } else {
      break;
    }
  }

  if (consecutiveExactStreak >= 8) raw += 17;
  else if (consecutiveExactStreak === 7) raw += 13;
  else if (consecutiveExactStreak === 6) raw += 9;
  else if (consecutiveExactStreak === 5) raw += 5;
  else if (consecutiveExactStreak === 4) raw += 2;

  const rawExposureScore = clamp(Math.round(raw), 0, 100);
  const keepMult = getExposureKeepMultiplier(staffCoachId, managerTraitId);
  const exposureScore =
    keepMult < 1
      ? clamp(Math.round(rawExposureScore * keepMult), 0, 100)
      : rawExposureScore;
  const tier = getExposureTier(exposureScore);

  return {
    rawExposureScore,
    exposureScore,
    tier,
    tierLabel: getExposureTierLabel(tier),
    consecutiveExactStreak,
    exactMatchesInWindow,
    mitigatedByCoach,
    mitigatedByManager,
  };
}

export const ADAPTATION_STREAK_HISTORY_LIMIT = 18;
export const ADAPTATION_MAX_ATT_PENALTY = 3.0;
export const ADAPTATION_MAX_MID_PENALTY = 3.2;
export const ADAPTATION_MAX_DEF_PENALTY = 2.8;
export const ADAPTATION_MAX_AI_XG_BONUS = 0.34;
export const ADAPTATION_MAX_USER_XG_PENALTY = 0.30;
export const ADAPTATION_MAX_AI_OPP_XG_PENALTY = 0.17;
export const ADAPTATION_MAX_POSSESSION_PENALTY = 4.6;
export const ADAPTATION_MAX_MATCHUP_OVR_PENALTY = 1.8;

export interface AiPreMatchCounterEvaluation {
  exposureScore: number;
  tier: TacticalExposureTier;
  aiManagerOvr: number;
  aiIntelScale: number; // 0.30 .. 1.00
  counterStrength: number; // 0 .. 1.00
  responseLevelLabel: '없음' | '제한적' | '맞춤 대응' | '정밀 파훼';
  /** Optional counter tactic the AI manager deploys against the user's predictable style */
  overrideAiTactic: TacticId | null;
  /** Whether the counter deploys from kickoff or as a 1st-half tactical twist */
  counterTiming: 'kickoff' | 'first_half' | null;
  /** Minute when the counter takes effect (0 for kickoff, 18..28 for 1st-half twist) */
  counterMinute: number;
  /** User line penalties (<= 0) */
  userAttPenalty: number;
  userMidPenalty: number;
  userDefPenalty: number;
  /** Opponent xG boost, user xG suppression & opponent defensive organization bonus */
  aiXgBonus: number;
  userXgPenalty: number;
  aiOppXgPenalty: number;
  /** Possession loss (%) & tactical matchup OVR shift applied against the user */
  possessionPenalty: number;
  matchupOvrPenalty: number;
}

/**
 * Derives a normalized 0..1 counter severity for 2D pitch simulation doctrine adjustments.
 */
export function computePitchCounterSeverity(
  exposureScore: number,
  aiManagerOvr: number,
  userManagerTraitId?: ManagerTraitId | null,
): number {
  const severity = counterSeverityCurve(exposureScore);
  if (severity <= 0) return 0;
  const damageMult =
    userManagerTraitId === 'total_football'
      ? 1 - TOTAL_FOOTBALL_COUNTER_DAMAGE_REDUCTION
      : 1;
  return round2(
    clamp(
      severity * counterIntelScale(aiManagerOvr) * counterEliteReadMult(exposureScore, aiManagerOvr),
      0,
      1.0,
    ) * damageMult,
  );
}

/**
 * Evaluates how strongly an AI manager counters the user's repeated pattern before/during the 1st half.
 * Scales directly with `aiManager.ovr` (from `aiManagers.ts`) so elite tacticians
 * punish rigid patterns decisively with unpredicted counter tactics and steep match penalties,
 * mid-table managers apply meaningful tactical counters once tape builds up,
 * and persistent rigidity escalates penalties further (smoothly up to +35% at 14 straight matches).
 * v12.63.0: severity, sharp-read, rigidity and switch chance are continuous curves (no gates or tiers).
 */
export function evaluateAiPreMatchCounter(params: {
  exposure: TacticalExposureEvaluation;
  userTactic: TacticId;
  aiDefaultTactic: TacticId;
  aiManager: Pick<AiManagerProfile, 'ovr' | 'traitId' | 'preferredTactics'>;
  /** User manager trait: `total_football` shrugs off 40% of every counter penalty */
  userManagerTraitId?: ManagerTraitId | null;
  rng?: () => number;
}): AiPreMatchCounterEvaluation {
  const {
    exposure,
    userTactic,
    aiDefaultTactic,
    aiManager,
    userManagerTraitId = null,
    rng,
  } = params;
  const aiManagerOvr = aiManager.ovr;
  const aiIntelScale = round2(counterIntelScale(aiManagerOvr));
  const baseSeverity = counterSeverityCurve(exposure.exposureScore);

  if (baseSeverity <= 0) {
    return {
      exposureScore: exposure.exposureScore,
      tier: exposure.tier,
      aiManagerOvr,
      aiIntelScale,
      counterStrength: 0,
      responseLevelLabel: '없음',
      overrideAiTactic: null,
      counterTiming: null,
      counterMinute: 0,
      userAttPenalty: 0,
      userMidPenalty: 0,
      userDefPenalty: 0,
      aiXgBonus: 0,
      userXgPenalty: 0,
      aiOppXgPenalty: 0,
      possessionPenalty: 0,
      matchupOvrPenalty: 0,
    };
  }

  // v12.63.0: every factor is a continuous curve — no exposure gate, no OVR tiers, no streak steps
  const counterStrength = round2(
    clamp(
      baseSeverity * counterIntelScale(aiManagerOvr) * counterEliteReadMult(exposure.exposureScore, aiManagerOvr),
      0,
      1.0,
    ),
  );
  const rigidityMult = counterRigidityMult(exposure.exposureScore, exposure.consecutiveExactStreak);
  const counterDamageMult =
    userManagerTraitId === 'total_football'
      ? 1 - TOTAL_FOOTBALL_COUNTER_DAMAGE_REDUCTION
      : 1;
  const effectivePenaltyScale = counterStrength * rigidityMult * counterDamageMult;

  // Whether the opposing manager switches its 1st-half tactic to counter the user's predictable style
  const idealCounter = getBestCounterTactic(userTactic);
  let overrideAiTactic: TacticId | null = null;
  let counterTiming: 'kickoff' | 'first_half' | null = null;
  let counterMinute = 0;

  if (idealCounter !== aiDefaultTactic) {
    const switchProb = estimateCounterSwitchChance({
      exposureScore: exposure.exposureScore,
      aiManagerOvr,
      consecutiveExactStreak: exposure.consecutiveExactStreak,
    });
    const roll = rng ? rng() : 0.5;
    if (roll < switchProb) {
      overrideAiTactic = idealCounter;
      // Either ambush right from kickoff OR twist mid-1st-half (18'~28')
      const timingRoll = rng ? rng() : roll;
      if (timingRoll < 0.62) {
        counterTiming = 'kickoff';
        counterMinute = 0;
      } else {
        counterTiming = 'first_half';
        counterMinute = 18 + Math.floor(((timingRoll - 0.62) / 0.38) * 11);
      }
    }
  }

  const userAttPenalty = -round2(effectivePenaltyScale * ADAPTATION_MAX_ATT_PENALTY);
  const userMidPenalty = -round2(effectivePenaltyScale * ADAPTATION_MAX_MID_PENALTY);
  const userDefPenalty = -round2(effectivePenaltyScale * ADAPTATION_MAX_DEF_PENALTY);
  const aiXgBonus = round2(effectivePenaltyScale * ADAPTATION_MAX_AI_XG_BONUS);
  const userXgPenalty = round2(effectivePenaltyScale * ADAPTATION_MAX_USER_XG_PENALTY);
  const aiOppXgPenalty = round2(effectivePenaltyScale * ADAPTATION_MAX_AI_OPP_XG_PENALTY);
  const possessionPenalty = round2(effectivePenaltyScale * ADAPTATION_MAX_POSSESSION_PENALTY);
  const matchupOvrPenalty = round2(effectivePenaltyScale * ADAPTATION_MAX_MATCHUP_OVR_PENALTY);

  const responseLevelLabel: AiPreMatchCounterEvaluation['responseLevelLabel'] =
    counterStrength >= 0.62
      ? '정밀 파훼'
      : counterStrength >= 0.32
        ? '맞춤 대응'
        : '제한적';

  return {
    exposureScore: exposure.exposureScore,
    tier: exposure.tier,
    aiManagerOvr,
    aiIntelScale,
    counterStrength,
    responseLevelLabel,
    overrideAiTactic,
    counterTiming,
    counterMinute,
    userAttPenalty,
    userMidPenalty,
    userDefPenalty,
    aiXgBonus,
    userXgPenalty,
    aiOppXgPenalty,
    possessionPenalty,
    matchupOvrPenalty,
  };
}

/**
 * Records a completed user match into the rolling tactical adaptation history and checks whether
 * a non-spam `'danger'` (`파훼 경계`) scouting popup should be queued.
 *
 * Popup & Anti-Spam Rules (v9.1):
 * - `'warning'` (`45..71`) NEVER triggers a modal popup (shown subtly on tactics room badge only).
 * - `'danger'` (`>= 72`, ~8 consecutive identical matches) triggers ONE scouting popup on entry.
 * - While staying in `'danger'`, the popup never re-fires.
 * - Once tactical variation drops exposure out of `'danger'`, the guard re-arms so a later
 *   re-entry into `'danger'` will notify cleanly once again.
 */
export function recordMatchTacticalAdaptation(params: {
  prev: TacticalAdaptationState | undefined | null;
  formation: FormationId;
  tactic: TacticId;
  round: number;
  competition: 'league' | 'cup' | 'ucl';
  staffCoachId?: StaffCoachId | null;
  managerTraitId?: ManagerTraitId | null;
  /** v12.41.0: focal point player of this match (feeds the 4-match read) */
  focalPointPlayerId?: string | null;
}): TacticalAdaptationState {
  const base = params.prev ?? createInitialTacticalAdaptationState();
  const nextHistory: TacticalHistoryEntry[] = [
    ...base.history,
    {
      formation: params.formation,
      tactic: params.tactic,
      round: params.round,
      competition: params.competition,
      ...(params.focalPointPlayerId ? { focalPointPlayerId: params.focalPointPlayerId } : {}),
    },
  ].slice(-ADAPTATION_STREAK_HISTORY_LIMIT);

  // Project exposure if user keeps the same formation & tactic into the next match
  const projected = evaluateTacticalExposure({
    history: nextHistory,
    formation: params.formation,
    tactic: params.tactic,
    staffCoachId: params.staffCoachId,
    managerTraitId: params.managerTraitId,
  });

  let nextHighest = base.highestAlertedTier;
  let pendingAlert: TacticalAdaptationAlert | null = base.pendingAlert;

  if (projected.tier === 'danger') {
    if (base.highestAlertedTier !== 'danger') {
      const streak = Math.max(1, projected.consecutiveExactStreak);
      nextHighest = 'danger';
      pendingAlert = {
        id: `adapt-${params.competition}-r${params.round}-danger`,
        tier: 'danger',
        exposureScore: projected.exposureScore,
        repeatedFormation: params.formation,
        repeatedTactic: params.tactic,
        consecutiveCount: streak,
        triggeredAtRound: params.round,
        headline: '상대가 우리 전술을 읽었습니다',
        detail: `최근 ${streak}경기 연속 같은 전술을 썼습니다(노출도 ${projected.exposureScore}/100). 다음 경기부터 상대가 맞춤 전술로 나올 수 있습니다.`,
      };
    }
  } else {
    // Dropped out of 'danger' via tactical variation -> re-arm for any future 'danger' re-entry
    nextHighest = 'low';
  }

  return {
    history: nextHistory,
    highestAlertedTier: nextHighest,
    pendingAlert,
  };
}

/**
 * v12.63.0 — assistant-coach auto-variation for skipped / instant matches.
 * Skipping never touches the tactics room, so a skipped season used to repeat one `(formation, tactic)`
 * into full counter danger. When the preferred tactic reaches the warning band, the assistant plays the
 * least-read alternative for that match (preferred → balanced → the rest, ties keep that order).
 * Direct play is untouched: an explicit next-match tactic always wins over this.
 */
export const SKIP_AUTO_VARIATION_TRIGGER = EXPOSURE_WARNING_THRESHOLD;
const AUTO_VARIATION_ORDER: readonly TacticId[] = [
  'balanced',
  'possession',
  'counter',
  'wingplay',
  'gegenpressing',
];

/** v12.91 the result window's line for a skipped match the assistant varied. */
export function coachVariationLine(from: TacticId, to: TacticId): string {
  return `기본 전술 ${josa(TACTICS[from].shortName, '이/가')} 읽혀 코치가 전술을 ${josa(TACTICS[to].shortName, '으로/로')} 바꿨습니다.`;
}

export function pickAutoVariedTactic(params: {
  history: readonly TacticalHistoryEntry[];
  formation: FormationId;
  preferred: TacticId;
  staffCoachId?: StaffCoachId | null;
  managerTraitId?: ManagerTraitId | null;
}): TacticId {
  const { history, formation, preferred, staffCoachId = null, managerTraitId = null } = params;
  const scoreOf = (tactic: TacticId) =>
    evaluateTacticalExposure({ history, formation, tactic, staffCoachId, managerTraitId }).exposureScore;
  const preferredScore = scoreOf(preferred);
  if (preferredScore < SKIP_AUTO_VARIATION_TRIGGER) return preferred;
  let best = preferred;
  let bestScore = preferredScore;
  for (const tactic of AUTO_VARIATION_ORDER) {
    if (tactic === preferred) continue;
    const score = scoreOf(tactic);
    if (score < bestScore) {
      best = tactic;
      bestScore = score;
    }
  }
  return best;
}
