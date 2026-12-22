import type { Fixture } from '../types/league';

/** Score of a played league fixture, from the full result or from the compact score a save keeps. */
export function getFixtureScore(
  fixture: Pick<Fixture, 'played' | 'result' | 'score'>,
): { homeGoals: number; awayGoals: number } | null {
  if (!fixture.played) return null;
  if (fixture.result) {
    return { homeGoals: fixture.result.homeGoals, awayGoals: fixture.result.awayGoals };
  }
  const score = fixture.score;
  if (!Array.isArray(score) || !Number.isFinite(score[0]) || !Number.isFinite(score[1])) return null;
  return { homeGoals: score[0], awayGoals: score[1] };
}
