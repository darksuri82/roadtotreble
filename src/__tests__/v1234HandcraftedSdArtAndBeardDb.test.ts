import { describe, expect, it } from 'vitest';
import pitchMatch2dSrc from '../components/league/PitchMatch2D.tsx?raw';
import liveMatchBroadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import { PLAYER_APPEARANCE_MAP, PLAYER_BEARD_STYLE_MAP } from '../data/appearances';
import { FORMATIONS } from '../data/formations';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import uclTeamsRaw from '../data/uclTeams.json';
import { calculateChemistry } from '../engine/chemistryEngine';
import type { PixelGrid } from '../engine/clubhouseCharacterSprites';
import { ALL_PLAYERS } from '../engine/dataLoader';
import {
  bakePitchPlayerFrameGrid,
  bakePixelBallAllFrameGrids,
  computePixelGridBounds,
  hashPixelGrid,
  PITCH_BALL_AIR_SCALE_MAX,
  PITCH_BALL_CELL_SIZE,
  PITCH_BALL_FRAME_COUNT,
  PITCH_BALL_OUTLINE,
  PITCH_BALL_STREAK_MIN_SPEED,
  PITCH_LOCOMOTION_PHASE_SCALE,
  PITCH_SPRITE_ACTION_SPECS,
  PITCH_SPRITE_FOOT_Y,
  PITCH_SPRITE_FRAME_COUNT,
  PITCH_SPRITE_FRAMES,
  PITCH_SPRITE_MAX_HZ_FAST,
  PITCH_SPRITE_MAX_HZ_NORMAL,
  resolveAgentSpriteFrame,
  resolvePixelBallAirScale,
  resolvePixelBallStreakSteps,
} from '../engine/pitchPixelSprites';
import pitchSdSpriteRigSrc from '../engine/pitchSdSpriteRig.ts?raw';
import {
  SD_ACTION_POSES,
  SD_EYE_BITMAPS,
  SD_SPRITE_CELL,
  SD_SPRITE_CENTER_X,
  SD_SPRITE_FOOT_Y,
  SD_SPRITE_OUTLINE,
} from '../engine/pitchSdSpriteRig';
import { createPitchSimState, indexMatchEventsWithStableKeys, stepPitchSim } from '../engine/pitchSimEngine';
import {
  advanceLocomotionAnimPhase,
  PITCH_SPRITE_ACTIONS,
  PITCH_STRIDE_LENGTHS,
  PITCH_STRIDE_MAX_CYCLES_PER_SEC,
  type PitchSimState,
  type PitchSpriteAction,
} from '../engine/pitchSimTypes';
import {
  BALL_RESTITUTION,
  ELASTICO_IN_LATERAL,
  ELASTICO_OUT_LATERAL,
  NUTMEG_THROUGH_DEPTH,
  SKILL_MOVE_CATALOG,
  SOMBRERO_PEAK_Z,
  STEPOVER_KNOCK_ON,
  stepActiveSkillMove,
  stepBallPhysics,
  WRONG_FOOTED_TIMER_SEC,
} from '../engine/pitchSkillBallPhysics';
import {
  generateFallbackPlayerAppearance,
  getPlayerAppearanceVisualTokens,
  resolvePlayerAppearance,
} from '../engine/playerAppearanceEngine';
import {
  makePlayerAppearance,
  PLAYER_BEARD_STYLE_IDS,
  PLAYER_EYE_STYLE_IDS,
  PLAYER_HAIR_COLOR_IDS,
  PLAYER_HAIR_STYLE_IDS,
  type PlayerAppearance,
  type PlayerBeardStyleId,
} from '../types/appearance';

// ----------------------------------------------------------------------------
// Helpers
// ----------------------------------------------------------------------------

const BASE = makePlayerAppearance('M', 3, 'short_neat', 'dark_brown', 'normal');

function bake(frameIndex: number, appearance: PlayerAppearance = BASE, isGk = false): PixelGrid {
  return bakePitchPlayerFrameGrid({
    frameIndex,
    appearance,
    kitPrimary: '#dc2626',
    kitSecondary: '#f8fafc',
    isGk,
    playerId: 'v1234-audit',
  });
}

/** Opaque components under 4-neighbour connectivity (the outline closes every diagonal gap). */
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
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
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

function makeSquad(offset: number) {
  const used = new Set<string>();
  return FORMATIONS['4-3-3'].slots.map((slot, idx) => {
    const pick =
      ALL_PLAYERS.slice(offset * 20).find((p) => !used.has(p.id) && p.position === slot.position) ??
      ALL_PLAYERS[(idx + offset * 11) % ALL_PLAYERS.length];
    used.add(pick.id);
    return pick;
  });
}

function makeTestSim(seed: string): PitchSimState {
  const homePlayers = makeSquad(0);
  const awayPlayers = makeSquad(2);
  return createPitchSimState({
    seed,
    homeTeamId: 'home-club',
    awayTeamId: 'away-club',
    home: {
      formation: '4-3-3',
      tactic: 'balanced',
      starters: homePlayers,
      chemistry: calculateChemistry('4-3-3', homePlayers, 'balanced', null),
      managerTraitId: null,
      managerOvr: 84,
    },
    away: {
      formation: '4-3-3',
      tactic: 'balanced',
      starters: awayPlayers,
      chemistry: calculateChemistry('4-3-3', awayPlayers, 'balanced', null),
      managerTraitId: null,
      managerOvr: 83,
    },
    targetHomePossession: 52,
    homeShotsTarget: 11,
    awayShotsTarget: 10,
    homeXgTarget: 1.5,
    awayXgTarget: 1.2,
    events: indexMatchEventsWithStableKeys([]).map(({ key, ev }) => ({ key, event: ev })),
    half: 1,
    startMinute: 1,
    endMinute: 45,
    homeGoalsSoFar: 0,
    awayGoalsSoFar: 0,
  });
}

const FRONT_FRAME = PITCH_SPRITE_ACTION_SPECS.skill_spin.startFrame + 6;
const SIDE_FRAME = PITCH_SPRITE_ACTION_SPECS.skill_spin.startFrame;
const BACK_FRAME = PITCH_SPRITE_ACTION_SPECS.skill_spin.startFrame + 2;

// ============================================================================
// 1. Real-player beard database
// ============================================================================

describe('v12.34.0 real-player beard database', () => {
  it('1. every beard entry is a registered player id with a valid style (no ghost ids)', () => {
    const known = new Set<string>(ALL_PLAYERS.map((p) => p.id));
    for (const team of uclTeamsRaw as { roster: { id: string }[] }[]) {
      for (const p of team.roster) known.add(p.id);
    }
    const entries = Object.entries(PLAYER_BEARD_STYLE_MAP);
    expect(entries.length).toBeGreaterThanOrEqual(150);
    for (const [id, style] of entries) {
      expect(known.has(id), id).toBe(true);
      expect(PLAYER_BEARD_STYLE_IDS, id).toContain(style);
    }
    expect(PLAYER_BEARD_STYLE_IDS).toEqual(['none', 'stubble', 'goatee', 'full_beard']);
    const used = new Set(entries.map(([, style]) => style));
    expect(used.size).toBe(4);
  });

  it('2. well-known bearded players and clean-shaven / young players resolve to their real look', () => {
    const byId = new Map(ALL_PLAYERS.map((p) => [p.id, p]));
    const check = (id: string, name: string, beard: PlayerBeardStyleId) => {
      const player = byId.get(id);
      expect(player?.name, id).toBe(name);
      expect(PLAYER_BEARD_STYLE_MAP[id], name).toBe(beard);
      expect(resolvePlayerAppearance(player!).beardStyle, name).toBe(beard);
    };
    check('cls-10s-rw-01', '모하메드 살라', 'full_beard');
    check('act-030', '알리송 베케르', 'full_beard');
    check('act-492', '올리비에 지루', 'full_beard');
    check('leg-df-05', '세르히오 라모스', 'full_beard');
    check('leg-fw-11', '카림 벤제마', 'full_beard');
    check('act-025', '버질 판 다이크', 'full_beard');
    check('leg-fw-01', '리오넬 메시', 'goatee');
    check('act-0031', '브루노 페르난데스', 'goatee');
    check('act-002', '해리 케인', 'stubble');
    check('act-003', '로드리', 'stubble');
    check('leg-fw-09', '손흥민', 'none');
    check('act-155', '이강인', 'none');
    check('act-096', '김민재', 'none');
    check('act-004', '라민 야말', 'none');
    check('act-008', '주드 벨링엄', 'none');
    check('act-006', '엘링 홀란', 'none');
    check('act-001', '킬리안 음바페', 'none');
  });

  it('3. curated players never roll a hash beard: map -> curated entry -> none, with stable identity', () => {
    let curatedWithoutEntry = 0;
    for (const player of ALL_PLAYERS) {
      if (!Object.prototype.hasOwnProperty.call(PLAYER_APPEARANCE_MAP, player.id)) continue;
      const resolved = resolvePlayerAppearance(player);
      const expected =
        PLAYER_BEARD_STYLE_MAP[player.id] ?? PLAYER_APPEARANCE_MAP[player.id].beardStyle ?? 'none';
      expect(resolved.beardStyle, player.id).toBe(expected);
      expect(resolvePlayerAppearance(player)).toBe(resolved);
      if (!Object.prototype.hasOwnProperty.call(PLAYER_BEARD_STYLE_MAP, player.id)) {
        curatedWithoutEntry += 1;
        expect(resolved.beardStyle, player.id).toBe('none');
      }
    }
    expect(curatedWithoutEntry).toBeGreaterThan(1000);
  });

  it('4. fallback beards: under 20 is always none, 20-22 is mostly none, East Asia stays mostly clean', () => {
    const tally = (code: string, age: number) => {
      const counts: Record<PlayerBeardStyleId, number> = { none: 0, stubble: 0, goatee: 0, full_beard: 0 };
      for (let i = 0; i < 400; i += 1) {
        const a = generateFallbackPlayerAppearance({
          id: `gen-${code}-${age}-${i}`,
          nationalityCode: code,
          position: 'MF',
          age,
        });
        const b = generateFallbackPlayerAppearance({
          id: `gen-${code}-${age}-${i}`,
          nationalityCode: code,
          position: 'MF',
          age,
        });
        expect(a).toEqual(b);
        counts[a.beardStyle ?? 'none'] += 1;
      }
      return counts;
    };
    for (const code of ['KR', 'ES', 'NG', 'MA', 'GB', 'BR']) {
      for (const age of [15, 17, 19]) {
        expect(tally(code, age).none, `${code} ${age}`).toBe(400);
      }
    }
    const young = tally('ES', 21);
    expect(young.none).toBeGreaterThan(300);
    expect(young.goatee + young.full_beard).toBe(0);
    const senior = tally('ES', 29);
    expect(senior.none).toBeLessThan(young.none);
    expect(senior.full_beard).toBeGreaterThan(0);
    expect(senior.stubble).toBeGreaterThan(0);
    const eastAsia = tally('KR', 29);
    expect(eastAsia.none).toBeGreaterThan(340);
    expect(eastAsia.full_beard).toBe(0);
  });

  it('5. makePlayerAppearance stays 5-argument compatible and the tokens always carry a beard', () => {
    const five = makePlayerAppearance('L', 2, 'buzz', 'black', 'sharp');
    expect(five).toEqual({ height: 'L', skin: 2, hairStyle: 'buzz', hairColor: 'black', eyeStyle: 'sharp' });
    expect('beardStyle' in five).toBe(false);
    expect(getPlayerAppearanceVisualTokens(five).beardStyle).toBe('none');
    const six = makePlayerAppearance('L', 2, 'buzz', 'black', 'sharp', 'goatee');
    expect(six.beardStyle).toBe('goatee');
    expect(getPlayerAppearanceVisualTokens(six).beardStyle).toBe('goatee');
    // every curated entry is still authored with the 5-argument form
    for (const a of Object.values(PLAYER_APPEARANCE_MAP)) {
      expect(a.height).toBeDefined();
      expect(a.eyeStyle).toBeDefined();
    }
  });
});

// ============================================================================
// 2. Hand-crafted 2D pixel SD art
// ============================================================================

describe('v12.34.0 hand-crafted 2D pixel SD sprites', () => {
  it('6. the rig paints layered 2D pixel art: no depth-buffer projection, no selective contour pass', () => {
    expect(pitchSdSpriteRigSrc).not.toContain('applySelectiveContour');
    expect(pitchSdSpriteRigSrc.toLowerCase()).not.toContain('z-buffer');
    expect(pitchSdSpriteRigSrc.toLowerCase()).not.toContain('zbuffer');
    expect(pitchSdSpriteRigSrc).not.toContain('depthBuf');
    expect(pitchSdSpriteRigSrc).not.toContain('paintSphere');
    expect(pitchSdSpriteRigSrc).not.toContain('paintEllipsoid');
    expect(pitchSdSpriteRigSrc).not.toContain('Math.random');
    expect(pitchSdSpriteRigSrc).toContain('drawTaperedPixelLimb');
    expect(pitchSdSpriteRigSrc).toContain('castLayerShadows');
    expect(pitchSdSpriteRigSrc).toContain('applyOuterOutline(SD_SPRITE_OUTLINE)');
    expect(pitchSdSpriteRigSrc).toContain("from './clubhouseCharacterSprites'");
    expect(SD_SPRITE_CELL).toBe(52);
    expect(SD_SPRITE_CENTER_X).toBe(26);
    expect(SD_SPRITE_FOOT_Y).toBe(47);
    expect(PITCH_SPRITE_FOOT_Y).toBe(47);
    expect(SD_SPRITE_OUTLINE).toBe('#1e1a26');
    // five flat eye bitmaps: white, pupil and a catchlight in every style
    for (const eye of PLAYER_EYE_STYLE_IDS) {
      const rows = SD_EYE_BITMAPS[eye].rows.join('');
      expect(rows, eye).toMatch(/[Ww]/);
      expect(rows, eye).toContain('P');
      expect(rows, eye).toContain('C');
    }
  });

  it('7. all 20 actions / 115 frames are one 4-connected silhouette on the foot line, with distinct neighbours', () => {
    expect(PITCH_SPRITE_ACTIONS).toHaveLength(20);
    expect(PITCH_SPRITE_FRAME_COUNT).toBe(115);
    const looks: readonly [PlayerAppearance, boolean][] = [
      [BASE, false],
      [makePlayerAppearance('L', 5, 'dreads', 'black', 'sharp', 'goatee'), false],
      [makePlayerAppearance('S', 2, 'ponytail', 'blonde', 'gentle'), true],
      [makePlayerAppearance('M', 6, 'afro', 'dark_brown', 'wide', 'full_beard'), false],
    ];
    for (const [appearance, isGk] of looks) {
      for (const action of PITCH_SPRITE_ACTIONS) {
        const spec = PITCH_SPRITE_ACTION_SPECS[action];
        const hashes: number[] = [];
        for (let k = 0; k < spec.frameCount; k += 1) {
          const frame = spec.frames[k];
          const grid = bake(frame.frameIndex, appearance, isGk);
          const label = `${action}#${k} ${appearance.hairStyle}`;
          expect(countComponents4(grid), label).toBe(1);
          const b = computePixelGridBounds(grid);
          expect(b.pixelCount, label).toBeGreaterThan(380);
          expect(b.outlineCount, label).toBeGreaterThan(60);
          expect(b.minX, label).toBeGreaterThanOrEqual(0);
          expect(b.maxX, label).toBeLessThan(52);
          if (frame.airborne) expect(b.maxY, label).toBeLessThan(PITCH_SPRITE_FOOT_Y + 1);
          else expect(b.maxY, label).toBe(PITCH_SPRITE_FOOT_Y + 1 - frame.bobLift);
          hashes.push(hashPixelGrid(grid));
        }
        // no duplicated frame anywhere inside an action (so adjacent frames always differ)
        expect(new Set(hashes).size, `${action} ${appearance.hairStyle}`).toBe(spec.frameCount);
      }
    }
  });

  it('8. S / M / L tiers keep head-top L < M < S on standing, running and jumping frames', () => {
    const lying = new Set<PitchSpriteAction>(['gk_dive', 'slide_tackle']);
    for (const hairStyle of ['short_neat', 'afro', 'long_flow'] as const) {
      for (const f of PITCH_SPRITE_FRAMES) {
        if (lying.has(f.action)) continue;
        const top = (tier: 'S' | 'M' | 'L') =>
          computePixelGridBounds(
            bake(f.frameIndex, makePlayerAppearance(tier, 2, hairStyle, 'blonde', 'normal')),
          ).minY;
        const s = top('S');
        const m = top('M');
        const l = top('L');
        expect(l, `${hairStyle} ${f.action}#${f.localFrame}`).toBeLessThan(m);
        expect(m, `${hairStyle} ${f.action}#${f.localFrame}`).toBeLessThan(s);
      }
    }
  });

  it('9. 5 eyes x 4 beards x 14 hairs x 8 hair colours all bake unique pixels in front, side and back views', () => {
    const uniq = (frames: readonly number[], make: (k: number) => PlayerAppearance, n: number) => {
      for (const frame of frames) {
        const hashes = new Set<number>();
        for (let k = 0; k < n; k += 1) hashes.add(hashPixelGrid(bake(frame, make(k))));
        expect(hashes.size, `frame ${frame}`).toBe(n);
      }
    };
    // eyes and beards are face features: front, 3/4 (idle) and side
    uniq([FRONT_FRAME, 0, SIDE_FRAME], (k) => makePlayerAppearance('M', 3, 'short_neat', 'black', PLAYER_EYE_STYLE_IDS[k]), 5);
    uniq(
      [FRONT_FRAME, 0, SIDE_FRAME],
      (k) => makePlayerAppearance('M', 3, 'short_neat', 'black', 'normal', PLAYER_BEARD_STYLE_IDS[k]),
      4,
    );
    // hairstyles and hair colours read from every side, the back included
    uniq(
      [FRONT_FRAME, 0, SIDE_FRAME, BACK_FRAME],
      (k) => makePlayerAppearance('M', 3, PLAYER_HAIR_STYLE_IDS[k], 'dark_brown', 'normal'),
      PLAYER_HAIR_STYLE_IDS.length,
    );
    uniq(
      [FRONT_FRAME, 0, SIDE_FRAME, BACK_FRAME],
      (k) => makePlayerAppearance('M', 3, 'curly', PLAYER_HAIR_COLOR_IDS[k], 'normal'),
      PLAYER_HAIR_COLOR_IDS.length,
    );
    expect(PLAYER_HAIR_STYLE_IDS).toHaveLength(14);
    expect(PLAYER_HAIR_COLOR_IDS).toHaveLength(8);
    // every pair of hairstyles differs by a readable cluster, not a stray pixel
    const front = PLAYER_HAIR_STYLE_IDS.map((h) => bake(FRONT_FRAME, makePlayerAppearance('M', 3, h, 'dark_brown', 'normal')));
    for (let a = 0; a < front.length; a += 1) {
      for (let b = a + 1; b < front.length; b += 1) {
        let diff = 0;
        for (let y = 0; y < 52; y += 1) {
          for (let x = 0; x < 52; x += 1) if (front[a].get(x, y) !== front[b].get(x, y)) diff += 1;
        }
        expect(diff, `${PLAYER_HAIR_STYLE_IDS[a]} vs ${PLAYER_HAIR_STYLE_IDS[b]}`).toBeGreaterThanOrEqual(4);
      }
    }
  });

  it('10. the kicks carry a one-frame smear into the strike and the run is an 8-frame contact / flight cycle', () => {
    const smearFrames = (action: PitchSpriteAction) =>
      SD_ACTION_POSES[action].map((p, k) => (p.smear ? k : -1)).filter((k) => k >= 0);
    expect(smearFrames('pass_kick')).toEqual([2]);
    expect(smearFrames('power_kick')).toEqual([3]);
    expect(smearFrames('volley_kick')).toEqual([2]);
    for (const action of ['jog', 'sprint', 'dribble_run'] as const) {
      const spec = PITCH_SPRITE_ACTION_SPECS[action];
      expect(spec.frameCount).toBe(8);
      const lifts = spec.frames.map((f) => f.bobLift);
      // two steps per cycle: both halves have a grounded contact and a lifted flight frame
      for (const half of [lifts.slice(0, 4), lifts.slice(4)]) {
        expect(Math.min(...half), action).toBe(0);
        expect(Math.max(...half), action).toBeGreaterThanOrEqual(1);
        expect(Math.max(...half), action).toBeLessThanOrEqual(2);
      }
    }
  });
});

// ============================================================================
// 3. Stride sync, skill moves and the 16x16 ball
// ============================================================================

describe('v12.34.0 stride sync, skill choreography & 16x16 ball', () => {
  it('11. the gait phase advances with the distance really covered, not with time', () => {
    expect(PITCH_STRIDE_LENGTHS.sprint).toBeGreaterThan(PITCH_STRIDE_LENGTHS.jog);
    for (const action of ['jog', 'sprint', 'dribble_run', 'jockey_defend'] as const) {
      const stride = PITCH_STRIDE_LENGTHS[action];
      // standing still never animates, however much time passes
      expect(advanceLocomotionAnimPhase(1.25, action, 0, 0.5)).toBe(1.25);
      // exactly one stride length = exactly one cycle, whatever the step size
      let fine = 0;
      for (let i = 0; i < 100; i += 1) fine = advanceLocomotionAnimPhase(fine, action, stride / 100, 1 / 60);
      let coarse = 0;
      for (let i = 0; i < 25; i += 1) coarse = advanceLocomotionAnimPhase(coarse, action, stride / 25, 1 / 15);
      expect(fine).toBeCloseTo(1, 9);
      expect(coarse).toBeCloseTo(1, 9);
      // twice the distance = twice the phase
      expect(advanceLocomotionAnimPhase(0, action, stride * 0.5, 1)).toBeCloseTo(0.5, 9);
      expect(advanceLocomotionAnimPhase(0, action, stride * 0.25, 1)).toBeCloseTo(0.25, 9);
    }
    // non-locomotion actions never touch the gait phase
    expect(advanceLocomotionAnimPhase(0.4, 'idle', 0.05, 0.1)).toBe(0.4);
    expect(advanceLocomotionAnimPhase(0.4, 'power_kick', 0.05, 0.1)).toBe(0.4);
    // the cadence is capped (an impossible burst cannot strobe the legs)
    expect(advanceLocomotionAnimPhase(0, 'sprint', 1, 1 / 60)).toBeCloseTo(PITCH_STRIDE_MAX_CYCLES_PER_SEC / 60, 9);

    // in a real match, every moving outfield player's phase tracks his own path length
    const sim = makeTestSim('v1234-stride');
    const agents = [...sim.homeAgents, ...sim.awayAgents];
    let advanced = 0;
    for (let i = 0; i < 600; i += 1) {
      const before = agents.map((a) => a.animPhase);
      stepPitchSim(sim, 1 / 60);
      agents.forEach((a, k) => {
        const delta = a.animPhase - before[k];
        expect(delta).toBeGreaterThanOrEqual(0);
        expect(delta).toBeLessThanOrEqual(PITCH_STRIDE_MAX_CYCLES_PER_SEC / 60 + 1e-9);
        if (Math.hypot(a.vx, a.vy) < 1e-6) expect(delta).toBe(0);
        if (delta > 0) advanced += 1;
      });
    }
    expect(advanced).toBeGreaterThan(2000);
  });

  it('12. sprite frames follow the gait phase; 2x plays up to 24Hz and 4x up to 12Hz', () => {
    expect(PITCH_SPRITE_MAX_HZ_NORMAL).toBe(24);
    expect(PITCH_SPRITE_MAX_HZ_FAST).toBe(12);
    expect(PITCH_LOCOMOTION_PHASE_SCALE).toEqual({ 1: 1, 2: 0.5, 4: 0.125 });
    for (const action of ['jog', 'sprint', 'dribble_run'] as const) {
      // 1x: the 8 frames are visited in order over exactly one cycle, never skipping or repeating
      const seen: number[] = [];
      for (let k = 0; k < 64; k += 1) {
        const r = resolveAgentSpriteFrame(
          { spriteAction: action, spriteAnimTimer: 999, facingRight: true, vx: 0.15, vy: 0, animPhase: 3 + k / 64 },
          1,
        );
        if (seen[seen.length - 1] !== r.localFrame) seen.push(r.localFrame);
      }
      expect(seen, action).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
      // the timer is irrelevant: only the phase picks the frame
      const a = resolveAgentSpriteFrame({ spriteAction: action, spriteAnimTimer: 0, facingRight: true, vx: 0.15, vy: 0, animPhase: 0.4 }, 1);
      const b = resolveAgentSpriteFrame({ spriteAction: action, spriteAnimTimer: 77, facingRight: true, vx: 0.15, vy: 0, animPhase: 0.4 }, 1);
      expect(a.localFrame).toBe(b.localFrame);
    }
    // 2x keeps the full 8-frame cycle (one shown cycle per two strides)
    const frames2x = new Set<number>();
    for (let k = 0; k < 64; k += 1) {
      frames2x.add(
        resolveAgentSpriteFrame(
          { spriteAction: 'sprint', spriteAnimTimer: 0, facingRight: true, vx: 0.2, vy: 0, animPhase: (k / 64) * 2 },
          2,
        ).localFrame,
      );
    }
    expect(frames2x.size).toBe(8);
    for (const speed of [0.05, 0.12, 0.2, 0.24, 0.4]) {
      for (const action of ['jog', 'sprint', 'dribble_run', 'jockey_defend'] as const) {
        const agent = { spriteAction: action, spriteAnimTimer: 0, facingRight: true, vx: speed, vy: 0, animPhase: 1 };
        expect(resolveAgentSpriteFrame(agent, 1).effectiveHz).toBeLessThanOrEqual(24 + 1e-9);
        expect(resolveAgentSpriteFrame(agent, 2).effectiveHz).toBeLessThanOrEqual(24 + 1e-9);
        expect(resolveAgentSpriteFrame(agent, 4).effectiveHz).toBeLessThanOrEqual(12 + 1e-9);
      }
    }
    // a top-speed sprint really reaches the 24Hz ceiling at 2x (it used to stop at 18Hz)
    const top = { spriteAction: 'sprint' as const, spriteAnimTimer: 0, facingRight: true, vx: 0.24, vy: 0, animPhase: 1 };
    expect(resolveAgentSpriteFrame(top, 2).effectiveHz).toBeCloseTo(24, 6);
    expect(resolveAgentSpriteFrame(top, 4).effectiveHz).toBeCloseTo(12, 6);
    // faster running = faster feet, at every playback speed
    const slow = { ...top, vx: 0.1 };
    expect(resolveAgentSpriteFrame(slow, 2).effectiveHz).toBeLessThan(resolveAgentSpriteFrame(top, 2).effectiveHz);
    expect(pitchMatch2dSrc).toContain('resolveAgentSpriteFrame(');
  });

  it('13. eight skill moves last 0.56-0.72s with their real-football touch distances', () => {
    const ids = Object.keys(SKILL_MOVE_CATALOG);
    expect(ids).toHaveLength(8);
    for (const spec of Object.values(SKILL_MOVE_CATALOG)) {
      expect(spec.duration, spec.id).toBeGreaterThanOrEqual(0.56);
      expect(spec.duration, spec.id).toBeLessThanOrEqual(0.72);
    }
    expect(ELASTICO_OUT_LATERAL).toBeCloseTo(0.036, 9);
    expect(ELASTICO_IN_LATERAL).toBeCloseTo(0.052, 9);
    expect(STEPOVER_KNOCK_ON).toBeCloseTo(0.055, 9);
    expect(NUTMEG_THROUGH_DEPTH).toBeCloseTo(0.068, 9);
    expect(SOMBRERO_PEAK_Z).toBeCloseTo(0.85, 9);
    expect(SKILL_MOVE_CATALOG.sombrero_flick.ballLiftZ).toBeCloseTo(0.85, 9);
    expect(WRONG_FOOTED_TIMER_SEC).toBeGreaterThanOrEqual(0.72);
    expect(WRONG_FOOTED_TIMER_SEC).toBeCloseTo(0.78, 9);
    expect(SKILL_MOVE_CATALOG.nutmeg_poke.fxCue).toBe('nutmeg_flash');
    expect(SKILL_MOVE_CATALOG.sombrero_flick.fxCue).toBe('flick_arc');
    expect(SKILL_MOVE_CATALOG.cruyff_turn.spritePose).not.toBe('skill_spin');
    expect(pitchMatch2dSrc).toContain("kind: 'skid_mark'");
    expect(pitchMatch2dSrc).toContain("kind: 'dust_burst'");
  });

  it('14. each skill runs its full choreography without teleporting the ball and wrong-foots the defender', () => {
    for (const spec of Object.values(SKILL_MOVE_CATALOG)) {
      const sim = makeTestSim(`v1234-skill-${spec.id}`);
      sim.director = null;
      const carrier = sim.homeAgents[9];
      carrier.x = 0.58;
      carrier.y = 0.48;
      carrier.prevX = 0.58;
      carrier.prevY = 0.48;
      carrier.vx = 0;
      carrier.vy = 0;
      const b = sim.ball;
      b.ownerTeamIsHome = true;
      b.ownerIdx = 9;
      b.x = carrier.x + 0.014;
      b.y = carrier.y;
      b.prevX = b.x;
      b.prevY = b.y;
      b.z = 0;
      b.vx = 0;
      b.vy = 0;
      b.vz = 0;
      const defender = sim.awayAgents[4];
      defender.x = 0.615;
      defender.y = 0.48;
      defender.vx = 0;
      defender.vy = 0;
      defender.wrongFootedTimer = 0;
      sim.activeSkillMove = {
        id: spec.id,
        isHome: true,
        actorIdx: 9,
        defenderIdx: 4,
        stage: 'setup',
        progress: 0,
        duration: spec.duration,
        startX: carrier.x,
        startY: carrier.y,
        endX: carrier.x + spec.advanceX,
        endY: carrier.y + spec.lateralDelta,
        ballStartX: b.x,
        ballStartY: b.y,
        lateralSign: 1,
        beatDefender: true,
        spinPhase: 0,
        ballOffsetX: 0,
        ballOffsetY: 0,
        spritePose: spec.spritePose,
        fxCue: spec.fxCue,
      };
      let maxStep = 0;
      let peakZ = 0;
      let peakWrongFoot = 0;
      let minLat = 0;
      let maxLat = 0;
      let steps = 0;
      const cues = new Set<string>();
      while (sim.activeSkillMove && steps < 120) {
        const px = b.x;
        const py = b.y;
        stepActiveSkillMove(sim, 1 / 60);
        maxStep = Math.max(maxStep, Math.hypot(b.x - px, b.y - py));
        peakZ = Math.max(peakZ, b.z);
        peakWrongFoot = Math.max(peakWrongFoot, defender.wrongFootedTimer);
        // ball offset from the dribbler's own feet (the body keeps moving while the ball is worked)
        minLat = Math.min(minLat, b.y - carrier.y);
        maxLat = Math.max(maxLat, b.y - carrier.y);
        cues.add(b.fxCue);
        steps += 1;
      }
      expect(sim.activeSkillMove, spec.id).toBeNull();
      // 0.56-0.72s at 60Hz
      expect(steps, spec.id).toBeGreaterThanOrEqual(33);
      expect(steps, spec.id).toBeLessThanOrEqual(45);
      expect(maxStep, spec.id).toBeLessThanOrEqual(0.025);
      expect(peakWrongFoot, spec.id).toBeGreaterThanOrEqual(0.72);
      expect(defender.wrongFootedSign, spec.id).toBe(-1);
      if (spec.id === 'sombrero_flick') {
        expect(peakZ).toBeGreaterThan(0.7);
        expect(peakZ).toBeLessThanOrEqual(0.85 + 1e-9);
        expect(cues.has('flick_arc')).toBe(true);
      } else {
        expect(peakZ, spec.id).toBeLessThan(0.05);
      }
      if (spec.id === 'elastico') {
        // pushed OUT to the far side first, then snapped back IN past the start line
        expect(minLat).toBeLessThan(-0.026);
        expect(maxLat).toBeGreaterThan(0.036);
        expect(cues.has('curve_ribbon')).toBe(true);
      }
      if (spec.id === 'nutmeg_poke') {
        expect(cues.has('nutmeg_flash')).toBe(true);
        expect(b.x).toBeGreaterThan(defender.x - 0.02);
      }
      if (spec.id === 'marseille_turn') expect(cues.has('spin_dust')).toBe(true);
    }
  });

  it('15. the ball is a 16x16 8-frame high-contrast sprite drawn at 1.0 scale, larger in the air, with a speed streak', () => {
    expect(PITCH_BALL_CELL_SIZE).toBe(16);
    expect(PITCH_BALL_FRAME_COUNT).toBe(8);
    expect(PITCH_BALL_OUTLINE).toBe('#141016');
    const frames = bakePixelBallAllFrameGrids();
    expect(frames).toHaveLength(8);
    expect(new Set(frames.map((g) => hashPixelGrid(g))).size).toBe(8);
    for (const g of frames) {
      expect(countComponents4(g)).toBe(1);
      let white = 0;
      let dark = 0;
      let outline = 0;
      for (let y = 0; y < 16; y += 1) {
        for (let x = 0; x < 16; x += 1) {
          const c = g.get(x, y);
          if (c === '#ffffff') white += 1;
          else if (c === '#141016') outline += 1;
          else if (c === '#1b1d2e' || c === '#12131d') dark += 1;
        }
      }
      // pure-white body, a closed outline ring and readable dark pentagons on every frame
      expect(white).toBeGreaterThan(55);
      expect(outline).toBeGreaterThanOrEqual(32);
      expect(dark).toBeGreaterThan(18);
      expect(dark).toBeLessThan(90);
      // the outline closes the whole rim: no ball pixel touches the transparent background
      for (let y = 0; y < 16; y += 1) {
        for (let x = 0; x < 16; x += 1) {
          const c = g.get(x, y);
          if (!c || c === '#141016') continue;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            expect(g.get(x + dx, y + dy), `${x},${y}`).toBeTruthy();
          }
        }
      }
    }
    // 1.0 on the turf, 1.0 - 1.38 in the air, monotonic
    expect(resolvePixelBallAirScale(0)).toBe(1);
    expect(resolvePixelBallAirScale(0.04)).toBe(1);
    let prev = 1;
    for (let z = 0.05; z <= 2; z += 0.05) {
      const s = resolvePixelBallAirScale(z);
      expect(s).toBeGreaterThanOrEqual(prev);
      expect(s).toBeLessThanOrEqual(PITCH_BALL_AIR_SCALE_MAX + 1e-9);
      prev = s;
    }
    expect(resolvePixelBallAirScale(2)).toBeCloseTo(1.38, 9);
    expect(resolvePixelBallAirScale(0.5)).toBeGreaterThan(1.1);
    // streak only above 0.32 units / s, 2 then 3 steps
    expect(PITCH_BALL_STREAK_MIN_SPEED).toBe(0.32);
    expect(resolvePixelBallStreakSteps(0.3, 0)).toBe(0);
    expect(resolvePixelBallStreakSteps(0.2, 0.2)).toBe(0);
    expect(resolvePixelBallStreakSteps(0.3, 0.2)).toBe(2);
    expect(resolvePixelBallStreakSteps(0.7, 0.1)).toBe(3);
    expect(pitchMatch2dSrc).toContain('resolvePixelBallStreakSteps');
    expect(pitchMatch2dSrc).toContain('PITCH_BALL_FRAME_COUNT');
  });

  it('16. open play never jumps the ball more than 0.025 in one step, and a dropped ball bounces 1-2 times', () => {
    expect(BALL_RESTITUTION).toBe(0.5);
    for (const seed of ['v1234-flow-a', 'v1234-flow-b']) {
      const sim = makeTestSim(seed);
      let maxStep = 0;
      let owned = 0;
      let loose = 0;
      let handovers = 0;
      for (let i = 0; i < 60 * 150; i += 1) {
        const px = sim.ball.x;
        const py = sim.ball.y;
        const prevOwner = sim.ball.ownerIdx;
        stepPitchSim(sim, 1 / 60);
        maxStep = Math.max(maxStep, Math.hypot(sim.ball.x - px, sim.ball.y - py));
        if (sim.ball.ownerIdx === null) loose += 1;
        else owned += 1;
        if (prevOwner !== sim.ball.ownerIdx) handovers += 1;
      }
      // dribbles, passes, first touches, duels and loose balls all happened in this window
      expect(owned).toBeGreaterThan(1000);
      expect(loose).toBeGreaterThan(300);
      expect(handovers).toBeGreaterThan(40);
      expect(maxStep, seed).toBeLessThanOrEqual(0.025);
    }

    // a loose aerial ball lands with a natural 0.50 rebound, then settles on the turf
    const sim = makeTestSim('v1234-bounce');
    sim.director = null;
    const b = sim.ball;
    b.ownerIdx = null;
    b.ownerTeamIsHome = null;
    b.flightType = 'loose';
    b.x = 0.5;
    b.y = 0.5;
    b.z = 0.9;
    b.vx = 0.08;
    b.vy = 0;
    b.vz = 0;
    for (const a of [...sim.homeAgents, ...sim.awayAgents]) {
      a.x = a.slotIndex === 0 ? a.x : 0.1;
      a.y = 0.1;
    }
    let bounces = 0;
    let firstImpactVz = 0;
    let firstReboundVz = 0;
    let prevVz = 0;
    for (let i = 0; i < 360 && b.ownerIdx === null; i += 1) {
      prevVz = b.vz;
      stepBallPhysics(sim, 1 / 60);
      if (prevVz < -0.05 && b.vz > 0) {
        bounces += 1;
        if (bounces === 1) {
          firstImpactVz = prevVz;
          firstReboundVz = b.vz;
        }
      }
      expect(b.z).toBeGreaterThanOrEqual(0);
    }
    expect(bounces).toBeGreaterThanOrEqual(1);
    expect(bounces).toBeLessThanOrEqual(3);
    expect(firstReboundVz).toBeGreaterThan(0);
    expect(firstReboundVz).toBeLessThanOrEqual(Math.abs(firstImpactVz) * 0.62);
    expect(b.z).toBeLessThan(0.02);
  });
});

// ============================================================================
// 4. Guardrails & release
// ============================================================================

describe('v12.34.0 guardrails & release notes', () => {
  it('17. broadcast views stay free of banned styles and still release their offscreen canvases', () => {
    for (const src of [pitchMatch2dSrc, liveMatchBroadcastSrc]) {
      expect(src).not.toContain('backdrop-blur');
      expect(src).not.toContain('zoom:');
    }
    expect(pitchMatch2dSrc).toContain('agent.profile.isFocalPoint');
    expect(pitchMatch2dSrc).toContain('resolveDisplayPhaseLabel');
    expect(pitchMatch2dSrc).toContain('pixelBallStrip.dispose()');
  });

  it('18. v12.34.0 stays in the notes (v12.35.0 is current) and the update popup keeps the latest five versions', () => {
    expect(CURRENT_APP_VERSION).toBe('v12.35.0');
    const note = PATCH_NOTES.find((e) => e.version === 'v12.34.0');
    expect(note).toBeDefined();
    const text = JSON.stringify(note);
    for (const banned of ['AI', '봇', '컴퓨터']) expect(text).not.toContain(banned);
    for (const v of ['v12.35.0', 'v12.34.0', 'v12.33.0', 'v12.32.0', 'v12.31.0']) {
      expect(whatsNewSrc).toContain(v);
    }
    expect(whatsNewSrc).not.toContain('v12.30.0');
    expect(whatsNewSrc).toContain('WHATS_NEW_MAX_UPDATES = 5');
  });
});
