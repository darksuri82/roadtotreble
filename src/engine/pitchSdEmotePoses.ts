/**
 * v12.85+ the small gestures of a match on the SD rig: the roar after a tackle won, the appeal and the
 * open palms at a foul, hands on the head after a miss, the wince, the scorer's runs, the team-mates'
 * claps, the keeper's and the centre-backs' calls, the thumbs-up and the raised hand of an apology.
 * Legs [hip, knee, ab?, toe?], arms [sh, el, ab?] (sh 0 down, 90 forward, 180 up); yaw 0 = his run,
 * ~60 = turned to the stand. Every frame of a strip differs from the others (held beats breathe).
 */
import type { V1285EmoteAction } from './pitchMotionLibrary';
import type { SdMotionPoseKit } from './pitchSdMotionLibraryPoses';
import type { SdPose } from './pitchSdSpriteRig';

/** The jog stride sampled at 8 beats (hip, knee): the celebrations run on it, a little lighter. */
const JOG8: readonly (readonly [number, number])[] = [
  [44, 14], [26, 26], [4, 22], [-22, 16], [-40, 30], [-22, 92], [14, 96], [40, 52],
];
/** ... and at 6 beats. */
const JOG6: readonly (readonly [number, number])[] = [
  [44, 14], [19, 25], [-13, 18], [-40, 30], [-10, 93], [31, 67],
];

function legs(table: readonly (readonly [number, number])[], k: number, scale: number, ab: number): {
  R: number[];
  L: number[];
} {
  const n = table.length;
  const r = table[k % n];
  const l = table[(k + n / 2) % n];
  return {
    R: [Math.round(r[0] * scale), Math.round(r[1] * scale), ab],
    L: [Math.round(l[0] * scale), Math.round(l[1] * scale), ab],
  };
}

export function buildV1285EmotePoses(kit: SdMotionPoseKit): Record<V1285EmoteAction, readonly SdPose[]> {
  const { K, frames: F } = kit;
  // the celebrations: built beat by beat on the jog stride
  const run8 = (scale: number, ab: number, beat: (k: number, R: number[], L: number[]) => SdPose): SdPose[] =>
    [0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
      const { R, L } = legs(JOG8, k, scale, ab);
      return beat(k, R, L);
    });
  const bob8 = [2.0, -0.6, 0.2, 1.2, 2.0, -0.6, 0.2, 1.2];
  const opp = (hip: number, gain: number, off: number): number => Math.round(-hip * gain + off);

  return {
    // ---------------------------------------------------------------- reactions
    // the roar after a tackle won: the fist comes up, yanked down to the hip with a shout, the knees giving
    react_fist_clench: F(6, [
      [0, K({ y: 46, hy: 58, ht: 2, p: 6, bob: -0.4, R: [-4, 14, 16], L: [8, 16, 16], aR: [40, 90, 30], aL: [10, 24, 20] })],
      [1, K({ y: 50, hy: 62, ht: -4, p: 2, fm: 'shout', R: [-6, 16, 16], L: [8, 18, 16], aR: [100, 124, 34], aL: [14, 30, 22], hl: [0, -1] })],
      [2, K({ y: 52, hy: 64, ht: 6, p: 14, bob: -1.6, fm: 'shout', R: [-8, 30, 18], L: [12, 34, 18], aR: [-8, 112, 26], aL: [24, 40, 26] })],
      [3, K({ y: 54, hy: 66, ht: 8, p: 16, bob: -1.9, fm: 'shout', R: [-8, 33, 18], L: [12, 37, 18], aR: [-16, 118, 22], aL: [30, 46, 28] })],
      [4, K({ y: 50, hy: 60, ht: 4, p: 8, bob: -0.8, R: [-6, 20, 16], L: [8, 22, 16], aR: [2, 80, 22], aL: [16, 30, 22] })],
      [5, K({ y: 48, hy: 56, ht: 2, p: 4, fm: 'confident', R: [-5, 12, 16], L: [6, 14, 16], aR: [8, 34, 20], aL: [6, 20, 20] })],
    ], false),
    // the fouled man to the referee: both arms flung wide, palms up, then the shrug and the arms let fall
    react_arms_appeal: F(8, [
      [0, K({ y: 56, hy: 62, ht: 2, p: 4, R: [-5, 10, 16], L: [6, 12, 16], aR: [20, 40, 30], aL: [18, 40, 30] })],
      [1, K({ y: 62, hy: 70, ht: -4, p: 0, fm: 'shout', R: [-6, 12, 18], L: [8, 14, 18], aR: [70, 40, 70], aL: [66, 42, 70] })],
      [2, K({ y: 66, hy: 74, ht: -8, p: -4, bob: 0.4, fm: 'shout', R: [-8, 10, 20], L: [10, 12, 20], aR: [96, 24, 86], aL: [92, 26, 86], hl: [0, -1] })],
      [3, K({ y: 66, hy: 77, ht: -10, p: -6, bob: 0.6, fm: 'shout', R: [-8, 11, 20], L: [10, 13, 20], aR: [106, 18, 92], aL: [102, 20, 92] })],
      [4, K({ y: 64, hy: 72, ht: -6, p: -2, fm: 'shout', R: [-7, 12, 20], L: [9, 14, 20], aR: [84, 46, 80], aL: [80, 48, 80] })],
      [5, K({ y: 62, hy: 70, ht: -2, p: 2, bob: -0.4, fm: 'dejected', R: [-6, 14, 18], L: [8, 16, 18], aR: [56, 62, 64], aL: [52, 64, 64] })],
      [6, K({ y: 60, hy: 66, ht: 2, p: 4, bob: -0.7, fm: 'dejected', R: [-5, 13, 16], L: [7, 15, 16], aR: [30, 50, 40], aL: [26, 52, 40] })],
      [7, K({ y: 58, hy: 62, ht: 2, p: 3, R: [-5, 10, 16], L: [6, 12, 16], aR: [12, 30, 24], aL: [10, 30, 24] })],
    ], false),
    // the man penalised: both palms shown at the shoulders, the head shaken, "I took the ball"
    react_innocent_palms: F(8, [
      [0, K({ y: 58, hy: 64, ht: 2, p: 2, R: [-5, 10, 16], L: [6, 12, 16], aR: [30, 50, 30], aL: [28, 52, 30] })],
      [1, K({ y: 62, hy: 70, ht: 0, p: 0, R: [-6, 10, 18], L: [8, 12, 18], aR: [80, 110, 44], aL: [78, 112, 44] })],
      [2, K({ y: 64, hy: 84, ht: -2, p: -4, dx: -0.4, fm: 'shout', R: [-8, 10, 18], L: [6, 14, 18], aR: [100, 120, 50], aL: [98, 122, 50], hl: [1, 0] })],
      [3, K({ y: 64, hy: 54, ht: -2, p: -4, dx: -0.6, fm: 'shout', R: [-8, 12, 18], L: [6, 14, 18], aR: [104, 124, 52], aL: [102, 126, 52], hl: [-1, 0] })],
      [4, K({ y: 64, hy: 82, ht: -3, p: -3, dx: -0.5, fm: 'shout', R: [-8, 11, 18], L: [6, 13, 18], aR: [100, 118, 50], aL: [98, 120, 50], hl: [1, 0] })],
      [5, K({ y: 62, hy: 66, ht: 0, p: -2, R: [-6, 10, 18], L: [8, 12, 18], aR: [86, 104, 46], aL: [84, 106, 46] })],
      [6, K({ y: 60, hy: 64, ht: 2, p: 2, R: [-5, 10, 16], L: [6, 12, 16], aR: [50, 70, 36], aL: [48, 72, 36] })],
      [7, K({ y: 58, hy: 62, ht: 2, p: 2, fm: 'confident', R: [-5, 8, 16], L: [6, 10, 16], aR: [16, 30, 22], aL: [14, 32, 22] })],
    ], false),
    // the chance gone: both hands onto the top of his head, the head thrown back, a step away, the head drops
    react_hands_on_head: F(8, [
      [0, K({ y: 54, hy: 60, ht: 0, p: 4, R: [-5, 10, 16], L: [6, 12, 16], aR: [40, 60, 30], aL: [38, 62, 30] })],
      [1, K({ y: 60, hy: 66, ht: -6, p: -2, fm: 'pain', R: [-8, 12, 18], L: [8, 14, 18], aR: [166, 40, 34], aL: [162, 42, 34] })],
      [2, K({ y: 62, hy: 70, ht: -12, p: -8, dx: -0.6, fm: 'pain', R: [-14, 16, 18], L: [6, 12, 18], aR: [176, 56, 22], aL: [172, 58, 22], hl: [0, -1] })],
      [3, K({ y: 62, hy: 71, ht: -14, p: -10, dx: -0.8, fm: 'pain', R: [-16, 18, 18], L: [4, 12, 18], aR: [178, 62, 20], aL: [174, 64, 20] })],
      [4, K({ y: 60, hy: 66, ht: -8, p: -6, dx: -0.6, fm: 'dejected', R: [-12, 16, 18], L: [6, 14, 18], aR: [176, 60, 22], aL: [172, 62, 22] })],
      [5, K({ y: 58, hy: 62, ht: 6, p: 4, bob: -0.6, fm: 'dejected', R: [-8, 14, 16], L: [8, 16, 16], aR: [172, 66, 24], aL: [168, 68, 24] })],
      [6, K({ y: 56, hy: 58, ht: 10, p: 8, bob: -0.8, fm: 'dejected', R: [-6, 14, 16], L: [8, 16, 16], aR: [80, 90, 36], aL: [76, 92, 36] })],
      [7, K({ y: 54, hy: 56, ht: 8, p: 6, bob: -0.4, fm: 'dejected', R: [-5, 12, 16], L: [6, 14, 16], aR: [10, 24, 20], aL: [8, 26, 20] })],
    ], false),
    // the knock: bent over a hand on the thigh, a grimace, a limping step and he straightens
    react_pain_wince: F(8, [
      [0, K({ y: 40, hy: 50, ht: 6, p: 10, R: [-4, 12, 14], L: [8, 16, 14], aR: [20, 30, 20], aL: [16, 30, 20] })],
      [1, K({ y: 40, hy: 50, ht: 14, p: 26, bob: -1.2, fm: 'pain', R: [10, 30, 14], L: [-6, 20, 14], aR: [46, 40, 16], aL: [30, 50, 20] })],
      [2, K({ y: 40, hy: 48, ht: 18, p: 34, bob: -2.0, fm: 'pain', R: [16, 40, 14], L: [-8, 22, 14], aR: [56, 30, 14], aL: [40, 40, 18] })],
      [3, K({ y: 41, hy: 46, ht: 20, p: 36, bob: -2.2, fm: 'pain', R: [18, 42, 14], L: [-8, 24, 14], aR: [58, 26, 12], aL: [44, 36, 16] })],
      [4, K({ y: 42, hy: 50, ht: 16, p: 30, bob: -1.8, fm: 'pain', R: [14, 36, 14], L: [-6, 22, 14], aR: [52, 34, 14], aL: [38, 42, 18] })],
      [5, K({ y: 44, hy: 54, ht: 10, p: 18, bob: -1.0, fm: 'pain', R: [8, 24, 14], L: [-4, 18, 14], aR: [30, 40, 18], aL: [24, 40, 20] })],
      [6, K({ y: 46, hy: 56, ht: 6, p: 10, bob: -0.4, fm: 'dejected', R: [16, 20, 14], L: [-10, 14, 14], aR: [10, 30, 20], aL: [30, 30, 20] })],
      [7, K({ y: 48, hy: 58, ht: 4, p: 6, R: [-6, 10, 16], L: [8, 12, 16], aR: [4, 24, 20], aL: [8, 26, 20] })],
    ], false),
    // the arm thrown up and slashed down through the air, the head drops
    react_frustrated_swipe: F(6, [
      [0, K({ y: 44, hy: 50, ht: 2, p: 6, R: [-5, 12, 16], L: [6, 14, 16], aR: [30, 40, 30], aL: [10, 24, 20] })],
      [1, K({ y: 46, hy: 54, ht: -6, p: -2, fm: 'shout', R: [-8, 14, 16], L: [8, 14, 16], aR: [150, 40, 40], aL: [16, 30, 22], hl: [0, -1] })],
      [2, K({ y: 48, hy: 56, ht: 10, p: 18, bob: -1.4, tw: -10, fm: 'shout', R: [-10, 26, 16], L: [12, 30, 16], aR: [-30, 20, 30], aL: [24, 40, 24] })],
      [3, K({ y: 48, hy: 54, ht: 12, p: 16, bob: -1.2, tw: -6, fm: 'dejected', R: [-8, 24, 16], L: [10, 26, 16], aR: [-40, 24, 28], aL: [20, 36, 22] })],
      [4, K({ y: 46, hy: 50, ht: 10, p: 10, bob: -0.6, fm: 'dejected', R: [-6, 16, 16], L: [8, 18, 16], aR: [-10, 30, 22], aL: [12, 30, 20] })],
      [5, K({ y: 44, hy: 48, ht: 6, p: 6, fm: 'dejected', R: [-5, 10, 16], L: [6, 12, 16], aR: [6, 26, 20], aL: [6, 24, 20] })],
    ], false),

    // ---------------------------------------------------------------- celebrations (loops)
    // away to the stand, the near fist punched at the sky on every other stride
    celebrate_fist_pump: run8(0.82, 6, (k, R, L) =>
      K({
        y: 44,
        hy: 70,
        ht: k % 4 === 1 ? -12 : -6,
        p: 4,
        bob: bob8[k],
        fm: k % 4 === 1 || k % 4 === 2 ? 'shout' : 'joy',
        hl: bob8[k] >= 1.5 ? ([-1, 1] as const) : undefined,
        R,
        L,
        aR: [[120, 168, 150, 132, 120, 170, 148, 130][k], [80, 12, 40, 70, 80, 10, 42, 72][k], 34],
        aL: [opp(L[0], 1.1, 6), 84, 18],
      }),
    ),
    // the aeroplane: arms out flat, banking one way then the other as he runs
    celebrate_airplane: run8(0.78, 6, (k, R, L) =>
      K({
        y: 52,
        hy: 66,
        ht: -4,
        p: 6,
        r: [-12, -8, 0, 8, 12, 8, 0, -8][k],
        bob: bob8[k],
        fm: 'joy',
        hl: ([[1, 0], [1, 0], [0, 0], [-1, 0], [-1, 0], [-1, 0], [0, 0], [1, 0]] as const)[k],
        R,
        L,
        aR: [92 + [0, 2, 4, 2, 0, -2, -4, -2][k], 6, 88],
        aL: [92 + [0, -2, -4, -2, 0, 2, 4, 2][k], 6, 88],
      }),
    ),
    // slowing to a jog, both fingers to the sky, the face turned up
    celebrate_point_sky: run8(0.5, 10, (k, R, L) =>
      K({
        y: 60,
        hy: 68,
        ht: -14 + (k % 4) * 1.5,
        p: -2,
        bob: bob8[k] * 0.5,
        fm: 'joy',
        R,
        L,
        aR: [[168, 174, 170, 164, 168, 174, 170, 164][k], [14, 6, 10, 18, 14, 6, 10, 18][k], 30],
        aL: [[164, 170, 174, 168, 164, 170, 174, 168][k], [16, 10, 6, 14, 16, 10, 6, 14][k], 30],
      }),
    ),
    // the team-mates running in, clapping over their heads
    celebrate_teammate_clap: [0, 1, 2, 3, 4, 5].map((k) => {
      const { R, L } = legs(JOG6, k, 0.78, 6);
      const together = k % 2 === 1;
      return K({
        y: 50,
        hy: 62,
        ht: -6,
        p: 5,
        bob: [1.8, -0.4, 1.0, 1.8, -0.4, 1.0][k],
        fm: together ? 'joy' : 'shout',
        R,
        L,
        aR: together ? [128, 54, -12] : [118, 40, 44],
        aL: together ? [124, 56, -12] : [114, 42, 44],
      });
    }),

    // ---------------------------------------------------------------- the calls
    // the keeper organising: the arm jabbed at the man and his spot, a shout across the box
    gk_command_point: F(8, [
      [0, K({ y: 40, hy: 50, ht: 2, p: 4, R: [-4, 14, 22], L: [6, 16, 22], aR: [20, 40, 30], aL: [20, 40, 30] })],
      [1, K({ y: 38, hy: 46, ht: -2, p: 2, fm: 'shout', R: [-6, 14, 24], L: [8, 16, 24], aR: [30, 60, 24], aL: [80, 20, 26] })],
      [2, K({ y: 36, hy: 40, ht: -4, p: 0, fm: 'shout', R: [-6, 12, 24], L: [8, 14, 24], aR: [34, 64, 24], aL: [100, 4, 24], hl: [0, -1] })],
      [3, K({ y: 36, hy: 40, ht: -4, p: 0, dx: 0.4, fm: 'shout', R: [-6, 12, 24], L: [10, 14, 24], aR: [36, 66, 24], aL: [94, 10, 30] })],
      [4, K({ y: 36, hy: 38, ht: -5, p: 1, fm: 'shout', R: [-6, 13, 24], L: [8, 15, 24], aR: [34, 62, 24], aL: [104, 2, 22] })],
      [5, K({ y: 38, hy: 44, ht: -2, p: 2, fm: 'shout', R: [-5, 12, 24], L: [8, 14, 24], aR: [32, 60, 24], aL: [100, 6, 42] })],
      [6, K({ y: 40, hy: 48, ht: 0, p: 3, R: [-4, 12, 22], L: [6, 14, 22], aR: [24, 50, 22], aL: [60, 40, 30] })],
      [7, K({ y: 42, hy: 52, ht: 2, p: 4, R: [-4, 13, 22], L: [6, 15, 22], aR: [18, 40, 26], aL: [24, 40, 30] })],
    ], false),
    // two hard claps of the gloves and a shout: "come on"
    gk_clap_rally: F(8, [
      [0, K({ y: 54, hy: 60, ht: 2, p: 6, R: [-5, 16, 22], L: [6, 18, 22], aR: [40, 60, 40], aL: [38, 62, 40] })],
      [1, K({ y: 56, hy: 62, ht: 0, p: 8, fm: 'shout', R: [-5, 20, 22], L: [6, 22, 22], aR: [74, 50, 56], aL: [72, 52, 56] })],
      [2, K({ y: 56, hy: 62, ht: 2, p: 10, bob: -0.8, fm: 'shout', R: [-6, 24, 22], L: [7, 26, 22], aR: [86, 40, -14], aL: [84, 42, -14] })],
      [3, K({ y: 58, hy: 66, ht: -3, p: 6, bob: 0.4, fm: 'shout', R: [-5, 19, 22], L: [6, 21, 22], aR: [92, 36, 68], aL: [90, 38, 68] })],
      [4, K({ y: 56, hy: 64, ht: 2, p: 11, bob: -1.0, fm: 'shout', R: [-6, 25, 22], L: [7, 27, 22], aR: [88, 38, -16], aL: [86, 40, -16] })],
      [5, K({ y: 58, hy: 66, ht: -4, p: 4, fm: 'shout', R: [-6, 18, 22], L: [7, 20, 22], aR: [110, 70, 30], aL: [40, 60, 30], hl: [0, -1] })],
      [6, K({ y: 56, hy: 62, ht: 0, p: 5, R: [-5, 16, 22], L: [6, 18, 22], aR: [60, 70, 34], aL: [30, 50, 30] })],
      [7, K({ y: 54, hy: 58, ht: 2, p: 6, R: [-5, 14, 22], L: [6, 16, 22], aR: [24, 44, 30], aL: [22, 46, 30] })],
    ], false),
    // the centre-back steps the line up: both arms swept forward and up twice, a shout up the pitch
    cb_line_push_up: F(8, [
      [0, K({ y: 32, hy: 44, ht: 0, p: 6, R: [-6, 14, 12], L: [8, 16, 12], aR: [-12, 30, 24], aL: [-14, 32, 24] })],
      [1, K({ y: 32, hy: 42, ht: -4, p: 2, fm: 'shout', R: [6, 18, 12], L: [-6, 16, 12], aR: [92, 40, 34], aL: [88, 42, 34] })],
      [2, K({ y: 32, hy: 40, ht: -8, p: -2, fm: 'shout', R: [14, 16, 12], L: [-12, 20, 12], aR: [146, 20, 38], aL: [142, 22, 38], hl: [0, -1] })],
      [3, K({ y: 32, hy: 42, ht: -4, p: 2, fm: 'shout', R: [10, 20, 12], L: [-8, 18, 12], aR: [80, 44, 32], aL: [76, 46, 32] })],
      [4, K({ y: 32, hy: 40, ht: -9, p: -3, fm: 'shout', R: [-10, 18, 12], L: [12, 16, 12], aR: [152, 16, 40], aL: [148, 18, 40], hl: [0, -1] })],
      [5, K({ y: 32, hy: 42, ht: -4, p: 1, fm: 'shout', R: [-6, 16, 12], L: [10, 18, 12], aR: [100, 30, 34], aL: [96, 32, 34] })],
      [6, K({ y: 32, hy: 44, ht: 0, p: 4, R: [-4, 14, 12], L: [6, 16, 12], aR: [40, 40, 28], aL: [36, 42, 28] })],
      [7, K({ y: 32, hy: 46, ht: 2, p: 5, R: [-4, 12, 12], L: [6, 14, 12], aR: [10, 30, 22], aL: [8, 32, 22] })],
    ], false),
    // a look over the shoulder at the runner, the arm jabbed at him: "pick him up"
    cb_point_mark: F(8, [
      [0, K({ y: 30, hy: 40, ht: 2, p: 8, R: [-6, 16, 12], L: [8, 18, 12], aR: [8, 30, 22], aL: [10, 30, 22] })],
      [1, K({ y: 28, hy: 22, ht: 0, p: 6, tw: 8, R: [-6, 18, 12], L: [8, 18, 12], aR: [10, 40, 20], aL: [70, 30, 30] })],
      [2, K({ y: 26, hy: 16, ht: -2, p: 4, tw: 10, fm: 'shout', R: [-6, 16, 12], L: [10, 18, 12], aR: [12, 40, 20], aL: [98, 4, 34], hl: [1, 0] })],
      [3, K({ y: 26, hy: 16, ht: -2, p: 4, tw: 10, dx: 0.5, fm: 'shout', R: [-6, 16, 12], L: [10, 18, 12], aR: [14, 42, 20], aL: [92, 12, 40] })],
      [4, K({ y: 26, hy: 18, ht: -3, p: 5, tw: 10, fm: 'shout', R: [-6, 17, 12], L: [10, 19, 12], aR: [12, 40, 20], aL: [100, 2, 32] })],
      [5, K({ y: 28, hy: 30, ht: 0, p: 6, tw: 4, fm: 'shout', R: [-6, 16, 12], L: [8, 18, 12], aR: [20, 40, 22], aL: [94, 30, 54] })],
      [6, K({ y: 30, hy: 38, ht: 2, p: 7, R: [-6, 16, 12], L: [8, 18, 12], aR: [10, 34, 22], aL: [50, 40, 30] })],
      [7, K({ y: 30, hy: 42, ht: 2, p: 8, R: [-5, 14, 12], L: [7, 16, 12], aR: [8, 32, 22], aL: [14, 30, 22] })],
    ], false),

    // ---------------------------------------------------------------- between team-mates
    // "good ball": the arm points back at the passer, a nod
    mate_point_thanks: F(6, [
      [0, K({ y: 34, hy: 44, ht: 2, p: 6, R: [-5, 14, 14], L: [7, 16, 14], aR: [10, 30, 22], aL: [16, 30, 24] })],
      [1, K({ y: 34, hy: 40, ht: 0, p: 4, fm: 'confident', R: [-6, 14, 14], L: [8, 16, 14], aR: [12, 34, 22], aL: [76, 24, 26] })],
      [2, K({ y: 34, hy: 38, ht: -2, p: 3, fm: 'joy', R: [-6, 13, 14], L: [8, 15, 14], aR: [14, 36, 22], aL: [96, 4, 24] })],
      [3, K({ y: 34, hy: 38, ht: 4, p: 5, fm: 'joy', R: [-6, 14, 14], L: [8, 16, 14], aR: [14, 36, 22], aL: [92, 8, 26] })],
      [4, K({ y: 34, hy: 40, ht: 0, p: 4, fm: 'confident', R: [-5, 14, 14], L: [7, 16, 14], aR: [12, 32, 22], aL: [60, 30, 26] })],
      [5, K({ y: 34, hy: 44, ht: 2, p: 6, fm: 'confident', R: [-5, 13, 14], L: [7, 15, 14], aR: [10, 32, 22], aL: [20, 34, 24] })],
    ], false),
    // the thumb up at the shoulder, held a beat
    mate_thumbs_up: F(6, [
      [0, K({ y: 40, hy: 48, ht: 2, p: 5, R: [-5, 13, 14], L: [7, 15, 14], aR: [14, 40, 24], aL: [10, 30, 22] })],
      [1, K({ y: 40, hy: 46, ht: 0, p: 4, fm: 'confident', R: [-6, 13, 14], L: [8, 15, 14], aR: [60, 110, 30], aL: [12, 32, 22] })],
      [2, K({ y: 40, hy: 44, ht: -2, p: 3, fm: 'joy', R: [-6, 12, 14], L: [8, 14, 14], aR: [78, 126, 32], aL: [12, 34, 22] })],
      [3, K({ y: 40, hy: 44, ht: -1, p: 3, dx: 0.3, fm: 'joy', R: [-6, 12, 14], L: [8, 14, 14], aR: [84, 122, 34], aL: [12, 34, 22] })],
      [4, K({ y: 40, hy: 46, ht: 0, p: 4, fm: 'confident', R: [-5, 13, 14], L: [7, 15, 14], aR: [58, 100, 30], aL: [12, 32, 22] })],
      [5, K({ y: 40, hy: 48, ht: 2, p: 5, fm: 'confident', R: [-5, 14, 14], L: [7, 16, 14], aR: [18, 44, 24], aL: [10, 30, 22] })],
    ], false),
    // two claps at the chest for a team-mate's work: "well done, keep going"
    mate_clap_encourage: F(6, [
      [0, K({ y: 50, hy: 56, ht: 2, p: 6, R: [-5, 14, 16], L: [6, 16, 16], aR: [40, 70, 40], aL: [38, 72, 40] })],
      [1, K({ y: 52, hy: 58, ht: 0, p: 7, fm: 'shout', R: [-5, 16, 16], L: [6, 18, 16], aR: [80, 60, -12], aL: [78, 62, -12] })],
      [2, K({ y: 52, hy: 58, ht: 1, p: 6, fm: 'confident', R: [-5, 15, 16], L: [6, 17, 16], aR: [74, 64, 52], aL: [72, 66, 52] })],
      [3, K({ y: 52, hy: 60, ht: 0, p: 8, bob: -0.6, fm: 'shout', R: [-6, 18, 16], L: [7, 20, 16], aR: [82, 58, -14], aL: [80, 60, -14] })],
      [4, K({ y: 50, hy: 58, ht: 2, p: 6, fm: 'confident', R: [-5, 15, 16], L: [6, 17, 16], aR: [56, 70, 44], aL: [54, 72, 44] })],
      [5, K({ y: 50, hy: 56, ht: 2, p: 5, fm: 'confident', R: [-5, 13, 16], L: [6, 15, 16], aR: [20, 44, 28], aL: [18, 46, 28] })],
    ], false),
    // the pass gone astray: a hand raised, palm open, the head down a touch - "my fault"
    mate_hand_raise_sorry: F(6, [
      [0, K({ y: 46, hy: 52, ht: 4, p: 5, R: [-5, 12, 16], L: [6, 14, 16], aR: [14, 30, 24], aL: [10, 28, 22] })],
      [1, K({ y: 48, hy: 54, ht: 6, p: 4, fm: 'dejected', R: [-5, 12, 16], L: [6, 14, 16], aR: [100, 70, 34], aL: [10, 30, 22] })],
      [2, K({ y: 50, hy: 56, ht: 8, p: 4, fm: 'dejected', R: [-5, 13, 16], L: [6, 15, 16], aR: [146, 34, 36], aL: [12, 32, 22] })],
      [3, K({ y: 50, hy: 56, ht: 10, p: 5, fm: 'dejected', R: [-5, 14, 16], L: [6, 16, 16], aR: [150, 30, 38], aL: [12, 32, 22] })],
      [4, K({ y: 48, hy: 54, ht: 8, p: 5, fm: 'dejected', R: [-5, 13, 16], L: [6, 15, 16], aR: [110, 50, 34], aL: [10, 30, 22] })],
      [5, K({ y: 46, hy: 52, ht: 6, p: 5, R: [-5, 12, 16], L: [6, 14, 16], aR: [24, 30, 24], aL: [10, 28, 22] })],
    ], false),
  };
}
