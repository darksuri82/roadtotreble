import { describe, expect, it } from 'vitest';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import pitchMatch2dSrc from '../components/league/PitchMatch2D.tsx?raw';
import systemGuideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES } from '../components/common/WhatsNewModal';
import { FORMATIONS } from '../data/formations';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { calculateChemistry } from '../engine/chemistryEngine';
import { ALL_PLAYERS } from '../engine/dataLoader';
import {
  meterDist,
  meterSpeed,
  rollAdvance,
  rollLaunchSpeedForEnd,
  rollSpeedAtDistance,
  rollStopDistance,
  rollStopTime,
  ROLL_AIR_QUAD,
  ROLL_RESIST,
  stepRollingBall,
} from '../engine/pitchBallRoll';
import { createPitchCameraState, resolveTargetCamScale, stepPitchCamera } from '../engine/pitchCameraEngine';
import { resolveBroadcastBannerVisual } from '../engine/pitchPixelSprites';
import {
  createRefereeState,
  REFEREE_FOUL_STAND_M,
  REFEREE_SIGNAL_SEC,
  REFEREE_SPRINT_MS,
  stepReferee,
} from '../engine/pitchReferee';
import { createPitchSimState, FIXED_DT, indexMatchEventsWithStableKeys, stepPitchSim } from '../engine/pitchSimEngine';
import { resolveFacingOctant, resolvePitchSpriteRowForOctant } from '../engine/pitchSimTypes';
import type { PitchFoulStyle, PitchSimState } from '../engine/pitchSimTypes';
import {
  applyAgentSteering,
  applyFoulContactMotions,
  FOUL_DOWN_MAX_SEC,
  FOUL_DOWN_MIN_SEC,
  FOUL_STYLE_LABELS,
  FOUL_STYLE_POSES,
  isChallengeFromBehind,
  LOCO_ABS_MAX_SPEED_MS,
  LOCO_BACKPEDAL_MAX_MS,
  LOCO_RUN_MS,
  resolveFoulStyle,
  resolvePassFlightTiming,
} from '../engine/pitchSkillBallPhysics';
import type { MatchEvent } from '../types/league';
import { NOTES_SINCE_V1260, RELEASE_DEFAULT_TAB_STATE, RELEASE_LATEST, RELEASE_RANGE, RELEASE_TAB_IDS_QUOTED } from './releaseWindow';

// ----------------------------------------------------------------------------
// Helpers
// ----------------------------------------------------------------------------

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

const HOME = makeSquad(0);
const AWAY = makeSquad(2);

function makeSim(seed: string, events: MatchEvent[] = []): PitchSimState {
  return createPitchSimState({
    seed,
    homeTeamId: 'home-club',
    awayTeamId: 'away-club',
    home: {
      formation: '4-3-3',
      tactic: 'balanced',
      starters: HOME,
      chemistry: calculateChemistry('4-3-3', HOME, 'balanced', null),
      managerTraitId: null,
      managerOvr: 84,
    },
    away: {
      formation: '4-3-3',
      tactic: 'balanced',
      starters: AWAY,
      chemistry: calculateChemistry('4-3-3', AWAY, 'balanced', null),
      managerTraitId: null,
      managerOvr: 83,
    },
    targetHomePossession: 52,
    homeShotsTarget: 11,
    awayShotsTarget: 10,
    homeXgTarget: 1.5,
    awayXgTarget: 1.2,
    events: indexMatchEventsWithStableKeys(events).map(({ key, ev }) => ({ key, event: ev })),
    half: 1,
    startMinute: 1,
    endMinute: 45,
    homeGoalsSoFar: 0,
    awayGoalsSoFar: 0,
  });
}

function runHalf(sim: PitchSimState, onTick?: (sim: PitchSimState) => void): void {
  let ticks = 0;
  while (!sim.completed && ticks < 60 * 400) {
    stepPitchSim(sim, FIXED_DT);
    ticks += 1;
    if (onTick) onTick(sim);
  }
}

function pct(sorted: number[], q: number): number {
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))];
}

// ============================================================================
// 1. Metre-unit ball
// ============================================================================

describe('v12.50.0 metre-unit ball', () => {
  it('1. a rolling ball slows by turf resistance + a speed-squared drag, in closed form, and never speeds up', () => {
    // deceleration at 20 m/s and 5 m/s: a + c v^2
    for (const s0 of [20, 5]) {
      const h = 1e-3;
      const s1 = rollAdvance(s0, h).s;
      expect((s0 - s1) / h).toBeCloseTo(ROLL_RESIST + ROLL_AIR_QUAD * s0 * s0, 1);
    }
    // the closed forms agree with each other
    const s0 = 22;
    const tStop = rollStopTime(s0);
    expect(rollAdvance(s0, tStop + 0.01).d).toBeCloseTo(rollStopDistance(s0), 6);
    expect(rollAdvance(s0, tStop + 0.01).s).toBe(0);
    const at15 = rollSpeedAtDistance(s0, 15);
    expect(rollLaunchSpeedForEnd(15, at15)).toBeCloseTo(s0, 6);
    // a 22 m/s pass left alone dies out after ~40-70 m of turf, not after a few metres or never
    expect(rollStopDistance(s0)).toBeGreaterThan(40);
    expect(rollStopDistance(s0)).toBeLessThan(70);
    // stepping frame by frame: speed only ever goes down, the direction never turns
    const k = { x: 0.3, y: 0.4, vx: 18 / 105, vy: 6 / 68 };
    const dir0 = Math.atan2(k.vy * 68, k.vx * 105);
    let prev = meterSpeed(k.vx, k.vy);
    for (let i = 0; i < 600; i += 1) {
      stepRollingBall(k, FIXED_DT);
      const s = meterSpeed(k.vx, k.vy);
      expect(s).toBeLessThanOrEqual(prev + 1e-12);
      if (s > 0) expect(Math.atan2(k.vy * 68, k.vx * 105)).toBeCloseTo(dir0, 9);
      prev = s;
    }
  });

  it('2. pass paces are real (about twice a sprint), and a timed loft keeps the hang it asked for', () => {
    // a 20 m ground pass at the default pace takes ~0.7-1.0 s (v12.49 ~0.47 s)
    const g = resolvePassFlightTiming('ground_pass', 20 / 105, undefined, undefined, 20);
    expect(g.aerial).toBe(false);
    expect(g.duration).toBeGreaterThan(0.6);
    expect(g.duration).toBeLessThan(1.1);
    expect(20 / g.duration).toBeGreaterThan(LOCO_ABS_MAX_SPEED_MS * 1.3);
    // a goal kick / clearance with its own arc and pace: the old hang time (dist / pace, at least the loft)
    const gk = resolvePassFlightTiming('long_switch', 0.45, 0.5, 0.9);
    expect(gk.aerial).toBe(true);
    expect(gk.duration).toBeCloseTo(Math.min(1.45, Math.max(0.45 / 0.5, 0.72 * Math.sqrt((8 * 0.9) / 9.81 / 1))), 0);
  });

  it('3. over a real half: ground passes leave at ~15-36 m/s and arrive slower, nobody runs above the hard cap', () => {
    const sim = makeSim('v1250-real-half');
    const launches: number[] = [];
    const speeds: number[] = [];
    let lastSeq = sim.ball.touchSeq ?? 0;
    runHalf(sim, (s) => {
      const b = s.ball;
      if ((b.touchSeq ?? 0) !== lastSeq) {
        lastSeq = b.touchSeq ?? 0;
        if (b.ownerIdx === null && b.flightType === 'ground_pass' && b.flightProgress < 0.05) {
          launches.push(meterSpeed(b.vx, b.vy));
        }
      }
      if (s.director || s.restart || s.whistlePauseTimer > 0) return;
      for (const a of [...s.homeAgents, ...s.awayAgents]) speeds.push(meterSpeed(a.vx, a.vy));
    });
    expect(sim.completed).toBe(true);
    launches.sort((a, b) => a - b);
    speeds.sort((a, b) => a - b);
    expect(launches.length).toBeGreaterThan(10);
    expect(pct(launches, 0.5)).toBeGreaterThan(15);
    // v12.54 broadcast tempo (PASS_PACE_SCALE 0.56 -> 0.70): the median launch rose ~24 -> ~30 m/s
    expect(pct(launches, 0.5)).toBeLessThan(36);
    // gaits: the median player walks / jogs, a few sprint, nobody beyond the absolute cap (+12% burst)
    expect(pct(speeds, 0.5)).toBeGreaterThan(2);
    expect(pct(speeds, 0.5)).toBeLessThan(LOCO_RUN_MS);
    expect(speeds[speeds.length - 1]).toBeLessThanOrEqual(LOCO_ABS_MAX_SPEED_MS * 1.12 + 0.05);
    // v12.51 the near-top-speed share is read over three halves (one half is one sample: this seed reads
    // 0.105 on v12.51 and 0.087 on v12.50, six halves 0.070 on both)
    // v12.84 twelve halves (passes now lead a running man into his stride, so a receiver keeps his pace:
    // 0.080 -> 0.088 over twelve halves, while three halves of this seed swing 0.085 ~ 0.101)
    const pooled = [...speeds];
    for (const tag of Array.from({ length: 11 }, (_, i) => `v1250-real-half-${i + 1}`)) {
      runHalf(makeSim(tag), (s) => {
        if (s.director || s.restart || s.whistlePauseTimer > 0) return;
        for (const a of [...s.homeAgents, ...s.awayAgents]) pooled.push(meterSpeed(a.vx, a.vy));
      });
    }
    // v12.52 every top speed is ~10% quicker (PHY 70 9.99 -> 10.68 m/s), so "near the top" moves with it
    const over = pooled.filter((v) => v > 9.5 * 1.1).length / pooled.length;
    expect(over).toBeLessThan(0.1);
  }, 180000);
});

// ============================================================================
// 2. Gaits and 8 directions
// ============================================================================

describe('v12.50.0 gaits and 8 directions', () => {
  it('4. a man with no urgency runs at most a run, a wanted sprint is a sprint, and he stops on his mark', () => {
    const sim = makeSim('v1250-gaits');
    const a = sim.homeAgents[6];
    const mates = sim.homeAgents;
    const reset = () => {
      a.x = 0.3;
      a.y = 0.5;
      a.vx = 0;
      a.vy = 0;
    };
    const run = (sprintDemand: number, tx: number, ticks: number) => {
      let top = 0;
      for (let i = 0; i < ticks; i += 1) {
        applyAgentSteering({ agent: a, targetX: tx, targetY: 0.5, sprintDemand, teammates: mates, doctrine: sim.homeDoctrine, dt: FIXED_DT, skipSeparation: true });
        a.x += a.vx * FIXED_DT;
        a.y += a.vy * FIXED_DT;
        top = Math.max(top, meterSpeed(a.vx, a.vy));
      }
      return top;
    };
    reset();
    expect(run(0, 0.75, 240)).toBeLessThanOrEqual(LOCO_RUN_MS + 0.3);
    reset();
    expect(run(1, 0.75, 240)).toBeGreaterThan(LOCO_RUN_MS + 1.5);
    // arriving 10 m away: brakes in time and ends within a metre of the mark
    reset();
    run(1, 0.3 + 10 / 105, 360);
    expect(meterDist(a.x - (0.3 + 10 / 105), a.y - 0.5)).toBeLessThan(1);
    expect(meterSpeed(a.vx, a.vy)).toBeLessThan(1);
    expect(LOCO_BACKPEDAL_MAX_MS).toBeLessThanOrEqual(4.6);
  });

  it('5. facing resolves to 8 octants on the real pitch shape (with hysteresis) and each octant has its sprite row', () => {
    expect(resolveFacingOctant(0, undefined)).toBe(0);
    expect(resolveFacingOctant(Math.PI / 2, undefined)).toBe(2);
    expect(resolveFacingOctant(Math.PI, undefined)).toBe(4);
    expect(resolveFacingOctant(-Math.PI / 2, undefined)).toBe(6);
    // a heading just past the 22.5 deg border keeps the previous octant
    const nearBorder = Math.atan2(Math.tan((24 * Math.PI) / 180) * 105, 68);
    const raw = resolveFacingOctant(Math.atan2(Math.tan((24 * Math.PI) / 180) * 105 / 68, 1), undefined);
    expect(raw).toBe(1);
    expect(resolveFacingOctant(Math.atan2(Math.tan((24 * Math.PI) / 180) * 105 / 68, 1), 0)).toBe(0);
    expect(Number.isFinite(nearBorder)).toBe(true);
    // side views and their mirrors; straight toward / away from the camera keep the side
    expect(resolvePitchSpriteRowForOctant(0, true)).toBe(0);
    expect(resolvePitchSpriteRowForOctant(4, false)).toBe(1);
    const rows = new Set<number>();
    for (let o = 0; o < 8; o += 1) rows.add(resolvePitchSpriteRowForOctant(o, true));
    expect(rows.size).toBeGreaterThanOrEqual(6);
    for (const r of rows) {
      expect(r).toBeGreaterThanOrEqual(0);
      expect(r).toBeLessThan(10);
    }
  });
});

// ============================================================================
// 3. Fouls and the referee
// ============================================================================

describe('v12.50.0 fouls and the referee', () => {
  it('6. four more offences: a trip from behind, a high boot, obstruction and handball, each with its picture and tag', () => {
    const sim = makeSim('v1250-foul-kinds');
    for (let i = 0; i < 30; i += 1) stepPitchSim(sim, FIXED_DT);
    const fouler = sim.awayAgents[4];
    const victim = sim.homeAgents[9];
    for (const style of ['trip', 'high_foot', 'obstruction', 'handball'] as PitchFoulStyle[]) {
      expect(FOUL_STYLE_LABELS[style].length).toBeGreaterThan(0);
      expect(FOUL_STYLE_POSES[style].fouler.length).toBeGreaterThan(0);
    }
    // from behind: the challenger comes in against the victim's run
    const v = { ...victim, x: 0.5, y: 0.5, vx: 0.05, vy: 0 };
    expect(isChallengeFromBehind({ ...fouler, x: 0.48, y: 0.5 }, v)).toBe(true);
    expect(isChallengeFromBehind({ ...fouler, x: 0.52, y: 0.5 }, v)).toBe(false);
    const fromBehind = new Set<string>();
    for (let i = 0; i < 40; i += 1) {
      sim.simTime += 0.37;
      fromBehind.add(resolveFoulStyle(sim, { ...fouler, x: 0.48, y: 0.5, spriteAction: 'jog' }, false, v));
    }
    expect(fromBehind.has('trip')).toBe(true);
    for (const st of fromBehind) expect(['trip', 'tackle', 'slide']).toContain(st);
  });

  it('7. a man taken down stays down 1.5-2.5 s (still), then gets up; the fouler throws his arms up at the call', () => {
    const sim = makeSim('v1250-down');
    for (let i = 0; i < 30; i += 1) stepPitchSim(sim, FIXED_DT);
    const fouler = sim.awayAgents[4];
    const victim = sim.homeAgents[9];
    applyFoulContactMotions(sim, { fouler, victim, victimIsHome: true, style: 'trip', spotX: victim.x, spotY: victim.y });
    const down = victim.foulDownTimer ?? 0;
    expect(down).toBeGreaterThanOrEqual(FOUL_DOWN_MIN_SEC - 1e-9);
    expect(down).toBeLessThanOrEqual(FOUL_DOWN_MAX_SEC + 1e-9);
    // a stagger (push) is shorter
    const v2 = sim.homeAgents[8];
    applyFoulContactMotions(sim, { fouler: sim.awayAgents[5], victim: v2, victimIsHome: true, style: 'push', spotX: v2.x, spotY: v2.y });
    expect(v2.foulDownTimer ?? 0).toBeLessThan(FOUL_DOWN_MIN_SEC);
    // a cap (the set piece is staged right after)
    const v3 = sim.homeAgents[7];
    applyFoulContactMotions(sim, { fouler: sim.awayAgents[6], victim: v3, victimIsHome: true, style: 'tackle', spotX: v3.x, spotY: v3.y, maxDownSec: 1.2 });
    expect(v3.foulDownTimer ?? 0).toBeLessThanOrEqual(1.2 + 1e-9);
    // he does not move while down, then gets up
    const x0 = victim.x;
    const y0 = victim.y;
    let downTicks = 0;
    for (let i = 0; i < Math.ceil((down + 0.2) / FIXED_DT); i += 1) {
      const wasDown = (victim.foulDownTimer ?? 0) > 0;
      if (wasDown) downTicks += 1;
      applyAgentSteering({ agent: victim, targetX: 0.9, targetY: 0.5, sprintDemand: 1, teammates: sim.homeAgents, doctrine: sim.homeDoctrine, dt: FIXED_DT });
      if (wasDown) {
        expect(Math.hypot(victim.vx, victim.vy)).toBe(0);
        expect(victim.x).toBe(x0);
        expect(victim.y).toBe(y0);
      }
    }
    expect(downTicks * FIXED_DT).toBeGreaterThanOrEqual(FOUL_DOWN_MIN_SEC - 0.05);
    expect(victim.foulDownTimer ?? 0).toBe(0);
    // the protest: a beat after the whistle, the fouler raises both arms
    expect(sim.foulSpotHighlight).not.toBeNull();
    for (let i = 0; i < 50 && sim.foulSpotHighlight; i += 1) stepPitchSim(sim, FIXED_DT);
    expect(sim.foulSpotHighlight?.protested ?? true).toBe(true);
  });

  it('8. the referee runs the diagonal, comes to the foul (a few metres off), signals once and never outruns a referee', () => {
    const sim = makeSim('v1250-ref');
    expect(sim.referee).toBeDefined();
    const ref = sim.referee!;
    for (let i = 0; i < 240; i += 1) stepPitchSim(sim, FIXED_DT);
    // on the diagonal: away from the ball, inside the pitch
    expect(meterDist(ref.x - sim.ball.x, ref.y - sim.ball.y)).toBeGreaterThan(5);
    expect(ref.x).toBeGreaterThan(0.1);
    expect(ref.x).toBeLessThan(0.9);
    // a foul far from him: he signals once and comes over
    const victim = sim.homeAgents[9];
    const spotX = ref.x > 0.5 ? 0.25 : 0.75;
    const spotY = 0.5;
    applyFoulContactMotions(sim, { fouler: sim.awayAgents[4], victim, victimIsHome: true, style: 'tackle', spotX, spotY });
    sim.foulSpotHighlight!.ttl = 30;
    sim.foulSpotHighlight!.maxTtl = 30;
    const d0 = meterDist(ref.x - spotX, ref.y - spotY);
    let signals = 0;
    let wasSignalling = false;
    let topSpeed = 0;
    for (let i = 0; i < 60 * 12; i += 1) {
      stepReferee(sim, FIXED_DT);
      const sig = ref.signalTimer > 0;
      if (sig && !wasSignalling) signals += 1;
      wasSignalling = sig;
      topSpeed = Math.max(topSpeed, meterSpeed(ref.vx, ref.vy));
    }
    expect(signals).toBe(1);
    expect(topSpeed).toBeLessThanOrEqual(REFEREE_SPRINT_MS + 1e-6);
    const d1 = meterDist(ref.x - spotX, ref.y - spotY);
    expect(d1).toBeLessThan(d0);
    expect(d1).toBeGreaterThan(REFEREE_FOUL_STAND_M - 1);
    expect(d1).toBeLessThan(REFEREE_FOUL_STAND_M + 1.5);
    expect(REFEREE_SIGNAL_SEC).toBeGreaterThan(0.5);
    // a fresh state stands in midfield
    const fresh = createRefereeState();
    expect(fresh.x).toBe(0.5);
  });

  it('9. the ribbon names the offence on an earned free kick / penalty, and the club when there is none', () => {
    const pk = resolveBroadcastBannerVisual({ kind: 'penalty_kick', title: '페널티킥', subtitle: FOUL_STYLE_LABELS.handball, accentColor: '#fff' }, 'MCI');
    expect(pk.text).toBe(`페널티킥 · ${FOUL_STYLE_LABELS.handball}`);
    const fk = resolveBroadcastBannerVisual({ kind: 'free_kick', title: '프리킥', accentColor: '#fff' }, 'MCI');
    expect(fk.text).toBe('프리킥 · MCI');
  });

  it('10. at the whistle the camera pushes in a little (capped) and 1x eases out of a short slow-motion', () => {
    const base = resolveTargetCamScale(1, undefined, 900, 420, 'wide_tv', false);
    const cam = createPitchCameraState(0.5, 0.5, 1, 'wide_tv');
    const step = (zoomBoost: number) => {
      for (let i = 0; i < 240; i += 1) {
        stepPitchCamera(cam, { targetX: 0.5, targetY: 0.5, velX: 0, velY: 0, frameDelta: 1 / 60, viewW: 900, viewH: 420, speedMult: 1, zoomBoost });
      }
      return cam.camScale;
    };
    expect(step(1)).toBeCloseTo(base, 3);
    expect(step(1.1)).toBeCloseTo(base * 1.1, 2);
    expect(step(3)).toBeCloseTo(base * 1.2, 2);
    expect(pitchMatch2dSrc).toContain('WHISTLE_SLOWMO_SEC = 0.4');
    expect(pitchMatch2dSrc).toContain('resolveWhistleSlowMoPace(sim, curSpeed)');
    // the referee has no foot ring / name pill and wears a kit clear of both sides and both keepers
    expect(pitchMatch2dSrc).toContain("item.kind === 'referee'");
    expect(pitchMatch2dSrc).toContain('resolveGkPrimaryColor(homeFill)');
  });
});

// ============================================================================
// 4. Release
// ============================================================================

describe('v12.50.0 release', () => {
  it('11. v12.50.0 stays in the notes under v12.57.0 (its update tab rolled off the 5-tab window), the guide in step and without meta words', () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 7].version).toBe('v12.53.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 7].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 9].version).toBe('v12.51.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 9].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 10].version).toBe('v12.50.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 10].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 11].version).toBe('v12.49.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 11].tag).toBe('FEATURE');
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    // v12.55.0: the v12.50.0 tab rolled off the popup (it lives on in the full patch notes)
    expect(whatsNewSrc).not.toContain('version="v12.50.0"');
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((s) => s.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc).not.toContain('version="v12.45.0"');
    expect(whatsNewSrc.match(/\bisLatest\b\n/g)?.length ?? 0).toBe(1);
    const text = [PATCH_NOTES[NOTES_SINCE_V1260 + 10].codename, PATCH_NOTES[NOTES_SINCE_V1260 + 10].summary, ...PATCH_NOTES[NOTES_SINCE_V1260 + 10].sections.flatMap((s) => [s.category, ...s.items])].join('\n');
    expect(text).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(whatsNewSrc).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(whatsNewSrc).not.toMatch(/backdrop-blur|zoom:/);
    // the guide tells about the referee and the new offences
    expect(systemGuideSrc).toContain('주심');
    expect(systemGuideSrc).toContain('핸드볼');
  });
});
