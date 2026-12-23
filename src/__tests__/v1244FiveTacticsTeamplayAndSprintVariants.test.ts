import { describe, expect, it } from 'vitest';
import pitchMatch2dSrc from '../components/league/PitchMatch2D.tsx?raw';
import liveMatchBroadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import patchNotesSrc from '../data/patchNotes.ts?raw';
import grammarSrc from '../engine/pitchTacticalGrammar.ts?raw';
import comboSrc from '../engine/pitchTeamplayCombo.ts?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT } from '../components/common/WhatsNewModal';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { FORMATIONS } from '../data/formations';
import { calculateChemistry } from '../engine/chemistryEngine';
import { ALL_PLAYERS } from '../engine/dataLoader';
import {
  resolveGaitFrameForCycle,
  bakePitchPlayerFrameInfo,
  computePixelGridBounds,
  hashPixelGrid,
  isDistanceSyncedLocomotion,
  PITCH_SPRITE_ACTION_SPECS,
  PITCH_SPRITE_FRAME_COUNT,
  resolveAgentSpriteFrame,
} from '../engine/pitchPixelSprites';
import { SD_SPRITE_CELL, SD_SPRITE_FOOT_Y } from '../engine/pitchSdSpriteRig';
import { createPitchSimState, FIXED_DT, indexMatchEventsWithStableKeys, stepPitchSim } from '../engine/pitchSimEngine';
import { getAttackDepth, launchBallFlight } from '../engine/pitchSkillBallPhysics';
import { PITCH_SPRITE_ACTIONS, PITCH_STRIDE_LENGTHS, resolveLocomotionStrideLength } from '../engine/pitchSimTypes';
import type { PitchSimState, PitchSpriteAction, PlayerAgentState } from '../engine/pitchSimTypes';
import {
  applyGrammarToSupportTarget,
  GRAMMAR_ZONE_COUNT,
  resolveBalancedGear,
  resolveGrammarZone,
  resolveTacticIdentityProfile,
  STAGGER_DEPTH_STEP,
  STAGGER_SAME_LANE_DEPTH,
  STAGGER_SAME_LANE_LAT,
} from '../engine/pitchTacticalGrammar';
import type { TeamGrammarFrame } from '../engine/pitchTacticalGrammar';
import {
  DUMMY_WRONG_FOOT_SEC,
  FIRST_TIME_PRESCAN_PROGRESS,
  getTeamplayState,
  getTeamplayStats,
  preScanFirstTimeAction,
  resolveFirstTimeChance,
} from '../engine/pitchTeamplayCombo';
import { makePlayerAppearance } from '../types/appearance';
import type { FormationId } from '../types/game';
import type { MatchEvent, TacticId } from '../types/league';
import type { Player } from '../types/player';
import { NOTES_SINCE_V1260, RELEASE_LATEST, RELEASE_RANGE } from './releaseWindow';

// ----------------------------------------------------------------------------
// helpers
// ----------------------------------------------------------------------------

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

const HOME_433 = makeSquad('4-3-3', 0);
const AWAY_433 = makeSquad('4-3-3', 2);

type Group = 'high' | 'low' | 'natural';

function makeSim(
  seed: string,
  opts: { homeTactic?: TacticId; awayTactic?: TacticId; group?: Group; events?: MatchEvent[]; startMinute?: number } = {},
): PitchSimState {
  const homeTactic = opts.homeTactic ?? 'balanced';
  const awayTactic = opts.awayTactic ?? 'balanced';
  const group = opts.group ?? 'natural';
  const homeChem = calculateChemistry('4-3-3', HOME_433, homeTactic, null);
  const sim = createPitchSimState({
    seed,
    homeTeamId: 'home-club',
    awayTeamId: 'away-club',
    home: {
      formation: '4-3-3',
      tactic: homeTactic,
      starters: HOME_433,
      chemistry: group === 'high' ? { ...homeChem, total: 92 } : group === 'low' ? { ...homeChem, total: 42 } : homeChem,
      managerTraitId: null,
      managerOvr: 84,
    },
    away: {
      formation: '4-3-3',
      tactic: awayTactic,
      starters: AWAY_433,
      chemistry: calculateChemistry('4-3-3', AWAY_433, awayTactic, null),
      managerTraitId: null,
      managerOvr: 83,
    },
    targetHomePossession: 52,
    homeShotsTarget: 11,
    awayShotsTarget: 10,
    homeXgTarget: 1.5,
    awayXgTarget: 1.2,
    events: indexMatchEventsWithStableKeys(opts.events ?? []).map(({ key, ev }) => ({ key, event: ev })),
    half: 1,
    startMinute: opts.startMinute ?? 1,
    endMinute: 45,
    homeGoalsSoFar: 0,
    awayGoalsSoFar: 0,
  });
  if (group !== 'natural') {
    for (const a of sim.homeAgents) {
      if (a.slotIndex === 0) continue;
      a.profile.footballIq = group === 'high' ? 91 : 54;
      a.profile.synergyWithSlot = a.profile.synergyWithSlot.map(() => (group === 'high' ? 3 : 0));
    }
  }
  return sim;
}

function runHalf(sim: PitchSimState, onTick?: (sim: PitchSimState) => void): void {
  let ticks = 0;
  while (!sim.completed && ticks < 60 * 400) {
    stepPitchSim(sim, FIXED_DT);
    ticks += 1;
    if (onTick) onTick(sim);
  }
}

function place(a: PlayerAgentState, x: number, y: number) {
  a.x = x;
  a.y = y;
  a.prevX = x;
  a.prevY = y;
  a.vx = 0;
  a.vy = 0;
  a.targetX = x;
  a.targetY = y;
}

interface SpriteGrid {
  readonly w: number;
  readonly h: number;
  get: (x: number, y: number) => string | null;
}

function countSpriteComponents(grid: SpriteGrid): number {
  const seen = new Uint8Array(grid.w * grid.h);
  let count = 0;
  for (let y = 0; y < grid.h; y += 1) {
    for (let x = 0; x < grid.w; x += 1) {
      const idx = y * grid.w + x;
      if (seen[idx] || !grid.get(x, y)) continue;
      count += 1;
      const stack = [[x, y]];
      seen[idx] = 1;
      while (stack.length > 0) {
        const [cx, cy] = stack.pop()!;
        for (const [nx, ny] of [[cx - 1, cy], [cx + 1, cy], [cx, cy - 1], [cx, cy + 1]]) {
          if (nx < 0 || ny < 0 || nx >= grid.w || ny >= grid.h) continue;
          const nIdx = ny * grid.w + nx;
          if (seen[nIdx] || !grid.get(nx, ny)) continue;
          seen[nIdx] = 1;
          stack.push([nx, ny]);
        }
      }
    }
  }
  return count;
}

const REF_LOOK = makePlayerAppearance('M', 3, 'short_neat', 'dark_brown', 'normal');

function bakeRef(action: PitchSpriteAction, local: number) {
  const spec = PITCH_SPRITE_ACTION_SPECS[action];
  return bakePitchPlayerFrameInfo({
    frameIndex: spec.frames[local].frameIndex,
    appearance: REF_LOOK,
    kitPrimary: '#c8102e',
    kitSecondary: '#ffffff',
    isGk: false,
    playerId: 'v1244-ref',
  }).grid;
}

const TEAMPLAY_ACTIONS = [
  'backheel_pass',
  'first_time_flick',
  'dummy_leave',
  'chip_dink',
  'diving_tap_in',
  'knockdown_header',
] as const satisfies readonly PitchSpriteAction[];
const SPRINT_ACTIONS = ['knock_on_sprint', 'dribble_sprint', 'chase_sprint'] as const satisfies readonly PitchSpriteAction[];

/** v12.37 silhouette width / idle width of the family each new body belongs to (see v12381 test). */
const V1237_FAMILY_WIDTH: Record<(typeof TEAMPLAY_ACTIONS)[number] | (typeof SPRINT_ACTIONS)[number], number> = {
  backheel_pass: 1.15, // pass_kick
  first_time_flick: 1.15, // pass_kick
  dummy_leave: 1.15, // jog
  chip_dink: 1.15, // pass_kick
  diving_tap_in: 1.15, // pass_kick
  knockdown_header: 1.09, // header_jump
  knock_on_sprint: 1.22, // sprint
  dribble_sprint: 1.22, // sprint
  chase_sprint: 1.22, // sprint
};

// Real halves shared by the flow checks (computed once)
interface HalfAgg {
  tactic: TacticId;
  group: Group;
  firstTime: number;
  oneTouch: number;
  chains2: number;
  fiveLaneTicks: number;
  invertedFbTicks: number;
  counterFrontWaiterTicks: number;
  flankRotations: number;
  /** while the home side defends in its own half: attack depth of its 2nd-highest forward's target */
  secondForwardTargetDepth: number;
  /** v12.53 frames the 2nd-forward picture was read on (their ball in our half, open play) */
  waiterSampleTicks: number;
  /** ... and how far that forward's target sits ahead of the block's (the 7 non-forwards') mean target */
  waiterDetachment: number;
  actionEntries: Record<string, number>;
  /** first-time balls launched with their offside picture frozen, and to a man onside in it */
  ledgerChecks: number;
  ledgerOk: number;
  passesAttempted: number;
  passesCompleted: number;
}

const halfCache = new Map<string, HalfAgg>();

function runTrackedHalf(tactic: TacticId, group: Group, seedTag: string, awayTactic: TacticId = 'balanced'): HalfAgg {
  const key = `${tactic}|${group}|${seedTag}|${awayTactic}`;
  const cached = halfCache.get(key);
  if (cached) return cached;
  const sim = makeSim(`v1244-${key}`, { homeTactic: tactic, awayTactic, group });
  const agg: HalfAgg = {
    tactic,
    group,
    firstTime: 0,
    oneTouch: 0,
    chains2: 0,
    fiveLaneTicks: 0,
    invertedFbTicks: 0,
    counterFrontWaiterTicks: 0,
    flankRotations: 0,
    secondForwardTargetDepth: 0,
    waiterSampleTicks: 0,
    waiterDetachment: 0,
    actionEntries: {},
    ledgerChecks: 0,
    ledgerOk: 0,
    passesAttempted: 0,
    passesCompleted: 0,
  };
  const prevAction = new Map<string, PitchSpriteAction>();
  let lastFirstTime = 0;
  let defTicks = 0;
  let secondFwdSum = 0;
  let detachSum = 0;
  runHalf(sim, (s) => {
    if (!s.restart && !s.director && s.ball.ownerTeamIsHome === false && getAttackDepth(true, s.ball.x) < 0.48) {
      const fwd = s.homeAgents
        .filter((a) => a.profile.subPosition === 'ST' || a.profile.subPosition === 'LW' || a.profile.subPosition === 'RW')
        .map((a) => getAttackDepth(true, a.targetX))
        .sort((a, b) => b - a);
      const block = s.homeAgents
        .filter((a) => a.slotIndex !== 0 && a.profile.subPosition !== 'ST' && a.profile.subPosition !== 'LW' && a.profile.subPosition !== 'RW')
        .map((a) => getAttackDepth(true, a.targetX));
      if (fwd.length >= 2 && block.length > 0) {
        defTicks += 1;
        secondFwdSum += fwd[1];
        detachSum += fwd[1] - block.reduce((q, d) => q + d, 0) / block.length;
      }
    }
    for (const a of [...s.homeAgents, ...s.awayAgents]) {
      const k = `${a.isHome ? 'h' : 'a'}${a.slotIndex}`;
      if (prevAction.get(k) !== a.spriteAction) {
        agg.actionEntries[a.spriteAction] = (agg.actionEntries[a.spriteAction] ?? 0) + 1;
        prevAction.set(k, a.spriteAction);
      }
    }
    const tp = s.stats.teamplayHome;
    const passFirstTime = tp ? tp.oneTouchPasses + tp.backheels + tp.flicks + tp.knockdowns : 0;
    if (passFirstTime > lastFirstTime) {
      lastFirstTime = passFirstTime;
      // a first-time ball just left his foot: the touch is in the ledger and the offside picture frozen
      const b = s.ball;
      const snap = s.passOffsideSnapshot;
      agg.ledgerChecks += 1;
      if (
        b.ownerIdx === null &&
        b.lastTouchTeamIsHome === true &&
        snap != null &&
        snap.passerIdx === b.lastTouchIdx &&
        (b.passTargetIdx === null || !snap.offsideIdxs.includes(b.passTargetIdx))
      ) {
        agg.ledgerOk += 1;
      }
    }
  });
  const tp = getTeamplayStats(sim, true);
  agg.firstTime = tp.firstTimeTouches;
  agg.oneTouch = tp.oneTouchPasses;
  agg.chains2 = tp.chains2;
  agg.fiveLaneTicks = sim.stats.fiveLaneTicks ?? 0;
  agg.invertedFbTicks = sim.stats.invertedFbTicks ?? 0;
  agg.counterFrontWaiterTicks = sim.stats.counterFrontWaiterTicks ?? 0;
  agg.flankRotations = sim.stats.flankRotations ?? 0;
  agg.secondForwardTargetDepth = secondFwdSum / Math.max(1, defTicks);
  agg.waiterSampleTicks = defTicks;
  agg.waiterDetachment = detachSum / Math.max(1, defTicks);
  agg.passesAttempted = sim.stats.passesAttempted;
  agg.passesCompleted = sim.stats.passesCompleted;
  halfCache.set(key, agg);
  return agg;
}

// ============================================================================
// 1. Shared grammar & five tactic identities
// ============================================================================

describe('v12.44.0 shared tactical grammar', () => {
  it('1. 5 lanes x depth layers = 24 zones; a pair side by side in one lane is staggered onto a diagonal', () => {
    const zones = new Set<number>();
    for (let x = 0.005; x < 1; x += 0.01) {
      for (let y = 0.005; y < 1; y += 0.01) {
        const z = resolveGrammarZone(x, y, true);
        if (z >= 0) zones.add(z);
      }
    }
    expect(GRAMMAR_ZONE_COUNT).toBe(24);
    expect(zones.size).toBe(24);

    const sim = makeSim('v1244-stagger', { homeTactic: 'possession', startMinute: 20 });
    const agents = sim.homeAgents;
    for (const a of agents) place(a, 0.3, 0.1 + a.slotIndex * 0.07);
    // slot 8 and slot 10 both want the same spot in the right half-space at the same depth
    place(agents[10], 0.62, 0.7);
    const profile = resolveTacticIdentityProfile(sim.homeDoctrine, 'neutral');
    const frame: TeamGrammarFrame = {
      profile,
      isHome: true,
      hasBall: true,
      live: true,
      mode: 'progression',
      ballDepth: 0.5,
      carrierIdx: 4,
      restDefenders: new Set<number>(),
      overloadIdx: -1,
      overloadPoint: null,
      isolationIdx: -1,
      isolationLane: 2,
      vacancyIdx: -1,
      vacancyPoint: null,
      flankOverrides: new Map(),
      frontWaiterIdxs: [],
    };
    const out = applyGrammarToSupportTarget({
      frame,
      state: sim,
      agents,
      agent: agents[8],
      idx: 8,
      targetX: 0.62,
      targetY: 0.71,
      sprintDemand: 0.5,
      intent: 'support_spot',
    });
    const dd = Math.abs(out.x - agents[10].targetX);
    const dl = Math.abs(out.y - agents[10].targetY);
    expect(dd).toBeCloseTo(STAGGER_DEPTH_STEP * profile.staggerWeight, 5);
    expect(dd >= STAGGER_SAME_LANE_DEPTH || dl >= STAGGER_SAME_LANE_LAT || dd > 0.05).toBe(true);
    expect(sim.stats.grammarStaggerAdjusts).toBe(1);
  });

  it('2. five identities: possession five lanes + La Volpiana, gegen highest block, counter compact with waiters, wing play width + rotation, balanced gear', () => {
    const p = (tactic: TacticId) => resolveTacticIdentityProfile({ tactic, managerTraitId: null }, 'neutral');
    const all = (['possession', 'gegenpressing', 'counter', 'wingplay', 'balanced'] as const).map(p);
    const [pos, geg, ctr, wing, bal] = all;
    expect(pos.fiveLaneWeight).toBe(Math.max(...all.map((x) => x.fiveLaneWeight)));
    expect(pos.invertedFbWeight).toBe(Math.max(...all.map((x) => x.invertedFbWeight)));
    expect(pos.lavolpianaMode).toBe('always');
    expect(pos.firstTime.oneTouch).toBe(Math.max(...all.map((x) => x.firstTime.oneTouch)));
    expect(pos.firstTime.chainMax).toBe(4);
    expect(geg.highBlockWeight).toBe(Math.max(...all.map((x) => x.highBlockWeight)));
    expect(geg.firstTime.transitionVertical).toBe(Math.max(...all.map((x) => x.firstTime.transitionVertical)));
    expect(ctr.compactBlockWeight).toBe(Math.max(...all.map((x) => x.compactBlockWeight)));
    expect(ctr.frontWaiters).toBe(2);
    expect(ctr.restDefence).toBe(4);
    expect(ctr.firstTime.knockdown).toBeGreaterThanOrEqual(0.8);
    expect(wing.flankRotation).toBe(true);
    expect(wing.extremoInset).toBe(Math.min(...all.map((x) => x.extremoInset)));
    expect(wing.firstTime.divingTapIn).toBe(Math.max(...all.map((x) => x.firstTime.divingTapIn)));
    // balanced reads the opponent's defensive height and shifts gear (with hysteresis)
    expect(resolveBalancedGear('neutral', 0.4)).toBe('escape_press');
    expect(resolveBalancedGear('neutral', 0.2)).toBe('unlock_low_block');
    expect(resolveBalancedGear('escape_press', 0.34)).toBe('escape_press');
    expect(resolveBalancedGear('neutral', 0.3)).toBe('neutral');
    const unlock = resolveTacticIdentityProfile({ tactic: 'balanced', managerTraitId: null }, 'unlock_low_block');
    expect(unlock.fiveLaneWeight).toBeGreaterThan(bal.fiveLaneWeight);
    expect(unlock.flankRotation).toBe(true);
    // the same profile for everyone: no tactic is forced on a side that did not pick it
    expect(new Set(all.map((x) => JSON.stringify(x))).size).toBe(5);
  });

  it('3. mirrored real halves: possession fills five lanes / inverts its full-backs, counter leaves waiters up, wing play rotates the flank', () => {
    // both sides play the tactic, so the sim-wide counters read that tactic alone
    const pos = runTrackedHalf('possession', 'natural', 'm', 'possession');
    const ctr = runTrackedHalf('counter', 'natural', 'm', 'counter');
    const wing = runTrackedHalf('wingplay', 'natural', 'm', 'wingplay');
    // v12.45: both tactics spend similar time in progression with the ball (raw ticks were a coin flip
    // over 8 seeds on v12.44.0 too: 4/8), so compare the lane pull = progression ticks x lane weight
    const lanePull = (h: HalfAgg) =>
      h.fiveLaneTicks * resolveTacticIdentityProfile({ tactic: h.tactic, managerTraitId: null }).fiveLaneWeight;
    expect(pos.fiveLaneTicks).toBeGreaterThan(0);
    expect(lanePull(pos)).toBeGreaterThan(lanePull(ctr) * 2);
    expect(pos.invertedFbTicks).toBeGreaterThan(wing.invertedFbTicks);
    expect(pos.counterFrontWaiterTicks).toBe(0);
    expect(wing.counterFrontWaiterTicks).toBe(0);
    expect(ctr.counterFrontWaiterTicks).toBeGreaterThan(0);
    // the counter side leaves two forwards waiting up the pitch while its block defends deep: the 2nd
    // forward stays near halfway, well detached from the block (measured ~0.22 vs ~0.11-0.13)
    // v12.47: one half is one sample (v12.46 seed p alone read 0.421 < 0.43), so the waiter picture is
    // read as the mean of the four seeds m-p (v12.46: 0.438 / 0.183 / 0.121 / 0.110; v12.47: 0.453 /
    // 0.200 / 0.127 / 0.117 for 2nd-forward depth / counter, possession and wing-play detachment)
    // v12.53 a half is ~54 s of play: a seed whose half never sees their ball in our half in open play
    // has no picture to read (seed p's counter half: v12.52 296 frames, v12.53 0), so the mean is
    // over the seeds that have one (v12.53 m / n / o: 0.475 / 0.371 / 0.453; v12.52 m-p 0.419 / 0.495 /
    // 0.406 / 0.480)
    const seeds = ['m', 'n', 'o', 'p'] as const;
    const sum = { sf: 0, ctr: 0, pos: 0, wing: 0 };
    const n = { ctr: 0, pos: 0, wing: 0 };
    for (const seed of seeds) {
      const c = seed === 'm' ? ctr : runTrackedHalf('counter', 'natural', seed, 'counter');
      const p = seed === 'm' ? pos : runTrackedHalf('possession', 'natural', seed, 'possession');
      const w = seed === 'm' ? wing : runTrackedHalf('wingplay', 'natural', seed, 'wingplay');
      if (c.waiterSampleTicks > 0) {
        sum.sf += c.secondForwardTargetDepth;
        sum.ctr += c.waiterDetachment;
        n.ctr += 1;
      }
      if (p.waiterSampleTicks > 0) {
        sum.pos += p.waiterDetachment;
        n.pos += 1;
      }
      if (w.waiterSampleTicks > 0) {
        sum.wing += w.waiterDetachment;
        n.wing += 1;
      }
    }
    expect(Math.min(n.ctr, n.pos, n.wing)).toBeGreaterThanOrEqual(3);
    const waiter = { sf: sum.sf / n.ctr, ctr: sum.ctr / n.ctr, pos: sum.pos / n.pos, wing: sum.wing / n.wing };
    // v12.50 real ball pace keeps the counter side's block (and its waiter's mark) a little deeper: 0.401
    expect(waiter.sf).toBeGreaterThanOrEqual(0.39);
    // v12.45: one seed's wing-play half can carry a high 2nd forward (seeds m-p, ctr minus max: v12.44.0
    // 0.08 / -0.02 / 0.07 / 0.05, v12.45 0.04 / 0.05 / 0.09 / 0.06), so the counter must lead both and clear
    // their mean by the margin
    expect(waiter.ctr).toBeGreaterThan(Math.max(waiter.pos, waiter.wing));
    // v12.50 0.148 against a 0.106 mean (real ball pace: the block and the waiter both sit a little deeper)
    expect(waiter.ctr).toBeGreaterThan((waiter.pos + waiter.wing) / 2 + 0.035);
    expect(wing.flankRotations).toBeGreaterThan(0);
    expect(pos.flankRotations).toBe(0);
    // v12.53 completion pooled over eight halves a tactic (one ~54 s half is ~25 passes and reads anywhere
    // from 0.55 to 0.94): possession / counter / wing play 0.776 / 0.757 / 0.813 (v12.52 0.802 / 0.722 / 0.785)
    for (const t of ['possession', 'counter', 'wingplay'] as const) {
      let att = 0;
      let done = 0;
      for (const seed of ['m', 'n', 'o', 'p', 'q', 'r', 's', 't']) {
        const h = runTrackedHalf(t, 'natural', seed, t);
        att += h.passesAttempted;
        done += h.passesCompleted;
      }
      expect(done / Math.max(1, att), t).toBeGreaterThanOrEqual(0.7);
    }
  }, 360_000);
});

// ============================================================================
// 2. First-time team play
// ============================================================================

describe('v12.44.0 first-time team play', () => {
  it('4. high IQ / chemistry sides string more first-time balls (chains of 2+) than low ones', () => {
    // v12.51 four halves a side (was two): two read 4 vs 2 first-time balls on the edge of "more than twice";
    // over twelve halves high 35 vs low 11 (v12.50 45 vs 10)
    const high = ['h1', 'h2', 'h3', 'h4'].map((tag) => runTrackedHalf('possession', 'high', tag));
    const low = ['l1', 'l2', 'l3', 'l4'].map((tag) => runTrackedHalf('possession', 'low', tag));
    const sum = (rs: HalfAgg[], k: 'firstTime' | 'oneTouch' | 'chains2') => rs.reduce((s, r) => s + r[k], 0);
    expect(sum(high, 'firstTime')).toBeGreaterThan(sum(low, 'firstTime') * 2);
    expect(sum(high, 'chains2')).toBeGreaterThanOrEqual(1);
    expect(sum(high, 'chains2')).toBeGreaterThan(sum(low, 'chains2'));
    // the chance model itself: skill + understanding raise it, the near-box focus shifts it
    const accent = resolveTacticIdentityProfile({ tactic: 'possession', managerTraitId: null }, 'neutral').firstTime;
    const c = (skill: number, understanding: number, depth = 0.65) =>
      resolveFirstTimeChance({ kind: 'one_touch', accent, skill, understanding, depth, chainLength: 0 });
    expect(c(1, 1)).toBeGreaterThan(c(0.2, 0.2) * 2.5);
    expect(c(1, 1, 0.7)).toBeGreaterThan(c(1, 1, 0.3));
    expect(FIRST_TIME_PRESCAN_PROGRESS).toBe(0.45);
  }, 150_000);

  it('5. every first-time ball goes through the touch ledger with its offside picture frozen, to an onside man', () => {
    const halves = [
      runTrackedHalf('possession', 'high', 'h1'),
      runTrackedHalf('possession', 'high', 'h2'),
      runTrackedHalf('possession', 'natural', 'a'),
      runTrackedHalf('counter', 'natural', 'a'),
      runTrackedHalf('wingplay', 'natural', 'a'),
      // v12.88 thirteen halves (was five): the overlap-run change moved the five seeded halves to exactly 5
      // first-time balls (v12.87: 6); over thirteen halves v12.88 19 vs v12.87 21, all onside
      ...(['b', 'c', 'd', 'e'] as const).flatMap((t) => [
        runTrackedHalf('possession', 'natural', t),
        runTrackedHalf('counter', 'natural', t),
      ]),
    ];
    const checks = halves.reduce((s, h) => s + h.ledgerChecks, 0);
    const ok = halves.reduce((s, h) => s + h.ledgerOk, 0);
    expect(checks).toBeGreaterThan(5);
    expect(ok).toBe(checks);
  }, 240_000);

  it('6. dummy: the decoy lets it run (no touch), his marker is wrong-footed, the man behind receives it', () => {
    const sim = makeSim('v1244-dummy', { homeTactic: 'possession', startMinute: 20 });
    sim.restart = null;
    sim.director = null;
    sim.kickoffPending = null;
    sim.thirdMan = null;
    sim.possessionIsHome = true;
    const H = sim.homeAgents;
    const A = sim.awayAgents;
    // everybody else well away from the lane
    H.forEach((a, i) => place(a, 0.2, 0.06 + i * 0.08));
    A.forEach((a, i) => place(a, 0.9, 0.06 + i * 0.08));
    place(A[0], 0.985, 0.5);
    const passer = H[6];
    const decoy = H[8];
    const behind = H[9];
    const marker = A[6];
    place(passer, 0.48, 0.5);
    place(decoy, 0.6, 0.5);
    place(behind, 0.71, 0.505);
    place(marker, 0.625, 0.545);
    const b = sim.ball;
    b.ownerTeamIsHome = true;
    b.ownerIdx = passer.slotIndex;
    b.x = passer.x;
    b.y = passer.y;
    b.z = 0;
    b.vx = 0;
    b.vy = 0;
    b.vz = 0;
    launchBallFlight({
      state: sim,
      flightType: 'ground_pass',
      fromX: passer.x,
      fromY: passer.y,
      toX: decoy.x,
      toY: decoy.y,
      targetTeamIsHome: true,
      targetIdx: decoy.slotIndex,
      passerIsHome: true,
      passerIdx: passer.slotIndex,
      speedOverride: 0.5,
    });
    const seq0 = b.touchSeq ?? 0;
    expect(sim.passOffsideSnapshot?.offsideIdxs.includes(behind.slotIndex)).toBe(false);
    // the decoy's read: let it run to the man behind
    const tp = getTeamplayState(sim);
    tp.scannedSeq = seq0;
    tp.plan = {
      isHome: true,
      receiverIdx: decoy.slotIndex,
      kind: 'dummy_leave',
      targetIdx: behind.slotIndex,
      flightSeq: seq0,
      epvGain: 0.03,
      meet: null,
    };
    let dummiedAt = -1;
    for (let t = 0; t < 240 && b.ownerIdx === null; t += 1) {
      // the ball and the reads only: nobody moves, so the picture is the one set above
      stepPitchSimBallOnly(sim);
      if (dummiedAt < 0 && getTeamplayStats(sim, true).dummies > 0) {
        dummiedAt = t;
        expect(b.touchSeq).toBe(seq0); // no touch by the decoy
        expect(b.passTargetIdx).toBe(behind.slotIndex);
        // set inside the step, then one agent tick of it has already run down
        expect(marker.wrongFootedTimer).toBeGreaterThan(DUMMY_WRONG_FOOT_SEC - 2 * FIXED_DT);
        expect(decoy.spriteAction).toBe('dummy_leave');
      }
    }
    expect(dummiedAt).toBeGreaterThanOrEqual(0);
    expect(b.ownerTeamIsHome).toBe(true);
    expect(b.ownerIdx).toBe(behind.slotIndex);
    expect(b.lastTouchIdx).toBe(behind.slotIndex);
    expect(b.touchSeq).toBe(seq0 + 1); // the first touch after the pass is the man behind
  });
});

/** Ball physics + the first-time reads only (agents frozen) - the dummy geometry stays exact. */
function stepPitchSimBallOnly(sim: PitchSimState): void {
  const frozen = [...sim.homeAgents, ...sim.awayAgents].map((a) => ({ a, x: a.x, y: a.y }));
  stepPitchSim(sim, FIXED_DT);
  for (const f of frozen) {
    f.a.x = f.x;
    f.a.y = f.y;
    f.a.vx = 0;
    f.a.vy = 0;
  }
  preScanFirstTimeAction(sim, () => {});
}

// ============================================================================
// 3. Physics, offside and determinism
// ============================================================================

describe('v12.44.0 physics, Law 11 and determinism', () => {
  it('7. 1x / 2x / 4x run the same fixed steps: identical state; no Math.random or rails in the new modules', () => {
    const run = (batch: number) => {
      const sim = makeSim('v1244-determinism', { homeTactic: 'gegenpressing', awayTactic: 'possession', group: 'high' });
      // the accumulator hands the sim 1, 2 or 4 fixed steps per rendered frame
      for (let frame = 0; frame < (60 * 40) / batch; frame += 1) {
        for (let k = 0; k < batch; k += 1) stepPitchSim(sim, FIXED_DT);
      }
      const b = sim.ball;
      return JSON.stringify({
        ball: [b.x, b.y, b.z, b.vx, b.vy, b.touchSeq, b.ownerIdx],
        rng: sim.rngState,
        tp: sim.stats.teamplayHome,
        home: sim.homeAgents.map((a) => [a.x, a.y, a.spriteAction]),
        away: sim.awayAgents.map((a) => [a.x, a.y, a.spriteAction]),
      });
    };
    const one = run(1);
    expect(run(2)).toBe(one);
    expect(run(4)).toBe(one);
    for (const src of [grammarSrc, comboSrc]) {
      expect(src).not.toMatch(/Math\.random/);
      expect(src).not.toMatch(/quadBezier/);
    }
  }, 60_000);

  it('8. the Director signature keeps every scheduled score (high chemistry plays it, low does not)', () => {
    const goal = (minute: number, pattern: NonNullable<MatchEvent['highlightPattern']>): MatchEvent =>
      ({
        minute,
        half: 1,
        type: 'goal',
        teamId: 'home-club',
        isUserTeam: true,
        scorerId: HOME_433[9].id,
        scorerName: HOME_433[9].name,
        assistId: HOME_433[7].id,
        assistName: HOME_433[7].name,
        highlightPattern: pattern,
        highlightOutcome: 'goal',
        description: 'v1244 goal',
      }) as MatchEvent;
    const events = [goal(12, 'through_ball_1v1'), goal(25, 'cutback_finish'), goal(38, 'u_buildup_switch')];
    const high = makeSim('v1244-dir-high', { homeTactic: 'possession', group: 'high', events });
    const low = makeSim('v1244-dir-low', { homeTactic: 'possession', group: 'low', events });
    runHalf(high);
    runHalf(low);
    expect(high.homeGoalsLive).toBe(3);
    expect(low.homeGoalsLive).toBe(3);
    expect(high.awayGoalsLive).toBe(0);
    expect(low.awayGoalsLive).toBe(0);
    expect(getTeamplayStats(high, true).directorSignatures).toBeGreaterThanOrEqual(2);
    expect(getTeamplayStats(low, true).directorSignatures).toBe(0);
  }, 60_000);
});

// ============================================================================
// 4. Sprites: 39 actions / 276 frames, 4 sprint variants
// ============================================================================

describe('v12.44.0 64x64 team-play and sprint sprites', () => {
  it('9. 39 actions / 276 frames: the 6 team-play one-shots and 3 sprint variants are 1-connected, no repeated frame', () => {
    expect(PITCH_SPRITE_ACTIONS.length).toBe(337); // v13.0 +115 motions, +12 gaits; v12.85 +18 small gestures; v12.85 +52 motion-library bodies; v12.76 +12 duel / escape actions; v12.59 +12 ball-mastery actions; v12.58 +diving catch, block lunge; v12.57 +bicycle kick, knee slide; v12.47 +12 foul / keeper / set-piece actions, v12.48 +2 foul kinds; v12.54 +jostle_sprint (8f); v12.54 +6 team-play actions (6f); v12.54 PART 4: +12 keeper actions; v12.56 +5 get-up / agile actions
    expect(PITCH_SPRITE_FRAME_COUNT).toBe(3126); // v13.0: 16-frame gaits and the new bodies; v12.85 +18 small gestures (130f); v12.85 +52 motion-library bodies (406f); v12.76 +12 duel / escape bodies (92f); v12.59 +12 ball-mastery actions (90f); v12.58 +diving catch (10f) / block lunge (8f); v12.57 +bicycle kick (10f) / knee slide (8f); v12.47: 590 -> 676 (12 foul / keeper distribution / set-piece actions); v12.48: -> 692 (shirt pull / shove); v12.54 +jostle_sprint (8f); v12.54 +6 team-play actions (6f); v12.54 PART 4: +12 keeper actions; v12.56 +5 get-up / agile actions (34f)
    expect(SD_SPRITE_CELL).toBe(64);
    expect(SD_SPRITE_FOOT_Y).toBe(62); // v12.73: 58 -> 62
    const idle = computePixelGridBounds(bakeRef('idle', 0));
    const idleW = idle.maxX - idle.minX + 1;
    for (const action of [...TEAMPLAY_ACTIONS, ...SPRINT_ACTIONS]) {
      expect(PITCH_SPRITE_ACTIONS).toContain(action);
      const spec = PITCH_SPRITE_ACTION_SPECS[action];
      expect(spec.frameCount, action).toBeGreaterThanOrEqual(6);
      const hashes: number[] = [];
      let maxW = 0;
      for (let f = 0; f < spec.frameCount; f += 1) {
        const grid = bakeRef(action, f);
        expect(countSpriteComponents(grid), `${action} frame ${f}`).toBe(1);
        hashes.push(hashPixelGrid(grid));
        const bb = computePixelGridBounds(grid);
        maxW = Math.max(maxW, bb.maxX - bb.minX + 1);
      }
      for (let f = 1; f < hashes.length; f += 1) {
        expect(hashes[f], `${action} ${f - 1} -> ${f}`).not.toBe(hashes[f - 1]);
      }
      // at least as wide as the v12.37 baseline of its family (sprint / kick / header)
      expect(maxW / idleW, action).toBeGreaterThanOrEqual(V1237_FAMILY_WIDTH[action]);
    }
  });

  it('10. four sprint gaits: distinct bodies, distance-synced strides, 1x and 2x on the same foot phase', () => {
    const sprints = ['sprint', ...SPRINT_ACTIONS] as const;
    const firstHashes = new Set(sprints.map((a) => hashPixelGrid(bakeRef(a, 1))));
    expect(firstHashes.size).toBe(4);
    for (const action of sprints) {
      expect(isDistanceSyncedLocomotion(action), action).toBe(true);
      expect(resolveLocomotionStrideLength(action), action).toBeGreaterThan(0);
      expect(PITCH_STRIDE_LENGTHS[action as keyof typeof PITCH_STRIDE_LENGTHS], action).toBeGreaterThan(0);
      const frames = PITCH_SPRITE_ACTION_SPECS[action].frameCount;
      // under the Hz ceiling 1x and 2x show the very same key pose at the same gait phase (8/8 frames)
      const seen = new Set<number>();
      for (let k = 0; k < 64; k += 1) {
        const agent = { spriteAction: action, spriteAnimTimer: 0, facingRight: true, vx: 0.055, vy: 0, animPhase: 2 + k / 64 };
        const f1 = resolveAgentSpriteFrame(agent, 1).localFrame;
        expect(resolveAgentSpriteFrame(agent, 2).localFrame, `${action} slow @${k}`).toBe(f1);
        // v12.57: the foot-locked frame of the phase (each frame holds its planted foot's share of the stride)
        expect(f1).toBe(resolveGaitFrameForCycle(action, k / 64, frames));
        seen.add(f1);
      }
      expect(seen.size, action).toBe(frames);
      // flat out it snaps to every 2nd / 4th pose of the SAME cycle: never ahead of the feet, never a step behind
      for (const mult of [1, 2] as const) {
        for (let k = 0; k < 64; k += 1) {
          const phase = 5 + k / 64;
          const agent = { spriteAction: action, spriteAnimTimer: 0, facingRight: true, vx: 0.22, vy: 0, animPhase: phase };
          const r = resolveAgentSpriteFrame(agent, mult);
          const truth = resolveGaitFrameForCycle(action, phase % 1, frames);
          expect(r.localFrame % 2, `${action} ${mult}x`).toBe(0);
          expect(r.localFrame).toBeLessThanOrEqual(truth);
          expect(truth - r.localFrame).toBeLessThan(4);
        }
      }
    }
  });

  it('11. a real half picks every new gait and team-play body in context', () => {
    const halves = [
      runTrackedHalf('possession', 'high', 'h1'),
      runTrackedHalf('possession', 'high', 'h2'),
      runTrackedHalf('possession', 'natural', 'a'),
      runTrackedHalf('counter', 'natural', 'a'),
      runTrackedHalf('wingplay', 'natural', 'a'),
    ];
    const seen = (a: string) => halves.reduce((s, h) => s + (h.actionEntries[a] ?? 0), 0);
    for (const gait of ['sprint', ...SPRINT_ACTIONS]) expect(seen(gait), gait).toBeGreaterThan(0);
    expect(seen('backheel_pass') + seen('first_time_flick') + seen('knockdown_header')).toBeGreaterThan(0);
  }, 90_000);
});

// ============================================================================
// 5. Release and UI guardrails
// ============================================================================

describe('v12.44.0 release', () => {
  it('12. v12.44.0 stays in the notes under v12.57.0 (its tab rolled off the 5-tab update window); no meta words / blur / zoom', () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 16].version).toBe('v12.44.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 16].tag).toBe('FEATURE');
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    for (const src of [pitchMatch2dSrc, liveMatchBroadcastSrc]) {
      expect(src).not.toMatch(/backdrop-blur/);
      expect(src).not.toMatch(/zoom:/);
    }
    const banned = /\bAI\b|봇|컴퓨터/;
    expect(banned.test(PATCH_NOTES[NOTES_SINCE_V1260 + 16].summary)).toBe(false);
    expect(banned.test(PATCH_NOTES[NOTES_SINCE_V1260 + 16].codename)).toBe(false);
    for (const sec of PATCH_NOTES[NOTES_SINCE_V1260 + 16].sections) {
      for (const line of [sec.category, ...sec.items]) expect(banned.test(line), line).toBe(false);
    }
    const comboCallouts = comboSrc.slice(comboSrc.indexOf('const CALLOUT_LABEL'), comboSrc.indexOf('};', comboSrc.indexOf('const CALLOUT_LABEL')));
    expect(banned.test(comboCallouts)).toBe(false);
    // v12.49.0: the v12.44.0 tab rolled off the popup (it lives on in the full patch notes)
    expect(whatsNewSrc).not.toContain('version="v12.44.0"');
    expect(patchNotesSrc).toContain('v12.44.0');
  });
});
