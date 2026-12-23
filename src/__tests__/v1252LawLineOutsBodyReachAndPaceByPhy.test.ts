import { describe, expect, it } from 'vitest';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import pitchMatch2dSrc from '../components/league/PitchMatch2D.tsx?raw';
import systemGuideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES } from '../components/common/WhatsNewModal';
import { FORMATIONS } from '../data/formations';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { getPlayerAttributes } from '../engine/attributeEngine';
import { calculateChemistry } from '../engine/chemistryEngine';
import { ALL_PLAYERS } from '../engine/dataLoader';
import { resolveDecisionTemperature } from '../engine/pitchEpvDecision';
import { BALL_RADIUS_M, isBallWhollyOverLine, meterSpeed } from '../engine/pitchBallRoll';
import {
  PITCH_ACTION_KEYFRAME_FX,
  PITCH_SPRINT_AFTERIMAGE_MIN_MS,
  PITCH_SPRINT_AFTERIMAGE_TOP_MIN_MS,
  resolveSprintAfterimageKind,
  PITCH_SPRINT_START_FROM_MS,
  PITCH_SPRINT_START_TO_MS,
} from '../engine/pitchPixelSprites';
import { classifyBallOutOfPlay, resolveOutOfPlayRestartDecision } from '../engine/pitchRestartEngine';
import { SD_ACTION_POSES } from '../engine/pitchSdSpriteRig';
import {
  createPitchSimState,
  DIRECTOR_RECOVER_OPP_CARRY_DEMAND,
  DIRECTOR_RECOVER_SHIELD_GAP_M,
  FIXED_DT,
  stepPitchSim,
} from '../engine/pitchSimEngine';
import type { PitchSimState, PlayerAgentState } from '../engine/pitchSimTypes';
import {
  applyAgentSteering,
  bodyGapM,
  DUEL_LOSER_KNOCK_MS,
  DUEL_WINNER_BURST_MS,
  GK_DIVE_REACH_M,
  PASS_PACE_SCALE,
  resolveFiftyFiftyWinChance,
  resolveGroundDuelStrength,
  resolveTackleContact,
  SHOT_BLOCK_CONTACT_M,
  SHOT_BODY_BLOCK_M,
  SKILL_EXIT_BALL_TRAIL_M,
  SLIDE_REACH_M,
  STRETCH_REACH_M,
  TACKLE_CUSHION_REACH_M,
  TACKLE_DEFLECT_MS,
} from '../engine/pitchSkillBallPhysics';
import { resolveEscapeReadSkill } from '../engine/pitchPressEscapeEngine';
import { resolveRelationalCollabWeight } from '../engine/pitchRelationalSpatialAi';
import type { Player } from '../types/player';
import { NOTES_SINCE_V1260, RELEASE_DEFAULT_TAB_STATE, RELEASE_LATEST, RELEASE_RANGE, RELEASE_TAB_IDS_QUOTED } from './releaseWindow';

// ----------------------------------------------------------------------------
// Helpers
// ----------------------------------------------------------------------------

function makeSquad(offset: number): Player[] {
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

/** The same player with chosen attributes and no playstyle bonus (only the number differs). */
function withAttrs(p: Player, over: Record<string, number>): Player {
  return { ...p, playstyles: [], attrs: { ...getPlayerAttributes(p), ...over } } as Player;
}

function makeSim(seed: string, home: Player[] = HOME, away: Player[] = AWAY): PitchSimState {
  return createPitchSimState({
    seed,
    homeTeamId: 'home-club',
    awayTeamId: 'away-club',
    home: {
      formation: '4-3-3',
      tactic: 'balanced',
      starters: home,
      chemistry: calculateChemistry('4-3-3', home, 'balanced', null),
      managerTraitId: null,
      managerOvr: 84,
    },
    away: {
      formation: '4-3-3',
      tactic: 'balanced',
      starters: away,
      chemistry: calculateChemistry('4-3-3', away, 'balanced', null),
      managerTraitId: null,
      managerOvr: 83,
    },
    targetHomePossession: 52,
    homeShotsTarget: 11,
    awayShotsTarget: 10,
    homeXgTarget: 1.5,
    awayXgTarget: 1.2,
    events: [],
    half: 1,
    startMinute: 1,
    endMinute: 45,
    homeGoalsSoFar: 0,
    awayGoalsSoFar: 0,
  });
}

function quantile(arr: number[], q: number): number {
  const s = arr.slice().sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
}

interface FlowAgg {
  restarts: number;
  /** metres the ball was still inside the nearest line on the tick before each out-of-play restart */
  insideBeforeOut: number[];
  outfieldTakes: number[];
  keeperTakes: number[];
}

let flowCache: FlowAgg | null = null;

/** Six live halves: every out-of-play restart and every change of the man on the ball is read. */
function runFlowHalves(): FlowAgg {
  if (flowCache) return flowCache;
  const agg: FlowAgg = { restarts: 0, insideBeforeOut: [], outfieldTakes: [], keeperTakes: [] };
  // v12.53: six halves (about 1.3 line restarts a half), so the sample never hangs on one seed
  // v12.76: eight - over 30 halves the line restarts stay at ~1.1-1.2 a half, but the cleaner calm
  // passes moved these six seeds' few out-balls elsewhere
  // v13.0: twenty - over 40 of these halves v12.91 gives 27 line restarts and v13.0 22 (~0.6 a half)
  for (const seed of 'abcdefghijklmnopqrst'.split('').map((c) => `v1252-flow-${c}`)) {
    const sim = makeSim(seed);
    let prevOwner: string | null = null;
    let prevRestart = false;
    let ticks = 0;
    while (!sim.completed && ticks < 60 * 400) {
      const pbx = sim.ball.x;
      const pby = sim.ball.y;
      stepPitchSim(sim, FIXED_DT);
      ticks += 1;
      const r = sim.restart;
      if (r && !prevRestart && r.kind !== 'free_kick') {
        agg.restarts += 1;
        agg.insideBeforeOut.push(Math.min(pbx * 105, (1 - pbx) * 105, pby * 68, (1 - pby) * 68));
      }
      prevRestart = r !== null;
      const b = sim.ball;
      const own = b.ownerIdx !== null ? `${b.ownerTeamIsHome}/${b.ownerIdx}` : null;
      if (own && own !== prevOwner && !sim.restart && !sim.director && b.ownerIdx !== null) {
        const ag = (b.ownerTeamIsHome ? sim.homeAgents : sim.awayAgents)[b.ownerIdx];
        (ag.slotIndex === 0 ? agg.keeperTakes : agg.outfieldTakes).push(bodyGapM(ag, b.x, b.y));
      }
      prevOwner = own;
    }
  }
  flowCache = agg;
  return agg;
}

// ============================================================================
// 1. Law 9: out only when the whole ball is over the line
// ============================================================================

describe('v12.52.0 Law 9 line-outs', () => {
  it('1. a ball on the line is in play; out only once the whole ball has crossed (ground or air)', () => {
    expect(BALL_RADIUS_M).toBe(0.11);
    const r = BALL_RADIUS_M;
    // centre on the line or just over it: part of the ball is still above the line
    for (const [x, y] of [
      [0, 0.5],
      [1, 0.5],
      [0.5, 0],
      [0.5, 1],
      [-(r * 0.9) / 105, 0.5],
      [0.5, 1 + (r * 0.9) / 68],
    ]) {
      expect(isBallWhollyOverLine(x, y), `${x},${y}`).toBe(false);
      expect(classifyBallOutOfPlay(x, y)).toBeNull();
    }
    // the whole ball over: out, at any height
    expect(isBallWhollyOverLine(-(r * 1.1) / 105, 0.5)).toBe(true);
    expect(isBallWhollyOverLine(0.5, 1 + (r * 1.1) / 68)).toBe(true);
    expect(classifyBallOutOfPlay(0.5, -(r * 1.1) / 68, 2)).toBe('sideline');
    expect(classifyBallOutOfPlay(1 + (r * 1.1) / 105, 0.2)).toBe('goal_line');
    // between the posts and under the bar is the goal mouth, over the bar a plain goal-line exit
    expect(classifyBallOutOfPlay(1 + (r * 1.1) / 105, 0.5, 0.1)).toBe('goal_mouth');
    expect(classifyBallOutOfPlay(1 + (r * 1.1) / 105, 0.5, 0.6)).toBe('goal_line');
  });

  it('2. the restart follows the last touch: throw-in to the other side, goal kick / corner by who played it over', () => {
    const over = (r: number) => r * 1.2;
    // touch line, last touched by home: away throw-in
    const t = resolveOutOfPlayRestartDecision({ x: 0.4, y: 1 + over(BALL_RADIUS_M) / 68, lastTouchTeamIsHome: true, possessionIsHome: true });
    expect(t?.kind).toBe('throw_in');
    expect(t?.teamIsHome).toBe(false);
    // away's goal line (x = 1): home (attacking) played it over -> away goal kick
    const gk = resolveOutOfPlayRestartDecision({ x: 1 + over(BALL_RADIUS_M) / 105, y: 0.2, lastTouchTeamIsHome: true, possessionIsHome: true });
    expect(gk?.kind).toBe('goal_kick');
    expect(gk?.teamIsHome).toBe(false);
    // ... away (defending, keeper included) played it over -> home corner
    const ck = resolveOutOfPlayRestartDecision({ x: 1 + over(BALL_RADIUS_M) / 105, y: 0.2, lastTouchTeamIsHome: false, possessionIsHome: true });
    expect(ck?.kind).toBe('corner_kick');
    expect(ck?.teamIsHome).toBe(true);
  });

  it('3. in play: every throw-in / goal kick / corner is given at the line, never short of it (no invisible wall)', () => {
    const agg = runFlowHalves();
    expect(agg.restarts).toBeGreaterThan(3);
    // a struck ball moves at most ~0.7 m per tick: the tick before the whistle it was at the line
    for (const d of agg.insideBeforeOut) expect(d).toBeLessThan(0.8);
  }, 240_000);
});

// ============================================================================
// 2. Body reach: the ball is played where it meets a foot / a glove
// ============================================================================

describe('v12.52.0 body-reach contacts', () => {
  it('4. reach in metres: a stretch, a slide, the keeper dive, a shot block and the tackle foot', () => {
    expect(STRETCH_REACH_M).toBe(1.3);
    expect(SLIDE_REACH_M).toBe(1.8);
    expect(GK_DIVE_REACH_M).toBe(2.2);
    expect(SHOT_BODY_BLOCK_M).toBe(STRETCH_REACH_M);
    expect(SHOT_BLOCK_CONTACT_M).toBe(SLIDE_REACH_M);
    expect(TACKLE_CUSHION_REACH_M).toBe(SLIDE_REACH_M);
    expect(TACKLE_DEFLECT_MS).toBeLessThanOrEqual(10);
    // the tackle foot keeps the ball within a slide, the same along the pitch as across it
    const sim = makeSim('v1252-tackle');
    const def = sim.awayAgents[4];
    def.vx = 0;
    def.vy = 0;
    def.x = 0.5;
    def.y = 0.5;
    const ball = sim.ball;
    ball.vx = 0;
    ball.vy = 0;
    ball.x = 0.5 + 1.6 / 105;
    ball.y = 0.5;
    expect(resolveTackleContact(ball, def, false)).toBe(true);
    expect(ball.ownerIdx).toBe(def.slotIndex);
    // 2.5 m along the pitch (inside the old pitch-unit 3.1 m bubble): poked loose, not snapped to him
    ball.ownerIdx = null;
    ball.ownerTeamIsHome = null;
    ball.vx = 0;
    ball.vy = 0;
    ball.x = 0.5 + 2.5 / 105;
    ball.y = 0.5;
    expect(resolveTackleContact(ball, def, false)).toBe(false);
    expect(ball.ownerIdx).toBeNull();
    expect(meterSpeed(ball.vx, ball.vy)).toBeCloseTo(TACKLE_DEFLECT_MS, 5);
  });

  it('5. in play: outfield players take the ball within a stretch, keepers within a dive (no 3-4 m saves)', () => {
    const agg = runFlowHalves();
    expect(agg.outfieldTakes.length).toBeGreaterThan(40);
    expect(quantile(agg.outfieldTakes, 0.9)).toBeLessThanOrEqual(1.45);
    for (const g of agg.outfieldTakes) expect(g).toBeLessThanOrEqual(SLIDE_REACH_M + 0.3);
    for (const g of agg.keeperTakes) expect(g).toBeLessThanOrEqual(GK_DIVE_REACH_M + 0.3);
  }, 240_000);

  it('6. a skill move\'s exit never runs past its own ball; a duel exit is a real stagger / burst', () => {
    expect(SKILL_EXIT_BALL_TRAIL_M).toBeGreaterThan(0);
    expect(SKILL_EXIT_BALL_TRAIL_M).toBeLessThanOrEqual(1);
    expect(DUEL_WINNER_BURST_MS).toBeLessThanOrEqual(9);
    expect(DUEL_LOSER_KNOCK_MS).toBeLessThanOrEqual(3);
    // the other side's man on the ball during a highlight's win-back carries it up his own way
    expect(DIRECTOR_RECOVER_SHIELD_GAP_M).toBeGreaterThan(SLIDE_REACH_M);
    expect(DIRECTOR_RECOVER_OPP_CARRY_DEMAND).toBeLessThan(0.6);
  });
});

// ============================================================================
// 3. Pace: quicker overall, PHY you can see
// ============================================================================

describe('v12.52.0 pace by PHY', () => {
  it('7. passes ~12% quicker than v12.51 (shots keep their own strike times)', () => {
    // v12.54 broadcast tempo: ground 0.56 -> 0.70, through 0.73, long switch 0.77, cross 0.81
    expect(PASS_PACE_SCALE.ground_pass).toBeCloseTo(0.7, 6);
    expect(PASS_PACE_SCALE.through_ball).toBeCloseTo(0.73, 6);
    expect(PASS_PACE_SCALE.long_switch).toBeCloseTo(0.77, 6);
    expect(PASS_PACE_SCALE.cross).toBeCloseTo(0.81, 6);
    expect(PASS_PACE_SCALE.shot).toBe(1);
  });

  it('8. pace 70 vs 90: top speed ~10.7 vs ~12.5 m/s, a quicker first step, and the gap stays in a flat-out chase', () => {
    // v12.53.0: speed moved from PHY to its own PAC stat (same curve shape, PAC scale)
    const home = HOME.slice();
    home[9] = withAttrs(HOME[9], { pac: 70, phy: 80, dri: 80 });
    home[10] = withAttrs(HOME[10], { pac: 90, phy: 80, dri: 80 });
    const sim = makeSim('v1252-race', home);
    const slow = sim.homeAgents[9];
    const quick = sim.homeAgents[10];
    // v12.54 broadcast tempo: field sprint 10.3 + pacNorm x 4.15 (v12.53 9.4 + 3.75)
    expect(slow.profile.baseMaxSpeed * 1.1 * 105).toBeCloseTo(11.78, 1);
    expect(quick.profile.baseMaxSpeed * 1.1 * 105).toBeCloseTo(13.76, 1);
    expect(quick.profile.baseMaxAccel - slow.profile.baseMaxAccel).toBeGreaterThan(1.2 / 105);
    for (const boost of [1, 1.25]) {
      for (const ag of [slow, quick]) {
        ag.x = 0.2;
        ag.y = ag === slow ? 0.4 : 0.6;
        ag.vx = 0;
        ag.vy = 0;
        ag.startupPaceTimer = 0;
        ag.staminaPct = 100;
      }
      let topSlow = 0;
      let topQuick = 0;
      let halfSecGap = 0;
      for (let i = 1; i <= 240; i += 1) {
        for (const ag of [slow, quick]) {
          applyAgentSteering({ agent: ag, targetX: 0.95, targetY: ag.y, sprintDemand: 1, teammates: sim.homeAgents, doctrine: sim.homeDoctrine, dt: FIXED_DT, skipSeparation: true, noArriveSlowdown: true, speedBoost: boost });
        }
        topSlow = Math.max(topSlow, meterSpeed(slow.vx, slow.vy));
        topQuick = Math.max(topQuick, meterSpeed(quick.vx, quick.vy));
        if (i === 30) halfSecGap = meterSpeed(quick.vx, quick.vy) - meterSpeed(slow.vx, slow.vy);
      }
      expect(topQuick - topSlow, `boost ${boost}`).toBeGreaterThan(1.5);
      expect(halfSecGap, `boost ${boost}`).toBeGreaterThan(0.6);
      // 4 s flat out: the quicker man is clearly metres ahead
      expect((quick.x - slow.x) * 105, `boost ${boost}`).toBeGreaterThan(5);
    }
  });

  it('9. the sprint reads quicker: a longer stride, a sharper lean, speed lines and the trail only at real pace', () => {
    const sprint = SD_ACTION_POSES.sprint;
    expect(Math.max(...sprint.map((p) => Math.max(p.legR.hip, p.legL.hip)))).toBeGreaterThanOrEqual(68);
    expect(Math.min(...sprint.map((p) => Math.min(p.legR.hip, p.legL.hip)))).toBeLessThanOrEqual(-60);
    expect(Math.max(...sprint.map((p) => p.pitch))).toBeGreaterThanOrEqual(12);
    // speed lines fire in m/s: above a run (7 m/s), below a quick man's top speed
    const lines = (PITCH_ACTION_KEYFRAME_FX.sprint ?? []).filter((c) => c.kind === 'speed_lines');
    expect(lines.length).toBeGreaterThan(0);
    for (const c of lines) {
      expect(c.minSpeed ?? 0).toBeGreaterThan(9);
      expect(c.minSpeed ?? 0).toBeLessThan(11);
    }
    // the afterimage trail: only a genuinely quick player at full tilt (a PHY 70 man tops out under it)
    expect(PITCH_SPRINT_AFTERIMAGE_MIN_MS).toBeGreaterThan(10.7);
    expect(PITCH_SPRINT_AFTERIMAGE_MIN_MS).toBeLessThan(12.4);
    expect(PITCH_SPRINT_AFTERIMAGE_TOP_MIN_MS).toBeGreaterThan(10.7);
    expect(PITCH_SPRINT_START_FROM_MS).toBeLessThan(PITCH_SPRINT_START_TO_MS);
    // v12.54 the renderer asks resolveSprintAfterimageKind, which holds the same m/s gates
    expect(pitchMatch2dSrc).toContain('resolveSprintAfterimageKind(');
    expect(resolveSprintAfterimageKind('sprint', PITCH_SPRINT_AFTERIMAGE_MIN_MS - 0.1, 13, 80, 1)).toBe('none');
    expect(resolveSprintAfterimageKind('sprint', PITCH_SPRINT_AFTERIMAGE_MIN_MS, 13, 80, 1)).toBe('sprint');
    expect(resolveSprintAfterimageKind('sprint', 12, PITCH_SPRINT_AFTERIMAGE_TOP_MIN_MS - 0.1, 80, 1)).toBe('none');
    expect(pitchMatch2dSrc).toContain('sprintStartWindows');
  });
});

// ============================================================================
// 4. The other attributes show too
// ============================================================================

describe('v12.52.0 attributes on the pitch', () => {
  function agentWith(sim: PitchSimState, idx: number, over: Record<string, number>, iq?: number): PlayerAgentState {
    const a = sim.homeAgents[idx];
    a.profile = { ...a.profile, attrs: { ...a.profile.attrs, ...over }, ...(iq !== undefined ? { footballIq: iq } : {}) };
    a.staminaPct = 100;
    return a;
  }

  it('10. DEF wins the tackle, AER wins the header, PHY + DRI holds the ball up', () => {
    const sim = makeSim('v1252-duels');
    const strongDef = agentWith(sim, 4, { def: 90, phy: 80 });
    const weakDef = agentWith(sim, 5, { def: 70, phy: 80 });
    expect(resolveGroundDuelStrength(strongDef, 'tackler', 0) - resolveGroundDuelStrength(weakDef, 'tackler', 0)).toBeCloseTo(10, 6);
    const strongCarrier = agentWith(sim, 9, { phy: 90, dri: 90 });
    const weakCarrier = agentWith(sim, 10, { phy: 70, dri: 70 });
    expect(resolveGroundDuelStrength(strongCarrier, 'carrier', 0)).toBeGreaterThan(resolveGroundDuelStrength(weakCarrier, 'carrier', 0) + 15);
    const rival = sim.awayAgents[4];
    rival.profile = { ...rival.profile, attrs: { ...rival.profile.attrs, aer: 80, phy: 80 }, heightTier: 'M' };
    rival.staminaPct = 100;
    const highAer = agentWith(sim, 9, { aer: 92, phy: 80 });
    highAer.profile = { ...highAer.profile, heightTier: 'M' };
    const highWin = resolveFiftyFiftyWinChance(highAer, rival, true, 0.01, 0.01);
    const lowAer = agentWith(sim, 10, { aer: 66, phy: 80 });
    lowAer.profile = { ...lowAer.profile, heightTier: 'M' };
    const lowWin = resolveFiftyFiftyWinChance(lowAer, rival, true, 0.01, 0.01);
    expect(highWin - lowWin).toBeGreaterThan(0.2);
  });

  it('11. 판단 (IQ): fewer wrong choices, a better read of the press and more team-play', () => {
    // v12.52 checked, not changed: IQ already drives the choice itself (a sharper reader picks the best
    // option more often), the press escape and how much a man plays off his team-mates. A separate
    // IQ release-time term was tried and dropped - it reshuffled every scene for a ~0.07 s difference.
    expect(resolveDecisionTemperature({ iqNorm: 1, composureNorm: 0.7, pressure01: 0.5 })).toBeLessThan(
      resolveDecisionTemperature({ iqNorm: 0, composureNorm: 0.7, pressure01: 0.5 }) * 0.8,
    );
    const sim = makeSim('v1252-iq');
    const doctrine = sim.homeDoctrine;
    const sharp = agentWith(sim, 8, { pas: 80 }, 95);
    const sharpRead = resolveEscapeReadSkill(sharp, doctrine);
    const slow = agentWith(sim, 7, { pas: 80 }, 55);
    const slowRead = resolveEscapeReadSkill(slow, doctrine);
    expect(sharpRead - slowRead).toBeGreaterThan(0.25);
    expect(resolveRelationalCollabWeight(95)).toBeGreaterThan(resolveRelationalCollabWeight(55) + 0.4);
  });
});

// ============================================================================
// 5. Release
// ============================================================================

describe('v12.52.0 release', () => {
  it('12. v12.52.0 stays in the notes under v12.57.0 (its update tab rolled off the 5-tab window), the guide in step and without meta words', () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 7].version).toBe('v12.53.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 7].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 8].version).toBe('v12.52.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 8].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 9].version).toBe('v12.51.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 9].tag).toBe('FEATURE');
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    // v12.57.0: the v12.52.0 tab rolled off the popup (it lives on in the full patch notes)
    expect(whatsNewSrc).not.toContain('version="v12.52.0"');
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((s) => s.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    // the v12.47.0 tab rolled off the popup (it lives on in the full patch notes)
    expect(whatsNewSrc).not.toContain('version="v12.47.0"');
    expect(whatsNewSrc.match(/\bisLatest\b\n/g)?.length ?? 0).toBe(1);
    const text = [PATCH_NOTES[NOTES_SINCE_V1260 + 8].codename, PATCH_NOTES[NOTES_SINCE_V1260 + 8].summary, ...PATCH_NOTES[NOTES_SINCE_V1260 + 8].sections.flatMap((s) => [s.category, ...s.items])].join('\n');
    expect(text).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(whatsNewSrc).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(whatsNewSrc).not.toMatch(/backdrop-blur|zoom:/);
    // the guide tells about the whole-ball line-out; since v12.53.0 the top speed reads PAC, not PHY
    expect(systemGuideSrc).toContain('공 전체가 라인을 완전히 넘어야');
    expect(systemGuideSrc).toContain('속도(PAC)가 높을수록');
  });
});
