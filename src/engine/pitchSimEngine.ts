import { isInsidePenaltyBoxForPenalty, meterDist, PENALTY_BOX_DEPTH, PENALTY_BOX_HALF_WIDTH, PITCH_LENGTH_M, PITCH_WIDTH_M } from './pitchBallRoll';
import { resolveAttrPac } from './attributeEngine';
import type {
  AttackRouteId,
  HighlightOutcomeType,
  HighlightPatternId,
  MatchEvent,
  ShotAngleType,
} from '../types/league';
import type {
  PitchNetBallState,
  ActivePhysicalDuelState,
  PitchAddedTimeState,
  BallFlightType,
  DirectorCueState,
  DirectorScrambleMode,
  PitchFoulStyle,
  PitchPendingLiveFoul,
  PitchSimInitConfig,
  PitchSimLiveMetrics,
  PitchSimState,
  PitchShotStyleId,
  PitchSimTeamInput,
  PitchSkillMoveId,
  PitchLiveMoment,
  PitchDisciplineState,
  PitchPendingBooking,
  PitchSpriteAction,
  PlayerAgentState,
  SimVec2,
  TeamTacticalDoctrine,
} from './pitchSimTypes';
import { advanceLocomotionAnimPhase, computeAgentAnimTimerRate } from './pitchSimTypes';
import { createRefereeState, placeRefereeForKickoff, stepReferee } from './pitchReferee';
import {
  buildPitchBookingEvent,
  createPitchDisciplineState,
  judgeFoulBooking,
  PITCH_TACTIC_FOUL_MULT,
  resolveFoulAggression,
} from './pitchDiscipline';
import {
  buildLiveGoalEvent,
  liveGoalTag,
  liveGoalWord,
  estimateLiveShotXg,
  filterLiveResolveScheduledEvents,
  resolveLiveEventMinute,
  observeLiveTouches,
  beginLiveMoment,
  resolveLiveGoalCredit,
  resolveLiveMoment,
  noteOneOnOneOpen,
  stepLiveMoment,
} from './pitchLiveResolve';
import { stepMoveLedger } from './pitchMoveLedger';
import { noteAttackRoute, stepBallWon } from './pitchBallWon';
import { resolveKeeperRoundChance, resolveKeeperRoundExit, resolveOneOnOneAct, resolveOneOnOneRunTarget } from './pitchOneOnOne';
import { resolveAbsoluteFreedomLevel, resolveFreedomImproviseGain, resolveIndividualLicense } from './pitchIndividualLicense';
import {
  COMBO_CARRY_MAX_SEC,
  COMBO_EXTRA_SEC,
  COMBO_HOLD_MAX_SEC,
  COMBO_SETUP_MAX_SEC,
  COMBO_START_DEPTH,
  COMBO_SUPPORT_EVERY_SEC,
  pickComboPass,
  pickComboSupport,
  resolveComboPassCount,
} from './pitchComboAttack';
import { stepDefenderFooting } from './pitchDefenderFooting';
import {
  applyGrammarGearToDoctrine,
  readTeamGear,
  resolveTacticIdentityProfile,
  updateTacticalGrammarGears,
} from './pitchTacticalGrammar';
import {
  applyEncouragementOrderToDoctrine,
  applyGameStateUrgencyToDoctrine,
  buildBaseFormationCoords,
  buildTeamAgentProfiles,
  buildTeamTacticalDoctrine,
  computeAgentLiveStamina,
  resolveAverageStyleStaminaMult,
  computeDynamicFormationTarget,
  computeGameStateUrgency,
  resolveAgentFootballIq,
  isCounterPressHunter,
  resolveCounterPressWindowSec,
  resolveTransitionWindowSec,
} from './pitchTacticalParams';
import {
  isKickoffHoldActive,
  isLiveOpenPlay,
  applyAgentSteering,
  applyBlockLunge,
  applyContactLunge,
  applyKeeperDive,
  BALL_GRAVITY,
  GOAL_CROSSBAR_Z,
  GOAL_POST_Y_MAX,
  GOAL_POST_Y_MIN,
  resolveFoulContactReachM,
  resolveSlideGlideM,
  applyFoulContactMotions,
  LOCO_ABS_MAX_SPEED_MS,
  LOCO_SCREEN_DEPTH_RATIO,
  resolveLateralReachBonusM,
  stepLateralBallReactions,
  stepFoulDownBody,
  cosmeticRoll,
  FOUL_PROTEST_AT_SEC,
  FOUL_PROTEST_SEC,
  isChallengeFromBehind,
  FOUL_STYLE_LABELS,
  resolveFoulStyle,
  atkX,
  catchBallInKeeperHands,
  clamp,
  CONTACT_LUNGE_WINDOW_SEC,
  createEmptyOffBallIntentRecord,
  createEmptyPassPatternRecord,
  createEmptyShotStyleRecord,
  createEmptySkillRecord,
  getAttackDepth,
  hashSeedString,
  launchBallFlight,
  launchBallisticShot,
  lerp,
  nextSimRng,
  placeAgentForSetPiece,
  AGENT_OUTSIDE_LINES_MAX_Y,
  AGENT_OUTSIDE_LINES_MIN_Y,
  quadBezier,
  resetBallToSpot,
  resolveShotFlightDuration,
  selectAndTrySkillMove,
  selectShotStyle,
  resolveTackleContact,
  DRIBBLE_CONTACT_REACH,
  PASS_SELF_CONTACT_GRACE_SEC,
  recordBallTouch,
  FIRST_TOUCH_INCOMING_KEEP,
  FIRST_TOUCH_RECEIVER_KEEP,
  GK_DIVE_CONTACT_RADIUS,
  SHOT_BLOCK_CONTACT_RADIUS,
  LOOSE_BALL_COLLECT_MAX_Z,
  TRAP_LOW_BALL_Z,
  CHEST_TRAP_POSE_SEC,
  canTrapLooseBall,
  resolveLooseTrapPose,
  resolveGroundDuelStrength,
  setAgentPose,
  SKILL_MOVE_CATALOG,
  stepActiveSkillMove,
  countDoubleTeamDefenders,
  DRIBBLE_CHAIN_MAX,
  DRIBBLE_CHAIN_WINDOW_SEC,
  resolveChainContinueChance,
  resolveChainDribbleAppetite,
  resolveTakeOnDuelProb,
  stepBallPhysics,
  showBroadcastBanner,
  triggerPitchCallout,
  CLEAR_DANGER_MAX_ARC_Z,
  CLEAR_DANGER_MIN_ARC_Z,
  CLEAR_DANGER_OWN_DEPTH,
  resolveLoftedKickSpeed,
  CLEAR_DANGER_PRESS_DIST,
  isFinesseCurlerSpot,
  isZeroAngleShotSpot,
  MAX_WHISTLE_PAUSE_SEC,
  tryStartContestedBallDuel,
  resolvePassFlightTiming,
  commitAgentPosition,
  KICKOFF_STARTUP_RAMP_SEC,
  GK_HANDS_REACH_M,
  LOOSE_CONTROL_REACH_M,
  sweptBodyGapM,
  bodyGapM,
  KICK_REACH_M,
  CARRIER_STRIKE_REACH_M,
  DUEL_LOSER_KNOCK_MS,
  DUEL_WINNER_BURST_MS,
  DRIBBLE_DECISION_SETUP_SEC,
  FOOT_REACH_M,
  STRETCH_REACH_M,
  GROUND_PASS_MAX_SEC,
  predictLooseBallMeetPoint,
  SLIDE_REACH_M,
  GK_DIVE_REACH_M,
  directorOutReleaseKey,
  isCarrierPressEscaping,
  resolveDuelWinExitPose,
  tryCarrierPressEscape,
  isDirectorCueFramed,
  isEarnBuildPhase,
  faceAgentToward,
  resolveRunUpFacing,
  GK_BODY_SAVE_POSES,
  KEEPER_STRIP_TIMER_RATE,
  GK_DIVE_BEATEN_MS,
  GK_DIVE_CONTACT_SEC,
  GK_DIVE_POSE_GAP,
  predictShotZ,
  resolveKeeperBodySavePose,
  resolveKeeperDiveSide,
  resolveKeeperSaveContactSec,
  stepKeeperShotSavePose,
  DUEL_RING_REARM_ALPHA,
  isDribbleTouchPoseFree,
  GRASS_DRAG,
} from './pitchSkillBallPhysics';
import {
  guardTouchVelocityInsideLines,
  LINE_GUARD_FOLD_POSE_MS,
  resolveLineDecisionLeadSec,
  resolveLineGuardMargins,
  resolveSecondsToLineBand,
} from './pitchLineAwareness';
import {
  dressCarrierDecision,
  dressDuelSwerve,
  dressLineFold,
  dressShotBlock,
  dressTackleBody,
  stepMotionDress,
} from './pitchMotionDress';
import { stepMotionEmotes } from './pitchMotionEmotes';
import { stepGaitDresses } from './pitchGaitDress';
import { stepMotionDressV2 } from './pitchMotionDressV2';
import {
  classifyBallOutOfPlay,
  GOAL_MOUTH_MAX_Y,
  GOAL_MOUTH_MIN_Y,
  isBallOutOfPlay,
  isBallLeavingPlay,
  isRestartDeliveryEnteringPlay,
  settleBallOutOfPlay,
  beginOpenPlayFreeKick,
  beginOffsideIndirectFreeKick,
  isInsideOwnPenaltyArea,
  MAX_RESTART_TOTAL_SEC,
  resolveDuelFoulChance,
  DUEL_FOUL_NEAR_BOX_DEPTH,
  stepOpenPlayRestart,
  tryBeginOpenPlayRestart,
  CORNER_RUN_UP_SEC,
  CORNER_SIGNAL_SEC,
  FREE_KICK_GK_GESTURE_SEC,
  resolveCornerArcSpot,
  resolveCornerKickerStart,
  resolveCornerKickPoint,
  GOAL_KICK_CLIP_FLIGHT_SEC,
  THROW_IN_ARC_MIN_Z,
  THROW_IN_ARC_MAX_Z,
  isSetPieceFormationHolding,
  SET_PIECE_FORMATION_CLOCK_SHARE,
} from './pitchRestartEngine';
import type { OpenPlayRestartHooks } from './pitchRestartEngine';
import {
  VAR_CHECK_TITLE,
  VAR_REVIEW_COOLDOWN_SEC,
  VAR_REVIEW_MAX_SEC,
  VAR_REVIEW_MIN_SEC,
  VAR_VERDICT_AT_SEC,
  VAR_VERDICT_TITLE_IFK,
  buildOffsideSnapshot,
  computeOffsideLineX,
  resolveDirectorVarOffsideExcess,
  hashUnit,
  isInOffsidePosition,
  resolveOffsideExcess,
  resolveOnsideHoldX,
  DIRECTOR_ONSIDE_HOLD_MARGIN,
  DIRECTOR_VAR_OFFSIDE_MAX_EXCESS,
  DIRECTOR_VAR_OFFSIDE_MIN_EXCESS,
  shouldReviewOffsideWithVar,
  stepOffsideWatch,
} from './pitchOffsideEngine';
import type { PitchOffsideCall } from './pitchOffsideEngine';
import { createEmptyRelationalRoleRecord } from './pitchRelationalSpatialAi';
import { GK_LOOSE_CLEAR_OPP_DIST, GK_RUSH_SPEED_BOOST, stepKeeperDistributionDecision } from './pitchGoalkeeperEngine';
import {
  DIRECTOR_DELIVERY_WEIGHT_SLACK_SEC,
  resolveRunnerReachSec,
  DIRECTOR_REBOUND_KEEPER_DOWN_SEC,
  DIRECTOR_SAFE_DELIVERY_MAX_HOLD_SEC,
  DIRECTOR_SAFE_DELIVERY_MAX_LATE_SEC,
  DIRECTOR_SAFE_DELIVERY_MIN_MARGIN,
  pickDirectorReboundSpot,
  pickDirectorSafeDelivery,
  LIVE_RUN_MARKER_RADIUS_M,
  pickLiveFinalBall,
  resolveLiveMarkerLagSec,
} from './pitchDirectorReach';
import { planCornerTacticalRoutine } from './pitchSetPieceTactics';
import { observePressEscape, updateOpponentShapeMemory } from './pitchPressEscapeEngine';
import { observeBuildup } from './pitchBuildupIntelligence';
import { observePressingSystems } from './pitchPressingSystems';
import {
  executeFirstTimeTouch,
  noteTrappedReception,
  ONE_TOUCH_PASS_SPEED,
  preScanFirstTimeAction,
  stepDirectorSignatureTeamplay,
  stepFinishSignature,
  stepTeamplayTimers,
} from './pitchTeamplayCombo';
import { capturePassLedgerPre, updatePassLedger } from './pitchPassLedger';
import { updateCoreAxisLedger } from './pitchCoreAxis';
import { refreshPitchLiveMorale } from './pitchLiveMorale';
import { resolveLiveConversionPair } from './pitchLiveConversion';
import {
  computeCarrierDecisionDelay,
  evaluatePassLaneSafety as evaluateRestartLaneSafety,
  evaluatePassPathInterception,
  evaluateSpotClearance,
  executeCarrierUtilityDecision,
  launchOpenPlayShotOnGoal,
  MIN_BOX_FINISH_SHOT_DEPTH,
  MIN_DIRECT_FK_SHOT_DEPTH,
  MIN_LONG_RANGE_SHOT_DEPTH,
  MIN_OPEN_PLAY_SHOT_DEPTH,
  DECISIVE_LAYOFF_HAZARD_PER_SEC,
  DECISIVE_STRIKE_HAZARD_PER_SEC,
  resolveBetterPlacedMate01,
  resolveDecisiveStrikeAppeal,
  resolveDecisiveStrikeReadiness,
  resolveStrikeTemperament,
  SHAPE_DRIFT_BACK_PACE,
  triggerOpenPlayBoxAction,
  isLooseBallComingToRestInside,
  updateTeamAgentsTactical,
} from './pitchTacticalAiEngine';

export {
  computeGoalSightAngleDeg,
  getAttackDepth,
  hashSeedString,
  isFinesseCurlerSpot,
  isZeroAngleShotSpot,
  MAX_WHISTLE_PAUSE_SEC,
  MIN_GOAL_SIGHT_ANGLE_DEG,
  nextSimRng,
  refineHighlightOutcomeCaption,
  VOLLEY_STRIKE_MIN_Z,
} from './pitchSkillBallPhysics';

export {
  BOX_ZONE_MIN_DEPTH,
  evaluatePassLaneSafety,
  FINAL_THIRD_MIN_DEPTH,
  MAX_BOX_BACKPASS_DIST,
  MAX_FINAL_THIRD_BACKPASS_DIST,
  MIN_BOX_FINISH_SHOT_DEPTH,
  MIN_DIRECT_FK_SHOT_DEPTH,
  MIN_LONG_RANGE_SHOT_DEPTH,
  MIN_OPEN_PLAY_SHOT_DEPTH,
} from './pitchTacticalAiEngine';

export const FIXED_DT = 1 / 60;
/** v12.40: share of the ball's pace left after a Director recovery tackle during a set-piece build. */
export const DIRECTOR_RECOVER_TACKLE_BALL_KEEP = 0.25;
/** v12.40: a Director actor's ball beyond this |y - 0.5| that is still drifting out is hooked back in. */
export const EARN_TOUCHLINE_KEEP_ABS_Y = 0.44;
/** v12.35 goal reveal: celebration run + team-mates arriving (was 1.55s). */
export const GOAL_REVEAL_SEC = 2.35;
/** v12.35 booking: the tackle cut before the whistle, and how long the referee holds the card up. */
export const CARD_FOUL_CUT_SEC = 0.85;
export const CARD_SHOW_SEC = 1.0;
export const CARD_FLASH_SEC = 1.6;
/** v12.48 the booked player has to be this close to the man on the ball for the cut to start (~10 m). */
export const CARD_FOUL_START_RANGE = 0.1;
/** v12.48 the booking is looked for from this many match minutes before its minute ... */
export const CARD_FOUL_LOOK_AHEAD_MINUTES = 1.5;
/** ... until this many after it; no chance by then -> the booking is reported by the ribbon alone. */
export const CARD_FOUL_MAX_WAIT_MINUTES = 6.0;
/** v12.48 ... and never past this close to the end of the half (the ribbon still shows before the whistle). */
export const CARD_FOUL_HALF_END_MARGIN_MINUTES = 1.0;
/** v12.51 a sent-off man's touch lock (seconds): longer than any half, so he never plays the ball again. */
export const SENT_OFF_TOUCH_LOCK_SEC = 1e6;
/** v12.48 the whistle goes on real contact only: bodies this close (~1.5 m centre to centre). */
export const FOUL_CONTACT_GAP = 0.015;
/** v12.48 a booking cut that never reaches the man is called off (no whistle for nothing). */
export const CARD_FOUL_CUT_MAX_SEC = 1.5;
/** v12.48 Director set-piece foul: the challenge has to reach the man / the ball (~2 m). */
export const EARN_FOUL_CONTACT_RADIUS = 0.022;
/** v12.48 after the advantage beat the challenge is forced in; the plain whistle only after this too. */
export const EARN_FOUL_FORCE_SEC = 1.6;
/** v12.54 a penalty's referee waits up to this much longer for the man to get into the box. */
export const EARN_PK_BOX_WAIT_MAX_SEC = 6.0;
/** v12.54 outside the box the penalty defender runs with him: goal-side, a half-step inside, led on his pace. */
export const EARN_PK_SHADOW_GOAL_SIDE = 0.026;
export const EARN_PK_SHADOW_INSIDE = 0.014;
export const EARN_PK_SHADOW_LEAD_SEC = 0.2;
export const MAX_FRAME_DELTA = 0.05;
/** A-Option: 1.20 sim seconds per match minute -> 1x ~2m05s (90m), 2x ~1m02s, 4x ~31s */
export const SIM_SECONDS_PER_MATCH_MINUTE = 1.2;
/**
 * v12.55 a live-resolved match runs its clock a little slower: its chances are really played out (every
 * one can come to nothing), so a half needs more open play to hold a real match's worth of them.
 * v12.58 1.3 -> 1.5: a little more open play per minute (a half ~1m50s -> ~2m at 1x), so the build-up,
 * the run back and the set pieces breathe.
 */
export const LIVE_SIM_SECONDS_PER_MATCH_MINUTE = 1.5;

/** v12.55 sim seconds a match minute takes in this match. */
export function resolveSimSecondsPerMinute(state: Pick<PitchSimState, 'liveResolve'>): number {
  return state.liveResolve ? LIVE_SIM_SECONDS_PER_MATCH_MINUTE : SIM_SECONDS_PER_MATCH_MINUTE;
}

/** v12.42 tackle bonus of a gegenpressing side (tactic or trait) inside its counter-press window. */
export const GEGENPRESS_STEAL_BONUS = 0.12;
/** v12.42 the side `isHome` plays gegenpressing (tactic or trait) and is in its counter-press window. */
export function isGegenpressHunting(state: PitchSimState, isHome: boolean): boolean {
  const doc = isHome ? state.homeDoctrine : state.awayDoctrine;
  const timer = isHome ? state.homeGegenpressTimer : state.awayGegenpressTimer;
  return timer > 0 && isCounterPressHunter(doc);
}
/** v12.42 sides at least this counter-minded break on the turnover instead of shielding. */
export const COUNTER_BREAK_MIN_URGENCY = 0.72;
/** v12.42 ...and the breaking carrier decides within this long. */
export const COUNTER_BREAK_RELEASE_SEC = 0.12;
/** v12.42 a shielding carrier with this many other players inside the ball zone lays it off. */
export const SHIELD_CROWD_RELEASE_COUNT = 3;
/** v12.42 ...but only after he has shielded at least this long. */
export const SHIELD_CROWD_MIN_SEC = 0.2;
/** v12.42 the ball zone counted for a crowd (and the swarm metric): 0.11 pitch units. */
export const BALL_ZONE_CROWD_RADIUS = 0.11;

/** v12.42 players of both sides (the carrier excluded) inside the ball zone around him. */
export function countBallZoneCrowd(state: PitchSimState, carrier: PlayerAgentState): number {
  let n = 0;
  const all = [state.homeAgents, state.awayAgents];
  for (let t = 0; t < 2; t += 1) {
    const list = all[t];
    for (let i = 0; i < list.length; i += 1) {
      const a = list[i];
      if (a === carrier) continue;
      if (Math.hypot(a.x - state.ball.x, a.y - state.ball.y) < BALL_ZONE_CROWD_RADIUS) n += 1;
    }
  }
  return n;
}
export const DIRECTOR_LEAD_MINUTES = 1.75;
/** v12.32: set pieces are now earned on the pitch first (1.1-1.7s lead-in), so their cue starts a bit earlier. */
export const DIRECTOR_SET_PIECE_EXTRA_LEAD_MINUTES = 0.12;
export const EARN_SET_PIECE_MIN_SEC = 1.2;
export const EARN_SET_PIECE_MAX_SEC = 2.1;
/** v12.33 extra time in the earn window so the foul / deflection really happens (no timeout whistle). */
export const EARN_SET_PIECE_SLACK_SEC = 0.35;
/** v12.33 the referee plays advantage this much longer while the attack is still building. */
export const EARN_SET_PIECE_ADVANTAGE_SEC = 1.8;
/** v12.32: a Director actor must be this close to the ball to touch / win / kick it (no remote snaps). */
export const DIRECTOR_BALL_CONTACT_RADIUS = 0.042;
/** v12.52 Director contact in metres (real body reach, no snaps from 3-4 m): a foot on the ball / pick-up. */
export const DIRECTOR_TOUCH_REACH_M = 1.4;
/** v12.52 a tackle that wins the ball off an opponent's foot (a lunge / slide). */
export const DIRECTOR_TACKLE_REACH_M = SLIDE_REACH_M;
/** v12.52 the other side's man on the ball shields it once the chaser is this close (m). */
export const DIRECTOR_RECOVER_SHIELD_GAP_M = 2.6;
/** v12.52 ... and carries it up his own way at this pace until then (sprint demand 0..1). */
export const DIRECTOR_RECOVER_OPP_CARRY_DEMAND = 0.45;
/** v12.52 a strike (pass / cross / shot / clearance) needs the ball at the planted foot. */
export const DIRECTOR_KICK_REACH_M = 1.3;
/** v12.52 the runner's stretch onto the delivery in its last instants: from this far (m) ... */
export const DIRECTOR_STRETCH_LUNGE_MAX_GAP_M = 2.6;
/** ... at this extra pace (normalized/s, ~5 m/s: about 1.2 m over the lunge window). */
export const DIRECTOR_STRETCH_LUNGE_SPEED = 0.05;
/**
 * v12.48 a loose ball resting beyond a line this long during approach / route was a dead ball.
 * v12.52 the hand-back is immediate (Law 9: out the moment the whole ball is over); kept as the
 * upper bound tests step through.
 */
export const DIRECTOR_DEAD_BALL_RELEASE_SEC = 0.4;
/** v12.48 approach + route can never run longer than this; the cue is handed back and re-staged. */
export const DIRECTOR_LIVE_STAGE_HARD_CAP_SEC = 18;
/** v12.48 a cue is handed back at most this many times before it is left to finish as it is. */
export const DIRECTOR_MAX_RELEASES_PER_CUE = 2;
/** v12.42 set-piece breathing room: whistle + ribbon + spot ring are held this long before the staging (0.85-1.05s). */
export const SET_PIECE_WHISTLE_SEC = { corner_kick: 0.85, direct_free_kick: 0.95, penalty_kick: 1.05 } as const;
export const SET_PIECE_WHISTLE_MIN_SEC = 0.85;
export const SET_PIECE_WHISTLE_MAX_SEC = 1.05;
/** v12.42 set_piece_setup: the wall lines up, the box train sets, the taker steps back (2.05-2.35s). */
export const SET_PIECE_SETUP_SEC = { corner_kick: 2.05, direct_free_kick: 2.25, penalty_kick: 2.35 } as const;
export const SET_PIECE_SETUP_MIN_SEC = 2.05;
export const SET_PIECE_SETUP_MAX_SEC = 2.35;
/** v12.37 render-only dark dissolve pulse just before earn_set_piece -> set_piece_setup. */
export const SET_PIECE_DISSOLVE_SEC = 0.22;
/** v12.37 every execute_route sub-step is abandoned for the next one after this long. */
export const MAX_ROUTE_STAGE_SEC = 4.2;
/** v12.52 a scorer carrying at goal faster than this (m/s) is making progress (the watchdog waits). */
export const ROUTE_DRIVE_PROGRESS_MS = 5;
/** v12.42 Director free kick: the taker stands over the ball, steps 3-4 paces back, then a 0.38s run-up. */
export const DIRECTOR_FK_PLACE_DEPTH = 0.012;
export const DIRECTOR_FK_BACKSTEP_DEPTH = 0.03;
export const DIRECTOR_FK_BACKSTEP_SEC = 0.95;
export const DIRECTOR_FK_RUN_UP_SEC = 0.38;
/** v12.78 the last stretch (normalized y, ~2 m) a Director keeper covers in the air rather than on his feet. */
export const DIRECTOR_GK_DIVE_TRAVEL = 0.03;
/** v12.42 the Director wall is placed this far short of its line and shuffles into it during the setup. */
export const DIRECTOR_WALL_FORM_OFFSET = 0.012;
/** v12.42 the corner train splits into its three zones over the last part of the setup. */
export const DIRECTOR_CORNER_TRAIN_SPLIT_SEC = 0.6;
/** v12.37 approach: after this long past its duration the nearest attacker is designated and the cue goes on. */
export const MAX_APPROACH_OVERTIME_SEC = 1.6;
/**
 * v12.54 the quicker pass pace sends a loose ball further: a recoverer already this close (m, body gap)
 * to a loose ball he is running down gets this much longer before the approach failsafe rules on it.
 */
export const DIRECTOR_RECOVER_LOOSE_GRACE_GAP_M = 8;
export const DIRECTOR_RECOVER_LOOSE_GRACE_SEC = 1.4;
/** v12.50 a penalty earned as a handball: the ball must be at the defender (m-equivalent ~2 m), ~1 in 5. */
export const EARN_HANDBALL_REACH = 0.02;
export const EARN_PENALTY_HANDBALL_SHARE = 0.22;
/** v12.50 a fouled man in a Director set-piece earn stays down this long at most (the staging follows). */
export const EARN_FOUL_MAX_DOWN_SEC = 1.2;
/** v12.50: longest a solo carrier may drive a deep ball on toward midfield before the duel starts. */
export const SOLO_APPROACH_CARRY_MAX_SEC = 4.4;
/** v12.37 anti-stall watchdogs (live play). */
export const ANTI_STALL_LOOSE_BALL_SEC = 1.8;
export const ANTI_STALL_ALL_STILL_SEC = 2.2;
export const ANTI_STALL_ALL_STILL_SPEED = 0.005;
export const ANTI_STALL_WAKE_SEC = 2.6;
/** v12.37 Director recover: a defender on the ball this deep in his own box is not robbed, he clears. */
export const DIRECTOR_DEEP_RECOVER_OWN_DEPTH = 0.2;
/** v12.38 Director normal routes: a rolled (through / ground) delivery is at most ~30m long. */
export const DIRECTOR_MAX_THROUGH_BALL_DIST = 0.3;
/** v12.38 the Director receiver runs at most this much above his own top speed (was 1.26-1.32). */
export const DIRECTOR_RECEIVER_MAX_SPEED_BOOST = 1.14;
/** v12.52 a receiver this much ahead of the feed eases into its line instead of running through it. */
export const DIRECTOR_RECEIVER_EARLY_MARGIN_SEC = 0.2;
/**
 * v12.38 the Director's marking defender runs with the attacker: on the shoulder nearest the passing
 * lane, a touch goal-side, eyes on man and ball (no more standing still / ball-watching).
 */
export const DIRECTOR_MARKER_SHOULDER_OFFSET = 0.03;
export const DIRECTOR_MARKER_GOAL_SIDE_OFFSET = 0.014;
export const DIRECTOR_MARKER_SPRINT_DEMAND = 0.92;
/**
 * v12.38 authentic corner earn: the attacker has to be at the byline end of the pitch (attack depth
 * >= 0.84) and really cross / shoot; a defender or the keeper set right in front of him (<= 0.06)
 * blocks it and it comes off him over his own end line. No more clearance hoofed out from midfield.
 */
export const CORNER_EARN_MIN_ACTOR_DEPTH = 0.84;
/** v12.38 the man on the ball wins the corner himself only from this deep (else a feed to the byline). */
export const CORNER_EARN_CARRIER_MIN_DEPTH = 0.62;
/** v12.38 extra build time a corner earn gets (ball won back / run to the byline) before the fallback whistle. */
export const CORNER_EARN_BUILD_EXTRA_SEC = 1.6;
/** v12.39: extra build time while the actor still drives at the byline with the ball (>= this deep). */
export const CORNER_EARN_DRIVE_GRACE_SEC = 1.4;
export const CORNER_EARN_DRIVE_GRACE_MIN_DEPTH = 0.66;
/** v12.39: the crosser's set touch at the byline keeps this share of his own pace on the ball. */
export const CORNER_EARN_SET_TOUCH_KEEP = 0.5;
/** v12.39: he starts shortening his touches this far before CORNER_EARN_MIN_ACTOR_DEPTH. */
export const CORNER_EARN_SHORTEN_DEPTH = 0.08;
export const CORNER_DEFLECT_BLOCK_RADIUS = 0.06;
/** Wide of this (|y - 0.5|) the actor crosses, inside it he shoots. */
export const CORNER_EARN_CROSS_MIN_WIDTH = 0.2;
/** The blocker sets himself this far in front of the ball, on the line of the strike. */
export const CORNER_BLOCKER_SET_DIST = 0.036;
/** The struck ball meets the blocking body (foot / shin / chest) within this distance. */
export const CORNER_DEFLECT_CONTACT_RADIUS = 0.034;
/** A ball this high goes over him (no block). */
export const CORNER_DEFLECT_MAX_Z = 0.3;
/** v12.37 the match clock may jump at most this far to meet the minute of a highlight at its reveal. */
export const REVEAL_CLOCK_SYNC_MAX_MINUTES = 2.5;
/** v12.32: neutral first-half possession prior (seconds per side). */
export const FIRST_HALF_POSSESSION_SEED_SEC = 12;

const ALL_PATTERNS: HighlightPatternId[] = [
  'wing_cross_header',
  'cutback_finish',
  'through_ball_1v1',
  'cut_inside_curler',
  'corner_kick',
  'direct_free_kick',
  'high_press_counter',
  'u_buildup_switch',
  'rebound_finish',
  'penalty_kick',
];

export function getMinShotDepthForCue(
  pattern: HighlightPatternId,
  route: AttackRouteId,
): number {
  if (pattern === 'penalty_kick') return 0.86;
  if (pattern === 'direct_free_kick') return MIN_DIRECT_FK_SHOT_DEPTH;
  if (route === 'long_range_cannon') return MIN_LONG_RANGE_SHOT_DEPTH;
  if (
    pattern === 'corner_kick' ||
    pattern === 'wing_cross_header' ||
    pattern === 'cutback_finish' ||
    pattern === 'rebound_finish'
  ) {
    return MIN_BOX_FINISH_SHOT_DEPTH;
  }
  return MIN_OPEN_PLAY_SHOT_DEPTH;
}

export function isWithinShootingZone(
  isHome: boolean,
  x: number,
  minDepth: number = MIN_OPEN_PLAY_SHOT_DEPTH,
  /** v12.37: with `y` the zero-angle veto applies (byline beside the goal / under 11 degrees of goal) */
  y?: number,
): boolean {
  if (getAttackDepth(isHome, x) < minDepth) return false;
  return y === undefined || !isZeroAngleShotSpot(x, y, isHome);
}

/**
 * v12.31: the ball is no longer glued to the scorer, so a strike needs BOTH the scorer and the ball
 * (where the shot is struck from) inside the zone.
 */
export function isShotStrikeReady(
  isHome: boolean,
  scorerX: number,
  ballX: number,
  minDepth: number = MIN_OPEN_PLAY_SHOT_DEPTH,
  scorerY?: number,
  ballY?: number,
): boolean {
  return (
    isWithinShootingZone(isHome, scorerX, minDepth, scorerY) &&
    isWithinShootingZone(isHome, ballX, minDepth, ballY)
  );
}

/**
 * Finds the best matching slot index (1..10 outfield by default) on a team for a MatchEvent actor.
 * Excludes slot 0 (GK) by default so a defending GK ID on save events can NEVER match the attacking GK.
 */
function findAgentSlotByIdentity(
  agents: PlayerAgentState[],
  playerId?: string,
  playerName?: string,
  fallbackPool: number[] = [8, 9, 10],
  rngVal = 0.5,
  excludeGk = true,
): number {
  // v12.51 a man sent off (walking off) is never cast in a scene
  const candidates = agents.filter((a) => !a.sentOff && (!excludeGk || a.slotIndex !== 0));
  if (playerId) {
    const exact = candidates.find((a) => a.profile.playerId === playerId);
    if (exact) return exact.slotIndex;
  }
  if (playerName) {
    const byName = candidates.find((a) => a.profile.name === playerName);
    if (byName) return byName.slotIndex;
  }
  const pick = fallbackPool[Math.floor(rngVal * fallbackPool.length) % fallbackPool.length] ?? 9;
  return agents[pick]?.sentOff ? nextAvailableSlot(agents, pick) : pick;
}

/** v12.51 the nearest outfield slot after `slot` (wrapping) whose man is still on the pitch. */
function nextAvailableSlot(agents: PlayerAgentState[], slot: number, avoid = -1): number {
  for (let k = 1; k <= 10; k += 1) {
    const i = ((slot - 1 + k) % 10) + 1;
    if (i !== avoid && agents[i] && !agents[i].sentOff) return i;
  }
  return slot;
}

/**
 * Resolves AttackRouteId if an event only carried HighlightPatternId.
 */
function resolveRouteForEvent(ev: MatchEvent): AttackRouteId {
  if (ev.attackRoute) return ev.attackRoute;
  switch (ev.highlightPattern) {
    case 'wing_cross_header':
      return 'early_cross';
    case 'cutback_finish':
      return 'cutback';
    case 'through_ball_1v1':
      return 'through_ball';
    case 'cut_inside_curler':
      return 'cut_inside_curler';
    case 'corner_kick':
      return 'corner_header';
    case 'direct_free_kick':
      return 'direct_fk';
    case 'high_press_counter':
      return 'gegenpress_steal';
    case 'u_buildup_switch':
      return 'u_buildup_switch';
    case 'rebound_finish':
      return 'rebound_poach';
    case 'penalty_kick':
      return 'penalty_kick';
    default:
      return 'through_ball';
  }
}

/** v12.62 a cue the pitch itself started (a live goal's reveal 'live:' or a live attack 'liveatk:'). */
export function isLivePlayedCueKey(key: string): boolean {
  return key.startsWith('live:') || key.startsWith('liveatk:');
}

/** v12.62 the shape a side takes while a live attack of its own is on (men forward, the tempo up). */
function commitDoctrineToLiveAttack(doctrine: TeamTacticalDoctrine): TeamTacticalDoctrine {
  const patience = resolveLiveAttackPatience(doctrine.buildUpPatience);
  return {
    ...doctrine,
    attackUrgency: Math.max(doctrine.attackUrgency, resolveLiveAttackCommitUrgency(doctrine.buildUpPatience)),
    buildUpPatience: Math.min(doctrine.buildUpPatience, patience),
    counterSprintUrgency: Math.max(doctrine.counterSprintUrgency, LIVE_ATTACK_COMMIT_URGENCY),
    tempo: Math.max(doctrine.tempo, 0.85),
    thirdManFreq: Math.max(doctrine.thirdManFreq, 0.7),
  };
}

/** v12.79 the patience a side keeps inside its own live attack: a patient side (possession) works the
 * opening with part of its circulation, a direct side goes (the old flat 0.3 for everyone). */
export const LIVE_ATTACK_PATIENCE_FLOOR = 0.3;
export const LIVE_ATTACK_PATIENCE_KEEP = 0.45;
export function resolveLiveAttackPatience(buildUpPatience: number): number {
  return LIVE_ATTACK_PATIENCE_FLOOR + Math.max(0, buildUpPatience - LIVE_ATTACK_PATIENCE_FLOOR) * LIVE_ATTACK_PATIENCE_KEEP;
}
/** ... and the urgency it attacks with: the patient side holds a little back (0.9 for the rest). */
export function resolveLiveAttackCommitUrgency(buildUpPatience: number): number {
  return LIVE_ATTACK_COMMIT_URGENCY - Math.max(0, buildUpPatience - 0.6) * 0.8;
}

/**
 * Re-applies real-time Game State Urgency (remaining time x effective aggregate score diff)
 * cleanly on top of unmodified base doctrines without cumulative drift.
 */
function refreshLiveUrgencyDoctrines(state: PitchSimState) {
  const curMin = state.matchMinuteFloat;
  const homeEffDiff =
    state.aggHomeBeforeMatch +
    state.homeGoalsLive -
    (state.aggAwayBeforeMatch + state.awayGoalsLive);
  const awayEffDiff = -homeEffDiff;

  const homeBallDepth = state.ball.x;
  const awayBallDepth = 1 - state.ball.x;

  state.homeDoctrine = applyGrammarGearToDoctrine(
    applyGameStateUrgencyToDoctrine(
      applyEncouragementOrderToDoctrine(state.baseHomeDoctrine, curMin),
      computeGameStateUrgency({
        minute: curMin,
        scoreDiff: homeEffDiff,
        isKnockoutDecider: state.isKnockoutDecider,
        ballDepth: homeBallDepth,
        allOutMentality: state.baseHomeDoctrine.tempoMode === 'all_out',
      }),
    ),
    readTeamGear(state, true),
  );
  state.awayDoctrine = applyGrammarGearToDoctrine(
    applyGameStateUrgencyToDoctrine(
      applyEncouragementOrderToDoctrine(state.baseAwayDoctrine, curMin),
      computeGameStateUrgency({
        minute: curMin,
        scoreDiff: awayEffDiff,
        isKnockoutDecider: state.isKnockoutDecider,
        ballDepth: awayBallDepth,
        allOutMentality: state.baseAwayDoctrine.tempoMode === 'all_out',
      }),
    ),
    readTeamGear(state, false),
  );
  // v12.62 a live attack keeps its men forward through a gear change or a touchline resync (it used to
  // fall back into shape mid-move); endLiveAttackCue clears the cue first, so the shape returns then
  const liveCue = state.director;
  if (liveCue?.live) {
    if (liveCue.event.teamId === state.homeTeamId) state.homeDoctrine = commitDoctrineToLiveAttack(state.homeDoctrine);
    else state.awayDoctrine = commitDoctrineToLiveAttack(state.awayDoctrine);
  }
}

/**
 * Creates a fresh deterministic PitchSimState for a match half / ET half.
 */
function applyTacticalCounterToDoctrinePair(
  homeDoc: TeamTacticalDoctrine,
  awayDoc: TeamTacticalDoctrine,
  homeCounteredSeverity = 0,
  awayCounteredSeverity = 0,
): { home: TeamTacticalDoctrine; away: TeamTacticalDoctrine } {
  const hSev = clamp(homeCounteredSeverity, 0, 1);
  const aSev = clamp(awayCounteredSeverity, 0, 1);
  if (hSev <= 0.001 && aSev <= 0.001) {
    return { home: homeDoc, away: awayDoc };
  }

  const applyOne = (
    countered: TeamTacticalDoctrine,
    countering: TeamTacticalDoctrine,
    sev: number,
  ): { countered: TeamTacticalDoctrine; countering: TeamTacticalDoctrine } => {
    if (sev <= 0.001) return { countered, countering };
    const nextCountered: TeamTacticalDoctrine = {
      ...countered,
      tacticalFit: clamp(Math.round(countered.tacticalFit - sev * 16), 40, 99),
      composure: clamp(countered.composure - sev * 0.22, 0.12, 1),
      thirdManFreq: clamp(countered.thirdManFreq - sev * 0.16, 0.05, 1),
      lineDiscipline: clamp(countered.lineDiscipline - sev * 0.14, 0.15, 1),
      zoneMidEdge: clamp(countered.zoneMidEdge - sev * 0.35, -1, 1),
      zoneFlankEdge: clamp(countered.zoneFlankEdge - sev * 0.3, -1, 1),
      zoneTransitionEdge: clamp(countered.zoneTransitionEdge - sev * 0.32, -1, 1),
      zonePressEdge: clamp(countered.zonePressEdge - sev * 0.35, -1, 1),
    };
    const nextCountering: TeamTacticalDoctrine = {
      ...countering,
      pressTriggerRadius: clamp(countering.pressTriggerRadius + sev * 0.055, 0.14, 0.38),
      pressersCount:
        sev >= 0.6 ? Math.min(3, countering.pressersCount + 1) : countering.pressersCount,
      lineDiscipline: clamp(countering.lineDiscipline + sev * 0.2, 0.15, 1),
      counterSprintUrgency: clamp(countering.counterSprintUrgency + sev * 0.18, 0.1, 1),
      defensiveCompactness: clamp(countering.defensiveCompactness - sev * 0.07, 0.7, 1.12),
      zoneMidEdge: clamp(countering.zoneMidEdge + sev * 0.35, -1, 1),
      zoneFlankEdge: clamp(countering.zoneFlankEdge + sev * 0.3, -1, 1),
      zoneTransitionEdge: clamp(countering.zoneTransitionEdge + sev * 0.32, -1, 1),
      zonePressEdge: clamp(countering.zonePressEdge + sev * 0.35, -1, 1),
    };
    return { countered: nextCountered, countering: nextCountering };
  };

  let nextHome = homeDoc;
  let nextAway = awayDoc;
  if (hSev > 0.001) {
    const res = applyOne(nextHome, nextAway, hSev);
    nextHome = res.countered;
    nextAway = res.countering;
  }
  if (aSev > 0.001) {
    const res = applyOne(nextAway, nextHome, aSev);
    nextAway = res.countered;
    nextHome = res.countering;
  }
  return { home: nextHome, away: nextAway };
}

export function createPitchSimState(config: PitchSimInitConfig): PitchSimState {
  const rngState = hashSeedString(
    `${config.seed}|h${config.half}|s${config.startMinute}`,
  );
  const homeBase = buildBaseFormationCoords(config.home.formation, true);
  const awayBase = buildBaseFormationCoords(config.away.formation, false);

  const homeProfiles = buildTeamAgentProfiles(config.home, config.startMinute, config.away);
  const awayProfiles = buildTeamAgentProfiles(config.away, config.startMinute, config.home);

  const aggHomeBefore = config.aggHomeBeforeMatch ?? 0;
  const aggAwayBefore = config.aggAwayBeforeMatch ?? 0;
  const isKoDecider = Boolean(config.isKnockoutDecider);
  const homeEffDiff =
    aggHomeBefore + config.homeGoalsSoFar - (aggAwayBefore + config.awayGoalsSoFar);

  const rawHomeDoctrine = buildTeamTacticalDoctrine({
    my: config.home,
    opp: config.away,
    minute: config.startMinute,
    scoreDiff: homeEffDiff,
    isBigMatch: Boolean(config.isBigMatch),
    isKnockoutDecider: isKoDecider,
    applyUrgency: false,
  });
  const rawAwayDoctrine = buildTeamTacticalDoctrine({
    my: config.away,
    opp: config.home,
    minute: config.startMinute,
    scoreDiff: -homeEffDiff,
    isBigMatch: Boolean(config.isBigMatch),
    isKnockoutDecider: isKoDecider,
    applyUrgency: false,
  });
  const { home: baseHomeDoctrine, away: baseAwayDoctrine } =
    applyTacticalCounterToDoctrinePair(
      rawHomeDoctrine,
      rawAwayDoctrine,
      config.home.tacticalCounterSeverity ?? 0,
      config.away.tacticalCounterSeverity ?? 0,
    );

  const homeDoctrine = applyGameStateUrgencyToDoctrine(
    baseHomeDoctrine,
    computeGameStateUrgency({
      minute: config.startMinute,
      scoreDiff: homeEffDiff,
      isKnockoutDecider: isKoDecider,
      allOutMentality: baseHomeDoctrine.tempoMode === 'all_out',
    }),
  );
  const awayDoctrine = applyGameStateUrgencyToDoctrine(
    baseAwayDoctrine,
    computeGameStateUrgency({
      minute: config.startMinute,
      scoreDiff: -homeEffDiff,
      isKnockoutDecider: isKoDecider,
      allOutMentality: baseAwayDoctrine.tempoMode === 'all_out',
    }),
  );

  const makeAgent = (
    base: SimVec2,
    isHome: boolean,
    idx: number,
    profile: PlayerAgentState['profile'],
    doctrine: TeamTacticalDoctrine,
  ): PlayerAgentState => ({
    slotIndex: idx,
    isHome,
    x: base.x,
    y: base.y,
    prevX: base.x,
    prevY: base.y,
    vx: 0,
    vy: 0,
    heading: isHome ? 0 : Math.PI,
    facingAngle: isHome ? 0 : Math.PI,
    facingRight: isHome,
    targetX: base.x,
    targetY: base.y,
    staminaPct: computeAgentLiveStamina(profile, doctrine, config.startMinute),
    roleAction: idx === 0 ? 'keeper' : 'support',
    spriteAction: 'idle',
    spriteAnimTimer: 0,
    spriteActionLockTimer: 0,
    actionHoldTimer: 0,
    facingFlipCooldown: 0,
    fxCue: 'none',
    offBallIntent: 'hold_shape',
    supportSpotX: base.x,
    supportSpotY: base.y,
    supportSpotScore: -999,
    lastActionId: '',
    skillCooldown: 0,
    sprintFactor: 0,
    touchCooldown: 0,
    carrierPhase: 'carry_space',
    carrierShieldTimer: 0,
    carrierShieldTargetDur: 0.60,
    callForBallTimer: 0,
    postPassMoveTimer: 0,
    wrongFootedTimer: 0,
    wrongFootedSign: 1,
    dribbleTouchPhase: 0,
    animPhase: 0,
    profile,
  });

  const homeAgents = homeBase.map((b, i) =>
    makeAgent(b, true, i, homeProfiles[i], homeDoctrine),
  );
  const awayAgents = awayBase.map((b, i) =>
    makeAgent(b, false, i, awayProfiles[i], awayDoctrine),
  );

  // Kickoff ownership: home kicks off 1st half, away kicks off 2nd half
  const startHomePoss = config.half === 1;
  const startCarrier = 6;
  const startAgents = startHomePoss ? homeAgents : awayAgents;
  const startX = startAgents[startCarrier]?.x ?? 0.5;
  const startY = startAgents[startCarrier]?.y ?? 0.5;

  const homeSotTarget =
    config.homeShotsOnTargetTarget ??
    Math.max(
      config.homeGoalsSoFar,
      Math.round(config.homeShotsTarget * 0.42),
    );
  const awaySotTarget =
    config.awayShotsOnTargetTarget ??
    Math.max(
      config.awayGoalsSoFar,
      Math.round(config.awayShotsTarget * 0.42),
    );
  const initMetrics = config.initialLiveMetrics;
  const initialLiveMetrics: PitchSimLiveMetrics = {
    homePossession: Math.round(
      clamp(initMetrics?.homePossession ?? 50, 1, 99),
    ),
    homeShots: Math.max(
      config.homeGoalsSoFar,
      Math.round(initMetrics?.homeShots ?? config.homeGoalsSoFar),
    ),
    awayShots: Math.max(
      config.awayGoalsSoFar,
      Math.round(initMetrics?.awayShots ?? config.awayGoalsSoFar),
    ),
    homeShotsOnTarget: Math.max(
      config.homeGoalsSoFar,
      Math.round(initMetrics?.homeShotsOnTarget ?? config.homeGoalsSoFar),
    ),
    awayShotsOnTarget: Math.max(
      config.awayGoalsSoFar,
      Math.round(initMetrics?.awayShotsOnTarget ?? config.awayGoalsSoFar),
    ),
    homeSaves: Math.max(0, Math.round(initMetrics?.homeSaves ?? 0)),
    awaySaves: Math.max(0, Math.round(initMetrics?.awaySaves ?? 0)),
    homeXg: Math.max(0, Math.round((initMetrics?.homeXg ?? 0) * 100) / 100),
    awayXg: Math.max(0, Math.round((initMetrics?.awayXg ?? 0) * 100) / 100),
  };

  const state: PitchSimState = {
    rngState,
    simTime: 0,
    matchMinuteFloat: config.startMinute,
    startMinute: config.startMinute,
    endMinute: config.endMinute,
    half: config.half,
    completed: false,
    homeTeamId: config.homeTeamId,
    awayTeamId: config.awayTeamId,
    targetHomePossession: clamp(config.targetHomePossession, 1, 99),
    homeShotsTarget: config.homeShotsTarget,
    awayShotsTarget: config.awayShotsTarget,
    homeShotsOnTargetTarget: homeSotTarget,
    awayShotsOnTargetTarget: awaySotTarget,
    homeXgTarget: config.homeXgTarget,
    awayXgTarget: config.awayXgTarget,
    homeGoalsLive: config.homeGoalsSoFar,
    awayGoalsLive: config.awayGoalsSoFar,
    homeTrailed: config.trailedSoFar?.home ?? config.homeGoalsSoFar < config.awayGoalsSoFar,
    awayTrailed: config.trailedSoFar?.away ?? config.awayGoalsSoFar < config.homeGoalsSoFar,
    isBigMatch: Boolean(config.isBigMatch),
    isKnockoutDecider: isKoDecider,
    aggHomeBeforeMatch: aggHomeBefore,
    aggAwayBeforeMatch: aggAwayBefore,
    baseHomeDoctrine,
    baseAwayDoctrine,
    homeDoctrine,
    awayDoctrine,
    homeAgents,
    awayAgents,
    ball: {
      x: startX,
      y: startY,
      z: 0,
      prevX: startX,
      prevY: startY,
      prevZ: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      spinZ: 0,
      spinY: 0,
      wobbleAmp: 0,
      wobblePhase: 0,
      flightType: 'carry',
      shotStyle: null,
      passPattern: null,
      fxCue: 'none',
      ownerTeamIsHome: startHomePoss,
      ownerIdx: startCarrier,
      lastTouchTeamIsHome: startHomePoss,
      lastTouchIdx: startCarrier,
      passTargetTeamIsHome: null,
      passTargetIdx: null,
      originX: startX,
      originY: startY,
      originZ: 0,
      destX: startX,
      destY: startY,
      ctrlX: startX,
      ctrlY: startY,
      flightProgress: 1,
      flightDuration: 0.4,
      maxArcZ: 0,
      pickupRollTimer: 0,
      pickupRollDuration: 0,
      pickupStartX: startX,
      pickupStartY: startY,
      ballSpinPhase: 0,
      dribbleControlAngle: startHomePoss ? 0 : Math.PI,
      touchTimer: 0,
      receptionWindow: 0,
      interceptTriedMask: 0,
      flightPath: [],
      flightElapsed: 0,
      ownedTime: 0,
      trail: [],
    },
    possessionIsHome: startHomePoss,
    carrierHoldTimer: 0,
    carrierDecisionDelay: 0.52,
    recycleCount: 0,
    stallPassCount: 0,
    possessionStallTime: 0,
    pressTriggerTimer: 0,
    boxStallTimer: 0,
    looseBallStallTimer: 0,
    ...(() => {
      // v12.86 also a first half joined midway (it starts from the minutes before the join)
      const seedHalf2 =
        (config.half >= 2 || config.startMinute > 0) && typeof initMetrics?.homePossession === 'number';
      if (!seedHalf2) {
        // v12.32: neutral 12s/12s prior so one early spell can't read 85:15 in the first 10 seconds
        return { homePossTicks: FIRST_HALF_POSSESSION_SEED_SEC, awayPossTicks: FIRST_HALF_POSSESSION_SEED_SEC };
      }
      const priorWeight = Math.max(
        24,
        config.startMinute * SIM_SECONDS_PER_MATCH_MINUTE,
      );
      const priorHomeRatio = clamp(initialLiveMetrics.homePossession / 100, 0.01, 0.99);
      return {
        homePossTicks: priorWeight * priorHomeRatio,
        awayPossTicks: priorWeight * (1 - priorHomeRatio),
      };
    })(),
    liveMetrics: initialLiveMetrics,
    transitionTimer: 0,
    transitionTeamIsHome: null,
    setPieceFollowUpTimer: 0,
    setPieceFollowUpTeamIsHome: null,
    tacticalLabel: '후방 빌드업',
    tacticalLabelTeamIsHome: startHomePoss,
    thirdMan: null,
    director: null,
    scheduledEvents: config.liveResolve ? filterLiveResolveScheduledEvents(config.events) : [...config.events],
    liveResolve: config.liveResolve === true,
    // v12.56 bookings already on the record before this half (a second yellow is a red)
    discipline: createPitchDisciplineState(config.events, config.startMinute),
    pendingBookings: [],
    dribbleChain: null,
    takeOnResult: null,
    oneOnOne: null,
    lastLiveFinish: null,
    takeOnBeatMoment: null,
    addedTime: createAddedTimeState(),
    liveEvents: [],
    liveTouches: [],
    liveMoment: null,
    liveMomentEndedAt: -999,
    liveTouchSeqSeen: 0,
    liveAttacksHome: 0,
    liveFlowSec: 0,
    liveEligibleSecHome: 0,
    liveEligibleSecAway: 0,
    liveAttacksAway: 0,
    liveXgPaceHome: Math.max(
      resolveLiveXgPaceFloor(config.startMinute, config.endMinute),
      config.liveXgPace?.home ?? config.homeXgTarget - (config.initialLiveMetrics?.homeXg ?? 0),
    ),
    liveXgPaceAway: Math.max(
      resolveLiveXgPaceFloor(config.startMinute, config.endMinute),
      config.liveXgPace?.away ?? config.awayXgTarget - (config.initialLiveMetrics?.awayXg ?? 0),
    ),
    liveXgBaseHome: config.initialLiveMetrics?.homeXg ?? 0,
    liveXgBaseAway: config.initialLiveMetrics?.awayXg ?? 0,
    handledEventKeys: new Set(config.preHandledKeys ?? []),
    revealedEventKeys: new Set(config.preHandledKeys ?? []),
    passArc: null,
    shotStrikeSeq: 0,
    lastShotAirborne: false,
    runIndicators: [],
    goalRipple: null,
    impactRing: null,
    pitchFlashAlpha: 0,
    localPaceMult: 1.0,
    lastStaminaSyncMinute: Math.floor(config.startMinute),
    homeMoraleBaseline: config.home.moraleBaseline,
    awayMoraleBaseline: config.away.moraleBaseline,
    homeEncouragements: config.home.touchlineDirectives?.encouragements ?? [],
    awayEncouragements: config.away.touchlineDirectives?.encouragements ?? [],
    homeStyleLeg: { sum: 0, minutes: 0, startMult: baseHomeDoctrine.styleStaminaMult ?? 1 },
    awayStyleLeg: { sum: 0, minutes: 0, startMult: baseAwayDoctrine.styleStaminaMult ?? 1 },
    lastPasserIsHome: null,
    lastPasserIdx: null,
    homeFormationCache: {
      formationId: config.home.formation,
      coords: homeBase,
    },
    awayFormationCache: {
      formationId: config.away.formation,
      coords: awayBase,
    },
    activeSkillMove: null,
    activeDuel: null,
    oneTwoWall: {
      active: false,
      isHome: true,
      passerIdx: 0,
      wallIdx: 0,
      returnTargetX: 0.5,
      returnTargetY: 0.5,
      expiresAt: 0,
    },
    homeSkillTeamCooldown: 0,
    awaySkillTeamCooldown: 0,
    homeGegenpressTimer: 0,
    awayGegenpressTimer: 0,
    laPausaActive: false,
    activeCallout: null,
    restart: null,
    restartReleasedAt: null,
    skillBallSteppedAt: null,
    throwInCooldown: 0,
    cornerCooldown: 0,
    freeKickCooldown: 0,
    broadcastBanner: null,
    cardFlash: null,
    foulSpotHighlight: null,
    referee: createRefereeState(),
    setPieceFlick: null,
    keeperDistribution: null,
    whistlePauseTimer: 0,
    openPlayShot: null,
    kickoffPending: null,
    kickoffCalmTimer: 0,
    sceneCut: null,
    longKickDuel: null,
    whistlePauseStreak: 0,
    liveLooseStallTimer: 0,
    globalStallTimer: 0,
    antiStallWake: null,
    lastOpenPlayShotResult: null,
    cardFoul: null,
    lastTeamBacklineXHome: 0.25,
    lastTeamBacklineXAway: 0.75,
    stats: {
      passesAttempted: 0,
      passesCompleted: 0,
      recycles: 0,
      switches: 0,
      thirdManRuns: 0,
      interceptions: 0,
      dribbles: 0,
      longRangeBackpassesBlocked: 0,
      lateUrgentForwardPasses: 0,
      maxConsecutiveStallPasses: 0,
      pressingTriggersFired: 0,
      positiveXtPasses: 0,
      boxFreezeGuardsFired: 0,
      openPlayBoxShots: 0,
      secondChanceScrambles: 0,
      returnPasses: 0,
      returnPassesHome: 0,
      returnPassesAway: 0,
      returnPassesToSlotHome: Array.from({ length: 11 }, () => 0),
      crossesAttempted: 0,
      touchesBySlotHome: Array.from({ length: 11 }, () => 0),
      touchesBySlotAway: Array.from({ length: 11 }, () => 0),
      passesBySlotHome: Array.from({ length: 11 }, () => 0),
      passesBySlotAway: Array.from({ length: 11 }, () => 0),
      switchesBySlotHome: Array.from({ length: 11 }, () => 0),
      switchesBySlotAway: Array.from({ length: 11 }, () => 0),
      crossesBySlotHome: Array.from({ length: 11 }, () => 0),
      crossesBySlotAway: Array.from({ length: 11 }, () => 0),
      holdTimeSumBySlotHome: Array.from({ length: 11 }, () => 0),
      holdTimeCountBySlotHome: Array.from({ length: 11 }, () => 0),
      skillMoveAttemptsById: createEmptySkillRecord(),
      skillMoveSuccessById: createEmptySkillRecord(),
      shotStyleCountsById: createEmptyShotStyleRecord(),
      passPatternCountsById: createEmptyPassPatternRecord(),
      offBallIntentTicksById: createEmptyOffBallIntentRecord(),
      relationalRoleTicksById: createEmptyRelationalRoleRecord(),
      rondoPassIntervals: [],
      laPausaDurations: [],
      oneTwoWallCompleted: 0,
      offsideTrapSteps: 0,
      maxDirectorShotArrivalError: 0,
      physicalDuels: 0,
      physicalDuelAtkWins: 0,
      physicalDuelDefWins: 0,
      ghostKicks: 0,
      contactInterceptions: 0,
      contestedReceptions: 0,
      looseFromCarry: 0,
      heavyFirstTouches: 0,
      cleanTraps: 0,
      throwIns: 0,
      goalKicks: 0,
      openPlayCorners: 0,
      shotBlocksOnContact: 0,
      gkContactSaves: 0,
      earnedSetPieces: 0,
      directorRecoverTackles: 0,
      passLaneStepIns: 0,
      sixYardSpreads: 0,
      maxDirectorContactGap: 0,
      contestedBallDuels: 0,
      contestedDuelReceiverWins: 0,
      duelSparkTicks: 0,
      openPlayFreeKicks: 0,
      cornerCrosses: 0,
      cornerShorts: 0,
      directFreeKickShots: 0,
      inFlightLineExits: 0,
      duelWinsHome: 0,
      duelWinsAway: 0,
      woodworkRebounds: 0,
      progressiveCarries: 0,
      progressiveCarriesBySlotHome: Array.from({ length: 11 }, () => 0),
      progressiveCarriesBySlotAway: Array.from({ length: 11 }, () => 0),
      takeOnsBySlotHome: Array.from({ length: 11 }, () => 0),
      takeOnsBySlotAway: Array.from({ length: 11 }, () => 0),
      openPlayShotsBySlotHome: Array.from({ length: 11 }, () => 0),
      openPlayShotsBySlotAway: Array.from({ length: 11 }, () => 0),
      throughBallsToLiveRuns: 0,
      throughBallsAttempted: 0,
      broadcastBanners: 0,
      cardCuts: 0,
      whistleBeats: 0,
      kickoffsStaged: 0,
      kickoffFirstPasses: 0,
      goalKicksShort: 0,
      goalKicksLong: 0,
      longKickAerialDuels: 0,
      longKickSecondBalls: 0,
      openPlayShotSaves: 0,
      openPlayShotBlocks: 0,
      openPlayShotWides: 0,
      openPlayShotWoodwork: 0,
      antiStallWakes: 0,
      directorFailsafes: 0,
      restartFailsafes: 0,
      clearDangerClearances: 0,
      zeroAngleShotVetoes: 0,
      carrierDecisionsBySide: [0, 0],
      passDecisionsBySide: [0, 0],
      midRangeShotsBySide: [0, 0],
      throughBallsBySide: [0, 0],
      earlyCrossesBySide: [0, 0],
      safeBackPassesBySide: [0, 0],
      maxWhistlePauseSec: 0,
      maxGlobalStallSec: 0,
    },
  };

  // v14.2.1 a man sent off earlier in the match does not come back for this period
  for (const agents of [homeAgents, awayAgents]) {
    for (const a of agents) {
      if (a.slotIndex === 0 || !disciplineOf(state).sentOffIds[a.profile.playerId]) continue;
      sendOffAgent(state, a);
      a.absent = true;
      a.x = a.prevX = 0.5;
      a.y = a.prevY = AGENT_OUTSIDE_LINES_MIN_Y;
    }
  }

  // v12.37: every period starts from a real kick-off (22 players staged, mandatory first pass).
  // A session resumed in the middle of a period carries on from open play instead.
  if (isPeriodKickoffMinute(config.startMinute)) stageKickoffFormation(state, startHomePoss);
  // v12.79 each player starts the half on the morale he took into it
  refreshPitchLiveMorale(state, Math.floor(config.startMinute));
  refreshLiveConversion(state);

  return state;
}

// ============================================================================
// v12.37 kick-off: 22 players staged in their own halves + mandatory first pass
// ============================================================================

/** Ready beat on the centre spot before the first pass. */
export const KICKOFF_READY_MIN_SEC = 0.4;
export const KICKOFF_READY_MAX_SEC = 0.55;
/** Centre-circle radius the defending side must stay out of until the ball is played. */
export const KICKOFF_CENTRE_CIRCLE_RADIUS = 0.115;
/** Own-half limit for everyone but the kick-off taker (home side; the away side is mirrored). */
export const KICKOFF_OWN_HALF_MAX_X = 0.48;
/** The kick-off stays pending at most this long (failsafe: play simply goes live). */
export const KICKOFF_MAX_PENDING_SEC = 2.4;
/** Kick-off shape: own-half squeeze of the formation depth (deepest line + depth scale). */
export const KICKOFF_SHAPE_BASE_DEPTH = 0.09;
export const KICKOFF_SHAPE_DEPTH_SCALE = 0.78;
/** Extra clearance the defending side keeps outside the centre circle. */
export const KICKOFF_RING_MARGIN = 0.012;
/** v13.0 two men of a side are never closer than this as the kick-off is staged; the deeper one waits this far behind (m). */
const KICKOFF_MIN_GAP_M = 3;
const KICKOFF_SPREAD_M = 5;
/** v12.48 first pass of a kick-off: a firm tap back to a team-mate, not a driven pass. */
export const KICKOFF_FIRST_PASS_SPEED = 0.14;
/** v12.48 after the first pass no highlight cue may take the ball over for this long ... */
export const KICKOFF_CALM_SEC = 2.0;
/** ... and nothing at all for the first part of it (a cue already late may cut the rest short). */
export const KICKOFF_HARD_CALM_SEC = 1.4;
/** v12.48 a due highlight is late from this many match minutes before its minute ... */
export const DIRECTOR_CUE_OVERDUE_MINUTES = 0.4;
/** ... and while one is held back (a restart / a booking / the kick-off) the clock runs at this share. */
export const DIRECTOR_HELD_CLOCK_SHARE = 0.3;
/** The held-back clock is never slowed past this many match minutes after the cue's minute. */
export const DIRECTOR_HELD_CLOCK_MAX_LATE_MINUTES = 0.5;
/**
 * v12.56 while a scheduled highlight is being played (before its reveal) the clock waits this far past
 * its minute: a set piece re-staged late (the first try was lost to a restart) still lands on the
 * minute the record gives it.
 */
export const DIRECTOR_PLAYING_CLOCK_HOLD_MINUTES = 0.45;
/** v12.48 everybody reacts to the kick-off on his own beat, then builds up to full pace. */
export const KICKOFF_STARTUP_REACT_MIN_SEC = 0.06;
export const KICKOFF_STARTUP_REACT_MAX_SEC = 0.42;
/** v12.48 broadcast cut between the goal celebration and the kick-off (no visible teleport). */
export const GOAL_KICKOFF_CUT_SEC = 0.9;

function pickKickoffTrio(agents: PlayerAgentState[], coords: SimVec2[], isHome: boolean) {
  // Taker: the most advanced central outfielder; receivers: the two nearest team-mates behind him
  let takerIdx = 9;
  let bestScore = -Infinity;
  for (let i = 1; i < agents.length; i += 1) {
    if (agents[i].sentOff) continue; // v12.51 walking off after a red card
    const c = coords[i] ?? agents[i];
    const score = getAttackDepth(isHome, c.x) * 2 - Math.abs(c.y - 0.5) * 1.6;
    if (score > bestScore) {
      bestScore = score;
      takerIdx = i;
    }
  }
  const ranked: Array<{ idx: number; score: number }> = [];
  for (let i = 1; i < agents.length; i += 1) {
    if (i === takerIdx || agents[i].sentOff) continue;
    const c = coords[i] ?? agents[i];
    const pas = agents[i].profile.attrs.pas;
    // The first ball goes back to the designated playmaker, else to the nearest good-passing midfielder
    const score =
      getAttackDepth(isHome, c.x) * 1.1 - Math.abs(c.y - 0.5) * 0.5 + (pas - 70) * 0.004 +
      agents[i].profile.ballMagnetBias * 0.5 - (getAttackDepth(isHome, c.x) < 0.2 ? 0.5 : 0);
    ranked.push({ idx: i, score });
  }
  ranked.sort((a, b) => b.score - a.score || a.idx - b.idx);
  return { takerIdx, firstIdx: ranked[0]?.idx ?? 6, secondIdx: ranked[1]?.idx ?? 5 };
}

/** First minute of a period (first half, second half, both extra-time periods): play starts with a kick-off. */
export function isPeriodKickoffMinute(startMinute: number): boolean {
  const m = Math.floor(startMinute);
  return m <= 1 || m === 46 || m === 91 || m === 106;
}

/**
 * v13.0 no two men of a side line up on one spot: the ring pushed the striker and the man behind him (4-2-3-1)
 * back to the very same place, one figure for two men. The deeper of the two waits a few metres behind.
 */
function spreadKickoffLine(state: PitchSimState, isHome: boolean, trio: { takerIdx: number; firstIdx: number; secondIdx: number } | null): void {
  const agents = isHome ? state.homeAgents : state.awayAgents;
  const coords = (isHome ? state.homeFormationCache : state.awayFormationCache).coords;
  const back = (isHome ? -1 : 1) / PITCH_LENGTH_M;
  const roleDepth = (i: number) => getAttackDepth(isHome, (coords[i] ?? agents[i]).x);
  const fixed = (i: number) => trio !== null && (i === trio.takerIdx || i === trio.firstIdx || i === trio.secondIdx);
  const order = agents
    .map((_, i) => i)
    .filter((i) => i !== 0 && !agents[i].sentOff)
    .sort((a, b) => Number(fixed(b)) - Number(fixed(a)) || roleDepth(b) - roleDepth(a) || b - a);
  const placed: PlayerAgentState[] = [];
  for (const i of order) {
    const a = agents[i];
    if (!fixed(i)) {
      for (let pass = 0; pass < 3; pass += 1) {
        const near = placed.find((p) => meterDist(p.x - a.x, p.y - a.y) < KICKOFF_MIN_GAP_M);
        if (!near) break;
        placeAgentForSetPiece(a, near.x + back * KICKOFF_SPREAD_M, a.y, a.facingAngle);
      }
    }
    placed.push(a);
  }
}

/**
 * Stage a real kick-off: the kicking side has its taker on the centre spot with two receivers just
 * behind / beside him and everybody else in formation shape inside their own half; the defending side
 * is in its own half AND outside the centre circle. Used at the start of both halves and after every
 * goal. Play stays `kickoffPending` until the taker has played a clean first pass.
 */
export function stageKickoffFormation(state: PitchSimState, kickoffIsHome: boolean): void {
  const stageSide = (isHome: boolean) => {
    const agents = isHome ? state.homeAgents : state.awayAgents;
    const coords = (isHome ? state.homeFormationCache : state.awayFormationCache).coords;
    const kicking = isHome === kickoffIsHome;
    const dir = isHome ? 1 : -1;
    const faceOpp = isHome ? 0 : Math.PI;
    const trio = kicking ? pickKickoffTrio(agents, coords, isHome) : null;
    const doctrine = isHome ? state.homeDoctrine : state.awayDoctrine;
    for (let i = 0; i < agents.length; i += 1) {
      const a = agents[i];
      // v12.51 a man sent off stays where he is (off the pitch / walking off), out of the kick-off shape
      if (a.sentOff) continue;
      const c = coords[i] ?? { x: a.x, y: a.y };
      let x = c.x;
      let y = c.y;
      if (i !== 0) {
        // Formation shape, squeezed into the own half (forwards wait on the halfway line). The side
        // kicking off lines up in its own build-up shape, so individual roles already show.
        const shape = kicking
          ? computeDynamicFormationTarget({
              slotIndex: i,
              base: c,
              isHome,
              mode: 'buildup',
              ball: { x: 0.5, y: 0.5 },
              doctrine,
              profile: a.profile,
              territorialShiftX: 0,
              simTime: 0,
            })
          : c;
        const depth = clamp(getAttackDepth(isHome, shape.x), 0.05, 0.5);
        x = atkX(isHome, Math.min(0.5 - (0.5 - KICKOFF_OWN_HALF_MAX_X) - 0.006, KICKOFF_SHAPE_BASE_DEPTH + depth * KICKOFF_SHAPE_DEPTH_SCALE));
        y = clamp(c.y, 0.06, 0.94);
      }
      if (trio && i === trio.takerIdx) {
        x = 0.5;
        y = 0.5;
      } else if (trio && i === trio.firstIdx) {
        x = 0.5 - dir * 0.14;
        y = 0.5 + (c.y >= 0.5 ? 0.04 : -0.04);
      } else if (trio && i === trio.secondIdx) {
        x = 0.5 - dir * 0.016;
        y = 0.5 + (coords[trio.firstIdx] && coords[trio.firstIdx].y >= 0.5 ? -0.092 : 0.092);
      } else if (!kicking && i !== 0) {
        // Defending side: outside the centre circle (pushed back along its own half)
        const dy = y - 0.5;
        const ring = KICKOFF_CENTRE_CIRCLE_RADIUS + KICKOFF_RING_MARGIN;
        if (Math.hypot(x - 0.5, dy) < ring) {
          const reachX = Math.sqrt(Math.max(0, ring * ring - dy * dy));
          x = 0.5 - dir * Math.max(reachX, 0.5 - KICKOFF_OWN_HALF_MAX_X);
        }
      }
      placeAgentForSetPiece(a, x, y, faceOpp);
      a.carrierPhase = 'carry_space';
      a.offBallIntent = 'hold_shape';
      a.lastActionId = '';
      a.sprintFactor = 0;
      a.fxCue = 'none';
    }
    return trio;
  };
  const homeTrio = stageSide(true);
  const awayTrio = stageSide(false);
  spreadKickoffLine(state, true, homeTrio);
  spreadKickoffLine(state, false, awayTrio);
  const trio = kickoffIsHome ? homeTrio : awayTrio;
  if (!trio) return;

  state.restart = null;
  state.activeDuel = null;
  state.activeSkillMove = null;
  state.thirdMan = null;
  state.oneTwoWall.active = false;
  state.laPausaActive = false;
  state.openPlayShot = null;
  state.longKickDuel = null;
  state.setPieceFlick = null;
  state.keeperDistribution = null;
  state.antiStallWake = null;
  state.liveLooseStallTimer = 0;
  state.globalStallTimer = 0;
  state.possessionIsHome = kickoffIsHome;
  resetBallToSpot(state, 0.5, 0.5, kickoffIsHome, trio.takerIdx);
  placeRefereeForKickoff(state);
  state.carrierHoldTimer = 0;
  state.carrierDecisionDelay = 0.52;
  state.kickoffPending = {
    teamIsHome: kickoffIsHome,
    takerIdx: trio.takerIdx,
    receiverIdx: trio.firstIdx,
    timer: 0,
    // Deterministic beat that never consumes the sim RNG (staging a kick-off must not shift the
    // random stream of the play that follows): a golden-ratio sequence over the kick-offs staged
    readyDuration: lerp(
      KICKOFF_READY_MIN_SEC,
      KICKOFF_READY_MAX_SEC,
      (state.stats.kickoffsStaged * 0.618034 + (state.half === 2 ? 0.37 : 0.12)) % 1,
    ),
  };
  state.stats.kickoffsStaged += 1;
}

/** True while this spot is inside the centre circle a kick-off is being taken from. */
export function isInsideKickoffCircle(x: number, y: number): boolean {
  return Math.hypot(x - 0.5, y - 0.5) < KICKOFF_CENTRE_CIRCLE_RADIUS;
}

/**
 * v12.37 kick-off beat. Everybody holds his staged spot for the ready beat, then the taker plays a
 * clean ground pass to a team-mate in his own half and live play resumes. Returns true while the
 * kick-off still owns the tick (the caller skips the carrier / tactical AI).
 */
function stepKickoffPending(state: PitchSimState, dt: number): boolean {
  const kp = state.kickoffPending;
  if (!kp) return false;
  const agents = kp.teamIsHome ? state.homeAgents : state.awayAgents;
  const taker = agents[kp.takerIdx];
  // The staging was taken over (Director cue, card cut, restart, somebody else on the ball): go live
  if (!taker || !isKickoffHoldActive(state)) {
    state.kickoffPending = null;
    return false;
  }
  kp.timer += dt;
  state.carrierHoldTimer = 0;
  state.possessionIsHome = kp.teamIsHome;
  for (const side of [state.homeAgents, state.awayAgents]) {
    for (const a of side) {
      a.vx = 0;
      a.vy = 0;
      a.targetX = a.x;
      a.targetY = a.y;
      a.sprintFactor = 0;
    }
  }
  if (kp.timer < kp.readyDuration && kp.timer < KICKOFF_MAX_PENDING_SEC) return true;

  // First pass: the nearest staged receiver in the own half (never forward into the opponents)
  let receiver = agents[kp.receiverIdx];
  if (!receiver || receiver.slotIndex === kp.takerIdx) {
    let best = 9;
    for (let i = 1; i < agents.length; i += 1) {
      if (i === kp.takerIdx) continue;
      const d = Math.hypot(agents[i].x - taker.x, agents[i].y - taker.y);
      if (d < best) {
        best = d;
        receiver = agents[i];
      }
    }
  }
  state.kickoffPending = null;
  if (!receiver) return false;
  const face = Math.atan2(receiver.y - taker.y, receiver.x - taker.x);
  taker.heading = face;
  taker.facingAngle = face;
  state.stats.passesAttempted += 1;
  state.stats.kickoffFirstPasses += 1;
  if (kp.teamIsHome) state.stats.passesBySlotHome[kp.takerIdx] += 1;
  else state.stats.passesBySlotAway[kp.takerIdx] += 1;
  state.lastPasserIsHome = kp.teamIsHome;
  state.lastPasserIdx = kp.takerIdx;
  taker.lastActionId = `pass_${receiver.slotIndex}`;
  state.tacticalLabel = '후방 빌드업';
  state.tacticalLabelTeamIsHome = kp.teamIsHome;
  launchBallFlight({
    state,
    flightType: 'ground_pass',
    fromX: taker.x,
    fromY: taker.y,
    toX: receiver.x,
    toY: receiver.y,
    targetTeamIsHome: kp.teamIsHome,
    targetIdx: receiver.slotIndex,
    passerIsHome: kp.teamIsHome,
    passerIdx: kp.takerIdx,
    speedOverride: KICKOFF_FIRST_PASS_SPEED,
  });
  state.carrierDecisionDelay = 0.42;
  state.kickoffCalmTimer = KICKOFF_CALM_SEC;
  armKickoffStartup(state);
  return false;
}

/**
 * v12.48 nobody bursts from a standstill to a sprint the instant the ball is played: each player
 * reacts on his own beat (a deterministic spread, no sim RNG) and then builds up to full pace.
 */
function armKickoffStartup(state: PitchSimState): void {
  for (const side of [state.homeAgents, state.awayAgents]) {
    const sideSalt = side === state.homeAgents ? 0.23 : 0.71;
    for (const a of side) {
      const beat = (a.slotIndex * 0.618034 + sideSalt + state.stats.kickoffsStaged * 0.29) % 1;
      a.startupPaceTimer =
        KICKOFF_STARTUP_RAMP_SEC + lerp(KICKOFF_STARTUP_REACT_MIN_SEC, KICKOFF_STARTUP_REACT_MAX_SEC, beat);
    }
  }
}

/**
 * v12.48 goal -> kick-off as a broadcast cut: the picture fades out after the celebration, both sides
 * are back in their halves when it fades in. Returns true while the cut owns the tick.
 */
function stepGoalKickoffCut(state: PitchSimState, dt: number): boolean {
  const cut = state.sceneCut;
  if (!cut) return false;
  cut.timer += dt;
  if (!cut.staged && cut.timer >= cut.duration * 0.5) {
    cut.staged = true;
    stageKickoffFormation(state, cut.kickoffIsHome);
    state.tacticalLabel = '후방 빌드업';
    state.tacticalLabelTeamIsHome = cut.kickoffIsHome;
  }
  if (cut.timer >= cut.duration) {
    if (!cut.staged) stageKickoffFormation(state, cut.kickoffIsHome);
    state.sceneCut = null;
    return false;
  }
  return true;
}

/**
 * Lightweight target-only update (zero doctrine / agent profile rebuilds).
 */
export function syncPitchSimTargetsOnly(
  state: PitchSimState,
  params: {
    targetHomePossession: number;
    homeShotsTarget: number;
    awayShotsTarget: number;
    homeShotsOnTargetTarget?: number;
    awayShotsOnTargetTarget?: number;
    homeXgTarget: number;
    awayXgTarget: number;
  },
) {
  state.targetHomePossession = clamp(params.targetHomePossession, 1, 99);
  state.homeShotsTarget = params.homeShotsTarget;
  state.awayShotsTarget = params.awayShotsTarget;
  if (typeof params.homeShotsOnTargetTarget === 'number') {
    state.homeShotsOnTargetTarget = params.homeShotsOnTargetTarget;
  }
  if (typeof params.awayShotsOnTargetTarget === 'number') {
    state.awayShotsOnTargetTarget = params.awayShotsOnTargetTarget;
  }
  state.homeXgTarget = params.homeXgTarget;
  state.awayXgTarget = params.awayXgTarget;
  if (state.liveResolve) {
    // v12.62 a touchline order, a substitution or a new focus re-plans the rest of the half: the live
    // chance flow builds at the new plan's rate from here (it was fixed at kick-off)
    const floor = resolveLiveXgPaceFloor(state.startMinute, state.endMinute);
    state.liveXgPaceHome = Math.max(floor, params.homeXgTarget - (state.liveXgBaseHome ?? 0));
    state.liveXgPaceAway = Math.max(floor, params.awayXgTarget - (state.liveXgBaseAway ?? 0));
  }
}

/**
 * Builds stable, array-index-independent event keys so inserting a mid-match sub
 * or re-simulating remaining minutes NEVER shifts the key of already-played or active highlights.
 */
export function indexMatchEventsWithStableKeys(
  events: MatchEvent[],
): { ev: MatchEvent; key: string }[] {
  const seen = new Map<string, number>();
  return events.map((ev) => {
    const base = `${ev.half}-${ev.minute}-${ev.type}-${ev.teamId}-${ev.scorerId ?? ''}-${ev.assistId ?? ''}-${ev.highlightOutcome ?? ''}`;
    const occ = seen.get(base) ?? 0;
    seen.set(base, occ + 1);
    return { ev, key: `${base}#${occ}` };
  });
}

/**
 * Hot-syncs rosters, formations, tactics, stamina, and scheduled events mid-match
 * (e.g. after a live 2nd-half substitution or halftime tactical switch) with ZERO player teleporting.
 */
export function syncPitchSimConfig(
  state: PitchSimState,
  params: {
    home: PitchSimTeamInput;
    away: PitchSimTeamInput;
    targetHomePossession: number;
    homeShotsTarget: number;
    awayShotsTarget: number;
    homeShotsOnTargetTarget?: number;
    awayShotsOnTargetTarget?: number;
    homeXgTarget: number;
    awayXgTarget: number;
    events: { key: string; event: MatchEvent }[];
  },
) {
  const curMin = state.matchMinuteFloat;
  syncPitchSimTargetsOnly(state, params);
  state.scheduledEvents = state.liveResolve ? filterLiveResolveScheduledEvents(params.events) : [...params.events];

  // Reconcile active director cue & handledEventKeys against updated scheduledEvents:
  // guarantees a deleted/resimulated future event can NEVER display a phantom GOAL banner
  // that fails to increment the scoreboard.
  const validKeySet = new Set(state.scheduledEvents.map((e) => e.key));
  // v12.55 a live goal's own reveal is never a record event (it cannot be resimulated away); v12.62 nor is
  // a live attack ('liveatk:') - a resync mid-move used to drop it before its shot
  if (state.director && !validKeySet.has(state.director.key) && !isLivePlayedCueKey(state.director.key)) {
    const dEv = state.director.event;
    const rebound = params.events.find(
      ({ key, event }) =>
        !state.revealedEventKeys.has(key) &&
        event.half === dEv.half &&
        event.minute === dEv.minute &&
        event.type === dEv.type &&
        event.teamId === dEv.teamId &&
        (event.scorerId ?? '') === (dEv.scorerId ?? '') &&
        (event.assistId ?? '') === (dEv.assistId ?? ''),
    );
    if (rebound) {
      state.director.key = rebound.key;
      state.handledEventKeys.add(rebound.key);
      if (state.director.revealed) {
        state.revealedEventKeys.add(rebound.key);
      }
    } else if (!state.director.revealed) {
      // Event no longer exists in the resimulated timeline -> cleanly abort before reveal!
      state.director = null;
      state.activeDuel = null;
      state.goalRipple = null;
      state.localPaceMult = 1.0;
    }
  }
  for (const key of Array.from(state.handledEventKeys)) {
    if (
      !validKeySet.has(key) &&
      !state.revealedEventKeys.has(key) &&
      state.director?.key !== key &&
      !isLivePlayedCueKey(key)
    ) {
      state.handledEventKeys.delete(key);
    }
  }

  const homeEffDiff =
    state.aggHomeBeforeMatch +
    state.homeGoalsLive -
    (state.aggAwayBeforeMatch + state.awayGoalsLive);

  const rawHomeDoctrine = buildTeamTacticalDoctrine({
    my: params.home,
    opp: params.away,
    minute: curMin,
    scoreDiff: homeEffDiff,
    isBigMatch: state.isBigMatch,
    isKnockoutDecider: state.isKnockoutDecider,
    applyUrgency: false,
  });
  const rawAwayDoctrine = buildTeamTacticalDoctrine({
    my: params.away,
    opp: params.home,
    minute: curMin,
    scoreDiff: -homeEffDiff,
    isBigMatch: state.isBigMatch,
    isKnockoutDecider: state.isKnockoutDecider,
    applyUrgency: false,
  });
  const adjustedDoctrines = applyTacticalCounterToDoctrinePair(
    rawHomeDoctrine,
    rawAwayDoctrine,
    params.home.tacticalCounterSeverity ?? 0,
    params.away.tacticalCounterSeverity ?? 0,
  );
  state.baseHomeDoctrine = adjustedDoctrines.home;
  state.baseAwayDoctrine = adjustedDoctrines.away;
  refreshLiveUrgencyDoctrines(state);

  if (state.homeFormationCache.formationId !== params.home.formation) {
    state.homeFormationCache = {
      formationId: params.home.formation,
      coords: buildBaseFormationCoords(params.home.formation, true),
    };
  }
  if (state.awayFormationCache.formationId !== params.away.formation) {
    state.awayFormationCache = {
      formationId: params.away.formation,
      coords: buildBaseFormationCoords(params.away.formation, false),
    };
  }

  const nextHomeProfiles = buildTeamAgentProfiles(params.home, curMin, params.away);
  const nextAwayProfiles = buildTeamAgentProfiles(params.away, curMin, params.home);
  state.homeEncouragements = params.home.touchlineDirectives?.encouragements ?? [];
  state.awayEncouragements = params.away.touchlineDirectives?.encouragements ?? [];
  keepSentOffMenOff(state, state.homeAgents, nextHomeProfiles);
  keepSentOffMenOff(state, state.awayAgents, nextAwayProfiles);
  for (let i = 0; i < 11; i += 1) {
    state.homeAgents[i].profile = nextHomeProfiles[i];
    state.homeAgents[i].staminaPct = computeAgentLiveStamina(
      nextHomeProfiles[i],
      state.homeDoctrine,
      curMin,
      readAgentStyleLegMult(state, true, nextHomeProfiles[i].enteredAtMinute),
    );
    state.awayAgents[i].profile = nextAwayProfiles[i];
    state.awayAgents[i].staminaPct = computeAgentLiveStamina(
      nextAwayProfiles[i],
      state.awayDoctrine,
      curMin,
      readAgentStyleLegMult(state, false, nextAwayProfiles[i].enteredAtMinute),
    );
  }
  refreshPitchLiveMorale(state, curMin);
  refreshLiveConversion(state);
}

/** v12.39 xG credited to a direct free kick struck at goal from open play. */
export const DIRECT_FREE_KICK_SHOT_XG = 0.06;

/**
 * v12.39 the restart engine's hooks into the match engine: a direct free kick is struck through the
 * honest open-play shot (it never changes the confirmed score - only Director cues score).
 */
const OPEN_PLAY_RESTART_HOOKS: OpenPlayRestartHooks = {
  directFreeKickShot: (state, taker, isHome, style) => {
    // v12.47 a chip over the wall is the chip_lob strike (same honest shot, it never changes the score)
    launchOpenPlayShotOnGoal(
      state,
      taker,
      isHome,
      style === 'chip' ? 'chip_lob' : 'finesse_curler',
      recordLiveShotEvent,
      DIRECT_FREE_KICK_SHOT_XG,
    );
    return true;
  },
  // v12.47 a restart pass is read with the same lane / interception / arrival reads as open play
  laneEvaluator: (state, from, receiver, teamIsHome, lofted) => {
    const defenders = teamIsHome ? state.awayAgents : state.homeAgents;
    const defDoctrine = teamIsHome ? state.awayDoctrine : state.homeDoctrine;
    const r = state.restart;
    const to = { x: receiver.x, y: receiver.y };
    const dist = Math.hypot(to.x - from.x, to.y - from.y);
    const throwIn = r?.kind === 'throw_in';
    const path = evaluatePassPathInterception({
      fromX: from.x,
      fromY: from.y,
      toX: to.x,
      toY: to.y,
      flightType: lofted ? 'long_switch' : 'ground_pass',
      speedOverride: lofted ? dist / GOAL_KICK_CLIP_FLIGHT_SEC : throwIn ? 0.3 : r?.kind === 'goal_kick' ? 0.36 : 0.38,
      maxArcZ: lofted ? 0.35 : throwIn ? (THROW_IN_ARC_MIN_Z + THROW_IN_ARC_MAX_Z) * 0.5 : undefined,
      defenders,
      receiver,
    });
    return {
      laneSafety: evaluateRestartLaneSafety(from, to, defenders, defDoctrine, lofted),
      cutU: path.cutU,
      arrivalClearance: evaluateSpotClearance(to, defenders),
    };
  },
};

/** v12.47 the flick-on: the near-post man meets the dropping ball within this reach (head height). */
export const SET_PIECE_FLICK_REACH = 0.034;
export const SET_PIECE_FLICK_SPEED = 0.34;
export const SET_PIECE_FLICK_ARC_Z = 0.2;

/**
 * v12.47 near-post flick-on of a corner / long throw: as the ball drops at the near post (last part of
 * the flight, head height) the near-post man glances it on toward the far-post runner. A real touch
 * (recordBallTouch through launchBallFlight), so offside is judged on the flick as Law 11 asks.
 */
function stepSetPieceFlickOn(state: PitchSimState, dt: number): void {
  const fl = state.setPieceFlick;
  if (!fl) return;
  fl.ttl -= dt;
  const ball = state.ball;
  if (fl.ttl <= 0 || state.director || state.restart || ball.ownerIdx !== null || state.activeDuel) {
    if (fl.ttl <= 0 || state.director || state.restart || ball.ownerIdx !== null) state.setPieceFlick = null;
    return;
  }
  const team = fl.teamIsHome ? state.homeAgents : state.awayAgents;
  const flicker = team[fl.flickerIdx];
  const far = team[fl.farIdx];
  const flying =
    ball.flightProgress < 1 && ball.passTargetTeamIsHome === fl.teamIsHome && ball.passTargetIdx === fl.flickerIdx;
  if (!flicker || !far || !flying) {
    if (ball.flightProgress >= 1) state.setPieceFlick = null;
    return;
  }
  if (ball.flightProgress < 0.86 || ball.vz > 0 || ball.z < 0.06 || ball.z > 0.36) return;
  if (Math.hypot(flicker.x - ball.x, flicker.y - ball.y) > SET_PIECE_FLICK_REACH) return;
  state.setPieceFlick = null;
  const goalX = fl.teamIsHome ? 1 : 0;
  const toX = clamp(far.x + (goalX - far.x) * 0.25, 0.04, 0.96);
  const toY = clamp(far.y, 0.36, 0.64);
  launchBallFlight({
    state,
    flightType: 'cross',
    fromX: ball.x,
    fromY: ball.y,
    toX,
    toY,
    targetTeamIsHome: fl.teamIsHome,
    targetIdx: far.slotIndex,
    passerIsHome: fl.teamIsHome,
    passerIdx: flicker.slotIndex,
    speedOverride: SET_PIECE_FLICK_SPEED,
    maxArcZ: SET_PIECE_FLICK_ARC_Z,
  });
  setAgentPose(flicker, 'near_post_flick_header', 0.4, 'header_shock');
  flicker.touchCooldown = Math.max(flicker.touchCooldown, 0.3);
  if (fl.source === 'corner') state.stats.cornerFlickOns = (state.stats.cornerFlickOns ?? 0) + 1;
  else state.stats.longThrowFlickOns = (state.stats.longThrowFlickOns ?? 0) + 1;
}

/**
 * Increments live 2D-synchronized match metrics the exact moment a shot/save/goal occurs on the pitch.
 */
function recordLiveShotEvent(
  state: PitchSimState,
  isHomeAttack: boolean,
  opts: {
    onTarget: boolean;
    isSave: boolean;
    isGoal: boolean;
    xgDelta: number;
  },
) {
  const m = state.liveMetrics;
  if (state.liveResolve) {
    // v12.55 live-resolved match: the pitch's own count, nothing capped to the result engine
    if (isHomeAttack) {
      if (!opts.isGoal) m.homeShots += 1;
      if (opts.onTarget) m.homeShotsOnTarget = Math.min(m.homeShots, m.homeShotsOnTarget + 1);
      if (opts.isSave) m.awaySaves += 1;
      m.homeXg = Math.round((m.homeXg + opts.xgDelta) * 100) / 100;
    } else {
      if (!opts.isGoal) m.awayShots += 1;
      if (opts.onTarget) m.awayShotsOnTarget = Math.min(m.awayShots, m.awayShotsOnTarget + 1);
      if (opts.isSave) m.homeSaves += 1;
      m.awayXg = Math.round((m.awayXg + opts.xgDelta) * 100) / 100;
    }
    return;
  }
  if (isHomeAttack) {
    const capShots = Math.max(state.homeShotsTarget, state.homeGoalsLive);
    const capSot = Math.max(state.homeShotsOnTargetTarget, state.homeGoalsLive);
    m.homeShots = Math.min(capShots, m.homeShots + 1);
    if (opts.onTarget) {
      m.homeShotsOnTarget = Math.min(
        m.homeShots,
        Math.min(capSot, m.homeShotsOnTarget + 1),
      );
    }
    if (opts.isSave) {
      m.awaySaves += 1;
    }
    m.homeXg = Math.min(
      Math.max(state.homeXgTarget, m.homeXg),
      Math.round((m.homeXg + opts.xgDelta) * 100) / 100,
    );
    if (opts.isGoal) {
      m.homeShots = Math.max(m.homeShots, state.homeGoalsLive);
      m.homeShotsOnTarget = Math.max(m.homeShotsOnTarget, state.homeGoalsLive);
    }
  } else {
    const capShots = Math.max(state.awayShotsTarget, state.awayGoalsLive);
    const capSot = Math.max(state.awayShotsOnTargetTarget, state.awayGoalsLive);
    m.awayShots = Math.min(capShots, m.awayShots + 1);
    if (opts.onTarget) {
      m.awayShotsOnTarget = Math.min(
        m.awayShots,
        Math.min(capSot, m.awayShotsOnTarget + 1),
      );
    }
    if (opts.isSave) {
      m.homeSaves += 1;
    }
    m.awayXg = Math.min(
      Math.max(state.awayXgTarget, m.awayXg),
      Math.round((m.awayXg + opts.xgDelta) * 100) / 100,
    );
    if (opts.isGoal) {
      m.awayShots = Math.max(m.awayShots, state.awayGoalsLive);
      m.awayShotsOnTarget = Math.max(m.awayShotsOnTarget, state.awayGoalsLive);
    }
  }
}

/**
 * Updates live 2D-aligned possession, shots, SOT, saves, and xG each simulation tick,
 * reflecting actual on-pitch ball control & shot events while smoothly converging to
 * official half/match targets with zero sudden jumps.
 */
function updateLiveMetrics(state: PitchSimState, dt: number, finalize = false) {
  if (state.possessionIsHome) state.homePossTicks += dt;
  else state.awayPossTicks += dt;

  const span = Math.max(1, state.endMinute - state.startMinute);
  const progress = finalize
    ? 1
    : clamp((state.matchMinuteFloat - state.startMinute) / span, 0, 1);

  const totalPossTicks = state.homePossTicks + state.awayPossTicks;
  const rawSimPoss =
    totalPossTicks > 0.2 ? (state.homePossTicks / totalPossTicks) * 100 : 50;
  if (state.liveResolve) {
    // v12.55 live-resolved match: possession, shots and xG are what the pitch played (no blend)
    const lm = state.liveMetrics;
    lm.homePossession = Math.round(clamp(rawSimPoss, 1, 99));
    lm.homeShotsOnTarget = Math.max(lm.homeShotsOnTarget, Math.min(lm.homeShots, state.homeGoalsLive));
    lm.awayShotsOnTarget = Math.max(lm.awayShotsOnTarget, Math.min(lm.awayShots, state.awayGoalsLive));
    return;
  }
  // Blend real on-pitch possession with official target smoothly (zero sine wobble, exact convergence at HT/FT)
  const targetWeight = finalize ? 1 : clamp(0.28 + progress * 0.72, 0.28, 0.98);
  const blendedPoss = rawSimPoss * (1 - targetWeight) + state.targetHomePossession * targetWeight;

  const m = state.liveMetrics;
  m.homePossession = Math.round(clamp(blendedPoss, 1, 99));

  if (finalize) {
    m.homePossession = Math.round(clamp(state.targetHomePossession, 1, 99));
    m.homeShots = Math.max(state.homeGoalsLive, Math.round(state.homeShotsTarget));
    m.awayShots = Math.max(state.awayGoalsLive, Math.round(state.awayShotsTarget));
    m.homeShotsOnTarget = Math.min(
      m.homeShots,
      Math.max(state.homeGoalsLive, Math.round(state.homeShotsOnTargetTarget)),
    );
    m.awayShotsOnTarget = Math.min(
      m.awayShots,
      Math.max(state.awayGoalsLive, Math.round(state.awayShotsOnTargetTarget)),
    );
    m.homeXg = Math.round(state.homeXgTarget * 100) / 100;
    m.awayXg = Math.round(state.awayXgTarget * 100) / 100;
    m.homeSaves = Math.max(m.homeSaves, Math.max(0, m.awayShotsOnTarget - state.awayGoalsLive));
    m.awaySaves = Math.max(m.awaySaves, Math.max(0, m.homeShotsOnTarget - state.homeGoalsLive));
    return;
  }

  // Smoothly pace non-highlight background shots & xG so counters never lag far behind or jump at HT/FT
  const expectedHomeShots = Math.floor(state.homeShotsTarget * progress);
  const expectedAwayShots = Math.floor(state.awayShotsTarget * progress);
  const expectedHomeSot = Math.floor(state.homeShotsOnTargetTarget * progress);
  const expectedAwaySot = Math.floor(state.awayShotsOnTargetTarget * progress);

  if (m.homeShots < expectedHomeShots) {
    m.homeShots = Math.min(state.homeShotsTarget, expectedHomeShots);
  }
  if (m.awayShots < expectedAwayShots) {
    m.awayShots = Math.min(state.awayShotsTarget, expectedAwayShots);
  }
  if (m.homeShotsOnTarget < expectedHomeSot) {
    m.homeShotsOnTarget = Math.min(m.homeShots, expectedHomeSot);
  }
  if (m.awayShotsOnTarget < expectedAwaySot) {
    m.awayShotsOnTarget = Math.min(m.awayShots, expectedAwaySot);
  }
  m.homeShots = Math.max(m.homeShots, state.homeGoalsLive);
  m.awayShots = Math.max(m.awayShots, state.awayGoalsLive);
  m.homeShotsOnTarget = Math.min(
    m.homeShots,
    Math.max(m.homeShotsOnTarget, state.homeGoalsLive),
  );
  m.awayShotsOnTarget = Math.min(
    m.awayShots,
    Math.max(m.awayShotsOnTarget, state.awayGoalsLive),
  );

  const floorHomeXg = Math.round(state.homeXgTarget * progress * 0.92 * 100) / 100;
  const floorAwayXg = Math.round(state.awayXgTarget * progress * 0.92 * 100) / 100;
  if (m.homeXg < floorHomeXg) {
    m.homeXg = Math.min(state.homeXgTarget, floorHomeXg);
  }
  if (m.awayXg < floorAwayXg) {
    m.awayXg = Math.min(state.awayXgTarget, floorAwayXg);
  }
  m.homeSaves = Math.max(
    m.homeSaves,
    Math.max(0, m.awayShotsOnTarget - state.awayGoalsLive),
  );
  m.awaySaves = Math.max(
    m.awaySaves,
    Math.max(0, m.homeShotsOnTarget - state.homeGoalsLive),
  );
}

function findClosestAgentIdxToPoint(
  agents: PlayerAgentState[],
  targetX: number,
  targetY: number,
  includeGk: boolean,
): number {
  const startIdx = includeGk ? 0 : 1;
  let bestIdx = startIdx;
  let bestDist = 999;
  for (let i = startIdx; i < agents.length; i += 1) {
    if (agents[i].sentOff) continue; // v12.51 walking off after a red card
    const d = Math.hypot(agents[i].x - targetX, agents[i].y - targetY);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function findNearestOutfieldIdx(agents: PlayerAgentState[], x: number, y: number): number {
  return findClosestAgentIdxToPoint(agents, x, y, false);
}

/**
 * v12.32: the player of `teamIsHome` who is physically on the ball (<= DIRECTOR_KICK_REACH_M, metres) and may play
 * it, or null. A ball in flight or owned by the opponent can't be kicked by anyone on this team.
 */
function findDirectorKicker(state: PitchSimState, teamIsHome: boolean): PlayerAgentState | null {
  const ball = state.ball;
  const agents = teamIsHome ? state.homeAgents : state.awayAgents;
  if (ball.ownerTeamIsHome !== null && ball.ownerIdx !== null) {
    if (ball.ownerTeamIsHome !== teamIsHome) return null;
    const owner = agents[ball.ownerIdx];
    return owner && bodyGapM(owner, ball.x, ball.y) <= DIRECTOR_KICK_REACH_M
      ? owner
      : null;
  }
  if (ball.flightProgress < 1 || ball.z > 0.1) return null;
  let best: PlayerAgentState | null = null;
  let bestD = DIRECTOR_KICK_REACH_M;
  for (let i = 0; i < agents.length; i += 1) {
    const d = bodyGapM(agents[i], ball.x, ball.y);
    if (d <= bestD) {
      bestD = d;
      best = agents[i];
    }
  }
  return best;
}

/** v12.47 Director saves held in the hands: a shot at him (|y - 0.5| <= 0.035) / a stretch. */
export const DIRECTOR_GK_FRONTAL_Y_OFFSET = 0.035;
export const DIRECTOR_GK_CATCH_FRONTAL_SHARE = 0.62;
export const DIRECTOR_GK_CATCH_STRETCH_SHARE = 0.34;

/** v12.45 a ball running out this fast over a line is stretched for and kept in. */
export const SLIDING_SAVE_MIN_OUT_SPEED = 0.1;

/**
 * Mandatory penalty-box / 6-yard-box anti-freeze guard (~0.42s threshold).
 * Eliminates any possibility of ball, attacker, defender, or GK freezing in front of goal.
 */
/** v12.58 keep-in slide: the ball is this close to a line (m), running out at least this fast (m/s) ... */
export const KEEP_IN_LINE_ZONE_M = 5;
/** ... over it within this long (s) ... */
export const KEEP_IN_WATCH_SEC = 2;
export const KEEP_IN_MIN_OUT_SPEED_MS = 0.6;
/** ... the chaser is running at least this fast (a slide needs his momentum, m/s) ... */
export const KEEP_IN_MIN_RUN_MS = 2.4;
/** ... and the stretching boot turns it back in with this share of its outward pace. */
export const KEEP_IN_HOOK_KEEP = 0.38;

/**
 * v12.58 0..1 how readily a man throws himself in for a lost cause: his engine and fight (physical,
 * defending, pace) and the legs he has left - a curve, no attribute cut-off.
 */
export function resolveKeepInWillingness(agent: PlayerAgentState): number {
  const a = agent.profile.attrs;
  const engine = a.phy * 0.5 + a.def * 0.2 + (a.pac ?? a.phy) * 0.3;
  const fight = 1 / (1 + Math.exp(-(engine - 68) / 6));
  return clamp(0.3 + fight * 0.5 + (agent.staminaPct / 100 - 0.6) * 0.3, 0.08, 0.92);
}

interface LineGuardProbe {
  vx: number;
  vy: number;
  z: number;
  ownerIdx: number | null;
  ownerHome: boolean | null;
  seq: number;
}

/** v12.85 a carrier contact changes his owned ball's velocity by more than this beyond the grass drag (normalized / s). */
const LINE_GUARD_CONTACT_DV = 0.004;

function captureLineGuardProbe(state: PitchSimState): LineGuardProbe {
  const b = state.ball;
  return { vx: b.vx, vy: b.vy, z: b.z, ownerIdx: b.ownerIdx, ownerHome: b.ownerTeamIsHome, seq: b.touchSeq ?? 0 };
}

/**
 * v12.85 the man on the ball knows where the lines are. Whenever his body or boot has changed the
 * velocity of the ball at his feet since `probe` - a knock-on, a first touch, a skill-move beat, the
 * shin running into it while he fetches it - the part of that contact that would roll the ball to rest
 * beyond his safe band from the touch line / goal line is taken off (velocity only, never position);
 * out wide on the byline he cuts it back inside instead. A tackle, a duel, a deflection, a pass or a
 * shot is never touched here. `driftDt` is the time the owned ball rolled on the grass since the probe.
 */
function applyCarrierLineGuard(state: PitchSimState, probe: LineGuardProbe, driftDt: number): void {
  const ball = state.ball;
  if (ball.ownerIdx === null || ball.ownerTeamIsHome === null) return;
  if (ball.z > 0.03 || probe.z > 0.03) return;
  if (state.restart || state.kickoffPending || state.activeDuel) return;
  if (state.director && !state.director.live) return;
  const seq = ball.touchSeq ?? 0;
  const sameOwner = probe.ownerIdx === ball.ownerIdx && probe.ownerHome === ball.ownerTeamIsHome;
  let contact = seq !== probe.seq;
  if (!contact && sameOwner) {
    const damp = Math.exp(-GRASS_DRAG * driftDt);
    contact = Math.hypot(ball.vx - probe.vx * damp, ball.vy - probe.vy * damp) > LINE_GUARD_CONTACT_DV;
  }
  if (!contact) return;
  if (seq !== probe.seq) {
    if (ball.lastTouchTeamIsHome !== ball.ownerTeamIsHome || ball.lastTouchIdx !== ball.ownerIdx) return;
    if (ball.lastTouchKind && ball.lastTouchKind !== 'play') return;
  }
  const owner = (ball.ownerTeamIsHome ? state.homeAgents : state.awayAgents)[ball.ownerIdx];
  if (!owner || (owner.slotIndex === 0 && owner.gkBallInHands)) return;
  const margins = resolveLineGuardMargins(owner.profile.attrs.dri ?? 60, resolveAgentFootballIq(owner.profile));
  const res = guardTouchVelocityInsideLines({
    x: ball.x,
    y: ball.y,
    vx: ball.vx,
    vy: ball.vy,
    margins,
    attackDir: owner.isHome ? 1 : -1,
  });
  if (!res.line) return;
  ball.vx = res.vx;
  ball.vy = res.vy;
  state.lineGuardSeq = seq;
  state.stats.lineGuardTouches = (state.stats.lineGuardTouches ?? 0) + 1;
  if (res.bylineFold) state.stats.lineGuardBylineFolds = (state.stats.lineGuardBylineFolds ?? 0) + 1;
  if (res.removedMs >= LINE_GUARD_FOLD_POSE_MS && isDribbleTouchPoseFree(owner) && !state.activeSkillMove) {
    setAgentPose(owner, 'dribble_cut', 0.28, 'spin_dust');
    dressLineFold(state, owner, res.line, res.bylineFold);
    ball.dribbleControlAngle = Math.atan2(res.vy, res.vx);
  }
}

/**
 * v12.85 a run with the ball that is about to reach a line brings the decision forward: he crosses,
 * cuts it back, turns or plays it before he gets there (a better brain reads it earlier). Returns true
 * when the decision timer was pulled in.
 */
function pullCarrierDecisionBeforeLine(state: PitchSimState, carrier: PlayerAgentState): boolean {
  if (carrier.slotIndex === 0) return false;
  if (state.activeSkillMove || state.laPausaActive) return false;
  const left = state.carrierDecisionDelay - state.carrierHoldTimer;
  if (left <= 0.05) return false;
  const iq = resolveAgentFootballIq(carrier.profile);
  const margins = resolveLineGuardMargins(carrier.profile.attrs.dri ?? 60, iq);
  // the ball's run (it is a stride ahead of him) and his own: the sooner of the two
  const b = state.ball;
  const tBall = resolveSecondsToLineBand(b.x, b.y, b.vx, b.vy, margins);
  const tBody = resolveSecondsToLineBand(carrier.x, carrier.y, carrier.vx, carrier.vy, margins);
  const tLine = Math.min(tBall, tBody);
  const lead = resolveLineDecisionLeadSec(iq);
  if (!(tLine < lead) || left <= tLine) return false;
  state.carrierDecisionDelay = state.carrierHoldTimer + Math.max(0.04, tLine * 0.5);
  state.stats.lineDecisionsEarly = (state.stats.lineDecisionsEarly ?? 0) + 1;
  return true;
}

/**
 * v12.58 Law 9 is not yet broken: a ball rolling over a line with a man of the side that last played it
 * chasing it down at full pace, beyond his normal touch but within the length of a slide - he throws
 * himself in and the stretching boot hooks it back infield (pass_sliding_save). Once per ball touch;
 * whether he goes for it is his willingness on the seeded RNG.
 */
function tryKeepInSlide(state: PitchSimState): boolean {
  const ball = state.ball;
  if (state.pendingKeepIn) return false;
  if (state.restart || state.kickoffPending || state.varReview || state.cardFoul) return false;
  if (state.director && !state.director.live) return false;
  if (ball.z > 0.08 || isBallOutOfPlay(ball)) return false;
  const side = ball.lastTouchTeamIsHome;
  if (side === null || side === undefined) return false;
  const out = resolveKeepInLineRun(ball);
  if (!out || out.outSpeed < KEEP_IN_MIN_OUT_SPEED_MS || out.lineGapM > KEEP_IN_LINE_ZONE_M || out.tOut > KEEP_IN_WATCH_SEC) return false;
  // a ball running into the goal mouth is a shot / a goal-line matter, not a keep-in
  if (out.overX && ball.y >= GOAL_POST_Y_MIN - 0.01 && ball.y <= GOAL_POST_Y_MAX + 0.01) return false;
  if (isLooseBallComingToRestInside(ball)) return false;
  const seq = ball.touchSeq ?? 0;
  if (state.keepInTriedSeq === seq) return false;
  const team = side ? state.homeAgents : state.awayAgents;
  let slider: PlayerAgentState | undefined;
  let bestGap = Infinity;
  let bestRunMs = 0;
  let bestMeet = 0;
  for (const ag of team) {
    if (ag.slotIndex === 0 || ag.sentOff || ag.touchCooldown > 0 || (ag.foulDownTimer ?? 0) > 0) continue;
    if (ag.spriteActionLockTimer > 0.15) continue;
    const gap = bodyGapM(ag, ball.x, ball.y);
    if (gap <= LOOSE_CONTROL_REACH_M || gap >= bestGap) continue;
    // he is chasing it (on the field side of it, running at it) ...
    const runMs = Math.hypot(ag.vx * PITCH_LENGTH_M, ag.vy * PITCH_WIDTH_M);
    if (runMs < KEEP_IN_MIN_RUN_MS) continue;
    const towardBall = (ag.vx * (ball.x - ag.x) * PITCH_LENGTH_M * PITCH_LENGTH_M + ag.vy * (ball.y - ag.y) * PITCH_WIDTH_M * PITCH_WIDTH_M) / Math.max(1e-6, runMs * gap);
    if (towardBall < 0.35) continue;
    // ... and the slide (his momentum thrown along the turf) gets his toe to it before it is over the line
    // (a lost cause he still throws himself at: a touch-and-go slide may arrive a beat too late)
    const meet = resolveKeepInSlideMeetSec(ball, ag, resolveKeepInSlideLaunchMs(ag, runMs), Math.min(out.tOut + KEEP_IN_LOST_CAUSE_SEC, KEEP_IN_SLIDE_SEC));
    if (meet === null) continue;
    bestGap = gap;
    bestRunMs = runMs;
    bestMeet = meet;
    slider = ag;
  }
  if (!slider) return false;
  state.keepInTriedSeq = seq;
  // the further he has to throw himself, the less sure the slide (and the less willing he is to try it)
  const farthest = KEEP_IN_TOE_REACH_M + resolveSlideGlideM(resolveKeepInSlideLaunchMs(slider, bestRunMs), KEEP_IN_SLIDE_SEC);
  const reachShare = clamp((farthest - bestGap) / Math.max(0.1, farthest - LOOSE_CONTROL_REACH_M), 0, 1);
  const pGo = resolveKeepInWillingness(slider) * (0.45 + 0.55 * reachShare);
  if (nextSimRng(state) >= pGo) {
    state.stats.keepInSlidesDeclined = (state.stats.keepInSlidesDeclined ?? 0) + 1;
    return false;
  }
  state.stats.keepInSlideAttempts = (state.stats.keepInSlideAttempts ?? 0) + 1;
  setAgentPose(slider, 'pass_sliding_save', 0.55, 'none');
  if (bestGap <= KEEP_IN_TOE_REACH_M) return hookKeepIn(state, slider, side);
  // he throws himself at where the ball will be when his slide gets there: the whole run goes into it
  const v0 = resolveKeepInSlideLaunchMs(slider, bestRunMs);
  const aimX = ball.x + ball.vx * bestMeet;
  const aimY = ball.y + ball.vy * bestMeet;
  const aimM = Math.max(1e-3, meterDist(aimX - slider.x, aimY - slider.y));
  slider.vx = ((aimX - slider.x) * PITCH_LENGTH_M * v0) / aimM / PITCH_LENGTH_M;
  slider.vy = ((aimY - slider.y) * PITCH_WIDTH_M * v0) / aimM / PITCH_WIDTH_M;
  slider.slideCommitTimer = KEEP_IN_SLIDE_SEC;
  const face = Math.atan2(slider.vy, slider.vx);
  slider.heading = face;
  slider.facingAngle = face;
  if (Math.abs(Math.cos(face)) > 0.25) slider.facingRight = Math.cos(face) > 0;
  state.pendingKeepIn = { isHome: side, idx: slider.slotIndex, timer: 0 };
  return false;
}

/**
 * v12.58 the earliest moment (s, within `maxSec`) his slide - launched at `v0Ms` along the turf - gets
 * his toe to the running ball (its roll read straight on, no friction: the honest pessimistic read),
 * or null when the ball runs away from any slide he could throw.
 */
function resolveKeepInSlideMeetSec(ball: PitchSimState['ball'], ag: PlayerAgentState, v0Ms: number, maxSec: number): number | null {
  for (let t = 0; t <= maxSec + 1e-9; t += 0.04) {
    const gapM = meterDist(ball.x + ball.vx * t - ag.x, ball.y + ball.vy * t - ag.y);
    if (gapM <= KEEP_IN_TOE_REACH_M + resolveSlideGlideM(v0Ms, t)) return t;
  }
  return null;
}

/** v12.58 the pace a keep-in slide starts at (m/s): his run, at least most of his top pace, a little thrown on. */
function resolveKeepInSlideLaunchMs(agent: PlayerAgentState, runMs: number): number {
  return Math.max(runMs, Math.max(0.06, agent.profile.baseMaxSpeed) * PITCH_LENGTH_M * 0.85) * (1 + KEEP_IN_SLIDE_BURST * 0.25);
}

/** v12.58 keep-in slide: at most this long on the turf (s), his body thrown on with this share of his top pace ... */
export const KEEP_IN_SLIDE_SEC = 0.5;
/** ... and he still goes for one that will be over the line this much before his toe can get there (s). */
export const KEEP_IN_LOST_CAUSE_SEC = 0.15;
export const KEEP_IN_SLIDE_BURST = 0.6;
/** ... and his stretching toe gets a ball this far from his centre (m). */
export const KEEP_IN_TOE_REACH_M = LOOSE_CONTROL_REACH_M + 0.55;

/** v12.58 the line a loose ball is running at: which one, how far (m), how fast at it (m/s), when (s). */
function resolveKeepInLineRun(ball: PitchSimState['ball']): { overX: boolean; lineGapM: number; outSpeed: number; tOut: number } | null {
  const vxM = ball.vx * PITCH_LENGTH_M;
  const vyM = ball.vy * PITCH_WIDTH_M;
  const tX = vxM > 0.3 ? ((1 - ball.x) * PITCH_LENGTH_M) / vxM : vxM < -0.3 ? (ball.x * PITCH_LENGTH_M) / -vxM : Infinity;
  const tY = vyM > 0.3 ? ((1 - ball.y) * PITCH_WIDTH_M) / vyM : vyM < -0.3 ? (ball.y * PITCH_WIDTH_M) / -vyM : Infinity;
  const overX = tX <= tY;
  const tOut = Math.min(tX, tY);
  if (!Number.isFinite(tOut)) return null;
  return {
    overX,
    tOut,
    outSpeed: overX ? Math.abs(vxM) : Math.abs(vyM),
    lineGapM: overX ? (vxM > 0 ? 1 - ball.x : ball.x) * PITCH_LENGTH_M : (vyM > 0 ? 1 - ball.y : ball.y) * PITCH_WIDTH_M,
  };
}

/** v12.58 the slide on its way: he goes along the turf at it until his toe gets there or it is gone. */
function stepPendingKeepIn(state: PitchSimState, dt: number): void {
  const pk = state.pendingKeepIn;
  if (!pk) return;
  const ball = state.ball;
  const team = pk.isHome ? state.homeAgents : state.awayAgents;
  const slider = team[pk.idx];
  const end = (missed: boolean) => {
    state.pendingKeepIn = null;
    if (missed) state.stats.keepInSlideMisses = (state.stats.keepInSlideMisses ?? 0) + 1;
  };
  if (!slider || slider.sentOff || state.restart || state.kickoffPending || state.cardFoul || state.varReview) return end(false);
  if (ball.ownerIdx !== null || isBallOutOfPlay(ball) || ball.z > 0.12) return end(ball.ownerIdx === null);
  pk.timer += dt;
  if (bodyGapM(slider, ball.x, ball.y) <= KEEP_IN_TOE_REACH_M) {
    state.pendingKeepIn = null;
    hookKeepIn(state, slider, pk.isHome);
    return;
  }
  if (pk.timer >= KEEP_IN_SLIDE_SEC) return end(true);
  slider.spriteActionLockTimer = Math.max(slider.spriteActionLockTimer, 0.2);
}

/** v13.0 the last of the slide runs onto the hooked ball in this long (s), never quicker than this (m/s). */
const KEEP_IN_HOOK_GLIDE_SEC = 0.13;
const KEEP_IN_HOOK_GLIDE_MAX_MS = 7;

/** v12.58 the hook: his stretching boot turns the ball back infield (the run along the line partly kept). */
function hookKeepIn(state: PitchSimState, slider: PlayerAgentState, side: boolean): boolean {
  const ball = state.ball;
  const out = resolveKeepInLineRun(ball);
  if (!out) return false;
  const gap = bodyGapM(slider, ball.x, ball.y);
  // his body slides the last of the way onto the ball (v13.0: over the hook's beat, it used to jump there)
  const into = Math.max(0, gap - LOOSE_CONTROL_REACH_M * 0.8);
  const ux = ((ball.x - slider.x) * PITCH_LENGTH_M) / Math.max(1e-6, gap);
  const uy = ((ball.y - slider.y) * PITCH_WIDTH_M) / Math.max(1e-6, gap);
  const intoMs = Math.min(into / KEEP_IN_HOOK_GLIDE_SEC, KEEP_IN_HOOK_GLIDE_MAX_MS);
  slider.vx = slider.vx * 0.35 + (ux * intoMs) / PITCH_LENGTH_M;
  slider.vy = slider.vy * 0.35 + (uy * intoMs) / PITCH_WIDTH_M;
  // the slide ends on the hook: he is down on the turf a beat (the pose), then up and on
  slider.slideCommitTimer = Math.min(slider.slideCommitTimer ?? 0, 0.18);
  const face = Math.atan2(ball.y - slider.y, ball.x - slider.x);
  slider.heading = face;
  slider.facingAngle = face;
  if (Math.abs(Math.cos(face)) > 0.25) slider.facingRight = Math.cos(face) > 0;
  if (out.overX) {
    ball.vx = -Math.sign(ball.vx) * Math.abs(ball.vx) * KEEP_IN_HOOK_KEEP;
    ball.vy *= 0.6;
  } else {
    ball.vy = -Math.sign(ball.vy) * Math.abs(ball.vy) * KEEP_IN_HOOK_KEEP;
    ball.vx *= 0.6;
  }
  ball.vz = Math.max(ball.vz, 0.08);
  ball.trail = [];
  recordBallTouch(ball, side, slider.slotIndex);
  slider.touchCooldown = Math.max(slider.touchCooldown, 0.45);
  setAgentPose(slider, 'pass_sliding_save', 0.5, 'none');
  state.stats.keepInSlides = (state.stats.keepInSlides ?? 0) + 1;
  state.impactRing = { x: ball.x, y: ball.y, alpha: 0.7, color: '#a3e635' };
  return true;
}

function enforcePenaltyBoxFreezeGuard(state: PitchSimState, dt: number) {
  const ball = state.ball;
  const dirCue = state.director;
  // v12.58 a keep-in slide on its way (it ends here too once the ball is out)
  stepPendingKeepIn(state, dt);

  // Intentional dead-ball pauses (set-piece whistle spot or goal/VAR celebration) never trigger guard
  const blockFreezeGuard =
    dirCue !== null &&
    (dirCue.stage === 'set_piece_setup' ||
      (dirCue.stage === 'earn_set_piece' && dirCue.earnPhase !== 'build') ||
      (dirCue.stage === 'reveal' &&
        (dirCue.outcome === 'goal' || dirCue.outcome === 'var_offside')));
  // v15.5 a man going round the keeper is no stall: the guard used to hurry a shot into him halfway through
  const roundingKeeper = state.activeSkillMove?.keeperRound === true;
  if (blockFreezeGuard || roundingKeeper || state.restart || state.activeDuel?.contested || isBallOutOfPlay(ball)) {
    state.boxStallTimer = 0;
    state.looseBallStallTimer = 0;
    return;
  }

  const inEitherPenaltyBox =
    (ball.x <= 0.175 || ball.x >= 0.825) && ball.y >= 0.16 && ball.y <= 0.84;
  const ballSpeed = Math.hypot(ball.x - ball.prevX, ball.y - ball.prevY) / Math.max(1e-4, dt);
  // A stopped carrier who keeps the ball at the front foot (sole settle touches) is also a stall
  const stallOwner =
    ball.ownerIdx !== null && ball.ownerTeamIsHome !== null
      ? (ball.ownerTeamIsHome ? state.homeAgents : state.awayAgents)[ball.ownerIdx]
      : undefined;
  // v12.47 a keeper holding it in his hands (or dropping it for the short pass) is no stall
  const keeperHolding =
    stallOwner !== undefined &&
    stallOwner.slotIndex === 0 &&
    (stallOwner.gkBallInHands === true || state.keeperDistribution?.teamIsHome === stallOwner.isHome);
  const isNearStationary =
    !keeperHolding &&
    (ballSpeed < 0.04 ||
    (stallOwner !== undefined &&
      Math.hypot(stallOwner.vx, stallOwner.vy) < 0.04 &&
      Math.hypot(ball.x - stallOwner.x, ball.y - stallOwner.y) <= DRIBBLE_CONTACT_REACH));

  // v12.58 a ball running out: the man chasing it down throws himself in and hooks it back infield
  if (ball.ownerIdx === null && (ball.flightProgress >= 1 || ball.flightType === 'loose')) tryKeepInSlide(state);

  // 1) Loose ball recovery (ownerIdx === null && flightProgress >= 1): physical first touch within 0.03, zero ghost magnet pass!
  //    v12.45: the nearest ELIGIBLE foot within reach collects a rolling or bouncing ball up to chest
  //    height (thigh / chest trap above the knee). Only the pending receiver himself is left to the
  //    reception handler (opponents and the keeper can still nick it); a ball too quick for this
  //    player's touch bounces off his leg instead (resolvePassiveBodyBallCollision); during a
  //    confirmed-goal highlight the defending side contains but cannot steal it.
  if (ball.ownerIdx === null && ball.flightProgress >= 1) {
    const directorGoalGuard =
      dirCue !== null &&
      dirCue.outcome === 'goal' &&
      (dirCue.stage === 'approach' || dirCue.stage === 'execute_route' || dirCue.stage === 'shot_flight');
    let collector: PlayerAgentState | undefined;
    let bestIsHome = true;
    let bestIdx = 0;
    // v12.52 metres, swept over this step: a foot (a keeper's hands) has to really reach the ball
    let bestD = Number.POSITIVE_INFINITY;
    // v12.49 the defending side of a confirmed goal may not keep it - but the man who gets to it first
    // still plays it (a miscued clearance / a spill that falls to the attackers), never stands on it
    let guardedDef: PlayerAgentState | undefined;
    let guardedD = Number.POSITIVE_INFINITY;
    // v12.56 a man in the side lunge gets his toe further to a ball rolling past
    const looseReachM = (ag: PlayerAgentState) =>
      ag.slotIndex === 0 ? GK_HANDS_REACH_M : LOOSE_CONTROL_REACH_M + resolveLateralReachBonusM(ag);
    const looseGapM = (ag: PlayerAgentState) => sweptBodyGapM(ag, ball.prevX, ball.prevY, ball.x, ball.y);
    if (ball.z <= LOOSE_BALL_COLLECT_MAX_Z) {
      for (const sideHome of [true, false]) {
        if (directorGoalGuard && dirCue && sideHome !== dirCue.isHomeAttack) {
          if (
            dirCue.stage !== 'shot_flight' &&
            (dirCue.miscueCount ?? 0) < DIRECTOR_MAX_MISCUES_PER_CUE &&
            state.simTime - (dirCue.lastMiscueAt ?? -9) >= DIRECTOR_MISCUE_MIN_GAP_SEC
          ) {
            for (const ag of sideHome ? state.homeAgents : state.awayAgents) {
              if (ag.touchCooldown > 0 || ag.sentOff) continue;
              const d = looseGapM(ag);
              if (d <= looseReachM(ag) && d < guardedD) {
                guardedD = d;
                guardedDef = ag;
              }
            }
          }
          continue;
        }
        const list = sideHome ? state.homeAgents : state.awayAgents;
        for (let i = 0; i < list.length; i += 1) {
          const ag = list[i];
          if (ag.sentOff) continue; // v12.51 walking off after a red card
          const d = looseGapM(ag);
          if (d > looseReachM(ag)) continue;
          // v12.49 during any open-play highlight the defending keeper never takes it into his hands
          // before the cue's shot: he spills it (his save is the record's, later)
          if (
            i === 0 &&
            dirCue &&
            !dirCue.live &&
            sideHome !== dirCue.isHomeAttack &&
            (dirCue.stage === 'approach' || dirCue.stage === 'execute_route') &&
            !isSetPiecePattern(dirCue.pattern)
          ) {
            if (d < guardedD && ag.touchCooldown <= 0 && (dirCue.miscueCount ?? 0) < DIRECTOR_MAX_MISCUES_PER_CUE) {
              guardedD = d;
              guardedDef = ag;
            }
            continue;
          }
          if (d >= bestD) continue;
          // The intended receiver of a just-missed pass takes it through the reception handler (inside 0.026)
          if (ball.receptionWindow > 0 && ball.passTargetTeamIsHome === sideHome && ball.passTargetIdx === i) {
            continue;
          }
          // v12.35: a kicker cannot take his own kick straight back - it has to leave his foot first
          if (
            sideHome === ball.lastTouchTeamIsHome &&
            i === ball.lastTouchIdx &&
            ball.flightElapsed < PASS_SELF_CONTACT_GRACE_SEC &&
            Math.hypot(ball.vx, ball.vy) > 0.1
          ) {
            continue;
          }
          if (ag.touchCooldown > 0 || !canTrapLooseBall(ag, ball)) continue;
          // v12.45 a keeper with an opponent closing in plays it first time (his own decision this
          // tick, stepGoalkeeperIntelligence) instead of stopping it under the striker's boot
          if (i === 0) {
            const opps = sideHome ? state.awayAgents : state.homeAgents;
            let oppD = 99;
            for (let k = 1; k < opps.length; k += 1) oppD = Math.min(oppD, Math.hypot(opps[k].x - ball.x, opps[k].y - ball.y));
            if (oppD <= GK_LOOSE_CLEAR_OPP_DIST) continue;
          }
          collector = ag;
          bestD = d;
          bestIsHome = sideHome;
          bestIdx = i;
        }
      }
    }
    if (guardedDef && dirCue && (!collector || guardedD < bestD)) {
      playDirectorMiscue(state, dirCue, guardedDef);
      return;
    }
    if (collector) {
      const trapZ = ball.z;
      // v12.45 a ball running out over a line is kept in with a sliding stretch (pass_sliding_save)
      const outX = ball.x < 0.015 ? -1 : ball.x > 0.985 ? 1 : 0;
      const outY = ball.y < 0.022 ? -1 : ball.y > 0.978 ? 1 : 0;
      const outward = ball.vx * outX + ball.vy * outY;
      const slidingSave =
        collector.slotIndex !== 0 && trapZ <= 0.06 && (outX !== 0 || outY !== 0) && outward > SLIDING_SAVE_MIN_OUT_SPEED;
      ball.receptionWindow = 0;
      ball.ownedTime = 0;
      ball.flightPath = [];
      ball.passTargetTeamIsHome = null;
      ball.passTargetIdx = null;
      ball.passPattern = null;
      // First-touch cushion on the loose ball: it keeps 24% of its roll and takes the collector's run
      ball.vx = ball.vx * FIRST_TOUCH_INCOMING_KEEP + collector.vx * FIRST_TOUCH_RECEIVER_KEEP;
      ball.vy = ball.vy * FIRST_TOUCH_INCOMING_KEEP + collector.vy * FIRST_TOUCH_RECEIVER_KEEP;
      // a bouncing ball is killed on the thigh / chest: it drops at his feet, well damped
      ball.vz = trapZ > 0.02 ? -Math.abs(ball.vz) * 0.2 : 0;
      ball.touchTimer = 0;
      ball.dribbleControlAngle = Math.atan2(ball.y - collector.y, ball.x - collector.x);
      if (collector.spriteActionLockTimer <= 0 || trapZ > TRAP_LOW_BALL_Z) {
        const trapPose = resolveLooseTrapPose(collector, trapZ, ball.lastTouchTeamIsHome);
        setAgentPose(collector, trapPose, trapZ > TRAP_LOW_BALL_Z ? CHEST_TRAP_POSE_SEC : 0.22, 'none');
        if (trapZ > TRAP_LOW_BALL_Z) state.stats.chestTraps = (state.stats.chestTraps ?? 0) + 1;
        if (collector.slotIndex === 0) {
          collector.gkBallInHands = trapPose === 'gk_mid_catch' || trapPose === 'gk_low_scoop_collect';
        }
      }
      if (slidingSave) {
        // the stretching boot turns it back infield (the cushion keeps a little of the pace)
        if (outX !== 0) ball.vx = -outX * Math.abs(ball.vx) * 0.35;
        if (outY !== 0) ball.vy = -outY * Math.abs(ball.vy) * 0.35;
        setAgentPose(collector, 'pass_sliding_save', 0.5, 'none');
        state.stats.slidingSaves = (state.stats.slidingSaves ?? 0) + 1;
      }
      const isLooseTurnover =
        state.possessionIsHome !== bestIsHome ||
        (ball.lastTouchTeamIsHome !== null && ball.lastTouchTeamIsHome !== bestIsHome);
      state.looseBallStallTimer = 0;
      ball.ownerTeamIsHome = bestIsHome;
      ball.ownerIdx = bestIdx;
      recordBallTouch(ball, bestIsHome, bestIdx);
      ball.flightType = 'carry';
      ball.trail = [];
      state.possessionIsHome = bestIsHome;
      if (isLooseTurnover) {
        state.lastPasserIsHome = null;
        state.lastPasserIdx = null;
        state.recycleCount = 0;
        state.stallPassCount = 0;
        state.possessionStallTime = 0;
        state.thirdMan = null;
        state.oneTwoWall.active = false;
        state.laPausaActive = false;
      }
      state.carrierHoldTimer = 0;
      state.carrierDecisionDelay = 0.24;
      collector.carrierPhase = 'carry_space';
      collector.carrierShieldTimer = 0;
      collector.targetX = collector.x;
      collector.targetY = collector.y;
      if (collector.slotIndex === 0 && collector.gkBallInHands) {
        // v12.52 the keeper's hands on a loose ball in his box: a claim he holds and distributes
        // (no first-time box action out of his hands on the same tick)
        state.stats.gkLooseClaims = (state.stats.gkLooseClaims ?? 0) + 1;
        state.activeDuel = null;
        state.activeSkillMove = null;
      } else if (inEitherPenaltyBox && !dirCue) {
        triggerOpenPlayBoxAction(state, collector, bestIsHome, recordLiveShotEvent);
      }
      return;
    }

    const prevStall = state.looseBallStallTimer;
    state.looseBallStallTimer += dt;
    if (prevStall < 0.45 && state.looseBallStallTimer >= 0.45) {
      state.stats.boxFreezeGuardsFired += 1;
    }

    // v12.45: no delayed chase here - the 1-2 nearest of each side (keeper in his box) already run to the
    // predicted meeting point from frame 0 in the tactical layer (a second steering call would double-step them)

    if (dirCue && dirCue.stage === 'execute_route' && state.looseBallStallTimer >= 1.5) {
      const atkAgents = dirCue.isHomeAttack ? state.homeAgents : state.awayAgents;
      const defAgents = dirCue.isHomeAttack ? state.awayAgents : state.homeAgents;
      const atkDoc = dirCue.isHomeAttack ? state.homeDoctrine : state.awayDoctrine;
      const scorer = atkAgents[dirCue.scorerIdx];
      if (scorer) {
        applyAgentSteering({
          agent: scorer,
          targetX: ball.x,
          targetY: ball.y,
          sprintDemand: 1.0,
          teammates: atkAgents,
          opponents: defAgents,
          jockeyBallPos: { x: ball.x, y: ball.y },
          doctrine: atkDoc,
          dt,
          skipSeparation: true,
          noArriveSlowdown: true,
          speedBoost: 1.28,
        });
        if (
          isShotStrikeReady(dirCue.isHomeAttack, scorer.x, state.ball.x, dirCue.minShotDepth, scorer.y, state.ball.y) &&
          Math.hypot(ball.x - scorer.x, ball.y - scorer.y) <= 0.052
        ) {
          state.looseBallStallTimer = 0;
          triggerDirectorShot(state, dirCue, scorer);
          return;
        }
      }
    }
  } else {
    state.looseBallStallTimer = 0;
  }

  // 2) Penalty-box / 6-yard-box stationary carrier or deadlock guard (0.42s)
  if (inEitherPenaltyBox && isNearStationary) {
    state.boxStallTimer += dt;
  } else {
    state.boxStallTimer = Math.max(0, state.boxStallTimer - dt * 2.5);
  }

  if (state.boxStallTimer >= 0.42) {
    state.boxStallTimer = 0;
    state.stats.boxFreezeGuardsFired += 1;

    if (dirCue) {
      if (dirCue.stage === 'execute_route') {
        const atkAgents = dirCue.isHomeAttack ? state.homeAgents : state.awayAgents;
        const scorer = atkAgents[dirCue.scorerIdx];
        if (
          scorer &&
          isShotStrikeReady(dirCue.isHomeAttack, scorer.x, state.ball.x, dirCue.minShotDepth, scorer.y, state.ball.y) &&
          Math.hypot(ball.x - scorer.x, ball.y - scorer.y) <= 0.055
        ) {
          triggerDirectorShot(state, dirCue, scorer);
          return;
        }
      }
      return;
    }

    if (ball.ownerTeamIsHome !== null && ball.ownerIdx !== null) {
      const carrier = (ball.ownerTeamIsHome ? state.homeAgents : state.awayAgents)[
        ball.ownerIdx
      ];
      // v12.33: only a carrier whose foot is at the ball can be forced to play it (no ghost kick
      // after a heavy first touch: he closes the gap first, the guard fires again next time)
      if (carrier && bodyGapM(carrier, ball.x, ball.y) <= KICK_REACH_M) {
        triggerOpenPlayBoxAction(state, carrier, ball.ownerTeamIsHome, recordLiveShotEvent);
      }
    }
  }
}

/**
 * Set-piece staging & Director highlight state machine follow below.
 */

/**
 * Stages all 22 players cleanly into realistic formation for a set-piece whistle cut
 * (Penalty Kick, Corner Kick, or Direct Free Kick) and locks the single ball on the spot.
 */
/** v12.42 the corner train splits three ways (near post / penalty spot / far post). */
function steerDirectorCornerTrain(
  state: PitchSimState,
  dirCue: DirectorCueState,
  atkAgents: PlayerAgentState[],
  atkDoctrine: TeamTacticalDoctrine,
  dt: number,
) {
  const train = dirCue.cornerTrain;
  if (!train) return;
  for (const t of train) {
    const a = atkAgents[t.idx];
    if (!a || a.slotIndex === dirCue.scorerIdx || a.slotIndex === dirCue.assisterIdx) continue;
    applyAgentSteering({
      agent: a,
      targetX: t.x,
      targetY: t.y,
      sprintDemand: 1,
      teammates: atkAgents,
      jockeyBallPos: { x: state.ball.x, y: state.ball.y },
      doctrine: atkDoctrine,
      dt,
    });
  }
}

function stageSetPieceFormation(
  state: PitchSimState,
  dirCue: DirectorCueState,
  spot: SimVec2,
) {
  const isH = dirCue.isHomeAttack;
  const fl = dirCue.flankSide;
  const atkAgents = isH ? state.homeAgents : state.awayAgents;
  const defAgents = isH ? state.awayAgents : state.homeAgents;
  const scorer = atkAgents[dirCue.scorerIdx];
  const assister = atkAgents[dirCue.assisterIdx];
  const atkHeading = isH ? 0 : Math.PI;
  const defHeading = isH ? Math.PI : 0;

  // Lock the single ball cleanly at the set-piece spot (wipes trail & interpolation buffer!)
  state.possessionIsHome = isH;
  resetBallToSpot(state, spot.x, spot.y, null, null);
  dirCue.staged = true;

  // Attacking GK stays back in own box
  placeAgentForSetPiece(atkAgents[0], atkX(isH, 0.08), 0.50, atkHeading);

  if (dirCue.pattern === 'penalty_kick') {
    // Kicker at run-up behind penalty spot, GK on goal line, all other 19 outfielders outside penalty box & arc
    placeAgentForSetPiece(scorer, atkX(isH, 0.838), 0.50, atkHeading);
    placeAgentForSetPiece(defAgents[0], atkX(isH, 0.962), 0.50, defHeading);

    const atkArcYs = [0.22, 0.28, 0.34, 0.40, 0.60, 0.66, 0.72, 0.78, 0.50];
    let atkSlot = 0;
    for (let k = 1; k < 11; k += 1) {
      if (k === scorer.slotIndex) continue;
      const ay = atkArcYs[atkSlot % atkArcYs.length];
      const ax = atkSlot === 8 ? atkX(isH, 0.72) : atkX(isH, 0.775 - (atkSlot % 2) * 0.018);
      placeAgentForSetPiece(atkAgents[k], ax, ay, atkHeading);
      atkSlot += 1;
    }

    const defArcYs = [0.20, 0.26, 0.32, 0.38, 0.44, 0.56, 0.62, 0.68, 0.74, 0.80];
    for (let k = 1; k < 11; k += 1) {
      const dy = defArcYs[(k - 1) % defArcYs.length];
      // Outside the penalty box (box starts at 0.845) and outside the D-arc (arc edge ~0.79)
      const dx = Math.abs(dy - 0.5) < 0.14 ? atkX(isH, 0.765) : atkX(isH, 0.805);
      placeAgentForSetPiece(defAgents[k], dx, dy, defHeading);
    }
    return;
  }

  if (dirCue.pattern === 'corner_kick') {
    // Corner taker behind the flag on the apron (v12.38: outside both lines, ready for his diagonal
    // run-up to the ball on the arc); attackers & defenders packed in penalty box!
    const takerStart = resolveCornerKickerStart(isH, spot.y < 0.5);
    placeAgentForSetPiece(
      assister,
      takerStart.x,
      takerStart.y,
      Math.atan2(0.5 - takerStart.y, atkX(isH, 0.88) - spot.x),
      true,
    );
    placeAgentForSetPiece(defAgents[0], atkX(isH, 0.962), 0.50 + fl * 0.03, defHeading);
    // Scorer starts slightly off target spot to make an explosive attacking run onto the cross
    placeAgentForSetPiece(
      scorer,
      atkX(isH, 0.845),
      clamp(dirCue.targetY - fl * 0.07, 0.28, 0.72),
      atkHeading,
    );

    const boxAtkSpots: SimVec2[] = [
      { x: atkX(isH, 0.915), y: 0.42 },
      { x: atkX(isH, 0.915), y: 0.58 },
      { x: atkX(isH, 0.875), y: 0.36 },
      { x: atkX(isH, 0.875), y: 0.64 },
      { x: atkX(isH, 0.795), y: 0.44 },
      { x: atkX(isH, 0.795), y: 0.56 },
      { x: atkX(isH, 0.60), y: 0.40 },
      { x: atkX(isH, 0.58), y: 0.60 },
    ];
    // v12.42 three of them queue in a train by the penalty spot, then split three ways on the run-up
    const nearY = spot.y < 0.5 ? 0.455 : 0.545;
    const farY = 1 - nearY;
    const trainZones: SimVec2[] = [
      { x: atkX(isH, 0.94), y: nearY },
      { x: atkX(isH, 0.892), y: 0.5 },
      { x: atkX(isH, 0.935), y: farY },
    ];
    const trainStarts: SimVec2[] = [
      { x: atkX(isH, 0.848), y: spot.y < 0.5 ? 0.559 : 0.441 },
      { x: atkX(isH, 0.862), y: spot.y < 0.5 ? 0.552 : 0.448 },
      { x: atkX(isH, 0.876), y: spot.y < 0.5 ? 0.545 : 0.455 },
    ];
    const scorerGoal = { x: atkX(isH, 0.9), y: dirCue.targetY };
    const train: { idx: number; x: number; y: number }[] = [];
    let aPtr = 0;
    for (let k = 1; k < 11; k += 1) {
      if (k === assister.slotIndex || k === scorer.slotIndex) continue;
      if (train.length < trainStarts.length) {
        const st = trainStarts[train.length];
        const z = trainZones[train.length];
        // keep clear of the scorer's own run (he owns the target zone)
        const zd = Math.hypot(z.x - scorerGoal.x, z.y - scorerGoal.y);
        const zy = zd < 0.05 ? clamp(z.y + (z.y >= scorerGoal.y ? 1 : -1) * 0.05, 0.36, 0.64) : z.y;
        placeAgentForSetPiece(atkAgents[k], st.x, st.y, atkHeading);
        train.push({ idx: k, x: z.x, y: zy });
        continue;
      }
      const p = boxAtkSpots[(aPtr + 3) % boxAtkSpots.length];
      placeAgentForSetPiece(atkAgents[k], p.x, p.y, atkHeading);
      aPtr += 1;
    }
    dirCue.cornerTrain = train;
    dirCue.cornerSwing = hashUnit(`${dirCue.key}:swing`) < 0.62 ? 1 : -1;
    // v12.47 the corner routine (presentation only: the Director's delivery and outcome are untouched)
    const atkDoctrine = isH ? state.homeDoctrine : state.awayDoctrine;
    const cornerPlan = planCornerTacticalRoutine({
      tactic: atkDoctrine.tactic,
      managerTraitId: atkDoctrine.managerTraitId,
      kickerCro: assister.profile.attrs.cro,
      kickerIq: resolveAgentFootballIq(assister.profile),
      bestTargetAer: scorer.profile.attrs.aer,
      setPieceFocus: atkDoctrine.setPieceFocus,
      edgeShooterSho: scorer.profile.attrs.sho,
      setPieceShift: atkDoctrine.styleShift?.setPiece ?? 0,
      roll: hashUnit(`${dirCue.key}:routine`),
      swingRoll: hashUnit(`${dirCue.key}:routine-swing`),
      quickRoll: 1,
    });
    const dirRoutine = cornerPlan.delivery === 'short' ? 'inswing_six_yard_crowd' : cornerPlan.routine;
    dirCue.cornerRoutine = dirRoutine;
    const dirRoutines = (state.stats.cornerRoutines ??= {});
    dirRoutines[dirRoutine] = (dirRoutines[dirRoutine] ?? 0) + 1;
    // screeners stand in front of the keeper, arms out
    let screensLeft = cornerPlan.delivery === 'short' ? 1 : cornerPlan.screens;
    for (let k = 1; k < 11 && screensLeft > 0; k += 1) {
      if (k === assister.slotIndex || k === scorer.slotIndex || train.some((t) => t.idx === k)) continue;
      const a = atkAgents[k];
      if (getAttackDepth(isH, a.x) < 0.84) continue;
      const sy = 0.5 + fl * (0.012 + (cornerPlan.screens - screensLeft) * 0.02);
      placeAgentForSetPiece(a, atkX(isH, 0.946), sy, atkHeading);
      setAgentPose(a, 'set_piece_screen_block', SET_PIECE_SETUP_SEC.corner_kick, 'none');
      screensLeft -= 1;
    }

    const boxDefSpots: SimVec2[] = [
      { x: atkX(isH, 0.945), y: 0.44 },
      { x: atkX(isH, 0.945), y: 0.56 },
      { x: atkX(isH, 0.905), y: 0.38 },
      { x: atkX(isH, 0.905), y: 0.50 },
      { x: atkX(isH, 0.905), y: 0.62 },
      { x: atkX(isH, 0.865), y: 0.34 },
      { x: atkX(isH, 0.865), y: 0.66 },
      { x: atkX(isH, 0.825), y: 0.48 },
      { x: atkX(isH, 0.72), y: 0.38 },
      { x: atkX(isH, 0.68), y: 0.62 },
    ];
    for (let k = 1; k < 11; k += 1) {
      const p = boxDefSpots[(k - 1) % boxDefSpots.length];
      placeAgentForSetPiece(defAgents[k], p.x, p.y, defHeading);
    }
    return;
  }

  // Direct Free Kick: foul spot in attacking third, 4-man wall, GK offset to far post, box runners ready
  // v12.42 the taker places the ball and stands over it (he steps back during the setup)
  placeAgentForSetPiece(scorer, atkX(isH, getAttackDepth(isH, spot.x) - DIRECTOR_FK_PLACE_DEPTH), spot.y, atkHeading);
  placeAgentForSetPiece(
    defAgents[0],
    atkX(isH, 0.960),
    fl < 0 ? 0.54 : 0.46,
    defHeading,
  );

  // 4-man defensive wall (slots 4..7)
  // Wall 9.15m (0.09) in front of the actual foul spot
  const wallX = atkX(isH, Math.min(0.88, getAttackDepth(isH, spot.x) + 0.09));
  const wallY = lerp(spot.y, 0.5, 0.36);
  const wallIds = new Set([4, 5, 6, 7]);
  // v12.42 the wall is still forming at the cut: a step short and loose, the keeper lines it up
  [4, 5, 6, 7].forEach((wIdx, idx) => {
    placeAgentForSetPiece(
      defAgents[wIdx],
      wallX - (isH ? 1 : -1) * DIRECTOR_WALL_FORM_OFFSET,
      wallY + (idx - 1.5) * 0.03 * 1.35,
      defHeading,
    );
  });

  const defEdgeSpots: SimVec2[] = [
    { x: atkX(isH, 0.865), y: 0.32 },
    { x: atkX(isH, 0.865), y: 0.45 },
    { x: atkX(isH, 0.865), y: 0.58 },
    { x: atkX(isH, 0.865), y: 0.68 },
    { x: atkX(isH, 0.78), y: fl < 0 ? 0.68 : 0.32 },
    { x: atkX(isH, 0.72), y: 0.50 },
  ];
  let dPtr = 0;
  for (let k = 1; k < 11; k += 1) {
    if (wallIds.has(k)) continue;
    const p = defEdgeSpots[dPtr % defEdgeSpots.length];
    placeAgentForSetPiece(defAgents[k], p.x, p.y, defHeading);
    dPtr += 1;
  }

  const atkEdgeSpots: SimVec2[] = [
    { x: atkX(isH, 0.845), y: 0.34 },
    { x: atkX(isH, 0.845), y: 0.48 },
    { x: atkX(isH, 0.845), y: 0.62 },
    { x: atkX(isH, 0.81), y: 0.25 },
    { x: atkX(isH, 0.81), y: 0.75 },
    { x: atkX(isH, 0.72), y: fl < 0 ? 0.24 : 0.76 },
    { x: atkX(isH, 0.64), y: 0.42 },
    { x: atkX(isH, 0.58), y: 0.58 },
    { x: atkX(isH, 0.52), y: 0.48 },
  ];
  let aPtr = 0;
  for (let k = 1; k < 11; k += 1) {
    if (k === scorer.slotIndex) continue;
    const p = atkEdgeSpots[aPtr % atkEdgeSpots.length];
    placeAgentForSetPiece(atkAgents[k], p.x, p.y, atkHeading);
    aPtr += 1;
  }
}

/**
 * Initiates a DirectorCueState cleanly ahead of an upcoming matchEngine highlight event.
 * Set-pieces transition cleanly into whistle-staged formations; open play & counters
 * genuinely advance into realistic shooting range before any shot can fire!
 */
/** The highlight pattern a cue will play (deterministic: explicit pattern or seeded fallback). */
function resolveCuePattern(state: PitchSimState, ev: MatchEvent): HighlightPatternId {
  const isHomeAttack =
    ev.type === 'save' ? ev.teamId !== state.homeTeamId : ev.teamId === state.homeTeamId;
  const seedNum = ev.minute * 31 + (isHomeAttack ? 7 : 19) + ev.description.length;
  return ev.highlightPattern ?? ALL_PATTERNS[seedNum % ALL_PATTERNS.length];
}

function isSetPiecePattern(pattern: HighlightPatternId): boolean {
  return pattern === 'corner_kick' || pattern === 'direct_free_kick' || pattern === 'penalty_kick';
}

/** v12.32: set pieces start a little earlier - they are first earned on the pitch (earn_set_piece). */
export function resolveCueLeadMinutes(state: PitchSimState, ev: MatchEvent): number {
  return (
    DIRECTOR_LEAD_MINUTES +
    (isSetPiecePattern(resolveCuePattern(state, ev)) ? DIRECTOR_SET_PIECE_EXTRA_LEAD_MINUTES : 0)
  );
}

function isDirectorRelevantEvent(state: PitchSimState, key: string, ev: MatchEvent): boolean {
  return (
    !state.handledEventKeys.has(key) &&
    (ev.type === 'goal' || ev.type === 'save' || ev.type === 'chance' || ev.type === 'var_offside') &&
    ev.minute >= state.startMinute &&
    ev.minute <= state.endMinute
  );
}

/**
 * v12.48 a highlight that should already be running (its minute is close) but is held back. `maxLate`
 * bounds how late it may be and still count (the held-back clock is slowed only inside that window).
 */
function isDirectorCueOverdue(state: PitchSimState, maxLate = Infinity): boolean {
  return state.scheduledEvents.some(
    ({ key, event }) =>
      isDirectorRelevantEvent(state, key, event) &&
      state.matchMinuteFloat >= event.minute - DIRECTOR_CUE_OVERDUE_MINUTES &&
      state.matchMinuteFloat < event.minute + maxLate,
  );
}

/** A highlight is due within ~0.7 match minutes: restarts are taken quickly so it starts on time. */
function isDirectorCueImminent(state: PitchSimState): boolean {
  return state.scheduledEvents.some(
    ({ key, event }) =>
      isDirectorRelevantEvent(state, key, event) &&
      state.matchMinuteFloat >= event.minute - resolveCueLeadMinutes(state, event) - 0.7,
  );
}

function activateDirectorCue(
  state: PitchSimState,
  entry: { key: string; event: MatchEvent },
) {
  const ev = entry.event;
  const isHomeAttack =
    ev.type === 'save'
      ? ev.teamId !== state.homeTeamId
      : ev.teamId === state.homeTeamId;
  const seedNum =
    ev.minute * 31 + (isHomeAttack ? 7 : 19) + ev.description.length;

  const pattern: HighlightPatternId = resolveCuePattern(state, ev);
  const attackRoute = resolveRouteForEvent(ev);

  let outcome: HighlightOutcomeType;
  if (ev.highlightOutcome) outcome = ev.highlightOutcome;
  else if (ev.type === 'var_offside') outcome = 'var_offside';
  else if (ev.type === 'goal') outcome = 'goal';
  else if (ev.type === 'save') outcome = 'save';
  else {
    const r = seedNum % 3;
    outcome = r === 0 ? 'woodwork' : r === 1 ? 'blocked' : 'near_miss';
  }

  const atkAgents = isHomeAttack ? state.homeAgents : state.awayAgents;
  const defAgents = isHomeAttack ? state.awayAgents : state.homeAgents;
  const atkDoctrine = isHomeAttack ? state.homeDoctrine : state.awayDoctrine;
  const takers = atkDoctrine.setPieceTakers;

  // On `save` events, matchEngine stores defending GK's id in `scorerId` and attacker's name in `scorerName`!
  const eventScorerId = ev.type === 'save' ? undefined : ev.scorerId;
  let preferredScorerId = eventScorerId;
  if (!preferredScorerId) {
    if (pattern === 'penalty_kick' && takers?.penaltyPlayerId) {
      preferredScorerId = takers.penaltyPlayerId;
    } else if (pattern === 'direct_free_kick' && takers?.directFkPlayerId) {
      preferredScorerId = takers.directFkPlayerId;
    }
  }
  const scorerIdx = findAgentSlotByIdentity(
    atkAgents,
    preferredScorerId,
    ev.scorerName,
    [8, 9, 10],
    nextSimRng(state),
    true,
  );

  let preferredAssistId = ev.assistId;
  if (pattern === 'corner_kick' && !preferredAssistId && takers?.cornerFkPlayerId) {
    preferredAssistId = takers.cornerFkPlayerId;
  }
  let assisterIdx = findAgentSlotByIdentity(
    atkAgents,
    preferredAssistId,
    ev.assistName,
    [5, 6, 7, 8],
    nextSimRng(state),
    true,
  );
  if (assisterIdx === scorerIdx) {
    assisterIdx = scorerIdx === 9 ? 7 : 6;
    if (atkAgents[assisterIdx]?.sentOff) assisterIdx = nextAvailableSlot(atkAgents, assisterIdx, scorerIdx);
  }
  const defenderIdx = findAgentSlotByIdentity(
    defAgents,
    undefined,
    ev.contestDefenderName,
    [2, 3],
    nextSimRng(state),
    true,
  );

  // Choose flank side coherently with current ball Y so movement is natural
  const flankSide: 1 | -1 = state.ball.y < 0.5 ? -1 : 1;
  const shotAngle: ShotAngleType =
    ev.shotAngle ??
    (pattern === 'cut_inside_curler'
      ? 'far_post'
      : flankSide < 0
        ? 'acute_left'
        : 'acute_right');
  const pkDirection: 'left' | 'center' | 'right' =
    ev.pkDirection ??
    (seedNum % 3 === 0 ? 'left' : seedNum % 3 === 1 ? 'right' : 'center');
  const reboundOrigin: 'save' | 'woodwork' | 'blocked' =
    ev.reboundOrigin ??
    (seedNum % 3 === 0 ? 'save' : seedNum % 3 === 1 ? 'woodwork' : 'blocked');

  let targetY = 0.5;
  if (outcome === 'woodwork') {
    targetY = flankSide < 0 ? 0.405 : 0.595;
  } else if (pattern === 'penalty_kick') {
    targetY =
      pkDirection === 'left' ? 0.422 : pkDirection === 'right' ? 0.578 : 0.5;
  } else if (shotAngle === 'far_post') {
    targetY = flankSide < 0 ? 0.575 : 0.425;
  } else if (shotAngle === 'near_post') {
    targetY = flankSide < 0 ? 0.43 : 0.57;
  } else if (shotAngle === 'acute_left') {
    targetY = 0.44 + (seedNum % 3) * 0.014;
  } else if (shotAngle === 'acute_right') {
    targetY = 0.56 - (seedNum % 3) * 0.014;
  } else {
    targetY = 0.45 + ((seedNum % 5) / 4) * 0.1;
  }

  const isSetPiece =
    pattern === 'corner_kick' ||
    pattern === 'direct_free_kick' ||
    pattern === 'penalty_kick';

  let setPieceSpot: SimVec2 | null = null;
  if (pattern === 'penalty_kick') {
    setPieceSpot = { x: atkX(isHomeAttack, 0.885), y: 0.50 };
  } else if (pattern === 'corner_kick') {
    // v12.38: on the arc at the flag
    setPieceSpot = resolveCornerArcSpot(isHomeAttack, flankSide < 0);
  } else if (pattern === 'direct_free_kick') {
    setPieceSpot = {
      x: atkX(isHomeAttack, 0.745),
      y: flankSide < 0 ? 0.36 : 0.64,
    };
  }

  const minShotDepth = getMinShotDepthForCue(pattern, attackRoute);
  const scrambleRoll = nextSimRng(state);
  let scrambleMode: DirectorScrambleMode = 'none';
  if (pattern === 'rebound_finish') {
    scrambleMode =
      reboundOrigin === 'blocked' || scrambleRoll < 0.55
        ? 'goalmouth_scramble'
        : 'rebound';
  } else if (
    pattern === 'corner_kick' &&
    outcome !== 'var_offside' &&
    scrambleRoll < 0.36
  ) {
    scrambleMode = 'goalmouth_scramble';
  } else if (
    (pattern === 'cutback_finish' ||
      pattern === 'wing_cross_header' ||
      attackRoute === 'tiki_taka_triangle') &&
    outcome !== 'var_offside' &&
    scrambleRoll < 0.45
  ) {
    scrambleMode = 'tap_in';
  }
  const scrambleDuration =
    scrambleMode === 'goalmouth_scramble'
      ? 0.44 + nextSimRng(state) * 0.12
      : scrambleMode === 'rebound'
        ? 0.34 + nextSimRng(state) * 0.10
        : 0;

  state.thirdMan = null;
  state.activeDuel = null;
  state.activeSkillMove = null;
  state.handledEventKeys.add(entry.key);

  const oppHasBall =
    !isSetPiece &&
    state.ball.ownerTeamIsHome === !isHomeAttack &&
    state.ball.ownerIdx !== null;
  let initialRecoverIdx: number | null = null;
  if (oppHasBall) {
    const atkRoster = isHomeAttack ? state.homeAgents : state.awayAgents;
    let bestD = 999;
    for (let i = 1; i < atkRoster.length; i += 1) {
      const d = Math.hypot(atkRoster[i].x - state.ball.x, atkRoster[i].y - state.ball.y);
      if (d < bestD) {
        bestD = d;
        initialRecoverIdx = i;
      }
    }
  }

  // v12.32 earn_set_piece: who wins it (attacker nearest the zone) and who concedes it
  const earnJitter = nextSimRng(state);
  const earnZone = resolveEarnZoneFor(pattern, isHomeAttack, flankSide, setPieceSpot);
  // The man already on the ball wins it when he is close enough to the zone (no pass detour)
  const liveCarrierIdx =
    state.ball.ownerTeamIsHome === isHomeAttack && state.ball.ownerIdx !== null && state.ball.ownerIdx > 0
      ? state.ball.ownerIdx
      : -1;
  const liveCarrier = liveCarrierIdx > 0 ? atkAgents[liveCarrierIdx] : null;
  const carrierFitsEarn =
    liveCarrier !== null &&
    (pattern === 'corner_kick'
      ? getAttackDepth(isHomeAttack, liveCarrier.x) >= CORNER_EARN_CARRIER_MIN_DEPTH &&
        Math.hypot(liveCarrier.x - state.ball.x, liveCarrier.y - state.ball.y) <= 0.04
      : Math.hypot(liveCarrier.x - earnZone.x, liveCarrier.y - earnZone.y) <= 0.26);
  const earnActorIdx = carrierFitsEarn
    ? liveCarrierIdx
    : findClosestAgentIdxToPoint(atkAgents, earnZone.x, earnZone.y, false);
  const earnActorRef = atkAgents[earnActorIdx];
  // The defender who concedes it is the one between that attacker and the zone
  const earnFoulerIdx = findClosestAgentIdxToPoint(
    defAgents,
    (earnActorRef.x + earnZone.x) * 0.5,
    (earnActorRef.y + earnZone.y) * 0.5,
    false,
  );
  // Window sized to the run he really has to make (1.2-2.1s): ball-in + drive to a spot where the
  // offence is credible, then ~0.55s for the challenge and the whistle, plus slack for the contact
  const earnActorDepth = getAttackDepth(isHomeAttack, earnActorRef.x);
  const earnTravel =
    pattern === 'corner_kick'
      ? Math.max(0, CORNER_EARN_MIN_ACTOR_DEPTH + 0.03 - earnActorDepth)
      : pattern === 'penalty_kick'
        ? Math.max(0, 1 - PENALTY_BOX_DEPTH + 0.02 - earnActorDepth) +
          Math.max(0, Math.abs(earnActorRef.y - 0.5) - (PENALTY_BOX_HALF_WIDTH - 0.03))
        : Math.max(0, Math.hypot(earnActorRef.x - earnZone.x, earnActorRef.y - earnZone.y) - 0.07);
  const earnRunSpeed = Math.max(0.08, earnActorRef.profile.baseMaxSpeed) * 1.22 * 0.85;
  const earnBallIn = carrierFitsEarn ? 0 : 0.45;
  const earnDuration = clamp(
    earnBallIn + earnTravel / earnRunSpeed + 0.55 + EARN_SET_PIECE_SLACK_SEC + earnJitter * 0.15,
    EARN_SET_PIECE_MIN_SEC,
    EARN_SET_PIECE_MAX_SEC,
  );

  const cue: DirectorCueState = {
    key: entry.key,
    event: ev,
    isHomeAttack,
    pattern,
    attackRoute,
    outcome,
    scorerIdx,
    assisterIdx,
    defenderIdx,
    flankSide,
    shotAngle,
    pkDirection,
    reboundOrigin,
    targetY,
    stage: isSetPiece ? 'earn_set_piece' : 'approach',
    stageTimer: 0,
    stageDuration: isSetPiece
      ? earnDuration
      : oppHasBall
        ? attackRoute === 'solo_dribble'
          ? 2.05
          : 1.55
        : attackRoute === 'solo_dribble'
          ? 1.75
          : 1.15,
    shotOrigin: setPieceSpot ?? { x: atkX(isHomeAttack, 0.84), y: targetY },
    shotControl: { x: atkX(isHomeAttack, 0.90), y: targetY },
    shotEnd: { x: atkX(isHomeAttack, 0.985), y: targetY },
    revealed: false,
    varOffsideLineX: atkX(isHomeAttack, 0.83),
    routeSubStep: 0,
    reboundTriggered: false,
    scrambleMode,
    scrambleTimer: 0,
    scrambleDuration,
    setPieceSpot,
    minShotDepth,
    staged: false,
    shotStyle: null,
    soloPhase: attackRoute === 'solo_dribble' ? 'engage_duel' : undefined,
    soloSkillId: null,
    soloOrigin: undefined,
    soloWaypoint: undefined,
    soloDuelTimer: 0,
    approachPhase: isSetPiece
      ? undefined
      : oppHasBall
        ? 'recover'
        : 'pass_to_actor',
    approachRecoverIdx: initialRecoverIdx ?? undefined,
    approachRecoverTimer: 0,
    approachRecoverDuration: 0.56,
    approachPassSent: false,
    earnPhase: isSetPiece ? 'build' : undefined,
    earnActorIdx: isSetPiece ? earnActorIdx : undefined,
    earnFoulerIdx: isSetPiece ? earnFoulerIdx : undefined,
    earnDuration: isSetPiece ? earnDuration : undefined,
  };

  state.director = cue;

  state.tacticalLabel = isSetPiece
    ? '세트피스'
    : scrambleMode === 'goalmouth_scramble'
      ? '문전 혼전'
      : scrambleMode === 'rebound'
        ? '세컨찬스'
        : attackRoute === 'low_block_counter' || attackRoute === 'gegenpress_steal'
          ? '역습 전환'
          : attackRoute === 'tiki_taka_triangle'
            ? '삼자 연계'
            : attackRoute === 'u_buildup_switch' || attackRoute === 'early_cross'
              ? '측면 전환'
              : '하프스페이스 침투';
  state.tacticalLabelTeamIsHome = isHomeAttack;
}

/**
 * Steps the Director state machine seamlessly alongside Steering physics & ball flight.
 * Enforces authentic set-piece staging, genuine counterattack runs, and strict shooting range!
 */
/** Where a set piece is won: corner -> byline on the flank, penalty -> inside the box, FK -> the FK mark. */
function resolveEarnZoneFor(
  pattern: HighlightPatternId,
  isH: boolean,
  fl: number,
  setPieceSpot: SimVec2 | null | undefined,
): SimVec2 {
  if (pattern === 'corner_kick') return { x: atkX(isH, 0.915), y: fl < 0 ? 0.12 : 0.88 };
  if (pattern === 'penalty_kick') return { x: atkX(isH, 0.865), y: clamp(0.5 + fl * 0.07, 0.4, 0.6) };
  return setPieceSpot
    ? { x: setPieceSpot.x, y: setPieceSpot.y }
    : { x: atkX(isH, 0.745), y: fl < 0 ? 0.36 : 0.64 };
}

/**
 * v12.33: a penalty is only given for a foul on an attacker inside the box.
 * v12.54 the shared Law 1 box with a clear step inside its lines (was its own 0.85 / 0.26 box).
 */
export function isInsidePenaltyBoxForFoul(attackDepth: number, y: number): boolean {
  return isInsidePenaltyBoxForPenalty(attackDepth, y);
}

/** v12.33: the direct free kick is taken where the foul really was (clamped to a shooting band). */
export function resolveDirectFreeKickSpot(isHomeAttack: boolean, x: number, y: number): SimVec2 | null {
  const depth = getAttackDepth(isHomeAttack, x);
  if (depth < 0.66 || depth > 0.81) return null;
  return { x: atkX(isHomeAttack, clamp(depth, 0.67, 0.8)), y: clamp(y, 0.2, 0.8) };
}

function isEarnZoneReached(dirCue: DirectorCueState, actor: PlayerAgentState, zone: SimVec2): boolean {
  const depth = getAttackDepth(dirCue.isHomeAttack, actor.x);
  if (dirCue.pattern === 'corner_kick') return depth >= 0.895 && Math.abs(actor.y - 0.5) >= 0.28;
  if (dirCue.pattern === 'penalty_kick') return isInsidePenaltyBoxForFoul(depth, actor.y);
  return Math.hypot(actor.x - zone.x, actor.y - zone.y) <= 0.014;
}

/** v12.42 whistle hold before a Director set piece is staged (0.85-1.05s). */
export function resolveSetPieceWhistleSec(pattern: HighlightPatternId): number {
  return pattern === 'corner_kick'
    ? SET_PIECE_WHISTLE_SEC.corner_kick
    : pattern === 'penalty_kick'
      ? SET_PIECE_WHISTLE_SEC.penalty_kick
      : SET_PIECE_WHISTLE_SEC.direct_free_kick;
}

/** v12.42 set_piece_setup hold: the wall and the box settle (2.05-2.35s). */
export function resolveSetPieceSetupSec(pattern: HighlightPatternId): number {
  return pattern === 'corner_kick'
    ? SET_PIECE_SETUP_SEC.corner_kick
    : pattern === 'penalty_kick'
      ? SET_PIECE_SETUP_SEC.penalty_kick
      : SET_PIECE_SETUP_SEC.direct_free_kick;
}

/**
 * v12.48 render-only fade (0..1) of the goal -> kick-off broadcast cut: dark on the cut itself (the
 * frame where both sides are put back in their halves), clear at both ends.
 */
export function resolveSceneCutAlpha(cut: PitchSimState['sceneCut']): number {
  if (!cut || cut.duration <= 0) return 0;
  const t = clamp(cut.timer / cut.duration, 0, 1);
  return clamp((1 - Math.abs(2 * t - 1)) * 1.7, 0, 1);
}

/**
 * v12.37 render-only dissolve pulse (0..1) around the earn_set_piece -> set_piece_setup cut: it rises over
 * the last half of SET_PIECE_DISSOLVE_SEC before the cut and fades over the first half after it. Pure
 * read of the cue; the renderer draws it, the simulation never looks at it.
 */
export function resolveSetPieceDissolveAlpha(
  dirCue: Pick<
    DirectorCueState,
    'stage' | 'stageTimer' | 'earnPhase' | 'earnWhistleAt' | 'earnWhistleDur'
  > | null,
): number {
  if (!dirCue) return 0;
  const half = SET_PIECE_DISSOLVE_SEC * 0.5;
  if (dirCue.stage === 'earn_set_piece' && dirCue.earnPhase === 'whistle') {
    const cutAt = Math.max(
      (dirCue.earnWhistleAt ?? 0) + (dirCue.earnWhistleDur ?? SET_PIECE_WHISTLE_MIN_SEC),
      EARN_SET_PIECE_MIN_SEC,
    );
    const left = cutAt - dirCue.stageTimer;
    return left <= half ? clamp(1 - left / half, 0, 1) : 0;
  }
  if (dirCue.stage === 'set_piece_setup' && dirCue.stageTimer < half) {
    return clamp(1 - dirCue.stageTimer / half, 0, 1);
  }
  return 0;
}

function beginEarnWhistle(state: PitchSimState, dirCue: DirectorCueState, earnedOnPitch: boolean) {
  dirCue.earnPhase = 'whistle';
  dirCue.earnWhistleAt = dirCue.stageTimer;
  dirCue.earnWhistleDur = resolveSetPieceWhistleSec(dirCue.pattern);
  if (earnedOnPitch) state.stats.earnedSetPieces += 1;
  else if (dirCue.pattern === 'corner_kick') {
    state.stats.phantomCornerWhistles = (state.stats.phantomCornerWhistles ?? 0) + 1;
  }
  // v12.50 a foul given on the pitch names its offence on the ribbon (handball, trip, ...)
  const fh = state.foulSpotHighlight;
  const named = earnedOnPitch && fh != null && fh.ttl > 0 && dirCue.pattern !== 'corner_kick';
  // One ribbon + the referee's whistle beat (no floating text over the players)
  showBroadcastBanner(
    state,
    dirCue.pattern === 'corner_kick'
      ? 'corner_kick'
      : dirCue.pattern === 'penalty_kick'
        ? 'penalty_kick'
        : 'free_kick',
    dirCue.isHomeAttack,
    named && fh ? { subtitle: FOUL_STYLE_LABELS[fh.style] } : {},
  );
}

/** v12.38 what the corner-earning actor strikes from his spot: a cross from wide, else a shot. */
export function resolveCornerEarnStrike(
  attackIsHome: boolean,
  actor: SimVec2,
): { kind: 'cross' | 'shot'; target: SimVec2 } {
  if (Math.abs(actor.y - 0.5) >= CORNER_EARN_CROSS_MIN_WIDTH) {
    return { kind: 'cross', target: { x: atkX(attackIsHome, 0.9), y: actor.y < 0.5 ? 0.45 : 0.55 } };
  }
  return {
    kind: 'shot',
    target: { x: atkX(attackIsHome, 1.0), y: clamp(actor.y + (actor.y < 0.5 ? 0.03 : -0.03), 0.45, 0.55) },
  };
}

/**
 * v12.38 is `blocker` set to block a strike from `ball` toward `target`: within
 * CORNER_DEFLECT_BLOCK_RADIUS of the ball, in front of it and on the line of the strike.
 */
export function isCornerBlockSet(ball: SimVec2, target: SimVec2, blocker: SimVec2): boolean {
  const sd = Math.max(1e-6, Math.hypot(target.x - ball.x, target.y - ball.y));
  const ux = (target.x - ball.x) / sd;
  const uy = (target.y - ball.y) / sd;
  const bx = blocker.x - ball.x;
  const by = blocker.y - ball.y;
  const along = bx * ux + by * uy;
  const offLine = Math.abs(-bx * uy + by * ux);
  return (
    Math.hypot(bx, by) <= CORNER_DEFLECT_BLOCK_RADIUS &&
    along > 0.008 &&
    offLine <= CORNER_DEFLECT_CONTACT_RADIUS * 0.8
  );
}

/**
 * v12.38 corner earn, build: the actor drives to the byline end; the defender (or the keeper, for a
 * central strike) sets himself right in front of him on the line of the cross / shot. Once the
 * actor is deep enough (CORNER_EARN_MIN_ACTOR_DEPTH) with the block set, he really strikes it.
 */
function stepCornerEarnBuild(
  state: PitchSimState,
  dirCue: DirectorCueState,
  actor: PlayerAgentState,
  fouler: PlayerAgentState,
  actorHasBall: boolean,
  reached: boolean,
  earnDur: number,
  dt: number,
): void {
  const isH = dirCue.isHomeAttack;
  const defAgents = isH ? state.awayAgents : state.homeAgents;
  const defDoctrine = isH ? state.awayDoctrine : state.homeDoctrine;
  const ball = state.ball;
  const strike = resolveCornerEarnStrike(isH, actor);
  const sd = Math.max(1e-6, Math.hypot(strike.target.x - ball.x, strike.target.y - ball.y));
  const setPoint: SimVec2 = {
    x: ball.x + ((strike.target.x - ball.x) / sd) * CORNER_BLOCKER_SET_DIST,
    y: ball.y + ((strike.target.y - ball.y) / sd) * CORNER_BLOCKER_SET_DIST,
  };
  // The defender best placed to get in front of it (the keeper only for a strike at his goal)
  let blocker = fouler;
  let bestD = Math.hypot(fouler.x - setPoint.x, fouler.y - setPoint.y);
  for (let i = 0; i < defAgents.length; i += 1) {
    const a = defAgents[i];
    if (i === fouler.slotIndex) continue;
    if (i === 0 && strike.kind !== 'shot') continue;
    const d = Math.hypot(a.x - setPoint.x, a.y - setPoint.y);
    if (d + 0.03 < bestD) {
      bestD = d;
      blocker = a;
    }
  }
  dirCue.earnFoulerIdx = blocker.slotIndex;
  applyAgentSteering({
    agent: blocker,
    targetX: setPoint.x,
    targetY: setPoint.y,
    sprintDemand: 1.0,
    teammates: defAgents,
    jockeyBallPos: { x: ball.x, y: ball.y },
    doctrine: defDoctrine,
    dt,
    skipSeparation: true,
    speedBoost: 1.12,
    isDefendingTeam: true,
    isJockeying: true,
  });

  const actorDepth = getAttackDepth(isH, actor.x);
  const atFeet =
    actorHasBall && bodyGapM(actor, ball.x, ball.y) <= FOOT_REACH_M;
  const late = dirCue.stageTimer >= earnDur - 0.55;
  const timeToStrike = reached || actorDepth >= 0.9 || late;
  // Late in the move he hits it at the man already squared up in front of him (still a real cross /
  // shot line: within ~53 degrees of the planned one)
  let aim = strike.target;
  if (late && !isCornerBlockSet(ball, aim, blocker)) {
    const bd = Math.hypot(blocker.x - ball.x, blocker.y - ball.y);
    const cosToStrike =
      ((blocker.x - ball.x) * (strike.target.x - ball.x) + (blocker.y - ball.y) * (strike.target.y - ball.y)) /
      Math.max(1e-6, bd * sd);
    if (bd > 0.012 && bd <= CORNER_DEFLECT_BLOCK_RADIUS && cosToStrike >= 0.6) {
      aim = {
        x: clamp(ball.x + ((blocker.x - ball.x) / bd) * sd, 0.02, 0.98),
        y: clamp(ball.y + ((blocker.y - ball.y) / bd) * sd, 0.04, 0.96),
      };
    }
  }
  if (
    atFeet &&
    ball.z < 0.1 &&
    actorDepth >= CORNER_EARN_MIN_ACTOR_DEPTH &&
    timeToStrike &&
    isCornerBlockSet(ball, aim, blocker)
  ) {
    // The real strike from his foot (kick pose + touch come with the launch)
    launchBallFlight({
      state,
      flightType: strike.kind === 'cross' ? 'cross' : 'ground_pass',
      fromX: ball.x,
      fromY: ball.y,
      toX: aim.x,
      toY: aim.y,
      targetTeamIsHome: null,
      targetIdx: null,
      passerIsHome: isH,
      passerIdx: actor.slotIndex,
      speedOverride: strike.kind === 'cross' ? 0.5 : 0.56,
      maxArcZ: strike.kind === 'cross' ? 0.14 : undefined,
    });
    dirCue.earnPhase = 'outcome';
    dirCue.earnOutcomeAt = dirCue.stageTimer;
    // sub-marker while earning: 1 = struck, 2 = deflected off the blocker
    dirCue.routeSubStep = 1;
    return;
  }

  // v12.39: a winger still driving at the byline with the ball gets a short grace to strike it
  const drivingGrace =
    actorHasBall && actorDepth >= CORNER_EARN_DRIVE_GRACE_MIN_DEPTH ? CORNER_EARN_DRIVE_GRACE_SEC : 0;
  if (
    dirCue.stageTimer >=
    earnDur - 0.25 + EARN_SET_PIECE_ADVANTAGE_SEC + CORNER_EARN_BUILD_EXTRA_SEC + drivingGrace
  ) {
    // v12.56 the strike never came (he was still winning the ball / getting to the byline): no corner
    // from nowhere - the move goes back to open play and is staged again from a later ball
    if ((state.directorCueReleases?.[dirCue.key] ?? 0) < DIRECTOR_MAX_RELEASES_PER_CUE) {
      releaseDirectorCueForRestart(state, dirCue);
      return;
    }
    // Referee had already blown for an earlier offence (rare: only after advantage ran out)
    beginEarnWhistle(state, dirCue, false);
  }
}

/**
 * v12.38 corner earn, outcome: the blocker throws his body into the line of the strike; when the ball
 * meets him (CORNER_DEFLECT_CONTACT_RADIUS, below CORNER_DEFLECT_MAX_Z) it comes off him over his
 * own end line, wide of the posts (last touch: the defender -> a corner).
 */
function stepCornerEarnDeflection(state: PitchSimState, dirCue: DirectorCueState, dt: number): void {
  const isH = dirCue.isHomeAttack;
  const defAgents = isH ? state.awayAgents : state.homeAgents;
  const defDoctrine = isH ? state.awayDoctrine : state.homeDoctrine;
  const blocker = defAgents[dirCue.earnFoulerIdx ?? dirCue.defenderIdx];
  const ball = state.ball;
  if (!blocker || ball.ownerIdx !== null) return;
  const gap = Math.hypot(ball.x - blocker.x, ball.y - blocker.y);
  if (gap <= CORNER_DEFLECT_CONTACT_RADIUS && ball.z <= CORNER_DEFLECT_MAX_Z) {
    setAgentPose(
      blocker,
      blocker.slotIndex === 0 ? 'gk_dive' : ball.z > 0.12 ? 'header_jump' : 'slide_tackle',
      0.32,
      'duel_spark',
    );
    state.impactRing = { x: ball.x, y: ball.y, alpha: 1, color: '#fbbf24' };
    const sideSign = ball.y < 0.5 ? -1 : 1;
    let outY = clamp(ball.y + sideSign * 0.05, 0.05, 0.95);
    if (outY > GOAL_MOUTH_MIN_Y - 0.03 && outY < GOAL_MOUTH_MAX_Y + 0.03) {
      outY = sideSign < 0 ? GOAL_MOUTH_MIN_Y - 0.05 : GOAL_MOUTH_MAX_Y + 0.05;
    }
    ball.passTargetTeamIsHome = null;
    ball.passTargetIdx = null;
    ball.receptionWindow = 0;
    launchBallFlight({
      state,
      flightType: 'ground_pass',
      fromX: ball.x,
      fromY: ball.y,
      toX: atkX(isH, 1.012),
      toY: outY,
      targetTeamIsHome: null,
      targetIdx: null,
      passerIsHome: !isH,
      passerIdx: blocker.slotIndex,
      speedOverride: 0.85,
      maxArcZ: 0.08,
      physicalBounce: true,
    });
    dirCue.routeSubStep = 2;
    return;
  }
  // Still coming: he throws himself at the line of it (bounded lunge, the body has to get there)
  const toward = moveTowardWithin(blocker, { x: ball.x, y: ball.y }, 0.03);
  applyAgentSteering({
    agent: blocker,
    targetX: toward.x,
    targetY: toward.y,
    sprintDemand: 1.0,
    teammates: defAgents,
    jockeyBallPos: { x: ball.x, y: ball.y },
    doctrine: defDoctrine,
    dt,
    skipSeparation: true,
    noArriveSlowdown: true,
    isDefendingTeam: true,
  });
  if (gap <= 0.08) applyBlockLunge(blocker, ball.x, ball.y, 0.12, dt);
}

/**
 * v12.32 earn_set_piece (1.1-1.7s): the set piece is won for real before the staging cut.
 * build   - the attacker gets the ball legitimately (tackle / pass from a team-mate at the ball) and
 *           drives into the zone while the defender jockeys, then commits into the ball;
 * outcome - corner only: the ball deflected off the defender really rolls over the byline;
 * whistle - referee's whistle + callout, then a 0.25s transition into the set-piece staging.
 */
function stepEarnSetPiece(state: PitchSimState, dirCue: DirectorCueState, dt: number) {
  const isH = dirCue.isHomeAttack;
  const atkAgents = isH ? state.homeAgents : state.awayAgents;
  const defAgents = isH ? state.awayAgents : state.homeAgents;
  const atkDoctrine = isH ? state.homeDoctrine : state.awayDoctrine;
  const defDoctrine = isH ? state.awayDoctrine : state.homeDoctrine;
  const actor = atkAgents[dirCue.earnActorIdx ?? dirCue.assisterIdx];
  let fouler = defAgents[dirCue.earnFoulerIdx ?? dirCue.defenderIdx];
  const zone = resolveEarnZoneFor(dirCue.pattern, isH, dirCue.flankSide, dirCue.setPieceSpot);
  const earnDur = dirCue.earnDuration ?? EARN_SET_PIECE_MIN_SEC;
  const ball = state.ball;
  const dir = isH ? 1 : -1;

  if (dirCue.earnPhase === 'whistle') {
    const whistleDur = dirCue.earnWhistleDur ?? resolveSetPieceWhistleSec(dirCue.pattern);
    if (
      dirCue.stageTimer >= (dirCue.earnWhistleAt ?? 0) + whistleDur &&
      dirCue.stageTimer >= EARN_SET_PIECE_MIN_SEC
    ) {
      dirCue.stage = 'set_piece_setup';
      dirCue.stageTimer = 0;
      dirCue.stageDuration = resolveSetPieceSetupSec(dirCue.pattern);
      if (dirCue.setPieceSpot) stageSetPieceFormation(state, dirCue, dirCue.setPieceSpot);
    }
    return;
  }

  if (dirCue.earnPhase === 'outcome') {
    // v12.38: the cross / shot is struck - it meets the blocker's body and comes off him
    if (dirCue.pattern === 'corner_kick' && dirCue.routeSubStep === 1) {
      stepCornerEarnDeflection(state, dirCue, dt);
    }
    // Deflected corner: the ball runs over the byline for real -> the corner is on THAT side
    if (isBallOutOfPlay(ball)) {
      const side: 1 | -1 = ball.y < 0.5 ? -1 : 1;
      dirCue.flankSide = side;
      dirCue.setPieceSpot = resolveCornerArcSpot(isH, side < 0);
      const offDefender = ball.lastTouchTeamIsHome === !isH;
      settleBallOutOfPlay(state);
      beginEarnWhistle(state, dirCue, offDefender);
    } else if (dirCue.stageTimer >= (dirCue.earnOutcomeAt ?? earnDur) + 1.2) {
      settleBallOutOfPlay(state);
      beginEarnWhistle(state, dirCue, false);
    }
    return;
  }

  // build
  if (!actor || !fouler) {
    beginEarnWhistle(state, dirCue, false);
    return;
  }
  const actorHasBall = ball.ownerTeamIsHome === isH && ball.ownerIdx === actor.slotIndex;
  // v12.54 a penalty is given only with the man AND the ball clearly inside the box: until then the
  // defender runs with him (no contact, no whistle) and the referee waits
  const isPk = dirCue.pattern === 'penalty_kick';
  const pkSpotOk =
    isPk &&
    isInsidePenaltyBoxForFoul(getAttackDepth(isH, actor.x), actor.y) &&
    isInsidePenaltyBoxForFoul(getAttackDepth(isH, ball.x), ball.y);
  if (pkSpotOk && dirCue.earnPkBoxAt === undefined) dirCue.earnPkBoxAt = dirCue.stageTimer;
  const reached = actorHasBall && (isPk ? pkSpotOk : isEarnZoneReached(dirCue, actor, zone));
  if (actorHasBall) {
    state.possessionIsHome = isH;
    // v12.38: at the byline end he checks his stride to pick out the cross / shot (the defender gets
    // in front of him), instead of charging on into the corner flag
    const lookingUp =
      dirCue.pattern === 'corner_kick' &&
      getAttackDepth(isH, actor.x) >= CORNER_EARN_MIN_ACTOR_DEPTH;
    // v12.39: nearing the byline he shortens his knock-ons (no full-pace touch over the line)
    const nearingByline =
      dirCue.pattern === 'corner_kick' &&
      getAttackDepth(isH, actor.x) >= CORNER_EARN_MIN_ACTOR_DEPTH - CORNER_EARN_SHORTEN_DEPTH;
    // v12.39: his last knock-on runs a stride ahead - looking up, he steps onto it, and once his foot
    // reaches it he takes a set touch that takes the pace off it for the cross (a real touch)
    const ballGapM = bodyGapM(actor, ball.x, ball.y);
    const stepOntoBall = lookingUp && ballGapM > 1.2;
    // v12.40: running down the flank he keeps it in - a knock-on drifting at the touchline is
    // hooked back infield instead of rolling out (the move would otherwise stall)
    const outward = Math.sign(ball.y - 0.5);
    if (
      ball.z < 0.05 &&
      Math.abs(ball.y - 0.5) > EARN_TOUCHLINE_KEEP_ABS_Y &&
      ball.vy * outward > 0
    ) {
      ball.vy = -ball.vy * 0.35;
    }
    if (
      lookingUp &&
      ballGapM <= FOOT_REACH_M &&
      ball.z < 0.03 &&
      ball.touchTimer >= 0.2 &&
      Math.hypot(ball.vx, ball.vy) > Math.hypot(actor.vx, actor.vy) * 0.8
    ) {
      ball.vx = actor.vx * CORNER_EARN_SET_TOUCH_KEEP;
      ball.vy = actor.vy * CORNER_EARN_SET_TOUCH_KEEP;
      ball.touchTimer = 0;
      recordBallTouch(ball, isH, actor.slotIndex);
    }
    applyAgentSteering({
      agent: actor,
      targetX: stepOntoBall ? ball.x : reached ? actor.x : zone.x,
      targetY: stepOntoBall ? ball.y : reached ? actor.y : zone.y,
      sprintDemand: lookingUp ? (stepOntoBall ? 0.42 : 0.3) : nearingByline ? 0.6 : 1.0,
      teammates: atkAgents,
      opponents: defAgents,
      jockeyBallPos: { x: ball.x, y: ball.y },
      doctrine: atkDoctrine,
      dt,
      skipSeparation: true,
      noArriveSlowdown: dirCue.pattern !== 'direct_free_kick' && !lookingUp,
      speedBoost: nearingByline ? 1.0 : 1.22,
      isCarrier: true,
    });
  } else if (ball.ownerTeamIsHome === !isH && ball.ownerIdx !== null) {
    // Opponent on the ball: nearest attacker wins it with a real tackle (no gift)
    const recIdx = findNearestOutfieldIdx(atkAgents, ball.x, ball.y);
    const rec = atkAgents[recIdx];
    dirCue.approachRecoverIdx = recIdx;
    applyAgentSteering({
      agent: rec,
      targetX: ball.x,
      targetY: ball.y,
      sprintDemand: 1.0,
      teammates: atkAgents,
      jockeyBallPos: { x: ball.x, y: ball.y },
      doctrine: atkDoctrine,
      dt,
      skipSeparation: true,
      noArriveSlowdown: true,
      speedBoost: 1.28,
    });
    if (recIdx !== actor.slotIndex) {
      // The man who will win the set piece keeps making his run meanwhile (never frozen)
      applyAgentSteering({
        agent: actor,
        targetX: clamp(zone.x - dir * 0.08, 0.04, 0.96),
        targetY: zone.y,
        sprintDemand: 0.8,
        teammates: atkAgents,
        doctrine: atkDoctrine,
        dt,
        skipSeparation: true,
      });
    }
    if (bodyGapM(rec, ball.x, ball.y) <= DIRECTOR_TACKLE_REACH_M) {
      setAgentPose(rec, 'slide_tackle', 0.24, 'duel_spark');
      dressTackleBody(state, rec, null, true);
      state.stats.directorRecoverTackles += 1;
      ball.ownerTeamIsHome = isH;
      ball.ownerIdx = recIdx;
      recordBallTouch(ball, isH, recIdx);
      ball.flightType = 'carry';
      // v12.40: the tackle stops the ball - the loser's dribbling pace no longer carries it over a line
      ball.vx *= DIRECTOR_RECOVER_TACKLE_BALL_KEEP;
      ball.vy *= DIRECTOR_RECOVER_TACKLE_BALL_KEEP;
      state.possessionIsHome = isH;
      rec.carrierPhase = 'carry_space';
    }
  } else {
    // Team-mate at the ball feeds the actor / actor meets the pass or loose ball
    ensureDirectorActorBallControl(state, isH, actor, atkAgents, atkDoctrine, dt);
  }

  if (dirCue.pattern === 'corner_kick') {
    stepCornerEarnBuild(state, dirCue, actor, fouler, actorHasBall, reached, earnDur, dt);
    return;
  }

  // Defender jockeys in front of the actor, then commits into the ball once he is in the zone
  // (late commit only where the offence is still credible for this set piece)
  const credibleSpot = isPk ? pkSpotOk : Math.hypot(actor.x - zone.x, actor.y - zone.y) <= 0.09;
  const commit =
    reached || (actorHasBall && credibleSpot && dirCue.stageTimer >= earnDur - 0.55);
  if (commit && Math.hypot(fouler.x - ball.x, fouler.y - ball.y) > 0.07) {
    // v12.33: the defender nearest the ball makes the challenge when the planned one is out of reach
    const nearIdx = findNearestOutfieldIdx(defAgents, ball.x, ball.y);
    const near = defAgents[nearIdx];
    if (
      near &&
      Math.hypot(near.x - ball.x, near.y - ball.y) + 0.03 < Math.hypot(fouler.x - ball.x, fouler.y - ball.y)
    ) {
      dirCue.earnFoulerIdx = nearIdx;
      fouler = near;
    }
  }
  // v12.54 outside the box a penalty defender shadows him goal-side and a half-step to the inside,
  // running with him at his pace (the run into the box is not stopped by a phantom tackle)
  const pkShadow = isPk && !pkSpotOk;
  const shadowLead = pkShadow ? EARN_PK_SHADOW_LEAD_SEC : 0;
  const shadowX = clamp(actor.x + actor.vx * shadowLead + dir * EARN_PK_SHADOW_GOAL_SIDE, 0.04, 0.96);
  const shadowY = clamp(
    actor.y + actor.vy * shadowLead + Math.sign(0.5 - actor.y) * EARN_PK_SHADOW_INSIDE,
    0.04,
    0.96,
  );
  applyAgentSteering({
    agent: fouler,
    targetX: commit ? ball.x : pkShadow ? shadowX : clamp(actor.x + dir * 0.055, 0.04, 0.96),
    targetY: commit ? ball.y : pkShadow ? shadowY : actor.y,
    sprintDemand: 1.0,
    teammates: defAgents,
    jockeyBallPos: { x: ball.x, y: ball.y },
    doctrine: defDoctrine,
    dt,
    skipSeparation: true,
    noArriveSlowdown: commit || pkShadow,
    speedBoost: commit ? 1.3 : 1.12,
    isDefendingTeam: true,
    isTackling: commit,
    pursuitVel: pkShadow ? { x: actor.vx, y: actor.vy } : null,
  });
  if (commit && Math.hypot(fouler.x - ball.x, fouler.y - ball.y) <= 0.1) {
    // Bounded lunge: the tackle has to physically arrive at the ball
    applyBlockLunge(fouler, ball.x, ball.y, 0.1, dt);
  }

  // v12.48 after the advantage beat the defender goes through the man (no whistle for thin air)
  // v12.54 ...a penalty defender only once the man and the ball are inside the box
  const forceDue = dirCue.stageTimer >= earnDur - 0.25 + EARN_SET_PIECE_ADVANTAGE_SEC;
  const forceChallenge = forceDue && (!isPk || pkSpotOk);
  if (forceChallenge) {
    applyBlockLunge(fouler, actor.x, actor.y, 0.1, dt);
  }
  // the challenge has to reach the man himself (a toe on a ball he knocked two strides ahead is no foul)
  const contact = Math.hypot(fouler.x - actor.x, fouler.y - actor.y) <= EARN_FOUL_CONTACT_RADIUS;
  if (((commit && actorHasBall && contact) || (forceChallenge && contact)) && (!isPk || pkSpotOk)) {
    // Foul: dead ball where it happened (penalty in the box / free kick on the mark)
    if (dirCue.pattern === 'direct_free_kick') {
      const fkSpot = resolveDirectFreeKickSpot(isH, actor.x, actor.y);
      if (fkSpot) dirCue.setPieceSpot = fkSpot;
    }
    // v12.47 the fouled attacker is tripped / pushed over in the challenge: the late lunge, the fall,
    // a crimson ring on the contact point and both men ringed while the whistle holds play
    applyFoulContactMotions(state, {
      fouler,
      victim: actor,
      victimIsHome: isH,
      style:
        // v12.50 about one penalty in five is a handball: the ball struck the defender's arm
        dirCue.pattern === 'penalty_kick' &&
        Math.hypot(fouler.x - ball.x, fouler.y - ball.y) <= EARN_HANDBALL_REACH &&
        cosmeticRoll(state, 0x5f21) < EARN_PENALTY_HANDBALL_SHARE
          ? 'handball'
          : resolveFoulStyle(state, fouler, dirCue.pattern !== 'penalty_kick', actor),
      spotX: ball.x,
      spotY: ball.y,
      // the set piece is staged right after: he is back up for it
      maxDownSec: EARN_FOUL_MAX_DOWN_SEC,
    });
    settleBallOutOfPlay(state);
    beginEarnWhistle(state, dirCue, true);
    return;
  }

  const plainWhistleAt = earnDur - 0.25 + EARN_SET_PIECE_ADVANTAGE_SEC + EARN_FOUL_FORCE_SEC;
  if (isPk && forceDue && !pkSpotOk && dirCue.earnPkBoxAt === undefined && !dirCue.earnPkWaitCounted) {
    dirCue.earnPkWaitCounted = true;
    state.stats.pkEarnBoxWaits = (state.stats.pkEarnBoxWaits ?? 0) + 1;
  }
  // v12.54 a penalty waits for the box: the forced challenge gets its full beat from the moment the
  // man and the ball are inside it, and a run that never gets there is whistled late (no foul shown)
  const whistleAt = isPk
    ? dirCue.earnPkBoxAt !== undefined
      ? Math.max(plainWhistleAt, dirCue.earnPkBoxAt + EARN_FOUL_FORCE_SEC)
      : plainWhistleAt + EARN_PK_BOX_WAIT_MAX_SEC
    : plainWhistleAt;
  if (dirCue.stageTimer >= whistleAt) {
    // Referee had already blown for an earlier offence (rare: the challenge never got there)
    if (isPk && dirCue.earnPkBoxAt === undefined) {
      state.stats.pkEarnNoBoxFallbacks = (state.stats.pkEarnNoBoxFallbacks ?? 0) + 1;
    }
    beginEarnWhistle(state, dirCue, false);
  }
}

/**
 * v12.35 goal celebration: the scorer wheels away toward the nearer corner, two team-mates chase him
 * down and celebrate with him. Real running (steering), nobody is placed.
 */
/**
 * v12.55 live-resolved match: the whole ball is over the goal line between the posts and under the bar.
 * That is a goal - nobody decided it beforehand. The last touch decides who scored (a shot deflected
 * in off a defender or the keeper stays the shooter's; anything else the defending side put in is an
 * own goal), the attacking pass before it is the assist. The scoreboard goes up, the goal is reported
 * (`liveEvents`) and it is celebrated exactly like any goal: the reveal beat, then the kick-off.
 */
function tryRegisterLiveGoal(state: PitchSimState): boolean {
  if (!state.liveResolve || state.kickoffPending || state.sceneCut || state.varReview) return false;
  if (state.director && !(state.director.live && isLiveOpenPlay(state))) return false;
  if (state.restart && state.restart.phase !== 'release') return false;
  const ball = state.ball;
  if (classifyBallOutOfPlay(ball.x, ball.y, ball.z) !== 'goal_mouth') return false;
  const scoringIsHome = ball.x > 0.5;
  if (ball.ownerIdx !== null) {
    // the keeper who caught it on his line holds it (no goal is given against a ball in his hands)
    if (ball.ownerIdx === 0 && ball.ownerTeamIsHome === !scoringIsHome) return false;
    if (ball.ownerTeamIsHome !== null) recordBallTouch(ball, ball.ownerTeamIsHome, ball.ownerIdx);
  } else if (isRestartDeliveryEnteringPlay(ball)) {
    return false;
  }
  observeLiveTouches(state);
  if (state.director) endLiveAttackCue(state, 'goal');
  const atkAgents = scoringIsHome ? state.homeAgents : state.awayAgents;
  let nearestIdx = 1;
  let nearestD = Infinity;
  for (let i = 1; i < atkAgents.length; i += 1) {
    if (atkAgents[i].sentOff) continue;
    const d = Math.hypot(atkAgents[i].x - ball.x, atkAgents[i].y - ball.y);
    if (d < nearestD) {
      nearestD = d;
      nearestIdx = i;
    }
  }
  const credit = resolveLiveGoalCredit(state.liveTouches, scoringIsHome, nearestIdx);
  const shot = state.openPlayShot;
  const shotCounted = shot !== null && shot.isHome === scoringIsHome;
  const ownGoal = credit.ownGoalIdx >= 0;
  const scorerAgent = ownGoal ? undefined : atkAgents[credit.scorerIdx];
  const xg = shotCounted
    ? (shot?.xg ?? 0)
    : ownGoal || !scorerAgent
      ? 0
      : estimateLiveShotXg({ isHome: scoringIsHome, x: scorerAgent.x, y: scorerAgent.y });
  const event = buildLiveGoalEvent({ state, credit, xg });
  const goalTag = liveGoalTag(state, credit);
  const goalWord = liveGoalWord(state, scoringIsHome);
  const key = `live:${state.half}:${state.liveEvents.length + 1}`;
  state.liveEvents.push({ key, event });
  state.handledEventKeys.add(key);
  state.revealedEventKeys.add(key);
  resolveLiveMoment(state, 'goal');
  state.stats.liveGoals = (state.stats.liveGoals ?? 0) + 1;
  if (ownGoal) state.stats.liveOwnGoals = (state.stats.liveOwnGoals ?? 0) + 1;
  else {
    // v12.59 telemetry: what kind of goal it was (shot style / the acrobatic strike) and whether it came off a cross
    const byStyle = (state.stats.liveGoalsByStyle ??= {});
    const struck = shotCounted ? (state.ball.shotStyle ?? 'open') : 'tap_in';
    byStyle[struck] = (byStyle[struck] ?? 0) + 1;
    const strikerPose = scorerAgent?.spriteAction;
    if (strikerPose === 'shot_scissors_volley' || strikerPose === 'shot_bicycle_kick') {
      byStyle[strikerPose] = (byStyle[strikerPose] ?? 0) + 1;
    }
    if (state.lastPassFlight === 'cross') state.stats.liveCrossGoals = (state.stats.liveCrossGoals ?? 0) + 1;
  }
  if (credit.deflected) state.stats.liveDeflectedGoals = (state.stats.liveDeflectedGoals ?? 0) + 1;

  // the scoreboard: the attempt was counted when it was struck (a ball walked in counts one now)
  if (scoringIsHome) state.homeGoalsLive += 1;
  else state.awayGoalsLive += 1;
  if (state.homeGoalsLive !== state.awayGoalsLive) {
    state.homeTrailed = state.homeGoalsLive < state.awayGoalsLive;
    state.awayTrailed = !state.homeTrailed;
  }
  if (!shotCounted && !ownGoal) {
    recordLiveShotEvent(state, scoringIsHome, { onTarget: true, isSave: false, isGoal: false, xgDelta: xg });
  } else {
    recordLiveShotEvent(state, scoringIsHome, { onTarget: !ownGoal, isSave: false, isGoal: true, xgDelta: 0 });
  }
  state.openPlayShot = null;
  state.restart = null;
  state.activeDuel = null;
  state.activeSkillMove = null;
  refreshLiveUrgencyDoctrines(state);

  const celebrateIdx = scorerAgent && credit.scorerIdx > 0 ? credit.scorerIdx : nearestIdx;
  const celebrant = atkAgents[celebrateIdx];
  const impactY = clamp(ball.y, GOAL_MOUTH_MIN_Y + 0.01, GOAL_MOUTH_MAX_Y - 0.01);
  const cue: DirectorCueState = {
    key,
    event,
    goalTag,
    goalWord,
    isHomeAttack: scoringIsHome,
    pattern: 'cutback_finish',
    attackRoute: 'through_ball',
    outcome: 'goal',
    scorerIdx: celebrateIdx,
    assisterIdx: credit.assistIdx >= 0 ? credit.assistIdx : celebrateIdx,
    defenderIdx: 1,
    flankSide: ball.y < 0.5 ? -1 : 1,
    shotAngle: 'center',
    pkDirection: 'center',
    reboundOrigin: 'save',
    targetY: impactY,
    stage: 'reveal',
    stageTimer: 0,
    stageDuration: GOAL_REVEAL_SEC,
    shotOrigin: { x: ball.originX, y: ball.originY },
    shotControl: { x: ball.x, y: ball.y },
    shotEnd: { x: ball.x, y: impactY },
    revealed: true,
    varOffsideLineX: 0.5,
    routeSubStep: 0,
    reboundTriggered: false,
    scrambleMode: 'none',
    scrambleTimer: 0,
    scrambleDuration: 0,
    setPieceSpot: null,
    minShotDepth: 0,
    staged: true,
  };
  if (celebrant) {
    setAgentPose(celebrant, 'celebrate', GOAL_REVEAL_SEC - 0.15, 'none');
    cue.celebrateMateIdxs = atkAgents
      .filter((a) => a.slotIndex !== 0 && a.slotIndex !== celebrant.slotIndex && !a.sentOff)
      .map((a) => ({ idx: a.slotIndex, d: Math.hypot(a.x - celebrant.x, a.y - celebrant.y) }))
      .sort((a, b) => a.d - b.d || a.idx - b.idx)
      .slice(0, 2)
      .map((m) => m.idx);
  }
  state.director = cue;
  state.localPaceMult = 1.0;
  state.pitchFlashAlpha = 0.22;
  // the ball rests in the back of the net (v13.0 it flies into the mesh and drops there)
  const intoNet = createNetBall(state, scoringIsHome, impactY);
  state.goalRipple = { side: intoNet.side, intensity: 1.0, impactY: intoNet.meshY, impactZ: intoNet.fromZ, power: resolveNetPower(state) };
  resetBallToSpot(state, intoNet.restX, intoNet.restY, null, null);
  state.netBall = intoNet;
  return true;
}

function stepGoalCelebration(state: PitchSimState, dirCue: DirectorCueState, dt: number) {
  const isH = dirCue.isHomeAttack;
  const atkAgents = isH ? state.homeAgents : state.awayAgents;
  const doctrine = isH ? state.homeDoctrine : state.awayDoctrine;
  const scorer = atkAgents[dirCue.scorerIdx];
  if (!scorer) return;
  // v12.38: a shorter, slower wheel-away so the support (now arriving from further back) gets to him
  // v12.42 support held onside comes from deeper still: he stops sooner when they are far off
  const mateIdxs = dirCue.celebrateMateIdxs ?? [];
  let farMate = 0;
  for (let k = 0; k < mateIdxs.length; k += 1) {
    const m = atkAgents[mateIdxs[k]];
    if (m) farMate = Math.max(farMate, Math.hypot(m.x - scorer.x, m.y - scorer.y));
  }
  const running = dirCue.stageTimer < dirCue.stageDuration * (farMate > 0.22 ? 0.3 : 0.5);
  if (running) {
    applyAgentSteering({
      agent: scorer,
      targetX: atkX(isH, 0.9),
      targetY: scorer.y < 0.5 ? 0.16 : 0.84,
      sprintDemand: 0.6,
      teammates: atkAgents,
      doctrine,
      dt,
      skipSeparation: true,
    });
  } else {
    scorer.vx *= Math.exp(-6 * dt);
    scorer.vy *= Math.exp(-6 * dt);
  }
  for (let k = 0; k < mateIdxs.length; k += 1) {
    const mate = atkAgents[mateIdxs[k]];
    if (!mate) continue;
    const side = k === 0 ? -1 : 1;
    const tx = clamp(scorer.x - (isH ? 1 : -1) * 0.022, 0.04, 0.96);
    const ty = clamp(scorer.y + side * 0.02, 0.05, 0.95);
    const gap = Math.hypot(tx - mate.x, ty - mate.y);
    applyAgentSteering({
      agent: mate,
      targetX: tx,
      targetY: ty,
      // v12.38: they sprint flat out to him (support now arrives from further back)
      sprintDemand: 1.0,
      teammates: atkAgents,
      doctrine,
      dt,
      skipSeparation: true,
      noArriveSlowdown: gap > 0.06,
      speedBoost: gap > 0.08 ? 1.26 : 1,
    });
    if (gap < 0.03 && mate.spriteAction !== 'celebrate') {
      setAgentPose(mate, 'celebrate', Math.max(0.3, dirCue.stageDuration - dirCue.stageTimer), 'none');
    }
  }
}

/** The booked player's on-pitch slot (outfield only), or -1 when he is not on the pitch. */
function findBookedSlot(agents: PlayerAgentState[], playerId: string | undefined): number {
  if (!playerId) return -1;
  const found = agents.find((a) => a.profile.playerId === playerId && a.slotIndex !== 0);
  return found ? found.slotIndex : -1;
}

/**
 * v12.51 a booking of this half still unplayed when it ends (a highlight ran over its whole window) is
 * shown at the final whistle (v12.56: queued for the stoppage, never a mid-play ribbon).
 */
function flushDueBookings(state: PitchSimState): void {
  for (const { key, event } of state.scheduledEvents) {
    if (event.type !== 'yellow' && event.type !== 'red') continue;
    if (state.handledEventKeys.has(key) || event.minute < state.startMinute || event.minute > state.endMinute) continue;
    queueRecordBooking(state, key, event);
    state.stats.cardRibbonOnly = (state.stats.cardRibbonOnly ?? 0) + 1;
  }
}

/**
 * v12.51 a sent-off outfielder walks off and is out of the half (no pass, restart, offside line or
 * duel counts him). The keeper is never walked off (the ribbon and the card report it; no 2D sub).
 */
function sendOffAgent(state: PitchSimState, agent: PlayerAgentState | undefined): void {
  if (!agent || agent.slotIndex === 0) return;
  agent.sentOff = true;
  // he plays no further touch: a ball at his feet is left where it is
  agent.touchCooldown = SENT_OFF_TOUCH_LOCK_SEC;
  const ball = state.ball;
  if (ball.ownerTeamIsHome === agent.isHome && ball.ownerIdx === agent.slotIndex) {
    ball.ownerTeamIsHome = null;
    ball.ownerIdx = null;
    ball.flightType = 'loose';
  }
  // v12.56 a card shown at a stoppage can fall on the man about to take the restart: the nearest
  // team-mate steps up instead (the sent-off man never takes it)
  const r = state.restart;
  const kp = state.kickoffPending;
  const spotTaker = r && r.teamIsHome === agent.isHome && r.takerIdx === agent.slotIndex;
  const kickTaker = kp && kp.teamIsHome === agent.isHome && (kp.takerIdx === agent.slotIndex || kp.receiverIdx === agent.slotIndex);
  if (spotTaker || kickTaker) {
    const mates = agent.isHome ? state.homeAgents : state.awayAgents;
    const sx = r ? r.spotX : ball.x;
    const sy = r ? r.spotY : ball.y;
    let alt: PlayerAgentState | undefined;
    let best = Infinity;
    for (const m of mates) {
      if (m.slotIndex === 0 || m.sentOff || m.slotIndex === agent.slotIndex) continue;
      if (kp && (m.slotIndex === kp.takerIdx || m.slotIndex === kp.receiverIdx)) continue;
      const d = Math.hypot(m.x - sx, m.y - sy);
      if (d < best) {
        best = d;
        alt = m;
      }
    }
    if (alt && r && spotTaker) {
      r.takerIdx = alt.slotIndex;
      if (r.phase !== 'walk') {
        r.phase = 'walk';
        r.timer = 0;
      }
    }
    if (alt && kp && kickTaker) {
      if (kp.takerIdx === agent.slotIndex) kp.takerIdx = alt.slotIndex;
      else kp.receiverIdx = alt.slotIndex;
    }
  }
}

/**
 * v14.2.1 a man sent off stays off where the manager moves him in the line-up (called before the new
 * profiles are put on the slots): the man who fills his place takes over the body of the slot he leaves
 * and plays on from there. A place whose sent-off man is not in the eleven any more stays empty.
 */
function keepSentOffMenOff(state: PitchSimState, agents: PlayerAgentState[], next: PlayerAgentState['profile'][]): void {
  const { sentOffIds } = disciplineOf(state);
  const isOff = (i: number) => i > 0 && Boolean(sentOffIds[next[i].playerId]);
  const filled = agents.filter((a) => a.sentOff && !isOff(a.slotIndex));
  const emptied = agents.filter(
    (a) => !a.sentOff && isOff(a.slotIndex) && a.profile.playerId !== next[a.slotIndex].playerId,
  );
  for (const off of emptied) {
    const on = filled.shift();
    if (on) {
      const { x, y, prevX, prevY, vx, vy, heading, facingAngle, facingRight } = off;
      const { absent } = on;
      Object.assign(off, { x: on.x, y: on.y, prevX: on.prevX, prevY: on.prevY, vx: 0, vy: 0, absent });
      Object.assign(on, { x, y, prevX, prevY, vx, vy, heading, facingAngle, facingRight, absent: false });
      on.sentOff = false;
      on.touchCooldown = 0;
    }
    sendOffAgent(state, off);
  }
}

// ============================================================================
// v12.56 discipline: a card is shown for a foul that really happened, with the ball dead
// ============================================================================

function disciplineOf(state: PitchSimState): PitchDisciplineState {
  return (state.discipline ??= createPitchDisciplineState([], 0));
}

function queueBooking(state: PitchSimState, b: Omit<PitchPendingBooking, 'waited'>): void {
  const q = (state.pendingBookings ??= []);
  if (q.some((p) => p.key === b.key)) return;
  q.push({ ...b, waited: 0 });
}

/**
 * v12.56 a record booking (scripted match) that could not be played as a foul (the man is the keeper,
 * off the pitch, or nobody on the ball came near him) is never reported mid-play: it waits for the
 * next stoppage and is shown then (an offence the referee let go for the advantage, dissent ...).
 */
function queueRecordBooking(state: PitchSimState, key: string, event: MatchEvent): void {
  state.handledEventKeys.add(key);
  const isHome = event.teamId === state.homeTeamId;
  const agents = isHome ? state.homeAgents : state.awayAgents;
  const found = event.scorerId ? agents.find((a) => a.profile.playerId === event.scorerId) : undefined;
  queueBooking(state, {
    isHome,
    idx: found ? found.slotIndex : -1,
    playerId: event.scorerId,
    playerName: event.scorerName ?? found?.profile.name ?? '',
    color: event.type === 'red' ? 'red' : 'yellow',
    reason: 'record',
    isSecondYellow: event.isSecondYellow,
    key,
    minute: event.minute,
    live: false,
  });
}

/**
 * v12.56 the ball is dead long enough to stop for a card: a restart still walking into its shape (with
 * time left in its budget), the kick-off being staged / the cut after a goal, or the final whistle.
 */
export function isStoppageForBooking(state: PitchSimState): boolean {
  if (state.addedTime?.finalWhistle) return true;
  if (state.kickoffPending || state.sceneCut) return true;
  const r = state.restart;
  if (!r || r.phase !== 'walk') return false;
  return MAX_RESTART_TOTAL_SEC - (r.elapsed ?? 0) >= CARD_SHOW_SEC + 0.6;
}

/** v12.59 a card is up and still inside its show beat (the referee holds it before anything else). */
export function isCardBeingShown(state: PitchSimState): boolean {
  const f = state.cardFlash;
  return !!f && f.ttl > f.maxTtl - CARD_SHOW_SEC;
}

/** v12.56 one waiting card at a time, after the whistle beat, only while the ball is dead. */
function stepPendingBookings(state: PitchSimState, dt: number): void {
  const q = state.pendingBookings;
  if (!q || q.length === 0) return;
  for (const b of q) b.waited += dt;
  if (state.whistlePauseTimer > 0 || state.cardFoul) return;
  if (isCardBeingShown(state)) return;
  if (!isStoppageForBooking(state)) return;
  const b = q.shift();
  if (b) showPendingBooking(state, b);
}

function showPendingBooking(state: PitchSimState, b: PitchPendingBooking): void {
  const agents = b.isHome ? state.homeAgents : state.awayAgents;
  const found = b.playerId ? agents.find((a) => a.profile.playerId === b.playerId) : b.idx >= 0 ? agents[b.idx] : undefined;
  const onPitch = found !== undefined && !found.sentOff;
  if (onPitch && found) {
    state.cardFlash = { isHome: b.isHome, idx: found.slotIndex, color: b.color, ttl: CARD_FLASH_SEC, maxTtl: CARD_FLASH_SEC };
  }
  showBroadcastBanner(state, b.color === 'red' ? 'red_card' : 'yellow_card', b.isHome, {
    subtitle: b.playerName,
    whistle: false,
  });
  // the restart waits for the card to be shown
  const r = state.restart;
  if (r && r.phase === 'walk') r.walkDuration = Math.max(r.walkDuration, r.timer + CARD_SHOW_SEC);
  if (b.color === 'red' && b.playerId) disciplineOf(state).sentOffIds[b.playerId] = true;
  if (b.color === 'red' && found) sendOffAgent(state, found);
  if (b.live) {
    const key = `live:${state.half}:${state.liveEvents.length + 1}`;
    state.liveEvents.push({
      key,
      event: buildPitchBookingEvent({
        minute: b.minute,
        half: state.half,
        teamId: b.isHome ? state.homeTeamId : state.awayTeamId,
        playerId: b.playerId,
        playerName: b.playerName,
        color: b.color,
        reason: b.reason,
        isSecondYellow: b.isSecondYellow,
        style: b.style,
        addedMinute: b.addedMinute,
      }),
    });
    if (b.color === 'red') state.stats.liveReds = (state.stats.liveReds ?? 0) + 1;
    else state.stats.liveYellows = (state.stats.liveYellows ?? 0) + 1;
    const reasons = (state.stats.liveBookingReasons ??= {});
    reasons[b.reason] = (reasons[b.reason] ?? 0) + 1;
  } else {
    state.handledEventKeys.add(b.key);
    state.revealedEventKeys.add(b.key);
    state.stats.stoppageBookings = (state.stats.stoppageBookings ?? 0) + 1;
  }
}

/** v12.56 the fouled man's team-mates of the fouler still goal-side of him (DOGSO / promising attack). */
function countGoalSideDefenders(state: PitchSimState, foulerIsHome: boolean, foulerIdx: number, victim: PlayerAgentState): number {
  const defs = foulerIsHome ? state.homeAgents : state.awayAgents;
  const victimDepth = getAttackDepth(!foulerIsHome, victim.x);
  let n = 0;
  for (const d of defs) {
    if (d.slotIndex === 0 || d.slotIndex === foulerIdx || d.sentOff) continue;
    if (getAttackDepth(!foulerIsHome, d.x) <= victimDepth + 0.004) continue;
    if (Math.abs(d.y - victim.y) > 0.3) continue;
    n += 1;
  }
  return n;
}

/**
 * v12.56 every whistled open-play foul goes through here: the referee counts it (persistent
 * infringement, the added time) and, in a live-resolved half, decides the card on what the foul was.
 * The card itself is shown once the whistle beat is over (`stepPendingBookings`).
 */
function noteWhistledFoul(
  state: PitchSimState,
  params: {
    foulerIsHome: boolean;
    foulerIdx: number;
    victimIdx: number;
    style: PitchFoulStyle;
    fromBehind: number;
    defenderBeaten: boolean;
    /** the fouled man's pace toward goal when it happened (m/s) */
    victimPaceMs: number;
  },
): void {
  const disc = disciplineOf(state);
  const fouler = (params.foulerIsHome ? state.homeAgents : state.awayAgents)[params.foulerIdx];
  const victim = (params.foulerIsHome ? state.awayAgents : state.homeAgents)[params.victimIdx];
  if (!fouler || !victim) return;
  const pid = fouler.profile.playerId;
  const priorFouls = disc.fouls[pid] ?? 0;
  disc.fouls[pid] = priorFouls + 1;
  if (params.foulerIsHome) disc.teamFoulsHome += 1;
  else disc.teamFoulsAway += 1;
  if (!state.liveResolve || disc.sentOffIds[pid]) return;
  const minute = resolveLiveEventMinute(state);
  const doctrine = params.foulerIsHome ? state.homeDoctrine : state.awayDoctrine;
  const verdict = judgeFoulBooking({
    style: params.style,
    fromBehind: params.fromBehind,
    defenderBeaten: params.defenderBeaten,
    attackDepth: getAttackDepth(!params.foulerIsHome, victim.x),
    centrality: Math.abs(victim.y - 0.5),
    goalSideDefenders: countGoalSideDefenders(state, params.foulerIsHome, params.foulerIdx, victim),
    breakingAway: params.victimPaceMs >= LIVE_BREAKAWAY_MIN_MS,
    priorFouls,
    yellowsBefore: disc.yellows[pid] ?? 0,
    minute,
    half: state.half,
    aggression: resolveFoulAggression({
      def: fouler.profile.attrs.def,
      phy: fouler.profile.attrs.phy,
      staminaPct: fouler.staminaPct,
      ballWinner: fouler.profile.playstyles.includes('ball_winner'),
      tacticFoulMult: PITCH_TACTIC_FOUL_MULT[doctrine.tactic] ?? 1,
    }),
    roll: nextSimRng(state),
  });
  if (verdict.warning) {
    disc.warnings += 1;
    state.stats.bookingWarnings = (state.stats.bookingWarnings ?? 0) + 1;
    return;
  }
  if (verdict.card === 'none' || !verdict.reason) return;
  if (verdict.card === 'yellow') disc.yellows[pid] = (disc.yellows[pid] ?? 0) + 1;
  else disc.sentOffIds[pid] = true;
  queueBooking(state, {
    isHome: params.foulerIsHome,
    idx: fouler.slotIndex,
    playerId: pid,
    playerName: fouler.profile.name,
    color: verdict.card,
    reason: verdict.reason,
    isSecondYellow: verdict.isSecondYellow,
    key: `livecard:${state.half}:${state.simTime.toFixed(3)}:${pid}`,
    minute,
    live: true,
    style: params.style,
    addedMinute: resolveAddedMinuteNow(state),
  });
  // the free kick waits for the card
  const r = state.restart;
  if (r && r.phase === 'walk') {
    r.walkDuration = Math.max(r.walkDuration, state.whistlePauseTimer + CARD_SHOW_SEC + 0.15);
  }
}

/** v12.56 a fouled man running at goal at least this fast (m/s) was breaking away. */
export const LIVE_BREAKAWAY_MIN_MS = 3.0;

/**
 * v12.35 yellow-card events of the match engine are played on the pitch at their minute:
 * tackle cut (<= 0.85s) -> whistle + `파울` ribbon -> card over the booked player + `옐로카드` ribbon
 * -> free kick for the fouled side. The match record is never changed, only shown.
 */
function tryBeginCardFoul(state: PitchSimState): void {
  state.cardFoulHunter = null;
  if (state.director || state.restart || state.cardFoul || state.whistlePauseTimer > 0) return;
  const due = state.scheduledEvents.find(
    ({ key, event }) =>
      (event.type === 'yellow' || event.type === 'red') &&
      !state.handledEventKeys.has(key) &&
      event.minute >= state.startMinute &&
      event.minute <= state.endMinute &&
      state.matchMinuteFloat >= event.minute - CARD_FOUL_LOOK_AHEAD_MINUTES,
  );
  if (!due) return;
  const isHome = due.event.teamId === state.homeTeamId;
  const agents = isHome ? state.homeAgents : state.awayAgents;
  const idx = findBookedSlot(agents, due.event.scorerId);
  const playerName = due.event.scorerName ?? (idx >= 0 ? agents[idx].profile.name : '');
  // v12.51 a sending-off (second booking or straight red) is played the same way, with the red card
  const color: 'yellow' | 'red' = due.event.type === 'red' ? 'red' : 'yellow';
  if (idx < 0) {
    // He is no longer on the pitch (or is the keeper): v12.56 the card waits for the next stoppage
    queueRecordBooking(state, due.key, due.event);
    return;
  }
  const ball = state.ball;
  const deadline = Math.min(
    due.event.minute + CARD_FOUL_MAX_WAIT_MINUTES,
    Math.max(due.event.minute, state.endMinute - CARD_FOUL_HALF_END_MARGIN_MINUTES),
  );
  const overdue = state.matchMinuteFloat >= deadline;
  if (overdue) {
    // v12.48 no man on the ball came near him in time: never a whistle for a "foul" on somebody 30 m
    // away. v12.56 the booking (an offence off camera, dissent) is shown at the next stoppage
    queueRecordBooking(state, due.key, due.event);
    state.stats.cardRibbonOnly = (state.stats.cardRibbonOnly ?? 0) + 1;
    return;
  }
  // v12.48 until then he is his side's eager presser (the man who ends up in the book goes in hard)
  state.cardFoulHunter = { isHome, idx };
  const oppHasBall = ball.ownerTeamIsHome === !isHome && ball.ownerIdx !== null && ball.ownerIdx !== 0;
  // v12.48 he is already shoulder to shoulder with their man on the ball: that duel is the booking
  const duel = state.activeDuel;
  const hisDuel =
    !!duel && !duel.contested && duel.carrierIsHome === !isHome && duel.defenderIdx === idx && oppHasBall;
  if (!oppHasBall || state.activeSkillMove || (duel && !hisDuel) || isKickoffHoldActive(state)) return;
  const victimIdx = ball.ownerIdx as number;
  const carrierAgent = (isHome ? state.awayAgents : state.homeAgents)[victimIdx];
  if (!carrierAgent) return;
  if (Math.hypot(agents[idx].x - carrierAgent.x, agents[idx].y - carrierAgent.y) > CARD_FOUL_START_RANGE) return;
  // v12.59 never a booking tackle on a man inside the booked side's own box: that foul would be a
  // penalty the match record does not have (and there is no free kick to give for it)
  if (isInsideOwnPenaltyArea(isHome, carrierAgent.x, carrierAgent.y)) return;
  if (hisDuel) state.activeDuel = null;
  state.handledEventKeys.add(due.key);
  state.cardFoulHunter = null;
  state.cardFoul = {
    key: due.key,
    isHome,
    idx,
    color,
    timer: 0,
    duration: CARD_FOUL_CUT_SEC,
    whistled: false,
    carded: false,
    fouledIdx: -1,
    playerName,
    victimIdx,
  };
}

/** Tackle cut of a booking: the booked player goes in on the man with the ball; contact = whistle. */
function stepCardFoulCut(state: PitchSimState, dt: number): void {
  const cf = state.cardFoul;
  if (!cf || cf.whistled) return;
  if (state.director || state.restart) {
    // A highlight / restart took over first: v12.56 the card waits for the ball to be dead
    state.cardFoul = null;
    const due = state.scheduledEvents.find((e) => e.key === cf.key);
    if (due) queueRecordBooking(state, due.key, due.event);
    return;
  }
  const agents = cf.isHome ? state.homeAgents : state.awayAgents;
  const opps = cf.isHome ? state.awayAgents : state.homeAgents;
  const fouler = agents[cf.idx];
  cf.timer += dt;
  // v12.48 the man he goes in on is the one who had the ball when the cut started (a late challenge
  // on a man who has just released it is still a foul); nobody else, never a man far away
  const victim: PlayerAgentState | null =
    cf.victimIdx !== undefined && cf.victimIdx > 0 ? (opps[cf.victimIdx] ?? null) : null;
  if (!victim) {
    state.cardFoul = null;
    return;
  }
  const gap = Math.hypot(victim.x - fouler.x, victim.y - fouler.y);
  // v12.59 he carries it into the box before contact: no booking tackle there (it would be a penalty
  // the record does not have) - the booking waits for its next real chance (or the ribbon)
  if (isInsideOwnPenaltyArea(cf.isHome, victim.x, victim.y)) {
    state.handledEventKeys.delete(cf.key);
    state.cardFoul = null;
    state.stats.cardCutsCalledOff = (state.stats.cardCutsCalledOff ?? 0) + 1;
    return;
  }
  // v12.58 contact measured in metres against the reach of the challenge he is making
  const cardReachM = resolveFoulContactReachM(fouler.spriteAction === 'slide_tackle' ? 'slide' : 'tackle');
  if (meterDist(victim.x - fouler.x, victim.y - fouler.y) > cardReachM) {
    if (cf.timer >= CARD_FOUL_CUT_MAX_SEC || gap > CARD_FOUL_START_RANGE * 1.6) {
      // He never got to him: no whistle. The booking waits for its next real chance (or the ribbon).
      state.handledEventKeys.delete(cf.key);
      state.cardFoul = null;
      state.stats.cardCutsCalledOff = (state.stats.cardCutsCalledOff ?? 0) + 1;
      return;
    }
    // He closes in at his own top pace (a hard, late run in - not a glide)
    applyContactLunge(fouler, victim.x, victim.y, fouler.profile.baseMaxSpeed * 1.18, dt);
    if (gap < 0.045 && fouler.spriteAction !== 'slide_tackle') {
      setAgentPose(fouler, 'slide_tackle', 0.5, 'duel_spark');
    }
    return;
  }
  // Real contact: whistle
  cf.whistled = true;
  cf.timer = 0;
  cf.fouledIdx = victim.slotIndex;
  const kx = victim.x - fouler.x;
  const ky = victim.y - fouler.y;
  const kd = Math.max(1e-5, Math.hypot(kx, ky));
  victim.vx = (kx / kd) * 0.06;
  victim.vy = (ky / kd) * 0.06;
  // v12.47 the booking foul is a late challenge that takes the man down (crimson ring on the spot)
  // v12.48 one that came in sliding is the sliding foul from behind
  // v12.50 from behind his run it is the trip
  const cardFoulStyle: PitchFoulStyle =
    fouler.spriteAction === 'slide_tackle' ? 'slide' : isChallengeFromBehind(fouler, victim) ? 'trip' : 'tackle';
  applyFoulContactMotions(state, {
    fouler,
    victim,
    victimIsHome: !cf.isHome,
    style: cardFoulStyle,
    spotX: (victim.x + fouler.x) * 0.5,
    spotY: (victim.y + fouler.y) * 0.5,
  });
  state.activeDuel = null;
  state.activeSkillMove = null;
  noteWhistledFoul(state, {
    foulerIsHome: cf.isHome,
    foulerIdx: cf.idx,
    victimIdx: victim.slotIndex,
    style: cardFoulStyle,
    fromBehind: isChallengeFromBehind(fouler, victim) ? 1 : 0,
    defenderBeaten: false,
    victimPaceMs: 0,
  });
  // v12.47 the foul ribbon names the fouled player, the card ribbon (next) the booked one
  showBroadcastBanner(state, 'foul', !cf.isHome, {
    subtitle: `${victim.profile.name} · ${FOUL_STYLE_LABELS[cardFoulStyle]}`,
  });
}

/** After the whistle: the card comes out, is held up, then the fouled side takes the free kick. */
function stepCardFoulAftermath(state: PitchSimState, dt: number): void {
  const cf = state.cardFoul;
  if (!cf || !cf.whistled) return;
  cf.timer += dt;
  if (!cf.carded) {
    if (state.whistlePauseTimer > 0) return;
    cf.carded = true;
    cf.timer = 0;
    state.cardFlash = {
      isHome: cf.isHome,
      idx: cf.idx,
      color: cf.color,
      ttl: CARD_FLASH_SEC,
      maxTtl: CARD_FLASH_SEC,
    };
    showBroadcastBanner(state, cf.color === 'red' ? 'red_card' : 'yellow_card', cf.isHome, {
      subtitle: cf.playerName,
      whistle: false,
    });
    state.stats.cardCuts += 1;
    // v12.56 the timeline shows the booking when the pitch shows it
    state.revealedEventKeys.add(cf.key);
    if (cf.color === 'red') {
      const off = (cf.isHome ? state.homeAgents : state.awayAgents)[cf.idx];
      disciplineOf(state).sentOffIds[off.profile.playerId] = true;
      sendOffAgent(state, off);
    }
    // v12.37: play was stopped once, by the foul whistle. While the card is up nobody is frozen: the
    // fouled side walks into its free-kick shape (no second ribbon, no second whistle) and the kick
    // is taken once the card has been shown.
    state.cardFoul = null;
    if (!state.director && !state.restart && cf.fouledIdx > 0) {
      state.freeKickCooldown = 0;
      beginOpenPlayFreeKick(state, !cf.isHome, cf.fouledIdx, cf.idx, {
        silent: true,
        minWalkSec: CARD_SHOW_SEC,
      });
    }
  }
}

/** Referee's whistle beat: play is held, every player eases to a stop over a breath. */
/** v12.56 at the whistle the players come off their run into a walk (rate /s), they do not freeze. */
export const WHISTLE_BEAT_EASE_RATE = 3.6;
/** v12.56 ... down to a walking pace (m/s), from which the set-piece walk-up takes over. */
export const WHISTLE_BEAT_WALK_MS = 1.1;

function stepWhistleBeat(state: PitchSimState, dt: number): void {
  const decay = Math.exp(-WHISTLE_BEAT_EASE_RATE * dt);
  const walk = WHISTLE_BEAT_WALK_MS / PITCH_LENGTH_M;
  for (const agents of [state.homeAgents, state.awayAgents]) {
    for (let i = 0; i < agents.length; i += 1) {
      const a = agents[i];
      a.prevX = a.x;
      a.prevY = a.y;
      // v12.56 the fouled man stays down, then gets up, whatever the whistle holds
      if (stepFoulDownBody(a, dt)) continue;
      // v12.50 the challenge / the protest play out while play is held; v12.56 a standing man's idle
      // keeps breathing (no frozen frame)
      if (a.spriteActionLockTimer > 0) {
        a.spriteAnimTimer += dt * computeAgentAnimTimerRate(a.spriteAction, 0);
        a.spriteActionLockTimer = Math.max(0, a.spriteActionLockTimer - dt);
      } else if (a.spriteAction === 'idle') {
        a.spriteAnimTimer += dt * computeAgentAnimTimerRate(a.spriteAction, 0);
      }
      const v0 = Math.hypot(a.vx, a.vy);
      // eased off the run toward a walk (a man already walking keeps walking, then the walk-up takes him)
      const v1 = v0 > walk ? Math.max(walk, v0 * decay) : v0 * decay;
      if (v0 > 1e-9) {
        a.vx *= v1 / v0;
        a.vy *= v1 / v0;
      }
      const step = Math.hypot(a.vx, a.vy) * dt;
      if (step < 1e-6) {
        a.vx = 0;
        a.vy = 0;
        continue;
      }
      // v12.38: soft bounds - a taker still on the apron is never snapped back onto the pitch
      commitAgentPosition(a, a.x + a.vx * dt, a.y + a.vy * dt, false);
      // v12.70 the gait follows the stride the screen shows (depth foreshortened like open play and the
      // referee), so a walk-off toward / away from the camera no longer steps about twice as fast
      a.animPhase = advanceLocomotionAnimPhase(
        a.animPhase,
        a.spriteAction,
        Math.hypot(a.vx, a.vy * LOCO_SCREEN_DEPTH_RATIO) * dt,
        dt,
      );
    }
  }
  const b = state.ball;
  b.prevX = b.x;
  b.prevY = b.y;
  b.prevZ = b.z;
}

/** v12.37 the clock jumps forward (never back) to the minute of a highlight that is being revealed. */
export function syncClockToRevealMinute(state: PitchSimState, eventMinute: number): void {
  const gap = eventMinute - state.matchMinuteFloat;
  if (gap > 0 && gap <= REVEAL_CLOCK_SYNC_MAX_MINUTES) {
    state.matchMinuteFloat = Math.max(state.matchMinuteFloat, Math.min(state.endMinute, eventMinute));
  }
}

/** v12.37 the defending owner of the ball when he stands deep in his own box (ownDepth < 0.20). */
function resolveDirectorDeepOwner(state: PitchSimState, attackIsHome: boolean): PlayerAgentState | null {
  const ball = state.ball;
  if (ball.ownerTeamIsHome !== !attackIsHome || ball.ownerIdx === null) return null;
  const owner = (attackIsHome ? state.awayAgents : state.homeAgents)[ball.ownerIdx];
  if (!owner) return null;
  return getAttackDepth(!attackIsHome, owner.x) < DIRECTOR_DEEP_RECOVER_OWN_DEPTH ? owner : null;
}

/**
 * v12.37 the deep defender hoofs it clear (a real kick from his foot, arc 0.28-0.42). The ball drops in
 * midfield where the attacking side's actor wins the second ball; play goes on from a normal build-up.
 */
function playDirectorDeepClearance(
  state: PitchSimState,
  dirCue: DirectorCueState,
  owner: PlayerAgentState,
  receiver: PlayerAgentState,
): boolean {
  const isH = dirCue.isHomeAttack;
  const ball = state.ball;
  if (bodyGapM(owner, ball.x, ball.y) > DIRECTOR_KICK_REACH_M) return false;
  const landDepth = clamp(getAttackDepth(isH, receiver.x), 0.5, 0.64);
  const toX = atkX(isH, landDepth);
  const toY = clamp(lerp(receiver.y, owner.y, 0.2), 0.12, 0.88);
  // v12.52 the second ball is meant for the attacker nearest where it drops (the actor may be 20 m
  // past it, up by the box) - he builds the move again from there
  const atkAgents = isH ? state.homeAgents : state.awayAgents;
  let secondBallMan = receiver;
  let secondBallGapM = bodyGapM(receiver, toX, toY);
  for (const a of atkAgents) {
    if (a.slotIndex === 0 || a.sentOff) continue;
    const g = bodyGapM(a, toX, toY);
    if (g < secondBallGapM) {
      secondBallGapM = g;
      secondBallMan = a;
    }
  }
  const deepClearArcZ = lerp(CLEAR_DANGER_MIN_ARC_Z, CLEAR_DANGER_MAX_ARC_Z, nextSimRng(state));
  launchBallFlight({
    state,
    flightType: 'long_switch',
    fromX: ball.x,
    fromY: ball.y,
    toX,
    toY,
    targetTeamIsHome: isH,
    targetIdx: secondBallMan.slotIndex,
    passerIsHome: !isH,
    passerIdx: owner.slotIndex,
    speedOverride: resolveLoftedKickSpeed(Math.hypot(toX - ball.x, toY - ball.y), deepClearArcZ),
    maxArcZ: deepClearArcZ,
  });
  owner.lastActionId = 'clear_danger';
  state.stats.clearDangerClearances += 1;
  dirCue.recoverClearanceSent = true;
  return true;
}

/**
 * v12.37 execute_route failsafe. Whatever the route was doing, the move is finished the plain way: the
 * nearest attacker wins the ball on real contact, feeds the scorer, the scorer carries it to his
 * finishing spot and strikes it. Spot kicks just keep the run-up going. Never a ghost kick and (v12.45)
 * never a teleport: after a second full window the getter only runs harder and reaches further.
 */
function stepDirectorFailsafeFinish(
  state: PitchSimState,
  dirCue: DirectorCueState,
  scorer: PlayerAgentState,
  scorerDest: SimVec2,
  dt: number,
): void {
  const isH = dirCue.isHomeAttack;
  const atkAgents = isH ? state.homeAgents : state.awayAgents;
  const atkDoctrine = isH ? state.homeDoctrine : state.awayDoctrine;
  const ball = state.ball;
  if (!scorer) return;
  const isSpotKick =
    (dirCue.pattern === 'penalty_kick' || dirCue.pattern === 'direct_free_kick') &&
    dirCue.setPieceSpot !== null &&
    dirCue.setPieceSpot !== undefined;
  if (isSpotKick && dirCue.setPieceSpot) {
    resetBallToSpot(state, dirCue.setPieceSpot.x, dirCue.setPieceSpot.y, null, null);
    if ((dirCue.routeStepTimer ?? 0) > MAX_ROUTE_STAGE_SEC) {
      placeAgentForSetPiece(scorer, dirCue.setPieceSpot.x, dirCue.setPieceSpot.y, isH ? 0 : Math.PI);
    }
    triggerDirectorShot(state, dirCue, scorer);
    return;
  }

  const scorerHasBall = ball.ownerTeamIsHome === isH && ball.ownerIdx === scorer.slotIndex;
  // v12.45: no teleport even after the second window - the nearest attacker simply runs harder and
  // wins it on real contact (the only resets left are dead balls: spot kicks, kick-off, after a goal)
  const routeT = dirCue.routeStepTimer ?? 0;
  const lateFailsafe = !scorerHasBall && routeT > MAX_ROUTE_STAGE_SEC * 2;
  if (lateFailsafe && routeT - dt <= MAX_ROUTE_STAGE_SEC * 2) {
    state.stats.directorFailsafes += 1;
  }
  if (scorerHasBall) {
    state.possessionIsHome = isH;
    const ready =
      isShotStrikeReady(isH, scorer.x, ball.x, dirCue.minShotDepth, scorer.y, ball.y) &&
      Math.hypot(ball.x - scorer.x, ball.y - scorer.y) <= 0.06;
    if (ready) {
      triggerDirectorShot(state, dirCue, scorer);
      return;
    }
    applyAgentSteering({
      agent: scorer,
      targetX: scorerDest.x,
      targetY: scorerDest.y,
      sprintDemand: 1.0,
      teammates: atkAgents,
      jockeyBallPos: { x: ball.x, y: ball.y },
      isCarrier: true,
      doctrine: atkDoctrine,
      dt,
      skipSeparation: true,
      speedBoost: 1.2,
    });
    return;
  }

  const flyingToScorer =
    ball.ownerIdx === null &&
    ball.flightProgress < 1 &&
    ball.passTargetTeamIsHome === isH &&
    ball.passTargetIdx === scorer.slotIndex;
  const getterIdx = flyingToScorer
    ? scorer.slotIndex
    : findNearestOutfieldIdx(atkAgents, ball.x, ball.y);
  const getter = atkAgents[getterIdx] ?? scorer;
  const inFlight = ball.ownerIdx === null && ball.flightProgress < 1;
  applyAgentSteering({
    agent: getter,
    targetX: inFlight ? ball.destX : ball.x,
    targetY: inFlight ? ball.destY : ball.y,
    sprintDemand: 1.0,
    teammates: atkAgents,
    jockeyBallPos: { x: ball.x, y: ball.y },
    doctrine: atkDoctrine,
    dt,
    skipSeparation: true,
    noArriveSlowdown: true,
    speedBoost: lateFailsafe ? 1.5 : 1.3,
  });
  if (getter !== scorer) {
    applyAgentSteering({
      agent: scorer,
      targetX: scorerDest.x,
      targetY: scorerDest.y,
      sprintDemand: 0.9,
      teammates: atkAgents,
      doctrine: atkDoctrine,
      dt,
      speedBoost: 1.15,
    });
  }

  const oppOwns = ball.ownerTeamIsHome === !isH && ball.ownerIdx !== null;
  const teamOwns = ball.ownerTeamIsHome === isH && ball.ownerIdx !== null;
  if (oppOwns) {
    const deepOwner = resolveDirectorDeepOwner(state, isH);
    if (deepOwner) {
      if (Math.hypot(getter.x - ball.x, getter.y - ball.y) < 0.11) {
        playDirectorDeepClearance(state, dirCue, deepOwner, scorer);
      }
      return;
    }
  }
  if (
    !teamOwns &&
    ball.z <= LOOSE_BALL_COLLECT_MAX_Z &&
    bodyGapM(getter, ball.x, ball.y) <=
      (oppOwns ? DIRECTOR_TACKLE_REACH_M : DIRECTOR_TOUCH_REACH_M) * (lateFailsafe ? 1.35 : 1) &&
    (oppOwns || ball.flightProgress >= 1)
  ) {
    if (oppOwns) {
      setAgentPose(getter, 'slide_tackle', 0.24, 'duel_spark');
      dressTackleBody(state, getter, null, true);
      state.stats.directorRecoverTackles += 1;
    }
    ball.ownerTeamIsHome = isH;
    ball.ownerIdx = getter.slotIndex;
    recordBallTouch(ball, isH, getter.slotIndex);
    ball.flightType = 'carry';
    ball.passTargetTeamIsHome = null;
    ball.passTargetIdx = null;
    ball.receptionWindow = 0;
    state.possessionIsHome = isH;
    getter.carrierPhase = 'carry_space';
    return;
  }
  if (teamOwns && ball.ownerIdx !== scorer.slotIndex) {
    // A team-mate physically on the ball feeds the scorer (never a remote kick)
    const kicker = findDirectorKicker(state, isH);
    if (kicker && kicker.slotIndex !== scorer.slotIndex) {
      launchBallFlight({
        state,
        flightType: 'ground_pass',
        fromX: ball.x,
        fromY: ball.y,
        toX: scorer.x,
        toY: scorer.y,
        targetTeamIsHome: isH,
        targetIdx: scorer.slotIndex,
        passerIsHome: isH,
        passerIdx: kicker.slotIndex,
        speedOverride: 0.54,
      });
    }
  }
}

// ============================================================================
// v12.42 Director and Law 11: a goal / save / chance is assisted from onside; a var_offside scorer
// really stands 0.5 - 1.5 m beyond the line when the ball is played to him
// ============================================================================

/** Depth of the second-last defender with one defender left out (the marker who steps up for a trap). */
function secondLastDefenderDepthExcluding(
  defAgents: readonly PlayerAgentState[],
  attackIsHome: boolean,
  excludeIdx: number,
): number {
  let first = -Infinity;
  let second = -Infinity;
  for (const d of defAgents) {
    if (d.slotIndex === excludeIdx) continue;
    const depth = getAttackDepth(attackIsHome, d.x);
    if (depth > first) {
      second = first;
      first = depth;
    } else if (depth > second) {
      second = depth;
    }
  }
  return Number.isFinite(second) ? second : 0.5;
}

/** Where the Director scorer stands before the ball is played to him (attack depth). */
function resolveDirectorScorerHoldDepth(
  state: PitchSimState,
  dirCue: DirectorCueState,
  defAgents: readonly PlayerAgentState[],
  runDepth: number,
): number {
  const isH = dirCue.isHomeAttack;
  if (dirCue.outcome === 'var_offside') {
    const trapDepth = Math.max(
      0.5,
      secondLastDefenderDepthExcluding(defAgents, isH, dirCue.defenderIdx),
      getAttackDepth(isH, state.ball.x),
    );
    return clamp(trapDepth + resolveDirectorVarOffsideExcess(dirCue.key), 0.52, 0.95);
  }
  const lineX = computeOffsideLineX(defAgents, state.ball.x, isH);
  const holdX = resolveOnsideHoldX(lineX, isH, DIRECTOR_ONSIDE_HOLD_MARGIN);
  return Math.min(runDepth, getAttackDepth(isH, holdX));
}

/** Is the scorer where the route needs him when the ball is played (onside / var: just offside)? */
function isDirectorScorerLineReady(
  state: PitchSimState,
  dirCue: DirectorCueState,
  scorer: PlayerAgentState,
  defAgents: readonly PlayerAgentState[],
): boolean {
  const isH = dirCue.isHomeAttack;
  const lineX = computeOffsideLineX(defAgents, state.ball.x, isH);
  const depth = getAttackDepth(isH, scorer.x);
  const excess = resolveOffsideExcess(scorer.x, lineX, isH);
  if (dirCue.outcome === 'var_offside') {
    return depth > 0.5 && excess >= DIRECTOR_VAR_OFFSIDE_MIN_EXCESS && excess <= DIRECTOR_VAR_OFFSIDE_MAX_EXCESS;
  }
  return depth <= 0.5 || excess <= 0;
}

/** v12.49 the man on the ball shields it at most this long while the passer comes up for the lay-off. */
export const DIRECTOR_FEED_MAX_HOLD_SEC = 1.1;

/** v12.49 after his final ball the passer drops at most this far back (~6 m) in support. */
export const DIRECTOR_PASSER_MAX_DROP = 0.06;

/** v12.49 a lay-off to the man who plays the final ball goes at most this far back (~9.5 m) ... */
export const DIRECTOR_FEED_MAX_BACK = 0.09;
/** ... so his launch spot moves up with play, short of the scorer's finish by this much and no further than this. */
export const DIRECTOR_PASSER_MIN_ROUTE_GAP = 0.15;
export const DIRECTOR_PASSER_MAX_ADVANCED_DEPTH = 0.74;

/** v12.49 open-play routes whose final ball is played by a team-mate fed in approach (not set pieces, crosses from the byline, solos). */
function isDirectorFeedFromPlayRoute(dirCue: DirectorCueState): boolean {
  if (
    dirCue.pattern === 'corner_kick' ||
    dirCue.pattern === 'direct_free_kick' ||
    dirCue.pattern === 'penalty_kick' ||
    dirCue.pattern === 'rebound_finish'
  ) {
    return false;
  }
  return dirCue.attackRoute !== 'early_cross' && dirCue.attackRoute !== 'cutback' && dirCue.attackRoute !== 'solo_dribble';
}

/** v12.49 any open-play highlight whose move starts with a ball fed to a team-mate (not a set piece, not a solo). */
function isDirectorOpenPlayFeed(dirCue: DirectorCueState): boolean {
  return (
    dirCue.pattern !== 'corner_kick' &&
    dirCue.pattern !== 'direct_free_kick' &&
    dirCue.pattern !== 'penalty_kick' &&
    dirCue.attackRoute !== 'solo_dribble'
  );
}

/** Gate timeout: the scorer is set on his mark (a small correction) so the route never stalls. */
const DIRECTOR_LINE_GATE_TIMEOUT_SEC = 1.55;

function snapDirectorScorerToLine(
  state: PitchSimState,
  dirCue: DirectorCueState,
  scorer: PlayerAgentState,
  defAgents: readonly PlayerAgentState[],
): void {
  const isH = dirCue.isHomeAttack;
  const lineX = computeOffsideLineX(defAgents, state.ball.x, isH);
  const lineDepth = getAttackDepth(isH, lineX);
  const depth = getAttackDepth(isH, scorer.x);
  const target =
    dirCue.outcome === 'var_offside'
      ? lineDepth + resolveDirectorVarOffsideExcess(dirCue.key)
      : Math.min(depth, lineDepth - 0.002);
  const nextX = atkX(isH, clamp(target, 0.3, 0.95));
  const snap = Math.abs(nextX - scorer.x);
  if (snap > 1e-4) {
    state.stats.directorScorerSnaps = (state.stats.directorScorerSnaps ?? 0) + 1;
    state.stats.maxDirectorScorerSnap = Math.max(state.stats.maxDirectorScorerSnap ?? 0, snap);
  }
  scorer.x = nextX;
  if ((scorer.vx > 0) === isH) scorer.vx *= 0.3;
}

/** Telemetry + VAR picture of the assist the moment it is struck. */
function noteDirectorAssistLine(
  state: PitchSimState,
  dirCue: DirectorCueState,
  scorer: PlayerAgentState,
  lineXBeforeKick: number,
): void {
  const isH = dirCue.isHomeAttack;
  const depth = getAttackDepth(isH, scorer.x);
  const rawExcess = resolveOffsideExcess(scorer.x, lineXBeforeKick, isH);
  const excess = depth <= 0.5 ? Math.min(0, rawExcess) : rawExcess;
  dirCue.assistOffside = buildOffsideSnapshot(state, isH, dirCue.assisterIdx);
  if (dirCue.outcome === 'var_offside') {
    dirCue.varOffsideLineX = lineXBeforeKick;
    if (excess > 0.004) state.stats.directorAssistOffside = (state.stats.directorAssistOffside ?? 0) + 1;
  } else {
    if (excess <= 0.004) state.stats.directorAssistOnside = (state.stats.directorAssistOnside ?? 0) + 1;
    state.stats.maxDirectorOnsideExcess = Math.max(state.stats.maxDirectorOnsideExcess ?? -1, excess);
  }
}

/** v12.42 the var_offside reveal is a VAR review (1.8 - 2.2 s): check, then the NO GOAL verdict. */
const DIRECTOR_VAR_REVEAL_SEC = 2.05;

function startDirectorVarReview(state: PitchSimState, dirCue: DirectorCueState): void {
  const isH = dirCue.isHomeAttack;
  let snapshot = dirCue.assistOffside ?? null;
  if (!snapshot) {
    // A route without a pass picture (solo / set piece): the line of the review is the Director's own
    snapshot = buildOffsideSnapshot(state, isH, dirCue.assisterIdx);
    const lineX = dirCue.varOffsideLineX;
    snapshot.lineX = lineX;
    snapshot.defenderLineX = lineX;
    snapshot.attackerX[dirCue.scorerIdx] = atkX(isH, getAttackDepth(isH, lineX) + 0.008);
    snapshot.offsideIdxs = [dirCue.scorerIdx];
  }
  const scorerX = snapshot.attackerX[dirCue.scorerIdx] ?? snapshot.lineX;
  state.varReview = {
    timer: 0,
    duration: DIRECTOR_VAR_REVEAL_SEC,
    stage: 'check',
    snapshot,
    offenderIdx: dirCue.scorerIdx,
    margin: resolveOffsideExcess(scorerX, snapshot.lineX, isH),
    fromDirector: true,
    spotX: scorerX,
    spotY: snapshot.attackerY[dirCue.scorerIdx] ?? 0.5,
  };
  dirCue.varOffsideLineX = snapshot.lineX;
  state.stats.offsideVarReviews = (state.stats.offsideVarReviews ?? 0) + 1;
}

/**
 * v12.48 hands a highlight back to live play without spending its event: the ball is dead beyond a
 * line (the referee's normal throw-in / corner / goal kick follows) or the cue overran. The match
 * event stays scheduled, so the highlight re-stages from the restart (never a ball nobody can reach).
 */
function releaseDirectorCueForRestart(state: PitchSimState, dirCue: DirectorCueState, outOfPlay = false): void {
  const releases = state.directorCueReleases ?? (state.directorCueReleases = {});
  // v12.52 out-of-play hand-backs are counted apart from overruns (each has its own cap)
  const releaseKey = outOfPlay ? directorOutReleaseKey(dirCue.key) : dirCue.key;
  releases[releaseKey] = (releases[releaseKey] ?? 0) + 1;
  state.handledEventKeys.delete(dirCue.key);
  state.director = null;
  state.localPaceMult = 1.0;
  state.goalRipple = null;
  state.activeDuel = null;
  state.activeSkillMove = null;
  state.carrierHoldTimer = 0;
  state.stats.directorDeadBallReleases = (state.stats.directorDeadBallReleases ?? 0) + 1;
}

/** v12.79 re-reads both sides' finishing / keeper outlooks from the players on the pitch. */
function refreshLiveConversion(state: PitchSimState): void {
  const c = resolveLiveConversionPair(state.homeAgents, state.awayAgents);
  state.liveConvHome = c.home;
  state.liveConvAway = c.away;
}

/**
 * v12.86 how many live attacks a side builds in the part of the half being played. It follows the side's
 * chance volume for it - the expectation both sides' players, tactics, chemistry and managers give (no
 * draw: nothing about the half is decided), v12.79 in this match-up's own conversion - but only in part
 * (LIVE_ATTACK_VOLUME_STRENGTH_EXP): the pitch's own players do the rest (a better side's moves, finishers
 * and keeper are better there), and following it in full would count that edge twice. It is read from
 * the plan alone: what the half produces never changes it (until v12.85 a side short of its volume was
 * given more attacks and a side ahead of it fewer).
 */
export function resolveLiveAttackPlanned(state: PitchSimState, isHome: boolean): number {
  const pace = isHome
    ? state.liveXgPaceHome / (state.liveConvHome ?? 1)
    : state.liveXgPaceAway / (state.liveConvAway ?? 1);
  const spanMin = Math.max(1, state.endMinute - state.startMinute);
  const rel = Math.max(0, pace) / spanMin / (LIVE_ATTACK_REF_HALF_XG / 45);
  return LIVE_ATTACKS_PER_HALF_REF * Math.pow(rel, LIVE_ATTACK_VOLUME_STRENGTH_EXP) * (spanMin / 45);
}

/** v12.86 an average side's chance volume for a half (xG) ... */
export const LIVE_ATTACK_REF_HALF_XG = 0.6;

/** The least chance volume a side plans for a 45-minute half (xG). */
export const LIVE_XG_PACE_FLOOR_PER_HALF = 0.2;

/**
 * v12.87 that floor for the minutes a live period actually spans: a 45-minute half keeps 0.2, extra
 * time's 14 minutes and a half joined late get their share. (A flat 0.2 lifted most sides in extra time
 * - 85 of 100 measured halves - to an average side's rate, flattening the gap between them.)
 */
export function resolveLiveXgPaceFloor(startMinute: number, endMinute: number): number {
  const spanMin = Math.max(1, endMinute - startMinute);
  return LIVE_XG_PACE_FLOOR_PER_HALF * Math.min(1, spanMin / 45);
}
/**
 * ... and the live attacks it builds in one (v15.5: 7.5 before; a man through on goal now runs on and
 * finishes, so fewer of them make the same score) ...
 */
export const LIVE_ATTACKS_PER_HALF_REF = 6.4;
/** ... and how far a side's count follows its volume against that (1 = in full, 0 = not at all). */
export const LIVE_ATTACK_VOLUME_STRENGTH_EXP = 0.6;

/** v12.55 about as many live attacks as a half's open play can hold (both sides together). */
export const LIVE_ATTACKS_PER_HALF_CAP = 26;
/** v12.55 how hard a side commits to a live attack (attack / counter-sprint urgency, 0..1). */
export const LIVE_ATTACK_COMMIT_URGENCY = 0.9;
/** v12.55 a solo run is only on for a carrier who dribbles this well. */
export const LIVE_ATTACK_SOLO_MIN_DRI = 82;

/**
 * v12.57 the weight of a solo run among a side's live moves, by the carrier's dribbling: a logistic
 * centred on `LIVE_ATTACK_SOLO_MIN_DRI` (the v12.56 gate, now the mid-point): 74 ~0.02, 78 ~0.07,
 * 82 ~0.19, 86 ~0.31, 90 ~0.36.
 */
export function resolveLiveSoloPlanWeight(dri: number): number {
  const w = 0.38 / (1 + Math.exp(-(dri - LIVE_ATTACK_SOLO_MIN_DRI) / 2.8));
  return dri < 68 ? 0 : w;
}

/**
 * v12.57 one draw picks the trick he takes a man on with: the elastico / the nutmeg grow with dribbling,
 * the step-over burst with pace, the phantom and the Marseille turn are the rest - weights, not gates.
 */
export function pickWeightedTakeOnSkillId(u: number, dri: number, pac: number): PitchSkillMoveId {
  const elite = 1 / (1 + Math.exp(-(dri - 85.5) / 1.6));
  const quick = (1 - elite) / (1 + Math.exp(-(pac - 79.5) / 2));
  const rest = Math.max(0, 1 - elite - quick);
  const r = clamp(u, 0, 0.999999);
  if (r < elite * 0.55) return 'elastico';
  if (r < elite) return 'nutmeg_poke';
  if (r < elite + quick) return 'stepover_burst';
  return r < elite + quick + rest * 0.5 ? 'phantom_dribble' : 'marseille_turn';
}
/** v12.78 live-attack route weight per finishing level: early shots / crosses up, the last pass down. */
export const FINISHING_ORDER_ROUTE_GAIN: Readonly<Partial<Record<AttackRouteId, number>>> = {
  cut_inside_curler: 1.4,
  early_cross: 0.6,
  cutback: -0.4,
  tiki_taka_triangle: -0.4,
};

/** Multiplier on one live-attack route's weight for a finishing shift (-2..+2). */
export function resolveFinishingOrderRouteMult(route: AttackRouteId, finishing: number): number {
  const g = FINISHING_ORDER_ROUTE_GAIN[route] ?? 0;
  if (g === 0 || finishing === 0) return 1;
  return clamp(1 + g * finishing, 0.25, 2.8);
}

/** v12.82.0 the 1v1 focal point on the ball goes himself (the solo run) this much more often. */
export const LIVE_CUE_FOCAL_SOLO_MULT = 2.5;

/** v12.82.0 solo-run weight multiplier of a live move for the carrier's focal-point job. */
export function resolveLiveCueSoloFocalMult(p: Pick<PlayerAgentState['profile'], 'isFocalPoint' | 'focalMode'>): number {
  return p.isFocalPoint && p.focalMode === 'iso_crack' ? LIVE_CUE_FOCAL_SOLO_MULT : 1;
}

/** v12.55 a side builds no live attack from deeper than this (its own third: it plays out first). */
export const LIVE_ATTACK_MIN_DEPTH = 0.3;

type LiveAttackPlan = { pattern: HighlightPatternId; route: AttackRouteId; w: number };

/** v12.55 the moves a side plays, by its identity (Barça triangles, Wenger one-touch into the box ...). */
function resolveLiveAttackPlans(
  doctrine: TeamTacticalDoctrine,
  dribbleRating: number | null,
  soloLicense = 1,
): LiveAttackPlan[] {
  const t = doctrine.tactic;
  const plans: LiveAttackPlan[] =
    t === 'possession'
      ? [
          { pattern: 'through_ball_1v1', route: 'tiki_taka_triangle', w: 0.36 },
          { pattern: 'cutback_finish', route: 'cutback', w: 0.24 },
          { pattern: 'through_ball_1v1', route: 'through_ball', w: 0.18 },
          { pattern: 'cut_inside_curler', route: 'cut_inside_curler', w: 0.1 },
          { pattern: 'u_buildup_switch', route: 'u_buildup_switch', w: 0.12 },
        ]
      : t === 'gegenpressing' || t === 'counter'
        ? [
            { pattern: 'through_ball_1v1', route: 'through_ball', w: 0.42 },
            { pattern: 'cutback_finish', route: 'cutback', w: 0.22 },
            { pattern: 'wing_cross_header', route: 'early_cross', w: 0.12 },
            { pattern: 'cut_inside_curler', route: 'cut_inside_curler', w: 0.1 },
            { pattern: 'through_ball_1v1', route: 'tiki_taka_triangle', w: 0.14 },
          ]
        : t === 'wingplay'
          ? [
              { pattern: 'wing_cross_header', route: 'early_cross', w: 0.38 },
              { pattern: 'cutback_finish', route: 'cutback', w: 0.34 },
              { pattern: 'through_ball_1v1', route: 'through_ball', w: 0.14 },
              { pattern: 'u_buildup_switch', route: 'u_buildup_switch', w: 0.14 },
            ]
          : [
              { pattern: 'through_ball_1v1', route: 'through_ball', w: 0.26 },
              { pattern: 'cutback_finish', route: 'cutback', w: 0.26 },
              { pattern: 'wing_cross_header', route: 'early_cross', w: 0.18 },
              { pattern: 'through_ball_1v1', route: 'tiki_taka_triangle', w: 0.14 },
              { pattern: 'cut_inside_curler', route: 'cut_inside_curler', w: 0.1 },
              { pattern: 'u_buildup_switch', route: 'u_buildup_switch', w: 0.06 },
            ];
  // v12.78 the finishing order: an early side bends it from the D and crosses early, a side that works
  // it in plays the cut-back and the last combination instead
  const finishing = doctrine.styleShift?.finishing ?? 0;
  if (finishing !== 0) {
    for (const p of plans) p.w *= resolveFinishingOrderRouteMult(p.route, finishing);
  }
  // v12.56 the better he dribbles, the more often he goes himself (a top dribbler about one in four).
  // v12.57 a smooth curve, no DRI gate: an 80 goes now and then, a 90 about one move in four
  // v12.76 times his individual licence: the side's game, his position and style, the freedom level
  if (dribbleRating !== null) {
    const w = resolveLiveSoloPlanWeight(dribbleRating) * soloLicense;
    if (w > 0.005) plans.push({ pattern: 'through_ball_1v1', route: 'solo_dribble', w });
  }
  return plans;
}

/** v12.55 where a live attack's runner is found (attack depth): 9-13 m out, the curler at the D. */
function resolveLiveAttackFinishDepth(route: AttackRouteId): number {
  switch (route) {
    case 'cut_inside_curler':
      return 0.83;
    case 'u_buildup_switch':
      return 0.87;
    case 'solo_dribble':
      return 0.88;
    case 'early_cross':
      return 0.91;
    case 'cutback':
      return 0.9;
    default:
      return 0.89;
  }
}

/**
 * v12.86 the share of a half's clock time a side has the ball where a live attack can start (about what
 * the pitch gives either side, strong or weak): its planned attacks are spread over that much time.
 */
export const LIVE_ATTACK_ELIGIBLE_SHARE = 0.08;
/** v12.55 never more often than this (attack starts per second of eligible play). */
export const LIVE_ATTACK_MAX_HAZARD_PER_SEC = 6;

/** Weighted pick of an outfield slot (weights <= 0 are never picked). */
function pickWeightedSlot(state: PitchSimState, agents: PlayerAgentState[], weight: (a: PlayerAgentState) => number): number {
  let total = 0;
  const ws: number[] = [];
  for (let i = 0; i < agents.length; i += 1) {
    const w = i === 0 || agents[i].sentOff ? 0 : Math.max(0, weight(agents[i]));
    ws.push(w);
    total += w;
  }
  if (total <= 0) return 9;
  let r = nextSimRng(state) * total;
  for (let i = 0; i < ws.length; i += 1) {
    r -= ws[i];
    if (r <= 0 && ws[i] > 0) return i;
  }
  return ws.findIndex((w) => w > 0);
}

/**
 * v12.55 live-resolved match: a side on the ball builds a real attack now and then. How often follows
 * its chance volume for the half (its strength) and how much of the ball it has; what it builds follows
 * its identity; how it ends is never decided - the defending side defends it as in open play and the
 * finish is the honest strike.
 */
function stepLiveChanceFlow(state: PitchSimState): void {
  if (
    state.director ||
    state.restart ||
    state.kickoffPending ||
    state.sceneCut ||
    state.cardFoul ||
    state.varReview ||
    state.whistlePauseTimer > 0 ||
    (state.kickoffCalmTimer ?? 0) > 0 ||
    state.activeSkillMove ||
    state.activeDuel
  ) {
    return;
  }
  const ball = state.ball;
  const dt = FIXED_DT * state.localPaceMult;
  state.liveFlowSec += dt;
  if (ball.ownerIdx === null || ball.ownerTeamIsHome === null || ball.ownerIdx === 0) return;
  // v12.56 added time counts: the half's end is its last minute plus what is left on the board
  const effectiveEnd = resolveEffectiveHalfEndMinute(state);
  const minuteNow = state.matchMinuteFloat + (state.addedTime?.playedMinutes ?? 0);
  if (minuteNow >= effectiveEnd - 0.4) return;
  const isHome = ball.ownerTeamIsHome;
  if (state.carrierHoldTimer < 0.05) return;
  if (getAttackDepth(isHome, ball.x) < LIVE_ATTACK_MIN_DEPTH) return;
  if (isHome) state.liveEligibleSecHome += dt;
  else state.liveEligibleSecAway += dt;
  // v12.86 open loop: a steady rate while the side has the ball where a move can start - its planned
  // attacks over the time either side usually has it there. A side that keeps the ball up there builds
  // more, one pinned back fewer; the chances it has made so far change nothing.
  const started = isHome ? state.liveAttacksHome : state.liveAttacksAway;
  const planned = resolveLiveAttackPlanned(state, isHome);
  // the attacks a half can hold are few: both sides share the cap by their planned volumes
  const capShare =
    (LIVE_ATTACKS_PER_HALF_CAP * planned) / Math.max(1e-6, planned + resolveLiveAttackPlanned(state, !isHome));
  if (started >= capShare) return;
  const spanSec = Math.max(1, state.endMinute - state.startMinute) * resolveSimSecondsPerMinute(state);
  const hazardPerSec = Math.min(LIVE_ATTACK_MAX_HAZARD_PER_SEC, planned / (spanSec * LIVE_ATTACK_ELIGIBLE_SHARE));
  if (nextSimRng(state) >= hazardPerSec * dt) return;
  activateLiveAttackCue(state, isHome);
}

function activateLiveAttackCue(state: PitchSimState, isHome: boolean): void {
  const atkAgents = isHome ? state.homeAgents : state.awayAgents;
  const doctrine = isHome ? state.homeDoctrine : state.awayDoctrine;
  const carrierIdx = state.ball.ownerIdx ?? -1;
  const carrierNow = carrierIdx > 0 ? atkAgents[carrierIdx] : undefined;
  // a solo run is the man on the ball taking them on himself (a dribbler with room in front of him)
  const carrierDribbles =
    carrierNow !== undefined &&
    carrierNow.profile.position !== 'DF' &&
    resolveLiveSoloPlanWeight(carrierNow.profile.attrs.dri) > 0.005 &&
    getAttackDepth(isHome, carrierNow.x) >= 0.5;
  const plans = resolveLiveAttackPlans(
    doctrine,
    carrierDribbles ? carrierNow.profile.attrs.dri : null,
    carrierDribbles
      ? resolveIndividualLicense(carrierNow.profile, doctrine) * resolveLiveCueSoloFocalMult(carrierNow.profile)
      : 1,
  );
  let r = nextSimRng(state) * plans.reduce((a, p) => a + p.w, 0);
  let plan = plans[0];
  for (const p of plans) {
    r -= p.w;
    if (r <= 0) {
      plan = p;
      break;
    }
  }
  // the man who plays the final ball: the move starts where play is - the man on the ball now, unless
  // he is a defender who cannot pass it (then the playmaker comes to him for it)
  const carrierPasses =
    carrierNow !== undefined && (carrierNow.profile.position !== 'DF' || carrierNow.profile.attrs.pas >= 76);
  // the finisher: forwards first, then the attacking midfielders, each by his finishing (the solo run's
  // is the dribbler himself; otherwise never the man on the ball, who plays it)
  const scorerIdx =
    plan.route === 'solo_dribble' && carrierNow
      ? carrierIdx
      : pickWeightedSlot(state, atkAgents, (a) => {
          if (carrierPasses && a.slotIndex === carrierIdx) return 0;
          const pos = a.profile.position;
          const sub = a.profile.subPosition;
          const base = pos === 'FW' ? 3 : sub === 'CAM' || sub === 'LM' || sub === 'RM' ? 1.3 : pos === 'MF' ? 0.55 : 0.08;
          return base * Math.pow(a.profile.attrs.sho / 75, 2);
        });
  const carrierCanPlayIt = carrierPasses && carrierIdx !== scorerIdx;
  const assisterIdx = carrierCanPlayIt
    ? carrierIdx
    : pickWeightedSlot(state, atkAgents, (a) => {
        if (a.slotIndex === scorerIdx) return 0;
        const pos = a.profile.position;
        const base = pos === 'MF' ? 2 : pos === 'FW' ? 1.2 : 0.5;
        const near = Math.max(0.2, 1 - Math.hypot(a.x - state.ball.x, a.y - state.ball.y) * 3);
        return base * Math.pow(a.profile.attrs.pas / 75, 2) * near;
      });
  const scorer = atkAgents[scorerIdx];
  const assister = atkAgents[assisterIdx];
  const n = (isHome ? state.liveAttacksHome : state.liveAttacksAway) + 1;
  if (isHome) state.liveAttacksHome = n;
  else state.liveAttacksAway = n;
  const key = `liveatk:${state.half}:${isHome ? 'h' : 'a'}${n}`;
  const event: MatchEvent = {
    minute: Math.max(state.startMinute + 1, Math.ceil(state.matchMinuteFloat)),
    half: state.half,
    type: 'chance',
    teamId: isHome ? state.homeTeamId : state.awayTeamId,
    scorerId: scorer?.profile.playerId,
    scorerName: scorer?.profile.name,
    assistId: assister?.profile.playerId,
    assistName: assister?.profile.name,
    highlightPattern: plan.pattern,
    attackRoute: plan.route,
    highlightOutcome: 'save',
    description: '',
  };
  activateDirectorCue(state, { key, event });
  const cue = state.director as DirectorCueState | null;
  if (!cue) return;
  cue.live = true;
  // v15.5 the side's own one-touch game comes before the final ball (a possession side plays three or so)
  const quick = resolveTacticIdentityProfile(doctrine, readTeamGear(state, isHome)).firstTime;
  cue.comboLeft = resolveComboPassCount(plan.route, quick.oneTouch, quick.chainMax, nextSimRng(state));
  cue.minShotDepth = resolveLiveAttackFinishDepth(plan.route) - 0.015;
  // the side commits men forward for it (full-backs on, midfielders into the box, the tempo up); its
  // shape comes back the moment the move is over (endLiveAttackCue)
  noteAttackRoute(state, isHome, plan.route);
  const committed = commitDoctrineToLiveAttack(doctrine);
  if (isHome) state.homeDoctrine = committed;
  else state.awayDoctrine = committed;
  state.stats.liveAttacks = (state.stats.liveAttacks ?? 0) + 1;
}

/** v12.55 a live attack's final ball is played when the runner is on it this long before any defender ... */
export const LIVE_ATTACK_DELIVERY_MIN_MARGIN = 0.06;
/** ... the worst head start he will still risk it on once he has waited (a 50-50 ball into the box) ... */
export const LIVE_ATTACK_DELIVERY_CONTESTED_MARGIN = -0.3;

/** v12.55 the head start a live final ball needs after the passer has waited `heldSec` for it. */
export function resolveLiveFinalBallMinMargin(heldSec: number): number {
  const t = clamp((heldSec - 0.35) / 1.0, 0, 1);
  return lerp(LIVE_ATTACK_DELIVERY_MIN_MARGIN, LIVE_ATTACK_DELIVERY_CONTESTED_MARGIN, t);
}
/** ... and with nothing on after this long he keeps it and plays on. */
export const LIVE_ATTACK_DELIVERY_MAX_HOLD_SEC = 1.8;

/** v12.55 the longest a live attack may run before play is simply left to itself (s). */
export const LIVE_ATTACK_MAX_SEC = 7.5;

/**
 * v12.55 a live attack ends: its finisher has struck the ball, the defending side has won it, it went
 * out of play or it ran too long. Play goes on as it stands (nothing is reset or re-staged).
 */
/** v12.55 live attack finish: the runner strikes it from inside this depth (about 17 m) ... */
export const LIVE_ATTACK_STRIKE_MIN_DEPTH = 0.835;
/** ... at once when a defender is this close (m), after this long with it anywhere in range ... */
export const LIVE_ATTACK_PRESSURE_STRIKE_M = 2.4;
export const LIVE_ATTACK_STRIKE_AFTER_SEC = 1.0;
/** ... and with no shot on after this long (plus his carry to the spot) the move is open play again. */
export const LIVE_ATTACK_HANDOFF_SEC = 1.6;
/** v12.55 the pace a runner carries it in at, for his finish budget (m/s). */
export const LIVE_ATTACK_CARRY_MS = 6.5;

/** v12.55 nobody free: the man on the ball has a go himself from where he is if it is this good a chance. */
export const LIVE_ATTACK_PASSER_STRIKE_MIN_XG = 0.06;

/** v12.55 the passer found nobody free: in range, with a sight of goal, he has a go himself. */
function tryLivePasserStrike(state: PitchSimState, dirCue: DirectorCueState, passer: PlayerAgentState): boolean {
  const isH = dirCue.isHomeAttack;
  const b = state.ball;
  if (b.ownerTeamIsHome !== isH || b.ownerIdx !== passer.slotIndex) return false;
  if (isZeroAngleShotSpot(b.x, b.y, isH)) return false;
  if (estimateLiveShotXg({ isHome: isH, x: b.x, y: b.y }) < LIVE_ATTACK_PASSER_STRIKE_MIN_XG) return false;
  dirCue.scorerIdx = passer.slotIndex;
  triggerDirectorShot(state, dirCue, passer);
  return true;
}

/** v12.55 the passer looks for the final ball once he has been on it this long anywhere ... */
export const LIVE_ATTACK_LOOK_UP_SEC = 0.45;
/** ... looking again every this long while he waits for a man to come free. */
export const LIVE_ATTACK_LOOK_EVERY_SEC = 0.1;

/**
 * v12.55 a live attack's final ball is played to the man who was free: he becomes the move's runner
 * (into his stride / feet, weighted so he meets it) and the move goes on from his touch.
 */
function launchLiveFinalBall(
  state: PitchSimState,
  dirCue: DirectorCueState,
  passer: PlayerAgentState,
  receiver: PlayerAgentState,
  target: SimVec2,
  flightType: BallFlightType,
  lineXAtKick: number,
  chance: number,
): void {
  const isH = dirCue.isHomeAttack;
  dirCue.scorerIdx = receiver.slotIndex;
  dirCue.routeSubStep = 1;
  // a ball that opens the goal up is the highlight: the slow-motion starts with the pass, not the result
  const momentKind = resolveLiveFinalBallMomentKind(isH, passer, target, flightType, chance);
  // v15.5 a ball in behind that a defender gets to as well is no highlight (one in two was cut out in slow motion)
  if (momentKind && (flightType !== 'through_ball' || isThroughRaceWon(state, isH, receiver, target))) beginLiveMoment(state, momentKind, isH, receiver.slotIndex, chance);
  const ctrl: SimVec2 =
    flightType === 'cross'
      ? { x: atkX(isH, 0.87), y: lerp(state.ball.y, target.y, 0.45) }
      : { x: (state.ball.x + target.x) * 0.5, y: (state.ball.y + target.y) * 0.5 };
  launchBallFlight({
    state,
    flightType,
    fromX: state.ball.x,
    fromY: state.ball.y,
    toX: target.x,
    toY: target.y,
    ctrlX: ctrl.x,
    ctrlY: ctrl.y,
    targetTeamIsHome: isH,
    targetIdx: receiver.slotIndex,
    passerIsHome: isH,
    passerIdx: passer.slotIndex,
    minDuration:
      resolveRunnerReachSec(receiver, target, Math.max(0.08, receiver.profile.baseMaxSpeed) * 1.1) +
      DIRECTOR_DELIVERY_WEIGHT_SLACK_SEC,
    arcColor: flightType === 'cross' ? '#bae6fd' : '#34d399',
  });
  noteDirectorAssistLine(state, dirCue, receiver, lineXAtKick);
  // his marker reads it a beat late (the run off his shoulder): flat-footed for that beat
  const defAgents = isH ? state.awayAgents : state.homeAgents;
  for (const d of defAgents) {
    if (d.slotIndex === 0 || d.sentOff) continue;
    if (meterDist(d.x - receiver.x, d.y - receiver.y) > LIVE_RUN_MARKER_RADIUS_M) continue;
    d.wrongFootedTimer = Math.max(d.wrongFootedTimer, resolveLiveMarkerLagSec(d, receiver));
  }
  state.stats.liveFinalBalls = (state.stats.liveFinalBalls ?? 0) + 1;
}

/** v15.5 a runner gets to the ball this much (s) ahead of every defender: he is away. */
export const THROUGH_RACE_MARGIN_SEC = 0.3;
const THROUGH_RACE_RUN_MS = 8;
const THROUGH_RACE_TURN_SEC = 0.35;

/** v15.5 nobody but the keeper can get to the ball in behind before the man it is meant for. */
export function isThroughRaceWon(
  state: Pick<PitchSimState, 'homeAgents' | 'awayAgents'>,
  isHomeAttack: boolean,
  runner: Pick<PlayerAgentState, 'x' | 'y'>,
  target: SimVec2,
): boolean {
  const his = meterDist(target.x - runner.x, target.y - runner.y) / THROUGH_RACE_RUN_MS;
  const defs = isHomeAttack ? state.awayAgents : state.homeAgents;
  return defs.every(
    (d) =>
      d.slotIndex === 0 ||
      d.sentOff ||
      // already turned towards his own goal and goal-side: he needs no turn
      meterDist(target.x - d.x, target.y - d.y) / THROUGH_RACE_RUN_MS +
        (getAttackDepth(isHomeAttack, d.x) > getAttackDepth(isHomeAttack, runner.x) ? 0 : THROUGH_RACE_TURN_SEC) >=
        his + THROUGH_RACE_MARGIN_SEC,
  );
}

/** v15.5 a quick ball of the combination wrong-foots the men near the passer for this long (s). */
const COMBO_WRONG_FOOT_SEC = 0.34;
const COMBO_WRONG_FOOT_M = 5;

/**
 * v15.5 the one-touch balls before the final one. True while the combination is running (the ball is on
 * its way to the next man, or the carrier is still bringing it up to where it starts).
 */
function stepLiveCombination(
  state: PitchSimState,
  dirCue: DirectorCueState,
  passer: PlayerAgentState,
  onBall: boolean,
  dt: number,
): boolean {
  if (!dirCue.comboLeft) return false;
  const played = dirCue.comboPlayed ?? 0;
  const isH = dirCue.isHomeAttack;
  const atk = isH ? state.homeAgents : state.awayAgents;
  const def = isH ? state.awayAgents : state.homeAgents;
  const defDoctrine = isH ? state.awayDoctrine : state.homeDoctrine;
  const lineX = computeOffsideLineX(def, state.ball.x, isH);
  // two men come to offer round the man on the ball (round the spot he meets it while it is on its way)
  const coming = !onBall && state.ball.ownerIdx === null && state.ball.passTargetIdx === passer.slotIndex;
  const around = coming ? { x: state.ball.destX, y: state.ball.destY } : { x: passer.x, y: passer.y };
  if (state.simTime - (dirCue.comboSupportAt ?? -1) >= COMBO_SUPPORT_EVERY_SEC) {
    dirCue.comboSupportAt = state.simTime;
    dirCue.comboSupport = pickComboSupport({
      around,
      holderIdx: passer.slotIndex,
      runnerIdx: dirCue.scorerIdx,
      attackers: atk,
      defenders: def,
      attackIsHome: isH,
      maxDepthX: lineX - (isH ? 0.008 : -0.008),
      laneSafety: (to) => evaluateRestartLaneSafety(around, to, def, defDoctrine),
    });
  }
  for (const s of dirCue.comboSupport ?? []) {
    const mate = atk[s.idx];
    if (mate.sentOff || mate.slotIndex === passer.slotIndex) continue;
    applyAgentSteering({
      agent: mate,
      targetX: s.to.x,
      targetY: s.to.y,
      sprintDemand: 1,
      teammates: atk,
      doctrine: isH ? state.homeDoctrine : state.awayDoctrine,
      dt,
      jockeyBallPos: { x: state.ball.x, y: state.ball.y },
      speedBoost: 1.18,
    });
    mate.directorSteerAt = state.simTime;
  }
  // the last ball is still on its way to him
  if (!onBall) return played > 0 && state.ball.ownerIdx === null;
  if (played === 0 && getAttackDepth(isH, passer.x) < COMBO_START_DEPTH && dirCue.stageTimer < COMBO_CARRY_MAX_SEC) return true;
  const from = { x: state.ball.x, y: state.ball.y };
  const pick = pickComboPass({
    passer,
    from,
    attackers: atk,
    defenders: def,
    attackIsHome: isH,
    cameFrom: dirCue.comboFrom ?? -1,
    returnsLeft: dirCue.comboReturned !== true,
    runnerIdx: dirCue.scorerIdx,
    isOnside: (a) => !isInOffsidePosition(a.x, lineX, isH),
    laneSafety: (to) => evaluateRestartLaneSafety(from, to, def, defDoctrine),
  });
  if (!pick) {
    // nobody close is free yet: he gives them a moment, then it is the final ball he looks for
    dirCue.comboWaitSec = (dirCue.comboWaitSec ?? 0) + dt;
    if (dirCue.comboWaitSec < (played === 0 ? COMBO_SETUP_MAX_SEC : COMBO_HOLD_MAX_SEC)) return true;
    dirCue.comboLeft = 0;
    return false;
  }
  dirCue.comboWaitSec = 0;
  dirCue.comboSupportAt = undefined;
  const mate = atk[pick.idx];
  launchBallFlight({
    state,
    flightType: 'ground_pass',
    fromX: from.x,
    fromY: from.y,
    toX: pick.to.x,
    toY: pick.to.y,
    targetTeamIsHome: isH,
    targetIdx: mate.slotIndex,
    passerIsHome: isH,
    passerIdx: passer.slotIndex,
    speedOverride: ONE_TOUCH_PASS_SPEED,
    arcColor: '#34d399',
    passPattern: 'one_two_wall',
  });
  state.stats.passesAttempted += 1;
  state.lastPasserIsHome = isH;
  state.lastPasserIdx = passer.slotIndex;
  // he spins off into space after it, the men round him are a beat late
  passer.postPassMoveTimer = Math.max(passer.postPassMoveTimer ?? 0, 1.1);
  for (const d of def) {
    if (d.slotIndex === 0 || d.sentOff || meterDist(d.x - passer.x, d.y - passer.y) > COMBO_WRONG_FOOT_M) continue;
    d.wrongFootedTimer = Math.max(d.wrongFootedTimer, COMBO_WRONG_FOOT_SEC);
  }
  dirCue.comboReturned = dirCue.comboReturned === true || mate.slotIndex === dirCue.comboFrom;
  dirCue.comboFrom = passer.slotIndex;
  dirCue.assisterIdx = mate.slotIndex;
  // the runner became a wall: the man who gave it makes the run instead
  if (mate.slotIndex === dirCue.scorerIdx) dirCue.scorerIdx = passer.slotIndex;
  dirCue.comboLeft -= 1;
  dirCue.comboPlayed = played + 1;
  dirCue.liveLookAt = undefined;
  state.stats.liveComboPasses = (state.stats.liveComboPasses ?? 0) + 1;
  return true;
}

/** v12.55 a final ball worth this chance (the receiver's look at goal) starts the slow-motion. */
export const LIVE_FINAL_BALL_MOMENT_MIN_CHANCE = 0.16;

/**
 * v12.55 what kind of highlight a final ball is (null: an ordinary ball, no slow-motion).
 * v15.5 never a 1v1: that is read from the pitch once he really is through (`stepOneOnOne`).
 */
export function resolveLiveFinalBallMomentKind(
  isHomeAttack: boolean,
  passer: Pick<PlayerAgentState, 'x' | 'y'>,
  target: SimVec2,
  flightType: BallFlightType,
  chance: number,
): PitchLiveMoment['kind'] | null {
  if (chance < LIVE_FINAL_BALL_MOMENT_MIN_CHANCE) return null;
  const passerDepth = getAttackDepth(isHomeAttack, passer.x);
  const targetDepth = getAttackDepth(isHomeAttack, target.x);
  if (flightType === 'cross') return 'header';
  // v15.5 a ball in behind is a ball in behind: it only becomes a 1v1 once he really is through
  if (flightType === 'through_ball') return 'through_ball';
  // pulled back from the byline to a man arriving: the cutback
  if (passerDepth >= 0.88 && targetDepth < passerDepth - 0.015) return 'cutback';
  if (targetDepth >= 0.83) return 'box_combo';
  return null;
}

function endLiveAttackCue(
  state: PitchSimState,
  reason: 'shot' | 'turnover' | 'out' | 'timeout' | 'goal' | 'handoff' | 'foul' | 'offside',
): void {
  state.director = null;
  // the men it committed get back into the side's shape
  refreshLiveUrgencyDoctrines(state);
  state.localPaceMult = 1.0;
  state.goalRipple = null;
  state.carrierHoldTimer = 0;
  const ends = (state.stats.liveAttackEnds ??= {});
  ends[reason] = (ends[reason] ?? 0) + 1;
}

// ============================================================================
// v12.56 take-ons: real duels in a live attack, runs past two or three men, the foul that stops one
// ============================================================================

/** v12.56 a live take-on is on once the man in front of him is this close (m: the defender has set
 * himself and the move carries the ball past him) ... */
export const LIVE_TAKE_ON_TRIGGER_M = 3.2;
/** ... he looks for that man this far ahead (m) ... */
export const LIVE_TAKE_ON_SCAN_M = 9;
/** ... and a run goes on at the next one when he steps across within this (m). */
export const LIVE_TAKE_ON_NEXT_M = 4.4;
/** v12.56 share of the duel-foul chance a beaten man drags the dribbler down with (a tactical foul). */
export const TAKE_ON_FOUL_SHARE = 2.8;
/**
 * v12.58 the beaten man goes for him as he is beaten (on the fake, ~3 m off on average): in reach he trips /
 * grabs at once, a few steps off he lunges and it is a foul only if he gets there; the urge is gone this far off (m).
 */
export const TAKE_ON_FOUL_MAX_GAP_M = 4.5;
/** v12.56 a run is over this long after its last beat (s) or once the ball has left him. */
/** v12.56 a live solo run goes at the man in front until it is this deep (into the box edge). */
export const LIVE_SOLO_ENGAGE_MAX_DEPTH = 0.8;
export const DRIBBLE_CHAIN_LINGER_SEC = 4;

/** The nearest goal-side outfielder in front of the dribbler (never a man he has already beaten). */
function findLiveTakeOnTarget(state: PitchSimState, scorer: PlayerAgentState, isH: boolean, withinM: number): PlayerAgentState | undefined {
  const defs = isH ? state.awayAgents : state.homeAgents;
  const chain = state.dribbleChain;
  const onRun = chain && chain.isHome === isH && chain.carrierIdx === scorer.slotIndex;
  const myDepth = getAttackDepth(isH, scorer.x);
  let best: PlayerAgentState | undefined;
  let bestM = withinM;
  for (const d of defs) {
    if (d.slotIndex === 0 || d.sentOff) continue;
    if (onRun && chain.beatenIdxs.includes(d.slotIndex)) continue;
    if (getAttackDepth(isH, d.x) < myDepth - 0.004) continue;
    const m = meterDist(d.x - scorer.x, d.y - scorer.y);
    if (m < bestM) {
      bestM = m;
      best = d;
    }
  }
  return best;
}

/** v12.56 the n-th take-on of his run this would be (1 when he is not on one). */
function resolveChainIndexFor(state: PitchSimState, isH: boolean, carrier: PlayerAgentState): number {
  const c = state.dribbleChain;
  if (!c || c.isHome !== isH || c.carrierIdx !== carrier.slotIndex) return 1;
  if (state.simTime - c.lastBeatAt > DRIBBLE_CHAIN_WINDOW_SEC) return 1;
  return c.count + 1;
}

/**
 * v12.56 a top dribbler who has just gone past one man goes at the next who steps across him.
 * v12.57 'go' / 'decline' / 'none': anyone has to deal with a man who steps right across him (the first
 * man of a move); on a run the next man is weighed once - his appetite (dribbling, tendency, legs),
 * faded per man already beaten, against a free team-mate in a better spot read by his football IQ.
 * A run that declines hands the ball to open play once the man is on him (a pass, a shot, a carry).
 */
function resolveChainNextTakeOn(
  state: PitchSimState,
  dirCue: DirectorCueState,
  scorer: PlayerAgentState,
  isH: boolean,
): 'go' | 'decline' | 'none' {
  if (state.activeSkillMove) return 'none';
  if (state.ball.ownerTeamIsHome !== isH || state.ball.ownerIdx !== scorer.slotIndex) return 'none';
  if (getAttackDepth(isH, scorer.x) >= 0.9) return 'none';
  const c = state.dribbleChain;
  const onRun =
    c !== null &&
    c !== undefined &&
    c.isHome === isH &&
    c.carrierIdx === scorer.slotIndex &&
    state.simTime - c.lastBeatAt <= DRIBBLE_CHAIN_WINDOW_SEC;
  if (!onRun) return findLiveTakeOnTarget(state, scorer, isH, LIVE_TAKE_ON_TRIGGER_M) !== undefined ? 'go' : 'none';
  if (c.count >= DRIBBLE_CHAIN_MAX) return 'none';
  const appetite = resolveChainDribbleAppetite(scorer.profile, scorer.staminaPct);
  // the hungrier he is, the further ahead he looks for the next man
  const target = findLiveTakeOnTarget(state, scorer, isH, lerp(LIVE_TAKE_ON_TRIGGER_M, LIVE_TAKE_ON_NEXT_M, appetite));
  if (!target) return 'none';
  if (dirCue.chainRollIdx !== target.slotIndex) {
    const atk = isH ? state.homeAgents : state.awayAgents;
    const defs = isH ? state.awayAgents : state.homeAgents;
    const selfXg = estimateLiveShotXg({ isHome: isH, x: scorer.x, y: scorer.y });
    const p = resolveChainContinueChance({
      appetite,
      chainIndex: c.count + 1,
      iq: resolveAgentFootballIq(scorer.profile),
      betterOption01: resolveBetterPlacedMate01(scorer, isH, atk, defs, selfXg),
      dribbleBias: scorer.profile.dribbleBias,
    });
    dirCue.chainRollIdx = target.slotIndex;
    dirCue.chainRollGo = nextSimRng(state) < p;
    if (!dirCue.chainRollGo) state.stats.dribbleChainDeclines = (state.stats.dribbleChainDeclines ?? 0) + 1;
  }
  if (dirCue.chainRollGo) return 'go';
  return meterDist(target.x - scorer.x, target.y - scorer.y) <= LIVE_TAKE_ON_TRIGGER_M ? 'decline' : 'none';
}

function pickTakeOnSkill(state: PitchSimState, scorer: PlayerAgentState): PitchSkillMoveId {
  return pickWeightedTakeOnSkillId(nextSimRng(state), scorer.profile.attrs.dri, resolveAttrPac(scorer.profile.attrs));
}

/**
 * v12.56 live solo run, the engage stage: he drives at goal; once the man in front of him is close the
 * take-on is a real duel against that man (it can fail: the ball is his), and with nobody in front
 * of him the run just carries on into the drive.
 */
function stepLiveSoloEngage(state: PitchSimState, dirCue: DirectorCueState, scorer: PlayerAgentState, isH: boolean): void {
  if (state.activeSkillMove) return;
  const target = findLiveTakeOnTarget(state, scorer, isH, LIVE_TAKE_ON_SCAN_M);
  const gapM = target ? meterDist(target.x - scorer.x, target.y - scorer.y) : Infinity;
  if (target && gapM <= LIVE_TAKE_ON_TRIGGER_M) {
    const defs = isH ? state.awayAgents : state.homeAgents;
    const chosenSkillId = pickTakeOnSkill(state, scorer);
    const spec = SKILL_MOVE_CATALOG[chosenSkillId];
    const chainIndex = resolveChainIndexFor(state, isH, scorer);
    const doubleTeam = countDoubleTeamDefenders(scorer, defs, target.slotIndex);
    const beat =
      nextSimRng(state) <
      resolveTakeOnDuelProb({ carrier: scorer, defender: target, successBase: spec.successBase, chainIndex, doubleTeam });
    const lateralSign: -1 | 1 = target.y >= scorer.y ? -1 : 1;
    const dirSign = isH ? 1 : -1;
    state.activeSkillMove = {
      id: chosenSkillId,
      isHome: isH,
      actorIdx: scorer.slotIndex,
      defenderIdx: target.slotIndex,
      progress: 0,
      duration: spec.duration,
      lateralSign,
      beatDefender: beat,
      startX: scorer.x,
      startY: scorer.y,
      endX: clamp(scorer.x + dirSign * Math.max(0.06, spec.advanceX), 0.1, 0.9),
      endY: clamp(scorer.y + lateralSign * Math.max(0.04, spec.lateralDelta), 0.12, 0.88),
      ballStartX: state.ball.x,
      ballStartY: state.ball.y,
      stage: 'setup',
      spinPhase: 0,
      ballOffsetX: state.ball.x - scorer.x,
      ballOffsetY: state.ball.y - scorer.y,
      spritePose: spec.spritePose,
      fxCue: spec.fxCue,
      allowDuringDirector: true,
      liveDuel: true,
      chainIndex,
    };
    state.stats.skillMoveAttemptsById[chosenSkillId] += 1;
    // v12.82.0 the live solo duel is a take-on in his match record like one from open play
    if (isH) state.stats.takeOnsBySlotHome[scorer.slotIndex] += 1;
    else state.stats.takeOnsBySlotAway[scorer.slotIndex] += 1;
    setAgentPose(scorer, spec.spritePose, spec.duration + 0.04, spec.fxCue);
    triggerPitchCallout(state, spec.labelKo, scorer.x, scorer.y, isH, spec.fxCue, 1.15);
    dirCue.soloPhase = 'skill_beat';
    dirCue.soloSkillId = chosenSkillId;
    dirCue.soloDuelTimer = 0;
    return;
  }
  // nobody to beat: the run carries on toward the box
  if (!target || getAttackDepth(isH, scorer.x) >= LIVE_SOLO_ENGAGE_MAX_DEPTH || dirCue.stageTimer >= 1.1) {
    if (target && gapM <= LIVE_TAKE_ON_SCAN_M * 0.75 && dirCue.stageTimer < 1.8) return;
    const scorerDest = { x: atkX(isH, resolveLiveAttackFinishDepth('solo_dribble')), y: dirCue.targetY };
    dirCue.soloPhase = 'cut_in_drive';
    dirCue.soloDuelTimer = 0;
    dirCue.soloOrigin = { x: scorer.x, y: scorer.y };
    dirCue.soloWaypoint = { x: lerp(scorer.x, scorerDest.x, 0.45), y: scorerDest.y };
  }
}

/** v15.5 how readily a top dribbler who receives the final ball goes at the man in front of him. */
export const RECEIVER_TAKE_ON_SHARE = 0.7;
/** ... with that man this close (m), and not yet where he would simply hit it (attack depth). */
const RECEIVER_TAKE_ON_M = 4.4;
const RECEIVER_TAKE_ON_MAX_DEPTH = 0.87;

/** v15.5 the receiver has one man to beat: a dribbler goes past him with a trick, then finishes. */
function startReceiverTakeOn(state: PitchSimState, dirCue: DirectorCueState, scorer: PlayerAgentState, isH: boolean): boolean {
  if (dirCue.receiverWeighed || state.activeSkillMove || state.ball.z > 0.06) return false;
  if (bodyGapM(scorer, state.ball.x, state.ball.y) > DIRECTOR_KICK_REACH_M) return false;
  const depth = getAttackDepth(isH, scorer.x);
  if (depth < 0.56 || depth > RECEIVER_TAKE_ON_MAX_DEPTH) return false;
  const target = findLiveTakeOnTarget(state, scorer, isH, RECEIVER_TAKE_ON_M);
  if (!target) return false;
  dirCue.receiverWeighed = true;
  // the side's freedom level says how welcome that is
  const freedom = resolveFreedomImproviseGain(resolveAbsoluteFreedomLevel(isH ? state.homeDoctrine : state.awayDoctrine));
  const will = Math.min(0.95, RECEIVER_TAKE_ON_SHARE * freedom * resolveChainDribbleAppetite(scorer.profile, scorer.staminaPct));
  if (nextSimRng(state) >= will) return false;
  dirCue.attackRoute = 'solo_dribble';
  dirCue.soloPhase = 'engage_duel';
  dirCue.soloDuelTimer = 0;
  dirCue.stageTimer = 0;
  state.stats.receiverTakeOns = (state.stats.receiverTakeOns ?? 0) + 1;
  return true;
}

/**
 * v12.57 0..1 the will of a carrier with his way forward blocked to take the man on rather than recycle:
 * a logistic on dribbling around 80 (82 ~0.66, 86 ~0.88, 78 ~0.34, 74 ~0.12) plus the iso focal role
 * (v12.56: DRI 82+ or the iso focal point, a gate).
 */
export function resolveFrontBlockedTakeOnWill(profile: PlayerAgentState['profile']): number {
  const w = 1 / (1 + Math.exp(-(profile.attrs.dri - 80) / 3));
  return clamp(w + (profile.focalMode === 'iso_crack' ? 0.35 : 0), 0, 1);
}

/** v12.56 live attack: the defending side's cynical foul on the man breaking at them (per second, base) ... */
export const LIVE_TACTICAL_FOUL_HAZARD_PER_SEC = 4.2;
/** ... by a man level with or behind him and within this reach (m) ... */
export const LIVE_TACTICAL_FOUL_REACH_M = 2.2;
/** ... while he carries it forward at least this fast (m/s), between these attack depths. */
export const LIVE_TACTICAL_FOUL_MIN_PACE_MS = 2.2;
export const LIVE_TACTICAL_FOUL_MIN_DEPTH = 0.3;
export const LIVE_TACTICAL_FOUL_MAX_DEPTH = 0.8;

/**
 * v12.56 the tactical foul that stops a counter (Law 12: a caution for stopping a promising attack):
 * the man who has been caught level or beaten pulls the carrier back while the move is still in
 * midfield, more often for a combative side and when few of his team-mates are back.
 */
function tryLiveTacticalFoul(state: PitchSimState, dirCue: DirectorCueState, dt: number): boolean {
  const b = state.ball;
  const isH = dirCue.isHomeAttack;
  if (state.restart || state.freeKickCooldown > 0 || state.activeSkillMove || state.whistlePauseTimer > 0) return false;
  if (b.ownerTeamIsHome !== isH || b.ownerIdx === null || b.ownerIdx === 0) return false;
  const atk = isH ? state.homeAgents : state.awayAgents;
  const defs = isH ? state.awayAgents : state.homeAgents;
  const carrier = atk[b.ownerIdx];
  if (!carrier) return false;
  const depth = getAttackDepth(isH, carrier.x);
  if (depth < LIVE_TACTICAL_FOUL_MIN_DEPTH || depth > LIVE_TACTICAL_FOUL_MAX_DEPTH) return false;
  if (isInsideOwnPenaltyArea(!isH, carrier.x, carrier.y)) return false;
  const forwardMs = carrier.vx * (isH ? 1 : -1) * PITCH_LENGTH_M;
  if (forwardMs < LIVE_TACTICAL_FOUL_MIN_PACE_MS) return false;
  let fouler: PlayerAgentState | undefined;
  let bestM = LIVE_TACTICAL_FOUL_REACH_M;
  for (const d of defs) {
    if (d.slotIndex === 0 || d.sentOff || d.foulDownTimer) continue;
    // level with him or already past: the man in front tackles, he does not pull back
    if (getAttackDepth(isH, d.x) > depth + 0.012) continue;
    const m = meterDist(d.x - carrier.x, d.y - carrier.y);
    if (m < bestM) {
      bestM = m;
      fouler = d;
    }
  }
  if (!fouler) return false;
  // a promising attack: their men ahead of the ball against his team-mates still goal-side
  const goalSide = countGoalSideDefenders(state, !isH, fouler.slotIndex, carrier);
  let runnersAhead = 0;
  for (const a of atk) {
    if (a.slotIndex === 0 || a.slotIndex === carrier.slotIndex || a.sentOff) continue;
    if (getAttackDepth(isH, a.x) > depth - 0.02) runnersAhead += 1;
  }
  const overload = runnersAhead + 1 - goalSide;
  if (goalSide > 2 && overload < 0) return false;
  const doctrine = isH ? state.awayDoctrine : state.homeDoctrine;
  const aggression = resolveFoulAggression({
    def: fouler.profile.attrs.def,
    phy: fouler.profile.attrs.phy,
    staminaPct: fouler.staminaPct,
    ballWinner: fouler.profile.playstyles.includes('ball_winner'),
    tacticFoulMult: PITCH_TACTIC_FOUL_MULT[doctrine.tactic] ?? 1,
  });
  // a booked man thinks twice
  const booked = (state.discipline?.yellows[fouler.profile.playerId] ?? 0) > 0 ? 0.35 : 1;
  const fromBehind = isChallengeFromBehind(fouler, carrier) ? 1 : 0.45;
  const styleRoll = cosmeticRoll(state, 0x5f51 + fouler.slotIndex);
  const style: PitchFoulStyle = fromBehind >= 1 ? (styleRoll < 0.5 ? 'trip' : 'hold') : styleRoll < 0.6 ? 'hold' : 'shove';
  // v12.58 he goes for it when he is on the man: the urge fades with the gap past his reach (no foul
  // decided from metres away that the whistle then has to wait for)
  const prox = resolveLiveFoulProximity(bestM, resolveFoulContactReachM(style), LIVE_TACTICAL_FOUL_REACH_M);
  const hazard = LIVE_TACTICAL_FOUL_HAZARD_PER_SEC * aggression * (1 + Math.max(0, overload) * 0.25) * booked * prox;
  if (nextSimRng(state) >= hazard * dt) return false;
  // v12.58 the whistle goes on contact: in reach he is dragged down now, else the man lunges in first
  return commitLiveFoul(state, {
    foulerIsHome: !isH,
    foulerIdx: fouler.slotIndex,
    victimIdx: carrier.slotIndex,
    style,
    source: 'tactical',
    timer: 0,
    fromBehind,
    defenderBeaten: true,
    victimPaceMs: forwardMs,
  });
}

/** v12.58 a committed live foul goes in for this long at most; no contact by then and it is no foul. */
export const LIVE_FOUL_LUNGE_MAX_SEC = 0.6;
/** v12.58 the lunge's burst on top of his own run (share of his top pace). */
export const LIVE_FOUL_LUNGE_BURST = 0.8;

/**
 * v12.58 how much a man wants to go in, by the gap to the one he would foul (m): all of it within his
 * reach of that kind of foul, easing (smoothstep) to nothing at `maxM`.
 */
export function resolveLiveFoulProximity(gapM: number, reachM: number, maxM: number): number {
  if (gapM <= reachM) return 1;
  const t = clamp((gapM - reachM) / Math.max(0.05, maxM - reachM), 0, 1);
  return 1 - t * t * (3 - 2 * t);
}

/** v12.58 centre-to-centre gap between the fouler and the man he goes in on (m). */
function liveFoulGapM(state: PitchSimState, pf: PitchPendingLiveFoul): number {
  const fouler = (pf.foulerIsHome ? state.homeAgents : state.awayAgents)[pf.foulerIdx];
  const victim = (pf.foulerIsHome ? state.awayAgents : state.homeAgents)[pf.victimIdx];
  if (!fouler || !victim) return Infinity;
  return meterDist(victim.x - fouler.x, victim.y - fouler.y);
}

/** v12.58 the whistle for a live foul at the moment of contact (true: the free kick is on). */
function whistleLiveFoul(state: PitchSimState, pf: PitchPendingLiveFoul): boolean {
  if (state.director?.live) endLiveAttackCue(state, 'foul');
  if (pf.source === 'take_on') state.activeSkillMove = null;
  if (!beginOpenPlayFreeKick(state, !pf.foulerIsHome, pf.victimIdx, pf.foulerIdx, { foulStyle: pf.style })) return false;
  if (pf.source === 'tactical') state.stats.tacticalFouls = (state.stats.tacticalFouls ?? 0) + 1;
  else {
    state.stats.takeOnFouls = (state.stats.takeOnFouls ?? 0) + 1;
    state.dribbleChain = null;
  }
  state.stats.liveFoulContactWhistles = (state.stats.liveFoulContactWhistles ?? 0) + 1;
  noteWhistledFoul(state, {
    foulerIsHome: pf.foulerIsHome,
    foulerIdx: pf.foulerIdx,
    victimIdx: pf.victimIdx,
    style: pf.style,
    fromBehind: pf.fromBehind,
    defenderBeaten: pf.defenderBeaten,
    victimPaceMs: pf.victimPaceMs,
  });
  return true;
}

/**
 * v12.58 a defender has decided to foul: within his reach for that kind of foul (arm / boot / slide)
 * it is whistled at once; further away he lunges in (`stepPendingLiveFoul`) and it is a foul only if
 * he really gets to him. Returns true when the whistle went now.
 */
export function commitLiveFoul(state: PitchSimState, pf: PitchPendingLiveFoul): boolean {
  if (liveFoulGapM(state, pf) <= resolveFoulContactReachM(pf.style)) return whistleLiveFoul(state, pf);
  if (state.pendingLiveFoul) return false;
  state.pendingLiveFoul = { ...pf, timer: 0 };
  state.stats.liveFoulLunges = (state.stats.liveFoulLunges ?? 0) + 1;
  const fouler = (pf.foulerIsHome ? state.homeAgents : state.awayAgents)[pf.foulerIdx];
  if (fouler && fouler.spriteActionLockTimer <= 0) {
    setAgentPose(fouler, pf.style === 'slide' || pf.style === 'trip' ? 'slide_tackle' : 'sprint', 0.3, 'none');
  }
  return false;
}

/** v12.58 the committed foul's lunge: contact = whistle, no contact in time (or the move went on) = no foul. */
export function stepPendingLiveFoul(state: PitchSimState, dt: number): void {
  const pf = state.pendingLiveFoul;
  if (!pf) return;
  const cancel = () => {
    state.pendingLiveFoul = null;
    state.stats.liveFoulLungesMissed = (state.stats.liveFoulLungesMissed ?? 0) + 1;
  };
  if (
    state.restart ||
    state.kickoffPending ||
    state.cardFoul ||
    state.varReview ||
    (state.director && !state.director.live) ||
    state.freeKickCooldown > 0
  ) {
    state.pendingLiveFoul = null;
    return;
  }
  const fouler = (pf.foulerIsHome ? state.homeAgents : state.awayAgents)[pf.foulerIdx];
  const victim = (pf.foulerIsHome ? state.awayAgents : state.homeAgents)[pf.victimIdx];
  if (!fouler || !victim || fouler.sentOff || victim.sentOff) {
    cancel();
    return;
  }
  // somebody else has played the ball since: the moment is gone (no late call on a move that went on)
  const b = state.ball;
  const victimSide = !pf.foulerIsHome;
  const stillHis =
    (b.ownerTeamIsHome === victimSide && b.ownerIdx === pf.victimIdx) ||
    (b.ownerIdx === null && b.lastTouchTeamIsHome === victimSide && b.lastTouchIdx === pf.victimIdx);
  if (!stillHis) {
    cancel();
    return;
  }
  pf.timer += dt;
  if (liveFoulGapM(state, pf) <= resolveFoulContactReachM(pf.style)) {
    state.pendingLiveFoul = null;
    whistleLiveFoul(state, pf);
    return;
  }
  if (pf.timer >= LIVE_FOUL_LUNGE_MAX_SEC) {
    cancel();
    return;
  }
  applyContactLunge(fouler, victim.x, victim.y, Math.max(0.06, fouler.profile.baseMaxSpeed) * LIVE_FOUL_LUNGE_BURST, dt);
  const face = Math.atan2(victim.y - fouler.y, victim.x - fouler.x);
  fouler.heading = face;
  fouler.facingAngle = face;
  if (Math.abs(Math.cos(face)) > 0.25) fouler.facingRight = Math.cos(face) > 0;
}

/**
 * v12.57 a live finisher with the ball in the box (or at the D with a man stepping out): strike, lay it
 * off, or neither yet - per step, from the appeal of the shot, how set his feet are and his temperament,
 * against the best free team-mate in a better spot read by his football IQ (no RNG at no appeal).
 */
function rollLiveFinishDecision(
  state: PitchSimState,
  dirCue: DirectorCueState,
  scorer: PlayerAgentState,
  isH: boolean,
  atkAgents: PlayerAgentState[],
  defAgents: PlayerAgentState[],
  heldSec: number,
  composureNorm: number,
  dt: number,
): 'strike' | 'layoff' | 'none' {
  const appeal = resolveDecisiveStrikeAppeal(scorer, state.ball, isH, defAgents, false);
  if (appeal <= 0.02) return 'none';
  const prof = scorer.profile;
  const ready = resolveDecisiveStrikeReadiness(heldSec, prof.attrs.sho, composureNorm);
  if (ready <= 0.02) return 'none';
  const temper = resolveStrikeTemperament(prof, composureNorm);
  const iqN = clamp((resolveAgentFootballIq(prof) - 55) / 40, 0, 1);
  let layoffRate = 0;
  if (!dirCue.liveAltruismHandoff) {
    const selfXg = estimateLiveShotXg({ isHome: isH, x: scorer.x, y: scorer.y });
    const better = resolveBetterPlacedMate01(scorer, isH, atkAgents, defAgents, selfXg);
    layoffRate = DECISIVE_LAYOFF_HAZARD_PER_SEC * better * (0.3 + 0.7 * iqN) * clamp(1.25 - temper * 0.6, 0.35, 1);
  }
  const strikeRate = DECISIVE_STRIKE_HAZARD_PER_SEC * appeal * ready * temper;
  const total = strikeRate + layoffRate;
  if (total <= 0) return 'none';
  const pAct = 1 - Math.exp(-total * dt);
  const u = nextSimRng(state);
  if (u >= pAct) return 'none';
  if (u < pAct * (strikeRate / total)) return 'strike';
  dirCue.liveAltruismHandoff = true;
  state.stats.liveFinishLayoffs = (state.stats.liveFinishLayoffs ?? 0) + 1;
  return 'layoff';
}

/** v12.56 a beat counts toward the run (a new run starts with the first man). */
function noteDribbleBeat(state: PitchSimState, isHome: boolean, carrier: PlayerAgentState, beaten: PlayerAgentState): void {
  const c = state.dribbleChain;
  if (
    c &&
    c.isHome === isHome &&
    c.carrierIdx === carrier.slotIndex &&
    state.simTime - c.lastBeatAt <= DRIBBLE_CHAIN_WINDOW_SEC + 0.6
  ) {
    c.count += 1;
    c.beatenIdxs.push(beaten.slotIndex);
    c.lastBeatAt = state.simTime;
    if (c.count === 2) state.stats.dribbleChains = (state.stats.dribbleChains ?? 0) + 1;
    state.stats.dribbleChainBeats = (state.stats.dribbleChainBeats ?? 0) + 1;
    state.stats.dribbleChainMax = Math.max(state.stats.dribbleChainMax ?? 0, c.count);
    state.tacticalLabel = '연속 돌파';
    state.tacticalLabelTeamIsHome = isHome;
    return;
  }
  state.dribbleChain = {
    isHome,
    carrierIdx: carrier.slotIndex,
    count: 1,
    beatenIdxs: [beaten.slotIndex],
    startedAt: state.simTime,
    lastBeatAt: state.simTime,
    originX: carrier.x,
    originY: carrier.y,
  };
}

/** v12.56 the run is over once the ball has left him (a pass, a tackle) or it went quiet. */
function stepDribbleChainDecay(state: PitchSimState): void {
  const c = state.dribbleChain;
  if (!c) return;
  const b = state.ball;
  const atFeet = b.ownerIdx !== null && b.ownerTeamIsHome !== null;
  const someoneElse = atFeet && (b.ownerTeamIsHome !== c.isHome || b.ownerIdx !== c.carrierIdx);
  if (someoneElse || state.simTime - c.lastBeatAt > DRIBBLE_CHAIN_LINGER_SEC || state.restart) state.dribbleChain = null;
}

/**
 * v12.56 the take-on is over: a lost one ends the run (and a live attack with it); a won one goes into
 * the run. v12.58 the beaten man's foul is no longer rolled here (see `resolveTakeOnBeatFoul`).
 */
function resolveTakeOnAftermath(state: PitchSimState): void {
  const r = state.takeOnResult;
  if (!r) return;
  state.takeOnResult = null;
  const atk = r.isHome ? state.homeAgents : state.awayAgents;
  const defs = r.isHome ? state.awayAgents : state.homeAgents;
  const carrier = atk[r.actorIdx];
  const defender = defs[r.defenderIdx];
  if (!carrier || !defender) return;
  if (r.live) {
    if (r.beat) state.stats.liveTakeOnsWon = (state.stats.liveTakeOnsWon ?? 0) + 1;
    else state.stats.liveTakeOnsLost = (state.stats.liveTakeOnsLost ?? 0) + 1;
  }
  if (!r.beat) {
    state.dribbleChain = null;
    if (r.live && state.director?.live) endLiveAttackCue(state, 'turnover');
    return;
  }
  noteDribbleBeat(state, r.isHome, carrier, defender);
}

/**
 * v12.58 the beaten man's foul is decided as he is beaten - on the fake, still on the dribbler - not once
 * the move is over (by then he is ~6-7 m behind, and the whistle came from metres away). A trip / grab in
 * reach is whistled at once, a step short he lunges, and further off he cannot get to him at all.
 */
function resolveTakeOnBeatFoul(state: PitchSimState): void {
  const r = state.takeOnBeatMoment;
  if (!r) return;
  state.takeOnBeatMoment = null;
  const atk = r.isHome ? state.homeAgents : state.awayAgents;
  const defs = r.isHome ? state.awayAgents : state.homeAgents;
  const carrier = atk[r.actorIdx];
  const defender = defs[r.defenderIdx];
  if (!carrier || !defender || defender.sentOff) return;
  if (state.restart || state.freeKickCooldown > 0 || carrier.slotIndex === 0 || state.pendingLiveFoul) return;
  if (isInsideOwnPenaltyArea(!r.isHome, carrier.x, carrier.y)) return;
  if (state.director && !state.director.live) return;
  if (state.ball.ownerTeamIsHome !== r.isHome || state.ball.ownerIdx !== carrier.slotIndex) return;
  const depth = getAttackDepth(r.isHome, carrier.x);
  const pace = Math.hypot(carrier.vx, carrier.vy);
  const chance =
    TAKE_ON_FOUL_SHARE *
    resolveDuelFoulChance({
      def: defender.profile.attrs.def,
      staminaPct: defender.staminaPct,
      defenderBeaten: true,
      fromBehind: 0.6,
      carrierPace: pace,
      breakingForward: depth >= 0.45 && depth < DUEL_FOUL_NEAR_BOX_DEPTH,
      nearOwnBox: depth >= DUEL_FOUL_NEAR_BOX_DEPTH,
    });
  const style: PitchFoulStyle = cosmeticRoll(state, 0x5f41 + defender.slotIndex) < 0.55 ? 'trip' : 'hold';
  const gapM = meterDist(carrier.x - defender.x, carrier.y - defender.y);
  if (nextSimRng(state) >= chance * resolveLiveFoulProximity(gapM, resolveFoulContactReachM(style), TAKE_ON_FOUL_MAX_GAP_M)) return;
  // v12.58 the beaten man has to get to him: a trip / grab on contact, never from a few metres off
  commitLiveFoul(state, {
    foulerIsHome: !r.isHome,
    foulerIdx: defender.slotIndex,
    victimIdx: carrier.slotIndex,
    style,
    source: 'take_on',
    timer: 0,
    fromBehind: 0.6,
    defenderBeaten: true,
    victimPaceMs: Math.abs(carrier.vx) * PITCH_LENGTH_M,
  });
}

/** v15.5 the trick he goes round the keeper with. */
const KEEPER_ROUND_MOVES: readonly PitchSkillMoveId[] = ['body_feint_drop', 'stepover_burst', 'phantom_dribble'];
const KEEPER_ROUND_SEC = 0.62;
/** A 1v1 is on screen once he has been through this long (s): never for a passing gap in the line. */
const ONE_ON_ONE_SHOW_AFTER_SEC = 0.12;

function beginKeeperRound(state: PitchSimState, man: PlayerAgentState, isH: boolean): void {
  const gk = (isH ? state.awayAgents : state.homeAgents)[0];
  const id = KEEPER_ROUND_MOVES[Math.min(KEEPER_ROUND_MOVES.length - 1, Math.floor(nextSimRng(state) * KEEPER_ROUND_MOVES.length))];
  const spec = SKILL_MOVE_CATALOG[id];
  const exit = resolveKeeperRoundExit(isH, man, gk);
  state.activeSkillMove = {
    id,
    isHome: isH,
    actorIdx: man.slotIndex,
    defenderIdx: 0,
    progress: 0,
    duration: KEEPER_ROUND_SEC,
    lateralSign: exit.side,
    beatDefender: nextSimRng(state) < resolveKeeperRoundChance(man.profile.attrs, gk.profile.attrs.gk),
    startX: man.x,
    startY: man.y,
    endX: exit.x,
    endY: exit.y,
    ballStartX: state.ball.x,
    ballStartY: state.ball.y,
    stage: 'setup',
    spinPhase: 0,
    ballOffsetX: state.ball.x - man.x,
    ballOffsetY: state.ball.y - man.y,
    spritePose: spec.spritePose,
    fxCue: spec.fxCue,
    allowDuringDirector: true,
    liveDuel: true,
    keeperRound: true,
  };
  setAgentPose(man, spec.spritePose, KEEPER_ROUND_SEC + 0.04, spec.fxCue);
  triggerPitchCallout(state, '키퍼 제치기', man.x, man.y, isH, spec.fxCue, 1.15);
}

/**
 * v15.5 live-resolved match: a man who really is through (nobody but the keeper in front of him, no
 * chaser on his shoulder) runs on at the keeper and finishes it his way, in open play and inside a live
 * attack alike. Returns true when it has played his step.
 */
function stepOneOnOne(state: PitchSimState, dt: number): boolean {
  if (!state.liveResolve) return false;
  if (state.activeSkillMove) return Boolean(state.activeSkillMove.keeperRound);
  const b = state.ball;
  const cue = state.director;
  const isH = b.ownerTeamIsHome;
  const man = isH === null || b.ownerIdx === null ? undefined : (isH ? state.homeAgents : state.awayAgents)[b.ownerIdx];
  if (
    isH === null ||
    !man ||
    man.slotIndex === 0 ||
    state.restart ||
    state.kickoffPending ||
    state.cardFoul ||
    state.varReview ||
    state.activeDuel ||
    state.pendingLiveFoul ||
    state.freeKickCooldown > 0 ||
    state.whistlePauseTimer > 0 ||
    // a live attack: only its finisher, once the ball is his to finish with
    (cue &&
      (!cue.live ||
        cue.isHomeAttack !== isH ||
        cue.scorerIdx !== man.slotIndex ||
        !(cue.routeSubStep === 2 || cue.soloPhase === 'cut_in_drive')))
  ) {
    state.oneOnOne = null;
    return false;
  }
  const before = state.oneOnOne;
  const act = resolveOneOnOneAct(state, isH, man);
  noteOneOnOneOpen(state, isH, man.slotIndex, act !== null);
  if (act === null) return false;
  const one = state.oneOnOne;
  if (one && one !== before) state.stats.oneOnOnes = (state.stats.oneOnOnes ?? 0) + 1;
  if (one && state.simTime - one.startedAt >= ONE_ON_ONE_SHOW_AFTER_SEC) {
    beginLiveMoment(state, 'one_v_one', isH, man.slotIndex, estimateLiveShotXg({ isHome: isH, x: man.x, y: man.y }));
  }
  const atFeet = bodyGapM(man, b.x, b.y) <= DIRECTOR_KICK_REACH_M && b.z <= 0.14;
  if (act !== 'run' && atFeet && !isZeroAngleShotSpot(b.x, b.y, isH)) {
    if (act === 'round') {
      beginKeeperRound(state, man, isH);
      return true;
    }
    if (act === 'chip') state.stats.oneOnOneChips = (state.stats.oneOnOneChips ?? 0) + 1;
    const style: PitchShotStyleId =
      act === 'chip' ? 'chip_lob' : act === 'place' && isFinesseCurlerSpot(b.x, b.y, isH) && nextSimRng(state) < 0.4 ? 'finesse_curler' : 'low_driven';
    man.lastActionId = 'uni_shoot';
    state.carrierHoldTimer = 0;
    state.carrierDecisionDelay = 0.36;
    state.oneOnOne = null;
    launchOpenPlayShotOnGoal(state, man, isH, style, recordLiveShotEvent, 0, {
      kind: act === 'chip' ? 'chip' : act === 'tap_in' ? 'round' : 'one_on_one',
    });
    if (state.director) endLiveAttackCue(state, 'shot');
    return true;
  }
  const to = resolveOneOnOneRunTarget(isH, man);
  man.targetX = to.x;
  man.targetY = to.y;
  man.carrierPhase = 'carry_space';
  state.carrierDecisionDelay = Math.max(state.carrierDecisionDelay, state.carrierHoldTimer + 0.2);
  if (cue) {
    applyAgentSteering({
      agent: man,
      targetX: to.x,
      targetY: to.y,
      sprintDemand: 1,
      teammates: isH ? state.homeAgents : state.awayAgents,
      jockeyBallPos: { x: b.x, y: b.y },
      isCarrier: true,
      doctrine: isH ? state.homeDoctrine : state.awayDoctrine,
      dt,
      skipSeparation: true,
      speedBoost: DIRECTOR_RECEIVER_MAX_SPEED_BOOST,
    });
  }
  return true;
}

function stepDirectorCue(state: PitchSimState, dt: number) {
  const dirCue = state.director;
  if (!dirCue) return;

  dirCue.stageTimer += dt;
  if (dirCue.live) {
    const b = state.ball;
    dirCue.liveElapsedSec = (dirCue.liveElapsedSec ?? 0) + dt;
    // a real turnover: the defending side has it at a man's feet (or in the keeper's hands)
    if (b.ownerIdx !== null && b.ownerTeamIsHome === !dirCue.isHomeAttack) {
      endLiveAttackCue(state, 'turnover');
      return;
    }
    // they have cleared it: their touch last and the ball back in our own half
    if (
      b.ownerIdx === null &&
      b.lastTouchTeamIsHome === !dirCue.isHomeAttack &&
      getAttackDepth(dirCue.isHomeAttack, b.x) < 0.5
    ) {
      endLiveAttackCue(state, 'turnover');
      return;
    }
    if (isBallOutOfPlay(b)) {
      endLiveAttackCue(state, 'out');
      return;
    }
    if (dirCue.liveElapsedSec >= LIVE_ATTACK_MAX_SEC + (dirCue.comboPlayed ?? 0) * COMBO_EXTRA_SEC) {
      endLiveAttackCue(state, 'timeout');
      return;
    }
    // v12.56 the man breaking at them is dragged down before the move can get going
    if (tryLiveTacticalFoul(state, dirCue, dt)) return;
    // v15.5 he is through with only the keeper to beat: he runs on and picks his finish
    if (stepOneOnOne(state, dt)) return;
  }
  if (dirCue.stage === 'approach' || dirCue.stage === 'execute_route') {
    const b = state.ball;
    const canRelease = (state.directorCueReleases?.[dirCue.key] ?? 0) < DIRECTOR_MAX_RELEASES_PER_CUE;
    // v12.52 Law 9: the moment the whole ball is over a line (rolling, in the air or at a player's
    // feet) it is out - the highlight is handed back at once for the throw-in / goal kick / corner
    // and re-staged from there (it used to keep playing a dead ball framed by invisible walls).
    const outOfPlay =
      !isDirectorCueFramed(state) &&
      isBallOutOfPlay(b) &&
      (b.ownerIdx !== null ? b.ownerTeamIsHome !== null : isBallLeavingPlay(b) && !isRestartDeliveryEnteringPlay(b));
    dirCue.deadBallTimer = outOfPlay ? (dirCue.deadBallTimer ?? 0) + dt : 0;
    dirCue.liveStageTimer = (dirCue.liveStageTimer ?? 0) + dt;
    if (outOfPlay) {
      releaseDirectorCueForRestart(state, dirCue, true);
      return;
    }
    if (canRelease && dirCue.liveStageTimer >= DIRECTOR_LIVE_STAGE_HARD_CAP_SEC) {
      releaseDirectorCueForRestart(state, dirCue);
      return;
    }
  }
  // v12.52 the same while a set piece is being won: the actor's knock-on running over a line is out
  // (throw-in / goal kick / corner by the laws) and the highlight is re-staged from that restart.
  if (dirCue.stage === 'earn_set_piece' && isEarnBuildPhase(dirCue) && !isDirectorCueFramed(state)) {
    const b = state.ball;
    if (
      isBallOutOfPlay(b) &&
      (b.ownerIdx !== null ? b.ownerTeamIsHome !== null : isBallLeavingPlay(b) && !isRestartDeliveryEnteringPlay(b))
    ) {
      releaseDirectorCueForRestart(state, dirCue, true);
      return;
    }
  }
  // v12.37 execute_route watchdog: time spent in the current sub-step (reset whenever it changes)
  if (dirCue.stage === 'execute_route') {
    const stepKey = `${dirCue.routeSubStep}|${dirCue.soloPhase ?? ''}|${dirCue.forcedFinish ? 'f' : ''}`;
    // v12.52 the scorer driving at goal with the ball at pace is progress, not a stall (a ball won in
    // his own box is a 45 m carry): that time is not held against the route
    const routeScorer = (dirCue.isHomeAttack ? state.homeAgents : state.awayAgents)[dirCue.scorerIdx];
    const scorerDriving =
      dirCue.routeSubStep === 2 &&
      routeScorer !== undefined &&
      state.ball.ownerTeamIsHome === dirCue.isHomeAttack &&
      state.ball.ownerIdx === dirCue.scorerIdx &&
      routeScorer.vx * PITCH_LENGTH_M * (dirCue.isHomeAttack ? 1 : -1) > ROUTE_DRIVE_PROGRESS_MS;
    if (dirCue.routeStepKey !== stepKey) {
      dirCue.routeStepKey = stepKey;
      dirCue.routeStepTimer = 0;
    } else if (!scorerDriving) {
      dirCue.routeStepTimer = (dirCue.routeStepTimer ?? 0) + dt;
    }
    if (!dirCue.forcedFinish && (dirCue.routeStepTimer ?? 0) > MAX_ROUTE_STAGE_SEC) {
      dirCue.forcedFinish = true;
      dirCue.failsafeCount = (dirCue.failsafeCount ?? 0) + 1;
      state.stats.directorFailsafes += 1;
    }
  }
  const isH = dirCue.isHomeAttack;
  const fl = dirCue.flankSide;
  const atkAgents = isH ? state.homeAgents : state.awayAgents;
  const defAgents = isH ? state.awayAgents : state.homeAgents;
  const atkDoctrine = isH ? state.homeDoctrine : state.awayDoctrine;
  const defDoctrine = isH ? state.awayDoctrine : state.homeDoctrine;
  const scorer = atkAgents[dirCue.scorerIdx];
  const assister = atkAgents[dirCue.assisterIdx];
  // v12.55 a live attack never moves a defender or the keeper: they defend it themselves
  const defender: PlayerAgentState | undefined = dirCue.live ? undefined : defAgents[dirCue.defenderIdx];
  const defGk: PlayerAgentState | undefined = dirCue.live ? undefined : defAgents[0];
  // set-piece / scripted rebound stages only (never part of a live attack)
  const gkAny = defAgents[0];

  const flankY = fl < 0 ? 0.12 : 0.88;
  const halfSpaceY = fl < 0 ? 0.28 : 0.72;

  // Route-specific realistic launch & finishing targets (ALL finishing spots strictly inside minShotDepth!)
  let passerDest: SimVec2 = { x: atkX(isH, 0.66), y: halfSpaceY };
  let scorerDest: SimVec2 = { x: atkX(isH, 0.84), y: dirCue.targetY };
  let passFlightType: BallFlightType = 'through_ball';
  let passerMinLaunchDepth = 0.52;

  if (dirCue.pattern === 'corner_kick') {
    passerDest = dirCue.setPieceSpot ?? resolveCornerArcSpot(isH, fl < 0);
    scorerDest =
      dirCue.scrambleMode === 'goalmouth_scramble'
        ? { x: atkX(isH, 0.935), y: clamp(0.5 + fl * 0.04, 0.43, 0.57) }
        : { x: atkX(isH, 0.915), y: dirCue.targetY };
    passFlightType = 'cross';
    passerMinLaunchDepth = 0.95;
  } else if (dirCue.pattern === 'direct_free_kick') {
    passerDest = dirCue.setPieceSpot ?? { x: atkX(isH, 0.745), y: fl < 0 ? 0.36 : 0.64 };
    scorerDest = passerDest;
  } else if (dirCue.pattern === 'penalty_kick') {
    passerDest = dirCue.setPieceSpot ?? { x: atkX(isH, 0.885), y: 0.50 };
    scorerDest = passerDest;
  } else if (dirCue.pattern === 'rebound_finish') {
    passerDest = { x: atkX(isH, 0.79), y: halfSpaceY };
    // True 6-yard box poacher / scramble finish right in front of goal!
    scorerDest = {
      x: atkX(isH, dirCue.scrambleMode === 'goalmouth_scramble' ? 0.942 : 0.922),
      y: clamp(0.50 - fl * 0.045, 0.42, 0.58),
    };
    passFlightType = 'shot';
  } else if (dirCue.attackRoute === 'early_cross') {
    passerDest = { x: atkX(isH, 0.82), y: flankY };
    scorerDest =
      dirCue.scrambleMode === 'tap_in'
        ? { x: atkX(isH, 0.935), y: clamp(0.50 - fl * 0.04, 0.43, 0.57) }
        : { x: atkX(isH, 0.905), y: dirCue.targetY };
    passFlightType = 'cross';
    passerMinLaunchDepth = 0.68;
  } else if (dirCue.attackRoute === 'cutback') {
    passerDest =
      dirCue.scrambleMode === 'tap_in'
        ? { x: atkX(isH, 0.955), y: fl < 0 ? 0.21 : 0.79 }
        : { x: atkX(isH, 0.938), y: fl < 0 ? 0.17 : 0.83 };
    scorerDest =
      dirCue.scrambleMode === 'tap_in'
        ? { x: atkX(isH, 0.932), y: 0.50 + fl * 0.03 }
        : { x: atkX(isH, 0.885), y: 0.50 + fl * 0.04 };
    passFlightType = 'ground_pass';
    passerMinLaunchDepth = 0.82;
  } else if (dirCue.attackRoute === 'solo_dribble') {
    passerDest = { x: atkX(isH, 0.56), y: halfSpaceY };
    scorerDest = { x: atkX(isH, 0.865), y: fl < 0 ? 0.43 : 0.57 };
    passFlightType = 'ground_pass';
  } else if (dirCue.attackRoute === 'cut_inside_curler') {
    passerDest = { x: atkX(isH, 0.66), y: flankY };
    scorerDest = { x: atkX(isH, 0.805), y: halfSpaceY };
    passFlightType = 'ground_pass';
    passerMinLaunchDepth = 0.58;
  } else if (dirCue.attackRoute === 'long_range_cannon') {
    passerDest = { x: atkX(isH, 0.77), y: halfSpaceY };
    scorerDest = { x: atkX(isH, 0.73), y: 0.50 + fl * 0.06 };
    passFlightType = 'ground_pass';
    passerMinLaunchDepth = 0.60;
  } else if (dirCue.attackRoute === 'u_buildup_switch') {
    passerDest = { x: atkX(isH, 0.56), y: fl < 0 ? 0.72 : 0.28 };
    scorerDest = { x: atkX(isH, 0.845), y: fl < 0 ? 0.26 : 0.74 };
    passFlightType = 'long_switch';
    passerMinLaunchDepth = 0.48;
  } else if (dirCue.attackRoute === 'low_block_counter') {
    // Authentic counter: win/launch from own half or halfway -> sprint into box before finishing!
    passerDest = { x: atkX(isH, 0.46), y: 0.50 };
    scorerDest = { x: atkX(isH, 0.865), y: dirCue.targetY };
    passFlightType = 'through_ball';
    passerMinLaunchDepth = 0.34;
  } else if (dirCue.attackRoute === 'gegenpress_steal') {
    passerDest = { x: atkX(isH, 0.62), y: halfSpaceY };
    scorerDest = { x: atkX(isH, 0.87), y: dirCue.targetY };
    passFlightType = 'through_ball';
    passerMinLaunchDepth = 0.52;
  } else if (dirCue.attackRoute === 'tiki_taka_triangle') {
    passerDest = { x: atkX(isH, 0.76), y: halfSpaceY };
    scorerDest =
      dirCue.scrambleMode === 'tap_in'
        ? { x: atkX(isH, 0.928), y: 0.50 + fl * 0.03 }
        : { x: atkX(isH, 0.875), y: 0.50 + fl * 0.03 };
    passFlightType = 'through_ball';
    passerMinLaunchDepth = 0.62;
  } else {
    passerDest = { x: atkX(isH, 0.65), y: 0.50 + fl * 0.08 };
    scorerDest = { x: atkX(isH, 0.875), y: dirCue.targetY };
    passFlightType = 'through_ball';
    passerMinLaunchDepth = 0.54;
  }

  // v12.55 a live attack is finished in the box: the runner is found where a striker scores from
  if (dirCue.live) {
    const want = resolveLiveAttackFinishDepth(dirCue.attackRoute);
    if (getAttackDepth(isH, scorerDest.x) < want) {
      scorerDest = { x: atkX(isH, want), y: clamp(scorerDest.y, 0.37, 0.63) };
    }
  }

  // v12.49 the move starts where play is: with the ball already further up than the route's launch
  // spot, the man who plays the final ball takes it up there (a short lay-off, never a 25 m ball back)
  const feedFromPlay = isDirectorFeedFromPlayRoute(dirCue);
  if (feedFromPlay && dirCue.stage === 'approach' && state.ball.ownerTeamIsHome === isH && state.ball.ownerIdx !== null) {
    dirCue.approachPlayDepth = Math.max(dirCue.approachPlayDepth ?? 0, getAttackDepth(isH, state.ball.x));
  }
  if (feedFromPlay && dirCue.approachPlayDepth !== undefined) {
    const cap = Math.min(DIRECTOR_PASSER_MAX_ADVANCED_DEPTH, getAttackDepth(isH, scorerDest.x) - DIRECTOR_PASSER_MIN_ROUTE_GAP);
    const want = Math.min(dirCue.approachPlayDepth - DIRECTOR_FEED_MAX_BACK, cap);
    if (want > getAttackDepth(isH, passerDest.x)) {
      passerDest = { x: atkX(isH, want), y: passerDest.y };
      passerMinLaunchDepth = Math.min(passerMinLaunchDepth, want);
    }
  }

  // ── STAGE 0: EARN THE SET PIECE ON THE PITCH (foul / deflection out, whistle, then staging) ──
  if (dirCue.stage === 'earn_set_piece') {
    stepEarnSetPiece(state, dirCue, dt);
    return;
  }

  // ── STAGE 1A: SET-PIECE SETUP (Ball locked cleanly on spot, zero tug-of-war!) ──
  if (dirCue.stage === 'set_piece_setup') {
    const spot = dirCue.setPieceSpot ?? passerDest;
    state.possessionIsHome = isH;
    // Keep ball strictly locked on the set-piece spot (ownerIdx = null prevents stepBallPhysics pulling it!)
    resetBallToSpot(state, spot.x, spot.y, null, null);

    // v12.42 signals: the corner taker raises an arm, the keeper waves his wall into line
    if (!dirCue.setPieceSignalled) {
      dirCue.setPieceSignalled = true;
      if (dirCue.pattern === 'corner_kick' && assister) {
        const worked = dirCue.cornerRoutine !== undefined && dirCue.cornerRoutine !== 'inswing_six_yard_crowd';
        setAgentPose(assister, worked ? 'set_piece_signal_double' : 'call_for_ball', CORNER_SIGNAL_SEC, 'none');
      } else if (dirCue.pattern === 'direct_free_kick') {
        setAgentPose(gkAny, 'call_for_ball', FREE_KICK_GK_GESTURE_SEC, 'none');
      }
    }
    if (dirCue.pattern === 'corner_kick') {
      // v12.42 the train holds by the penalty spot, then splits three ways as the kicker runs up
      const splitting = dirCue.stageTimer >= dirCue.stageDuration - DIRECTOR_CORNER_TRAIN_SPLIT_SEC;
      if (splitting) steerDirectorCornerTrain(state, dirCue, atkAgents, atkDoctrine, dt);
      // Subtle pre-kick jostling inside box while taker stands ready at corner flag
      applyAgentSteering({
        agent: scorer,
        targetX: atkX(isH, 0.855),
        targetY: clamp(dirCue.targetY - fl * 0.04, 0.28, 0.72),
        sprintDemand: 0.45,
        teammates: atkAgents,
        doctrine: atkDoctrine,
        dt,
      });
      if (assister && dirCue.stageTimer >= dirCue.stageDuration - CORNER_RUN_UP_SEC) {
        // v12.38: the kicker's diagonal run-up from the apron behind the flag to the ball on the arc
        const kickPoint = resolveCornerKickPoint({ teamIsHome: isH, spotX: spot.x, spotY: spot.y });
        applyAgentSteering({
          agent: assister,
          targetX: kickPoint.x,
          targetY: kickPoint.y,
          sprintDemand: 0.8,
          teammates: atkAgents,
          jockeyBallPos: { x: spot.x, y: spot.y },
          doctrine: atkDoctrine,
          dt,
          skipSeparation: true,
          noArriveSlowdown: true,
          allowOutsideLines: true,
        });
      }
    } else if (dirCue.pattern === 'direct_free_kick') {
      // v12.42 3-4 steps back facing the ball, then still over it; the wall shuffles into its line
      const spotDepth = getAttackDepth(isH, spot.x);
      if (dirCue.stageTimer < DIRECTOR_FK_BACKSTEP_SEC) {
        applyAgentSteering({
          agent: scorer,
          targetX: atkX(isH, spotDepth - DIRECTOR_FK_BACKSTEP_DEPTH),
          targetY: spot.y,
          sprintDemand: 0.3,
          teammates: atkAgents,
          jockeyBallPos: { x: spot.x, y: spot.y },
          doctrine: atkDoctrine,
          dt,
          skipSeparation: true,
        });
      } else {
        scorer.vx = 0;
        scorer.vy = 0;
      }
      // v12.78 backing off is a backpedal: his body stays on the goal he is about to shoot at
      faceAgentToward(scorer, Math.atan2(0.5 - scorer.y, atkX(isH, 1) - scorer.x), dt);
      const wallX = atkX(isH, Math.min(0.88, spotDepth + 0.09));
      const wallY = lerp(spot.y, 0.5, 0.36);
      [4, 5, 6, 7].forEach((wIdx, idx) => {
        const w = defAgents[wIdx];
        if (!w) return;
        applyAgentSteering({
          agent: w,
          targetX: wallX,
          targetY: wallY + (idx - 1.5) * 0.03,
          sprintDemand: 0.4,
          teammates: defAgents,
          jockeyBallPos: { x: spot.x, y: spot.y },
          doctrine: defDoctrine,
          dt,
          skipSeparation: true,
          isDefendingTeam: true,
        });
      });
    } else if (dirCue.pattern === 'penalty_kick') {
      // GK bounces subtly on goal line; kicker poised at run-up
      applyAgentSteering({
        agent: gkAny,
        targetX: atkX(isH, 0.962),
        targetY: 0.5 + Math.sin(dirCue.stageTimer * 7) * 0.014,
        sprintDemand: 0.4,
        teammates: defAgents,
        jockeyBallPos: { x: state.ball.x, y: state.ball.y },
        doctrine: defDoctrine,
        dt,
        skipSeparation: true,
        isDefendingTeam: true,
      });
      gkAny.directorSteerAt = state.simTime;
    }

    if (dirCue.stageTimer >= dirCue.stageDuration) {
      dirCue.stage = 'execute_route';
      dirCue.stageTimer = 0;
      dirCue.stageDuration =
        dirCue.pattern === 'direct_free_kick'
          ? DIRECTOR_FK_RUN_UP_SEC
          : dirCue.pattern === 'penalty_kick'
            ? 0.52
            : 1.05;
      dirCue.routeSubStep = 0;
    }
    return;
  }

  // ── STAGE 1B: OPEN-PLAY / COUNTER APPROACH ──
  if (dirCue.stage === 'approach') {
    // v12.49 the shielding man is the Director's only while he holds it this tick
    dirCue.approachFeedHolderIdx = undefined;
    const isSolo = dirCue.attackRoute === 'solo_dribble';
    const receiverIdx = isSolo ? dirCue.scorerIdx : dirCue.assisterIdx;
    const receiver = atkAgents[receiverIdx];
    const soloHandoverDepth = clamp(
      Math.max(0.50, getAttackDepth(isH, scorer.x) + 0.14),
      0.48,
      0.60,
    );
    const receiverTarget = isSolo
      ? { x: atkX(isH, soloHandoverDepth), y: halfSpaceY }
      : passerDest;
    const passDest: SimVec2 = isSolo
      ? receiverTarget
      : {
          x: atkX(
            isH,
            clamp(
              getAttackDepth(isH, lerp(receiver.x, receiverTarget.x, 0.72)),
              // v12.49 ... and the lay-off goes no further back than that
              Math.min(
                getAttackDepth(isH, passerDest.x),
                Math.max(0.46, (dirCue.approachPlayDepth ?? 0) - DIRECTOR_FEED_MAX_BACK * 1.6),
              ),
              0.84,
            ),
          ),
          y: lerp(receiver.y, receiverTarget.y, 0.72),
        };

    if (dirCue.approachPhase === 'recover') {
      let recoverIdx = dirCue.approachRecoverIdx ?? receiverIdx;
      dirCue.approachRecoverTimer = (dirCue.approachRecoverTimer ?? 0) + dt;
      // v12.32: no gift pass - a slow recoverer hands the chase to whoever is now nearest the ball
      if ((dirCue.approachRecoverTimer ?? 0) >= (dirCue.approachRecoverDuration ?? 0.56)) {
        dirCue.approachRecoverTimer = 0;
        recoverIdx = findNearestOutfieldIdx(atkAgents, state.ball.x, state.ball.y);
        dirCue.approachRecoverIdx = recoverIdx;
      }
      const recoverer = atkAgents[recoverIdx];
      if (recoverer) {
        // v12.52 a ball running loose is cut off where he can meet it (not chased to where it was)
        const recoverAim =
          state.ball.ownerIdx === null && state.ball.flightProgress >= 1
            ? predictLooseBallMeetPoint(state.ball, recoverer, 1.28 * 1.1)
            : { x: state.ball.x, y: state.ball.y };
        applyAgentSteering({
          agent: recoverer,
          targetX: recoverAim.x,
          targetY: recoverAim.y,
          sprintDemand: 1.0,
          teammates: atkAgents,
          jockeyBallPos: { x: state.ball.x, y: state.ball.y },
          doctrine: atkDoctrine,
          dt,
          skipSeparation: true,
          noArriveSlowdown: true,
          speedBoost: 1.28,
        });
      }
      const recoverDist = recoverer
        ? Math.hypot(recoverer.x - state.ball.x, recoverer.y - state.ball.y)
        : 999;
      const oppOwnsBall = state.ball.ownerTeamIsHome === !isH && state.ball.ownerIdx !== null;
      // v12.52 the man on the ball for the other side carries it up his own way (and checks his stride
      // to shield it once he is closed down), never a full-pace dribble back toward his own goal
      const oppCarrier =
        oppOwnsBall && state.ball.ownerIdx !== null ? defAgents[state.ball.ownerIdx] : undefined;
      if (oppCarrier && oppCarrier.slotIndex !== 0 && oppCarrier.slotIndex !== dirCue.defenderIdx) {
        const pressGapM = recoverer ? bodyGapM(recoverer, oppCarrier.x, oppCarrier.y) : 99;
        const closedDown = pressGapM < DIRECTOR_RECOVER_SHIELD_GAP_M;
        applyAgentSteering({
          agent: oppCarrier,
          targetX: atkX(!isH, clamp(getAttackDepth(!isH, oppCarrier.x) + (closedDown ? 0.01 : 0.05), 0.08, 0.9)),
          targetY: clamp(lerp(oppCarrier.y, 0.5, 0.12), 0.08, 0.92),
          sprintDemand: closedDown ? 0.2 : DIRECTOR_RECOVER_OPP_CARRY_DEMAND,
          teammates: defAgents,
          jockeyBallPos: { x: state.ball.x, y: state.ball.y },
          doctrine: defDoctrine,
          dt,
          skipSeparation: true,
          isCarrier: true,
          isShielding: closedDown,
        });
      }
      const atkOwnsBall = state.ball.ownerTeamIsHome === isH && state.ball.ownerIdx !== null;
      const ballFree =
        state.ball.ownerIdx === null && state.ball.flightProgress >= 1 && state.ball.z < 0.1;

      // v12.37: a defender on the ball deep in his own box is never robbed by decree. Under the press
      // he clears it up the pitch; the attacking side wins that ball back in midfield and builds again.
      const deepOwner = oppOwnsBall ? resolveDirectorDeepOwner(state, isH) : null;
      if (deepOwner) {
        if (recoverDist < 0.11 || (dirCue.approachRecoverTimer ?? 0) >= 0.3) {
          if (playDirectorDeepClearance(state, dirCue, deepOwner, receiver)) {
            dirCue.approachPhase = 'pass_to_actor';
            // v12.52 meant for another attacker (the nearest to the drop): he feeds the actor from it
            dirCue.approachPassSent = state.ball.passTargetIdx === receiverIdx;
          }
        }
      } else if (atkOwnsBall) {
        // A teammate already collected it: build the move from his feet
        state.possessionIsHome = isH;
        dirCue.approachPhase =
          state.ball.ownerIdx === receiverIdx ? 'carry_ready' : 'pass_to_actor';
        dirCue.approachPassSent = state.ball.ownerIdx === receiverIdx;
      } else if (
        recoverer &&
        bodyGapM(recoverer, state.ball.x, state.ball.y) <=
          (oppOwnsBall ? DIRECTOR_TACKLE_REACH_M : DIRECTOR_TOUCH_REACH_M) &&
        (oppOwnsBall || ballFree)
      ) {
        // Real tackle / pick-up on contact: the recoverer now has the ball at his feet
        state.possessionIsHome = isH;
        if (oppOwnsBall) {
          setAgentPose(recoverer, 'slide_tackle', 0.24, 'duel_spark');
          dressTackleBody(state, recoverer, null, true);
          state.stats.directorRecoverTackles += 1;
        }
        state.ball.ownerTeamIsHome = isH;
        state.ball.ownerIdx = recoverIdx;
        recordBallTouch(state.ball, isH, recoverIdx);
        state.ball.flightType = 'carry';
        state.ball.passTargetTeamIsHome = null;
        state.ball.passTargetIdx = null;
        state.ball.receptionWindow = 0;
        recoverer.carrierPhase = 'carry_space';
        if (recoverIdx === receiverIdx) {
          dirCue.approachPassSent = true;
          dirCue.approachPhase = 'carry_ready';
        } else {
          dirCue.approachPassSent = false;
          dirCue.approachPhase = 'pass_to_actor';
        }
      }
    } else if (dirCue.approachPhase !== 'carry_ready' && !dirCue.approachPassSent) {
      state.possessionIsHome = isH;
      const alreadyOwned =
        state.ball.ownerTeamIsHome === isH && state.ball.ownerIdx === receiverIdx;
      const alreadyFlying =
        state.ball.ownerIdx === null &&
        state.ball.flightProgress < 1 &&
        state.ball.passTargetTeamIsHome === isH &&
        state.ball.passTargetIdx === receiverIdx;

      if (alreadyOwned) {
        dirCue.approachPassSent = true;
        dirCue.approachPhase = 'carry_ready';
      } else if (alreadyFlying) {
        dirCue.approachPassSent = true;
      } else if (state.ball.ownerTeamIsHome === !isH && state.ball.ownerIdx !== null) {
        // Opponent still on the ball: it has to be won back with a real tackle first (no gift pass)
        dirCue.approachPhase = 'recover';
        dirCue.approachRecoverIdx = findNearestOutfieldIdx(atkAgents, state.ball.x, state.ball.y);
        dirCue.approachRecoverTimer = 0;
      } else if (state.ball.ownerIdx === null && state.ball.flightProgress >= 1) {
        if (
          bodyGapM(receiver, state.ball.x, state.ball.y) <= DIRECTOR_TOUCH_REACH_M
        ) {
          state.ball.ownerTeamIsHome = isH;
          state.ball.ownerIdx = receiverIdx;
          recordBallTouch(state.ball, isH, receiverIdx);
          state.ball.flightType = 'carry';
          dirCue.approachPassSent = true;
          dirCue.approachPhase = 'carry_ready';
        } else {
          // v12.49 a dead-still loose ball away from the actor: the nearest attacker goes and gets it
          // (nobody stands watching it)
          dirCue.approachPhase = 'recover';
          dirCue.approachRecoverIdx = findNearestOutfieldIdx(atkAgents, state.ball.x, state.ball.y);
          dirCue.approachRecoverTimer = 0;
        }
      } else if (
        state.ball.ownerIdx === null &&
        state.ball.flightType === 'loose' &&
        state.ball.passTargetTeamIsHome !== isH
      ) {
        // v12.49 ... and the same for a ball running loose off a defender
        dirCue.approachPhase = 'recover';
        dirCue.approachRecoverIdx = findNearestOutfieldIdx(atkAgents, state.ball.x, state.ball.y);
        dirCue.approachRecoverTimer = 0;
      } else {
        // Only a teammate physically on the ball may play it (never a remote / ghost kick)
        const kicker = findDirectorKicker(state, isH);
        // v12.49 the man on the ball up the pitch shields it while the one who plays the final ball comes
        // up to him - then a short lay-off, not a 25 m ball back to where he stood
        const receiverGap = kicker
          ? getAttackDepth(isH, kicker.x) - getAttackDepth(isH, receiver.x)
          : 0;
        const holdFeed =
          kicker !== null &&
          kicker.slotIndex !== receiverIdx &&
          isDirectorOpenPlayFeed(dirCue) &&
          receiverGap > DIRECTOR_FEED_MAX_BACK * 1.6 &&
          (dirCue.feedHoldSec ?? 0) < DIRECTOR_FEED_MAX_HOLD_SEC &&
          dirCue.stageTimer < dirCue.stageDuration - 0.25;
        if (kicker && holdFeed) {
          dirCue.feedHoldSec = (dirCue.feedHoldSec ?? 0) + dt;
          dirCue.approachFeedHolderIdx = kicker.slotIndex;
          state.stats.directorFeedHoldTicks = (state.stats.directorFeedHoldTicks ?? 0) + 1;
          kicker.carrierPhase = 'check_and_shield';
          applyAgentSteering({
            agent: kicker,
            targetX: lerp(kicker.x, receiver.x, 0.04),
            targetY: lerp(kicker.y, receiver.y, 0.04),
            sprintDemand: 0,
            teammates: atkAgents,
            jockeyBallPos: { x: state.ball.x, y: state.ball.y },
            doctrine: atkDoctrine,
            dt,
            speedBoost: 0.55,
          });
          if (kicker.spriteActionLockTimer <= 0) setAgentPose(kicker, 'shield_scan', 0.3, 'none');
        } else if (!kicker && state.ball.ownerTeamIsHome === isH && state.ball.ownerIdx !== null) {
          // v12.52 he won it with a stretch and is still a step off it: he gets onto the ball before
          // the feed (nobody plays it from beyond his reach, nobody freezes beside it)
          const owner = atkAgents[state.ball.ownerIdx];
          if (owner) {
            applyAgentSteering({
              agent: owner,
              targetX: state.ball.x,
              targetY: state.ball.y,
              sprintDemand: 0.8,
              teammates: atkAgents,
              jockeyBallPos: { x: state.ball.x, y: state.ball.y },
              doctrine: atkDoctrine,
              dt,
              skipSeparation: true,
            });
          }
        } else if (kicker) {
          dirCue.approachFeedHolderIdx = undefined;
          const feedSpeed = isSolo ? 0.54 : 0.52;
          // v12.38: the feed is at most ~30m and goes where the actor can really meet it
          const feedTo = resolveDirectorRoutePassTarget({
            from: state.ball,
            target: passDest,
            flightType: 'ground_pass',
            speedOverride: feedSpeed,
            receiver,
          });
          launchBallFlight({
            state,
            flightType: 'ground_pass',
            fromX: state.ball.x,
            fromY: state.ball.y,
            toX: feedTo.x,
            toY: feedTo.y,
            targetTeamIsHome: isH,
            targetIdx: receiverIdx,
            passerIsHome: isH,
            passerIdx: kicker.slotIndex,
            speedOverride: feedSpeed,
            // v12.52 weighted so it arrives when he can meet it (no ball through his stretch)
            minDuration:
              resolveRunnerReachSec(
                receiver,
                feedTo,
                Math.max(0.08, receiver.profile.baseMaxSpeed) * 1.1 * DIRECTOR_RECEIVER_MAX_SPEED_BOOST,
              ) + DIRECTOR_DELIVERY_WEIGHT_SLACK_SEC,
          });
          dirCue.approachPassSent = true;
        }
      }
    }

    // v12.50 a feed that ran past its man (his run-onto window is over): whoever is now nearest goes
    // after it, instead of the one man chasing a ball rolling away from him
    if (
      dirCue.approachPhase === 'pass_to_actor' &&
      dirCue.approachPassSent &&
      state.ball.ownerIdx === null &&
      state.ball.flightProgress >= 1 &&
      state.ball.receptionWindow <= 0 &&
      state.ball.passTargetIdx === null &&
      bodyGapM(receiver, state.ball.x, state.ball.y) > DIRECTOR_TOUCH_REACH_M
    ) {
      dirCue.approachPhase = 'recover';
      dirCue.approachRecoverIdx = findNearestOutfieldIdx(atkAgents, state.ball.x, state.ball.y);
      dirCue.approachRecoverTimer = 0;
      dirCue.approachPassSent = false;
      state.stats.directorMissedFeedRecovers = (state.stats.directorMissedFeedRecovers ?? 0) + 1;
    }

    const chaseLooseBallTarget =
      state.ball.ownerIdx === null && state.ball.flightProgress >= 1
        ? { x: state.ball.x, y: state.ball.y }
        : state.ball.ownerIdx === null &&
            state.ball.flightProgress < 1 &&
            state.ball.passTargetTeamIsHome === isH &&
            state.ball.passTargetIdx === receiverIdx
          ? { x: state.ball.destX, y: state.ball.destY }
          : null;
    // v12.52 a man early for the feed settles on its line (an arrive slowdown) instead of running
    // through the spot before it gets there; a late one still runs onto it flat out
    let receiverEarlyForFeed = false;
    if (chaseLooseBallTarget && state.ball.flightProgress < 1) {
      const ballLeftSec = Math.max(0, (1 - state.ball.flightProgress) * state.ball.flightDuration);
      const recvEta = resolveRunnerReachSec(
        receiver,
        chaseLooseBallTarget,
        Math.max(0.08, receiver.profile.baseMaxSpeed) * 1.1 * 1.26,
      );
      receiverEarlyForFeed = recvEta + DIRECTOR_RECEIVER_EARLY_MARGIN_SEC < ballLeftSec;
    }

    if (isSolo) {
      if (dirCue.approachRecoverIdx !== assister.slotIndex) {
        applyAgentSteering({
          agent: assister,
          targetX: passerDest.x,
          targetY: clamp(0.50 - fl * 0.10, 0.25, 0.75),
          sprintDemand: 0.78,
          teammates: atkAgents,
          doctrine: atkDoctrine,
          dt,
          speedBoost: 1.18,
        });
      }
      if (dirCue.approachPhase !== 'recover' || dirCue.approachRecoverIdx !== scorer.slotIndex) {
        applyAgentSteering({
          agent: scorer,
          targetX: chaseLooseBallTarget ? chaseLooseBallTarget.x : receiverTarget.x,
          targetY: chaseLooseBallTarget ? chaseLooseBallTarget.y : receiverTarget.y,
          sprintDemand: 1.0,
          teammates: atkAgents,
          doctrine: atkDoctrine,
          dt,
          skipSeparation: true,
          speedBoost: 1.28,
        });
      }
      if (defender) {
        applyAgentSteering({
          agent: defender,
          targetX: atkX(isH, clamp(soloHandoverDepth + 0.13, 0.63, 0.77)),
          targetY: lerp(halfSpaceY, scorerDest.y, 0.35),
          sprintDemand: 0.92,
          teammates: defAgents,
          jockeyBallPos: { x: state.ball.x, y: state.ball.y },
          doctrine: defDoctrine,
          dt,
          speedBoost: 1.20,
          isDefendingTeam: true,
        });
      }
    } else {
      if (dirCue.approachPhase !== 'recover' || dirCue.approachRecoverIdx !== assister.slotIndex) {
        applyAgentSteering({
          agent: assister,
          targetX: chaseLooseBallTarget ? chaseLooseBallTarget.x : passerDest.x,
          targetY: chaseLooseBallTarget ? chaseLooseBallTarget.y : passerDest.y,
          sprintDemand: 1.0,
          teammates: atkAgents,
          jockeyBallPos: { x: state.ball.x, y: state.ball.y },
          doctrine: atkDoctrine,
          dt,
          skipSeparation: chaseLooseBallTarget !== null,
          noArriveSlowdown: chaseLooseBallTarget !== null && !receiverEarlyForFeed,
          speedBoost: 1.26,
        });
      }
      // v12.42: he waits on the line until the ball is played (never offside before the pass)
      const approachHoldX = resolveOnsideHoldX(
        computeOffsideLineX(defAgents, state.ball.x, isH),
        isH,
        DIRECTOR_ONSIDE_HOLD_MARGIN,
      );
      const intermediateScorerDepth = Math.min(
        getAttackDepth(isH, scorerDest.x),
        Math.max(0.54, getAttackDepth(isH, passerDest.x) + 0.08),
        getAttackDepth(isH, approachHoldX),
      );
      if (dirCue.approachPhase !== 'recover' || dirCue.approachRecoverIdx !== scorer.slotIndex) {
        applyAgentSteering({
          agent: scorer,
          targetX: atkX(isH, intermediateScorerDepth),
          targetY: lerp(scorer.y, scorerDest.y, 0.62),
          sprintDemand: 1.0,
          teammates: atkAgents,
          doctrine: atkDoctrine,
          dt,
          // v12.38: the later receiver gets into position at a real sprint (was 1.24)
          speedBoost: DIRECTOR_RECEIVER_MAX_SPEED_BOOST,
        });
      }
      if (defender) {
        applyAgentSteering({
          agent: defender,
          targetX: lerp(atkX(isH, intermediateScorerDepth), atkX(isH, 0.90), 0.45),
          targetY: lerp(scorer.y, scorerDest.y, 0.55),
          sprintDemand: 0.88,
          teammates: defAgents,
          jockeyBallPos: { x: state.ball.x, y: state.ball.y },
          doctrine: defDoctrine,
          dt,
          isDefendingTeam: true,
        });
      }
    }

    const receivedByActor =
      state.ball.ownerTeamIsHome === isH && state.ball.ownerIdx === receiverIdx;
    const ballNearActor =
      state.ball.ownerTeamIsHome !== !isH &&
      state.ball.z < 0.1 &&
      bodyGapM(receiver, state.ball.x, state.ball.y) <= DIRECTOR_TOUCH_REACH_M;
    const soloReadyInMidfield = !isSolo || getAttackDepth(isH, scorer.x) >= 0.46;
    // v12.50: real carrying speed (8-9 m/s) needs longer than 1.75 s to bring a deep solo ball
    // to midfield, so a solo carrier keeps driving on until he gets there (capped).
    const soloStillCarrying =
      isSolo && receivedByActor && !soloReadyInMidfield && dirCue.stageTimer < SOLO_APPROACH_CARRY_MAX_SEC;

    if (
      (receivedByActor && soloReadyInMidfield) ||
      (dirCue.stageTimer >= dirCue.stageDuration && !soloStillCarrying && (receivedByActor || ballNearActor))
    ) {
      if (!receivedByActor && ballNearActor) {
        state.ball.ownerTeamIsHome = isH;
        state.ball.ownerIdx = receiverIdx;
        recordBallTouch(state.ball, isH, receiverIdx);
        state.ball.flightType = 'carry';
        receiver.carrierPhase = 'carry_space';
      }
      if (isSolo) {
        dirCue.soloPhase = 'engage_duel';
        dirCue.soloDuelTimer = 0;
        dirCue.soloOrigin = { x: scorer.x, y: scorer.y };
        dirCue.soloSkillId = null;
        dirCue.soloWaypoint = undefined;
      }
      dirCue.stage = 'execute_route';
      dirCue.stageTimer = 0;
      dirCue.stageDuration = isSolo
        ? 3.4
        : dirCue.pattern === 'rebound_finish'
          ? 2.8
          : dirCue.attackRoute === 'low_block_counter'
            ? 2.8
            : 2.4;
      dirCue.routeSubStep = 0;
    } else if (dirCue.stageTimer >= dirCue.stageDuration) {
      // Ball still distant: launch crisp flight from real current ball position instead of snapping ownership!
      const alreadyFlyingToActor =
        state.ball.ownerIdx === null &&
        state.ball.flightProgress < 1 &&
        state.ball.passTargetTeamIsHome === isH &&
        state.ball.passTargetIdx === receiverIdx;
      const timeoutKicker = alreadyFlyingToActor ? null : findDirectorKicker(state, isH);
      if (timeoutKicker && timeoutKicker.slotIndex !== receiverIdx) {
        // v12.52 played into his stride (where he will be when it arrives), at a pace he can meet -
        // not at the spot he is running away from
        let leadX = receiver.x;
        let leadY = receiver.y;
        for (let iter = 0; iter < 2; iter += 1) {
          const leadSec = resolvePassFlightTiming(
            'ground_pass',
            Math.hypot(leadX - state.ball.x, leadY - state.ball.y),
            0.56,
            undefined,
            meterDist(leadX - state.ball.x, leadY - state.ball.y),
          ).duration;
          leadX = clamp(receiver.x + receiver.vx * leadSec, 0.03, 0.97);
          leadY = clamp(receiver.y + receiver.vy * leadSec, 0.04, 0.96);
        }
        const leadRunSpeed =
          Math.max(0.08, receiver.profile.baseMaxSpeed) * 1.1 * DIRECTOR_RECEIVER_MAX_SPEED_BOOST;
        launchBallFlight({
          state,
          flightType: 'ground_pass',
          fromX: state.ball.x,
          fromY: state.ball.y,
          toX: leadX,
          toY: leadY,
          targetTeamIsHome: isH,
          targetIdx: receiverIdx,
          passerIsHome: isH,
          passerIdx: timeoutKicker.slotIndex,
          speedOverride: 0.56,
          minDuration:
            resolveRunnerReachSec(receiver, { x: leadX, y: leadY }, leadRunSpeed) + DIRECTOR_DELIVERY_WEIGHT_SLACK_SEC,
        });
      } else if (
        !alreadyFlyingToActor &&
        state.ball.ownerTeamIsHome === !isH &&
        state.ball.ownerIdx !== null &&
        dirCue.approachPhase !== 'recover'
      ) {
        // Opponent kept it: send the nearest attacker in for a real tackle
        dirCue.approachPhase = 'recover';
        dirCue.approachRecoverIdx = findNearestOutfieldIdx(atkAgents, state.ball.x, state.ball.y);
        dirCue.approachRecoverTimer = 0;
        dirCue.approachPassSent = false;
      } else if (
        !alreadyFlyingToActor &&
        !timeoutKicker &&
        state.ball.ownerIdx === null &&
        state.ball.flightProgress >= 1 &&
        dirCue.approachPhase !== 'recover'
      ) {
        // v12.53 the feed ran loose and nobody is on it: the nearest attacker goes and gets it (no watching)
        dirCue.approachPhase = 'recover';
        dirCue.approachRecoverIdx = findNearestOutfieldIdx(atkAgents, state.ball.x, state.ball.y);
        dirCue.approachRecoverTimer = 0;
        dirCue.approachPassSent = false;
      }
      // v12.52 a feed really on its way to him is let arrive (at most one more ground-pass flight)
      // v12.53 ...and so is any ball still in his side's play: one flying to any of them (a feed played
      // this very tick, a clearance dropping to a team-mate), one a team-mate won and is a step off,
      // or a live ball on the ground a team-mate is running down - it is played on, no ruling on it
      const ballComingToUs =
        state.ball.ownerIdx === null && state.ball.flightProgress < 1 && state.ball.passTargetTeamIsHome === isH;
      const teamMateOnIt = state.ball.ownerTeamIsHome === isH && state.ball.ownerIdx !== null;
      const recoverChasingLoose =
        dirCue.approachPhase === 'recover' &&
        state.ball.ownerIdx === null &&
        state.ball.flightProgress >= 1 &&
        state.ball.z < 0.1;
      const recoverChaser =
        recoverChasingLoose && dirCue.approachRecoverIdx !== undefined
          ? atkAgents[dirCue.approachRecoverIdx]
          : undefined;
      // once granted it holds for the feed he then plays on (the pass is let arrive in the same window)
      if (recoverChaser && bodyGapM(recoverChaser, state.ball.x, state.ball.y) <= DIRECTOR_RECOVER_LOOSE_GRACE_GAP_M) {
        dirCue.approachLooseGrace = true;
      }
      const recoverGrace = dirCue.approachLooseGrace ? DIRECTOR_RECOVER_LOOSE_GRACE_SEC : 0;
      const feedArriving =
        (ballComingToUs || teamMateOnIt || recoverChasingLoose) &&
        dirCue.stageTimer < 3.2 + MAX_APPROACH_OVERTIME_SEC + GROUND_PASS_MAX_SEC + recoverGrace;
      if (dirCue.stageDuration < 3.2) {
        dirCue.stageDuration = Math.min(3.2, dirCue.stageDuration + 0.5);
      } else if (dirCue.stageTimer >= 3.2 + MAX_APPROACH_OVERTIME_SEC && !feedArriving) {
        // v12.37 failsafe: nobody could play the ball to the actor (no kicker on it, ball stuck in a
        // scrum / in the air). The nearest attacker is designated to win it and the cue moves on.
        dirCue.approachRecoverIdx = findNearestOutfieldIdx(atkAgents, state.ball.x, state.ball.y);
        dirCue.failsafeCount = (dirCue.failsafeCount ?? 0) + 1;
        state.stats.directorFailsafes += 1;
        dirCue.forcedFinish = true;
        dirCue.stage = 'execute_route';
        dirCue.stageTimer = 0;
        dirCue.stageDuration = 2.4;
        dirCue.routeSubStep = 0;
      }
    }
    return;
  }

  // ── STAGE 2: EXECUTE ROUTE (NEVER SHOOTS OUTSIDE REALISTIC SHOOTING RANGE!) ──
  if (dirCue.stage === 'execute_route') {
    // v12.37 failsafe: a sub-step that outlived MAX_ROUTE_STAGE_SEC is abandoned for the plain finish
    if (dirCue.forcedFinish) {
      stepDirectorFailsafeFinish(state, dirCue, scorer, scorerDest, dt);
      return;
    }
    // 1) Direct FK & PK: crisp run-up straight to exact setPieceSpot, then shoot from spot!
    if (dirCue.pattern === 'penalty_kick' || dirCue.pattern === 'direct_free_kick') {
      const spot = dirCue.setPieceSpot ?? scorerDest;
      // Keep ball locked on the spot until foot strikes it!
      resetBallToSpot(state, spot.x, spot.y, null, null);
      const isFk = dirCue.pattern === 'direct_free_kick';
      applyAgentSteering({
        agent: scorer,
        targetX: spot.x,
        targetY: spot.y,
        sprintDemand: 0.95,
        teammates: atkAgents,
        jockeyBallPos: isFk ? { x: spot.x, y: spot.y } : undefined,
        doctrine: atkDoctrine,
        dt,
        skipSeparation: true,
        noArriveSlowdown: isFk,
        speedBoost: isFk ? 1.28 : 1.22,
      });
      if (isFk) {
        // v12.78 the run-up angles in, but his body never turns off the goal
        const aim = Math.atan2(0.5 - scorer.y, atkX(isH, 1) - scorer.x);
        const moving = Math.hypot(scorer.vx, scorer.vy) > 1e-5;
        faceAgentToward(scorer, resolveRunUpFacing(Math.atan2(scorer.vy, scorer.vx), aim, moving), dt);
      }
      const distToSpot = Math.hypot(scorer.x - spot.x, scorer.y - spot.y);
      // v12.42 a free kick is struck at the end of its 0.38s run-up (the foot on the ball), a penalty on arrival
      if (distToSpot < (isFk ? 0.008 : 0.022) || dirCue.stageTimer >= dirCue.stageDuration) {
        triggerDirectorShot(state, dirCue, scorer);
      }
      return;
    }

    // 2) Corner Kick: cross from EXACT corner flag into penalty box -> header/volley OR 6-yard goalmouth scramble!
    if (dirCue.pattern === 'corner_kick') {
      const cornerSpot = dirCue.setPieceSpot ?? passerDest;
      if (dirCue.routeSubStep === 0) {
        dirCue.routeSubStep = 1;
        const firstDrop: SimVec2 =
          dirCue.scrambleMode === 'goalmouth_scramble'
            ? { x: atkX(isH, 0.918), y: clamp(0.5 + fl * 0.055, 0.40, 0.60) }
            : scorerDest;
        // v12.42 in-swinger bends toward goal, out-swinger away from it
        const ctrl: SimVec2 = {
          x: atkX(isH, (dirCue.cornerSwing ?? 1) > 0 ? 0.955 : 0.9),
          y: lerp(cornerSpot.y, firstDrop.y, 0.42),
        };
        launchBallFlight({
          state,
          flightType: 'cross',
          fromX: cornerSpot.x,
          fromY: cornerSpot.y,
          toX: firstDrop.x,
          toY: firstDrop.y,
          ctrlX: ctrl.x,
          ctrlY: ctrl.y,
          targetTeamIsHome: dirCue.scrambleMode === 'goalmouth_scramble' ? null : isH,
          targetIdx: dirCue.scrambleMode === 'goalmouth_scramble' ? null : scorer.slotIndex,
          passerIsHome: isH,
          passerIdx: assister.slotIndex,
          speedOverride: 0.44,
          maxArcZ: 0.85,
          arcColor: '#bae6fd',
        });
        state.runIndicators.push({
          from: { x: scorer.x, y: scorer.y },
          to: scorerDest,
          color: '#34d399',
          alpha: 0.72,
          isThirdMan: false,
        });
      }
      // v12.42 the train keeps attacking its three zones while the ball is in the air
      if (dirCue.routeSubStep === 1) steerDirectorCornerTrain(state, dirCue, atkAgents, atkDoctrine, dt);
      if (assister && assister !== scorer) {
        // v12.38: the kicker walks back onto the pitch from the apron after his delivery
        applyAgentSteering({
          agent: assister,
          targetX: atkX(isH, 0.94),
          targetY: cornerSpot.y < 0.5 ? 0.1 : 0.9,
          sprintDemand: 0.55,
          teammates: atkAgents,
          doctrine: atkDoctrine,
          dt,
        });
      }

      if (
        dirCue.scrambleMode === 'goalmouth_scramble' &&
        dirCue.routeSubStep === 1 &&
        state.ball.flightProgress >= 0.94
      ) {
        // First aerial duel knocks the ball loose inside the 6-yard box!
        dirCue.routeSubStep = 2;
        dirCue.scrambleTimer = 0;
        dirCue.reboundTriggered = true;
        state.stats.secondChanceScrambles += 1;
        state.tacticalLabel = '문전 혼전';
        state.tacticalLabelTeamIsHome = isH;
        state.impactRing = {
          x: state.ball.x,
          y: state.ball.y,
          alpha: 0.9,
          color: '#fbbf24',
        };
        const ricochetBody = resolveRicochetBody(state);
        launchBallFlight({
          state,
          flightType: 'loose',
          fromX: state.ball.x,
          fromY: state.ball.y,
          toX: scorerDest.x,
          toY: scorerDest.y,
          targetTeamIsHome: isH,
          targetIdx: scorer.slotIndex,
          passerIsHome: ricochetBody.isHome,
          passerIdx: ricochetBody.idx,
          speedOverride: 0.34,
          maxArcZ: 0.28,
          physicalBounce: true,
        });
      }

      if (dirCue.scrambleMode === 'goalmouth_scramble' && dirCue.routeSubStep === 2) {
        dirCue.scrambleTimer += dt;
        // 2 attackers + 2 defenders + GK crash the 6-yard loose ball
        const secondAtk = atkAgents.find(
          (a) => a.slotIndex !== 0 && a.slotIndex !== scorer.slotIndex && a.slotIndex !== assister.slotIndex,
        );
        const secondDef = defAgents.find(
          (d) => d.slotIndex !== 0 && d.slotIndex !== defender?.slotIndex,
        );
        if (secondAtk) {
          applyAgentSteering({
            agent: secondAtk,
            targetX: atkX(isH, 0.928),
            targetY: clamp(scorerDest.y + fl * 0.055, 0.38, 0.62),
            sprintDemand: 1.0,
            teammates: atkAgents,
            doctrine: atkDoctrine,
            dt,
            speedBoost: 1.22,
          });
        }
        if (secondDef) {
          applyAgentSteering({
            agent: secondDef,
            targetX: atkX(isH, 0.942),
            targetY: clamp(scorerDest.y - fl * 0.045, 0.38, 0.62),
            sprintDemand: 1.0,
            teammates: defAgents,
            jockeyBallPos: { x: state.ball.x, y: state.ball.y },
            doctrine: defDoctrine,
            dt,
            speedBoost: 1.22,
            isDefendingTeam: true,
          });
        }
        applyAgentSteering({
          agent: gkAny,
          targetX: atkX(isH, 0.962),
          targetY: clamp(state.ball.y, 0.42, 0.58),
          sprintDemand: 1.0,
          teammates: defAgents,
          jockeyBallPos: { x: state.ball.x, y: state.ball.y },
          doctrine: defDoctrine,
          dt,
          skipSeparation: true,
          isDefendingTeam: true,
        });
        gkAny.directorSteerAt = state.simTime;
      }

      applyAgentSteering({
        agent: scorer,
        targetX: scorerDest.x,
        targetY: scorerDest.y,
        sprintDemand: 1.0,
        teammates: atkAgents,
        jockeyBallPos: { x: state.ball.x, y: state.ball.y },
        doctrine: atkDoctrine,
        dt,
        skipSeparation: true,
        speedBoost: 1.26,
      });
      if (defender) {
        applyAgentSteering({
          agent: defender,
          targetX: lerp(defender.x, scorerDest.x + (isH ? 0.015 : -0.015), 0.72),
          targetY: lerp(defender.y, scorerDest.y + fl * 0.025, 0.72),
          sprintDemand: 0.95,
          teammates: defAgents,
          jockeyBallPos: { x: state.ball.x, y: state.ball.y },
          doctrine: defDoctrine,
          dt,
          isDefendingTeam: true,
        });
      }

      const ballNearScorer =
        Math.hypot(state.ball.x - scorer.x, state.ball.y - scorer.y) <= 0.06;
      const inRange = isShotStrikeReady(isH, scorer.x, state.ball.x, dirCue.minShotDepth, scorer.y, state.ball.y);
      const crossArrived =
        dirCue.scrambleMode === 'goalmouth_scramble'
          ? dirCue.routeSubStep === 2 &&
            (dirCue.scrambleTimer >= Math.min(0.45, dirCue.scrambleDuration) ||
              (state.ball.ownerTeamIsHome === isH && state.ball.ownerIdx === scorer.slotIndex))
          : (state.ball.ownerTeamIsHome === isH && state.ball.ownerIdx === scorer.slotIndex) ||
            (state.ball.flightProgress >= 0.95 && ballNearScorer);
      if (crossArrived && inRange && ballNearScorer) {
        triggerDirectorShot(state, dirCue, scorer);
      } else if (dirCue.stageTimer >= dirCue.stageDuration) {
        const hasCornerBall = ensureDirectorActorBallControl(
          state,
          isH,
          scorer,
          atkAgents,
          atkDoctrine,
          dt,
        );
        applyAgentSteering({
          agent: scorer,
          targetX: scorerDest.x,
          targetY: scorerDest.y,
          sprintDemand: 1.0,
          teammates: atkAgents,
          jockeyBallPos: { x: state.ball.x, y: state.ball.y },
          doctrine: atkDoctrine,
          dt,
          skipSeparation: true,
          speedBoost: 1.30,
        });
        if (
          hasCornerBall &&
          inRange &&
          Math.hypot(state.ball.x - scorer.x, state.ball.y - scorer.y) <= 0.06
        ) {
          triggerDirectorShot(state, dirCue, scorer);
        }
      }
      return;
    }

    // 3) Solo dribble: 3-stage authentic 1v1 (engage_duel -> skill_beat -> cut_in_drive), zero sine-wave zig-zag!
    if (dirCue.attackRoute === 'solo_dribble') {
      if (
        !ensureDirectorActorBallControl(
          state,
          isH,
          scorer,
          atkAgents,
          atkDoctrine,
          dt,
        )
      ) {
        return;
      }
      const soloPhase = dirCue.soloPhase ?? 'engage_duel';

      if (soloPhase === 'engage_duel') {
        const engageDepth = clamp(Math.max(0.66, getAttackDepth(isH, scorer.x) + 0.14), 0.64, 0.76);
        const engageTarget: SimVec2 = { x: atkX(isH, engageDepth), y: halfSpaceY };
        // v12.56 a live dribbler runs straight at the man in front of him (his open shoulder), not at
        // a spot: the defender jockeys off, so the gap only closes if he goes at it
        const liveFoe = dirCue.live ? findLiveTakeOnTarget(state, scorer, isH, LIVE_TAKE_ON_SCAN_M) : undefined;
        if (liveFoe) {
          const shoulder = liveFoe.y >= scorer.y ? -1 : 1;
          engageTarget.x = liveFoe.x;
          engageTarget.y = clamp(liveFoe.y + shoulder * 0.012, 0.06, 0.94);
        }
        applyAgentSteering({
          agent: scorer,
          targetX: engageTarget.x,
          targetY: engageTarget.y,
          sprintDemand: 1.0,
          teammates: atkAgents,
          doctrine: atkDoctrine,
          dt,
          skipSeparation: true,
          speedBoost: 1.26,
        });
        if (dirCue.live) {
          // v12.56 a live solo run takes on the real man in front of him (who defends it himself): the
          // duel is decided by the two of them, and a free run with nobody near is just a run
          stepLiveSoloEngage(state, dirCue, scorer, isH);
          return;
        }
        if (defender) {
          // Goal-side defender stands strictly AHEAD of the dribbler blocking the lane to goal
          applyAgentSteering({
            agent: defender,
            targetX: atkX(isH, clamp(getAttackDepth(isH, scorer.x) + 0.055, 0.56, 0.84)),
            targetY: lerp(scorer.y, scorerDest.y, 0.30),
            sprintDemand: 0.94,
            teammates: defAgents,
            jockeyBallPos: { x: state.ball.x, y: state.ball.y },
            doctrine: defDoctrine,
            dt,
            speedBoost: 1.22,
            isDefendingTeam: true,
          });
        }
        const defDist = defender
          ? Math.hypot(defender.x - scorer.x, defender.y - scorer.y)
          : 999;
        if (defDist < 0.068 || !defender) {
          const prevDuelT = dirCue.soloDuelTimer ?? 0;
          dirCue.soloDuelTimer = prevDuelT + dt;
          if (defender && defDist < 0.058) {
            setAgentPose(scorer, 'duel_clash', 0.16, 'duel_spark');
            setAgentPose(defender, 'duel_clash', 0.16, 'duel_spark');
            state.tacticalLabel = '1대1 경합';
            state.tacticalLabelTeamIsHome = isH;
            if (prevDuelT < 0.06 && dirCue.soloDuelTimer >= 0.06) {
              state.impactRing = {
                x: (scorer.x + defender.x) * 0.5,
                y: (scorer.y + defender.y) * 0.5,
                alpha: 0.75,
                color: '#f59e0b',
              };
            }
          }
        }

        if (
          (dirCue.soloDuelTimer ?? 0) >= 0.22 ||
          getAttackDepth(isH, scorer.x) >= 0.73 ||
          dirCue.stageTimer >= 0.85
        ) {
          const chosenSkillId: PitchSkillMoveId = pickWeightedTakeOnSkillId(
            nextSimRng(state),
            scorer.profile.attrs.dri,
            resolveAttrPac(scorer.profile.attrs),
          );
          const spec = SKILL_MOVE_CATALOG[chosenSkillId];
          const lateralSign: -1 | 1 = scorer.y > 0.5 ? -1 : 1;
          const dirSign = isH ? 1 : -1;
          const endX = clamp(scorer.x + dirSign * Math.max(0.068, spec.advanceX), 0.10, 0.90);
          const endY = clamp(scorer.y + lateralSign * Math.max(0.048, spec.lateralDelta), 0.16, 0.84);

          state.activeSkillMove = {
            id: chosenSkillId,
            isHome: isH,
            actorIdx: scorer.slotIndex,
            defenderIdx: defender?.slotIndex ?? null,
            progress: 0,
            duration: spec.duration,
            lateralSign,
            beatDefender: true,
            startX: scorer.x,
            startY: scorer.y,
            endX,
            endY,
            ballStartX: state.ball.x,
            ballStartY: state.ball.y,
            stage: 'setup',
            spinPhase: 0,
            ballOffsetX: state.ball.x - scorer.x,
            ballOffsetY: state.ball.y - scorer.y,
            spritePose: spec.spritePose,
            fxCue: spec.fxCue,
            allowDuringDirector: true,
          };
          state.stats.skillMoveAttemptsById[chosenSkillId] += 1;
          state.stats.skillMoveSuccessById[chosenSkillId] += 1;
          state.stats.dribbles += 1;
          setAgentPose(scorer, spec.spritePose, spec.duration + 0.04, spec.fxCue);
          triggerPitchCallout(state, spec.labelKo, scorer.x, scorer.y, isH, spec.fxCue, 1.15);
          dirCue.soloPhase = 'skill_beat';
          dirCue.soloSkillId = chosenSkillId;
          dirCue.soloDuelTimer = 0;
        }
        return;
      }

      if (soloPhase === 'skill_beat') {
        if (defender) {
          const wrongFootSign = scorer.y > 0.5 ? 1 : -1;
          defender.touchCooldown = 0.8;
          applyAgentSteering({
            agent: defender,
            targetX: defender.x,
            targetY: clamp(scorer.y + wrongFootSign * 0.055, 0.15, 0.85),
            sprintDemand: 0.35,
            teammates: defAgents,
            jockeyBallPos: { x: state.ball.x, y: state.ball.y },
            doctrine: defDoctrine,
            dt,
            isDefendingTeam: true,
          });
        }
        if (!state.activeSkillMove || state.activeSkillMove.progress >= 0.98) {
          state.activeSkillMove = null;
          dirCue.soloPhase = 'cut_in_drive';
          dirCue.soloDuelTimer = 0;
          dirCue.soloOrigin = { x: scorer.x, y: scorer.y };
          dirCue.soloWaypoint = {
            x: lerp(scorer.x, scorerDest.x, 0.45),
            y: scorerDest.y,
          };
          state.tacticalLabel = '하프스페이스 침투';
          state.tacticalLabelTeamIsHome = isH;
        }
        return;
      }

      // Stage 3: cut_in_drive — smooth single-bend quadratic Bezier burst into shooting range
      // v12.56 a live run by a top dribbler goes on at the next man when one steps across him
      // v12.57 ... when he wants to (weighed once per man); declined with the man on him, play decides
      if (dirCue.live) {
        const next = resolveChainNextTakeOn(state, dirCue, scorer, isH);
        if (next === 'go') {
          dirCue.soloPhase = 'engage_duel';
          dirCue.soloDuelTimer = 0;
          dirCue.stageTimer = 0;
          return;
        }
        if (next === 'decline') {
          endLiveAttackCue(state, 'handoff');
          return;
        }
      }
      dirCue.soloDuelTimer = (dirCue.soloDuelTimer ?? 0) + dt;
      const driveT = clamp((dirCue.soloDuelTimer ?? 0) / 0.65, 0, 1);
      const origin = dirCue.soloOrigin ?? { x: scorer.x, y: scorer.y };
      const ctrl = dirCue.soloWaypoint ?? {
        x: lerp(origin.x, scorerDest.x, 0.45),
        y: scorerDest.y,
      };
      const bezTarget = quadBezier(origin, ctrl, scorerDest, clamp(driveT + 0.16, 0, 1));
      applyAgentSteering({
        agent: scorer,
        targetX: bezTarget.x,
        targetY: bezTarget.y,
        sprintDemand: 1.0,
        teammates: atkAgents,
        jockeyBallPos: { x: state.ball.x, y: state.ball.y },
        doctrine: atkDoctrine,
        dt,
        skipSeparation: true,
        speedBoost: 1.30,
      });
      if (defender) {
        applyAgentSteering({
          agent: defender,
          targetX: clamp(scorer.x + (isH ? -0.05 : 0.05), 0.08, 0.92),
          targetY: scorer.y + fl * 0.04,
          sprintDemand: 0.55,
          teammates: defAgents,
          jockeyBallPos: { x: state.ball.x, y: state.ball.y },
          doctrine: defDoctrine,
          dt,
          isDefendingTeam: true,
        });
      }
      const inRange = isShotStrikeReady(isH, scorer.x, state.ball.x, dirCue.minShotDepth, scorer.y, state.ball.y);
      const nearDest = Math.hypot(scorer.x - scorerDest.x, scorer.y - scorerDest.y) < 0.055;
      const ballNearScorer =
        Math.hypot(state.ball.x - scorer.x, state.ball.y - scorer.y) <= 0.06;
      // v12.56 a live run that has beaten its man and sees the goal open in the box hits it there and
      // then (short of the box the drive carries on to its spot - that is the better chance)
      // v12.57 ... as a chance per second: how "on" it is, his feet, his temperament (a lay-off to a
      // free man in a better spot is weighed the same way)
      const soloAct =
        dirCue.live === true && state.ball.ownerTeamIsHome === isH && state.ball.ownerIdx === scorer.slotIndex
          ? rollLiveFinishDecision(state, dirCue, scorer, isH, atkAgents, defAgents, dirCue.soloDuelTimer ?? 0, atkDoctrine.composure, dt)
          : 'none';
      if (soloAct === 'layoff') {
        endLiveAttackCue(state, 'handoff');
        return;
      }
      const decisiveSolo = soloAct === 'strike';
      if (
        inRange &&
        ballNearScorer &&
        (driveT >= 0.72 || nearDest || dirCue.stageTimer >= dirCue.stageDuration || decisiveSolo)
      ) {
        if (decisiveSolo && driveT < 0.72 && !nearDest) state.stats.decisiveStrikes = (state.stats.decisiveStrikes ?? 0) + 1;
        state.activeSkillMove = null;
        triggerDirectorShot(state, dirCue, scorer);
      } else if (dirCue.stageTimer >= dirCue.stageDuration) {
        applyAgentSteering({
          agent: scorer,
          targetX: scorerDest.x,
          targetY: scorerDest.y,
          sprintDemand: 1.0,
          teammates: atkAgents,
          doctrine: atkDoctrine,
          dt,
          skipSeparation: true,
          speedBoost: 1.32,
        });
      }
      return;
    }

    // 4) Rebound second-chance & Goalmouth Scramble:
    //    Sub-step 0: 1st shooter fires toward goal.
    //    Sub-step 1: 1st shot hits GK parry / post / defender block.
    //    Sub-step 2: Live 6-yard box loose-ball scramble (2 attackers + 2 defenders + GK crash box + optional ricochet).
    //    Sub-step 3: Scorer pounces on 2nd ball -> immediate decisive finish (zero stalling!).
    if (dirCue.pattern === 'rebound_finish') {
      const firstShooterTarget: SimVec2 = { x: atkX(isH, 0.79), y: halfSpaceY };
      const secondAtk = atkAgents.find(
        (a) => a.slotIndex !== 0 && a.slotIndex !== scorer.slotIndex && a.slotIndex !== assister.slotIndex,
      );
      const secondDef = defAgents.find(
        (d) => d.slotIndex !== 0 && d.slotIndex !== defender?.slotIndex,
      );

      if (dirCue.routeSubStep === 0) {
        const hasAssisterBall = ensureDirectorActorBallControl(
          state,
          isH,
          assister,
          atkAgents,
          atkDoctrine,
          dt,
        );
        if (hasAssisterBall) {
          applyAgentSteering({
            agent: assister,
            targetX: firstShooterTarget.x,
            targetY: firstShooterTarget.y,
            sprintDemand: 1.0,
            teammates: atkAgents,
            doctrine: atkDoctrine,
            dt,
            skipSeparation: true,
            speedBoost: 1.26,
          });
        }
        // v12.42: the rebound poacher holds the line until the first shot is struck (a parry or a
        // block never puts an offside player back onside)
        const poacherHoldDepth = resolveDirectorScorerHoldDepth(
          state,
          dirCue,
          defAgents,
          getAttackDepth(isH, scorerDest.x),
        );
        applyAgentSteering({
          agent: scorer,
          targetX: atkX(isH, poacherHoldDepth),
          targetY: scorerDest.y,
          sprintDemand: 1.0,
          teammates: atkAgents,
          doctrine: atkDoctrine,
          dt,
          skipSeparation: true,
          speedBoost: 1.26,
        });
        const poacherReady =
          isDirectorScorerLineReady(state, dirCue, scorer, defAgents) ||
          dirCue.stageTimer >= DIRECTOR_LINE_GATE_TIMEOUT_SEC;
        if (
          hasAssisterBall &&
          poacherReady &&
          (isWithinShootingZone(isH, assister.x, 0.70) || dirCue.stageTimer >= 1.15)
        ) {
          if (!isDirectorScorerLineReady(state, dirCue, scorer, defAgents)) {
            snapDirectorScorerToLine(state, dirCue, scorer, defAgents);
          }
          noteDirectorAssistLine(state, dirCue, scorer, computeOffsideLineX(defAgents, state.ball.x, isH));
          dirCue.routeSubStep = 1;
          let deflectSpot: SimVec2 =
            dirCue.reboundOrigin === 'woodwork'
              ? { x: atkX(isH, 0.978), y: fl < 0 ? 0.42 : 0.58 }
              : dirCue.reboundOrigin === 'blocked'
                ? { x: atkX(isH, 0.895), y: 0.50 + fl * 0.04 }
                : { x: atkX(isH, 0.952), y: 0.50 + fl * 0.035 };
          // v12.52 the first shot is saved where the keeper really gets a glove to it (his dive over
          // its flight), never at a fixed spot two or three metres away from him
          if (dirCue.reboundOrigin === 'save' && defGk) {
            const firstShotDur = resolvePassFlightTiming(
              'shot',
              Math.hypot(deflectSpot.x - state.ball.x, deflectSpot.y - state.ball.y),
              0.56,
              undefined,
              meterDist(deflectSpot.x - state.ball.x, deflectSpot.y - state.ball.y),
            ).duration;
            const gkReachM =
              Math.max(0.08, defGk.profile.baseMaxSpeed) * 1.1 * PITCH_LENGTH_M * firstShotDur * 0.7 +
              GK_DIVE_REACH_M * 0.6;
            const gapM = bodyGapM(defGk, deflectSpot.x, deflectSpot.y);
            if (gapM > gkReachM) {
              const k = gkReachM / gapM;
              deflectSpot = {
                x: defGk.x + (deflectSpot.x - defGk.x) * k,
                y: clamp(defGk.y + (deflectSpot.y - defGk.y) * k, 0.43, 0.57),
              };
            }
          }
          launchBallFlight({
            state,
            flightType: 'shot',
            fromX: state.ball.x,
            fromY: state.ball.y,
            toX: deflectSpot.x,
            toY: deflectSpot.y,
            targetTeamIsHome: null,
            targetIdx: null,
            passerIsHome: isH,
            passerIdx: assister.slotIndex,
            speedOverride: 0.56,
          });
        }
        return;
      }

      // v12.52 the keeper dives / the blocker lunges onto the first shot (the body meets the ball)
      if (dirCue.routeSubStep === 1 && state.ball.flightType === 'shot') {
        const stopper =
          dirCue.reboundOrigin === 'save' ? defGk : dirCue.reboundOrigin === 'blocked' ? (defender ?? secondDef) : undefined;
        if (stopper) {
          applyAgentSteering({
            agent: stopper,
            targetX: state.ball.destX,
            targetY: state.ball.destY,
            sprintDemand: 1.0,
            teammates: defAgents,
            jockeyBallPos: { x: state.ball.x, y: state.ball.y },
            doctrine: defDoctrine,
            dt,
            skipSeparation: true,
            noArriveSlowdown: true,
            speedBoost: 1.3,
            isDefendingTeam: true,
          });
          stopper.directorSteerAt = state.simTime;
          const tLeft = (1 - state.ball.flightProgress) * state.ball.flightDuration;
          if (tLeft <= CONTACT_LUNGE_WINDOW_SEC) {
            if (stopper === defGk) setAgentPose(defGk, 'gk_dive', 0.42, 'none');
            if (stopper === defGk) applyKeeperDive(stopper, state.ball.destX, state.ball.destY, tLeft, 0, dt);
            else applyBlockLunge(stopper, state.ball.destX, state.ball.destY, tLeft, dt);
          }
        }
      }

      if (dirCue.routeSubStep === 1 && state.ball.flightProgress >= 0.94) {
        dirCue.routeSubStep = 2;
        dirCue.scrambleTimer = 0;
        dirCue.reboundTriggered = true;
        state.stats.secondChanceScrambles += 1;
        state.tacticalLabel =
          dirCue.scrambleMode === 'goalmouth_scramble' ? '문전 혼전' : '세컨찬스';
        state.tacticalLabelTeamIsHome = isH;
        // Count the initial parried/blocked shot on live metrics so 2D matches scoreboard!
        recordLiveShotEvent(state, isH, {
          onTarget: dirCue.reboundOrigin === 'save',
          isSave: dirCue.reboundOrigin === 'save',
          isGoal: false,
          xgDelta: 0.08,
        });
        state.impactRing = {
          x: state.ball.x,
          y: state.ball.y,
          alpha: 0.95,
          color:
            dirCue.reboundOrigin === 'woodwork'
              ? '#fb923c'
              : dirCue.reboundOrigin === 'blocked'
                ? '#fbbf24'
                : '#38bdf8',
        };
        // v12.49 a save puts the keeper down for a moment (he springs up and comes again after it)
        if (dirCue.reboundOrigin === 'save' && Math.hypot(gkAny.x - state.ball.x, gkAny.y - state.ball.y) <= 0.07) {
          setAgentPose(gkAny, 'gk_low_collapse_save', DIRECTOR_REBOUND_KEEPER_DOWN_SEC, 'none');
          dirCue.reboundSaveAt = state.simTime;
        }
        const plannedBounce: SimVec2 =
          dirCue.scrambleMode === 'goalmouth_scramble'
            ? {
                x: atkX(isH, 0.922),
                y: clamp(0.50 + fl * 0.035, 0.42, 0.58),
              }
            : scorerDest;
        // v12.49 the parry / block runs away from the keeper toward the poacher following it in,
        // to a spot he reaches before the keeper (still getting up) and every defender
        const bounceTarget: SimVec2 =
          dirCue.scrambleMode === 'goalmouth_scramble'
            ? plannedBounce
            : resolveDirectorReboundSpot(
                state,
                dirCue,
                plannedBounce,
                scorer,
                defAgents,
                DIRECTOR_REBOUND_BOUNCE_SPEED,
                DIRECTOR_REBOUND_BOUNCE_ARC_Z,
              );
        const ricochetBody = resolveRicochetBody(state);
        launchBallFlight({
          state,
          flightType: 'loose',
          fromX: state.ball.x,
          fromY: state.ball.y,
          toX: bounceTarget.x,
          toY: bounceTarget.y,
          targetTeamIsHome:
            dirCue.scrambleMode === 'goalmouth_scramble' ? null : isH,
          targetIdx:
            dirCue.scrambleMode === 'goalmouth_scramble'
              ? null
              : scorer.slotIndex,
          passerIsHome: ricochetBody.isHome,
          passerIdx: ricochetBody.idx,
          // v12.49 a parry / block shoots out low and quick (no slow loop in front of the keeper)
          speedOverride: dirCue.scrambleMode === 'goalmouth_scramble' ? 0.40 : DIRECTOR_REBOUND_BOUNCE_SPEED,
          maxArcZ: dirCue.scrambleMode === 'goalmouth_scramble' ? 0.34 : DIRECTOR_REBOUND_BOUNCE_ARC_Z,
          physicalBounce: true,
        });
      }

      // Goalmouth scramble secondary ricochet inside 6-yard box before scorer pounces!
      if (
        dirCue.routeSubStep === 2 &&
        dirCue.scrambleMode === 'goalmouth_scramble'
      ) {
        dirCue.scrambleTimer += dt;
        if (state.ball.flightProgress >= 0.92 || dirCue.scrambleTimer >= 0.22) {
          dirCue.routeSubStep = 3;
          state.impactRing = {
            x: state.ball.x,
            y: state.ball.y,
            alpha: 0.82,
            color: '#fbbf24',
          };
          const ricochetBody = resolveRicochetBody(state);
          const ricochetTo = resolveDirectorReboundSpot(state, dirCue, scorerDest, scorer, defAgents, 0.44, 0.16);
          launchBallFlight({
            state,
            flightType: 'loose',
            fromX: state.ball.x,
            fromY: state.ball.y,
            toX: ricochetTo.x,
            toY: ricochetTo.y,
            targetTeamIsHome: isH,
            targetIdx: scorer.slotIndex,
            passerIsHome: ricochetBody.isHome,
            passerIdx: ricochetBody.idx,
            speedOverride: 0.44,
            maxArcZ: 0.16,
            physicalBounce: true,
          });
        }
      }

      // All nearby box actors crash the 6-yard box aggressively!
      // v12.49 once the ball is loose the poacher attacks the spot it runs to; the keeper (down after
      // a save) springs up and comes at him, the nearest defenders close him down - all a step late
      const reboundLive = dirCue.routeSubStep >= 2;
      const poachTo = reboundLive && dirCue.reboundSpot ? dirCue.reboundSpot : scorerDest;
      applyAgentSteering({
        agent: scorer,
        targetX: poachTo.x,
        targetY: poachTo.y,
        sprintDemand: 1.0,
        teammates: atkAgents,
        doctrine: atkDoctrine,
        dt,
        skipSeparation: true,
        speedBoost: 1.30,
      });
      const looseAt: SimVec2 = reboundLive ? (dirCue.reboundSpot ?? state.ball) : state.ball;
      const goalMouth: SimVec2 = { x: atkX(isH, 1), y: 0.5 };
      const toGoalLen = Math.max(1e-4, Math.hypot(goalMouth.x - looseAt.x, goalMouth.y - looseAt.y));
      const goalSideOf = (gap: number): SimVec2 => ({
        x: looseAt.x + ((goalMouth.x - looseAt.x) / toGoalLen) * gap,
        y: looseAt.y + ((goalMouth.y - looseAt.y) / toGoalLen) * gap,
      });
      if (secondAtk) {
        applyAgentSteering({
          agent: secondAtk,
          targetX: atkX(isH, 0.915),
          targetY: clamp(0.50 + fl * 0.07, 0.36, 0.64),
          sprintDemand: 1.0,
          teammates: atkAgents,
          doctrine: atkDoctrine,
          dt,
          speedBoost: 1.24,
        });
      }
      // v12.49 a loose ricochet nearer him than the poacher: he goes after the ball itself (it is running
      // away from him, so he arrives a step late); otherwise he takes the goal side of where it is going
      const reboundBallLoose = reboundLive && state.ball.ownerIdx === null && state.ball.flightType !== 'shot';
      const scorerToBall = Math.hypot(scorer.x - state.ball.x, scorer.y - state.ball.y);
      const nearerTheBall = (a: PlayerAgentState): boolean =>
        reboundBallLoose && Math.hypot(a.x - state.ball.x, a.y - state.ball.y) + 0.01 < scorerToBall;
      if (defender) {
        const defenderFirst =
          reboundLive &&
          Math.hypot(defender.x - looseAt.x, defender.y - looseAt.y) + 0.012 <
            Math.hypot(scorer.x - looseAt.x, scorer.y - looseAt.y);
        const closeTo = nearerTheBall(defender)
          ? { x: state.ball.x, y: state.ball.y }
          : defenderFirst
            ? looseAt
            : reboundLive
              ? goalSideOf(0.036)
              : { x: atkX(isH, 0.935), y: clamp(scorerDest.y + fl * 0.03, 0.38, 0.62) };
        applyAgentSteering({
          agent: defender,
          targetX: closeTo.x,
          targetY: closeTo.y,
          sprintDemand: 1.0,
          teammates: defAgents,
          jockeyBallPos: { x: state.ball.x, y: state.ball.y },
          doctrine: defDoctrine,
          dt,
          speedBoost: reboundLive ? 1.08 : 1.24,
          isDefendingTeam: true,
        });
      }
      if (secondDef) {
        const coverTo = reboundLive
          ? { x: atkX(isH, 0.975), y: clamp(lerp(0.5, looseAt.y, 0.45), 0.42, 0.58) }
          : { x: atkX(isH, 0.948), y: clamp(scorerDest.y - fl * 0.04, 0.38, 0.62) };
        applyAgentSteering({
          agent: secondDef,
          targetX: coverTo.x,
          targetY: coverTo.y,
          sprintDemand: 1.0,
          teammates: defAgents,
          jockeyBallPos: { x: state.ball.x, y: state.ball.y },
          doctrine: defDoctrine,
          dt,
          speedBoost: reboundLive ? 1.08 : 1.24,
          isDefendingTeam: true,
        });
      }
      const keeperDown =
        dirCue.reboundSaveAt !== undefined &&
        state.simTime - dirCue.reboundSaveAt < DIRECTOR_REBOUND_KEEPER_DOWN_SEC;
      const keeperChases = !keeperDown && nearerTheBall(gkAny) && Math.hypot(gkAny.x - state.ball.x, gkAny.y - state.ball.y) <= 0.1;
      const keeperTo = keeperDown
        ? { x: gkAny.x, y: gkAny.y }
        : keeperChases
          ? { x: state.ball.x, y: state.ball.y }
          : reboundLive
            ? goalSideOf(0.042)
            : { x: atkX(isH, 0.964), y: clamp(state.ball.y, 0.42, 0.58) };
      applyAgentSteering({
        agent: gkAny,
        targetX: keeperTo.x,
        targetY: keeperTo.y,
        sprintDemand: keeperDown ? 0 : 1.0,
        teammates: defAgents,
        jockeyBallPos: { x: state.ball.x, y: state.ball.y },
        doctrine: defDoctrine,
        dt,
        skipSeparation: true,
        speedBoost: reboundLive && !keeperDown ? GK_RUSH_SPEED_BOOST : 1,
        isDefendingTeam: true,
      });
      if (
        reboundLive &&
        !keeperDown &&
        Math.hypot(gkAny.x - state.ball.x, gkAny.y - state.ball.y) <= 0.08 &&
        // his dive at the ricochet plays out (not cut short by the set)
        (gkAny.spriteAction !== 'gk_dive' || gkAny.spriteActionLockTimer <= 0)
      ) {
        setAgentPose(gkAny, keeperChases ? 'gk_dive' : 'gk_one_v_one_spread', keeperChases ? 0.36 : 0.2, 'none');
      }
      gkAny.directorSteerAt = state.simTime;

      const finalReadyStep =
        dirCue.scrambleMode === 'goalmouth_scramble' ? 3 : 2;
      const ballNearScorer =
        Math.hypot(state.ball.x - scorer.x, state.ball.y - scorer.y) <= 0.06;
      const reboundReady =
        dirCue.routeSubStep >= finalReadyStep &&
        ((state.ball.ownerTeamIsHome === isH && state.ball.ownerIdx === scorer.slotIndex) ||
          (state.ball.flightProgress >= 0.92 && ballNearScorer));
      if (
        reboundReady &&
        isShotStrikeReady(isH, scorer.x, state.ball.x, dirCue.minShotDepth, scorer.y, state.ball.y) &&
        ballNearScorer
      ) {
        triggerDirectorShot(state, dirCue, scorer);
      } else if (dirCue.stageTimer >= dirCue.stageDuration) {
        const hasScorerBall = ensureDirectorActorBallControl(
          state,
          isH,
          scorer,
          atkAgents,
          atkDoctrine,
          dt,
        );
        applyAgentSteering({
          agent: scorer,
          targetX: scorerDest.x,
          targetY: scorerDest.y,
          sprintDemand: 1.0,
          teammates: atkAgents,
          doctrine: atkDoctrine,
          dt,
          skipSeparation: true,
          speedBoost: 1.32,
        });
        if (
          hasScorerBall &&
          isShotStrikeReady(isH, scorer.x, state.ball.x, dirCue.minShotDepth, scorer.y, state.ball.y) &&
          Math.hypot(state.ball.x - scorer.x, state.ball.y - scorer.y) <= 0.06
        ) {
          triggerDirectorShot(state, dirCue, scorer);
        }
      }
      return;
    }

    // 5) Standard open-play & counterattack assisted routes:
    //    Sub-step 0: Assister carries/reaches route launch depth, then delivers pass/cross/through-ball.
    //    Sub-step 1: Pass flies ahead while scorer sprints to scorerDest.
    //    Sub-step 2: If scorer collected pass before minShotDepth (e.g. counterattack!), scorer drives into shooting zone first!
    if (dirCue.routeSubStep === 0) {
      const hasAssisterBall = ensureDirectorActorBallControl(
        state,
        isH,
        assister,
        atkAgents,
        atkDoctrine,
        dt,
      );
      // v12.37: the delivery is only struck with the ball really at his feet (a ball that rolled out
      // of his stride is fetched first - never a kick from a distance)
      const assisterOnBall =
        hasAssisterBall &&
        bodyGapM(assister, state.ball.x, state.ball.y) <= DIRECTOR_KICK_REACH_M;
      if (hasAssisterBall) {
        applyAgentSteering({
          agent: assister,
          targetX: assisterOnBall ? passerDest.x : state.ball.x,
          targetY: assisterOnBall ? passerDest.y : state.ball.y,
          sprintDemand: 1.0,
          teammates: atkAgents,
          doctrine: atkDoctrine,
          dt,
          speedBoost: 1.26,
        });
      }
      // v12.42 Law 11: before the pass he holds the line (var_offside: he is caught just beyond it)
      const isVarRoute = dirCue.outcome === 'var_offside';
      const scorerHoldDepth = resolveDirectorScorerHoldDepth(
        state,
        dirCue,
        defAgents,
        getAttackDepth(isH, lerp(scorer.x, scorerDest.x, 0.72)),
      );
      applyAgentSteering({
        agent: scorer,
        targetX: atkX(isH, scorerHoldDepth),
        targetY: lerp(scorer.y, scorerDest.y, 0.72),
        sprintDemand: 1.0,
        teammates: atkAgents,
        doctrine: atkDoctrine,
        dt,
        skipSeparation: true,
        speedBoost: DIRECTOR_RECEIVER_MAX_SPEED_BOOST,
      });
      if (defender) {
        // v12.38: his marker goes with the run (lane-side shoulder) while the ball is still at the feet
        // (v12.42 var_offside: he steps up with the rest of the line instead - the trap is set)
        const markRun = resolveDirectorMarkerTarget({
          attackIsHome: isH,
          attacker: scorer,
          attackerRunTo: scorerDest,
          laneFrom: state.ball,
        });
        const markTo = isVarRoute
          ? {
              x: atkX(
                isH,
                Math.max(0.5, secondLastDefenderDepthExcluding(defAgents, isH, defender.slotIndex) - 0.006),
              ),
              y: markRun.y,
            }
          : markRun;
        applyAgentSteering({
          agent: defender,
          targetX: markTo.x,
          targetY: markTo.y,
          sprintDemand: DIRECTOR_MARKER_SPRINT_DEMAND,
          teammates: defAgents,
          jockeyBallPos: { x: lerp(scorer.x, state.ball.x, 0.35), y: lerp(scorer.y, state.ball.y, 0.35) },
          doctrine: defDoctrine,
          dt,
          isDefendingTeam: true,
        });
      }

      const assisterInLaunchZone =
        getAttackDepth(isH, assister.x) >= passerMinLaunchDepth;
      // v12.55 live attack: the passer looks up for the free man (anyone in or around the box) and
      // plays it the moment one is really on; nobody free for long enough and he plays on himself
      if (dirCue.live) {
        if (stepLiveCombination(state, dirCue, assister, assisterOnBall, dt)) return;
        if (assisterOnBall && (assisterInLaunchZone || dirCue.stageTimer >= LIVE_ATTACK_LOOK_UP_SEC)) {
          if (state.simTime - (dirCue.liveLookAt ?? -1) >= LIVE_ATTACK_LOOK_EVERY_SEC) {
            dirCue.liveLookAt = state.simTime;
            const lineX = computeOffsideLineX(defAgents, state.ball.x, isH);
            const pick = pickLiveFinalBall({
              from: state.ball,
              fromZ: state.ball.z,
              passer: assister,
              attackers: atkAgents,
              defenders: defAgents,
              attackIsHome: isH,
              // first only a clean ball; the longer he waits the more he will risk a contested one
              minMargin: resolveLiveFinalBallMinMargin(dirCue.deliveryHoldSec ?? 0),
              maxRollDist: DIRECTOR_MAX_THROUGH_BALL_DIST,
              preferIdx: scorer.slotIndex,
              isOnside: (a) => !isInOffsidePosition(a.x, lineX, isH),
              chanceAt: (x, y, aerial) => estimateLiveShotXg({ isHome: isH, x, y, header: aerial }),
              receiverSpeedOf: (a) => Math.max(0.08, a.profile.baseMaxSpeed) * 1.1,
            });
            if (pick) {
              launchLiveFinalBall(state, dirCue, assister, atkAgents[pick.receiverIdx], pick.target, pick.flightType, lineX, pick.xg);
              return;
            }
          }
          dirCue.deliveryHoldSec = (dirCue.deliveryHoldSec ?? 0) + dt;
          if (dirCue.deliveryHoldSec >= LIVE_ATTACK_DELIVERY_MAX_HOLD_SEC && tryLivePasserStrike(state, dirCue, assister)) {
            return;
          }
          if (dirCue.deliveryHoldSec >= LIVE_ATTACK_DELIVERY_MAX_HOLD_SEC) {
            endLiveAttackCue(state, 'handoff');
          }
        }
        return;
      }
      const lineGateTimedOut = dirCue.stageTimer >= DIRECTOR_LINE_GATE_TIMEOUT_SEC;
      const scorerLineReady = isDirectorScorerLineReady(state, dirCue, scorer, defAgents);
      if (
        assisterOnBall &&
        (assisterInLaunchZone || dirCue.stageTimer >= 0.78) &&
        (scorerLineReady || lineGateTimedOut)
      ) {
        if (!scorerLineReady) snapDirectorScorerToLine(state, dirCue, scorer, defAgents);
        // For fast counters, lead the pass into space ahead of scorer so scorer drives cleanly into box!
        const rawPassTarget: SimVec2 =
          dirCue.attackRoute === 'low_block_counter' &&
          getAttackDepth(isH, scorer.x) < 0.62
            ? {
                x: atkX(isH, Math.min(0.84, getAttackDepth(isH, scorer.x) + 0.22)),
                y: lerp(scorer.y, scorerDest.y, 0.65),
              }
            : scorerDest;
        const passSpeed = passFlightType === 'cross' ? 0.44 : 0.50;
        // v12.38: a rolled ball is at most ~30m, and it is played into the runner's stride where he
        // can really meet it (he then carries it on into the shooting zone in sub-step 2)
        const plannedTarget = resolveDirectorRoutePassTarget({
          from: state.ball,
          target: rawPassTarget,
          flightType: passFlightType,
          speedOverride: passSpeed,
          receiver: scorer,
        });
        // v12.49 the ball goes where the runner really beats every defender (and the keeper) to it;
        // with no such lane yet the passer keeps it a moment longer instead of playing it to them
        const delivery = pickDirectorSafeDelivery({
          from: state.ball,
          fromZ: state.ball.z,
          planned: plannedTarget,
          flightType: passFlightType,
          speedOverride: passSpeed,
          receiver: scorer,
          receiverSpeed: Math.max(0.08, scorer.profile.baseMaxSpeed) * 1.1 * DIRECTOR_RECEIVER_MAX_SPEED_BOOST,
          defenders: defAgents,
          defendIsHome: !isH,
          attackIsHome: isH,
          maxRollDist: DIRECTOR_MAX_THROUGH_BALL_DIST,
          // the cue's marker runs with the attacker at the Director's marking pace
          speedOf: (d) =>
            Math.max(0.06, d.profile.baseMaxSpeed) *
            (d.slotIndex === dirCue.defenderIdx ? DIRECTOR_MARKER_SPRINT_DEMAND : 1.12),
        });
        if (
          (delivery.margin < DIRECTOR_SAFE_DELIVERY_MIN_MARGIN || delivery.late > DIRECTOR_SAFE_DELIVERY_MAX_LATE_SEC) &&
          (dirCue.deliveryHoldSec ?? 0) < DIRECTOR_SAFE_DELIVERY_MAX_HOLD_SEC &&
          !dirCue.forcedFinish
        ) {
          dirCue.deliveryHoldSec = (dirCue.deliveryHoldSec ?? 0) + dt;
          state.stats.directorDeliveryHoldTicks = (state.stats.directorDeliveryHoldTicks ?? 0) + 1;
          return;
        }
        // v12.55 still no way through: a live attack's passer does not force it into a defender's legs -
        // he keeps it and plays on (the move is open play's again)
        if (delivery.target !== plannedTarget) {
          state.stats.directorDeliveryShifts = (state.stats.directorDeliveryShifts ?? 0) + 1;
        }
        if (delivery.margin < DIRECTOR_SAFE_DELIVERY_MIN_MARGIN) {
          state.stats.directorDeliveryContested = (state.stats.directorDeliveryContested ?? 0) + 1;
        }
        const passTarget = delivery.target;
        const lineXAtKick = computeOffsideLineX(defAgents, state.ball.x, isH);
        dirCue.routeSubStep = 1;
        const ctrl: SimVec2 =
          passFlightType === 'cross'
            ? { x: atkX(isH, 0.87), y: lerp(state.ball.y, passTarget.y, 0.45) }
            : passFlightType === 'long_switch'
              ? { x: (state.ball.x + passTarget.x) * 0.5, y: 0.5 }
              : { x: (state.ball.x + passTarget.x) * 0.5, y: (state.ball.y + passTarget.y) * 0.5 };
        launchBallFlight({
          state,
          flightType: passFlightType,
          fromX: state.ball.x,
          fromY: state.ball.y,
          toX: passTarget.x,
          toY: passTarget.y,
          ctrlX: ctrl.x,
          ctrlY: ctrl.y,
          targetTeamIsHome: isH,
          targetIdx: scorer.slotIndex,
          passerIsHome: isH,
          passerIdx: assister.slotIndex,
          speedOverride: passSpeed,
          // v12.52 weighted for the runner: it arrives when he can really get a foot / head to it
          minDuration:
            resolveRunnerReachSec(
              scorer,
              passTarget,
              Math.max(0.08, scorer.profile.baseMaxSpeed) * 1.1 * DIRECTOR_RECEIVER_MAX_SPEED_BOOST,
            ) + DIRECTOR_DELIVERY_WEIGHT_SLACK_SEC,
          arcColor:
            passFlightType === 'cross'
              ? '#bae6fd'
              : passFlightType === 'long_switch'
                ? '#38bdf8'
                : '#34d399',
        });
        noteDirectorAssistLine(state, dirCue, scorer, lineXAtKick);
        state.runIndicators.push({
          from: { x: scorer.x, y: scorer.y },
          to: scorerDest,
          color: '#34d399',
          alpha: 0.72,
          isThirdMan: dirCue.attackRoute === 'tiki_taka_triangle',
        });
      }
      return;
    }

    // Sub-step 1 (pass in flight) & Sub-step 2 (scorer carrying into shooting zone)
    const scorerHasBall =
      state.ball.ownerTeamIsHome === isH && state.ball.ownerIdx === scorer.slotIndex;
    const deliveryLive = state.ball.ownerIdx === null && state.ball.flightProgress < 1;
    // v12.38: the delivery is over and he does not have it (it ran loose, or a defender got to it
    // first): he goes and wins it on real contact instead of standing on his spot until the watchdog
    const scorerMustWinBall =
      !scorerHasBall &&
      !deliveryLive &&
      !(
        dirCue.routeSubStep === 1 &&
        bodyGapM(scorer, state.ball.x, state.ball.y) <= DIRECTOR_TOUCH_REACH_M
      );
    let scorerWonBall = false;
    if (scorerMustWinBall) {
      scorerWonBall = ensureDirectorActorBallControl(
        state,
        isH,
        scorer,
        atkAgents,
        atkDoctrine,
        dt,
        DIRECTOR_RECEIVER_MAX_SPEED_BOOST,
      );
    } else {
      const scorerTarget: SimVec2 =
        dirCue.routeSubStep === 1 && deliveryLive
          ? { x: state.ball.destX, y: state.ball.destY }
          : scorerDest;
      applyAgentSteering({
        agent: scorer,
        targetX: scorerTarget.x,
        targetY: scorerTarget.y,
        sprintDemand: 1.0,
        teammates: atkAgents,
        // v12.38: with the ball he is its carrier - a touch that ran out of his stride is fetched
        // first instead of being left behind (it would roll loose and stall the route)
        jockeyBallPos: scorerHasBall ? { x: state.ball.x, y: state.ball.y } : undefined,
        isCarrier: scorerHasBall,
        doctrine: atkDoctrine,
        dt,
        skipSeparation: true,
        speedBoost: DIRECTOR_RECEIVER_MAX_SPEED_BOOST,
      });
    }
    // v12.52 the last instants of the delivery: the runner stretches onto it (a lunge of a metre or so),
    // so the ball meets his foot / head instead of running past a man standing two metres off its line
    if (
      dirCue.routeSubStep === 1 &&
      deliveryLive &&
      state.ball.passTargetTeamIsHome === isH &&
      state.ball.passTargetIdx === scorer.slotIndex
    ) {
      const tLeft = (1 - state.ball.flightProgress) * state.ball.flightDuration;
      if (
        tLeft <= CONTACT_LUNGE_WINDOW_SEC &&
        bodyGapM(scorer, state.ball.destX, state.ball.destY) <= DIRECTOR_STRETCH_LUNGE_MAX_GAP_M
      ) {
        applyContactLunge(scorer, state.ball.destX, state.ball.destY, DIRECTOR_STRETCH_LUNGE_SPEED, dt);
      }
    }
    if (assister && assister !== scorer) {
      // v12.38: the passer follows his pass up in support (trailing the run, toward the far side of
      // the box) instead of standing where he played it
      // v12.49 ... from where he played it: a man who crossed from the byline / took the corner steps
      // infield at a jog, he does not sprint 20 m back toward his own goal
      const assisterDepth = getAttackDepth(isH, assister.x);
      const supportDepth = clamp(
        Math.max(getAttackDepth(isH, scorer.x) - 0.1, assisterDepth - DIRECTOR_PASSER_MAX_DROP),
        0.45,
        0.88,
      );
      const droppingBack = supportDepth < assisterDepth - 0.01;
      applyAgentSteering({
        agent: assister,
        targetX: atkX(isH, supportDepth),
        targetY: clamp(0.5 + (scorer.y < 0.5 ? 0.12 : -0.12), 0.1, 0.9),
        sprintDemand: droppingBack ? 0 : 0.9,
        teammates: atkAgents,
        doctrine: atkDoctrine,
        dt,
        speedBoost: droppingBack ? SHAPE_DRIFT_BACK_PACE : undefined,
      });
    }
    if (defender) {
      // v12.38: the marker tracks the attacker's lane-side shoulder (the inside one once he has it)
      const markTo = resolveDirectorMarkerTarget({
        attackIsHome: isH,
        attacker: scorer,
        attackerRunTo: scorerDest,
        laneFrom: scorerHasBall ? { x: atkX(isH, 1), y: 0.5 } : state.ball,
      });
      applyAgentSteering({
        agent: defender,
        targetX: markTo.x,
        targetY: markTo.y,
        sprintDemand: DIRECTOR_MARKER_SPRINT_DEMAND,
        teammates: defAgents,
        jockeyBallPos: { x: lerp(scorer.x, state.ball.x, 0.35), y: lerp(scorer.y, state.ball.y, 0.35) },
        doctrine: defDoctrine,
        dt,
        isDefendingTeam: true,
      });
    }

    if (dirCue.routeSubStep === 1) {
      const ballWithScorer =
        state.ball.ownerTeamIsHome === isH && state.ball.ownerIdx === scorer.slotIndex;
      const ballNearScorer = bodyGapM(scorer, state.ball.x, state.ball.y) <= DIRECTOR_TOUCH_REACH_M;
      if (ballWithScorer || (state.ball.flightProgress >= 0.96 && ballNearScorer)) {
        dirCue.routeSubStep = 2;
        if (!ballWithScorer && ballNearScorer) {
          state.ball.ownerTeamIsHome = isH;
          state.ball.ownerIdx = scorer.slotIndex;
          recordBallTouch(state.ball, isH, scorer.slotIndex);
          state.ball.flightType = 'carry';
          scorer.carrierPhase = 'carry_space';
        }
      } else if (scorerWonBall) {
        dirCue.routeSubStep = 2;
      }
    }

    // v12.55 live attack: the runner has the final ball. In range he hits it (a striker in the box does
    // not wait for a defender to get back); short of it he plays on - the move is play's again.
    if (dirCue.live && dirCue.routeSubStep === 2) {
      if (dirCue.liveFinishAt === undefined) {
        dirCue.liveFinishAt = state.simTime;
        // the time he gets to carry it to his spot (a man put through from 30 m out runs it in)
        const toSpotM = Math.max(0, (resolveLiveAttackFinishDepth(dirCue.attackRoute) - getAttackDepth(isH, state.ball.x)) * PITCH_LENGTH_M);
        dirCue.liveFinishBudget = LIVE_ATTACK_HANDOFF_SEC + toSpotM / LIVE_ATTACK_CARRY_MS;
      }
      const owns = state.ball.ownerTeamIsHome === isH && state.ball.ownerIdx === scorer.slotIndex;
      const ballDepth = getAttackDepth(isH, state.ball.x);
      const held = state.simTime - dirCue.liveFinishAt;
      // he goes on toward his spot (9-13 m out) unless a man is closing him down or he has had it long
      // enough: then he hits it from where he is
      let closestGapM = Infinity;
      for (const d of defAgents) {
        if (d.slotIndex === 0 || d.sentOff) continue;
        closestGapM = Math.min(closestGapM, meterDist(d.x - scorer.x, d.y - scorer.y));
      }
      const finishDepth = resolveLiveAttackFinishDepth(dirCue.attackRoute);
      if (owns && startReceiverTakeOn(state, dirCue, scorer, isH)) return;
      // v12.56 the shot is on (in the box, a clear sight, a real angle): he hits it once his feet are
      // set. At the D the run goes on to its spot - the man stepping out to him is the pressure strike.
      // v12.57 a chance per second from the appeal, his feet and his temperament, with the lay-off to a
      // free man in a better spot weighed by his football IQ (no switch that fires the same every time)
      const finishAct = owns
        ? rollLiveFinishDecision(state, dirCue, scorer, isH, atkAgents, defAgents, held, atkDoctrine.composure, FIXED_DT * state.localPaceMult)
        : 'none';
      if (finishAct === 'layoff') {
        endLiveAttackCue(state, 'handoff');
        return;
      }
      const decisive = finishAct === 'strike';
      if (
        owns &&
        !isZeroAngleShotSpot(state.ball.x, state.ball.y, isH) &&
        (decisive ||
          (ballDepth >= LIVE_ATTACK_STRIKE_MIN_DEPTH &&
            (ballDepth >= finishDepth - 0.015 ||
              closestGapM <= LIVE_ATTACK_PRESSURE_STRIKE_M ||
              held >= LIVE_ATTACK_STRIKE_AFTER_SEC)))
      ) {
        if (decisive && ballDepth < finishDepth - 0.015) state.stats.decisiveStrikes = (state.stats.decisiveStrikes ?? 0) + 1;
        triggerDirectorShot(state, dirCue, scorer);
        return;
      }
      if (held >= (dirCue.liveFinishBudget ?? LIVE_ATTACK_HANDOFF_SEC)) {
        endLiveAttackCue(state, 'handoff');
        return;
      }
    }

    // v12.52 deep enough to strike: a man at a zero angle by the byline is handed to the shot logic too,
    // which cuts him back inside (he no longer runs on with the ball over the goal line)
    const inShootingZone = isShotStrikeReady(isH, scorer.x, state.ball.x, dirCue.minShotDepth);
    const ballNearGoalScorer =
      Math.hypot(state.ball.x - scorer.x, state.ball.y - scorer.y) <= 0.06;
    if (
      dirCue.routeSubStep === 2 &&
      inShootingZone &&
      ballNearGoalScorer &&
      // never a strike at a ball a defender has at his feet (he is tackled first)
      !(state.ball.ownerIdx !== null && state.ball.ownerTeamIsHome === !isH)
    ) {
      triggerDirectorShot(state, dirCue, scorer);
    }
    return;
  }

  if (dirCue.stage === 'shot_flight') {
    const gkRoundSign =
      defGk && Math.abs(dirCue.shotOrigin.y - defGk.y) > 0.01
        ? dirCue.shotOrigin.y >= defGk.y
          ? 1
          : -1
        : fl;

    if (dirCue.shotStyle === 'gk_round_dribble' && scorer) {
      const roundProg = clamp(state.ball.flightProgress, 0, 1);
      const curveY =
        lerp(dirCue.shotOrigin.y, dirCue.shotEnd.y, clamp(roundProg * 1.15, 0, 1)) +
        gkRoundSign * Math.sin(roundProg * Math.PI) * 0.036;
      applyAgentSteering({
        agent: scorer,
        targetX: clamp(
          lerp(scorer.x, state.ball.x - (isH ? 0.014 : -0.014), 0.85),
          0.04,
          0.96,
        ),
        targetY: clamp(curveY, 0.24, 0.76),
        sprintDemand: 1.0,
        teammates: atkAgents,
        opponents: defAgents,
        jockeyBallPos: { x: state.ball.x, y: state.ball.y },
        doctrine: atkDoctrine,
        dt,
        skipSeparation: true,
        noArriveSlowdown: true,
        speedBoost: 1.28,
        isCarrier: true,
      });
      if (
        roundProg >= 0.42 &&
        roundProg <= 0.62 &&
        scorer.spriteAction !== 'pass_kick'
      ) {
        setAgentPose(scorer, 'pass_kick', 0.18, 'none');
      }
    }

    // GK dives toward shot (opposite on scored PK or gk_round_dribble lateral commit)
    const gkDiveY =
      dirCue.shotStyle === 'gk_round_dribble'
        ? clamp(0.5 - gkRoundSign * 0.085, 0.38, 0.62)
        : dirCue.pattern === 'penalty_kick' && dirCue.outcome === 'goal'
          ? dirCue.pkDirection === 'center'
            ? 0.435
            : dirCue.targetY < 0.5
              ? 0.565
              : 0.435
          : dirCue.targetY;
    if (defGk) {
      // v12.32: on a save the keeper dives onto the shot's real arrival point (contact save)
      const saveDive = dirCue.outcome === 'save';
      const diveToX = saveDive ? dirCue.shotEnd.x : atkX(isH, 0.955);
      const diveToY = saveDive ? dirCue.shotEnd.y : gkDiveY;
      // v12.78 a step or two across, then the take-off timed so his full stretch is on the ball as it
      // arrives (the dive carries him the last couple of metres); a ball at him: the set behind it
      if (dirCue.gkSetY === undefined) dirCue.gkSetY = defGk.y;
      const eta = Math.max(0, (1 - state.ball.flightProgress) * state.ball.flightDuration);
      const side = resolveKeeperDiveSide(dirCue.gkSetY, diveToY);
      const dives = Math.abs(diveToY - dirCue.gkSetY) > GK_DIVE_POSE_GAP;
      const diving = defGk.spriteAction === 'gk_dive' || (dives && eta <= GK_DIVE_CONTACT_SEC + dt);
      if (diving) {
        // v13.0 a ball that is going in beats him: he throws himself as far as a man gets, never onto it
        applyKeeperDive(defGk, diveToX, diveToY, eta, 0, dt, saveDive ? undefined : GK_DIVE_BEATEN_MS);
        defGk.vx = 0;
        defGk.vy = 0;
        stepKeeperShotSavePose(defGk, Math.abs(diveToY - dirCue.gkSetY), side, eta, predictShotZ(state.ball, eta), dt);
      } else {
        const shortY = dives ? diveToY - side * Math.min(Math.abs(diveToY - dirCue.gkSetY), DIRECTOR_GK_DIVE_TRAVEL) : diveToY;
        applyAgentSteering({
          agent: defGk,
          targetX: diveToX,
          targetY: shortY,
          // v13.0 a corner further off is stepped across to in time (what is left is the dive's own length)
          sprintDemand: dives
            ? clamp(
                meterDist(diveToX - defGk.x, shortY - defGk.y) /
                  Math.max(0.05, eta - GK_DIVE_CONTACT_SEC) /
                  (defGk.profile.baseMaxSpeed * PITCH_LENGTH_M),
                0.45,
                1,
              )
            : 1.0,
          teammates: defAgents,
          jockeyBallPos: { x: state.ball.x, y: state.ball.y },
          doctrine: defDoctrine,
          dt,
          skipSeparation: true,
          noArriveSlowdown: saveDive && !dives,
          speedBoost: saveDive && !dives ? 1.3 : undefined,
          isDefendingTeam: true,
        });
        if (!dives) {
          const set = resolveKeeperBodySavePose(predictShotZ(state.ball, eta));
          if (defGk.spriteAction !== set && eta <= resolveKeeperSaveContactSec(set) + dt) {
            setAgentPose(defGk, set, resolveKeeperSaveContactSec(set) + 0.3, 'none');
            defGk.spriteAnimTimer = Math.max(0, resolveKeeperSaveContactSec(set) - eta) * KEEPER_STRIP_TIMER_RATE;
          }
        }
      }
      defGk.directorSteerAt = state.simTime;
    }

    if (dirCue.outcome === 'blocked' && defender) {
      applyAgentSteering({
        agent: defender,
        targetX: dirCue.shotEnd.x,
        targetY: dirCue.shotEnd.y,
        sprintDemand: 1.0,
        teammates: defAgents,
        jockeyBallPos: { x: state.ball.x, y: state.ball.y },
        doctrine: defDoctrine,
        dt,
        skipSeparation: true,
        noArriveSlowdown: true,
        speedBoost: 1.3,
        isDefendingTeam: true,
      });
    }

    // The dive / block lunge in the final instants: the body meets the ball at shotEnd
    const timeToImpact = (1 - state.ball.flightProgress) * state.ball.flightDuration;
    if (timeToImpact <= CONTACT_LUNGE_WINDOW_SEC) {
      if (dirCue.outcome === 'save' && defGk) {
        // v13.0 a dive is already carrying him there (above); a set behind the ball closes the last of it
        if (defGk.spriteAction !== 'gk_dive') applyKeeperDive(defGk, dirCue.shotEnd.x, dirCue.shotEnd.y, timeToImpact, 0, dt);
      } else if (dirCue.outcome === 'blocked' && defender) {
        applyBlockLunge(defender, dirCue.shotEnd.x, dirCue.shotEnd.y, timeToImpact, dt);
      }
    }

    if (
      state.ball.flightProgress >= 1 - 1e-6 ||
      dirCue.stageTimer >= dirCue.stageDuration + 0.08
    ) {
      if (state.ball.flightType === 'shot') {
        const arrivalErr = Math.hypot(
          state.ball.x - dirCue.shotEnd.x,
          state.ball.y - dirCue.shotEnd.y,
        );
        if (arrivalErr > state.stats.maxDirectorShotArrivalError) {
          state.stats.maxDirectorShotArrivalError = arrivalErr;
        }
      }
      // Exact impact frame -> REVEAL outcome (zero premature spoilers!)
      dirCue.stage = 'reveal';
      dirCue.stageTimer = 0;
      // v12.37: the scoreboard clock meets the minute of the highlight (forward only, never back)
      syncClockToRevealMinute(state, dirCue.event.minute);
      dirCue.stageDuration =
        dirCue.outcome === 'var_offside'
          ? DIRECTOR_VAR_REVEAL_SEC
          : dirCue.outcome === 'goal'
            ? GOAL_REVEAL_SEC
            : 1.55;
      dirCue.revealed = true;
      state.revealedEventKeys.add(dirCue.key);
      state.localPaceMult = 1.0;

      if (dirCue.outcome === 'goal') {
        if (scorer) {
          setAgentPose(scorer, 'celebrate', GOAL_REVEAL_SEC - 0.15, 'none');
          // The two nearest outfield team-mates run over to him
          dirCue.celebrateMateIdxs = atkAgents
            .filter((a) => a.slotIndex !== 0 && a.slotIndex !== scorer.slotIndex)
            .map((a) => ({ idx: a.slotIndex, d: Math.hypot(a.x - scorer.x, a.y - scorer.y) }))
            .sort((a, b) => a.d - b.d || a.idx - b.idx)
            .slice(0, 2)
            .map((m) => m.idx);
        }
        if (isH) state.homeGoalsLive += 1;
        else state.awayGoalsLive += 1;
        recordLiveShotEvent(state, isH, {
          onTarget: true,
          isSave: false,
          isGoal: true,
          xgDelta:
            dirCue.pattern === 'penalty_kick'
              ? 0.78
              : dirCue.scrambleMode === 'tap_in' || dirCue.pattern === 'rebound_finish'
                ? 0.42
                : 0.28,
        });
        // Immediately update late-game Game State Urgency when score changes!
        refreshLiveUrgencyDoctrines(state);
        const intoNet = createNetBall(state, isH, dirCue.targetY);
        state.goalRipple = {
          side: intoNet.side,
          intensity: 1.0,
          impactY: intoNet.meshY,
          impactZ: intoNet.fromZ,
          power: resolveNetPower(state),
        };
        state.pitchFlashAlpha = 0.22;
        // v13.0 in the net, not lying on the goal line
        resetBallToSpot(state, intoNet.restX, intoNet.restY, null, null);
        state.netBall = intoNet;
      } else if (dirCue.outcome === 'var_offside') {
        state.goalRipple = {
          side: isH ? 'right' : 'left',
          intensity: 0.75,
          impactY: clamp(dirCue.shotEnd.y, 0.05, 0.95),
        };
        // v12.42 VAR: the replay of the assist (frozen lines + feet) under `VAR CHECK` -> `NO GOAL`
        startDirectorVarReview(state, dirCue);
        resetBallToSpot(state, atkX(isH, 0.994), dirCue.targetY, null, null);
      } else if (dirCue.outcome === 'save') {
        recordLiveShotEvent(state, isH, {
          onTarget: true,
          isSave: true,
          isGoal: false,
          xgDelta: dirCue.pattern === 'penalty_kick' ? 0.78 : 0.22,
        });
        // Contact save: the parry leaves the keeper's gloves exactly where the ball met him
        state.impactRing = { x: state.ball.x, y: state.ball.y, alpha: 1.0, color: '#38bdf8' };
        noteDirectorBodyContact(state, defGk);
        if (defGk) state.stats.gkContactSaves += 1;
        // v12.47 a save is held about half the time (a frontal one more often than a stretch): his hands
        // close on it, he lands / stands with it and distributes once play is back (presentation hash)
        const frontalSave = Math.abs(dirCue.shotEnd.y - 0.5) <= DIRECTOR_GK_FRONTAL_Y_OFFSET;
        const catchSave =
          defGk !== undefined &&
          dirCue.pattern !== 'penalty_kick' &&
          hashUnit(`${dirCue.key}:gk_catch`) <
            (frontalSave ? DIRECTOR_GK_CATCH_FRONTAL_SHARE : DIRECTOR_GK_CATCH_STRETCH_SHARE);
        if (catchSave && defGk) {
          // v12.78 the catch is made in the movement he is in (the dive's stretch / the set behind it)
          const catchPose: PitchSpriteAction =
            defGk.spriteAction === 'gk_dive'
              ? 'gk_dive_catch'
              : GK_BODY_SAVE_POSES.has(defGk.spriteAction)
                ? defGk.spriteAction
                : frontalSave
                  ? 'gk_mid_catch'
                  : 'gk_dive_catch';
          catchBallInKeeperHands(state, defGk, !isH, catchPose, catchPose === 'gk_dive_catch' ? 0.5 : 0.42);
          if (catchPose === 'gk_dive_catch') state.stats.gkDiveCatches = (state.stats.gkDiveCatches ?? 0) + 1;
          state.possessionIsHome = !isH;
        } else {
          const rebToX = atkX(isH, 0.80);
          const rebToY = dirCue.targetY < 0.5 ? 0.22 : 0.78;
          launchBallFlight({
            state,
            flightType: 'loose',
            fromX: state.ball.x,
            fromY: state.ball.y,
            toX: rebToX,
            toY: rebToY,
            targetTeamIsHome: !isH,
            targetIdx: findClosestAgentIdxToPoint(defAgents, rebToX, rebToY, true),
            passerIsHome: !isH,
            passerIdx: 0,
            speedOverride: 0.30,
            maxArcZ: 0.35,
            physicalBounce: true,
          });
        }
      } else if (dirCue.outcome === 'woodwork') {
        recordLiveShotEvent(state, isH, {
          onTarget: false,
          isSave: false,
          isGoal: false,
          xgDelta: 0.16,
        });
        state.impactRing = { x: state.ball.x, y: state.ball.y, alpha: 1.0, color: '#fb923c' };
        // Off the frame of the goal: a real bounce back into play (last touch stays the shooter's)
        const rebToX = atkX(isH, 0.82);
        const rebToY = dirCue.targetY < 0.5 ? 0.28 : 0.72;
        launchBallFlight({
          state,
          flightType: 'loose',
          fromX: state.ball.x,
          fromY: state.ball.y,
          toX: rebToX,
          toY: rebToY,
          targetTeamIsHome: !isH,
          targetIdx: findClosestAgentIdxToPoint(defAgents, rebToX, rebToY, true),
          passerIsHome: isH,
          passerIdx: dirCue.scorerIdx,
          speedOverride: 0.32,
          maxArcZ: 0.62,
          physicalBounce: true,
        });
      } else if (dirCue.outcome === 'blocked') {
        recordLiveShotEvent(state, isH, {
          onTarget: false,
          isSave: false,
          isGoal: false,
          xgDelta: 0.11,
        });
        // Contact block: deflected off the blocker's body right where he met the ball
        state.impactRing = { x: state.ball.x, y: state.ball.y, alpha: 1.0, color: '#fbbf24' };
        noteDirectorBodyContact(state, defender);
        if (defender) {
          setAgentPose(defender, 'slide_tackle', 0.26, 'duel_spark');
          dressShotBlock(state, defender);
          state.stats.shotBlocksOnContact += 1;
        }
        const rebToX = atkX(isH, 0.76);
        const rebToY = dirCue.targetY < 0.5 ? 0.25 : 0.75;
        launchBallFlight({
          state,
          flightType: 'loose',
          fromX: state.ball.x,
          fromY: state.ball.y,
          toX: rebToX,
          toY: rebToY,
          targetTeamIsHome: !isH,
          targetIdx: findClosestAgentIdxToPoint(defAgents, rebToX, rebToY, true),
          passerIsHome: !isH,
          passerIdx: dirCue.defenderIdx,
          speedOverride: 0.30,
          maxArcZ: 0.30,
          physicalBounce: true,
        });
      } else {
        // near_miss
        recordLiveShotEvent(state, isH, {
          onTarget: false,
          isSave: false,
          isGoal: false,
          xgDelta: 0.12,
        });
        // Dragged wide: the ball is dead beyond the byline (no mid-air rebound) -> goal kick after reveal
        settleBallOutOfPlay(state);
      }
    }
    return;
  }

  if (dirCue.stage === 'reveal') {
    if (dirCue.outcome === 'goal' && dirCue.stageTimer < dirCue.stageDuration) {
      stepGoalCelebration(state, dirCue, dt);
    }
    if (dirCue.stageTimer >= dirCue.stageDuration) {
      // Hand cleanly back to autonomous play (conceding team restarts from center on goal!)
      const wasGoal = dirCue.outcome === 'goal';
      state.director = null;
      state.goalRipple = null;
      state.localPaceMult = 1.0;

      if (wasGoal) {
        // v12.37: a real kick-off after every goal (22 players back in their halves, first pass)
        // v12.48 reached through a short broadcast cut instead of a visible teleport
        const restartHome = !isH;
        state.sceneCut = { timer: 0, duration: GOAL_KICKOFF_CUT_SEC, kickoffIsHome: restartHome, staged: false };
        state.possessionIsHome = restartHome;
        state.tacticalLabel = '후방 빌드업';
        state.tacticalLabelTeamIsHome = restartHome;
      } else {
        // Defending team collects & builds up; a side already on the ball keeps it (v12.33: the
        // possession flag always follows the real ball owner, never the other team's AI)
        const nextPossHome = state.ball.ownerTeamIsHome ?? !isH;
        state.possessionIsHome = nextPossHome;
        state.tacticalLabel = '후방 빌드업';
        state.tacticalLabelTeamIsHome = nextPossHome;
      }
      state.carrierHoldTimer = 0;
      state.recycleCount = 0;
      state.stallPassCount = 0;
      state.possessionStallTime = 0;
      state.pressTriggerTimer = 0;
    }
  }
}

function ensureDirectorActorBallControl(
  state: PitchSimState,
  isH: boolean,
  actor: PlayerAgentState,
  atkAgents: PlayerAgentState[],
  atkDoctrine: TeamTacticalDoctrine,
  dt: number,
  /** v12.38: the normal-route receiver runs no faster than DIRECTOR_RECEIVER_MAX_SPEED_BOOST. */
  maxSpeedBoost = 9,
): boolean {
  if (
    state.ball.ownerTeamIsHome === isH &&
    state.ball.ownerIdx === actor.slotIndex
  ) {
    return true;
  }

  const distToBallM = bodyGapM(actor, state.ball.x, state.ball.y);
  if (
    distToBallM <= DIRECTOR_TOUCH_REACH_M &&
    state.ball.z < 0.1 &&
    ((state.ball.ownerIdx === null && state.ball.flightProgress >= 1) ||
      state.ball.ownerTeamIsHome === isH)
  ) {
    state.ball.ownerTeamIsHome = isH;
    state.ball.ownerIdx = actor.slotIndex;
    recordBallTouch(state.ball, isH, actor.slotIndex);
    state.ball.flightType = 'carry';
    state.possessionIsHome = isH;
    actor.carrierPhase = 'carry_space';
    actor.carrierShieldTimer = 0;
    return true;
  }

  if (
    state.ball.ownerIdx === null &&
    state.ball.flightProgress < 1 &&
    state.ball.passTargetTeamIsHome === isH &&
    state.ball.passTargetIdx === actor.slotIndex
  ) {
    applyAgentSteering({
      agent: actor,
      targetX: state.ball.destX,
      targetY: state.ball.destY,
      sprintDemand: 1.0,
      teammates: atkAgents,
      jockeyBallPos: { x: state.ball.x, y: state.ball.y },
      doctrine: atkDoctrine,
      dt,
      skipSeparation: true,
      noArriveSlowdown: true,
      speedBoost: Math.min(1.28, maxSpeedBoost),
    });
    return false;
  }

  if (state.ball.ownerIdx === null && state.ball.flightProgress >= 1) {
    applyAgentSteering({
      agent: actor,
      targetX: state.ball.x,
      targetY: state.ball.y,
      sprintDemand: 1.0,
      teammates: atkAgents,
      jockeyBallPos: { x: state.ball.x, y: state.ball.y },
      doctrine: atkDoctrine,
      dt,
      skipSeparation: true,
      noArriveSlowdown: true,
      speedBoost: Math.min(1.3, maxSpeedBoost),
    });
    return false;
  }

  // v12.32: only a teammate physically on the ball may feed the actor (no remote / ghost kick)
  const kicker = findDirectorKicker(state, isH);
  if (kicker && kicker.slotIndex !== actor.slotIndex) {
    launchBallFlight({
      state,
      flightType: 'ground_pass',
      fromX: state.ball.x,
      fromY: state.ball.y,
      toX: actor.x,
      toY: actor.y,
      targetTeamIsHome: isH,
      targetIdx: actor.slotIndex,
      passerIsHome: isH,
      passerIdx: kicker.slotIndex,
      speedOverride: 0.56,
    });
  }

  const oppOwns = state.ball.ownerTeamIsHome === !isH && state.ball.ownerIdx !== null;
  if (oppOwns && distToBallM <= DIRECTOR_TACKLE_REACH_M) {
    // Real tackle on contact: the actor takes the ball off the opponent's foot
    setAgentPose(actor, 'slide_tackle', 0.24, 'duel_spark');
    dressTackleBody(state, actor, null, true);
    state.stats.directorRecoverTackles += 1;
    state.ball.ownerTeamIsHome = isH;
    state.ball.ownerIdx = actor.slotIndex;
    recordBallTouch(state.ball, isH, actor.slotIndex);
    state.ball.flightType = 'carry';
    state.possessionIsHome = isH;
    actor.carrierPhase = 'carry_space';
    actor.carrierShieldTimer = 0;
    return true;
  }

  const flyingToActor =
    state.ball.ownerIdx === null &&
    state.ball.flightProgress < 1 &&
    state.ball.passTargetTeamIsHome === isH &&
    state.ball.passTargetIdx === actor.slotIndex;
  applyAgentSteering({
    agent: actor,
    targetX: flyingToActor ? state.ball.destX : state.ball.x,
    targetY: flyingToActor ? state.ball.destY : state.ball.y,
    sprintDemand: 1.0,
    teammates: atkAgents,
    jockeyBallPos: { x: state.ball.x, y: state.ball.y },
    doctrine: atkDoctrine,
    dt,
    skipSeparation: true,
    noArriveSlowdown: true,
    speedBoost: Math.min(1.28, maxSpeedBoost),
  });
  return false;
}

/**
 * v12.32: a scramble ricochet comes off the body nearest the ball (header / block pose on him) - or, with
 * nobody within reach, it is a plain bounce that keeps the last touch. Never a kick from a distance.
 */
/** v12.49 pace / loft of a rebound off the keeper, a body or the woodwork (low and quick). */
export const DIRECTOR_REBOUND_BOUNCE_SPEED = 0.5;
export const DIRECTOR_REBOUND_BOUNCE_ARC_Z = 0.1;

/** v12.49 at most this many defender touches per highlight are turned into miscues / spills. */
export const DIRECTOR_MAX_MISCUES_PER_CUE = 3;

/**
 * v12.49 a defender (or the keeper) got to a loose ball first during a confirmed-goal highlight: he
 * plays it, but it comes off his shin / out of his gloves short, to the attacker the route needs (a
 * step ahead of his run). A real touch: it resets offside like any deliberate play.
 */
function playDirectorMiscue(state: PitchSimState, dirCue: DirectorCueState, def: PlayerAgentState): void {
  const ball = state.ball;
  const atk = dirCue.isHomeAttack ? state.homeAgents : state.awayAgents;
  const wantIdx =
    dirCue.stage === 'execute_route'
      ? dirCue.routeSubStep >= 1 || dirCue.pattern === 'rebound_finish'
        ? dirCue.scorerIdx
        : dirCue.assisterIdx
      : (dirCue.approachRecoverIdx ?? -1);
  let target: PlayerAgentState | undefined = atk[wantIdx];
  if (!target || target.slotIndex === 0 || Math.hypot(target.x - ball.x, target.y - ball.y) > 0.22) {
    let bestD = 999;
    for (let i = 1; i < atk.length; i += 1) {
      const d = Math.hypot(atk[i].x - ball.x, atk[i].y - ball.y);
      if (d < bestD) {
        bestD = d;
        target = atk[i];
      }
    }
  }
  if (!target) return;
  let to: SimVec2 = {
    x: clamp(target.x + target.vx * 0.25, 0.04, 0.96),
    y: clamp(target.y + target.vy * 0.25, 0.05, 0.95),
  };
  const reach = Math.hypot(to.x - ball.x, to.y - ball.y);
  if (reach > DIRECTOR_MISCUE_MAX_TRAVEL) {
    to = {
      x: ball.x + ((to.x - ball.x) / reach) * DIRECTOR_MISCUE_MAX_TRAVEL,
      y: ball.y + ((to.y - ball.y) / reach) * DIRECTOR_MISCUE_MAX_TRAVEL,
    };
  }
  const isKeeper = def.slotIndex === 0;
  const stretched = Math.hypot(def.x - ball.x, def.y - ball.y) > 0.018;
  setAgentPose(
    def,
    isKeeper ? (stretched ? 'gk_dive' : 'gk_low_collapse_save') : stretched ? 'slide_tackle' : 'pass_kick',
    isKeeper ? 0.5 : 0.32,
    'none',
  );
  launchBallFlight({
    state,
    flightType: 'loose',
    fromX: ball.x,
    fromY: ball.y,
    toX: to.x,
    toY: to.y,
    targetTeamIsHome: dirCue.isHomeAttack,
    targetIdx: target.slotIndex,
    passerIsHome: def.isHome,
    passerIdx: def.slotIndex,
    speedOverride: 0.3,
    maxArcZ: isKeeper ? 0.12 : 0.08,
    physicalBounce: true,
  });
  def.touchCooldown = Math.max(def.touchCooldown, 0.7);
  dirCue.miscueCount = (dirCue.miscueCount ?? 0) + 1;
  dirCue.lastMiscueAt = state.simTime;
  state.impactRing = { x: ball.x, y: ball.y, alpha: 0.7, color: '#fbbf24' };
  if (isKeeper) state.stats.directorKeeperSpills = (state.stats.directorKeeperSpills ?? 0) + 1;
  else state.stats.directorDefenderMiscues = (state.stats.directorDefenderMiscues ?? 0) + 1;
}

/** v12.49 one miscue has to land before another defender can touch it (no pinball). */
export const DIRECTOR_MISCUE_MIN_GAP_SEC = 0.45;
/** v12.49 a miscue runs at most this far (a short spill, never a clearance up the pitch). */
export const DIRECTOR_MISCUE_MAX_TRAVEL = 0.1;

/**
 * v12.49 the rebound's landing spot (see `pickDirectorReboundSpot`), kept on the cue so the poacher
 * attacks it and the defenders close it down.
 */
function resolveDirectorReboundSpot(
  state: PitchSimState,
  dirCue: DirectorCueState,
  planned: SimVec2,
  scorer: PlayerAgentState,
  defAgents: PlayerAgentState[],
  speedOverride: number,
  maxArcZ: number,
): SimVec2 {
  const pick = pickDirectorReboundSpot({
    from: { x: state.ball.x, y: state.ball.y },
    planned,
    scorer,
    scorerSpeed: Math.max(0.08, scorer.profile.baseMaxSpeed) * 1.3,
    keeper: defAgents[0],
    defenders: defAgents,
    defendIsHome: !dirCue.isHomeAttack,
    attackIsHome: dirCue.isHomeAttack,
    speedOverride,
    maxArcZ,
    minShotDepth: dirCue.minShotDepth,
  });
  if (pick.target !== planned) state.stats.directorReboundShifts = (state.stats.directorReboundShifts ?? 0) + 1;
  dirCue.reboundSpot = { x: pick.target.x, y: pick.target.y };
  return dirCue.reboundSpot;
}

function resolveRicochetBody(state: PitchSimState): { isHome: boolean; idx: number } {
  const ball = state.ball;
  let best: PlayerAgentState | null = null;
  // v12.52 only a body that really meets it (a keeper's dive / an outfield lunge, m) - not anyone 5 m off
  let bestD = Infinity;
  for (const list of [state.homeAgents, state.awayAgents]) {
    for (const a of list) {
      const d = bodyGapM(a, ball.x, ball.y);
      if (d <= (a.slotIndex === 0 ? GK_DIVE_REACH_M : SLIDE_REACH_M) && d < bestD) {
        bestD = d;
        best = a;
      }
    }
  }
  if (best) {
    setAgentPose(best, ball.z > 0.05 ? 'header_jump' : 'slide_tackle', 0.3, 'duel_spark');
    return { isHome: best.isHome, idx: best.slotIndex };
  }
  return {
    isHome: ball.lastTouchTeamIsHome ?? state.possessionIsHome,
    idx: ball.lastTouchIdx,
  };
}

/** v12.32 diagnostic: a Director save / block must happen with the body at the ball (counts misses). */
function noteDirectorBodyContact(state: PitchSimState, body: PlayerAgentState | undefined): void {
  const gap = body ? Math.hypot(body.x - state.ball.x, body.y - state.ball.y) : 999;
  if (gap > state.stats.maxDirectorContactGap) state.stats.maxDirectorContactGap = gap;
}

/** Point on the way from `from` toward `to`, at most `maxDist` away from `from` (reachable target). */
function moveTowardWithin(from: SimVec2, to: SimVec2, maxDist: number): SimVec2 {
  const d = Math.hypot(to.x - from.x, to.y - from.y);
  if (d <= maxDist || d < 1e-6) return { x: to.x, y: to.y };
  return {
    x: from.x + ((to.x - from.x) * maxDist) / d,
    y: from.y + ((to.y - from.y) * maxDist) / d,
  };
}

/**
 * v12.38 Director normal-route delivery target. A rolled ball (through / ground) is at most
 * DIRECTOR_MAX_THROUGH_BALL_DIST long, and every ball but a cross is played into the receiver's run
 * where he can really meet it (his sprint at the capped boost over the real flight time of that
 * launch) - never a ball he would have to out-run the ball for.
 */
export function resolveDirectorRoutePassTarget(params: {
  from: SimVec2;
  target: SimVec2;
  flightType: BallFlightType;
  speedOverride?: number;
  receiver: Pick<PlayerAgentState, 'x' | 'y' | 'profile'>;
}): SimVec2 {
  const { from, flightType, speedOverride, receiver } = params;
  const rolled = flightType === 'through_ball' || flightType === 'ground_pass';
  let target: SimVec2 = rolled
    ? moveTowardWithin(from, params.target, DIRECTOR_MAX_THROUGH_BALL_DIST)
    : { x: params.target.x, y: params.target.y };
  if (flightType !== 'cross') {
    const runSpeed = Math.max(0.08, receiver.profile.baseMaxSpeed) * 1.1 * DIRECTOR_RECEIVER_MAX_SPEED_BOOST;
    for (let iter = 0; iter < 3; iter += 1) {
      const flightSec = resolvePassFlightTiming(
        flightType,
        Math.hypot(target.x - from.x, target.y - from.y),
        speedOverride,
        undefined,
        meterDist(target.x - from.x, target.y - from.y),
      ).duration;
      // He has to get going first (0.9): a ball into his stride, not one he chases down
      // v12.52 ... met within his real stretch (m), not the old 2.7 m planning radius
      const reach = runSpeed * flightSec * 0.9 + (STRETCH_REACH_M * 0.8) / PITCH_LENGTH_M;
      if (Math.hypot(target.x - receiver.x, target.y - receiver.y) <= reach) break;
      target = moveTowardWithin({ x: receiver.x, y: receiver.y }, target, reach);
      if (rolled) target = moveTowardWithin(from, target, DIRECTOR_MAX_THROUGH_BALL_DIST);
    }
  }
  return { x: clamp(target.x, 0.04, 0.96), y: clamp(target.y, 0.05, 0.95) };
}

/**
 * v12.38 where the Director's marking defender runs: with the attacker (reading his run), on the
 * shoulder nearest the passing lane and a touch goal-side - not to the ball and not into the lane
 * itself (a body the ball would roll through).
 */
export function resolveDirectorMarkerTarget(params: {
  attackIsHome: boolean;
  attacker: SimVec2;
  attackerRunTo: SimVec2;
  laneFrom: SimVec2;
}): SimVec2 {
  const { attackIsHome, attacker, attackerRunTo, laneFrom } = params;
  const dir = attackIsHome ? 1 : -1;
  const ax = lerp(attacker.x, attackerRunTo.x, 0.3);
  const ay = lerp(attacker.y, attackerRunTo.y, 0.3);
  const laneSide = laneFrom.y >= ay ? 1 : -1;
  return {
    x: clamp(ax + dir * DIRECTOR_MARKER_GOAL_SIDE_OFFSET, 0.03, 0.97),
    y: clamp(ay + laneSide * DIRECTOR_MARKER_SHOULDER_OFFSET, 0.04, 0.96),
  };
}

/**
 * The outfield defender best placed to throw his body in front of a Director shot: nearest to the
 * shot line ahead of the ball (the cue's defender keeps priority when he is about as close).
 */
function pickDirectorShotBlocker(
  defAgents: PlayerAgentState[],
  origin: SimVec2,
  goal: SimVec2,
  preferredIdx: number,
): PlayerAgentState {
  const dx = goal.x - origin.x;
  const dy = goal.y - origin.y;
  const len2 = Math.max(1e-6, dx * dx + dy * dy);
  let best = defAgents[preferredIdx] ?? defAgents[1];
  let bestScore = 999;
  for (let i = 1; i < defAgents.length; i += 1) {
    const d = defAgents[i];
    const t = clamp(((d.x - origin.x) * dx + (d.y - origin.y) * dy) / len2, 0.05, 0.5);
    const off = Math.hypot(d.x - (origin.x + dx * t), d.y - (origin.y + dy * t));
    const score = off - (i === preferredIdx ? 0.02 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = d;
    }
  }
  return best;
}

function triggerDirectorShot(
  state: PitchSimState,
  dirCue: DirectorCueState,
  scorer: PlayerAgentState,
) {
  const isH = dirCue.isHomeAttack;
  const fl = dirCue.flankSide;
  const defAgents = isH ? state.awayAgents : state.homeAgents;
  const defGk = defAgents[0];

  // Enforce authentic origin: set-piece spot for PK/DFK, actual ball coords for open play
  let origin: SimVec2;
  const isSpotKick =
    (dirCue.pattern === 'penalty_kick' || dirCue.pattern === 'direct_free_kick') &&
    dirCue.setPieceSpot !== null &&
    dirCue.setPieceSpot !== undefined;
  if (isSpotKick && dirCue.setPieceSpot) {
    origin = { x: dirCue.setPieceSpot.x, y: dirCue.setPieceSpot.y };
  } else {
    origin = { x: state.ball.x, y: state.ball.y };
  }

  // v12.32 no ghost shot: the scorer must be physically at the ball, and an opponent's ball has to be
  // won with a real tackle first (he steps in now and shoots on a later frame)
  const atkAgentsForShot = isH ? state.homeAgents : state.awayAgents;
  const oppOwnsBall =
    !isSpotKick && state.ball.ownerTeamIsHome === !isH && state.ball.ownerIdx !== null;
  const strikeGapM = bodyGapM(scorer, origin.x, origin.y);
  if (oppOwnsBall || strikeGapM > DIRECTOR_KICK_REACH_M) {
    if (oppOwnsBall && strikeGapM <= DIRECTOR_TACKLE_REACH_M) {
      setAgentPose(scorer, 'slide_tackle', 0.22, 'duel_spark');
      state.stats.directorRecoverTackles += 1;
      state.ball.ownerTeamIsHome = isH;
      state.ball.ownerIdx = scorer.slotIndex;
      recordBallTouch(state.ball, isH, scorer.slotIndex);
      state.ball.flightType = 'carry';
      state.possessionIsHome = isH;
      scorer.carrierPhase = 'carry_space';
    } else {
      applyAgentSteering({
        agent: scorer,
        targetX: origin.x,
        targetY: origin.y,
        sprintDemand: 1.0,
        teammates: atkAgentsForShot,
        doctrine: isH ? state.homeDoctrine : state.awayDoctrine,
        dt: FIXED_DT * state.localPaceMult,
        skipSeparation: true,
        noArriveSlowdown: true,
        speedBoost: 1.3,
      });
    }
    return;
  }

  // v12.37 zero-angle veto: nobody shoots from the byline beside the goal. With the ball at his feet
  // he cuts it back inside first and strikes from an angle that shows him the goal.
  if (!isSpotKick && isZeroAngleShotSpot(origin.x, origin.y, isH)) {
    state.stats.zeroAngleShotVetoes += 1;
    if (state.ball.ownerTeamIsHome !== isH || state.ball.ownerIdx !== scorer.slotIndex) {
      if (state.ball.ownerIdx === null && state.ball.flightProgress >= 1 && state.ball.z < 0.1) {
        state.ball.ownerTeamIsHome = isH;
        state.ball.ownerIdx = scorer.slotIndex;
        recordBallTouch(state.ball, isH, scorer.slotIndex);
        state.ball.flightType = 'carry';
        state.possessionIsHome = isH;
        scorer.carrierPhase = 'carry_space';
      }
    }
    applyAgentSteering({
      agent: scorer,
      targetX: atkX(isH, 0.865),
      targetY: clamp(0.5 + (origin.y < 0.5 ? -0.07 : 0.07), 0.4, 0.6),
      sprintDemand: 1.0,
      teammates: atkAgentsForShot,
      doctrine: isH ? state.homeDoctrine : state.awayDoctrine,
      dt: FIXED_DT * state.localPaceMult,
      skipSeparation: true,
      speedBoost: 1.2,
    });
    return;
  }

  const isPointBlank =
    getAttackDepth(isH, origin.x) >= 0.91 ||
    dirCue.scrambleMode === 'tap_in' ||
    dirCue.scrambleMode === 'goalmouth_scramble';

  const shotStyle =
    dirCue.shotStyle ??
    selectShotStyle({
      state,
      shooter: scorer,
      origin,
      defGk,
      isAerialCross:
        dirCue.pattern === 'wing_cross_header' || dirCue.pattern === 'corner_kick',
      isCutback: dirCue.pattern === 'cutback_finish',
      isDirectFk: dirCue.pattern === 'direct_free_kick',
      isBreakaway1v1:
        dirCue.pattern === 'through_ball_1v1' || dirCue.attackRoute === 'solo_dribble',
      allowGkRound:
        dirCue.outcome === 'goal' &&
        (dirCue.pattern === 'through_ball_1v1' || dirCue.attackRoute === 'solo_dribble'),
    });

  // v12.55 live attack: the finish is the honest open-play strike. Where it goes, whether the keeper
  // gets there or a body is in the way, is decided by the flight itself - the Director lets go here.
  if (dirCue.live) {
    const liveStyle: PitchShotStyleId = shotStyle === 'gk_round_dribble' ? 'low_driven' : shotStyle;
    launchOpenPlayShotOnGoal(state, scorer, isH, liveStyle, recordLiveShotEvent, 0);
    endLiveAttackCue(state, 'shot');
    return;
  }

  if (shotStyle === 'gk_round_dribble') {
    triggerPitchCallout(state, 'GK 제치기', scorer.x, scorer.y, isH, 'feint_ghost', 1.1);
  }

  // v12.32 contact endpoints: a save ends on a point the keeper physically reaches, a block on the
  // blocker's body on the shot line, a near miss just beyond the byline (no mid-air rebound).
  let end: SimVec2;
  let shotDur: number;
  if (dirCue.outcome === 'save' && defGk) {
    const goalPt = { x: atkX(isH, 0.96), y: clamp(dirCue.targetY, 0.41, 0.59) };
    shotDur = resolveShotFlightDuration(
      shotStyle,
      Math.hypot(goalPt.x - origin.x, goalPt.y - origin.y),
      isPointBlank,
    );
    const reach =
      Math.max(0.08, defGk.profile.baseMaxSpeed) * 1.3 * shotDur * 0.8 +
      GK_DIVE_CONTACT_RADIUS * 0.5;
    end = moveTowardWithin(defGk, goalPt, reach);
    end.y = clamp(end.y, 0.41, 0.59);
  } else if (dirCue.outcome === 'blocked') {
    const goalPt = { x: atkX(isH, 0.965), y: dirCue.targetY };
    const blocker = pickDirectorShotBlocker(defAgents, origin, goalPt, dirCue.defenderIdx);
    dirCue.defenderIdx = blocker.slotIndex;
    const lineLen = Math.max(1e-4, Math.hypot(goalPt.x - origin.x, goalPt.y - origin.y));
    const tRaw =
      ((blocker.x - origin.x) * (goalPt.x - origin.x) +
        (blocker.y - origin.y) * (goalPt.y - origin.y)) /
      (lineLen * lineLen);
    const t = clamp(tRaw, Math.min(0.5, 0.045 / lineLen), 0.5);
    end = {
      x: origin.x + (goalPt.x - origin.x) * t,
      y: origin.y + (goalPt.y - origin.y) * t,
    };
    const baseDur = resolveShotFlightDuration(
      shotStyle,
      Math.hypot(end.x - origin.x, end.y - origin.y),
      isPointBlank,
    );
    // The blocker must be able to get his body there before the ball does
    const need =
      Math.max(0, Math.hypot(end.x - blocker.x, end.y - blocker.y) - SHOT_BLOCK_CONTACT_RADIUS * 0.6) /
      (Math.max(0.08, blocker.profile.baseMaxSpeed) * 1.3 * 0.85);
    shotDur = clamp(Math.max(baseDur, need), baseDur, 1.05);
  } else {
    const endX =
      dirCue.outcome === 'woodwork'
        ? atkX(isH, 0.985)
        : dirCue.outcome === 'near_miss'
          ? atkX(isH, 1.005)
          : atkX(isH, 0.99);
    const endY =
      dirCue.outcome === 'near_miss'
        ? dirCue.targetY < 0.5
          ? 0.34
          : 0.66
        : dirCue.targetY;
    end = { x: endX, y: endY };
    shotDur = resolveShotFlightDuration(
      shotStyle,
      Math.hypot(end.x - origin.x, end.y - origin.y),
      isPointBlank,
    );
  }

  const solved = launchBallisticShot({
    state,
    shotStyle,
    shooter: scorer,
    fromX: origin.x,
    fromY: origin.y,
    toX: end.x,
    toY: end.y,
    targetTeamIsHome: null,
    targetIdx: null,
    duration: shotDur,
    flankSide: fl,
    arcColor: '#fef08a',
  });

  dirCue.shotStyle = shotStyle;
  dirCue.shotOrigin = origin;
  dirCue.shotControl = { x: solved.ctrlX, y: solved.ctrlY };
  dirCue.shotEnd = end;
  dirCue.stage = 'shot_flight';
  dirCue.stageTimer = 0;
  dirCue.stageDuration = solved.duration;
  state.localPaceMult = isPointBlank ? 0.94 : 0.90;
}

/** v12.54 a duel at a run: at least this carrier pace (m/s) and the two run on side by side. */
export const DUEL_JOSTLE_MIN_MS = 5.5;
/** v12.54 ...the carrier keeping this share of his entry velocity (weaker 0.78 -> stronger 0.90). */
export const DUEL_JOSTLE_KEEP_MIN = 0.78;
export const DUEL_JOSTLE_KEEP_MAX = 0.9;
/** v12.54 PHY difference (carrier - defender) across which the kept share goes min -> max. */
export const DUEL_JOSTLE_PHY_SPAN = 30;
/** v12.54 the defender's shoulder sits this far across the run from the carrier's (m). */
export const DUEL_JOSTLE_SIDE_M = 0.85;

/** v12.54 the jostle: the carrier runs on at his kept pace, the defender holds his shoulder beside him. */
/** v12.56 how much quicker than the run (m/s) a defender closes onto the carrier's shoulder in a jostle. */
export const DUEL_JOSTLE_CATCH_UP_MS = 2.2;

/** v13.0 the pitch edge a duel stays inside; a man already nearer the line than that is not pulled off it. */
function keepInside(v: number, from: number, margin: number): number {
  return clamp(v, Math.min(margin, from), Math.max(1 - margin, from));
}

function stepJostleDuelBodies(
  duel: ActivePhysicalDuelState,
  carrier: PlayerAgentState,
  defender: PlayerAgentState,
  dt: number,
): void {
  const keep = duel.jostleKeep ?? DUEL_JOSTLE_KEEP_MIN;
  const vx = (duel.jostleVx ?? 0) * keep;
  const vy = (duel.jostleVy ?? 0) * keep;
  carrier.vx = vx;
  carrier.vy = vy;
  carrier.x = keepInside(carrier.x + vx * dt, carrier.x, 0.04);
  carrier.y = keepInside(carrier.y + vy * dt, carrier.y, 0.05);
  // the shoulder spot: beside him across the run, on the defender's side of it
  const runXm = vx * PITCH_LENGTH_M;
  const runYm = vy * PITCH_WIDTH_M;
  const runM = Math.max(1e-6, Math.hypot(runXm, runYm));
  const nxm = -runYm / runM;
  const nym = runXm / runM;
  const side = ((defender.x - carrier.x) * PITCH_LENGTH_M * nxm + (defender.y - carrier.y) * PITCH_WIDTH_M * nym) >= 0 ? 1 : -1;
  const sx = carrier.x + (side * nxm * DUEL_JOSTLE_SIDE_M) / PITCH_LENGTH_M;
  const sy = carrier.y + (side * nym * DUEL_JOSTLE_SIDE_M) / PITCH_WIDTH_M;
  const pull = Math.min(1, dt * 10);
  let ndx = keepInside(lerp(defender.x, sx, pull), defender.x, 0.04);
  let ndy = keepInside(lerp(defender.y, sy, pull), defender.y, 0.05);
  // v12.56 he gets to the shoulder at a body's pace (the run plus a catch-up burst), never pulled
  // across 2-3 m in a blink by the spring
  const stepM = Math.hypot((ndx - defender.x) * PITCH_LENGTH_M, (ndy - defender.y) * PITCH_WIDTH_M);
  const maxStepM = Math.min(LOCO_ABS_MAX_SPEED_MS, runM + DUEL_JOSTLE_CATCH_UP_MS) * dt;
  if (stepM > maxStepM && stepM > 1e-9) {
    const k = maxStepM / stepM;
    ndx = defender.x + (ndx - defender.x) * k;
    ndy = defender.y + (ndy - defender.y) * k;
  }
  defender.vx = dt > 0 ? (ndx - defender.x) / dt : vx;
  defender.vy = dt > 0 ? (ndy - defender.y) / dt : vy;
  defender.x = ndx;
  defender.y = ndy;
}

/** v12.58 a face-on shoulder duel: the defender's body this far goal-side of the carrier and to his side (m). */
export const DUEL_CLASH_FRONT_M = 0.8;
export const DUEL_CLASH_SIDE_M = 0.55;
/** v13.0 the pace he steps into the clash at (m/s): a hard run in, never a snap. */
export const DUEL_CLASH_CLOSE_MS = 9.5;

function stepActivePhysicalDuel(state: PitchSimState, dt: number) {
  const duel = state.activeDuel;
  if (!duel) return;
  // v12.33 contested 50:50s are stepped by the ball integrator (it owns the loose ball)
  if (duel.contested) return;

  if (
    state.director ||
    state.ball.ownerTeamIsHome !== duel.carrierIsHome ||
    state.ball.ownerIdx !== duel.carrierIdx
  ) {
    state.activeDuel = null;
    return;
  }

  const atkAgents = duel.carrierIsHome ? state.homeAgents : state.awayAgents;
  const defAgents = duel.carrierIsHome ? state.awayAgents : state.homeAgents;
  const carrier = atkAgents[duel.carrierIdx];
  const defender = defAgents[duel.defenderIdx];
  if (!carrier || !defender) {
    state.activeDuel = null;
    return;
  }

  const atkDir = duel.carrierIsHome ? 1 : -1;
  duel.timer += dt;
  duel.sparkCooldown = Math.max(0, duel.sparkCooldown - dt);

  carrier.prevX = carrier.x;
  carrier.prevY = carrier.y;
  defender.prevX = defender.x;
  defender.prevY = defender.y;

  if (duel.jostle) {
    stepJostleDuelBodies(duel, carrier, defender, dt);
  } else {
    // Shoulder-to-shoulder contest progression
    carrier.x = keepInside(carrier.x + atkDir * dt * 0.045, carrier.x, 0.04);
    // v12.58 shoulder to shoulder means touching: ~1 m centre to centre (was ~2.1 m, a visible gap)
    // v13.0 ... and he gets there at a body's pace: the spring alone pulled him 2 m in a blink (30 m/s)
    const pull = Math.min(1, dt * 10);
    const clashX = carrier.x + (atkDir * DUEL_CLASH_FRONT_M) / PITCH_LENGTH_M;
    const clashY = carrier.y + ((defender.y >= carrier.y ? 1 : -1) * DUEL_CLASH_SIDE_M) / PITCH_WIDTH_M;
    let stepX = (clashX - defender.x) * pull;
    let stepY = (clashY - defender.y) * pull;
    const stepM = Math.hypot(stepX * PITCH_LENGTH_M, stepY * PITCH_WIDTH_M);
    const maxStepM = DUEL_CLASH_CLOSE_MS * dt;
    if (stepM > maxStepM) {
      stepX *= maxStepM / stepM;
      stepY *= maxStepM / stepM;
    }
    defender.x = keepInside(defender.x + stepX, defender.x, 0.04);
    defender.y = keepInside(defender.y + stepY, defender.y, 0.05);
  }

  const dx = defender.x - carrier.x;
  const dy = defender.y - carrier.y;
  const clashDist = Math.hypot(dx, dy);
  if (duel.jostle) {
    // running side by side: both look down the run, not at each other
    const runH = Math.atan2(duel.jostleVy ?? 0, duel.jostleVx ?? atkDir);
    carrier.heading = runH;
    carrier.facingAngle = runH;
    defender.heading = runH;
    defender.facingAngle = runH;
    if (Math.abs(Math.cos(runH)) > 0.25) {
      carrier.facingRight = Math.cos(runH) > 0;
      defender.facingRight = Math.cos(runH) > 0;
    }
  } else if (clashDist > 1e-4) {
    carrier.heading = Math.atan2(dy, dx);
    carrier.facingAngle = carrier.heading;
    defender.heading = Math.atan2(-dy, -dx);
    defender.facingAngle = defender.heading;
    if (Math.abs(Math.cos(carrier.facingAngle)) > 0.25) {
      carrier.facingRight = Math.cos(carrier.facingAngle) > 0;
    }
    if (Math.abs(Math.cos(defender.facingAngle)) > 0.25) {
      defender.facingRight = Math.cos(defender.facingAngle) > 0;
    }
  }

  const duelPose = duel.jostle ? 'jostle_sprint' : 'duel_clash';
  setAgentPose(carrier, duelPose, 0.14, 'duel_spark');
  setAgentPose(defender, duelPose, 0.14, 'duel_spark');

  // The ball stays a real body at the carrier's feet during the clash: the carrier's touch-impulse
  // control (stepBallPhysics) keeps it — no contested position lerp between the two players.

  if (duel.sparkCooldown <= 0) {
    duel.sparkCooldown = 0.12;
    // v12.84 the ring only re-arms once the last one has mostly faded (a restart every 0.12s strobed)
    if (!state.impactRing || state.impactRing.alpha < DUEL_RING_REARM_ALPHA) state.impactRing = {
      x: (carrier.x + defender.x) * 0.5,
      y: (carrier.y + defender.y) * 0.5,
      alpha: 0.78,
      color: clashDist < 0.03 ? '#fbbf24' : '#fde047',
    };
  }

  if (duel.timer < duel.duration) return;

  // v12.33 open-play foul: a rough tackle outside the box is whistled -> free kick on the spot
  // v12.48 decided by how the challenge went in (beaten and dragging back / through the man from
  // behind), not by a flat dice roll after every clash
  const fromBehind = duel.fromBehind ?? 0;
  const duelDepth = getAttackDepth(duel.carrierIsHome, carrier.x);
  // beaten -> he holds / shoves the man going past him; won it through the man from behind -> the late
  // tackle (a slide when he went to ground); v12.50 clipped from behind (trip), a body put in his way
  // (obstruction), a boot up (high foot)
  const duelFoulStyle = (): PitchFoulStyle =>
    duel.carrierWins
      ? fromBehind >= 0.55
        ? cosmeticRoll(state, 0x5f31 + defender.slotIndex) < 0.55
          ? 'trip'
          : 'shove'
        : cosmeticRoll(state, 0x5f33 + defender.slotIndex) < 0.25
          ? 'obstruction'
          : 'hold'
      : fromBehind >= 0.55 && defender.profile.attrs.def < 72
        ? 'slide'
        : cosmeticRoll(state, 0x5f35 + defender.slotIndex) < 0.12
          ? 'high_foot'
          : 'tackle';
  let whistledStyle: PitchFoulStyle | null = null;
  // v12.58 only a challenge that is touching him can be a foul
  const duelStyle = duelFoulStyle();
  const duelInContact = meterDist(carrier.x - defender.x, carrier.y - defender.y) <= resolveFoulContactReachM(duelStyle);
  if (!duelInContact) state.stats.duelFoulsNoContact = (state.stats.duelFoulsNoContact ?? 0) + 1;
  if (
    duelInContact &&
    state.freeKickCooldown <= 0 &&
    carrier.slotIndex !== 0 &&
    !isInsideOwnPenaltyArea(!duel.carrierIsHome, carrier.x, carrier.y) &&
    !isDirectorCueImminent(state) &&
    nextSimRng(state) <
      resolveDuelFoulChance({
        def: defender.profile.attrs.def,
        staminaPct: defender.staminaPct,
        defenderBeaten: duel.carrierWins,
        fromBehind,
        carrierPace: duel.carrierPace ?? 0,
        breakingForward: duelDepth >= 0.45 && duelDepth < DUEL_FOUL_NEAR_BOX_DEPTH,
        nearOwnBox: duelDepth >= DUEL_FOUL_NEAR_BOX_DEPTH,
      }) &&
    beginOpenPlayFreeKick(state, duel.carrierIsHome, carrier.slotIndex, defender.slotIndex, {
      foulStyle: (whistledStyle = duelStyle),
    })
  ) {
    // v12.56 the referee counts it and (live) decides the card on what the foul was
    noteWhistledFoul(state, {
      foulerIsHome: !duel.carrierIsHome,
      foulerIdx: defender.slotIndex,
      victimIdx: carrier.slotIndex,
      style: whistledStyle ?? 'tackle',
      fromBehind,
      defenderBeaten: duel.carrierWins,
      victimPaceMs: (duel.carrierPace ?? 0) * PITCH_LENGTH_M,
    });
    // Drawing the foul is the carrier's duel: his side keeps the ball with a free kick
    state.stats.physicalDuelAtkWins += 1;
    if (duel.carrierIsHome) state.stats.duelWinsHome += 1;
    else state.stats.duelWinsAway += 1;
    return;
  }

  if (duel.carrierWins === duel.carrierIsHome) state.stats.duelWinsHome += 1;
  else state.stats.duelWinsAway += 1;

  if (duel.carrierWins) {
    state.stats.physicalDuelAtkWins += 1;
    state.stats.dribbles += 1;
    carrier.touchCooldown = 0.85;
    defender.touchCooldown = 0.75;
    // v12.52 in metres: the beaten man is knocked off balance (~2.5 m/s), the winner drives away at a
    // real burst (~7.5 m/s) instead of the old pitch-unit 29 m/s jolt
    defender.vx = (-atkDir * DUEL_LOSER_KNOCK_MS) / PITCH_LENGTH_M;
    defender.vy = ((defender.y >= carrier.y ? 1 : -1) * DUEL_LOSER_KNOCK_MS) / PITCH_WIDTH_M;
    carrier.vx = (atkDir * DUEL_WINNER_BURST_MS) / PITCH_LENGTH_M;
    carrier.targetX = clamp(carrier.x + atkDir * 0.075, 0.06, 0.94);
    carrier.carrierPhase = 'carry_space';
    carrier.carrierShieldTimer = 0;
    // v12.59 a good carrier goes away from the beaten man his own way (the burst is the same)
    const exitPose = resolveDuelWinExitPose(state, carrier);
    const defenderWentIn = defender.spriteAction === 'duel_clash';
    setAgentPose(carrier, exitPose, exitPose === 'sprint' ? 0.22 : 0.34, 'spin_dust');
    dressDuelSwerve(state, carrier, defenderWentIn, exitPose);
    state.impactRing = {
      x: carrier.x,
      y: carrier.y,
      alpha: 0.9,
      color: '#38bdf8',
    };
    state.carrierDecisionDelay = Math.max(
      state.carrierDecisionDelay,
      state.carrierHoldTimer + 0.14,
    );
  } else {
    state.stats.physicalDuelDefWins += 1;
    state.stats.interceptions += 1;
    const defIsHome = !duel.carrierIsHome;
    const defDoc = defIsHome ? state.homeDoctrine : state.awayDoctrine;
    defender.carrierPhase = 'carry_space';
    defender.carrierShieldTimer = 0;
    setAgentPose(defender, 'slide_tackle', 0.34, 'duel_spark');
    carrier.touchCooldown = 0.65;
    carrier.vx = (atkDir * DUEL_LOSER_KNOCK_MS) / PITCH_LENGTH_M;
    // Tackle foot meets the ball where it is: cushion within reach, else short loose deflection
    state.ball.originZ = 0;
    resolveTackleContact(state.ball, defender, defIsHome);
    dressTackleBody(
      state,
      defender,
      carrier,
      state.ball.ownerTeamIsHome === defIsHome && state.ball.ownerIdx === defender.slotIndex,
    );
    state.possessionIsHome = defIsHome;
    state.lastPasserIsHome = null;
    state.lastPasserIdx = null;
    state.oneTwoWall.active = false;
    state.laPausaActive = false;
    state.carrierHoldTimer = 0;
    state.carrierDecisionDelay = Math.max(
      0.24,
      (0.48 - defDoc.attackUrgency * 0.14) / defDoc.tempo,
    );
    state.recycleCount = 0;
    state.stallPassCount = 0;
    state.possessionStallTime = 0;
    state.pressTriggerTimer = 0;
    state.thirdMan = null;
    state.transitionTimer = resolveTransitionWindowSec(defIsHome ? state.homeDoctrine : state.awayDoctrine);
    state.transitionTeamIsHome = defIsHome;
    if (duel.carrierIsHome) state.homeGegenpressTimer = resolveCounterPressWindowSec(state.homeDoctrine);
    else state.awayGegenpressTimer = resolveCounterPressWindowSec(state.awayDoctrine);
    state.tacticalLabel =
      defDoc.tactic === 'gegenpressing' ||
      defDoc.managerTraitId === 'gegenpress_guru' ||
      defDoc.attackUrgency >= 0.55
        ? '전방 압박'
        : '역습 전환';
    state.tacticalLabelTeamIsHome = defIsHome;
    state.impactRing = {
      x: defender.x,
      y: defender.y,
      alpha: 0.92,
      color: '#f97316',
    };
  }
  state.activeDuel = null;
}

/**
 * Steps the entire 22-player + ball simulation forward by one step.
 * Ball physics & skills delegate to pitchSkillBallPhysics.ts; tactical AI & steering delegate to pitchTacticalAiEngine.ts.
 */
/** v12.37 the target man and his marker go up for the dropping long goal kick from this far out. */
export const LONG_KICK_DUEL_RADIUS = 0.085;

/**
 * v12.37 long goal kick in the air. As the ball drops (last tenth of the flight, head height) the
 * target man and the centre-back who followed him contest it: a real aerial 50:50 (`activeDuel` with
 * `aerial`, `header_jump`, `header_shock`). The header drops as a second ball for the midfield.
 */
function stepLongKickAerialDuel(state: PitchSimState, dt: number): void {
  const lk = state.longKickDuel;
  if (!lk) return;
  lk.ttl -= dt;
  const ball = state.ball;
  if (lk.ttl <= 0 || state.director || state.restart || ball.ownerIdx !== null) {
    state.longKickDuel = null;
    return;
  }
  if (lk.engaged) {
    if (!state.activeDuel) state.longKickDuel = null;
    return;
  }
  if (state.activeDuel) return;
  const target = (lk.teamIsHome ? state.homeAgents : state.awayAgents)[lk.targetIdx];
  if (!target) {
    state.longKickDuel = null;
    return;
  }
  const flying =
    ball.flightProgress < 1 &&
    ball.passTargetTeamIsHome === lk.teamIsHome &&
    ball.passTargetIdx === lk.targetIdx;
  if (!flying) {
    // Came down without the two meeting under it: an ordinary loose ball / reception
    if (ball.flightProgress >= 1 && ball.z < 0.02) state.longKickDuel = null;
    return;
  }
  if (ball.flightProgress >= 0.9 && ball.vz < 0 && ball.z <= 0.32) {
    tryStartContestedBallDuel(state, target, lk.teamIsHome, lk.teamIsHome, ball.vz, LONG_KICK_DUEL_RADIUS);
  }
}

/**
 * v12.37 global anti-stall (live play only). A loose ball that has not moved for 1.8s, or 22 players
 * averaging under 0.005 for 2.2s, wakes the nearest player of each side to go and contest the ball (and
 * makes a dawdling carrier play it now). Restarts and Director cues have their own failsafes.
 */
function stepLiveAntiStall(state: PitchSimState, dt: number): void {
  const wake = state.antiStallWake;
  if (wake) {
    wake.ttl -= dt;
    if (wake.ttl <= 0 || state.director || state.restart) state.antiStallWake = null;
  }
  const live = !state.director && !state.restart && !state.cardFoul && !state.kickoffPending;
  if (!live) {
    state.liveLooseStallTimer = 0;
    state.globalStallTimer = 0;
    return;
  }
  const ball = state.ball;
  const ballStill =
    ball.ownerIdx === null &&
    ball.flightProgress >= 1 &&
    ball.z < 0.03 &&
    Math.hypot(ball.vx, ball.vy) < 0.012;
  state.liveLooseStallTimer = ballStill ? state.liveLooseStallTimer + dt : 0;
  let speedSum = 0;
  for (let i = 0; i < 11; i += 1) {
    const h = state.homeAgents[i];
    const a = state.awayAgents[i];
    speedSum += Math.hypot(h.vx, h.vy) + Math.hypot(a.vx, a.vy);
  }
  state.globalStallTimer =
    speedSum / 22 < ANTI_STALL_ALL_STILL_SPEED ? state.globalStallTimer + dt : 0;
  if (state.globalStallTimer > state.stats.maxGlobalStallSec) {
    state.stats.maxGlobalStallSec = state.globalStallTimer;
  }
  if (
    state.liveLooseStallTimer < ANTI_STALL_LOOSE_BALL_SEC &&
    state.globalStallTimer < ANTI_STALL_ALL_STILL_SEC
  ) {
    return;
  }
  state.liveLooseStallTimer = 0;
  state.globalStallTimer = 0;
  state.stats.antiStallWakes += 1;
  state.antiStallWake = {
    homeIdx: findNearestOutfieldIdx(state.homeAgents, ball.x, ball.y),
    awayIdx: findNearestOutfieldIdx(state.awayAgents, ball.x, ball.y),
    ttl: ANTI_STALL_WAKE_SEC,
  };
  state.activeDuel = null;
  state.laPausaActive = false;
  if (ball.ownerTeamIsHome !== null && ball.ownerIdx !== null) {
    // Somebody is standing on it: he plays it now
    const carrier = (ball.ownerTeamIsHome ? state.homeAgents : state.awayAgents)[ball.ownerIdx];
    if (carrier) carrier.carrierPhase = 'draw_and_release';
    state.carrierDecisionDelay = Math.min(state.carrierDecisionDelay, state.carrierHoldTimer);
  }
}

// ============================================================================
// v12.42 Law 11 offside: flag / VAR review / indirect free kick
// ============================================================================

/** Runs the offside watch; true when the flag went up this tick (play stopped). */
/**
 * v12.44 reception: a planned first-time touch is played straight off the arriving ball (no trap);
 * anything else is a normal reception with its decision delay.
 */
function resolveReceptionWithFirstTime(
  state: PitchSimState,
  newTeam: boolean,
  prevTeam: boolean,
  receiver: PlayerAgentState | undefined,
  passerSlot?: number,
): void {
  if (executeFirstTimeTouch({ state, receiver, newTeam, prevTeam, passerSlot, recordLiveShot: recordLiveShotEvent })) {
    return;
  }
  noteTrappedReception(state);
  computeCarrierDecisionDelay(state, newTeam, prevTeam, receiver, passerSlot);
}

function applyOffsideWatch(state: PitchSimState): boolean {
  if (state.varReview) return false;
  const call = stepOffsideWatch(state);
  if (!call) return false;
  handleOffsideCall(state, call);
  return true;
}

/**
 * The flag is up: a close call in the final third goes to a VAR review (play held on the picture of
 * the pass), anything else is an indirect free kick to the defending side at once.
 */
function handleOffsideCall(state: PitchSimState, call: PitchOffsideCall): void {
  state.stats.offsideCalls = (state.stats.offsideCalls ?? 0) + 1;
  // v12.58 a live attack is open play: the flag stops it like any other move
  if (state.director?.live) {
    endLiveAttackCue(state, 'offside');
    state.stats.offsideLiveCalls = (state.stats.offsideLiveCalls ?? 0) + 1;
  }
  const bySide = state.stats.offsideCallsBySide ?? [0, 0];
  bySide[call.attackIsHome ? 0 : 1] += 1;
  state.stats.offsideCallsBySide = bySide;
  const defendingIsHome = !call.attackIsHome;
  if (shouldReviewOffsideWithVar(call, state.varReviewCooldown ?? 0)) {
    settleBallOutOfPlay(state);
    state.activeDuel = null;
    state.activeSkillMove = null;
    state.thirdMan = null;
    state.oneTwoWall.active = false;
    state.possessionIsHome = defendingIsHome;
    const duration = VAR_REVIEW_MIN_SEC + nextSimRng(state) * (VAR_REVIEW_MAX_SEC - VAR_REVIEW_MIN_SEC);
    state.varReview = {
      timer: 0,
      duration,
      stage: 'check',
      snapshot: call.snapshot,
      offenderIdx: call.offenderIdx,
      margin: call.margin,
      fromDirector: false,
      spotX: call.spotX,
      spotY: call.spotY,
    };
    state.varReviewCooldown = VAR_REVIEW_COOLDOWN_SEC;
    state.stats.offsideVarReviews = (state.stats.offsideVarReviews ?? 0) + 1;
    showBroadcastBanner(state, 'offside', call.attackIsHome, {
      title: VAR_CHECK_TITLE,
      ttl: VAR_VERDICT_AT_SEC + 0.05,
      whistle: false,
    });
    return;
  }
  if (
    !beginOffsideIndirectFreeKick(state, defendingIsHome, call.spotX, call.spotY, {
      offenderIdx: call.offenderIdx,
    })
  ) {
    // (a restart / Director already owns the ball: the flag only stops the move)
    settleBallOutOfPlay(state);
  }
}

/** Open-play VAR review: everyone holds still while the lines are drawn; true while play is held. */
function stepOpenPlayVarReview(state: PitchSimState, dt: number): boolean {
  const review = state.varReview;
  if (!review || review.fromDirector) return false;
  review.timer += dt;
  for (const team of [state.homeAgents, state.awayAgents]) {
    for (const a of team) {
      a.vx *= 0.82;
      a.vy *= 0.82;
      if (Math.hypot(a.vx, a.vy) < 0.004) {
        a.vx = 0;
        a.vy = 0;
      }
      // v12.51 a man walking off after a red card is not pulled back inside the lines
      const lo = a.sentOff ? AGENT_OUTSIDE_LINES_MIN_Y : 0.01;
      const hi = a.sentOff ? AGENT_OUTSIDE_LINES_MAX_Y : 0.99;
      a.x = clamp(a.x + a.vx * dt, 0.01, 0.99);
      a.y = clamp(a.y + a.vy * dt, lo, hi);
    }
  }
  if (review.stage === 'check' && review.timer >= VAR_VERDICT_AT_SEC) {
    review.stage = 'verdict';
    showBroadcastBanner(state, 'offside', review.snapshot.attackIsHome, {
      title: VAR_VERDICT_TITLE_IFK,
      ttl: Math.max(0.6, review.duration - review.timer + 0.5),
      whistle: false,
    });
  }
  if (review.timer < review.duration) return true;
  state.varReview = null;
  beginOffsideIndirectFreeKick(state, !review.snapshot.attackIsHome, review.spotX, review.spotY, {
    silent: true,
  });
  return true;
}

/**
 * v12.52 flags the ball's owner (and where his ball is) for this step, so a highlight's run, a
 * restart walk or any other steering call plays with his ball instead of leaving it behind.
 */
function markBallCarrier(state: PitchSimState): void {
  const ball = state.ball;
  for (const list of [state.homeAgents, state.awayAgents]) {
    for (const ag of list) {
      const owns = ball.ownerIdx === ag.slotIndex && ball.ownerTeamIsHome === ag.isHome && !state.restart;
      ag.carryingBall = owns;
      ag.carryStrikeDue =
        owns && !state.director && state.carrierHoldTimer >= state.carrierDecisionDelay - DRIBBLE_DECISION_SETUP_SEC;
      if (owns) {
        ag.carryBallX = ball.x;
        ag.carryBallY = ball.y;
        ag.carryBallVx = ball.vx;
        ag.carryBallVy = ball.vy;
      }
    }
  }
}

/** v12.60.0 an agent's average style / live-focus stamina multiplier over his minutes. */
function readAgentStyleLegMult(state: PitchSimState, isHome: boolean, enteredAtMinute: number): number {
  const doctrine = isHome ? state.homeDoctrine : state.awayDoctrine;
  return resolveAverageStyleStaminaMult(
    isHome ? state.homeStyleLeg : state.awayStyleLeg,
    enteredAtMinute,
    state.startMinute,
    doctrine.styleStaminaMult ?? 1,
  );
}

/** v13.0 the goal is this deep on the pitch axis: the mesh, and where the dead ball settles in front of it. */
export const NET_MESH_DEPTH_X = 0.0168;
export const NET_REST_DEPTH_X = 0.0118;
/** the ball drops off the mesh with one small hop and has settled by then (s) */
export const NET_BALL_SETTLE_SEC = 1.1;

function resolveNetPower(state: PitchSimState): number {
  return clamp(Math.hypot(state.ball.vx * PITCH_LENGTH_M, state.ball.vy * PITCH_WIDTH_M) / 32, 0.35, 1.25);
}

/** v13.0 the path of a scored ball from the goal line into the mesh and down to rest (play is dead). */
export function createNetBall(state: PitchSimState, scoringIsHome: boolean, aimY: number): PitchNetBallState {
  const b = state.ball;
  const fromX = scoringIsHome ? Math.max(b.x, 0.985) : Math.min(b.x, 0.015);
  const inMs = clamp(Math.hypot(b.vx * PITCH_LENGTH_M, b.vy * PITCH_WIDTH_M), 9, 34);
  const meshX = atkX(scoringIsHome, 1 + NET_MESH_DEPTH_X);
  const drift = clamp(b.vy * 0.05, -0.012, 0.012);
  const meshY = clamp(aimY + drift, GOAL_POST_Y_MIN + 0.012, GOAL_POST_Y_MAX - 0.012);
  return {
    side: scoringIsHome ? 'right' : 'left',
    fromX,
    fromY: b.y,
    fromZ: clamp(b.z, 0, GOAL_CROSSBAR_Z - 0.03),
    meshX,
    meshY,
    restX: atkX(scoringIsHome, 1 + NET_REST_DEPTH_X),
    restY: clamp(aimY, GOAL_POST_Y_MIN + 0.015, GOAL_POST_Y_MAX - 0.015),
    hitSec: Math.max(FIXED_DT, meterDist(meshX - fromX, meshY - b.y) / inMs),
    t: 0,
  };
}

/** v13.0 where the scored ball is `t` s after it crossed the line: into the mesh, off it, down, one hop, still. */
export function resolveNetBallAt(n: PitchNetBallState, t: number): { x: number; y: number; z: number } {
  if (t < n.hitSec) {
    const u = clamp(t / n.hitSec, 0, 1);
    return { x: lerp(n.fromX, n.meshX, u), y: lerp(n.fromY, n.meshY, u), z: n.fromZ };
  }
  const after = t - n.hitSec;
  const roll = 1 - Math.exp(-after * 5.5);
  const x = lerp(n.meshX, n.restX, roll);
  const y = lerp(n.meshY, n.restY, roll);
  const fallSec = Math.sqrt((2 * n.fromZ) / BALL_GRAVITY);
  if (after <= fallSec) return { x, y, z: Math.max(0, n.fromZ - 0.5 * BALL_GRAVITY * after * after) };
  // one dead hop off the grass (the mesh took the pace out of it)
  const hopV = Math.sqrt(2 * BALL_GRAVITY * n.fromZ) * 0.3;
  const h = after - fallSec;
  return { x, y, z: Math.max(0, hopV * h - 0.5 * BALL_GRAVITY * h * h) };
}

/** v13.0 the scored ball plays out inside the goal while the goal is celebrated (dead ball, no RNG). */
function stepNetBall(state: PitchSimState, dt: number): void {
  const n = state.netBall;
  if (!n) return;
  const cue = state.director;
  if (!cue || cue.stage !== 'reveal' || cue.outcome !== 'goal' || state.ball.ownerIdx !== null) {
    state.netBall = null;
    return;
  }
  const from = resolveNetBallAt(n, n.t);
  n.t += dt;
  const at = resolveNetBallAt(n, n.t);
  const b = state.ball;
  b.prevX = from.x;
  b.prevY = from.y;
  b.prevZ = from.z;
  b.x = at.x;
  b.y = at.y;
  b.z = at.z;
}

/** v13.0 where every body stood when the step began (22 men, x then y) - one shared scratch, no allocation. */
const STEP_START_XY = new Float64Array(44);
/** v13.0 a body further than this from where the step found it was re-placed (kick-off cut): no blend across it. */
export const RENDER_PREV_SNAP_M = 2;

function captureStepStartBodies(state: PitchSimState): void {
  for (let t = 0; t < 2; t += 1) {
    const team = t === 0 ? state.homeAgents : state.awayAgents;
    for (let i = 0; i < team.length && i < 11; i += 1) {
      STEP_START_XY[(t * 11 + i) * 2] = team[i].x;
      STEP_START_XY[(t * 11 + i) * 2 + 1] = team[i].y;
    }
  }
}

/**
 * v13.0 one man covers one man's ground a step. In a scripted move the director steers a runner and the
 * team's own shape steered him again in the same step, so he flashed forward at 25-30 m/s: whatever moved a
 * running man, the step ends at the pace of the fastest man alive (the ball at his feet comes back with
 * him). A dive / a cut (no run in it) is left alone.
 */
export const STEP_PACE_MIN_RUN_MS = 3;
function capRunnerStepPace(state: PitchSimState, dt: number): void {
  const maxM = LOCO_ABS_MAX_SPEED_MS * dt;
  for (let t = 0; t < 2; t += 1) {
    const team = t === 0 ? state.homeAgents : state.awayAgents;
    for (let i = 0; i < team.length && i < 11; i += 1) {
      const a = team[i];
      const sx = STEP_START_XY[(t * 11 + i) * 2];
      const sy = STEP_START_XY[(t * 11 + i) * 2 + 1];
      const movedM = meterDist(a.x - sx, a.y - sy);
      if (movedM <= maxM * 1.02 || movedM > RENDER_PREV_SNAP_M) continue;
      if (Math.hypot(a.vx * PITCH_LENGTH_M, a.vy * PITCH_WIDTH_M) < STEP_PACE_MIN_RUN_MS) continue;
      const back = 1 - maxM / movedM;
      const dx = (sx - a.x) * back;
      const dy = (sy - a.y) * back;
      a.x += dx;
      a.y += dy;
      if (state.ball.ownerIdx === i && state.ball.ownerTeamIsHome === (t === 0)) {
        state.ball.x += dx;
        state.ball.y += dy;
      }
    }
  }
}

/**
 * v13.0 `prevX / prevY` is what the renderer blends from, so it must be the spot the body held when this
 * step began. Bodies on a committed movement (a slide, a dive, a stumble, a man held at a restart) used
 * to keep the spot their run-up ended on, and were drawn up to two metres behind themselves. Nothing in
 * play reads it across steps (each mover writes its own before use), so results are untouched.
 */
function settleRenderPrevBodies(state: PitchSimState): void {
  for (let t = 0; t < 2; t += 1) {
    const team = t === 0 ? state.homeAgents : state.awayAgents;
    for (let i = 0; i < team.length && i < 11; i += 1) {
      const a = team[i];
      const sx = STEP_START_XY[(t * 11 + i) * 2];
      const sy = STEP_START_XY[(t * 11 + i) * 2 + 1];
      const replaced = meterDist(a.x - sx, a.y - sy) > RENDER_PREV_SNAP_M;
      a.prevX = replaced ? a.x : sx;
      a.prevY = replaced ? a.y : sy;
    }
  }
}

export function stepPitchSim(state: PitchSimState, dt: number = FIXED_DT) {
  if (state.completed) return;
  // v12.57 the pass ledger reads the step from outside (no RNG, no effect on play)
  const ledgerPre = capturePassLedgerPre(state);
  captureStepStartBodies(state);
  stepPitchSimCore(state, dt);
  capRunnerStepPace(state, dt);
  settleRenderPrevBodies(state);
  // v13.0 the second motion library reads what the step just did (render-only; play never reads it)
  stepMotionDressV2(state);
  // v13.0 the steps every body is drawn taking follow where the step really left it (render-only)
  stepGaitDresses(state, dt);
  stepNetBall(state, dt);
  updatePassLedger(state, ledgerPre);
  // v12.84.0 regains per man (the defensive core axis line of the report; read-only)
  updateCoreAxisLedger(state);
}

function stepPitchSimCore(state: PitchSimState, dt: number) {

  const effDt = dt * state.localPaceMult;
  state.simTime += effDt;
  // v12.85 the motion-library bodies play on their own clocks (render-only; play never reads them)
  stepMotionDress(state, effDt);
  // v12.85+ ... and the small gestures of the match (render-only; play never reads them)
  stepMotionEmotes(state);
  // v12.52 the man with the ball at his feet is the carrier in every steering call this step
  markBallCarrier(state);

  // Decay visual overlays, cooldowns, callouts, and gegenpress timers
  if (state.passArc) {
    state.passArc.ttl -= dt;
    if (state.passArc.ttl <= 0) state.passArc = null;
    else state.passArc.alpha = clamp((state.passArc.ttl / state.passArc.maxTtl) * 0.55, 0, 0.65);
  }
  if (state.impactRing) {
    state.impactRing.alpha = Math.max(0, state.impactRing.alpha - dt * 1.4);
    if (state.impactRing.alpha <= 0.01) state.impactRing = null;
  }
  if (state.goalRipple) {
    state.goalRipple.intensity = Math.max(0, state.goalRipple.intensity - dt * 0.85);
    if (state.goalRipple.intensity <= 0.01) state.goalRipple = null;
  }
  if (state.pitchFlashAlpha > 0) {
    state.pitchFlashAlpha = Math.max(0, state.pitchFlashAlpha - dt * 0.45);
  }
  if (state.activeCallout) {
    state.activeCallout.ttl -= dt;
    if (state.activeCallout.ttl <= 0) state.activeCallout = null;
  }
  if (state.broadcastBanner) {
    state.broadcastBanner.ttl -= dt;
    if (state.broadcastBanner.ttl <= 0) state.broadcastBanner = null;
  }
  if (state.cardFlash) {
    state.cardFlash.ttl -= dt;
    if (state.cardFlash.ttl <= 0) state.cardFlash = null;
  }
  if (state.foulSpotHighlight) {
    const fh = state.foulSpotHighlight;
    fh.ttl -= dt;
    // v12.50 the fouler throws his arms up at the call
    if (!fh.protested && fh.maxTtl - fh.ttl >= FOUL_PROTEST_AT_SEC) {
      fh.protested = true;
      const fouler = (fh.victimIsHome ? state.awayAgents : state.homeAgents)[fh.foulerIdx];
      if (fouler && fouler.slotIndex !== 0) setAgentPose(fouler, 'set_piece_signal_double', FOUL_PROTEST_SEC, 'none');
    }
    if (fh.ttl <= 0) state.foulSpotHighlight = null;
  }
  // v12.50 the referee runs his diagonal, to the foul, and signals (cosmetic, every step)
  stepReferee(state, dt);
  // v12.56 the final whistle has gone: play is over, the players ease off, any waiting card comes out
  if (state.addedTime?.finalWhistle) {
    stepFinalWhistleCalm(state, dt);
    return;
  }
  // v12.35 referee's whistle: play (and the match clock) is held for a breath, then goes on
  stepCardFoulAftermath(state, dt);
  if (state.whistlePauseTimer > 0) {
    // v12.37: one whistle never freezes play longer than MAX_WHISTLE_PAUSE_SEC, chained or not
    state.whistlePauseTimer = Math.min(state.whistlePauseTimer, MAX_WHISTLE_PAUSE_SEC);
    if (state.whistlePauseStreak + dt > MAX_WHISTLE_PAUSE_SEC) {
      state.whistlePauseTimer = 0;
    } else {
      state.whistlePauseStreak += dt;
      if (state.whistlePauseStreak > state.stats.maxWhistlePauseSec) {
        state.stats.maxWhistlePauseSec = state.whistlePauseStreak;
      }
      state.whistlePauseTimer = Math.max(0, state.whistlePauseTimer - dt);
      // The whistle beat counts toward the restart's total budget (MAX_RESTART_TOTAL_SEC from its start)
      if (state.restart) state.restart.elapsed = (state.restart.elapsed ?? 0) + dt;
      stepWhistleBeat(state, dt);
      return;
    }
  }
  state.whistlePauseStreak = 0;
  // v12.56 a card waiting for the ball to be dead is shown at the stoppage
  stepPendingBookings(state, dt);
  if (stepGoalKickoffCut(state, dt)) return;
  if (state.homeSkillTeamCooldown > 0) {
    state.homeSkillTeamCooldown = Math.max(0, state.homeSkillTeamCooldown - effDt);
  }
  if (state.awaySkillTeamCooldown > 0) {
    state.awaySkillTeamCooldown = Math.max(0, state.awaySkillTeamCooldown - effDt);
  }
  if (state.homeGegenpressTimer > 0) {
    state.homeGegenpressTimer = Math.max(0, state.homeGegenpressTimer - effDt);
  }
  if (state.throwInCooldown > 0) {
    state.throwInCooldown = Math.max(0, state.throwInCooldown - effDt);
  }
  if (state.cornerCooldown > 0) {
    state.cornerCooldown = Math.max(0, state.cornerCooldown - effDt);
  }
  if (state.freeKickCooldown > 0) {
    state.freeKickCooldown = Math.max(0, state.freeKickCooldown - effDt);
  }
  if (state.awayGegenpressTimer > 0) {
    state.awayGegenpressTimer = Math.max(0, state.awayGegenpressTimer - effDt);
  }
  if (
    state.oneTwoWall.active &&
    (state.simTime > state.oneTwoWall.expiresAt ||
      state.oneTwoWall.isHome !== state.possessionIsHome)
  ) {
    state.oneTwoWall.active = false;
  }
  state.runIndicators = [];

  // Advance match minute clock (gently paused while a Director highlight finishes right on its minute)
  // v12.48 ... and slowed while a due highlight is still held back by a restart / a booking / the
  // kick-off, so that it is still shown on its own minute
  const secPerMin = resolveSimSecondsPerMinute(state);
  const clockRate = state.director
    ? 0.08 / secPerMin
    : isDirectorCueOverdue(state, DIRECTOR_HELD_CLOCK_MAX_LATE_MINUTES)
      ? DIRECTOR_HELD_CLOCK_SHARE / secPerMin
      : // v12.58 the box being set for a corner / free kick is not open-play time
        isSetPieceFormationHolding(state.restart)
        ? SET_PIECE_FORMATION_CLOCK_SHARE / secPerMin
        : 1 / secPerMin;
  const playing = state.director;
  const holdAt =
    playing && !playing.live && playing.stage !== 'reveal'
      ? playing.event.minute + DIRECTOR_PLAYING_CLOCK_HOLD_MINUTES
      : Infinity;
  state.matchMinuteFloat = Math.max(
    state.matchMinuteFloat,
    Math.min(state.endMinute, holdAt, state.matchMinuteFloat + dt * clockRate),
  );
  // v12.56 the board, then the added minutes on the clock (matchMinuteFloat itself stops at endMinute)
  stepAddedTimeClock(state, dt * clockRate);

  // Periodically refresh live stamina AND late-game urgency doctrines every integer match minute
  const intMin = Math.floor(state.matchMinuteFloat);
  if (intMin > state.lastStaminaSyncMinute) {
    state.lastStaminaSyncMinute = intMin;
    refreshLiveUrgencyDoctrines(state);
    // v12.79 the minute's goals, saves and misses reach the players' confidence
    refreshPitchLiveMorale(state, intMin);
    refreshLiveConversion(state);
    // v12.60.0 the minute just played is run at the style / live focus in force now
    if (state.homeStyleLeg) {
      state.homeStyleLeg.sum += state.homeDoctrine.styleStaminaMult ?? 1;
      state.homeStyleLeg.minutes += 1;
    }
    if (state.awayStyleLeg) {
      state.awayStyleLeg.sum += state.awayDoctrine.styleStaminaMult ?? 1;
      state.awayStyleLeg.minutes += 1;
    }
    for (let i = 0; i < 11; i += 1) {
      state.homeAgents[i].staminaPct = computeAgentLiveStamina(
        state.homeAgents[i].profile,
        state.homeDoctrine,
        intMin,
        readAgentStyleLegMult(state, true, state.homeAgents[i].profile.enteredAtMinute),
      );
      state.awayAgents[i].staminaPct = computeAgentLiveStamina(
        state.awayAgents[i].profile,
        state.awayDoctrine,
        intMin,
        readAgentStyleLegMult(state, false, state.awayAgents[i].profile.enteredAtMinute),
      );
    }
  }

  // v12.42 VAR offside review: play is held on the frozen picture of the pass (the clock runs on)
  if ((state.varReviewCooldown ?? 0) > 0) {
    state.varReviewCooldown = Math.max(0, (state.varReviewCooldown ?? 0) - effDt);
  }
  if (state.varReview) {
    if (state.varReview.fromDirector) {
      state.varReview.timer += dt;
      if (state.varReview.timer >= VAR_VERDICT_AT_SEC) state.varReview.stage = 'verdict';
      if (!state.director || state.varReview.timer >= state.varReview.duration) state.varReview = null;
    } else if (stepOpenPlayVarReview(state, effDt)) {
      updateLiveMetrics(state, effDt, false);
      return;
    }
  }

  // Trigger upcoming matchEngine highlight smoothly ~1.25 minutes ahead
  // (an open-play restart in progress is finished first: Director and restarts never overlap)
  if ((state.kickoffCalmTimer ?? 0) > 0) {
    state.kickoffCalmTimer = Math.max(0, (state.kickoffCalmTimer ?? 0) - effDt);
  }
  // v12.48 the kick-off is played first; only a highlight that is already late may end the calm early
  const calmLeft = state.kickoffCalmTimer ?? 0;
  const kickoffCalm =
    calmLeft > 0 && (KICKOFF_CALM_SEC - calmLeft < KICKOFF_HARD_CALM_SEC || !isDirectorCueOverdue(state));
  if (
    !state.director &&
    !state.restart &&
    !state.cardFoul &&
    !state.varReview &&
    !state.kickoffPending &&
    !state.sceneCut &&
    !kickoffCalm
  ) {
    const upcoming = state.scheduledEvents.find(
      ({ key, event }) =>
        isDirectorRelevantEvent(state, key, event) &&
        state.matchMinuteFloat >=
          Math.max(state.startMinute + 0.35, event.minute - resolveCueLeadMinutes(state, event)),
    );
    if (upcoming) {
      activateDirectorCue(state, upcoming);
    }
  }

  // Update transition window & active pressing trigger timer
  if (state.setPieceFollowUpTimer > 0) {
    state.setPieceFollowUpTimer = Math.max(0, state.setPieceFollowUpTimer - effDt);
    if (state.setPieceFollowUpTimer === 0 || state.possessionIsHome !== state.setPieceFollowUpTeamIsHome) {
      state.setPieceFollowUpTimer = 0;
      state.setPieceFollowUpTeamIsHome = null;
    }
  }
  if (state.transitionTimer > 0) {
    state.transitionTimer = Math.max(0, state.transitionTimer - effDt);
    if (state.transitionTimer === 0) state.transitionTeamIsHome = null;
  }
  if (state.pressTriggerTimer > 0) {
    state.pressTriggerTimer = Math.max(0, state.pressTriggerTimer - effDt);
  }

  // Track open-play possession stall duration (only when stalling without progression or dwelling on the ball)
  if (!state.director && state.ball.ownerTeamIsHome !== null && state.ball.ownerIdx !== null) {
    if (state.stallPassCount >= 1 || state.carrierHoldTimer > 0.65) {
      state.possessionStallTime += effDt;
    }
    if (state.possessionStallTime >= 3.0 && state.pressTriggerTimer <= 0.1) {
      state.pressTriggerTimer = 2.0;
      state.stats.pressingTriggersFired += 1;
    }
  }

  // Update Third-Man Run timeout safety
  if (state.thirdMan) {
    state.thirdMan.timer += effDt;
    if (state.thirdMan.timer > 3.2 || state.thirdMan.teamIsHome !== state.possessionIsHome) {
      state.thirdMan = null;
    }
  }

  // v12.37 kick-off: both sides hold their staged shape until the taker has played the first pass
  if (stepKickoffPending(state, effDt)) {
    if (state.liveResolve) stepBallWon(state);
    stepBallPhysics(state, effDt, computeCarrierDecisionDelay);
    updateLiveMetrics(state, effDt, false);
    return;
  }

  // Step Director if active
  if (state.director) {
    stepDirectorCue(state, effDt);
  } else {
    stepOneOnOne(state, effDt);
  }

  // v12.85 the ball before this step's touches (the line guard reads what his body / boot changed)
  const lineProbe = captureLineGuardProbe(state);
  // Step active 1v1 skill move kinematics before ball physics
  if (state.activeSkillMove) {
    stepActiveSkillMove(state, effDt);
  }
  // v12.56 how the take-on went: the run goes on, the beaten man drags him down, or it is over
  resolveTakeOnBeatFoul(state);
  resolveTakeOnAftermath(state);
  stepDribbleChainDecay(state);

  // Step active 1v1 physical shoulder duel before ball physics
  if (state.activeDuel) {
    stepActivePhysicalDuel(state, effDt);
  }

  // Step Ball Physics (micro-substepped 2.5D Magnus + gravity + bounce + rondo cadence)
  stepBallPhysics(state, effDt, resolveReceptionWithFirstTime);
  // v12.85 his touch (knock-on, first touch, skill beat, shin bump) stays on the pitch
  applyCarrierLineGuard(state, lineProbe, effDt);
  const lineProbeTeam = captureLineGuardProbe(state);

  // v12.42 Law 11: the first touch after a pass by a player who stood offside when it was played
  if (applyOffsideWatch(state)) {
    updateLiveMetrics(state, effDt, false);
    return;
  }

  // v12.44 the receiver of a pass in flight reads his first touch (one-touch / dummy / flick / finish)
  stepTeamplayTimers(state, effDt);
  preScanFirstTimeAction(state, recordLiveShotEvent);
  stepDirectorSignatureTeamplay(state);

  stepMoveLedger(state);
  // v12.55 live-resolved match: touches are read as they happen; a ball in the net is a goal
  if (state.liveResolve) {
    observeLiveTouches(state);
    stepBallWon(state);
    stepLiveMoment(state);
    if (tryRegisterLiveGoal(state)) {
      updateLiveMetrics(state, effDt, false);
      return;
    }
    stepLiveChanceFlow(state);
  }

  // v12.32 open-play restarts: a ball that really crossed a line -> throw-in / goal kick / corner
  if (!state.director) {
    if (state.restart) {
      stepOpenPlayRestart(state, effDt, OPEN_PLAY_RESTART_HOOKS);
    } else {
      tryBeginOpenPlayRestart(state, isDirectorCueImminent(state));
    }
  }

  // Enforce penalty/6-yard box freeze guard & orphaned loose-ball resolver
  enforcePenaltyBoxFreezeGuard(state, effDt);

  // v12.47 a keeper with the ball in his hands holds, scans and distributes it (his own decision)
  const keeperDistributing = stepKeeperDistributionDecision(
    state,
    effDt,
    state.ball.ownerIdx === 0 && isDirectorCueImminent(state),
  );

  // Carrier decision timer, reactive press release & pressing turnover in open play
  if (!state.director && state.ball.ownerTeamIsHome !== null && state.ball.ownerIdx !== null) {
    // v12.33 guard: the team in possession is the team whose player has the ball
    if (state.possessionIsHome !== state.ball.ownerTeamIsHome) {
      state.possessionIsHome = state.ball.ownerTeamIsHome;
    }
    if (!state.activeDuel) {
      state.carrierHoldTimer += effDt;
    }

    const carrierIsHome = state.ball.ownerTeamIsHome;
    const carrier = (carrierIsHome ? state.homeAgents : state.awayAgents)[state.ball.ownerIdx];
    const defenders = carrierIsHome ? state.awayAgents : state.homeAgents;
    const atkDoc = carrierIsHome ? state.homeDoctrine : state.awayDoctrine;
    const defDoc = carrierIsHome ? state.awayDoctrine : state.homeDoctrine;

    let closestDef: PlayerAgentState | null = null;
    let closestDefDist = 999;
    for (let i = 1; i < defenders.length; i += 1) {
      const d = Math.hypot(defenders[i].x - carrier.x, defenders[i].y - carrier.y);
      if (d < closestDefDist) {
        closestDefDist = d;
        closestDef = defenders[i];
      }
    }

    const carrierDir = carrierIsHome ? 1 : -1;
    let frontBlocked = closestDefDist < 0.072;
    if (!frontBlocked) {
      for (let i = 1; i < defenders.length; i += 1) {
        const fwdDot = (defenders[i].x - carrier.x) * carrierDir;
        const latDist = Math.abs(defenders[i].y - carrier.y);
        if (fwdDot > 0.015 && fwdDot < 0.11 && latDist < 0.055) {
          frontBlocked = true;
          break;
        }
      }
    }

    if (
      !state.activeDuel &&
      !state.activeSkillMove &&
      carrier.slotIndex !== 0 &&
      state.carrierDecisionDelay < 2.5
    ) {
      const inBoxZone =
        getAttackDepth(carrierIsHome, carrier.x) >= 0.80 &&
        Math.abs(carrier.y - 0.5) < 0.25;
      const counterBreak =
        state.transitionTimer > 0 &&
        state.transitionTeamIsHome === carrierIsHome &&
        atkDoc.counterSprintUrgency >= COUNTER_BREAK_MIN_URGENCY;
      // v12.37 clear_danger: deep in the own half with a man on him he neither shields nor dribbles,
      // the decision (safe pass / clearance) is taken at once
      const clearDangerNow =
        getAttackDepth(carrierIsHome, carrier.x) <= CLEAR_DANGER_OWN_DEPTH &&
        closestDefDist < CLEAR_DANGER_PRESS_DIST;
      if (clearDangerNow) {
        if (carrier.carrierPhase !== 'carry_space') carrier.carrierPhase = 'draw_and_release';
        if (state.carrierHoldTimer >= 0.12 && !state.laPausaActive) {
          state.carrierDecisionDelay = Math.min(state.carrierDecisionDelay, state.carrierHoldTimer);
        }
      } else if (carrier.carrierPhase === 'carry_space') {
        if (frontBlocked) {
          if (
            closestDefDist < 0.085 &&
            getAttackDepth(carrierIsHome, carrier.x) >= 0.48 &&
            nextSimRng(state) <
              0.42 * resolveFrontBlockedTakeOnWill(carrier.profile) * resolveIndividualLicense(carrier.profile, atkDoc)
          ) {
            carrier.carrierPhase = 'engage_1v1';
            selectAndTrySkillMove({
              state,
              carrier,
              defenders,
              atkDoctrine: atkDoc,
              stallPressure: clamp(state.stallPassCount * 0.2, 0, 1),
            });
          } else if (counterBreak && closestDefDist >= 0.048) {
            // v12.42 a counter-minded side breaking on the turnover does not stop to shield:
            // he lets it go (or carries on) at once
            carrier.carrierPhase = 'draw_and_release';
            state.carrierDecisionDelay = Math.min(
              state.carrierDecisionDelay,
              state.carrierHoldTimer + COUNTER_BREAK_RELEASE_SEC,
            );
          } else if (
            closestDef &&
            state.carrierHoldTimer >= 0.08 &&
            (isCarrierPressEscaping(state, carrier) || tryCarrierPressEscape(state, carrier, closestDef))
          ) {
            // v12.59 a good carrier turns out of the press (or lets the charge go by) instead of shielding
          } else if (
            !inBoxZone &&
            state.carrierHoldTimer >= 0.12 &&
            (closestDefDist < 0.048 ||
              (atkDoc.buildUpPatience < 0.72 && nextSimRng(state) < 0.65) ||
              nextSimRng(state) < 0.48)
          ) {
            carrier.carrierPhase = 'check_and_shield';
            carrier.carrierShieldTimer = 0;
            carrier.carrierShieldTargetDur = 0.45 + nextSimRng(state) * 0.38;
            state.carrierDecisionDelay = Math.max(
              state.carrierDecisionDelay,
              state.carrierHoldTimer + carrier.carrierShieldTargetDur,
            );
          }
        }
      } else if (carrier.carrierPhase === 'check_and_shield') {
        carrier.carrierShieldTimer += effDt;
        carrier.targetX = carrier.x;
        carrier.targetY = carrier.y;
        // v12.42 a crowd is closing on him: he lays it off before it becomes a scrum
        const crowded =
          carrier.carrierShieldTimer >= SHIELD_CROWD_MIN_SEC &&
          countBallZoneCrowd(state, carrier) >= SHIELD_CROWD_RELEASE_COUNT;
        if (
          carrier.carrierShieldTimer >= carrier.carrierShieldTargetDur ||
          !frontBlocked ||
          crowded
        ) {
          carrier.carrierPhase = 'draw_and_release';
          state.carrierDecisionDelay = Math.min(
            state.carrierDecisionDelay,
            state.carrierHoldTimer + 0.08,
          );
        }
      } else if (carrier.carrierPhase === 'engage_1v1' && !frontBlocked) {
        carrier.carrierPhase = 'carry_space';
      }
    }

    const activePressBoost =
      (state.pressTriggerTimer > 0 ? 0.28 : 0) +
      Math.max(0, state.stallPassCount - 1) * 0.14;
    const tackleReach = state.pressTriggerTimer > 0 ? 0.045 : 0.044;

    if (
      !state.activeDuel &&
      !state.activeSkillMove &&
      closestDef &&
      closestDefDist < tackleReach &&
      carrier.slotIndex !== 0 &&
      carrier.touchCooldown <= 0 &&
      closestDef.touchCooldown <= 0 &&
      state.carrierHoldTimer > 0.24 &&
      (!state.laPausaActive || closestDefDist < 0.032) &&
      // v12.76 the dink is over the leg: no ground tackle on a ball he has just lifted past it
      !(carrier.spriteAction === 'escape_chip_over_tackle' && carrier.spriteActionLockTimer > 0)
    ) {
      const targetPoss = carrierIsHome
        ? state.targetHomePossession / 100
        : 1 - state.targetHomePossession / 100;
      // v12.33: phy + def vs phy + dri, minus tired legs, plus the pace each arrives with
      const toCarX = carrier.x - closestDef.x;
      const toCarY = carrier.y - closestDef.y;
      const toCarD = Math.max(1e-5, Math.hypot(toCarX, toCarY));
      const defArrival = Math.max(0, (closestDef.vx * toCarX + closestDef.vy * toCarY) / toCarD);
      const defSkill = resolveGroundDuelStrength(closestDef, 'tackler', defArrival);
      const atkSkill = resolveGroundDuelStrength(
        carrier,
        'carrier',
        Math.hypot(carrier.vx, carrier.vy),
      );
      let rolePressDelta = 0;
      if (carrier.profile.assignedRole || carrier.profile.isFocalPoint) {
        if (carrier.profile.roleMatchupEdge < 0) {
          rolePressDelta += Math.abs(carrier.profile.roleMatchupEdge) * 0.36;
        } else if (carrier.profile.roleMatchupEdge > 0) {
          rolePressDelta -= carrier.profile.roleMatchupEdge * 0.16;
        }
        if (carrier.profile.roleSuitability < 0.68) {
          rolePressDelta += (0.68 - carrier.profile.roleSuitability) * 0.65;
        }
      }
      const stealRate = clamp(
        0.55 +
          (defSkill - atkSkill) * 0.015 +
          defDoc.zonePressEdge * 0.25 +
          defDoc.attackUrgency * 0.25 +
          activePressBoost +
          // v12.42 a gegenpressing side in its counter-press window wins it back sooner
          (isGegenpressHunting(state, !carrierIsHome) ? GEGENPRESS_STEAL_BONUS : 0) +
          rolePressDelta -
          atkDoc.composure * 0.22 +
          (0.55 - targetPoss) * 0.45,
        0.15,
        2.15,
      );
      const defWinProb = clamp(
        0.42 +
          (defSkill - atkSkill) * 0.014 +
          activePressBoost * 0.35 +
          rolePressDelta -
          atkDoc.composure * 0.12,
        0.25,
        0.72,
      );
      const baseDuelRate = stealRate / Math.max(0.35, defWinProb);
      const composureDamp =
        carrier.profile.carrierHoldMult > 1.05 && carrier.profile.roleMatchupEdge >= 0
          ? 0.72
          : 1.0;
      const oppGegenpressActive = carrierIsHome
        ? state.awayGegenpressTimer > 0
        : state.homeGegenpressTimer > 0;
      const calmDuelDamp =
        closestDefDist >= 0.036 &&
        !oppGegenpressActive &&
        carrier.carrierPhase !== 'engage_1v1' &&
        state.carrierHoldTimer <= 1.15
          ? 0.42
          : 1.0;
      const duelProbPerSec =
        (closestDefDist < 0.030
          ? clamp(baseDuelRate * 1.35 + 0.55, 1.45, 3.2)
          : clamp(baseDuelRate * 0.65, 0.35, 1.55)) *
        composureDamp *
        calmDuelDamp;
      if (!closestDef.sentOff && nextSimRng(state) < duelProbPerSec * effDt) {
        const carrierWins = nextSimRng(state) >= defWinProb;
        const duelDuration = 0.22 + nextSimRng(state) * 0.16; // 0.22..0.38s
        // v12.48 where the challenge comes from, measured on the carrier's running line
        const carrierPace = Math.hypot(carrier.vx, carrier.vy);
        const runX = carrierPace > 0.02 ? carrier.vx / carrierPace : carrierIsHome ? 1 : -1;
        const runY = carrierPace > 0.02 ? carrier.vy / carrierPace : 0;
        const relX = closestDef.x - carrier.x;
        const relY = closestDef.y - carrier.y;
        const relD = Math.max(1e-5, Math.hypot(relX, relY));
        const along = (relX * runX + relY * runY) / relD;
        // v12.54 a duel at a run stays a run: the stronger man keeps more of the pace (78-90 %)
        const carrierPaceM = Math.hypot(carrier.vx * PITCH_LENGTH_M, carrier.vy * PITCH_WIDTH_M);
        const jostle = carrierPaceM >= DUEL_JOSTLE_MIN_MS;
        const phyEdge = clamp(
          (carrier.profile.attrs.phy - closestDef.profile.attrs.phy + DUEL_JOSTLE_PHY_SPAN * 0.5) / DUEL_JOSTLE_PHY_SPAN,
          0,
          1,
        );
        state.activeDuel = {
          carrierIsHome,
          carrierIdx: carrier.slotIndex,
          defenderIdx: closestDef.slotIndex,
          timer: 0,
          duration: duelDuration,
          carrierWins,
          sparkCooldown: 0,
          fromBehind: clamp(-along * 1.25 + 0.15, 0, 1),
          carrierPace,
          jostle,
          jostleVx: carrier.vx,
          jostleVy: carrier.vy,
          jostleKeep: DUEL_JOSTLE_KEEP_MIN + (DUEL_JOSTLE_KEEP_MAX - DUEL_JOSTLE_KEEP_MIN) * phyEdge,
        };
        state.stats.physicalDuels += 1;
        if (jostle) state.stats.jostleDuels = (state.stats.jostleDuels ?? 0) + 1;
        state.laPausaActive = false;
        const duelPose = jostle ? 'jostle_sprint' : 'duel_clash';
        setAgentPose(carrier, duelPose, duelDuration + 0.05, 'duel_spark');
        setAgentPose(closestDef, duelPose, duelDuration + 0.05, 'duel_spark');
        state.tacticalLabel = '1대1 경합';
        state.tacticalLabelTeamIsHome = carrierIsHome;
      }
    }

    // Reactive early press-release ONLY when not shielding, not forced-frozen, and tightly pressured
    const reactivePressRelease =
      carrier.carrierPhase !== 'check_and_shield' &&
      !state.activeDuel &&
      !state.activeSkillMove &&
      !state.laPausaActive &&
      state.carrierDecisionDelay < 2.5 &&
      closestDefDist < 0.042 &&
      state.carrierHoldTimer >= 0.42 &&
      carrier.profile.carrierHoldMult <= 1.05 &&
      carrier.slotIndex !== 0;

    // v12.37: a decision is only played with the ball really at his feet (a ball that rolled out of
    // his stride is fetched first), so no forced / early release can ever be a kick from a distance
    // v12.52 at his feet means within the swing of his leg (m), not 4.7 m away
    const carrierOnBall = bodyGapM(carrier, state.ball.x, state.ball.y) <= CARRIER_STRIKE_REACH_M;
    // v12.85 a run that is about to reach a line: he decides before it, not on it
    if (!state.activeDuel && !keeperDistributing) pullCarrierDecisionBeforeLine(state, carrier);
    if (
      !state.activeDuel &&
      !state.activeSkillMove &&
      carrierOnBall &&
      !keeperDistributing &&
      (state.carrierHoldTimer >= state.carrierDecisionDelay || reactivePressRelease)
    ) {
      executeCarrierUtilityDecision(state, recordLiveShotEvent);
      // v12.85 the body of what he just chose (render-only: the decision and his pose are unchanged)
      dressCarrierDecision(state, carrier);
    }
  }

  // ── Update all 22 Player Agents via 5-Layer Tactical Steering + Cached Formations ──
  const shotShare =
    (state.homeShotsTarget + 1.5) /
    Math.max(3, state.homeShotsTarget + state.awayShotsTarget + 3);
  const xgShare =
    (state.homeXgTarget + 0.3) /
    Math.max(0.6, state.homeXgTarget + state.awayXgTarget + 0.6);
  const territorialHome =
    (state.targetHomePossession / 100) * 0.52 + shotShare * 0.24 + xgShare * 0.24;
  const territorialShiftX = (territorialHome - 0.5) * 0.24;

  // v12.44 a balanced side shifts gear against the opponent's defensive height (high press / low block)
  if (updateTacticalGrammarGears(state, effDt)) refreshLiveUrgencyDoctrines(state);

  // v12.46 each side's memory of where the opponents have been standing (who jumped out to press)
  updateOpponentShapeMemory(state, effDt);

  // v12.56 a ball going past beside a man: he reacts sideways (shuffle / hop / side lunge)
  stepLateralBallReactions(state, effDt);

  updateTeamAgentsTactical({
    state,
    isHome: true,
    effDt,
    territorialShiftX,
  });
  updateTeamAgentsTactical({
    state,
    isHome: false,
    effDt,
    territorialShiftX,
  });

  // v12.76 footing in the chase: a fresh wrong-footing's roll for the feet, shoulder bumps in a race
  stepDefenderFooting(state, effDt);

  // v12.44 a box finish struck just now: dink over an advancing keeper / far-post slide (pose only)
  stepFinishSignature(state);

  // v12.37 long goal kick: target man and centre-back meet the ball in the air
  stepLongKickAerialDuel(state, effDt);
  stepSetPieceFlickOn(state, effDt);

  // v12.42 a touch taken in the team update (loose-ball pick-up, run onto a pass) is judged this tick
  applyOffsideWatch(state);
  // v12.85 a touch made in the team update (a pick-up, an escape touch) is kept on the pitch too
  applyCarrierLineGuard(state, lineProbeTeam, 0);

  // v12.37 global anti-stall: a dead ball or 22 statues never last
  stepLiveAntiStall(state, effDt);

  // v12.58 a committed live foul goes in: whistled on contact only
  stepPendingLiveFoul(state, effDt);

  // v12.35 bookings of the match record are played out on the pitch at their minute
  tryBeginCardFoul(state);
  stepCardFoulCut(state, effDt);

  // Sync live 2D possession / shots / SOT / saves / xG with pitch state
  updateLiveMetrics(state, effDt, false);

  // v12.46 tactical-mastery telemetry (reads the pitch, draws no RNG, moves nobody)
  observePressEscape(state, effDt);
  observeBuildup(state);
  observePressingSystems(state);

  // Check half completion (only when no active Director highlight is still playing)
  if (state.matchMinuteFloat >= state.endMinute && !state.director) {
    // Make sure any remaining event right at endMinute was handled
    const remainingHighlight = state.scheduledEvents.find(
      ({ key, event }) =>
        !state.handledEventKeys.has(key) &&
        (event.type === 'goal' ||
          event.type === 'save' ||
          event.type === 'chance' ||
          event.type === 'var_offside') &&
        event.minute >= state.startMinute &&
        event.minute <= state.endMinute,
    );
    if (remainingHighlight) {
      activateDirectorCue(state, remainingHighlight);
    } else {
      // v12.56 added time, then the final whistle on a break in play
      stepHalfEndFlow(state, effDt);
    }
  }
}

// ============================================================================
// v12.56 added time and the final whistle
// ============================================================================

/** v12.56 real-time stoppage each event costs (s): the board adds it up (Law 7). */
export const ADDED_TIME_GOAL_SEC = 50;
export const ADDED_TIME_CARD_SEC = 30;
export const ADDED_TIME_FOUL_SEC = 12;
export const ADDED_TIME_VAR_SEC = 70;
export const ADDED_TIME_SUB_SEC = 30;
export const ADDED_TIME_PENALTY_SEC = 60;
/** v12.56 time lost to the ordinary restarts of a half (throw-ins, goal kicks) the board starts from (min). */
export const ADDED_TIME_BASE_MINUTES: Readonly<Record<'first' | 'second' | 'extra', number>> = {
  first: 0.6,
  second: 1.6,
  extra: 0.3,
};
/** v12.56 the board shows at least / at most (min). */
export const ADDED_TIME_MIN_MINUTES: Readonly<Record<'first' | 'second' | 'extra', number>> = { first: 1, second: 2, extra: 0 };
export const ADDED_TIME_MAX_MINUTES: Readonly<Record<'first' | 'second' | 'extra', number>> = { first: 6, second: 9, extra: 3 };
/** v12.56 the board goes up this many match minutes before the half's regular end. */
export const ADDED_TIME_BOARD_LEAD_MINUTES = 0.6;
/** v12.56 the clock may run on past the board this far while the referee waits for a break (min). */
export const ADDED_TIME_OVERRUN_MAX_MINUTES = 2;
/** v12.56 once the time is up the referee waits at most this long for the break (sim s) ... */
export const ADDED_TIME_WAIT_CAP_SEC = 12;
/** ... an attack still in the final third past this attack depth keeps the half going. */
export const ADDED_TIME_DANGER_DEPTH = 0.62;
/** v12.56 the final whistle beat (sim s): play eases off, the referee signals, any waiting card is shown. */
export const FINAL_WHISTLE_SEC = 1.3;
/** v12.56 ... and never longer than this, waiting cards included. */
export const FINAL_WHISTLE_MAX_SEC = 6;
/** v12.56 a half joined this close to its end (min) has no added time (it ends at its last minute). */
export const ADDED_TIME_MIN_SPAN_MINUTES = 3;

export function createAddedTimeState(): PitchAddedTimeState {
  return {
    announced: 0,
    stoppageSec: 0,
    playedMinutes: 0,
    boardShown: false,
    waitingForBreak: false,
    waitSec: 0,
    finalWhistle: false,
    finalWhistleSec: 0,
  };
}

function addedTimeOf(state: PitchSimState): PitchAddedTimeState {
  return (state.addedTime ??= createAddedTimeState());
}

function addedTimeHalfKind(state: Pick<PitchSimState, 'endMinute'>): 'first' | 'second' | 'extra' {
  if (state.endMinute <= 45) return 'first';
  if (state.endMinute <= 90) return 'second';
  return 'extra';
}

/** v12.56 the minute of added time it is now (0 = regular time). */
export function resolveAddedMinuteNow(state: PitchSimState): number {
  const at = state.addedTime;
  if (!at || at.playedMinutes <= 0) return 0;
  return Math.max(1, Math.ceil(at.playedMinutes - 1e-6));
}

/**
 * v12.56 the stoppage the half has had, from what happened in it: goals, bookings, fouls, VAR checks,
 * changes and penalties (the pitch's own events in a live-resolved half, the record's otherwise).
 */
export function resolveHalfStoppageSec(state: PitchSimState): number {
  let goals = 0;
  let cards = 0;
  let vars = 0;
  let subs = 0;
  const inHalf = (m: number) => m >= state.startMinute && m <= state.endMinute;
  for (const { event } of state.scheduledEvents) {
    if (!inHalf(event.minute)) continue;
    if (event.type === 'sub') subs += 1;
    if (state.liveResolve) continue;
    if (event.type === 'goal') goals += 1;
    else if (event.type === 'yellow' || event.type === 'red') cards += 1;
    else if (event.type === 'var_offside') vars += 1;
  }
  if (state.liveResolve) {
    for (const { event } of state.liveEvents) {
      if (event.type === 'goal') goals += 1;
      else if (event.type === 'yellow' || event.type === 'red') cards += 1;
    }
  }
  const disc = state.discipline;
  const fouls = disc ? disc.teamFoulsHome + disc.teamFoulsAway : 0;
  vars += state.stats.offsideVarReviews ?? 0;
  const pens = state.stats.livePenalties ?? 0;
  return (
    goals * ADDED_TIME_GOAL_SEC +
    cards * ADDED_TIME_CARD_SEC +
    fouls * ADDED_TIME_FOUL_SEC +
    vars * ADDED_TIME_VAR_SEC +
    subs * ADDED_TIME_SUB_SEC +
    pens * ADDED_TIME_PENALTY_SEC
  );
}

/** v12.56 whole minutes on the fourth official's board for that stoppage. */
export function resolveAnnouncedAddedMinutes(kind: 'first' | 'second' | 'extra', stoppageSec: number): number {
  const raw = ADDED_TIME_BASE_MINUTES[kind] + Math.max(0, stoppageSec) / 60;
  return Math.max(ADDED_TIME_MIN_MINUTES[kind], Math.min(ADDED_TIME_MAX_MINUTES[kind], Math.round(raw)));
}

function hasAddedTime(state: PitchSimState): boolean {
  return state.endMinute - state.startMinute >= ADDED_TIME_MIN_SPAN_MINUTES;
}

/** v12.56 the half's end as it now stands: its last minute plus what is left on the board. */
export function resolveEffectiveHalfEndMinute(state: PitchSimState): number {
  const at = state.addedTime;
  if (!at || !hasAddedTime(state)) return state.endMinute;
  const board = at.boardShown ? at.announced : 0;
  return state.endMinute + Math.max(0, board - at.playedMinutes);
}

/** v12.56 the board goes up just before the regular end; past it the added minutes run on the clock. */
function stepAddedTimeClock(state: PitchSimState, minutesThisTick: number): void {
  if (!hasAddedTime(state)) return;
  const at = addedTimeOf(state);
  if (!at.boardShown && state.matchMinuteFloat >= state.endMinute - ADDED_TIME_BOARD_LEAD_MINUTES) {
    at.boardShown = true;
    at.stoppageSec = resolveHalfStoppageSec(state);
    at.announced = resolveAnnouncedAddedMinutes(addedTimeHalfKind(state), at.stoppageSec);
    state.stats.addedMinutesAnnounced = at.announced;
    if (at.announced > 0 && !state.broadcastBanner && !state.director) {
      showBroadcastBanner(state, 'added_time', state.possessionIsHome, { subtitle: `+${at.announced}분`, whistle: false });
    }
  }
  if (state.matchMinuteFloat >= state.endMinute && at.boardShown && !at.finalWhistle) {
    at.playedMinutes = Math.min(at.announced + ADDED_TIME_OVERRUN_MAX_MINUTES, at.playedMinutes + minutesThisTick);
  }
}

/**
 * v12.56 time is up, but the half is not ended in the middle of an attack: a shot on its way, a move
 * in the final third, a corner / a free kick into the box / a penalty still to come all keep it going.
 */
export function resolveFinalWhistleBreak(state: PitchSimState): 'dead_ball' | 'attack_broken' | null {
  if (state.director || state.liveMoment || state.varReview || state.cardFoul || state.whistlePauseTimer > 0) return null;
  // v12.59 never over a card still being held up (a booking shown at the last dead ball keeps its ribbon)
  if (isCardBeingShown(state)) return null;
  if (state.openPlayShot && !state.openPlayShot.resolved) return null;
  const b = state.ball;
  if (b.flightType === 'shot') return null;
  const r = state.restart;
  if (r) {
    if (r.kind === 'corner_kick') return null;
    if (r.kind === 'free_kick' && r.fkDelivery === 'box') return null;
    return 'dead_ball';
  }
  if (state.kickoffPending || state.sceneCut) return 'dead_ball';
  if (state.activeSkillMove || state.activeDuel) return null;
  const side = b.ownerIdx !== null && b.ownerTeamIsHome !== null ? b.ownerTeamIsHome : b.lastTouchTeamIsHome;
  if (side === null || side === undefined) return 'attack_broken';
  return getAttackDepth(side, b.x) < ADDED_TIME_DANGER_DEPTH ? 'attack_broken' : null;
}

function blowFinalWhistle(state: PitchSimState, reason: NonNullable<PitchAddedTimeState['endReason']>): void {
  const at = addedTimeOf(state);
  at.finalWhistle = true;
  at.finalWhistleSec = 0;
  at.endReason = reason;
  at.waitingForBreak = false;
  state.stats.addedTimeWaitSec = at.waitSec;
  const added = resolveAddedMinuteNow(state);
  showBroadcastBanner(state, 'final_whistle', state.possessionIsHome, {
    subtitle: added > 0 ? `${state.endMinute}+${added}'` : `${state.endMinute}'`,
    whistle: false,
  });
  // any booking still due is shown now, with the ball dead
  flushDueBookings(state);
  if (state.referee) {
    state.referee.signalTimer = Math.max(state.referee.signalTimer, FINAL_WHISTLE_SEC);
    state.referee.signalKey = `final:${state.half}:${state.endMinute}`;
    state.referee.spriteAction = 'call_for_ball';
    state.referee.spriteAnimTimer = 0;
  }
}

/** v13.0 how fast a ball left ahead of its carrier is gathered once the whistle has gone (m/s, on top of his walk). */
const FINAL_WHISTLE_GATHER_MS = 7;

/** v12.56 after the final whistle: nobody plays on, everybody eases down to a walk and the cards come out. */
function stepFinalWhistleCalm(state: PitchSimState, dt: number): void {
  const at = addedTimeOf(state);
  at.finalWhistleSec += dt;
  const b = state.ball;
  if (b.ownerIdx === null) {
    const k = Math.exp(-2.4 * dt);
    b.vx *= k;
    b.vy *= k;
    b.x = clamp(b.x + b.vx * dt, -0.02, 1.02);
    b.y = clamp(b.y + b.vy * dt, -0.02, 1.02);
    if (b.z > 0) {
      b.vz -= 2.2 * dt;
      b.z = Math.max(0, b.z + b.vz * dt);
      if (b.z === 0) b.vz = 0;
    }
  }
  for (const isHome of [true, false]) {
    const agents = isHome ? state.homeAgents : state.awayAgents;
    const doctrine = isHome ? state.homeDoctrine : state.awayDoctrine;
    for (const a of agents) {
      if (a.sentOff) continue;
      if (a.spriteActionLockTimer > 0) a.spriteActionLockTimer = Math.max(0, a.spriteActionLockTimer - dt);
      // a few easy steps on toward where they were going, slowing to a walk
      applyAgentSteering({
        agent: a,
        targetX: clamp(a.x + a.vx * 0.5, 0.03, 0.97),
        targetY: clamp(a.y + a.vy * 0.5, 0.04, 0.96),
        sprintDemand: 0.12,
        teammates: agents,
        doctrine,
        dt,
      });
    }
  }
  if (b.ownerIdx !== null && b.ownerTeamIsHome !== null) {
    const owner = (b.ownerTeamIsHome ? state.homeAgents : state.awayAgents)[b.ownerIdx];
    if (owner) {
      // v13.0 he brings it under his foot as he slows (it used to jump there, up to 3 m, on the whistle)
      const toX = owner.x + Math.cos(owner.heading) * 0.006 - b.x;
      const toY = owner.y + Math.sin(owner.heading) * 0.006 - b.y;
      const gapM = meterDist(toX, toY);
      const paceMs = Math.hypot(owner.vx * PITCH_LENGTH_M, owner.vy * PITCH_WIDTH_M) + Math.min(FINAL_WHISTLE_GATHER_MS, gapM * 6);
      const k = gapM > 1e-6 ? Math.min(1, (paceMs * dt) / gapM) : 1;
      b.x += toX * k;
      b.y += toY * k;
      b.vx = owner.vx;
      b.vy = owner.vy;
      if (b.z > 0 && !owner.gkBallInHands) b.z = Math.max(0, b.z - 2.2 * dt);
    }
  }
  stepPendingBookings(state, dt);
  const cardsDone = (state.pendingBookings?.length ?? 0) === 0 && !(state.cardFlash && state.cardFlash.ttl > 0.4);
  if ((at.finalWhistleSec >= FINAL_WHISTLE_SEC && cardsDone) || at.finalWhistleSec >= FINAL_WHISTLE_MAX_SEC) {
    updateLiveMetrics(state, 0, true);
    state.completed = true;
  }
}

/**
 * v12.56 the half's end once its regular time is up: the added minutes are played, then the referee
 * waits for the ball to go dead or the attack to break (never mid-shot, never with a corner to come)
 * and blows; a half without added time (joined at its last minutes) ends at once as before.
 */
function stepHalfEndFlow(state: PitchSimState, dt: number): void {
  if (!hasAddedTime(state)) {
    flushDueBookings(state);
    // a booking that was due is still shown (the ribbon alone at the very end of a short half)
    for (const b of state.pendingBookings ?? []) showPendingBooking(state, b);
    if (state.pendingBookings) state.pendingBookings.length = 0;
    updateLiveMetrics(state, 0, true);
    state.completed = true;
    return;
  }
  const at = addedTimeOf(state);
  if (at.finalWhistle) return;
  if (!at.boardShown || at.playedMinutes < at.announced) return;
  at.waitingForBreak = true;
  at.waitSec += dt;
  const reason = resolveFinalWhistleBreak(state);
  if (reason) {
    blowFinalWhistle(state, reason);
    return;
  }
  // the referee's patience: past the cap he blows as soon as no shot is on its way
  const shotOn = (state.openPlayShot && !state.openPlayShot.resolved) || state.ball.flightType === 'shot';
  if (at.waitSec >= ADDED_TIME_WAIT_CAP_SEC && !shotOn && !state.director && !isCardBeingShown(state)) {
    blowFinalWhistle(state, 'cap');
  }
}

/**
 * Helper to detect championship final match theme from competition metadata.
 */
export function resolvePitchFinalTheme(params: {
  competition?: 'league' | 'cup' | 'ucl';
  competitionLabel?: string;
  explicitFinal?: boolean;
}): 'none' | 'cup_final' | 'ucl_final' {
  const { competition, competitionLabel = '', explicitFinal = false } = params;
  const labelIsFinal =
    competitionLabel.includes('결승') && !competitionLabel.includes('준결승');
  const isFinal = explicitFinal || labelIsFinal;
  if (!isFinal) return 'none';
  if (competition === 'ucl' || competitionLabel.toUpperCase().includes('UCL') || competitionLabel.includes('챔피언스')) {
    return 'ucl_final';
  }
  return 'cup_final';
}
