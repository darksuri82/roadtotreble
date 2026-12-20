import { FORMATIONS } from '../data/formations';
import type { FormationId, ManagerTraitId } from '../types/game';
import type { AttackRouteId, TacticId } from '../types/league';
import type { Player, PlaystyleId, SubPosition } from '../types/player';
import {
  getFocalFamiliarityKey,
  getRoleFamiliarityKey,
  hasActiveOnPitchTactics,
  isDefensiveFocalMode,
  isGoalkeeperRoleId,
  isKeeperFocalMode,
  PLAYER_ROLE_DEFINITIONS,
  ROLE_FAMILIARITY_INITIAL,
  ROLE_FAMILIARITY_MAX,
  type FocalPointMode,
  type PlayerIndividualRoleAssignment,
  type PlayerRoleId,
  type PlayerTacticsConfig,
  type RoleAttributeKey,
  type RoleFamiliarityMap,
} from '../types/tactics';
import { getPlayerAttributes } from './attributeEngine';
import { evaluatePositionFit, getPrimaryPosition } from './positionEngine';
import { resolveTacticalAdaptation } from './managerCommandEngine';
import { josa } from '../utils/josa';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

export const BOTTLENECK_THRESHOLD = 74;
export const BOTTLENECK_PENALTY_SLOPE = 0.9;
export const PLAYSTYLE_AFFINITY_BONUS = 5;
export const PLAYSTYLE_CONFLICT_PENALTY = -3;
export const FOCAL_POINT_STAMINA_MULT = 1.15;
/**
 * v12.84.0 the defensive core axes run less than an attacking one: the line commander mostly
 * organises (+6 %), the breakwater chases the opposing ace down (+12 %).
 */
export const DEFENSIVE_FOCAL_STAMINA_MULT: Record<'line_marshal' | 'breakwater', number> = {
  line_marshal: 1.06,
  breakwater: 1.12,
};

/** v12.84.0 the extra running of the core axis by its kind (attacking modes keep +15 %). */
export function getFocalPointStaminaMult(mode: FocalPointMode): number {
  return isDefensiveFocalMode(mode) ? DEFENSIVE_FOCAL_STAMINA_MULT[mode] : FOCAL_POINT_STAMINA_MULT;
}
/**
 * v12.41.0: scale on the positive (above-68) suitability gain inside the internal overlay.
 * Trimmed ~35% so a well-suited role nudges zones instead of overwhelming squad quality.
 */
export const ROLE_SUITABILITY_GAIN_SCALE = 0.65;

export type RoleSuitabilityGrade = 'S' | 'A' | 'B' | 'C' | 'D';

export interface StatSuitabilityItem {
  key: RoleAttributeKey;
  label: string;
  value: number;
  isWeak: boolean;
}

export interface RoleSuitabilityResult {
  score: number; // 0..100
  grade: RoleSuitabilityGrade;
  keyStats: StatSuitabilityItem[];
  prefStats: StatSuitabilityItem[];
  playstyleBonus: number;
  positionPenalty: number;
  bottleneckPenalty: number;
  summary: string;
  warnings: string[];
}

export type SetPieceKind = 'penalty' | 'directFk' | 'cornerFk';

export interface SetPieceSuitabilityResult extends RoleSuitabilityResult {
  kind: SetPieceKind;
  /** Expected conversion probability (0..1) for PK/DirectFK or quality index for corners */
  expectedSuccessRate: number;
}

export interface RoleZoneModifiers {
  midfieldControl: number;
  flankAttack: number;
  flankDefense: number;
  highLineExposure: number;
  transitionThreat: number;
  boxPresence: number;
  boxCompactness: number;
  pressIntensity: number;
  pressResistance: number;
}

export interface RoleRouteModifiers {
  flankMult: number; // additive delta around 0 (applied as 1 + delta)
  centralMult: number;
  counterMult: number;
  pressStealMult: number;
  aerialMult: number;
  /** Positive means opponent steals more often from our risky buildup */
  oppPressStealDelta: number;
}

export interface RoleSynergyItem {
  id: string;
  label: string;
  detail: string;
  involvedPlayerIds: string[];
}

export interface RoleVacancyWarning {
  id: string;
  severity: 'warn' | 'danger';
  detail: string;
}

export interface RoleCombinationSynergyResult {
  synergies: RoleSynergyItem[];
  warnings: RoleVacancyWarning[];
  zoneModifiers: RoleZoneModifiers;
  routeModifiers: RoleRouteModifiers;
  /** 0..0.60 fraction of overlapping_wb OOP exposure mitigated by anchor/stopper cover */
  overlapCoverMitigation: number;
}

export interface TacticFormationRoleFitItem {
  id: string;
  kind: 'resonance' | 'dissonance';
  scope: 'tactic' | 'formation';
  severity?: 'warn' | 'danger';
  label: string;
  detail: string;
  involvedPlayerIds?: string[];
}

export interface TacticFormationRoleFitResult {
  items: TacticFormationRoleFitItem[];
  resonances: TacticFormationRoleFitItem[];
  dissonances: TacticFormationRoleFitItem[];
  /** Net resonance balance (-1 .. +1) */
  netScore: number;
  /** Symmetric tactical fit delta (-6 .. +5) */
  tacticalFitDelta: number;
  /** Symmetric offensive xG delta (-0.14 .. +0.14) */
  xgDelta: number;
  /** Symmetric defensive suppression delta (-0.14 .. +0.14; negative increases opponent chances/turnovers) */
  oppXgPenaltyDelta: number;
  zoneModifiers: RoleZoneModifiers;
  routeModifiers: RoleRouteModifiers;
  /** Average familiarity (%) across active roles & focal point */
  avgFamiliarityPct: number;
  tone: 'resonance' | 'dissonance' | 'neutral';
  summaryLine: string;
}

export type PlayerMatchupVerdict = 'advantage' | 'even' | 'risk';

export interface PlayerRoleMatchupItem {
  playerId: string;
  playerName: string;
  kind: 'role' | 'focal';
  roleId?: PlayerRoleId;
  focalMode?: FocalPointMode;
  label: string;
  verdict: PlayerMatchupVerdict;
  /** Normalized matchup edge (-1..+1) */
  edge: number;
  /** Raw stat/tactical duel delta */
  rawDelta: number;
  suitability: RoleSuitabilityResult;
  comment: string;
  /** v12.41.0: strongest direct role-vs-role counter against an opposing assigned role */
  counterRoleId?: PlayerRoleId;
  counterOppPlayerName?: string;
  /** Normalized counter edge (-0.3..+0.3): positive = our role counters theirs */
  counterDelta?: number;
}

export interface PlayerShareModifier {
  goalMult: number;
  assistMult: number;
  ratingMod: number;
  routeGoalBonus: Partial<Record<AttackRouteId, number>>;
  routeAssistBonus: Partial<Record<AttackRouteId, number>>;
}

export interface PlayerRoleMatchupReport {
  playerMatchups: PlayerRoleMatchupItem[];
  synergyReport: RoleCombinationSynergyResult;
  /** v12.14.0: Team Tactic × Formation × Role/Focal triple resonance & dissonance evaluation */
  tripleFit: TacticFormationRoleFitResult;
  zoneModifiers: RoleZoneModifiers;
  routeModifiers: RoleRouteModifiers;
  shareModifiers: Record<string, PlayerShareModifier>;
  staminaMultByPlayerId: Record<string, number>;
  roleEdgeByPlayerId: Record<string, { edge: number; suitability: number }>;
  xgBonusDelta: number;
  oppXgPenaltyDelta: number;
  /** v12.41.0: focal bonus share removed by the opposing manager's 4-match read (0 when inactive) */
  focalReadCutPct?: number;
}

export interface RoleMatchupTeamInput {
  starters: (Player | null)[];
  formation: FormationId;
  tactic: TacticId;
  managerTraitId: ManagerTraitId | null;
  managerOvr?: number;
  playerTactics?: PlayerTacticsConfig | null;
  roleFamiliarity?: RoleFamiliarityMap | null;
  /**
   * v12.41.0: fraction (0..0.65) of the focal point's xG / build-up bonus that the opposing
   * manager has already read after 4+ straight matches with the same focal player.
   */
  focalReadCutPct?: number;
  /** v12.41.0: execution weight (0..1) on this side's own positive role gains */
  roleImpactScale?: number;
  /** v12.79 the human manager's tactical command axis (20..90); unset for a club side */
  commandTactical?: number;
}

export interface OpponentTacticalSnapshot {
  pressIntensity: number;
  flankDefense: number;
  highLineExposure: number;
  boxCompactness: number;
  transitionThreat: number;
  midfieldControl: number;
}

const ATTR_KOREAN_LABELS: Record<RoleAttributeKey, string> = {
  sho: '슈팅',
  pas: '패스',
  cro: '크로스',
  dri: '드리블',
  aer: '공중볼',
  def: '수비',
  pac: '속도',
  phy: '피지컬',
  stamina: '체력',
  iq: 'IQ',
  gk_div: '다이빙',
  gk_han: '핸들링',
  gk_kic: '킥·빌드업',
  gk_ref: '반사신경',
  gk_pos: '위치선정',
};

/** Field players have no `attrs.gk`; their keeper skills are read as a weak fallback. */
const NON_KEEPER_GK_SKILL_CAP = 50;

export function readRoleAttr(player: Player, key: RoleAttributeKey): number {
  if (key === 'stamina') {
    return typeof player.stamina === 'number' && !Number.isNaN(player.stamina)
      ? clamp(Math.round(player.stamina), 40, 99)
      : 78;
  }
  const attrs = getPlayerAttributes(player);
  if (key === 'iq') return attrs.iq;
  if (
    key === 'gk_div' ||
    key === 'gk_han' ||
    key === 'gk_kic' ||
    key === 'gk_ref' ||
    key === 'gk_pos'
  ) {
    const gk = attrs.gk;
    if (!gk) return Math.min(NON_KEEPER_GK_SKILL_CAP, attrs.def);
    const sub = key.slice(3) as 'div' | 'han' | 'kic' | 'ref' | 'pos';
    return gk[sub];
  }
  return attrs[key];
}

function gradeFromScore(score: number): RoleSuitabilityGrade {
  if (score >= 88) return 'S';
  if (score >= 79) return 'A';
  if (score >= 69) return 'B';
  if (score >= 58) return 'C';
  return 'D';
}

function createZeroZoneModifiers(): RoleZoneModifiers {
  return {
    midfieldControl: 0,
    flankAttack: 0,
    flankDefense: 0,
    highLineExposure: 0,
    transitionThreat: 0,
    boxPresence: 0,
    boxCompactness: 0,
    pressIntensity: 0,
    pressResistance: 0,
  };
}

function createZeroRouteModifiers(): RoleRouteModifiers {
  return {
    flankMult: 0,
    centralMult: 0,
    counterMult: 0,
    pressStealMult: 0,
    aerialMult: 0,
    oppPressStealDelta: 0,
  };
}

function addZoneModifiers(target: RoleZoneModifiers, delta: Partial<RoleZoneModifiers>) {
  if (delta.midfieldControl) target.midfieldControl += delta.midfieldControl;
  if (delta.flankAttack) target.flankAttack += delta.flankAttack;
  if (delta.flankDefense) target.flankDefense += delta.flankDefense;
  if (delta.highLineExposure) target.highLineExposure += delta.highLineExposure;
  if (delta.transitionThreat) target.transitionThreat += delta.transitionThreat;
  if (delta.boxPresence) target.boxPresence += delta.boxPresence;
  if (delta.boxCompactness) target.boxCompactness += delta.boxCompactness;
  if (delta.pressIntensity) target.pressIntensity += delta.pressIntensity;
  if (delta.pressResistance) target.pressResistance += delta.pressResistance;
}

function addRouteModifiers(target: RoleRouteModifiers, delta: Partial<RoleRouteModifiers>) {
  if (delta.flankMult) target.flankMult += delta.flankMult;
  if (delta.centralMult) target.centralMult += delta.centralMult;
  if (delta.counterMult) target.counterMult += delta.counterMult;
  if (delta.pressStealMult) target.pressStealMult += delta.pressStealMult;
  if (delta.aerialMult) target.aerialMult += delta.aerialMult;
  if (delta.oppPressStealDelta) target.oppPressStealDelta += delta.oppPressStealDelta;
}

function evaluateWeightedSuitability(params: {
  player: Player;
  deployedSubPos: SubPosition;
  allowedSubPositions: readonly SubPosition[];
  keyKeys: readonly RoleAttributeKey[];
  prefKeys: readonly RoleAttributeKey[];
  affinityPlaystyles: readonly PlaystyleId[];
  conflictPlaystyles: readonly PlaystyleId[];
  roleLabel: string;
  managerTraitId?: ManagerTraitId | null;
  skipPositionCheck?: boolean;
  /** v12.41.0: GK-only role (sweeper keeper / line shot stopper) */
  goalkeeperRole?: boolean;
}): RoleSuitabilityResult {
  const {
    player,
    deployedSubPos,
    allowedSubPositions,
    keyKeys,
    prefKeys,
    affinityPlaystyles,
    conflictPlaystyles,
    roleLabel,
    managerTraitId = null,
    skipPositionCheck = false,
    goalkeeperRole = false,
  } = params;

  const warnings: string[] = [];

  const keyStats: StatSuitabilityItem[] = keyKeys.map((key) => {
    const value = readRoleAttr(player, key);
    const isWeak = value < BOTTLENECK_THRESHOLD;
    if (isWeak) {
      warnings.push(
        `핵심 능력치 ${ATTR_KOREAN_LABELS[key]}(${value}) 부족 — ${roleLabel} 수행 리스크`,
      );
    }
    return { key, label: ATTR_KOREAN_LABELS[key], value, isWeak };
  });

  const prefStats: StatSuitabilityItem[] = prefKeys.map((key) => {
    const value = readRoleAttr(player, key);
    return {
      key,
      label: ATTR_KOREAN_LABELS[key],
      value,
      isWeak: value < 68,
    };
  });

  const keyAvg =
    keyStats.length > 0
      ? keyStats.reduce((s, item) => s + item.value, 0) / keyStats.length
      : 75;
  const prefAvg =
    prefStats.length > 0
      ? prefStats.reduce((s, item) => s + item.value, 0) / prefStats.length
      : 75;

  // FM-style 2-stage weighted average: Key (65%) + Preferable (35%)
  const weightedBase = keyAvg * 0.65 + prefAvg * 0.35;

  // Bottleneck penalty for every Key stat < 74: (74 - stat) * 0.9
  let bottleneckPenalty = 0;
  for (const ks of keyStats) {
    if (ks.value < BOTTLENECK_THRESHOLD) {
      bottleneckPenalty += (BOTTLENECK_THRESHOLD - ks.value) * BOTTLENECK_PENALTY_SLOPE;
    }
  }
  bottleneckPenalty = round1(bottleneckPenalty);

  // Playstyle affinity (+5) / conflict (-3)
  let playstyleBonus = 0;
  const hasAffinity = player.playstyles.some((ps) => affinityPlaystyles.includes(ps));
  const hasConflict = player.playstyles.some((ps) => conflictPlaystyles.includes(ps));
  if (hasAffinity) {
    playstyleBonus = PLAYSTYLE_AFFINITY_BONUS;
  } else if (hasConflict) {
    playstyleBonus = PLAYSTYLE_CONFLICT_PENALTY;
    warnings.push(`플레이스타일이 ${roleLabel} 성향과 상충`);
  }

  // Position suitability cap & penalty
  let positionPenalty = 0;
  let scoreCap = 100;

  if (!skipPositionCheck && goalkeeperRole) {
    if (player.position !== 'GK' || deployedSubPos !== 'GK') {
      positionPenalty = 50;
      scoreCap = 20;
      warnings.push('골키퍼 역할은 선발 골키퍼만 수행할 수 있습니다');
    }
  } else if (!skipPositionCheck) {
    if (player.position === 'GK' || deployedSubPos === 'GK') {
      positionPenalty = 50;
      scoreCap = 20;
      warnings.push('골키퍼는 필드 개별 역할을 수행할 수 없습니다');
    } else {
      const posFit = evaluatePositionFit(player, deployedSubPos, managerTraitId);
      const allowed = allowedSubPositions.includes(deployedSubPos);
      if (!allowed) {
        positionPenalty += 22;
        scoreCap = Math.min(scoreCap, 58);
        warnings.push(`${deployedSubPos} 위치는 ${roleLabel} 권장 포지션이 아닙니다`);
      }
      if (posFit.fit === 'severe') {
        positionPenalty += 28;
        scoreCap = Math.min(scoreCap, 48);
        warnings.push(`배치 포지션(${deployedSubPos}) 심각한 부적합`);
      } else if (posFit.fit === 'out_of_pos') {
        positionPenalty += 14;
        scoreCap = Math.min(scoreCap, 68);
        warnings.push(`배치 포지션(${deployedSubPos}) 비적합으로 역할 수행력 하락`);
      } else if (posFit.fit === 'secondary') {
        positionPenalty += 4;
      }
    }
  } else if (player.position === 'GK') {
    positionPenalty = 40;
    scoreCap = 25;
    warnings.push('골키퍼는 세트피스 전담 키커로 적합하지 않습니다');
  }

  const rawScore = weightedBase - bottleneckPenalty + playstyleBonus - positionPenalty;
  const score = Math.round(clamp(Math.min(rawScore, scoreCap), 0, 100));
  const grade = gradeFromScore(score);

  const summary =
    grade === 'S'
      ? `${roleLabel} 최상급 적성 (${score}점)`
      : grade === 'A'
        ? `${roleLabel} 우수 적성 (${score}점)`
        : grade === 'B'
          ? `${roleLabel} 무난한 수행 (${score}점)`
          : grade === 'C'
            ? `${roleLabel} 적성 미달 — 효율 저하 주의 (${score}점)`
            : `${roleLabel} 부적합 — 역효과 위험 (${score}점)`;

  return {
    score,
    grade,
    keyStats,
    prefStats,
    playstyleBonus,
    positionPenalty,
    bottleneckPenalty,
    summary,
    warnings,
  };
}

// ============================================================================
// 1. INDIVIDUAL ROLE / FOCAL POINT / SET-PIECE SUITABILITY EVALUATORS
// ============================================================================

export function evaluatePlayerRoleSuitability(
  player: Player,
  deployedSubPos: SubPosition,
  roleId: PlayerRoleId,
  managerTraitId?: ManagerTraitId | null,
): RoleSuitabilityResult {
  const def = PLAYER_ROLE_DEFINITIONS[roleId];
  return evaluateWeightedSuitability({
    player,
    deployedSubPos,
    allowedSubPositions: def.allowedSubPositions,
    keyKeys: def.keyStats,
    prefKeys: def.prefStats,
    affinityPlaystyles: def.affinityPlaystyles,
    conflictPlaystyles: def.conflictPlaystyles,
    roleLabel: def.name,
    managerTraitId,
    goalkeeperRole: isGoalkeeperRoleId(roleId),
  });
}

const FOCAL_POINT_SPECS: Record<
  FocalPointMode,
  {
    label: string;
    allowedSubPositions: readonly SubPosition[];
    keyStats: readonly RoleAttributeKey[];
    prefStats: readonly RoleAttributeKey[];
    affinityPlaystyles: readonly PlaystyleId[];
    conflictPlaystyles: readonly PlaystyleId[];
  }
> = {
  finish: {
    label: '마무리 중심축',
    allowedSubPositions: ['ST', 'LW', 'RW', 'CAM', 'LM', 'RM'],
    keyStats: ['sho', 'phy'],
    prefStats: ['dri', 'aer', 'stamina'],
    affinityPlaystyles: ['poacher', 'complete_forward', 'line_breaker', 'inverted_winger'],
    conflictPlaystyles: ['ball_winner', 'stopper_cb', 'shot_stopper'],
  },
  playmaking: {
    label: '전개 중심축',
    allowedSubPositions: ['CAM', 'CM', 'CDM', 'LW', 'RW', 'LM', 'RM', 'ST'],
    keyStats: ['pas', 'dri'],
    prefStats: ['cro', 'sho'],
    affinityPlaystyles: ['playmaker_10', 'deep_playmaker', 'complete_forward'],
    conflictPlaystyles: ['stopper_cb', 'poacher'],
  },
  iso_crack: {
    label: '아이솔레이션 크랙',
    allowedSubPositions: ['LW', 'RW', 'LM', 'RM', 'CAM', 'ST'],
    keyStats: ['dri', 'pac'],
    prefStats: ['sho', 'cro'],
    affinityPlaystyles: ['inverted_winger', 'classic_winger', 'line_breaker', 'playmaker_10'],
    conflictPlaystyles: ['stopper_cb', 'ball_winner'],
  },
  // v12.84.0 defensive core axes (team level: the whole line / block follows him)
  line_marshal: {
    label: '라인 지휘 중심축',
    allowedSubPositions: ['CB', 'LB', 'RB', 'LWB', 'RWB', 'CDM', 'GK'],
    keyStats: ['def', 'iq'],
    prefStats: ['pac', 'pas', 'phy'],
    affinityPlaystyles: ['stopper_cb', 'ball_playing_cb', 'sweeper_keeper'],
    conflictPlaystyles: ['poacher', 'inverted_winger'],
  },
  breakwater: {
    label: '방파제 중심축',
    allowedSubPositions: ['CB', 'CDM', 'CM', 'LB', 'RB'],
    keyStats: ['def', 'phy'],
    prefStats: ['pac', 'aer', 'stamina'],
    affinityPlaystyles: ['ball_winner', 'stopper_cb'],
    conflictPlaystyles: ['playmaker_10', 'poacher'],
  },
};

/** v12.84.0 a starting keeper as the line commander: organising (positioning) and reading the game. */
const KEEPER_LINE_MARSHAL_SPEC = {
  keyStats: ['gk_pos', 'iq'] as readonly RoleAttributeKey[],
  prefStats: ['gk_kic', 'gk_han'] as readonly RoleAttributeKey[],
  affinityPlaystyles: ['sweeper_keeper'] as readonly PlaystyleId[],
  conflictPlaystyles: [] as readonly PlaystyleId[],
};

/** v12.84.0 the label of a core axis mode (attacking and defensive). */
export function getFocalPointLabel(mode: FocalPointMode): string {
  return FOCAL_POINT_SPECS[mode].label;
}

export function evaluateFocalPointSuitability(
  player: Player,
  deployedSubPos: SubPosition,
  mode: FocalPointMode,
  managerTraitId?: ManagerTraitId | null,
): RoleSuitabilityResult {
  const spec = FOCAL_POINT_SPECS[mode];
  // v12.84.0 the keeper may only hold the line commander axis (judged on his keeper attributes)
  const keeper = player.position === 'GK' || deployedSubPos === 'GK';
  if (keeper && isKeeperFocalMode(mode)) {
    return evaluateWeightedSuitability({
      player,
      deployedSubPos,
      allowedSubPositions: ['GK'],
      keyKeys: KEEPER_LINE_MARSHAL_SPEC.keyStats,
      prefKeys: KEEPER_LINE_MARSHAL_SPEC.prefStats,
      affinityPlaystyles: KEEPER_LINE_MARSHAL_SPEC.affinityPlaystyles,
      conflictPlaystyles: KEEPER_LINE_MARSHAL_SPEC.conflictPlaystyles,
      roleLabel: spec.label,
      managerTraitId,
      goalkeeperRole: true,
    });
  }
  return evaluateWeightedSuitability({
    player,
    deployedSubPos,
    allowedSubPositions: spec.allowedSubPositions,
    keyKeys: spec.keyStats,
    prefKeys: spec.prefStats,
    affinityPlaystyles: spec.affinityPlaystyles,
    conflictPlaystyles: spec.conflictPlaystyles,
    roleLabel: spec.label,
    managerTraitId,
  });
}

export function evaluateSetPieceSuitability(
  player: Player,
  kind: SetPieceKind,
): SetPieceSuitabilityResult {
  const attrs = getPlayerAttributes(player);
  const primarySub = getPrimaryPosition(player);

  if (kind === 'penalty') {
    const base = evaluateWeightedSuitability({
      player,
      deployedSubPos: primarySub,
      allowedSubPositions: ['ST', 'LW', 'RW', 'CAM', 'CM', 'CDM', 'LM', 'RM', 'LB', 'RB', 'LWB', 'RWB', 'CB'],
      keyKeys: ['sho'],
      prefKeys: ['pas', 'phy'],
      affinityPlaystyles: ['poacher', 'complete_forward', 'playmaker_10'],
      conflictPlaystyles: ['stopper_cb'],
      roleLabel: 'PK 키커',
      skipPositionCheck: true,
    });
    const expectedSuccessRate = round3(
      clamp(0.76 + (attrs.sho - 80) * 0.0085, 0.36, 0.92),
    );
    return { ...base, kind, expectedSuccessRate };
  }

  if (kind === 'directFk') {
    const base = evaluateWeightedSuitability({
      player,
      deployedSubPos: primarySub,
      allowedSubPositions: ['ST', 'LW', 'RW', 'CAM', 'CM', 'CDM', 'LM', 'RM', 'LB', 'RB', 'LWB', 'RWB', 'CB'],
      keyKeys: ['sho', 'cro'],
      prefKeys: ['pas'],
      affinityPlaystyles: ['playmaker_10', 'deep_playmaker', 'inverted_winger'],
      conflictPlaystyles: ['stopper_cb', 'ball_winner'],
      roleLabel: '직접 프리킥 키커',
      skipPositionCheck: true,
    });
    const fkSkill = attrs.sho * 0.5 + attrs.cro * 0.5;
    const expectedSuccessRate = round3(
      clamp(0.11 + (fkSkill - 78) * 0.0045, 0.03, 0.24),
    );
    return { ...base, kind, expectedSuccessRate };
  }

  const base = evaluateWeightedSuitability({
    player,
    deployedSubPos: primarySub,
    allowedSubPositions: ['ST', 'LW', 'RW', 'CAM', 'CM', 'CDM', 'LM', 'RM', 'LB', 'RB', 'LWB', 'RWB', 'CB'],
    keyKeys: ['cro', 'pas'],
    prefKeys: ['dri'],
    affinityPlaystyles: ['classic_winger', 'playmaker_10', 'deep_playmaker', 'attacking_wingback'],
    conflictPlaystyles: ['stopper_cb', 'poacher'],
    roleLabel: '코너킥 키커',
    skipPositionCheck: true,
  });
  const ckSkill = attrs.cro * 0.65 + attrs.pas * 0.35;
  const expectedSuccessRate = round3(
    clamp(0.18 + (ckSkill - 78) * 0.0055, 0.05, 0.35),
  );
  return { ...base, kind, expectedSuccessRate };
}

// ============================================================================
// 2. ROLE COMBINATION SYNERGIES & SPACE VACANCY WARNINGS
// ============================================================================

type FlankSide = 'left' | 'center' | 'right';

function getSlotSide(slotX: number): FlankSide {
  if (slotX < 42) return 'left';
  if (slotX > 58) return 'right';
  return 'center';
}

export function evaluateRoleCombinationSynergy(
  individualRoles: readonly PlayerIndividualRoleAssignment[],
  starters: readonly (Player | null)[],
  formation: FormationId,
): RoleCombinationSynergyResult {
  const synergies: RoleSynergyItem[] = [];
  const warnings: RoleVacancyWarning[] = [];
  const zoneModifiers = createZeroZoneModifiers();
  const routeModifiers = createZeroRouteModifiers();

  if (individualRoles.length === 0) {
    return {
      synergies,
      warnings,
      zoneModifiers,
      routeModifiers,
      overlapCoverMitigation: 0,
    };
  }

  const formCfg = FORMATIONS[formation] ?? FORMATIONS['4-3-3'];
  const slotByPlayerId = new Map<string, { slotIndex: number; side: FlankSide; sub: SubPosition }>();
  starters.forEach((p, idx) => {
    if (!p || !formCfg.slots[idx]) return;
    slotByPlayerId.set(p.id, {
      slotIndex: idx,
      side: getSlotSide(formCfg.slots[idx].x),
      sub: formCfg.slots[idx].subPosition,
    });
  });

  const active = individualRoles
    .filter((r) => slotByPlayerId.has(r.playerId))
    .map((r) => ({
      ...r,
      ...slotByPlayerId.get(r.playerId)!,
    }));

  const overlappingWbs = active.filter((a) => a.roleId === 'overlapping_wb');
  const invertedFbs = active.filter((a) => a.roleId === 'inverted_fb');
  const insideForwards = active.filter((a) => a.roleId === 'inside_forward');
  const touchlineWingers = active.filter((a) => a.roleId === 'touchline_winger');
  const targetMen = active.filter((a) => a.roleId === 'target_man');
  const registas = active.filter((a) => a.roleId === 'regista');
  const lineBreakers = active.filter((a) => a.roleId === 'line_breaker_st');
  const anchors = active.filter((a) => a.roleId === 'ball_winner_anchor');
  const stoppers = active.filter((a) => a.roleId === 'covering_stopper');
  const bpCbs = active.filter((a) => a.roleId === 'ball_playing_cb');
  const freeRoam10s = active.filter((a) => a.roleId === 'free_roam_10');
  const mezzalas = active.filter((a) => a.roleId === 'mezzala');
  const sweeperKeepers = active.filter((a) => a.roleId === 'sweeper_keeper');
  const lineShotStoppers = active.filter((a) => a.roleId === 'line_shot_stopper');
  // v12.54.0
  const falseNines = active.filter((a) => a.roleId === 'false_nine');
  const boxToBoxes = active.filter((a) => a.roleId === 'box_to_box');
  const shadowStrikers = active.filter((a) => a.roleId === 'shadow_striker');
  const tuckInFbs = active.filter((a) => a.roleId === 'tuck_in_fb');

  const hasCoverRole = anchors.length > 0 || stoppers.length > 0;
  let overlapCoverMitigation = 0;

  // Synergy 1: overlapping_wb + same-side inside_forward -> Flank-Halfspace Overload
  for (const wb of overlappingWbs) {
    const sameSideIf = insideForwards.find(
      (f) => f.side !== 'center' && f.side === wb.side,
    );
    if (sameSideIf) {
      synergies.push({
        id: `overload_${wb.side}`,
        label: '측면-하프스페이스 오버로드',
        detail:
          '인사이드 포워드가 안쪽으로 좁히며 열어준 바깥 레인으로 오버래핑 윙백이 침투해 측면 수적 우위 형성',
        involvedPlayerIds: [wb.playerId, sameSideIf.playerId],
      });
      addZoneModifiers(zoneModifiers, { flankAttack: 3.4, boxPresence: 1.4 });
      addRouteModifiers(routeModifiers, { flankMult: 0.08 });
    }
  }

  // Synergy 2: overlapping_wb + (ball_winner_anchor | covering_stopper) -> 60% OOP cover mitigation
  if (overlappingWbs.length > 0 && hasCoverRole) {
    overlapCoverMitigation = 0.6;
    const cover = anchors[0] ?? stoppers[0];
    synergies.push({
      id: 'overlap_rear_cover',
      label: '오버래핑 뒷공간 커버 완성',
      detail: `${josa(PLAYER_ROLE_DEFINITIONS[cover.roleId].name, '이/가')} 오버래핑 윙백 전진 시 빈 측면 뒷공간을 즉시 커버해 역습 노출 페널티 60% 상쇄`,
      involvedPlayerIds: [overlappingWbs[0].playerId, cover.playerId],
    });
    addZoneModifiers(zoneModifiers, { flankDefense: 2.0, highLineExposure: -2.2 });
  }

  // Synergy 3: (touchline_winger | overlapping_wb) + target_man -> Cross-Header Combo
  if (targetMen.length > 0 && (touchlineWingers.length > 0 || overlappingWbs.length > 0)) {
    const crosser = touchlineWingers[0] ?? overlappingWbs[0];
    synergies.push({
      id: 'cross_header_combo',
      label: '크로스-헤더 타겟 콤보',
      detail: '측면 크로스 공급자와 문전 타겟맨이 결합해 공중볼 마무리 및 세컨볼 점유 효율 대폭 강화',
      involvedPlayerIds: [crosser.playerId, targetMen[0].playerId],
    });
    addZoneModifiers(zoneModifiers, { boxPresence: 3.0, flankAttack: 1.4 });
    addRouteModifiers(routeModifiers, { aerialMult: 0.11, flankMult: 0.06 });
  }

  // Synergy 4: regista + line_breaker_st -> Deep Long-Through Combo
  if (registas.length > 0 && lineBreakers.length > 0) {
    synergies.push({
      id: 'regista_line_breaker',
      label: '후방 롱스루 배후 침투 콤보',
      detail: '레지스타의 후방 시야·대각선 스루패스와 스트라이커의 배후 직선 침투가 맞물려 수비 라인 붕괴',
      involvedPlayerIds: [registas[0].playerId, lineBreakers[0].playerId],
    });
    addZoneModifiers(zoneModifiers, { transitionThreat: 3.2, midfieldControl: 1.2 });
    addRouteModifiers(routeModifiers, { counterMult: 0.09, centralMult: 0.06 });
  }

  // Synergy 5: inverted_fb + touchline_winger -> Midfield Overload + Wide Iso
  if (invertedFbs.length > 0 && touchlineWingers.length > 0) {
    synergies.push({
      id: 'inverted_touchline_iso',
      label: '중원 가담 + 측면 아이솔레이션',
      detail: '인버티드 풀백이 중원 수적 우위를 잡으면서 터치라인 윙어에게 1대1 고립 공간을 제공',
      involvedPlayerIds: [invertedFbs[0].playerId, touchlineWingers[0].playerId],
    });
    addZoneModifiers(zoneModifiers, { midfieldControl: 2.2, flankAttack: 1.6 });
    addRouteModifiers(routeModifiers, { centralMult: 0.05, flankMult: 0.05 });
  }

  // Synergy 6: (free_roam_10 | mezzala) + ball_winner_anchor
  if (anchors.length > 0 && (freeRoam10s.length > 0 || mezzalas.length > 0)) {
    const creator = freeRoam10s[0] ?? mezzalas[0];
    synergies.push({
      id: 'anchor_shields_creator',
      label: '2선 자유 침투 보호 밸런스',
      detail: '홀딩 앵커가 후방 수비를 책임져 2선 창의 자원의 자유 침투 부담 최소화',
      involvedPlayerIds: [anchors[0].playerId, creator.playerId],
    });
    addZoneModifiers(zoneModifiers, { midfieldControl: 2.0, pressResistance: 1.4 });
  }

  // Synergy 7: ball_playing_cb + covering_stopper
  if (bpCbs.length > 0 && stoppers.length > 0) {
    synergies.push({
      id: 'cb_buildup_cover_pair',
      label: '빌드업·커버 센터백 분업',
      detail: '볼플레잉 CB의 후방 전개와 커버링 스토퍼의 뒷공간 차단이 이상적인 수비 조화 형성',
      involvedPlayerIds: [bpCbs[0].playerId, stoppers[0].playerId],
    });
    addZoneModifiers(zoneModifiers, { pressResistance: 2.0, boxCompactness: 1.8 });
  }

  // Synergy 8 (v12.41.0): sweeper_keeper + ball_playing_cb -> back-line build-up triangle
  if (sweeperKeepers.length > 0 && bpCbs.length > 0) {
    synergies.push({
      id: 'gk_sweeper_buildup_triangle',
      label: '스위퍼 키퍼 빌드업 삼각형',
      detail: '전진한 골키퍼가 빌드업 CB와 후방 삼각형을 만들어 1차 압박을 수적 우위로 벗겨냅니다',
      involvedPlayerIds: [sweeperKeepers[0].playerId, bpCbs[0].playerId],
    });
    addZoneModifiers(zoneModifiers, { pressResistance: 1.8, highLineExposure: -1.2 });
  }

  // Synergy 9 (v12.41.0): line_shot_stopper + covering_stopper -> last-line box wall
  if (lineShotStoppers.length > 0 && stoppers.length > 0) {
    synergies.push({
      id: 'gk_box_wall',
      label: '박스 최종 방벽',
      detail: '라인을 지키는 샷스토퍼와 커버링 스토퍼가 박스 안 슈팅 각도와 세컨볼을 이중으로 지웁니다',
      involvedPlayerIds: [lineShotStoppers[0].playerId, stoppers[0].playerId],
    });
    addZoneModifiers(zoneModifiers, { boxCompactness: 2.0 });
  }

  // Synergy 10 (v12.54.0): false_nine + inside_forward -> the centre the 9 vacates is attacked from wide
  if (falseNines.length > 0 && insideForwards.length > 0) {
    synergies.push({
      id: 'false_nine_inside_runs',
      label: '폴스 9 하강 + 인사이드 침투',
      detail: '폴스 9이 센터백을 끌고 내려온 중앙 통로로 인사이드 포워드가 대각선으로 파고듭니다',
      involvedPlayerIds: [falseNines[0].playerId, insideForwards[0].playerId],
    });
    addZoneModifiers(zoneModifiers, { boxPresence: 2.6, midfieldControl: 1.6 });
    addRouteModifiers(routeModifiers, { centralMult: 0.07 });
  }

  // Synergy 11 (v12.54.0): false_nine + shadow_striker -> the 9 drops, the shadow runs beyond
  if (falseNines.length > 0 && shadowStrikers.length > 0) {
    synergies.push({
      id: 'false_nine_shadow_runs',
      label: '폴스 9 + 섀도 침투 교대',
      detail: '내려오는 9번과 그 뒤를 지나 박스로 쇄도하는 섀도 스트라이커가 수비 라인의 마크를 엇갈리게 만듭니다',
      involvedPlayerIds: [falseNines[0].playerId, shadowStrikers[0].playerId],
    });
    addZoneModifiers(zoneModifiers, { boxPresence: 2.8, transitionThreat: 1.2 });
    addRouteModifiers(routeModifiers, { centralMult: 0.06, counterMult: 0.04 });
  }

  // Synergy 12 (v12.54.0): overlapping_wb + tuck_in_fb -> asymmetric 3-2 build-up
  if (overlappingWbs.length > 0 && tuckInFbs.length > 0) {
    synergies.push({
      id: 'asymmetric_back_three',
      label: '비대칭 3백 빌드업',
      detail: '한쪽 풀백은 센터백 옆으로 좁혀 3백을 만들고 반대쪽 윙백은 마음껏 전진해 폭을 확보합니다',
      involvedPlayerIds: [overlappingWbs[0].playerId, tuckInFbs[0].playerId],
    });
    overlapCoverMitigation = Math.max(overlapCoverMitigation, 0.45);
    addZoneModifiers(zoneModifiers, { flankAttack: 2.2, flankDefense: 2.0, highLineExposure: -1.8 });
    addRouteModifiers(routeModifiers, { flankMult: 0.05 });
  }

  // Synergy 13 (v12.54.0): regista + box_to_box -> the conductor and the legs
  if (registas.length > 0 && boxToBoxes.length > 0) {
    synergies.push({
      id: 'regista_box_to_box',
      label: '레지스타 + 박스투박스 분업',
      detail: '레지스타가 템포를 잡는 동안 박스투박스가 양 박스를 오가며 압박과 늦은 쇄도를 더합니다',
      involvedPlayerIds: [registas[0].playerId, boxToBoxes[0].playerId],
    });
    addZoneModifiers(zoneModifiers, { midfieldControl: 2.2, pressResistance: 1.4, boxPresence: 1.2 });
    addRouteModifiers(routeModifiers, { centralMult: 0.05 });
  }

  // ── Space Vacancy Warnings & Penalties ──
  const hasDualOverlap = overlappingWbs.length >= 2;
  const hasOverlapWithRoamingMid =
    overlappingWbs.length >= 1 && (freeRoam10s.length > 0 || mezzalas.length > 0);

  // v12.54.0 a tuck-in full-back is a third centre-back: it covers one overlapping wing-back
  if (hasDualOverlap && !hasCoverRole && tuckInFbs.length === 0) {
    warnings.push({
      id: 'dual_overlap_no_cover',
      severity: 'danger',
      detail:
        '양쪽 오버래핑 윙백 동시 가동 중 커버 역할(홀딩 앵커·커버링 스토퍼) 부재 — 양 측면 뒷공간 역습 노출 위험',
    });
    addZoneModifiers(zoneModifiers, { flankDefense: -5.2, highLineExposure: 5.8 });
  } else if (hasOverlapWithRoamingMid && !hasCoverRole) {
    warnings.push({
      id: 'overlap_roam_no_cover',
      severity: 'danger',
      detail:
        '오버래핑 윙백과 전진/프리롤 미드필더 동시 기용 중 수비 커버 앵커 부재 — 전환 시 측면·중앙 공백 발생',
    });
    addZoneModifiers(zoneModifiers, { flankDefense: -3.6, highLineExposure: 4.2 });
  }

  if (registas.length > 0 && freeRoam10s.length > 0 && anchors.length === 0) {
    warnings.push({
      id: 'soft_midfield_screen',
      severity: 'warn',
      detail:
        '레지스타·프리롤 10번 동시 배정(홀딩 앵커 부재) — 중원 피지컬 경합 및 중앙 역습 저지력 저하 주의',
    });
    addZoneModifiers(zoneModifiers, { boxCompactness: -2.2, flankDefense: -1.4 });
  }

  // Same-side congestion: overlapping_wb + touchline_winger on same flank
  for (const wb of overlappingWbs) {
    const sameSideTw = touchlineWingers.find(
      (tw) => tw.side !== 'center' && tw.side === wb.side,
    );
    if (sameSideTw) {
      warnings.push({
        id: `flank_congestion_${wb.side}`,
        severity: 'warn',
        detail:
          '같은 측면의 오버래핑 윙백과 터치라인 윙어가 터치라인 동선이 겹쳐 측면 공간 효율이 일부 감소합니다',
      });
      addZoneModifiers(zoneModifiers, { flankAttack: -1.6 });
    }
  }

  return {
    synergies,
    warnings,
    zoneModifiers,
    routeModifiers,
    overlapCoverMitigation,
  };
}

// ============================================================================
// 2B. ROLE FAMILIARITY & TRIPLE RESONANCE / DISSONANCE ENGINE
//     (Team Tactic × Formation Structure × Individual Roles / Focal Point)
// ============================================================================

export function getRoleFamiliarityPct(
  familiarityMap: RoleFamiliarityMap | null | undefined,
  playerId: string,
  roleId: PlayerRoleId,
): number {
  const raw = familiarityMap?.[getRoleFamiliarityKey(playerId, roleId)];
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return ROLE_FAMILIARITY_INITIAL;
  }
  return Math.round(clamp(raw, 0, ROLE_FAMILIARITY_MAX));
}

export function getFocalFamiliarityPct(
  familiarityMap: RoleFamiliarityMap | null | undefined,
  playerId: string,
  mode: FocalPointMode,
): number {
  const raw = familiarityMap?.[getFocalFamiliarityKey(playerId, mode)];
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return ROLE_FAMILIARITY_INITIAL;
  }
  return Math.round(clamp(raw, 0, ROLE_FAMILIARITY_MAX));
}

/**
 * Scales positive role/resonance output by familiarity (75% -> 0.85x, 100% -> 1.00x).
 * Dissonance & mismatch penalties are never softened by low familiarity.
 */
export function getFamiliarityExecutionScale(familiarityPct: number): number {
  const f = clamp(familiarityPct, 0, 100);
  if (f >= ROLE_FAMILIARITY_INITIAL) {
    return round3(
      0.85 + ((f - ROLE_FAMILIARITY_INITIAL) / (100 - ROLE_FAMILIARITY_INITIAL)) * 0.15,
    );
  }
  return round3(0.65 + (f / ROLE_FAMILIARITY_INITIAL) * 0.2);
}

/**
 * Evaluates 3-way alignment across:
 *   1) Team Tactic × Assigned Individual Roles / Focal Point (Resonance & Dissonance)
 *   2) Formation Structure (3-back, 2-mid vs 3-mid, 1-ST vs 2-ST) × Assigned Roles
 * Symmetric design: strong alignment yields real xG/control bonuses, while structural
 * contradictions trigger equivalent xG suppression and conceding/turnover exposure.
 */
export function evaluateTacticFormationRoleFit(params: {
  starters: readonly (Player | null)[];
  formation: FormationId;
  tactic: TacticId;
  playerTactics?: PlayerTacticsConfig | null;
  roleFamiliarity?: RoleFamiliarityMap | null;
  /** v12.79 the manager's tactical command axis (20..90, 50 = ordinary): a resonant set-up's gains scale by it */
  commandTactical?: number;
}): TacticFormationRoleFitResult {
  const { starters, formation, tactic, playerTactics, roleFamiliarity } = params;
  const zeroZones = createZeroZoneModifiers();
  const zeroRoutes = createZeroRouteModifiers();

  if (!hasActiveOnPitchTactics(playerTactics) || !playerTactics) {
    return {
      items: [],
      resonances: [],
      dissonances: [],
      netScore: 0,
      tacticalFitDelta: 0,
      xgDelta: 0,
      oppXgPenaltyDelta: 0,
      zoneModifiers: zeroZones,
      routeModifiers: zeroRoutes,
      avgFamiliarityPct: ROLE_FAMILIARITY_INITIAL,
      tone: 'neutral',
      summaryLine: '개별 역할·중심축 미지정 (팀 기본 전술 운용)',
    };
  }

  const formCfg = FORMATIONS[formation] ?? FORMATIONS['4-3-3'];
  const slotByPlayerId = new Map<
    string,
    { slotIndex: number; side: FlankSide; sub: SubPosition }
  >();
  let cbCount = 0;
  let wingbackSlotCount = 0;
  let centralMidCount = 0;
  let strikerCount = 0;
  let wideAttSlotCount = 0;

  for (let i = 0; i < formCfg.slots.length; i += 1) {
    const slot = formCfg.slots[i];
    const sub = slot.subPosition;
    if (sub === 'CB') cbCount += 1;
    else if (sub === 'LWB' || sub === 'RWB') wingbackSlotCount += 1;
    else if (sub === 'CDM' || sub === 'CM' || sub === 'CAM') centralMidCount += 1;
    else if (sub === 'ST') strikerCount += 1;
    else if (sub === 'LW' || sub === 'RW' || sub === 'LM' || sub === 'RM') wideAttSlotCount += 1;

    const p = starters[i];
    if (p) {
      slotByPlayerId.set(p.id, {
        slotIndex: i,
        side: getSlotSide(slot.x),
        sub,
      });
    }
  }

  const activeRoles = playerTactics.individualRoles
    .filter((r) => slotByPlayerId.has(r.playerId))
    .map((r) => ({
      ...r,
      ...slotByPlayerId.get(r.playerId)!,
    }));

  const activeFocal =
    playerTactics.focalPoint && slotByPlayerId.has(playerTactics.focalPoint.playerId)
      ? {
          ...playerTactics.focalPoint,
          ...slotByPlayerId.get(playerTactics.focalPoint.playerId)!,
        }
      : null;

  if (activeRoles.length === 0 && !activeFocal) {
    return {
      items: [],
      resonances: [],
      dissonances: [],
      netScore: 0,
      tacticalFitDelta: 0,
      xgDelta: 0,
      oppXgPenaltyDelta: 0,
      zoneModifiers: zeroZones,
      routeModifiers: zeroRoutes,
      avgFamiliarityPct: ROLE_FAMILIARITY_INITIAL,
      tone: 'neutral',
      summaryLine: '선발 라인업에 활성 역할·중심축 없음',
    };
  }

  // Average familiarity across active assignments
  const famValues: number[] = [];
  for (const r of activeRoles) {
    famValues.push(getRoleFamiliarityPct(roleFamiliarity, r.playerId, r.roleId));
  }
  if (activeFocal) {
    famValues.push(
      getFocalFamiliarityPct(roleFamiliarity, activeFocal.playerId, activeFocal.mode),
    );
  }
  const avgFamiliarityPct =
    famValues.length > 0
      ? Math.round(famValues.reduce((s, v) => s + v, 0) / famValues.length)
      : ROLE_FAMILIARITY_INITIAL;
  const posFamScale = getFamiliarityExecutionScale(avgFamiliarityPct);

  const byRole = (id: PlayerRoleId) => activeRoles.filter((r) => r.roleId === id);
  const registas = byRole('regista');
  const anchors = byRole('ball_winner_anchor');
  const mezzalas = byRole('mezzala');
  const freeRoams = byRole('free_roam_10');
  const overlappingWbs = byRole('overlapping_wb');
  const invertedFbs = byRole('inverted_fb');
  const bpCbs = byRole('ball_playing_cb');
  const stoppers = byRole('covering_stopper');
  const touchlineWingers = byRole('touchline_winger');
  const insideForwards = byRole('inside_forward');
  const targetMen = byRole('target_man');
  const lineBreakers = byRole('line_breaker_st');
  const sweeperKeepers = byRole('sweeper_keeper');
  const lineShotStoppers = byRole('line_shot_stopper');
  // v12.54.0
  const falseNines = byRole('false_nine');
  const boxToBoxes = byRole('box_to_box');
  const shadowStrikers = byRole('shadow_striker');
  const tuckInFbs = byRole('tuck_in_fb');

  const focalMode = activeFocal?.mode ?? null;
  const hasCoverRole = anchors.length > 0 || stoppers.length > 0;

  const items: TacticFormationRoleFitItem[] = [];
  const zoneModifiers = createZeroZoneModifiers();
  const routeModifiers = createZeroRouteModifiers();
  let xgDelta = 0;
  let oppXgPenaltyDelta = 0;
  let tacticalFitDelta = 0;
  let netRaw = 0;

  const pushResonance = (
    item: Omit<TacticFormationRoleFitItem, 'kind'>,
    effect: {
      xg?: number;
      oppPen?: number;
      fit?: number;
      score?: number;
      zones?: Partial<RoleZoneModifiers>;
      routes?: Partial<RoleRouteModifiers>;
    },
  ) => {
    items.push({ ...item, kind: 'resonance' });
    if (effect.xg) xgDelta += effect.xg * posFamScale;
    if (effect.oppPen) oppXgPenaltyDelta += effect.oppPen * posFamScale;
    if (effect.fit) tacticalFitDelta += effect.fit * posFamScale;
    if (effect.score) netRaw += effect.score * posFamScale;
    if (effect.zones) {
      const scaled: Partial<RoleZoneModifiers> = {};
      for (const [k, v] of Object.entries(effect.zones) as [keyof RoleZoneModifiers, number][]) {
        scaled[k] = v * posFamScale;
      }
      addZoneModifiers(zoneModifiers, scaled);
    }
    if (effect.routes) addRouteModifiers(routeModifiers, effect.routes);
  };

  const pushDissonance = (
    item: Omit<TacticFormationRoleFitItem, 'kind'>,
    effect: {
      xg?: number;
      oppPen?: number;
      fit?: number;
      score?: number;
      zones?: Partial<RoleZoneModifiers>;
      routes?: Partial<RoleRouteModifiers>;
    },
  ) => {
    items.push({ ...item, kind: 'dissonance' });
    if (effect.xg) xgDelta += effect.xg;
    if (effect.oppPen) oppXgPenaltyDelta += effect.oppPen;
    if (effect.fit) tacticalFitDelta += effect.fit;
    if (effect.score) netRaw += effect.score;
    if (effect.zones) addZoneModifiers(zoneModifiers, effect.zones);
    if (effect.routes) addRouteModifiers(routeModifiers, effect.routes);
  };

  // ── LAYER A: Team Tactic × Roles / Focal Point ──────────────────────────
  if (tactic === 'possession') {
    const posResRoles = [
      ...registas,
      ...invertedFbs,
      ...bpCbs,
      ...freeRoams,
      ...falseNines,
      ...tuckInFbs,
    ];
    const posFocalHit = focalMode === 'playmaking';
    const posHitCount = posResRoles.length + (posFocalHit ? 1 : 0);

    if (posHitCount >= 2) {
      const names = [
        ...posResRoles.slice(0, 2).map((r) => PLAYER_ROLE_DEFINITIONS[r.roleId].shortName),
        ...(posFocalHit ? ['전개 중심축'] : []),
      ].slice(0, 3);
      pushResonance(
        {
          id: 'tactic_pos_strong_res',
          scope: 'tactic',
          label: `점유율 × ${names.join(' + ')} 공명`,
          detail: '후방·중원 빌드업 축이 점유율 전술과 완벽히 맞물려 중원 지배·탈압박 효율이 크게 상승합니다.',
          involvedPlayerIds: [
            ...posResRoles.map((r) => r.playerId),
            ...(posFocalHit && activeFocal ? [activeFocal.playerId] : []),
          ],
        },
        {
          xg: 0.085,
          oppPen: 0.065,
          fit: 3.5,
          score: 0.55,
          zones: { midfieldControl: 3.8, pressResistance: 4.0 },
          routes: { centralMult: 0.1 },
        },
      );
    } else if (posHitCount === 1) {
      const tag =
        posResRoles.length > 0
          ? PLAYER_ROLE_DEFINITIONS[posResRoles[0].roleId].shortName
          : '전개 중심축';
      pushResonance(
        {
          id: 'tactic_pos_mild_res',
          scope: 'tactic',
          label: `점유율 × ${tag} 공명`,
          detail: '빌드업 핵심 자원이 점유율 전술의 볼 순환과 탈압박을 안정적으로 뒷받침합니다.',
        },
        {
          xg: 0.045,
          oppPen: 0.035,
          fit: 1.8,
          score: 0.28,
          zones: { midfieldControl: 2.0, pressResistance: 2.2 },
          routes: { centralMult: 0.05 },
        },
      );
    }

    const hasAnyBuildup =
      posHitCount > 0 || mezzalas.length > 0;
    const directOnlyCount =
      targetMen.length + lineBreakers.length + stoppers.length;
    if (
      !hasAnyBuildup &&
      ((targetMen.length > 0 && lineBreakers.length > 0) || directOnlyCount >= 2)
    ) {
      pushDissonance(
        {
          id: 'tactic_pos_direct_dissonance',
          scope: 'tactic',
          severity: 'danger',
          label: '점유율 전술 × 직선 역할 편중 불협화음',
          detail:
            '빌드업 역할(레지스타·인버티드 FB·빌드업 CB) 없이 타겟맨·배후 침투·스토퍼 위주로 편중되어 점유 전개가 단절됩니다.',
        },
        {
          xg: -0.09,
          oppPen: -0.075,
          fit: -4.2,
          score: -0.58,
          zones: { midfieldControl: -4.2, pressResistance: -4.0 },
          routes: { centralMult: -0.1, oppPressStealDelta: 0.1 },
        },
      );
    }
  } else if (tactic === 'wingplay') {
    const wideResRoles = [
      ...overlappingWbs,
      ...touchlineWingers,
      ...targetMen,
    ];
    const wingFocalHit = focalMode === 'iso_crack';
    const wideHitCount = wideResRoles.length + (wingFocalHit ? 1 : 0);

    if (wideHitCount >= 2) {
      const names = [
        ...wideResRoles.slice(0, 2).map((r) => PLAYER_ROLE_DEFINITIONS[r.roleId].shortName),
        ...(wingFocalHit ? ['측면 크랙 중심축'] : []),
      ].slice(0, 3);
      pushResonance(
        {
          id: 'tactic_wing_strong_res',
          scope: 'tactic',
          label: `측면 공략 × ${names.join(' + ')} 공명`,
          detail: '측면 폭 확보·크로스 공급·박스 장악력이 측면 공략 전술과 폭발적으로 결합합니다.',
          involvedPlayerIds: [
            ...wideResRoles.map((r) => r.playerId),
            ...(wingFocalHit && activeFocal ? [activeFocal.playerId] : []),
          ],
        },
        {
          xg: 0.095,
          oppPen: 0.035,
          fit: 3.5,
          score: 0.58,
          zones: { flankAttack: 4.5, boxPresence: 3.4 },
          routes: { flankMult: 0.13, aerialMult: 0.09 },
        },
      );
    } else if (wideHitCount === 1) {
      const tag =
        wideResRoles.length > 0
          ? PLAYER_ROLE_DEFINITIONS[wideResRoles[0].roleId].shortName
          : '측면 크랙 중심축';
      pushResonance(
        {
          id: 'tactic_wing_mild_res',
          scope: 'tactic',
          label: `측면 공략 × ${tag} 공명`,
          detail: '측면 루트와 박스 공급 효율이 자연스럽게 강화됩니다.',
        },
        {
          xg: 0.048,
          oppPen: 0.02,
          fit: 1.8,
          score: 0.28,
          zones: { flankAttack: 2.4, boxPresence: 1.5 },
          routes: { flankMult: 0.06 },
        },
      );
    }

    const narrowWidthCollapse =
      (invertedFbs.length > 0 && insideForwards.length > 0) ||
      (invertedFbs.length + tuckInFbs.length >= 2 &&
        touchlineWingers.length === 0 &&
        overlappingWbs.length === 0);
    if (narrowWidthCollapse) {
      pushDissonance(
        {
          id: 'tactic_wing_width_dissonance',
          scope: 'tactic',
          severity: 'danger',
          label: '측면 공략인데 측면 폭 부족 (불협화음)',
          detail:
            '인버티드 풀백과 인사이드 포워드 조합이 측면 터치라인 폭을 스스로 지워 측면 공략 효율이 크게 하락합니다.',
          involvedPlayerIds: [
            ...invertedFbs.map((r) => r.playerId),
            ...insideForwards.map((r) => r.playerId),
          ],
        },
        {
          xg: -0.105,
          oppPen: -0.055,
          fit: -4.8,
          score: -0.65,
          zones: { flankAttack: -5.2, boxPresence: -2.6 },
          routes: { flankMult: -0.14 },
        },
      );
    }
  } else if (tactic === 'counter') {
    const counterResRoles = [
      ...stoppers,
      ...anchors,
      ...lineBreakers,
      ...shadowStrikers,
      ...tuckInFbs,
    ];
    // v12.84.0 the breakwater core axis is the low block's anchor (the ace shut down, then go)
    const counterFocalHit = focalMode === 'iso_crack' || focalMode === 'finish' || focalMode === 'breakwater';
    const counterHitCount = counterResRoles.length + (counterFocalHit ? 1 : 0);
    const counterFocalName =
      focalMode === 'iso_crack' ? '측면 크랙 축' : focalMode === 'breakwater' ? '방파제 축' : '마무리 축';

    if (counterHitCount >= 2) {
      const names = [
        ...counterResRoles.slice(0, 2).map((r) => PLAYER_ROLE_DEFINITIONS[r.roleId].shortName),
        ...(counterFocalHit ? [counterFocalName] : []),
      ].slice(0, 3);
      pushResonance(
        {
          id: 'tactic_counter_strong_res',
          scope: 'tactic',
          label: `선수비 후역습 × ${names.join(' + ')} 공명`,
          detail: '견고한 수비 블록과 고속 배후 전환이 완벽히 맞물려 역습 파괴력이 극대화됩니다.',
        },
        {
          xg: 0.085,
          oppPen: 0.085,
          fit: 3.5,
          score: 0.58,
          zones: { boxCompactness: 3.6, transitionThreat: 4.0, highLineExposure: -2.8 },
          routes: { counterMult: 0.13 },
        },
      );
    } else if (counterHitCount === 1) {
      const tag =
        counterResRoles.length > 0
          ? PLAYER_ROLE_DEFINITIONS[counterResRoles[0].roleId].shortName
          : focalMode === 'breakwater'
            ? '방파제 축'
            : '역습 중심축';
      pushResonance(
        {
          id: 'tactic_counter_mild_res',
          scope: 'tactic',
          label: `선수비 후역습 × ${tag} 공명`,
          detail: '역습 전술의 수비 견고도 또는 전환 속도가 한층 날카로워집니다.',
        },
        {
          xg: 0.045,
          oppPen: 0.045,
          fit: 1.8,
          score: 0.28,
          zones: { boxCompactness: 1.8, transitionThreat: 2.0 },
          routes: { counterMult: 0.06 },
        },
      );
    }

    const blockCollapse =
      (freeRoams.length > 0 && registas.length > 0) ||
      overlappingWbs.length >= 2 ||
      (freeRoams.length > 0 && overlappingWbs.length > 0 && !hasCoverRole);
    if (blockCollapse) {
      pushDissonance(
        {
          id: 'tactic_counter_block_dissonance',
          scope: 'tactic',
          severity: 'danger',
          label: '선수비 후역습 × 수비 블록 붕괴 불협화음',
          detail:
            '수비 가담이 낮은 프리롤 10번·레지스타·양측 오버래핑 WB 남발로 역습용 저블록이 무너져 실점 노출이 급증합니다.',
        },
        {
          xg: -0.07,
          oppPen: -0.105,
          fit: -4.8,
          score: -0.65,
          zones: { boxCompactness: -4.6, flankDefense: -4.0, highLineExposure: 4.5 },
          routes: { oppPressStealDelta: 0.08 },
        },
      );
    }
  } else if (tactic === 'gegenpressing') {
    const pressResRoles = [
      ...anchors,
      ...mezzalas,
      ...lineBreakers,
      ...boxToBoxes,
      ...falseNines,
      ...(anchors.length > 0 ? overlappingWbs : []),
    ];
    // v12.84.0 the line commander core axis holds the high line behind the press together
    const gegenFocalHit = focalMode === 'line_marshal';
    const gegenHitCount = pressResRoles.length + (gegenFocalHit ? 1 : 0);
    if (gegenHitCount >= 2) {
      const names = [
        ...pressResRoles.slice(0, gegenFocalHit ? 2 : 3).map((r) => PLAYER_ROLE_DEFINITIONS[r.roleId].shortName),
        ...(gegenFocalHit ? ['라인 지휘 축'] : []),
      ];
      pushResonance(
        {
          id: 'tactic_gegen_strong_res',
          scope: 'tactic',
          label: `게겐프레싱 × ${names.join(' + ')} 공명`,
          detail: '전방 압박 탈취와 세컨볼 지배력이 극대화되어 상대 빌드업을 질식시킵니다.',
        },
        {
          xg: 0.09,
          oppPen: 0.07,
          fit: 3.5,
          score: 0.56,
          zones: { pressIntensity: 4.2, transitionThreat: 3.2, midfieldControl: 2.0 },
          routes: { pressStealMult: 0.13 },
        },
      );
    } else if (gegenHitCount === 1) {
      const tag =
        pressResRoles.length > 0 ? PLAYER_ROLE_DEFINITIONS[pressResRoles[0].roleId].shortName : '라인 지휘 축';
      pushResonance(
        {
          id: 'tactic_gegen_mild_res',
          scope: 'tactic',
          label: `게겐프레싱 × ${tag} 공명`,
          detail: '높은 활동량과 압박 기동력이 게겐프레싱 효율을 끌어올립니다.',
        },
        {
          xg: 0.045,
          oppPen: 0.035,
          fit: 1.8,
          score: 0.28,
          zones: { pressIntensity: 2.2, transitionThreat: 1.6 },
          routes: { pressStealMult: 0.06 },
        },
      );
    }

    const pressVacancy =
      (freeRoams.length > 0 && targetMen.length > 0) ||
      (freeRoams.length > 0 && registas.length > 0 && anchors.length === 0) ||
      (freeRoams.length > 0 && stoppers.length > 0 && anchors.length === 0 && mezzalas.length === 0);
    if (pressVacancy) {
      pushDissonance(
        {
          id: 'tactic_gegen_press_dissonance',
          scope: 'tactic',
          severity: 'danger',
          label: '게겐프레싱 × 1차 압박 붕괴 불협화음',
          detail:
            '전방 압박 가담이 낮은 프리롤 10번·타겟맨 동시 기용 등으로 1차 압박망에 구멍이 뚫려 뒷공간 역습에 취약해집니다.',
        },
        {
          xg: -0.08,
          oppPen: -0.095,
          fit: -4.5,
          score: -0.62,
          zones: { pressIntensity: -4.8, highLineExposure: 4.8, boxCompactness: -2.8 },
          routes: { pressStealMult: -0.1 },
        },
      );
    }
  } else {
    // balanced: no extreme tactic dissonance; reward coherent internal role synergy smoothly
    const syn = evaluateRoleCombinationSynergy(
      playerTactics.individualRoles,
      starters,
      formation,
    );
    if (syn.synergies.length > 0) {
      const mult = Math.min(2, syn.synergies.length);
      pushResonance(
        {
          id: 'tactic_balanced_cohesion',
          scope: 'tactic',
          label: `밸런스 × 역할 시너지 조화 (${syn.synergies.length}종)`,
          detail: '극단적 편중 없이 역할 간 내부 시너지가 공수 전 구역에 고르게 작동합니다.',
        },
        {
          xg: 0.035 * mult,
          oppPen: 0.03 * mult,
          fit: 1.5 * mult,
          score: 0.24 * mult,
          zones: { midfieldControl: 1.4 * mult, boxCompactness: 1.2 * mult },
        },
      );
    }
  }

  // ── LAYER B: Formation Structure × Role Structural Compatibility ────────
  const isThreeBack = cbCount >= 3;
  const invertedOnWingback = invertedFbs.filter(
    (r) => r.sub === 'LWB' || r.sub === 'RWB',
  );
  const overlapOnWingback = overlappingWbs.filter(
    (r) => r.sub === 'LWB' || r.sub === 'RWB',
  );

  // 1) 3-back structure
  if (isThreeBack && wingbackSlotCount > 0) {
    if (invertedOnWingback.length > 0) {
      pushDissonance(
        {
          id: 'form_3back_inverted_wb',
          scope: 'formation',
          severity: 'danger',
          label: '3백 윙백에 인버티드 배치: 측면 폭 붕괴 경고',
          detail:
            '3백의 단독 측면 자원(LWB/RWB)이 안쪽으로 좁히면 공격 폭과 측면 수비 커버가 동시에 붕괴됩니다.',
          involvedPlayerIds: invertedOnWingback.map((r) => r.playerId),
        },
        {
          xg: -0.085,
          oppPen: -0.09,
          fit: -4.2,
          score: -0.6,
          zones: { flankAttack: -5.0, flankDefense: -5.0, highLineExposure: 4.0 },
          routes: { flankMult: -0.1 },
        },
      );
    } else if (
      (stoppers.length > 0 && bpCbs.length > 0) ||
      overlapOnWingback.length > 0
    ) {
      pushResonance(
        {
          id: 'form_3back_structure_res',
          scope: 'formation',
          label: '3백 구조 최적화 공명',
          detail:
            stoppers.length > 0 && bpCbs.length > 0
              ? '3백 커버링 스토퍼·빌드업 CB 분업으로 후방 안정성과 전개력이 동시에 상승합니다.'
              : '3백 단독 윙백의 오버래핑이 스리백 커버 위에서 측면 폭을 극대화합니다.',
        },
        {
          xg: 0.055,
          oppPen: 0.05,
          fit: 2.2,
          score: 0.36,
          zones: {
            flankAttack: overlapOnWingback.length > 0 ? 2.8 : 1.0,
            boxCompactness: stoppers.length > 0 ? 2.6 : 1.2,
            pressResistance: bpCbs.length > 0 ? 2.0 : 0,
          },
        },
      );
    }
  }

  // 2) 2-midfield structure (4-4-2, 3-4-3, etc.)
  if (centralMidCount <= 2) {
    const roamingMids = [...freeRoams, ...mezzalas];
    if (roamingMids.length > 0 && anchors.length === 0) {
      pushDissonance(
        {
          id: 'form_2mid_no_anchor',
          scope: 'formation',
          severity: 'danger',
          label: '2미들 중원 수적 공백 경고 (앵커 부재)',
          detail:
            '중앙 미드필더 2명 구조에서 홀딩 앵커 없이 프리롤·메찰라를 배치하면 중원 중앙이 텅 비어 역습에 노출됩니다.',
          involvedPlayerIds: roamingMids.map((r) => r.playerId),
        },
        {
          xg: -0.06,
          oppPen: -0.095,
          fit: -4.0,
          score: -0.58,
          zones: { midfieldControl: -4.6, boxCompactness: -4.2, highLineExposure: 3.4 },
          routes: { centralMult: -0.08, oppPressStealDelta: 0.08 },
        },
      );
    }
  }

  // 3) 3-midfield structure (4-3-3, 4-2-3-1, 3-5-2, etc.)
  if (centralMidCount >= 3) {
    const hasThirdRunner = mezzalas.length > 0 || freeRoams.length > 0 || boxToBoxes.length > 0;
    if (anchors.length > 0 && registas.length > 0 && hasThirdRunner) {
      const third = mezzalas[0] ?? freeRoams[0] ?? boxToBoxes[0];
      pushResonance(
        {
          id: 'form_3mid_triangle_res',
          scope: 'formation',
          label: '3미들 삼각 분업 완성 공명',
          detail:
            '홀딩 앵커(차단) · 레지스타(조율) · 메찰라/프리롤(침투) 삼각 편대가 중원을 완전히 장악합니다.',
          involvedPlayerIds: [anchors[0].playerId, registas[0].playerId, third.playerId],
        },
        {
          xg: 0.08,
          oppPen: 0.075,
          fit: 3.5,
          score: 0.56,
          zones: { midfieldControl: 4.4, pressResistance: 3.4, boxCompactness: 2.6 },
          routes: { centralMult: 0.1 },
        },
      );
    }
  }

  // 4) Lone ST vs Twin ST
  if (strikerCount >= 2 && targetMen.length > 0 && lineBreakers.length > 0) {
    pushResonance(
      {
        id: 'form_2st_big_small_res',
        scope: 'formation',
        label: '투톱 빅앤스몰 콤보 공명',
        detail:
          '타겟맨이 등지고 떨어뜨린 볼을 배후 침투 스트라이커가 마무리하는 정통 투톱 시너지가 발동합니다.',
        involvedPlayerIds: [targetMen[0].playerId, lineBreakers[0].playerId],
      },
      {
        xg: 0.085,
        oppPen: 0.02,
        fit: 2.8,
        score: 0.48,
        zones: { boxPresence: 3.8, transitionThreat: 3.4 },
        routes: { aerialMult: 0.08, counterMult: 0.08 },
      },
    );
  } else if (strikerCount === 1 && targetMen.length > 0) {
    const hasSupportRunner =
      insideForwards.length > 0 ||
      touchlineWingers.length > 0 ||
      overlappingWbs.length > 0 ||
      mezzalas.length > 0 ||
      freeRoams.length > 0 ||
      shadowStrikers.length > 0 ||
      boxToBoxes.length > 0 ||
      focalMode === 'iso_crack' ||
      focalMode === 'playmaking';
    if (!hasSupportRunner || (wideAttSlotCount === 0 && !hasSupportRunner)) {
      pushDissonance(
        {
          id: 'form_1st_target_isolated',
          scope: 'formation',
          severity: 'warn',
          label: '원톱 타겟맨 고립 경고',
          detail:
            '원톱 타겟맨 주변에 침투·크로스 지원 역할(인사이드 FW·터치라인 윙·오버래핑 WB·메찰라)이 없어 전방에서 고립됩니다.',
          involvedPlayerIds: [targetMen[0].playerId],
        },
        {
          xg: -0.065,
          oppPen: -0.025,
          fit: -2.5,
          score: -0.36,
          zones: { boxPresence: -3.4, flankAttack: -1.6 },
        },
      );
    }
  }

  // 5) v12.54.0 a false nine needs runners into the space he vacates
  if (falseNines.length > 0) {
    const runners = [...insideForwards, ...shadowStrikers, ...lineBreakers, ...mezzalas, ...boxToBoxes];
    if (runners.length > 0) {
      pushResonance(
        {
          id: 'form_false_nine_runners_res',
          scope: 'formation',
          label: '폴스 9 × 침투 자원 공명',
          detail: '9번이 내려와 비운 중앙을 2선·측면 침투자가 채워 센터백이 따라 나올지 지킬지 갈등합니다.',
          involvedPlayerIds: [falseNines[0].playerId, runners[0].playerId],
        },
        {
          xg: 0.06,
          oppPen: 0.015,
          fit: 2.4,
          score: 0.4,
          zones: { boxPresence: 2.6, midfieldControl: 1.8 },
          routes: { centralMult: 0.07 },
        },
      );
    } else {
      pushDissonance(
        {
          id: 'form_false_nine_no_runner',
          scope: 'formation',
          severity: 'warn',
          label: '폴스 9 하강 공간에 침투자 부재',
          detail: '9번이 내려와도 비운 중앙으로 뛰어들 인사이드 FW·섀도 ST·메찰라가 없어 박스가 비게 됩니다.',
          involvedPlayerIds: [falseNines[0].playerId],
        },
        {
          xg: -0.05,
          fit: -2.2,
          score: -0.32,
          zones: { boxPresence: -3.0 },
        },
      );
    }
  }

  // ── LAYER C (v12.41.0): Goalkeeper Role × Defensive Line Height ─────────
  const isHighLineSetup =
    tactic === 'possession' ||
    tactic === 'gegenpressing' ||
    formation === '3-3-3-1' ||
    formation === '3-2-4-1';
  const isLowBlockSetup = tactic === 'counter' || formation === '3-5-2-dm';
  if (sweeperKeepers.length > 0) {
    const gkIds = sweeperKeepers.map((r) => r.playerId);
    if (isHighLineSetup) {
      pushResonance(
        {
          id: 'gk_sweeper_high_line_res',
          scope: 'tactic',
          label: '하이라인 × 스위퍼 키퍼 공명',
          detail: '높은 수비 라인 뒷공간을 골키퍼가 먼저 쓸어내고 후방 빌드업 숫자 우위까지 더합니다.',
          involvedPlayerIds: gkIds,
        },
        {
          xg: 0.02,
          oppPen: 0.06,
          fit: 1.8,
          score: 0.3,
          zones: { highLineExposure: -3.0, pressResistance: 1.8 },
        },
      );
    } else if (isLowBlockSetup) {
      pushDissonance(
        {
          id: 'gk_sweeper_low_block_dissonance',
          scope: 'tactic',
          severity: 'warn',
          label: '로우블록 × 스위퍼 키퍼 전진 불협화음',
          detail: '내려앉은 수비 블록 뒤에서 골키퍼만 높이 서 있어 중거리 로빙슛 각도가 열립니다.',
          involvedPlayerIds: gkIds,
        },
        {
          oppPen: -0.045,
          fit: -1.8,
          score: -0.26,
          zones: { boxCompactness: -1.6 },
        },
      );
    }
  }
  if (lineShotStoppers.length > 0) {
    const gkIds = lineShotStoppers.map((r) => r.playerId);
    if (isLowBlockSetup) {
      pushResonance(
        {
          id: 'gk_shot_stopper_low_block_res',
          scope: 'tactic',
          label: '로우블록 × 라인 샷스토퍼 공명',
          detail: '촘촘한 저블록이 슈팅 각도를 좁히고 골라인의 반사 선방이 마지막 문을 닫습니다.',
          involvedPlayerIds: gkIds,
        },
        {
          oppPen: 0.07,
          fit: 1.8,
          score: 0.3,
          zones: { boxCompactness: 2.6 },
        },
      );
    } else if (tactic === 'gegenpressing' || formation === '3-3-3-1') {
      pushDissonance(
        {
          id: 'gk_shot_stopper_high_line_dissonance',
          scope: 'tactic',
          severity: 'warn',
          label: '하이라인 × 라인 샷스토퍼 뒷공간 불협화음',
          detail: '전방 압박으로 올라간 라인 뒤를 골키퍼가 커버하지 못해 스루패스 1대1 노출이 늘어납니다.',
          involvedPlayerIds: gkIds,
        },
        {
          oppPen: -0.05,
          fit: -1.8,
          score: -0.26,
          zones: { highLineExposure: 2.6 },
        },
      );
    }
  }

  // Clamp symmetric bounds cleanly
  xgDelta = round3(clamp(xgDelta, -0.14, 0.14));
  oppXgPenaltyDelta = round3(clamp(oppXgPenaltyDelta, -0.14, 0.14));
  tacticalFitDelta = Math.round(clamp(tacticalFitDelta, -6, 5));
  const netScore = round2(clamp(netRaw, -1, 1));

  zoneModifiers.midfieldControl = round1(clamp(zoneModifiers.midfieldControl, -7, 7));
  zoneModifiers.flankAttack = round1(clamp(zoneModifiers.flankAttack, -7, 7));
  zoneModifiers.flankDefense = round1(clamp(zoneModifiers.flankDefense, -7, 7));
  zoneModifiers.highLineExposure = round1(clamp(zoneModifiers.highLineExposure, -6, 8));
  zoneModifiers.transitionThreat = round1(clamp(zoneModifiers.transitionThreat, -7, 7));
  zoneModifiers.boxPresence = round1(clamp(zoneModifiers.boxPresence, -7, 7));
  zoneModifiers.boxCompactness = round1(clamp(zoneModifiers.boxCompactness, -7, 7));
  zoneModifiers.pressIntensity = round1(clamp(zoneModifiers.pressIntensity, -6, 6));
  zoneModifiers.pressResistance = round1(clamp(zoneModifiers.pressResistance, -7, 7));

  const resonances = items.filter((i) => i.kind === 'resonance');
  const dissonances = items.filter((i) => i.kind === 'dissonance');

  const tone: TacticFormationRoleFitResult['tone'] =
    dissonances.length > 0 && netScore < -0.05
      ? 'dissonance'
      : resonances.length > 0 && netScore > 0.05
        ? 'resonance'
        : dissonances.length > 0 && resonances.length === 0
          ? 'dissonance'
          : resonances.length > 0 && dissonances.length === 0
            ? 'resonance'
            : 'neutral';

  // v12.79 a resonant set-up beds in by the manager's tactical command (gains only, ±12% at the axis ends)
  const resMult =
    tone === 'resonance' && params.commandTactical != null
      ? resolveTacticalAdaptation({ tactical: params.commandTactical, motivation: 50, crisis: 50 })
      : 1;
  if (resMult !== 1) {
    if (xgDelta > 0) xgDelta = round3(xgDelta * resMult);
    if (oppXgPenaltyDelta > 0) oppXgPenaltyDelta = round3(oppXgPenaltyDelta * resMult);
    if (tacticalFitDelta > 0) tacticalFitDelta = Math.round(tacticalFitDelta * resMult);
    for (const k of Object.keys(zoneModifiers) as (keyof RoleZoneModifiers)[]) {
      const v = zoneModifiers[k];
      const isGain = k === 'highLineExposure' ? v < 0 : v > 0;
      if (isGain) zoneModifiers[k] = round1(v * resMult);
    }
  }

  const summaryLine =
    tone === 'dissonance'
      ? `🔴 ${dissonances[0].label}`
      : tone === 'resonance'
        ? `🟢 ${resonances[0].label}`
        : items.length > 0
          ? `⚖️ 공명 ${resonances.length} · 경고 ${dissonances.length} (상쇄)`
          : '전술·포메이션·역할 무난한 균형 배치';

  return {
    items,
    resonances,
    dissonances,
    netScore,
    tacticalFitDelta,
    xgDelta,
    oppXgPenaltyDelta,
    zoneModifiers,
    routeModifiers,
    avgFamiliarityPct,
    tone,
    summaryLine,
  };
}

/**
 * Evaluates whether an active role/focal player faces high-pressure volatility against a strong opponent
 * (suitability < 70 or OVR <= 80 vs opponent avg OVR 85+ / UCL / Top-4), and whether a 28+ veteran
 * or anchor/stopper cover mitigates 50% of the volatility risk.
 */
export function evaluateHighPressureRoleContext(params: {
  player: Player;
  suitabilityScore: number;
  starters: readonly (Player | null)[];
  playerTactics?: PlayerTacticsConfig | null;
  opponentAvgOvr?: number;
  opponentRank?: number;
  competition?: 'league' | 'cup' | 'ucl';
}): {
  isHighPressureTest: boolean;
  hasShieldMitigation: boolean;
  volatilityPenalty: number;
} {
  const {
    player,
    suitabilityScore,
    starters,
    playerTactics,
    opponentAvgOvr = 80,
    opponentRank,
    competition = 'league',
  } = params;

  const isUnderdogHolder = suitabilityScore < 70 || player.ovr <= 80;
  const isStrongOpponent =
    opponentAvgOvr >= 85 ||
    competition === 'ucl' ||
    (typeof opponentRank === 'number' && opponentRank > 0 && opponentRank <= 4);

  if (!isUnderdogHolder || !isStrongOpponent) {
    return {
      isHighPressureTest: false,
      hasShieldMitigation: false,
      volatilityPenalty: 0,
    };
  }

  const hasVeteranTeammate = starters.some(
    (s) => s && s.id !== player.id && typeof s.age === 'number' && s.age >= 28,
  );
  const hasCoverRole = Boolean(
    playerTactics?.individualRoles.some(
      (r) =>
        r.playerId !== player.id &&
        (r.roleId === 'ball_winner_anchor' || r.roleId === 'covering_stopper'),
    ),
  );
  const hasShieldMitigation = hasVeteranTeammate || hasCoverRole;
  const basePenalty = 0.24;
  const volatilityPenalty = round2(hasShieldMitigation ? basePenalty * 0.5 : basePenalty);

  return {
    isHighPressureTest: true,
    hasShieldMitigation,
    volatilityPenalty,
  };
}

// ============================================================================
// 3. STAMINA MULTIPLIER MAP HELPER
// ============================================================================

export function buildRoleStaminaMultMap(
  playerTactics: PlayerTacticsConfig | null | undefined,
): Record<string, number> {
  const map: Record<string, number> = {};
  if (!playerTactics) return map;

  for (const assign of playerTactics.individualRoles) {
    const def = PLAYER_ROLE_DEFINITIONS[assign.roleId];
    if (def) {
      map[assign.playerId] = def.staminaMult;
    }
  }
  if (playerTactics.focalPoint) {
    const pid = playerTactics.focalPoint.playerId;
    const prev = map[pid] ?? 1.0;
    // Cap stacked multiplier so focal + overlapping_wb stays realistic (max 1.32x)
    map[pid] = round2(clamp(prev * getFocalPointStaminaMult(playerTactics.focalPoint.mode), 0.85, 1.32));
  }
  return map;
}

// ============================================================================
// 4. OPPONENT ZONE POOL & DIRECT MATCHUP ENGINE (14 ROLES + FOCAL POINT)
// ============================================================================

function avgOf(players: Player[], getter: (p: Player) => number, fallback = 78): number {
  if (players.length === 0) return fallback;
  return players.reduce((s, p) => s + getter(p), 0) / players.length;
}

function maxOf(players: Player[], getter: (p: Player) => number, fallback = 78): number {
  if (players.length === 0) return fallback;
  return Math.max(...players.map(getter));
}

function estimateFallbackOpponentSnapshot(opp: RoleMatchupTeamInput): OpponentTacticalSnapshot {
  const formCfg = FORMATIONS[opp.formation] ?? FORMATIONS['4-3-3'];
  const filled = opp.starters.filter((p): p is Player => Boolean(p));
  const outfield = filled.filter((p) => p.position !== 'GK');
  const cbs: Player[] = [];
  const wideDef: Player[] = [];
  const mids: Player[] = [];
  const fwds: Player[] = [];

  opp.starters.forEach((p, idx) => {
    if (!p || !formCfg.slots[idx]) return;
    const sub = formCfg.slots[idx].subPosition;
    if (sub === 'CB') cbs.push(p);
    else if (sub === 'LB' || sub === 'RB' || sub === 'LWB' || sub === 'RWB') wideDef.push(p);
    else if (sub === 'CDM' || sub === 'CM' || sub === 'CAM') mids.push(p);
    else if (sub !== 'GK') fwds.push(p);
  });

  const avgPhy = avgOf(outfield, (p) => getPlayerAttributes(p).phy, 78);
  // v12.53.0: pressing / transition run on speed (PAC), compactness / midfield duels on strength (PHY)
  const avgPac = avgOf(outfield, (p) => getPlayerAttributes(p).pac, 78);
  const avgSta = avgOf(outfield, (p) => readRoleAttr(p, 'stamina'), 78);
  const avgCbDef = avgOf(cbs, (p) => getPlayerAttributes(p).def, 78);
  const avgWideDef = avgOf(wideDef, (p) => getPlayerAttributes(p).def, 76);
  const avgMidPas = avgOf(mids, (p) => getPlayerAttributes(p).pas, 78);
  const avgFwdPac = avgOf(fwds, (p) => getPlayerAttributes(p).pac, 78);

  const pressMod =
    opp.tactic === 'gegenpressing'
      ? 16
      : opp.tactic === 'possession'
        ? 4
        : opp.tactic === 'counter'
          ? -15
          : 2;
  const lineMod =
    opp.tactic === 'gegenpressing'
      ? 16
      : opp.tactic === 'possession'
        ? 9
        : opp.tactic === 'counter'
          ? -20
          : 0;
  const boxMod =
    opp.tactic === 'counter'
      ? 10
      : opp.tactic === 'gegenpressing'
        ? -6
        : 2;
  const flankDefMod =
    opp.tactic === 'counter'
      ? 6
      : opp.tactic === 'wingplay'
        ? -5
        : opp.tactic === 'gegenpressing'
          ? -4
          : 2;
  const transMod =
    opp.tactic === 'counter'
      ? 12
      : opp.tactic === 'gegenpressing'
        ? 6
        : opp.tactic === 'possession'
          ? -6
          : 2;

  const formLineBase =
    opp.formation === '3-3-3-1'
      ? 88
      : opp.formation === '3-2-4-1'
        ? 78
        : opp.formation === '3-5-2-dm'
          ? 44
          : opp.formation === '4-4-2'
            ? 50
            : 66;

  return {
    pressIntensity: clamp(Math.round(avgPac * 0.3 + avgPhy * 0.2 + avgSta * 0.5 + pressMod), 25, 99),
    flankDefense: clamp(Math.round(avgWideDef * 0.7 + avgCbDef * 0.3 + flankDefMod), 30, 99),
    highLineExposure: clamp(Math.round(formLineBase + lineMod), 15, 98),
    boxCompactness: clamp(Math.round(avgCbDef * 0.8 + avgPhy * 0.2 + boxMod - 4), 30, 99),
    transitionThreat: clamp(Math.round(avgFwdPac * 0.7 + avgMidPas * 0.3 + transMod), 30, 99),
    midfieldControl: clamp(Math.round(avgMidPas * 0.7 + avgPhy * 0.3), 30, 99),
  };
}

function getOrCreateShare(
  map: Record<string, PlayerShareModifier>,
  playerId: string,
): PlayerShareModifier {
  if (!map[playerId]) {
    map[playerId] = {
      goalMult: 1.0,
      assistMult: 1.0,
      ratingMod: 0,
      routeGoalBonus: {},
      routeAssistBonus: {},
    };
  }
  return map[playerId];
}

function verdictFromEdge(edge: number, suitScore: number): PlayerMatchupVerdict {
  if (suitScore < 64 || edge <= -0.22) return 'risk';
  if (suitScore >= 74 && edge >= 0.20) return 'advantage';
  return 'even';
}

/**
 * Evaluates single-team internal tactical adjustments (suitability + IP/OOP tradeoffs +
 * combination synergy) without needing an opponent. Used by `evaluateTeamTacticalProfile`.
 */
export function evaluateInternalPlayerTacticsOverlay(params: {
  starters: readonly (Player | null)[];
  formation: FormationId;
  tactic?: TacticId;
  managerTraitId: ManagerTraitId | null;
  playerTactics?: PlayerTacticsConfig | null;
  roleFamiliarity?: RoleFamiliarityMap | null;
  commandTactical?: number;
}): {
  zoneModifiers: RoleZoneModifiers;
  synergyReport: RoleCombinationSynergyResult;
  tripleFit: TacticFormationRoleFitResult;
  avgSuitability: number;
} {
  const zero = createZeroZoneModifiers();
  const {
    starters,
    formation,
    tactic = 'balanced',
    managerTraitId,
    playerTactics,
    roleFamiliarity,
  } = params;
  const tripleFit = evaluateTacticFormationRoleFit({
    starters,
    formation,
    tactic,
    playerTactics,
    roleFamiliarity,
    commandTactical: params.commandTactical,
  });
  if (!hasActiveOnPitchTactics(playerTactics) || !playerTactics) {
    return {
      zoneModifiers: zero,
      synergyReport: evaluateRoleCombinationSynergy([], starters, formation),
      tripleFit,
      avgSuitability: 78,
    };
  }

  const formCfg = FORMATIONS[formation] ?? FORMATIONS['4-3-3'];
  const synergyReport = evaluateRoleCombinationSynergy(
    playerTactics.individualRoles,
    starters,
    formation,
  );
  addZoneModifiers(zoneModifiersFrom(zero, synergyReport.zoneModifiers), {});
  addZoneModifiers(zero, {
    midfieldControl: tripleFit.zoneModifiers.midfieldControl * 0.55,
    flankAttack: tripleFit.zoneModifiers.flankAttack * 0.55,
    flankDefense: tripleFit.zoneModifiers.flankDefense * 0.55,
    highLineExposure: tripleFit.zoneModifiers.highLineExposure * 0.55,
    transitionThreat: tripleFit.zoneModifiers.transitionThreat * 0.55,
    boxPresence: tripleFit.zoneModifiers.boxPresence * 0.55,
    boxCompactness: tripleFit.zoneModifiers.boxCompactness * 0.55,
    pressIntensity: tripleFit.zoneModifiers.pressIntensity * 0.55,
    pressResistance: tripleFit.zoneModifiers.pressResistance * 0.55,
  });

  const coverMit = synergyReport.overlapCoverMitigation;
  let suitSum = 0;
  let suitCount = 0;

  for (const assign of playerTactics.individualRoles) {
    const slotIdx = starters.findIndex((p) => p?.id === assign.playerId);
    if (slotIdx < 0) continue;
    const player = starters[slotIdx];
    if (!player) continue;
    const sub = formCfg.slots[slotIdx]?.subPosition ?? getPrimaryPosition(player);
    const suit = evaluatePlayerRoleSuitability(player, sub, assign.roleId, managerTraitId);
    suitSum += suit.score;
    suitCount += 1;

    // Positive gain above 68, genuine backfire below 68 (zero free stat buffs!)
    const famScale = getFamiliarityExecutionScale(
      getRoleFamiliarityPct(roleFamiliarity, player.id, assign.roleId),
    );
    const f = clamp((suit.score - 68) / 22, -1.25, 1.0);
    const posF = Math.max(0, f) * famScale * ROLE_SUITABILITY_GAIN_SCALE;
    const negF = Math.min(0, f);

    switch (assign.roleId) {
      case 'regista':
        addZoneModifiers(zero, {
          midfieldControl: posF * 2.8 + negF * 3.0,
          pressResistance: posF * 2.4 + negF * 3.4,
          boxCompactness: -0.9, // OOP physical tradeoff
        });
        break;
      case 'ball_winner_anchor':
        addZoneModifiers(zero, {
          boxCompactness: posF * 2.8 + negF * 2.6,
          flankDefense: posF * 1.4,
          highLineExposure: -(posF * 1.8),
          boxPresence: -1.1, // OOP attacking tradeoff
        });
        break;
      case 'mezzala':
        addZoneModifiers(zero, {
          midfieldControl: posF * 2.0 + negF * 2.4,
          boxPresence: posF * 2.2 + negF * 1.8,
          flankDefense: -1.5,
        });
        break;
      case 'free_roam_10':
        addZoneModifiers(zero, {
          midfieldControl: posF * 2.4 + negF * 2.6,
          boxPresence: posF * 2.0 + negF * 2.0,
          pressIntensity: -1.8,
          flankDefense: -1.2,
        });
        break;
      case 'overlapping_wb': {
        const oopScale = 1 - coverMit;
        addZoneModifiers(zero, {
          flankAttack: posF * 3.6 + negF * 3.0,
          flankDefense: -(2.8 * oopScale) + negF * 1.6,
          highLineExposure: 3.2 * oopScale,
        });
        break;
      }
      case 'inverted_fb':
        addZoneModifiers(zero, {
          midfieldControl: posF * 2.4 + negF * 2.6,
          pressResistance: posF * 1.8 + negF * 2.2,
          flankAttack: -1.8,
        });
        break;
      case 'ball_playing_cb':
        addZoneModifiers(zero, {
          pressResistance: posF * 2.6 + negF * 3.2,
          midfieldControl: posF * 1.4,
          boxCompactness: -0.8 + negF * 2.2,
        });
        break;
      case 'covering_stopper':
        addZoneModifiers(zero, {
          boxCompactness: posF * 2.6 + negF * 2.4,
          highLineExposure: -(posF * 3.2),
          pressResistance: -1.6,
        });
        break;
      case 'touchline_winger':
        addZoneModifiers(zero, {
          flankAttack: posF * 3.4 + negF * 2.8,
          midfieldControl: -1.2,
        });
        break;
      case 'inside_forward':
        addZoneModifiers(zero, {
          boxPresence: posF * 3.0 + negF * 2.6,
          flankAttack: posF * 1.0,
          flankDefense: -1.5,
        });
        break;
      case 'target_man':
        addZoneModifiers(zero, {
          boxPresence: posF * 3.4 + negF * 2.8,
          transitionThreat: -1.6,
        });
        break;
      case 'line_breaker_st':
        addZoneModifiers(zero, {
          transitionThreat: posF * 3.6 + negF * 2.8,
          midfieldControl: -1.3,
        });
        break;
      case 'sweeper_keeper':
        addZoneModifiers(zero, {
          highLineExposure: -(posF * 2.6) - negF * 2.0,
          pressResistance: posF * 1.6 + negF * 1.8,
          boxCompactness: -0.6, // OOP: keeper off the line opens lob angles
        });
        break;
      case 'line_shot_stopper':
        addZoneModifiers(zero, {
          boxCompactness: posF * 2.6 + negF * 2.2,
          highLineExposure: 0.8, // OOP: stays deep behind a high line
          pressResistance: -0.8,
        });
        break;
      // v12.54.0
      case 'false_nine':
        addZoneModifiers(zero, {
          midfieldControl: posF * 2.4 + negF * 2.4,
          pressResistance: posF * 1.2 + negF * 1.4,
          boxPresence: posF * 1.2 + negF * 1.6 - 0.8, // OOP: fewer bodies in the box
        });
        break;
      case 'box_to_box':
        addZoneModifiers(zero, {
          midfieldControl: posF * 2.2 + negF * 2.2,
          boxPresence: posF * 1.8 + negF * 1.4,
          pressIntensity: posF * 1.4,
          boxCompactness: posF * 1.0 + negF * 1.2,
        });
        break;
      case 'shadow_striker':
        addZoneModifiers(zero, {
          boxPresence: posF * 3.2 + negF * 2.6,
          transitionThreat: posF * 1.4,
          pressIntensity: -1.2, // OOP: little pressing from the second line
          midfieldControl: -0.8,
        });
        break;
      case 'tuck_in_fb':
        addZoneModifiers(zero, {
          boxCompactness: posF * 2.0 + negF * 2.0,
          highLineExposure: -(posF * 2.2),
          pressResistance: posF * 1.2,
          flankAttack: -2.0, // OOP: no overlap from that side
        });
        break;
    }
  }

  if (playerTactics.focalPoint) {
    const fp = playerTactics.focalPoint;
    const slotIdx = starters.findIndex((p) => p?.id === fp.playerId);
    if (slotIdx >= 0 && starters[slotIdx]) {
      const player = starters[slotIdx]!;
      const sub = formCfg.slots[slotIdx]?.subPosition ?? getPrimaryPosition(player);
      const suit = evaluateFocalPointSuitability(player, sub, fp.mode, managerTraitId);
      suitSum += suit.score;
      suitCount += 1;
      const famScale = getFamiliarityExecutionScale(
        getFocalFamiliarityPct(roleFamiliarity, player.id, fp.mode),
      );
      const rawF = clamp((suit.score - 70) / 22, -1.2, 1.0);
      const f = rawF > 0 ? rawF * famScale * ROLE_SUITABILITY_GAIN_SCALE : rawF;
      if (fp.mode === 'finish') {
        addZoneModifiers(zero, {
          boxPresence: f * 2.6,
          pressIntensity: -1.0,
        });
      } else if (fp.mode === 'playmaking') {
        addZoneModifiers(zero, {
          midfieldControl: f * 2.6,
          pressResistance: f * 1.4,
          pressIntensity: -1.0,
        });
      } else if (fp.mode === 'iso_crack') {
        addZoneModifiers(zero, {
          flankAttack: f * 2.6,
          transitionThreat: f * 1.4,
          flankDefense: -1.2,
        });
      } else if (fp.mode === 'line_marshal') {
        // v12.84.0 the line commander: one line, less space behind it - the line holds, fewer go forward
        addZoneModifiers(zero, {
          highLineExposure: -(f * 2.6),
          flankDefense: f * 1.4,
          transitionThreat: -1.0,
        });
      } else {
        // v12.84.0 the breakwater: the box entry shut - a destroyer adds little on the ball
        addZoneModifiers(zero, {
          boxCompactness: f * 2.6,
          midfieldControl: f * 1.4,
          pressResistance: -1.0,
        });
      }
    }
  }

  // Clamp aggregate internal zone deltas cleanly
  zero.midfieldControl = round1(clamp(zero.midfieldControl, -11, 11));
  zero.flankAttack = round1(clamp(zero.flankAttack, -11, 11));
  zero.flankDefense = round1(clamp(zero.flankDefense, -11, 11));
  zero.highLineExposure = round1(clamp(zero.highLineExposure, -10, 12));
  zero.transitionThreat = round1(clamp(zero.transitionThreat, -11, 11));
  zero.boxPresence = round1(clamp(zero.boxPresence, -11, 11));
  zero.boxCompactness = round1(clamp(zero.boxCompactness, -11, 11));
  zero.pressIntensity = round1(clamp(zero.pressIntensity, -9, 9));
  zero.pressResistance = round1(clamp(zero.pressResistance, -11, 11));

  return {
    zoneModifiers: zero,
    synergyReport,
    tripleFit,
    avgSuitability: suitCount > 0 ? Math.round(suitSum / suitCount) : 78,
  };
}

function zoneModifiersFrom(
  target: RoleZoneModifiers,
  source: RoleZoneModifiers,
): RoleZoneModifiers {
  addZoneModifiers(target, source);
  return target;
}

// ============================================================================
// 4B. ROLE-VS-ROLE COUNTER MATRIX (v12.41.0)
//     Anti-symmetric: if A counters B by d, then B vs A is -d.
// ============================================================================

export interface RoleCounterPair {
  winner: PlayerRoleId;
  loser: PlayerRoleId;
  /** Normalized edge swing (0.06..0.22) */
  delta: number;
  reason: string;
}

export const ROLE_COUNTER_PAIRS: readonly RoleCounterPair[] = [
  { winner: 'ball_winner_anchor', loser: 'free_roam_10', delta: 0.2, reason: '홀딩 앵커가 프리롤 10번의 포켓을 그림자처럼 지운다' },
  { winner: 'ball_winner_anchor', loser: 'mezzala', delta: 0.12, reason: '앵커가 하프스페이스 늦은 침투 길목을 먼저 막는다' },
  { winner: 'mezzala', loser: 'regista', delta: 0.12, reason: '메찰라의 전진 압박이 레지스타의 첫 터치를 노린다' },
  { winner: 'regista', loser: 'ball_winner_anchor', delta: 0.08, reason: '레지스타의 원터치 전환이 앵커의 커버 범위를 벗어난다' },
  { winner: 'touchline_winger', loser: 'inverted_fb', delta: 0.18, reason: '안쪽으로 좁힌 인버티드 FB 바깥에서 윙어가 1대1로 고립된다' },
  { winner: 'touchline_winger', loser: 'overlapping_wb', delta: 0.14, reason: '윙백이 올라간 뒷공간을 윙어가 그대로 찌른다' },
  { winner: 'inside_forward', loser: 'overlapping_wb', delta: 0.12, reason: '오버래핑 뒤 하프스페이스로 컷인 침투가 열린다' },
  { winner: 'inverted_fb', loser: 'inside_forward', delta: 0.12, reason: '인버티드 FB가 컷인 동선인 하프스페이스를 미리 메운다' },
  { winner: 'covering_stopper', loser: 'line_breaker_st', delta: 0.2, reason: '커버링 스토퍼가 라인 뒤 침투 공간을 먼저 지운다' },
  { winner: 'covering_stopper', loser: 'target_man', delta: 0.12, reason: '스토퍼의 공중 경합·몸싸움이 타겟맨 포스트 플레이를 끊는다' },
  { winner: 'target_man', loser: 'ball_playing_cb', delta: 0.16, reason: '타겟맨의 피지컬 경합이 빌드업 CB의 수비 약점을 파고든다' },
  { winner: 'line_breaker_st', loser: 'ball_playing_cb', delta: 0.1, reason: '전진한 빌드업 CB 뒤 공간으로 배후 침투가 쏟아진다' },
  { winner: 'sweeper_keeper', loser: 'line_breaker_st', delta: 0.18, reason: '스위퍼 키퍼가 스루패스를 박스 밖에서 먼저 걷어낸다' },
  { winner: 'line_breaker_st', loser: 'line_shot_stopper', delta: 0.12, reason: '라인에 머무는 키퍼 앞 넓은 공간에서 1대1이 반복된다' },
  { winner: 'target_man', loser: 'sweeper_keeper', delta: 0.1, reason: '크로스·세컨볼 공중전에서 전진한 키퍼의 골문이 빈다' },
  { winner: 'line_shot_stopper', loser: 'inside_forward', delta: 0.14, reason: '컷인 감아차기 각도를 골라인 반사 선방이 지운다' },
  { winner: 'line_shot_stopper', loser: 'target_man', delta: 0.08, reason: '골라인 근처 헤더를 반사 선방으로 막아낸다' },
  { winner: 'free_roam_10', loser: 'covering_stopper', delta: 0.08, reason: '라인 사이 포켓에서 스토퍼를 끌어내 뒷공간을 연다' },
  // v12.54.0
  { winner: 'false_nine', loser: 'covering_stopper', delta: 0.14, reason: '내려오는 폴스 9을 따라 나온 스토퍼 뒤 공간이 열린다' },
  { winner: 'ball_winner_anchor', loser: 'false_nine', delta: 0.12, reason: '앵커가 폴스 9의 하강 지점을 먼저 점유해 연계를 끊는다' },
  { winner: 'box_to_box', loser: 'regista', delta: 0.1, reason: '박스투박스의 활동량 압박이 레지스타의 템포를 끊는다' },
  { winner: 'box_to_box', loser: 'free_roam_10', delta: 0.08, reason: '박스투박스가 프리롤 10번을 끝까지 따라붙는다' },
  { winner: 'shadow_striker', loser: 'regista', delta: 0.12, reason: '레지스타가 놓친 2선 늦은 침투가 박스로 쏟아진다' },
  { winner: 'ball_winner_anchor', loser: 'shadow_striker', delta: 0.1, reason: '앵커가 섀도 스트라이커의 2선 침투 길목을 따라간다' },
  { winner: 'tuck_in_fb', loser: 'inside_forward', delta: 0.1, reason: '안쪽으로 좁혀 선 턱인 FB가 컷인 동선을 먼저 막는다' },
  { winner: 'touchline_winger', loser: 'tuck_in_fb', delta: 0.12, reason: '좁혀 선 턱인 FB 바깥 터치라인에서 1대1이 열린다' },
] as const;

const ROLE_COUNTER_LOOKUP: Map<string, RoleCounterPair> = (() => {
  const map = new Map<string, RoleCounterPair>();
  for (const pair of ROLE_COUNTER_PAIRS) {
    map.set(`${pair.winner}>${pair.loser}`, pair);
  }
  return map;
})();

/** v12.41.0: anti-symmetric counter edge for `myRole` facing `oppRole` (-0.22..+0.22). */
export function getRoleCounterDelta(myRole: PlayerRoleId, oppRole: PlayerRoleId): number {
  const win = ROLE_COUNTER_LOOKUP.get(`${myRole}>${oppRole}`);
  if (win) return win.delta;
  const loss = ROLE_COUNTER_LOOKUP.get(`${oppRole}>${myRole}`);
  if (loss) return -loss.delta;
  return 0;
}

export function getRoleCounterReason(myRole: PlayerRoleId, oppRole: PlayerRoleId): string | null {
  return (
    ROLE_COUNTER_LOOKUP.get(`${myRole}>${oppRole}`)?.reason ??
    ROLE_COUNTER_LOOKUP.get(`${oppRole}>${myRole}`)?.reason ??
    null
  );
}

/** Max total counter swing a single role can receive from every opposing role combined */
export const ROLE_COUNTER_TOTAL_CAP = 0.3;

/**
 * Direct Opponent Tactic + Direct Opposing Starter Sub-Attribute Matchup Engine.
 * Evaluates every assigned individual role (max 3) and focal point (max 1) directly
 * against the opponent's tactical shape AND actual opposing starters in the facing zone,
 * combined symmetrically with Tactic × Formation × Role triple resonance & dissonance.
 */
export function evaluatePlayerRoleMatchups(
  myInput: RoleMatchupTeamInput,
  oppInput: RoleMatchupTeamInput,
  oppProfileOverride?: OpponentTacticalSnapshot,
): PlayerRoleMatchupReport {
  const playerTactics = myInput.playerTactics;
  const zeroZones = createZeroZoneModifiers();
  const zeroRoutes = createZeroRouteModifiers();
  const emptySynergy = evaluateRoleCombinationSynergy([], myInput.starters, myInput.formation);
  const tripleFit = evaluateTacticFormationRoleFit({
    starters: myInput.starters,
    formation: myInput.formation,
    tactic: myInput.tactic,
    playerTactics,
    roleFamiliarity: myInput.roleFamiliarity,
    commandTactical: myInput.commandTactical,
  });

  if (!hasActiveOnPitchTactics(playerTactics) || !playerTactics) {
    return {
      playerMatchups: [],
      synergyReport: emptySynergy,
      tripleFit,
      zoneModifiers: zeroZones,
      routeModifiers: zeroRoutes,
      shareModifiers: {},
      staminaMultByPlayerId: {},
      roleEdgeByPlayerId: {},
      xgBonusDelta: 0,
      oppXgPenaltyDelta: 0,
    };
  }

  const myFormCfg = FORMATIONS[myInput.formation] ?? FORMATIONS['4-3-3'];
  const oppFormCfg = FORMATIONS[oppInput.formation] ?? FORMATIONS['4-3-3'];
  const oppProfile = oppProfileOverride ?? estimateFallbackOpponentSnapshot(oppInput);
  const oppManagerOvr = oppInput.managerOvr ?? 82;

  const synergyReport = evaluateRoleCombinationSynergy(
    playerTactics.individualRoles,
    myInput.starters,
    myInput.formation,
  );
  const coverMit = synergyReport.overlapCoverMitigation;
  // v12.41.0: zone modifiers here are the PURE head-to-head delta. Internal role/synergy/triple-fit
  // zones are applied once in `evaluateInternalPlayerTacticsOverlay` (no double-dipping).
  const zoneModifiers = createZeroZoneModifiers();
  const routeModifiers = createZeroRouteModifiers();
  addRouteModifiers(routeModifiers, synergyReport.routeModifiers);
  addRouteModifiers(routeModifiers, tripleFit.routeModifiers);

  // Partition opposing starters into facing zones
  const oppFrontMid: Player[] = []; // ST, CAM, CM, CDM (pressers against regista)
  const oppFrontPress: Player[] = []; // ST, LW, RW, CAM (pressers against CB)
  const oppWideDef: Player[] = []; // LB, RB, LWB, RWB
  const oppWideAtt: Player[] = []; // LW, RW, LM, RM
  const oppCbs: Player[] = []; // CB
  const oppCreators: Player[] = []; // CAM, CM, CDM
  const oppMid: Player[] = []; // CDM, CM, CAM
  const oppStrikers: Player[] = []; // ST
  const oppDefAndMid: Player[] = []; // CB, LB, RB, LWB, RWB, CDM, CM

  oppInput.starters.forEach((p, idx) => {
    if (!p || !oppFormCfg.slots[idx]) return;
    const sub = oppFormCfg.slots[idx].subPosition;
    if (sub === 'GK') return;
    if (sub === 'CB') {
      oppCbs.push(p);
      oppDefAndMid.push(p);
    } else if (sub === 'LB' || sub === 'RB' || sub === 'LWB' || sub === 'RWB') {
      oppWideDef.push(p);
      oppDefAndMid.push(p);
    } else if (sub === 'CDM' || sub === 'CM') {
      oppMid.push(p);
      oppCreators.push(p);
      oppFrontMid.push(p);
      oppDefAndMid.push(p);
    } else if (sub === 'CAM') {
      oppMid.push(p);
      oppCreators.push(p);
      oppFrontMid.push(p);
      oppFrontPress.push(p);
    } else if (sub === 'LW' || sub === 'RW' || sub === 'LM' || sub === 'RM') {
      oppWideAtt.push(p);
      oppFrontPress.push(p);
    } else if (sub === 'ST') {
      oppStrikers.push(p);
      oppFrontMid.push(p);
      oppFrontPress.push(p);
    }
  });

  const oppAllOutfield = oppInput.starters.filter(
    (p): p is Player => Boolean(p && p.position !== 'GK'),
  );
  const safePool = (pool: Player[]) => (pool.length > 0 ? pool : oppAllOutfield);

  const oppFrontMidPressScore = avgOf(
    safePool(oppFrontMid),
    (p) => {
      const a = getPlayerAttributes(p);
      return a.pac * 0.24 + a.phy * 0.2 + a.def * 0.34 + readRoleAttr(p, 'stamina') * 0.22;
    },
    77,
  );
  const oppFrontPressScore = avgOf(
    safePool(oppFrontPress),
    (p) => {
      const a = getPlayerAttributes(p);
      return a.pac * 0.3 + a.phy * 0.22 + a.def * 0.26 + readRoleAttr(p, 'stamina') * 0.22;
    },
    76,
  );
  const oppWideDefScore = avgOf(
    safePool(oppWideDef.length > 0 ? oppWideDef : oppCbs),
    (p) => {
      const a = getPlayerAttributes(p);
      return a.def * 0.58 + a.pac * 0.28 + a.phy * 0.14;
    },
    78,
  );
  const oppWideAttCounterScore = avgOf(
    safePool(oppWideAtt.length > 0 ? oppWideAtt : oppStrikers),
    (p) => {
      const a = getPlayerAttributes(p);
      return a.pac * 0.52 + a.dri * 0.48;
    },
    79,
  );
  const oppCbAerialScore = avgOf(
    safePool(oppCbs),
    (p) => {
      const a = getPlayerAttributes(p);
      return a.aer * 0.58 + a.phy * 0.42;
    },
    80,
  );
  const oppCbPaceDefScore = avgOf(
    safePool(oppCbs),
    (p) => {
      const a = getPlayerAttributes(p);
      return a.pac * 0.54 + a.def * 0.46;
    },
    79,
  );
  const oppTopCreatorScore = maxOf(
    safePool(oppCreators),
    (p) => {
      const a = getPlayerAttributes(p);
      return a.dri * 0.5 + a.pas * 0.5;
    },
    80,
  );
  const oppMidDefScore = avgOf(
    safePool(oppMid),
    (p) => {
      const a = getPlayerAttributes(p);
      return a.def * 0.55 + a.phy * 0.3 + a.pac * 0.15;
    },
    77,
  );
  const oppStrikerThreat = avgOf(
    safePool(oppStrikers.length > 0 ? oppStrikers : oppWideAtt),
    (p) => {
      const a = getPlayerAttributes(p);
      return a.pac * 0.25 + a.phy * 0.25 + a.aer * 0.25 + a.sho * 0.25;
    },
    80,
  );
  const oppDefMidDefAvg = avgOf(
    safePool(oppDefAndMid),
    (p) => getPlayerAttributes(p).def,
    78,
  );
  // v12.41.0: keeper duels — runner pace behind the line / finishing quality in the box
  const oppRunnerPaceScore = avgOf(
    safePool(oppStrikers.length > 0 ? oppStrikers : oppWideAtt),
    (p) => {
      const a = getPlayerAttributes(p);
      return a.pac * 0.62 + a.dri * 0.38;
    },
    79,
  );
  const oppFinisherScore = maxOf(
    safePool([...oppStrikers, ...oppWideAtt]),
    (p) => {
      const a = getPlayerAttributes(p);
      return a.sho * 0.62 + a.dri * 0.2 + a.pac * 0.1 + a.phy * 0.08;
    },
    80,
  );

  // v12.84.0 the opposing ace (the most dangerous man on the ball: finishing, dribbling, pace, the
  // final pass) - the one the breakwater core axis is there to shut down
  let oppAce: Player | null = null;
  let oppAceThreatScore = 80;
  for (const p of oppAllOutfield) {
    const a = getPlayerAttributes(p);
    const threat = a.sho * 0.4 + a.dri * 0.3 + a.pac * 0.15 + a.pas * 0.15;
    if (!oppAce || threat > oppAceThreatScore) {
      oppAce = p;
      oppAceThreatScore = threat;
    }
  }

  const playerMatchups: PlayerRoleMatchupItem[] = [];
  const shareModifiers: Record<string, PlayerShareModifier> = {};
  const roleEdgeByPlayerId: Record<string, { edge: number; suitability: number }> = {};
  const staminaMultByPlayerId = buildRoleStaminaMultMap(playerTactics);

  let xgBonusDelta = 0;
  let oppXgPenaltyDelta = 0;

  // v12.41.0: opposing assigned roles (only players actually on the pitch) for the counter matrix
  const oppActiveRoles: { roleId: PlayerRoleId; playerName: string }[] = [];
  for (const r of oppInput.playerTactics?.individualRoles ?? []) {
    const oppPlayer = oppInput.starters.find((p) => p?.id === r.playerId);
    if (oppPlayer) oppActiveRoles.push({ roleId: r.roleId, playerName: oppPlayer.name });
  }

  // ── Evaluate each Individual Role (max 3) ──
  for (const assign of playerTactics.individualRoles) {
    const slotIdx = myInput.starters.findIndex((p) => p?.id === assign.playerId);
    if (slotIdx < 0) continue;
    const player = myInput.starters[slotIdx];
    if (!player) continue;

    let counterSum = 0;
    let counterBest: { roleId: PlayerRoleId; playerName: string; delta: number } | null = null;
    for (const opp of oppActiveRoles) {
      const d = getRoleCounterDelta(assign.roleId, opp.roleId);
      if (d === 0) continue;
      counterSum += d;
      if (!counterBest || Math.abs(d) > Math.abs(counterBest.delta)) {
        counterBest = { roleId: opp.roleId, playerName: opp.playerName, delta: d };
      }
    }
    counterSum = clamp(counterSum, -ROLE_COUNTER_TOTAL_CAP, ROLE_COUNTER_TOTAL_CAP);
    // Expressed in raw-delta units (edge = rawDelta / 14)
    const roleCounterRaw = counterSum * 14;
    const itemCountBefore = playerMatchups.length;

    const sub = myFormCfg.slots[slotIdx]?.subPosition ?? getPrimaryPosition(player);
    const attrs = getPlayerAttributes(player);
    const sta = readRoleAttr(player, 'stamina');
    const suit = evaluatePlayerRoleSuitability(
      player,
      sub,
      assign.roleId,
      myInput.managerTraitId,
    );
    const suitBias = clamp((suit.score - 72) / 20, -1.35, 1.0);
    const share = getOrCreateShare(shareModifiers, player.id);
    const roleDef = PLAYER_ROLE_DEFINITIONS[assign.roleId];

    let rawDelta = 0;
    let comment = '';

    switch (assign.roleId) {
      case 'regista': {
        const mySkill = attrs.dri * 0.52 + attrs.pas * 0.48;
        const oppThreat = oppProfile.pressIntensity * 0.48 + oppFrontMidPressScore * 0.52;
        rawDelta = mySkill - oppThreat + suitBias * 5.0 + roleCounterRaw;
        const edge = clamp(rawDelta / 14, -1, 1);
        const verdict = verdictFromEdge(edge, suit.score);
        if (edge >= 0) {
          addZoneModifiers(zoneModifiers, {
            midfieldControl: edge * 3.8,
            pressResistance: edge * 4.2,
          });
          addRouteModifiers(routeModifiers, { centralMult: edge * 0.14 });
          xgBonusDelta += edge * 0.045;
          share.assistMult *= 1 + edge * 0.34;
          share.routeAssistBonus.through_ball = (share.routeAssistBonus.through_ball ?? 1) * (1 + edge * 0.25);
          share.routeAssistBonus.u_buildup_switch = (share.routeAssistBonus.u_buildup_switch ?? 1) * (1 + edge * 0.32);
          share.ratingMod += edge * 0.24;
          comment = `상대 압박(${oppProfile.pressIntensity}) 대비 탈압박·전개 우세 — 후방 킬패스·반대전환 주도`;
        } else {
          const risk = Math.abs(edge);
          addZoneModifiers(zoneModifiers, {
            pressResistance: -risk * 5.2,
            midfieldControl: -risk * 2.8,
          });
          addRouteModifiers(routeModifiers, { oppPressStealDelta: risk * 0.22 });
          oppXgPenaltyDelta -= risk * 0.075; // Turnover danger raises opponent chance quality
          share.assistMult *= clamp(1 - risk * 0.22, 0.72, 1.0);
          share.ratingMod -= risk * 0.32;
          comment = `상대 강한 압박(${oppProfile.pressIntensity})·경합에 밀려 빌드업 턴오버 실점 리스크`;
        }
        roleEdgeByPlayerId[player.id] = { edge: round2(edge), suitability: suit.score / 100 };
        playerMatchups.push({
          playerId: player.id,
          playerName: player.name,
          kind: 'role',
          roleId: assign.roleId,
          label: roleDef.name,
          verdict,
          edge: round2(edge),
          rawDelta: round1(rawDelta),
          suitability: suit,
          comment,
        });
        break;
      }

      case 'ball_winner_anchor': {
        const mySkill = attrs.def * 0.55 + attrs.phy * 0.45;
        rawDelta = mySkill - oppTopCreatorScore + suitBias * 4.5 + roleCounterRaw;
        const edge = clamp(rawDelta / 14, -1, 1);
        const verdict = verdictFromEdge(edge, suit.score);
        addZoneModifiers(zoneModifiers, {
          boxCompactness: edge * 3.6,
          midfieldControl: edge * 2.4,
        });
        oppXgPenaltyDelta += edge * 0.055;
        share.goalMult *= 0.86;
        share.ratingMod += edge * 0.22;
        comment =
          edge >= 0.15
            ? `상대 핵심 플레이메이커(기량 ${Math.round(oppTopCreatorScore)}) 중앙 전개 차단 우세`
            : edge <= -0.2
              ? `상대 2선 기술·속도(기량 ${Math.round(oppTopCreatorScore)})에 압도되어 중앙 저지력 열세`
              : '중원 수비 경합 백중세 — 포백 앞 기본 보호 유지';
        roleEdgeByPlayerId[player.id] = { edge: round2(edge), suitability: suit.score / 100 };
        playerMatchups.push({
          playerId: player.id,
          playerName: player.name,
          kind: 'role',
          roleId: assign.roleId,
          label: roleDef.name,
          verdict,
          edge: round2(edge),
          rawDelta: round1(rawDelta),
          suitability: suit,
          comment,
        });
        break;
      }

      case 'mezzala': {
        const mySkill = attrs.dri * 0.40 + attrs.pas * 0.35 + attrs.pac * 0.15 + attrs.phy * 0.1;
        rawDelta = mySkill - oppMidDefScore + suitBias * 4.5 + roleCounterRaw;
        const edge = clamp(rawDelta / 14, -1, 1);
        const verdict = verdictFromEdge(edge, suit.score);
        addZoneModifiers(zoneModifiers, {
          midfieldControl: edge * 2.8,
          boxPresence: edge * 2.6,
        });
        xgBonusDelta += edge * 0.04;
        share.goalMult *= 1 + clamp(edge, -0.5, 1) * 0.20;
        share.assistMult *= 1 + clamp(edge, -0.5, 1) * 0.22;
        share.ratingMod += edge * 0.22;
        comment =
          edge >= 0.15
            ? '상대 중원 수비 간격을 하프스페이스 침투로 균열 — 2선 슈팅·연계 우세'
            : edge <= -0.2
              ? '상대 중원 피지컬 압박에 침투 공간 봉쇄 — 전환 수비 부담 가중'
              : '하프스페이스 침투와 수비 복귀 간 균형 대치';
        roleEdgeByPlayerId[player.id] = { edge: round2(edge), suitability: suit.score / 100 };
        playerMatchups.push({
          playerId: player.id,
          playerName: player.name,
          kind: 'role',
          roleId: assign.roleId,
          label: roleDef.name,
          verdict,
          edge: round2(edge),
          rawDelta: round1(rawDelta),
          suitability: suit,
          comment,
        });
        break;
      }

      case 'free_roam_10': {
        const mySkill = attrs.pas * 0.52 + attrs.dri * 0.48;
        const oppBlock = oppProfile.boxCompactness * 0.45 + oppMidDefScore * 0.55;
        rawDelta = mySkill - oppBlock + suitBias * 5.0 + roleCounterRaw;
        const edge = clamp(rawDelta / 14, -1, 1);
        const verdict = verdictFromEdge(edge, suit.score);
        addZoneModifiers(zoneModifiers, {
          midfieldControl: edge * 3.4,
          boxPresence: edge * 2.8,
        });
        addRouteModifiers(routeModifiers, { centralMult: edge * 0.14 });
        xgBonusDelta += edge * 0.05;
        share.assistMult *= 1 + clamp(edge, -0.5, 1) * 0.34;
        share.goalMult *= 1 + clamp(edge, -0.5, 1) * 0.14;
        share.ratingMod += edge * 0.25;
        comment =
          edge >= 0.15
            ? '상대 라인 사이 포켓 장악 — 자유로운 킬패스·슈팅 기회 창출 우세'
            : edge <= -0.2
              ? '상대 밀집 수비와 중원 압박에 포켓 고립 — 수비 가담 부족 리스크'
              : '라인 사이 공간 확보를 두고 중원 공방 전개';
        roleEdgeByPlayerId[player.id] = { edge: round2(edge), suitability: suit.score / 100 };
        playerMatchups.push({
          playerId: player.id,
          playerName: player.name,
          kind: 'role',
          roleId: assign.roleId,
          label: roleDef.name,
          verdict,
          edge: round2(edge),
          rawDelta: round1(rawDelta),
          suitability: suit,
          comment,
        });
        break;
      }

      case 'overlapping_wb': {
        const myAtk = attrs.cro * 0.45 + attrs.pac * 0.35 + attrs.dri * 0.20;
        const oppFlankBlock = oppProfile.flankDefense * 0.42 + oppWideDefScore * 0.58;
        const atkDelta = myAtk - oppFlankBlock + suitBias * 4.5;

        const myRecDef = attrs.def * 0.52 + sta * 0.48;
        const counterRiskRaw = Math.max(0, oppWideAttCounterScore - myRecDef) * (1 - coverMit);
        rawDelta = atkDelta - counterRiskRaw * 0.55 + roleCounterRaw;
        const edge = clamp(rawDelta / 14, -1, 1);
        const verdict = verdictFromEdge(edge, suit.score);

        addZoneModifiers(zoneModifiers, {
          flankAttack: clamp(atkDelta / 14, -1, 1) * 4.2,
          flankDefense: -(counterRiskRaw * 0.35),
          highLineExposure: counterRiskRaw * 0.40,
        });
        addRouteModifiers(routeModifiers, {
          flankMult: clamp(atkDelta / 14, -0.6, 1) * 0.16,
        });
        xgBonusDelta += clamp(atkDelta / 14, -0.8, 1) * 0.045;
        oppXgPenaltyDelta -= (counterRiskRaw / 14) * 0.055;
        share.assistMult *= 1 + clamp(atkDelta / 14, -0.4, 1) * 0.38;
        share.routeAssistBonus.early_cross = (share.routeAssistBonus.early_cross ?? 1) * (1 + Math.max(0, edge) * 0.42);
        share.routeAssistBonus.cutback = (share.routeAssistBonus.cutback ?? 1) * (1 + Math.max(0, edge) * 0.28);
        share.ratingMod += edge * 0.22;
        comment =
          counterRiskRaw >= 5 && coverMit === 0
            ? `상대 측면 공격수(스피드·돌파 ${Math.round(oppWideAttCounterScore)}) 뒷공간 역습 취약 — 커버 앵커 부재 위험`
            : edge >= 0.18
              ? `상대 측면 수비(${Math.round(oppWideDefScore)}) 돌파 우세 — 깊은 오버래핑 크로스 폭발`
              : edge <= -0.2
                ? '크로스·기동력 열세로 오버래핑 효율 저하 및 측면 수비 부담'
                : '측면 오버래핑과 역습 복귀 균형 경합';
        roleEdgeByPlayerId[player.id] = { edge: round2(edge), suitability: suit.score / 100 };
        playerMatchups.push({
          playerId: player.id,
          playerName: player.name,
          kind: 'role',
          roleId: assign.roleId,
          label: roleDef.name,
          verdict,
          edge: round2(edge),
          rawDelta: round1(rawDelta),
          suitability: suit,
          comment,
        });
        break;
      }

      case 'inverted_fb': {
        const mySkill = attrs.pas * 0.50 + attrs.dri * 0.25 + attrs.def * 0.25;
        rawDelta = mySkill - oppMidDefScore + suitBias * 4.5 + roleCounterRaw;
        const edge = clamp(rawDelta / 14, -1, 1);
        const verdict = verdictFromEdge(edge, suit.score);
        addZoneModifiers(zoneModifiers, {
          midfieldControl: edge * 3.2,
          pressResistance: edge * 2.6,
        });
        addRouteModifiers(routeModifiers, { centralMult: edge * 0.09, flankMult: -0.05 });
        share.assistMult *= 1 + clamp(edge, -0.3, 1) * 0.16;
        share.ratingMod += edge * 0.20;
        comment =
          edge >= 0.15
            ? '중앙 하프스페이스 가담으로 중원 수적 우위 및 전환 수비 안정 확보'
            : edge <= -0.2
              ? '중앙 패스·탈압박 열세로 인버티드 빌드업 정체 위험'
              : '측면 폭을 줄이는 대신 중앙 빌드업 안정성 유지';
        roleEdgeByPlayerId[player.id] = { edge: round2(edge), suitability: suit.score / 100 };
        playerMatchups.push({
          playerId: player.id,
          playerName: player.name,
          kind: 'role',
          roleId: assign.roleId,
          label: roleDef.name,
          verdict,
          edge: round2(edge),
          rawDelta: round1(rawDelta),
          suitability: suit,
          comment,
        });
        break;
      }

      case 'ball_playing_cb': {
        const mySkill = attrs.pas * 0.55 + attrs.dri * 0.25 + attrs.def * 0.20;
        const oppThreat = oppProfile.pressIntensity * 0.50 + oppFrontPressScore * 0.50;
        rawDelta = mySkill - oppThreat + suitBias * 4.5 + roleCounterRaw;
        const edge = clamp(rawDelta / 14, -1, 1);
        const verdict = verdictFromEdge(edge, suit.score);
        if (edge >= 0) {
          addZoneModifiers(zoneModifiers, {
            pressResistance: edge * 3.8,
            midfieldControl: edge * 1.8,
          });
          share.assistMult *= 1 + edge * 0.20;
          share.ratingMod += edge * 0.20;
          comment = '상대 전방 압박을 후방 전진 패스로 뚫어내며 빌드업 기점 역할 수행';
        } else {
          const risk = Math.abs(edge);
          addZoneModifiers(zoneModifiers, {
            pressResistance: -risk * 4.2,
            boxCompactness: -risk * 2.2,
          });
          addRouteModifiers(routeModifiers, { oppPressStealDelta: risk * 0.18 });
          oppXgPenaltyDelta -= risk * 0.065;
          share.ratingMod -= risk * 0.30;
          comment = '상대 전방 압박에 후방 패스 실수·치명적 볼 탈취 리스크';
        }
        roleEdgeByPlayerId[player.id] = { edge: round2(edge), suitability: suit.score / 100 };
        playerMatchups.push({
          playerId: player.id,
          playerName: player.name,
          kind: 'role',
          roleId: assign.roleId,
          label: roleDef.name,
          verdict,
          edge: round2(edge),
          rawDelta: round1(rawDelta),
          suitability: suit,
          comment,
        });
        break;
      }

      case 'covering_stopper': {
        const mySkill = attrs.def * 0.45 + attrs.aer * 0.30 + attrs.pac * 0.15 + attrs.phy * 0.1;
        const oppThreat = oppProfile.transitionThreat * 0.45 + oppStrikerThreat * 0.55;
        rawDelta = mySkill - oppThreat + suitBias * 4.5 + roleCounterRaw;
        const edge = clamp(rawDelta / 14, -1, 1);
        const verdict = verdictFromEdge(edge, suit.score);
        addZoneModifiers(zoneModifiers, {
          boxCompactness: edge * 3.4,
          highLineExposure: -edge * 4.0,
        });
        oppXgPenaltyDelta += edge * 0.055;
        share.ratingMod += edge * 0.22;
        comment =
          edge >= 0.15
            ? '상대 역습·침투 공격수를 안정적으로 커버하며 박스 뒷공간 봉쇄'
            : edge <= -0.2
              ? '상대 빠른 전환 공격에 수비 커버 지연 리스크'
              : '수비 라인 최종 커버 및 공중볼 경합 수행';
        roleEdgeByPlayerId[player.id] = { edge: round2(edge), suitability: suit.score / 100 };
        playerMatchups.push({
          playerId: player.id,
          playerName: player.name,
          kind: 'role',
          roleId: assign.roleId,
          label: roleDef.name,
          verdict,
          edge: round2(edge),
          rawDelta: round1(rawDelta),
          suitability: suit,
          comment,
        });
        break;
      }

      case 'touchline_winger': {
        const mySkill = attrs.dri * 0.40 + attrs.cro * 0.35 + attrs.pac * 0.25;
        rawDelta = mySkill - oppWideDefScore + suitBias * 4.5 + roleCounterRaw;
        const edge = clamp(rawDelta / 14, -1, 1);
        const verdict = verdictFromEdge(edge, suit.score);
        addZoneModifiers(zoneModifiers, { flankAttack: edge * 4.0 });
        addRouteModifiers(routeModifiers, { flankMult: edge * 0.16 });
        xgBonusDelta += edge * 0.04;
        share.assistMult *= 1 + clamp(edge, -0.4, 1) * 0.36;
        share.routeAssistBonus.early_cross = (share.routeAssistBonus.early_cross ?? 1) * (1 + Math.max(0, edge) * 0.38);
        share.routeAssistBonus.cutback = (share.routeAssistBonus.cutback ?? 1) * (1 + Math.max(0, edge) * 0.32);
        share.ratingMod += edge * 0.22;
        comment =
          edge >= 0.15
            ? `상대 풀백(${Math.round(oppWideDefScore)}) 상대 측면 1대1 돌파·크로스 공급 우세`
            : edge <= -0.2
              ? `상대 측면 수비(${Math.round(oppWideDefScore)})에 막혀 터치라인 고립`
              : '측면 터치라인 폭 확보 및 크로스 공급 대치';
        roleEdgeByPlayerId[player.id] = { edge: round2(edge), suitability: suit.score / 100 };
        playerMatchups.push({
          playerId: player.id,
          playerName: player.name,
          kind: 'role',
          roleId: assign.roleId,
          label: roleDef.name,
          verdict,
          edge: round2(edge),
          rawDelta: round1(rawDelta),
          suitability: suit,
          comment,
        });
        break;
      }

      case 'inside_forward': {
        const mySkill = attrs.sho * 0.45 + attrs.dri * 0.40 + attrs.pac * 0.15;
        const oppBlock = oppWideDefScore * 0.55 + oppProfile.boxCompactness * 0.45;
        rawDelta = mySkill - oppBlock + suitBias * 4.5 + roleCounterRaw;
        const edge = clamp(rawDelta / 14, -1, 1);
        const verdict = verdictFromEdge(edge, suit.score);
        addZoneModifiers(zoneModifiers, { boxPresence: edge * 3.6 });
        xgBonusDelta += edge * 0.05;
        share.goalMult *= 1 + clamp(edge, -0.4, 1) * 0.30;
        share.routeGoalBonus.cut_inside_curler = (share.routeGoalBonus.cut_inside_curler ?? 1) * (1 + Math.max(0, edge) * 0.40);
        share.routeGoalBonus.cutback = (share.routeGoalBonus.cutback ?? 1) * (1 + Math.max(0, edge) * 0.22);
        share.ratingMod += edge * 0.24;
        comment =
          edge >= 0.15
            ? '대각선 컷인 후 감아차기·박스 마무리 각도 확보 우세'
            : edge <= -0.2
              ? '상대 측면 수비와 밀집 블록에 컷인 슈팅 각도 봉쇄'
              : '하프스페이스 컷인 찬스 탐색 대치';
        roleEdgeByPlayerId[player.id] = { edge: round2(edge), suitability: suit.score / 100 };
        playerMatchups.push({
          playerId: player.id,
          playerName: player.name,
          kind: 'role',
          roleId: assign.roleId,
          label: roleDef.name,
          verdict,
          edge: round2(edge),
          rawDelta: round1(rawDelta),
          suitability: suit,
          comment,
        });
        break;
      }

      // v12.54.0 false nine: drops between the lines against the centre-backs and the screen
      case 'false_nine': {
        const mySkill = attrs.pas * 0.42 + attrs.dri * 0.38 + attrs.sho * 0.2;
        const oppScreen = oppCbPaceDefScore * 0.5 + oppMidDefScore * 0.5;
        rawDelta = mySkill - oppScreen + suitBias * 4.5 + roleCounterRaw;
        const edge = clamp(rawDelta / 14, -1, 1);
        const verdict = verdictFromEdge(edge, suit.score);
        addZoneModifiers(zoneModifiers, { midfieldControl: edge * 2.8, boxPresence: edge * 2.0 });
        addRouteModifiers(routeModifiers, { centralMult: edge * 0.1 });
        xgBonusDelta += edge * 0.045;
        share.assistMult *= 1 + clamp(edge, -0.5, 1) * 0.3;
        share.goalMult *= 1 + clamp(edge, -0.4, 1) * 0.12;
        share.routeAssistBonus.through_ball = (share.routeAssistBonus.through_ball ?? 1) * (1 + Math.max(0, edge) * 0.3);
        share.routeAssistBonus.tiki_taka_triangle = (share.routeAssistBonus.tiki_taka_triangle ?? 1) * (1 + Math.max(0, edge) * 0.26);
        share.ratingMod += edge * 0.24;
        comment =
          edge >= 0.15
            ? `라인 사이 하강으로 상대 센터백·수비형 미드(${Math.round(oppScreen)}) 사이 균열 — 침투 패스 연결 우세`
            : edge <= -0.2
              ? `상대 중앙 수비 차단(${Math.round(oppScreen)})에 하강 연계 봉쇄 — 전방 무게감 상실`
              : '하강 연계와 상대 센터백의 전진 수비 간 줄다리기';
        roleEdgeByPlayerId[player.id] = { edge: round2(edge), suitability: suit.score / 100 };
        playerMatchups.push({
          playerId: player.id,
          playerName: player.name,
          kind: 'role',
          roleId: assign.roleId,
          label: roleDef.name,
          verdict,
          edge: round2(edge),
          rawDelta: round1(rawDelta),
          suitability: suit,
          comment,
        });
        break;
      }

      // v12.54.0 box-to-box: legs and duels against the opposing midfield and its press
      case 'box_to_box': {
        const mySkill = sta * 0.3 + attrs.pas * 0.25 + attrs.def * 0.25 + attrs.phy * 0.2;
        const oppMidBattle = oppMidDefScore * 0.5 + oppFrontMidPressScore * 0.5;
        rawDelta = mySkill - oppMidBattle + suitBias * 4.5 + roleCounterRaw;
        const edge = clamp(rawDelta / 14, -1, 1);
        const verdict = verdictFromEdge(edge, suit.score);
        addZoneModifiers(zoneModifiers, {
          midfieldControl: edge * 2.6,
          boxPresence: edge * 1.8,
          pressIntensity: edge * 1.6,
        });
        xgBonusDelta += edge * 0.035;
        oppXgPenaltyDelta += edge * 0.03;
        share.goalMult *= 1 + clamp(edge, -0.4, 1) * 0.16;
        share.assistMult *= 1 + clamp(edge, -0.4, 1) * 0.14;
        share.routeGoalBonus.cutback = (share.routeGoalBonus.cutback ?? 1) * (1 + Math.max(0, edge) * 0.2);
        share.routeGoalBonus.rebound_poach = (share.routeGoalBonus.rebound_poach ?? 1) * (1 + Math.max(0, edge) * 0.18);
        share.ratingMod += edge * 0.22;
        comment =
          edge >= 0.15
            ? `활동량·경합(${Math.round(mySkill)})으로 상대 중원(${Math.round(oppMidBattle)}) 제압 — 늦은 박스 쇄도 빈번`
            : edge <= -0.2
              ? `상대 중원 압박(${Math.round(oppMidBattle)})에 밀려 왕복 동선 단절 — 체력 소모만 가중`
              : '양 박스 왕복과 상대 중원 압박 간 백중세';
        roleEdgeByPlayerId[player.id] = { edge: round2(edge), suitability: suit.score / 100 };
        playerMatchups.push({
          playerId: player.id,
          playerName: player.name,
          kind: 'role',
          roleId: assign.roleId,
          label: roleDef.name,
          verdict,
          edge: round2(edge),
          rawDelta: round1(rawDelta),
          suitability: suit,
          comment,
        });
        break;
      }

      // v12.54.0 shadow striker: late runs from the second line against the midfield screen and box block
      case 'shadow_striker': {
        const mySkill = attrs.sho * 0.45 + attrs.pac * 0.3 + attrs.dri * 0.25;
        const oppTrack = oppMidDefScore * 0.55 + oppProfile.boxCompactness * 0.45;
        rawDelta = mySkill - oppTrack + suitBias * 4.5 + roleCounterRaw;
        const edge = clamp(rawDelta / 14, -1, 1);
        const verdict = verdictFromEdge(edge, suit.score);
        addZoneModifiers(zoneModifiers, { boxPresence: edge * 3.4 });
        xgBonusDelta += edge * 0.05;
        share.goalMult *= 1 + clamp(edge, -0.4, 1) * 0.3;
        share.routeGoalBonus.cutback = (share.routeGoalBonus.cutback ?? 1) * (1 + Math.max(0, edge) * 0.3);
        share.routeGoalBonus.rebound_poach = (share.routeGoalBonus.rebound_poach ?? 1) * (1 + Math.max(0, edge) * 0.3);
        share.ratingMod += edge * 0.24;
        comment =
          edge >= 0.15
            ? '상대 미드필더가 놓친 2선 늦은 침투 — 컷백·세컨볼 마무리 우세'
            : edge <= -0.2
              ? '상대 중원 추적·박스 밀집에 늦은 침투 동선 봉쇄'
              : '2선 침투 타이밍과 상대 중원 추적 간 대치';
        roleEdgeByPlayerId[player.id] = { edge: round2(edge), suitability: suit.score / 100 };
        playerMatchups.push({
          playerId: player.id,
          playerName: player.name,
          kind: 'role',
          roleId: assign.roleId,
          label: roleDef.name,
          verdict,
          edge: round2(edge),
          rawDelta: round1(rawDelta),
          suitability: suit,
          comment,
        });
        break;
      }

      // v12.54.0 tuck-in full-back: a third centre-back against the opposing wide runners
      case 'tuck_in_fb': {
        const mySkill = attrs.def * 0.5 + attrs.pac * 0.3 + attrs.phy * 0.2;
        rawDelta = mySkill - oppWideAttCounterScore + suitBias * 4.5 + roleCounterRaw;
        const edge = clamp(rawDelta / 14, -1, 1);
        const verdict = verdictFromEdge(edge, suit.score);
        addZoneModifiers(zoneModifiers, {
          flankDefense: edge * 3.2,
          boxCompactness: edge * 2.0,
          highLineExposure: -edge * 2.0,
        });
        oppXgPenaltyDelta += edge * 0.05;
        share.assistMult *= 0.9;
        share.ratingMod += edge * 0.2;
        comment =
          edge >= 0.15
            ? `3백 전환으로 상대 측면 속도(${Math.round(oppWideAttCounterScore)}) 역습 차단 우세`
            : edge <= -0.2
              ? `상대 측면 속도·드리블(${Math.round(oppWideAttCounterScore)})에 좁혀 선 바깥 공간 노출`
              : '3백 커버와 상대 측면 공격 간 균형 대치';
        roleEdgeByPlayerId[player.id] = { edge: round2(edge), suitability: suit.score / 100 };
        playerMatchups.push({
          playerId: player.id,
          playerName: player.name,
          kind: 'role',
          roleId: assign.roleId,
          label: roleDef.name,
          verdict,
          edge: round2(edge),
          rawDelta: round1(rawDelta),
          suitability: suit,
          comment,
        });
        break;
      }

      case 'target_man': {
        const mySkill = attrs.aer * 0.48 + attrs.phy * 0.34 + attrs.sho * 0.18;
        rawDelta = mySkill - oppCbAerialScore + suitBias * 4.5 + roleCounterRaw;
        const edge = clamp(rawDelta / 14, -1, 1);
        const verdict = verdictFromEdge(edge, suit.score);
        addZoneModifiers(zoneModifiers, { boxPresence: edge * 4.2 });
        addRouteModifiers(routeModifiers, { aerialMult: edge * 0.18 });
        xgBonusDelta += edge * 0.048;
        share.goalMult *= 1 + clamp(edge, -0.4, 1) * 0.26;
        share.assistMult *= 1 + clamp(edge, -0.3, 1) * 0.20;
        share.routeGoalBonus.early_cross = (share.routeGoalBonus.early_cross ?? 1) * (1 + Math.max(0, edge) * 0.42);
        share.routeGoalBonus.corner_header = (share.routeGoalBonus.corner_header ?? 1) * (1 + Math.max(0, edge) * 0.38);
        share.ratingMod += edge * 0.24;
        comment =
          edge >= 0.15
            ? `상대 CB 공중볼·피지컬(${Math.round(oppCbAerialScore)}) 제압 — 헤더 마무리·등지고 연계 우세`
            : edge <= -0.2
              ? `상대 장신·피지컬 CB(${Math.round(oppCbAerialScore)})에 공중 경합 열세로 전방 고립`
              : `상대 센터백(${Math.round(oppCbAerialScore)})과 치열한 문전 공중볼 경합`;
        roleEdgeByPlayerId[player.id] = { edge: round2(edge), suitability: suit.score / 100 };
        playerMatchups.push({
          playerId: player.id,
          playerName: player.name,
          kind: 'role',
          roleId: assign.roleId,
          label: roleDef.name,
          verdict,
          edge: round2(edge),
          rawDelta: round1(rawDelta),
          suitability: suit,
          comment,
        });
        break;
      }

      case 'line_breaker_st': {
        const mySkill = attrs.pac * 0.45 + attrs.sho * 0.35 + attrs.dri * 0.20;
        // High defensive line unlocks huge space behind; deep low block starves space!
        const lineSpaceBonus = (oppProfile.highLineExposure - 58) * 0.34;
        rawDelta = mySkill + lineSpaceBonus - oppCbPaceDefScore + suitBias * 4.5 + roleCounterRaw;
        const edge = clamp(rawDelta / 14, -1, 1);
        const verdict = verdictFromEdge(edge, suit.score);
        addZoneModifiers(zoneModifiers, { transitionThreat: edge * 4.2 });
        addRouteModifiers(routeModifiers, { counterMult: edge * 0.18 });
        xgBonusDelta += edge * 0.05;
        share.goalMult *= 1 + clamp(edge, -0.4, 1) * 0.30;
        share.routeGoalBonus.through_ball = (share.routeGoalBonus.through_ball ?? 1) * (1 + Math.max(0, edge) * 0.42);
        share.routeGoalBonus.low_block_counter = (share.routeGoalBonus.low_block_counter ?? 1) * (1 + Math.max(0, edge) * 0.36);
        share.ratingMod += edge * 0.24;
        comment =
          edge >= 0.15
            ? `상대 높은 라인(${oppProfile.highLineExposure}) 배후 침투 완벽 적중 — 1대1 스루패스 기회 폭증`
            : edge <= -0.2
              ? `상대 낮은 수비 블록(${oppProfile.highLineExposure})·빠른 CB에 뒷공간 침투 봉쇄`
              : '수비 최종 라인 오프사이드 트랩과 뒷공간 침투 대치';
        roleEdgeByPlayerId[player.id] = { edge: round2(edge), suitability: suit.score / 100 };
        playerMatchups.push({
          playerId: player.id,
          playerName: player.name,
          kind: 'role',
          roleId: assign.roleId,
          label: roleDef.name,
          verdict,
          edge: round2(edge),
          rawDelta: round1(rawDelta),
          suitability: suit,
          comment,
        });
        break;
      }

      case 'sweeper_keeper': {
        const mySkill =
          readRoleAttr(player, 'gk_kic') * 0.36 +
          readRoleAttr(player, 'gk_pos') * 0.36 +
          readRoleAttr(player, 'iq') * 0.28;
        const oppThreat = oppRunnerPaceScore * 0.6 + oppProfile.transitionThreat * 0.4;
        rawDelta = mySkill - oppThreat + suitBias * 4.5 + roleCounterRaw;
        const edge = clamp(rawDelta / 14, -1, 1);
        const verdict = verdictFromEdge(edge, suit.score);
        addZoneModifiers(zoneModifiers, {
          highLineExposure: -edge * 3.4,
          pressResistance: Math.max(0, edge) * 2.0,
        });
        oppXgPenaltyDelta += edge * 0.045;
        share.ratingMod += edge * 0.2;
        comment =
          edge >= 0.15
            ? `상대 배후 침투(속도 ${Math.round(oppRunnerPaceScore)})를 박스 밖에서 먼저 쓸어내며 하이라인 보호`
            : edge <= -0.2
              ? `상대 빠른 침투(속도 ${Math.round(oppRunnerPaceScore)})에 전진 타이밍이 늦어 빈 골문 노출 위험`
              : '뒷공간 볼 처리와 골문 복귀 사이 균형 대치';
        roleEdgeByPlayerId[player.id] = { edge: round2(edge), suitability: suit.score / 100 };
        playerMatchups.push({
          playerId: player.id,
          playerName: player.name,
          kind: 'role',
          roleId: assign.roleId,
          label: roleDef.name,
          verdict,
          edge: round2(edge),
          rawDelta: round1(rawDelta),
          suitability: suit,
          comment,
        });
        break;
      }

      case 'line_shot_stopper': {
        const mySkill =
          readRoleAttr(player, 'gk_ref') * 0.4 +
          readRoleAttr(player, 'gk_div') * 0.34 +
          readRoleAttr(player, 'gk_han') * 0.26;
        rawDelta = mySkill - oppFinisherScore + suitBias * 4.5 + roleCounterRaw;
        const edge = clamp(rawDelta / 14, -1, 1);
        const verdict = verdictFromEdge(edge, suit.score);
        addZoneModifiers(zoneModifiers, { boxCompactness: edge * 2.8 });
        oppXgPenaltyDelta += edge * 0.06;
        share.ratingMod += edge * 0.22;
        comment =
          edge >= 0.15
            ? `상대 해결사(결정력 ${Math.round(oppFinisherScore)}) 슈팅을 골라인 반사 선방으로 압도`
            : edge <= -0.2
              ? `상대 해결사(결정력 ${Math.round(oppFinisherScore)})의 마무리 질이 선방 범위를 넘어섬`
              : '박스 안 슈팅과 골라인 선방의 정면 승부';
        roleEdgeByPlayerId[player.id] = { edge: round2(edge), suitability: suit.score / 100 };
        playerMatchups.push({
          playerId: player.id,
          playerName: player.name,
          kind: 'role',
          roleId: assign.roleId,
          label: roleDef.name,
          verdict,
          edge: round2(edge),
          rawDelta: round1(rawDelta),
          suitability: suit,
          comment,
        });
        break;
      }
    }

    const pushedItem =
      playerMatchups.length > itemCountBefore ? playerMatchups[playerMatchups.length - 1] : null;
    if (pushedItem && counterBest && Math.abs(counterBest.delta) >= 0.06) {
      pushedItem.counterRoleId = counterBest.roleId;
      pushedItem.counterOppPlayerName = counterBest.playerName;
      pushedItem.counterDelta = round2(counterSum);
    }
  }

  // ── v12.84.0 Evaluate the Defensive Core Axis (line commander / breakwater, max 1) ──
  if (playerTactics.focalPoint && isDefensiveFocalMode(playerTactics.focalPoint.mode)) {
    const fp = playerTactics.focalPoint;
    const defMode = fp.mode;
    const slotIdx = myInput.starters.findIndex((p) => p?.id === fp.playerId);
    if (slotIdx >= 0 && myInput.starters[slotIdx]) {
      const player = myInput.starters[slotIdx]!;
      const sub = myFormCfg.slots[slotIdx]?.subPosition ?? getPrimaryPosition(player);
      const attrs = getPlayerAttributes(player);
      const suit = evaluateFocalPointSuitability(player, sub, defMode, myInput.managerTraitId);
      const suitBias = clamp((suit.score - 72) / 20, -1.35, 1.0);
      // An elite opposing manager (OVR 85+) steers play away from an obvious defensive leader
      const eliteMgrAttention = oppManagerOvr >= 85 ? (oppManagerOvr - 84) * 0.55 : 0;
      const keeper = player.position === 'GK' || sub === 'GK';
      const mySkill =
        defMode === 'line_marshal'
          ? keeper
            ? readRoleAttr(player, 'gk_pos') * 0.45 + attrs.iq * 0.35 + readRoleAttr(player, 'gk_kic') * 0.2
            : attrs.def * 0.45 + attrs.iq * 0.35 + attrs.pac * 0.2
          : attrs.def * 0.45 + attrs.phy * 0.35 + attrs.pac * 0.2;
      // the line commander faces their runners in behind; the breakwater faces their ace
      const oppThreat =
        defMode === 'line_marshal'
          ? oppRunnerPaceScore * 0.55 + oppProfile.transitionThreat * 0.45
          : oppAceThreatScore;
      const rawDelta = mySkill - (oppThreat + eliteMgrAttention) + suitBias * 4.8;
      const edge = clamp(rawDelta / 14, -1, 1);
      const verdict = verdictFromEdge(edge, suit.score);
      // the 4-match read cuts his positive effect the same way as an attacking core's
      const focalKeep = 1 - clamp(myInput.focalReadCutPct ?? 0, 0, 0.65);
      const focalEdge = edge > 0 ? edge * focalKeep : edge;
      const share = getOrCreateShare(shareModifiers, player.id);
      if (defMode === 'line_marshal') {
        addZoneModifiers(zoneModifiers, {
          highLineExposure: -focalEdge * 3.0,
          flankDefense: focalEdge * 1.2,
        });
      } else {
        addZoneModifiers(zoneModifiers, {
          boxCompactness: focalEdge * 3.0,
          midfieldControl: focalEdge * 1.0,
        });
      }
      oppXgPenaltyDelta += focalEdge * 0.045;
      share.ratingMod += edge * 0.22;

      const prevEdge = roleEdgeByPlayerId[player.id];
      roleEdgeByPlayerId[player.id] = {
        edge: round2(prevEdge ? (prevEdge.edge + edge) * 0.5 : edge),
        suitability: prevEdge
          ? round2((prevEdge.suitability + suit.score / 100) * 0.5)
          : round2(suit.score / 100),
      };

      const modeLabel = FOCAL_POINT_SPECS[defMode].label;
      const aceName = oppAce?.name ?? '상대 에이스';
      const comment =
        defMode === 'line_marshal'
          ? verdict === 'advantage'
            ? `라인 전진·간격 지휘가 상대 침투(속도 ${Math.round(oppRunnerPaceScore)})보다 한발 빠름 — 배후 공간 차단`
            : verdict === 'risk'
              ? eliteMgrAttention >= 2.2
                ? `상대 명장(OVR ${oppManagerOvr})이 지휘 라인 반대편 배후를 노림 — 라인 붕괴 위험`
                : `상대 빠른 침투(속도 ${Math.round(oppRunnerPaceScore)})에 라인 지휘가 늦어 뒷공간 노출 위험`
              : '라인 간격·오프사이드 전진과 상대 배후 침투의 균형 대치'
          : verdict === 'advantage'
            ? `${aceName} 집중 봉쇄 — 박스 진입 전 차단으로 상대 공격 축 무력화`
            : verdict === 'risk'
              ? eliteMgrAttention >= 2.2
                ? `상대 명장(OVR ${oppManagerOvr})이 ${josa(aceName, '을/를')} 방파제 반대편으로 이동시킴 — 봉쇄 효과 저하`
                : `${aceName}의 개인 기량이 봉쇄 범위를 넘어섬 — 박스 진입 허용 위험`
              : `${josa(aceName, '과/와')} 박스 앞 정면 승부`;

      playerMatchups.push({
        playerId: player.id,
        playerName: player.name,
        kind: 'focal',
        focalMode: defMode,
        label: modeLabel,
        verdict,
        edge: round2(edge),
        rawDelta: round1(rawDelta),
        suitability: suit,
        comment,
      });
    }
  }

  // ── Evaluate Offensive Focal Point (max 1) ──
  if (playerTactics.focalPoint && !isDefensiveFocalMode(playerTactics.focalPoint.mode)) {
    const fp = playerTactics.focalPoint;
    const slotIdx = myInput.starters.findIndex((p) => p?.id === fp.playerId);
    if (slotIdx >= 0 && myInput.starters[slotIdx]) {
      const player = myInput.starters[slotIdx]!;
      const sub = myFormCfg.slots[slotIdx]?.subPosition ?? getPrimaryPosition(player);
      const attrs = getPlayerAttributes(player);
      const suit = evaluateFocalPointSuitability(
        player,
        sub,
        fp.mode,
        myInput.managerTraitId,
      );
      const suitBias = clamp((suit.score - 72) / 20, -1.35, 1.0);
      // Elite opposing managers (OVR 85+) actively apply focused double-teaming onto an obvious focal point
      const eliteMgrAttention = oppManagerOvr >= 85 ? (oppManagerOvr - 84) * 0.55 : 0;

      const myFocalSkill =
        fp.mode === 'finish'
          ? attrs.sho * 0.55 + attrs.pac * 0.1 + attrs.phy * 0.15 + attrs.dri * 0.20
          : fp.mode === 'playmaking'
            ? attrs.pas * 0.55 + attrs.dri * 0.45
            : attrs.dri * 0.50 + attrs.pac * 0.30 + attrs.sho * 0.20;

      const rawDelta =
        myFocalSkill - (oppDefMidDefAvg + eliteMgrAttention) + suitBias * 4.8;
      const edge = clamp(rawDelta / 14, -1, 1);
      const verdict = verdictFromEdge(edge, suit.score);

      // v12.41.0: a manager who has read the same focal point for 4+ straight matches removes
      // 35~65% of its positive xG / build-up output (penalties are never softened).
      const focalKeep = 1 - clamp(myInput.focalReadCutPct ?? 0, 0, 0.65);
      const focalEdge = edge > 0 ? edge * focalKeep : edge;
      const share = getOrCreateShare(shareModifiers, player.id);
      if (fp.mode === 'finish') {
        share.goalMult *= 1 + (0.24 + clamp(focalEdge, -0.5, 1) * 0.14) * focalKeep;
        addZoneModifiers(zoneModifiers, { boxPresence: focalEdge * 3.0 });
      } else if (fp.mode === 'playmaking') {
        share.assistMult *= 1 + (0.26 + clamp(focalEdge, -0.5, 1) * 0.16) * focalKeep;
        addZoneModifiers(zoneModifiers, { midfieldControl: focalEdge * 3.0 });
      } else {
        share.goalMult *= 1 + (0.14 + clamp(focalEdge, -0.4, 1) * 0.12) * focalKeep;
        share.assistMult *= 1 + (0.16 + clamp(focalEdge, -0.4, 1) * 0.12) * focalKeep;
        addZoneModifiers(zoneModifiers, { flankAttack: focalEdge * 3.0 });
      }
      xgBonusDelta += focalEdge * 0.045;
      share.ratingMod += edge * 0.22;

      const prevEdge = roleEdgeByPlayerId[player.id];
      roleEdgeByPlayerId[player.id] = {
        edge: round2(prevEdge ? (prevEdge.edge + edge) * 0.5 : edge),
        suitability: prevEdge
          ? round2((prevEdge.suitability + suit.score / 100) * 0.5)
          : round2(suit.score / 100),
      };

      const modeLabel = FOCAL_POINT_SPECS[fp.mode].label;
      const comment =
        verdict === 'advantage'
          ? `${modeLabel} 집중 전개 성공 — 상대 수비 견제를 뚫고 공격 지분 극대화`
          : verdict === 'risk'
            ? eliteMgrAttention >= 2.2
              ? `상대 명장(OVR ${oppManagerOvr}) 집중 마크·수비 견제에 막혀 공격 효율 저하 위험`
              : `${modeLabel} 적성·대면 열세로 무리한 볼 집중 시 턴오버·실축 위험`
            : `${modeLabel} 중심 공격 전개와 상대 집중 수비의 균형 공방`;

      playerMatchups.push({
        playerId: player.id,
        playerName: player.name,
        kind: 'focal',
        focalMode: fp.mode,
        label: modeLabel,
        verdict,
        edge: round2(edge),
        rawDelta: round1(rawDelta),
        suitability: suit,
        comment,
      });
    }
  }

  // Fold Tactic × Formation × Role triple resonance / dissonance symmetrically with familiarity scaling
  const famScale = getFamiliarityExecutionScale(tripleFit.avgFamiliarityPct);
  const scaledDirectXg = xgBonusDelta > 0 ? xgBonusDelta * famScale : xgBonusDelta;
  const scaledDirectDef =
    oppXgPenaltyDelta > 0 ? oppXgPenaltyDelta * famScale : oppXgPenaltyDelta;
  const roleImpactScale = clamp(myInput.roleImpactScale ?? 1, 0, 1);
  const rawCombinedXg = scaledDirectXg + tripleFit.xgDelta;
  const rawCombinedDef = scaledDirectDef + tripleFit.oppXgPenaltyDelta;
  const combinedXgDelta = rawCombinedXg > 0 ? rawCombinedXg * roleImpactScale : rawCombinedXg;
  const combinedOppPenaltyDelta =
    rawCombinedDef > 0 ? rawCombinedDef * roleImpactScale : rawCombinedDef;
  if (roleImpactScale < 1) {
    for (const k of Object.keys(zoneModifiers) as (keyof RoleZoneModifiers)[]) {
      zoneModifiers[k] *= roleImpactScale;
    }
  }

  // Clamp aggregate matchup deltas so player tactics complement (never overwhelm) team tactics & OVR
  zoneModifiers.midfieldControl = round1(clamp(zoneModifiers.midfieldControl, -10, 10));
  zoneModifiers.flankAttack = round1(clamp(zoneModifiers.flankAttack, -10, 10));
  zoneModifiers.flankDefense = round1(clamp(zoneModifiers.flankDefense, -10, 10));
  zoneModifiers.highLineExposure = round1(clamp(zoneModifiers.highLineExposure, -10, 12));
  zoneModifiers.transitionThreat = round1(clamp(zoneModifiers.transitionThreat, -10, 10));
  zoneModifiers.boxPresence = round1(clamp(zoneModifiers.boxPresence, -10, 10));
  zoneModifiers.boxCompactness = round1(clamp(zoneModifiers.boxCompactness, -10, 10));
  zoneModifiers.pressIntensity = round1(clamp(zoneModifiers.pressIntensity, -8, 8));
  zoneModifiers.pressResistance = round1(clamp(zoneModifiers.pressResistance, -10, 10));

  routeModifiers.flankMult = round3(clamp(routeModifiers.flankMult, -0.22, 0.28));
  routeModifiers.centralMult = round3(clamp(routeModifiers.centralMult, -0.22, 0.28));
  routeModifiers.counterMult = round3(clamp(routeModifiers.counterMult, -0.22, 0.28));
  routeModifiers.pressStealMult = round3(clamp(routeModifiers.pressStealMult, -0.18, 0.25));
  routeModifiers.aerialMult = round3(clamp(routeModifiers.aerialMult, -0.18, 0.28));
  routeModifiers.oppPressStealDelta = round3(clamp(routeModifiers.oppPressStealDelta, 0, 0.35));

  for (const mod of Object.values(shareModifiers)) {
    mod.goalMult = round3(clamp(mod.goalMult, 0.68, 1.55));
    mod.assistMult = round3(clamp(mod.assistMult, 0.68, 1.58));
    mod.ratingMod = round2(clamp(mod.ratingMod, -0.45, 0.38));
  }

  return {
    playerMatchups,
    synergyReport,
    tripleFit,
    zoneModifiers,
    routeModifiers,
    shareModifiers,
    staminaMultByPlayerId,
    roleEdgeByPlayerId,
    xgBonusDelta: round3(clamp(combinedXgDelta, -0.22, 0.22)),
    oppXgPenaltyDelta: round3(clamp(combinedOppPenaltyDelta, -0.22, 0.22)),
    focalReadCutPct: round2(clamp(myInput.focalReadCutPct ?? 0, 0, 0.65)),
  };
}
