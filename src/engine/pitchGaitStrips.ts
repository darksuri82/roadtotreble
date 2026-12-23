/**
 * v13.0 gaits built from the ground up: the planted boot is placed first (it goes back under him exactly as
 * far as he travels) and the leg is solved to reach it, so a step never skates. Forward, backward and
 * sideways steps, the drive off the mark, the lean into a curve, the heavy legs late on.
 *
 * Render-only strips (16 poses a stride); `pitchGaitDress` picks which one a man is drawn in.
 */
import type { SdFaceMood, SdLegPose, SdPose } from './pitchSdSpriteRig';

/** World px a stride covers (1500 px pitch length); the drawn phase runs on exactly this. */
export const V13_GAIT_STRIDE_PX = {
  gait_accel_drive: 47,
  gait_curve_lean_in: 56,
  gait_curve_lean_out: 56,
  gait_walk_back: 22,
  gait_side_walk: 17,
  gait_side_shuffle: 25,
  gait_jockey_press: 26,
  gait_jockey_retreat: 25,
  gait_tired_walk: 24,
  gait_tired_jog: 40,
  gait_call_run: 44,
  gait_shield_run: 42,
} as const;
export type V13GaitAction = keyof typeof V13_GAIT_STRIDE_PX;
export const V13_GAITS = Object.keys(V13_GAIT_STRIDE_PX) as readonly V13GaitAction[];

/** Strides (px) of the five older strips redrawn on the solved legs. */
export const V13_REDRAWN_STRIDE_PX = {
  jockey_defend: 25.5,
  gk_sidestep_shuffle: 24,
  backpedal_track: 28.5,
  gk_backpedal_track: 27.3,
  decel_plant_cut: 36.6,
} as const;

export const V13_GAIT_FRAMES = 16;

const DEG = Math.PI / 180;

/** Screen depth of the drawn ground: a metre up the pitch is this share of a metre along it (700 x 68 / 1500 x 105). */
export const GROUND_DEPTH_RATIO = 700 / 68 / (1500 / 105);

export interface GaitRigLengths {
  readonly thigh: number;
  readonly shin: number;
  readonly hipHalf: number;
}

/**
 * How a sprite view shows the ground: the way he heads (deg; 0 along the screen, 90 toward the lens), how
 * far each frame's body is turned, and the tilt the legs are drawn with.
 */
export interface GaitViewGeometry {
  readonly heading: number;
  readonly bodyYaw: (k: number) => number;
  readonly legElev: number;
}

/** The boot in the air is drawn no deeper than this share of its reach (the cell has only so much head room). */
const SWING_DEPTH_SHARE = 0.32;

interface IkGaitSpec {
  /** which way the strip travels in his own frame: forward / backward / to his right */
  readonly travel: GaitTravel;
  readonly stride: number;
  /** share of the stride each boot is down */
  readonly duty: number;
  /** hip height over the ankle on the ground (px): 16.8 is a straight leg */
  readonly hip: number;
  /** how high the swinging boot comes up (px), and how late in the swing it peaks (1 = middle) */
  readonly lift: number;
  readonly liftSkew?: number;
  /** boots this far outside the hips (px) */
  readonly width: number;
  /** the feet reach this far ahead (+) / behind (-) of the hips on average (px) */
  readonly lead?: number;
  /** a sideways step is taken staggered: his left boot this far ahead of his right one (px) */
  readonly stagger?: number;
  /** flight height (px) between two plants of a run; a walk stays on the turf */
  readonly flight?: number;
  /** body sink at the plant (px) */
  readonly sink?: number;
  /** toe angle in the air (90 flat, 130 pointed) */
  readonly swingToe?: number;
  readonly body: (swing: number, lift: number, k: number) => Omit<SdPose, 'legR' | 'legL' | 'bob'>;
}

export type GaitTravel = 'forward' | 'back' | 'side';
const TRAVEL_TURN: Readonly<Record<GaitTravel, number>> = { forward: 0, back: 180, side: 90 };

const wrap01 = (v: number): number => ((v % 1) + 1) % 1;
const r1 = (v: number): number => Math.round(v * 10) / 10;

/** The hip / knee angles that put the ankle at (f, down, out) from the hip. */
export function solveLegTo(
  rig: GaitRigLengths,
  f: number,
  down: number,
  out: number,
): { hip: number; knee: number; ab: number } {
  const full = rig.thigh + rig.shin;
  const ab = Math.asin(Math.max(-0.7, Math.min(0.7, out / full)));
  const ca = Math.cos(ab);
  const t = rig.thigh * ca;
  const s = rig.shin * ca;
  const d = Math.max(Math.abs(t - s) + 0.2, Math.min(t + s - 0.02, Math.hypot(f, down)));
  const cosK = (d * d - t * t - s * s) / (2 * t * s);
  const knee = Math.acos(Math.max(-1, Math.min(1, cosK)));
  const line = Math.atan2(f, down);
  const hip = line + Math.atan2(s * Math.sin(knee), t + s * Math.cos(knee));
  return { hip: hip / DEG, knee: knee / DEG, ab: ab / DEG };
}

/** A foot on the ground plane of a view: `along` its travel, `side` his right (+1) or left boot, `out` its width. */
function footOnGround(
  g: GaitViewGeometry,
  rig: GaitRigLengths,
  k: number,
  travel: GaitTravel,
  along: number,
  lead: number,
  side: 1 | -1,
  out: number,
  planted: boolean,
): { f: number; out: number } {
  const tau = (g.heading + TRAVEL_TURN[travel]) * DEG;
  const th = g.heading * DEG;
  const depth = g.legElev > 0 ? (planted ? GROUND_DEPTH_RATIO / g.legElev : SWING_DEPTH_SHARE / g.legElev) : 1;
  const w = side * (rig.hipHalf + out);
  const x = along * Math.cos(tau) + lead * Math.cos(th) - w * Math.sin(th);
  const z = along * Math.sin(tau) * depth + lead * Math.sin(th) * depth + w * Math.cos(th);
  const psi = g.bodyYaw(k) * DEG;
  const f = x * Math.cos(psi) + z * Math.sin(psi);
  const r = -x * Math.sin(psi) + z * Math.cos(psi);
  return { f, out: side * r - rig.hipHalf };
}

type GaitLegSpec = Omit<IkGaitSpec, 'body'>;

function ikLegs(
  spec: GaitLegSpec,
  rig: GaitRigLengths,
  g: GaitViewGeometry,
  k: number,
  frames: number = V13_GAIT_FRAMES,
  phase0 = 0,
): { legR: SdLegPose; legL: SdLegPose } {
  const reach = (spec.stride * spec.duty) / 2;
  const feet = ([1, -1] as const).map((side) => {
    const lead = (spec.lead ?? 0) - (side * (spec.stagger ?? 0)) / 2;
    // a frame shows the middle of its share of the stride
    const p = wrap01((k + 0.5) / frames + phase0 + (side === 1 ? 0 : 0.5));
    if (p < spec.duty) {
      const at = footOnGround(g, rig, k, spec.travel, reach - spec.stride * p, lead, side, spec.width, true);
      return { ...at, up: 0, toe: 90, down: true };
    }
    const t = (p - spec.duty) / (1 - spec.duty);
    const along = -reach + 2 * reach * t * t * (3 - 2 * t);
    const up = spec.lift * Math.sin(Math.PI * Math.pow(t, spec.liftSkew ?? 0.85));
    const at = footOnGround(g, rig, k, spec.travel, along, lead, side, spec.width, false);
    return { ...at, up: Math.max(1.1, up), toe: t < 0.75 ? (spec.swingToe ?? 112) : 90, down: false };
  });
  return plantLegs(rig, feet, spec.hip);
}

interface SolvedFoot {
  readonly f: number;
  readonly out: number;
  readonly up: number;
  readonly toe: number | undefined;
  readonly down: boolean;
}

/** Both legs from their feet: the hips come down just enough for every boot on the ground to be flat on it. */
function plantLegs(rig: GaitRigLengths, feet: readonly SolvedFoot[], hip: number): { legR: SdLegPose; legL: SdLegPose } {
  const full = rig.thigh + rig.shin - 0.05;
  let h = hip;
  for (const q of feet) if (q.down) h = Math.min(h, Math.sqrt(Math.max(36, full * full - q.f * q.f - q.out * q.out)));
  const [legR, legL] = feet.map((q) => {
    const leg = solveLegTo(rig, q.f, h - q.up, q.out);
    return { hip: r1(leg.hip), knee: r1(leg.knee), ab: r1(leg.ab), toe: q.toe };
  });
  return { legR, legL };
}

function ikGait(spec: IkGaitSpec, rig: GaitRigLengths, g: GaitViewGeometry | null): SdPose[] {
  const out: SdPose[] = [];
  for (let k = 0; k < V13_GAIT_FRAMES; k += 1) {
    const p = (k + 0.5) / V13_GAIT_FRAMES;
    const swing = Math.cos(p * Math.PI * 2);
    // twice a stride: low just after each plant, high between two
    const half = wrap01(p * 2);
    const downShare = Math.min(1, spec.duty * 2);
    let bob = 0;
    if (spec.flight && downShare < 1 && half >= downShare) {
      bob = Math.max(1, spec.flight * Math.sin((Math.PI * (half - downShare)) / (1 - downShare)));
    }
    const sink = (spec.sink ?? 0) * Math.max(0, Math.cos((half - 0.18) * Math.PI * 2));
    const body = spec.body(swing, bob, k);
    const geo = g ?? sideGeometry(spec.travel, () => body.yaw);
    out.push({
      ...body,
      hipSwing: 1,
      legElev: geo.legElev > 0 ? geo.legElev : undefined,
      bob: bob > 0 ? r1(bob) : sink > 0 ? r1(-sink) : 0,
      ...ikLegs(spec, rig, geo, k),
    });
  }
  return out;
}

/** Leg tilt of the plain side strip: only a sideways step moves into the picture there. */
export const SIDE_STEP_LEG_ELEV = 0.5;
/** Leg tilt of the three-quarter and the front / back views. */
export const VIEW_LEG_ELEV: readonly number[] = [0, 0.55, 0.55, 0.6, 0.6];
/** The way he heads in each view (deg on the ground). */
export const VIEW_HEADING: readonly number[] = [0, 45, -45, 90, -90];

function sideGeometry(travel: GaitTravel, bodyYaw: (k: number) => number): GaitViewGeometry {
  return { heading: 0, bodyYaw, legElev: travel === 'side' ? SIDE_STEP_LEG_ELEV : 0 };
}

export interface LockGaitInput {
  readonly poses: readonly SdPose[];
  readonly stridePx: number;
  readonly rig: GaitRigLengths;
  readonly view: number;
  /** the body's turn on frame k in this view */
  readonly bodyYaw: (k: number) => number;
  /** legs solved outright (a walk, a brake: both boots down for much of the stride) */
  readonly legs?: SolvedLegSpec;
}

export type SolvedLegSpec = Omit<GaitLegSpec, 'travel' | 'stride'>;

/** v13.0 the older strips whose authored steps cannot hold the ground: their own body, solved legs. */
export const V13_SOLVED_LEGS = {
  walk_scan: { duty: 0.6, hip: 15.8, lift: 2.8, width: 1.2, swingToe: 104 },
  gk_hold_walk_cradle: { duty: 0.6, hip: 15.6, lift: 2.6, width: 1.8, swingToe: 102 },
  dribble_slow_stalk: { duty: 0.54, hip: 13.6, lift: 3.6, width: 2.6, swingToe: 106 },
  // weight back, the boots planted out in front of him
  stop_and_go_burst: { duty: 0.38, hip: 13, lift: 9.4, liftSkew: 0.85, width: 1.6, lead: -3, flight: 2.4, swingToe: 112 },
} as const satisfies Readonly<Record<string, SolvedLegSpec>>;

/**
 * v13.0 an authored running strip with its boots put on the ground: every pose keeps its own legs in the
 * air (the scissor, the heel kick, the knee drive), and while a boot is down it goes back under him by the
 * ground he covers, straight along the way he runs, whatever view he is drawn in.
 */
export function lockGaitLegs(c: LockGaitInput): SdPose[] {
  const n = c.poses.length;
  const g: GaitViewGeometry = { heading: VIEW_HEADING[c.view], bodyYaw: c.bodyYaw, legElev: VIEW_LEG_ELEV[c.view] };
  if (c.legs) {
    // the slow / braking steps: the authored body over legs solved outright, in step with its arms
    const spec: GaitLegSpec = { ...c.legs, travel: 'forward', stride: c.stridePx };
    let lead = 0;
    for (let i = 1; i < n; i += 1) if (c.poses[i].legR.hip > c.poses[lead].legR.hip) lead = i;
    const downShare = spec.duty * 2;
    return c.poses.map((p, k) => {
      const phase = wrap01((k + 0.5 - lead) / n);
      const half = wrap01(phase * 2);
      const flying = downShare < 1 && half >= downShare;
      return {
        ...p,
        hipSwing: 1,
        legElev: g.legElev > 0 ? g.legElev : undefined,
        bob: flying
          ? Math.max(1, r1((spec.flight ?? 1) * Math.sin((Math.PI * (half - downShare)) / (1 - downShare))))
          : Math.min(0, p.bob ?? 0),
        ...ikLegs(spec, c.rig, g, k, n, -lead / n),
      };
    });
  }
  const full = c.rig.thigh + c.rig.shin;
  // the ankles as authored: how far along, how far down, how wide
  const raw = c.poses.map((p) => {
    const one = (l: SdLegPose): { f: number; down: number; out: number } => {
      const hip = l.hip * (p.hipSwing ?? 1) * DEG;
      const shin = hip - l.knee * DEG;
      const ab = (l.ab ?? 3) * DEG;
      return {
        f: (c.rig.thigh * Math.sin(hip) + c.rig.shin * Math.sin(shin)) * Math.cos(ab),
        down: (c.rig.thigh * Math.cos(hip) + c.rig.shin * Math.cos(shin)) * Math.cos(ab),
        out: Math.min(3.2, full * Math.sin(ab)),
      };
    };
    return [one(p.legR), one(p.legL)] as const;
  });
  const grounded = c.poses.map((p) => Math.round(p.bob ?? 0) <= 0 && (p.air ?? 0) <= 0);
  const downAt: boolean[][] = [0, 1].map((s) =>
    c.poses.map((_, i) => {
      if (!grounded[i]) return false;
      const me = raw[i][s];
      const low = Math.max(raw[i][0].down, raw[i][1].down);
      const goesBack = raw[(i + 1) % n][s].f < me.f + 0.3;
      return low - me.down < 1.6 && goesBack;
    }),
  );
  // someone is always down on a grounded frame
  for (let i = 0; i < n; i += 1) {
    if (grounded[i] && !downAt[0][i] && !downAt[1][i]) downAt[raw[i][0].down >= raw[i][1].down ? 0 : 1][i] = true;
  }
  // along the ground: linear while down (centred on the authored stance), authored in the air
  const sideScale = c.view === 0 ? Math.cos(c.bodyYaw(0) * DEG) : 1;
  const along: number[][] = [0, 1].map((s) => {
    const a = raw.map((r) => r[s].f * sideScale);
    for (let i = 0; i < n; i += 1) {
      if (!downAt[s][i] || downAt[s][(i - 1 + n) % n]) continue;
      let len = 0;
      let sum = 0;
      while (len < n && downAt[s][(i + len) % n]) {
        sum += raw[(i + len) % n][s].f * sideScale;
        len += 1;
      }
      const mid = sum / len;
      const step = c.stridePx / n;
      for (let q = 0; q < len; q += 1) a[(i + q) % n] = mid + step * ((len - 1) / 2 - q);
      // the pose either side leads in / carries on from the plant
      const before = (i - 1 + n) % n;
      const after = (i + len) % n;
      if (!downAt[s][before]) a[before] = (a[before] + mid + step * ((len + 1) / 2)) / 2;
      if (!downAt[s][after]) a[after] = (a[after] + mid - step * ((len + 1) / 2)) / 2;
    }
    return a;
  });
  return c.poses.map((p, k) => {
    const feet = [0, 1].map((s): SolvedFoot => {
      const side = s === 0 ? 1 : -1;
      const down = downAt[s][k];
      const at = footOnGround(g, c.rig, k, 'forward', along[s][k], 0, side, raw[k][s].out, down);
      const low = Math.max(raw[k][0].down, raw[k][1].down);
      const up = down ? 0 : grounded[k] ? Math.max(1.2, low - raw[k][s].down) : low - raw[k][s].down;
      const authored = s === 0 ? p.legR.toe : p.legL.toe;
      return { ...at, up, toe: down ? 90 : authored, down };
    });
    const { legR, legL } = plantLegs(c.rig, feet, Math.max(raw[k][0].down, raw[k][1].down));
    return { ...p, hipSwing: 1, legElev: g.legElev > 0 ? g.legElev : undefined, legR, legL };
  });
}

interface ArmSwing {
  readonly gain: number;
  readonly centre: number;
  readonly elbow: number;
  readonly ab: number;
}

/** The arm goes with the opposite leg. */
function arms(swing: number, a: ArmSwing): Pick<SdPose, 'armR' | 'armL'> {
  const r = -swing * a.gain + a.centre;
  const l = swing * a.gain + a.centre;
  return {
    armR: { sh: r1(r), el: r1(a.elbow + Math.max(0, r) * 0.25), ab: a.ab },
    armL: { sh: r1(l), el: r1(a.elbow + Math.max(0, l) * 0.25), ab: a.ab },
  };
}

interface UpperSpec {
  readonly yaw: number;
  readonly headYaw: number;
  readonly headSweep?: number;
  readonly pitch: number;
  readonly roll?: number;
  readonly rock?: number;
  readonly twist?: number;
  readonly headTilt?: number;
  readonly nod?: number;
  readonly mood: SdFaceMood;
  readonly hair?: number;
}

function upper(u: UpperSpec, swing: number, lift: number, k: number): Omit<SdPose, 'legR' | 'legL' | 'armR' | 'armL' | 'bob'> {
  const s = Math.sin((k / V13_GAIT_FRAMES) * Math.PI * 2);
  return {
    yaw: u.yaw,
    headYaw: r1(u.headYaw + (u.headSweep ?? 0) * s),
    headTilt: r1((u.headTilt ?? 0) + (u.nod ?? 0) * Math.cos((k / V13_GAIT_FRAMES) * Math.PI * 4)),
    pitch: u.pitch,
    roll: r1((u.roll ?? 0) + (u.rock ?? 0) * swing),
    torsoYaw: r1((u.twist ?? 0) * swing),
    faceMood: u.mood,
    hairLag: { x: u.hair ?? 0, y: lift >= 1.5 ? 1 : lift === 0 && k % 8 === 2 ? -1 : 0 },
  };
}

export type V13SolvedGait = V13GaitAction | keyof typeof V13_REDRAWN_STRIDE_PX;

function gaitSpecs(): Record<V13SolvedGait, IkGaitSpec> {
  const S = V13_GAIT_STRIDE_PX;
  const O = V13_REDRAWN_STRIDE_PX;
  /** his weight inside the bend, the eyes and the inside shoulder going round it with him */
  const lean = (side: 1 | -1): IkGaitSpec => ({
    travel: 'forward', stride: S.gait_curve_lean_in, duty: 0.31, hip: 13.6, lift: 9.5, liftSkew: 0.72, width: 1.2, lead: -1,
    flight: 3.4, sink: 1, swingToe: 122,
    body: (sw, up, k) => {
      const u = upper({ yaw: 22, headYaw: side > 0 ? 74 : 12, pitch: side > 0 ? 18 : 13, roll: side * 19, twist: 10, mood: 'determined', headTilt: side > 0 ? 6 : -2, hair: -1 }, sw, up, k);
      return {
        ...u,
        torsoYaw: r1((u.torsoYaw ?? 0) + side * 12),
        // the inside arm tucked low, the outside one swinging wide
        armR: { sh: r1(-sw * (side > 0 ? 34 : 62) + 4), el: side > 0 ? 98 : 70, ab: side > 0 ? 8 : 50 },
        armL: { sh: r1(sw * (side > 0 ? 62 : 34) + 4), el: side > 0 ? 70 : 98, ab: side > 0 ? 50 : 8 },
      };
    },
  });
  return {
    // the first steps off the mark: the body thrown ahead of the feet, the knees punched up, big arms
    gait_accel_drive: {
      travel: 'forward', stride: S.gait_accel_drive, duty: 0.34, hip: 12.8, lift: 10, liftSkew: 0.95, width: 1.2, lead: -2,
      flight: 2.6, sink: 0.9, swingToe: 104,
      body: (sw, up, k) => ({
        ...upper({ yaw: 18, headYaw: 40, pitch: 26, twist: 15, mood: 'determined', headTilt: 8, nod: 2, hair: -1 }, sw, up, k),
        ...arms(sw, { gain: 78, centre: 2, elbow: 82, ab: 16 }),
      }),
    },
    gait_curve_lean_in: lean(1),
    gait_curve_lean_out: lean(-1),
    // walking backwards, the eyes on the play
    gait_walk_back: {
      travel: 'back', stride: S.gait_walk_back, duty: 0.62, hip: 15.4, lift: 2.6, width: 1.6,
      sink: 0.4, swingToe: 96,
      body: (sw, up, k) => ({
        ...upper({ yaw: 34, headYaw: 54, headSweep: 12, pitch: -3, twist: 5, rock: 2, mood: 'confident', headTilt: 2 }, sw, up, k),
        ...arms(sw, { gain: 16, centre: 6, elbow: 24, ab: 20 }),
      }),
    },
    // stepping across upright, one boot out and the other closed up to it
    gait_side_walk: {
      travel: 'side', stride: S.gait_side_walk, duty: 0.6, hip: 15.2, lift: 2.4, width: 3.6, stagger: 6,
      sink: 0.5, swingToe: 92,
      body: (sw, up, k) => ({
        ...upper({ yaw: 34, headYaw: 56, headSweep: 14, pitch: 3, rock: 3, mood: 'confident', headTilt: 2 }, sw, up, k),
        ...arms(sw, { gain: 9, centre: 8, elbow: 28, ab: 26 }),
      }),
    },
    // the quick shuffle across: knees bent, the arms out for balance, a skip between the plants
    gait_side_shuffle: {
      travel: 'side', stride: S.gait_side_shuffle, duty: 0.46, hip: 13.4, lift: 3.4, width: 4.8, stagger: 6,
      flight: 1.2, sink: 1.1, swingToe: 94,
      body: (sw, up, k) => ({
        ...upper({ yaw: 34, headYaw: 54, pitch: 11, rock: 5, mood: 'determined', headTilt: 6 }, sw, up, k),
        armR: { sh: r1(20 - sw * 16), el: 62, ab: r1(40 + sw * 12) },
        armL: { sh: r1(20 + sw * 16), el: 62, ab: r1(40 - sw * 12) },
      }),
    },
    // closing the man down: low short steps forward, side-on, an arm ready
    gait_jockey_press: {
      travel: 'forward', stride: S.gait_jockey_press, duty: 0.52, hip: 12.2, lift: 3, width: 4.4, lead: 0.6,
      sink: 0.8, swingToe: 94,
      body: (sw, up, k) => ({
        ...upper({ yaw: 40, headYaw: 40, pitch: 19, twist: 8, mood: 'determined', headTilt: 6 }, sw, up, k),
        armR: { sh: r1(34 - sw * 14), el: 46, ab: 52 },
        armL: { sh: r1(-8 + sw * 18), el: 54, ab: 46 },
      }),
    },
    // giving ground in front of him: low, the weight over the toes, small quick steps back
    gait_jockey_retreat: {
      travel: 'back', stride: S.gait_jockey_retreat, duty: 0.52, hip: 12.4, lift: 2.8, width: 4.6, lead: 1.4,
      sink: 0.8, swingToe: 92,
      body: (sw, up, k) => ({
        ...upper({ yaw: 40, headYaw: 38, pitch: 15, twist: 6, rock: 3, mood: 'determined', headTilt: 6 }, sw, up, k),
        armR: { sh: r1(26 + sw * 12), el: 50, ab: 58 },
        armL: { sh: r1(10 - sw * 12), el: 52, ab: 54 },
      }),
    },
    // the legs gone: the head hung, the shoulders dropped, the boots barely leaving the grass
    gait_tired_walk: {
      travel: 'forward', stride: S.gait_tired_walk, duty: 0.64, hip: 14.6, lift: 1.4, width: 2.6,
      sink: 1.2, swingToe: 98,
      body: (sw, up, k) => ({
        ...upper({ yaw: 32, headYaw: 40, pitch: 17, twist: 6, rock: 4, mood: 'pain', headTilt: 20, nod: 3 }, sw, up, k),
        ...arms(sw, { gain: 13, centre: 16, elbow: 10, ab: 10 }),
      }),
    },
    gait_tired_jog: {
      travel: 'forward', stride: S.gait_tired_jog, duty: 0.42, hip: 13.2, lift: 4, liftSkew: 0.8, width: 2.4,
      flight: 0.9, sink: 2, swingToe: 106,
      body: (sw, up, k) => ({
        ...upper({ yaw: 28, headYaw: 44, pitch: 15, twist: 7, rock: 6, mood: 'pain', headTilt: 14, nod: 5 }, sw, up, k),
        ...arms(sw, { gain: 26, centre: 14, elbow: 44, ab: 12 }),
      }),
    },
    // on the move and asking for it: the far arm up, the other still pumping
    gait_call_run: {
      travel: 'forward', stride: S.gait_call_run, duty: 0.38, hip: 14, lift: 7.4, liftSkew: 0.75, width: 1.8,
      flight: 2, sink: 0.8, swingToe: 114,
      body: (sw, up, k) => ({
        ...upper({ yaw: 28, headYaw: 66, headSweep: 6, pitch: 5, twist: 6, mood: 'shout', headTilt: -4 }, sw, up, k),
        armR: { sh: r1(-sw * 42 + 4), el: 74, ab: 16 },
        armL: { sh: r1(158 + sw * 7), el: r1(8 + sw * 5), ab: 24 },
      }),
    },
    // carrying a man on his arm: side-on to him, the bar of the forearm out, the ball side low
    gait_shield_run: {
      travel: 'forward', stride: S.gait_shield_run, duty: 0.44, hip: 12.8, lift: 5.4, liftSkew: 0.8, width: 3.4,
      flight: 1, sink: 1, swingToe: 106,
      body: (sw, up, k) => ({
        ...upper({ yaw: 36, headYaw: 62, headSweep: 10, pitch: 15, roll: 6, twist: 6, mood: 'determined', headTilt: 8 }, sw, up, k),
        armR: { sh: r1(24 - sw * 24), el: 70, ab: 26 },
        armL: { sh: r1(-46 + sw * 8), el: 34, ab: 72 },
      }),
    },
    // ---- redrawn on the solved legs (same job, same look, no skating)
    // the outfield jockey across: low and side-on, one hand toward the man, the other behind for balance
    jockey_defend: {
      travel: 'side', stride: O.jockey_defend, duty: 0.52, hip: 11.6, lift: 2.8, width: 5.2, stagger: 13,
      sink: 0.9, swingToe: 92,
      body: (sw, up, k) => ({
        ...upper({ yaw: 38, headYaw: 50, pitch: 16, rock: 4, twist: 5, mood: 'determined', headTilt: 6 }, sw, up, k),
        armR: { sh: r1(-38 - sw * 8), el: 22, ab: r1(56 + sw * 8) },
        armL: { sh: r1(74 + sw * 8), el: 10, ab: r1(46 - sw * 8) },
      }),
    },
    // the keeper across his line: gloves set in front of him, the feet never crossing
    gk_sidestep_shuffle: {
      travel: 'side', stride: O.gk_sidestep_shuffle, duty: 0.5, hip: 12.4, lift: 2.6, width: 5.4, stagger: 10,
      sink: 0.8, swingToe: 92,
      body: (sw, up, k) => ({
        ...upper({ yaw: 36, headYaw: 50, pitch: 13, rock: 3, mood: 'determined', headTilt: 5 }, sw, up, k),
        armR: { sh: r1(-16 - sw * 5), el: 30, ab: r1(62 + sw * 6) },
        armL: { sh: r1(66 + sw * 5), el: 24, ab: r1(48 - sw * 6) },
      }),
    },
    // the outfield backpedal: upright on the balls of his feet, the arms working, the eyes on the ball
    backpedal_track: {
      travel: 'back', stride: O.backpedal_track, duty: 0.46, hip: 14, lift: 4.4, width: 2.6,
      flight: 1, sink: 0.6, swingToe: 98,
      body: (sw, up, k) => ({
        ...upper({ yaw: 34, headYaw: 50, pitch: -5, twist: 8, mood: 'determined', headTilt: 6 }, sw, up, k),
        armR: { sh: r1(-2 + sw * 34), el: 38, ab: 46 },
        armL: { sh: r1(30 - sw * 34), el: 32, ab: 36 },
      }),
    },
    // pulling up: the boots planted out in front of him, the hips back and low, the arms out for balance
    decel_plant_cut: {
      travel: 'forward', stride: O.decel_plant_cut, duty: 0.4, hip: 12.6, lift: 4.2, liftSkew: 0.8, width: 1.4, lead: 2.2,
      flight: 0.8, sink: 1, swingToe: 84,
      body: (sw, up, k) => ({
        ...upper({ yaw: 30, headYaw: 56, pitch: -7, twist: 7, rock: 4, mood: 'determined', headTilt: 8, nod: 2, hair: 1 }, sw, up, k),
        armR: { sh: r1(26 - sw * 24), el: 42, ab: r1(40 + up * 5) },
        armL: { sh: r1(26 + sw * 24), el: 42, ab: r1(40 + up * 5) },
      }),
    },
    gk_backpedal_track: {
      travel: 'back', stride: O.gk_backpedal_track, duty: 0.48, hip: 13, lift: 3.4, width: 4,
      flight: 0.8, sink: 0.8, swingToe: 96,
      body: (sw, up, k) => ({
        ...upper({ yaw: 36, headYaw: 50, pitch: 4, twist: 5, mood: 'determined', headTilt: 5 }, sw, up, k),
        armR: { sh: r1(40 + sw * 8), el: 54, ab: 50 },
        armL: { sh: r1(42 - sw * 8), el: 54, ab: 52 },
      }),
    },
  };
}

const GAIT_SPECS = gaitSpecs();
export const V13_SOLVED_GAITS = Object.keys(GAIT_SPECS) as readonly V13SolvedGait[];

export function isV13SolvedGait(action: string): action is V13SolvedGait {
  return Object.prototype.hasOwnProperty.call(GAIT_SPECS, action);
}

/** Which way a strip travels (his own frame); the authored runs all go forward. */
export function resolveGaitTravel(action: string): GaitTravel {
  return isV13SolvedGait(action) ? GAIT_SPECS[action].travel : 'forward';
}

/** One solved gait's side strip, on the reference (M) rig. */
export function buildV13GaitStrip(action: V13SolvedGait, rig: GaitRigLengths): SdPose[] {
  return ikGait(GAIT_SPECS[action], rig, null);
}

/** ... and turned into one of the 8-direction views (its feet solved again for that view's ground). */
export function buildV13GaitViewStrip(
  action: V13SolvedGait,
  rig: GaitRigLengths,
  view: number,
  yawOffset: number,
): SdPose[] {
  const spec = GAIT_SPECS[action];
  const g: GaitViewGeometry = {
    heading: VIEW_HEADING[view],
    bodyYaw: (k) => spec.body(1, 0, k).yaw + yawOffset,
    legElev: VIEW_LEG_ELEV[view],
  };
  return ikGait(spec, rig, g);
}
