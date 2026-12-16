import { describe, expect, it } from 'vitest';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import buildupSrc from '../engine/pitchBuildupIntelligence.ts?raw';
import pressEscapeSrc from '../engine/pitchPressEscapeEngine.ts?raw';
import pressingSrc from '../engine/pitchPressingSystems.ts?raw';
import { WHATS_NEW_MAX_UPDATES } from '../components/common/WhatsNewModal';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { FORMATIONS } from '../data/formations';
import { calculateChemistry } from '../engine/chemistryEngine';
import { ALL_PLAYERS } from '../engine/dataLoader';
import {
  applyBypassToSupportTarget,
  BAIT_PAUSE_MAX_SEC,
  BAIT_PAUSE_MIN_SEC,
  DROP_NINE_COME_SHORT,
  evaluatePressBaitPause,
  evaluateShortToLongBypass,
  getBuildupStats,
  isPressBaitHolding,
  keeperCountsAsPlusOne,
  noteBypassRead,
  notePressBaitStart,
  resolveBuildupBackUnit,
  resolveGoalKickCbSplit,
} from '../engine/pitchBuildupIntelligence';
import {
  DIAG45_OFFSET,
  ESCAPE_SPOT_MIN_BALL_DIST,
  getPressEscapeSide,
  getPressEscapeStats,
  PRESS_ESCAPE_PRINCIPLES,
  PRESS_ESCAPE_REFRESH_TICKS,
  readJumpedPressers,
  refreshPressEscapePicture,
  resolveEscapeLatencySec,
  resolveEscapeReadChance,
  resolveEscapeReadSkill,
  resolveOpenBodyReception,
  resolvePressEscapePassBonus,
} from '../engine/pitchPressEscapeEngine';
import type { PressEscapePicture } from '../engine/pitchPressEscapeEngine';
import {
  buildPressingPlan,
  COMPASS_MIN_BALL_DIST,
  getPressingSide,
  getPressingStats,
  MARK_FATIGUE_STAMINA,
  resolvePressingMode,
} from '../engine/pitchPressingSystems';
import { createPitchSimState, FIXED_DT, stepPitchSim } from '../engine/pitchSimEngine';
import { getAttackDepth, resolveReceptionTouchPlan } from '../engine/pitchSkillBallPhysics';
import type { PitchRestartState, PitchSimState, PlayerAgentState } from '../engine/pitchSimTypes';
import type { FormationId } from '../types/game';
import type { TacticId } from '../types/league';
import type { Player } from '../types/player';
import { NOTES_SINCE_V1260, RELEASE_DEFAULT_TAB_STATE, RELEASE_LATEST } from './releaseWindow';

// ============================================================================
// Helpers
// ============================================================================

function makeSquad(formation: FormationId, offset: number): Player[] {
  const used = new Set<string>();
  return FORMATIONS[formation].slots.map((slot, idx) => {
    const pick =
      ALL_PLAYERS.slice(offset * 20).find((p) => !used.has(p.id) && p.position === slot.position) ??
      ALL_PLAYERS[(idx + offset * 11) % ALL_PLAYERS.length];
    used.add(pick.id);
    return pick;
  });
}

/** The strongest / a weak (60+) eleven for the formation. */
function rankedSquad(formation: FormationId, strong: boolean): Player[] {
  const used = new Set<string>();
  return FORMATIONS[formation].slots.map((slot) => {
    const pool = ALL_PLAYERS.filter((p) => !used.has(p.id) && p.position === slot.position).sort((a, b) =>
      strong ? b.ovr - a.ovr || a.id.localeCompare(b.id) : a.ovr - b.ovr || a.id.localeCompare(b.id),
    );
    const pick = pool.find((p) => (strong ? true : p.ovr >= 60)) ?? pool[0];
    used.add(pick.id);
    return pick;
  });
}

function makeSim(
  seed: string,
  opts: {
    homeTactic?: TacticId;
    awayTactic?: TacticId;
    formation?: FormationId;
    home?: Player[];
    away?: Player[];
    homeChem?: number;
    awayChem?: number;
    startMinute?: number;
  } = {},
): PitchSimState {
  const homeTactic = opts.homeTactic ?? 'balanced';
  const awayTactic = opts.awayTactic ?? 'balanced';
  const formation = opts.formation ?? '4-3-3';
  const home = opts.home ?? makeSquad(formation, 0);
  const away = opts.away ?? makeSquad(formation, 2);
  const hc = calculateChemistry(formation, home, homeTactic, null);
  const ac = calculateChemistry(formation, away, awayTactic, null);
  return createPitchSimState({
    seed,
    homeTeamId: 'home-club',
    awayTeamId: 'away-club',
    home: {
      formation,
      tactic: homeTactic,
      starters: home,
      chemistry: opts.homeChem === undefined ? hc : { ...hc, total: opts.homeChem },
      managerTraitId: null,
      managerOvr: 84,
    },
    away: {
      formation,
      tactic: awayTactic,
      starters: away,
      chemistry: opts.awayChem === undefined ? ac : { ...ac, total: opts.awayChem },
      managerTraitId: null,
      managerOvr: 83,
    },
    targetHomePossession: 50,
    homeShotsTarget: 10,
    awayShotsTarget: 10,
    homeXgTarget: 1.3,
    awayXgTarget: 1.3,
    events: [],
    half: 1,
    startMinute: opts.startMinute ?? 1,
    endMinute: 45,
    homeGoalsSoFar: 0,
    awayGoalsSoFar: 0,
  });
}

// Reads the restart afresh (stepping the sim changes it; a plain property read stays narrowed)
function liveRestart(sim: PitchSimState): PitchRestartState | null {
  return sim.restart;
}

function isRestartBeforeRelease(sim: PitchSimState): boolean {
  const r = liveRestart(sim);
  return r !== null && r.phase !== 'release';
}

function place(a: PlayerAgentState, x: number, y: number, vx = 0, vy = 0): void {
  a.x = x;
  a.y = y;
  a.prevX = x;
  a.prevY = y;
  a.vx = vx;
  a.vy = vy;
  a.targetX = x;
  a.targetY = y;
}

/**
 * An open-play picture with nothing scripted running: home (attacking toward x = 1) parked high up
 * the pitch, away parked on its own goal line, so only the men a scene places take part.
 */
function scene(seed: string, homeTactic: TacticId = 'possession', awayTactic: TacticId = 'balanced'): PitchSimState {
  const sim = makeSim(seed, { homeTactic, awayTactic, startMinute: 20 });
  sim.restart = null;
  sim.director = null;
  sim.kickoffPending = null;
  sim.activeSkillMove = null;
  sim.activeDuel = null;
  sim.thirdMan = null;
  sim.varReview = null;
  sim.oneTwoWall.active = false;
  sim.simTime = 10;
  for (const a of sim.homeAgents) {
    a.staminaPct = 100;
    if (a.slotIndex === 0) place(a, 0.04, 0.42);
    else place(a, 0.88, 0.06 + a.slotIndex * 0.08);
  }
  for (const a of sim.awayAgents) {
    a.staminaPct = 100;
    if (a.slotIndex === 0) place(a, 0.97, 0.5);
    else place(a, 0.95, 0.06 + a.slotIndex * 0.08);
  }
  return sim;
}

function giveBall(sim: PitchSimState, a: PlayerAgentState): void {
  const b = sim.ball;
  b.ownerTeamIsHome = a.isHome;
  b.ownerIdx = a.slotIndex;
  b.passTargetIdx = null;
  b.passTargetTeamIsHome = null;
  b.flightProgress = 1;
  b.x = a.x;
  b.y = a.y;
  b.z = 0;
  b.prevX = a.x;
  b.prevY = a.y;
  b.prevZ = 0;
  b.vx = 0;
  b.vy = 0;
  b.vz = 0;
  sim.possessionIsHome = a.isHome;
}

/** Elite (IQ / passing / composure 92+, chemistry 100) or raw (50 / 50 / 45, chemistry 40) heads. */
function setMind(sim: PitchSimState, isHome: boolean, elite: boolean): void {
  const team = isHome ? sim.homeAgents : sim.awayAgents;
  for (const a of team) {
    a.profile.footballIq = elite ? 94 : 50;
    a.profile.composure = elite ? 94 : 45;
    a.profile.attrs = { ...a.profile.attrs, pas: elite ? 92 : 50 };
  }
  const d = isHome ? sim.homeDoctrine : sim.awayDoctrine;
  d.teamChemistry = elite ? 100 : 40;
  d.composure = elite ? 0.9 : 0.5;
}

/** The scene's opponents' shape memory: where they stood (a jumper's spot overridden). */
function rememberShape(sim: PitchSimState, jumps: Record<number, { x: number; y: number }> = {}): void {
  const side = getPressEscapeSide(sim, true);
  for (let i = 0; i < 11; i += 1) {
    const o = sim.awayAgents[i];
    side.oppMemX[i] = jumps[i]?.x ?? o.x;
    side.oppMemY[i] = jumps[i]?.y ?? o.y;
  }
  side.memReady = true;
}

interface EscapeScene {
  carrier: PlayerAgentState;
  /** Run after the side state is reset (shape memory). */
  after?: () => void;
}

/** Twice over (the second look after the slowest reaction delay) - the picture a side reads. */
function lookTwice(sim: PitchSimState, carrier: PlayerAgentState): PressEscapePicture | null {
  refreshPressEscapePicture({ state: sim, isHome: true, agents: sim.homeAgents, oppAgents: sim.awayAgents, carrier, tickIdx: 0 });
  sim.simTime += 0.6;
  return refreshPressEscapePicture({
    state: sim,
    isHome: true,
    agents: sim.homeAgents,
    oppAgents: sim.awayAgents,
    carrier,
    tickIdx: PRESS_ESCAPE_REFRESH_TICKS,
  });
}

/** Share of 40 independent looks (fresh side state, other club keys) in which the pattern is read. */
function readShare(
  sim: PitchSimState,
  build: () => EscapeScene,
  picked: (p: PressEscapePicture | null) => boolean,
  tag: string,
): number {
  let hits = 0;
  const n = 40;
  for (let k = 0; k < n; k += 1) {
    sim.pressEscapeHome = undefined;
    sim.homeTeamId = `v1246-${tag}-${k}`;
    sim.simTime = 10;
    const sc = build();
    sc.after?.();
    if (picked(lookTwice(sim, sc.carrier))) hits += 1;
  }
  return hits / n;
}

/** The first of up to 12 looks (other club keys) in which the pattern is read. */
function firstRead(
  sim: PitchSimState,
  build: () => EscapeScene,
  picked: (p: PressEscapePicture | null) => boolean,
  tag: string,
): PressEscapePicture | null {
  for (let k = 0; k < 12; k += 1) {
    sim.pressEscapeHome = undefined;
    sim.homeTeamId = `v1246-${tag}-${k}`;
    sim.simTime = 10;
    const sc = build();
    sc.after?.();
    const p = lookTwice(sim, sc.carrier);
    if (picked(p)) return p;
  }
  return null;
}

// ── the escape scenes (home builds toward x = 1) ─────────────────────────────────────────────────

/** #1 their 9 bends his run onto the line to our other centre-back; the CDM steps outside his angle. */
function channelScene(sim: PitchSimState): EscapeScene {
  const h = sim.homeAgents;
  const a = sim.awayAgents;
  place(h[2], 0.2, 0.38);
  place(h[3], 0.2, 0.64);
  place(h[5], 0.3, 0.52);
  place(a[9], 0.205, 0.45);
  giveBall(sim, h[2]);
  return { carrier: h[2] };
}

/** #2 their 9 jumped out of his spot at our centre-back: the CM follows into the pocket he left. */
function pocketScene(sim: PitchSimState, jumperIdx = 9): EscapeScene {
  const h = sim.homeAgents;
  const a = sim.awayAgents;
  place(h[2], 0.2, 0.4);
  place(h[3], 0.17, 0.68);
  place(h[6], 0.42, 0.6);
  place(h[9], 0.52, 0.36);
  place(a[jumperIdx], 0.25, 0.47, -0.1, -0.1);
  giveBall(sim, h[2]);
  return { carrier: h[2], after: () => rememberShape(sim, { [jumperIdx]: { x: 0.34, y: 0.56 } }) };
}

/** #3 the CDM is in their 9's shadow; the CM a line up drops and lays it back to him. */
function skipScene(sim: PitchSimState): EscapeScene {
  const h = sim.homeAgents;
  const a = sim.awayAgents;
  place(h[2], 0.2, 0.4);
  place(h[5], 0.32, 0.42);
  place(h[6], 0.48, 0.18);
  place(a[9], 0.27, 0.415);
  giveBall(sim, h[2]);
  return { carrier: h[2] };
}

/** #6 our left-back pressed on the touchline, their line high: a 45-degree supporter and a runner. */
function diagScene(sim: PitchSimState): EscapeScene {
  const h = sim.homeAgents;
  const a = sim.awayAgents;
  place(h[1], 0.4, 0.1);
  place(h[6], 0.36, 0.3);
  place(h[8], 0.62, 0.2);
  for (let i = 1; i < a.length; i += 1) place(a[i], 0.7, 0.32 + (i - 1) * 0.065);
  place(a[10], 0.44, 0.13);
  giveBall(sim, h[1]);
  return { carrier: h[1] };
}

// ============================================================================
// Tests
// ============================================================================

describe('v12.46 build-up +1, the six press escapes, two pressing systems and the mastery gap', () => {
  it('1. the +1 back unit: their pressers + 1 (keeper counted when he plays), centre-back width from their press', () => {
    const sim = scene('v1246-backunit');
    const h = sim.homeAgents;
    for (const i of [2, 3]) {
      h[i].profile.footballIq = 70;
      h[i].profile.playstyles = [];
      h[i].profile.assignedRole = null;
    }
    place(h[2], 0.12, 0.38);
    place(h[3], 0.12, 0.62);
    place(h[1], 0.2, 0.12);
    place(h[4], 0.2, 0.88);
    place(h[5], 0.24, 0.5);
    giveBall(sim, h[2]);
    const playing = { ...sim.homeDoctrine, tactic: 'possession' as const, gkBuildupSupport: 0.82 };
    const keeperStays = { ...sim.homeDoctrine, tactic: 'possession' as const, gkBuildupSupport: 0.3 };
    const press = (n: number, central: boolean) => {
      for (let i = 1; i < sim.awayAgents.length; i += 1) place(sim.awayAgents[i], 0.95, 0.06 + i * 0.08);
      const ys = central ? [0.47, 0.53, 0.5, 0.44, 0.56] : [0.2, 0.8, 0.15, 0.85, 0.25];
      for (let k = 0; k < n; k += 1) place(sim.awayAgents[6 + k], 0.3, ys[k]);
    };
    const unit = (doctrine: typeof playing) =>
      resolveBuildupBackUnit({
        agents: sim.homeAgents,
        oppAgents: sim.awayAgents,
        isHome: true,
        doctrine,
        carrierIdx: 2,
        lavolpianaSlot: -1,
      });

    expect(keeperCountsAsPlusOne(h[0], playing)).toBe(true);
    for (const [n, outfield] of [
      [1, 2],
      [2, 2],
      [3, 3],
      [5, 3],
    ] as const) {
      press(n, true);
      const u = unit(playing);
      expect(u.oppPressCount, `${n} pressers`).toBe(n);
      expect(u.target).toBe(Math.min(4, n + 1));
      expect(u.gkCounts).toBe(true);
      expect(u.backIdxs.length, `${n} pressers`).toBe(outfield);
      expect(u.backIdxs).toContain(2);
      expect(u.backIdxs).toContain(3);
      // everyone not in the unit plays between the lines
      expect(u.releasedIdxs.every((i) => !u.backIdxs.includes(i))).toBe(true);
    }
    // a keeper who does not play out: the outfield men make the +1 themselves
    h[0].profile.playstyles = h[0].profile.playstyles.filter((p) => p !== 'sweeper_keeper');
    h[0].profile.assignedRole = null;
    press(3, true);
    expect(keeperCountsAsPlusOne(h[0], keeperStays)).toBe(false);
    const own = unit(keeperStays);
    expect(own.gkCounts).toBe(false);
    expect(own.backIdxs.length).toBe(4);

    // their press through the middle -> centre-backs split wide (the pivot lane opens); wide -> narrow
    press(2, true);
    expect(unit(playing).cbWide).toBe(true);
    press(2, false);
    expect(unit(playing).cbWide).toBe(false);

    // Stones: a ball-playing centre-back walks into midfield against a light press
    h[3].profile.playstyles = ['ball_playing_cb'];
    h[3].profile.footballIq = 88;
    press(2, true);
    const stones = unit(playing);
    expect(stones.variant).toBe('stones_pivot');
    expect(stones.stonesIdx).toBe(3);
    expect(stones.releasedIdxs).toContain(3);

    // three centre-backs -> the three-back build-up
    const s352 = makeSim('v1246-backunit-352', { formation: '3-5-2' });
    const u352 = resolveBuildupBackUnit({
      agents: s352.homeAgents,
      oppAgents: s352.awayAgents,
      isHome: true,
      doctrine: playing,
      carrierIdx: 1,
      lavolpianaSlot: -1,
    });
    expect(u352.variant).toBe('three_back');
  });

  it('2. 2019 goal-kick law: both centre-backs take it inside the box, split wider when they press it', () => {
    const calm = resolveGoalKickCbSplit(0);
    const pressed = resolveGoalKickCbSplit(3);
    const boxDepth = 16.5 / 105;
    const boxHalf = 20.16 / 68;
    for (const s of [calm, pressed]) {
      expect(s.depth).toBeLessThan(boxDepth);
      expect(s.halfWidth).toBeLessThan(boxHalf);
      expect(s.halfWidth).toBeGreaterThan(0.18);
    }
    expect(pressed.halfWidth).toBeGreaterThan(calm.halfWidth);

    // through the engine: the ball over our byline off their boot -> a short goal kick is staged with
    // the two centre-backs either side of the keeper inside the box
    let checked = 0;
    for (let s = 0; s < 8 && checked === 0; s += 1) {
      const sim = makeSim(`v1246-goalkick-${s}`, { homeTactic: 'possession', awayTactic: 'balanced' });
      for (let i = 0; i < 120; i += 1) stepPitchSim(sim, FIXED_DT);
      sim.restart = null;
      sim.director = null;
      sim.activeDuel = null;
      sim.activeSkillMove = null;
      for (const a of [...sim.homeAgents, ...sim.awayAgents]) {
        if (Math.hypot(a.x - 0.03, a.y - 0.3) < 0.12) place(a, Math.max(a.x, 0.1), 0.55);
      }
      const b = sim.ball;
      b.ownerTeamIsHome = null;
      b.ownerIdx = null;
      b.x = 0.03;
      b.y = 0.3;
      b.z = 0;
      b.prevX = 0.03;
      b.prevY = 0.3;
      b.prevZ = 0;
      b.vx = -0.5;
      b.vy = 0;
      b.vz = 0;
      b.flightType = 'loose';
      b.flightProgress = 1;
      b.passTargetIdx = null;
      b.passTargetTeamIsHome = null;
      b.receptionWindow = 0;
      b.lastTouchTeamIsHome = false;
      b.lastTouchIdx = 9;
      for (let t = 0; t < 40 && !liveRestart(sim); t += 1) stepPitchSim(sim, FIXED_DT);
      const r = liveRestart(sim);
      if (!r || r.kind !== 'goal_kick' || r.goalKickMode !== 'short_buildup') continue;
      expect(r.teamIsHome).toBe(true);
      const [c0, c1] = r.offerIdxs;
      // where they stand when the kick is taken (end of the walk / set)
      let at0 = { x: 0, y: 0, tx: 0, ty: 0 };
      let at1 = { x: 0, y: 0, tx: 0, ty: 0 };
      for (let t = 0; t < 60 * 6 && isRestartBeforeRelease(sim); t += 1) {
        stepPitchSim(sim, FIXED_DT);
        const g0 = sim.homeAgents[c0];
        const g1 = sim.homeAgents[c1];
        at0 = { x: g0.x, y: g0.y, tx: g0.targetX, ty: g0.targetY };
        at1 = { x: g1.x, y: g1.y, tx: g1.targetX, ty: g1.targetY };
      }
      const a0 = at0;
      const a1 = at1;
      // their spots: the split inside the box
      const split = resolveGoalKickCbSplit(0);
      for (const a of [a0, a1]) {
        expect(getAttackDepth(true, a.tx)).toBeCloseTo(split.depth, 6);
        expect([0.22, 0.25].some((w) => Math.abs(Math.abs(a.ty - 0.5) - w) < 1e-6)).toBe(true);
      }
      expect(sim.homeAgents[c0].profile.subPosition).toBe('CB');
      expect(sim.homeAgents[c1].profile.subPosition).toBe('CB');
      for (const a of [a0, a1]) {
        expect(getAttackDepth(true, a.x)).toBeLessThan(boxDepth + 0.03);
        expect(Math.abs(a.y - 0.5)).toBeLessThan(boxHalf + 0.03);
      }
      expect((a0.y - 0.5) * (a1.y - 0.5)).toBeLessThan(0);
      expect(getBuildupStats(sim, true).goalKickInBoxSplits).toBeGreaterThan(0);
      checked += 1;
    }
    expect(checked).toBe(1);
  }, 60_000);

  it('3. De Zerbi bait: a composed, sharp centre-back stops it under his sole while their man stands off', () => {
    const sim = scene('v1246-bait', 'possession');
    const h = sim.homeAgents;
    const a = sim.awayAgents;
    place(h[2], 0.22, 0.4);
    place(a[9], 0.37, 0.4);
    giveBall(sim, h[2]);
    const doctrine = sim.homeDoctrine;
    const evalAt = (seq: number) => {
      sim.ball.touchSeq = seq;
      return evaluatePressBaitPause({ state: sim, isHome: true, carrier: h[2], oppAgents: a, doctrine });
    };
    const rate = () => {
      let n = 0;
      for (let seq = 0; seq < 80; seq += 1) {
        const d = evalAt(seq);
        if (!d) continue;
        n += 1;
        expect(d.pauseSec).toBeGreaterThanOrEqual(BAIT_PAUSE_MIN_SEC);
        expect(d.pauseSec).toBeLessThanOrEqual(BAIT_PAUSE_MAX_SEC);
        expect(['trap_sole_kill', 'dribble_slow_stalk']).toContain(d.pose);
        expect(d.oppIdx).toBe(9);
      }
      return n / 80;
    };
    h[2].profile.footballIq = 96;
    h[2].profile.composure = 96;
    const elite = rate();
    expect(elite).toBeGreaterThan(0.65);
    // the head and the nerve for it, or no bait at all
    h[2].profile.footballIq = 70;
    expect(rate()).toBe(0);
    h[2].profile.footballIq = 96;
    h[2].profile.composure = 60;
    expect(rate()).toBe(0);
    h[2].profile.composure = 96;

    const seq = Array.from({ length: 80 }, (_, k) => k).find((k) => evalAt(k) !== null) ?? 0;
    // their man too close (already on him), or flying in -> nothing to wait for
    place(a[9], 0.28, 0.4);
    expect(evalAt(seq)).toBeNull();
    place(a[9], 0.37, 0.4, -0.12, 0);
    expect(evalAt(seq)).toBeNull();
    place(a[9], 0.37, 0.4);
    // a side that does not play out from the back, without a ball-playing centre-back
    h[2].profile.playstyles = [];
    h[2].profile.assignedRole = null;
    sim.homeDoctrine.tactic = 'counter';
    expect(evalAt(seq)).toBeNull();
    sim.homeDoctrine.tactic = 'possession';
    // too far up the pitch for it
    place(h[2], 0.55, 0.4);
    place(a[9], 0.7, 0.4);
    giveBall(sim, h[2]);
    expect(evalAt(seq)).toBeNull();
    place(h[2], 0.22, 0.4);
    place(a[9], 0.37, 0.4);
    giveBall(sim, h[2]);

    const d = evalAt(seq);
    expect(d).not.toBeNull();
    notePressBaitStart(sim, true, 2, d!);
    expect(isPressBaitHolding(sim, true, 2)).toBe(true);
    expect(getBuildupStats(sim, true).baitAttempts).toBe(1);
    // one bait at a time (cool-down), and it ends with the pause
    expect(evalAt(seq)).toBeNull();
    sim.simTime += d!.pauseSec + 0.01;
    expect(isPressBaitHolding(sim, true, 2)).toBe(false);
  });

  it('4. short-to-long over a man-to-man press: a sharp passer reads it, a raw one keeps playing short', () => {
    const sim = scene('v1246-bypass', 'possession', 'gegenpressing');
    const h = sim.homeAgents;
    const a = sim.awayAgents;
    place(h[2], 0.18, 0.42);
    place(h[3], 0.18, 0.62);
    place(h[5], 0.32, 0.48);
    place(h[1], 0.24, 0.2);
    place(h[9], 0.62, 0.5);
    h[9].profile.attrs = { ...h[9].profile.attrs, aer: 85 };
    // their press marks every short option
    place(a[9], 0.2, 0.6);
    place(a[8], 0.3, 0.47);
    place(a[10], 0.25, 0.22);
    giveBall(sim, h[2]);
    const read = (elite: boolean) => {
      h[2].profile.footballIq = elite ? 95 : 55;
      h[2].profile.composure = elite ? 95 : 50;
      let reads = 0;
      let seen = 0;
      for (let seq = 0; seq < 60; seq += 1) {
        sim.ball.touchSeq = seq;
        const b = evaluateShortToLongBypass({ state: sim, isHome: true, carrier: h[2], agents: h, oppAgents: a, doctrine: sim.homeDoctrine });
        expect(b).not.toBeNull();
        seen += 1;
        expect(b!.targets).toContain(9);
        expect(b!.dropNineIdx).toBe(9);
        if (b!.read) reads += 1;
      }
      return reads / seen;
    };
    const sharp = read(true);
    const raw = read(false);
    expect(sharp).toBeGreaterThan(0.8);
    expect(raw).toBeLessThan(0.25);

    // read: the 9 comes short and drags his centre-back
    h[2].profile.footballIq = 95;
    h[2].profile.composure = 95;
    sim.ball.touchSeq = 3;
    const b = evaluateShortToLongBypass({ state: sim, isHome: true, carrier: h[2], agents: h, oppAgents: a, doctrine: sim.homeDoctrine })!;
    noteBypassRead(sim, true, b);
    expect(getBuildupStats(sim, true).bypassReads).toBe(1);
    const t = applyBypassToSupportTarget({ state: sim, isHome: true, agent: h[9], idx: 9, targetX: 0.7, targetY: 0.5, sprintDemand: 0.5 });
    expect(t.active).toBe(true);
    expect(getAttackDepth(true, t.x)).toBeCloseTo(0.62 - DROP_NINE_COME_SHORT, 5);

    // nobody marked -> no long ball forced
    place(a[9], 0.9, 0.6);
    place(a[8], 0.9, 0.47);
    place(a[10], 0.9, 0.22);
    sim.buildupHome = undefined;
    expect(evaluateShortToLongBypass({ state: sim, isHome: true, carrier: h[2], agents: h, oppAgents: a, doctrine: sim.homeDoctrine })).toBeNull();
  });

  it('5. reading skill: IQ, passing, composure and chemistry; sharper heads read more and sooner', () => {
    const sim = scene('v1246-skill');
    const cm = sim.homeAgents[6];
    setMind(sim, true, true);
    const elite = resolveEscapeReadSkill(cm, sim.homeDoctrine);
    setMind(sim, true, false);
    const raw = resolveEscapeReadSkill(cm, sim.homeDoctrine);
    expect(elite).toBeGreaterThan(0.95);
    expect(raw).toBeLessThan(0.05);
    expect(resolveEscapeReadChance(elite)).toBeGreaterThan(0.9);
    expect(resolveEscapeReadChance(raw)).toBeLessThan(0.1);
    expect(resolveEscapeLatencySec(elite)).toBeLessThan(0.05);
    expect(resolveEscapeLatencySec(raw)).toBeGreaterThan(0.45);
    // chemistry alone moves it (he knows where his team-mates go)
    cm.profile.footballIq = 80;
    cm.profile.composure = 80;
    cm.profile.attrs = { ...cm.profile.attrs, pas: 80 };
    sim.homeDoctrine.teamChemistry = 100;
    const close = resolveEscapeReadSkill(cm, sim.homeDoctrine);
    sim.homeDoctrine.teamChemistry = 40;
    expect(resolveEscapeReadSkill(cm, sim.homeDoctrine)).toBeLessThan(close);
    expect(PRESS_ESCAPE_PRINCIPLES).toEqual([
      'channeling_free_man',
      'follow_press_pocket',
      'skip_to_third_man',
      'exploit_jumped_mf_gap',
      'open_body_behind_one_touch',
      'diagonal_45_direct_behind',
    ]);
  });

  it('6. #1 channelling: the presser bends onto the line to the free man, the link steps outside his angle', () => {
    const sim = scene('v1246-channel');
    setMind(sim, true, true);
    const sc = channelScene(sim);
    const pic = firstRead(sim, () => channelScene(sim), (p) => p?.channel != null, 'ch')!;
    expect(pic.channel).toEqual({ presserIdx: 9, freeIdx: 3, linkIdx: 5 });
    expect(pic.slots[5]?.role).toBe('channel_link');
    expect(Math.hypot(pic.slots[5]!.x - sc.carrier.x, pic.slots[5]!.y - sc.carrier.y)).toBeGreaterThanOrEqual(ESCAPE_SPOT_MIN_BALL_DIST - 1e-9);
    expect(getPressEscapeStats(sim, true).detected.channeling_free_man).toBeGreaterThan(0);
    const bonus = resolvePressEscapePassBonus({ state: sim, isHome: true, carrier: sc.carrier, receiverIdx: 5, laneSafety: 0.8 });
    expect(bonus?.principle).toBe('channeling_free_man');
    expect(bonus?.thirdIdx).toBe(3);
    expect(bonus!.bonus).toBeGreaterThan(0);

    const eliteShare = readShare(sim, () => channelScene(sim), (p) => p?.channel !== null && p !== null, 'ch-e');
    setMind(sim, true, false);
    const rawShare = readShare(sim, () => channelScene(sim), (p) => p?.channel !== null && p !== null, 'ch-r');
    expect(eliteShare).toBeGreaterThan(0.75);
    expect(rawShare).toBeLessThan(0.2);
  });

  it('7. #2 follow the press pocket: the jumper is read from his old spot, a midfielder runs into it', () => {
    const sim = scene('v1246-pocket');
    setMind(sim, true, true);
    const sc = pocketScene(sim);
    sim.pressEscapeHome = undefined;
    sc.after!();
    const jumps = readJumpedPressers(getPressEscapeSide(sim, true), sim.awayAgents, sc.carrier);
    expect(jumps.map((j) => j.idx)).toEqual([9]);
    const pic = firstRead(sim, () => pocketScene(sim), (p) => p?.pocket != null, 'pk')!;
    expect(pic.jumpers).toEqual([9]);
    expect(pic.pocket?.principle).toBe('follow_press_pocket');
    expect(pic.pocket?.followerIdx).toBe(6);
    expect(pic.slots[6]?.role).toBe('follow_press_pocket');
    // the straight ball runs through his shadow: round him through a back-line relay
    expect(pic.pocket!.viaIdx).toBeGreaterThanOrEqual(0);
    expect(['GK', 'CB', 'LB', 'RB', 'CDM']).toContain(sim.homeAgents[pic.pocket!.viaIdx].profile.subPosition);
    const via = resolvePressEscapePassBonus({ state: sim, isHome: true, carrier: sc.carrier, receiverIdx: pic.pocket!.viaIdx, laneSafety: 0.8 });
    expect(via?.principle).toBe('follow_press_pocket');
    expect(via?.thirdIdx).toBe(6);
    // one escape pattern per picture
    expect(pic.channel).toBeNull();
    expect(pic.skip).toBeNull();

    // no memory of their shape -> no jump read
    sim.pressEscapeHome = undefined;
    expect(readJumpedPressers(getPressEscapeSide(sim, true), sim.awayAgents, sc.carrier)).toEqual([]);
    // the pocket filled at once by a team-mate of his (a drilled block) -> closed
    sim.pressEscapeHome = undefined;
    place(sim.awayAgents[7], 0.35, 0.57);
    sc.after!();
    const closed = lookTwice(sim, sc.carrier)!;
    expect(closed.pocket).toBeNull();
    expect(getPressEscapeStats(sim, true).pocketsClosed).toBeGreaterThan(0);
    place(sim.awayAgents[7], 0.95, 0.62);

    const eliteShare = readShare(sim, () => pocketScene(sim), (p) => p?.pocket?.principle === 'follow_press_pocket', 'pk-e');
    setMind(sim, true, false);
    const rawShare = readShare(sim, () => pocketScene(sim), (p) => p?.pocket?.principle === 'follow_press_pocket', 'pk-r');
    expect(eliteShare).toBeGreaterThan(0.75);
    expect(rawShare).toBeLessThan(0.2);
  });

  it('8. #3 skip to the third man: the pivot in the shadow, the man a line up drops and lays it back', () => {
    const sim = scene('v1246-skip');
    setMind(sim, true, true);
    const sc = skipScene(sim);
    const pic = firstRead(sim, () => skipScene(sim), (p) => p?.skip != null, 'sk')!;
    expect(pic.skip).toEqual({ bIdx: 5, cIdx: 6 });
    expect(pic.slots[6]?.role).toBe('skip_drop');
    expect(pic.slots[5]?.role).toBe('skip_follow');
    const bonus = resolvePressEscapePassBonus({ state: sim, isHome: true, carrier: sc.carrier, receiverIdx: 6, laneSafety: 0.8 });
    expect(bonus?.principle).toBe('skip_to_third_man');
    expect(bonus?.thirdIdx).toBe(5);

    const eliteShare = readShare(sim, () => skipScene(sim), (p) => p?.skip !== null && p !== null, 'sk-e');
    setMind(sim, true, false);
    const rawShare = readShare(sim, () => skipScene(sim), (p) => p?.skip !== null && p !== null, 'sk-r');
    expect(eliteShare).toBeGreaterThan(0.7);
    expect(rawShare).toBeLessThan(0.1);
  });

  it('9. #4 exploit the jumped midfielder: our free centre-back finds the gap he left (hand up for it)', () => {
    const sim = scene('v1246-gap');
    setMind(sim, true, true);
    const sc = pocketScene(sim, 6);
    for (const a of sim.homeAgents) {
      a.callForBallTimer = 0;
      a.spriteActionLockTimer = 0;
    }
    const pic = firstRead(sim, () => pocketScene(sim, 6), (p) => p?.pocket != null, 'gp')!;
    expect(sc.carrier.slotIndex).toBe(2);
    expect(pic.pocket?.principle).toBe('exploit_jumped_mf_gap');
    const follower = pic.pocket!.followerIdx;
    expect(pic.slots[follower]?.role).toBe('gap_call');
    expect(sim.homeAgents[follower].callForBallTimer).toBeGreaterThan(0);

    const eliteShare = readShare(sim, () => pocketScene(sim, 6), (p) => p?.pocket?.principle === 'exploit_jumped_mf_gap', 'gp-e');
    setMind(sim, true, false);
    const rawShare = readShare(sim, () => pocketScene(sim, 6), (p) => p?.pocket?.principle === 'exploit_jumped_mf_gap', 'gp-r');
    expect(eliteShare).toBeGreaterThan(0.75);
    expect(rawShare).toBeLessThan(0.2);
  });

  it('10. #5 the half-turn: a midfielder who scanned opens his body, the first touch goes forward', () => {
    const sim = scene('v1246-openbody');
    const cm = sim.homeAgents[6];
    place(cm, 0.45, 0.5);
    place(sim.awayAgents[7], 0.5, 0.52);
    const at = { x: 0.45, y: 0.5 };
    const share = (elite: boolean) => {
      setMind(sim, true, elite);
      let n = 0;
      for (let seq = 0; seq < 60; seq += 1) {
        sim.ball.touchSeq = seq;
        cm.openBodyTimer = 0;
        if (resolveOpenBodyReception({ state: sim, isHome: true, receiver: cm, at, timeLeft: 0.4 })) {
          n += 1;
          expect(cm.openBodyTimer).toBeGreaterThan(0.4);
        }
      }
      return n / 60;
    };
    expect(share(true)).toBeGreaterThan(0.8);
    expect(share(false)).toBeLessThan(0.2);
    setMind(sim, true, true);
    // nobody near the ball's arrival, too deep, or the keeper: no reason to
    place(sim.awayAgents[7], 0.7, 0.8);
    expect(resolveOpenBodyReception({ state: sim, isHome: true, receiver: cm, at, timeLeft: 0.4 })).toBe(false);
    place(sim.awayAgents[7], 0.5, 0.52);
    expect(resolveOpenBodyReception({ state: sim, isHome: true, receiver: cm, at: { x: 0.12, y: 0.5 }, timeLeft: 0.4 })).toBe(false);
    expect(resolveOpenBodyReception({ state: sim, isHome: true, receiver: sim.homeAgents[0], at, timeLeft: 0.4 })).toBe(false);
    // opened up -> a forward first touch, even with his back half to goal
    cm.facingAngle = Math.PI;
    const plan = resolveReceptionTouchPlan({
      receiver: cm,
      receiveZ: 0,
      incomingSpeed: 0.4,
      trapQuality: 0.8,
      heavyTouch: false,
      pressure01: 0.5,
      attackDir: 1,
      openBody: true,
      defenderBehind: { dist: 0.05, lateral: 0.02 },
    });
    expect(plan.pose).toBe('trap_directional_inside');
    expect(plan.turn).toBe(true);
    expect(plan.turnSide).toBe(-1);
  });

  it('11. #6 the 45-degree supporter and the ball in behind: out of the crowd, a runner beyond a high line', () => {
    const sim = scene('v1246-diag');
    setMind(sim, true, true);
    const sc = diagScene(sim);
    const pic = firstRead(sim, () => diagScene(sim), (p) => p?.diag != null, 'dg')!;
    expect(pic.pressed).toBe(true);
    expect(pic.diag).toEqual({ supporterIdx: 6, runnerIdx: 8 });
    const slot = pic.slots[6]!;
    expect(slot.role).toBe('diag45_support');
    // behind and inside the carrier, never in the crowd on the ball
    expect(slot.x).toBeLessThan(sc.carrier.x);
    expect(slot.y).toBeGreaterThan(sc.carrier.y);
    expect(Math.hypot(slot.x - sc.carrier.x, slot.y - sc.carrier.y)).toBeGreaterThanOrEqual(ESCAPE_SPOT_MIN_BALL_DIST - 1e-9);
    expect(DIAG45_OFFSET * Math.SQRT2).toBeLessThan(ESCAPE_SPOT_MIN_BALL_DIST);
    const bonus = resolvePressEscapePassBonus({ state: sim, isHome: true, carrier: sc.carrier, receiverIdx: 6, laneSafety: 0.8 });
    expect(bonus?.principle).toBe('diagonal_45_direct_behind');
    expect(bonus?.thirdIdx).toBe(8);

    const eliteShare = readShare(sim, () => diagScene(sim), (p) => p?.diag !== null && p !== null, 'dg-e');
    setMind(sim, true, false);
    const rawShare = readShare(sim, () => diagScene(sim), (p) => p?.diag !== null && p !== null, 'dg-r');
    expect(eliteShare).toBeGreaterThan(0.75);
    expect(rawShare).toBeLessThan(0.2);
  });

  it('12. a man on his back: a fine technician reads his side and the pace and turns away, others kill it', () => {
    const sim = scene('v1246-receive');
    const r = sim.homeAgents[6];
    r.facingAngle = Math.PI;
    place(r, 0.45, 0.5);
    const plan = (dri: number, iq: number, defenderBehind: { dist: number; lateral: number }, speed = 0.35, runV = 0) => {
      r.profile.attrs = { ...r.profile.attrs, dri };
      r.profile.footballIq = iq;
      r.vx = runV;
      return resolveReceptionTouchPlan({
        receiver: r,
        receiveZ: 0,
        incomingSpeed: speed,
        trapQuality: 0.8,
        heavyTouch: false,
        pressure01: 0.5,
        attackDir: 1,
        defenderBehind,
      });
    };
    const turns = new Set(['trap_directional_inside', 'trap_outside_speed', 'turn_hook_inside_out', 'turn_sole_drag_spin', 'turn_infront_lift']);
    // he is on our right shoulder (lateral > 0) -> turn away to the left, and the other way round
    for (const lateral of [0.03, -0.03]) {
      const p = plan(88, 88, { dist: 0.06, lateral });
      expect(turns.has(p.pose ?? '')).toBe(true);
      expect(p.turn).toBe(true);
      expect(p.turnSide).toBe(lateral > 0 ? -1 : 1);
    }
    // right on him: roll it away under the sole
    expect(plan(88, 88, { dist: 0.03, lateral: 0.02 }).pose).toBe('turn_sole_drag_spin');
    // running onto it with pace: the outside-foot take away
    const onTheRun = plan(88, 88, { dist: 0.06, lateral: 0.005 }, 0.35, 0.08);
    expect(['trap_outside_speed', 'turn_infront_lift']).toContain(onTheRun.pose);
    // short of the read (touch or head), or a fast ball to a non-elite touch: kill it, play it back
    for (const [dri, iq, speed] of [
      [70, 88, 0.35],
      [88, 60, 0.35],
      [82, 88, 0.7],
    ] as const) {
      const p = plan(dri, iq, { dist: 0.06, lateral: 0.03 }, speed);
      expect(['trap_sole_kill', 'receive_trap']).toContain(p.pose);
      expect(p.turn).toBe(false);
    }
  });

  it('13. two pressing systems: man-to-man (marks + sweeper, delay and recovery when broken) vs the zonal block', () => {
    expect(resolvePressingMode({ tactic: 'gegenpressing', managerTraitId: null, tempoMode: undefined })).toBe('man_to_man');
    expect(resolvePressingMode({ tactic: 'balanced', managerTraitId: 'gegenpress_guru', tempoMode: undefined })).toBe('man_to_man');
    expect(resolvePressingMode({ tactic: 'possession', managerTraitId: null, tempoMode: 'all_out' })).toBe('man_to_man');
    for (const t of ['possession', 'counter', 'wingplay', 'balanced'] as const) {
      expect(resolvePressingMode({ tactic: t, managerTraitId: null, tempoMode: undefined })).toBe('zonal_block');
    }

    const build = (awayTactic: TacticId) => {
      const sim = scene(`v1246-press-${awayTactic}`, 'possession', awayTactic);
      const h = sim.homeAgents;
      const a = sim.awayAgents;
      // home in a 4-3-3 building from the back, away pressing high in theirs
      const homeSpots = [
        [0.05, 0.5],
        [0.2, 0.12],
        [0.14, 0.36],
        [0.14, 0.64],
        [0.2, 0.88],
        [0.28, 0.5],
        [0.36, 0.3],
        [0.36, 0.7],
        [0.55, 0.15],
        [0.6, 0.5],
        [0.55, 0.85],
      ];
      const awaySpots = [
        [0.95, 0.5],
        [0.6, 0.85],
        [0.66, 0.6],
        [0.66, 0.4],
        [0.6, 0.15],
        [0.42, 0.5],
        [0.38, 0.68],
        [0.38, 0.32],
        [0.24, 0.85],
        [0.2, 0.5],
        [0.24, 0.15],
      ];
      for (let i = 0; i < 11; i += 1) {
        place(h[i], homeSpots[i][0], homeSpots[i][1]);
        place(a[i], awaySpots[i][0], awaySpots[i][1]);
      }
      giveBall(sim, h[2]);
      return sim;
    };
    const planOf = (sim: PitchSimState, tickIdx: number) =>
      buildPressingPlan({
        state: sim,
        isHome: false,
        agents: sim.awayAgents,
        oppAgents: sim.homeAgents,
        doctrine: sim.awayDoctrine,
        tickIdx,
        dt: FIXED_DT,
      });

    // man-to-man: every outfielder but the sweeper has his own man
    const man = build('gegenpressing');
    const mp = planOf(man, 1000)!;
    expect(mp.mode).toBe('man_to_man');
    expect(mp.manActive).toBe(true);
    expect(mp.zonalActive).toBe(false);
    expect(man.awayAgents[mp.sweeperIdx].profile.subPosition).toBe('CB');
    const marked = mp.marks.filter((m, i) => i > 0 && i !== mp.sweeperIdx && m > 0);
    expect(marked.length).toBe(9);
    expect(new Set(marked).size).toBe(9);
    // a tired marker reads his man late (he loses him); a fresh one is on him
    const tired = mp.marks.findIndex((m, i) => i > 0 && m > 0);
    const fresh = mp.marks.findIndex((m, i) => i > tired && m > 0);
    man.awayAgents[tired].staminaPct = MARK_FATIGUE_STAMINA - 15;
    const tMan = man.homeAgents[mp.marks[tired]];
    const fMan = man.homeAgents[mp.marks[fresh]];
    place(tMan, tMan.x + 0.1, tMan.y);
    place(fMan, fMan.x + 0.1, fMan.y);
    planOf(man, 1001);
    const side = getPressingSide(man, false);
    expect(Math.abs(side.lagX[tired] - tMan.x)).toBeGreaterThan(0.05);
    expect(side.lagX[fresh]).toBeCloseTo(fMan.x, 9);
    // the press is broken: their man on the ball got past our front line -> a forward delays him
    place(tMan, tMan.x - 0.1, tMan.y);
    place(fMan, fMan.x - 0.1, fMan.y);
    const carrier = man.homeAgents[5];
    place(carrier, 0.5, 0.5);
    giveBall(man, carrier);
    const bp = planOf(man, 1002)!;
    expect(bp.broken).toBe(true);
    expect(['ST', 'LW', 'RW', 'CAM']).toContain(man.awayAgents[bp.delayIdx].profile.subPosition);
    expect(getPressingStats(man, false).brokenPresses).toBe(1);

    // zonal block: the centre-forward is the compass, shutting the lane to their pivot off the ball
    const zone = build('balanced');
    const zp = planOf(zone, 1000)!;
    expect(zp.mode).toBe('zonal_block');
    expect(zp.zonalActive).toBe(true);
    expect(zp.manActive).toBe(false);
    expect(zp.marks.every((m) => m < 0)).toBe(true);
    expect(zone.awayAgents[zp.compassIdx].profile.subPosition).toBe('ST');
    const c = zone.homeAgents[2];
    const pivot = zone.homeAgents[5];
    const spot = zp.compassSpot!;
    expect(Math.hypot(spot.x - c.x, spot.y - c.y)).toBeGreaterThanOrEqual(COMPASS_MIN_BALL_DIST - 1e-9);
    // on the lane from the ball to the pivot
    const cross = (pivot.x - c.x) * (spot.y - c.y) - (pivot.y - c.y) * (spot.x - c.x);
    expect(Math.abs(cross)).toBeLessThan(1e-6);
    expect(getPressingStats(zone, false).ticksZonal).toBe(1);

    // the trigger: their man on the touchline with one way out at most -> the nearest bites, the
    // next man covers the spot he leaves
    const lb = zone.homeAgents[1];
    place(lb, 0.24, 0.08);
    giveBall(zone, lb);
    for (const i of [2, 3, 5, 6, 7, 8, 9, 10]) place(zone.homeAgents[i], 0.5 + i * 0.02, 0.6 + (i % 3) * 0.1);
    place(zone.awayAgents[10], 0.3, 0.12);
    place(zone.awayAgents[7], 0.34, 0.26);
    const bite = planOf(zone, 1100)!;
    expect(bite.biteIdx).toBe(10);
    expect(bite.chainIdx).toBeGreaterThan(0);
    expect(getPressingStats(zone, false).bites).toBe(1);
  });

  it('14. over real halves the sharp side reads the press and the block, the raw side does not', () => {
    const tot = (strong: boolean) => ({
      strong,
      pressed: 0,
      escaped: 0,
      attempts: 0,
      openBody: 0,
      frames: 0,
      compliant: 0,
      compass: 0,
      compassSync: 0,
      regains: 0,
      highRegains: 0,
      man: 0,
      zonal: 0,
      marks: 0,
    });
    const S = tot(true);
    const W = tot(false);
    const runs: [TacticId, boolean, number][] = [];
    // v12.48 four seeds a side (24 halves): a press escape is tried only a few times a match, two seeds
    // left the attempt count at 1 - 1 on a reshuffled draw (36 halves: sharp 7 / raw 1, v12.47 9 / 0)
    // v12.53 eight seeds a side (48 halves): the compass sync is carried by a few halves (0-175 frames
    // each) - seeds 0-3 read sharp .078 / raw .086 on a pass-error redraw, seeds 4-11 read .136 / .047
    // (v12.52 on 4-11: .134 / .107)
    // v12.57 sixteen seeds a side (96 halves): the pass-error / trap retune redrew 4-11 to a compass
    // sync of sharp .075 / raw .091, while 12-19 read .120 / .070 (v12.56 on 12-19: .075 / .062);
    // over all 96 halves sharp .097 / raw .081, high regains .30 / .07
    for (const tactic of ['possession', 'gegenpressing', 'balanced'] as const) {
      for (const strongHome of [true, false]) for (let seed = 4; seed < 20; seed += 1) runs.push([tactic, strongHome, seed]);
    }
    for (const [tactic, strongHome, seed] of runs) {
      const strongSq = rankedSquad('4-3-3', true);
      const weakSq = rankedSquad('4-3-3', false);
      const sim = makeSim(`v1246-mastery-${tactic}-${strongHome ? 'H' : 'A'}-${seed}`, {
        homeTactic: tactic,
        awayTactic: tactic,
        home: strongHome ? strongSq : weakSq,
        away: strongHome ? weakSq : strongSq,
        homeChem: strongHome ? 92 : 42,
        awayChem: strongHome ? 42 : 92,
      });
      for (const [team, isStrong] of [
        [sim.homeAgents, strongHome],
        [sim.awayAgents, !strongHome],
      ] as const) {
        for (const a of team) if (a.slotIndex !== 0) a.profile.footballIq = isStrong ? 90 : 54;
      }
      let ticks = 0;
      while (!sim.completed && ticks < 60 * 400) {
        stepPitchSim(sim, FIXED_DT);
        ticks += 1;
      }
      for (const isHome of [true, false]) {
        const T = isHome === strongHome ? S : W;
        const e = getPressEscapeStats(sim, isHome);
        const b = getBuildupStats(sim, isHome);
        const p = getPressingStats(sim, isHome);
        T.pressed += e.pressedPossessions;
        T.escaped += e.escapedPossessions;
        T.attempts += PRESS_ESCAPE_PRINCIPLES.reduce((s, k) => s + e.attempts[k], 0);
        T.openBody += e.openBodyReceptions;
        T.frames += b.frames;
        T.compliant += b.compliantTicks;
        T.compass += p.compassTicks;
        T.compassSync += p.compassSyncTicks;
        T.regains += p.regains;
        T.highRegains += p.highRegains;
        T.man += p.ticksMan;
        T.zonal += p.ticksZonal;
        T.marks += p.markTicks;
      }
    }
    // escapes from the press: tried and made by the sharp side
    expect(S.attempts).toBeGreaterThan(W.attempts);
    expect(S.escaped / Math.max(1, S.pressed)).toBeGreaterThan(W.escaped / Math.max(1, W.pressed));
    // v12.50 read per pressed possession: the raw side is pressed far more often, so it gets more chances
    // to open up (sharp 11 / 38 = 0.29, raw 9 / 92 = 0.10; raw counts v12.49 were 11 / 5)
    expect(S.openBody / Math.max(1, S.pressed)).toBeGreaterThan((W.openBody / Math.max(1, W.pressed)) * 2);
    // fewer possessions under the press to begin with (they play through it before it closes)
    expect(S.pressed).toBeLessThan(W.pressed);
    // the settled +1 is judged on few frames a half (scene 1 checks the unit itself)
    expect(S.compliant).toBeLessThanOrEqual(S.frames);
    expect(W.compliant).toBeLessThanOrEqual(W.frames);
    // the block: the compass on his lane, regains high up the pitch
    expect(S.compassSync / Math.max(1, S.compass)).toBeGreaterThan(W.compassSync / Math.max(1, W.compass));
    expect(S.highRegains / Math.max(1, S.regains)).toBeGreaterThan(W.highRegains / Math.max(1, W.regains));
    // both systems ran: marks only under man-to-man
    expect(S.man + W.man).toBeGreaterThan(0);
    expect(S.zonal + W.zonal).toBeGreaterThan(0);
    expect(S.marks + W.marks).toBeGreaterThan(0);
  }, 480_000);

  it('15. 1x / 2x / 4x run the same steps, and the new readers draw no randomness of their own', () => {
    const run = (batch: number) => {
      const sim = makeSim('v1246-determinism', { homeTactic: 'possession', awayTactic: 'gegenpressing' });
      for (let frame = 0; frame < (60 * 60) / batch; frame += 1) {
        for (let k = 0; k < batch; k += 1) stepPitchSim(sim, FIXED_DT);
      }
      const b = sim.ball;
      return JSON.stringify({
        ball: [b.x, b.y, b.z, b.vx, b.vy, b.touchSeq, b.ownerIdx],
        rng: sim.rngState,
        buildup: [sim.stats.buildupHome, sim.stats.buildupAway],
        escape: [sim.stats.pressEscapeHome, sim.stats.pressEscapeAway],
        pressing: [sim.stats.pressingHome, sim.stats.pressingAway],
        home: sim.homeAgents.map((a) => [a.x, a.y, a.spriteAction, a.masteryRole ?? null]),
        away: sim.awayAgents.map((a) => [a.x, a.y, a.spriteAction, a.masteryRole ?? null]),
      });
    };
    const one = run(1);
    expect(run(2)).toBe(one);
    expect(run(4)).toBe(one);
    for (const src of [buildupSrc, pressEscapeSrc, pressingSrc]) {
      expect(src).not.toMatch(/Math\.random/);
      expect(src).not.toMatch(/nextRandom|rngState/);
    }
  }, 120_000);

  it('16. v12.46.0 stays in the notes under v12.57.0 (its tab rolled off the 5-tab update window), without meta words', () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 7].version).toBe('v12.53.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 7].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 9].version).toBe('v12.51.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 9].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 10].version).toBe('v12.50.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 10].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 11].version).toBe('v12.49.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 11].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 14].version).toBe('v12.46.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 15].version).toBe('v12.45.0');
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    // v12.51.0: the v12.46.0 tab rolled off the popup (it lives on in the full patch notes)
    expect(whatsNewSrc).not.toContain('version="v12.46.0"');
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((s) => s.trim()) ?? [];
    expect(tabIds.length).toBe(5);
    expect(tabIds).not.toContain("'v12460'");
    const text = [PATCH_NOTES[NOTES_SINCE_V1260 + 14].summary, ...PATCH_NOTES[NOTES_SINCE_V1260 + 14].sections.flatMap((s) => s.items)].join('\n');
    expect(text).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(whatsNewSrc).not.toMatch(/backdrop-blur|zoom:/);
  });
});
