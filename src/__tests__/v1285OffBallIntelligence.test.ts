import { describe, expect, it } from 'vitest';
import { FORMATIONS } from '../data/formations';
import { calculateChemistry } from '../engine/chemistryEngine';
import { ALL_PLAYERS, buildAiClubRoster, LEAGUES } from '../engine/dataLoader';
import {
  BOX_MARK_BALL_DEPTH,
  BOX_MARK_BALL_WIDE,
  computeDefensiveRelationalPlan,
} from '../engine/pitchRelationalSpatialAi';
import { createPitchSimState, FIXED_DT, stepPitchSim } from '../engine/pitchSimEngine';
import type { PitchSimState, PitchSimTeamInput, PlayerAgentState } from '../engine/pitchSimTypes';
import {
  isMidfieldUnderlapOn,
  isWideBackOverlapOn,
  isWideBackSupportBehind,
  OVERLAP_CALL_TAIL_SEC,
  OVERLAP_WAIT_MAX_SEC,
  resolveOverlapWait,
  resolveOverlapWaitWill,
  WIDE_BACK_SUPPORT_GAP,
} from '../engine/pitchTacticalAiEngine';
import type { TacticId } from '../types/league';
import type { Player } from '../types/player';

// ============================================================================
// Helpers
// ============================================================================

const FORMS = ['4-3-3', '4-2-3-1', '3-5-2', '4-4-2'] as const;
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
const depthOf = (isHome: boolean, x: number) => (isHome ? x : 1 - x);

function place(a: PlayerAgentState, x: number, y: number, vxMs = 0, vyMs = 0): void {
  a.x = x;
  a.y = y;
  a.vx = vxMs / 105;
  a.vy = vyMs / 68;
}

function bySub(team: readonly PlayerAgentState[], sub: string): PlayerAgentState {
  const a = team.find((m) => m.profile.subPosition === sub);
  if (!a) throw new Error(`no ${sub}`);
  return a;
}

/** Home (4-3-3, attacking x = 1) on the ball out on the left with the away side cleared far off. */
function widePicture(): { s: PitchSimState; lw: PlayerAgentState; lb: PlayerAgentState; marker: PlayerAgentState } {
  const s = makeHalf(0, 'v1285-wide');
  const home = s.homeAgents;
  const away = s.awayAgents;
  away.forEach((a, k) => place(a, 0.97, 0.05 + k * 0.08));
  home.forEach((a, k) => place(a, 0.3, 0.3 + (k % 4) * 0.1));
  const lw = bySub(home, 'LW');
  const lb = bySub(home, 'LB');
  place(lw, 0.68, 0.22, 2, 0);
  place(lb, 0.55, 0.12, 7, 0);
  const marker = away[3];
  place(marker, 0.76, 0.21);
  return { s, lw, lb, marker };
}

// ============================================================================
// Tests
// ============================================================================

describe('v12.85.0 the off-ball game: overlaps, the box and the man in it', () => {
  it('1. the winger with a man set in front of him waits for his full-back coming round (not with a man on top of him)', () => {
    const { s, lw, lb, marker } = widePicture();
    const wait = resolveOverlapWait(lw, depthOf(true, lw.x), s.homeAgents, s.awayAgents);
    expect(wait).not.toBeNull();
    expect(wait?.backIdx).toBe(lb.slotIndex);
    expect(wait?.sec).toBeGreaterThanOrEqual(0.45);
    expect(wait?.sec).toBeLessThanOrEqual(OVERLAP_WAIT_MAX_SEC);
    // nobody in front of him: no reason to wait
    place(marker, 0.97, 0.9);
    expect(resolveOverlapWait(lw, depthOf(true, lw.x), s.homeAgents, s.awayAgents)).toBeNull();
    // a man already on him: he plays, he does not stand on it
    place(marker, 0.69, 0.23);
    expect(resolveOverlapWait(lw, depthOf(true, lw.x), s.homeAgents, s.awayAgents)).toBeNull();
    // the back standing still, or 30 m away: nobody coming
    place(marker, 0.76, 0.21);
    place(lb, 0.55, 0.12, 0, 0);
    expect(resolveOverlapWait(lw, depthOf(true, lw.x), s.homeAgents, s.awayAgents)).toBeNull();
    place(lb, 0.38, 0.12, 7, 0);
    expect(resolveOverlapWait(lw, depthOf(true, lw.x), s.homeAgents, s.awayAgents)).toBeNull();
    // in his own half it is not the place for it
    place(lb, 0.25, 0.12, 7, 0);
    place(lw, 0.4, 0.22, 2, 0);
    place(marker, 0.48, 0.21);
    expect(resolveOverlapWait(lw, depthOf(true, lw.x), s.homeAgents, s.awayAgents)).toBeNull();
    // the better passer and reader sees it more often
    const sharp = { ...lw.profile, attrs: { ...lw.profile.attrs, pas: 92 } };
    const blunt = { ...lw.profile, attrs: { ...lw.profile.attrs, pas: 55 } };
    expect(resolveOverlapWaitWill(sharp)).toBeGreaterThan(resolveOverlapWaitWill(blunt));
    expect(resolveOverlapWaitWill(blunt)).toBeGreaterThanOrEqual(0.3);
    expect(resolveOverlapWaitWill(sharp)).toBeLessThanOrEqual(0.75);
  });

  it('2. the full-back: called round by the man waiting, never when he is one of the men kept back', () => {
    const { s, lw, lb } = widePicture();
    const depth = depthOf(true, lw.x);
    s.overlapCall = { isHome: true, backIdx: lb.slotIndex, until: s.simTime + 1 };
    expect(isWideBackOverlapOn(s, lb, lw, depth, false, 0.5)).toBe(true);
    expect(isWideBackOverlapOn(s, lb, lw, depth, true, 0.5)).toBe(false);
    // the call runs out
    s.overlapCall = { isHome: true, backIdx: lb.slotIndex, until: s.simTime - 0.01 };
    const calls = new Set<boolean>();
    for (let k = 0; k < 40; k += 1) {
      s.simTime = k * 2.5;
      calls.add(isWideBackOverlapOn(s, lb, lw, depth, false, 0.5));
    }
    // read once a window: on in some, off in others (not every possession, not never)
    expect(calls).toEqual(new Set([true, false]));
    // a centre-back or a striker never goes round the ball
    const cb = bySub(s.homeAgents, 'CB');
    const st = bySub(s.homeAgents, 'ST');
    s.overlapCall = null;
    for (let k = 0; k < 20; k += 1) {
      s.simTime = k * 2.5;
      expect(isWideBackOverlapOn(s, cb, lw, depth, false, 1)).toBe(false);
      expect(isWideBackOverlapOn(s, st, lw, depth, false, 1)).toBe(false);
      expect(isMidfieldUnderlapOn(s, st, lw, depth, false)).toBe(false);
    }
    expect(OVERLAP_CALL_TAIL_SEC).toBeGreaterThan(0.5);
  });

  it('3. a full-back 25 m behind his winger comes up to support him from behind; a kept-back one does not', () => {
    const { lw, lb } = widePicture();
    place(lb, 0.42, 0.12, 0, 0);
    const depth = depthOf(true, lw.x);
    expect(isWideBackSupportBehind(lb, lw, depth, false)).toBe(true);
    expect(isWideBackSupportBehind(lb, lw, depth, true)).toBe(false);
    // already close behind him: he is where he should be
    place(lb, depth - WIDE_BACK_SUPPORT_GAP, 0.12);
    expect(isWideBackSupportBehind(lb, lw, depth, false)).toBe(false);
    // the winger in the middle of the pitch: not this job
    place(lb, 0.42, 0.12);
    place(lw, 0.68, 0.45);
    expect(isWideBackSupportBehind(lb, lw, depthOf(true, lw.x), false)).toBe(false);
  });

  it('4. with the ball out wide in our third, every man in our box is picked up goal-side, one marker each', () => {
    const s = makeHalf(1, 'v1285-box');
    const def = s.homeAgents; // defends x = 0
    const att = s.awayAgents;
    att.forEach((a, k) => place(a, 0.6, 0.1 + k * 0.07));
    def.forEach((a, k) => place(a, 0.5, 0.1 + k * 0.07));
    const carrier = att[7];
    place(carrier, 0.18, 0.1);
    const runners = [att[9], att[10], att[8]];
    place(runners[0], 0.07, 0.45);
    place(runners[1], 0.1, 0.58);
    place(runners[2], 0.12, 0.38);
    const backs = def.filter((a) => ['CB', 'LB', 'RB', 'CDM'].includes(a.profile.subPosition));
    backs.forEach((a, k) => place(a, 0.11 + (k % 2) * 0.03, 0.3 + k * 0.1));
    const anchors = def.map((a) => ({ x: a.x, y: a.y }));
    const plan = computeDefensiveRelationalPlan({
      agents: def,
      opponents: att,
      isHome: true,
      anchors,
      ball: { x: carrier.x, y: carrier.y },
      oppCarrierIdx: carrier.slotIndex,
      presserIdxs: [],
      lineDiscipline: 0.7,
    });
    const marked = new Map<number, number>();
    plan.assignments.forEach((a, defIdx) => {
      if (a && a.role === 'handoff_mark') marked.set(a.refIdx, defIdx);
    });
    for (const r of runners) expect(marked.has(r.slotIndex), `runner ${r.slotIndex}`).toBe(true);
    // one marker each, never two on one man, never the keeper
    expect(new Set(marked.values()).size).toBe(marked.size);
    expect([...marked.values()]).not.toContain(0);
    // the mark is goal-side of his man
    for (const r of runners) {
      const a = plan.assignments[marked.get(r.slotIndex) as number];
      expect(a?.x ?? 1, `goal-side of ${r.slotIndex}`).toBeLessThan(r.x);
    }
    // the ball in the middle, or still up the pitch: the zonal block keeps its shape
    const central = computeDefensiveRelationalPlan({
      agents: def,
      opponents: att,
      isHome: true,
      anchors,
      ball: { x: 0.18, y: 0.5 + BOX_MARK_BALL_WIDE * 0.5 },
      oppCarrierIdx: -1,
      presserIdxs: [],
      lineDiscipline: 0.7,
    });
    const far = computeDefensiveRelationalPlan({
      agents: def,
      opponents: att,
      isHome: true,
      anchors,
      ball: { x: BOX_MARK_BALL_DEPTH + 0.1, y: 0.1 },
      oppCarrierIdx: -1,
      presserIdxs: [],
      lineDiscipline: 0.7,
    });
    const boxMarks = (p: typeof plan) => p.assignments.filter((a) => a && a.role === 'handoff_mark' && runners.some((r) => r.slotIndex === a.refIdx)).length;
    expect(boxMarks(central)).toBeLessThan(runners.length);
    expect(boxMarks(far)).toBe(0);
  });

  it('5. headless halves: the centre-forward attacks the box on a wide ball (never the channel), and the goals stay real', () => {
    let stWide = 0;
    let stInBoxOrLine = 0;
    let stChannel = 0;
    let goals = 0;
    let shots = 0;
    let waits = 0;
    for (const seedIdx of [0, 1, 2, 3, 4, 5]) {
      const s = makeHalf(seedIdx, 'v1285-iq');
      let ticks = 0;
      while (!s.completed && ticks < MAX_TICKS) {
        stepPitchSim(s, FIXED_DT);
        ticks += 1;
        if (ticks % 6 !== 0 || s.restart) continue;
        const b = s.ball;
        if (b.ownerIdx === null || b.ownerTeamIsHome === null) continue;
        const aHome = b.ownerTeamIsHome;
        const bd = depthOf(aHome, b.x);
        if (bd < 0.66 || Math.abs(b.y - 0.5) < 0.2) continue;
        for (const m of aHome ? s.homeAgents : s.awayAgents) {
          if (m.profile.subPosition !== 'ST' || m.slotIndex === b.ownerIdx) continue;
          stWide += 1;
          if (m.offBallIntent === 'underlap_run') stChannel += 1;
          if (m.offBallIntent === 'late_box_crash' || m.offBallIntent === 'run_in_behind') stInBoxOrLine += 1;
        }
      }
      goals += s.homeGoalsLive + s.awayGoalsLive;
      shots += s.liveMetrics.homeShots + s.liveMetrics.awayShots;
      waits += s.stats.overlapWaits ?? 0;
    }
    expect(stWide).toBeGreaterThan(50);
    expect(stChannel).toBe(0);
    expect(stInBoxOrLine / stWide).toBeGreaterThan(0.45);
    // six halves: a real number of shots and goals (no inflation, no drought)
    expect(shots).toBeGreaterThan(20);
    expect(shots).toBeLessThan(80);
    expect(goals).toBeLessThan(18);
    expect(waits).toBeGreaterThanOrEqual(0);
  }, 180_000);
});
