/**
 * v12.83 the record's closing lines ("전반 종료 (A 1 - 0 B)", "경기 종료! 최종 스코어 A 4 - 0 B") are
 * written by the result engine before a live-resolved half replaces its goals with the pitch's. These
 * pure helpers keep those lines in step with the goals the record actually holds, so the scoreboard and
 * the commentary never disagree. Leaf module: types only.
 */
import type { ExtraTimeInfo, MatchEvent } from '../types/league';
import { josaOf } from '../utils/josa';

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

/**
 * v12.91 the 120' line. A one-off tie names the winner of the match; a second leg names the aggregate and
 * the side that goes through, because the night's score alone can be a draw (or even a defeat) for it.
 * A shoot-out is told as it ended, the winner's kicks first (`hideShootoutScore` keeps it back until then).
 */
export function extraTimeClosingLine(p: {
  homeClub: { id: string; shortName: string };
  awayClub: { id: string; shortName: string };
  homeGoals: number;
  awayGoals: number;
  /** first-leg goals of tonight's home / away side; undefined for a one-off match */
  aggHomeBefore?: number;
  aggAwayBefore?: number;
  winnerTeamId: string;
  penalties?: ExtraTimeInfo['penalties'];
}): string {
  const { homeClub, awayClub, homeGoals, awayGoals, penalties } = p;
  const score = `${homeClub.shortName} ${homeGoals} - ${awayGoals} ${awayClub.shortName}`;
  const homeWon = p.winnerTeamId === homeClub.id;
  const winner = homeWon ? homeClub.shortName : awayClub.shortName;
  const secondLeg = p.aggHomeBefore !== undefined && p.aggAwayBefore !== undefined;
  const aggHome = (p.aggHomeBefore ?? 0) + homeGoals;
  const aggAway = (p.aggAwayBefore ?? 0) + awayGoals;
  if (penalties) {
    const agg = secondLeg ? `, 합산 ${aggHome}-${aggAway}` : '';
    const penWon = homeWon ? penalties.homePenGoals : penalties.awayPenGoals;
    const penLost = homeWon ? penalties.awayPenGoals : penalties.homePenGoals;
    return `연장전 종료 (${score}${agg}). 승부차기 ${penWon}-${penLost}${josaOf(penLost, '으로/로')} ${winner} ${secondLeg ? '진출' : '승리'}`;
  }
  if (!secondLeg) return `연장전 종료! ${score} (${winner} 승리!)`;
  const lost = homeWon ? aggAway : aggHome;
  const verdict =
    aggHome === aggAway
      ? `합산 ${aggHome}-${aggAway}, 원정 골로 ${winner} 진출`
      : `합산 ${homeWon ? aggHome : aggAway}-${lost}${josaOf(lost, '으로/로')} ${winner} 진출`;
  return `연장전 종료! 2차전 ${score}, ${verdict}`;
}

/** v12.87 a half's closing line, extra time's included (105' / 120') */
function isClosingLine(ev: Pick<MatchEvent, 'type'>): boolean {
  return ev.type === 'halftime' || ev.type === 'fulltime';
}

/**
 * v12.87 while a shoot-out is still being revealed kick by kick, the 120' line must not give its score
 * away. v12.91 it does not name the winner either: "승부차기 5-4로 A 승리" reads "승부차기로 갑니다."
 * (older saves: "승부차기(3-4)로 돌입합니다!" reads "승부차기로 돌입합니다!").
 */
export function hideShootoutScore<T extends Pick<MatchEvent, 'type' | 'minute' | 'description'>>(events: readonly T[]): T[] {
  return events.map((ev) =>
    ev.type === 'fulltime' && ev.minute >= 120
      ? SHOOTOUT_RESULT_RE.test(ev.description)
        ? { ...ev, description: ev.description.replace(SHOOTOUT_RESULT_RE, '승부차기로 갑니다.') }
        : SHOOTOUT_SCORE_RE.test(ev.description)
          ? { ...ev, description: ev.description.replace(SHOOTOUT_SCORE_RE, '승부차기') }
          : ev
      : ev,
  );
}
const SHOOTOUT_RESULT_RE = /승부차기 \d+-\d+(?:으로|로) .+$/;
const SHOOTOUT_SCORE_RE = /승부차기\(\d+-\d+\)/;

/**
 * Minute order with each half's closing line last in its minute (a goal in added time is listed before
 * the whistle; v12.87 extra time's too), everything else in the order it came.
 */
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
