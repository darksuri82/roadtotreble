/**
 * v13.0 the 91 play bodies of the second motion library on the SD rig: first touches, carries, passes,
 * shots, defending and the keeper. Each strip is authored beat by beat - the loaded step, the plant, the
 * weight going over it, the contact, the follow-through, the first step out - at its final angles (none
 * of these is amplified afterwards), so what is written here is what is drawn.
 *
 * Legs [hip, knee, ab?, toe?], arms [sh, el, ab?] (sh 0 down, 90 forward, 180 up, negative behind);
 * yaw 0 = facing his run, 90 = to the camera, 180 / 270 = turned away. A body that turns starts where he
 * was facing and sweeps round to his new run.
 */
import type { V13BodyId } from './pitchMotionActionIdsV2';
import type { SdMotionPoseKit } from './pitchSdMotionLibraryPoses';
import type { SdPose } from './pitchSdSpriteRig';

export function buildV13MotionPoses(kit: SdMotionPoseKit): Record<V13BodyId, readonly SdPose[]> {
  const { K, frames: F, wrapYaw: W } = kit;
  return {
    // ================================================================ first touch
    // back to the man, taken on the inside and rolled round him: the arm feels for him all the way
    trap_turn_press_roll: W(F(10, [
      [0, K({ y: 165, hy: 140, ht: 10, p: 14, bob: -1.2, R: [16, 50, 14], L: [-12, 46, 16], aR: [30, 50, 40], aL: [-40, 40, 60] })],
      [2, K({ y: 140, hy: 104, ht: 14, p: 16, bob: -2.2, tw: 8, R: [32, 66, 20, 40], L: [-10, 58, 18], aR: [40, 44, 56], aL: [-60, 28, 74], hl: [1, 0] })],
      [4, K({ y: 98, hy: 66, ht: 14, p: 14, r: -6, bob: -2.0, tw: -12, R: [12, 60, 28, 40], L: [14, 54, 14], aR: [14, 50, 62], aL: [-36, 40, 70] })],
      [6, K({ y: 54, hy: 44, ht: 12, p: 20, bob: -1.0, R: [-26, 46, 12], L: [42, 66, 12], aR: [54, 70, 30], aL: [-48, 60, 30], hl: [-1, 0] })],
      [8, K({ y: 24, ht: 8, p: 24, bob: 0.4, R: [52, 74, 8], L: [-36, 36, 8], aR: [-46, 78, 20], aL: [56, 80, 20] })],
      [9, K({ y: 20, ht: 6, p: 20, bob: -0.4, fm: 'confident', R: [30, 34, 6], L: [-24, 78, 8], aR: [-28, 72, 20], aL: [34, 76, 20] })],
    ], false)),
    // side-on before it comes: it runs across him to the back foot, the hip opens and the pitch with it
    trap_backfoot_hip_open: F(8, [
      [0, K({ y: 86, hy: 30, ht: 4, p: 4, bob: -0.6, R: [14, 26, 20], L: [-10, 26, 18], aR: [18, 40, 46], aL: [14, 40, 48] })],
      [2, K({ y: 78, hy: 60, ht: 12, p: 6, r: -8, bob: -1.0, R: [8, 30, 40, 60], L: [0, 34, 10], aR: [-20, 34, 64], aL: [46, 34, 62], hl: [1, 0] })],
      [3, K({ y: 64, hy: 50, ht: 14, p: 8, r: -10, bob: -1.4, tw: -14, R: [18, 26, 44, 70], L: [-4, 40, 10], aR: [-34, 30, 70], aL: [54, 32, 66] })],
      [5, K({ y: 40, hy: 40, ht: 10, p: 14, r: -2, bob: -0.8, R: [-14, 40, 20], L: [30, 58, 10], aR: [30, 60, 36], aL: [-22, 60, 34] })],
      [7, K({ y: 22, ht: 6, p: 18, bob: 0.4, fm: 'confident', R: [48, 70, 8], L: [-32, 34, 8], aR: [-40, 76, 20], aL: [48, 78, 20] })],
    ], false),
    // off the chest and down: arched back to meet it, then the chest dips and the knee runs it on
    trap_chest_drop_forward: F(10, [
      [0, K({ y: 34, hy: 40, ht: -12, p: 0, bob: -0.8, R: [18, 34, 12], L: [-16, 30, 12], aR: [30, 40, 60], aL: [26, 40, 62], hl: [0, -1] })],
      [2, K({ y: 32, hy: 40, ht: -18, p: -20, bob: -1.2, R: [24, 40, 14], L: [-18, 36, 12], aR: [-56, 20, 80], aL: [-60, 20, 82], hl: [-1, 0] })],
      [3, K({ y: 30, hy: 40, ht: -4, p: -24, bob: -0.4, fm: 'shout', R: [22, 30, 14], L: [-20, 28, 12], aR: [-66, 16, 78], aL: [-70, 16, 80] })],
      [5, K({ y: 28, ht: 16, p: 12, dx: 0, bob: -1.0, R: [14, 40, 10], L: [-10, 40, 10], aR: [40, 40, 56], aL: [36, 40, 58], hl: [1, 1] })],
      [7, K({ y: 22, ht: 14, p: 20, bob: -0.6, R: [58, 70, 8, 100], L: [-30, 40, 8], aR: [-46, 70, 26], aL: [58, 72, 26] })],
      [8, K({ y: 21, ht: 11, p: 20, bob: -1.6, R: [22, 58, 8], L: [14, 86, 8], aR: [4, 74, 24], aL: [6, 74, 24] })],
      [9, K({ y: 20, ht: 8, p: 20, bob: -0.6, fm: 'confident', R: [-30, 42, 8], L: [50, 72, 8], aR: [54, 78, 20], aL: [-46, 76, 20] })],
    ], false),
    // dropping short: the leg goes out stiff, the shin gives with it and it dies at his feet
    trap_shin_cushion_dead: F(8, [
      [0, K({ y: 24, ht: -4, p: 4, R: [10, 14, 8], L: [-8, 20, 10], aR: [20, 34, 34], aL: [24, 34, 36], hl: [0, -1] })],
      [2, K({ y: 22, ht: 8, p: -8, bob: 0.2, R: [44, 34, 6, 70], L: [-6, 18, 12], aR: [-30, 24, 66], aL: [52, 24, 68], hl: [-1, 0] })],
      [3, K({ y: 22, ht: 16, p: 2, bob: -0.8, R: [30, 44, 6, 60], L: [-8, 28, 12], aR: [-18, 28, 62], aL: [40, 28, 64] })],
      [5, K({ y: 22, ht: 20, p: 16, bob: -1.4, R: [14, 40, 8], L: [-14, 40, 12], aR: [16, 40, 44], aL: [22, 40, 46], hl: [1, 0] })],
      [7, K({ y: 22, ht: 10, p: 14, bob: -0.4, fm: 'confident', R: [-18, 34, 8], L: [30, 44, 8], aR: [30, 60, 28], aL: [-22, 60, 26] })],
    ], false),
    // the thigh up level, popped off it, and round the bounce before the man can set
    trap_thigh_pop_turn: F(10, [
      [0, K({ y: 30, ht: -8, p: 2, R: [20, 40, 10], L: [-8, 22, 10], aR: [40, 30, 60], aL: [36, 30, 62], hl: [0, -1] })],
      [2, K({ y: 32, ht: 6, p: -8, bob: 0.2, R: [86, 88, 10], L: [-6, 14, 12], aR: [64, 14, 84], aL: [60, 14, 86] })],
      [3, K({ y: 34, ht: 0, p: -4, air: 1, R: [96, 100, 12], L: [-10, 20, 12], aR: [70, 12, 88], aL: [66, 12, 88], hl: [0, 1] })],
      [5, K({ y: 66, hy: 60, ht: 10, p: 8, r: 8, bob: -1.0, tw: 12, R: [30, 70, 18], L: [2, 40, 14], aR: [10, 40, 60], aL: [44, 40, 60], hl: [1, 0] })],
      [7, K({ y: 48, hy: 44, ht: 10, p: 18, r: 6, bob: -0.4, R: [-22, 40, 12], L: [44, 64, 10], aR: [46, 70, 26], aL: [-38, 68, 26] })],
      [9, K({ y: 22, ht: 6, p: 20, bob: 0.4, fm: 'confident', R: [52, 74, 8], L: [-34, 36, 8], aR: [-44, 78, 20], aL: [52, 80, 20] })],
    ], false),
    // the outside of the boot: the leg comes across first, then flicks it away the other side
    trap_outfront_flick_turn: F(8, [
      [0, K({ y: 18, ht: 10, p: 12, R: [10, 34, -4], L: [-12, 34, 12], aR: [24, 50, 40], aL: [-10, 50, 44] })],
      [2, K({ y: 8, hy: 30, ht: 14, p: 12, r: 12, tw: 16, bob: -0.8, R: [26, 40, -24, 110], L: [-10, 36, 14], aR: [50, 40, 60], aL: [-36, 44, 56], hl: [1, 0] })],
      [3, K({ y: 20, hy: 50, ht: 14, p: 12, r: -14, tw: -14, bob: -1.2, R: [30, 22, 36, 120], L: [-6, 46, 10], aR: [-40, 30, 70], aL: [50, 36, 64], hl: [-1, 0] })],
      [5, K({ y: 50, hy: 60, ht: 10, p: 20, r: -10, bob: -0.4, R: [-24, 38, 16], L: [48, 68, 8], aR: [48, 70, 28], aL: [-40, 70, 26] })],
      [7, K({ y: 46, hy: 56, ht: 6, p: 20, r: -4, bob: 0.4, fm: 'confident', R: [50, 72, 8], L: [-34, 36, 8], aR: [-42, 76, 20], aL: [50, 78, 20] })],
    ], false),
    // the sole on top of it out in front, dragged back under him, and the other foot steps off inside
    trap_sole_drag_inside: F(8, [
      [0, K({ y: 24, ht: 10, p: 6, R: [30, 40, 10, 120], L: [-8, 24, 12], aR: [22, 40, 44], aL: [26, 40, 46] })],
      [2, K({ y: 24, ht: 16, p: -6, bob: -0.6, R: [56, 64, 10, 148], L: [-4, 26, 14], aR: [40, 26, 72], aL: [46, 26, 74], hl: [-1, 0] })],
      [3, K({ y: 28, ht: 18, p: 4, bob: -1.4, R: [26, 78, 10, 150], L: [-2, 40, 16], aR: [30, 30, 66], aL: [36, 30, 68] })],
      [5, K({ y: 58, hy: 66, ht: 14, p: 10, r: 10, bob: -1.4, R: [-18, 66, 12, 140], L: [14, 50, 30], aR: [-24, 40, 56], aL: [40, 40, 64], hl: [1, 0] })],
      [7, K({ y: 44, hy: 54, ht: 8, p: 16, bob: 0.2, fm: 'confident', R: [40, 60, 8], L: [-30, 34, 10], aR: [-32, 72, 24], aL: [42, 74, 24] })],
    ], false),
    // never touched: he opens his legs over it, sells the take and lets it run on past
    trap_no_touch_let_run: F(8, [
      [0, K({ y: 26, ht: 12, p: 10, R: [22, 40, 10], L: [-14, 36, 10], aR: [-20, 50, 36], aL: [26, 50, 38] })],
      [2, K({ y: 52, hy: 40, ht: 18, p: 4, air: 1, R: [36, 40, 34], L: [-20, 30, 34], aR: [60, 24, 70], aL: [50, 24, 78], hl: [0, 1] })],
      [3, K({ y: 60, hy: 90, ht: 10, p: -2, bob: -0.8, tw: 14, R: [34, 30, 40], L: [-26, 24, 38], aR: [74, 18, 76], aL: [30, 20, 84], hl: [1, 0] })],
      [5, K({ y: 40, hy: 64, ht: 6, p: 18, r: 6, bob: -0.6, R: [-28, 44, 14], L: [40, 64, 12], aR: [44, 64, 30], aL: [-40, 64, 30] })],
      [7, K({ y: 20, ht: 6, p: 24, bob: 0.4, fm: 'confident', R: [58, 78, 8], L: [-38, 36, 8], aR: [-50, 80, 20], aL: [58, 82, 20] })],
    ], false),
    // the man right on his back: it is stopped with the heel behind him, the body bent over in front
    trap_heel_back_control: F(8, [
      [0, K({ y: 32, ht: 10, p: 12, bob: -0.8, R: [16, 44, 10], L: [-8, 42, 14], aR: [24, 46, 44], aL: [-28, 40, 56] })],
      [2, K({ y: 34, hy: 10, ht: 20, p: 24, bob: -1.4, R: [-24, 60, 8], L: [6, 48, 14], aR: [50, 36, 52], aL: [-66, 24, 70], hl: [0, 1] })],
      [3, K({ y: 34, hy: -8, ht: 18, p: 30, bob: -1.6, R: [-40, 74, 6, 60], L: [10, 54, 14], aR: [62, 30, 54], aL: [-74, 20, 72] })],
      [5, K({ y: 40, hy: 20, ht: 12, p: 22, bob: -1.8, R: [-14, 66, 14], L: [8, 60, 20], aR: [36, 44, 52], aL: [-58, 30, 70], hl: [-1, 0] })],
      [7, K({ y: 32, hy: 60, ht: 8, p: 16, bob: -1.0, fm: 'confident', R: [22, 52, 14], L: [-12, 48, 16], aR: [22, 50, 42], aL: [-44, 38, 62] })],
    ], false),
    // a ball too far: down onto one hip, the leg at full stretch and the toe just keeps it
    trap_sliding_toe_rescue: F(10, [
      [0, K({ y: 22, ht: 10, p: 20, bob: 0.4, R: [48, 60, 8], L: [-36, 40, 8], aR: [-42, 72, 22], aL: [50, 74, 24] })],
      [2, K({ y: 22, ht: 14, p: 14, bob: -2.4, R: [72, 30, 8, 110], L: [-40, 70, 10], aR: [-46, 40, 40], aL: [66, 40, 50], hl: [1, 0] })],
      [4, K({ y: 20, ht: 16, p: 4, bob: -4.6, fm: 'shout', R: [86, 2, 8, 112], L: [-52, 96, 14], aR: [-64, 20, 40], aL: [84, 20, 56] })],
      [5, K({ y: 20, ht: 18, p: 0, bob: -5.0, fm: 'shout', R: [82, 16, 8, 120], L: [-54, 104, 16], aR: [-70, 18, 40], aL: [78, 24, 54], hl: [-1, 0] })],
      [7, K({ y: 24, ht: 12, p: 30, bob: -3.4, R: [54, 92, 12], L: [-34, 88, 12], aR: [70, 20, 36], aL: [40, 40, 40] })],
      [9, K({ y: 22, ht: 6, p: 26, bob: -0.6, R: [-30, 44, 8], L: [54, 82, 8], aR: [56, 80, 22], aL: [-48, 76, 22] })],
    ], false),
    // coming short for it: quick little steps in, the soft foot out in front, the weight sat back
    trap_check_to_ball: F(8, [
      [0, K({ y: 22, hy: 40, ht: 4, p: 14, bob: 0.4, R: [26, 40, 8], L: [-20, 56, 8], aR: [40, 90, 30], aL: [-24, 70, 24] })],
      [2, K({ y: 24, ht: 8, p: 6, bob: -0.6, R: [-10, 50, 8], L: [22, 34, 8], aR: [60, 60, 40], aL: [-14, 60, 32] })],
      [4, K({ y: 26, ht: 16, p: -4, bob: -1.2, R: [38, 18, 14, 78], L: [-4, 40, 12], aR: [22, 34, 58], aL: [30, 34, 60], hl: [-1, 0] })],
      [5, K({ y: 28, ht: 18, p: 2, bob: -1.8, R: [22, 34, 16, 84], L: [-2, 50, 12], aR: [16, 38, 54], aL: [24, 38, 56] })],
      [7, K({ y: 40, hy: 70, ht: 4, p: 8, bob: -0.8, fm: 'confident', R: [4, 32, 14], L: [-6, 34, 14], aR: [10, 44, 44], aL: [14, 44, 44] })],
    ], false),
    // hip high: a hop, the knee up and the instep plucks it out of the air, landed with it
    trap_jump_instep_pluck: F(8, [
      [0, K({ y: 24, ht: -4, p: 12, bob: -2.0, R: [26, 60, 10], L: [10, 50, 10], aR: [-40, 40, 40], aL: [-36, 40, 42] })],
      [2, K({ y: 22, ht: 4, p: -4, air: 3, R: [82, 40, 8, 90], L: [-22, 40, 10], aR: [70, 20, 78], aL: [96, 16, 70], hl: [0, 1] })],
      [3, K({ y: 22, ht: 12, p: 2, air: 4, R: [70, 62, 8, 70], L: [-30, 56, 10], aR: [84, 16, 82], aL: [104, 14, 74], hl: [0, 1] })],
      [5, K({ y: 24, ht: 18, p: 14, bob: -2.0, R: [34, 64, 10], L: [6, 60, 14], aR: [30, 40, 62], aL: [36, 40, 62], hl: [0, -1] })],
      [7, K({ y: 22, ht: 8, p: 16, bob: -0.2, fm: 'confident', R: [-22, 38, 8], L: [38, 56, 8], aR: [36, 66, 28], aL: [-28, 66, 26] })],
    ], false),
    // time on it: one foot kills it, the other sets it out of his feet, the head already up
    trap_two_touch_settle: F(10, [
      [0, K({ y: 40, hy: 50, ht: 8, p: 6, R: [10, 26, 12], L: [-8, 26, 12], aR: [10, 40, 34], aL: [16, 40, 36] })],
      [2, K({ y: 42, hy: 46, ht: 16, p: 6, r: -4, bob: -0.6, R: [30, 26, 26, 60], L: [-2, 28, 12], aR: [-18, 40, 46], aL: [34, 40, 50] })],
      [4, K({ y: 40, hy: 50, ht: 14, p: 6, bob: -0.8, R: [4, 36, 14], L: [-10, 44, 10], aR: [10, 44, 42], aL: [10, 44, 42], hl: [0, 1] })],
      [6, K({ y: 36, hy: 44, ht: 14, p: 8, r: 5, bob: -0.6, R: [-6, 28, 12], L: [32, 28, 24, 60], aR: [36, 40, 50], aL: [-20, 42, 46], hl: [1, 0] })],
      [8, K({ y: 34, hy: 66, ht: -2, p: 6, bob: -0.2, fm: 'confident', R: [16, 30, 12], L: [6, 34, 12], aR: [6, 44, 38], aL: [20, 44, 40] })],
      [9, K({ y: 32, hy: 76, ht: -4, p: 8, fm: 'confident', R: [26, 34, 10], L: [-12, 30, 10], aR: [-12, 48, 34], aL: [28, 48, 36] })],
    ], false),
    // at full tilt: the inside of the boot takes it across his run without a stride lost
    trap_inside_across_sprint: F(8, [
      [0, K({ y: 18, ht: 6, p: 26, bob: 0.8, R: [-44, 84, 8], L: [40, 30, 8], aR: [56, 82, 20], aL: [-52, 78, 20] })],
      [2, K({ y: 22, ht: 14, p: 22, r: -6, bob: -0.4, R: [38, 44, 22, 60], L: [-20, 30, 8], aR: [-30, 60, 40], aL: [50, 60, 44], hl: [-1, 0] })],
      [3, K({ y: 28, ht: 14, p: 24, r: -10, tw: -10, bob: 0.2, R: [56, 36, 12, 60], L: [-40, 34, 8], aR: [-56, 60, 40], aL: [66, 56, 46] })],
      [5, K({ y: 30, ht: 8, p: 26, r: -8, bob: 0.2, R: [10, 26, 6], L: [-30, 104, 8], aR: [10, 80, 22], aL: [-8, 82, 22], hl: [-1, 0] })],
      [6, K({ y: 28, ht: 6, p: 25, r: -5, dx: -0.6, bob: 0, R: [-26, 30, 8], L: [34, 100, 8], aR: [48, 82, 20], aL: [-44, 80, 20] })],
      [7, K({ y: 24, ht: 6, p: 26, bob: 0.8, fm: 'confident', R: [-48, 60, 8], L: [62, 62, 8], aR: [64, 84, 20], aL: [-58, 80, 20] })],
    ], false),
    // the look over the shoulder as it rolls to him, back round in time, and taken where he looked
    trap_shoulder_check_receive: F(8, [
      [0, K({ y: 34, hy: 100, ht: 0, p: 6, bob: -0.4, R: [8, 28, 12], L: [-8, 28, 12], aR: [12, 44, 36], aL: [14, 44, 38] })],
      [1, K({ y: 30, hy: 138, ht: 2, p: 6, tw: 14, bob: -0.6, R: [10, 32, 12], L: [-10, 30, 12], aR: [26, 44, 40], aL: [-12, 44, 42], hl: [1, 0] })],
      [3, K({ y: 32, hy: 44, ht: 14, p: 8, bob: -0.8, R: [26, 28, 18, 70], L: [-8, 36, 12], aR: [4, 40, 48], aL: [30, 40, 50], hl: [-1, 0] })],
      [5, K({ y: 46, hy: 70, ht: 10, p: 12, r: 5, bob: -1.0, R: [-12, 40, 18], L: [24, 50, 12], aR: [28, 50, 44], aL: [-10, 50, 42] })],
      [7, K({ y: 36, hy: 66, ht: 2, p: 14, bob: 0.2, fm: 'confident', R: [34, 52, 8], L: [-24, 32, 8], aR: [-28, 68, 24], aL: [36, 70, 24] })],
    ], false),

    // ================================================================ dribble
    // the double touch: inside of the right, inside of the left, the whole body skipping sideways with it
    drib_double_touch_push: F(10, [
      [0, K({ y: 34, ht: 14, p: 14, r: 6, bob: -0.8, dx: -1, R: [18, 40, 24, 60], L: [-10, 38, 16], aR: [-16, 50, 46], aL: [30, 50, 50] })],
      [2, K({ y: 46, ht: 16, p: 14, r: -10, bob: -1.4, dx: -1.6, R: [22, 34, 4, 60], L: [-2, 48, 24], aR: [-34, 40, 62], aL: [46, 40, 66], hl: [1, 0] })],
      [4, K({ y: 52, ht: 16, p: 12, r: 2, air: 1, dx: 0, R: [6, 44, 14], L: [14, 44, 10], aR: [20, 34, 74], aL: [20, 34, 74] })],
      [5, K({ y: 44, ht: 16, p: 14, r: 12, bob: -1.2, dx: 1.4, R: [-10, 50, 22], L: [28, 34, 2, 60], aR: [48, 40, 66], aL: [-30, 42, 60], hl: [-1, 0] })],
      [7, K({ y: 28, ht: 10, p: 24, r: 6, bob: -0.4, dx: 1, R: [44, 76, 10], L: [-26, 36, 10], aR: [-40, 74, 26], aL: [52, 74, 26] })],
      [9, K({ y: 20, ht: 6, p: 26, bob: 0.8, fm: 'confident', R: [-40, 40, 8], L: [58, 78, 8], aR: [58, 82, 20], aL: [-50, 78, 20] })],
    ], false),
    // the flip-flap on the run: pushed out with the outside, snapped back in before the foot lands
    drib_inout_elastic_run: F(8, [
      [0, K({ y: 20, ht: 12, p: 18, bob: 0.4, R: [32, 60, 10], L: [-26, 38, 8], aR: [-30, 66, 30], aL: [38, 66, 32] })],
      [2, K({ y: 14, hy: 24, ht: 16, p: 14, r: -16, tw: -10, bob: -0.6, R: [44, 34, 40, 118], L: [-8, 40, 10], aR: [-44, 34, 74], aL: [40, 40, 60], hl: [-1, 0] })],
      [3, K({ y: 30, hy: 50, ht: 16, p: 14, r: -4, bob: -1.0, R: [48, 30, 8, 80], L: [-4, 46, 12], aR: [-10, 34, 76], aL: [20, 38, 70] })],
      [4, K({ y: 44, hy: 60, ht: 16, p: 14, r: 14, tw: 12, bob: -1.2, R: [36, 30, -22, 60], L: [-2, 50, 18], aR: [40, 34, 74], aL: [-30, 40, 62], hl: [1, 0] })],
      [6, K({ y: 40, hy: 56, ht: 10, p: 24, r: 8, bob: -0.2, R: [-26, 38, 10], L: [50, 74, 8], aR: [52, 76, 24], aL: [-44, 74, 24] })],
      [7, K({ y: 32, hy: 50, ht: 8, p: 24, r: 4, bob: 0.8, fm: 'confident', R: [-42, 58, 8], L: [58, 56, 8], aR: [60, 80, 20], aL: [-52, 78, 20] })],
    ], false),
    // the shoulder thrown one way with a hard step, the ball gone the other
    drib_shoulder_feint_go: F(8, [
      [0, K({ y: 22, ht: 10, p: 16, bob: 0.2, R: [30, 46, 8], L: [-24, 46, 8], aR: [-30, 64, 26], aL: [36, 64, 28] })],
      [2, K({ y: 4, hy: -6, ht: 14, p: 20, r: -26, tw: -20, bob: -1.6, R: [20, 54, 34], L: [-16, 40, 8], aR: [56, 40, 72], aL: [-50, 50, 36], hl: [-1, 0] })],
      [3, K({ y: 2, hy: -10, ht: 16, p: 20, r: -30, tw: -22, bob: -2.0, R: [16, 62, 40], L: [-18, 44, 6], aR: [64, 36, 78], aL: [-58, 48, 34] })],
      [5, K({ y: 40, hy: 56, ht: 14, p: 24, r: 14, tw: 10, bob: -1.4, R: [-20, 46, 26], L: [40, 70, 16], aR: [-20, 50, 40], aL: [56, 46, 62], hl: [1, 0] })],
      [6, K({ y: 40, hy: 56, ht: 10, p: 30, r: 10, bob: -0.4, R: [58, 86, 8], L: [-40, 34, 10], aR: [-52, 80, 24], aL: [64, 80, 26] })],
      [7, K({ y: 32, hy: 50, ht: 6, p: 28, r: 5, bob: 0.8, fm: 'confident', R: [46, 40, 8], L: [-48, 64, 8], aR: [-58, 82, 20], aL: [62, 84, 20] })],
    ], false),
    // right round it, left round it, never breaking stride, and away off the outside
    drib_double_stepover_run: F(12, [
      [0, K({ y: 22, ht: 16, p: 18, bob: 0.2, R: [26, 50, 6], L: [-22, 40, 8], aR: [-24, 56, 36], aL: [32, 56, 38] })],
      [2, K({ y: 22, ht: 18, p: 18, r: -8, bob: -0.6, R: [58, 40, 4, 100], L: [-8, 40, 10], aR: [-44, 40, 60], aL: [52, 40, 60], hl: [1, 0] })],
      [3, K({ y: 20, ht: 18, p: 18, r: -14, bob: -0.8, R: [44, 26, 46, 100], L: [-4, 46, 10], aR: [-20, 34, 76], aL: [40, 40, 64] })],
      [5, K({ y: 22, ht: 18, p: 18, r: 0, bob: -0.6, R: [-6, 38, 14], L: [20, 62, 8], aR: [30, 46, 54], aL: [-20, 48, 50], hl: [0, 1] })],
      [7, K({ y: 24, ht: 18, p: 18, r: 8, bob: -0.6, R: [-10, 40, 10], L: [58, 38, 4, 100], aR: [54, 40, 60], aL: [-44, 42, 58], hl: [-1, 0] })],
      [8, K({ y: 26, ht: 18, p: 18, r: 14, bob: -0.8, R: [-4, 46, 10], L: [44, 26, 46, 100], aR: [42, 38, 66], aL: [-22, 36, 74] })],
      [10, K({ y: 24, ht: 10, p: 26, r: 4, bob: -0.2, R: [54, 80, 10], L: [-32, 36, 12], aR: [-48, 78, 24], aL: [56, 78, 26] })],
      [11, K({ y: 20, ht: 6, p: 26, bob: 0.8, fm: 'confident', R: [40, 32, 8], L: [-46, 72, 8], aR: [-52, 80, 20], aL: [54, 82, 20] })],
    ], false),
    // the roulette: the sole stops it, he spins over it through his back and the other sole takes it on
    drib_marseille_drag: W(F(12, [
      [0, K({ y: 165, hy: 170, ht: 12, p: 10, bob: -0.4, R: [30, 56, 10, 140], L: [-10, 30, 12], aR: [-20, 40, 50], aL: [30, 40, 56] })],
      [2, K({ y: 190, hy: 180, ht: 14, p: 4, r: -6, bob: -0.6, R: [40, 72, 10, 150], L: [-4, 28, 14], aR: [50, 24, 80], aL: [40, 24, 84], hl: [-1, 0] })],
      [4, K({ y: 240, hy: 220, ht: 10, p: 4, r: 6, air: 1, R: [-8, 60, 14], L: [10, 30, 14], aR: [84, 14, 88], aL: [70, 16, 88], hl: [-1, 1] })],
      [6, K({ y: 300, hy: 290, ht: 12, p: 6, r: 6, bob: -0.6, R: [-6, 28, 14], L: [40, 74, 12, 150], aR: [70, 20, 84], aL: [60, 20, 86] })],
      [8, K({ y: 345, hy: 350, ht: 12, p: 12, bob: -0.8, R: [18, 46, 14], L: [-14, 70, 10, 146], aR: [20, 40, 66], aL: [48, 36, 66], hl: [1, 0] })],
      [10, K({ y: 378, hy: 400, ht: 8, p: 22, bob: 0, R: [-28, 38, 10], L: [50, 74, 8], aR: [52, 74, 26], aL: [-44, 72, 26] })],
      [11, K({ y: 380, hy: 404, ht: 6, p: 24, bob: 0.8, fm: 'confident', R: [-42, 62, 8], L: [54, 48, 8], aR: [58, 80, 20], aL: [-50, 78, 20] })],
    ], false)),
    // the scissor over it one way, then the outside of the same boot cuts it wide
    drib_scissors_cut_out: F(10, [
      [0, K({ y: 26, ht: 14, p: 14, bob: 0, R: [10, 50, 4], L: [-14, 36, 10], aR: [20, 50, 40], aL: [-10, 50, 40] })],
      [2, K({ y: 40, hy: 56, ht: 16, p: 10, r: 12, tw: 14, bob: -0.8, R: [52, 26, -30, 90], L: [-4, 36, 16], aR: [56, 30, 72], aL: [-30, 40, 56], hl: [1, 0] })],
      [4, K({ y: 34, hy: 50, ht: 16, p: 14, r: 6, bob: -1.6, R: [20, 56, -8], L: [-6, 58, 24], aR: [30, 40, 60], aL: [-4, 44, 52] })],
      [5, K({ y: 14, hy: 20, ht: 16, p: 14, r: -18, tw: -16, bob: -1.4, R: [38, 24, 42, 120], L: [0, 56, 12], aR: [-52, 30, 72], aL: [50, 34, 68], hl: [-1, 0] })],
      [7, K({ y: 8, hy: 16, ht: 10, p: 26, r: -12, bob: -0.4, R: [-28, 40, 22], L: [54, 78, 8], aR: [54, 72, 32], aL: [-48, 70, 28] })],
      [9, K({ y: 14, hy: 30, ht: 6, p: 26, r: -5, bob: 0.8, fm: 'confident', R: [56, 60, 8], L: [-46, 52, 8], aR: [-56, 80, 20], aL: [60, 82, 20] })],
    ], false),
    // the chop: a skip, the heel swings under him and knocks it across behind the standing leg
    drib_heel_chop_inside: F(8, [
      [0, K({ y: 20, ht: 12, p: 18, bob: 0.4, R: [40, 50, 8], L: [-32, 46, 8], aR: [-40, 66, 26], aL: [46, 66, 28] })],
      [2, K({ y: 28, ht: 16, p: 10, r: 6, air: 2, R: [30, 90, -10, 70], L: [26, 40, 16], aR: [50, 26, 78], aL: [40, 26, 80], hl: [0, 1] })],
      [3, K({ y: 40, hy: 60, ht: 18, p: 12, r: 14, tw: 14, air: 1, R: [-6, 96, -26, 60], L: [34, 36, 18], aR: [70, 18, 82], aL: [10, 26, 80], hl: [1, 0] })],
      [5, K({ y: 58, hy: 72, ht: 12, p: 20, r: 12, bob: -1.6, R: [-20, 56, 6], L: [30, 70, 18], aR: [40, 50, 50], aL: [-30, 50, 40], hl: [0, -1] })],
      [7, K({ y: 48, hy: 62, ht: 8, p: 24, r: 6, bob: 0.4, fm: 'confident', R: [54, 74, 8], L: [-36, 38, 8], aR: [-48, 78, 22], aL: [56, 80, 22] })],
    ], false),
    // one stepover, everything stops - the arms out, the man frozen - and then the first step is a sprint
    drib_stepover_freeze_burst: F(12, [
      [0, K({ y: 26, ht: 14, p: 12, bob: -0.2, R: [36, 46, 6, 100], L: [-10, 34, 10], aR: [-26, 50, 44], aL: [34, 50, 46] })],
      [2, K({ y: 24, ht: 16, p: 10, r: -10, bob: -0.8, R: [40, 22, 44, 100], L: [-4, 38, 12], aR: [-10, 30, 78], aL: [44, 34, 66], hl: [-1, 0] })],
      [4, K({ y: 28, hy: 30, ht: 6, p: 4, bob: -1.8, R: [14, 50, 22], L: [6, 48, 16], aR: [24, 26, 84], aL: [28, 26, 84], hl: [0, 1] })],
      [6, K({ y: 28, hy: 34, ht: 4, p: 8, bob: -2.2, tw: 4, R: [16, 56, 22], L: [4, 52, 16], aR: [16, 30, 80], aL: [34, 28, 80] })],
      [8, K({ y: 20, ht: 10, p: 36, bob: -2.4, R: [40, 96, 10], L: [-26, 50, 12], aR: [-60, 60, 30], aL: [60, 70, 34], hl: [-1, 0] })],
      [9, K({ y: 18, ht: 8, p: 40, bob: -0.8, fm: 'shout', R: [64, 88, 8], L: [-54, 30, 8], aR: [-70, 70, 22], aL: [76, 80, 24] })],
      [10, K({ y: 17, ht: 6, p: 40, bob: -1.8, fm: 'shout', R: [18, 60, 8], L: [16, 96, 8], aR: [0, 78, 22], aL: [8, 80, 22] })],
      [11, K({ y: 16, ht: 4, p: 36, bob: -0.6, fm: 'shout', R: [-46, 66, 8], L: [66, 70, 8], aR: [68, 84, 20], aL: [-62, 80, 20] })],
    ], false),
    // knocked long down the line and run: the hard outside push, then arms and knees going full
    drib_touchline_knock_run: F(10, [
      [0, K({ y: 16, ht: 12, p: 22, bob: 0.4, R: [-30, 80, 8], L: [30, 34, 8], aR: [46, 76, 22], aL: [-42, 74, 22] })],
      [2, K({ y: 14, ht: 14, p: 20, bob: -0.4, R: [46, 50, 12, 120], L: [-14, 26, 8], aR: [-28, 60, 40], aL: [44, 56, 44], hl: [-1, 0] })],
      [3, K({ y: 12, ht: 10, p: 24, bob: 0.4, R: [70, 14, 14, 118], L: [-40, 30, 8], aR: [-62, 40, 44], aL: [74, 40, 46] })],
      [5, K({ y: 12, ht: 0, p: 36, bob: 1.2, R: [20, 20, 6], L: [-34, 112, 8], aR: [-6, 86, 20], aL: [10, 88, 20], hl: [-1, 0] })],
      [7, K({ y: 12, ht: -2, p: 36, bob: -0.2, fm: 'shout', R: [-50, 40, 8], L: [66, 92, 8], aR: [78, 86, 18], aL: [-72, 82, 18] })],
      [9, K({ y: 12, ht: -2, p: 34, bob: 1.2, fm: 'shout', R: [-10, 118, 8], L: [14, 20, 6], aR: [8, 88, 18], aL: [-4, 88, 18], hl: [-1, 0] })],
    ], false),
    // trapped by the flag: low and wide, the back in the man, the sole rolling it round until he is out
    drib_corner_shield_turn: W(F(12, [
      [0, K({ y: 165, hy: 190, ht: 12, p: 18, bob: -2.2, R: [20, 64, 24, 150], L: [-12, 58, 26], aR: [-30, 40, 72], aL: [-20, 40, 70] })],
      [2, K({ y: 150, hy: 186, ht: 12, p: 22, r: -6, bob: -3.0, R: [16, 74, 30, 152], L: [-16, 64, 28], aR: [-56, 24, 82], aL: [20, 40, 66], hl: [1, 0] })],
      [5, K({ y: 118, hy: 90, ht: 14, p: 20, r: 6, bob: -2.8, R: [-2, 72, 30, 150], L: [6, 62, 24], aR: [-64, 20, 84], aL: [30, 40, 62] })],
      [8, K({ y: 70, hy: 50, ht: 12, p: 22, r: 8, bob: -2.0, R: [-20, 60, 20], L: [32, 72, 16], aR: [-50, 30, 78], aL: [50, 50, 46], hl: [-1, 0] })],
      [10, K({ y: 30, ht: 8, p: 30, bob: -0.8, R: [56, 86, 8], L: [-40, 36, 10], aR: [-56, 74, 26], aL: [62, 78, 24] })],
      [11, K({ y: 22, ht: 6, p: 28, bob: 0.6, fm: 'confident', R: [44, 38, 8], L: [-46, 66, 8], aR: [-54, 80, 20], aL: [58, 82, 20] })],
    ], false)),
    // in the box there is only room for a stab step: plant, chop, set again, upright all the way
    drib_box_short_cut: F(8, [
      [0, K({ y: 28, ht: 16, p: 6, bob: -1.0, R: [18, 48, 10], L: [-4, 36, 12], aR: [-10, 60, 36], aL: [20, 60, 38] })],
      [1, K({ y: 24, ht: 18, p: 2, r: -8, bob: -1.8, R: [30, 62, 14], L: [2, 50, 20], aR: [10, 56, 52], aL: [16, 56, 52], hl: [-1, 0] })],
      [3, K({ y: 52, hy: 60, ht: 18, p: 4, r: 10, tw: 10, bob: -1.8, R: [22, 38, -16, 60], L: [-4, 56, 18], aR: [34, 48, 62], aL: [-16, 52, 54], hl: [1, 0] })],
      [5, K({ y: 60, hy: 64, ht: 14, p: 8, r: 4, bob: -1.2, R: [-12, 44, 16], L: [18, 60, 14], aR: [4, 60, 44], aL: [22, 60, 44] })],
      [7, K({ y: 48, hy: 50, ht: 10, p: 12, bob: -0.4, fm: 'confident', R: [26, 48, 10], L: [-16, 36, 12], aR: [-20, 66, 30], aL: [26, 66, 32] })],
    ], false),
    // walking it in off the wing with his head up - two soft touches - then the touch that means it
    drib_inverted_slow_fast: F(12, [
      [0, K({ y: 40, hy: 74, ht: -4, p: 4, R: [22, 24, 8], L: [-16, 30, 8], aR: [-14, 40, 26], aL: [20, 40, 28] })],
      [2, K({ y: 42, hy: 80, ht: -2, p: 4, bob: -0.4, R: [6, 20, 8], L: [6, 56, 8], aR: [2, 40, 28], aL: [6, 40, 30] })],
      [4, K({ y: 42, hy: 60, ht: 8, p: 6, bob: -0.6, R: [-14, 34, 10], L: [28, 30, 20, 66], aR: [22, 40, 36], aL: [-16, 42, 34] })],
      [6, K({ y: 38, hy: 50, ht: 14, p: 14, r: -8, bob: -1.8, R: [18, 66, 12], L: [-4, 52, 14], aR: [-30, 50, 46], aL: [36, 50, 50], hl: [-1, 0] })],
      [8, K({ y: 48, hy: 58, ht: 12, p: 26, r: 8, bob: -1.0, R: [40, 30, 8, 70], L: [-34, 36, 14], aR: [-60, 56, 40], aL: [66, 60, 40], hl: [1, 0] })],
      [10, K({ y: 44, hy: 54, ht: 6, p: 33, dx: -0.4, r: 5, bob: -0.2, fm: 'shout', R: [-46, 34, 8], L: [66, 92, 8], aR: [74, 80, 22], aL: [-66, 78, 22] })],
      [11, K({ y: 38, hy: 50, ht: 4, p: 32, bob: 0.8, fm: 'shout', R: [-52, 72, 8], L: [56, 40, 8], aR: [64, 84, 20], aL: [-58, 80, 20] })],
    ], false),
    // the toe slid under it, popped up over the man, and he goes round the other side looking up at it
    drib_sombrero_pop: F(10, [
      [0, K({ y: 24, ht: 16, p: 12, R: [26, 50, 6, 130], L: [-12, 34, 10], aR: [20, 46, 48], aL: [-14, 48, 46] })],
      [2, K({ y: 24, ht: 18, p: 4, bob: -1.2, R: [30, 22, 4, 134], L: [0, 44, 12], aR: [-26, 34, 66], aL: [40, 34, 68], hl: [0, 1] })],
      [3, K({ y: 26, ht: -8, p: -12, bob: 0, R: [84, 34, 6, 80], L: [-8, 26, 12], aR: [40, 20, 84], aL: [70, 18, 82], hl: [0, -1] })],
      [5, K({ y: 44, hy: 50, ht: -20, p: 2, r: 8, bob: -0.6, R: [20, 40, 16], L: [-16, 32, 12], aR: [60, 30, 66], aL: [-10, 40, 60], hl: [1, 0] })],
      [7, K({ y: 56, hy: 60, ht: -18, p: 14, r: 8, bob: 0.4, R: [-34, 44, 10], L: [46, 60, 10], aR: [54, 60, 36], aL: [-46, 60, 34] })],
      [9, K({ y: 30, hy: 48, ht: -8, p: 22, bob: 0.4, fm: 'confident', R: [54, 70, 8], L: [-40, 40, 8], aR: [-50, 76, 22], aL: [56, 78, 22] })],
    ], false),
    // the rainbow: rolled up the back of one leg and flicked over his own head with the heel
    drib_rainbow_flick: F(10, [
      [0, K({ y: 20, ht: 18, p: 14, R: [-10, 40, 2], L: [16, 34, 4], aR: [30, 50, 40], aL: [-20, 50, 40] })],
      [2, K({ y: 18, ht: 20, p: 24, bob: -0.6, R: [-16, 62, -2], L: [2, 32, 4], aR: [44, 30, 64], aL: [38, 30, 68], hl: [0, 1] })],
      [4, K({ y: 18, ht: 10, p: 34, air: 2, R: [-48, 108, 2, 30], L: [-10, 24, 4], aR: [60, 16, 80], aL: [-50, 18, 80], hl: [1, 1] })],
      [5, K({ y: 18, ht: -4, p: 30, air: 3, R: [-60, 112, 4, 24], L: [10, 44, 6], aR: [40, 16, 86], aL: [-64, 16, 82] })],
      [7, K({ y: 20, ht: -20, p: 12, bob: -1.4, R: [-6, 70, 8], L: [28, 56, 10], aR: [20, 40, 62], aL: [30, 40, 62], hl: [0, -1] })],
      [9, K({ y: 20, ht: -10, p: 26, bob: 0.4, fm: 'joy', R: [56, 76, 8], L: [-42, 38, 8], aR: [-52, 78, 22], aL: [58, 80, 22] })],
    ], false),
    // squeezed: sunk right down, pivoted off the inside foot, the near arm holding the presser off
    drib_press_spin_out: W(F(10, [
      [0, K({ y: 165, hy: 150, ht: 14, p: 24, bob: -2.0, R: [26, 70, 14], L: [-10, 60, 16], aR: [20, 60, 46], aL: [-40, 44, 66] })],
      [2, K({ y: 205, hy: 178, ht: 16, p: 28, r: -10, bob: -3.0, R: [8, 74, 24, 60], L: [2, 70, 12], aR: [-50, 34, 70], aL: [50, 40, 60], hl: [-1, 0] })],
      [4, K({ y: 270, hy: 240, ht: 14, p: 26, r: -12, bob: -2.8, R: [30, 66, 30, 60], L: [-8, 66, 10], aR: [-64, 28, 78], aL: [30, 46, 60], hl: [-1, 0] })],
      [6, K({ y: 330, hy: 330, ht: 12, p: 30, r: -8, bob: -1.8, R: [54, 92, 12], L: [-32, 48, 12], aR: [-50, 50, 50], aL: [58, 60, 40] })],
      [8, K({ y: 376, hy: 392, ht: 6, p: 36, bob: 0, R: [-44, 34, 8], L: [62, 88, 8], aR: [68, 80, 22], aL: [-62, 78, 22] })],
      [9, K({ y: 380, hy: 400, ht: 4, p: 30, bob: 0.8, fm: 'confident', R: [-48, 74, 8], L: [54, 40, 8], aR: [60, 82, 20], aL: [-54, 80, 20] })],
    ], false)),
    // dead stop under the sole, the weight thrown back, the man slides past, and it is rolled on again
    drib_sole_stop_go: F(10, [
      [0, K({ y: 20, ht: 10, p: 14, bob: 0.4, R: [48, 40, 8], L: [-36, 46, 8], aR: [-40, 66, 26], aL: [46, 66, 28] })],
      [2, K({ y: 22, ht: 14, p: -14, bob: -1.4, R: [58, 58, 8, 150], L: [6, 46, 14], aR: [60, 26, 66], aL: [70, 24, 68], hl: [1, 0] })],
      [4, K({ y: 22, ht: 10, p: -8, bob: -2.0, R: [46, 66, 8, 152], L: [8, 58, 16], aR: [34, 34, 70], aL: [42, 34, 72] })],
      [6, K({ y: 20, ht: 16, p: 22, bob: -1.6, R: [10, 70, 8, 146], L: [-14, 50, 12], aR: [-44, 50, 40], aL: [44, 54, 42], hl: [-1, 0] })],
      [8, K({ y: 18, ht: 8, p: 36, bob: -0.4, R: [-46, 36, 8], L: [60, 92, 8], aR: [66, 78, 22], aL: [-62, 76, 22] })],
      [9, K({ y: 18, ht: 6, p: 32, bob: 0.8, fm: 'confident', R: [-40, 84, 8], L: [50, 34, 8], aR: [48, 82, 20], aL: [-44, 80, 20] })],
    ], false),
    // running the bend with it on the outside of the boot, leant right over, a touch every stride
    drib_outside_push_lean: F(10, [
      [0, K({ y: 18, ht: 12, p: 20, r: -14, bob: 0.4, R: [48, 34, 16, 120], L: [-34, 46, 4], aR: [-44, 62, 44], aL: [50, 72, 20] })],
      [2, K({ y: 20, ht: 14, p: 20, r: -20, bob: -0.6, R: [14, 34, 16], L: [-22, 98, 2], aR: [-6, 56, 60], aL: [10, 78, 18], hl: [1, 0] })],
      [4, K({ y: 22, ht: 12, p: 22, r: -20, bob: 0.2, R: [-32, 30, 12], L: [44, 86, 2], aR: [40, 54, 58], aL: [-42, 76, 16] })],
      [5, K({ y: 22, ht: 8, p: 22, r: -18, bob: 0.8, R: [-44, 60, 10], L: [52, 40, 2], aR: [52, 58, 50], aL: [-50, 76, 16], hl: [-1, 0] })],
      [7, K({ y: 20, ht: 14, p: 20, r: -20, bob: -0.6, R: [30, 92, 12], L: [2, 26, 4], aR: [6, 56, 58], aL: [2, 78, 18] })],
      [9, K({ y: 18, ht: 12, p: 20, r: -14, bob: 0.4, fm: 'confident', R: [56, 24, 18, 122], L: [-40, 38, 4], aR: [-52, 60, 44], aL: [56, 74, 20] })],
    ], false),
    // the cross that is a turn: the full swing, and at the last it is tucked behind the standing leg
    drib_cruyff_tuck_behind: F(10, [
      [0, K({ y: 26, ht: 12, p: 12, R: [-20, 60, 8], L: [18, 26, 8], aR: [34, 50, 40], aL: [-26, 54, 34] })],
      [2, K({ y: 24, ht: 12, p: 4, tw: 14, bob: -0.4, R: [-54, 104, 8], L: [10, 32, 10], aR: [-40, 24, 66], aL: [90, 18, 74], hl: [-1, 0] })],
      [4, K({ y: 34, hy: 40, ht: 18, p: 14, bob: -1.6, R: [40, 40, 0, 60], L: [2, 48, 14], aR: [10, 30, 74], aL: [54, 26, 76] })],
      [5, K({ y: 56, hy: 80, ht: 18, p: 20, r: 12, tw: 18, bob: -2.2, R: [-8, 58, -30, 50], L: [10, 58, 18], aR: [56, 26, 78], aL: [-24, 34, 66], hl: [1, 0] })],
      [7, K({ y: 100, hy: 140, ht: 12, p: 22, r: 8, bob: -1.4, R: [-26, 54, 10], L: [36, 66, 12], aR: [40, 50, 50], aL: [-44, 54, 40] })],
      [9, K({ y: 150, hy: 160, ht: 8, p: 24, bob: 0.2, fm: 'confident', R: [50, 70, 8], L: [-34, 38, 8], aR: [-44, 76, 22], aL: [52, 78, 22] })],
    ], false),
    // the brakes: the leg out long and stiff in front, sat right back on it, hooked inside and off again
    drib_cut_back_hard: F(10, [
      [0, K({ y: 18, ht: 8, p: 20, bob: 0.6, R: [-36, 60, 8], L: [48, 36, 8], aR: [46, 76, 22], aL: [-42, 74, 22] })],
      [2, K({ y: 18, ht: 12, p: -6, bob: -1.4, R: [18, 70, 10], L: [54, 14, 14, 70], aR: [30, 40, 60], aL: [-50, 36, 56], hl: [1, 0] })],
      [4, K({ y: 32, hy: 50, ht: 18, p: -2, r: 12, bob: -3.0, tw: 10, R: [42, 60, -6, 60], L: [38, 62, 24, 90], aR: [54, 30, 76], aL: [-40, 34, 70] })],
      [5, K({ y: 56, hy: 70, ht: 18, p: 10, r: 14, bob: -3.0, R: [14, 72, -14, 60], L: [16, 70, 26], aR: [40, 40, 72], aL: [-20, 44, 62], hl: [1, 0] })],
      [7, K({ y: 66, hy: 76, ht: 12, p: 30, r: 10, bob: -1.4, R: [-30, 48, 14], L: [48, 88, 10], aR: [56, 64, 36], aL: [-50, 62, 32], hl: [-1, 0] })],
      [9, K({ y: 54, hy: 66, ht: 6, p: 28, r: 5, bob: 0.6, fm: 'confident', R: [58, 74, 8], L: [-46, 44, 8], aR: [-56, 78, 22], aL: [62, 80, 22] })],
    ], false),

    // ================================================================ passing, set pieces
    // played without breaking his run: the leg just turns out as it comes through and lands as a stride
    pass_run_stride_side: F(10, [
      [0, K({ y: 20, ht: 8, p: 18, bob: 0.8, R: [-44, 78, 8], L: [44, 28, 8], aR: [48, 76, 22], aL: [-44, 74, 22] })],
      [2, K({ y: 22, ht: 14, p: 14, bob: -0.6, tw: 8, R: [-14, 92, 16], L: [14, 26, 8], aR: [16, 60, 34], aL: [-10, 60, 34] })],
      [3, K({ y: 24, ht: 14, p: 12, bob: -0.2, tw: -4, R: [34, 24, 26, 62], L: [-10, 20, 8], aR: [-30, 50, 44], aL: [42, 50, 46], sm: { leg: 'R', hip: -14, knee: 92 } })],
      [5, K({ y: 24, hy: 54, ht: 4, p: 16, bob: 0.8, R: [58, 24, 16, 80], L: [-42, 36, 8], aR: [-50, 60, 34], aL: [60, 62, 34], hl: [-1, 0] })],
      [7, K({ y: 22, hy: 50, ht: 2, p: 20, bob: -0.4, R: [12, 28, 8], L: [-26, 100, 8], aR: [-8, 76, 22], aL: [12, 78, 22] })],
      [9, K({ y: 20, ht: 4, p: 20, bob: 0.8, fm: 'confident', R: [-42, 40, 8], L: [58, 66, 8], aR: [54, 80, 20], aL: [-50, 78, 20] })],
    ], false),
    // round the corner first time: planted beside it, the heel stabs it back between the two of them
    pass_heel_flick_onetouch: F(8, [
      [0, K({ y: 22, ht: 12, p: 12, bob: -0.2, R: [36, 40, 8], L: [-16, 34, 8], aR: [-24, 56, 34], aL: [32, 56, 36] })],
      [2, K({ y: 24, hy: 20, ht: 18, p: 18, bob: -0.8, R: [48, 60, 4, 100], L: [4, 34, 10], aR: [-44, 40, 50], aL: [52, 40, 54], hl: [1, 0] })],
      [3, K({ y: 26, hy: -20, ht: 14, p: 26, bob: -0.8, R: [-30, 40, 2, 50], L: [8, 36, 10], aR: [66, 26, 60], aL: [-50, 28, 66], sm: { leg: 'R', hip: 48, knee: 60 } })],
      [4, K({ y: 26, hy: -30, ht: 10, p: 28, bob: -0.4, R: [-54, 56, 2, 40], L: [10, 34, 10], aR: [76, 22, 60], aL: [-60, 24, 66], hl: [-1, 0] })],
      [6, K({ y: 24, hy: 10, ht: 6, p: 18, bob: -0.2, R: [-26, 70, 6], L: [14, 30, 8], aR: [40, 50, 40], aL: [-30, 50, 40] })],
      [7, K({ y: 22, hy: 40, ht: 4, p: 18, bob: 0.4, fm: 'confident', R: [36, 60, 8], L: [-28, 34, 8], aR: [-32, 70, 26], aL: [40, 72, 26] })],
    ], false),
    // the outside of the boot, slid through the gap: the leg comes in across him and swings away again
    pass_outfront_slide_through: F(10, [
      [0, K({ y: 18, ht: 10, p: 16, bob: 0.4, R: [-34, 70, 4], L: [40, 26, 8], aR: [40, 70, 26], aL: [-36, 68, 24] })],
      [2, K({ y: 10, ht: 14, p: 10, r: 10, tw: 20, bob: -0.6, R: [-38, 92, -16], L: [10, 30, 12], aR: [-20, 34, 60], aL: [78, 24, 64], hl: [1, 0] })],
      [4, K({ y: 14, ht: 14, p: 12, r: -4, tw: -2, bob: -0.6, R: [34, 16, -8, 140], L: [-2, 32, 12], aR: [-34, 24, 70], aL: [66, 26, 68], sm: { leg: 'R', hip: -38, knee: 92 } })],
      [5, K({ y: 20, ht: 8, p: 8, r: -14, tw: -20, bob: 0, R: [66, 10, 28, 134], L: [-14, 24, 8], aR: [40, 16, 84], aL: [6, 30, 66], hl: [-1, 0] })],
      [7, K({ y: 24, hy: 50, ht: 4, p: 12, r: -8, bob: -0.6, R: [38, 40, 18], L: [-22, 40, 8], aR: [28, 34, 62], aL: [-6, 44, 48] })],
      [9, K({ y: 22, hy: 48, ht: 4, p: 18, bob: 0.4, fm: 'confident', R: [-30, 40, 8], L: [44, 60, 8], aR: [42, 72, 24], aL: [-38, 70, 24] })],
    ], false),
    // on the half-volley and long: leaning back off it, caught as it comes up, the leg through to the sky
    pass_half_volley_long: F(10, [
      [0, K({ y: 22, ht: 4, p: 8, bob: -0.4, R: [-22, 56, 8], L: [26, 24, 8], aR: [34, 60, 34], aL: [-26, 56, 34], hl: [0, -1] })],
      [2, K({ y: 20, ht: 10, p: -4, r: -8, tw: 18, bob: -0.6, R: [-66, 98, 14], L: [10, 30, 8], aR: [-60, 16, 60], aL: [104, 12, 70], hl: [-1, 0] })],
      [4, K({ y: 24, ht: 14, p: -10, r: -10, tw: 0, bob: -0.4, fm: 'shout', R: [40, 8, 12, 118], L: [-4, 26, 8], aR: [-44, 18, 66], aL: [96, 12, 76], sm: { leg: 'R', hip: -66, knee: 98 } })],
      [5, K({ y: 28, ht: 0, p: -18, r: -8, tw: -16, air: 1, fm: 'shout', R: [104, 4, 12, 112], L: [-20, 20, 8], aR: [20, 16, 76], aL: [60, 14, 82], hl: [1, 1] })],
      [7, K({ y: 28, hy: 50, ht: -10, p: -10, r: -2, bob: -0.6, R: [66, 40, 14], L: [-10, 32, 10], aR: [50, 26, 62], aL: [14, 30, 62] })],
      [9, K({ y: 26, hy: 54, ht: -8, p: 6, bob: 0, R: [18, 34, 8], L: [-16, 26, 8], aR: [-6, 40, 40], aL: [14, 40, 42] })],
    ], false),
    // the dink over the top: a short stab right under it, the knee stops high, sat back on the heel
    pass_scoop_dink_over: F(8, [
      [0, K({ y: 26, ht: 14, p: 14, R: [-10, 50, 6], L: [20, 34, 8], aR: [28, 46, 40], aL: [-16, 46, 40] })],
      [2, K({ y: 26, ht: 18, p: 10, bob: -1.0, R: [-26, 82, 4], L: [8, 42, 12], aR: [-20, 36, 58], aL: [40, 34, 62] })],
      [3, K({ y: 26, ht: 18, p: -4, bob: -1.4, R: [34, 34, 4, 138], L: [8, 48, 12], aR: [20, 24, 76], aL: [36, 24, 78], sm: { leg: 'R', hip: -26, knee: 82 } })],
      [4, K({ y: 28, ht: 0, p: -14, bob: -1.0, R: [76, 72, 6, 90], L: [4, 40, 12], aR: [56, 16, 86], aL: [50, 16, 88], hl: [0, -1] })],
      [6, K({ y: 30, hy: 50, ht: -12, p: -4, bob: -0.4, R: [40, 66, 8], L: [-4, 28, 10], aR: [34, 28, 68], aL: [30, 28, 70] })],
      [7, K({ y: 30, hy: 54, ht: -8, p: 6, fm: 'confident', R: [14, 40, 8], L: [-10, 26, 8], aR: [14, 40, 44], aL: [16, 40, 46] })],
    ], false),
    // the eyes and the shoulders one way, the ball slid the other, and he keeps looking the wrong way
    pass_no_look_slip: F(8, [
      [0, K({ y: 30, hy: 10, ht: 0, p: 8, R: [-14, 50, 10], L: [18, 26, 8], aR: [20, 50, 36], aL: [-16, 50, 34] })],
      [2, K({ y: 26, hy: -44, ht: -2, p: 6, tw: 14, bob: -0.4, R: [-34, 82, 18], L: [8, 28, 10], aR: [-30, 40, 48], aL: [50, 40, 48], hl: [-1, 0] })],
      [3, K({ y: 30, hy: -58, ht: -4, p: 4, tw: -4, bob: -0.6, R: [34, 20, 30, 58], L: [0, 32, 12], aR: [-6, 34, 62], aL: [36, 36, 56], sm: { leg: 'R', hip: -34, knee: 82 } })],
      [5, K({ y: 32, hy: -60, ht: -6, p: 4, tw: -12, bob: -0.2, fm: 'confident', R: [44, 30, 24], L: [-6, 26, 10], aR: [24, 34, 56], aL: [8, 40, 46] })],
      [7, K({ y: 28, hy: -30, ht: -2, p: 12, bob: 0.2, fm: 'confident', R: [-20, 36, 8], L: [30, 46, 8], aR: [28, 62, 28], aL: [-22, 62, 28] })],
    ], false),
    // about to run out: he goes to ground alongside it and hooks it back across as he slides
    pass_slide_cross_byline: F(12, [
      [0, K({ y: 16, ht: 6, p: 28, bob: 0.6, R: [-44, 60, 8], L: [56, 56, 8], aR: [56, 78, 22], aL: [-50, 76, 22] })],
      [2, K({ y: 18, ht: 12, p: 6, bob: -3.0, tw: 14, R: [-30, 84, 16], L: [48, 90, 8], aR: [-40, 40, 50], aL: [70, 30, 60], hl: [1, 0] })],
      [4, K({ y: 26, ht: 14, p: -24, r: 14, bob: -4.6, tw: 4, fm: 'shout', R: [40, 26, 26, 80], L: [34, 112, 10], aR: [-70, 16, 50], aL: [84, 18, 64], sm: { leg: 'R', hip: -30, knee: 84 } })],
      [5, K({ y: 34, hy: 60, ht: 12, p: -30, r: 16, bob: -5.0, tw: -10, fm: 'shout', R: [92, 4, 20, 84], L: [28, 116, 10], aR: [-78, 14, 46], aL: [70, 20, 68] })],
      [7, K({ y: 40, hy: 70, ht: 6, p: -34, r: 10, bob: -5.2, R: [80, 24, 18], L: [32, 112, 12], aR: [-74, 20, 40], aL: [30, 40, 56], hl: [-1, 0] })],
      [9, K({ y: 40, hy: 70, ht: 0, p: -14, r: 4, bob: -4.6, R: [58, 88, 14], L: [24, 116, 12], aR: [-50, 24, 40], aL: [30, 50, 44] })],
      [11, K({ y: 36, hy: 66, ht: 4, p: 20, bob: -2.6, R: [56, 96, 12], L: [-16, 84, 12], aR: [40, 40, 40], aL: [10, 50, 40] })],
    ], false),
    // the early one, bent in behind them: open-bodied on the run, wrapped right round it, spun off the plant
    pass_early_curl_cross: F(10, [
      [0, K({ y: 14, hy: 50, ht: 2, p: 18, bob: 0.6, R: [-46, 70, 12], L: [48, 30, 8], aR: [50, 70, 30], aL: [-46, 66, 30] })],
      [2, K({ y: 6, hy: 50, ht: 10, p: 4, r: -16, tw: 24, bob: -0.6, R: [-60, 90, 34], L: [16, 28, 4], aR: [-50, 20, 70], aL: [110, 10, 80], hl: [-1, 0] })],
      [4, K({ y: 26, hy: 56, ht: 12, p: 6, r: -20, tw: 2, bob: -0.6, fm: 'shout', R: [36, 14, 38, 70], L: [-2, 28, 0], aR: [-56, 16, 72], aL: [98, 12, 84], sm: { leg: 'R', hip: -60, knee: 90 } })],
      [5, K({ y: 44, hy: 66, ht: 4, p: 4, r: -14, tw: -20, bob: 0.4, fm: 'shout', R: [76, 14, 4, 80], L: [-18, 22, 4], aR: [-60, 18, 66], aL: [54, 20, 82], hl: [1, 0] })],
      [7, K({ y: 58, hy: 74, ht: -4, p: 10, r: -4, bob: -1.0, R: [30, 50, -8], L: [-20, 44, 10], aR: [-20, 40, 50], aL: [10, 40, 56] })],
      [9, K({ y: 46, hy: 74, ht: -4, p: 14, bob: 0, R: [-16, 36, 8], L: [28, 40, 8], aR: [24, 56, 30], aL: [-16, 56, 32] })],
    ], false),
    // the soft one into the box: upright, clipped under it, the knee drawn up and the arms held out over it
    pass_box_lob_float: F(8, [
      [0, K({ y: 34, hy: 60, ht: -2, p: 6, R: [-14, 44, 8], L: [18, 22, 8], aR: [22, 40, 38], aL: [-12, 40, 38] })],
      [2, K({ y: 32, hy: 56, ht: 10, p: 4, tw: 12, bob: -0.4, R: [-44, 74, 12], L: [10, 26, 10], aR: [-38, 26, 52], aL: [62, 22, 60] })],
      [3, K({ y: 34, hy: 56, ht: 12, p: -4, tw: 2, bob: -0.4, R: [30, 18, 16, 124], L: [2, 26, 10], aR: [-20, 24, 64], aL: [58, 20, 70], sm: { leg: 'R', hip: -44, knee: 74 } })],
      [5, K({ y: 38, hy: 60, ht: -14, p: -10, tw: -8, bob: 0.2, R: [64, 48, 14, 100], L: [-6, 16, 10], aR: [36, 20, 76], aL: [44, 20, 78], hl: [0, -1] })],
      [7, K({ y: 38, hy: 62, ht: -14, p: 0, fm: 'confident', R: [22, 34, 10], L: [-10, 20, 10], aR: [18, 34, 52], aL: [22, 34, 54] })],
    ], false),
    // nobody near him: a couple of inches of backlift, pushed off the inside, hardly moving
    pass_push_short_set: F(8, [
      [0, K({ y: 44, hy: 64, ht: 2, p: 4, R: [-6, 26, 12], L: [10, 20, 12], aR: [6, 40, 30], aL: [4, 40, 32] })],
      [2, K({ y: 44, hy: 54, ht: 12, p: 8, bob: -0.4, tw: 6, R: [-22, 46, 24], L: [6, 26, 12], aR: [-14, 40, 38], aL: [26, 40, 40] })],
      [3, K({ y: 46, hy: 56, ht: 14, p: 8, bob: -0.6, tw: -2, R: [20, 14, 32, 60], L: [2, 28, 12], aR: [2, 38, 44], aL: [20, 38, 46], sm: { leg: 'R', hip: -22, knee: 46 } })],
      [5, K({ y: 46, hy: 66, ht: 4, p: 6, bob: -0.2, tw: -8, R: [34, 16, 24, 70], L: [-4, 22, 12], aR: [18, 38, 42], aL: [6, 40, 40] })],
      [7, K({ y: 44, hy: 70, ht: -2, p: 6, fm: 'confident', R: [6, 26, 12], L: [-8, 22, 12], aR: [4, 42, 32], aL: [10, 42, 34] })],
    ], false),
    // drilled along the grass: the knee well over it, the laces, the body following it through on one leg
    pass_instep_zip_line: F(10, [
      [0, K({ y: 18, ht: 10, p: 18, bob: 0.4, R: [-36, 80, 6], L: [42, 24, 8], aR: [44, 70, 24], aL: [-40, 68, 24] })],
      [2, K({ y: 18, ht: 16, p: 18, tw: 16, bob: -1.0, R: [-52, 110, 6], L: [12, 38, 6], aR: [-46, 28, 42], aL: [86, 20, 50], hl: [-1, 0] })],
      [4, K({ y: 18, ht: 20, p: 26, tw: -4, bob: -1.4, R: [26, 10, 4, 126], L: [0, 42, 6], aR: [-60, 20, 40], aL: [70, 24, 48], sm: { leg: 'R', hip: -52, knee: 110 } })],
      [5, K({ y: 18, ht: 14, p: 32, tw: -14, bob: -0.8, R: [48, 6, 2, 120], L: [-14, 34, 6], aR: [-70, 20, 40], aL: [36, 40, 40], hl: [1, 0] })],
      [7, K({ y: 20, ht: 6, p: 28, bob: 0.6, R: [40, 40, 6], L: [-38, 50, 6], aR: [-50, 50, 30], aL: [40, 60, 30] })],
      [9, K({ y: 20, ht: 4, p: 20, bob: -0.4, R: [6, 32, 8], L: [-14, 74, 8], aR: [-12, 70, 24], aL: [14, 72, 24] })],
    ], false),
    // quickly taken: one step onto the line and it is gone, the arms snapping down after it
    throw_in_quick_release: F(8, [
      [0, K({ y: 26, hy: 50, ht: 2, p: 8, R: [-16, 34, 8], L: [22, 26, 8], aR: [70, 100, 24], aL: [66, 102, 24] })],
      [2, K({ y: 26, hy: 50, ht: -8, p: -14, dx: -0.8, R: [-26, 30, 8], L: [30, 20, 8], aR: [160, 70, 50], aL: [156, 74, 50], hl: [-1, 0] })],
      [4, K({ y: 24, hy: 48, ht: 0, p: 12, dx: 0.6, fm: 'shout', R: [-32, 26, 8], L: [28, 34, 8], aR: [138, 8, 26], aL: [132, 10, 26] })],
      [5, K({ y: 24, hy: 48, ht: 4, p: 28, dx: 1.2, fm: 'shout', R: [-28, 34, 8], L: [24, 40, 8], aR: [84, 10, 18], aL: [78, 12, 18], hl: [1, 0] })],
      [7, K({ y: 28, hy: 54, ht: 2, p: 14, R: [20, 40, 8], L: [-12, 28, 8], aR: [26, 46, 24], aL: [22, 46, 24] })],
    ], false),
    // the long one: two steps in, bent back like a bow over the line, whipped, the back toe dragging
    throw_in_runup_hurl: F(12, [
      [0, K({ y: 20, ht: 0, p: 10, bob: 0.4, R: [40, 40, 8], L: [-34, 50, 8], aR: [120, 90, 40], aL: [116, 92, 40] })],
      [2, K({ y: 20, ht: -4, p: 2, bob: -0.4, R: [-24, 40, 8], L: [40, 44, 8], aR: [150, 86, 56], aL: [146, 88, 56] })],
      [4, K({ y: 20, ht: -18, p: -24, dx: 0.4, R: [30, 16, 10], L: [-34, 40, 10], aR: [186, 80, 76], aL: [182, 84, 76], hl: [-1, 1] })],
      [6, K({ y: 20, ht: -10, p: -4, dx: 0.2, fm: 'shout', R: [30, 26, 10], L: [-40, 20, 10], aR: [170, 20, 40], aL: [164, 22, 40], hl: [-1, 0] })],
      [7, K({ y: 20, ht: 4, p: 16, dx: 0.2, fm: 'shout', R: [36, 36, 10], L: [-44, 10, 8], aR: [116, 4, 20], aL: [110, 6, 20], hl: [1, 0] })],
      [9, K({ y: 22, ht: 8, p: 38, dx: 0.4, bob: -0.8, R: [40, 56, 10], L: [-50, 20, 8], aR: [40, 16, 18], aL: [34, 18, 18] })],
      [11, K({ y: 24, ht: 2, p: 18, dx: 0.6, R: [18, 40, 8], L: [-14, 40, 8], aR: [10, 40, 24], aL: [6, 40, 24] })],
    ], false),
    // the corner: a last look, in off the angle, the plant leant away from it and the ball wrapped in
    corner_inswing_runup: F(12, [
      [0, K({ y: 10, hy: 40, ht: -4, p: 6, R: [18, 20, 8], L: [-16, 26, 8], aR: [-10, 30, 26], aL: [14, 30, 28] })],
      [2, K({ y: 8, hy: 30, ht: 4, p: 16, r: -6, bob: 0.4, R: [-32, 50, 8], L: [40, 40, 8], aR: [36, 64, 28], aL: [-34, 60, 28] })],
      [4, K({ y: 4, hy: 36, ht: 12, p: 4, r: -22, tw: 26, bob: -0.6, R: [-58, 104, 28], L: [22, 24, -4], aR: [-46, 20, 60], aL: [118, 10, 74], hl: [-1, 0] })],
      [6, K({ y: 26, hy: 48, ht: 14, p: -2, r: -28, tw: 4, bob: -0.6, fm: 'shout', R: [34, 12, 40, 96], L: [2, 28, -6], aR: [-40, 16, 66], aL: [106, 10, 78], sm: { leg: 'R', hip: -58, knee: 104 } })],
      [7, K({ y: 48, hy: 66, ht: 2, p: -12, r: -24, tw: -18, bob: 0.4, fm: 'shout', R: [100, 4, -6, 100], L: [-14, 14, -4], aR: [-20, 20, 84], aL: [66, 16, 84], hl: [1, 0] })],
      [9, K({ y: 70, hy: 84, ht: -8, p: -2, r: -14, bob: 0, R: [60, 50, -14], L: [-10, 26, 10], aR: [10, 24, 76], aL: [30, 24, 70] })],
      [11, K({ y: 78, hy: 92, ht: -10, p: 6, bob: -0.6, R: [18, 34, 14], L: [-6, 30, 16], aR: [16, 50, 50], aL: [22, 50, 48] })],
    ], false),
    // over the wall: three short steps, the hip opened, up and round it with a high finish
    fk_curl_strike_runup: F(12, [
      [0, K({ y: 18, hy: 34, ht: 2, p: 12, bob: 0.2, R: [26, 34, 8], L: [-22, 40, 8], aR: [-24, 56, 28], aL: [28, 56, 30] })],
      [2, K({ y: 14, hy: 34, ht: 8, p: 16, r: -4, bob: 0, R: [-30, 64, 8], L: [38, 34, 8], aR: [42, 56, 34], aL: [-36, 54, 34] })],
      [4, K({ y: 12, hy: 36, ht: 14, p: 8, r: -14, tw: 18, bob: -1.0, R: [-50, 116, 16], L: [18, 34, 2], aR: [-62, 18, 48], aL: [100, 18, 60], hl: [-1, 0] })],
      [6, K({ y: 26, hy: 44, ht: 18, p: 10, r: -18, tw: 0, bob: -1.0, R: [30, 20, 24, 74], L: [2, 36, 0], aR: [-54, 18, 54], aL: [84, 18, 68], sm: { leg: 'R', hip: -50, knee: 116 } })],
      [7, K({ y: 36, hy: 50, ht: 0, p: 0, r: -10, tw: -22, bob: 0.4, fm: 'shout', R: [98, 26, -6, 80], L: [-16, 18, 2], aR: [-70, 18, 50], aL: [30, 24, 78], hl: [1, 0] })],
      [9, K({ y: 38, hy: 56, ht: -12, p: 4, bob: -0.6, R: [44, 60, 0], L: [-10, 32, 8], aR: [-30, 34, 44], aL: [22, 34, 56] })],
      [11, K({ y: 36, hy: 56, ht: -14, p: 6, R: [14, 30, 10], L: [-10, 24, 10], aR: [-6, 40, 34], aL: [14, 40, 36] })],
    ], false),

    // ================================================================ shooting
    // the rabona: the kicking leg wrapped behind the standing one, whipped across, the arms holding him up
    shot_rabona_strike: F(10, [
      [0, K({ y: 14, ht: 12, p: 12, bob: 0, R: [-26, 60, 8], L: [34, 28, 8], aR: [40, 60, 30], aL: [-34, 58, 30] })],
      [2, K({ y: 6, hy: 30, ht: 16, p: 6, r: 14, tw: -14, bob: -1.0, R: [-50, 80, 22], L: [18, 36, 12], aR: [70, 20, 80], aL: [-60, 20, 70], hl: [1, 0] })],
      [4, K({ y: 10, hy: 34, ht: 18, p: 14, r: 22, tw: 10, bob: -1.4, fm: 'shout', R: [-14, 14, -40, 110], L: [24, 44, 14], aR: [96, 10, 84], aL: [-70, 14, 70], sm: { leg: 'R', hip: -50, knee: 80 } })],
      [5, K({ y: 16, hy: 40, ht: 8, p: 8, r: 24, tw: 22, bob: -0.6, fm: 'shout', R: [18, 10, -46, 110], L: [16, 34, 18], aR: [110, 10, 80], aL: [-50, 16, 80], hl: [-1, 0] })],
      [7, K({ y: 26, hy: 50, ht: 2, p: 8, r: 8, bob: -0.6, R: [22, 40, -16], L: [-6, 36, 18], aR: [50, 30, 62], aL: [10, 34, 60] })],
      [9, K({ y: 26, hy: 52, ht: 2, p: 10, fm: 'confident', R: [16, 32, 8], L: [-12, 28, 8], aR: [16, 46, 36], aL: [-8, 46, 36] })],
    ], false),
    // the outside of the boot at full power: the plant wide, the whip straight through, the leg flung out
    shot_outfront_power: F(10, [
      [0, K({ y: 14, ht: 8, p: 18, bob: 0.6, R: [-40, 76, 4], L: [44, 22, 12], aR: [46, 74, 24], aL: [-42, 70, 24] })],
      [2, K({ y: 6, ht: 12, p: 6, r: 8, tw: 26, bob: -0.6, R: [-74, 116, -12], L: [14, 34, 16], aR: [-60, 14, 52], aL: [116, 10, 66], hl: [1, 0] })],
      [4, K({ y: 14, ht: 14, p: 8, r: 0, tw: 2, bob: -0.6, fm: 'shout', R: [36, 8, -14, 150], L: [-2, 34, 16], aR: [-30, 14, 74], aL: [98, 12, 72], sm: { leg: 'R', hip: -74, knee: 116 } })],
      [5, K({ y: 24, ht: 4, p: -8, r: -16, tw: -28, air: 1, fm: 'shout', R: [96, 6, 34, 140], L: [-26, 24, 10], aR: [70, 10, 88], aL: [-20, 20, 66], hl: [-1, 0] })],
      [7, K({ y: 28, ht: 2, p: 4, r: -8, bob: -1.4, R: [50, 50, 22], L: [-10, 48, 12], aR: [46, 24, 70], aL: [-20, 30, 54] })],
      [9, K({ y: 26, ht: 2, p: 10, bob: -0.2, R: [14, 36, 10], L: [-14, 34, 10], aR: [18, 42, 40], aL: [-4, 42, 38] })],
    ], false),
    // the near post, high: no room for a swing, so the thigh does it - short, savage, falling away
    shot_near_post_smash: F(10, [
      [0, K({ y: 22, ht: 8, p: 18, bob: 0.2, R: [-20, 80, 8], L: [30, 36, 8], aR: [30, 80, 30], aL: [-26, 76, 28] })],
      [2, K({ y: 20, ht: 12, p: 14, tw: 18, bob: -1.4, R: [-34, 128, 8], L: [10, 46, 8], aR: [-50, 50, 50], aL: [80, 40, 56], hl: [-1, 0] })],
      [3, K({ y: 22, ht: 10, p: 2, tw: -2, bob: -1.0, fm: 'shout', R: [44, 12, 6, 116], L: [0, 40, 10], aR: [-54, 30, 56], aL: [66, 34, 62], sm: { leg: 'R', hip: -34, knee: 128 } })],
      [4, K({ y: 26, ht: 0, p: -16, r: -10, tw: -18, air: 1, fm: 'shout', R: [122, 6, 6, 110], L: [-10, 22, 10], aR: [10, 26, 78], aL: [20, 26, 78], hl: [1, 1] })],
      [6, K({ y: 32, ht: 2, p: -18, r: -14, bob: -1.8, R: [84, 56, 12], L: [10, 54, 14], aR: [-50, 26, 60], aL: [60, 24, 74] })],
      [8, K({ y: 34, ht: 2, p: 2, r: -4, bob: -1.6, R: [34, 62, 14], L: [0, 46, 14], aR: [-20, 34, 48], aL: [30, 34, 56] })],
      [9, K({ y: 32, ht: 0, p: 8, bob: -0.6, R: [14, 40, 12], L: [-8, 34, 12], aR: [0, 44, 38], aL: [18, 44, 40] })],
    ], false),
    // opened right up and passed low into the far side: the hip turns out, the ball never leaves the grass
    shot_far_post_low_inside: F(10, [
      [0, K({ y: 16, ht: 10, p: 16, bob: 0.4, R: [-34, 66, 14], L: [40, 30, 6], aR: [44, 66, 28], aL: [-38, 62, 28] })],
      [2, K({ y: 22, hy: 40, ht: 16, p: 14, r: -8, tw: 10, bob: -1.0, R: [-46, 78, 40], L: [14, 38, 4], aR: [-30, 30, 64], aL: [72, 24, 66] })],
      [4, K({ y: 40, hy: 48, ht: 18, p: 18, r: -10, tw: 0, bob: -1.6, R: [28, 12, 46, 50], L: [2, 48, 4], aR: [-46, 24, 64], aL: [60, 24, 74], sm: { leg: 'R', hip: -46, knee: 78 } })],
      [5, K({ y: 52, hy: 54, ht: 14, p: 18, r: -6, tw: -14, bob: -1.4, R: [58, 8, 30, 60], L: [-8, 44, 6], aR: [-58, 24, 56], aL: [34, 28, 78], hl: [1, 0] })],
      [7, K({ y: 52, hy: 60, ht: 4, p: 14, bob: -0.6, R: [40, 30, 14], L: [-18, 38, 10], aR: [-30, 36, 46], aL: [26, 38, 56] })],
      [9, K({ y: 44, hy: 60, ht: 0, p: 12, bob: 0, R: [-10, 32, 10], L: [20, 34, 10], aR: [14, 50, 32], aL: [-8, 50, 34] })],
    ], false),
    // thrown at it sideways: laid out along the turf, the leg swept round level, landing on the hip
    shot_diving_volley: F(12, [
      [0, K({ y: 20, ht: 0, p: 22, bob: -1.0, R: [-24, 70, 10], L: [36, 60, 8], aR: [40, 60, 34], aL: [-30, 60, 32] })],
      [2, K({ y: 24, ht: -6, p: -22, r: -28, tw: 16, air: 2, R: [-20, 96, 34], L: [40, 60, 6], aR: [-40, 20, 66], aL: [100, 14, 76], hl: [1, 0] })],
      [4, K({ y: 28, ht: -8, p: -46, r: -34, tw: 4, air: 4, ha: -20, fm: 'shout', R: [76, 10, 40, 100], L: [24, 72, 6], aR: [-66, 14, 60], aL: [106, 10, 80], sm: { leg: 'R', hip: -20, knee: 96 } })],
      [5, K({ y: 32, ht: -4, p: -56, r: -30, tw: -10, air: 4, ha: -24, fm: 'shout', R: [118, 6, 20, 104], L: [10, 70, 8], aR: [-78, 12, 50], aL: [80, 14, 84], hl: [-1, 0] })],
      [7, K({ y: 34, ht: 2, p: -58, r: -16, ha: -26, bob: -1.0, R: [104, 30, 14], L: [40, 80, 10], aR: [-88, 18, 36], aL: [30, 40, 60] })],
      [9, K({ y: 34, ht: 4, p: -34, bob: -4.0, ha: -14, R: [80, 70, 12], L: [46, 104, 12], aR: [-66, 20, 34], aL: [20, 50, 46], hl: [0, -1] })],
      [11, K({ y: 32, ht: 4, p: 14, bob: -3.4, R: [66, 108, 12], L: [-6, 104, 12], aR: [50, 30, 36], aL: [20, 50, 40] })],
    ], false),
    // from range as it sits up: over the top of it, everything through it, both feet leaving the grass
    shot_half_volley_cannon: F(12, [
      [0, K({ y: 18, ht: 4, p: 16, bob: 0.4, R: [30, 40, 8], L: [-28, 60, 8], aR: [-30, 70, 26], aL: [36, 70, 28] })],
      [2, K({ y: 16, ht: 8, p: 14, tw: 10, bob: 0.2, R: [-46, 70, 8], L: [50, 22, 8], aR: [30, 40, 40], aL: [20, 40, 46], hl: [-1, 0] })],
      [4, K({ y: 14, ht: 14, p: 10, r: -10, tw: 28, bob: -1.2, R: [-78, 124, 14], L: [14, 40, 4], aR: [-74, 10, 54], aL: [124, 8, 66], hl: [-1, 0] })],
      [6, K({ y: 20, ht: 20, p: 18, r: -12, tw: 2, bob: -1.2, fm: 'shout', R: [34, 6, 12, 126], L: [-4, 40, 4], aR: [-70, 12, 60], aL: [100, 10, 74], sm: { leg: 'R', hip: -78, knee: 124 } })],
      [7, K({ y: 28, ht: 8, p: 12, r: -8, tw: -24, air: 3, fm: 'shout', R: [92, 4, 6, 120], L: [-34, 50, 6], aR: [-84, 14, 52], aL: [16, 24, 80], hl: [1, 1] })],
      [9, K({ y: 30, ht: 4, p: 24, bob: -2.0, R: [46, 74, 8], L: [-20, 60, 8], aR: [-40, 40, 40], aL: [40, 40, 50], hl: [0, -1] })],
      [11, K({ y: 26, ht: 2, p: 18, bob: 0, R: [-20, 40, 8], L: [34, 48, 8], aR: [28, 60, 28], aL: [-24, 60, 28] })],
    ], false),
    // the overhead: both legs scissoring over him, struck past his own ear, down on his back and up to look
    shot_overhead_fall_back: F(12, [
      [0, K({ y: 160, hy: 146, ht: -14, p: -6, bob: -2.2, R: [26, 70, 10], L: [10, 56, 10], aR: [50, 40, 50], aL: [46, 40, 52] })],
      [2, K({ y: 160, hy: 148, ht: -16, p: -40, air: 5, ha: -16, R: [40, 80, 8], L: [120, 30, 10], aR: [70, 20, 76], aL: [80, 20, 76], hl: [1, 1] })],
      [4, K({ y: 160, hy: 148, ht: -12, p: -76, air: 8, ha: -30, fm: 'shout', R: [150, 20, 8, 120], L: [110, 70, 12], aR: [100, 14, 84], aL: [60, 18, 86], hl: [1, 1] })],
      [5, K({ y: 160, hy: 148, ht: -8, p: -92, air: 8, ha: -36, fm: 'shout', R: [186, 6, 8, 116], L: [60, 90, 12], aR: [60, 14, 88], aL: [40, 16, 88], sm: { leg: 'R', hip: 120, knee: 50 } })],
      [7, K({ y: 160, hy: 148, ht: 0, p: -90, air: 3, ha: -40, R: [140, 60, 10], L: [90, 80, 12], aR: [-86, 10, 46], aL: [-82, 12, 48], hl: [0, 1] })],
      [9, K({ y: 160, hy: 146, ht: 10, p: -70, bob: -2.4, ha: -20, fm: 'pain', R: [96, 80, 12], L: [70, 96, 12], aR: [-90, 16, 50], aL: [-88, 18, 52] })],
      [11, K({ y: 160, hy: 140, ht: 14, p: -40, bob: -3.4, ha: 4, R: [66, 96, 12], L: [48, 104, 14], aR: [-66, 24, 46], aL: [-62, 26, 48], hl: [0, 1] })],
    ], false),
    // rolled in while he looks at the stand: the head already turned away before the foot gets there
    shot_no_look_touch: F(8, [
      [0, K({ y: 28, hy: 40, ht: 4, p: 10, R: [-18, 56, 8], L: [24, 28, 8], aR: [28, 50, 34], aL: [-22, 50, 34] })],
      [2, K({ y: 34, hy: 118, ht: -8, p: -4, tw: 10, bob: -0.4, R: [-32, 76, 22], L: [10, 28, 10], aR: [-26, 30, 62], aL: [56, 26, 70], hl: [1, 0] })],
      [3, K({ y: 42, hy: 134, ht: -10, p: -10, tw: -2, bob: -0.4, fm: 'confident', R: [40, 10, 34, 56], L: [2, 28, 10], aR: [-10, 26, 80], aL: [44, 26, 80], sm: { leg: 'R', hip: -32, knee: 76 } })],
      [5, K({ y: 66, hy: 150, ht: -10, p: -8, r: 8, tw: -10, fm: 'confident', R: [30, 30, 34], L: [-6, 22, 14], aR: [70, 10, 88], aL: [60, 12, 84] })],
      [7, K({ y: 110, hy: 160, ht: -8, p: 6, r: 6, bob: 0.2, fm: 'joy', R: [-22, 40, 10], L: [32, 44, 10], aR: [90, 10, 86], aL: [70, 30, 70] })],
    ], false),
    // the keeper is out of it: he runs it over the line, one little touch, the arms already going up
    shot_empty_net_tap: F(10, [
      [0, K({ y: 20, ht: 8, p: 20, bob: 0.6, R: [-36, 64, 8], L: [44, 44, 8], aR: [44, 74, 24], aL: [-40, 72, 24] })],
      [2, K({ y: 20, ht: 14, p: 14, bob: -0.6, R: [-8, 74, 14], L: [12, 30, 8], aR: [14, 60, 36], aL: [-8, 60, 36] })],
      [3, K({ y: 22, ht: 14, p: 8, bob: -0.4, R: [30, 28, 20, 66], L: [-6, 24, 8], aR: [-24, 46, 48], aL: [36, 46, 50] })],
      [5, K({ y: 26, ht: -2, p: 6, bob: 0.4, fm: 'joy', R: [34, 40, 12], L: [-26, 34, 8], aR: [60, 40, 60], aL: [70, 40, 62], hl: [-1, 0] })],
      [7, K({ y: 34, hy: 60, ht: -10, p: 6, bob: -0.2, fm: 'joy', R: [-18, 40, 10], L: [30, 50, 10], aR: [128, 24, 56], aL: [120, 28, 58] })],
      [9, K({ y: 42, hy: 70, ht: -12, p: 4, bob: 0.6, fm: 'shout', R: [32, 48, 10], L: [-24, 42, 10], aR: [158, 14, 50], aL: [152, 16, 52], hl: [0, 1] })],
    ], false),
    // bodies everywhere: on one knee nearly, the leg jabbed through them at whatever comes loose
    shot_scramble_stab: F(8, [
      [0, K({ y: 26, ht: 16, p: 26, bob: -1.6, R: [10, 70, 12], L: [-6, 60, 16], aR: [30, 60, 60], aL: [20, 60, 60] })],
      [1, K({ y: 24, ht: 18, p: 30, r: 8, bob: -2.6, R: [-20, 96, 10], L: [20, 76, 16], aR: [-30, 40, 66], aL: [64, 36, 66], hl: [1, 0] })],
      [2, K({ y: 22, ht: 18, p: 20, r: 6, bob: -3.4, fm: 'shout', R: [68, 6, 8, 128], L: [-20, 90, 18], aR: [-54, 24, 60], aL: [70, 26, 72], sm: { leg: 'R', hip: 20, knee: 66 } })],
      [4, K({ y: 22, ht: 14, p: 26, r: 10, bob: -3.8, fm: 'shout', R: [60, 26, 12, 120], L: [-32, 96, 18], aR: [30, 24, 70], aL: [50, 30, 70] })],
      [6, K({ y: 26, ht: 8, p: 40, bob: -2.6, R: [30, 90, 14], L: [-14, 74, 14], aR: [70, 24, 40], aL: [60, 28, 42], hl: [-1, 1] })],
      [7, K({ y: 26, ht: 4, p: 26, bob: -1.2, R: [38, 70, 12], L: [-18, 50, 12], aR: [20, 60, 36], aL: [10, 60, 36] })],
    ], false),
    // his back to goal, the man on him: rolled round the standing foot and hit in the same movement
    shot_turn_and_hit: W(F(12, [
      [0, K({ y: 165, hy: 180, ht: 12, p: 18, bob: -1.8, R: [18, 56, 16], L: [-10, 50, 16], aR: [-30, 40, 66], aL: [24, 50, 50] })],
      [2, K({ y: 130, hy: 90, ht: 14, p: 14, r: 8, bob: -2.0, R: [-6, 66, 22, 60], L: [16, 54, 14], aR: [-56, 28, 74], aL: [50, 36, 66], hl: [1, 0] })],
      [4, K({ y: 72, hy: 50, ht: 14, p: 8, r: -8, tw: 20, bob: -1.2, R: [-52, 104, 22], L: [16, 40, 6], aR: [-70, 14, 66], aL: [100, 12, 76], hl: [1, 0] })],
      [6, K({ y: 34, hy: 44, ht: 14, p: 4, r: -14, tw: 0, bob: -1.0, fm: 'shout', R: [36, 12, 18, 112], L: [0, 36, 4], aR: [-60, 14, 70], aL: [88, 14, 78], sm: { leg: 'R', hip: -52, knee: 104 } })],
      [7, K({ y: 14, hy: 34, ht: 4, p: -4, r: -14, tw: -18, bob: 0, fm: 'shout', R: [88, 8, 10, 110], L: [-14, 26, 4], aR: [-40, 18, 74], aL: [40, 20, 84], hl: [-1, 0] })],
      [9, K({ y: 4, hy: 28, ht: 2, p: 10, r: -6, bob: -1.4, R: [34, 60, 12], L: [-8, 50, 10], aR: [-20, 34, 56], aL: [36, 34, 60] })],
      [11, K({ y: 14, hy: 38, ht: 0, p: 12, R: [12, 36, 10], L: [-12, 32, 10], aR: [4, 44, 38], aL: [16, 44, 40] })],
    ], false)),
    // the back-heel finish: run past it on purpose, the heel flicked back at it, looking over his shoulder
    shot_heel_flick_goal: F(10, [
      [0, K({ y: 18, ht: 14, p: 18, bob: 0.4, R: [44, 46, 8], L: [-34, 46, 8], aR: [-38, 66, 26], aL: [44, 66, 28] })],
      [2, K({ y: 20, hy: 10, ht: 18, p: 12, bob: -0.8, R: [60, 64, 2, 100], L: [-2, 36, 12], aR: [-50, 24, 64], aL: [70, 22, 68], hl: [1, 0] })],
      [4, K({ y: 14, hy: -40, ht: 12, p: 34, bob: -1.0, fm: 'shout', R: [-44, 30, -8, 44], L: [14, 44, 14], aR: [88, 14, 72], aL: [-76, 14, 72], sm: { leg: 'R', hip: 60, knee: 64 } })],
      [5, K({ y: 12, hy: -64, ht: 4, p: 40, air: 1, fm: 'shout', R: [-78, 40, -8, 30], L: [10, 30, 14], aR: [98, 12, 70], aL: [-84, 14, 68], hl: [-1, 0] })],
      [7, K({ y: 16, hy: -40, ht: 2, p: 22, bob: -1.0, R: [-30, 70, 6], L: [22, 50, 12], aR: [50, 40, 50], aL: [-40, 40, 50] })],
      [9, K({ y: 20, hy: 0, ht: -2, p: 14, bob: 0.2, fm: 'joy', R: [32, 48, 8], L: [-24, 36, 8], aR: [70, 60, 46], aL: [30, 60, 40] })],
    ], false),
    // knee-high and nobody expects him to: the whole man thrown at it, the forehead through it off the turf
    shot_diving_header_low: F(12, [
      [0, K({ y: 18, ht: 8, p: 34, bob: -1.6, R: [50, 90, 8], L: [-34, 40, 8], aR: [-50, 60, 30], aL: [54, 70, 30] })],
      [2, K({ y: 18, ht: 0, p: 66, air: 2, ha: 34, fm: 'shout', R: [-24, 30, 8], L: [-58, 14, 8], aR: [70, 30, 50], aL: [60, 32, 54], hl: [-1, 0] })],
      [4, K({ y: 18, ht: -10, p: 92, air: 3, ha: 30, af: 1, fm: 'shout', R: [-88, 6, 10], L: [-76, 24, 14], aR: [40, 40, 74], aL: [34, 42, 76], hl: [-1, 0] })],
      [5, K({ y: 18, ht: 14, p: 94, air: 3, ha: 56, af: 1, fm: 'shout', R: [-84, 24, 10], L: [-90, 36, 14], aR: [60, 30, 66], aL: [54, 32, 68], hl: [1, 0] })],
      [7, K({ y: 20, ht: 10, p: 90, ha: 46, af: 3, R: [-70, 60, 12], L: [-86, 80, 14], aR: [100, 40, 40], aL: [94, 44, 42], hl: [0, -1] })],
      [9, K({ y: 22, ht: -6, p: 80, ha: 24, af: 3, R: [-80, 86, 12], L: [-70, 30, 14], aR: [96, 24, 36], aL: [90, 26, 38] })],
      [11, K({ y: 24, ht: -8, p: 58, ha: 20, af: 2, bob: -2.0, fm: 'joy', R: [10, 116, 12], L: [-36, 86, 14], aR: [84, 10, 32], aL: [78, 12, 34] })],
    ], false),
    // in off anything: the chest and the shoulder driven at it on the line, tumbling in after it
    shot_bundle_chest_in: F(10, [
      [0, K({ y: 24, ht: 6, p: 20, bob: -0.4, R: [40, 60, 10], L: [-30, 50, 10], aR: [20, 70, 60], aL: [10, 70, 60] })],
      [2, K({ y: 28, ht: -10, p: -4, bob: -0.6, R: [22, 50, 14], L: [-28, 44, 12], aR: [-62, 20, 72], aL: [-56, 20, 76], hl: [-1, 0] })],
      [3, K({ y: 30, ht: 0, p: 26, r: 10, tw: 16, air: 1, fm: 'shout', R: [-10, 50, 14], L: [-34, 40, 12], aR: [-80, 20, 56], aL: [-70, 24, 60], hl: [1, 0] })],
      [5, K({ y: 28, ht: 6, p: 56, r: 8, ha: 26, bob: -1.0, fm: 'shout', R: [-20, 80, 16], L: [-50, 40, 12], aR: [70, 24, 60], aL: [80, 20, 56] })],
      [7, K({ y: 26, ht: 4, p: 70, ha: 30, bob: -3.4, af: 1, R: [-10, 108, 16], L: [-46, 70, 12], aR: [90, 16, 40], aL: [84, 18, 42], hl: [0, -1] })],
      [9, K({ y: 28, ht: -8, p: 40, bob: -4.0, fm: 'joy', R: [30, 116, 16], L: [-20, 100, 14], aR: [70, 40, 50], aL: [110, 40, 50] })],
    ], false),
    // the big one in the air: hung there, bent like a bow, and the neck and the whole trunk go through it
    shot_header_power_neck: F(12, [
      [0, K({ y: 26, ht: -4, p: 20, bob: -2.4, R: [46, 90, 10], L: [-10, 60, 10], aR: [-60, 30, 40], aL: [-56, 30, 42] })],
      [2, K({ y: 28, ht: -10, p: -4, air: 3, R: [60, 100, 12], L: [-24, 30, 10], aR: [90, 50, 50], aL: [84, 52, 52], hl: [0, 1] })],
      [4, K({ y: 28, ht: -20, p: -20, dx: 2, air: 7, ha: -20, R: [-30, 80, 14], L: [-44, 90, 12], aR: [70, 60, 70], aL: [66, 62, 72], hl: [-1, 1] })],
      [5, K({ y: 26, ht: 6, p: 8, dx: 0.6, air: 7, ha: 16, fm: 'shout', R: [10, 70, 12], L: [-10, 80, 12], aR: [-40, 50, 60], aL: [-36, 52, 62], hl: [1, 0] })],
      [6, K({ y: 26, ht: 14, p: 28, dx: -1, air: 6, ha: 38, fm: 'shout', R: [40, 60, 12], L: [20, 70, 12], aR: [-76, 24, 50], aL: [-72, 26, 52], hl: [1, 0] })],
      [8, K({ y: 26, ht: 10, p: 26, air: 2, R: [24, 34, 14], L: [4, 40, 14], aR: [-30, 30, 60], aL: [-20, 30, 62], hl: [0, 1] })],
      [10, K({ y: 28, ht: 4, p: 22, bob: -2.6, R: [30, 72, 16], L: [8, 66, 16], aR: [30, 40, 60], aL: [34, 40, 60], hl: [0, -1] })],
      [11, K({ y: 28, ht: 0, p: 12, bob: -0.8, R: [16, 40, 12], L: [-10, 36, 12], aR: [10, 46, 40], aL: [12, 46, 42] })],
    ], false),
    // hit in his stride: no plant to speak of, the shot is just the next step and he is still running
    shot_run_through_stride: F(10, [
      [0, K({ y: 16, ht: 6, p: 24, bob: 1.0, R: [-50, 94, 8], L: [54, 36, 8], aR: [54, 80, 22], aL: [-52, 78, 22] })],
      [2, K({ y: 16, ht: 12, p: 20, tw: 12, bob: -0.6, R: [-40, 122, 8], L: [20, 32, 6], aR: [-20, 50, 36], aL: [48, 46, 42], hl: [-1, 0] })],
      [3, K({ y: 16, ht: 14, p: 20, bob: -0.4, fm: 'shout', R: [36, 10, 6, 120], L: [-10, 26, 6], aR: [-56, 30, 40], aL: [70, 34, 48], sm: { leg: 'R', hip: -40, knee: 122 } })],
      [4, K({ y: 18, ht: 6, p: 18, tw: -12, bob: 0.8, fm: 'shout', R: [80, 14, 6, 112], L: [-44, 30, 6], aR: [-72, 40, 36], aL: [66, 50, 44], hl: [1, 0] })],
      [6, K({ y: 18, ht: 0, p: 24, bob: 1.0, R: [40, 40, 8], L: [-46, 78, 8], aR: [-40, 70, 26], aL: [44, 72, 28] })],
      [8, K({ y: 18, ht: -2, p: 22, bob: -0.6, R: [-6, 24, 8], L: [10, 110, 8], aR: [10, 80, 22], aL: [-6, 80, 22], hl: [-1, 0] })],
      [9, K({ y: 18, ht: -2, p: 20, bob: 0.4, R: [-34, 30, 8], L: [48, 90, 8], aR: [44, 80, 20], aL: [-42, 78, 20] })],
    ], false),
    // the panenka: the full run-up at it, and then the softest scoop there is, stood watching it drop
    pk_panenka_dink: F(12, [
      [0, K({ y: 16, ht: 8, p: 22, bob: 0.4, R: [44, 44, 8], L: [-36, 56, 8], aR: [-44, 70, 24], aL: [48, 72, 26] })],
      [2, K({ y: 16, ht: 10, p: 20, bob: 0.2, R: [-34, 80, 8], L: [46, 36, 8], aR: [46, 70, 26], aL: [-42, 68, 26] })],
      [4, K({ y: 18, ht: 16, p: 12, tw: 16, bob: -1.0, R: [-52, 108, 8], L: [14, 38, 8], aR: [-48, 24, 50], aL: [92, 16, 60], hl: [-1, 0] })],
      [6, K({ y: 22, ht: 18, p: -8, tw: 2, bob: -1.4, R: [22, 30, 4, 140], L: [10, 46, 10], aR: [16, 26, 74], aL: [40, 24, 76], sm: { leg: 'R', hip: -52, knee: 108 } })],
      [7, K({ y: 24, ht: 4, p: -16, bob: -0.8, R: [58, 58, 6, 100], L: [8, 36, 10], aR: [46, 18, 84], aL: [50, 18, 86], hl: [0, -1] })],
      [9, K({ y: 28, hy: 40, ht: -10, p: -6, fm: 'confident', R: [30, 50, 8], L: [-4, 22, 10], aR: [30, 24, 66], aL: [34, 24, 68] })],
      [11, K({ y: 34, hy: 50, ht: -12, p: 0, fm: 'confident', R: [6, 16, 12], L: [-6, 16, 12], aR: [70, 12, 80], aL: [66, 12, 82] })],
    ], false),
    // the penalty that means it: the stutter, the long last step, the laces and the momentum through it
    pk_power_runup: F(12, [
      [0, K({ y: 14, ht: 10, p: 26, bob: -0.4, R: [30, 70, 8], L: [-24, 44, 8], aR: [-34, 74, 26], aL: [40, 76, 28] })],
      [2, K({ y: 14, ht: 8, p: 24, bob: 0.8, R: [-46, 56, 8], L: [62, 44, 8], aR: [56, 74, 24], aL: [-52, 72, 24] })],
      [4, K({ y: 14, ht: 14, p: 14, r: -8, tw: 24, bob: -1.4, R: [-70, 128, 10], L: [20, 42, 4], aR: [-70, 14, 50], aL: [112, 12, 64], hl: [-1, 0] })],
      [6, K({ y: 18, ht: 20, p: 26, r: -10, tw: 0, bob: -1.6, fm: 'shout', R: [28, 6, 8, 128], L: [-4, 48, 4], aR: [-76, 14, 48], aL: [84, 16, 66], sm: { leg: 'R', hip: -70, knee: 128 } })],
      [7, K({ y: 22, ht: 10, p: 26, r: -6, tw: -20, air: 2, fm: 'shout', R: [76, 2, 4, 122], L: [-42, 44, 4], aR: [-88, 16, 40], aL: [24, 34, 68], hl: [1, 0] })],
      [9, K({ y: 22, ht: 4, p: 32, bob: -1.8, R: [40, 80, 8], L: [-36, 56, 8], aR: [-46, 50, 34], aL: [50, 50, 40] })],
      [11, K({ y: 22, ht: 0, p: 20, bob: 0.2, R: [-26, 40, 8], L: [42, 60, 8], aR: [38, 70, 26], aL: [-34, 68, 26] })],
    ], false),

    // ================================================================ defending
    // held up, not dived at: low, side-on, a sharp step across and set again, the hands feeling the space
    def_sidestep_delay_low: F(10, [
      [0, K({ y: 60, hy: 30, ht: 8, p: 24, bob: -2.0, R: [26, 66, 22], L: [10, 60, 22], aR: [40, 40, 60], aL: [30, 44, 60] })],
      [2, K({ y: 62, hy: 28, ht: 10, p: 24, r: -8, bob: -1.4, R: [20, 48, 44], L: [16, 70, 10], aR: [52, 26, 78], aL: [20, 50, 50], hl: [1, 0] })],
      [4, K({ y: 60, hy: 26, ht: 12, p: 26, r: 2, bob: -2.8, R: [24, 76, 30], L: [18, 70, 16], aR: [36, 40, 68], aL: [44, 36, 66] })],
      [6, K({ y: 58, hy: 26, ht: 10, p: 24, r: 8, bob: -1.4, R: [18, 70, 10], L: [18, 46, 42], aR: [20, 52, 48], aL: [54, 26, 76], hl: [-1, 0] })],
      [8, K({ y: 58, hy: 30, ht: 12, p: 28, bob: -3.0, R: [28, 78, 24], L: [14, 72, 26], aR: [46, 34, 66], aL: [36, 40, 64] })],
      [9, K({ y: 60, hy: 32, ht: 10, p: 25, bob: -2.4, R: [26, 70, 24], L: [10, 64, 24], aR: [42, 38, 62], aL: [32, 42, 62] })],
    ], false),
    // right up behind him: a forearm in the back, the feet chopping, looking round him for the ball
    def_back_check_hold: F(10, [
      [0, K({ y: 26, hy: 40, ht: 8, p: 20, bob: -1.0, R: [24, 56, 14], L: [-14, 46, 14], aR: [70, 70, 30], aL: [20, 60, 50] })],
      [2, K({ y: 24, hy: 64, ht: 8, p: 24, r: 8, bob: -1.8, R: [10, 50, 16], L: [16, 66, 14], aR: [86, 50, 24], aL: [-10, 50, 62], hl: [1, 0] })],
      [4, K({ y: 26, hy: 70, ht: 10, p: 26, r: 10, bob: -2.0, R: [28, 70, 14], L: [-4, 52, 18], aR: [90, 44, 22], aL: [-20, 44, 68] })],
      [6, K({ y: 28, hy: 8, ht: 8, p: 26, r: -8, bob: -1.8, R: [4, 50, 18], L: [22, 70, 14], aR: [80, 54, 26], aL: [40, 50, 60], hl: [-1, 0] })],
      [8, K({ y: 28, hy: 0, ht: 10, p: 26, r: -10, bob: -2.2, R: [22, 66, 16], L: [0, 56, 18], aR: [84, 48, 26], aL: [54, 36, 66] })],
      [9, K({ y: 26, hy: 30, ht: 8, p: 22, bob: -1.4, R: [26, 60, 14], L: [-10, 48, 16], aR: [74, 60, 30], aL: [30, 50, 56] })],
    ], false),
    // shoulder to shoulder and he wins it: dropped, driven up through the man, on over the ball
    def_shoulder_charge_win: F(8, [
      [0, K({ y: 24, ht: 6, p: 22, r: 6, bob: -0.6, R: [40, 66, 12], L: [-30, 46, 12], aR: [20, 80, 40], aL: [-30, 70, 24] })],
      [2, K({ y: 28, ht: 12, p: 26, r: 24, tw: 20, bob: -2.4, fm: 'shout', R: [26, 74, 26], L: [-22, 44, 10], aR: [30, 100, 40], aL: [-50, 50, 30], hl: [-1, 0] })],
      [3, K({ y: 32, ht: 10, p: 22, r: 32, tw: 28, dx: 1.4, bob: -1.2, fm: 'shout', R: [18, 48, 32], L: [-34, 24, 10], aR: [46, 96, 50], aL: [-64, 40, 34], hl: [1, 0] })],
      [5, K({ y: 28, ht: 8, p: 26, r: 14, tw: 8, bob: -0.6, R: [-26, 42, 16], L: [46, 74, 10], aR: [60, 60, 50], aL: [-46, 66, 24] })],
      [7, K({ y: 22, ht: 8, p: 24, bob: 0.4, fm: 'confident', R: [52, 72, 8], L: [-36, 40, 8], aR: [-44, 76, 22], aL: [52, 78, 24] })],
    ], false),
    // ... and he loses it: knocked off his line, the arms flung up, two stagger steps to stay on his feet
    def_shoulder_charge_lose: F(10, [
      [0, K({ y: 24, ht: 4, p: 20, r: 6, bob: 0, R: [36, 56, 10], L: [-28, 46, 10], aR: [30, 76, 36], aL: [-30, 70, 24] })],
      [2, K({ y: 20, ht: -8, p: 4, r: -26, tw: -18, dx: -1.4, bob: -0.6, fm: 'pain', R: [30, 30, 40], L: [-10, 50, -4], aR: [96, 14, 80], aL: [40, 30, 70], hl: [1, 1] })],
      [4, K({ y: 14, ht: -6, p: 0, r: -30, tw: -10, dx: -1.8, bob: -1.4, fm: 'pain', R: [10, 60, 34], L: [20, 40, -14], aR: [120, 10, 74], aL: [70, 20, 80], hl: [-1, 0] })],
      [6, K({ y: 20, ht: 6, p: 18, r: -16, bob: -2.0, dx: -0.8, R: [-14, 60, 26], L: [36, 66, 6], aR: [60, 24, 76], aL: [30, 30, 74] })],
      [8, K({ y: 24, ht: 6, p: 28, r: -6, bob: -1.0, R: [44, 74, 12], L: [-24, 50, 10], aR: [-20, 50, 50], aL: [46, 50, 50], hl: [-1, 0] })],
      [9, K({ y: 24, ht: 4, p: 24, bob: 0.2, fm: 'dejected', R: [30, 36, 8], L: [-32, 62, 8], aR: [-36, 70, 28], aL: [40, 72, 28] })],
    ], false),
    // gone past him: the hips swivel through his back, the arms throw him round and he is chasing
    def_beaten_chase_turn: W(F(10, [
      [0, K({ y: 165, hy: 150, ht: 8, p: 18, bob: -1.8, R: [20, 56, 22], L: [6, 54, 22], aR: [40, 40, 60], aL: [30, 40, 60] })],
      [2, K({ y: 182, hy: 230, ht: 2, p: 6, r: 14, tw: 18, bob: -2.2, fm: 'shout', R: [8, 60, 30], L: [-10, 48, 26], aR: [80, 30, 70], aL: [-60, 30, 60], hl: [1, 0] })],
      [4, K({ y: 236, hy: 300, ht: 4, p: 20, r: 16, tw: 20, bob: -2.4, R: [30, 80, 10], L: [-26, 44, 24], aR: [70, 60, 50], aL: [-70, 40, 40], hl: [1, 0] })],
      [6, K({ y: 316, hy: 350, ht: 4, p: 34, r: 8, bob: -1.6, R: [-40, 36, 12], L: [58, 96, 8], aR: [66, 74, 26], aL: [-66, 70, 26] })],
      [8, K({ y: 372, hy: 388, ht: 0, p: 40, bob: 0, fm: 'shout', R: [66, 88, 8], L: [-56, 34, 8], aR: [-74, 78, 20], aL: [78, 82, 22], hl: [-1, 0] })],
      [9, K({ y: 376, hy: 392, ht: 0, p: 36, bob: 0.8, fm: 'shout', R: [52, 38, 8], L: [-46, 84, 8], aR: [-62, 80, 20], aL: [66, 84, 20] })],
    ], false)),
    // the long one from behind the play: he goes early, flat along the grass, the toe hooked round the ball
    def_recovery_slide_long: F(12, [
      [0, K({ y: 16, ht: 0, p: 34, bob: 0.8, R: [-50, 60, 8], L: [62, 70, 8], aR: [64, 80, 22], aL: [-60, 78, 22] })],
      [2, K({ y: 18, ht: 8, p: 10, bob: -3.0, R: [60, 40, 8, 100], L: [-20, 100, 10], aR: [-60, 30, 40], aL: [70, 40, 44], hl: [1, 0] })],
      [4, K({ y: 20, ht: 14, p: -30, bob: -4.8, fm: 'shout', R: [88, 2, 6, 100], L: [40, 116, 14], aR: [-80, 14, 34], aL: [84, 20, 60], hl: [1, 1] })],
      [6, K({ y: 22, ht: 18, p: -44, r: 8, bob: -4.6, fm: 'shout', R: [90, 6, -6, 80], L: [44, 118, 16], aR: [-84, 16, 30], aL: [100, 14, 62] })],
      [8, K({ y: 26, ht: 14, p: -40, r: 10, bob: -4.8, R: [82, 28, 4], L: [48, 114, 16], aR: [-80, 20, 30], aL: [50, 40, 50], hl: [-1, 0] })],
      [10, K({ y: 28, ht: 8, p: -8, bob: -4.8, R: [56, 96, 12], L: [20, 120, 14], aR: [-40, 30, 36], aL: [40, 50, 40] })],
      [11, K({ y: 28, ht: 6, p: 24, bob: -3.2, R: [60, 104, 12], L: [-10, 96, 12], aR: [60, 30, 34], aL: [30, 50, 36] })],
    ], false),
    // stood in its way with his hands behind him: the chest square, a leg out, the face turned from it
    def_block_hands_behind: F(8, [
      [0, K({ y: 58, hy: 36, ht: 4, p: 12, bob: -1.0, R: [16, 40, 18], L: [-8, 36, 18], aR: [-30, 40, 6], aL: [-32, 40, 6] })],
      [2, K({ y: 66, hy: 40, ht: 10, p: 6, r: -8, bob: -1.8, R: [30, 34, 34], L: [-6, 52, 18], aR: [-46, 56, -8], aL: [-48, 56, -8], hl: [1, 0] })],
      [3, K({ y: 72, hy: 96, ht: 12, p: 0, r: -14, bob: -2.4, fm: 'pain', R: [30, 14, 48, 60], L: [-2, 70, 16], aR: [-52, 60, -12], aL: [-54, 60, -12], hl: [1, 0] })],
      [5, K({ y: 72, hy: 100, ht: 14, p: 6, r: -10, bob: -2.8, fm: 'pain', R: [24, 30, 44], L: [0, 78, 18], aR: [-48, 60, -10], aL: [-50, 60, -10], hl: [-1, 0] })],
      [7, K({ y: 60, hy: 40, ht: 4, p: 14, bob: -1.2, R: [20, 48, 20], L: [-8, 44, 18], aR: [-20, 46, 20], aL: [-16, 46, 22] })],
    ], false),
    // the whole body: up and spread across the line of it, both knees tucked, down in a heap
    def_block_full_body: F(10, [
      [0, K({ y: 40, hy: 30, ht: 6, p: 22, bob: -1.6, R: [30, 70, 14], L: [-10, 50, 14], aR: [30, 50, 50], aL: [20, 50, 50] })],
      [2, K({ y: 56, hy: 40, ht: 4, p: 8, r: 20, air: 3, fm: 'shout', R: [50, 80, 20], L: [10, 60, 30], aR: [100, 20, 80], aL: [-40, 30, 70], hl: [0, 1] })],
      [3, K({ y: 64, hy: 60, ht: 10, p: 2, r: 42, air: 4, ha: 6, fm: 'shout', R: [60, 90, 16], L: [30, 50, 40], aR: [130, 12, 80], aL: [-20, 30, 84], hl: [-1, 1] })],
      [5, K({ y: 66, hy: 64, ht: 10, p: 10, r: 58, air: 1, ha: 10, fm: 'pain', R: [50, 100, 12], L: [20, 40, 36], aR: [120, 20, 70], aL: [30, 40, 70], hl: [1, 0] })],
      [7, K({ y: 60, hy: 60, ht: 10, p: 40, r: 40, bob: -2.6, ha: 16, fm: 'pain', R: [60, 116, 12], L: [10, 100, 24], aR: [90, 40, 50], aL: [40, 60, 50] })],
      [9, K({ y: 44, hy: 40, ht: 6, p: 46, r: 8, bob: -3.4, R: [60, 112, 14], L: [-10, 96, 14], aR: [80, 24, 36], aL: [60, 40, 36] })],
    ], false),
    // reading the pass: one long lunge into the lane, the inside of the boot just gets there
    def_lane_stretch_cut: F(8, [
      [0, K({ y: 40, hy: 30, ht: 8, p: 20, bob: -1.2, R: [20, 60, 14], L: [-6, 48, 16], aR: [20, 60, 40], aL: [16, 60, 42] })],
      [2, K({ y: 32, ht: 14, p: 14, bob: -2.4, R: [62, 40, 20, 60], L: [-30, 60, 12], aR: [-46, 34, 54], aL: [66, 32, 60], hl: [-1, 0] })],
      [3, K({ y: 30, ht: 16, p: 8, bob: -4.0, fm: 'shout', R: [80, 4, 24, 58], L: [-46, 74, 10], aR: [-72, 16, 60], aL: [88, 14, 68], hl: [-1, 0] })],
      [4, K({ y: 32, ht: 16, p: 14, bob: -3.8, fm: 'shout', R: [72, 20, 20, 70], L: [-48, 70, 10], aR: [-60, 20, 60], aL: [72, 22, 66] })],
      [6, K({ y: 34, ht: 10, p: 30, bob: -2.4, R: [46, 88, 12], L: [-30, 46, 12], aR: [30, 50, 44], aL: [-26, 50, 44], hl: [1, 0] })],
      [7, K({ y: 30, ht: 8, p: 26, bob: -0.6, fm: 'confident', R: [-26, 42, 10], L: [46, 70, 10], aR: [44, 70, 28], aL: [-38, 68, 28] })],
    ], false),
    // the cross cut out at the top of his leap: one knee up through the crowd, arms wide, headed away long
    def_high_jump_cross_cut: F(12, [
      [0, K({ y: 40, hy: 50, ht: -8, p: 18, bob: -2.4, R: [40, 88, 12], L: [4, 60, 12], aR: [-56, 30, 44], aL: [-50, 30, 46] })],
      [2, K({ y: 42, hy: 52, ht: -14, p: 0, air: 4, R: [92, 104, 14], L: [-16, 20, 12], aR: [70, 60, 70], aL: [110, 40, 60], hl: [0, 1] })],
      [4, K({ y: 44, hy: 40, ht: -14, p: -14, r: -10, air: 8, tw: -14, ha: -14, R: [80, 110, 18], L: [-30, 40, 14], aR: [50, 40, 86], aL: [90, 30, 82], hl: [-1, 1] })],
      [5, K({ y: 44, hy: 64, ht: 2, p: 8, r: 8, air: 8, tw: 18, ha: 16, fm: 'shout', R: [60, 96, 18], L: [-20, 60, 14], aR: [90, 30, 84], aL: [20, 40, 84], hl: [1, 0] })],
      [7, K({ y: 44, hy: 70, ht: 4, p: 14, r: 6, air: 4, R: [34, 60, 16], L: [-10, 40, 16], aR: [56, 34, 78], aL: [10, 40, 74], hl: [0, 1] })],
      [9, K({ y: 42, hy: 70, ht: -4, p: 18, bob: -2.8, R: [30, 76, 18], L: [12, 70, 18], aR: [30, 40, 64], aL: [26, 40, 66], hl: [0, -1] })],
      [11, K({ y: 40, hy: 66, ht: -4, p: 12, bob: -0.4, R: [20, 40, 12], L: [-14, 34, 12], aR: [6, 50, 36], aL: [12, 50, 38] })],
    ], false),
    // over his own shoulder and out: leaning right back, the leg hooked up and round at a high one
    def_overhead_hook_clear: F(10, [
      [0, K({ y: 60, hy: 70, ht: -14, p: 4, bob: -1.0, R: [20, 50, 14], L: [-10, 40, 14], aR: [30, 40, 50], aL: [24, 40, 52] })],
      [2, K({ y: 70, hy: 80, ht: -18, p: -20, r: -14, bob: -0.6, R: [30, 90, 20], L: [2, 36, 10], aR: [-40, 24, 72], aL: [80, 20, 78], hl: [1, 0] })],
      [3, K({ y: 76, hy: 86, ht: -14, p: -36, r: -22, air: 1, fm: 'shout', R: [112, 16, 24, 110], L: [-6, 26, 8], aR: [-60, 14, 70], aL: [96, 14, 84], sm: { leg: 'R', hip: 30, knee: 90 } })],
      [5, K({ y: 96, hy: 110, ht: -8, p: -34, r: -16, air: 1, tw: -18, fm: 'shout', R: [132, 20, 0, 100], L: [-10, 34, 8], aR: [-30, 16, 80], aL: [50, 20, 88], hl: [-1, 0] })],
      [7, K({ y: 104, hy: 130, ht: 0, p: -10, bob: -2.0, R: [50, 70, 10], L: [10, 56, 14], aR: [10, 34, 66], aL: [20, 34, 68] })],
      [9, K({ y: 90, hy: 120, ht: -6, p: 6, bob: -0.6, R: [12, 36, 14], L: [-8, 32, 14], aR: [6, 44, 40], aL: [8, 44, 42] })],
    ], false),
    // off the floor and straight back at it: both palms down, a knee through, sprinting before he is upright
    def_scramble_up_rush: F(10, [
      [0, K({ y: 22, ht: 0, p: 76, ha: 20, af: 2, bob: -3.0, fm: 'pain', R: [-30, 100, 16], L: [-60, 60, 14], aR: [96, 20, 34], aL: [90, 22, 36] })],
      [2, K({ y: 22, ht: -4, p: 64, ha: 16, af: 1, bob: -3.0, R: [60, 118, 14], L: [-50, 40, 14], aR: [92, 4, 30], aL: [86, 6, 32], hl: [0, 1] })],
      [4, K({ y: 20, ht: -2, p: 58, ha: 20, bob: -2.6, fm: 'shout', R: [36, 80, 12], L: [-20, 100, 12], aR: [-40, 40, 40], aL: [80, 20, 34], hl: [-1, 0] })],
      [6, K({ y: 18, ht: 0, p: 52, bob: -1.6, fm: 'shout', R: [-46, 34, 10], L: [66, 108, 10], aR: [70, 70, 30], aL: [-66, 60, 30] })],
      [8, K({ y: 18, ht: 0, p: 42, bob: 0, R: [66, 92, 8], L: [-54, 36, 8], aR: [-70, 76, 22], aL: [74, 80, 24], hl: [-1, 0] })],
      [9, K({ y: 18, ht: 0, p: 36, bob: 0.6, R: [50, 40, 8], L: [-44, 80, 8], aR: [-58, 78, 20], aL: [60, 82, 20] })],
    ], false),
    // the hook slide: round the outside of his man, the far leg bent under, the near one sweeping it away
    def_slide_hook_sweep: F(10, [
      [0, K({ y: 26, ht: 6, p: 26, r: 10, bob: 0.2, R: [44, 66, 10], L: [-34, 44, 10], aR: [-40, 70, 26], aL: [46, 70, 30] })],
      [2, K({ y: 36, ht: 10, p: 4, r: 26, bob: -3.0, R: [50, 40, 40, 80], L: [10, 100, 6], aR: [-70, 20, 56], aL: [50, 40, 60], hl: [1, 0] })],
      [3, K({ y: 48, ht: 12, p: -14, r: 34, bob: -4.4, fm: 'shout', R: [70, 8, 46, 70], L: [30, 116, 4], aR: [-84, 12, 50], aL: [60, 30, 76], hl: [1, 0] })],
      [5, K({ y: 70, hy: 60, ht: 12, p: -20, r: 30, bob: -4.8, fm: 'shout', R: [84, 10, 8, 60], L: [36, 118, 6], aR: [-80, 14, 50], aL: [30, 30, 84], hl: [-1, 0] })],
      [7, K({ y: 78, hy: 64, ht: 8, p: -10, r: 16, bob: -4.8, R: [66, 70, 2], L: [28, 118, 10], aR: [-60, 20, 46], aL: [20, 40, 66] })],
      [9, K({ y: 60, hy: 54, ht: 6, p: 22, r: 4, bob: -3.0, R: [52, 100, 10], L: [-6, 92, 12], aR: [30, 40, 40], aL: [26, 46, 40] })],
    ], false),
    // nicked off his toe: a sharp step in, the foot poked at it, back on balance at once
    def_poke_lunge_step: F(8, [
      [0, K({ y: 40, hy: 30, ht: 10, p: 22, bob: -1.6, R: [18, 58, 16], L: [6, 54, 18], aR: [36, 50, 56], aL: [28, 50, 56] })],
      [1, K({ y: 36, hy: 30, ht: 14, p: 24, bob: -2.0, R: [40, 80, 12], L: [-12, 50, 16], aR: [-20, 46, 50], aL: [50, 40, 58], hl: [-1, 0] })],
      [3, K({ y: 32, hy: 32, ht: 18, p: 26, bob: -2.4, R: [62, 14, 8, 130], L: [-26, 60, 14], aR: [-50, 28, 56], aL: [64, 28, 64], hl: [-1, 0] })],
      [5, K({ y: 36, hy: 34, ht: 14, p: 16, bob: -1.8, R: [28, 60, 12], L: [-10, 56, 16], aR: [10, 40, 60], aL: [40, 40, 60], hl: [1, 0] })],
      [7, K({ y: 36, hy: 40, ht: 8, p: 20, bob: -0.8, fm: 'confident', R: [-14, 44, 12], L: [30, 60, 12], aR: [30, 56, 40], aL: [-14, 56, 40] })],
    ], false),

    // ================================================================ the keeper
    // the top corner: off one leg, the whole man strung out behind one hand, the fingers just turn it
    gk_top_corner_onehand: F(12, [
      [0, K({ y: 42, hy: 48, ht: -4, p: 16, bob: -1.8, R: [20, 60, 22], L: [16, 62, 22], aR: [40, 40, 50], aL: [36, 42, 50] })],
      [2, K({ y: 34, hy: 48, ht: -8, p: 30, r: 6, air: 4, tw: -10, R: [64, 90, 8], L: [-26, 12, 8], aR: [140, 14, 6], aL: [80, 40, 30], hl: [-1, 1] })],
      [4, K({ y: 26, hy: 46, ht: -8, p: 54, ha: 26, air: 9, tw: -22, rch: 1.4, af: 3, fm: 'shout', R: [-10, 50, 6], L: [-52, 8, 8], aR: [128, 0, 2], aL: [10, 50, 40], hl: [-1, 0] })],
      [5, K({ y: 24, hy: 46, ht: -4, p: 64, ha: 32, air: 10, tw: -26, rch: 1.5, af: 3, fm: 'shout', R: [-40, 40, 8], L: [-66, 14, 10], aR: [126, -6, 2], aL: [-20, 40, 44], hl: [-1, 0] })],
      [7, K({ y: 24, hy: 46, ht: 6, p: 76, ha: 36, air: 5, af: 2, fm: 'shout', R: [-60, 40, 10], L: [-70, 30, 12], aR: [118, 10, 10], aL: [40, 40, 40], hl: [1, 1] })],
      [9, K({ y: 26, hy: 46, ht: 8, p: 82, ha: 36, af: 3, R: [-50, 60, 14], L: [-74, 40, 14], aR: [96, 30, 30], aL: [84, 34, 34], hl: [0, -1] })],
      [11, K({ y: 28, hy: 46, ht: 0, p: 72, ha: 26, af: 2, bob: -1.4, R: [-6, 104, 16], L: [-56, 60, 14], aR: [90, 24, 34], aL: [80, 26, 36] })],
    ], false),
    // the bottom corner: he folds at the hip and goes along the ground, both hands and every inch of him
    gk_low_corner_full_stretch: F(10, [
      [0, K({ y: 44, hy: 48, ht: 6, p: 26, bob: -3.0, R: [40, 88, 24], L: [22, 76, 24], aR: [50, 40, 50], aL: [46, 42, 50] })],
      [2, K({ y: 30, hy: 48, ht: 4, p: 62, ha: 30, bob: -1.4, af: 2, R: [14, 60, 16], L: [-46, 24, 10], aR: [84, 14, 10], aL: [70, 20, 14], hl: [-1, 0] })],
      [3, K({ y: 22, hy: 46, ht: 8, p: 90, ha: 44, rch: 1.35, af: 3, fm: 'shout', R: [-50, 30, 8], L: [-86, 4, 8], aR: [98, -4, -4], aL: [90, 0, -4], hl: [-1, 0] })],
      [5, K({ y: 22, hy: 46, ht: 10, p: 94, ha: 50, rch: 1.4, af: 3, fm: 'shout', R: [-62, 60, 14], L: [-90, 10, 10], aR: [100, -4, 6], aL: [92, 6, 0], hl: [1, 0] })],
      [7, K({ y: 26, hy: 46, ht: 8, p: 84, ha: 40, af: 3, R: [-20, 104, 18], L: [-80, 30, 14], aR: [92, 24, 20], aL: [84, 28, 22] })],
      [9, K({ y: 32, hy: 48, ht: 0, p: 60, ha: 24, af: 2, bob: -2.2, R: [36, 116, 18], L: [-40, 80, 16], aR: [86, 10, 32], aL: [78, 12, 34], hl: [0, 1] })],
    ], false),
    // one on one: down on the trailing knee, the front leg thrown out flat, the arms making him huge
    gk_spread_kneel_block: F(10, [
      [0, K({ y: 40, ht: 8, p: 24, bob: -1.4, R: [36, 70, 16], L: [-10, 56, 18], aR: [10, 40, 60], aL: [6, 40, 62] })],
      [2, K({ y: 52, ht: 6, p: 12, bob: -3.4, fm: 'shout', R: [58, 40, 30, 80], L: [-10, 104, 16], aR: [24, 16, 82], aL: [20, 18, 84], hl: [0, 1] })],
      [3, K({ y: 58, ht: 4, p: 4, bob: -5.0, fm: 'shout', R: [76, 4, 42, 80], L: [-16, 118, 14], aR: [16, 6, 90], aL: [12, 8, 92], hl: [0, 1] })],
      [5, K({ y: 58, ht: 8, p: 8, r: -6, bob: -5.0, fm: 'shout', R: [72, 14, 46, 80], L: [-14, 120, 16], aR: [40, 10, 84], aL: [-10, 12, 88], hl: [-1, 0] })],
      [7, K({ y: 50, ht: 6, p: 22, bob: -4.0, R: [58, 90, 22], L: [-16, 110, 16], aR: [50, 30, 56], aL: [30, 34, 60] })],
      [9, K({ y: 44, ht: 4, p: 22, bob: -2.0, R: [36, 74, 18], L: [-6, 60, 18], aR: [40, 40, 50], aL: [36, 40, 50] })],
    ], false),
    // too quick for the hands: he stays up and the leg shoots out, kicked away off the sole
    gk_foot_save_kick: F(8, [
      [0, K({ y: 54, ht: 8, p: 20, bob: -2.0, R: [22, 62, 24], L: [18, 60, 24], aR: [30, 40, 56], aL: [26, 40, 58] })],
      [2, K({ y: 48, ht: 14, p: 2, r: -12, bob: -2.6, fm: 'shout', R: [48, 20, 44, 70], L: [2, 76, 16], aR: [-30, 24, 72], aL: [70, 20, 72], hl: [1, 0] })],
      [3, K({ y: 46, ht: 16, p: -10, r: -18, bob: -3.0, fm: 'shout', R: [70, -2, 48, 66], L: [6, 84, 14], aR: [-52, 16, 74], aL: [90, 14, 78], hl: [1, 0] })],
      [5, K({ y: 50, ht: 10, p: 4, r: -8, bob: -2.8, R: [44, 60, 34], L: [4, 78, 20], aR: [-10, 30, 70], aL: [54, 28, 72], hl: [-1, 0] })],
      [7, K({ y: 54, ht: 6, p: 18, bob: -1.4, R: [22, 58, 24], L: [8, 54, 24], aR: [36, 40, 54], aL: [40, 40, 54] })],
    ], false),
    // the cross taken at its height: both hands, the knee up for cover, down and wrapped round it
    gk_claim_two_hand_land: F(12, [
      [0, K({ y: 48, hy: 54, ht: -10, p: 20, bob: -2.0, R: [40, 80, 14], L: [-10, 50, 16], aR: [-40, 30, 44], aL: [-36, 30, 46] })],
      [2, K({ y: 50, hy: 54, ht: -18, p: -2, air: 5, R: [100, 110, 16], L: [-14, 14, 12], aR: [150, 20, 16], aL: [146, 22, 16], hl: [0, 1] })],
      [4, K({ y: 50, hy: 54, ht: -20, p: -8, air: 9, rch: 1.2, fm: 'shout', R: [96, 116, 18], L: [-24, 30, 12], aR: [168, 6, 4], aL: [164, 8, 4], hl: [0, 1] })],
      [6, K({ y: 52, hy: 52, ht: -8, p: 0, air: 5, R: [70, 100, 18], L: [-20, 40, 14], aR: [126, 60, -14], aL: [122, 62, -14], hl: [0, 1] })],
      [8, K({ y: 52, hy: 50, ht: 14, p: 26, bob: -3.0, R: [34, 84, 20], L: [16, 78, 20], aR: [20, 104, -26], aL: [18, 106, -26], hl: [0, -1] })],
      [10, K({ y: 50, hy: 30, ht: 6, p: 18, bob: -1.4, fm: 'confident', R: [24, 56, 20], L: [-8, 50, 20], aR: [10, 104, -26], aL: [8, 106, -26] })],
      [11, K({ y: 48, hy: 20, ht: 2, p: 12, bob: -0.6, fm: 'confident', R: [20, 40, 18], L: [-10, 40, 18], aR: [6, 104, -26], aL: [4, 106, -26] })],
    ], false),
    // his near post: tucked in tight, the elbow and the ribs behind it, everything shut
    gk_near_post_body_block: F(8, [
      [0, K({ y: 62, hy: 50, ht: 4, p: 14, bob: -1.2, R: [16, 44, 14], L: [10, 44, 16], aR: [24, 40, 40], aL: [20, 40, 40] })],
      [2, K({ y: 70, hy: 50, ht: 10, p: 14, r: 14, bob: -1.8, R: [20, 54, 8], L: [6, 48, 28], aR: [40, 100, 30], aL: [16, 60, 40], hl: [-1, 0] })],
      [3, K({ y: 76, hy: 60, ht: 14, p: 18, r: 20, tw: 14, bob: -2.4, fm: 'shout', R: [26, 72, 2], L: [2, 44, 34], aR: [30, 118, 24], aL: [40, 90, 10], hl: [1, 0] })],
      [5, K({ y: 72, hy: 60, ht: 16, p: 26, r: 12, bob: -3.0, R: [30, 84, 8], L: [6, 64, 28], aR: [40, 90, 10], aL: [50, 80, 4] })],
      [7, K({ y: 62, hy: 50, ht: 4, p: 20, bob: -1.8, R: [24, 62, 16], L: [10, 58, 20], aR: [44, 50, 40], aL: [40, 50, 40] })],
    ], false),
    // the second one: up off his side on one hand and thrown straight back across at the rebound
    gk_double_save_scramble: F(12, [
      [0, K({ y: 30, hy: 46, ht: 0, p: 74, ha: 26, af: 2, bob: -1.8, R: [10, 112, 18], L: [-60, 50, 14], aR: [90, 14, 34], aL: [84, 16, 36] })],
      [2, K({ y: 42, hy: 46, ht: -2, p: 44, ha: 16, bob: -3.8, fm: 'shout', R: [60, 114, 20], L: [-10, 96, 20], aR: [70, 10, 40], aL: [30, 40, 60], hl: [0, 1] })],
      [4, K({ y: 48, hy: 46, ht: 4, p: 28, bob: -3.0, fm: 'shout', R: [30, 84, 24], L: [-6, 70, 26], aR: [40, 40, 60], aL: [46, 36, 64], hl: [1, 0] })],
      [6, K({ y: 40, hy: 48, ht: 4, p: 46, r: 12, air: 2, fm: 'shout', R: [44, 90, 14], L: [-36, 20, 14], aR: [96, 16, 20], aL: [90, 20, 26], hl: [-1, 0] })],
      [7, K({ y: 32, hy: 48, ht: 8, p: 70, ha: 36, air: 3, rch: 1.2, af: 3, fm: 'shout', R: [0, 80, 12], L: [-64, 14, 12], aR: [94, 0, 10], aL: [104, 0, 24], hl: [-1, 0] })],
      [9, K({ y: 30, hy: 48, ht: 8, p: 82, ha: 40, af: 3, R: [-26, 90, 16], L: [-72, 30, 14], aR: [90, 30, 20], aL: [96, 24, 26], hl: [0, -1] })],
      [11, K({ y: 34, hy: 48, ht: 2, p: 60, ha: 28, af: 2, bob: -2.2, R: [30, 114, 18], L: [-40, 80, 16], aR: [80, 20, 34], aL: [74, 22, 36] })],
    ], false),
    // bowled out long: the arm right back, a big low stride and the whole shoulder rolled through it
    gk_bowl_roll_long: F(12, [
      [0, K({ y: 28, hy: 46, ht: -2, p: 6, bob: 0.2, R: [-20, 30, 8], L: [24, 26, 8], aR: [30, 100, 20], aL: [40, 90, 20] })],
      [2, K({ y: 22, hy: 46, ht: -2, p: 14, tw: 26, R: [30, 40, 8], L: [-24, 36, 8], aR: [-70, 8, 20], aL: [70, 30, 40], hl: [-1, 0] })],
      [4, K({ y: 20, hy: 46, ht: 0, p: 24, tw: 34, bob: -0.6, R: [-30, 44, 8], L: [56, 50, 8], aR: [-112, 4, 24], aL: [96, 12, 44], hl: [-1, 0] })],
      [6, K({ y: 20, hy: 44, ht: 6, p: 46, tw: 0, bob: -3.4, fm: 'shout', R: [-50, 56, 8], L: [66, 92, 8], aR: [30, 0, 14], aL: [20, 40, 60], hl: [1, 0] })],
      [7, K({ y: 22, hy: 44, ht: 0, p: 44, tw: -20, bob: -3.0, fm: 'shout', R: [-54, 44, 8], L: [64, 88, 8], aR: [96, 0, 14], aL: [-40, 30, 60] })],
      [9, K({ y: 24, hy: 46, ht: -4, p: 26, tw: -16, bob: -1.4, R: [-30, 60, 8], L: [44, 64, 8], aR: [120, 20, 24], aL: [-40, 34, 50] })],
      [11, K({ y: 28, hy: 48, ht: -4, p: 10, bob: 0, fm: 'confident', R: [20, 40, 10], L: [-10, 26, 10], aR: [40, 50, 30], aL: [-6, 44, 34] })],
    ], false),
    // the drop-kick: let go low, struck as it comes off the grass, flat and fast, skipping after it
    gk_drop_kick_half_volley: F(12, [
      [0, K({ y: 22, ht: 10, p: 14, bob: 0.2, R: [28, 36, 8], L: [-24, 40, 8], aR: [70, 40, 16], aL: [66, 42, 16] })],
      [2, K({ y: 20, ht: 16, p: 18, tw: 6, bob: 0, R: [-34, 64, 8], L: [44, 30, 8], aR: [44, 20, 30], aL: [60, 16, 24] })],
      [4, K({ y: 18, ht: 20, p: 16, tw: 22, bob: -1.4, R: [-64, 118, 10], L: [16, 44, 6], aR: [-54, 16, 50], aL: [96, 14, 60], hl: [-1, 0] })],
      [6, K({ y: 20, ht: 18, p: 10, tw: 0, bob: -1.2, fm: 'shout', R: [32, 6, 8, 118], L: [0, 40, 6], aR: [-46, 16, 60], aL: [86, 14, 70], sm: { leg: 'R', hip: -64, knee: 118 } })],
      [7, K({ y: 24, ht: 4, p: 0, tw: -20, air: 2, fm: 'shout', R: [88, 4, 6, 114], L: [-30, 36, 6], aR: [-20, 18, 74], aL: [30, 20, 78], hl: [1, 0] })],
      [9, K({ y: 24, ht: -2, p: 14, bob: -1.4, R: [40, 56, 10], L: [-24, 52, 10], aR: [10, 40, 54], aL: [20, 40, 54] })],
      [11, K({ y: 26, hy: 50, ht: -6, p: 10, bob: 0.2, fm: 'confident', R: [-16, 34, 10], L: [26, 38, 10], aR: [22, 46, 34], aL: [-14, 46, 36] })],
    ], false),
    // the goal kick: the look up the pitch, four big steps through the frame, all the way under it and high
    gk_goal_kick_drive: F(12, [
      [0, K({ y: 14, hy: 40, ht: -6, p: 14, bob: 0.6, R: [46, 40, 8], L: [-38, 54, 8], aR: [-44, 60, 28], aL: [48, 60, 30] })],
      [2, K({ y: 14, hy: 36, ht: 4, p: 12, bob: 0.4, R: [-40, 72, 10], L: [54, 24, 8], aR: [44, 40, 44], aL: [-20, 44, 44] })],
      [4, K({ y: 10, hy: 34, ht: 12, p: -2, r: -14, tw: 30, bob: -0.8, R: [-80, 104, 20], L: [20, 28, 2], aR: [-78, 8, 56], aL: [130, 6, 72], hl: [-1, 0] })],
      [6, K({ y: 22, hy: 40, ht: 16, p: -8, r: -18, tw: 4, bob: -0.8, fm: 'shout', R: [38, 6, 20, 122], L: [2, 30, 0], aR: [-64, 10, 62], aL: [118, 8, 80], sm: { leg: 'R', hip: -80, knee: 104 } })],
      [7, K({ y: 34, hy: 46, ht: -6, p: -22, r: -12, tw: -22, air: 1, fm: 'shout', R: [124, 2, 10, 114], L: [-14, 18, 2], aR: [-30, 14, 74], aL: [66, 14, 86], hl: [1, 1] })],
      [9, K({ y: 38, hy: 56, ht: -14, p: -8, bob: -0.6, R: [64, 46, 8], L: [-6, 28, 8], aR: [10, 26, 62], aL: [40, 24, 68] })],
      [11, K({ y: 38, hy: 60, ht: -14, p: 4, bob: 0, R: [16, 28, 10], L: [-10, 22, 10], aR: [0, 38, 38], aL: [14, 38, 42] })],
    ], false),
  };
}
