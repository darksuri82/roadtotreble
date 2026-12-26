/**
 * v15.1 how a header, a save, a trap and a trick are staged. Drawn at their true size these bodies barely
 * moved: a header was a man standing with an arm out, a save a keeper with his arms held level. Here the
 * beats that carry the action are written out in full (the arch and the snap of a header, the gloves flung
 * past the head, the chest thrown out under a ball) and the frames between them run from one to the next.
 *
 * Frames only: strip lengths, contact frames, timings and the height of a jump stay as they were.
 */
import type { PitchSpriteAction } from './pitchSimTypes';
import type { SdArmPose, SdLegPose, SdPose } from './pitchSdSpriteRig';
import { beat, blend } from './pitchStrikeStaging';
import type { Arm, Beat, Leg, Strip } from './pitchStrikeStaging';

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** The beats of a strip by frame; a frame between two beats is drawn on the way from one to the other. */
type Beats = Readonly<Record<number, Beat>>;

function stageBeats(strip: Strip, beats: Beats): SdPose[] {
  const at = Object.keys(beats).map(Number).sort((a, b) => a - b);
  // the spine draws out as he leaves the ground (the overlapping pass leaves a written head alone)
  const rises = (i: number): number | undefined => (i > 0 && (strip[i].air ?? 0) - (strip[i - 1].air ?? 0) >= 1.5 ? 1 : undefined);
  const written = new Map(at.map((i) => [i, { ...beat(strip[i], beats[i]), air: beats[i].air ?? strip[i].air ?? 0, stretch: rises(i) }]));
  return strip.map((p, i) => {
    const own = written.get(i);
    if (own) return own;
    const before = at.filter((k) => k < i).at(-1);
    const after = at.find((k) => k > i);
    if (before === undefined || after === undefined) return p;
    const way = blend(written.get(before)!, written.get(after)!, (i - before) / (after - before));
    return { ...way, air: p.air, stretch: rises(i), smear: p.smear, hairLag: p.hairLag, faceMood: p.faceMood };
  });
}

// ------------------------------------------------------------------------------------------------ headers

/** The arch: hips and chest out, head back, heels behind him, the arms flung wide. */
const arch = (lay: number, over: Partial<Beat> = {}): Beat => ({
  p: -lay, ha: -lay * 0.8, dx: lay * 0.1, R: [-26, 92, 1.04, 8], L: [-6, 70, 1.04, 8], aR: [-74, 14, 1.12, 46], aL: [116, 16, 1.12, 46], ...over,
});
/** The snap: the forehead through the ball, the hips going back as the trunk comes over, the arms torn back, the knees coming up to meet it. */
const snap = (down: number, over: Partial<Beat> = {}): Beat => ({
  p: down, ha: down * 1.15, dx: -down * 0.1, R: [54, 58, 1.04, 8], L: [26, 70, 1.04, 8], aR: [-104, 12, 1.12, 34], aL: [-62, 14, 1.08, 40], face: 'shout', ...over,
});
const crouch = (over: Partial<Beat> = {}): Beat => ({ p: 26, ha: 4, R: [58, 96], L: [40, 92], aR: [-76, 14, 1.08, 30], aL: [-58, 16, 1.06, 30], ...over });
/** Off one leg: the knee driven up, both arms swung up with it. */
const spring = (over: Partial<Beat> = {}): Beat => ({ p: 2, ha: -6, R: [78, 92, 1.02, 8], L: [-18, 12, 1.06, 6], aR: [86, 26, 1.08, 38], aL: [122, 20, 1.1, 38], ...over });
const touchDown = (over: Partial<Beat> = {}): Beat => ({ p: 20, ha: 4, R: [44, 72], L: [14, 58], aR: [-40, 26, 1.04, 44], aL: [58, 26, 1.04, 44], ...over });

const HEADERS: Partial<Record<PitchSpriteAction, Beats>> = {
  header_jump: { 0: crouch(), 1: spring({ L: [-20, 26, 1.02, 6] }), 3: arch(32, { R: [-22, 112, 1.04, 8] }), 4: snap(30), 6: touchDown({ p: 14, R: [22, 34], L: [-6, 30] }), 7: touchDown() },
  shot_header_downward: { 0: crouch({ p: 20, R: [66, 92], L: [30, 96], aL: [44, 30, 1.06, 36] }), 1: spring(), 2: arch(30), 3: snap(29, { ha: 46 }), 5: snap(20, { R: [36, 40], L: [10, 40], aR: [-70, 16, 1.08, 40], aL: [-30, 20, 1.04, 44] }), 7: touchDown() },
  clearance_header_power: { 0: crouch({ p: 30, R: [66, 108], L: [50, 104], aR: [-92, 10, 1.1, 26], aL: [-76, 12, 1.08, 26] }), 1: spring(), 2: arch(34, { aL: [96, 14, 1.14, 52] }), 3: snap(20, { ha: 4, R: [66, 60, 1.04, 8] }), 5: snap(12, { ha: 6, R: [34, 34], L: [6, 36], aR: [-64, 16, 1.08, 44], aL: [40, 20, 1.04, 46] }), 7: touchDown() },
  shot_glancing_header: { 0: crouch({ p: 22, r: -8, R: [48, 90], L: [44, 88], aL: [30, 34, 1.04, 40] }), 1: spring({ r: -6 }), 2: arch(20, { r: -14, y: 30 }), 3: snap(16, { y: 48, ha: 20, r: 14 }), 5: snap(10, { y: 44, ha: 10, r: 10, R: [30, 30], L: [4, 36], aR: [-60, 16, 1.08, 44], aL: [36, 20, 1.04, 48] }), 7: touchDown() },
  near_post_flick_header: { 0: crouch(), 1: spring({ p: 8 }), 2: arch(24, { y: 27, ha: -34, face: 'shout' }), 3: arch(30, { y: 27, ha: -44, R: [-34, 84, 1.04, 8] }), 5: touchDown({ p: 12 }) },
  knockdown_header: { 0: crouch(), 1: spring({ p: 6 }), 3: arch(24), 4: snap(18, { ha: 30, aL: [70, 16, 1.1, 50] }), 6: touchDown({ p: 14, R: [22, 34], L: [-6, 30] }), 7: touchDown() },
  trap_header_cushion: { 0: crouch({ p: 14, R: [36, 62], L: [26, 60] }), 2: arch(14, { ha: -20, R: [14, 40], L: [-14, 34] }), 3: arch(22, { ha: -30, R: [22, 58], L: [-10, 50], aR: [-58, 18, 1.1, 54], aL: [92, 18, 1.1, 54] }), 5: touchDown({ p: 4, ha: 18 }) },
  shot_header_power_neck: {
    0: { p: 18, R: [52, 64], L: [-30, 40], aR: [-62, 30, 1.06, 28], aL: [66, 40, 1.04, 28] }, 1: spring({ p: 8 }), 4: arch(36, { R: [-30, 104, 1.04, 8] }), 5: snap(32, { ha: 38 }),
    7: snap(20, { R: [36, 40], L: [10, 40], aR: [-70, 16, 1.08, 40], aL: [-20, 20, 1.04, 44] }), 9: touchDown({ p: 14, R: [24, 36], L: [-6, 32] }), 10: touchDown({ p: 26, R: [50, 86], L: [28, 74] }),
  },
  def_high_jump_cross_cut: {
    0: { p: 18, R: [52, 64], L: [-30, 40], aR: [-62, 30, 1.06, 28], aL: [66, 40, 1.04, 28] }, 1: spring({ y: 34 }), 4: arch(28, { y: 34, R: [40, 96, 1.04, 8], L: [-24, 40, 1.06, 6] }), 5: snap(16, { y: 40, ha: 2, R: [70, 84, 1.04, 8], L: [-18, 44, 1.06, 6] }),
    7: snap(10, { y: 42, ha: 4, R: [36, 40], L: [4, 40], aR: [-58, 18, 1.08, 46], aL: [46, 20, 1.04, 48] }), 9: touchDown({ y: 40, p: 24, R: [50, 86], L: [28, 74] }),
  },
};

// ------------------------------------------------------------------------------------------------ the chest

const CHESTS: Partial<Record<PitchSpriteAction, Beats>> = {
  chest_trap: {
    0: { p: -4, ha: -8, R: [22, 34], L: [-10, 20], aR: [-34, 22, 1.08, 52], aL: [58, 22, 1.08, 52] },
    3: { p: -30, ha: -8, R: [40, 74], L: [16, 62], aR: [-58, 18, 1.12, 58], aL: [66, 20, 1.12, 60] },
    5: { p: -12, ha: 16, R: [32, 56], L: [4, 42], aR: [-46, 24, 1.08, 54], aL: [52, 26, 1.08, 54] },
  },
  trap_chest_drop_forward: {
    0: { p: -4, ha: -8, R: [24, 36], L: [-14, 20], aR: [-34, 22, 1.08, 52], aL: [58, 22, 1.08, 52] },
    3: { p: -30, ha: -8, R: [38, 72], L: [14, 60], aR: [-58, 18, 1.12, 58], aL: [66, 20, 1.12, 60] },
    5: { p: 12, ha: 22, R: [40, 62], L: [-16, 40], aR: [-52, 24, 1.06, 44], aL: [54, 30, 1.06, 40] },
  },
};

// ------------------------------------------------------------------------------------------- the goalkeeper

const wide: Arm = [168, -10, 1.24, 46];
const low: Leg = [30, 58, 1, 24];

const KEEPERS: Partial<Record<PitchSpriteAction, Beats>> = {
  gk_reflex_block: {
    0: { p: 14, R: low, L: low, aR: [36, 44, 1.06, 40], aL: [36, 44, 1.06, 40] },
    1: { p: 4, r: 8, R: [40, 64, 1.02, 34], L: [6, 34, 1.04, 28], aR: [120, 8, 1.16, 40], aL: [44, 16, 1.12, 56] },
    2: { p: -8, ha: -4, r: 12, face: 'shout', R: [74, 12, 1.16, 38], L: [-4, 40, 1.02, 22], aR: [158, -6, 1.3, 36], aL: [54, 6, 1.24, 66] },
    3: { p: -10, ha: -2, r: 14, face: 'shout', R: [78, 8, 1.18, 40], L: [-6, 44, 1.02, 22], aR: [164, -10, 1.3, 40], aL: [48, 6, 1.24, 68] },
    5: { p: 12, R: [34, 60, 1, 28], L: [22, 52, 1, 26], aR: [54, 40, 1.08, 44], aL: [40, 44, 1.08, 44] },
  },
  gk_starfish_jump: {
    0: { p: 24, R: [52, 90, 1, 28], L: [50, 90, 1, 28], aR: [-34, 20, 1.08, 44], aL: [-34, 20, 1.08, 44] },
    2: { p: 0, ha: -4, face: 'shout', R: [12, 14, 1.14, 46], L: [12, 14, 1.14, 46], aR: wide, aL: wide },
    3: { p: -4, ha: -4, face: 'shout', R: [10, 6, 1.18, 52], L: [10, 6, 1.18, 52], aR: [170, -10, 1.3, 50], aL: [170, -10, 1.3, 50] },
    4: { p: -2, ha: -2, face: 'shout', R: [14, 14, 1.16, 50], L: [14, 14, 1.16, 50], aR: [160, -8, 1.28, 56], aL: [160, -8, 1.28, 56] },
    7: { p: 20, R: [44, 78, 1, 30], L: [42, 78, 1, 30], aR: [30, 24, 1.1, 60], aL: [30, 24, 1.1, 60] },
  },
  gk_high_claim: {
    0: { p: 24, R: [54, 92, 1, 22], L: [46, 90, 1, 22], aR: [-76, 8, 1.14, 30], aL: [-76, 8, 1.14, 30] },
    1: { p: 6, R: [70, 88, 1.02, 14], L: [-10, 18, 1.06, 12], aR: [96, 20, 1.12, 22], aL: [96, 20, 1.12, 22] },
    3: { p: -2, ha: -10, face: 'shout', R: [96, 104, 1.04, 12], L: [-30, 14, 1.1, 10], aR: [168, 4, 1.4, 14], aL: [168, 4, 1.4, 14] },
    4: { p: -4, ha: -8, R: [94, 108, 1.04, 12], L: [-30, 28, 1.06, 10], aR: [166, 8, 1.36, 12], aL: [166, 8, 1.36, 12] },
    5: { p: 0, ha: 0, R: [74, 92, 1.02, 14], L: [-8, 20, 1.06, 12], aR: [132, 34, 1.14, 6], aL: [130, 36, 1.14, 6] },
  },
  gk_claim_two_hand_land: {
    0: { p: 24, R: [54, 92, 1, 22], L: [46, 90, 1, 22], aR: [-76, 8, 1.14, 30], aL: [-76, 8, 1.14, 30] },
    1: { p: 6, R: [70, 88, 1.02, 14], L: [-10, 18, 1.06, 12], aR: [96, 20, 1.12, 22], aL: [96, 20, 1.12, 22] },
    3: { p: 0, ha: -10, face: 'shout', R: [94, 100, 1.04, 12], L: [-34, 24, 1.06, 10], aR: [168, 4, 1.38, 14], aL: [168, 4, 1.38, 14] },
    4: { p: -4, ha: -10, R: [98, 108, 1.04, 12], L: [-38, 38, 1.04, 10], aR: [168, 6, 1.4, 12], aL: [168, 6, 1.4, 12] },
    6: { p: 2, ha: 0, R: [70, 90, 1.02, 14], L: [-8, 20, 1.06, 12], aR: [120, 44, 1.1, 4], aL: [118, 46, 1.1, 4] },
  },
  gk_punch_clear: {
    0: { p: 24, R: [54, 92, 1, 22], L: [44, 88, 1, 22], aR: [-50, 60, 1.04, 24], aL: [40, 40, 1.04, 30] },
    1: { p: 4, R: [72, 90, 1.02, 14], L: [-12, 16, 1.06, 12], aR: [-30, 110, 1.04, 26], aL: [92, 18, 1.1, 40] },
    3: { p: -14, ha: -10, y: 38, R: [70, 98, 1.04, 12], L: [-22, 34, 1.08, 12], aR: [-20, 128, 1.04, 30], aL: [104, 12, 1.16, 44] },
    4: { p: 8, ha: -6, y: 22, face: 'shout', R: [84, 92, 1.04, 12], L: [-24, 22, 1.08, 12], aR: [108, 2, 1.62, 6], aL: [-44, 30, 1.1, 44] },
    5: { p: 12, ha: -2, y: 32, R: [60, 74, 1.04, 14], L: [-14, 26, 1.06, 12], aR: [100, 4, 1.5, 8], aL: [-36, 32, 1.08, 44] },
  },
  gk_double_punch: {
    0: { p: 24, R: [54, 92, 1, 22], L: [44, 88, 1, 22], aR: [-30, 80, 1.04, 24], aL: [-30, 80, 1.04, 24] },
    1: { p: 2, R: [72, 90, 1.02, 14], L: [-12, 16, 1.06, 12], aR: [20, 120, 1.02, 16], aL: [20, 120, 1.02, 16] },
    2: { p: -14, ha: -10, y: 38, R: [64, 100, 1.04, 12], L: [-20, 40, 1.08, 12], aR: [30, 132, 1.02, 18], aL: [30, 132, 1.02, 18] },
    3: { p: 8, ha: -6, y: 22, face: 'shout', R: [84, 92, 1.04, 12], L: [-24, 22, 1.08, 12], aR: [104, 2, 1.62, 6], aL: [116, 2, 1.62, 6] },
    4: { p: 12, ha: -4, y: 24, R: [72, 80, 1.04, 14], L: [-18, 26, 1.06, 12], aR: [98, 4, 1.5, 8], aL: [110, 4, 1.5, 8] },
  },
  gk_tip_over_bar: {
    0: { p: 24, R: [54, 92, 1, 22], L: [44, 88, 1, 22], aR: [-60, 14, 1.06, 30], aL: [-50, 14, 1.06, 30] },
    1: { p: 2, R: [66, 86, 1.02, 14], L: [-12, 14, 1.06, 12], aR: [-30, 24, 1.08, 36], aL: [110, 14, 1.2, 28] },
    3: { p: -18, ha: -20, y: 30, face: 'shout', R: [44, 84, 1.04, 12], L: [-34, 30, 1.1, 10], aR: [-58, 16, 1.12, 46], aL: [142, 0, 1.66, 10] },
    4: { p: -26, ha: -26, y: 30, face: 'shout', R: [36, 88, 1.04, 12], L: [-36, 44, 1.08, 10], aR: [-66, 16, 1.12, 46], aL: [154, 0, 1.62, 12] },
    6: { p: -2, ha: 0, y: 44, R: [34, 50, 1, 16], L: [-6, 32, 1, 14], aR: [-34, 24, 1.08, 50], aL: [104, 20, 1.2, 44] },
  },
  gk_strong_parry: {
    0: { p: 14, R: low, L: low, aR: [36, 44, 1.06, 40], aL: [36, 44, 1.06, 40] },
    2: { p: 4, ha: -4, y: 34, R: [66, 82, 1.04, 14], L: [-22, 16, 1.12, 12], aR: [84, 8, 1.3, 10], aL: [96, 8, 1.3, 14] },
    3: { p: 10, ha: -4, y: 24, face: 'shout', R: [62, 88, 1.04, 12], L: [-34, 6, 1.22, 10], aR: [108, 2, 1.62, 6], aL: [124, 2, 1.62, 8] },
    4: { p: 12, ha: -4, y: 24, face: 'shout', R: [56, 90, 1.04, 12], L: [-38, 8, 1.22, 10], aR: [102, 6, 1.54, 8], aL: [130, 4, 1.58, 10] },
    7: { p: 14, R: [36, 62, 1, 26], L: [26, 56, 1, 26], aR: [60, 36, 1.1, 40], aL: [48, 40, 1.08, 44] },
  },
  gk_fingertip_post: {
    0: { p: 20, r: 6, R: [46, 80, 1, 22], L: [34, 72, 1, 26], aR: [-24, 34, 1.06, 38], aL: [46, 40, 1.08, 42] },
    2: { p: 4, ha: -4, y: 34, R: [66, 82, 1.04, 14], L: [-22, 16, 1.12, 12], aR: [-30, 24, 1.08, 34], aL: [100, 8, 1.34, 14] },
    3: { p: 8, ha: -6, y: 26, R: [62, 88, 1.04, 12], L: [-32, 6, 1.2, 10], aR: [-44, 22, 1.1, 36], aL: [118, 4, 1.62, 8] },
    4: { p: 12, ha: -6, y: 22, face: 'shout', R: [58, 92, 1.04, 12], L: [-38, 4, 1.26, 10], aR: [-56, 20, 1.12, 36], aL: [126, 0, 1.78, 6] },
    5: { p: 14, ha: -6, y: 22, face: 'shout', R: [54, 92, 1.04, 12], L: [-40, 6, 1.24, 10], aR: [-60, 20, 1.12, 38], aL: [130, 0, 1.74, 6] },
    7: { p: 8, ha: 0, y: 32, R: [44, 78, 1.02, 14], L: [-18, 24, 1.08, 12], aR: [-36, 26, 1.08, 40], aL: [104, 12, 1.36, 20] },
  },
  gk_mid_catch: {
    0: { p: 12, R: low, L: low, aR: [36, 44, 1.06, 40], aL: [36, 44, 1.06, 40] },
    1: { p: 10, R: [38, 62, 1, 26], L: [16, 44, 1, 24], aR: [72, 20, 1.2, 14], aL: [72, 20, 1.2, 14] },
  },
  gk_smother_hold_ground: {
    0: { p: 66, ha: 34, R: [116, 148, 1, 12], L: [104, 150, 1, 12], aR: [52, 40, 1.04, 8], aL: [48, 44, 1.04, 8] },
    2: { p: 70, ha: 30, R: [118, 150, 1, 12], L: [106, 152, 1, 12], aR: [54, 40, 1.04, 8], aL: [50, 44, 1.04, 8] },
    5: { p: 67, ha: 33, R: [116, 148, 1, 12], L: [104, 150, 1, 12], aR: [52, 40, 1.04, 8], aL: [48, 44, 1.04, 8] },
  },
  gk_spread_kneel_block: {
    0: { p: 14, R: [40, 60, 1, 24], L: [16, 48, 1, 24], aR: [30, 36, 1.08, 46], aL: [30, 36, 1.08, 46] },
    2: { p: 8, face: 'shout', R: [40, 30, 1.14, 56], L: [24, 116, 1, 20], aR: [36, 14, 1.2, 62], aL: [30, 14, 1.2, 60] },
    3: { p: 2, face: 'shout', R: [36, 6, 1.3, 64], L: [16, 124, 1, 20], aR: [60, 4, 1.3, 68], aL: [22, 8, 1.3, 58] },
    5: { p: 4, face: 'shout', R: [38, 10, 1.28, 62], L: [18, 124, 1, 20], aR: [52, 6, 1.28, 68], aL: [20, 10, 1.28, 58] },
    7: { p: 16, R: [50, 50, 1.08, 44], L: [22, 108, 1, 20], aR: [36, 24, 1.12, 54], aL: [24, 24, 1.12, 50] },
  },
  // the boot thrown out to the side at a low one
  gk_foot_save_kick: {
    0: { p: 14, R: low, L: low, aR: [30, 44, 1.08, 44], aL: [30, 44, 1.08, 44] },
    2: { p: 6, r: 6, R: [30, 40, 1.12, 48], L: [20, 58, 1.02, 18], aR: [70, 14, 1.16, 56], aL: [24, 24, 1.12, 56] },
    3: { p: -4, r: 14, face: 'shout', R: [34, 2, 1.36, 66], L: [18, 66, 1.02, 18], aR: [120, 6, 1.24, 60], aL: [18, 16, 1.18, 58] },
    4: { p: -4, r: 14, face: 'shout', R: [40, 4, 1.34, 68], L: [18, 64, 1.02, 18], aR: [112, 8, 1.22, 60], aL: [16, 16, 1.18, 58] },
    6: { p: 12, R: [36, 56, 1.02, 30], L: low, aR: [48, 30, 1.1, 52], aL: [30, 34, 1.1, 48] },
  },
  // big at the near post: chest to the ball, the arms tight and wide of him, one knee turned in
  gk_near_post_body_block: {
    0: { p: 14, R: low, L: low, aR: [30, 44, 1.08, 44], aL: [30, 44, 1.08, 44] },
    2: { p: 0, face: 'shout', R: [44, 88, 1.02, 34], L: [6, 24, 1.06, 26], aR: [30, 10, 1.22, 56], aL: [30, 10, 1.22, 56] },
    3: { p: -8, ha: -4, face: 'shout', R: [62, 100, 1.04, 30], L: [2, 12, 1.1, 26], aR: [70, 4, 1.28, 62], aL: [40, 4, 1.28, 62] },
    4: { p: -6, ha: -2, face: 'shout', R: [56, 94, 1.04, 32], L: [2, 14, 1.1, 26], aR: [62, 6, 1.26, 62], aL: [36, 6, 1.26, 62] },
    6: { p: 12, R: [34, 60, 1, 28], L: [20, 48, 1, 26], aR: [36, 32, 1.1, 48], aL: [30, 32, 1.1, 48] },
  },
  gk_one_v_one_spread: {
    1: { p: 22, R: [62, 80, 1.02, 14], L: [-22, 50, 1.04, 14], aR: [26, 26, 1.1, 44], aL: [-30, 30, 1.1, 40] },
    3: { p: 6, face: 'shout', R: [40, 16, 1.24, 58], L: [30, 104, 1.02, 30], aR: [70, 4, 1.32, 66], aL: [24, 8, 1.32, 62] },
    5: { p: 2, face: 'shout', R: [36, 6, 1.3, 64], L: [22, 114, 1.02, 28], aR: [92, 2, 1.32, 66], aL: [24, 8, 1.32, 62] },
  },
};

// ------------------------------------------------------------------------------------------------ the block

const BLOCKS: Partial<Record<PitchSpriteAction, Beats>> = {
  // the wall: up together, the chin tucked, the hands kept in front of him and off the ball
  wall_jump_block: {
    0: { p: 4, R: [12, 24, 1, 10], L: [12, 24, 1, 10], aR: [26, 34, 1, -10], aL: [26, 34, 1, -10] },
    1: { p: 26, ha: 10, R: [62, 104, 1, 14], L: [40, 98, 1, 14], aR: [30, 34, 1, -10], aL: [30, 34, 1, -10] },
    2: { p: 2, ha: 4, R: [6, 14, 1.03, 6], L: [6, 14, 1.03, 6], aR: [24, 30, 1, -12], aL: [24, 30, 1, -12] },
    3: { p: -4, ha: 12, face: 'shout', y: 112, R: [-14, 52, 1.04, 6], L: [-10, 44, 1.04, 6], aR: [26, 34, 1, -12], aL: [26, 34, 1, -12] },
    5: { p: 18, R: [54, 80, 1, 20], L: [2, 60, 1.02, 20], aR: [30, 26, 1.08, 58], aL: [-12, 26, 1.08, 58] },
  },
};

// ----------------------------------------------------------------------------------- shoulder to shoulder

/** Leant into his man: the near shoulder down, the legs driving far behind it, the free arm out for balance. */
const drive = (p: number, step: number, over: Partial<Beat> = {}): Beat => ({
  p, ha: 2, r: -16, R: [34 + step, 56, 1.06, 14], L: [-44 + step * 0.6, 22, 1.12, 14], aR: [-34 + step, 58, 1.06, 40], aL: [74 - step, 22, 1.12, 56], ...over,
});
const DUELS: Partial<Record<PitchSpriteAction, Beats>> = {
  duel_clash: { 0: drive(20, 0), 1: drive(28, 8, { dx: 1.2 }), 2: drive(34, 16, { dx: 2.2, r: -24, face: 'shout' }), 3: drive(30, 10, { dx: 1.2, r: -20 }), 4: drive(22, 2, { dx: -0.8 }), 5: drive(18, -4, { dx: -0.4 }) },
  def_shoulder_charge_win: {
    0: drive(12, 8, { r: -4, y: 20 }), 2: drive(18, -8, { r: 4, y: 24, aR: [-60, 40, 1.08, 40] }), 3: drive(36, 18, { r: -26, y: 26, dx: 2.4, face: 'shout' }), 4: drive(34, 24, { r: -24, y: 26, dx: 2, face: 'shout' }),
    6: drive(18, 0, { r: -8, y: 20, R: [-30, 40, 1.08, 10], L: [46, 48, 1.06, 10] }),
  },
  def_shoulder_charge_lose: {
    0: drive(12, 8, { r: -4 }), 2: { p: -14, ha: -18, r: 24, face: 'shout', R: [44, 30, 1.08, 20], L: [-20, 40, 1.04, 18], aR: [-84, 16, 1.14, 52], aL: [96, 16, 1.14, 56] },
    4: { p: -26, ha: -16, r: 26, face: 'shout', R: [62, 44, 1.08, 18], L: [-8, 34, 1.06, 18], aR: [-104, 12, 1.16, 52], aL: [122, 12, 1.16, 56] },
    6: { p: 24, ha: 8, r: 10, R: [-40, 40, 1.08, 12], L: [54, 70, 1.04, 14], aR: [-50, 24, 1.1, 50], aL: [70, 24, 1.1, 54] },
  },
  shoulder_bump_impact: {
    0: drive(12, 4, { r: 0 }), 2: { p: -16, ha: -14, r: 22, y: 28, face: 'shout', R: [40, 26, 1.08, 20], L: [-24, 36, 1.06, 18], aR: [-84, 16, 1.14, 52], aL: [98, 16, 1.14, 56] },
    3: { p: -10, ha: -8, r: 18, R: [30, 30, 1.06, 18], L: [-28, 40, 1.06, 16], aR: [-66, 20, 1.1, 50], aL: [80, 20, 1.1, 54] },
    4: { p: 4, ha: -2, r: 14, R: [34, 46, 1.05, 14], L: [-26, 42, 1.05, 12], aR: [-48, 36, 1.06, 42], aL: [64, 32, 1.06, 46] },
  },
};

// --------------------------------------------------------------------------------------------- how he feels

const FEELINGS: Partial<Record<PitchSpriteAction, Beats>> = {
  react_fist_clench: {
    1: { p: -6, ha: -8, R: [16, 24, 1, 16], L: [2, 18, 1, 16], aR: [20, 60, 1.04, 40], aL: [128, 24, 1.14, 34] },
    3: { p: 16, ha: 6, face: 'shout', R: [36, 58, 1, 18], L: [20, 48, 1, 18], aR: [24, 96, 1.04, 30], aL: [18, 92, 1.04, 34] },
    4: { p: 12, ha: 2, face: 'shout', R: [32, 50, 1, 18], L: [18, 42, 1, 18], aR: [34, 100, 1.04, 32], aL: [28, 96, 1.04, 34] },
  },
  react_frustrated_swipe: {
    1: { p: -8, ha: -6, R: [18, 26, 1, 16], L: [0, 18, 1, 16], aR: [150, 4, 1.16, 62], aL: [36, 30, 1.06, 44] },
    2: { p: 26, ha: 10, face: 'shout', R: [40, 58, 1, 18], L: [6, 38, 1, 18], aR: [18, 8, 1.16, 22], aL: [-30, 24, 1.08, 44] },
    3: { p: 30, ha: 16, face: 'shout', R: [42, 62, 1, 18], L: [8, 42, 1, 18], aR: [-44, 10, 1.14, 26], aL: [-22, 26, 1.08, 44] },
  },
};

// ------------------------------------------------------------------------------------ the ball at his feet

/** The legs no further apart than this (deg): past it he sits down between them. */
const WIDEST_STRIDE = 98;

/**
 * Traps, tricks and turns: the strip's own legs and turn, played bigger. The arms counter the legs (the
 * opposite one leads) with the forearms off the chest, the trunk leans into what he does, the stride opens.
 */
function openBody(strip: Strip, o: { readonly stride: number; readonly lean: number }): SdPose[] {
  const mean = (of: (p: SdPose) => number): number => strip.reduce((s, p) => s + of(p), 0) / strip.length;
  const midPitch = mean((p) => p.pitch);
  return strip.map((p) => {
    // laid out or down on the grass: that beat was drawn already
    if (Math.abs(p.pitch) > 44 || p.armFront !== undefined) return p;
    const between = p.legR.hip - p.legL.hip;
    // a wider stride, short of the splits
    const spread = clamp(between * o.stride, -WIDEST_STRIDE, WIDEST_STRIDE) - between;
    const grow = (l: SdLegPose, way: number): SdLegPose => ({
      ...l,
      hip: clamp(l.hip + way * spread * 0.5, -78, 112),
      reach: Math.max(l.reach ?? 1, 1 + 0.12 * Math.min(1, Math.abs(between) / 60)),
    });
    const was = p.armL.sh - p.armR.sh;
    const wants = clamp(between * 1.5, -130, 130);
    const least = Math.abs(wants) < 54 ? 54 * Math.sign(wants || was || 1) : wants;
    const apart = was + (least - was) * 0.7;
    const mid = clamp(((p.armL.sh + p.armR.sh) / 2) * 0.5 + 6, -8, 34);
    const open = (a: SdArmPose, sh: number): SdArmPose => ({ sh, el: clamp(a.el, 14, 46), ab: clamp(Math.max(a.ab ?? 14, 34), 34, 62), reach: Math.max(a.reach ?? 1, 1.1) });
    return {
      ...p,
      // leans no further than the head may go from over his feet, unless the strip was drawn that way
      pitch: clamp(midPitch + (p.pitch - midPitch) * o.lean + 2, Math.min(p.pitch, -26), Math.max(p.pitch - 2, 26)),
      roll: clamp((p.roll ?? 0) * o.lean, -24, 24),
      legR: grow(p.legR, 1),
      legL: grow(p.legL, -1),
      armR: open(p.armR, mid - apart / 2),
      armL: open(p.armL, mid + apart / 2),
    };
  });
}

/** Every strip whose point is the ball at his feet. */
const ON_THE_BALL = /^(trap_|receive_trap|side_trap|drib_|dribble_cut|skill_|mastery_|escape_|turn_|sole_|fake_|byline_|line_ride|winger_|body_swerve|stutter_|dummy_|give_and_go|chest_layoff|first_time_flick)/;
/** ... but these are drawn for the arm he holds a man off with, or for a slide */
const AS_THEY_ARE: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>(['trap_back_to_goal_hold', 'trap_sliding_toe_rescue', 'escape_deep_shield', 'drib_corner_shield_turn']);

// --------------------------------------------------------------------------------- running, and the set man

/** A run: the arms pump further, the forearm opened off the chest so the near hand is seen coming through. The flat-out sprint has the widest swing. */
function pumpArms(strip: Strip, most: number): SdPose[] {
  const mid = strip.reduce((s, p) => s + p.armR.sh + p.armL.sh, 0) / (strip.length * 2);
  const pump = (a: SdArmPose): SdArmPose => ({ ...a, sh: clamp(mid + (a.sh - mid) * 1.22, -most, most - 2), el: a.el * 0.8, ab: Math.max(a.ab ?? 14, 24), reach: Math.max(a.reach ?? 1, 1.06) });
  return strip.map((p) => ({ ...p, armR: pump(p.armR), armL: pump(p.armL) }));
}
const RUNS: readonly PitchSpriteAction[] = [
  'sprint', 'jog', 'knock_on_sprint', 'dribble_sprint', 'dribble_run', 'chase_sprint', 'jostle_sprint', 'tempo_stride', 'stop_and_go_burst', 'gk_sprint_rush',
];

/** The keeper set: hands low and in front of him, elbows bent, not held out level. */
function setHands(strip: Strip): SdPose[] {
  const hands = (a: SdArmPose): SdArmPose => ({ ...a, sh: clamp(22 + (a.sh - 48) * 0.7, 6, 40), el: clamp(a.el * 0.9, 30, 58), ab: 46, reach: 1.1 });
  return strip.map((p) => ({ ...p, pitch: p.pitch + 7, armR: hands(p.armR), armL: hands(p.armL) }));
}
/** The run to the corner flag, a fist punched at the sky on every stride. */
function punchSky(strip: Strip): SdPose[] {
  return strip.map((p, i) => {
    const up = 0.5 + 0.5 * Math.cos(((i - 1) / (strip.length / 2)) * Math.PI * 2);
    return { ...p, pitch: p.pitch - 6 * up, faceMood: 'shout', armL: { sh: 80 + 68 * up, el: 84 - 84 * up, ab: 26, reach: 1.06 + 0.3 * up }, armR: { sh: -34 + 30 * up, el: 70, ab: 38, reach: 1.06 } };
  });
}

const SET_KEEPER: readonly PitchSpriteAction[] = ['gk_ready', 'gk_bounce_on_toes', 'gk_split_step_set'];

const ALL: readonly Partial<Record<PitchSpriteAction, Beats>>[] = [HEADERS, CHESTS, KEEPERS, BLOCKS, DUELS, FEELINGS];

export function stageBodies(base: Record<PitchSpriteAction, readonly SdPose[]>): void {
  for (const action of Object.keys(base) as PitchSpriteAction[]) {
    if (ON_THE_BALL.test(action) && !AS_THEY_ARE.has(action) && !ALL.some((set) => set[action])) base[action] = openBody(base[action], action === 'trap_outside_speed' ? { stride: 1.14, lean: 1.12 } : { stride: 1.28, lean: 1.3 });
  }
  for (const action of RUNS) base[action] = pumpArms(base[action], action === 'sprint' ? 86 : 80);
  base.celebrate_fist_pump = punchSky(base.celebrate_fist_pump);
  for (const action of SET_KEEPER) base[action] = setHands(base[action]);
  for (const set of ALL) {
    for (const action of Object.keys(set) as PitchSpriteAction[]) base[action] = stageBeats(base[action], set[action]!);
  }
}
