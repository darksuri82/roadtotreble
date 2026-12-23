import { describe, expect, it } from 'vitest';
import pitchMatch2dSrc from '../components/league/PitchMatch2D.tsx?raw';
import liveMatchBroadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import goalkeeperSrc from '../engine/pitchGoalkeeperEngine.ts?raw';
import restartSrc from '../engine/pitchRestartEngine.ts?raw';
import setPieceSrc from '../engine/pitchSetPieceTactics.ts?raw';
import pitchSimEngineSrc from '../engine/pitchSimEngine.ts?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES } from '../components/common/WhatsNewModal';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { FORMATIONS } from '../data/formations';
import { calculateChemistry } from '../engine/chemistryEngine';
import { ALL_PLAYERS } from '../engine/dataLoader';
import type { PixelGrid } from '../engine/clubhouseCharacterSprites';
import { BYPASS_CLEAR_CHANCE, BYPASS_DANGER_MAX_DEPTH, getBuildupStats } from '../engine/pitchBuildupIntelligence';
import {
  DECISION_TEMPERATURE_MAX,
  LOW_IQ_PASS_OVERRATE,
  resolveDecisionTemperature,
  VISION_TUNNEL_FACTOR,
} from '../engine/pitchEpvDecision';
import {
  chooseKeeperDistributionMode,
  GK_CALM_HOLD_MAX_SEC,
  GK_CALM_HOLD_MIN_SEC,
  GK_COUNTER_SPACE_OPPS,
  GK_FAST_COUNTER_HOLD_MAX_SEC,
  GK_FAST_COUNTER_HOLD_MIN_SEC,
  GK_HOLD_MAX_SEC,
  GK_OVERARM_ARC_MAX_Z,
  GK_OVERARM_ARC_MIN_Z,
  GK_OVERARM_MAX_M,
  GK_OVERARM_MIN_M,
  GK_PUNT_ARC_MAX_Z,
  GK_PUNT_ARC_MIN_Z,
  GK_PUNT_HOLD_MAX_SEC,
  GK_PUNT_HOLD_MIN_SEC,
  GK_PUNT_MAX_M,
  GK_PUNT_MIN_M,
  GK_SIDE_VOLLEY_ARC_MAX_Z,
  GK_SIDE_VOLLEY_ARC_MIN_Z,
  GK_SIDE_VOLLEY_MAX_M,
  GK_SIDE_VOLLEY_MIN_M,
  GK_SIDE_VOLLEY_SPEED,
} from '../engine/pitchGoalkeeperEngine';
import type { KeeperDistributionModeParams } from '../engine/pitchGoalkeeperEngine';
import { OFFSIDE_EXEMPT_RESTARTS } from '../engine/pitchOffsideEngine';
import {
  bakePitchPlayerFrameGrid,
  computePixelGridBounds,
  hashPixelGrid,
  OPPONENT_FOCAL_ACCENT,
  OPPONENT_FOCAL_BAR,
  OPPONENT_FOCAL_DOT,
  OPPONENT_FOCAL_GLYPH,
  OPPONENT_FOCAL_PULSE_INNER_RGB,
  OPPONENT_FOCAL_PULSE_OUTER_RGB,
  OPPONENT_FOOT_RING_EFFECTIVE_ALPHA,
  OPPONENT_ROLE_BAR,
  PITCH_SPRITE_ACTION_SPECS,
  PITCH_SPRITE_ESSENTIAL_ACTIONS,
  PITCH_SPRITE_FRAME_COUNT,
  PITCH_SPRITE_ON_DEMAND_ACTIONS,
  resolvePitchRoleBadgeStyle,
  USER_FOCAL_GLYPH,
  USER_TEAM_FOOT_AURA_FILL,
  USER_TEAM_MICRO_PIP_H,
  USER_TEAM_MICRO_PIP_HIGHLIGHT,
  USER_TEAM_MICRO_PIP_OUTLINE,
  USER_TEAM_MICRO_PIP_ROWS,
  USER_TEAM_MICRO_PIP_W,
  USER_TEAM_RING_DARK_RIM_WIDTH,
  USER_TEAM_RING_FALLBACK_INNER,
  USER_TEAM_RING_INNER,
  USER_TEAM_RING_WIDTH,
} from '../engine/pitchPixelSprites';
import { ESCAPE_READ_FLOOR, getPressEscapeStats, resolveEscapeReadChance } from '../engine/pitchPressEscapeEngine';
import {
  beginOpenPlayFreeKick,
  chooseGoalKickMode,
  GOAL_KICK_CLIP_MIN_IQ,
  GOAL_KICK_CLIP_MIN_KIC,
  GOAL_KICK_CLIP_TARGET_MAX_DEPTH,
  GOAL_KICK_CLIP_TARGET_MIN_DEPTH,
  GOAL_KICK_LANE_SAFETY_MIN,
  resolveGoalKickClipSpot,
  resolveGoalKickPressIntensity,
} from '../engine/pitchRestartEngine';
import {
  CORNER_ROUTINE_IDS,
  FREE_KICK_CHIP_SHARE,
  FREE_KICK_LAYOFF_SHARE,
  LONG_THROW_MIN_DEPTH,
  LONG_THROW_MIN_PHY,
  pickSafeRestartOption,
  planCornerDefensiveShape,
  planCornerTacticalRoutine,
  planFreeKickRoutine,
  planThrowInRoutine,
  RESTART_MIN_LANE_SAFETY,
} from '../engine/pitchSetPieceTactics';
import type { RestartOptionRead } from '../engine/pitchSetPieceTactics';
import { createPitchSimState, FIXED_DT, stepPitchSim } from '../engine/pitchSimEngine';
import {
  applyFoulContactMotions,
  catchBallInKeeperHands,
  FOUL_FOULER_RING_COLOR,
  FOUL_SPOT_HIGHLIGHT_SEC,
  FOUL_SPOT_RING_COLOR,
  FOUL_VICTIM_RING_COLOR,
  getAttackDepth,
  GK_HELD_BALL_Z,
  GROUND_PASS_ERROR_BASE,
  GROUND_PASS_ERROR_PRESSURE,
  isKeeperInOwnBox,
  LOOSE_TRAP_SPEED_MIN,
  resolveFoulStyle,
  FOUL_STYLE_LABELS,
  TRAP_QUALITY_BASE,
} from '../engine/pitchSkillBallPhysics';
import { PITCH_SPRITE_ACTIONS } from '../engine/pitchSimTypes';
import type { PitchSimState, PitchSpriteAction, TeamTacticalDoctrine } from '../engine/pitchSimTypes';
import { makePlayerAppearance } from '../types/appearance';
import type { FormationId } from '../types/game';
import type { TacticId } from '../types/league';
import type { Player } from '../types/player';
import { NOTES_SINCE_V1260, RELEASE_DEFAULT_TAB_STATE, RELEASE_LATEST, RELEASE_RANGE, RELEASE_TAB_IDS_QUOTED } from './releaseWindow';

// ============================================================================
// Helpers
// ============================================================================

/** The strongest / a mid-table (72+) eleven for the formation. */
function rankedSquad(formation: FormationId, strong: boolean): Player[] {
  const used = new Set<string>();
  return FORMATIONS[formation].slots.map((slot) => {
    const pool = ALL_PLAYERS.filter((p) => !used.has(p.id) && p.position === slot.position).sort((a, b) =>
      strong ? b.ovr - a.ovr || a.id.localeCompare(b.id) : a.ovr - b.ovr || a.id.localeCompare(b.id),
    );
    const pick = strong ? pool[0] : (pool.find((p) => p.ovr >= 72) ?? pool[0]);
    used.add(pick.id);
    return pick;
  });
}

function makeSim(
  seed: string,
  opts: {
    homeTactic?: TacticId;
    awayTactic?: TacticId;
    home?: Player[];
    away?: Player[];
    homeChem?: number;
    awayChem?: number;
  } = {},
): PitchSimState {
  const formation: FormationId = '4-3-3';
  const homeTactic = opts.homeTactic ?? 'balanced';
  const awayTactic = opts.awayTactic ?? 'balanced';
  const home = opts.home ?? rankedSquad(formation, true);
  const away = opts.away ?? rankedSquad(formation, false);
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
    startMinute: 1,
    endMinute: 45,
    homeGoalsSoFar: 0,
    awayGoalsSoFar: 0,
  });
}

function warmUp(sim: PitchSimState, ticks = 90): void {
  for (let i = 0; i < ticks; i += 1) stepPitchSim(sim, FIXED_DT);
}

function freezeBallAt(sim: PitchSimState, x: number, y: number, z = 0): void {
  const b = sim.ball;
  b.ownerTeamIsHome = null;
  b.ownerIdx = null;
  b.flightType = 'loose';
  b.flightProgress = 1;
  b.passTargetTeamIsHome = null;
  b.passTargetIdx = null;
  b.x = x;
  b.y = y;
  b.prevX = x;
  b.prevY = y;
  b.z = z;
  b.prevZ = z;
  b.vx = 0;
  b.vy = 0;
  b.vz = 0;
}

type GoalKickDoctrine = Parameters<typeof chooseGoalKickMode>[0]['doctrine'];
type PressDoctrine = Parameters<typeof chooseGoalKickMode>[0]['oppDoctrine'];

/** Real team doctrines (as the sim builds them) for a tactic pairing. */
function doctrinesFor(me: TacticId, opp: TacticId): { mine: TeamTacticalDoctrine; theirs: TeamTacticalDoctrine } {
  const sim = makeSim(`v1247-doctrine-${me}-${opp}`, { homeTactic: opp, awayTactic: me });
  return { mine: sim.awayDoctrine, theirs: sim.homeDoctrine };
}

function goalKickShares(
  doctrine: GoalKickDoctrine,
  oppDoctrine: PressDoctrine,
  extra: Partial<Parameters<typeof chooseGoalKickMode>[0]> = {},
) {
  return chooseGoalKickMode({
    doctrine,
    oppDoctrine,
    keeperPlaystyles: [],
    keeperRole: null,
    keeperKic: 74,
    keeperIq: 74,
    hasTargetMan: false,
    strongTargetMan: false,
    roll: 0.5,
    ...extra,
  });
}

const NEW_V1247_ACTIONS: Readonly<Record<string, number>> = {
  foul_trip_fall: 8,
  foul_stumble_hold: 8,
  foul_late_challenge: 8,
  gk_hold_scan: 8,
  gk_overarm_throw: 8,
  gk_side_volley_drop: 8,
  gk_drop_to_feet: 6,
  set_piece_screen_block: 6,
  near_post_flick_header: 6,
  long_throw_in: 8,
  wall_jump_block: 6,
  set_piece_signal_double: 6,
};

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

function bakeFrame(frameIndex: number, tier: 'S' | 'M' | 'L', isGk: boolean): PixelGrid {
  return bakePitchPlayerFrameGrid({
    frameIndex,
    appearance: makePlayerAppearance(tier, 3, 'short_neat', 'dark_brown', 'normal'),
    kitPrimary: isGk ? '#16a34a' : '#c8102e',
    kitSecondary: '#ffffff',
    isGk,
    playerId: 'v1247-ref',
  });
}

// ============================================================================
// 1. A weaker side no longer gifts the ball away
// ============================================================================

describe('v12.47.0 softer unforced errors for a weaker side', () => {
  it('1. decision noise, over-rating, tunnel vision, pass error and the first touch are softened (2D only)', () => {
    expect(DECISION_TEMPERATURE_MAX).toBe(0.25);
    expect(LOW_IQ_PASS_OVERRATE).toBe(0.28);
    expect(VISION_TUNNEL_FACTOR).toBe(0.28);
    // the rawest head under the worst clutch pressure stays at the 0.25 ceiling
    expect(resolveDecisionTemperature({ iqNorm: 0, composureNorm: 0, pressure01: 1, clutch: 1 })).toBe(0.25);
    // 0.06 + (1 - iq) * 0.11 + (pressure + clutch * 0.5) * (1 - composure) * 0.09
    expect(resolveDecisionTemperature({ iqNorm: 0.5, composureNorm: 0.5, pressure01: 0.5 })).toBeCloseTo(
      0.06 + 0.5 * 0.11 + 0.5 * 0.5 * 0.09,
      10,
    );
    expect(resolveDecisionTemperature({ iqNorm: 0.4, composureNorm: 0.3, pressure01: 0.6, clutch: 0.4 })).toBeCloseTo(
      0.06 + 0.6 * 0.11 + (0.6 + 0.2) * 0.7 * 0.09,
      10,
    );
    // a sharp, composed head is still the calmest
    expect(resolveDecisionTemperature({ iqNorm: 1, composureNorm: 1, pressure01: 1 })).toBeCloseTo(0.06, 10);
    // v12.57.0: base 0.015 → 0.018 and pressure 0.017 → 0.026 (with a skill relief) to bring the
    // open-play pass rate back to real football; the weak-side floor below is still asserted over real halves
    expect(GROUND_PASS_ERROR_BASE).toBe(0.018);
    expect(GROUND_PASS_ERROR_PRESSURE).toBe(0.026);
    expect(TRAP_QUALITY_BASE).toBe(0.6);
    expect(LOOSE_TRAP_SPEED_MIN).toBe(0.3);
    // even the rawest side now sees the obvious relay out of a press now and then
    expect(ESCAPE_READ_FLOOR).toBe(0.09);
    expect(resolveEscapeReadChance(0)).toBe(0.09);
    expect(resolveEscapeReadChance(1)).toBeCloseTo(0.95, 10);
    // the danger clear: a raw passer caught in his own third hits it long to the 9 / a flank
    expect(BYPASS_DANGER_MAX_DEPTH).toBeGreaterThanOrEqual(0.32);
    expect(BYPASS_CLEAR_CHANCE).toBeGreaterThan(0.4);
  });

  it('2. over real halves the weaker side keeps the ball better, clears its lines, and the strong side still escapes more', { timeout: 240_000 }, () => {
    const formation: FormationId = '4-3-3';
    const strong = rankedSquad(formation, true);
    const weak = rankedSquad(formation, false);
    const side = { strong: { att: 0, comp: 0, pressed: 0, escaped: 0 }, weak: { att: 0, comp: 0, pressed: 0, escaped: 0, clears: 0 } };
    const tactics: TacticId[] = ['possession', 'gegenpressing', 'counter', 'wingplay', 'balanced'];
    for (let i = 0; i < 20; i += 1) {
      const strongHome = i % 2 === 0;
      const st = tactics[i % 5];
      const wt = tactics[(i + 2) % 5];
      const sim = makeSim(`v1247-weak-floor-${i}`, {
        homeTactic: strongHome ? st : wt,
        awayTactic: strongHome ? wt : st,
        home: strongHome ? strong : weak,
        away: strongHome ? weak : strong,
        homeChem: strongHome ? 92 : 42,
        awayChem: strongHome ? 42 : 92,
      });
      for (const a of sim.homeAgents) if (a.slotIndex !== 0) a.profile.footballIq = strongHome ? 90 : 54;
      for (const a of sim.awayAgents) if (a.slotIndex !== 0) a.profile.footballIq = strongHome ? 54 : 90;
      const pick = (isHome: boolean) => (isHome === strongHome ? side.strong : side.weak);
      let ticks = 0;
      while (!sim.completed && ticks < 60 * 400) {
        const possBefore = sim.ball.ownerTeamIsHome ?? sim.restart?.teamIsHome ?? sim.possessionIsHome;
        const attBefore = sim.stats.passesAttempted;
        const compBefore = sim.stats.passesCompleted;
        stepPitchSim(sim, FIXED_DT);
        ticks += 1;
        const dA = sim.stats.passesAttempted - attBefore;
        const dC = sim.stats.passesCompleted - compBefore;
        if (dA > 0) pick(possBefore).att += dA;
        if (dC > 0 && sim.ball.ownerTeamIsHome !== null) pick(sim.ball.ownerTeamIsHome).comp += dC;
      }
      for (const isHome of [true, false]) {
        const e = getPressEscapeStats(sim, isHome);
        pick(isHome).pressed += e.pressedPossessions;
        pick(isHome).escaped += e.escapedPossessions;
      }
      side.weak.clears += getBuildupStats(sim, !strongHome).dangerClears;
    }
    const weakPass = side.weak.comp / Math.max(1, side.weak.att);
    const strongEscape = side.strong.escaped / Math.max(1, side.strong.pressed);
    const weakEscape = side.weak.escaped / Math.max(1, side.weak.pressed);
    // measured over 100 halves (v12.46 -> v12.47): weak pass 70.5% -> 77.2%, weak escape 9.2% -> 13.9%
    // (these 20 seeded halves: ~72.6%, strong escape ~31% vs weak ~10%)
    expect(weakPass).toBeGreaterThan(0.7);
    expect(strongEscape).toBeGreaterThan(weakEscape);
    expect(side.weak.clears).toBeGreaterThanOrEqual(2);
  });
});

// ============================================================================
// 2. Fouls look like fouls
// ============================================================================

describe('v12.47.0 foul motions and the foul spot', () => {
  it('3. a foul is the fouler\'s late lunge and the victim\'s fall, a crimson spot and both men ringed', () => {
    expect(FOUL_SPOT_HIGHLIGHT_SEC).toBeGreaterThanOrEqual(1.2);
    expect(FOUL_SPOT_HIGHLIGHT_SEC).toBeLessThanOrEqual(1.5);
    expect(FOUL_VICTIM_RING_COLOR).toBe('#f87171');
    expect(FOUL_FOULER_RING_COLOR).toBe('#fbbf24');
    expect(FOUL_SPOT_RING_COLOR).toMatch(/^#e11d48$/);

    const sim = makeSim('v1247-foul-motion');
    warmUp(sim);
    const victim = sim.homeAgents[9];
    const fouler = sim.awayAgents[4];
    applyFoulContactMotions(sim, { fouler, victim, victimIsHome: true, style: 'tackle', spotX: 0.6, spotY: 0.4 });
    expect(fouler.spriteAction).toBe('foul_late_challenge');
    expect(victim.spriteAction).toBe('foul_trip_fall');
    expect(sim.foulSpotHighlight).toMatchObject({ x: 0.6, y: 0.4, victimIsHome: true, victimIdx: 9, foulerIdx: 4, style: 'tackle' });
    applyFoulContactMotions(sim, { fouler, victim, victimIsHome: true, style: 'push', spotX: 0.6, spotY: 0.4 });
    expect(victim.spriteAction).toBe('foul_stumble_hold');
    // v12.48: a slide tackle is its own picture (the slide from behind); an uncontested foul stays the tackle
    expect(resolveFoulStyle(sim, { ...fouler, spriteAction: 'slide_tackle' }, true)).toBe('slide');
    expect(resolveFoulStyle(sim, fouler, false)).toBe('tackle');
    // the open-play foul replaces the old duel clash: same picture, a named ribbon, and it fades away
    const sim2 = makeSim('v1247-foul-open-play');
    warmUp(sim2, 30);
    const fouled = sim2.homeAgents[9];
    fouled.x = 0.62;
    fouled.y = 0.4;
    freezeBallAt(sim2, 0.625, 0.4);
    sim2.awayAgents[4].x = 0.63;
    sim2.awayAgents[4].y = 0.41;
    expect(beginOpenPlayFreeKick(sim2, true, 9, 4)).toBe(true);
    expect(['foul_trip_fall', 'foul_stumble_hold']).toContain(fouled.spriteAction);
    expect(sim2.broadcastBanner?.kind).toBe('foul');
    // v12.48: the ribbon names the fouled man and the kind of foul
    expect(sim2.broadcastBanner?.subtitle).toBe(`${fouled.profile.name} · ${FOUL_STYLE_LABELS[sim2.foulSpotHighlight?.style ?? 'tackle']}`);
    expect(sim2.foulSpotHighlight?.ttl).toBeCloseTo(FOUL_SPOT_HIGHLIGHT_SEC, 6);
    for (let i = 0; i < Math.ceil((FOUL_SPOT_HIGHLIGHT_SEC + 0.1) / FIXED_DT); i += 1) stepPitchSim(sim2, FIXED_DT);
    expect(sim2.foulSpotHighlight ?? null).toBeNull();
    // every foul path draws it: open play, the card foul and the Director's earned foul
    expect(restartSrc).toContain('applyFoulContactMotions(state, {');
    expect(pitchSimEngineSrc.match(/applyFoulContactMotions\(state, \{/g)?.length).toBe(2);
    // the camera frames the spot while the whistle holds play
    expect(pitchMatch2dSrc).toContain('foulFrame && foulFrame.ttl > 0 && sim.whistlePauseTimer > 0');
    expect(pitchMatch2dSrc).toContain('drawFoulSpotHighlight(ctx, {');
  });
});

// ============================================================================
// 3. Goal kicks read the opponents' doctrine
// ============================================================================

describe('v12.47.0 goal kicks from the opponents\' doctrine', () => {
  it('4. short build-up for a possession side, a long kick for a counter side, a clip past a strong press', () => {
    const vsBalanced = (me: TacticId) => doctrinesFor(me, 'balanced');
    const pos = vsBalanced('possession');
    const bal = vsBalanced('balanced');
    const wing = vsBalanced('wingplay');
    const ctr = vsBalanced('counter');
    // possession ~75-85% short (a sweeper keeper who kicks well builds even more), balanced / wingplay ~55-65%
    const posShort = goalKickShares(pos.mine, pos.theirs).shortChance;
    expect(posShort).toBeGreaterThanOrEqual(0.75);
    expect(posShort).toBeLessThanOrEqual(0.85);
    const sweeper = goalKickShares(pos.mine, pos.theirs, { keeperRole: 'sweeper_keeper', keeperKic: 84, keeperIq: 82 });
    expect(sweeper.shortChance + sweeper.clipChance).toBeGreaterThanOrEqual(0.65);
    for (const d of [bal, wing]) {
      const s = goalKickShares(d.mine, d.theirs).shortChance;
      expect(s).toBeGreaterThanOrEqual(0.55);
      expect(s).toBeLessThanOrEqual(0.65);
    }
    // a counter side with a line keeper and a real target man goes long
    const longBall = goalKickShares(ctr.mine, ctr.theirs, {
      keeperRole: 'line_shot_stopper',
      keeperKic: 70,
      keeperIq: 70,
      hasTargetMan: true,
      strongTargetMan: true,
    });
    expect(longBall.longChance).toBeGreaterThanOrEqual(0.75);
    // a side chasing the game late goes long as well
    const chasing = goalKickShares({ ...bal.mine, attackUrgency: 0.6 }, bal.theirs);
    expect(chasing.longChance).toBeGreaterThan(goalKickShares(bal.mine, bal.theirs).longChance + 0.15);
    // the press comes from their doctrine (engagement depth, man-to-man, trigger radius), never from
    // attackers still jogging back: pressersNearBox changes nothing
    const gegen = doctrinesFor('possession', 'gegenpressing');
    const counter = doctrinesFor('possession', 'counter');
    const gp = resolveGoalKickPressIntensity(gegen.theirs);
    expect(gp.manToMan).toBe(true);
    expect(gp.intensity).toBeGreaterThan(resolveGoalKickPressIntensity(counter.theirs).intensity);
    expect(goalKickShares(pos.mine, pos.theirs, { pressersNearBox: 0 })).toEqual(
      goalKickShares(pos.mine, pos.theirs, { pressersNearBox: 6 }),
    );
    // the clip past a strong man-to-man press needs a keeper with the kick (76+) and the head (74+)
    const clip = goalKickShares(gegen.mine, gegen.theirs, { keeperKic: GOAL_KICK_CLIP_MIN_KIC, keeperIq: GOAL_KICK_CLIP_MIN_IQ });
    expect(clip.clipChance).toBeGreaterThan(0.1);
    expect(goalKickShares(gegen.mine, gegen.theirs, { keeperKic: 70, keeperIq: 80 }).clipChance).toBe(0);
    expect(goalKickShares(gegen.mine, gegen.theirs, { keeperKic: 84, keeperIq: 70 }).clipChance).toBe(0);
    expect(goalKickShares(counter.mine, counter.theirs, { keeperKic: 84, keeperIq: 84 }).clipChance).toBe(0);
    // a roll picks a mode from those shares
    expect(goalKickShares(ctr.mine, ctr.theirs, { roll: 0 }).mode).toBe('long_kick');
    expect(goalKickShares(pos.mine, pos.theirs, { roll: 0.999 }).mode).toBe('short_buildup');
    expect(GOAL_KICK_LANE_SAFETY_MIN).toBe(0.48);
    // the clip's wide man waits high (depth 0.34-0.44) on the touchline
    const sim = makeSim('v1247-clip-spot');
    for (const idx of [1, 4]) {
      const spot = resolveGoalKickClipSpot(sim, { teamIsHome: true }, idx);
      const depth = getAttackDepth(true, spot.x);
      expect(depth).toBeGreaterThanOrEqual(GOAL_KICK_CLIP_TARGET_MIN_DEPTH - 1e-9);
      expect(depth).toBeLessThanOrEqual(GOAL_KICK_CLIP_TARGET_MAX_DEPTH + 1e-9);
      expect(Math.min(spot.y, 1 - spot.y)).toBeLessThan(0.1);
    }
  });
});

// ============================================================================
// 4. The keeper catches, holds and distributes
// ============================================================================

describe('v12.47.0 keeper catches and distribution', () => {
  const base: KeeperDistributionModeParams = {
    tactic: 'balanced',
    attackUrgency: 0,
    protectUrgency: 0,
    keeperRole: null,
    keeperKic: 74,
    keeperIq: 74,
    keeperComposure: 74,
    oppsInOurHalf: 2,
    hasTargetMan: false,
    roll: 0.5,
  };

  it('5. fast counter / calm build-up / slow safe punt follow the tactic, the score, the role and the space', () => {
    const fast = chooseKeeperDistributionMode({ ...base, tactic: 'counter', attackUrgency: 0.5, oppsInOurHalf: 6, keeperIq: 82 });
    expect(fast.fast).toBeGreaterThan(Math.max(fast.calm, fast.punt));
    const calm = chooseKeeperDistributionMode({ ...base, tactic: 'possession', keeperRole: 'sweeper_keeper', keeperKic: 84, keeperIq: 84, keeperComposure: 84 });
    expect(calm.calm).toBeGreaterThan(Math.max(calm.fast, calm.punt));
    const punt = chooseKeeperDistributionMode({ ...base, protectUrgency: 0.8, keeperRole: 'line_shot_stopper', keeperKic: 60, keeperIq: 62, hasTargetMan: true });
    expect(punt.punt).toBeGreaterThan(Math.max(punt.fast, punt.calm));
    // four or more of theirs left in our half is counter space
    expect(GK_COUNTER_SPACE_OPPS).toBe(4);
    const crowded = chooseKeeperDistributionMode({ ...base, oppsInOurHalf: 3 });
    const space = chooseKeeperDistributionMode({ ...base, oppsInOurHalf: 4 });
    expect(space.fast).toBeGreaterThan(crowded.fast + 0.15);
    for (const d of [fast, calm, punt, crowded, space]) expect(d.fast + d.calm + d.punt).toBeCloseTo(1, 10);
    // the roll picks along those shares
    expect(chooseKeeperDistributionMode({ ...base, roll: 0 }).mode).toBe('fast_counter');
    expect(chooseKeeperDistributionMode({ ...base, roll: 0.999 }).mode).toBe('slow_safe_punt');
    // hold windows, ranges and arcs
    expect([GK_FAST_COUNTER_HOLD_MIN_SEC, GK_FAST_COUNTER_HOLD_MAX_SEC]).toEqual([0.45, 0.9]);
    expect([GK_CALM_HOLD_MIN_SEC, GK_CALM_HOLD_MAX_SEC]).toEqual([1.05, 1.85]);
    expect([GK_PUNT_HOLD_MIN_SEC, GK_PUNT_HOLD_MAX_SEC]).toEqual([2.0, 3.2]);
    expect(GK_HOLD_MAX_SEC).toBe(6);
    expect([GK_OVERARM_MIN_M, GK_OVERARM_MAX_M, GK_OVERARM_ARC_MIN_Z, GK_OVERARM_ARC_MAX_Z]).toEqual([20, 42, 0.24, 0.38]);
    expect([GK_SIDE_VOLLEY_MIN_M, GK_SIDE_VOLLEY_MAX_M, GK_SIDE_VOLLEY_ARC_MIN_Z, GK_SIDE_VOLLEY_ARC_MAX_Z]).toEqual([35, 62, 0.22, 0.36]);
    expect(GK_SIDE_VOLLEY_SPEED).toBe(0.52);
    expect([GK_PUNT_MIN_M, GK_PUNT_MAX_M, GK_PUNT_ARC_MIN_Z, GK_PUNT_ARC_MAX_Z]).toEqual([45, 68, 0.45, 0.6]);
  });

  it('6. his own box is at his own end; a caught ball is held at hand height and out inside 6 s, never tackled away', { timeout: 120_000 }, () => {
    const probe = makeSim('v1247-own-box');
    const hgk = probe.homeAgents[0];
    hgk.x = 0.06;
    hgk.y = 0.5;
    expect(isKeeperInOwnBox(hgk)).toBe(true);
    hgk.x = 0.94;
    expect(isKeeperInOwnBox(hgk)).toBe(false);
    const agk = probe.awayAgents[0];
    agk.x = 0.94;
    agk.y = 0.5;
    expect(isKeeperInOwnBox(agk)).toBe(true);

    const modes = new Set<string>();
    const tactics: TacticId[] = ['counter', 'possession', 'balanced', 'gegenpressing', 'wingplay', 'counter'];
    let held = 0;
    for (const [s, tactic] of tactics.entries()) {
      const sim = makeSim(`v1247-gk-hold-${s}`, { homeTactic: tactic, awayTactic: 'balanced' });
      warmUp(sim, 120);
      if (sim.director || sim.restart || sim.kickoffPending || sim.sceneCut) continue;
      const gk = sim.homeAgents[0];
      gk.x = 0.07;
      gk.y = 0.5;
      gk.prevX = gk.x;
      gk.prevY = gk.y;
      gk.vx = 0;
      gk.vy = 0;
      freezeBallAt(sim, 0.075, 0.5, 0.12);
      catchBallInKeeperHands(sim, gk, true, 'gk_mid_catch', 0.42);
      expect(gk.gkBallInHands).toBe(true);
      expect(sim.ball.ownerTeamIsHome).toBe(true);
      expect(sim.ball.ownerIdx).toBe(0);
      held += 1;
      const distBefore = (sim.stats.gkDistFastCounter ?? 0) + (sim.stats.gkDistCalmBuildup ?? 0) + (sim.stats.gkDistSlowPunt ?? 0);
      let t = 0;
      let sawScan = false;
      while (sim.ball.ownerTeamIsHome === true && sim.ball.ownerIdx === 0 && gk.gkBallInHands && t < 60 * 7) {
        stepPitchSim(sim, FIXED_DT);
        t += 1;
        // v12.54 the hold also walks it cradled, jogs it under one arm or bounces it
        if (
          gk.spriteAction === 'gk_hold_scan' ||
          gk.spriteAction === 'gk_hold_walk_cradle' ||
          gk.spriteAction === 'gk_hold_jog_scan' ||
          gk.spriteAction === 'gk_hold_bounce'
        ) {
          sawScan = true;
        }
        if (sim.keeperDistribution) modes.add(sim.keeperDistribution.mode);
        // held at hand height once he has it settled
        // (v12.54 except while he bounces it)
        if (t > 30 && gk.gkBallInHands && sim.ball.ownerIdx === 0 && gk.spriteAction !== 'gk_hold_bounce') {
          expect(Math.abs(sim.ball.z - GK_HELD_BALL_Z)).toBeLessThan(0.03);
        }
      }
      // nobody takes it off him: he releases it himself, inside 6 s
      expect(sim.ball.ownerTeamIsHome === false && sim.ball.ownerIdx !== null).toBe(false);
      expect(t * FIXED_DT).toBeLessThanOrEqual(GK_HOLD_MAX_SEC);
      expect(gk.gkBallInHands).toBeFalsy();
      expect(sawScan).toBe(true);
      const distAfter = (sim.stats.gkDistFastCounter ?? 0) + (sim.stats.gkDistCalmBuildup ?? 0) + (sim.stats.gkDistSlowPunt ?? 0);
      expect(distAfter).toBe(distBefore + 1);
    }
    expect(held).toBeGreaterThanOrEqual(4);
    expect(modes.size).toBeGreaterThanOrEqual(2);
    // every catch path puts it in his hands, the Director's save catch included (frontal, keeps v11.43)
    expect(goalkeeperSrc.match(/catchBallInKeeperHands\(/g)?.length).toBeGreaterThanOrEqual(3);
    expect(pitchSimEngineSrc).toContain('catchBallInKeeperHands(');
    expect(pitchSimEngineSrc).toContain(':gk_catch`');
  });
});

// ============================================================================
// 5. Set-piece tactics
// ============================================================================

describe('v12.47.0 set-piece tactics', () => {
  it('7. safe restart lanes, six corner routines, the defending shape, free-kick and throw-in routines', () => {
    const opt = (idx: number, laneSafety: number, cutU: number | null, preference = 0): RestartOptionRead => ({
      idx,
      laneSafety,
      cutU,
      arrivalClearance: 0.5,
      preference,
    });
    expect(RESTART_MIN_LANE_SAFETY).toBe(0.52);
    expect(pickSafeRestartOption([opt(1, 0.9, 0.4), opt(2, 0.4, null)])).toBeNull();
    expect(pickSafeRestartOption([opt(1, 0.9, 0.4), opt(2, 0.6, null), opt(3, 0.8, null)])?.idx).toBe(3);

    expect(CORNER_ROUTINE_IDS).toHaveLength(6);
    const seen = new Set<string>();
    for (let i = 0; i < 200; i += 1) {
      const plan = planCornerTacticalRoutine({
        tactic: (['possession', 'balanced', 'counter', 'wingplay'] as TacticId[])[i % 4],
        managerTraitId: null,
        kickerCro: 70 + (i % 25),
        kickerIq: 75 + (i % 12),
        bestTargetAer: 74 + (i % 14),
        setPieceFocus: (i % 10) / 10,
        edgeShooterSho: 70 + (i % 20),
        roll: ((i * 37) % 100) / 100,
        swingRoll: ((i * 53) % 100) / 100,
        quickRoll: ((i * 71) % 100) / 100,
      });
      seen.add(plan.routine);
      if (plan.routine === 'near_post_flick_far_post') expect(plan.flickOn).toBe(true);
      if (plan.routine === 'short_corner_2v1_angle' || plan.routine === 'quick_corner_surprise') expect(plan.delivery).toBe('short');
    }
    for (const id of CORNER_ROUTINE_IDS) expect(seen.has(id), id).toBe(true);
    // a quick surprise needs a sharp taker (IQ 80+)
    const quickArgs = { tactic: 'balanced' as TacticId, managerTraitId: null, kickerCro: 80, bestTargetAer: 80, setPieceFocus: 0.5, edgeShooterSho: 70, roll: 0.5, swingRoll: 0.5, quickRoll: 0.01 };
    expect(planCornerTacticalRoutine({ ...quickArgs, kickerIq: 84 }).routine).toBe('quick_corner_surprise');
    expect(planCornerTacticalRoutine({ ...quickArgs, kickerIq: 70 }).routine).not.toBe('quick_corner_surprise');

    const shape = (tactic: TacticId, defendersAer: number, swing: 1 | -1, attackUrgency = 0) =>
      planCornerDefensiveShape({ tactic, managerTraitId: null, defendersAer, swing, protectUrgency: 0, attackUrgency });
    expect(shape('balanced', 82, 1).scheme).toBe('zonal');
    expect(shape('gegenpressing', 75, 1).scheme).toBe('man_to_man');
    expect(shape('balanced', 75, 1).scheme).toBe('hybrid');
    expect(shape('balanced', 75, 1).keeperDepth).toBeGreaterThan(shape('balanced', 75, -1).keeperDepth);
    expect(shape('counter', 75, 1).counterOutlets).toBe(2);
    expect(shape('balanced', 75, 1).edgeGuards).toBe(1);

    expect(FREE_KICK_CHIP_SHARE).toBe(0.22);
    expect(FREE_KICK_LAYOFF_SHARE).toBe(0.15);
    const fk = (depth: number, routineRoll: number, roll = 0) =>
      planFreeKickRoutine({ tier: 'direct', depth, yOffset: 0.05, takerSho: 85, takerIq: 80, shootChance: 0.8, roll, routineRoll });
    expect(fk(0.8, 0.05).routine).toBe('short_layoff');
    expect(fk(0.8, 0.9).routine).toBe('chip_over_wall');
    expect(fk(0.8, 0.5).routine).toBe('direct_shot');
    expect(fk(0.8, 0.5).wallSize).toBe(4);
    expect(fk(0.8, 0.5).screens).toBe(2);
    expect(fk(0.74, 0.2).routine).toBe('two_stage');
    expect(planFreeKickRoutine({ tier: 'cross', depth: 0.66, yOffset: 0.3, takerSho: 70, takerIq: 70, shootChance: 0, roll: 0.5, routineRoll: 0.5 }).routine).toBe('far_post_overload');

    expect(LONG_THROW_MIN_DEPTH).toBe(0.74);
    expect(LONG_THROW_MIN_PHY).toBe(80);
    const cands = [{ idx: 3, phy: 78 }, { idx: 5, phy: 86 }, { idx: 2, phy: 82 }];
    expect(planThrowInRoutine({ depth: 0.8, candidates: cands, roll: 0.2 })).toEqual({ routine: 'long_throw', throwerIdx: 5 });
    expect(planThrowInRoutine({ depth: 0.6, candidates: cands, roll: 0.2 }).routine).toBe('normal');
    expect(planThrowInRoutine({ depth: 0.8, candidates: [{ idx: 3, phy: 78 }], roll: 0.2 }).routine).toBe('normal');

    // Law 11: still no offside straight from a throw-in, goal kick or corner
    for (const kind of ['throw_in', 'goal_kick', 'corner_kick'] as const) expect(OFFSIDE_EXEMPT_RESTARTS).toContain(kind);
  });

  it('8. twelve new 64x64 actions: on demand, one 4-connected body, no repeated neighbour frame', () => {
    expect(PITCH_SPRITE_ACTIONS).toHaveLength(337); // v13.0 +115 motions, +12 gaits; v12.85 +18 small gestures; v12.85 +52 motion-library bodies; v12.76 +12 duel / escape actions; v12.59 +12 ball-mastery actions; v12.58 +diving catch, block lunge; v12.57 +bicycle kick, knee slide; v12.48 +2 foul kinds (shirt pull / shove); v12.54 +jostle_sprint (8f); v12.54 +6 team-play actions (6f); v12.54 PART 4: +12 keeper actions; v12.56 +5 get-up / agile actions
    expect(PITCH_SPRITE_FRAME_COUNT).toBe(3126); // v13.0: 16-frame gaits and the new bodies; v12.85 +18 small gestures (130f); v12.85 +52 motion-library bodies (406f); v12.76 +12 duel / escape bodies (92f); v12.59 +12 ball-mastery actions (90f); v12.58 +diving catch (10f) / block lunge (8f); v12.57 +bicycle kick (10f) / knee slide (8f); v12.54 +jostle_sprint (8f); v12.54 +6 team-play actions (6f); v12.54 PART 4: +12 keeper actions; v12.56 +5 get-up / agile actions (34f)
    expect(PITCH_SPRITE_ESSENTIAL_ACTIONS).toHaveLength(5);
    const idle = computePixelGridBounds(bakeFrame(PITCH_SPRITE_ACTION_SPECS.idle.startFrame, 'M', false));
    const idleW = idle.maxX - idle.minX + 1;
    for (const [action, frames] of Object.entries(NEW_V1247_ACTIONS)) {
      const a = action as PitchSpriteAction;
      expect(PITCH_SPRITE_ACTIONS, action).toContain(a);
      expect(PITCH_SPRITE_ON_DEMAND_ACTIONS, action).toContain(a);
      expect(PITCH_SPRITE_ESSENTIAL_ACTIONS, action).not.toContain(a);
      const spec = PITCH_SPRITE_ACTION_SPECS[a];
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
      }
      expect(maxW / idleW, action).toBeGreaterThanOrEqual(isGk ? 1.28 : 1.15);
    }
  });
});

// ============================================================================
// 6-7. User team clarity and the name pills
// ============================================================================

describe('v12.47.0 user team clarity and role pills', () => {
  it('9. a bigger cyan micro pip with a sheen, a stronger aura and ring, a quieter opponent ring', () => {
    expect([USER_TEAM_MICRO_PIP_W, USER_TEAM_MICRO_PIP_H]).toEqual([7, 4]);
    expect(USER_TEAM_MICRO_PIP_ROWS).toEqual([7, 5, 3, 1]);
    expect(USER_TEAM_MICRO_PIP_OUTLINE).toBe('#0f172a');
    expect(USER_TEAM_MICRO_PIP_HIGHLIGHT).toMatch(/^rgba\(255, 255, 255,/);
    expect(USER_TEAM_RING_INNER).toBe('#38bdf8');
    expect(USER_TEAM_RING_FALLBACK_INNER).toBe('#fde047');
    expect(USER_TEAM_FOOT_AURA_FILL).toContain('0.46');
    expect(USER_TEAM_RING_WIDTH).toBe(3.0);
    expect(USER_TEAM_RING_DARK_RIM_WIDTH).toBe(1.5);
    expect(OPPONENT_FOOT_RING_EFFECTIVE_ALPHA).toBeLessThanOrEqual(0.14);
  });

  it('10. focal point: gold star for us, crimson-rose diamond for them; every role / focal pill always shows', () => {
    const mine = resolvePitchRoleBadgeStyle('target_man', true);
    expect(mine.accentColor).toBe('#fbbf24');
    expect(mine.dotColor).toBe('#fde047');
    expect(mine.glyph).toBe(USER_FOCAL_GLYPH);
    expect(resolvePitchRoleBadgeStyle('target_man', true, true)).toEqual(mine);
    const theirs = resolvePitchRoleBadgeStyle('target_man', true, false);
    expect(theirs.accentColor).toBe(OPPONENT_FOCAL_ACCENT);
    expect(OPPONENT_FOCAL_ACCENT).toBe('#f43f5e');
    expect(theirs.dotColor).toBe(OPPONENT_FOCAL_DOT);
    expect(OPPONENT_FOCAL_DOT).toBe('#fda4af');
    expect(theirs.borderColor).toMatch(/^rgba\(251, 113, 133,/);
    expect(theirs.glyph).toBe(OPPONENT_FOCAL_GLYPH);
    expect(OPPONENT_FOCAL_GLYPH).toBe('◆');
    expect(OPPONENT_FOCAL_PULSE_OUTER_RGB).toBe('244, 63, 94');
    expect(OPPONENT_FOCAL_PULSE_INNER_RGB).toBe('253, 164, 175');
    // a non-focal role keeps its own colours on both sides
    expect(resolvePitchRoleBadgeStyle('sweeper_keeper', false, false)).toEqual(resolvePitchRoleBadgeStyle('sweeper_keeper', false, true));
    expect(OPPONENT_FOCAL_BAR).toBe('#f43f5e');
    expect(OPPONENT_ROLE_BAR).toBe('#fb7185');
    // the pills: always on for a role or the focal point, navy + cyan bar for us, wine + rose bar for them
    expect(pitchMatch2dSrc).toContain('if (isCarrier || hasRoleBadge) {');
    expect(pitchMatch2dSrc).toContain("const USER_NAME_PILL_FILL = 'rgba(10, 22, 42, 0.88)';");
    expect(pitchMatch2dSrc).toContain("const OPPONENT_NAME_PILL_FILL = 'rgba(30, 14, 22, 0.86)';");
    expect(pitchMatch2dSrc).toContain('const NAME_PILL_KIT_BAR_W = 3.5;');
    for (const src of [pitchMatch2dSrc, liveMatchBroadcastSrc]) expect(src).not.toMatch(/backdrop-blur|zoom:/);
  });
});

// ============================================================================
// Determinism and release
// ============================================================================

describe('v12.47.0 determinism and release', () => {
  it('11. 1x / 2x / 4x run the same steps; the new engines draw only from the sim RNG', { timeout: 120_000 }, () => {
    const run = (batch: number) => {
      const sim = makeSim('v1247-determinism', { homeTactic: 'counter', awayTactic: 'possession' });
      for (let frame = 0; frame < (60 * 60) / batch; frame += 1) {
        for (let k = 0; k < batch; k += 1) stepPitchSim(sim, FIXED_DT);
      }
      const b = sim.ball;
      return JSON.stringify({
        ball: [b.x, b.y, b.z, b.vx, b.vy, b.touchSeq, b.ownerIdx],
        rng: sim.rngState,
        gk: [sim.stats.gkDistFastCounter, sim.stats.gkDistCalmBuildup, sim.stats.gkDistSlowPunt, sim.stats.gkOpenPlayCatches],
        restart: [sim.stats.goalKicksShort, sim.stats.goalKicksLong, sim.stats.goalKicksClip, sim.stats.foulMotions],
        home: sim.homeAgents.map((a) => [a.x, a.y, a.spriteAction, a.gkBallInHands ?? false]),
        away: sim.awayAgents.map((a) => [a.x, a.y, a.spriteAction, a.gkBallInHands ?? false]),
      });
    };
    const one = run(1);
    expect(run(2)).toBe(one);
    expect(run(4)).toBe(one);
    for (const src of [setPieceSrc, goalkeeperSrc, restartSrc]) expect(src).not.toMatch(/Math\.random/);
  });

  it('12. v12.47.0 stays in the notes under v12.57.0 (its tab rolled off the 5-tab update window), without meta words', () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 7].version).toBe('v12.53.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 7].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 9].version).toBe('v12.51.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 9].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 10].version).toBe('v12.50.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 10].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 11].version).toBe('v12.49.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 11].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 13].version).toBe('v12.47.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 13].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 14].version).toBe('v12.46.0');
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    // v12.52.0: the v12.47.0 tab rolled off the popup (it lives on in the full patch notes)
    expect(whatsNewSrc).not.toContain('version="v12.47.0"');
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((s) => s.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc).not.toContain('version="v12.42.1"');
    const text = [PATCH_NOTES[NOTES_SINCE_V1260 + 13].summary, ...PATCH_NOTES[NOTES_SINCE_V1260 + 13].sections.flatMap((s) => s.items)].join('\n');
    expect(text).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(whatsNewSrc).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(whatsNewSrc).not.toMatch(/backdrop-blur|zoom:/);
  });
});
