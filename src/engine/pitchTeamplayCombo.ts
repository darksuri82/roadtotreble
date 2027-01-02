/**
 * v12.44.0 first-time team play.
 *
 * While a pass is in the air the receiver looks up (`preScanFirstTimeAction`, once the ball is 45% of
 * the way to him) and decides what his first touch will be. When the read is good enough - his IQ and
 * passing (his shooting for a finish), his understanding with the passer, the team's chemistry, the
 * side's style and an EPV that beats stopping the ball - he never traps it (`executeFirstTimeTouch`):
 *
 *   one_touch        wall / triangle / third-man ball, strung 2-4 in a row
 *   backheel_pass    to the man arriving behind him
 *   first_time_flick a scooped lob over the line for an onside runner (arc 0.28-0.46)
 *   dummy_leave      he lets it run (no touch) to the team-mate behind him; his marker is wrong-footed
 *   knockdown_header a dropping ball met in the air and nodded down to a team-mate who volleys it
 *   chip_dink        dinked over a keeper off his line
 *   diving_tap_in    a fast low cross / cut-back met at the far post
 *   first_time_volley a dropping ball struck in the air at goal
 *   chest_layoff_drop  v12.54 a dropping ball chested down to a team-mate arriving (lay-off)
 *   scoop_chip_through v12.54 scooped over the man standing in the lane into a runner's path
 *   outside_boot_through v12.54 across the body with the outside of the boot into a runner's path
 *   no_look_disguise_pass v12.54 the one-touch ball played away from where he is looking
 *
 * v12.54 every option he sees competes on its EPV gain over stopping the ball (a finish first);
 * the v12.44 fixed order of daring is gone.
 *
 * Every touch goes through `launchBallFlight` (touch ledger + offside snapshot) or the open-play shot,
 * except the dummy, which does not touch the ball at all (the original pass and its offside picture
 * carry on). Rolls are deterministic hashes (no match RNG drawn here), so 1x / 2x / 4x stay identical.
 * Open-play shots never score: the Director's fixed scores are untouched.
 */
import type {
  BallFlightType,
  PitchSimState,
  PlayerAgentState,
  SimVec2,
  TeamTacticalDoctrine,
} from './pitchSimTypes';
import {
  clamp,
  getAttackDepth,
  isZeroAngleShotSpot,
  launchBallFlight,
  lerp,
  PASS_ERROR_MAX,
  pointToSegmentDistance,
  resolvePassErrorDraw,
  resolvePassExecutionError,
  predictFlightPoint,
  resolveSpecialStrikePose,
  setAgentPose,
  SUBSTEP_DT,
  triggerPitchCallout,
} from './pitchSkillBallPhysics';
import { computeOffsideLineX, hashUnit, isInOffsidePosition } from './pitchOffsideEngine';
import { meterDist, meterSpeed, rollSpeedAtDistance, rollStopDistance, rollTimeToDistance } from './pitchBallRoll';
import {
  evaluatePassLaneSafety,
  evaluatePassPathInterception,
  evaluateSpotClearance,
  launchOpenPlayShotOnGoal,
  MIN_OPEN_PLAY_SHOT_DEPTH,
  recordProgressivePassXt,
} from './pitchTacticalAiEngine';
import type { RecordLiveShotFn } from './pitchTacticalAiEngine';
import {
  evaluateHoldEpv,
  evaluatePassEpv,
  resolveAgentDecisionSockets,
  resolveCarrierPressure01,
} from './pitchEpvDecision';
import { readDefensiveHeight, readTeamGear, resolveTacticIdentityProfile } from './pitchTacticalGrammar';
import {
  DIAG45_HIGH_LINE,
  getPressEscapeStats,
  notePressEscapePass,
  readPendingEscapeHint,
  resolveEscapeReadChance,
  resolveEscapeReadSkill,
  resolveOpenBodyReception,
} from './pitchPressEscapeEngine';
import type { PressEscapePrinciple } from './pitchPressEscapeEngine';
import type { FirstTimeAccent } from './pitchTacticalGrammar';
import { resolveAgentFootballIq } from './pitchTacticalParams';
import { beginLiveMoment, estimateLiveShotXg } from './pitchLiveResolve';
import { isCombination, readMove } from './pitchMoveLedger';

export const FIRST_TIME_KINDS = [
  'one_touch',
  'backheel_pass',
  'first_time_flick',
  'dummy_leave',
  'knockdown_header',
  'chip_dink',
  'diving_tap_in',
  'first_time_volley',
  // v12.58 a cross met at head height and powered at goal
  'first_time_header',
  // v12.54 emergent micro-combinations
  'chest_layoff_drop',
  'scoop_chip_through',
  'outside_boot_through',
  'no_look_disguise_pass',
] as const;
export type FirstTimeKind = (typeof FIRST_TIME_KINDS)[number];

/** Where (and when, on the flight clock) the receiver meets a dropping ball in the air. */
export interface AerialMeet {
  x: number;
  y: number;
  z: number;
  t: number;
}

export interface FirstTimePlan {
  isHome: boolean;
  receiverIdx: number;
  kind: FirstTimeKind;
  /** Team-mate the ball goes on to (-1 for a finish) */
  targetIdx: number;
  /** ball.touchSeq of the pass being received */
  flightSeq: number;
  /** EPV gain over stopping the ball (the read that made him do it) */
  epvGain: number;
  /** Header / volley: the point of the descending flight he meets it at (null: at his feet) */
  meet: AerialMeet | null;
  /**
   * v12.46 a one-touch ball that escapes the press (the relay to the third man, the half-turn into the
   * pocket, the 45-degree supporter's direct ball in behind): its principle and its ball.
   */
  escape?: FirstTimeEscape | null;
}

/** v12.46 the ball of a press-escape first-time touch. */
export interface FirstTimeEscape {
  principle: PressEscapePrinciple;
  flightType: BallFlightType;
  maxArcZ?: number;
  speed: number;
  leadSec: number;
  /** A new relay starts with this touch (the half-turn); false: it completes one already under way. */
  starts: boolean;
}

export interface TeamplayChain {
  isHome: boolean;
  /** One-touch passes in a row */
  length: number;
  /** Who played the last one-touch ball */
  lastIdx: number;
}

export interface TeamplayState {
  plan: FirstTimePlan | null;
  scannedSeq: number;
  chain: TeamplayChain | null;
  calloutCooldown: number;
  /** Director signature: the cue key already decorated and the touch seq last read */
  directorKey: string | null;
  /** Highlight whose finish style was already read (once, as soon as it is cued). */
  styleKey: string | null;
  directorSeq: number;
  directorSteps: number;
  /** The same-side pass being tracked in flight (touch seq) and its last pace before the touch */
  trackSeq: number;
  trackSpeed: number;
  /** ... where it was played from and when it was last seen in the air (finish signature read) */
  trackOriginX: number;
  trackOriginY: number;
  trackTime: number;
  /** Touch seq of the last open-play shot already read for a finish signature */
  finishSeq: number;
}

export interface TeamplayStats {
  prescans: number;
  firstTimeTouches: number;
  oneTouchPasses: number;
  chains2: number;
  chains3: number;
  chains4: number;
  longestChain: number;
  backheels: number;
  flicks: number;
  dummies: number;
  knockdowns: number;
  chips: number;
  divingTapIns: number;
  volleys: number;
  /** v12.58 crosses headed at goal first time */
  headers: number;
  /** Carrier box finishes played with the signature body: dink over an advancing keeper / far-post slide */
  chipFinishes: number;
  tapInFinishes: number;
  directorSignatures: number;
  /** v12.54 emergent micro-combinations */
  chestLayoffs: number;
  scoopChips: number;
  outsideBoots: number;
  noLooks: number;
  /** v12.54 the shot given up for a free team-mate (and the part of them played off a faked shot) */
  extraPasses: number;
  fakedShotCutbacks: number;
  /** v12.54 passers who spun off their marker into the space behind for the return */
  giveAndGoSpins: number;
}

export function createTeamplayStats(): TeamplayStats {
  return {
    prescans: 0,
    firstTimeTouches: 0,
    oneTouchPasses: 0,
    chains2: 0,
    chains3: 0,
    chains4: 0,
    longestChain: 0,
    backheels: 0,
    flicks: 0,
    dummies: 0,
    knockdowns: 0,
    chips: 0,
    divingTapIns: 0,
    volleys: 0,
    headers: 0,
    chipFinishes: 0,
    tapInFinishes: 0,
    directorSignatures: 0,
    chestLayoffs: 0,
    scoopChips: 0,
    outsideBoots: 0,
    noLooks: 0,
    extraPasses: 0,
    fakedShotCutbacks: 0,
    giveAndGoSpins: 0,
  };
}

export function getTeamplayState(state: PitchSimState): TeamplayState {
  if (!state.teamplay) {
    state.teamplay = {
      plan: null,
      scannedSeq: -1,
      chain: null,
      calloutCooldown: 0,
      directorKey: null,
      styleKey: null,
      directorSeq: -1,
      directorSteps: 0,
      trackSeq: -1,
      trackSpeed: 0,
      trackOriginX: 0.5,
      trackOriginY: 0.5,
      trackTime: -9,
      finishSeq: -1,
    };
  }
  return state.teamplay;
}

export function getTeamplayStats(state: PitchSimState, isHome: boolean): TeamplayStats {
  if (isHome) {
    if (!state.stats.teamplayHome) state.stats.teamplayHome = createTeamplayStats();
    return state.stats.teamplayHome;
  }
  if (!state.stats.teamplayAway) state.stats.teamplayAway = createTeamplayStats();
  return state.stats.teamplayAway;
}

// ----------------------------------------------------------------------------
// Tuning
// ----------------------------------------------------------------------------

/** The receiver reads the first touch once the ball is this far on its way to him. */
export const FIRST_TIME_PRESCAN_PROGRESS = 0.45;
/** One-touch pass pace (crisp, ~0.5 pitch/s) */
export const ONE_TOUCH_PASS_SPEED = 0.5;
/** A first-time pass is only tried when the ball is this likely to arrive. */
export const FIRST_TIME_MIN_COMPLETION = 0.8;
/** Tempo edge of not stopping the ball (the defence has no time to reset), EPV units. */
export const FIRST_TIME_TEMPO_EDGE = 0.006;
/** Dummy: the man behind is 0.06-0.16 further along the line of the pass, within 0.05 of it. */
export const DUMMY_BEHIND_MIN = 0.06;
export const DUMMY_BEHIND_MAX = 0.16;
export const DUMMY_LINE_TOLERANCE = 0.05;
/** Dummy: the decoy is tightly marked (a marker within this). */
export const DUMMY_MARKED_RADIUS = 0.07;
/** Dummy: the man behind has this much room from everyone but the decoy's marker. */
export const DUMMY_RUNNER_SPACE = 0.045;
/** Dummy: he lets it run when the ball is this close to him. */
export const DUMMY_TRIGGER_DIST = 0.05;
export const DUMMY_WRONG_FOOT_SEC = 0.55;
/** Knock-down / volley: a dropping ball met between these heights (z > 0.14 is above the knee). */
export const KNOCKDOWN_MIN_Z = 0.14;
export const AERIAL_MEET_MAX_Z = 0.36;
/** Knock-down / volley: horizontal reach of a head / a raised boot when the ball passes him. */
export const AERIAL_TOUCH_REACH = 0.03;
/** Chip: the keeper has come off his line to within this of the finisher. */
export const CHIP_KEEPER_DIST = 0.1;
/** Diving tap-in: the far-post band and the pace a low ball needs. */
export const TAP_IN_MIN_DEPTH = 0.84;
export const TAP_IN_MAX_LATERAL = 0.16;
export const TAP_IN_MIN_SPEED = 0.16;
/** Diving tap-in: the ball came across from at least this far off the centre line (a cross / cut-back). */
export const TAP_IN_WIDE_ORIGIN = 0.14;
/** Chip: the keeper is at least this far off his own line. */
export const CHIP_KEEPER_OFF_LINE = 0.04;
/** Flick: lob arc band, and the lead on the runner it is dropped into */
export const FLICK_ARC_MIN = 0.28;
export const FLICK_ARC_MAX = 0.46;
export const FLICK_RUNNER_LEAD_SEC = 0.7;
/** Flick: the runner gets there at least this much before the nearest defender (s). */
export const FLICK_RACE_MARGIN = 0.02;
/** Callout cooldown (s) */
export const TEAMPLAY_CALLOUT_COOLDOWN = 7;
/** Director signature: team chemistry or average IQ of the men involved at/above these. */
export const DIRECTOR_SIGNATURE_MIN_CHEM = 72;
export const DIRECTOR_SIGNATURE_MIN_IQ = 82;
/** Share of a vertical signature side's 1v1 highlight goals finished with a dink. */
export const DIRECTOR_DINK_SHARE = 0.6;
/** v12.54 chest lay-off: the ball drops at chest height (between the knee band and the head). */
export const CHEST_LAYOFF_MIN_Z = 0.18;
export const CHEST_LAYOFF_MAX_Z = 0.29;
/** v12.54 chest lay-off: the team-mate it is laid off to is this close and arriving (not ahead of him). */
export const CHEST_LAYOFF_MIN_DIST = 0.035;
export const CHEST_LAYOFF_MAX_DIST = 0.15;
/** v12.54 a header met at chest height is awkward: its value is cut by this share. */
export const CHEST_HEIGHT_HEADER_PENALTY = 0.5;
/** v12.54 scoop: the man in the lane stands within this of the reception and of the line to the runner. */
export const SCOOP_LANE_BLOCK_DIST = 0.042;
export const SCOOP_BLOCKER_MAX_DIST = 0.13;
/** A ground lane this unsafe is shut: the scoop goes over it instead. */
export const SCOOP_GROUND_LANE_SHUT = 0.42;
/** A runner for the scoop / the outside-boot ball is going forward at least this fast (normalized/s). */
export const SCOOP_RUNNER_MIN_VX = 0.035;
export const SCOOP_MIN_DIST = 0.07;
export const SCOOP_MAX_DIST = 0.22;
export const SCOOP_ARC_Z = 0.22;
export const SCOOP_LEAD_SEC = 0.55;
/** v12.54 outside boot: the ball goes 35-80 degrees across his line of running, 12-32 (x-equiv) long. */
export const OUTSIDE_BOOT_MIN_ANGLE = (30 * Math.PI) / 180;
export const OUTSIDE_BOOT_MAX_ANGLE = (85 * Math.PI) / 180;
export const OUTSIDE_BOOT_MIN_DIST = 0.12;
export const OUTSIDE_BOOT_MAX_DIST = 0.32;
export const OUTSIDE_BOOT_LEAD_SEC = 0.6;
/** v12.54 no-look: the ball goes at least this far (rad) away from where his head points. */
export const NO_LOOK_MIN_ANGLE = (70 * Math.PI) / 180;
/** v12.54 no-look: the disguise is worth this (EPV) and freezes the men round the lane this long (s). */
export const NO_LOOK_EDGE = 0.002;
export const NO_LOOK_FREEZE_SEC = 0.28;
/** v12.54 these touches need this much first-time passing skill (0..1). */
export const CREATIVE_TOUCH_MIN_SKILL = 0.45;

const CALLOUT_LABEL: Record<FirstTimeKind, string> = {
  one_touch: '원터치',
  backheel_pass: '백힐',
  first_time_flick: '플릭',
  dummy_leave: '흘리기',
  knockdown_header: '떨궈주기',
  chip_dink: '칩슛',
  diving_tap_in: '다이빙',
  first_time_volley: '발리',
  first_time_header: '헤더',
  chest_layoff_drop: '가슴 떨구기',
  scoop_chip_through: '스쿱 스루',
  outside_boot_through: '아웃프런트',
  no_look_disguise_pass: '노룩',
};

// ----------------------------------------------------------------------------
// Reading the receiver
// ----------------------------------------------------------------------------

function teamOf(state: PitchSimState, isHome: boolean): PlayerAgentState[] {
  return isHome ? state.homeAgents : state.awayAgents;
}

function doctrineOf(state: PitchSimState, isHome: boolean): TeamTacticalDoctrine {
  return isHome ? state.homeDoctrine : state.awayDoctrine;
}

/** v12.57 a first-time pass carries this much more of the passer's execution error than a settled one. */
export const FIRST_TIME_PASS_ERROR_MULT = 1.3;
/**
 * v12.76 a first-time ball in behind is rolled, so it keeps the open-play through-ball length
 * (MAX_THROUGH_BALL_DIST, ~35 m): the runner's lead point is read again at the touch, and the
 * strike error lands around it, but never further than the cap from the ball he plays it off.
 */
export const FIRST_TIME_THROUGH_MAX_DIST = 0.34;

function nearestOpponent(
  opps: readonly PlayerAgentState[],
  x: number,
  y: number,
  skipIdx = -1,
): { idx: number; d: number } {
  let idx = -1;
  let d = 9;
  for (let i = 1; i < opps.length; i += 1) {
    if (i === skipIdx) continue;
    const dd = Math.hypot(opps[i].x - x, opps[i].y - y);
    if (dd < d) {
      d = dd;
      idx = i;
    }
  }
  return { idx, d };
}

/** 0..1 how well this receiver plays first time (IQ + passing, or IQ + shooting for a finish). */
/**
 * v12.58 0..1 a man's header at goal: his heading / leap first, then his finishing and his timing
 * (reading of the flight). A curve, no heading cut-off.
 */
export function resolveFirstTimeHeaderSkill(agent: PlayerAgentState): number {
  const a = agent.profile.attrs;
  const iq = resolveAgentFootballIq(agent.profile);
  return clamp((a.aer * 0.55 + a.sho * 0.25 + iq * 0.2 - 56) / 32, 0, 1);
}

/** v12.58 a ball met at this height (z) is a header: a smooth band from chest to head height. */
export const FIRST_TIME_HEADER_FROM_Z = 0.2;
export const FIRST_TIME_HEADER_FULL_Z = 0.3;

/** 0..1 how much of a header (vs a volley) a ball met at this height is. */
export function resolveFirstTimeHeadShare(z: number): number {
  const t = clamp((z - FIRST_TIME_HEADER_FROM_Z) / (FIRST_TIME_HEADER_FULL_Z - FIRST_TIME_HEADER_FROM_Z), 0, 1);
  return t * t * (3 - 2 * t);
}

/** v12.58 the volley is struck by a finisher on a curve (was a sho 64 cut-off). */
export function resolveFirstTimeVolleyWillingness(sho: number): number {
  return 1 / (1 + Math.exp(-(sho - 64) / 4));
}

export function resolveFirstTimeSkill(agent: PlayerAgentState, finish: boolean): number {
  const iq = resolveAgentFootballIq(agent.profile);
  const tech = finish ? agent.profile.attrs.sho : agent.profile.attrs.pas;
  return clamp((iq * 0.55 + tech * 0.45 - 60) / 32, 0, 1);
}

/** 0..1 understanding between passer and receiver plus the side's chemistry. */
export function resolveFirstTimeUnderstanding(
  receiver: PlayerAgentState,
  passerIdx: number,
  doctrine: TeamTacticalDoctrine,
): number {
  const syn = passerIdx >= 0 ? (receiver.profile.synergyWithSlot[passerIdx] ?? 0) / 4 : 0;
  const chem = clamp((doctrine.teamChemistry - 45) / 50, 0, 1);
  return clamp(syn * 0.45 + chem * 0.55, 0, 1);
}

/** Probability weight a side gives a first-time option of this kind. */
export function resolveFirstTimeChance(params: {
  kind: FirstTimeKind;
  accent: FirstTimeAccent;
  skill: number;
  understanding: number;
  depth: number;
  chainLength: number;
  /** v12.76 0..1 how hard a man is closing on him as it arrives (the press makes the lay-off). */
  pressure01?: number;
}): number {
  const { kind, accent, skill, understanding, depth, chainLength } = params;
  const base =
    kind === 'one_touch'
      ? accent.oneTouch
      : kind === 'backheel_pass'
        ? accent.backheel
        : kind === 'first_time_flick'
          ? accent.flick
          : kind === 'dummy_leave'
            ? accent.dummy
            : kind === 'knockdown_header'
              ? accent.knockdown
              : kind === 'chip_dink'
                ? accent.chip
                : kind === 'diving_tap_in'
                  ? accent.divingTapIn
                  : kind === 'chest_layoff_drop'
                    ? accent.chestLayoff
                    : kind === 'scoop_chip_through'
                      ? accent.scoopChip
                      : kind === 'outside_boot_through'
                        ? accent.outsideBoot
                        : kind === 'no_look_disguise_pass'
                          ? accent.noLook
                          : kind === 'first_time_header'
                            ? (accent.volley + accent.knockdown) * 0.5
                            : accent.volley;
  // the near-box accent: possession plays its one-touch football around the box, counter anywhere
  // (v12.76 a smooth rise over the middle third, no step at a line)
  const boxT = clamp((depth - 0.3) / 0.36, 0, 1);
  const nearBox = 0.45 + 0.75 * boxT * boxT * (3 - 2 * boxT);
  // v12.76 Wengerball is a read of the press, not of the zone: a man arriving on him as the ball does is
  // the cue to lay it off first time - in the build-up as much as around the box (ground lay-offs only)
  const layOff =
    kind === 'one_touch' || kind === 'backheel_pass' || kind === 'first_time_flick' || kind === 'dummy_leave' || kind === 'no_look_disguise_pass';
  const pressCue = layOff ? 1 + FIRST_TIME_PRESS_CUE * clamp(params.pressure01 ?? 0, 0, 1) * (1 - 0.5 * boxT) : 1;
  const focus = lerp(1, nearBox, accent.nearBoxFocus) * pressCue;
  // a move already flowing first time carries on (2-4 in a row), up to the side's chain length
  const chainBoost = chainLength <= 0 ? 1 : chainLength < accent.chainMax ? 1.35 : 0.25;
  const quality = 0.12 + skill * 0.55 + understanding * 0.33;
  return clamp(base * quality * focus * chainBoost, 0, 0.92);
}

interface Option {
  kind: FirstTimeKind;
  targetIdx: number;
  gain: number;
  meet: AerialMeet | null;
  escape?: FirstTimeEscape | null;
}

/** v12.76 how much a man closing on the receiver lifts the ground lay-off (x at full pressure). */
export const FIRST_TIME_PRESS_CUE = 0.85;
/** v12.76 the receiver's press read: a man this far (m) off the ball's arrival is half a cue, over this softness. */
export const FIRST_TIME_PRESS_MID_M = 3.6;
export const FIRST_TIME_PRESS_SOFT_M = 1.1;

/** v12.46 the escape one-touch counts as worth this much over holding it for a receiver who reads it. */
export const ESCAPE_FIRST_TIME_EDGE = 0.006;
/** v12.46 a one-touch ball in behind for the 45-degree supporter: lead on the runner and its length band. */
export const DIAG45_RUNNER_LEAD_SEC = 0.5;
export const DIAG45_DIRECT_MAX_GROUND = 0.3;

/**
 * v12.46 the receiver's escape read: the relay ball to the third man (pending), the half-turn into the
 * pocket / far side (open body), the 45-degree supporter's direct ball in behind a high line.
 */
function findEscapeFirstTime(params: {
  state: PitchSimState;
  isHome: boolean;
  receiver: PlayerAgentState;
  receiverIdx: number;
  passerIdx: number;
  at: SimVec2;
  proxy: PlayerAgentState;
  hold: number;
  openBody: boolean;
  seedKey: string;
}): Option | null {
  const { state, isHome, receiver, receiverIdx, passerIdx, at, proxy, hold, openBody, seedKey } = params;
  const team = teamOf(state, isHome);
  const opps = teamOf(state, !isHome);
  const doctrine = doctrineOf(state, isHome);
  const hint = readPendingEscapeHint(state, isHome, receiverIdx);
  if (!hint && !openBody) return null;
  const skill = resolveEscapeReadSkill(receiver, doctrine);
  const understanding = resolveFirstTimeUnderstanding(receiver, passerIdx, doctrine);
  const chance = resolveEscapeReadChance(skill) * (0.55 + 0.45 * understanding);
  if (hashUnit(`ftesc|${seedKey}|${receiverIdx}`) >= chance) return null;
  const pressureEdge = 1 + resolveCarrierPressure01(nearestOpponent(opps, at.x, at.y).d);
  const depth = getAttackDepth(isHome, at.x);
  const dir = isHome ? 1 : -1;
  // the relay to the man it was meant for
  if (hint && hint.thirdIdx > 0 && hint.thirdIdx !== receiverIdx) {
    const m = team[hint.thirdIdx];
    if (m && isOnsideNow(state, isHome, m, at.x)) {
      if (hint.principle === 'diagonal_45_direct_behind') {
        // their line is high: straight in behind it to the runner, along the ground or over it
        if (readDefensiveHeight(opps, !isHome) >= DIAG45_HIGH_LINE) {
          const lead = leadPoint(m, DIAG45_RUNNER_LEAD_SEC);
          const to: SimVec2 = { x: clamp(lead.x + dir * 0.04, 0.05, 0.95), y: lead.y };
          const dist = Math.hypot(to.x - at.x, to.y - at.y);
          const lofted = dist > DIAG45_DIRECT_MAX_GROUND;
          const flightType: BallFlightType = lofted ? 'long_switch' : 'through_ball';
          const maxArcZ = lofted ? clamp(0.14 + (dist - 0.3) * 0.5, 0.14, 0.3) : undefined;
          if (dist >= 0.12 && dist <= 0.48 && isFlickRaceWon(m, to, opps)) {
            const e = firstTimePassEpv({ state, isHome, proxy, mate: m, dest: to, flightType, maxArcZ });
            if (e && e.pComp >= FIRST_TIME_MIN_COMPLETION - 0.12) {
              const gain = e.epv + ESCAPE_FIRST_TIME_EDGE * (0.5 + skill) - hold;
              if (gain > 0) {
                return {
                  kind: 'one_touch',
                  targetIdx: hint.thirdIdx,
                  gain,
                  meet: null,
                  escape: {
                    principle: 'diagonal_45_direct_behind',
                    flightType,
                    maxArcZ,
                    speed: lofted ? 0.52 : 0.5,
                    leadSec: DIAG45_RUNNER_LEAD_SEC,
                    starts: false,
                  },
                };
              }
            }
          }
        }
      } else {
        const d = Math.hypot(m.x - at.x, m.y - at.y);
        if (d >= 0.06 && d <= 0.42) {
          const to = leadPoint(m, 0.25);
          const flightType: BallFlightType = d > 0.3 ? 'long_switch' : 'ground_pass';
          const e = firstTimePassEpv({ state, isHome, proxy, mate: m, dest: to, flightType });
          if (e && e.pComp >= FIRST_TIME_MIN_COMPLETION - 0.06) {
            const gain = e.epv + ESCAPE_FIRST_TIME_EDGE * pressureEdge * (0.5 + skill) - hold;
            if (gain > 0) {
              return {
                kind: 'one_touch',
                targetIdx: hint.thirdIdx,
                gain,
                meet: null,
                escape: { principle: hint.principle, flightType, speed: ONE_TOUCH_PASS_SPEED, leadSec: 0.25, starts: false },
              };
            }
          }
        }
      }
    }
  }
  // the half-turn: hips open, first time into the pocket ahead or out to the far side
  if (openBody) {
    let best: Option | null = null;
    for (let j = 1; j < team.length; j += 1) {
      if (j === receiverIdx) continue;
      const m = team[j];
      const md = getAttackDepth(isHome, m.x);
      if (md < depth + 0.05) continue;
      const d = Math.hypot(m.x - at.x, m.y - at.y);
      if (d < 0.1 || d > 0.34) continue;
      if (!isOnsideNow(state, isHome, m, at.x)) continue;
      const to = leadPoint(m, 0.25);
      const e = firstTimePassEpv({ state, isHome, proxy, mate: m, dest: to, flightType: 'ground_pass' });
      if (!e || e.pComp < FIRST_TIME_MIN_COMPLETION - 0.04) continue;
      const gain = e.epv + ESCAPE_FIRST_TIME_EDGE * pressureEdge * (0.5 + skill) - hold;
      if (gain > 0 && (!best || gain > best.gain)) {
        best = {
          kind: 'one_touch',
          targetIdx: j,
          gain,
          meet: null,
          escape: {
            principle: 'open_body_behind_one_touch',
            flightType: 'ground_pass',
            speed: ONE_TOUCH_PASS_SPEED,
            leadSec: 0.25,
            starts: true,
          },
        };
      }
    }
    return best;
  }
  return null;
}

function receiverProxy(receiver: PlayerAgentState, at: SimVec2): PlayerAgentState {
  return { ...receiver, x: at.x, y: at.y };
}

/** EPV of a first-time ball from the reception spot to a team-mate (null when the lane is cut). */
function firstTimePassEpv(params: {
  state: PitchSimState;
  isHome: boolean;
  proxy: PlayerAgentState;
  mate: PlayerAgentState;
  dest: SimVec2;
  flightType: BallFlightType;
  maxArcZ?: number;
}): { epv: number; pComp: number } | null {
  const { state, isHome, proxy, mate, dest, flightType } = params;
  const team = teamOf(state, isHome);
  const opps = teamOf(state, !isHome);
  const atk = doctrineOf(state, isHome);
  const def = doctrineOf(state, !isHome);
  const aerial = flightType === 'long_switch' || flightType === 'cross' || (params.maxArcZ ?? 0) > 0.02;
  const lane = evaluatePassLaneSafety({ x: proxy.x, y: proxy.y }, dest, opps, def, aerial);
  const path = evaluatePassPathInterception({
    fromX: proxy.x,
    fromY: proxy.y,
    toX: dest.x,
    toY: dest.y,
    flightType,
    speedOverride: ONE_TOUCH_PASS_SPEED,
    maxArcZ: params.maxArcZ,
    defenders: opps,
    receiver: mate,
  });
  if (path.cutU !== null) return null;
  const sockets = resolveAgentDecisionSockets(proxy, atk.composure, state.isBigMatch);
  const near = nearestOpponent(opps, proxy.x, proxy.y);
  const res = evaluatePassEpv({
    carrier: proxy,
    receiver: mate,
    isHome,
    destX: dest.x,
    destY: dest.y,
    flightType,
    laneSafety: lane,
    cutU: path.cutU,
    worstMargin: path.worstMargin,
    arrivalClearance: evaluateSpotClearance(dest, opps),
    defenders: opps,
    teammates: team,
    atkDoctrine: atk,
    pressure01: resolveCarrierPressure01(near.d),
    iqNorm: sockets.iqNorm,
    composureNorm: sockets.composureNorm,
  });
  return { epv: res.epv, pComp: res.pComp };
}

function holdEpvAt(state: PitchSimState, isHome: boolean, receiver: PlayerAgentState, at: SimVec2): number {
  const opps = teamOf(state, !isHome);
  const near = nearestOpponent(opps, at.x, at.y);
  const sockets = resolveAgentDecisionSockets(receiver, doctrineOf(state, isHome).composure, state.isBigMatch);
  return evaluateHoldEpv({
    isHome,
    x: at.x,
    y: at.y,
    phy: receiver.profile.attrs.phy,
    dri: receiver.profile.attrs.dri,
    pressure01: resolveCarrierPressure01(near.d),
    composureNorm: sockets.composureNorm,
    teammates: teamOf(state, isHome),
    defenders: opps,
    atkDoctrine: doctrineOf(state, isHome),
  }).epv;
}

function isOnsideNow(state: PitchSimState, isHome: boolean, mate: PlayerAgentState, fromX: number): boolean {
  const lineX = computeOffsideLineX(teamOf(state, !isHome), fromX, isHome);
  return !isInOffsidePosition(mate.x, lineX, isHome);
}

/** Where a running team-mate meets a one-touch ball (a short lead on his run). */
function leadPoint(mate: PlayerAgentState, lead: number): SimVec2 {
  return { x: clamp(mate.x + mate.vx * lead, 0.06, 0.94), y: clamp(mate.y + mate.vy * lead, 0.07, 0.93) };
}

/** v12.54 a wall return to a passer spinning round his marker goes into the space he attacks. */
export const GIVE_AND_GO_WALL_EDGE = 0.003;

/** v12.54 where the return ball of a give-and-go goes (null = he is not on a spin run). */
export function resolveGiveAndGoReturnPoint(
  mate: Pick<PlayerAgentState, 'x' | 'y' | 'vx' | 'vy' | 'giveAndGoRun'>,
  simTime: number,
): SimVec2 | null {
  const run = mate.giveAndGoRun;
  if (!run || run.until <= simTime) return null;
  const lead = { x: mate.x + mate.vx * 0.4, y: mate.y + mate.vy * 0.4 };
  return { x: clamp((lead.x + run.x) * 0.5, 0.06, 0.94), y: clamp((lead.y + run.y) * 0.5, 0.07, 0.93) };
}

/** The runner reaches the drop of a flick before any defender (by `FLICK_RACE_MARGIN`). */
export function isFlickRaceWon(
  runner: Pick<PlayerAgentState, 'x' | 'y' | 'profile'>,
  to: SimVec2,
  defenders: readonly PlayerAgentState[],
): boolean {
  const runTime = Math.hypot(to.x - runner.x, to.y - runner.y) / Math.max(0.08, runner.profile.baseMaxSpeed);
  let defTime = 9;
  for (let di = 1; di < defenders.length; di += 1) {
    const dd = defenders[di];
    defTime = Math.min(defTime, Math.hypot(to.x - dd.x, to.y - dd.y) / Math.max(0.08, dd.profile.baseMaxSpeed));
  }
  return defTime - runTime >= FLICK_RACE_MARGIN;
}

/**
 * The first point of the remaining (descending) flight in the knee-to-head band that the receiver
 * can get under in time - null when the ball comes to him on the ground.
 */
export function findAerialMeet(state: PitchSimState, receiver: PlayerAgentState): AerialMeet | null {
  const ball = state.ball;
  const path = ball.flightPath;
  const samples = Math.floor(path.length / 3);
  if (samples < 3) return null;
  const runSpeed = Math.max(0.08, receiver.profile.baseMaxSpeed);
  const first = Math.max(1, Math.ceil(ball.flightElapsed / SUBSTEP_DT));
  for (let i = first; i < samples; i += 1) {
    const z = path[i * 3 + 2];
    const prevZ = path[(i - 1) * 3 + 2];
    if (z >= prevZ || z < KNOCKDOWN_MIN_Z || z > AERIAL_MEET_MAX_Z) continue;
    const t = i * SUBSTEP_DT;
    const x = path[i * 3];
    const y = path[i * 3 + 1];
    const timeLeft = t - ball.flightElapsed;
    const d = Math.hypot(x - receiver.x, y - receiver.y);
    if (d <= AERIAL_TOUCH_REACH * 0.6 + runSpeed * timeLeft * 0.85) return { x, y, z, t };
  }
  return null;
}

/**
 * How far the pass is on its way to the receiver: the flight clock, or the share of the distance to
 * him already covered when he runs onto it early (a short ball is met well before its clock ends).
 */
export function resolvePreScanProgress(state: PitchSimState): number {
  const ball = state.ball;
  if (ball.passTargetIdx === null || ball.passTargetTeamIsHome === null) return ball.flightProgress;
  const receiver = teamOf(state, ball.passTargetTeamIsHome)[ball.passTargetIdx];
  if (!receiver) return ball.flightProgress;
  const covered = Math.hypot(ball.x - ball.originX, ball.y - ball.originY);
  const left = Math.hypot(receiver.x - ball.x, receiver.y - ball.y);
  const byDistance = covered + left > 1e-4 ? covered / (covered + left) : 0;
  return Math.max(ball.flightProgress, byDistance);
}

/**
 * The receiver's read while the pass is on its way (from 45% of its way to him). One look per pass;
 * the plan is kept on `state.teamplay` and played at the reception, in the air when he meets a
 * dropping ball, or - for a dummy - just before the ball reaches him.
 */
export function preScanFirstTimeAction(state: PitchSimState, recordLiveShot: RecordLiveShotFn): void {
  const ball = state.ball;
  const tp = getTeamplayState(state);
  if (state.director || state.restart || state.kickoffPending || state.varReview) {
    tp.plan = null;
    return;
  }
  if (
    ball.ownerIdx !== null ||
    ball.flightProgress >= 1 ||
    ball.passTargetIdx === null ||
    ball.passTargetTeamIsHome === null ||
    ball.lastTouchTeamIsHome !== ball.passTargetTeamIsHome ||
    ball.flightType === 'shot' ||
    ball.flightType === 'carry' ||
    ball.flightType === 'loose'
  ) {
    return;
  }
  const seq = ball.touchSeq ?? 0;
  tp.trackSeq = seq;
  tp.trackSpeed = Math.hypot(ball.vx, ball.vy);
  tp.trackOriginX = ball.originX;
  tp.trackOriginY = ball.originY;
  tp.trackTime = state.simTime;
  if (tp.scannedSeq === seq) {
    const plan = tp.plan;
    if (plan && plan.flightSeq === seq) {
      if (plan.kind === 'dummy_leave') stepDummyLeave(state, plan);
      else if (plan.meet) stepAerialFirstTime(state, plan, recordLiveShot);
    }
    return;
  }
  if (resolvePreScanProgress(state) < FIRST_TIME_PRESCAN_PROGRESS) return;
  tp.scannedSeq = seq;
  tp.plan = null;
  const isHome = ball.passTargetTeamIsHome;
  // deterministic per match moment (rngState is identical at 1x / 2x / 4x), nothing drawn from the RNG
  const seedKey = `${state.homeTeamId}|${state.awayTeamId}|${state.rngState}|${seq}`;
  const team = teamOf(state, isHome);
  const opps = teamOf(state, !isHome);
  const receiverIdx = ball.passTargetIdx;
  const receiver = team[receiverIdx];
  if (!receiver || receiverIdx === 0) return;
  // the set moves own their receptions (third-man B, one-two wall, rondo)
  const tm = state.thirdMan;
  if (tm && tm.active && tm.teamIsHome === isHome && tm.stage === 'a_to_b' && tm.bIdx === receiverIdx) return;
  if (state.oneTwoWall.active && state.oneTwoWall.isHome === isHome && state.oneTwoWall.wallIdx === receiverIdx) return;
  if (ball.passPattern === 'rondo_triangle') return;
  // Law 11 first: a receiver who stood offside when it was played is flagged, never plays it first time
  const snap = state.passOffsideSnapshot;
  if (snap && snap.attackIsHome === isHome && snap.offsideIdxs.includes(receiverIdx)) return;
  const stats = getTeamplayStats(state, isHome);
  stats.prescans += 1;

  const doctrine = doctrineOf(state, isHome);
  const identity = resolveTacticIdentityProfile(doctrine, readTeamGear(state, isHome));
  const accent = identity.firstTime;
  const passerIdx = ball.lastTouchIdx ?? -1;
  const understanding = resolveFirstTimeUnderstanding(receiver, passerIdx, doctrine);
  const chainLen = tp.chain && tp.chain.isHome === isHome && tp.chain.lastIdx === passerIdx ? tp.chain.length : 0;
  const passSkill = resolveFirstTimeSkill(receiver, false);
  const shotSkill = resolveFirstTimeSkill(receiver, true);
  // the first balls after winning it back: a vertical side goes forward first time
  const inTransition = state.transitionTimer > 0 && state.transitionTeamIsHome === isHome;
  const verticalBoost = inTransition ? 1 + accent.transitionVertical * 0.6 : 1;
  const roll = (kind: FirstTimeKind) => hashUnit(`ft|${seedKey}|${receiverIdx}|${kind}`);
  // v12.76 who is arriving on him with the ball (m from where it will be met)
  let pressNearM = 99;
  for (let k = 1; k < opps.length; k += 1) {
    const o = opps[k];
    if (o.sentOff) continue;
    const dM = Math.hypot((o.x - ball.destX) * 105, (o.y - ball.destY) * 68);
    if (dM < pressNearM) pressNearM = dM;
  }
  const pressure01 = 1 / (1 + Math.exp((pressNearM - FIRST_TIME_PRESS_MID_M) / FIRST_TIME_PRESS_SOFT_M));
  const chance = (kind: FirstTimeKind, finish: boolean, depth: number) =>
    resolveFirstTimeChance({
      kind,
      accent,
      skill: finish ? shotSkill : passSkill,
      understanding,
      depth,
      chainLength: chainLen,
      pressure01,
    });
  const options: Option[] = [];
  const gk = opps[0];
  const timeLeft = Math.max(0, ball.flightDuration - ball.flightElapsed);

  // --- a dropping ball he can get under: struck first time at goal, or nodded down to a team-mate ---
  const meet = findAerialMeet(state, receiver);
  if (meet) {
    const depth = getAttackDepth(isHome, meet.x);
    const shotSpot = depth >= MIN_OPEN_PLAY_SHOT_DEPTH && !isZeroAngleShotSpot(meet.x, meet.y, isHome);
    // v12.58 met in the air at goal: a volley for a ball at knee to chest height, a header from chest to
    // head height (both on curves of his finishing / heading, never a cut-off)
    const headShare = resolveFirstTimeHeadShare(meet.z);
    if (
      shotSpot &&
      roll('first_time_volley') <
        chance('first_time_volley', true, depth) * resolveFirstTimeVolleyWillingness(receiver.profile.attrs.sho) * (1 - 0.75 * headShare)
    ) {
      options.push({ kind: 'first_time_volley', targetIdx: -1, gain: 0.03, meet });
    }
    if (shotSpot && headShare > 0 && options.length === 0) {
      const headSkill = resolveFirstTimeHeaderSkill(receiver);
      const headChance = resolveFirstTimeChance({
        kind: 'first_time_header',
        accent,
        skill: headSkill,
        understanding,
        depth,
        chainLength: chainLen,
      });
      // a cross is put in for a head: the box is where it is going to be met
      const boxBoost = depth >= 0.84 ? 1.6 : 1.1;
      if (roll('first_time_header') < clamp(headChance * headShare * boxBoost, 0, 0.92)) {
        options.push({ kind: 'first_time_header', targetIdx: -1, gain: 0.035, meet });
      }
    }
    if (roll('knockdown_header') < chance('knockdown_header', false, depth)) {
      let best = -1;
      let bestScore = -1;
      for (let j = 1; j < team.length; j += 1) {
        if (j === receiverIdx) continue;
        const m = team[j];
        const d = Math.hypot(m.x - meet.x, m.y - meet.y);
        if (d < 0.05 || d > 0.18) continue;
        if (snap && snap.offsideIdxs.includes(j)) continue;
        if (!isOnsideNow(state, isHome, m, meet.x)) continue;
        const md = getAttackDepth(isHome, m.x);
        if (md < depth - 0.12) continue;
        const clear = evaluateSpotClearance(m, opps);
        const sc = clear + (md >= MIN_OPEN_PLAY_SHOT_DEPTH ? 0.5 : 0) + m.profile.attrs.sho / 200;
        if (clear > 0.12 && sc > bestScore) {
          bestScore = sc;
          best = j;
        }
      }
      if (best >= 0) {
        const chestHigh = meet.z <= CHEST_LAYOFF_MAX_Z;
        const gain = (0.02 + bestScore * 0.01) * (chestHigh ? 1 - CHEST_HEIGHT_HEADER_PENALTY : 1);
        options.push({ kind: 'knockdown_header', targetIdx: best, gain, meet });
      }
    }
    // v12.54 chest height: cushioned on the chest and laid off to the man arriving (facing play)
    if (
      meet.z >= CHEST_LAYOFF_MIN_Z &&
      meet.z <= CHEST_LAYOFF_MAX_Z &&
      passSkill >= CREATIVE_TOUCH_MIN_SKILL * 0.8 &&
      roll('chest_layoff_drop') < chance('chest_layoff_drop', false, depth)
    ) {
      const proxy = receiverProxy(receiver, { x: meet.x, y: meet.y });
      const hold = holdEpvAt(state, isHome, receiver, { x: meet.x, y: meet.y });
      let bestLay: Option | null = null;
      for (let j = 1; j < team.length; j += 1) {
        if (j === receiverIdx) continue;
        const m = team[j];
        if (m.sentOff) continue;
        const d = Math.hypot(m.x - meet.x, m.y - meet.y);
        if (d < CHEST_LAYOFF_MIN_DIST || d > CHEST_LAYOFF_MAX_DIST) continue;
        if (snap && snap.offsideIdxs.includes(j)) continue;
        if (!isOnsideNow(state, isHome, m, meet.x)) continue;
        // a lay-off: to the man coming onto it, not one already further on
        if (getAttackDepth(isHome, m.x) > depth + 0.03) continue;
        const towardMeet = (m.vx * (meet.x - m.x) + m.vy * (meet.y - m.y)) / Math.max(1e-4, d);
        if (towardMeet < -0.02) continue;
        const e = firstTimePassEpv({ state, isHome, proxy, mate: m, dest: leadPoint(m, 0.2), flightType: 'ground_pass' });
        if (!e || e.pComp < FIRST_TIME_MIN_COMPLETION) continue;
        const gain = e.epv + FIRST_TIME_TEMPO_EDGE - hold;
        if (gain > accent.epvMargin && (!bestLay || gain > bestLay.gain)) {
          bestLay = { kind: 'chest_layoff_drop', targetIdx: j, gain, meet };
        }
      }
      if (bestLay) options.push(bestLay);
    }
  }

  // --- otherwise the ball at his feet where it arrives ---
  if (options.length === 0) {
    const arrival = predictFlightPoint(ball, 1);
    const at: SimVec2 = { x: arrival.x, y: arrival.y };
    const depth = getAttackDepth(isHome, at.x);
    const proxy = receiverProxy(receiver, at);
    const hold = holdEpvAt(state, isHome, receiver, at);
    const margin = accent.epvMargin;
    const ox = ball.originX;
    const oy = ball.originY;
    const inLen = Math.hypot(at.x - ox, at.y - oy);
    const ux = inLen > 1e-4 ? (at.x - ox) / inLen : 0;
    const uy = inLen > 1e-4 ? (at.y - oy) / inLen : 0;
    const shotSpot = depth >= MIN_OPEN_PLAY_SHOT_DEPTH && !isZeroAngleShotSpot(at.x, at.y, isHome);

    // finishes (open-play shots never score; the keeper deals with them)
    if (shotSpot) {
      const lateral = Math.abs(at.y - 0.5);
      const fromWide = Math.abs(oy - 0.5) > TAP_IN_WIDE_ORIGIN && getAttackDepth(isHome, ox) >= 0.7;
      const incomingSpeed = Math.hypot(ball.vx, ball.vy);
      if (
        depth >= TAP_IN_MIN_DEPTH &&
        lateral <= TAP_IN_MAX_LATERAL &&
        (ball.flightType === 'cross' || fromWide) &&
        incomingSpeed > TAP_IN_MIN_SPEED &&
        roll('diving_tap_in') < chance('diving_tap_in', true, depth)
      ) {
        options.push({ kind: 'diving_tap_in', targetIdx: -1, gain: 0.05, meet: null });
      }
      // where the keeper will be when the ball arrives (he is coming off his line at him)
      const gkX = gk ? gk.x + gk.vx * timeLeft : 0;
      const gkY = gk ? gk.y + gk.vy * timeLeft : 0;
      const gkOff = gk && getAttackDepth(!isHome, gkX) >= CHIP_KEEPER_OFF_LINE && Math.hypot(gkX - at.x, gkY - at.y) < CHIP_KEEPER_DIST;
      if (gkOff && depth >= 0.78 && roll('chip_dink') < chance('chip_dink', true, depth)) {
        options.push({ kind: 'chip_dink', targetIdx: -1, gain: 0.04, meet: null });
      }
    }

    // v12.46 press escape: he has scanned the press - the half-turn (open body) and the relay ball
    if (options.length === 0 && arrival.z < 0.06) {
      const openBody = resolveOpenBodyReception({ state, isHome, receiver, at, timeLeft });
      const esc = findEscapeFirstTime({
        state,
        isHome,
        receiver,
        receiverIdx,
        passerIdx,
        at,
        proxy,
        hold,
        openBody,
        seedKey,
      });
      if (esc) options.push(esc);
    }

    // dummy: let it run to the man behind (marked decoy, onside team-mate on the line)
    if (ball.flightType !== 'cross' && arrival.z < 0.06) {
      // read where the marker and the men around will be when the ball gets there
      const ahead = Math.min(timeLeft, 0.6);
      const marker = nearestOpponent(opps, at.x, at.y);
      const markerD = marker.idx > 0 ? Math.hypot(opps[marker.idx].x + opps[marker.idx].vx * ahead - at.x, opps[marker.idx].y + opps[marker.idx].vy * ahead - at.y) : 9;
      if (Math.min(marker.d, markerD) < DUMMY_MARKED_RADIUS && roll('dummy_leave') < chance('dummy_leave', false, depth)) {
        for (let j = 1; j < team.length; j += 1) {
          if (j === receiverIdx) continue;
          const m = team[j];
          const mx = m.x + m.vx * ahead;
          const my = m.y + m.vy * ahead;
          const along = (mx - at.x) * ux + (my - at.y) * uy;
          const off = Math.abs((mx - at.x) * uy - (my - at.y) * ux);
          if (along < DUMMY_BEHIND_MIN || along > DUMMY_BEHIND_MAX || off > DUMMY_LINE_TOLERANCE) continue;
          // his onside / offside picture is the one frozen when the pass was played (no new touch)
          if (snap && snap.offsideIdxs.includes(j)) continue;
          // the roll still has to reach him (v12.50 real rolling distance in metres)
          if (rollStopDistance(meterSpeed(ball.vx, ball.vy)) < meterDist(ux * (along + 0.03), uy * (along + 0.03))) continue;
          if (nearestOpponent(opps, m.x, m.y, marker.idx).d < DUMMY_RUNNER_SPACE) continue;
          options.push({ kind: 'dummy_leave', targetIdx: j, gain: 0.03, meet: null });
          break;
        }
      }
    }

    // first-time flick over the line to an onside runner
    if (roll('first_time_flick') < chance('first_time_flick', false, depth) * verticalBoost) {
      const lineX = computeOffsideLineX(opps, at.x, isHome);
      for (let j = 1; j < team.length; j += 1) {
        if (j === receiverIdx) continue;
        const m = team[j];
        const runFwd = m.vx * (isHome ? 1 : -1);
        if (runFwd < 0.08) continue;
        if (isInOffsidePosition(m.x, lineX, isHome)) continue;
        const md = getAttackDepth(isHome, m.x);
        if (md < depth + 0.02) continue;
        const to = leadPoint(m, FLICK_RUNNER_LEAD_SEC);
        const dist = Math.hypot(to.x - at.x, to.y - at.y);
        if (dist < 0.1 || dist > 0.34) continue;
        if (!isFlickRaceWon(m, to, opps)) continue;
        const e = firstTimePassEpv({ state, isHome, proxy, mate: m, dest: to, flightType: 'through_ball', maxArcZ: flickArc(dist) });
        if (!e || e.pComp < FIRST_TIME_MIN_COMPLETION - 0.06) continue;
        const gain = e.epv + FIRST_TIME_TEMPO_EDGE - hold;
        if (gain > margin) {
          options.push({ kind: 'first_time_flick', targetIdx: j, gain, meet: null });
          break;
        }
      }
    }

    // v12.54 the scoop over the man in the lane, and the outside-boot ball across the body, into a
    // runner's path (onside, going forward, ahead of the ball)
    const scoopOn =
      passSkill >= CREATIVE_TOUCH_MIN_SKILL && arrival.z < 0.06 && roll('scoop_chip_through') < chance('scoop_chip_through', false, depth);
    const rSpd = Math.hypot(receiver.vx, receiver.vy);
    const outsideOn =
      passSkill >= CREATIVE_TOUCH_MIN_SKILL + 0.1 &&
      arrival.z < 0.06 &&
      rSpd > 0.025 &&
      roll('outside_boot_through') < chance('outside_boot_through', false, depth) * verticalBoost;
    if (scoopOn || outsideOn) {
      const lineX = computeOffsideLineX(opps, at.x, isHome);
      let bestScoop: Option | null = null;
      let bestOutside: Option | null = null;
      for (let j = 1; j < team.length; j += 1) {
        if (j === receiverIdx) continue;
        const m = team[j];
        if (m.sentOff) continue;
        if (m.vx * (isHome ? 1 : -1) < SCOOP_RUNNER_MIN_VX) continue;
        if (isInOffsidePosition(m.x, lineX, isHome)) continue;
        if (getAttackDepth(isHome, m.x) < depth + 0.01) continue;
        if (scoopOn) {
          const to = leadPoint(m, SCOOP_LEAD_SEC);
          const dist = Math.hypot(to.x - at.x, to.y - at.y);
          if (dist >= SCOOP_MIN_DIST && dist <= SCOOP_MAX_DIST && isFlickRaceWon(m, to, opps)) {
            // the man standing in the lane, close to him: the ground ball is gone, the scoop goes over
            let blocked = false;
            for (let o = 1; o < opps.length; o += 1) {
              const od = opps[o];
              if (Math.hypot(od.x - at.x, od.y - at.y) > SCOOP_BLOCKER_MAX_DIST) continue;
              const seg = pointToSegmentDistance(od.x, od.y, at.x, at.y, to.x, to.y);
              if (seg.dist <= SCOOP_LANE_BLOCK_DIST && seg.proj > 0.05 && seg.proj < 0.8) {
                blocked = true;
                break;
              }
            }
            // or the ground lane is shut anyway (a man reading it): over the top it goes
            if (!blocked) blocked = evaluatePassLaneSafety(at, to, opps, doctrineOf(state, !isHome), false) < SCOOP_GROUND_LANE_SHUT;
            if (blocked) {
              const e = firstTimePassEpv({ state, isHome, proxy, mate: m, dest: to, flightType: 'through_ball', maxArcZ: SCOOP_ARC_Z });
              if (e && e.pComp >= FIRST_TIME_MIN_COMPLETION - 0.08) {
                const gain = e.epv + FIRST_TIME_TEMPO_EDGE - hold;
                if (gain > margin && (!bestScoop || gain > bestScoop.gain)) {
                  bestScoop = { kind: 'scoop_chip_through', targetIdx: j, gain, meet: null };
                }
              }
            }
          }
        }
        if (outsideOn) {
          const to = leadPoint(m, OUTSIDE_BOOT_LEAD_SEC);
          const dist = Math.hypot(to.x - at.x, to.y - at.y);
          if (dist >= OUTSIDE_BOOT_MIN_DIST && dist <= OUTSIDE_BOOT_MAX_DIST) {
            const runA = Math.atan2(receiver.vy, receiver.vx);
            const passA = Math.atan2(to.y - at.y, to.x - at.x);
            let da = Math.abs(passA - runA);
            if (da > Math.PI) da = Math.PI * 2 - da;
            if (da >= OUTSIDE_BOOT_MIN_ANGLE && da <= OUTSIDE_BOOT_MAX_ANGLE && isFlickRaceWon(m, to, opps)) {
              const e = firstTimePassEpv({ state, isHome, proxy, mate: m, dest: to, flightType: 'through_ball' });
              if (e && e.pComp >= FIRST_TIME_MIN_COMPLETION - 0.05) {
                const gain = e.epv + FIRST_TIME_TEMPO_EDGE - hold;
                if (gain > margin && (!bestOutside || gain > bestOutside.gain)) {
                  bestOutside = { kind: 'outside_boot_through', targetIdx: j, gain, meet: null };
                }
              }
            }
          }
        }
      }
      if (bestScoop) options.push(bestScoop);
      if (bestOutside) options.push(bestOutside);
    }

    // backheel to the man arriving behind him
    const rSpeed = Math.hypot(receiver.vx, receiver.vy);
    if (rSpeed > 0.05 && roll('backheel_pass') < chance('backheel_pass', false, depth)) {
      const hx = receiver.vx / rSpeed;
      const hy = receiver.vy / rSpeed;
      for (let j = 1; j < team.length; j += 1) {
        if (j === receiverIdx) continue;
        const m = team[j];
        const dx = m.x - at.x;
        const dy = m.y - at.y;
        const d = Math.hypot(dx, dy);
        if (d < 0.05 || d > 0.16) continue;
        if ((dx * hx + dy * hy) / d > -0.55) continue;
        const to = leadPoint(m, 0.3);
        const e = firstTimePassEpv({ state, isHome, proxy, mate: m, dest: to, flightType: 'ground_pass' });
        if (!e || e.pComp < FIRST_TIME_MIN_COMPLETION) continue;
        const gain = e.epv + FIRST_TIME_TEMPO_EDGE - hold;
        if (gain > margin) {
          options.push({ kind: 'backheel_pass', targetIdx: j, gain, meet: null });
          break;
        }
      }
    }

    // one-touch: the wall return into the passer's run, or the third man (forward first after a regain)
    if (roll('one_touch') < chance('one_touch', false, depth) * verticalBoost) {
      let best: Option | null = null;
      const pressureEdge = 1 + resolveCarrierPressure01(nearestOpponent(opps, at.x, at.y).d);
      for (let j = 1; j < team.length; j += 1) {
        if (j === receiverIdx) continue;
        const m = team[j];
        // no A -> B -> A -> B ping-pong: the man who gave the last one-touch ball back is not found again
        if (tp.chain && tp.chain.isHome === isHome && chainLen >= 2 && j === tp.chain.lastIdx) continue;
        const d = Math.hypot(m.x - at.x, m.y - at.y);
        if (d < 0.07 || d > 0.3) continue;
        if (!isOnsideNow(state, isHome, m, at.x)) continue;
        const isWall = j === passerIdx && (m.postPassMoveTimer ?? 0) > 0;
        const md = getAttackDepth(isHome, m.x);
        if (!isWall && md < depth - 0.03) continue;
        if (inTransition && accent.transitionVertical >= 0.6 && md < depth + 0.02) continue;
        const spinTo = isWall ? resolveGiveAndGoReturnPoint(m, state.simTime) : null;
        const to = spinTo ?? leadPoint(m, isWall ? 0.4 : 0.25);
        const e = firstTimePassEpv({ state, isHome, proxy, mate: m, dest: to, flightType: 'ground_pass' });
        if (!e || e.pComp < FIRST_TIME_MIN_COMPLETION) continue;
        const gain = e.epv + FIRST_TIME_TEMPO_EDGE * pressureEdge - hold + (spinTo ? GIVE_AND_GO_WALL_EDGE : 0);
        if (gain > margin && (!best || gain > best.gain)) best = { kind: 'one_touch', targetIdx: j, gain, meet: null };
      }
      // v12.54 the same ball played away from where his head points: the no-look disguise
      if (best && passSkill >= CREATIVE_TOUCH_MIN_SKILL + 0.15) {
        const mate = team[best.targetIdx];
        let da = Math.abs(Math.atan2(mate.y - at.y, mate.x - at.x) - receiver.facingAngle);
        da %= Math.PI * 2;
        if (da > Math.PI) da = Math.PI * 2 - da;
        if (da >= NO_LOOK_MIN_ANGLE && roll('no_look_disguise_pass') < chance('no_look_disguise_pass', false, depth)) {
          best = { kind: 'no_look_disguise_pass', targetIdx: best.targetIdx, gain: best.gain + NO_LOOK_EDGE, meet: null };
        }
      }
      if (best) options.push(best);
    }
  }

  if (options.length === 0) return;
  // v12.54 a finish first; otherwise every touch he saw competes on its EPV gain over stopping it
  const finish = options.find((o) => o.targetIdx < 0);
  let pick = finish ?? options[0];
  if (!finish) for (const o of options) if (o.gain > pick.gain) pick = o;
  tp.plan = {
    isHome,
    receiverIdx,
    kind: pick.kind,
    targetIdx: pick.targetIdx,
    flightSeq: seq,
    epvGain: pick.gain,
    meet: pick.meet,
    escape: pick.escape ?? null,
  };
}

function flickArc(dist: number): number {
  return clamp(lerp(FLICK_ARC_MIN, FLICK_ARC_MAX, (dist - 0.1) / 0.24), FLICK_ARC_MIN, FLICK_ARC_MAX);
}

/** The dummy: the decoy steps over it and lets it run on to the team-mate behind (no touch). */
function stepDummyLeave(state: PitchSimState, plan: FirstTimePlan): void {
  const ball = state.ball;
  const team = teamOf(state, plan.isHome);
  const decoy = team[plan.receiverIdx];
  const mate = team[plan.targetIdx];
  if (!decoy || !mate || ball.passTargetIdx !== plan.receiverIdx) return;
  if (Math.hypot(ball.x - decoy.x, ball.y - decoy.y) > DUMMY_TRIGGER_DIST) return;
  // time for the free roll to reach him (v12.50 real rolling model, metres)
  const s0 = meterSpeed(ball.vx, ball.vy);
  const distM = meterDist(mate.x - ball.x, mate.y - ball.y);
  const tReach = rollTimeToDistance(s0, distM);
  const tp = getTeamplayState(state);
  if (!Number.isFinite(tReach) || rollSpeedAtDistance(s0, distM) < 1.5) {
    tp.plan = null;
    return;
  }
  // the ball runs on untouched: same rigid body, new receiver, the flight just lasts longer
  ball.passTargetIdx = plan.targetIdx;
  ball.destX = mate.x;
  ball.destY = mate.y;
  ball.flightDuration = Math.max(ball.flightDuration, ball.flightElapsed + tReach + 0.3);
  ball.flightProgress = clamp(ball.flightElapsed / ball.flightDuration, 0, 0.999);
  ball.flightPath = [];
  ball.receptionWindow = 0;
  setAgentPose(decoy, 'dummy_leave', 0.42, 'feint_ghost');
  // his marker bought it
  const opps = teamOf(state, !plan.isHome);
  const marker = nearestOpponent(opps, decoy.x, decoy.y);
  if (marker.idx > 0 && marker.d < DUMMY_MARKED_RADIUS + 0.02) {
    opps[marker.idx].wrongFootedTimer = Math.max(opps[marker.idx].wrongFootedTimer, DUMMY_WRONG_FOOT_SEC);
  }
  // the decoy spins off into space behind his marker
  decoy.postPassMoveTimer = Math.max(decoy.postPassMoveTimer ?? 0, 1.1);
  const stats = getTeamplayStats(state, plan.isHome);
  stats.dummies += 1;
  stats.firstTimeTouches += 1;
  calloutFor(state, plan.isHome, 'dummy_leave', decoy);
  // the man behind reads it too: he may play it first time himself (next scan)
  tp.plan = null;
  tp.scannedSeq = -1;
}

/**
 * Header / volley: the receiver meets the dropping ball in the air (head / raised boot within reach
 * at knee-to-head height). The pass is completed there and then and the ball is played on from the
 * height it was met at. A ball he does not get under in time is taken normally when it lands.
 */
function stepAerialFirstTime(state: PitchSimState, plan: FirstTimePlan, recordLiveShot: RecordLiveShotFn): void {
  const ball = state.ball;
  const tp = getTeamplayState(state);
  const meet = plan.meet;
  if (!meet || ball.passTargetIdx !== plan.receiverIdx || ball.passTargetTeamIsHome !== plan.isHome) return;
  const team = teamOf(state, plan.isHome);
  const receiver = team[plan.receiverIdx];
  if (!receiver) return;
  const d = Math.hypot(ball.x - receiver.x, ball.y - receiver.y);
  if (d > AERIAL_TOUCH_REACH || ball.z < KNOCKDOWN_MIN_Z - 0.02 || ball.z > AERIAL_MEET_MAX_Z + 0.04) {
    // too late: the ball has dropped past head height without him -> a normal reception on landing
    if (ball.flightElapsed > meet.t + 0.2 && ball.z < KNOCKDOWN_MIN_Z - 0.02) tp.plan = null;
    return;
  }
  const opps = teamOf(state, !plan.isHome);
  // an opponent going up with him: no clean first-time contact (the aerial duel is left to the physics)
  if (nearestOpponent(opps, ball.x, ball.y).d < 0.02) {
    tp.plan = null;
    return;
  }
  // Law 11: the picture frozen when the ball was played still has him onside
  const snap = state.passOffsideSnapshot;
  if (snap && snap.attackIsHome === plan.isHome && snap.offsideIdxs.includes(receiver.slotIndex)) {
    tp.plan = null;
    return;
  }
  const receivedFrom = ball.lastTouchIdx ?? -1;
  // the pass he meets is complete (same side); his header / volley is the touch that follows
  state.stats.passesCompleted += 1;
  if (plan.isHome) state.stats.touchesBySlotHome[receiver.slotIndex] += 1;
  else state.stats.touchesBySlotAway[receiver.slotIndex] += 1;
  state.possessionIsHome = plan.isHome;
  ball.receptionWindow = 0;
  tp.plan = null;
  if (!playFirstTime(state, plan, receiver, receivedFrom, recordLiveShot)) {
    // nothing on any more: he cushions it down (a real touch, kept by his side)
    launchBallFlight({
      state,
      flightType: 'ground_pass',
      fromX: ball.x,
      fromY: ball.y,
      toX: clamp(receiver.x + Math.cos(receiver.heading) * 0.02, 0.03, 0.97),
      toY: clamp(receiver.y + Math.sin(receiver.heading) * 0.02, 0.03, 0.97),
      targetTeamIsHome: plan.isHome,
      targetIdx: receiver.slotIndex,
      passerIsHome: plan.isHome,
      passerIdx: receiver.slotIndex,
      speedOverride: 0.2,
    });
    setAgentPose(receiver, 'chest_trap', 0.3, 'none');
  }
}

function calloutFor(state: PitchSimState, isHome: boolean, kind: FirstTimeKind, at: PlayerAgentState) {
  const tp = getTeamplayState(state);
  if (tp.calloutCooldown > 0 || state.activeCallout) return;
  tp.calloutCooldown = TEAMPLAY_CALLOUT_COOLDOWN;
  triggerPitchCallout(state, CALLOUT_LABEL[kind], at.x, at.y, isHome, kind === 'one_touch' ? 'wall_pass_pulse' : 'flick_arc', 1.05);
}

/** Per-step housekeeping (callout cooldown). */
export function stepTeamplayTimers(state: PitchSimState, dt: number): void {
  const tp = state.teamplay;
  if (tp && tp.calloutCooldown > 0) tp.calloutCooldown = Math.max(0, tp.calloutCooldown - dt);
}

function bumpChain(state: PitchSimState, isHome: boolean, passerIdx: number, receivedFromIdx: number) {
  const tp = getTeamplayState(state);
  const stats = getTeamplayStats(state, isHome);
  const continuing = tp.chain && tp.chain.isHome === isHome && tp.chain.lastIdx === receivedFromIdx;
  const length = continuing && tp.chain ? tp.chain.length + 1 : 1;
  tp.chain = { isHome, length, lastIdx: passerIdx };
  if (length === 2) stats.chains2 += 1;
  if (length === 3) stats.chains3 += 1;
  if (length === 4) stats.chains4 += 1;
  stats.longestChain = Math.max(stats.longestChain, length);
  // v12.76 a first-time move strung together in his own half (the build-up's Wengerball)
  const passer = teamOf(state, isHome)[passerIdx];
  if (length >= 2 && passer && getAttackDepth(isHome, passer.x) < 0.5) {
    state.stats.buildupCombos = (state.stats.buildupCombos ?? 0) + 1;
  }
}

/**
 * Plays the planned first-time touch from where the ball is now (at his feet, or in the air for a
 * header / volley). Returns false when it is no longer on (the caller falls back to a normal touch).
 */
function playFirstTime(
  state: PitchSimState,
  plan: FirstTimePlan,
  receiver: PlayerAgentState,
  receivedFrom: number,
  recordLiveShot: RecordLiveShotFn,
): boolean {
  const ball = state.ball;
  const tp = getTeamplayState(state);
  const isHome = plan.isHome;
  const team = teamOf(state, isHome);
  const opps = teamOf(state, !isHome);
  const stats = getTeamplayStats(state, isHome);

  // finishes
  if (
    plan.kind === 'chip_dink' ||
    plan.kind === 'diving_tap_in' ||
    plan.kind === 'first_time_volley' ||
    plan.kind === 'first_time_header'
  ) {
    if (getAttackDepth(isHome, ball.x) < MIN_OPEN_PLAY_SHOT_DEPTH || isZeroAngleShotSpot(ball.x, ball.y, isHome)) return false;
    const style =
      plan.kind === 'chip_dink'
        ? 'chip_lob'
        : plan.kind === 'diving_tap_in'
          ? 'low_driven'
          : plan.kind === 'first_time_header'
            ? 'power_header'
            : 'first_time_volley';
    const strikeZ = ball.z;
    state.carrierHoldTimer = 0;
    state.carrierDecisionDelay = 0.36;
    receiver.lastActionId = 'uni_shoot';
    launchOpenPlayShotOnGoal(state, receiver, isHome, style, recordLiveShot, plan.kind === 'diving_tap_in' ? 0.12 : 0.08);
    if (plan.kind === 'chip_dink') {
      setAgentPose(receiver, 'chip_dink', 0.36, 'none');
      stats.chips += 1;
    } else if (plan.kind === 'diving_tap_in') {
      setAgentPose(receiver, 'diving_tap_in', 0.4, 'none');
      stats.divingTapIns += 1;
    } else if (plan.kind === 'first_time_header') {
      // the leap and the snap of the neck (a low one is met with a full-length dive)
      const pose = resolveSpecialStrikePose(state, receiver, 'power_header', strikeZ, 'header_jump');
      setAgentPose(receiver, pose, pose === 'header_jump' ? 0.52 : 0.5, 'header_shock');
      stats.headers += 1;
    } else {
      setAgentPose(receiver, 'volley_kick', 0.32, 'volley_spark');
      stats.volleys += 1;
    }
    stats.firstTimeTouches += 1;
    tp.chain = null;
    calloutFor(state, isHome, plan.kind, receiver);
    return true;
  }

  const mate = team[plan.targetIdx];
  if (!mate || plan.targetIdx === receiver.slotIndex) return false;
  if (!isOnsideNow(state, isHome, mate, ball.x)) return false;

  let to: SimVec2;
  let flightType: BallFlightType = 'ground_pass';
  let maxArcZ: number | undefined;
  let speed = ONE_TOUCH_PASS_SPEED;
  if (plan.kind === 'first_time_flick') {
    to = leadPoint(mate, FLICK_RUNNER_LEAD_SEC);
    if (!isFlickRaceWon(mate, to, opps)) return false;
    flightType = 'through_ball';
    maxArcZ = flickArc(Math.hypot(to.x - ball.x, to.y - ball.y));
    speed = 0.46;
  } else if (plan.kind === 'knockdown_header') {
    // nodded down from head height into his path: it drops, bounces once and sits up for him
    to = leadPoint(mate, 0.15);
    speed = 0.3;
  } else if (plan.kind === 'backheel_pass') {
    to = leadPoint(mate, 0.3);
    speed = 0.42;
  } else if (plan.kind === 'chest_layoff_drop') {
    // v12.54 off the chest it drops to his feet and is side-footed softly into the man's stride
    to = leadPoint(mate, 0.2);
    speed = 0.3;
  } else if (plan.kind === 'scoop_chip_through') {
    to = leadPoint(mate, SCOOP_LEAD_SEC);
    if (!isFlickRaceWon(mate, to, opps)) return false;
    flightType = 'through_ball';
    maxArcZ = SCOOP_ARC_Z;
    speed = 0.4;
  } else if (plan.kind === 'outside_boot_through') {
    to = leadPoint(mate, OUTSIDE_BOOT_LEAD_SEC);
    if (!isFlickRaceWon(mate, to, opps)) return false;
    flightType = 'through_ball';
    speed = 0.52;
  } else if (plan.escape) {
    // v12.46 the escape ball: the relay to the third man, the half-turn ball, the direct ball in behind
    const esc = plan.escape;
    const lead = leadPoint(mate, esc.leadSec);
    to =
      esc.principle === 'diagonal_45_direct_behind'
        ? { x: clamp(lead.x + (isHome ? 0.04 : -0.04), 0.05, 0.95), y: lead.y }
        : lead;
    flightType = esc.flightType;
    maxArcZ = esc.maxArcZ;
    speed = esc.speed;
    if (esc.principle === 'diagonal_45_direct_behind' && !isFlickRaceWon(mate, to, opps)) return false;
  } else {
    const spinTo = mate.slotIndex === receivedFrom ? resolveGiveAndGoReturnPoint(mate, state.simTime) : null;
    to = spinTo ?? leadPoint(mate, mate.slotIndex === receivedFrom ? 0.4 : 0.25);
  }
  // a last look: nobody stepped into the lane since he read it
  const lane = evaluatePassLaneSafety({ x: ball.x, y: ball.y }, to, opps, doctrineOf(state, !isHome), flightType !== 'ground_pass');
  if (
    lane < 0.45 &&
    plan.kind !== 'first_time_flick' &&
    plan.kind !== 'scoop_chip_through' &&
    plan.escape?.principle !== 'diagonal_45_direct_behind'
  ) {
    return false;
  }

  // v12.57 a first-time ball is struck without settling it: the passer's technique and the man on him
  // decide how close it goes (v12.56 it went to the exact spot every time, whoever struck it)
  {
    const tight = nearestOpponent(opps, receiver.x, receiver.y);
    const pressure01 = tight.idx > 0 ? clamp((0.07 - tight.d) / 0.07, 0, 1) : 0;
    const err = Math.min(
      PASS_ERROR_MAX,
      resolvePassExecutionError(receiver, flightType, pressure01, mate.slotIndex) *
        FIRST_TIME_PASS_ERROR_MULT *
        resolvePassErrorDraw(hashUnit(`fterr|${state.rngState}|${ball.touchSeq ?? 0}|${receiver.slotIndex}`)),
    );
    if (err > 0.0015) {
      const ang = hashUnit(`fterrA|${state.rngState}|${ball.touchSeq ?? 0}|${receiver.slotIndex}`) * Math.PI * 2;
      to = { x: clamp(to.x + Math.cos(ang) * err, 0.03, 0.97), y: clamp(to.y + Math.sin(ang) * err, 0.05, 0.95) };
    }
  }
  if (flightType === 'through_ball') {
    // measured from the ball he strikes it off (the flight's origin)
    const tdx = to.x - ball.x;
    const tdy = to.y - ball.y;
    const td = Math.hypot(tdx, tdy);
    if (td > FIRST_TIME_THROUGH_MAX_DIST) {
      const k = FIRST_TIME_THROUGH_MAX_DIST / td;
      to = { x: ball.x + tdx * k, y: ball.y + tdy * k };
    }
  }
  state.stats.passesAttempted += 1;
  recordProgressivePassXt(state, isHome, ball.x, ball.y, to.x, to.y);
  state.lastPasserIsHome = isHome;
  state.lastPasserIdx = receiver.slotIndex;
  state.carrierHoldTimer = 0;
  state.carrierDecisionDelay = 0.3;
  receiver.lastActionId = 'uni_pass';
  // he spins off after his touch; a marker who stood off him is caught flat-footed
  receiver.postPassMoveTimer = Math.max(receiver.postPassMoveTimer ?? 0, 1.0);
  const marker = nearestOpponent(opps, receiver.x, receiver.y);
  if (marker.idx > 0 && marker.d < 0.07) {
    opps[marker.idx].wrongFootedTimer = Math.max(opps[marker.idx].wrongFootedTimer, 0.32);
  }
  launchBallFlight({
    state,
    flightType,
    fromX: receiver.x,
    fromY: receiver.y,
    toX: to.x,
    toY: to.y,
    targetTeamIsHome: isHome,
    targetIdx: mate.slotIndex,
    passerIsHome: isHome,
    passerIdx: receiver.slotIndex,
    speedOverride: speed,
    maxArcZ,
    arcColor: plan.kind === 'first_time_flick' || plan.kind === 'scoop_chip_through' ? '#38bdf8' : '#34d399',
    passPattern: plan.kind === 'one_touch' ? 'one_two_wall' : null,
  });
  stats.firstTimeTouches += 1;
  if (plan.kind === 'backheel_pass') {
    setAgentPose(receiver, 'backheel_pass', 0.3, 'flick_arc');
    stats.backheels += 1;
  } else if (plan.kind === 'first_time_flick') {
    setAgentPose(receiver, 'first_time_flick', 0.3, 'flick_arc');
    stats.flicks += 1;
  } else if (plan.kind === 'chest_layoff_drop') {
    setAgentPose(receiver, 'chest_layoff_drop', 0.4, 'none');
    stats.chestLayoffs += 1;
  } else if (plan.kind === 'scoop_chip_through') {
    setAgentPose(receiver, 'scoop_chip_through', 0.33, 'flick_arc');
    stats.scoopChips += 1;
  } else if (plan.kind === 'outside_boot_through') {
    setAgentPose(receiver, 'outside_boot_through', 0.33, 'none');
    stats.outsideBoots += 1;
  } else if (plan.kind === 'no_look_disguise_pass') {
    setAgentPose(receiver, 'no_look_disguise_pass', 0.35, 'none');
    stats.noLooks += 1;
    stats.oneTouchPasses += 1;
    // the men round the lane read his eyes, not the ball: a beat late to step in
    for (let o = 1; o < opps.length; o += 1) {
      const od = opps[o];
      if (od.sentOff) continue;
      const seg = pointToSegmentDistance(od.x, od.y, ball.x, ball.y, to.x, to.y);
      if (seg.dist < 0.06 && seg.proj > 0 && seg.proj < 1) {
        od.wrongFootedTimer = Math.max(od.wrongFootedTimer, NO_LOOK_FREEZE_SEC);
      }
    }
  } else if (plan.kind === 'knockdown_header') {
    setAgentPose(receiver, 'knockdown_header', 0.39, 'header_shock');
    stats.knockdowns += 1;
    // the team-mate it is nodded to hits it first time if he is in range
    if (getAttackDepth(isHome, to.x) >= MIN_OPEN_PLAY_SHOT_DEPTH && !isZeroAngleShotSpot(to.x, to.y, isHome)) {
      const seq = ball.touchSeq ?? 0;
      tp.plan = {
        isHome,
        receiverIdx: mate.slotIndex,
        kind: 'first_time_volley',
        targetIdx: -1,
        flightSeq: seq,
        epvGain: 0.03,
        meet: null,
      };
      tp.scannedSeq = seq;
    }
  } else {
    stats.oneTouchPasses += 1;
  }
  // v12.46 the escape touch: a half-turn starts a relay of its own (the relay balls complete theirs)
  if (plan.escape) {
    const escStats = getPressEscapeStats(state, isHome);
    if (plan.escape.principle === 'open_body_behind_one_touch') escStats.openBodyOneTouches += 1;
    if (plan.escape.starts) {
      notePressEscapePass({
        state,
        isHome,
        passerIdx: receiver.slotIndex,
        receiverIdx: mate.slotIndex,
        read: { principle: plan.escape.principle, bonus: 0, thirdIdx: mate.slotIndex },
      });
    }
  }
  bumpChain(state, isHome, receiver.slotIndex, receivedFrom);
  // v15.5 the quick one-touch football has opened them up near the box: that is the highlight
  if (
    state.liveResolve &&
    getAttackDepth(isHome, to.x) >= COMBINATION_MOMENT_MIN_DEPTH &&
    isCombination(readMove(state, isHome))
  ) {
    beginLiveMoment(state, 'box_combo', isHome, mate.slotIndex, estimateLiveShotXg({ isHome, x: to.x, y: to.y }));
  }
  calloutFor(state, isHome, plan.kind, receiver);
  return true;
}

/** v15.5 a one-touch move is shown in slow motion once its ball goes in this deep (about 19 m out). */
export const COMBINATION_MOMENT_MIN_DEPTH = 0.82;

/**
 * At the reception: play the planned first-time touch instead of trapping it. Returns true when it
 * was played (the caller then skips the normal decision delay).
 */
export function executeFirstTimeTouch(params: {
  state: PitchSimState;
  receiver: PlayerAgentState | undefined;
  newTeam: boolean;
  prevTeam: boolean;
  passerSlot?: number;
  recordLiveShot: RecordLiveShotFn;
}): boolean {
  const { state, receiver, newTeam, prevTeam, recordLiveShot } = params;
  const tp = getTeamplayState(state);
  const plan = tp.plan;
  const ball = state.ball;
  if (!receiver || newTeam !== prevTeam || state.director || state.restart) return false;
  const seq = ball.touchSeq ?? 0;
  // Law 11 again at the touch: the picture frozen when the ball was played still has him onside
  const snap = state.passOffsideSnapshot;
  if (snap && snap.attackIsHome === newTeam && snap.offsideIdxs.includes(receiver.slotIndex)) {
    tp.plan = null;
    return false;
  }
  if (plan && plan.isHome === newTeam && plan.receiverIdx === receiver.slotIndex && seq === plan.flightSeq + 1) {
    tp.plan = null;
    // a dummy never touches it; a header / volley that was not met in the air is just taken
    if (plan.kind === 'dummy_leave' || plan.meet) return false;
    return playFirstTime(state, plan, receiver, params.passerSlot ?? -1, recordLiveShot);
  }
  if (plan && plan.flightSeq + 1 < seq) tp.plan = null;
  return lateFinishRead(state, receiver, newTeam, params.passerSlot ?? -1, recordLiveShot);
}

/**
 * A finisher's late read at the touch itself (the picture changed after his first look): the keeper
 * has come out at him -> dink it; a fast low ball across the six-yard area -> slide in at the far post.
 */
function lateFinishRead(
  state: PitchSimState,
  receiver: PlayerAgentState,
  isHome: boolean,
  passerIdx: number,
  recordLiveShot: RecordLiveShotFn,
): boolean {
  const ball = state.ball;
  const tp = getTeamplayState(state);
  const seq = ball.touchSeq ?? 0;
  if (receiver.slotIndex === 0 || seq !== tp.trackSeq + 1) return false;
  const depth = getAttackDepth(isHome, ball.x);
  if (depth < MIN_OPEN_PLAY_SHOT_DEPTH || isZeroAngleShotSpot(ball.x, ball.y, isHome)) return false;
  const opps = teamOf(state, !isHome);
  const gk = opps[0];
  const doctrine = doctrineOf(state, isHome);
  const accent = resolveTacticIdentityProfile(doctrine, readTeamGear(state, isHome)).firstTime;
  const understanding = resolveFirstTimeUnderstanding(receiver, passerIdx, doctrine);
  const skill = resolveFirstTimeSkill(receiver, true);
  const roll = (kind: FirstTimeKind) => hashUnit(`late|${state.homeTeamId}|${state.awayTeamId}|${state.rngState}|${seq}|${kind}`);
  const chance = (kind: FirstTimeKind) =>
    resolveFirstTimeChance({ kind, accent, skill, understanding, depth, chainLength: 0 });
  let kind: FirstTimeKind | null = null;
  const fromWide = Math.abs(ball.originY - 0.5) > TAP_IN_WIDE_ORIGIN && getAttackDepth(isHome, ball.originX) >= 0.7;
  if (
    depth >= TAP_IN_MIN_DEPTH &&
    Math.abs(ball.y - 0.5) <= TAP_IN_MAX_LATERAL &&
    fromWide &&
    tp.trackSpeed > TAP_IN_MIN_SPEED &&
    roll('diving_tap_in') < chance('diving_tap_in')
  ) {
    kind = 'diving_tap_in';
  } else if (
    gk &&
    depth >= 0.78 &&
    getAttackDepth(!isHome, gk.x) >= CHIP_KEEPER_OFF_LINE &&
    Math.hypot(gk.x - ball.x, gk.y - ball.y) < CHIP_KEEPER_DIST &&
    roll('chip_dink') < chance('chip_dink')
  ) {
    kind = 'chip_dink';
  }
  if (!kind) return false;
  return playFirstTime(
    state,
    { isHome, receiverIdx: receiver.slotIndex, kind, targetIdx: -1, flightSeq: seq - 1, epvGain: 0.04, meet: null },
    receiver,
    passerIdx,
    recordLiveShot,
  );
}

/** A normal (trapped) reception breaks a one-touch chain. */
export function noteTrappedReception(state: PitchSimState): void {
  const tp = state.teamplay;
  if (tp) tp.chain = null;
}

/** A box finish struck this soon after receiving a fast low ball from wide counts as met first time. */
export const TAP_IN_FINISH_WINDOW_SEC = 0.9;

/**
 * Finish signature of an open-play box shot the carrier just struck (pose only - style, flight and
 * the never-scoring guard are the shot's own): a `chip_lob` over a keeper who has come off his line
 * at him is the chip_dink; a low finish at the far-post band, struck straight off a fast low cross /
 * cut-back from wide, is the diving_tap_in slide.
 */
export function stepFinishSignature(state: PitchSimState): void {
  const ball = state.ball;
  const shot = state.openPlayShot;
  if (!shot || shot.resolved || state.director || ball.flightType !== 'shot' || ball.flightElapsed > 0.12) return;
  const tp = getTeamplayState(state);
  const seq = ball.touchSeq ?? 0;
  if (tp.finishSeq === seq) return;
  tp.finishSeq = seq;
  const isHome = shot.isHome;
  if (ball.lastTouchTeamIsHome !== isHome || ball.lastTouchIdx === null) return;
  const shooter = teamOf(state, isHome)[ball.lastTouchIdx];
  if (!shooter || shooter.slotIndex === 0) return;
  if (shooter.spriteAction === 'chip_dink' || shooter.spriteAction === 'diving_tap_in') return;
  const stats = getTeamplayStats(state, isHome);
  const gk = teamOf(state, !isHome)[0];
  const ox = ball.originX;
  const oy = ball.originY;
  if (
    ball.shotStyle === 'chip_lob' &&
    gk &&
    getAttackDepth(!isHome, gk.x) >= CHIP_KEEPER_OFF_LINE &&
    Math.hypot(gk.x - ox, gk.y - oy) < CHIP_KEEPER_DIST
  ) {
    setAgentPose(shooter, 'chip_dink', 0.36, 'none');
    stats.chipFinishes += 1;
    calloutFor(state, isHome, 'chip_dink', shooter);
    return;
  }
  const lowFinish = ball.shotStyle === 'low_driven' || ball.shotStyle === 'first_time_volley';
  const fromWide =
    Math.abs(tp.trackOriginY - 0.5) > TAP_IN_WIDE_ORIGIN && getAttackDepth(isHome, tp.trackOriginX) >= 0.7;
  if (
    lowFinish &&
    ball.originZ < 0.08 &&
    getAttackDepth(isHome, ox) >= TAP_IN_MIN_DEPTH &&
    Math.abs(oy - 0.5) <= TAP_IN_MAX_LATERAL &&
    seq - tp.trackSeq <= 4 &&
    fromWide &&
    tp.trackSpeed > TAP_IN_MIN_SPEED &&
    state.simTime - tp.trackTime <= TAP_IN_FINISH_WINDOW_SEC
  ) {
    setAgentPose(shooter, 'diving_tap_in', 0.4, 'none');
    stats.tapInFinishes += 1;
    calloutFor(state, isHome, 'diving_tap_in', shooter);
  }
}

// ----------------------------------------------------------------------------
// Director signature team play (pose / FX overlay on the fixed-score routes)
// ----------------------------------------------------------------------------

function directorSignatureEligible(state: PitchSimState): boolean {
  const cue = state.director;
  if (!cue) return false;
  const doctrine = doctrineOf(state, cue.isHomeAttack);
  if (doctrine.teamChemistry >= DIRECTOR_SIGNATURE_MIN_CHEM) return true;
  const team = teamOf(state, cue.isHomeAttack);
  const involved = [cue.scorerIdx, cue.assisterIdx].filter((i) => i > 0 && i < team.length);
  if (involved.length === 0) return false;
  const avgIq = involved.reduce((s, i) => s + resolveAgentFootballIq(team[i].profile), 0) / involved.length;
  return avgIq >= DIRECTOR_SIGNATURE_MIN_IQ;
}

/**
 * A side with the chemistry (>= 72) or the minds (avg IQ >= 82) plays its highlight routes with its
 * signature: the assist is a backheel / flick / knock-down in the side's colours and the finish a dink
 * or a diving tap-in when the route's shot is one. Pose and FX only - the route, its physics, the
 * onside assist and the fixed score are the Director's own.
 */
export function stepDirectorSignatureTeamplay(state: PitchSimState): void {
  const cue = state.director;
  const tp = getTeamplayState(state);
  if (!cue) {
    tp.directorKey = null;
    return;
  }
  // a 1v1 for a vertical side with the minds for it: more often than not the finish is dinked over
  // the keeper coming off his line. Read once, as soon as the highlight is cued and before its shot is
  // chosen (a style the Director already finishes with; the goal and its minute stay its own).
  if (tp.styleKey !== cue.key) {
    tp.styleKey = cue.key;
    const vertical = doctrineOf(state, cue.isHomeAttack).tactic;
    if (
      cue.shotStyle === null &&
      cue.outcome === 'goal' &&
      (cue.pattern === 'through_ball_1v1' || cue.pattern === 'high_press_counter') &&
      (vertical === 'gegenpressing' || vertical === 'counter') &&
      directorSignatureEligible(state) &&
      hashUnit(`${cue.key}|${state.rngState}|dink`) < DIRECTOR_DINK_SHARE
    ) {
      cue.shotStyle = 'chip_lob';
    }
  }
  const ball = state.ball;
  const seq = ball.touchSeq ?? 0;
  if (tp.directorSeq === seq) return;
  tp.directorSeq = seq;
  if ((cue.stage !== 'execute_route' && cue.stage !== 'shot_flight') || !directorSignatureEligible(state)) return;
  if (ball.lastTouchTeamIsHome !== cue.isHomeAttack || ball.lastTouchIdx === null) return;
  if (tp.directorKey !== cue.key) {
    tp.directorKey = cue.key;
    tp.directorSteps = 0;
  }
  if (tp.directorSteps >= 3) return;
  const team = teamOf(state, cue.isHomeAttack);
  const toucher = team[ball.lastTouchIdx];
  if (!toucher || toucher.slotIndex === 0) return;
  const tactic = doctrineOf(state, cue.isHomeAttack).tactic;
  const stats = getTeamplayStats(state, cue.isHomeAttack);
  // the assist into the scorer
  if (
    cue.stage === 'execute_route' &&
    ball.lastTouchIdx === cue.assisterIdx &&
    ball.passTargetIdx === cue.scorerIdx &&
    ball.flightType !== 'shot' &&
    ball.ownerIdx === null
  ) {
    const scorer = team[cue.scorerIdx];
    const behind =
      scorer && (scorer.x - toucher.x) * Math.cos(toucher.heading) + (scorer.y - toucher.y) * Math.sin(toucher.heading) < 0;
    const aerialIn = ball.z > 0.12;
    const pose = aerialIn
      ? 'knockdown_header'
      : behind
        ? 'backheel_pass'
        : tactic === 'gegenpressing' || tactic === 'counter'
          ? 'first_time_flick'
          : tactic === 'possession' || tactic === 'balanced'
            ? 'backheel_pass'
            : null;
    if (pose) {
      setAgentPose(toucher, pose, 0.32, pose === 'knockdown_header' ? 'header_shock' : 'flick_arc');
      tp.directorSteps += 1;
      stats.directorSignatures += 1;
    }
    return;
  }
  // the finish
  if (ball.lastTouchIdx === cue.scorerIdx && ball.flightType === 'shot') {
    const style = ball.shotStyle;
    const depth = getAttackDepth(cue.isHomeAttack, toucher.x);
    // the slide is for a ball across the goal (cut-back / low cross / scramble), not a 1v1 finish
    const acrossGoal =
      cue.scrambleMode === 'tap_in' ||
      cue.scrambleMode === 'goalmouth_scramble' ||
      cue.pattern === 'cutback_finish' ||
      cue.pattern === 'wing_cross_header';
    const pose =
      style === 'chip_lob'
        ? 'chip_dink'
        : acrossGoal && depth >= TAP_IN_MIN_DEPTH && ball.z < 0.08 && style !== 'power_header'
          ? 'diving_tap_in'
          : null;
    if (pose) {
      setAgentPose(toucher, pose, pose === 'chip_dink' ? 0.36 : 0.4, 'none');
      tp.directorSteps += 1;
      stats.directorSignatures += 1;
    }
  }
}
