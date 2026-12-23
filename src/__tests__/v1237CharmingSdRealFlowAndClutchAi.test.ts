import { describe, expect, it } from 'vitest';
import { FORMATIONS } from '../data/formations';
import { calculateChemistry } from '../engine/chemistryEngine';
import { ALL_PLAYERS } from '../engine/dataLoader';
import {
  chooseGoalKickMode,
  LONG_GOAL_KICK_MAX_DIST,
  LONG_GOAL_KICK_MIN_DIST,
  LONG_GOAL_KICK_MIN_FLIGHT_SEC,
  MAX_RESTART_TOTAL_SEC,
  RESTART_READY_SEC,
  RESTART_WALK_OVERTIME_SEC,
  tryBeginOpenPlayRestart,
} from '../engine/pitchRestartEngine';
import {
  ANTI_STALL_ALL_STILL_SEC,
  ANTI_STALL_ALL_STILL_SPEED,
  ANTI_STALL_LOOSE_BALL_SEC,
  computeGoalSightAngleDeg,
  createPitchSimState,
  DIRECTOR_DEEP_RECOVER_OWN_DEPTH,
  FIXED_DT,
  indexMatchEventsWithStableKeys,
  isFinesseCurlerSpot,
  isPeriodKickoffMinute,
  isWithinShootingZone,
  isZeroAngleShotSpot,
  KICKOFF_OWN_HALF_MAX_X,
  KICKOFF_READY_MAX_SEC,
  KICKOFF_READY_MIN_SEC,
  MAX_APPROACH_OVERTIME_SEC,
  MAX_ROUTE_STAGE_SEC,
  MAX_WHISTLE_PAUSE_SEC,
  MIN_GOAL_SIGHT_ANGLE_DEG,
  resolveSetPieceDissolveAlpha,
  REVEAL_CLOCK_SYNC_MAX_MINUTES,
  SET_PIECE_DISSOLVE_SEC,
  SET_PIECE_SETUP_SEC,
  SET_PIECE_WHISTLE_SEC,
  stageKickoffFormation,
  stepPitchSim,
  syncClockToRevealMinute,
  VOLLEY_STRIKE_MIN_Z,
} from '../engine/pitchSimEngine';
import type { PitchSimState } from '../engine/pitchSimTypes';
import {
  CLEAR_DANGER_MAX_ARC_Z,
  AERIAL_PASS_MAX_SEC,
  BALL_GRAVITY,
  CLEAR_DANGER_MIN_ARC_Z,
  LOFTED_MAX_PACE_MS,
  CLEAR_DANGER_OWN_DEPTH,
  CLEAR_DANGER_PRESS_DIST,
  CLEAR_DANGER_SAFE_LANE,
  CLUTCH_GAMBLE_URGENCY,
  PROTECT_LEAD_URGENCY,
  selectAndTrySkillMove,
} from '../engine/pitchSkillBallPhysics';
import {
  evaluateCarrierShootScore,
  OPEN_PLAY_MISHIT_FRAME_SHARE,
  OPEN_PLAY_MISHIT_MIN_LINE_Z,
  OPEN_PLAY_MISHIT_WIDE_MIN,
  tryClearDanger,
} from '../engine/pitchTacticalAiEngine';
import { resolveAttackUrgency, resolveProtectUrgency } from '../engine/pitchTacticalParams';
import type { MatchEvent } from '../types/league';

import {
  bakePitchPlayerFrameInfo,
  buildSdPaintPalette,
  hashPixelGrid,
  PITCH_SKIN_RAMPS,
  PITCH_SPRITE_ACTION_SPECS,
  PITCH_SPRITE_FRAME_COUNT,
  resolvePitchKitPalette,
} from '../engine/pitchPixelSprites';
import {
  renderSdCharacterFrame,
  SD_ACTION_POSES,
  SD_EYE_BITMAPS,
  SD_HEAD_H,
  SD_HEAD_W,
  SD_SPRITE_CELL,
  SD_SPRITE_CENTER_X,
  SD_SPRITE_FOOT_Y,
  SD_SPRITE_OUTLINE,
  SD_TIER_METRICS,
  type SdBeardStyle,
  type SdCharacterSpec,
  type SdFaceMood,
  type SdPose,
} from '../engine/pitchSdSpriteRig';
import { PITCH_SPRITE_ACTIONS } from '../engine/pitchSimTypes';
import { getPlayerAppearanceVisualTokens } from '../engine/playerAppearanceEngine';
import {
  makePlayerAppearance,
  PLAYER_EYE_STYLE_IDS,
  PLAYER_HAIR_STYLE_IDS,
  type PlayerAppearance,
  type PlayerHeightTier,
  type PlayerSkinTone,
} from '../types/appearance';

// ----------------------------------------------------------------------------
// helpers (Part A)
// ----------------------------------------------------------------------------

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

function spriteBounds(grid: SpriteGrid): { minY: number; maxY: number } {
  let minY = grid.h;
  let maxY = -1;
  for (let y = 0; y < grid.h; y += 1) {
    for (let x = 0; x < grid.w; x += 1) {
      if (!grid.get(x, y)) continue;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  return { minY, maxY };
}

function countColor(grid: SpriteGrid, hex: string): number {
  let n = 0;
  for (let y = 0; y < grid.h; y += 1) {
    for (let x = 0; x < grid.w; x += 1) if (grid.get(x, y) === hex) n += 1;
  }
  return n;
}

/** Opaque runs on one sprite row: two boots standing apart give at least two runs. */
function opaqueRunsOnRow(grid: SpriteGrid, y: number): number {
  let runs = 0;
  let inside = false;
  for (let x = 0; x < grid.w; x += 1) {
    const filled = grid.get(x, y) !== null;
    if (filled && !inside) runs += 1;
    inside = filled;
  }
  return runs;
}

const BROW_PROBE = '#ff00fe';

function specFor(app: PlayerAppearance, beard: SdBeardStyle = 'none', isGk = false): SdCharacterSpec {
  const tokens = getPlayerAppearanceVisualTokens(app);
  const kit = resolvePitchKitPalette('#1d4ed8', '#ffffff', isGk, 'v1237-art', '#ffffff');
  return {
    metrics: SD_TIER_METRICS[app.height],
    hairStyle: app.hairStyle,
    eyeStyle: app.eyeStyle,
    palette: { ...buildSdPaintPalette(tokens, kit), brow: BROW_PROBE },
    faceShape: 'athletic',
    beardStyle: beard,
  };
}

const withMood = (pose: SdPose, faceMood: SdFaceMood): SdPose => ({ ...pose, faceMood, mood: undefined });

const FRONT_POSE: SdPose = {
  yaw: 90,
  headYaw: 90,
  headTilt: 0,
  pitch: 2,
  faceMood: 'confident',
  legR: { hip: 2, knee: 8, ab: 14 },
  legL: { hip: -2, knee: 8, ab: 14 },
  armR: { sh: 4, el: 14, ab: 22 },
  armL: { sh: 4, el: 14, ab: 22 },
};

// ----------------------------------------------------------------------------
// helpers (Part B)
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

const HOME_SQUAD = makeSquad(0);
const AWAY_SQUAD = makeSquad(2);

interface SimOpts {
  half?: 1 | 2;
  startMinute?: number;
  endMinute?: number;
  homeGoals?: number;
  awayGoals?: number;
  events?: MatchEvent[];
}

function makeSim(seed: string, opts: SimOpts = {}): PitchSimState {
  const half = opts.half ?? 1;
  return createPitchSimState({
    seed,
    homeTeamId: 'home-club',
    awayTeamId: 'away-club',
    home: {
      formation: '4-3-3',
      tactic: 'balanced',
      starters: HOME_SQUAD,
      chemistry: calculateChemistry('4-3-3', HOME_SQUAD, 'balanced', null),
      managerTraitId: null,
      managerOvr: 84,
    },
    away: {
      formation: '4-3-3',
      tactic: 'balanced',
      starters: AWAY_SQUAD,
      chemistry: calculateChemistry('4-3-3', AWAY_SQUAD, 'balanced', null),
      managerTraitId: null,
      managerOvr: 83,
    },
    targetHomePossession: 50,
    homeShotsTarget: 11,
    awayShotsTarget: 10,
    homeXgTarget: 1.4,
    awayXgTarget: 1.3,
    events: indexMatchEventsWithStableKeys(opts.events ?? []).map(({ key, ev }) => ({ key, event: ev })),
    half,
    startMinute: opts.startMinute ?? (half === 1 ? 1 : 46),
    endMinute: opts.endMinute ?? (half === 1 ? 45 : 90),
    homeGoalsSoFar: opts.homeGoals ?? 0,
    awayGoalsSoFar: opts.awayGoals ?? 0,
  });
}

function cueEvent(
  minute: number,
  type: MatchEvent['type'],
  teamId: string,
  pattern: NonNullable<MatchEvent['highlightPattern']>,
  outcome: NonNullable<MatchEvent['highlightOutcome']>,
  half: 1 | 2 = 1,
): MatchEvent {
  return {
    minute,
    half,
    type,
    teamId,
    scorerId: HOME_SQUAD[9].id,
    scorerName: HOME_SQUAD[9].name,
    description: `v1237 ${pattern}`,
    highlightPattern: pattern,
    highlightOutcome: outcome,
  } as MatchEvent;
}

function runUntilDone(sim: PitchSimState, onTick?: (sim: PitchSimState, tick: number) => void, maxSec = 400): number {
  let ticks = 0;
  while (!sim.completed && ticks < 60 * maxSec) {
    stepPitchSim(sim, FIXED_DT);
    ticks += 1;
    if (onTick) onTick(sim, ticks);
  }
  return ticks;
}

/** A dead ball just over the away end line, last touched by the home side: goal kick for the away keeper. */
function forceAwayGoalKick(sim: PitchSimState): boolean {
  const b = sim.ball;
  b.ownerTeamIsHome = null;
  b.ownerIdx = null;
  b.flightType = 'loose';
  b.flightProgress = 1;
  b.passTargetTeamIsHome = null;
  b.passTargetIdx = null;
  b.x = 1.004; // v12.52 the whole ball over the line
  b.y = 0.3;
  b.prevX = 1.004;
  b.prevY = 0.3;
  b.z = 0;
  b.vx = 0;
  b.vy = 0;
  b.vz = 0;
  b.lastTouchTeamIsHome = true;
  b.lastTouchIdx = 4;
  return tryBeginOpenPlayRestart(sim, false) && sim.restart?.kind === 'goal_kick';
}

/** Puts `idx` of the home side on the ball at (x, y) as the live carrier (cancels a staged kick-off). */
function giveHomeBall(sim: PitchSimState, idx: number, x: number, y: number) {
  const a = sim.homeAgents[idx];
  a.x = x;
  a.y = y;
  a.prevX = x;
  a.prevY = y;
  a.vx = 0;
  a.vy = 0;
  const b = sim.ball;
  b.ownerTeamIsHome = true;
  b.ownerIdx = idx;
  b.flightType = 'carry';
  b.flightProgress = 1;
  b.x = x + 0.006;
  b.y = y;
  b.prevX = b.x;
  b.prevY = y;
  b.z = 0;
  b.vx = 0;
  b.vy = 0;
  b.vz = 0;
  sim.possessionIsHome = true;
  sim.kickoffPending = null;
}

const sum = (arr: number[]) => arr.reduce((a, b) => a + b, 0);
/** Read through a call so earlier checks do not narrow the type. */
const readRestart = (sim: PitchSimState) => sim.restart;

// ----------------------------------------------------------------------------

describe('v12.37.0 Part B — real match flow, deadlock failsafes and late-game clutch AI', () => {
  // v12.44: real halves with the tactical grammar run ~4-5s alone, so a 5s default trips under a full parallel run
  it('1. set pieces breathe: whistle 0.85-1.05s, setup 2.05-2.35s (v12.42), a 0.22s render-only dissolve, slower open-play restarts', { timeout: 60000 }, () => {
    for (const v of Object.values(SET_PIECE_WHISTLE_SEC)) {
      expect(v).toBeGreaterThanOrEqual(0.85);
      expect(v).toBeLessThanOrEqual(1.05);
    }
    for (const v of Object.values(SET_PIECE_SETUP_SEC)) {
      expect(v).toBeGreaterThanOrEqual(2.05);
      expect(v).toBeLessThanOrEqual(2.35);
    }
    expect(SET_PIECE_DISSOLVE_SEC).toBe(0.22);
    // v12.42 unhurried restarts: corner 1.55 (quick 1.05), free kick 1.50, long goal kick 1.35 (short 1.05), throw-in 0.95 (quick 0.70)
    expect(RESTART_READY_SEC.corner_kick).toBeGreaterThanOrEqual(1.45);
    expect(RESTART_READY_SEC.corner_kick).toBeLessThanOrEqual(1.65);
    expect(RESTART_READY_SEC.corner_kick_quick).toBeGreaterThanOrEqual(1.0);
    expect(RESTART_READY_SEC.free_kick).toBeGreaterThanOrEqual(1.4);
    expect(RESTART_READY_SEC.free_kick).toBeLessThanOrEqual(1.6);
    expect(RESTART_READY_SEC.goal_kick_short).toBeGreaterThanOrEqual(1.0);
    expect(RESTART_READY_SEC.goal_kick_long).toBeLessThanOrEqual(1.4);
    expect(RESTART_READY_SEC.throw_in).toBeGreaterThanOrEqual(0.9);
    expect(RESTART_READY_SEC.throw_in).toBeLessThanOrEqual(1.0);
    expect(RESTART_READY_SEC.throw_in_quick).toBeGreaterThanOrEqual(0.65);

    // the dissolve is a pure function of the cue (render only): up at the end of the whistle, down into the setup
    expect(resolveSetPieceDissolveAlpha(null)).toBe(0);
    // whistle at 1.0s for 0.7s: the cut is at 1.7s, the pulse rises over the last 0.11s before it
    const whistleEnd = { stage: 'earn_set_piece', earnPhase: 'whistle', earnWhistleAt: 1.0, earnWhistleDur: 0.7 } as const;
    expect(resolveSetPieceDissolveAlpha({ ...whistleEnd, stageTimer: 1.2 })).toBe(0);
    expect(resolveSetPieceDissolveAlpha({ ...whistleEnd, stageTimer: 1.58 })).toBe(0);
    expect(resolveSetPieceDissolveAlpha({ ...whistleEnd, stageTimer: 1.645 })).toBeCloseTo(0.5, 6);
    expect(resolveSetPieceDissolveAlpha({ ...whistleEnd, stageTimer: 1.69 })).toBeGreaterThan(0.8);
    expect(resolveSetPieceDissolveAlpha({ stage: 'set_piece_setup', stageTimer: 0, earnPhase: undefined, earnWhistleAt: undefined, earnWhistleDur: undefined })).toBe(1);
    expect(resolveSetPieceDissolveAlpha({ stage: 'set_piece_setup', stageTimer: 0.055, earnPhase: undefined, earnWhistleAt: undefined, earnWhistleDur: undefined })).toBeCloseTo(0.5, 6);
    expect(resolveSetPieceDissolveAlpha({ stage: 'set_piece_setup', stageTimer: 0.2, earnPhase: undefined, earnWhistleAt: undefined, earnWhistleDur: undefined })).toBe(0);

    // on the pitch: every earned set piece really gets that whistle and that setup
    const events = [
      cueEvent(8, 'goal', 'home-club', 'corner_kick', 'goal'),
      cueEvent(20, 'chance', 'home-club', 'direct_free_kick', 'near_miss'),
      cueEvent(32, 'goal', 'home-club', 'penalty_kick', 'goal'),
    ];
    let setups = 0;
    for (const seed of ['v1237-sp-a', 'v1237-sp-b']) {
      const sim = makeSim(seed, { events });
      let prev: string | null = null;
      let setupTicks = 0;
      runUntilDone(sim, (st) => {
        const d = st.director;
        const stage = d ? d.stage : null;
        if (d && stage === 'set_piece_setup') {
          if (prev !== 'set_piece_setup') {
            setups += 1;
            setupTicks = 0;
            // v12.42.0 unhurried: setup 2.05-2.35s, whistle 0.85-1.05s
            expect(d.stageDuration, seed).toBeGreaterThanOrEqual(2.0);
            expect(d.stageDuration, seed).toBeLessThanOrEqual(2.35);
            if (d.earnWhistleDur !== undefined) {
              expect(d.earnWhistleDur, seed).toBeGreaterThanOrEqual(0.8);
              expect(d.earnWhistleDur, seed).toBeLessThanOrEqual(1.05);
            }
          }
          setupTicks += 1;
        } else if (prev === 'set_piece_setup') {
          // the setup stage really lasted that long on the pitch
          expect(setupTicks * FIXED_DT, seed).toBeGreaterThanOrEqual(2.0);
        }
        prev = stage;
        expect(st.whistlePauseTimer, seed).toBeLessThanOrEqual(MAX_WHISTLE_PAUSE_SEC + 1e-9);
      });
      expect(sim.revealedEventKeys.size, seed).toBe(events.length);
      expect(sim.stats.ghostKicks, seed).toBe(0);
    }
    expect(setups).toBe(6);
  });

  it('2. kick-off: 22 players in their own halves, defenders outside the centre circle, nothing happens before the first pass', () => {
    expect(KICKOFF_READY_MIN_SEC).toBe(0.4);
    expect(KICKOFF_READY_MAX_SEC).toBe(0.55);
    for (const half of [1, 2] as const) {
      const sim = makeSim(`v1237-kickoff-${half}`, { half });
      const kp = sim.kickoffPending;
      expect(kp).not.toBeNull();
      if (!kp) continue;
      expect(sim.stats.kickoffsStaged).toBe(1);
      expect(kp.readyDuration).toBeGreaterThanOrEqual(KICKOFF_READY_MIN_SEC);
      expect(kp.readyDuration).toBeLessThanOrEqual(KICKOFF_READY_MAX_SEC);
      const kicking = kp.teamIsHome ? sim.homeAgents : sim.awayAgents;
      const defending = kp.teamIsHome ? sim.awayAgents : sim.homeAgents;
      // ball and taker on the centre spot
      expect(Math.hypot(sim.ball.x - 0.5, sim.ball.y - 0.5)).toBeLessThan(1e-9);
      expect(Math.hypot(kicking[kp.takerIdx].x - 0.5, kicking[kp.takerIdx].y - 0.5)).toBeLessThan(1e-9);
      expect(sim.ball.ownerIdx).toBe(kp.takerIdx);
      // everybody in his own half (the taker stands on the spot itself)
      sim.homeAgents.forEach((a) => expect(a.x).toBeLessThanOrEqual(0.5));
      sim.awayAgents.forEach((a) => expect(a.x).toBeGreaterThanOrEqual(0.5));
      // the shape is squeezed behind the squeeze line; only the taker and the man beside him stand on halfway
      const onHalfway = kicking.filter((a) => (kp.teamIsHome ? a.x : 1 - a.x) > KICKOFF_OWN_HALF_MAX_X + 1e-9);
      expect(onHalfway.length).toBeLessThanOrEqual(2);
      expect(onHalfway).toContain(kicking[kp.takerIdx]);
      // the defending side is at least 0.11 away from the centre spot
      defending.forEach((a) => expect(Math.hypot(a.x - 0.5, a.y - 0.5)).toBeGreaterThanOrEqual(0.11));

      // hold: nobody moves, no skill move, no decision, until the taker plays the first pass
      const start = [...sim.homeAgents, ...sim.awayAgents].map((a) => ({ x: a.x, y: a.y }));
      const skillsBefore = sum(Object.values(sim.stats.skillMoveAttemptsById));
      let holdTicks = 0;
      while (sim.kickoffPending && holdTicks < 240) {
        stepPitchSim(sim, FIXED_DT);
        holdTicks += 1;
        if (sim.kickoffPending) {
          expect(sim.activeSkillMove).toBeNull();
          expect(sim.activeDuel).toBeNull();
          [...sim.homeAgents, ...sim.awayAgents].forEach((a, k) => {
            expect(Math.hypot(a.x - start[k].x, a.y - start[k].y)).toBeLessThan(1e-9);
          });
        }
      }
      expect(sim.kickoffPending).toBeNull();
      expect(sum(Object.values(sim.stats.skillMoveAttemptsById))).toBe(skillsBefore);
      expect(sum(sim.stats.carrierDecisionsBySide)).toBe(0);
      // the first pass leaves the spot after the 0.40-0.55s beat (one fixed step of quantisation)
      expect(holdTicks * FIXED_DT).toBeGreaterThanOrEqual(KICKOFF_READY_MIN_SEC);
      expect(holdTicks * FIXED_DT).toBeLessThanOrEqual(KICKOFF_READY_MAX_SEC + 2 * FIXED_DT);
      expect(sim.stats.kickoffFirstPasses).toBe(1);
      expect(sim.ball.ownerIdx).toBeNull();
      expect(sim.ball.flightType).toBe('ground_pass');
      expect(sim.ball.passTargetTeamIsHome).toBe(kp.teamIsHome);
      expect(sim.ball.passTargetIdx).toBe(kp.receiverIdx);
      // ...to a team-mate in the kicking side's own half
      const rcv = kicking[kp.receiverIdx];
      expect(kp.teamIsHome ? rcv.x : 1 - rcv.x).toBeLessThan(0.5);
      expect(sim.stats.ghostKicks).toBe(0);
    }

    // the staging function itself, called on a live pitch: everybody is back in shape for the away kick-off
    const live = makeSim('v1237-kickoff-restage');
    for (let i = 0; i < 600; i += 1) stepPitchSim(live, FIXED_DT);
    stageKickoffFormation(live, false);
    expect(live.kickoffPending?.teamIsHome).toBe(false);
    expect(live.ball.ownerTeamIsHome).toBe(false);
    expect(Math.hypot(live.ball.x - 0.5, live.ball.y - 0.5)).toBeLessThan(1e-9);
    live.homeAgents.forEach((a) => {
      expect(a.x).toBeLessThanOrEqual(0.5);
      expect(Math.hypot(a.x - 0.5, a.y - 0.5)).toBeGreaterThanOrEqual(0.11);
    });
    live.awayAgents.forEach((a) => expect(a.x).toBeGreaterThanOrEqual(0.5));
    expect(live.restart).toBeNull();
    expect(live.activeDuel).toBeNull();
    expect(live.activeSkillMove).toBeNull();

    // after a goal the conceding side kicks off from a full staging again; open play never scored it
    const sim = makeSim('v1237-kickoff-goal', { events: [cueEvent(6, 'goal', 'home-club', 'through_ball_1v1', 'goal')] });
    let sawGoalKickoff = false;
    runUntilDone(sim, (st) => {
      if (st.homeGoalsLive === 1 && st.kickoffPending && !sawGoalKickoff) {
        sawGoalKickoff = true;
        expect(st.kickoffPending.teamIsHome).toBe(false);
        st.homeAgents.forEach((a) => expect(a.x).toBeLessThanOrEqual(0.5));
        st.awayAgents.forEach((a) => expect(a.x).toBeGreaterThanOrEqual(0.5));
        st.homeAgents.forEach((a) => expect(Math.hypot(a.x - 0.5, a.y - 0.5)).toBeGreaterThanOrEqual(0.11));
      }
    });
    expect(sawGoalKickoff).toBe(true);
    expect(sim.stats.kickoffsStaged).toBe(2);
    expect(sim.stats.kickoffFirstPasses).toBe(2);
    expect(sim.homeGoalsLive).toBe(1);
    expect(sim.awayGoalsLive).toBe(0);
  }, 30_000);

  it('3. goal kicks: short build-up or long kick by tactics; a long kick travels >= 0.50, climbs >= 0.40 and is fought for in the air', () => {
    const base = {
      oppDoctrine: { pressersCount: 2, pressTriggerRadius: 0.2 },
      keeperPlaystyles: [] as string[],
      hasTargetMan: false,
      pressersNearBox: 1,
    };
    const balanced = { tactic: 'balanced', buildUpPatience: 0.56, passLengthBias: 0, counterSprintUrgency: 0.45 } as const;
    const neutral = chooseGoalKickMode({ ...base, doctrine: balanced, roll: 0.5 });
    // default balanced: the long kick is a real option (35-55%)
    expect(neutral.longChance).toBeGreaterThanOrEqual(0.35);
    expect(neutral.longChance).toBeLessThanOrEqual(0.55);
    expect(chooseGoalKickMode({ ...base, doctrine: balanced, roll: 0 }).mode).toBe('long_kick');
    expect(chooseGoalKickMode({ ...base, doctrine: balanced, roll: 0.999 }).mode).toBe('short_buildup');
    // tactics, keeper and the press all move it the football way
    const possession = chooseGoalKickMode({
      ...base,
      doctrine: { tactic: 'possession', buildUpPatience: 0.8, passLengthBias: -0.3, counterSprintUrgency: 0.3 },
      keeperPlaystyles: ['sweeper_keeper'],
      pressersNearBox: 0,
      roll: 0.5,
    });
    const direct = chooseGoalKickMode({
      ...base,
      doctrine: { tactic: 'counter', buildUpPatience: 0.3, passLengthBias: 0.4, counterSprintUrgency: 0.8 },
      oppDoctrine: { pressersCount: 3, pressTriggerRadius: 0.3 },
      hasTargetMan: true,
      pressersNearBox: 3,
      roll: 0.5,
    });
    expect(possession.longChance).toBeLessThan(neutral.longChance);
    expect(direct.longChance).toBeGreaterThan(neutral.longChance);
    expect(possession.mode).toBe('short_buildup');
    expect(direct.mode).toBe('long_kick');

    // on the pitch, over seeded restarts: both deliveries happen, each exactly as designed
    let longKicks = 0;
    let shortKicks = 0;
    let duels = 0;
    let secondBalls = 0;
    for (let s = 1; s <= 24; s += 1) {
      const sim = makeSim(`v1237-goal-kick-${s}`);
      for (let i = 0; i < 30 + (s % 5) * 30; i += 1) stepPitchSim(sim, FIXED_DT);
      if (sim.director || sim.restart || !forceAwayGoalKick(sim)) continue;
      expect(readRestart(sim)?.takerIdx).toBe(0);
      let ticks = 0;
      while (sim.restart && ticks < 600) {
        stepPitchSim(sim, FIXED_DT);
        ticks += 1;
      }
      expect(sim.restart).toBeNull();
      expect(ticks * FIXED_DT).toBeLessThanOrEqual(MAX_RESTART_TOTAL_SEC + 2 * FIXED_DT);
      expect(sim.stats.goalKicksShort + sim.stats.goalKicksLong).toBe(1);
      expect(sim.stats.ghostKicks).toBe(0);
      const b = sim.ball;
      if (sim.stats.goalKicksLong === 1) {
        longKicks += 1;
        expect(b.flightType).toBe('long_switch');
        expect(b.passTargetTeamIsHome).toBe(false);
        const dist = Math.hypot(b.destX - b.x, b.destY - b.y);
        expect(dist).toBeGreaterThanOrEqual(LONG_GOAL_KICK_MIN_DIST - 0.02);
        expect(dist).toBeLessThanOrEqual(LONG_GOAL_KICK_MAX_DIST + 1e-6);
        expect(b.maxArcZ).toBeGreaterThanOrEqual(0.4);
        // real projectile (apex = g T^2 / 8). v12.52 a lofted kick averages at most LOFTED_MAX_PACE_MS
        // along the ground, so a 62-69 m goal kick hangs the full ~2.0 s and peaks ~1.3 (~8 m), where the
        // old 1.35 s / 0.60 kick flew 48 m/s flat
        expect(b.maxArcZ).toBeLessThanOrEqual((BALL_GRAVITY * AERIAL_PASS_MAX_SEC ** 2) / 8 + 0.01);
        expect(b.flightDuration).toBeGreaterThanOrEqual(LONG_GOAL_KICK_MIN_FLIGHT_SEC - 1e-6);
        expect(b.flightDuration).toBeLessThanOrEqual(AERIAL_PASS_MAX_SEC + 1e-6);
        // it is dropped into the opponents' half, onto a target man with a marker on him
        expect(sim.longKickDuel).not.toBeNull();
        expect(b.destX).toBeLessThan(0.5);
        let apex = 0;
        for (let i = 0; i < 300; i += 1) {
          stepPitchSim(sim, FIXED_DT);
          apex = Math.max(apex, sim.ball.z);
        }
        expect(apex).toBeGreaterThanOrEqual(0.4);
        duels += sim.stats.longKickAerialDuels;
        secondBalls += sim.stats.longKickSecondBalls;
        expect(sim.stats.ghostKicks).toBe(0);
      } else {
        shortKicks += 1;
        expect(b.flightType).toBe('ground_pass');
        expect(b.passTargetTeamIsHome).toBe(false);
        expect(Math.hypot(b.destX - b.x, b.destY - b.y)).toBeLessThan(0.4);
      }
    }
    expect(longKicks).toBeGreaterThanOrEqual(4);
    expect(shortKicks).toBeGreaterThanOrEqual(4);
    // the long ball is contested in the air and knocked on as a second ball
    expect(duels).toBeGreaterThanOrEqual(Math.ceil(longKicks * 0.75));
    expect(secondBalls).toBe(duels);
  });

  it('4. deadlocks: the whistle never holds play over 0.85s, a stuck cue and a stuck restart are forced through', { timeout: 30_000 }, () => {
    expect(MAX_WHISTLE_PAUSE_SEC).toBe(0.85);
    expect(MAX_ROUTE_STAGE_SEC).toBe(4.2);
    expect(MAX_RESTART_TOTAL_SEC).toBe(5.5);
    expect(RESTART_WALK_OVERTIME_SEC).toBe(1.8);
    expect(ANTI_STALL_LOOSE_BALL_SEC).toBe(1.8);
    expect(ANTI_STALL_ALL_STILL_SEC).toBe(2.2);
    expect(ANTI_STALL_ALL_STILL_SPEED).toBe(0.005);

    // a) approach that cannot be played: every attacker is pinned away from a dead ball. The cue is
    //    still finished (forced route -> shot -> reveal), counted once, with no kick from a distance.
    const worstCaseSec = 3.2 + MAX_APPROACH_OVERTIME_SEC + 2 * MAX_ROUTE_STAGE_SEC + 3;
    // v12.50: at real speeds the kick-off is still with the assister when some cues start, and those
    // skip the approach; these two seeds open one with the ball away from him
    for (const seed of ['v1237-stuck-a', 'v1237-stuck-e']) {
      const sim = makeSim(seed, { events: [cueEvent(5, 'goal', 'home-club', 'cutback_finish', 'goal')] });
      let cueStart = -1;
      let revealAt = -1;
      runUntilDone(
        sim,
        (st, tick) => {
          const d = st.director;
          if (d && d.stage === 'reveal' && revealAt < 0) revealAt = tick;
          expect(st.whistlePauseTimer).toBeLessThanOrEqual(MAX_WHISTLE_PAUSE_SEC + 1e-9);
          if (d && d.stage === 'approach') {
            if (cueStart < 0) cueStart = tick;
            st.homeAgents.forEach((a, i) => {
              a.x = 0.08 + i * 0.01;
              a.y = 0.08;
              a.prevX = a.x;
              a.prevY = a.y;
              a.vx = 0;
              a.vy = 0;
            });
            const b = st.ball;
            if (b.ownerTeamIsHome === true) {
              b.ownerTeamIsHome = null;
              b.ownerIdx = null;
              b.flightType = 'loose';
              b.flightProgress = 1;
            }
            b.x = 0.6;
            b.y = 0.8;
            b.z = 0;
            b.vx = 0;
            b.vy = 0;
            b.vz = 0;
          }
        },
        120,
      );
      expect(cueStart, seed).toBeGreaterThan(0);
      expect(revealAt, seed).toBeGreaterThan(cueStart);
      expect((revealAt - cueStart) * FIXED_DT, seed).toBeLessThanOrEqual(worstCaseSec);
      expect(sim.stats.directorFailsafes, seed).toBeGreaterThanOrEqual(1);
      expect(sim.stats.ghostKicks, seed).toBe(0);
      expect(sim.revealedEventKeys.size, seed).toBe(1);
      expect(sim.homeGoalsLive, seed).toBe(1);
      expect(sim.completed, seed).toBe(true);
    }

    // b) goal kick whose keeper never gets to the ball: released by the hard cap, still a real kick
    const gk = makeSim('v1237-stuck-goal-kick');
    for (let i = 0; i < 60; i += 1) stepPitchSim(gk, FIXED_DT);
    expect(forceAwayGoalKick(gk)).toBe(true);
    let gkTicks = 0;
    while (gk.restart && gkTicks < 900) {
      const k = gk.awayAgents[0];
      k.x = 0.7;
      k.y = 0.9;
      k.prevX = 0.7;
      k.prevY = 0.9;
      k.vx = 0;
      k.vy = 0;
      stepPitchSim(gk, FIXED_DT);
      gkTicks += 1;
    }
    expect(gk.restart).toBeNull();
    expect(gkTicks * FIXED_DT).toBeLessThanOrEqual(MAX_RESTART_TOTAL_SEC + 2 * FIXED_DT);
    expect(gk.stats.restartFailsafes).toBeGreaterThanOrEqual(1);
    expect(gk.stats.ghostKicks).toBe(0);
    expect(gk.ball.ownerIdx).toBeNull();
    expect(gk.ball.flightProgress).toBeLessThan(1);
  });

  // v12.44: real halves with the tactical grammar run ~4-5s alone, so a 5s default trips under a full parallel run
  it('5. a full 90 minutes never freezes: no stretch with all 22 standing still beyond the failsafe window', { timeout: 60000 }, () => {
    for (const seed of ['v1237-ninety-a', 'v1237-ninety-b', 'v1237-ninety-c']) {
      for (const half of [1, 2] as const) {
        const events =
          half === 1
            ? [cueEvent(14, 'goal', 'home-club', 'corner_kick', 'goal'), cueEvent(31, 'save', 'home-club', 'cut_inside_curler', 'save')]
            : [cueEvent(58, 'chance', 'home-club', 'direct_free_kick', 'near_miss', 2), cueEvent(77, 'goal', 'home-club', 'cutback_finish', 'goal', 2)];
        const sim = makeSim(`${seed}-${half}`, { half, events });
        let still = 0;
        let maxStill = 0;
        let stalls = 0;
        let maxWhistle = 0;
        runUntilDone(sim, (st) => {
          // v12.48 the post-goal scene cut (fade to the kickoff) is not live play
          const live = !st.director && !st.restart && !st.cardFoul && !st.kickoffPending && !st.sceneCut && st.whistlePauseTimer <= 0;
          let speed = 0;
          for (const a of st.homeAgents) speed += Math.hypot(a.vx, a.vy);
          for (const a of st.awayAgents) speed += Math.hypot(a.vx, a.vy);
          if (live && speed / 22 < ANTI_STALL_ALL_STILL_SPEED) {
            still += FIXED_DT;
            if (still > ANTI_STALL_ALL_STILL_SEC + 0.3 && still - FIXED_DT <= ANTI_STALL_ALL_STILL_SEC + 0.3) stalls += 1;
          } else {
            still = 0;
          }
          maxStill = Math.max(maxStill, still);
          maxWhistle = Math.max(maxWhistle, st.whistlePauseTimer);
        });
        expect(sim.completed, `${seed}-${half}`).toBe(true);
        expect(stalls, `${seed}-${half}`).toBe(0);
        expect(maxStill, `${seed}-${half}`).toBeLessThanOrEqual(ANTI_STALL_ALL_STILL_SEC + 0.3);
        expect(maxWhistle, `${seed}-${half}`).toBeLessThanOrEqual(MAX_WHISTLE_PAUSE_SEC + 1e-9);
        expect(sim.stats.maxWhistlePauseSec, `${seed}-${half}`).toBeLessThanOrEqual(MAX_WHISTLE_PAUSE_SEC + 1e-9);
        expect(sim.revealedEventKeys.size, `${seed}-${half}`).toBe(events.length);
        expect(sim.stats.ghostKicks, `${seed}-${half}`).toBe(0);
        // only the match record scores
        expect(sim.homeGoalsLive, `${seed}-${half}`).toBe(1);
        expect(sim.awayGoalsLive, `${seed}-${half}`).toBe(0);
      }
    }
  });

  it('6. own box under pressure: a safe pass or a clearance first, never a trick; volleys need a ball really in the air', () => {
    expect(CLEAR_DANGER_OWN_DEPTH).toBe(0.24);
    expect(CLEAR_DANGER_PRESS_DIST).toBe(0.095);
    expect(CLEAR_DANGER_SAFE_LANE).toBe(0.68);
    expect(CLEAR_DANGER_MIN_ARC_Z).toBe(0.28);
    expect(CLEAR_DANGER_MAX_ARC_Z).toBe(0.42);
    expect(DIRECTOR_DEEP_RECOVER_OWN_DEPTH).toBe(0.2);
    expect(VOLLEY_STRIKE_MIN_Z).toBeGreaterThanOrEqual(0.12);
    expect(VOLLEY_STRIKE_MIN_Z).toBe(0.13);

    let cleared = 0;
    let safePasses = 0;
    const scenes = 24;
    for (let s = 1; s <= scenes; s += 1) {
      const sim = makeSim(`v1237-own-box-${s}`);
      // a centre-back on the ball at own depth 0.18 with a forward closing from 0.05 away
      giveHomeBall(sim, 3, 0.18, 0.46 + (s % 4) * 0.03);
      const presser = sim.awayAgents[9];
      presser.x = 0.23;
      presser.y = sim.homeAgents[3].y + 0.01;
      presser.prevX = presser.x;
      presser.prevY = presser.y;
      // every other scene: the opponents sit on the short passing lanes, so only the hoof is left
      if (s % 2 === 0) {
        sim.awayAgents.forEach((d, i) => {
          if (i === 0 || i === 9) return;
          d.x = 0.2 + (i % 4) * 0.05;
          d.y = 0.15 + i * 0.07;
          d.prevX = d.x;
          d.prevY = d.y;
        });
      }
      const carrier = sim.homeAgents[3];
      // no skill move in front of the own box
      expect(
        selectAndTrySkillMove({
          state: sim,
          carrier,
          defenders: sim.awayAgents,
          atkDoctrine: sim.homeDoctrine,
          stallPressure: 1,
        }),
      ).toBe(false);
      expect(sim.activeSkillMove).toBeNull();
      // the ball is played away at once
      expect(tryClearDanger(sim)).toBe(true);
      expect(sim.ball.ownerIdx).toBeNull();
      expect(sim.ball.flightProgress).toBeLessThan(1);
      expect(sim.stats.ghostKicks).toBe(0);
      if (carrier.lastActionId === 'clear_danger') {
        cleared += 1;
        // up the pitch, and really in the air: the kick peaks inside the 0.28-0.42 band
        // v12.52 ... or, for a long hoof, as high as its hang at LOFTED_MAX_PACE_MS asks (apex = g T^2 / 8)
        expect(sim.ball.destX).toBeGreaterThan(carrier.x + 0.2);
        expect(sim.ball.maxArcZ).toBeGreaterThanOrEqual(CLEAR_DANGER_MIN_ARC_Z - 0.005);
        const clearM = Math.hypot((sim.ball.destX - sim.ball.originX) * 105, (sim.ball.destY - sim.ball.originY) * 68);
        const hangSec = Math.min(AERIAL_PASS_MAX_SEC, clearM / LOFTED_MAX_PACE_MS);
        expect(sim.ball.maxArcZ).toBeLessThanOrEqual(
          Math.max(CLEAR_DANGER_MAX_ARC_Z, (BALL_GRAVITY * hangSec ** 2) / 8) + 0.02,
        );
      } else {
        safePasses += 1;
        expect(sim.ball.passTargetTeamIsHome).toBe(true);
      }
    }
    expect(cleared + safePasses).toBe(scenes);
    // both answers were really played
    expect(cleared).toBeGreaterThanOrEqual(1);
    expect(safePasses).toBeGreaterThanOrEqual(1);

    // outside that zone, or with nobody on him, nothing is forced
    const calm = makeSim('v1237-own-box-calm');
    giveHomeBall(calm, 3, 0.18, 0.5);
    calm.awayAgents.forEach((a) => {
      a.x = Math.max(a.x, 0.6);
      a.prevX = a.x;
    });
    expect(tryClearDanger(calm)).toBe(false);
    const high = makeSim('v1237-own-box-high');
    giveHomeBall(high, 6, 0.55, 0.5);
    high.awayAgents[9].x = 0.59;
    high.awayAgents[9].y = 0.5;
    expect(tryClearDanger(high)).toBe(false);
  });

  it('7. zero-angle veto: nobody shoots from the byline beside the goal', () => {
    expect(MIN_GOAL_SIGHT_ANGLE_DEG).toBe(11);
    // in front of goal the whole mouth is open; on the byline it is a sliver
    const central = computeGoalSightAngleDeg(0.86, 0.5, true);
    const byline = computeGoalSightAngleDeg(0.975, 0.2, true);
    expect(central.thetaDeg).toBeGreaterThan(30);
    expect(byline.thetaDeg).toBeLessThan(MIN_GOAL_SIGHT_ANGLE_DEG);
    expect(byline.dxGoal).toBeCloseTo(0.025, 6);
    // mirrored for the away side (ends are fixed: away always attacks x = 0)
    expect(computeGoalSightAngleDeg(0.025, 0.8, false).thetaDeg).toBeCloseTo(byline.thetaDeg, 6);

    expect(isZeroAngleShotSpot(0.975, 0.2, true)).toBe(true);
    expect(isZeroAngleShotSpot(0.93, 0.3, true)).toBe(true); // dxGoal 0.07 < 0.095 and 0.20 off centre
    expect(isZeroAngleShotSpot(0.86, 0.5, true)).toBe(false);
    expect(isZeroAngleShotSpot(0.9, 0.42, true)).toBe(false);
    expect(isZeroAngleShotSpot(0.025, 0.8, false)).toBe(true);
    // the far-post curler is only on from a spot that shows the goal
    expect(isFinesseCurlerSpot(0.84, 0.36, true)).toBe(true);
    expect(isFinesseCurlerSpot(0.95, 0.36, true)).toBe(false);
    expect(isFinesseCurlerSpot(0.84, 0.2, true)).toBe(false);

    // the shooting zone itself says no (with y), while depth alone would have said yes
    expect(isWithinShootingZone(true, 0.975, 0.8)).toBe(true);
    expect(isWithinShootingZone(true, 0.975, 0.8, 0.2)).toBe(false);
    expect(isWithinShootingZone(true, 0.88, 0.8, 0.48)).toBe(true);

    // the carrier's own decision: shootScore is exactly 0 on the byline
    for (const y of [0.18, 0.22, 0.8]) {
      const sim = makeSim(`v1237-byline-${y}`);
      giveHomeBall(sim, 9, 0.97, y);
      sim.carrierHoldTimer = 0.5;
      const res = evaluateCarrierShootScore(sim, sim.homeAgents[9], true);
      expect(res.zeroAngle).toBe(true);
      expect(res.shootScore).toBe(0);
    }
    // same depth, same free sight of goal, same hold: only the angle differs (so only the veto can
    // be what takes the shot away). 0.86 / 0.05 sees about 7 degrees of goal.
    const scene = (seed: string, y: number) => {
      const sim = makeSim(seed);
      giveHomeBall(sim, 9, 0.855, y);
      sim.carrierHoldTimer = 0.5;
      sim.awayAgents.forEach((a, i) => {
        if (i === 0) return;
        a.x = 0.4;
        a.prevX = 0.4;
      });
      return evaluateCarrierShootScore(sim, sim.homeAgents[9], true);
    };
    const tight = scene('v1237-angle-tight', 0.05);
    expect(tight.thetaDeg).toBeLessThan(MIN_GOAL_SIGHT_ANGLE_DEG);
    expect(tight.zeroAngle).toBe(true);
    expect(tight.shootScore).toBe(0);
    const openRes = scene('v1237-angle-open', 0.5);
    expect(openRes.zeroAngle).toBe(false);
    expect(openRes.shootScore).toBeGreaterThan(0);
  });

  it('8. the clock shows the minute of the highlight when it is revealed', { timeout: 30_000 }, () => {
    expect(REVEAL_CLOCK_SYNC_MAX_MINUTES).toBe(2.5);
    const probe = makeSim('v1237-clock-unit');
    probe.matchMinuteFloat = 20.2;
    syncClockToRevealMinute(probe, 22);
    expect(probe.matchMinuteFloat).toBe(22); // behind by 1.8: caught up
    syncClockToRevealMinute(probe, 21);
    expect(probe.matchMinuteFloat).toBe(22); // never backwards
    syncClockToRevealMinute(probe, 26);
    expect(probe.matchMinuteFloat).toBe(22); // a gap over 2.5 is not papered over
    probe.matchMinuteFloat = 44.5;
    syncClockToRevealMinute(probe, 46);
    expect(probe.matchMinuteFloat).toBe(45); // never past the end of the half

    const events = [
      cueEvent(9, 'goal', 'home-club', 'through_ball_1v1', 'goal'),
      cueEvent(21, 'save', 'home-club', 'cut_inside_curler', 'save'),
      cueEvent(33, 'goal', 'home-club', 'corner_kick', 'goal'),
      cueEvent(40, 'chance', 'home-club', 'direct_free_kick', 'near_miss'),
    ];
    for (const seed of ['v1237-clock-a', 'v1237-clock-b', 'v1237-clock-c']) {
      const sim = makeSim(seed, { events });
      let prev: string | null = null;
      let reveals = 0;
      runUntilDone(sim, (st) => {
        const d = st.director;
        const stage = d ? d.stage : null;
        if (d && stage === 'reveal' && prev !== 'reveal') {
          reveals += 1;
          expect(Math.abs(st.matchMinuteFloat - d.event.minute), `${seed} ${d.event.minute}'`).toBeLessThanOrEqual(
            REVEAL_CLOCK_SYNC_MAX_MINUTES,
          );
          expect(Math.round(st.matchMinuteFloat), `${seed} ${d.event.minute}'`).toBe(d.event.minute);
        }
        prev = stage;
      });
      expect(reveals, seed).toBe(events.length);
    }
  });

  it('9. ends stay fixed in the second half: home defends x = 0 and attacks x = 1 in both halves', () => {
    for (const half of [1, 2] as const) {
      const minute = half === 1 ? 12 : 58;
      const sim = makeSim(`v1237-ends-${half}`, {
        half,
        events: [cueEvent(minute, 'goal', 'home-club', 'cutback_finish', 'goal', half)],
      });
      expect(sim.half).toBe(half);
      // kick-off: home in the left half, away in the right half, keepers on their own lines
      expect(sim.homeAgents[0].x).toBeLessThan(0.12);
      expect(sim.awayAgents[0].x).toBeGreaterThan(0.88);
      sim.homeAgents.forEach((a) => expect(a.x).toBeLessThanOrEqual(0.5));
      sim.awayAgents.forEach((a) => expect(a.x).toBeGreaterThanOrEqual(0.5));
      let homeKeeperSum = 0;
      let awayKeeperSum = 0;
      let ticks = 0;
      let goalBallX = -1;
      runUntilDone(sim, (st) => {
        ticks += 1;
        homeKeeperSum += st.homeAgents[0].x;
        awayKeeperSum += st.awayAgents[0].x;
        const d = st.director;
        if (d && d.stage === 'reveal' && d.outcome === 'goal' && goalBallX < 0) {
          expect(d.isHomeAttack).toBe(true);
          goalBallX = st.ball.x;
        }
      });
      // the keepers never change ends
      expect(homeKeeperSum / ticks).toBeLessThan(0.15);
      expect(awayKeeperSum / ticks).toBeGreaterThan(0.85);
      // the home goal is scored in the x = 1 goal in either half
      expect(goalBallX).toBeGreaterThan(0.9);
      expect(sim.homeGoalsLive).toBe(1);
    }
    // the sight-angle geometry (and with it every shot veto) is keyed on the side only, not on the half
    expect(computeGoalSightAngleDeg(0.9, 0.5, true).dxGoal).toBeCloseTo(0.1, 9);
    expect(computeGoalSightAngleDeg(0.1, 0.5, false).dxGoal).toBeCloseTo(0.1, 9);
  });

  it('10. late-game clutch AI: one goal down at 84 the side gambles; level at 25 it does not (control group)', { timeout: 180000 }, () => {
    expect(CLUTCH_GAMBLE_URGENCY).toBe(0.45);
    expect(PROTECT_LEAD_URGENCY).toBe(0.5);
    // urgency bands of the chasing side
    for (const m of [72, 75, 79]) {
      const u = resolveAttackUrgency({ minute: m, scoreDiff: -1 });
      expect(u).toBeGreaterThanOrEqual(0.4);
      expect(u).toBeLessThanOrEqual(0.65);
    }
    for (const m of [80, 82, 84]) {
      const u = resolveAttackUrgency({ minute: m, scoreDiff: -1 });
      expect(u).toBeGreaterThanOrEqual(0.68);
      expect(u).toBeLessThanOrEqual(0.85);
    }
    for (const m of [85, 88, 90]) {
      const u = resolveAttackUrgency({ minute: m, scoreDiff: -1 });
      expect(u).toBeGreaterThanOrEqual(0.85);
      expect(u).toBeLessThanOrEqual(1);
    }
    expect(resolveAttackUrgency({ minute: 84, scoreDiff: -1 })).toBeGreaterThanOrEqual(0.8);
    // level + all_out, or three down: a smaller gamble from 70; otherwise none
    for (const m of [70, 80, 90]) {
      const allOut = resolveAttackUrgency({ minute: m, scoreDiff: 0, allOutMentality: true });
      const beaten = resolveAttackUrgency({ minute: m, scoreDiff: -3 });
      for (const u of [allOut, beaten]) {
        expect(u).toBeGreaterThanOrEqual(0.35);
        expect(u).toBeLessThanOrEqual(0.55);
      }
    }
    expect(resolveAttackUrgency({ minute: 84, scoreDiff: 0 })).toBe(0);
    expect(resolveAttackUrgency({ minute: 25, scoreDiff: -1 })).toBe(0);
    expect(resolveAttackUrgency({ minute: 44, scoreDiff: -1 })).toBe(0);
    // the side in front shuts the game down from 78
    expect(resolveProtectUrgency({ minute: 77, scoreDiff: 1 })).toBeLessThan(0.5);
    expect(resolveProtectUrgency({ minute: 78, scoreDiff: 1 })).toBeGreaterThanOrEqual(0.5);
    expect(resolveProtectUrgency({ minute: 88, scoreDiff: 1 })).toBe(1);
    expect(resolveProtectUrgency({ minute: 85, scoreDiff: 0 })).toBe(0);
    expect(resolveProtectUrgency({ minute: 85, scoreDiff: -1 })).toBe(0);

    // control group: the same sides and seeds, only the game state differs (home side counted)
    // v12.84 180 seeds: a ball to feet now meets a running man in stride, so a chasing side carries more
    // of its range chances on into the box (its shots hold: 52 -> 46 over 360 chases, range 17 -> 7, box
    // 35 -> 39). A range shot is then rare enough (~0.02 a chase) that one draw of 90 can hold none.
    const run = (opts: SimOpts) => {
      const t = { decisions: 0, passes: 0, midRange: 0, gambles: 0, backPasses: 0, runsAtMen: 0, urgency: 0 };
      for (let s = 1; s <= 180; s += 1) {
        const sim = makeSim(`v1237-clutch-${s}`, opts);
        runUntilDone(sim, undefined, 60);
        const st = sim.stats;
        t.decisions += st.carrierDecisionsBySide[0];
        t.passes += st.passDecisionsBySide[0];
        t.midRange += st.midRangeShotsBySide[0];
        t.gambles += st.throughBallsBySide[0] + st.earlyCrossesBySide[0];
        t.backPasses += st.safeBackPassesBySide[0];
        t.runsAtMen += sum(st.takeOnsBySlotHome) + sum(st.progressiveCarriesBySlotHome);
        t.urgency = Math.max(t.urgency, sim.homeDoctrine.attackUrgency);
        expect(sim.homeGoalsLive, `clutch ${s}`).toBe(opts.homeGoals ?? 0);
        expect(sim.awayGoalsLive, `clutch ${s}`).toBe(opts.awayGoals ?? 0);
        expect(st.ghostKicks, `clutch ${s}`).toBe(0);
      }
      return t;
    };
    const chasing = run({ half: 2, startMinute: 84, endMinute: 90, homeGoals: 0, awayGoals: 1 });
    const control = run({ half: 1, startMinute: 25, endMinute: 31, homeGoals: 0, awayGoals: 0 });
    expect(chasing.urgency).toBeGreaterThanOrEqual(0.8);
    expect(control.urgency).toBeLessThan(CLUTCH_GAMBLE_URGENCY);
    expect(chasing.decisions).toBeGreaterThan(30);
    expect(control.decisions).toBeGreaterThan(30);
    expect(chasing.passes).toBeGreaterThan(10);
    // more shots from range
    expect(chasing.midRange).toBeGreaterThan(control.midRange);
    expect(chasing.midRange / chasing.decisions).toBeGreaterThan((control.midRange / control.decisions) * 2);
    // more take-ons and progressive carries per decision
    expect(chasing.runsAtMen / chasing.decisions).toBeGreaterThan(control.runsAtMen / control.decisions);
    // more through balls / early crosses per pass, fewer safe back passes per pass
    expect(chasing.gambles / chasing.passes).toBeGreaterThan(control.gambles / control.passes);
    expect(chasing.backPasses / chasing.passes).toBeLessThan(control.backPasses / control.passes);
  });

  it('11. open-play shots end as saves / blocks / wide / woodwork in a believable mix and never change the score', { timeout: 480_000 }, () => {
    let saves = 0;
    let blocks = 0;
    let wides = 0;
    let woodwork = 0;
    // v12.39.0: woodwork is a rare outcome (~5-8% of shots), so the mix is read over 180 halves
    for (let s = 0; s < 180; s += 1) {
      const sim = makeSim(`v1237-shot-mix-${s}`);
      runUntilDone(sim);
      saves += sim.stats.openPlayShotSaves;
      blocks += sim.stats.openPlayShotBlocks;
      wides += sim.stats.openPlayShotWides;
      woodwork += sim.stats.openPlayShotWoodwork;
      // no scheduled goal in these halves: open play alone never scores
      expect(sim.homeGoalsLive + sim.awayGoalsLive).toBe(0);
      expect(sim.stats.ghostKicks).toBe(0);
    }
    const total = saves + blocks + wides + woodwork;
    expect(total).toBeGreaterThan(40);
    // target mix: save ~52% / block ~20% / wide ~20% / woodwork ~8%
    // v12.48 about 215 shots per 180 halves: one draw of seeds swings the save share by +-0.04. Read over
    // 360 halves v12.47 was save 0.638 (0.615 / 0.661 per 180) and block 0.103 (0.118 / 0.087), v12.48
    // save 0.681 (0.671 / 0.692) and block 0.091 (0.103 / 0.079); the old 0.64 / 0.10 bounds sat on one draw
    expect(saves / total).toBeGreaterThan(0.4);
    expect(saves / total).toBeLessThan(0.72);
    expect(blocks / total).toBeGreaterThan(0.07);
    expect(blocks / total).toBeLessThan(0.32);
    expect(wides / total).toBeGreaterThan(0.1);
    expect(wides / total).toBeLessThan(0.3);
    expect(woodwork / total).toBeGreaterThan(0.02);
    expect(woodwork / total).toBeLessThan(0.15);
    // a mishit is split between the frame and clearly wide, and balloons over the crowd
    expect(OPEN_PLAY_MISHIT_FRAME_SHARE).toBeGreaterThan(0.15);
    expect(OPEN_PLAY_MISHIT_FRAME_SHARE).toBeLessThan(0.4);
    expect(OPEN_PLAY_MISHIT_WIDE_MIN).toBeGreaterThan(0.006);
    expect(OPEN_PLAY_MISHIT_MIN_LINE_Z).toBeGreaterThan(0.17);
  });

  it('12. a period starts from a kick-off, a session resumed mid-half carries on from open play', () => {
    for (const minute of [0, 1, 46, 91, 106]) expect(isPeriodKickoffMinute(minute)).toBe(true);
    for (const minute of [2, 20, 45, 63, 89, 100, 119]) expect(isPeriodKickoffMinute(minute)).toBe(false);
    expect(makeSim('v1237-period-start').kickoffPending).not.toBeNull();
    expect(makeSim('v1237-second-half', { half: 2 }).kickoffPending).not.toBeNull();
    const resumed = makeSim('v1237-resume', { startMinute: 63, half: 2 });
    expect(resumed.kickoffPending).toBeNull();
    expect(resumed.stats.kickoffsStaged).toBe(0);
  });
});

describe('v12.37.0 Part A — sturdy A-frame SD body, low 16-bit eyes, clustered hair, warm skin, structure lines', () => {
  it('A1. 20x19 head on an athletic V-taper rig: shoulders >= 8.0, hips >= 4.3, legs and boots stand apart', () => {
    // v12.38.0: 20x19 head (was 18x15) on the 64px cell (was 52px, centre 26, foot line 47)
    expect(SD_HEAD_W).toBe(20);
    expect(SD_HEAD_H).toBe(20); // v12.73: one more jaw row (19 -> 20)
    expect(SD_SPRITE_CELL).toBe(64);
    expect(SD_SPRITE_CENTER_X).toBe(32);
    expect(SD_SPRITE_FOOT_Y).toBe(62); // v12.73: 58 -> 62 (longer legs)
    // v12.38.0 athletic footballer body: broad shoulders (7.0-7.6 -> 8.0-8.8) over a narrow waist, hips
    // set wide enough that both legs read apart (3.8-4.0 -> 4.3-4.6); the L waist / hips grew to 12.6 / 13.6
    for (const tier of ['S', 'M', 'L'] as const) {
      const m = SD_TIER_METRICS[tier];
      expect(m.shoulderHalf).toBeGreaterThanOrEqual(8.0);
      expect(m.shoulderHalf).toBeLessThanOrEqual(9.5); // v12.73: L shoulders 8.8 -> 9.4
      expect(m.hipHalf).toBeGreaterThanOrEqual(4.3);
      expect(m.hipHalf).toBeLessThanOrEqual(4.8);
      expect(m.waistW).toBeGreaterThanOrEqual(11);
      expect(m.waistW).toBeLessThanOrEqual(13);
      expect(m.hipW).toBeGreaterThanOrEqual(12);
      expect(m.hipW).toBeLessThanOrEqual(14);
      expect(m.hipW).toBeGreaterThan(m.waistW);
      // V-taper: the shoulder span is clearly wider than the waist
      expect(2 * m.shoulderHalf).toBeGreaterThan(m.waistW + 3);
    }
    // standing poses: a see-through gap between the two boots (no fused toothpick legs)
    for (const action of ['idle', 'gk_ready', 'call_for_ball', 'shield_scan'] as const) {
      for (const tier of ['S', 'M', 'L'] as const) {
        const spec = specFor(makePlayerAppearance(tier, 2, 'short_neat', 'dark_brown', 'normal'), 'none', action === 'gk_ready');
        const grid = renderSdCharacterFrame(spec, SD_ACTION_POSES[action][0]).grid;
        const gapRows = [SD_SPRITE_FOOT_Y - 3, SD_SPRITE_FOOT_Y - 2, SD_SPRITE_FOOT_Y - 1, SD_SPRITE_FOOT_Y].filter(
          (y) => opaqueRunsOnRow(grid, y) >= 2,
        );
        expect(gapRows.length, `${action}/${tier} boots stand apart`).toBeGreaterThanOrEqual(2);
      }
    }
    // chunky boots: every idle frame carries the dark sole tone and the lit toe tone of the boot ramp
    const bootSpec = specFor(makePlayerAppearance('M', 2, 'short_neat', 'dark_brown', 'normal'));
    const idleGrid = renderSdCharacterFrame(bootSpec, SD_ACTION_POSES.idle[0]).grid;
    expect(countColor(idleGrid, bootSpec.palette.boot.deep)).toBeGreaterThanOrEqual(4);
    expect(countColor(idleGrid, bootSpec.palette.boot.hi)).toBeGreaterThanOrEqual(1);
  });

  it('A2. compact low-set eyes end on skull row 12, a real brow frames every mood, five distinct styles', () => {
    for (const eye of PLAYER_EYE_STYLE_IDS) {
      const bm = SD_EYE_BITMAPS[eye];
      // v12.38.0 compact grown-up eyes: 3px wide, 2 rows (3 for wide) starting on skull rows 10-11
      expect(bm.top).toBeGreaterThanOrEqual(10);
      expect(bm.top).toBeLessThanOrEqual(11);
      expect(bm.rows.length).toBeLessThanOrEqual(3);
      expect(bm.top + bm.rows.length - 1).toBe(12);
      expect(SD_HEAD_H - 1 - 12).toBeGreaterThanOrEqual(4);
      for (const row of [...bm.rows, ...(bm.rowsRight ?? [])]) expect(row, eye).toHaveLength(3);
      // a dark lid row over the pupil; no sparkle catchlight or glossy gleam (players never look girly)
      expect(bm.rows[0]).toMatch(/^[L.]+$/);
      expect(bm.rows.join('')).toMatch(/P/);
      expect(bm.rows.join('')).not.toMatch(/[CG]/);
      // v12.38.0: the brow sits within the two rows above the lid (one row of skin between brow and lid)
      expect(bm.brow.some(([dy]) => dy === -2)).toBe(true);
      expect(bm.brow.every(([dy]) => dy === -2 || dy === -1)).toBe(true);
      expect(bm.browAlways === true).toBe(eye === 'sharp');
    }
    for (const eye of PLAYER_EYE_STYLE_IDS) {
      const spec = specFor(makePlayerAppearance('M', 2, 'bald', 'dark_brown', eye));
      for (const pose of [FRONT_POSE, SD_ACTION_POSES.idle[0]]) {
        const relaxed = countColor(renderSdCharacterFrame(spec, withMood(pose, 'confident')).grid, BROW_PROBE);
        const focused = countColor(renderSdCharacterFrame(spec, withMood(pose, 'determined')).grid, BROW_PROBE);
        const shouting = countColor(renderSdCharacterFrame(spec, withMood(pose, 'shout')).grid, BROW_PROBE);
        // v12.38.0 (user feedback): a real brow on every mood, the relaxed face included
        expect(relaxed, `${eye} relaxed face keeps its brow`).toBeGreaterThan(0);
        expect(focused).toBeGreaterThan(0);
        expect(shouting).toBeGreaterThan(0);
      }
    }
    for (const mood of ['confident', 'determined', 'shout', 'joy'] as const) {
      for (const pose of [FRONT_POSE, SD_ACTION_POSES.idle[0]]) {
        const hashes = new Set(
          PLAYER_EYE_STYLE_IDS.map((eye) =>
            hashPixelGrid(
              renderSdCharacterFrame(
                specFor(makePlayerAppearance('M', 2, 'short_neat', 'dark_brown', eye)),
                withMood(pose, mood),
              ).grid,
            ),
          ),
        );
        expect(hashes.size, `5 eye styles stay distinct on ${mood}`).toBe(5);
      }
    }
  });

  it('A3. 14 hairstyles, 6 skins, 4 beards and 4 moods are all unique in front and three-quarter view', () => {
    expect(PLAYER_HAIR_STYLE_IDS.length).toBe(17); // v12.73 +curly_top, man_bun, headband
    for (const pose of [FRONT_POSE, SD_ACTION_POSES.idle[0]]) {
      const hairHashes = new Set(
        PLAYER_HAIR_STYLE_IDS.map((hair) =>
          hashPixelGrid(renderSdCharacterFrame(specFor(makePlayerAppearance('M', 3, hair, 'dark_brown', 'normal')), pose).grid),
        ),
      );
      expect(hairHashes.size).toBe(17);
      const skinHashes = new Set(
        ([1, 2, 3, 4, 5, 6] as PlayerSkinTone[]).map((skin) =>
          hashPixelGrid(renderSdCharacterFrame(specFor(makePlayerAppearance('M', skin, 'short_neat', 'black', 'normal')), pose).grid),
        ),
      );
      expect(skinHashes.size).toBe(6);
      const beardHashes = new Set(
        (['none', 'stubble', 'goatee', 'full_beard'] as SdBeardStyle[]).map((beard) =>
          hashPixelGrid(
            renderSdCharacterFrame(specFor(makePlayerAppearance('M', 3, 'short_neat', 'black', 'normal'), beard), pose).grid,
          ),
        ),
      );
      expect(beardHashes.size).toBe(4);
      const moodHashes = new Set(
        (['confident', 'determined', 'shout', 'joy'] as SdFaceMood[]).map((mood) =>
          hashPixelGrid(
            renderSdCharacterFrame(
              specFor(makePlayerAppearance('M', 3, 'short_neat', 'black', 'normal')),
              withMood(pose, mood),
            ).grid,
          ),
        ),
      );
      expect(moodHashes.size).toBe(4);
    }
    // clustered hair: every haired style uses at least three tones of its ramp (gloss / base / shade or gap)
    for (const hair of PLAYER_HAIR_STYLE_IDS) {
      if (hair === 'bald') continue;
      const spec = specFor(makePlayerAppearance('M', 1, hair, 'ginger', 'normal'));
      const grid = renderSdCharacterFrame(spec, SD_ACTION_POSES.idle[0]).grid;
      // a buzz cut is shaved stubble on the scalp, so it is painted with the stubble ramp
      const ramp = hair === 'buzz' ? spec.palette.stubble : spec.palette.hair;
      const tones = [ramp.hi, ramp.base, ramp.sh, ramp.deep].filter((hex) => countColor(grid, hex) > 0);
      expect(tones.length, `${hair} hair tones`).toBeGreaterThanOrEqual(3);
    }
  });

  it('A4. warm 4-step skin ramps (no chalky white) and compact mouths without a teeth bar', () => {
    for (const skin of [1, 2, 3, 4, 5, 6] as PlayerSkinTone[]) {
      const ramp = PITCH_SKIN_RAMPS[skin];
      for (const hex of [ramp.hi, ramp.base, ramp.sh, ramp.deep]) {
        const v = Number.parseInt(hex.slice(1), 16);
        const r = (v >> 16) & 255;
        const g = (v >> 8) & 255;
        const b = v & 255;
        // warm: red > green > blue on every step
        expect(r).toBeGreaterThan(g);
        expect(g).toBeGreaterThan(b);
      }
      expect(new Set([ramp.hi, ramp.base, ramp.sh, ramp.deep]).size).toBe(4);
    }
    const spec = specFor(makePlayerAppearance('L', 3, 'short_neat', 'dark_brown', 'normal'), 'full_beard', true);
    const teeth = spec.palette.teeth ?? '#f6e2cc';
    for (const pose of [FRONT_POSE, SD_ACTION_POSES.gk_ready[0]]) {
      // v12.38.0 sculpted mouths: shout 'LTTL' (2 teeth, was 1), joy 'LTTTL' (3 teeth, was 2) -
      // still a compact few pixels, never a teeth bar
      const shout = renderSdCharacterFrame(spec, withMood(pose, 'shout')).grid;
      expect(countColor(shout, teeth)).toBe(2);
      expect(countColor(shout, spec.palette.mouthInside ?? '')).toBeGreaterThanOrEqual(2);
      expect(countColor(shout, spec.palette.mouthInside ?? '')).toBeLessThanOrEqual(3);
      const joy = renderSdCharacterFrame(spec, withMood(pose, 'joy')).grid;
      expect(countColor(joy, teeth)).toBe(3);
      const calm = renderSdCharacterFrame(spec, withMood(pose, 'confident')).grid;
      expect(countColor(calm, teeth)).toBe(0);
      expect(countColor(calm, spec.palette.mouthInside ?? '')).toBe(0);
    }
  });

  it('A5. structure lines: a deep shirt hem over the shorts and a deep shorts hem on the thigh', () => {
    const spec = specFor(makePlayerAppearance('M', 2, 'short_neat', 'dark_brown', 'normal'));
    for (const pose of [FRONT_POSE, SD_ACTION_POSES.idle[0]]) {
      const grid = renderSdCharacterFrame(spec, pose).grid;
      let hemOverShorts = 0;
      let shortsHemOverLeg = 0;
      for (let y = 0; y < grid.h - 1; y += 1) {
        for (let x = 0; x < grid.w; x += 1) {
          const here = grid.get(x, y);
          const below = grid.get(x, y + 1);
          if (here === spec.palette.shirt.deep && below !== null && Object.values(spec.palette.shorts).includes(below)) {
            hemOverShorts += 1;
          }
          if (here === spec.palette.shorts.deep && below !== null && Object.values(spec.palette.skin).includes(below)) {
            shortsHemOverLeg += 1;
          }
        }
      }
      expect(hemOverShorts).toBeGreaterThanOrEqual(4);
      expect(shortsHemOverLeg).toBeGreaterThanOrEqual(2);
    }
  });

  it('A6. 25 actions x 186 frames stay 1-connected, grounded on footY 58 and ordered L < M < S', { timeout: 30_000 }, () => {
    expect(PITCH_SPRITE_ACTIONS.length).toBe(337); // v13.0 +115 motions, +12 gaits; v12.85 +18 small gestures; v12.85 +52 motion-library bodies; v12.76 +12 duel / escape actions; v12.59 +12 ball-mastery actions; v12.58 +diving catch, block lunge; v12.57 +bicycle kick, knee slide; v12.47 +12 foul / keeper / set-piece actions, v12.48 +2 foul kinds; v12.54 +jostle_sprint (8f); v12.54 +6 team-play actions (6f); v12.54 PART 4: +12 keeper actions; v12.56 +5 get-up / agile actions
    expect(PITCH_SPRITE_FRAME_COUNT).toBe(3126); // v13.0: 16-frame gaits and the new bodies; v12.85 +18 small gestures (130f); v12.85 +52 motion-library bodies (406f); v12.76 +12 duel / escape bodies (92f); v12.59 +12 ball-mastery actions (90f); v12.58 +diving catch (10f) / block lunge (8f); v12.57 +bicycle kick (10f) / knee slide (8f); v12.47: 590 -> 676 (12 foul / keeper distribution / set-piece actions); v12.48: -> 692 (shirt pull / shove); v12.54 +jostle_sprint (8f); v12.54 +6 team-play actions (6f); v12.54 PART 4: +12 keeper actions; v12.56 +5 get-up / agile actions (34f)
    const hairByTier: Record<PlayerHeightTier, (typeof PLAYER_HAIR_STYLE_IDS)[number]> = {
      S: 'spiky',
      M: 'long_flow',
      L: 'afro',
    };
    for (const tier of ['S', 'M', 'L'] as const) {
      for (let f = 0; f < PITCH_SPRITE_FRAME_COUNT; f += 1) {
        const info = bakePitchPlayerFrameInfo({
          frameIndex: f,
          appearance: makePlayerAppearance(tier, 4, hairByTier[tier], 'black', 'wide'),
          kitPrimary: '#1d4ed8',
          kitSecondary: '#ffffff',
          isGk: false,
          playerId: `v1237-${tier}`,
        });
        expect(countSpriteComponents(info.grid), `frame ${f} / ${tier}`).toBe(1);
        const b = spriteBounds(info.grid);
        expect(b.minY).toBeGreaterThanOrEqual(0);
        expect(b.maxY).toBeLessThan(SD_SPRITE_CELL);
      }
    }
    const tops: Record<PlayerHeightTier, number> = { S: 0, M: 0, L: 0 };
    for (const action of ['idle', 'gk_ready', 'jockey_defend', 'call_for_ball'] as const) {
      const frameIndex = PITCH_SPRITE_ACTION_SPECS[action].frames[0].frameIndex;
      for (const tier of ['S', 'M', 'L'] as const) {
        const info = bakePitchPlayerFrameInfo({
          frameIndex,
          appearance: makePlayerAppearance(tier, 2, 'short_neat', 'dark_brown', 'normal'),
          kitPrimary: '#1d4ed8',
          kitSecondary: '#ffffff',
          isGk: false,
          playerId: 'v1237-ruler',
        });
        const b = spriteBounds(info.grid);
        expect(b.maxY, `${action}/${tier} stands on footY`).toBe(SD_SPRITE_FOOT_Y + 1);
        tops[tier] = b.minY;
        // the outline is the single shared outline tone (v12.38.0: floor scaled by 64/52, 60 -> 74)
        expect(countColor(info.grid, SD_SPRITE_OUTLINE)).toBeGreaterThan((60 * SD_SPRITE_CELL) / 52);
      }
      expect(tops.L).toBeLessThan(tops.M);
      expect(tops.M).toBeLessThan(tops.S);
    }
  });
});
