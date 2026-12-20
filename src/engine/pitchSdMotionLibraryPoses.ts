/**
 * v12.85 the 52 bodies of the motion library (pitchMotionLibrary), authored on the same SD rig keys as
 * the v12.59 / v12.76 strips: anticipation -> the snap onto the key pose -> a held contact -> settle.
 * Legs [hip, knee, ab?, toe?], arms [sh, el, ab?]; yaw 0 = facing his run, 26 = the three-quarter side.
 */
import type { V1285MotionAction } from './pitchMotionLibrary';
import type { SdKeySpec, SdPose } from './pitchSdSpriteRig';

export interface SdMotionPoseKit {
  readonly K: (o: SdKeySpec) => SdPose;
  readonly frames: (n: number, keys: readonly (readonly [number, SdPose])[], loop: boolean) => SdPose[];
  readonly wrapYaw: (poses: SdPose[]) => SdPose[];
}

export function buildV1285MotionPoses(kit: SdMotionPoseKit): Record<V1285MotionAction, readonly SdPose[]> {
  const { K, frames: F, wrapYaw } = kit;
  return {
    // ---------------------------------------------------------------- first touch
    // the target man's take: sat into the man on his back, the arm bar out behind, a look over each shoulder
    trap_back_to_goal_hold: F(8, [
      [0, K({ y: 28, ht: 10, p: 12, bob: -1.0, R: [20, 44, 14], L: [-8, 40, 14], aR: [30, 50, 40], aL: [-30, 40, 50] })],
      [2, K({ y: 30, ht: 14, p: 16, bob: -2.2, tw: -8, R: [26, 70, 20, 30], L: [-10, 60, 20], aR: [36, 44, 46], aL: [-56, 30, 66], hl: [1, 0] })],
      [3, K({ y: 30, hy: 76, ht: 10, p: 18, bob: -2.6, tw: -12, R: [18, 74, 22], L: [-12, 64, 22], aR: [30, 50, 44], aL: [-64, 28, 70] })],
      [5, K({ y: 32, hy: -14, ht: 10, p: 18, bob: -2.4, tw: 10, R: [20, 70, 22], L: [-10, 62, 22], aR: [-50, 34, 64], aL: [28, 50, 44], hl: [-1, 0] })],
      [7, K({ y: 30, hy: 54, ht: 8, p: 14, fm: 'confident', bob: -1.4, R: [16, 52, 16], L: [-8, 48, 16], aR: [-30, 44, 50], aL: [-34, 40, 50] })],
    ], false),
    // the half-turn: hips already open, taken across the body on the back foot, stepping into the play
    trap_half_turn_open: F(8, [
      [0, K({ y: 74, hy: 40, ht: 12, p: 6, R: [14, 30, 18], L: [-10, 30, 12], aR: [24, 44, 40], aL: [-16, 44, 44] })],
      [2, K({ y: 62, hy: 30, ht: 16, p: 8, tw: -10, bob: -0.8, R: [-14, 40, 24, 30], L: [8, 36, 12], aR: [30, 40, 54], aL: [-22, 46, 48], hl: [1, 0] })],
      [4, K({ y: 44, hy: 40, ht: 12, p: 10, tw: -6, R: [24, 46, 10], L: [-12, 40, 10], aR: [-12, 50, 36], aL: [24, 50, 40] })],
      [6, K({ y: 30, hy: 48, ht: 8, p: 12, bob: 0.4, R: [-22, 40, 8], L: [34, 46, 8], aR: [36, 70, 24], aL: [-28, 70, 24] })],
      [7, K({ y: 26, ht: 6, p: 13, fm: 'confident', R: [30, 56, 8], L: [-20, 32, 8], aR: [-24, 70, 22], aL: [32, 70, 22] })],
    ], false),
    // the cushion: the eyes up, the instep raised high to meet the dropping ball, drawn down dead, the sole on it
    trap_berbatov_cushion: F(8, [
      [0, K({ y: 28, ht: -8, p: 2, R: [10, 20, 10], L: [-6, 22, 10], aR: [30, 40, 50], aL: [34, 40, 54], hl: [0, -1] })],
      [2, K({ y: 28, ht: -12, p: -6, r: -4, R: [72, 64, 8], L: [-4, 22, 12], aR: [50, 30, 70], aL: [56, 28, 74], hl: [0, -1] })],
      [3, K({ y: 28, ht: -2, p: -2, bob: -0.6, R: [52, 58, 8], L: [-4, 26, 12], aR: [44, 34, 66], aL: [50, 32, 70] })],
      [5, K({ y: 28, ht: 10, p: 6, bob: -1.0, R: [26, 40, 10, 150], L: [-6, 30, 12], aR: [28, 40, 50], aL: [34, 40, 52] })],
      [7, K({ y: 30, hy: 60, ht: 8, p: 8, fm: 'confident', R: [14, 30, 8], L: [-10, 28, 8], aR: [10, 44, 36], aL: [16, 44, 38] })],
    ], false),
    // stepped across the closing man: the body between him and the ball, the arm out, the far foot takes it
    trap_step_across_screen: F(8, [
      [0, K({ y: 30, ht: 10, p: 10, R: [20, 36, 10], L: [-10, 34, 10], aR: [20, 50, 40], aL: [-14, 48, 44] })],
      [1, K({ y: 40, hy: 60, ht: 12, p: 12, r: 8, tw: 8, R: [-10, 40, 22], L: [24, 50, 8], aR: [40, 40, 74], aL: [-20, 46, 40] })],
      [3, K({ y: 46, hy: 40, ht: 16, p: 14, r: 10, tw: 12, bob: -1.4, R: [-6, 56, 24, 30], L: [18, 60, 10], aR: [50, 34, 84], aL: [-24, 44, 44], hl: [1, 0] })],
      [5, K({ y: 38, hy: 50, ht: 12, p: 14, r: 6, bob: -1.0, R: [20, 50, 12], L: [-8, 48, 12], aR: [44, 40, 80], aL: [10, 46, 40] })],
      [7, K({ y: 30, ht: 8, p: 13, fm: 'confident', R: [-18, 40, 8], L: [30, 44, 8], aR: [34, 66, 30], aL: [-26, 66, 24] })],
    ], false),
    // the first-touch feint: the shoulder dips one way as it arrives, the inside of the boot takes it the other
    trap_drop_shoulder_receive: F(8, [
      [0, K({ y: 26, ht: 12, p: 10, R: [18, 36, 10], L: [-10, 32, 10], aR: [-14, 50, 32], aL: [20, 50, 34] })],
      [1, K({ y: 14, hy: 10, ht: 14, p: 12, r: -12, tw: -12, bob: -1.0, R: [10, 44, 14], L: [-6, 44, 16], aR: [30, 44, 56], aL: [-22, 50, 32], hl: [-1, 0] })],
      [3, K({ y: 40, hy: 56, ht: 16, p: 12, r: 10, tw: 10, bob: -1.2, R: [22, 50, 26, 30], L: [4, 46, 12], aR: [-20, 50, 30], aL: [32, 44, 58], hl: [1, 0] })],
      [5, K({ y: 50, hy: 62, ht: 10, p: 16, r: 6, bob: -0.4, R: [-24, 40, 10], L: [44, 64, 10], aR: [44, 76, 22], aL: [-36, 74, 22] })],
      [7, K({ y: 52, hy: 62, ht: 8, p: 15, fm: 'confident', bob: 0.4, R: [38, 66, 8], L: [-28, 34, 8], aR: [-34, 76, 20], aL: [42, 78, 20] })],
    ], false),
    // the bouncing ball wedged down as it lands: the boot lifted, the sole closed over it, the knee over
    trap_wedge_bounce: F(6, [
      [0, K({ y: 28, ht: 4, p: 6, R: [14, 24, 10], L: [-8, 24, 10], aR: [24, 44, 40], aL: [28, 44, 42], hl: [0, -1] })],
      [1, K({ y: 28, ht: 10, p: 12, R: [36, 70, 14, 60], L: [-6, 30, 12], aR: [30, 40, 52], aL: [34, 40, 54] })],
      [2, K({ y: 28, ht: 16, p: 18, bob: -1.2, R: [22, 64, 14, 150], L: [-8, 40, 14], aR: [26, 44, 50], aL: [30, 44, 52] })],
      [3, K({ y: 28, ht: 14, p: 16, bob: -1.4, R: [16, 56, 12, 140], L: [-8, 44, 14], aR: [20, 46, 46], aL: [26, 46, 48] })],
      [4, K({ y: 30, hy: 60, ht: 10, p: 12, bob: -0.6, R: [8, 40, 10], L: [-10, 36, 10], aR: [14, 46, 40], aL: [20, 46, 42] })],
      [5, K({ y: 30, hy: 56, ht: 6, p: 10, fm: 'confident', R: [14, 30, 8], L: [-10, 28, 8], aR: [8, 44, 34], aL: [14, 44, 36] })],
    ], false),
    // taken in his stride: the leg reaches out and pushes it on with the laces, the run never breaks
    trap_stride_push_on: F(8, [
      [0, K({ y: 24, ht: 8, p: 16, bob: 0.6, R: [38, 40, 8], L: [-30, 54, 8], aR: [-40, 74, 20], aL: [46, 76, 22] })],
      [2, K({ y: 24, ht: 14, p: 14, bob: -0.6, R: [30, 26, 4, 120], L: [-26, 60, 8], aR: [-34, 70, 24], aL: [40, 72, 24], hl: [-1, 0] })],
      [3, K({ y: 24, ht: 12, p: 16, bob: -0.2, R: [44, 34, 6], L: [-30, 64, 8], aR: [-44, 76, 22], aL: [50, 78, 22] })],
      [5, K({ y: 22, ht: 6, p: 18, bob: 0.8, R: [-28, 38, 8], L: [52, 84, 8], aR: [58, 80, 22], aL: [-46, 76, 20] })],
      [7, K({ y: 22, ht: 6, p: 17, fm: 'confident', bob: -0.2, R: [52, 82, 8], L: [-28, 34, 8], aR: [-46, 76, 20], aL: [58, 80, 22] })],
    ], false),

    // ---------------------------------------------------------------- dribble / beating the line
    // riding the touchline: the plant on the outside foot, a look inside, the inside of the boot drags it in
    line_ride_cut_in: F(8, [
      [0, K({ y: 22, ht: 10, p: 14, bob: 0.4, R: [36, 44, 8], L: [-28, 52, 8], aR: [-36, 70, 22], aL: [42, 70, 24] })],
      [2, K({ y: 18, hy: 40, ht: 14, p: 12, r: -10, tw: -8, bob: -1.0, R: [20, 60, 8], L: [-10, 46, 14], aR: [40, 50, 60], aL: [-24, 56, 34], hl: [-1, 0] })],
      [3, K({ y: 30, hy: 56, ht: 16, p: 12, r: 10, tw: 10, bob: -1.4, R: [24, 70, 26, 30], L: [-4, 48, 12], aR: [-20, 50, 40], aL: [36, 44, 64], hl: [1, 0] })],
      [5, K({ y: 44, hy: 60, ht: 10, p: 16, r: 8, bob: -0.4, R: [-24, 40, 10], L: [46, 66, 10], aR: [46, 76, 22], aL: [-36, 74, 22] })],
      [7, K({ y: 48, hy: 62, ht: 8, p: 15, fm: 'confident', bob: 0.4, R: [40, 68, 8], L: [-28, 34, 8], aR: [-34, 76, 20], aL: [42, 78, 20] })],
    ], false),
    // at the byline: the sole stops it on the line, drags it back, and he opens up to pull it back
    byline_drag_back: F(8, [
      [0, K({ y: 26, ht: 10, p: 14, bob: 0.4, R: [34, 44, 8], L: [-26, 50, 8], aR: [-34, 70, 22], aL: [40, 70, 24] })],
      [2, K({ y: 26, ht: 14, p: 4, bob: -0.8, R: [34, 64, 10, 150], L: [-6, 28, 10], aR: [24, 44, 44], aL: [30, 42, 48] })],
      [3, K({ y: 34, hy: 70, ht: 14, p: 2, bob: -1.0, R: [-10, 70, 12, 152], L: [2, 32, 12], aR: [36, 36, 60], aL: [32, 36, 60], hl: [-1, 0] })],
      [5, K({ y: 60, hy: 90, ht: 12, p: 8, bob: -0.8, R: [-6, 50, 12], L: [10, 44, 12], aR: [40, 32, 66], aL: [34, 34, 62], hl: [1, 0] })],
      [7, K({ y: 56, hy: 72, ht: 8, p: 12, fm: 'confident', R: [-18, 38, 8], L: [30, 44, 8], aR: [34, 66, 24], aL: [-26, 66, 24] })],
    ], false),
    // split between two: the sole rolls it across, the arms out to both men, through the gap and away
    sole_roll_split: F(8, [
      [0, K({ y: 26, ht: 12, p: 10, bob: -0.4, R: [26, 40, 8], L: [-12, 34, 8], aR: [-18, 50, 32], aL: [22, 50, 34] })],
      [2, K({ y: 50, hy: 60, ht: 14, p: 8, bob: -0.8, R: [30, 60, 26, 150], L: [-6, 30, 12], aR: [30, 40, 70], aL: [36, 40, 72] })],
      [3, K({ y: 62, hy: 66, ht: 14, p: 8, r: 8, bob: -1.2, R: [20, 58, 34, 152], L: [4, 40, 16], aR: [40, 36, 78], aL: [40, 36, 78], hl: [1, 0] })],
      [5, K({ y: 54, hy: 40, ht: 12, p: 12, r: -6, bob: -1.0, R: [-10, 44, 12], L: [26, 52, 12], aR: [30, 44, 60], aL: [-10, 50, 40] })],
      [7, K({ y: 36, hy: 44, ht: 8, p: 15, fm: 'confident', bob: 0.4, R: [40, 70, 8], L: [-28, 34, 8], aR: [-34, 76, 20], aL: [42, 78, 20] })],
    ], false),
    // the chop steps: short stamping steps on the spot to freeze the jockeying man, then the touch and go
    stutter_step_freeze: F(8, [
      [0, K({ y: 26, ht: 12, p: 12, bob: -0.4, R: [20, 40, 10], L: [-10, 36, 10], aR: [-16, 52, 32], aL: [22, 52, 34] })],
      [1, K({ y: 26, ht: 14, p: 14, bob: -1.4, R: [6, 54, 14], L: [10, 30, 12], aR: [24, 48, 44], aL: [-12, 50, 36] })],
      [2, K({ y: 26, ht: 14, p: 14, bob: -0.6, air: 0.6, R: [12, 34, 12], L: [2, 56, 14], aR: [-10, 50, 36], aL: [26, 48, 44] })],
      [3, K({ y: 24, ht: 14, p: 15, bob: -1.6, R: [4, 58, 16], L: [12, 34, 12], aR: [28, 46, 46], aL: [-14, 50, 36] })],
      [4, K({ y: 26, ht: 14, p: 14, bob: -0.8, air: 0.6, R: [14, 36, 12], L: [0, 58, 14], aR: [-12, 50, 36], aL: [28, 46, 46] })],
      [5, K({ y: 22, ht: 16, p: 18, bob: -1.8, R: [28, 66, 12, 30], L: [-8, 54, 12], aR: [10, 50, 44], aL: [14, 50, 44] })],
      [6, K({ y: 26, ht: 10, p: 20, bob: -0.6, R: [-26, 40, 10], L: [50, 70, 10], aR: [48, 78, 22], aL: [-40, 76, 22] })],
      [7, K({ y: 26, ht: 8, p: 17, fm: 'confident', bob: 0.4, R: [44, 72, 8], L: [-30, 34, 8], aR: [-36, 76, 20], aL: [44, 78, 20] })],
    ], false),
    // the swerve: he leans his whole body away from the lunge without touching the ball, and runs on
    body_swerve_lean: F(6, [
      [0, K({ y: 22, hy: 40, ht: 10, p: 14, bob: 0.4, R: [34, 44, 8], L: [-26, 50, 8], aR: [-30, 70, 30], aL: [46, 66, 30] })],
      [1, K({ y: 14, hy: 20, ht: 12, p: 12, r: -16, tw: -10, bob: -0.8, R: [16, 56, 14], L: [-12, 46, 20], aR: [40, 50, 70], aL: [-30, 60, 40], hl: [-1, 0] })],
      [2, K({ y: 10, hy: 16, ht: 12, p: 12, r: -20, tw: -12, bob: -1.2, R: [-14, 44, 18], L: [30, 62, 14], aR: [50, 44, 76], aL: [-36, 60, 44], hl: [-1, 0] })],
      [3, K({ y: 20, hy: 30, ht: 10, p: 14, r: -8, bob: -0.6, R: [34, 60, 12], L: [-22, 44, 12], aR: [20, 60, 50], aL: [10, 60, 40] })],
      [4, K({ y: 26, ht: 8, p: 16, r: 2, bob: 0.4, R: [-24, 40, 8], L: [46, 66, 8], aR: [46, 76, 22], aL: [-36, 74, 22] })],
      [5, K({ y: 26, ht: 6, p: 15, fm: 'confident', R: [40, 68, 8], L: [-28, 34, 8], aR: [-34, 76, 20], aL: [42, 78, 20] })],
    ], false),
    // the winger's chop inside onto the stronger foot: plant, the inside of the boot chops it in, low, away
    winger_cut_inside: F(8, [
      [0, K({ y: 24, ht: 10, p: 14, bob: 0.4, R: [36, 46, 8], L: [-28, 52, 8], aR: [-36, 72, 22], aL: [42, 72, 24] })],
      [2, K({ y: 20, ht: 12, p: 10, r: -8, bob: -1.0, R: [30, 70, 8], L: [-14, 40, 14], aR: [36, 50, 60], aL: [-20, 54, 34] })],
      [3, K({ y: 36, hy: 60, ht: 16, p: 12, r: 8, tw: 10, bob: -1.6, R: [14, 80, 28, 30], L: [0, 52, 14], aR: [-16, 50, 40], aL: [40, 40, 66], hl: [1, 0] })],
      [5, K({ y: 54, hy: 66, ht: 10, p: 18, r: 6, bob: -0.6, R: [-24, 40, 10], L: [48, 70, 10], aR: [48, 78, 22], aL: [-38, 76, 22] })],
      [7, K({ y: 58, hy: 66, ht: 8, p: 16, fm: 'confident', bob: 0.4, R: [42, 70, 8], L: [-28, 34, 8], aR: [-34, 76, 20], aL: [42, 78, 20] })],
    ], false),
    // the head-up carry in open space: the stride goes on while he looks one way, then the other
    head_up_scan_carry: F(8, [
      [0, K({ y: 24, hy: 48, ht: 6, p: 12, bob: 0.4, R: [34, 44, 8], L: [-26, 50, 8], aR: [-30, 64, 22], aL: [36, 64, 24] })],
      [2, K({ y: 24, hy: 74, ht: -2, p: 10, bob: -0.4, R: [-20, 40, 8], L: [32, 60, 8], aR: [34, 60, 24], aL: [-26, 60, 22], hl: [1, 0] })],
      [4, K({ y: 24, hy: 50, ht: 0, p: 10, bob: 0.4, R: [32, 50, 8], L: [-24, 46, 8], aR: [-28, 62, 22], aL: [34, 62, 24] })],
      [6, K({ y: 24, hy: -14, ht: -2, p: 10, bob: -0.4, R: [-22, 42, 8], L: [34, 58, 8], aR: [36, 60, 24], aL: [-28, 60, 22], hl: [-1, 0] })],
      [7, K({ y: 24, hy: 30, ht: 4, p: 12, fm: 'confident', R: [30, 50, 8], L: [-24, 44, 8], aR: [-26, 62, 22], aL: [32, 62, 24] })],
    ], false),
    // the cross that never comes: the full wind-up, the arm flung up, the swing stops over it, chopped inside
    fake_cross_chop: F(8, [
      [0, K({ y: 22, ht: 12, p: 12, bob: 0.4, R: [-20, 46, 6], L: [28, 28, 6], aR: [26, 54, 30], aL: [-22, 50, 30] })],
      [1, K({ y: 20, ht: 12, p: 4, r: -6, tw: 16, R: [-66, 110, 8], L: [8, 30, 8], aR: [-56, 24, 56], aL: [110, 16, 64], hl: [-1, 0] })],
      [3, K({ y: 22, ht: 16, p: 10, tw: 4, fm: 'shout', R: [30, 70, 10], L: [6, 34, 8], aR: [-14, 34, 60], aL: [70, 26, 66] })],
      [4, K({ y: 44, hy: 76, ht: 12, p: 10, tw: -12, bob: -1.0, R: [16, 62, 26, 30], L: [4, 38, 12], aR: [30, 34, 60], aL: [24, 34, 58], hl: [1, 0] })],
      [6, K({ y: 58, hy: 70, ht: 8, p: 14, bob: -0.2, R: [-22, 40, 10], L: [42, 64, 10], aR: [44, 74, 22], aL: [-34, 74, 22] })],
      [7, K({ y: 60, hy: 70, ht: 6, p: 14, fm: 'confident', R: [36, 64, 8], L: [-26, 32, 8], aR: [-30, 74, 20], aL: [40, 76, 20] })],
    ], false),

    // ---------------------------------------------------------------- shielding / post play
    // the post-up: wide and low, the sole on it, the arm bar behind, a look over one shoulder then the other
    post_up_hold: F(8, [
      [0, K({ y: 30, ht: 10, p: 16, bob: -1.6, R: [22, 54, 18], L: [-10, 50, 20], aR: [24, 50, 40], aL: [-44, 36, 60] })],
      [2, K({ y: 32, hy: 72, ht: 10, p: 20, bob: -2.8, tw: -8, R: [18, 70, 24, 150], L: [-14, 62, 24], aR: [26, 48, 44], aL: [-62, 30, 74], hl: [1, 0] })],
      [4, K({ y: 32, hy: 50, ht: 12, p: 21, bob: -3.0, tw: -10, R: [16, 74, 26, 152], L: [-14, 64, 26], aR: [28, 48, 46], aL: [-64, 28, 76] })],
      [6, K({ y: 30, hy: -12, ht: 10, p: 20, bob: -2.8, tw: 6, R: [20, 70, 24, 150], L: [-12, 62, 24], aR: [-58, 32, 70], aL: [24, 50, 44], hl: [-1, 0] })],
      [7, K({ y: 30, hy: 40, ht: 10, p: 18, fm: 'confident', bob: -2.2, R: [20, 62, 20], L: [-10, 56, 22], aR: [-44, 38, 60], aL: [-40, 38, 60] })],
    ], false),
    // rolled off the man's shoulder: the sole pivots it and he turns round through his back, away
    post_spin_off_shoulder: wrapYaw(F(8, [
      [0, K({ y: 30, ht: 10, p: 16, bob: -1.6, R: [22, 54, 18], L: [-10, 50, 20], aR: [24, 50, 40], aL: [-44, 36, 60] })],
      [2, K({ y: -20, hy: -10, ht: 14, p: 14, r: -6, bob: -1.6, R: [12, 70, 14, 150], L: [-4, 50, 16], aR: [40, 34, 70], aL: [-40, 40, 60], hl: [1, 0] })],
      [4, K({ y: -90, hy: -110, ht: 12, p: 14, r: 6, bob: -1.4, R: [-10, 50, 12], L: [20, 54, 12], aR: [70, 30, 66], aL: [20, 40, 50], hl: [1, 0] })],
      [6, K({ y: -140, hy: -150, ht: 8, p: 16, bob: 0.2, R: [-24, 40, 8], L: [40, 64, 8], aR: [44, 74, 22], aL: [-34, 74, 22], hl: [-1, 0] })],
      [7, K({ y: -156, hy: -160, ht: 6, p: 15, fm: 'confident', R: [36, 66, 6], L: [-26, 32, 6], aR: [-30, 74, 20], aL: [40, 76, 20] })],
    ], false)),
    // the lay-off: still sat into the man, the arm bar out, one side-foot touch back to the man arriving
    post_layoff_one_touch: F(6, [
      [0, K({ y: 30, ht: 10, p: 14, bob: -1.4, R: [10, 44, 14], L: [-8, 44, 16], aR: [24, 50, 40], aL: [-50, 34, 64] })],
      [1, K({ y: 30, ht: 12, p: 12, bob: -1.2, tw: 8, R: [-30, 70, 22], L: [6, 40, 14], aR: [-20, 40, 50], aL: [-56, 30, 68], hl: [-1, 0] })],
      [2, K({ y: 30, ht: 12, p: 10, bob: -1.0, fm: 'confident', R: [26, 24, 24, 110], L: [2, 40, 14], aR: [16, 40, 50], aL: [-56, 30, 68], sm: { leg: 'R', hip: -30, knee: 70 } })],
      [3, K({ y: 30, ht: 8, p: 10, bob: -0.8, R: [40, 22, 18], L: [-2, 38, 14], aR: [24, 40, 46], aL: [-48, 34, 62] })],
      [4, K({ y: 30, hy: 56, ht: 6, p: 10, bob: -0.6, R: [18, 34, 12], L: [-8, 36, 12], aR: [14, 44, 40], aL: [-30, 40, 50] })],
      [5, K({ y: 30, hy: 54, ht: 6, p: 9, fm: 'confident', R: [8, 30, 8], L: [-10, 28, 8], aR: [-6, 44, 34], aL: [10, 44, 36] })],
    ], false),
    // running with the arm bar out against the chaser alongside, leaning into him
    shield_arm_bar_run: F(8, [
      [0, K({ y: 24, ht: 8, p: 14, r: 8, bob: 0.6, R: [40, 44, 8], L: [-30, 54, 8], aR: [-30, 70, 20], aL: [40, 14, 80] })],
      [2, K({ y: 24, ht: 8, p: 14, r: 10, bob: -0.6, R: [-28, 34, 8], L: [52, 80, 8], aR: [50, 76, 22], aL: [44, 12, 84] })],
      [4, K({ y: 24, ht: 8, p: 14, r: 8, bob: 0.6, R: [52, 82, 8], L: [-28, 36, 8], aR: [-40, 74, 20], aL: [38, 16, 80] })],
      [6, K({ y: 24, ht: 8, p: 15, r: 10, bob: -0.6, R: [-26, 36, 8], L: [50, 80, 8], aR: [48, 76, 22], aL: [42, 14, 84] })],
      [7, K({ y: 24, ht: 6, p: 14, r: 6, fm: 'confident', R: [30, 50, 8], L: [-22, 46, 8], aR: [-30, 70, 20], aL: [30, 30, 60] })],
    ], false),
    // sealed against the line: side-on and sunk, the ball under the sole, the man kept off it, rolled inside
    shield_seal_line: F(8, [
      [0, K({ y: 40, ht: 10, p: 14, bob: -1.2, R: [20, 50, 20], L: [-10, 48, 20], aR: [30, 40, 60], aL: [-36, 36, 60] })],
      [2, K({ y: 70, hy: 100, ht: 12, p: 18, r: -6, bob: -2.6, R: [14, 70, 30, 150], L: [-16, 66, 30], aR: [40, 30, 80], aL: [-50, 30, 76], hl: [1, 0] })],
      [4, K({ y: 74, hy: 50, ht: 12, p: 19, r: -8, bob: -2.8, R: [12, 72, 32, 152], L: [-14, 68, 30], aR: [44, 28, 82], aL: [-54, 30, 78] })],
      [6, K({ y: 56, hy: 60, ht: 10, p: 16, r: 4, bob: -1.6, R: [-10, 54, 16], L: [26, 60, 14], aR: [20, 50, 50], aL: [-20, 50, 50], hl: [-1, 0] })],
      [7, K({ y: 44, hy: 56, ht: 8, p: 15, fm: 'confident', bob: -0.4, R: [36, 64, 8], L: [-26, 34, 8], aR: [-30, 72, 22], aL: [40, 74, 22] })],
    ], false),

    // ---------------------------------------------------------------- shooting
    // the curler: the open body, leaning away, the inside of the boot wrapped round it, the arm flung out
    shot_finesse_curl: F(8, [
      [0, K({ y: 22, ht: 8, p: 10, tw: 6, R: [-26, 60, 6], L: [28, 22, 6], aR: [30, 74, 18], aL: [-24, 66, 18] })],
      [2, K({ y: 22, ht: 12, p: 2, r: -10, tw: 18, R: [-62, 106, 12], L: [6, 32, 6], aR: [-54, 20, 50], aL: [96, 16, 72], hl: [-1, 0] })],
      [3, K({ y: 24, ht: 14, p: 4, r: -12, tw: 2, fm: 'shout', R: [36, 18, 26, 110], L: [-2, 28, 6], aR: [-40, 24, 60], aL: [86, 18, 74], sm: { leg: 'R', hip: -62, knee: 106 } })],
      [4, K({ y: 26, ht: 8, p: -4, r: -10, tw: -14, fm: 'shout', R: [72, 10, 30, 110], L: [-10, 20, 6], aR: [-56, 22, 62], aL: [80, 20, 70], hl: [1, 0] })],
      [6, K({ y: 26, ht: 4, p: 4, r: -4, bob: -0.8, R: [38, 40, 14], L: [-14, 26, 6], aR: [-20, 40, 40], aL: [30, 40, 44] })],
      [7, K({ y: 24, ht: 2, p: 8, R: [14, 36, 8], L: [-12, 28, 6], aR: [-10, 44, 30], aL: [16, 44, 32] })],
    ], false),
    // the trivela: the leg swings across, the outside of the boot cuts it, the follow-through out to the side
    shot_trivela_outside: F(8, [
      [0, K({ y: 22, ht: 10, p: 10, R: [-22, 52, 6], L: [26, 24, 6], aR: [26, 56, 26], aL: [-20, 52, 26] })],
      [2, K({ y: 22, ht: 12, p: 4, r: -4, tw: 18, R: [-58, 104, 0], L: [8, 30, 8], aR: [-50, 24, 56], aL: [92, 18, 70], hl: [-1, 0] })],
      [3, K({ y: 22, ht: 14, p: 4, fm: 'shout', R: [44, 18, 0, 150], L: [4, 30, 8], aR: [16, 26, 66], aL: [70, 20, 72], sm: { leg: 'R', hip: -58, knee: 104 } })],
      [4, K({ y: 22, ht: 10, p: -6, r: 8, tw: -20, fm: 'shout', R: [82, 10, 0, 140], L: [-4, 26, 8], aR: [60, 22, 74], aL: [8, 26, 66], hl: [1, 0] })],
      [6, K({ y: 24, ht: 4, p: 2, r: 4, bob: 0.6, R: [40, 46, 4], L: [-14, 22, 6], aR: [30, 36, 50], aL: [4, 36, 50] })],
      [7, K({ y: 26, ht: 4, p: 8, R: [16, 34, 6], L: [-10, 30, 6], aR: [16, 40, 36], aL: [12, 40, 38] })],
    ], false),
    // the knuckleball: straight at it, a short stab with the ankle locked, the swing stopped short, landing on it
    shot_knuckle_stab: F(8, [
      [0, K({ y: 18, ht: 8, p: 14, R: [-26, 60, 6], L: [30, 20, 6], aR: [30, 76, 16], aL: [-26, 70, 16] })],
      [2, K({ y: 18, ht: 12, p: 10, tw: 14, R: [-60, 118, 4], L: [6, 34, 4], aR: [-50, 20, 40], aL: [96, 14, 60], hl: [-1, 0] })],
      [3, K({ y: 18, ht: 16, p: 16, tw: -4, fm: 'shout', R: [30, 4, 2, 128], L: [-2, 30, 4], aR: [-56, 20, 40], aL: [90, 16, 56], sm: { leg: 'R', hip: -60, knee: 118 } })],
      [4, K({ y: 18, ht: 14, p: 18, tw: -8, fm: 'shout', R: [48, 10, 2, 124], L: [-6, 30, 4], aR: [-50, 22, 40], aL: [80, 18, 52] })],
      [6, K({ y: 18, ht: 8, p: 14, bob: -1.0, R: [20, 50, 6], L: [-24, 40, 4], aR: [-30, 40, 30], aL: [40, 40, 34] })],
      [7, K({ y: 20, ht: 4, p: 12, R: [14, 40, 6], L: [-14, 30, 6], aR: [-16, 46, 26], aL: [20, 46, 28] })],
    ], false),
    // the chip: leaning back, a short swing, the toe slid under it, the leg lifting it over the keeper
    shot_chip_scoop: F(8, [
      [0, K({ y: 24, ht: 12, p: 12, R: [-18, 44, 6], L: [24, 26, 6], aR: [26, 52, 28], aL: [-20, 48, 28] })],
      [2, K({ y: 24, ht: 14, p: 6, tw: 10, R: [-40, 86, 6], L: [12, 30, 8], aR: [-30, 30, 52], aL: [56, 26, 64], hl: [-1, 0] })],
      [3, K({ y: 24, ht: 16, p: -6, tw: 4, fm: 'shout', R: [26, 26, 4, 134], L: [8, 36, 10], aR: [14, 28, 66], aL: [48, 26, 70], sm: { leg: 'R', hip: -40, knee: 86 } })],
      [4, K({ y: 24, ht: -8, p: -14, tw: -8, R: [70, 14, 4, 124], L: [2, 36, 10], aR: [52, 24, 78], aL: [26, 26, 72], hl: [1, -1] })],
      [6, K({ y: 26, ht: -12, p: -8, fm: 'confident', R: [46, 28, 6], L: [-2, 30, 8], aR: [44, 30, 62], aL: [28, 30, 60] })],
      [7, K({ y: 28, ht: -4, p: 2, fm: 'confident', R: [14, 30, 6], L: [-10, 28, 6], aR: [16, 40, 38], aL: [12, 40, 40] })],
    ], false),
    // the low drive: the knee over the ball, the body over it, the laces and a low follow-through
    shot_low_drive_laces: F(8, [
      [0, K({ y: 20, ht: 8, p: 14, R: [-28, 62, 6], L: [30, 22, 6], aR: [30, 78, 16], aL: [-26, 70, 16] })],
      [2, K({ y: 20, ht: 12, p: 12, r: -6, tw: 18, R: [-70, 120, 4], L: [8, 36, 4], aR: [-60, 18, 42], aL: [104, 14, 64], hl: [-1, 0] })],
      [3, K({ y: 20, ht: 18, p: 20, tw: -6, fm: 'shout', R: [36, 6, 2, 130], L: [-2, 34, 4], aR: [-64, 18, 42], aL: [96, 14, 60], sm: { leg: 'R', hip: -70, knee: 120 } })],
      [4, K({ y: 20, ht: 16, p: 18, tw: -14, fm: 'shout', R: [62, 8, 2, 128], L: [-10, 26, 4], aR: [-70, 16, 46], aL: [92, 14, 58], hl: [1, 0] })],
      [6, K({ y: 20, ht: 8, p: 14, bob: -0.6, R: [40, 40, 4], L: [-20, 30, 4], aR: [-34, 40, 32], aL: [40, 40, 36] })],
      [7, K({ y: 20, ht: 4, p: 12, R: [18, 40, 6], L: [-16, 30, 6], aR: [-18, 46, 26], aL: [22, 46, 28] })],
    ], false),
    // the toe poke: no time to set - a stab of the toe, lunging at it
    shot_toe_poke: F(6, [
      [0, K({ y: 22, ht: 10, p: 14, bob: 0.4, R: [-14, 50, 6], L: [26, 30, 6], aR: [24, 60, 24], aL: [-20, 56, 24] })],
      [1, K({ y: 22, ht: 14, p: 18, bob: -0.6, R: [-30, 76, 6], L: [16, 44, 8], aR: [-30, 50, 40], aL: [50, 44, 50], hl: [-1, 0] })],
      [2, K({ y: 22, ht: 16, p: 17, bob: -1.0, fm: 'shout', R: [34, 18, 4, 100], L: [-8, 44, 8], aR: [-40, 40, 48], aL: [60, 36, 56], sm: { leg: 'R', hip: -30, knee: 76 } })],
      [3, K({ y: 22, ht: 14, p: 16, bob: -1.3, fm: 'shout', R: [44, 16, 4, 96], L: [-12, 50, 8], aR: [-44, 40, 50], aL: [64, 36, 58] })],
      [4, K({ y: 22, ht: 10, p: 16, bob: -1.0, R: [30, 40, 6], L: [-18, 50, 8], aR: [-20, 50, 36], aL: [34, 50, 40] })],
      [5, K({ y: 24, ht: 6, p: 12, R: [12, 36, 6], L: [-12, 32, 6], aR: [-10, 50, 30], aL: [16, 50, 32] })],
    ], false),
    // the pass into the net: upright, calm, the inside of the boot, the head still down on it
    shot_side_foot_place: F(8, [
      [0, K({ y: 26, ht: 12, p: 10, R: [-18, 46, 8], L: [22, 26, 8], aR: [22, 50, 30], aL: [-18, 46, 30] })],
      [2, K({ y: 26, ht: 14, p: 8, tw: 12, R: [-44, 80, 24], L: [8, 30, 8], aR: [-30, 30, 50], aL: [50, 28, 62], hl: [-1, 0] })],
      [3, K({ y: 26, ht: 14, p: 6, tw: 2, R: [28, 16, 24, 100], L: [4, 30, 8], aR: [8, 34, 46], aL: [30, 30, 56], sm: { leg: 'R', hip: -44, knee: 80 } })],
      [4, K({ y: 26, ht: 10, p: 4, tw: -8, R: [54, 10, 18, 96], L: [-2, 24, 8], aR: [24, 32, 42], aL: [-6, 32, 48], hl: [1, 0] })],
      [6, K({ y: 26, hy: 56, ht: 4, p: 6, bob: -0.4, R: [26, 30, 8], L: [-10, 24, 8], aR: [12, 38, 30], aL: [4, 38, 32] })],
      [7, K({ y: 28, hy: 56, ht: 2, p: 8, fm: 'confident', R: [10, 30, 6], L: [-10, 26, 6], aR: [6, 42, 28], aL: [10, 42, 30] })],
    ], false),
    // the cut-back finish: the body open to the ball coming across, the sweep first time, leaning into it
    shot_cutback_sweep: F(8, [
      [0, K({ y: 44, hy: 60, ht: 12, p: 10, R: [-14, 48, 10], L: [24, 30, 10], aR: [24, 54, 34], aL: [-20, 50, 34] })],
      [2, K({ y: 40, hy: 50, ht: 14, p: 6, r: -8, tw: 16, R: [-56, 98, 16], L: [10, 34, 10], aR: [-46, 24, 56], aL: [86, 18, 70], hl: [-1, 0] })],
      [3, K({ y: 34, ht: 16, p: 8, r: -10, tw: 2, fm: 'shout', R: [40, 14, 20, 110], L: [4, 34, 10], aR: [-36, 26, 60], aL: [76, 20, 72], sm: { leg: 'R', hip: -56, knee: 98 } })],
      [4, K({ y: 28, ht: 10, p: -2, r: -8, tw: -14, fm: 'shout', R: [74, 8, 22, 106], L: [-8, 24, 10], aR: [-56, 22, 62], aL: [70, 22, 68], hl: [1, 0] })],
      [6, K({ y: 26, ht: 4, p: 4, bob: -0.8, R: [40, 40, 12], L: [-14, 28, 8], aR: [-20, 40, 40], aL: [28, 40, 44] })],
      [7, K({ y: 26, ht: 2, p: 8, R: [16, 36, 8], L: [-12, 28, 6], aR: [-10, 44, 30], aL: [16, 44, 32] })],
    ], false),
    // the half-volley: over the top of the ball as it comes off the turf, the knee over it, kept down
    shot_half_volley: F(8, [
      [0, K({ y: 22, ht: 8, p: 10, R: [-24, 58, 6], L: [28, 22, 6], aR: [30, 72, 18], aL: [-24, 66, 18], hl: [0, -1] })],
      [2, K({ y: 22, ht: 14, p: 8, tw: 16, R: [-64, 116, 6], L: [6, 34, 6], aR: [-56, 20, 44], aL: [100, 16, 64], hl: [-1, 0] })],
      [3, K({ y: 22, ht: 20, p: 18, tw: -4, fm: 'shout', R: [24, 30, 2, 132], L: [-2, 34, 6], aR: [-60, 18, 44], aL: [94, 14, 60], sm: { leg: 'R', hip: -64, knee: 116 } })],
      [4, K({ y: 22, ht: 16, p: 14, tw: -12, fm: 'shout', R: [60, 16, 2, 128], L: [-10, 26, 6], aR: [-68, 16, 46], aL: [96, 14, 58], hl: [1, 0] })],
      [6, K({ y: 22, ht: 8, p: 6, bob: 0.6, R: [48, 34, 4], L: [-18, 22, 6], aR: [-30, 40, 34], aL: [44, 40, 38] })],
      [7, K({ y: 22, ht: 4, p: 10, R: [18, 38, 6], L: [-14, 30, 6], aR: [-16, 46, 26], aL: [22, 46, 28] })],
    ], false),
    // the side volley: leaning right away from it, the leg swung round flat across the ball
    shot_side_volley: F(8, [
      [0, K({ y: 36, hy: 60, ht: 6, p: 6, R: [-20, 50, 10], L: [24, 26, 10], aR: [30, 60, 30], aL: [-20, 56, 30], hl: [0, -1] })],
      [2, K({ y: 40, hy: 60, ht: 0, p: -6, r: -18, tw: 16, R: [-40, 100, 30], L: [6, 36, 10], aR: [-40, 30, 70], aL: [110, 20, 80], hl: [-1, 0] })],
      [3, K({ y: 40, hy: 56, ht: -4, p: -12, r: -26, fm: 'shout', R: [76, 20, 38, 120], L: [2, 40, 10], aR: [-30, 30, 76], aL: [116, 20, 82], sm: { leg: 'R', hip: -40, knee: 100 } })],
      [4, K({ y: 36, hy: 50, ht: -2, p: -10, r: -22, tw: -16, fm: 'shout', R: [94, 14, 32, 110], L: [-6, 36, 10], aR: [-50, 28, 70], aL: [104, 22, 76], hl: [1, 0] })],
      [6, K({ y: 30, ht: 6, p: 0, r: -8, bob: -0.8, R: [50, 40, 14], L: [-14, 34, 10], aR: [-20, 44, 44], aL: [40, 40, 48] })],
      [7, K({ y: 28, ht: 4, p: 8, R: [16, 36, 8], L: [-12, 30, 8], aR: [-10, 46, 32], aL: [16, 46, 34] })],
    ], false),
    // the header down: up, the head cocked back, then the forehead snapped down through it into the turf
    shot_header_downward: F(8, [
      [0, K({ y: 26, ht: -6, p: 12, bob: -1.6, R: [30, 62, 10], L: [26, 58, 10], aR: [36, 60, 40], aL: [32, 62, 40], hl: [0, -1] })],
      [2, K({ y: 26, ht: -16, p: -10, air: 4, R: [50, 80, 10], L: [-10, 40, 10], aR: [90, 40, 60], aL: [86, 40, 60], hl: [0, 1] })],
      [3, K({ y: 26, ht: 18, p: 14, air: 6, fm: 'shout', R: [40, 90, 12], L: [-20, 50, 10], aR: [70, 50, 70], aL: [66, 50, 70], hl: [0, -1] })],
      [4, K({ y: 26, ht: 22, p: 18, air: 5, fm: 'shout', R: [34, 80, 12], L: [-14, 46, 10], aR: [50, 56, 60], aL: [46, 56, 60] })],
      [6, K({ y: 26, ht: 8, p: 8, air: 1, R: [24, 50, 10], L: [4, 40, 10], aR: [30, 50, 42], aL: [28, 50, 42] })],
      [7, K({ y: 26, ht: 4, p: 12, bob: -1.2, R: [24, 54, 10], L: [14, 46, 10], aR: [20, 50, 32], aL: [18, 50, 32] })],
    ], false),
    // the glancing header: up for a ball across him, the neck whipped round to send it on its way
    shot_glancing_header: F(8, [
      [0, K({ y: 30, ht: -4, p: 12, bob: -1.4, R: [30, 60, 10], L: [24, 56, 10], aR: [40, 60, 40], aL: [36, 62, 40], hl: [0, -1] })],
      [2, K({ y: 30, hy: 70, ht: -12, p: -4, air: 4, R: [58, 70, 10], L: [-10, 32, 10], aR: [96, 40, 54], aL: [88, 40, 54], hl: [0, 1] })],
      [3, K({ y: 34, hy: 4, ht: -6, p: -2, r: -10, air: 6, fm: 'shout', R: [52, 80, 10], L: [-18, 42, 10], aR: [104, 30, 64], aL: [76, 40, 60], hl: [-1, 1] })],
      [4, K({ y: 34, hy: 0, ht: -2, p: 0, r: -8, air: 5, fm: 'shout', R: [44, 74, 10], L: [-14, 42, 10], aR: [90, 36, 62], aL: [66, 40, 60] })],
      [6, K({ y: 30, hy: 30, ht: 4, p: 6, air: 1, R: [22, 42, 10], L: [2, 32, 10], aR: [50, 50, 44], aL: [44, 50, 44] })],
      [7, K({ y: 30, ht: 4, p: 10, bob: -1.0, R: [22, 48, 10], L: [12, 42, 10], aR: [30, 50, 34], aL: [26, 50, 34] })],
    ], false),
    // the stretch: sliding in on the hip, the leg out at full length to meet the ball across the box
    shot_stretch_slide_finish: F(10, [
      [0, K({ y: 26, ht: 8, p: 16, bob: 0.6, R: [40, 44, 8], L: [-30, 54, 8], aR: [-36, 72, 22], aL: [44, 74, 24] })],
      [2, K({ y: 26, ht: 10, p: 4, bob: -1.2, R: [50, 30, 10], L: [-26, 70, 10], aR: [-30, 50, 40], aL: [60, 40, 50] })],
      [3, K({ y: 26, ht: 12, p: -10, bob: -3.0, fm: 'shout', R: [76, 12, 10, 110], L: [-20, 96, 10], aR: [-40, 36, 50], aL: [70, 30, 60], hl: [1, 0] })],
      [4, K({ y: 26, ht: 12, p: -16, bob: -4.2, fm: 'shout', R: [84, 6, 10, 110], L: [-10, 110, 10], aR: [-50, 30, 50], aL: [76, 26, 64] })],
      [6, K({ y: 26, ht: 10, p: -20, bob: -4.6, R: [70, 16, 12], L: [6, 116, 10], aR: [-60, 30, 36], aL: [40, 40, 50] })],
      [8, K({ y: 26, ht: 8, p: -6, bob: -3.6, R: [50, 60, 12], L: [20, 110, 12], aR: [-20, 50, 30], aL: [30, 50, 36] })],
      [9, K({ y: 28, ht: 6, p: 4, bob: -2.2, R: [36, 76, 12], L: [10, 96, 12], aR: [10, 50, 30], aL: [20, 50, 32] })],
    ], false),
    // the big one: the full backswing, the laces through it, the leg up to the chest and the hop on through
    shot_power_laces: F(8, [
      [0, K({ y: 18, hy: 36, ht: 8, p: 14, tw: 8, R: [-34, 70, 4], L: [32, 18, 4], aR: [34, 76, 20], aL: [-30, 66, 20] })],
      [2, K({ y: 20, ht: 10, p: 0, r: -10, tw: 22, R: [-80, 128, 6], L: [6, 34, 4], aR: [-66, 16, 44], aL: [124, 10, 72], hl: [-1, 0] })],
      [3, K({ y: 20, ht: 14, p: 10, tw: -10, fm: 'shout', R: [46, 4, 2, 126], L: [-2, 28, 4], aR: [-64, 18, 42], aL: [104, 12, 60], sm: { leg: 'R', hip: -80, knee: 128 } })],
      [4, K({ y: 20, ht: 4, p: -14, tw: -18, fm: 'shout', R: [100, 4, 2], L: [-16, 14, 4], aR: [-80, 14, 48], aL: [108, 10, 56], hl: [1, -1] })],
      [5, K({ y: 20, ht: 2, p: -4, air: 2.4, tw: -10, fm: 'shout', R: [60, 30, 2], L: [-26, 40, 4], aR: [-60, 24, 44], aL: [88, 18, 52] })],
      [7, K({ y: 20, ht: 0, p: 8, bob: -1.0, R: [30, 48, 4], L: [-20, 30, 4], aR: [-24, 44, 26], aL: [22, 40, 28] })],
    ], false),

    // ---------------------------------------------------------------- passing
    // the early cross from deep: a look up to the box, leaning back, the instep wrapped up and under it
    pass_early_cross: F(8, [
      [0, K({ y: 26, ht: 10, p: 12, bob: 0.4, R: [-24, 56, 8], L: [28, 26, 8], aR: [28, 62, 24], aL: [-22, 58, 24] })],
      [2, K({ y: 28, hy: 70, ht: 8, p: 2, r: -12, tw: 18, R: [-64, 110, 14], L: [6, 32, 8], aR: [-50, 20, 56], aL: [130, 14, 70], hl: [-1, 0] })],
      [3, K({ y: 30, hy: 70, ht: 10, p: 0, r: -14, tw: 4, fm: 'shout', R: [48, 16, 18, 120], L: [2, 32, 8], aR: [-44, 24, 60], aL: [116, 16, 74], sm: { leg: 'R', hip: -64, knee: 110 } })],
      [4, K({ y: 32, hy: 72, ht: 4, p: -10, r: -12, tw: -16, R: [88, 8, 20, 114], L: [-8, 24, 8], aR: [-60, 22, 64], aL: [104, 18, 70], hl: [1, -1] })],
      [6, K({ y: 30, hy: 66, ht: 4, p: 0, bob: -0.6, R: [44, 44, 10], L: [-16, 28, 8], aR: [-22, 44, 40], aL: [40, 42, 46] })],
      [7, K({ y: 28, hy: 60, ht: 4, p: 8, R: [16, 36, 8], L: [-12, 30, 8], aR: [-10, 46, 30], aL: [18, 46, 32] })],
    ], false),
    // the whipped in-swinger near the byline: the body angled away, the boot wrapped right round the ball
    pass_whipped_inswing: F(8, [
      [0, K({ y: 40, hy: 70, ht: 10, p: 12, R: [-20, 50, 10], L: [26, 28, 10], aR: [26, 58, 30], aL: [-20, 54, 30] })],
      [2, K({ y: 44, hy: 76, ht: 10, p: 6, r: -8, tw: 20, R: [-56, 104, 20], L: [8, 34, 10], aR: [-50, 22, 60], aL: [100, 16, 74], hl: [-1, 0] })],
      [3, K({ y: 40, hy: 70, ht: 12, p: 6, r: -10, tw: 6, fm: 'shout', R: [40, 18, 30, 110], L: [4, 34, 10], aR: [-40, 26, 64], aL: [90, 18, 74], sm: { leg: 'R', hip: -56, knee: 104 } })],
      [4, K({ y: 32, hy: 64, ht: 8, p: 0, r: -8, tw: -22, R: [74, 10, 36, 104], L: [-8, 26, 10], aR: [-60, 24, 66], aL: [80, 20, 70], hl: [1, 0] })],
      [6, K({ y: 28, hy: 58, ht: 4, p: 4, bob: -0.8, R: [36, 40, 16], L: [-14, 28, 10], aR: [-20, 44, 40], aL: [30, 42, 44] })],
      [7, K({ y: 26, ht: 4, p: 8, R: [14, 36, 8], L: [-12, 30, 8], aR: [-10, 46, 30], aL: [16, 46, 32] })],
    ], false),
    // the cut-back: braking at the byline, the inside of the boot pulls it back across to the man arriving
    pass_cutback_pull: F(6, [
      [0, K({ y: 30, ht: 10, p: 4, bob: -0.4, R: [30, 30, 10], L: [-20, 40, 10], aR: [30, 50, 40], aL: [-20, 50, 40] })],
      [1, K({ y: 34, hy: 60, ht: 12, p: 6, tw: 10, R: [-34, 74, 22], L: [10, 36, 12], aR: [-24, 34, 54], aL: [50, 30, 62], hl: [-1, 0] })],
      [2, K({ y: 34, hy: 60, ht: 12, p: 6, fm: 'confident', R: [28, 20, 28, 110], L: [6, 36, 12], aR: [12, 32, 58], aL: [34, 30, 62], sm: { leg: 'R', hip: -34, knee: 74 } })],
      [3, K({ y: 32, hy: 58, ht: 8, p: 6, tw: -8, R: [46, 18, 22, 104], L: [0, 34, 12], aR: [30, 32, 56], aL: [10, 32, 56] })],
      [4, K({ y: 30, ht: 6, p: 8, R: [16, 32, 10], L: [-8, 32, 10], aR: [16, 40, 40], aL: [8, 40, 42] })],
      [5, K({ y: 28, ht: 6, p: 8, fm: 'confident', R: [6, 28, 8], L: [-10, 26, 8], aR: [-6, 42, 34], aL: [14, 42, 36] })],
    ], false),
    // the driven diagonal: the laces through the middle of it, kept low and fast, a short follow-through
    pass_driven_diagonal: F(8, [
      [0, K({ y: 22, ht: 8, p: 12, R: [-26, 60, 6], L: [28, 22, 6], aR: [28, 74, 18], aL: [-24, 66, 18] })],
      [2, K({ y: 22, ht: 12, p: 8, r: -6, tw: 16, R: [-64, 112, 6], L: [6, 34, 6], aR: [-54, 20, 44], aL: [98, 16, 64], hl: [-1, 0] })],
      [3, K({ y: 22, ht: 16, p: 14, tw: -4, fm: 'shout', R: [40, 8, 4, 126], L: [-2, 32, 6], aR: [-58, 20, 44], aL: [90, 16, 60], sm: { leg: 'R', hip: -64, knee: 112 } })],
      [4, K({ y: 22, ht: 12, p: 10, tw: -12, R: [66, 10, 4, 120], L: [-10, 26, 6], aR: [-62, 18, 46], aL: [84, 16, 58], hl: [1, 0] })],
      [6, K({ y: 22, ht: 6, p: 10, bob: -0.6, R: [36, 40, 6], L: [-16, 30, 6], aR: [-28, 42, 32], aL: [36, 42, 36] })],
      [7, K({ y: 22, ht: 4, p: 10, fm: 'confident', R: [16, 38, 6], L: [-14, 30, 6], aR: [-14, 46, 26], aL: [20, 46, 28] })],
    ], false),
    // the long lofted ball: leaning back, the long swing under it, the follow-through high
    pass_lofted_long: F(8, [
      [0, K({ y: 22, ht: 8, p: 10, R: [-28, 62, 6], L: [30, 22, 6], aR: [30, 76, 18], aL: [-24, 68, 18] })],
      [2, K({ y: 22, ht: 8, p: -2, r: -10, tw: 18, R: [-74, 122, 6], L: [6, 34, 6], aR: [-60, 18, 46], aL: [120, 12, 70], hl: [-1, 0] })],
      [3, K({ y: 22, ht: 8, p: -8, tw: -4, fm: 'shout', R: [50, 10, 4, 118], L: [-2, 30, 6], aR: [-58, 20, 46], aL: [110, 14, 64], sm: { leg: 'R', hip: -74, knee: 122 } })],
      [4, K({ y: 22, ht: 0, p: -18, tw: -14, R: [104, 6, 4, 110], L: [-12, 16, 6], aR: [-74, 16, 50], aL: [116, 12, 58], hl: [1, -1] })],
      [6, K({ y: 22, ht: 2, p: -6, bob: 0.4, R: [60, 30, 6], L: [-18, 24, 6], aR: [-40, 34, 40], aL: [60, 30, 46] })],
      [7, K({ y: 22, ht: 4, p: 6, fm: 'confident', R: [22, 40, 6], L: [-14, 30, 6], aR: [-16, 46, 28], aL: [22, 46, 30] })],
    ], false),
    // the first-time side-foot: one compact touch on the move, the run carried on through it
    pass_first_time_side: F(6, [
      [0, K({ y: 26, ht: 12, p: 12, bob: 0.4, R: [-10, 40, 14], L: [22, 34, 8], aR: [24, 54, 30], aL: [-18, 50, 30] })],
      [1, K({ y: 26, ht: 14, p: 10, tw: 8, R: [-26, 60, 24], L: [12, 32, 8], aR: [-20, 40, 48], aL: [40, 36, 56], hl: [-1, 0] })],
      [2, K({ y: 26, ht: 14, p: 8, fm: 'confident', R: [22, 18, 26, 104], L: [6, 32, 8], aR: [10, 38, 52], aL: [26, 36, 56], sm: { leg: 'R', hip: -26, knee: 60 } })],
      [3, K({ y: 26, ht: 10, p: 8, tw: -6, R: [36, 16, 20, 100], L: [0, 32, 8], aR: [24, 38, 50], aL: [8, 38, 50] })],
      [4, K({ y: 26, ht: 8, p: 10, bob: 0.4, R: [6, 36, 8], L: [-14, 34, 8], aR: [8, 44, 36], aL: [12, 44, 36] })],
      [5, K({ y: 26, ht: 6, p: 12, fm: 'confident', R: [-16, 42, 8], L: [24, 34, 8], aR: [22, 52, 28], aL: [-16, 50, 28] })],
    ], false),
    // the low driven cross: side-on over the ball, the laces, fizzed across the six-yard box
    pass_low_driven_cross: F(8, [
      [0, K({ y: 30, hy: 60, ht: 10, p: 12, bob: 0.4, R: [-24, 56, 8], L: [28, 26, 8], aR: [28, 64, 24], aL: [-22, 58, 24] })],
      [2, K({ y: 32, hy: 64, ht: 12, p: 8, r: -8, tw: 16, R: [-60, 108, 12], L: [6, 34, 8], aR: [-50, 22, 54], aL: [96, 16, 68], hl: [-1, 0] })],
      [3, K({ y: 32, hy: 64, ht: 16, p: 14, r: -6, fm: 'shout', R: [40, 10, 14, 124], L: [0, 34, 8], aR: [-50, 24, 56], aL: [86, 18, 68], sm: { leg: 'R', hip: -60, knee: 108 } })],
      [4, K({ y: 30, hy: 60, ht: 14, p: 12, r: -4, tw: -12, R: [60, 10, 12, 120], L: [-8, 28, 8], aR: [-56, 22, 58], aL: [80, 18, 64], hl: [1, 0] })],
      [6, K({ y: 28, ht: 6, p: 10, bob: -0.6, R: [34, 40, 8], L: [-14, 30, 8], aR: [-24, 44, 36], aL: [34, 44, 40] })],
      [7, K({ y: 26, ht: 4, p: 10, R: [14, 38, 8], L: [-12, 30, 8], aR: [-12, 46, 28], aL: [18, 46, 30] })],
    ], false),
    // the clearance: no frills, leaning back and the whole leg through it, up and away
    clearance_hoof_volley: F(8, [
      [0, K({ y: 22, ht: 6, p: 12, bob: 0.2, R: [-30, 62, 6], L: [30, 22, 6], aR: [32, 76, 18], aL: [-26, 70, 18] })],
      [2, K({ y: 22, ht: 6, p: -4, r: -12, tw: 22, fm: 'shout', R: [-82, 126, 6], L: [8, 34, 6], aR: [-64, 16, 48], aL: [130, 10, 72], hl: [-1, 0] })],
      [3, K({ y: 22, ht: 4, p: -10, tw: -6, fm: 'shout', R: [56, 8, 4, 118], L: [-2, 30, 6], aR: [-62, 18, 48], aL: [116, 12, 66], sm: { leg: 'R', hip: -82, knee: 126 } })],
      [4, K({ y: 22, ht: -4, p: -20, tw: -18, fm: 'shout', R: [114, 4, 4], L: [-18, 12, 6], aR: [-82, 14, 52], aL: [120, 10, 60], hl: [1, -1] })],
      [6, K({ y: 22, ht: 0, p: -8, bob: 0.8, R: [70, 26, 6], L: [-22, 24, 6], aR: [-46, 30, 42], aL: [70, 26, 48] })],
      [7, K({ y: 22, ht: 4, p: 6, bob: -0.6, R: [26, 44, 6], L: [-16, 30, 6], aR: [-20, 46, 28], aL: [24, 46, 30] })],
    ], false),

    // ---------------------------------------------------------------- defending
    // the standing poke: from the jockey, the near leg shoots out and the toe pokes it away, held, back
    standing_poke_tackle: F(8, [
      [0, K({ y: 50, hy: 56, ht: 10, p: 14, bob: -1.4, R: [24, 54, 20], L: [12, 50, 20], aR: [30, 40, 50], aL: [26, 42, 50] })],
      [2, K({ y: 44, hy: 50, ht: 14, p: 12, bob: -1.8, tw: 8, R: [40, 70, 20], L: [-8, 54, 18], aR: [20, 44, 56], aL: [40, 40, 56] })],
      [3, K({ y: 36, hy: 40, ht: 16, p: 6, bob: -2.2, fm: 'shout', R: [74, 8, 24, 100], L: [-20, 66, 16], aR: [-20, 40, 50], aL: [60, 34, 62], hl: [1, 0] })],
      [4, K({ y: 36, hy: 40, ht: 14, p: 4, bob: -2.4, fm: 'shout', R: [78, 10, 22, 104], L: [-22, 70, 16], aR: [-24, 40, 50], aL: [64, 34, 62] })],
      [6, K({ y: 42, hy: 50, ht: 10, p: 10, bob: -1.4, R: [36, 46, 16], L: [-6, 52, 16], aR: [10, 44, 46], aL: [36, 44, 50] })],
      [7, K({ y: 46, hy: 54, ht: 8, p: 12, bob: -0.8, R: [20, 44, 12], L: [4, 44, 12], aR: [20, 46, 40], aL: [24, 46, 42] })],
    ], false),
    // the block tackle: the inside of the boot set against the ball and the weight right through it
    standing_block_tackle: F(8, [
      [0, K({ y: 40, ht: 10, p: 14, bob: -1.2, R: [26, 50, 16], L: [6, 46, 16], aR: [30, 44, 46], aL: [26, 46, 46] })],
      [2, K({ y: 34, ht: 14, p: 18, bob: -1.8, tw: 10, R: [-20, 70, 18], L: [18, 56, 14], aR: [-26, 46, 50], aL: [50, 40, 56], hl: [-1, 0] })],
      [3, K({ y: 30, ht: 18, p: 22, bob: -2.6, fm: 'shout', R: [40, 34, 34, 100], L: [-16, 70, 14], aR: [10, 44, 60], aL: [40, 40, 60] })],
      [4, K({ y: 30, ht: 18, p: 24, bob: -2.8, fm: 'shout', R: [44, 36, 34, 100], L: [-20, 74, 14], aR: [16, 44, 62], aL: [36, 40, 60] })],
      [6, K({ y: 32, ht: 12, p: 16, bob: -1.6, R: [24, 50, 18], L: [-6, 54, 14], aR: [16, 46, 50], aL: [24, 44, 50] })],
      [7, K({ y: 34, ht: 8, p: 14, fm: 'confident', bob: -0.8, R: [-18, 40, 10], L: [30, 46, 10], aR: [30, 64, 26], aL: [-22, 64, 24] })],
    ], false),
    // the defensive header: the leap, the arms up for the spring, the forehead driven up and through it
    clearance_header_power: F(8, [
      [0, K({ y: 26, ht: -4, p: 14, bob: -1.8, R: [32, 66, 10], L: [28, 62, 10], aR: [30, 64, 40], aL: [28, 66, 40], hl: [0, -1] })],
      [2, K({ y: 26, ht: -18, p: -14, air: 5, R: [70, 80, 10], L: [-14, 40, 10], aR: [110, 40, 60], aL: [104, 40, 60], hl: [0, 1] })],
      [3, K({ y: 26, ht: -10, p: -4, air: 7, fm: 'shout', R: [60, 90, 12], L: [-20, 50, 10], aR: [100, 50, 70], aL: [96, 50, 70], hl: [0, 1] })],
      [4, K({ y: 26, ht: 0, p: 4, air: 6, fm: 'shout', R: [50, 86, 12], L: [-16, 48, 10], aR: [70, 56, 64], aL: [66, 56, 64] })],
      [6, K({ y: 26, ht: 6, p: 6, air: 2, R: [26, 50, 10], L: [6, 40, 10], aR: [40, 50, 46], aL: [36, 50, 46] })],
      [7, K({ y: 26, ht: 4, p: 12, bob: -1.4, R: [26, 58, 10], L: [18, 50, 10], aR: [24, 52, 34], aL: [20, 52, 34] })],
    ], false),
    // the recovery hook: in from the side at full pace, the leg hooked round in front of the man, raked away
    recovery_hook_tackle: F(8, [
      [0, K({ y: 26, ht: 8, p: 18, bob: 0.6, R: [42, 44, 8], L: [-32, 56, 8], aR: [-40, 74, 22], aL: [48, 76, 24] })],
      [2, K({ y: 30, ht: 12, p: 12, r: 10, bob: -1.4, R: [20, 50, 14], L: [-10, 70, 14], aR: [40, 40, 70], aL: [-20, 50, 40] })],
      [3, K({ y: 36, hy: 30, ht: 16, p: 8, r: 16, bob: -2.4, fm: 'shout', R: [60, 70, 36, 60], L: [-16, 80, 14], aR: [60, 30, 80], aL: [-30, 46, 44], hl: [1, 0] })],
      [4, K({ y: 40, hy: 34, ht: 14, p: 6, r: 14, bob: -2.6, fm: 'shout', R: [50, 90, 34, 40], L: [-14, 82, 14], aR: [54, 30, 80], aL: [-26, 46, 44] })],
      [6, K({ y: 36, ht: 10, p: 12, r: 6, bob: -1.4, R: [24, 54, 16], L: [-8, 60, 14], aR: [30, 44, 56], aL: [10, 46, 40] })],
      [7, K({ y: 30, ht: 8, p: 14, bob: -0.4, R: [-20, 40, 10], L: [34, 48, 10], aR: [34, 66, 26], aL: [-26, 66, 24] })],
    ], false),
    // the brace: turned side-on to the shot, the arms locked behind, the shoulder and the hip into it
    block_sideon_brace: F(8, [
      [0, K({ y: 40, ht: 8, p: 10, bob: -1.0, R: [20, 44, 14], L: [8, 40, 14], aR: [-30, 40, 14], aL: [-32, 40, 14] })],
      [2, K({ y: 70, hy: 90, ht: 14, p: 6, r: -6, tw: 10, bob: -1.4, fm: 'shout', R: [14, 40, 16], L: [-8, 42, 16], aR: [-60, 34, 10], aL: [-62, 34, 10], hl: [1, 0] })],
      [3, K({ y: 84, hy: 100, ht: 18, p: 10, r: -8, tw: 14, bob: -1.8, fm: 'shout', R: [18, 50, 18], L: [-10, 50, 18], aR: [-70, 30, 10], aL: [-72, 30, 10], hl: [1, 0] })],
      [5, K({ y: 76, hy: 90, ht: 14, p: 4, r: -4, bob: -1.4, R: [10, 44, 16], L: [-14, 46, 16], aR: [-56, 36, 12], aL: [-58, 36, 12] })],
      [7, K({ y: 50, hy: 60, ht: 8, p: 10, bob: -0.6, R: [18, 40, 12], L: [4, 40, 12], aR: [-10, 50, 30], aL: [10, 50, 32] })],
    ], false),

    // ---------------------------------------------------------------- the keeper
    // fingertips round the post: the spring sideways, the top hand stretched, the ball just turned past it
    gk_fingertip_post: F(10, [
      [0, K({ y: 54, hy: 60, ht: -6, p: 6, bob: -1.4, R: [26, 58, 24], L: [24, 56, 24], aR: [60, 50, 60], aL: [56, 52, 60] })],
      [2, K({ y: 52, hy: 56, ht: -10, p: -2, r: -12, air: 2, R: [40, 70, 30], L: [-10, 36, 22], aR: [120, 30, 70], aL: [70, 44, 62], hl: [0, 1] })],
      [4, K({ y: 50, hy: 54, ht: -16, p: -8, r: -22, air: 5, fm: 'shout', rch: 1.2, R: [56, 74, 32], L: [-20, 34, 24], aR: [150, 10, 80], aL: [80, 40, 66], hl: [-1, 1] })],
      [5, K({ y: 50, hy: 54, ht: -18, p: -10, r: -24, air: 5, fm: 'shout', rch: 1.2, R: [60, 78, 32], L: [-22, 36, 24], aR: [156, 8, 82], aL: [84, 38, 66], hl: [-1, 1] })],
      [7, K({ y: 52, hy: 56, ht: -8, p: -4, r: -14, air: 2, R: [40, 60, 28], L: [0, 40, 24], aR: [110, 30, 66], aL: [60, 50, 60] })],
      [9, K({ y: 54, hy: 60, p: 8, bob: -1.0, fm: 'confident', R: [22, 48, 24], L: [14, 44, 24], aR: [46, 50, 60], aL: [42, 52, 60] })],
    ], false),
    // the strong parry: both palms pushed straight out at it, the body behind them, the ball beaten away
    gk_strong_parry: F(8, [
      [0, K({ y: 54, hy: 60, ht: -4, p: 8, bob: -1.4, R: [26, 58, 24], L: [24, 56, 24], aR: [60, 50, 60], aL: [56, 52, 60] })],
      [2, K({ y: 50, hy: 56, ht: -2, p: 4, r: -10, bob: -1.0, R: [40, 50, 30], L: [-6, 40, 22], aR: [94, 30, 70], aL: [90, 30, 70] })],
      [3, K({ y: 48, hy: 52, p: 2, r: -16, air: 1.6, fm: 'shout', R: [50, 56, 32], L: [-14, 40, 24], aR: [96, 6, 76], aL: [92, 8, 74], hl: [-1, 0] })],
      [4, K({ y: 48, hy: 52, ht: 2, p: 4, r: -18, air: 1.2, fm: 'shout', R: [48, 60, 32], L: [-16, 44, 24], aR: [90, 4, 80], aL: [86, 6, 78] })],
      [6, K({ y: 52, hy: 56, p: 8, r: -8, bob: -0.8, R: [30, 54, 26], L: [8, 46, 24], aR: [70, 40, 64], aL: [64, 42, 62] })],
      [7, K({ y: 54, hy: 60, p: 10, bob: -1.2, fm: 'confident', R: [24, 52, 24], L: [18, 48, 24], aR: [50, 50, 60], aL: [46, 52, 60] })],
    ], false),
    // the reflex block: set wide at close range, the hands snapped up in front of him, knocked back by it
    gk_reflex_block: F(6, [
      [0, K({ y: 56, hy: 60, ht: -2, p: 10, bob: -1.6, R: [28, 60, 26], L: [26, 58, 26], aR: [56, 50, 60], aL: [52, 52, 60] })],
      [1, K({ y: 56, hy: 60, ht: -6, p: 6, bob: -2.0, R: [32, 66, 30], L: [30, 64, 30], aR: [120, 70, 50], aL: [116, 72, 50] })],
      [2, K({ y: 56, hy: 60, ht: -10, p: 0, bob: -2.2, fm: 'shout', R: [34, 68, 32], L: [32, 66, 32], aR: [150, 50, 40], aL: [146, 52, 40], hl: [0, 1] })],
      [3, K({ y: 56, hy: 60, ht: -8, p: -6, bob: -2.4, fm: 'shout', R: [30, 70, 30], L: [28, 68, 30], aR: [140, 60, 50], aL: [136, 62, 50], hl: [0, 1] })],
      [4, K({ y: 56, hy: 60, ht: -2, p: 2, bob: -1.8, R: [28, 62, 28], L: [26, 60, 28], aR: [90, 60, 56], aL: [86, 62, 56] })],
      [5, K({ y: 56, hy: 60, p: 8, bob: -1.4, fm: 'confident', R: [26, 58, 26], L: [24, 56, 26], aR: [58, 50, 60], aL: [54, 52, 60] })],
    ], false),
    // the star jump: at the man's feet, up off both feet with arms and legs spread to fill the goal
    gk_starfish_jump: F(8, [
      [0, K({ y: 60, hy: 64, p: 14, bob: -2.0, R: [32, 66, 26], L: [30, 64, 26], aR: [44, 40, 60], aL: [42, 42, 60] })],
      [2, K({ y: 64, hy: 66, ht: -4, p: 2, air: 3, fm: 'shout', R: [16, 30, 36], L: [14, 30, 36], aR: [110, 10, 84], aL: [108, 12, 84] })],
      [3, K({ y: 64, hy: 66, ht: -6, p: 0, air: 4, fm: 'shout', R: [12, 20, 40], L: [10, 22, 40], aR: [120, 6, 86], aL: [118, 8, 86] })],
      [5, K({ y: 62, hy: 64, ht: -2, p: 6, air: 2, R: [20, 40, 32], L: [18, 40, 32], aR: [90, 20, 74], aL: [88, 22, 74] })],
      [7, K({ y: 60, hy: 64, p: 12, bob: -1.6, R: [28, 60, 26], L: [26, 58, 26], aR: [50, 46, 60], aL: [48, 48, 60] })],
    ], false),
    // the double-fisted punch through the crowd: both fists cocked at the chest and driven up together
    gk_double_punch: F(8, [
      [0, K({ y: 50, hy: 66, ht: -4, p: 12, bob: -1.4, R: [28, 62, 20], L: [24, 58, 20], aR: [70, 76, 34], aL: [66, 78, 34] })],
      [2, K({ y: 50, ht: -12, p: 2, air: 3, R: [60, 86, 20], L: [-8, 26, 20], aR: [96, 120, 30], aL: [94, 122, 30], hl: [0, 1] })],
      [3, K({ y: 50, ht: -18, p: -6, air: 6, fm: 'shout', R: [82, 84, 20], L: [-40, 36, 20], aR: [140, 4, 20], aL: [138, 6, 20], hl: [0, 1] })],
      [4, K({ y: 50, ht: -12, p: -4, air: 6, fm: 'shout', R: [76, 84, 20], L: [-34, 36, 20], aR: [146, 6, 22], aL: [144, 8, 22] })],
      [6, K({ y: 50, p: 6, air: 2, R: [30, 50, 20], L: [6, 30, 20], aR: [90, 40, 44], aL: [86, 42, 44] })],
      [7, K({ y: 52, p: 12, bob: -1.2, fm: 'confident', R: [22, 48, 20], L: [12, 44, 20], aR: [44, 50, 58], aL: [40, 52, 58] })],
    ], false),
  };
}
