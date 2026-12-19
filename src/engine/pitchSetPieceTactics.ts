import type { ManagerTraitId } from '../types/game';
import type { TacticId } from '../types/league';
import type {
  PitchCornerDefScheme,
  PitchCornerRoutineId,
  PitchFreeKickRoutineId,
  PitchFreeKickTier,
  PitchThrowInRoutineId,
} from './pitchSimTypes';

// ============================================================================
// v12.47 Set-piece tactics (pure planning: no sim state, no tactical-AI import)
// The restart engine asks these for a routine; lane safety / interception reads are handed in by the
// match engine (OpenPlayRestartHooks.laneEvaluator) so this file stays free of import cycles.
// ============================================================================

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/** A restart pass is only played into a lane at least this safe (and never one a defender cuts). */
/** v12.78 corner order weights per level: into the box (six-yard crowd) / short (2v1 at the flag). */
export const CORNER_ORDER_BOX_WEIGHT = 0.55;
export const CORNER_ORDER_SHORT_WEIGHT = 0.5;

export const RESTART_MIN_LANE_SAFETY = 0.52;
/** A normal throw-in option has to be this safe. */
export const THROW_IN_MIN_LANE_SAFETY = 0.55;
/** v12.47 one check-in beat (the receiver comes short) before the taker gives up on a short option. */
export const RESTART_CHECK_IN_WAIT_SEC = 0.4;

export interface RestartOptionRead {
  idx: number;
  /** 0..1 how open the passing lane is (evaluatePassLaneSafety) */
  laneSafety: number;
  /** where along the pass a defender gets to the ball first (null = nobody cuts it) */
  cutU: number | null;
  /** 0..1 room around the receiver on arrival (evaluateSpotClearance) */
  arrivalClearance: number;
  /** caller's own preference for this option (forward value, plan) */
  preference: number;
}

/**
 * v12.47 the safest acceptable option: a lane nobody cuts (cutU === null) and at least `minLaneSafety`
 * open. Returns null when every option is cut or too tight (the caller then waits for a check-in once,
 * or falls back to a back pass / long ball / box delivery).
 */
export function pickSafeRestartOption(
  options: readonly RestartOptionRead[],
  minLaneSafety: number = RESTART_MIN_LANE_SAFETY,
): RestartOptionRead | null {
  let best: RestartOptionRead | null = null;
  let bestScore = -Infinity;
  for (const o of options) {
    if (o.cutU !== null || o.laneSafety < minLaneSafety) continue;
    const score = o.laneSafety * 1.2 + o.arrivalClearance * 0.6 + o.preference;
    if (score > bestScore) {
      bestScore = score;
      best = o;
    }
  }
  return best;
}

// ----------------------------------------------------------------------------
// Corners
// ----------------------------------------------------------------------------

export const CORNER_ROUTINE_IDS: readonly PitchCornerRoutineId[] = [
  'inswing_six_yard_crowd',
  'near_post_flick_far_post',
  'screen_decoy_target_free',
  'short_corner_2v1_angle',
  'edge_box_volley',
  'quick_corner_surprise',
];

export interface CornerRoutinePlan {
  routine: PitchCornerRoutineId;
  /** played short (2v1 angle / quick surprise) or whipped in */
  delivery: 'cross' | 'short';
  /** 1 in-swinger, -1 out-swinger */
  swing: 1 | -1;
  /** which attacking zone the ball is aimed at (CORNER_ATTACK_ZONES index: 0 spot, 1 far, 2 near, 3 edge) */
  aimZone: 0 | 1 | 2 | 3;
  /** attackers who block the keeper / the markers instead of attacking the ball */
  screens: number;
  /** a near-post man flicks it on to the far post */
  flickOn: boolean;
}

/**
 * v12.47 corner routine from the manager's identity and the men on the pitch. A set-piece master and a
 * great crosser vary it; a wing bomber crowds the six-yard box with in-swingers; a tiki-taka side plays
 * it short for the 2v1 angle; a counter side keeps it simple; a big target pulls it to him (screens free
 * him); a clever taker (IQ 80+) takes ~10% quickly before the defence is set.
 */
export function planCornerTacticalRoutine(params: {
  tactic: TacticId;
  managerTraitId: ManagerTraitId | null;
  kickerCro: number;
  kickerIq: number;
  bestTargetAer: number;
  /** 0..1 doctrine set-piece focus */
  setPieceFocus: number;
  /** a free shooter at the box edge (sho) */
  edgeShooterSho: number;
  /** v12.78 the corner order's shift from the tactic's own lean (-2 short ... +2 into the box); 0 = none */
  setPieceShift?: number;
  /** uniform rolls in [0, 1) */
  roll: number;
  swingRoll: number;
  quickRoll: number;
}): CornerRoutinePlan {
  const { tactic, managerTraitId: trait, kickerCro, kickerIq, bestTargetAer, setPieceFocus } = params;
  if (kickerIq >= 80 && params.quickRoll < 0.1) {
    return { routine: 'quick_corner_surprise', delivery: 'short', swing: 1, aimZone: 0, screens: 0, flickOn: false };
  }
  const w: Record<Exclude<PitchCornerRoutineId, 'quick_corner_surprise'>, number> = {
    inswing_six_yard_crowd: 1,
    near_post_flick_far_post: 0.8,
    screen_decoy_target_free: 0.7,
    short_corner_2v1_angle: 0.32,
    edge_box_volley: 0.35,
  };
  if (trait === 'wing_bomber') w.inswing_six_yard_crowd += 1.1;
  if (trait === 'set_piece_master') {
    w.near_post_flick_far_post += 0.8;
    w.screen_decoy_target_free += 0.9;
    w.edge_box_volley += 0.35;
  }
  if (trait === 'tiki_taka' || tactic === 'possession') w.short_corner_2v1_angle += 0.9;
  if (tactic === 'counter') {
    w.inswing_six_yard_crowd += 0.5;
    w.short_corner_2v1_angle *= 0.4;
    w.edge_box_volley *= 0.5;
  }
  if (bestTargetAer >= 82) {
    w.screen_decoy_target_free += 0.7;
    w.inswing_six_yard_crowd += 0.3;
  }
  const cro = clamp((kickerCro - 65) / 25, 0, 1);
  w.near_post_flick_far_post += cro * 0.5;
  w.screen_decoy_target_free *= 0.6 + setPieceFocus * 0.8;
  w.near_post_flick_far_post *= 0.6 + setPieceFocus * 0.8;
  if (params.edgeShooterSho >= 80) w.edge_box_volley += 0.45;
  if (kickerCro < 62) w.short_corner_2v1_angle += 0.35;
  // v12.78 the corner order: into the box crowds the six-yard box and screens the target, short works
  // the 2v1 and the edge of the box
  const sp = clamp(params.setPieceShift ?? 0, -2, 2);
  if (sp > 0) {
    w.inswing_six_yard_crowd += CORNER_ORDER_BOX_WEIGHT * sp;
    w.screen_decoy_target_free *= 1 + 0.25 * sp;
    w.short_corner_2v1_angle *= Math.max(0.15, 1 - 0.4 * sp);
    w.edge_box_volley *= Math.max(0.3, 1 - 0.2 * sp);
  } else if (sp < 0) {
    w.short_corner_2v1_angle += CORNER_ORDER_SHORT_WEIGHT * -sp;
    w.edge_box_volley += 0.2 * -sp;
    w.inswing_six_yard_crowd *= Math.max(0.4, 1 + 0.25 * sp);
  }
  const entries = Object.entries(w) as [Exclude<PitchCornerRoutineId, 'quick_corner_surprise'>, number][];
  const total = entries.reduce((s, [, v]) => s + v, 0);
  let acc = 0;
  let routine: Exclude<PitchCornerRoutineId, 'quick_corner_surprise'> = 'inswing_six_yard_crowd';
  for (const [id, v] of entries) {
    acc += v / total;
    if (params.roll < acc) {
      routine = id;
      break;
    }
  }
  switch (routine) {
    case 'inswing_six_yard_crowd':
      return { routine, delivery: 'cross', swing: 1, aimZone: 0, screens: 1, flickOn: false };
    case 'near_post_flick_far_post':
      return { routine, delivery: 'cross', swing: params.swingRoll < 0.6 ? 1 : -1, aimZone: 2, screens: 0, flickOn: true };
    case 'screen_decoy_target_free':
      return { routine, delivery: 'cross', swing: params.swingRoll < 0.5 ? 1 : -1, aimZone: 1, screens: 2, flickOn: false };
    case 'short_corner_2v1_angle':
      return { routine, delivery: 'short', swing: 1, aimZone: 0, screens: 0, flickOn: false };
    case 'edge_box_volley':
    default:
      return { routine: 'edge_box_volley', delivery: 'cross', swing: -1, aimZone: 3, screens: 1, flickOn: false };
  }
}

export interface CornerDefensiveShape {
  scheme: PitchCornerDefScheme;
  /** keeper's depth off his line (attacking depth of the corner side): in-swinger stays on the line */
  keeperDepth: number;
  /** one man on the edge of the box for the second ball */
  edgeGuards: 1;
  /** forwards left upfield for the counter */
  counterOutlets: 1 | 2;
}

/**
 * v12.47 defending a corner: zonal (a catenaccio / defensive side, tall back line), man-to-man
 * (gegenpress / a short back line) or hybrid. The keeper holds his line against an in-swinger and comes
 * a step off it for an out-swinger. One man guards the edge, one or two stay up for the counter.
 */
export function planCornerDefensiveShape(params: {
  tactic: TacticId;
  managerTraitId: ManagerTraitId | null;
  /** average aer of the six best headers */
  defendersAer: number;
  swing: 1 | -1;
  protectUrgency: number;
  attackUrgency: number;
}): CornerDefensiveShape {
  const { tactic, managerTraitId: trait, defendersAer, swing } = params;
  let scheme: PitchCornerDefScheme = 'hybrid';
  if (trait === 'catenaccio' || trait === 'defensive_architect' || defendersAer >= 80) scheme = 'zonal';
  else if (tactic === 'gegenpressing' || trait === 'gegenpress_guru' || defendersAer < 70) scheme = 'man_to_man';
  const keeperDepth = swing === 1 ? 0.988 : 0.972;
  const counterOutlets: 1 | 2 =
    tactic === 'counter' || params.attackUrgency >= 0.45 ? (params.protectUrgency >= 0.5 ? 1 : 2) : 1;
  return { scheme, keeperDepth, edgeGuards: 1, counterOutlets };
}

// ----------------------------------------------------------------------------
// Free kicks
// ----------------------------------------------------------------------------

export interface FreeKickRoutinePlan {
  routine: PitchFreeKickRoutineId;
  /** direct shot only: the wall (3-4, players jump on the strike) */
  wallSize: number;
  /** attackers standing in the keeper's sightline / blocking markers */
  screens: number;
  /** direct free kick: the taker shoots (chip or strike) */
  shoot: boolean;
}

/** v12.47 the chance a direct free kick is chipped over the wall / laid off short. */
export const FREE_KICK_CHIP_SHARE = 0.22;
export const FREE_KICK_LAYOFF_SHARE = 0.15;

/**
 * v12.47 free-kick routine. Direct range: a 3-4 man wall that jumps, the strike with 1-2 screens in the
 * keeper's line, a chip over the wall (~22%) or a short lay-off for a better angle (~15%). Cross range
 * (and the 0.56-0.72 band out wide): a screen on the far side and an overload at the far post. From ~32m
 * out a two-stage routine (square ball, then the strike / delivery). Deeper: a safe build-up outlet.
 */
export function planFreeKickRoutine(params: {
  tier: PitchFreeKickTier;
  depth: number;
  yOffset: number;
  takerSho: number;
  takerIq: number;
  /** the direct free-kick shooting chance */
  shootChance: number;
  roll: number;
  routineRoll: number;
}): FreeKickRoutinePlan {
  const { tier, depth, yOffset, roll, routineRoll } = params;
  if (tier === 'direct') {
    const wallSize = depth >= 0.8 ? 4 : 3;
    if (routineRoll < FREE_KICK_LAYOFF_SHARE) return { routine: 'short_layoff', wallSize, screens: 1, shoot: false };
    if (depth < 0.76 && yOffset < 0.12) {
      // ~32m: a square ball first, then the strike / delivery
      if (routineRoll < FREE_KICK_LAYOFF_SHARE + 0.12) return { routine: 'two_stage', wallSize, screens: 1, shoot: false };
    }
    const shoot = roll < params.shootChance;
    if (shoot && routineRoll >= 1 - FREE_KICK_CHIP_SHARE && depth >= 0.78) {
      return { routine: 'chip_over_wall', wallSize, screens: 1, shoot: true };
    }
    return { routine: shoot ? 'direct_shot' : 'far_post_overload', wallSize, screens: params.takerIq >= 78 ? 2 : 1, shoot };
  }
  if (tier === 'cross' || (depth >= 0.56 && depth < 0.72 && yOffset >= 0.24)) {
    return { routine: 'far_post_overload', wallSize: tier === 'cross' ? 2 : 0, screens: 1, shoot: false };
  }
  return { routine: 'buildup_outlet', wallSize: 0, screens: 0, shoot: false };
}

// ----------------------------------------------------------------------------
// Throw-ins
// ----------------------------------------------------------------------------

/** v12.47 a long throw is on from this attacking depth, by a thrower with this much physique. */
export const LONG_THROW_MIN_DEPTH = 0.74;
export const LONG_THROW_MIN_PHY = 80;
export const LONG_THROW_SHARE = 0.7;

export interface ThrowInRoutinePlan {
  routine: PitchThrowInRoutineId;
  /** the specialist who comes over to take the long throw (else the nearest man) */
  throwerIdx: number | null;
}

/**
 * v12.47 throw-in routine: deep in their half the best long thrower (phy 80+) comes over and launches it
 * at the near post for a flick-on (~70% when one is on the pitch); otherwise three short options, each
 * only played into a lane at least 0.55 safe that nobody cuts.
 */
export function planThrowInRoutine(params: {
  depth: number;
  candidates: readonly { idx: number; phy: number }[];
  roll: number;
}): ThrowInRoutinePlan {
  if (params.depth >= LONG_THROW_MIN_DEPTH) {
    let best: { idx: number; phy: number } | null = null;
    for (const c of params.candidates) {
      if (c.phy < LONG_THROW_MIN_PHY) continue;
      if (!best || c.phy > best.phy || (c.phy === best.phy && c.idx < best.idx)) best = c;
    }
    if (best && params.roll < LONG_THROW_SHARE) return { routine: 'long_throw', throwerIdx: best.idx };
  }
  return { routine: 'normal', throwerIdx: null };
}
