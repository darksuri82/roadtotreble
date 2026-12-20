import { describe, expect, it } from 'vitest';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT } from '../components/common/WhatsNewModal';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import systemGuideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import tutorialSrc from '../components/guide/SoloVisualTutorialModal.tsx?raw';
import pitchMatch2dSrc from '../components/league/PitchMatch2D.tsx?raw';
import { FORMATIONS } from '../data/formations';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { calculateChemistry } from '../engine/chemistryEngine';
import { ALL_PLAYERS, buildAiClubRoster, LEAGUES } from '../engine/dataLoader';
import type { PixelGrid } from '../engine/clubhouseCharacterSprites';
import {
  GK_CALM_EXTRA_LOOK_SEC,
  GK_FAST_EXTRA_LOOK_SEC,
  GK_HOLD_SETTLE_MAX_SEC,
  GK_HOLD_BOUNCE_FROM_SEC,
  GK_WAVE_PUSH_UP_AT_SEC,
  resolveKeeperReleaseNeedScale,
  resolveKeeperReleaseReadSkill,
  resolveKeeperSideVolleyShare,
} from '../engine/pitchGoalkeeperEngine';
import {
  OFFSIDE_POSITION_TOLERANCE,
  isScriptedDirectorActive,
  resolveOffsideLineSource,
} from '../engine/pitchOffsideEngine';
import {
  PITCH_FX_4X_LIGHT_KINDS,
  PITCH_FX_4X_LIGHT_SIZE,
  PITCH_KEEPER_HANDS_HOLD_ACTIONS,
  PITCH_SPRITE_ACTION_SPECS,
  PITCH_SPRITE_ON_DEMAND_ACTIONS,
  PitchFxPool,
  bakePitchPlayerFrameGrid,
  hashPixelGrid,
} from '../engine/pitchPixelSprites';
import {
  GOAL_KICK_BACKSTEP_M,
  GOAL_KICK_BACKSTEP_SIDE_M,
  GOAL_KICK_SPOT_MAX_OFF_Y,
  GOAL_KICK_SPOT_MIN_OFF_Y,
  isFormationGatedRestart,
  isSetPieceFormationHolding,
  resolveFormationLeadSec,
  resolveGoalKickRunUpMark,
} from '../engine/pitchRestartEngine';
import {
  LIVE_FOUL_LUNGE_MAX_SEC,
  LIVE_SIM_SECONDS_PER_MATCH_MINUTE,
  SIM_SECONDS_PER_MATCH_MINUTE,
  commitLiveFoul,
  createPitchSimState,
  FIXED_DT,
  resolveKeepInWillingness,
  resolveLiveFoulProximity,
  resolveSimSecondsPerMinute,
  stepPendingLiveFoul,
  stepPitchSim,
} from '../engine/pitchSimEngine';
import type { PitchPendingLiveFoul, PitchSimState, PitchSpriteAction, PlayerAgentState } from '../engine/pitchSimTypes';
import { PITCH_SPRITE_ACTIONS } from '../engine/pitchSimTypes';
import {
  FOUL_CONTACT_REACH_M,
  GK_HELD_BALL_Z,
  GK_HOLD_BOUNCE_CYCLE_SEC,
  isKeeperHeldBounceCycleDone,
  KEEPER_CATCH_CONTACT_TIMER,
  resolveKeeperHeldBounceZ,
  SLIDE_GLIDE_DECAY,
  resolveFoulContactReachM,
  resolveShotStyleWillingness,
  resolveSlideGlideM,
} from '../engine/pitchSkillBallPhysics';
import {
  FAR_POST_CROSS_DEPTH,
  FAR_POST_CROSS_Y,
  RECOVERY_RUN_FULL_GAP,
  RECOVERY_RUN_MIN_BACK,
  resolveFarPostCrossArc,
  resolveFarPostCrossSpot,
  resolveKeepInChaseSpot,
  resolveRecoveryRunEffort,
  resolveRecoveryRunShare,
} from '../engine/pitchTacticalAiEngine';
import {
  FIRST_TIME_HEADER_FROM_Z,
  FIRST_TIME_HEADER_FULL_Z,
  resolveFirstTimeHeadShare,
  resolveFirstTimeVolleyWillingness,
} from '../engine/pitchTeamplayCombo';
import { makePlayerAppearance } from '../types/appearance';
import type { Player } from '../types/player';
import type { TacticId } from '../types/league';
import { NOTES_SINCE_V1260, RELEASE_DEFAULT_TAB_STATE, RELEASE_LATEST, RELEASE_RANGE, RELEASE_TAB_IDS_QUOTED, isInReleaseWindow } from './releaseWindow';

// ============================================================================
// helpers
// ============================================================================

function squadFor(minOvr: number, offset: number): Player[] {
  const used = new Set<string>();
  return FORMATIONS['4-3-3'].slots.map((slot, idx) => {
    const pool = ALL_PLAYERS.filter((p) => p.ovr >= minOvr && p.ovr < minOvr + 14).slice(offset * 13);
    const pick =
      pool.find((p) => !used.has(p.id) && p.mainPositions?.[0] === slot.subPosition) ??
      pool.find((p) => !used.has(p.id) && p.position === slot.position) ??
      ALL_PLAYERS[idx];
    used.add(pick.id);
    return pick;
  });
}

/** A live-resolved half (the single-player broadcast) between a real squad and a real club. */
function makeLiveHalf(m: number, tactic: TacticId): PitchSimState {
  const league = LEAGUES[m % 5];
  const squad = squadFor(78, m % 3);
  const opp = league.clubs[(m * 7 + 3) % league.clubs.length];
  const oppStarters = buildAiClubRoster(opp, league.id).slice(0, 11);
  const oppTactic = opp.defaultTactic ?? 'balanced';
  return createPitchSimState({
    seed: `v1258-${m}-live`,
    homeTeamId: 'user',
    awayTeamId: opp.id,
    home: { formation: '4-3-3', tactic, starters: squad, chemistry: calculateChemistry('4-3-3', squad, tactic, null), managerTraitId: null, managerOvr: 84 },
    away: {
      formation: '4-3-3',
      tactic: oppTactic,
      starters: oppStarters,
      chemistry: calculateChemistry('4-3-3', oppStarters, oppTactic, null),
      managerTraitId: null,
      managerOvr: 82,
    },
    startMinute: 0,
    endMinute: 45,
    half: 1,
    targetHomePossession: 52,
    homeShotsTarget: 6,
    awayShotsTarget: 5,
    homeShotsOnTargetTarget: 3,
    awayShotsOnTargetTarget: 2,
    homeXgTarget: 0.8,
    awayXgTarget: 0.6,
    homeGoalsSoFar: 0,
    awayGoalsSoFar: 0,
    liveResolve: true,
    events: [],
    preHandledKeys: [],
  } as never);
}

function agentWith(attrs: Partial<PlayerAgentState['profile']['attrs']>, extra: Record<string, unknown> = {}): PlayerAgentState {
  return {
    x: 0.5,
    y: 0.5,
    vx: 0,
    vy: 0,
    isHome: true,
    slotIndex: 5,
    staminaPct: 90,
    sentOff: false,
    profile: {
      position: 'DF',
      pressEagerness: 0.5,
      attrs: { pac: 70, sho: 60, pas: 70, dri: 65, def: 70, phy: 70, iq: 70, aer: 62, cro: 66, ...attrs },
      playstyles: [],
    },
    ...extra,
  } as unknown as PlayerAgentState;
}

const TIERS = ['S', 'M', 'L'] as const;

function bakeFrame(frameIndex: number, tier: (typeof TIERS)[number], hair: Parameters<typeof makePlayerAppearance>[2], isGk: boolean): PixelGrid {
  return bakePitchPlayerFrameGrid({
    frameIndex,
    appearance: makePlayerAppearance(tier, 3, hair, 'dark_brown', 'normal'),
    kitPrimary: '#2563eb',
    kitSecondary: '#f8fafc',
    isGk,
  });
}

/** 4-connected opaque components */
function countBlobs4(grid: PixelGrid): number {
  const seen = new Uint8Array(grid.w * grid.h);
  let blobs = 0;
  for (let y = 0; y < grid.h; y += 1) {
    for (let x = 0; x < grid.w; x += 1) {
      if (seen[y * grid.w + x] || !grid.get(x, y)) continue;
      blobs += 1;
      const stack = [x, y];
      seen[y * grid.w + x] = 1;
      while (stack.length > 0) {
        const cy = stack.pop()!;
        const cx = stack.pop()!;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= grid.w || ny >= grid.h) continue;
          if (seen[ny * grid.w + nx] || !grid.get(nx, ny)) continue;
          seen[ny * grid.w + nx] = 1;
          stack.push(nx, ny);
        }
      }
    }
  }
  return blobs;
}

const FOULER_POSES = new Set<string>(['foul_late_challenge', 'duel_clash', 'foul_shirt_pull', 'foul_shove', 'slide_tackle', 'volley_kick', 'jockey_defend', 'wall_jump_block']);

interface PlayedHalf {
  sim: PitchSimState;
  /** for every man newly put down by a foul: the gap to the nearest opponent in a fouling pose (m) */
  foulGaps: number[];
  diveCatchPoses: number;
  blockLungePoses: number;
}

function playHalf(sim: PitchSimState): PlayedHalf {
  const foulGaps: number[] = [];
  const down = new Set<string>();
  const posed = new Set<string>();
  let diveCatchPoses = 0;
  let blockLungePoses = 0;
  for (let i = 0; i < 60 * 300 && !sim.completed; i += 1) {
    stepPitchSim(sim, FIXED_DT);
    for (const team of [sim.homeAgents, sim.awayAgents]) {
      for (const a of team) {
        const key = `${a.isHome ? 'h' : 'a'}${a.slotIndex}`;
        const isDown = (a.foulDownTimer ?? 0) > 0;
        if (isDown && !down.has(key)) {
          let best = 99;
          for (const o of a.isHome ? sim.awayAgents : sim.homeAgents) {
            if (!FOULER_POSES.has(o.spriteAction)) continue;
            best = Math.min(best, Math.hypot((o.x - a.x) * 105, (o.y - a.y) * 68));
          }
          if (best < 99) foulGaps.push(best);
        }
        if (isDown) down.add(key);
        else down.delete(key);
        const pose = `${key}:${a.spriteAction}`;
        if (a.spriteAction === 'gk_dive_catch' || a.spriteAction === 'block_lunge') {
          if (!posed.has(pose)) {
            if (a.spriteAction === 'gk_dive_catch') diveCatchPoses += 1;
            else blockLungePoses += 1;
          }
          posed.add(pose);
        } else {
          posed.delete(`${key}:gk_dive_catch`);
          posed.delete(`${key}:block_lunge`);
        }
      }
    }
  }
  return { sim, foulGaps, diveCatchPoses, blockLungePoses };
}

/** A still midfield moment: the home no. 9 on the ball in the middle, nothing else going on. */
function stillMoment(): PitchSimState {
  const sim = makeLiveHalf(4, 'balanced');
  sim.kickoffPending = null;
  sim.director = null;
  sim.restart = null;
  sim.freeKickCooldown = 0;
  sim.pendingLiveFoul = null;
  const victim = sim.homeAgents[9];
  victim.x = 0.5;
  victim.y = 0.5;
  victim.vx = 0;
  victim.vy = 0;
  sim.ball.ownerTeamIsHome = true;
  sim.ball.ownerIdx = 9;
  sim.ball.x = 0.5;
  sim.ball.y = 0.5;
  return sim;
}

function tacticalFoul(style: PitchPendingLiveFoul['style']): PitchPendingLiveFoul {
  return {
    foulerIsHome: false,
    foulerIdx: 6,
    victimIdx: 9,
    style,
    source: 'tactical',
    timer: 0,
    fromBehind: 1,
    defenderBeaten: true,
    victimPaceMs: 5,
  };
}

// ============================================================================
// 1. Goalkeeper: the goal kick and the release
// ============================================================================

describe('v12.58.0 the goalkeeper: a set goal kick and a read release', () => {
  it('1. the goal kick is set in the goal area on the side it is meant for, and he steps back off it on the line of the kick', () => {
    // inside the goal area (5.5 m deep, 9.16 m either side of centre -> 0.1347 of the width)
    expect(GOAL_KICK_SPOT_MIN_OFF_Y).toBeGreaterThan(0);
    expect(GOAL_KICK_SPOT_MAX_OFF_Y).toBeLessThan(0.1347);
    expect(GOAL_KICK_SPOT_MAX_OFF_Y).toBeGreaterThan(GOAL_KICK_SPOT_MIN_OFF_Y);
    for (const mode of ['short_buildup', 'medium_wide_clip', 'long_kick'] as const) {
      for (const teamIsHome of [true, false]) {
        const spotX = teamIsHome ? 0.05 : 0.95;
        const spotY = 0.42;
        // aimed up the pitch and a little to the near flank
        const ux = teamIsHome ? 0.92 : -0.92;
        const uy = -0.39;
        const mark = resolveGoalKickRunUpMark({ spotX, spotY, goalKickMode: mode, teamIsHome }, ux, uy);
        const dxM = (mark.x - spotX) * 105;
        const dyM = (mark.y - spotY) * 68;
        // behind the ball on the line of the kick ...
        expect(dxM * ux + dyM * uy).toBeLessThan(0);
        // ... as far off as the kick needs (a short pass a couple of steps, a long kick a real run-up)
        expect(Math.hypot(dxM, dyM)).toBeCloseTo(Math.hypot(GOAL_KICK_BACKSTEP_M[mode], GOAL_KICK_BACKSTEP_SIDE_M[mode]), 1);
      }
    }
    expect(GOAL_KICK_BACKSTEP_M.long_kick).toBeGreaterThan(GOAL_KICK_BACKSTEP_M.short_buildup);
  });

  it('2. the release is read on curves of his kicking, IQ and composure: a better keeper needs less of a lane, the side volley grows with kicking', () => {
    const gk = (kic: number, iq: number) =>
      ({
        staminaPct: 90,
        profile: { footballIq: iq, composure: iq, attrs: { pac: 50, sho: 30, pas: 60, dri: 40, def: 40, phy: 70, iq, gk: { kic, div: 80, han: 80, ref: 80, pos: 80 } }, playstyles: [] },
      }) as unknown as PlayerAgentState;
    const raw = gk(55, 55);
    const elite = gk(90, 90);
    expect(resolveKeeperReleaseReadSkill(elite)).toBeGreaterThan(resolveKeeperReleaseReadSkill(raw));
    expect(resolveKeeperReleaseNeedScale(raw)).toBeLessThanOrEqual(1.3 + 1e-9);
    expect(resolveKeeperReleaseNeedScale(elite)).toBeGreaterThanOrEqual(0.7 - 1e-9);
    expect(resolveKeeperReleaseNeedScale(elite)).toBeLessThan(resolveKeeperReleaseNeedScale(raw));
    // no line: every point of kicking adds a little
    let last = 0;
    for (let kic = 40; kic <= 99; kic += 1) {
      const s = resolveKeeperSideVolleyShare(kic);
      expect(s).toBeGreaterThanOrEqual(last);
      expect(s).toBeGreaterThan(0);
      expect(s).toBeLessThan(0.9);
      last = s;
    }
    expect(resolveKeeperSideVolleyShare(71) - resolveKeeperSideVolleyShare(69)).toBeLessThan(0.2);
    // nothing on: a calm side waits longer than a side on the counter
    expect(GK_CALM_EXTRA_LOOK_SEC).toBeGreaterThan(GK_FAST_EXTRA_LOOK_SEC);
  });

  it('17. before he walks it out he settles: the bounce ends only with the ball back in his hands, inside a short window', () => {
    // the strip timer runs at 1.4 a second: one bounce is one 8-frame cycle at 11 Hz
    const cycleTimer = 1.4 * GK_HOLD_BOUNCE_CYCLE_SEC;
    expect(isKeeperHeldBounceCycleDone(cycleTimer * 0.98, 1)).toBe(false);
    expect(isKeeperHeldBounceCycleDone(cycleTimer * 1.01, 1)).toBe(true);
    expect(isKeeperHeldBounceCycleDone(cycleTimer * 1.5, 2)).toBe(false);
    expect(isKeeperHeldBounceCycleDone(cycleTimer * 2.01, 2)).toBe(true);
    // at the end of a cycle the ball is in his hands, at the middle it is on the turf
    expect(resolveKeeperHeldBounceZ(cycleTimer * 1.01)).toBeGreaterThan(GK_HELD_BALL_Z - 0.02);
    expect(resolveKeeperHeldBounceZ(cycleTimer * 0.5)).toBeLessThan(0.01);
    // the bounce and the wave come early in the hold, and the window closes well inside the six seconds
    expect(GK_HOLD_SETTLE_MAX_SEC).toBeGreaterThan(Math.max(GK_HOLD_BOUNCE_FROM_SEC, GK_WAVE_PUSH_UP_AT_SEC));
    expect(GK_HOLD_SETTLE_MAX_SEC + 2 * GK_HOLD_BOUNCE_CYCLE_SEC).toBeLessThan(6);
  });
});

// ============================================================================
// 2. Set pieces
// ============================================================================

describe('v12.58.0 set pieces wait for the shape', () => {
  it('3. a full corner and a free kick into the box wait for their men; a quick one, a short corner routine and a build-up free kick do not', () => {
    expect(isFormationGatedRestart({ kind: 'corner_kick', quick: false, cornerRoutine: 'near_post_flick' } as never)).toBe(true);
    expect(isFormationGatedRestart({ kind: 'corner_kick', quick: false, cornerRoutine: 'quick_corner_surprise' } as never)).toBe(false);
    expect(isFormationGatedRestart({ kind: 'corner_kick', quick: true } as never)).toBe(false);
    expect(isFormationGatedRestart({ kind: 'free_kick', quick: false, fkTier: 'cross' } as never)).toBe(true);
    expect(isFormationGatedRestart({ kind: 'free_kick', quick: false, fkTier: 'direct' } as never)).toBe(true);
    expect(isFormationGatedRestart({ kind: 'free_kick', quick: false, fkTier: 'buildup' } as never)).toBe(false);
    expect(isFormationGatedRestart({ kind: 'throw_in', quick: false } as never)).toBe(false);
    expect(resolveFormationLeadSec({ kind: 'corner_kick' })).toBeGreaterThan(0);
    expect(resolveFormationLeadSec({ kind: 'free_kick' })).toBeGreaterThan(0);
    expect(isSetPieceFormationHolding(null)).toBe(false);
    expect(isSetPieceFormationHolding({ phase: 'ready', formationPassed: false, formationWaitSec: 0.4 } as never)).toBe(true);
    expect(isSetPieceFormationHolding({ phase: 'ready', formationPassed: true, formationWaitSec: 0.4 } as never)).toBe(false);
  });
});

// ============================================================================
// 3. Offside (Law 11)
// ============================================================================

describe('v12.58.0 offside: what is drawn is what is judged', () => {
  it('4. the tolerance is one turf pixel, the line names what set it, and only a scripted route is exempt', () => {
    expect(OFFSIDE_POSITION_TOLERANCE).toBeCloseTo(1 / 1500, 12);
    // home attacks toward x = 1: the line is the deeper of the second-last man and the ball, never short of halfway
    expect(resolveOffsideLineSource(0.8, 0.6, true)).toBe('defender');
    expect(resolveOffsideLineSource(0.7, 0.85, true)).toBe('ball');
    expect(resolveOffsideLineSource(0.4, 0.3, true)).toBe('halfway');
    expect(resolveOffsideLineSource(0.2, 0.4, false)).toBe('defender');
    expect(resolveOffsideLineSource(0.3, 0.15, false)).toBe('ball');
    expect(isScriptedDirectorActive({ director: null })).toBe(false);
    expect(isScriptedDirectorActive({ director: { live: true } as never })).toBe(false);
    expect(isScriptedDirectorActive({ director: { live: false } as never })).toBe(true);
    // the VAR picture draws from the judged snapshot's line source
    expect(pitchMatch2dSrc).toContain('lineSource');
  });
});

// ============================================================================
// 4. Fouls only on contact
// ============================================================================

describe('v12.58.0 a foul is a foul only on contact', () => {
  it('5. every kind of foul has a body reach of a step or a slide, and the urge to go in fades smoothly past it', () => {
    for (const [style, m] of Object.entries(FOUL_CONTACT_REACH_M)) {
      expect(m, style).toBeGreaterThan(0.8);
      expect(m, style).toBeLessThanOrEqual(1.8);
      expect(resolveFoulContactReachM(style as never)).toBe(m);
    }
    expect(resolveLiveFoulProximity(0.5, 1.25, 2.2)).toBe(1);
    expect(resolveLiveFoulProximity(1.25, 1.25, 2.2)).toBe(1);
    expect(resolveLiveFoulProximity(2.2, 1.25, 2.2)).toBe(0);
    expect(resolveLiveFoulProximity(5, 1.25, 2.2)).toBe(0);
    let last = 1;
    for (let g = 1.25; g <= 2.2; g += 0.05) {
      const p = resolveLiveFoulProximity(g, 1.25, 2.2);
      expect(p).toBeLessThanOrEqual(last + 1e-12);
      last = p;
    }
  });

  it('6. in reach the whistle goes at once; from metres off he lunges, and if he never gets to him there is no foul', () => {
    // in reach: a free kick now
    const near = stillMoment();
    const fouler = near.awayAgents[6];
    fouler.x = 0.5 - 0.8 / 105;
    fouler.y = 0.5;
    expect(commitLiveFoul(near, tacticalFoul('trip'))).toBe(true);
    expect(near.restart?.kind).toBe('free_kick');

    // five metres off and the man keeps away: the lunge runs out, no whistle
    const far = stillMoment();
    const f2 = far.awayAgents[6];
    f2.x = 0.5 - 5 / 105;
    f2.y = 0.5;
    expect(commitLiveFoul(far, tacticalFoul('trip'))).toBe(false);
    expect(far.restart).toBeNull();
    expect(far.pendingLiveFoul).not.toBeNull();
    const v2 = far.homeAgents[9];
    for (let t = 0; t < LIVE_FOUL_LUNGE_MAX_SEC + 0.2; t += FIXED_DT) {
      v2.x = f2.x + 5 / 105;
      v2.y = f2.y;
      far.ball.x = v2.x;
      stepPendingLiveFoul(far, FIXED_DT);
    }
    expect(far.pendingLiveFoul).toBeNull();
    expect(far.restart).toBeNull();
    expect(far.stats.liveFoulLungesMissed ?? 0).toBe(1);

    // two metres off and the man stands: the lunge gets there, and only then the whistle
    const lunge = stillMoment();
    const f3 = lunge.awayAgents[6];
    f3.x = 0.5 - 2 / 105;
    f3.y = 0.5;
    expect(commitLiveFoul(lunge, tacticalFoul('hold'))).toBe(false);
    let whistledGap = -1;
    for (let t = 0; t < LIVE_FOUL_LUNGE_MAX_SEC && !lunge.restart; t += FIXED_DT) {
      stepPendingLiveFoul(lunge, FIXED_DT);
      if (lunge.restart) whistledGap = Math.hypot((f3.x - 0.5) * 105, (f3.y - 0.5) * 68);
    }
    expect(lunge.restart?.kind).toBe('free_kick');
    expect(whistledGap).toBeGreaterThanOrEqual(0);
    expect(whistledGap).toBeLessThanOrEqual(FOUL_CONTACT_REACH_M.hold + 1e-6);

    // the ball moved on before he got there: the moment is gone
    const gone = stillMoment();
    gone.awayAgents[6].x = 0.5 - 4 / 105;
    gone.awayAgents[6].y = 0.5;
    commitLiveFoul(gone, tacticalFoul('trip'));
    gone.ball.ownerIdx = 7;
    stepPendingLiveFoul(gone, FIXED_DT);
    expect(gone.pendingLiveFoul).toBeNull();
    expect(gone.restart).toBeNull();
  });
});

// ============================================================================
// 5. Effort: the run back, the lost cause, the far post
// ============================================================================

describe('v12.58.0 effort on curves: the run back, the chase to the line, the far post', () => {
  it('7. the run back grows smoothly with how far the ball has got past him, more for a willing defender, none for the keeper', () => {
    const df = agentWith({ phy: 84, def: 82, pac: 78, iq: 80 });
    expect(resolveRecoveryRunShare(df, 0, 0.1)).toBe(0);
    expect(resolveRecoveryRunShare(df, 0.3, RECOVERY_RUN_MIN_BACK * 0.5)).toBe(0);
    let last = 0;
    for (let gap = 0; gap <= RECOVERY_RUN_FULL_GAP + 0.05; gap += 0.01) {
      const s = resolveRecoveryRunShare(df, gap, 0.1);
      expect(s).toBeGreaterThanOrEqual(last - 1e-12);
      expect(s).toBeLessThanOrEqual(1);
      last = s;
    }
    expect(last).toBeGreaterThan(0.5);
    // a tired, idle man runs back less; the keeper holds his line; a forward is not a defender
    const idle = agentWith({ phy: 58, def: 45, pac: 62, iq: 58 }, { staminaPct: 30 });
    expect(resolveRecoveryRunEffort(idle)).toBeLessThan(resolveRecoveryRunEffort(df));
    expect(resolveRecoveryRunEffort(idle)).toBeGreaterThanOrEqual(0.2);
    const gk = agentWith({}, { slotIndex: 0 });
    (gk.profile as { position: string }).position = 'GK';
    expect(resolveRecoveryRunShare(gk, 0.3, 0.1)).toBe(0);
    const fw = agentWith({ phy: 84, def: 82, pac: 78, iq: 80 });
    (fw.profile as { position: string }).position = 'FW';
    expect(resolveRecoveryRunShare(fw, 0.3, 0.1)).toBeLessThan(resolveRecoveryRunShare(df, 0.3, 0.1));
  });

  it('8. the lost cause: a slide that glides on and dies away, a chase to the line where the ball reaches it, the will on a curve', () => {
    expect(resolveSlideGlideM(6, 0)).toBe(0);
    let last = 0;
    for (let t = 0.05; t <= 2; t += 0.05) {
      const m = resolveSlideGlideM(6, t);
      expect(m).toBeGreaterThan(last);
      last = m;
    }
    expect(last).toBeLessThan(6 / SLIDE_GLIDE_DECAY + 1e-9);
    // a meet inside the pitch is kept; one beyond the line is pulled back onto the ball's path at the line
    const inside = { x: 0.6, y: 0.4 };
    expect(resolveKeepInChaseSpot({ x: 0.55, y: 0.45, vx: 0.05, vy: -0.05 }, inside)).toBe(inside);
    const ball = { x: 0.7, y: 0.9, vx: 0.02, vy: 0.2 };
    const spot = resolveKeepInChaseSpot(ball, { x: 0.72, y: 1.05 });
    expect(spot.y).toBeLessThan(1);
    expect(spot.y).toBeGreaterThan(0.97);
    // on the ball's own line, not at the meet's x
    expect(spot.x).toBeCloseTo(ball.x + (ball.vx * (spot.y - ball.y)) / ball.vy, 6);
    const fit = agentWith({ phy: 88, def: 80, pac: 86 });
    const spent = agentWith({ phy: 60, def: 50, pac: 60 }, { staminaPct: 35 });
    expect(resolveKeepInWillingness(fit)).toBeGreaterThan(resolveKeepInWillingness(spent));
    expect(resolveKeepInWillingness(spent)).toBeGreaterThan(0);
    expect(resolveKeepInWillingness(fit)).toBeLessThan(1);
  });

  it('9. the far-post cross: a free man on the far side pulls the ball over the near men, a defender on the spot takes it away, the arc rises', () => {
    // home attacks toward x = 1; the crosser is wide on the left (y < 0.5), so the far post is y > 0.5
    const carrier = agentWith({ cro: 84 }, { x: 0.86, y: 0.12 });
    const mate = agentWith({ aer: 84 }, { x: 0.88, y: 0.58 });
    const nobody = [agentWith({}, { x: 0.99, y: 0.5 })];
    const fp = resolveFarPostCrossSpot(true, carrier, mate, nobody);
    expect(fp.x).toBeCloseTo(FAR_POST_CROSS_DEPTH, 9);
    expect(fp.y).toBeCloseTo(0.5 + FAR_POST_CROSS_Y, 9);
    expect(fp.pull).toBeGreaterThan(0.5);
    const marked = [nobody[0], agentWith({}, { x: fp.x, y: fp.y + 0.005 })];
    expect(resolveFarPostCrossSpot(true, carrier, mate, marked).pull).toBeLessThan(fp.pull * 0.5);
    // a man on the near side, far off, gets nothing; a weak header gets less
    const nearMan = agentWith({ aer: 84 }, { x: 0.8, y: 0.3 });
    expect(resolveFarPostCrossSpot(true, carrier, nearMan, nobody).pull).toBe(0);
    const weak = agentWith({ aer: 50 }, { x: 0.88, y: 0.58 });
    expect(resolveFarPostCrossSpot(true, carrier, weak, nobody).pull).toBeLessThan(fp.pull);
    // mirrored for the away side
    const awayCarrier = agentWith({ cro: 84 }, { x: 0.14, y: 0.88 });
    const awayMate = agentWith({ aer: 84 }, { x: 0.12, y: 0.42 });
    const away = resolveFarPostCrossSpot(false, awayCarrier, awayMate, [agentWith({}, { x: 0.01, y: 0.5 })]);
    expect(away.x).toBeCloseTo(1 - FAR_POST_CROSS_DEPTH, 9);
    expect(away.y).toBeCloseTo(0.5 - FAR_POST_CROSS_Y, 9);
    // the arc: never lower than the cross's own, up toward 0.8 with the pull, capped
    for (const dist of [0.2, 0.35, 0.5]) {
      const base = resolveFarPostCrossArc(dist, 0);
      expect(resolveFarPostCrossArc(dist, 1)).toBeGreaterThanOrEqual(Math.max(base, 0.8) - 1e-9);
      expect(resolveFarPostCrossArc(dist, 0.5)).toBeGreaterThanOrEqual(base);
      expect(resolveFarPostCrossArc(dist, 1)).toBeLessThanOrEqual(0.95);
    }
  });

  it('10. the first-time header and volley are curves of height and finishing, and so is every shot style', () => {
    expect(resolveFirstTimeHeadShare(FIRST_TIME_HEADER_FROM_Z)).toBe(0);
    expect(resolveFirstTimeHeadShare(FIRST_TIME_HEADER_FULL_Z)).toBe(1);
    expect(resolveFirstTimeHeadShare((FIRST_TIME_HEADER_FROM_Z + FIRST_TIME_HEADER_FULL_Z) / 2)).toBeCloseTo(0.5, 9);
    expect(resolveFirstTimeVolleyWillingness(64)).toBeCloseTo(0.5, 9);
    expect(resolveFirstTimeVolleyWillingness(65) - resolveFirstTimeVolleyWillingness(63)).toBeLessThan(0.15);
    expect(resolveFirstTimeVolleyWillingness(80)).toBeGreaterThan(0.95);
    expect(resolveShotStyleWillingness(76, 80)).toBeCloseTo(0.5, 9);
    let last = 0;
    for (let a = 50; a <= 99; a += 1) {
      const w = resolveShotStyleWillingness(a, 80);
      expect(w).toBeGreaterThan(last);
      last = w;
    }
  });
});

// ============================================================================
// 6. Real halves: contact fouls, diving catches, blocks, the clock
// ============================================================================

describe('v12.58.0 real halves', () => {
  const halves = [0, 1, 2].map((m) => playHalf(makeLiveHalf(m, m === 1 ? 'gegenpressing' : 'balanced')));

  it('11. every man put down by a foul had a fouler on him (never a whistle from metres away)', () => {
    let fouls = 0;
    for (const { sim, foulGaps } of halves) {
      expect(sim.completed).toBe(true);
      fouls += foulGaps.length;
      for (const g of foulGaps) expect(g).toBeLessThanOrEqual(1.8);
    }
    expect(fouls).toBeGreaterThan(0);
  });

  it('12. keepers throw themselves to hold shots (the diving catch), outfielders throw a leg at them (the block)', () => {
    const dives = halves.reduce((a, h) => a + h.diveCatchPoses, 0);
    const caught = halves.reduce((a, h) => a + (h.sim.stats.gkDiveCatches ?? 0), 0);
    expect(dives).toBeGreaterThan(0);
    expect(caught).toBeGreaterThan(0);
    // the run back is on in real play
    expect(halves.every((h) => (h.sim.stats.recoveryRunTicks ?? 0) > 0)).toBe(true);
  });

  it('13. a live half runs a little longer per minute than before; the scripted (multiplayer) clock is untouched', () => {
    expect(LIVE_SIM_SECONDS_PER_MATCH_MINUTE).toBeGreaterThan(1.3);
    expect(LIVE_SIM_SECONDS_PER_MATCH_MINUTE).toBeLessThanOrEqual(1.6);
    expect(SIM_SECONDS_PER_MATCH_MINUTE).toBe(1.2);
    expect(resolveSimSecondsPerMinute({ liveResolve: true })).toBe(LIVE_SIM_SECONDS_PER_MATCH_MINUTE);
    expect(resolveSimSecondsPerMinute({ liveResolve: false })).toBe(SIM_SECONDS_PER_MATCH_MINUTE);
    for (const { sim } of halves) {
      expect(sim.simTime).toBeGreaterThanOrEqual(45 * LIVE_SIM_SECONDS_PER_MATCH_MINUTE * 0.95);
    }
  });
});

// ============================================================================
// 7. The new bodies and the 4x effects
// ============================================================================

describe('v12.58.0 the diving catch and the block lunge', () => {
  it('14. both bake clean at every height: one blob, nothing clipped, no repeated neighbour; drawn only when first used', () => {
    for (const action of ['gk_dive_catch', 'block_lunge'] as PitchSpriteAction[]) {
      const spec = PITCH_SPRITE_ACTION_SPECS[action];
      expect(spec.loop).toBe(false);
      expect(spec.frameCount).toBe(action === 'gk_dive_catch' ? 10 : 8);
      expect(PITCH_SPRITE_ON_DEMAND_ACTIONS).toContain(action);
      for (const tier of TIERS) {
        for (const hair of ['short_neat', 'ponytail'] as const) {
          const hashes: number[] = [];
          for (let i = 0; i < spec.frameCount; i += 1) {
            const g = bakeFrame(spec.startFrame + i, tier, hair, action === 'gk_dive_catch');
            expect(countBlobs4(g)).toBe(1);
            for (let x = 0; x < g.w; x += 1) expect(g.get(x, 0)).toBeFalsy();
            for (let y = 0; y < g.h; y += 1) {
              expect(g.get(0, y)).toBeFalsy();
              expect(g.get(g.w - 1, y)).toBeFalsy();
            }
            hashes.push(hashPixelGrid(g));
          }
          for (let i = 1; i < hashes.length; i += 1) expect(hashes[i]).not.toBe(hashes[i - 1]);
        }
      }
    }
    // the diving catch holds the ball in his gloves and wins it at the stretch
    expect(PITCH_KEEPER_HANDS_HOLD_ACTIONS.has('gk_dive_catch')).toBe(true);
    expect(KEEPER_CATCH_CONTACT_TIMER.gk_dive_catch ?? 0).toBeGreaterThan(0);
    expect(PITCH_SPRITE_ACTIONS.indexOf('block_lunge')).toBe(PITCH_SPRITE_ACTIONS.length - 95); // v12.85 appends the 52 motion-library bodies and the 18 small gestures after those; v12.76 appends the 12 duel / escape actions after those; v12.59 appends the 12 ball-mastery actions after it
  });

  it('15. 4x keeps a light touch: one strike arc, header shock or goal / save burst at a smaller size, nothing else', () => {
    expect([...PITCH_FX_4X_LIGHT_KINDS].sort()).toEqual(['header_shock', 'impact_flash', 'kick_arc', 'save_starburst']);
    expect(PITCH_FX_4X_LIGHT_SIZE).toBeLessThan(1);
    const pool = new PitchFxPool(64);
    expect(pool.spawn({ kind: 'kick_arc', x: 10, y: 10, speedMult: 4, count: 6 })).toBe(1);
    expect(pool.spawn({ kind: 'impact_flash', x: 10, y: 10, speedMult: 4 })).toBe(1);
    expect(pool.spawn({ kind: 'dust_burst', x: 10, y: 10, speedMult: 4 })).toBe(0);
    expect(pool.spawn({ kind: 'turf_spray', x: 10, y: 10, speedMult: 4 })).toBe(0);
    expect(pool.getActiveCount()).toBe(2);
    const full = new PitchFxPool(64);
    expect(full.spawn({ kind: 'kick_arc', x: 10, y: 10, speedMult: 1, count: 3 })).toBe(3);
  });
});

// ============================================================================
// Release
// ============================================================================

describe('v12.58.0 release', () => {
  it('16. ships as v12.58.0 with the update tab on top of the 5-tab window, the guides and the tutorial in step, no meta words', () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 2].version).toBe('v12.58.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 2].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 1].version).toBe('v12.59.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 3].version).toBe('v12.57.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 3].tag).toBe('FEATURE');
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    // its tab stays while it is in the 5-update window and rolls off after (the note itself stays)
    expect(whatsNewSrc.includes('version="v12.58.0"')).toBe(isInReleaseWindow('v12.58.0'));
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc).not.toContain('version="v12.53.0"');
    expect(PATCH_NOTES.some((n) => n.version === 'v12.53.0')).toBe(true);
    expect(whatsNewSrc.match(/\bisLatest\b\n/g)?.length ?? 0).toBe(1);
    const note = [PATCH_NOTES[NOTES_SINCE_V1260 + 2].codename, PATCH_NOTES[NOTES_SINCE_V1260 + 2].summary, ...PATCH_NOTES[NOTES_SINCE_V1260 + 2].sections.flatMap((t) => [t.category, ...t.items])].join('\n');
    expect(note).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(whatsNewSrc).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(note).toContain('몸이 닿는 거리');
    expect(note).toContain('다이빙 캐치');
    expect(systemGuideSrc).toContain('(v12.58)');
    expect(systemGuideSrc).toContain('전 140종 <code className="text-emerald-300">1076</code>프레임'); // v12.76: 140 actions / 1076 frames
    const card = tutorialSrc.slice(tutorialSrc.indexOf('v12.58.0: 몸을 던지는 선수들'), tutorialSrc.indexOf('v12.57.0: 경기 사운드'));
    expect(card.length).toBeGreaterThan(400);
    expect(card).not.toMatch(/\bAI\b|봇|컴퓨터/);
    for (const src of [whatsNewSrc, tutorialSrc]) {
      expect(src).not.toMatch(/backdrop-blur/);
      expect(src).not.toMatch(/\bzoom:/);
    }
  });
});
