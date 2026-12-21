/**
 * v12.85 the real-football motion library: 52 new bodies, each played only where it belongs.
 *
 * Every choice here is a body for a decision the engine has already made (the pass, the shot, the
 * first touch, the tackle, the save): the ball's flight, the outcome and the sim RNG are never
 * touched. The variant is picked from the situation (distance, pressure, the line, the ball's height
 * and pace, the player's technique) and a deterministic cosmetic roll the caller hands in, so 1x / 2x
 * / 4x and liveResolve / scripted halves stay identical.
 */
import type { PitchShotStyleId, PitchSpriteAction } from './pitchSimTypes';

export const V1285_MOTION_FAMILIES = {
  first_touch: [
    'trap_back_to_goal_hold',
    'trap_half_turn_open',
    'trap_berbatov_cushion',
    'trap_step_across_screen',
    'trap_drop_shoulder_receive',
    'trap_wedge_bounce',
    'trap_stride_push_on',
  ],
  dribble: [
    'line_ride_cut_in',
    'byline_drag_back',
    'sole_roll_split',
    'stutter_step_freeze',
    'body_swerve_lean',
    'winger_cut_inside',
    'head_up_scan_carry',
    'fake_cross_chop',
  ],
  shield: ['post_up_hold', 'post_spin_off_shoulder', 'post_layoff_one_touch', 'shield_arm_bar_run', 'shield_seal_line'],
  shooting: [
    'shot_finesse_curl',
    'shot_trivela_outside',
    'shot_knuckle_stab',
    'shot_chip_scoop',
    'shot_low_drive_laces',
    'shot_toe_poke',
    'shot_side_foot_place',
    'shot_cutback_sweep',
    'shot_half_volley',
    'shot_side_volley',
    'shot_header_downward',
    'shot_glancing_header',
    'shot_stretch_slide_finish',
    'shot_power_laces',
  ],
  passing: [
    'pass_early_cross',
    'pass_whipped_inswing',
    'pass_cutback_pull',
    'pass_driven_diagonal',
    'pass_lofted_long',
    'pass_first_time_side',
    'pass_low_driven_cross',
    'clearance_hoof_volley',
  ],
  defending: [
    'standing_poke_tackle',
    'standing_block_tackle',
    'clearance_header_power',
    'recovery_hook_tackle',
    'block_sideon_brace',
  ],
  keeper: ['gk_fingertip_post', 'gk_strong_parry', 'gk_reflex_block', 'gk_starfish_jump', 'gk_double_punch'],
} as const satisfies Record<string, readonly PitchSpriteAction[]>;

export type V1285MotionFamily = keyof typeof V1285_MOTION_FAMILIES;
export type V1285MotionAction = (typeof V1285_MOTION_FAMILIES)[V1285MotionFamily][number];

export const V1285_MOTIONS: readonly V1285MotionAction[] = (
  Object.keys(V1285_MOTION_FAMILIES) as V1285MotionFamily[]
).flatMap((k) => V1285_MOTION_FAMILIES[k] as readonly V1285MotionAction[]);

const MOTION_SET: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>(V1285_MOTIONS);

export function isV1285Motion(action: PitchSpriteAction): action is V1285MotionAction {
  return MOTION_SET.has(action);
}

const FAMILY_OF = new Map<PitchSpriteAction, V1285MotionFamily>();
for (const k of Object.keys(V1285_MOTION_FAMILIES) as V1285MotionFamily[]) {
  for (const a of V1285_MOTION_FAMILIES[k]) FAMILY_OF.set(a, k);
}

export function resolveV1285MotionFamily(action: PitchSpriteAction): V1285MotionFamily | null {
  return FAMILY_OF.get(action) ?? null;
}

/** Sim seconds each body holds the sprite (its strip length: it plays out once, then the gait resumes). */
export const V1285_MOTION_LOCK_SEC: Readonly<Record<V1285MotionAction, number>> = {
  trap_back_to_goal_hold: 0.5,
  trap_half_turn_open: 0.44,
  trap_berbatov_cushion: 0.5,
  trap_step_across_screen: 0.44,
  trap_drop_shoulder_receive: 0.44,
  trap_wedge_bounce: 0.36,
  trap_stride_push_on: 0.4,
  line_ride_cut_in: 0.46,
  byline_drag_back: 0.5,
  sole_roll_split: 0.48,
  stutter_step_freeze: 0.56,
  body_swerve_lean: 0.34,
  winger_cut_inside: 0.44,
  head_up_scan_carry: 0.6,
  fake_cross_chop: 0.5,
  post_up_hold: 0.62,
  post_spin_off_shoulder: 0.5,
  post_layoff_one_touch: 0.34,
  shield_arm_bar_run: 0.56,
  shield_seal_line: 0.6,
  shot_finesse_curl: 0.42,
  shot_trivela_outside: 0.44,
  shot_knuckle_stab: 0.4,
  shot_chip_scoop: 0.44,
  shot_low_drive_laces: 0.4,
  shot_toe_poke: 0.3,
  shot_side_foot_place: 0.4,
  shot_cutback_sweep: 0.42,
  shot_half_volley: 0.44,
  shot_side_volley: 0.46,
  shot_header_downward: 0.46,
  shot_glancing_header: 0.46,
  shot_stretch_slide_finish: 0.6,
  shot_power_laces: 0.46,
  pass_early_cross: 0.42,
  pass_whipped_inswing: 0.42,
  pass_cutback_pull: 0.34,
  pass_driven_diagonal: 0.4,
  pass_lofted_long: 0.44,
  pass_first_time_side: 0.3,
  pass_low_driven_cross: 0.4,
  clearance_hoof_volley: 0.44,
  standing_poke_tackle: 0.44,
  standing_block_tackle: 0.46,
  clearance_header_power: 0.48,
  recovery_hook_tackle: 0.48,
  block_sideon_brace: 0.46,
  gk_fingertip_post: 0.58,
  gk_strong_parry: 0.48,
  gk_reflex_block: 0.36,
  gk_starfish_jump: 0.5,
  gk_double_punch: 0.48,
};

/**
 * The carrier bodies that are only a look (a scan, a hold, a ride along the line): the dribble
 * touches, the ball-mastery reads and the press escapes still treat him as running free.
 */
export const V1285_CARRIER_LOOK_MOTIONS: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>([
  ...V1285_MOTION_FAMILIES.dribble,
  'post_up_hold',
  'post_spin_off_shoulder',
  'shield_arm_bar_run',
  'shield_seal_line',
]);

/** Tackle bodies that stand in for the slide wherever the engine reads "a man going in on the ball". */
export const V1285_TACKLE_LUNGE_MOTIONS: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>([
  'standing_poke_tackle',
  'standing_block_tackle',
  'recovery_hook_tackle',
]);

/** The slide or one of the v12.85 tackle bodies that replaced it (foul style, footing and reach read it). */
export function isSlideLikeTackleAction(action: PitchSpriteAction): boolean {
  return action === 'slide_tackle' || V1285_TACKLE_LUNGE_MOTIONS.has(action);
}

const smooth01 = (t: number): number => {
  const c = t < 0 ? 0 : t > 1 ? 1 : t;
  return c * c * (3 - 2 * c);
};

// ============================================================================
// Shots
// ============================================================================

export interface ShotBodyContext {
  readonly shotStyle: PitchShotStyleId;
  /** The body the engine already chose (power_kick / volley_kick / header_jump / a special strike). */
  readonly basePose: PitchSpriteAction;
  readonly strikeZ: number;
  /** Shooter to the goal centre (m). */
  readonly distM: number;
  /** Nearest outfield opponent (m). */
  readonly nearestDefM: number;
  /** Keeper to the shooter (m). */
  readonly keeperGapM: number;
  /** Struck first time (the ball was still arriving, or he had it for a blink). */
  readonly firstTime: boolean;
  /** The ball that came to him was pulled back from the byline zone. */
  readonly fromCutback: boolean;
  /** |cos| between the arriving ball's run and his shot: low = the ball came across him. */
  readonly incomingAlongCos: number;
  readonly incomingSpeedMs: number;
  readonly sho: number;
  readonly dri: number;
  /** Deterministic cosmetic roll in [0, 1). */
  readonly u: number;
}

/**
 * The strike body of a shot. Only the plain bodies are re-dressed; the scissors / bicycle / diving
 * header / keeper round keep their own.
 */
export function resolveShotBodyVariant(c: ShotBodyContext): PitchSpriteAction {
  const base = c.basePose;
  if (base === 'header_jump') {
    // a ball across him is glanced on with the side of the head; a close one is nodded down at the line
    if (c.incomingAlongCos < 0.6 && c.u < 0.75) return 'shot_glancing_header';
    if (c.distM < 16 && c.u < 0.7) return 'shot_header_downward';
    return base;
  }
  if (base === 'volley_kick') {
    if (c.strikeZ < 0.12) return 'shot_half_volley';
    if (c.strikeZ <= 0.3 && c.incomingAlongCos < 0.6 && c.u < 0.8) return 'shot_side_volley';
    return base;
  }
  if (base !== 'power_kick' || c.strikeZ > 0.05) return base;
  // a ball flashed across the six-yard box: the stretch, sliding in on it
  if (c.firstTime && c.distM < 8 && c.incomingSpeedMs > 8 && c.incomingAlongCos < 0.5) return 'shot_stretch_slide_finish';
  // a man on him or the keeper coming: no time to set, the toe
  const crowd = Math.min(c.nearestDefM / 1.8, c.keeperGapM / 3.6);
  if (c.distM < 10 && crowd < 1 && c.u < 0.4 + 0.5 * (1 - crowd)) return 'shot_toe_poke';
  // the pull-back met first time, or touched once and swept in (the dress reads both as fromCutback)
  if (c.fromCutback) return 'shot_cutback_sweep';
  switch (c.shotStyle) {
    case 'finesse_curler':
      return c.distM < 17 && c.nearestDefM > 2.5 && c.u < 0.55 ? 'shot_side_foot_place' : 'shot_finesse_curl';
    case 'trivela_curler':
      return 'shot_trivela_outside';
    case 'knuckleball':
      return 'shot_knuckle_stab';
    case 'chip_lob':
      return 'shot_chip_scoop';
    case 'low_driven':
      return c.distM < 16 && c.nearestDefM > 2.5 && c.u < 0.4 ? 'shot_side_foot_place' : 'shot_low_drive_laces';
    case 'power_drive':
      // the big laces strike with the hop through is the striker's own: more often the better he hits it
      return c.u < 0.35 + 0.45 * smooth01((c.sho - 70) / 20) ? 'shot_power_laces' : base;
    default:
      return base;
  }
}

// ============================================================================
// Passes, crosses and clearances
// ============================================================================

export interface PassBodyContext {
  /** The body the engine already chose (pass_kick / power_kick / trivela / rabona / keeper kicks). */
  readonly basePose: PitchSpriteAction;
  readonly flightType: 'ground_pass' | 'through_ball' | 'long_switch' | 'cross' | 'other';
  readonly distM: number;
  /** Depth of the passer toward the goal he attacks (0 own line .. 1 opponent's line). */
  readonly passerDepth: number;
  /** |y - 0.5| of the passer (0 centre .. 0.5 touchline). */
  readonly passerWide: number;
  /** The pass goes backward (against his attack) - the cut-back / the lay-off. */
  readonly backward: boolean;
  /** Arc height the flight was given (z, ~1 unit = 6.5 m). */
  readonly maxArcZ: number;
  /** He hit it first time (he had it for a blink). */
  readonly firstTime: boolean;
  /** He is facing his own goal with a man tight on his back. */
  readonly backToGoalPressed: boolean;
  /** The engine marked this kick as the clearance out of danger. */
  readonly clearance: boolean;
  readonly u: number;
}

export function resolvePassBodyVariant(c: PassBodyContext): PitchSpriteAction {
  const base = c.basePose;
  if (base !== 'pass_kick' && base !== 'power_kick') return base;
  if (c.clearance) return c.maxArcZ >= 0.3 || c.u < 0.6 ? 'clearance_hoof_volley' : base;
  if (c.flightType === 'cross') {
    if (c.maxArcZ < 0.16 || (c.passerDepth >= 0.86 && c.maxArcZ < 0.24 && c.u < 0.5)) return 'pass_low_driven_cross';
    // from deep (well short of the byline) it is the early ball, near it the whipped in-swinger
    return c.passerDepth < 0.84 ? 'pass_early_cross' : c.u < 0.7 ? 'pass_whipped_inswing' : base;
  }
  if (c.backward && c.passerDepth >= 0.86 && c.passerWide >= 0.16 && c.distM < 22) return 'pass_cutback_pull';
  if (c.backToGoalPressed && c.backward && c.distM < 18 && c.flightType === 'ground_pass') return 'post_layoff_one_touch';
  if (c.flightType === 'long_switch') return c.maxArcZ < 0.2 ? 'pass_driven_diagonal' : c.u < 0.6 ? 'pass_lofted_long' : base;
  if (c.flightType === 'through_ball' && c.distM > 30) return c.maxArcZ >= 0.2 ? 'pass_lofted_long' : 'pass_driven_diagonal';
  if (c.flightType === 'ground_pass' && c.firstTime && c.distM < 16 && c.u < 0.55) return 'pass_first_time_side';
  return base;
}

// ============================================================================
// First touch
// ============================================================================

export interface FirstTouchBodyContext {
  /** The body the reception plan chose (null = no trap body). */
  readonly basePose: PitchSpriteAction | null;
  /** The plan turns him with the touch. */
  readonly turn: boolean;
  readonly receiveZ: number;
  /** He faces his own goal. */
  readonly backToAttack: boolean;
  /** Nearest opponent (m) and whether he is on the receiver's back (attack side). */
  readonly nearestOppM: number;
  readonly oppOnBack: boolean;
  /** The pass arrived on his run (a through ball he ran onto). */
  readonly onTheRun: boolean;
  /** Half-turn: he had opened his body before the ball came. */
  readonly openBody: boolean;
  readonly dri: number;
  readonly eliteTechnician: boolean;
  readonly clumsy: boolean;
  /** v12.88 the ball came down out of a lofted pass / switch / cross. */
  readonly aerialDrop?: boolean;
  readonly u: number;
}

export function resolveFirstTouchBodyVariant(c: FirstTouchBodyContext): PitchSpriteAction | null {
  const base = c.basePose;
  if (base === null || c.clumsy) return base;
  // a dropping ball killed on the raised instep (the cushion): the fine technician's touch. v12.88 the
  // sim takes a lofted ball as it comes down off the bounce (rarely on the thigh), so a dropping ball out
  // of a lofted pass taken on the instep is the cushion too
  const dropping =
    ((base === 'trap_thigh' || base === 'chest_trap') && c.receiveZ <= 0.2) ||
    (c.aerialDrop === true &&
      c.receiveZ > 0.02 &&
      (base === 'receive_trap' || base === 'trap_sole_kill' || base === 'trap_directional_inside'));
  if (dropping && (c.eliteTechnician || c.dri >= 86) && c.dri >= 80 && c.u < 0.55) {
    return 'trap_berbatov_cushion';
  }
  // a bouncing ball wedged down as it lands
  if ((base === 'receive_trap' || base === 'trap_sole_kill') && c.receiveZ > 0.03 && c.receiveZ <= 0.06) return 'trap_wedge_bounce';
  // a man on his back and no turn: he sits into him, the arm out behind (the target man's take)
  if (
    (base === 'receive_trap' || base === 'trap_sole_kill' || base === 'trap_directional_inside') &&
    !c.turn &&
    c.backToAttack &&
    c.oppOnBack &&
    c.nearestOppM < 6.5
  ) {
    return 'trap_back_to_goal_hold';
  }
  // on the half-turn: the body already open to the pitch, the touch across it with the back foot
  if (base === 'trap_directional_inside' && (c.openBody || c.turn) && !c.backToAttack) return c.u < 0.6 ? 'trap_half_turn_open' : base;
  if (base === 'trap_outside_speed' && !c.turn && c.onTheRun) return c.u < 0.6 ? 'trap_stride_push_on' : base;
  if ((base === 'trap_directional_inside' || base === 'receive_trap') && !c.backToAttack && c.nearestOppM < 5.5) {
    // a man coming at him: the shoulder dropped one way and the touch the other (the good dribbler), else
    // the body stepped across between the man and the ball
    if (c.dri >= 82 && !c.oppOnBack && c.u < 0.5) return 'trap_drop_shoulder_receive';
    if (c.u < 0.65) return 'trap_step_across_screen';
  }
  return base;
}

// ============================================================================
// The carrier
// ============================================================================

export interface CarrierMotionContext {
  /** The decision he just took ('uni_carry', 'uni_hold', 'uni_take_on', 'dribble_carry', ...). */
  readonly actionId: string;
  /** He faces his own goal. */
  readonly backToAttack: boolean;
  /** Nearest opponent (m), the second nearest (m), and whether the nearest is on his back. */
  readonly nearestOppM: number;
  readonly secondOppM: number;
  readonly oppOnBack: boolean;
  /** The nearest opponent is level with him, alongside (a chaser), not in front or behind. */
  readonly oppAlongside: boolean;
  /** The two nearest are on either side of his line (a gap to split). */
  readonly oppsEitherSide: boolean;
  /** Depth toward the goal he attacks and |y - 0.5|. */
  readonly depth: number;
  readonly wide: number;
  /** Seconds until the ball or his body reaches the line band (Infinity: nowhere near). */
  readonly secondsToLine: number;
  /** Angle (rad) between his run and the carry he just chose (+ = in toward the middle). */
  readonly inwardTurn: number;
  readonly speedMs: number;
  /** The nearest opponent is ahead of him on his run (m along it, negative: behind). */
  readonly nearestAheadM: number;
  readonly dri: number;
  readonly u: number;
}

/** A body for the carrier's decision, or null (the gait / the engine's own body stays). */
export function resolveCarrierMotionVariant(c: CarrierMotionContext): V1285MotionAction | null {
  const press = c.nearestOppM;
  if (c.actionId === 'uni_hold') {
    if (c.secondsToLine < 1.4 && press < 5) return 'shield_seal_line';
    if (c.backToAttack && c.oppOnBack && press < 4.5) return c.u < 0.75 ? 'post_up_hold' : null;
    return null;
  }
  if (c.actionId === 'uni_take_on' || c.actionId === 'stalk_1v1') {
    if (c.backToAttack && c.oppOnBack && press < 3.5) return 'post_spin_off_shoulder';
    // he freezes the jockeying man with the chop steps before he goes
    if (!c.oppOnBack && press >= 2 && press <= 7 && c.speedMs < 6 && c.u < 0.4 + 0.3 * smooth01((c.dri - 75) / 15)) {
      return 'stutter_step_freeze';
    }
    return null;
  }
  if (c.actionId !== 'uni_carry' && c.actionId !== 'dribble_carry' && c.actionId !== 'progressive_carry') return null;
  // back to goal with a man on him and the carry turning right round: he spins off the man's shoulder
  if (c.backToAttack && c.oppOnBack && press < 3.5 && Math.abs(c.inwardTurn) > 1.6) return 'post_spin_off_shoulder';
  // a man set in front of him and no run on: the chop steps that freeze him before the go
  if (!c.backToAttack && c.nearestAheadM > 2 && press >= 2.5 && press <= 6 && c.speedMs < 4.5 && c.u < 0.35) {
    return 'stutter_step_freeze';
  }
  if (c.oppsEitherSide && press < 4.5 && c.secondOppM < 6 && c.dri >= 76) return 'sole_roll_split';
  if (c.depth >= 0.78 && c.wide >= 0.22 && press < 5 && c.secondsToLine < 2.2 && c.u < 0.55) return 'fake_cross_chop';
  if (c.depth >= 0.5 && c.wide >= 0.2 && c.inwardTurn > 0.45 && c.u < 0.75) return 'winger_cut_inside';
  if (c.oppAlongside && press < 2.6 && c.speedMs > 4) return 'shield_arm_bar_run';
  // a man in front and the carry goes round him: the lean, the hip dropped past him
  if (c.nearestAheadM > 0 && press < 4.5 && Math.abs(c.inwardTurn) > 0.3 && Math.abs(c.inwardTurn) < 1.1 && c.u < 0.6) {
    return 'body_swerve_lean';
  }
  if (press > 7 && c.speedMs > 1.5 && c.speedMs < 8.5 && c.u < 0.4) return 'head_up_scan_carry';
  return null;
}

// ============================================================================
// Defending and the keeper
// ============================================================================

export interface TackleBodyContext {
  /** The tackler kept the ball on his foot (a cushion) or poked it loose. */
  readonly won: boolean;
  /** He came from behind / the side of the man's run (cos of his approach vs the man's run > 0.3). */
  readonly fromBehind: boolean;
  readonly tacklerSpeedMs: number;
  /** Gap between the tackler and the ball at contact (m). */
  readonly reachM: number;
  readonly def: number;
  readonly u: number;
}

/** The body of a tackle the engine resolved (the slide stays for a long reach or a man at full tilt). */
export function resolveTackleBodyVariant(c: TackleBodyContext): PitchSpriteAction {
  if (c.reachM > 1.4 || c.tacklerSpeedMs > 6.5) return 'slide_tackle';
  if (c.fromBehind) return c.u < 0.7 ? 'recovery_hook_tackle' : 'slide_tackle';
  // a sharp defender stays on his feet: the block when he kept it, the poke when it squirts away
  const stand = 0.45 + 0.4 * smooth01((c.def - 65) / 25);
  if (c.u >= stand) return 'slide_tackle';
  return c.won ? 'standing_block_tackle' : 'standing_poke_tackle';
}

export interface KeeperSaveBodyContext {
  /** The parry body the engine chose (fresh: the keeper was not already set in it). */
  readonly basePose: PitchSpriteAction;
  /** |ball y - post y| in m (0 at the post). */
  readonly postGapM: number;
  readonly shotSpeedMs: number;
  /** Shooter to keeper at the strike (m). */
  readonly rangeM: number;
  readonly z: number;
  readonly u: number;
}

/** v12.88 a shot struck this close to the keeper (m) is met with the body, not a full dive. */
export const GK_POINT_BLANK_M = 8;

export function resolveKeeperSaveBodyVariant(c: KeeperSaveBodyContext): PitchSpriteAction {
  // the dive that only gets a glove to it beside the post: the fingertips, the body at full stretch
  if (c.basePose === 'gk_dive') {
    if (c.postGapM < 1.6 && c.u < 0.85) return 'gk_fingertip_post';
    // v12.88 point-blank: no time to go full length - he spreads himself at a high one, blocks a low one
    if (c.rangeM < GK_POINT_BLANK_M) return c.z > 0.18 ? 'gk_starfish_jump' : 'gk_reflex_block';
    // a hard one met at full stretch: both palms behind it, beaten away
    return c.shotSpeedMs > 20 && c.u < 0.65 ? 'gk_strong_parry' : c.basePose;
  }
  if (c.basePose === 'gk_punch_clear') {
    if (c.postGapM < 1.4) return 'gk_fingertip_post';
    if (c.rangeM < 9) return 'gk_starfish_jump';
    return c.basePose;
  }
  if (c.basePose === 'gk_mid_catch') {
    if (c.rangeM < 11) return 'gk_reflex_block';
    if (c.postGapM < 1.2) return 'gk_fingertip_post';
    return c.shotSpeedMs > 20 || c.u < 0.6 ? 'gk_strong_parry' : c.basePose;
  }
  // a high one he could not hold: tipped round the post, or the leap with both palms up at close range
  if (c.basePose === 'gk_high_claim') {
    if (c.postGapM < 1.4) return 'gk_fingertip_post';
    return c.rangeM < 12 ? 'gk_starfish_jump' : c.u < 0.6 ? 'gk_strong_parry' : c.basePose;
  }
  // a low one he went down on and pushed away: up close it is the block off the legs and the body
  if (c.basePose === 'gk_low_collapse_save') return c.rangeM < 9 ? 'gk_reflex_block' : c.basePose;
  return c.basePose;
}

/** A crowded six-yard box: the keeper meets the cross with both fists. */
export function resolveKeeperPunchBody(bodiesWithin3m: number, u: number): PitchSpriteAction {
  return bodiesWithin3m >= 3 || (bodiesWithin3m >= 2 && u < 0.5) ? 'gk_double_punch' : 'gk_punch_clear';
}

/** A header won in his own half by the side defending it is the clearance (up, long and away). */
export function resolveDefensiveHeaderBody(ownHalf: boolean, depthFromOwnGoal: number, u: number): PitchSpriteAction {
  if (!ownHalf) return 'header_jump';
  return depthFromOwnGoal < 0.3 || u < 0.7 ? 'clearance_header_power' : 'header_jump';
}

/**
 * The line guard's fold: the ride along the touchline and in, the drag back at the byline, the chop (the
 * cross shaped and the ball cut back under it) with a man coming, the body sealing a man off the ball.
 */
export function resolveLineFoldBody(
  line: 'side' | 'end' | 'corner',
  bylineFold: boolean,
  nearestOppM: number,
  oppOnBack: boolean,
  u: number,
): V1285MotionAction {
  if (oppOnBack && nearestOppM < 2.6 && u < 0.6) return 'shield_seal_line';
  if (line === 'side') return 'line_ride_cut_in';
  // at the byline: cut in along it (the cross shaped and chopped under) or stopped and dragged back
  if (bylineFold) return nearestOppM < 6 && u < 0.6 ? 'fake_cross_chop' : 'byline_drag_back';
  return 'byline_drag_back';
}

/** A duel won by leaning past the lunge rather than touching the ball by him. */
export function resolveDuelSwerveBody(defenderLunging: boolean, dri: number, u: number): V1285MotionAction | null {
  return defenderLunging && u < 0.3 + 0.4 * smooth01((dri - 75) / 15) ? 'body_swerve_lean' : null;
}

// ============================================================================
// v12.85+ the small gestures of a match (not part of the 52): the reactions to a foul, a tackle, a
// miss and a goal; the scorer's and his team-mates' celebrations; the keeper's and the centre-backs'
// calls; the thank-yous and apologies between team-mates. Render-only like the library.
// ============================================================================

export const V1285_EMOTE_FAMILIES = {
  reaction: [
    'react_fist_clench',
    'react_arms_appeal',
    'react_innocent_palms',
    'react_hands_on_head',
    'react_pain_wince',
    'react_frustrated_swipe',
  ],
  celebration: ['celebrate_fist_pump', 'celebrate_airplane', 'celebrate_point_sky', 'celebrate_teammate_clap'],
  command: ['gk_command_point', 'gk_clap_rally', 'cb_line_push_up', 'cb_point_mark'],
  teammate: ['mate_point_thanks', 'mate_thumbs_up', 'mate_clap_encourage', 'mate_hand_raise_sorry'],
} as const satisfies Record<string, readonly PitchSpriteAction[]>;

export type V1285EmoteFamily = keyof typeof V1285_EMOTE_FAMILIES;
export type V1285EmoteAction = (typeof V1285_EMOTE_FAMILIES)[V1285EmoteFamily][number];

export const V1285_EMOTES: readonly V1285EmoteAction[] = (
  Object.keys(V1285_EMOTE_FAMILIES) as V1285EmoteFamily[]
).flatMap((k) => V1285_EMOTE_FAMILIES[k] as readonly V1285EmoteAction[]);

const EMOTE_SET: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>(V1285_EMOTES);

export function isV1285Emote(action: PitchSpriteAction): action is V1285EmoteAction {
  return EMOTE_SET.has(action);
}

/** Strip length (s) of each gesture; the celebrations loop (one cycle). */
export const V1285_EMOTE_SEC: Readonly<Record<V1285EmoteAction, number>> = {
  react_fist_clench: 0.8,
  react_arms_appeal: 0.95,
  react_innocent_palms: 0.9,
  react_hands_on_head: 1.15,
  react_pain_wince: 0.95,
  react_frustrated_swipe: 0.7,
  celebrate_fist_pump: 0.9,
  celebrate_airplane: 1.0,
  celebrate_point_sky: 1.1,
  celebrate_teammate_clap: 0.66,
  gk_command_point: 1.0,
  gk_clap_rally: 0.9,
  cb_line_push_up: 1.0,
  cb_point_mark: 0.9,
  mate_point_thanks: 0.7,
  mate_thumbs_up: 0.75,
  mate_clap_encourage: 0.7,
  mate_hand_raise_sorry: 0.75,
};

/** The scorer's celebration bodies besides the run and the knee slide (render-only, from the goal key). */
export const V1285_SCORER_CELEBRATIONS: readonly PitchSpriteAction[] = [
  'celebrate_fist_pump',
  'celebrate_airplane',
  'celebrate_point_sky',
];
