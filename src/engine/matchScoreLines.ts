/**
 * v12.83 the record's closing lines ("전반 종료 (A 1 - 0 B)", "경기 종료! 최종 스코어 A 4 - 0 B") are
 * written by the result engine before a live-resolved half replaces its goals with the pitch's. These
 * pure helpers keep those lines in step with the goals the record actually holds, so the scoreboard and
 * the commentary never disagree. Leaf module: types only.
 */
import type { MatchEvent } from '../types/league';

const SCORE_IN_LINE = /(\d+) - (\d+)/;

/** the half's closing line (half time / full time of normal time) */
export function isRegulationScoreLine(ev: Pick<MatchEvent, 'type' | 'minute'>): boolean {
  return (ev.type === 'halftime' || ev.type === 'fulltime') && ev.minute <= 90;
}

function goalsUpTo(
  events: readonly MatchEvent[],
  homeTeamId: string,
  awayTeamId: string,
  minute: number,
): { home: number; away: number } {
  let home = 0;
  let away = 0;
  for (const ev of events) {
    if (ev.type !== 'goal' || ev.minute > minute) continue;
    if (ev.teamId === homeTeamId) home += 1;
    else if (ev.teamId === awayTeamId) away += 1;
  }
  return { home, away };
}

/**
 * Each regulation closing line rewritten with the goals the list holds up to its minute (an own goal
 * counts for the side it was scored for, as on the board). Lines without a score are kept as they are;
 * extra-time lines (they are written from the score extra time started with) are never touched.
 * Returns the same array when nothing changed.
 */
export function restampScoreLines(
  events: readonly MatchEvent[],
  homeTeamId: string,
  awayTeamId: string,
): MatchEvent[] {
  let changed = false;
  const out = events.map((ev) => {
    if (!isRegulationScoreLine(ev) || !SCORE_IN_LINE.test(ev.description)) return ev;
    const g = goalsUpTo(events, homeTeamId, awayTeamId, ev.minute);
    const description = ev.description.replace(SCORE_IN_LINE, `${g.home} - ${g.away}`);
    if (description === ev.description) return ev;
    changed = true;
    return { ...ev, description };
  });
  return changed ? out : (events as MatchEvent[]);
}

/**
 * Minute order with each half's closing line last in its minute (a goal in added time is listed before
 * the whistle), everything else in the order it came.
 */
export function sortRecordEvents<T extends Pick<MatchEvent, 'type' | 'minute'>>(events: readonly T[]): T[] {
  return events
    .map((ev, i) => ({ ev, i }))
    .sort(
      (a, b) =>
        a.ev.minute - b.ev.minute ||
        Number(isRegulationScoreLine(a.ev)) - Number(isRegulationScoreLine(b.ev)) ||
        a.i - b.i,
    )
    .map(({ ev }) => ev);
}
