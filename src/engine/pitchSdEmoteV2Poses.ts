/**
 * v13.0 the 24 gestures of the second library on the SD rig: the story of a match told by the men in
 * it - the winner late on, the badge, the fans, the embrace, the arm round a beaten defender, the
 * captain's claps, the square drawn at the referee, the man on the post with his head in his hands, the
 * hands on the knees at the end - and the waits before a dead ball.
 *
 * Legs [hip, knee, ab?, toe?], arms [sh, el, ab?] (sh 0 down, 90 forward, 180 up); yaw 0 = his run,
 * ~60 = turned to the stand. The held beats breathe: no two neighbouring frames are the same drawing.
 */
import type { V13GestureId } from './pitchMotionActionIdsV2';
import type { SdMotionPoseKit } from './pitchSdMotionLibraryPoses';
import type { SdPose } from './pitchSdSpriteRig';

/** An easy run toward the stand, eight beats of one stride (hip, knee). */
const FANS8: readonly (readonly [number, number])[] = [
  [50, 18], [28, 30], [2, 22], [-26, 18], [-46, 40], [-18, 104], [24, 100], [48, 58],
];

export function buildV13EmotePoses(kit: SdMotionPoseKit): Record<V13GestureId, readonly SdPose[]> {
  const { K, frames: F } = kit;
  const run8 = (scale: number, ab: number, beat: (k: number, R: number[], L: number[]) => SdPose): SdPose[] =>
    FANS8.map((_, k) => {
      const r = FANS8[k];
      const l = FANS8[(k + 4) % 8];
      return beat(
        k,
        [Math.round(r[0] * scale), Math.round(r[1] * scale), ab],
        [Math.round(l[0] * scale), Math.round(l[1] * scale), ab],
      );
    });

  return {
    // ================================================================ the waits before a dead ball
    // at the flag: one arm straight up and held - that is the routine - then dropped, eyes on the box
    corner_arm_raise_signal: F(10, [
      [0, K({ y: 26, hy: 54, ht: -4, p: 2, R: [-6, 10, 14], L: [8, 12, 14], aR: [10, 26, 20], aL: [10, 26, 20] })],
      [2, K({ y: 28, hy: 58, ht: -6, p: -2, tw: -6, R: [-8, 10, 14], L: [8, 12, 14], aR: [236, -30, 30, 1.5], aL: [14, 34, 22] })],
      [3, K({ y: 28, hy: 60, ht: -8, p: -4, tw: -8, bob: 0.4, fm: 'determined', R: [-8, 8, 14], L: [8, 10, 14], aR: [204, 0, 34, 2.05], aL: [18, 36, 22], hl: [0, -1] })],
      [5, K({ y: 28, hy: 48, ht: -6, p: -3, tw: -8, bob: 0, fm: 'determined', R: [-8, 12, 14], L: [8, 13, 14], aR: [212, -8, 38, 1.9], aL: [16, 40, 24] })],
      [7, K({ y: 28, hy: 62, ht: -8, p: -4, tw: -8, bob: 0.4, fm: 'determined', R: [-8, 9, 14], L: [8, 10, 14], aR: [202, 0, 30, 2.1], aL: [18, 34, 20], hl: [0, -1] })],
      [9, K({ y: 24, hy: 50, ht: 0, p: 6, bob: -0.4, R: [-10, 20, 12], L: [12, 18, 12], aR: [252, -20, 26, 1.3], aL: [4, 30, 22] })],
    ], false),
    // over the free kick: feet wide, one long breath in and out, the look at the wall and back at it
    fk_wait_stance_breath: F(12, [
      [0, K({ y: 20, hy: 34, ht: 0, p: 2, R: [-12, 10, 26], L: [12, 10, 26], aR: [4, 14, 30], aL: [4, 14, 30], fm: 'determined' })],
      [3, K({ y: 20, hy: 36, ht: -8, p: -6, bob: 0.6, R: [-12, 6, 28], L: [12, 6, 28], aR: [-10, 12, 40], aL: [-10, 12, 40], fm: 'determined', hl: [0, -1] })],
      [6, K({ y: 20, hy: 40, ht: 8, p: 6, bob: -0.6, R: [-12, 16, 26], L: [12, 16, 26], aR: [8, 20, 26], aL: [8, 20, 26], fm: 'determined', hl: [0, 1] })],
      [8, K({ y: 20, hy: 14, ht: 18, p: 8, bob: -0.6, R: [-12, 18, 26], L: [12, 18, 26], aR: [10, 24, 24], aL: [10, 24, 24], fm: 'determined' })],
      [11, K({ y: 20, hy: 40, ht: -2, p: 4, bob: 0, R: [-14, 14, 24], L: [14, 12, 24], aR: [2, 18, 28], aL: [6, 18, 28], fm: 'determined' })],
    ], false),
    // the spot: hands on the hips, the head dropped, a breath, the ball looked at, the goal looked at
    pk_breath_wait: F(12, [
      [0, K({ y: 26, hy: 30, ht: 8, p: 4, R: [-6, 8, 18], L: [6, 10, 18], aR: [-24, 96, 54], aL: [-22, 98, 54], fm: 'determined' })],
      [3, K({ y: 26, hy: 28, ht: 20, p: 8, bob: -0.6, R: [-6, 14, 18], L: [6, 16, 18], aR: [-28, 102, 58], aL: [-26, 104, 58], fm: 'determined', hl: [0, 1] })],
      [6, K({ y: 26, hy: 34, ht: -12, p: -6, bob: 0.6, R: [-6, 4, 18], L: [6, 6, 18], aR: [-18, 88, 50], aL: [-16, 90, 50], fm: 'determined', hl: [0, -1] })],
      [9, K({ y: 26, hy: 36, ht: 2, p: 2, bob: 0, R: [-8, 10, 18], L: [8, 10, 18], aR: [-6, 46, 34], aL: [-4, 48, 34], fm: 'determined' })],
      [11, K({ y: 24, hy: 34, ht: 0, p: 8, bob: -0.4, R: [-16, 18, 16], L: [16, 16, 16], aR: [6, 26, 26], aL: [-4, 26, 26], fm: 'determined' })],
    ], false),
    // the hand straight up along the line, stepping up, the mouth open, the eyes on the flag
    def_offside_arm_up: F(8, [
      [0, K({ y: 40, hy: 50, ht: 2, p: 10, bob: -0.6, R: [-12, 26, 12], L: [16, 24, 12], aR: [20, 40, 26], aL: [-16, 40, 26] })],
      [1, K({ y: 42, hy: 74, ht: -4, p: 2, bob: 0, fm: 'shout', R: [-4, 18, 12], L: [4, 20, 12], aR: [230, -20, 40, 1.4], aL: [-10, 36, 26] })],
      [2, K({ y: 44, hy: 88, ht: -6, p: -4, bob: 0.6, tw: 10, fm: 'shout', R: [10, 14, 12], L: [-14, 14, 12], aR: [196, 0, 30, 2], aL: [-4, 30, 28], hl: [1, -1] })],
      [4, K({ y: 44, hy: 96, ht: -6, p: -4, bob: -0.2, tw: 12, fm: 'shout', R: [-6, 20, 12], L: [8, 22, 12], aR: [204, -8, 36, 1.85], aL: [4, 34, 30], hl: [1, 0] })],
      [6, K({ y: 42, hy: 80, ht: -4, p: 0, bob: 0.4, tw: 8, fm: 'shout', R: [-14, 16, 12], L: [14, 16, 12], aR: [194, 0, 28, 2.05], aL: [10, 36, 28], hl: [1, -1] })],
      [7, K({ y: 40, hy: 60, ht: 0, p: 6, bob: -0.4, R: [-4, 20, 12], L: [6, 22, 12], aR: [250, -20, 30, 1.2], aL: [6, 34, 26] })],
    ], false),
    // the wall: one eye to the post, the arm sweeping them across - one more - a palm out: there, stay
    gk_wall_organise_shout: F(12, [
      [0, K({ y: 56, hy: 40, ht: 2, p: 10, bob: -0.6, fm: 'shout', R: [-6, 22, 24], L: [8, 24, 24], aR: [40, 50, 50], aL: [30, 50, 40] })],
      [2, K({ y: 60, hy: 20, ht: 0, p: 8, tw: 10, bob: -0.4, fm: 'shout', R: [-4, 20, 26], L: [10, 24, 22], aR: [90, 10, 96], aL: [24, 60, 34], hl: [-1, 0] })],
      [4, K({ y: 56, hy: 44, ht: -2, p: 6, tw: -12, bob: 0, fm: 'shout', R: [-8, 20, 22], L: [6, 18, 28], aR: [88, 30, 10], aL: [20, 60, 40], hl: [1, 0] })],
      [6, K({ y: 58, hy: 26, ht: 0, p: 8, tw: 10, bob: -0.6, fm: 'shout', R: [-4, 22, 26], L: [10, 24, 24], aR: [96, 6, 84], aL: [40, 90, 30], hl: [-1, 0] })],
      [8, K({ y: 48, hy: 44, ht: -4, p: 2, bob: 0.2, fm: 'shout', R: [-8, 18, 24], L: [8, 16, 24], aR: [96, 34, 26], aL: [94, 36, 26], hl: [0, -1] })],
      [10, K({ y: 48, hy: 46, ht: 2, p: 9, bob: -1.0, fm: 'determined', R: [-2, 32, 24], L: [8, 32, 24], aR: [68, 60, 44], aL: [66, 62, 44], hl: [0, 1] })],
      [11, K({ y: 50, hy: 48, ht: 2, p: 14, bob: -1.2, fm: 'determined', R: [4, 40, 24], L: [4, 42, 24], aR: [40, 50, 50], aL: [36, 52, 50] })],
    ], false),
    // beaten: on his knees, both gloves smacked into the turf, the head hanging, the look at the sky
    gk_concede_turf_slap: F(12, [
      [0, K({ y: 40, hy: 46, ht: 10, p: 20, bob: -2.6, fm: 'dejected', R: [20, 90, 16], L: [6, 84, 16], aR: [50, 50, 40], aL: [46, 52, 40] })],
      [2, K({ y: 42, hy: 46, ht: -8, p: 6, bob: -4.0, fm: 'shout', R: [6, 116, 16], L: [-2, 114, 16], aR: [150, 40, 40], aL: [146, 42, 40], hl: [0, -1] })],
      [4, K({ y: 42, hy: 46, ht: 14, p: 52, bob: -4.4, fm: 'pain', R: [22, 118, 16], L: [14, 116, 16], aR: [72, 6, 28], aL: [68, 8, 28], hl: [0, 1] })],
      [5, K({ y: 42, hy: 46, ht: 20, p: 58, bob: -4.6, fm: 'pain', R: [24, 118, 16], L: [16, 116, 16], aR: [66, 14, 30], aL: [62, 16, 30] })],
      [8, K({ y: 42, hy: 48, ht: 22, p: 44, bob: -4.6, fm: 'dejected', R: [18, 118, 16], L: [10, 116, 16], aR: [44, 40, 24], aL: [40, 42, 24], hl: [0, 1] })],
      [11, K({ y: 42, hy: 56, ht: -18, p: 2, bob: -4.2, fm: 'dejected', R: [4, 118, 16], L: [-4, 116, 16], aR: [10, 40, 26], aL: [8, 42, 26] })],
    ], false),
    // on his line for a penalty: up on the toes, slap of the gloves, side to side, big arms
    gk_bounce_on_toes: F(12, [
      [0, K({ y: 60, hy: 56, ht: 4, p: 16, bob: -1.6, fm: 'determined', R: [22, 54, 26], L: [18, 56, 26], aR: [30, 50, 50], aL: [28, 52, 50] })],
      [2, K({ y: 60, hy: 56, ht: 0, p: 6, air: 2, dx: 0.8, fm: 'determined', R: [6, 26, 28], L: [4, 28, 24], aR: [70, 20, 90], aL: [66, 22, 90], hl: [0, 1] })],
      [4, K({ y: 60, hy: 56, ht: 6, p: 18, bob: -2.2, dx: 1.0, fm: 'shout', R: [28, 66, 22], L: [16, 58, 30], aR: [80, 44, -10], aL: [78, 46, -10] })],
      [6, K({ y: 60, hy: 56, ht: 0, p: 6, air: 2, dx: -0.4, fm: 'determined', R: [4, 28, 24], L: [6, 26, 28], aR: [110, 14, 86], aL: [106, 16, 86], hl: [0, 1] })],
      [8, K({ y: 60, hy: 56, ht: 6, p: 18, bob: -2.2, dx: -1.0, fm: 'determined', R: [16, 58, 30], L: [28, 66, 22], aR: [40, 40, 66], aL: [38, 42, 66] })],
      [10, K({ y: 60, hy: 56, ht: 2, p: 10, air: 1, dx: 0, fm: 'determined', R: [8, 34, 26], L: [6, 36, 26], aR: [54, 24, 84], aL: [50, 26, 84] })],
      [11, K({ y: 60, hy: 56, ht: 6, p: 22, bob: -2.4, fm: 'determined', R: [28, 68, 26], L: [22, 68, 26], aR: [36, 46, 60], aL: [32, 48, 60] })],
    ], false),

    // ================================================================ goals
    // the late winner: down on both knees at full speed, sliding, leant back, both fists and the roar
    story_late_winner_slide: F(12, [
      [0, K({ y: 40, hy: 60, ht: -4, p: 20, bob: 0.6, fm: 'shout', R: [46, 64, 8], L: [-40, 50, 8], aR: [60, 80, 40], aL: [-30, 70, 30] })],
      [2, K({ y: 46, hy: 64, ht: -4, p: 4, bob: -2.6, fm: 'shout', R: [60, 104, 14], L: [30, 108, 14], aR: [110, 60, 70], aL: [100, 60, 70], hl: [-1, 0] })],
      [4, K({ y: 52, hy: 66, ht: -14, p: -28, bob: -3.4, fm: 'shout', R: [56, 122, 20], L: [48, 120, 20], aR: [134, 80, 66], aL: [130, 82, 66], hl: [-1, -1] })],
      [6, K({ y: 54, hy: 68, ht: -20, p: -36, bob: -3.2, fm: 'shout', R: [60, 126, 22], L: [52, 124, 22], aR: [150, 20, 70], aL: [146, 22, 70], hl: [-1, 0] })],
      [8, K({ y: 54, hy: 70, ht: -10, p: -20, bob: -3.4, fm: 'shout', R: [44, 122, 22], L: [38, 120, 22], aR: [90, 120, 50], aL: [86, 122, 50] })],
      [9, K({ y: 54, hy: 70, ht: -16, p: -28, bob: -3.2, fm: 'shout', R: [50, 124, 22], L: [44, 122, 22], aR: [70, 130, 40], aL: [66, 132, 40], hl: [0, -1] })],
      [11, K({ y: 54, hy: 66, ht: -8, p: -10, bob: -3.2, fm: 'joy', R: [30, 120, 22], L: [24, 118, 22], aR: [120, 30, 80], aL: [116, 32, 80] })],
    ], false),
    // jogging with the badge pulled up to the mouth, the other finger pointing at it, then at the stand
    story_badge_kiss: run8(0.56, 8, (k, R, L) =>
      K({
        y: 58,
        hy: [58, 60, 62, 66, 70, 74, 70, 62][k],
        ht: [18, 20, 20, 14, 0, -8, -6, 8][k],
        p: 4,
        bob: [1.0, -0.3, 0.1, 0.6, 1.0, -0.3, 0.1, 0.6][k],
        fm: 'joy',
        hl: k < 3 ? ([0, 1] as const) : undefined,
        R,
        L,
        aR: [[78, 132, -8], [80, 136, -10], [80, 134, -10], [72, 124, -2], [60, 112, 6], [58, 108, 8], [62, 114, 4], [70, 126, -4]][k],
        aL: [[54, 118, 4], [56, 120, 2], [60, 112, 8], [90, 60, 30], [128, 14, 52], [134, 8, 56], [116, 30, 46], [76, 90, 20]][k],
      }),
    ),
    // flat out to the corner where they are: both arms wide, the head back, roaring all the way
    story_run_to_fans: run8(1, 8, (k, R, L) =>
      K({
        y: 48,
        hy: 74,
        ht: [-10, -14, -16, -12, -10, -14, -16, -12][k],
        p: 8,
        tw: [8, 5, 0, -5, -8, -5, 0, 5][k],
        bob: [2.2, -0.6, 0.2, 1.4, 2.2, -0.6, 0.2, 1.4][k],
        fm: k % 4 === 3 ? 'joy' : 'shout',
        hl: ([[-1, 0], [0, 1], [0, 0], [-1, 0], [-1, 0], [0, 1], [0, 0], [-1, 0]] as const)[k],
        R,
        L,
        aR: [[132, 30, 74], [124, 36, 78], [112, 26, 84], [120, 20, 80], [136, 16, 72], [140, 24, 68], [130, 34, 72], [126, 32, 76]][k],
        aL: [[134, 16, 72], [138, 24, 68], [128, 34, 72], [124, 32, 76], [130, 30, 74], [122, 36, 78], [110, 26, 84], [118, 20, 80]][k],
      }),
    ),
    // the pile: in with both arms round him, up on the toes, a shake, a slap on the back
    story_team_hug: F(12, [
      [0, K({ y: 36, hy: 44, ht: -6, p: 10, bob: 0.4, fm: 'joy', R: [30, 40, 8], L: [-24, 36, 8], aR: [84, 30, 64], aL: [80, 30, 64] })],
      [2, K({ y: 34, hy: 60, ht: -4, p: 18, dx: 0.8, bob: 0, fm: 'joy', R: [-14, 20, 10], L: [16, 26, 10], aR: [96, 50, -4], aL: [100, 46, 0] })],
      [4, K({ y: 34, hy: 68, ht: -8, p: 14, dx: 1.2, bob: 0.8, fm: 'shout', R: [-12, 10, 10], L: [8, 12, 10], aR: [104, 62, -18], aL: [90, 58, -14], hl: [0, -1] })],
      [6, K({ y: 32, hy: 72, ht: 2, p: 22, dx: 1.0, bob: -0.8, fm: 'joy', R: [-8, 24, 12], L: [14, 34, 12], aR: [92, 70, -20], aL: [104, 50, -10] })],
      [8, K({ y: 36, hy: 66, ht: -6, p: 14, dx: 1.2, bob: 0.4, fm: 'shout', R: [-14, 14, 10], L: [8, 16, 10], aR: [110, 90, -6], aL: [92, 62, -16], hl: [0, -1] })],
      [9, K({ y: 34, hy: 70, ht: -2, p: 18, dx: 1.0, bob: -0.2, fm: 'joy', R: [-10, 18, 10], L: [10, 24, 10], aR: [98, 48, -22], aL: [98, 56, -12] })],
      [11, K({ y: 40, hy: 60, ht: -4, p: 6, dx: 0, bob: 0, fm: 'joy', R: [-6, 12, 14], L: [8, 14, 14], aR: [60, 40, 20], aL: [56, 42, 20] })],
    ], false),
    // the slap of the hands above the head, the follow through, a clenched fist for him
    story_high_five: F(8, [
      [0, K({ y: 34, hy: 42, ht: -4, p: 6, bob: 0, fm: 'joy', R: [16, 24, 8], L: [-14, 22, 8], aR: [40, 90, 34], aL: [-8, 40, 24] })],
      [2, K({ y: 32, hy: 44, ht: -12, p: -4, tw: 14, bob: 0.4, fm: 'joy', R: [-10, 12, 10], L: [14, 18, 10], aR: [206, -30, 40, 1.5], aL: [10, 40, 30], hl: [0, -1] })],
      [3, K({ y: 28, hy: 42, ht: -10, p: 10, tw: -12, dx: 0.8, bob: 0.8, fm: 'shout', R: [-18, 10, 10], L: [20, 20, 10], aR: [132, 0, 10, 2], aL: [-20, 40, 30], hl: [1, 0] })],
      [5, K({ y: 32, hy: 48, ht: -2, p: 12, tw: -10, bob: -0.4, fm: 'joy', R: [-10, 22, 12], L: [14, 26, 12], aR: [100, 8, 6, 1.6], aL: [-10, 44, 28] })],
      [7, K({ y: 40, hy: 56, ht: -2, p: 6, bob: -0.2, fm: 'confident', R: [-6, 16, 14], L: [8, 18, 14], aR: [54, 120, 22], aL: [8, 36, 24] })],
    ], false),
    // the arm round the man at fault: a hand on the shoulder, two pats, a word in his ear
    story_console_pat: F(12, [
      [0, K({ y: 34, hy: 44, ht: 4, p: 6, bob: 0, R: [14, 20, 10], L: [-12, 18, 10], aR: [16, 34, 22], aL: [14, 34, 22] })],
      [2, K({ y: 32, hy: 36, ht: 6, p: 10, bob: -0.4, fm: 'confident', R: [-6, 16, 12], L: [8, 20, 12], aR: [92, 30, 14], aL: [14, 40, 24] })],
      [4, K({ y: 32, hy: 30, ht: 10, p: 14, r: 4, bob: -0.8, fm: 'confident', R: [-6, 20, 12], L: [10, 24, 12], aR: [82, 14, 6], aL: [18, 46, 26], hl: [1, 0] })],
      [6, K({ y: 32, hy: 32, ht: 8, p: 12, r: 4, bob: -0.6, fm: 'shout', R: [-6, 18, 12], L: [10, 22, 12], aR: [106, 34, 12], aL: [30, 70, 26] })],
      [8, K({ y: 32, hy: 28, ht: 11, p: 15, r: 5, bob: -0.9, fm: 'confident', R: [-6, 21, 12], L: [10, 25, 12], aR: [80, 12, 4], aL: [40, 80, 24], hl: [1, 0] })],
      [10, K({ y: 34, hy: 40, ht: 2, p: 8, bob: -0.2, fm: 'confident', R: [-6, 14, 12], L: [8, 16, 12], aR: [60, 40, 16], aL: [34, 90, 20] })],
      [11, K({ y: 36, hy: 46, ht: 0, p: 5, bob: 0, fm: 'confident', R: [-6, 12, 12], L: [8, 14, 12], aR: [24, 40, 22], aL: [20, 60, 22] })],
    ], false),
    // the captain: hard claps down at the waist, the arms thrown up at them - come on - the fist
    story_captain_rally_clap: F(12, [
      [0, K({ y: 58, hy: 40, ht: 0, p: 8, bob: -0.2, fm: 'determined', R: [-8, 18, 16], L: [10, 20, 16], aR: [40, 70, 50], aL: [38, 72, 50] })],
      [1, K({ y: 58, hy: 36, ht: 2, p: 14, bob: -1.0, fm: 'shout', R: [-10, 26, 16], L: [12, 28, 16], aR: [56, 50, -16], aL: [54, 52, -16] })],
      [3, K({ y: 58, hy: 60, ht: -2, p: 6, bob: 0, fm: 'shout', R: [-8, 18, 16], L: [10, 20, 16], aR: [50, 60, 60], aL: [48, 62, 60] })],
      [4, K({ y: 58, hy: 74, ht: 2, p: 14, bob: -1.0, fm: 'shout', R: [-10, 26, 16], L: [12, 28, 16], aR: [58, 48, -18], aL: [56, 50, -18] })],
      [6, K({ y: 56, hy: 70, ht: -10, p: -6, bob: 0.6, fm: 'shout', R: [-8, 10, 18], L: [8, 12, 18], aR: [146, 50, 60], aL: [142, 52, 60], hl: [0, -1] })],
      [8, K({ y: 56, hy: 50, ht: -8, p: -2, bob: 0, fm: 'shout', R: [-8, 16, 18], L: [8, 18, 18], aR: [120, 70, 56], aL: [116, 72, 56] })],
      [9, K({ y: 56, hy: 44, ht: -10, p: -6, bob: 0.6, fm: 'shout', R: [-8, 10, 18], L: [8, 12, 18], aR: [150, 44, 62], aL: [146, 46, 62], hl: [0, -1] })],
      [11, K({ y: 54, hy: 50, ht: 0, p: 10, bob: -0.8, fm: 'determined', R: [-8, 24, 16], L: [10, 26, 16], aR: [50, 126, 20], aL: [14, 40, 24] })],
    ], false),

    // ================================================================ the referee
    // two steps at him, arms out and shouting - and then the hands go down flat: all right, all right
    story_protest_then_calm: F(12, [
      [0, K({ y: 46, hy: 56, ht: -2, p: 12, bob: 0, fm: 'shout', R: [24, 30, 10], L: [-18, 28, 10], aR: [40, 60, 40], aL: [30, 60, 40] })],
      [2, K({ y: 48, hy: 60, ht: -6, p: 16, dx: 0.8, bob: -0.2, fm: 'shout', R: [-12, 22, 12], L: [18, 26, 12], aR: [96, 20, 60], aL: [90, 26, 62], hl: [1, 0] })],
      [4, K({ y: 50, hy: 62, ht: -2, p: 20, dx: 1.0, bob: -0.6, fm: 'shout', R: [-10, 26, 14], L: [16, 30, 14], aR: [64, 110, 44], aL: [100, 14, 50] })],
      [5, K({ y: 50, hy: 60, ht: -8, p: 14, dx: 1.0, bob: 0, fm: 'shout', R: [-10, 20, 14], L: [14, 24, 14], aR: [104, 16, 66], aL: [70, 90, 46], hl: [0, -1] })],
      [7, K({ y: 52, hy: 40, ht: 2, p: 0, dx: 0, bob: 0.2, fm: 'pain', R: [6, 12, 16], L: [-10, 12, 16], aR: [80, 60, 40], aL: [76, 62, 40] })],
      [9, K({ y: 54, hy: 62, ht: 4, p: -2, dx: -0.6, bob: 0, fm: 'dejected', R: [-8, 12, 16], L: [6, 14, 16], aR: [52, 34, 36], aL: [48, 36, 36] })],
      [11, K({ y: 56, hy: 70, ht: 6, p: 2, dx: -0.4, bob: -0.2, fm: 'dejected', R: [-6, 12, 16], L: [6, 14, 16], aR: [34, 20, 34], aL: [30, 22, 34] })],
    ], false),
    // the square of the screen drawn in the air with both hands: up, out, down, and a finger to the eye
    story_var_square_gesture: F(12, [
      [0, K({ y: 58, hy: 62, ht: -2, p: 4, fm: 'shout', R: [-6, 12, 16], L: [8, 14, 16], aR: [70, 60, 8], aL: [68, 62, 8] })],
      [2, K({ y: 58, hy: 62, ht: -4, p: 2, bob: 0.2, fm: 'shout', R: [-6, 10, 16], L: [8, 12, 16], aR: [150, 14, 4, 1.4], aL: [148, 16, 4, 1.4] })],
      [4, K({ y: 58, hy: 64, ht: -4, p: 2, bob: 0.4, fm: 'shout', R: [-10, 10, 30], L: [12, 11, 30], aR: [138, 12, 62, 1.6], aL: [136, 14, 62, 1.6], hl: [0, -1] })],
      [6, K({ y: 58, hy: 62, ht: -2, p: 4, bob: -0.2, fm: 'shout', R: [-10, 20, 32], L: [12, 22, 32], aR: [66, 14, 64, 1.5], aL: [64, 16, 64, 1.5] })],
      [8, K({ y: 58, hy: 60, ht: 0, p: 12, bob: -1.4, fm: 'shout', R: [-4, 34, 30], L: [14, 36, 30], aR: [52, 26, 6, 1.15], aL: [50, 28, 6, 1.15] })],
      [9, K({ y: 56, hy: 60, ht: -4, p: 4, bob: 0, fm: 'determined', R: [-6, 13, 16], L: [8, 15, 16], aR: [108, 128, 24], aL: [40, 40, 30] })],
      [11, K({ y: 56, hy: 58, ht: -2, p: 5, bob: -0.3, fm: 'determined', R: [-6, 15, 16], L: [8, 17, 16], aR: [96, 120, 26], aL: [22, 34, 26] })],
    ], false),
    // on the touchline ready to come on: knees up on the spot, the arms swung across, a clap, on he goes
    story_sub_on_ready_hop: F(12, [
      [0, K({ y: 40, hy: 50, ht: 0, p: 8, bob: 0.6, fm: 'determined', R: [66, 88, 8], L: [-6, 14, 8], aR: [-20, 80, 20], aL: [44, 90, 20] })],
      [2, K({ y: 40, hy: 50, ht: 0, p: 8, air: 1, fm: 'determined', R: [18, 40, 8], L: [26, 50, 8], aR: [12, 86, 22], aL: [12, 86, 22] })],
      [4, K({ y: 40, hy: 50, ht: 0, p: 8, bob: 0.6, fm: 'determined', R: [-6, 14, 8], L: [66, 88, 8], aR: [44, 90, 20], aL: [-20, 80, 20] })],
      [6, K({ y: 44, hy: 56, ht: -6, p: 0, air: 3, fm: 'determined', R: [22, 56, 14], L: [16, 58, 14], aR: [96, 20, 88], aL: [92, 22, 88], hl: [0, 1] })],
      [8, K({ y: 44, hy: 56, ht: 4, p: 16, bob: -1.6, fm: 'shout', R: [22, 58, 14], L: [16, 60, 14], aR: [80, 44, -14], aL: [78, 46, -14], hl: [0, -1] })],
      [11, K({ y: 30, hy: 44, ht: -2, p: 18, bob: 0.4, fm: 'confident', R: [40, 60, 8], L: [-34, 34, 8], aR: [-34, 70, 24], aL: [40, 72, 24] })],
    ], false),
    // going off, or at the end of it: both hands over the head for all four stands, turning as he claps
    story_applause_overhead: F(12, [
      [0, K({ y: 70, hy: 80, ht: -4, p: 2, bob: 0, R: [-6, 12, 12], L: [10, 16, 12], aR: [110, 60, 44], aL: [106, 62, 44], fm: 'joy' })],
      [2, K({ y: 74, hy: 90, ht: -10, p: -2, bob: 0.4, R: [-10, 10, 12], L: [12, 12, 12], aR: [158, 34, -6, 1.5], aL: [154, 36, -6, 1.5], fm: 'joy', hl: [0, -1] })],
      [4, K({ y: 80, hy: 100, ht: -8, p: 0, bob: -0.2, R: [4, 18, 12], L: [-4, 16, 12], aR: [150, 20, 44], aL: [146, 22, 44], fm: 'joy' })],
      [6, K({ y: 88, hy: 108, ht: -11, p: -2, bob: 0.4, R: [12, 12, 12], L: [-10, 10, 12], aR: [162, 30, -8, 1.5], aL: [158, 32, -8, 1.5], fm: 'joy', hl: [0, -1] })],
      [8, K({ y: 96, hy: 112, ht: -8, p: 0, bob: -0.2, R: [-4, 16, 12], L: [6, 18, 12], aR: [148, 22, 46], aL: [144, 24, 46], fm: 'joy' })],
      [10, K({ y: 100, hy: 116, ht: -11, p: -2, bob: 0.4, R: [-12, 10, 12], L: [12, 12, 12], aR: [160, 32, -7, 1.5], aL: [156, 34, -7, 1.5], fm: 'joy', hl: [0, -1] })],
      [11, K({ y: 100, hy: 110, ht: -4, p: 3, bob: 0, R: [-6, 14, 12], L: [8, 16, 12], aR: [120, 40, 30], aL: [60, 50, 30], fm: 'joy' })],
    ], false),
    // the card shown: he looks up at it, blows out, a hand over the mouth, and turns away shaking his head
    story_booking_regret: F(12, [
      [0, K({ y: 48, hy: 56, ht: -8, p: 0, R: [-6, 8, 16], L: [6, 10, 16], aR: [6, 20, 22], aL: [4, 20, 22] })],
      [2, K({ y: 50, hy: 58, ht: -14, p: -10, bob: 0.4, fm: 'pain', R: [-10, 6, 18], L: [8, 8, 18], aR: [-10, 20, 44], aL: [-12, 22, 44], hl: [0, -1] })],
      [4, K({ y: 56, hy: 58, ht: 8, p: 12, bob: -1.0, fm: 'dejected', R: [-4, 24, 18], L: [14, 26, 18], aR: [118, 116, 4], aL: [114, 118, 4] })],
      [6, K({ y: 72, hy: 76, ht: 14, p: 20, bob: -1.4, fm: 'dejected', R: [-2, 32, 18], L: [18, 34, 18], aR: [122, 112, 2], aL: [118, 114, 2], hl: [-1, 0] })],
      [8, K({ y: 116, hy: 122, ht: 14, p: 14, bob: -0.8, fm: 'dejected', R: [-14, 26, 12], L: [18, 22, 12], aR: [60, 60, 30], aL: [-10, 30, 30], hl: [1, 0] })],
      [10, K({ y: 146, hy: 150, ht: 18, p: 14, bob: -0.2, fm: 'dejected', R: [24, 20, 8], L: [-22, 24, 8], aR: [-14, 24, 20], aL: [18, 26, 20] })],
      [11, K({ y: 150, hy: 154, ht: 18, p: 14, bob: 0, fm: 'dejected', R: [12, 14, 8], L: [-8, 30, 8], aR: [-6, 24, 20], aL: [8, 26, 20] })],
    ], false),
    // off the post: he sinks on his heels, the face buried in both hands, rocks once and stares at it
    story_woodwork_head_hold: F(12, [
      [0, K({ y: 40, hy: 46, ht: -8, p: 0, bob: 0, fm: 'pain', R: [-8, 14, 16], L: [10, 18, 16], aR: [100, 60, 60], aL: [96, 62, 60] })],
      [2, K({ y: 44, hy: 48, ht: 2, p: 14, bob: -1.8, fm: 'pain', R: [30, 70, 18], L: [20, 72, 18], aR: [130, 120, 22], aL: [126, 122, 22] })],
      [4, K({ y: 46, hy: 48, ht: 16, p: 34, bob: -3.4, fm: 'dejected', R: [70, 128, 20], L: [58, 126, 20], aR: [104, 140, -4], aL: [100, 142, -4] })],
      [6, K({ y: 46, hy: 48, ht: 22, p: 40, bob: -3.8, fm: 'dejected', R: [78, 132, 20], L: [66, 130, 20], aR: [108, 142, -6], aL: [104, 144, -6], hl: [0, 1] })],
      [8, K({ y: 46, hy: 50, ht: 14, p: 32, bob: -3.4, fm: 'dejected', R: [70, 128, 20], L: [58, 126, 20], aR: [112, 138, 4], aL: [108, 140, 4] })],
      [11, K({ y: 44, hy: 40, ht: -10, p: 18, bob: -3.0, fm: 'pain', R: [60, 120, 18], L: [46, 118, 18], aR: [60, 70, 20], aL: [56, 72, 20] })],
    ], false),

    // ================================================================ the body of a long match
    // carrying a knock: short on the bad leg, quick over it, a hand on the thigh, the face showing it
    story_injury_limp: [0, 1, 2, 3, 4, 5, 6, 7].map((k) =>
      K({
        y: 30,
        hy: [36, 34, 34, 38, 44, 48, 46, 40][k],
        ht: [10, 14, 16, 10, 6, 4, 6, 8][k],
        p: [16, 22, 24, 18, 12, 10, 12, 14][k],
        r: [6, 9, 8, 2, -3, -4, -2, 2][k],
        bob: [-0.4, -1.6, -1.2, 0, 0.6, -0.2, 0.2, 0.4][k],
        fm: k < 3 ? 'pain' : 'dejected',
        // the good leg takes the long slow step, the hurt one is hardly bent and hurried through
        R: [[14, 6, 10], [6, 10, 10], [-4, 8, 10], [-12, 14, 10], [-10, 26, 10], [0, 26, 10], [10, 16, 10], [16, 8, 10]][k],
        L: [[-20, 44, 8], [2, 66, 8], [24, 52, 8], [32, 18, 8], [22, 18, 8], [8, 16, 8], [-6, 14, 8], [-18, 22, 8]][k],
        aR: [[34, 22, 14], [32, 20, 14], [28, 20, 14], [24, 24, 14], [24, 28, 14], [28, 28, 14], [32, 26, 14], [34, 24, 14]][k],
        aL: [[24, 40, 26], [40, 40, 34], [30, 36, 36], [6, 34, 30], [-14, 36, 24], [-20, 40, 22], [-8, 40, 22], [10, 40, 24]][k],
      }),
    ),
    // nothing left: bent double with the hands on the knees, the back going up and down, a look at the clock
    story_hands_on_knees: F(12, [
      [0, K({ y: 48, hy: 52, ht: 6, p: 20, bob: -0.8, fm: 'pain', R: [6, 26, 18], L: [2, 28, 18], aR: [40, 20, 22], aL: [38, 22, 22] })],
      [2, K({ y: 48, hy: 52, ht: 16, p: 48, bob: -1.4, fm: 'pain', R: [22, 40, 20], L: [18, 42, 20], aR: [50, 6, 20], aL: [48, 8, 20] })],
      [4, K({ y: 48, hy: 52, ht: 22, p: 56, bob: -1.8, fm: 'dejected', R: [26, 46, 20], L: [22, 48, 20], aR: [54, 10, 20], aL: [52, 12, 20], hl: [0, 1] })],
      [6, K({ y: 48, hy: 52, ht: 14, p: 46, bob: -1.2, fm: 'pain', R: [20, 36, 20], L: [16, 38, 20], aR: [48, 4, 20], aL: [46, 6, 20] })],
      [8, K({ y: 48, hy: 52, ht: 20, p: 55, bob: -1.8, fm: 'dejected', R: [26, 46, 20], L: [22, 48, 20], aR: [54, 12, 20], aL: [52, 14, 20], hl: [0, 1] })],
      [10, K({ y: 48, hy: 78, ht: -14, p: 44, bob: -1.2, fm: 'pain', R: [20, 36, 20], L: [16, 38, 20], aR: [48, 4, 20], aL: [46, 6, 20] })],
      [11, K({ y: 48, hy: 70, ht: -6, p: 26, bob: -0.6, fm: 'determined', R: [10, 26, 18], L: [6, 28, 18], aR: [34, 20, 20], aL: [30, 22, 20] })],
    ], false),
    // the socks: down on one foot after the other, tugged up, a stamp and back to it
    story_sock_pull_up: F(10, [
      [0, K({ y: 40, hy: 44, ht: 10, p: 20, bob: -0.6, R: [30, 30, 12], L: [-8, 20, 12], aR: [40, 20, 14], aL: [36, 22, 14] })],
      [2, K({ y: 40, hy: 42, ht: 18, p: 62, bob: -2.4, R: [62, 60, 12], L: [2, 48, 14], aR: [62, 2, 6], aL: [58, 4, 6], hl: [0, 1] })],
      [4, K({ y: 40, hy: 42, ht: 16, p: 56, bob: -2.0, R: [58, 62, 12], L: [0, 42, 14], aR: [60, 34, 8], aL: [56, 36, 8] })],
      [6, K({ y: 44, hy: 46, ht: 18, p: 60, bob: -2.4, R: [4, 48, 14], L: [60, 60, 12], aR: [54, 4, 6], aL: [62, 2, 6], hl: [0, 1] })],
      [8, K({ y: 42, hy: 50, ht: 2, p: 20, bob: 0, fm: 'determined', R: [-4, 16, 14], L: [44, 70, 12], aR: [30, 40, 22], aL: [24, 40, 22] })],
      [9, K({ y: 40, hy: 50, ht: 0, p: 8, bob: -0.6, fm: 'determined', R: [-8, 18, 14], L: [10, 20, 14], aR: [14, 40, 22], aL: [10, 40, 22] })],
    ], false),
    // the hem of the shirt dragged up over the face, wiped, let fall, the head shaken clear
    story_shirt_wipe_face: F(12, [
      [0, K({ y: 66, hy: 70, ht: 8, p: 8, R: [-8, 16, 24], L: [8, 18, 24], aR: [30, 60, 10], aL: [28, 62, 10] })],
      [2, K({ y: 66, hy: 68, ht: 16, p: 24, bob: -1.4, R: [6, 34, 28], L: [14, 36, 28], aR: [104, 118, 8], aL: [102, 120, 8], hl: [0, 1] })],
      [4, K({ y: 68, hy: 78, ht: 20, p: 30, bob: -1.8, tw: 6, R: [8, 38, 30], L: [16, 40, 30], aR: [118, 116, 4], aL: [108, 128, 2], hl: [1, 0] })],
      [6, K({ y: 64, hy: 56, ht: 20, p: 28, bob: -1.6, tw: -6, R: [8, 36, 30], L: [16, 38, 30], aR: [108, 128, 2], aL: [118, 116, 4], hl: [-1, 0] })],
      [8, K({ y: 66, hy: 68, ht: -10, p: -6, bob: 0.4, fm: 'determined', R: [-6, 8, 24], L: [6, 10, 24], aR: [50, 80, 34], aL: [48, 82, 34], hl: [0, -1] })],
      [11, K({ y: 60, hy: 64, ht: 0, p: 4, bob: 0, fm: 'determined', R: [-6, 10, 20], L: [6, 12, 20], aR: [8, 26, 24], aL: [6, 28, 24] })],
    ], false),
  };
}
