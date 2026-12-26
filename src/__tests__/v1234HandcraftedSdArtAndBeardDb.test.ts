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
  resolveGaitFrameForCycle,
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
  PITCH_SPRITE_CELL_W,
  PITCH_SPRITE_FOOT_Y,
  PITCH_SPRITE_FRAME_COUNT,
  PITCH_SPRITE_FRAMES,
  PITCH_SPRITE_MAX_HZ_2X,
  PITCH_SPRITE_MAX_HZ_FAST,
  PITCH_SPRITE_MAX_HZ_NORMAL,
  resolveAgentSpriteFrame,
  resolvePitchSpriteMaxHz,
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
  PITCH_GAIT_PHASE_MIN_SPEED,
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
import { SD_ART_OUTLINE } from '../engine/sdArtDna';
import {
  makePlayerAppearance,
  PLAYER_BEARD_STYLE_IDS,
  PLAYER_EYE_STYLE_IDS,
  PLAYER_HAIR_COLOR_IDS,
  PLAYER_HAIR_STYLE_IDS,
  type PlayerAppearance,
  type PlayerBeardStyleId,
} from '../types/appearance';
import { RELEASE_LATEST, RELEASE_WINDOW } from './releaseWindow';
import { isV13LyingFrame } from './v1300TestKit';

// ----------------------------------------------------------------------------
// Helpers
// ----------------------------------------------------------------------------

const BASE = makePlayerAppearance('M', 3, 'short_neat', 'dark_brown', 'normal');

/** v12.38.0 cell growth (52 -> 64px) used to scale the old pixel thresholds. */
const CELL_SCALE = PITCH_SPRITE_CELL_W / 52;

/**
 * v12.38.0: a lifted (bob > 0) frame of the taller 64px figure can meet its tier head-room row
 * (rig topMin L 2 / M 3 / S 4, plus the 1px outline above it) before the full bob is applied; the
 * rig then lifts it only as far as the head-room allows instead of clipping the hair. Every other
 * grounded frame sits exactly on its sole line, and no frame ever sinks below the foot line.
 */
const HEADROOM_TOP: Readonly<Record<PlayerAppearance['height'], number>> = { S: 3, M: 2, L: 1 };

function expectGroundedSole(
  b: ReturnType<typeof computePixelGridBounds>,
  height: PlayerAppearance['height'],
  bobLift: number,
  label: string,
): void {
  const soleY = PITCH_SPRITE_FOOT_Y + 1 - bobLift;
  if (b.maxY === soleY) return;
  expect(bobLift, `${label} sole`).toBeGreaterThan(0);
  expect(b.minY, `${label} head-room`).toBe(HEADROOM_TOP[height]);
  expect(b.maxY, `${label} sole`).toBeGreaterThan(soleY);
  expect(b.maxY, `${label} sole`).toBeLessThanOrEqual(PITCH_SPRITE_FOOT_Y + 1);
}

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
    // v12.38: the shared PixelGrid lives in its own module (clubhouse sheets bake players on this rig)
    expect(pitchSdSpriteRigSrc).toContain("from './pixelGrid'");
    // v12.38.0: 64px cell (52 -> 64, centre 26 -> 32, foot line 47 -> 58), shared SD art DNA outline
    expect(SD_SPRITE_CELL).toBe(64);
    expect(SD_SPRITE_CENTER_X).toBe(32);
    expect(SD_SPRITE_FOOT_Y).toBe(62); // v12.73: 58 -> 62 (longer legs)
    expect(PITCH_SPRITE_FOOT_Y).toBe(62);
    expect(SD_SPRITE_OUTLINE).toBe(SD_ART_OUTLINE);
    // v12.38 five flat grown-up eye bitmaps: a dark lid and a pupil in every style, no sparkle catchlight
    for (const eye of PLAYER_EYE_STYLE_IDS) {
      const rows = SD_EYE_BITMAPS[eye].rows.join('');
      expect(rows, eye).toContain('L');
      expect(rows, eye).toContain('P');
      expect(rows, eye).not.toContain('C');
      expect(rows, eye).not.toContain('G');
    }
  });

  it('7. all 25 actions / 186 frames are one 4-connected silhouette on the foot line, with distinct neighbours', () => {
    expect(PITCH_SPRITE_ACTIONS).toHaveLength(337); // v13.0 +115 motions, +12 gaits; v12.85 +18 small gestures; v12.85 +52 motion-library bodies; v12.76 +12 duel / escape actions; v12.59 +12 ball-mastery actions; v12.58 +diving catch, block lunge; v12.57 +bicycle kick, knee slide; v12.47: +12 foul / keeper distribution / set-piece actions; v12.48: +2 foul kinds; v12.54 +jostle_sprint (8f); v12.54 +6 team-play actions (6f); v12.54 PART 4: +12 keeper actions; v12.56 +5 get-up / agile actions
    expect(PITCH_SPRITE_FRAME_COUNT).toBe(3126); // v13.0: 16-frame gaits and the new bodies; v12.85 +18 small gestures (130f); v12.85 +52 motion-library bodies (406f); v12.76 +12 duel / escape bodies (92f); v12.59 +12 ball-mastery actions (90f); v12.58 +diving catch (10f) / block lunge (8f); v12.57 +bicycle kick (10f) / knee slide (8f); v12.47: 590 -> 676 (12 foul / keeper distribution / set-piece actions); v12.48: -> 692 (shirt pull / shove); v12.54 +jostle_sprint (8f); v12.54 +6 team-play actions (6f); v12.54 PART 4: +12 keeper actions; v12.56 +5 get-up / agile actions (34f)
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
          // v12.38.0: floors scaled with the 64px cell (area x(64/52)^2: 380 -> 576, outline x64/52: 60 -> 74)
          expect(b.pixelCount, label).toBeGreaterThan(380 * CELL_SCALE ** 2);
          expect(b.outlineCount, label).toBeGreaterThan(60 * CELL_SCALE);
          expect(b.minX, label).toBeGreaterThanOrEqual(0);
          expect(b.maxX, label).toBeLessThan(PITCH_SPRITE_CELL_W);
          if (frame.airborne) expect(b.maxY, label).toBeLessThan(PITCH_SPRITE_FOOT_Y + 1);
          else expectGroundedSole(b, appearance.height, frame.bobLift, label);
          hashes.push(hashPixelGrid(grid));
        }
        // no duplicated frame anywhere inside an action (so adjacent frames always differ)
        expect(new Set(hashes).size, `${action} ${appearance.hairStyle}`).toBe(spec.frameCount);
      }
    }
  }, 30_000);

  it('8. S / M / L tiers keep head-top L < M < S on standing, running and jumping frames', { timeout: 30_000 }, () => {
    // v12.45: the keeper's collapse save and the diving header end lying flat (height reads as length)
    // v12.58: the diving catch lies out like the dive
    // v15.1: the keeper smothering the ball is curled over it on the grass
    const lying = new Set<PitchSpriteAction>(['gk_dive', 'slide_tackle', 'gk_low_collapse_save', 'shot_diving_header', 'gk_dive_catch', 'gk_smother_hold_ground']);
    for (const hairStyle of ['short_neat', 'afro', 'long_flow'] as const) {
      for (const f of PITCH_SPRITE_FRAMES) {
        if (lying.has(f.action)) continue;
        // v12.47: the tripped man lies on the grass from frame 3
        if (f.action === 'foul_trip_fall' && f.localFrame >= 3) continue;
        // v12.73: the longer-limbed rig lies flat as the fouled man starts to rise and at the bicycle strike
        if ((f.action === 'foul_get_up' && f.localFrame === 1) || (f.action === 'shot_bicycle_kick' && f.localFrame === 4)) continue;
        // v12.76: the wrong-footed defender sits on the turf, and the sprawl lies out then kneels up
        if (isV13LyingFrame(f)) continue;
        if ((f.action === 'slip_sit_fall' && f.localFrame === 3) || (f.action === 'slip_sprawl_fall' && [4, 6, 7].includes(f.localFrame))) continue;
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
    expect(PLAYER_HAIR_STYLE_IDS).toHaveLength(17); // v12.73 +curly_top, man_bun, headband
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

  it('10. the kicks carry a one-frame smear into the strike and the run is a 16-frame contact / flight cycle', () => {
    const smearFrames = (action: PitchSpriteAction) =>
      SD_ACTION_POSES[action].map((p, k) => (p.smear ? k : -1)).filter((k) => k >= 0);
    expect(smearFrames('pass_kick')).toEqual([2]);
    expect(smearFrames('power_kick')).toEqual([3]);
    expect(smearFrames('volley_kick')).toEqual([3]);
    for (const action of ['jog', 'sprint', 'dribble_run'] as const) {
      const spec = PITCH_SPRITE_ACTION_SPECS[action];
      expect(spec.frameCount).toBe(16); // v13.0: 8 -> 16 (foot-locked gaits)
      const lifts = spec.frames.map((f) => f.bobLift);
      // two steps per cycle: both halves have a grounded contact and a lifted flight frame
      for (const half of [lifts.slice(0, 8), lifts.slice(8)]) {
        expect(Math.min(...half), action).toBe(0);
        expect(Math.max(...half), action).toBeGreaterThanOrEqual(1);
        // v12.38.0 bolder flight split on the 64px rig (jog +3 / sprint +4 / dribble +2, was <= 2)
        expect(Math.max(...half), action).toBeLessThanOrEqual(4);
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
      // twice the distance = twice the phase (v12.38.0: the quarter stride is covered in 0.5s so the
      // step speed stays above the PITCH_GAIT_PHASE_MIN_SPEED hysteresis floor)
      expect(advanceLocomotionAnimPhase(0, action, stride * 0.5, 1)).toBeCloseTo(0.5, 9);
      expect(advanceLocomotionAnimPhase(0, action, stride * 0.25, 0.5)).toBeCloseTo(0.25, 9);
      // v12.38.0 hysteresis: sub-floor creep never animates a stride
      expect(advanceLocomotionAnimPhase(0.3, action, PITCH_GAIT_PHASE_MIN_SPEED * 0.9, 1)).toBe(0.3);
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

  it('12. sprite frames follow the gait phase; 1x plays up to 40Hz, 2x up to 32Hz and 4x up to 16Hz', () => {
    // v12.38.0 ceilings (were 28 / 28 / 12Hz) and phase scale (was 1 / 7/12 / 0.125)
    expect(PITCH_SPRITE_MAX_HZ_NORMAL).toBe(60); // v13.0: 42 -> 60; v12.45: 40 -> 42
    expect(PITCH_SPRITE_MAX_HZ_2X).toBe(60); // v13.0: 36 -> 60; v12.45: 32 -> 36
    expect(PITCH_SPRITE_MAX_HZ_FAST).toBe(16);
    expect(PITCH_LOCOMOTION_PHASE_SCALE).toEqual({ 1: 1, 2: 1, 4: 0.45 });
    for (const action of ['jog', 'sprint', 'dribble_run'] as const) {
      // 1x: the 16 frames are visited in order over exactly one cycle, never skipping or repeating
      // (v12.42: strides x0.8 for the 1500px turf, so 0.12/s keeps jog cadence under the 40Hz ceiling;
      // v13.0: 16 frames a cycle, read at a real jog of 0.055/s = 5.8 m/s)
      const seen: number[] = [];
      for (let k = 0; k < 64; k += 1) {
        const r = resolveAgentSpriteFrame(
          { spriteAction: action, spriteAnimTimer: 999, facingRight: true, vx: 0.055, vy: 0, animPhase: 3 + k / 64 },
          1,
        );
        if (seen[seen.length - 1] !== r.localFrame) seen.push(r.localFrame);
      }
      expect(seen, action).toEqual(Array.from({ length: 16 }, (_, k) => k));
      // the timer is irrelevant: only the phase picks the frame
      const a = resolveAgentSpriteFrame({ spriteAction: action, spriteAnimTimer: 0, facingRight: true, vx: 0.12, vy: 0, animPhase: 0.4 }, 1);
      const b = resolveAgentSpriteFrame({ spriteAction: action, spriteAnimTimer: 77, facingRight: true, vx: 0.12, vy: 0, animPhase: 0.4 }, 1);
      expect(a.localFrame).toBe(b.localFrame);
    }
    // 2x keeps the full 16-frame cycle while its cadence fits under the 32Hz ceiling (1:1 phase)
    const frames2x = new Set<number>();
    for (let k = 0; k < 64; k += 1) {
      frames2x.add(
        resolveAgentSpriteFrame(
          { spriteAction: 'sprint', spriteAnimTimer: 0, facingRight: true, vx: 0.055, vy: 0, animPhase: (k / 64) * 2 },
          2,
        ).localFrame,
      );
    }
    expect(frames2x.size).toBe(16);
    // v12.38.0: above the ceiling it snaps to every 2nd / 4th key pose of the SAME cycle, so the shown
    // pose never runs ahead of the true gait phase, nor a full step (4 frames) behind it
    const snapped2x = new Set<number>();
    for (let k = 0; k < 64; k += 1) {
      const phase = (k / 64) * 2;
      const r = resolveAgentSpriteFrame(
        { spriteAction: 'sprint', spriteAnimTimer: 0, facingRight: true, vx: 0.2, vy: 0, animPhase: phase },
        2,
      );
      // v12.57: the true frame of a phase is the foot-locked one (each frame holds its planted foot's share)
      const truth = resolveGaitFrameForCycle('sprint', phase % 1, 16);
      expect(r.localFrame % 2).toBe(0);
      expect(r.localFrame).toBeLessThanOrEqual(truth);
      expect(truth - r.localFrame).toBeLessThan(4);
      snapped2x.add(r.localFrame);
    }
    expect(snapped2x.has(0) && snapped2x.has(4)).toBe(true);
    for (const speed of [0.05, 0.12, 0.2, 0.24, 0.4]) {
      for (const action of ['jog', 'sprint', 'dribble_run', 'jockey_defend'] as const) {
        const agent = { spriteAction: action, spriteAnimTimer: 0, facingRight: true, vx: speed, vy: 0, animPhase: 1 };
        for (const mult of [1, 2, 4] as const) {
          expect(resolveAgentSpriteFrame(agent, mult).effectiveHz).toBeLessThanOrEqual(resolvePitchSpriteMaxHz(mult) + 1e-9);
        }
      }
    }
    // the 2x ceiling is really used: some sprint speed plays it at >= 90% of 32Hz
    let peak2x = 0;
    for (let vx = 0.01; vx <= 0.24; vx += 0.002) {
      const r = resolveAgentSpriteFrame({ spriteAction: 'sprint', spriteAnimTimer: 0, facingRight: true, vx, vy: 0, animPhase: 1 }, 2);
      peak2x = Math.max(peak2x, r.effectiveHz);
    }
    expect(peak2x).toBeLessThanOrEqual(PITCH_SPRITE_MAX_HZ_2X + 1e-9);
    expect(peak2x).toBeGreaterThan(PITCH_SPRITE_MAX_HZ_2X * 0.9);
    // a top-speed sprint really reaches the 16Hz ceiling at 4x
    const top = { spriteAction: 'sprint' as const, spriteAnimTimer: 0, facingRight: true, vx: 0.24, vy: 0, animPhase: 1 };
    expect(resolveAgentSpriteFrame(top, 4).effectiveHz).toBeCloseTo(PITCH_SPRITE_MAX_HZ_FAST, 6);
    // faster running = faster feet (compared below the 2x snap threshold, where every frame shows)
    const slow = { ...top, vx: 0.04 };
    const brisk = { ...top, vx: 0.055 };
    expect(resolveAgentSpriteFrame(slow, 2).effectiveHz).toBeLessThan(resolveAgentSpriteFrame(brisk, 2).effectiveHz);
    expect(resolveAgentSpriteFrame(slow, 1).effectiveHz).toBeLessThan(resolveAgentSpriteFrame(brisk, 1).effectiveHz);
    expect(pitchMatch2dSrc).toContain('resolveAgentSpriteFrame(');
  });

  it('13. eight skill moves last 0.56-0.72s with their real-football touch distances', () => {
    const ids = Object.keys(SKILL_MOVE_CATALOG);
    expect(ids).toHaveLength(14); // v12.45: + v-drag, Berbatov, McGeady, chop, scoop, fake shot
    for (const spec of Object.values(SKILL_MOVE_CATALOG)) {
      // v12.45: the sombrero is a real lofted flight (2*sqrt(2h/g)), so it lasts longer
      const maxDur = spec.id === 'sombrero_flick' ? 1.3 : 0.72;
      expect(spec.duration, spec.id).toBeGreaterThanOrEqual(0.56);
      expect(spec.duration, spec.id).toBeLessThanOrEqual(maxDur);
    }
    expect(ELASTICO_OUT_LATERAL).toBeCloseTo(0.036, 9);
    expect(ELASTICO_IN_LATERAL).toBeCloseTo(0.052, 9);
    expect(STEPOVER_KNOCK_ON).toBeCloseTo(0.055, 9);
    expect(NUTMEG_THROUGH_DEPTH).toBeCloseTo(0.068, 9);
    // v12.45: physical scoop apex (~1.9 m over the defender's head) under the game's own gravity
    expect(SOMBRERO_PEAK_Z).toBeCloseTo(0.3, 9);
    expect(SKILL_MOVE_CATALOG.sombrero_flick.ballLiftZ).toBeCloseTo(0.3, 9);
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
      let maxInFromStart = 0;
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
        maxInFromStart = Math.max(maxInFromStart, b.y - 0.48);
        cues.add(b.fxCue);
        steps += 1;
      }
      expect(sim.activeSkillMove, spec.id).toBeNull();
      // the move's own duration at 60Hz
      expect(steps, spec.id).toBeGreaterThanOrEqual(Math.floor(spec.duration * 60) - 2);
      expect(steps, spec.id).toBeLessThanOrEqual(Math.ceil(spec.duration * 60) + 2);
      expect(maxStep, spec.id).toBeLessThanOrEqual(0.025);
      expect(peakWrongFoot, spec.id).toBeGreaterThanOrEqual(0.72);
      expect(defender.wrongFootedSign, spec.id).toBe(-1);
      if (spec.id === 'sombrero_flick') {
        // v12.45: a real ballistic scoop to the physical apex (no scripted sine)
        expect(peakZ).toBeGreaterThan(0.26);
        expect(peakZ).toBeLessThanOrEqual(SOMBRERO_PEAK_Z + 0.01);
        expect(cues.has('flick_arc')).toBe(true);
      } else {
        expect(peakZ, spec.id).toBeLessThan(0.05);
      }
      if (spec.id === 'elastico') {
        // pushed OUT to the far side first, then snapped back IN past the start line
        // v12.52 a skill touch is a push (<= 8.5 m/s over his run), not a 30-50 m/s rocket: the snap back
        // crosses the line the ball started on (here ~3.7 m past it) while the dribbler keeps cutting
        // across with it, so it no longer overtakes his own feet by 2.4 m
        expect(minLat).toBeLessThan(-0.026);
        expect(maxInFromStart).toBeGreaterThan(0.036);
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

  it('16. open play never jumps the ball more than 0.025 in one step, and a dropped ball bounces 1-2 times', { timeout: 30_000 }, () => {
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
      // v12.56 side-step takes leave fewer loose touches: 61 / 39 handovers on these two seeds
      expect(handovers).toBeGreaterThan(30);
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

  it('18. v12.34.0 stays in the notes (v12.57.0 is current) and the update popup keeps the latest five versions', () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    const note = PATCH_NOTES.find((e) => e.version === 'v12.34.0');
    expect(note).toBeDefined();
    const text = JSON.stringify(note);
    for (const banned of ['AI', '봇', '컴퓨터']) expect(text).not.toContain(banned);
    for (const v of RELEASE_WINDOW) {
      expect(whatsNewSrc).toContain(v);
    }
    // v12.60.0: the v12.55.0 tab rolled off (it lives on in the full patch notes)
    expect(whatsNewSrc).not.toContain('v12.55.0');
    // v12.57.0: the v12.52.0 tab rolled off (it lives on in the full patch notes)
    expect(whatsNewSrc).not.toContain('v12.52.0');
    // v12.56.0: the v12.51.0 tab rolled off (it lives on in the full patch notes)
    expect(whatsNewSrc).not.toContain('v12.51.0');
    // v12.54.0: the v12.49.0 tab rolled off (it lives on in the full patch notes)
    expect(whatsNewSrc).not.toContain('v12.49.0');
    // v12.52.0: the v12.47.0 tab rolled off; v12.51.0: the v12.46.0 tab rolled off
    expect(whatsNewSrc).not.toContain('v12.47.0');
    expect(whatsNewSrc).not.toContain('v12.46.0');
    // v12.50.0: the v12.45.0 tab rolled off
    expect(whatsNewSrc).not.toContain('v12.45.0');
    // v12.49.0: the v12.44.0 tab rolled off
    expect(whatsNewSrc).not.toContain('v12.44.0');
    // v12.48.0: the v12.43.0 tab rolled off
    expect(whatsNewSrc).not.toContain('v12.43.0');
    // v12.47.0: the v12.42.1 tab rolled off
    expect(whatsNewSrc).not.toContain('v12.42.1');
    // v12.46.0: the v12.42.0 tab rolled off
    expect(whatsNewSrc).not.toContain('v12.42.0');
    // v12.45.0: the v12.41.0 tab rolled off
    expect(whatsNewSrc).not.toContain('v12.41.0');
    // v12.44.0: the v12.40.0 tab rolled off; v12.43.0: the v12.39.0 tab rolled off (only the latest five stay)
    expect(whatsNewSrc).not.toContain('v12.40.0');
    expect(whatsNewSrc).not.toContain('v12.39.0');
    expect(whatsNewSrc).not.toContain('v12.38.1');
    expect(whatsNewSrc).not.toContain('v12.38.0');
    expect(whatsNewSrc).not.toContain('v12.37.0');
    expect(whatsNewSrc).not.toContain('v12.36.0');
    expect(whatsNewSrc).not.toContain('v12.35.0');
    expect(whatsNewSrc).not.toContain('v12.34.0');
    expect(whatsNewSrc).not.toContain('v12.33.0');
    expect(whatsNewSrc).not.toContain('v12.32.0');
    expect(whatsNewSrc).toContain('WHATS_NEW_MAX_UPDATES = 5');
  });
});
