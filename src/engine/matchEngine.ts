import { getClubManager } from '../data/aiManagers';
import { FORMATIONS, formatFormationShort } from '../data/formations';
import {
  evaluateManagerPlayerSynergy,
  evaluateManagerTeamEffect,
  JOKER_ASSIST_BOOST_SUPER_SUB,
  JOKER_SCORER_BOOST_DEFAULT,
  JOKER_SCORER_BOOST_SUPER_SUB,
} from '../data/managerTraits';
import type {
  BigMatchSpotlightInfo,
  FormationId,
  ManagerTraitId,
  PlayerSlotSynergy,
  PreMatchGambitId,
  StaffCoachId,
  TacticalHistoryEntry,
  TeamRatings,
} from '../types/game';
import type {
  AiHalftimeAdjustment,
  AiPreMatchCounterInfo,
  Club,
  ExtraTimeInfo,
  Fixture,
  HighlightOutcomeType,
  HighlightPatternId,
  LiveHalftimeHintContext,
  LiveHalftimeState,
  LiveSubRecord,
  LiveTouchlineDirectives,
  LiveTouchlineSegment,
  MatchCompetitionType,
  MatchEvent,
  MatchPlayerRating,
  MatchResult,
  PenaltyKickLog,
  ShotAngleType,
  TacticId,
} from '../types/league';
import { formatPlayerRecordName } from '../types/player';
import type { Player, SubPosition } from '../types/player';
import type {
  PlayerTacticsConfig,
  RoleFamiliarityMap,
  SetPieceTakersConfig,
  TacticalTurningPoint,
  TeamStyleTweaks,
} from '../types/tactics';
import {
  computeTeamSubAttributeModifier,
  formatAttackChainDescription,
  mapPatternToAttackRoute,
  pickChainAssister,
  pickChainScorer,
  pickContestDefender,
  pickFinishType,
  resolveHighlightPatternWeightsWithSubAttributes,
} from './attackChainEngine';
import { getPlayerAttributes } from './attributeEngine';
import {
  applySlotSynergiesToStarters,
  calculateChemistry,
} from './chemistryEngine';
import {
  buildRoleStaminaMultMap,
  evaluateHighPressureRoleContext,
  type PlayerShareModifier,
  type SetPieceKind,
} from './playerRoleTacticsEngine';
import { extraTimeClosingLine } from './matchScoreLines';
import { leaveMinutes, settleEventSubjects, settleShootoutKickers } from './matchSubjects';
import type { SubjectSide } from './matchSubjects';
import { getPrimaryPosition } from './positionEngine';
import {
  getDevCoachPlayerBonus,
  STAFF_COACH_TACTIC_MATCHUP_MULT,
} from './staffCoachEngine';
import {
  computeLineupStaminaImpact,
  planAutoSubstitutions,
} from './staminaEngine';
import {
  evaluateAiPreMatchCounter,
  evaluateTacticalExposure,
} from './tacticalAdaptationEngine';
import {
  buildHalftimeTacticalHint,
  evaluateFormationMatchup,
  evaluateTacticMatchup,
  TACTICS,
} from './tacticEngine';
import {
  decideAiHalftimeAdjustment,
  evaluateUnifiedTacticalMatchup,
  type UnifiedTacticalMatchup,
} from './unifiedTacticsEngine';
import {
  buildSpotlightPostMatchSummary,
  computeGambitMatchModifiers,
  findOpponentAceStarter,
} from './bigMatchSpotlightEngine';
import {
  applyAiAceMarkToShares,
  buildAiPlayerTacticsConfig,
  buildRoleCounterTurningPoints,
  evaluateFocalPointStreakRead,
  resolveAiAceMark,
  type AiAceMarkPlan,
  type AiPlayerTacticsPlan,
} from './aiPlayerTacticsEngine';
import {
  buildAiTeamStyleTweaks,
  evaluateLiveFocusMatchImpact,
  evaluateTeamStyleMatchImpact,
  isZeroStyleShift,
  readSquadForStyle,
  resolveTeamStyleLevels,
  resolveTeamStyleShift,
  resolveTeamStyleStaminaMultFor,
  ZERO_STYLE_IMPACT,
  type TeamStyleMatchImpact,
} from './teamStyleEngine';
import { josa } from '../utils/josa';
import { formatManagerTitle } from '../utils/managerTitle';
import { evaluateMoraleMatchImpact } from './liveMoraleEngine';
import { keeperSaveLine, substitutionLine, YELLOW_CARD_LINES } from './matchLineBank';
import {
  resolveCrisisSwitchEfficiency,
  resolveLateChaseDrive,
  resolveManagerCommandProfile,
  resolveTacticalAdaptation,
  type ManagerCommandProfile,
} from './managerCommandEngine';
import { isTwoLegTieLevel, resolveTwoLegLeader } from './twoLegTieRules';

export const USER_CLUB_ID = 'user-club';

/** v12.78 잠그기: what the switch gives (scaled by the manager's crisis management) and what it costs. */
/** v12.83 the ace mark's reach (read by the guides): the marked man keeps 26 ~ 56% of his threat */
export const MAN_MARK_TARGET_MULT_FLOOR = 0.26;
export const MAN_MARK_TARGET_MULT_CEIL = 0.56;
export const MAN_MARK_OPP_XG_SUPPRESS_MAX = 0.36;

export const TOUCHLINE_PARK_EFFECT = {
  gain: { defDelta: 1.8, oppXgPenaltyEarly: 0.17, oppXgPenaltyLate: 0.26 },
  cost: { attDelta: -1.6, midDelta: -0.6, xgBonus: -0.26, possessionBonus: -3.5 },
  /** parked before this minute: the pressure it invites takes part of the payoff */
  earlyBeforeMinute: 65,
} as const;
/** v12.78 총공세: the push (scaled by crisis management) and the space it leaves behind. */
export const TOUCHLINE_ALL_OUT_EFFECT = {
  gain: { attDelta: 2.2, midDelta: 0.6, xgBonus: 0.34, possessionBonus: 2.5 },
  cost: { defDelta: -1.8, oppXgPenalty: -0.28 },
} as const;

export interface UserMatchContext {
  /** v12.65: neutral ground (1v1 arena) — neither side gets the home goal edge */
  neutralVenue?: boolean;
  userClubId: string;
  starters: Player[];
  bench?: Player[];
  formation: FormationId;
  tactic: TacticId;
  chemistry: number;
  ratings: TeamRatings;
  slotSynergies?: Record<number, PlayerSlotSynergy>;
  managerTraitId: ManagerTraitId | null;
  staffCoachId?: StaffCoachId | null;
  tacticalHistory?: readonly TacticalHistoryEntry[];
  competition?: MatchCompetitionType;
  opponentRank?: number; // 1..20 (for big_game_hunter)
  isBigKnockout?: boolean; // Cup SF/Final or UCL Knockout (for big_game_hunter)
  halftimeAdjusted?: boolean;
  halftimeSubsMade?: number;
  halftimeSubIds?: string[];
  firstHalfStarters?: Player[];
  liveSubs?: LiveSubRecord[];
  allowAutoSubs?: boolean;
  /** v10.3.0 Live manager touchline orders (tempo 3-step switch + 1v1 man-marking) */
  touchlineDirectives?: LiveTouchlineDirectives;
  /** v12.78 the side's average live morale when a live change re-plays the rest (absent = 0) */
  liveMoraleAverage?: number;
  /** v12.78 the minute the re-played rest starts from (absent = read from `evalMinute`) */
  liveFromMinute?: number;
  /** Piecewise timeline of touchline directives & team tactics for monotonic stamina calculation */
  touchlineTimeline?: LiveTouchlineSegment[];
  /** Frozen remaining stamina % captured at the last completed checkpoint (45', 90', 105') */
  staminaSnapshotByPlayerId?: Record<string, number>;
  /** Match minute at which `staminaSnapshotByPlayerId` was frozen */
  staminaSnapshotMinute?: number;
  /** v12.13.0 Player-centric individual roles, focal point, set-piece takers & substitution policy */
  playerTactics?: PlayerTacticsConfig | null;
  /** v12.14.0 Role/focal tactical familiarity map (0..100%) */
  roleFamiliarity?: RoleFamiliarityMap | null;
  /** Optional focused development player IDs used by `youth_dev` substitution priority */
  focusedDevelopmentPlayerIds?: string[];
  /** v12.15.0: Single-match pre-match spotlight gambit (auto-cleared after match) */
  preMatchGambit?: PreMatchGambitId | null;
  /** v12.15.0: Big-match spotlight context for post-match outcome commentary */
  spotlightInfo?: BigMatchSpotlightInfo | null;
  /** v12.60.0 team style (세부 전술) offsets from the tactic's preset (none = the preset) */
  teamStyle?: TeamStyleTweaks | null;
}

export interface SetPieceKickEvaluation {
  kind: SetPieceKind;
  kickerId: string;
  kickerName: string;
  successProbability: number; // 0..1
  converted: boolean;
}

/**
 * Evaluates a real set-piece kick (PK / Direct FK / Corner delivery) directly from
 * the designated kicker's sub-attributes (`sho`, `cro`, `pas`) against the defending GK.
 * Assigning a low-`sho` player to PK dramatically reduces conversion rate (zero free buffs).
 */
export function evaluateSetPieceKickOutcome(params: {
  kind: SetPieceKind;
  kicker: Player;
  defendingGk?: Player | null;
  rng?: () => number;
}): SetPieceKickEvaluation {
  const { kind, kicker, defendingGk = null, rng = Math.random } = params;
  const attrs = getPlayerAttributes(kicker);
  const gkAttrs = defendingGk ? getPlayerAttributes(defendingGk).gk : undefined;
  const gkSkill = gkAttrs
    ? gkAttrs.div * 0.4 + gkAttrs.ref * 0.4 + gkAttrs.pos * 0.2
    : (defendingGk?.ovr ?? 80);

  let prob: number;
  if (kind === 'penalty') {
    // SHO drives PK accuracy heavily: SHO 92 -> ~86%, SHO 80 -> ~76%, SHO 55 -> ~55%, SHO 45 -> ~46%
    prob = clamp(
      0.76 + (attrs.sho - 80) * 0.0085 - (gkSkill - 80) * 0.003,
      0.34,
      0.92,
    );
  } else if (kind === 'directFk') {
    const fkSkill = attrs.sho * 0.50 + attrs.cro * 0.42 + attrs.pas * 0.08;
    prob = clamp(
      0.11 + (fkSkill - 78) * 0.0045 - (gkSkill - 80) * 0.002,
      0.025,
      0.24,
    );
  } else {
    const ckSkill = attrs.cro * 0.65 + attrs.pas * 0.35;
    prob = clamp(0.18 + (ckSkill - 78) * 0.0055, 0.05, 0.36);
  }

  const successProbability = Math.round(prob * 1000) / 1000;
  return {
    kind,
    kickerId: kicker.id,
    kickerName: kicker.name,
    successProbability,
    converted: rng() < successProbability,
  };
}

/**
 * Computes net set-piece xG efficiency adjustment from designated set-piece takers
 * relative to the lineup's natural best takers (strictly penalizing poor assignments).
 */
export function computeSetPieceTakerXgDelta(
  roster: Player[],
  setPieceTakers?: SetPieceTakersConfig | null,
): number {
  if (!setPieceTakers || roster.length === 0) return 0;
  const outfield = roster.filter((p) => p.position !== 'GK');
  if (outfield.length === 0) return 0;

  let delta = 0;

  if (setPieceTakers.penaltyPlayerId) {
    const designated = outfield.find((p) => p.id === setPieceTakers.penaltyPlayerId);
    if (designated) {
      const bestSho = Math.max(...outfield.map((p) => getPlayerAttributes(p).sho));
      const dSho = getPlayerAttributes(designated).sho;
      const diff = dSho - bestSho;
      // Poor PK taker (e.g. CB with SHO 50 vs ST SHO 90) lowers set-piece xG; optimal specialist gives slight +0.015
      delta += diff < -4 ? clamp(diff * 0.0022, -0.09, 0) : dSho >= 88 ? 0.015 : 0;
    }
  }

  if (setPieceTakers.directFkPlayerId) {
    const designated = outfield.find((p) => p.id === setPieceTakers.directFkPlayerId);
    if (designated) {
      const fkOf = (p: Player) => {
        const a = getPlayerAttributes(p);
        return a.sho * 0.5 + a.cro * 0.5;
      };
      const bestFk = Math.max(...outfield.map(fkOf));
      const dFk = fkOf(designated);
      const diff = dFk - bestFk;
      delta += diff < -4 ? clamp(diff * 0.0014, -0.05, 0) : dFk >= 87 ? 0.012 : 0;
    }
  }

  if (setPieceTakers.cornerFkPlayerId) {
    const designated = outfield.find((p) => p.id === setPieceTakers.cornerFkPlayerId);
    if (designated) {
      const ckOf = (p: Player) => {
        const a = getPlayerAttributes(p);
        return a.cro * 0.65 + a.pas * 0.35;
      };
      const bestCk = Math.max(...outfield.map(ckOf));
      const dCk = ckOf(designated);
      const diff = dCk - bestCk;
      delta += diff < -4 ? clamp(diff * 0.0016, -0.06, 0) : dCk >= 87 ? 0.015 : 0;
    }
  }

  return Math.round(clamp(delta, -0.15, 0.045) * 1000) / 1000;
}

export interface ManMarkSuitabilityResult {
  score: number; // 0..100 overall marker suitability
  tier: 'optimal' | 'good' | 'fair' | 'poor';
  tierLabel: '최적' | '추천' | '보통' | '비추천';
  defStat: number;
  /** v12.53.0: speed (PAC) — staying with a runner */
  pacStat: number;
  phyStat: number;
  staminaStat: number;
  duelEdge: number; // -1..+1 relative to target (or 0..+1 baseline if no target)
  /** Estimated suppression of target's chance/goal share (e.g. 64 means -64%) */
  estimatedTargetSuppressionPct: number;
  /** Estimated opponent team xG reduction (e.g. 0.28) */
  estimatedOppXgSuppress: number;
  reasons: string[];
}

const MAN_MARK_ROLE_WEIGHT: Record<SubPosition, number> = {
  CDM: 6.5,
  CB: 6.0,
  LB: 4.5,
  RB: 4.5,
  LWB: 3.5,
  RWB: 3.5,
  CM: 1.5,
  LM: -2.0,
  RM: -2.0,
  CAM: -5.5,
  LW: -7.5,
  RW: -7.5,
  ST: -8.5,
  GK: -40,
};

/**
 * Evaluates how well a defender/midfielder is suited to execute a 1v1 man-mark assignment,
 * explicitly factoring in defensive skill (DEF), speed (PAC) and physicality (PHY), stamina (STA),
 * natural marking position (CDM/CB/FB), and defensive playstyles against an optional target.
 */
export function evaluateManMarkSuitability(
  marker: Player,
  target?: Player | null,
): ManMarkSuitabilityResult {
  const mAttrs = getPlayerAttributes(marker);
  const defStat = Math.round(marker.def * 0.55 + mAttrs.def * 0.45);
  const pacStat = Math.round(mAttrs.pac);
  const phyStat = Math.round(mAttrs.phy);
  const staminaStat = Math.round(marker.stamina ?? 80);

  const primarySub = getPrimaryPosition(marker);
  const allSubs: SubPosition[] = [...marker.mainPositions, ...marker.secondaryPositions];
  const bestRoleWeight =
    allSubs.length > 0
      ? Math.max(...allSubs.map((sub) => MAN_MARK_ROLE_WEIGHT[sub] ?? -4))
      : (MAN_MARK_ROLE_WEIGHT[primarySub] ?? -4);

  let styleBonus = 0;
  const reasons: string[] = [];
  if (marker.playstyles.includes('ball_winner')) {
    styleBonus += 5.5;
    reasons.push('볼위너');
  }
  if (marker.playstyles.includes('stopper_cb')) {
    styleBonus += 5.0;
    reasons.push('스토퍼');
  }
  if (marker.playstyles.includes('box_to_box')) {
    styleBonus += 2.8;
    reasons.push('활동량');
  }
  if (
    marker.playstyles.includes('attacking_wingback') &&
    target &&
    (target.mainPositions.includes('LW') ||
      target.mainPositions.includes('RW') ||
      target.mainPositions.includes('LM') ||
      target.mainPositions.includes('RM'))
  ) {
    styleBonus += 2.2;
    reasons.push('측면 대응');
  }

  // Weighted defensive + physical + stamina core score
  const markerCombatScore =
    defStat * 0.48 +
    pacStat * 0.18 +
    phyStat * 0.14 +
    staminaStat * 0.20 +
    bestRoleWeight * 0.85 +
    styleBonus * 0.75;

  const targetAttrs = target ? getPlayerAttributes(target) : null;
  const targetThreatScore = target && targetAttrs
    ? target.att * 0.44 +
      targetAttrs.dri * 0.28 +
      targetAttrs.pac * 0.1 +
      targetAttrs.phy * 0.04 +
      target.ovr * 0.14
    : 82;

  const duelEdge = clamp((markerCombatScore - targetThreatScore) / 14, -1, 1);

  // Absolute suitability score (0..100) for UI sorting & recommendation badges
  const rawScore =
    (defStat - 55) * 1.15 +
    (pacStat - 55) * 0.4 +
    (phyStat - 55) * 0.32 +
    (staminaStat - 60) * 0.38 +
    bestRoleWeight * 2.1 +
    styleBonus * 1.8 +
    (target ? duelEdge * 8 : 0);
  const score = Math.round(clamp(rawScore, 15, 99));

  if (defStat >= 84) reasons.unshift(`수비 ${defStat}`);
  if (pacStat >= 84) reasons.push(`속도 ${pacStat}`);
  if (phyStat >= 84 && reasons.length < 3) reasons.push(`피지컬 ${phyStat}`);
  if (staminaStat >= 84 && reasons.length < 3) reasons.push(`스태미나 ${staminaStat}`);
  if (bestRoleWeight >= 4.5 && reasons.length < 3) reasons.push('전담 포지션');

  const tier: ManMarkSuitabilityResult['tier'] =
    score >= 78 ? 'optimal' : score >= 64 ? 'good' : score >= 46 ? 'fair' : 'poor';
  const tierLabel: ManMarkSuitabilityResult['tierLabel'] =
    tier === 'optimal'
      ? '최적'
      : tier === 'good'
        ? '추천'
        : tier === 'fair'
          ? '보통'
          : '비추천';

  const roleStyleFactor = clamp((bestRoleWeight + styleBonus) / 12, -0.6, 1.0);
  const markedMult = clamp(
    0.40 - duelEdge * 0.11 - roleStyleFactor * 0.055,
    MAN_MARK_TARGET_MULT_FLOOR,
    MAN_MARK_TARGET_MULT_CEIL,
  );
  const estOppXgSuppress = clamp(
    0.22 + duelEdge * 0.085 + roleStyleFactor * 0.045,
    0.08,
    MAN_MARK_OPP_XG_SUPPRESS_MAX,
  );

  return {
    score,
    tier,
    tierLabel,
    defStat,
    pacStat,
    phyStat,
    staminaStat,
    duelEdge: Math.round(duelEdge * 100) / 100,
    estimatedTargetSuppressionPct: Math.round((1 - markedMult) * 100),
    estimatedOppXgSuppress: Math.round(estOppXgSuppress * 100) / 100,
    reasons: reasons.slice(0, 3),
  };
}

export interface LiveTouchlineImpactResult {
  attDelta: number;
  midDelta: number;
  defDelta: number;
  xgBonus: number;
  oppXgPenalty: number;
  possessionBonus: number;
  /** Opponent playerId being shadowed 1v1 (null if inactive or player off pitch) */
  markedTargetId: string | null;
  /** Weight multiplier (0.26..0.56) applied to the marked ace's goal/assist/chance share */
  markedTargetMult: number;
  /** Suitability score (0..100) of the assigned man-marker if active */
  markerSuitabilityScore?: number;
}

/**
 * Evaluates realistic match-engine effects & tradeoffs of live manager touchline directives:
 * 1) Tempo 3-step switch:
 *    - 'park' (잠그기): drops line & compresses block -> both teams xG fall; early parking (<65') invites extra pressure
 *    - 'balanced' (균형): neutral
 *    - 'all_out' (총공세): pushes line & box runs -> big attack/xG surge, but exposes space behind for counters (+ extra stamina drain)
 * 2) 1v1 Ace Man-Marking:
 *    - Explicitly evaluates marker DEF, PHY, STA, natural marking role, and defensive playstyles vs target threat
 *    - Strong specialist markers shut down target share to ~0.26..0.36 and cut opponent team xG by ~0.24..0.38
 *    - Tradeoff: marker burns x1.32 stamina (in staminaEngine) and leaves zone-cover opening (-0.22..-0.75 def scaled by suitability)
 */
export function evaluateLiveTouchlineImpact(params: {
  directives?: LiveTouchlineDirectives | null;
  userRoster: Player[];
  oppRoster: Player[];
  evalMinute?: number;
  /** v12.78 the manager's command (crisis -> 잠그기/총공세 gain, tactical -> live focus gain, motivation -> encouragement) */
  command?: ManagerCommandProfile | null;
  /** v12.78 the side's average live morale */
  moraleAverage?: number;
  /** v12.78 the re-played rest: from / to (for an encouragement's 12 minutes) */
  fromMinute?: number;
  endMinute?: number;
}): LiveTouchlineImpactResult {
  const { directives, userRoster, oppRoster, evalMinute = 70 } = params;
  const crisisEff = resolveCrisisSwitchEfficiency(params.command);
  const adaptEff = resolveTacticalAdaptation(params.command);
  const zero: LiveTouchlineImpactResult = {
    attDelta: 0,
    midDelta: 0,
    defDelta: 0,
    xgBonus: 0,
    oppXgPenalty: 0,
    possessionBonus: 0,
    markedTargetId: null,
    markedTargetMult: 1.0,
  };
  if (!directives) return zero;

  let attDelta = 0;
  let midDelta = 0;
  let defDelta = 0;
  let xgBonus = 0;
  let oppXgPenalty = 0;
  let possessionBonus = 0;

  if (directives.tempo === 'park') {
    // v12.78 the gain lands as well as the manager handles a crisis; the cost is the same for everyone
    const park = TOUCHLINE_PARK_EFFECT;
    attDelta += park.cost.attDelta;
    midDelta += park.cost.midDelta;
    defDelta += park.gain.defDelta * crisisEff;
    xgBonus += park.cost.xgBonus;
    // Parking the bus too early (<65') invites sustained pressure / set-pieces, reducing defensive payoff
    oppXgPenalty +=
      (evalMinute < park.earlyBeforeMinute ? park.gain.oppXgPenaltyEarly : park.gain.oppXgPenaltyLate) * crisisEff;
    possessionBonus += park.cost.possessionBonus;
  } else if (directives.tempo === 'all_out') {
    const allOut = TOUCHLINE_ALL_OUT_EFFECT;
    attDelta += allOut.gain.attDelta * crisisEff;
    midDelta += allOut.gain.midDelta * crisisEff;
    defDelta += allOut.cost.defDelta;
    xgBonus += allOut.gain.xgBonus * crisisEff;
    oppXgPenalty += allOut.cost.oppXgPenalty; // space behind for opponent counter-attacks
    possessionBonus += allOut.gain.possessionBonus * crisisEff;
  }

  // v12.60.0 live focus (one click): small, two-sided shifts layered on the tempo switch
  // v12.78 its gains land as well as the manager's tactical command (the costs stay as they are)
  const focusImpact = evaluateLiveFocusMatchImpact(directives.focus ?? null);
  const gainOnly = (v: number) => (v > 0 ? v * adaptEff : v);
  attDelta += gainOnly(focusImpact.attDelta);
  midDelta += gainOnly(focusImpact.midDelta);
  defDelta += gainOnly(focusImpact.defDelta);
  xgBonus += gainOnly(focusImpact.xgBonus);
  oppXgPenalty += gainOnly(focusImpact.oppXgPenalty);
  possessionBonus += gainOnly(focusImpact.possessionBonus);

  // v12.78 live morale and the encouragement in force (zero for a side with no events and no orders)
  if ((params.moraleAverage ?? 0) !== 0 || (directives.encouragements?.length ?? 0) > 0) {
    const endMinute = params.endMinute ?? (evalMinute > 90 ? 120 : 90);
    const fromMinute = params.fromMinute ?? Math.max(0, 2 * evalMinute - endMinute);
    const mor = evaluateMoraleMatchImpact({
      averageMorale: params.moraleAverage ?? 0,
      encouragements: directives.encouragements,
      fromMinute,
      endMinute,
      command: params.command,
    });
    attDelta += mor.attDelta;
    midDelta += mor.midDelta;
    defDelta += mor.defDelta;
    xgBonus += mor.xgBonus;
    oppXgPenalty += mor.oppXgPenalty;
    possessionBonus += mor.possessionBonus;
  }

  let markedTargetId: string | null = null;
  let markedTargetMult = 1.0;
  let markerSuitabilityScore: number | undefined;

  if (directives.manMark) {
    const marker = userRoster.find(
      (p) => p.id === directives.manMark!.markerPlayerId,
    );
    const target = oppRoster.find(
      (p) => p.id === directives.manMark!.targetPlayerId,
    );
    if (marker && target && marker.position !== 'GK' && target.position !== 'GK') {
      const suit = evaluateManMarkSuitability(marker, target);
      markerSuitabilityScore = suit.score;
      markedTargetId = target.id;
      markedTargetMult =
        Math.round(clamp(1 - suit.estimatedTargetSuppressionPct / 100, 0.26, 0.56) * 100) /
        100;

      // Team xG suppression scales with both marker suitability (DEF/PHY/STA/role/style) and target star share
      const oppOutfield = oppRoster.filter((p) => p.position !== 'GK');
      const oppAvgOvr =
        oppOutfield.length > 0
          ? oppOutfield.reduce((s, p) => s + p.ovr, 0) / oppOutfield.length
          : 80;
      const targetStarPremium = clamp((target.ovr - oppAvgOvr + 4.5) / 11, 0.45, 1.38);
      const teamXgSuppress = clamp(
        suit.estimatedOppXgSuppress * targetStarPremium,
        0.08,
        0.38,
      );

      oppXgPenalty += teamXgSuppress;
      // Zone-cover tradeoff scales with marker quality: elite DEF/PHY specialists keep shape much better (-0.22..-0.38)
      // while throwing an attacker/poor marker opens larger defensive gaps (-0.60..-0.75)
      const zoneGapPenalty = clamp(
        -0.46 + suit.duelEdge * 0.16 + ((suit.score - 65) / 100) * 0.22,
        -0.75,
        -0.22,
      );
      defDelta += zoneGapPenalty;
    }
  }

  return {
    attDelta: Math.round(attDelta * 100) / 100,
    midDelta: Math.round(midDelta * 100) / 100,
    defDelta: Math.round(defDelta * 100) / 100,
    xgBonus: Math.round(xgBonus * 100) / 100,
    oppXgPenalty: Math.round(oppXgPenalty * 100) / 100,
    possessionBonus: Math.round(possessionBonus * 100) / 100,
    markedTargetId,
    markedTargetMult,
    ...(markerSuitabilityScore !== undefined ? { markerSuitabilityScore } : {}),
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** v12.43.0: weight on the opposing club's chemistry organization bonus (was 0.26) */
export const AI_CHEM_ORG_BONUS_WEIGHT = 0.34;
/** v12.43.0: opposing organization synergy lift floor / ceiling (by contender scale) */
export const AI_ORG_SYNERGY_LIFT_MIN = 0.1;
/** v12.43.0: convex rise so mid-table peers of a lower-half side stay restrained */
export const AI_ORG_SYNERGY_LIFT_CURVE = 1.6;
export const AI_ORG_SYNERGY_LIFT_MAX = 0.55;

/**
 * v12.43.0: a modest cohesion lift for non-human, non-historic clubs.
 * `contenderScale` 0 (avg OVR ≤ 76.5) → 1 (avg OVR ≥ 85); cohesion scales 60%..100% by chemistry 70..95.
 * Lower-mid ≈ +0.10~+0.20, upper-mid ≈ +0.25~+0.40, contenders ≈ +0.33~+0.55.
 */
export function resolveAiOrganizationSynergyLift(chemTotal: number, contenderScale: number): number {
  const scale = clamp(contenderScale, 0, 1);
  const cohesion = 0.6 + 0.4 * clamp((chemTotal - 70) / 25, 0, 1);
  const lift =
    (AI_ORG_SYNERGY_LIFT_MIN +
      (AI_ORG_SYNERGY_LIFT_MAX - AI_ORG_SYNERGY_LIFT_MIN) * Math.pow(scale, AI_ORG_SYNERGY_LIFT_CURVE)) *
    cohesion;
  return Math.round(lift * 1000) / 1000;
}

/** v12.43.0: opposing manager trait expression 42%..89% (OVR 74 → 93) on a convex curve (was ×1.5 · 43%) */
export function resolveAiManagerTraitScale(mgrOvr: number): number {
  return 0.42 + Math.pow(clamp((mgrOvr - 74) / 19, 0, 1), 1.4) * 0.47;
}

/**
 * v12.43.0: second-half swing on the opposing manager's tactical edge after a halftime adjustment.
 * Was 1.18 (+0.12 at OVR 88+); now 1.22, +0.06 at OVR 84+, +0.14 at OVR 88+.
 */
export function resolveAiHalftimeSwingMult(mgrOvr: number): number {
  return 1.22 + (mgrOvr >= 88 ? 0.14 : mgrOvr >= 84 ? 0.06 : 0);
}

const aiClubSynergyLiftCache = new Map<string, number>();
const MAX_AI_SYNERGY_CACHE = 512;

export function samplePoisson(
  lambda: number,
  rng: () => number = Math.random,
): number {
  const safeLambda = Math.max(0.01, lambda);
  // Sum of independent Poisson(chunk) is exactly Poisson(sum(chunk)), keeping
  // Math.exp(-chunk) underflow-free while imposing zero artificial goal cap.
  let remaining = safeLambda;
  let total = 0;
  while (remaining > 0) {
    const chunk = Math.min(12, remaining);
    remaining -= chunk;
    const L = Math.exp(-chunk);
    let k = 0;
    let p = 1.0;

    do {
      k += 1;
      p *= Math.max(1e-12, rng());
    } while (p > L);

    total += k - 1;
  }

  return total;
}

/**
 * Converts an unbounded possession edge (0 = 50/50) into a realistic football possession %
 * via a smooth logistic curve:
 * - Zero hard ceiling (no flat 69% / 80% wall) — stronger midfield, passing, and tactics
 *   always keep increasing possession share.
 * - Balanced matches stay near-linear (42%..58%), dominant displays naturally reach 70%..84%,
 *   and extreme mismatches taper smoothly so absurd 90:10 scores stay exceedingly rare.
 */
export function computeRealisticPossession(possEdge: number): number {
  const pct = 100 / (1 + Math.exp(-possEdge / 30));
  return Math.round(clamp(pct, 1, 99));
}

function computeMatchFlowPossessionJitter(seedKey: string): number {
  let h = 2166136261;
  for (let i = 0; i < seedKey.length; i += 1) {
    h ^= seedKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const u1 = ((h >>> 0) % 10000) / 10000;
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  const u2 = ((h >>> 0) % 10000) / 10000;
  return (u1 + u2 - 1) * 3.0;
}

/**
 * Smoothly maps raw expected goals (lambda) without any hard upper ceiling or abrupt floor:
 * - Untouched in normal football range (0.25 .. 3.60).
 * - Above 3.60: C1-smooth logarithmic continuation (no flat 4.10/3.85 cap, yet prevents runaway explosions).
 * - Below 0.25: C1-smooth positive tail (no flat 0.18/0.16 floor; stays strictly positive for Poisson).
 */
export function softenExpectedGoals(rawXg: number): number {
  const HIGH_KNEE = 3.6;
  const HIGH_SCALE = 2.4;
  const LOW_KNEE = 0.25;

  if (rawXg > HIGH_KNEE) {
    return HIGH_KNEE + HIGH_SCALE * Math.log(1 + (rawXg - HIGH_KNEE) / HIGH_SCALE);
  }
  if (rawXg < LOW_KNEE) {
    return Math.max(0.02, LOW_KNEE * Math.exp((rawXg - LOW_KNEE) / LOW_KNEE));
  }
  return rawXg;
}

function pickWeighted<T>(
  items: { item: T; weight: number }[],
  rng: () => number,
): T {
  const total = items.reduce((acc, x) => acc + Math.max(0.01, x.weight), 0);
  let threshold = rng() * total;
  for (const entry of items) {
    threshold -= Math.max(0.01, entry.weight);
    if (threshold <= 0) return entry.item;
  }
  return items[items.length - 1].item;
}

interface EffectiveTeamStrength {
  att: number;
  mid: number;
  def: number;
  tacticBonus: number;
  xgBonus: number;
  oppXgPenalty: number;
  possessionBonus: number;
  /** v12.65: set on the home side when the match is on neutral ground (no home goal edge) */
  neutralVenue?: boolean;
}

/** Base expected goals before strengths and bonuses: home edge 1.40 vs 1.11, neutral ground the mean of the two. */
export const XG_BASE_HOME = 1.4;
export const XG_BASE_AWAY = 1.11;
export const XG_BASE_NEUTRAL = (XG_BASE_HOME + XG_BASE_AWAY) / 2;

function computeManagerTraitModifiers(params: {
  traitId: ManagerTraitId | null;
  starters: Player[];
  userTactic: TacticId;
  userAvgOvr: number;
  oppAvgOvr: number;
  opponentRank?: number;
  isBigKnockout?: boolean;
  halftimeAdjusted?: boolean;
  halftimeSubsMade?: number;
  isSecondHalf?: boolean;
  trailingAtHalftime?: boolean;
  isFullMatchQuickSim?: boolean;
}) {
  const eff = evaluateManagerTeamEffect({
    traitId: params.traitId,
    starters: params.starters,
    tactic: params.userTactic,
    userAvgOvr: params.userAvgOvr,
    oppAvgOvr: params.oppAvgOvr,
    opponentRank: params.opponentRank,
    isBigKnockout: params.isBigKnockout,
    halftimeAdjusted: params.halftimeAdjusted,
    halftimeSubsMade: params.halftimeSubsMade,
    isSecondHalf: params.isSecondHalf,
    trailingAtHalftime: params.trailingAtHalftime,
    isFullMatchQuickSim: params.isFullMatchQuickSim,
  });

  return {
    baseAttDelta: eff.baseAttDelta,
    baseMidDelta: eff.baseMidDelta,
    baseDefDelta: eff.baseDefDelta,
    situationalAttDelta: eff.situationalAttDelta,
    situationalMidDelta: eff.situationalMidDelta,
    situationalDefDelta: eff.situationalDefDelta,
    attDelta: eff.attDelta,
    midDelta: eff.midDelta,
    defDelta: eff.defDelta,
    xgBonus: eff.xgBonus,
    oppXgPenalty: eff.oppXgPenalty,
    possessionBonus: eff.possessionBonus,
    halftimeTacticMultiplier: eff.halftimeTacticMultiplier,
  };
}

export interface IndividualRosterImpact {
  gkSaveMod: number; // + reduces opponent goal conversion / raises save rate
  finisherMod: number; // + boosts box/rebound/header finishing efficiency
  creatorMod: number; // + boosts through-ball & diagonal switch creation
  wingerMod: number; // + boosts flank dribble/cross/cut-inside output
  attDelta: number;
  midDelta: number;
  defDelta: number;
}

/**
 * Evaluates how individual key players' stats (OVR/ATT/MID/DEF) and playstyles directly
 * influence match events & conversion rates beyond simple team average OVR.
 */
export function computeIndividualRosterImpact(
  roster: Player[],
): IndividualRosterImpact {
  if (roster.length === 0) {
    return {
      gkSaveMod: 0,
      finisherMod: 0,
      creatorMod: 0,
      wingerMod: 0,
      attDelta: 0,
      midDelta: 0,
      defDelta: 0,
    };
  }

  const gk = roster.find((p) => p.position === 'GK');
  const gkOvr = gk ? gk.ovr * 0.55 + gk.def * 0.45 : 80;
  const gkStyleBonus = gk
    ? gk.playstyles.includes('shot_stopper')
      ? 2.2
      : gk.playstyles.includes('sweeper_keeper')
        ? 1.4
        : 0
    : 0;
  const gkSaveMod = clamp(((gkOvr + gkStyleBonus) - 82) * 0.015, -0.14, 0.22);

  const finishers = roster.filter(
    (p) =>
      p.position === 'FW' ||
      p.playstyles.some((ps) =>
        ['poacher', 'complete_forward', 'line_breaker'].includes(ps),
      ),
  );
  const topFinisherScore =
    finishers.length > 0
      ? Math.max(
          ...finishers.map(
            (p) =>
              p.att +
              (p.playstyles.some((ps) =>
                ['poacher', 'complete_forward'].includes(ps),
              )
                ? 2.5
                : 0),
          ),
        )
      : 80;
  const finisherMod = clamp((topFinisherScore - 83) * 0.014, -0.1, 0.2);

  const creators = roster.filter((p) =>
    p.playstyles.some((ps) => ['playmaker_10', 'deep_playmaker'].includes(ps)),
  );
  const topCreatorScore =
    creators.length > 0
      ? Math.max(...creators.map((p) => p.mid + 2.0))
      : Math.max(...roster.map((p) => p.mid));
  const creatorMod = clamp((topCreatorScore - 83) * 0.014, -0.1, 0.2);

  const wingers = roster.filter((p) =>
    p.playstyles.some((ps) =>
      ['classic_winger', 'inverted_winger', 'attacking_wingback'].includes(ps),
    ),
  );
  const topWingerScore =
    wingers.length > 0
      ? Math.max(...wingers.map((p) => p.att * 0.6 + p.mid * 0.4 + 2.0))
      : 80;
  const wingerMod = clamp((topWingerScore - 82) * 0.014, -0.1, 0.2);

  return {
    gkSaveMod: Math.round(gkSaveMod * 1000) / 1000,
    finisherMod: Math.round(finisherMod * 1000) / 1000,
    creatorMod: Math.round(creatorMod * 1000) / 1000,
    wingerMod: Math.round(wingerMod * 1000) / 1000,
    attDelta: Math.round((finisherMod * 2.2 + wingerMod * 1.4) * 100) / 100,
    midDelta: Math.round((creatorMod * 2.4 + wingerMod * 0.8) * 100) / 100,
    defDelta: Math.round(gkSaveMod * 2.8 * 100) / 100,
  };
}

function resolveMatchStrengths(params: {
  homeClub: Club;
  awayClub: Club;
  homeRoster?: Player[];
  awayRoster?: Player[];
  isHomeUser: boolean;
  isAwayUser: boolean;
  userContext?: UserMatchContext;
  opponentUserContext?: UserMatchContext;
  isSecondHalf?: boolean;
  isFullMatchQuickSim?: boolean;
  scoreDiffHome?: number; // homeGoals - awayGoals entering 2nd half
  evalMinute?: number;
  enteredAtMinute?: Record<string, number>;
  opponentEnteredAtMinute?: Record<string, number>;
  aiOverrideFormation?: FormationId;
  aiOverrideTactic?: TacticId;
  aiHalftimeAdjusted?: boolean;
  /** v12.91 one-off finals (cup, UCL): read off the fixture, then off the half-time state / result */
  neutralVenue?: boolean;
}): {
  home: EffectiveTeamStrength;
  away: EffectiveTeamStrength;
  homeTactic: TacticId;
  awayTactic: TacticId;
  homeFormation: FormationId;
  awayFormation: FormationId;
  homePossession: number;
  rawPossEdge: number;
  unifiedMatchup: UnifiedTacticalMatchup | null;
  aiPreMatchCounter: AiPreMatchCounterInfo | null;
  /** Opponent player on away team being man-marked by home manager */
  awayMarkedTargetId: string | null;
  awayMarkedTargetMult: number;
  /** Opponent player on home team being man-marked by away manager */
  homeMarkedTargetId: string | null;
  homeMarkedTargetMult: number;
  /** v12.13.0 Player-role goal/assist/rating share modifiers */
  homeShareModifiers?: Record<string, PlayerShareModifier>;
  awayShareModifiers?: Record<string, PlayerShareModifier>;
  homeSetPieceTakers?: SetPieceTakersConfig | null;
  awaySetPieceTakers?: SetPieceTakersConfig | null;
  homeShotVolumeMult: number;
  awayShotVolumeMult: number;
  homeYellowCardRiskBonus: number;
  awayYellowCardRiskBonus: number;
  /** v12.41.0: user-side role counter turning points (empty when no direct counters) */
  userRoleTurningPoints: TacticalTurningPoint[];
} {
  const {
    homeClub,
    awayClub,
    homeRoster = [],
    awayRoster = [],
    isHomeUser,
    isAwayUser,
    userContext,
    opponentUserContext,
    isSecondHalf = false,
    isFullMatchQuickSim = false,
    scoreDiffHome = 0,
    evalMinute = isSecondHalf ? 72 : 30,
    enteredAtMinute = {},
    opponentEnteredAtMinute = {},
    aiOverrideFormation,
    aiOverrideTactic,
    aiHalftimeAdjusted = false,
  } = params;

  const homeUserCtx = isHomeUser ? userContext : opponentUserContext;
  const awayUserCtx = isAwayUser ? userContext : opponentUserContext;
  const homeIsHuman = Boolean(homeUserCtx);
  const awayIsHuman = Boolean(awayUserCtx);
  const neutralVenue = Boolean(params.neutralVenue || userContext?.neutralVenue || opponentUserContext?.neutralVenue);

  const homeManager = homeIsHuman ? null : getClubManager(homeClub);
  const awayManager = awayIsHuman ? null : getClubManager(awayClub);

  // v9.0 AI Pre-Match Tactical Adaptation (repeated user tactical pattern counter)
  const makeDeterministicSeed = (key: string): number => {
    let hash = 2166136261;
    for (let i = 0; i < key.length; i += 1) {
      hash ^= key.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return ((hash >>> 0) % 10000) / 10000;
  };

  let homePreMatchCounter: ReturnType<typeof evaluateAiPreMatchCounter> | null =
    null;
  let awayPreMatchCounter: ReturnType<typeof evaluateAiPreMatchCounter> | null =
    null;

  if (homeIsHuman && !awayIsHuman && homeUserCtx && awayManager && (homeUserCtx.tacticalHistory?.length ?? 0) > 0) {
    const exp = evaluateTacticalExposure({
      history: homeUserCtx.tacticalHistory ?? [],
      formation: homeUserCtx.formation,
      tactic: homeUserCtx.tactic,
      staffCoachId: homeUserCtx.staffCoachId,
      managerTraitId: homeUserCtx.managerTraitId,
    });
    const lastRound = homeUserCtx.tacticalHistory?.at(-1)?.round ?? 0;
    const seedVal = makeDeterministicSeed(
      `${awayClub.id}|${homeUserCtx.formation}|${homeUserCtx.tactic}|${homeUserCtx.tacticalHistory?.length ?? 0}|${lastRound}`,
    );
    awayPreMatchCounter = evaluateAiPreMatchCounter({
      exposure: exp,
      userTactic: homeUserCtx.tactic,
      userManagerTraitId: homeUserCtx.managerTraitId,
      aiManager: awayManager,
      aiDefaultTactic: awayClub.defaultTactic,
      rng: () => seedVal,
    });
  } else if (awayIsHuman && !homeIsHuman && awayUserCtx && homeManager && (awayUserCtx.tacticalHistory?.length ?? 0) > 0) {
    const exp = evaluateTacticalExposure({
      history: awayUserCtx.tacticalHistory ?? [],
      formation: awayUserCtx.formation,
      tactic: awayUserCtx.tactic,
      staffCoachId: awayUserCtx.staffCoachId,
      managerTraitId: awayUserCtx.managerTraitId,
    });
    const lastRound = awayUserCtx.tacticalHistory?.at(-1)?.round ?? 0;
    const seedVal = makeDeterministicSeed(
      `${homeClub.id}|${awayUserCtx.formation}|${awayUserCtx.tactic}|${awayUserCtx.tacticalHistory?.length ?? 0}|${lastRound}`,
    );
    homePreMatchCounter = evaluateAiPreMatchCounter({
      exposure: exp,
      userTactic: awayUserCtx.tactic,
      userManagerTraitId: awayUserCtx.managerTraitId,
      aiManager: homeManager,
      aiDefaultTactic: homeClub.defaultTactic,
      rng: () => seedVal,
    });
  }

  const homeTactic = homeUserCtx
    ? homeUserCtx.tactic
    : !homeIsHuman && isAwayUser && aiOverrideTactic
      ? aiOverrideTactic
      : !homeIsHuman && homePreMatchCounter?.overrideAiTactic
        ? homePreMatchCounter.overrideAiTactic
        : homeClub.defaultTactic;
  const awayTactic = awayUserCtx
    ? awayUserCtx.tactic
    : !awayIsHuman && isHomeUser && aiOverrideTactic
      ? aiOverrideTactic
      : !awayIsHuman && awayPreMatchCounter?.overrideAiTactic
        ? awayPreMatchCounter.overrideAiTactic
        : awayClub.defaultTactic;
  const homeFormation = homeUserCtx
    ? homeUserCtx.formation
    : !homeIsHuman && isAwayUser && aiOverrideFormation
      ? aiOverrideFormation
      : homeClub.formation;
  const awayFormation = awayUserCtx
    ? awayUserCtx.formation
    : !awayIsHuman && isHomeUser && aiOverrideFormation
      ? aiOverrideFormation
      : awayClub.formation;

  const homeHumanSynergyRoster =
    homeUserCtx && homeUserCtx.starters.length > 0
      ? applySlotSynergiesToStarters(
          homeUserCtx.starters,
          homeUserCtx.slotSynergies,
          homeUserCtx.staffCoachId ?? null,
        )
      : [];
  const awayHumanSynergyRoster =
    awayUserCtx && awayUserCtx.starters.length > 0
      ? applySlotSynergiesToStarters(
          awayUserCtx.starters,
          awayUserCtx.slotSynergies,
          awayUserCtx.staffCoachId ?? null,
        )
      : [];

  // v5.0: Apply identical 4-pillar player synergy + independent AI Manager style/OVR to AI clubs & HOF teams!
  const computeAiSynergyBundle = (
    club: Club,
    roster: Player[],
    formation: FormationId,
    tactic: TacticId,
    manager: ReturnType<typeof getClubManager>,
  ) => {
    const xi = roster.slice(0, 11);
    if (xi.length < 11) {
      const avg = (club.att + club.mid + club.def) / 3;
      const fallbackOrg =
        avg >= 86 ? 1.4 : avg >= 83 ? 1.0 : avg >= 80 ? 0.55 : avg >= 77 ? 0.25 : 0;
      const mgrDelta = (manager.ovr - 80) * 0.08;
      return {
        effectiveRoster: roster,
        att: club.att + fallbackOrg + mgrDelta,
        mid: club.mid + fallbackOrg + mgrDelta,
        def: club.def + fallbackOrg + mgrDelta,
      };
    }

    const compKey = userContext?.competition ?? 'league';
    const aiCacheKey = `${club.id}|${club.att}|${club.mid}|${club.def}|${formation}|${tactic}|${manager.ovr}|${manager.traitId}|${compKey}|${xi.map((p) => `${p.id}:${p.ovr}`).join(',')}`;
    const cachedLift = aiClubSynergyLiftCache.get(aiCacheKey);
    if (cachedLift !== undefined) {
      return {
        effectiveRoster: xi,
        att: club.att + cachedLift,
        mid: club.mid + cachedLift,
        def: club.def + cachedLift,
      };
    }

    const chem = calculateChemistry(formation, xi, tactic, manager.traitId, manager.ovr);

    // Historical HOF teams already carry full 4-pillar synergy + legendary manager OVR in club.att/mid/def
    // (100% identical to user team's calculateTeamRatings) -> apply slot synergies to roster without double-lifting base ratings!
    if (club.id.startsWith('hist-')) {
      return {
        effectiveRoster: applySlotSynergiesToStarters(xi, chem.slotSynergies),
        att: club.att,
        mid: club.mid,
        def: club.def,
      };
    }

    const avgSynBonus =
      Object.values(chem.slotSynergies).reduce((sum, s) => sum + s.totalBonus, 0) / 11;
    const chemOrgBonus =
      chem.chemistryOvrBonus < 0
        ? chem.chemistryOvrBonus * 0.45
        : Math.min(0.5, Math.max(0, chem.chemistryOvrBonus - avgSynBonus * 0.75));

    // v9.4: Lift authentic effective OVR (cohesion + synergy + manager coaching) for big clubs
    // and upper-midtable contenders without inflating raw base OVR, keeping title races and UCL
    // genuinely demanding even when the user stacks manager traits, staff coaches, and awakenings.
    const clubBaseAvg = (club.att + club.mid + club.def) / 3;
    const contenderScale = clamp((clubBaseAvg - 76.5) / 8.5, 0, 1);
    const hasRealCohesion = avgSynBonus >= 1.75 && chem.total >= 86;
    const cohesionSynLift = hasRealCohesion
      ? (clamp((avgSynBonus - 1.65) * 0.78, 0, 0.95) +
          (chem.total >= 95 ? 0.45 : 0.22)) *
        (0.18 + 0.82 * contenderScale)
      : clamp((avgSynBonus - 2.2) * 0.12, -0.2, 0);
    const mgrCoachingBonus =
      clamp((manager.ovr - 80) * 0.105, -0.15, 1.45) *
      (0.28 + 0.72 * contenderScale);
    const uclPrestigeBonus =
      userContext?.competition === 'ucl' && clubBaseAvg >= 81
        ? 0.4
        : 0;
    // v12.43.0: organized sides turn their cohesion into a little more real strength
    // (top / upper-mid ≈ +0.25~+0.55, lower-mid ≈ +0.10~+0.20). `hist-` sides returned above.
    const aiOrgSynergyLift = resolveAiOrganizationSynergyLift(chem.total, contenderScale);
    const totalAiLift =
      cohesionSynLift +
      chemOrgBonus * AI_CHEM_ORG_BONUS_WEIGHT +
      aiOrgSynergyLift +
      mgrCoachingBonus +
      uclPrestigeBonus;

    if (aiClubSynergyLiftCache.size >= MAX_AI_SYNERGY_CACHE) {
      aiClubSynergyLiftCache.clear();
    }
    aiClubSynergyLiftCache.set(aiCacheKey, totalAiLift);

    return {
      // Keep raw xi for individual/tactical evaluation so AI synergy isn't triple-counted
      effectiveRoster: xi,
      att: club.att + totalAiLift,
      mid: club.mid + totalAiLift,
      def: club.def + totalAiLift,
    };
  };

  const homeAiBundle =
    !homeIsHuman && homeManager
      ? computeAiSynergyBundle(homeClub, homeRoster, homeFormation, homeTactic, homeManager)
      : null;
  const awayAiBundle =
    !awayIsHuman && awayManager
      ? computeAiSynergyBundle(awayClub, awayRoster, awayFormation, awayTactic, awayManager)
      : null;

  const effectiveHomeRoster =
    homeIsHuman && homeHumanSynergyRoster.length > 0
      ? homeHumanSynergyRoster
      : homeAiBundle
        ? homeAiBundle.effectiveRoster
        : homeRoster;
  const effectiveAwayRoster =
    awayIsHuman && awayHumanSynergyRoster.length > 0
      ? awayHumanSynergyRoster
      : awayAiBundle
        ? awayAiBundle.effectiveRoster
        : awayRoster;

  // v12.40.0: IQ(판단·침착) 팀 엣지 — 원본 로스터 기준(시너지 OVR 보정과 섞지 않음)
  const homeIqNudge = resolveIqMatchNudges(computeTeamIqEdge(homeRoster), isSecondHalf);
  const awayIqNudge = resolveIqMatchNudges(computeTeamIqEdge(awayRoster), isSecondHalf);

  const homeIndiv =
    effectiveHomeRoster.length > 0
      ? computeIndividualRosterImpact(effectiveHomeRoster)
      : null;
  const awayIndiv =
    effectiveAwayRoster.length > 0
      ? computeIndividualRosterImpact(effectiveAwayRoster)
      : null;

  const computeDirectMgrLift = (ctx?: UserMatchContext) =>
    ctx && !ctx.slotSynergies && ctx.managerTraitId && ctx.starters.length > 0
      ? (ctx.starters.reduce((sum, p) => {
          const ev = evaluateManagerPlayerSynergy(p, ctx.managerTraitId, 88);
          return sum + (ev.isMatch ? ev.bonus : 0);
        }, 0) /
          ctx.starters.length) *
        1.0
      : 0;

  const homeDirectMgrLift = computeDirectMgrLift(homeUserCtx);
  const awayDirectMgrLift = computeDirectMgrLift(awayUserCtx);

  const homeBase = homeUserCtx
    ? {
        att: homeUserCtx.ratings.effectiveAtt + homeDirectMgrLift,
        mid: homeUserCtx.ratings.effectiveMid + homeDirectMgrLift,
        def: homeUserCtx.ratings.effectiveDef + homeDirectMgrLift,
      }
    : {
        att: homeAiBundle ? homeAiBundle.att : homeClub.att,
        mid: homeAiBundle ? homeAiBundle.mid : homeClub.mid,
        def: homeAiBundle ? homeAiBundle.def : homeClub.def,
      };

  const awayBase = awayUserCtx
    ? {
        att: awayUserCtx.ratings.effectiveAtt + awayDirectMgrLift,
        mid: awayUserCtx.ratings.effectiveMid + awayDirectMgrLift,
        def: awayUserCtx.ratings.effectiveDef + awayDirectMgrLift,
      }
    : {
        att: awayAiBundle ? awayAiBundle.att : awayClub.att,
        mid: awayAiBundle ? awayAiBundle.mid : awayClub.mid,
        def: awayAiBundle ? awayAiBundle.def : awayClub.def,
      };

  const homeBakedMgrAtt = homeUserCtx?.ratings.managerAttBonus ?? 0;
  const homeBakedMgrMid = homeUserCtx?.ratings.managerMidBonus ?? 0;
  const homeBakedMgrDef = homeUserCtx?.ratings.managerDefBonus ?? 0;
  const awayBakedMgrAtt = awayUserCtx?.ratings.managerAttBonus ?? 0;
  const awayBakedMgrMid = awayUserCtx?.ratings.managerMidBonus ?? 0;
  const awayBakedMgrDef = awayUserCtx?.ratings.managerDefBonus ?? 0;

  const homeBakedStaffAtt = homeUserCtx?.ratings.staffAttBonus ?? 0;
  const homeBakedStaffMid = homeUserCtx?.ratings.staffMidBonus ?? 0;
  const homeBakedStaffDef = homeUserCtx?.ratings.staffDefBonus ?? 0;
  const awayBakedStaffAtt = awayUserCtx?.ratings.staffAttBonus ?? 0;
  const awayBakedStaffMid = awayUserCtx?.ratings.staffMidBonus ?? 0;
  const awayBakedStaffDef = awayUserCtx?.ratings.staffDefBonus ?? 0;

  const homeAvgOvr =
    ((homeBase.att - homeBakedMgrAtt - homeBakedStaffAtt) +
      (homeBase.mid - homeBakedMgrMid - homeBakedStaffMid) +
      (homeBase.def - homeBakedMgrDef - homeBakedStaffDef)) /
    3;
  const awayAvgOvr =
    ((awayBase.att - awayBakedMgrAtt - awayBakedStaffAtt) +
      (awayBase.mid - awayBakedMgrMid - awayBakedStaffMid) +
      (awayBase.def - awayBakedMgrDef - awayBakedStaffDef)) /
    3;

  // Unified v5.0 Tactical Matchup Engine (Manager + Formation + Tactic + Full XI Sub-Attributes & Styles + v12.13 Player Roles)
  const hasFullRosters = effectiveHomeRoster.length >= 11 && effectiveAwayRoster.length >= 11;

  // v12.41.0: the opposing manager fields its own individual roles + focal point vs a human side
  const isHumanVsAi = homeIsHuman !== awayIsHuman;
  const homeAiPlan: AiPlayerTacticsPlan | null =
    isHumanVsAi && !homeIsHuman && homeManager && hasFullRosters
      ? buildAiPlayerTacticsConfig({
          starters: effectiveHomeRoster.slice(0, 11),
          formation: homeFormation,
          tactic: homeTactic,
          managerOvr: homeManager.ovr,
          managerTraitId: homeManager.traitId ?? null,
        })
      : null;
  const awayAiPlan: AiPlayerTacticsPlan | null =
    isHumanVsAi && !awayIsHuman && awayManager && hasFullRosters
      ? buildAiPlayerTacticsConfig({
          starters: effectiveAwayRoster.slice(0, 11),
          formation: awayFormation,
          tactic: awayTactic,
          managerOvr: awayManager.ovr,
          managerTraitId: awayManager.traitId ?? null,
        })
      : null;
  // v12.41.0: 4+ straight matches with the same focal player → an 82+ opposing manager reads it
  const homeFocalRead =
    homeUserCtx && awayManager
      ? evaluateFocalPointStreakRead({
          history: homeUserCtx.tacticalHistory,
          focalPlayerId: homeUserCtx.playerTactics?.focalPoint?.playerId,
          opponentManagerOvr: awayManager.ovr,
        })
      : null;
  const awayFocalRead =
    awayUserCtx && homeManager
      ? evaluateFocalPointStreakRead({
          history: awayUserCtx.tacticalHistory,
          focalPlayerId: awayUserCtx.playerTactics?.focalPoint?.playerId,
          opponentManagerOvr: homeManager.ovr,
        })
      : null;
  const unifiedMatchup: UnifiedTacticalMatchup | null = hasFullRosters
    ? evaluateUnifiedTacticalMatchup(
        {
          starters: effectiveHomeRoster.slice(0, 11),
          formation: homeFormation,
          tactic: homeTactic,
          managerTraitId: homeUserCtx ? (homeUserCtx.managerTraitId ?? null) : (homeManager?.traitId ?? null),
          managerOvr: homeIsHuman ? 86 : (homeManager?.ovr ?? 80),
          playerTactics: homeUserCtx?.playerTactics ?? homeAiPlan?.config ?? null,
          roleFamiliarity: homeUserCtx?.roleFamiliarity ?? homeAiPlan?.roleFamiliarity ?? null,
          focalReadCutPct: homeFocalRead?.cutPct ?? 0,
          roleImpactScale: homeAiPlan ? homeAiPlan.roleImpactScale : 1,
          commandTactical: homeUserCtx
            ? resolveManagerCommandProfile({ traitId: homeUserCtx.managerTraitId, staffCoachId: homeUserCtx.staffCoachId }).tactical
            : undefined,
        },
        {
          starters: effectiveAwayRoster.slice(0, 11),
          formation: awayFormation,
          tactic: awayTactic,
          managerTraitId: awayUserCtx ? (awayUserCtx.managerTraitId ?? null) : (awayManager?.traitId ?? null),
          managerOvr: awayIsHuman ? 86 : (awayManager?.ovr ?? 80),
          playerTactics: awayUserCtx?.playerTactics ?? awayAiPlan?.config ?? null,
          roleFamiliarity: awayUserCtx?.roleFamiliarity ?? awayAiPlan?.roleFamiliarity ?? null,
          focalReadCutPct: awayFocalRead?.cutPct ?? 0,
          roleImpactScale: awayAiPlan ? awayAiPlan.roleImpactScale : 1,
          commandTactical: awayUserCtx
            ? resolveManagerCommandProfile({ traitId: awayUserCtx.managerTraitId, staffCoachId: awayUserCtx.staffCoachId }).tactical
            : undefined,
        },
      )
    : null;

  // Fallback for synthetic roster-less unit tests
  const fallbackTacticHome = !unifiedMatchup
    ? evaluateTacticMatchup(homeTactic, awayTactic).delta +
      evaluateFormationMatchup(homeFormation, awayFormation).delta
    : 0;
  const fallbackPossHome = !unifiedMatchup
    ? evaluateFormationMatchup(homeFormation, awayFormation).possessionDelta
    : 0;

  const homeSubsCount = homeUserCtx
    ? Math.max(homeUserCtx.halftimeSubsMade ?? 0, homeUserCtx.liveSubs?.length ?? 0)
    : 0;
  const awaySubsCount = awayUserCtx
    ? Math.max(awayUserCtx.halftimeSubsMade ?? 0, awayUserCtx.liveSubs?.length ?? 0)
    : 0;

  const homeHumanTraitMod = homeUserCtx
    ? computeManagerTraitModifiers({
        traitId: homeUserCtx.managerTraitId,
        starters: homeUserCtx.starters,
        userTactic: homeUserCtx.tactic,
        userAvgOvr: homeAvgOvr,
        oppAvgOvr: awayAvgOvr,
        opponentRank: homeUserCtx.opponentRank,
        isBigKnockout: homeUserCtx.isBigKnockout,
        halftimeAdjusted: homeUserCtx.halftimeAdjusted,
        halftimeSubsMade: homeSubsCount,
        isSecondHalf,
        trailingAtHalftime: isSecondHalf && scoreDiffHome < 0,
        isFullMatchQuickSim,
      })
    : null;

  const awayHumanTraitMod = awayUserCtx
    ? computeManagerTraitModifiers({
        traitId: awayUserCtx.managerTraitId,
        starters: awayUserCtx.starters,
        userTactic: awayUserCtx.tactic,
        userAvgOvr: awayAvgOvr,
        oppAvgOvr: homeAvgOvr,
        opponentRank: awayUserCtx.opponentRank,
        isBigKnockout: awayUserCtx.isBigKnockout,
        halftimeAdjusted: awayUserCtx.halftimeAdjusted,
        halftimeSubsMade: awaySubsCount,
        isSecondHalf,
        trailingAtHalftime: isSecondHalf && scoreDiffHome > 0,
        isFullMatchQuickSim,
      })
    : null;

  // v12.41.0: opposing manager trait damping by manager OVR on a convex curve (was 24%..58% linear)
  // v12.43.0: 42%..85% → 42%..89% with a slightly earlier rise so OVR 80+ benches show their philosophy
  const computeAiTraitScale = resolveAiManagerTraitScale;

  const homeAiTraitMod =
    !homeIsHuman && homeManager && effectiveHomeRoster.length > 0
      ? computeManagerTraitModifiers({
          traitId: homeManager.traitId,
          starters: effectiveHomeRoster.slice(0, 11),
          userTactic: homeTactic,
          userAvgOvr: homeAvgOvr,
          oppAvgOvr: awayAvgOvr,
          halftimeAdjusted: isAwayUser && aiHalftimeAdjusted,
          isSecondHalf,
          trailingAtHalftime: isSecondHalf && scoreDiffHome < 0,
          isFullMatchQuickSim,
        })
      : null;
  const awayAiTraitMod =
    !awayIsHuman && awayManager && effectiveAwayRoster.length > 0
      ? computeManagerTraitModifiers({
          traitId: awayManager.traitId,
          starters: effectiveAwayRoster.slice(0, 11),
          userTactic: awayTactic,
          userAvgOvr: awayAvgOvr,
          oppAvgOvr: homeAvgOvr,
          halftimeAdjusted: isHomeUser && aiHalftimeAdjusted,
          isSecondHalf,
          trailingAtHalftime: isSecondHalf && scoreDiffHome > 0,
          isFullMatchQuickSim,
        })
      : null;

  const homeAiScale = homeManager ? computeAiTraitScale(homeManager.ovr) : 0;
  const awayAiScale = awayManager ? computeAiTraitScale(awayManager.ovr) : 0;
  const homeIsHist = homeClub.id.startsWith('hist-');
  const awayIsHist = awayClub.id.startsWith('hist-');

  // Legacy pre-match gambits removed in v12.22.0 (always zero modifiers)
  const homeGambitMods = computeGambitMatchModifiers({
    gambit: null,
    isSecondHalf,
    isFullMatchQuickSim,
  });
  const awayGambitMods = computeGambitMatchModifiers({
    gambit: null,
    isSecondHalf,
    isFullMatchQuickSim,
  });

  // Stamina impact relative to baseline fatigue (computed symmetrically for both human players in PvP)
  const computeHumanStaminaMod = (
    ctx: UserMatchContext | undefined,
    oppClubForBaseline: Club,
    entryMap: Record<string, number>,
    extraDrainPct: number,
  ) => {
    if (!ctx || ctx.starters.length === 0) return null;
    const oppRawAvg = (oppClubForBaseline.att + oppClubForBaseline.mid + oppClubForBaseline.def) / 3;
    const roleStaminaMults = ctx.playerTactics
      ? buildRoleStaminaMultMap(ctx.playerTactics)
      : undefined;
    const impact = computeLineupStaminaImpact({
      starters: ctx.starters,
      formation: ctx.formation,
      tactic: ctx.tactic,
      minute: evalMinute,
      enteredAtMinute: entryMap,
      managerTraitId: ctx.managerTraitId,
      staffCoachId: ctx.staffCoachId,
      tempoMode: ctx.touchlineDirectives?.tempo ?? 'balanced',
      manMarkMarkerId: ctx.touchlineDirectives?.manMark?.markerPlayerId ?? null,
      touchlineTimeline: ctx.touchlineTimeline,
      staminaSnapshotByPlayerId: ctx.staminaSnapshotByPlayerId,
      staminaSnapshotMinute: ctx.staminaSnapshotMinute,
      roleStaminaMultByPlayerId: roleStaminaMults,
      extraStaminaDrainPct: extraDrainPct,
      teamStyleStaminaMult: resolveTeamStyleStaminaMultFor(ctx.tactic, ctx.teamStyle),
    });
    const aiBaseline =
      evalMinute >= 60 ? (oppRawAvg >= 85 ? -0.75 : -0.95) : -0.15;
    return {
      attDelta: clamp((impact.attDelta - aiBaseline) * 0.65, -4.2, 2.4),
      midDelta: clamp((impact.midDelta - aiBaseline) * 0.65, -4.2, 2.4),
      defDelta: clamp((impact.defDelta - aiBaseline) * 0.65, -4.2, 2.4),
      freshSubXgBonus: isSecondHalf
        ? impact.freshSubXgBonus
        : isFullMatchQuickSim
          ? impact.freshSubXgBonus * 0.5
          : 0,
      oppXgFatigueLeak:
        impact.avgStaminaPct < 48
          ? 0.22
          : impact.avgStaminaPct < 58
            ? 0.1
            : 0,
    };
  };

  const homeEntryMap = isHomeUser ? enteredAtMinute : opponentEnteredAtMinute;
  const awayEntryMap = isAwayUser ? enteredAtMinute : opponentEnteredAtMinute;
  const homeStaminaMod = computeHumanStaminaMod(
    homeUserCtx,
    awayClub,
    homeEntryMap,
    homeGambitMods.userExtraStaminaDrainPct,
  );
  const awayStaminaMod = computeHumanStaminaMod(
    awayUserCtx,
    homeClub,
    awayEntryMap,
    awayGambitMods.userExtraStaminaDrainPct,
  );

  // Halftime tactical adaptation boost in 2nd half + v9.0 Tactical Mastery staff coach (+18% tactical zone advantage)
  const homeMasteryMult =
    homeUserCtx?.staffCoachId === 'sys_tactical_mastery'
      ? STAFF_COACH_TACTIC_MATCHUP_MULT
      : 1.0;
  const awayMasteryMult =
    awayUserCtx?.staffCoachId === 'sys_tactical_mastery'
      ? STAFF_COACH_TACTIC_MATCHUP_MULT
      : 1.0;

  const homeHtSwingMult =
    (isSecondHalf && homeUserCtx?.halftimeAdjusted
      ? 1.25 * (homeHumanTraitMod?.halftimeTacticMultiplier ?? 1.0)
      : !homeIsHuman && isAwayUser && isSecondHalf && aiHalftimeAdjusted
        ? resolveAiHalftimeSwingMult(homeManager?.ovr ?? 80)
        : 1.0) * homeMasteryMult;
  const awayHtSwingMult =
    (isSecondHalf && awayUserCtx?.halftimeAdjusted
      ? 1.25 * (awayHumanTraitMod?.halftimeTacticMultiplier ?? 1.0)
      : !awayIsHuman && isHomeUser && isSecondHalf && aiHalftimeAdjusted
        ? resolveAiHalftimeSwingMult(awayManager?.ovr ?? 80)
        : 1.0) * awayMasteryMult;

  const homeAttTac = unifiedMatchup
    ? unifiedMatchup.attDelta * 0.78 * (unifiedMatchup.attDelta > 0 ? homeHtSwingMult : 1.0)
    : fallbackTacticHome * (fallbackTacticHome > 0 ? homeHtSwingMult : 1.0);
  const homeMidTac = unifiedMatchup
    ? unifiedMatchup.midDelta * 0.78 * (unifiedMatchup.midDelta > 0 ? homeHtSwingMult : 1.0)
    : fallbackTacticHome * (fallbackTacticHome > 0 ? homeHtSwingMult : 1.0);
  const homeDefTac = unifiedMatchup
    ? unifiedMatchup.defDelta * 0.78 * (unifiedMatchup.defDelta > 0 ? homeHtSwingMult : 1.0)
    : fallbackTacticHome * (fallbackTacticHome > 0 ? homeHtSwingMult : 1.0);

  const awayAttTac = unifiedMatchup
    ? -unifiedMatchup.attDelta * 0.78 * (-unifiedMatchup.attDelta > 0 ? awayHtSwingMult : 1.0)
    : -fallbackTacticHome * (-fallbackTacticHome > 0 ? awayHtSwingMult : 1.0);
  const awayMidTac = unifiedMatchup
    ? -unifiedMatchup.midDelta * 0.78 * (-unifiedMatchup.midDelta > 0 ? awayHtSwingMult : 1.0)
    : -fallbackTacticHome * (-fallbackTacticHome > 0 ? awayHtSwingMult : 1.0);
  const awayDefTac = unifiedMatchup
    ? -unifiedMatchup.defDelta * 0.78 * (-unifiedMatchup.defDelta > 0 ? awayHtSwingMult : 1.0)
    : -fallbackTacticHome * (-fallbackTacticHome > 0 ? awayHtSwingMult : 1.0);

  // Second-half score-state urgency (trailing team pushes harder; leading team defends deeper)
  // v12.79 the late chase (trailing, the rest centred at 75'+): the push scales by the manager's motivation
  const homeLateChase = resolveLateChaseDrive(
    homeUserCtx ? resolveManagerCommandProfile({ traitId: homeUserCtx.managerTraitId, staffCoachId: homeUserCtx.staffCoachId }) : null,
    evalMinute,
    isSecondHalf && scoreDiffHome < 0,
  );
  const awayLateChase = resolveLateChaseDrive(
    awayUserCtx ? resolveManagerCommandProfile({ traitId: awayUserCtx.managerTraitId, staffCoachId: awayUserCtx.staffCoachId }) : null,
    evalMinute,
    isSecondHalf && scoreDiffHome > 0,
  );
  const homeSecondHalfAttUrgency = isSecondHalf && scoreDiffHome < 0 ? 0.35 * homeLateChase : 0;
  const homeSecondHalfDefUrgency = isSecondHalf && scoreDiffHome > 0 ? 0.3 : 0;
  const awaySecondHalfAttUrgency = isSecondHalf && scoreDiffHome > 0 ? 0.35 * awayLateChase : 0;
  const awaySecondHalfDefUrgency = isSecondHalf && scoreDiffHome < 0 ? 0.3 : 0;

  const homeSubMod =
    effectiveHomeRoster.length > 0 && effectiveAwayRoster.length > 0
      ? computeTeamSubAttributeModifier({
          attackingRoster: effectiveHomeRoster,
          defendingRoster: effectiveAwayRoster,
          tactic: homeTactic,
          formation: homeFormation,
        })
      : { xgDelta: 0, possessionDelta: 0 };
  const awaySubMod =
    effectiveHomeRoster.length > 0 && effectiveAwayRoster.length > 0
      ? computeTeamSubAttributeModifier({
          attackingRoster: effectiveAwayRoster,
          defendingRoster: effectiveHomeRoster,
          tactic: awayTactic,
          formation: awayFormation,
        })
      : { xgDelta: 0, possessionDelta: 0 };

  // Zero-double-count net manager A/M/D deltas (subtracting anything already baked into ratings/HOF club ratings)
  const homeHumanAttDelta = homeHumanTraitMod
    ? homeHumanTraitMod.attDelta - homeBakedMgrAtt
    : 0;
  const homeHumanMidDelta = homeHumanTraitMod
    ? homeHumanTraitMod.midDelta - homeBakedMgrMid
    : 0;
  const homeHumanDefDelta = homeHumanTraitMod
    ? homeHumanTraitMod.defDelta - homeBakedMgrDef
    : 0;

  const awayHumanAttDelta = awayHumanTraitMod
    ? awayHumanTraitMod.attDelta - awayBakedMgrAtt
    : 0;
  const awayHumanMidDelta = awayHumanTraitMod
    ? awayHumanTraitMod.midDelta - awayBakedMgrMid
    : 0;
  const awayHumanDefDelta = awayHumanTraitMod
    ? awayHumanTraitMod.defDelta - awayBakedMgrDef
    : 0;

  const homeAiAttDelta =
    !homeIsHuman && homeAiTraitMod
      ? (homeIsHist ? homeAiTraitMod.situationalAttDelta : homeAiTraitMod.attDelta) * homeAiScale
      : 0;
  const homeAiMidDelta =
    !homeIsHuman && homeAiTraitMod
      ? (homeIsHist ? homeAiTraitMod.situationalMidDelta : homeAiTraitMod.midDelta) * homeAiScale
      : 0;
  const homeAiDefDelta =
    !homeIsHuman && homeAiTraitMod
      ? (homeIsHist ? homeAiTraitMod.situationalDefDelta : homeAiTraitMod.defDelta) * homeAiScale
      : 0;

  const awayAiAttDelta =
    !awayIsHuman && awayAiTraitMod
      ? (awayIsHist ? awayAiTraitMod.situationalAttDelta : awayAiTraitMod.attDelta) * awayAiScale
      : 0;
  const awayAiMidDelta =
    !awayIsHuman && awayAiTraitMod
      ? (awayIsHist ? awayAiTraitMod.situationalMidDelta : awayAiTraitMod.midDelta) * awayAiScale
      : 0;
  const awayAiDefDelta =
    !awayIsHuman && awayAiTraitMod
      ? (awayIsHist ? awayAiTraitMod.situationalDefDelta : awayAiTraitMod.defDelta) * awayAiScale
      : 0;

  // Pre-match AI tactical adaptation pattern-read penalties (values are <= 0) against repeated human tactics
  const homeAdaptAttPenalty = awayPreMatchCounter?.userAttPenalty ?? 0;
  const homeAdaptMidPenalty = awayPreMatchCounter?.userMidPenalty ?? 0;
  const homeAdaptDefPenalty = awayPreMatchCounter?.userDefPenalty ?? 0;
  const awayAdaptAttPenalty = homePreMatchCounter?.userAttPenalty ?? 0;
  const awayAdaptMidPenalty = homePreMatchCounter?.userMidPenalty ?? 0;
  const awayAdaptDefPenalty = homePreMatchCounter?.userDefPenalty ?? 0;

  const homeMatchupAdaptDelta =
    (homePreMatchCounter ? homePreMatchCounter.matchupOvrPenalty : 0) -
    (awayPreMatchCounter ? awayPreMatchCounter.matchupOvrPenalty : 0);

  // v10.3.0 Live Manager Touchline Directives (Tempo 3-step switch + 1v1 Ace Man-Marking)
  const homeTouchline = evaluateLiveTouchlineImpact({
    directives: homeUserCtx?.touchlineDirectives,
    userRoster: effectiveHomeRoster,
    oppRoster: effectiveAwayRoster,
    evalMinute,
    command: homeUserCtx
      ? resolveManagerCommandProfile({ traitId: homeUserCtx.managerTraitId, staffCoachId: homeUserCtx.staffCoachId })
      : null,
    moraleAverage: homeUserCtx?.liveMoraleAverage,
    fromMinute: homeUserCtx?.liveFromMinute,
  });
  const awayTouchline = evaluateLiveTouchlineImpact({
    directives: awayUserCtx?.touchlineDirectives,
    userRoster: effectiveAwayRoster,
    oppRoster: effectiveHomeRoster,
    evalMinute,
    command: awayUserCtx
      ? resolveManagerCommandProfile({ traitId: awayUserCtx.managerTraitId, staffCoachId: awayUserCtx.staffCoachId })
      : null,
    moraleAverage: awayUserCtx?.liveMoraleAverage,
    fromMinute: awayUserCtx?.liveFromMinute,
  });

  // v12.60.0 team style (세부 전술): continuous trade-offs read from both squads' attributes, zero on
  // a tactic's preset. A club side's own colour (manager / squad accent) is read only in a match with
  // a human side, and only through how the human's style plays against it (its high line against the
  // human's direct ball, its press against a short build-up): a club gets no style edge of its own, so
  // with the human on a preset every result is exactly as before.
  const styleInPlay = homeIsHuman || awayIsHuman;
  const homeStyleTweaks: TeamStyleTweaks | null = !styleInPlay
    ? null
    : homeUserCtx
      ? (homeUserCtx.teamStyle ?? null)
      : buildAiTeamStyleTweaks({
          clubId: homeClub.id,
          tactic: homeTactic,
          manager: homeManager,
          roster: homeRoster.slice(0, 11),
        });
  const awayStyleTweaks: TeamStyleTweaks | null = !styleInPlay
    ? null
    : awayUserCtx
      ? (awayUserCtx.teamStyle ?? null)
      : buildAiTeamStyleTweaks({
          clubId: awayClub.id,
          tactic: awayTactic,
          manager: awayManager,
          roster: awayRoster.slice(0, 11),
        });
  const resolveSideStyle = (
    tactic: TacticId,
    tweaks: TeamStyleTweaks | null,
    roster: Player[],
    oppTactic: TacticId,
    oppTweaks: TeamStyleTweaks | null,
    oppRoster: Player[],
    isHumanSide: boolean,
  ): TeamStyleMatchImpact => {
    if (!styleInPlay || !isHumanSide) return { ...ZERO_STYLE_IMPACT };
    const shift = resolveTeamStyleShift(tactic, tweaks);
    if (isZeroStyleShift(shift)) return { ...ZERO_STYLE_IMPACT };
    return evaluateTeamStyleMatchImpact({
      shift,
      squad: readSquadForStyle(roster.slice(0, 11)),
      oppLevels: resolveTeamStyleLevels(oppTactic, oppTweaks),
      oppSquad: readSquadForStyle(oppRoster.slice(0, 11)),
    });
  };
  const homeStyle = resolveSideStyle(
    homeTactic,
    homeStyleTweaks,
    homeRoster,
    awayTactic,
    awayStyleTweaks,
    awayRoster,
    homeIsHuman,
  );
  const awayStyle = resolveSideStyle(
    awayTactic,
    awayStyleTweaks,
    awayRoster,
    homeTactic,
    homeStyleTweaks,
    homeRoster,
    awayIsHuman,
  );

  // v12.41.0: an 83+ opposing manager man-marks the human focal point (tradeoff: own shape / marker fatigue)
  const homeAiAceMark: AiAceMarkPlan | null =
    homeIsHuman !== awayIsHuman && homeUserCtx && awayManager
      ? resolveAiAceMark({
          managerOvr: awayManager.ovr,
          userPlayerTactics: homeUserCtx.playerTactics,
          userStarters: effectiveHomeRoster.slice(0, 11),
          isSecondHalf,
        })
      : null;
  const awayAiAceMark: AiAceMarkPlan | null =
    homeIsHuman !== awayIsHuman && awayUserCtx && homeManager
      ? resolveAiAceMark({
          managerOvr: homeManager.ovr,
          userPlayerTactics: awayUserCtx.playerTactics,
          userStarters: effectiveAwayRoster.slice(0, 11),
          isSecondHalf,
        })
      : null;

  // v12.15.0: Pre-match `mark_ace` gambit suppresses opponent's highest-OVR starter (-3 effective influence)
  const homeGambitMarkedAce =
    homeGambitMods.markOpponentAceOvrPenalty > 0
      ? findOpponentAceStarter(effectiveAwayRoster)
      : null;
  const awayGambitMarkedAce =
    awayGambitMods.markOpponentAceOvrPenalty > 0
      ? findOpponentAceStarter(effectiveHomeRoster)
      : null;
  const homeGambitAceSuppressAtt = homeGambitMarkedAce ? -0.45 : 0;
  const awayGambitAceSuppressAtt = awayGambitMarkedAce ? -0.45 : 0;

  const home: EffectiveTeamStrength = {
    att:
      homeBase.att +
      homeAttTac +
      homeSecondHalfAttUrgency +
      (homeIndiv ? homeIndiv.attDelta * 0.35 : 0) +
      homeHumanAttDelta +
      homeAiAttDelta +
      (homeStaminaMod ? homeStaminaMod.attDelta : 0) +
      homeAdaptAttPenalty +
      homeTouchline.attDelta +
      homeStyle.attDelta +
      homeGambitMods.userAttDelta +
      awayGambitAceSuppressAtt,
    mid:
      homeBase.mid +
      homeMidTac +
      (homeIndiv ? homeIndiv.midDelta * 0.35 : 0) +
      homeHumanMidDelta +
      homeAiMidDelta +
      (homeStaminaMod ? homeStaminaMod.midDelta : 0) +
      homeAdaptMidPenalty +
      homeTouchline.midDelta +
      homeStyle.midDelta +
      homeGambitMods.userMidDelta,
    def:
      homeBase.def +
      homeDefTac +
      homeSecondHalfDefUrgency +
      (homeIndiv ? homeIndiv.defDelta * 0.35 : 0) +
      homeHumanDefDelta +
      homeAiDefDelta +
      (homeStaminaMod ? homeStaminaMod.defDelta : 0) +
      homeAdaptDefPenalty +
      homeTouchline.defDelta +
      homeStyle.defDelta +
      homeGambitMods.userDefDelta +
      (awayAiAceMark ? awayAiAceMark.markerDefDelta : 0),
    tacticBonus:
      Math.round(
        ((unifiedMatchup ? unifiedMatchup.netOvrEquivalent : fallbackTacticHome) +
          homeMatchupAdaptDelta) *
          10,
      ) / 10,
    xgBonus:
      (homeHumanTraitMod ? homeHumanTraitMod.xgBonus : 0) +
      (!homeIsHuman && homeAiTraitMod ? homeAiTraitMod.xgBonus * homeAiScale : 0) +
      (homeStaminaMod ? homeStaminaMod.freshSubXgBonus : 0) +
      (awayStaminaMod ? awayStaminaMod.oppXgFatigueLeak : 0) +
      (unifiedMatchup ? unifiedMatchup.xgBonus : 0) +
      homeSubMod.xgDelta +
      computeSetPieceTakerXgDelta(
        effectiveHomeRoster,
        homeUserCtx?.playerTactics?.setPieceTakers,
      ) +
      (homePreMatchCounter ? homePreMatchCounter.aiXgBonus : 0) -
      (awayPreMatchCounter ? awayPreMatchCounter.userXgPenalty : 0) +
      homeTouchline.xgBonus +
      homeStyle.xgBonus +
      homeGambitMods.userXgBonus +
      homeIqNudge.xgBonus -
      (homeAiAceMark ? homeAiAceMark.xgPenalty : 0),
    oppXgPenalty:
      homeIqNudge.oppXgPenalty +
      (homeHumanTraitMod ? homeHumanTraitMod.oppXgPenalty : 0) +
      (!homeIsHuman && homeAiTraitMod ? homeAiTraitMod.oppXgPenalty * homeAiScale : 0) +
      (unifiedMatchup ? unifiedMatchup.oppXgPenalty : 0) +
      (homeIndiv ? homeIndiv.gkSaveMod * 0.28 : 0) +
      (homePreMatchCounter ? homePreMatchCounter.aiOppXgPenalty : 0) +
      homeTouchline.oppXgPenalty +
      homeStyle.oppXgPenalty +
      homeGambitMods.userOppXgPenalty,
    possessionBonus:
      (homeHumanTraitMod ? homeHumanTraitMod.possessionBonus : 0) +
      (!homeIsHuman && homeAiTraitMod ? homeAiTraitMod.possessionBonus * homeAiScale : 0) +
      homeSubMod.possessionDelta +
      (homePreMatchCounter ? homePreMatchCounter.possessionPenalty * 0.5 : 0) -
      (awayPreMatchCounter ? awayPreMatchCounter.possessionPenalty * 0.5 : 0) +
      homeTouchline.possessionBonus +
      homeStyle.possessionBonus +
      homeGambitMods.userPossessionDelta,
  };

  const away: EffectiveTeamStrength = {
    att:
      awayBase.att +
      awayAttTac +
      awaySecondHalfAttUrgency +
      (awayIndiv ? awayIndiv.attDelta * 0.35 : 0) +
      awayHumanAttDelta +
      awayAiAttDelta +
      (awayStaminaMod ? awayStaminaMod.attDelta : 0) +
      awayAdaptAttPenalty +
      awayTouchline.attDelta +
      awayStyle.attDelta +
      awayGambitMods.userAttDelta +
      homeGambitAceSuppressAtt,
    mid:
      awayBase.mid +
      awayMidTac +
      (awayIndiv ? awayIndiv.midDelta * 0.35 : 0) +
      awayHumanMidDelta +
      awayAiMidDelta +
      (awayStaminaMod ? awayStaminaMod.midDelta : 0) +
      awayAdaptMidPenalty +
      awayTouchline.midDelta +
      awayStyle.midDelta +
      awayGambitMods.userMidDelta,
    def:
      awayBase.def +
      awayDefTac +
      awaySecondHalfDefUrgency +
      (awayIndiv ? awayIndiv.defDelta * 0.35 : 0) +
      awayHumanDefDelta +
      awayAiDefDelta +
      (awayStaminaMod ? awayStaminaMod.defDelta : 0) +
      awayAdaptDefPenalty +
      awayTouchline.defDelta +
      awayStyle.defDelta +
      awayGambitMods.userDefDelta +
      (homeAiAceMark ? homeAiAceMark.markerDefDelta : 0),
    tacticBonus:
      Math.round(
        (-(unifiedMatchup ? unifiedMatchup.netOvrEquivalent : fallbackTacticHome) -
          homeMatchupAdaptDelta) *
          10,
      ) / 10,
    xgBonus:
      (awayHumanTraitMod ? awayHumanTraitMod.xgBonus : 0) +
      (!awayIsHuman && awayAiTraitMod ? awayAiTraitMod.xgBonus * awayAiScale : 0) +
      (awayStaminaMod ? awayStaminaMod.freshSubXgBonus : 0) +
      (homeStaminaMod ? homeStaminaMod.oppXgFatigueLeak : 0) +
      (unifiedMatchup ? unifiedMatchup.awayXgBonus : 0) +
      awaySubMod.xgDelta +
      computeSetPieceTakerXgDelta(
        effectiveAwayRoster,
        awayUserCtx?.playerTactics?.setPieceTakers,
      ) +
      (awayPreMatchCounter ? awayPreMatchCounter.aiXgBonus : 0) -
      (homePreMatchCounter ? homePreMatchCounter.userXgPenalty : 0) +
      awayTouchline.xgBonus +
      awayStyle.xgBonus +
      awayGambitMods.userXgBonus +
      awayIqNudge.xgBonus -
      (awayAiAceMark ? awayAiAceMark.xgPenalty : 0),
    oppXgPenalty:
      awayIqNudge.oppXgPenalty +
      (awayHumanTraitMod ? awayHumanTraitMod.oppXgPenalty : 0) +
      (!awayIsHuman && awayAiTraitMod ? awayAiTraitMod.oppXgPenalty * awayAiScale : 0) +
      (unifiedMatchup ? unifiedMatchup.awayOppXgPenalty : 0) +
      (awayIndiv ? awayIndiv.gkSaveMod * 0.28 : 0) +
      (awayPreMatchCounter ? awayPreMatchCounter.aiOppXgPenalty : 0) +
      awayTouchline.oppXgPenalty +
      awayStyle.oppXgPenalty +
      awayGambitMods.userOppXgPenalty,
    possessionBonus:
      (awayHumanTraitMod ? awayHumanTraitMod.possessionBonus : 0) +
      (!awayIsHuman && awayAiTraitMod ? awayAiTraitMod.possessionBonus * awayAiScale : 0) +
      awaySubMod.possessionDelta +
      (awayPreMatchCounter ? awayPreMatchCounter.possessionPenalty * 0.5 : 0) -
      (homePreMatchCounter ? homePreMatchCounter.possessionPenalty * 0.5 : 0) +
      awayTouchline.possessionBonus +
      awayStyle.possessionBonus +
      awayGambitMods.userPossessionDelta,
  };

  const rawPossEdge =
    0.5 +
    (home.mid - away.mid) * 0.85 +
    (unifiedMatchup
      ? unifiedMatchup.possessionDelta
      : (TACTICS[homeTactic].possessionMod - TACTICS[awayTactic].possessionMod) +
        fallbackPossHome) +
    (home.possessionBonus - away.possessionBonus);
  const homePossession = computeRealisticPossession(rawPossEdge);

  let aiPreMatchCounter: AiPreMatchCounterInfo | null = null;
  if (!isSecondHalf) {
    if (awayPreMatchCounter?.overrideAiTactic && awayManager) {
      const orig = awayClub.defaultTactic;
      const applied = awayPreMatchCounter.overrideAiTactic;
      const timing = awayPreMatchCounter.counterTiming ?? 'kickoff';
      const min = awayPreMatchCounter.counterMinute ?? 0;
      const timingPhrase =
        timing === 'first_half' && min > 0
          ? `전반 ${min}' 전술 변경`
          : '예상과 다른 전술로 시작';
      aiPreMatchCounter = {
        managerName: awayManager.name,
        managerOvr: awayManager.ovr,
        originalTactic: orig,
        appliedTactic: applied,
        timing,
        minute: min,
        exposureScore: awayPreMatchCounter.exposureScore,
        responseLevelLabel:
          awayPreMatchCounter.responseLevelLabel === '없음'
            ? '맞춤 대응'
            : awayPreMatchCounter.responseLevelLabel,
        headline: `상대가 전술을 읽었습니다 · ${formatManagerTitle(awayManager.name)}, ${timingPhrase} (${TACTICS[orig]?.shortName ?? orig} → ${TACTICS[applied]?.shortName ?? applied})`,
      };
    } else if (homePreMatchCounter?.overrideAiTactic && homeManager) {
      const orig = homeClub.defaultTactic;
      const applied = homePreMatchCounter.overrideAiTactic;
      const timing = homePreMatchCounter.counterTiming ?? 'kickoff';
      const min = homePreMatchCounter.counterMinute ?? 0;
      const timingPhrase =
        timing === 'first_half' && min > 0
          ? `전반 ${min}' 전술 변경`
          : '예상과 다른 전술로 시작';
      aiPreMatchCounter = {
        managerName: homeManager.name,
        managerOvr: homeManager.ovr,
        originalTactic: orig,
        appliedTactic: applied,
        timing,
        minute: min,
        exposureScore: homePreMatchCounter.exposureScore,
        responseLevelLabel:
          homePreMatchCounter.responseLevelLabel === '없음'
            ? '맞춤 대응'
            : homePreMatchCounter.responseLevelLabel,
        headline: `상대가 전술을 읽었습니다 · ${formatManagerTitle(homeManager.name)}, ${timingPhrase} (${TACTICS[orig]?.shortName ?? orig} → ${TACTICS[applied]?.shortName ?? applied})`,
      };
    }
  }

  const applyPressureVolatilityToShares = (
    rawShares: Record<string, PlayerShareModifier> | undefined,
    ctx: UserMatchContext | undefined,
    starters: Player[],
    oppAvgOvrVal: number,
    matchupItems: import('./playerRoleTacticsEngine').PlayerRoleMatchupItem[] | undefined,
  ): Record<string, PlayerShareModifier> | undefined => {
    if (!rawShares || !ctx?.playerTactics || !matchupItems || matchupItems.length === 0) {
      return rawShares;
    }
    const next: Record<string, PlayerShareModifier> = { ...rawShares };
    const seen = new Set<string>();
    for (const item of matchupItems) {
      if (seen.has(item.playerId)) continue;
      seen.add(item.playerId);
      const p = starters.find((s) => s.id === item.playerId);
      if (!p) continue;
      const pressure = evaluateHighPressureRoleContext({
        player: p,
        suitabilityScore: item.suitability.score,
        starters,
        playerTactics: ctx.playerTactics,
        opponentAvgOvr: oppAvgOvrVal,
        opponentRank: ctx.opponentRank,
        competition: ctx.competition,
      });
      if (pressure.isHighPressureTest && next[item.playerId]) {
        next[item.playerId] = {
          ...next[item.playerId],
          ratingMod: Math.round((next[item.playerId].ratingMod - pressure.volatilityPenalty) * 100) / 100,
        };
      }
    }
    return next;
  };

  const homeShareModifiers = applyPressureVolatilityToShares(
    unifiedMatchup?.myRoleMatchup?.shareModifiers,
    homeUserCtx,
    effectiveHomeRoster.slice(0, 11),
    awayAvgOvr,
    unifiedMatchup?.myRoleMatchup?.playerMatchups,
  );
  const awayShareModifiers = applyPressureVolatilityToShares(
    unifiedMatchup?.oppRoleMatchup?.shareModifiers,
    awayUserCtx,
    effectiveAwayRoster.slice(0, 11),
    homeAvgOvr,
    unifiedMatchup?.oppRoleMatchup?.playerMatchups,
  );

  // v12.15.0: Apply mark_ace gambit rating/goal-share suppression (-3 effective influence) onto opponent ace
  const applyAceGambitSuppression = (
    shares: Record<string, PlayerShareModifier> | undefined,
    aceId: string | undefined,
    ovrPenalty: number,
    shareMult: number,
  ): Record<string, PlayerShareModifier> | undefined => {
    if (!aceId || ovrPenalty <= 0) return shares;
    const next: Record<string, PlayerShareModifier> = { ...shares };
    const existing = next[aceId] ?? {
      goalMult: 1,
      assistMult: 1,
      ratingMod: 0,
      routeGoalBonus: {},
      routeAssistBonus: {},
    };
    next[aceId] = {
      ...existing,
      goalMult: Math.round(existing.goalMult * shareMult * 100) / 100,
      assistMult: Math.round(existing.assistMult * Math.min(1, shareMult + 0.14) * 100) / 100,
      ratingMod: Math.round((existing.ratingMod - ovrPenalty * 0.16) * 100) / 100,
    };
    return next;
  };

  const finalHomeShareModifiers = applyAiAceMarkToShares(
    applyAceGambitSuppression(
      homeShareModifiers,
      awayGambitMarkedAce?.playerId,
      awayGambitMods.markOpponentAceOvrPenalty,
      awayGambitMods.markOpponentAceShareMult,
    ),
    homeAiAceMark,
  );
  const finalAwayShareModifiers = applyAiAceMarkToShares(
    applyAceGambitSuppression(
      awayShareModifiers,
      homeGambitMarkedAce?.playerId,
      homeGambitMods.markOpponentAceOvrPenalty,
      homeGambitMods.markOpponentAceShareMult,
    ),
    awayAiAceMark,
  );

  if (neutralVenue) home.neutralVenue = true;

  return {
    home,
    away,
    homeTactic,
    awayTactic,
    homeFormation,
    awayFormation,
    homePossession,
    rawPossEdge,
    unifiedMatchup,
    aiPreMatchCounter,
    awayMarkedTargetId:
      homeTouchline.markedTargetId ?? homeGambitMarkedAce?.playerId ?? null,
    awayMarkedTargetMult: homeTouchline.markedTargetId
      ? homeTouchline.markedTargetMult
      : homeGambitMarkedAce
        ? homeGambitMods.markOpponentAceShareMult
        : 1.0,
    homeMarkedTargetId:
      awayTouchline.markedTargetId ?? awayGambitMarkedAce?.playerId ?? null,
    homeMarkedTargetMult: awayTouchline.markedTargetId
      ? awayTouchline.markedTargetMult
      : awayGambitMarkedAce
        ? awayGambitMods.markOpponentAceShareMult
        : 1.0,
    homeShareModifiers: finalHomeShareModifiers,
    awayShareModifiers: finalAwayShareModifiers,
    homeSetPieceTakers: homeUserCtx?.playerTactics?.setPieceTakers ?? null,
    awaySetPieceTakers: awayUserCtx?.playerTactics?.setPieceTakers ?? null,
    homeShotVolumeMult: homeGambitMods.userShotVolumeMult,
    awayShotVolumeMult: awayGambitMods.userShotVolumeMult,
    homeYellowCardRiskBonus: homeGambitMods.userYellowCardRiskBonus,
    awayYellowCardRiskBonus: awayGambitMods.userYellowCardRiskBonus,
    userRoleTurningPoints: buildRoleCounterTurningPoints(
      isHomeUser
        ? unifiedMatchup?.myRoleMatchup
        : isAwayUser
          ? unifiedMatchup?.oppRoleMatchup
          : null,
    ),
  };
}

/** v12.40.0: 팀 IQ 엣지(선발 11명의 `iq − OVR` 평균) 상한 */
export const IQ_TEAM_EDGE_CAP = 4;
/** IQ 엣지 1점당 xG 가산 — 압박 파훼·연계 효율 */
export const IQ_XG_PER_POINT = 0.006;
/** IQ 엣지 1점당 상대 xG 감산 — 패스 길목 차단·커버 효율 */
export const IQ_BLOCK_PER_POINT = 0.004;
/** 후반(클러치) 구간 배수 */
export const IQ_CLUTCH_SECOND_HALF_MULT = 1.35;

/**
 * v12.40.0: 같은 OVR이라도 판단·침착(IQ)이 높은 선발진의 엣지(`−4..+4`).
 * OVR과 상관된 부분은 빼고 OVR 대비 잔차만 쓰므로 강팀 편향(승점 분포)을 키우지 않는다.
 */
export function computeTeamIqEdge(roster: readonly (Player | null | undefined)[]): number {
  let sum = 0;
  let n = 0;
  for (const p of roster.slice(0, 11)) {
    if (!p) continue;
    sum += getPlayerAttributes(p).iq - p.ovr;
    n += 1;
  }
  if (n === 0) return 0;
  return Math.max(-IQ_TEAM_EDGE_CAP, Math.min(IQ_TEAM_EDGE_CAP, sum / n));
}

/** v12.40.0: IQ 엣지 → 소폭 xG 가산/상대 xG 감산 (후반 ×1.35, 최대 약 ±0.03 xG) */
export function resolveIqMatchNudges(
  edge: number,
  isSecondHalf: boolean,
): { xgBonus: number; oppXgPenalty: number } {
  const mult = isSecondHalf ? IQ_CLUTCH_SECOND_HALF_MULT : 1;
  return {
    xgBonus: edge * IQ_XG_PER_POINT * mult,
    oppXgPenalty: edge * IQ_BLOCK_PER_POINT * mult,
  };
}

/**
 * Calibrated Exponential Poisson expected goals model:
 * - Rewards tailored tactical counters, playstyle matchups, and individual synergy OVR.
 * - Keeps title races competitive against organized AI giants and tough away grounds.
 * - Uses C1-smooth tail softening with zero hard upper/lower cutoff.
 */
export function computeExpectedGoals(
  home: EffectiveTeamStrength,
  away: EffectiveTeamStrength,
): { lambdaHome: number; lambdaAway: number } {
  const kAtt = 0.040;
  const kMid = 0.015;

  const homeExp =
    kAtt * (home.att - away.def) + kMid * (home.mid - away.mid);
  const awayExp =
    kAtt * (away.att - home.def) + kMid * (away.mid - home.mid);

  const baseHome = home.neutralVenue ? XG_BASE_NEUTRAL : XG_BASE_HOME;
  const baseAway = home.neutralVenue ? XG_BASE_NEUTRAL : XG_BASE_AWAY;
  const lambdaHome = softenExpectedGoals(
    baseHome * Math.exp(homeExp) + home.xgBonus - away.oppXgPenalty,
  );
  const lambdaAway = softenExpectedGoals(
    baseAway * Math.exp(awayExp) + away.xgBonus - home.oppXgPenalty,
  );

  return { lambdaHome, lambdaAway };
}

/**
 * Selects one of 10 authentic football attack/set-piece highlight patterns,
 * weighted by the attacking team's tactic, manager trait, and individual player stats/playstyles.
 */
export function pickHighlightPattern(params: {
  tactic: TacticId;
  roster: Player[];
  managerTraitId?: ManagerTraitId | null;
  allowPenalty?: boolean;
  rng: () => number;
}): HighlightPatternId {
  const {
    tactic,
    roster,
    managerTraitId = null,
    allowPenalty = true,
    rng,
  } = params;

  const weights: Record<HighlightPatternId, number> = {
    wing_cross_header: 15.5,
    cutback_finish: 13,
    through_ball_1v1: 14,
    cut_inside_curler: 15.5,
    corner_kick: 19.5,
    direct_free_kick: 9.0,
    high_press_counter: 12,
    u_buildup_switch: 13,
    rebound_finish: 11.5,
    // v12.51: about 9% of goals are penalties (top flights 8-10%; 10.2 gave ~5%)
    penalty_kick: allowPenalty ? 19 : 0,
  };

  // Tactic weighting
  switch (tactic) {
    case 'wingplay':
      weights.wing_cross_header *= 2.15;
      weights.cutback_finish *= 1.85;
      weights.u_buildup_switch *= 1.65;
      break;
    case 'counter':
      weights.through_ball_1v1 *= 2.1;
      weights.high_press_counter *= 1.9;
      weights.rebound_finish *= 1.25;
      break;
    case 'gegenpressing':
      weights.high_press_counter *= 2.35;
      weights.cutback_finish *= 1.3;
      weights.rebound_finish *= 1.35;
      break;
    case 'possession':
      weights.u_buildup_switch *= 1.95;
      weights.cutback_finish *= 1.5;
      weights.through_ball_1v1 *= 1.45;
      weights.cut_inside_curler *= 1.45;
      break;
    case 'balanced':
    default:
      weights.u_buildup_switch *= 1.2;
      break;
  }

  // Manager trait weighting (vividly reflects each manager's signature football in 2D highlights)
  if (managerTraitId === 'set_piece_master') {
    weights.corner_kick *= 2.8;
    weights.direct_free_kick *= 2.8;
  } else if (managerTraitId === 'wing_bomber') {
    weights.wing_cross_header *= 1.85;
    weights.cutback_finish *= 1.65;
    weights.u_buildup_switch *= 1.45;
  } else if (managerTraitId === 'gegenpress_guru') {
    weights.high_press_counter *= 1.95;
    weights.rebound_finish *= 1.25;
  } else if (managerTraitId === 'direct_football') {
    weights.through_ball_1v1 *= 1.85;
    weights.rebound_finish *= 1.45;
  } else if (managerTraitId === 'tiki_taka') {
    weights.u_buildup_switch *= 1.85;
    weights.cutback_finish *= 1.35;
  } else if (managerTraitId === 'catenaccio') {
    weights.through_ball_1v1 *= 1.6;
    weights.high_press_counter *= 1.45;
  } else if (managerTraitId === 'midfield_maestro') {
    weights.u_buildup_switch *= 1.5;
    weights.cutback_finish *= 1.3;
  } else if (managerTraitId === 'galactico_manager') {
    weights.cut_inside_curler *= 1.55;
    weights.direct_free_kick *= 1.35;
  } else if (managerTraitId === 'underdog_killer') {
    weights.through_ball_1v1 *= 1.5;
    weights.high_press_counter *= 1.5;
  } else if (managerTraitId === 'total_football') {
    weights.u_buildup_switch *= 1.35;
    weights.cutback_finish *= 1.35;
    weights.through_ball_1v1 *= 1.25;
  }

  // Individual player stat & playstyle direct weighting
  const indiv = computeIndividualRosterImpact(roster);
  const psSet = new Set(roster.flatMap((p) => p.playstyles));

  if (psSet.has('classic_winger') || psSet.has('attacking_wingback')) {
    const mult = 1.25 + Math.max(0, indiv.wingerMod * 1.4);
    weights.wing_cross_header *= mult;
    weights.cutback_finish *= mult * 0.95;
    weights.u_buildup_switch *= 1.22;
  }
  if (psSet.has('line_breaker')) {
    weights.through_ball_1v1 *= 1.35 + Math.max(0, indiv.finisherMod * 1.2);
  }
  if (psSet.has('inverted_winger') || psSet.has('playmaker_10')) {
    weights.cut_inside_curler *= 1.3 + Math.max(0, indiv.wingerMod * 1.1);
    if (allowPenalty) weights.penalty_kick *= 1.22; // tricky box dribblers draw more fouls
  }
  if (psSet.has('playmaker_10') || psSet.has('deep_playmaker')) {
    const creatorMult = 1.28 + Math.max(0, indiv.creatorMod * 1.5);
    weights.through_ball_1v1 *= creatorMult;
    weights.u_buildup_switch *= creatorMult;
  }
  if (psSet.has('poacher') || psSet.has('complete_forward')) {
    const finishMult = 1.3 + Math.max(0, indiv.finisherMod * 1.5);
    weights.rebound_finish *= finishMult;
    weights.wing_cross_header *= 1.22;
    weights.corner_kick *= 1.18;
  }
  if (psSet.has('ball_winner') || psSet.has('box_to_box')) {
    weights.high_press_counter *= 1.22;
  }

  const adjustedWeights = resolveHighlightPatternWeightsWithSubAttributes({
    baseWeights: weights,
    roster,
    tactic,
    managerTraitId,
    allowPenalty,
  });

  const entries = (Object.entries(adjustedWeights) as [HighlightPatternId, number][])
    .filter(([, weight]) => weight > 0)
    .map(([item, weight]) => ({ item, weight }));
  return pickWeighted(entries, rng);
}

function pickShotAngleForPattern(
  pattern: HighlightPatternId,
  rng: () => number,
): ShotAngleType {
  switch (pattern) {
    case 'cut_inside_curler':
      return rng() < 0.72 ? 'far_post' : rng() < 0.5 ? 'acute_left' : 'acute_right';
    case 'u_buildup_switch':
    case 'cutback_finish': {
      const r = rng();
      if (r < 0.34) return 'acute_left';
      if (r < 0.68) return 'acute_right';
      return 'far_post';
    }
    case 'wing_cross_header':
    case 'corner_kick': {
      const r = rng();
      if (r < 0.38) return 'far_post';
      if (r < 0.72) return 'near_post';
      return 'center';
    }
    case 'direct_free_kick':
      return rng() < 0.55 ? 'far_post' : 'near_post';
    case 'penalty_kick': {
      const r = rng();
      if (r < 0.4) return 'acute_left';
      if (r < 0.8) return 'acute_right';
      return 'center';
    }
    case 'rebound_finish': {
      const r = rng();
      if (r < 0.32) return 'near_post';
      if (r < 0.64) return 'far_post';
      return 'center';
    }
    default: {
      const angles: ShotAngleType[] = [
        'acute_left',
        'acute_right',
        'far_post',
        'near_post',
        'center',
      ];
      return angles[Math.floor(rng() * angles.length)];
    }
  }
}

function pickPkDirection(rng: () => number): 'left' | 'center' | 'right' {
  const r = rng();
  if (r < 0.42) return 'left';
  if (r < 0.84) return 'right';
  return 'center';
}

/** v12.51 deliveries into the box that can go in off a defender, and the share that do. */
const OWN_GOAL_PATTERNS: ReadonlySet<HighlightPatternId> = new Set<HighlightPatternId>([
  'wing_cross_header',
  'cutback_finish',
  'corner_kick',
]);
export const OWN_GOAL_SHARE_ON_DELIVERIES = 0.075;

function ownGoalWeight(p: Player): number {
  const sub = p.mainPositions?.[0];
  if (p.position === 'GK') return 0.15;
  if (sub === 'CB') return 1.7;
  if (p.position === 'DF') return 1.0;
  if (sub === 'CDM') return 0.45;
  return p.position === 'MF' ? 0.2 : 0.08;
}

function generateHalfGoalEvents(params: {
  goals: number;
  half: 1 | 2;
  club: Club;
  roster: Player[];
  defendingRoster?: Player[];
  tactic: TacticId;
  managerTraitId?: ManagerTraitId | null;
  isUser: boolean;
  minStart?: number;
  maxMinute?: number;
  freshSubEntryMinute?: Map<string, number>;
  rosterAtMinute?: (minute: number) => Player[];
  markedTargetId?: string | null;
  markedTargetMult?: number;
  playerShareModifiers?: Record<string, PlayerShareModifier>;
  setPieceTakers?: SetPieceTakersConfig | null;
  rng: () => number;
}): MatchEvent[] {
  const {
    goals,
    half,
    club,
    roster,
    defendingRoster,
    tactic,
    managerTraitId = null,
    isUser,
    minStart = half === 1 ? 2 : 47,
    maxMinute = half === 1 ? 44 : 89,
    freshSubEntryMinute,
    rosterAtMinute,
    markedTargetId = null,
    markedTargetMult = 1.0,
    playerShareModifiers,
    setPieceTakers,
    rng,
  } = params;
  const span = Math.max(1, maxMinute - minStart + 1);
  const events: MatchEvent[] = [];

  for (let i = 0; i < goals; i += 1) {
    const minute = minStart + Math.floor(rng() * span);
    const activeRoster = rosterAtMinute ? rosterAtMinute(minute) : roster;
    const activeFreshIds = new Set<string>();
    if (freshSubEntryMinute) {
      for (const [pid, enterMin] of freshSubEntryMinute.entries()) {
        if (minute >= enterMin) activeFreshIds.add(pid);
      }
    }

    const pattern = pickHighlightPattern({
      tactic,
      roster: activeRoster,
      managerTraitId: isUser ? managerTraitId : getClubManager(club).traitId,
      allowPenalty: true,
      rng,
    });
    const attackRoute = mapPatternToAttackRoute({
      pattern,
      tactic,
      roster: activeRoster,
      rng,
    });
    // v11.5: super_sub manager sharpens joker goal / assist involvement in every path (live, skip, fast-sim)
    const isSuperSubSide =
      managerTraitId === 'super_sub' && activeFreshIds.size > 0;
    const scorer = pickChainScorer({
      roster: activeRoster,
      route: attackRoute,
      freshSubIds: activeFreshIds,
      freshSubBoost: isSuperSubSide
        ? JOKER_SCORER_BOOST_SUPER_SUB
        : JOKER_SCORER_BOOST_DEFAULT,
      defendingRoster,
      markedTargetId,
      markedTargetMult,
      playerShareModifiers,
      setPieceTakers,
      rng,
    });
    const assister = pickChainAssister({
      roster: activeRoster,
      scorerId: scorer.id,
      route: attackRoute,
      freshSubIds: isSuperSubSide ? activeFreshIds : undefined,
      freshSubBoost: isSuperSubSide ? JOKER_ASSIST_BOOST_SUPER_SUB : 1.0,
      markedTargetId,
      markedTargetMult,
      playerShareModifiers,
      setPieceTakers,
      rng,
    });
    const finishType = pickFinishType({
      route: attackRoute,
      scorer,
      rng,
    });
    const contestDefender = pickContestDefender(defendingRoster, rng);
    // v12.51 a delivery into the box sometimes goes in off a defender (about 2-3% of all goals)
    const ownGoalBy =
      OWN_GOAL_PATTERNS.has(pattern) && defendingRoster && defendingRoster.length > 0 && rng() < OWN_GOAL_SHARE_ON_DELIVERIES
        ? pickWeighted(
            defendingRoster.slice(0, 11).map((p) => ({ item: p, weight: ownGoalWeight(p) })),
            rng,
          )
        : undefined;
    const scorerAttrs = getPlayerAttributes(scorer);
    const dribbleBeatCount =
      attackRoute === 'solo_dribble'
        ? scorerAttrs.dri >= 93 && rng() < 0.45
          ? 3
          : rng() < 0.72
            ? 2
            : 1
        : undefined;

    const isJoker = activeFreshIds.has(scorer.id);
    const shotAngle = pickShotAngleForPattern(pattern, rng);
    const pkDirection = pattern === 'penalty_kick' ? pickPkDirection(rng) : undefined;
    const reboundOrigins: ('save' | 'woodwork' | 'blocked')[] = [
      'save',
      'woodwork',
      'blocked',
    ];
    const reboundOrigin =
      pattern === 'rebound_finish'
        ? reboundOrigins[Math.floor(rng() * reboundOrigins.length)]
        : undefined;
    const firstShooter =
      pattern === 'rebound_finish'
        ? activeRoster.find((p) => p.id !== scorer.id && p.position !== 'GK') ??
          scorer
        : undefined;

    const scorerLabel = formatPlayerRecordName(scorer);
    const assistLabel = assister ? formatPlayerRecordName(assister) : undefined;
    const desc = formatAttackChainDescription({
      pattern,
      attackRoute,
      finishType,
      outcome: 'goal',
      scorerName: scorerLabel,
      assistName: assistLabel,
      secondaryShooterName: firstShooter
        ? formatPlayerRecordName(firstShooter)
        : undefined,
      contestDefenderName: contestDefender
        ? formatPlayerRecordName(contestDefender)
        : undefined,
      dribbleBeatCount,
      reboundOrigin,
      pkDirection,
      shotAngle,
      isJoker,
    });

    if (ownGoalBy) {
      const ogName = formatPlayerRecordName(ownGoalBy);
      const deliverer = formatPlayerRecordName(assister ?? scorer);
      const delivery = pattern === 'corner_kick' ? '코너킥' : pattern === 'cutback_finish' ? '컷백' : '크로스';
      events.push({
        minute,
        half,
        type: 'goal',
        teamId: club.id,
        teamShortName: club.shortName,
        teamColor: club.primaryColor,
        isUserTeam: isUser,
        scorerName: `${ogName} (자책골)`,
        isOwnGoal: true,
        ownGoalPlayerId: ownGoalBy.id,
        ownGoalPlayerName: ogName,
        xgDelta: Math.round((0.06 + rng() * 0.1) * 100) / 100,
        highlightPattern: pattern,
        highlightOutcome: 'goal',
        attackRoute,
        finishType: 'one_touch',
        contestDefenderName: ownGoalBy.name,
        shotAngle,
        description: `${deliverer}의 ${josa(delivery, '이/가')} ${ogName}의 몸에 맞고 골문 안으로 들어갑니다. 자책골입니다.`,
      });
      continue;
    }

    events.push({
      minute,
      half,
      type: 'goal',
      teamId: club.id,
      teamShortName: club.shortName,
      teamColor: club.primaryColor,
      isUserTeam: isUser,
      scorerId: scorer.id,
      scorerName: scorerLabel,
      assistId: assister?.id,
      assistName: assistLabel,
      xgDelta:
        pattern === 'penalty_kick'
          ? 0.78
          : attackRoute === 'long_range_cannon'
            ? Math.round((0.08 + rng() * 0.12) * 100) / 100
            : Math.round((0.26 + rng() * 0.27) * 100) / 100,
      highlightPattern: pattern,
      highlightOutcome: 'goal',
      attackRoute,
      finishType,
      dribbleBeatCount,
      contestDefenderName: contestDefender?.name,
      shotAngle,
      isPenalty: pattern === 'penalty_kick' ? true : undefined,
      pkDirection,
      reboundOrigin,
      secondaryShooterName: firstShooter?.name,
      description: desc,
    });
  }

  return events;
}

// ============================================================================
// v12.51 discipline: bookings at a real rate (about 3.7 a match), second yellows and straight reds
// ============================================================================

/** Bookings per half for both sides together (top-flight 3.5-4 a match; more after the break). */
export const DISCIPLINE_YELLOWS_PER_HALF: Record<1 | 2, number> = { 1: 1.5, 2: 2.2 };
/** A booked man who is picked again is usually careful: this share of those picks is a second yellow. */
export const DISCIPLINE_SECOND_YELLOW_SHARE = 0.18;
/** Straight reds per half for both sides together (about 0.04 a match). */
export const DISCIPLINE_STRAIGHT_RED_PER_HALF: Record<1 | 2, number> = { 1: 0.012, 2: 0.028 };
/** A red never comes before this minute of the second half (the result engine does not play 10 v 11). */
export const DISCIPLINE_RED_MIN_MINUTE = 55;

const DISCIPLINE_TACTIC_FOUL_MULT: Record<TacticId, number> = {
  gegenpressing: 1.22,
  counter: 1.08,
  balanced: 1,
  wingplay: 0.96,
  possession: 0.86,
};

function disciplineWeight(p: Player): number {
  if (p.position === 'GK') return 0.06;
  const sub = p.mainPositions?.[0];
  let w =
    sub === 'CDM'
      ? 1.55
      : sub === 'CB'
        ? 1.3
        : p.position === 'DF'
          ? 1.12
          : p.position === 'MF'
            ? 1.05
            : 0.55;
  if (p.playstyles.includes('ball_winner')) w *= 1.4;
  return w;
}

/** v12.51 the events that already happened this match (earlier half / kept live minutes). */
export function collectMatchDiscipline(events: readonly MatchEvent[]): {
  booked: Map<string, number>;
  sentOff: Set<string>;
} {
  const booked = new Map<string, number>();
  const sentOff = new Set<string>();
  for (const ev of events) {
    if (!ev.scorerId) continue;
    if (ev.type === 'yellow') booked.set(ev.scorerId, ev.minute);
    if (ev.type === 'red') sentOff.add(ev.scorerId);
  }
  return { booked, sentOff };
}

/**
 * v12.51 a sent-off man takes no further part: a red that would come before his own later goal or
 * assist moves to just after it (or is dropped when the half has no minute left). Only reds after
 * `movableAfterMinute` move (live minutes already shown stay as they are).
 */
/** v12.51 events in which a named man is on the ball (goals, chances, saves, offside calls), not cards or subs. */
function isPlayInvolvementEvent(ev: MatchEvent): boolean {
  return ev.type !== 'yellow' && ev.type !== 'red' && ev.type !== 'sub';
}

export function reconcileRedCardsInPlace(events: MatchEvent[], movableAfterMinute = 0): void {
  for (let i = events.length - 1; i >= 0; i -= 1) {
    const red = events[i];
    if (red.type !== 'red' || !red.scorerId || red.minute <= movableAfterMinute) continue;
    let last = -1;
    for (const ev of events) {
      if (!isPlayInvolvementEvent(ev) || ev.half !== red.half) continue;
      if (ev.scorerId === red.scorerId || ev.assistId === red.scorerId || ev.ownGoalPlayerId === red.scorerId) {
        last = Math.max(last, ev.minute);
      }
    }
    if (last < red.minute) continue;
    const halfEnd = red.half === 1 ? 45 : 90;
    if (last + 1 <= halfEnd) red.minute = last + 1;
    else events.splice(i, 1);
  }
}

/**
 * v12.51 bookings for one half (or the rest of it): a Poisson count shared by fouling tendency
 * (tactic, less of the ball, the mark-ace gambit), defensive midfielders and centre-backs first.
 * A second booking of the same man is a red; a rare straight red too. Reds come only in the second
 * half after `DISCIPLINE_RED_MIN_MINUTE` and after the man's last goal involvement, because the score
 * is decided without a numerical disadvantage.
 */
export function generateHalfDisciplineEvents(params: {
  half: 1 | 2;
  homeClub: Club;
  awayClub: Club;
  homeRoster: Player[];
  awayRoster: Player[];
  homeTactic: TacticId;
  awayTactic: TacticId;
  isHomeUser: boolean;
  isAwayUser: boolean;
  minStart: number;
  maxMinute: number;
  homePossession?: number;
  homeYellowCardRiskBonus?: number;
  awayYellowCardRiskBonus?: number;
  priorEvents?: readonly MatchEvent[];
  sameHalfEvents?: readonly MatchEvent[];
  rng: () => number;
}): MatchEvent[] {
  const {
    half,
    homeClub,
    awayClub,
    homeRoster,
    awayRoster,
    homeTactic,
    awayTactic,
    isHomeUser,
    isAwayUser,
    minStart,
    maxMinute,
    homePossession = 50,
    homeYellowCardRiskBonus = 0,
    awayYellowCardRiskBonus = 0,
    priorEvents = [],
    sameHalfEvents = [],
    rng,
  } = params;
  const span = maxMinute - minStart + 1;
  if (span < 3) return [];
  const halfSpan = half === 1 ? 43 : 44;
  const spanFrac = clamp(span / halfSpan, 0, 1);
  const { booked, sentOff } = collectMatchDiscipline([...priorEvents, ...sameHalfEvents]);
  const lastInvolvement = new Map<string, number>();
  for (const ev of [...priorEvents, ...sameHalfEvents]) {
    if (!isPlayInvolvementEvent(ev) || ev.half !== half) continue;
    for (const id of [ev.scorerId, ev.assistId, ev.ownGoalPlayerId]) {
      if (id) lastInvolvement.set(id, Math.max(lastInvolvement.get(id) ?? 0, ev.minute));
    }
  }

  const possTilt = clamp((50 - homePossession) / 100, -0.2, 0.2);
  const homeFoul =
    DISCIPLINE_TACTIC_FOUL_MULT[homeTactic] * (1 + possTilt * 0.8) + homeYellowCardRiskBonus * 2;
  const awayFoul =
    DISCIPLINE_TACTIC_FOUL_MULT[awayTactic] * (1 - possTilt * 0.8) + awayYellowCardRiskBonus * 2;
  const lambdaTotal =
    DISCIPLINE_YELLOWS_PER_HALF[half] * spanFrac * ((homeFoul + awayFoul) / 2);
  const count = samplePoisson(lambdaTotal, rng);
  const events: MatchEvent[] = [];

  const pickPlayer = (roster: Player[], exclude: Set<string>): Player | undefined => {
    const pool = roster.slice(0, 11).filter((p) => !exclude.has(p.id));
    const entries = pool.map((p) => ({ item: p, weight: disciplineWeight(p) }));
    return entries.length > 0 ? pickWeighted(entries, rng) : undefined;
  };
  const push = (
    type: 'yellow' | 'red',
    isHome: boolean,
    p: Player,
    minute: number,
    description: string,
    isSecondYellow?: boolean,
  ) => {
    const club = isHome ? homeClub : awayClub;
    events.push({
      minute,
      half,
      type,
      teamId: club.id,
      teamShortName: club.shortName,
      teamColor: club.primaryColor,
      isUserTeam: isHome ? isHomeUser : isAwayUser,
      scorerId: p.id,
      scorerName: formatPlayerRecordName(p),
      ...(isSecondYellow ? { isSecondYellow: true } : {}),
      description,
    });
  };
  const redWindow = (p: Player, after: number): [number, number] | null => {
    if (half !== 2) return null;
    const lo = Math.max(minStart, DISCIPLINE_RED_MIN_MINUTE, after + 1, (lastInvolvement.get(p.id) ?? 0) + 1);
    return lo <= maxMinute ? [lo, maxMinute] : null;
  };
  const YELLOW_LINES = YELLOW_CARD_LINES;

  for (let i = 0; i < count; i += 1) {
    const isHome = rng() < homeFoul / Math.max(0.01, homeFoul + awayFoul);
    const roster = isHome ? homeRoster : awayRoster;
    const p = pickPlayer(roster, sentOff);
    if (!p) continue;
    const name = formatPlayerRecordName(p);
    const firstMinute = booked.get(p.id);
    if (firstMinute !== undefined) {
      // Already on a yellow: most of the time he pulls out of it (a team-mate takes the booking)
      const win = redWindow(p, firstMinute);
      if (win && rng() < DISCIPLINE_SECOND_YELLOW_SHARE) {
        const minute = win[0] + Math.floor(rng() * (win[1] - win[0] + 1));
        push('red', isHome, p, minute, `${name}, 두 번째 경고로 퇴장당합니다.`, true);
        sentOff.add(p.id);
        continue;
      }
      const other = pickPlayer(roster, new Set([...sentOff, ...booked.keys()]));
      if (!other) continue;
      const minute = minStart + Math.floor(rng() * span);
      push('yellow', isHome, other, minute, `${formatPlayerRecordName(other)}, ${YELLOW_LINES[Math.floor(rng() * YELLOW_LINES.length)]}`);
      booked.set(other.id, minute);
      continue;
    }
    const minute = minStart + Math.floor(rng() * span);
    push('yellow', isHome, p, minute, `${name}, ${YELLOW_LINES[Math.floor(rng() * YELLOW_LINES.length)]}`);
    booked.set(p.id, minute);
  }

  // A rare straight red (a last-man foul or a reckless lunge)
  if (rng() < DISCIPLINE_STRAIGHT_RED_PER_HALF[half] * spanFrac * ((homeFoul + awayFoul) / 2)) {
    const isHome = rng() < homeFoul / Math.max(0.01, homeFoul + awayFoul);
    const p = pickPlayer(isHome ? homeRoster : awayRoster, sentOff);
    // a man already booked (this half the booking may sit at any minute) is sent off after it
    const win = p ? redWindow(p, booked.get(p.id) ?? 0) : null;
    if (p && win) {
      const minute = win[0] + Math.floor(rng() * (win[1] - win[0] + 1));
      push(
        'red',
        isHome,
        p,
        minute,
        rng() < 0.5
          ? `${formatPlayerRecordName(p)}, 마지막 수비수 반칙으로 곧바로 퇴장당합니다.`
          : `${formatPlayerRecordName(p)}, 위험한 태클로 곧바로 퇴장당합니다.`,
      );
      sentOff.add(p.id);
    }
  }
  return events;
}

function generateHalfFlavorEvents(params: {
  half: 1 | 2;
  homeClub: Club;
  awayClub: Club;
  homeRoster: Player[];
  awayRoster: Player[];
  homeTactic: TacticId;
  awayTactic: TacticId;
  isHomeUser: boolean;
  isAwayUser: boolean;
  managerTraitId?: ManagerTraitId | null;
  minStart?: number;
  maxMinute?: number;
  homeShots?: number;
  awayShots?: number;
  homeShotsOnTarget?: number;
  awayShotsOnTarget?: number;
  homeXg?: number;
  awayXg?: number;
  homeGoals?: number;
  awayGoals?: number;
  homeMarkedTargetId?: string | null;
  homeMarkedTargetMult?: number;
  awayMarkedTargetId?: string | null;
  awayMarkedTargetMult?: number;
  homeShareModifiers?: Record<string, PlayerShareModifier>;
  awayShareModifiers?: Record<string, PlayerShareModifier>;
  homeSetPieceTakers?: SetPieceTakersConfig | null;
  awaySetPieceTakers?: SetPieceTakersConfig | null;
  homeYellowCardRiskBonus?: number;
  awayYellowCardRiskBonus?: number;
  /** v12.51 earlier events of this match (bookings carry over, sent-off men stay off). */
  priorEvents?: readonly MatchEvent[];
  /** v12.51 this half's goal events (a red never comes before the man's own goal / assist). */
  sameHalfEvents?: readonly MatchEvent[];
  homePossession?: number;
  rng: () => number;
}): MatchEvent[] {
  const {
    half,
    homeClub,
    awayClub,
    homeRoster,
    awayRoster,
    homeTactic,
    awayTactic,
    isHomeUser,
    isAwayUser,
    managerTraitId = null,
    minStart = half === 1 ? 5 : 49,
    maxMinute = half === 1 ? 43 : 88,
    homeShots,
    awayShots,
    homeShotsOnTarget,
    awayShotsOnTarget,
    homeXg,
    awayXg,
    homeGoals,
    awayGoals,
    homeMarkedTargetId = null,
    homeMarkedTargetMult = 1.0,
    awayMarkedTargetId = null,
    awayMarkedTargetMult = 1.0,
    homeShareModifiers,
    awayShareModifiers,
    homeSetPieceTakers,
    awaySetPieceTakers,
    homeYellowCardRiskBonus = 0,
    awayYellowCardRiskBonus = 0,
    priorEvents = [],
    sameHalfEvents = [],
    homePossession,
    rng,
  } = params;
  const span = Math.max(4, maxMinute - minStart);
  const events: MatchEvent[] = [];

  const nonGoalOutcomes: HighlightOutcomeType[] = [
    'woodwork',
    'blocked',
    'near_miss',
  ];

  // Align highlight ownership and volume with actual shots & xG stats
  const effHomeShots = homeShots ?? 5;
  const effAwayShots = awayShots ?? 5;
  const effHomeXg = homeXg ?? 0.65;
  const effAwayXg = awayXg ?? 0.6;
  const homePressure =
    Math.max(0.4, effHomeShots) * 0.55 + Math.max(0.08, effHomeXg) * 4.5 * 0.45;
  const awayPressure =
    Math.max(0.4, effAwayShots) * 0.55 + Math.max(0.08, effAwayXg) * 4.5 * 0.45;
  const homeAttackShare = clamp(
    homePressure / Math.max(0.5, homePressure + awayPressure),
    0.14,
    0.86,
  );

  // 1) Stat-coherent attacking chances (woodwork / blocked / near_miss)
  const totalHalfShots = effHomeShots + effAwayShots;
  const chanceCount =
    span >= 22
      ? totalHalfShots >= 14
        ? 3
        : totalHalfShots >= 6
          ? 2
          : 1
      : 1;
  for (let cIdx = 0; cIdx < chanceCount; cIdx += 1) {
    const chanceIsHome = rng() < homeAttackShare;
    const cClub = chanceIsHome ? homeClub : awayClub;
    const cRoster = chanceIsHome ? homeRoster : awayRoster;
    const oppRoster = chanceIsHome ? awayRoster : homeRoster;
    const cTactic = chanceIsHome ? homeTactic : awayTactic;
    const cIsUser = chanceIsHome ? isHomeUser : isAwayUser;

    const pattern = pickHighlightPattern({
      tactic: cTactic,
      roster: cRoster,
      managerTraitId: cIsUser ? managerTraitId : getClubManager(cClub).traitId,
      allowPenalty: cIdx === 0 && rng() < 0.22,
      rng,
    });
    const attackRoute = mapPatternToAttackRoute({
      pattern,
      tactic: cTactic,
      roster: cRoster,
      rng,
    });
    const outcome: HighlightOutcomeType =
      pattern === 'penalty_kick'
        ? rng() < 0.5
          ? 'woodwork'
          : 'near_miss'
        : nonGoalOutcomes[Math.floor(rng() * nonGoalOutcomes.length)];
    const shooter = pickChainScorer({
      roster: cRoster,
      route: attackRoute,
      freshSubIds: new Set(),
      defendingRoster: oppRoster,
      markedTargetId: chanceIsHome ? homeMarkedTargetId : awayMarkedTargetId,
      markedTargetMult: chanceIsHome ? homeMarkedTargetMult : awayMarkedTargetMult,
      playerShareModifiers: chanceIsHome ? homeShareModifiers : awayShareModifiers,
      setPieceTakers: chanceIsHome ? homeSetPieceTakers : awaySetPieceTakers,
      rng,
    });
    const finishType = pickFinishType({
      route: attackRoute,
      scorer: shooter,
      rng,
    });
    const contestDefender = pickContestDefender(oppRoster, rng);
    const dribbleBeatCount =
      attackRoute === 'solo_dribble' ? (rng() < 0.65 ? 2 : 1) : undefined;
    const shotAngle = pickShotAngleForPattern(pattern, rng);
    const pkDirection = pattern === 'penalty_kick' ? pickPkDirection(rng) : undefined;
    const minute =
      minStart +
      Math.floor(((cIdx + rng() * 0.85) / (chanceCount + 0.3)) * span);

    const shooterRecordName = formatPlayerRecordName(shooter);
    const defenderRecordName = contestDefender
      ? formatPlayerRecordName(contestDefender)
      : undefined;
    events.push({
      minute: clamp(minute, minStart, maxMinute),
      half,
      type: 'chance',
      teamId: cClub.id,
      teamShortName: cClub.shortName,
      teamColor: cClub.primaryColor,
      isUserTeam: cIsUser,
      scorerId: shooter.id,
      scorerName: shooterRecordName,
      xgDelta:
        pattern === 'penalty_kick'
          ? 0.76
          : Math.round((0.11 + rng() * 0.17) * 100) / 100,
      highlightPattern: pattern,
      highlightOutcome: outcome,
      attackRoute,
      finishType,
      dribbleBeatCount,
      contestDefenderName: defenderRecordName,
      shotAngle,
      isPenalty: pattern === 'penalty_kick' ? true : undefined,
      pkDirection,
      description: formatAttackChainDescription({
        pattern,
        attackRoute,
        finishType,
        outcome,
        scorerName: shooterRecordName,
        contestDefenderName: defenderRecordName,
        dribbleBeatCount,
        pkDirection,
        shotAngle,
      }),
    });
  }

  // 2) Goalkeeper super saves (aligned with actual saved shots-on-target + GK rating)
  if (span >= 8) {
    const homeGkImpact = computeIndividualRosterImpact(homeRoster).gkSaveMod;
    const awayGkImpact = computeIndividualRosterImpact(awayRoster).gkSaveMod;
    const awaySavedShots =
      awayShotsOnTarget !== undefined
        ? Math.max(0, awayShotsOnTarget - (awayGoals ?? 0))
        : 2;
    const homeSavedShots =
      homeShotsOnTarget !== undefined
        ? Math.max(0, homeShotsOnTarget - (homeGoals ?? 0))
        : 2;
    const totalSaved = awaySavedShots + homeSavedShots;
    const saveCount =
      totalSaved <= 0
        ? 0
        : span >= 22 && totalSaved >= 5
          ? 2
          : 1;

    for (let sIdx = 0; sIdx < saveCount; sIdx += 1) {
      const sotShareHomeDef =
        totalSaved > 0 ? awaySavedShots / totalSaved : 1 - homeAttackShare;
      const homeDefProb = clamp(
        sotShareHomeDef * 0.82 +
          (0.5 + (homeGkImpact - awayGkImpact) * 0.8) * 0.18,
        awaySavedShots === 0 ? 0.05 : 0.12,
        homeSavedShots === 0 ? 0.95 : 0.88,
      );
      const defIsHome = rng() < homeDefProb;
      const defClub = defIsHome ? homeClub : awayClub;
      const defRoster = defIsHome ? homeRoster : awayRoster;
      const atkRoster = defIsHome ? awayRoster : homeRoster;
      const atkTactic = defIsHome ? awayTactic : homeTactic;
      const atkIsUser = defIsHome ? isAwayUser : isHomeUser;

      const atkClub = defIsHome ? awayClub : homeClub;
      const pattern = pickHighlightPattern({
        tactic: atkTactic,
        roster: atkRoster,
        managerTraitId: atkIsUser ? managerTraitId : getClubManager(atkClub).traitId,
        allowPenalty: sIdx === 0 && rng() < 0.22,
        rng,
      });
      const attackRoute = mapPatternToAttackRoute({
        pattern,
        tactic: atkTactic,
        roster: atkRoster,
        rng,
      });
      const shooter = pickChainScorer({
        roster: atkRoster,
        route: attackRoute,
        freshSubIds: new Set(),
        defendingRoster: defRoster,
        markedTargetId: defIsHome ? awayMarkedTargetId : homeMarkedTargetId,
        markedTargetMult: defIsHome ? awayMarkedTargetMult : homeMarkedTargetMult,
        playerShareModifiers: defIsHome ? awayShareModifiers : homeShareModifiers,
        setPieceTakers: defIsHome ? awaySetPieceTakers : homeSetPieceTakers,
        rng,
      });
      const finishType = pickFinishType({
        route: attackRoute,
        scorer: shooter,
        rng,
      });
      const dribbleBeatCount =
        attackRoute === 'solo_dribble' ? (rng() < 0.65 ? 2 : 1) : undefined;
      const gk = defRoster.find((p) => p.position === 'GK');
      const shotAngle = pickShotAngleForPattern(pattern, rng);
      const pkDirection = pattern === 'penalty_kick' ? pickPkDirection(rng) : undefined;
      const minFrac =
        saveCount === 1
          ? 0.45 + rng() * 0.45
          : sIdx === 0
            ? 0.2 + rng() * 0.3
            : 0.58 + rng() * 0.34;
      const saveShooterName = formatPlayerRecordName(shooter);
      const saveGkName = gk ? formatPlayerRecordName(gk) : undefined;

      events.push({
        minute: clamp(
          minStart + Math.floor(span * minFrac),
          minStart,
          maxMinute,
        ),
        half,
        type: 'save',
        teamId: defClub.id,
        teamShortName: defClub.shortName,
        teamColor: defClub.primaryColor,
        isUserTeam: defIsHome ? isHomeUser : isAwayUser,
        scorerId: gk?.id,
        scorerName: saveShooterName,
        highlightPattern: pattern,
        highlightOutcome: 'save',
        attackRoute,
        finishType,
        dribbleBeatCount,
        shotAngle,
        isPenalty: pattern === 'penalty_kick' ? true : undefined,
        pkDirection,
        description: formatAttackChainDescription({
          pattern,
          attackRoute,
          finishType,
          outcome: 'save',
          scorerName: saveShooterName,
          gkName: saveGkName,
          dribbleBeatCount,
          pkDirection,
          shotAngle,
        }),
      });
    }
  }

  // 2.5) Occasional VAR offside disallowed goal (~13% per half, weighted by attacking share)
  if (span >= 14 && rng() < 0.13) {
    const varIsHome = rng() < homeAttackShare;
    const vClub = varIsHome ? homeClub : awayClub;
    const vRoster = varIsHome ? homeRoster : awayRoster;
    const vDefRoster = varIsHome ? awayRoster : homeRoster;
    const vTactic = varIsHome ? homeTactic : awayTactic;
    const vIsUser = varIsHome ? isHomeUser : isAwayUser;
    const varPatterns: HighlightPatternId[] = [
      'through_ball_1v1',
      'u_buildup_switch',
      'wing_cross_header',
      'rebound_finish',
    ];
    const vPattern = varPatterns[Math.floor(rng() * varPatterns.length)];
    const vRoute = mapPatternToAttackRoute({
      pattern: vPattern,
      tactic: vTactic,
      roster: vRoster,
      rng,
    });
    const scorer = pickChainScorer({
      roster: vRoster,
      route: vRoute,
      freshSubIds: new Set(),
      defendingRoster: vDefRoster,
      markedTargetId: varIsHome ? homeMarkedTargetId : awayMarkedTargetId,
      markedTargetMult: varIsHome ? homeMarkedTargetMult : awayMarkedTargetMult,
      playerShareModifiers: varIsHome ? homeShareModifiers : awayShareModifiers,
      setPieceTakers: varIsHome ? homeSetPieceTakers : awaySetPieceTakers,
      rng,
    });
    const minute = clamp(
      minStart + Math.floor(span * (0.25 + rng() * 0.65)),
      minStart,
      maxMinute,
    );
    const varScorerName = formatPlayerRecordName(scorer);

    events.push({
      minute,
      half,
      type: 'var_offside',
      teamId: vClub.id,
      teamShortName: vClub.shortName,
      teamColor: vClub.primaryColor,
      isUserTeam: vIsUser,
      scorerId: scorer.id,
      scorerName: varScorerName,
      highlightPattern: vPattern,
      highlightOutcome: 'var_offside',
      attackRoute: vRoute,
      shotAngle: pickShotAngleForPattern(vPattern, rng),
      description: formatAttackChainDescription({
        pattern: vPattern,
        attackRoute: vRoute,
        outcome: 'var_offside',
        scorerName: varScorerName,
      }),
    });
  }

  // 3) v12.51 bookings at a real rate (second yellows / a rare straight red late in the second half)
  if (span >= 3) {
    events.push(
      ...generateHalfDisciplineEvents({
        half,
        homeClub,
        awayClub,
        homeRoster,
        awayRoster,
        homeTactic,
        awayTactic,
        isHomeUser,
        isAwayUser,
        minStart: half === 1 ? Math.max(3, minStart - 2) : Math.max(46, minStart - 2),
        maxMinute: Math.min(half === 1 ? 45 : 90, maxMinute + 1),
        homePossession,
        homeYellowCardRiskBonus,
        awayYellowCardRiskBonus,
        priorEvents,
        sameHalfEvents,
        rng,
      }),
    );
  }

  return events;
}

function applyUserSynergyToRoster(
  roster: Player[],
  userCtx?: UserMatchContext,
): Player[] {
  if (!userCtx || roster.length === 0) return roster;
  if (!userCtx.slotSynergies && !userCtx.staffCoachId) return roster;
  return applySlotSynergiesToStarters(
    roster,
    userCtx.slotSynergies,
    userCtx.staffCoachId ?? null,
  );
}

function buildPlayerRatings(params: {
  homeClub: Club;
  awayClub: Club;
  homeRoster: Player[];
  awayRoster: Player[];
  homeFormation: FormationId;
  awayFormation: FormationId;
  homeGoals: number;
  awayGoals: number;
  homeXg: number;
  awayXg: number;
  events: MatchEvent[];
  userClubId?: string;
  userSlotSynergies?: Record<number, PlayerSlotSynergy>;
  userStaffCoachId?: StaffCoachId | null;
  halftimeSubIds?: string[];
  firstHalfUserStarters?: Player[];
  userLiveSubs?: LiveSubRecord[];
  userBench?: Player[];
  homeShareModifiers?: Record<string, PlayerShareModifier>;
  awayShareModifiers?: Record<string, PlayerShareModifier>;
  /**
   * v12.88 the other side's kick-off XI and timed subs. Its roster is rated as an XI (a club's matchday list
   * also carries its bench, and those men were handed 90 minutes, an xG share and a shot at MOM without
   * playing); a starter it took off at the break or later is still rated for the minutes he played.
   */
  otherSide?: {
    teamId: string;
    firstHalfStarters: Player[];
    liveSubs?: LiveSubRecord[];
    pool?: Player[];
  };
  rng: () => number;
}): {
  playerRatings: MatchPlayerRating[];
  momPlayerId: string;
  momPlayerName: string;
  momRating: number;
} {
  const {
    homeClub,
    awayClub,
    homeRoster,
    awayRoster,
    homeFormation,
    awayFormation,
    homeGoals,
    awayGoals,
    homeXg,
    awayXg,
    events,
    userClubId,
    userSlotSynergies,
    userStaffCoachId = null,
    halftimeSubIds = [],
    firstHalfUserStarters = [],
    userLiveSubs = [],
    userBench = [],
    homeShareModifiers,
    awayShareModifiers,
    otherSide,
    rng,
  } = params;

  const synergyBonusByPlayerId = new Map<string, number>();
  if (userSlotSynergies) {
    for (const s of Object.values(userSlotSynergies)) {
      if (s?.playerId) {
        synergyBonusByPlayerId.set(s.playerId, s.totalBonus ?? 0);
      }
    }
  }

  const subIdSet = new Set(halftimeSubIds);
  const subInMinute = new Map<string, number>();
  const subOutMinute = new Map<string, number>();

  for (const id of halftimeSubIds) {
    subInMinute.set(id, 45);
  }
  for (const rec of userLiveSubs) {
    subIdSet.add(rec.inPlayerId);
    subInMinute.set(rec.inPlayerId, rec.minute);
    subOutMinute.set(rec.outPlayerId, rec.minute);
  }

  const goalCounts = new Map<string, number>();
  const assistCounts = new Map<string, number>();

  for (const ev of events) {
    if (ev.type !== 'goal') continue;
    if (ev.scorerId) {
      const k = `${ev.teamId}:${ev.scorerId}`;
      goalCounts.set(k, (goalCounts.get(k) ?? 0) + 1);
    }
    if (ev.assistId) {
      const k = `${ev.teamId}:${ev.assistId}`;
      assistCounts.set(k, (assistCounts.get(k) ?? 0) + 1);
    }
  }
  // v12.51 a booking, a sending-off or an own goal costs the man some of his match rating
  const disciplineMods = new Map<string, number>();
  for (const ev of events) {
    const id = ev.type === 'goal' ? ev.ownGoalPlayerId : ev.type === 'yellow' || ev.type === 'red' ? ev.scorerId : undefined;
    if (!id) continue;
    const d = ev.type === 'red' ? -1.1 : ev.type === 'yellow' ? -0.25 : -0.5;
    disciplineMods.set(id, (disciplineMods.get(id) ?? 0) + d);
  }

  const scoreTeam = (
    roster: Player[],
    teamId: string,
    formationId: FormationId,
    gf: number,
    ga: number,
    teamXg: number,
    shareMods?: Record<string, PlayerShareModifier>,
  ): MatchPlayerRating[] => {
    const teamResultMod = gf > ga ? 0.45 : gf < ga ? -0.4 : 0.05;
    const cleanSheet = ga === 0;
    const formationSlots = FORMATIONS[formationId]?.slots ?? [];

    const presentIds = new Set<string>();
    const allParticipants: {
      player: Player;
      subPosition: SubPosition;
      isSub: boolean;
      minutesPlayed: number;
    }[] = [];
    const isUserTeam = teamId === userClubId;
    const side = !isUserTeam && otherSide?.teamId === teamId ? otherSide : null;
    const sideFirstIds = new Set((side?.firstHalfStarters ?? []).map((p) => p.id));
    const sideInMinute = new Map<string, number>();
    const sideOutMinute = new Map<string, number>();
    for (const rec of side?.liveSubs ?? []) {
      sideInMinute.set(rec.inPlayerId, rec.minute);
      sideOutMinute.set(rec.outPlayerId, rec.minute);
    }
    const sideEnterMin = (id: string): number =>
      sideInMinute.get(id) ?? (sideFirstIds.size > 0 && !sideFirstIds.has(id) ? 45 : 0);
    (isUserTeam ? roster : roster.slice(0, 11)).forEach((p, idx) => {
      if (!p || presentIds.has(p.id)) return;
      presentIds.add(p.id);
      const isSub = isUserTeam ? subIdSet.has(p.id) : sideEnterMin(p.id) > 0;
      const enterMin = isUserTeam
        ? isSub
          ? (subInMinute.get(p.id) ?? 45)
          : 0
        : sideEnterMin(p.id);
      const leaveMin = isUserTeam
        ? subOutMinute.has(p.id)
          ? subOutMinute.get(p.id)!
          : 90
        : (sideOutMinute.get(p.id) ?? 90);
      allParticipants.push({
        player: p,
        subPosition: formationSlots[idx]?.subPosition ?? getPrimaryPosition(p),
        isSub,
        minutesPlayed: Math.max(1, leaveMin - enterMin),
      });
    });

    if (side) {
      // a kick-off starter taken off at the break (or later) played his minutes
      side.firstHalfStarters.forEach((p, idx) => {
        if (!p || presentIds.has(p.id)) return;
        presentIds.add(p.id);
        allParticipants.push({
          player: p,
          subPosition: formationSlots[idx]?.subPosition ?? getPrimaryPosition(p),
          isSub: false,
          minutesPlayed: Math.max(1, sideOutMinute.get(p.id) ?? 45),
        });
      });
      // a 2nd-half arrival who was taken off again later (minutes from his own entry)
      const sidePool = new Map((side.pool ?? []).map((p) => [p.id, p]));
      for (const rec of side.liveSubs ?? []) {
        if (presentIds.has(rec.outPlayerId)) continue;
        const outP = sidePool.get(rec.outPlayerId);
        if (!outP) continue;
        presentIds.add(outP.id);
        allParticipants.push({
          player: outP,
          subPosition: formationSlots[rec.slotIndex]?.subPosition ?? getPrimaryPosition(outP),
          isSub: true,
          minutesPlayed: Math.max(1, rec.minute - (sideInMinute.get(rec.outPlayerId) ?? 45)),
        });
      }
    }

    if (teamId === userClubId) {
      const allKnownPool = new Map<string, Player>();
      for (const p of [...firstHalfUserStarters, ...roster, ...userBench]) {
        allKnownPool.set(p.id, p);
      }

      // Include 1st-half starters who were subbed off
      firstHalfUserStarters.forEach((p, idx) => {
        if (!presentIds.has(p.id)) {
          presentIds.add(p.id);
          const leaveMin = subOutMinute.get(p.id) ?? 45;
          allParticipants.push({
            player: p,
            subPosition:
              formationSlots[idx]?.subPosition ?? getPrimaryPosition(p),
            isSub: false,
            minutesPlayed: Math.max(1, leaveMin),
          });
        }
      });

      // Include any subbed-in or subbed-off player from liveSubs not yet listed
      for (const rec of userLiveSubs) {
        if (!presentIds.has(rec.outPlayerId)) {
          const outP = allKnownPool.get(rec.outPlayerId);
          if (outP) {
            presentIds.add(outP.id);
            allParticipants.push({
              player: outP,
              subPosition:
                formationSlots[rec.slotIndex]?.subPosition ??
                getPrimaryPosition(outP),
              isSub: subIdSet.has(outP.id),
              minutesPlayed: Math.max(
                1,
                rec.minute - (subInMinute.get(outP.id) ?? 0),
              ),
            });
          }
        }
        if (!presentIds.has(rec.inPlayerId)) {
          const inP = allKnownPool.get(rec.inPlayerId);
          if (inP) {
            presentIds.add(inP.id);
            const leaveMin = subOutMinute.get(inP.id) ?? 90;
            allParticipants.push({
              player: inP,
              subPosition:
                formationSlots[rec.slotIndex]?.subPosition ??
                getPrimaryPosition(inP),
              isSub: true,
              minutesPlayed: Math.max(1, leaveMin - rec.minute),
            });
          }
        }
      }
    }

    // Distribute team xG across outfield participants scaled by minutes played & role share
    const xgWeights = allParticipants.map(({ player, minutesPlayed }) => {
      if (player.position === 'GK') return 0;
      const goals = goalCounts.get(`${teamId}:${player.id}`) ?? 0;
      const basePos =
        player.position === 'FW' ? 3.2 : player.position === 'MF' ? 1.5 : 0.45;
      const synBonus =
        teamId === userClubId ? (synergyBonusByPlayerId.get(player.id) ?? 0) : 0;
      const effAtt = Math.min(99, player.att + synBonus);
      const attFactor = Math.max(0.5, (effAtt - 55) / 25);
      const minScale = Math.max(0.25, minutesPlayed / 90);
      const roleGoalShare = shareMods?.[player.id]?.goalMult ?? 1.0;
      return basePos * attFactor * minScale * roleGoalShare + goals * 2.4;
    });
    const totalWeight = xgWeights.reduce((a, b) => a + b, 0) || 1;

    return allParticipants.map(
      ({ player: p, subPosition, isSub, minutesPlayed }, idx) => {
        const goals = goalCounts.get(`${teamId}:${p.id}`) ?? 0;
        const assists = assistCounts.get(`${teamId}:${p.id}`) ?? 0;
        const playerXg =
          p.position === 'GK'
            ? 0
            : Math.round(teamXg * (xgWeights[idx] / totalWeight) * 100) / 100;

        const isUserPlayer = teamId === userClubId;
        const synBonus = isUserPlayer
          ? (synergyBonusByPlayerId.get(p.id) ?? 0)
          : 0;
        const devCoachLift =
          isUserPlayer && userStaffCoachId
            ? getDevCoachPlayerBonus(p, userStaffCoachId)
            : 0;
        const effectiveOvr = Math.min(99, p.ovr + synBonus + devCoachLift);
        const ovrTerm =
          effectiveOvr >= 78
            ? Math.min(0.28, (effectiveOvr - 78) * 0.02)
            : (effectiveOvr - 78) * 0.012;
        const synergyPerfLift =
          (synBonus >= 4
            ? 0.24
            : synBonus >= 3
              ? 0.18
              : synBonus >= 2
                ? 0.11
                : 0) + (devCoachLift > 0 ? 0.08 : 0);

        const base = 6.32 + ovrTerm + teamResultMod + synergyPerfLift;
        const contrib = goals * 1.15 + assists * 0.72;
        const defBonus =
          cleanSheet &&
          minutesPlayed >= 30 &&
          (p.position === 'GK' || p.position === 'DF')
            ? 0.55
            : cleanSheet && minutesPlayed >= 30 && p.position === 'MF'
              ? 0.14
              : ga === 1 &&
                  gf > ga &&
                  minutesPlayed >= 30 &&
                  (p.position === 'GK' || p.position === 'DF')
                ? 0.16
                : ga >= 3 && (p.position === 'GK' || p.position === 'DF')
                  ? -0.45
                  : 0;
        const jokerEnergyBonus = isSub && goals + assists > 0 ? 0.25 : 0;
        const roleRatingMod = shareMods?.[p.id]?.ratingMod ?? 0;
        const disciplineMod = disciplineMods.get(p.id) ?? 0;
        const noise = (rng() - 0.5) * 0.7;
        const rating =
          Math.round(
            clamp(
              base + contrib + defBonus + jokerEnergyBonus + roleRatingMod + disciplineMod + noise,
              4.2,
              10.0,
            ) * 10,
          ) / 10;

        return {
          playerId: p.id,
          playerName: formatPlayerRecordName(p),
          teamId,
          position: p.position,
          subPosition,
          rating,
          goals,
          assists,
          xg: playerXg,
          minutesPlayed,
          isSub,
          isLegend: p.isLegend,
          ...(p.classicEra ? { classicEra: p.classicEra } : {}),
        };
      },
    );
  };

  const allRatings = [
    ...scoreTeam(
      homeRoster,
      homeClub.id,
      homeFormation,
      homeGoals,
      awayGoals,
      homeXg,
      homeShareModifiers,
    ),
    ...scoreTeam(
      awayRoster,
      awayClub.id,
      awayFormation,
      awayGoals,
      homeGoals,
      awayXg,
      awayShareModifiers,
    ),
  ];

  let mom = allRatings[0];
  for (const r of allRatings) {
    if (
      r.rating > mom.rating ||
      (r.rating === mom.rating && r.goals + r.assists > mom.goals + mom.assists)
    ) {
      mom = r;
    }
  }

  return {
    playerRatings: allRatings,
    momPlayerId: mom?.playerId ?? '',
    momPlayerName: mom?.playerName ?? '',
    momRating: mom?.rating ?? 7.0,
  };
}

/**
 * Interactive 1st-Half Simulation (45 minutes) for User Matches -> returns LiveHalftimeState
 * ready for progressive real-time broadcast (0' -> 45') before pausing at Halftime.
 */
export function simulateFirstHalf(params: {
  fixture: Fixture;
  homeClub: Club;
  awayClub: Club;
  homeRoster: Player[];
  awayRoster: Player[];
  userContext: UserMatchContext;
  opponentUserContext?: UserMatchContext;
  rng?: () => number;
}): LiveHalftimeState {
  const {
    fixture,
    homeClub,
    awayClub,
    homeRoster,
    awayRoster,
    userContext,
    opponentUserContext,
    rng = Math.random,
  } = params;

  const isHomeUser = fixture.homeTeamId === userContext.userClubId;
  const isAwayUser = fixture.awayTeamId === userContext.userClubId;

  const resolved = resolveMatchStrengths({
    homeClub,
    awayClub,
    homeRoster,
    awayRoster,
    isHomeUser,
    isAwayUser,
    userContext,
    opponentUserContext,
    isSecondHalf: false,
    evalMinute: 28,
    neutralVenue: fixture.neutralVenue,
  });

  const { lambdaHome, lambdaAway } = computeExpectedGoals(
    resolved.home,
    resolved.away,
  );

  // 1st half carries ~46% of total match xG
  const h1Xg = Math.round(lambdaHome * 0.46 * 100) / 100;
  const a1Xg = Math.round(lambdaAway * 0.46 * 100) / 100;

  const homeGoals = samplePoisson(h1Xg, rng);
  const awayGoals = samplePoisson(a1Xg, rng);

  const homeShots = Math.max(
    homeGoals + 1,
    Math.round((h1Xg * 6.5 + rng() * 3) * resolved.homeShotVolumeMult),
  );
  const awayShots = Math.max(
    awayGoals + 1,
    Math.round((a1Xg * 6.3 + rng() * 3) * resolved.awayShotVolumeMult),
  );
  const homeShotsOnTarget = Math.min(
    homeShots,
    Math.max(homeGoals, Math.round(homeShots * (0.265 + rng() * 0.15))),
  );
  const awayShotsOnTarget = Math.min(
    awayShots,
    Math.max(awayGoals, Math.round(awayShots * (0.265 + rng() * 0.15))),
  );

  const homeTraitForGoals = isHomeUser
    ? userContext.managerTraitId
    : opponentUserContext?.managerTraitId ?? userContext.managerTraitId;
  const awayTraitForGoals = isAwayUser
    ? userContext.managerTraitId
    : opponentUserContext?.managerTraitId ?? userContext.managerTraitId;

  const homeEventRoster1st = isHomeUser
    ? applyUserSynergyToRoster(homeRoster, userContext)
    : opponentUserContext
      ? applyUserSynergyToRoster(homeRoster, opponentUserContext)
      : homeRoster;
  const awayEventRoster1st = isAwayUser
    ? applyUserSynergyToRoster(awayRoster, userContext)
    : opponentUserContext
      ? applyUserSynergyToRoster(awayRoster, opponentUserContext)
      : awayRoster;

  const events: MatchEvent[] = [
    {
      minute: 0,
      half: 1,
      type: 'kickoff',
      teamId: homeClub.id,
      teamShortName: homeClub.shortName,
      teamColor: homeClub.primaryColor,
      isUserTeam: isHomeUser,
      description: `휘슬! ${homeClub.name} (${formatFormationShort(resolved.homeFormation)} · ${TACTICS[resolved.homeTactic].shortName}) vs ${awayClub.name} (${formatFormationShort(resolved.awayFormation)} · ${TACTICS[resolved.awayTactic].shortName}) 킥오프!`,
    },
    ...(resolved.aiPreMatchCounter
      ? [
          {
            minute:
              resolved.aiPreMatchCounter.timing === 'first_half' &&
              resolved.aiPreMatchCounter.minute > 0
                ? resolved.aiPreMatchCounter.minute
                : 1,
            half: 1 as const,
            type: 'sub' as const,
            teamId: isHomeUser ? awayClub.id : homeClub.id,
            teamShortName: isHomeUser ? awayClub.shortName : homeClub.shortName,
            teamColor: isHomeUser ? awayClub.primaryColor : homeClub.primaryColor,
            isUserTeam: false,
            description: `⚡ ${resolved.aiPreMatchCounter.headline}`,
          },
        ]
      : []),
    ...generateHalfGoalEvents({
      goals: homeGoals,
      half: 1,
      club: homeClub,
      roster: homeEventRoster1st,
      defendingRoster: awayEventRoster1st,
      tactic: resolved.homeTactic,
      managerTraitId: homeTraitForGoals,
      isUser: isHomeUser,
      markedTargetId: resolved.homeMarkedTargetId,
      markedTargetMult: resolved.homeMarkedTargetMult,
      playerShareModifiers: resolved.homeShareModifiers,
      setPieceTakers: resolved.homeSetPieceTakers,
      rng,
    }),
    ...generateHalfGoalEvents({
      goals: awayGoals,
      half: 1,
      club: awayClub,
      roster: awayEventRoster1st,
      defendingRoster: homeEventRoster1st,
      tactic: resolved.awayTactic,
      managerTraitId: awayTraitForGoals,
      isUser: isAwayUser,
      markedTargetId: resolved.awayMarkedTargetId,
      markedTargetMult: resolved.awayMarkedTargetMult,
      playerShareModifiers: resolved.awayShareModifiers,
      setPieceTakers: resolved.awaySetPieceTakers,
      rng,
    }),
    ...generateHalfFlavorEvents({
      half: 1,
      homeClub,
      awayClub,
      homeRoster: homeEventRoster1st,
      awayRoster: awayEventRoster1st,
      homeTactic: resolved.homeTactic,
      awayTactic: resolved.awayTactic,
      isHomeUser,
      isAwayUser,
      managerTraitId: userContext.managerTraitId,
      homeShots,
      awayShots,
      homeShotsOnTarget,
      awayShotsOnTarget,
      homeXg: h1Xg,
      awayXg: a1Xg,
      homeGoals,
      awayGoals,
      homeMarkedTargetId: resolved.homeMarkedTargetId,
      homeMarkedTargetMult: resolved.homeMarkedTargetMult,
      awayMarkedTargetId: resolved.awayMarkedTargetId,
      awayMarkedTargetMult: resolved.awayMarkedTargetMult,
      homeShareModifiers: resolved.homeShareModifiers,
      awayShareModifiers: resolved.awayShareModifiers,
      homeSetPieceTakers: resolved.homeSetPieceTakers,
      awaySetPieceTakers: resolved.awaySetPieceTakers,
      homeYellowCardRiskBonus: resolved.homeYellowCardRiskBonus,
      awayYellowCardRiskBonus: resolved.awayYellowCardRiskBonus,
      homePossession: resolved.homePossession,
      rng,
    }),
    {
      minute: 45,
      half: 1,
      type: 'halftime',
      teamId: homeClub.id,
      description: `전반 종료 (${homeClub.shortName} ${homeGoals} - ${awayGoals} ${awayClub.shortName}). 하프타임 라커룸으로 이동합니다.`,
    },
  ];

  events.sort((a, b) => {
    if (a.minute !== b.minute) return a.minute - b.minute;
    if (a.type === 'kickoff') return -1;
    if (b.type === 'kickoff') return 1;
    if (a.type === 'halftime') return 1;
    if (b.type === 'halftime') return -1;
    return 0;
  });

  const oppClub1st = isHomeUser ? awayClub : homeClub;
  const oppManager1st = getClubManager(oppClub1st);
  const userZones = resolved.unifiedMatchup
    ? resolved.unifiedMatchup.zones.map((z) => ({
        label: z.label,
        delta: isHomeUser ? z.delta : -z.delta,
      }))
    : [];
  const weakestZone = [...userZones].sort((a, b) => a.delta - b.delta)[0];
  const strongestZone = [...userZones].sort((a, b) => b.delta - a.delta)[0];

  const tacticalHintContext: LiveHalftimeHintContext = {
    oppManagerName: oppManager1st.name,
    oppManagerOvr: oppManager1st.ovr,
    weakestZoneLabel: weakestZone && weakestZone.delta <= -3 ? weakestZone.label : undefined,
    strongestZoneLabel: strongestZone && strongestZone.delta >= 3 ? strongestZone.label : undefined,
    zonesFor: isHomeUser ? 'home' : 'away',
  };
  const homePossession = computeRealisticPossession(
    resolved.rawPossEdge +
      computeMatchFlowPossessionJitter(
        `${fixture.id}|h1|${fixture.round}|${homeGoals}-${awayGoals}|${homeShots}-${awayShots}`,
      ),
  );
  const hintData = buildHalftimeTacticalHint({
    userTactic: userContext.tactic,
    oppTactic: isHomeUser ? resolved.awayTactic : resolved.homeTactic,
    userFormation: userContext.formation,
    oppFormation: isHomeUser ? resolved.awayFormation : resolved.homeFormation,
    userGoals: isHomeUser ? homeGoals : awayGoals,
    oppGoals: isHomeUser ? awayGoals : homeGoals,
    userXg: isHomeUser ? h1Xg : a1Xg,
    oppXg: isHomeUser ? a1Xg : h1Xg,
    userShots: isHomeUser ? homeShots : awayShots,
    oppShots: isHomeUser ? awayShots : homeShots,
    userPossession: isHomeUser ? homePossession : 100 - homePossession,
    ...tacticalHintContext,
  });

  return {
    fixtureId: fixture.id,
    round: fixture.round,
    homeTeamId: fixture.homeTeamId,
    awayTeamId: fixture.awayTeamId,
    ...(fixture.neutralVenue ? { neutralVenue: true } : {}),
    isUserHome: isHomeUser,
    homeGoals,
    awayGoals,
    homeXg: h1Xg,
    awayXg: a1Xg,
    homePossession,
    homeShots,
    awayShots,
    homeShotsOnTarget,
    awayShotsOnTarget,
    homeTactic: resolved.homeTactic,
    awayTactic: resolved.awayTactic,
    homeFormation: resolved.homeFormation,
    awayFormation: resolved.awayFormation,
    firstHalfEvents: events,
    tacticalHint: hintData.hint,
    recommendedTactic: hintData.recommendedTactic,
    recommendedFormation: hintData.recommendedFormation,
    tacticalHintContext,
    halftimeSubsMade: 0,
    liveSubs: [],
    userTacticAtKickoff: userContext.tactic,
    userFormationAtKickoff: userContext.formation,
    ...(resolved.aiPreMatchCounter
      ? { aiPreMatchCounter: resolved.aiPreMatchCounter }
      : {}),
    ...(userContext.spotlightInfo ? { spotlightInfo: userContext.spotlightInfo } : {}),
    phase: 'first_half',
  };
}

/**
 * Completes the 2nd Half (46'~90') after Halftime tactical/formation/sub adjustments.
 * Both user and opposing AI Manager actively read the 1st half and make simultaneous halftime moves!
 */
export function simulateSecondHalf(params: {
  halftime: LiveHalftimeState;
  homeClub: Club;
  awayClub: Club;
  homeRoster: Player[];
  awayRoster: Player[];
  userContext: UserMatchContext;
  opponentUserContext?: UserMatchContext;
  opponentHalftimeSubs?: { outPlayerName: string; inPlayerName: string }[];
  rng?: () => number;
}): MatchResult {
  const {
    halftime,
    homeClub,
    awayClub,
    homeRoster,
    awayRoster,
    userContext,
    opponentUserContext,
    opponentHalftimeSubs = [],
    rng = Math.random,
  } = params;

  const isHomeUser = halftime.isUserHome;
  const isAwayUser = !isHomeUser;
  const userClub = isHomeUser ? homeClub : awayClub;
  const oppClub = isHomeUser ? awayClub : homeClub;
  const oppFullRoster = isHomeUser ? awayRoster : homeRoster;
  const oppManager = getClubManager(oppClub);

  // Active AI Manager Halftime Counterplay (League + Cup + UCL + Dream Match)
  // In 1v1 PvP (opponentUserContext provided), bypass AI counterplay completely and honor the human opponent's choices!
  const aiStarters1st = oppFullRoster.slice(0, 11);
  const aiBench1st = oppFullRoster.slice(11);
  const aiHalftimeAdjustment: AiHalftimeAdjustment | null =
    !opponentUserContext && aiStarters1st.length >= 11
      ? decideAiHalftimeAdjustment({
          aiManager: oppManager,
          aiStarters: aiStarters1st,
          aiBench: aiBench1st,
          aiFormation: isHomeUser ? halftime.awayFormation : halftime.homeFormation,
          aiTactic: isHomeUser ? halftime.awayTactic : halftime.homeTactic,
          userStarters:
            userContext.firstHalfStarters && userContext.firstHalfStarters.length >= 11
              ? userContext.firstHalfStarters
              : userContext.starters,
          userFormation: halftime.userFormationAtKickoff,
          userTactic: halftime.userTacticAtKickoff,
          userManagerTraitId: userContext.managerTraitId,
          aiGoals: isHomeUser ? halftime.awayGoals : halftime.homeGoals,
          userGoals: isHomeUser ? halftime.homeGoals : halftime.awayGoals,
          aiXg: isHomeUser ? halftime.awayXg : halftime.homeXg,
          userXg: isHomeUser ? halftime.homeXg : halftime.awayXg,
          aiPossession: isHomeUser ? 100 - halftime.homePossession : halftime.homePossession,
          rng,
        })
      : null;

  const effectiveOppRoster2nd =
    opponentUserContext && opponentUserContext.starters.length > 0
      ? opponentUserContext.starters
      : aiHalftimeAdjustment?.updatedStarters && aiHalftimeAdjustment.updatedStarters.length >= 11
        ? aiHalftimeAdjustment.updatedStarters
        : oppFullRoster;

  // v12.88 callers hand the half-time subs in both places (the record and the user context): one
  // change is one sub (it was listed twice in the timeline and counted twice toward the limit)
  const existingLiveSubs: LiveSubRecord[] = [];
  const seenLiveSubKeys = new Set<string>();
  for (const rec of [...(halftime.liveSubs ?? []), ...(userContext.liveSubs ?? [])]) {
    const key = `${rec.minute}|${rec.outPlayerId}|${rec.inPlayerId}`;
    if (seenLiveSubKeys.has(key)) continue;
    seenLiveSubKeys.add(key);
    existingLiveSubs.push(rec);
  }
  const htSubIds = userContext.halftimeSubIds ?? [];
  const enteredAtMinute: Record<string, number> = {};
  const freshSubEntryMap = new Map<string, number>();

  for (const id of htSubIds) {
    enteredAtMinute[id] = 45;
    freshSubEntryMap.set(id, 45);
  }
  for (const rec of existingLiveSubs) {
    enteredAtMinute[rec.inPlayerId] = rec.minute;
    freshSubEntryMap.set(rec.inPlayerId, rec.minute);
  }

  const opponentEnteredAtMinute: Record<string, number> = {};
  const opponentFreshSubEntryMap = new Map<string, number>();
  for (const id of opponentUserContext?.halftimeSubIds ?? []) {
    opponentEnteredAtMinute[id] = 45;
    opponentFreshSubEntryMap.set(id, 45);
  }

  // Optional auto-subs (used on instant finish from 1st half / halftime)
  let autoSubs: LiveSubRecord[] = [];
  let effectiveUserEndingRoster = [...userContext.starters];
  if (
    userContext.allowAutoSubs &&
    userContext.bench &&
    userContext.bench.length > 0 &&
    halftime.halftimeSubsMade < 3
  ) {
    const userScoreDiffHt = isHomeUser
      ? halftime.homeGoals - halftime.awayGoals
      : halftime.awayGoals - halftime.homeGoals;
    const planned = planAutoSubstitutions({
      starters: userContext.starters,
      bench: userContext.bench,
      formation: userContext.formation,
      tactic: userContext.tactic,
      managerTraitId: userContext.managerTraitId,
      existingSubsCount: halftime.halftimeSubsMade,
      substitutionPolicy: userContext.playerTactics?.substitutionPolicy ?? null,
      focusedDevelopmentPlayerIds: userContext.focusedDevelopmentPlayerIds,
      roleStaminaMultByPlayerId: userContext.playerTactics
        ? buildRoleStaminaMultMap(userContext.playerTactics)
        : undefined,
      teamStyleStaminaMult: resolveTeamStyleStaminaMultFor(userContext.tactic, userContext.teamStyle),
      scoreDiff: userScoreDiffHt,
      rng,
    });
    autoSubs = planned.subs;
    effectiveUserEndingRoster = planned.endingStarters;
    for (const rec of autoSubs) {
      enteredAtMinute[rec.inPlayerId] = rec.minute;
      freshSubEntryMap.set(rec.inPlayerId, rec.minute);
    }
  }

  let oppAutoSubs: LiveSubRecord[] = [];
  let effectiveOppEndingRoster = [...effectiveOppRoster2nd];
  if (
    opponentUserContext?.allowAutoSubs &&
    opponentUserContext.bench &&
    opponentUserContext.bench.length > 0 &&
    (opponentUserContext.halftimeSubsMade ?? 0) < 3
  ) {
    const oppScoreDiffHt = isHomeUser
      ? halftime.awayGoals - halftime.homeGoals
      : halftime.homeGoals - halftime.awayGoals;
    const plannedOpp = planAutoSubstitutions({
      starters: opponentUserContext.starters,
      bench: opponentUserContext.bench,
      formation: opponentUserContext.formation,
      tactic: opponentUserContext.tactic,
      managerTraitId: opponentUserContext.managerTraitId,
      existingSubsCount: opponentUserContext.halftimeSubsMade ?? 0,
      substitutionPolicy: opponentUserContext.playerTactics?.substitutionPolicy ?? null,
      focusedDevelopmentPlayerIds: opponentUserContext.focusedDevelopmentPlayerIds,
      roleStaminaMultByPlayerId: opponentUserContext.playerTactics
        ? buildRoleStaminaMultMap(opponentUserContext.playerTactics)
        : undefined,
      teamStyleStaminaMult: resolveTeamStyleStaminaMultFor(
        opponentUserContext.tactic,
        opponentUserContext.teamStyle,
      ),
      scoreDiff: oppScoreDiffHt,
      rng,
    });
    oppAutoSubs = plannedOpp.subs;
    effectiveOppEndingRoster = plannedOpp.endingStarters;
    for (const rec of oppAutoSubs) {
      opponentEnteredAtMinute[rec.inPlayerId] = rec.minute;
      opponentFreshSubEntryMap.set(rec.inPlayerId, rec.minute);
    }
  }

  const allSubs = [...existingLiveSubs, ...autoSubs];
  const totalSubsMade = Math.max(halftime.halftimeSubsMade, allSubs.length);

  const halftimeAdjusted =
    userContext.tactic !== halftime.userTacticAtKickoff ||
    userContext.formation !== halftime.userFormationAtKickoff ||
    totalSubsMade > 0;
  // v12.91 what the record calls a half-time change: a new tactic or shape, or a man changed at the break
  // (the coach's automatic second-half subs are not one). The strength above keeps its old reading.
  const changedAtHalftime =
    userContext.tactic !== halftime.userTacticAtKickoff ||
    userContext.formation !== halftime.userFormationAtKickoff ||
    halftime.halftimeSubsMade > 0 ||
    htSubIds.length > 0;

  const oppTotalSubsMade =
    (opponentUserContext?.halftimeSubsMade ?? 0) + oppAutoSubs.length;
  const oppHalftimeAdjusted = opponentUserContext
    ? Boolean(
        opponentUserContext.halftimeAdjusted ||
          opponentUserContext.tactic !== (isHomeUser ? halftime.awayTactic : halftime.homeTactic) ||
          opponentUserContext.formation !== (isHomeUser ? halftime.awayFormation : halftime.homeFormation) ||
          oppTotalSubsMade > 0,
      )
    : false;

  const oppChangedAtHalftime =
    oppHalftimeAdjusted &&
    Boolean(
      opponentUserContext?.halftimeAdjusted ||
        opponentUserContext?.tactic !== (isHomeUser ? halftime.awayTactic : halftime.homeTactic) ||
        opponentUserContext?.formation !== (isHomeUser ? halftime.awayFormation : halftime.homeFormation) ||
        (opponentUserContext?.halftimeSubsMade ?? 0) > 0 ||
        opponentHalftimeSubs.length > 0,
    );

  const homeRoster2nd = isHomeUser ? effectiveUserEndingRoster : effectiveOppEndingRoster;
  const awayRoster2nd = isAwayUser ? effectiveUserEndingRoster : effectiveOppEndingRoster;

  const resolved = resolveMatchStrengths({
    homeClub,
    awayClub,
    homeRoster: homeRoster2nd,
    awayRoster: awayRoster2nd,
    isHomeUser,
    isAwayUser,
    userContext: {
      ...userContext,
      starters: effectiveUserEndingRoster,
      halftimeAdjusted,
      halftimeSubsMade: totalSubsMade,
      preMatchGambit: null,
      spotlightInfo: userContext.spotlightInfo ?? halftime.spotlightInfo ?? null,
    },
    opponentUserContext: opponentUserContext
      ? {
          ...opponentUserContext,
          halftimeAdjusted: oppHalftimeAdjusted,
          halftimeSubsMade: oppTotalSubsMade,
        }
      : undefined,
    isSecondHalf: true,
    scoreDiffHome: halftime.homeGoals - halftime.awayGoals,
    evalMinute: 72,
    enteredAtMinute,
    opponentEnteredAtMinute,
    aiOverrideFormation: aiHalftimeAdjustment?.newFormation,
    aiOverrideTactic: aiHalftimeAdjustment?.newTactic,
    aiHalftimeAdjusted: Boolean(aiHalftimeAdjustment),
    neutralVenue: halftime.neutralVenue,
  });

  const { lambdaHome, lambdaAway } = computeExpectedGoals(
    resolved.home,
    resolved.away,
  );

  // 2nd half carries ~54% of total match xG (fatigue opens spaces)
  const h2Xg = Math.round(lambdaHome * 0.54 * 100) / 100;
  const a2Xg = Math.round(lambdaAway * 0.54 * 100) / 100;

  const h2Goals = samplePoisson(h2Xg, rng);
  const a2Goals = samplePoisson(a2Xg, rng);

  const h2Shots = Math.max(
    h2Goals + 1,
    Math.round((h2Xg * 6.5 + rng() * 3) * resolved.homeShotVolumeMult),
  );
  const a2Shots = Math.max(
    a2Goals + 1,
    Math.round((a2Xg * 6.3 + rng() * 3) * resolved.awayShotVolumeMult),
  );
  const h2Sot = Math.min(
    h2Shots,
    Math.max(h2Goals, Math.round(h2Shots * (0.265 + rng() * 0.15))),
  );
  const a2Sot = Math.min(
    a2Shots,
    Math.max(a2Goals, Math.round(a2Shots * (0.265 + rng() * 0.15))),
  );

  const totalHomeGoals = halftime.homeGoals + h2Goals;
  const totalAwayGoals = halftime.awayGoals + a2Goals;
  const totalHomeXg = Math.round((halftime.homeXg + h2Xg) * 100) / 100;
  const totalAwayXg = Math.round((halftime.awayXg + a2Xg) * 100) / 100;
  const h2Possession = computeRealisticPossession(
    resolved.rawPossEdge +
      computeMatchFlowPossessionJitter(
        `${halftime.fixtureId}|h2|${halftime.round}|${h2Goals}-${a2Goals}|${h2Shots}-${a2Shots}`,
      ),
  );
  const avgPossession = Math.round(
    (halftime.homePossession + h2Possession) / 2,
  );

  const secondHalfEvents: MatchEvent[] = [];

  if (changedAtHalftime) {
    secondHalfEvents.push({
      minute: 46,
      half: 2,
      type: 'sub',
      teamId: userContext.userClubId,
      teamShortName: userClub.shortName,
      teamColor: userClub.primaryColor,
      isUserTeam: true,
      description: `하프타임 전술 지시 (${formatFormationShort(userContext.formation)} · ${TACTICS[userContext.tactic].shortName}${halftime.halftimeSubsMade > 0 ? ` · 교체 ${halftime.halftimeSubsMade}명` : ''})`,
    });
  }

  if (opponentUserContext && oppChangedAtHalftime) {
    const oppSubsCount = Math.max(
      opponentUserContext.halftimeSubsMade ?? 0,
      opponentHalftimeSubs.length,
    );
    secondHalfEvents.push({
      minute: 46,
      half: 2,
      type: 'sub',
      teamId: oppClub.id,
      teamShortName: oppClub.shortName,
      teamColor: oppClub.primaryColor,
      isUserTeam: false,
      description: `하프타임 전술 지시 (${formatFormationShort(opponentUserContext.formation)} · ${TACTICS[opponentUserContext.tactic].shortName}${oppSubsCount > 0 ? ` · 교체 ${oppSubsCount}명` : ''})`,
    });
    for (const s of opponentHalftimeSubs) {
      secondHalfEvents.push({
        minute: 46,
        half: 2,
        type: 'sub',
        teamId: oppClub.id,
        teamShortName: oppClub.shortName,
        teamColor: oppClub.primaryColor,
        isUserTeam: false,
        subOutName: s.outPlayerName,
        subInName: s.inPlayerName,
        description: substitutionLine(`${homeClub.id}|${awayClub.id}|46|${s.inPlayerName}`, s.outPlayerName, s.inPlayerName, oppClub.shortName),
      });
    }
  } else if (aiHalftimeAdjustment) {
    secondHalfEvents.push({
      minute: 46,
      half: 2,
      type: 'sub',
      teamId: oppClub.id,
      teamShortName: oppClub.shortName,
      teamColor: oppClub.primaryColor,
      isUserTeam: false,
      description: aiHalftimeAdjustment.headline,
    });
    for (const s of aiHalftimeAdjustment.subsMade) {
      secondHalfEvents.push({
        minute: 46,
        half: 2,
        type: 'sub',
        teamId: oppClub.id,
        teamShortName: oppClub.shortName,
        teamColor: oppClub.primaryColor,
        isUserTeam: false,
        subOutName: s.outPlayerName,
        subInName: s.inPlayerName,
        description: substitutionLine(`${homeClub.id}|${awayClub.id}|46|${s.inPlayerName}`, s.outPlayerName, s.inPlayerName, oppClub.shortName),
      });
    }
  }

  for (const rec of allSubs) {
    secondHalfEvents.push({
      minute: rec.minute,
      half: 2,
      type: 'sub',
      teamId: userContext.userClubId,
      teamShortName: userClub.shortName,
      teamColor: userClub.primaryColor,
      isUserTeam: true,
      subOutName: rec.outPlayerName,
      subInName: rec.inPlayerName,
      description: substitutionLine(`${homeClub.id}|${awayClub.id}|${rec.minute}|${rec.inPlayerName}`, rec.outPlayerName, rec.inPlayerName),
    });
  }

  for (const rec of oppAutoSubs) {
    secondHalfEvents.push({
      minute: rec.minute,
      half: 2,
      type: 'sub',
      teamId: oppClub.id,
      teamShortName: oppClub.shortName,
      teamColor: oppClub.primaryColor,
      isUserTeam: false,
      subOutName: rec.outPlayerName,
      subInName: rec.inPlayerName,
      description: substitutionLine(`${homeClub.id}|${awayClub.id}|${rec.minute}|${rec.inPlayerName}`, rec.outPlayerName, rec.inPlayerName, oppClub.shortName),
    });
  }

  const benchById = new Map((userContext.bench ?? []).map((p) => [p.id, p]));
  const userRosterAtMin = (minute: number): Player[] => {
    const cur = [...userContext.starters];
    for (const rec of autoSubs) {
      if (minute >= rec.minute) {
        const bp = benchById.get(rec.inPlayerId);
        if (bp) cur[rec.slotIndex] = bp;
      }
    }
    return applyUserSynergyToRoster(cur, userContext);
  };

  const oppBenchById = new Map((opponentUserContext?.bench ?? []).map((p) => [p.id, p]));
  const oppRosterAtMin =
    opponentUserContext && oppAutoSubs.length > 0
      ? (minute: number): Player[] => {
          const cur = [...opponentUserContext.starters];
          for (const rec of oppAutoSubs) {
            if (minute >= rec.minute) {
              const bp = oppBenchById.get(rec.inPlayerId);
              if (bp) cur[rec.slotIndex] = bp;
            }
          }
          return applyUserSynergyToRoster(cur, opponentUserContext);
        }
      : undefined;

  const homeEventRoster2nd = isHomeUser
    ? applyUserSynergyToRoster(homeRoster2nd, userContext)
    : opponentUserContext
      ? applyUserSynergyToRoster(homeRoster2nd, opponentUserContext)
      : homeRoster2nd;
  const awayEventRoster2nd = isAwayUser
    ? applyUserSynergyToRoster(awayRoster2nd, userContext)
    : opponentUserContext
      ? applyUserSynergyToRoster(awayRoster2nd, opponentUserContext)
      : awayRoster2nd;

  secondHalfEvents.push(
    ...generateHalfGoalEvents({
      goals: h2Goals,
      half: 2,
      club: homeClub,
      roster: homeEventRoster2nd,
      defendingRoster: awayEventRoster2nd,
      tactic: resolved.homeTactic,
      managerTraitId: isHomeUser
        ? userContext.managerTraitId
        : opponentUserContext?.managerTraitId ?? userContext.managerTraitId,
      isUser: isHomeUser,
      freshSubEntryMinute: isHomeUser
        ? freshSubEntryMap
        : opponentUserContext
          ? opponentFreshSubEntryMap
          : undefined,
      rosterAtMinute: isHomeUser ? userRosterAtMin : oppRosterAtMin,
      markedTargetId: resolved.homeMarkedTargetId,
      markedTargetMult: resolved.homeMarkedTargetMult,
      playerShareModifiers: resolved.homeShareModifiers,
      setPieceTakers: resolved.homeSetPieceTakers,
      rng,
    }),
    ...generateHalfGoalEvents({
      goals: a2Goals,
      half: 2,
      club: awayClub,
      roster: awayEventRoster2nd,
      defendingRoster: homeEventRoster2nd,
      tactic: resolved.awayTactic,
      managerTraitId: isAwayUser
        ? userContext.managerTraitId
        : opponentUserContext?.managerTraitId ?? userContext.managerTraitId,
      isUser: isAwayUser,
      freshSubEntryMinute: isAwayUser
        ? freshSubEntryMap
        : opponentUserContext
          ? opponentFreshSubEntryMap
          : undefined,
      rosterAtMinute: isAwayUser ? userRosterAtMin : oppRosterAtMin,
      markedTargetId: resolved.awayMarkedTargetId,
      markedTargetMult: resolved.awayMarkedTargetMult,
      playerShareModifiers: resolved.awayShareModifiers,
      setPieceTakers: resolved.awaySetPieceTakers,
      rng,
    }),
    ...generateHalfFlavorEvents({
      half: 2,
      homeClub,
      awayClub,
      homeRoster: homeEventRoster2nd,
      awayRoster: awayEventRoster2nd,
      homeTactic: resolved.homeTactic,
      awayTactic: resolved.awayTactic,
      isHomeUser,
      isAwayUser,
      managerTraitId: userContext.managerTraitId,
      homeShots: h2Shots,
      awayShots: a2Shots,
      homeShotsOnTarget: h2Sot,
      awayShotsOnTarget: a2Sot,
      homeXg: h2Xg,
      awayXg: a2Xg,
      homeGoals: h2Goals,
      awayGoals: a2Goals,
      homeMarkedTargetId: resolved.homeMarkedTargetId,
      homeMarkedTargetMult: resolved.homeMarkedTargetMult,
      awayMarkedTargetId: resolved.awayMarkedTargetId,
      awayMarkedTargetMult: resolved.awayMarkedTargetMult,
      homeShareModifiers: resolved.homeShareModifiers,
      awayShareModifiers: resolved.awayShareModifiers,
      homeSetPieceTakers: resolved.homeSetPieceTakers,
      awaySetPieceTakers: resolved.awaySetPieceTakers,
      homeYellowCardRiskBonus: resolved.homeYellowCardRiskBonus,
      awayYellowCardRiskBonus: resolved.awayYellowCardRiskBonus,
      homePossession: resolved.homePossession,
      priorEvents: halftime.firstHalfEvents,
      rng,
    }),
    {
      minute: 90,
      half: 2,
      type: 'fulltime',
      teamId: homeClub.id,
      description: `경기 종료! 최종 스코어 ${homeClub.shortName} ${totalHomeGoals} - ${totalAwayGoals} ${awayClub.shortName}.`,
    },
  );

  const oppSquad2nd = [
    ...oppFullRoster,
    ...(opponentUserContext?.bench ?? []),
    ...(opponentUserContext?.firstHalfStarters ?? []),
    ...(aiHalftimeAdjustment?.updatedBench ?? []),
  ];
  settleEventSubjects({
    events: secondHalfEvents,
    told: halftime.firstHalfEvents,
    sides: [
      {
        teamId: userContext.userClubId,
        lineup: userContext.starters,
        squad: [...(userContext.bench ?? []), ...(userContext.firstHalfStarters ?? [])],
      },
      { teamId: oppClub.id, lineup: effectiveOppRoster2nd, squad: oppSquad2nd },
    ],
  });
  reconcileRedCardsInPlace(secondHalfEvents);
  secondHalfEvents.sort((a, b) => {
    if (a.minute !== b.minute) return a.minute - b.minute;
    if (a.type === 'sub') return -1;
    if (b.type === 'sub') return 1;
    if (a.type === 'fulltime') return 1;
    if (b.type === 'fulltime') return -1;
    return 0;
  });

  const allEvents = [...halftime.firstHalfEvents, ...secondHalfEvents];

  const ratingsInfo = buildPlayerRatings({
    homeClub,
    awayClub,
    homeRoster: homeRoster2nd,
    awayRoster: awayRoster2nd,
    homeFormation: resolved.homeFormation,
    awayFormation: resolved.awayFormation,
    homeGoals: totalHomeGoals,
    awayGoals: totalAwayGoals,
    homeXg: totalHomeXg,
    awayXg: totalAwayXg,
    events: allEvents,
    userClubId: userContext.userClubId,
    userSlotSynergies: userContext.slotSynergies,
    userStaffCoachId: userContext.staffCoachId ?? null,
    halftimeSubIds: htSubIds,
    firstHalfUserStarters:
      userContext.firstHalfStarters ?? userContext.starters,
    userLiveSubs: allSubs,
    userBench: userContext.bench,
    homeShareModifiers: resolved.homeShareModifiers,
    awayShareModifiers: resolved.awayShareModifiers,
    otherSide: {
      teamId: oppClub.id,
      firstHalfStarters:
        opponentUserContext?.firstHalfStarters && opponentUserContext.firstHalfStarters.length >= 11
          ? opponentUserContext.firstHalfStarters
          : aiStarters1st,
      liveSubs: oppAutoSubs,
      pool: opponentUserContext?.starters ?? [],
    },
    rng,
  });

  const activeSpotlight = userContext.spotlightInfo ?? halftime.spotlightInfo ?? null;

  const finalResult: MatchResult = {
    fixtureId: halftime.fixtureId,
    round: halftime.round,
    competition: halftime.competition,
    competitionLabel: halftime.competitionLabel,
    homeTeamId: halftime.homeTeamId,
    awayTeamId: halftime.awayTeamId,
    ...(halftime.neutralVenue ? { neutralVenue: true } : {}),
    homeGoals: totalHomeGoals,
    awayGoals: totalAwayGoals,
    homeGoals90: totalHomeGoals,
    awayGoals90: totalAwayGoals,
    homeXg: totalHomeXg,
    awayXg: totalAwayXg,
    homePossession: avgPossession,
    homeShots: halftime.homeShots + h2Shots,
    awayShots: halftime.awayShots + a2Shots,
    homeShotsOnTarget: halftime.homeShotsOnTarget + h2Sot,
    awayShotsOnTarget: halftime.awayShotsOnTarget + a2Sot,
    homeTactic: resolved.homeTactic,
    awayTactic: resolved.awayTactic,
    homeFormation: resolved.homeFormation,
    awayFormation: resolved.awayFormation,
    homeTacticBonus: resolved.home.tacticBonus,
    awayTacticBonus: resolved.away.tacticBonus,
    halftimeAdjusted: changedAtHalftime,
    ...(halftime.aiPreMatchCounter
      ? { aiPreMatchCounter: halftime.aiPreMatchCounter }
      : {}),
    ...(aiHalftimeAdjustment ? { aiHalftimeAdjustment } : {}),
    halftimeHomeGoals: halftime.homeGoals,
    halftimeAwayGoals: halftime.awayGoals,
    events: allEvents,
    ...ratingsInfo,
    ...(resolved.userRoleTurningPoints.length > 0
      ? { roleTurningPoints: resolved.userRoleTurningPoints }
      : {}),
  };

  const spotlightNote = buildSpotlightPostMatchSummary({
    spotlight: activeSpotlight,
    gambit: null,
    matchResult: finalResult,
    userClubId: userContext.userClubId,
  });

  return {
    ...finalResult,
    ...(activeSpotlight
      ? {
          spotlightTag: activeSpotlight.tag,
          spotlightBadge: `${activeSpotlight.icon} ${activeSpotlight.badgeLabel}`,
        }
      : {}),
    ...(spotlightNote ? { spotlightOutcomeNote: spotlightNote } : {}),
  };
}

/**
 * Re-simulates ONLY the remaining minutes (fromMinute + 1 .. 90') of an in-progress live 2nd half
 * after the user pauses and makes mid-second-half manual substitution(s).
 * Preserves all already-elapsed events (0' .. fromMinute), injects `🔄 OUT / IN` logs at `fromMinute`,
 * and reflects the fresh sub(s)' 100% stamina and joker goal impact for the rest of the match!
 */
export function resimulateRemainingSecondHalf(params: {
  halftime: LiveHalftimeState;
  currentResult: MatchResult;
  fromMinute: number;
  newSubs: LiveSubRecord[];
  allSubsSoFar: LiveSubRecord[];
  homeClub: Club;
  awayClub: Club;
  homeRoster: Player[];
  awayRoster: Player[];
  userContext: UserMatchContext;
  /**
   * v12.77 synced PvP: the other human manager's live context (1v1 · multi-league friend match). Left out
   * (single, story, dream) the opponent side reads as the club it always did, so those results never move.
   */
  opponentUserContext?: UserMatchContext;
  rng?: () => number;
}): MatchResult {
  const {
    halftime,
    currentResult,
    fromMinute,
    newSubs,
    allSubsSoFar,
    homeClub,
    awayClub,
    homeRoster,
    awayRoster,
    userContext,
    opponentUserContext,
    rng = Math.random,
  } = params;

  const isHomeUser = halftime.isUserHome;
  const isAwayUser = !isHomeUser;
  const userClub = isHomeUser ? homeClub : awayClub;
  const safeFrom = clamp(Math.floor(fromMinute), 46, 90);

  // Keep all events up to `safeFrom` (excluding fulltime)
  const keptEvents = currentResult.events.filter(
    (ev) => ev.type !== 'fulltime' && ev.minute <= safeFrom,
  );

  // Add live substitution logs at `safeFrom`
  const subLogs: MatchEvent[] = newSubs.map((rec) => ({
    minute: safeFrom,
    half: 2,
    type: 'sub',
    teamId: userContext.userClubId,
    teamShortName: userClub.shortName,
    teamColor: userClub.primaryColor,
    isUserTeam: true,
    subOutName: rec.outPlayerName,
    subInName: rec.inPlayerName,
    description: substitutionLine(`${homeClub.id}|${awayClub.id}|${safeFrom}|${rec.inPlayerName}`, rec.outPlayerName, rec.inPlayerName),
  }));

  const enteredAtMinute: Record<string, number> = {};
  const freshSubEntryMap = new Map<string, number>();
  for (const id of userContext.halftimeSubIds ?? []) {
    enteredAtMinute[id] = 45;
    freshSubEntryMap.set(id, 45);
  }
  for (const rec of allSubsSoFar) {
    enteredAtMinute[rec.inPlayerId] = rec.minute;
    freshSubEntryMap.set(rec.inPlayerId, rec.minute);
  }

  const remainingMinutes = Math.max(0, 90 - safeFrom);
  const remainingFraction = remainingMinutes / 90;
  const midRemaining = Math.min(88, Math.round((safeFrom + 90) / 2));

  const homeGoalsSoFar = keptEvents.filter(
    (e) => e.type === 'goal' && e.teamId === homeClub.id,
  ).length;
  const awayGoalsSoFar = keptEvents.filter(
    (e) => e.type === 'goal' && e.teamId === awayClub.id,
  ).length;

  const resolved = resolveMatchStrengths({
    homeClub,
    awayClub,
    homeRoster,
    awayRoster,
    isHomeUser,
    isAwayUser,
    // v12.77 synced PvP: each side keeps the half-time state its barrier gave it (a live order from one
    // manager never hands the other a half-time bonus or takes away his subs). Single / story / dream pass no
    // opponent context and keep the old reading: any live change counts as an adjustment.
    userContext: opponentUserContext
      ? {
          ...userContext,
          halftimeSubsMade: Math.max(userContext.halftimeSubsMade ?? 0, allSubsSoFar.length),
        }
      : {
          ...userContext,
          halftimeAdjusted: true,
          halftimeSubsMade: allSubsSoFar.length,
        },
    opponentUserContext,
    isSecondHalf: true,
    scoreDiffHome: homeGoalsSoFar - awayGoalsSoFar,
    evalMinute: midRemaining,
    enteredAtMinute,
    opponentEnteredAtMinute: opponentUserContext
      ? Object.fromEntries((opponentUserContext.halftimeSubIds ?? []).map((id) => [id, 45]))
      : undefined,
    neutralVenue: halftime.neutralVenue,
  });
  const opponentFreshSubEntryMap = opponentUserContext
    ? new Map<string, number>((opponentUserContext.halftimeSubIds ?? []).map((id) => [id, 45]))
    : undefined;

  const { lambdaHome, lambdaAway } = computeExpectedGoals(
    resolved.home,
    resolved.away,
  );

  const remHomeXg =
    remainingMinutes > 0
      ? Math.round(lambdaHome * remainingFraction * 1.12 * 100) / 100
      : 0;
  const remAwayXg =
    remainingMinutes > 0
      ? Math.round(lambdaAway * remainingFraction * 1.12 * 100) / 100
      : 0;

  const remHomeGoals = remainingMinutes > 0 ? samplePoisson(remHomeXg, rng) : 0;
  const remAwayGoals = remainingMinutes > 0 ? samplePoisson(remAwayXg, rng) : 0;

  // v12.51 a man already sent off takes no part in the rest of the half
  const { sentOff: sentOffSoFar } = collectMatchDiscipline(keptEvents);
  const homeEventRosterRem = (
    isHomeUser
      ? applyUserSynergyToRoster(homeRoster, userContext)
      : opponentUserContext
        ? applyUserSynergyToRoster(homeRoster, opponentUserContext)
        : homeRoster
  ).filter((p) => !sentOffSoFar.has(p.id));
  const awayEventRosterRem = (
    isAwayUser
      ? applyUserSynergyToRoster(awayRoster, userContext)
      : opponentUserContext
        ? applyUserSynergyToRoster(awayRoster, opponentUserContext)
        : awayRoster
  ).filter((p) => !sentOffSoFar.has(p.id));
  // v12.77 a human opponent's goals carry his own manager trait (an AI side keeps the old reading)
  const homeTraitRem =
    !isHomeUser && opponentUserContext ? opponentUserContext.managerTraitId : userContext.managerTraitId;
  const awayTraitRem =
    !isAwayUser && opponentUserContext ? opponentUserContext.managerTraitId : userContext.managerTraitId;

  const remStart = Math.min(89, safeFrom + 1);
  const remEvents: MatchEvent[] =
    remainingMinutes > 0
      ? [
          ...generateHalfGoalEvents({
            goals: remHomeGoals,
            half: 2,
            club: homeClub,
            roster: homeEventRosterRem,
            defendingRoster: awayEventRosterRem,
            tactic: resolved.homeTactic,
            managerTraitId: homeTraitRem,
            isUser: isHomeUser,
            minStart: remStart,
            maxMinute: 89,
            freshSubEntryMinute: isHomeUser ? freshSubEntryMap : opponentFreshSubEntryMap,
            markedTargetId: resolved.homeMarkedTargetId,
            markedTargetMult: resolved.homeMarkedTargetMult,
            playerShareModifiers: resolved.homeShareModifiers,
            setPieceTakers: resolved.homeSetPieceTakers,
            rng,
          }),
          ...generateHalfGoalEvents({
            goals: remAwayGoals,
            half: 2,
            club: awayClub,
            roster: awayEventRosterRem,
            defendingRoster: homeEventRosterRem,
            tactic: resolved.awayTactic,
            managerTraitId: awayTraitRem,
            isUser: isAwayUser,
            minStart: remStart,
            maxMinute: 89,
            freshSubEntryMinute: isAwayUser ? freshSubEntryMap : opponentFreshSubEntryMap,
            markedTargetId: resolved.awayMarkedTargetId,
            markedTargetMult: resolved.awayMarkedTargetMult,
            playerShareModifiers: resolved.awayShareModifiers,
            setPieceTakers: resolved.awaySetPieceTakers,
            rng,
          }),
          ...(remainingMinutes >= 10
            ? generateHalfFlavorEvents({
                half: 2,
                homeClub,
                awayClub,
                homeRoster: homeEventRosterRem,
                awayRoster: awayEventRosterRem,
                homeTactic: resolved.homeTactic,
                awayTactic: resolved.awayTactic,
                isHomeUser,
                isAwayUser,
                managerTraitId: userContext.managerTraitId,
                minStart: remStart,
                maxMinute: 89,
                homeMarkedTargetId: resolved.homeMarkedTargetId,
                homeMarkedTargetMult: resolved.homeMarkedTargetMult,
                awayMarkedTargetId: resolved.awayMarkedTargetId,
                awayMarkedTargetMult: resolved.awayMarkedTargetMult,
                homeShareModifiers: resolved.homeShareModifiers,
                awayShareModifiers: resolved.awayShareModifiers,
                homeSetPieceTakers: resolved.homeSetPieceTakers,
                awaySetPieceTakers: resolved.awaySetPieceTakers,
                homePossession: resolved.homePossession,
                priorEvents: keptEvents,
                rng,
              })
            : []),
        ]
      : [];

  const elapsedHomeGoals = keptEvents.filter(
    (e) => e.type === 'goal' && e.teamId === homeClub.id,
  ).length;
  const elapsedAwayGoals = keptEvents.filter(
    (e) => e.type === 'goal' && e.teamId === awayClub.id,
  ).length;

  const totalHomeGoals = elapsedHomeGoals + remHomeGoals;
  const totalAwayGoals = elapsedAwayGoals + remAwayGoals;

  const elapsed2ndFrac = Math.max(0, (safeFrom - 45) / 45);
  const elapsedHomeXg =
    halftime.homeXg + (currentResult.homeXg - halftime.homeXg) * elapsed2ndFrac;
  const elapsedAwayXg =
    halftime.awayXg + (currentResult.awayXg - halftime.awayXg) * elapsed2ndFrac;

  const totalHomeXg = Math.round((elapsedHomeXg + remHomeXg) * 100) / 100;
  const totalAwayXg = Math.round((elapsedAwayXg + remAwayXg) * 100) / 100;

  // a booking drawn for the rest of the half never lands in a minute already played
  for (const ev of remEvents) {
    if ((ev.type === 'yellow' || ev.type === 'red') && ev.minute <= safeFrom) ev.minute = Math.min(90, safeFrom + 1);
  }
  const told = [...keptEvents, ...subLogs];
  settleEventSubjects({
    events: remEvents,
    told,
    ratings: currentResult.playerRatings,
    sides: [
      {
        teamId: homeClub.id,
        lineup: homeRoster,
        squad: matchSquadOf(isHomeUser ? userContext : opponentUserContext, isHomeUser ? null : currentResult),
      },
      {
        teamId: awayClub.id,
        lineup: awayRoster,
        squad: matchSquadOf(isAwayUser ? userContext : opponentUserContext, isAwayUser ? null : currentResult),
      },
    ],
  });

  const newEvents: MatchEvent[] = [
    ...remEvents,
    {
      minute: 90,
      half: 2,
      type: 'fulltime',
      teamId: homeClub.id,
      description: `경기 종료! 최종 스코어 ${homeClub.shortName} ${totalHomeGoals} - ${totalAwayGoals} ${awayClub.shortName}.`,
    },
  ];

  reconcileRedCardsInPlace(newEvents, safeFrom);
  newEvents.sort((a, b) => {
    if (a.minute !== b.minute) return a.minute - b.minute;
    if (a.type === 'fulltime') return 1;
    if (b.type === 'fulltime') return -1;
    return 0;
  });
  // what was already shown keeps its order, the change made now follows it, the rest comes after
  const allEvents: MatchEvent[] = [...told, ...newEvents];

  // v12.88 the other side is rated as the XI it ended with (a club's half-time changes kept from the 2nd half)
  const resimOppRoster = isHomeUser ? awayRoster : homeRoster;
  // v12.88 the human opponent's 2nd-half subs already played (kept events) are rated from their real minutes
  const resimOppTeamId = isHomeUser ? awayClub.id : homeClub.id;
  const resimOppLiveSubs: LiveSubRecord[] = [];
  let resimOppRatedRoster = resimOppRoster;
  const resimOppPool: Player[] = [];
  if (opponentUserContext) {
    const byName = new Map<string, Player>();
    for (const p of [
      ...(opponentUserContext.firstHalfStarters ?? []),
      ...opponentUserContext.starters,
      ...(opponentUserContext.bench ?? []),
      ...resimOppRoster,
    ]) {
      if (p && !byName.has(p.name)) byName.set(p.name, p);
    }
    resimOppPool.push(...byName.values());
    const xi = resimOppRoster.slice(0, 11);
    for (const ev of keptEvents) {
      if (ev.type !== 'sub' || ev.teamId !== resimOppTeamId || ev.minute <= 45) continue;
      const outP = ev.subOutName ? byName.get(ev.subOutName) : undefined;
      const inP = ev.subInName ? byName.get(ev.subInName) : undefined;
      if (!outP || !inP) continue;
      const outIdx = xi.findIndex((p) => p?.id === outP.id);
      const inIdx = xi.findIndex((p) => p?.id === inP.id);
      const slotIndex = inIdx >= 0 ? inIdx : outIdx;
      if (slotIndex < 0) continue;
      if (inIdx < 0) xi[slotIndex] = inP;
      resimOppLiveSubs.push({
        minute: ev.minute,
        outPlayerId: outP.id,
        outPlayerName: outP.name,
        inPlayerId: inP.id,
        inPlayerName: inP.name,
        slotIndex,
      });
    }
    if (resimOppLiveSubs.length > 0) resimOppRatedRoster = [...xi, ...resimOppRoster.slice(11)];
  }
  const resimAiHtXi =
    !opponentUserContext && (currentResult.aiHalftimeAdjustment?.updatedStarters?.length ?? 0) >= 11
      ? currentResult.aiHalftimeAdjustment!.updatedStarters!
      : null;
  const ratingsInfo = buildPlayerRatings({
    homeClub,
    awayClub,
    homeRoster: !isHomeUser ? (resimAiHtXi ?? resimOppRatedRoster) : homeRoster,
    awayRoster: !isAwayUser ? (resimAiHtXi ?? resimOppRatedRoster) : awayRoster,
    homeFormation: resolved.homeFormation,
    awayFormation: resolved.awayFormation,
    homeGoals: totalHomeGoals,
    awayGoals: totalAwayGoals,
    homeXg: totalHomeXg,
    awayXg: totalAwayXg,
    events: allEvents,
    userClubId: userContext.userClubId,
    userSlotSynergies: userContext.slotSynergies,
    userStaffCoachId: userContext.staffCoachId ?? null,
    halftimeSubIds: userContext.halftimeSubIds,
    firstHalfUserStarters:
      userContext.firstHalfStarters ?? userContext.starters,
    userLiveSubs: allSubsSoFar,
    userBench: userContext.bench,
    homeShareModifiers: resolved.homeShareModifiers,
    awayShareModifiers: resolved.awayShareModifiers,
    otherSide: {
      teamId: resimOppTeamId,
      firstHalfStarters:
        opponentUserContext?.firstHalfStarters && opponentUserContext.firstHalfStarters.length >= 11
          ? opponentUserContext.firstHalfStarters
          : resimOppRoster.slice(0, 11),
      liveSubs: resimOppLiveSubs,
      pool: resimOppPool,
    },
    rng,
  });

  const resimHomeShots = Math.max(
    totalHomeGoals + 1,
    Math.round(totalHomeXg * 6.5 + 2),
  );
  const resimAwayShots = Math.max(
    totalAwayGoals + 1,
    Math.round(totalAwayXg * 6.3 + 2),
  );

  return {
    ...currentResult,
    homeGoals: totalHomeGoals,
    awayGoals: totalAwayGoals,
    homeGoals90: totalHomeGoals,
    awayGoals90: totalAwayGoals,
    homeXg: totalHomeXg,
    awayXg: totalAwayXg,
    homePossession: Math.round(
      currentResult.homePossession * 0.6 + resolved.homePossession * 0.4,
    ),
    homeShots: resimHomeShots,
    awayShots: resimAwayShots,
    homeShotsOnTarget: Math.min(
      resimHomeShots,
      Math.max(totalHomeGoals, Math.round(totalHomeXg * 2.1 + 0.6)),
    ),
    awayShotsOnTarget: Math.min(
      resimAwayShots,
      Math.max(totalAwayGoals, Math.round(totalAwayXg * 2.05 + 0.6)),
    ),
    // a change made at 60' is not a half-time change: the flag set at the break stays
    secondHalfAdjusted: true,
    halftimeHomeGoals: halftime.homeGoals,
    halftimeAwayGoals: halftime.awayGoals,
    events: allEvents,
    ...ratingsInfo,
  };
}

/**
 * Re-simulates the remaining portion of the 1st half (fromMinute+1 .. 45) when the manager
 * issues live touchline orders (tempo switch / 1v1 ace man-marking) during 1st-half broadcast.
 */
export function resimulateRemainingFirstHalf(params: {
  halftime: LiveHalftimeState;
  fromMinute: number;
  homeClub: Club;
  awayClub: Club;
  homeRoster: Player[];
  awayRoster: Player[];
  userContext: UserMatchContext;
  /** v12.77 synced PvP: the other human manager's live context (see `resimulateRemainingSecondHalf`). */
  opponentUserContext?: UserMatchContext;
  rng?: () => number;
}): LiveHalftimeState {
  const {
    halftime,
    fromMinute,
    homeClub,
    awayClub,
    homeRoster,
    awayRoster,
    userContext,
    opponentUserContext,
    rng = Math.random,
  } = params;

  const isHomeUser = halftime.isUserHome;
  const isAwayUser = !isHomeUser;
  const safeFrom = clamp(Math.floor(fromMinute), 1, 45);

  const keptEvents = halftime.firstHalfEvents.filter(
    (ev) => ev.type !== 'halftime' && ev.minute <= safeFrom,
  );
  const elapsedHomeGoals = keptEvents.filter(
    (e) => e.type === 'goal' && e.teamId === homeClub.id,
  ).length;
  const elapsedAwayGoals = keptEvents.filter(
    (e) => e.type === 'goal' && e.teamId === awayClub.id,
  ).length;

  const remainingMinutes = Math.max(0, 45 - safeFrom);
  const remainingFraction = remainingMinutes / 90;
  const midRemaining = Math.min(44, Math.round((safeFrom + 45) / 2));

  const resolved = resolveMatchStrengths({
    homeClub,
    awayClub,
    homeRoster,
    awayRoster,
    isHomeUser,
    isAwayUser,
    userContext,
    opponentUserContext,
    isSecondHalf: false,
    scoreDiffHome: elapsedHomeGoals - elapsedAwayGoals,
    evalMinute: midRemaining,
    neutralVenue: halftime.neutralVenue,
  });

  const { lambdaHome, lambdaAway } = computeExpectedGoals(
    resolved.home,
    resolved.away,
  );

  const remHomeXg =
    remainingMinutes > 0
      ? Math.round(lambdaHome * remainingFraction * 0.96 * 100) / 100
      : 0;
  const remAwayXg =
    remainingMinutes > 0
      ? Math.round(lambdaAway * remainingFraction * 0.96 * 100) / 100
      : 0;
  const remHomeGoals = remainingMinutes > 0 ? samplePoisson(remHomeXg, rng) : 0;
  const remAwayGoals = remainingMinutes > 0 ? samplePoisson(remAwayXg, rng) : 0;

  const homeEventRoster = isHomeUser
    ? applyUserSynergyToRoster(homeRoster, userContext)
    : opponentUserContext
      ? applyUserSynergyToRoster(homeRoster, opponentUserContext)
      : homeRoster;
  const awayEventRoster = isAwayUser
    ? applyUserSynergyToRoster(awayRoster, userContext)
    : opponentUserContext
      ? applyUserSynergyToRoster(awayRoster, opponentUserContext)
      : awayRoster;
  const homeTraitRem1 =
    !isHomeUser && opponentUserContext ? opponentUserContext.managerTraitId : userContext.managerTraitId;
  const awayTraitRem1 =
    !isAwayUser && opponentUserContext ? opponentUserContext.managerTraitId : userContext.managerTraitId;

  const remStart = Math.min(44, safeFrom + 1);
  const remEvents: MatchEvent[] =
    remainingMinutes > 0
      ? [
          ...generateHalfGoalEvents({
            goals: remHomeGoals,
            half: 1,
            club: homeClub,
            roster: homeEventRoster,
            defendingRoster: awayEventRoster,
            tactic: resolved.homeTactic,
            managerTraitId: homeTraitRem1,
            isUser: isHomeUser,
            minStart: remStart,
            maxMinute: 44,
            markedTargetId: resolved.homeMarkedTargetId,
            markedTargetMult: resolved.homeMarkedTargetMult,
            playerShareModifiers: resolved.homeShareModifiers,
            setPieceTakers: resolved.homeSetPieceTakers,
            rng,
          }),
          ...generateHalfGoalEvents({
            goals: remAwayGoals,
            half: 1,
            club: awayClub,
            roster: awayEventRoster,
            defendingRoster: homeEventRoster,
            tactic: resolved.awayTactic,
            managerTraitId: awayTraitRem1,
            isUser: isAwayUser,
            minStart: remStart,
            maxMinute: 44,
            markedTargetId: resolved.awayMarkedTargetId,
            markedTargetMult: resolved.awayMarkedTargetMult,
            playerShareModifiers: resolved.awayShareModifiers,
            setPieceTakers: resolved.awaySetPieceTakers,
            rng,
          }),
          ...(remainingMinutes >= 10
            ? generateHalfFlavorEvents({
                half: 1,
                homeClub,
                awayClub,
                homeRoster: homeEventRoster,
                awayRoster: awayEventRoster,
                homeTactic: resolved.homeTactic,
                awayTactic: resolved.awayTactic,
                isHomeUser,
                isAwayUser,
                managerTraitId: userContext.managerTraitId,
                minStart: remStart,
                maxMinute: 44,
                homeMarkedTargetId: resolved.homeMarkedTargetId,
                homeMarkedTargetMult: resolved.homeMarkedTargetMult,
                awayMarkedTargetId: resolved.awayMarkedTargetId,
                awayMarkedTargetMult: resolved.awayMarkedTargetMult,
                homeSetPieceTakers: resolved.homeSetPieceTakers,
                awaySetPieceTakers: resolved.awaySetPieceTakers,
                homePossession: resolved.homePossession,
                priorEvents: keptEvents,
                rng,
              })
            : []),
        ]
      : [];

  const totalHomeGoals = elapsedHomeGoals + remHomeGoals;
  const totalAwayGoals = elapsedAwayGoals + remAwayGoals;
  const elapsedFrac = safeFrom / 45;
  const totalHomeXg =
    Math.round((halftime.homeXg * elapsedFrac + remHomeXg) * 100) / 100;
  const totalAwayXg =
    Math.round((halftime.awayXg * elapsedFrac + remAwayXg) * 100) / 100;

  const firstHalfEvents: MatchEvent[] = [
    ...keptEvents,
    ...remEvents,
    {
      minute: 45,
      half: 1,
      type: 'halftime',
      teamId: homeClub.id,
      description: `전반전 종료! ${homeClub.shortName} ${totalHomeGoals} - ${totalAwayGoals} ${awayClub.shortName}.`,
    },
  ];
  firstHalfEvents.sort((a, b) => {
    if (a.minute !== b.minute) return a.minute - b.minute;
    if (a.type === 'kickoff') return -1;
    if (b.type === 'kickoff') return 1;
    if (a.type === 'halftime') return 1;
    if (b.type === 'halftime') return -1;
    return 0;
  });

  const resimHomeShots = Math.max(
    totalHomeGoals + 1,
    Math.round(totalHomeXg * 6.4 + 1),
  );
  const resimAwayShots = Math.max(
    totalAwayGoals + 1,
    Math.round(totalAwayXg * 6.2 + 1),
  );

  return {
    ...halftime,
    homeGoals: totalHomeGoals,
    awayGoals: totalAwayGoals,
    homeXg: totalHomeXg,
    awayXg: totalAwayXg,
    homePossession: Math.round(
      halftime.homePossession * elapsedFrac +
        resolved.homePossession * (1 - elapsedFrac),
    ),
    homeShots: resimHomeShots,
    awayShots: resimAwayShots,
    homeShotsOnTarget: Math.min(
      resimHomeShots,
      Math.max(totalHomeGoals, Math.round(totalHomeXg * 2.1 + 0.3)),
    ),
    awayShotsOnTarget: Math.min(
      resimAwayShots,
      Math.max(totalAwayGoals, Math.round(totalAwayXg * 2.05 + 0.3)),
    ),
    firstHalfEvents,
    touchlineDirectives: userContext.touchlineDirectives,
  };
}

/**
 * Re-simulates the remaining portion of Extra Time (91..105 for ET1 or 106..120 for ET2)
 * when the manager issues live touchline orders during extra-time broadcast.
 */
export function resimulateRemainingExtraTime(params: {
  halftime: LiveHalftimeState;
  currentResult: MatchResult;
  fromMinute: number;
  endMinute: 105 | 120;
  homeClub: Club;
  awayClub: Club;
  homeRoster: Player[];
  awayRoster: Player[];
  userContext: UserMatchContext;
  rng?: () => number;
  /** v12.79 a live substitution made in extra time (logged at the re-played minute) */
  newSubs?: readonly LiveSubRecord[];
}): MatchResult {
  const {
    halftime,
    currentResult,
    fromMinute,
    endMinute,
    homeClub,
    awayClub,
    homeRoster,
    awayRoster,
    userContext,
    rng = Math.random,
  } = params;

  const isHomeUser = halftime.isUserHome;
  const isAwayUser = !isHomeUser;
  const safeFrom = clamp(
    Math.floor(fromMinute),
    endMinute === 105 ? 91 : 106,
    endMinute,
  );
  const keptEvents = currentResult.events.filter(
    (ev) => ev.type !== 'fulltime' && ev.minute <= safeFrom,
  );
  const etUserClub = isHomeUser ? homeClub : awayClub;
  for (const rec of params.newSubs ?? []) {
    keptEvents.push({
      minute: safeFrom,
      half: 2,
      type: 'sub',
      teamId: userContext.userClubId,
      teamShortName: etUserClub.shortName,
      teamColor: etUserClub.primaryColor,
      isUserTeam: true,
      subOutName: rec.outPlayerName,
      subInName: rec.inPlayerName,
      description: substitutionLine(`${homeClub.id}|${awayClub.id}|${rec.minute}|${rec.inPlayerName}`, rec.outPlayerName, rec.inPlayerName),
    });
  }
  const keptHomeGoals = keptEvents.filter(
    (e) => e.type === 'goal' && e.teamId === homeClub.id,
  ).length;
  const keptAwayGoals = keptEvents.filter(
    (e) => e.type === 'goal' && e.teamId === awayClub.id,
  ).length;

  const remainingMinutes = Math.max(0, endMinute - safeFrom);
  const remainingFraction = remainingMinutes / 90;

  const resolved = resolveMatchStrengths({
    homeClub,
    awayClub,
    homeRoster,
    awayRoster,
    isHomeUser,
    isAwayUser,
    userContext: { ...userContext, halftimeAdjusted: true },
    isSecondHalf: true,
    scoreDiffHome: keptHomeGoals - keptAwayGoals,
    evalMinute: Math.min(118, safeFrom + Math.round(remainingMinutes / 2)),
    neutralVenue: halftime.neutralVenue,
  });

  const { lambdaHome, lambdaAway } = computeExpectedGoals(
    resolved.home,
    resolved.away,
  );

  const remHomeXg =
    remainingMinutes > 0
      ? Math.round(lambdaHome * remainingFraction * 1.1 * 100) / 100
      : 0;
  const remAwayXg =
    remainingMinutes > 0
      ? Math.round(lambdaAway * remainingFraction * 1.1 * 100) / 100
      : 0;
  const remHomeGoals = remainingMinutes > 0 ? samplePoisson(remHomeXg, rng) : 0;
  const remAwayGoals = remainingMinutes > 0 ? samplePoisson(remAwayXg, rng) : 0;

  // v12.51 a man sent off in normal time takes no part in extra time
  const { sentOff: etSentOff } = collectMatchDiscipline(currentResult.events);
  const homeEventRoster = (
    isHomeUser ? applyUserSynergyToRoster(homeRoster, userContext) : homeRoster
  ).filter((p) => !etSentOff.has(p.id));
  const awayEventRoster = (
    isAwayUser ? applyUserSynergyToRoster(awayRoster, userContext) : awayRoster
  ).filter((p) => !etSentOff.has(p.id));

  const remStart = Math.min(endMinute - 1, safeFrom + 1);
  const remEvents: MatchEvent[] =
    remainingMinutes > 0
      ? [
          ...generateHalfGoalEvents({
            goals: remHomeGoals,
            half: 2,
            club: homeClub,
            roster: homeEventRoster,
            defendingRoster: awayEventRoster,
            tactic: resolved.homeTactic,
            managerTraitId: userContext.managerTraitId,
            isUser: isHomeUser,
            minStart: remStart,
            maxMinute: endMinute - 1,
            markedTargetId: resolved.homeMarkedTargetId,
            markedTargetMult: resolved.homeMarkedTargetMult,
            playerShareModifiers: resolved.homeShareModifiers,
            setPieceTakers: resolved.homeSetPieceTakers,
            rng,
          }),
          ...generateHalfGoalEvents({
            goals: remAwayGoals,
            half: 2,
            club: awayClub,
            roster: awayEventRoster,
            defendingRoster: homeEventRoster,
            tactic: resolved.awayTactic,
            managerTraitId: userContext.managerTraitId,
            isUser: isAwayUser,
            minStart: remStart,
            maxMinute: endMinute - 1,
            markedTargetId: resolved.awayMarkedTargetId,
            markedTargetMult: resolved.awayMarkedTargetMult,
            playerShareModifiers: resolved.awayShareModifiers,
            setPieceTakers: resolved.awaySetPieceTakers,
            rng,
          }),
        ]
      : [];

  const totalHomeGoals = keptHomeGoals + remHomeGoals;
  const totalAwayGoals = keptAwayGoals + remAwayGoals;
  const homeGoals90 = currentResult.homeGoals90 ?? currentResult.homeGoals;
  const awayGoals90 = currentResult.awayGoals90 ?? currentResult.awayGoals;
  const homeEtGoals = Math.max(0, totalHomeGoals - homeGoals90);
  const awayEtGoals = Math.max(0, totalAwayGoals - awayGoals90);

  const etSides = [
    {
      teamId: homeClub.id,
      lineup: homeRoster,
      squad: matchSquadOf(isHomeUser ? userContext : undefined, isHomeUser ? null : currentResult),
    },
    {
      teamId: awayClub.id,
      lineup: awayRoster,
      squad: matchSquadOf(isAwayUser ? userContext : undefined, isAwayUser ? null : currentResult),
    },
  ];
  settleEventSubjects({
    events: remEvents,
    told: keptEvents,
    sides: etSides,
    ratings: currentResult.playerRatings,
  });
  const allEvents = [...keptEvents, ...remEvents];
  allEvents.sort((a, b) => a.minute - b.minute);
  const etEvents = allEvents.filter((e) => e.minute > 90 && e.type !== 'fulltime');

  let penalties = currentResult.extraTime?.penalties;
  let winnerTeamId = currentResult.extraTime?.winnerTeamId ?? homeClub.id;
  if (endMinute === 120) {
    const etLeader = resolveTwoLegLeader({
      aggHomeBefore: halftime.aggHomeBeforeMatch,
      aggAwayBefore: halftime.aggAwayBeforeMatch,
      homeGoals: totalHomeGoals,
      awayGoals: totalAwayGoals,
      awayGoalsRule: halftime.awayGoalsRule,
    });
    if (etLeader === 'home') {
      winnerTeamId = homeClub.id;
      penalties = undefined;
    } else if (etLeader === 'away') {
      winnerTeamId = awayClub.id;
      penalties = undefined;
    } else {
      const pkRes = simulatePenaltyShootoutOnly({
        homeClub,
        awayClub,
        homeRoster: homeRoster.filter((p) => !etSentOff.has(p.id)),
        awayRoster: awayRoster.filter((p) => !etSentOff.has(p.id)),
        homePenaltyTakerId: resolved.homeSetPieceTakers?.penaltyPlayerId,
        awayPenaltyTakerId: resolved.awaySetPieceTakers?.penaltyPlayerId,
        rng,
      });
      penalties = {
        ...pkRes,
        kicks: settleShootoutKickers(pkRes.kicks, allEvents, etSides, currentResult.playerRatings),
      };
      winnerTeamId = pkRes.winnerTeamId;
    }
    allEvents.push({
      minute: 120,
      half: 2,
      type: 'fulltime',
      teamId: homeClub.id,
      description: extraTimeClosingLine({
        homeClub,
        awayClub,
        homeGoals: totalHomeGoals,
        awayGoals: totalAwayGoals,
        aggHomeBefore: halftime.aggHomeBeforeMatch,
        aggAwayBefore: halftime.aggAwayBeforeMatch,
        winnerTeamId,
        penalties,
      }),
    });
  }

  return {
    ...currentResult,
    homeGoals: totalHomeGoals,
    awayGoals: totalAwayGoals,
    homeXg: Math.round((currentResult.homeXg + remHomeXg * 0.5) * 100) / 100,
    awayXg: Math.round((currentResult.awayXg + remAwayXg * 0.5) * 100) / 100,
    events: allEvents,
    extraTime: {
      homeEtGoals,
      awayEtGoals,
      etEvents,
      penalties,
      winnerTeamId,
    },
  };
}

/**
 * Full 90-minute match simulation used for AI vs AI fixtures and quick-skip / fast-sim user fixtures.
 * Automatically executes 3~5 realistic bench substitutions between 60' and 82' when bench is provided,
 * giving bench players authentic sub appearances, minutes played, goals, assists, and ratings.
 */
export function simulateMatch(
  fixture: Fixture,
  homeClub: Club,
  awayClub: Club,
  homeRoster: Player[],
  awayRoster: Player[],
  userContext?: UserMatchContext,
  rng: () => number = Math.random,
): MatchResult {
  const isHomeUser = Boolean(
    userContext && fixture.homeTeamId === userContext.userClubId,
  );
  const isAwayUser = Boolean(
    userContext && fixture.awayTeamId === userContext.userClubId,
  );
  const involvesUser = isHomeUser || isAwayUser;

  // Plan automatic 60'~82' bench substitutions for quick/skip/fast-sim user matches
  let autoSubs: LiveSubRecord[] = [];
  let userEndingStarters: Player[] = userContext ? [...userContext.starters] : [];
  const enteredAtMinute: Record<string, number> = {};
  const freshSubEntryMap = new Map<string, number>();

  if (
    involvesUser &&
    userContext &&
    userContext.bench &&
    userContext.bench.length > 0 &&
    userContext.allowAutoSubs !== false
  ) {
    const planned = planAutoSubstitutions({
      starters: userContext.starters,
      bench: userContext.bench,
      formation: userContext.formation,
      tactic: userContext.tactic,
      managerTraitId: userContext.managerTraitId,
      substitutionPolicy: userContext.playerTactics?.substitutionPolicy ?? null,
      focusedDevelopmentPlayerIds: userContext.focusedDevelopmentPlayerIds,
      roleStaminaMultByPlayerId: userContext.playerTactics
        ? buildRoleStaminaMultMap(userContext.playerTactics)
        : undefined,
      teamStyleStaminaMult: resolveTeamStyleStaminaMultFor(userContext.tactic, userContext.teamStyle),
      rng,
    });
    autoSubs = planned.subs;
    userEndingStarters = planned.endingStarters;
    for (const rec of autoSubs) {
      enteredAtMinute[rec.inPlayerId] = rec.minute;
      freshSubEntryMap.set(rec.inPlayerId, rec.minute);
    }
  }

  const resolved = resolveMatchStrengths({
    homeClub,
    awayClub,
    homeRoster,
    awayRoster,
    isHomeUser,
    isAwayUser,
    userContext: userContext
      ? {
          ...userContext,
          starters: userEndingStarters,
          halftimeSubsMade: autoSubs.length,
        }
      : undefined,
    isSecondHalf: false,
    isFullMatchQuickSim: true,
    evalMinute: 62,
    enteredAtMinute,
    neutralVenue: fixture.neutralVenue,
  });

  const { lambdaHome, lambdaAway } = computeExpectedGoals(
    resolved.home,
    resolved.away,
  );

  const homeXg = Math.round(lambdaHome * 100) / 100;
  const awayXg = Math.round(lambdaAway * 100) / 100;

  const homeGoals = samplePoisson(lambdaHome, rng);
  const awayGoals = samplePoisson(lambdaAway, rng);

  const homeShots = Math.max(
    homeGoals + 2,
    Math.round((lambdaHome * 6.4 + rng() * 5) * resolved.homeShotVolumeMult),
  );
  const awayShots = Math.max(
    awayGoals + 2,
    Math.round((lambdaAway * 6.2 + rng() * 5) * resolved.awayShotVolumeMult),
  );
  const homeShotsOnTarget = Math.min(
    homeShots,
    Math.max(homeGoals, Math.round(homeShots * (0.265 + rng() * 0.15))),
  );
  const awayShotsOnTarget = Math.min(
    awayShots,
    Math.max(awayGoals, Math.round(awayShots * (0.265 + rng() * 0.15))),
  );

  const h1Home = Math.floor(homeGoals / 2);
  const h2Home = homeGoals - h1Home;
  const h1Away = Math.floor(awayGoals / 2);
  const h2Away = awayGoals - h1Away;

  const benchById = new Map((userContext?.bench ?? []).map((p) => [p.id, p]));
  const userRosterAtMinute = (minute: number): Player[] => {
    if (!userContext) return [];
    const cur = [...userContext.starters];
    for (const rec of autoSubs) {
      if (minute >= rec.minute) {
        const bp = benchById.get(rec.inPlayerId);
        if (bp) cur[rec.slotIndex] = bp;
      }
    }
    return applyUserSynergyToRoster(cur, userContext);
  };

  const homeEventRoster1 = isHomeUser
    ? applyUserSynergyToRoster(homeRoster, userContext)
    : homeRoster;
  const awayEventRoster1 = isAwayUser
    ? applyUserSynergyToRoster(awayRoster, userContext)
    : awayRoster;
  const homeEventRoster2 = isHomeUser
    ? applyUserSynergyToRoster(userEndingStarters, userContext)
    : homeRoster;
  const awayEventRoster2 = isAwayUser
    ? applyUserSynergyToRoster(userEndingStarters, userContext)
    : awayRoster;

  const events: MatchEvent[] = [
    ...generateHalfGoalEvents({
      goals: h1Home,
      half: 1,
      club: homeClub,
      roster: homeEventRoster1,
      defendingRoster: awayEventRoster1,
      tactic: resolved.homeTactic,
      managerTraitId: userContext?.managerTraitId,
      isUser: isHomeUser,
      playerShareModifiers: resolved.homeShareModifiers,
      setPieceTakers: resolved.homeSetPieceTakers,
      rng,
    }),
    ...generateHalfGoalEvents({
      goals: h2Home,
      half: 2,
      club: homeClub,
      roster: homeEventRoster2,
      defendingRoster: awayEventRoster2,
      tactic: resolved.homeTactic,
      managerTraitId: userContext?.managerTraitId,
      isUser: isHomeUser,
      freshSubEntryMinute: isHomeUser ? freshSubEntryMap : undefined,
      rosterAtMinute: isHomeUser ? userRosterAtMinute : undefined,
      playerShareModifiers: resolved.homeShareModifiers,
      setPieceTakers: resolved.homeSetPieceTakers,
      rng,
    }),
    ...generateHalfGoalEvents({
      goals: h1Away,
      half: 1,
      club: awayClub,
      roster: awayEventRoster1,
      defendingRoster: homeEventRoster1,
      tactic: resolved.awayTactic,
      managerTraitId: userContext?.managerTraitId,
      isUser: isAwayUser,
      playerShareModifiers: resolved.awayShareModifiers,
      setPieceTakers: resolved.awaySetPieceTakers,
      rng,
    }),
    ...generateHalfGoalEvents({
      goals: h2Away,
      half: 2,
      club: awayClub,
      roster: awayEventRoster2,
      defendingRoster: homeEventRoster2,
      tactic: resolved.awayTactic,
      managerTraitId: userContext?.managerTraitId,
      isUser: isAwayUser,
      freshSubEntryMinute: isAwayUser ? freshSubEntryMap : undefined,
      rosterAtMinute: isAwayUser ? userRosterAtMinute : undefined,
      playerShareModifiers: resolved.awayShareModifiers,
      setPieceTakers: resolved.awaySetPieceTakers,
      rng,
    }),
  ];

  if (involvesUser && userContext) {
    const uClub = isHomeUser ? homeClub : awayClub;
    events.push({
      minute: 0,
      half: 1,
      type: 'kickoff',
      teamId: homeClub.id,
      teamShortName: homeClub.shortName,
      teamColor: homeClub.primaryColor,
      isUserTeam: isHomeUser,
      description: `휘슬! ${homeClub.name} vs ${awayClub.name} 킥오프.`,
    });
    if (resolved.aiPreMatchCounter) {
      events.push({
        minute:
          resolved.aiPreMatchCounter.timing === 'first_half' &&
          resolved.aiPreMatchCounter.minute > 0
            ? resolved.aiPreMatchCounter.minute
            : 1,
        half: 1,
        type: 'sub',
        teamId: isHomeUser ? awayClub.id : homeClub.id,
        teamShortName: isHomeUser ? awayClub.shortName : homeClub.shortName,
        teamColor: isHomeUser ? awayClub.primaryColor : homeClub.primaryColor,
        isUserTeam: false,
        description: `⚡ ${resolved.aiPreMatchCounter.headline}`,
      });
    }
    const userGk = userContext.starters.find((p) => p.position === 'GK');
    const saveMinute = Math.floor(rng() * 35) + 20;
    const lineKey = `${homeClub.id}|${awayClub.id}|${h1Home}${h2Home}${h1Away}${h2Away}`;
    events.push({
      minute: saveMinute,
      half: 1,
      type: 'save',
      teamId: userContext.userClubId,
      teamShortName: uClub.shortName,
      teamColor: uClub.primaryColor,
      isUserTeam: true,
      description: keeperSaveLine(`${lineKey}|save|${saveMinute}`, userGk?.name),
    });
    events.push({
      minute: 45,
      half: 1,
      type: 'halftime',
      teamId: homeClub.id,
      description: `전반전 종료! ${homeClub.shortName} ${h1Home} - ${h1Away} ${awayClub.shortName}.`,
    });
    for (const rec of autoSubs) {
      events.push({
        minute: rec.minute,
        half: 2,
        type: 'sub',
        teamId: userContext.userClubId,
        teamShortName: uClub.shortName,
        teamColor: uClub.primaryColor,
        isUserTeam: true,
        subOutName: rec.outPlayerName,
        subInName: rec.inPlayerName,
        description: substitutionLine(`${lineKey}|sub|${rec.minute}|${rec.inPlayerName}`, rec.outPlayerName, rec.inPlayerName),
      });
    }
    // v12.51 bookings at a real rate (the mark-ace gambit raises the user side's share)
    const h1Goals = events.filter((e) => e.type === 'goal' && e.half === 1);
    const h2GoalsEv = events.filter((e) => e.type === 'goal' && e.half === 2);
    const discipline1 = generateHalfDisciplineEvents({
      half: 1,
      homeClub,
      awayClub,
      homeRoster: homeEventRoster1,
      awayRoster: awayEventRoster1,
      homeTactic: resolved.homeTactic,
      awayTactic: resolved.awayTactic,
      isHomeUser,
      isAwayUser,
      minStart: 3,
      maxMinute: 45,
      homePossession: resolved.homePossession,
      homeYellowCardRiskBonus: resolved.homeYellowCardRiskBonus,
      awayYellowCardRiskBonus: resolved.awayYellowCardRiskBonus,
      sameHalfEvents: h1Goals,
      rng,
    });
    const discipline2 = generateHalfDisciplineEvents({
      half: 2,
      homeClub,
      awayClub,
      homeRoster: homeEventRoster2,
      awayRoster: awayEventRoster2,
      homeTactic: resolved.homeTactic,
      awayTactic: resolved.awayTactic,
      isHomeUser,
      isAwayUser,
      minStart: 47,
      maxMinute: 90,
      homePossession: resolved.homePossession,
      homeYellowCardRiskBonus: resolved.homeYellowCardRiskBonus,
      awayYellowCardRiskBonus: resolved.awayYellowCardRiskBonus,
      priorEvents: discipline1,
      sameHalfEvents: h2GoalsEv,
      rng,
    });
    events.push(...discipline1, ...discipline2);
    settleEventSubjects({
      events,
      sides: [
        {
          teamId: homeClub.id,
          lineup: isHomeUser ? userContext.starters : homeRoster,
          squad: isHomeUser ? userContext.bench : undefined,
        },
        {
          teamId: awayClub.id,
          lineup: isAwayUser ? userContext.starters : awayRoster,
          squad: isAwayUser ? userContext.bench : undefined,
        },
      ],
    });
    reconcileRedCardsInPlace(events);
    events.push({
      minute: 90,
      half: 2,
      type: 'fulltime',
      teamId: homeClub.id,
      description: `경기 종료! 최종 스코어 ${homeClub.shortName} ${homeGoals} - ${awayGoals} ${awayClub.shortName}.`,
    });
  }

  events.sort((a, b) => {
    if (a.minute !== b.minute) return a.minute - b.minute;
    if (a.type === 'kickoff') return -1;
    if (b.type === 'kickoff') return 1;
    if (a.type === 'fulltime') return 1;
    if (b.type === 'fulltime') return -1;
    // the change first, then what the new man does in the same minute
    if (a.half === 2 && a.type === 'sub' && b.type !== 'sub') return -1;
    if (b.half === 2 && b.type === 'sub' && a.type !== 'sub') return 1;
    return 0;
  });

  const ratingsInfo = buildPlayerRatings({
    homeClub,
    awayClub,
    homeRoster: isHomeUser ? userEndingStarters : homeRoster,
    awayRoster: isAwayUser ? userEndingStarters : awayRoster,
    homeFormation: resolved.homeFormation,
    awayFormation: resolved.awayFormation,
    homeGoals,
    awayGoals,
    homeXg,
    awayXg,
    events,
    userClubId: userContext?.userClubId,
    userSlotSynergies: userContext?.slotSynergies,
    userStaffCoachId: userContext?.staffCoachId ?? null,
    firstHalfUserStarters: userContext?.starters,
    userLiveSubs: autoSubs,
    userBench: userContext?.bench,
    homeShareModifiers: resolved.homeShareModifiers,
    awayShareModifiers: resolved.awayShareModifiers,
    rng,
  });

  const baseResult: MatchResult = {
    fixtureId: fixture.id,
    round: fixture.round,
    homeTeamId: fixture.homeTeamId,
    awayTeamId: fixture.awayTeamId,
    ...(fixture.neutralVenue ? { neutralVenue: true } : {}),
    homeGoals,
    awayGoals,
    homeGoals90: homeGoals,
    awayGoals90: awayGoals,
    halftimeHomeGoals: h1Home,
    halftimeAwayGoals: h1Away,
    homeXg,
    awayXg,
    homePossession: computeRealisticPossession(
      resolved.rawPossEdge +
        computeMatchFlowPossessionJitter(
          `${fixture.id}|full|${fixture.round}|${homeGoals}-${awayGoals}|${homeShots}-${awayShots}`,
        ),
    ),
    homeShots,
    awayShots,
    homeShotsOnTarget,
    awayShotsOnTarget,
    homeTactic: resolved.homeTactic,
    awayTactic: resolved.awayTactic,
    homeFormation: resolved.homeFormation,
    awayFormation: resolved.awayFormation,
    homeTacticBonus: resolved.home.tacticBonus,
    awayTacticBonus: resolved.away.tacticBonus,
    ...(resolved.aiPreMatchCounter
      ? { aiPreMatchCounter: resolved.aiPreMatchCounter }
      : {}),
    events,
    ...ratingsInfo,
    ...(involvesUser && resolved.userRoleTurningPoints.length > 0
      ? { roleTurningPoints: resolved.userRoleTurningPoints }
      : {}),
  };

  if (involvesUser && userContext) {
    const activeSpotlight = userContext.spotlightInfo ?? null;
    const spotlightNote = buildSpotlightPostMatchSummary({
      spotlight: activeSpotlight,
      gambit: null,
      matchResult: baseResult,
      userClubId: userContext.userClubId,
    });
    return {
      ...baseResult,
      ...(activeSpotlight
        ? {
            spotlightTag: activeSpotlight.tag,
            spotlightBadge: `${activeSpotlight.icon} ${activeSpotlight.badgeLabel}`,
          }
        : {}),
      ...(spotlightNote ? { spotlightOutcomeNote: spotlightNote } : {}),
    };
  }

  return baseResult;
}

/**
 * Lightweight club-vs-club simulation for the 4 background European leagues,
 * reusing the exact same calibrated club ratings, formation/tactic matchup,
 * and Poisson goal model without generating per-player event logs.
 */
export function simulateBackgroundClubMatch(
  fixture: Fixture,
  homeClub: Club,
  awayClub: Club,
  rng: () => number = Math.random,
): MatchResult {
  const resolved = resolveMatchStrengths({
    homeClub,
    awayClub,
    isHomeUser: false,
    isAwayUser: false,
    isSecondHalf: false,
  });

  const { lambdaHome, lambdaAway } = computeExpectedGoals(
    resolved.home,
    resolved.away,
  );

  const homeXg = Math.round(lambdaHome * 100) / 100;
  const awayXg = Math.round(lambdaAway * 100) / 100;
  const homeGoals = samplePoisson(lambdaHome, rng);
  const awayGoals = samplePoisson(lambdaAway, rng);
  const bgHomeShots = Math.max(homeGoals + 2, Math.round(lambdaHome * 6.4));
  const bgAwayShots = Math.max(awayGoals + 2, Math.round(lambdaAway * 6.2));

  return {
    fixtureId: fixture.id,
    round: fixture.round,
    homeTeamId: fixture.homeTeamId,
    awayTeamId: fixture.awayTeamId,
    homeGoals,
    awayGoals,
    homeGoals90: homeGoals,
    awayGoals90: awayGoals,
    homeXg,
    awayXg,
    homePossession: computeRealisticPossession(
      resolved.rawPossEdge +
        computeMatchFlowPossessionJitter(
          `${fixture.id}|bg|${fixture.round}|${homeGoals}-${awayGoals}|${bgHomeShots}-${bgAwayShots}`,
        ),
    ),
    homeShots: bgHomeShots,
    awayShots: bgAwayShots,
    homeShotsOnTarget: Math.min(
      bgHomeShots,
      Math.max(homeGoals, Math.round(lambdaHome * 2.1)),
    ),
    awayShotsOnTarget: Math.min(
      bgAwayShots,
      Math.max(awayGoals, Math.round(lambdaAway * 2.05)),
    ),
    homeTactic: resolved.homeTactic,
    awayTactic: resolved.awayTactic,
    homeFormation: resolved.homeFormation,
    awayFormation: resolved.awayFormation,
    homeTacticBonus: resolved.home.tacticBonus,
    awayTacticBonus: resolved.away.tacticBonus,
    events: [],
    playerRatings: [],
    momPlayerId: '',
    momPlayerName: '',
    momRating: 0,
  };
}

function orderPenaltyKickers(
  roster: Player[],
  designatedTakerId?: string | null,
): Player[] {
  const outfield = roster.filter((p) => p.position !== 'GK');
  const gk = roster.filter((p) => p.position === 'GK');
  const sorted = [...outfield].sort((a, b) => {
    const aa = getPlayerAttributes(a);
    const bb = getPlayerAttributes(b);
    return bb.sho * 0.7 + b.ovr * 0.3 - (aa.sho * 0.7 + a.ovr * 0.3);
  });
  if (designatedTakerId) {
    const idx = sorted.findIndex((p) => p.id === designatedTakerId);
    if (idx > 0) {
      const [chosen] = sorted.splice(idx, 1);
      sorted.unshift(chosen);
    }
  }
  return [...sorted, ...gk];
}

/**
 * Simulates a realistic football Penalty Shootout (5 regular rounds with early-clinch detection
 * + sudden death until a winner emerges), weighted by kicker finishing (`sho`) vs goalkeeper ability.
 */
export function simulatePenaltyShootoutOnly(params: {
  homeClub: Club;
  awayClub: Club;
  homeRoster: Player[];
  awayRoster: Player[];
  homePenaltyTakerId?: string | null;
  awayPenaltyTakerId?: string | null;
  rng?: () => number;
}): NonNullable<ExtraTimeInfo['penalties']> {
  const {
    homeClub,
    awayClub,
    homeRoster,
    awayRoster,
    homePenaltyTakerId = null,
    awayPenaltyTakerId = null,
    rng = Math.random,
  } = params;

  const homeKickers = orderPenaltyKickers(homeRoster, homePenaltyTakerId);
  const awayKickers = orderPenaltyKickers(awayRoster, awayPenaltyTakerId);
  const homeGk = homeRoster.find((p) => p.position === 'GK');
  const awayGk = awayRoster.find((p) => p.position === 'GK');
  const homeGkAttrs = homeGk ? getPlayerAttributes(homeGk).gk : undefined;
  const awayGkAttrs = awayGk ? getPlayerAttributes(awayGk).gk : undefined;
  const homeGkOvr = homeGkAttrs
    ? homeGkAttrs.div * 0.4 + homeGkAttrs.ref * 0.4 + homeGkAttrs.pos * 0.2
    : (homeGk?.ovr ?? homeClub.def);
  const awayGkOvr = awayGkAttrs
    ? awayGkAttrs.div * 0.4 + awayGkAttrs.ref * 0.4 + awayGkAttrs.pos * 0.2
    : (awayGk?.ovr ?? awayClub.def);

  let homeScore = 0;
  let awayScore = 0;
  const kicks: PenaltyKickLog[] = [];

  const takeKick = (
    kicker: Player | undefined,
    fallbackName: string,
    gkOvr: number,
    defendingGk: Player | undefined,
  ): { name: string; scored: boolean } => {
    if (kicker) {
      const evalRes = evaluateSetPieceKickOutcome({
        kind: 'penalty',
        kicker,
        defendingGk,
        rng,
      });
      return {
        name: kicker.name,
        scored: evalRes.converted,
      };
    }
    const prob = clamp(0.79 + (78 - gkOvr) * 0.0055, 0.66, 0.90);
    return {
      name: fallbackName,
      scored: rng() < prob,
    };
  };

  // Standard 5 rounds with authentic mathematical early-clinch check
  for (let round = 1; round <= 5; round += 1) {
    const hKicker = homeKickers[(round - 1) % Math.max(1, homeKickers.length)];
    const hAttempt = takeKick(
      hKicker,
      `${homeClub.shortName} 키커 ${round}`,
      awayGkOvr,
      awayGk,
    );
    if (hAttempt.scored) homeScore += 1;
    kicks.push({
      round,
      teamId: homeClub.id,
      teamShortName: homeClub.shortName,
      kickerName: hAttempt.name,
      scored: hAttempt.scored,
      homeScoreAfter: homeScore,
      awayScoreAfter: awayScore,
    });

    const homeRemainingAfterHome = 5 - round;
    const awayRemainingBeforeAway = 5 - round + 1;
    if (
      homeScore > awayScore + awayRemainingBeforeAway ||
      awayScore > homeScore + homeRemainingAfterHome
    ) {
      break;
    }

    const aKicker = awayKickers[(round - 1) % Math.max(1, awayKickers.length)];
    const aAttempt = takeKick(aKicker, `${awayClub.shortName} 키커 ${round}`, homeGkOvr, homeGk);
    if (aAttempt.scored) awayScore += 1;
    kicks.push({
      round,
      teamId: awayClub.id,
      teamShortName: awayClub.shortName,
      kickerName: aAttempt.name,
      scored: aAttempt.scored,
      homeScoreAfter: homeScore,
      awayScoreAfter: awayScore,
    });

    const remaining = 5 - round;
    if (
      homeScore > awayScore + remaining ||
      awayScore > homeScore + remaining
    ) {
      break;
    }
  }

  // Sudden death if still level after 5 rounds
  let sdRound = 6;
  while (homeScore === awayScore && sdRound <= 20) {
    const hKicker =
      homeKickers[(sdRound - 1) % Math.max(1, homeKickers.length)];
    const hAttempt = takeKick(
      hKicker,
      `${homeClub.shortName} 키커 ${sdRound}`,
      awayGkOvr,
      awayGk,
    );
    if (hAttempt.scored) homeScore += 1;
    kicks.push({
      round: sdRound,
      teamId: homeClub.id,
      teamShortName: homeClub.shortName,
      kickerName: hAttempt.name,
      scored: hAttempt.scored,
      homeScoreAfter: homeScore,
      awayScoreAfter: awayScore,
    });

    const aKicker =
      awayKickers[(sdRound - 1) % Math.max(1, awayKickers.length)];
    const aAttempt = takeKick(
      aKicker,
      `${awayClub.shortName} 키커 ${sdRound}`,
      homeGkOvr,
      homeGk,
    );
    if (aAttempt.scored) awayScore += 1;
    kicks.push({
      round: sdRound,
      teamId: awayClub.id,
      teamShortName: awayClub.shortName,
      kickerName: aAttempt.name,
      scored: aAttempt.scored,
      homeScoreAfter: homeScore,
      awayScoreAfter: awayScore,
    });

    sdRound += 1;
  }

  // Absolute fallback safety (in astronomically unlikely 20-round tie)
  if (homeScore === awayScore) {
    homeScore += 1;
    kicks.push({
      round: sdRound,
      teamId: homeClub.id,
      teamShortName: homeClub.shortName,
      kickerName: homeKickers[0]?.name ?? `${homeClub.shortName} 주장`,
      scored: true,
      homeScoreAfter: homeScore,
      awayScoreAfter: awayScore,
    });
  }

  return {
    homePenGoals: homeScore,
    awayPenGoals: awayScore,
    kicks,
    winnerTeamId: homeScore > awayScore ? homeClub.id : awayClub.id,
  };
}

/** v12.91 extra time on a man's clock: nothing for one who had already gone off, only his own part for one who left during it. */
function extraMinutes(pr: MatchPlayerRating, leftAt: number | undefined): number {
  const full = pr.isSub ? 20 : 30;
  return leftAt === undefined ? full : clamp(leftAt - 90, 0, full);
}

/** v12.91 the rest of a side's match-day men (for `settleEventSubjects`): a manager's bench, or a club's half-time changes. */
function matchSquadOf(
  ctx: UserMatchContext | null | undefined,
  aiResult: Pick<MatchResult, 'aiHalftimeAdjustment'> | null,
): (Player | null)[] {
  if (ctx) return [...ctx.starters, ...(ctx.bench ?? []), ...(ctx.firstHalfStarters ?? [])];
  const adj = aiResult?.aiHalftimeAdjustment;
  return [...(adj?.updatedStarters ?? []), ...(adj?.updatedBench ?? [])];
}

/** v12.91 who can take part in extra time: the eleven handed in, moved on by the subs on record. */
function extraTimeSides(params: {
  baseResult: MatchResult;
  homeClub: Club;
  awayClub: Club;
  homeRoster: Player[];
  awayRoster: Player[];
  isHomeUser: boolean;
  isAwayUser: boolean;
  userContext?: UserMatchContext;
  opponentUserContext?: UserMatchContext;
}): SubjectSide[] {
  const { baseResult, homeClub, awayClub, homeRoster, awayRoster, isHomeUser, isAwayUser, userContext, opponentUserContext } = params;
  const squad = (isUser: boolean) =>
    isUser ? matchSquadOf(userContext, null) : matchSquadOf(opponentUserContext, baseResult);
  return [
    { teamId: homeClub.id, lineup: homeRoster, squad: squad(isHomeUser) },
    { teamId: awayClub.id, lineup: awayRoster, squad: squad(isAwayUser) },
  ];
}

/**
 * Resolves Extra Time (91'~120') and, if still drawn, Penalty Shootout for knockout matches
 * (Single-leg Domestic Cup / UCL Final OR 2nd-leg UCL Knockout ties).
 * Continues stamina drain from 90' into 108' (rewarding high STA and the 6th ET substitution).
 */
export function simulateExtraTimeAndPenalties(params: {
  baseResult: MatchResult;
  homeClub: Club;
  awayClub: Club;
  homeRoster: Player[];
  awayRoster: Player[];
  userContext?: UserMatchContext;
  aggHomeBeforeMatch?: number;
  aggAwayBeforeMatch?: number;
  /** v12.72.0: 원정 다득점 규정 (스토리 2021-22 이전 UCL 2차전) */
  awayGoalsRule?: boolean;
  extraTimeSubIds?: string[];
  rng?: () => number;
}): MatchResult {
  const {
    baseResult,
    homeClub,
    awayClub,
    homeRoster,
    awayRoster,
    userContext,
    aggHomeBeforeMatch,
    aggAwayBeforeMatch,
    awayGoalsRule = false,
    extraTimeSubIds = [],
    rng = Math.random,
  } = params;

  // v12.51 a man sent off in normal time takes no part in extra time
  const { sentOff: etSentOff } = collectMatchDiscipline(baseResult.events);
  const etHomeRoster = homeRoster.filter((p) => !etSentOff.has(p.id));
  const etAwayRoster = awayRoster.filter((p) => !etSentOff.has(p.id));

  const home90 = baseResult.homeGoals90 ?? baseResult.homeGoals;
  const away90 = baseResult.awayGoals90 ?? baseResult.awayGoals;
  const aggBeforeH = aggHomeBeforeMatch ?? 0;
  const aggBeforeA = aggAwayBeforeMatch ?? 0;

  // Already decided in 90 minutes (aggregate, or away goals when that rule applies) -> return as-is
  if (
    !isTwoLegTieLevel({
      aggHomeBefore: aggBeforeH,
      aggAwayBefore: aggBeforeA,
      homeGoals: home90,
      awayGoals: away90,
      awayGoalsRule,
    })
  ) {
    return baseResult;
  }

  const isHomeUser = Boolean(
    userContext && baseResult.homeTeamId === userContext.userClubId,
  );
  const isAwayUser = Boolean(
    userContext && baseResult.awayTeamId === userContext.userClubId,
  );

  const enteredAtMinute: Record<string, number> = {};
  const freshSubEntryMap = new Map<string, number>();
  for (const id of userContext?.halftimeSubIds ?? []) {
    enteredAtMinute[id] = 45;
    freshSubEntryMap.set(id, 45);
  }
  for (const rec of userContext?.liveSubs ?? []) {
    enteredAtMinute[rec.inPlayerId] = rec.minute;
    freshSubEntryMap.set(rec.inPlayerId, rec.minute);
  }
  for (const id of extraTimeSubIds) {
    enteredAtMinute[id] = 90;
    freshSubEntryMap.set(id, 90);
  }

  const resolved = resolveMatchStrengths({
    homeClub,
    awayClub,
    homeRoster,
    awayRoster,
    isHomeUser,
    isAwayUser,
    userContext,
    isSecondHalf: true,
    evalMinute: 108,
    enteredAtMinute,
    neutralVenue: baseResult.neutralVenue,
  });

  const { lambdaHome, lambdaAway } = computeExpectedGoals(
    resolved.home,
    resolved.away,
  );

  // 30 minutes of cautious high-stakes Extra Time (~0.31x of 90-min xG)
  const homeEtXg = Math.round(lambdaHome * 0.31 * 100) / 100;
  const awayEtXg = Math.round(lambdaAway * 0.31 * 100) / 100;

  const homeEtGoals = samplePoisson(homeEtXg, rng);
  const awayEtGoals = samplePoisson(awayEtXg, rng);

  const etEvents: MatchEvent[] = [
    {
      minute: 91,
      half: 2,
      type: 'kickoff',
      teamId: homeClub.id,
      description: '연장 전반 킥오프! 이제 30분을 더 뜁니다.',
    },
    ...generateHalfGoalEvents({
      goals: homeEtGoals,
      half: 2,
      club: homeClub,
      roster: etHomeRoster,
      defendingRoster: etAwayRoster,
      tactic: resolved.homeTactic,
      managerTraitId: userContext?.managerTraitId,
      isUser: isHomeUser,
      minStart: 92,
      maxMinute: 119,
      freshSubEntryMinute: isHomeUser ? freshSubEntryMap : undefined,
      playerShareModifiers: resolved.homeShareModifiers,
      setPieceTakers: resolved.homeSetPieceTakers,
      rng,
    }),
    ...generateHalfGoalEvents({
      goals: awayEtGoals,
      half: 2,
      club: awayClub,
      roster: etAwayRoster,
      defendingRoster: etHomeRoster,
      tactic: resolved.awayTactic,
      managerTraitId: userContext?.managerTraitId,
      isUser: isAwayUser,
      minStart: 92,
      maxMinute: 119,
      freshSubEntryMinute: isAwayUser ? freshSubEntryMap : undefined,
      playerShareModifiers: resolved.awayShareModifiers,
      setPieceTakers: resolved.awaySetPieceTakers,
      rng,
    }),
  ];

  // Add 1-2 tense ET chance/save events so ET feels dramatic even if 0-0
  const flavorPool = generateHalfFlavorEvents({
    half: 2,
    homeClub,
    awayClub,
    homeRoster,
    awayRoster,
    homeTactic: resolved.homeTactic,
    awayTactic: resolved.awayTactic,
    isHomeUser,
    isAwayUser,
    managerTraitId: userContext?.managerTraitId,
    minStart: 94,
    maxMinute: 118,
    homeSetPieceTakers: resolved.homeSetPieceTakers,
    awaySetPieceTakers: resolved.awaySetPieceTakers,
    rng,
  }).slice(0, 2);
  etEvents.push(...flavorPool);
  const etSides = extraTimeSides({ baseResult, homeClub, awayClub, homeRoster, awayRoster, isHomeUser, isAwayUser, userContext });
  settleEventSubjects({ events: etEvents, told: baseResult.events, sides: etSides, ratings: baseResult.playerRatings });

  etEvents.sort((a, b) => {
    if (a.minute !== b.minute) return a.minute - b.minute;
    if (a.type === 'kickoff') return -1;
    if (b.type === 'kickoff') return 1;
    return 0;
  });

  const totalHomeGoals = home90 + homeEtGoals;
  const totalAwayGoals = away90 + awayEtGoals;
  const etLeader = resolveTwoLegLeader({
    aggHomeBefore: aggBeforeH,
    aggAwayBefore: aggBeforeA,
    homeGoals: totalHomeGoals,
    awayGoals: totalAwayGoals,
    awayGoalsRule,
  });

  let penalties: ExtraTimeInfo['penalties'] | undefined;
  let winnerTeamId: string;

  if (etLeader === 'home') {
    winnerTeamId = homeClub.id;
  } else if (etLeader === 'away') {
    winnerTeamId = awayClub.id;
  } else {
    penalties = simulatePenaltyShootoutOnly({
      homeClub,
      awayClub,
      homeRoster: etHomeRoster,
      awayRoster: etAwayRoster,
      homePenaltyTakerId: resolved.homeSetPieceTakers?.penaltyPlayerId,
      awayPenaltyTakerId: resolved.awaySetPieceTakers?.penaltyPlayerId,
      rng,
    });
    winnerTeamId = penalties.winnerTeamId;
    penalties.kicks = settleShootoutKickers(penalties.kicks, baseResult.events, etSides, baseResult.playerRatings);
  }

  etEvents.push({
    minute: 120,
    half: 2,
    type: 'fulltime',
    teamId: winnerTeamId,
    description: extraTimeClosingLine({
      homeClub,
      awayClub,
      homeGoals: totalHomeGoals,
      awayGoals: totalAwayGoals,
      aggHomeBefore: aggHomeBeforeMatch,
      aggAwayBefore: aggAwayBeforeMatch,
      winnerTeamId,
      penalties,
    }),
  });

  // Update player ratings to reflect ET goals, assists, and +30 minutes played
  const etGoalCounts = new Map<string, number>();
  const etAssistCounts = new Map<string, number>();
  for (const ev of etEvents) {
    if (ev.type === 'goal') {
      if (ev.scorerId) {
        const k = `${ev.teamId}:${ev.scorerId}`;
        etGoalCounts.set(k, (etGoalCounts.get(k) ?? 0) + 1);
      }
      if (ev.assistId) {
        const k = `${ev.teamId}:${ev.assistId}`;
        etAssistCounts.set(k, (etAssistCounts.get(k) ?? 0) + 1);
      }
    }
  }

  const leftAt = leaveMinutes(baseResult.events, baseResult.playerRatings);
  const updatedRatings: MatchPlayerRating[] = baseResult.playerRatings.map((pr) => {
    const key = `${pr.teamId}:${pr.playerId}`;
    const g = etGoalCounts.get(key) ?? 0;
    const a = etAssistCounts.get(key) ?? 0;
    const ratingBoost = g * 0.9 + a * 0.55;
    return {
      ...pr,
      goals: pr.goals + g,
      assists: pr.assists + a,
      minutesPlayed: pr.minutesPlayed + extraMinutes(pr, leftAt.get(key)),
      rating: Math.round(clamp(pr.rating + ratingBoost, 4.2, 10.0) * 10) / 10,
    };
  });

  // Add any newly entered ET user sub who wasn't in the 90-min ratings yet
  if (userContext && extraTimeSubIds.length > 0) {
    const existingUserIds = new Set(
      updatedRatings
        .filter((r) => r.teamId === userContext.userClubId)
        .map((r) => r.playerId),
    );
    const activeUserRoster = isHomeUser ? homeRoster : awayRoster;
    for (const subId of extraTimeSubIds) {
      if (existingUserIds.has(subId)) continue;
      const p = activeUserRoster.find((x) => x.id === subId);
      if (!p) continue;
      const key = `${userContext.userClubId}:${p.id}`;
      const g = etGoalCounts.get(key) ?? 0;
      const a = etAssistCounts.get(key) ?? 0;
      updatedRatings.push({
        playerId: p.id,
        playerName: formatPlayerRecordName(p),
        teamId: userContext.userClubId,
        position: p.position,
        subPosition: getPrimaryPosition(p),
        rating: Math.round(clamp(6.8 + g * 1.1 + a * 0.65, 5.5, 10.0) * 10) / 10,
        goals: g,
        assists: a,
        xg: g > 0 ? 0.45 : 0.12,
        minutesPlayed: 30,
        isSub: true,
        isLegend: p.isLegend,
        ...(p.classicEra ? { classicEra: p.classicEra } : {}),
      });
    }
  }

  let mom = updatedRatings[0];
  for (const r of updatedRatings) {
    if (
      r.rating > mom.rating ||
      (r.rating === mom.rating && r.goals + r.assists > mom.goals + mom.assists)
    ) {
      mom = r;
    }
  }

  const extraTime: ExtraTimeInfo = {
    homeEtGoals,
    awayEtGoals,
    etEvents,
    penalties,
    winnerTeamId,
  };

  return {
    ...baseResult,
    homeGoals: totalHomeGoals,
    awayGoals: totalAwayGoals,
    homeGoals90: home90,
    awayGoals90: away90,
    homeXg: Math.round((baseResult.homeXg + homeEtXg) * 100) / 100,
    awayXg: Math.round((baseResult.awayXg + awayEtXg) * 100) / 100,
    homeShots: baseResult.homeShots + Math.max(homeEtGoals, Math.round(homeEtXg * 6)),
    awayShots: baseResult.awayShots + Math.max(awayEtGoals, Math.round(awayEtXg * 6)),
    homeShotsOnTarget:
      baseResult.homeShotsOnTarget + Math.max(homeEtGoals, Math.round(homeEtXg * 2.05)),
    awayShotsOnTarget:
      baseResult.awayShotsOnTarget + Math.max(awayEtGoals, Math.round(awayEtXg * 2.05)),
    extraTime,
    events: [...baseResult.events.filter((e) => e.type !== 'fulltime'), ...etEvents],
    playerRatings: updatedRatings,
    momPlayerId: mom?.playerId ?? baseResult.momPlayerId,
    momPlayerName: mom?.playerName ?? baseResult.momPlayerName,
    momRating: mom?.rating ?? baseResult.momRating,
  };
}

/**
 * Simulates Extra Time 1st Half (91'~105') only, pausing at 105' ET Halftime
 * so the manager can adjust tactics/formation or make an additional substitution before 106'~120'.
 */
export function simulateExtraTimeFirstHalf(params: {
  baseResult: MatchResult;
  homeClub: Club;
  awayClub: Club;
  homeRoster: Player[];
  awayRoster: Player[];
  userContext?: UserMatchContext;
  opponentUserContext?: UserMatchContext;
  extraTimeSubIds?: string[];
  opponentExtraTimeSubIds?: string[];
  rng?: () => number;
}): MatchResult {
  const {
    baseResult,
    homeClub,
    awayClub,
    homeRoster,
    awayRoster,
    userContext,
    opponentUserContext,
    extraTimeSubIds = [],
    opponentExtraTimeSubIds = [],
    rng = Math.random,
  } = params;

  // v12.51 a man sent off in normal time takes no part in extra time
  const { sentOff: etSentOff } = collectMatchDiscipline(baseResult.events);
  const etHomeRoster = homeRoster.filter((p) => !etSentOff.has(p.id));
  const etAwayRoster = awayRoster.filter((p) => !etSentOff.has(p.id));

  const home90 = baseResult.homeGoals90 ?? baseResult.homeGoals;
  const away90 = baseResult.awayGoals90 ?? baseResult.awayGoals;

  const isHomeUser = Boolean(
    userContext && baseResult.homeTeamId === userContext.userClubId,
  );
  const isAwayUser = Boolean(
    userContext && baseResult.awayTeamId === userContext.userClubId,
  );

  const enteredAtMinute: Record<string, number> = {};
  const freshSubEntryMap = new Map<string, number>();
  for (const id of userContext?.halftimeSubIds ?? []) {
    enteredAtMinute[id] = 45;
    freshSubEntryMap.set(id, 45);
  }
  for (const rec of userContext?.liveSubs ?? []) {
    enteredAtMinute[rec.inPlayerId] = rec.minute;
    freshSubEntryMap.set(rec.inPlayerId, rec.minute);
  }
  for (const id of extraTimeSubIds) {
    enteredAtMinute[id] = 90;
    freshSubEntryMap.set(id, 90);
  }

  const opponentEnteredAtMinute: Record<string, number> = {};
  for (const id of opponentUserContext?.halftimeSubIds ?? []) {
    opponentEnteredAtMinute[id] = 45;
  }
  for (const id of opponentExtraTimeSubIds) {
    opponentEnteredAtMinute[id] = 90;
  }

  const resolved = resolveMatchStrengths({
    homeClub,
    awayClub,
    homeRoster,
    awayRoster,
    isHomeUser,
    isAwayUser,
    userContext,
    opponentUserContext,
    isSecondHalf: true,
    evalMinute: 98,
    enteredAtMinute,
    opponentEnteredAtMinute,
    neutralVenue: baseResult.neutralVenue,
  });

  const { lambdaHome, lambdaAway } = computeExpectedGoals(
    resolved.home,
    resolved.away,
  );

  // 15 minutes of ET 1st half (~0.155x of 90-min xG)
  const homeEt1Xg = Math.round(lambdaHome * 0.155 * 100) / 100;
  const awayEt1Xg = Math.round(lambdaAway * 0.155 * 100) / 100;

  const homeEt1Goals = samplePoisson(homeEt1Xg, rng);
  const awayEt1Goals = samplePoisson(awayEt1Xg, rng);

  const et1Events: MatchEvent[] = [
    {
      minute: 91,
      half: 2,
      type: 'kickoff',
      teamId: homeClub.id,
      description: '연장 전반 킥오프! 이제 30분을 더 뜁니다.',
    },
    ...generateHalfGoalEvents({
      goals: homeEt1Goals,
      half: 2,
      club: homeClub,
      roster: etHomeRoster,
      defendingRoster: etAwayRoster,
      tactic: resolved.homeTactic,
      managerTraitId: userContext?.managerTraitId,
      isUser: isHomeUser,
      minStart: 92,
      maxMinute: 104,
      freshSubEntryMinute: isHomeUser ? freshSubEntryMap : undefined,
      playerShareModifiers: resolved.homeShareModifiers,
      setPieceTakers: resolved.homeSetPieceTakers,
      rng,
    }),
    ...generateHalfGoalEvents({
      goals: awayEt1Goals,
      half: 2,
      club: awayClub,
      roster: etAwayRoster,
      defendingRoster: etHomeRoster,
      tactic: resolved.awayTactic,
      managerTraitId: userContext?.managerTraitId,
      isUser: isAwayUser,
      minStart: 92,
      maxMinute: 104,
      freshSubEntryMinute: isAwayUser ? freshSubEntryMap : undefined,
      playerShareModifiers: resolved.awayShareModifiers,
      setPieceTakers: resolved.awaySetPieceTakers,
      rng,
    }),
  ];

  const flavor1 = generateHalfFlavorEvents({
    half: 2,
    homeClub,
    awayClub,
    homeRoster,
    awayRoster,
    homeTactic: resolved.homeTactic,
    awayTactic: resolved.awayTactic,
    isHomeUser,
    isAwayUser,
    managerTraitId: userContext?.managerTraitId,
    minStart: 93,
    maxMinute: 104,
    homeSetPieceTakers: resolved.homeSetPieceTakers,
    awaySetPieceTakers: resolved.awaySetPieceTakers,
    rng,
  }).slice(0, 1);
  et1Events.push(...flavor1);
  settleEventSubjects({
    events: et1Events,
    told: baseResult.events,
    sides: extraTimeSides({ baseResult, homeClub, awayClub, homeRoster, awayRoster, isHomeUser, isAwayUser, userContext, opponentUserContext }),
    ratings: baseResult.playerRatings,
  });

  et1Events.sort((a, b) => {
    if (a.minute !== b.minute) return a.minute - b.minute;
    if (a.type === 'kickoff') return -1;
    if (b.type === 'kickoff') return 1;
    return 0;
  });

  et1Events.push({
    minute: 105,
    half: 2,
    type: 'halftime',
    teamId: homeClub.id,
    description: `연장 전반 종료 (${homeClub.shortName} ${home90 + homeEt1Goals} - ${away90 + awayEt1Goals} ${awayClub.shortName}). 잠깐 숨을 고르고 연장 후반으로 갑니다.`,
  });

  return {
    ...baseResult,
    homeGoals: home90 + homeEt1Goals,
    awayGoals: away90 + awayEt1Goals,
    homeGoals90: home90,
    awayGoals90: away90,
    homeTactic: resolved.homeTactic,
    awayTactic: resolved.awayTactic,
    homeFormation: resolved.homeFormation,
    awayFormation: resolved.awayFormation,
    homeXg: Math.round((baseResult.homeXg + homeEt1Xg) * 100) / 100,
    awayXg: Math.round((baseResult.awayXg + awayEt1Xg) * 100) / 100,
    homeShots:
      baseResult.homeShots + Math.max(homeEt1Goals, Math.round(homeEt1Xg * 6)),
    awayShots:
      baseResult.awayShots + Math.max(awayEt1Goals, Math.round(awayEt1Xg * 6)),
    homeShotsOnTarget:
      baseResult.homeShotsOnTarget +
      Math.max(homeEt1Goals, Math.round(homeEt1Xg * 2.05)),
    awayShotsOnTarget:
      baseResult.awayShotsOnTarget +
      Math.max(awayEt1Goals, Math.round(awayEt1Xg * 2.05)),
    extraTime: {
      homeEtGoals: homeEt1Goals,
      awayEtGoals: awayEt1Goals,
      etEvents: et1Events,
      winnerTeamId: homeClub.id,
    },
    events: [
      ...baseResult.events.filter((e) => e.type !== 'fulltime'),
      ...et1Events,
    ],
  };
}

/**
 * v12.87 the winner of a tie whose extra time was decided on the pitch: the leader on the score (and the
 * aggregate, with the away-goals rule where it applies), or - still level after 120' - a shoot-out rolled
 * now, from the men who finished the match (anyone sent off in it takes no kick). The 120' line is
 * written for the new outcome. The kicks come from `rng` (the match's own seed in the callers).
 */
export function settleExtraTimeAfterPlay(params: {
  result: MatchResult;
  homeClub: Club;
  awayClub: Club;
  homeRoster: Player[];
  awayRoster: Player[];
  homePenaltyTakerId?: string | null;
  awayPenaltyTakerId?: string | null;
  aggHomeBeforeMatch?: number;
  aggAwayBeforeMatch?: number;
  awayGoalsRule?: boolean;
  rng: () => number;
}): MatchResult {
  const { result, homeClub, awayClub } = params;
  const { sentOff } = collectMatchDiscipline(result.events);
  const leader = resolveTwoLegLeader({
    aggHomeBefore: params.aggHomeBeforeMatch ?? 0,
    aggAwayBefore: params.aggAwayBeforeMatch ?? 0,
    homeGoals: result.homeGoals,
    awayGoals: result.awayGoals,
    awayGoalsRule: params.awayGoalsRule ?? false,
  });
  let penalties: ExtraTimeInfo['penalties'] | undefined;
  let winnerTeamId: string;
  if (leader === 'home') winnerTeamId = homeClub.id;
  else if (leader === 'away') winnerTeamId = awayClub.id;
  else {
    penalties = simulatePenaltyShootoutOnly({
      homeClub,
      awayClub,
      homeRoster: params.homeRoster.filter((p) => !sentOff.has(p.id)),
      awayRoster: params.awayRoster.filter((p) => !sentOff.has(p.id)),
      homePenaltyTakerId: params.homePenaltyTakerId ?? null,
      awayPenaltyTakerId: params.awayPenaltyTakerId ?? null,
      rng: params.rng,
    });
    winnerTeamId = penalties.winnerTeamId;
    const lateMen = [...(result.aiHalftimeAdjustment?.updatedStarters ?? []), ...(result.aiHalftimeAdjustment?.updatedBench ?? [])];
    penalties.kicks = settleShootoutKickers(
      penalties.kicks,
      result.events,
      [
        { teamId: homeClub.id, lineup: params.homeRoster, squad: lateMen },
        { teamId: awayClub.id, lineup: params.awayRoster, squad: lateMen },
      ],
      result.playerRatings,
    );
  }
  const fullTime: MatchEvent = {
    minute: 120,
    half: 2,
    type: 'fulltime',
    teamId: winnerTeamId,
    description: extraTimeClosingLine({
      homeClub,
      awayClub,
      homeGoals: result.homeGoals,
      awayGoals: result.awayGoals,
      aggHomeBefore: params.aggHomeBeforeMatch,
      aggAwayBefore: params.aggAwayBeforeMatch,
      winnerTeamId,
      penalties,
    }),
  };
  const replaceFullTime = (events: MatchEvent[]): MatchEvent[] => [
    ...events.filter((ev) => !(ev.type === 'fulltime' && ev.minute >= 120)),
    fullTime,
  ];
  const extraTime: ExtraTimeInfo = {
    homeEtGoals: result.extraTime?.homeEtGoals ?? 0,
    awayEtGoals: result.extraTime?.awayEtGoals ?? 0,
    etEvents: replaceFullTime(result.extraTime?.etEvents ?? result.events.filter((ev) => ev.minute > 90)),
    winnerTeamId,
    ...(penalties ? { penalties } : {}),
  };
  return { ...result, events: replaceFullTime(result.events), extraTime };
}

/**
 * Simulates Extra Time 2nd Half (106'~120') from a completed ET 1st Half result,
 * reflecting any 105' ET halftime tactics/formation/substitution changes, and runs Penalty Shootout if still tied.
 */
export function simulateExtraTimeSecondHalfAndPenalties(params: {
  et1Result: MatchResult;
  homeClub: Club;
  awayClub: Club;
  homeRoster: Player[];
  awayRoster: Player[];
  userContext?: UserMatchContext;
  opponentUserContext?: UserMatchContext;
  aggHomeBeforeMatch?: number;
  aggAwayBeforeMatch?: number;
  /** v12.72.0: 원정 다득점 규정 */
  awayGoalsRule?: boolean;
  extraTimeSubIds?: string[];
  opponentExtraTimeSubIds?: string[];
  rng?: () => number;
}): MatchResult {
  const {
    et1Result,
    homeClub,
    awayClub,
    homeRoster,
    awayRoster,
    userContext,
    opponentUserContext,
    aggHomeBeforeMatch,
    aggAwayBeforeMatch,
    awayGoalsRule = false,
    extraTimeSubIds = [],
    opponentExtraTimeSubIds = [],
    rng = Math.random,
  } = params;

  // v12.51 a man sent off in normal time takes no part in extra time
  const { sentOff: etSentOff } = collectMatchDiscipline(et1Result.events);
  const etHomeRoster = homeRoster.filter((p) => !etSentOff.has(p.id));
  const etAwayRoster = awayRoster.filter((p) => !etSentOff.has(p.id));

  const home90 = et1Result.homeGoals90 ?? et1Result.homeGoals;
  const away90 = et1Result.awayGoals90 ?? et1Result.awayGoals;
  const homeEt1Goals = et1Result.extraTime?.homeEtGoals ?? 0;
  const awayEt1Goals = et1Result.extraTime?.awayEtGoals ?? 0;
  const et1Events = et1Result.extraTime?.etEvents ?? [];
  const aggBeforeH = aggHomeBeforeMatch ?? 0;
  const aggBeforeA = aggAwayBeforeMatch ?? 0;

  const isHomeUser = Boolean(
    userContext && et1Result.homeTeamId === userContext.userClubId,
  );
  const isAwayUser = Boolean(
    userContext && et1Result.awayTeamId === userContext.userClubId,
  );

  const enteredAtMinute: Record<string, number> = {};
  const freshSubEntryMap = new Map<string, number>();
  for (const id of userContext?.halftimeSubIds ?? []) {
    enteredAtMinute[id] = 45;
    freshSubEntryMap.set(id, 45);
  }
  for (const rec of userContext?.liveSubs ?? []) {
    enteredAtMinute[rec.inPlayerId] = rec.minute;
    freshSubEntryMap.set(rec.inPlayerId, rec.minute);
  }
  for (const id of extraTimeSubIds) {
    if (enteredAtMinute[id] === undefined) {
      enteredAtMinute[id] = 105;
      freshSubEntryMap.set(id, 105);
    }
  }

  const opponentEnteredAtMinute: Record<string, number> = {};
  for (const id of opponentUserContext?.halftimeSubIds ?? []) {
    opponentEnteredAtMinute[id] = 45;
  }
  for (const id of opponentExtraTimeSubIds) {
    if (opponentEnteredAtMinute[id] === undefined) {
      opponentEnteredAtMinute[id] = 105;
    }
  }

  const scoreDiffHome =
    aggBeforeH + home90 + homeEt1Goals - (aggBeforeA + away90 + awayEt1Goals);

  const resolved = resolveMatchStrengths({
    homeClub,
    awayClub,
    homeRoster,
    awayRoster,
    isHomeUser,
    isAwayUser,
    userContext,
    opponentUserContext,
    isSecondHalf: true,
    scoreDiffHome,
    evalMinute: 114,
    enteredAtMinute,
    opponentEnteredAtMinute,
    neutralVenue: et1Result.neutralVenue,
  });

  const { lambdaHome, lambdaAway } = computeExpectedGoals(
    resolved.home,
    resolved.away,
  );

  const homeEt2Xg = Math.round(lambdaHome * 0.16 * 100) / 100;
  const awayEt2Xg = Math.round(lambdaAway * 0.16 * 100) / 100;

  const homeEt2Goals = samplePoisson(homeEt2Xg, rng);
  const awayEt2Goals = samplePoisson(awayEt2Xg, rng);

  const et2Events: MatchEvent[] = [
    {
      minute: 106,
      half: 2,
      type: 'kickoff',
      teamId: awayClub.id,
      description: '연장 후반 킥오프! 마지막 15분입니다.',
    },
    ...generateHalfGoalEvents({
      goals: homeEt2Goals,
      half: 2,
      club: homeClub,
      roster: etHomeRoster,
      defendingRoster: etAwayRoster,
      tactic: resolved.homeTactic,
      managerTraitId: userContext?.managerTraitId,
      isUser: isHomeUser,
      minStart: 107,
      maxMinute: 119,
      freshSubEntryMinute: isHomeUser ? freshSubEntryMap : undefined,
      playerShareModifiers: resolved.homeShareModifiers,
      setPieceTakers: resolved.homeSetPieceTakers,
      rng,
    }),
    ...generateHalfGoalEvents({
      goals: awayEt2Goals,
      half: 2,
      club: awayClub,
      roster: etAwayRoster,
      defendingRoster: etHomeRoster,
      tactic: resolved.awayTactic,
      managerTraitId: userContext?.managerTraitId,
      isUser: isAwayUser,
      minStart: 107,
      maxMinute: 119,
      freshSubEntryMinute: isAwayUser ? freshSubEntryMap : undefined,
      playerShareModifiers: resolved.awayShareModifiers,
      setPieceTakers: resolved.awaySetPieceTakers,
      rng,
    }),
  ];

  const flavor2 = generateHalfFlavorEvents({
    half: 2,
    homeClub,
    awayClub,
    homeRoster,
    awayRoster,
    homeTactic: resolved.homeTactic,
    awayTactic: resolved.awayTactic,
    isHomeUser,
    isAwayUser,
    managerTraitId: userContext?.managerTraitId,
    minStart: 108,
    maxMinute: 119,
    homeSetPieceTakers: resolved.homeSetPieceTakers,
    awaySetPieceTakers: resolved.awaySetPieceTakers,
    rng,
  }).slice(0, 1);
  et2Events.push(...flavor2);
  const etSides = extraTimeSides({ baseResult: et1Result, homeClub, awayClub, homeRoster, awayRoster, isHomeUser, isAwayUser, userContext, opponentUserContext });
  settleEventSubjects({ events: et2Events, told: et1Result.events, sides: etSides, ratings: et1Result.playerRatings });

  et2Events.sort((a, b) => {
    if (a.minute !== b.minute) return a.minute - b.minute;
    if (a.type === 'kickoff') return -1;
    if (b.type === 'kickoff') return 1;
    return 0;
  });

  const totalEtEvents = [...et1Events, ...et2Events];
  const totalHomeEtGoals = homeEt1Goals + homeEt2Goals;
  const totalAwayEtGoals = awayEt1Goals + awayEt2Goals;
  const totalHomeGoals = home90 + totalHomeEtGoals;
  const totalAwayGoals = away90 + totalAwayEtGoals;
  const etLeader = resolveTwoLegLeader({
    aggHomeBefore: aggBeforeH,
    aggAwayBefore: aggBeforeA,
    homeGoals: totalHomeGoals,
    awayGoals: totalAwayGoals,
    awayGoalsRule,
  });

  let penalties: ExtraTimeInfo['penalties'] | undefined;
  let winnerTeamId: string;

  if (etLeader === 'home') {
    winnerTeamId = homeClub.id;
  } else if (etLeader === 'away') {
    winnerTeamId = awayClub.id;
  } else {
    penalties = simulatePenaltyShootoutOnly({
      homeClub,
      awayClub,
      homeRoster: etHomeRoster,
      awayRoster: etAwayRoster,
      homePenaltyTakerId: resolved.homeSetPieceTakers?.penaltyPlayerId,
      awayPenaltyTakerId: resolved.awaySetPieceTakers?.penaltyPlayerId,
      rng,
    });
    winnerTeamId = penalties.winnerTeamId;
    penalties.kicks = settleShootoutKickers(penalties.kicks, et1Result.events, etSides, et1Result.playerRatings);
  }

  totalEtEvents.push({
    minute: 120,
    half: 2,
    type: 'fulltime',
    teamId: winnerTeamId,
    description: extraTimeClosingLine({
      homeClub,
      awayClub,
      homeGoals: totalHomeGoals,
      awayGoals: totalAwayGoals,
      aggHomeBefore: aggHomeBeforeMatch,
      aggAwayBefore: aggAwayBeforeMatch,
      winnerTeamId,
      penalties,
    }),
  });

  // Update player ratings across full ET (ET1 + ET2)
  const etGoalCounts = new Map<string, number>();
  const etAssistCounts = new Map<string, number>();
  for (const ev of totalEtEvents) {
    if (ev.type === 'goal') {
      if (ev.scorerId) {
        const k = `${ev.teamId}:${ev.scorerId}`;
        etGoalCounts.set(k, (etGoalCounts.get(k) ?? 0) + 1);
      }
      if (ev.assistId) {
        const k = `${ev.teamId}:${ev.assistId}`;
        etAssistCounts.set(k, (etAssistCounts.get(k) ?? 0) + 1);
      }
    }
  }

  const leftAt = leaveMinutes(et1Result.events, et1Result.playerRatings);
  const updatedRatings: MatchPlayerRating[] = et1Result.playerRatings.map((pr) => {
    const key = `${pr.teamId}:${pr.playerId}`;
    const g = etGoalCounts.get(key) ?? 0;
    const a = etAssistCounts.get(key) ?? 0;
    const ratingBoost = g * 0.9 + a * 0.55;
    return {
      ...pr,
      goals: pr.goals + g,
      assists: pr.assists + a,
      minutesPlayed: pr.minutesPlayed + extraMinutes(pr, leftAt.get(key)),
      rating: Math.round(clamp(pr.rating + ratingBoost, 4.2, 10.0) * 10) / 10,
    };
  });

  if (userContext && extraTimeSubIds.length > 0) {
    const existingUserIds = new Set(
      updatedRatings
        .filter((r) => r.teamId === userContext.userClubId)
        .map((r) => r.playerId),
    );
    const activeUserRoster = isHomeUser ? homeRoster : awayRoster;
    for (const subId of extraTimeSubIds) {
      if (existingUserIds.has(subId)) continue;
      const p = activeUserRoster.find((x) => x.id === subId);
      if (!p) continue;
      const key = `${userContext.userClubId}:${p.id}`;
      const g = etGoalCounts.get(key) ?? 0;
      const a = etAssistCounts.get(key) ?? 0;
      updatedRatings.push({
        playerId: p.id,
        playerName: formatPlayerRecordName(p),
        teamId: userContext.userClubId,
        position: p.position,
        subPosition: getPrimaryPosition(p),
        rating: Math.round(clamp(6.8 + g * 1.1 + a * 0.65, 5.5, 10.0) * 10) / 10,
        goals: g,
        assists: a,
        xg: g > 0 ? 0.45 : 0.12,
        minutesPlayed: enteredAtMinute[subId] === 105 ? 15 : 30,
        isSub: true,
        isLegend: p.isLegend,
        ...(p.classicEra ? { classicEra: p.classicEra } : {}),
      });
    }
  }

  let mom = updatedRatings[0];
  for (const r of updatedRatings) {
    if (
      r.rating > mom.rating ||
      (r.rating === mom.rating && r.goals + r.assists > mom.goals + mom.assists)
    ) {
      mom = r;
    }
  }

  const basePreEtEvents = et1Result.events.filter(
    (e) => e.minute <= 90 && e.type !== 'fulltime',
  );

  return {
    ...et1Result,
    homeGoals: totalHomeGoals,
    awayGoals: totalAwayGoals,
    homeGoals90: home90,
    awayGoals90: away90,
    homeTactic: resolved.homeTactic,
    awayTactic: resolved.awayTactic,
    homeFormation: resolved.homeFormation,
    awayFormation: resolved.awayFormation,
    homeXg: Math.round((et1Result.homeXg + homeEt2Xg) * 100) / 100,
    awayXg: Math.round((et1Result.awayXg + awayEt2Xg) * 100) / 100,
    homeShots:
      et1Result.homeShots + Math.max(homeEt2Goals, Math.round(homeEt2Xg * 6)),
    awayShots:
      et1Result.awayShots + Math.max(awayEt2Goals, Math.round(awayEt2Xg * 6)),
    homeShotsOnTarget:
      et1Result.homeShotsOnTarget +
      Math.max(homeEt2Goals, Math.round(homeEt2Xg * 2.05)),
    awayShotsOnTarget:
      et1Result.awayShotsOnTarget +
      Math.max(awayEt2Goals, Math.round(awayEt2Xg * 2.05)),
    extraTime: {
      homeEtGoals: totalHomeEtGoals,
      awayEtGoals: totalAwayEtGoals,
      etEvents: totalEtEvents,
      penalties,
      winnerTeamId,
    },
    events: [...basePreEtEvents, ...totalEtEvents],
    playerRatings: updatedRatings,
    momPlayerId: mom?.playerId ?? et1Result.momPlayerId,
    momPlayerName: mom?.playerName ?? et1Result.momPlayerName,
    momRating: mom?.rating ?? et1Result.momRating,
  };
}
