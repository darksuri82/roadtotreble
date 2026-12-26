import { describe, expect, it } from 'vitest';
import { FORMATIONS } from '../data/formations';
import { calculateChemistry } from '../engine/chemistryEngine';
import { ALL_PLAYERS } from '../engine/dataLoader';
import * as pitchPixelSpritesModule from '../engine/pitchPixelSprites';
import {
  bakePitchPlayerAllFrameGrids,
  bakePitchPlayerFrameGrid,
  bakePixelBallAllFrameGrids,
  bakePixelBallStrip,
  computePixelGridBounds,
  drawBakedPitchSpriteFrame,
  drawBakedPixelBall,
  drawPitchFootIndicator,
  getAllSupportedPitchFxKinds,
  hashPixelGrid,
  hueShiftDeepShade,
  hueShiftHighlight,
  hueShiftMidShade,
  makePitchSpriteCacheKey,
  MAX_PITCH_FX_SLOTS,
  PITCH_BALL_CELL_SIZE,
  PITCH_BALL_FRAME_COUNT,
  PITCH_BALL_STRIP_H,
  PITCH_BALL_STRIP_W,
  PITCH_FIELD_FX_KINDS,
  PITCH_FX_VISUAL_REGISTRY,
  PITCH_ROLE_FX_KINDS,
  PITCH_SPRITE_ACTION_SPECS,
  PITCH_SPRITE_CELL_H,
  PITCH_SPRITE_CELL_W,
  PITCH_SPRITE_CENTER_X,
  PITCH_SPRITE_FOOT_Y,
  PITCH_SPRITE_FRAME_COUNT,
  PITCH_SPRITE_FRAMES,
  PITCH_SPRITE_MAX_HZ_2X,
  PITCH_SPRITE_MAX_HZ_FAST,
  PITCH_SPRITE_OUTLINE,
  PITCH_SPRITE_STRIP_H,
  PITCH_SPRITE_STRIP_W,
  PitchFxPool,
  PitchSpriteSheetCache,
  resolveAgentSpriteFrame,
  type PitchSpriteStripCanvas,
  PITCH_FX_4X_LIGHT_KINDS,
} from '../engine/pitchPixelSprites';
import {
  createPitchSimState,
  indexMatchEventsWithStableKeys,
} from '../engine/pitchSimEngine';
import {
  launchBallisticShot,
  SIGNATURE_SHOT_CALLOUT_LABELS,
} from '../engine/pitchSkillBallPhysics';
import {
  PITCH_FX_CUE_IDS,
  PITCH_SPRITE_ACTIONS,
  type PitchShotStyleId,
} from '../engine/pitchSimTypes';
import { resolvePlayerAppearance } from '../engine/playerAppearanceEngine';
import { SD_ART_OUTLINE } from '../engine/sdArtDna';
import {
  makePlayerAppearance,
  PLAYER_EYE_STYLE_IDS,
  PLAYER_HAIR_COLOR_IDS,
  PLAYER_HAIR_STYLE_IDS,
  PLAYER_HEIGHT_TIERS,
  PLAYER_SKIN_TONES,
  type PlayerAppearance,
} from '../types/appearance';
import type { Player } from '../types/player';
import { V13_AIRBORNE_ACTIONS, V13_GAIT_FRAME_COUNTS, V13_NEW_FRAME_COUNTS, isV13LyingFrame } from './v1300TestKit';

// v12.45: the motion library adds keeper claims / punches / the collapse save / the punt, the header
// cushion, the in-front lift and scoop turns, and the scissors volley / diving header
const V1245_AIRBORNE_BASE = ['header_jump', 'gk_dive', 'celebrate', 'volley_kick', 'diving_tap_in', 'knockdown_header'];
const V1245_AIRBORNE_ACTIONS = [
  'gk_high_claim',
  'gk_punch_clear',
  'gk_low_collapse_save',
  'gk_punt_kick',
  'trap_header_cushion',
  'turn_infront_lift',
  'skill_scoop_turn',
  'shot_scissors_volley',
  'shot_diving_header',
  // v12.47: the trip falls through the air, the keeper's drop-volley hop, the near-post flick and the wall jump
  'foul_trip_fall',
  'gk_side_volley_drop',
  'near_post_flick_header',
  'wall_jump_block',
  // v12.54: the keeper springs back to tip it over the bar
  'gk_tip_over_bar',
  // v12.56: the springy side shuffle and the quick re-set hop leave the turf between steps
  'side_shuffle_hop',
  'quick_hop_adjust',
  // v12.57: the bicycle kick leaves the turf like the scissors
  'shot_bicycle_kick',
  // v12.58: the diving catch is airborne like the dive
  'gk_dive_catch',
  // v12.59: the tackle hurdle, the sole-drag shuffle hop and the rhythm step-over leave the turf
  'mastery_tackle_hurdle',
  'mastery_sole_drag_shuffle',
  'mastery_rhythm_stepover',
  // v12.59: the skip over a tackle, the shuffle hop, the skip of the rhythm step-over
  'mastery_tackle_hurdle',
  'mastery_sole_drag_shuffle',
  'mastery_rhythm_stepover',
  // v12.76: the wrong-footed sprawl, the feint's drop step, the hop-pivot trap and the chip's skip
  'slip_sprawl_fall',
  'escape_body_feint',
  'escape_hop_pivot_trap',
  'escape_chip_over_tackle',
  // v12.85: the stutter's hop-stop, the headed finishes and the power clearance header, the laces
  // follow-through skip, the keeper's fingertip and parry springs, the starfish and the double punch
  'stutter_step_freeze',
  'shot_header_downward',
  'shot_glancing_header',
  'shot_power_laces',
  'clearance_header_power',
  'gk_fingertip_post',
  'gk_strong_parry',
  'gk_starfish_jump',
  'gk_double_punch',
];

/** v12.38.0 cell growth (52 -> 64px) used to scale the old pixel-distance thresholds. */
const CELL_SCALE = PITCH_SPRITE_CELL_W / 52;

function createMockCanvasFactory() {
  const created: Array<{
    width: number;
    height: number;
    fillRectCalls: number;
    imageSmoothingEnabledHistory: boolean[];
  }> = [];

  const createCanvas = (w: number, h: number): PitchSpriteStripCanvas => {
    const record = {
      width: w,
      height: h,
      fillRectCalls: 0,
      imageSmoothingEnabledHistory: [] as boolean[],
    };
    created.push(record);

    const noop = () => {};
    let smoothing = true;
    const mockCtx = {
      fillStyle: '#000000',
      strokeStyle: '#000000',
      lineWidth: 1,
      globalAlpha: 1,
      get imageSmoothingEnabled() {
        return smoothing;
      },
      set imageSmoothingEnabled(val: boolean) {
        smoothing = val;
        record.imageSmoothingEnabledHistory.push(val);
      },
      clearRect: noop,
      fillRect: () => {
        record.fillRectCalls += 1;
      },
      save: noop,
      restore: noop,
      beginPath: noop,
      closePath: noop,
      moveTo: noop,
      lineTo: noop,
      ellipse: noop,
      stroke: noop,
      fill: noop,
      drawImage: noop,
    } as unknown as CanvasRenderingContext2D;

    return {
      get width() {
        return record.width;
      },
      set width(v: number) {
        record.width = v;
      },
      get height() {
        return record.height;
      },
      set height(v: number) {
        record.height = v;
      },
      getContext: () => mockCtx,
    };
  };

  return { createCanvas, created };
}

function makeTestPlayersForPitch(offset = 0): Player[] {
  const slots = FORMATIONS['4-3-3'].slots;
  const used = new Set<string>();
  return slots.map((slot, idx) => {
    const pick =
      ALL_PLAYERS.find(
        (p) => !used.has(p.id) && p.mainPositions.includes(slot.subPosition),
      ) ??
      ALL_PLAYERS.find(
        (p) => !used.has(p.id) && p.position === slot.position,
      ) ??
      ALL_PLAYERS[(idx + offset * 11) % ALL_PLAYERS.length];
    used.add(pick.id);
    return pick;
  });
}

describe('v12.38.0 64x64 hero SD 25-Action Pixel Sprites (186f), 16x16 Ball & Unified FX Pool', () => {
  it('1. 64x64 x 186-frame specification covers all 25 actions with strictly disjoint ranges and non-snapping shield_scan', { timeout: 60_000 }, () => {
    expect('PITCH_ACTION_TO_BASE_POSE' in pitchPixelSpritesModule).toBe(false);
    // v12.38.0 spec lock: 64x64 cell (was 52x52), 25 actions (was 20), 186 frames (was 146)
    expect(PITCH_SPRITE_ACTIONS).toHaveLength(337); // v13.0 +115 motions, +12 gaits; v12.85 +18 small gestures; v12.85 +52 motion-library bodies; v12.76 +12 slip / fall / bump / press-escape bodies; v12.59 +12 ball-mastery bodies; v12.58 +diving catch, block lunge; v12.57: +bicycle kick, knee slide; v12.47: +12 foul / keeper distribution / set-piece actions; v12.48: +2 foul kinds; v12.54: +jostle_sprint; v12.54 +6 team-play actions (6f); v12.54 PART 4: +12 keeper actions; v12.56 +5 get-up / agile actions
    expect(PITCH_SPRITE_CELL_W).toBe(64);
    expect(PITCH_SPRITE_CELL_H).toBe(64);
    expect(PITCH_SPRITE_CENTER_X).toBe(32);
    expect(PITCH_SPRITE_FOOT_Y).toBe(62); // v12.73: 58 -> 62, the longer-legged rig stands lower in the cell
    expect(PITCH_SPRITE_FRAME_COUNT).toBe(3126); // v13.0: 16-frame gaits and the new bodies; v12.85 +18 small gestures (130f); v12.85 +52 motion-library bodies (406f); v12.76 +12 duel / escape bodies (92f); v12.59 +12 ball-mastery bodies (90f); v12.58 +diving catch (10f) / block lunge (8f); v12.57 +bicycle kick (10f) / knee slide (8f); v12.47: 590 -> 676 (12 foul / keeper distribution / set-piece actions); v12.48: -> 692 (shirt pull / shove); v12.54: -> 700 (jostle_sprint 8f); v12.54 +6 team-play actions (6f); v12.54 PART 4: +12 keeper actions; v12.56 +5 get-up / agile actions (34f)
    expect(PITCH_SPRITE_STRIP_W).toBe(300096); // v15.0: 3126 frames x 96 (art px); v13.0: 3126 frames x 64; v12.85+: 1612 frames x 64 (the small gestures); v12.85: 1482 frames x 64; v12.76: 1076 frames x 64; v12.59: 984 frames x 64; v12.58: 894 frames x 64; v12.57: 876 frames x 64; v12.54: 700 frames x 64; v12.54 +6 team-play actions (6f); v12.54 PART 4: +12 keeper actions; v12.56 +5 get-up / agile actions (858f)
    expect(PITCH_SPRITE_STRIP_H).toBe(192);
    // v12.38.0: the single outline is the shared SD art DNA outline ('#1e1a26' -> '#141016')
    expect(PITCH_SPRITE_OUTLINE).toBe(SD_ART_OUTLINE);
    expect(PITCH_SPRITE_OUTLINE).toBe('#141016');
    expect(PITCH_SPRITE_FRAMES).toHaveLength(PITCH_SPRITE_FRAME_COUNT);

    const expectedCounts: Readonly<Record<string, number>> = {
      // v12.45: idle / shield_scan / gk_ready / receive_trap / the 6f one-shots gained 2 key in-betweens, gk_dive 8 -> 10
      idle: 8,
      jog: 8,
      sprint: 8,
      dribble_run: 8,
      shield_scan: 8,
      jockey_defend: 8,
      call_for_ball: 6,
      pass_kick: 6,
      power_kick: 8,
      skill_spin: 8,
      skill_feint: 8,
      skill_stepover: 8,
      duel_clash: 6,
      slide_tackle: 8,
      header_jump: 8,
      gk_ready: 8,
      gk_dive: 10,
      celebrate: 8,
      throw_in: 6,
      volley_kick: 8,
      skill_elastico: 8,
      skill_croqueta: 8,
      skill_cruyff: 8,
      skill_nutmeg: 8,
      skill_sombrero: 8,
      receive_trap: 8,
      dribble_cut: 8,
      sole_roll_turn: 8,
      chest_trap: 8,
      gk_sweep_clear: 8,
      backheel_pass: 8,
      first_time_flick: 8,
      dummy_leave: 8,
      chip_dink: 8,
      diving_tap_in: 8,
      knockdown_header: 8,
      knock_on_sprint: 8,
      dribble_sprint: 8,
      chase_sprint: 8,
      // v12.45 keeper library
      gk_sidestep_shuffle: 8,
      gk_low_scoop_collect: 8,
      gk_mid_catch: 6,
      gk_high_claim: 8,
      gk_punch_clear: 8,
      gk_low_collapse_save: 8,
      gk_one_v_one_spread: 8,
      gk_throw_roll: 8,
      gk_punt_kick: 8,
      // v12.45 first-touch traps
      trap_directional_inside: 8,
      trap_outside_speed: 8,
      trap_sole_kill: 8,
      trap_thigh: 8,
      trap_aerial_dead_kill: 8,
      trap_header_cushion: 8,
      // v12.45 pace gaits
      walk_scan: 8,
      tempo_stride: 8,
      dribble_slow_stalk: 8,
      decel_plant_cut: 8,
      backpedal_track: 8,
      // v12.45 turns, elite skills, special passes and strikes
      turn_hook_inside_out: 8,
      turn_sole_drag_spin: 8,
      turn_infront_lift: 8,
      skill_v_drag: 8,
      skill_berbatov_turn: 10,
      skill_mcgeady_spin: 8,
      skill_ronaldo_chop: 8,
      skill_scoop_turn: 8,
      skill_fake_shot_stop: 8,
      pass_trivela: 8,
      pass_rabona: 8,
      pass_sliding_save: 8,
      shot_scissors_volley: 10,
      shot_diving_header: 8,
      // v12.47: foul contact, keeper distribution and set-piece routines
      foul_trip_fall: 8,
      foul_stumble_hold: 8,
      foul_late_challenge: 8,
      foul_shirt_pull: 8,
      foul_shove: 8,
      gk_hold_scan: 8,
      gk_overarm_throw: 8,
      gk_side_volley_drop: 8,
      gk_drop_to_feet: 6,
      set_piece_screen_block: 6,
      near_post_flick_header: 6,
      long_throw_in: 8,
      wall_jump_block: 6,
      set_piece_signal_double: 6,
      // v12.54 the side-by-side shoulder duel at pace
      jostle_sprint: 8,
      chest_layoff_drop: 6,
      scoop_chip_through: 6,
      outside_boot_through: 6,
      no_look_disguise_pass: 6,
      faked_shot_cutback: 6,
      give_and_go_spin: 6,
      // v12.54 keeper composure
      gk_split_step_set: 6,
      gk_sprint_rush: 8,
      gk_backpedal_track: 8,
      gk_hold_walk_cradle: 8,
      gk_tip_over_bar: 8,
      gk_foot_sole_bait: 6,
      gk_calm_fake_cut: 8,
      gk_smother_hold_ground: 6,
      gk_getup_with_ball: 8,
      gk_wave_push_up: 6,
      gk_hold_bounce: 8,
      gk_hold_jog_scan: 8,
      // v12.56 the fouled man's get-up and the agile side reactions
      foul_get_up: 8,
      side_shuffle_hop: 8,
      lateral_stretch_reach: 6,
      quick_hop_adjust: 6,
      side_trap_cushion: 6,
      // v12.57 the bicycle kick and the knee slide
      shot_bicycle_kick: 10,
      celebrate_knee_slide: 8,
      // v12.58 the diving catch and the body block
      gk_dive_catch: 10,
      block_lunge: 8,
      // v12.59 always-on ball mastery
      mastery_magnet_touch: 6,
      mastery_shoulder_drop: 8,
      mastery_slalom_shift: 8,
      mastery_tackle_hurdle: 6,
      mastery_hip_shield_roll: 8,
      mastery_low_burst_cut: 6,
      mastery_sole_drag_shuffle: 8,
      mastery_rhythm_stepover: 8,
      escape_outside_hook: 6,
      escape_sole_pivot_turn: 8,
      escape_la_pausa: 8,
      escape_spin_turn: 10,
      // v12.76 wrong-footed slip / falls / scramble, the shoulder bump, the Iniesta press escapes
      stumble_skid: 6,
      slip_sit_fall: 8,
      slip_sprawl_fall: 8,
      scramble_get_up: 8,
      shoulder_bump_impact: 6,
      escape_body_feint: 8,
      escape_deep_shield: 8,
      escape_reverse_touch: 8,
      escape_hop_pivot_trap: 8,
      escape_chip_over_tackle: 10,
      escape_pass_fake: 8,
      escape_burst_accel: 6,
      // v12.85 the motion library
      trap_back_to_goal_hold: 8,
      trap_half_turn_open: 8,
      trap_berbatov_cushion: 8,
      trap_step_across_screen: 8,
      trap_drop_shoulder_receive: 8,
      trap_wedge_bounce: 6,
      trap_stride_push_on: 8,
      line_ride_cut_in: 8,
      byline_drag_back: 8,
      sole_roll_split: 8,
      stutter_step_freeze: 8,
      body_swerve_lean: 6,
      winger_cut_inside: 8,
      head_up_scan_carry: 8,
      fake_cross_chop: 8,
      post_up_hold: 8,
      post_spin_off_shoulder: 8,
      post_layoff_one_touch: 6,
      shield_arm_bar_run: 8,
      shield_seal_line: 8,
      shot_finesse_curl: 8,
      shot_trivela_outside: 8,
      shot_knuckle_stab: 8,
      shot_chip_scoop: 8,
      shot_low_drive_laces: 8,
      shot_toe_poke: 6,
      shot_side_foot_place: 8,
      shot_cutback_sweep: 8,
      shot_half_volley: 8,
      shot_side_volley: 8,
      shot_header_downward: 8,
      shot_glancing_header: 8,
      shot_stretch_slide_finish: 10,
      shot_power_laces: 8,
      pass_early_cross: 8,
      pass_whipped_inswing: 8,
      pass_cutback_pull: 6,
      pass_driven_diagonal: 8,
      pass_lofted_long: 8,
      pass_first_time_side: 6,
      pass_low_driven_cross: 8,
      clearance_hoof_volley: 8,
      standing_poke_tackle: 8,
      standing_block_tackle: 8,
      clearance_header_power: 8,
      recovery_hook_tackle: 8,
      block_sideon_brace: 8,
      gk_fingertip_post: 10,
      gk_strong_parry: 8,
      gk_reflex_block: 6,
      gk_starfish_jump: 8,
      gk_double_punch: 8,
      // v12.85+ the small gestures
      react_fist_clench: 6,
      react_arms_appeal: 8,
      react_innocent_palms: 8,
      react_hands_on_head: 8,
      react_pain_wince: 8,
      react_frustrated_swipe: 6,
      celebrate_fist_pump: 8,
      celebrate_airplane: 8,
      celebrate_point_sky: 8,
      celebrate_teammate_clap: 6,
      gk_command_point: 8,
      gk_clap_rally: 8,
      cb_line_push_up: 8,
      cb_point_mark: 8,
      mate_point_thanks: 6,
      mate_thumbs_up: 6,
      mate_clap_encourage: 6,
      mate_hand_raise_sorry: 6,
      // v13.0: the gaits run at 16 frames, +127 strips
      ...V13_GAIT_FRAME_COUNTS,
      ...V13_NEW_FRAME_COUNTS,
    };

    const seenIndices = new Set<number>();
    for (const action of PITCH_SPRITE_ACTIONS) {
      const spec = PITCH_SPRITE_ACTION_SPECS[action];
      expect(spec).toBeDefined();
      expect(spec.action).toBe(action);
      expect(spec.frameCount).toBe(expectedCounts[action]);
      expect(spec.frames).toHaveLength(expectedCounts[action]);
      expect(spec.startFrame + spec.frameCount).toBeLessThanOrEqual(PITCH_SPRITE_FRAME_COUNT);

      spec.frames.forEach((frame, localIdx) => {
        expect(seenIndices.has(frame.frameIndex)).toBe(false);
        seenIndices.add(frame.frameIndex);
        expect(frame.action).toBe(action);
        expect(frame.localFrame).toBe(localIdx);
        expect(frame.frameIndex).toBe(spec.startFrame + localIdx);
        expect([
          'side',
          'front_34',
          'front',
          'front_34_left',
          'side_left',
          'back_34_left',
          'back',
          'back_34',
        ]).toContain(frame.headView);
        if (action === 'shield_scan') {
          // One stable head view across the scan cycle (no head snap)
          expect(frame.headView).toBe(spec.frames[0].headView);
        }
        // v12.45: the keeper's scoop / collapse / roll-out, the scissors volley and the diving header lunge
        // the head past the upright bounds on purpose, like the slide and the dive
        const lunges = [
          'slide_tackle',
          'gk_dive',
          'diving_tap_in',
          'gk_low_scoop_collect',
          'gk_low_collapse_save',
          'gk_throw_roll',
          'shot_scissors_volley',
          'shot_diving_header',
          // v12.47: the tripped man goes down, the overarm throw and the long throw whip the head through
          'foul_trip_fall',
          'gk_overarm_throw',
          'long_throw_in',
          // v12.56: the get-up starts flat on the turf like the trip it follows
          'foul_get_up',
          // v15.1: the keeper lies curled over the ball he smothers, his forehead on the turf
          'gk_smother_hold_ground',
          // v12.57: the bicycle kick lays the body out flat in the air like the scissors
          'shot_bicycle_kick',
          // v12.58: the diving catch lays out like the dive, the block lunge throws the body sideways
          'gk_dive_catch',
          'block_lunge',
          // v12.74: the bolder volley lays the body back over the ball, the sliding save lays out like the slide
          'volley_kick',
          'pass_sliding_save',
          // v15.0: the stretching finish is sat on the grass like the slide
          'shot_stretch_slide_finish',
          // v12.76: the wrong-footed defender goes down and scrambles up, and the burst drives off a low lean
          'slip_sit_fall',
          'slip_sprawl_fall',
          'scramble_get_up',
          'escape_burst_accel',
        ];
        // v13.0: the new library leans, dives and falls all over; its frames are held to the cell instead (below)
        if (!lunges.includes(action) && !(action in V13_NEW_FRAME_COUNTS)) {
          // v12.38.0: pixel bounds scaled by 64/52 (~1.23) from the 52px cell (|dx| 8, dy -6..14).
          // The two deliberately low v12.38 leans (duel_clash shoulder charge, skill_feint 2x-lean
          // drop) carry the head further forward: up to 12px.
          const maxDx = action === 'duel_clash' || action === 'skill_feint' ? 12 : 8 * CELL_SCALE;
          expect(Math.abs(frame.headAnchor.dx)).toBeLessThanOrEqual(maxDx);
          expect(frame.headAnchor.dy).toBeGreaterThanOrEqual(-6 * CELL_SCALE);
          expect(frame.headAnchor.dy).toBeLessThanOrEqual(14 * CELL_SCALE);
        }
      });
    }
    expect(seenIndices.size).toBe(PITCH_SPRITE_FRAME_COUNT);
    for (let i = 0; i < PITCH_SPRITE_FRAME_COUNT; i += 1) {
      expect(seenIndices.has(i)).toBe(true);
    }

    for (const height of PLAYER_HEIGHT_TIERS) {
      const app = makePlayerAppearance(height, 2, 'short_neat', 'dark_brown', 'normal');
      const frames = bakePitchPlayerAllFrameGrids({
        appearance: app,
        kitPrimary: '#ef4444',
        kitSecondary: '#ffffff',
        isGk: false,
      });
      expect(frames).toHaveLength(PITCH_SPRITE_FRAME_COUNT);
      for (const grid of frames) {
        const bounds = computePixelGridBounds(grid);
        expect(bounds.pixelCount).toBeGreaterThan(120);
        expect(bounds.outlineCount).toBeGreaterThan(30);
        expect(bounds.minX).toBeGreaterThanOrEqual(0);
        expect(bounds.maxX).toBeLessThan(PITCH_SPRITE_CELL_W);
        expect(bounds.minY).toBeGreaterThanOrEqual(0);
        expect(bounds.maxY).toBeLessThan(PITCH_SPRITE_CELL_H);
      }
    }
  });

  it('2. S / M / L height tiers preserve topY L < M < S across grounded and airborne poses & hairstyles', () => {
    // v12.31.0: airborne frames are flagged by the rig (header_jump, gk_dive, celebrate jump only).
    // The last gk_dive frames lie horizontally, where body height no longer changes the top row.
    const diveStart = PITCH_SPRITE_ACTION_SPECS.gk_dive.startFrame;
    const lyingFrames = new Set<number>([
      // v12.45: the dive gained 2 key in-betweens (8 -> 10 frames): it lies flat from frame 3 to the end
      ...Array.from({ length: PITCH_SPRITE_ACTION_SPECS.gk_dive.frameCount - 3 }, (_, k) => diveStart + 3 + k),
      // v12.45: the keeper's collapse save ends flat on the turf and the diving header lands chest-first
      ...[4, 5, 6, 7].map((k) => PITCH_SPRITE_ACTION_SPECS.gk_low_collapse_save.startFrame + k),
      ...[3, 4, 5, 6, 7].map((k) => PITCH_SPRITE_ACTION_SPECS.shot_diving_header.startFrame + k),
      // v12.47: the tripped man ends flat on the turf
      ...[3, 4, 5, 6, 7].map((k) => PITCH_SPRITE_ACTION_SPECS.foul_trip_fall.startFrame + k),
      // v12.58: the diving catch lies flat like the dive from its full stretch to the end
      ...[3, 4, 5, 6, 7, 8, 9].map((k) => PITCH_SPRITE_ACTION_SPECS.gk_dive_catch.startFrame + k),
      // v12.73: the longer limbs read as length when the body lies flat: the fouled man flat on the
      // turf as he starts to get up, and the bicycle kick laid out in the air at its strike
      PITCH_SPRITE_ACTION_SPECS.foul_get_up.startFrame + 1,
      PITCH_SPRITE_ACTION_SPECS.shot_bicycle_kick.startFrame + 4,
      // v12.76: the wrong-footed defender sits on the turf, and the sprawl lies out then kneels up
      PITCH_SPRITE_ACTION_SPECS.slip_sit_fall.startFrame + 3,
      ...[4, 6, 7].map((k) => PITCH_SPRITE_ACTION_SPECS.slip_sprawl_fall.startFrame + k),
      // v13.0: the new dives and falls
      ...PITCH_SPRITE_FRAMES.filter(isV13LyingFrame).map((f) => f.frameIndex),
    ]);
    const airborneSet = new Set<number>(
      PITCH_SPRITE_FRAMES.filter((f) => f.airborne && !lyingFrames.has(f.frameIndex)).map(
        (f) => f.frameIndex,
      ),
    );
    for (const f of PITCH_SPRITE_FRAMES) {
      if (f.airborne) {
        // v12.44: + the diving tap-in and the knock-down header leap
        expect([...V1245_AIRBORNE_BASE, ...V1245_AIRBORNE_ACTIONS, ...V13_AIRBORNE_ACTIONS]).toContain(f.action);
      }
    }
    const groundedFrames: number[] = [];
    for (let i = 0; i < PITCH_SPRITE_FRAME_COUNT; i += 1) {
      if (!PITCH_SPRITE_FRAMES[i].airborne && !lyingFrames.has(i)) groundedFrames.push(i);
    }
    const testedHairs: readonly PlayerAppearance['hairStyle'][] = [
      'short_neat',
      'bald',
      'afro',
      'spiky',
      'ponytail',
    ];
    // v12.38.0: a lifted (bob > 0) frame of the taller 64px figure can meet its tier head-room row
    // (rig topMin L 2 / M 3 / S 4, plus the 1px outline above it) before the full bob is applied; the
    // rig then lifts it only as far as the head-room allows instead of clipping the hair. Any other
    // grounded frame must sit exactly on its sole line.
    const headroomTop = { S: 3, M: 2, L: 1 } as const;
    const expectSoleOrHeadroom = (
      b: ReturnType<typeof computePixelGridBounds>,
      tier: keyof typeof headroomTop,
      frameIndex: number,
      soleY: number,
    ) => {
      if (b.maxY === soleY) return;
      expect(PITCH_SPRITE_FRAMES[frameIndex].bobLift).toBeGreaterThan(0);
      expect(b.minY).toBe(headroomTop[tier]);
      expect(b.maxY).toBeGreaterThan(soleY);
      expect(b.maxY).toBeLessThanOrEqual(PITCH_SPRITE_FOOT_Y + 1);
    };

    for (const hairStyle of testedHairs) {
      for (const frameIndex of groundedFrames) {
        const bS = computePixelGridBounds(
          bakePitchPlayerFrameGrid({
            frameIndex,
            appearance: makePlayerAppearance('S', 2, hairStyle, 'blonde', 'normal'),
            kitPrimary: '#2563eb',
            kitSecondary: '#f8fafc',
            isGk: false,
          }),
        );
        const bM = computePixelGridBounds(
          bakePitchPlayerFrameGrid({
            frameIndex,
            appearance: makePlayerAppearance('M', 2, hairStyle, 'blonde', 'normal'),
            kitPrimary: '#2563eb',
            kitSecondary: '#f8fafc',
            isGk: false,
          }),
        );
        const bL = computePixelGridBounds(
          bakePitchPlayerFrameGrid({
            frameIndex,
            appearance: makePlayerAppearance('L', 2, hairStyle, 'blonde', 'normal'),
            kitPrimary: '#2563eb',
            kitSecondary: '#f8fafc',
            isGk: false,
          }),
        );

        expect(bL.minY).toBeLessThan(bM.minY);
        expect(bM.minY).toBeLessThan(bS.minY);
        // v12.33: a positive gait bob lifts the whole figure (flight phase of the run)
        const soleY = PITCH_SPRITE_FOOT_Y + 1 - PITCH_SPRITE_FRAMES[frameIndex].bobLift;
        expectSoleOrHeadroom(bL, 'L', frameIndex, soleY);
        expectSoleOrHeadroom(bM, 'M', frameIndex, soleY);
        expectSoleOrHeadroom(bS, 'S', frameIndex, soleY);
      }

      for (const airIdx of airborneSet) {
        const aS = computePixelGridBounds(
          bakePitchPlayerFrameGrid({
            frameIndex: airIdx,
            appearance: makePlayerAppearance('S', 3, hairStyle, 'black', 'narrow'),
            kitPrimary: '#2563eb',
            kitSecondary: '#f8fafc',
            isGk: false,
          }),
        );
        const aM = computePixelGridBounds(
          bakePitchPlayerFrameGrid({
            frameIndex: airIdx,
            appearance: makePlayerAppearance('M', 3, hairStyle, 'black', 'narrow'),
            kitPrimary: '#2563eb',
            kitSecondary: '#f8fafc',
            isGk: false,
          }),
        );
        const aL = computePixelGridBounds(
          bakePitchPlayerFrameGrid({
            frameIndex: airIdx,
            appearance: makePlayerAppearance('L', 3, hairStyle, 'black', 'narrow'),
            kitPrimary: '#2563eb',
            kitSecondary: '#f8fafc',
            isGk: false,
          }),
        );
        expect(aL.minY).toBeLessThan(aM.minY);
        expect(aM.minY).toBeLessThan(aS.minY);
        expect(aL.maxY).toBeLessThan(PITCH_SPRITE_FOOT_Y + 1);
        expect(aM.maxY).toBeLessThan(PITCH_SPRITE_FOOT_Y + 1);
        expect(aS.maxY).toBeLessThan(PITCH_SPRITE_FOOT_Y + 1);
      }

      for (const lyingIdx of lyingFrames) {
        const tops = (['S', 'M', 'L'] as const).map(
          (h) =>
            computePixelGridBounds(
              bakePitchPlayerFrameGrid({
                frameIndex: lyingIdx,
                appearance: makePlayerAppearance(h, 3, hairStyle, 'black', 'narrow'),
                kitPrimary: '#2563eb',
                kitSecondary: '#f8fafc',
                isGk: true,
              }),
            ).minY,
        );
        expect(tops[2]).toBeLessThanOrEqual(tops[1]);
        expect(tops[1]).toBeLessThanOrEqual(tops[0]);
      }
    }
  }, 90_000);

  it('3. All 25 actions produce distinct visual hashes, skill_spin rotates 360° across 8 yaws, and phase sync + 2x/4x caps work', () => {
    const app = makePlayerAppearance('M', 2, 'two_block', 'black', 'normal');
    const actionStartHashes = new Set<number>();

    for (const action of PITCH_SPRITE_ACTIONS) {
      const spec = PITCH_SPRITE_ACTION_SPECS[action];
      const frameHashes = new Set<number>();
      for (let localIdx = 0; localIdx < spec.frameCount; localIdx += 1) {
        const grid = bakePitchPlayerFrameGrid({
          frameIndex: spec.startFrame + localIdx,
          appearance: app,
          kitPrimary: '#ef4444',
          kitSecondary: '#ffffff',
          isGk: false,
        });
        const h = hashPixelGrid(grid);
        frameHashes.add(h);
        if (localIdx === 0) {
          actionStartHashes.add(h);
        }
      }
      expect(frameHashes.size).toBe(spec.frameCount);
    }
    expect(actionStartHashes.size).toBe(PITCH_SPRITE_ACTIONS.length);

    // True 8-yaw 360-deg spin views (right -> right-back -> back -> ... -> front -> right-front)
    const spinSpec = PITCH_SPRITE_ACTION_SPECS.skill_spin;
    expect(spinSpec.frames.map((f) => f.headView)).toEqual([
      'side',
      'back_34',
      'back',
      'back_34_left',
      'side_left',
      'front_34_left',
      'front',
      'front_34',
    ]);
    for (let k = 0; k < 8; k += 1) {
      const progress = 0.22 + ((k + 0.5) / 8) * 0.52;
      const res = resolveAgentSpriteFrame(
        {
          spriteAction: 'skill_spin',
          spriteAnimTimer: 0.1,
          facingRight: true,
        },
        1,
        { spinPhase: Math.min(3, Math.floor(k / 2)) as 0 | 1 | 2 | 3, stage: 'choreography', progress },
      );
      expect(res.localFrame).toBe(k);
      expect(res.frameIndex).toBe(spinSpec.startFrame + k);
    }

    // Feint 3-beat stage sync (setup -> mid lean -> counter burst)
    const feintSetup = resolveAgentSpriteFrame(
      { spriteAction: 'skill_feint', spriteAnimTimer: 0.05, facingRight: true },
      1,
      { spinPhase: 0, stage: 'setup', progress: 0.15 },
    );
    const feintLean = resolveAgentSpriteFrame(
      { spriteAction: 'skill_feint', spriteAnimTimer: 0.22, facingRight: true },
      1,
      { spinPhase: 0, stage: 'choreography', progress: 0.50 },
    );
    const feintBurst = resolveAgentSpriteFrame(
      { spriteAction: 'skill_feint', spriteAnimTimer: 0.42, facingRight: true },
      1,
      { spinPhase: 1, stage: 'choreography', progress: 0.78 },
    );
    // 8-frame feint: plant/drop at setup, transfer/counter-lean mid, burst at the end
    expect(feintSetup.localFrame).toBeLessThanOrEqual(2);
    expect(feintLean.localFrame).toBeGreaterThanOrEqual(2);
    expect(feintLean.localFrame).toBeLessThanOrEqual(4);
    expect(feintBurst.localFrame).toBeGreaterThanOrEqual(5);

    // Dribble run touch phase cadence at 1x (8-frame cycle, frame 0 = touch contact)
    const dribbleFrames = [0.03, 0.16, 0.28, 0.41, 0.53, 0.66, 0.78, 0.91].map(
      (phase) =>
        resolveAgentSpriteFrame(
          {
            spriteAction: 'dribble_run',
            spriteAnimTimer: 0.2,
            facingRight: true,
            dribbleTouchPhase: phase,
          },
          1,
        ).localFrame,
    );
    expect(dribbleFrames).toEqual([0, 2, 4, 6, 8, 10, 12, 14]); // v13.0: 16-frame gait
  });

  it('4. 1,775-player DB appearances, 4-tone hue-shifting, 14 hairs (front & side), 6 skins, 8 hair colors, and 5 eyes are all visually distinct', () => {
    const baseHex = '#2563eb';
    const hiHex = hueShiftHighlight(baseHex);
    const midHex = hueShiftMidShade(baseHex);
    const deepHex = hueShiftDeepShade(baseHex);
    expect(new Set([baseHex, hiHex, midHex, deepHex]).size).toBe(4);

    const haaland = ALL_PLAYERS.find((p) => p.id === 'act-006')!;
    const haalandApp = resolvePlayerAppearance(haaland);

    const curlyShortApp = makePlayerAppearance('S', 4, 'curly', 'dark_brown', 'sharp');
    const baldMidApp = makePlayerAppearance('M', 5, 'bald', 'black', 'gentle');
    const dyedBraidsApp = makePlayerAppearance(
      'M',
      6,
      'braids',
      'dyed_highlight',
      'wide',
    );

    const sampleInputs = [
      {
        playerId: haaland.id,
        appearance: haalandApp,
        kitPrimary: '#6cabdd',
        kitSecondary: '#ffffff',
        isGk: false,
      },
      {
        playerId: 'p-curly-s',
        appearance: curlyShortApp,
        kitPrimary: '#6cabdd',
        kitSecondary: '#ffffff',
        isGk: false,
      },
      {
        playerId: 'p-bald-m',
        appearance: baldMidApp,
        kitPrimary: '#6cabdd',
        kitSecondary: '#ffffff',
        isGk: false,
      },
      {
        playerId: 'p-dyed-braids',
        appearance: dyedBraidsApp,
        kitPrimary: '#6cabdd',
        kitSecondary: '#ffffff',
        isGk: false,
      },
      {
        playerId: 'p-gk-gloves',
        appearance: baldMidApp,
        kitPrimary: '#6cabdd',
        kitSecondary: '#ffffff',
        isGk: true,
      },
    ];

    const hashes = new Set<number>();
    // v12.31.0 8-yaw spin: +6 is the straight front view (both eyes), +2 the straight back view
    const frontFrame = PITCH_SPRITE_ACTION_SPECS.skill_spin.startFrame + 6;
    const backFrame = PITCH_SPRITE_ACTION_SPECS.skill_spin.startFrame + 2;
    for (const input of sampleInputs) {
      for (const frameIndex of [0, backFrame, frontFrame]) {
        const g = bakePitchPlayerFrameGrid({ ...input, frameIndex });
        const bounds = computePixelGridBounds(g);
        expect(bounds.outlineCount).toBeGreaterThan(30);
        if (frameIndex === 0) {
          hashes.add(hashPixelGrid(g));
        }
      }
    }
    expect(hashes.size).toBe(sampleInputs.length);

    // Every one of the 14 hairstyles produces a distinct hash on BOTH front & side views
    const frontHairHashes = new Set<number>();
    const sideHairHashes = new Set<number>();
    for (const hairStyle of PLAYER_HAIR_STYLE_IDS) {
      frontHairHashes.add(
        hashPixelGrid(
          bakePitchPlayerFrameGrid({
            frameIndex: frontFrame,
            appearance: makePlayerAppearance('M', 2, hairStyle, 'blonde', 'normal'),
            kitPrimary: '#dc2626',
            kitSecondary: '#ffffff',
            isGk: false,
          }),
        ),
      );
      sideHairHashes.add(
        hashPixelGrid(
          bakePitchPlayerFrameGrid({
            frameIndex: 0,
            appearance: makePlayerAppearance('M', 2, hairStyle, 'blonde', 'normal'),
            kitPrimary: '#dc2626',
            kitSecondary: '#ffffff',
            isGk: false,
          }),
        ),
      );
    }
    expect(frontHairHashes.size).toBe(PLAYER_HAIR_STYLE_IDS.length);
    expect(sideHairHashes.size).toBe(PLAYER_HAIR_STYLE_IDS.length);

    // All 6 skin tones, 8 hair colors, and 5 eye styles render cleanly and distinctly
    const skinHashes = new Set(
      PLAYER_SKIN_TONES.map((skin) =>
        hashPixelGrid(
          bakePitchPlayerFrameGrid({
            frameIndex: frontFrame,
            appearance: makePlayerAppearance('M', skin, 'short_neat', 'black', 'normal'),
            kitPrimary: '#dc2626',
            kitSecondary: '#ffffff',
            isGk: false,
          }),
        ),
      ),
    );
    expect(skinHashes.size).toBe(PLAYER_SKIN_TONES.length);

    const hairColorHashes = new Set(
      PLAYER_HAIR_COLOR_IDS.map((hairColor) =>
        hashPixelGrid(
          bakePitchPlayerFrameGrid({
            frameIndex: frontFrame,
            appearance: makePlayerAppearance('M', 2, 'short_neat', hairColor, 'normal'),
            kitPrimary: '#dc2626',
            kitSecondary: '#ffffff',
            isGk: false,
          }),
        ),
      ),
    );
    expect(hairColorHashes.size).toBe(PLAYER_HAIR_COLOR_IDS.length);

    const eyeHashes = new Set(
      PLAYER_EYE_STYLE_IDS.map((eyeStyle) =>
        hashPixelGrid(
          bakePitchPlayerFrameGrid({
            frameIndex: frontFrame,
            appearance: makePlayerAppearance('M', 2, 'short_neat', 'black', eyeStyle),
            kitPrimary: '#dc2626',
            kitSecondary: '#ffffff',
            isGk: false,
          }),
        ),
      ),
    );
    expect(eyeHashes.size).toBe(PLAYER_EYE_STYLE_IDS.length);
  });

  it('5. PitchFxPool removes blurry rectangle ghost shape, covers 12 cues + field + 4 role FX, wraps at 72 slots with 0 GC, and throttles 2x/4x', () => {
    for (const spec of Object.values(PITCH_FX_VISUAL_REGISTRY)) {
      expect(spec.shape as string).not.toBe('ghost');
    }

    const allKinds = getAllSupportedPitchFxKinds();
    const activeCueCount = PITCH_FX_CUE_IDS.filter((c) => c !== 'none').length;
    expect(activeCueCount).toBe(12);
    expect(PITCH_ROLE_FX_KINDS).toHaveLength(4);
    expect(allKinds).toHaveLength(
      12 + PITCH_FIELD_FX_KINDS.length + PITCH_ROLE_FX_KINDS.length,
    );

    const pool = new PitchFxPool();
    expect(pool.capacity).toBe(MAX_PITCH_FX_SLOTS);
    expect(pool.getSlots()).toHaveLength(MAX_PITCH_FX_SLOTS);

    const slotRefs = [...pool.getSlots()];
    for (const kind of allKinds) {
      expect(PITCH_FX_VISUAL_REGISTRY[kind]).toBeDefined();
      const spawned = pool.spawn({
        kind,
        x: 0.5,
        y: 0.5,
        speedMult: 1,
      });
      expect(spawned).toBeGreaterThan(0);
    }

    expect(
      pool.spawnFromCue('none', { x: 0.5, y: 0.5, speedMult: 1 }),
    ).toBe(0);

    for (let i = 0; i < 40; i += 1) {
      pool.spawnFromCue('volley_spark', {
        x: 0.7,
        y: 0.5,
        speedMult: 1,
      });
    }
    expect(pool.getSlots()).toHaveLength(MAX_PITCH_FX_SLOTS);
    expect(pool.getActiveCount()).toBe(MAX_PITCH_FX_SLOTS);
    pool.getSlots().forEach((slot, idx) => {
      expect(slot).toBe(slotRefs[idx]);
    });

    pool.step(2.0);
    expect(pool.getActiveCount()).toBe(0);

    for (const kind of allKinds) {
      const s4 = pool.spawn({ kind, x: 0.5, y: 0.5, speedMult: 4 });
      // v12.58: 4x stays light - only the strike arc / header shock / goal and save bursts, one each
      expect(s4).toBe(PITCH_FX_4X_LIGHT_KINDS.has(kind) ? 1 : 0);
    }
    expect(pool.getActiveCount()).toBe([...allKinds].filter((k) => PITCH_FX_4X_LIGHT_KINDS.has(k)).length);

    const pool1x = new PitchFxPool();
    const pool2x = new PitchFxPool();
    let count1x = 0;
    let count2x = 0;
    for (let i = 0; i < 20; i += 1) {
      count1x += pool1x.spawn({ kind: 'power_streak', x: 0.6, y: 0.4, speedMult: 1 });
      count2x += pool2x.spawn({ kind: 'power_streak', x: 0.6, y: 0.4, speedMult: 2 });
    }
    expect(count2x).toBe(Math.floor(count1x * 0.5));

    let skid1x = 0;
    let skid2x = 0;
    for (let i = 0; i < 20; i += 1) {
      skid1x += pool1x.spawn({ kind: 'skid_mark', x: 0.5, y: 0.5, speedMult: 1 });
      skid2x += pool2x.spawn({ kind: 'skid_mark', x: 0.5, y: 0.5, speedMult: 2 });
    }
    expect(skid2x).toBe(skid1x * 0.5);
  });

  it('6. resolveAgentSpriteFrame honors 2x/4x Hz caps and PitchSpriteSheetCache bakes 11904x128 strips with live-sub key isolation & dispose()', { timeout: 60_000 }, () => {
    for (const action of PITCH_SPRITE_ACTIONS) {
      for (const facingRight of [true, false]) {
        for (let t = 0; t < 2.0; t += 0.13) {
          const resolved = resolveAgentSpriteFrame(
            {
              spriteAction: action,
              spriteAnimTimer: t,
              facingRight,
              vx:
                action === 'sprint' ||
                action === 'dribble_run' ||
                action === 'jog'
                  ? 0.25
                  : 0,
              vy: 0,
            },
            1,
          );
          expect(resolved.action).toBe(action);
          expect(resolved.frameIndex).toBeGreaterThanOrEqual(0);
          expect(resolved.frameIndex).toBeLessThan(PITCH_SPRITE_FRAME_COUNT);
          expect(resolved.row).toBe(facingRight ? 0 : 1);
          const spec = PITCH_SPRITE_ACTION_SPECS[action];
          expect(resolved.frameIndex).toBeGreaterThanOrEqual(spec.startFrame);
          expect(resolved.frameIndex).toBeLessThan(
            spec.startFrame + spec.frameCount,
          );
        }
      }
    }

    const jogRes = resolveAgentSpriteFrame(
      { spriteAction: 'jog', spriteAnimTimer: 0.4, facingRight: true, vx: 0.1, vy: 0 },
      1,
    );
    const dribbleRes = resolveAgentSpriteFrame(
      { spriteAction: 'dribble_run', spriteAnimTimer: 0.4, facingRight: true, vx: 0.14, vy: 0 },
      1,
    );
    const sprintRes = resolveAgentSpriteFrame(
      { spriteAction: 'sprint', spriteAnimTimer: 0.4, facingRight: true, vx: 0.2, vy: 0 },
      1,
    );
    expect(sprintRes.effectiveHz).toBeGreaterThan(dribbleRes.effectiveHz);
    expect(dribbleRes.effectiveHz).toBeGreaterThan(jogRes.effectiveHz);

    const run2x = resolveAgentSpriteFrame(
      { spriteAction: 'sprint', spriteAnimTimer: 0.5, facingRight: true, vx: 0.35, vy: 0 },
      2,
    );
    const run4x = resolveAgentSpriteFrame(
      { spriteAction: 'sprint', spriteAnimTimer: 0.5, facingRight: true, vx: 0.35, vy: 0 },
      4,
    );
    // v12.38.0 caps: 2x 28 -> 32Hz, 4x 12 -> 16Hz
    expect(run2x.effectiveHz).toBeLessThanOrEqual(PITCH_SPRITE_MAX_HZ_2X);
    expect(run4x.effectiveHz).toBeLessThanOrEqual(PITCH_SPRITE_MAX_HZ_FAST);

    const mockFactory = createMockCanvasFactory();
    const cache = new PitchSpriteSheetCache({
      createCanvas: mockFactory.createCanvas,
    });

    const starterKey = makePitchSpriteCacheKey('starter-8', '#ef4444', '#ffffff', false);
    const subKey = makePitchSpriteCacheKey('sub-19', '#ef4444', '#ffffff', false);
    expect(starterKey).not.toBe(subKey);

    const starterEntry = cache.getOrBake({
      playerId: 'starter-8',
      kitPrimary: '#ef4444',
      kitSecondary: '#ffffff',
      isGk: false,
      appearance: makePlayerAppearance('S', 1, 'parted', 'blonde', 'normal'),
    });
    const starterRepeat = cache.getOrBake({
      playerId: 'starter-8',
      kitPrimary: '#ef4444',
      kitSecondary: '#ffffff',
      isGk: false,
    });
    expect(starterRepeat).toBe(starterEntry);

    const subEntry = cache.getOrBake({
      playerId: 'sub-19',
      kitPrimary: '#ef4444',
      kitSecondary: '#ffffff',
      isGk: false,
      appearance: makePlayerAppearance('L', 5, 'afro', 'black', 'sharp'),
    });
    expect(subEntry).not.toBe(starterEntry);
    expect(subEntry.heightTier).toBe('L');
    expect(starterEntry.heightTier).toBe('S');
    expect(cache.size).toBe(2);
    expect(mockFactory.created[0].width).toBe(PITCH_SPRITE_STRIP_W);
    expect(mockFactory.created[0].height).toBe(PITCH_SPRITE_STRIP_H);
    expect(mockFactory.created[0].imageSmoothingEnabledHistory).toContain(false);
    expect(mockFactory.created[0].fillRectCalls).toBeGreaterThan(500);

    const targetCanvas = mockFactory.createCanvas(320, 200);
    const targetCtx = targetCanvas.getContext('2d')!;
    const drawn = drawBakedPitchSpriteFrame(
      targetCtx,
      subEntry,
      subEntry.frameGrids.length - 1,
      0,
      120,
      90,
      0.98,
    );
    expect(drawn).toBe(true);
    drawPitchFootIndicator(targetCtx, {
      x: 120,
      y: 90,
      radiusPx: 11,
      teamColor: '#ef4444',
      isGk: false,
      isFocalPoint: true,
      isCarrier: true,
      facingAngle: 0.4,
      staminaPct: 48,
    });
    const fxPool = new PitchFxPool();
    for (const kind of getAllSupportedPitchFxKinds()) {
      fxPool.spawn({ kind, x: 0.5, y: 0.5, speedMult: 1 });
    }
    fxPool.step(0.05);
    fxPool.draw(targetCtx, (nx, ny, nz) => ({ x: nx * 320, y: ny * 200 - nz * 10 }), 1.5);

    cache.dispose();
    expect(cache.size).toBe(0);
    expect(mockFactory.created[0].width).toBe(0);
    expect(mockFactory.created[0].height).toBe(0);
    expect(mockFactory.created[1].width).toBe(0);
    expect(mockFactory.created[1].height).toBe(0);
  });

  it('7. Phase A polish: launchBallisticShot triggers signature Korean callout labels cleanly', () => {
    const homePlayers = makeTestPlayersForPitch(0);
    const awayPlayers = makeTestPlayersForPitch(1);
    const sim = createPitchSimState({
      seed: 'phase-b-callout-polish',
      homeTeamId: 'home-club',
      awayTeamId: 'away-club',
      home: {
        formation: '4-3-3',
        tactic: 'possession',
        starters: homePlayers,
        chemistry: calculateChemistry('4-3-3', homePlayers, 'possession', 'tiki_taka'),
        managerTraitId: 'tiki_taka',
        managerOvr: 88,
      },
      away: {
        formation: '4-3-3',
        tactic: 'balanced',
        starters: awayPlayers,
        chemistry: calculateChemistry('4-3-3', awayPlayers, 'balanced', null),
        managerTraitId: null,
        managerOvr: 82,
      },
      targetHomePossession: 52,
      homeShotsTarget: 12,
      awayShotsTarget: 10,
      homeXgTarget: 1.5,
      awayXgTarget: 1.2,
      events: indexMatchEventsWithStableKeys([]).map(({ key, ev }) => ({
        key,
        event: ev,
      })),
      half: 1,
      startMinute: 1,
      endMinute: 45,
      homeGoalsSoFar: 0,
      awayGoalsSoFar: 0,
    });

    const expectedCallouts: Record<
      'trivela_curler' | 'knuckleball' | 'chip_lob' | 'first_time_volley' | 'finesse_curler',
      string
    > = {
      trivela_curler: '트리벨라!',
      knuckleball: '무회전 너클!',
      chip_lob: '칩슛!',
      first_time_volley: '논스톱 발리!',
      finesse_curler: '감아차기!',
    };

    const readCalloutLabel = (s: { activeCallout: { label: string } | null }) =>
      s.activeCallout?.label;
    const shooter = sim.homeAgents[9];
    const styles = Object.keys(expectedCallouts) as (keyof typeof expectedCallouts)[];
    for (const style of styles) {
      sim.activeCallout = null;
      const rngBefore = sim.rngState;
      launchBallisticShot({
        state: sim,
        shotStyle: style as PitchShotStyleId,
        shooter,
        fromX: 0.78,
        fromY: 0.42,
        toX: 0.99,
        toY: 0.5,
        targetTeamIsHome: false,
        targetIdx: 0,
      });
      expect(sim.rngState).toBe(rngBefore);
      const actualLabel = readCalloutLabel(sim);
      expect(actualLabel).toBe(
        SIGNATURE_SHOT_CALLOUT_LABELS[style],
      );
      expect(actualLabel).toBe(expectedCallouts[style]);
    }
  });

  it('8. v12.34 16x16 8-frame rolling pixel football strip (128x16) & slide_tackle horizontal reach', () => {
    const app = makePlayerAppearance('M', 2, 'two_block', 'black', 'normal');
    const sprintSpec = PITCH_SPRITE_ACTION_SPECS.sprint;
    const sprintHashes = new Set<number>();
    for (let i = 0; i < sprintSpec.frameCount; i += 1) {
      const grid = bakePitchPlayerFrameGrid({
        frameIndex: sprintSpec.startFrame + i,
        appearance: app,
        kitPrimary: '#ef4444',
        kitSecondary: '#ffffff',
        isGk: false,
      });
      const b = computePixelGridBounds(grid);
      // v12.33: the run's flight phase lifts the whole figure by its bob (soles never sink)
      expect(b.maxY).toBe(PITCH_SPRITE_FOOT_Y + 1 - sprintSpec.frames[i].bobLift);
      expect(b.maxX - b.minX).toBeGreaterThanOrEqual(14);
      sprintHashes.add(hashPixelGrid(grid));
    }
    expect(sprintHashes.size).toBe(16); // v13.0: 8 -> 16

    // Slide tackle full-extension frame reaches wide along the turf cleanly inside 52x52
    const slideGrid = bakePitchPlayerFrameGrid({
      frameIndex: PITCH_SPRITE_ACTION_SPECS.slide_tackle.startFrame + 3,
      appearance: app,
      kitPrimary: '#ef4444',
      kitSecondary: '#ffffff',
      isGk: false,
    });
    const slideBounds = computePixelGridBounds(slideGrid);
    expect(slideBounds.maxX - slideBounds.minX).toBeGreaterThanOrEqual(24);
    expect(slideBounds.maxY).toBe(PITCH_SPRITE_FOOT_Y + 1);

    // Prebaked 16x16 rolling classic pixel football (128x16 strip)
    expect(PITCH_BALL_CELL_SIZE).toBe(16);
    expect(PITCH_BALL_FRAME_COUNT).toBe(8);
    expect(PITCH_BALL_STRIP_W).toBe(128);
    expect(PITCH_BALL_STRIP_H).toBe(16);

    const ballFrames = bakePixelBallAllFrameGrids();
    expect(ballFrames).toHaveLength(8);
    const ballHashes = new Set<number>();
    for (const bf of ballFrames) {
      const bounds = computePixelGridBounds(bf);
      expect(bounds.pixelCount).toBeGreaterThanOrEqual(190);
      let ballOutline = 0;
      for (let y = 0; y < bf.h; y += 1) {
        for (let x = 0; x < bf.w; x += 1) if (bf.get(x, y) === '#141016') ballOutline += 1;
      }
      expect(ballOutline).toBeGreaterThanOrEqual(32);
      expect(bounds.minX).toBe(0);
      expect(bounds.maxX).toBe(15);
      expect(bounds.minY).toBe(0);
      expect(bounds.maxY).toBe(15);
      ballHashes.add(hashPixelGrid(bf));
    }
    expect(ballHashes.size).toBe(8);

    const mockFactory = createMockCanvasFactory();
    const ballStrip = bakePixelBallStrip(mockFactory.createCanvas);
    expect(mockFactory.created[0].width).toBe(128);
    expect(mockFactory.created[0].height).toBe(16);
    expect(mockFactory.created[0].imageSmoothingEnabledHistory).toContain(false);

    const targetCanvas = mockFactory.createCanvas(160, 120);
    const targetCtx = targetCanvas.getContext('2d')!;
    expect(drawBakedPixelBall(targetCtx, ballStrip, 2, 80, 60, 0.25, 2.2)).toBe(true);

    ballStrip.dispose();
    expect(mockFactory.created[0].width).toBe(0);
    expect(mockFactory.created[0].height).toBe(0);
  });
});
