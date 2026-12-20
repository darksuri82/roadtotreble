import { describe, expect, it } from 'vitest';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import systemGuideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES } from '../components/common/WhatsNewModal';
import { FORMATIONS } from '../data/formations';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { MANAGER_TRAIT_LIST } from '../data/managerTraits';
import {
  computePositionWeightedAttributeOvr,
  getPlayerAttributes,
  rebaseAttributesToOvr,
} from '../engine/attributeEngine';
import { applyAwakeningToPlayer } from '../engine/awakeningEngine';
import { calculateChemistry } from '../engine/chemistryEngine';
import { ACTIVE_PLAYERS, ALL_PLAYERS } from '../engine/dataLoader';
import { resolveDuelFoulChance } from '../engine/pitchRestartEngine';
import {
  CARD_FOUL_HALF_END_MARGIN_MINUTES,
  CARD_FOUL_START_RANGE,
  createPitchSimState,
  DIRECTOR_DEAD_BALL_RELEASE_SEC,
  FIXED_DT,
  GOAL_KICKOFF_CUT_SEC,
  indexMatchEventsWithStableKeys,
  KICKOFF_CALM_SEC,
  KICKOFF_HARD_CALM_SEC,
  KICKOFF_FIRST_PASS_SPEED,
  resolveSceneCutAlpha,
  stepPitchSim,
} from '../engine/pitchSimEngine';
import type { PitchFoulStyle, PitchSimState } from '../engine/pitchSimTypes';
import { meterDist } from '../engine/pitchBallRoll';
import {
  applyFoulContactMotions,
  FOUL_CONTACT_REACH_M,
  FOUL_STYLE_LABELS,
  FOUL_STYLE_POSES,
  KICKOFF_STARTUP_RAMP_SEC,
  resolveFoulStyle,
} from '../engine/pitchSkillBallPhysics';
import {
  createInitialState,
  gameReducer,
  loadSavedGameState,
  persistGameStateToStorage,
} from '../store/GameContext';
import type { FormationId, GameState } from '../types/game';
import type { MatchEvent } from '../types/league';
import type { Player } from '../types/player';
import { NOTES_SINCE_V1260, RELEASE_DEFAULT_TAB_STATE, RELEASE_LATEST, RELEASE_RANGE, RELEASE_TAB_IDS_QUOTED } from './releaseWindow';

// ============================================================================
// Helpers
// ============================================================================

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

const HOME = rankedSquad('4-3-3', true);
const AWAY = rankedSquad('4-3-3', false);

function makeSim(seed: string, events: MatchEvent[] = [], startMinute = 1): PitchSimState {
  return createPitchSimState({
    seed,
    homeTeamId: 'home-club',
    awayTeamId: 'away-club',
    home: {
      formation: '4-3-3',
      tactic: 'balanced',
      starters: HOME,
      chemistry: calculateChemistry('4-3-3', HOME, 'balanced', null),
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
    targetHomePossession: 52,
    homeShotsTarget: 10,
    awayShotsTarget: 9,
    homeXgTarget: 1.4,
    awayXgTarget: 1.1,
    events: indexMatchEventsWithStableKeys(events).map(({ key, ev }) => ({ key, event: ev })),
    half: 1,
    startMinute,
    endMinute: 45,
    homeGoalsSoFar: 0,
    awayGoalsSoFar: 0,
  });
}

function goalEvent(minute: number, home: boolean): MatchEvent {
  const scorer = (home ? HOME : AWAY)[9];
  return {
    minute,
    half: 1,
    type: 'goal',
    teamId: home ? 'home-club' : 'away-club',
    scorerId: scorer.id,
    scorerName: scorer.name,
    description: `${scorer.name} 골`,
  } as MatchEvent;
}

function dismiss(st: GameState): GameState {
  let s = st;
  for (let i = 0; i < 6; i += 1) {
    if (s.season?.pendingFfpOpeningNotice) s = gameReducer(s, { type: 'DISMISS_FFP_OPENING_NOTICE' });
    if (s.season?.pendingInjuryAlerts?.length) s = gameReducer(s, { type: 'DISMISS_INJURY_ALERTS' });
    if (s.season?.pendingAwakeningAlerts?.length) s = gameReducer(s, { type: 'DISMISS_AWAKENING_ALERT' });
    if (s.season?.pendingPremonitionAlerts?.length) s = gameReducer(s, { type: 'DISMISS_PREMONITION_ALERT' });
    if (s.season?.tacticalAdaptation?.pendingAlert) s = gameReducer(s, { type: 'DISMISS_ADAPTATION_ALERT' });
    if (s.season?.managerEvents?.activeEvent) {
      const choiceId = s.season.managerEvents.activeEvent.choices[0].id;
      s = gameReducer(s, { type: 'RESOLVE_MANAGER_EVENT', payload: { choiceId } });
      s = gameReducer(s, { type: 'DISMISS_MANAGER_EVENT_RESOLUTION' });
    }
    if (s.season?.transferMarket?.isOpen) s = gameReducer(s, { type: 'TRANSFER_CLOSE_WINDOW' });
    if (s.season?.pendingMidSeasonReview) s = gameReducer(s, { type: 'DISMISS_MID_SEASON_REVIEW' });
    if (s.season?.managerEvents?.lastResolution) s = gameReducer(s, { type: 'DISMISS_MANAGER_EVENT_RESOLUTION' });
    if (s.season?.staffCoach?.pendingSelection) s = gameReducer(s, { type: 'SKIP_STAFF_COACH' });
  }
  return s;
}

function startCareer(): GameState {
  let st = createInitialState();
  st = gameReducer(st, { type: 'START_NEW_CAREER' });
  st = gameReducer(st, { type: 'PROCEED_TO_MANAGER_ROULETTE' });
  st = gameReducer(st, { type: 'SELECT_MANAGER_TRAIT', payload: { traitId: MANAGER_TRAIT_LIST[0].id } });
  st = gameReducer(st, { type: 'CONFIRM_MANAGER_TRAIT' });
  st = gameReducer(st, { type: 'AUTO_COMPLETE_DRAFT' });
  return st;
}

const sheetGap = (p: Player) => p.ovr - computePositionWeightedAttributeOvr(p, getPlayerAttributes(p));
const squadOf = (st: GameState) => [...st.starters, ...st.bench].filter((p): p is Player => p !== null);

// ============================================================================
// 1. Sub-attributes follow the OVR (awakening / growth / old saves)
// ============================================================================

describe('v12.48.0 sub-attributes rise with the OVR', () => {
  it('1. rebaseAttributesToOvr raises a sheet left behind by its OVR, never lowers a stat, skips legends', () => {
    const base = ACTIVE_PLAYERS.find((p) => p.position === 'FW' && !p.isLegend && p.ovr >= 76 && p.ovr <= 82)!;
    const before = getPlayerAttributes(base);
    const stale: Player = { ...base, ovr: base.ovr + 7, attrs: before };
    expect(sheetGap(stale)).toBeGreaterThanOrEqual(5);
    const fixed = rebaseAttributesToOvr(stale, { raiseOnly: true });
    expect(Math.abs(sheetGap(fixed))).toBeLessThanOrEqual(2);
    const after = getPlayerAttributes(fixed);
    for (const k of ['sho', 'pas', 'cro', 'dri', 'aer', 'def', 'phy'] as const) {
      expect(after[k], k).toBeGreaterThanOrEqual(before[k]);
    }
    expect(after.iq).toBe(before.iq);
    // a sheet already in step is left exactly as it is
    expect(rebaseAttributesToOvr(base, { raiseOnly: true })).toBe(base);
    const legend = ALL_PLAYERS.find((p) => p.isLegend);
    if (legend) expect(rebaseAttributesToOvr({ ...legend, ovr: legend.ovr + 5 })).toMatchObject({ attrs: legend.attrs });
  });

  it('2. an awakening keeps its sub-attribute gains through the next match days', () => {
    let st = startCareer();
    st = gameReducer(st, { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } });
    st = dismiss(st);
    for (let r = 0; r < 2; r += 1) {
      st = dismiss(gameReducer(st, { type: 'SIMULATE_ONE_FAST_ROUND', payload: { stopAtTransfer: true, stopAtCup: false } }));
    }
    // the drafted squad is random: take the lowest-rated outfield starter (a star at the OVR hard cap
    // cannot awaken any higher)
    const target = st.starters
      .filter((p): p is Player => p !== null && p.position !== 'GK' && !p.awakening && !p.isLegend)
      .sort((a, b) => a.ovr - b.ovr)[0];
    expect(target).toBeTruthy();
    const rec = {
      originalOvr: target.ovr,
      ovrGain: 7,
      round: st.season!.currentRound,
      competition: 'league' as const,
      awakenedSeasonNumber: 1 as const,
      statDeltas: [],
      matchIndex: st.season!.currentRound,
    };
    // the awakening itself (as the match day applies it): OVR and sheet go up together
    const awakened = applyAwakeningToPlayer(target, rec);
    expect(awakened.ovr).toBeGreaterThan(target.ovr);
    expect(sheetGap(awakened)).toBeLessThanOrEqual(2);
    st = {
      ...st,
      starters: st.starters.map((p) => (p && p.id === target.id ? awakened : p)),
      season: { ...st.season!, awakenedPlayers: { ...st.season!.awakenedPlayers, [target.id]: rec } },
    };
    const awakenedAttrs = getPlayerAttributes(awakened);
    for (let r = 0; r < 3; r += 1) {
      st = dismiss(gameReducer(st, { type: 'SIMULATE_ONE_FAST_ROUND', payload: { stopAtTransfer: true, stopAtCup: false } }));
      const now = squadOf(st).find((p) => p.id === target.id);
      if (!now) break;
      expect(sheetGap(now), `round ${st.season!.currentRound}`).toBeLessThanOrEqual(2);
      // the match-day growth never writes the pre-awakening sheet back over the gains
      const attrsNow = getPlayerAttributes(now);
      for (const k of ['sho', 'pas', 'cro', 'dri', 'aer', 'def', 'phy'] as const) {
        expect(attrsNow[k], `${k} round ${st.season!.currentRound}`).toBeGreaterThanOrEqual(awakenedAttrs[k]);
      }
    }
  }, 120000);

  it('3. an old save whose sheet slid behind its OVR is repaired on load (no stat goes down)', () => {
    let st = startCareer();
    st = gameReducer(st, { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } });
    st = dismiss(st);
    const idx = st.starters.findIndex((p) => p !== null && p.position !== 'GK' && !p.isLegend);
    const victim = st.starters[idx]!;
    const before = getPlayerAttributes(victim);
    const starters = [...st.starters];
    // a generated (academy / youth) player is saved whole, sheet included: one whose OVR grew while his
    // sheet stayed behind (the pre-v12.48 match-day overwrite) has to be raised on load
    starters[idx] = { ...victim, id: 'v1248-youth-grown', isGenerated: true, ovr: victim.ovr + 7, attrs: before };
    const corrupted: GameState = { ...st, starters };
    expect(sheetGap(starters[idx]!)).toBeGreaterThanOrEqual(5);

    const storageMap = new Map<string, string>();
    const prevWindow = (globalThis as { window?: unknown }).window;
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        localStorage: {
          getItem: (k: string) => storageMap.get(k) ?? null,
          setItem: (k: string, v: string) => storageMap.set(k, v),
          removeItem: (k: string) => storageMap.delete(k),
          clear: () => storageMap.clear(),
          key: (i: number) => Array.from(storageMap.keys())[i] ?? null,
          get length() {
            return storageMap.size;
          },
        },
      },
    });
    try {
      expect(persistGameStateToStorage(corrupted)).toBe(true);
      const loaded = loadSavedGameState();
      const repaired = squadOf(loaded).find((p) => p.id === 'v1248-youth-grown')!;
      expect(repaired.ovr).toBe(victim.ovr + 7);
      expect(sheetGap(repaired)).toBeLessThan(3);
      const after = getPlayerAttributes(repaired);
      for (const k of ['sho', 'pas', 'cro', 'dri', 'aer', 'def', 'phy'] as const) {
        expect(after[k], k).toBeGreaterThanOrEqual(before[k]);
      }
    } finally {
      Object.defineProperty(globalThis, 'window', { configurable: true, value: prevWindow });
    }
  }, 60000);
});

// ============================================================================
// 2. A highlight never holds play on a dead ball / goals on the record are all played
// ============================================================================

describe('v12.48.0 Director dead-ball release', () => {
  it('4. a ball resting beyond a line during a highlight goes to a real restart and the goal is still played', () => {
    const sim = makeSim('v1248-dead-ball', [goalEvent(9, true)]);
    let ticks = 0;
    while (ticks < 60 * 60 && !(sim.director && (sim.director.stage === 'approach' || sim.director.stage === 'execute_route'))) {
      stepPitchSim(sim, FIXED_DT);
      ticks += 1;
    }
    expect(sim.director).not.toBeNull();
    const key = sim.director!.key;
    // the ball runs dead past the byline, nobody on it
    const b = sim.ball;
    b.x = 1.03;
    b.y = 0.3;
    b.z = 0;
    b.prevX = b.x;
    b.prevY = b.y;
    b.vx = 0;
    b.vy = 0;
    b.vz = 0;
    b.ownerIdx = null;
    b.ownerTeamIsHome = null;
    b.flightType = 'loose';
    b.flightProgress = 1;
    for (let i = 0; i < Math.ceil((DIRECTOR_DEAD_BALL_RELEASE_SEC + 0.3) * 60); i += 1) stepPitchSim(sim, FIXED_DT);
    expect(sim.stats.directorDeadBallReleases ?? 0).toBeGreaterThanOrEqual(1);
    expect(sim.director === null || sim.director.key !== key || sim.restart !== null).toBe(true);
    // the half finishes and the goal on the record was played on the pitch
    let guard = 0;
    while (!sim.completed && guard < 60 * 400) {
      stepPitchSim(sim, FIXED_DT);
      guard += 1;
    }
    expect(sim.completed).toBe(true);
    expect(sim.homeGoalsLive).toBe(1);
  }, 60000);
});

// ============================================================================
// 3. Kick-off: no highlight on the centre spot, no burst, a cut after the goal
// ============================================================================

describe('v12.48.0 kick-off', () => {
  it('5. no highlight takes the kick-off over, and nobody sprints off the mark', () => {
    expect(KICKOFF_FIRST_PASS_SPEED).toBeLessThan(0.34);
    expect(KICKOFF_CALM_SEC).toBeGreaterThanOrEqual(2);
    expect(KICKOFF_HARD_CALM_SEC).toBeGreaterThanOrEqual(1.2);
    // a goal due right away: its cue is waiting the moment the half starts
    const sim = makeSim('v1248-kickoff', [goalEvent(2, false)]);
    expect(sim.kickoffPending).not.toBeNull();
    let releasedAt = -1;
    let maxPaceShare = 0;
    for (let i = 0; i < 60 * 6; i += 1) {
      const pending = sim.kickoffPending !== null;
      stepPitchSim(sim, FIXED_DT);
      if (pending && sim.kickoffPending === null && releasedAt < 0) releasedAt = sim.simTime;
      // a cue already due at the whistle (2') waits out the hard calm at least
      if (releasedAt < 0 || sim.simTime - releasedAt < KICKOFF_HARD_CALM_SEC - 0.05) {
        expect(sim.director, `t=${sim.simTime.toFixed(2)}`).toBeNull();
      }
      if (releasedAt >= 0 && sim.simTime - releasedAt <= 0.3) {
        for (const a of [...sim.homeAgents, ...sim.awayAgents]) {
          maxPaceShare = Math.max(maxPaceShare, Math.hypot(a.vx, a.vy) / a.profile.baseMaxSpeed);
        }
      }
    }
    expect(releasedAt).toBeGreaterThan(0);
    // 0.3 s after the ball is played everybody is still building up (a walk-jog, no 0 -> sprint)
    expect(maxPaceShare).toBeLessThan(0.75);
    expect(KICKOFF_STARTUP_RAMP_SEC).toBeGreaterThan(0.8);
  });

  it('6. goal -> kick-off is a broadcast cut: frozen while it fades out, both sides staged when it fades in', () => {
    expect(resolveSceneCutAlpha(null)).toBe(0);
    expect(resolveSceneCutAlpha({ timer: 0, duration: 1, kickoffIsHome: true, staged: false })).toBe(0);
    expect(resolveSceneCutAlpha({ timer: 0.5, duration: 1, kickoffIsHome: true, staged: false })).toBe(1);
    expect(resolveSceneCutAlpha({ timer: 1, duration: 1, kickoffIsHome: true, staged: false })).toBe(0);

    const sim = makeSim('v1248-goal-cut', [], 20);
    for (let i = 0; i < 120; i += 1) stepPitchSim(sim, FIXED_DT);
    sim.sceneCut = { timer: 0, duration: GOAL_KICKOFF_CUT_SEC, kickoffIsHome: false, staged: false };
    const x0 = sim.homeAgents.map((a) => a.x);
    const min0 = sim.matchMinuteFloat;
    for (let i = 0; i < Math.floor(GOAL_KICKOFF_CUT_SEC * 0.4 * 60); i += 1) stepPitchSim(sim, FIXED_DT);
    expect(sim.homeAgents.map((a) => a.x)).toEqual(x0);
    expect(sim.matchMinuteFloat).toBe(min0);
    for (let i = 0; i < Math.ceil(GOAL_KICKOFF_CUT_SEC * 0.7 * 60); i += 1) stepPitchSim(sim, FIXED_DT);
    expect(sim.sceneCut ?? null).toBeNull();
    expect(sim.kickoffPending?.teamIsHome).toBe(false);
  });
});

// ============================================================================
// 4. Fouls: contact only, a reason, a picture per kind
// ============================================================================

describe('v12.48.0 fouls', () => {
  it('7. a duel foul has a reason: a clean front-on win is (almost) never one', () => {
    const base = { def: 75, staminaPct: 90, carrierPace: 0.05, breakingForward: false };
    const cleanWin = resolveDuelFoulChance({ ...base, defenderBeaten: false, fromBehind: 0 });
    const fromBehindWin = resolveDuelFoulChance({ ...base, defenderBeaten: false, fromBehind: 1 });
    const beaten = resolveDuelFoulChance({ ...base, defenderBeaten: true, fromBehind: 0.2 });
    const beatenOnBreak = resolveDuelFoulChance({ ...base, defenderBeaten: true, fromBehind: 0.2, breakingForward: true, carrierPace: 0.13 });
    expect(cleanWin).toBeLessThanOrEqual(0.05);
    expect(fromBehindWin).toBeGreaterThan(cleanWin * 4);
    expect(beatenOnBreak).toBeGreaterThan(beaten);
    expect(resolveDuelFoulChance({ ...base, def: 55, staminaPct: 25, defenderBeaten: true, fromBehind: 0.2 })).toBeGreaterThan(beaten);
  });

  it('8. a booking is whistled on real contact with the man who had the ball, or shown by the ribbon alone', () => {
    expect(CARD_FOUL_START_RANGE).toBeLessThanOrEqual(0.1);
    const booked = AWAY[4];
    const yellow = {
      minute: 14,
      half: 1,
      type: 'yellow',
      teamId: 'away-club',
      scorerId: booked.id,
      scorerName: booked.name,
      description: `${booked.name} 경고`,
    } as MatchEvent;
    for (const seed of ['v1248-card-a', 'v1248-card-b', 'v1248-card-c']) {
      const sim = makeSim(seed, [yellow]);
      let whistledGap = -1;
      let yellowRibbons = 0;
      let lastKind: string | null = null;
      let guard = 0;
      while (!sim.completed && guard < 60 * 400) {
        const wasWhistled = sim.cardFoul?.whistled ?? false;
        stepPitchSim(sim, FIXED_DT);
        guard += 1;
        const cf = sim.cardFoul;
        if (cf && cf.whistled && !wasWhistled && cf.fouledIdx > 0) {
          const fouler = sim.awayAgents[cf.idx];
          const victim = sim.homeAgents[cf.fouledIdx];
          // v12.84 read in metres, the unit the whistle itself uses since v12.58 (a pitch-fraction gap
          // reads the same 1.6 m as 0.015 along the length and 0.024 across it)
          whistledGap = meterDist(fouler.x - victim.x, fouler.y - victim.y);
        }
        const k = sim.broadcastBanner?.kind ?? null;
        if (k === 'yellow_card' && lastKind !== 'yellow_card') yellowRibbons += 1;
        lastKind = k;
      }
      expect(yellowRibbons, seed).toBe(1);
      if (whistledGap >= 0) expect(whistledGap, seed).toBeLessThanOrEqual(FOUL_CONTACT_REACH_M.slide + 0.1);
      else expect(sim.stats.cardRibbonOnly ?? 0, seed).toBe(1);
    }
  }, 120000);

  it('10. the man due a booking goes in on the ball himself, and a late booking is reported before the whistle', () => {
    const yellowFor = (p: Player, minute: number) =>
      ({
        minute,
        half: 1,
        type: 'yellow',
        teamId: 'away-club',
        scorerId: p.id,
        scorerName: p.name,
        description: `${p.name} 경고`,
      }) as MatchEvent;
    // he presses at the ball (a tackle), not from the 6 m goal-side jockey spot
    const huntGaps: number[] = [];
    for (const [seed, slot] of [
      ['v1248-hunt-a', 6],
      ['v1248-hunt-b', 6],
      ['v1248-hunt-c', 5],
      ['v1248-hunt-d', 5],
      ['v1248-hunt-e', 9],
      ['v1248-hunt-f', 9],
      ['v1248-hunt-g', 4],
      ['v1248-hunt-h', 2],
    ] as const) {
      const sim = makeSim(seed, [yellowFor(AWAY[slot], 14)], 12);
      let guard = 0;
      while (!sim.completed && guard < 60 * 400 && sim.stats.cardCuts + (sim.stats.cardRibbonOnly ?? 0) === 0) {
        stepPitchSim(sim, FIXED_DT);
        guard += 1;
        const h = sim.cardFoulHunter;
        const b = sim.ball;
        if (!h || sim.director || sim.restart || b.ownerTeamIsHome !== true || b.ownerIdx === null) continue;
        const me = sim.awayAgents[h.idx];
        if (me.roleAction !== 'press' || Math.hypot(me.x - b.x, me.y - b.y) > 0.3) continue;
        huntGaps.push(Math.hypot(me.targetX - b.x, me.targetY - b.y));
      }
    }
    expect(huntGaps.length).toBeGreaterThan(20);
    const sorted = [...huntGaps].sort((x, y) => x - y);
    expect(sorted[Math.floor(sorted.length / 2)]).toBeLessThan(0.04);
    // a booking in the last minute: a contact foul or the ribbon, never lost to the half-time whistle
    expect(CARD_FOUL_HALF_END_MARGIN_MINUTES).toBeGreaterThan(0);
    for (const seed of ['v1248-late-card-a', 'v1248-late-card-b']) {
      const sim = makeSim(seed, [yellowFor(AWAY[2], 44)], 40);
      let guard = 0;
      while (!sim.completed && guard < 60 * 400) {
        stepPitchSim(sim, FIXED_DT);
        guard += 1;
      }
      expect(sim.completed, seed).toBe(true);
      expect(sim.stats.cardCuts + (sim.stats.cardRibbonOnly ?? 0), seed).toBe(1);
    }
  }, 120000);

  it('9. each kind of foul has its own picture and ribbon tag', () => {
    const styles: PitchFoulStyle[] = ['tackle', 'push', 'hold', 'shove', 'slide'];
    const sim = makeSim('v1248-foul-poses', [], 20);
    for (let i = 0; i < 60; i += 1) stepPitchSim(sim, FIXED_DT);
    const fouler = sim.awayAgents[4];
    const victim = sim.homeAgents[9];
    const foulerPoses = new Set<string>();
    for (const style of styles) {
      expect(FOUL_STYLE_LABELS[style].length).toBeGreaterThan(0);
      applyFoulContactMotions(sim, { fouler, victim, victimIsHome: true, style, spotX: 0.6, spotY: 0.4 });
      expect(fouler.spriteAction).toBe(FOUL_STYLE_POSES[style].fouler);
      expect(victim.spriteAction).toBe(FOUL_STYLE_POSES[style].victim);
      expect(sim.foulSpotHighlight?.style).toBe(style);
      foulerPoses.add(fouler.spriteAction);
    }
    expect(foulerPoses.size).toBe(styles.length);
    expect(resolveFoulStyle(sim, { ...fouler, spriteAction: 'slide_tackle' }, true)).toBe('slide');
    // v12.50 a challenge nobody contests is the late tackle or, now and then, the high boot
    expect(['tackle', 'high_foot']).toContain(resolveFoulStyle(sim, { ...fouler, spriteAction: 'jog' }, false));
    // v12.50 four more offences, each with its ribbon tag and its picture
    for (const style of ['trip', 'high_foot', 'obstruction', 'handball'] as const) {
      expect(FOUL_STYLE_LABELS[style].length).toBeGreaterThan(0);
      applyFoulContactMotions(sim, { fouler, victim, victimIsHome: true, style, spotX: 0.6, spotY: 0.4 });
      expect(fouler.spriteAction).toBe(FOUL_STYLE_POSES[style].fouler);
      expect(sim.foulSpotHighlight?.style).toBe(style);
    }
  });
});

describe('v12.48.0 release', () => {
  it('11. v12.48.0 stays in the notes under v12.57.0 (its tab rolled off the 5-tab update window), the guide in step and without meta words', () => {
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
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 13].version).toBe('v12.47.0');
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    // v12.53.0: the v12.48.0 tab rolled off the popup (it lives on in the full patch notes)
    expect(whatsNewSrc).not.toContain('version="v12.48.0"');
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((s) => s.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc).not.toContain('version="v12.43.0"');
    expect(whatsNewSrc.match(/\bisLatest\b\n/g)?.length ?? 0).toBe(1);
    const text = [PATCH_NOTES[NOTES_SINCE_V1260 + 12].codename, PATCH_NOTES[NOTES_SINCE_V1260 + 12].summary, ...PATCH_NOTES[NOTES_SINCE_V1260 + 12].sections.flatMap((s) => [s.category, ...s.items])].join('\n');
    expect(text).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(whatsNewSrc).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(whatsNewSrc).not.toMatch(/backdrop-blur|zoom:/);
    // the guide names the new foul pictures and the sprite count (v12.57.0: 114 actions, 876 frames)
    expect(systemGuideSrc).toContain('전 140종 <code className="text-emerald-300">1076</code>프레임'); // v12.76: 140 actions / 1076 frames
    expect(systemGuideSrc).toContain('유니폼 잡아끌기');
    expect(systemGuideSrc).toContain('두 손 밀치기');
  });
});
