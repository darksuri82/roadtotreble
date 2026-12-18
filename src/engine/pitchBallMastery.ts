/**
 * v12.59.0 always-on ball mastery (상시 볼 마스터리).
 *
 * Every carrier plays his everyday touches the way his body and his football let him - not only in a
 * selected skill move. Four ways of keeping the ball, mixed per player on continuous curves (no cut-off
 * anywhere: a 79-DRI man plays a little of it, a 95-DRI man most of the time, a clumsy centre-back
 * nearly never and then only plainly):
 *
 * - `magnet` (Messi type): tiny touches glued to the boot, the shoulder dropped one way and the ball
 *   taken the other, the slalom between legs, the skip over a lunging tackle.
 * - `low_centre` (Hazard type): the low centre of gravity, the hip put into the man and the ball rolled
 *   on the far foot, the diagonal burst cut out of it.
 * - `rhythm` (Neymar type): the rhythm on the ball - the sole drag across the body, the shuffle, the
 *   quick step-over in stride.
 * - `press_escape` (midfielder): getting out of the press - the outside hook, the sole pivot, la pausa
 *   (the stop that lets the presser fly by), the 180 / 270 spin turns.
 *
 * Pure helpers (no sim RNG): the caller feeds a deterministic tick roll (`cosmeticRoll`), so the main
 * random stream is never drawn on and 1x / 2x / 4x stay identical. The outcome of a duel is still the
 * duel's: mastery only shapes the touch (where the ball goes, how close it stays) and the body.
 */
import { resolveAgentComposure, resolveAgentFootballIq } from './pitchTacticalParams';
import type { PitchSpriteAction, PlayerAgentProfile } from './pitchSimTypes';

export type BallMasteryStyle = 'magnet' | 'low_centre' | 'rhythm' | 'press_escape';
export const BALL_MASTERY_STYLES: readonly BallMasteryStyle[] = ['magnet', 'low_centre', 'rhythm', 'press_escape'];

export interface BallMasteryProfile {
  /** 0..1: how much of his everyday carrying is mastery (a logistic curve, never a threshold) */
  mastery: number;
  /** the style mix (sums to 1) */
  shares: Readonly<Record<BallMasteryStyle, number>>;
}

/** Centre / spread (attribute points) of the mastery curve over the blended technique score. */
export const BALL_MASTERY_SKILL_MID = 80;
export const BALL_MASTERY_SKILL_SPREAD = 3.4;

/** The new 64x64 bodies (appended to the sprite library, baked on demand only). */
export const BALL_MASTERY_POSES = [
  'mastery_magnet_touch',
  'mastery_shoulder_drop',
  'mastery_slalom_shift',
  'mastery_tackle_hurdle',
  'mastery_hip_shield_roll',
  'mastery_low_burst_cut',
  'mastery_sole_drag_shuffle',
  'mastery_rhythm_stepover',
  'escape_outside_hook',
  'escape_sole_pivot_turn',
  'escape_la_pausa',
  'escape_spin_turn',
] as const satisfies readonly PitchSpriteAction[];
export type BallMasteryPose = (typeof BALL_MASTERY_POSES)[number];

const FLAIR_PLAYSTYLES = new Set(['inverted_winger', 'classic_winger', 'playmaker_10']);
const ORCHESTRATOR_PLAYSTYLES = new Set(['deep_playmaker', 'box_to_box', 'playmaker_10']);

type MasteryProfileInput = Pick<
  PlayerAgentProfile,
  'attrs' | 'playstyles' | 'position' | 'heightTier' | 'ovr' | 'subPosition' | 'isStar'
> &
  Partial<Pick<PlayerAgentProfile, 'footballIq' | 'composure' | 'ageYears'>>;

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/** The blended technique score the curve reads: DRI first, then composure, reading of the game, pace. */
export function resolveBallMasterySkill(p: MasteryProfileInput): number {
  const a = p.attrs;
  const pac = a.pac ?? a.phy;
  const iq = resolveAgentFootballIq(p as PlayerAgentProfile);
  const comp = resolveAgentComposure(p as PlayerAgentProfile);
  return 0.56 * a.dri + 0.16 * comp + 0.14 * iq + 0.14 * pac;
}

export function resolveBallMasteryProfile(p: MasteryProfileInput): BallMasteryProfile {
  const a = p.attrs;
  if (p.position === 'GK') {
    return { mastery: 0, shares: { magnet: 0.25, low_centre: 0.25, rhythm: 0.25, press_escape: 0.25 } };
  }
  const skill = resolveBallMasterySkill(p);
  const mastery = 1 / (1 + Math.exp(-(skill - BALL_MASTERY_SKILL_MID) / BALL_MASTERY_SKILL_SPREAD));
  const pac = a.pac ?? a.phy;
  const iq = resolveAgentFootballIq(p as PlayerAgentProfile);
  const comp = resolveAgentComposure(p as PlayerAgentProfile);
  const h = p.heightTier === 'S' ? 1 : p.heightTier === 'L' ? -1 : 0;
  const flair = p.playstyles.some((ps) => FLAIR_PLAYSTYLES.has(ps)) ? 1 : 0;
  const orchestrator = p.playstyles.some((ps) => ORCHESTRATOR_PLAYSTYLES.has(ps)) ? 1 : 0;
  const scores: Record<BallMasteryStyle, number> = {
    // close control and agility over strength, a small frame helps
    magnet: 0.11 * (a.dri - 84) + 0.05 * (pac - 80) - 0.06 * (a.phy - 70) + 0.45 * h,
    // the low centre: technique on a strong, compact body
    low_centre: 0.06 * (a.dri - 84) + 0.12 * (a.phy - 72) + 0.03 * (pac - 78) + 0.25 * h,
    // rhythm and flair on the ball
    rhythm: 0.09 * (a.dri - 85) + 0.04 * (pac - 80) + 0.7 * flair - 0.02 * (a.phy - 70),
    // reading the press: the midfielder's game (his turn out of a press is its own move: the touch is a hook)
    press_escape:
      0.07 * (iq - 80) +
      0.06 * (comp - 80) +
      0.04 * (a.pas - 80) +
      (p.position === 'MF' ? 0.6 : p.position === 'FW' ? -0.6 : 0) +
      0.4 * orchestrator,
  };
  let total = 0;
  const exp: Record<BallMasteryStyle, number> = { magnet: 0, low_centre: 0, rhythm: 0, press_escape: 0 };
  for (const s of BALL_MASTERY_STYLES) {
    exp[s] = Math.exp(scores[s]);
    total += exp[s];
  }
  const shares = {} as Record<BallMasteryStyle, number>;
  for (const s of BALL_MASTERY_STYLES) shares[s] = exp[s] / total;
  return { mastery, shares };
}

/** The defender's closeness that makes an everyday touch a mastery touch (m): full at 1.2, none past 7.5. */
export const BALL_MASTERY_PRESSURE_NEAR_M = 1.2;
export const BALL_MASTERY_PRESSURE_FAR_M = 7.5;
/** The shortest gap between two mastery moves of one man (s): a touch, not a juggling act. */
export const BALL_MASTERY_COOLDOWN_SEC = 0.9;

export function resolveBallMasteryPressure(nearestDefM: number): number {
  const t = clamp01((BALL_MASTERY_PRESSURE_FAR_M - nearestDefM) / (BALL_MASTERY_PRESSURE_FAR_M - BALL_MASTERY_PRESSURE_NEAR_M));
  return t * t * (3 - 2 * t);
}

/** Per due touch: the chance it is a mastery touch (rises with mastery and the pressure on him). */
export function resolveBallMasteryTouchChance(mastery: number, pressure01: number): number {
  return clamp01(mastery) * (0.04 + 0.36 * Math.pow(clamp01(pressure01), 1.2));
}

export interface BallMasteryTouchContext {
  /** 0 free .. 1 a man on him */
  pressure01: number;
  /** where the nearest man is on his run: 1 straight ahead, 0 beside, -1 behind */
  defenderAhead: number;
  /** which side the nearest man is on: +1 his left, -1 his right (the touch goes the other way) */
  defenderSide: number;
  /** 0 walking .. 1 at a sprint */
  speed01: number;
}

export interface BallMasteryTouchPlan {
  style: BallMasteryStyle;
  pose: BallMasteryPose;
  lockSec: number;
  /** signed turn of the touch off his line (rad, + = to his left) */
  turnRad: number;
  /** scale on the knock-on distance (< 1: the ball stays closer) */
  knockScale: number;
  /** share of the turn the body follows at once (the cut) */
  bodyFollow: number;
}

/** The style weights in this moment: the mix, shaped by where the man is and how fast he runs. */
export function resolveBallMasteryContextShares(
  shares: Readonly<Record<BallMasteryStyle, number>>,
  ctx: BallMasteryTouchContext,
): Record<BallMasteryStyle, number> {
  const ahead = Math.max(-1, Math.min(1, ctx.defenderAhead));
  const w: Record<BallMasteryStyle, number> = {
    magnet: shares.magnet * (0.8 + 0.9 * clamp01(ahead)),
    low_centre: shares.low_centre * (0.55 + 0.9 * clamp01(0.6 - ahead)),
    rhythm: shares.rhythm * (0.4 + 1.0 * (1 - clamp01(ctx.speed01))),
    press_escape: shares.press_escape * (0.15 + 0.35 * clamp01(ctx.pressure01)),
  };
  const total = w.magnet + w.low_centre + w.rhythm + w.press_escape;
  if (total <= 0) return { magnet: 0.25, low_centre: 0.25, rhythm: 0.25, press_escape: 0.25 };
  for (const s of BALL_MASTERY_STYLES) w[s] /= total;
  return w;
}

function pickStyle(w: Record<BallMasteryStyle, number>, u: number): BallMasteryStyle {
  let acc = 0;
  for (const s of BALL_MASTERY_STYLES) {
    acc += w[s];
    if (u < acc) return s;
  }
  return 'magnet';
}

/**
 * v12.69 how good he is shows in how he plays the same touch: the better he is, the closer the ball
 * stays (smaller knock), the quicker the touch is over and the sharper the cut away from the man.
 * One continuous curve over his mastery (0..1), no tiers.
 */
export function resolveBallMasteryDegree(mastery: number): { knock: number; lock: number; turn: number; follow: number } {
  const q = clamp01(mastery);
  return {
    knock: 1.14 - 0.28 * q,
    lock: 1.12 - 0.22 * q,
    turn: 0.84 + 0.3 * q,
    follow: 0.9 + 0.2 * q,
  };
}

function smooth01(t: number): number {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
}

/**
 * The touch a mastery carrier plays: which body, how far the ball turns off his line (always away
 * from the man), how close it stays. `uStyle` / `uMove` are deterministic tick rolls in [0, 1).
 * v12.69 the choice between a style's touches is weighted on smooth curves of pressure, where the man
 * is and his pace (no speed cut-off), and the touch's size follows his mastery (`resolveBallMasteryDegree`).
 */
export function planBallMasteryTouch(
  m: BallMasteryProfile,
  ctx: BallMasteryTouchContext,
  uStyle: number,
  uMove: number,
): BallMasteryTouchPlan {
  const style = pickStyle(resolveBallMasteryContextShares(m.shares, ctx), uStyle);
  const away = ctx.defenderSide >= 0 ? -1 : 1;
  const p = clamp01(ctx.pressure01);
  const ahead = clamp01(ctx.defenderAhead);
  const pace = clamp01(ctx.speed01);
  const deg = resolveBallMasteryDegree(m.mastery);
  const plan = (pose: BallMasteryPose, lockSec: number, turnRad: number, knockScale: number, bodyFollow: number): BallMasteryTouchPlan => ({
    style,
    pose,
    lockSec: lockSec * deg.lock,
    turnRad: away * turnRad * deg.turn,
    knockScale: Math.min(0.95, knockScale * deg.knock),
    bodyFollow: clamp01(bodyFollow * deg.follow),
  });
  if (style === 'magnet') {
    if (uMove < 0.2 + 0.3 * p * ahead) {
      // the shoulder goes one way, the ball the other
      return plan('mastery_shoulder_drop', 0.4, 0.2 + 0.14 * p, 0.55, 0.5);
    }
    // the slalom wants the man in front of him; the glued touch is the default
    if (uMove < 0.38 + 0.3 * ahead) {
      return plan('mastery_slalom_shift', 0.46, 0.24 + 0.16 * p, 0.6, 0.55);
    }
    return plan('mastery_magnet_touch', 0.32, 0.06 + 0.1 * p, 0.5, 0.4);
  }
  if (style === 'low_centre') {
    // the burst cut needs pace under him (a smooth ramp over 20-50% of a sprint), the hip roll does not
    if (uMove < smooth01((pace - 0.2) / 0.3) * (0.35 + 0.4 * ahead)) {
      return plan('mastery_low_burst_cut', 0.34, 0.5 + 0.18 * p, 0.85, 0.7);
    }
    return plan('mastery_hip_shield_roll', 0.5, 0.3 + 0.14 * p, 0.45, 0.3);
  }
  if (style === 'rhythm') {
    if (uMove < 0.55 - 0.25 * pace) {
      return plan('mastery_sole_drag_shuffle', 0.5, 0.72 + 0.2 * p, 0.5, 0.45);
    }
    return plan('mastery_rhythm_stepover', 0.44, 0.16 + 0.1 * p, 0.7, 0.35);
  }
  return plan('escape_outside_hook', 0.36, 0.62 + 0.2 * p, 0.6, 0.6);
}

// ── press escape (the midfielder's turn out of the press) ─────────────────────────────────────────

/** A carrier pressed in front of him who turns out of it instead of shielding: the chance per look. */
export function resolvePressEscapeChance(m: BallMasteryProfile, pressure01: number): number {
  return clamp01(m.mastery) * (0.12 + 0.88 * m.shares.press_escape) * (0.3 + 0.7 * clamp01(pressure01));
}

export type PressEscapeTurn = Extract<
  BallMasteryPose,
  'escape_outside_hook' | 'escape_sole_pivot_turn' | 'escape_la_pausa' | 'escape_spin_turn'
>;

/**
 * Which way out: a quarter turn is the outside hook, a half turn the sole pivot, between them the
 * spin through the man's blind side (more of it the better he is); a presser charging in fast is let
 * by with la pausa (more of it the calmer he is). `turnRad` = the turn his escape line needs.
 */
export function resolvePressEscapeTurn(params: {
  turnRad: number;
  presserClosingMs: number;
  mastery: number;
  composure: number;
  u: number;
}): PressEscapeTurn {
  const t = Math.abs(params.turnRad);
  const calm = clamp01((params.composure - 70) / 25);
  const charge = clamp01((params.presserClosingMs - 3.0) / 3.5);
  const pausa = charge * (0.25 + 0.6 * calm);
  if (params.u < pausa) return 'escape_la_pausa';
  const u = (params.u - pausa) / Math.max(1e-6, 1 - pausa);
  const half = clamp01((t - 1.25) / 1.1);
  const spin = clamp01(params.mastery) * 0.45 * (1 - Math.abs(half - 0.5) * 2) + 0.1;
  if (u < spin) return 'escape_spin_turn';
  return half > 0.5 ? 'escape_sole_pivot_turn' : 'escape_outside_hook';
}

/** v12.76 the Iniesta ways out of the press (appended bodies, baked on demand only). */
export const INIESTA_ESCAPE_POSES = [
  'escape_body_feint',
  'escape_deep_shield',
  'escape_reverse_touch',
  'escape_hop_pivot_trap',
  'escape_chip_over_tackle',
  'escape_pass_fake',
  'escape_burst_accel',
] as const satisfies readonly PitchSpriteAction[];
export type IniestaEscapeRead = (typeof INIESTA_ESCAPE_POSES)[number];
export type PressEscapeRead = PressEscapeTurn | IniestaEscapeRead;

/** v12.76 what the read sees: the man (his pace in, a lunge), the carrier's own pace and head. */
export interface PressEscapeReadParams {
  turnRad: number;
  presserClosingMs: number;
  /** 0..1 the presser is already committed to the ground (a slide / a lunge at the ball). */
  presserLunge01: number;
  /** The carrier's own pace (m/s). */
  carrierSpeedMs: number;
  mastery: number;
  composure: number;
  /** Football IQ (attribute points; the pass a presser believes in is the one a good head shows him). */
  iq: number;
  u: number;
}

/**
 * v12.76 Iniesta's reads of a press, each a continuous weight of what he sees - none switched on by a
 * line. A man already committed to the ground is chipped over (calm, good on it); a small turn on the
 * run is a feint and a drop of the shoulder past him; a man arriving behind the line he needs is beaten
 * with the reverse first touch; stood on it, the hop-pivot trap or the deep shield then the release;
 * a good head sells the pass he is not playing; from standing, the burst into the gap. The classic four
 * (hook / pivot / pausa / spin) keep their share and their own read (`resolvePressEscapeTurn`).
 */
export function resolvePressEscapeRead(p: PressEscapeReadParams): PressEscapeRead {
  const t = Math.abs(p.turnRad);
  const calm = clamp01((p.composure - 68) / 26);
  const charge = clamp01((p.presserClosingMs - 2.5) / 4);
  const pace = clamp01(p.carrierSpeedMs / 7);
  const head = clamp01((p.iq - 64) / 28);
  const m = clamp01(p.mastery);
  const half = clamp01((t - 1.25) / 1.1);
  const w = {
    escape_chip_over_tackle: clamp01(p.presserLunge01) * (0.25 + 0.75 * calm) * (0.3 + 0.7 * m) * 2.2,
    escape_body_feint: (1 - smooth01(t / 1.1)) * (0.35 + 0.65 * pace) * 0.55,
    escape_reverse_touch: smooth01((t - 1.3) / 1.0) * (0.45 + 0.55 * charge) * 0.5,
    escape_hop_pivot_trap: (1 - Math.abs(half - 0.5) * 2) * (1 - pace) * 0.4,
    escape_deep_shield: (1 - charge) * (1 - pace) * (0.4 + 0.6 * calm) * 0.4,
    escape_pass_fake: head * (0.35 + 0.65 * calm) * (0.4 + 0.6 * charge) * 0.42,
    escape_burst_accel: (1 - smooth01(t / 0.9)) * (1 - pace) * 0.4,
  } satisfies Record<IniestaEscapeRead, number>;
  const classic = 1.15;
  let total = classic;
  for (const k of INIESTA_ESCAPE_POSES) total += w[k];
  let u = clamp01(p.u) * total;
  if (u < classic) {
    return resolvePressEscapeTurn({
      turnRad: p.turnRad,
      presserClosingMs: p.presserClosingMs,
      mastery: p.mastery,
      composure: p.composure,
      u: u / classic,
    });
  }
  u -= classic;
  for (const k of INIESTA_ESCAPE_POSES) {
    if (u < w[k]) return k;
    u -= w[k];
  }
  return 'escape_burst_accel';
}

/** How long each escape holds his body (s) and how long la pausa keeps him still on the ball. */
export const PRESS_ESCAPE_LOCK_SEC: Readonly<Record<PressEscapeRead, number>> = {
  escape_outside_hook: 0.38,
  escape_sole_pivot_turn: 0.46,
  escape_la_pausa: 0.52,
  escape_spin_turn: 0.56,
  // v12.76 each read holds him for its strip
  escape_body_feint: 0.44,
  escape_deep_shield: 0.5,
  escape_reverse_touch: 0.42,
  escape_hop_pivot_trap: 0.46,
  escape_chip_over_tackle: 0.6,
  escape_pass_fake: 0.44,
  escape_burst_accel: 0.34,
};
/** v12.76 how far each read carries him before he looks up (m), and how much of his run it keeps. */
export const PRESS_ESCAPE_READ_CARRY: Readonly<Record<IniestaEscapeRead, { reachM: number; keep: number; along: number }>> = {
  // along: 0 = straight away from the man, 1 = on through his own line (past the man)
  escape_body_feint: { reachM: 4.6, keep: 0.7, along: 0.65 },
  escape_deep_shield: { reachM: 1.6, keep: 0.2, along: 0 },
  escape_reverse_touch: { reachM: 5.0, keep: 0.35, along: 0 },
  escape_hop_pivot_trap: { reachM: 4.4, keep: 0.3, along: 0 },
  escape_chip_over_tackle: { reachM: 5.4, keep: 0.45, along: 1 },
  escape_pass_fake: { reachM: 4.2, keep: 0.4, along: 0.3 },
  escape_burst_accel: { reachM: 7.0, keep: 1, along: 0.4 },
};
/** v12.76 the deep shield and the pass fake hold the ball a beat longer than their strip. */
export const PRESS_ESCAPE_EXTRA_HOLD_SEC: Readonly<Partial<Record<IniestaEscapeRead, number>>> = {
  escape_deep_shield: 0.24,
  escape_pass_fake: 0.08,
};
/** v12.76 the burst away: the pace (m/s) he leaves the read with, at least. */
export const PRESS_ESCAPE_BURST_MIN_MS = 4.2;
/** v12.76 the dink over the leg: its height (pitch z) and the pace on it along his line (m/s). */
export const PRESS_ESCAPE_CHIP_APEX_Z = 0.07;
export const PRESS_ESCAPE_CHIP_BALL_MS = 3.4;
export const LA_PAUSA_HOLD_SEC = 0.46;

// ── the skip over a tackle ────────────────────────────────────────────────────────────────────────

/** A man sliding in within this (m) of a magnet / rhythm carrier who keeps it: he skips over the leg. */
export const TACKLE_HURDLE_REACH_M = 2.4;

export function resolveTackleHurdleChance(m: BallMasteryProfile): number {
  return clamp01(m.mastery) * (0.2 + 0.8 * (m.shares.magnet + m.shares.rhythm));
}
