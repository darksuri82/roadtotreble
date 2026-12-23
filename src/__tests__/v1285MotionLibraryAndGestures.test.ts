import { describe, expect, it } from 'vitest';
import pitchSdSpriteRigSrc from '../engine/pitchSdSpriteRig.ts?raw';
import pitchMotionDressSrc from '../engine/pitchMotionDress.ts?raw';
import pitchMotionEmotesSrc from '../engine/pitchMotionEmotes.ts?raw';
import pitchSimEngineSrc from '../engine/pitchSimEngine.ts?raw';
import pitchSkillBallPhysicsSrc from '../engine/pitchSkillBallPhysics.ts?raw';
import pitchGoalkeeperEngineSrc from '../engine/pitchGoalkeeperEngine.ts?raw';
import pitchTacticalAiEngineSrc from '../engine/pitchTacticalAiEngine.ts?raw';
import pitchStadiumRendererSrc from '../engine/pitchStadiumRenderer.ts?raw';
import { FORMATIONS } from '../data/formations';
import { calculateChemistry } from '../engine/chemistryEngine';
import { ALL_PLAYERS, buildAiClubRoster, LEAGUES } from '../engine/dataLoader';
import type { PixelGrid } from '../engine/clubhouseCharacterSprites';
import {
  guardTouchVelocityInsideLines,
  predictTouchRestPoint,
  resolveLineDecisionLeadSec,
  resolveLineGuardMargins,
  resolveSecondsToLineBand,
} from '../engine/pitchLineAwareness';
import { MOTION_DRESS_CONFIG, MOTION_DRESS_TIMER_RATE } from '../engine/pitchMotionDress';
import {
  EMOTE_DRAW_MAX_MS,
  EMOTE_LOOP_HOLD_SEC,
  EMOTE_MAN_GAP_SEC,
  isMotionEmoteLoop,
  isMotionEmoteShown,
  MOTION_EMOTE_CONFIG,
  resolveEmoteHoldSec,
} from '../engine/pitchMotionEmotes';
import {
  isV1285Emote,
  isV1285Motion,
  resolveCarrierMotionVariant,
  resolveDefensiveHeaderBody,
  resolveDuelSwerveBody,
  resolveFirstTouchBodyVariant,
  resolveKeeperPunchBody,
  resolveKeeperSaveBodyVariant,
  resolveLineFoldBody,
  resolvePassBodyVariant,
  resolveShotBodyVariant,
  resolveTackleBodyVariant,
  V1285_EMOTE_FAMILIES,
  V1285_EMOTE_SEC,
  V1285_EMOTES,
  V1285_MOTION_FAMILIES,
  V1285_MOTION_LOCK_SEC,
  V1285_MOTIONS,
  V1285_SCORER_CELEBRATIONS,
} from '../engine/pitchMotionLibrary';
import type {
  CarrierMotionContext,
  FirstTouchBodyContext,
  PassBodyContext,
  ShotBodyContext,
} from '../engine/pitchMotionLibrary';
import {
  bakePitchPlayerFrameGrid,
  computePixelGridBounds,
  createMotionDrawView,
  hashPixelGrid,
  MATE_CLAP_CELEBRATION_SHARE,
  PITCH_SPRITE_ACTION_SPECS,
  PITCH_SPRITE_ESSENTIAL_ACTIONS,
  PITCH_SPRITE_ON_DEMAND_ACTIONS,
  PitchSpriteSheetCache,
  resolveCelebrationDisplayAction,
  resolveMotionDrawView,
} from '../engine/pitchPixelSprites';
import type { PitchSpriteBakeRequest, PitchSpriteStripCanvas } from '../engine/pitchPixelSprites';
import { createPitchSimState, FIXED_DT, stepPitchSim } from '../engine/pitchSimEngine';
import { PITCH_SPRITE_ACTIONS } from '../engine/pitchSimTypes';
import type { PitchSimState, PitchSimTeamInput, PitchSpriteAction, PlayerAgentState } from '../engine/pitchSimTypes';
import { TIMED_RUN_START_MAX_BEYOND } from '../engine/pitchTacticalAiEngine';
import { makePlayerAppearance } from '../types/appearance';
import type { TacticId } from '../types/league';
import type { Player } from '../types/player';

// ============================================================================
// Helpers
// ============================================================================

const FORMS = ['4-3-3', '4-2-3-1', '3-5-2'] as const;
const TACTICS: TacticId[] = ['balanced', 'possession', 'counter', 'gegenpressing', 'wingplay'];

function squad(form: (typeof FORMS)[number], lo: number, hi: number, salt: number): Player[] {
  const used = new Set<string>();
  return FORMATIONS[form].slots.map((slot, idx) => {
    const pool = ALL_PLAYERS.filter((p) => p.ovr >= lo && p.ovr < hi);
    const cands = pool.filter((p) => !used.has(p.id) && p.mainPositions?.[0] === slot.subPosition);
    const pick =
      cands[(salt * 7 + idx) % Math.max(1, cands.length)] ??
      pool.find((p) => !used.has(p.id) && p.position === slot.position) ??
      ALL_PLAYERS[idx];
    used.add(pick.id);
    return pick;
  });
}

function makeHalf(seedIdx: number, tag: string): PitchSimState {
  const form = FORMS[seedIdx % FORMS.length];
  const tactic = TACTICS[seedIdx % TACTICS.length];
  const mine = squad(form, 76 + (seedIdx % 3) * 4, 92, seedIdx);
  const league = LEAGUES[seedIdx % LEAGUES.length];
  const opp = league.clubs[(seedIdx * 5) % league.clubs.length];
  const oppStarters = buildAiClubRoster(opp, league.id).slice(0, 11);
  const home: PitchSimTeamInput = {
    formation: form,
    tactic,
    starters: mine,
    chemistry: calculateChemistry(form, mine, tactic, null),
    managerTraitId: null,
    managerOvr: 84,
    enteredAtMinute: {},
  };
  const away: PitchSimTeamInput = {
    formation: '4-3-3',
    tactic: TACTICS[(seedIdx + 2) % TACTICS.length],
    starters: oppStarters,
    chemistry: calculateChemistry('4-3-3', oppStarters, 'balanced', null),
    managerTraitId: null,
    managerOvr: 82,
    enteredAtMinute: {},
  };
  return createPitchSimState({
    seed: `${tag}-${seedIdx}`,
    homeTeamId: 'user',
    awayTeamId: opp.id,
    home,
    away,
    startMinute: 0,
    endMinute: 45,
    half: 1,
    targetHomePossession: 52,
    homeShotsTarget: 6,
    awayShotsTarget: 5,
    homeShotsOnTargetTarget: 3,
    awayShotsOnTargetTarget: 2,
    homeXgTarget: 0.62,
    awayXgTarget: 0.45,
    homeGoalsSoFar: 0,
    awayGoalsSoFar: 0,
    liveResolve: true,
    events: [],
    preHandledKeys: [],
  });
}

const MAX_TICKS = 60 * 60 * 30;

function countComponents4(grid: PixelGrid): number {
  const seen = new Uint8Array(grid.w * grid.h);
  let count = 0;
  for (let y = 0; y < grid.h; y += 1) {
    for (let x = 0; x < grid.w; x += 1) {
      if (!grid.get(x, y) || seen[y * grid.w + x]) continue;
      count += 1;
      const stack = [[x, y]];
      seen[y * grid.w + x] = 1;
      while (stack.length > 0) {
        const [cx, cy] = stack.pop() as number[];
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= grid.w || ny >= grid.h) continue;
          if (!grid.get(nx, ny) || seen[ny * grid.w + nx]) continue;
          seen[ny * grid.w + nx] = 1;
          stack.push([nx, ny]);
        }
      }
    }
  }
  return count;
}

function nullCanvasFactory() {
  const createCanvas = (w: number, h: number): PitchSpriteStripCanvas => {
    let width = w;
    let height = h;
    const ctx = {
      imageSmoothingEnabled: true,
      fillStyle: '#000',
      clearRect: () => undefined,
      fillRect: () => undefined,
      drawImage: () => undefined,
      createImageData: (iw: number, ih: number) => ({ width: iw, height: ih, data: new Uint8ClampedArray(iw * ih * 4) }),
      putImageData: () => undefined,
    };
    return {
      get width() {
        return width;
      },
      set width(v: number) {
        width = v;
      },
      get height() {
        return height;
      },
      set height(v: number) {
        height = v;
      },
      getContext: () => ctx as unknown as CanvasRenderingContext2D,
    };
  };
  return { createCanvas };
}

const REF_LOOK = makePlayerAppearance('M', 3, 'short_neat', 'dark_brown', 'normal');

function bakeFrame(frameIndex: number, tier: 'S' | 'M' | 'L' = 'M', isGk = false): PixelGrid {
  return bakePitchPlayerFrameGrid({
    frameIndex,
    appearance: tier === 'M' ? REF_LOOK : makePlayerAppearance(tier, 3, 'short_neat', 'dark_brown', 'normal'),
    kitPrimary: isGk ? '#16a34a' : '#c8102e',
    kitSecondary: '#ffffff',
    isGk,
    playerId: 'v1285-ref',
  });
}

function speedMs(a: Pick<PlayerAgentState, 'vx' | 'vy'>): number {
  return Math.hypot(a.vx * 105, a.vy * 68);
}

function shot(over: Partial<ShotBodyContext>): ShotBodyContext {
  return {
    shotStyle: 'power_drive',
    basePose: 'power_kick',
    strikeZ: 0,
    distM: 18,
    nearestDefM: 4,
    keeperGapM: 14,
    firstTime: false,
    fromCutback: false,
    incomingAlongCos: 0.9,
    incomingSpeedMs: 6,
    sho: 80,
    dri: 78,
    u: 0.5,
    ...over,
  };
}

function pass(over: Partial<PassBodyContext>): PassBodyContext {
  return {
    basePose: 'pass_kick',
    flightType: 'ground_pass',
    distM: 18,
    passerDepth: 0.5,
    passerWide: 0.1,
    backward: false,
    maxArcZ: 0,
    firstTime: false,
    backToGoalPressed: false,
    clearance: false,
    u: 0.5,
    ...over,
  };
}

function touch(over: Partial<FirstTouchBodyContext>): FirstTouchBodyContext {
  return {
    basePose: 'receive_trap',
    turn: false,
    receiveZ: 0,
    backToAttack: false,
    nearestOppM: 9,
    oppOnBack: false,
    onTheRun: false,
    openBody: false,
    dri: 78,
    eliteTechnician: false,
    clumsy: false,
    u: 0.3,
    ...over,
  };
}

function carry(over: Partial<CarrierMotionContext>): CarrierMotionContext {
  return {
    actionId: 'uni_carry',
    backToAttack: false,
    nearestOppM: 9,
    secondOppM: 14,
    oppOnBack: false,
    oppAlongside: false,
    oppsEitherSide: false,
    depth: 0.5,
    wide: 0.05,
    secondsToLine: Number.POSITIVE_INFINITY,
    inwardTurn: 0,
    speedMs: 5,
    nearestAheadM: -3,
    dri: 80,
    u: 0.2,
    ...over,
  };
}

// ============================================================================
// 1. The registry: 52 library bodies in 7 families, 18 small gestures on top
// ============================================================================

describe('v12.85.0 the motion library and the small gestures', () => {
  it('1. 52 library motions across first touch, dribble, shield, shot, pass, defending and keeper; 18 gestures besides', () => {
    expect(Object.keys(V1285_MOTION_FAMILIES)).toEqual([
      'first_touch',
      'dribble',
      'shield',
      'shooting',
      'passing',
      'defending',
      'keeper',
    ]);
    expect(V1285_MOTIONS.length).toBe(52);
    expect(new Set(V1285_MOTIONS).size).toBe(52);
    for (const fam of Object.values(V1285_MOTION_FAMILIES)) expect(fam.length).toBeGreaterThanOrEqual(5);
    // the gestures are counted apart: none of them is one of the 52
    expect(Object.keys(V1285_EMOTE_FAMILIES)).toEqual(['reaction', 'celebration', 'command', 'teammate']);
    expect(V1285_EMOTES.length).toBe(18);
    for (const e of V1285_EMOTES) {
      expect(isV1285Motion(e), e).toBe(false);
      expect(isV1285Emote(e), e).toBe(true);
    }
    for (const m of V1285_MOTIONS) expect(isV1285Emote(m), m).toBe(false);
    // every body is a registered action, baked on demand only, with a sane lock / strip length
    for (const action of [...V1285_MOTIONS, ...V1285_EMOTES]) {
      expect(PITCH_SPRITE_ACTIONS, action).toContain(action);
      expect(PITCH_SPRITE_ON_DEMAND_ACTIONS, action).toContain(action);
      expect(PITCH_SPRITE_ESSENTIAL_ACTIONS, action).not.toContain(action);
      expect([6, 8, 10], action).toContain(PITCH_SPRITE_ACTION_SPECS[action].frameCount);
    }
    for (const m of V1285_MOTIONS) {
      expect(V1285_MOTION_LOCK_SEC[m], m).toBeGreaterThan(0.2);
      expect(V1285_MOTION_LOCK_SEC[m], m).toBeLessThan(1.6);
    }
    for (const e of V1285_EMOTES) {
      expect(PITCH_SPRITE_ACTION_SPECS[e].durationSec, e).toBeCloseTo(V1285_EMOTE_SEC[e], 2);
      expect(PITCH_SPRITE_ACTION_SPECS[e].loop, e).toBe(isMotionEmoteLoop(e));
    }
    // only the four celebration runs loop
    expect(V1285_EMOTES.filter(isMotionEmoteLoop)).toEqual([
      'celebrate_fist_pump',
      'celebrate_airplane',
      'celebrate_point_sky',
      'celebrate_teammate_clap',
    ]);
  });

  it('2. every frame of the 70 new bodies is one 4-connected figure in S / M / L, no frame repeats its neighbour', () => {
    const firsts = new Map<number, PitchSpriteAction>();
    for (const action of [...V1285_MOTIONS, ...V1285_EMOTES]) {
      const spec = PITCH_SPRITE_ACTION_SPECS[action];
      const isGk = action.startsWith('gk_');
      for (const tier of ['S', 'M', 'L'] as const) {
        const hashes: number[] = [];
        for (let f = 0; f < spec.frameCount; f += 1) {
          const grid = bakeFrame(spec.startFrame + f, tier, isGk);
          expect(countComponents4(grid), `${action}#${f} ${tier}`).toBe(1);
          hashes.push(hashPixelGrid(grid));
        }
        for (let f = 1; f < hashes.length; f += 1) expect(hashes[f], `${action} ${f - 1}->${f} ${tier}`).not.toBe(hashes[f - 1]);
        if (spec.loop) expect(hashes[0], `${action} loop seam ${tier}`).not.toBe(hashes[hashes.length - 1]);
        if (tier === 'M') {
          const prev = firsts.get(hashes[0]);
          expect(prev, `${action} starts on the same frame as ${prev}`).toBeUndefined();
          firsts.set(hashes[0], action);
        }
      }
      // it reads at 1:1: the figure keeps a full body height in every frame (nothing cut off the cell)
      for (let f = 0; f < spec.frameCount; f += 1) {
        const b = computePixelGridBounds(bakeFrame(spec.startFrame + f, 'M', isGk));
        expect(b.maxY - b.minY + 1, `${action}#${f} height`).toBeGreaterThanOrEqual(22);
        expect(b.minX, `${action}#${f} left`).toBeGreaterThan(0);
        expect(b.minY, `${action}#${f} top`).toBeGreaterThan(0);
      }
    }
  }, 120_000);

  it('3. the bodies stay off the kick-off prewarm (< 40 ms) and one bakes in a few ms the first time it is drawn', () => {
    const reqs: PitchSpriteBakeRequest[] = Array.from({ length: 22 }, (_, i) => ({
      playerId: `v1285-p${i}`,
      kitPrimary: i < 11 ? '#c8102e' : '#1d4ed8',
      kitSecondary: '#ffffff',
      isGk: i === 0 || i === 11,
      appearance: makePlayerAppearance((['S', 'M', 'L'] as const)[i % 3], ([1, 2, 3, 4, 5, 6] as const)[i % 6], 'short_neat', 'dark_brown', 'normal'),
    }));
    let best = Number.POSITIVE_INFINITY;
    for (let run = 0; run < 3; run += 1) {
      const cache = new PitchSpriteSheetCache({ lazy: true, createCanvas: nullCanvasFactory().createCanvas });
      const t0 = performance.now();
      cache.prewarmEssentialSync(reqs, 0);
      best = Math.min(best, performance.now() - t0);
      cache.dispose();
    }
    expect(best).toBeLessThan(40);
    const cache = new PitchSpriteSheetCache({ lazy: true, createCanvas: nullCanvasFactory().createCanvas });
    const runner = cache.getOrBake(reqs[4]);
    let guard = 0;
    while (cache.stepBackgroundBake(8) > 0 && guard < 5000) guard += 1;
    for (const action of [...V1285_MOTIONS, ...V1285_EMOTES]) {
      expect(runner.isFrameBaked?.(PITCH_SPRITE_ACTION_SPECS[action].startFrame), action).toBe(false);
    }
    let worst = 0;
    for (const action of ['shot_power_laces', 'react_hands_on_head', 'celebrate_airplane'] as const) {
      const spec = PITCH_SPRITE_ACTION_SPECS[action];
      const t0 = performance.now();
      for (let f = 0; f < spec.frameCount; f += 1) runner.ensureFrame?.(spec.startFrame + f);
      worst = Math.max(worst, performance.now() - t0);
      for (let f = 0; f < spec.frameCount; f += 1) expect(runner.isFrameBaked?.(spec.startFrame + f)).toBe(true);
    }
    expect(worst).toBeLessThan(25);
    cache.dispose();
  });

  // ==========================================================================
  // 4. The resolvers: each body only where it belongs
  // ==========================================================================

  it('4. shots: the toe-poke under pressure, the stretch at the back post, the glancing header across, the laces', () => {
    expect(resolveShotBodyVariant(shot({ distM: 7, nearestDefM: 0.8, keeperGapM: 2.5, u: 0.2 }))).toBe('shot_toe_poke');
    expect(
      resolveShotBodyVariant(shot({ distM: 6, firstTime: true, incomingSpeedMs: 11, incomingAlongCos: 0.2 })),
    ).toBe('shot_stretch_slide_finish');
    expect(resolveShotBodyVariant(shot({ fromCutback: true, firstTime: true, distM: 12 }))).toBe('shot_cutback_sweep');
    expect(resolveShotBodyVariant(shot({ basePose: 'header_jump', incomingAlongCos: 0.3, u: 0.2 }))).toBe('shot_glancing_header');
    expect(resolveShotBodyVariant(shot({ basePose: 'header_jump', incomingAlongCos: 0.9, distM: 10, u: 0.2 }))).toBe(
      'shot_header_downward',
    );
    expect(resolveShotBodyVariant(shot({ basePose: 'volley_kick', strikeZ: 0.08 }))).toBe('shot_half_volley');
    expect(resolveShotBodyVariant(shot({ shotStyle: 'chip_lob' }))).toBe('shot_chip_scoop');
    expect(resolveShotBodyVariant(shot({ shotStyle: 'power_drive', sho: 92, u: 0.6 }))).toBe('shot_power_laces');
    expect(resolveShotBodyVariant(shot({ shotStyle: 'power_drive', sho: 60, u: 0.6 }))).toBe('power_kick');
    // a ball in the air is never re-dressed as a ground strike; the special strikes keep their own bodies
    expect(resolveShotBodyVariant(shot({ strikeZ: 0.4 }))).toBe('power_kick');
    expect(resolveShotBodyVariant(shot({ basePose: 'shot_scissors_volley' }))).toBe('shot_scissors_volley');
  });

  it('5. passes and first touches follow the ball: the cut-back from the byline, the switch, the cushion, the hold-up', () => {
    expect(resolvePassBodyVariant(pass({ backward: true, passerDepth: 0.9, passerWide: 0.2, distM: 12 }))).toBe(
      'pass_cutback_pull',
    );
    expect(resolvePassBodyVariant(pass({ flightType: 'cross', passerDepth: 0.7, maxArcZ: 0.4 }))).toBe('pass_early_cross');
    expect(resolvePassBodyVariant(pass({ flightType: 'cross', maxArcZ: 0.1 }))).toBe('pass_low_driven_cross');
    expect(resolvePassBodyVariant(pass({ flightType: 'long_switch', maxArcZ: 0.1, distM: 40 }))).toBe('pass_driven_diagonal');
    expect(resolvePassBodyVariant(pass({ clearance: true, maxArcZ: 0.5 }))).toBe('clearance_hoof_volley');
    expect(resolvePassBodyVariant(pass({ basePose: 'pass_rabona' }))).toBe('pass_rabona');
    expect(
      resolveFirstTouchBodyVariant(touch({ basePose: 'chest_trap', receiveZ: 0.15, eliteTechnician: true, dri: 88, u: 0.2 })),
    ).toBe('trap_berbatov_cushion');
    expect(resolveFirstTouchBodyVariant(touch({ backToAttack: true, oppOnBack: true, nearestOppM: 1.5 }))).toBe(
      'trap_back_to_goal_hold',
    );
    // a clumsy first touch stays plain, whatever the ball
    expect(
      resolveFirstTouchBodyVariant(touch({ basePose: 'chest_trap', receiveZ: 0.15, eliteTechnician: true, dri: 88, clumsy: true })),
    ).toBe('chest_trap');
    expect(resolveFirstTouchBodyVariant(touch({ basePose: null }))).toBeNull();
  });

  it('6. the carrier, the tackle and the keeper: the body follows the pressure, the line and the shot', () => {
    expect(resolveCarrierMotionVariant(carry({ actionId: 'uni_hold', secondsToLine: 0.8, nearestOppM: 2 }))).toBe(
      'shield_seal_line',
    );
    expect(
      resolveCarrierMotionVariant(carry({ backToAttack: true, oppOnBack: true, nearestOppM: 1.6, inwardTurn: 2.4 })),
    ).toBe('post_spin_off_shoulder');
    expect(resolveCarrierMotionVariant(carry({ oppsEitherSide: true, nearestOppM: 2.5, secondOppM: 3.5, dri: 84 }))).toBe(
      'sole_roll_split',
    );
    expect(resolveCarrierMotionVariant(carry({ depth: 0.6, wide: 0.3, inwardTurn: 0.7, u: 0.2 }))).toBe('winger_cut_inside');
    expect(resolveCarrierMotionVariant(carry({ nearestOppM: 12, speedMs: 5, u: 0.2 }))).toBe('head_up_scan_carry');
    // nobody near and no turn: the gait stays
    expect(resolveCarrierMotionVariant(carry({ nearestOppM: 12, speedMs: 9.5, u: 0.9 }))).toBeNull();
    expect(resolveTackleBodyVariant({ won: true, fromBehind: false, tacklerSpeedMs: 3, reachM: 0.6, def: 90, u: 0.2 })).toBe(
      'standing_block_tackle',
    );
    expect(resolveTackleBodyVariant({ won: false, fromBehind: false, tacklerSpeedMs: 3, reachM: 0.6, def: 90, u: 0.2 })).toBe(
      'standing_poke_tackle',
    );
    expect(resolveTackleBodyVariant({ won: true, fromBehind: false, tacklerSpeedMs: 8, reachM: 0.6, def: 90, u: 0.2 })).toBe(
      'slide_tackle',
    );
    expect(resolveKeeperSaveBodyVariant({ basePose: 'gk_dive', postGapM: 0.6, shotSpeedMs: 22, rangeM: 16, z: 0.3, u: 0.2 })).toBe(
      'gk_fingertip_post',
    );
    expect(resolveKeeperSaveBodyVariant({ basePose: 'gk_mid_catch', postGapM: 3, shotSpeedMs: 18, rangeM: 7, z: 0.2, u: 0.2 })).toBe(
      'gk_reflex_block',
    );
    expect(resolveKeeperPunchBody(3, 0.9)).toBe('gk_double_punch');
    expect(resolveKeeperPunchBody(0, 0.1)).toBe('gk_punch_clear');
    expect(resolveDefensiveHeaderBody(true, 0.2, 0.9)).toBe('clearance_header_power');
    expect(resolveDefensiveHeaderBody(false, 0.2, 0.1)).toBe('header_jump');
    expect(resolveLineFoldBody('side', false, 9, false, 0.9)).toBe('line_ride_cut_in');
    expect(resolveLineFoldBody('end', true, 3, false, 0.2)).toBe('fake_cross_chop');
    expect(resolveLineFoldBody('end', false, 9, false, 0.2)).toBe('byline_drag_back');
    expect(resolveDuelSwerveBody(true, 90, 0.5)).toBe('body_swerve_lean');
    expect(resolveDuelSwerveBody(false, 90, 0.0)).toBeNull();
  });

  // ==========================================================================
  // 7. The gestures: shown standing still (a celebration on the run), turned to their target
  // ==========================================================================

  it('7. a gesture shows on a man standing or walking, the celebration runs loop, and it plays once then ends', () => {
    const man = {
      spriteAction: 'idle' as PitchSpriteAction,
      motionVariant: 'react_hands_on_head' as PitchSpriteAction,
      motionVariantBase: null,
      motionVariantTimer: 0.2,
      motionVariantKeyLead: undefined,
      motionVariantFaceRight: false,
      facingRight: true,
      vx: 0,
      vy: 0,
    };
    expect(isMotionEmoteShown(man)).toBe(true);
    const view = resolveMotionDrawView(man, createMotionDrawView());
    expect(view?.spriteAction).toBe('react_hands_on_head');
    expect(view?.facingRight).toBe(false);
    // he breaks into a run: the gesture is not slid along the grass
    expect(isMotionEmoteShown({ ...man, vx: (EMOTE_DRAW_MAX_MS + 0.5) / 105 })).toBe(false);
    // played to its end: the engine's own body again
    const end = V1285_EMOTE_SEC.react_hands_on_head * MOTION_DRESS_TIMER_RATE + 0.01;
    expect(resolveMotionDrawView({ ...man, motionVariantTimer: end }, createMotionDrawView())).toBeNull();
    // the celebration run loops on a sprint for its hold, and is never shown on a man standing about
    const run = { ...man, spriteAction: 'sprint' as PitchSpriteAction, motionVariant: 'celebrate_airplane' as PitchSpriteAction, vx: 8 / 105 };
    expect(isMotionEmoteShown(run)).toBe(true);
    expect(resolveMotionDrawView({ ...run, motionVariantTimer: 3 }, createMotionDrawView())?.spriteAction).toBe('celebrate_airplane');
    expect(resolveEmoteHoldSec('celebrate_airplane')).toBe(EMOTE_LOOP_HOLD_SEC);
    expect(resolveEmoteHoldSec('react_fist_clench')).toBeCloseTo(V1285_EMOTE_SEC.react_fist_clench, 6);
    expect(isMotionEmoteShown({ ...run, spriteAction: 'slide_tackle' })).toBe(false);
  });

  it('8. the scorer picks his celebration from the goal; some team-mates come in clapping, never the same for every goal', () => {
    const scorer = new Map<PitchSpriteAction, number>();
    let mateClaps = 0;
    let mates = 0;
    for (let g = 0; g < 400; g += 1) {
      const key = `goal-${g}-${g % 7}`;
      const a = resolveCelebrationDisplayAction('celebrate', key, true);
      scorer.set(a, (scorer.get(a) ?? 0) + 1);
      expect(resolveCelebrationDisplayAction('celebrate', key, true)).toBe(a);
      for (let m = 1; m <= 3; m += 1) {
        mates += 1;
        if (resolveCelebrationDisplayAction('celebrate', key, false, m) === 'celebrate_teammate_clap') mateClaps += 1;
      }
    }
    for (const c of V1285_SCORER_CELEBRATIONS) expect(scorer.get(c) ?? 0, c).toBeGreaterThan(20);
    expect(scorer.get('celebrate_knee_slide') ?? 0).toBeGreaterThan(100);
    expect(scorer.get('celebrate') ?? 0).toBeGreaterThan(20);
    expect(mateClaps / mates).toBeGreaterThan(MATE_CLAP_CELEBRATION_SHARE - 0.08);
    expect(mateClaps / mates).toBeLessThan(MATE_CLAP_CELEBRATION_SHARE + 0.08);
    // not a celebration, or no goal key: untouched
    expect(resolveCelebrationDisplayAction('jog', 'goal-1', true)).toBe('jog');
    expect(resolveCelebrationDisplayAction('celebrate', null, true)).toBe('celebrate');
  });

  it('9. faces: the fallen man winces, the one left on the grass is dejected; the new faces are drawn', () => {
    expect(pitchSdSpriteRigSrc).toMatch(/\| 'pain'/);
    expect(pitchSdSpriteRigSrc).toMatch(/\| 'dejected'/);
    expect((pitchSdSpriteRigSrc.match(/fm: 'pain'/g) ?? []).length).toBeGreaterThanOrEqual(8);
    expect((pitchSdSpriteRigSrc.match(/fm: 'dejected'/g) ?? []).length).toBeGreaterThanOrEqual(3);
    // the fall and the wince differ in the face, not only in the body
    const fall = PITCH_SPRITE_ACTION_SPECS.foul_trip_fall;
    const wince = PITCH_SPRITE_ACTION_SPECS.react_pain_wince;
    expect(hashPixelGrid(bakeFrame(fall.startFrame + 4))).not.toBe(hashPixelGrid(bakeFrame(fall.startFrame + 2)));
    expect(countComponents4(bakeFrame(wince.startFrame + 3))).toBe(1);
  });

  // ==========================================================================
  // 10. Render-only: the dressing and the gestures never change the match
  // ==========================================================================

  it('10. with the motions and gestures on or off, every ball position, stat, event and RNG draw is the same', () => {
    const run = (seedIdx: number, enabled: boolean) => {
      MOTION_DRESS_CONFIG.enabled = enabled;
      MOTION_EMOTE_CONFIG.enabled = enabled;
      try {
        const s = makeHalf(seedIdx, 'v1285-parity');
        const trace: number[] = [];
        let ticks = 0;
        while (!s.completed && ticks < MAX_TICKS) {
          stepPitchSim(s, FIXED_DT);
          ticks += 1;
          if (ticks % 20 === 0) trace.push(Math.round(s.ball.x * 1e6), Math.round(s.ball.y * 1e6), s.ball.touchSeq ?? 0);
        }
        const { motionDressCounts, motionEmoteCounts, ...rest } = s.stats;
        return {
          trace,
          rng: s.rngState,
          stats: JSON.stringify(rest),
          events: JSON.stringify(s.liveEvents),
          agents: JSON.stringify([...s.homeAgents, ...s.awayAgents].map((a) => [a.x, a.y, a.spriteAction, a.spriteAnimTimer])),
          dressed: Object.values(motionDressCounts ?? {}).reduce((x, y) => x + y, 0),
          gestures: Object.values(motionEmoteCounts ?? {}).reduce((x, y) => x + y, 0),
        };
      } finally {
        MOTION_DRESS_CONFIG.enabled = true;
        MOTION_EMOTE_CONFIG.enabled = true;
      }
    };
    let dressed = 0;
    let gestures = 0;
    for (const seedIdx of [0, 1]) {
      const on = run(seedIdx, true);
      const off = run(seedIdx, false);
      expect(on.trace).toEqual(off.trace);
      expect(on.rng).toBe(off.rng);
      expect(on.stats).toBe(off.stats);
      expect(on.events).toBe(off.events);
      expect(on.agents).toBe(off.agents);
      expect(off.dressed + off.gestures).toBe(0);
      dressed += on.dressed;
      gestures += on.gestures;
    }
    expect(dressed).toBeGreaterThan(20);
    expect(gestures).toBeGreaterThan(4);
  }, 180_000);

  it('11. 1x / 2x / 4x batches play the same gestures on the same men', () => {
    const run = (batch: number) => {
      const s = makeHalf(2, 'v1285-batch');
      const log: string[] = [];
      for (let frame = 0; frame < (60 * 70) / batch; frame += 1) {
        for (let k = 0; k < batch; k += 1) stepPitchSim(s, FIXED_DT);
        for (const a of [...s.homeAgents, ...s.awayAgents]) {
          if (a.motionVariant && isV1285Emote(a.motionVariant)) log.push(`${a.isHome ? 'h' : 'a'}${a.slotIndex}:${a.motionVariant}`);
        }
      }
      return JSON.stringify({ ball: [s.ball.x, s.ball.y, s.ball.touchSeq], counts: s.stats.motionEmoteCounts ?? {}, log: [...new Set(log)] });
    };
    const one = run(1);
    expect(run(2)).toBe(one);
    expect(run(4)).toBe(one);
  }, 120_000);

  it('12. now and then, not all the time: < 1% of the picture, a man waits between gestures, never on the ball', () => {
    let gestures = 0;
    let shown = 0;
    let manTicks = 0;
    const kinds = new Set<string>();
    for (const seedIdx of [3, 4, 5]) {
      const s = makeHalf(seedIdx, 'v1285-rate');
      const started = new Map<string, number>();
      const last = new Map<string, PitchSpriteAction | undefined>();
      let ticks = 0;
      while (!s.completed && ticks < MAX_TICKS) {
        stepPitchSim(s, FIXED_DT);
        ticks += 1;
        for (const a of [...s.homeAgents, ...s.awayAgents]) {
          manTicks += 1;
          const key = `${a.isHome ? 'h' : 'a'}${a.slotIndex}`;
          const v = a.motionVariant && isV1285Emote(a.motionVariant) ? a.motionVariant : undefined;
          if (v && last.get(key) !== v) {
            gestures += 1;
            kinds.add(v);
            const prev = started.get(key);
            if (prev !== undefined) expect(s.simTime - prev, `${key} ${v}`).toBeGreaterThanOrEqual(EMOTE_MAN_GAP_SEC - 1e-6);
            started.set(key, s.simTime);
            expect(s.ball.ownerTeamIsHome === a.isHome && s.ball.ownerIdx === a.slotIndex, `${key} on the ball`).toBe(false);
          }
          if (v && isMotionEmoteShown(a)) {
            shown += 1;
            // (the palms over the fouler's own arms-up go where that body goes)
            if (!isMotionEmoteLoop(v) && !a.motionVariantBase) {
              expect(speedMs(a), `${key} ${v} speed`).toBeLessThan(EMOTE_DRAW_MAX_MS + 1e-6);
            }
          }
          last.set(key, v);
        }
      }
    }
    expect(gestures).toBeGreaterThan(10);
    expect(kinds.size).toBeGreaterThanOrEqual(6);
    expect(shown / manTicks).toBeLessThan(0.01);
  }, 180_000);

  // ==========================================================================
  // 13. PART 4.2: the carrier keeps the ball on the pitch
  // ==========================================================================

  it('13. the line guard keeps a touch on the pitch and turns a wide byline touch in along the line', () => {
    const m = resolveLineGuardMargins(80, 75);
    for (let i = 0; i < 200; i += 1) {
      const x = 0.03 + ((i * 37) % 94) / 100;
      const y = (i % 2 === 0 ? 0.02 : 0.96) + ((i * 13) % 3) / 100;
      const vx = (((i * 53) % 11) - 5) / 105;
      const vy = (i % 2 === 0 ? -1 : 1) * (2 + (i % 5)) / 68;
      const g = guardTouchVelocityInsideLines({ x, y, vx, vy, margins: m, attackDir: 1 });
      const r = predictTouchRestPoint(x, y, g.vx, g.vy);
      expect(r.y, `#${i}`).toBeGreaterThanOrEqual(Math.min(y, m.side) - 1e-6);
      expect(r.y, `#${i}`).toBeLessThanOrEqual(Math.max(y, 1 - m.side) + 1e-6);
    }
    // a wide touch at the byline he attacks: pace goes in along the line, not over it
    const fold = guardTouchVelocityInsideLines({ x: 0.965, y: 0.22, vx: 6 / 105, vy: 0, margins: m, attackDir: 1 });
    expect(fold.line).toBe('end');
    expect(fold.bylineFold).toBe(true);
    expect(fold.vy).toBeGreaterThan(0);
    // a safe touch is left alone; the better dribbler rides closer to the paint and reads the line earlier
    const safe = guardTouchVelocityInsideLines({ x: 0.5, y: 0.5, vx: 3 / 105, vy: 1 / 68, margins: m, attackDir: 1 });
    expect(safe.line).toBeNull();
    expect(resolveLineGuardMargins(92, 90).side).toBeLessThan(resolveLineGuardMargins(62, 55).side);
    expect(resolveLineDecisionLeadSec(92)).toBeGreaterThan(resolveLineDecisionLeadSec(45));
    expect(resolveSecondsToLineBand(0.5, 0.1, 0, -2 / 68, m)).toBeLessThan(3.2);
    expect(resolveSecondsToLineBand(0.5, 0.5, 0, 0, m)).toBe(Number.POSITIVE_INFINITY);
  });

  it('14. headless halves: no carrier walks the ball over a line with it at his feet', () => {
    let restarts = 0;
    let atFeet = 0;
    // v12.86: the chance flow is open-loop now, so the halves play out differently; six seeds keep the
    // sample of restarts comfortably above the floor (the invariant is atFeet === 0).
    for (const seedIdx of [6, 7, 8, 9, 10, 11]) {
      const s = makeHalf(seedIdx, 'v1285-lineout');
      let ticks = 0;
      while (!s.completed && ticks < MAX_TICKS) {
        const hadRestart = s.restart !== null;
        const owned = s.ball.ownerIdx !== null;
        stepPitchSim(s, FIXED_DT);
        ticks += 1;
        const r = s.restart;
        if (!hadRestart && r && (r.kind === 'throw_in' || r.kind === 'goal_kick' || r.kind === 'corner_kick')) {
          restarts += 1;
          if (owned) atFeet += 1;
        }
      }
    }
    // (v13.0: 7 on these six halves; over 120 matches the line-outs per match are the same as before)
    expect(restarts).toBeGreaterThan(5);
    expect(atFeet).toBe(0);
  }, 180_000);

  it('15. a man the line stepped past gets back onside before he times the next run', () => {
    expect(TIMED_RUN_START_MAX_BEYOND).toBeGreaterThan(0);
    expect(TIMED_RUN_START_MAX_BEYOND * 105).toBeLessThan(0.8);
    expect(pitchTacticalAiEngineSrc).toContain(
      'if (getAttackDepth(isHome, agent.x) > getAttackDepth(isHome, offsideLineNowX) + TIMED_RUN_START_MAX_BEYOND) return false;',
    );
  });

  // ==========================================================================
  // 16. Guardrails in the source
  // ==========================================================================

  it('16. the dressing is cosmetic: no RNG draws, no Math.random, and only the renderer reads it', () => {
    for (const src of [pitchMotionDressSrc, pitchMotionEmotesSrc]) {
      expect(src).not.toMatch(/Math\.random\(/);
      expect(src).not.toMatch(/nextSimRng\(/);
    }
    for (const src of [pitchSimEngineSrc, pitchSkillBallPhysicsSrc, pitchGoalkeeperEngineSrc, pitchTacticalAiEngineSrc, pitchStadiumRendererSrc]) {
      expect(src).not.toMatch(/\.motionVariant\b/);
      expect(src).not.toMatch(/\.motionEmote\b/);
    }
    // the watcher runs right after the dressing, every fixed step
    expect(pitchSimEngineSrc).toMatch(/stepMotionDress\(state, effDt\);\s*\n\s*\/\/[^\n]*\n\s*stepMotionEmotes\(state\);/);
  });
});
