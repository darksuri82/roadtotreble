import type { MatchEvent, MatchPlayerRating } from '../types/league';

/** v15.6 what the card at the final whistle says: how it ended, who scored and my best three. */
export type FullTimeWord = '승리' | '무승부' | '패배' | '승부차기 승리' | '승부차기 패배';

export interface FullTimeScorer {
  readonly name: string;
  /** "28', 45+2' (PK)", "71' (결승골)" */
  readonly minutes: string;
  readonly ownGoal: boolean;
}

export function resolveFullTimeWord(myGoals: number, oppGoals: number, penaltyWinnerId: string | null, myTeamId: string): FullTimeWord {
  if (penaltyWinnerId) return penaltyWinnerId === myTeamId ? '승부차기 승리' : '승부차기 패배';
  return myGoals > oppGoals ? '승리' : myGoals < oppGoals ? '패배' : '무승부';
}

const byClock = (a: MatchEvent, b: MatchEvent) => a.minute - b.minute || (a.addedMinute ?? 0) - (b.addedMinute ?? 0);

/** v15.7 the goal that broke the last level score and won the match (none in a draw or when the lead had more in it). */
export function findWinningGoal(events: readonly MatchEvent[]): MatchEvent | null {
  const goals = events.filter((e) => e.type === 'goal').sort(byClock);
  const count = (teamId: string) => goals.filter((g) => g.teamId === teamId).length;
  const sides = [...new Set(goals.map((g) => g.teamId))].sort((a, b) => count(b) - count(a));
  const beaten = sides[1] ? count(sides[1]) : 0;
  if (!sides[0] || count(sides[0]) === beaten) return null;
  const winner = goals[beaten * 2];
  return winner.teamId === sides[0] ? winner : null;
}

/** One side's scorers in the order of their first goal, a man's goals on one line. */
export function listFullTimeScorers(events: readonly MatchEvent[], teamId: string): FullTimeScorer[] {
  const rows = new Map<string, { name: string; ownGoal: boolean; minutes: string[] }>();
  const winning = findWinningGoal(events);
  const goals = events.filter((e) => e.type === 'goal' && e.teamId === teamId).sort(byClock);
  for (const g of goals) {
    const ownGoal = g.isOwnGoal === true;
    const name = (ownGoal ? g.ownGoalPlayerName : g.scorerName) ?? '득점';
    const key = `${ownGoal}:${name}`;
    const row = rows.get(key) ?? { name, ownGoal, minutes: [] };
    const notes = [g.isPenalty && 'PK', g === winning && '결승골'].filter(Boolean);
    row.minutes.push(`${g.minute}${g.addedMinute ? `+${g.addedMinute}` : ''}'${notes.length > 0 ? ` (${notes.join(', ')})` : ''}`);
    rows.set(key, row);
  }
  return [...rows.values()].map((r) => ({ name: r.name, ownGoal: r.ownGoal, minutes: r.minutes.join(', ') }));
}

export function pickTopRated(ratings: readonly MatchPlayerRating[], teamId: string, count = 3): MatchPlayerRating[] {
  return ratings
    .filter((r) => r.teamId === teamId)
    .sort((a, b) => b.rating - a.rating || b.goals - a.goals || b.assists - a.assists)
    .slice(0, count);
}
