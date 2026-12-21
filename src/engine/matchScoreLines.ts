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
 * v12.87 the 105' line ("연장 전반 종료 (A 1 - 1 B). ...") rewritten with the goals the list holds up to
 * 105' once the pitch decided the extra-time first half. The 120' line is written by the settlement
 * (it names the winner). Returns the same array when nothing changed.
 */
export function restampExtraTimeHalftimeLine(
  events: readonly MatchEvent[],
  homeTeamId: string,
  awayTeamId: string,
): MatchEvent[] {
  let changed = false;
  const out = events.map((ev) => {
    if (ev.type !== 'halftime' || ev.minute !== 105 || !SCORE_IN_LINE.test(ev.description)) return ev;
    const g = goalsUpTo(events, homeTeamId, awayTeamId, 105);
    const description = ev.description.replace(SCORE_IN_LINE, `${g.home} - ${g.away}`);
    if (description === ev.description) return ev;
    changed = true;
    return { ...ev, description };
  });
  return changed ? out : (events as MatchEvent[]);
}

/** v12.87 a half's closing line, extra time's included (105' / 120') */
function isClosingLine(ev: Pick<MatchEvent, 'type'>): boolean {
  return ev.type === 'halftime' || ev.type === 'fulltime';
}

/**
 * Minute order with each half's closing line last in its minute (a goal in added time is listed before
 * the whistle; v12.87 extra time's too), everything else in the order it came.
 */
/**
 * v12.87 while a shoot-out is still being revealed kick by kick, the 120' line must not give its score
 * away: "운명의 승부차기(3-4)로 돌입합니다!" reads "운명의 승부차기로 돌입합니다!" until the last kick.
 */
export function hideShootoutScore<T extends Pick<MatchEvent, 'type' | 'minute' | 'description'>>(events: readonly T[]): T[] {
  return events.map((ev) =>
    ev.type === 'fulltime' && ev.minute >= 120 && SHOOTOUT_SCORE_RE.test(ev.description)
      ? { ...ev, description: ev.description.replace(SHOOTOUT_SCORE_RE, '승부차기') }
      : ev,
  );
}
const SHOOTOUT_SCORE_RE = /승부차기\(\d+-\d+\)/;

export function sortRecordEvents<T extends Pick<MatchEvent, 'type' | 'minute'>>(events: readonly T[]): T[] {
  return events
    .map((ev, i) => ({ ev, i }))
    .sort(
      (a, b) =>
        a.ev.minute - b.ev.minute ||
        Number(isClosingLine(a.ev)) - Number(isClosingLine(b.ev)) ||
        a.i - b.i,
    )
    .map(({ ev }) => ev);
}
