import { describe, expect, it } from 'vitest';
import {
  applyTouchlineOrder,
  buildKnockoutTie,
  enterEtHalftime,
  enterExtraTimeBreak,
  enterHalftime,
  finishLiveMatch,
  applyPitchPeriod,
  startEtSecondHalf,
  startExtraTime,
  startLiveMatch,
  startSecondHalf,
} from '../components/tourney/knockoutMatch';
import { buildAiClubRoster, LEAGUES } from '../engine/dataLoader';
import { applyLiveExtraTimeHalf, livePeriodMetricsOf } from '../engine/liveResolveMerge';
import type { LiveHalfOutcome } from '../engine/liveResolveMerge';
import {
  simulateExtraTimeFirstHalf,
  simulateExtraTimeSecondHalfAndPenalties,
  simulateMatch,
} from '../engine/matchEngine';
import { reconcileMatchCreditRatings } from '../engine/matchEventList';
import { createMatchRng } from '../engine/matchSeed';
import { createTourneyRun, createTourneySetup, resolveTourneyTeam } from '../engine/mixedTournamentEngine';
import { DEFAULT_MANAGER_AVATAR } from '../types/game';
import type { Fixture, MatchEvent, MatchResult } from '../types/league';
import type { TourneyLiveSave, TourneySquad } from '../types/mixedTournament';
import type { Player } from '../types/player';

/** v14.2 a watched extra time moves a rating by what happened in it, and by nothing else. */

const goal = (minute: number, teamId: string, by: Player, from?: Player): MatchEvent =>
  ({
    minute,
    type: 'goal',
    teamId,
    scorerId: by.id,
    scorerName: by.name,
    ...(from ? { assistId: from.id, assistName: from.name } : {}),
    description: '골',
  }) as MatchEvent;

const rowOf = (r: MatchResult, teamId: string, id: string) =>
  r.playerRatings!.find((x) => x.teamId === teamId && x.playerId === id)!;

/** The matches that were level after 90 minutes. */
const levelMatches = (count: number) => {
  const { id: leagueId, clubs } = LEAGUES[0];
  const found = [];
  for (let i = 1; found.length < count; i += 1) {
    const home = clubs[i % clubs.length];
    const away = clubs[(i * 7 + 3) % clubs.length];
    if (home.id === away.id) continue;
    const homeRoster = buildAiClubRoster(home, leagueId).slice(0, 11);
    const awayRoster = buildAiClubRoster(away, leagueId, new Set(homeRoster.map((p) => p.id))).slice(0, 11);
    const fixture = { id: `et${i}`, round: 1, homeTeamId: home.id, awayTeamId: away.id, played: false } as Fixture;
    const base = simulateMatch(fixture, home, away, homeRoster, awayRoster, undefined, createMatchRng(`et-${i}`));
    if (base.homeGoals === base.awayGoals) found.push({ i, home, away, homeRoster, awayRoster, base });
  }
  return found;
};

/** Both halves as the pitch played them, written over what the engine had planned. */
const watchExtraTime = (
  { i, home, away, homeRoster, awayRoster, base }: ReturnType<typeof levelMatches>[number],
  first: MatchEvent[],
  second: MatchEvent[],
): MatchResult => {
  const rng = createMatchRng(`et-${i}-extra`);
  const sides = { homeClub: home, awayClub: away, homeRoster, awayRoster, rng };
  const at90 = livePeriodMetricsOf(base);
  const planned1 = simulateExtraTimeFirstHalf({ baseResult: base, ...sides });
  const at105Result = applyLiveExtraTimeHalf(
    planned1,
    { half: 3, upToMinute: 105, events: first, metrics: at90 } as LiveHalfOutcome,
    at90,
  );
  const at105 = livePeriodMetricsOf(at105Result);
  const planned2 = simulateExtraTimeSecondHalfAndPenalties({ et1Result: at105Result, ...sides });
  const at120 = applyLiveExtraTimeHalf(
    planned2,
    { half: 4, upToMinute: 120, events: second, metrics: at105 } as LiveHalfOutcome,
    at105,
    at105Result,
  );
  return reconcileMatchCreditRatings(at120, () => undefined);
};

describe('v14.2 ratings after an extra time that was watched', () => {
  const matches = levelMatches(40);

  it('nothing happened: everybody ends it with the rating he had after 90 minutes', () => {
    for (const match of matches) {
      const end = watchExtraTime(match, [], []);
      for (const before of match.base.playerRatings!) {
        const after = rowOf(end, before.teamId, before.playerId);
        expect(after.rating, `${match.i} ${before.playerName}`).toBeCloseTo(before.rating, 5);
        expect([after.goals, after.assists]).toEqual([before.goals, before.assists]);
      }
      expect(end.momPlayerId).toBe(match.base.momPlayerId);
    }
  });

  it('a goal counts once, in either half, for the scorer and for the man who set it up', () => {
    let seen = 0;
    for (const match of matches) {
      const scorer = match.homeRoster[9];
      const maker = match.homeRoster[7];
      const before = rowOf(match.base, match.home.id, scorer.id);
      const makerBefore = rowOf(match.base, match.home.id, maker.id);
      // no man near the ceiling, where a goal cannot show
      if (!before || !makerBefore || before.rating > 7.4 || makerBefore.rating > 7.4) continue;
      seen += 1;
      for (const [first, second] of [
        [[goal(98, match.home.id, scorer, maker)], []],
        [[], [goal(112, match.home.id, scorer, maker)]],
      ]) {
        const end = watchExtraTime(match, first, second);
        const after = rowOf(end, match.home.id, scorer.id);
        const makerAfter = rowOf(end, match.home.id, maker.id);
        expect(after.goals).toBe(before.goals + 1);
        expect(makerAfter.assists).toBe(makerBefore.assists + 1);
        expect(after.rating - before.rating).toBeGreaterThan(1);
        expect(after.rating - before.rating).toBeLessThan(1.3);
        expect(makerAfter.rating - makerBefore.rating).toBeGreaterThan(0.6);
        expect(makerAfter.rating - makerBefore.rating).toBeLessThan(0.9);
      }
    }
    expect(seen).toBeGreaterThan(5);
  });

  it('the same in the tournament, with an order given in each half', () => {
    const team = resolveTourneyTeam('hist-1314-juventus')!;
    const squad = {
      source: 'draft',
      sourceLabel: '새로 뽑은 팀',
      userClub: { name: '테스트 FC', shortName: 'TST', primaryColor: '#123456', secondaryColor: '#ffffff', pattern: 'solid' },
      manager: { name: '김감독', avatar: DEFAULT_MANAGER_AVATAR, traitId: 'tiki_taka', rerollsRemaining: 0, hasSpun: true },
      formation: team.club.formation,
      defaultTactic: 'possession',
      starters: team.starters,
      bench: team.bench.slice(0, 5),
    } as TourneySquad;
    const quiet = (live: TourneyLiveSave, half: 3 | 4) =>
      ({
        half,
        upToMinute: half === 3 ? 105 : 120,
        events: [],
        metrics: livePeriodMetricsOf(live.halftime.fullMatchResult!),
      }) as unknown as LiveHalfOutcome;
    for (let i = 0; i < 12; i += 1) {
      const run = createTourneyRun({
        setup: createTourneySetup({ themeId: 'century_mix', seed: `quiet-${i}` }, '2026-12-24', false),
        squad,
        runId: `q${i}`,
        attempt: 1,
      });
      const tie = buildKnockoutTie(run)!;
      const second = startSecondHalf(tie, enterHalftime(tie, startLiveMatch(run)!), 'possession');
      const h = second.halftime;
      // level after 90, without touching a rating
      const at90 = { ...h.fullMatchResult!, homeGoals: 1, awayGoals: 1 } as MatchResult;
      let live = { ...second, halftime: { ...h, fullMatchResult: at90 } } as TourneyLiveSave;
      const order = (minute: number) =>
        applyTouchlineOrder(tie, live, { minute, directives: { tempo: 'all_out', manMark: null } });
      live = startExtraTime(tie, enterExtraTimeBreak(tie, live), 'possession');
      live = order(97);
      live = applyPitchPeriod(tie, live, quiet(live, 3));
      live = startEtSecondHalf(tie, enterEtHalftime(tie, live), 'possession');
      live = order(111);
      live = applyPitchPeriod(tie, live, quiet(live, 4));
      const end = finishLiveMatch(tie, live)!;
      const settled = reconcileMatchCreditRatings(at90, () => undefined);
      for (const before of settled.playerRatings!) {
        const after = rowOf(end, before.teamId, before.playerId);
        expect(after.rating, `${i} ${before.playerName}`).toBeCloseTo(before.rating, 5);
      }
    }
  });
});
