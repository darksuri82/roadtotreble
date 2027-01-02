import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  applyLiveSub,
  applyPitchPeriod,
  applyTouchlineOrder,
  buildKnockoutTie,
  buildUserSide,
  changeShape,
  enterEtHalftime,
  enterExtraTimeBreak,
  enterHalftime,
  enterPenalties,
  finishLiveMatch,
  isDecided,
  MIRROR_MARK,
  opponentStrengthRank,
  pickBestLineup,
  opponentRosterNow,
  pitchOpponentEleven,
  playUserTieInstantly,
  rearrangeStarters,
  savePlayedPeriod,
  startEtSecondHalf,
  startExtraTime,
  startLiveMatch,
  startSecondHalf,
  swapPlaces,
  swapPlacesLive,
} from '../components/tourney/knockoutMatch';
import type { KnockoutTie } from '../components/tourney/knockoutMatch';
import { useKnockoutLiveMatch } from '../components/tourney/useKnockoutLiveMatch';
import type { LiveMatchBroadcastOverride } from '../components/league/LiveMatchBroadcast';
import { getPlayerAttributes } from '../engine/attributeEngine';
import { calculateChemistry } from '../engine/chemistryEngine';
import {
  countRecordGoals,
  isInLivePeriod,
  LIVE_PERIOD_END_MINUTE,
  livePeriodMetricsOf,
} from '../engine/liveResolveMerge';
import type { LiveHalfOutcome, LivePeriod } from '../engine/liveResolveMerge';
import * as matchEngine from '../engine/matchEngine';
import { USER_CLUB_ID } from '../engine/matchEngine';
import { getAllMatchEvents } from '../engine/matchEventList';
import {
  createTourneyRun,
  createTourneySetup,
  ERA_CORRECTION,
  finishUserTie,
  getUserTie,
  HISTORICAL_CORRECTION,
  resolveTourneyTeam,
  userMatchSeed,
} from '../engine/mixedTournamentEngine';
import { parseTourneyRun } from '../engine/mixedTournamentSave';
import { clearTacticalProfileCache, evaluateTeamTacticalProfile } from '../engine/unifiedTacticsEngine';
import { DEFAULT_MANAGER_AVATAR } from '../types/game';
import type { LiveTempoMode, LiveTouchlineDirectives, MatchEvent, MatchResult } from '../types/league';
import type { TourneyLiveSave, TourneyRun, TourneySquad } from '../types/mixedTournament';

// the engine plays as it does; what a stage hands it can be read back
vi.mock('../engine/matchEngine', async (original) => {
  const engine = await original<typeof matchEngine>();
  return {
    ...engine,
    resimulateRemainingSecondHalf: vi.fn(engine.resimulateRemainingSecondHalf),
    resimulateRemainingExtraTime: vi.fn(engine.resimulateRemainingExtraTime),
    simulateExtraTimeFirstHalf: vi.fn(engine.simulateExtraTimeFirstHalf),
    simulateExtraTimeSecondHalfAndPenalties: vi.fn(engine.simulateExtraTimeSecondHalfAndPenalties),
    simulateExtraTimeAndPenalties: vi.fn(engine.simulateExtraTimeAndPenalties),
  };
});

function squadOf(teamId: string): TourneySquad {
  const team = resolveTourneyTeam(teamId)!;
  return {
    source: 'draft',
    sourceLabel: '새로 뽑은 팀',
    userClub: { name: '테스트 FC', shortName: 'TST', primaryColor: '#123456', secondaryColor: '#ffffff', pattern: 'solid' },
    manager: { name: '김감독', avatar: DEFAULT_MANAGER_AVATAR, traitId: 'tiki_taka', rerollsRemaining: 0, hasSpun: true },
    formation: team.club.formation,
    defaultTactic: 'possession',
    starters: team.starters,
    bench: team.bench.slice(0, 5),
  } as TourneySquad;
}

const newRun = (seed: string, teamId = 'hist-1314-juventus', attempt = 1): TourneyRun =>
  createTourneyRun({
    setup: createTourneySetup({ themeId: 'century_mix', seed }, '2026-12-21', false),
    squad: squadOf(teamId),
    runId: `r-${seed}`,
    attempt,
  });

const noDice = () =>
  vi.spyOn(Math, 'random').mockImplementation(() => {
    throw new Error('Math.random during a tournament match');
  });

/** the save as it comes back after a reload */
const reload = (run: TourneyRun, live: TourneyLiveSave): TourneyLiveSave => {
  const back = parseTourneyRun(JSON.stringify({ ...run, live }));
  expect(back?.live).toBeTruthy();
  return back!.live!;
};

/** the pitch played the period: `goals` are its goals, everything else of the record's half is gone */
function pitchPeriod(live: TourneyLiveSave, half: LivePeriod, goals: [minute: number, mine: boolean][]): LiveHalfOutcome {
  const h = live.halftime;
  const events = goals.map(
    ([minute, mine]) =>
      ({
        minute,
        half: minute <= 45 ? 1 : 2,
        type: 'goal',
        teamId: mine ? h.homeTeamId : h.awayTeamId,
        scorerId: mine ? live.starters[10].id : undefined,
        scorerName: mine ? live.starters[10].name : '상대',
        description: '골',
      }) as MatchEvent,
  );
  const base = h.fullMatchResult ? livePeriodMetricsOf(h.fullMatchResult) : null;
  return {
    half,
    upToMinute: LIVE_PERIOD_END_MINUTE[half],
    events,
    metrics: base ?? {
      homeShots: 6,
      awayShots: 5,
      homeShotsOnTarget: 3,
      awayShotsOnTarget: 2,
      homeXg: 0.7,
      awayXg: 0.5,
      homePossession: 52,
    },
  };
}

const orders = (tempo: LiveTempoMode): LiveTouchlineDirectives => ({ tempo, manMark: null });

/** one whole match through every stage: a change at the break, one in the half, orders, extra time, penalties */
function playEverything(run: TourneyRun) {
  const tie = buildKnockoutTie(run)!;
  const steps: TourneyLiveSave[] = [];
  const saved: TourneyLiveSave[] = [];
  const keep = (l: TourneyLiveSave) => {
    steps.push(l);
    return l;
  };
  const playOut = (l: TourneyLiveSave, half: LivePeriod, goals: [number, boolean][]) => {
    const outcome = pitchPeriod(l, half, goals);
    const after = keep(applyPitchPeriod(tie, l, outcome));
    saved.push(savePlayedPeriod(tie, after, outcome)!);
    return after;
  };
  let live = keep(startLiveMatch(run)!);
  live = keep(applyTouchlineOrder(tie, live, { minute: 20, directives: orders('all_out'), liveMoraleAverage: 1 }));
  live = playOut(live, 1, [[31, true]]);
  live = keep(enterHalftime(tie, live));
  live = keep(swapPlacesLive(live, { area: 'starter', index: 9 }, { area: 'bench', index: 0 }));
  live = keep({ ...live, ...changeShape(tie, live, live.formation === '4-3-3' ? '4-2-3-1' : '4-3-3') });
  live = keep({ ...live, ...rearrangeStarters(tie, live, 'gegenpressing') });
  live = keep(startSecondHalf(tie, live, 'gegenpressing'));
  const [off, on] = [live.starters[6], live.bench.find((p) => p.position !== 'GK' && p.id !== run.squad.starters[9].id)!];
  live = keep(applyLiveSub(tie, live, { minute: 61, subs: [{ outPlayerId: off.id, inPlayerId: on.id }] }));
  live = keep(applyTouchlineOrder(tie, live, { minute: 72, directives: orders('park'), liveMoraleAverage: -1 }));
  live = playOut(live, 2, [[77, false]]);
  live = keep(enterExtraTimeBreak(tie, live));
  live = keep(startExtraTime(tie, live, 'counter'));
  live = keep(applyTouchlineOrder(tie, live, { minute: 97, directives: orders('balanced') }));
  live = playOut(live, 3, []);
  live = keep(enterEtHalftime(tie, live));
  live = keep(startEtSecondHalf(tie, live, 'possession'));
  live = keep(applyTouchlineOrder(tie, live, { minute: 111, directives: orders('all_out') }));
  live = playOut(live, 4, []);
  live = keep(enterPenalties(live));
  return { tie, steps, saved, live, result: finishLiveMatch(tie, live) };
}

const winnerOf = (r: MatchResult) =>
  r.extraTime?.penalties?.winnerTeamId ??
  (r.homeGoals === r.awayGoals ? null : r.homeGoals > r.awayGoals ? r.homeTeamId : r.awayTeamId);

afterEach(() => vi.restoreAllMocks());

describe('v14.0 the tournament match without dice', () => {
  it('plays every stage twice alike with Math.random forbidden', () => {
    noDice();
    const a = playEverything(newRun('live1'));
    const b = playEverything(newRun('live1'));
    expect(a.steps).toHaveLength(b.steps.length);
    a.steps.forEach((step, i) => expect(b.steps[i], `step ${i}`).toEqual(step));
    expect(b.result).toEqual(a.result);
    expect(a.live.halftime.phase).toBe('penalties');
    expect(a.result.extraTime?.penalties).toBeTruthy();
    expect(winnerOf(a.result)).toBeTruthy();
    // the pitch's goals are the record: 1-1 after ninety minutes and after two goalless halves of extra time
    expect(countRecordGoals(a.result.events, a.result.homeTeamId, a.result.awayTeamId)).toEqual({ home: 1, away: 1 });
    // another attempt at the same cup is another match
    expect(playEverything(newRun('live1', undefined, 2)).result).not.toEqual(a.result);
  });

  it('skips to the same decided result every time, extra time and penalties included', () => {
    noDice();
    let extra = 0;
    let pens = 0;
    for (let i = 0; i < 40; i += 1) {
      const run = newRun(`skip${i}`);
      const result = playUserTieInstantly(run);
      expect(playUserTieInstantly(run)).toEqual(result);
      expect(winnerOf(result)).toBeTruthy();
      if (result.extraTime) extra += 1;
      if (result.extraTime?.penalties) pens += 1;
      const next = finishUserTie(run, result);
      expect(next.status).toBe(winnerOf(result) === USER_CLUB_ID ? 'playing' : 'eliminated');
    }
    expect(extra).toBeGreaterThan(0);
    expect(pens).toBeGreaterThan(0);
  });

  it('can be ended at once from any stage', () => {
    noDice();
    const { tie, steps } = playEverything(newRun('live2'));
    for (const step of steps) {
      const result = finishLiveMatch(tie, step);
      expect(winnerOf(result), step.halftime.phase).toBeTruthy();
      expect(finishLiveMatch(tie, step)).toEqual(result);
      expect([result.competition, result.competitionLabel, result.neutralVenue]).toEqual(['cup', tie.label, true]);
    }
  });
});

describe('v14.0 what a tournament match is', () => {
  /** the run with the user's place in the later stages reached by winning */
  function reach(stage: 'r16' | 'qf' | 'sf' | 'final') {
    let run = newRun('stages');
    while (run.stage !== stage) {
      const opp = getUserTie(run)!.opponent.club.id;
      const win = { homeTeamId: USER_CLUB_ID, awayTeamId: opp, homeGoals: 2, awayGoals: 0, events: [] };
      run = finishUserTie(run, win as unknown as MatchResult);
    }
    return run;
  }

  it('is a neutral cup tie whose label says 결승 only in the final', () => {
    const labels = (['r16', 'qf', 'sf', 'final'] as const).map((stage) => {
      const run = reach(stage);
      const tie = buildKnockoutTie(run)!;
      const { club, context } = buildUserSide(tie, run.squad, run.squad.defaultTactic);
      expect(club).toMatchObject({ id: USER_CLUB_ID, isUser: true, name: '테스트 FC', primaryColor: '#123456' });
      expect(context).toMatchObject({ competition: 'cup', neutralVenue: true, isBigKnockout: stage === 'sf' || stage === 'final' });
      expect(tie.seed).toBe(userMatchSeed(run, stage));
      const { halftime } = startLiveMatch(run)!;
      expect(halftime).toMatchObject({
        fixtureId: tie.seed,
        resultSeed: tie.seed,
        neutralVenue: true,
        competition: 'cup',
        competitionLabel: tie.label,
        isKnockoutDecider: true,
        homeTeamId: USER_CLUB_ID,
        isUserHome: true,
        phase: 'first_half',
      });
      return tie.label;
    });
    expect(labels.map((l) => l.split(' ').at(-1))).toEqual(['16강', '8강', '4강', '결승']);
    expect(labels.filter((l) => l.includes('결승'))).toHaveLength(1);
    expect(labels.join()).not.toMatch(/준결승|챔피언스리그|UCL/);
  });

  it('ranks the opponent by strength inside the draw and gives the club its own manager', () => {
    const run = newRun('rank');
    const others = run.slots.filter((id) => id !== USER_CLUB_ID);
    const ranks = others.map((id) => opponentStrengthRank(run, id));
    expect([...ranks].sort((a, b) => a - b)).toEqual(Array.from({ length: 15 }, (_, i) => i + 1));
    const best = others.reduce((a, b) => (resolveTourneyTeam(b)!.strength > resolveTourneyTeam(a)!.strength ? b : a));
    expect(opponentStrengthRank(run, best)).toBe(1);
    const tie = buildKnockoutTie(run)!;
    expect(tie.opponentRank).toBe(opponentStrengthRank(run, getUserTie(run)!.opponent.id));
    expect(tie.opponent.club.manager).toEqual(tie.manager);
    expect(tie.opponent.starters).toHaveLength(11);
  });

  it('keeps a man who is in both teams apart', () => {
    const plain = newRun('mirror');
    const opponent = getUserTie(plain)!.opponent;
    const squad = squadOf(opponent.id);
    const run: TourneyRun = { ...plain, squad };
    const tie = buildKnockoutTie(run)!;
    const mine = new Set([...squad.starters, ...squad.bench].map((p) => p.id));
    const theirs = [...tie.opponent.starters, ...tie.opponent.bench];
    expect(theirs.some((p) => mine.has(p.id))).toBe(false);
    tie.opponent.starters.forEach((p, i) => {
      const original = opponent.starters[i];
      expect(p.id).toBe(`${original.id}${MIRROR_MARK}`);
      expect({ ...p, id: original.id, attrs: null }).toEqual({ ...original, attrs: null });
      expect(getPlayerAttributes(p)).toEqual(getPlayerAttributes(original));
    });
    // the shared data is not touched, the copy is made once, and a line-up edit does not make a new one
    expect(opponent.starters[0].id).not.toContain(MIRROR_MARK);
    const swapped = swapPlaces(squad, { area: 'starter', index: 3 }, { area: 'bench', index: 1 })!;
    expect(buildKnockoutTie({ ...run, squad: { ...squad, ...swapped } })!.opponent).toBe(tie.opponent);
    // every record of the match names a man of the side it belongs to
    const { result } = playEverything(run);
    const ids = new Set(theirs.map((p) => p.id));
    for (const e of result.events) {
      if (e.type !== 'goal' || !e.scorerId || e.isOwnGoal) continue;
      expect(e.teamId === USER_CLUB_ID ? mine.has(e.scorerId) : ids.has(e.scorerId)).toBe(true);
    }
    // nobody in common: the very same roster
    const other = resolveTourneyTeam(opponent.id)!;
    const apart = buildKnockoutTie(plain)!.opponent;
    if (!plain.squad.starters.some((p) => other.starters.some((o) => o.id === p.id))) {
      expect(apart.starters).toEqual(other.starters);
    }
  });
});

describe('v14.0 leaving a tournament match and coming back', () => {
  it('goes on from every kept stage to the same end, and never plays a finished period again', () => {
    noDice();
    const run = newRun('back1');
    const { tie, steps, saved } = playEverything(run);
    for (const step of steps) expect(reload(run, step)).toEqual(JSON.parse(JSON.stringify(step)));

    const [atBreak, atNinety, atEtBreak, atPens] = saved;
    expect(saved.map((s) => s.halftime.phase)).toEqual(['halftime', 'extra_time_break', 'extra_time_ht', 'penalties']);
    expect([atBreak.halftime.homeGoals, atBreak.halftime.awayGoals]).toEqual([1, 0]);
    expect(atBreak.halftime.staminaSnapshotMinute).toBe(45);
    expect(atNinety.halftime.staminaSnapshotMinute).toBe(90);
    expect(atEtBreak.halftime.staminaSnapshotMinute).toBe(105);
    // the save written at the whistle and the screen that follows it are the same state
    expect(atBreak).toEqual(steps.find((s) => s.halftime.phase === 'halftime'));
    expect(atPens).toEqual(steps.at(-1));

    // the second half starts from the reloaded break exactly as it would have without the reload
    const straight = startSecondHalf(tie, atBreak, 'counter');
    expect(startSecondHalf(tie, reload(run, atBreak), 'counter')).toEqual(straight);
    // a reload in the middle of it: the first half stands, the half is the same one again
    const back = reload(run, straight);
    expect(back.halftime.phase).toBe('second_half');
    expect([back.halftime.homeGoals, back.halftime.awayGoals]).toEqual([1, 0]);
    const goals = back.halftime.fullMatchResult!.events.filter((e) => e.type === 'goal' && isInLivePeriod(e, 1));
    expect(goals.map((e) => e.minute)).toEqual([31]);
    expect(finishLiveMatch(tie, back)).toEqual(finishLiveMatch(tie, straight));
    expect(startExtraTime(tie, reload(run, atNinety), 'counter')).toEqual(startExtraTime(tie, atNinety, 'counter'));
    expect(finishLiveMatch(tie, reload(run, atPens))).toEqual(finishLiveMatch(tie, atPens));
  });

  it('keeps a decided match as decided', () => {
    const run = newRun('back2');
    const tie = buildKnockoutTie(run)!;
    let live = startSecondHalf(tie, enterHalftime(tie, startLiveMatch(run)!), run.squad.defaultTactic);
    expect(isDecided(live)).toBe(false);
    const goals: [number, boolean][] = [50, 60, 70, 80, 82, 84].map((m) => [m, true]);
    const outcome = pitchPeriod(live, 2, goals);
    live = applyPitchPeriod(tie, live, outcome);
    const kept = savePlayedPeriod(tie, live, outcome)!;
    expect(live.halftime.resumeFromMinute).toBeUndefined();
    expect(isDecided(kept)).toBe(true);
    expect(isDecided(reload(run, kept))).toBe(true);
    expect(finishLiveMatch(tie, reload(run, kept))).toEqual(finishLiveMatch(tie, live));
    // only the end of a period is kept
    expect(savePlayedPeriod(tie, live, { ...outcome, upToMinute: 71 })).toBeNull();
  });

  it('a man taken off in the dressing room stays off when the rest is skipped', () => {
    for (let i = 0; i < 80; i += 1) {
      const run = newRun(`stay-off${i}`);
      const tie = buildKnockoutTie(run)!;
      let live = enterHalftime(tie, startLiveMatch(run)!);
      // one or two changes: the engine makes its own up to three
      for (let k = 0; k < 1 + (i % 2); k += 1) {
        live = swapPlacesLive(live, { area: 'starter', index: 10 - k }, { area: 'bench', index: k });
      }
      const result = finishLiveMatch(tie, live);
      const off = new Set(live.halftime.liveSubs!.map((r) => r.outPlayerName));
      const cameOn = result.events.flatMap((e) => (e.type === 'sub' && e.isUserTeam && e.subInName ? [e.subInName] : []));
      expect(cameOn.filter((name) => off.has(name))).toEqual([]);
      const rated = new Set(result.playerRatings.map((r) => r.playerId));
      for (const r of live.halftime.liveSubs!) expect(rated, r.inPlayerName).toContain(r.inPlayerId);
    }
  });

  it('counts the changes of the match and leaves the kick-off line-up alone', () => {
    const run = newRun('subs1');
    const tie = buildKnockoutTie(run)!;
    const first = startLiveMatch(run)!;
    // no change before the break
    expect(swapPlacesLive(first, { area: 'starter', index: 9 }, { area: 'bench', index: 0 })).toBe(first);
    let live = enterHalftime(tie, first);
    for (let i = 0; i < 5; i += 1) {
      live = swapPlacesLive(live, { area: 'starter', index: 10 - i }, { area: 'bench', index: i });
    }
    expect(live.halftime.halftimeSubsMade).toBe(5);
    expect(live.halftime.liveSubs).toHaveLength(5);
    // the sixth waits for extra time, a man taken off does not come back, two starters may change places
    expect(swapPlacesLive(live, { area: 'starter', index: 2 }, { area: 'bench', index: 0 })).toBe(live);
    const moved = swapPlacesLive(live, { area: 'starter', index: 2 }, { area: 'starter', index: 3 });
    expect(moved.halftime).toBe(live.halftime);
    const second = startSecondHalf(tie, live, run.squad.defaultTactic);
    const over = { minute: 60, subs: [{ outPlayerId: second.starters[1].id, inPlayerId: second.bench[1].id }] };
    expect(applyLiveSub(tie, second, over)).toBe(second);
    const onlyMoved = applyLiveSub(tie, second, {
      minute: 60,
      subs: [],
      nextStarters: [...second.starters.slice(0, 2), second.starters[3], second.starters[2], ...second.starters.slice(4)],
      nextBench: second.bench,
    });
    expect(onlyMoved.starters[2]).toBe(second.starters[3]);
    expect(onlyMoved.halftime.halftimeSubsMade).toBe(5);
    expect(second.kickoff).toEqual({ formation: run.squad.formation, starters: run.squad.starters, bench: run.squad.bench });
    const result = finishLiveMatch(tie, second);
    expect(finishUserTie(run, result).squad).toBe(run.squad);
  });

  it('never leaves a hole in the line-up', () => {
    const run = newRun('line1');
    const tie: KnockoutTie = buildKnockoutTie(run)!;
    const { squad } = run;
    expect(swapPlaces(squad, { area: 'starter', index: 4 }, { area: 'bench', index: 11 })).toBeNull();
    expect(swapPlaces(squad, { area: 'starter', index: 4 }, { area: 'starter', index: 4 })).toBeNull();
    expect(changeShape(tie, squad, squad.formation)).toBeNull();
    for (const line of [
      changeShape(tie, squad, squad.formation === '4-3-3' ? '3-5-2' : '4-3-3')!,
      pickBestLineup(tie, squad, 'gegenpressing')!,
      rearrangeStarters(tie, squad, 'gegenpressing')!,
      swapPlaces(squad, { area: 'starter', index: 4 }, { area: 'bench', index: 2 })!,
    ]) {
      expect(line.starters).toHaveLength(11);
      const ids = [...line.starters, ...line.bench].map((p) => p.id).sort();
      expect(ids).toEqual([...squad.starters, ...squad.bench].map((p) => p.id).sort());
    }
  });
});

/** the user's next match, against this team */
function runAgainst(opponentId: string, seed: string): TourneyRun {
  const run = newRun(seed);
  const slots = [...run.slots];
  const place = slots.indexOf(USER_CLUB_ID) ^ 1;
  const there = slots.indexOf(opponentId);
  if (there >= 0) slots[there] = slots[place];
  slots[place] = opponentId;
  return { ...run, slots };
}

/** level after ninety minutes: the opponent as the break left him */
function toNinety(run: TourneyRun) {
  const tie = buildKnockoutTie(run)!;
  let live = startLiveMatch(run)!;
  live = enterHalftime(tie, applyPitchPeriod(tie, live, pitchPeriod(live, 1, [])));
  live = startSecondHalf(tie, live, live.tactic);
  live = applyPitchPeriod(tie, live, pitchPeriod(live, 2, []));
  return { tie, live, change: live.halftime.fullMatchResult!.aiHalftimeAdjustment };
}

describe('v14.0 the opponent on the pitch', () => {
  const numbers = (sheet: object): [string, number][] =>
    Object.entries(sheet).flatMap(([k, v]) => (typeof v === 'number' ? [[k, v] as [string, number]] : numbers(v as object)));

  it('carries the correction in every attribute, and shows the same man', () => {
    for (const [id, minus] of [
      ['hist-1415-barca', HISTORICAL_CORRECTION],
      ['era-70s-xi', ERA_CORRECTION],
      ['lal-rma', 0],
    ] as const) {
      const run = runAgainst(id, 'pitch');
      const tie = buildKnockoutTie(run)!;
      const live = startLiveMatch(run)!;
      const theirs = tie.opponent.starters;
      const before = JSON.stringify(theirs);
      const onPitch = pitchOpponentEleven(tie, live);
      expect(onPitch, id).toHaveLength(11);
      onPitch.forEach((p, i) => {
        expect({ ...p, attrs: null }).toEqual({ ...theirs[i], attrs: null });
        const full = new Map(numbers(getPlayerAttributes(theirs[i])));
        const low = numbers(getPlayerAttributes(p));
        expect(low.map(([k]) => k).sort()).toEqual([...full.keys()].sort());
        for (const [k, v] of low) expect(v, `${id} ${p.name} ${k}`).toBe(Math.max(40, full.get(k)! - minus));
        if (minus === 0) expect(p).toBe(theirs[i]);
      });
      expect(numbers(getPlayerAttributes(onPitch.find((p) => p.position === 'GK')!)).length).toBeGreaterThan(9);
      // the same men again in the next render, or the pitch would set its teams up again
      pitchOpponentEleven(tie, { ...live }).forEach((p, i) => expect(p).toBe(onPitch[i]));
      const chemistry = (xi: typeof theirs) => calculateChemistry(tie.opponent.club.formation, xi, tie.opponent.club.defaultTactic, tie.manager.traitId);
      expect(chemistry(onPitch)).toEqual(chemistry(theirs));
      expect(JSON.stringify(theirs)).toBe(before);
    }
  });

  it('has its own zone ratings, whichever of the two line-ups was rated first', () => {
    const run = runAgainst('hist-1415-barca', 'zones');
    const tie = buildKnockoutTie(run)!;
    const low = pitchOpponentEleven(tie, startLiveMatch(run)!);
    const rate = (starters: typeof low) =>
      evaluateTeamTacticalProfile({ starters, formation: tie.opponent.club.formation, tactic: 'balanced', managerTraitId: null });
    clearTacticalProfileCache();
    const alone = [rate(tie.opponent.starters)];
    clearTacticalProfileCache();
    alone.push(rate(low));
    expect(rate(tie.opponent.starters)).toEqual(alone[0]);
    expect(rate(low)).toEqual(alone[1]);
    expect(alone[0]).not.toEqual(alone[1]);
    clearTacticalProfileCache();
  });

  it('is what the live screen gets, his half-time changes included', () => {
    const runs = Array.from({ length: 20 }, (_, i) => runAgainst('hist-0809-barca', `men${i}`));
    const run = runs.find((r) => (toNinety(r).change?.subsMade.length ?? 0) > 0)!;
    const { tie, live, change } = toNinety(run);
    const kickoff = startLiveMatch(run)!;
    const seen = (state: TourneyLiveSave) => {
      let override: LiveMatchBroadcastOverride | null = null;
      const Probe = () => {
        override = useKnockoutLiveMatch({ run: { ...run, live: state }, onChange: () => {}, onFinish: () => {} }).override;
        return null;
      };
      renderToStaticMarkup(createElement(Probe));
      return override! as LiveMatchBroadcastOverride;
    };
    expect(seen(kickoff).awayStartersOverride).toEqual(pitchOpponentEleven(tie, kickoff));
    expect(seen(kickoff).awayStartersOverride!.map((p) => p!.id)).toEqual(tie.opponent.starters.map((p) => p.id));
    expect(seen(live).awayStartersOverride!.map((p) => p!.id)).toEqual(change!.updatedStarters!.map((p) => p.id));
    expect(seen(live).awayStartersOverride).toEqual(pitchOpponentEleven(tie, live));
    // everything else on the screen reads the men as the tactics room shows them
    expect(seen(kickoff).opponentRoster).toEqual([...tie.opponent.starters, ...tie.opponent.bench]);
    expect(seen(live).opponentRoster).toEqual([...change!.updatedStarters!.slice(0, 11), ...tie.opponent.bench]);
  });

  it('every man who takes a penalty for him is known to the screen', () => {
    let shootOuts = 0;
    for (const run of Array.from({ length: 60 }, (_, i) => newRun(`takers${i}`))) {
      const { tie, live } = toNinety(run);
      const result = finishLiveMatch(tie, live);
      const pens = result.extraTime?.penalties;
      if (!pens) continue;
      shootOuts += 1;
      const known = new Set(opponentRosterNow(tie, live).map((p) => p.name));
      for (const kick of pens.kicks) if (kick.teamId !== USER_CLUB_ID) expect(known, kick.kickerName).toContain(kick.kickerName);
    }
    expect(shootOuts).toBeGreaterThan(3);
  });
});

describe('v14.0 a tournament match after the opponent changed at half-time', () => {
  const matches = Array.from({ length: 24 }, (_, i) => toNinety(newRun(`change${i}`))).filter(
    ({ change }) => change?.changedFormation || change?.changedTactic,
  );
  const handed = (name: 'resimulateRemainingSecondHalf' | 'resimulateRemainingExtraTime' | 'simulateExtraTimeFirstHalf' | 'simulateExtraTimeSecondHalfAndPenalties' | 'simulateExtraTimeAndPenalties') => {
    const { awayClub, awayRoster } = vi.mocked(matchEngine[name]).mock.lastCall![0];
    return { shape: [awayClub.formation, awayClub.defaultTactic], men: awayRoster.map((p) => p.id) };
  };

  it('keeps his shape, his plan and his eleven to the end', () => {
    expect(matches.length).toBeGreaterThan(5);
    expect(matches.some(({ change }) => change!.changedFormation)).toBe(true);
    expect(matches.some(({ change }) => change!.subsMade.length > 0)).toBe(true);
    for (const { tie, live, change } of matches) {
      const shape = [change!.newFormation, change!.newTactic];
      const men = change!.updatedStarters!.map((p) => p.id);
      const shown = (l: TourneyLiveSave) => [l.halftime.fullMatchResult!.awayFormation, l.halftime.fullMatchResult!.awayTactic];
      expect(shown(live)).toEqual(shape);

      // the rest of the second half: his first-half starters stay in the list, only the plan moves on
      const kickoffMen = tie.opponent.starters.map((p) => p.id);
      const on = live.bench.find((p) => p.position !== 'GK')!;
      applyLiveSub(tie, live, { minute: 70, subs: [{ outPlayerId: live.starters[8].id, inPlayerId: on.id }] });
      expect(handed('resimulateRemainingSecondHalf')).toEqual({ shape, men: kickoffMen });
      applyTouchlineOrder(tie, live, { minute: 75, directives: orders('all_out') });
      expect(handed('resimulateRemainingSecondHalf')).toEqual({ shape, men: kickoffMen });

      const atBreak = enterExtraTimeBreak(tie, live);
      finishLiveMatch(tie, atBreak);
      expect(handed('simulateExtraTimeAndPenalties')).toEqual({ shape, men });
      let et = startExtraTime(tie, atBreak, 'counter');
      expect(handed('simulateExtraTimeFirstHalf')).toEqual({ shape, men });
      expect(shown(et)).toEqual(shape);
      et = applyTouchlineOrder(tie, et, { minute: 97, directives: orders('park') });
      expect(handed('resimulateRemainingExtraTime')).toEqual({ shape, men });
      et = enterEtHalftime(tie, applyPitchPeriod(tie, et, pitchPeriod(et, 3, [])));
      const ended = finishLiveMatch(tie, et);
      expect(handed('simulateExtraTimeSecondHalfAndPenalties')).toEqual({ shape, men });
      expect([ended.awayFormation, ended.awayTactic]).toEqual(shape);
      et = startEtSecondHalf(tie, et, 'counter');
      expect(handed('simulateExtraTimeSecondHalfAndPenalties')).toEqual({ shape, men });
      expect(shown(et)).toEqual(shape);
    }
  });
});

describe('v14.0 the record of extra time', () => {
  const subsOf = (r: MatchResult, name: string) =>
    getAllMatchEvents(r).filter((e) => e.type === 'sub' && e.teamId === USER_CLUB_ID && e.subInName === name);
  /** every row of the ratings holds the goals the record gives the man, and nobody who scored is missing */
  const expectCredited = (r: MatchResult) => {
    const goals = getAllMatchEvents(r).filter((e) => e.type === 'goal' && !e.isOwnGoal && e.scorerId);
    for (const row of r.playerRatings) {
      const scored = goals.filter((e) => e.scorerId === row.playerId && e.teamId === row.teamId).length;
      expect(row.goals, row.playerName).toBe(scored);
    }
    for (const e of goals) expect(r.playerRatings.some((row) => row.playerId === e.scorerId), e.scorerName).toBe(true);
  };

  it('tells of the changes made before it and between its halves, once each', () => {
    for (let i = 0; i < 12; i += 1) {
      const run = newRun(`breaks${i}`);
      const { tie, live: ninety } = toNinety(run);
      // a change in added time of the second half is on the record already
      const [late, first, second] = ninety.bench.filter((p) => p.position !== 'GK');
      const swapIn = (l: TourneyLiveSave, index: number, id: string) =>
        swapPlacesLive(l, { area: 'starter', index }, { area: 'bench', index: l.bench.findIndex((p) => p.id === id) });
      let live = applyLiveSub(tie, ninety, { minute: 90, subs: [{ outPlayerId: ninety.starters[7].id, inPlayerId: late.id }] });
      live = enterExtraTimeBreak(tie, live);
      const off = live.starters[9];
      live = swapIn(live, 9, first.id);

      const atOnce = finishLiveMatch(tie, live);
      expect(subsOf(atOnce, first.name).map((e) => e.minute)).toEqual([91]);
      expect(atOnce.playerRatings.some((r) => r.playerId === first.id)).toBe(true);
      expectCredited(atOnce);

      live = startExtraTime(tie, live, live.tactic);
      live = enterEtHalftime(tie, applyPitchPeriod(tie, live, pitchPeriod(live, 3, [])));
      live = swapIn(live, 8, second.id);
      const fromBreak = finishLiveMatch(tie, live);
      live = startEtSecondHalf(tie, live, live.tactic);
      live = applyPitchPeriod(tie, live, pitchPeriod(live, 4, []));
      for (const result of [fromBreak, finishLiveMatch(tie, live)]) {
        const lines = [late, first, second].flatMap((p) => subsOf(result, p.name));
        expect(lines.map((e) => e.minute)).toEqual([90, 91, 106]);
        expect(lines[1]).toMatchObject({ subOutName: off.name, isUserTeam: true, half: 2 });
        // v15.6 worded from the line bank, naming both men
        expect(lines[1].description).toContain(off.name);
        expect(lines[1].description).toContain(first.name);
        expect(result.playerRatings.find((r) => r.playerId === off.id)!.minutesPlayed).toBe(91);
        const minutes = result.events.map((e) => e.minute);
        expect(minutes).toEqual([...minutes].sort((a, b) => a - b));
        expectCredited(result);
      }
    }
  });

  it('rates a man who came on before it and went off at its break, and nobody who never played', () => {
    for (let i = 0; i < 12; i += 1) {
      const { tie, live: ninety } = toNinety(newRun(`in-and-out${i}`));
      const [never, first, second] = ninety.bench.filter((p) => p.position !== 'GK');
      const swapIn = (l: TourneyLiveSave, id: string) =>
        swapPlacesLive(l, { area: 'starter', index: 9 }, { area: 'bench', index: l.bench.findIndex((p) => p.id === id) });
      // changed twice in the same break: the one in between has not played a minute
      let live = swapIn(swapIn(enterExtraTimeBreak(tie, ninety), never.id), first.id);
      expect(live.starters[9].id).toBe(first.id);
      live = startExtraTime(tie, live, live.tactic);
      live = swapIn(enterEtHalftime(tie, applyPitchPeriod(tie, live, pitchPeriod(live, 3, []))), second.id);
      const second2 = startEtSecondHalf(tie, live, live.tactic);
      const played = applyPitchPeriod(tie, second2, pitchPeriod(second2, 4, []));
      for (const result of [finishLiveMatch(tie, live), finishLiveMatch(tie, played)]) {
        const rows = (id: string) => result.playerRatings.filter((r) => r.playerId === id);
        expect(rows(first.id).map((r) => [r.minutesPlayed, r.isSub])).toEqual([[15, true]]);
        expect(rows(second.id)).toHaveLength(1);
        expect(rows(never.id)).toHaveLength(0);
        expectCredited(result);
      }
    }
  });

  it('credits a goal of its first half once, however the match is ended', () => {
    for (let i = 0; i < 12; i += 1) {
      const { tie, live: ninety } = toNinety(newRun(`credit${i}`));
      let live = startExtraTime(tie, enterExtraTimeBreak(tie, ninety), ninety.tactic);
      live = enterEtHalftime(tie, applyPitchPeriod(tie, live, pitchPeriod(live, 3, [[97, true]])));
      const scorer = live.starters[10].id;
      const ratingOf = (r: MatchResult) => r.playerRatings.find((row) => row.playerId === scorer)!;
      const at90 = ratingOf(ninety.halftime.fullMatchResult!).rating;
      const second = startEtSecondHalf(tie, live, live.tactic);
      const played = applyPitchPeriod(tie, second, pitchPeriod(second, 4, []));
      for (const result of [finishLiveMatch(tie, live), finishLiveMatch(tie, played)]) {
        expectCredited(result);
        const goals = ratingOf(result).goals;
        expect(goals).toBeGreaterThan(0);
        // one goal is worth about one point, with the result on top
        if (goals > 1) continue;
        expect(ratingOf(result).rating - at90, `credit${i}`).toBeGreaterThan(0.4);
        expect(ratingOf(result).rating - at90, `credit${i}`).toBeLessThan(1.9);
      }
    }
  });
});
