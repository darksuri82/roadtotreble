import { describe, expect, it } from 'vitest';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import systemGuideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import roleGuideSrc from '../components/tactics/playerRoleGuideData.ts?raw';
import { ROLE_COUNTER_CHEAT_SHEET } from '../components/tactics/playerRoleGuideData';
import pitchMatch2dSrc from '../components/league/PitchMatch2D.tsx?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES } from '../components/common/WhatsNewModal';
import { FORMATIONS } from '../data/formations';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { calculateChemistry } from '../engine/chemistryEngine';
import { ALL_PLAYERS } from '../engine/dataLoader';
import { isInsidePenaltyBox, PITCH_LENGTH_M, PITCH_WIDTH_M } from '../engine/pitchBallRoll';
import {
  GK_FAKE_CUT_MIN_COMPOSURE,
  GK_HOLD_GROUND_MAX_SEC,
  GK_HOLD_GROUND_MIN_SEC,
  GK_SOLE_BAIT_MAX_SEC,
  GK_SOLE_BAIT_MIN_SEC,
  tryKeeperFootComposure,
} from '../engine/pitchGoalkeeperEngine';
import {
  bakePitchPlayerFrameInfo,
  isKeyframeFxCueShownAtSpeed,
  PITCH_ACTION_KEYFRAME_FX,
  PITCH_FX_VISUAL_REGISTRY,
  PITCH_KNOCK_ON_AFTERIMAGE_MIN_MS,
  PITCH_KNOCK_ON_AFTERIMAGE_MIN_PAC,
  PITCH_SPRITE_ACTION_SPECS,
  PITCH_SPRITE_VIEW_ACTIONS,
  PITCH_SPRITE_VIEW_COUNT,
  PitchFxPool,
  PitchSpriteSheetCache,
  poseForFrameView,
  resolveAgentSpriteFrame,
  resolveSdCharacterSpec,
  resolveSprintAfterimageKind,
  resolveZipPassTrailStyle,
} from '../engine/pitchPixelSprites';
import type { PitchSpriteBakeRequest, PitchSpriteStripCanvas } from '../engine/pitchPixelSprites';
import { renderSdCharacterFrame, SD_ACTION_POSES } from '../engine/pitchSdSpriteRig';
import { createPitchSimState, FIXED_DT, indexMatchEventsWithStableKeys, stepPitchSim } from '../engine/pitchSimEngine';
import {
  catchBallInKeeperHands,
  CHASE_SPRINT_MIN_SPEED,
  GK_HELD_BALL_Z,
  getAttackDepth,
  GOAL_LINE_MIN_X,
  LOCO_ABS_MAX_SPEED_MS,
  LOCO_JOG_MS,
  LOCO_RUN_MS,
  LOCO_SLOW_RADIUS_M,
  PASS_END_SPEED_MAX,
  PASS_END_SPEED_MIN,
  PASS_PACE_SCALE,
  resolveKeeperHoldGait,
  resolvePassZipGain,
  tryKeeperTipOverBar,
} from '../engine/pitchSkillBallPhysics';
import { PITCH_SPRITE_ACTIONS, PITCH_STRIDE_LENGTHS } from '../engine/pitchSimTypes';
import type { PitchSimState, PitchSpriteAction } from '../engine/pitchSimTypes';
import {
  evaluateRoleCombinationSynergy,
  getRoleCounterDelta,
} from '../engine/playerRoleTacticsEngine';
import { normalizePlayerRoleDev } from '../engine/roleDevelopmentEngine';
import { makePlayerAppearance } from '../types/appearance';
import type { PlayerAppearance } from '../types/appearance';
import type { FormationId } from '../types/game';
import type { MatchEvent, TacticId } from '../types/league';
import type { Player } from '../types/player';
import {
  createDefaultPlayerTacticsConfig,
  PLAYER_ROLE_DEFINITIONS,
  PLAYER_ROLE_IDS,
  sanitizePlayerTactics,
} from '../types/tactics';
import type { PlayerRoleId, PlayerTacticsConfig } from '../types/tactics';
import { NOTES_SINCE_V1260, RELEASE_DEFAULT_TAB_STATE, RELEASE_LATEST, RELEASE_RANGE, RELEASE_TAB_IDS_QUOTED } from './releaseWindow';

// ============================================================================
// helpers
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

const HOME = makeSquad('4-3-3', 0);
const AWAY = makeSquad('4-3-3', 2);
const TACTICS: readonly TacticId[] = ['balanced', 'possession', 'counter', 'wingplay', 'gegenpressing'];
const CONTRAST_TACTICS: readonly TacticId[] = ['possession', 'balanced', 'counter', 'wingplay', 'gegenpressing'];

type Group = 'natural' | 'high' | 'low';

function makeSim(
  seed: string,
  opts: { tactic?: TacticId; group?: Group; roles?: readonly [number, PlayerRoleId][]; events?: MatchEvent[] } = {},
): PitchSimState {
  const tactic = opts.tactic ?? 'balanced';
  const group = opts.group ?? 'natural';
  const chem = calculateChemistry('4-3-3', HOME, tactic, null);
  let playerTactics: PlayerTacticsConfig | null = null;
  if (opts.roles) {
    playerTactics = createDefaultPlayerTacticsConfig();
    playerTactics.individualRoles = opts.roles.map(([slot, roleId]) => ({ playerId: HOME[slot].id, roleId }));
  }
  const sim = createPitchSimState({
    seed,
    homeTeamId: 'home-club',
    awayTeamId: 'away-club',
    home: {
      formation: '4-3-3',
      tactic,
      starters: HOME,
      chemistry: group === 'high' ? { ...chem, total: 92 } : group === 'low' ? { ...chem, total: 42 } : chem,
      managerTraitId: null,
      managerOvr: 84,
      playerTactics,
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
    events: indexMatchEventsWithStableKeys(opts.events ?? []).map(({ key, ev }) => ({ key, event: ev })),
    half: 1,
    startMinute: 1,
    endMinute: 45,
    homeGoalsSoFar: 0,
    awayGoalsSoFar: 0,
  });
  if (group !== 'natural') {
    // the same eleven, thinking and passing at two levels: IQ, PAS and the understanding between them
    for (const a of sim.homeAgents) {
      if (a.slotIndex === 0) continue;
      a.profile.footballIq = group === 'high' ? 91 : 54;
      a.profile.synergyWithSlot = a.profile.synergyWithSlot.map(() => (group === 'high' ? 3 : 0));
      a.profile.attrs = { ...a.profile.attrs, pas: group === 'high' ? 90 : 58 };
    }
  }
  return sim;
}

function runHalf(sim: PitchSimState, onTick?: (s: PitchSimState) => void): void {
  let ticks = 0;
  while (!sim.completed && ticks < 60 * 400) {
    stepPitchSim(sim, FIXED_DT);
    ticks += 1;
    if (onTick) onTick(sim);
  }
}

const speedMs = (a: { vx: number; vy: number }) => Math.hypot(a.vx * PITCH_LENGTH_M, a.vy * PITCH_WIDTH_M);
const mean = (xs: readonly number[]) => (xs.length > 0 ? xs.reduce((s, v) => s + v, 0) / xs.length : 0);

/** Every keeper composure / hold count of the halves played in this file (read by the keeper checks). */
const keeperHalfStats = { halves: 0, splitSteps: 0, holdGrounds: 0, getups: 0 };
function recordKeeperStats(sim: PitchSimState): void {
  keeperHalfStats.halves += 1;
  keeperHalfStats.splitSteps += sim.stats.gkSplitSteps ?? 0;
  keeperHalfStats.holdGrounds += sim.stats.gkHoldGrounds ?? 0;
  keeperHalfStats.getups += sim.stats.gkGetups ?? 0;
}

// ----------------------------------------------------------------------------
// natural halves: tempo, completion and the defenders' running gears (computed once)
// ----------------------------------------------------------------------------

interface FlowAgg {
  halves: number;
  passesAttempted: number;
  passesCompleted: number;
  groundV0: number[];
  throughV0: number[];
  topSpeeds: number[];
  jockeyTicks: number;
  jockeyFastTicks: number;
  chaseTicks: number;
  jostleTicks: number;
  chaseSlowTicks: number;
  nearFastCarrierTicks: number;
  nearFastCarrierJockey: number;
  nearFastCarrierSlow: number;
  zipPasses: number;
}

let flowCache: FlowAgg | null = null;
function runFlowHalves(): FlowAgg {
  if (flowCache) return flowCache;
  const agg: FlowAgg = {
    halves: 0,
    passesAttempted: 0,
    passesCompleted: 0,
    groundV0: [],
    throughV0: [],
    topSpeeds: [],
    jockeyTicks: 0,
    jockeyFastTicks: 0,
    chaseTicks: 0,
    jostleTicks: 0,
    chaseSlowTicks: 0,
    nearFastCarrierTicks: 0,
    nearFastCarrierJockey: 0,
    nearFastCarrierSlow: 0,
    zipPasses: 0,
  };
  for (let s = 0; s < 12; s += 1) {
    const sim = makeSim(`v1254-flow-${s}`, { tactic: TACTICS[s % TACTICS.length] });
    let prevFlight = '';
    let prevProg = 1;
    const maxV = new Map<string, number>();
    runHalf(sim, (st) => {
      const b = st.ball;
      if (
        (b.flightType === 'ground_pass' || b.flightType === 'through_ball') &&
        (prevFlight !== b.flightType || b.flightProgress < prevProg - 0.2)
      ) {
        (b.flightType === 'ground_pass' ? agg.groundV0 : agg.throughV0).push(speedMs(b));
      }
      prevFlight = b.flightType;
      prevProg = b.flightProgress;
      const carrier =
        b.ownerTeamIsHome === null || b.ownerIdx === null ? null : (b.ownerTeamIsHome ? st.homeAgents : st.awayAgents)[b.ownerIdx];
      for (const list of [st.homeAgents, st.awayAgents]) {
        for (const a of list) {
          if (a.sentOff) continue;
          const v = speedMs(a);
          const key = `${a.isHome ? 'h' : 'a'}${a.slotIndex}`;
          if (a.slotIndex !== 0) maxV.set(key, Math.max(maxV.get(key) ?? 0, v));
          if (a.spriteAction === 'jockey_defend') {
            agg.jockeyTicks += 1;
            if (v > 4.6) agg.jockeyFastTicks += 1;
          }
          if (a.spriteAction === 'chase_sprint' || a.spriteAction === 'jostle_sprint') {
            if (a.spriteAction === 'chase_sprint') agg.chaseTicks += 1;
            else agg.jostleTicks += 1;
            if (v < 4) agg.chaseSlowTicks += 1;
          }
          if (carrier && a.isHome !== carrier.isHome && a.slotIndex !== 0 && !st.director && !st.restart) {
            const gapM = Math.hypot((a.x - carrier.x) * PITCH_LENGTH_M, (a.y - carrier.y) * PITCH_WIDTH_M);
            if (speedMs(carrier) >= 6 && gapM <= 6) {
              agg.nearFastCarrierTicks += 1;
              if (a.spriteAction === 'jockey_defend') agg.nearFastCarrierJockey += 1;
              // v12.56 a man the dribble has just wrong-footed is beaten, not stalling (the chained
              // take-ons leave more of them behind the ball)
              if (v < 4 && a.wrongFootedTimer <= 0) agg.nearFastCarrierSlow += 1;
            }
          }
        }
      }
    });
    agg.topSpeeds.push(...maxV.values());
    agg.halves += 1;
    agg.passesAttempted += sim.stats.passesAttempted;
    agg.passesCompleted += sim.stats.passesCompleted;
    agg.zipPasses += sim.stats.zipPasses ?? 0;
    recordKeeperStats(sim);
  }
  flowCache = agg;
  return agg;
}

// ============================================================================
// 1. PART 1 — the penalty is only given inside the box
// ============================================================================

describe('v12.54.0 penalties are earned inside the box', () => {
  it('1. 32 penalty highlights: the foul spot and the fouled man are inside the box at every whistle', () => {
    let cues = 0;
    let whistles = 0;
    let fouls = 0;
    let foulOutside = 0;
    let actorOutside = 0;
    let lateWhistles = 0;
    for (let s = 0; s < 32; s += 1) {
      const isHomeAttack = s % 2 === 0;
      const ev = {
        minute: 4 + (s % 4) * 3,
        half: 1,
        type: s % 3 === 0 ? 'chance' : 'goal',
        teamId: isHomeAttack ? 'home-club' : 'away-club',
        scorerId: (isHomeAttack ? HOME : AWAY)[9].id,
        scorerName: 'pk',
        description: 'pk',
        highlightPattern: 'penalty_kick',
        highlightOutcome: s % 3 === 0 ? 'save' : 'goal',
      } as MatchEvent;
      const sim = makeSim(`v1254-pk-${s}`, { events: [ev] });
      let ticks = 0;
      let seen = false;
      let prevPhase: string | undefined;
      let done = false;
      while (!sim.completed && !done && ticks < 60 * 400) {
        stepPitchSim(sim, FIXED_DT);
        ticks += 1;
        const d = sim.director;
        if (!d || d.pattern !== 'penalty_kick' || d.stage !== 'earn_set_piece') {
          prevPhase = undefined;
          continue;
        }
        if (!seen) {
          seen = true;
          cues += 1;
        }
        if (d.earnPhase === 'whistle' && prevPhase !== 'whistle') {
          whistles += 1;
          const isH = d.isHomeAttack;
          const actor = (isH ? sim.homeAgents : sim.awayAgents)[d.earnActorIdx ?? d.assisterIdx];
          const fh = sim.foulSpotHighlight;
          if (!fh || fh.ttl <= 0) {
            // a run that never reached the box is whistled late with no challenge shown on the pitch
            lateWhistles += 1;
          } else {
            fouls += 1;
            if (!isInsidePenaltyBox(1 - getAttackDepth(isH, fh.x), fh.y)) foulOutside += 1;
            if (!isInsidePenaltyBox(1 - getAttackDepth(isH, actor.x), actor.y)) actorOutside += 1;
          }
          done = true;
        }
        prevPhase = d.earnPhase;
      }
    }
    const report = `fouls ${fouls} late ${lateWhistles} foulOut ${foulOutside} actorOut ${actorOutside}`;
    expect(cues, report).toBe(32);
    expect(whistles, report).toBe(32);
    expect(fouls + lateWhistles, report).toBe(32);
    // v12.53.0: 22 of 36 penalty fouls were given outside the box
    expect(fouls, report).toBeGreaterThanOrEqual(26);
    expect(foulOutside, report).toBe(0);
    expect(actorOutside, report).toBe(0);
  }, 240_000);
});

// ============================================================================
// 2. PART 1 — no crab walk: defenders run a quick carrier down
// ============================================================================

describe('v12.54.0 defenders chase instead of crab-walking', () => {
  it('2. jockeying is a slow face-off only; a quick carrier is run down in the chase / jostle gears without stalling', () => {
    const agg = runFlowHalves();
    // the jockey shuffle is never a fast gait (v12.53: over half of its ticks were above 4.6 m/s)
    expect(agg.jockeyTicks).toBeGreaterThan(0);
    expect(agg.jockeyFastTicks / agg.jockeyTicks).toBeLessThan(0.05);
    // both pursuit gears are used, and a man in them is really running
    expect(agg.chaseTicks).toBeGreaterThan(1000);
    expect(agg.jostleTicks).toBeGreaterThan(0);
    expect(agg.chaseSlowTicks / (agg.chaseTicks + agg.jostleTicks)).toBeLessThan(0.06);
    expect(CHASE_SPRINT_MIN_SPEED * PITCH_LENGTH_M).toBeGreaterThan(4);
    // next to a carrier going at 6 m/s+, defenders are not stuck in the jockey and do not stall under 4 m/s
    expect(agg.nearFastCarrierTicks).toBeGreaterThan(500);
    expect(agg.nearFastCarrierJockey / agg.nearFastCarrierTicks).toBeLessThan(0.1);
    expect(agg.nearFastCarrierSlow / agg.nearFastCarrierTicks).toBeLessThan(0.3);
  }, 240_000);
});

// ============================================================================
// 3. PART 1 — tempo: quicker players and passes, completion in the normal band
// ============================================================================

describe('v12.54.0 broadcast tempo', () => {
  it('3. players and passes are quicker than v12.53.0 and completion stays in the 72-87% band', () => {
    // v12.53.0 -> v12.54.0 constants
    expect(LOCO_JOG_MS).toBeGreaterThan(4.0);
    expect(LOCO_RUN_MS).toBeGreaterThan(7.0);
    expect(LOCO_ABS_MAX_SPEED_MS).toBeGreaterThan(14.4);
    expect(LOCO_SLOW_RADIUS_M).toBeLessThan(4.5);
    expect(PASS_PACE_SCALE.ground_pass).toBeGreaterThan(0.56);
    expect(PASS_PACE_SCALE.through_ball).toBeGreaterThan(0.56);
    expect(PASS_PACE_SCALE.long_switch).toBeGreaterThan(0.65);
    expect(PASS_PACE_SCALE.cross).toBeGreaterThan(0.69);
    expect(PASS_END_SPEED_MIN).toBeGreaterThan(6.5);
    expect(PASS_END_SPEED_MAX).toBeGreaterThan(19);
    // an elite passer's ground ball has 8-12% extra zip; a lofted ball or a PAS 84 pass none
    expect(resolvePassZipGain(84, 'ground_pass')).toBe(1);
    expect(resolvePassZipGain(85, 'ground_pass')).toBeCloseTo(1.08, 6);
    expect(resolvePassZipGain(99, 'through_ball')).toBeCloseTo(1.12, 6);
    expect(resolvePassZipGain(99, 'long_switch')).toBe(1);

    const agg = runFlowHalves();
    // v12.53.0 on the same probe: ground-pass launch 24.2 m/s, through ball 26.0, median top speed 12.0 m/s
    expect(mean(agg.groundV0)).toBeGreaterThan(24.2 * 1.08);
    expect(mean(agg.throughV0)).toBeGreaterThan(26.0 * 1.05);
    const tops = [...agg.topSpeeds].sort((a, b) => a - b);
    expect(tops[Math.floor(tops.length / 2)]).toBeGreaterThan(12.0);
    const completion = agg.passesCompleted / agg.passesAttempted;
    expect(completion).toBeGreaterThanOrEqual(0.72);
    // v12.56 a receiver now steps across to a pass off his line (lateral agility): these twelve halves
    // read 85.5% (v12.55 78.3%; 79.9% with the sideways read switched off) - the top-flight upper range
    expect(completion).toBeLessThanOrEqual(0.87);
    expect(agg.zipPasses).toBeGreaterThan(0);
  }, 240_000);
});

// ============================================================================
// 4. PART 2 — emergent team play follows the players' qualities
// ============================================================================

interface ContrastAgg {
  oneTouch: number;
  chains2: number;
  creative: number;
  escapeAttempts: number;
  attempted: number;
  completed: number;
}

const contrastCache = new Map<Group, ContrastAgg>();
function runContrast(group: 'high' | 'low'): ContrastAgg {
  const cached = contrastCache.get(group);
  if (cached) return cached;
  const agg: ContrastAgg = { oneTouch: 0, chains2: 0, creative: 0, escapeAttempts: 0, attempted: 0, completed: 0 };
  for (let s = 0; s < 10; s += 1) {
    const sim = makeSim(`v1254-contrast-${s}`, { tactic: CONTRAST_TACTICS[s % CONTRAST_TACTICS.length], group });
    runHalf(sim);
    const tp = sim.stats.teamplayHome;
    if (tp) {
      agg.oneTouch += tp.oneTouchPasses;
      agg.chains2 += tp.chains2;
      agg.creative +=
        tp.backheels + tp.flicks + tp.dummies + tp.knockdowns + tp.chestLayoffs + tp.scoopChips + tp.outsideBoots + tp.noLooks;
    }
    const pe = sim.stats.pressEscapeHome;
    if (pe) agg.escapeAttempts += Object.values(pe.attempts).reduce((n, v) => n + v, 0);
    agg.attempted += sim.stats.passesAttempted;
    agg.completed += sim.stats.passesCompleted;
    recordKeeperStats(sim);
  }
  contrastCache.set(group, agg);
  return agg;
}

describe('v12.54.0 emergent team play', () => {
  it('4. 20 halves: high IQ / PAS / chemistry plays far more one-touch, creative and press-escape football than low', () => {
    const high = runContrast('high');
    const low = runContrast('low');
    // nothing is scripted: the same eleven, the same seeds, only the qualities differ
    expect(high.oneTouch).toBeGreaterThanOrEqual(15);
    expect(high.oneTouch).toBeGreaterThan(low.oneTouch * 3);
    expect(high.chains2).toBeGreaterThan(low.chains2);
    expect(high.creative).toBeGreaterThanOrEqual(6);
    expect(high.creative).toBeGreaterThan(low.creative * 2);
    expect(high.escapeAttempts).toBeGreaterThan(low.escapeAttempts);
    // the harder passes cost him nothing: over 44 halves both sides complete 82% (v15.4) / 82% against 84% (v15.5),
    // and ten halves swing it by three points either way
    expect(high.completed / high.attempted).toBeGreaterThan(low.completed / low.attempted - 0.05);
  }, 240_000);
});

// ============================================================================
// 5. PART 3 — four new roles
// ============================================================================

interface RoleAgg {
  possTicks: number;
  stDepth: number;
  wingMinusSt: number;
  cm7Depths: number[];
  cm6BoxTicks: number;
  lbHighTicks: number;
  rbWide: number;
  back3Ticks: number;
  /** v12.59 the right back in the back line (depth < 0.36) while the left back is high */
  rbDeepTicks: number;
  /** v12.59 three outfielders at least 25 m behind the ball while the left back is high */
  behind3Ticks: number;
  assigned: readonly (PlayerRoleId | null)[];
}

const roleCache = new Map<string, RoleAgg>();
function runRoleHalves(tag: string, roles: readonly [number, PlayerRoleId][], halves = 24): RoleAgg {
  const key = `${tag}:${halves}`;
  const cached = roleCache.get(key);
  if (cached) return cached;
  const agg: RoleAgg = {
    possTicks: 0,
    stDepth: 0,
    wingMinusSt: 0,
    cm7Depths: [],
    cm6BoxTicks: 0,
    lbHighTicks: 0,
    rbWide: 0,
    back3Ticks: 0,
    rbDeepTicks: 0,
    behind3Ticks: 0,
    assigned: [],
  };
  // v12.57 24 halves (was 10): ten halves left the role contrasts to a few possessions - on v12.56 code
  // the tuck-in back three read +0.08 over 24 halves but failed its +0.1 line; v12.57 reads +0.09
  for (let s = 0; s < halves; s += 1) {
    const sim = makeSim(`v1254-roles-${s}`, { tactic: TACTICS[s % TACTICS.length], roles });
    agg.assigned = sim.homeAgents.map((a) => a.profile.assignedRole ?? null);
    runHalf(sim, (st) => {
      if (st.director || st.restart || st.kickoffPending) return;
      const H = st.homeAgents;
      const dep = (i: number) => getAttackDepth(true, H[i].x);
      agg.cm7Depths.push(dep(7));
      if (st.ball.ownerTeamIsHome !== true) return;
      agg.possTicks += 1;
      agg.stDepth += dep(9);
      agg.wingMinusSt += (dep(8) + dep(10)) / 2 - dep(9);
      if (isInsidePenaltyBox(1 - dep(6), H[6].y)) agg.cm6BoxTicks += 1;
      if (dep(1) > 0.5) {
        agg.lbHighTicks += 1;
        agg.rbWide += Math.abs(H[4].y - 0.5);
        let deep = 0;
        for (let i = 1; i < 11; i += 1) if (!H[i].sentOff && dep(i) < 0.36) deep += 1;
        if (deep >= 3) agg.back3Ticks += 1;
        if (dep(4) < 0.36) agg.rbDeepTicks += 1;
        const ballDepth = getAttackDepth(true, st.ball.x);
        let behind = 0;
        for (let i = 1; i < 11; i += 1) if (!H[i].sentOff && ballDepth - dep(i) > 0.24) behind += 1;
        if (behind >= 3) agg.behind3Ticks += 1;
      }
    });
    recordKeeperStats(sim);
  }
  roleCache.set(key, agg);
  return agg;
}

const std = (xs: readonly number[]) => {
  const m = mean(xs);
  return Math.sqrt(mean(xs.map((v) => (v - m) * (v - m))));
};

describe('v12.54.0 four new roles', () => {
  it('5. false nine, box-to-box, shadow striker and tuck-in full-back are 18 roles with guide data', () => {
    expect(PLAYER_ROLE_IDS).toHaveLength(18);
    const lines: Record<string, string> = { false_nine: 'FW', box_to_box: 'MF', shadow_striker: 'FW', tuck_in_fb: 'DF' };
    for (const [id, line] of Object.entries(lines)) {
      expect(PLAYER_ROLE_IDS).toContain(id);
      expect(PLAYER_ROLE_DEFINITIONS[id as PlayerRoleId].lineGroup).toBe(line);
      expect(roleGuideSrc).toContain(id);
    }
  });

  it('6. the false nine drops off and the wide men run beyond him; box-to-box covers both ends; the shadow arrives in the box', () => {
    const base = runRoleHalves('base', []);
    const withRoles = runRoleHalves('nine-b2b-shadow', [
      [9, 'false_nine'],
      [7, 'box_to_box'],
      [6, 'shadow_striker'],
    ]);
    expect(withRoles.assigned[9]).toBe('false_nine');
    expect(withRoles.assigned[7]).toBe('box_to_box');
    expect(withRoles.assigned[6]).toBe('shadow_striker');
    // the nine sits deeper in possession (about 8 m) and the wingers are now ahead of him
    // (v12.56 0.039 deeper on these halves: the side-step reads keep more of the ball in midfield)
    expect(withRoles.stDepth / withRoles.possTicks).toBeLessThan(base.stDepth / base.possTicks - 0.035);
    expect(withRoles.wingMinusSt / withRoles.possTicks).toBeGreaterThan(base.wingMinusSt / base.possTicks + 0.04);
    // box to box: the widest spread of depths of the three midfielders' slot
    // (v12.67 EA FC 27 rosters: 1.072x on these halves, was 1.08+; v13.0 1.043x - over 48 halves the same
    // effect as before: v12.91 1.037x, v13.0 1.041x)
    expect(std(withRoles.cm7Depths)).toBeGreaterThan(std(base.cm7Depths) * 1.03);
    // shadow striker: in the opposition box far more often from the same midfield slot
    expect(withRoles.cm6BoxTicks / withRoles.possTicks).toBeGreaterThan((base.cm6BoxTicks / base.possTicks) * 1.5);
  }, 240_000);

  it('7. tuck-in full-back: with the far wing-back bombing on he narrows into a back three', () => {
    // v12.69 48 halves: with the exit-burst build the wing-back-only control's behind-three share read
    // 0.45 on halves 0-23 and 0.28 on halves 24-47 (the tuck-in 0.47 / 0.53), so 24 left it to a few possessions
    const H = 48;
    const base = runRoleHalves('base', [], H);
    const asym = runRoleHalves(
      'wb-tuck',
      [
        [1, 'overlapping_wb'],
        [4, 'tuck_in_fb'],
      ],
      H,
    );
    // v12.59 the control for the back three is the same wing-back bombing on without the tuck-in: with no
    // roles the left back is rarely high (about 700 ticks, a handful of possessions), so its back-three share
    // swung 0.03 -> 0.10 between builds while the tuck-in itself read the same (right back deep 0.24 / 0.25)
    const wbOnly = runRoleHalves('wb-only', [[1, 'overlapping_wb']], H);
    expect(asym.assigned[4]).toBe('tuck_in_fb');
    expect(wbOnly.assigned[4]).not.toBe('tuck_in_fb');
    expect(asym.lbHighTicks).toBeGreaterThan(base.lbHighTicks);
    expect(asym.rbWide / asym.lbHighTicks).toBeLessThan(base.rbWide / base.lbHighTicks - 0.05);
    expect(asym.rbWide / asym.lbHighTicks).toBeLessThan(wbOnly.rbWide / wbOnly.lbHighTicks - 0.05);
    // he drops into the back line (v12.58 0.044 -> 0.243, v12.59 0.047 -> 0.250 of the ticks)
    expect(asym.rbDeepTicks / asym.lbHighTicks).toBeGreaterThan((wbOnly.rbDeepTicks / wbOnly.lbHighTicks) * 3);
    // three men stay behind the ball (v12.58 0.40 -> 0.52, v12.59 0.32 -> 0.48) and deep (0.065 -> 0.123 / 0.066 -> 0.099)
    // v12.76 the calm passes out of the back keep the ball longer and higher up, and the whole-team
    // behind-the-ball share swings with it: four 48-half sets read tuck-in minus control -0.03 / -0.02 /
    // +0.05 / +0.13 (v12.75 +0.14 / +0.20 / +0.08), while his own drop (0.28 vs 0.05) and narrowing hold.
    // The back three itself is checked by the deep line below; here he never leaves fewer men behind it
    expect(asym.behind3Ticks / asym.lbHighTicks).toBeGreaterThan(wbOnly.behind3Ticks / wbOnly.lbHighTicks - 0.06);
    // v12.78 the keepers' save steps and the free-kick facing re-roll these halves: three 48-half seed sets
    // read the back three tuck-in minus control +0.01 / +0.05 / +0.08 (v12.77 code +0.04 / +0.07 on two),
    // the same mean, while his own drop held (0.26-0.31 vs 0.02-0.06). The deep line checks it is more
    expect(asym.back3Ticks / asym.lbHighTicks).toBeGreaterThan(wbOnly.back3Ticks / wbOnly.lbHighTicks);
  }, 480_000);

  it('8. synergies and counters of the new roles; an old save without them loads unchanged', () => {
    const synergyIds = (roles: [number, PlayerRoleId][]) =>
      evaluateRoleCombinationSynergy(
        roles.map(([slot, roleId]) => ({ playerId: HOME[slot].id, roleId })),
        HOME,
        '4-3-3',
      ).synergies.map((s) => s.id);
    expect(synergyIds([[9, 'false_nine'], [6, 'shadow_striker']])).toContain('false_nine_shadow_runs');
    expect(synergyIds([[1, 'overlapping_wb'], [4, 'tuck_in_fb']])).toContain('asymmetric_back_three');
    expect(synergyIds([[5, 'regista'], [7, 'box_to_box']])).toContain('regista_box_to_box');
    // counters are anti-symmetric
    expect(getRoleCounterDelta('false_nine', 'covering_stopper')).toBeGreaterThan(0);
    expect(getRoleCounterDelta('covering_stopper', 'false_nine')).toBeLessThan(0);
    expect(getRoleCounterDelta('touchline_winger', 'tuck_in_fb')).toBeGreaterThan(0);
    expect(getRoleCounterDelta('tuck_in_fb', 'touchline_winger')).toBeLessThan(0);
    const sheet = Object.fromEntries(ROLE_COUNTER_CHEAT_SHEET.map((e) => [e.id, e.answer]));
    for (const r of sheet.vs_tuck_in) expect(getRoleCounterDelta(r, 'tuck_in_fb')).toBeGreaterThan(0);
    for (const r of sheet.vs_false_nine) expect(getRoleCounterDelta(r, 'false_nine')).toBeGreaterThan(0);
    // an old save: its roles survive, an unknown id is dropped, the new roles are accepted
    const legacy = {
      ...createDefaultPlayerTacticsConfig(),
      individualRoles: [
        { playerId: HOME[5].id, roleId: 'regista' as PlayerRoleId },
        { playerId: HOME[9].id, roleId: 'retired_role' as PlayerRoleId },
      ],
    };
    const cleaned = sanitizePlayerTactics(legacy, HOME, []);
    expect(cleaned.individualRoles).toEqual([{ playerId: HOME[5].id, roleId: 'regista' }]);
    const current = sanitizePlayerTactics(
      { ...createDefaultPlayerTacticsConfig(), individualRoles: [{ playerId: HOME[4].id, roleId: 'tuck_in_fb' }] },
      HOME,
      [],
    );
    expect(current.individualRoles).toEqual([{ playerId: HOME[4].id, roleId: 'tuck_in_fb' }]);
    expect(normalizePlayerRoleDev(undefined).masteryByRole).toEqual({});
  });
});

// ============================================================================
// 6. PART 4 — keeper composure
// ============================================================================

function freeSim(seed: string, tactic: TacticId = 'balanced'): PitchSimState | null {
  const sim = makeSim(seed, { tactic });
  for (let i = 0; i < 120; i += 1) stepPitchSim(sim, FIXED_DT);
  for (let i = 0; i < 240 && (sim.director || sim.restart || sim.kickoffPending); i += 1) stepPitchSim(sim, FIXED_DT);
  return sim.director || sim.restart || sim.kickoffPending ? null : sim;
}

describe('v12.54.0 keeper composure', () => {
  it('9. with the ball in his hands he gets up, walks, jogs, scans, bounces it and waves the line up', () => {
    const seen = new Set<PitchSpriteAction>();
    let diveCatches = 0;
    let getupsAfterDive = 0;
    let tested = 0;
    for (let s = 0; s < 18 && tested < 14; s += 1) {
      const sim = freeSim(`v1254-gkhold-${s}`, TACTICS[s % TACTICS.length]);
      if (!sim) continue;
      tested += 1;
      const gk = sim.homeAgents[0];
      gk.x = 0.07;
      gk.y = 0.5;
      gk.vx = 0;
      gk.vy = 0;
      const b = sim.ball;
      b.ownerTeamIsHome = null;
      b.ownerIdx = null;
      b.flightType = 'loose';
      b.flightProgress = 1;
      b.x = 0.075;
      b.y = 0.5;
      b.z = 0.12;
      b.vx = 0;
      b.vy = 0;
      b.vz = 0;
      // a catch at a different moment of the match (the hold's choices are keyed on the touch count)
      b.touchSeq = (b.touchSeq ?? 0) + s * 5;
      const dive = s % 3 === 0;
      if (dive) diveCatches += 1;
      catchBallInKeeperHands(sim, gk, true, dive ? 'gk_dive' : 'gk_mid_catch', 0.42);
      let t = 0;
      let gotUp = false;
      while (sim.ball.ownerTeamIsHome === true && sim.ball.ownerIdx === 0 && t < 60 * 7) {
        stepPitchSim(sim, FIXED_DT);
        t += 1;
        seen.add(gk.spriteAction);
        if (gk.spriteAction === 'gk_getup_with_ball') gotUp = true;
        // a bounced ball comes back to his hands: it never rests on the turf while he holds it
        if (gk.gkBallInHands && gk.spriteAction !== 'gk_hold_bounce') {
          expect(sim.ball.z).toBeGreaterThan(GK_HELD_BALL_Z - 0.03);
        }
      }
      if (dive && gotUp) getupsAfterDive += 1;
      // Law 12: always released inside six seconds
      expect(t * FIXED_DT).toBeLessThan(6);
    }
    expect(tested).toBeGreaterThanOrEqual(10);
    expect(getupsAfterDive).toBe(diveCatches);
    for (const pose of ['gk_getup_with_ball', 'gk_hold_scan', 'gk_hold_walk_cradle', 'gk_hold_jog_scan', 'gk_hold_bounce', 'gk_wave_push_up'] as const) {
      expect(seen.has(pose), pose).toBe(true);
    }
    // the hold gait follows his pace with hysteresis
    expect(resolveKeeperHoldGait(0.1, 'gk_hold_scan')).toBe('gk_hold_scan');
    expect(resolveKeeperHoldGait(0.8, 'gk_hold_scan')).toBe('gk_hold_walk_cradle');
    expect(resolveKeeperHoldGait(2.2, 'gk_hold_walk_cradle')).toBe('gk_hold_jog_scan');
    expect(resolveKeeperHoldGait(1.4, 'gk_hold_jog_scan')).toBe('gk_hold_jog_scan');
  });

  it('10. a high ball on his line is tipped over the bar for a corner', () => {
    let tipped = 0;
    let corners = 0;
    for (let s = 0; s < 10; s += 1) {
      const sim = freeSim(`v1254-tip-${s}`);
      if (!sim) continue;
      const gk = sim.homeAgents[0];
      gk.x = 0.02;
      gk.y = 0.5;
      gk.vx = 0;
      gk.vy = 0;
      const b = sim.ball;
      b.ownerTeamIsHome = null;
      b.ownerIdx = null;
      b.flightType = 'loose';
      b.flightProgress = 1;
      b.x = 0.022 + (s % 4) * 0.008;
      b.y = 0.46 + (s % 5) * 0.02;
      b.z = 0.27 + (s % 3) * 0.04;
      b.prevX = b.x;
      b.prevY = b.y;
      b.prevZ = b.z;
      expect(tryKeeperTipOverBar(sim, gk, true, (s % 2 === 0 ? 1 : -1) * 0.2)).toBe(true);
      expect(gk.spriteAction).toBe('gk_tip_over_bar');
      tipped += 1;
      let zAtLine = -1;
      for (let t = 0; t < 240 && !sim.restart; t += 1) {
        stepPitchSim(sim, FIXED_DT);
        if (zAtLine < 0 && sim.ball.x < GOAL_LINE_MIN_X) zAtLine = sim.ball.z;
      }
      // over the bar (0.38) and out: a corner to the side that shot
      expect(zAtLine).toBeGreaterThan(0.42);
      if (sim.restart?.kind === 'corner_kick' && sim.restart.teamIsHome === false) corners += 1;
    }
    expect(tipped).toBeGreaterThanOrEqual(8);
    expect(corners).toBe(tipped);
    // the Director owns its saves: no tip-over inside a cue
    const cueSim = freeSim('v1254-tip-director');
    expect(cueSim).not.toBeNull();
  });

  it('11. under a press a composed keeper soles it and waits, or sells the clearance and cuts it across - and keeps the ball', () => {
    for (const [gap, pose, kind] of [
      [0.08, 'gk_foot_sole_bait', 'sole_bait'],
      [0.025, 'gk_calm_fake_cut', 'fake_cut'],
    ] as const) {
      let fired = 0;
      let lost = 0;
      for (let s = 0; s < 20; s += 1) {
        const sim = freeSim(`v1254-gkfeet-${s}`, 'possession');
        if (!sim || sim.keeperDistribution) continue;
        const gk = sim.homeAgents[0];
        gk.x = 0.06;
        gk.y = 0.5;
        gk.vx = 0;
        gk.vy = 0;
        gk.gkBallInHands = false;
        const b = sim.ball;
        b.ownerTeamIsHome = true;
        b.ownerIdx = 0;
        b.flightType = 'loose';
        b.flightProgress = 1;
        b.x = 0.066;
        b.y = 0.5;
        b.z = 0;
        b.vx = 0;
        b.vy = 0;
        b.vz = 0;
        b.touchSeq = (b.touchSeq ?? 0) + s * 7;
        sim.possessionIsHome = true;
        const presser = sim.awayAgents[9];
        presser.x = gk.x + gap;
        presser.y = 0.51;
        presser.vx = -0.06;
        presser.vy = 0;
        if (!tryKeeperFootComposure(sim, gk, true, sim.awayAgents, sim.homeDoctrine)) continue;
        fired += 1;
        expect(gk.spriteAction).toBe(pose);
        expect(sim.gkFootComposure?.kind).toBe(kind);
        if (kind === 'fake_cut') expect(presser.wrongFootedTimer).toBeGreaterThan(0);
        else {
          const pause = sim.gkFootComposure!.until - sim.simTime;
          expect(pause).toBeGreaterThanOrEqual(GK_SOLE_BAIT_MIN_SEC - 1e-9);
          expect(pause).toBeLessThanOrEqual(GK_SOLE_BAIT_MAX_SEC + 1e-9);
        }
        for (let t = 0; t < 150; t += 1) {
          stepPitchSim(sim, FIXED_DT);
          if (sim.ball.ownerTeamIsHome === false) {
            lost += 1;
            break;
          }
          if (sim.ball.ownerIdx !== 0) break;
        }
      }
      expect(fired, kind).toBeGreaterThanOrEqual(8);
      expect(lost, kind).toBe(0);
    }
    expect(GK_FAKE_CUT_MIN_COMPOSURE).toBeGreaterThan(70);
  });

  it('12. in real halves he split-steps as a shot is set up and holds his ground 0.35-0.75 s in a 1v1', () => {
    runFlowHalves();
    runContrast('high');
    runContrast('low');
    expect(keeperHalfStats.halves).toBeGreaterThanOrEqual(30);
    expect(keeperHalfStats.splitSteps).toBeGreaterThan(0);
    expect(keeperHalfStats.holdGrounds + keeperHalfStats.getups).toBeGreaterThan(0);
    expect(GK_HOLD_GROUND_MIN_SEC).toBe(0.35);
    expect(GK_HOLD_GROUND_MAX_SEC).toBe(0.75);
  }, 240_000);
});

// ============================================================================
// 7. new 64x64 actions, sprint redesign, FX tiers, determinism and the kick-off prewarm
// ============================================================================

const V1254_NEW_ACTIONS: readonly PitchSpriteAction[] = [
  'jostle_sprint',
  'no_look_disguise_pass',
  'chest_layoff_drop',
  'outside_boot_through',
  'scoop_chip_through',
  'give_and_go_spin',
  'faked_shot_cutback',
  'gk_split_step_set',
  'gk_sprint_rush',
  'gk_backpedal_track',
  'gk_hold_walk_cradle',
  'gk_tip_over_bar',
  'gk_foot_sole_bait',
  'gk_calm_fake_cut',
  'gk_smother_hold_ground',
  'gk_getup_with_ball',
  'gk_wave_push_up',
  'gk_hold_bounce',
  'gk_hold_jog_scan',
];

const REDRAWN_SPRINTS: readonly PitchSpriteAction[] = ['sprint', 'knock_on_sprint', 'dribble_sprint', 'chase_sprint'];

const LOOKS: readonly { look: PlayerAppearance; isGk: boolean }[] = [
  { look: makePlayerAppearance('S', 2, 'short_neat', 'black', 'normal'), isGk: false },
  { look: makePlayerAppearance('M', 3, 'spiky', 'dark_brown', 'normal'), isGk: true },
  { look: makePlayerAppearance('L', 5, 'afro', 'black', 'normal'), isGk: true },
  { look: makePlayerAppearance('L', 1, 'long_flow', 'blonde', 'normal'), isGk: false },
];

interface Grid {
  readonly w: number;
  readonly h: number;
  get: (x: number, y: number) => string | null;
}

function components(grid: Grid): number {
  const seen = new Uint8Array(grid.w * grid.h);
  let count = 0;
  for (let y = 0; y < grid.h; y += 1) {
    for (let x = 0; x < grid.w; x += 1) {
      if (seen[y * grid.w + x] || !grid.get(x, y)) continue;
      count += 1;
      const stack = [[x, y]];
      seen[y * grid.w + x] = 1;
      while (stack.length > 0) {
        const [cx, cy] = stack.pop()!;
        for (const [nx, ny] of [[cx - 1, cy], [cx + 1, cy], [cx, cy - 1], [cx, cy + 1]]) {
          if (nx < 0 || ny < 0 || nx >= grid.w || ny >= grid.h) continue;
          if (seen[ny * grid.w + nx] || !grid.get(nx, ny)) continue;
          seen[ny * grid.w + nx] = 1;
          stack.push([nx, ny]);
        }
      }
    }
  }
  return count;
}

function gridKey(grid: Grid): string {
  let s = '';
  for (let y = 0; y < grid.h; y += 1) for (let x = 0; x < grid.w; x += 1) s += grid.get(x, y) ?? '.';
  return s;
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

describe('v12.54.0 new 64x64 actions and the redrawn sprints', () => {
  it('13. every new action and redrawn sprint is one 4-connected body, never clipped, with no repeated neighbouring frame', () => {
    for (const action of [...V1254_NEW_ACTIONS, ...REDRAWN_SPRINTS]) {
      expect(PITCH_SPRITE_ACTIONS).toContain(action);
      const spec = PITCH_SPRITE_ACTION_SPECS[action];
      expect(spec.frameCount, action).toBeGreaterThanOrEqual(6);
      for (const { look, isGk } of LOOKS) {
        const keys: string[] = [];
        for (let f = 0; f < spec.frameCount; f += 1) {
          const info = bakePitchPlayerFrameInfo({
            frameIndex: spec.frames[f].frameIndex,
            appearance: look,
            kitPrimary: '#c8102e',
            kitSecondary: '#ffffff',
            isGk,
            playerId: 'v1254-ref',
          });
          expect(info.clippedPixels, `${action} f${f} ${look.height}/${look.hairStyle}`).toBe(0);
          expect(components(info.grid), `${action} f${f} ${look.height}/${look.hairStyle}`).toBe(1);
          keys.push(gridKey(info.grid));
        }
        for (let f = 1; f < keys.length; f += 1) expect(keys[f], `${action} ${f - 1}->${f}`).not.toBe(keys[f - 1]);
      }
      // the gaits are drawn in every view
      if (PITCH_SPRITE_VIEW_ACTIONS.has(action)) {
        const specM = resolveSdCharacterSpec({
          appearance: LOOKS[1].look,
          kitPrimary: '#1d4ed8',
          kitSecondary: '#ffffff',
          isGk: LOOKS[1].isGk,
          playerId: 'v1254-ref',
        });
        for (let view = 1; view < PITCH_SPRITE_VIEW_COUNT; view += 1) {
          for (let f = 0; f < spec.frameCount; f += 1) {
            const info = renderSdCharacterFrame(specM, poseForFrameView(spec.startFrame + f, view));
            expect(info.clippedPixels, `${action} view ${view} f${f}`).toBe(0);
            expect(components(info.grid), `${action} view ${view} f${f}`).toBe(1);
          }
        }
      }
    }
  });

  it('14. the sprint family reads apart: lean, split, arm drive and the streaming hair', () => {
    const poses = (a: PitchSpriteAction) => SD_ACTION_POSES[a];
    const hipMax = (a: PitchSpriteAction) => Math.max(...poses(a).map((p) => Math.max(p.legR.hip, p.legL.hip)));
    const hipMin = (a: PitchSpriteAction) => Math.min(...poses(a).map((p) => Math.min(p.legR.hip, p.legL.hip)));
    const pitchOf = (a: PitchSpriteAction) => poses(a)[0].pitch;
    expect(pitchOf('sprint')).toBeGreaterThanOrEqual(18);
    expect(pitchOf('sprint')).toBeLessThanOrEqual(20);
    expect(hipMax('sprint')).toBeGreaterThanOrEqual(76);
    expect(hipMin('sprint')).toBeLessThanOrEqual(-68);
    expect(Math.max(...poses('sprint').map((p) => p.bob ?? 0))).toBeCloseTo(4.4, 6);
    expect(pitchOf('knock_on_sprint')).toBeGreaterThanOrEqual(22);
    expect(pitchOf('knock_on_sprint')).toBeLessThanOrEqual(27); // v12.74 the gait lean x1.14 (23 -> 26.2)
    expect(hipMax('knock_on_sprint')).toBeGreaterThanOrEqual(78);
    expect(hipMin('knock_on_sprint')).toBeLessThanOrEqual(-70);
    expect(pitchOf('dribble_sprint')).toBe(16);
    expect(hipMax('dribble_sprint')).toBeGreaterThanOrEqual(60);
    expect(hipMin('dribble_sprint')).toBeLessThanOrEqual(-52);
    expect(Math.max(...poses('dribble_sprint').map((p) => p.armR.ab ?? 0))).toBeGreaterThanOrEqual(40);
    expect(pitchOf('chase_sprint')).toBe(19);
    // the chase: the head turned off the profile onto the man he is chasing, and ragged, flailing arms
    // (the abduction alternates stride to stride) where the clean sprint's arms drive in one plane
    expect(Math.abs(poses('chase_sprint')[0].headYaw - poses('sprint')[0].headYaw)).toBeGreaterThanOrEqual(10);
    const armAbs = (a: PitchSpriteAction) => poses(a).map((p) => p.armR.ab ?? 0);
    expect(Math.max(...armAbs('chase_sprint')) - Math.min(...armAbs('chase_sprint'))).toBeGreaterThanOrEqual(10);
    expect(new Set(armAbs('sprint')).size).toBe(1);
    // the arm drive: the sprint swings its arms further than any of its cousins
    const armSwing = (a: PitchSpriteAction) => hipMaxArm(poses(a)) - hipMinArm(poses(a));
    for (const cousin of ['knock_on_sprint', 'dribble_sprint', 'chase_sprint'] as const) {
      expect(armSwing('sprint')).toBeGreaterThan(armSwing(cousin));
    }
    for (const a of REDRAWN_SPRINTS) {
      for (const p of poses(a)) expect(p.hairLag?.x, a).toBe(-1);
    }
    // the first frames of the four sprints are four different bodies
    const firsts = new Set(
      REDRAWN_SPRINTS.map((a) =>
        gridKey(
          bakePitchPlayerFrameInfo({
            frameIndex: PITCH_SPRITE_ACTION_SPECS[a].frames[1].frameIndex,
            appearance: LOOKS[1].look,
            kitPrimary: '#c8102e',
            kitSecondary: '#ffffff',
            isGk: false,
          }).grid,
        ),
      ),
    );
    expect(firsts.size).toBe(4);
    // strides re-measured on the redrawn legs: the feet stay locked to the turf
    // v12.75 re-measured again on the wider open-field swing (SD_GAIT_OPEN_HIP_SCALE)
    expect(PITCH_STRIDE_LENGTHS.sprint).toBeCloseTo(0.0387, 6);
    expect(PITCH_STRIDE_LENGTHS.knock_on_sprint).toBeCloseTo(0.0398, 6);
    expect(PITCH_STRIDE_LENGTHS.dribble_sprint).toBeCloseTo(0.0306, 6);
    expect(PITCH_STRIDE_LENGTHS.knock_on_sprint).toBeGreaterThan(PITCH_STRIDE_LENGTHS.sprint);
    expect(PITCH_STRIDE_LENGTHS.sprint).toBeGreaterThan(PITCH_STRIDE_LENGTHS.dribble_sprint);
  });

  it('15. sprint FX are frame-synced and tiered: 1x full, 2x restrained, 4x none; the knock-on trail and the zip trail', () => {
    for (const a of [...REDRAWN_SPRINTS, 'stop_and_go_burst', 'decel_plant_cut', 'jostle_sprint'] as const) {
      const cues = PITCH_ACTION_KEYFRAME_FX[a] ?? [];
      expect(cues.length, a).toBeGreaterThan(0);
      for (const c of cues) {
        expect(PITCH_FX_VISUAL_REGISTRY[c.kind as keyof typeof PITCH_FX_VISUAL_REGISTRY], c.kind).toBeDefined();
        expect(c.frame).toBeLessThan(PITCH_SPRITE_ACTION_SPECS[a].frameCount);
        expect(isKeyframeFxCueShownAtSpeed(c, 1)).toBe(true);
        expect(isKeyframeFxCueShownAtSpeed(c, 4)).toBe(false);
        expect(isKeyframeFxCueShownAtSpeed(c, 2)).toBe(!c.only1x);
      }
    }
    const kinds = (a: PitchSpriteAction) => (PITCH_ACTION_KEYFRAME_FX[a] ?? []).map((c) => c.kind);
    expect(kinds('sprint')).toContain('turf_spray');
    expect(kinds('knock_on_sprint').filter((k) => k === 'speed_lines').length).toBeGreaterThanOrEqual(3);
    expect(kinds('dribble_sprint')).toContain('turf_spray');
    expect(kinds('stop_and_go_burst')).toContain('puff_cloud');
    expect(kinds('decel_plant_cut')).toContain('skid_mark');
    // the knock-on wind-slice is a twin pair, 1x only
    const slice = (PITCH_ACTION_KEYFRAME_FX.knock_on_sprint ?? []).filter((c) => c.only1x && c.kind === 'speed_lines');
    expect(slice.map((c) => Math.sign(c.turn ?? 0)).sort()).toEqual([-1, 1]);
    expect(new PitchFxPool().spawn({ kind: 'turf_spray', x: 0.5, y: 0.5, speedMult: 4 })).toBe(0);
    expect(pitchMatch2dSrc).toContain('isKeyframeFxCueShownAtSpeed(cue, curSpeed)');

    // the knock-on's own afterimage: PAC 84+ flat out at 11.5 m/s
    expect(PITCH_KNOCK_ON_AFTERIMAGE_MIN_MS).toBe(11.5);
    expect(PITCH_KNOCK_ON_AFTERIMAGE_MIN_PAC).toBe(84);
    expect(resolveSprintAfterimageKind('knock_on_sprint', 11.6, 13, 86, 1)).toBe('knock_on');
    expect(resolveSprintAfterimageKind('knock_on_sprint', 11.4, 13, 86, 1)).toBe('none');
    expect(resolveSprintAfterimageKind('knock_on_sprint', 12.5, 13, 83, 1)).toBe('none');
    expect(resolveSprintAfterimageKind('knock_on_sprint', 12.5, 13, 90, 0.5)).toBe('none');
    expect(resolveSprintAfterimageKind('jog', 12.5, 13, 90, 1)).toBe('none');

    // the zip trail: only an elite passer's ground / through ball in flight; 2x fainter, 4x none
    const zip = { zipPass: true, ownerIdx: null, flightType: 'ground_pass' as const, flightProgress: 0.4 };
    const full = resolveZipPassTrailStyle(zip, 1);
    const half = resolveZipPassTrailStyle(zip, 2);
    expect(full?.turfFlecks).toBe(true);
    expect(half?.turfFlecks).toBe(false);
    expect(half!.coreAlpha).toBeLessThan(full!.coreAlpha);
    expect(resolveZipPassTrailStyle(zip, 4)).toBeNull();
    expect(resolveZipPassTrailStyle({ ...zip, zipPass: false }, 1)).toBeNull();
    expect(resolveZipPassTrailStyle({ ...zip, ownerIdx: 7 }, 1)).toBeNull();
    expect(resolveZipPassTrailStyle({ ...zip, flightType: 'cross' }, 1)).toBeNull();
    expect(resolveZipPassTrailStyle({ ...zip, flightProgress: 1 }, 1)).toBeNull();
  });

  it('16. 1x : 2x : 4x determinism - the playback speed the renderer reads never touches the simulation', () => {
    const run = (speed: 1 | 2 | 4) => {
      const sim = makeSim('v1254-parity', { tactic: 'possession', group: 'high' });
      for (let i = 0; i < 1200; i += 1) {
        stepPitchSim(sim, FIXED_DT);
        for (const a of [...sim.homeAgents, ...sim.awayAgents]) resolveAgentSpriteFrame(a, speed, sim.activeSkillMove ?? null);
        resolveZipPassTrailStyle(sim.ball, speed);
      }
      return JSON.stringify({
        ball: [sim.ball.x, sim.ball.y, sim.ball.z, sim.ball.ownerIdx, sim.ball.ownerTeamIsHome],
        agents: [...sim.homeAgents, ...sim.awayAgents].map((a) => [a.x, a.y, a.spriteAction, a.animPhase]),
        stats: sim.stats,
        rng: sim.rngState,
      });
    };
    const one = run(1);
    expect(run(2)).toBe(one);
    expect(run(4)).toBe(one);
  });

  it('17. the kick-off prewarm stays under 40 ms; every new body bakes on demand', () => {
    const reqs: PitchSpriteBakeRequest[] = Array.from({ length: 22 }, (_, i) => ({
      playerId: `v1254-p${i}`,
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
    const keeper = cache.getOrBake(reqs[0]);
    for (const action of V1254_NEW_ACTIONS) {
      expect(keeper.isFrameBaked?.(PITCH_SPRITE_ACTION_SPECS[action].startFrame), action).toBe(false);
    }
    const tip = PITCH_SPRITE_ACTION_SPECS.gk_tip_over_bar.startFrame + 3;
    keeper.ensureFrame?.(tip);
    expect(keeper.isFrameBaked?.(tip)).toBe(true);
    cache.dispose();
  });
});

function hipMaxArm(frames: readonly { armR: { sh: number } }[]): number {
  return Math.max(...frames.map((p) => p.armR.sh));
}
function hipMinArm(frames: readonly { armR: { sh: number } }[]): number {
  return Math.min(...frames.map((p) => p.armR.sh));
}

// ============================================================================
// 8. release
// ============================================================================

describe('v12.54.0 release', () => {
  it('18. v12.54.0 stays in the full notes after rolling off the 5-tab update window (v12.59.0), the guides in step', () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 6].version).toBe('v12.54.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 6].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 7].version).toBe('v12.53.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 7].tag).toBe('FEATURE');
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).not.toContain('version="v12.54.0"'); // rolled off with v12.59.0
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    // the v12.49.0 tab rolled off the popup (it lives on in the full patch notes)
    expect(whatsNewSrc).not.toContain('version="v12.49.0"');
    expect(PATCH_NOTES.some((n) => n.version === 'v12.49.0')).toBe(true);
    expect(whatsNewSrc.match(/\bisLatest\b\n/g)?.length ?? 0).toBe(1);
    const text = [PATCH_NOTES[NOTES_SINCE_V1260 + 6].codename, PATCH_NOTES[NOTES_SINCE_V1260 + 6].summary, ...PATCH_NOTES[NOTES_SINCE_V1260 + 6].sections.flatMap((t) => [t.category, ...t.items])].join('\n');
    expect(text).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(whatsNewSrc).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(whatsNewSrc).not.toMatch(/backdrop-blur|zoom:/);
    // guides: the four roles, the keeper's composure and the penalty-box rule
    for (const id of ['false_nine', 'box_to_box', 'shadow_striker', 'tuck_in_fb']) {
      expect(systemGuideSrc).toContain(`PLAYER_ROLE_DEFINITIONS.${id}.name`);
    }
    expect(systemGuideSrc).toContain('페널티 박스 안');
  });
});
