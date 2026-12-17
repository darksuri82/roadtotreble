import { describe, expect, it } from 'vitest';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import systemGuideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES } from '../components/common/WhatsNewModal';
import { FORMATIONS } from '../data/formations';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { calculateChemistry } from '../engine/chemistryEngine';
import { ALL_PLAYERS } from '../engine/dataLoader';
import {
  DIRECTOR_REBOUND_MIN_KEEPER_GAP,
  pickDirectorReboundSpot,
  pickDirectorSafeDelivery,
} from '../engine/pitchDirectorReach';
import { computeOffsideLineX, isInOffsidePosition } from '../engine/pitchOffsideEngine';
import {
  createPitchSimState,
  DIRECTOR_FEED_MAX_BACK,
  DIRECTOR_MAX_THROUGH_BALL_DIST,
  FIXED_DT,
  indexMatchEventsWithStableKeys,
  MIN_BOX_FINISH_SHOT_DEPTH,
  stepPitchSim,
} from '../engine/pitchSimEngine';
import type { PitchSimState, PlayerAgentState } from '../engine/pitchSimTypes';
import { getAttackDepth } from '../engine/pitchSkillBallPhysics';
import {
  OFFSIDE_RECOVER_JOG_PACE,
  PATTERN_EPV_SLACK,
  SHAPE_DRIFT_BACK_PACE,
} from '../engine/pitchTacticalAiEngine';
import type { MatchEvent, TacticId } from '../types/league';
import type { Player } from '../types/player';
import { NOTES_SINCE_V1260, RELEASE_DEFAULT_TAB_STATE, RELEASE_LATEST, RELEASE_RANGE, RELEASE_TAB_IDS_QUOTED } from './releaseWindow';

// ============================================================================
// Helpers
// ============================================================================

function rankedSquad(strong: boolean): Player[] {
  const used = new Set<string>();
  return FORMATIONS['4-3-3'].slots.map((slot) => {
    const pool = ALL_PLAYERS.filter((p) => !used.has(p.id) && p.position === slot.position).sort((a, b) =>
      strong ? b.ovr - a.ovr || a.id.localeCompare(b.id) : a.ovr - b.ovr || a.id.localeCompare(b.id),
    );
    const pick = strong ? pool[0] : (pool.find((p) => p.ovr >= 72) ?? pool[0]);
    used.add(pick.id);
    return pick;
  });
}

const HOME = rankedSquad(true);
const AWAY = rankedSquad(false);

function makeSim(seed: string, events: MatchEvent[] = [], homeTactic: TacticId = 'balanced'): PitchSimState {
  return createPitchSimState({
    seed,
    homeTeamId: 'home-club',
    awayTeamId: 'away-club',
    home: {
      formation: '4-3-3',
      tactic: homeTactic,
      starters: HOME,
      chemistry: calculateChemistry('4-3-3', HOME, homeTactic, null),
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
    targetHomePossession: 55,
    homeShotsTarget: 10,
    awayShotsTarget: 9,
    homeXgTarget: 1.4,
    awayXgTarget: 1.1,
    events: indexMatchEventsWithStableKeys(events).map(({ key, ev }) => ({ key, event: ev })),
    half: 1,
    startMinute: 1,
    endMinute: 45,
    homeGoalsSoFar: 0,
    awayGoalsSoFar: 0,
  });
}

function highlightGoal(minute: number, pattern: NonNullable<MatchEvent['highlightPattern']>): MatchEvent {
  const scorer = HOME[9];
  return {
    minute,
    half: 1,
    type: 'goal',
    teamId: 'home-club',
    scorerId: scorer.id,
    scorerName: scorer.name,
    description: `${scorer.name} 골`,
    highlightPattern: pattern,
    highlightOutcome: 'goal',
  } as MatchEvent;
}

function runHalf(sim: PitchSimState, onTick?: (sim: PitchSimState) => void): void {
  let ticks = 0;
  while (!sim.completed && ticks < 60 * 400) {
    stepPitchSim(sim, FIXED_DT);
    ticks += 1;
    if (onTick) onTick(sim);
  }
}

/** Parks every agent of a side far from play (so a test places only the men it is about). */
function parkSide(agents: PlayerAgentState[], x: number): void {
  agents.forEach((a, i) => {
    a.x = x;
    a.y = 0.06 + i * 0.08;
    a.vx = 0;
    a.vy = 0;
  });
}

function place(a: PlayerAgentState, x: number, y: number): void {
  a.x = x;
  a.y = y;
  a.vx = 0;
  a.vy = 0;
}

// ============================================================================
// 1. The final ball of a highlight goes where the attacker gets there first
// ============================================================================

describe('v12.49.0 highlight deliveries and rebounds', () => {
  it('1. the planned spot is kept when it is free; a defender standing on it moves the ball to a spot the runner wins', () => {
    const sim = makeSim('v1249-delivery');
    const atk = sim.homeAgents;
    const def = sim.awayAgents;
    parkSide(def, 0.3);
    place(def[0], 0.99, 0.5);
    const receiver = atk[9];
    place(receiver, 0.8, 0.5);
    const from = { x: 0.62, y: 0.5 };
    const planned = { x: 0.85, y: 0.5 };
    const pick = (cb: { x: number; y: number }) => {
      place(def[3], cb.x, cb.y);
      return pickDirectorSafeDelivery({
        from,
        fromZ: 0,
        planned,
        flightType: 'through_ball',
        receiver,
        receiverSpeed: receiver.profile.baseMaxSpeed * 1.1,
        defenders: def,
        defendIsHome: false,
        attackIsHome: true,
        maxRollDist: DIRECTOR_MAX_THROUGH_BALL_DIST,
      });
    };
    const clear = pick({ x: 0.3, y: 0.9 });
    expect(clear.target).toEqual(planned);
    const blocked = pick({ x: 0.85, y: 0.5 });
    expect(Math.hypot(blocked.target.x - planned.x, blocked.target.y - planned.y)).toBeGreaterThan(0.01);
    expect(blocked.margin).toBeGreaterThan(blocked.plannedMargin);
  });

  it('2. a parry runs away from the keeper toward the poacher, to a spot he can still finish from', () => {
    const sim = makeSim('v1249-rebound');
    const def = sim.awayAgents;
    parkSide(def, 0.3);
    const keeper = def[0];
    place(keeper, 0.975, 0.5);
    const scorer = sim.homeAgents[9];
    place(scorer, 0.86, 0.45);
    const spot = pickDirectorReboundSpot({
      from: { x: 0.985, y: 0.5 },
      planned: { x: 0.975, y: 0.52 },
      scorer,
      scorerSpeed: scorer.profile.baseMaxSpeed * 1.3,
      keeper,
      defenders: def,
      defendIsHome: false,
      attackIsHome: true,
      speedOverride: 0.5,
      maxArcZ: 0.1,
      minShotDepth: MIN_BOX_FINISH_SHOT_DEPTH,
    });
    expect(Math.hypot(spot.target.x - keeper.x, spot.target.y - keeper.y)).toBeGreaterThanOrEqual(DIRECTOR_REBOUND_MIN_KEEPER_GAP - 1e-9);
    expect(getAttackDepth(true, spot.target.x)).toBeGreaterThanOrEqual(MIN_BOX_FINISH_SHOT_DEPTH);
    expect(Math.abs(spot.target.y - 0.5)).toBeLessThanOrEqual(0.2);
  });

  it('3. every open-play goal on the record is still scored, with the defence really going for the ball on the way', () => {
    const patterns = [
      'wing_cross_header',
      'u_buildup_switch',
      'through_ball_1v1',
      'cutback_finish',
      'high_press_counter',
      'rebound_finish',
      'cut_inside_curler',
    ] as const;
    let failsafes = 0;
    let nearMisses = 0;
    let miscues = 0;
    let feedHold = 0;
    // the longest a dead-slow loose ball lies in a highlight's build-up with nobody going to get it
    let maxStillLooseSec = 0;
    const missed: string[] = [];
    for (const pattern of patterns) {
      for (const seed of ['a', 'b']) {
        const sim = makeSim(`v1249-goal-${pattern}-${seed}`, [highlightGoal(seed === 'a' ? 9 : 23, pattern)]);
        let still = 0;
        runHalf(sim, (s) => {
          const b = s.ball;
          const slow = b.ownerIdx === null && b.z < 0.05 && Math.hypot(b.vx * 105, b.vy * 68) < 1;
          still = s.director?.stage === 'approach' && slow ? still + FIXED_DT : 0;
          maxStillLooseSec = Math.max(maxStillLooseSec, still);
        });
        if (sim.homeGoalsLive !== 1) missed.push(`${pattern}/${seed}`);
        failsafes += sim.stats.directorFailsafes;
        nearMisses += sim.stats.directorNearMisses ?? 0;
        miscues += (sim.stats.directorDefenderMiscues ?? 0) + (sim.stats.directorKeeperSpills ?? 0);
        feedHold += sim.stats.directorFeedHoldTicks ?? 0;
      }
    }
    expect(missed).toEqual([]);
    expect(failsafes).toBe(0);
    // the stretch / slide that misses by a toe, the miscued clearance or spill, the shield before the lay-off
    expect(nearMisses).toBeGreaterThan(0);
    expect(miscues).toBeGreaterThan(0);
    expect(feedHold).toBeGreaterThan(0);
    expect(maxStillLooseSec).toBeLessThan(1);
    expect(DIRECTOR_FEED_MAX_BACK).toBeLessThan(0.1);
  }, 180000);

  it('3b. a ball knocked loose in the build-up is fetched by the nearest attacker, not left lying by a frozen chaser', () => {
    // a recorded scene: the man sent to win the ball back stood still once his chase ended (he was
    // still the highlight's, but nobody moved him) while the ball lay 5 m from him
    const squad = (offset: number): Player[] => {
      const used = new Set<string>();
      return FORMATIONS['4-3-3'].slots.map((slot, idx) => {
        const pick =
          ALL_PLAYERS.slice(offset * 20).find((p) => !used.has(p.id) && p.position === slot.position) ??
          ALL_PLAYERS[(idx + offset * 11) % ALL_PLAYERS.length];
        used.add(pick.id);
        return pick;
      });
    };
    const home = squad(0);
    const away = squad(2);
    const goal = {
      minute: 15,
      half: 1,
      type: 'goal',
      teamId: 'home-club',
      scorerId: home[9].id,
      scorerName: home[9].name,
      description: `${home[9].name} 골`,
      highlightPattern: 'wing_cross_header',
      highlightOutcome: 'goal',
    } as MatchEvent;
    const sim = createPitchSimState({
      seed: 'probe-wing_cross_header-9',
      homeTeamId: 'home-club',
      awayTeamId: 'away-club',
      home: { formation: '4-3-3', tactic: 'balanced', starters: home, chemistry: calculateChemistry('4-3-3', home, 'balanced', null), managerTraitId: null, managerOvr: 84 },
      away: { formation: '4-3-3', tactic: 'balanced', starters: away, chemistry: calculateChemistry('4-3-3', away, 'balanced', null), managerTraitId: null, managerOvr: 83 },
      targetHomePossession: 50,
      homeShotsTarget: 11,
      awayShotsTarget: 10,
      homeXgTarget: 1.4,
      awayXgTarget: 1.3,
      events: indexMatchEventsWithStableKeys([goal]).map(({ key, ev }) => ({ key, event: ev })),
      half: 1,
      startMinute: 1,
      endMinute: 45,
      homeGoalsSoFar: 0,
      awayGoalsSoFar: 0,
    });
    let still = 0;
    let maxStill = 0;
    runHalf(sim, (s) => {
      const b = s.ball;
      const slow = b.ownerIdx === null && b.z < 0.05 && Math.hypot(b.vx * 105, b.vy * 68) < 2.5;
      still = s.director?.stage === 'approach' && slow ? still + FIXED_DT : 0;
      maxStill = Math.max(maxStill, still);
    });
    expect(sim.homeGoalsLive).toBe(1);
    expect(sim.stats.directorFailsafes).toBe(0);
    expect(maxStill).toBeLessThan(1);
  }, 60000);
});

// ============================================================================
// 2. Attacking decisions: jog back onside, patterns on the EPV scale
// ============================================================================

describe('v12.49.0 attacking decisions', () => {
  it('4. a forward caught beyond the line comes back at a jog, not a sprint at his own goal', () => {
    const speeds: number[] = [];
    let jogs = 0;
    for (const seed of ['a', 'b']) {
      const sim = makeSim(`v1249-offside-${seed}`, [], 'possession');
      runHalf(sim, (s) => {
        if (s.director || s.restart || s.kickoffPending) return;
        const b = s.ball;
        if (b.ownerIdx === null || b.ownerTeamIsHome === null) return;
        const atkHome = b.ownerTeamIsHome;
        const atk = atkHome ? s.homeAgents : s.awayAgents;
        const line = computeOffsideLineX(atkHome ? s.awayAgents : s.homeAgents, b.x, atkHome);
        for (const a of atk) {
          if (a.slotIndex === 0 || a.slotIndex === b.ownerIdx) continue;
          const beyond = getAttackDepth(atkHome, a.x) - getAttackDepth(atkHome, line);
          const backV = -(atkHome ? a.vx : -a.vx);
          if (isInOffsidePosition(a.x, line, atkHome) && beyond > 0.015 && backV > 0.005) {
            // v12.50 real metres in every direction (x-equivalent)
            speeds.push(Math.hypot(a.vx, (a.vy * 68) / 105) / a.profile.baseMaxSpeed);
          }
        }
      });
      jogs += sim.stats.offsideJogBacks ?? 0;
    }
    expect(jogs).toBeGreaterThan(0);
    expect(speeds.length).toBeGreaterThan(20);
    speeds.sort((x, y) => x - y);
    const q = (p: number) => speeds[Math.min(speeds.length - 1, Math.floor(speeds.length * p))];
    // a jog at ~0.38 of his top speed (it was ~1.08: a sprint); a man far beyond the line hurries at
    // ~0.72 (OFFSIDE_RECOVER_HURRY_GAP) - still no sprint at his own goal
    expect(q(0.5)).toBeLessThan(0.45);
    expect(q(0.85)).toBeLessThan(0.62);
    expect(q(0.95)).toBeLessThan(0.8);
    expect(OFFSIDE_RECOVER_JOG_PACE * 0.76).toBeLessThan(0.45);
    expect(SHAPE_DRIFT_BACK_PACE * 0.76).toBeLessThan(0.5);
  }, 120000);

  it('5. the return pass and the third-man move are played only when they stand up against the best pass on', () => {
    let vetoes = 0;
    let thirdMan = 0;
    let returns = 0;
    // v12.52 six halves: a return pass comes about once a possession half (seeds a-h: 10 on v12.51,
    // 7 on v12.52), so three halves can hold none
    for (const seed of ['a', 'b', 'c', 'd', 'e', 'f']) {
      const sim = makeSim(`v1249-pattern-${seed}`, [], 'possession');
      runHalf(sim);
      vetoes += sim.stats.patternEpvVetoes ?? 0;
      thirdMan += sim.stats.thirdManRuns;
      returns += sim.stats.returnPasses;
    }
    // some are turned down for a better ball ...
    expect(vetoes).toBeGreaterThan(0);
    // ... and the side still plays them when they are on
    expect(thirdMan).toBeGreaterThan(0);
    expect(returns).toBeGreaterThan(0);
    expect(PATTERN_EPV_SLACK).toBeGreaterThan(0);
    expect(PATTERN_EPV_SLACK).toBeLessThan(0.03);
  }, 120000);
});

// ============================================================================
// 3. Release
// ============================================================================

describe('v12.49.0 release (now under v12.50.0)', () => {
  it('6. v12.49.0 stays in the notes under v12.57.0 (its tab rolled off the 5-tab update window), the guide in step and without meta words', () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 7].version).toBe('v12.53.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 7].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 9].version).toBe('v12.51.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 9].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 10].version).toBe('v12.50.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 10].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 11].version).toBe('v12.49.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 11].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 12].version).toBe('v12.48.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 12].tag).toBe('FEATURE');
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    // v12.54.0: the v12.49.0 tab rolled off the popup (it lives on in the full patch notes)
    expect(whatsNewSrc).not.toContain('version="v12.49.0"');
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((s) => s.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc).not.toContain('version="v12.44.0"');
    expect(whatsNewSrc.match(/\bisLatest\b\n/g)?.length ?? 0).toBe(1);
    const text = [PATCH_NOTES[NOTES_SINCE_V1260 + 11].codename, PATCH_NOTES[NOTES_SINCE_V1260 + 11].summary, ...PATCH_NOTES[NOTES_SINCE_V1260 + 11].sections.flatMap((s) => [s.category, ...s.items])].join('\n');
    expect(text).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(whatsNewSrc).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(whatsNewSrc).not.toMatch(/backdrop-blur|zoom:/);
    // the guide tells how the defence plays a highlight now
    expect(systemGuideSrc).toContain('한 발 늦은');
  });
});
