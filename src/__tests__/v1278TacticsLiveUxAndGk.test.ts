import { describe, expect, it } from 'vitest';
import liveMatchBroadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import liveStarterStripSrc from '../components/league/LiveStarterStrip.tsx?raw';
import playerComparePanelSrc from '../components/common/PlayerComparePanel.tsx?raw';
import playerDetailModalSrc from '../components/common/PlayerDetailModal.tsx?raw';
import squadManagerModalSrc from '../components/league/SquadManagerModal.tsx?raw';
import effectsGuideSrc from '../components/tactics/ManagerTacticsEffectsGuide.tsx?raw';
import postMatchReportSrc from '../components/tactics/PostMatchTacticsReportCard.tsx?raw';
import pitchMatch2dSrc from '../components/league/PitchMatch2D.tsx?raw';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import systemGuideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import managerCommandEngineSrc from '../engine/managerCommandEngine.ts?raw';
import liveMoraleEngineSrc from '../engine/liveMoraleEngine.ts?raw';
import liveMatchRatingEngineSrc from '../engine/liveMatchRatingEngine.ts?raw';
import liveAssistantAdvisorSrc from '../engine/liveAssistantAdvisor.ts?raw';
import interventionImpactEngineSrc from '../engine/interventionImpactEngine.ts?raw';
import pitchSkillBallPhysicsSrc from '../engine/pitchSkillBallPhysics.ts?raw';
import pitchSimEngineSrc from '../engine/pitchSimEngine.ts?raw';
import pitchRestartEngineSrc from '../engine/pitchRestartEngine.ts?raw';
import pitchTacticalAiEngineSrc from '../engine/pitchTacticalAiEngine.ts?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT } from '../components/common/WhatsNewModal';
import { orderComparePool } from '../components/common/PlayerComparePanel';
import { FORMATIONS } from '../data/formations';
import { MANAGER_TRAITS } from '../data/managerTraits';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { calculateChemistry } from '../engine/chemistryEngine';
import { ALL_PLAYERS, buildAiClubRoster, LEAGUES } from '../engine/dataLoader';
import {
  collectMatchInterventions,
  computeInterventionImpacts,
  diffTouchlineInterventions,
  INTERVENTION_REPORT_MAX,
} from '../engine/interventionImpactEngine';
import {
  ADVISOR_COOLDOWN_MIN,
  ADVISOR_PROTECTED_UNLOCK_PCT,
  ADVISOR_WINDOW_FROM,
  ADVISOR_WINDOW_TO,
  rankBenchForSlot,
  resolveAssistantIdea,
} from '../engine/liveAssistantAdvisor';
import type { AdvisorBenchRow, AdvisorStarterRow } from '../engine/liveAssistantAdvisor';
import { computeLiveMatchRatings, LIVE_RATING_MAX, LIVE_RATING_MIN } from '../engine/liveMatchRatingEngine';
import {
  canEncourage,
  ENCOURAGE_EFFECT_MINUTES,
  PLAYER_ENCOURAGE_COOLDOWN_MIN,
  PLAYER_ENCOURAGE_MAX,
  resolveActiveTeamOrder,
  resolveEncouragementAvailability,
  TEAM_ENCOURAGE_COOLDOWN_MIN,
  TEAM_ENCOURAGE_MAX,
} from '../engine/liveMoraleEngine';
import {
  MANAGER_COMMAND_BASE,
  MANAGER_COMMAND_MAX,
  MANAGER_COMMAND_MIN,
  MANAGER_TRAIT_COMMAND,
  managerCommandGrade,
  resolveAssistantStaminaFlag,
  resolveCrisisSwitchEfficiency,
  resolveEncouragementEfficiency,
  resolveManagerCommandProfile,
  resolveMoraleRecoveryRate,
  resolveTacticalAdaptation,
} from '../engine/managerCommandEngine';
import { PITCH_KEEPER_DIVE_MAX_ROLL_RAD, resolveKeeperDiveRoll, PITCH_KEEPER_DIVE_ROLL_WEIGHTS } from '../engine/pitchPixelSprites';
import { planCornerTacticalRoutine } from '../engine/pitchSetPieceTactics';
import { commitLiveFoul, createPitchSimState, FIXED_DT, stepPitchSim } from '../engine/pitchSimEngine';
import {
  faceAgentToward,
  GK_DIVE_CONTACT_SEC,
  KEEPER_STRIP_TIMER_RATE,
  resolveKeeperBodySavePose,
  resolveKeeperDiveSide,
  resolveRunUpFacing,
  SET_PIECE_RUN_UP_FACE_SPREAD,
  stepKeeperShotSavePose,
} from '../engine/pitchSkillBallPhysics';
import { resolvePitchSpriteRowForOctant } from '../engine/pitchSimTypes';
import type { PitchSimState, PitchSpriteAction } from '../engine/pitchSimTypes';
import type { MatchEvent } from '../types/league';
import type { Player } from '../types/player';
import {
  isInReleaseWindow,
  RELEASE_DEFAULT_TAB_STATE,
  RELEASE_LATEST,
  RELEASE_RANGE,
  RELEASE_TAB_IDS_QUOTED,
} from './releaseWindow';

// ─────────────────────────────────────────────────────────────────────────────────────────────
// fixtures
// ─────────────────────────────────────────────────────────────────────────────────────────────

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

function makeLiveSim(seed: string, m: number, events: unknown[] = []): PitchSimState {
  const league = LEAGUES[m % LEAGUES.length];
  const squad = squadFor(78, m % 3);
  const opp = league.clubs[(m * 7 + 3) % league.clubs.length];
  const oppStarters = buildAiClubRoster(opp, league.id).slice(0, 11);
  return createPitchSimState({
    seed: `${seed}-${m}`,
    homeTeamId: 'home',
    awayTeamId: 'away',
    home: {
      formation: '4-3-3',
      tactic: 'balanced',
      starters: squad,
      chemistry: calculateChemistry('4-3-3', squad, 'balanced', null),
      managerTraitId: null,
      managerOvr: 84,
    },
    away: {
      formation: '4-3-3',
      tactic: 'balanced',
      starters: oppStarters,
      chemistry: calculateChemistry('4-3-3', oppStarters, 'balanced', null),
      managerTraitId: null,
      managerOvr: 82,
    },
    startMinute: 0,
    endMinute: 45,
    half: 1,
    targetHomePossession: 52,
    homeShotsTarget: 8,
    awayShotsTarget: 7,
    homeShotsOnTargetTarget: 4,
    awayShotsOnTargetTarget: 3,
    homeXgTarget: 1.2,
    awayXgTarget: 1.0,
    homeGoalsSoFar: 0,
    awayGoalsSoFar: 0,
    liveResolve: true,
    events,
    preHandledKeys: [],
  } as never);
}

const byPos = (pos: Player['position'], n: number, from = 0) =>
  ALL_PLAYERS.filter((p) => p.position === pos).slice(from, from + n);

function ev(partial: Partial<MatchEvent> & Pick<MatchEvent, 'minute' | 'type' | 'teamId'>): MatchEvent {
  return { half: partial.minute > 45 ? 2 : 1, ...partial } as MatchEvent;
}

/** Facing error (degrees) on the ground between a normalized-frame facing and the line to (gx, gy). */
function facingErrorDeg(face: number, gx: number, gy: number, x: number, y: number): number {
  const goalAng = Math.atan2((gy - y) * 68, (gx - x) * 105);
  const faceM = Math.atan2(Math.sin(face) * 68, Math.cos(face) * 105);
  let d = ((faceM - goalAng) * 180) / Math.PI;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return Math.abs(d);
}

const restartOf = (s: PitchSimState) => s.restart;

/** Deepest `<button>` nesting in a component's JSX (2+ = a button inside a button). */
function maxButtonDepth(src: string): number {
  let depth = 0;
  let max = 0;
  for (const m of src.matchAll(/<button\b|<\/button>/g)) {
    depth += m[0] === '</button>' ? -1 : 1;
    max = Math.max(max, depth);
  }
  return max;
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// PART 2 — manager command, encouragement
// ─────────────────────────────────────────────────────────────────────────────────────────────

describe('v12.78 manager command profile', () => {
  it('1) the ordinary manager is neutral: every multiplier is exactly 1 and the assistant flags at 55%', () => {
    const p = resolveManagerCommandProfile({ traitId: null, staffCoachId: null });
    expect(p).toEqual({ tactical: MANAGER_COMMAND_BASE, motivation: MANAGER_COMMAND_BASE, crisis: MANAGER_COMMAND_BASE });
    expect(resolveCrisisSwitchEfficiency(p)).toBe(1);
    expect(resolveTacticalAdaptation(p)).toBe(1);
    expect(resolveEncouragementEfficiency(p)).toBe(1);
    expect(resolveMoraleRecoveryRate(p)).toBe(1);
    expect(resolveAssistantStaminaFlag(p)).toBe(55);
    expect(resolveCrisisSwitchEfficiency(null)).toBe(1);
  });

  it('2) every trait stays inside the limits and no multiplier goes beyond its span (no inflated buffs)', () => {
    for (const id of Object.keys(MANAGER_TRAITS) as (keyof typeof MANAGER_TRAITS)[]) {
      expect(MANAGER_TRAIT_COMMAND[id]).toBeDefined();
      const p = resolveManagerCommandProfile({ traitId: id });
      for (const v of [p.tactical, p.motivation, p.crisis]) {
        expect(v).toBeGreaterThanOrEqual(MANAGER_COMMAND_MIN);
        expect(v).toBeLessThanOrEqual(MANAGER_COMMAND_MAX);
      }
      for (const [m, span] of [
        [resolveCrisisSwitchEfficiency(p), 0.15],
        [resolveTacticalAdaptation(p), 0.12],
        [resolveEncouragementEfficiency(p), 0.25],
        [resolveMoraleRecoveryRate(p), 0.35],
      ] as const) {
        expect(Math.abs(m - 1)).toBeLessThanOrEqual(span + 1e-9);
      }
      const flag = resolveAssistantStaminaFlag(p);
      expect(flag).toBeGreaterThanOrEqual(51);
      expect(flag).toBeLessThanOrEqual(59);
    }
    expect(managerCommandGrade(72)).toBe('S');
    expect(managerCommandGrade(62)).toBe('A');
    expect(managerCommandGrade(50)).toBe('B');
    expect(managerCommandGrade(38)).toBe('C');
    expect(managerCommandGrade(37)).toBe('D');
  });
});

describe('v12.78 encouragement limits', () => {
  it('3) team orders: 3 a match, 10 minutes apart; individual: 3 a match, 5 minutes apart', () => {
    expect([TEAM_ENCOURAGE_MAX, TEAM_ENCOURAGE_COOLDOWN_MIN, PLAYER_ENCOURAGE_MAX, PLAYER_ENCOURAGE_COOLDOWN_MIN]).toEqual([
      3, 10, 3, 5,
    ]);
    expect(canEncourage([], 1, 'lift')).toBe(true);
    const one = [{ kind: 'lift' as const, minute: 20 }];
    expect(canEncourage(one, 25, 'demand')).toBe(false);
    expect(resolveEncouragementAvailability(one, 25).teamCooldown).toBe(5);
    expect(canEncourage(one, 30, 'demand')).toBe(true);
    // a team order does not hold up the individual one
    expect(canEncourage(one, 21, 'player')).toBe(true);
    const three = [
      { kind: 'lift' as const, minute: 10 },
      { kind: 'demand' as const, minute: 30 },
      { kind: 'calm' as const, minute: 50 },
    ];
    expect(resolveEncouragementAvailability(three, 80).teamLeft).toBe(0);
    expect(canEncourage(three, 80, 'lift')).toBe(false);
    const players = [
      { kind: 'player' as const, minute: 10, playerId: 'a' },
      { kind: 'player' as const, minute: 15, playerId: 'b' },
    ];
    expect(canEncourage(players, 19, 'player')).toBe(false);
    expect(canEncourage(players, 20, 'player')).toBe(true);
    expect(canEncourage([...players, { kind: 'player' as const, minute: 20, playerId: 'c' }], 70, 'player')).toBe(false);
  });

  it('4) a team order is in force for 12 minutes and the latest one wins', () => {
    const recs = [
      { kind: 'lift' as const, minute: 20 },
      { kind: 'calm' as const, minute: 30 },
    ];
    expect(resolveActiveTeamOrder(recs, 19)).toBeNull();
    expect(resolveActiveTeamOrder(recs, 25)?.kind).toBe('lift');
    expect(resolveActiveTeamOrder(recs, 30)?.kind).toBe('calm');
    expect(resolveActiveTeamOrder(recs, 30 + ENCOURAGE_EFFECT_MINUTES - 1)?.kind).toBe('calm');
    expect(resolveActiveTeamOrder(recs, 30 + ENCOURAGE_EFFECT_MINUTES)).toBeNull();
  });
});

// ─────────────────────────────────────────────────────────────────────────────────────────────
// PART 3 — rating strip, assistant, intervention report, 1:1 compare
// ─────────────────────────────────────────────────────────────────────────────────────────────

describe('v12.78 live ratings', () => {
  const players = [
    { id: 'gk', position: 'GK' as const, ovr: 80, enteredAtMinute: 0, staminaPct: 90 },
    { id: 'df', position: 'DF' as const, ovr: 70, enteredAtMinute: 0, staminaPct: 30 },
    { id: 'fw', position: 'FW' as const, ovr: 92, enteredAtMinute: 0, staminaPct: 60 },
  ];
  it('5) ratings stay in 4.5-9.8 with one decimal, are deterministic and read the match', () => {
    const events: MatchEvent[] = [];
    for (let i = 0; i < 6; i += 1) events.push(ev({ minute: 10 + i, type: 'goal', teamId: 'me', scorerId: 'fw' }));
    for (let i = 0; i < 4; i += 1) events.push(ev({ minute: 20 + i, type: 'goal', teamId: 'them', isOwnGoal: true, ownGoalPlayerId: 'df' }));
    const a = computeLiveMatchRatings({ events, myTeamId: 'me', players, minute: 70, morale: { df: -3 } });
    const b = computeLiveMatchRatings({ events, myTeamId: 'me', players, minute: 70, morale: { df: -3 } });
    expect(a).toEqual(b);
    for (const v of Object.values(a)) {
      expect(v).toBeGreaterThanOrEqual(LIVE_RATING_MIN);
      expect(v).toBeLessThanOrEqual(LIVE_RATING_MAX);
      expect(Math.round(v * 10) / 10).toBe(v);
    }
    expect(a.fw).toBe(LIVE_RATING_MAX);
    expect(a.df).toBe(LIVE_RATING_MIN);
    // events after the minute shown are not counted yet
    const early = computeLiveMatchRatings({ events, myTeamId: 'me', players, minute: 5 });
    expect(early.fw).toBeLessThan(8);
  });
});

describe('v12.78 assistant advisor', () => {
  const [st1, st2] = byPos('MF', 2, 40);
  const [b1, b2] = byPos('MF', 2, 60);
  const [gkBench] = byPos('GK', 1, 5);
  const [starterGk] = byPos('GK', 1, 6);
  const row = (player: Player, slotIndex: number, staminaPct: number, extra: Partial<AdvisorStarterRow> = {}): AdvisorStarterRow => ({
    player,
    slotIndex,
    subPosition: player.mainPositions[0],
    staminaPct,
    rating: 6.6,
    morale: 0,
    booked: false,
    ...extra,
  });
  const bench: AdvisorBenchRow[] = [
    { player: b1, staminaPct: 100 },
    { player: b2, staminaPct: 100 },
    { player: gkBench, staminaPct: 100 },
  ];
  const base = {
    starters: [row(starterGk, 0, 20, { subPosition: 'GK' }), row(st1, 6, 40), row(st2, 7, 70)],
    bench,
    subsRemaining: 3,
    goalDiff: 0,
    staminaFlagPct: 55,
    lastIdeaMinute: null,
    protectedIds: new Set<string>(),
  };

  it('6) only in the 62-82 window, 8 minutes apart, never the keeper, a protected man only once he is spent', () => {
    expect([ADVISOR_WINDOW_FROM, ADVISOR_WINDOW_TO, ADVISOR_COOLDOWN_MIN, ADVISOR_PROTECTED_UNLOCK_PCT]).toEqual([62, 82, 8, 42]);
    expect(resolveAssistantIdea({ ...base, minute: 61 })).toBeNull();
    expect(resolveAssistantIdea({ ...base, minute: 83 })).toBeNull();
    const idea = resolveAssistantIdea({ ...base, minute: 65 });
    expect(idea?.reason).toBe('stamina');
    expect(idea?.outPlayer.id).toBe(st1.id);
    expect(idea?.inPlayer.position).not.toBe('GK');
    expect(resolveAssistantIdea({ ...base, minute: 70, lastIdeaMinute: 65 })).toBeNull();
    expect(resolveAssistantIdea({ ...base, minute: 73, lastIdeaMinute: 65 })).not.toBeNull();
    expect(resolveAssistantIdea({ ...base, minute: 0 + 70, subsRemaining: 0 })).toBeNull();
    // the manager kept him on: no idea at 40%... until he is under the unlock line
    const kept = new Set([st1.id]);
    const keptRows = [row(starterGk, 0, 20, { subPosition: 'GK' }), row(st1, 6, 50), row(st2, 7, 70)];
    expect(resolveAssistantIdea({ ...base, starters: keptRows, protectedIds: kept, minute: 70 })).toBeNull();
    const spent = [row(starterGk, 0, 20, { subPosition: 'GK' }), row(st1, 6, 42), row(st2, 7, 70)];
    expect(resolveAssistantIdea({ ...base, starters: spent, protectedIds: kept, minute: 70 })?.outPlayer.id).toBe(st1.id);
    // a keeper slot only takes a keeper; an outfield slot never does
    expect(rankBenchForSlot(bench, 'GK').map((b) => b.player.id)).toEqual([gkBench.id]);
    expect(rankBenchForSlot(bench, st1.mainPositions[0]).some((b) => b.player.position === 'GK')).toBe(false);
  });
});

describe('v12.78 intervention impact report', () => {
  it('7) at most three moments, in match order; no window after it -> left out; half-time subs belong to the locker', () => {
    const interventions = collectMatchInterventions({
      log: [
        { minute: 20, kind: 'tempo', label: '총공세' },
        { minute: 50, kind: 'focus', label: '측면 지시' },
        { minute: 60, kind: 'encourage', label: '투지 요구' },
        { minute: 70, kind: 'mark', label: '에이스 마크' },
        { minute: 89, kind: 'tempo', label: '잠그기' },
      ],
      liveSubs: [
        { minute: 45, inPlayerName: '하프타임', inPlayerId: 'h', outPlayerName: 'x', outPlayerId: 'x', slotIndex: 6 },
        { minute: 66, inPlayerName: '조커', inPlayerId: 'j', outPlayerName: 'y', outPlayerId: 'y', slotIndex: 9 },
      ],
    });
    expect(interventions.some((i) => i.label.startsWith('하프타임'))).toBe(false);
    expect(interventions.find((i) => i.kind === 'sub')?.minute).toBe(66);
    const events: MatchEvent[] = [
      ev({ minute: 25, type: 'goal', teamId: 'me', scorerId: 'a' }),
      ev({ minute: 28, type: 'chance', teamId: 'me' }),
      ev({ minute: 55, type: 'chance', teamId: 'them' }),
      ev({ minute: 72, type: 'save', teamId: 'them' }),
    ];
    const items = computeInterventionImpacts({ interventions, events, myTeamId: 'me', endMinute: 90 });
    expect(items.length).toBeLessThanOrEqual(INTERVENTION_REPORT_MAX);
    const minutes = items.map((i) => i.minute);
    expect(minutes).toEqual(minutes.toSorted((a, b) => a - b));
    expect(items.some((i) => i.minute === 89)).toBe(false);
    expect(computeInterventionImpacts({ interventions: [], events, myTeamId: 'me', endMinute: 90 })).toEqual([]);
    // the encouragement and the tempo switch become log lines with their own labels
    const diff = diffTouchlineInterventions({
      prev: { tempo: 'balanced', manMark: null },
      next: { tempo: 'park', manMark: null, encouragements: [{ kind: 'calm', minute: 61 }] },
      minute: 61,
    } as never);
    expect(diff.map((d) => d.kind)).toEqual(['tempo', 'encourage']);
    expect(diff[0].label).toBe('잠그기');
    expect(postMatchReportSrc).toContain('post-match-intervention-impacts');
  });
});

describe('v12.78 1:1 compare', () => {
  it('8) the pool leaves the player out, puts his own position first and then OVR', () => {
    const me = byPos('MF', 1, 10)[0];
    const pool = [me, ...byPos('FW', 3, 30), ...byPos('MF', 4, 80), ...byPos('DF', 2, 20)];
    const ordered = orderComparePool(me, pool);
    expect(ordered.some((p) => p.id === me.id)).toBe(false);
    expect(new Set(ordered.map((p) => p.id)).size).toBe(ordered.length);
    const rank = (p: Player) =>
      p.mainPositions.some((sp) => me.mainPositions.includes(sp)) ? 0 : p.position === me.position ? 1 : 2;
    for (let i = 1; i < ordered.length; i += 1) {
      const a = ordered[i - 1];
      const b = ordered[i];
      expect(rank(a) < rank(b) || (rank(a) === rank(b) && a.ovr >= b.ovr)).toBe(true);
    }
    expect(playerDetailModalSrc).toContain('player-detail-compare-subtab-btn');
    expect(playerComparePanelSrc).toContain('player-compare-select');
  });
});

// ─────────────────────────────────────────────────────────────────────────────────────────────
// PART 1 — corner order
// ─────────────────────────────────────────────────────────────────────────────────────────────

describe('v12.78 corner order (set-piece detail axis)', () => {
  it('9) into the box crowds the six-yard box, short works the 2v1; 0 keeps the old mix', () => {
    const count = (shift: number) => {
      const c = new Map<string, number>();
      for (let i = 0; i < 400; i += 1) {
        const plan = planCornerTacticalRoutine({
          tactic: 'balanced',
          managerTraitId: null,
          kickerCro: 76,
          kickerIq: 70,
          bestTargetAer: 78,
          setPieceFocus: 0.5,
          edgeShooterSho: 72,
          setPieceShift: shift,
          roll: (i + 0.5) / 400,
          swingRoll: 0.3,
          quickRoll: 0.9,
        });
        c.set(plan.routine, (c.get(plan.routine) ?? 0) + 1);
      }
      return c;
    };
    const none = count(0);
    const box = count(1);
    const short = count(-1);
    expect((box.get('inswing_six_yard_crowd') ?? 0)).toBeGreaterThan(none.get('inswing_six_yard_crowd') ?? 0);
    expect((box.get('short_corner_2v1_angle') ?? 0)).toBeLessThan(none.get('short_corner_2v1_angle') ?? 0);
    expect((short.get('short_corner_2v1_angle') ?? 0)).toBeGreaterThan(none.get('short_corner_2v1_angle') ?? 0);
    // a trade-off, not a switch: every routine is still on the board at either end
    for (const c of [box, short]) expect(c.size).toBeGreaterThanOrEqual(4);
  });
});

// ─────────────────────────────────────────────────────────────────────────────────────────────
// PART 4 — free-kick facing, keeper saves
// ─────────────────────────────────────────────────────────────────────────────────────────────

describe('v12.78 free-kick taker facing', () => {
  it('10) the facing turns toward the aim at its rate and the side / sprite row follow it', () => {
    const sim = makeLiveSim('v1278-face', 0);
    const a = sim.homeAgents[9];
    a.facingAngle = Math.PI;
    faceAgentToward(a, 0, FIXED_DT);
    expect(a.facingAngle).toBeLessThan(Math.PI);
    expect(a.facingAngle).toBeGreaterThan(Math.PI - 0.5);
    for (let i = 0; i < 60; i += 1) faceAgentToward(a, 0, FIXED_DT);
    expect(Math.abs(a.facingAngle)).toBeLessThan(1e-9);
    expect(a.facingRight).toBe(true);
    expect(a.spriteRow).toBe(resolvePitchSpriteRowForOctant(a.facingOctant ?? 0, a.facingRight));
    // the run-up never shows his side to goal: within the spread of the aim, the aim itself when still
    expect(resolveRunUpFacing(Math.PI / 2, 0, true)).toBeCloseTo(SET_PIECE_RUN_UP_FACE_SPREAD, 9);
    expect(resolveRunUpFacing(-3, 0, true)).toBeCloseTo(-SET_PIECE_RUN_UP_FACE_SPREAD, 9);
    expect(resolveRunUpFacing(0.2, 0, true)).toBeCloseTo(0.2, 9);
    expect(resolveRunUpFacing(2, 0.1, false)).toBe(0.1);
  });

  it('11) live free kicks: the taker faces the goal while he backs off, waits and runs up', () => {
    let worstBack = 0;
    let worstPause = 0;
    let worstRun = 0;
    let taken = 0;
    for (let m = 0; m < 6; m += 1) {
      const homeAtk = m % 2 === 0;
      const sim = makeLiveSim('v1278-fk', m);
      sim.kickoffPending = null;
      sim.director = null;
      sim.restart = null;
      sim.freeKickCooldown = 0;
      sim.pendingLiveFoul = null;
      const atk = homeAtk ? sim.homeAgents : sim.awayAgents;
      const def = homeAtk ? sim.awayAgents : sim.homeAgents;
      const victim = atk[9];
      const depth = 0.72 + (m % 3) * 0.03;
      const vx = homeAtk ? depth : 1 - depth;
      const vy = 0.3 + (m % 4) * 0.12;
      victim.x = vx;
      victim.y = vy;
      victim.vx = 0;
      victim.vy = 0;
      sim.ball.ownerTeamIsHome = homeAtk;
      sim.ball.ownerIdx = 9;
      sim.ball.x = vx;
      sim.ball.y = vy;
      const f = def[6];
      f.x = vx - ((homeAtk ? 1 : -1) * 0.8) / 105;
      f.y = vy;
      commitLiveFoul(sim, {
        foulerIsHome: !homeAtk,
        foulerIdx: 6,
        victimIdx: 9,
        style: 'trip',
        source: 'tactical',
        timer: 0,
        fromBehind: 1,
        defenderBeaten: true,
        victimPaceMs: 5,
      } as never);
      let t = 0;
      let seen = false;
      for (let r = restartOf(sim); r && t < 14; r = restartOf(sim)) {
        const tk = (r.teamIsHome ? sim.homeAgents : sim.awayAgents)[r.takerIdx];
        if (r.phase === 'ready') {
          seen = true;
          const d = facingErrorDeg(tk.facingAngle, r.teamIsHome ? 1 : 0, 0.5, tk.x, tk.y);
          // the first frames of the backstep are still the turn off the foul
          if (r.timer >= 0.2 && r.timer < 0.55) worstBack = Math.max(worstBack, d);
          else if (r.timer >= 0.55 && r.timer < r.readyDuration - 0.38) worstPause = Math.max(worstPause, d);
          else if (r.timer >= r.readyDuration - 0.38) worstRun = Math.max(worstRun, d);
        }
        stepPitchSim(sim, FIXED_DT);
        t += FIXED_DT;
      }
      if (seen) taken += 1;
    }
    expect(taken).toBeGreaterThanOrEqual(4);
    // v12.77 code read 68 / - / 57 degrees here (the backstep turned his shoulder to goal)
    expect(worstBack).toBeLessThan(25);
    expect(worstPause).toBeLessThan(6);
    expect(worstRun).toBeLessThan(45);
  }, 120_000);
});

describe('v12.78 keeper save choreography', () => {
  it('12) a shot wide of him: side-step, then the dive begins one contact-time before the ball arrives', () => {
    const sim = makeLiveSim('v1278-gk-unit', 1);
    const gk = sim.homeAgents[0];
    gk.spriteAction = 'gk_ready';
    gk.spriteActionLockTimer = 0;
    stepKeeperShotSavePose(gk, 0.05, 1, 1.0, 0.2, FIXED_DT);
    expect(gk.spriteAction).toBe('gk_sidestep_shuffle');
    stepKeeperShotSavePose(gk, 0.05, 1, GK_DIVE_CONTACT_SEC + FIXED_DT * 0.5, 0.2, FIXED_DT);
    expect(gk.spriteAction).toBe('gk_dive');
    expect(gk.gkDiveSide).toBe(1);
    expect(gk.gkDiveZ).toBeCloseTo(0.2, 9);
    expect(gk.spriteAnimTimer).toBeLessThan(0.05);
    // a ball on him sooner than a full wind-up starts the strip on the rise (reflex spring)
    const gk2 = sim.awayAgents[0];
    gk2.spriteAction = 'gk_ready';
    gk2.spriteActionLockTimer = 0;
    stepKeeperShotSavePose(gk2, 0.05, -1, 0.1, 0.4, FIXED_DT);
    expect(gk2.spriteAction).toBe('gk_dive');
    expect(gk2.spriteAnimTimer).toBeCloseTo((GK_DIVE_CONTACT_SEC - 0.1) * KEEPER_STRIP_TIMER_RATE, 9);
    expect(gk2.gkDiveSide).toBe(-1);
  });

  it('13) a shot at him: set, then high claim / mid catch / low collapse by the height it arrives at', () => {
    expect(resolveKeeperBodySavePose(0.4)).toBe('gk_high_claim');
    expect(resolveKeeperBodySavePose(0.15)).toBe('gk_mid_catch');
    expect(resolveKeeperBodySavePose(0.02)).toBe('gk_low_collapse_save');
    const sim = makeLiveSim('v1278-gk-unit', 2);
    const gk = sim.homeAgents[0];
    gk.spriteAction = 'gk_ready';
    gk.spriteActionLockTimer = 0;
    stepKeeperShotSavePose(gk, 0, 0, 1.0, 0.4, FIXED_DT);
    expect(gk.spriteAction).toBe('gk_split_step_set');
    stepKeeperShotSavePose(gk, 0, 0, 0.05, 0.4, FIXED_DT);
    expect(gk.spriteAction).toBe('gk_high_claim');
    expect(resolveKeeperDiveSide(0.5, 0.5)).toBe(0);
    expect(resolveKeeperDiveSide(0.5, 0.6)).toBe(1);
    expect(resolveKeeperDiveSide(0.5, 0.4)).toBe(-1);
  });

  it('14) the drawn dive lies along the goal line: rows and roll by side, nothing until he leaves the ground', () => {
    const w = PITCH_KEEPER_DIVE_ROLL_WEIGHTS.gk_dive ?? [];
    expect(w.length).toBe(10);
    expect(resolveKeeperDiveRoll('gk_dive', 0, true, 1)).toBeNull();
    expect(resolveKeeperDiveRoll('gk_dive', 5, true, 0)).toBeNull();
    expect(resolveKeeperDiveRoll('gk_mid_catch' as PitchSpriteAction, 3, true, 1)).toBeNull();
    const homeLeft = resolveKeeperDiveRoll('gk_dive', 4, true, -1);
    const homeRight = resolveKeeperDiveRoll('gk_dive', 4, true, 1);
    const awayLeft = resolveKeeperDiveRoll('gk_dive', 4, false, -1);
    // v13.0: laid out on a slant along the line (a quarter turn read as a handstand)
    expect(homeLeft?.angle).toBeCloseTo(-PITCH_KEEPER_DIVE_MAX_ROLL_RAD, 9);
    expect(awayLeft?.angle).toBeCloseTo(PITCH_KEEPER_DIVE_MAX_ROLL_RAD, 9);
    expect(PITCH_KEEPER_DIVE_MAX_ROLL_RAD).toBeGreaterThan(Math.PI / 5);
    expect(PITCH_KEEPER_DIVE_MAX_ROLL_RAD).toBeLessThan(Math.PI / 3);
    expect(homeLeft?.row).toBe(0);
    expect(homeRight?.row).toBe(1);
    expect(awayLeft?.row).toBe(1);
    // he comes back up off the floor on the get-up
    const up = PITCH_KEEPER_DIVE_ROLL_WEIGHTS.gk_getup_with_ball ?? [];
    expect(up[0]).toBeGreaterThan(up[2] ?? 1);
    expect(up[up.length - 1]).toBe(0);
  });

  it('15) live halves: every diving save is caught mid-flight (never the frozen crouch), with its side set', () => {
    let saves = 0;
    let dives = 0;
    let frozenDives = 0;
    let sided = 0;
    // v15.5 a man through on goal scores more often, so a half has fewer saves: six halves
    for (let m = 0; m < 6; m += 1) {
      const sim = makeLiveSim('gk', m);
      let t = 0;
      while (t < 45 * 60 && sim.simTime < 900) {
        const gks = [sim.homeAgents[0], sim.awayAgents[0]];
        const pre = gks.map((g) => ({ pose: g.spriteAction, anim: g.spriteAnimTimer, side: g.gkDiveSide ?? 0 }));
        const before = sim.stats.gkContactSaves;
        const defHome = sim.openPlayShot ? !sim.openPlayShot.isHome : null;
        stepPitchSim(sim, FIXED_DT);
        t += FIXED_DT;
        if (sim.stats.gkContactSaves > before && defHome !== null) {
          saves += 1;
          const p = pre[defHome ? 0 : 1];
          if (p.pose === 'gk_dive') {
            dives += 1;
            // v12.77 every one of these stood on frame 0 (timer 0): the strip never ran in the shot branch
            if (p.anim < 0.12) frozenDives += 1;
            if (p.side !== 0) sided += 1;
          }
        }
      }
    }
    expect(saves).toBeGreaterThanOrEqual(5);
    expect(dives).toBeGreaterThanOrEqual(2);
    expect(frozenDives).toBe(0);
    expect(sided).toBe(dives);
  }, 240_000);
});

// ─────────────────────────────────────────────────────────────────────────────────────────────
// determinism, guide, guardrails, release
// ─────────────────────────────────────────────────────────────────────────────────────────────

describe('v12.78 determinism', () => {
  it('16) the same seed plays the same half whether it is stepped 1, 2 or 4 ticks a frame', () => {
    const sig = (perFrame: number) => {
      const sim = makeLiveSim('v1278-det', 3);
      let steps = 0;
      while (steps < 60 * 90) {
        for (let k = 0; k < perFrame; k += 1) stepPitchSim(sim, FIXED_DT);
        steps += perFrame;
      }
      const agents = [...sim.homeAgents, ...sim.awayAgents]
        .map((a) => `${a.x.toFixed(6)},${a.y.toFixed(6)},${a.spriteAction},${a.facingAngle.toFixed(5)},${a.gkDiveSide ?? 0}`)
        .join('|');
      return `${agents}#${sim.ball.x.toFixed(6)},${sim.ball.y.toFixed(6)}#${JSON.stringify(sim.stats)}`;
    };
    const one = sig(1);
    expect(sig(2)).toBe(one);
    expect(sig(4)).toBe(one);
  }, 120_000);

  it('17) no Math.random in the new engines or the changed sim code', () => {
    for (const src of [
      managerCommandEngineSrc,
      liveMoraleEngineSrc,
      liveMatchRatingEngineSrc,
      liveAssistantAdvisorSrc,
      interventionImpactEngineSrc,
      pitchSkillBallPhysicsSrc,
      pitchSimEngineSrc,
      pitchRestartEngineSrc,
      pitchTacticalAiEngineSrc,
    ]) {
      expect(src).not.toMatch(/Math\.random\(/);
    }
  });
});

describe('v12.78 screens and guardrails', () => {
  it('18) the effects guide reads the engine constants instead of writing numbers by hand', () => {
    for (const name of [
      'TEAM_ENCOURAGE_MAX',
      'TEAM_ENCOURAGE_COOLDOWN_MIN',
      'PLAYER_ENCOURAGE_MAX',
      'PLAYER_ENCOURAGE_COOLDOWN_MIN',
      'ENCOURAGE_EFFECT_MINUTES',
      'resolveManagerCommandProfile',
      'TOUCHLINE_PARK_EFFECT',
      'TOUCHLINE_ALL_OUT_EFFECT',
    ]) {
      expect(effectsGuideSrc).toContain(name);
    }
    expect(squadManagerModalSrc).toContain('squad-effects-tab-btn');
    expect(squadManagerModalSrc).toContain('감독·효과');
  });

  it('19) the live controls are wired and none of them nests a button', () => {
    for (const id of ['live-pause75-toggle', 'live-pause75-bar', 'live-pause75-resume-btn', 'live-encourage-']) {
      expect(liveMatchBroadcastSrc).toContain(id);
    }
    for (const id of ['live-strip-card-', 'live-quick-player-panel', 'live-quick-encourage-btn', 'live-assistant-bar', 'live-assistant-apply-btn']) {
      expect(liveStarterStripSrc).toContain(id);
    }
    expect(liveMatchBroadcastSrc).toContain('rtt_broadcast_pause75_v1');
    for (const src of [liveStarterStripSrc, playerComparePanelSrc, effectsGuideSrc]) {
      // a button opened inside another button before it closes
      expect(maxButtonDepth(src)).toBeLessThanOrEqual(1);
      expect(src).not.toMatch(/backdrop-blur|\bzoom:|transition-all|shadow-\[0_0/);
      expect(src).not.toMatch(/[>'"`][^<'"`]*(\bAI\b|봇|컴퓨터)/);
    }
    expect(pitchMatch2dSrc).toContain('resolveKeeperDiveRoll');
  });
});

describe('v12.78.0 release', () => {
  it('20) patch notes, What\'s New window, guide and tutorial card', () => {
    // v12.79 index-based: this release stays in the window as a FEATURE entry under newer ones
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    const idx = PATCH_NOTES.findIndex((n) => n.version === 'v12.78.0');
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(PATCH_NOTES[idx].tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[idx + 1].version).toBe('v12.77.0');
    expect(PATCH_NOTES[idx + 1].tag).toBe('FEATURE');
    expect(PATCH_NOTES.filter((n) => n.tag === 'LATEST')).toHaveLength(1);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc.includes('version="v12.78.0"')).toBe(isInReleaseWindow('v12.78.0'));
    expect(whatsNewSrc).not.toContain('version="v12.73.0"'); // rolled off with v12.78.0
    const n = PATCH_NOTES[idx];
    const note = [n.codename, n.summary, ...n.sections.flatMap((t) => [t.category, ...t.items])].join('\n');
    expect(note).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(note).not.toMatch(/\.tsx?\b|\.json\b/);
    for (const label of ['격려', '사기', '평점', '코치', '75', '1:1 비교', '프리킥', '다이빙', '감독·효과']) {
      expect(note).toContain(label);
    }
    expect(systemGuideSrc).toContain('한 번 더 누르면 교체합니다');
  });
});
