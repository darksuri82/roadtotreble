import { describe, expect, it } from 'vitest';
import { computeClubLeagueStreaks } from '../engine/bigMatchSpotlightEngine';
import { reconstructPreRoundStandings } from '../engine/cupTitleRaceNews';
import type { Fixture, MatchResult, StandingRow } from '../types/league';
import { getFixtureScore } from '../utils/fixtureScore';

function played(round: number, home: string, away: string, hg: number, ag: number): Fixture {
  return {
    id: `f-${round}-${home}-${away}`,
    round,
    homeTeamId: home,
    awayTeamId: away,
    played: true,
    result: { homeTeamId: home, awayTeamId: away, homeGoals: hg, awayGoals: ag } as MatchResult,
  };
}

/** what the save keeps of a played fixture */
function saved(f: Fixture): Fixture {
  const { result, ...rest } = f;
  return { ...rest, score: [result!.homeGoals, result!.awayGoals] };
}

const fixtures: Fixture[] = [
  played(1, 'user', 'a', 2, 0),
  played(2, 'b', 'user', 1, 1),
  played(3, 'user', 'c', 3, 1),
  played(4, 'd', 'user', 0, 1),
  played(5, 'user', 'e', 2, 1),
];

describe('v12.91 a reloaded season keeps the scores of played rounds', () => {
  it('reads the compact score, the full result, and nothing from an old save', () => {
    expect(getFixtureScore(fixtures[0])).toEqual({ homeGoals: 2, awayGoals: 0 });
    expect(getFixtureScore(saved(fixtures[0]))).toEqual({ homeGoals: 2, awayGoals: 0 });
    const { result: _result, ...oldSave } = fixtures[0];
    void _result;
    expect(getFixtureScore(oldSave)).toBeNull();
    expect(getFixtureScore({ ...fixtures[0], played: false })).toBeNull();
  });

  it('win and unbeaten streaks are the same before and after a reload', () => {
    const live = computeClubLeagueStreaks(fixtures, 'user');
    const reloaded = computeClubLeagueStreaks(fixtures.map(saved), 'user');
    expect(live).toEqual({ winStreak: 3, unbeatenStreak: 5 });
    expect(reloaded).toEqual(live);
  });

  it('the table before the round is the same before and after a reload', () => {
    const row = (teamId: string, points: number, gf: number, ga: number): StandingRow => ({
      teamId, teamName: teamId, shortName: teamId, primaryColor: '', secondaryColor: '', isUser: teamId === 'user',
      played: 5, won: 0, drawn: 0, lost: 0, goalsFor: gf, goalsAgainst: ga, goalDifference: gf - ga, points, form: [],
    });
    const table = [row('user', 13, 9, 3), row('e', 9, 7, 5)];
    expect(reconstructPreRoundStandings(table, fixtures.map(saved), 5)).toEqual(
      reconstructPreRoundStandings(table, fixtures, 5),
    );
  });
});
