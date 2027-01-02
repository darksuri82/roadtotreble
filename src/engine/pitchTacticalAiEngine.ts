import type {
  BallFlightType,
  OffBallIntentId,
  PitchPassPatternId,
  PitchShotStyleId,
  PitchSimState,
  PlayerAgentProfile,
  PlayerAgentState,
  SimVec2,
  TeamRelationalPlanCache,
  TeamTacticalDoctrine,
} from './pitchSimTypes';
import { isBallOutOfPlay, isRestartActor, resolveFreeKickRetreat, wasSteeredByRestartThisTick } from './pitchRestartEngine';
import {
  resolveStyleFinishingShotLean,
  STYLE_FINISHING_EXTRA_PASS_EDGE,
  STYLE_FINISHING_EXTRA_PASS_LOOK,
  STYLE_FINISHING_RANGE_SCORE,
} from './teamStyleEngine';
import { capPressedKeeperDecision, stepGoalkeeperIntelligence, tryKeeperFootComposure } from './pitchGoalkeeperEngine';
import {
  applyBuildupToSupportTarget,
  applyBypassToSupportTarget,
  buildBuildupFrame,
  BYPASS_MIN_LONG_DIST,
  evaluatePressBaitPause,
  evaluateShortToLongBypass,
  getBuildupSide,
  noteBuildupPass,
  noteBypassRead,
  notePressBaitStart,
  readBuildupKeeperSpot,
} from './pitchBuildupIntelligence';
import type { ShortToLongBypass } from './pitchBuildupIntelligence';
import {
  applyPressEscapeToSupportTarget,
  notePressEscapePass,
  readPressEscapeSlot,
  refreshPressEscapePicture,
  resolvePressEscapePassBonus,
  ESCAPE_PICK_MIN_PCOMP,
  ESCAPE_PICK_SLACK,
  resolveEscapeReadSkill,
} from './pitchPressEscapeEngine';
import type { PressEscapePassRead } from './pitchPressEscapeEngine';
import {
  applyPressingToDefendTarget,
  applyZonalBlockSlide,
  buildPressingPlan,
  readCarrierMarkerIdx,
  readPressingBiteIdx,
} from './pitchPressingSystems';
import {
  applyGrammarAnchors,
  applyGrammarToSupportTarget,
  buildTeamGrammarFrame,
  holdFrontWaiterTarget,
  readTeamGear,
  resolveFrontWaiterIdxs,
  resolveLavolpianaCandidate,
  resolveTacticIdentityProfile,
} from './pitchTacticalGrammar';
import {
  OFFSIDE_HOLD_MARGIN,
  OFFSIDE_HOLD_MARGIN_ELITE,
  TIMED_RUN_BEYOND,
  TIMED_RUN_GIVE_UP_SEC,
  TIMED_RUN_REST_SEC,
  TIMED_RUN_RIDE_DEPTH,
  computeOffsideLineX,
  isInOffsidePosition,
  resolveOffsideExcess,
  resolveOnsideHoldX,
  hashUnit,
  resolvePasserScanLagSec,
  resolveRunUpSec,
  resolveTimedRunLeadSec,
} from './pitchOffsideEngine';
import {
  buildRelationalCache,
  computeAttackingRelationalPlan,
  computeDefensiveRelationalPlan,
  dangerBlockPoint,
  goalSideMarkPoint,
  ISO_CLEARED_TAKE_ON_BONUS,
  isComplementaryRelationalRole,
  resolveRelationalBlend,
  shouldRefreshRelationalCache,
} from './pitchRelationalSpatialAi';
import {
  applyTeamBlockEnvelope,
  isCounterPressHunter,
  resolveAgentFootballIq,
  buildBaseFormationCoords,
  computeDynamicFormationTarget,
  resolveTeamBlockEnvelope,
  resolveTransitionWindowSec,
  sampleExpectedThreat,
  resolveCirculationTempo,
} from './pitchTacticalParams';
import {
  countBypassedDefenders,
  epvToSoftmaxScore,
  evaluateCarryEpv,
  evaluateHoldEpv,
  evaluatePassEpv,
  evaluateShotEpv,
  evaluateTakeOnEpv,
  resolveAgentDecisionSockets,
  resolveCarrierPressure01,
  resolveDecisionTemperature,
  resolveVisionReach,
} from './pitchEpvDecision';
import {
  INTERCEPT_MAX_PROGRESS,
  BALL_GRAVITY,
  INTERCEPT_MAX_Z,
  INTERCEPT_MIN_PROGRESS,
  CONTACT_LUNGE_WINDOW_SEC,
  GK_DIVE_CONTACT_RADIUS,
  GK_DIVE_GLOVE_M,
  GK_SCRIPT_DIVE_MS,
  INTERCEPT_FOOT_RADIUS,
  PASS_RECEPTION_RADIUS,
  planPassFlight,
  samplePassFlightAt,
  GOAL_POST_RADIUS,
  GOAL_POST_Y_MAX,
  GOAL_POST_Y_MIN,
  resolveKeeperDiveProfile,
  resolveLiveKeeperDiveProfile,
  applyAgentSteering,
  applyBlockLunge,
  applyContactLunge,
  applyKeeperDive,
  atkX,
  clamp,
  getAttackDepth,
  launchBallFlight,
  resolvePassExecutionError,
  resolvePassErrorDraw,
  PASS_ERROR_MAX,
  resolveShotOnTargetChance,
  resolveCurlReadDelaySec,
  launchBallisticShot,
  lerp,
  nextSimRng,
  pointToSegmentDistance,
  predictFlightPoint,
  predictLooseBallMeetPoint,
  isLooseBall,
  resolveShotFlightDuration,
  selectAndTrySkillMove,
  selectShotStyle,
  setAgentPose,
  isDribbleTouchPoseFree,
  isEliteTechnician,
  CLEAR_DANGER_MAX_ARC_Z,
  CLEAR_DANGER_MIN_ARC_Z,
  CLEAR_DANGER_OWN_DEPTH,
  resolveLoftedKickSpeed,
  CLEAR_DANGER_PRESS_DIST,
  CLEAR_DANGER_SAFE_LANE,
  CLUTCH_GAMBLE_URGENCY,
  computeGoalSightAngleDeg,
  isFinesseCurlerSpot,
  isZeroAngleShotSpot,
  MIN_GOAL_SIGHT_ANGLE_DEG,
  PROTECT_LEAD_URGENCY,
  SHOT_STYLE_CATALOG,
  VOLLEY_STRIKE_MIN_Z,
  isKickoffHoldActive,
  isLiveOpenPlay,
  AGENT_IN_PLAY_MAX_X,
  AGENT_IN_PLAY_MAX_Y,
  AGENT_IN_PLAY_MIN_X,
  AGENT_IN_PLAY_MIN_Y,
  predictShotZ,
  GK_DIVE_REACH_M,
  LIVE_GK_TUNING,
  resolveKeeperReachAlongX,
  resolveKeeperDiveSide,
  resolveShotEtaAtKeeper,
  stepKeeperShotSavePose,
  stepRoundedKeeperBody,
  resolvePassFlightTiming,
} from './pitchSkillBallPhysics';
import { resolveLiveFinalBallFocalPref, resolveRunnerReachSec } from './pitchDirectorReach';
import { meterDist, meterSpeed, PENALTY_BOX_DEPTH, PITCH_LENGTH_M, PITCH_WIDTH_M, rollStopDistance } from './pitchBallRoll';
import { noteMoveShot } from './pitchMoveLedger';
import { beginLiveMoment, estimateLiveShotXg, LIVE_MOMENT_MIN_XG, noteLiveMomentStrike } from './pitchLiveResolve';
import { isKeeperBeaten } from './pitchOneOnOne';
import { applyBreakChaseToDefender, resolveBreakChaseFrame } from './pitchBreakChase';
import type { BreakChaseFrame } from './pitchBreakChase';
import {
  INDIVIDUAL_LICENSE_CHOICE_FLOOR,
  resolveCarrierTakeOnTendency,
  resolveIndividualLicense,
  resolveLoneMarkerPull,
} from './pitchIndividualLicense';
import { LIVE_CONFIDENCE_PASS_LEAN, LIVE_CONFIDENCE_SHOOT_LEAN } from './pitchLiveConfidence';
import { resolveAttrPac } from './attributeEngine';
import {
  ensureCoreAxisLedger,
  findCoreAxisAgent,
  findOpponentAce,
  resolveBreakwaterShadowBlend,
  resolveCoreAxisStrength,
  resolveLineMarshalLift,
  shouldBreakwaterStepIn,
} from './pitchCoreAxis';

/** Shooting range invariants (normalized 0 = own goal line, 1 = opp goal line; pitch ~105m) */
/** v12.47 safety first: risk aversion (EPV per unit of fail chance) of a raw reader pressed in his own half. */
/** v12.56 the team-mate who goes to a man taken down stands this far off him (pitch y). */
const FOUL_HELPER_STAND_OFF_Y = 0.016;

export const SAFETY_FIRST_EPV_PENALTY = 0.03;
export const SAFETY_FIRST_MAX_DEPTH = 0.45;
/** Escape read skill at and above which a passer needs no such caution. */
export const SAFETY_FIRST_SKILL = 0.5;

/** v12.52 a receiver this far ahead of the pass waits on its line (arrive slowdown) instead of running through it. */
export const RECEIVER_EARLY_SETTLE_SEC = 0.15;
/** v12.76 softness (pitch units) of the receiver's read of a man closing on the ball's line. */
export const RECEIVER_CONTEST_SOFT = 0.012;
/** v12.52 the long-kick marker follows the target man once he is this far off the landing spot (m). */
export const LONG_KICK_MARK_FOLLOW_M = 1.5;
export const MIN_OPEN_PLAY_SHOT_DEPTH = 0.72;
export const MIN_LONG_RANGE_SHOT_DEPTH = 0.68;
export const MIN_DIRECT_FK_SHOT_DEPTH = 0.66;
export const MIN_BOX_FINISH_SHOT_DEPTH = 0.78;

/** v12.41.0: how far a ball-winning anchor leans onto the free 10 / focal point he shadows */
export const ANCHOR_SHADOW_BLEND = 0.55;

/**
 * v12.41.0: the opposing playmaker sitting in Zone 14 in front of our box (their free-roam 10 or
 * focal point first, then a CAM), or null. Depth is measured from our own goal line.
 */
export function findZone14Playmaker(
  oppAgents: readonly PlayerAgentState[],
  isHome: boolean,
): PlayerAgentState | null {
  let best: PlayerAgentState | null = null;
  let bestRank = -1;
  for (let j = 1; j < oppAgents.length; j += 1) {
    const o = oppAgents[j];
    const ownDepth = isHome ? o.x : 1 - o.x;
    if (ownDepth < 0.16 || ownDepth > 0.46 || Math.abs(o.y - 0.5) > 0.2) continue;
    const rank =
      o.profile.assignedRole === 'free_roam_10' || o.profile.isFocalPoint
        ? 2
        : o.profile.subPosition === 'CAM'
          ? 1
          : 0;
    if (rank > bestRank) {
      best = rank > 0 ? o : null;
      bestRank = rank;
    }
  }
  return best;
}

/** Zone-based backpass caps (prevent absurd box -> own-half 50m backpasses) */
export const BOX_ZONE_MIN_DEPTH = 0.78;
/** v12.78 the edge of the penalty box (16.5m from goal) as an attacking depth. */
export const PENALTY_BOX_EDGE_DEPTH = 1 - 16.5 / 105;
export const FINAL_THIRD_MIN_DEPTH = 0.66;
export const MAX_BOX_BACKPASS_DIST = 0.18;
/** v12.84 a ground ball to feet is led by this share of its own travel time (a running man meets it in stride). */
export const PASS_FEET_LEAD_FLIGHT_SHARE = 0.8;
/** v12.84 how far inside a line (normalized) a led ball to feet may be aimed, unless he is already there. */
export const PASS_FEET_LEAD_LINE_MARGIN = 0.08;
export const MAX_FINAL_THIRD_BACKPASS_DIST = 0.22;

// ============================================================================
// Dave Mark Utility AI Toolkit (Normalized [0, 1] Curves + Compensation + Softmax)
// ============================================================================

export const Curves = {
  linear(x: number, lo: number, hi: number): number {
    if (Math.abs(hi - lo) < 1e-6) return x >= hi ? 1 : 0;
    return clamp((x - lo) / (hi - lo), 0, 1);
  },
  quadratic(x: number, lo: number, hi: number, exp = 2): number {
    return Math.pow(Curves.linear(x, lo, hi), exp);
  },
  sigmoid(x: number, mid: number, steep = 6): number {
    return clamp(1 / (1 + Math.exp(-(x - mid) * steep)), 0, 1);
  },
  smoothstep(x: number, lo: number, hi: number): number {
    const t = Curves.linear(x, lo, hi);
    return t * t * (3 - 2 * t);
  },
  inverseLerp01(x: number, lo: number, hi: number): number {
    return 1 - Curves.linear(x, lo, hi);
  },
} as const;

export function compensateUtilityProduct(product: number, factorCount: number): number {
  if (product <= 0) return 0;
  const modFactor = 1 - 1 / Math.max(1, factorCount);
  const makeupValue = (1 - product) * modFactor;
  return clamp(product + makeupValue * product, 0, 1);
}

export function selectSoftmax<T extends { id: string; rawScore: number }>(
  candidates: readonly T[],
  prevActionId: string,
  rngVal: number,
  temperature = 0.16,
  hysteresisBonus = 0.05,
): T | null {
  const valid: { item: T; score: number }[] = [];
  let maxScore = -Infinity;

  for (let i = 0; i < candidates.length; i += 1) {
    const item = candidates[i];
    if (item.rawScore <= 0) continue; // exact zero vetoes; hysteresis NEVER revives a vetoed option
    const boosted =
      item.id === prevActionId ? item.rawScore + hysteresisBonus : item.rawScore;
    valid.push({ item, score: boosted });
    if (boosted > maxScore) maxScore = boosted;
  }

  if (valid.length === 0) return null;
  const temp = Math.max(0.04, temperature);

  const weights: number[] = [];
  let sumWeights = 0;
  for (let i = 0; i < valid.length; i += 1) {
    // Subtract maxScore to prevent floating-point exp overflow
    const w = Math.exp((valid[i].score - maxScore) / temp);
    weights.push(w);
    sumWeights += w;
  }

  if (sumWeights <= 0) return valid[0].item;
  let roll = clamp(rngVal, 0, 0.999999) * sumWeights;
  for (let i = 0; i < valid.length; i += 1) {
    roll -= weights[i];
    if (roll <= 0) return valid[i].item;
  }
  return valid[valid.length - 1].item;
}

// ============================================================================
// Data-Driven Registry #3: 7 Tiki-Taka & Build-Up Pass Patterns
// ============================================================================

export interface PassPatternSpec {
  id: PitchPassPatternId;
  labelKo: string;
  preferredTactics: readonly import('../types/league').TacticId[];
  minCarrierPas: number;
  arcColor?: string;
}

export const PASS_PATTERN_CATALOG: Record<PitchPassPatternId, PassPatternSpec> = {
  one_two_wall: {
    id: 'one_two_wall',
    labelKo: '원투 월패스',
    preferredTactics: ['possession', 'gegenpressing', 'balanced'],
    minCarrierPas: 72,
    arcColor: '#34d399',
  },
  third_man_run: {
    id: 'third_man_run',
    labelKo: '삼자 연계',
    preferredTactics: ['possession', 'balanced'],
    minCarrierPas: 68,
    arcColor: '#34d399',
  },
  la_pausa: {
    id: 'la_pausa',
    labelKo: '라 파우사',
    preferredTactics: ['possession', 'balanced'],
    minCarrierPas: 85,
  },
  rondo_triangle: {
    id: 'rondo_triangle',
    labelKo: '론도 삼각패스',
    preferredTactics: ['possession', 'balanced'],
    minCarrierPas: 70,
  },
  diagonal_switch: {
    id: 'diagonal_switch',
    labelKo: '측면 전환',
    preferredTactics: ['wingplay', 'possession'],
    minCarrierPas: 72,
    arcColor: '#38bdf8',
  },
  through_ball_lead: {
    id: 'through_ball_lead',
    labelKo: '스루 패스',
    preferredTactics: ['counter', 'gegenpressing', 'balanced'],
    minCarrierPas: 70,
    arcColor: '#34d399',
  },
  cutback_and_early_cross: {
    id: 'cutback_and_early_cross',
    labelKo: '컷백 · 얼리 크로스',
    preferredTactics: ['wingplay', 'gegenpressing', 'counter'],
    minCarrierPas: 62,
  },
};

export interface LiveShotRecordInput {
  onTarget: boolean;
  isSave: boolean;
  isGoal: boolean;
  xgDelta: number;
}

export type RecordLiveShotFn = (
  state: PitchSimState,
  isHome: boolean,
  opts: LiveShotRecordInput,
) => void;

// ============================================================================
// Pitch Control & Lane Evaluation
// ============================================================================

export function evaluatePassLaneSafety(
  from: SimVec2,
  to: SimVec2,
  defenders: PlayerAgentState[],
  defDoctrine: TeamTacticalDoctrine,
  isAerial = false,
): number {
  const passDist = Math.hypot(to.x - from.x, to.y - from.y);
  if (passDist < 0.025) return 0.95;

  let minSafety = 1.0;
  for (let i = 1; i < defenders.length; i += 1) {
    const d = defenders[i];
    const { dist, proj } = pointToSegmentDistance(
      d.x,
      d.y,
      from.x,
      from.y,
      to.x,
      to.y,
    );
    if (proj < 0.08 || proj > 0.96) continue;
    if (isAerial && proj > 0.22 && proj < 0.78) continue;

    const defFactor = clamp((d.profile.attrs.def - 60) / 38, 0, 1);
    const interceptRadius =
      (0.042 + defFactor * 0.022 + defDoctrine.lineDiscipline * 0.014) *
      (0.82 + 0.32 * proj);
    const safety = clamp((dist - interceptRadius * 0.45) / (interceptRadius * 1.15), 0, 1);
    if (safety < minSafety) minSafety = safety;
  }
  return minSafety;
}

export function evaluateSpotClearance(
  spot: SimVec2,
  defenders: PlayerAgentState[],
): number {
  let minDist = 1.0;
  for (let i = 1; i < defenders.length; i += 1) {
    const d = Math.hypot(defenders[i].x - spot.x, defenders[i].y - spot.y);
    if (d < minDist) minDist = d;
  }
  return clamp((minDist - 0.03) / 0.14, 0, 1);
}

/**
 * Computes opposing outfield last defensive line X (closest outfield defender to own goal).
 */
export function getDefensiveBacklineX(
  defenders: PlayerAgentState[],
  defIsHome: boolean,
): number {
  let backX = defIsHome ? 0.32 : 0.68;
  for (let i = 1; i < defenders.length; i += 1) {
    const x = defenders[i].x;
    if (defIsHome) {
      if (x < backX) backX = x;
    } else if (x > backX) {
      backX = x;
    }
  }
  return backX;
}

/**
 * Computes aligned CB line X for offside_trap_step synchronization across non-pressing CBs.
 */
function getTeamCbLineX(agents: PlayerAgentState[], isHome: boolean): number {
  let sumX = 0;
  let count = 0;
  for (let i = 1; i < agents.length; i += 1) {
    if (agents[i].profile.subPosition === 'CB' && agents[i].roleAction !== 'press') {
      sumX += agents[i].x;
      count += 1;
    }
  }
  if (count > 0) return sumX / count;
  return isHome ? 0.25 : 0.75;
}

/**
 * v12.53.0: football IQ (판단) sets how quickly a receiver makes up his mind — IQ 95 settles about
 * 0.14 s sooner than IQ 55 (centred on IQ 75, so the average tempo is unchanged). Vision (how far /
 * which passes he can see) stays on PAS; this is only the speed of the decision.
 */
export const IQ_DECISION_QUICK_SEC = 0.14;

export function resolveIqDecisionQuick(iq: number): number {
  return (clamp((iq - 55) / 40, 0, 1) - 0.5) * IQ_DECISION_QUICK_SEC;
}

export function computeCarrierDecisionDelay(
  state: PitchSimState,
  newTeam: boolean,
  prevTeam: boolean,
  receiver: PlayerAgentState | undefined,
  passerSlot: number = state.ball.lastTouchIdx,
): void {
  const doc = newTeam ? state.homeDoctrine : state.awayDoctrine;
  // A new spell on the ball starts from a clean slate (no leftover sprint from an earlier carry)
  if (receiver) receiver.lastActionId = '';
  if (receiver && receiver.slotIndex !== 0) {
    const recDir = newTeam ? 1 : -1;
    receiver.targetX = clamp(receiver.x + recDir * 0.036, 0.06, 0.94);
    receiver.targetY = clamp(lerp(receiver.y, 0.5, 0.16), 0.10, 0.90);
  }
  const driQuick = receiver ? clamp((receiver.profile.attrs.dri - 65) / 35, 0, 1) * 0.14 : 0;
  const synQuick =
    receiver && newTeam === prevTeam
      ? receiver.profile.synergyWithSlot[passerSlot] * 0.035
      : 0;
  const iqQuick = receiver ? resolveIqDecisionQuick(resolveAgentFootballIq(receiver.profile)) : 0;
  const urgencyQuick = doc.attackUrgency * 0.18;
  const minHold = doc.attackUrgency >= 0.25 ? 0.24 : 0.34;
  const holdMult = receiver?.profile.carrierHoldMult ?? 1.0;
  const rawDelay =
    ((0.76 - driQuick - synQuick - iqQuick - urgencyQuick + (nextSimRng(state) - 0.5) * 0.22) /
      resolveCirculationTempo(doc)) *
    holdMult;
  state.carrierHoldTimer = 0;
  state.carrierDecisionDelay = clamp(
    rawDelay,
    minHold,
    holdMult > 1.05 ? 1.55 : 1.08,
  );
  // v12.37 clutch: a ball dropping to a chasing side around the box is hit with one or two touches
  if (
    receiver &&
    receiver.slotIndex !== 0 &&
    doc.attackUrgency >= CLUTCH_GAMBLE_URGENCY &&
    getAttackDepth(newTeam, receiver.x) >= CLUTCH_SECOND_BALL_MIN_DEPTH
  ) {
    state.carrierDecisionDelay = clamp(state.carrierDecisionDelay * 0.5, 0.14, 0.36);
  }
}

// ============================================================================
// v12.37 clear_danger, zero-angle shot veto and late-game clutch gambles
// ============================================================================

/** Chasing the game: bold shots are on from this far out for a real striker of the ball. */
export const CLUTCH_LONG_SHOT_MIN_DEPTH = 0.62;
/** v12.79 "shoot on sight" (finishing +1): a striker of the ball tries from about 32m out (0.69 is 33m). */
export const STYLE_FINISHING_ORDER_MIN_DEPTH = 0.64;
export const CLUTCH_LONG_SHOT_MIN_SHO = 76;
/** Second balls / rebounds around the box and the arc are struck first time from here on. */
export const CLUTCH_SECOND_BALL_MIN_DEPTH = 0.72;
/** An ace takes the game on himself: dribbling this good, the focal point, or an iso winger. */
export const CLUTCH_ACE_MIN_DRI = 78;

/** 0 below the gamble threshold, then 0.35..1 with the urgency (0.45 -> 0.35, 1.0 -> 1). */
export function resolveClutchGamble(attackUrgency: number): number {
  if (attackUrgency < CLUTCH_GAMBLE_URGENCY) return 0;
  return clamp(0.35 + ((attackUrgency - CLUTCH_GAMBLE_URGENCY) / (1 - CLUTCH_GAMBLE_URGENCY)) * 0.65, 0.35, 1);
}

type ClutchProfile = Pick<
  PlayerAgentState['profile'],
  'attrs' | 'subPosition' | 'assignedRole' | 'playstyles' | 'isFocalPoint' | 'focalMode'
>;

/** Attacking midfielders, midfielders, wingers and strikers (never a centre-back or a holder). */
export function isClutchShooter(p: ClutchProfile): boolean {
  if (p.attrs.sho < CLUTCH_LONG_SHOT_MIN_SHO) return false;
  if (p.subPosition === 'GK' || p.subPosition === 'CB') return false;
  if (p.subPosition === 'LB' || p.subPosition === 'RB' || p.subPosition === 'LWB' || p.subPosition === 'RWB') {
    return false;
  }
  return p.assignedRole !== 'ball_winner_anchor' && p.assignedRole !== 'covering_stopper';
}

/** The player who takes his man on when the game has to be chased. */
export function isClutchAce(p: ClutchProfile): boolean {
  if (p.subPosition === 'GK' || p.subPosition === 'CB') return false;
  const wideOrTen =
    p.subPosition === 'LW' ||
    p.subPosition === 'RW' ||
    p.subPosition === 'LM' ||
    p.subPosition === 'RM' ||
    p.subPosition === 'CAM' ||
    p.assignedRole === 'inside_forward' ||
    p.assignedRole === 'touchline_winger' ||
    p.assignedRole === 'free_roam_10' ||
    p.playstyles.includes('attacking_wingback');
  return (
    (p.attrs.dri >= CLUTCH_ACE_MIN_DRI && wideOrTen) ||
    (p.isFocalPoint && (p.focalMode === 'iso_crack' || p.attrs.dri >= CLUTCH_ACE_MIN_DRI))
  );
}

/**
 * v12.37 shoot score of the unified carrier arbiter (0 = vetoed). A zero-angle spot (byline beside
 * the goal, under 11 degrees of goal) is a hard veto; chasing the game unlocks bold shots from 0.62
 * for a real striker of the ball and first-time strikes of second balls around the box.
 */
export function evaluateCarrierShootScore(
  state: PitchSimState,
  carrier: PlayerAgentState,
  isHome: boolean,
): { shootScore: number; zeroAngle: boolean; thetaDeg: number; boldRange: boolean; secondBall: boolean } {
  const defenders = isHome ? state.awayAgents : state.homeAgents;
  const atkDoctrine = isHome ? state.homeDoctrine : state.awayDoctrine;
  const prof = carrier.profile;
  const carrierDepth = Math.max(getAttackDepth(isHome, carrier.x), getAttackDepth(isHome, state.ball.x));
  const sight = computeGoalSightAngleDeg(carrier.x, carrier.y, isHome);
  const zeroAngle =
    isZeroAngleShotSpot(carrier.x, carrier.y, isHome) ||
    isZeroAngleShotSpot(state.ball.x, state.ball.y, isHome);
  const uInBox = carrierDepth >= BOX_ZONE_MIN_DEPTH;
  const deepBoxAction = uInBox && carrierDepth >= 0.875;
  const gamble = resolveClutchGamble(atkDoctrine.attackUrgency);
  const boldRange =
    gamble > 0 &&
    isClutchShooter(prof) &&
    carrierDepth >= CLUTCH_LONG_SHOT_MIN_DEPTH &&
    carrierDepth < MIN_LONG_RANGE_SHOT_DEPTH &&
    sight.thetaDeg >= MIN_GOAL_SIGHT_ANGLE_DEG;
  const secondBall =
    gamble > 0 &&
    carrierDepth >= CLUTCH_SECOND_BALL_MIN_DEPTH &&
    state.ball.ownedTime <= 0.7 &&
    carrier.lastActionId === '';
  // v12.79 "shoot on sight" (finishing +1): a real striker of the ball has the bold range at any score
  const orderRange =
    (atkDoctrine.styleShift?.finishing ?? 0) > 0 &&
    !boldRange &&
    isClutchShooter(prof) &&
    carrierDepth >= STYLE_FINISHING_ORDER_MIN_DEPTH &&
    carrierDepth < MIN_LONG_RANGE_SHOT_DEPTH &&
    sight.thetaDeg >= MIN_GOAL_SIGHT_ANGLE_DEG;
  const result = { shootScore: 0, zeroAngle, thetaDeg: sight.thetaDeg, boldRange: boldRange || orderRange, secondBall };
  if (zeroAngle || deepBoxAction) return result;
  if (carrierDepth < MIN_LONG_RANGE_SHOT_DEPTH && !boldRange && !orderRange) return result;
  if (state.carrierHoldTimer < (secondBall ? 0.04 : 0.2)) return result;
  const shotSight = evaluateShotSight(carrier, atkX(isHome, 0.985), defenders);
  if (shotSight <= 0.3) return result;

  const uStall = clamp(state.stallPassCount * 0.12 + state.possessionStallTime * 0.05, 0, 0.5);
  const shoScore = Curves.linear(prof.attrs.sho, 55, 94);
  const depthScore = Curves.smoothstep(
    carrierDepth,
    (boldRange ? CLUTCH_LONG_SHOT_MIN_DEPTH : orderRange ? STYLE_FINISHING_ORDER_MIN_DEPTH : MIN_LONG_RANGE_SHOT_DEPTH) - 0.04,
    0.88,
  );
  const angleScore = clamp(1.15 - Math.abs(carrier.y - 0.5) * 2.4, 0.3, 1);
  const base = compensateUtilityProduct(
    shoScore * depthScore * angleScore * clamp(0.4 + shotSight * 0.6, 0.25, 1),
    4,
  );
  const m = state.liveMetrics;
  // v12.55 a live-resolved match has no shot budget: a chance is a chance
  const shotsLeft = state.liveResolve
    ? 1
    : isHome
      ? Math.max(state.homeShotsTarget, state.homeGoalsLive) - m.homeShots
      : Math.max(state.awayShotsTarget, state.awayGoalsLive) - m.awayShots;
  // Clutch gambles: (1) a striker of the ball lets fly from range, (2) second balls are hit first time
  const clutchBonus =
    gamble > 0
      ? (isClutchShooter(prof) && !uInBox ? gamble * (0.14 + shoScore * 0.22) : 0) +
        (secondBall ? gamble * 0.3 : 0)
      : 0;
  result.shootScore =
    (base * resolveCarrierShootTendency(prof) * (uInBox ? 1.6 : 1.05) +
      0.12 +
      atkDoctrine.attackUrgency * 0.1 +
      uStall * 0.2 +
      clutchBonus) *
    (shotsLeft > 0 ? 1 : gamble > 0 ? 0.6 : 0.35) *
    (atkDoctrine.buildUpPatience > 0.7 && !uInBox ? 0.8 : 1) *
    // v12.78 the finishing order (early shots from range / one more pass)
    resolveStyleFinishingShotLean(atkDoctrine.styleShift, carrierDepth < PENALTY_BOX_EDGE_DEPTH);
  return result;
}

/** v12.59 the box run's rhythm on a wide ball (ticks at 60 Hz): the check, then the dart. */
export const DOUBLE_MOVE_CYCLE_TICKS = 150;
export const DOUBLE_MOVE_CHECK_TICKS = 48;
/** How far (m) the check goes toward the ball, and how far behind his man's back the dart ends. */
const DOUBLE_MOVE_CHECK_M = 1.6;
const BLIND_SIDE_M = 1.9;
/** A man within this (m) of the runner's spot is the one he plays off. */
const DOUBLE_MOVE_MARKER_M = 7;

/**
 * v12.59 the double movement / blind-side run on a wide ball. A box runner with a man on him steps
 * toward the ball first (to bring the man with him), then darts in behind his back - to the side of him
 * away from the ball, a stride nearer goal - where the defender, watching the cross, cannot see him.
 * How far he goes is continuous in his reading of the game (IQ) and his instinct for the box (poacher /
 * target man / centre-forward). The rhythm is the tick clock (no sim RNG draw), staggered by slot.
 */
export function resolveBoxDoubleMovementTarget(p: {
  agent: PlayerAgentState;
  slot: number;
  baseX: number;
  baseY: number;
  ballX: number;
  ballY: number;
  oppAgents: readonly PlayerAgentState[];
  isHome: boolean;
  tickIdx: number;
}): { x: number; y: number; phase: 'none' | 'check' | 'dart' } {
  let marker: PlayerAgentState | null = null;
  let best = DOUBLE_MOVE_MARKER_M;
  for (let k = 1; k < p.oppAgents.length; k += 1) {
    const o = p.oppAgents[k];
    if (o.sentOff) continue;
    const dM = Math.hypot((o.x - p.baseX) * PITCH_LENGTH_M, (o.y - p.baseY) * PITCH_WIDTH_M);
    if (dM < best) {
      best = dM;
      marker = o;
    }
  }
  if (!marker) return { x: p.baseX, y: p.baseY, phase: 'none' };
  const prof = p.agent.profile;
  const iq01 = clamp((resolveAgentFootballIq(prof) - 62) / 30, 0, 1);
  const instinct =
    prof.playstyles.includes('poacher') || prof.assignedRole === 'target_man' || prof.subPosition === 'ST' ? 1 : 0.8;
  const smart = (0.3 + 0.7 * iq01) * instinct;
  const dir = p.isHome ? 1 : -1;
  // the line from the ball through his man (metres): his blind side is beyond him on it
  const bxM = (marker.x - p.ballX) * PITCH_LENGTH_M;
  const byM = (marker.y - p.ballY) * PITCH_WIDTH_M;
  const bM = Math.max(1e-6, Math.hypot(bxM, byM));
  const ux = bxM / bM;
  const uy = byM / bM;
  const cycle = (p.tickIdx + p.slot * 53) % DOUBLE_MOVE_CYCLE_TICKS;
  const inBox = (x: number, y: number) => ({
    x: clamp(x, p.isHome ? 0.84 : 0.03, p.isHome ? 0.97 : 0.16),
    y: clamp(y, 0.3, 0.7),
  });
  if (cycle < DOUBLE_MOVE_CHECK_TICKS) {
    // the check: a step toward the ball, off his spot
    const c = inBox(
      p.baseX + ((-ux * DOUBLE_MOVE_CHECK_M) / PITCH_LENGTH_M) * smart,
      p.baseY + ((-uy * DOUBLE_MOVE_CHECK_M) / PITCH_WIDTH_M) * smart,
    );
    return { ...c, phase: 'check' };
  }
  // the dart: in behind his man's back, a stride nearer goal
  const blindX = marker.x + (ux * BLIND_SIDE_M + dir * 0.7) / PITCH_LENGTH_M;
  const blindY = marker.y + (uy * BLIND_SIDE_M) / PITCH_WIDTH_M;
  const d = inBox(lerp(p.baseX, blindX, smart), lerp(p.baseY, blindY, smart));
  return { ...d, phase: 'dart' };
}

/**
 * v12.59 the cut-in curler's carry: off the flank (lateral > 0.16) inward, finishing at a curler spot in
 * the attacking third - a continuous pull by how much he likes to come inside and how well he strikes it.
 */
export function resolveCutInCurlCarryBonus(
  prof: Pick<PlayerAgentState['profile'], 'cutInsideBias' | 'attrs'>,
  isHome: boolean,
  carrier: Pick<PlayerAgentState, 'x' | 'y'>,
  spot: { x: number; y: number },
): number {
  const fromLat = Math.abs(carrier.y - 0.5);
  const toLat = Math.abs(spot.y - 0.5);
  if (toLat >= fromLat || fromLat < 0.16) return 0;
  const depth = getAttackDepth(isHome, spot.x);
  if (depth < 0.66 || depth > 0.84 || !isFinesseCurlerSpot(spot.x, spot.y, isHome)) return 0;
  const cutIn = clamp((prof.cutInsideBias - 0.3) / 0.6, 0, 1);
  const strike = clamp((prof.attrs.sho - 70) / 20, 0, 1);
  const inward = clamp((fromLat - toLat) / 0.12, 0, 1);
  return 0.14 * cutIn * (0.4 + 0.6 * strike) * inward;
}

/** v12.37 shot style for a bold strike from range when chasing: power drive, curler or knuckleball. */
function selectClutchRangeShotStyle(state: PitchSimState, carrier: PlayerAgentState): PitchShotStyleId {
  const a = carrier.profile.attrs;
  if (a.sho >= SHOT_STYLE_CATALOG.knuckleball.minSho && nextSimRng(state) < 0.34) return 'knuckleball';
  if (
    Math.abs(carrier.y - 0.5) > 0.1 &&
    isFinesseCurlerSpot(carrier.x, carrier.y, carrier.isHome) &&
    nextSimRng(state) < 0.42
  ) {
    return 'finesse_curler';
  }
  return 'power_drive';
}

/**
 * v12.37 clear_danger. A player on the ball deep in his own half (ownDepth <= 0.24) with an opponent
 * on him (< 0.095) does not shield it or try a trick: he plays the open safe pass if there is one
 * (lane >= 0.68), otherwise he hoofs it up the pitch / toward the touchline (arc 0.28-0.42). A side
 * protecting a late lead clears earlier (ownDepth <= 0.30, opponent < 0.12).
 */
/**
 * v12.53 the team-mate a clearance is played to: the furthest up the pitch within the kicker's range
 * (not so close it should have been a pass, and well up the pitch from him); null when nobody is.
 */
function resolveClearanceTarget(
  kicker: PlayerAgentState,
  teammates: PlayerAgentState[],
  isHome: boolean,
): PlayerAgentState | null {
  const maxM = kicker.slotIndex === 0 ? KEEPER_CLEAR_TO_MATE_MAX_M : CLEAR_TO_MATE_MAX_M;
  let best: PlayerAgentState | null = null;
  let bestDepth = -1;
  for (const t of teammates) {
    if (t.slotIndex === 0 || t.slotIndex === kicker.slotIndex || t.sentOff) continue;
    const gapM = meterDist(t.x - kicker.x, t.y - kicker.y);
    if (gapM < CLEAR_TO_MATE_MIN_M || gapM > maxM) continue;
    const depth = getAttackDepth(isHome, t.x);
    if ((depth - getAttackDepth(isHome, kicker.x)) * PITCH_LENGTH_M < CLEAR_TO_MATE_MIN_GAIN_M) continue;
    if (depth > bestDepth) {
      bestDepth = depth;
      best = t;
    }
  }
  return best;
}

export function tryClearDanger(state: PitchSimState): boolean {
  const isHome = state.possessionIsHome;
  const carrierIdx = state.ball.ownerIdx;
  if (carrierIdx === null || state.ball.ownerTeamIsHome !== isHome) return false;
  const teammates = isHome ? state.homeAgents : state.awayAgents;
  const defenders = isHome ? state.awayAgents : state.homeAgents;
  const atkDoctrine = isHome ? state.homeDoctrine : state.awayDoctrine;
  const defDoctrine = isHome ? state.awayDoctrine : state.homeDoctrine;
  const carrier = teammates[carrierIdx];
  if (!carrier) return false;
  const protecting = atkDoctrine.protectUrgency >= PROTECT_LEAD_URGENCY;
  const ownDepth = getAttackDepth(isHome, carrier.x);
  if (ownDepth > (protecting ? 0.3 : CLEAR_DANGER_OWN_DEPTH)) return false;
  let nearestDefDist = 9;
  for (let i = 1; i < defenders.length; i += 1) {
    const d = Math.hypot(defenders[i].x - carrier.x, defenders[i].y - carrier.y);
    if (d < nearestDefDist) nearestDefDist = d;
  }
  if (nearestDefDist >= (protecting ? 0.12 : CLEAR_DANGER_PRESS_DIST)) return false;

  const dir = isHome ? 1 : -1;
  // 1) An open, safe pass (never square across the own box, never back into the pressure)
  let safe: PlayerAgentState | null = null;
  let safeScore = -9;
  for (let i = 0; i < teammates.length; i += 1) {
    if (i === carrierIdx) continue;
    const mate = teammates[i];
    if (mate.sentOff) continue;
    const dist = Math.hypot(mate.x - carrier.x, mate.y - carrier.y);
    if (dist < 0.06 || dist > 0.42) continue;
    const forward = (mate.x - carrier.x) * dir;
    if (i === 0 ? carrierIdx === 0 || nearestDefDist < 0.05 : forward < -0.03) continue;
    let matePress = 9;
    for (let d = 1; d < defenders.length; d += 1) {
      const md = Math.hypot(defenders[d].x - mate.x, defenders[d].y - mate.y);
      if (md < matePress) matePress = md;
    }
    if (matePress < 0.09) continue;
    const lane = evaluatePassLaneSafety(
      { x: carrier.x, y: carrier.y },
      { x: mate.x, y: mate.y },
      defenders,
      defDoctrine,
      false,
    );
    if (lane < CLEAR_DANGER_SAFE_LANE) continue;
    const score = lane + forward * 1.2 + Math.min(matePress, 0.2);
    if (score > safeScore) {
      safeScore = score;
      safe = mate;
    }
  }
  state.carrierHoldTimer = 0;
  state.carrierDecisionDelay = 0.36;
  state.boxStallTimer = 0;
  state.laPausaActive = false;
  state.stats.passesAttempted += 1;
  if (isHome) state.stats.passesBySlotHome[carrierIdx] += 1;
  else state.stats.passesBySlotAway[carrierIdx] += 1;
  state.lastPasserIsHome = isHome;
  state.lastPasserIdx = carrierIdx;
  state.tacticalLabelTeamIsHome = isHome;
  if (safe) {
    carrier.lastActionId = 'clear_danger_safe_pass';
    state.tacticalLabel = '후방 빌드업';
    launchBallFlight({
      state,
      flightType: 'ground_pass',
      fromX: carrier.x,
      fromY: carrier.y,
      toX: clamp(safe.x + safe.vx * 0.12, 0.04, 0.96),
      toY: clamp(safe.y + safe.vy * 0.12, 0.05, 0.95),
      targetTeamIsHome: isHome,
      targetIdx: safe.slotIndex,
      passerIsHome: isHome,
      passerIdx: carrierIdx,
      speedOverride: 0.42,
    });
    return true;
  }
  // 2) No safe pass: clear it long, up the pitch and toward the touchline on his own side
  // v12.53 ... to the furthest team-mate he can reach (dropped on his run, a hurried kick's error on
  // it); with nobody in range it goes into the channel on his side for whoever gets there
  const wideY = carrier.y < 0.5 ? 0.14 : 0.86;
  const outlet = resolveClearanceTarget(carrier, teammates, isHome);
  let toX: number;
  let toY: number;
  if (outlet) {
    const errMag =
      resolvePassExecutionError(carrier, 'long_switch', 1, outlet.slotIndex) * resolvePassErrorDraw(nextSimRng(state));
    const errAng = nextSimRng(state) * Math.PI * 2;
    toX = clamp(outlet.x + outlet.vx * CLEAR_TO_MATE_LEAD_SEC + Math.cos(errAng) * errMag, 0.06, 0.94);
    toY = clamp(outlet.y + outlet.vy * CLEAR_TO_MATE_LEAD_SEC + Math.sin(errAng) * errMag, 0.08, 0.92);
  } else {
    toX = clamp(carrier.x + dir * (0.34 + nextSimRng(state) * 0.08), 0.08, 0.92);
    toY = wideY;
  }
  carrier.lastActionId = 'clear_danger';
  state.stats.clearDangerClearances += 1;
  state.tacticalLabel = '후방 빌드업';
  // The hoof really climbs to 0.28-0.42: its pace is the one that gives that apex over this distance
  const clearArcZ = lerp(CLEAR_DANGER_MIN_ARC_Z, CLEAR_DANGER_MAX_ARC_Z, nextSimRng(state));
  launchBallFlight({
    state,
    flightType: 'long_switch',
    fromX: carrier.x,
    fromY: carrier.y,
    toX,
    toY,
    targetTeamIsHome: isHome,
    targetIdx: outlet ? outlet.slotIndex : null,
    passerIsHome: isHome,
    passerIdx: carrierIdx,
    speedOverride: resolveLoftedKickSpeed(Math.hypot(toX - carrier.x, toY - carrier.y), clearArcZ),
    maxArcZ: clearArcZ,
  });
  return true;
}

/**
 * v12.37 zero-angle spot: the shot is off, so the best of a cut-back, a cross or cutting inside with
 * the ball is played instead.
 */
function playZeroAngleAlternative(state: PitchSimState, carrier: PlayerAgentState, isHome: boolean): void {
  const dir = isHome ? 1 : -1;
  const teammates = isHome ? state.homeAgents : state.awayAgents;
  const defenders = isHome ? state.awayAgents : state.homeAgents;
  const defDoctrine = isHome ? state.awayDoctrine : state.homeDoctrine;
  state.stats.zeroAngleShotVetoes += 1;
  state.carrierHoldTimer = 0;
  state.boxStallTimer = 0;
  let best: PlayerAgentState | null = null;
  let bestScore = 0.3;
  let bestAerial = false;
  for (let i = 1; i < teammates.length; i += 1) {
    const m = teammates[i];
    if (m.slotIndex === carrier.slotIndex) continue;
    const depth = getAttackDepth(isHome, m.x);
    const dist = Math.hypot(m.x - carrier.x, m.y - carrier.y);
    if (depth < 0.72 || dist < 0.05 || dist > 0.4 || Math.abs(m.y - 0.5) > 0.24) continue;
    if (isZeroAngleShotSpot(m.x, m.y, isHome)) continue;
    const ground = evaluatePassLaneSafety({ x: carrier.x, y: carrier.y }, { x: m.x, y: m.y }, defenders, defDoctrine, false);
    const air = evaluatePassLaneSafety({ x: carrier.x, y: carrier.y }, { x: m.x, y: m.y }, defenders, defDoctrine, true);
    const aerial = air * 0.85 + (m.profile.attrs.aer - 70) * 0.006 > ground;
    const score = (aerial ? air * 0.85 + (m.profile.attrs.aer - 70) * 0.006 : ground) + (0.24 - Math.abs(m.y - 0.5)) * 0.6;
    if (score > bestScore) {
      bestScore = score;
      best = m;
      bestAerial = aerial;
    }
  }
  if (best) {
    state.carrierDecisionDelay = 0.28;
    state.stats.passesAttempted += 1;
    state.stats.passPatternCountsById.cutback_and_early_cross += 1;
    if (bestAerial) {
      state.stats.crossesAttempted += 1;
      if (isHome) state.stats.crossesBySlotHome[carrier.slotIndex] += 1;
      else state.stats.crossesBySlotAway[carrier.slotIndex] += 1;
    }
    carrier.lastActionId = bestAerial ? 'zero_angle_cross' : 'zero_angle_cutback';
    state.lastPasserIsHome = isHome;
    state.lastPasserIdx = carrier.slotIndex;
    launchBallFlight({
      state,
      flightType: bestAerial ? 'cross' : 'ground_pass',
      fromX: carrier.x,
      fromY: carrier.y,
      toX: clamp(best.x - dir * 0.01, 0.08, 0.92),
      toY: clamp(best.y, 0.26, 0.74),
      targetTeamIsHome: isHome,
      targetIdx: best.slotIndex,
      passerIsHome: isHome,
      passerIdx: carrier.slotIndex,
      speedOverride: bestAerial ? 0.42 : 0.5,
      passPattern: 'cutback_and_early_cross',
    });
    return;
  }
  // Nobody to find: cut inside with the ball until the goal opens up
  carrier.targetX = atkX(isHome, 0.87);
  carrier.targetY = clamp(0.5 + (carrier.y < 0.5 ? -0.09 : 0.09), 0.38, 0.62);
  carrier.carrierPhase = 'carry_space';
  carrier.lastActionId = 'zero_angle_cut_in';
  state.carrierDecisionDelay = 0.42;
  state.stats.dribbles += 1;
}

// ============================================================================
// Open-Play Box Finish & Clearance
// ============================================================================

export function triggerOpenPlayBoxAction(
  state: PitchSimState,
  carrier: PlayerAgentState,
  isHome: boolean,
  recordLiveShot: RecordLiveShotFn,
) {
  const dir = isHome ? 1 : -1;
  const teammates = isHome ? state.homeAgents : state.awayAgents;
  const defenders = isHome ? state.awayAgents : state.homeAgents;
  const depth = getAttackDepth(isHome, carrier.x);

  // Case 1: Defending team trapped inside own penalty box -> immediate clearance / GK punt upfield!
  if (depth <= 0.22) {
    // v12.53 to the furthest team-mate the kick can reach (a keeper's punt goes further), dropped on
    // his run - not a 29 m ball toward a man 55 m away; with nobody in range it is cleared wide
    const targetMate = resolveClearanceTarget(carrier, teammates, isHome);
    let clearX = clamp(carrier.x + dir * 0.28, 0.24, 0.76);
    let clearY = carrier.y < 0.5 ? 0.18 : 0.82;
    if (targetMate) {
      const errMag =
        resolvePassExecutionError(carrier, 'long_switch', 1, targetMate.slotIndex) *
        resolvePassErrorDraw(nextSimRng(state));
      const errAng = nextSimRng(state) * Math.PI * 2;
      clearX = clamp(targetMate.x + targetMate.vx * CLEAR_TO_MATE_LEAD_SEC + Math.cos(errAng) * errMag, 0.06, 0.94);
      clearY = clamp(targetMate.y + targetMate.vy * CLEAR_TO_MATE_LEAD_SEC + Math.sin(errAng) * errMag, 0.1, 0.9);
    }
    state.carrierHoldTimer = 0;
    state.carrierDecisionDelay = 0.36;
    state.boxStallTimer = 0;
    state.stats.passesAttempted += 1;
    launchBallFlight({
      state,
      flightType: 'long_switch',
      fromX: carrier.x,
      fromY: carrier.y,
      toX: clearX,
      toY: clearY,
      targetTeamIsHome: isHome,
      targetIdx: targetMate ? targetMate.slotIndex : null,
      passerIsHome: isHome,
      passerIdx: carrier.slotIndex,
      speedOverride: 0.48,
      maxArcZ: 0.65,
    });
    return;
  }

  // Case 2: Attacking team deep in opponent box -> crisp cutback to open box teammate, else 2.5D shot!
  const openBoxMate = teammates.find(
    (m) =>
      m.slotIndex !== 0 &&
      m.slotIndex !== carrier.slotIndex &&
      getAttackDepth(isHome, m.x) >= 0.76 &&
      Math.hypot(m.x - carrier.x, m.y - carrier.y) >= 0.05 &&
      Math.hypot(m.x - carrier.x, m.y - carrier.y) <= 0.36 &&
      Math.abs(m.y - 0.5) < Math.abs(carrier.y - 0.5) - 0.04,
  );
  if (openBoxMate && Math.abs(carrier.y - 0.5) > 0.16 && nextSimRng(state) < 0.48) {
    state.carrierHoldTimer = 0;
    state.carrierDecisionDelay = 0.28;
    state.boxStallTimer = 0;
    state.stats.passesAttempted += 1;
    state.stats.passPatternCountsById.cutback_and_early_cross += 1;
    launchBallFlight({
      state,
      flightType: 'ground_pass',
      fromX: carrier.x,
      fromY: carrier.y,
      toX: clamp(openBoxMate.x + dir * 0.015, 0.08, 0.92),
      toY: clamp(openBoxMate.y, 0.24, 0.76),
      targetTeamIsHome: isHome,
      targetIdx: openBoxMate.slotIndex,
      passerIsHome: isHome,
      passerIdx: carrier.slotIndex,
      speedOverride: 0.50,
      passPattern: 'cutback_and_early_cross',
    });
    return;
  }

  // v12.37 zero-angle veto: from the byline beside the goal the ball is cut back / crossed / carried inside
  if (
    isZeroAngleShotSpot(carrier.x, carrier.y, isHome) ||
    isZeroAngleShotSpot(state.ball.x, state.ball.y, isHome)
  ) {
    playZeroAngleAlternative(state, carrier, isHome);
    return;
  }

  // v12.54 the extra pass / the faked shot before the cut-back, ahead of the finish
  {
    const atkDoctrine = isHome ? state.homeDoctrine : state.awayDoctrine;
    const defDoctrine = isHome ? state.awayDoctrine : state.homeDoctrine;
    let near = 1.0;
    for (let o = 1; o < defenders.length; o += 1) {
      if (defenders[o].sentOff) continue;
      near = Math.min(near, Math.hypot(defenders[o].x - carrier.x, defenders[o].y - carrier.y));
    }
    const ownXg = evaluateShotEpv({
      isHome,
      x: carrier.x,
      y: carrier.y,
      sho: carrier.profile.attrs.sho,
      sight: evaluateShotSight(carrier, atkX(isHome, 0.985), defenders),
      pressure01: resolveCarrierPressure01(near),
      composureNorm: 0.6,
      iqNorm: clamp((resolveAgentFootballIq(carrier.profile) - 40) / 59, 0, 1),
    }).xg;
    if (tryCarrierExtraPass(state, carrier, isHome, ownXg, teammates, defenders, atkDoctrine, defDoctrine)) return;
  }

  // Open-play shot at the real goal mouth -> saved / blocked only by real body contact (never a goal)
  const isBreakaway1v1 =
    defenders.slice(1).every((d) => getAttackDepth(isHome, d.x) < depth - 0.02);
  const shotStyle = selectShotStyle({
    state,
    shooter: carrier,
    origin: { x: carrier.x, y: carrier.y },
    defGk: defenders[0],
    isCutback: state.ball.passPattern === 'cutback_and_early_cross',
    isBreakaway1v1,
    allowGkRound: false,
  });

  state.carrierHoldTimer = 0;
  state.carrierDecisionDelay = 0.34;
  state.boxStallTimer = 0;
  launchOpenPlayShotOnGoal(state, carrier, isHome, shotStyle, recordLiveShot, 0.09);
}

/** v12.32: own 6-yard box (5.5m deep, 18.3m wide) in normalized pitch units. */
export const SIX_YARD_OWN_DEPTH = 0.085;
export const SIX_YARD_HALF_WIDTH = 0.135;

/** v12.32: a defender this close to an opponent pass still in flight steps into its lane (v12.38: 0.11 -> 0.18). */
export const PASS_LANE_STEP_IN_RADIUS = 0.18;
/**
 * v12.38 no spectating defenders: the step-in defender who is no further from the pass (its path or
 * its destination) than the intended receiver plus this margin goes for it flat out, to cut it out on
 * contact or to make it a 50:50 (never a magnet steal).
 */
export const PASS_LANE_STEP_IN_CLOSER_MARGIN = 0.03;
export const PASS_LANE_STEP_IN_SPRINT_DEMAND = 1.0;
export const PASS_LANE_STEP_IN_SPEED_BOOST = 1.05;
/** A step-in defender who is further from the ball than the receiver only closes the lane at pace. */
export const PASS_LANE_STEP_IN_COVER_SPRINT_DEMAND = 0.9;

// ============================================================================
// v12.38 Realistic through balls: length cap + time-based path interception
// ============================================================================

/** Open-play ground through ball: at most ~35m. A longer ball in behind is lofted (`long_switch`). */
export const MAX_THROUGH_BALL_DIST = 0.34;
/** Points along a pass (fraction of its length) checked for a defender who gets there before the ball. */
export const PASS_PATH_SAMPLE_FRACTIONS = [0.25, 0.5, 0.75, 1.0] as const;
/** A defender needs this long to read the pass before he can move onto its line. */
export const PASS_PATH_DEFENDER_REACTION_SEC = 0.12;
/** Full sprint (x1.10) at the step-in pace. */
export const PASS_PATH_DEFENDER_SPEED_MULT = 1.1 * PASS_LANE_STEP_IN_SPEED_BOOST;
/** Utility cost of a lane a defender can cut (scaled up by the passer's vision: high `pas` avoids it). */
export const PASS_PATH_CUT_PENALTY = 0.55;
/** v12.38 through-ball / ball-over-the-top utility bonus scale (was 1.0: through balls were ~16% of passes). */
export const THROUGH_BALL_BONUS_SCALE = 0.5;

export function resolveOpenPlayThroughBallFlight(dist: number): BallFlightType {
  return dist > MAX_THROUGH_BALL_DIST ? 'long_switch' : 'through_ball';
}

export interface PassPathSample {
  u: number;
  x: number;
  y: number;
  z: number;
  /** Seconds after the kick the ball reaches this point (rigid-body roll / flight of the real launch). */
  ballTime: number;
  /** Fastest opponent to this point (slot index, -1 when none) and his arrival time. */
  defenderIdx: number;
  defenderTime: number;
  /** He is there first (and the ball is low enough for his foot), so the pass can be cut out here. */
  cut: boolean;
}

export interface PassPathInterception {
  samples: PassPathSample[];
  /** First point along the pass a defender reaches before the ball (null = clean lane). */
  cutU: number | null;
  cutDefenderIdx: number;
  /** Largest lead (ball time - defender time) any defender has on any sampled point (< 0 = clean). */
  worstMargin: number;
}

/**
 * v12.38 time-based lane check of a pass BEFORE it is played. At u = 0.25 / 0.50 / 0.75 / 1.0 of the
 * pass the ball's arrival time comes from the same rigid-body launch `launchBallFlight` would really
 * use (`planPassFlight`), each opponent's from his reaction + sprint to that point (foot reach
 * included). A low ball the defender gets to first is cut; at the destination he must also beat the
 * intended receiver (otherwise it is a 50:50, not a cut).
 */
export function evaluatePassPathInterception(params: {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  flightType: BallFlightType;
  speedOverride?: number;
  maxArcZ?: number;
  defenders: readonly PlayerAgentState[];
  receiver?: Pick<PlayerAgentState, 'x' | 'y' | 'profile'> | null;
}): PassPathInterception {
  const plan = planPassFlight({
    fromX: params.fromX,
    fromY: params.fromY,
    toX: params.toX,
    toY: params.toY,
    flightType: params.flightType,
    speedOverride: params.speedOverride,
    maxArcZ: params.maxArcZ,
  });
  const recv = params.receiver ?? null;
  const samples: PassPathSample[] = [];
  let cutU: number | null = null;
  let cutDefenderIdx = -1;
  let worstMargin = -9;
  for (const u of PASS_PATH_SAMPLE_FRACTIONS) {
    const pt = samplePassFlightAt(plan, u);
    let bestIdx = -1;
    let bestTime = 99;
    for (let i = 0; i < params.defenders.length; i += 1) {
      const d = params.defenders[i];
      const reach = i === 0 ? GK_DIVE_CONTACT_RADIUS : INTERCEPT_FOOT_RADIUS;
      const gap = Math.max(0, Math.hypot(pt.x - d.x, pt.y - d.y) - reach);
      // A man already standing in the lane needs no reaction time: the ball runs into him
      const t =
        PASS_PATH_DEFENDER_REACTION_SEC * clamp(gap / 0.03, 0, 1) +
        gap / Math.max(0.04, d.profile.baseMaxSpeed * PASS_PATH_DEFENDER_SPEED_MULT);
      if (t < bestTime) {
        bestTime = t;
        bestIdx = i;
      }
    }
    const lowEnough = pt.z <= INTERCEPT_MAX_Z;
    let beatsReceiver = true;
    if (u >= 1 && recv) {
      const rGap = Math.max(0, Math.hypot(pt.x - recv.x, pt.y - recv.y) - PASS_RECEPTION_RADIUS);
      const recvTime = rGap / Math.max(0.04, recv.profile.baseMaxSpeed * 1.1);
      beatsReceiver = bestTime < recvTime;
    }
    const margin = pt.t - bestTime;
    const cut = bestIdx >= 0 && lowEnough && margin > 0 && beatsReceiver;
    if (lowEnough && margin > worstMargin) worstMargin = margin;
    if (cut && cutU === null) {
      cutU = u;
      cutDefenderIdx = bestIdx;
    }
    samples.push({
      u,
      x: pt.x,
      y: pt.y,
      z: pt.z,
      ballTime: pt.t,
      defenderIdx: bestIdx,
      defenderTime: bestTime,
      cut,
    });
  }
  return { samples, cutU, cutDefenderIdx, worstMargin };
}

/** An outfield defender this close to the shot line (between ball and goal) throws his body at it. */
export const OPEN_PLAY_SHOT_LINE_BLOCK_RADIUS = 0.042;
/** v12.37 a finish the keeper cannot reach: struck nearer him (save) / narrowly wide / onto the frame. */
export const OPEN_PLAY_UNREACHABLE_SAVE_SHARE = 0.7;
export const OPEN_PLAY_UNREACHABLE_WIDE_SHARE = 0.22;
/** v12.37 a body inside this radius of the first SHARE of the shot line makes the shooter pick the other corner. */
export const OPEN_PLAY_SHOT_NEAR_LANE_SHARE = 0.35;
export const OPEN_PLAY_SHOT_NEAR_LANE_RADIUS = 0.04;
/** v12.37 a mishit: this share clips the frame, the rest runs wide of the post by MIN..MAX. */
export const OPEN_PLAY_MISHIT_FRAME_SHARE = 0.27;
export const OPEN_PLAY_MISHIT_WIDE_MIN = 0.014;
export const OPEN_PLAY_MISHIT_WIDE_MAX = 0.058;
/** Height at the goal line of a mishit (it balloons) and of a clean rising strike (top half of the goal). */
export const OPEN_PLAY_MISHIT_MIN_LINE_Z = 0.32;
export const OPEN_PLAY_MISHIT_MAX_LINE_Z = 0.6;
export const OPEN_PLAY_RISING_STRIKE_SHARE = 0.7;
export const OPEN_PLAY_RISING_MIN_LINE_Z = 0.2;
export const OPEN_PLAY_RISING_MAX_LINE_Z = 0.32;
/** v12.35: open-play shots are aimed at the real goal line, inside either post. */
export const OPEN_PLAY_SHOT_AIM_DEPTH = 0.995;
export const OPEN_PLAY_SHOT_CORNER_MIN_Y = 0.415;
export const OPEN_PLAY_SHOT_CORNER_MAX_Y = 0.585;

/** v15.6 how finely he looks along the goal mouth for the way in, once the keeper is on the grass. */
const EMPTY_NET_AIM_STEPS = 6;
/** ... and the stretch of it with the most room past everyone between him and the line, the man lying there included. */
export function pickEmptyNetY(fromX: number, fromY: number, goalX: number, defenders: readonly PlayerAgentState[]): number {
  const lx = (goalX - fromX) * PITCH_LENGTH_M;
  let best = 0.5;
  let bestM = -1;
  for (let k = 0; k <= EMPTY_NET_AIM_STEPS; k += 1) {
    const ty = lerp(OPEN_PLAY_SHOT_CORNER_MIN_Y, OPEN_PLAY_SHOT_CORNER_MAX_Y, k / EMPTY_NET_AIM_STEPS);
    const ly = (ty - fromY) * PITCH_WIDTH_M;
    const len2 = Math.max(1e-4, lx * lx + ly * ly);
    let clearM = 9;
    for (const d of defenders) {
      if (d.sentOff) continue;
      const dx = (d.x - fromX) * PITCH_LENGTH_M;
      const dy = (d.y - fromY) * PITCH_WIDTH_M;
      const t = (dx * lx + dy * ly) / len2;
      if (t <= 0 || t > 1.1) continue;
      clearM = Math.min(clearM, Math.hypot(lx * t - dx, ly * t - dy));
    }
    if (clearM > bestM) {
      bestM = clearM;
      best = ty;
    }
  }
  return best;
}

/**
 * v12.35 honest open-play shot. The shooter picks a corner of the real goal (`atkX 0.995`,
 * y `0.415..0.585`) and nothing else: never a defender's body, never the keeper's reach. His finishing
 * (`resolveShotOnTargetChance`: sho, legs, volley) decides whether it stays inside the posts or drifts
 * onto / past the frame. Blocks and saves only happen where the flying ball really meets a body or a
 * glove (`tryOpenPlayShotBodyContact`), the post really rebounds it, a wide one really runs out for a
 * goal kick. A shot the keeper could not get across to finishes on the frame or just wide, so the pitch
 * score stays the match engine's score.
 */
export function launchOpenPlayShotOnGoal(
  state: PitchSimState,
  carrier: PlayerAgentState,
  isHome: boolean,
  shotStyle: PitchShotStyleId,
  recordLiveShot: RecordLiveShotFn,
  xgDelta: number,
  finish?: { kind: 'one_on_one' | 'chip' | 'round' },
): void {
  const defenders = isHome ? state.awayAgents : state.homeAgents;
  const fromX = state.ball.x;
  const fromY = state.ball.y;
  const goalX = atkX(isHome, OPEN_PLAY_SHOT_AIM_DEPTH);
  const airborne = state.ball.z > VOLLEY_STRIKE_MIN_Z;

  // 1) Intention: a corner of the goal (far post a little more often than the near one)
  const farSide: -1 | 1 = fromY < 0.5 ? 1 : -1;
  let side: -1 | 1 = nextSimRng(state) < 0.62 ? farSide : farSide === 1 ? -1 : 1;
  // v12.37: he does not strike it straight into the man closing him down - with a body in the first
  // stretch of the chosen line and the other corner open, he opens his foot to the other corner
  const nearLaneClearance = (cornerSide: -1 | 1): number => {
    const ty = cornerSide < 0 ? OPEN_PLAY_SHOT_CORNER_MIN_Y : OPEN_PLAY_SHOT_CORNER_MAX_Y;
    const lx = goalX - fromX;
    const ly = ty - fromY;
    const len2 = lx * lx + ly * ly;
    let clearance = 1;
    if (len2 < 1e-6) return clearance;
    for (let i = 1; i < defenders.length; i += 1) {
      const d = defenders[i];
      const t = ((d.x - fromX) * lx + (d.y - fromY) * ly) / len2;
      if (t <= 0 || t > OPEN_PLAY_SHOT_NEAR_LANE_SHARE) continue;
      clearance = Math.min(clearance, Math.hypot(fromX + lx * t - d.x, fromY + ly * t - d.y));
    }
    return clearance;
  };
  // v12.55 live-resolved match: a finisher looks at the keeper - he puts it the side the keeper has
  // left (the bigger gap between the keeper and the post on his line), the better finisher more surely
  const gkNow = defenders[0];
  if (state.liveResolve && gkNow && !gkNow.sentOff) {
    const gapTo = (cornerSide: -1 | 1): number => {
      const ty = cornerSide < 0 ? OPEN_PLAY_SHOT_CORNER_MIN_Y : OPEN_PLAY_SHOT_CORNER_MAX_Y;
      const share = clamp(Math.abs(gkNow.x - fromX) / Math.max(1e-4, Math.abs(goalX - fromX)), 0, 1);
      return Math.abs(fromY + (ty - fromY) * share - gkNow.y);
    };
    const open: -1 | 1 = gapTo(-1) >= gapTo(1) ? -1 : 1;
    const reads = clamp(0.5 + (carrier.profile.attrs.sho - 50) * 0.011, 0.5, 0.92);
    side = nextSimRng(state) < reads ? open : open === 1 ? -1 : 1;
  }
  const chosenClearance = nearLaneClearance(side);
  if (chosenClearance < OPEN_PLAY_SHOT_NEAR_LANE_RADIUS) {
    const other: -1 | 1 = side === 1 ? -1 : 1;
    if (nearLaneClearance(other) > chosenClearance) side = other;
  }
  const cornerInset = nextSimRng(state) * 0.04;
  let cornerY = side < 0 ? OPEN_PLAY_SHOT_CORNER_MIN_Y + cornerInset : OPEN_PLAY_SHOT_CORNER_MAX_Y - cornerInset;
  // v15.6 the keeper is on the grass: only the men running back matter, so he rolls it past them
  const keeperBeaten = state.liveResolve && isKeeperBeaten(state, defenders[0]);
  if (keeperBeaten) {
    cornerY = pickEmptyNetY(fromX, fromY, goalX, defenders);
    side = cornerY < 0.5 ? -1 : 1;
  }

  // 2) Execution: finishing keeps it inside the post, a poor strike drifts onto / past the frame
  // v15.5 through on goal he has time to look; with the keeper on the grass the net is empty
  const calm = keeperBeaten
    ? EMPTY_NET_ON_TARGET_BONUS
    : finish
      ? finish.kind === 'chip'
        ? -CHIP_ON_TARGET_COST
        : ONE_ON_ONE_ON_TARGET_BONUS
      : 0;
  const keptOnTarget =
    nextSimRng(state) < Math.min(0.97, resolveShotOnTargetChance(carrier, airborne, shotStyle === 'power_header') + calm);
  const postY = side < 0 ? GOAL_POST_Y_MIN : GOAL_POST_Y_MAX;
  let aimY = cornerY;
  let frameStrike = false;
  if (!keptOnTarget) {
    // v12.37: a mishit either clips the frame or runs clearly wide of the post
    if (nextSimRng(state) < OPEN_PLAY_MISHIT_FRAME_SHARE) {
      frameStrike = true;
      aimY = postY + side * GOAL_POST_RADIUS * (nextSimRng(state) - 0.5);
    } else {
      aimY = postY + side * (OPEN_PLAY_MISHIT_WIDE_MIN + nextSimRng(state) * (OPEN_PLAY_MISHIT_WIDE_MAX - OPEN_PLAY_MISHIT_WIDE_MIN));
    }
  }
  let onTargetAim = aimY > GOAL_POST_Y_MIN + GOAL_POST_RADIUS && aimY < GOAL_POST_Y_MAX - GOAL_POST_RADIUS;

  // 3) Score guard: only scheduled highlights may score. A finish the keeper physically cannot get
  //    across to (point blank, far corner) ends on the post or a whisker wide instead.
  const gk = defenders[0];
  const dist = Math.hypot(goalX - fromX, aimY - fromY);
  const dur = resolveShotFlightDuration(shotStyle, dist);
  // v12.55 live-resolved match: no guard. The keeper gets there or he does not.
  if (onTargetAim && gk && !state.liveResolve) {
    const dive = resolveKeeperDiveProfile(gk);
    const toKeeperShare = clamp(Math.abs(gk.x - fromX) / Math.max(1e-4, Math.abs(goalX - fromX)), 0.2, 1);
    const lineY = fromY + (aimY - fromY) * toKeeperShare;
    const need = Math.abs(lineY - gk.y) - GK_DIVE_CONTACT_RADIUS * 0.8;
    const available = dive.diveSpeed * Math.max(0, dur * toKeeperShare - dive.reactionSec);
    const manly = (GK_SCRIPT_DIVE_MS / PITCH_WIDTH_M) * Math.max(0, dur * toKeeperShare - dive.reactionSec);
    if (need > manly && need <= available) {
      // v13.0 he would have to fly for it: struck near enough that a real dive has it (the same save)
      const lineTarget = gk.y + Math.sign(lineY - gk.y) * (manly + GK_DIVE_CONTACT_RADIUS * 0.8);
      aimY = clamp(
        fromY + (lineTarget - fromY) / toKeeperShare,
        GOAL_POST_Y_MIN + GOAL_POST_RADIUS * 2,
        GOAL_POST_Y_MAX - GOAL_POST_RADIUS * 2,
      );
    }
    if (need > available) {
      // v12.37: a finish the keeper could not reach is no longer steered onto the post nearly half
      // the time. Mostly it is struck nearer the keeper (a real save), sometimes it slides narrowly
      // wide, rarely it clips the frame.
      const roll = nextSimRng(state);
      if (roll < OPEN_PLAY_UNREACHABLE_SAVE_SHARE) {
        const reach = Math.max(0.012, available * 0.62 + GK_DIVE_CONTACT_RADIUS * 0.5);
        const lineTarget = gk.y + Math.sign(lineY - gk.y || side) * reach;
        aimY = clamp(
          fromY + (lineTarget - fromY) / toKeeperShare,
          GOAL_POST_Y_MIN + GOAL_POST_RADIUS * 2,
          GOAL_POST_Y_MAX - GOAL_POST_RADIUS * 2,
        );
      } else if (roll < OPEN_PLAY_UNREACHABLE_SAVE_SHARE + OPEN_PLAY_UNREACHABLE_WIDE_SHARE) {
        aimY = postY + side * (0.014 + nextSimRng(state) * 0.022);
        onTargetAim = false;
      } else {
        aimY = postY + side * GOAL_POST_RADIUS * 0.5;
        onTargetAim = false;
        frameStrike = true;
      }
    }
  }

  state.stats.openPlayBoxShots += 1;
  if (isHome) state.stats.openPlayShotsBySlotHome[carrier.slotIndex] += 1;
  else state.stats.openPlayShotsBySlotAway[carrier.slotIndex] += 1;
  // v12.55 live-resolved match: the strike's own xG (distance, angle, header, the man closing him)
  let liveXg = 0;
  if (state.liveResolve) {
    let nearDefM = 99;
    for (let i = 1; i < defenders.length; i += 1) {
      nearDefM = Math.min(nearDefM, meterDist(defenders[i].x - fromX, defenders[i].y - fromY));
    }
    liveXg = estimateLiveShotXg({
      isHome,
      x: fromX,
      y: fromY,
      header: shotStyle === 'power_header' || (airborne && state.ball.z > 0.12),
      pressure: clamp(1 - nearDefM / 3, 0, 1),
    });
    state.stats.liveShotXgTotal = (state.stats.liveShotXgTotal ?? 0) + liveXg;
    if (liveXg >= LIVE_MOMENT_MIN_XG) beginLiveMoment(state, 'shot', isHome, carrier.slotIndex, liveXg);
    else noteLiveMomentStrike(state, isHome, liveXg);
  }
  // The attempt counts now; a save is credited by the physics on the keeper's real contact
  recordLiveShot(state, isHome, {
    onTarget: false,
    isSave: false,
    isGoal: false,
    xgDelta: state.liveResolve ? liveXg : onTargetAim ? xgDelta : xgDelta * 0.6,
  });
  // v15.5 a live chip hangs over the keeper and drops in under the bar (it used to clear the bar every time)
  const liveChip = state.liveResolve && shotStyle === 'chip_lob';
  const chipSec = clamp(0.95 + meterDist(goalX - fromX, aimY - fromY) * 0.022, 1.08, 1.45);
  launchBallisticShot({
    state,
    shotStyle,
    shooter: carrier,
    fromX,
    fromY,
    toX: goalX,
    toY: aimY,
    targetTeamIsHome: null,
    targetIdx: null,
    ...(liveChip ? { duration: chipSec, lineZ: 0.12 + nextSimRng(state) * 0.14 } : {}),
  });
  noteMoveShot(state, isHome, fromX, fromY);
  // v12.37 strike height. A body only blocks a ball between shin and waist, so the height the ball
  // leaves the boot with decides who can get to it: a mishit balloons past the crowd and runs out,
  // a frame strike arrives under the bar, and part of the clean strikes rise towards the top half
  // of the goal (the keeper still reaches those). Driven-low styles and chips keep their own flight.
  const lowStyle = shotStyle === 'low_driven' || shotStyle === 'gk_round_dribble' || shotStyle === 'chip_lob';
  if (frameStrike) {
    liftShotToLineHeight(state.ball, 0.1 + nextSimRng(state) * 0.22);
  } else if (!onTargetAim) {
    liftShotToLineHeight(state.ball, lerp(OPEN_PLAY_MISHIT_MIN_LINE_Z, OPEN_PLAY_MISHIT_MAX_LINE_Z, nextSimRng(state)));
  } else if (!lowStyle && nextSimRng(state) < OPEN_PLAY_RISING_STRIKE_SHARE) {
    liftShotToLineHeight(state.ball, lerp(OPEN_PLAY_RISING_MIN_LINE_Z, OPEN_PLAY_RISING_MAX_LINE_Z, nextSimRng(state)));
  }
  state.openPlayShot = {
    isHome,
    onTargetAim,
    resolved: false,
    shooterIdx: carrier.slotIndex,
    xg: liveXg,
    ...(state.liveResolve
      ? {
          // v15.5 off his line, he has to turn and get back before a chip is his to reach for
          curlReadDelaySec: liveChip
            ? chipSec * CHIP_KEEPER_STRANDED_SHARE
            : resolveCurlReadDelaySec(carrier, shotStyle) + (finish?.kind === 'one_on_one' ? resolveOneOnOneReadDelaySec(carrier) : 0),
          ...(keeperBeaten ? { keeperBeaten: true } : {}),
        }
      : {}),
  };
  if (state.liveResolve) {
    state.lastLiveFinish = {
      isHome,
      actorIdx: carrier.slotIndex,
      at: state.simTime,
      kind: finish
        ? keeperBeaten
          ? 'round'
          : finish.kind
        : liveChip
          ? 'chip'
          : shotStyle === 'power_header'
            ? 'header'
            : 'plain',
      distM: meterDist(fromX - goalX, fromY - 0.5),
    };
  }
}

/** v15.5 how much surer a man through on goal finds the target / with the keeper taken out of it. */
export const ONE_ON_ONE_ON_TARGET_BONUS = 0.06;
export const EMPTY_NET_ON_TARGET_BONUS = 0.22;
/** v15.5 a chip is the harder ball to hit: how much less often it is on target than a plain strike. */
export const CHIP_ON_TARGET_COST = 0.17;
/**
 * v15.5 a keeper coming out on his feet is caught between steps: he goes down a beat later for a finish
 * from a man who has looked up and waited for him (more for a clean finisher).
 */
export const ONE_ON_ONE_READ_DELAY_MAX_SEC = 0.11;
export function resolveOneOnOneReadDelaySec(shooter: Pick<PlayerAgentState, 'profile'>): number {
  return ONE_ON_ONE_READ_DELAY_MAX_SEC * clamp((shooter.profile.attrs.sho - 55) / 35, 0.25, 1);
}
/** v15.5 the share of a chip's flight the keeper who came out is under it. */
export const CHIP_KEEPER_STRANDED_SHARE = 0.72;

/** Raises the launch so a shot already struck reaches the goal line at `lineZ` (never lowers it). */
function liftShotToLineHeight(ball: PitchSimState['ball'], lineZ: number): void {
  const t = Math.max(0.2, ball.flightDuration);
  const vz = (lineZ - ball.z) / t + 0.5 * BALL_GRAVITY * t;
  if (vz > ball.vz) {
    ball.vz = vz;
    ball.maxArcZ = Math.max(ball.maxArcZ, ball.z + (vz * vz) / (2 * BALL_GRAVITY));
  }
}

// ============================================================================
// Buckland Support Spot v2 (Scored + Stored Hysteresis — No Collapse to Anchor)
// ============================================================================

export function pickBestSupportSpot(params: {
  agent: PlayerAgentState;
  anchor: SimVec2;
  carrier: PlayerAgentState;
  teammates: PlayerAgentState[];
  defenders: PlayerAgentState[];
  atkDoctrine: TeamTacticalDoctrine;
  defDoctrine: TeamTacticalDoctrine;
  oppBacklineX: number;
}): { spot: SimVec2; score: number } {
  const {
    agent,
    anchor,
    carrier,
    teammates,
    defenders,
    atkDoctrine,
    defDoctrine,
    oppBacklineX,
  } = params;
  const dir = agent.isHome ? 1 : -1;
  const sideSign = anchor.y < 0.42 ? -1 : anchor.y > 0.58 ? 1 : 0;
  const p = agent.profile;

  const candidates: SimVec2[] = [
    anchor,
    { x: clamp(anchor.x + dir * 0.085, 0.07, 0.93), y: anchor.y },
    { x: clamp(anchor.x - dir * 0.065, 0.07, 0.93), y: anchor.y },
    {
      x: clamp(anchor.x + dir * 0.035, 0.07, 0.93),
      y: clamp(
        anchor.y + (sideSign !== 0 ? -sideSign * 0.09 : carrier.y < 0.5 ? 0.08 : -0.08),
        0.08,
        0.92,
      ),
    },
    {
      x: clamp(anchor.x + dir * 0.03, 0.07, 0.93),
      y: clamp(
        anchor.y + (sideSign !== 0 ? sideSign * 0.085 : carrier.y < 0.5 ? -0.10 : 0.10),
        0.06,
        0.94,
      ),
    },
    {
      // v12.42: on the last defender's shoulder, a stride onside (never waiting beyond the line)
      x: clamp(oppBacklineX - dir * OFFSIDE_HOLD_MARGIN, 0.08, 0.92),
      y: clamp(anchor.y * 0.72 + 0.5 * 0.28, 0.12, 0.88),
    },
    {
      x: clamp(carrier.x - dir * 0.09, 0.08, 0.92),
      y: clamp(carrier.y + (carrier.y < 0.5 ? 0.14 : -0.14), 0.10, 0.90),
    },
  ];

  const synergyBonus = p.synergyWithSlot[carrier.slotIndex] * 0.08;
  let bestSpot = anchor;
  let bestScore = -999;

  for (let c = 0; c < candidates.length; c += 1) {
    const spot = candidates[c];
    const anchorDist = Math.hypot(spot.x - anchor.x, spot.y - anchor.y);
    const maxRoam = 0.15 + atkDoctrine.positionSwitching * 0.09;
    if (anchorDist > maxRoam) continue;

    const laneOpen = evaluatePassLaneSafety(
      { x: carrier.x, y: carrier.y },
      spot,
      defenders,
      defDoctrine,
      false,
    );
    const spaceFree = evaluateSpotClearance(spot, defenders);
    const distFromCarrier = Math.hypot(spot.x - carrier.x, spot.y - carrier.y);
    const idealDist = 0.17 + atkDoctrine.passLengthBias * 0.07;
    const distFit = 1 - clamp(Math.abs(distFromCarrier - idealDist) / 0.26, 0, 1);

    const forwardGain = (spot.x - carrier.x) * dir;
    let roleFit = 0;
    if (c === 1 || c === 5) {
      roleFit += p.runBehindBias * 0.45 + (forwardGain > 0 ? 0.18 : -0.10);
      if (p.boxCrashBias > 0.65 && Math.abs(spot.y - 0.5) < 0.24) roleFit += 0.22;
      if (c === 1 && p.assignedRole === 'overlapping_wb') roleFit += 0.32;
    } else if (c === 2 || c === 6) {
      roleFit += p.dropToLinkBias * 0.42 + atkDoctrine.buildUpPatience * 0.22;
      if (p.assignedRole === 'overlapping_wb') roleFit -= 0.24;
    } else if (c === 3) {
      roleFit += p.cutInsideBias * 0.42 + atkDoctrine.centralBias * 0.25;
      if (p.focalMode === 'playmaking') roleFit += 0.12;
    } else if (c === 4) {
      roleFit +=
        p.hugTouchlineBias * 0.48 + p.overlapBias * 0.30 + atkDoctrine.flankBias * 0.25;
      if (p.assignedRole === 'overlapping_wb') roleFit += 0.18;
      if (
        (p.subPosition === 'LW' || p.subPosition === 'RW') &&
        p.cutInsideBias <= 0.62 &&
        p.assignedRole !== 'inside_forward'
      ) {
        roleFit += 0.36;
      }
    } else {
      roleFit += p.holdPositionBias * 0.28;
    }

    let crowdPen = 0;
    for (let t = 1; t < teammates.length; t += 1) {
      if (t === agent.slotIndex || t === carrier.slotIndex) continue;
      const td = Math.hypot(teammates[t].targetX - spot.x, teammates[t].targetY - spot.y);
      if (td < 0.115) crowdPen += (0.115 - td) * 3.6;
    }

    const score =
      laneOpen * (0.42 + synergyBonus) +
      spaceFree * 0.36 +
      distFit * 0.22 +
      roleFit -
      anchorDist * 0.75 -
      crowdPen;

    if (score > bestScore) {
      bestScore = score;
      bestSpot = spot;
    }
  }

  return { spot: bestSpot, score: bestScore };
}

// ============================================================================
// Third-Man Run (A -> B -> C) & 2-on-1 Wall Pass (A -> B -> A into space)
// ============================================================================

export function tryInitiateThirdManRun(params: {
  state: PitchSimState;
  carrier: PlayerAgentState;
  teammates: PlayerAgentState[];
  defenders: PlayerAgentState[];
  atkDoctrine: TeamTacticalDoctrine;
  defDoctrine: TeamTacticalDoctrine;
  oppBacklineX: number;
  /** v12.49 the EPV check of the move (wall, runner's target) against the best pass on; omitted = no check. */
  patternValueOk?: (wallIdx: number, runTarget: SimVec2) => boolean;
}): boolean {
  const {
    state,
    carrier,
    teammates,
    defenders,
    atkDoctrine,
    defDoctrine,
    oppBacklineX,
  } = params;
  const dir = carrier.isHome ? 1 : -1;

  const pasNorm = clamp((carrier.profile.attrs.pas - 65) / 32, 0, 1);
  const stallThirdManBoost =
    state.stallPassCount >= 1 && atkDoctrine.thirdManFreq > 0.55
      ? Math.min(0.18, state.stallPassCount * 0.06 * atkDoctrine.thirdManFreq)
      : 0;
  const registaThirdManScale =
    carrier.profile.assignedRole === 'regista' ? 0.22 : 1.0;
  const triggerProb = clamp(
    (Math.pow(atkDoctrine.thirdManFreq, 1.65) * 0.62 +
      pasNorm * 0.06 +
      stallThirdManBoost) *
      registaThirdManScale,
    0.04,
    0.72,
  );
  if (nextSimRng(state) > triggerProb) return false;

  // Zone rules follow where the pass is struck from (the ball), not only the carrier's hips
  const carrierDepth = Math.max(
    getAttackDepth(carrier.isHome, carrier.x),
    getAttackDepth(carrier.isHome, state.ball.x),
  );
  if (carrierDepth < 0.22 || carrierDepth > 0.80) return false;
  const inBox = carrierDepth >= BOX_ZONE_MIN_DEPTH;
  const inFinal3rd = carrierDepth >= FINAL_THIRD_MIN_DEPTH && !inBox;

  let bestB: PlayerAgentState | null = null;
  let bestBScore = 0.35;
  for (let i = 1; i < teammates.length; i += 1) {
    if (i === carrier.slotIndex) continue;
    // v12.42: never the fourth leg of an A-B-A-B ping-pong
    if (isPingPongReturn(state, carrier.isHome, carrier.slotIndex, i)) continue;
    const b = teammates[i];
    const dist = Math.hypot(b.x - carrier.x, b.y - carrier.y);
    if (dist < 0.09 || dist > 0.34) continue;
    const bDepth = getAttackDepth(carrier.isHome, b.x);
    const backDist = Math.max(0, carrierDepth - bDepth);
    if (inBox && (bDepth < 0.50 || backDist > MAX_BOX_BACKPASS_DIST)) continue;
    if (inFinal3rd && (bDepth < 0.48 || backDist > MAX_FINAL_THIRD_BACKPASS_DIST)) continue;
    const lane = evaluatePassLaneSafety(
      { x: carrier.x, y: carrier.y },
      { x: b.x, y: b.y },
      defenders,
      defDoctrine,
    );
    if (lane < 0.34) continue;

    const syn = carrier.profile.synergyWithSlot[i] * 0.10;
    const roleWallBonus =
      b.profile.assignedRole === 'target_man'
        ? 0.34
        : b.profile.assignedRole === 'free_roam_10'
          ? 0.26
          : b.profile.assignedRole === 'regista'
            ? 0.24
            : 0;
    const wallAffinity =
      b.profile.dropToLinkBias * 0.45 +
      (b.profile.subPosition === 'CAM' || b.profile.subPosition === 'CM' ? 0.25 : 0) +
      (b.profile.playstyles.includes('complete_forward') ? 0.28 : 0) +
      roleWallBonus;
    const forward = clamp((b.x - carrier.x) * dir * 1.2, -0.1, 0.3);
    const score = lane * 0.48 + wallAffinity + syn + forward;
    if (score > bestBScore) {
      bestBScore = score;
      bestB = b;
    }
  }
  if (!bestB) return false;

  let bestC: PlayerAgentState | null = null;
  let bestCScore = 0.34;
  let bestTarget: SimVec2 = { x: 0.5, y: 0.5 };

  for (let i = 1; i < teammates.length; i += 1) {
    if (i === carrier.slotIndex || i === bestB.slotIndex) continue;
    const c = teammates[i];
    if (c.profile.subPosition === 'CB') continue;

    const channelY = clamp(
      c.y * 0.68 + (bestB.y < 0.5 ? 0.66 : 0.34) * 0.32,
      0.14,
      0.86,
    );
    const cDepth = getAttackDepth(c.isHome, c.x);
    const oppLineDepth = c.isHome ? oppBacklineX : 1 - oppBacklineX;
    const runX = clamp(
      cDepth + 0.16 >= oppLineDepth - 0.06
        ? Math.max(cDepth + 0.12, oppLineDepth + 0.04)
        : cDepth + 0.15,
      0.30,
      0.89,
    );
    const target: SimVec2 = {
      x: atkX(c.isHome, runX),
      y: channelY,
    };
    const bToTargetDist = Math.hypot(target.x - bestB.x, target.y - bestB.y);
    if (bToTargetDist < 0.08 || bToTargetDist > 0.44) continue;

    const space = evaluateSpotClearance(target, defenders);
    const synBC = bestB.profile.synergyWithSlot[i] * 0.12;
    const stamOk = c.staminaPct >= 42 ? 0.12 : -0.15;
    const roleRunnerBonus =
      c.profile.assignedRole === 'line_breaker_st'
        ? 0.32
        : c.profile.assignedRole === 'mezzala' || c.profile.assignedRole === 'shadow_striker'
          ? 0.28
          : c.profile.assignedRole === 'overlapping_wb'
            ? 0.24
            : c.profile.assignedRole === 'inside_forward'
              ? 0.22
              : 0;
    const runnerAffinity =
      c.profile.runBehindBias * 0.48 +
      c.profile.boxCrashBias * 0.22 +
      c.profile.overlapBias * 0.18 +
      roleRunnerBonus;
    const score = space * 0.42 + runnerAffinity + synBC + stamOk;
    if (score > bestCScore) {
      bestCScore = score;
      bestC = c;
      bestTarget = target;
    }
  }
  if (!bestC) return false;
  if (params.patternValueOk && !params.patternValueOk(bestB.slotIndex, bestTarget)) return false;

  state.thirdMan = {
    active: true,
    teamIsHome: carrier.isHome,
    aIdx: carrier.slotIndex,
    bIdx: bestB.slotIndex,
    cIdx: bestC.slotIndex,
    stage: 'a_to_b',
    wallSpot: { x: bestB.x, y: bestB.y },
    runTarget: bestTarget,
    timer: 0,
  };
  state.tacticalLabel = '삼자 연계';
  state.tacticalLabelTeamIsHome = carrier.isHome;
  state.stats.thirdManRuns += 1;
  state.stats.passPatternCountsById.third_man_run += 1;
  state.stats.passesAttempted += 1;
  if (carrier.isHome) {
    state.stats.passesBySlotHome[carrier.slotIndex] += 1;
    state.stats.holdTimeSumBySlotHome[carrier.slotIndex] += state.carrierHoldTimer;
    state.stats.holdTimeCountBySlotHome[carrier.slotIndex] += 1;
  } else {
    state.stats.passesBySlotAway[carrier.slotIndex] += 1;
  }
  state.lastPasserIsHome = carrier.isHome;
  state.lastPasserIdx = carrier.slotIndex;

  launchBallFlight({
    state,
    flightType: 'ground_pass',
    fromX: carrier.x,
    fromY: carrier.y,
    toX: bestB.x,
    toY: bestB.y,
    targetTeamIsHome: carrier.isHome,
    targetIdx: bestB.slotIndex,
    passerIsHome: carrier.isHome,
    passerIdx: carrier.slotIndex,
    speedOverride: 0.40,
    passPattern: 'third_man_run',
  });

  return true;
}

// Stat-only: count scripted pattern releases (one-two return, third-man B->C) that are
// meaningful progressive xT passes, using the same criterion as the utility carrier decision.
export function recordProgressivePassXt(
  state: PitchSimState,
  isHome: boolean,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
) {
  const deltaXT = sampleExpectedThreat(isHome, toX, toY) - sampleExpectedThreat(isHome, fromX, fromY);
  const forwardDelta = (toX - fromX) * (isHome ? 1 : -1);
  if (deltaXT > 0.002 && (deltaXT >= 0.008 || forwardDelta >= 0.08)) {
    state.stats.positiveXtPasses += 1;
  }
}

function tryInitiateOneTwoWall(params: {
  state: PitchSimState;
  carrier: PlayerAgentState;
  teammates: PlayerAgentState[];
  defenders: PlayerAgentState[];
  atkDoctrine: TeamTacticalDoctrine;
  defDoctrine: TeamTacticalDoctrine;
  /** v12.39: the EPV decision already chose this wall (the give-and-go was the best option). */
  forcedWallIdx?: number;
}): boolean {
  const { state, carrier, teammates, defenders, atkDoctrine, defDoctrine } = params;
  const forced = params.forcedWallIdx ?? -1;
  if (
    state.oneTwoWall.active ||
    carrier.slotIndex === 0 ||
    carrier.profile.attrs.pas < PASS_PATTERN_CATALOG.one_two_wall.minCarrierPas
  ) {
    return false;
  }
  const carrierDepth = getAttackDepth(carrier.isHome, carrier.x);
  if (carrierDepth < 0.25 || carrierDepth > 0.82) return false;

  const prob = clamp(
    0.16 +
      atkDoctrine.thirdManFreq * 0.24 +
      (carrier.profile.returnPassBias - 0.3) * 0.14 +
      (resolveAgentFootballIq(carrier.profile) - 60) * 0.002,
    0.08,
    0.5,
  );
  if (forced < 0 && nextSimRng(state) > prob) return false;

  const dir = carrier.isHome ? 1 : -1;
  let bestWall: PlayerAgentState | null = null;
  let bestScore = 0.25;
  for (let i = 1; i < teammates.length; i += 1) {
    if (i === carrier.slotIndex) continue;
    if (forced >= 0 && i !== forced) continue;
    const m = teammates[i];
    const dist = Math.hypot(m.x - carrier.x, m.y - carrier.y);
    if (dist < 0.055 || dist > 0.28) continue;
    const fwd = (m.x - carrier.x) * dir;
    if (fwd < -0.05 || fwd > 0.22) continue;
    const lane = evaluatePassLaneSafety(
      { x: carrier.x, y: carrier.y },
      { x: m.x, y: m.y },
      defenders,
      defDoctrine,
      false,
    );
    if (lane < 0.32) continue;
    const syn = carrier.profile.synergyWithSlot[i] * 0.12;
    const sc = lane * 0.55 + syn + m.profile.dropToLinkBias * 0.25;
    if (sc > bestScore) {
      bestScore = sc;
      bestWall = m;
    }
  }
  if (!bestWall) return false;

  const returnTarget: SimVec2 = {
    x: clamp(bestWall.x + dir * 0.085, 0.08, 0.92),
    y: clamp(
      carrier.y + (bestWall.y > carrier.y ? -0.06 : 0.06),
      0.10,
      0.90,
    ),
  };
  if (evaluateSpotClearance(returnTarget, defenders) < 0.14) return false;

  state.oneTwoWall = {
    active: true,
    isHome: carrier.isHome,
    passerIdx: carrier.slotIndex,
    wallIdx: bestWall.slotIndex,
    returnTargetX: returnTarget.x,
    returnTargetY: returnTarget.y,
    expiresAt: state.simTime + 2.4,
  };
  state.stats.passPatternCountsById.one_two_wall += 1;
  state.stats.passesAttempted += 1;
  if (carrier.isHome) {
    state.stats.passesBySlotHome[carrier.slotIndex] += 1;
    state.stats.holdTimeSumBySlotHome[carrier.slotIndex] += state.carrierHoldTimer;
    state.stats.holdTimeCountBySlotHome[carrier.slotIndex] += 1;
  } else {
    state.stats.passesBySlotAway[carrier.slotIndex] += 1;
  }
  state.lastPasserIsHome = carrier.isHome;
  state.lastPasserIdx = carrier.slotIndex;
  state.tacticalLabel = '삼자 연계';
  state.tacticalLabelTeamIsHome = carrier.isHome;

  launchBallFlight({
    state,
    flightType: 'ground_pass',
    fromX: carrier.x,
    fromY: carrier.y,
    toX: bestWall.x,
    toY: bestWall.y,
    targetTeamIsHome: carrier.isHome,
    targetIdx: bestWall.slotIndex,
    passerIsHome: carrier.isHome,
    passerIdx: carrier.slotIndex,
    speedOverride: 0.44,
    arcColor: PASS_PATTERN_CATALOG.one_two_wall.arcColor,
    passPattern: 'one_two_wall',
  });
  return true;
}

// ============================================================================
// Utility AI Carrier Decision Maker
// ============================================================================

// ============================================================================
// v12.35 Unified carrier behaviour: shoot / carry / take on / pass compete on one scale
// ============================================================================

/** A receiver chasing a pass runs at his own pace (no superhuman burst). */
export const PASS_RECEIVER_MAX_PURSUIT_BOOST = 1.06;
/** Runs in behind come in waves: ~1.7s of sprinting out of every ~3.7s per runner (staggered by slot). */
export const RUN_IN_BEHIND_CYCLE_TICKS = 220;
export const RUN_IN_BEHIND_ACTIVE_TICKS = 100;
/** A through ball is only played to a team-mate who is already running forward. */
export const THROUGH_BALL_MIN_RUN_SPEED = 0.05;
export const THROUGH_BALL_MIN_LANE_SAFETY = 0.48;
/** Runner may arrive at most this much later than the nearest defender (seconds). */
export const THROUGH_BALL_MIN_ARRIVAL_MARGIN = -0.04;
/** v12.42: extra head start (s) a lofted ball over the top needs on top of the arrival margin. */
export const OVER_TOP_EXTRA_ARRIVAL_MARGIN = 0.12;

/** v12.42: does the runner reach a ball played over the top clearly before the nearest outfield defender? */
export function isOverTopRaceWon(
  runner: Pick<PlayerAgentState, 'x' | 'y' | 'profile'>,
  toX: number,
  toY: number,
  defenders: readonly PlayerAgentState[],
): boolean {
  const runTime = Math.hypot(toX - runner.x, toY - runner.y) / Math.max(0.08, runner.profile.baseMaxSpeed);
  let defTime = 9;
  for (let di = 1; di < defenders.length; di += 1) {
    const dd = defenders[di];
    defTime = Math.min(defTime, Math.hypot(toX - dd.x, toY - dd.y) / Math.max(0.08, dd.profile.baseMaxSpeed));
  }
  return defTime - runTime >= THROUGH_BALL_MIN_ARRIVAL_MARGIN + OVER_TOP_EXTRA_ARRIVAL_MARGIN;
}
/** Long progressive carry (knock-on sprint) distance band and the open space it needs. */
export const PROGRESSIVE_CARRY_MIN_DIST = 0.18;
export const PROGRESSIVE_CARRY_MAX_DIST = 0.28;
export const PROGRESSIVE_CARRY_MIN_SPACE = 0.55;
export const PROGRESSIVE_CARRY_MIN_DELAY = 0.95;
export const PROGRESSIVE_CARRY_MAX_DELAY = 1.45;

type TendencyProfile = Pick<
  PlayerAgentState['profile'],
  | 'attrs'
  | 'playstyles'
  | 'subPosition'
  | 'assignedRole'
  | 'focalMode'
  | 'isFocalPoint'
  | 'shootBias'
  | 'dribbleBias'
  | 'carrierHoldMult'
  | 'liveConfidence'
>;

/**
 * How much of the goal the shooter can see: 1 = nobody in the way, 0 = an outfield body right on the
 * line of the shot. Only bodies within 0.2 ahead count (a far defender cannot stop the strike itself).
 */
export function evaluateShotSight(
  shooter: Pick<PlayerAgentState, 'x' | 'y'>,
  goalX: number,
  defenders: PlayerAgentState[],
): number {
  const dx = goalX - shooter.x;
  const dy = 0.5 - shooter.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-4) return 1;
  let sight = 1;
  for (let i = 1; i < defenders.length; i += 1) {
    const d = defenders[i];
    const along = ((d.x - shooter.x) * dx + (d.y - shooter.y) * dy) / len;
    if (along < 0.008 || along > Math.min(len, 0.2)) continue;
    const perp = Math.abs((d.x - shooter.x) * dy - (d.y - shooter.y) * dx) / len;
    sight = Math.min(sight, clamp(perp / 0.045, 0, 1));
  }
  return sight;
}

/**
 * v12.56 decisive strike: in the box, or at the D in front of it, with a clear sight of goal and a real
 * angle on it, a finisher hits it as soon as his feet are set - he does not carry it on to a "better"
 * spot while a defender gets back. Wide in the box (a tight angle) it stays a cut-back / a carry.
 */
export const DECISIVE_STRIKE_MIN_DEPTH = 0.805;
/** Short of the box only the D itself counts (the middle, ~8 m either side), and only with a man
 * goal-side stepping out to him (within this, m): the line is right in front of him, carrying it on
 * runs into it. A man chasing from behind, or empty grass ahead, and he runs it on into the box ... */
export const DECISIVE_STRIKE_D_MAX_LATERAL = 0.12;
export const DECISIVE_STRIKE_D_CLOSING_M = 6;
/** ... inside it up to ~15 m off the middle. */
export const DECISIVE_STRIKE_BOX_MAX_LATERAL = 0.22;
/** Nobody on the line of the shot (`evaluateShotSight`). */
export const DECISIVE_STRIKE_MIN_SIGHT = 0.8;
/** The goal mouth seen from the ball (degrees, the real 7.32 m between the posts). */
export const DECISIVE_STRIKE_MIN_ANGLE_DEG = 14;
/** Setting his feet (s): a cold finisher is ready in a moment, a raw one takes a beat longer. */
export const DECISIVE_STRIKE_SET_SEC_MIN = 0.14;
export const DECISIVE_STRIKE_SET_SEC_MAX = 0.42;
/** The arbiter's lift to a shot in that window (scaled by his finishing). */
export const DECISIVE_STRIKE_SCORE_BONUS = 0.24;
const GOAL_MOUTH_HALF_WIDTH_M = 3.66;

/** v12.56 the angle the goal mouth subtends from (x, y), in real degrees (metres, not pitch units). */
export function resolveGoalMouthAngleDeg(x: number, y: number, isHome: boolean): number {
  const dxM = Math.max(0.05, (isHome ? 1 - x : x) * PITCH_LENGTH_M);
  const latM = (y - 0.5) * PITCH_WIDTH_M;
  const a1 = Math.atan2(latM - GOAL_MOUTH_HALF_WIDTH_M, dxM);
  const a2 = Math.atan2(latM + GOAL_MOUTH_HALF_WIDTH_M, dxM);
  return (Math.abs(a2 - a1) * 180) / Math.PI;
}

/**
 * v12.56 a run at the ball stays 4% off the lines (no chasing a ball that is running out of play),
 * unless the ball comes to rest inside, nearer the line than that: then he goes all the way to it (a
 * ball that died a yard inside the touchline was left there, every chaser parked 2.7 m short of it).
 */
export function clampBallChaseTarget(
  v: number,
  ballV: number,
  inPlayMin: number,
  inPlayMax: number,
  restsInside: boolean,
): number {
  if (!restsInside) return clamp(v, 0.04, 0.96);
  return clamp(v, Math.min(0.04, Math.max(inPlayMin, ballV)), Math.max(0.96, Math.min(inPlayMax, ballV)));
}

/** v12.56 a ball on the grass that the grass stops before it is over a line (where it lies, if stopped). */
export function isLooseBallComingToRestInside(ball: { x: number; y: number; z: number; vx: number; vy: number }): boolean {
  if (ball.z > 0.05) return false;
  const s0 = meterSpeed(ball.vx, ball.vy);
  const d = s0 > 1e-6 ? rollStopDistance(s0) : 0;
  const restX = ball.x + (s0 > 1e-6 ? ((ball.vx * PITCH_LENGTH_M) / s0) * d : 0) / PITCH_LENGTH_M;
  const restY = ball.y + (s0 > 1e-6 ? ((ball.vy * PITCH_WIDTH_M) / s0) * d : 0) / PITCH_WIDTH_M;
  return restX >= 0 && restX <= 1 && restY >= 0 && restY <= 1;
}

function smoothRamp(edge0: number, edge1: number, v: number): number {
  const t = clamp((v - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * v12.57 0..1 how "on" the shot is - the continuous form of the v12.56 window (which was a hard gate:
 * box depth 0.805, 22% / 12% off the middle, sight 0.8, angle 14 degrees, all or nothing). Each input now
 * ramps in: depth into the box (the D only with a man stepping out to him), how central, the goal mouth
 * he sees (8 -> 22 degrees) and a clear line (sight 0.55 -> 0.95). The product is the appeal; it feeds
 * the arbiter's lift and the per-second strike chance of a live finish instead of a yes / no.
 */
export function resolveDecisiveStrikeAppeal(
  shooter: Pick<PlayerAgentState, 'x' | 'y'>,
  ball: { x: number; y: number },
  isHome: boolean,
  defenders: PlayerAgentState[],
  allowD = true,
): number {
  if (isZeroAngleShotSpot(ball.x, ball.y, isHome) || isZeroAngleShotSpot(shooter.x, shooter.y, isHome)) return 0;
  const depth = Math.min(getAttackDepth(isHome, shooter.x), getAttackDepth(isHome, ball.x));
  const boxEdge = 1 - PENALTY_BOX_DEPTH;
  const inBoxW = smoothRamp(boxEdge - 0.012, boxEdge + 0.012, depth);
  const lateral = Math.abs(ball.y - 0.5);
  const boxW = inBoxW * (1 - smoothRamp(DECISIVE_STRIKE_BOX_MAX_LATERAL - 0.06, DECISIVE_STRIKE_BOX_MAX_LATERAL + 0.05, lateral));
  let dW = 0;
  if (allowD && inBoxW < 1) {
    // short of the box: the D, centrally, with a man goal-side stepping out to him (the line is right
    // in front of him - carrying it on runs into it); a man chasing from behind, or empty grass ahead,
    // and he runs it on
    const reach = smoothRamp(DECISIVE_STRIKE_MIN_DEPTH - 0.03, DECISIVE_STRIKE_MIN_DEPTH + 0.01, depth);
    const central = 1 - smoothRamp(DECISIVE_STRIKE_D_MAX_LATERAL - 0.04, DECISIVE_STRIKE_D_MAX_LATERAL + 0.04, lateral);
    let closing = 0;
    if (reach > 0 && central > 0) {
      for (let i = 1; i < defenders.length; i += 1) {
        const d = defenders[i];
        if (d.sentOff) continue;
        if (getAttackDepth(isHome, d.x) < getAttackDepth(isHome, shooter.x)) continue;
        const gapM = meterDist(d.x - shooter.x, d.y - shooter.y);
        closing = Math.max(closing, 1 - smoothRamp(DECISIVE_STRIKE_D_CLOSING_M - 2, DECISIVE_STRIKE_D_CLOSING_M + 2.5, gapM));
      }
    }
    dW = (1 - inBoxW) * reach * central * closing;
  }
  const zoneW = Math.max(boxW, dW);
  if (zoneW <= 0.001) return 0;
  const angleW = smoothRamp(DECISIVE_STRIKE_ANGLE_RAMP_FROM_DEG, DECISIVE_STRIKE_ANGLE_RAMP_TO_DEG, resolveGoalMouthAngleDeg(ball.x, ball.y, isHome));
  if (angleW <= 0.001) return 0;
  const sightW = smoothRamp(0.55, 0.95, evaluateShotSight(shooter, atkX(isHome, 0.985), defenders));
  return clamp(zoneW * angleW * sightW, 0, 1);
}

/** v12.57 the angle ramp of the appeal (degrees): no pull at all below, full above. */
export const DECISIVE_STRIKE_ANGLE_RAMP_FROM_DEG = 8;
export const DECISIVE_STRIKE_ANGLE_RAMP_TO_DEG = 22;

/** v12.56 is the shot on (v12.57: a reading of the appeal - half or more; the decisions use the appeal). */
export function isDecisiveStrikeWindow(
  shooter: Pick<PlayerAgentState, 'x' | 'y'>,
  ball: { x: number; y: number },
  isHome: boolean,
  defenders: PlayerAgentState[],
  allowD = true,
): boolean {
  return resolveDecisiveStrikeAppeal(shooter, ball, isHome, defenders, allowD) >= 0.5;
}

/**
 * v12.57 0..1 how far his feet are set: ramps in over his set time (a cold finisher's 0.14 s, a raw
 * one's 0.42 s) instead of a switch at that instant.
 */
export function resolveDecisiveStrikeReadiness(heldSec: number, sho: number, composureNorm = 0.5): number {
  const setSec = resolveDecisiveStrikeSetSec(sho, composureNorm);
  return smoothRamp(setSec * 0.35, setSec * 1.15, heldSec);
}

/**
 * v12.57 his temperament at the strike, ~0.35..1.25: a natural finisher (role, playstyle, the shoot
 * tendency) and finishing lean to hitting it; composure keeps a raw one from snatching at it.
 */
export function resolveStrikeTemperament(p: TendencyProfile & { attrs: { sho: number } }, composureNorm = 0.5): number {
  const tendency = clamp((resolveCarrierShootTendency(p) - 0.45) / 1.1, 0, 1);
  const shoN = clamp((p.attrs.sho - 60) / 34, 0, 1);
  return clamp(0.35 + tendency * 0.5 + shoN * 0.3 + (clamp(composureNorm, 0, 1) - 0.5) * 0.2, 0.3, 1.25);
}

/** v12.57 a live finish: strike chances per second at full appeal, readiness and temperament ... */
export const DECISIVE_STRIKE_HAZARD_PER_SEC = 7.5;
/** ... and the lay-off weighed against it (per second, at a clearly better-placed free team-mate). */
export const DECISIVE_LAYOFF_HAZARD_PER_SEC = 4.5;

/**
 * v12.57 0..1 how much better a free team-mate's chance is than the shooter's own: the best estimated
 * xG among team-mates ahead of / level with the ball, free of a marker and within a short pass, against
 * the shooter's. 0 when nobody is better placed.
 */
export function resolveBetterPlacedMate01(
  shooter: PlayerAgentState,
  isHome: boolean,
  teammates: readonly PlayerAgentState[],
  defenders: readonly PlayerAgentState[],
  selfXg: number,
): number {
  const myDepth = getAttackDepth(isHome, shooter.x);
  let best = 0;
  for (const m of teammates) {
    if (m === shooter || m.slotIndex === 0 || m.sentOff) continue;
    const depth = getAttackDepth(isHome, m.x);
    if (depth < myDepth - 0.03 || depth < 0.78) continue;
    const passM = meterDist(m.x - shooter.x, m.y - shooter.y);
    if (passM < 3 || passM > 24) continue;
    let markM = Infinity;
    for (let i = 1; i < defenders.length; i += 1) {
      const d = defenders[i];
      if (d.sentOff) continue;
      markM = Math.min(markM, meterDist(d.x - m.x, d.y - m.y));
    }
    const freeW = smoothRamp(1.5, 4.5, markM);
    if (freeW <= 0) continue;
    // the ball has to get there: a man in the lane between them takes it away
    let laneW = 1;
    for (let i = 1; i < defenders.length; i += 1) {
      const d = defenders[i];
      if (d.sentOff) continue;
      const along = ((d.x - shooter.x) * (m.x - shooter.x) * PITCH_LENGTH_M * PITCH_LENGTH_M + (d.y - shooter.y) * (m.y - shooter.y) * PITCH_WIDTH_M * PITCH_WIDTH_M) / Math.max(1e-6, passM * passM);
      if (along <= 0.05 || along >= 0.95) continue;
      const px = shooter.x + (m.x - shooter.x) * along;
      const py = shooter.y + (m.y - shooter.y) * along;
      laneW = Math.min(laneW, smoothRamp(0.6, 2.2, meterDist(d.x - px, d.y - py)));
    }
    // v12.82.0 the team's finishing focal point is looked for a little more (he is still free and on)
    const mateXg = estimateLiveShotXg({ isHome, x: m.x, y: m.y }) * resolveLiveFinalBallFocalPref(m.profile);
    best = Math.max(best, (mateXg * freeW * laneW - selfXg) / 0.22);
  }
  return clamp(best, 0, 1);
}

/** v12.56 how long a finisher takes to set his feet for it (s): finishing and composure. */
export function resolveDecisiveStrikeSetSec(sho: number, composureNorm = 0.5): number {
  const skill = clamp((sho - 60) / 34, 0, 1) * 0.75 + clamp(composureNorm, 0, 1) * 0.25;
  return lerp(DECISIVE_STRIKE_SET_SEC_MAX, DECISIVE_STRIKE_SET_SEC_MIN, skill);
}

/** How readily this player shoots when the goal opens (role / playstyle / focal point / sho). */
export function resolveCarrierShootTendency(p: TendencyProfile): number {
  let t = 0.55 + p.shootBias * 0.9;
  if (p.assignedRole === 'line_breaker_st' || p.assignedRole === 'inside_forward') t += 0.25;
  if (p.assignedRole === 'shadow_striker') t += 0.22;
  if (p.assignedRole === 'target_man') t += 0.12;
  if (p.playstyles.includes('poacher') || p.playstyles.includes('complete_forward')) t += 0.25;
  if (p.playstyles.includes('inverted_winger')) t += 0.18;
  if ((p.assignedRole === 'mezzala' || p.playstyles.includes('playmaker_10')) && p.attrs.sho >= 78) t += 0.18;
  if (p.isFocalPoint && p.focalMode === 'finish') t += 0.28;
  if (p.assignedRole === 'regista' || p.assignedRole === 'ball_winner_anchor') t -= 0.5;
  if (p.assignedRole === 'covering_stopper' || p.subPosition === 'CB') t -= 0.3;
  // v12.79 a player on a high pulls the trigger a touch sooner, one who has just missed thinks twice
  t += (p.liveConfidence ?? 0) * LIVE_CONFIDENCE_SHOOT_LEAN;
  return clamp(t, 0.1, 2.2);
}

/** How readily this player drives the ball forward into open grass. */
export function resolveCarrierCarryTendency(p: TendencyProfile): number {
  let t = 0.8 + p.dribbleBias * 0.35;
  if (p.assignedRole === 'overlapping_wb' || p.assignedRole === 'touchline_winger') t += 0.45;
  if (p.assignedRole === 'inside_forward' || p.assignedRole === 'ball_playing_cb') t += 0.25;
  if (p.playstyles.includes('attacking_wingback') || p.playstyles.includes('classic_winger')) t += 0.35;
  if (p.playstyles.includes('inverted_winger') || p.playstyles.includes('box_to_box')) t += 0.28;
  if (p.playstyles.includes('ball_playing_cb')) t += 0.12;
  if (
    p.subPosition === 'LB' ||
    p.subPosition === 'RB' ||
    p.subPosition === 'LWB' ||
    p.subPosition === 'RWB' ||
    p.subPosition === 'LW' ||
    p.subPosition === 'RW' ||
    p.subPosition === 'LM' ||
    p.subPosition === 'RM'
  ) {
    t += 0.15;
  }
  if (p.assignedRole === 'regista' || p.assignedRole === 'ball_winner_anchor') t -= 0.4;
  if (p.assignedRole === 'target_man' || p.playstyles.includes('poacher')) t -= 0.3;
  if (p.carrierHoldMult > 1.05) t -= 0.15;
  return clamp(t, 0.15, 2.2);
}

/** How readily this player takes his marker on 1v1 (v12.76: lives with the individual licence). */
export { resolveCarrierTakeOnTendency };

/** How strongly this player (under this doctrine) prefers to move the ball by passing. */
export function resolveCarrierPassTendency(
  p: TendencyProfile,
  doctrine: Pick<TeamTacticalDoctrine, 'buildUpPatience' | 'attackUrgency' | 'tactic'>,
): number {
  let t = 0.44 + doctrine.buildUpPatience * 0.22 + Math.max(0, (p.attrs.pas - 70) / 30) * 0.12;
  if (p.assignedRole === 'regista' || p.assignedRole === 'ball_winner_anchor') t += 0.3;
  if (p.assignedRole === 'free_roam_10' || p.playstyles.includes('deep_playmaker')) t += 0.12;
  if (p.isFocalPoint && p.focalMode === 'playmaking') t += 0.18;
  if (doctrine.tactic === 'possession') t += 0.1;
  t -= doctrine.attackUrgency * 0.1;
  // v12.79 a shaken player gives it simple sooner
  t -= (p.liveConfidence ?? 0) * LIVE_CONFIDENCE_PASS_LEAN;
  return clamp(t, 0.3, 1.4);
}

// ----------------------------------------------------------------------------
// v12.82.0 the tactical choices on the pitch: the width style, the 1v1 and the finishing focal point
// ----------------------------------------------------------------------------

/** v12.82.0 share of the way (per style level, -2..+2) a wide man in shape moves toward his width lane. */
export const STYLE_WIDTH_TARGET_PULL_PER_LEVEL = 0.26;

/**
 * v12.82.0 a wide man's target in shape under the team width style: wide (+) pulls a winger toward the
 * touchline (a full-back toward his wide lane), narrow (-) brings him in off it to the half-space edge.
 * Lateral only, never past the lane it pulls to; anyone else (and a zero shift) keeps his target.
 */
export function resolveStyleWidthTargetY(y: number, subPosition: string, styleWidth: number): number {
  const level = clamp(styleWidth, -2, 2);
  if (level === 0) return y;
  const fullBack = subPosition === 'LB' || subPosition === 'RB' || subPosition === 'LWB' || subPosition === 'RWB';
  const winger = subPosition === 'LW' || subPosition === 'RW' || subPosition === 'LM' || subPosition === 'RM';
  if (!fullBack && !winger) return y;
  const off = Math.abs(y - 0.5);
  const side = y < 0.5 ? -1 : 1;
  const pull = Math.min(1, STYLE_WIDTH_TARGET_PULL_PER_LEVEL * Math.abs(level));
  // lanes as distance from the centre line: touchline lane (wide) / inside edge (narrow)
  const laneOff = level > 0 ? (fullBack ? 0.4 : 0.43) : fullBack ? 0.26 : 0.2;
  if (level > 0 ? off >= laneOff : off <= laneOff) return y;
  return 0.5 + side * lerp(off, laneOff, pull);
}

/** v12.82.0 take-on score bonus of the 1v1 focal point isolated out wide (no cover behind his man). */
export const FOCAL_ISO_TAKE_ON_BONUS = 0.22;

export function resolveFocalIsoTakeOnBonus(
  profile: Pick<PlayerAgentState['profile'], 'isFocalPoint' | 'focalMode'>,
  y: number,
  covered: boolean,
): number {
  if (!profile.isFocalPoint || profile.focalMode !== 'iso_crack' || covered) return 0;
  return Math.abs(y - 0.5) > 0.12 ? FOCAL_ISO_TAKE_ON_BONUS : 0;
}

/** v12.82.0 the finishing focal point's box run: the pocket lanes he picks between (y), at this depth ... */
export const FOCAL_FINISH_POCKET_LANES: readonly number[] = [0.38, 0.44, 0.5, 0.56, 0.62];
export const FOCAL_FINISH_POCKET_DEPTH = 0.85;
/** ... and how far toward it his target is pulled. */
export const FOCAL_FINISH_POCKET_PULL = 0.4;

/** v12.82.0 the most open pocket lane in the box for the finishing focal point's run (centre on a tie). */
export function pickFocalFinishPocketY(isHome: boolean, defenders: PlayerAgentState[]): number {
  let bestY = 0.5;
  let best = -Infinity;
  for (const y of FOCAL_FINISH_POCKET_LANES) {
    const v = evaluateSpotClearance({ x: atkX(isHome, FOCAL_FINISH_POCKET_DEPTH), y }, defenders) - Math.abs(y - 0.5) * 0.2;
    if (v > best) {
      best = v;
      bestY = y;
    }
  }
  return bestY;
}

/** v12.82.0 extra look across (added to the look chance) when the side has a finishing focal point. */
export const FOCAL_FINISH_EXTRA_PASS_LOOK = 0.3;
/** v12.82.0 how much more the extra pass to the finishing focal point reads as worth (choice only). */
export const FOCAL_FINISH_EXTRA_PASS_VALUE = 1.15;

/** v12.82.0 slot of the side's finishing focal point (not the carrier himself), or -1. */
export function findFocalFinisherIdx(teammates: readonly PlayerAgentState[], carrierSlot: number): number {
  for (let j = 1; j < teammates.length; j += 1) {
    if (j === carrierSlot) continue;
    const m = teammates[j];
    if (!m.sentOff && m.profile.isFocalPoint && m.profile.focalMode === 'finish') return j;
  }
  return -1;
}

// ----------------------------------------------------------------------------
// v12.54 the extra pass / faked-shot cut-back
// ----------------------------------------------------------------------------

/** The shot is given up for a team-mate only this deep (the box and its edge). */
export const EXTRA_PASS_MIN_DEPTH = 0.78;
/** The team-mate's chance (xG x completion) must beat his own by this ratio (less for the unselfish). */
export const EXTRA_PASS_XG_EDGE = 1.3;
export const EXTRA_PASS_MIN_PCOMP = 0.72;
/** A defender this close to his shooting line in front of him is sold the shot first (faked shot). */
export const FAKED_SHOT_BLOCK_DIST = 0.045;
/** The faked swing takes this long before the cut-back is played (s). */
export const FAKED_SHOT_HOLD_SEC = 0.2;
/** The man sold the dummy is frozen this long (s). */
export const FAKED_SHOT_FREEZE_SEC = 0.45;

/** 0..1 how unselfish he is in front of goal: football IQ, passing, the side's chemistry and its style. */
export function resolveExtraPassAltruism(
  carrier: Pick<PlayerAgentState, 'profile'>,
  doctrine: Pick<TeamTacticalDoctrine, 'teamChemistry'>,
  accent: number,
): number {
  const iq = resolveAgentFootballIq(carrier.profile);
  const raw = (iq * 0.45 + carrier.profile.attrs.pas * 0.35 + doctrine.teamChemistry * 0.2 - 62) / 26;
  return clamp(raw, 0, 1) * clamp(accent, 0, 1);
}

/**
 * v12.54 in the box with the shot on, a sharp, unselfish player looks across first: a free team-mate in a
 * clearly better spot (his xG x the chance the ball gets there beats the shot) gets the ball instead.
 * With a defender in the shooting line close in front, the shot is sold first (faked shot) and the
 * cut-back follows. Deterministic (a hash of the moment, no RNG drawn).
 */
function planCarrierExtraPass(
  state: PitchSimState,
  carrier: PlayerAgentState,
  isHome: boolean,
  ownXg: number,
  teammates: PlayerAgentState[],
  defenders: PlayerAgentState[],
  atkDoctrine: TeamTacticalDoctrine,
  defDoctrine: TeamTacticalDoctrine,
): { mateIdx: number; blockerIdx: number } | null {
  if (getAttackDepth(isHome, carrier.x) < EXTRA_PASS_MIN_DEPTH) return null;
  const identity = resolveTacticIdentityProfile(atkDoctrine, readTeamGear(state, isHome));
  const altruism = resolveExtraPassAltruism(carrier, atkDoctrine, identity.firstTime.extraPass);
  // v12.82.0 the finishing focal point: whoever has it in there looks across for him first
  const focalFinisherIdx = findFocalFinisherIdx(teammates, carrier.slotIndex);
  const focalLook = focalFinisherIdx > 0 ? FOCAL_FINISH_EXTRA_PASS_LOOK : 0;
  if (altruism <= 0.05 && focalLook === 0) return null;
  const roll = hashUnit(
    `xp|${state.homeTeamId}|${state.awayTeamId}|${state.ball.touchSeq ?? 0}|${carrier.slotIndex}|${isHome ? 1 : 0}`,
  );
  // v12.78 the finishing order: a side that works it in looks across more and settles for a smaller
  // edge; an early-shooting side hits it unless the man across is clearly better placed
  const finishingOrder = atkDoctrine.styleShift?.finishing ?? 0;
  if (roll >= 0.25 + altruism * 0.7 - finishingOrder * STYLE_FINISHING_EXTRA_PASS_LOOK + focalLook) return null;
  const lineX = computeOffsideLineX(defenders, carrier.x, isHome);
  let bestIdx = -1;
  let bestVal =
    ownXg * (EXTRA_PASS_XG_EDGE + finishingOrder * STYLE_FINISHING_EXTRA_PASS_EDGE - altruism * 0.25) + 0.015;
  for (let j = 1; j < teammates.length; j += 1) {
    if (j === carrier.slotIndex) continue;
    const m = teammates[j];
    if (m.sentOff) continue;
    if (getAttackDepth(isHome, m.x) < MIN_OPEN_PLAY_SHOT_DEPTH + 0.05) continue;
    if (isInOffsidePosition(m.x, lineX, isHome)) continue;
    if (isZeroAngleShotSpot(m.x, m.y, isHome)) continue;
    const d = Math.hypot(m.x - carrier.x, m.y - carrier.y);
    if (d < 0.04 || d > 0.22) continue;
    const clear = evaluateSpotClearance(m, defenders);
    if (clear < 0.1) continue;
    const lane = evaluatePassLaneSafety({ x: carrier.x, y: carrier.y }, { x: m.x, y: m.y }, defenders, defDoctrine, false);
    if (lane < 0.5) continue;
    const path = evaluatePassPathInterception({
      fromX: carrier.x,
      fromY: carrier.y,
      toX: m.x,
      toY: m.y,
      flightType: 'ground_pass',
      defenders,
      receiver: m,
    });
    if (path.cutU !== null) continue;
    const pComp = clamp(0.55 + lane * 0.4, 0, 0.97);
    if (pComp < EXTRA_PASS_MIN_PCOMP) continue;
    const xg = evaluateShotEpv({
      isHome,
      x: m.x,
      y: m.y,
      sho: m.profile.attrs.sho,
      sight: evaluateShotSight(m, atkX(isHome, 0.985), defenders),
      pressure01: resolveCarrierPressure01(Math.max(0.02, clear * 0.5)),
      composureNorm: 0.6,
      iqNorm: 0.6,
    }).xg;
    // he is the one the side plays for: a ball to him reads as worth more (who gets it, not how well he hits it)
    const val = xg * pComp * (j === focalFinisherIdx ? FOCAL_FINISH_EXTRA_PASS_VALUE : 1);
    if (val > bestVal) {
      bestVal = val;
      bestIdx = j;
    }
  }
  if (bestIdx < 0) return null;
  // the man in his shooting line close in front is sold the shot first
  const gx = atkX(isHome, 0.985);
  let blockerIdx = -1;
  for (let o = 1; o < defenders.length; o += 1) {
    const od = defenders[o];
    if (od.sentOff) continue;
    const seg = pointToSegmentDistance(od.x, od.y, carrier.x, carrier.y, gx, 0.5);
    if (seg.dist <= FAKED_SHOT_BLOCK_DIST && seg.proj > 0 && seg.proj < 0.4) {
      blockerIdx = o;
      break;
    }
  }
  if (blockerIdx > 0 && carrier.profile.attrs.dri < 68) blockerIdx = -1;
  return { mateIdx: bestIdx, blockerIdx };
}

/** v12.54 plays the extra pass / the cut-back after a faked shot (a ground ball into his feet). */
function playCarrierExtraPass(state: PitchSimState, carrier: PlayerAgentState, isHome: boolean, mate: PlayerAgentState, faked: boolean): void {
  const toX = clamp(mate.x + mate.vx * 0.15, 0.05, 0.95);
  const toY = clamp(mate.y + mate.vy * 0.15, 0.05, 0.95);
  state.stats.passesAttempted += 1;
  recordProgressivePassXt(state, isHome, carrier.x, carrier.y, toX, toY);
  state.lastPasserIsHome = isHome;
  state.lastPasserIdx = carrier.slotIndex;
  state.carrierHoldTimer = 0;
  state.carrierDecisionDelay = 0.3;
  carrier.lastActionId = 'uni_pass';
  carrier.postPassMoveTimer = Math.max(carrier.postPassMoveTimer ?? 0, 0.9);
  launchBallFlight({
    state,
    flightType: 'ground_pass',
    fromX: carrier.x,
    fromY: carrier.y,
    toX,
    toY,
    targetTeamIsHome: isHome,
    targetIdx: mate.slotIndex,
    passerIsHome: isHome,
    passerIdx: carrier.slotIndex,
    speedOverride: 0.46,
    passPattern: 'cutback_and_early_cross',
  });
  if (!faked) setAgentPose(carrier, 'no_look_disguise_pass', 0.35, 'none');
  const tps = isHome ? state.stats.teamplayHome : state.stats.teamplayAway;
  if (tps) {
    tps.extraPasses += 1;
    if (faked) tps.fakedShotCutbacks += 1;
  }
  state.stats.extraPasses = (state.stats.extraPasses ?? 0) + 1;
  if (faked) state.stats.fakedShotCutbacks = (state.stats.fakedShotCutbacks ?? 0) + 1;
}

/**
 * v12.54 the moment he would shoot: the extra pass to a free team-mate in a better spot, or the faked
 * shot that sells the man in front of him before the cut-back. true = the shot was not taken.
 */
function tryCarrierExtraPass(
  state: PitchSimState,
  carrier: PlayerAgentState,
  isHome: boolean,
  ownXg: number,
  teammates: PlayerAgentState[],
  defenders: PlayerAgentState[],
  atkDoctrine: TeamTacticalDoctrine,
  defDoctrine: TeamTacticalDoctrine,
): boolean {
  const extra = planCarrierExtraPass(state, carrier, isHome, ownXg, teammates, defenders, atkDoctrine, defDoctrine);
  if (!extra) return false;
  const mate = teammates[extra.mateIdx];
  if (extra.blockerIdx > 0) {
    const blocker = defenders[extra.blockerIdx];
    setAgentPose(carrier, 'faked_shot_cutback', 0.43, 'none');
    blocker.wrongFootedTimer = Math.max(blocker.wrongFootedTimer, FAKED_SHOT_FREEZE_SEC);
    state.fakedShotCut = { isHome, carrierIdx: carrier.slotIndex, mateIdx: extra.mateIdx, at: state.simTime };
    carrier.lastActionId = 'faked_shot';
    state.carrierHoldTimer = 0;
    state.boxStallTimer = 0;
    state.carrierDecisionDelay = FAKED_SHOT_HOLD_SEC;
    return true;
  }
  playCarrierExtraPass(state, carrier, isHome, mate, false);
  return true;
}

/** v12.54 the cut-back after the faked shot: the swing was sold, now the ball goes across. */
function consumeFakedShotCut(
  state: PitchSimState,
  carrier: PlayerAgentState,
  isHome: boolean,
  teammates: PlayerAgentState[],
  defenders: PlayerAgentState[],
): boolean {
  const fsc = state.fakedShotCut;
  if (!fsc) return false;
  state.fakedShotCut = null;
  const mate = teammates[fsc.mateIdx];
  if (
    fsc.isHome !== isHome ||
    fsc.carrierIdx !== carrier.slotIndex ||
    state.simTime - fsc.at > 1.0 ||
    !mate ||
    mate.sentOff ||
    isInOffsidePosition(mate.x, computeOffsideLineX(defenders, carrier.x, isHome), isHome)
  ) {
    return false;
  }
  playCarrierExtraPass(state, carrier, isHome, mate, true);
  return true;
}

// ----------------------------------------------------------------------------
// v12.54 give-and-go spin (the one-two round the marker)
// ----------------------------------------------------------------------------

/** His marker must be this close (m) when he lays the ball off. */
export const GIVE_AND_GO_MARKER_MAX_M = 5;
/** The lay-off is short (m) - a wall pass, not a switch. */
export const GIVE_AND_GO_PASS_MAX_M = 20;
/** He attacks the space this far (normalized) behind the marker. */
export const GIVE_AND_GO_BEHIND = 0.075;
export const GIVE_AND_GO_RUN_SEC = 1.5;

/**
 * v12.54 a passer whose marker stands goal-side and tight spins off him after a short lay-off and runs
 * into the space behind him (the wall's return ball). Decided by his football IQ, the receiver's touch
 * and the side's give-and-go accent - deterministic (a hash of the moment).
 */
export function planGiveAndGoSpin(
  state: PitchSimState,
  carrier: PlayerAgentState,
  receiver: PlayerAgentState,
  isHome: boolean,
  defenders: PlayerAgentState[],
  accent: number,
): { x: number; y: number } | null {
  if (accent <= 0) return null;
  const passM = meterDist(receiver.x - carrier.x, receiver.y - carrier.y);
  if (passM > GIVE_AND_GO_PASS_MAX_M || passM < 4) return null;
  const cDepth = getAttackDepth(isHome, carrier.x);
  if (cDepth < 0.35 || cDepth > 0.9) return null;
  let marker: PlayerAgentState | null = null;
  let bestM = GIVE_AND_GO_MARKER_MAX_M;
  for (let o = 1; o < defenders.length; o += 1) {
    const od = defenders[o];
    if (od.sentOff) continue;
    const m = meterDist(od.x - carrier.x, od.y - carrier.y);
    if (m >= bestM) continue;
    if (getAttackDepth(isHome, od.x) < cDepth - 0.012) continue;
    bestM = m;
    marker = od;
  }
  if (!marker) return null;
  const iq = resolveAgentFootballIq(carrier.profile);
  const skill = clamp((iq * 0.55 + receiver.profile.attrs.pas * 0.25 + resolveAttrPac(carrier.profile.attrs) * 0.2 - 58) / 30, 0, 1);
  const roll = hashUnit(`gg|${state.homeTeamId}|${state.awayTeamId}|${state.ball.touchSeq ?? 0}|${carrier.slotIndex}|${isHome ? 1 : 0}`);
  if (roll >= skill * accent * 0.85) return null;
  // the side of the marker away from the receiver stays free of his body; behind him, toward goal
  const dirX = isHome ? 1 : -1;
  const side = marker.y >= receiver.y ? 1 : -1;
  const x = clamp(marker.x + dirX * GIVE_AND_GO_BEHIND, 0.06, 0.94);
  const y = clamp(marker.y + side * 0.035, 0.07, 0.93);
  return { x, y };
}

export function executeCarrierUtilityDecision(
  state: PitchSimState,
  recordLiveShot: RecordLiveShotFn,
) {
  const isHome = state.possessionIsHome;
  const teammates = isHome ? state.homeAgents : state.awayAgents;
  const defenders = isHome ? state.awayAgents : state.homeAgents;
  const atkDoctrine = isHome ? state.homeDoctrine : state.awayDoctrine;
  const defDoctrine = isHome ? state.awayDoctrine : state.homeDoctrine;
  const carrierIdx = state.ball.ownerIdx;
  if (carrierIdx === null) return;
  const carrier = teammates[carrierIdx];
  if (!carrier) return;
  // v12.37: nothing is decided before the kick-off pass has been played
  if (isKickoffHoldActive(state)) return;
  const sideIdx = isHome ? 0 : 1;
  state.stats.carrierDecisionsBySide[sideIdx] += 1;
  // v12.37 clear_danger has priority over everything: deep in the own half with a man on him the
  // ball is played safe or cleared, never shielded, never dribbled
  if (tryClearDanger(state)) {
    state.oneTwoWall.active = false;
    return;
  }

  const dir = isHome ? 1 : -1;
  const carrierDepth = Math.max(
    getAttackDepth(isHome, carrier.x),
    getAttackDepth(isHome, state.ball.x),
  );
  const oppBacklineX = getDefensiveBacklineX(defenders, !isHome);
  // v12.42 Law 11: the line a pass from here is judged on (a team-mate beyond it is flagged)
  const passOffsideLineX = computeOffsideLineX(defenders, state.ball.x, isHome);
  const clutchGamble = resolveClutchGamble(atkDoctrine.attackUrgency);
  const protectingLead = atkDoctrine.protectUrgency >= PROTECT_LEAD_URGENCY;
  const clutchAce = clutchGamble > 0 && isClutchAce(carrier.profile);

  // 1a) Complete active 2-on-1 Wall Pass (one_two_wall) if we are the wall!
  if (
    state.oneTwoWall.active &&
    state.oneTwoWall.isHome === isHome &&
    state.oneTwoWall.wallIdx === carrierIdx
  ) {
    const runner = teammates[state.oneTwoWall.passerIdx];
    state.oneTwoWall.active = false;
    if (runner) {
      let leadX = clamp(
        lerp(runner.x + runner.vx * 0.25, state.oneTwoWall.returnTargetX, 0.55),
        0.07,
        0.93,
      );
      const leadY = clamp(state.oneTwoWall.returnTargetY, 0.08, 0.92);
      if (carrierDepth >= FINAL_THIRD_MIN_DEPTH) {
        const minD = Math.max(
          carrierDepth >= BOX_ZONE_MIN_DEPTH ? 0.52 : 0.50,
          carrierDepth - (carrierDepth >= BOX_ZONE_MIN_DEPTH ? MAX_BOX_BACKPASS_DIST : MAX_FINAL_THIRD_BACKPASS_DIST),
        );
        if (getAttackDepth(isHome, leadX) < minD) {
          leadX = atkX(isHome, minD);
        }
      }
      state.stats.oneTwoWallCompleted += 1;
      state.stats.passesAttempted += 1;
      recordProgressivePassXt(state, isHome, carrier.x, carrier.y, leadX, leadY);
      state.lastPasserIsHome = isHome;
      state.lastPasserIdx = carrierIdx;
      state.tacticalLabel = '삼자 연계';
      state.tacticalLabelTeamIsHome = isHome;
      launchBallFlight({
        state,
        // v12.38: a return ball longer than ~35m is lofted over the top, never rolled
        flightType: resolveOpenPlayThroughBallFlight(
          Math.hypot(leadX - state.ball.x, leadY - state.ball.y),
        ),
        fromX: carrier.x,
        fromY: carrier.y,
        toX: leadX,
        toY: leadY,
        targetTeamIsHome: isHome,
        targetIdx: runner.slotIndex,
        passerIsHome: isHome,
        passerIdx: carrierIdx,
        speedOverride: 0.48,
        arcColor: '#34d399',
        passPattern: 'one_two_wall',
      });
      return;
    }
  }

  // 1b) If we are B inside an active Third-Man Run, release through-ball to C!
  if (
    state.thirdMan &&
    state.thirdMan.active &&
    state.thirdMan.teamIsHome === isHome &&
    state.thirdMan.bIdx === carrierIdx &&
    state.thirdMan.stage === 'b_hold'
  ) {
    const runner = teammates[state.thirdMan.cIdx];
    const blendedX = lerp(runner.x + runner.vx * 0.45, state.thirdMan.runTarget.x, 0.55);
    const blendedY = lerp(runner.y + runner.vy * 0.45, state.thirdMan.runTarget.y, 0.45);
    let leadX = clamp(blendedX + dir * 0.035, 0.08, 0.92);
    let leadY = clamp(blendedY, 0.08, 0.92);
    if (carrierDepth >= FINAL_THIRD_MIN_DEPTH) {
      const minDepth = Math.max(
        carrierDepth >= BOX_ZONE_MIN_DEPTH ? 0.52 : 0.50,
        carrierDepth -
          (carrierDepth >= BOX_ZONE_MIN_DEPTH
            ? MAX_BOX_BACKPASS_DIST
            : MAX_FINAL_THIRD_BACKPASS_DIST),
      );
      if (getAttackDepth(isHome, leadX) < minDepth) {
        leadX = isHome ? minDepth : 1 - minDepth;
      }
    }
    const releaseRaw = resolveOpenPlayThroughBallFlight(
      Math.hypot(leadX - state.ball.x, leadY - state.ball.y),
    );
    // v12.42: C has to stay onside until the release, so he starts level with the line - a ball over
    // the top is only on when he really wins the race to it; otherwise B drops the move and plays on
    if (releaseRaw === 'long_switch' && !isOverTopRaceWon(runner, leadX, leadY, defenders)) {
      state.thirdMan = null;
      state.stats.overTopReleasesDropped = (state.stats.overTopReleasesDropped ?? 0) + 1;
    } else {
      state.thirdMan.stage = 'b_to_c';
      state.tacticalLabel = '하프스페이스 침투';
      state.tacticalLabelTeamIsHome = isHome;
      state.stats.passesAttempted += 1;
      // v12.38: only a rolled ball (<= MAX_THROUGH_BALL_DIST) is a through ball; a longer one is lofted
      // v12.39: and only to a runner who has really set off - a C still standing gets it into feet
      const runnerLive = runner.vx * dir > THROUGH_BALL_MIN_RUN_SPEED;
      const releaseFlight = releaseRaw === 'through_ball' && !runnerLive ? 'ground_pass' : releaseRaw;
      // v12.53 ... and into feet means into his feet, not into the space he has not run into yet
      if (releaseFlight !== releaseRaw) {
        leadX = clamp(runner.x + runner.vx * 0.12, 0.06, 0.94);
        leadY = clamp(runner.y + runner.vy * 0.12, 0.08, 0.92);
      }
      if (releaseFlight === 'through_ball') {
        state.stats.passPatternCountsById.through_ball_lead += 1;
        state.stats.throughBallsAttempted += 1;
        state.stats.throughBallsToLiveRuns += 1;
      }
      recordProgressivePassXt(state, isHome, carrier.x, carrier.y, leadX, leadY);
      state.lastPasserIsHome = isHome;
      state.lastPasserIdx = carrierIdx;

      launchBallFlight({
        state,
        flightType: releaseFlight,
        fromX: carrier.x,
        fromY: carrier.y,
        toX: leadX,
        toY: leadY,
        targetTeamIsHome: isHome,
        targetIdx: runner.slotIndex,
        passerIsHome: isHome,
        passerIdx: carrierIdx,
        speedOverride: 0.45 + ((carrier.profile.attrs.pas - 75) / 100) * 0.12,
        arcColor: releaseFlight === 'through_ball' ? '#34d399' : '#38bdf8',
        passPattern: releaseFlight === 'through_ball' ? 'through_ball_lead' : null,
      });
      return;
    }
  }

  // ── v12.39 EPV arbitration ─────────────────────────────────────────────────────────────
  // Every action is valued as P(success) * V_next - (1 - P) * C_turn (pitchEpvDecision.ts). The best
  // shot, the best of 3 carry corridors, a 1v1 take-on and the best pass compete on that one scale
  // (softmax temperature from football IQ, composure and pressure); the pass itself is then drawn
  // from every pass option on the same scale. Pass patterns can only claim a decision a pass won.
  const prof = carrier.profile;
  const sockets = resolveAgentDecisionSockets(carrier, atkDoctrine.composure, state.isBigMatch);
  // v12.42.1 the passer judges the line on the picture of his last look up: a runner who has gone a beat
  // early since then still looks onside to him (a sharp passer scans later, so less slips past him)
  const scanLagSec = resolvePasserScanLagSec(sockets.iqNorm);
  const seenOffsideLineX = computeOffsideLineX(
    defenders.map((d) => ({ x: d.x - d.vx * scanLagSec, y: d.y })),
    state.ball.x,
    isHome,
  );
  let nearDef: PlayerAgentState | null = null;
  let nearDefDist = 1.0;
  for (let i = 1; i < defenders.length; i += 1) {
    const d = Math.hypot(defenders[i].x - carrier.x, defenders[i].y - carrier.y);
    if (d < nearDefDist) {
      nearDefDist = d;
      nearDef = defenders[i];
    }
  }
  const pressure01 = resolveCarrierPressure01(nearDefDist);
  const heavyPress = nearDefDist < 0.075;
  const urgency = atkDoctrine.attackUrgency;
  const inBoxZone = carrierDepth >= BOX_ZONE_MIN_DEPTH;
  const inFinalThird = carrierDepth >= FINAL_THIRD_MIN_DEPTH && !inBoxZone;
  const transitionOn = state.transitionTimer > 0 && state.transitionTeamIsHome === isHome;
  const decisionTemp = resolveDecisionTemperature({
    iqNorm: sockets.iqNorm,
    composureNorm: sockets.composureNorm,
    pressure01,
    clutch: clutchGamble,
  });
  // The keeper, a frozen La Pausa and a live third-man move only choose which pass
  const passOnly = carrierIdx === 0 || state.laPausaActive || Boolean(state.thirdMan);
  // A late chase: the clock makes a slow build-up worth less (unless it ends in the box) and a lost
  // ball matters less; a set-piece follow-up goes forward first time
  const clockDiscount = clutchGamble * 0.35;
  const turnoverScale = 1 - clutchGamble * 0.4;
  const setPieceFollowUp =
    state.setPieceFollowUpTimer > 0 && state.setPieceFollowUpTeamIsHome === isHome;
  const scaleEpv = (p: number, v: number, c: number, endsInBox: boolean): number =>
    p * v * (1 - (endsInBox ? 0 : clockDiscount)) - (1 - p) * c * turnoverScale;

  // v12.54 the cut-back after the faked shot: the swing was sold, now the ball goes across
  if (consumeFakedShotCut(state, carrier, isHome, teammates, defenders)) return;
  // v12.54 the keeper on the ball at his feet under a press: the sole bait / the fake-and-cut
  if (carrierIdx === 0 && tryKeeperFootComposure(state, carrier, isHome, defenders, atkDoctrine)) return;

  // Deep inside the box (six-yard zone): cutback or finish, nothing else
  if (inBoxZone && carrierDepth >= 0.875 && carrierIdx !== 0) {
    state.laPausaActive = false;
    triggerOpenPlayBoxAction(state, carrier, isHome, recordLiveShot);
    return;
  }

  // v12.85 the winger waits for the overlap: out wide up the pitch with a man set in front of him
  // and his full-back coming round, he shields it for the beat the run needs (the pass or the cut
  // inside is decided when it has arrived)
  if (!passOnly && !transitionOn && !setPieceFollowUp && carrier.lastActionId !== 'uni_hold' && atkDoctrine.attackUrgency < 0.6) {
    const ow = resolveOverlapWait(carrier, carrierDepth, teammates, defenders);
    const wait = ow ? ow.sec : 0;
    if (ow && nextSimRng(state) < resolveOverlapWaitWill(carrier.profile)) {
      // the call: the wide back goes round now (his run is opened for the wait and a beat after it)
      state.overlapCall = { isHome, backIdx: ow.backIdx, until: state.simTime + ow.sec + OVERLAP_CALL_TAIL_SEC };
      carrier.carrierPhase = 'check_and_shield';
      carrier.carrierShieldTimer = 0;
      carrier.carrierShieldTargetDur = wait;
      carrier.lastActionId = 'uni_hold';
      state.carrierDecisionDelay = state.carrierHoldTimer + wait;
      state.stats.overlapWaits = (state.stats.overlapWaits ?? 0) + 1;
      state.tacticalLabel = '오버래핑';
      state.tacticalLabelTeamIsHome = isHome;
      return;
    }
  }

  // v12.46 De Zerbi bait: nobody is pressing him yet - a centre-back / pivot with the head for it stops
  // the ball under his sole and waits for their man to jump, then plays behind him
  if (!passOnly && !inBoxZone && !transitionOn && !setPieceFollowUp && clutchGamble <= 0) {
    const bait = evaluatePressBaitPause({ state, isHome, carrier, oppAgents: defenders, doctrine: atkDoctrine });
    if (bait) {
      notePressBaitStart(state, isHome, carrierIdx, bait);
      setAgentPose(carrier, bait.pose, Math.min(0.5, bait.pauseSec), 'none');
      carrier.carrierPhase = 'draw_and_release';
      carrier.targetX = clamp(carrier.x + dir * 0.018, 0.05, 0.95);
      carrier.targetY = carrier.y;
      carrier.lastActionId = 'press_bait';
      state.carrierDecisionDelay = state.carrierHoldTimer + bait.pauseSec;
      return;
    }
  }
  // v12.46 short-to-long: their man-to-man press has marked the short lanes (or been lured in) - a
  // passer who reads it goes long over it; a raw one keeps playing short into the trap
  const bypass: ShortToLongBypass | null = evaluateShortToLongBypass({
    state,
    isHome,
    carrier,
    agents: teammates,
    oppAgents: defenders,
    doctrine: atkDoctrine,
  });
  if (bypass && bypass.read) noteBypassRead(state, isHome, bypass);
  const safetyFirstWeight =
    carrierIdx !== 0 && carrierDepth <= SAFETY_FIRST_MAX_DEPTH && pressure01 > 0.15
      ? SAFETY_FIRST_EPV_PENALTY *
        pressure01 *
        clamp((SAFETY_FIRST_SKILL - resolveEscapeReadSkill(carrier, atkDoctrine)) / SAFETY_FIRST_SKILL, 0, 1)
      : 0;
  // v12.46 press escape: the relay value of each pass, read by this passer (null = he does not see it)
  const escapeReads: (PressEscapePassRead | null)[] = [];

  // ── Pass options: zone back-pass rules, honest classification, EPV ──
  type PassCandidate = {
    id: string;
    idx: number;
    rawScore: number;
    epv: number;
    pComp: number;
    flightType: BallFlightType;
    passPattern: PitchPassPatternId | null;
    destX: number;
    destY: number;
    isRecycle: boolean;
    isSwitch: boolean;
    isBoxCross: boolean;
    forwardDelta: number;
    deltaXT: number;
    laneSafety: number;
    /** v12.39 give-and-go: the value is the return ball into the space behind the wall's marker. */
    isWallPass?: boolean;
    /** v12.58 share (0..1) of the cross aimed at the far post on the blind side instead of his feet. */
    farPostPull?: number;
  };
  const originXT = sampleExpectedThreat(isHome, carrier.x, carrier.y);
  const wallPassPossible =
    carrierIdx !== 0 &&
    !state.oneTwoWall.active &&
    !state.thirdMan &&
    prof.attrs.pas >= PASS_PATTERN_CATALOG.one_two_wall.minCarrierPas &&
    carrierDepth >= 0.25 &&
    carrierDepth <= 0.82;
  const maxVisionReach = resolveVisionReach({
    carrier,
    aerial: true,
    pressure01,
    composureNorm: sockets.composureNorm,
    clutch: clutchGamble,
  });
  const options: PassCandidate[] = [];
  for (let i = 0; i < teammates.length; i += 1) {
    if (i === carrierIdx) continue;
    if (
      i === 0 &&
      (carrierDepth > 0.44 ||
        urgency >= 0.40 ||
        state.stallPassCount >= 3 ||
        setPieceFollowUp ||
        (atkDoctrine.gkBuildupSupport < 0.35 && !heavyPress))
    ) {
      continue;
    }

    const mate = teammates[i];
    if (mate.sentOff) continue;
    const dist = Math.hypot(mate.x - carrier.x, mate.y - carrier.y);
    if (dist < 0.052) continue;
    // Out of sight even for a lofted ball: not an option at all (cheap early cut)
    if (dist > maxVisionReach + 0.1) continue;

    const mateDepth = getAttackDepth(isHome, mate.x);
    const forwardDelta = (mate.x - carrier.x) * dir;
    const backwardDist = Math.max(0, -forwardDelta);
    const effectiveBackwardDist = Math.max(backwardDist, carrierDepth - mateDepth);
    const lateralDelta = Math.abs(mate.y - carrier.y);

    // Zone-based Hard Backpass Filter
    if (inBoxZone) {
      if (mateDepth < 0.50 || effectiveBackwardDist > MAX_BOX_BACKPASS_DIST) {
        state.stats.longRangeBackpassesBlocked += 1;
        continue;
      }
    } else if (inFinalThird) {
      if (mateDepth < 0.48 || effectiveBackwardDist > MAX_FINAL_THIRD_BACKPASS_DIST) {
        state.stats.longRangeBackpassesBlocked += 1;
        continue;
      }
    } else if (effectiveBackwardDist > 0.32 && !(i === 0 && carrierDepth <= 0.36)) {
      state.stats.longRangeBackpassesBlocked += 1;
      continue;
    }
    // v12.39 set-piece follow-up: no back pass while the delivery is still live
    if (setPieceFollowUp && forwardDelta < -0.02) continue;

    const isSwitch = lateralDelta > 0.34 && dist > 0.30 && forwardDelta >= -0.10;
    const wideCrossSpecialist =
      prof.crossBias > 0.40 || (atkDoctrine.flankBias >= 0.62 && prof.attrs.cro >= 78);
    // v12.51 a cross is a ball into the box area: a specialist may whip it early from ~40 m, but to a man
    // within ~29 m of goal (v12.50 let him "cross" to a team-mate 35 m out, nobody else in the box)
    const isBoxCross =
      carrierDepth >= (wideCrossSpecialist ? 0.6 : 0.68) &&
      Math.abs(carrier.y - 0.5) > (wideCrossSpecialist ? 0.18 : 0.26) &&
      mateDepth >= (wideCrossSpecialist ? BOX_CROSS_SPECIALIST_MIN_TARGET_DEPTH : 0.78) &&
      Math.abs(mate.y - 0.5) < 0.26;
    const isCutback =
      inBoxZone &&
      Math.abs(carrier.y - 0.5) > 0.20 &&
      mateDepth >= 0.75 &&
      Math.abs(mate.y - 0.5) < 0.24;
    // Through ball: only to a runner who has ALREADY set off, into a lane that is open, and only when
    // he gets to the ball no later than the nearest defender
    let isThrough = false;
    // v12.38: a ball in behind longer than MAX_THROUGH_BALL_DIST (~35m) is lofted over the top
    let isOverTop = false;
    if (
      forwardDelta > 0.12 &&
      mateDepth > 0.54 &&
      mate.vx * dir > THROUGH_BALL_MIN_RUN_SPEED &&
      (mate.offBallIntent === 'run_in_behind' ||
        mate.offBallIntent === 'overlap_run' ||
        mate.offBallIntent === 'underlap_run' ||
        mate.offBallIntent === 'late_box_crash')
    ) {
      const tdx = clamp(mate.x + mate.vx * 0.44 + dir * 0.035, 0.05, 0.95);
      const tdy = clamp(mate.y + mate.vy * 0.44, 0.05, 0.95);
      const lofted =
        resolveOpenPlayThroughBallFlight(Math.hypot(tdx - carrier.x, tdy - carrier.y)) === 'long_switch';
      const lane = evaluatePassLaneSafety(
        { x: carrier.x, y: carrier.y },
        { x: tdx, y: tdy },
        defenders,
        defDoctrine,
        lofted,
      );
      const runTime = Math.hypot(tdx - mate.x, tdy - mate.y) / Math.max(0.08, mate.profile.baseMaxSpeed);
      let defTime = 9;
      for (let di = 1; di < defenders.length; di += 1) {
        const dd = defenders[di];
        defTime = Math.min(
          defTime,
          Math.hypot(tdx - dd.x, tdy - dd.y) / Math.max(0.08, dd.profile.baseMaxSpeed),
        );
      }
      // v12.42: an onside runner starts level with the line, so a ball over the top needs a real head start
      // on the defence (it hangs in the air while the centre-backs turn and race him)
      const arrivalMargin = THROUGH_BALL_MIN_ARRIVAL_MARGIN + (lofted ? OVER_TOP_EXTRA_ARRIVAL_MARGIN : 0);
      if (lane >= THROUGH_BALL_MIN_LANE_SAFETY && defTime - runTime >= arrivalMargin) {
        // v12.38: nobody may get onto the rolling ball (or its landing spot) before it on the real launch
        const runPath = evaluatePassPathInterception({
          fromX: carrier.x,
          fromY: carrier.y,
          toX: tdx,
          toY: tdy,
          flightType: lofted ? 'long_switch' : 'through_ball',
          defenders,
          receiver: mate,
        });
        if (runPath.cutU === null) {
          if (lofted) isOverTop = true;
          else isThrough = true;
        }
      }
    }
    const isRecycle = forwardDelta <= 0.025 && !isCutback && !isBoxCross;
    const isRunInBehind = isThrough || isOverTop;

    let flightType: BallFlightType = isBoxCross
      ? 'cross'
      : isSwitch || isOverTop
        ? 'long_switch'
        : isThrough
          ? 'through_ball'
          : 'ground_pass';
    // v12.46 over the press: the ball to the dropping 9 / wide man / runner goes long and lofted
    const bypassLong =
      bypass !== null &&
      (bypass.read || bypass.clear) &&
      flightType === 'ground_pass' &&
      dist >= BYPASS_MIN_LONG_DIST &&
      bypass.targets.includes(i);
    if (bypassLong) flightType = 'long_switch';
    const aerial = flightType === 'cross' || flightType === 'long_switch';

    // Vision (pas / cro / kic) decides what he sees at all; pressure narrows it for a nervous passer
    const reach = resolveVisionReach({
      carrier,
      aerial,
      pressure01,
      composureNorm: sockets.composureNorm,
      clutch: clutchGamble,
    });
    if (dist > reach + 0.04) continue;

    // To feet (short lead) or into stride (runner's lead)
    // v12.84 "to feet" means where his feet will be when it gets there: a ground ball to a man on the
    // move is led by its own travel time (a little short of it, so it is never played past him). The
    // old fixed 0.16 s lead put a running man's ball 2~3 m behind him: he braked, overran it, and it
    // rolled on to an opponent with nobody near him - a giveaway no pressure explained.
    const feetLeadSec =
      !isRunInBehind && !isBoxCross && flightType === 'ground_pass'
        ? resolvePassFlightTiming(
            'ground_pass',
            dist,
            undefined,
            undefined,
            meterDist(mate.x - carrier.x, mate.y - carrier.y),
          ).duration * PASS_FEET_LEAD_FLIGHT_SHARE
        : 0;
    const leadScale = isRunInBehind ? 0.44 : isBoxCross ? 0.28 : Math.max(0.16, feetLeadSec);
    let rawLeadDx = mate.vx * leadScale + (isRunInBehind ? dir * 0.035 : 0);
    let rawLeadDy = mate.vy * leadScale;
    if (!isRunInBehind) {
      const leadMag = Math.hypot(rawLeadDx, rawLeadDy);
      if (leadMag > 0.065) {
        const leadCapScale = 0.065 / leadMag;
        rawLeadDx *= leadCapScale;
        rawLeadDy *= leadCapScale;
      }
    }
    let destX = clamp(mate.x + rawLeadDx, 0.05, 0.95);
    let destY = clamp(mate.y + rawLeadDy, 0.05, 0.95);
    if (feetLeadSec > 0.16) {
      // v12.84 a led ball to feet is never sent on toward a line the man is not already on
      destX = clamp(destX, Math.min(mate.x, PASS_FEET_LEAD_LINE_MARGIN), Math.max(mate.x, 1 - PASS_FEET_LEAD_LINE_MARGIN));
      destY = clamp(destY, Math.min(mate.y, PASS_FEET_LEAD_LINE_MARGIN), Math.max(mate.y, 1 - PASS_FEET_LEAD_LINE_MARGIN));
    }
    // v12.58 the far post: a cross can be hung up beyond the near men to where he can get, on the blind
    // side of his marker (he peels off onto it as it is in the air), when the far post is the freer spot
    let farPostPull = 0;
    if (isBoxCross) {
      const fp = resolveFarPostCrossSpot(isHome, carrier, mate, defenders);
      if (fp.pull > 0 && evaluateSpotClearance(fp, defenders) >= evaluateSpotClearance({ x: destX, y: destY }, defenders) - 0.02) {
        farPostPull = fp.pull;
        destX = lerp(destX, fp.x, fp.pull);
        destY = lerp(destY, fp.y, fp.pull);
      }
    }
    if (inBoxZone || inFinalThird) {
      const minAllowedDepth = Math.max(
        inBoxZone ? 0.50 : 0.48,
        carrierDepth - (inBoxZone ? MAX_BOX_BACKPASS_DIST : MAX_FINAL_THIRD_BACKPASS_DIST),
      );
      if (getAttackDepth(isHome, destX) < minAllowedDepth) {
        destX = isHome ? minAllowedDepth : 1 - minAllowedDepth;
      }
    }

    const laneSafety = evaluatePassLaneSafety(
      { x: carrier.x, y: carrier.y },
      { x: destX, y: destY },
      defenders,
      defDoctrine,
      aerial,
    );
    // v12.38 time-based lane check on the real launch (no free laneSafety = 1.0 for anyone)
    const pathCheck = evaluatePassPathInterception({
      fromX: carrier.x,
      fromY: carrier.y,
      toX: destX,
      toY: destY,
      flightType,
      defenders,
      receiver: mate,
    });
    const arrivalClearance = evaluateSpotClearance({ x: destX, y: destY }, defenders);
    const ev = evaluatePassEpv({
      carrier,
      receiver: mate,
      isHome,
      destX,
      destY,
      flightType,
      laneSafety,
      cutU: pathCheck.cutU,
      worstMargin: pathCheck.worstMargin,
      arrivalClearance,
      defenders,
      teammates,
      atkDoctrine,
      pressure01,
      iqNorm: sockets.iqNorm,
      composureNorm: sockets.composureNorm,
      transition: transitionOn,
      receiverOffside: isInOffsidePosition(mate.x, passOffsideLineX, isHome),
      receiverOffsideExcess: resolveOffsideExcess(mate.x, passOffsideLineX, isHome),
      receiverSeenOffsideExcess: resolveOffsideExcess(mate.x - mate.vx * scanLagSec, seenOffsideLineX, isHome),
    });
    const endsInBox = getAttackDepth(isHome, destX) >= BOX_ZONE_MIN_DEPTH;
    let value = scaleEpv(ev.pPerceived, ev.vPerceived, ev.cTurn, endsInBox);
    // v12.42 A->B->A->B: he gave it to this man and got it straight back - a third ball to him is
    // circulation going nowhere (a sharp passer looks elsewhere first)
    if (isPingPongReturn(state, isHome, carrierIdx, i)) {
      value -= PING_PONG_EPV_PENALTY * (0.6 + sockets.iqNorm * 0.4);
      state.stats.pingPongPenalties = (state.stats.pingPongPenalties ?? 0) + 1;
    }
    // v12.46 the ball over the press (read by him) and the relay a pass starts round the press
    if (bypassLong && bypass) value += bypass.bonus;
    // v12.47 safety first: a raw side pressed in its own half keeps it simple - the risky ball costs
    // him more in his head than it does a passer who can see the way out
    if (safetyFirstWeight > 0 && !bypassLong) value -= (1 - ev.pComp) * safetyFirstWeight;
    const escRead = resolvePressEscapePassBonus({ state, isHome, carrier, receiverIdx: i, laneSafety });
    escapeReads[i] = escRead;
    if (escRead) value += escRead.bonus;
    // Give-and-go: a short ball into a wall is worth the return pass into the space he runs into
    let isWallPass = false;
    if (
      wallPassPossible &&
      !aerial &&
      dist >= 0.055 &&
      dist <= 0.28 &&
      forwardDelta >= -0.05 &&
      forwardDelta <= 0.22
    ) {
      const ret = {
        x: clamp(mate.x + dir * 0.085, 0.08, 0.92),
        y: clamp(carrier.y + (mate.y > carrier.y ? -0.06 : 0.06), 0.1, 0.9),
      };
      const retClear = evaluateSpotClearance(ret, defenders);
      if (retClear >= 0.14) {
        // The return is a first-time lay-off from a set wall: its quality is the wall's passing
        const pReturn = clamp(
          0.6 + retClear * 0.3 + (mate.profile.attrs.pas - 60) * 0.0025 + prof.synergyWithSlot[i] * 0.02,
          0.45,
          0.94,
        );
        // He arrives on the run past his marker: the man is bypassed and the ball meets him in stride
        const vWall =
          sampleExpectedThreat(isHome, ret.x, ret.y) +
          retClear * 0.015 +
          (0.006 + countBypassedDefenders(isHome, carrier.x, ret.x, defenders) * 0.0035) *
            (0.35 + sockets.iqNorm * 0.65);
        const wallValue = scaleEpv(ev.pPerceived * pReturn, vWall, ev.cTurn, false);
        if (wallValue > value) {
          value = wallValue;
          isWallPass = true;
        }
      }
    }

    // Rondo triangle: short circulation between non-holding midfielders (a label, not a bonus)
    const isRondoTriangle =
      !isSwitch &&
      !isBoxCross &&
      !isRunInBehind &&
      !inBoxZone &&
      dist <= 0.28 &&
      laneSafety > 0.44 &&
      prof.carrierHoldMult <= 1.05 &&
      mate.profile.carrierHoldMult <= 1.05 &&
      (atkDoctrine.thirdManFreq > 0.50 ||
        atkDoctrine.managerTraitId === 'tiki_taka' ||
        atkDoctrine.managerTraitId === 'total_football' ||
        atkDoctrine.tactic === 'possession') &&
      prof.attrs.pas >= PASS_PATTERN_CATALOG.rondo_triangle.minCarrierPas;
    const passPattern: PitchPassPatternId | null =
      isBoxCross || isCutback
        ? 'cutback_and_early_cross'
        : isSwitch
          ? 'diagonal_switch'
          : isThrough
            ? 'through_ball_lead'
            : isRondoTriangle
              ? 'rondo_triangle'
              : null;

    options.push({
      id: `pass_${i}`,
      idx: i,
      rawScore: epvToSoftmaxScore(value),
      epv: value,
      pComp: ev.pComp,
      flightType,
      passPattern,
      destX,
      destY,
      isRecycle,
      isSwitch,
      isBoxCross,
      forwardDelta,
      deltaXT: sampleExpectedThreat(isHome, destX, destY) - originXT,
      laneSafety,
      isWallPass,
      farPostPull,
    });
  }
  let bestPassScore = 0;
  for (const o of options) if (o.rawScore > bestPassScore) bestPassScore = o.rawScore;
  // v12.49 a pass pattern (the ball back to the man who gave it, a third-man move) is one more option on
  // the EPV scale: it is only played when its value stands up against the best pass on - a long ball
  // backwards with a forward option on is no longer a dice roll
  let bestPassEpv = -Infinity;
  for (const o of options) if (o.epv > bestPassEpv) bestPassEpv = o.epv;
  const patternCompetes = (mateIdx: number, gain: number): boolean => {
    const o = options.find((c) => c.idx === mateIdx);
    if (!o) return false;
    const ok = o.epv + gain >= bestPassEpv - PATTERN_EPV_SLACK;
    if (!ok) state.stats.patternEpvVetoes = (state.stats.patternEpvVetoes ?? 0) + 1;
    return ok;
  };

  if (!passOnly) {
    const wideEarlyCross = options.some((o) => o.isBoxCross);

    // ① Shoot: xG from distance, angle, bodies in the way and the finisher (vetoes and the shot budget
    // of v12.37 still apply: zero angle, range, sight)
    let shootScore = 0;
    let decisiveWindow = false;
    const shootEval = evaluateCarrierShootScore(state, carrier, isHome);
    if (shootEval.shootScore > 0) {
      const shot = evaluateShotEpv({
        isHome,
        x: carrier.x,
        y: carrier.y,
        sho: prof.attrs.sho,
        sight: evaluateShotSight(carrier, atkX(isHome, 0.985), defenders),
        pressure01,
        composureNorm: sockets.composureNorm,
        iqNorm: sockets.iqNorm,
        role: prof.assignedRole,
      });
      const m = state.liveMetrics;
      const shotsLeft = state.liveResolve
        ? 1
        : isHome
          ? Math.max(state.homeShotsTarget, state.homeGoalsLive) - m.homeShots
          : Math.max(state.awayShotsTarget, state.awayGoalsLive) - m.awayShots;
      const budget = shotsLeft > 0 ? 1 : clutchGamble > 0 ? 0.6 : 0.35;
      // v12.78 the finishing order: an early-shooting side lets fly from range, a side that works it
      // in passes up the long shot (the box edge is 16.5m out)
      const finisher =
        (0.7 + resolveCarrierShootTendency(prof) * 0.6) *
        resolveStyleFinishingShotLean(atkDoctrine.styleShift, carrierDepth < PENALTY_BOX_EDGE_DEPTH);
      const shoN = Curves.linear(prof.attrs.sho, 55, 94);
      const clutchShot =
        (shootEval.boldRange ? clutchGamble * (0.12 + shoN * 0.2) : 0) +
        (shootEval.secondBall ? clutchGamble * 0.24 : 0);
      shootScore = (epvToSoftmaxScore(shot.epvPerceived * finisher) + clutchShot) * budget;
      const finishingOrder = atkDoctrine.styleShift?.finishing ?? 0;
      if (finishingOrder !== 0 && carrierDepth < PENALTY_BOX_EDGE_DEPTH) {
        shootScore = Math.max(0.001, shootScore + STYLE_FINISHING_RANGE_SCORE * finishingOrder * budget);
      }
      // v12.56 the shot is on (box / D, clear sight, a real angle): once his feet are set he hits it.
      // v12.57 a continuous lift: how "on" it is x how set his feet are x his temperament - the softmax
      // still weighs it against the pass (a sharp head and a free team-mate in a better spot win often)
      const appeal = resolveDecisiveStrikeAppeal(carrier, state.ball, isHome, defenders);
      if (appeal > 0) {
        const ready = resolveDecisiveStrikeReadiness(state.carrierHoldTimer, prof.attrs.sho, sockets.composureNorm);
        const lift = appeal * ready * resolveStrikeTemperament(prof, sockets.composureNorm);
        decisiveWindow = lift >= 0.45;
        shootScore += DECISIVE_STRIKE_SCORE_BONUS * lift * (0.5 + shoN * 0.5) * budget;
      }
    }

    // ② Carry: three corridors (straight / cut inside / outside), 15-30m when the lane is really empty
    let carryScore = 0;
    let carrySpot: SimVec2 | null = null;
    let carryDist = 0;
    if (!wideEarlyCross) {
      const inside = carrier.y < 0.5 ? 1 : -1;
      const corridors = inBoxZone ? [0] : [0, inside, -inside];
      const probes = inBoxZone
        ? [0.055]
        : [PROGRESSIVE_CARRY_MAX_DIST, 0.23, PROGRESSIVE_CARRY_MIN_DIST, 0.095];
      const carryTendency = resolveCarrierCarryTendency(prof);
      for (const lat of corridors) {
        for (const reachDist of probes) {
          const spot: SimVec2 = {
            x: clamp(carrier.x + dir * reachDist * (lat === 0 ? 1 : 0.9), 0.07, 0.93),
            y: inBoxZone
              ? clamp(lerp(carrier.y, 0.5, 0.34), 0.16, 0.84)
              : clamp(carrier.y + lat * reachDist * 0.45, 0.05, 0.95),
          };
          if (lat !== 0 && Math.abs(spot.y - carrier.y) < reachDist * 0.25) continue;
          const gained = Math.abs(spot.x - carrier.x);
          if (gained < reachDist * 0.6 * (lat === 0 ? 1 : 0.9)) continue;
          // The whole corridor has to be empty, not only its end
          let space = evaluateSpotClearance(spot, defenders);
          for (let k = 1; k <= 2; k += 1) {
            const w = k / 3;
            space = Math.min(
              space,
              evaluateSpotClearance(
                { x: lerp(carrier.x, spot.x, w), y: lerp(carrier.y, spot.y, w) },
                defenders,
              ) + 0.12,
            );
          }
          const needSpace = reachDist >= PROGRESSIVE_CARRY_MIN_DIST ? PROGRESSIVE_CARRY_MIN_SPACE : 0.36;
          if (space < needSpace) continue;
          const ev = evaluateCarryEpv({
            isHome,
            fromX: carrier.x,
            fromY: carrier.y,
            toX: spot.x,
            toY: spot.y,
            corridorSpace: clamp(space, 0, 1),
            // a natural ball-carrier keeps it closer (execution), a stopper does not
            dri: prof.attrs.dri + (carryTendency - 0.5) * 16,
            pressure01,
            composureNorm: sockets.composureNorm,
            iqNorm: sockets.iqNorm,
            teammates,
            defenders,
            atkDoctrine,
            transition: transitionOn,
            role: prof.assignedRole,
          });
          const endsInBox = getAttackDepth(isHome, spot.x) >= BOX_ZONE_MIN_DEPTH;
          let value = scaleEpv(ev.pPerceived, ev.vPerceived, ev.cTurn, endsInBox);
          // v12.37 protecting a lead: running it to the corner flag burns the clock
          if (protectingLead && carrierDepth >= 0.5 && Math.abs(spot.y - 0.5) > 0.3) {
            value += atkDoctrine.protectUrgency * 0.012;
          }
          let score = epvToSoftmaxScore(value);
          // v12.37 clutch ③: the ace drives 15-25m at them
          if (clutchAce) score += clutchGamble * (reachDist >= PROGRESSIVE_CARRY_MIN_DIST ? 0.22 : 0.1);
          // v12.59 the cut-in: a man who likes to come inside onto his curling foot carries it in off the
          // flank to the edge of the box where he can bend it (more of it the more he cuts in / can shoot)
          score += resolveCutInCurlCarryBonus(prof, isHome, carrier, spot);
          if (score > carryScore) {
            carryScore = score;
            carrySpot = spot;
            carryDist = reachDist;
          }
          break;
        }
      }
    }

    // ③ Take on: one marker in front; dri vs his def / phy, the cover behind him
    let takeOnScore = 0;
    if (!wideEarlyCross && nearDef && nearDefDist < 0.11 && carrierDepth >= 0.42) {
      const ahead = (nearDef.x - carrier.x) * dir;
      const wideOrHalfSpace = Math.abs(carrier.y - 0.5) > 0.12 || inBoxZone;
      if (ahead > -0.01 && wideOrHalfSpace) {
        let cover = false;
        for (let i = 1; i < defenders.length; i += 1) {
          const dd = defenders[i];
          if (dd === nearDef) continue;
          const behind = (dd.x - nearDef.x) * dir;
          if (behind > -0.01 && behind < 0.1 && Math.abs(dd.y - nearDef.y) < 0.08) {
            cover = true;
            break;
          }
        }
        const tendency = resolveCarrierTakeOnTendency(prof);
        // v12.76 no tendency gate: the individual licence (his style, position, the side's game and its
        // freedom level) weighs the choice instead, continuously
        const license = resolveIndividualLicense(prof, atkDoctrine);
        const ev = evaluateTakeOnEpv({
          isHome,
          x: carrier.x,
          y: carrier.y,
          dri: prof.attrs.dri + (tendency - 0.5) * 16,
          markerDef: nearDef.profile.attrs.def,
          markerPhy: nearDef.profile.attrs.phy,
          pac: resolveAttrPac(prof.attrs),
          markerPac: resolveAttrPac(nearDef.profile.attrs),
          covered: cover,
          pressure01,
          composureNorm: sockets.composureNorm,
          iqNorm: sockets.iqNorm,
          teammates,
          defenders,
          atkDoctrine,
          role: prof.assignedRole,
        });
        takeOnScore = epvToSoftmaxScore(scaleEpv(ev.pPerceived, ev.vPerceived, ev.cTurn, inBoxZone));
        // v12.76 the licence multiplies the softmax weight of going himself (L^1.5: a team player
        // seldom, the free winger often); the clutch ace keeps at least a fair licence
        const choiceLicense = clutchAce ? Math.max(license, 0.7) : license;
        takeOnScore = Math.max(
          0.001,
          takeOnScore + decisionTemp * 1.5 * Math.log(Math.max(INDIVIDUAL_LICENSE_CHOICE_FLOOR, choiceLicense)),
        );
        // v12.37 clutch ③: the ace takes his man on
        if (clutchAce) takeOnScore += clutchGamble * 0.24;
        // v12.40 relational iso: team-mates have cleared his 1v1 space, so the dribbler goes
        const relPlan = isHome ? state.relationalPlanHome : state.relationalPlanAway;
        if (relPlan && relPlan.phase === 'attack' && relPlan.isoActive && relPlan.ownerKey === carrierIdx) {
          takeOnScore += ISO_CLEARED_TAKE_ON_BONUS;
        }
        // v12.82.0 the 1v1 focal point out wide with his man alone in front of him goes at him (the
        // duel itself is still his dribbling against that defender)
        takeOnScore += resolveFocalIsoTakeOnBonus(prof, carrier.y, cover);
        // v15.5 one man alone between a real dribbler and the space behind him: he goes at him
        takeOnScore += decisionTemp * resolveLoneMarkerPull({ dri: prof.attrs.dri, license, depth: carrierDepth, cover });
      }
    }
    // v12.37 protecting a lead: no take-ons in the own half
    if (protectingLead && carrierDepth < 0.5) takeOnScore = 0;

    // ⑤ Hold: shield it and wait for support (never twice in a row, never in a late chase)
    let holdScore = 0;
    if (
      carrier.lastActionId !== 'uni_hold' &&
      clutchGamble <= 0 &&
      !inBoxZone &&
      state.carrierHoldTimer < 1.2 &&
      !setPieceFollowUp
    ) {
      const hold = evaluateHoldEpv({
        isHome,
        x: carrier.x,
        y: carrier.y,
        phy: prof.attrs.phy,
        dri: prof.attrs.dri,
        pressure01,
        composureNorm: sockets.composureNorm,
        teammates,
        defenders,
        atkDoctrine,
      });
      holdScore = epvToSoftmaxScore(scaleEpv(hold.pKeep, hold.vNext, hold.cTurn, false));
    }

    const pick = selectSoftmax(
      [
        { id: 'uni_shoot', rawScore: shootScore },
        { id: 'uni_carry', rawScore: carryScore },
        { id: 'uni_take_on', rawScore: takeOnScore },
        { id: 'uni_pass', rawScore: bestPassScore },
        { id: 'uni_hold', rawScore: holdScore },
      ],
      carrier.lastActionId,
      nextSimRng(state),
      decisionTemp,
      0,
    );

    if (pick && pick.id === 'uni_shoot') {
      // v12.54 the extra pass: a free team-mate in a better spot gets it (the shot faked first when a
      // man stands in the line close in front of him)
      const extraTaken = tryCarrierExtraPass(
        state,
        carrier,
        isHome,
        evaluateShotEpv({
          isHome,
          x: carrier.x,
          y: carrier.y,
          sho: prof.attrs.sho,
          sight: evaluateShotSight(carrier, atkX(isHome, 0.985), defenders),
          pressure01,
          composureNorm: sockets.composureNorm,
          iqNorm: sockets.iqNorm,
        }).xg,
        teammates,
        defenders,
        atkDoctrine,
        defDoctrine,
      );
      if (extraTaken) return;
      const clutchRange = clutchGamble > 0 && !inBoxZone && isClutchShooter(prof) && carrierDepth < 0.72;
      const style = clutchRange
        ? selectClutchRangeShotStyle(state, carrier)
        : selectShotStyle({
            state,
            shooter: carrier,
            origin: { x: carrier.x, y: carrier.y },
            defGk: defenders[0],
            allowGkRound: false,
            isBreakaway1v1:
              inBoxZone &&
              defenders.slice(1).every((d) => getAttackDepth(isHome, d.x) < carrierDepth - 0.01),
          });
      if (!inBoxZone) state.stats.midRangeShotsBySide[sideIdx] += 1;
      if (decisiveWindow) state.stats.decisiveStrikes = (state.stats.decisiveStrikes ?? 0) + 1;
      carrier.lastActionId = 'uni_shoot';
      state.carrierHoldTimer = 0;
      state.carrierDecisionDelay = 0.36;
      launchOpenPlayShotOnGoal(state, carrier, isHome, style, recordLiveShot, inBoxZone ? 0.09 : 0.04);
      return;
    }

    if (pick && pick.id === 'uni_take_on') {
      // v12.46 an elite dribbler stalks his man first: a slow walk at him (he has to commit), then the
      // burst or the trick on the next look
      if (
        nearDef &&
        carrier.lastActionId !== 'stalk_1v1' &&
        nearDefDist >= STALK_1V1_MIN_DIST &&
        nearDefDist <= STALK_1V1_MAX_DIST &&
        isEliteTechnician(prof) &&
        resolveAgentFootballIq(prof) >= STALK_1V1_MIN_IQ &&
        hashUnit(`stalk|${state.homeTeamId}|${state.ball.touchSeq ?? 0}|${isHome ? 1 : 0}|${carrierIdx}`) < STALK_1V1_CHANCE
      ) {
        const stalkSec = lerp(0.4, 0.6, hashUnit(`stalkLen|${state.ball.touchSeq ?? 0}|${carrierIdx}`));
        carrier.carrierPhase = 'engage_1v1';
        carrier.targetX = clamp(lerp(carrier.x, nearDef.x, 0.35), 0.05, 0.95);
        carrier.targetY = carrier.y;
        setAgentPose(carrier, 'dribble_slow_stalk', 0.3, 'none');
        carrier.lastActionId = 'stalk_1v1';
        state.carrierDecisionDelay = state.carrierHoldTimer + stalkSec;
        state.stats.stalk1v1Beats = (state.stats.stalk1v1Beats ?? 0) + 1;
        return;
      }
      if (isHome) state.stats.takeOnsBySlotHome[carrierIdx] += 1;
      else state.stats.takeOnsBySlotAway[carrierIdx] += 1;
      carrier.carrierPhase = 'engage_1v1';
      const uStall = clamp(state.stallPassCount * 0.12 + state.possessionStallTime * 0.05, 0, 0.5);
      const beatWithSkill = selectAndTrySkillMove({
        state,
        carrier,
        defenders,
        atkDoctrine,
        stallPressure: clamp(uStall * 2, 0, 1),
      });
      if (!beatWithSkill && nearDef) {
        // No trick available: a sharp cut across the marker (inside for cut-in players, else outside)
        const inside = carrier.y < 0.5 ? 1 : -1;
        const cutSide = prof.cutInsideBias > 0.5 || Math.abs(carrier.y - 0.5) > 0.3 ? inside : -inside;
        carrier.targetX = clamp(nearDef.x + dir * 0.05, 0.07, 0.93);
        carrier.targetY = clamp(nearDef.y + cutSide * 0.07, 0.05, 0.95);
        state.carrierHoldTimer = 0;
        state.carrierDecisionDelay = 0.55;
        state.stats.dribbles += 1;
      }
      carrier.lastActionId = 'uni_take_on';
      state.tacticalLabel = '1대1 경합';
      state.tacticalLabelTeamIsHome = isHome;
      return;
    }

    if (pick && pick.id === 'uni_hold') {
      // Shield it with the body and look again in a moment (support arrives, the lane opens)
      carrier.carrierPhase = 'check_and_shield';
      carrier.carrierShieldTimer = 0;
      carrier.carrierShieldTargetDur = 0.45 + nextSimRng(state) * 0.2;
      carrier.lastActionId = 'uni_hold';
      state.carrierDecisionDelay = state.carrierHoldTimer + carrier.carrierShieldTargetDur;
      return;
    }

    if (pick && pick.id === 'uni_carry' && carrySpot) {
      const longCarry = carryDist >= PROGRESSIVE_CARRY_MIN_DIST;
      carrier.targetX = carrySpot.x;
      carrier.targetY = carrySpot.y;
      carrier.carrierPhase = 'carry_space';
      carrier.lastActionId = longCarry ? 'progressive_carry' : 'dribble_carry';
      state.carrierHoldTimer = 0;
      state.carrierDecisionDelay = longCarry
        ? clamp(
            carryDist / Math.max(0.1, carrier.profile.baseMaxSpeed * 1.02),
            PROGRESSIVE_CARRY_MIN_DELAY,
            PROGRESSIVE_CARRY_MAX_DELAY,
          )
        : clamp((0.6 * (1 - 0.24 * urgency)) / atkDoctrine.tempo, 0.26, 0.82);
      state.stallPassCount = Math.max(0, state.stallPassCount - 1);
      state.possessionStallTime = Math.max(0, state.possessionStallTime - 1.2);
      state.stats.dribbles += 1;
      if (longCarry) {
        state.stats.progressiveCarries += 1;
        if (isHome) state.stats.progressiveCarriesBySlotHome[carrierIdx] += 1;
        else state.stats.progressiveCarriesBySlotAway[carrierIdx] += 1;
        state.tacticalLabel = Math.abs(carrier.y - 0.5) > 0.24 ? '측면 돌파' : '전진 드리블';
        state.tacticalLabelTeamIsHome = isHome;
      } else if (carrierDepth > 0.58) {
        state.tacticalLabel = '하프스페이스 침투';
        state.tacticalLabelTeamIsHome = isHome;
      }
      return;
    }
    carrier.lastActionId = 'uni_pass';
  }

  // 1c) Authentic A -> B -> A return-pass tempo bounce back to Regista / Free-Roam 10 / Target Man
  if (
    !state.thirdMan &&
    !state.laPausaActive &&
    carrierIdx !== 0 &&
    carrierDepth < BOX_ZONE_MIN_DEPTH &&
    atkDoctrine.attackUrgency < 0.45 &&
    state.stallPassCount < 4 &&
    state.recycleCount < 4 &&
    state.lastPasserIsHome === isHome &&
    state.lastPasserIdx !== null &&
    state.lastPasserIdx !== carrierIdx &&
    state.lastPasserIdx !== 0 &&
    // v12.42 one bounce is a give-and-go; a second straight back is ping-pong
    !isPingPongReturn(state, isHome, carrierIdx, state.lastPasserIdx)
  ) {
    const prevPasser = teammates[state.lastPasserIdx];
    if (prevPasser && prevPasser.profile.returnPassBias > 0.35) {
      const dist = Math.hypot(prevPasser.x - carrier.x, prevPasser.y - carrier.y);
      const prevDepth = getAttackDepth(isHome, prevPasser.x);
      const backDist = Math.max(0, carrierDepth - prevDepth);
      const withinCap =
        carrierDepth < FINAL_THIRD_MIN_DEPTH ||
        (prevDepth >= 0.32 && backDist <= 0.34);
      if (dist >= 0.055 && dist <= 0.44 && withinCap) {
        const laneSafety = evaluatePassLaneSafety(
          { x: carrier.x, y: carrier.y },
          { x: prevPasser.x, y: prevPasser.y },
          defenders,
          defDoctrine,
          false,
        );
        const isHub = RETURN_PASS_HUB_ROLES.has(prevPasser.profile.assignedRole ?? '');
        const returnProb = isHub
          ? clamp(prevPasser.profile.returnPassBias * 1.12, 0.5, 0.88)
          : clamp(prevPasser.profile.returnPassBias * 0.96, 0.36, 0.72);
        if (
          laneSafety > (isHub ? RETURN_PASS_HUB_LANE_MIN : 0.24) &&
          nextSimRng(state) < returnProb &&
          // the tempo of the bounce is worth a little to a side that plays it; a ball back past a free
          // man ahead is not
          patternCompetes(
            prevPasser.slotIndex,
            RETURN_PASS_TEMPO_EPV * prevPasser.profile.returnPassBias +
              // a regista / free 10 / target man is the hub the side plays through: he wants it back
              (isHub ? RETURN_PASS_HUB_EPV : 0),
          )
        ) {
          state.stats.passesAttempted += 1;
          state.stats.returnPasses += 1;
          if (isHome) {
            state.stats.returnPassesHome += 1;
            state.stats.returnPassesToSlotHome[prevPasser.slotIndex] += 1;
          } else state.stats.returnPassesAway += 1;
          state.recycleCount += 1;
          if (isHome) {
            state.stats.passesBySlotHome[carrierIdx] += 1;
            state.stats.holdTimeSumBySlotHome[carrierIdx] += state.carrierHoldTimer;
            state.stats.holdTimeCountBySlotHome[carrierIdx] += 1;
          } else {
            state.stats.passesBySlotAway[carrierIdx] += 1;
          }
          state.lastPasserIsHome = isHome;
          state.lastPasserIdx = carrierIdx;
          state.tacticalLabel = '볼 순환';
          state.tacticalLabelTeamIsHome = isHome;
          launchBallFlight({
            state,
            flightType: 'ground_pass',
            fromX: carrier.x,
            fromY: carrier.y,
            toX: clamp(prevPasser.x + prevPasser.vx * 0.14, 0.06, 0.94),
            toY: clamp(prevPasser.y + prevPasser.vy * 0.14, 0.06, 0.94),
            targetTeamIsHome: isHome,
            targetIdx: prevPasser.slotIndex,
            passerIsHome: isHome,
            passerIdx: carrierIdx,
            speedOverride: 0.39,
          });
          return;
        }
      }
    }
  }

  // 1d) La Pausa (PAS 85+ or Regista/Free-Roam 10 freezes tempo 0.50..0.90s before killer release)
  const wasPausaActive = state.laPausaActive;
  state.laPausaActive = false;
  const pausaProb =
    carrier.profile.assignedRole === 'regista' ||
    carrier.profile.assignedRole === 'free_roam_10'
      ? 0.28
      : atkDoctrine.buildUpPatience >= 0.65
        ? 0.20
        : 0.15;
  if (
    !wasPausaActive &&
    !state.thirdMan &&
    carrierIdx !== 0 &&
    carrierDepth >= 0.36 &&
    carrierDepth <= 0.80 &&
    atkDoctrine.attackUrgency < 0.45 &&
    (carrier.profile.attrs.pas >= PASS_PATTERN_CATALOG.la_pausa.minCarrierPas ||
      carrier.profile.assignedRole === 'regista' ||
      carrier.profile.assignedRole === 'free_roam_10') &&
    nextSimRng(state) < pausaProb
  ) {
    const holdDur = clamp(0.50 + nextSimRng(state) * 0.40, 0.50, 0.90);
    state.laPausaActive = true;
    state.carrierDecisionDelay = state.carrierHoldTimer + holdDur;
    // v12.59 the pause is seen: the ball stopped under his sole, the head up for the run (the body only)
    // (only when he is all but stood on it, so the planted sole never skates)
    if (isDribbleTouchPoseFree(carrier) && Math.hypot(carrier.vx * 105, carrier.vy * 68) < 1.6) {
      setAgentPose(carrier, 'escape_la_pausa', Math.min(0.52, holdDur), 'none');
    }
    state.stats.passPatternCountsById.la_pausa += 1;
    if (state.stats.laPausaDurations.length < 120) {
      state.stats.laPausaDurations.push(holdDur);
    }
    return;
  }

  // 2) Try 2-on-1 One-Two Wall Pass OR Third-Man Run (A -> B -> C), unless wide crosser holds early-cross spot
  const inEarlyCrossSpot =
    carrierDepth >= 0.62 &&
    Math.abs(carrier.y - 0.5) > 0.20 &&
    (carrier.profile.crossBias > 0.35 || atkDoctrine.flankBias >= 0.62);
  const preferOneTwoFirst = nextSimRng(state) < 0.5;
  if (
    !inEarlyCrossSpot &&
    preferOneTwoFirst &&
    !state.thirdMan &&
    !wasPausaActive &&
    tryInitiateOneTwoWall({
      state,
      carrier,
      teammates,
      defenders,
      atkDoctrine,
      defDoctrine,
    })
  ) {
    return;
  }

  if (
    !inEarlyCrossSpot &&
    !state.thirdMan &&
    !wasPausaActive &&
    carrierIdx !== 0 &&
    tryInitiateThirdManRun({
      state,
      carrier,
      teammates,
      defenders,
      atkDoctrine,
      defDoctrine,
      oppBacklineX,
      // the move is worth the ball to the wall plus what the runner adds beyond it (if it comes off)
      patternValueOk: (wallIdx, runTarget) => {
        const wall = teammates[wallIdx];
        const opt = options.find((c) => c.idx === wallIdx);
        const gain = opt
          ? opt.pComp *
            THIRD_MAN_RELEASE_P *
            Math.max(0, sampleExpectedThreat(isHome, runTarget.x, runTarget.y) - sampleExpectedThreat(isHome, wall.x, wall.y))
          : 0;
        return patternCompetes(wallIdx, gain);
      },
    })
  ) {
    return;
  }

  if (
    !inEarlyCrossSpot &&
    !preferOneTwoFirst &&
    !state.thirdMan &&
    !wasPausaActive &&
    tryInitiateOneTwoWall({
      state,
      carrier,
      teammates,
      defenders,
      atkDoctrine,
      defDoctrine,
    })
  ) {
    return;
  }

  // 3) Which pass: every option on the same EPV scale, drawn at the same temperature
  if (options.length === 0) {
    if (inBoxZone) {
      triggerOpenPlayBoxAction(state, carrier, isHome, recordLiveShot);
      return;
    }
    if (inFinalThird) {
      carrier.targetX = clamp(carrier.x + dir * 0.045, 0.08, 0.92);
      carrier.targetY = clamp(lerp(carrier.y, 0.5, 0.42), 0.14, 0.86);
      state.carrierHoldTimer = 0;
      state.carrierDecisionDelay = 0.28;
      state.stats.dribbles += 1;
      return;
    }
    let bestMateIdx = -1;
    let bestMateDist = 999;
    for (let i = 1; i < teammates.length; i += 1) {
      if (i === carrierIdx) continue;
      const d = Math.hypot(teammates[i].x - carrier.x, teammates[i].y - carrier.y);
      if (d < bestMateDist) {
        bestMateDist = d;
        bestMateIdx = i;
      }
    }
    if (bestMateIdx >= 0) {
      const m = teammates[bestMateIdx];
      const fbForward = (m.x - carrier.x) * dir;
      options.push({
        id: `pass_${bestMateIdx}`,
        idx: bestMateIdx,
        rawScore: 0.1,
        epv: 0,
        pComp: 0.8,
        flightType: 'ground_pass',
        passPattern: null,
        destX: m.x,
        destY: m.y,
        isRecycle: fbForward <= 0.025,
        isSwitch: false,
        isBoxCross: false,
        forwardDelta: fbForward,
        deltaXT: sampleExpectedThreat(isHome, m.x, m.y) - originXT,
        laneSafety: 0.65,
      });
    }
  }

  let chosen = selectSoftmax(options, carrier.lastActionId, nextSimRng(state), decisionTemp, 0);
  // v12.54 the read relay wins the tie: he has read the way out of the press (his read made the offer),
  // so the relay is played when it stands within a small margin of the best ball on (no RNG drawn)
  if (chosen && !escapeReads[chosen.idx]) {
    let relay: (typeof options)[number] | null = null;
    for (const o of options) {
      if (!escapeReads[o.idx] || o.pComp < ESCAPE_PICK_MIN_PCOMP) continue;
      if (o.epv < bestPassEpv - ESCAPE_PICK_SLACK) continue;
      if (!relay || o.epv > relay.epv) relay = o;
    }
    if (relay) {
      chosen = relay;
      state.stats.pressEscapeReadPicks = (state.stats.pressEscapeReadPicks ?? 0) + 1;
    }
  }
  // v12.39 the give-and-go won on value: play it with the chosen wall
  if (
    chosen?.isWallPass &&
    !wasPausaActive &&
    tryInitiateOneTwoWall({
      state,
      carrier,
      teammates,
      defenders,
      atkDoctrine,
      defDoctrine,
      forcedWallIdx: chosen.idx,
    })
  ) {
    return;
  }

  if (!chosen) return;
  carrier.lastActionId = chosen.id;

  if (chosen.passPattern) {
    state.stats.passPatternCountsById[chosen.passPattern] += 1;
  }
  if (chosen.passPattern === 'through_ball_lead') {
    state.stats.throughBallsAttempted += 1;
    if (teammates[chosen.idx].vx * dir > THROUGH_BALL_MIN_RUN_SPEED) {
      state.stats.throughBallsToLiveRuns += 1;
    }
  }

  if (
    urgency >= 0.35 &&
    (chosen.forwardDelta > 0.03 || chosen.isBoxCross || chosen.deltaXT >= 0.008)
  ) {
    state.stats.lateUrgentForwardPasses += 1;
  }

  const isMeaningfulProgression =
    chosen.isBoxCross || chosen.deltaXT >= 0.008 || chosen.forwardDelta >= 0.08;

  if (isMeaningfulProgression) {
    state.stallPassCount = 0;
    state.possessionStallTime = 0;
    if (chosen.deltaXT > 0.002) {
      state.stats.positiveXtPasses += 1;
    }
  } else if (chosen.isSwitch) {
    state.stallPassCount = Math.max(0, state.stallPassCount - 1);
    state.possessionStallTime *= 0.5;
  } else {
    state.stallPassCount += 1;
    if (state.stallPassCount > state.stats.maxConsecutiveStallPasses) {
      state.stats.maxConsecutiveStallPasses = state.stallPassCount;
    }
    const isBackPass = chosen.forwardDelta < -0.02;
    const isTouchlineTrap = Math.abs(chosen.destY - 0.5) > 0.34;
    if (isBackPass || isTouchlineTrap || state.stallPassCount >= 2) {
      if (state.pressTriggerTimer <= 0.15) {
        state.stats.pressingTriggersFired += 1;
      }
      state.pressTriggerTimer = Math.max(
        state.pressTriggerTimer,
        state.stallPassCount >= 3 ? 2.8 : 2.1,
      );
    }
  }

  state.stats.passDecisionsBySide[sideIdx] += 1;
  if (chosen.passPattern === 'through_ball_lead') state.stats.throughBallsBySide[sideIdx] += 1;
  if (chosen.isBoxCross) state.stats.earlyCrossesBySide[sideIdx] += 1;
  if (chosen.isRecycle && chosen.forwardDelta < -0.02) state.stats.safeBackPassesBySide[sideIdx] += 1;
  if (chosen.isBoxCross) {
    state.recycleCount = 0;
    state.stats.crossesAttempted += 1;
    if (isHome) state.stats.crossesBySlotHome[carrierIdx] += 1;
    else state.stats.crossesBySlotAway[carrierIdx] += 1;
    state.tacticalLabel = '측면 전환';
  } else if (chosen.isSwitch) {
    state.stats.switches += 1;
    if (isHome) state.stats.switchesBySlotHome[carrierIdx] += 1;
    else state.stats.switchesBySlotAway[carrierIdx] += 1;
    state.recycleCount = Math.max(0, state.recycleCount - 1);
    state.tacticalLabel = '측면 전환';
  } else if (chosen.isRecycle) {
    state.recycleCount += 1;
    state.stats.recycles += 1;
    state.tacticalLabel = carrierDepth < 0.38 ? '후방 빌드업' : '볼 순환';
  } else {
    if (isMeaningfulProgression) {
      state.recycleCount = 0;
    }
    if (state.transitionTimer > 0 && state.transitionTeamIsHome === isHome) {
      state.tacticalLabel = '역습 전환';
    } else if (chosen.flightType === 'through_ball') {
      state.tacticalLabel = '하프스페이스 침투';
    } else if (carrierDepth < 0.40) {
      state.tacticalLabel = '후방 빌드업';
    } else {
      state.tacticalLabel =
        Math.abs(chosen.destY - 0.5) > 0.30
          ? '측면 전환'
          : '볼 순환';
    }
  }
  state.tacticalLabelTeamIsHome = isHome;

  if (state.lastPasserIsHome === isHome && state.lastPasserIdx === chosen.idx) {
    state.stats.returnPasses += 1;
    if (isHome) {
      state.stats.returnPassesHome += 1;
      state.stats.returnPassesToSlotHome[chosen.idx] += 1;
    } else state.stats.returnPassesAway += 1;
  }
  if (isHome) {
    state.stats.passesBySlotHome[carrierIdx] += 1;
    state.stats.holdTimeSumBySlotHome[carrierIdx] += state.carrierHoldTimer;
    state.stats.holdTimeCountBySlotHome[carrierIdx] += 1;
  } else {
    state.stats.passesBySlotAway[carrierIdx] += 1;
  }
  state.lastPasserIsHome = isHome;
  state.lastPasserIdx = carrierIdx;

  // v12.32: every pass goes to its real receiver; interceptions happen in flight on real foot contact.
  // v12.33: the tendency chose this pass, the execution error comes from the passer's pas / cro,
  // the pressure on him, his legs and his link with the receiver (continuous, no threshold).
  // v12.39 composure: a calm passer shrugs off the man on him (and the clutch moment), a nervous one
  // snatches at it
  const pressureErr = clamp(
    Math.max(nearDefDist < 0.06 ? (0.06 - nearDefDist) / 0.06 : 0, clutchGamble * 0.3) *
      (1.2 - sockets.composureNorm * 0.8),
    0,
    1,
  );
  let passDestX = chosen.destX;
  let passDestY = chosen.destY;
  // v12.53 that error is how far off he tends to be, not how far off every pass is: most go close,
  // a clearly bad one is rare
  const errMag = Math.min(
    PASS_ERROR_MAX,
    resolvePassExecutionError(carrier, chosen.flightType, pressureErr, chosen.idx) * resolvePassErrorDraw(nextSimRng(state)),
  );
  if (errMag > 0.0015) {
    const errAng = nextSimRng(state) * Math.PI * 2;
    passDestX = clamp(passDestX + Math.cos(errAng) * errMag, 0.03, 0.97);
    passDestY = clamp(passDestY + Math.sin(errAng) * errMag, 0.05, 0.95);
  }
  // Wide play stays on the pitch (0.05-0.95) so passes never aim at the touchline paint
  passDestY = clamp(passDestY, 0.05, 0.95);
  const targetTeamIsHome: boolean = isHome;
  const targetIdx: number = chosen.idx;

  state.stats.passesAttempted += 1;
  // v12.46 build-up bookkeeping (lure, long ball over the press, bait release) and the escape relay
  {
    const receiver = teammates[chosen.idx];
    if (receiver) {
      noteBuildupPass({
        state,
        isHome,
        passer: carrier,
        receiver,
        isLong: chosen.flightType === 'long_switch',
        bypass,
      });
    }
    const esc = escapeReads[chosen.idx];
    if (esc) notePressEscapePass({ state, isHome, passerIdx: carrierIdx, receiverIdx: chosen.idx, read: esc });
  }
  // v12.39 pass and move: the passer does not admire his pass, he runs into the next space
  if (carrierIdx !== 0) carrier.postPassMoveTimer = chosen.isRecycle ? 0.9 : 1.3;
  // v12.54 give-and-go spin: tight-marked, he lays it off and spins round his marker for the return
  carrier.giveAndGoRun = null;
  if (carrierIdx !== 0 && chosen.flightType === 'ground_pass') {
    const receiver = teammates[chosen.idx];
    const accent = resolveTacticIdentityProfile(atkDoctrine, readTeamGear(state, isHome)).firstTime.giveAndGo;
    const spin = receiver && !receiver.sentOff ? planGiveAndGoSpin(state, carrier, receiver, isHome, defenders, accent) : null;
    if (spin) {
      carrier.giveAndGoRun = { x: spin.x, y: spin.y, until: state.simTime + GIVE_AND_GO_RUN_SEC };
      carrier.postPassMoveTimer = Math.max(carrier.postPassMoveTimer ?? 0, GIVE_AND_GO_RUN_SEC);
      setAgentPose(carrier, 'give_and_go_spin', 0.38, 'none');
      const tps = isHome ? state.stats.teamplayHome : state.stats.teamplayAway;
      if (tps) tps.giveAndGoSpins += 1;
      state.stats.giveAndGoSpins = (state.stats.giveAndGoSpins ?? 0) + 1;
    }
  }
  launchBallFlight({
    state,
    flightType: chosen.flightType,
    fromX: carrier.x,
    fromY: carrier.y,
    toX: passDestX,
    toY: passDestY,
    ctrlX: chosen.isSwitch ? (carrier.x + passDestX) * 0.5 + dir * 0.04 : undefined,
    ctrlY: chosen.isSwitch ? 0.5 : undefined,
    targetTeamIsHome,
    targetIdx,
    passerIsHome: isHome,
    passerIdx: carrierIdx,
    arcColor:
      chosen.flightType === 'long_switch'
        ? '#38bdf8'
        : chosen.flightType === 'through_ball'
          ? '#34d399'
          : undefined,
    passPattern: chosen.passPattern,
    // v12.58 the ball to the far post is hung up over the near men (a higher, longer arc)
    maxArcZ:
      chosen.isBoxCross && (chosen.farPostPull ?? 0) > 0
        ? resolveFarPostCrossArc(Math.hypot(passDestX - carrier.x, passDestY - carrier.y), chosen.farPostPull ?? 0)
        : undefined,
  });
  if (chosen.isBoxCross && (chosen.farPostPull ?? 0) >= 0.35) state.stats.farPostCrosses = (state.stats.farPostCrosses ?? 0) + 1;
}

/** v12.58 the far-post spot of a cross: ~8 m out, ~1.4 m beyond the far post (Law 1: 7.32 m goal). */
export const FAR_POST_CROSS_DEPTH = 0.925;
export const FAR_POST_CROSS_Y = 0.075;

/**
 * v12.58 where a cross to the far post goes and how much of the ball is aimed there (0..1): the share
 * grows as the man is central or already on the far side, can get to the spot while the ball hangs
 * (~6 m), and is a man for the air (a curve of aer); the side the ball comes from decides the far post.
 */
export function resolveFarPostCrossSpot(
  isHome: boolean,
  carrier: PlayerAgentState,
  mate: PlayerAgentState,
  defenders: PlayerAgentState[],
): { x: number; y: number; pull: number } {
  const farSide = carrier.y >= 0.5 ? -1 : 1;
  const x = atkX(isHome, FAR_POST_CROSS_DEPTH);
  const y = 0.5 + farSide * FAR_POST_CROSS_Y;
  // a man level with the middle can still peel off to it (half the pull), one on the far side all of it
  const onFar = clamp(((mate.y - 0.5) * farSide + 0.07) / 0.14, 0, 1);
  // he gets there while the ball hangs (~1.3 s): full within 4 m, nothing beyond 13 m
  const reachM = meterDist(x - mate.x, y - mate.y);
  const reachT = clamp((reachM - 4) / 9, 0, 1);
  const reach = 1 - reachT * reachT * (3 - 2 * reachT);
  const aer = mate.profile.attrs.aer ?? 60;
  const air = 1 / (1 + Math.exp(-(aer - 62) / 6));
  // a defender already standing on the spot takes most of it away (the near ball / his feet stay the picture)
  let nearestM = 99;
  for (let i = 1; i < defenders.length; i += 1) {
    if (defenders[i].sentOff) continue;
    nearestM = Math.min(nearestM, meterDist(x - defenders[i].x, y - defenders[i].y));
  }
  const free = 0.25 + 0.75 * clamp((nearestM - 1) / 3.5, 0, 1);
  const cro = carrier.profile.attrs.cro ?? 60;
  const vision = 0.6 + 0.4 / (1 + Math.exp(-(cro - 66) / 6));
  return { x, y, pull: clamp(onFar * reach * (0.5 + 0.5 * air) * free * vision, 0, 1) };
}

/** v12.58 the arc of a ball to the far post: the cross's own (dist x 1.4) lifted toward 0.8 by the pull. */
export function resolveFarPostCrossArc(dist: number, pull: number): number {
  const base = clamp(dist * 1.4, 0.4, 0.95);
  return clamp(lerp(base, Math.max(base, 0.8), clamp(pull, 0, 1)), 0.4, 0.95);
}

/** v12.46 elite 1v1 stalk: his man this far off (he has room to walk at him), IQ and a share of the time. */
export const STALK_1V1_MIN_DIST = 0.05;
export const STALK_1V1_MAX_DIST = 0.11;
export const STALK_1V1_MIN_IQ = 78;
export const STALK_1V1_CHANCE = 0.55;

/** v12.39 once the ball crosses a side's engagement line, its nearest man engages from at least this far. */
export const ENGAGEMENT_MIN_PRESS_RADIUS = 0.2;

// ============================================================================
// Expanded 22-Player Off-Ball Positioning & Pressing AI
// ============================================================================

/**
 * v12.32 pass-lane step-in: ONE defender of `isHome` near an opponent pass still in flight attacks the
 * point of its path he can reach first (the contact itself is resolved by the ball physics, never a
 * magnet). v12.38: radius 0.11 -> 0.18, and a defender who is no further from the pass (its path or
 * its destination) than the intended receiver + 0.03 goes for it flat out (`aggressive`): to the lane,
 * or to the destination for a 50:50. Nobody watches a pass go by.
 */
export function resolvePassLaneStepIn(
  state: PitchSimState,
  isHome: boolean,
): { idx: number; point: SimVec2; aggressive: boolean } | null {
  const b = state.ball;
  // v12.49 also during an open-play highlight's approach / route (nobody watches its passes go by;
  // the Director's own marker is steered by the Director and is skipped)
  const dir = state.director;
  const directorOpenPlay =
    dir !== null &&
    (dir.stage === 'approach' || dir.stage === 'execute_route') &&
    dir.pattern !== 'penalty_kick' &&
    dir.pattern !== 'corner_kick' &&
    dir.pattern !== 'direct_free_kick';
  if (
    (dir && !directorOpenPlay) ||
    state.restart ||
    b.ownerIdx !== null ||
    b.flightProgress >= INTERCEPT_MAX_PROGRESS ||
    b.flightType === 'shot' ||
    b.flightType === 'loose' ||
    b.lastTouchTeamIsHome !== !isHome ||
    b.passTargetTeamIsHome !== !isHome
  ) {
    return null;
  }
  const agents = isHome ? state.homeAgents : state.awayAgents;
  const oppAgents = isHome ? state.awayAgents : state.homeAgents;
  const pNow = b.flightProgress;
  const receiver = b.passTargetIdx !== null ? oppAgents[b.passTargetIdx] : undefined;
  const atkDist = receiver ? Math.hypot(b.destX - receiver.x, b.destY - receiver.y) : 9;
  let bestReach = 999;
  let bestClosest = 9;
  let best: { idx: number; point: SimVec2; aggressive: boolean } | null = null;
  for (let i = 1; i < agents.length; i += 1) {
    if (dir && dir.isHomeAttack !== isHome && i === dir.defenderIdx) continue;
    const a = agents[i];
    const runSpeed = Math.max(0.08, a.profile.baseMaxSpeed) * PASS_PATH_DEFENDER_SPEED_MULT;
    let myReach = 999;
    let myNear = 9;
    let myPoint: SimVec2 | null = null;
    let nearPoint: SimVec2 | null = null;
    for (let k = 1; k <= 6; k += 1) {
      const u = pNow + ((INTERCEPT_MAX_PROGRESS - pNow) * k) / 6;
      if (u < INTERCEPT_MIN_PROGRESS) continue;
      const pt = predictFlightPoint(b, u);
      if (pt.z > INTERCEPT_MAX_Z) continue;
      const d = Math.hypot(pt.x - a.x, pt.y - a.y);
      if (d > PASS_LANE_STEP_IN_RADIUS) continue;
      if (d < myNear) {
        myNear = d;
        nearPoint = { x: pt.x, y: pt.y };
      }
      const ballTime = (u - pNow) * b.flightDuration;
      const reachTime = d / runSpeed;
      if (reachTime <= ballTime + 0.05 && reachTime < myReach) {
        myReach = reachTime;
        myPoint = { x: pt.x, y: pt.y };
      }
    }
    const dDest = Math.hypot(b.destX - a.x, b.destY - a.y);
    const closest = Math.min(myNear, dDest);
    if (closest > PASS_LANE_STEP_IN_RADIUS) continue;
    const aggressive = closest < atkDist + PASS_LANE_STEP_IN_CLOSER_MARGIN;
    // Only the destination is in range and the receiver is nearer: nothing to step into
    if (!nearPoint && !aggressive) continue;
    // Prefer a point he can get to before the ball; otherwise whoever is nearest the pass
    const score = myPoint ? myReach : 10 + closest;
    if (score < bestReach || (score === bestReach && closest < bestClosest)) {
      bestReach = score;
      bestClosest = closest;
      const point =
        myPoint ??
        (aggressive && dDest <= myNear ? { x: b.destX, y: b.destY } : nearPoint ?? { x: b.destX, y: b.destY });
      best = { idx: i, point, aggressive };
    }
  }
  return best;
}

/**
 * v12.76 a defending man's steering, with the last-ditch chase blended in when a break is on (the men he
 * is past sprint at his shoulder, the last man gives ground on his line to goal).
 */
function applyBreakChaseSteering(
  frame: BreakChaseFrame | null,
  carrier: PlayerAgentState | null,
  isHome: boolean,
  idx: number,
  params: Parameters<typeof applyAgentSteering>[0],
): void {
  if (!frame || !carrier) {
    applyAgentSteering(params);
    return;
  }
  const bc = applyBreakChaseToDefender({
    frame,
    isHome,
    idx,
    agent: params.agent,
    carrier,
    targetX: params.targetX,
    targetY: params.targetY,
    sprintDemand: params.sprintDemand,
  });
  if (bc.role === null) {
    applyAgentSteering(params);
    return;
  }
  applyAgentSteering({
    ...params,
    targetX: bc.x,
    targetY: bc.y,
    sprintDemand: bc.sprintDemand,
    pursuitVel: bc.pursuitVel ?? params.pursuitVel,
    isJockeying: bc.noJockey ? false : params.isJockeying,
    noArriveSlowdown: bc.role === 'chase' ? true : params.noArriveSlowdown,
  });
}

export function updateTeamAgentsTactical(params: {
  state: PitchSimState;
  isHome: boolean;
  effDt: number;
  territorialShiftX: number;
}) {
  const { state, isHome, effDt, territorialShiftX } = params;
  const agents = isHome ? state.homeAgents : state.awayAgents;
  const oppAgents = isHome ? state.awayAgents : state.homeAgents;
  const doctrine = isHome ? state.homeDoctrine : state.awayDoctrine;
  const oppDoctrine = isHome ? state.awayDoctrine : state.homeDoctrine;
  // v12.55 a live attack's build-up is open play for everybody the Director does not move itself
  const noCue = isLiveOpenPlay(state);

  // Use cached formation coordinates, rebuilding ONLY when formationId changes
  const cache = isHome ? state.homeFormationCache : state.awayFormationCache;
  if (cache.formationId !== doctrine.formation) {
    cache.formationId = doctrine.formation;
    cache.coords = buildBaseFormationCoords(doctrine.formation, isHome);
  }
  const base = cache.coords;

  const hasBall = state.possessionIsHome === isHome;
  // v12.42 a pressed keeper on the ball decides quickly
  capPressedKeeperDecision(state, isHome);
  const dir = isHome ? 1 : -1;
  const ballDepth = isHome ? state.ball.x : 1 - state.ball.x;
  const oppBacklineX = getDefensiveBacklineX(oppAgents, !isHome);
  // v12.42 Law 11: the live offside line (second-last opponent / ball / halfway) everybody reads.
  // A line stepping up is read ahead (where it will be in 0.35 s), so nobody is left behind it.
  const offsideLineNowX = computeOffsideLineX(oppAgents, state.ball.x, isHome);
  const offsideLineAheadX = computeOffsideLineX(
    oppAgents.map((o) => ({ x: o.x + o.vx * OFFSIDE_LINE_LOOKAHEAD_SEC, y: o.y })),
    state.ball.x,
    isHome,
  );
  const offsideLineX =
    getAttackDepth(isHome, offsideLineAheadX) < getAttackDepth(isHome, offsideLineNowX)
      ? offsideLineAheadX
      : offsideLineNowX;
  const myGegenpressActive = isHome
    ? state.homeGegenpressTimer > 0
    : state.awayGegenpressTimer > 0;

  let mode: 'buildup' | 'progression' | 'defend' | 'transition_attack' | 'transition_defend';
  if (hasBall) {
    if (state.transitionTimer > 0 && state.transitionTeamIsHome === isHome) {
      mode = 'transition_attack';
    } else {
      mode = ballDepth < 0.44 ? 'buildup' : 'progression';
    }
  } else if (state.transitionTimer > 0 && state.transitionTeamIsHome !== isHome) {
    mode = 'transition_defend';
  } else {
    mode = 'defend';
  }

  // v12.39 team block envelope (lines, span, engagement line) for this ball depth / phase / tactic
  const blockEnvelope = resolveTeamBlockEnvelope({
    ballOwnDepth: ballDepth,
    inPossession: hasBall,
    doctrine,
    stepUp: !hasBall && state.pressTriggerTimer > 0,
  });
  // Engagement line: the ball owned by them at or below it = this side engages (counter 0.48 ... gegen 0.78)
  const ballOwnedByOpp = state.ball.ownerIdx !== null && state.ball.ownerTeamIsHome === !isHome;
  const engagementActive =
    !hasBall && ballOwnedByOpp && ballDepth <= blockEnvelope.engagementDepth;
  // v12.45 (freeze fix) while the Director plays the approach / route of an open-play highlight the
  // defending side stays alive: it presses and contains goal-side (no tackle: the record's outcome
  // is guarded by the Director), the keeper narrows the angle
  const dirNow = state.director;
  const directorLivePress =
    !hasBall &&
    dirNow !== null &&
    !dirNow.live &&
    dirNow.isHomeAttack !== isHome &&
    (dirNow.stage === 'approach' || dirNow.stage === 'execute_route') &&
    dirNow.pattern !== 'penalty_kick' &&
    dirNow.pattern !== 'corner_kick' &&
    dirNow.pattern !== 'direct_free_kick';
  // v12.76 the last-ditch chase: a man breaking at goal with few left goal-side (null when no break)
  const breakChase = hasBall ? null : resolveBreakChaseFrame(state, isHome, agents, oppAgents);
  const breakCarrier = breakChase ? oppAgents[breakChase.carrierIdx] ?? null : null;
  if (breakChase) state.stats.breakChaseTicks = (state.stats.breakChaseTicks ?? 0) + 1;
  const pressTriggered =
    !hasBall &&
    noCue &&
    (myGegenpressActive ||
      state.pressTriggerTimer > 0 ||
      state.stallPassCount >= 2 ||
      state.possessionStallTime >= 2.8 ||
      Math.abs(state.ball.y - 0.5) > 0.34);
  // Above the engagement line and nothing to trigger on: one forward screens (cover shadow), nobody hunts
  const screenOnly = !hasBall && ballOwnedByOpp && !engagementActive && !pressTriggered;

  const effectivePressRadius = pressTriggered
    ? clamp(
        doctrine.pressTriggerRadius +
          (myGegenpressActive ? 0.14 : state.stallPassCount >= 3 ? 0.16 : 0.10),
        0.22,
        0.56,
      )
    : engagementActive
      ? Math.max(doctrine.pressTriggerRadius, ENGAGEMENT_MIN_PRESS_RADIUS)
      : doctrine.pressTriggerRadius;

  const directorAllowsLooseChase =
    noCue ||
    directorLivePress ||
    (state.director !== null &&
      state.director.stage === 'reveal' &&
      state.director.outcome !== 'goal' &&
      state.director.outcome !== 'var_offside');

  // v12.45 (freeze fix) from the very first frame of a loose / bouncing ball the two nearest of each
  // side race to where they can meet it (its landing spot / the reachable point of its roll) - no
  // 0.45 s wait. The keeper's own rush-out stays his decision (stepGoalkeeperIntelligence).
  let looseChaserIdx = -1;
  let looseChaser2Idx = -1;
  const looseMeet: (SimVec2 | null)[] = [];
  if (
    isLooseBall(state.ball) &&
    directorAllowsLooseChase &&
    !state.restart &&
    !isBallOutOfPlay(state.ball)
  ) {
    let best = 999;
    let second = 999;
    for (let i = 1; i < 11; i += 1) {
      const meet = predictLooseBallMeetPoint(state.ball, agents[i], LOOSE_CHASE_SPEED_BOOST);
      looseMeet[i] = meet;
      const d = Math.hypot(agents[i].x - meet.x, agents[i].y - meet.y);
      if (d < best) {
        second = best;
        looseChaser2Idx = looseChaserIdx;
        best = d;
        looseChaserIdx = i;
      } else if (d < second) {
        second = d;
        looseChaser2Idx = i;
      }
    }
    if (looseChaser2Idx >= 0 && second > LOOSE_SECOND_CHASER_MAX_DIST) looseChaser2Idx = -1;
  }
  // v12.53 defending a highlight: a race he can win (or draw) is run flat out; a ball their man will
  // have first is closed down goal-side when he is not far behind; otherwise he keeps his place
  let looseCloseDownAt: SimVec2 | null = null;
  let looseHoldShape = false;
  if (looseChaserIdx >= 0 && directorLivePress) {
    const looseEta = (ag: PlayerAgentState, meet: SimVec2) =>
      resolveRunnerReachSec(ag, meet, Math.max(0.08, ag.profile.baseMaxSpeed) * 1.1 * LOOSE_CHASE_SPEED_BOOST);
    let atkEta = Number.POSITIVE_INFINITY;
    for (let k = 1; k < oppAgents.length; k += 1) {
      const opp = oppAgents[k];
      if (opp.sentOff) continue;
      atkEta = Math.min(atkEta, looseEta(opp, predictLooseBallMeetPoint(state.ball, opp, LOOSE_CHASE_SPEED_BOOST)));
    }
    const firstMeet = looseMeet[looseChaserIdx] ?? { x: state.ball.x, y: state.ball.y };
    const firstEta = looseEta(agents[looseChaserIdx], firstMeet);
    if (
      looseChaser2Idx >= 0 &&
      looseEta(agents[looseChaser2Idx], looseMeet[looseChaser2Idx] ?? firstMeet) > atkEta + LOOSE_DEF_CONTEST_SLACK_SEC
    ) {
      looseChaser2Idx = -1;
    }
    if (firstEta > atkEta + LOOSE_DEF_CONTEST_SLACK_SEC) {
      if (firstEta <= atkEta + LOOSE_DEF_CLOSE_DOWN_SEC) {
        const gx = (isHome ? 0 : 1) - firstMeet.x;
        const gy = 0.5 - firstMeet.y;
        const gM = Math.max(1e-6, meterDist(gx, gy));
        looseCloseDownAt = {
          x: firstMeet.x + (gx * LOOSE_DEF_CLOSE_DOWN_GOAL_SIDE_M) / gM,
          y: firstMeet.y + (gy * LOOSE_DEF_CLOSE_DOWN_GOAL_SIDE_M) / gM,
        };
      } else {
        looseChaserIdx = -1;
        looseHoldShape = true;
      }
    }
  }

  // v12.32 pass-lane step-in (v12.38: 0.18 radius, flat out when no further than the receiver)
  const stepIn = resolvePassLaneStepIn(state, isHome);
  const stepInIdx = stepIn ? stepIn.idx : -1;
  const stepInPoint: SimVec2 | null = stepIn ? stepIn.point : null;
  const stepInAggressive = stepIn ? stepIn.aggressive : false;

  // v12.32 6-yard box: keeper + at most 2 (3 with the ball in the 6-yard box) outfielders inside it;
  // everyone else holds the penalty-spot band or the far-post / arc band instead of piling onto the line
  const sixYardOverflow = new Map<number, number>();
  {
    const ballOwnDepth = getAttackDepth(!isHome, state.ball.x);
    const maxInside =
      ballOwnDepth < SIX_YARD_OWN_DEPTH && Math.abs(state.ball.y - 0.5) <= SIX_YARD_HALF_WIDTH ? 3 : 2;
    const inside: { idx: number; d: number }[] = [];
    for (let i = 1; i < 11; i += 1) {
      const a = agents[i];
      const tgtDepth = getAttackDepth(!isHome, a.targetX);
      const posDepth = getAttackDepth(!isHome, a.x);
      const inBand =
        (posDepth < SIX_YARD_OWN_DEPTH && Math.abs(a.y - 0.5) <= SIX_YARD_HALF_WIDTH) ||
        (tgtDepth < SIX_YARD_OWN_DEPTH && Math.abs(a.targetY - 0.5) <= SIX_YARD_HALF_WIDTH);
      if (inBand) {
        inside.push({ idx: i, d: Math.hypot(a.x - state.ball.x, a.y - state.ball.y) });
      }
    }
    inside.sort((p, q) => p.d - q.d);
    for (let k = maxInside; k < inside.length; k += 1) {
      sixYardOverflow.set(inside[k].idx, k - maxInside);
    }
  }

  // v12.44 counter identity: the forwards this side leaves waiting up the pitch (resolved before the
  // press jobs, so the cover / shadow job goes to somebody else)
  const frontWaiterIdxs =
    !hasBall && noCue && !state.restart
      ? resolveFrontWaiterIdxs({
          agents,
          profile: resolveTacticIdentityProfile(doctrine, readTeamGear(state, isHome)),
          isHome,
          ballDepth,
          baseCoords: base,
        })
      : [];

  // v12.46 pressing system of this side (man-to-man / zonal block) for this tick
  const pressPlan = buildPressingPlan({
    state,
    isHome,
    agents,
    oppAgents,
    doctrine,
    tickIdx: Math.floor(state.simTime * 60),
    dt: effDt,
  });

  const presserIndices = new Set<number>();
  let primaryPresserIdx = -1;
  let secondaryPresserIdx = -1;
  let coverDefenderIdx = -1;
  let shadowDefenderIdx = -1;
  let coverShadowOutlet: SimVec2 | null = null;
  let flankDoubleTeamNeeded = false;

  // A defender locked in a physical duel already is this team's engaged presser
  const duelDefenderIdx =
    state.activeDuel && state.activeDuel.carrierIsHome !== isHome ? state.activeDuel.defenderIdx : -1;

  if (!hasBall && (noCue || directorLivePress) && !state.restart && looseChaserIdx < 0 && !looseHoldShape) {
    const pressScores: { idx: number; score: number }[] = [];
    for (let i = 1; i < 11; i += 1) {
      if (i === duelDefenderIdx) continue;
      if (screenOnly) {
        const sp = agents[i].profile.subPosition;
        if (sp !== 'ST' && sp !== 'LW' && sp !== 'RW' && sp !== 'CAM') continue;
      }
      const d = Math.hypot(agents[i].x - state.ball.x, agents[i].y - state.ball.y);
      if (d <= effectivePressRadius) {
        const score =
          (effectivePressRadius - d) * 3.0 +
          agents[i].profile.pressEagerness * 0.45 +
          doctrine.attackUrgency * 0.35 +
          (myGegenpressActive ? 0.32 : pressTriggered ? 0.25 : 0) -
          (agents[i].profile.subPosition === 'CB' ? 0.35 : 0) +
          // v12.51 the ball-winning anchor is the one who steps out to a carrier in the middle
          (agents[i].profile.assignedRole === 'ball_winner_anchor' && Math.abs(state.ball.y - 0.5) < ANCHOR_ENGAGE_MAX_OFF_CENTRE
            ? ANCHOR_PRESS_SCORE_BONUS
            : 0);
        pressScores.push({ idx: i, score });
      }
    }
    pressScores.sort((a, b) => b.score - a.score);

    flankDoubleTeamNeeded =
      Math.abs(state.ball.y - 0.5) > 0.34 &&
      pressScores.length >= 2 &&
      state.ball.ownerTeamIsHome === !isHome;

    // Delay-Cover-Balance: strict 1 primary presser (max 2 ONLY on gegenpress, a flank double-team or a
    // trap); above the engagement line nobody presses, the nearest forward screens the outlet instead.
    // v12.78 the doctrine's pressers count decides the rest: a one-presser block (low block, 잠그기)
    // only doubles a winger in its own half; a three-presser side springs a second man on a trigger
    // (back pass, stalled build-up, touchline) in the opponent's half.
    const doublesWide = flankDoubleTeamNeeded && (doctrine.pressersCount >= 2 || ballDepth <= 0.5);
    const springsTrap =
      doctrine.pressersCount >= 3 && pressTriggered && ballDepth > 0.5 && pressScores.length >= 2;
    const maxLivePressers = screenOnly
      ? 0
      : Math.max(
          0,
          (myGegenpressActive || doublesWide || springsTrap
            ? Math.min(2, pressScores.length)
            : Math.min(1, pressScores.length)) - (duelDefenderIdx >= 0 ? 1 : 0),
        );

    for (let k = 0; k < maxLivePressers; k += 1) {
      presserIndices.add(pressScores[k].idx);
    }
    if (duelDefenderIdx >= 0) {
      primaryPresserIdx = duelDefenderIdx;
    } else if (maxLivePressers >= 1 && pressScores.length > 0) {
      primaryPresserIdx = pressScores[0].idx;
    }
    if (maxLivePressers >= 2 && pressScores.length > 1) {
      secondaryPresserIdx = pressScores[1].idx;
    }

    // the cover and the outlet shadow never take a waiting forward (he may still be the presser)
    const jobScores =
      frontWaiterIdxs.length > 0
        ? pressScores.filter((p, k) => k < maxLivePressers || !frontWaiterIdxs.includes(p.idx))
        : pressScores;
    if (jobScores.length > maxLivePressers) {
      coverDefenderIdx = jobScores[maxLivePressers].idx;
    } else if (primaryPresserIdx >= 0) {
      let bestCoverD = 999;
      for (let i = 1; i < 11; i += 1) {
        if (presserIndices.has(i) || frontWaiterIdxs.includes(i)) continue;
        const cd = Math.hypot(agents[i].x - state.ball.x, agents[i].y - state.ball.y);
        if (cd < bestCoverD && cd < 0.42) {
          bestCoverD = cd;
          coverDefenderIdx = i;
        }
      }
    }

    if (jobScores.length > maxLivePressers + 1) {
      shadowDefenderIdx = jobScores[maxLivePressers + 1].idx;
    }
    if (screenOnly) {
      coverDefenderIdx = -1;
      shadowDefenderIdx = pressScores.length > 0 ? pressScores[0].idx : -1;
    }

    if (
      (primaryPresserIdx >= 0 || screenOnly) &&
      state.ball.ownerTeamIsHome === !isHome &&
      state.ball.ownerIdx !== null
    ) {
      const oppCarrierIdx = state.ball.ownerIdx;
      const oppCarrier = oppAgents[oppCarrierIdx];
      const oppDir = !isHome ? 1 : -1;
      let bestOutletDist = 999;
      for (let j = 1; j < oppAgents.length; j += 1) {
        if (j === oppCarrierIdx) continue;
        const m = oppAgents[j];
        const fwd = (m.x - oppCarrier.x) * oppDir;
        if (fwd < -0.06 || fwd > 0.24) continue;
        const d = Math.hypot(m.x - oppCarrier.x, m.y - oppCarrier.y);
        if (d > 0.06 && d < 0.34 && d < bestOutletDist) {
          bestOutletDist = d;
          coverShadowOutlet = { x: m.x, y: m.y };
        }
      }
    }
  }

  // v12.46 the pressing system shapes the press jobs: under man-to-man the man marking their carrier is
  // the presser (no cover / shadow: everybody has a man); a broken press delays instead of hunting; the
  // zonal block bites once their man on the ball has one way out
  const biteIdx = readPressingBiteIdx(pressPlan);
  if (pressPlan && !directorLivePress && looseChaserIdx < 0 && duelDefenderIdx < 0) {
    if (pressPlan.manActive) {
      const marker = readCarrierMarkerIdx(
        pressPlan,
        state.ball.ownerTeamIsHome === !isHome ? state.ball.ownerIdx : null,
      );
      if (marker > 0) {
        if (primaryPresserIdx >= 0 && primaryPresserIdx !== marker) presserIndices.delete(primaryPresserIdx);
        presserIndices.add(marker);
        primaryPresserIdx = marker;
      }
      coverDefenderIdx = -1;
      shadowDefenderIdx = -1;
    } else if (pressPlan.broken && ballDepth >= 0.42) {
      presserIndices.clear();
      primaryPresserIdx = -1;
      secondaryPresserIdx = -1;
      coverDefenderIdx = -1;
      shadowDefenderIdx = -1;
    }
    if (biteIdx > 0) {
      presserIndices.add(biteIdx);
      // v12.48 Delay-Cover-Balance never goes above two men on the ball: the zonal bite takes the
      // second presser's job (a gegenpress pair plus the bite was a three-man swarm)
      if (presserIndices.size > 2 && secondaryPresserIdx > 0 && secondaryPresserIdx !== biteIdx) {
        presserIndices.delete(secondaryPresserIdx);
        secondaryPresserIdx = biteIdx;
      }
      if (primaryPresserIdx < 0) primaryPresserIdx = biteIdx;
      if (coverDefenderIdx === biteIdx || coverDefenderIdx === pressPlan.chainIdx) coverDefenderIdx = -1;
      if (shadowDefenderIdx === biteIdx || shadowDefenderIdx === pressPlan.chainIdx) shadowDefenderIdx = -1;
    }
  }

  // v12.48 the man a due booking belongs to goes in on their man on the ball himself (the foul that
  // follows has to be a real challenge, never a whistle for somebody 30 m away)
  const hunter = state.cardFoulHunter;
  let cardHunterIdx = -1;
  if (
    hunter &&
    hunter.isHome === isHome &&
    hunter.idx > 0 &&
    hunter.idx !== duelDefenderIdx &&
    !hasBall &&
    !state.restart &&
    noCue &&
    looseChaserIdx < 0 &&
    state.ball.ownerTeamIsHome === !isHome &&
    state.ball.ownerIdx !== null &&
    state.ball.ownerIdx !== 0 &&
    Math.hypot(agents[hunter.idx].x - state.ball.x, agents[hunter.idx].y - state.ball.y) <= CARD_FOUL_HUNT_RANGE
  ) {
    if (!presserIndices.has(hunter.idx)) {
      // he and at most the previous primary: Delay-Cover-Balance stays at two men on the ball
      for (const p of presserIndices) if (p !== primaryPresserIdx) presserIndices.delete(p);
      presserIndices.add(hunter.idx);
    }
    if (primaryPresserIdx !== hunter.idx) {
      secondaryPresserIdx = primaryPresserIdx;
      primaryPresserIdx = hunter.idx;
    }
    if (coverDefenderIdx === hunter.idx) coverDefenderIdx = -1;
    if (shadowDefenderIdx === hunter.idx) shadowDefenderIdx = -1;
    cardHunterIdx = hunter.idx;
  }

  // v12.84.0 the breakwater core axis goes in first on the man carrying it into the danger zone in
  // front of our box (goal-side, the same two-men-on-the-ball rule; a due booking keeps its man)
  const breakwater = findCoreAxisAgent(agents, 'breakwater');
  let breakwaterOnBall = false;
  if (
    breakwater &&
    cardHunterIdx < 0 &&
    breakwater.slotIndex > 0 &&
    breakwater.slotIndex !== duelDefenderIdx &&
    !hasBall &&
    !state.restart &&
    noCue &&
    looseChaserIdx < 0 &&
    state.ball.ownerTeamIsHome === !isHome &&
    state.ball.ownerIdx !== null &&
    state.ball.ownerIdx !== 0 &&
    shouldBreakwaterStepIn(breakwater, oppAgents[state.ball.ownerIdx])
  ) {
    const bwIdx = breakwater.slotIndex;
    if (!presserIndices.has(bwIdx)) {
      for (const p of presserIndices) if (p !== primaryPresserIdx) presserIndices.delete(p);
      presserIndices.add(bwIdx);
    }
    if (primaryPresserIdx !== bwIdx) {
      secondaryPresserIdx = primaryPresserIdx;
      primaryPresserIdx = bwIdx;
    }
    if (coverDefenderIdx === bwIdx) coverDefenderIdx = -1;
    if (shadowDefenderIdx === bwIdx) shadowDefenderIdx = -1;
    breakwaterOnBall = true;
  }
  {
    // the onset of each step-in is counted once (telemetry only)
    const coreLedger = ensureCoreAxisLedger(state);
    const side = isHome ? 0 : 1;
    const active = (coreLedger.breakwaterActiveBySide ??= [false, false]);
    if (breakwaterOnBall && !active[side]) coreLedger.breakwaterStepIns[side] += 1;
    active[side] = breakwaterOnBall;
  }

  const carrier =
    hasBall && state.ball.ownerTeamIsHome === isHome && state.ball.ownerIdx !== null
      ? agents[state.ball.ownerIdx]
      : null;

  // v12.42 ball-zone spacing: the carrier keeps one short option close; every other team-mate offers
  // (or holds the block) from 12 m+ instead of crowding the ball
  let shortOptionIdx = -1;
  if (carrier) {
    let bestShort = 999;
    for (let j = 1; j < 11; j += 1) {
      if (j === carrier.slotIndex) continue;
      const d = Math.hypot(agents[j].x - carrier.x, agents[j].y - carrier.y);
      if (d < bestShort) {
        bestShort = d;
        shortOptionIdx = j;
      }
    }
  }
  const ballOwnDepth = 1 - getAttackDepth(isHome, state.ball.x);

  // Detect Lavolpiana 3-2 / 2-3 buildup drop & synchronized CB offside trap step
  // v12.44: the tactic identity decides it - possession always drops a pivot (a CM if no CDM),
  // gegenpressing / counter only a regista or anchor, wing play / balanced any pivot
  const grammarProfile = resolveTacticIdentityProfile(doctrine, readTeamGear(state, isHome));
  let lavolpianaSlot = -1;
  const overlapTakenSides = new Set<number>();
  if (hasBall && mode === 'buildup' && ballDepth < grammarProfile.lavolpianaMaxDepth && noCue) {
    lavolpianaSlot = resolveLavolpianaCandidate(agents, grammarProfile, carrier ? carrier.slotIndex : -1);
  }
  // v12.46 build-up frame (+1 back unit, CB width, shape) and the press-escape picture of this side
  const buildupFrame = buildBuildupFrame({
    state,
    isHome,
    agents,
    oppAgents,
    doctrine,
    carrier: hasBall ? carrier : null,
    lavolpianaSlot,
    tickIdx: Math.floor(state.simTime * 60),
  });
  refreshPressEscapePicture({
    state,
    isHome,
    agents,
    oppAgents,
    carrier: hasBall ? carrier : null,
    tickIdx: Math.floor(state.simTime * 60),
  });

  const teamCbLineX = getTeamCbLineX(agents, isHome);
  const prevTeamLine = isHome ? state.lastTeamBacklineXHome : state.lastTeamBacklineXAway;
  const ballRetreating = state.ball.vx * dir > 0.025; // ball traveling away from my goal toward opp
  // v12.84.0 the line commander core axis (while on): one line, readier and harder to step, tighter to it
  const lineMarshal = resolveLineMarshalLift(agents);
  const lineDisc = doctrine.lineDiscipline + lineMarshal.discLift;
  const offsideTrapActive =
    !hasBall &&
    noCue &&
    lineDisc >= 0.62 &&
    (ballRetreating || state.ball.ownerTeamIsHome !== isHome) &&
    getAttackDepth(isHome, teamCbLineX) >= 0.24;
  // v12.42.1 a disciplined line also steps up together as their passer shapes to play it (the trap)
  const trapOnRelease =
    !hasBall &&
    noCue &&
    lineDisc >= 0.62 &&
    state.ball.ownerTeamIsHome === !isHome &&
    state.carrierDecisionDelay - state.carrierHoldTimer < TRAP_ON_RELEASE_READ_SEC * lineMarshal.readWindowMult;
  // ... the higher the line plays, the harder it steps
  const trapStep =
    (trapOnRelease
      ? OFFSIDE_TRAP_STEP + Math.max(0, doctrine.defensiveLineOffset) * TRAP_ON_RELEASE_STEP_PER_LINE
      : OFFSIDE_TRAP_STEP) * lineMarshal.trapStepMult;
  const steppedBacklineX = offsideTrapActive
    ? clamp(teamCbLineX + dir * trapStep, 0.16, 0.84)
    : teamCbLineX;
  if (offsideTrapActive && Math.abs(steppedBacklineX - prevTeamLine) > 0.002) {
    state.stats.offsideTrapSteps += 1;
  }
  // v12.84.0 each time the line steps up together as their passer shapes to play it (the onset)
  {
    const coreLedger = ensureCoreAxisLedger(state);
    const side = isHome ? 0 : 1;
    const stepping = offsideTrapActive && trapOnRelease;
    if (stepping && !coreLedger.trapActiveBySide[side]) coreLedger.trapStepsBySide[side] += 1;
    coreLedger.trapActiveBySide[side] = stepping;
  }
  if (isHome) state.lastTeamBacklineXHome = steppedBacklineX;
  else state.lastTeamBacklineXAway = steppedBacklineX;

  const tickIdx = Math.floor(state.simTime * 60);

  const allowedBoxAttackers = new Set<number>();
  if (hasBall && noCue && ballDepth >= 0.56) {
    const maxBoxAttackers =
      doctrine.attackUrgency >= 0.45 || doctrine.cbBoxJoin ? 4 : 3;
    const boxCandidates: { idx: number; score: number }[] = [];
    for (let k = 1; k < 11; k += 1) {
      const a = agents[k];
      const d = getAttackDepth(isHome, a.x);
      let sc =
        d * 1.4 +
        a.profile.boxCrashBias * 0.55 +
        (a.profile.assignedRole === 'target_man' ||
        a.profile.assignedRole === 'line_breaker_st' ||
        a.profile.assignedRole === 'inside_forward' ||
        a.profile.assignedRole === 'mezzala' ||
        a.profile.assignedRole === 'shadow_striker' ||
        a.profile.assignedRole === 'box_to_box'
          ? 0.25
          : 0);
      if (
        a.profile.subPosition === 'CB' ||
        a.profile.assignedRole === 'regista' ||
        a.profile.assignedRole === 'ball_winner_anchor'
      ) {
        sc -= 0.85;
      }
      if (carrier && carrier.slotIndex === k) {
        sc += 1.2;
      }
      boxCandidates.push({ idx: k, score: sc });
    }
    boxCandidates.sort((a, b) => b.score - a.score);
    for (let k = 0; k < Math.min(maxBoxAttackers, boxCandidates.length); k += 1) {
      allowedBoxAttackers.add(boxCandidates[k].idx);
    }
  }

  // v12.51 our cross is in the air: the men up there attack the near post, the far post and the spot
  // (and one holds the edge for the cut-back / second ball) instead of drifting back into shape
  const crossAttackSpots = resolveCrossAttackSpots(state, agents, isHome);

  // v12.39 all 11 formation anchors first, then the team block envelope and its line invariants
  const rawAnchors: SimVec2[] = [];
  for (let i = 0; i < 11; i += 1) {
    rawAnchors.push(
      computeDynamicFormationTarget({
        slotIndex: i,
        base: base[i],
        isHome,
        mode,
        ball: { x: state.ball.x, y: state.ball.y },
        doctrine,
        profile: agents[i].profile,
        territorialShiftX,
        simTime: state.simTime,
      }),
    );
  }
  const teamAnchors = state.restart
    ? rawAnchors
    : applyTeamBlockEnvelope({
        anchors: rawAnchors,
        profiles: agents.map((a) => a.profile),
        isHome,
        envelope: blockEnvelope,
      }).anchors;
  // v12.39 3-wave counter: forwards go at once, midfield joins after ~1.4s, full-backs after ~2.8s
  const counterWave =
    mode === 'transition_attack' ? resolveTransitionWindowSec(doctrine) - state.transitionTimer : -1;
  if (counterWave >= 0) {
    for (let i = 1; i < 11; i += 1) {
      const sp = agents[i].profile.subPosition;
      const front = sp === 'ST' || sp === 'LW' || sp === 'RW';
      const mid = sp === 'CAM' || sp === 'CM' || sp === 'LM' || sp === 'RM';
      const wide = sp === 'LB' || sp === 'RB' || sp === 'LWB' || sp === 'RWB';
      const push = front ? 0.1 : mid && counterWave >= 1.4 ? 0.08 : wide && counterWave >= 2.8 ? 0.09 : 0;
      if (push > 0) teamAnchors[i] = { x: clamp(teamAnchors[i].x + dir * push, 0.06, 0.94), y: teamAnchors[i].y };
    }
  }

  // v12.44 shared tactical grammar: this side's identity shape on the anchors, then its frame
  // (rest defence, 3v2 third man, weak-side ace, vacant lane, flank rotation)
  const grammarFrame = buildTeamGrammarFrame({
    state,
    isHome,
    agents,
    oppAgents,
    doctrine,
    hasBall,
    carrier: carrier ?? null,
    mode,
    ballDepth,
    tickIdx,
    anchors: teamAnchors,
    shortOptionIdx,
    dt: effDt,
  });
  if (grammarFrame.live && !hasBall) grammarFrame.frontWaiterIdxs = frontWaiterIdxs;
  if (grammarFrame.live) {
    const shaped = applyGrammarAnchors({
      frame: grammarFrame,
      anchors: teamAnchors,
      agents,
      state,
      counterPressActive: myGegenpressActive,
    });
    for (let i = 1; i < 11; i += 1) teamAnchors[i] = shaped[i];
  }
  // v12.46 zonal block: the nine slide with the centre-forward compass (as sharply as each reads it)
  if (!state.restart) applyZonalBlockSlide({ plan: pressPlan, anchors: teamAnchors, agents, doctrine, state, isHome });

  // v12.40 relational spatial intelligence: one team-wide reading of carrier / team-mates /
  // opponents, refreshed about every 0.2s, hands out complementary off-ball roles
  let relationalPlan: TeamRelationalPlanCache | null = null;
  {
    const prevPlan = isHome ? state.relationalPlanHome : state.relationalPlanAway;
    const relationalLive = noCue && !state.restart;
    if (relationalLive && hasBall && carrier) {
      const ownerKey = carrier.slotIndex;
      if (shouldRefreshRelationalCache(prevPlan, 'attack', ownerKey, tickIdx)) {
        const excluded = new Set<number>();
        if (state.oneTwoWall.active && state.oneTwoWall.isHome === isHome) excluded.add(state.oneTwoWall.passerIdx);
        if (state.thirdMan && state.thirdMan.active && state.thirdMan.teamIsHome === isHome) {
          excluded.add(state.thirdMan.bIdx);
          excluded.add(state.thirdMan.cIdx);
        }
        if (lavolpianaSlot >= 0) excluded.add(lavolpianaSlot);
        // v12.46 a man on a press-escape job keeps it
        for (let j = 1; j < agents.length; j += 1) if (readPressEscapeSlot(state, isHome, j)) excluded.add(j);
        // a bounce-role passer (regista / free 10 / target man) offers the A -> B -> A return
        const bounceIdx =
          state.lastPasserIsHome === isHome &&
          state.lastPasserIdx !== null &&
          state.lastPasserIdx !== carrier.slotIndex &&
          (agents[state.lastPasserIdx]?.profile.returnPassBias ?? 0) > 0.35
            ? state.lastPasserIdx
            : undefined;
        // a user-assigned individual role keeps its own movement (only the bounce wall joins in)
        for (let j = 1; j < agents.length; j += 1) {
          if (agents[j].profile.assignedRole && j !== bounceIdx) excluded.add(j);
        }
        const atkPlan = computeAttackingRelationalPlan({
          agents,
          opponents: oppAgents,
          carrierIdx: carrier.slotIndex,
          isHome,
          oppBacklineX,
          defLineDiscipline: oppDoctrine.lineDiscipline,
          excluded,
          bounceIdx,
        });
        relationalPlan = buildRelationalCache({
          prev: prevPlan,
          phase: 'attack',
          ownerKey,
          tickIdx,
          assignments: atkPlan.assignments,
          openPassOptionCount: atkPlan.openPassOptionCount,
          carrierPressed: atkPlan.carrierPressed,
          isoActive: atkPlan.isoActive,
        });
      } else {
        relationalPlan = prevPlan ?? null;
      }
    } else if (relationalLive && !hasBall) {
      const oppCarrierIdx =
        state.ball.ownerTeamIsHome === !isHome && state.ball.ownerIdx !== null ? state.ball.ownerIdx : -1;
      const ownerKey = 100 + oppCarrierIdx;
      if (shouldRefreshRelationalCache(prevPlan, 'defense', ownerKey, tickIdx)) {
        const pressers: number[] = [];
        if (primaryPresserIdx >= 0) pressers.push(primaryPresserIdx);
        for (const pIdx of presserIndices) if (pIdx !== primaryPresserIdx) pressers.push(pIdx);
        if (stepInIdx >= 0 && !pressers.includes(stepInIdx)) pressers.push(stepInIdx);
        const excluded = new Set<number>();
        if (coverDefenderIdx >= 0) excluded.add(coverDefenderIdx);
        if (shadowDefenderIdx >= 0) excluded.add(shadowDefenderIdx);
        if (looseChaserIdx >= 0) excluded.add(looseChaserIdx);
        if (looseChaser2Idx >= 0) excluded.add(looseChaser2Idx);
        if (duelDefenderIdx >= 0) excluded.add(duelDefenderIdx);
        if (doctrine.manMark) {
          const markerIdx = agents.findIndex((a) => a.profile.playerId === doctrine.manMark!.markerPlayerId);
          if (markerIdx >= 0) excluded.add(markerIdx);
        }
        for (let j = 1; j < agents.length; j += 1) {
          if (agents[j].profile.assignedRole) excluded.add(j);
        }
        // v12.46 the pressing system's men keep their jobs (marks, sweeper, compass, chain cover, delay)
        if (pressPlan) {
          for (let j = 1; j < agents.length; j += 1) {
            if (
              (pressPlan.manActive && (pressPlan.marks[j] >= 0 || j === pressPlan.sweeperIdx)) ||
              j === pressPlan.compassIdx ||
              j === pressPlan.chainIdx ||
              j === pressPlan.delayIdx
            ) {
              excluded.add(j);
            }
          }
        }
        const defPlan = computeDefensiveRelationalPlan({
          agents,
          opponents: oppAgents,
          isHome,
          anchors: teamAnchors,
          ball: { x: state.ball.x, y: state.ball.y },
          oppCarrierIdx,
          presserIdxs: pressers,
          excluded,
          lineDiscipline: doctrine.lineDiscipline,
        });
        relationalPlan = buildRelationalCache({
          prev: prevPlan,
          phase: 'defense',
          ownerKey,
          tickIdx,
          assignments: defPlan.assignments,
        });
      } else {
        relationalPlan = prevPlan ?? null;
      }
    }
    if (isHome) state.relationalPlanHome = relationalPlan;
    else state.relationalPlanAway = relationalPlan;
  }

  for (let i = 0; i < 11; i += 1) {
    const agent = agents[i];
    agent.relationalRole = null;
    agent.masteryRole = null;

    // v12.32: the restart taker and his offered options are moved by the restart routine
    // (v12.39: also on the tick it is released - they were already stepped by it this tick)
    if (isRestartActor(state, isHome, i) || wasSteeredByRestartThisTick(state, isHome, i)) {
      continue;
    }

    // v12.55 committed to a slide / a stretch at a passing ball: his body is moved by the lunge
    // v12.56 ... or to the sideways steps / side lunge at a ball going past beside him
    if ((agent.reactLungeUntil ?? -1) > state.simTime || (agent.lateralReactTimer ?? 0) > 0) {
      continue;
    }

    // v12.51 sent off: he walks to the nearest touchline and off the pitch
    if (agent.sentOff) {
      agent.roleAction = 'support';
      agent.offBallIntent = 'hold_shape';
      applyAgentSteering({
        agent,
        targetX: clamp(agent.x, 0.1, 0.9),
        targetY: agent.y < 0.5 ? -SENT_OFF_PARK_BEYOND_LINE : 1 + SENT_OFF_PARK_BEYOND_LINE,
        sprintDemand: 0,
        teammates: agents,
        opponents: oppAgents,
        doctrine,
        dt: effDt,
        skipSeparation: true,
        speedBoost: SENT_OFF_WALK_PACE,
        allowOutsideLines: true,
      });
      // he plays no ball on his way off
      agent.touchCooldown = Math.max(agent.touchCooldown, 1);
      continue;
    }

    // v12.56 a team-mate of the man taken down walks over to him while the set piece is staged (and
    // stands over him until he is up); once play is on again he is just a player
    if ((agent.foulHelpTimer ?? 0) > 0) {
      agent.foulHelpTimer = Math.max(0, (agent.foulHelpTimer ?? 0) - effDt);
      const victim = agents[agent.foulHelpVictimIdx ?? -1];
      const victimDown = victim !== undefined && ((victim.foulDownTimer ?? 0) > 0 || (victim.foulGetUpTimer ?? 0) > 0);
      if (state.restart && victimDown && !victim.sentOff) {
        const side = agent.y >= victim.y ? 1 : -1;
        const tx = clamp(victim.x, 0.03, 0.97);
        const ty = clamp(victim.y + side * FOUL_HELPER_STAND_OFF_Y, 0.03, 0.97);
        const gapM = meterDist(agent.x - tx, agent.y - ty);
        agent.roleAction = 'support';
        agent.offBallIntent = 'hold_shape';
        applyAgentSteering({
          agent,
          targetX: tx,
          targetY: ty,
          sprintDemand: gapM > 6 ? 0.3 : 0.08,
          teammates: agents,
          opponents: oppAgents,
          doctrine,
          dt: effDt,
          skipSeparation: true,
        });
        if (gapM < 1.4) {
          const face = Math.atan2(victim.y - agent.y, victim.x - agent.x);
          agent.heading = face;
          agent.facingAngle = face;
          if (Math.abs(Math.cos(face)) > 0.309) agent.facingRight = Math.cos(face) > 0;
        }
        continue;
      }
      if (!state.restart || !victimDown) agent.foulHelpTimer = 0;
    }

    // Skip Director-controlled actors so highlights play cleanly
    if (state.director) {
      const dStage = state.director.stage;
      const dPat = state.director.pattern;
      const isSetPieceCue =
        dPat === 'penalty_kick' ||
        dPat === 'corner_kick' ||
        dPat === 'direct_free_kick';

      if (isSetPieceCue && (dStage === 'set_piece_setup' || dStage === 'execute_route')) {
        continue;
      }
      // Goal celebration: the scorer and the team-mates running to him are moved by the Director
      if (
        dStage === 'reveal' &&
        state.director.outcome === 'goal' &&
        state.director.isHomeAttack === isHome &&
        (i === state.director.scorerIdx || (state.director.celebrateMateIdxs?.includes(i) ?? false))
      ) {
        continue;
      }
      if (dStage === 'earn_set_piece') {
        const isDirAtk = state.director.isHomeAttack === isHome;
        if (
          (isDirAtk &&
            (i === state.director.earnActorIdx || i === state.director.approachRecoverIdx)) ||
          (!isDirAtk && i === state.director.earnFoulerIdx)
        ) {
          continue;
        }
      }
      if (
        dStage === 'approach' ||
        dStage === 'execute_route' ||
        dStage === 'shot_flight'
      ) {
        const isDirAtk = state.director.isHomeAttack === isHome;
        if (
          (isDirAtk &&
            (i === state.director.scorerIdx ||
              i === state.director.assisterIdx ||
              // v12.49 the recoverer is the Director's only while he is chasing it (never left frozen)
              (dStage === 'approach' &&
                i === state.director.approachRecoverIdx &&
                state.director.approachPhase === 'recover') ||
              (dStage === 'approach' && i === state.director.approachFeedHolderIdx) ||
              dPat === 'penalty_kick')) ||
          (!isDirAtk &&
            !state.director.live &&
            ((dStage === 'shot_flight' && i === 0) ||
              i === state.director.defenderIdx ||
              // v12.52 ... and the other side's man on the ball while the attacking side wins it back
              (dStage === 'approach' &&
                state.director.approachPhase === 'recover' &&
                i !== 0 &&
                i !== state.director.defenderIdx &&
                state.ball.ownerTeamIsHome === isHome &&
                state.ball.ownerIdx === i) ||
              dPat === 'penalty_kick' ||
              (dPat === 'direct_free_kick' && i >= 4 && i <= 7)))
        ) {
          continue;
        }
      }
    }

    // v15.5 a man offering for the next one-touch ball of a live attack is moved by the combination
    if (state.director?.live && i !== 0 && agents[i].directorSteerAt === state.simTime) continue;

    // Active skill move owns actor coordinates cleanly
    if (
      state.activeSkillMove &&
      state.activeSkillMove.isHome === isHome &&
      state.activeSkillMove.actorIdx === i
    ) {
      continue;
    }

    // Active physical duel owns both colliding players cleanly
    if (
      state.activeDuel &&
      ((state.activeDuel.carrierIsHome === isHome && state.activeDuel.carrierIdx === i) ||
        (state.activeDuel.carrierIsHome !== isHome && state.activeDuel.defenderIdx === i))
    ) {
      continue;
    }

    // Active 2-on-1 wall passer sprints into return space!
    // (v12.42: onside until the wall plays the return - the line moves with the ball)
    const returnIncoming =
      state.ball.ownerTeamIsHome === null &&
      state.ball.passTargetTeamIsHome === isHome &&
      state.ball.passTargetIdx === i;
    if (
      state.oneTwoWall.active &&
      state.oneTwoWall.isHome === isHome &&
      state.oneTwoWall.passerIdx === i
    ) {
      agent.roleAction = 'support';
      agent.offBallIntent = 'overlap_run';
      state.stats.offBallIntentTicksById.overlap_run += 1;
      const wallRunHold = resolveOnsideHoldX(offsideLineX, isHome, offsideHoldMarginOf(agent));
      applyAgentSteering({
        agent,
        targetX:
          !returnIncoming &&
          getAttackDepth(isHome, state.oneTwoWall.returnTargetX) > getAttackDepth(isHome, wallRunHold)
            ? wallRunHold
            : state.oneTwoWall.returnTargetX,
        targetY: state.oneTwoWall.returnTargetY,
        sprintDemand: 0.98,
        teammates: agents,
        opponents: oppAgents,
        jockeyBallPos: { x: state.ball.x, y: state.ball.y },
        doctrine,
        dt: effDt,
      });
      state.runIndicators.push({
        from: { x: agent.x, y: agent.y },
        to: {
          x: state.oneTwoWall.returnTargetX,
          y: state.oneTwoWall.returnTargetY,
        },
        color: '#34d399',
        alpha: 0.90,
        isThirdMan: true,
      });
      continue;
    }

    // Active Third-Man Run actor overrides (A -> B -> C); a runner the ball is already travelling to
    // switches to the reception run below so the pass and the run meet physically
    const ballIncomingToMe =
      state.ball.ownerTeamIsHome === null &&
      state.ball.passTargetTeamIsHome === isHome &&
      state.ball.passTargetIdx === i;
    if (
      state.thirdMan &&
      state.thirdMan.active &&
      state.thirdMan.teamIsHome === isHome &&
      !ballIncomingToMe
    ) {
      if (i === state.thirdMan.cIdx) {
        agent.roleAction = 'third_man_runner';
        agent.offBallIntent = 'overlap_run';
        state.stats.offBallIntentTicksById.overlap_run += 1;
        // v12.42: the third man times his run from onside (the ball to him is played from B)
        const thirdManHold = resolveOnsideHoldX(offsideLineX, isHome, offsideHoldMarginOf(agent));
        applyAgentSteering({
          agent,
          targetX:
            getAttackDepth(isHome, state.thirdMan.runTarget.x) > getAttackDepth(isHome, thirdManHold)
              ? thirdManHold
              : state.thirdMan.runTarget.x,
          targetY: state.thirdMan.runTarget.y,
          sprintDemand: 1.0,
          teammates: agents,
          opponents: oppAgents,
          jockeyBallPos: { x: state.ball.x, y: state.ball.y },
          doctrine,
          dt: effDt,
          isDefendingTeam: !hasBall,
        });
        state.runIndicators.push({
          from: { x: agent.x, y: agent.y },
          to: state.thirdMan.runTarget,
          color: '#34d399',
          alpha: 0.65,
          isThirdMan: true,
        });
        continue;
      }
      if (i === state.thirdMan.bIdx) {
        agent.roleAction = 'third_man_wall';
        agent.offBallIntent = 'support_spot';
        state.stats.offBallIntentTicksById.support_spot += 1;
        applyAgentSteering({
          agent,
          targetX: state.thirdMan.wallSpot.x,
          targetY: state.thirdMan.wallSpot.y,
          sprintDemand: 0.65,
          teammates: agents,
          opponents: oppAgents,
          jockeyBallPos: { x: state.ball.x, y: state.ball.y },
          doctrine,
          dt: effDt,
          isDefendingTeam: !hasBall,
        });
        continue;
      }
    }

    // Open-play shot in flight: the keeper reads it (REF) and dives (DIV) across its line; a defender
    // standing next to that line throws his body at it. Nobody is told where the ball will end up.
    if (
      state.openPlayShot &&
      !state.openPlayShot.resolved &&
      state.openPlayShot.isHome !== isHome &&
      state.ball.flightType === 'shot' &&
      state.ball.flightProgress < 1
    ) {
      const sb = state.ball;
      const sdx = sb.destX - sb.x;
      const sdy = sb.destY - sb.y;
      if (i === 0) {
        const dive = state.liveResolve ? resolveLiveKeeperDiveProfile(agent) : resolveKeeperDiveProfile(agent);
        agent.roleAction = 'support';
        // v12.37: he dives for a shot on his goal and only watches one going wide / onto the frame;
        // v12.59 a curler's swerve is read a beat late (live-resolved match only)
        if (
          state.openPlayShot.onTargetAim &&
          !state.openPlayShot.keeperBeaten &&
          sb.flightElapsed >= dive.reactionSec + (state.openPlayShot.curlReadDelaySec ?? 0)
        ) {
          const share = Math.abs(sdx) > 1e-4 ? clamp((agent.x - sb.x) / sdx, 0, 1) : 0;
          // v13.0 a scripted match's keeper reads the bend as well (its slope now and where it ends), so he
          // goes once and smoothly instead of standing in his dive until the curler has straightened
          const bend = state.liveResolve || Math.abs(sb.vx) < 1e-4 ? 0 : (sb.vy / sb.vx) * sdx - sdy;
          const lineY = sb.y + sdy * share + bend * share * (1 - share);
          const gap = Math.abs(lineY - agent.y);
          const fromY = agent.y;
          const reachM = state.liveResolve ? LIVE_GK_TUNING.reachM : GK_DIVE_REACH_M;
          if (state.liveResolve) applyContactLunge(agent, agent.x, lineY, dive.diveSpeed, effDt);
          // v13.0 a scripted match knows he gets a glove to it: he goes across in the time the ball leaves
          // him, his gloves reaching the rest (he used to flash 3 m over the grass at 30 m/s, then wait)
          else applyKeeperDive(agent, agent.x, lineY, resolveShotEtaAtKeeper(sb, agent.x), GK_DIVE_GLOVE_M, effDt);
          agent.vx = 0;
          agent.vy = 0;
          // v12.78 the step across, then the take-off timed so his full stretch meets the ball
          const eta = resolveShotEtaAtKeeper(sb, agent.x, resolveKeeperReachAlongX(reachM, Math.abs(lineY - agent.y) * PITCH_WIDTH_M));
          stepKeeperShotSavePose(agent, gap, resolveKeeperDiveSide(fromY, lineY), eta, predictShotZ(sb, eta), effDt);
        } else if (!state.openPlayShot.keeperBeaten) {
          // v12.78 watching it come (before the read / a shot going wide): the set, never a frozen frame
          stepKeeperShotSavePose(agent, 0, 0, 99, 0.1, effDt);
        } else {
          stepRoundedKeeperBody(state, agent, effDt);
        }
        continue;
      }
      const len2 = sdx * sdx + sdy * sdy;
      if (len2 > 1e-6) {
        const t = ((agent.x - sb.x) * sdx + (agent.y - sb.y) * sdy) / len2;
        if (t > 0.03 && t < 0.92) {
          const px = sb.x + sdx * t;
          const py = sb.y + sdy * t;
          const off = Math.hypot(px - agent.x, py - agent.y);
          const ballEta = t * (1 - sb.flightProgress) * sb.flightDuration;
          if (off < 0.03 && ballEta <= CONTACT_LUNGE_WINDOW_SEC + 0.06) {
            applyBlockLunge(agent, px, py, ballEta, effDt);
          }
        }
      }
    }

    // v12.42 active keeper: sweeps out, claims crosses, comes for the 1v1, tracks the Director's angle
    if (i === 0 && stepGoalkeeperIntelligence({ state, isHome, agents, oppAgents, doctrine, dt: effDt })) {
      continue;
    }

    // v12.37 long goal kick: the centre-back goes to the dropping ball with the target man
    const lkd = state.longKickDuel;
    if (
      lkd &&
      !lkd.engaged &&
      lkd.teamIsHome !== isHome &&
      lkd.markerIdx === i &&
      state.ball.ownerIdx === null
    ) {
      agent.roleAction = 'press';
      // v12.52 he marks the man, not the spot: a target man running off the landing spot to meet it early
      // is beaten to where he is going (his run's end), so he goes up with him instead of guarding an empty
      // spot or trailing him
      const markMan = oppAgents[lkd.targetIdx];
      const manRunOff = markMan ? meterDist(markMan.targetX - lkd.landX, markMan.targetY - lkd.landY) : 0;
      const followMan = markMan !== undefined && manRunOff > LONG_KICK_MARK_FOLLOW_M;
      const markX = followMan ? markMan.targetX : lkd.landX;
      const markY = followMan ? markMan.targetY : lkd.landY;
      applyAgentSteering({
        agent,
        targetX: clamp(markX + (isHome ? -0.012 : 0.012), 0.04, 0.96),
        targetY: clamp(markY, 0.05, 0.95),
        sprintDemand: 1.0,
        teammates: agents,
        opponents: oppAgents,
        jockeyBallPos: { x: state.ball.x, y: state.ball.y },
        doctrine,
        dt: effDt,
        skipSeparation: true,
        isDefendingTeam: true,
        noArriveSlowdown: followMan,
      });
      continue;
    }

    // v12.37 anti-stall: the woken player goes straight to the ball (a carrier just plays it)
    const wake = state.antiStallWake;
    if (
      wake &&
      (isHome ? wake.homeIdx : wake.awayIdx) === i &&
      !(carrier && carrier.slotIndex === i) &&
      !(state.ball.ownerIdx !== null && state.ball.ownerTeamIsHome === isHome)
    ) {
      agent.roleAction = 'press';
      agent.offBallIntent = 'gegenpress_swarm';
      const restsIn = isLooseBallComingToRestInside(state.ball);
      applyAgentSteering({
        agent,
        targetX: clampBallChaseTarget(state.ball.x, state.ball.x, AGENT_IN_PLAY_MIN_X, AGENT_IN_PLAY_MAX_X, restsIn),
        targetY: clampBallChaseTarget(state.ball.y, state.ball.y, AGENT_IN_PLAY_MIN_Y, AGENT_IN_PLAY_MAX_Y, restsIn),
        sprintDemand: 1.0,
        teammates: agents,
        opponents: oppAgents,
        jockeyBallPos: { x: state.ball.x, y: state.ball.y },
        doctrine,
        dt: effDt,
        skipSeparation: true,
        noArriveSlowdown: true,
        speedBoost: 1.2,
        isDefendingTeam: !hasBall,
      });
      continue;
    }

    // Incoming pass receiver moves smoothly to meet the pass (Pursuit!)
    if (
      state.ball.ownerTeamIsHome === null &&
      state.ball.passTargetTeamIsHome === isHome &&
      state.ball.passTargetIdx === i
    ) {
      agent.roleAction = 'support';
      agent.offBallIntent = 'support_spot';
      state.stats.offBallIntentTicksById.support_spot += 1;
      const distToDest = Math.hypot(state.ball.destX - agent.x, state.ball.destY - agent.y);
      const remTime = Math.max(
        0.12,
        (1 - state.ball.flightProgress) * state.ball.flightDuration,
      );
      const baseMax = Math.max(0.08, agent.profile.baseMaxSpeed);
      const neededRatio = distToDest / (baseMax * remTime);
      // v12.76 a man closing on the ball's line: he attacks it instead of waiting for it (continuous in
      // how much nearer the ball's path the nearest opponent is than he is)
      let contest = 0;
      {
        const recvToBall = Math.hypot(state.ball.x - agent.x, state.ball.y - agent.y);
        let oppNear = 9;
        for (const o of oppAgents) {
          if (o.sentOff) continue;
          const dl = pointToSegmentDistance(o.x, o.y, state.ball.x, state.ball.y, state.ball.destX, state.ball.destY).dist;
          if (dl < oppNear) oppNear = dl;
        }
        contest = 1 / (1 + Math.exp((oppNear - Math.min(distToDest, recvToBall) * 0.5) / RECEIVER_CONTEST_SOFT));
      }
      const purDemandBase =
        state.ball.flightType === 'through_ball'
          ? 1.0
          : clamp(0.82 + Math.max(0, neededRatio - 0.85) * 0.45, 0.82, 1.0);
      const purDemand = purDemandBase + (1 - purDemandBase) * contest;
      // He runs at his own top pace: a pass he cannot reach is a loose ball, not a burst of speed
      const purBoost =
        neededRatio > 1.0 ? clamp(neededRatio, 1.02, PASS_RECEIVER_MAX_PURSUIT_BOOST) : 1.0;
      const meetBallStep =
        state.ball.flightProgress > 0.58 && distToDest < 0.048;
      // Just-missed pass still rolling (reception window): run onto the moving ball itself
      const runOnto = state.ball.flightProgress >= 1 && state.ball.receptionWindow > 0;
      // Real reception run: meet the ball at the EARLIEST point of its remaining path the receiver can
      // reach in time (a late runner cuts across instead of arriving after the ball has rolled past)
      let meetX = meetBallStep ? lerp(state.ball.destX, state.ball.x, 0.35) : state.ball.destX;
      let meetY = meetBallStep ? lerp(state.ball.destY, state.ball.y, 0.35) : state.ball.destY;
      let meetBallSec = remTime;
      // v12.44: a receiver who means to head / volley it first time goes to meet the dropping ball in the air
      const airPlan = state.teamplay?.plan;
      const airMeet =
        airPlan && airPlan.meet && airPlan.isHome === isHome && airPlan.receiverIdx === i ? airPlan.meet : null;
      if (airMeet) {
        meetX = airMeet.x;
        meetY = airMeet.y;
      } else if (!runOnto && state.ball.flightProgress < 1 && state.ball.flightType !== 'shot') {
        // v12.52 his real run (m, from the pace he has, a foot's reach short of the ball)
        const runSpeed = baseMax * 1.1 * purBoost;
        const pNow = state.ball.flightProgress;
        for (let k = 1; k <= 8; k += 1) {
          const u = pNow + ((1 - pNow) * k) / 8;
          const pt = predictFlightPoint(state.ball, u);
          if (pt.z > 0.06 && u < 0.999) continue;
          const ballTime = (u - pNow) * state.ball.flightDuration;
          const runTime = resolveRunnerReachSec(agent, pt, runSpeed);
          if (runTime <= ballTime + 0.04) {
            meetX = pt.x;
            meetY = pt.y;
            meetBallSec = ballTime;
            break;
          }
        }
      }
      // v12.52 there in time: he pulls up on the ball's line and lets it come (running through the
      // spot at full tilt left him a stride off its path once the reach is a real leg, not a bubble)
      const earlyForBall =
        !runOnto &&
        !airMeet &&
        state.ball.flightProgress < 1 &&
        state.ball.flightType !== 'shot' &&
        resolveRunnerReachSec(agent, { x: meetX, y: meetY }, baseMax * 1.1 * purBoost) + RECEIVER_EARLY_SETTLE_SEC <
          meetBallSec;
      applyAgentSteering({
        agent,
        targetX: runOnto ? clamp(state.ball.x + state.ball.vx * 0.12, 0.04, 0.96) : meetX,
        targetY: runOnto ? clamp(state.ball.y + state.ball.vy * 0.12, 0.04, 0.96) : meetY,
        sprintDemand: purDemand,
        teammates: agents,
        opponents: oppAgents,
        jockeyBallPos: { x: state.ball.x, y: state.ball.y },
        doctrine,
        dt: effDt,
        noArriveSlowdown: !earlyForBall,
        speedBoost: purBoost,
        isDefendingTeam: !hasBall,
      });
      // Shot aimed at this keeper / blocker: dive or lunge onto its arrival point at the last instant
      if (
        state.ball.flightType === 'shot' &&
        state.ball.flightProgress < 1 &&
        (1 - state.ball.flightProgress) * state.ball.flightDuration <= CONTACT_LUNGE_WINDOW_SEC
      ) {
        if (i === 0) {
          applyKeeperDive(agent, state.ball.destX, state.ball.destY, (1 - state.ball.flightProgress) * state.ball.flightDuration, 0, effDt);
          setAgentPose(agent, 'gk_dive', 0.4, 'none');
        } else {
          const left = (1 - state.ball.flightProgress) * state.ball.flightDuration;
          applyBlockLunge(agent, state.ball.destX, state.ball.destY, left, effDt);
        }
      }
      continue;
    }

    // Pass-lane step-in toward the interception point
    if (i === stepInIdx && stepInPoint) {
      // Lane cover (not a presser): he attacks the ball's path, not the carrier
      agent.roleAction = 'cover';
      agent.offBallIntent = 'cover_shadow';
      state.stats.offBallIntentTicksById.cover_shadow += 1;
      state.stats.passLaneStepIns += 1;
      applyAgentSteering({
        agent,
        targetX: stepInPoint.x,
        targetY: stepInPoint.y,
        sprintDemand: stepInAggressive
          ? PASS_LANE_STEP_IN_SPRINT_DEMAND
          : PASS_LANE_STEP_IN_COVER_SPRINT_DEMAND,
        teammates: agents,
        opponents: oppAgents,
        jockeyBallPos: { x: state.ball.x, y: state.ball.y },
        doctrine,
        dt: effDt,
        skipSeparation: true,
        noArriveSlowdown: true,
        speedBoost: stepInAggressive ? PASS_LANE_STEP_IN_SPEED_BOOST : 1.0,
        isDefendingTeam: true,
      });
      continue;
    }

    // v12.45 the two nearest of each side race to the meet point of a loose ball from frame 0
    if ((i === looseChaserIdx || i === looseChaser2Idx) && (!carrier || i !== carrier.slotIndex)) {
      agent.roleAction = 'press';
      agent.offBallIntent = 'gegenpress_swarm';
      state.stats.offBallIntentTicksById.gegenpress_swarm += 1;
      if (i === looseChaserIdx && looseCloseDownAt) {
        // v12.53 their man will have it first: he closes him down goal-side and arrives under control
        applyAgentSteering({
          agent,
          targetX: clamp(looseCloseDownAt.x, 0.04, 0.96),
          targetY: clamp(looseCloseDownAt.y, 0.04, 0.96),
          sprintDemand: 0.9,
          teammates: agents,
          opponents: oppAgents,
          jockeyBallPos: { x: state.ball.x, y: state.ball.y },
          doctrine,
          dt: effDt,
          skipSeparation: true,
          isDefendingTeam: true,
        });
        state.stats.looseCloseDownTicks = (state.stats.looseCloseDownTicks ?? 0) + 1;
        continue;
      }
      const meet = looseMeet[i] ?? { x: state.ball.x, y: state.ball.y };
      const restsIn = isLooseBallComingToRestInside(state.ball);
      // v12.58 a ball running out off his own side's touch is chased all the way to the line (the
      // keep-in slide); the other side's man lets it go and stops short of the line
      const keepInChase = !restsIn && state.ball.lastTouchTeamIsHome === isHome;
      // v12.58 a ball running out is run down to the point where it is about to cross the line (not
      // to where it would stop beyond it, clamped back onto the line further along)
      const keepInSpot = keepInChase ? resolveKeepInChaseSpot(state.ball, meet) : null;
      applyAgentSteering({
        agent,
        targetX: keepInSpot
          ? keepInSpot.x
          : clampBallChaseTarget(meet.x, state.ball.x, AGENT_IN_PLAY_MIN_X, AGENT_IN_PLAY_MAX_X, restsIn),
        targetY: keepInSpot
          ? keepInSpot.y
          : clampBallChaseTarget(meet.y, state.ball.y, AGENT_IN_PLAY_MIN_Y, AGENT_IN_PLAY_MAX_Y, restsIn),
        sprintDemand: 1.0,
        teammates: agents,
        opponents: oppAgents,
        jockeyBallPos: { x: state.ball.x, y: state.ball.y },
        doctrine,
        dt: effDt,
        skipSeparation: true,
        noArriveSlowdown: true,
        speedBoost:
          (i === looseChaserIdx ? LOOSE_CHASE_SPEED_BOOST : LOOSE_SECOND_CHASE_SPEED_BOOST) *
          (keepInChase ? KEEP_IN_CHASE_EFFORT : 1),
        isDefendingTeam: !hasBall,
      });
      state.stats.looseChaseTicks = (state.stats.looseChaseTicks ?? 0) + 1;
      continue;
    }

    // Ball carrier handles 4-stage carrierPhase (carry_space / check_and_shield / draw_and_release / engage_1v1)
    if (carrier && i === carrier.slotIndex) {
      const isShielding = agent.carrierPhase === 'check_and_shield';
      let longCarry = agent.lastActionId === 'progressive_carry';
      if (longCarry) {
        // The corridor closed: stop the sprint and think again at once
        const cDir = isHome ? 1 : -1;
        for (let oi = 1; oi < oppAgents.length; oi += 1) {
          const ahead = (oppAgents[oi].x - agent.x) * cDir;
          if (ahead > 0 && ahead < 0.055 && Math.abs(oppAgents[oi].y - agent.y) < 0.04) {
            longCarry = false;
            agent.lastActionId = 'dribble_carry';
            state.carrierDecisionDelay = Math.min(state.carrierDecisionDelay, state.carrierHoldTimer + 0.06);
            break;
          }
        }
      }
      const carrierDemand = isShielding
        ? 0.12
        : longCarry
          ? 1.0
          : agent.carrierPhase === 'draw_and_release'
            ? 0.36
            : agent.carrierPhase === 'engage_1v1'
              ? 0.85
              : 0.62;
      agent.roleAction = 'carrier';
      agent.offBallIntent = 'hold_shape';
      state.stats.offBallIntentTicksById.hold_shape += 1;
      // (a ball that has rolled out of his stride is fetched first: see applyAgentSteering)
      applyAgentSteering({
        agent,
        targetX: isShielding ? agent.x : agent.targetX,
        targetY: isShielding ? agent.y : agent.targetY,
        sprintDemand: carrierDemand,
        teammates: agents,
        opponents: oppAgents,
        jockeyBallPos: { x: state.ball.x, y: state.ball.y },
        doctrine,
        dt: effDt,
        skipSeparation: true,
        isCarrier: true,
        isShielding,
      });
      continue;
    }

    // Dedicated 1v1 Man-Marking
    if (
      state.possessionIsHome !== isHome &&
      doctrine.manMark &&
      agent.profile.playerId === doctrine.manMark.markerPlayerId
    ) {
      const markedTarget = oppAgents.find(
        (opp) => opp.profile.playerId === doctrine.manMark!.targetPlayerId,
      );
      if (markedTarget) {
        agent.roleAction = 'mark';
        agent.offBallIntent = 'cover_shadow';
        state.stats.offBallIntentTicksById.cover_shadow += 1;
        const goalSideOffset = isHome ? -0.026 : 0.026;
        applyAgentSteering({
          agent,
          targetX: clamp(markedTarget.x + goalSideOffset, 0.05, 0.95),
          targetY: clamp(lerp(markedTarget.y, 0.5, 0.06), 0.06, 0.94),
          sprintDemand: 0.94,
          teammates: agents,
          opponents: oppAgents,
          jockeyBallPos: { x: state.ball.x, y: state.ball.y },
          doctrine,
          dt: effDt,
          isJockeying: true,
          isDefendingTeam: true,
          // v12.54 he runs with his man (velocity matched), never parked behind him by the arrive brake
          pursuitVel: { x: markedTarget.vx, y: markedTarget.vy },
        });
        continue;
      }
    }

    // Layer 1 (Delay / Press): Primary defender jockeys goal-side at 0.058 unless true tackle trigger fires
    if (presserIndices.has(i)) {
      agent.roleAction = 'press';
      const oppCarrier =
        state.ball.ownerTeamIsHome === !isHome && state.ball.ownerIdx !== null
          ? oppAgents[state.ball.ownerIdx]
          : null;
      // v12.45 during a Director highlight he contains goal-side (the record's outcome is never stolen)
      const isTackling =
        !directorLivePress &&
        Boolean(
          myGegenpressActive ||
            state.pressTriggerTimer > 0 ||
            oppCarrier?.carrierPhase === 'engage_1v1' ||
            (agent.profile.assignedRole === 'ball_winner_anchor' && state.carrierHoldTimer > ANCHOR_TACKLE_HOLD_SEC) ||
            // v12.46 zonal block: the trigger bite goes in
            i === biteIdx ||
            // v12.48 the man due a booking goes in (no goal-side jockey at 6 m)
            i === cardHunterIdx,
        );
      if (i === biteIdx) agent.masteryRole = 'trigger_bite';
      const leadT = isTackling ? 0.16 : 0.12;
      const bx = clamp(state.ball.x + state.ball.vx * leadT, 0.05, 0.95);
      const by = clamp(state.ball.y + state.ball.vy * leadT, 0.06, 0.94);
      let pursueX = bx;
      let pursueY = by;

      if (flankDoubleTeamNeeded && i === secondaryPresserIdx) {
        agent.offBallIntent = 'flank_double_team';
        state.stats.offBallIntentTicksById.flank_double_team += 1;
        const inwardY = state.ball.y < 0.5 ? state.ball.y + 0.065 : state.ball.y - 0.065;
        pursueX = clamp(state.ball.x - dir * 0.018, 0.05, 0.95);
        pursueY = clamp(inwardY, 0.08, 0.92);
      } else if (i === primaryPresserIdx) {
        agent.offBallIntent = isTackling
          ? myGegenpressActive
            ? 'gegenpress_swarm'
            : 'cover_shadow'
          : 'cover_shadow';
        state.stats.offBallIntentTicksById[agent.offBallIntent] += 1;

        if (!isTackling) {
          // Goal-side jockey buffer at 0.058 distance instead of headlong collision
          const ownGoalX = isHome ? 0.03 : 0.97;
          const gx = ownGoalX - bx;
          const gy = 0.50 - by;
          const gDist = Math.hypot(gx, gy) || 1;
          const standOff = directorLivePress ? DIRECTOR_CONTAIN_STAND_OFF : 0.058;
          pursueX = clamp(bx + (gx / gDist) * standOff, 0.05, 0.95);
          pursueY = clamp(by + (gy / gDist) * standOff, 0.06, 0.94);
          if (directorLivePress) state.stats.directorContainTicks = (state.stats.directorContainTicks ?? 0) + 1;
        }
        if (coverShadowOutlet && i !== cardHunterIdx) {
          const shadowBias = isTackling ? 0.22 : 0.16;
          pursueX = clamp(lerp(pursueX, coverShadowOutlet.x, shadowBias), 0.05, 0.95);
          pursueY = clamp(lerp(pursueY, coverShadowOutlet.y, shadowBias), 0.06, 0.94);
        }
      } else if (coverShadowOutlet && pressTriggered) {
        agent.offBallIntent = myGegenpressActive ? 'gegenpress_swarm' : 'cover_shadow';
        state.stats.offBallIntentTicksById[agent.offBallIntent] += 1;
        // v12.42 the second presser cuts the nearest outlet rather than joining the scrum on the ball
        pursueX = clamp(lerp(pursueX, coverShadowOutlet.x, SECOND_PRESSER_OUTLET_BLEND), 0.05, 0.95);
        pursueY = clamp(lerp(pursueY, coverShadowOutlet.y, SECOND_PRESSER_OUTLET_BLEND), 0.06, 0.94);
      } else {
        agent.offBallIntent = 'gegenpress_swarm';
        state.stats.offBallIntentTicksById.gegenpress_swarm += 1;
      }

      applyBreakChaseSteering(breakChase, breakCarrier, isHome, i, {
        agent,
        targetX: pursueX,
        targetY: pursueY,
        sprintDemand: isTackling ? 1.0 : 0.86,
        // v12.42 the counter-press of a gegenpressing side closes the ball down a step quicker
        speedBoost: myGegenpressActive && isCounterPressHunter(doctrine) ? GEGENPRESS_HUNT_SPEED_BOOST : 1,
        teammates: agents,
        opponents: oppAgents,
        jockeyBallPos: { x: state.ball.x, y: state.ball.y },
        doctrine,
        dt: effDt,
        isJockeying: !isTackling,
        isTackling,
        isDefendingTeam: true,
        // v12.54 the presser runs with a moving carrier (his pace carried over, the arrive only closes in)
        pursuitVel: oppCarrier ? { x: oppCarrier.vx, y: oppCarrier.vy } : null,
      });
      continue;
    }

    // Layer 2 (Cover): Second defender covers diagonal channel behind primary presser
    if (i === coverDefenderIdx && primaryPresserIdx >= 0 && !hasBall) {
      const primary = agents[primaryPresserIdx];
      const ownGoalX = isHome ? 0.04 : 0.96;
      const toGoalX = ownGoalX - primary.x;
      const toGoalY = 0.50 - primary.y;
      const dGoal = Math.hypot(toGoalX, toGoalY) || 1;
      let coverX = clamp(primary.x + (toGoalX / dGoal) * 0.095, 0.06, 0.94);
      let coverY = clamp(lerp(primary.y + (toGoalY / dGoal) * 0.065, 0.50, 0.18), 0.12, 0.88);
      // v12.42 the cover man sits behind the duel, not in it (>= ~14 m off the ball)
      const cdx = coverX - state.ball.x;
      const cdy = coverY - state.ball.y;
      const cd = Math.hypot(cdx, cdy);
      if (cd > 1e-4 && cd < BALL_ZONE_COVER_CLEAR) {
        coverX = clamp(state.ball.x + (cdx / cd) * BALL_ZONE_COVER_CLEAR, 0.06, 0.94);
        coverY = clamp(state.ball.y + (cdy / cd) * BALL_ZONE_COVER_CLEAR, 0.12, 0.88);
      }
      agent.roleAction = 'cover';
      agent.offBallIntent = 'cover_shadow';
      state.stats.offBallIntentTicksById.cover_shadow += 1;
      applyBreakChaseSteering(breakChase, breakCarrier, isHome, i, {
        agent,
        targetX: coverX,
        targetY: coverY,
        sprintDemand: 0.78,
        teammates: agents,
        opponents: oppAgents,
        jockeyBallPos: { x: state.ball.x, y: state.ball.y },
        doctrine,
        dt: effDt,
        isJockeying: true,
        isDefendingTeam: true,
        // v12.54 the cover spot travels with the presser: so does he
        pursuitVel: { x: primary.vx, y: primary.vy },
      });
      continue;
    }

    // Layer 2b (Cover Shadow): Third defender screens opponent primary outlet passing lane
    if (i === shadowDefenderIdx && coverShadowOutlet && !hasBall) {
      // v12.42 he screens the lane from ~16 m+ off the ball (the presser owns the ball zone)
      const laneLen = Math.hypot(coverShadowOutlet.x - state.ball.x, coverShadowOutlet.y - state.ball.y);
      const laneT = laneLen > 1e-4 ? clamp(Math.max(0.54, BALL_ZONE_BLOCK_CLEAR / laneLen), 0, 0.8) : 0.54;
      const laneX = clamp(lerp(state.ball.x, coverShadowOutlet.x, laneT), 0.06, 0.94);
      const laneY = clamp(lerp(state.ball.y, coverShadowOutlet.y, laneT), 0.08, 0.92);
      agent.roleAction = 'cover';
      agent.offBallIntent = 'cover_shadow';
      state.stats.offBallIntentTicksById.cover_shadow += 1;
      applyBreakChaseSteering(breakChase, breakCarrier, isHome, i, {
        agent,
        targetX: laneX,
        targetY: laneY,
        sprintDemand: 0.74,
        teammates: agents,
        opponents: oppAgents,
        jockeyBallPos: { x: state.ball.x, y: state.ball.y },
        doctrine,
        dt: effDt,
        isJockeying: true,
        isDefendingTeam: true,
      });
      continue;
    }

    // Base formation anchor (team block envelope applied)
    const anchor = teamAnchors[i];

    let targetX = anchor.x;
    let targetY = anchor.y;
    let sprintDemand =
      mode === 'transition_attack' || mode === 'transition_defend' ? 0.85 : 0.56;
    /** v12.49 pace below his running pace (a jog back onside); undefined = his normal pace. */
    let paceMult: number | undefined;
    if (
      hasBall &&
      agent.profile.assignedRole === 'overlapping_wb' &&
      (anchor.x - agent.x) * dir > 0.018
    ) {
      sprintDemand = Math.max(sprintDemand, 0.90);
    }
    let intent: OffBallIntentId = 'hold_shape';
    // v12.46 the pressing system asks some men to jockey (marks, compass, chain cover, delay)
    let jockeyNow = false;
    /** v12.54 the man a pressing-system role runs with (velocity matched). */
    let pursuitNow: SimVec2 | null = null;
    // v12.46 a press-escape / long-ball job comes short on purpose (the ball-zone spacing leaves it)

    if (i === 0) {
      agent.roleAction = 'keeper';
      // Explicit sweeperGkBias: push out further when opponent striker threatens space behind backline
      if (!hasBall && agent.profile.sweeperGkBias > 0.55) {
        const oppNearestAtk = oppAgents
          .slice(1)
          .sort(
            (a, b) =>
              (isHome ? a.x - b.x : b.x - a.x),
          )[0];
        if (oppNearestAtk) {
          const behindGap = (oppNearestAtk.x - teamCbLineX) * -dir;
          if (behindGap > 0.01) {
            const sweepAdvance = agent.profile.sweeperGkBias * 0.045;
            targetX = clamp(targetX + dir * sweepAdvance, 0.035, 0.965);
          }
        }
      }
      // v12.46 the keeper is the +1: pressed man on the ball -> he drops 5 m to re-form the triangle
      if (hasBall) {
        const tri = readBuildupKeeperSpot(state, isHome);
        if (tri) {
          targetX = tri.x;
          targetY = tri.y;
          sprintDemand = Math.max(sprintDemand, 0.7);
          agent.masteryRole = 'gk_triangle';
        }
      }
      agent.offBallIntent = 'hold_shape';
      state.stats.offBallIntentTicksById.hold_shape += 1;
    } else if (hasBall && carrier) {
      agent.roleAction = 'support';
      const carrierDepth = getAttackDepth(isHome, carrier.x);
      const cbDepth = getAttackDepth(isHome, teamCbLineX);
      const isDeepPlaymaker =
        agent.profile.assignedRole === 'regista' ||
        agent.profile.assignedRole === 'ball_winner_anchor' ||
        agent.profile.subPosition === 'CDM';
      const sameFlankAsCarrier =
        Math.abs(carrier.y - 0.5) > 0.14 &&
        Math.sign(agent.y - 0.5) === Math.sign(carrier.y - 0.5);
      // v12.85 the centre-forward never goes round the ball or into the channel: on a wide ball up
      // there he attacks the box (the box crash below), short of it he holds the middle
      const isStriker = agent.profile.subPosition === 'ST';
      const isRestDefender = grammarFrame.live && grammarFrame.restDefenders.has(i);
      const carrierWide = Math.abs(carrier.y - 0.5);

      // 1) Lavolpiana drop (CDM drops slightly between splitting CBs ONLY in deep buildup)
      if (i === lavolpianaSlot) {
        targetX = clamp(teamCbLineX - dir * 0.015, 0.15, 0.85);
        targetY = 0.5;
        intent = 'lavolpiana_drop';
      } else if (
        (sameFlankAsCarrier ||
          (agent.offBallIntent === 'overlap_run' &&
            carrierWide >= OVERLAP_RUN_CUT_INSIDE_MIN_WIDE &&
            Math.sign(agent.y - 0.5) === Math.sign(carrier.y - 0.5))) &&
        !isStriker &&
        carrierDepth >= 0.45 &&
        !overlapTakenSides.has(Math.sign(carrier.y - 0.5)) &&
        (agent.profile.assignedRole === 'overlapping_wb' ||
          agent.profile.assignedRole === 'touchline_winger' ||
          (agent.profile.overlapBias > 0.72 && carrierWide < 0.36) ||
          isWideBackOverlapOn(state, agent, carrier, carrierDepth, isRestDefender, doctrine.flankBias))
      ) {
        // 2) Overlap run outside the ball carrier down the touchline
        const touchY = carrier.y < 0.5 ? 0.09 : 0.91;
        targetX = clamp(
          isHome
            ? Math.max(anchor.x, carrier.x + 0.105)
            : Math.min(anchor.x, carrier.x - 0.105),
          0.12,
          0.90,
        );
        targetY = touchY;
        sprintDemand = 0.92;
        intent = 'overlap_run';
        // v12.39 one overlapping run per flank at a time
        overlapTakenSides.add(Math.sign(carrier.y - 0.5));
      } else if (
        sameFlankAsCarrier &&
        !isStriker &&
        carrierDepth >= 0.46 &&
        carrierWide >= 0.24 &&
        (agent.profile.assignedRole === 'inverted_fb' ||
          agent.profile.assignedRole === 'mezzala' ||
          agent.profile.assignedRole === 'inside_forward' ||
          agent.profile.cutInsideBias > 0.62 ||
          isMidfieldUnderlapOn(state, agent, carrier, carrierDepth, isRestDefender))
      ) {
        // 3) Underlap run inside half-space channel when wide man holds width
        const halfSpaceY = carrier.y < 0.5 ? 0.28 : 0.72;
        targetX = clamp(carrier.x + dir * 0.085, 0.14, 0.90);
        targetY = halfSpaceY;
        sprintDemand = 0.90;
        intent = 'underlap_run';
      } else if (sameFlankAsCarrier && isWideBackSupportBehind(agent, carrier, carrierDepth, isRestDefender)) {
        // v12.85 the wide back comes up behind his winger (the ball back to him, and the overlap on
        // when the winger checks inside): about 9 m behind the ball, a touch wider than it
        const wideSign = carrier.y < 0.5 ? -1 : 1;
        targetX = atkX(isHome, Math.max(getAttackDepth(isHome, anchor.x), carrierDepth - WIDE_BACK_SUPPORT_GAP));
        targetY = clamp(carrier.y + wideSign * 0.05, 0.07, 0.93);
        sprintDemand = Math.max(sprintDemand, 0.8);
        intent = 'support_spot';
      } else if (
        (allowedBoxAttackers.size === 0 || allowedBoxAttackers.has(i)) &&
        ballDepth >= (doctrine.attackUrgency >= CLUTCH_GAMBLE_URGENCY ? 0.56 : 0.62) &&
        (Math.abs(state.ball.y - 0.5) > 0.18 || doctrine.attackUrgency >= CLUTCH_GAMBLE_URGENCY) &&
        (agent.profile.boxCrashBias > (doctrine.attackUrgency >= CLUTCH_GAMBLE_URGENCY ? 0.45 : 0.65) ||
          agent.profile.assignedRole === 'mezzala' ||
          agent.profile.assignedRole === 'shadow_striker' ||
          agent.profile.assignedRole === 'box_to_box' ||
          agent.profile.playstyles.includes('poacher') ||
          agent.profile.assignedRole === 'target_man' ||
          (agent.profile.assignedRole === 'inside_forward' && !sameFlankAsCarrier) ||
          // v12.51 on a wide ball the centre-forward always attacks the box, and so does the far-side
          // wide forward (a wing-play side sends a central midfielder in too)
          agent.profile.subPosition === 'ST' ||
          ((agent.profile.subPosition === 'LW' || agent.profile.subPosition === 'RW') && !sameFlankAsCarrier) ||
          (doctrine.flankBias >= 0.62 && agent.profile.subPosition === 'CM' && agent.profile.boxCrashBias > 0.4))
      ) {
        // 4) Late Box Crash: the centre-forward to the near post / penalty spot, the far-side man to the
        // far post, the rest to the spot corridor (v12.51 deeper into the box than the 0.855 edge)
        const ballSide = state.ball.y < 0.5 ? -1 : 1;
        const isCf = agent.profile.subPosition === 'ST';
        targetX = atkX(isHome, isCf ? BOX_CRASH_CF_DEPTH : BOX_CRASH_DEPTH);
        targetY = isCf
          ? 0.5 + ballSide * 0.05
          : sameFlankAsCarrier
            ? 0.50
            : clamp(0.5 - ballSide * 0.1, 0.36, 0.64);
        // v12.59 the double movement: a step to draw his man, then the dart to the blind side of him
        const move = resolveBoxDoubleMovementTarget({
          agent,
          slot: i,
          baseX: targetX,
          baseY: targetY,
          ballX: state.ball.x,
          ballY: state.ball.y,
          oppAgents,
          isHome,
          tickIdx,
        });
        if (move.phase !== 'none') {
          if (move.phase === 'dart' && agent.boxMovePhase === 'check') {
            state.stats.doubleMovements = (state.stats.doubleMovements ?? 0) + 1;
          }
          targetX = move.x;
          targetY = move.y;
        }
        agent.boxMovePhase = move.phase;
        sprintDemand = 0.94;
        intent = 'late_box_crash';
      } else if (
        carrierDepth >= 0.3 &&
        carrierDepth < 0.8 &&
        (agent.x - carrier.x) * dir > 0.04 &&
        (oppBacklineX - agent.x) * dir > -0.015 &&
        (oppBacklineX - agent.x) * dir < 0.13 &&
        getAttackDepth(isHome, oppBacklineX) < 0.86 &&
        (agent.profile.assignedRole === 'line_breaker_st' ||
          agent.profile.assignedRole === 'inside_forward' ||
          agent.profile.assignedRole === 'shadow_striker' ||
          agent.profile.playstyles.includes('line_breaker') ||
          agent.profile.playstyles.includes('poacher') ||
          agent.profile.runBehindBias > 0.55) &&
        ((tickIdx + i * 37) % RUN_IN_BEHIND_CYCLE_TICKS < RUN_IN_BEHIND_ACTIVE_TICKS ||
          // v12.42 a counter-minded side breaks on the turnover: every runner goes at once
          (mode === 'transition_attack' && doctrine.counterSprintUrgency >= COUNTER_ALL_RUNS_URGENCY))
      ) {
        // 5a) Run in behind: he goes FIRST, off the last defender's shoulder; the pass has to find him.
        // v12.42 Law 11: until the ball is played he bends his run along the line (onside), then goes
        const shoulderY = clamp(lerp(agent.y, 0.5, 0.12), 0.12, 0.88);
        targetX = clamp(offsideLineX - dir * offsideHoldMarginOf(agent), 0.1, 0.93);
        targetY = clamp(shoulderY + (shoulderY < 0.5 ? 0.035 : -0.035), 0.12, 0.88);
        sprintDemand = 1.0;
        intent = 'run_in_behind';
      } else if (
        ballDepth >= 0.62 &&
        (agent.profile.assignedRole === 'line_breaker_st' ||
          (agent.profile.runBehindBias > 0.72 && Math.abs(agent.y - 0.5) < 0.18))
      ) {
        // 5) Dummy run pulling central marker laterally to unlock inside lane for carrier/runner
        const pullSign = carrier.y < 0.5 ? 1 : -1;
        targetX = clamp(offsideLineX - dir * OFFSIDE_HOLD_MARGIN, 0.12, 0.91);
        targetY = clamp(0.5 + pullSign * 0.18, 0.20, 0.80);
        sprintDemand = 0.92;
        intent = 'dummy_run';
      } else {
        // 6) Buckland Support Spot v2 with stored supportSpotX/Y & +0.08 score hysteresis!
        const anchorDrift = Math.hypot(
          agent.supportSpotX - anchor.x,
          agent.supportSpotY - anchor.y,
        );
        const shouldReeval =
          (tickIdx + i * 3) % 16 === 0 ||
          anchorDrift > 0.16 ||
          agent.supportSpotScore < -100;

        // v12.40 complementary relational slot (outlet / depth / width / weak side / pocket) shapes
        // the support spot itself, so the stored spot stays the target between evaluations
        const compSlot = relationalPlan?.phase === 'attack' ? relationalPlan.assignments[i] : null;
        const compBlend =
          compSlot && isComplementaryRelationalRole(compSlot.role) ? resolveRelationalBlend(compSlot, tickIdx) : 0;
        if (shouldReeval) {
          const evalRes = pickBestSupportSpot({
            agent,
            anchor,
            carrier,
            teammates: agents,
            defenders: oppAgents,
            atkDoctrine: doctrine,
            defDoctrine: oppDoctrine,
            oppBacklineX,
          });
          // Hysteresis: switch spot only if strictly better by +0.08 or previous drifted
          const candX = compSlot && compBlend > 0 ? lerp(evalRes.spot.x, compSlot.x, compBlend) : evalRes.spot.x;
          const candY = compSlot && compBlend > 0 ? lerp(evalRes.spot.y, compSlot.y, compBlend) : evalRes.spot.y;
          if (
            evalRes.score > agent.supportSpotScore + 0.08 ||
            anchorDrift > 0.16 ||
            (compBlend > 0 && Math.hypot(candX - agent.supportSpotX, candY - agent.supportSpotY) > 0.07)
          ) {
            agent.supportSpotX = candX;
            agent.supportSpotY = candY;
            agent.supportSpotScore = evalRes.score;
          }
        }
        if (compSlot && compBlend > 0) {
          agent.relationalRole = compSlot.role;
          state.stats.relationalRoleTicksById[compSlot.role] += 1;
        }
        targetX = agent.supportSpotX;
        targetY = agent.supportSpotY;
        intent = 'support_spot';
        // v12.51 a back-four man supports from his line once the ball is out of the own third, never
        // from the edge of his own box (v12.50 support spots took the CBs to 7-25 m with the ball at
        // 45-65 m, so the line was deeper on the ball than off it)
        const backSub = agent.profile.subPosition;
        if ((backSub === 'CB' || backSub === 'LB' || backSub === 'RB') && ballDepth >= BACKLINE_SUPPORT_MIN_BALL_DEPTH) {
          const floor = Math.min(
            getAttackDepth(isHome, anchor.x) - BACKLINE_SUPPORT_BELOW_ANCHOR,
            ballDepth - BACKLINE_SUPPORT_MIN_BEHIND_BALL,
          );
          if (getAttackDepth(isHome, targetX) < floor) targetX = atkX(isHome, floor);
        }

        // v12.39 pass and move: the man who just passed attacks the next pocket of space ahead of him
        const ggRun = agent.giveAndGoRun;
        if (ggRun && ggRun.until > state.simTime && (agent.postPassMoveTimer ?? 0) > 0) {
          // v12.54 the spin round the marker: straight into the space behind him for the return ball
          targetX = ggRun.x;
          targetY = ggRun.y;
          sprintDemand = Math.max(sprintDemand, 0.95);
        } else if ((agent.postPassMoveTimer ?? 0) > 0) {
          if (ggRun) agent.giveAndGoRun = null;
          let bestSpace = -1;
          for (const lat of [0, -0.07, 0.07]) {
            const cand = {
              x: clamp(agent.x + dir * 0.09, 0.08, 0.92),
              y: clamp(agent.y + lat, 0.08, 0.92),
            };
            const space = evaluateSpotClearance(cand, oppAgents);
            if (space > bestSpace) {
              bestSpace = space;
              targetX = cand.x;
              targetY = cand.y;
            }
          }
          sprintDemand = Math.max(sprintDemand, 0.82);
        }
        // v12.39 cover-shadow escape: a defender standing on the line from the ball hides him, so he
        // steps out of the shadow (the side away from that defender)
        for (let o = 1; o < oppAgents.length; o += 1) {
          const od = oppAgents[o];
          const seg = pointToSegmentDistance(od.x, od.y, carrier.x, carrier.y, targetX, targetY);
          if (seg.proj <= 0.12 || seg.proj >= 0.92) continue;
          if (seg.dist < 0.028) {
            const side = targetY >= od.y ? 1 : -1;
            targetY = clamp(targetY + side * 0.05, 0.07, 0.93);
            break;
          }
        }
      }

      // Enforce deep playmaker / CDM central buildup axis strictly ahead of CB line
      if (isDeepPlaymaker && i !== lavolpianaSlot) {
        const curDepth = getAttackDepth(isHome, targetX);
        if (mode === 'progression') {
          targetX = atkX(isHome, clamp(curDepth, cbDepth + 0.065, cbDepth + 0.165));
        } else if (curDepth < cbDepth + 0.045) {
          targetX = atkX(isHome, cbDepth + 0.045);
        }
      }

      // v12.40 relational role (team-mate / opponent aware), weighted by football IQ
      const relSlot = relationalPlan?.phase === 'attack' ? relationalPlan.assignments[i] : null;
      if (relSlot && !isComplementaryRelationalRole(relSlot.role)) {
        const role = relSlot.role;
        const fitsIntent =
          role === 'clear_for_iso'
            ? intent !== 'lavolpiana_drop' && intent !== 'run_in_behind' && intent !== 'late_box_crash'
            : role === 'relief_check_to_ball'
              ? intent === 'support_spot' ||
                intent === 'underlap_run' ||
                intent === 'dummy_run' ||
                intent === 'late_box_crash'
              : role === 'stretch_pin_away'
                ? intent === 'support_spot' || intent === 'underlap_run'
                : false;
        if (fitsIntent) {
          const blend = resolveRelationalBlend(relSlot, tickIdx);
          if (blend > 0) {
            targetX = lerp(targetX, relSlot.x, blend);
            targetY = lerp(targetY, relSlot.y, blend);
            const roleSprint = role === 'relief_check_to_ball' ? 0.84 : role === 'clear_for_iso' ? 0.8 : 0.78;
            sprintDemand = Math.max(sprintDemand, lerp(sprintDemand, roleSprint, blend));
            if (role === 'relief_check_to_ball' || role === 'clear_for_iso') intent = 'support_spot';
            agent.relationalRole = role;
            state.stats.relationalRoleTicksById[role] += 1;
          }
        }
      }

      // Penalty box crowding relief: keep non-selected runners in Zone 14 / penalty arc or wide cutback channels
      if (
        allowedBoxAttackers.size > 0 &&
        !allowedBoxAttackers.has(i) &&
        (!carrier || carrier.slotIndex !== i)
      ) {
        const tgtDepth = getAttackDepth(isHome, targetX);
        if (tgtDepth >= 0.82 && Math.abs(targetY - 0.5) <= 0.30) {
          if (
            agent.profile.assignedRole === 'touchline_winger' ||
            agent.profile.assignedRole === 'overlapping_wb'
          ) {
            targetY = targetY < 0.5 ? 0.14 : 0.86;
            targetX = atkX(isHome, clamp(tgtDepth, 0.72, 0.82));
          } else {
            targetX = atkX(isHome, clamp(tgtDepth, 0.71, 0.79));
            const arcLane = i % 3 === 0 ? 0.34 : i % 3 === 1 ? 0.50 : 0.66;
            targetY = lerp(targetY, arcLane, 0.55);
          }
        }
      }

      // Role-specific focal finish magnet inside final third
      if (
        agent.profile.focalMode === 'finish' &&
        agent.profile.isFocalPoint &&
        ballDepth >= 0.58 &&
        intent === 'support_spot'
      ) {
        targetX = lerp(targetX, atkX(isHome, 0.85), 0.32);
        // v12.82.0 a finisher hunts the pocket between the centre-backs, not the spot they stand on
        targetY = lerp(targetY, pickFocalFinishPocketY(isHome, oppAgents), FOCAL_FINISH_POCKET_PULL);
      }

      if (
        agent.profile.runBehindBias > 0.78 &&
        Math.hypot(targetX - agent.x, targetY - agent.y) > 0.10 &&
        (isHome ? targetX > oppBacklineX - 0.02 : targetX < oppBacklineX + 0.02)
      ) {
        sprintDemand = 0.95;
        state.runIndicators.push({
          from: { x: agent.x, y: agent.y },
          to: { x: targetX, y: targetY },
          color: '#38bdf8',
          alpha: 0.45,
          isThirdMan: false,
        });
      }

      agent.offBallIntent = intent;
      state.stats.offBallIntentTicksById[intent] += 1;
    } else if (hasBall) {
      // In-Possession during pass flight: preserve attacking shape & Regista midfield floor
      agent.roleAction = 'support';
      const cbDepth = getAttackDepth(isHome, teamCbLineX);
      const isDeepPlaymaker =
        agent.profile.assignedRole === 'regista' ||
        agent.profile.assignedRole === 'ball_winner_anchor' ||
        agent.profile.subPosition === 'CDM';
      const crossSpot = crossAttackSpots?.get(i);
      if (crossSpot) {
        targetX = crossSpot.x;
        targetY = crossSpot.y;
        sprintDemand = CROSS_ATTACK_SPRINT;
        intent = 'late_box_crash';
      } else if (i === lavolpianaSlot) {
        targetX = clamp(teamCbLineX - dir * 0.015, 0.15, 0.85);
        targetY = 0.5;
        intent = 'lavolpiana_drop';
      } else {
        if (isDeepPlaymaker) {
          const curDepth = getAttackDepth(isHome, targetX);
          if (mode === 'progression') {
            targetX = atkX(isHome, clamp(curDepth, cbDepth + 0.065, cbDepth + 0.165));
          } else if (curDepth < cbDepth + 0.045) {
            targetX = atkX(isHome, cbDepth + 0.045);
          }
        }
        intent = 'hold_shape';
      }
      agent.offBallIntent = intent;
      state.stats.offBallIntentTicksById[intent] += 1;
    } else {
      // Out of Possession: Full Back-4/5 line synchronization + ball-side compact block shuttle
      const subPos = agent.profile.subPosition;
      const cbDepth = getAttackDepth(isHome, teamCbLineX);
      const isCb = subPos === 'CB';
      const isFullback = subPos === 'LB' || subPos === 'RB';
      const isRecoveredWb =
        (subPos === 'LWB' || subPos === 'RWB') &&
        getAttackDepth(isHome, agent.x) <= cbDepth + 0.14;
      const isBacklineDef = isCb || isFullback || isRecoveredWb;

      agent.roleAction = isBacklineDef ? 'mark' : 'cover';

      const ballSideOffsetY = (state.ball.y - 0.5) * 0.24;
      const weakSideWide =
        (isFullback || isRecoveredWb) &&
        Math.abs(state.ball.y - 0.5) > 0.16 &&
        Math.sign(anchor.y - 0.5) !== Math.sign(state.ball.y - 0.5);

      if (isBacklineDef) {
        targetX = lerp(targetX, steppedBacklineX, clamp(lineDisc * 0.58 + lineMarshal.pinLift, 0, 0.82));
        targetY = lerp(targetY, clamp(anchor.y + ballSideOffsetY, 0.09, 0.91), 0.45);
        if (weakSideWide) {
          const tuckY = state.ball.y < 0.5 ? 0.68 : 0.32;
          targetY = lerp(targetY, tuckY, 0.45);
        }
        intent = isCb && lineDisc > 0.62 ? 'offside_trap_step' : 'hold_shape';
      } else if (
        agent.profile.assignedRole === 'ball_winner_anchor' ||
        agent.profile.assignedRole === 'covering_stopper'
      ) {
        // Screen central Zone 14 pocket in front of CBs + shuttle horizontally toward ball
        targetX = lerp(targetX, teamCbLineX + dir * 0.085, 0.35);
        targetY = lerp(targetY, clamp(state.ball.y, 0.32, 0.68), 0.42);
        intent = 'cover_shadow';
        // v12.41.0: the ball-winning anchor shadows their free 10 / focal point in Zone 14
        if (agent.profile.assignedRole === 'ball_winner_anchor') {
          const shadowRef = findZone14Playmaker(oppAgents, isHome);
          if (shadowRef) {
            const mp = goalSideMarkPoint(shadowRef, isHome);
            targetX = lerp(targetX, mp.x, ANCHOR_SHADOW_BLEND);
            targetY = lerp(targetY, mp.y, ANCHOR_SHADOW_BLEND);
          }
        }
      } else {
        targetY = lerp(targetY, clamp(anchor.y + ballSideOffsetY * 0.9, 0.10, 0.90), 0.40);
        intent = 'hold_shape';
      }
      // v12.40 relational cover: fill a pressing team-mate's gap, screen a free man, hand over runners
      const relSlot = relationalPlan?.phase === 'defense' ? relationalPlan.assignments[i] : null;
      if (relSlot) {
        const blend = resolveRelationalBlend(relSlot, tickIdx);
        if (blend > 0) {
          let relX = relSlot.x;
          let relY = relSlot.y;
          const ref = relSlot.refIdx >= 0 ? oppAgents[relSlot.refIdx] : null;
          if (ref && relSlot.role === 'handoff_mark') {
            const p = goalSideMarkPoint(ref, isHome);
            relX = p.x;
            relY = p.y;
          } else if (ref && relSlot.role === 'protect_danger_pocket') {
            const p = dangerBlockPoint({ x: state.ball.x, y: state.ball.y }, ref, isHome);
            relX = p.x;
            relY = p.y;
          }
          targetX = lerp(targetX, relX, blend);
          targetY = lerp(targetY, relY, blend);
          const roleSprint = relSlot.role === 'handoff_mark' ? 0.84 : relSlot.role === 'cover_vacated_gap' ? 0.82 : 0.8;
          sprintDemand = Math.max(sprintDemand, lerp(sprintDemand, roleSprint, blend));
          if (intent === 'hold_shape') intent = 'cover_shadow';
          agent.relationalRole = relSlot.role;
          state.stats.relationalRoleTicksById[relSlot.role] += 1;
        }
      }
      // v12.46 pressing system: the man, the sweeper, the delay / run back, the compass, the chain cover
      const pr = applyPressingToDefendTarget({
        state,
        isHome,
        plan: pressPlan,
        agent,
        idx: i,
        oppAgents,
        anchor,
        targetX,
        targetY,
        sprintDemand,
      });
      if (pr.active) {
        targetX = pr.x;
        targetY = pr.y;
        sprintDemand = pr.sprintDemand;
        jockeyNow = pr.jockey;
        pursuitNow = pr.followVel ?? null;
        if (intent === 'hold_shape' && pr.jockey) intent = 'cover_shadow';
      }
      // v12.84.0 the line commander's call: the back-line men not on a runner hold one flat line
      if (
        isBacklineDef &&
        lineMarshal.holdGain > 0 &&
        !pr.active &&
        noCue &&
        (!relSlot || relSlot.role !== 'handoff_mark')
      ) {
        targetX = lerp(targetX, steppedBacklineX, lineMarshal.holdGain);
      }
      // v12.84.0 the breakwater core axis picks their ace up goal-side as he comes into our half
      if (agent.profile.coreAxisMode === 'breakwater' && i !== 0 && noCue && !state.restart) {
        const ace = findOpponentAce(oppAgents);
        if (ace) {
          const blend = resolveBreakwaterShadowBlend(
            getAttackDepth(!isHome, ace.x),
            resolveCoreAxisStrength(agent.profile),
          );
          if (blend > 0) {
            const mp = goalSideMarkPoint(ace, isHome);
            targetX = lerp(targetX, mp.x, blend);
            targetY = lerp(targetY, mp.y, blend);
            if (intent === 'hold_shape') intent = 'cover_shadow';
          }
        }
      }
      // v12.46 the Stones centre-back who stepped into midfield sprints back on the turnover
      {
        const bu = getBuildupSide(state, isHome);
        if (bu.stonesIdx === i && state.simTime - bu.stonesAt < 3) sprintDemand = Math.max(sprintDemand, 0.95);
      }
      // v12.44 counter identity: the waiting forwards stay on the halfway line for the outlet
      if (grammarFrame.live) targetX = holdFrontWaiterTarget(grammarFrame, i, targetX);
      agent.offBallIntent = intent;
      state.stats.offBallIntentTicksById[intent] += 1;
    }

    if (
      hasBall &&
      carrier &&
      i !== carrier.slotIndex &&
      i !== 0 &&
      noCue &&
      agent.callForBallTimer <= 0 &&
      agent.spriteActionLockTimer <= 0 &&
      (tickIdx + i * 23) % 210 === 0 &&
      (intent === 'support_spot' || intent === 'overlap_run' || intent === 'underlap_run')
    ) {
      let minOppD = 999;
      for (let o = 1; o < oppAgents.length; o += 1) {
        const od = Math.hypot(oppAgents[o].x - agent.x, oppAgents[o].y - agent.y);
        if (od < minOppD) minOppD = od;
      }
      if (minOppD > 0.085 && Math.hypot(agent.vx, agent.vy) < 0.045) {
        agent.callForBallTimer = 0.60;
      }
    }

    // v12.44 grammar on the support target: rest defence, flank rotation, isolation, 3v2, vacant lane,
    // staggered diagonal angles (ball-zone spacing and the offside hold still apply after it)
    if (hasBall && grammarFrame.live && i !== 0 && (!carrier || i !== carrier.slotIndex)) {
      const gr = applyGrammarToSupportTarget({
        frame: grammarFrame,
        state,
        agents,
        agent,
        idx: i,
        targetX,
        targetY,
        sprintDemand,
        intent,
      });
      targetX = gr.x;
      targetY = gr.y;
      sprintDemand = gr.sprintDemand;
      if (gr.intent !== intent) {
        intent = gr.intent;
        agent.offBallIntent = intent;
      }
    }

    // v12.46 build-up shape (+1 back unit, released men, Stones step), the long-ball 9 and the six
    // press-escape jobs (each only when the player has read it)
    if (hasBall && i !== 0 && (!carrier || i !== carrier.slotIndex) && noCue && !state.restart) {
      const bu = applyBuildupToSupportTarget({
        state,
        isHome,
        frame: buildupFrame,
        agent,
        idx: i,
        targetX,
        targetY,
        sprintDemand,
      });
      targetX = bu.x;
      targetY = bu.y;
      sprintDemand = bu.sprintDemand;
      const by = applyBypassToSupportTarget({ state, isHome, agent, idx: i, targetX, targetY, sprintDemand });
      if (by.active) {
        targetX = by.x;
        targetY = by.y;
        sprintDemand = by.sprintDemand;
      }
      const pe = applyPressEscapeToSupportTarget({ state, isHome, agent, idx: i, targetX, targetY, sprintDemand });
      if (pe.active) {
        targetX = pe.x;
        targetY = pe.y;
        sprintDemand = pe.sprintDemand;
        if (intent !== 'support_spot') {
          intent = 'support_spot';
          agent.offBallIntent = intent;
        }
      }
    }

    // v12.82.0 the width instruction, on the shape the grammar and build-up jobs leave him: a wide man
    // in shape stays out on the touchline under a wide style and comes in off it under a narrow one
    // (his runs and box crashes as they are; lateral only, so a man held back stays as deep)
    if (
      hasBall &&
      i !== 0 &&
      (!carrier || i !== carrier.slotIndex) &&
      (intent === 'support_spot' || (!carrier && intent === 'hold_shape'))
    ) {
      targetY = resolveStyleWidthTargetY(targetY, agent.profile.subPosition, doctrine.styleShift?.width ?? 0);
    }

    const overflowRank = sixYardOverflow.get(i);
    if (overflowRank !== undefined) {
      // Spread out: alternate the penalty-spot band (0.11-0.14) and the far-post / arc band (0.16-0.20)
      const farSide = state.ball.y < 0.5 ? 1 : -1;
      const spotBand = overflowRank % 2 === 0;
      const bandDepth = spotBand ? 0.11 + (overflowRank % 3) * 0.015 : 0.16 + (overflowRank % 3) * 0.02;
      targetX = atkX(!isHome, bandDepth);
      targetY = spotBand
        ? clamp(agent.y, 0.38, 0.62)
        : clamp(0.5 + farSide * (0.1 + (overflowRank % 2) * 0.04), 0.3, 0.7);
      state.stats.sixYardSpreads += 1;
    }

    // v12.42 ball-zone spacing (anti-swarm): off-ball players who are not the carrier's short option or
    // the press unit (those `continue`d above) leave the ball zone. Runs past the ball, box crashes and
    // a defence protecting its own box keep their spots.
    if (
      i !== 0 &&
      (!carrier || i !== carrier.slotIndex) &&
      i !== shortOptionIdx &&
      overflowRank === undefined &&
      intent !== 'overlap_run' &&
      intent !== 'underlap_run' &&
      intent !== 'late_box_crash' &&
      (hasBall || ballOwnDepth > BALL_ZONE_BOX_EXEMPT_OWN_DEPTH) &&
      // v12.45 (freeze fix) nobody is pushed away from a loose ball: it is there to be won
      !isLooseBall(state.ball)
    ) {
      const clearR = hasBall ? BALL_ZONE_SUPPORT_CLEAR : BALL_ZONE_BLOCK_CLEAR;
      // a pass in flight: the zone is where it will be received
      const passing = state.ball.ownerIdx === null && state.ball.passTargetIdx !== null && state.ball.flightProgress < 1;
      // our own carrier: the zone is centred on him (the ball sits at his front foot)
      const zoneX = carrier ? carrier.x : passing ? state.ball.destX : state.ball.x;
      const zoneY = carrier ? carrier.y : passing ? state.ball.destY : state.ball.y;
      const ox = targetX - zoneX;
      const oy = targetY - zoneY;
      const od = Math.hypot(ox, oy);
      if (od < clearR) {
        let ux = od > 1e-4 ? ox / od : agent.x - zoneX;
        let uy = od > 1e-4 ? oy / od : agent.y - zoneY;
        const un = Math.hypot(ux, uy);
        if (un < 1e-4) {
          ux = -dir;
          uy = 0;
        } else {
          ux /= un;
          uy /= un;
        }
        // a defender gives ground goal-side, never upfield of the ball
        if (!hasBall && ux * dir > 0) ux = -ux;
        targetX = clamp(zoneX + ux * clearR, 0.04, 0.96);
        targetY = clamp(zoneY + uy * clearR, 0.06, 0.94);
        state.stats.ballZoneSpacings = (state.stats.ballZoneSpacings ?? 0) + 1;
      }
      // caught inside the ball zone: he moves out of it briskly instead of strolling
      if (Math.hypot(agent.x - zoneX, agent.y - zoneY) < clearR) {
        sprintDemand = Math.max(sprintDemand, BALL_ZONE_EXIT_SPRINT);
      }
    }

    // v12.42 Law 11: before the ball is played nobody in possession waits beyond the offside line.
    // Line-breakers / high IQ ride it at 0.6 m, the rest at 0.8 m.
    // v12.42.1 timed runs: a runner on the line reads the carrier and goes a beat before the ball is played
    // - by his IQ, role and team style a touch late (onside, at speed) or too early (beyond the line when
    // it is played: flagged if the passer cannot see it and plays him in).
    if (hasBall && i !== 0 && (!carrier || i !== carrier.slotIndex) && !crossAttackSpots?.has(i)) {
      // a runner - or a forward held at the line who wants to be beyond it - can time a run off it
      const sub = agent.profile.subPosition;
      const shoulderHoldX = resolveOnsideHoldX(offsideLineNowX, isHome, offsideHoldMarginOf(agent));
      // v12.42.1 in the attacking half a striker plays on the last defender's shoulder (pins the line):
      // a line-breaker all the time, a target man / playmaking focal point mostly comes short
      const pinW =
        carrier !== null && (mode === 'progression' || mode === 'transition_attack') && ballDepth >= LINE_PIN_MIN_BALL_DEPTH
          ? resolveLinePinWeight(agent, doctrine)
          : 0;
      let pinned = false;
      if (pinW > 0) {
        const pull = getAttackDepth(isHome, shoulderHoldX) - getAttackDepth(isHome, targetX);
        if (pull > 0 && pull < LINE_PIN_MAX_PULL) {
          // he drifts toward it as hard as he pins it; from half a pin on he is the one riding it
          // v12.51 a centre-forward who pins it stands ON the last defender's shoulder (v12.50 left him
          // 8-12 m short of it, so the box was empty when the ball got wide)
          const centreForward = sub === 'ST' || agent.profile.assignedRole === 'line_breaker_st';
          targetX = lerp(targetX, shoulderHoldX, centreForward && pinW >= 0.5 ? Math.min(1, pinW + LINE_PIN_ST_EXTRA) : pinW);
          pinned = pinW >= 0.5;
          // well short of it: he gets up there briskly
          if (pinned && getAttackDepth(isHome, shoulderHoldX) - getAttackDepth(isHome, agent.x) > LINE_PIN_HURRY_GAP) {
            sprintDemand = Math.max(sprintDemand, LINE_PIN_HURRY_SPRINT);
          }
        }
      }
      const wantsBeyond = getAttackDepth(isHome, targetX) > getAttackDepth(isHome, shoulderHoldX);
      const forwardRun =
        // a run he has set off on goes on until the ball is played or he gives it up
        (agent.timedRunGoAt !== null && agent.timedRunGoAt !== undefined) ||
        intent === 'run_in_behind' ||
        intent === 'late_box_crash' ||
        intent === 'dummy_run' ||
        intent === 'overlap_run' ||
        pinned ||
        (wantsBeyond &&
          (sub === 'ST' || sub === 'LW' || sub === 'RW' || agent.profile.runBehindBias > 0.55));
      const released =
        forwardRun && carrier !== null && stepTimedRun(state, agent, carrier, isHome, mode, doctrine, offsideLineNowX);
      if (!forwardRun || !carrier) agent.timedRunGoAt = null;
      if (released) {
        targetX = clamp(resolveOnsideHoldX(offsideLineNowX, isHome, -TIMED_RUN_BEYOND), 0.07, 0.93);
        sprintDemand = Math.max(sprintDemand, 1.0);
        agent.offBallIntent = 'run_in_behind';
      } else {
        // a sharp runner reads a stepping line where it will be; a low-IQ one where it is now
        const iq = resolveAgentFootballIq(agent.profile);
        // v12.42.1 ... and nobody reads it to the centimetre: he misjudges it by a little (a low-IQ one by
        // more, now and then a metre the wrong side of it without knowing)
        const lineReadX =
          lerp(offsideLineNowX, offsideLineX, clamp((iq - 45) / 45, 0.2, 1)) +
          (isHome ? 1 : -1) * resolveLineReadErrorX(state, isHome, i, iq);
        const holdX = resolveOnsideHoldX(lineReadX, isHome, offsideHoldMarginOf(agent));
        if (getAttackDepth(isHome, targetX) > getAttackDepth(isHome, holdX)) targetX = holdX;
        // Caught beyond it as he reads it (the line stepped up / the run was too early): he comes back
        // v12.49 at a jog, facing play (a forward does not sprint at his own goal to get onside); only a
        // man left well beyond it picks up the pace
        if (isInOffsidePosition(agent.x, lineReadX, isHome)) {
          const beyond = getAttackDepth(isHome, agent.x) - getAttackDepth(isHome, lineReadX);
          const hurry = beyond > OFFSIDE_RECOVER_HURRY_GAP;
          sprintDemand = hurry ? OFFSIDE_RECOVER_HURRY_SPRINT : 0;
          paceMult = hurry ? OFFSIDE_RECOVER_HURRY_PACE : OFFSIDE_RECOVER_JOG_PACE;
          state.stats.offsideJogBacks = (state.stats.offsideJogBacks ?? 0) + (hurry ? 0 : 1);
        }
      }
    }

    // v12.49 with the ball in the final third a forward does not run back to his shape spot: he holds the
    // edge of the play (the cut-back, the second ball), always behind the ball so onside
    if (
      hasBall &&
      i !== 0 &&
      intent === 'hold_shape' &&
      (!carrier || i !== carrier.slotIndex) &&
      ballDepth >= FINAL_THIRD_MIN_DEPTH &&
      FORWARD_HOLD_SUBS.has(agent.profile.subPosition)
    ) {
      const floor = ballDepth - FORWARD_MAX_BEHIND_BALL;
      if (getAttackDepth(isHome, targetX) < floor) targetX = atkX(isHome, Math.min(floor, Math.max(getAttackDepth(isHome, agent.x), getAttackDepth(isHome, targetX))));
    }
    // v12.49 in possession, a forward up the pitch who drifts back into the shape does it at a jog, facing
    // play (he is not chasing anything; a man checking short for the ball keeps his pace)
    const agentDepthNow = getAttackDepth(isHome, agent.x);
    if (
      hasBall &&
      paceMult === undefined &&
      i !== 0 &&
      intent === 'hold_shape' &&
      (!carrier || i !== carrier.slotIndex) &&
      mode !== 'transition_attack' &&
      FORWARD_HOLD_SUBS.has(agent.profile.subPosition) &&
      agentDepthNow >= SHAPE_DRIFT_BACK_MIN_DEPTH &&
      (agentDepthNow > ballDepth + SHAPE_DRIFT_BACK_MIN_AHEAD || agentDepthNow >= FINAL_THIRD_MIN_DEPTH) &&
      agentDepthNow - getAttackDepth(isHome, targetX) > SHAPE_DRIFT_BACK_MIN_GAP
    ) {
      sprintDemand = 0;
      paceMult = SHAPE_DRIFT_BACK_PACE;
    }

    // v12.58 the recovery run: out of possession, a man the ball has gone past (it is nearer his own goal
    // than he is) and whose place is back there runs back hard, on a curve of how far it has gone by and
    // of his engine (legs, defending, reading, pressing appetite) and what is left in his tank
    if (!hasBall && i !== 0 && paceMult === undefined && !state.restart && state.ball.ownerTeamIsHome === !isHome) {
      const recover = resolveRecoveryRunShare(agent, agentDepthNow - ballDepth, agentDepthNow - getAttackDepth(isHome, targetX));
      if (recover > 0) {
        const lifted = lerp(sprintDemand, 1, recover);
        if (lifted > sprintDemand + 0.02) state.stats.recoveryRunTicks = (state.stats.recoveryRunTicks ?? 0) + 1;
        sprintDemand = Math.max(sprintDemand, lifted);
      }
    }

    // v13.0 ten yards at a free kick: nobody but the kicker's side stands over the ball
    if (state.restart && i !== 0) {
      const back = resolveFreeKickRetreat(state.restart, isHome, { x: targetX, y: targetY });
      if (back) {
        targetX = back.x;
        targetY = back.y;
      }
      if (resolveFreeKickRetreat(state.restart, isHome, agent)) sprintDemand = Math.max(sprintDemand, 0.62);
    }

    applyBreakChaseSteering(breakChase, breakCarrier, isHome, i, {
      agent,
      targetX,
      targetY,
      sprintDemand,
      teammates: agents,
      opponents: oppAgents,
      jockeyBallPos: { x: state.ball.x, y: state.ball.y },
      doctrine,
      dt: effDt,
      isJockeying: jockeyNow || undefined,
      isDefendingTeam: !hasBall,
      speedBoost: paceMult,
      pursuitVel: pursuitNow,
    });
  }
}

/** v12.58 the recovery run starts once the ball is this far past him (~2 m) and is full at ~20 m. */
export const RECOVERY_RUN_FROM_GAP = 0.02;
export const RECOVERY_RUN_FULL_GAP = 0.19;
/** ... only toward a place at least this far back (~1.5 m): a man already in it holds. */
export const RECOVERY_RUN_MIN_BACK = 0.014;
/** Line men run back flat out; midfield nearly as hard; a front man only partly (he is the outlet). */
const RECOVERY_RUN_LINE_WEIGHT: Readonly<Record<PlayerAgentProfile['position'], number>> = { GK: 0, DF: 1, MF: 0.88, FW: 0.42 };

/** v12.58 his appetite for the run back: 0.35..1 on a curve of legs / defending / reading / press, x tank. */
/** v12.85 a cheap integer hash in [0, 1) for a run's window (no RNG draw: the same picture, the same call). */
function runWindowRoll(a: number, b: number, c: number): number {
  let h = Math.imul(a + 0x9e3779b1, 0x85ebca6b) ^ Math.imul(b + 0x27d4eb2f, 0xc2b2ae35) ^ Math.imul(c + 0x165667b1, 0x27d4eb2f);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return (h >>> 0) / 4294967296;
}

/** v12.85 seconds one overlap / underlap call holds before it is read again. */
export const WIDE_RUN_WINDOW_SEC = 2.4;

/** v12.88 how far past the man on the ball an overlap already under way carries on (pitch depth, ~14 m) */
export const OVERLAP_RUN_PAST_BALL_MAX = 0.13;

/** v12.88 how far inside the man on the ball may cut while the overlap outside him carries on (~5 m off centre) */
export const OVERLAP_RUN_CUT_INSIDE_MIN_WIDE = 0.075;

/**
 * v12.85 any wide back can go round his winger, not only the overlapping wing-back: the man on the ball
 * is off the touchline (cut inside, or held up in the channel) up the pitch, the back is behind him and
 * not one of the men kept back. How often he goes is his own (overlap tendency) and the side's (flank
 * play), read once a window per possession so the run is set and carried through, not flickered.
 */
export function isWideBackOverlapOn(
  state: Pick<PitchSimState, 'simTime' | 'overlapCall'>,
  agent: PlayerAgentState,
  carrier: PlayerAgentState,
  carrierDepth: number,
  isRestDefender: boolean,
  flankBias: number,
): boolean {
  const sub = agent.profile.subPosition;
  if (isRestDefender) return false;
  // the man on the ball has held it for him: he goes now
  const call = state.overlapCall;
  if (call && call.isHome === agent.isHome && call.backIdx === agent.slotIndex && call.until > state.simTime) return true;
  if (sub !== 'LB' && sub !== 'RB' && sub !== 'LWB' && sub !== 'RWB') return false;
  if (carrierDepth < 0.5) return false;
  const wide = Math.abs(carrier.y - 0.5);
  // v12.88 a run already going keeps going when the man on the ball cuts inside (that is the room it
  // was made for) and past the ball (it used to switch off the moment he drew level with him)
  const running = agent.offBallIntent === 'overlap_run';
  if (wide < (running ? OVERLAP_RUN_CUT_INSIDE_MIN_WIDE : 0.16) || wide > 0.37) return false;
  // he is behind the ball (he goes round it, not from in front of it)
  const pastBallMax = running ? OVERLAP_RUN_PAST_BALL_MAX : 0.02;
  if (getAttackDepth(agent.isHome, agent.x) > carrierDepth + pastBallMax) return false;
  if (running) return true;
  const share = clamp(0.22 + agent.profile.overlapBias * 0.45 + flankBias * 0.22, 0.18, 0.82);
  return runWindowRoll(agent.slotIndex + (agent.isHome ? 0 : 16), carrier.slotIndex, Math.floor(state.simTime / WIDE_RUN_WINDOW_SEC)) < share;
}

/** v12.85 the longest the man on the ball waits for an overlap (s). */
export const OVERLAP_WAIT_MAX_SEC = 0.85;

/** v12.85 the overlap run stays called for this long after the wait (s). */
export const OVERLAP_CALL_TAIL_SEC = 1.2;

/**
 * v12.85 the wait for an overlap: the man on the ball out wide up the pitch, a man set in front of him
 * (not yet on top of him), and his wide back (or a team-mate already going round) coming up behind on
 * that flank. Null when there is nothing to wait for; else the seconds the run needs to come level.
 */
export function resolveOverlapWait(
  carrier: PlayerAgentState,
  carrierDepth: number,
  teammates: readonly PlayerAgentState[],
  defenders: readonly PlayerAgentState[],
): { sec: number; backIdx: number } | null {
  const isHome = carrier.isHome;
  const dir = isHome ? 1 : -1;
  if (carrier.slotIndex === 0 || carrierDepth < 0.46 || carrierDepth > 0.86 || Math.abs(carrier.y - 0.5) < 0.18) return null;
  let nearestM = 99;
  let inFront = false;
  for (let k = 1; k < defenders.length; k += 1) {
    const d = defenders[k];
    if (d.sentOff) continue;
    const m = Math.hypot((d.x - carrier.x) * PITCH_LENGTH_M, (d.y - carrier.y) * PITCH_WIDTH_M);
    if (m < nearestM) nearestM = m;
    const fwd = (d.x - carrier.x) * dir * PITCH_LENGTH_M;
    if (fwd > 2 && fwd < 14 && Math.abs(d.y - carrier.y) * PITCH_WIDTH_M < 8) inFront = true;
  }
  if (!inFront || nearestM < 3) return null;
  const carrierFwdMs = carrier.vx * dir * PITCH_LENGTH_M;
  let best: { sec: number; backIdx: number } | null = null;
  for (const m of teammates) {
    if (m === carrier || m.slotIndex === 0 || m.sentOff) continue;
    const sub = m.profile.subPosition;
    const wideBack = sub === 'LB' || sub === 'RB' || sub === 'LWB' || sub === 'RWB';
    if (!wideBack && m.offBallIntent !== 'overlap_run') continue;
    if (Math.sign(m.y - 0.5) !== Math.sign(carrier.y - 0.5)) continue;
    const gapM = (carrierDepth - getAttackDepth(isHome, m.x)) * PITCH_LENGTH_M;
    const fwdMs = m.vx * dir * PITCH_LENGTH_M;
    if (gapM < 2 || gapM > 24 || fwdMs < 2.5) continue;
    // the time to come level at his run (he speeds up into it), never longer than a man can wait
    const closing = Math.max(4, Math.max(fwdMs, m.profile.baseMaxSpeed * PITCH_LENGTH_M * 0.85) - Math.max(0, carrierFwdMs));
    const sec = clamp((gapM + 3) / closing, 0.45, OVERLAP_WAIT_MAX_SEC);
    if (!best || sec < best.sec) best = { sec, backIdx: m.slotIndex };
  }
  return best;
}

/** v12.85 how readily he waits for it: the better passer and reader of the game sees it coming. */
export function resolveOverlapWaitWill(profile: PlayerAgentState['profile']): number {
  const k = clamp((profile.attrs.pas * 0.6 + resolveAgentFootballIq(profile) * 0.4 - 68) / 22, 0, 1);
  return 0.3 + 0.45 * k * k * (3 - 2 * k);
}

/** v12.85 how far behind the ball the wide back supports his winger (normalized, ~9 m). */
export const WIDE_BACK_SUPPORT_GAP = 0.085;

/**
 * v12.85 the wide back, not one of the men kept back, comes up behind the winger on the ball up the
 * pitch when he is far behind him (he used to stay 25 - 40 m back, too far for any overlap to arrive).
 */
export function isWideBackSupportBehind(
  agent: PlayerAgentState,
  carrier: PlayerAgentState,
  carrierDepth: number,
  isRestDefender: boolean,
): boolean {
  const sub = agent.profile.subPosition;
  if (sub !== 'LB' && sub !== 'RB' && sub !== 'LWB' && sub !== 'RWB') return false;
  if (isRestDefender || carrierDepth < 0.5 || carrierDepth > 0.88) return false;
  if (Math.abs(carrier.y - 0.5) < 0.2) return false;
  return getAttackDepth(agent.isHome, agent.x) < carrierDepth - WIDE_BACK_SUPPORT_GAP - 0.03;
}

/**
 * v12.85 the central midfielder on the ball's side runs the inside channel when his wide man holds the
 * touchline up the pitch (the underlap), if he is not one of the men kept back and he likes to get forward.
 */
export function isMidfieldUnderlapOn(
  state: Pick<PitchSimState, 'simTime'>,
  agent: PlayerAgentState,
  carrier: PlayerAgentState,
  carrierDepth: number,
  isRestDefender: boolean,
): boolean {
  if (agent.profile.subPosition !== 'CM' || isRestDefender || carrierDepth < 0.5) return false;
  if (Math.abs(carrier.y - 0.5) < 0.3) return false;
  if (getAttackDepth(agent.isHome, agent.x) > carrierDepth + 0.04) return false;
  const share = clamp(0.15 + agent.profile.boxCrashBias * 0.5, 0.15, 0.6);
  return runWindowRoll(agent.slotIndex + (agent.isHome ? 0 : 16), carrier.slotIndex + 40, Math.floor(state.simTime / WIDE_RUN_WINDOW_SEC)) < share;
}

export function resolveRecoveryRunEffort(agent: PlayerAgentState): number {
  const a = agent.profile.attrs;
  const engine = (a.phy ?? 65) * 0.4 + (a.def ?? 55) * 0.25 + resolveAgentFootballIq(agent.profile) * 0.2 + (a.pac ?? 65) * 0.15;
  const will = 1 / (1 + Math.exp(-(engine - 62) / 7));
  const tank = clamp(0.5 + (agent.staminaPct - 30) / 120, 0.5, 1);
  return clamp((0.35 + 0.45 * will + 0.2 * clamp(agent.profile.pressEagerness, 0, 1)) * tank, 0.2, 1);
}

/** v12.58 share of the gap between his shape pace and a flat-out sprint the recovery run takes (0..1). */
export function resolveRecoveryRunShare(agent: PlayerAgentState, ballPastGap: number, backToPlace: number): number {
  if (backToPlace < RECOVERY_RUN_MIN_BACK) return 0;
  const t = clamp((ballPastGap - RECOVERY_RUN_FROM_GAP) / (RECOVERY_RUN_FULL_GAP - RECOVERY_RUN_FROM_GAP), 0, 1);
  if (t <= 0) return 0;
  const ease = t * t * (3 - 2 * t);
  return ease * resolveRecoveryRunEffort(agent) * RECOVERY_RUN_LINE_WEIGHT[agent.profile.position];
}

/** v12.49 drifting back into the shape in possession: a jog (~40 % of his top speed) ... */
export const SHAPE_DRIFT_BACK_PACE = 0.52;
/** v12.49 forwards who hold the edge of play with the ball in the final third, at most this far behind it (~17 m). */
export const FORWARD_HOLD_SUBS: ReadonlySet<string> = new Set(['ST', 'LW', 'RW', 'CAM']);
export const FORWARD_MAX_BEHIND_BALL = 0.16;
/** ... for a forward in their half, this far up the pitch from the ball, going back more than this. */
export const SHAPE_DRIFT_BACK_MIN_DEPTH = 0.55;
export const SHAPE_DRIFT_BACK_MIN_AHEAD = 0.05;
export const SHAPE_DRIFT_BACK_MIN_GAP = 0.02;

/** v12.49 a forward caught offside comes back onside at a jog (~38 % of his top speed) ... */
export const OFFSIDE_RECOVER_JOG_PACE = 0.5;
/** ... unless he is left this far beyond the line (~8 m): then briskly, still short of a sprint. */
export const OFFSIDE_RECOVER_HURRY_GAP = 0.075;
export const OFFSIDE_RECOVER_HURRY_PACE = 0.82;
export const OFFSIDE_RECOVER_HURRY_SPRINT = 0.35;

/** v12.42 ball-zone spacing: off-ball team-mates of the carrier offer from this far (~20 m). */
export const BALL_ZONE_SUPPORT_CLEAR = 0.19;
/** v12.42 ball-zone spacing: defenders outside the press unit hold the block this far from the ball (~16 m). */
export const BALL_ZONE_BLOCK_CLEAR = 0.155;
/** v12.45 loose-ball race: the nearest flat out (x1.2), a second man (x1.12) within 0.22 of his meet point. */
export const LOOSE_CHASE_SPEED_BOOST = 1.2;
/** v12.58 a lost cause chased to the line: run to 0.8% inside it, with the last burst of effort. */
export const KEEP_IN_CHASE_LINE_INSET = 0.008;

/**
 * v12.58 where a man runs to keep a ball in: his meet point while it is still inside the lines,
 * otherwise the point on its path where it reaches the line inset (the last place it can be got).
 */
export function resolveKeepInChaseSpot(ball: { x: number; y: number; vx: number; vy: number }, meet: SimVec2): SimVec2 {
  const ix = KEEP_IN_CHASE_LINE_INSET;
  const iy = KEEP_IN_CHASE_LINE_INSET * 1.5;
  if (meet.x >= ix && meet.x <= 1 - ix && meet.y >= iy && meet.y <= 1 - iy) return meet;
  const tx = ball.vx > 1e-6 ? (1 - ix - ball.x) / ball.vx : ball.vx < -1e-6 ? (ix - ball.x) / ball.vx : Infinity;
  const ty = ball.vy > 1e-6 ? (1 - iy - ball.y) / ball.vy : ball.vy < -1e-6 ? (iy - ball.y) / ball.vy : Infinity;
  const t = Math.max(0, Math.min(tx, ty));
  if (!Number.isFinite(t)) return { x: clamp(meet.x, ix, 1 - ix), y: clamp(meet.y, iy, 1 - iy) };
  return { x: clamp(ball.x + ball.vx * t, ix, 1 - ix), y: clamp(ball.y + ball.vy * t, iy, 1 - iy) };
}
export const KEEP_IN_CHASE_EFFORT = 1.1;
export const LOOSE_SECOND_CHASE_SPEED_BOOST = 1.12;
export const LOOSE_SECOND_CHASER_MAX_DIST = 0.22;
/** v12.53 the longest clearance aimed at a team-mate: an outfielder's hoof / a keeper's punt (m). */
export const CLEAR_TO_MATE_MAX_M = 45;
export const KEEPER_CLEAR_TO_MATE_MAX_M = 60;
/** v12.53 ... and the shortest (closer than this it is a pass, not a clearance) (m). */
export const CLEAR_TO_MATE_MIN_M = 18;
/** v12.53 ... and he has to be at least this much further up the pitch than the kicker (m). */
export const CLEAR_TO_MATE_MIN_GAIN_M = 10;
/** v12.53 a long ball is dropped where he will be about this much later (s of his run). */
export const CLEAR_TO_MATE_LEAD_SEC = 0.6;

/**
 * v12.53 the defending side of a highlight reads a loose ball like a defender: he goes for it when he is
 * on it first or level (at most this much later than their quickest man, s) ...
 */
export const LOOSE_DEF_CONTEST_SLACK_SEC = 0.3;
/** ... closes down the man who will have it when he is only this much later (s) ... */
export const LOOSE_DEF_CLOSE_DOWN_SEC = 1.5;
/** ... arriving this far goal-side of where it is met (m), under control, not diving in. Later than that he holds his place. */
export const LOOSE_DEF_CLOSE_DOWN_GOAL_SIDE_M = 2.5;
/** v12.45 a presser during a Director highlight holds this goal-side stand-off (contain, no tackle). */
export const DIRECTOR_CONTAIN_STAND_OFF = 0.045;
/** v12.42 the presser's cover man stays this far off the ball, behind the duel. */
export const BALL_ZONE_COVER_CLEAR = 0.135;
/** v12.42 a player caught inside the ball zone leaves it at this sprint demand. */
export const BALL_ZONE_EXIT_SPRINT = 0.9;
/** v12.42 a second presser (gegenpress / double team) leans this far onto the nearest outlet. */
export const SECOND_PRESSER_OUTLET_BLEND = 0.58;
/** v12.48 the player a due booking belongs to presses their man on the ball from this far (~42 m). */
export const CARD_FOUL_HUNT_RANGE = 0.4;
/** v12.42 in the transition window a side this counter-minded sends every eligible runner in behind. */
export const COUNTER_ALL_RUNS_URGENCY = 0.72;
/** v12.42 a gegenpressing side's pressers in its counter-press window. */
export const GEGENPRESS_HUNT_SPEED_BOOST = 1.12;
/** v12.42 inside its own box (own depth <= 0.18) a defence marks tight: no spacing. */
export const BALL_ZONE_BOX_EXEMPT_OWN_DEPTH = 0.18;

/** v12.49 a pass pattern plays when its EPV is within this of the best pass on (about a softmax coin flip). */
export const PATTERN_EPV_SLACK = 0.012;
/** v12.49 the tempo of a return bounce, worth this x the wall's return-pass bias in EPV. */
export const RETURN_PASS_TEMPO_EPV = 0.01;
/** v12.49 the side's hub (regista / free 10 / target man) is worth this much more as the man the ball goes back to. */
export const RETURN_PASS_HUB_ROLES: ReadonlySet<string> = new Set(['regista', 'free_roam_10', 'target_man']);
export const RETURN_PASS_HUB_EPV = 0.028;
/** v12.50 the hub shows for it in a tighter gap: the lane to him may be this much narrower. */
export const RETURN_PASS_HUB_LANE_MIN = 0.15;
/** v12.49 the third-man release (B -> running C) comes off about this often, for the value it adds. */
export const THIRD_MAN_RELEASE_P = 0.6;

/** v12.42 EPV marked off a third ball back to the same partner (A->B->A->B). */
export const PING_PONG_EPV_PENALTY = 0.03;
/** v12.42 the A->B->A memory lasts this long. */
export const PING_PONG_MEMORY_SEC = 6;

/** v12.42 true when `carrierIdx` passed to `mateIdx` and got it straight back from him (A->B->A). */
export function isPingPongReturn(
  state: PitchSimState,
  isHome: boolean,
  carrierIdx: number,
  mateIdx: number,
): boolean {
  const pairs = state.recentPassPairs;
  if (!pairs || pairs.length < 2) return false;
  const last = pairs[pairs.length - 1];
  const prev = pairs[pairs.length - 2];
  return (
    last.isHome === isHome &&
    prev.isHome === isHome &&
    last.from === mateIdx &&
    last.to === carrierIdx &&
    prev.from === carrierIdx &&
    prev.to === mateIdx &&
    state.simTime - prev.simTime <= PING_PONG_MEMORY_SEC
  );
}

/**
 * v12.42.1 timed run off the line: true while he is on his way (he set off for the release he reads
 * coming). He gives it up and checks back onside when the ball has not come shortly after that release.
 */
function stepTimedRun(
  state: PitchSimState,
  agent: PlayerAgentState,
  carrier: PlayerAgentState,
  isHome: boolean,
  mode: string,
  doctrine: TeamTacticalDoctrine,
  offsideLineNowX: number,
): boolean {
  const now = state.simTime;
  // he reads the carrier: a man closing him down means the ball comes sooner
  const releaseIn = Math.min(
    state.carrierDecisionDelay - state.carrierHoldTimer,
    isCarrierClosedDown(state, carrier, isHome) ? TIMED_RUN_PRESSED_RELEASE_SEC : 9,
  );
  if (agent.timedRunGoAt !== null && agent.timedRunGoAt !== undefined) {
    // the ball has not come by the release he read, or the carrier has decided to keep it: he checks back
    const expectedIn = (agent.timedRunReleaseAt ?? now) - now;
    if (expectedIn > -TIMED_RUN_GIVE_UP_SEC && releaseIn <= expectedIn + TIMED_RUN_HOLD_SLACK_SEC) return true;
    agent.timedRunGoAt = null;
    agent.timedRunRestUntil = now + TIMED_RUN_REST_SEC;
    return false;
  }
  if (state.activeDuel || state.activeSkillMove || now < (agent.timedRunRestUntil ?? 0)) return false;
  // only a runner riding the line times a run off it
  if (getAttackDepth(isHome, agent.x) < getAttackDepth(isHome, offsideLineNowX) - TIMED_RUN_RIDE_DEPTH) return false;
  // v12.85 ... and a man still beyond it (the line stepped up past him) is not riding it: he gets back
  // onside before he times the next one (he used to set off again from 5 - 8 m offside)
  if (getAttackDepth(isHome, agent.x) > getAttackDepth(isHome, offsideLineNowX) + TIMED_RUN_START_MAX_BEYOND) return false;
  if (releaseIn > TIMED_RUN_READ_AHEAD_SEC) return false;
  const role = agent.profile.assignedRole;
  const lead = resolveTimedRunLeadSec(
    `${state.homeTeamId}|${state.awayTeamId}|${isHome ? 'h' : 'a'}|${agent.slotIndex}|${carrier.slotIndex}|${state.stats.passesAttempted}|${Math.round(state.carrierDecisionDelay * 1000)}`,
    {
      iq: resolveAgentFootballIq(agent.profile),
      shoulderRunner:
        role === 'line_breaker_st' ||
        agent.profile.playstyles.includes('line_breaker') ||
        agent.profile.playstyles.includes('poacher'),
      targetMan: role === 'target_man',
      passLengthBias: doctrine.passLengthBias,
      counterSprintUrgency: doctrine.counterSprintUrgency,
      buildUpPatience: doctrine.buildUpPatience,
      rushedCounter: mode === 'transition_attack',
    },
  );
  // he goes by his own run-up: from deeper or from a standing start he sets off sooner
  const toLine = Math.max(0, getAttackDepth(isHome, offsideLineNowX) - getAttackDepth(isHome, agent.x));
  const reachSec = resolveRunUpSec(
    toLine,
    agent.vx * (isHome ? 1 : -1),
    agent.profile.baseMaxAccel * 1.1,
    agent.profile.baseMaxSpeed * 1.08,
  );
  if (releaseIn > lead + reachSec) return false;
  agent.timedRunGoAt = now;
  agent.timedRunReleaseAt = now + releaseIn;
  state.stats.timedRuns = (state.stats.timedRuns ?? 0) + 1;
  return true;
}

/** The disciplined back line steps up this far ahead of its current line (offside_trap_step). */
const OFFSIDE_TRAP_STEP = 0.012;
/** v12.42.1 the trap: the line reads their passer this long before he plays it and steps up together. */
const TRAP_ON_RELEASE_READ_SEC = 0.3;
/** v12.42.1 ... by this much more per unit of its line height (a high line 0.08: +0.012). */
const TRAP_ON_RELEASE_STEP_PER_LINE = 0.15;

/** v12.42.1 a striker pins the line once the ball is this deep (attacking half). */
const LINE_PIN_MIN_BALL_DEPTH = 0.42;
/** v12.51 back-four support spots: from this ball depth on, no deeper than the block anchor less this, */
const BACKLINE_SUPPORT_MIN_BALL_DEPTH = 0.3;
const BACKLINE_SUPPORT_BELOW_ANCHOR = 0.05;
/** ... and never required closer than this behind the ball. */
const BACKLINE_SUPPORT_MIN_BEHIND_BALL = 0.1;
/** v12.51 ball-winning anchor: presses a central carrier first and goes in once he has held it this long. */
const ANCHOR_ENGAGE_MAX_OFF_CENTRE = 0.3;
const ANCHOR_PRESS_SCORE_BONUS = 0.4;
const ANCHOR_TACKLE_HOLD_SEC = 0.3;
/** v12.51 late box crash depths: the centre-forward attacks the near post / spot, the rest the spot corridor. */
/** v12.51 a sent-off man walks (about a third of his pace) to just beyond the touchline. */
const SENT_OFF_WALK_PACE = 0.32;
const SENT_OFF_PARK_BEYOND_LINE = 0.03;
/** v12.51 the shallowest target of a specialist's early cross (~29 m from goal). */
const BOX_CROSS_SPECIALIST_MIN_TARGET_DEPTH = 0.72;
const BOX_CRASH_CF_DEPTH = 0.9;
const BOX_CRASH_DEPTH = 0.88;
/**
 * v12.51 attacking a cross in flight (attack depth, offset from the centre toward the crossing side):
 * near post, far post, penalty spot, then the edge of the box for the cut-back / second ball.
 */
const CROSS_ATTACK_SPOTS: readonly { depth: number; side: number }[] = [
  { depth: 0.95, side: 0.06 },
  { depth: 0.945, side: -0.09 },
  { depth: 0.9, side: -0.01 },
  { depth: 0.83, side: 0.05 },
];
/** ... by men no deeper than this (from about 42 m out), */
const CROSS_ATTACK_MIN_DEPTH = 0.6;
/** ... no further than this (~25 m) from the spot, */
const CROSS_ATTACK_MAX_REACH = 0.24;
/** ... and never onto the spot the ball is aimed at (the receiver is going there). */
const CROSS_ATTACK_DEST_CLEAR = 0.06;
const CROSS_ATTACK_SPRINT = 0.96;
const CROSS_ATTACK_SUBS: ReadonlySet<string> = new Set(['ST', 'LW', 'RW', 'CAM', 'CM', 'LM', 'RM']);

/** Spots for the men attacking our open-play cross while it is in the air (null: no such cross). */
function resolveCrossAttackSpots(
  state: PitchSimState,
  agents: readonly PlayerAgentState[],
  isHome: boolean,
): Map<number, SimVec2> | null {
  const b = state.ball;
  if (
    state.director ||
    state.restart ||
    b.ownerIdx !== null ||
    b.flightType !== 'cross' ||
    b.setPieceDelivery ||
    b.lastTouchTeamIsHome !== isHome ||
    b.flightProgress >= 1
  ) {
    return null;
  }
  const side = b.originY < 0.5 ? -1 : 1;
  const taken = new Set<number>();
  if (b.passTargetTeamIsHome === isHome && b.passTargetIdx !== null) taken.add(b.passTargetIdx);
  taken.add(b.lastTouchIdx);
  const spots = new Map<number, SimVec2>();
  for (const s of CROSS_ATTACK_SPOTS) {
    const sx = atkX(isHome, s.depth);
    const sy = 0.5 + side * s.side;
    if (Math.hypot(sx - b.destX, sy - b.destY) < CROSS_ATTACK_DEST_CLEAR) continue;
    const edge = s.depth < 0.88;
    let best = -1;
    let bestD = CROSS_ATTACK_MAX_REACH;
    for (let k = 1; k < agents.length; k += 1) {
      if (taken.has(k)) continue;
      const a = agents[k];
      if (!CROSS_ATTACK_SUBS.has(a.profile.subPosition)) continue;
      // the edge is a midfielder's job; the posts and the spot belong to whoever is up there
      if (edge && a.profile.subPosition !== 'CM' && a.profile.subPosition !== 'CAM') continue;
      if (getAttackDepth(isHome, a.x) < CROSS_ATTACK_MIN_DEPTH) continue;
      const d = Math.hypot(sx - a.x, sy - a.y);
      if (d < bestD) {
        bestD = d;
        best = k;
      }
    }
    if (best >= 0) {
      taken.add(best);
      spots.set(best, { x: sx, y: sy });
    }
  }
  return spots.size > 0 ? spots : null;
}
/** v12.42.1 he is not dragged further than this (~30 m) from his spot to pin it. */
const LINE_PIN_MAX_PULL = 0.34;
/** v12.51 a pinning centre-forward rides the line fully (pin weight + this, capped at 1). */
const LINE_PIN_ST_EXTRA = 0.35;
/** v12.42.1 further than this (~4 m) short of the line he gets up there briskly. */
const LINE_PIN_HURRY_GAP = 0.04;
const LINE_PIN_HURRY_SPRINT = 0.85;

/**
 * v12.42.1 how hard a forward plays on the last defender's shoulder (0 = never, 1 = lives there): the
 * striker by role (line-breaker, poacher > striker > target man / playmaking focal point), more in a
 * direct or counter side, less in a patient one.
 */
export function resolveLinePinWeight(agent: PlayerAgentState, doctrine: TeamTacticalDoctrine): number {
  const p = agent.profile;
  let w = 0;
  if (p.assignedRole === 'line_breaker_st') w = 1;
  else if (p.subPosition === 'ST') {
    w = p.playstyles.includes('poacher') || p.playstyles.includes('line_breaker') ? 0.9 : 0.7;
    if (p.assignedRole === 'target_man') w = 0.3;
    if (p.isFocalPoint && p.focalMode === 'playmaking') w = Math.min(w, 0.3);
  } else if (p.runBehindBias > 0.72) w = 0.5;
  else if (p.subPosition === 'LW' || p.subPosition === 'RW') {
    w = p.assignedRole === 'inside_forward' ? 0.6 : p.assignedRole === 'touchline_winger' ? 0.4 : 0.5;
  }
  if (w <= 0) return 0;
  return clamp(
    w + doctrine.passLengthBias * 0.12 + (doctrine.counterSprintUrgency - 0.5) * 0.2 - (doctrine.buildUpPatience - 0.5) * 0.2,
    0,
    1,
  );
}

/** v12.42.1 a carrier with a man this close (~6 m) and closing is about to release it. */
const TIMED_RUN_PRESSED_RADIUS = 0.058;
/** v12.42.1 ... in about this long. */
const TIMED_RUN_PRESSED_RELEASE_SEC = 0.22;

function isCarrierClosedDown(state: PitchSimState, carrier: PlayerAgentState, isHome: boolean): boolean {
  const opps = isHome ? state.awayAgents : state.homeAgents;
  for (let k = 1; k < opps.length; k += 1) {
    const o = opps[k];
    const dx = carrier.x - o.x;
    const dy = carrier.y - o.y;
    const d = Math.hypot(dx, dy);
    if (d < TIMED_RUN_PRESSED_RADIUS && (o.vx * dx + o.vy * dy) / Math.max(1e-4, d) > 0.02) return true;
  }
  return false;
}

/** v12.42.1 an attacker's misjudgement of the line holds this long before he reads it afresh. */
const LINE_READ_WINDOW_SEC = 2.5;

/**
 * v12.42.1 how far (pitch units, + = toward their goal) an attacker misjudges the line right now: a
 * sharp one by a few centimetres, a low-IQ one by up to ~1.6 m. Deterministic per player and window.
 */
export function resolveLineReadErrorX(state: PitchSimState, isHome: boolean, slot: number, iq: number): number {
  const amp = LINE_READ_ERROR_BASE + Math.max(0, 85 - iq) * LINE_READ_ERROR_PER_IQ;
  const win = Math.floor(state.simTime / LINE_READ_WINDOW_SEC);
  const u = hashUnit(`r|${state.homeTeamId}|${state.awayTeamId}|${isHome ? 'h' : 'a'}|${slot}|${win}`);
  return (u * 2 - 1) * amp;
}
/** v12.42.1 line misjudgement: base and per IQ point under 85 (IQ 55: +-0.015 ~ 1.6 m). */
const LINE_READ_ERROR_BASE = 0.003;
const LINE_READ_ERROR_PER_IQ = 0.0004;

/** v12.42.1 a runner reads the carrier's release this far ahead (no earlier run is timed off it). */
const TIMED_RUN_READ_AHEAD_SEC = 1.2;
/** v12.42.1 the carrier now means to keep it this much longer than the runner read: the run is off. */
const TIMED_RUN_HOLD_SLACK_SEC = 0.3;
/** v12.85 a timed run is only started from at most this far beyond the live line (~0.4 m). */
export const TIMED_RUN_START_MAX_BEYOND = 0.004;

/** v12.42 attackers read a moving defensive line this far ahead. */
const OFFSIDE_LINE_LOOKAHEAD_SEC = 0.35;

/** v12.42 how far onside of the line he waits before the pass (line-breakers / high IQ ride it). */
function offsideHoldMarginOf(agent: PlayerAgentState): number {
  return agent.profile.assignedRole === 'line_breaker_st' || resolveAgentFootballIq(agent.profile) >= 80
    ? OFFSIDE_HOLD_MARGIN_ELITE
    : OFFSIDE_HOLD_MARGIN;
}
