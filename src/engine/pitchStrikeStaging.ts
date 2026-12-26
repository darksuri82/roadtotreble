/**
 * v15.0 how a kick, a volley and a slide are staged. The figures have short legs under a big head, so a
 * strike drawn at its true length folds into the body: the boot of the backswing hides behind the seat, the
 * strike stops at the shin, and a man sliding hovers over the grass. Here the kicking leg swings out clear
 * of the body and reaches (its bones are drawn longer for those frames only), the trunk leans against it,
 * the arms open for balance, and a slide is sat on the ground with one leg long and the other tucked.
 *
 * Frames only: strip lengths, contact frames and timings stay as they were. Runs last, on final angles.
 */
import type { PitchSpriteAction } from './pitchSimTypes';
import type { SdArmPose, SdLegPose, SdPose } from './pitchSdSpriteRig';

export type Strip = readonly SdPose[];
export type Leg = readonly [hip: number, knee: number, reach?: number, ab?: number, toe?: number];
export type Arm = readonly [sh: number, el: number, reach?: number, ab?: number];

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

const leg = ([hip, knee, reach = 1, ab = 4, toe]: Leg): SdLegPose => ({ hip, knee, ab, toe, reach });
const arm = ([sh, el, reach = 1, ab = 24]: Arm): SdArmPose => ({ sh, el, ab, reach });

/** the boot carries on the line of the shin, a little short of straight */
const pointed = (hip: number, knee: number): number => hip - knee + 34;

export interface Beat {
  readonly p: number;
  readonly R: Leg;
  readonly L: Leg;
  readonly aR: Arm;
  readonly aL: Arm;
  readonly y?: number;
  readonly ha?: number;
  readonly air?: number;
  readonly dx?: number;
  readonly r?: number;
  readonly tw?: number;
  readonly face?: SdPose['faceMood'];
}

/** A beat written out in full; the look in his eyes and the smear stay with the frame it replaces. */
export function beat(was: SdPose, b: Beat): SdPose {
  return {
    yaw: b.y ?? was.yaw,
    headYaw: b.y !== undefined ? b.y + 30 : was.headYaw,
    headTilt: 4,
    pitch: b.p,
    roll: b.r ?? 0,
    dx: b.dx ?? 0,
    air: b.air ?? 0,
    bob: 0,
    torsoYaw: b.tw ?? 0,
    headAngle: b.ha,
    faceMood: b.face ?? was.faceMood,
    hairLag: was.hairLag,
    smear: was.smear,
    legR: leg(b.R),
    legL: leg(b.L),
    armR: arm(b.aR),
    armL: arm(b.aL),
  };
}

const tweenLeg = (a: SdLegPose, b: SdLegPose, t: number): SdLegPose => ({
  hip: mix(a.hip, b.hip, t),
  knee: mix(a.knee, b.knee, t),
  ab: mix(a.ab ?? 3, b.ab ?? 3, t),
  toe: t > 0.5 ? b.toe : a.toe,
  reach: mix(a.reach ?? 1, b.reach ?? 1, t),
});
const tweenArm = (a: SdArmPose, b: SdArmPose, t: number): SdArmPose => ({
  sh: mix(a.sh, b.sh, t),
  el: mix(a.el, b.el, t),
  ab: mix(a.ab ?? 14, b.ab ?? 14, t),
  reach: mix(a.reach ?? 1, b.reach ?? 1, t),
});
export function blend(a: SdPose, b: SdPose, t: number): SdPose {
  return {
    ...(t > 0.5 ? b : a),
    yaw: mix(a.yaw, b.yaw, t),
    headYaw: mix(a.headYaw, b.headYaw, t),
    pitch: mix(a.pitch, b.pitch, t),
    roll: mix(a.roll ?? 0, b.roll ?? 0, t),
    dx: mix(a.dx ?? 0, b.dx ?? 0, t),
    air: mix(a.air ?? 0, b.air ?? 0, t),
    headAngle: mix(a.headAngle ?? a.pitch * 0.5, b.headAngle ?? b.pitch * 0.5, t),
    legR: tweenLeg(a.legR, b.legR, t),
    legL: tweenLeg(a.legL, b.legL, t),
    armR: tweenArm(a.armR, b.armR, t),
    armL: tweenArm(a.armL, b.armL, t),
  };
}

// ---------------------------------------------------------------------------------------------- the kick

/** Standing kicks: the strip keeps its own height, curl and lean, staged so that all of it is seen. */
function stageKick(strip: Strip): SdPose[] {
  const c = strip.findIndex((p) => p.smear);
  const right = strip[c].smear!.leg === 'R';
  const kickOf = (p: SdPose): SdLegPose => (right ? p.legR : p.legL);
  /** how hard he goes through it, from how high the leg ends up */
  const through = kickOf(strip[Math.min(c + 1, strip.length - 1)]).hip;
  const power = clamp((through - 45) / 55, 0, 1);
  // the top of the backswing: the last frame before the contact where the leg is furthest behind
  let top = -1;
  for (let i = Math.max(0, c - 2); i < c; i += 1) if (kickOf(strip[i]).hip < -14 && (top < 0 || kickOf(strip[i]).hip < kickOf(strip[top]).hip)) top = i;

  return strip.map((p, i) => {
    const k = kickOf(p);
    const plant = right ? p.legL : p.legR;
    const swing = i - c;
    let kick: SdLegPose = k;
    let stand: SdLegPose = plant;
    let pitch = p.pitch;
    let near = right ? p.armR : p.armL;
    let far = right ? p.armL : p.armR;
    const roll = clamp(p.roll ?? 0, -12, 12);
    if (swing < 0 && top >= 0 && i >= top) {
      // wound up: the shin trails out behind him instead of folding in under the seat
      const last = i === c - 1 && i !== top;
      const hip = last ? clamp(k.hip, -44, -26) : clamp(k.hip, -66 - 9 * power, -34);
      const knee = last ? clamp(k.knee, 60, 84) : clamp(k.knee, 40, 74 - 24 * power);
      kick = { hip, knee, ab: clamp(k.ab ?? 3, -6, 12), toe: hip - knee + 40, reach: 1.06 + 0.1 * power };
      stand = { ...plant, hip: clamp(plant.hip, 6, 16), knee: clamp(plant.knee, 14, 30) };
      pitch = clamp(p.pitch, 4, 14);
      near = { sh: -54 - 38 * power, el: 12, ab: 34, reach: 1.06 };
      far = { sh: 78 + 26 * power, el: 12, ab: 44, reach: 1.06 };
    } else if (swing === 0) {
      const hip = clamp(k.hip, 46, 62);
      const knee = clamp(k.knee, 0, 8);
      kick = { hip, knee, ab: clamp(k.ab ?? 3, -8, 14), toe: pointed(hip, knee) + 10, reach: 1.18 + 0.1 * power };
      stand = { ...plant, hip: -12 - 6 * power, knee: 14 };
      pitch = clamp(p.pitch * 0.4, -8, 8) - 6 * power;
      near = { sh: -58 - 16 * power, el: 12, ab: 40, reach: 1.06 };
      far = { sh: 84 + 18 * power, el: 12, ab: 52, reach: 1.06 };
    } else if (swing === 1) {
      const hip = clamp(k.hip, 60, 104);
      kick = { hip, knee: clamp(k.knee, 0, 6), ab: clamp(k.ab ?? 3, -8, 14), toe: pointed(hip, 0), reach: 1.16 + 0.14 * power };
      stand = { ...plant, hip: -14 - 8 * power, knee: 10 };
      pitch = clamp(p.pitch, -16, 10) - 8 * power;
      near = { sh: -76, el: 8, ab: 32, reach: 1.12 };
      far = { sh: 64 + 26 * power, el: 12, ab: 50, reach: 1.1 };
    } else if (swing === 2) {
      const hip = clamp(k.hip, 34, 88);
      kick = { hip, knee: clamp(k.knee, 4, 22), ab: clamp(k.ab ?? 3, -8, 12), toe: undefined, reach: 1.06 + 0.1 * power };
      stand = { ...plant, hip: clamp(plant.hip, -18, -8), knee: clamp(plant.knee, 10, 22) };
      pitch = clamp(p.pitch, -12, 12) - 3 * power;
      near = { sh: -48, el: 18, ab: 36, reach: 1.04 };
      far = { sh: 58, el: 20, ab: 50, reach: 1.04 };
    } else {
      // running on to it and coming out of it: no forearm folded across the chest
      const open = (a: SdArmPose): SdArmPose => ({ ...a, el: Math.min(a.el, 52), ab: Math.max(a.ab ?? 14, 26) });
      near = open(near);
      far = open(far);
      // the step he lands on: down off the kick, not doubled up at once
      if (swing === 3) pitch = Math.min(pitch, 24);
    }
    return {
      ...p,
      // swung through off his toes, not thrown up off the grass from one frame to the next
      air: swing === 1 ? Math.min(p.air ?? 0, (strip[c].air ?? 0) + 1.5) : p.air,
      pitch,
      roll,
      legR: right ? kick : stand,
      legL: right ? stand : kick,
      armR: right ? near : far,
      armL: right ? far : near,
    };
  });
}

// --------------------------------------------------------------------------------------------- the volley

/** Up off one leg, the trunk laid back against a leg swung level through the ball, the arms out wide. */
function stageVolley(strip: Strip, o: { readonly air: number; readonly lay: number; readonly high: number; readonly yaw?: number; readonly isFalling?: boolean }): SdPose[] {
  const c = strip.findIndex((p) => p.smear);
  const n = strip.length;
  const y = o.yaw;
  const load = beat(strip[Math.max(0, c - 2)], { y, p: 6, R: [-46, 58, 1.08, 6, -64], L: [12, 28], aR: [-58, 14, 1.06, 34], aL: [84, 14, 1.06, 40] });
  const rise = beat(strip[c - 1], {
    y, p: -o.lay * 0.55, ha: -6, air: o.air * 0.7, R: [-18, 84, 1.06, 8], L: [-8, 22], aR: [-72, 10, 1.08, 40], aL: [104, 10, 1.08, 44],
  });
  const strike = beat(strip[c], {
    y, p: -o.lay, ha: -10, air: o.air, face: 'shout',
    R: [o.high, 0, 1.28, 4, o.high + 24], L: [-14, 58, 1.04], aR: [-84, 6, 1.12, 38], aL: [112, 8, 1.1, 50],
  });
  const over = beat(strip[Math.min(n - 1, c + 1)], {
    y, p: -o.lay * 0.92, ha: -8, air: o.air * 0.85, face: 'shout',
    R: [Math.min(116, o.high + 18), 6, 1.24, 0, o.high + 40], L: [2, 64, 1.02], aR: [-78, 8, 1.1, 42], aL: [96, 10, 1.08, 56],
  });
  const drop = beat(strip[Math.min(n - 1, c + 2)], {
    y, p: -o.lay * 0.4, ha: -2, air: o.air * 0.35, R: [62, 26, 1.1], L: [-10, 30], aR: [-54, 16, 1.06, 40], aL: [74, 16, 1.06, 52],
  });
  // thrown at the ball: he does not land on his feet, he carries on down on to his back
  const sink = beat(strip[Math.min(n - 1, c + 2)], {
    y, p: -o.lay * 0.86, ha: -6, air: o.air * 0.4, R: [78, 14, 1.18], L: [6, 60, 1.02], aR: [-66, 10, 1.08, 42], aL: [82, 12, 1.08, 54],
  });
  const land = beat(strip[Math.min(n - 1, c + 3)], { y, p: 10, R: [34, 52], L: [-22, 38], aR: [-34, 30, 1, 34], aL: [48, 30, 1, 38] });
  const set: Readonly<Record<number, SdPose>> = { [c - 2]: load, [c - 1]: rise, [c]: strike, [c + 1]: over, [c + 2]: o.isFalling ? sink : drop, [c + 3]: o.isFalling ? blend(sink, strip[Math.min(n - 1, c + 4)], 0.6) : land };
  return strip.map((p, i) => set[i] ?? (y === undefined ? p : { ...p, yaw: y, headYaw: y + 30 }));
}

// ---------------------------------------------------------------------------------------------- the slide

interface SlideLook {
  /** how deep each frame is in the slide: 0 the frame as it was, 1 laid out */
  readonly depth: readonly number[];
  /** trunk angle when laid out (deg behind upright) */
  readonly lay: number;
  /** angle of the long leg: 90 is level with the hip */
  readonly high: number;
  readonly yaw?: number;
  /** the arm in the air */
  readonly arm?: number;
}

/** Sat down on the grass: one leg long, the other tucked under it, a hand down behind, the head up. */
function stageSlide(strip: Strip, o: SlideLook): SdPose[] {
  return strip.map((p, i) => {
    const d = o.depth[i] ?? 0;
    if (d <= 0) return p;
    // he goes on sinking back and the arm comes down as the slide runs out: no two frames stand still
    const down = beat(p, {
      y: o.yaw ?? 16, p: -o.lay - 0.8 * (i - 3), ha: -4, dx: -2.5,
      R: [o.high, 0, 1.3, 4, o.high + 26], L: [86, 149, 0.94, 10],
      aR: [-22, 4, 1.2, 14], aL: [(o.arm ?? 118) - 6 * (i - 3), 12, 1.1, 34],
    });
    return blend(p, down, d);
  });
}

// ------------------------------------------------------------------------------ on his feet: the challenge

interface LungeLook {
  readonly depth: readonly number[];
  /** the leg he goes in with [hip, knee, reach] and the one that pushes */
  readonly lead: Leg;
  readonly push: Leg;
  readonly p: number;
  readonly yaw?: number;
}

/** A long low step into the ball: the leading leg out straight, the back knee down, the arms for balance. */
function stageLunge(strip: Strip, o: LungeLook): SdPose[] {
  return strip.map((p, i) => {
    const d = o.depth[i] ?? 0;
    if (d <= 0) return p;
    const down = beat(p, { y: o.yaw ?? 18, p: o.p, R: o.lead, L: o.push, aR: [-62 + 6 * (i - 3), 12, 1.08, 38], aL: [92 - 7 * (i - 3), 14, 1.06, 48] });
    return blend(p, down, d);
  });
}

// ------------------------------------------------------------------------------------- off the ground, flat

interface AcrobatLook {
  /** the frames he is off his feet and how far the arms and the leg are open in each (0 as it was, 1 full) */
  readonly open: Readonly<Record<number, number>>;
  /** the hand that goes down for the ground and the one thrown up */
  readonly down: Arm;
  readonly up: Arm;
  /** which hand is on the camera's side */
  readonly near: 'R' | 'L';
  readonly isArmsOnly?: boolean;
}

/** Scissors and overhead: the strip's own legs, the kicking one drawn long, the arms thrown clear of the chest. */
function stageAcrobat(strip: Strip, o: AcrobatLook): SdPose[] {
  return strip.map((p, i) => {
    const d = o.open[i] ?? 0;
    if (d <= 0) return p;
    const near = arm(o.down);
    const far = arm(o.up);
    const isNearR = o.near === 'R';
    const long = 1 + 0.2 * d;
    return {
      ...p,
      armFront: undefined,
      legR: o.isArmsOnly ? p.legR : { ...p.legR, reach: long, ab: clamp(p.legR.ab ?? 3, -6, 6), toe: d > 0.7 ? pointed(p.legR.hip, p.legR.knee) : p.legR.toe },
      armR: tweenArm(p.armR, isNearR ? near : far, d),
      armL: tweenArm(p.armL, isNearR ? far : near, d),
    };
  });
}

// --------------------------------------------------------------------------------------------------- all

const VOLLEYS: Partial<Record<PitchSpriteAction, Parameters<typeof stageVolley>[1]>> = {
  volley_kick: { air: 7, lay: 36, high: 92 },
  shot_side_volley: { air: 0, lay: 28, high: 86, yaw: 24 },
  def_overhead_hook_clear: { air: 2, lay: 30, high: 108, yaw: 26 },
  shot_diving_volley: { air: 7, lay: 50, high: 96, yaw: 22, isFalling: true },
};

const SLIDES: Partial<Record<PitchSpriteAction, SlideLook>> = {
  slide_tackle: { depth: [0, 0.55, 0.92, 1, 1, 0.94, 0.5, 0], lay: 40, high: 84 },
  def_recovery_slide_long: { depth: [0, 0.2, 0.48, 0.8, 1, 1, 1, 1, 0.92, 0.7, 0.35, 0], lay: 46, high: 86 },
  def_slide_hook_sweep: { depth: [0, 0.25, 0.7, 1, 1, 1, 0.9, 0.6, 0.25, 0], lay: 34, high: 92, yaw: 26 },
  foul_late_challenge: { depth: [0, 0.3, 0.72, 1, 1, 0.8, 0.35, 0], lay: 26, high: 94, arm: 96 },
  block_lunge: { depth: [0, 0.25, 0.7, 1, 1, 0.88, 0.5, 0], lay: 24, high: 80, arm: 104 },
  pass_sliding_save: { depth: [0, 0.4, 0.75, 0.95, 1, 1, 0.5, 0], lay: 42, high: 88 },
  pass_slide_cross_byline: { depth: [0, 0.2, 0.5, 0.8, 1, 1, 1, 0.95, 0.8, 0.5, 0.25, 0], lay: 36, high: 90, yaw: 24 },
  trap_sliding_toe_rescue: { depth: [0, 0.25, 0.7, 1, 1, 1, 0.8, 0.5, 0.2, 0], lay: 34, high: 84 },
  shot_stretch_slide_finish: { depth: [0, 0.25, 0.65, 0.92, 1, 1, 0.9, 0.65, 0.3, 0], lay: 32, high: 88, arm: 104 },
};

const LUNGES: Partial<Record<PitchSpriteAction, LungeLook>> = {
  standing_poke_tackle: { depth: [0, 0.2, 0.6, 1, 1, 0.7, 0.3, 0], lead: [66, 4, 1.24], push: [-28, 64, 1.04], p: 6 },
  standing_block_tackle: { depth: [0, 0.3, 0.7, 1, 1, 0.7, 0.35, 0], lead: [46, 10, 1.12], push: [-46, 20, 1.12], p: 18 },
  recovery_hook_tackle: { depth: [0, 0.3, 0.7, 1, 1, 0.8, 0.4, 0], lead: [78, 2, 1.24], push: [-16, 70, 1], p: -12 },
  diving_tap_in: { depth: [0, 0.3, 0.75, 1, 1, 0.7, 0.35, 0], lead: [80, 0, 1.32], push: [-52, 34, 1.16], p: 12 },
  def_poke_lunge_step: { depth: [0, 0.2, 0.6, 1, 0.75, 0.4, 0.15, 0], lead: [60, 4, 1.24], push: [-38, 50, 1.08], p: 12 },
  def_lane_stretch_cut: { depth: [0, 0.2, 0.6, 1, 1, 0.65, 0.3, 0], lead: [74, 2, 1.3], push: [-44, 66, 1.08], p: 0 },
};

const ACROBATS: Partial<Record<PitchSpriteAction, AcrobatLook>> = {
  shot_scissors_volley: { open: { 2: 0.4, 3: 0.8, 4: 1, 5: 1, 6: 1, 7: 1, 8: 0.6 }, near: 'R', down: [-24, 10, 1.15, 20], up: [142, 10, 1.15, 40] },
  shot_bicycle_kick: { open: { 2: 0.4, 3: 0.8, 4: 1, 5: 1, 6: 1, 7: 1, 8: 0.7 }, near: 'L', down: [-24, 10, 1.15, 20], up: [142, 10, 1.15, 40] },
  shot_rabona_strike: { open: { 1: 0.5, 2: 1, 3: 1, 4: 1, 5: 0.9, 6: 0.6, 7: 0.3 }, near: 'R', down: [-64, 12, 1.08, 36], up: [98, 12, 1.08, 48], isArmsOnly: true },
  shot_overhead_fall_back: { open: { 2: 0.4, 3: 0.7, 4: 0.7, 5: 1, 6: 1, 7: 1, 8: 0.8, 9: 0.5 }, near: 'L', down: [-24, 10, 1.15, 20], up: [142, 10, 1.15, 40] },
};

/** touches whose point is the trick of the foot, not the strike */
const NOT_STAGED: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>([
  'skill_elastico', 'skill_cruyff', 'skill_ronaldo_chop', 'skill_nutmeg', 'skill_sombrero', 'backheel_pass',
  'pass_heel_flick_onetouch', 'shot_heel_flick_goal', 'shot_scramble_stab',
]);

export function stageStrikes(base: Record<PitchSpriteAction, readonly SdPose[]>): void {
  for (const action of Object.keys(base) as PitchSpriteAction[]) {
    const strip = base[action];
    const volley = VOLLEYS[action];
    const slide = SLIDES[action];
    const lunge = LUNGES[action];
    const acrobat = ACROBATS[action];
    if (volley) base[action] = stageVolley(strip, volley);
    else if (slide) base[action] = stageSlide(strip, slide);
    else if (acrobat) base[action] = stageAcrobat(strip, acrobat);
    else if (lunge) base[action] = stageLunge(strip, lunge);
    else if (!NOT_STAGED.has(action) && strip.some((p) => p.smear)) base[action] = stageKick(strip);
  }
}
