import { describe, expect, it } from 'vitest';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT } from '../components/common/WhatsNewModal';
import systemGuideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import tutorialSrc from '../components/guide/SoloVisualTutorialModal.tsx?raw';
import liveBroadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import pitchMatch2dSrc from '../components/league/PitchMatch2D.tsx?raw';
import { FORMATIONS } from '../data/formations';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { calculateChemistry } from '../engine/chemistryEngine';
import type { PixelGrid } from '../engine/clubhouseCharacterSprites';
import { ALL_PLAYERS, buildAiClubRoster, LEAGUES } from '../engine/dataLoader';
import masterySrc from '../engine/pitchBallMastery.ts?raw';
import {
  BALL_MASTERY_POSES,
  BALL_MASTERY_STYLES,
  LA_PAUSA_HOLD_SEC,
  PRESS_ESCAPE_LOCK_SEC,
  planBallMasteryTouch,
  resolveBallMasteryPressure,
  resolveBallMasteryProfile,
  resolveBallMasteryTouchChance,
  resolvePressEscapeChance,
  resolvePressEscapeTurn,
  resolveTackleHurdleChance,
} from '../engine/pitchBallMastery';
import type { BallMasteryProfile } from '../engine/pitchBallMastery';
import {
  PITCH_FIELD_FX_KINDS,
  PITCH_FX_2X_CRITICAL_KINDS,
  PITCH_FX_4X_LIGHT_KINDS,
  PITCH_FX_VISUAL_REGISTRY,
  PITCH_SPRITE_ACTION_SPECS,
  PITCH_SPRITE_FOOT_Y,
  PITCH_SPRITE_ON_DEMAND_ACTIONS,
  PitchFxPool,
  bakePitchPlayerFrameGrid,
  buildCurlRibbonEdges,
  computePixelGridBounds,
  hashPixelGrid,
  resolvePassTrailStyle,
  resolveShotImpactFxBurst,
} from '../engine/pitchPixelSprites';
import { summarizePassLedger } from '../engine/pitchPassLedger';
import { createPitchSimState, FIXED_DT, stepPitchSim } from '../engine/pitchSimEngine';
import { PITCH_SPRITE_ACTIONS } from '../engine/pitchSimTypes';
import type { BallState, PitchSimState, PitchSpriteAction, PlayerAgentState } from '../engine/pitchSimTypes';
import {
  CURL_READ_DELAY_MAX_SEC,
  isCarrierPressEscaping,
  resolveCurlReadDelaySec,
  resolveCutInCurlerLean,
  resolveDuelWinExitPose,
  tryCarrierPressEscape,
} from '../engine/pitchSkillBallPhysics';
import skillPhysicsSrc from '../engine/pitchSkillBallPhysics.ts?raw';
import {
  DOUBLE_MOVE_CHECK_TICKS,
  DOUBLE_MOVE_CYCLE_TICKS,
  resolveBoxDoubleMovementTarget,
  resolveCutInCurlCarryBonus,
} from '../engine/pitchTacticalAiEngine';
import tacticalAiSrc from '../engine/pitchTacticalAiEngine.ts?raw';
import { buildTeamAgentProfiles } from '../engine/pitchTacticalParams';
import { makePlayerAppearance } from '../types/appearance';
import type { TacticId } from '../types/league';
import type { Player } from '../types/player';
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
    seed: `v1259-${m}-live`,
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

type ProfileInput = Parameters<typeof resolveBallMasteryProfile>[0];

type ArchetypeOver = Omit<Partial<ProfileInput>, 'attrs'> & { attrs?: Partial<ProfileInput['attrs']> };
const ARCHETYPE_ATTRS: ProfileInput['attrs'] = { pac: 86, sho: 84, pas: 84, dri: 92, def: 38, phy: 66, aer: 52, cro: 80 };

function archetype(over: ArchetypeOver): ProfileInput {
  return {
    position: 'FW',
    subPosition: 'RW',
    ovr: 88,
    isStar: true,
    heightTier: 'M',
    playstyles: [],
    footballIq: 86,
    composure: 86,
    ...over,
    attrs: { ...ARCHETYPE_ATTRS, ...over.attrs },
  } as ProfileInput;
}

function topStyle(m: BallMasteryProfile): string {
  return [...BALL_MASTERY_STYLES].sort((a, b) => m.shares[b] - m.shares[a])[0];
}

/** The agent profile the engine builds for a real player of the data (by his Korean name). */
function realProfile(name: string): PlayerAgentState['profile'] {
  const p = ALL_PLAYERS.find((q) => q.name === name);
  if (!p) throw new Error(`no player ${name}`);
  const base = ALL_PLAYERS.filter((q) => q.id !== p.id).slice(0, 11);
  const idx = FORMATIONS['4-3-3'].slots.findIndex((s) => s.position === p.position && s.position !== 'GK');
  const starters = base.map((b, i) => (i === idx ? p : b));
  const profiles = buildTeamAgentProfiles(
    { formation: '4-3-3', tactic: 'balanced', starters, managerTraitId: null, managerOvr: 80 } as never,
    0,
  );
  return profiles[idx];
}

const TIERS = ['S', 'M', 'L'] as const;

function bakeFrame(frameIndex: number, tier: (typeof TIERS)[number], hair: Parameters<typeof makePlayerAppearance>[2]): PixelGrid {
  return bakePitchPlayerFrameGrid({
    frameIndex,
    appearance: makePlayerAppearance(tier, 3, hair, 'dark_brown', 'normal'),
    kitPrimary: '#2563eb',
    kitSecondary: '#f8fafc',
    isGk: false,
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

/** A still midfield moment: the home no. 6 on the ball in the middle, an away man stood off him. */
function pressMoment(): { sim: PitchSimState; carrier: PlayerAgentState; presser: PlayerAgentState } {
  const sim = makeLiveHalf(4, 'balanced');
  sim.kickoffPending = null;
  sim.director = null;
  sim.restart = null;
  sim.activeDuel = null;
  sim.activeSkillMove = null;
  const carrier = sim.homeAgents[6];
  // a deep-lying playmaker who reads the press (an orchestrator in midfield)
  carrier.profile = {
    ...carrier.profile,
    playerId: 'v1259-press-escape-mf',
    position: 'MF',
    subPosition: 'CM',
    playstyles: ['deep_playmaker'],
    footballIq: 94,
    composure: 93,
    attrs: { ...carrier.profile.attrs, dri: 90, pas: 92, pac: 76, phy: 70 },
  };
  carrier.ballMastery = undefined;
  carrier.ballMasteryAt = undefined;
  carrier.x = 0.5;
  carrier.y = 0.5;
  carrier.vx = 0.03;
  carrier.vy = 0;
  carrier.facingAngle = 0;
  carrier.spriteAction = 'dribble_run';
  carrier.spriteActionLockTimer = 0;
  sim.ball.ownerTeamIsHome = true;
  sim.ball.ownerIdx = 6;
  sim.ball.x = 0.503;
  sim.ball.y = 0.5;
  sim.ball.z = 0;
  const presser = sim.awayAgents[8];
  presser.x = 0.52;
  presser.y = 0.505;
  presser.vx = -0.05;
  presser.vy = 0;
  return { sim, carrier, presser };
}

// ============================================================================
// 1. The mastery curves
// ============================================================================

describe('v12.59.0 always-on ball mastery: who plays it and how', () => {
  it('1. mastery is a smooth logistic of the technique blend: no step anywhere, a clumsy centre-back plays it plainly', () => {
    let prev = -1;
    let maxStep = 0;
    for (let dri = 50; dri <= 99; dri += 1) {
      const m = resolveBallMasteryProfile(archetype({ attrs: { dri, pac: 80, phy: 70 }, footballIq: 80, composure: 80 })).mastery;
      expect(m).toBeGreaterThan(prev);
      if (prev >= 0) maxStep = Math.max(maxStep, m - prev);
      prev = m;
    }
    // the steepest point of the curve moves less than 4 points of mastery per DRI point
    expect(maxStep).toBeLessThan(0.05);
    expect(resolveBallMasteryProfile(archetype({ attrs: { dri: 80, pac: 80, phy: 70 }, footballIq: 80, composure: 80 })).mastery).toBeCloseTo(0.5, 2);
    // the shares are a mix that always sums to one
    const s = resolveBallMasteryProfile(archetype({ attrs: {} })).shares;
    expect(BALL_MASTERY_STYLES.reduce((a, k) => a + s[k], 0)).toBeCloseTo(1, 9);
    // the keeper never plays it; a clumsy centre-back (low DRI, big frame) next to never
    expect(resolveBallMasteryProfile(archetype({ position: 'GK', attrs: {} })).mastery).toBe(0);
    const cb = resolveBallMasteryProfile(
      archetype({ position: 'DF', subPosition: 'CB', heightTier: 'L', isStar: false, attrs: { dri: 54, phy: 86, pac: 62, pas: 60 }, footballIq: 72, composure: 72 }),
    );
    expect(cb.mastery).toBeLessThan(0.02);
    expect(resolvePressEscapeChance(cb, 1)).toBeLessThan(0.01);
    expect(resolveTackleHurdleChance(cb)).toBeLessThan(0.01);
  });

  it('2. the four ways each lean on their own attributes (continuously): the small frame, the strong low body, flair, reading the press', () => {
    const base = { attrs: { dri: 93, pac: 86, phy: 68 } };
    // a smaller frame -> more of the magnet touch
    const small = resolveBallMasteryProfile(archetype({ ...base, heightTier: 'S' }));
    const tall = resolveBallMasteryProfile(archetype({ ...base, heightTier: 'L' }));
    expect(small.shares.magnet).toBeGreaterThan(tall.shares.magnet);
    // a stronger body on the same technique -> more of the low centre
    const strong = resolveBallMasteryProfile(archetype({ attrs: { dri: 93, pac: 86, phy: 84 } }));
    const slight = resolveBallMasteryProfile(archetype({ attrs: { dri: 93, pac: 86, phy: 60 } }));
    expect(strong.shares.low_centre).toBeGreaterThan(slight.shares.low_centre * 2);
    // flair (a winger / a ten) -> more rhythm on the ball
    const flair = resolveBallMasteryProfile(archetype({ ...base, playstyles: ['classic_winger'] }));
    const plain = resolveBallMasteryProfile(archetype(base));
    expect(flair.shares.rhythm).toBeGreaterThan(plain.shares.rhythm * 1.5);
    // a midfielder who reads the game -> the press escape
    const mf = resolveBallMasteryProfile(
      archetype({ ...base, position: 'MF', subPosition: 'CM', playstyles: ['deep_playmaker'], footballIq: 94, composure: 93, attrs: { dri: 88, pas: 92, pac: 74, phy: 70 } }),
    );
    expect(topStyle(mf)).toBe('press_escape');
    expect(mf.shares.press_escape).toBeGreaterThan(0.6);
    // and the archetypes come out as their way: Messi type (small, glued), Hazard type (strong low body)
    expect(topStyle(resolveBallMasteryProfile(archetype({ heightTier: 'S', playstyles: ['inverted_winger'], attrs: { dri: 96, pac: 85, phy: 62 } })))).toBe('magnet');
    expect(topStyle(resolveBallMasteryProfile(archetype({ attrs: { dri: 93, pac: 88, phy: 82 } })))).toBe('low_centre');
    expect(topStyle(resolveBallMasteryProfile(archetype({ playstyles: ['classic_winger'], attrs: { dri: 91, pac: 92, phy: 66 } })))).toBe('rhythm');
  });

  it('3. on the real data: Messi glued to the ball, Vinícius on rhythm, the midfield masters turning out of the press, Maguire plain', () => {
    const messi = resolveBallMasteryProfile(realProfile('리오넬 메시'));
    expect(messi.mastery).toBeGreaterThan(0.95);
    expect(topStyle(messi)).toBe('magnet');
    expect(topStyle(resolveBallMasteryProfile(realProfile('비니시우스 주니오르')))).toBe('rhythm');
    for (const name of ['토니 크로스', '로드리', '페드리', '안드레스 이니에스타']) {
      expect(topStyle(resolveBallMasteryProfile(realProfile(name))), name).toBe('press_escape');
    }
    // the strong low body: Ronaldinho carries far more of it than the slight Messi
    expect(resolveBallMasteryProfile(realProfile('호나우지뉴')).shares.low_centre).toBeGreaterThan(messi.shares.low_centre * 3);
    expect(resolveBallMasteryProfile(realProfile('해리 매과이어')).mastery).toBeLessThan(0.05);
  });

  it('4. the touch: more of it the closer the man, always away from him, the ball kept closer, the turn out of a press read from the turn it needs', () => {
    // pressure is a smoothstep of the gap, a touch chance rises with it and with mastery
    expect(resolveBallMasteryPressure(1.2)).toBe(1);
    expect(resolveBallMasteryPressure(7.5)).toBe(0);
    let prevP = 2;
    for (let d = 0.5; d <= 8; d += 0.25) {
      const p = resolveBallMasteryPressure(d);
      expect(p).toBeLessThanOrEqual(prevP);
      prevP = p;
    }
    expect(resolveBallMasteryTouchChance(0.9, 1)).toBeGreaterThan(resolveBallMasteryTouchChance(0.9, 0.3));
    expect(resolveBallMasteryTouchChance(0.9, 1)).toBeGreaterThan(resolveBallMasteryTouchChance(0.4, 1));
    expect(resolveBallMasteryTouchChance(1, 1)).toBeLessThan(0.45);
    // every plan turns the ball away from the man's side and keeps it closer than a knock-on
    const m = resolveBallMasteryProfile(archetype({ heightTier: 'S', playstyles: ['inverted_winger'], attrs: { dri: 96 } }));
    const poses = new Set<string>();
    for (let i = 0; i < 40; i += 1) {
      const u = (i + 0.5) / 40;
      for (const side of [1, -1]) {
        const plan = planBallMasteryTouch(m, { pressure01: 0.8, defenderAhead: 0.6, defenderSide: side, speed01: 0.6 }, u, 1 - u);
        expect(Math.sign(plan.turnRad)).toBe(-side);
        expect(plan.knockScale).toBeLessThan(1);
        expect((BALL_MASTERY_POSES as readonly string[]).includes(plan.pose)).toBe(true);
        poses.add(plan.pose);
      }
    }
    expect(poses.size).toBeGreaterThanOrEqual(5);
    // the escape turn: a quarter turn -> the outside hook, a half turn -> the sole pivot, a charging man
    // let by (la pausa) by a calm one; the spin through the blind side in between
    const turn = (turnRad: number, presserClosingMs: number, u: number) =>
      resolvePressEscapeTurn({ turnRad, presserClosingMs, mastery: 0.95, composure: 92, u });
    expect(turn(0.9, 0, 0.99)).toBe('escape_outside_hook');
    expect(turn(2.6, 0, 0.99)).toBe('escape_sole_pivot_turn');
    expect(turn(1.8, 0, 0.05)).toBe('escape_spin_turn');
    expect(turn(1.2, 7, 0.05)).toBe('escape_la_pausa');
    expect(turn(1.2, 0, 0.05)).not.toBe('escape_la_pausa');
    expect(LA_PAUSA_HOLD_SEC).toBeGreaterThan(0.3);
    for (const v of Object.values(PRESS_ESCAPE_LOCK_SEC)) expect(v).toBeGreaterThan(0.3);
  });
});

// ============================================================================
// 2. In play: the press escape, the duel exit, determinism and balance
// ============================================================================

describe('v12.59.0 ball mastery in play', () => {
  it('5. a pressed midfield master turns out of it away from the man, without drawing on the match random stream', () => {
    let fired = 0;
    for (let k = 0; k < 120 && fired === 0; k += 1) {
      const { sim, carrier, presser } = pressMoment();
      sim.simTime = 30 + k / 60;
      const rng = sim.rngState;
      const before = Math.hypot((carrier.x - presser.x) * 105, (carrier.y - presser.y) * 68);
      if (!tryCarrierPressEscape(sim, carrier, presser)) {
        expect(sim.rngState).toBe(rng);
        continue;
      }
      fired += 1;
      expect(sim.rngState).toBe(rng);
      expect(Object.keys(PRESS_ESCAPE_LOCK_SEC)).toContain(carrier.spriteAction);
      expect(isCarrierPressEscaping(sim, carrier)).toBe(true);
      const after = Math.hypot((carrier.targetX - presser.x) * 105, (carrier.targetY - presser.y) * 68);
      expect(after).toBeGreaterThan(before);
      expect(sim.stats.pressEscapeTurns).toBe(1);
      // the cooldown: not straight into another one
      expect(tryCarrierPressEscape(sim, carrier, presser)).toBe(false);
    }
    expect(fired).toBe(1);
    // the scripted (multiplayer) director picture is never re-shaped
    const scripted = pressMoment();
    scripted.sim.director = { live: false } as never;
    for (let k = 0; k < 120; k += 1) {
      scripted.sim.simTime = 30 + k / 60;
      expect(tryCarrierPressEscape(scripted.sim, scripted.carrier, scripted.presser)).toBe(false);
      expect(resolveDuelWinExitPose(scripted.sim, scripted.carrier)).toBe('sprint');
    }
  });

  it('6. the man who wins a take-on goes away in his own way (more often the better he is); the keeper and a plain man burst', () => {
    const { sim, carrier } = pressMoment();
    const exits = new Set<PitchSpriteAction>();
    for (let k = 0; k < 400; k += 1) {
      sim.simTime = 100 + k;
      carrier.ballMasteryAt = undefined;
      exits.add(resolveDuelWinExitPose(sim, carrier));
    }
    expect(exits.has('sprint')).toBe(true);
    expect([...exits].some((e) => e.startsWith('escape_') || e.startsWith('mastery_'))).toBe(true);
    const keeper = sim.homeAgents[0];
    for (let k = 0; k < 50; k += 1) {
      sim.simTime = 600 + k;
      expect(resolveDuelWinExitPose(sim, keeper)).toBe('sprint');
    }
  });

  it('7. the same seed plays the same half: the match random stream, the stats and every man are identical', { timeout: 30_000 }, () => {
    const run = () => {
      const sim = makeLiveHalf(2, 'gegenpressing');
      for (let i = 0; i < 60 * 120 && !sim.completed; i += 1) stepPitchSim(sim, FIXED_DT);
      return {
        rng: sim.rngState,
        stats: JSON.stringify(sim.stats),
        men: [...sim.homeAgents, ...sim.awayAgents].map((a) => `${a.x.toFixed(6)},${a.y.toFixed(6)},${a.spriteAction}`).join('|'),
        ball: `${sim.ball.x.toFixed(6)},${sim.ball.y.toFixed(6)},${sim.passLaunchSeq ?? ''}`,
      };
    };
    expect(run()).toEqual(run());
  });

  describe('real halves', () => {
    const halves = [0, 1, 3].map((m) => {
      const sim = makeLiveHalf(m, m === 1 ? 'gegenpressing' : m === 3 ? 'possession' : 'balanced');
      for (let i = 0; i < 60 * 300 && !sim.completed; i += 1) stepPitchSim(sim, FIXED_DT);
      return sim;
    });
    const sum = (f: (s: PitchSimState) => number) => halves.reduce((a, s) => a + f(s), 0);

    it('8. mastery is everywhere in real play but never invincible: the take-on is still a contest, the ball still gets lost', { timeout: 120_000 }, () => {
      for (const sim of halves) expect(sim.completed).toBe(true);
      expect(sum((s) => s.stats.ballMasteryTouches ?? 0)).toBeGreaterThan(5);
      expect(sum((s) => s.stats.pressEscapeTurns ?? 0)).toBeGreaterThan(0);
      // v12.84 the duel share is read over eight halves: the three above hold ~7 physical duels, where one
      // duel moves the share by 0.14
      const duelHalves = [
        ...halves,
        ...[2, 4, 5, 6, 7].map((m) => {
          const sim = makeLiveHalf(m, 'balanced');
          for (let i = 0; i < 60 * 300 && !sim.completed; i += 1) stepPitchSim(sim, FIXED_DT);
          return sim;
        }),
      ];
      const duels = duelHalves.reduce((a, s) => a + s.stats.physicalDuels, 0);
      const atkWins = duelHalves.reduce((a, s) => a + s.stats.physicalDuelAtkWins, 0);
      expect(duels).toBeGreaterThan(10);
      expect(atkWins / duels).toBeLessThan(0.8);
      // v12.85 a carry that gets away is read over the same eight halves (~0.35 a half: three halves can
      // hold none now that a touch toward a line is weighted to stay on the pitch)
      expect(duelHalves.reduce((a, s) => a + (s.stats.looseFromCarry ?? 0), 0)).toBeGreaterThan(0);
      // v12.67: read the pass ledger (one pass, one outcome) - the legacy counters credit a team-mate's
      // loose-ball pick-up as a completion, so with some rosters they can top 100%
      const ok = sum((s) => summarizePassLedger(s.stats.passLedger, 'both').ok);
      const att = sum((s) => summarizePassLedger(s.stats.passLedger, 'both').att);
      expect(att).toBeGreaterThan(40);
      expect(ok / att).toBeGreaterThan(0.7);
      expect(ok / att).toBeLessThan(0.95);
    });

    it('9. the kill pass, the first-time pass and the double movement happen in real play', () => {
      expect(sum((s) => s.stats.killPasses ?? 0)).toBeGreaterThan(0);
      expect(sum((s) => s.stats.oneTouchPasses ?? 0)).toBeGreaterThan(sum((s) => s.stats.killPasses ?? 0));
      expect(sum((s) => s.stats.doubleMovements ?? 0)).toBeGreaterThan(0);
      // every pass is counted once at its launch
      for (const sim of halves) expect(sim.passLaunchSeq ?? 0).toBeGreaterThanOrEqual(sim.stats.killPasses ?? 0);
    });
  });
});

// ============================================================================
// 3. The new 64x64 bodies
// ============================================================================

describe('v12.59.0 the twelve mastery bodies', () => {
  it('10. all twelve bake clean at every height: one blob, nothing clipped, no repeated neighbour, on the sole line unless in the air; drawn only when first used', () => {
    const airborne = new Set<string>(['mastery_tackle_hurdle', 'mastery_sole_drag_shuffle', 'mastery_rhythm_stepover']);
    expect(BALL_MASTERY_POSES.length).toBe(12);
    for (const action of BALL_MASTERY_POSES) {
      const spec = PITCH_SPRITE_ACTION_SPECS[action];
      expect(spec.loop, action).toBe(false);
      expect(spec.frameCount, action).toBeGreaterThanOrEqual(6);
      expect(PITCH_SPRITE_ON_DEMAND_ACTIONS, action).toContain(action);
      for (const tier of TIERS) {
        for (const hair of ['short_neat', 'ponytail', 'afro'] as const) {
          const hashes: number[] = [];
          let grounded = 0;
          for (let i = 0; i < spec.frameCount; i += 1) {
            const g = bakeFrame(spec.startFrame + i, tier, hair);
            expect(countBlobs4(g), `${action} ${tier} ${hair} ${i}`).toBe(1);
            for (let x = 0; x < g.w; x += 1) expect(g.get(x, 0)).toBeFalsy();
            for (let y = 0; y < g.h; y += 1) {
              expect(g.get(0, y)).toBeFalsy();
              expect(g.get(g.w - 1, y)).toBeFalsy();
            }
            const b = computePixelGridBounds(g);
            expect(b.maxY).toBeLessThanOrEqual(PITCH_SPRITE_FOOT_Y + 1);
            if (b.maxY >= PITCH_SPRITE_FOOT_Y) grounded += 1;
            hashes.push(hashPixelGrid(g));
          }
          for (let i = 1; i < hashes.length; i += 1) expect(hashes[i], `${action} ${tier} ${hair} ${i}`).not.toBe(hashes[i - 1]);
          // a body on the grass keeps a foot planted (no gliding); the hops land again
          if (!airborne.has(action)) expect(grounded, action).toBeGreaterThanOrEqual(spec.frameCount - 1);
          else expect(grounded, action).toBeGreaterThanOrEqual(2);
        }
      }
    }
    // appended after the v12.58 bodies, in order
    const first = PITCH_SPRITE_ACTIONS.indexOf('mastery_magnet_touch');
    expect(PITCH_SPRITE_ACTIONS.indexOf('block_lunge')).toBe(first - 1);
    // v12.76 appends the 12 duel / escape bodies after them
    expect(PITCH_SPRITE_ACTIONS.slice(first, first + BALL_MASTERY_POSES.length)).toEqual([...BALL_MASTERY_POSES]);
  });
});

// ============================================================================
// 4. Impact effects (render only)
// ============================================================================

const flyingBall = (over: Partial<BallState>): Pick<BallState, 'zipPass' | 'killPass' | 'oneTouchPass' | 'ownerIdx' | 'flightType' | 'flightProgress'> => ({
  zipPass: false,
  killPass: false,
  oneTouchPass: false,
  ownerIdx: null,
  flightType: 'ground_pass',
  flightProgress: 0.4,
  ...over,
});

describe('v12.59.0 impact effects at 1x / 2x', () => {
  it('11. the strike shockwave and the touch spark are field effects, crisp at 2x, gone at 4x (the 4x light tier is as it was)', () => {
    for (const kind of ['strike_shockwave', 'touch_spark'] as const) {
      expect(PITCH_FIELD_FX_KINDS).toContain(kind);
      expect(PITCH_FX_VISUAL_REGISTRY[kind]).toBeDefined();
      expect(PITCH_FX_2X_CRITICAL_KINDS.has(kind)).toBe(true);
      expect(PITCH_FX_4X_LIGHT_KINDS.has(kind)).toBe(false);
      const pool = new PitchFxPool(64);
      expect(pool.spawn({ kind, x: 10, y: 10, speedMult: 1 })).toBeGreaterThan(0);
      expect(pool.spawn({ kind, x: 10, y: 10, speedMult: 2 })).toBeGreaterThan(0);
      expect(pool.spawn({ kind, x: 10, y: 10, speedMult: 4 })).toBe(0);
    }
    expect([...PITCH_FX_4X_LIGHT_KINDS].sort()).toEqual(['header_shock', 'impact_flash', 'kick_arc', 'save_starburst']);
    // short-lived, restrained colours (no neon)
    expect(PITCH_FX_VISUAL_REGISTRY.strike_shockwave.defaultTtl).toBeLessThanOrEqual(0.3);
    expect(PITCH_FX_VISUAL_REGISTRY.touch_spark.defaultTtl).toBeLessThanOrEqual(0.2);
  });

  it('12. the heavy strikes crack: biggest for the scissors / bicycle, then the volley, then the drive, harder hit = bigger, never for a placed side-foot', () => {
    const wave = (style: Parameters<typeof resolveShotImpactFxBurst>[0], air: boolean, pose?: PitchSpriteAction, ms?: number) =>
      resolveShotImpactFxBurst(style, air, pose, ms).find((f) => f.kind === 'strike_shockwave');
    const bicycle = wave('first_time_volley', true, 'shot_bicycle_kick', 28)!;
    const scissors = wave('first_time_volley', true, 'shot_scissors_volley', 28)!;
    const volley = wave('first_time_volley', true, 'volley_kick', 28)!;
    const drive = wave('power_drive', false, 'power_kick', 28)!;
    expect(bicycle.sizeMult).toBeGreaterThan(volley.sizeMult!);
    expect(scissors.sizeMult).toBe(bicycle.sizeMult);
    expect(volley.sizeMult).toBeGreaterThan(drive.sizeMult!);
    expect(wave('power_drive', false, 'power_kick', 32)!.sizeMult).toBeGreaterThan(wave('power_drive', false, 'power_kick', 20)!.sizeMult!);
    expect(wave('knuckleball', false)).toBeDefined();
    expect(wave('finesse_curler', false)).toBeUndefined();
    expect(wave('low_driven', false)).toBeUndefined();
    expect(wave('chip_lob', false)).toBeUndefined();
    // it comes first in the burst (drawn under the arc and the spark)
    expect(resolveShotImpactFxBurst('power_drive', false, 'power_kick', 28)[0].kind).toBe('strike_shockwave');
    // the curler keeps its ribbon
    expect(resolveShotImpactFxBurst('finesse_curler', false).some((f) => f.kind === 'curve_ribbon')).toBe(true);
  });

  it('13. the pass trails: the kill pass gold with a glint, the elite zip as was, the first-time pass short; 2x the core only, 4x none', () => {
    const kill1 = resolvePassTrailStyle(flyingBall({ killPass: true, flightType: 'through_ball' }), 1)!;
    expect(kill1.kind).toBe('kill');
    expect(kill1.tipGlint).toBe(true);
    expect(kill1.glowAlpha).toBeGreaterThan(0);
    const kill2 = resolvePassTrailStyle(flyingBall({ killPass: true, flightType: 'through_ball' }), 2)!;
    expect(kill2.kind).toBe('kill');
    expect(kill2.glowAlpha).toBe(0);
    expect(kill2.tipGlint).toBe(false);
    expect(kill2.turfFlecks).toBe(false);
    expect(kill2.coreAlpha).toBeLessThan(kill1.coreAlpha);
    // the kill pass outranks the zip, the zip the first-time pass
    expect(resolvePassTrailStyle(flyingBall({ killPass: true, zipPass: true, oneTouchPass: true }), 1)!.kind).toBe('kill');
    expect(resolvePassTrailStyle(flyingBall({ zipPass: true, oneTouchPass: true }), 1)!.kind).toBe('zip');
    const one = resolvePassTrailStyle(flyingBall({ oneTouchPass: true }), 1)!;
    expect(one.kind).toBe('one_touch');
    expect(one.tailPoints).toBeGreaterThan(0);
    expect(one.glowAlpha).toBe(0);
    // a plain pass, a ball at a foot, a landed ball, a cross and anything at 4x: no trail
    expect(resolvePassTrailStyle(flyingBall({}), 1)).toBeNull();
    expect(resolvePassTrailStyle(flyingBall({ killPass: true, ownerIdx: 4 }), 1)).toBeNull();
    expect(resolvePassTrailStyle(flyingBall({ killPass: true, flightProgress: 1 }), 1)).toBeNull();
    expect(resolvePassTrailStyle(flyingBall({ killPass: true, flightType: 'cross' }), 1)).toBeNull();
    for (const b of [{ killPass: true }, { zipPass: true }, { oneTouchPass: true }]) {
      expect(resolvePassTrailStyle(flyingBall(b), 4)).toBeNull();
    }
    // the lofted kill ball keeps its streak (no turf flecks in the air)
    const lofted = resolvePassTrailStyle(flyingBall({ killPass: true, flightType: 'long_switch' }), 1)!;
    expect(lofted.kind).toBe('kill');
    expect(lofted.turfFlecks).toBe(false);
  });

  it('14. the curl ribbon tapers from a hair to its full width at the ball and leans to the outside of the bend', () => {
    const pts = Array.from({ length: 12 }, (_, i) => ({ x: i * 10, y: (i * i) * 0.6 }));
    const { left, right, bend } = buildCurlRibbonEdges(pts, 4);
    expect(left.length).toBe(12);
    expect(right.length).toBe(12);
    expect(bend).toBe(1);
    const width = (i: number) => Math.hypot(left[i].x - right[i].x, left[i].y - right[i].y);
    for (let i = 1; i < 12; i += 1) expect(width(i)).toBeGreaterThanOrEqual(width(i - 1) - 1e-9);
    expect(width(0)).toBeLessThan(width(11) * 0.2);
    expect(width(11)).toBeCloseTo(8, 5);
    const mirrored = buildCurlRibbonEdges(pts.map((p) => ({ x: p.x, y: -p.y })), 4);
    expect(mirrored.bend).toBe(-1);
    expect(buildCurlRibbonEdges(Array.from({ length: 6 }, (_, i) => ({ x: i, y: 0 })), 4).bend).toBe(0);
    expect(buildCurlRibbonEdges([{ x: 0, y: 0 }], 4).left).toEqual([]);
  });

  it('15. the effects are drawn by the renderer only: sparks and trails read the ball, never the match random stream; no blur, no zoom', () => {
    expect(pitchMatch2dSrc).toContain('resolvePassTrailStyle(');
    expect(pitchMatch2dSrc).toContain('drawCurlRibbon(');
    expect(pitchMatch2dSrc).toContain("kind: 'touch_spark'");
    expect(pitchMatch2dSrc).not.toContain('nextSimRng');
    for (const src of [pitchMatch2dSrc, liveBroadcastSrc]) {
      expect(src).not.toMatch(/backdrop-blur/);
      expect(src).not.toMatch(/\bzoom:/);
    }
    for (const src of [masterySrc, skillPhysicsSrc, tacticalAiSrc]) {
      expect(src.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')).not.toMatch(/Math\.random\(/);
    }
  });
});

// ============================================================================
// 5. The cut-in curler and the double movement
// ============================================================================

describe('v12.59.0 the cut-in curler and the movement in the box', () => {
  const winger = (cutInsideBias: number, sho: number, y: number, vy: number) =>
    ({ profile: { cutInsideBias, attrs: { sho } }, y, vy }) as unknown as PlayerAgentState;

  it('16. the cut-in curler: a smooth pull to the curler spot, a curl the keeper reads late, both continuous and only for the man who comes inside', () => {
    // the lean grows with how much he likes to come inside and how fast he is coming in
    expect(resolveCutInCurlerLean(winger(0.2, 85, 0.2, 0.05))).toBe(0);
    expect(resolveCutInCurlerLean(winger(0.9, 85, 0.2, 0.08))).toBeCloseTo(1, 5);
    expect(resolveCutInCurlerLean(winger(0.9, 85, 0.2, 0))).toBeCloseTo(0.5, 5);
    let prev = -1;
    for (let b = 0.3; b <= 0.9; b += 0.05) {
      const l = resolveCutInCurlerLean(winger(b, 85, 0.2, 0.04));
      expect(l).toBeGreaterThanOrEqual(prev);
      prev = l;
    }
    // the carry pull toward a curler spot: none from the middle or going wide, more for the better striker
    const spot = { x: 0.78, y: 0.36 };
    const prof = (cutInsideBias: number, sho: number) => ({ cutInsideBias, attrs: { sho } }) as never;
    expect(resolveCutInCurlCarryBonus(prof(0.9, 88), true, { x: 0.74, y: 0.2 }, spot)).toBeGreaterThan(0);
    expect(resolveCutInCurlCarryBonus(prof(0.9, 88), true, { x: 0.74, y: 0.2 }, spot)).toBeGreaterThan(
      resolveCutInCurlCarryBonus(prof(0.9, 72), true, { x: 0.74, y: 0.2 }, spot),
    );
    expect(resolveCutInCurlCarryBonus(prof(0.9, 88), true, { x: 0.74, y: 0.45 }, spot)).toBe(0);
    expect(resolveCutInCurlCarryBonus(prof(0.9, 88), true, { x: 0.74, y: 0.2 }, { x: 0.78, y: 0.12 })).toBe(0);
    expect(resolveCutInCurlCarryBonus(prof(0.2, 88), true, { x: 0.74, y: 0.2 }, spot)).toBe(0);
    // the keeper reads the swerve a beat late: only for curlers, up to a tenth of a second
    expect(resolveCurlReadDelaySec(winger(0.9, 95, 0.2, 0.08), 'power_drive')).toBe(0);
    const best = resolveCurlReadDelaySec(winger(0.9, 95, 0.2, 0.08), 'finesse_curler');
    expect(best).toBeCloseTo(CURL_READ_DELAY_MAX_SEC, 6);
    expect(CURL_READ_DELAY_MAX_SEC).toBeLessThanOrEqual(0.1);
    expect(resolveCurlReadDelaySec(winger(0.2, 82, 0.2, 0), 'finesse_curler')).toBeGreaterThan(0);
    expect(resolveCurlReadDelaySec(winger(0.2, 82, 0.2, 0), 'finesse_curler')).toBeLessThan(best * 0.5);
    expect(resolveCurlReadDelaySec(winger(0.9, 60, 0.2, 0.08), 'trivela_curler')).toBe(0);
    // only the live-resolved keeper reads it (the scripted mode is untouched)
    expect(tacticalAiSrc).toContain('...(state.liveResolve ? { curlReadDelaySec: resolveCurlReadDelaySec(carrier, shotStyle) } : {})');
  });

  it('17. the double movement: a check toward the ball, then the dart in behind his man on the far side - sharper for a clever striker, always in the box', () => {
    const marker = { x: 0.9, y: 0.5, sentOff: false } as PlayerAgentState;
    const opp = [{ x: 0.99, y: 0.5, sentOff: false } as PlayerAgentState, marker];
    const striker = (iq: number) =>
      ({ profile: { playstyles: ['poacher'], subPosition: 'ST', footballIq: iq, attrs: {}, ovr: 85 } }) as unknown as PlayerAgentState;
    const at = (iq: number, tickIdx: number) =>
      resolveBoxDoubleMovementTarget({ agent: striker(iq), slot: 0, baseX: 0.9, baseY: 0.52, ballX: 0.8, ballY: 0.15, oppAgents: opp, isHome: true, tickIdx });
    const check = at(92, 0);
    const dart = at(92, DOUBLE_MOVE_CHECK_TICKS + 5);
    expect(check.phase).toBe('check');
    expect(dart.phase).toBe('dart');
    expect(DOUBLE_MOVE_CHECK_TICKS).toBeLessThan(DOUBLE_MOVE_CYCLE_TICKS);
    // the check comes toward the ball, the dart goes beyond his man, away from the ball and nearer goal
    expect(check.y).toBeLessThan(0.52);
    expect(dart.y).toBeGreaterThan(marker.y);
    expect(dart.x).toBeGreaterThan(marker.x);
    // a cleverer striker makes the bigger movement
    const dull = at(62, DOUBLE_MOVE_CHECK_TICKS + 5);
    expect(Math.hypot(dart.x - 0.9, dart.y - 0.52)).toBeGreaterThan(Math.hypot(dull.x - 0.9, dull.y - 0.52));
    for (const t of [0, 30, 60, 100, 149]) {
      const p = at(92, t);
      expect(p.x).toBeGreaterThanOrEqual(0.84);
      expect(p.x).toBeLessThanOrEqual(0.97);
      expect(p.y).toBeGreaterThanOrEqual(0.3);
      expect(p.y).toBeLessThanOrEqual(0.7);
    }
    // no man near him: he holds his spot
    expect(resolveBoxDoubleMovementTarget({ agent: striker(92), slot: 0, baseX: 0.9, baseY: 0.52, ballX: 0.8, ballY: 0.15, oppAgents: [opp[0]], isHome: true, tickIdx: 0 }).phase).toBe('none');
  });
});

// ============================================================================
// Release
// ============================================================================

describe('v12.59.0 release', () => {
  it('18. ships as v12.59.0 on top of the 5-tab window, the guides and the tutorial in step, no meta words', () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 1].version).toBe('v12.59.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 1].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 2].version).toBe('v12.58.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 2].tag).toBe('FEATURE');
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    // its tab stays while it is in the 5-update window and rolls off after (the note itself stays)
    expect(whatsNewSrc.includes('version="v12.59.0"')).toBe(isInReleaseWindow('v12.59.0'));
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    // the v12.54.0 tab rolled off the popup (it lives on in the full patch notes)
    expect(whatsNewSrc).not.toContain('version="v12.54.0"');
    expect(PATCH_NOTES.some((n) => n.version === 'v12.54.0')).toBe(true);
    expect(whatsNewSrc.match(/\bisLatest\b\n/g)?.length ?? 0).toBe(1);
    const note = [PATCH_NOTES[NOTES_SINCE_V1260 + 1].codename, PATCH_NOTES[NOTES_SINCE_V1260 + 1].summary, ...PATCH_NOTES[NOTES_SINCE_V1260 + 1].sections.flatMap((t) => [t.category, ...t.items])].join('\n');
    expect(note).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(whatsNewSrc).not.toMatch(/\bAI\b|봇|컴퓨터/);
    for (const label of ['볼 마스터리', '압박 탈출', '충격파', '공동']) expect(note).toContain(label);
    expect(systemGuideSrc).toContain('(v12.59)');
    expect(systemGuideSrc).toContain('전 140종 <code className="text-emerald-300">1076</code>프레임'); // v12.76: 140 actions / 1076 frames
    const card = tutorialSrc.slice(tutorialSrc.indexOf('v12.59.0: 볼 마스터리'), tutorialSrc.indexOf('v12.58.0: 몸을 던지는'));
    expect(card.length).toBeGreaterThan(400);
    expect(card).not.toMatch(/\bAI\b|봇|컴퓨터/);
    for (const src of [whatsNewSrc, tutorialSrc]) {
      expect(src).not.toMatch(/backdrop-blur/);
      expect(src).not.toMatch(/\bzoom:/);
    }
  });
});
