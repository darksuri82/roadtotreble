import { describe, expect, it } from 'vitest';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import systemGuideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import tutorialSrc from '../components/guide/SoloVisualTutorialModal.tsx?raw';
import liveBroadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT } from '../components/common/WhatsNewModal';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import pitchMatch2dSrc from '../components/league/PitchMatch2D.tsx?raw';
import { FORMATIONS } from '../data/formations';
import { calculateChemistry, calculateTeamRatings } from '../engine/chemistryEngine';
import { ALL_PLAYERS, buildAiClubRoster, LEAGUES } from '../engine/dataLoader';
import { LIVE_RED_RATING_MOD, LIVE_YELLOW_RATING_MOD, rebaseLiveRatings } from '../engine/liveResolveMerge';
import { DISCIPLINE_RED_MIN_MINUTE, simulateMatch, USER_CLUB_ID } from '../engine/matchEngine';
import type { UserMatchContext } from '../engine/matchEngine';
import { isPitchRedAllowed, judgeFoulBooking } from '../engine/pitchDiscipline';
import type { FoulBookingContext } from '../engine/pitchDiscipline';
import { filterLiveResolveScheduledEvents } from '../engine/pitchLiveResolve';
import {
  bakePitchPlayerFrameInfo,
  PITCH_SPRITE_ACTION_SPECS,
  PITCH_SPRITE_ESSENTIAL_ACTIONS,
  PITCH_SPRITE_ON_DEMAND_ACTIONS,
} from '../engine/pitchPixelSprites';
import { isShortGoalKickAwaitingCbs, tryBeginOpenPlayRestart } from '../engine/pitchRestartEngine';
import { PENALTY_BOX_DEPTH, ROLL_STOP_SPEED } from '../engine/pitchBallRoll';
import {
  ADDED_TIME_MAX_MINUTES,
  ADDED_TIME_MIN_MINUTES,
  createPitchSimState,
  FIXED_DT,
  indexMatchEventsWithStableKeys,
  resolveAnnouncedAddedMinutes,
  stepPitchSim,
} from '../engine/pitchSimEngine';
import { PITCH_SPRITE_ACTIONS } from '../engine/pitchSimTypes';
import type { PitchRestartState, PitchSimState, PlayerAgentState } from '../engine/pitchSimTypes';
import {
  DRIBBLE_CHAIN_MAX,
  FOUL_GET_UP_SEC,
  LOCO_ABS_MAX_SPEED_MS,
  LATERAL_REACT_MAX_RUN_MULT,
  LATERAL_SHUFFLE_MAX_MS,
  LOCO_BOOST_OVER_TOP_MAX,
  resetBallToSpot,
  resolveLateralAgility01,
  resolveLateralReachBonusM,
  resolveLateralReadChance,
  resolveLateralShuffleSpeedMs,
  resolveTrapQuality,
  resolveTakeOnDuelProb,
  stepFoulDownBody,
} from '../engine/pitchSkillBallPhysics';
import {
  DECISIVE_STRIKE_SET_SEC_MAX,
  DECISIVE_STRIKE_SET_SEC_MIN,
  clampBallChaseTarget,
  isDecisiveStrikeWindow,
  isLooseBallComingToRestInside,
  resolveDecisiveStrikeSetSec,
  resolveGoalMouthAngleDeg,
} from '../engine/pitchTacticalAiEngine';
import { makePlayerAppearance } from '../types/appearance';
import type { Club, Fixture, MatchEvent, MatchPlayerRating, TacticId } from '../types/league';
import type { Player } from '../types/player';
import { formatMatchEventMinute } from '../utils/matchMinute';
import { NOTES_SINCE_V1260, RELEASE_DEFAULT_TAB_STATE, RELEASE_LATEST, RELEASE_RANGE, RELEASE_TAB_IDS_QUOTED, isInReleaseWindow } from './releaseWindow';

// ----------------------------------------------------------------------------
// helpers
// ----------------------------------------------------------------------------

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function squadFor(offset: number): Player[] {
  const used = new Set<string>();
  return FORMATIONS['4-3-3'].slots.map((slot, idx) => {
    const pool = ALL_PLAYERS.filter((p) => p.ovr >= 82).slice(offset * 13);
    const pick =
      pool.find((p) => !used.has(p.id) && p.mainPositions?.[0] === slot.subPosition) ??
      pool.find((p) => !used.has(p.id) && p.position === slot.position) ??
      ALL_PLAYERS[idx];
    used.add(pick.id);
    return pick;
  });
}

/** A real half of a real fixture (the record's events of that half handed to the pitch). */
function makeHalf(m: number, tactic: TacticId, liveResolve: boolean, half: 1 | 2 = 1): PitchSimState {
  const league = LEAGUES[m % 3];
  const squad = squadFor(m % 4);
  const opp = league.clubs[(m * 3 + 1) % league.clubs.length];
  const oppRoster = buildAiClubRoster(opp, league.id);
  const oppStarters = oppRoster.slice(0, 11);
  const userClub: Club = {
    ...league.clubs[league.clubs.length - 1],
    id: USER_CLUB_ID,
    isUser: true,
    formation: '4-3-3',
    defaultTactic: tactic,
  };
  const chem = calculateChemistry('4-3-3', squad, tactic, null);
  const ratings = calculateTeamRatings('4-3-3', squad, chem.total ?? 60, null);
  const fixture = { id: `v1256-${m}`, round: 1, homeTeamId: USER_CLUB_ID, awayTeamId: opp.id, played: false } as Fixture;
  const res = simulateMatch(
    fixture,
    userClub,
    opp,
    squad,
    oppRoster,
    {
      userClubId: USER_CLUB_ID,
      starters: squad,
      formation: '4-3-3',
      tactic,
      chemistry: chem.total ?? 60,
      ratings,
      managerTraitId: null,
    } as unknown as UserMatchContext,
    seeded(9100 + m * 977),
  );
  const indexed = indexMatchEventsWithStableKeys(res.events);
  const recorded = indexed.filter(({ ev }) => ev.half === half).map(({ ev, key }) => ({ key, event: ev }));
  const oppTactic = opp.defaultTactic ?? 'balanced';
  return createPitchSimState({
    seed: `${fixture.id}-h${half}-${liveResolve ? 'live' : 'scripted'}`,
    homeTeamId: USER_CLUB_ID,
    awayTeamId: opp.id,
    home: { formation: '4-3-3', tactic, starters: squad, chemistry: chem, managerTraitId: null, managerOvr: 85 },
    away: {
      formation: '4-3-3',
      tactic: oppTactic,
      starters: oppStarters,
      chemistry: calculateChemistry('4-3-3', oppStarters, oppTactic, null),
      managerTraitId: null,
      managerOvr: 83,
    },
    startMinute: half === 1 ? 0 : 45,
    endMinute: half === 1 ? 45 : 90,
    half,
    targetHomePossession: res.homePossession,
    homeShotsTarget: Math.round(res.homeShots / 2),
    awayShotsTarget: Math.round(res.awayShots / 2),
    homeShotsOnTargetTarget: Math.round(res.homeShotsOnTarget / 2),
    awayShotsOnTargetTarget: Math.round(res.awayShotsOnTarget / 2),
    homeXgTarget: res.homeXg / 2,
    awayXgTarget: res.awayXg / 2,
    homeGoalsSoFar: 0,
    awayGoalsSoFar: 0,
    liveResolve,
    events: recorded,
    preHandledKeys: [],
  } as never);
}

interface HalfWatch {
  sim: PitchSimState;
  cardBannersInPlay: number;
  cardBanners: number;
  maxSpeedMs: number;
  fastest: string;
  /** fastest man on his side steps (m/s, how far he really went in a tick) */
  maxSideStepMs: number;
  /** ticks a man was still in a side-step body at a sprint */
  sideStepPoseOnSprint: number;
}

/** Plays a whole half, watching the card ribbons and the players' speed. */
function playHalf(sim: PitchSimState): HalfWatch {
  let cardBannersInPlay = 0;
  let cardBanners = 0;
  let maxSpeedMs = 0;
  let fastest = '';
  let maxSideStepMs = 0;
  let sideStepPoseOnSprint = 0;
  let lastBanner: unknown = null;
  for (let i = 0; i < 60 * 260 && !sim.completed; i += 1) {
    // where the men already on their side steps stand before the tick
    const before = new Map<PlayerAgentState, [number, number]>();
    for (const a of [...sim.homeAgents, ...sim.awayAgents]) if ((a.lateralReactTimer ?? 0) > 0) before.set(a, [a.x, a.y]);
    stepPitchSim(sim, FIXED_DT);
    const banner = sim.broadcastBanner;
    if (banner && banner !== lastBanner && (banner.kind === 'yellow_card' || banner.kind === 'red_card')) {
      cardBanners += 1;
      // a card is only ever shown with play stopped: a whistle, a free kick, the final whistle
      const stopped =
        sim.whistlePauseTimer > 0 ||
        sim.restart !== null ||
        sim.cardFoul !== null ||
        (sim.addedTime?.finalWhistle ?? false) ||
        sim.ball.ownerIdx === null;
      if (!stopped) cardBannersInPlay += 1;
    }
    lastBanner = banner;
    // open play only (a staged restart / kick-off / highlight places the players)
    const staged =
      sim.director !== null || sim.restart !== null || sim.sceneCut !== null || sim.kickoffPending !== null || sim.whistlePauseTimer > 0;
    if (!staged) {
      for (const a of [...sim.homeAgents, ...sim.awayAgents]) {
        const v = Math.hypot(a.vx * 105, a.vy * 68);
        const sideStepBody = a.spriteAction === 'side_shuffle_hop' || a.spriteAction === 'quick_hop_adjust';
        const was = before.get(a);
        if (was && (a.lateralReactTimer ?? 0) > 0 && sideStepBody) {
          maxSideStepMs = Math.max(maxSideStepMs, Math.hypot((a.x - was[0]) * 105, (a.y - was[1]) * 68) / FIXED_DT);
        }
        if (sideStepBody && v > LATERAL_SHUFFLE_MAX_MS * LATERAL_REACT_MAX_RUN_MULT) sideStepPoseOnSprint += 1;
        if (v > maxSpeedMs && !a.sentOff) {
          maxSpeedMs = v;
          fastest = `${a.isHome ? 'H' : 'A'}${a.slotIndex} ${a.spriteAction} t=${sim.simTime.toFixed(2)} lat=${(a.lateralReactTimer ?? 0).toFixed(2)} lunge=${(a.reactLungeUntil ?? -1) > sim.simTime} duel=${sim.activeDuel ? 1 : 0} skill=${sim.activeSkillMove?.id ?? '-'} own=${sim.ball.ownerTeamIsHome}/${sim.ball.ownerIdx} fl=${sim.ball.flightType}`;
        }
      }
    }
  }
  return { sim, cardBannersInPlay, cardBanners, maxSpeedMs, fastest, maxSideStepMs, sideStepPoseOnSprint };
}

const LOOKS = [
  { look: makePlayerAppearance('S', 2, 'short_neat', 'black', 'normal'), isGk: false },
  { look: makePlayerAppearance('M', 3, 'spiky', 'dark_brown', 'normal'), isGk: true },
  { look: makePlayerAppearance('L', 5, 'afro', 'black', 'normal'), isGk: false },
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
      const stack: [number, number][] = [[x, y]];
      seen[y * grid.w + x] = 1;
      while (stack.length > 0) {
        const [cx, cy] = stack.pop() as [number, number];
        for (const [nx, ny] of [
          [cx - 1, cy],
          [cx + 1, cy],
          [cx, cy - 1],
          [cx, cy + 1],
        ]) {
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

const bookingCtx = (over: Partial<FoulBookingContext> = {}): FoulBookingContext => ({
  style: 'tackle',
  fromBehind: 0,
  defenderBeaten: false,
  attackDepth: 0.5,
  centrality: 0.2,
  goalSideDefenders: 3,
  breakingAway: false,
  priorFouls: 0,
  yellowsBefore: 0,
  minute: 30,
  half: 1,
  aggression: 0.5,
  roll: 0.5,
  ...over,
});

const NEW_ACTIONS = ['foul_get_up', 'side_shuffle_hop', 'lateral_stretch_reach', 'quick_hop_adjust', 'side_trap_cushion'] as const;

// ----------------------------------------------------------------------------
// tests
// ----------------------------------------------------------------------------

describe('v12.56.0 calls that match the play: cards from real fouls only', () => {
  it('1. a live-resolved half books nobody from the record: its yellow / red events are not handed to the pitch', () => {
    const events: { key: string; event: MatchEvent }[] = [
      { key: 'y', event: { minute: 20, half: 1, type: 'yellow', teamId: 'A', scorerId: 'a4', description: 'card' } },
      { key: 'r', event: { minute: 70, half: 2, type: 'red', teamId: 'H', scorerId: 'h5', description: 'card' } },
      { key: 's', event: { minute: 60, half: 2, type: 'sub', teamId: 'H', description: 'sub' } },
    ];
    expect(filterLiveResolveScheduledEvents(events).map((e) => e.key)).toEqual(['s']);
  });

  it('2. the referee judges the foul he saw (Law 12): DOGSO, tactical, reckless, careless, second yellow', () => {
    // denying an obvious goal-scoring chance: red where the result engine plays reds, a yellow before
    const dogso = bookingCtx({ defenderBeaten: true, breakingAway: true, attackDepth: 0.8, centrality: 0.05, goalSideDefenders: 0 });
    expect(judgeFoulBooking({ ...dogso, half: 2, minute: 70 }).card).toBe('red');
    expect(judgeFoulBooking({ ...dogso, half: 1, minute: 30 }).card).toBe('yellow');
    expect(isPitchRedAllowed(2, DISCIPLINE_RED_MIN_MINUTE)).toBe(true);
    expect(isPitchRedAllowed(1, 44)).toBe(false);
    // a careless foul in midfield is rarely booked, a tactical foul on a break usually is
    expect(judgeFoulBooking(bookingCtx({ roll: 0.5 })).card).toBe('none');
    const tactical = bookingCtx({ defenderBeaten: true, breakingAway: true, attackDepth: 0.55, goalSideDefenders: 1, roll: 0.5 });
    expect(judgeFoulBooking(tactical)).toMatchObject({ card: 'yellow', reason: 'tactical' });
    // reckless: through the man from behind
    expect(judgeFoulBooking(bookingCtx({ style: 'slide', fromBehind: 0.9, roll: 0.5 }))).toMatchObject({ card: 'yellow', reason: 'reckless' });
    // a man on a yellow is spoken to before the reds window, sent off in it
    expect(judgeFoulBooking({ ...tactical, yellowsBefore: 1 })).toMatchObject({ card: 'none', warning: true });
    expect(judgeFoulBooking({ ...tactical, yellowsBefore: 1, half: 2, minute: 70 })).toMatchObject({ card: 'red', isSecondYellow: true });
  });

  it('3. a booking the pitch gave moves the player rating by the result engine terms', () => {
    const r: MatchPlayerRating = {
      playerId: 'h5',
      playerName: 'h5',
      teamId: 'H',
      position: 'DF',
      subPosition: 'CB',
      rating: 6.8,
      goals: 0,
      assists: 0,
      xg: 0,
      minutesPlayed: 90,
    } as MatchPlayerRating;
    const base = { homeTeamId: 'H', awayTeamId: 'A', oldScore: { home: 1, away: 1 }, newScore: { home: 1, away: 1 }, oldXg: { home: 1, away: 1 }, newXg: { home: 1, away: 1 } };
    const yellow: MatchEvent = { minute: 30, half: 1, type: 'yellow', teamId: 'H', scorerId: 'h5', description: 'card' };
    const red: MatchEvent = { minute: 70, half: 2, type: 'red', teamId: 'H', scorerId: 'h5', description: 'card' };
    // ratings are shown to one decimal, as the result engine gives them
    const round1 = (v: number) => Math.round(v * 10) / 10;
    const booked = rebaseLiveRatings({ ...base, ratings: [r], oldEvents: [], newEvents: [yellow] });
    expect(booked.playerRatings[0].rating).toBeCloseTo(round1(6.8 + LIVE_YELLOW_RATING_MOD), 5);
    expect(booked.playerRatings[0].rating).toBeLessThan(6.8);
    const sentOff = rebaseLiveRatings({ ...base, ratings: [r], oldEvents: [], newEvents: [yellow, red] });
    expect(sentOff.playerRatings[0].rating).toBeCloseTo(round1(6.8 + LIVE_YELLOW_RATING_MOD + LIVE_RED_RATING_MOD), 5);
    // a record booking the pitch did not give is taken back
    const cleared = rebaseLiveRatings({ ...base, ratings: [r], oldEvents: [yellow], newEvents: [] });
    expect(cleared.playerRatings[0].rating).toBeCloseTo(round1(6.8 - LIVE_YELLOW_RATING_MOD), 5);
    expect(cleared.playerRatings[0].rating).toBeGreaterThan(6.8);
  });

  it('4. the broadcast lists a booking when the pitch shows it (a highlight-style reveal), and the clock reads 45+N', () => {
    expect(liveBroadcastSrc).toMatch(/ev\.type === 'var_offside' \|\|\s*ev\.type === 'yellow' \|\|\s*ev\.type === 'red';/);
    expect(liveBroadcastSrc).toContain('onAddedTimeChange={handleSimAddedTimeChange}');
    expect(liveBroadcastSrc).toContain("const clockLabel = addedOnClock > 0 ? `${minute}+${addedOnClock}'` : `${minute}'`;");
    expect(pitchMatch2dSrc).toContain('onAddedTimeChange?: (announced: number, addedMinute: number) => void;');
    // added time is open play: the broadcast does not call it a decisive chance
    expect(pitchMatch2dSrc).toContain('!sim.completed && addedAnnounced <= 0');
    for (const src of [liveBroadcastSrc, pitchMatch2dSrc]) {
      expect(src).not.toMatch(/backdrop-blur|zoom:/);
    }
    expect(formatMatchEventMinute({ minute: 45, addedMinute: 2 })).toBe("45+2'");
    expect(formatMatchEventMinute({ minute: 31 })).toBe("31'");
  });
});

describe('v12.56.0 real halves: fouls, cards, corners, added time', () => {
  const halves = [0, 1].map((m) => playHalf(makeHalf(m, m === 0 ? 'counter' : 'gegenpressing', true, m === 0 ? 1 : 2)));

  it('5. every live card is a whistled foul of that half, shown with play stopped, and on the record', () => {
    let cards = 0;
    for (const { sim, cardBannersInPlay, cardBanners } of halves) {
      expect(sim.completed).toBe(true);
      expect(cardBannersInPlay).toBe(0);
      const liveCards = sim.liveEvents.filter((e) => e.event.type === 'yellow' || e.event.type === 'red');
      cards += liveCards.length;
      expect(liveCards.length).toBe((sim.stats.liveYellows ?? 0) + (sim.stats.liveReds ?? 0));
      // no ribbon without its booking on the record
      expect(cardBanners).toBe(liveCards.length);
      for (const c of liveCards) {
        expect(c.event.minute).toBeGreaterThanOrEqual(sim.startMinute);
        expect(c.event.minute).toBeLessThanOrEqual(sim.endMinute);
        expect(c.event.scorerId).toBeTruthy();
      }
      // the record's own bookings never reached this pitch
      expect(sim.scheduledEvents.some((e) => e.event.type === 'yellow' || e.event.type === 'red')).toBe(false);
      expect(sim.stats.cardRibbonOnly ?? 0).toBe(0);
    }
    expect(cards).toBeLessThanOrEqual(halves.reduce((a, h) => a + h.sim.stats.openPlayFreeKicks, 0) + 1);
  });

  it('6. no phantom corner, nobody past the sprint ceiling and no side steps at a sprint', () => {
    for (const { sim, maxSpeedMs, fastest, maxSideStepMs, sideStepPoseOnSprint } of halves) {
      expect(sim.stats.phantomCornerWhistles ?? 0).toBe(0);
      // the locomotion ceiling: the absolute top speed with the most a boost may add over it
      expect(maxSpeedMs, fastest).toBeLessThanOrEqual(LOCO_ABS_MAX_SPEED_MS * LOCO_BOOST_OVER_TOP_MAX + 1e-6);
      // the side steps go at side-step pace, and the body never stays on a man sprinting away
      expect(maxSideStepMs).toBeLessThanOrEqual(LATERAL_SHUFFLE_MAX_MS + 1e-6);
      expect(sideStepPoseOnSprint).toBe(0);
    }
  });

  it('7. added time is put up from the half and the whistle waits for a break in play', () => {
    for (const { sim } of halves) {
      const at = sim.addedTime;
      expect(at?.boardShown).toBe(true);
      expect(at?.finalWhistle).toBe(true);
      const kind = sim.endMinute <= 45 ? 'first' : 'second';
      expect(at?.announced).toBeGreaterThanOrEqual(ADDED_TIME_MIN_MINUTES[kind]);
      expect(at?.announced).toBeLessThanOrEqual(ADDED_TIME_MAX_MINUTES[kind]);
      expect(['dead_ball', 'attack_broken', 'cap', 'calm']).toContain(at?.endReason);
      // the clock never runs past the half's last minute (added minutes are counted on their own)
      expect(sim.matchMinuteFloat).toBeLessThanOrEqual(sim.endMinute + 1e-6);
    }
    // more stoppage, more time
    expect(resolveAnnouncedAddedMinutes('second', 400)).toBeGreaterThan(resolveAnnouncedAddedMinutes('second', 30));
    expect(resolveAnnouncedAddedMinutes('first', 0)).toBe(ADDED_TIME_MIN_MINUTES.first);
    expect(resolveAnnouncedAddedMinutes('second', 9999)).toBe(ADDED_TIME_MAX_MINUTES.second);
  });

  it('8. the ball resting in the net after a goal is never a corner or a goal kick', () => {
    const sim = makeHalf(2, 'balanced', true, 1);
    sim.kickoffPending = null;
    // the away side has just scored: the ball lies in the home net, the kick-off cut is running
    resetBallToSpot(sim, -0.012, 0.52, null, null);
    sim.ball.lastTouchTeamIsHome = true;
    sim.ball.lastTouchIdx = 8;
    sim.sceneCut = { timer: 0, duration: 1.2, kickoffIsHome: true, staged: false };
    expect(tryBeginOpenPlayRestart(sim, false)).toBe(false);
    expect(sim.restart).toBeNull();
    sim.sceneCut = null;
    // with no goal being celebrated the same ball is out off a defender: a corner
    expect(tryBeginOpenPlayRestart(sim, false)).toBe(true);
    expect(sim.restart?.kind).toBe('corner_kick');
  });
});

describe('v12.56.0 the fouled man gets up, team-mates go to him', () => {
  it('9. down: still, then the get-up body, then back on his feet', () => {
    const sim = makeHalf(3, 'balanced', true, 1);
    const a = sim.homeAgents[7] as PlayerAgentState;
    a.foulDownTimer = 0.3;
    a.spriteAction = 'foul_trip_fall';
    a.vx = 0.01;
    let sawGetUp = false;
    let t = 0;
    while (t < 2 && stepFoulDownBody(a, FIXED_DT)) {
      t += FIXED_DT;
      expect(a.vx).toBe(0);
      expect(a.vy).toBe(0);
      const pose: string = a.spriteAction;
      if (pose === 'foul_get_up') sawGetUp = true;
    }
    expect(sawGetUp).toBe(true);
    expect(a.spriteAction).toBe('idle');
    expect(t).toBeGreaterThan(0.3 + FOUL_GET_UP_SEC * 0.9);
    expect(t).toBeLessThan(0.3 + FOUL_GET_UP_SEC + 0.1);
    expect(stepFoulDownBody(a, FIXED_DT)).toBe(false);
  });
});

describe('v12.56.0 attacking intent: the decisive strike and the chained take-on', () => {
  const sim = makeHalf(4, 'balanced', true, 1);
  const shooter = sim.homeAgents[9];
  const defenders = sim.awayAgents.map((d) => {
    d.x = 0.2;
    d.y = 0.5;
    return d;
  });

  it('10. in the box with a clear sight and a real angle he strikes at once; wide or blocked he does not', () => {
    shooter.x = 1 - 13 / 105;
    shooter.y = 0.5;
    expect(isDecisiveStrikeWindow(shooter, shooter, true, defenders)).toBe(true);
    // a real angle: 7.32 m seen from 11 m straight on is about 37 degrees
    expect(resolveGoalMouthAngleDeg(1 - 11 / 105, 0.5, true)).toBeCloseTo(36.8, 0);
    // a man on the line of the shot
    defenders[4].x = 1 - 8 / 105;
    defenders[4].y = 0.5;
    expect(isDecisiveStrikeWindow(shooter, shooter, true, defenders)).toBe(false);
    defenders[4].x = 0.2;
    // zero angle by the byline / too wide in the box
    shooter.x = 1 - 4 / 105;
    shooter.y = 0.5 + 14 / 68;
    expect(isDecisiveStrikeWindow(shooter, shooter, true, defenders)).toBe(false);
    // the D with nobody stepping out: he runs on into the box; a man chasing from behind does not change
    // that; the line stepping out to him (goal-side, off the shot line) does - unless the run is already
    // going to its finish spot (`allowD` false: the box only)
    shooter.x = 1 - 19 / 105;
    shooter.y = 0.5;
    expect(isDecisiveStrikeWindow(shooter, shooter, true, defenders)).toBe(false);
    defenders[5].x = shooter.x - 3 / 105;
    defenders[5].y = 0.5 + 2 / 68;
    expect(isDecisiveStrikeWindow(shooter, shooter, true, defenders)).toBe(false);
    defenders[5].x = shooter.x + 3 / 105;
    defenders[5].y = 0.5 + 5 / 68;
    expect(isDecisiveStrikeWindow(shooter, shooter, true, defenders)).toBe(true);
    expect(isDecisiveStrikeWindow(shooter, shooter, true, defenders, false)).toBe(false);
    shooter.x = 1 - 13 / 105;
    expect(isDecisiveStrikeWindow(shooter, shooter, true, defenders, false)).toBe(true);
  });

  it('11. a cold finisher sets his feet faster than a raw one', () => {
    expect(resolveDecisiveStrikeSetSec(94, 1)).toBeCloseTo(DECISIVE_STRIKE_SET_SEC_MIN, 5);
    expect(resolveDecisiveStrikeSetSec(55, 0)).toBeCloseTo(DECISIVE_STRIKE_SET_SEC_MAX, 5);
    expect(resolveDecisiveStrikeSetSec(88, 0.6)).toBeLessThan(resolveDecisiveStrikeSetSec(70, 0.6));
  });

  it('12. each man of a run is harder to beat, more so with two on him and tired legs', () => {
    const carrier = { staminaPct: 95, profile: { ...shooter.profile, attrs: { ...shooter.profile.attrs, dri: 94, phy: 70 } } };
    const marker = { profile: { ...defenders[3].profile, attrs: { ...defenders[3].profile.attrs, def: 80, phy: 78 } } };
    const p1 = resolveTakeOnDuelProb({ carrier, defender: marker, successBase: 0.6, chainIndex: 1, doubleTeam: 0 });
    const p3 = resolveTakeOnDuelProb({ carrier, defender: marker, successBase: 0.6, chainIndex: DRIBBLE_CHAIN_MAX, doubleTeam: 0 });
    const pDouble = resolveTakeOnDuelProb({ carrier, defender: marker, successBase: 0.6, chainIndex: 1, doubleTeam: 1 });
    const pTired = resolveTakeOnDuelProb({ carrier: { ...carrier, staminaPct: 30 }, defender: marker, successBase: 0.6, chainIndex: 1, doubleTeam: 0 });
    expect(p3).toBeLessThan(p1);
    expect(pDouble).toBeLessThan(p1);
    expect(pTired).toBeLessThan(p1);
    for (const p of [p1, p3, pDouble, pTired]) {
      expect(p).toBeGreaterThanOrEqual(0.2);
      expect(p).toBeLessThanOrEqual(0.88);
    }
  });
});

describe('v12.56.0 lateral agility and the new 64x64 bodies', () => {
  it('13. a quicker, fresher man shuffles faster; the stretch only lengthens his reach while he is in it', () => {
    const sim = makeHalf(5, 'balanced', true, 1);
    const a = sim.homeAgents[6];
    const quick = { ...a, profile: { ...a.profile, attrs: { ...a.profile.attrs, pac: 92, dri: 90 } }, staminaPct: 100 };
    const slow = { ...a, profile: { ...a.profile, attrs: { ...a.profile.attrs, pac: 60, dri: 60 } }, staminaPct: 100 };
    expect(resolveLateralAgility01(quick.profile)).toBeGreaterThan(resolveLateralAgility01(slow.profile));
    expect(resolveLateralShuffleSpeedMs(quick)).toBeGreaterThan(resolveLateralShuffleSpeedMs(slow));
    expect(resolveLateralShuffleSpeedMs({ ...quick, staminaPct: 20 })).toBeLessThan(resolveLateralShuffleSpeedMs(quick));
    a.lateralReactTimer = 0;
    expect(resolveLateralReachBonusM(a)).toBe(0);
    a.lateralReactTimer = 0.3;
    a.spriteAction = 'lateral_stretch_reach';
    expect(resolveLateralReachBonusM(a)).toBeGreaterThan(0);
    a.spriteAction = 'side_shuffle_hop';
    expect(resolveLateralReachBonusM(a)).toBe(0);
    // reading it in time: an agile, sharp man more often; a pass meant for him more than a loose ball
    const sharp = { profile: { ...quick.profile, footballIq: 90 } };
    const dull = { profile: { ...slow.profile, footballIq: 55 } };
    expect(resolveLateralReadChance(sharp, true)).toBeGreaterThan(resolveLateralReadChance(dull, true) + 0.25);
    expect(resolveLateralReadChance(sharp, true)).toBeGreaterThan(resolveLateralReadChance(sharp, false));
    for (const p of [sharp, dull]) {
      for (const intended of [true, false]) {
        expect(resolveLateralReadChance(p, intended)).toBeGreaterThanOrEqual(0.1);
        expect(resolveLateralReadChance(p, intended)).toBeLessThanOrEqual(0.8);
      }
    }
    // met at full stretch from the side the touch is harder to take clean
    const ctx = { incomingSpeed: 0.4, pressure01: 0.3 };
    expect(resolveTrapQuality(a, { ...ctx, stretch01: 1 })).toBeLessThan(resolveTrapQuality(a, { ...ctx, stretch01: 0.4 }));
    expect(resolveTrapQuality(a, { ...ctx, stretch01: 0.4 })).toBeLessThan(resolveTrapQuality(a, ctx));
  });

  it('14. the five new bodies are baked on demand only (no kick-off prewarm cost)', () => {
    for (const action of NEW_ACTIONS) {
      expect(PITCH_SPRITE_ACTIONS).toContain(action);
      expect(PITCH_SPRITE_ON_DEMAND_ACTIONS).toContain(action);
      expect(PITCH_SPRITE_ESSENTIAL_ACTIONS).not.toContain(action);
    }
    expect(PITCH_SPRITE_ACTION_SPECS.side_shuffle_hop.loop).toBe(true);
    expect(PITCH_SPRITE_ACTION_SPECS.foul_get_up.loop).toBe(false);
  });

  it('15. every new body is one 4-connected figure, never clipped, with no repeated neighbouring frame', () => {
    for (const action of NEW_ACTIONS) {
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
            playerId: 'v1256-ref',
          });
          expect(info.clippedPixels, `${action} f${f} ${look.height}/${look.hairStyle}`).toBe(0);
          expect(components(info.grid), `${action} f${f} ${look.height}/${look.hairStyle}`).toBe(1);
          keys.push(gridKey(info.grid));
        }
        for (let f = 1; f < keys.length; f += 1) expect(keys[f], `${action} ${f - 1}->${f}`).not.toBe(keys[f - 1]);
      }
    }
  });
});

describe('v12.56.0 a ball that dies by the line, and the short goal kick', () => {
  /** an open-play sim with the ball loose at the spot farthest from every player */
  function looseBallSim(speedMs: number): { sim: PitchSimState; x: number; y: number } {
    const sim = makeHalf(6, 'balanced', true, 1);
    for (let i = 0; i < 150; i += 1) stepPitchSim(sim, FIXED_DT);
    sim.restart = null;
    sim.director = null;
    sim.activeDuel = null;
    sim.activeSkillMove = null;
    sim.kickoffPending = null;
    sim.sceneCut = null;
    sim.whistlePauseTimer = 0;
    let best = { x: 0.5, y: 0.5, gap: -1 };
    for (let gx = 0.15; gx <= 0.85; gx += 0.05) {
      for (let gy = 0.15; gy <= 0.85; gy += 0.05) {
        const gap = Math.min(...[...sim.homeAgents, ...sim.awayAgents].map((a) => Math.hypot((a.x - gx) * 105, (a.y - gy) * 68)));
        if (gap > best.gap) best = { x: gx, y: gy, gap };
      }
    }
    resetBallToSpot(sim, best.x, best.y, null, null);
    const b = sim.ball;
    b.flightType = 'loose';
    b.flightProgress = 1;
    b.passTargetIdx = null;
    b.passTargetTeamIsHome = null;
    b.receptionWindow = 0;
    b.vx = speedMs / 105;
    b.vy = 0;
    return { sim, x: best.x, y: best.y };
  }

  it('16. the grass stops a loose ball for real: it rolls its last inches, then lies still with no pace', () => {
    // 0.3 m/s used to freeze on the spot with that pace left on it (read as still running away)
    const rolling = looseBallSim(0.3);
    for (let i = 0; i < 30; i += 1) stepPitchSim(rolling.sim, FIXED_DT);
    expect(rolling.sim.ball.x).toBeGreaterThan(rolling.x);
    expect(rolling.sim.ball.vx).toBe(0);
    expect(rolling.sim.ball.vy).toBe(0);
    const dying = looseBallSim(ROLL_STOP_SPEED * 0.8);
    stepPitchSim(dying.sim, FIXED_DT);
    expect(dying.sim.ball.vx).toBe(0);
    expect(dying.sim.ball.x).toBeCloseTo(dying.x, 9);
  });

  it('17. a ball that dies a yard inside the touchline is run all the way to; one rolling out is let go', () => {
    const dead = { x: 0.6, y: 0.004, z: 0, vx: 0, vy: 0 };
    expect(isLooseBallComingToRestInside(dead)).toBe(true);
    expect(clampBallChaseTarget(0.004, dead.y, 0.01, 0.99, true)).toBeCloseTo(0.01, 9);
    // rolling over the line at pace: the chase stays 4% off it as before
    const runningOut = { x: 0.6, y: 0.03, z: 0, vx: 0, vy: -6 / 68 };
    expect(isLooseBallComingToRestInside(runningOut)).toBe(false);
    expect(clampBallChaseTarget(-0.02, runningOut.y, 0.01, 0.99, false)).toBeCloseTo(0.04, 9);
    // in midfield nothing changes
    expect(clampBallChaseTarget(0.5, 0.5, 0.01, 0.99, true)).toBe(0.5);
    expect(isLooseBallComingToRestInside({ x: 0.5, y: 0.5, z: 0, vx: 0.05, vy: 0 })).toBe(true);
  });

  it('18. a short goal kick waits for both centre-backs to be in the box', () => {
    const sim = makeHalf(7, 'possession', true, 1);
    const r = {
      kind: 'goal_kick',
      goalKickMode: 'short_buildup',
      teamIsHome: true,
      takerIdx: 0,
      offerIdxs: [2, 3, 5],
    } as unknown as PitchRestartState;
    const cb2 = sim.homeAgents[2];
    const cb3 = sim.homeAgents[3];
    cb2.x = PENALTY_BOX_DEPTH * 0.6;
    cb2.y = 0.3;
    cb3.x = PENALTY_BOX_DEPTH + 0.06;
    cb3.y = 0.7;
    expect(isShortGoalKickAwaitingCbs(sim, r)).toBe(true);
    cb3.x = PENALTY_BOX_DEPTH * 0.6;
    expect(isShortGoalKickAwaitingCbs(sim, r)).toBe(false);
    // a long kick does not wait for them
    cb3.x = 0.4;
    expect(isShortGoalKickAwaitingCbs(sim, { ...r, goalKickMode: 'long_kick' } as PitchRestartState)).toBe(false);
  });
});

// ============================================================================
// release
// ============================================================================

describe('v12.56.0 release', () => {
  it('19. v12.56.0 stays in the notes and the 5-tab update window under v12.57.0, the guides in step', () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 4].version).toBe('v12.56.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 4].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 5].version).toBe('v12.55.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 5].tag).toBe('FEATURE');
    expect(PATCH_NOTES.slice(NOTES_SINCE_V1260 + 3, NOTES_SINCE_V1260 + 8).every((n) => n.tag === 'FEATURE')).toBe(true);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    // its tab stays while it is in the 5-update window and rolls off after (the note itself stays)
    expect(whatsNewSrc.includes('version="v12.56.0"')).toBe(isInReleaseWindow('v12.56.0'));
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    // the v12.51.0 tab rolled off the popup (it lives on in the full patch notes)
    expect(whatsNewSrc).not.toContain('version="v12.51.0"');
    expect(PATCH_NOTES.some((n) => n.version === 'v12.51.0')).toBe(true);
    expect(whatsNewSrc.match(/\bisLatest\b\n/g)?.length ?? 0).toBe(1);
    const text = [PATCH_NOTES[NOTES_SINCE_V1260 + 4].codename, PATCH_NOTES[NOTES_SINCE_V1260 + 4].summary, ...PATCH_NOTES[NOTES_SINCE_V1260 + 4].sections.flatMap((t) => [t.category, ...t.items])].join('\n');
    expect(text).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(whatsNewSrc).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(whatsNewSrc).not.toMatch(/backdrop-blur|zoom:/);
    // the tutorial's new card and line (its code comments aside) say no meta words either
    const tutorialNew = tutorialSrc.slice(tutorialSrc.indexOf('v12.56.0: 실제 반칙'), tutorialSrc.indexOf('v12.55.0: 플레이가 정하는 결과'));
    const tutorialLine = tutorialSrc.split('\n').find((l) => l.includes('경고 · 퇴장은 경기장에서 실제로 불린 반칙')) ?? '';
    expect(tutorialNew.length).toBeGreaterThan(200);
    expect(tutorialLine.length).toBeGreaterThan(40);
    expect(`${tutorialNew}\n${tutorialLine}`).not.toMatch(/\bAI\b|봇|컴퓨터/);
    // guides: the cards from real fouls, the added time on the board, the chained run and the side steps
    expect(systemGuideSrc).toContain('카드 · 추가 시간 · 종료 휘슬');
    // v12.57.0: the strike and the chained run became curves (no 14 deg / DRI 84 line), the sprite count grew
    expect(systemGuideSrc).toContain('곡선으로 고르는 슈팅 · 연속 돌파 · 옆걸음');
    expect(systemGuideSrc).not.toContain('각도가 14° 이상이면 바로 슈팅');
    expect(systemGuideSrc).toContain('전 140종 <code className="text-emerald-300">1076</code>프레임'); // v12.76: 140 actions / 1076 frames
    expect(tutorialSrc).toContain('반칙이 있어야 카드');
    expect(tutorialSrc).toContain('45+2&apos;');
  });
});
