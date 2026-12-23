import { describe, expect, it } from 'vitest';
import pitchMatch2dSrc from '../components/league/PitchMatch2D.tsx?raw';
import liveMatchBroadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import patchNotesSrc from '../data/patchNotes.ts?raw';
import ballPhysicsSrc from '../engine/pitchSkillBallPhysics.ts?raw';
import goalkeeperSrc from '../engine/pitchGoalkeeperEngine.ts?raw';
import tacticalAiSrc from '../engine/pitchTacticalAiEngine.ts?raw';
import pitchSimEngineSrc from '../engine/pitchSimEngine.ts?raw';
import pitchPixelSpritesSrc from '../engine/pitchPixelSprites.ts?raw';
import { WHATS_NEW_MAX_UPDATES } from '../components/common/WhatsNewModal';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { FORMATIONS } from '../data/formations';
import { calculateChemistry } from '../engine/chemistryEngine';
import { ALL_PLAYERS } from '../engine/dataLoader';
import type { PixelGrid } from '../engine/clubhouseCharacterSprites';
import {
  GK_LOOSE_CLAIM_MAX_Z,
  GK_LOOSE_CLAIM_REACH,
  GK_LOOSE_CLEAR_OPP_DIST,
} from '../engine/pitchGoalkeeperEngine';
import {
  bakePitchPlayerFrameGrid,
  computePixelGridBounds,
  hashPixelGrid,
  PITCH_ACTION_KEYFRAME_FX,
  PITCH_FX_2X_CRITICAL_KINDS,
  PITCH_FX_VISUAL_REGISTRY,
  PITCH_SKILL_BODY_ACTIONS,
  PITCH_SPRITE_ACTION_SPECS,
  PITCH_SPRITE_ESSENTIAL_ACTIONS,
  PITCH_SPRITE_FRAME_COUNT,
  PITCH_SPRITE_MAX_HZ_2X,
  PITCH_SPRITE_MAX_HZ_NORMAL,
  PITCH_SPRITE_ON_DEMAND_ACTIONS,
  PITCH_STRIKE_HITSTOP_SEC,
  PITCH_V1245_PACE_GAITS,
  PitchSpriteSheetCache,
  isDistanceSyncedLocomotion,
} from '../engine/pitchPixelSprites';
import type { PitchSpriteBakeRequest, PitchSpriteStripCanvas } from '../engine/pitchPixelSprites';
import { SD_SPRITE_CELL, SD_SPRITE_FOOT_Y } from '../engine/pitchSdSpriteRig';
import { createPitchSimState, FIXED_DT, indexMatchEventsWithStableKeys, stepPitchSim } from '../engine/pitchSimEngine';
import {
  cosmeticRoll,
  isClumsyTechnician,
  isEligibleForSkillMove,
  isEliteTechnician,
  isLooseBall,
  LOOSE_BALL_COLLECT_MAX_Z,
  PASSIVE_BODY_CONTACT_MAX_Z,
  PASSIVE_BODY_CONTACT_RADIUS,
  predictLooseBallMeetPoint,
  resolveLooseTrapPose,
  resolvePassiveBodyBallCollision,
  resolvePassKickPose,
  resolveReceptionTouchPlan,
  resolveSpecialStrikePose,
  SKILL_MOVE_CATALOG,
  stepActiveSkillMove,
  SUBSTEP_DT,
  WRONG_FOOTED_TIMER_SEC,
} from '../engine/pitchSkillBallPhysics';
import { PITCH_SPRITE_ACTIONS, SKILL_MOVE_IDS } from '../engine/pitchSimTypes';
import type { PitchSimState, PitchSpriteAction, PlayerAgentState } from '../engine/pitchSimTypes';
import { makePlayerAppearance } from '../types/appearance';
import type { FormationId } from '../types/game';
import type { MatchEvent, TacticId } from '../types/league';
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

const HOME_433 = makeSquad('4-3-3', 0);
const AWAY_433 = makeSquad('4-3-3', 2);

function makeSim(
  seed: string,
  opts: { homeTactic?: TacticId; awayTactic?: TacticId; events?: MatchEvent[]; startMinute?: number } = {},
): PitchSimState {
  const homeTactic = opts.homeTactic ?? 'balanced';
  const awayTactic = opts.awayTactic ?? 'balanced';
  return createPitchSimState({
    seed,
    homeTeamId: 'home-club',
    awayTeamId: 'away-club',
    home: {
      formation: '4-3-3',
      tactic: homeTactic,
      starters: HOME_433,
      chemistry: calculateChemistry('4-3-3', HOME_433, homeTactic, null),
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
}

function goalEvent(minute: number, teamId: 'home-club' | 'away-club', pattern: NonNullable<MatchEvent['highlightPattern']>): MatchEvent {
  const line = teamId === 'home-club' ? HOME_433 : AWAY_433;
  return {
    minute,
    half: 1,
    type: 'goal',
    teamId,
    scorerId: line[9].id,
    scorerName: line[9].name,
    assistId: line[8].id,
    assistName: line[8].name,
    description: `v1245 ${pattern}`,
    highlightPattern: pattern,
    highlightOutcome: 'goal',
  } as MatchEvent;
}

/** An open-play picture with nothing scripted running. */
function livePicture(seed: string): PitchSimState {
  const sim = makeSim(seed, { startMinute: 20 });
  sim.restart = null;
  sim.director = null;
  sim.kickoffPending = null;
  sim.activeSkillMove = null;
  sim.activeDuel = null;
  sim.thirdMan = null;
  return sim;
}

function place(a: PlayerAgentState, x: number, y: number): void {
  a.x = x;
  a.y = y;
  a.prevX = x;
  a.prevY = y;
  a.vx = 0;
  a.vy = 0;
  a.targetX = x;
  a.targetY = y;
}

/** Everybody but the listed agents well away from (x, y). */
function clearAround(sim: PitchSimState, keep: readonly PlayerAgentState[], x: number): void {
  const far = x < 0.5 ? 0.62 : 0.38;
  for (const list of [sim.homeAgents, sim.awayAgents]) {
    for (const a of list) {
      if (keep.includes(a)) continue;
      if (a.slotIndex === 0) place(a, a.isHome === x < 0.5 ? (x < 0.5 ? 0.02 : 0.98) : x < 0.5 ? 0.98 : 0.02, 0.5);
      else place(a, far + (a.isHome ? 0 : 0.04), 0.06 + a.slotIndex * 0.08);
    }
  }
}

function looseBallAt(sim: PitchSimState, x: number, y: number, vx = 0, vy = 0, z = 0, vz = 0): void {
  const b = sim.ball;
  b.ownerTeamIsHome = null;
  b.ownerIdx = null;
  b.passTargetIdx = null;
  b.passTargetTeamIsHome = null;
  b.flightType = 'loose';
  b.flightProgress = 1;
  b.x = x;
  b.y = y;
  b.z = z;
  b.prevX = x;
  b.prevY = y;
  b.prevZ = z;
  b.vx = vx;
  b.vy = vy;
  b.vz = vz;
}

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

/** The 35 actions of the v12.45 motion library with their frame counts. */
const V1245_NEW_ACTIONS: Readonly<Record<string, number>> = {
  // v13.0: the seven gaits run at 16 frames (the burst 20)
  gk_sidestep_shuffle: 16,
  gk_low_scoop_collect: 8,
  gk_mid_catch: 6,
  gk_high_claim: 8,
  gk_punch_clear: 8,
  gk_low_collapse_save: 8,
  gk_one_v_one_spread: 8,
  gk_throw_roll: 8,
  gk_punt_kick: 8,
  trap_directional_inside: 8,
  trap_outside_speed: 8,
  trap_sole_kill: 8,
  trap_thigh: 8,
  trap_aerial_dead_kill: 8,
  trap_header_cushion: 8,
  walk_scan: 16,
  tempo_stride: 16,
  dribble_slow_stalk: 16,
  stop_and_go_burst: 20,
  decel_plant_cut: 16,
  backpedal_track: 16,
  turn_hook_inside_out: 8,
  turn_sole_drag_spin: 8,
  turn_infront_lift: 8,
  skill_v_drag: 8,
  skill_berbatov_turn: 10,
  skill_mcgeady_spin: 8,
  skill_ronaldo_chop: 8,
  skill_scoop_turn: 8,
  skill_fake_shot_stop: 8,
  pass_trivela: 8,
  pass_rabona: 8,
  pass_sliding_save: 8,
  shot_scissors_volley: 10,
  shot_diving_header: 8,
};

/**
 * v12.37 width-over-idle baselines, by family: every new body must open its silhouette at least as
 * far as the v12.37 action it belongs with (keeper stance, foot strike, run, turn).
 */
const V1237_FAMILY_WIDTH: Readonly<Record<string, number>> = {
  gk: 1.28, // gk_ready
  trap: 1.15, // pass_kick
  gait: 1.15, // jog
  turn: 1.15, // skill_stepover
  strike: 1.18, // power_kick / volley_kick
};
function familyOf(action: string): keyof typeof V1237_FAMILY_WIDTH {
  if (action.startsWith('gk_')) return 'gk';
  if (action.startsWith('trap_')) return 'trap';
  if (action.startsWith('shot_') || action.startsWith('pass_')) return 'strike';
  if (action.startsWith('turn_') || action.startsWith('skill_')) return 'turn';
  return 'gait';
}

const REF_LOOK = makePlayerAppearance('M', 3, 'short_neat', 'dark_brown', 'normal');

function bakeFrame(frameIndex: number, tier: 'S' | 'M' | 'L' = 'M', isGk = false): PixelGrid {
  return bakePitchPlayerFrameGrid({
    frameIndex,
    appearance: tier === 'M' ? REF_LOOK : makePlayerAppearance(tier, 3, 'short_neat', 'dark_brown', 'normal'),
    kitPrimary: isGk ? '#16a34a' : '#c8102e',
    kitSecondary: '#ffffff',
    isGk,
    playerId: 'v1245-ref',
  });
}

// ============================================================================
// 1. One rigid body, no render snap, no rescue teleport
// ============================================================================

describe('v12.45.0 one Newtonian rigid ball', () => {
  it('1. the ball is drawn where the physics has it: no front-foot render snap, no Director teleport', () => {
    expect(SUBSTEP_DT).toBeCloseTo(1 / 60, 12);
    expect(ballPhysicsSrc).toContain('export function stepUnifiedRigidBall');
    expect(ballPhysicsSrc).toContain('export function applyFootBallImpulse');
    expect(ballPhysicsSrc).not.toContain('resolveBallFrontFootRenderPoint');
    expect(pitchMatch2dSrc).not.toContain('resolveBallFrontFootRenderPoint');
    // the drawn ball is the interpolated physics position
    expect(pitchMatch2dSrc).toContain('const bx = lerp(sim.ball.prevX, sim.ball.x, alpha);');
    // the Director's second-window rescue no longer resets the ball at the scorer's feet
    expect(pitchSimEngineSrc).not.toContain('resetBallToSpot(state, scorer.x, scorer.y');
    for (const src of [ballPhysicsSrc, goalkeeperSrc, tacticalAiSrc, pitchSimEngineSrc, pitchPixelSpritesSrc]) {
      expect(src).not.toMatch(/Math\.random\(/);
    }
  });

  it('2. 100 headless halves: no open-play ball jump over 0.045 a tick, no loose ball left to die, scores kept', () => {
    const tactics: readonly TacticId[] = ['balanced', 'possession', 'counter', 'gegenpressing', 'wingplay'];
    let maxJump = 0;
    let jumpsOver = 0;
    let liveTicks = 0;
    let zoneSpacingsOnLoose = 0;
    let longestUnattendedSec = 0;
    let keeperIdleTicks = 0;
    let scheduledGoals = 0;
    let scoredGoals = 0;
    const totals = { gkLooseClaims: 0, looseChaseTicks: 0, directorContainTicks: 0, bodyDeflections: 0, firstTimeTurns: 0 };
    for (let h = 0; h < 100; h += 1) {
      const withDirector = h % 4 === 0;
      const events = withDirector
        ? [goalEvent(14 + (h % 7), 'home-club', 'through_ball_1v1'), goalEvent(31 + (h % 5), 'away-club', 'cutback_finish')]
        : [];
      const sim = makeSim(`v1245-half-${h}`, {
        homeTactic: tactics[h % tactics.length],
        awayTactic: tactics[(h * 3 + 1) % tactics.length],
        events,
      });
      let prevX = sim.ball.x;
      let prevY = sim.ball.y;
      let prevDead = true;
      let unattended = 0;
      let ticks = 0;
      while (!sim.completed && ticks < 60 * 400) {
        const spacingsBefore = sim.stats.ballZoneSpacings ?? 0;
        // (an aerial knock-down after the team update can loosen a ball that was still in flight then)
        const looseBefore = isLooseBall(sim.ball);
        stepPitchSim(sim, FIXED_DT);
        ticks += 1;
        const b = sim.ball;
        const dead =
          sim.restart !== null ||
          sim.kickoffPending !== null ||
          !!sim.sceneCut || // v12.48 the post-goal fade re-stages the kickoff
          sim.goalRipple !== null ||
          !!sim.varReview ||
          sim.director?.stage === 'set_piece_setup' ||
          sim.director?.stage === 'reveal';
        const jump = Math.hypot(b.x - prevX, b.y - prevY);
        if (!dead && !prevDead) {
          liveTicks += 1;
          maxJump = Math.max(maxJump, jump);
          if (jump > 0.045) jumpsOver += 1;
        }
        const loose = !dead && isLooseBall(b);
        // bug 3: nobody is pushed out of the ball zone while the ball is there to be won
        if (loose && looseBefore) zoneSpacingsOnLoose += (sim.stats.ballZoneSpacings ?? 0) - spacingsBefore;
        // a loose ball at playing height that has (almost) stopped and that nobody is on
        if (loose && b.z <= LOOSE_BALL_COLLECT_MAX_Z && Math.hypot(b.vx, b.vy) < 0.05) {
          let near = 99;
          for (const a of [...sim.homeAgents, ...sim.awayAgents]) near = Math.min(near, Math.hypot(a.x - b.x, a.y - b.y));
          unattended = near > 0.03 ? unattended + 1 : 0;
          longestUnattendedSec = Math.max(longestUnattendedSec, unattended * FIXED_DT);
          // bug 1: a slow loose ball in his own box, he is nearest, and he stands still
          for (const list of [sim.homeAgents, sim.awayAgents]) {
            const gk = list[0];
            const ownDepth = gk.isHome ? b.x : 1 - b.x;
            const gkD = Math.hypot(gk.x - b.x, gk.y - b.y);
            if (ownDepth > 0.16 || b.y < 0.2 || b.y > 0.8) continue;
            if ([...sim.homeAgents, ...sim.awayAgents].some((a) => a !== gk && Math.hypot(a.x - b.x, a.y - b.y) < gkD)) continue;
            if (Math.hypot(gk.vx, gk.vy) < 0.004 && gkD > GK_LOOSE_CLAIM_REACH) keeperIdleTicks += 1;
          }
        } else {
          unattended = 0;
        }
        prevX = b.x;
        prevY = b.y;
        prevDead = dead;
      }
      expect(sim.completed, `half ${h}`).toBe(true);
      if (withDirector) {
        scheduledGoals += 2;
        scoredGoals += sim.homeGoalsLive + sim.awayGoalsLive;
      }
      totals.gkLooseClaims += sim.stats.gkLooseClaims ?? 0;
      totals.looseChaseTicks += sim.stats.looseChaseTicks ?? 0;
      totals.directorContainTicks += sim.stats.directorContainTicks ?? 0;
      totals.bodyDeflections += sim.stats.bodyDeflections ?? 0;
      totals.firstTimeTurns += sim.stats.firstTouchTurns ?? 0;
    }
    // measured on v12.45.0: ~298k live ticks, max step 0.030, longest stopped loose ball unattended 0.55 s
    expect(liveTicks).toBeGreaterThan(100 * 2000);
    expect(jumpsOver).toBe(0);
    expect(maxJump).toBeLessThan(0.045);
    expect(zoneSpacingsOnLoose).toBe(0);
    expect(longestUnattendedSec).toBeLessThan(1.5);
    expect(keeperIdleTicks).toBe(0);
    // the scheduled scores of the Director halves all go in (v1143 goal sync contract)
    expect(scoredGoals).toBe(scheduledGoals);
    expect(totals.looseChaseTicks).toBeGreaterThan(0);
    expect(totals.directorContainTicks).toBeGreaterThan(0);
    expect(totals.gkLooseClaims).toBeGreaterThan(0);
    expect(totals.firstTimeTurns).toBeGreaterThan(0);
  }, 600_000);

  it('3. all 14 skill moves run their physical touch beats: continuous ball, full duration, defender wrong-footed', () => {
    expect(SKILL_MOVE_IDS).toHaveLength(14);
    for (const id of SKILL_MOVE_IDS) {
      const spec = SKILL_MOVE_CATALOG[id];
      const sim = livePicture(`v1245-skill-${id}`);
      const carrier = sim.homeAgents[9];
      place(carrier, 0.58, 0.48);
      const b = sim.ball;
      b.ownerTeamIsHome = true;
      b.ownerIdx = 9;
      b.flightType = 'carry';
      b.x = carrier.x + 0.014;
      b.y = carrier.y;
      b.prevX = b.x;
      b.prevY = b.y;
      b.z = 0;
      b.vx = 0;
      b.vy = 0;
      b.vz = 0;
      const defender = sim.awayAgents[4];
      place(defender, 0.615, 0.48);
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
      let steps = 0;
      let peakWrongFoot = 0;
      while (sim.activeSkillMove && steps < 120) {
        const px = b.x;
        const py = b.y;
        stepActiveSkillMove(sim, FIXED_DT);
        maxStep = Math.max(maxStep, Math.hypot(b.x - px, b.y - py));
        peakWrongFoot = Math.max(peakWrongFoot, defender.wrongFootedTimer);
        steps += 1;
      }
      expect(sim.activeSkillMove, id).toBeNull();
      expect(steps, id).toBeGreaterThanOrEqual(Math.floor(spec.duration * 60) - 2);
      expect(steps, id).toBeLessThanOrEqual(Math.ceil(spec.duration * 60) + 2);
      expect(maxStep, id).toBeLessThanOrEqual(0.025);
      expect(peakWrongFoot, id).toBeGreaterThanOrEqual((spec.wrongFootSec ?? WRONG_FOOTED_TIMER_SEC) - 0.06);
      expect(PITCH_SKILL_BODY_ACTIONS).toContain(spec.spritePose);
    }
    expect(SKILL_MOVE_CATALOG.fake_shot_stop.wrongFootSec).toBeCloseTo(0.85, 9);
  });

  it('4. a loose ball that meets a leg bounces off it (reflected, recorded) instead of passing through', () => {
    const sim = livePicture('v1245-body');
    const def = sim.awayAgents[4];
    place(def, 0.5, 0.5);
    def.touchCooldown = 0;
    clearAround(sim, [def], 0.5);
    // a hard ground ball running into his shin from the left
    looseBallAt(sim, 0.5 - PASSIVE_BODY_CONTACT_RADIUS * 0.6, 0.502, 1.1, 0);
    sim.ball.lastTouchTeamIsHome = true;
    sim.ball.lastTouchIdx = 7;
    const touches = sim.ball.touchSeq ?? 0;
    expect(resolvePassiveBodyBallCollision(sim)).toBe(true);
    expect(sim.ball.vx).toBeLessThan(0);
    expect(Math.abs(sim.ball.vx)).toBeLessThan(1.1);
    expect(sim.ball.lastTouchTeamIsHome).toBe(false);
    expect(sim.ball.lastTouchIdx).toBe(4);
    expect(sim.ball.touchSeq).toBeGreaterThan(touches);
    expect(sim.stats.bodyDeflections).toBe(1);
    // the same leg does not touch it again straight away
    expect(def.touchCooldown).toBeGreaterThan(0);
    expect(resolvePassiveBodyBallCollision(sim)).toBe(false);
    // a ball over the knee flies past the leg
    def.touchCooldown = 0;
    looseBallAt(sim, 0.5 - PASSIVE_BODY_CONTACT_RADIUS * 0.6, 0.502, 1.1, 0, PASSIVE_BODY_CONTACT_MAX_Z + 0.03);
    expect(resolvePassiveBodyBallCollision(sim)).toBe(false);
    // a soft ball he can kill is his first touch, not a deflection
    looseBallAt(sim, 0.5 - PASSIVE_BODY_CONTACT_RADIUS * 0.6, 0.502, 0.08, 0);
    expect(resolvePassiveBodyBallCollision(sim)).toBe(false);
    expect(sim.stats.bodyDeflections).toBe(1);
  });
});

// ============================================================================
// 2. The four freeze bugs
// ============================================================================

describe('v12.45.0 zero-freeze loose balls', () => {
  it('5. bug 1: the keeper is off his line inside 0.1 s and claims a loose ball in his box', () => {
    const sim = livePicture('v1245-gk-claim');
    const gk = sim.homeAgents[0];
    place(gk, 0.03, 0.5);
    clearAround(sim, [gk], 0.1);
    sim.possessionIsHome = false;
    looseBallAt(sim, 0.1, 0.47, -0.04, 0);
    sim.ball.lastTouchTeamIsHome = false;
    sim.ball.lastTouchIdx = 9;
    let movedAt = -1;
    let claimedAt = -1;
    for (let t = 0; t < 120; t += 1) {
      stepPitchSim(sim, FIXED_DT);
      // v12.50 real legs: he is off at once (moving over 0.5 m/s), not 16 cm away inside 0.1 s
      if (movedAt < 0 && Math.hypot(gk.vx * 105, gk.vy * 68) > 0.5) movedAt = t + 1;
      if (sim.ball.ownerIdx === 0 && sim.ball.ownerTeamIsHome === true) {
        claimedAt = t + 1;
        break;
      }
    }
    expect(movedAt).toBeGreaterThan(0);
    expect(movedAt * FIXED_DT).toBeLessThanOrEqual(0.1);
    expect(claimedAt).toBeGreaterThan(0);
    expect(['gk_low_scoop_collect', 'gk_mid_catch']).toContain(gk.spriteAction);
    expect(gk.gkBallInHands).toBe(true);
    expect(sim.stats.gkLooseClaims).toBeGreaterThanOrEqual(1);
    expect(GK_LOOSE_CLAIM_REACH).toBe(0.032);
    expect(GK_LOOSE_CLAIM_MAX_Z).toBe(0.22);
  });

  it('6. bug 1: with a striker on top of him he sweeps the loose ball clear first time', () => {
    const sim = livePicture('v1245-gk-sweep');
    const gk = sim.homeAgents[0];
    const st = sim.awayAgents[9];
    place(gk, 0.05, 0.5);
    place(st, 0.085, 0.53);
    clearAround(sim, [gk, st], 0.1);
    sim.possessionIsHome = false;
    looseBallAt(sim, 0.07, 0.5, -0.01, 0);
    sim.ball.lastTouchTeamIsHome = false;
    sim.ball.lastTouchIdx = 9;
    expect(Math.hypot(st.x - sim.ball.x, st.y - sim.ball.y)).toBeLessThan(GK_LOOSE_CLEAR_OPP_DIST);
    let cleared = false;
    for (let t = 0; t < 60 && !cleared; t += 1) {
      stepPitchSim(sim, FIXED_DT);
      if (gk.spriteAction === 'gk_sweep_clear' && sim.ball.ownerIdx === null && sim.ball.vx > 0.2) cleared = true;
    }
    expect(cleared).toBe(true);
    expect(sim.ball.lastTouchTeamIsHome).toBe(true);
    expect(sim.ball.lastTouchIdx).toBe(0);
  });

  it('7. bug 2: a bouncing ball at z 0.12 is collectable (thigh / chest) and the race starts on frame 0', () => {
    const sim = livePicture('v1245-bounce');
    const mf = sim.homeAgents[6];
    expect(LOOSE_BALL_COLLECT_MAX_Z).toBe(0.18);
    expect(['chest_trap', 'trap_thigh']).toContain(resolveLooseTrapPose(mf, 0.12));
    expect(resolveLooseTrapPose(mf, 0.16)).toMatch(/chest_trap|trap_aerial_dead_kill/);
    // collection: the ball drops onto his thigh at z 0.12
    place(mf, 0.5, 0.5);
    clearAround(sim, [mf], 0.5);
    looseBallAt(sim, 0.508, 0.5, -0.05, 0, 0.12, -0.05);
    sim.ball.lastTouchTeamIsHome = false;
    let owned = false;
    for (let t = 0; t < 10 && !owned; t += 1) {
      stepPitchSim(sim, FIXED_DT);
      owned = sim.ball.ownerIdx === 6 && sim.ball.ownerTeamIsHome === true;
    }
    expect(owned).toBe(true);
    expect(['chest_trap', 'trap_thigh', 'trap_aerial_dead_kill']).toContain(mf.spriteAction);

    // the race: a high bouncing ball in midfield, the nearest of each side run to it from the first tick
    const race = livePicture('v1245-race');
    const h = race.homeAgents[6];
    const a = race.awayAgents[6];
    place(h, 0.42, 0.44);
    place(a, 0.6, 0.57);
    clearAround(race, [h, a], 0.5);
    looseBallAt(race, 0.5, 0.5, 0.05, 0.02, 0.3, 0.6);
    race.ball.lastTouchTeamIsHome = true;
    const hMeet = predictLooseBallMeetPoint(race.ball, h, 1.2);
    const aMeet = predictLooseBallMeetPoint(race.ball, a, 1.2);
    stepPitchSim(race, FIXED_DT);
    stepPitchSim(race, FIXED_DT);
    expect(race.stats.looseChaseTicks ?? 0).toBeGreaterThan(0);
    const toward = (ag: PlayerAgentState, m: { x: number; y: number }) =>
      (ag.vx * (m.x - ag.x) + ag.vy * (m.y - ag.y)) / Math.max(1e-6, Math.hypot(ag.vx, ag.vy) * Math.hypot(m.x - ag.x, m.y - ag.y));
    // v12.50 real acceleration: after two frames both are already off (over 0.2 m/s)
    expect(Math.hypot(h.vx * 105, h.vy * 68)).toBeGreaterThan(0.2);
    expect(Math.hypot(a.vx * 105, a.vy * 68)).toBeGreaterThan(0.2);
    expect(toward(h, hMeet)).toBeGreaterThan(0.7);
    expect(toward(a, aMeet)).toBeGreaterThan(0.7);
    expect(tacticalAiSrc).not.toContain('LOOSE_CHASE_DELAY');
  });

  it('8. bug 3: no ball-zone block clearance pushes players off a loose ball', () => {
    const sim = livePicture('v1245-zone');
    sim.possessionIsHome = true;
    // a loose ball in the away half with three away defenders inside the 0.155 block zone
    looseBallAt(sim, 0.62, 0.5, 0.02, 0);
    sim.ball.lastTouchTeamIsHome = true;
    place(sim.awayAgents[3], 0.66, 0.44);
    place(sim.awayAgents[4], 0.68, 0.53);
    place(sim.awayAgents[6], 0.6, 0.58);
    const before = sim.stats.ballZoneSpacings ?? 0;
    for (let t = 0; t < 30; t += 1) {
      stepPitchSim(sim, FIXED_DT);
      if (!isLooseBall(sim.ball)) break;
      expect(sim.stats.ballZoneSpacings ?? 0).toBe(before);
    }
    expect(tacticalAiSrc).toContain('!isLooseBall(state.ball)');
  });

  it('9. bug 4: during a Director route the defenders and the keeper keep pressing, and the score still stands', () => {
    const sim = makeSim('v1245-director-live', { events: [goalEvent(12, 'away-club', 'through_ball_1v1')] });
    let routeTicks = 0;
    let defTravel = 0;
    let gkTravel = 0;
    let last: { x: number; y: number }[] | null = null;
    let ticks = 0;
    while (!sim.completed && ticks < 60 * 400) {
      stepPitchSim(sim, FIXED_DT);
      ticks += 1;
      const d = sim.director;
      if (!d || d.isHomeAttack || (d.stage !== 'approach' && d.stage !== 'execute_route')) {
        last = null;
        continue;
      }
      routeTicks += 1;
      const now = sim.homeAgents.map((a) => ({ x: a.x, y: a.y }));
      if (last) {
        for (let i = 1; i < 11; i += 1) defTravel += Math.hypot(now[i].x - last[i].x, now[i].y - last[i].y);
        gkTravel += Math.hypot(now[0].x - last[0].x, now[0].y - last[0].y);
      }
      last = now;
    }
    expect(routeTicks).toBeGreaterThan(30);
    // ten outfielders and the keeper keep moving while the cue plays (no frozen back line)
    expect(defTravel / routeTicks).toBeGreaterThan(0.004);
    expect(gkTravel).toBeGreaterThan(0.005);
    expect(sim.stats.directorContainTicks ?? 0).toBeGreaterThan(0);
    expect(sim.awayGoalsLive).toBe(1);
    expect(sim.homeGoalsLive).toBe(0);
  }, 60_000);
});

// ============================================================================
// 3. Motion library
// ============================================================================

describe('v12.45.0 64x64 motion library', () => {
  it('10. 35 new actions are registered: 1-connected frames, no repeated neighbour, wider than v12.37 idle', () => {
    expect(PITCH_SPRITE_ACTIONS).toHaveLength(337); // v13.0 +115 motions, +12 gaits; v12.85 +18 small gestures; v12.85 +52 motion-library bodies; v12.76 +12 duel / escape actions; v12.59 +12 ball-mastery actions; v12.58 +diving catch, block lunge; v12.57 +bicycle kick, knee slide; v12.47 +12 foul / keeper / set-piece actions, v12.48 +2 foul kinds; v12.54 +jostle_sprint (8f); v12.54 +6 team-play actions (6f); v12.54 PART 4: +12 keeper actions; v12.56 +5 get-up / agile actions
    expect(PITCH_SPRITE_FRAME_COUNT).toBe(3126); // v13.0: 16-frame gaits and the new bodies; v12.85 +18 small gestures (130f); v12.85 +52 motion-library bodies (406f); v12.76 +12 duel / escape bodies (92f); v12.59 +12 ball-mastery actions (90f); v12.58 +diving catch (10f) / block lunge (8f); v12.57 +bicycle kick (10f) / knee slide (8f); v12.47 +12 actions, v12.48 +2 foul kinds; v12.54 +jostle_sprint (8f); v12.54 +6 team-play actions (6f); v12.54 PART 4: +12 keeper actions; v12.56 +5 get-up / agile actions (34f)
    expect(SD_SPRITE_CELL).toBe(64);
    expect(SD_SPRITE_FOOT_Y).toBe(62); // v12.73: 58 -> 62
    expect(Object.keys(V1245_NEW_ACTIONS)).toHaveLength(35);
    // v12.47: the 12 new actions join the on-demand set too (every v12.45 body stays on demand)
    for (const action of Object.keys(V1245_NEW_ACTIONS)) expect(PITCH_SPRITE_ON_DEMAND_ACTIONS).toContain(action);
    expect(PITCH_SPRITE_ON_DEMAND_ACTIONS).toHaveLength(298); // v13.0 +115 motions, +12 gaits; v12.85 +52 motion-library bodies, +18 small gestures; v12.76 +12 duel / escape actions; v12.59 +12 ball-mastery actions; v12.58 +diving catch, block lunge; v12.57 +bicycle kick, knee slide; v12.48: + shirt pull / shove; v12.54 +jostle_sprint (8f); v12.54 +6 team-play actions (6f); v12.54 PART 4: +12 keeper actions; v12.56 +5 get-up / agile actions
    const idle = computePixelGridBounds(bakeFrame(PITCH_SPRITE_ACTION_SPECS.idle.startFrame));
    const idleW = idle.maxX - idle.minX + 1;
    for (const [action, frames] of Object.entries(V1245_NEW_ACTIONS) as [PitchSpriteAction, number][]) {
      expect(PITCH_SPRITE_ACTIONS, action).toContain(action);
      const spec = PITCH_SPRITE_ACTION_SPECS[action];
      expect(spec.frameCount, action).toBe(frames);
      const isGk = action.startsWith('gk_');
      let maxW = 0;
      for (const tier of ['S', 'M', 'L'] as const) {
        const hashes: number[] = [];
        for (let f = 0; f < spec.frameCount; f += 1) {
          const grid = bakeFrame(spec.startFrame + f, tier, isGk);
          expect(countComponents4(grid), `${action}#${f} ${tier}`).toBe(1);
          hashes.push(hashPixelGrid(grid));
          if (tier === 'M') {
            const b = computePixelGridBounds(grid);
            maxW = Math.max(maxW, b.maxX - b.minX + 1);
          }
        }
        for (let f = 1; f < hashes.length; f += 1) expect(hashes[f], `${action} ${f - 1}->${f} ${tier}`).not.toBe(hashes[f - 1]);
        if (spec.loop) expect(hashes[0], `${action} loop seam ${tier}`).not.toBe(hashes[hashes.length - 1]);
      }
      expect(maxW / idleW, action).toBeGreaterThanOrEqual(V1237_FAMILY_WIDTH[familyOf(action)]);
    }
    // pace gaits are distance-synced (1:1 with the stride table), the one-shots are not
    for (const gait of PITCH_V1245_PACE_GAITS) expect(isDistanceSyncedLocomotion(gait), gait).toBe(true);
    expect(isDistanceSyncedLocomotion('gk_punch_clear')).toBe(false);
    expect(PITCH_SPRITE_MAX_HZ_NORMAL).toBe(60);
    expect(PITCH_SPRITE_MAX_HZ_2X).toBe(60);
  });

  it('11. memory budget: the new bodies bake on demand only; the kick-off prewarm stays under 40 ms', () => {
    expect(PITCH_SPRITE_ESSENTIAL_ACTIONS).toEqual(['idle', 'jog', 'sprint', 'gk_ready', 'gk_sidestep_shuffle']);
    const reqs: PitchSpriteBakeRequest[] = Array.from({ length: 22 }, (_, i) => ({
      playerId: `v1245-p${i}`,
      kitPrimary: i < 11 ? '#c8102e' : '#1d4ed8',
      kitSecondary: '#ffffff',
      isGk: i === 0 || i === 11,
      appearance: makePlayerAppearance((['S', 'M', 'L'] as const)[i % 3], (([1, 2, 3, 4, 5, 6] as const)[i % 6]), 'short_neat', 'dark_brown', 'normal'),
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

    // the background baker never reaches a v12.45 body; drawing one bakes it on demand
    const cache = new PitchSpriteSheetCache({ lazy: true, createCanvas: nullCanvasFactory().createCanvas });
    const runner = cache.getOrBake(reqs[5]);
    let guard = 0;
    while (cache.stepBackgroundBake(8) > 0 && guard < 5000) guard += 1;
    expect(cache.pendingFrameCount).toBe(0);
    for (const action of PITCH_SPRITE_ON_DEMAND_ACTIONS) {
      expect(runner.isFrameBaked?.(PITCH_SPRITE_ACTION_SPECS[action].startFrame), action).toBe(false);
    }
    const scissors = PITCH_SPRITE_ACTION_SPECS.shot_scissors_volley.startFrame + 5;
    runner.ensureFrame?.(scissors);
    expect(runner.isFrameBaked?.(scissors)).toBe(true);
    cache.dispose();
    expect(cache.size).toBe(0);
  });

  it('12. restrained FX: glove sparks, claim glint, a single 36 ms hitstop on the scissors / diving header', () => {
    expect(PITCH_STRIKE_HITSTOP_SEC).toBeCloseTo(0.036, 9);
    for (const kind of ['glove_spark', 'claim_glint'] as const) {
      expect(PITCH_FX_VISUAL_REGISTRY[kind]).toBeDefined();
      expect(PITCH_FX_2X_CRITICAL_KINDS).toContain(kind);
    }
    const hitstops = Object.entries(PITCH_ACTION_KEYFRAME_FX).flatMap(([action, cues]) =>
      (cues ?? []).filter((c) => c.hitstopSec !== undefined).map(() => action),
    );
    expect(hitstops.sort()).toEqual(['shot_bicycle_kick', 'shot_diving_header', 'shot_scissors_volley']); // v12.57 + the bicycle kick
    const kinds = (a: PitchSpriteAction) => (PITCH_ACTION_KEYFRAME_FX[a] ?? []).map((c) => c.kind);
    expect(kinds('gk_punch_clear')).toContain('glove_spark');
    expect(kinds('gk_high_claim')).toContain('claim_glint');
    expect(kinds('pass_trivela')).toContain('curve_ribbon');
    expect(kinds('pass_sliding_save')).toContain('turf_spray');
    expect(kinds('skill_fake_shot_stop')).toContain('impact_flash');
    // the hitstop holds the render clock only (the fixed-step sim never pauses) and is skipped at 4x
    expect(pitchMatch2dSrc).toContain('renderHitstopTimer');
    expect(pitchMatch2dSrc).toContain('(frameDelta - hitstopHold)');
    expect(pitchSimEngineSrc).not.toContain('hitstop');
    for (const src of [pitchMatch2dSrc, liveMatchBroadcastSrc]) {
      expect(src).not.toContain('backdrop-blur');
      expect(src).not.toMatch(/zoom\s*:/);
    }
  });
});

// ============================================================================
// 4. Attribute gates, determinism, release
// ============================================================================

describe('v12.45.0 attribute gates, determinism and release', () => {
  it('13. a dri 62 centre-back keeps it simple; a dri 90 inverted winger plays the advanced repertoire', () => {
    const sim = livePicture('v1245-gates');
    const cb = sim.homeAgents[4];
    const wing = sim.homeAgents[10];
    cb.profile = { ...cb.profile, attrs: { ...cb.profile.attrs, dri: 62, pas: 70, cro: 60, sho: 50, phy: 80 }, playstyles: [] };
    wing.profile = {
      ...wing.profile,
      attrs: { ...wing.profile.attrs, dri: 90, pas: 86, cro: 88, sho: 86, phy: 80, iq: 86 },
      playstyles: ['inverted_winger'],
    };
    expect(isClumsyTechnician(cb.profile)).toBe(true);
    expect(isEliteTechnician(cb.profile)).toBe(false);
    expect(isEliteTechnician(wing.profile)).toBe(true);
    place(cb, 0.62, 0.86);
    place(wing, 0.62, 0.86);
    // skills: none for the centre-back, the elite set for the winger
    for (const id of SKILL_MOVE_IDS) expect(isEligibleForSkillMove(cb, SKILL_MOVE_CATALOG[id], 0.7, 0.05), id).toBe(false);
    for (const id of ['berbatov_turn', 'mcgeady_spin', 'scoop_turn', 'marseille_turn'] as const) {
      expect(isEligibleForSkillMove(wing, SKILL_MOVE_CATALOG[id], 0.7, 0.05), id).toBe(true);
    }
    // passes: never a rabona / trivela from the centre-back, both appear for the winger
    const cbPoses = new Set<PitchSpriteAction>();
    const wingPoses = new Set<PitchSpriteAction>();
    for (let t = 0; t < 400; t += 1) {
      sim.simTime = t / 60;
      cbPoses.add(resolvePassKickPose(sim, cb, 'cross', false, 0.6, 0));
      cbPoses.add(resolvePassKickPose(sim, cb, 'ground_pass', false, 0.9, 0));
      wingPoses.add(resolvePassKickPose(sim, wing, 'cross', false, 0.6, 0));
      wingPoses.add(resolvePassKickPose(sim, wing, 'ground_pass', false, 0.9, 0));
    }
    expect([...cbPoses]).toEqual(['pass_kick']);
    expect(wingPoses.has('pass_rabona')).toBe(true);
    expect(wingPoses.has('pass_trivela')).toBe(true);
    // first touches: sole kill / sole-drag turn for him, the dead kill / lift turn for the winger
    expect(resolveLooseTrapPose(cb, 0.02)).toBe('trap_sole_kill');
    expect(resolveLooseTrapPose(wing, 0.17)).toBe('trap_aerial_dead_kill');
    expect(resolveLooseTrapPose(cb, 0.17)).toBe('chest_trap');
    cb.facingAngle = Math.PI;
    wing.facingAngle = Math.PI;
    const turn = (ag: PlayerAgentState) =>
      resolveReceptionTouchPlan({ receiver: ag, receiveZ: 0, incomingSpeed: 0.3, trapQuality: 0.8, heavyTouch: false, pressure01: 0.2, attackDir: 1 });
    expect(turn(cb).pose).toBe('turn_sole_drag_spin');
    expect(turn(wing).pose).toBe('turn_infront_lift');
    expect(turn(wing).turn).toBe(true);
    // strikes: the scissors only for a strong, athletic finisher
    let scissors = false;
    for (let t = 0; t < 200 && !scissors; t += 1) {
      sim.simTime = t / 60;
      scissors = resolveSpecialStrikePose(sim, wing, 'first_time_volley', 0.2, 'volley_kick') === 'shot_scissors_volley';
      expect(resolveSpecialStrikePose(sim, cb, 'first_time_volley', 0.2, 'volley_kick')).toBe('volley_kick');
    }
    expect(scissors).toBe(true);
  });

  it('14. 1x / 2x / 4x run the same fixed steps, and the cosmetic flourish rolls never touch the sim RNG', () => {
    const run = (batch: number) => {
      const sim = makeSim('v1245-determinism', {
        homeTactic: 'possession',
        awayTactic: 'gegenpressing',
        events: [goalEvent(4, 'home-club', 'through_ball_1v1')],
      });
      for (let frame = 0; frame < (60 * 60) / batch; frame += 1) {
        for (let k = 0; k < batch; k += 1) stepPitchSim(sim, FIXED_DT);
      }
      const b = sim.ball;
      return JSON.stringify({
        ball: [b.x, b.y, b.z, b.vx, b.vy, b.vz, b.touchSeq, b.ownerIdx],
        rng: sim.rngState,
        stats: [sim.stats.gkLooseClaims, sim.stats.looseChaseTicks, sim.stats.bodyDeflections, sim.stats.directorContainTicks],
        home: sim.homeAgents.map((a) => [a.x, a.y, a.spriteAction, a.gkBallInHands ?? false]),
        away: sim.awayAgents.map((a) => [a.x, a.y, a.spriteAction]),
      });
    };
    const one = run(1);
    expect(run(2)).toBe(one);
    expect(run(4)).toBe(one);
    const sim = livePicture('v1245-cosmetic');
    const rng = sim.rngState;
    for (let salt = 0; salt < 50; salt += 1) {
      const r = cosmeticRoll(sim, salt);
      expect(r).toBeGreaterThanOrEqual(0);
      expect(r).toBeLessThan(1);
      expect(cosmeticRoll(sim, salt)).toBe(r);
    }
    resolvePassKickPose(sim, sim.homeAgents[10], 'cross', false, 0.6, 0);
    resolveSpecialStrikePose(sim, sim.homeAgents[9], 'first_time_volley', 0.2, 'volley_kick');
    expect(sim.rngState).toBe(rng);
  }, 120_000);

  it('15. v12.45.0 stays in the notes under v12.57.0 (its tab rolled off the 5-tab update window), without meta words', () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 15].version).toBe('v12.45.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 15].tag).toBe('FEATURE');
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    // v12.50.0: the v12.45.0 tab rolled off the popup (it lives on in the full patch notes)
    expect(whatsNewSrc).not.toContain('version="v12.45.0"');
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    const forbidden = /\bAI\b|봇|컴퓨터/;
    expect(JSON.stringify(PATCH_NOTES[NOTES_SINCE_V1260 + 15])).not.toMatch(forbidden);
    expect(patchNotesSrc.slice(0, patchNotesSrc.indexOf("'v12.44.0'"))).not.toMatch(forbidden);
  });
});
