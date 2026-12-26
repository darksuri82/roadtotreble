import { afterEach, describe, expect, it, vi } from 'vitest';
import broadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import pitchMatchSrc from '../components/league/PitchMatch2D.tsx?raw';
import { MASTERY_MOW_LABELS } from '../data/masteryCodex';
import { calculateChemistry } from '../engine/chemistryEngine';
import { buildAiClubRoster, LEAGUES } from '../engine/dataLoader';
import { resolveEquippedMow } from '../engine/masteryEngine';
import { createEmptyMasteryState, MASTERY_MOW_IDS } from '../engine/masteryState';
import {
  PITCH_WORLD_PAD_X,
  PITCH_WORLD_PAD_Y,
  PITCH_WORLD_TURF_H,
  PITCH_WORLD_TURF_W,
} from '../engine/pitchCameraEngine';
import { createPitchSimState, FIXED_DT, stepPitchSim } from '../engine/pitchSimEngine';
import type { PitchSimState } from '../engine/pitchSimTypes';
import {
  PitchStadiumRenderer,
  resolveStadiumMowPattern,
  resolveStadiumMowTone,
  STADIUM_MASTERY_MOW_PATTERNS,
  STADIUM_MOW_PATTERNS,
  type StadiumCanvasLike,
  type StadiumMowPattern,
} from '../engine/pitchStadiumRenderer';

const ALL_PATTERNS: readonly StadiumMowPattern[] = [...STADIUM_MOW_PATTERNS, ...STADIUM_MASTERY_MOW_PATTERNS];

function hashText(text: string, seed = 2166136261): number {
  let h = seed;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

/** A canvas that writes down every filled rectangle with its colour, and names anything else it is asked to do. */
function createRecordingCanvas() {
  const rects: string[] = [];
  const otherCalls = new Set<string>();
  const props: Record<string, unknown> = { fillStyle: '#000000', globalAlpha: 1 };
  const ctx = new Proxy(
    {},
    {
      get: (_target, key: string) => {
        if (key in props) return props[key];
        if (key === 'fillRect') {
          return (x: number, y: number, w: number, h: number) => {
            rects.push(
              `${String(props.fillStyle)}|${String(props.globalAlpha)}|${x.toFixed(2)},${y.toFixed(2)},${w.toFixed(2)},${h.toFixed(2)};`,
            );
          };
        }
        return () => {
          otherCalls.add(key);
          return { addColorStop: () => {} };
        };
      },
      set: (_target, key: string, value: unknown) => {
        props[key] = value;
        return true;
      },
    },
  ) as unknown as CanvasRenderingContext2D;
  const canvas: StadiumCanvasLike = { width: 0, height: 0, getContext: () => ctx };
  return { canvas, rects, otherCalls };
}

const KIT = { homeColor: '#ef4444', awayColor: '#3b82f6' } as const;
type Lighting = 'day' | 'big' | 'cup' | 'ucl';
const LIGHTING = {
  day: { theme: 'none', isBigMatch: false },
  big: { theme: 'none', isBigMatch: true },
  cup: { theme: 'cup_final', isBigMatch: true },
  ucl: { theme: 'ucl_final', isBigMatch: true },
} as const;

function bake(lighting: Lighting, mowPattern?: StadiumMowPattern) {
  const rec = createRecordingCanvas();
  new PitchStadiumRenderer({ createCanvas: () => rec.canvas }).ensureBaseCanvas({
    ...LIGHTING[lighting],
    ...KIT,
    mowPattern,
  });
  return rec;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('v14.0 the earned mow patterns never touch a ground\'s own cut', () => {
  it('1) the hash still picks from the same four, and every club keeps the cut it had in v13.3.0', () => {
    expect(STADIUM_MOW_PATTERNS).toEqual(['classic', 'cross', 'diamond', 'wide']);
    expect(STADIUM_MASTERY_MOW_PATTERNS).toEqual(MASTERY_MOW_IDS);
    expect(Object.keys(MASTERY_MOW_LABELS)).toEqual([...STADIUM_MASTERY_MOW_PATTERNS]);
    const clubIds = [...LEAGUES.flatMap((league) => league.clubs.map((club) => club.id)), 'user-club'];
    const map = clubIds.map((id) => `${id}:${resolveStadiumMowPattern(id)}`);
    expect(map).toHaveLength(97);
    // frozen from v13.3.0 before the new patterns were written
    expect(hashText(map.join(',')).toString(16)).toBe('1039a8b7');
    expect(resolveStadiumMowPattern('user-club')).toBe('cross');
    for (const theme of ['cup_final', 'ucl_final'] as const) {
      for (const id of clubIds) expect(resolveStadiumMowPattern(id, theme)).toBe('cross');
    }
  });

  it('2) the ground\'s own four cuts (and no cut given) are drawn rectangle for rectangle as they were first cut', () => {
    // frozen from v13.3.0 and again in v15.1, when the ground itself grew by 16%
    const FROZEN: Record<Lighting, Record<'classic' | 'cross' | 'diamond' | 'wide', [string, number]>> = {
      day: { classic: ['b5382343', 12552], cross: ['a6c549c3', 19017], diamond: ['61924b80', 28977], wide: ['629a38f5', 21047] },
      big: { classic: ['b78bed81', 12552], cross: ['6bbbaad8', 19017], diamond: ['68628dd3', 28977], wide: ['a8a2a63c', 21047] },
      cup: { classic: ['57a1e87a', 13395], cross: ['c1cfbec5', 19860], diamond: ['262736e8', 29820], wide: ['3d057855', 21890] },
      ucl: { classic: ['e90034d', 13395], cross: ['61c6f678', 19860], diamond: ['3f049ac7', 29820], wide: ['5b69c57e', 21890] },
    };
    for (const lighting of Object.keys(FROZEN) as Lighting[]) {
      for (const pattern of ['classic', 'cross', 'diamond', 'wide'] as const) {
        const rec = bake(lighting, pattern);
        expect([hashText(rec.rects.join('')).toString(16), rec.rects.length]).toEqual(FROZEN[lighting][pattern]);
        // the whole base is rectangles, so the stream above is the whole picture
        expect(rec.otherCalls.size).toBe(0);
      }
      expect(hashText(bake(lighting).rects.join('')).toString(16)).toBe(FROZEN[lighting].classic[0]);
    }
  });
});

describe('v14.0 the three earned cuts', () => {
  it('3) every tone stays between the light and the dark stripe, two tones each', () => {
    for (const pattern of STADIUM_MASTERY_MOW_PATTERNS) {
      const tones = new Set<number>();
      for (let u = 1; u < PITCH_WORLD_TURF_W; u += 7) {
        for (let v = 1; v < PITCH_WORLD_TURF_H; v += 11) tones.add(resolveStadiumMowTone(pattern, u, v));
      }
      expect(tones.size).toBe(2);
      for (const t of tones) {
        expect(t).toBeGreaterThan(0);
        expect(t).toBeLessThan(1);
      }
      // a visible step, never the full one of the classic stripes
      expect(Math.max(...tones) - Math.min(...tones)).toBeGreaterThanOrEqual(0.5);
      expect(Math.max(...tones) - Math.min(...tones)).toBeLessThan(0.9);
    }
  });

  it('4) each earned cut is told apart from every other on the grass, and none is busier than the diamond cut', () => {
    const field = (pattern: StadiumMowPattern): number[] => {
      const out: number[] = [];
      for (let v = 1; v < PITCH_WORLD_TURF_H; v += 6) {
        for (let u = 1; u < PITCH_WORLD_TURF_W; u += 6) out.push(resolveStadiumMowTone(pattern, u, v));
      }
      return out;
    };
    const fields = ALL_PATTERNS.map(field);
    for (let j = STADIUM_MOW_PATTERNS.length; j < fields.length; j += 1) {
      for (let i = 0; i < j; i += 1) {
        // the light and dark patches lie elsewhere, not only in slightly other tones
        const apart = fields[i].filter((t, k) => t < 0.5 !== fields[j][k] < 0.5).length / fields[i].length;
        expect(apart, `${ALL_PATTERNS[i]} / ${ALL_PATTERNS[j]}`).toBeGreaterThan(0.2);
      }
    }
    const busyness = (pattern: StadiumMowPattern): number => {
      let sum = 0;
      for (let v = 1; v < PITCH_WORLD_TURF_H; v += 2) {
        for (let u = 1; u < PITCH_WORLD_TURF_W; u += 2) {
          const t = resolveStadiumMowTone(pattern, u, v);
          if (u + 2 < PITCH_WORLD_TURF_W) sum += Math.abs(resolveStadiumMowTone(pattern, u + 2, v) - t);
          if (v + 2 < PITCH_WORLD_TURF_H) sum += Math.abs(resolveStadiumMowTone(pattern, u, v + 2) - t);
        }
      }
      return sum;
    };
    const diamond = busyness('diamond');
    for (const pattern of STADIUM_MASTERY_MOW_PATTERNS) expect(busyness(pattern), pattern).toBeLessThanOrEqual(diamond);
  });

  it('5) the shapes: checker rows on the 56px sheen, chevrons mirrored, a ring edge on the centre circle', () => {
    for (let v = 1; v < PITCH_WORLD_TURF_H - 2; v += 1) {
      const turns = resolveStadiumMowTone('checker_fine', 10, v) !== resolveStadiumMowTone('checker_fine', 10, v - 1);
      expect(turns).toBe(v % 56 === 0);
    }
    const midU = PITCH_WORLD_TURF_W / 2;
    const midV = PITCH_WORLD_TURF_H / 2;
    for (const pattern of ['chevron_royal', 'rings_arena'] as const) {
      for (let du = 1; du < midU; du += 13) {
        for (let dv = 1; dv < midV; dv += 17) {
          const t = resolveStadiumMowTone(pattern, midU + du, midV + dv);
          expect(resolveStadiumMowTone(pattern, midU - du, midV + dv)).toBe(t);
          expect(resolveStadiumMowTone(pattern, midU + du, midV - dv)).toBe(t);
        }
      }
    }
    // the arrowhead: the band seen on the axis lies nearer the halfway line higher up the pitch
    expect(resolveStadiumMowTone('chevron_royal', midU + 80, midV)).toBe(resolveStadiumMowTone('chevron_royal', midU + 8, midV + 100));
    const circleRx = Math.round(PITCH_WORLD_TURF_W * 0.087);
    expect(resolveStadiumMowTone('rings_arena', midU + circleRx - 2, midV)).not.toBe(
      resolveStadiumMowTone('rings_arena', midU + circleRx + 2, midV),
    );
  });

  it('6) a bake is deterministic, costs no more rectangles than the diamond cut and changes the turf alone', () => {
    const own = bake('day', 'cross').rects;
    const diamondCount = bake('day', 'diamond').rects.length;
    for (const pattern of STADIUM_MASTERY_MOW_PATTERNS) {
      const { rects, otherCalls } = bake('day', pattern);
      expect(otherCalls.size).toBe(0);
      expect(bake('day', pattern).rects).toEqual(rects);
      expect(rects.length).toBeLessThanOrEqual(diamondCount);
      let head = 0;
      while (rects[head] === own[head]) head += 1;
      let tail = 0;
      while (rects[rects.length - 1 - tail] === own[own.length - 1 - tail]) tail += 1;
      const changed = rects.slice(head, rects.length - tail);
      expect(changed.length).toBeGreaterThan(700);
      let area = 0;
      for (const line of changed) {
        const [x, y, w, h] = line.slice(line.lastIndexOf('|') + 1, -1).split(',').map(Number);
        expect(x >= PITCH_WORLD_PAD_X && x + w <= PITCH_WORLD_PAD_X + PITCH_WORLD_TURF_W).toBe(true);
        expect(y >= PITCH_WORLD_PAD_Y && y + h <= PITCH_WORLD_PAD_Y + PITCH_WORLD_TURF_H).toBe(true);
        area += w * h;
      }
      // (a run that happens to match the other cut's first or last one is not counted)
      expect(area).toBeGreaterThan(PITCH_WORLD_TURF_W * PITCH_WORLD_TURF_H * 0.98);
      expect(area).toBeLessThanOrEqual(PITCH_WORLD_TURF_W * PITCH_WORLD_TURF_H);
    }
  });

  it('7) one bake per ground: the same cut comes from the cache, another cut re-lays the base only', () => {
    const made: ReturnType<typeof createRecordingCanvas>[] = [];
    const renderer = new PitchStadiumRenderer({
      createCanvas: () => {
        const rec = createRecordingCanvas();
        made.push(rec);
        return rec.canvas;
      },
    });
    const params = { ...LIGHTING.day, ...KIT };
    const base = renderer.ensureBaseCanvas({ ...params, mowPattern: 'rings_arena' });
    renderer.ensureLightmapCanvases(params);
    const farStand = renderer.ensureFarStandCanvas(params);
    const drawn = () => made.map((rec) => rec.rects.length);
    const first = drawn();
    expect(made).toHaveLength(4);
    expect(renderer.ensureBaseCanvas({ ...params, mowPattern: 'rings_arena' })).toBe(base);
    expect(drawn()).toEqual(first);
    renderer.ensureBaseCanvas({ ...params, mowPattern: 'checker_fine' });
    const light = renderer.ensureLightmapCanvases(params);
    expect(renderer.ensureFarStandCanvas(params)).toBe(farStand);
    expect(made).toHaveLength(4);
    expect(light.multiplyCanvas).toBe(made[1].canvas);
    expect(drawn()[0]).toBeGreaterThan(first[0]);
    expect(drawn().slice(1)).toEqual(first.slice(1));
  });
});

describe('v14.0 the chosen cut is a look, never an input of the match', () => {
  it('8) no bake rolls a die', () => {
    const random = vi.spyOn(Math, 'random');
    for (const pattern of ALL_PATTERNS) {
      for (const lighting of Object.keys(LIGHTING) as Lighting[]) bake(lighting, pattern);
    }
    expect(random).not.toHaveBeenCalled();
  });

  it('9) the same seed plays the same half whatever cut is baked beside it', () => {
    const league = LEAGUES[1];
    const home = buildAiClubRoster(league.clubs[0], league.id).slice(0, 11);
    const away = buildAiClubRoster(league.clubs[5], league.id, new Set(home.map((p) => p.id))).slice(0, 11);
    const play = (mowOverride: StadiumMowPattern | null): string => {
      const sim: PitchSimState = createPitchSimState({
        seed: 'v1400-mow',
        homeTeamId: 'H',
        awayTeamId: 'A',
        home: { formation: '4-3-3', tactic: 'balanced', starters: home, chemistry: calculateChemistry('4-3-3', home, 'balanced', null), managerTraitId: null, managerOvr: 84, enteredAtMinute: {} },
        away: { formation: '4-3-3', tactic: 'balanced', starters: away, chemistry: calculateChemistry('4-3-3', away, 'balanced', null), managerTraitId: null, managerOvr: 82, enteredAtMinute: {} },
        startMinute: 0,
        endMinute: 45,
        half: 1,
        targetHomePossession: 55,
        homeShotsTarget: 7,
        awayShotsTarget: 4,
        homeShotsOnTargetTarget: 3,
        awayShotsOnTargetTarget: 2,
        homeXgTarget: 1.6,
        awayXgTarget: 0.9,
        homeGoalsSoFar: 0,
        awayGoalsSoFar: 0,
        liveResolve: true,
        events: [],
        preHandledKeys: [],
      });
      const rec = createRecordingCanvas();
      const renderer = new PitchStadiumRenderer({ createCanvas: () => rec.canvas });
      const trail: string[] = [];
      for (let tick = 0; tick < 60 * 25; tick += 1) {
        if (tick % 60 === 0) {
          renderer.ensureBaseCanvas({
            ...LIGHTING.day,
            ...KIT,
            isBigMatch: sim.isBigMatch,
            mowPattern: mowOverride ?? resolveStadiumMowPattern('user-club', 'none'),
          });
          trail.push(`${sim.matchMinuteFloat}|${sim.ball.x},${sim.ball.y},${sim.ball.z}`);
        }
        stepPitchSim(sim, FIXED_DT);
      }
      return JSON.stringify([trail, sim.liveEvents, sim.homeAgents.map((a) => [a.x, a.y]), sim.awayAgents.map((a) => [a.x, a.y])]);
    };
    const own = play(null);
    for (const pattern of STADIUM_MASTERY_MOW_PATTERNS) expect(play(pattern)).toBe(own);
  }, 120_000);

  it('10) the pitch lays the chosen cut over the ground\'s own and never hands it to the simulation', () => {
    expect(pitchMatchSrc).toContain('mowPattern: curMowOverride ?? resolveStadiumMowPattern(hClub.id, curFinalTheme),');
    expect(pitchMatchSrc).toContain('mowOverride = null,');
    expect(pitchMatchSrc.match(/ensureBaseCanvas\(/g)).toHaveLength(1);
    const start = pitchMatchSrc.indexOf('// Initialize or hot-sync structural simulation state ONLY');
    const end = pitchMatchSrc.indexOf('// Fixed-Timestep Accumulator Loop + Crisp Tactical 2D Renderer');
    const simEffect = pitchMatchSrc.slice(start, end);
    expect(start).toBeGreaterThan(0);
    expect(simEffect).toContain('createPitchSimState({');
    expect(simEffect).toContain('syncPitchSimConfig(simRef.current, {');
    expect(simEffect).toContain("isBigMatch: isBigMatch || finalTheme !== 'none',");
    expect(simEffect).not.toMatch(/mow/i);
    // only the live props carry it: the type, the default, the two copies, the deps and the read in the loop
    expect(pitchMatchSrc.match(/mowOverride/g)).toHaveLength(6);
  });

  it('11) the broadcast reads it once per match, for my own or a neutral ground, never for two friends\' screens', () => {
    expect(broadcastSrc).toContain('useState<MasteryMowId | null>(() => resolveEquippedMow(gameCtx.legacyState.mastery))');
    expect(broadcastSrc.indexOf('const [mowPref]')).toBeLessThan(broadcastSrc.indexOf('if (!halftime) return null;'));
    expect(broadcastSrc).toMatch(
      /const mowOverride =\s*!syncedPvpClock && \(halftime\.isUserHome \|\| isNeutralVenueMatch\(halftime\)\) \? mowPref : null;/,
    );
    expect(broadcastSrc).toContain('mowOverride={mowOverride}');
    expect(broadcastSrc).toContain('isBigMatch={Boolean(halftime.isKnockoutDecider || isFinalShowcase)}');
    expect(broadcastSrc).toContain('finalTheme={finalTheme}');
    expect(broadcastSrc.match(/mowPref/g)).toHaveLength(2);
  });

  it('12) nothing earned or nothing chosen leaves the ground\'s own cut', () => {
    const state = createEmptyMasteryState();
    expect(resolveEquippedMow(undefined)).toBeNull();
    expect(resolveEquippedMow(state)).toBeNull();
    const chosen = { ...state, equipped: { ...state.equipped, mow: 'chevron_royal' as const } };
    expect(resolveEquippedMow(chosen)).toBeNull();
    expect(resolveEquippedMow({ ...chosen, unlockedAt: { five_tactics: '2026-12-24T00:00:00.000Z' } })).toBe('chevron_royal');
  });
});
