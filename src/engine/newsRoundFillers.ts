import type { NewsHeroVisualMeta } from '../types/dynasty';
import type { Fixture, PlayerSeasonStats, StandingRow } from '../types/league';
import type { UclKnockoutStage, UclKnockoutTie, UclTournamentState } from '../types/ucl';
import { getFixtureScore } from '../utils/fixtureScore';
import { goalAssistText } from '../utils/goalAssistText';
import { josa } from '../utils/josa';
import { projectStatsMapForClub } from './standingsEngine';

/**
 * v12.91.0: the short second story of a quiet league round. Five subjects take turns, each keeps
 * at least four rounds between two of its stories, and every line is written only when the table,
 * the fixtures or the season stats say so. Nothing here draws a random number.
 */
export type RoundFillerKind = 'table' | 'record' | 'scorers' | 'next' | 'roundup';
export const ROUND_FILLER_KINDS: readonly RoundFillerKind[] = ['table', 'roundup', 'record', 'next', 'scorers'];
/** Rounds between two stories on the same subject */
export const ROUND_FILLER_GAP = 4;
const EUROPE_PLACES = 4;

export interface RoundFillerInput {
  round: number;
  totalRounds: number;
  /** League table in order */
  standings: readonly StandingRow[];
  userClubId: string;
  userClubName: string;
  fixtures?: readonly Fixture[];
  allPlayerStats: Record<string, PlayerSeasonStats>;
  /** Whether a player is still at that club; a story names no top scorer who has left */
  isAt?: (playerId: string, clubId: string) => boolean;
  /** Our rank before this round was played, when the scores are known */
  prevUserRank?: number;
  /** Body of the report of our own match on the same page: what it tells is not told again */
  reportText?: string;
}

export interface RoundFillerStory {
  /** Names the angle: two stories with the same id say the same kind of thing */
  id: string;
  headline: string;
  body: string;
  tag: string;
  visual: NewsHeroVisualMeta;
  /** The one the story is about plays for us */
  ours?: boolean;
  /** The next match is abroad */
  trip?: boolean;
  /** The next opponent in Europe plays in our own league */
  compatriots?: boolean;
  /** The next opponent in Europe is a club from abroad we have never played */
  strangers?: boolean;
  /** How our record reads; missing when it is neither */
  mood?: 'good' | 'bad';
}

/** What the comments under a filler need to know of it */
export type FillerSubject = Pick<RoundFillerStory, 'id' | 'ours' | 'trip' | 'compatriots' | 'strangers' | 'mood'>;

/** What a list of players is about: a goalkeeper gets no scorer's jokes */
const listOf = (s: FillerSubject | undefined): 'goals' | 'assists' | 'rating' | 'keepers' | undefined => {
  const id = s?.id.replace(/^ucl-/, '');
  if (id === 'assists' || id === 'rating' || id === 'keepers') return id;
  return id === 'goals' || id === 'goals-level' || id === 'goals-ahead' || id === 'our-scorer' || id === 'scorer-out' ? 'goals' : undefined;
};

type Draft = Omit<RoundFillerStory, 'id'>;
type Angle = readonly [id: string, build: () => Draft | null];

/** The one player with the most goals for this club, or none when two share it or he has left */
function topScorerOf(clubId: string, stats: Record<string, PlayerSeasonStats>, isAt?: RoundFillerInput['isAt']): PlayerSeasonStats | undefined {
  const [a, b] = Object.values(projectStatsMapForClub(stats, clubId)).sort(
    (x, y) => y.goals - x.goals || x.playerId.localeCompare(y.playerId),
  );
  return a && a.goals > (b?.goals ?? 0) && (!isAt || isAt(a.playerId, clubId)) ? a : undefined;
}

/** The report next to this story already gives our place, or our points */
const isPlaceTold = (report: string | undefined, rank: number, points?: number): boolean =>
  new RegExp(`(^|\\D)(${rank}위${points === undefined ? '' : `|${points}점(?! ?차)`})`).test(report ?? '');

const signed = (n: number): string => (n > 0 ? `+${n}` : `${n}`);
const recordText = (w: number, d: number, l: number): string =>
  [w > 0 && `${w}승`, d > 0 && `${d}무`, l > 0 && `${l}패`].filter(Boolean).join(' ');

/** Everything `kind` can say about this round. Same order and length every time; `null` where it is not true. */
export function buildRoundFillerStories(
  kind: RoundFillerKind,
  input: RoundFillerInput,
): Array<RoundFillerStory | null> {
  const angles =
    kind === 'table'
      ? tableAngles(input)
      : kind === 'record'
        ? recordAngles(input)
        : kind === 'scorers'
          ? scorerAngles(input)
          : kind === 'next'
            ? nextMatchAngles(input)
            : roundupAngles(input);
  return angles.map(([id, build]) => {
    const draft = build();
    return draft ? { id, ...draft } : null;
  });
}

const nameOf = (row: StandingRow, input: RoundFillerInput): string =>
  row.teamId === input.userClubId ? input.userClubName : row.teamName;

function clubPair(left: StandingRow, right: StandingRow, input: RoundFillerInput, scoreText: string, badge: string): NewsHeroVisualMeta {
  return {
    kind: 'derby_clash',
    leftLabel: nameOf(left, input),
    rightLabel: nameOf(right, input),
    leftColor: left.primaryColor,
    rightColor: right.primaryColor,
    scoreText,
    badgeText: badge,
  };
}

const gapText = (gap: number): string => (gap === 0 ? '승점 같음' : `${gap}점 차`);

// ── the table ────────────────────────────────────────────────────────────────

function tableAngles(input: RoundFillerInput): Angle[] {
  const { round, totalRounds, standings, userClubId, userClubName, prevUserRank } = input;
  const badge = `${round}R 순위표`;
  const size = standings.length;
  const left = Math.max(0, totalRounds - round);
  const name = (row: StandingRow) => nameOf(row, input);
  const [first, second, third] = standings;
  const lead = first.points - second.points;
  const over = left === 0;
  // the ones behind can still draw level: nothing is settled before that is impossible
  const settled = !over && standings.slice(1).every((r) => r.points + left * 3 < first.points);
  const open = !over && !settled;
  const userIdx = standings.findIndex((r) => r.teamId === userClubId);
  const userRow = userIdx >= 0 ? standings[userIdx] : undefined;
  const rank = userIdx + 1;
  const ours = (told: readonly StandingRow[]): string =>
    userRow && !told.includes(userRow) && !isPlaceTold(input.reportText, rank, userRow.points)
      ? ` ${josa(userClubName, '은/는')} 승점 ${userRow.points}점으로 ${rank}위입니다.`
      : '';
  const top = (scoreText: string) => clubPair(first, second, input, scoreText, badge);
  const topTag = `${round}R 순위 · 1위 ${name(first)}`;
  const dropRank = size <= 18 ? 16 : 18;
  const safe = standings[dropRank - 2];
  const drop = standings[dropRank - 1];
  const last = standings[size - 1];
  const above = userIdx > 0 ? standings[userIdx - 1] : undefined;
  const below = userIdx >= 0 ? standings[userIdx + 1] : undefined;
  /** The only club at the top of `value`, or none when two share it */
  const soleBest = (value: (r: StandingRow) => number): StandingRow | undefined => {
    const sorted = [...standings].sort((a, b) => value(b) - value(a));
    return sorted.length > 1 && value(sorted[0]) > value(sorted[1]) ? sorted[0] : undefined;
  };
  const counted = standings.every((r) => r.won + r.drawn + r.lost === r.played) && first.goalsFor > 0;

  return [
    ['lead', () =>
      open && lead > 2
        ? {
            headline: `선두 ${name(first)}, 2위 ${name(second)}보다 ${lead}점 앞`,
            body: `${round}라운드까지 ${josa(name(first), '이/가')} 승점 ${first.points}점으로 1위입니다. 2위 ${josa(name(second), '과/와')}는 ${lead}점 차, 남은 경기는 ${left}경기입니다.${ours([first, second])}`,
            tag: topTag,
            visual: top(gapText(lead)),
          }
        : null],
    ['lead-close', () =>
      open && lead > 0 && lead <= 2
        ? {
            headline: `${name(first)}·${name(second)}, ${lead}점 차 선두 싸움`,
            body: `1위 ${josa(`${name(first)}(${first.points}점)`, '과/와')} 2위 ${name(second)}(${second.points}점)의 차이는 ${lead}점입니다. 다음 라운드에 순서가 바뀔 수 있습니다.${ours([first, second])}`,
            tag: topTag,
            visual: top(gapText(lead)),
          }
        : null],
    ['lead-level', () =>
      !over && lead === 0 && first.goalDifference > second.goalDifference
        ? {
            headline: `${name(first)}·${name(second)}, 승점 ${first.points}점으로 나란히`,
            body: `${josa(name(first), '과/와')} ${josa(name(second), '이/가')} 승점 ${first.points}점으로 같습니다. 골득실에서 앞선 ${josa(`${name(first)}(${signed(first.goalDifference)})`, '이/가')} 1위, ${josa(`${name(second)}(${signed(second.goalDifference)})`, '이/가')} 2위입니다.${ours([first, second])}`,
            tag: topTag,
            visual: top(gapText(0)),
          }
        : null],
    ['runaway', () =>
      open && lead >= 7
        ? {
            headline: `${name(second)}, ${name(first)}까지 ${lead}점… 남은 경기는 ${left}경기`,
            body: `2위 ${josa(name(second), '이/가')} 남은 경기를 모두 이겨도 ${josa(name(first), '이/가')} 승점을 잃어야 1위가 바뀝니다. 지금 두 팀의 승점은 ${first.points}점과 ${second.points}점입니다.${ours([first, second])}`,
            tag: topTag,
            visual: top(gapText(lead)),
          }
        : null],
    ['settled', () =>
      settled
        ? {
            headline: `${name(first)}, ${left}경기 남기고 1위 확정`,
            body: `승점 ${first.points}점의 ${josa(name(first), '은/는')} 남은 경기 결과와 상관없이 1위로 시즌을 마칩니다. 2위는 ${name(second)}(${second.points}점)입니다.${ours([first, second])}`,
            tag: topTag,
            visual: top(gapText(lead)),
          }
        : null],
    ['europe', () => {
      const [inside, outside] = [standings[EUROPE_PLACES - 1], standings[EUROPE_PLACES]];
      if (over || !inside || !outside || inside.points - outside.points > Math.min(4, left * 3)) return null;
      const gap = inside.points - outside.points;
      return {
        headline: `챔피언스리그 마지막 자리, 지금은 ${name(inside)}`,
        body: `4위 ${name(inside)}(${inside.points}점), 5위 ${name(outside)}(${outside.points}점)입니다. ${gap === 0 ? '승점이 같습니다.' : `차이는 ${gap}점입니다.`} 4위 안에 들어야 챔피언스리그에 나갑니다.${ours([inside, outside])}`,
        tag: `4위 ${name(inside)} · 5위 ${name(outside)}`,
        visual: clubPair(inside, outside, input, gapText(gap), badge),
      };
    }],
    ['europe-pack', () => {
      const pack = standings.slice(EUROPE_PLACES - 1, EUROPE_PLACES + 2);
      if (over || pack.length < 3) return null;
      const gap = pack[0].points - pack[2].points;
      if (gap <= 0 || gap > 3) return null;
      return {
        headline: `4위 싸움, 세 팀이 ${gap}점 안에`,
        body: `4위부터 6위까지 ${gap}점 안에 모여 있습니다. ${pack.map((r) => `${name(r)}(${r.points}점)`).join(', ')} 순서입니다.${ours(pack)}`,
        tag: '4위 싸움',
        visual: clubPair(pack[0], pack[2], input, gapText(gap), badge),
      };
    }],
    ['drop-line', () => {
      if (over || size < dropRank || !safe || !drop) return null;
      const gap = safe.points - drop.points;
      if (gap > Math.min(5, left * 3)) return null;
      return {
        headline: gap === 0
          ? `강등권 경계의 ${name(safe)}·${name(drop)}, 승점이 같다`
          : `강등권까지 ${gap}점, ${josa(name(safe), '이/가')} 버티고 있다`,
        body: `${dropRank - 1}위 ${name(safe)}의 승점은 ${safe.points}점, 강등권인 ${dropRank}위 ${name(drop)}의 승점은 ${drop.points}점입니다. 남은 경기는 ${left}경기입니다.${ours([safe, drop])}`,
        tag: `강등권 경계 · ${gapText(gap)}`,
        visual: clubPair(safe, drop, input, gapText(gap), badge),
      };
    }],
    ['bottom', () => {
      if (over || size <= dropRank || !safe || !last || last.teamId === userClubId) return null;
      const gap = safe.points - last.points;
      if (gap <= 0 || gap > left * 3) return null;
      return {
        headline: `최하위 ${name(last)}, 잔류 순위까지 ${gap}점`,
        body: `${josa(name(last), '은/는')} 승점 ${last.points}점으로 순위표 맨 아래에 있습니다. 강등권 바로 위 ${dropRank - 1}위 ${josa(name(safe), '과/와')}는 ${gap}점 차입니다.${ours([safe, last])}`,
        tag: `최하위 ${name(last)}`,
        visual: clubPair(last, safe, input, gapText(gap), badge),
      };
    }],
    ['our-move', () => {
      if (over || !userRow || !prevUserRank || prevUserRank === rank || isPlaceTold(input.reportText, rank)) return null;
      const next = above ?? below;
      if (!next) return null;
      const gap = Math.abs(next.points - userRow.points);
      const neighbour = above ? `바로 위 ${rank - 1}위 ${name(next)}` : `2위 ${name(next)}`;
      return {
        headline: prevUserRank > rank
          ? `${userClubName}, ${prevUserRank}위에서 ${rank}위로 올라섰다`
          : `${userClubName}, ${prevUserRank}위에서 ${rank}위로 내려왔다`,
        body: `${round}라운드를 마친 ${userClubName}의 순위는 ${prevUserRank}위에서 ${rank}위로 ${prevUserRank > rank ? '올랐습니다' : '내려왔습니다'}. 승점은 ${userRow.points}점. ${josa(neighbour, '과/와')}는 ${gap === 0 ? '승점이 같습니다.' : `${gap}점 차입니다.`}`,
        tag: `${prevUserRank}위 → ${rank}위`,
        visual: clubPair(userRow, next, input, gapText(gap), badge),
      };
    }],
    ['our-gaps', () => {
      if (over || !userRow || !above || !below) return null;
      const up = above.points - userRow.points;
      const down = userRow.points - below.points;
      if (up <= 0 || down <= 0 || isPlaceTold(input.reportText, rank, userRow.points)) return null;
      return {
        headline: `${rank}위 ${userClubName}, 위로 ${up}점 아래로 ${down}점`,
        body: `승점 ${userRow.points}점의 ${josa(userClubName, '은/는')} ${rank}위입니다. ${rank - 1}위 ${josa(name(above), '이/가')} ${up}점 앞에, ${rank + 1}위 ${josa(name(below), '이/가')} ${down}점 뒤에 있습니다.`,
        tag: `${userClubName} ${rank}위`,
        visual: clubPair(above, userRow, input, gapText(up), badge),
      };
    }],
    ['our-europe', () => {
      const inside = standings[EUROPE_PLACES - 1];
      // from the lower half nobody looks at the fourth place
      if (over || !userRow || rank <= EUROPE_PLACES || rank > 10 || !inside) return null;
      const gap = inside.points - userRow.points;
      if (gap <= 0 || gap > 12 || gap > left * 3) return null;
      return {
        headline: `${userClubName}, 4위까지 ${gap}점`,
        body: `${rank}위 ${josa(userClubName, '이/가')} 챔피언스리그에 나가려면 4위 ${josa(name(inside), '을/를')} 넘어야 합니다. 차이는 ${gap}점, 남은 경기는 ${left}경기입니다.`,
        tag: `4위까지 ${gap}점`,
        visual: clubPair(inside, userRow, input, gapText(gap), badge),
      };
    }],
    ['goals', () => {
      const attack = soleBest((r) => r.goalsFor);
      const defence = soleBest((r) => -r.goalsAgainst);
      if (over || !counted || !attack || !defence) return null;
      return attack === defence
        ? {
            headline: `가장 많이 넣고 가장 적게 내준 팀, ${name(attack)}`,
            body: `${round}라운드까지 ${josa(name(attack), '은/는')} ${attack.goalsFor}골을 넣고 ${attack.goalsAgainst}골을 내줬습니다. 득점도 실점도 리그에서 가장 좋은 숫자입니다.${ours([attack])}`,
            tag: `${attack.goalsFor}득점 ${attack.goalsAgainst}실점`,
            visual: clubPair(attack, attack === first ? second : first, input, `${attack.goalsFor}득점 ${attack.goalsAgainst}실점`, badge),
          }
        : {
            headline: `최다 득점은 ${name(attack)}, 최소 실점은 ${name(defence)}`,
            body: `${round}라운드까지 골을 가장 많이 넣은 팀은 ${name(attack)}(${attack.goalsFor}골), 가장 적게 내준 팀은 ${name(defence)}(${defence.goalsAgainst}실점)입니다.${ours([attack, defence])}`,
            tag: `최다 득점 ${name(attack)}`,
            visual: clubPair(attack, defence, input, `${attack.goalsFor}골·${defence.goalsAgainst}실점`, badge),
          };
    }],
    ['goal-difference', () => {
      const best = soleBest((r) => r.goalDifference);
      if (over || !counted || !best || best.goalDifference <= 0) return null;
      const at = standings.indexOf(best) + 1;
      return {
        headline: at === 1 ? `순위도 골득실도 1위는 ${name(best)}` : `골득실 1위는 ${at}위 ${name(best)}`,
        body: `골득실 ${josa(signed(best.goalDifference), '을/를')} 쌓은 ${josa(name(best), '이/가')} 이 부문 맨 위에 있습니다. ${at === 1 ? `승점 ${best.points}점으로 순위표에서도 1위입니다.` : `순위표에서는 승점 ${best.points}점으로 ${at}위입니다.`}${ours([best])}`,
        tag: `골득실 ${signed(best.goalDifference)}`,
        visual: clubPair(best, best === first ? second : first, input, `골득실 ${signed(best.goalDifference)}`, badge),
      };
    }],
    ['draws', () => {
      const most = soleBest((r) => r.drawn);
      if (over || !counted || !most || most.drawn < 4) return null;
      return {
        headline: `무승부가 가장 많은 팀은 ${name(most)}`,
        body: `${josa(name(most), '은/는')} ${most.played}경기에서 ${most.drawn}번 비겼습니다. 이긴 경기는 ${most.won}경기, 진 경기는 ${most.lost}경기입니다. 순위는 ${standings.indexOf(most) + 1}위입니다.`,
        tag: `무승부 ${most.drawn}경기`,
        visual: clubPair(most, most === first ? second : first, input, `무승부 ${most.drawn}`, badge),
      };
    }],
    ['unbeaten', () => {
      const clean = standings.filter((r) => r.lost === 0);
      if (over || !counted || round < 6 || clean.length !== 1) return null;
      return {
        headline: `아직 한 번도 지지 않은 팀, ${name(clean[0])}`,
        body: `리그에서 패배가 없는 팀은 ${name(clean[0])} 하나 남았습니다. ${round}라운드까지 ${recordText(clean[0].won, clean[0].drawn, 0)}입니다.${ours([clean[0]])}`,
        tag: `${name(clean[0])} 무패`,
        visual: clubPair(clean[0], clean[0] === first ? second : first, input, '무패', badge),
      };
    }],
    ['top-three', () =>
      !over
        ? {
            headline: `${round}라운드 순위표, 1·2·3위는 ${name(first)}·${name(second)}·${name(third)}`,
            body: `${round}라운드까지 1위는 ${name(first)}(${first.points}점), 2위는 ${name(second)}(${second.points}점), 3위는 ${name(third)}(${third.points}점)입니다.${ours([first, second, third])}`,
            tag: topTag,
            visual: top(gapText(lead)),
          }
        : null],
    // the last round has one thing to say: who won the league
    ['champions', () =>
      over
        ? {
            headline: `${name(first)}, 승점 ${first.points}점으로 리그 우승`,
            body: `${josa(name(first), '이/가')} 승점 ${first.points}점으로 우승했습니다. ${lead > 0 ? `2위 ${josa(name(second), '과/와')}는 ${lead}점 차였습니다.` : `2위 ${josa(name(second), '과/와')} 승점이 같았고, ${first.goalDifference > second.goalDifference ? '골득실에서' : '다득점에서'} 앞섰습니다.`}${ours([first, second])}`,
            tag: `리그 우승 ${name(first)}`,
            visual: { ...top(gapText(lead)), badgeText: '최종 순위표' },
          }
        : null],
    ['final-table', () =>
      over
        ? {
            headline: `최종 순위표 맨 위는 ${name(first)}`,
            body: `리그 ${totalRounds}라운드가 모두 끝났습니다. 우승은 ${name(first)}(${first.points}점), 2위는 ${name(second)}(${second.points}점), 3위는 ${name(third)}(${third.points}점)입니다.${ours([first, second, third])}`,
            tag: `리그 우승 ${name(first)}`,
            visual: { ...top(gapText(lead)), badgeText: '최종 순위표' },
          }
        : null],
    ['champions-record', () =>
      over && counted
        ? {
            headline: `리그 우승팀 ${name(first)}, ${recordText(first.won, first.drawn, first.lost)}`,
            body: `우승팀 ${name(first)}의 시즌 성적은 ${recordText(first.won, first.drawn, first.lost)}, ${first.goalsFor}득점 ${first.goalsAgainst}실점입니다. 승점 ${first.points}점으로 순위표 맨 위에서 시즌을 마쳤습니다.${ours([first])}`,
            tag: `리그 우승 ${name(first)}`,
            visual: { ...top(gapText(lead)), badgeText: '최종 순위표' },
          }
        : null],
    ['our-drop-zone', () => {
      if (over || size < dropRank || !userRow || rank < dropRank || !safe) return null;
      const gap = safe.points - userRow.points;
      // level on points and on goal difference: goals scored decide, and that is no story
      if (gap > left * 3 || (gap === 0 && safe.goalDifference === userRow.goalDifference)) return null;
      const place = `${dropRank - 1}위`;
      return {
        headline: gap === 0 ? `${userClubName}, ${josa(place, '과/와')} 승점은 같다` : `${userClubName}, 잔류권까지 ${gap}점`,
        body: gap === 0
          ? `${rank}위 ${josa(userClubName, '과/와')} ${place} ${name(safe)}의 승점은 ${userRow.points}점으로 같습니다. 자리를 가른 것은 골득실이고, 남은 경기는 ${left}경기입니다.`
          : `${rank}위 ${josa(userClubName, '이/가')} 잔류하려면 ${place} ${josa(name(safe), '을/를')} 넘어야 합니다. 차이는 ${gap}점, 남은 경기는 ${left}경기입니다.`,
        tag: gap === 0 ? `${place}와 승점 같음` : `잔류권까지 ${gap}점`,
        visual: clubPair(safe, userRow, input, gapText(gap), badge),
      };
    }],
  ];
}

// ── our own season so far ────────────────────────────────────────────────────

function recordAngles(input: RoundFillerInput): Angle[] {
  const { round, standings, userClubId, userClubName, fixtures, allPlayerStats } = input;
  const row = standings.find((r) => r.teamId === userClubId);
  const counted = Boolean(row && row.played > 0 && row.won + row.drawn + row.lost === row.played);
  const badge = `${round}R까지`;
  const visual = (statChip: string): NewsHeroVisualMeta => ({
    kind: 'tactical_bigmatch',
    leftLabel: userClubName,
    leftColor: row?.primaryColor,
    statChip,
    badgeText: badge,
  });
  const scores = (fixtures ?? []).flatMap((f) => {
    if (f.homeTeamId !== userClubId && f.awayTeamId !== userClubId) return [];
    const s = getFixtureScore(f);
    if (!s) return [];
    const home = f.homeTeamId === userClubId;
    return [{ home, us: home ? s.homeGoals : s.awayGoals, them: home ? s.awayGoals : s.homeGoals }];
  });
  const allScores = Boolean(row && scores.length === row.played);
  const tally = (list: typeof scores) => ({
    n: list.length,
    w: list.filter((m) => m.us > m.them).length,
    d: list.filter((m) => m.us === m.them).length,
    l: list.filter((m) => m.us < m.them).length,
  });
  const mates = Object.values(projectStatsMapForClub(allPlayerStats, userClubId));
  const moodOf = (points: number, played: number): Pick<RoundFillerStory, 'mood'> =>
    points >= played * 1.7 ? { mood: 'good' } : points <= played * 1.1 ? { mood: 'bad' } : {};

  return [
    ['season', () =>
      row && counted && !isPlaceTold(input.reportText, standings.indexOf(row) + 1, row.points)
        ? {
            ...moodOf(row.points, row.played),
            headline: `${userClubName}, ${round}라운드까지 ${recordText(row.won, row.drawn, row.lost)}`,
            body: `${userClubName}의 리그 성적은 ${recordText(row.won, row.drawn, row.lost)}, 승점 ${row.points}점입니다. ${row.goalsFor}골을 넣고 ${row.goalsAgainst}골을 내줬습니다.`,
            tag: `승점 ${row.points}점`,
            visual: visual(recordText(row.won, row.drawn, row.lost)),
          }
        : null],
    ['last-five', () => {
      if (!row || !counted || row.form.length < 5) return null;
      const five = row.form.slice(-5);
      const [w, d, l] = (['W', 'D', 'L'] as const).map((k) => five.filter((x) => x === k).length);
      return {
        ...moodOf(w * 3 + d, 5),
        headline: `${userClubName} 최근 다섯 경기, ${recordText(w, d, l)}`,
        body: `${userClubName}의 최근 리그 다섯 경기 성적은 ${recordText(w, d, l)}입니다. ${w * 3 + d > 0 ? `이 다섯 경기에서 얻은 승점은 ${w * 3 + d}점, 시즌 승점은 ${row.points}점입니다.` : `시즌 승점은 ${row.points}점에 머물러 있습니다.`}`,
        tag: `최근 5경기 ${recordText(w, d, l)}`,
        visual: visual(`최근 5경기 ${recordText(w, d, l)}`),
      };
    }],
    ['per-match', () => {
      if (!row || !counted || row.goalsFor === 0) return null;
      const per = (n: number) => (n / row.played).toFixed(1);
      return {
        ...moodOf(row.points, row.played),
        headline: `경기당 ${per(row.goalsFor)}골, ${userClubName}의 ${round}라운드까지 숫자`,
        body: `${josa(userClubName, '은/는')} 리그 ${row.played}경기에서 경기당 ${per(row.goalsFor)}골을 넣고 ${per(row.goalsAgainst)}골을 내줬습니다. 골득실은 ${signed(row.goalDifference)}입니다.`,
        tag: `골득실 ${signed(row.goalDifference)}`,
        visual: visual(`경기당 ${per(row.goalsFor)}골`),
      };
    }],
    ['home-away', () => {
      if (!allScores) return null;
      const home = tally(scores.filter((m) => m.home));
      const away = tally(scores.filter((m) => !m.home));
      if (home.n < 3 || away.n < 3) return null;
      return {
        headline: `${userClubName}, 안방 ${recordText(home.w, home.d, home.l)}·원정 ${recordText(away.w, away.d, away.l)}`,
        body: `이번 시즌 ${josa(userClubName, '이/가')} 안방에서 얻은 승점은 ${home.w * 3 + home.d}점, 원정에서 얻은 승점은 ${away.w * 3 + away.d}점입니다. 안방 ${home.n}경기, 원정 ${away.n}경기를 치렀습니다.`,
        tag: `안방 ${home.w}승 · 원정 ${away.w}승`,
        visual: visual(`안방 ${home.w}승 · 원정 ${away.w}승`),
      };
    }],
    ['shut-outs', () => {
      const n = scores.filter((m) => m.them === 0).length;
      if (!allScores || !row || n < 2) return null;
      return {
        headline: `${userClubName}, 리그 무실점 경기 ${n}번`,
        body: `${josa(userClubName, '이/가')} 골을 내주지 않은 리그 경기는 ${row.played}경기 가운데 ${n}경기입니다. 시즌 실점은 ${row.goalsAgainst}골입니다.`,
        tag: `무실점 ${n}경기`,
        visual: visual(`무실점 ${n}경기`),
      };
    }],
    ['our-scorer', () => {
      const top = topScorerOf(userClubId, allPlayerStats, input.isAt);
      if (!top || top.goals < 3) return null;
      const [first, second] = [...mates].sort((x, y) => y.assists - x.assists);
      const passer = first && first.assists > (second?.assists ?? 0) && (!input.isAt || input.isAt(first.playerId, userClubId)) ? first : undefined;
      return {
        headline: `${userClubName} 팀 내 득점 1위는 ${top.playerName}, ${top.goals}골`,
        body: `${userClubName}에서 골을 가장 많이 넣은 선수는 ${top.playerName}(${top.goals}골)입니다.${passer && passer.assists >= 2 ? (passer.playerId === top.playerId ? ` 도움도 ${passer.assists}개로 팀에서 가장 많습니다.` : ` 도움은 ${josa(`${passer.playerName}(${passer.assists}개)`, '이/가')} 가장 많습니다.`) : ` ${top.appearances}경기에 나왔습니다.`}`,
        tag: `팀 내 득점 1위 ${top.playerName}`,
        visual: { ...playerVisual(top, badge), statChip: goalAssistText(top.goals, top.assists) },
      };
    }],
  ];
}

// ── who scores in this league ────────────────────────────────────────────────

function playerVisual(s: PlayerSeasonStats, badgeText: string): NewsHeroVisualMeta {
  return {
    kind: 'awards_gala',
    leftLabel: s.teamName,
    leftColor: s.teamPrimaryColor,
    playerName: s.playerName,
    playerSeed: s.playerId,
    playerOvr: s.ovr,
    playerPosition: s.position,
    badgeText,
  };
}

function scorerAngles(input: RoundFillerInput): Angle[] {
  const { round, standings, allPlayerStats, userClubId, userClubName } = input;
  const inLeague = new Set(standings.map((r) => r.teamId));
  const pool = Object.values(allPlayerStats).filter((s) => s.appearances > 0 && inLeague.has(s.teamId));
  const top = (value: (s: PlayerSeasonStats) => number) =>
    [...pool].sort((a, b) => value(b) - value(a) || a.playerId.localeCompare(b.playerId)).slice(0, 4);
  const goals = top((s) => s.goals);
  const assists = top((s) => s.assists);
  const badge = `${round}R 개인 순위`;
  const club = (s: PlayerSeasonStats) => (s.teamId === userClubId ? userClubName : s.teamName);
  const ours = (s: PlayerSeasonStats): Pick<RoundFillerStory, 'ours'> => (s.teamId === userClubId ? { ours: true } : {});

  return [
    ['goals', () => {
      const [a, b, c] = goals;
      if (!c || a.goals < 4 || a.goals === b.goals) return null;
      return {
        ...ours(a),
        headline: `득점 1위 ${a.playerName}(${club(a)}), ${a.goals}골`,
        body: `${round}라운드까지 리그 득점 1위는 ${club(a)}의 ${a.playerName}(${a.goals}골)입니다. ${b.playerName}(${b.goals}골)·${josa(`${c.playerName}(${c.goals}골)`, '이/가')} 뒤를 잇습니다.`,
        tag: `득점 1위 ${a.playerName}`,
        visual: { ...playerVisual(a, badge), statChip: `${a.goals}골` },
      };
    }],
    ['goals-level', () => {
      const [a, b, c] = goals;
      if (!c || a.goals < 4 || a.goals !== b.goals || b.goals === c.goals) return null;
      return {
        ...ours(a.teamId === userClubId ? a : b),
        headline: `${a.playerName}·${b.playerName}, ${a.goals}골로 득점 공동 1위`,
        body: `${
          a.teamId === b.teamId
            ? `${club(a)}의 두 선수, ${josa(a.playerName, '과/와')} ${josa(b.playerName, '이/가')}`
            : `${club(a)}의 ${josa(a.playerName, '과/와')} ${club(b)}의 ${josa(b.playerName, '이/가')}`
        } 나란히 ${a.goals}골을 넣었습니다. 그다음은 ${c.goals}골의 ${c.playerName}입니다.`,
        tag: `득점 공동 1위 · ${a.goals}골`,
        visual: { ...playerVisual(a, badge), statChip: `${a.goals}골` },
      };
    }],
    ['goals-ahead', () => {
      const [a, b] = goals;
      if (!b || a.goals - b.goals < 3) return null;
      return {
        ...ours(a),
        headline: `${a.playerName}, 득점 2위보다 ${a.goals - b.goals}골 많다`,
        body: `${josa(a.playerName, '은/는')} ${a.appearances}경기에서 ${a.goals}골을 넣었습니다. 득점 2위 ${club(b)}의 ${josa(b.playerName, '은/는')} ${b.goals}골입니다.`,
        tag: `득점 1위 ${a.playerName}`,
        visual: { ...playerVisual(a, badge), statChip: `${a.goals}골` },
      };
    }],
    ['assists', () => {
      const [a, b] = assists;
      if (!b || a.assists < 4 || a.assists === b.assists) return null;
      return {
        ...ours(a),
        headline: `도움 1위는 ${club(a)}의 ${a.playerName}, ${a.assists}개`,
        body: `리그에서 도움이 가장 많은 선수는 ${a.playerName}입니다. ${a.appearances}경기에서 ${a.assists}개를 올렸고, 2위 ${josa(b.playerName, '은/는')} ${b.assists}개입니다.`,
        tag: `도움 1위 ${a.playerName}`,
        visual: { ...playerVisual(a, badge), statChip: `${a.assists}도움` },
      };
    }],
    ['rating', () => {
      const regular = pool.filter((s) => s.appearances >= Math.max(4, Math.ceil(round * 0.6)));
      const [a, b] = regular.sort((x, y) => y.avgRating - x.avgRating || x.playerId.localeCompare(y.playerId));
      if (!b || a.avgRating.toFixed(2) === b.avgRating.toFixed(2)) return null;
      return {
        ...ours(a),
        headline: `평균 평점 1위 ${a.playerName}, ${a.avgRating.toFixed(2)}`,
        body: `꾸준히 나온 선수 가운데 평균 평점이 가장 높은 선수는 ${club(a)}의 ${a.playerName}입니다. ${a.appearances}경기 평균 ${a.avgRating.toFixed(2)}, 다음은 ${b.playerName}(${b.avgRating.toFixed(2)})입니다.`,
        tag: `평점 1위 ${a.playerName}`,
        visual: { ...playerVisual(a, badge), kind: 'wonderkid_rising', statChip: `평점 ${a.avgRating.toFixed(2)}` },
      };
    }],
    ['keepers', () => {
      const [a, b] = top((s) => (s.position === 'GK' ? s.cleanSheets : -1));
      if (!b || a.position !== 'GK' || a.cleanSheets < 4 || (b.position === 'GK' && a.cleanSheets === b.cleanSheets)) return null;
      return {
        ...ours(a),
        headline: `무실점이 가장 많은 골키퍼는 ${a.playerName}`,
        body: `${club(a)} 골키퍼 ${josa(a.playerName, '이/가')} ${a.appearances}경기 가운데 ${a.cleanSheets}경기를 무실점으로 마쳤습니다. ${round}라운드까지 리그에서 가장 많은 숫자입니다.`,
        tag: `무실점 ${a.cleanSheets}경기`,
        visual: { ...playerVisual(a, badge), kind: 'gk_heroics', statChip: `무실점 ${a.cleanSheets}경기` },
      };
    }],
  ];
}

// ── the next league match ────────────────────────────────────────────────────

function nextMatchAngles(input: RoundFillerInput): Angle[] {
  const { round, standings, userClubId, userClubName, fixtures, allPlayerStats } = input;
  const ourFixtures = (fixtures ?? []).filter((f) => f.homeTeamId === userClubId || f.awayTeamId === userClubId);
  const next = ourFixtures.filter((f) => !f.played && f.round > round).sort((a, b) => a.round - b.round)[0];
  const oppId = next ? (next.homeTeamId === userClubId ? next.awayTeamId : next.homeTeamId) : '';
  const oppIdx = standings.findIndex((r) => r.teamId === oppId);
  const opp = standings[oppIdx];
  const usIdx = standings.findIndex((r) => r.teamId === userClubId);
  const us = standings[usIdx];
  // the report of our match has already named them: another subject takes the turn
  if (!next || !opp || !us || input.reportText?.includes(opp.teamName)) return [];
  const oppName = opp.teamName;
  const oppRank = oppIdx + 1;
  const atHome = next.homeTeamId === userClubId;
  const badge = `${next.round}R ${atHome ? '홈' : '원정'}`;
  const counted = opp.won + opp.drawn + opp.lost === opp.played && opp.played > 0;
  const visual = (scoreText: string) => clubPair(us, opp, input, scoreText, badge);
  const tag = `다음 리그 경기 ${next.round}R ${oppName}`;
  /** Neighbours from second to fifth place, one win apart, and the title is no longer open to both */
  const topRow = standings[0];
  const upper = Math.min(usIdx, oppIdx) + 1;
  const apart = Math.abs(us.points - opp.points);
  const forPlace =
    next.round === round + 1 &&
    Math.abs(usIdx - oppIdx) === 1 &&
    upper >= 2 &&
    upper <= EUROPE_PLACES &&
    apart <= 3 &&
    topRow.points - Math.min(us.points, opp.points) > Math.min(9, Math.max(0, input.totalRounds - round) * 3);

  return [
    ['who', () => ({
      headline: `다음 리그 상대는 ${oppRank}위 ${oppName}`,
      body: `${josa(userClubName, '은/는')} ${next.round}라운드에서 ${josa(oppName, '과/와')} 만납니다. ${atHome ? '안방 경기' : '원정 경기'}입니다. ${josa(oppName, '은/는')} 승점 ${opp.points}점으로 ${oppRank}위에 있습니다.`,
      tag,
      visual: visual(`${usIdx + 1}위·${oppRank}위`),
    })],
    ['their-form', () => {
      if (!counted || opp.form.length < 5) return null;
      const five = opp.form.slice(-5);
      const [w, d, l] = (['W', 'D', 'L'] as const).map((k) => five.filter((x) => x === k).length);
      return {
        headline: `${next.round}라운드 상대 ${oppName}, 최근 다섯 경기 ${recordText(w, d, l)}`,
        body: `${next.round}라운드에 만날 ${josa(oppName, '은/는')} 최근 리그 다섯 경기에서 ${w * 3 + d > 0 ? `승점 ${w * 3 + d}점을 얻었습니다` : '승점을 얻지 못했습니다'}. 시즌 성적은 ${recordText(opp.won, opp.drawn, opp.lost)}입니다.`,
        tag,
        visual: visual(`${usIdx + 1}위·${oppRank}위`),
      };
    }],
    ['their-goals', () =>
      counted
        ? {
            headline: `${oppName}전 앞둔 ${userClubName}, 상대는 ${opp.goalsFor}득점 ${opp.goalsAgainst}실점`,
            body: `${next.round}라운드 상대 ${josa(oppName, '은/는')} 리그 ${opp.played}경기에서 ${opp.goalsFor}골을 넣고 ${opp.goalsAgainst}골을 내줬습니다. ${josa(userClubName, '은/는')} 같은 기간 ${us.goalsFor}득점 ${us.goalsAgainst}실점입니다.`,
            tag,
            visual: visual(`${usIdx + 1}위·${oppRank}위`),
          }
        : null],
    ['their-scorer', () => {
      const a = topScorerOf(oppId, allPlayerStats, input.isAt);
      if (!a || a.goals < 3) return null;
      return {
        headline: `${next.round}라운드 상대 ${oppName}, 골은 ${a.playerName}`,
        body: `${oppName}에서 골을 가장 많이 넣은 선수는 ${a.playerName}(${a.goals}골)입니다. 두 팀은 ${next.round}라운드에 ${atHome ? `${userClubName}의 안방` : `${oppName}의 안방`}에서 만납니다.`,
        tag,
        visual: visual(`${usIdx + 1}위·${oppRank}위`),
      };
    }],
    ['first-meeting', () => {
      const earlier = ourFixtures.find((f) => f.played && (f.homeTeamId === oppId || f.awayTeamId === oppId));
      const score = earlier ? getFixtureScore(earlier) : null;
      if (!earlier || !score) return null;
      const home = earlier.homeTeamId === userClubId;
      const [u, o] = home ? [score.homeGoals, score.awayGoals] : [score.awayGoals, score.homeGoals];
      return {
        headline: `${josa(oppName, '과/와')} 다시 만난다, 첫 경기는 ${u}-${o}`,
        body: `${earlier.round}라운드 첫 경기에서 ${josa(userClubName, '은/는')} ${u === o ? josa(oppName, '과/와') : u > o ? josa(oppName, '을/를') : `${oppName}에`} ${josa(`${u}-${o}`, '으로/로')} ${u === o ? '비겼습니다' : u > o ? '이겼습니다' : '졌습니다'}. 두 번째 경기는 ${next.round}라운드, ${atHome ? '이번에는 안방입니다' : '이번에는 원정입니다'}.`,
        tag,
        visual: visual(`첫 경기 ${u}-${o}`),
      };
    }],
    ['gap', () => {
      const gap = apart;
      if (gap > 6 || forPlace) return null;
      return {
        headline: gap === 0 ? `승점이 같은 ${josa(oppName, '과/와')} ${next.round}라운드에 만난다` : `${gap}점 차 ${josa(oppName, '과/와')} ${next.round}라운드에 만난다`,
        body: `${usIdx + 1}위 ${josa(`${userClubName}(${us.points}점)`, '과/와')} ${oppRank}위 ${josa(`${oppName}(${opp.points}점)`, '이/가')} ${next.round}라운드에서 맞붙습니다. ${gap === 0 ? '지금은 승점이 같습니다.' : `지금 차이는 ${gap}점입니다.`}`,
        tag,
        visual: visual(gapText(gap)),
      };
    }],
    ['place', () => {
      if (!forPlace) return null;
      const [high, low] = usIdx < oppIdx ? [us, opp] : [opp, us];
      const line = (r: StandingRow) => `${nameOf(r, input)}(${r.points}점)`;
      return {
        headline: `${upper}위 자리가 걸린 ${next.round}라운드, 상대는 ${oppRank}위 ${oppName}`,
        body: `${upper}위 ${josa(line(high), '과/와')} ${upper + 1}위 ${josa(line(low), '이/가')} 바로 다음 라운드에 만납니다. ${apart === 0 ? '승점이 같습니다.' : `차이는 ${apart}점입니다.`} 선두 ${nameOf(topRow, input)}의 승점은 ${topRow.points}점입니다.`,
        tag,
        visual: visual(gapText(apart)),
      };
    }],
  ];
}

// ── the other matches of the round ───────────────────────────────────────────

function roundupAngles(input: RoundFillerInput): Angle[] {
  const { round, standings, userClubId } = input;
  const rowById = new Map(standings.map((r) => [r.teamId, r]));
  const all = (input.fixtures ?? []).flatMap((f) => {
    const score = f.round === round ? getFixtureScore(f) : null;
    const home = rowById.get(f.homeTeamId);
    const away = rowById.get(f.awayTeamId);
    return score && home && away ? [{ home, away, hg: score.homeGoals, ag: score.awayGoals }] : [];
  });
  if (all.length < 5) return [];
  const elsewhere = all.filter((m) => m.home.teamId !== userClubId && m.away.teamId !== userClubId);
  const badge = `${round}R 다른 경기`;
  const line = (m: (typeof all)[number]) => `${nameOf(m.home, input)} ${m.hg}-${m.ag} ${nameOf(m.away, input)}`;
  const visual = (m: (typeof all)[number]) => clubPair(m.home, m.away, input, `${m.hg} : ${m.ag}`, badge);
  const soleTop = (value: (m: (typeof all)[number]) => number) => {
    const [a, b] = [...elsewhere].sort((x, y) => value(y) - value(x));
    return a && b && value(a) > value(b) ? a : undefined;
  };
  const totalGoals = all.reduce((n, m) => n + m.hg + m.ag, 0);
  const draws = all.filter((m) => m.hg === m.ag).length;

  return [
    ['most-goals', () => {
      const m = soleTop((x) => x.hg + x.ag);
      if (!m || m.hg + m.ag < 5) return null;
      return {
        headline: `${line(m)}, ${round}라운드에서 골이 가장 많았다`,
        body: `${nameOf(m.home, input)}의 안방에서 두 팀이 합쳐 ${m.hg + m.ag}골을 넣었습니다. 같은 라운드 다른 경기에서는 이보다 많은 골이 나오지 않았습니다.`,
        tag: `${round}R ${line(m)}`,
        visual: visual(m),
      };
    }],
    ['widest', () => {
      const m = soleTop((x) => Math.abs(x.hg - x.ag));
      if (!m || Math.abs(m.hg - m.ag) < 3) return null;
      const [winner, loser] = m.hg > m.ag ? [m.home, m.away] : [m.away, m.home];
      return {
        headline: `${nameOf(winner, input)}, ${nameOf(loser, input)}에 ${Math.abs(m.hg - m.ag)}골 차 승리`,
        body: `${round}라운드 다른 구장에서는 ${josa(nameOf(winner, input), '이/가')} ${josa(nameOf(loser, input), '을/를')} ${josa(`${Math.max(m.hg, m.ag)}-${Math.min(m.hg, m.ag)}`, '으로/로')} 이겼습니다. 이긴 팀의 순위는 ${standings.indexOf(winner) + 1}위입니다.`,
        tag: `${round}R ${line(m)}`,
        visual: visual(m),
      };
    }],
    ['totals', () => ({
      headline: `${round}라운드 ${all.length}경기에서 ${totalGoals}골`,
      body: `${round}라운드 ${all.length}경기의 골은 모두 ${totalGoals}골입니다. ${draws === 0 ? '비긴 경기는 없었습니다.' : draws === 1 ? '비긴 경기는 한 경기였습니다.' : `비긴 경기는 ${draws}경기였습니다.`}`,
      tag: `${round}R 합계 ${totalGoals}골`,
      visual: elsewhere.length > 0 ? { ...visual(elsewhere[0]), scoreText: `${totalGoals}골` } : visual(all[0]),
    })],
    ['leaders', () => {
      const [first] = standings;
      const m = elsewhere.find((x) => x.home === first || x.away === first);
      if (!m) return null;
      const atHome = m.home === first;
      const [f, o] = atHome ? [m.hg, m.ag] : [m.ag, m.hg];
      const other = nameOf(atHome ? m.away : m.home, input);
      return {
        headline: `1위 ${nameOf(first, input)}, ${other}전 ${f}-${o}`,
        body: `순위표 맨 위의 ${josa(nameOf(first, input), '은/는')} ${round}라운드에서 ${f === o ? josa(other, '과/와') : f > o ? josa(other, '을/를') : `${other}에`} ${josa(`${f}-${o}`, '으로/로')} ${f === o ? '비겼습니다' : f > o ? '이겼습니다' : '졌습니다'}. 승점은 ${first.points}점입니다.`,
        tag: `${round}R ${line(m)}`,
        visual: visual(m),
      };
    }],
    ['goalless', () => {
      const blank = elsewhere.filter((m) => m.hg + m.ag === 0);
      if (blank.length !== 1) return null;
      return {
        headline: `${line(blank[0])}, 골 없이 끝났다`,
        body: `${josa(nameOf(blank[0].home, input), '과/와')} ${josa(nameOf(blank[0].away, input), '은/는')} ${round}라운드에서 득점 없이 비겼습니다. 두 팀은 승점 1점씩 나눠 가졌습니다.`,
        tag: `${round}R ${line(blank[0])}`,
        visual: visual(blank[0]),
      };
    }],
    ['away-wins', () => {
      const wins = all.filter((m) => m.ag > m.hg).length;
      if (wins * 2 <= all.length) return null;
      return {
        headline: `${round}라운드는 원정팀이 웃었다, ${all.length}경기 중 ${wins}승`,
        body: `${round}라운드에서는 원정팀이 ${wins}번 이겼습니다. 홈팀이 이긴 경기는 ${all.length - wins - draws}경기입니다.`,
        tag: `${round}R 원정 ${wins}승`,
        visual: elsewhere.length > 0 ? { ...visual(elsewhere[0]), scoreText: `원정 ${wins}승` } : visual(all[0]),
      };
    }],
  ];
}

/** Two fan comments per subject; the caller keeps the lines used lately out. Lines are only ever added at the end. */
export const ROUND_FILLER_COMMENTS: Record<
  RoundFillerKind,
  (over: boolean, about?: FillerSubject) => readonly [ReadonlyArray<string | false>, ReadonlyArray<string | false>]
> = {
  table: (over) => [
    [
      !over && `승점 계산기 또 켰다`,
      `순위표는 골득실 칸까지 봐야 다 본 거다`,
      `순위표는 볼 때마다 새롭네`,
      `이 순위표 저장해 놨다가 나중에 다시 꺼내 본다`,
      `숫자만 봐도 누가 웃고 누가 우는지 보인다`,
      `회사에서 몰래 순위표 보다가 걸림`,
    ],
    [
      `순위표 볼 때 우리 이름부터 찾는 건 다 똑같지?`,
      `다른 팀 경기 결과까지 챙겨 보게 되네`,
      `승점 3점이 얼마나 큰지 이럴 때 느낀다`,
      !over && `다음 라운드 끝나고 또 보자`,
      `비긴 경기 하나하나가 다 아깝다`,
      `위아래 팀들도 지금 이거 보고 있겠지`,
    ],
  ],
  record: (over, about) => [
    [
      about?.mood === 'good' && `이렇게 숫자로 보니까 생각보다 더 잘하고 있네`,
      about?.mood === 'bad' && `이렇게 숫자로 보니까 생각보다 아쉽네`,
      `난 이런 정리 기사가 제일 좋더라`,
      `몇 경기는 기억도 안 나는데 다 적혀 있네`,
      `캡처해서 단톡방에 올림`,
    ],
    [
      !over && `남은 경기에서 더 채우면 된다`,
      `지난 경기들 다시 보러 간다`,
      `숫자는 거짓말 안 한다`,
      `숫자만 보면 모르는 것도 있음`,
      `기자님 표도 하나 만들어 주세요`,
    ],
  ],
  scorers: (over, about) => {
    const list = listOf(about);
    return [
      [
        list === 'goals' && `이름만 봐도 막기 싫다`,
        `이 선수 경기는 시간 맞춰서 본다`,
        `판타지 팀에 넣어둔 내가 승자`,
        list === 'goals' && `수비수들은 저 이름 꿈에 나오겠다`,
        `개인 순위는 매번 이름이 조금씩 바뀌네`,
        list === 'keepers' && `공격수들이 저 장갑만 보면 한숨 쉬겠다`,
        list === 'assists' && `저 패스면 나도 넣을 수 있을 것 같다 (못 넣음)`,
        list === 'rating' && `매주 저 점수면 기복이라는 말을 모르는 거지`,
      ],
      [
        about?.ours !== true && `우리 선수가 맨 위면 더 좋겠다`,
        list === 'goals' && `패스 넣어준 사람도 기억해 줘라`,
        !over && `이런 순위는 시즌 끝나고 봐야 진짜지`,
        list !== 'rating' && `경기 수까지 같이 봐야 공평하다`,
        `유니폼 마킹 고민되네`,
        list === 'keepers' && `저 골대 앞에서는 공이 길을 잃는다`,
        list === 'assists' && `골 넣은 사람이 밥 사야 되는 거 아니냐`,
        list === 'rating' && `한 경기 반짝하는 거랑은 다른 얘기다`,
        about?.ours === true && `우리 선수 이름이 맨 위에 있으니까 기사가 달게 읽힌다`,
      ],
    ];
  },
  next: () => [
    [
      `벌써 다음 경기냐 숨 좀 돌리자`,
      `선발 명단부터 궁금하다`,
      `상대가 누구든 전날 밤엔 잠이 안 온다`,
      `다음 경기 때 치킨 미리 시켜 놔야지`,
      `그날 약속 있는데 취소 각이다`,
    ],
    [
      `일단 먼저 실점만 하지 말자`,
      `순위 말고 경기력으로 붙어보자`,
      `상대 분석은 감독이 하고 나는 응원이나 한다`,
      `승점 3점 말고는 필요 없다`,
      `누가 됐든 우리 할 것만 하면 된다`,
    ],
  ],
  roundup: (_over, about) => [
    [
      `다른 경기 틀어놨다가 우리 경기 놓칠 뻔`,
      about?.id !== 'goalless' && `하이라이트로 봤는데 재밌더라`,
      `남의 경기는 마음 편하게 볼 수 있어서 좋다`,
      `이런 날은 축구 채널을 못 돌림`,
      `결과만 모아 봐도 한참 걸리네`,
    ],
    [
      `저 결과가 우리한테 좋은 거 맞지?`,
      `저 구장 갔던 사람들 후기 좀`,
      `내 예상은 다 틀렸다. 캡처 안 올리길 잘했음`,
      `우리 말고도 다들 바쁘게 사네`,
      about?.id === 'most-goals' && `저 경기 해설 목소리 다 쉬었더라`,
      `남의 팀 결과 보고 표정 관리하는 중`,
    ],
  ],
};

// ── v13.1.0 the Champions League: a second story for its rounds ───────────────
//
// The league kinds above stay as they are. These four take turns in Europe only, on the news step of
// `computeUclNewsStep`: 1-8 the league phase, 9/10 the play-off legs, 11/12 the round of 16, 13/14 the
// quarter-finals, 15/17 the semi-finals, 18 the final. Angles are only ever added at the end of a list.

export type UclFillerKind = 'ucl-table' | 'ucl-results' | 'ucl-scorers' | 'ucl-next';
export const UCL_FILLER_KINDS: readonly UclFillerKind[] = ['ucl-results', 'ucl-table', 'ucl-next', 'ucl-scorers'];
/** News steps between two stories on the same subject */
export const UCL_FILLER_GAP = 2;

export interface UclFillerInput {
  /** `computeUclNewsStep(ucl)` */
  step: number;
  ucl: UclTournamentState;
  userClubId: string;
  userClubName: string;
  /** Champions League season stats, not the league ones */
  uclPlayerStats: Record<string, PlayerSeasonStats>;
  isAt?: RoundFillerInput['isAt'];
  /** Whether we have ever played this club, in any competition. Missing: nobody knows */
  hasMet?: (clubId: string) => boolean;
  reportText?: RoundFillerInput['reportText'];
}

const DIRECT_PLACES = 8;
const PLAYOFF_PLACES = 24;
const UCL_FIELD = 36;
const KO_ORDER: readonly UclKnockoutStage[] = ['playoff', 'r16', 'qf', 'sf', 'final'];
const KO_NAME: Readonly<Record<UclKnockoutStage, string>> = {
  playoff: '플레이오프',
  r16: '16강',
  qf: '8강',
  sf: '4강',
  final: '결승',
};
/** The news step of the matchday on which a club went out */
const LAST_STEP: Readonly<Partial<Record<UclTournamentState['stage'], number>>> = {
  league_phase: 8,
  playoff: 10,
  r16: 12,
  qf: 14,
  sf: 17,
  final: 18,
};

/** We are through as one of the first eight and the play-offs are on: a matchday without us that is still ours to follow */
export function isUclByeRound(ucl: UclTournamentState, step: number): boolean {
  return (
    !ucl.isDirectR16 &&
    ucl.userParticipated !== false &&
    !ucl.userEliminatedAt &&
    ucl.userLeaguePhaseRank !== null &&
    ucl.userLeaguePhaseRank <= DIRECT_PLACES &&
    (step === 9 || step === 10)
  );
}

/** Nothing more about a tournament that goes on without us; the matchday we went out on is the last one told */
function followsUcl(ucl: UclTournamentState, step: number): boolean {
  if (ucl.userParticipated === false || step < 1) return false;
  return !ucl.userEliminatedAt || LAST_STEP[ucl.userEliminatedAt] === step;
}

interface UclView {
  input: UclFillerInput;
  /** League-phase matches played by everybody (0-8) */
  played: number;
  /** The knockout round and leg just played; undefined during the league phase */
  now?: { stage: UclKnockoutStage; leg: 1 | 2 };
  /** '리그 페이즈 5라운드', '16강 2차전', '결승' */
  label: string;
  badge: string;
  rows: readonly StandingRow[];
  rankOf: (id: string) => number;
  nameOf: (id: string) => string;
  pair: (leftId: string, rightId: string, scoreText: string, badge?: string) => NewsHeroVisualMeta;
  /** The matches of this matchday, ours included */
  matches: readonly UclScore[];
  /** The league-phase order is known */
  ranked: boolean;
}
interface UclScore {
  homeId: string;
  awayId: string;
  hg: number;
  ag: number;
}

function readUcl(input: UclFillerInput): UclView {
  const { ucl, step, userClubId, userClubName } = input;
  const played = Math.min(8, ucl.leaguePhaseRound ?? 0);
  const now: UclView['now'] =
    step <= 8
      ? undefined
      : step >= 18
        ? { stage: 'final', leg: 1 }
        : step >= 15
          ? { stage: 'sf', leg: step === 15 ? 1 : 2 }
          : { stage: KO_ORDER[Math.floor((step - 9) / 2)], leg: step % 2 === 1 ? 1 : 2 };
  const clubs = new Map(ucl.clubs.map((c) => [c.id, c]));
  const rowIndex = new Map(ucl.standings.map((r, i) => [r.teamId, i]));
  const name = (id: string) =>
    id === userClubId ? userClubName : (clubs.get(id)?.name ?? ucl.standings[rowIndex.get(id) ?? -1]?.teamName ?? '');
  const colour = (id: string) => clubs.get(id)?.primaryColor ?? ucl.standings[rowIndex.get(id) ?? -1]?.primaryColor;
  const label = !now
    ? `리그 페이즈 ${played}라운드`
    : now.stage === 'final'
      ? KO_NAME.final
      : `${KO_NAME[now.stage]} ${now.leg}차전`;
  const badge = now ? `UCL ${label}` : `UCL 리그 페이즈 ${played}R`;
  const matches: UclScore[] = !now
    ? ucl.leaguePhaseFixtures.flatMap((f) => {
        const s = f.round === played ? getFixtureScore(f) : null;
        return s ? [{ homeId: f.homeTeamId, awayId: f.awayTeamId, hg: s.homeGoals, ag: s.awayGoals }] : [];
      })
    : (ucl.ties[now.stage] ?? []).flatMap((t) => {
        const r = now.leg === 1 ? t.leg1 : t.leg2;
        return r ? [{ homeId: r.homeTeamId, awayId: r.awayTeamId, hg: r.homeGoals, ag: r.awayGoals }] : [];
      });
  return {
    input,
    played,
    now,
    label,
    badge,
    rows: ucl.standings,
    rankOf: (id) => (rowIndex.get(id) ?? -1) + 1,
    nameOf: name,
    pair: (leftId, rightId, scoreText, own) => ({
      kind: 'derby_clash',
      leftLabel: name(leftId),
      rightLabel: name(rightId),
      leftColor: colour(leftId),
      rightColor: colour(rightId),
      scoreText,
      badgeText: own ?? badge,
    }),
    matches,
    ranked: ucl.standings.length === UCL_FIELD && played >= 1,
  };
}

/** Everything `kind` can say after this matchday. Same order and length every time; `null` where it is not true. */
export function buildUclFillerStories(kind: UclFillerKind, input: UclFillerInput): Array<RoundFillerStory | null> {
  const view = readUcl(input);
  const live = followsUcl(input.ucl, input.step);
  const angles =
    kind === 'ucl-table'
      ? uclTableAngles(view)
      : kind === 'ucl-results'
        ? uclResultAngles(view)
        : kind === 'ucl-scorers'
          ? uclScorerAngles(view)
          : uclNextAngles(view);
  return angles.map(([id, build]) => {
    const draft = live ? build() : null;
    return draft ? { id, ...draft } : null;
  });
}

/** '3점 차입니다' · '승점이 같습니다' */
const gapSentence = (gap: number): string => (gap === 0 ? '승점이 같습니다' : `${gap}점 차입니다`);
/** '첼시를 2-1로 이겼습니다' · '첼시와 1-1로 비겼습니다' · '첼시에 0-1로 졌습니다' */
const resultText = (other: string, us: number, them: number): string =>
  `${us === them ? josa(other, '과/와') : us > them ? josa(other, '을/를') : `${other}에`} ${josa(`${us}-${them}`, '으로/로')} ${us === them ? '비겼습니다' : us > them ? '이겼습니다' : '졌습니다'}`;
const winnersOf = (ties: readonly UclKnockoutTie[] | undefined): string[] =>
  (ties ?? []).flatMap((t) => (t.winnerId ? [t.winnerId] : []));

// ── the 36-club table, then who is left ──────────────────────────────────────

function uclTableAngles(v: UclView): Angle[] {
  const { rows, played, now, nameOf: name, rankOf, pair, input } = v;
  const { ucl, userClubId, userClubName } = input;
  const left = 8 - played;
  /** During the league phase, once a table means something */
  const early = !now && v.ranked && played >= 3 && left > 0;
  /** The evening the order of the 36 is settled */
  const finished = !now && v.ranked && left === 0;
  const badge = `UCL ${played}R 순위표`;
  const [first, second] = rows;
  const eighth = rows[DIRECT_PLACES - 1];
  const ninth = rows[DIRECT_PLACES];
  const lastIn = rows[PLAYOFF_PLACES - 1];
  const firstOut = rows[PLAYOFF_PLACES];
  const rank = rankOf(userClubId);
  const us = rank > 0 ? rows[rank - 1] : undefined;
  const ours = (told: readonly StandingRow[]): string =>
    us && !told.includes(us) && !isPlaceTold(input.reportText, rank, us.points)
      ? ` ${josa(userClubName, '은/는')} ${us.points}점으로 ${rank}위입니다.`
      : '';
  const sole = (value: (r: StandingRow) => number): StandingRow | undefined => {
    const [a, b] = [...rows].sort((x, y) => value(y) - value(x));
    return a && b && value(a) > value(b) ? a : undefined;
  };
  const list = (ids: readonly string[]) => ids.map(name).join(', ');
  const partner = (r: StandingRow) => (r === first ? second : first).teamId;
  const nextStage = now && now.stage !== 'final' ? KO_ORDER[KO_ORDER.indexOf(now.stage) + 1] : undefined;
  /** The second legs are done: these clubs are in the next round */
  const through = now && now.leg === 2 ? winnersOf(ucl.ties[now.stage]) : [];
  /** The clubs of a knockout round in the order of the league phase */
  const field = (stage: UclKnockoutStage) =>
    (ucl.ties[stage] ?? []).flatMap((t) => [t.teamAId, t.teamBId]).filter((id) => rankOf(id) > 0).sort((a, b) => rankOf(a) - rankOf(b));

  return [
    ['ucl-top', () => {
      if (!early) return null;
      const lead = first.points - second.points;
      return {
        headline: lead === 0
          ? `36개 팀 맨 위, ${name(first.teamId)}·${name(second.teamId)} 승점 ${first.points}점`
          : `36개 팀 맨 위는 ${name(first.teamId)}, ${played}경기 승점 ${first.points}점`,
        body: `챔피언스리그 리그 페이즈 ${played}라운드까지 1위는 ${name(first.teamId)}(${first.points}점), 2위는 ${name(second.teamId)}(${second.points}점)입니다. 리그 페이즈는 팀마다 ${left}경기씩 남았습니다.${ours([first, second])}`,
        tag: `UCL 1위 ${name(first.teamId)}`,
        visual: pair(first.teamId, second.teamId, gapText(lead), badge),
      };
    }],
    ['ucl-direct-line', () => {
      if (!early || eighth.points - ninth.points > 3) return null;
      const gap = eighth.points - ninth.points;
      return {
        headline: `16강 직행 마지막 자리, 지금은 ${name(eighth.teamId)}`,
        body: `8위까지는 플레이오프 없이 16강에 갑니다. 지금 8위는 ${name(eighth.teamId)}(${eighth.points}점), 9위 ${josa(name(ninth.teamId), '은/는')} ${gap === 0 ? '승점까지 같습니다' : `${gap}점 뒤에 있습니다`}.${ours([eighth, ninth])}`,
        tag: `8위 ${name(eighth.teamId)} · 9위 ${name(ninth.teamId)}`,
        visual: pair(eighth.teamId, ninth.teamId, gapText(gap), badge),
      };
    }],
    ['ucl-cut-line', () => {
      if (!early || lastIn.points - firstOut.points > 3) return null;
      const gap = lastIn.points - firstOut.points;
      return {
        headline: `24위 ${name(lastIn.teamId)}, 25위 ${name(firstOut.teamId)}… ${gapText(gap)}`,
        body: `25위부터는 플레이오프에도 나가지 못합니다. ${played}라운드가 끝난 지금 그 경계에 ${josa(`${name(lastIn.teamId)}(${lastIn.points}점)`, '과/와')} ${josa(`${name(firstOut.teamId)}(${firstOut.points}점)`, '이/가')} 있습니다.${ours([lastIn, firstOut])}`,
        tag: `플레이오프 경계 · ${gapText(gap)}`,
        visual: pair(lastIn.teamId, firstOut.teamId, gapText(gap), badge),
      };
    }],
    ['ucl-our-place', () => {
      if (!early || !us) return null;
      const mark = rank <= DIRECT_PLACES ? ninth : rank <= PLAYOFF_PLACES ? eighth : lastIn;
      const gap = Math.abs(us.points - mark.points);
      const line =
        rank <= DIRECT_PLACES
          ? `지금대로면 16강 직행이고, 9위 ${josa(name(mark.teamId), '과/와')}는 ${gapSentence(gap)}`
          : rank <= PLAYOFF_PLACES
            ? `지금은 플레이오프 자리이고, 16강에 바로 가는 8위 ${josa(name(mark.teamId), '과/와')}는 ${gapSentence(gap)}`
            : `플레이오프에 나가는 마지막 순위인 24위 ${josa(name(mark.teamId), '과/와')}는 ${gapSentence(gap)}`;
      return {
        headline: `유럽 ${rank}위 ${userClubName}, 리그 페이즈는 ${left}경기 남았다`,
        body: `${josa(userClubName, '은/는')} ${played}경기에서 ${us.points > 0 ? `승점 ${us.points}점을 얻었습니다` : '아직 승점을 얻지 못했습니다'}. ${line}.`,
        tag: `UCL ${rank}위 ${userClubName}`,
        visual: pair(userClubId, mark.teamId, gapText(gap), badge),
      };
    }],
    ['ucl-perfect', () => {
      const perfect = rows.filter((r) => r.played === played && r.won === played);
      if (!early || perfect.length === 0 || perfect.length > 3) return null;
      return {
        headline: perfect.length === 1
          ? `유럽에서 다 이긴 팀은 하나, ${name(perfect[0].teamId)}`
          : `${played}경기를 다 이긴 팀이 유럽에 ${perfect.length}팀 남았다`,
        body: `36개 팀 가운데 리그 페이즈 ${played}경기를 모두 이긴 팀은 ${list(perfect.map((r) => r.teamId))}입니다.${ours(perfect)}`,
        tag: `UCL ${played}전 전승`,
        visual: pair(perfect[0].teamId, perfect[1]?.teamId ?? partner(perfect[0]), `${played}전 전승`, badge),
      };
    }],
    ['ucl-same-points', () => {
      const group = us ? rows.filter((r) => r.points === us.points) : [];
      if (!early || !us || group.length < 3 || us.points === 0) return null;
      const best = rankOf(group[0].teamId);
      const other = group.find((r) => r !== us)!;
      return {
        headline: `승점 ${us.points}점에 ${group.length}팀, ${josa(userClubName, '은/는')} ${rank}위`,
        body: `${played}라운드까지 ${josa(userClubName, '과/와')} 승점이 같은 팀이 ${group.length - 1}팀입니다. 승점은 같아도 순위는 ${best}위부터 ${best + group.length - 1}위까지 벌어집니다. ${userClubName}의 골득실은 ${signed(us.goalDifference)}입니다.`,
        tag: `${us.points}점 동률 ${group.length}팀`,
        visual: pair(userClubId, other.teamId, `${us.points}점 동률`, badge),
      };
    }],
    ['ucl-attack', () => {
      const best = sole((r) => r.goalsFor);
      if (!early || !best || best.goalsFor < 6) return null;
      return {
        headline: `유럽에서 골이 가장 많은 팀은 ${name(best.teamId)}, ${best.goalsFor}골`,
        body: `${josa(name(best.teamId), '이/가')} 리그 페이즈 ${played}경기에서 ${best.goalsFor}골을 넣었습니다. 내준 골은 ${best.goalsAgainst}골, 순위는 ${rankOf(best.teamId)}위입니다.${ours([best])}`,
        tag: `UCL 최다 득점 ${name(best.teamId)}`,
        visual: pair(best.teamId, partner(best), `${best.goalsFor}골`, badge),
      };
    }],
    ['ucl-defence', () => {
      const best = sole((r) => -r.goalsAgainst);
      if (!early || !best) return null;
      return {
        headline: best.goalsAgainst === 0
          ? `아직 한 골도 내주지 않은 팀, ${name(best.teamId)}`
          : `${played}경기 ${best.goalsAgainst}실점, 유럽에서 가장 적은 ${name(best.teamId)}`,
        body: best.goalsAgainst === 0
          ? `챔피언스리그 ${played}라운드까지 실점이 없는 팀은 ${name(best.teamId)} 하나입니다. 성적은 ${recordText(best.won, best.drawn, best.lost)}, 순위는 ${rankOf(best.teamId)}위입니다.${ours([best])}`
          : `리그 페이즈 ${played}라운드까지 36개 팀 가운데 실점이 가장 적은 팀은 ${name(best.teamId)}입니다. 순위는 ${rankOf(best.teamId)}위, 넣은 골은 ${best.goalsFor}골입니다.${ours([best])}`,
        tag: `UCL 최소 실점 ${name(best.teamId)}`,
        visual: pair(best.teamId, partner(best), `${best.goalsAgainst}실점`, badge),
      };
    }],
    ['ucl-winless', () => {
      const none = rows.filter((r) => r.played === played && r.won === 0);
      if (!early || none.length < 2 || (us && us.won === 0)) return null;
      return {
        headline: `${played}라운드가 지나도 첫 승이 없는 팀이 ${none.length}팀`,
        body: `챔피언스리그에서 아직 이기지 못한 팀이 36개 팀 가운데 ${none.length}팀입니다. 순위표 맨 아래에는 승점 ${rows[UCL_FIELD - 1].points}점의 ${josa(name(rows[UCL_FIELD - 1].teamId), '이/가')} 있습니다.${ours([])}`,
        tag: `UCL 첫 승 없는 ${none.length}팀`,
        visual: pair(rows[UCL_FIELD - 1].teamId, first.teamId, `무승 ${none.length}팀`, badge),
      };
    }],
    ['ucl-final-eight', () =>
      finished
        ? {
            headline: `16강에 바로 가는 여덟 팀, 1위는 ${name(first.teamId)}`,
            body: `리그 페이즈가 끝나고 직행 명단이 나왔습니다. 1위부터 ${list(rows.slice(0, DIRECT_PLACES).map((r) => r.teamId))} 순서입니다.`,
            tag: `UCL 리그 페이즈 1위 ${name(first.teamId)}`,
            visual: pair(first.teamId, second.teamId, '16강 직행', 'UCL 리그 페이즈 최종'),
          }
        : null],
    ['ucl-final-cut', () => {
      if (!finished) return null;
      const gap = lastIn.points - firstOut.points;
      return {
        headline: `24위 ${name(lastIn.teamId)} 통과, 25위 ${name(firstOut.teamId)} 탈락`,
        body: `플레이오프 마지막 자리는 승점 ${lastIn.points}점의 ${name(lastIn.teamId)}에 돌아갔습니다. ${gap === 0 ? `25위 ${josa(name(firstOut.teamId), '은/는')} 승점이 같았지만 순위에서 밀렸습니다.` : `25위 ${josa(name(firstOut.teamId), '은/는')} ${gap}점이 모자랐습니다.`}`,
        tag: `플레이오프 막차 ${name(lastIn.teamId)}`,
        visual: pair(lastIn.teamId, firstOut.teamId, gapText(gap), 'UCL 리그 페이즈 최종'),
      };
    }],
    ['ucl-who-is-left', () => {
      if (!nextStage || nextStage === 'final' || through.length < 4) return null;
      return {
        headline: now?.stage === 'playoff'
          ? `플레이오프가 끝났다, 16강에 합류한 ${through.length}팀`
          : `유럽에 남은 팀은 이제 ${through.length}팀, 다음은 ${KO_NAME[nextStage]}`,
        body: `${v.label}까지 모두 끝났습니다. ${KO_NAME[nextStage]}에 오른 팀은 ${list(through)}입니다.`,
        tag: `UCL ${KO_NAME[nextStage]} 진출 ${through.length}팀`,
        visual: pair(through[0], through[1], `${KO_NAME[nextStage]} 진출`),
      };
    }],
    ['ucl-seeds-left', () => {
      if (!v.ranked || !nextStage || (now?.stage !== 'r16' && now?.stage !== 'qf') || through.length < 4) return null;
      const seeds = through.filter((id) => rankOf(id) <= DIRECT_PLACES);
      if (seeds.length === 0) return null;
      return {
        headline: seeds.length === through.length
          ? `${josa(KO_NAME[nextStage], '은/는')} 전부 리그 페이즈 8위 안에 든 팀`
          : `16강 직행 여덟 팀 가운데 ${seeds.length}팀이 ${KO_NAME[nextStage]}에 남았다`,
        body: `리그 페이즈를 8위 안에서 마친 팀 가운데 ${KO_NAME[nextStage]}에 오른 팀은 ${list(seeds)}입니다. ${seeds.length === through.length ? '플레이오프를 거친 팀은 모두 떨어졌습니다.' : `나머지 ${through.length - seeds.length}자리는 플레이오프를 거친 팀이 가져갔습니다.`}`,
        tag: `직행 팀 생존 ${seeds.length}팀`,
        visual: pair(seeds[0], through.find((id) => id !== seeds[0])!, `직행 ${seeds.length}팀 생존`),
      };
    }],
    ['ucl-lowest-left', () => {
      if (!v.ranked || !nextStage || through.length < 2) return null;
      const low = [...through].sort((a, b) => rankOf(b) - rankOf(a))[0];
      if (rankOf(low) < 17) return null;
      return {
        headline: `리그 페이즈 ${rankOf(low)}위 ${name(low)}, ${nextStage === 'final' ? '결승까지' : `${KO_NAME[nextStage]}까지`} 왔다`,
        body: `${KO_NAME[nextStage]}에 오른 팀 가운데 리그 페이즈 순위가 가장 낮은 팀은 ${name(low)}입니다. 여덟 경기 승점은 ${rows[rankOf(low) - 1].points}점이었고, 플레이오프부터 올라왔습니다.`,
        tag: `${rankOf(low)}위에서 ${KO_NAME[nextStage]}`,
        visual: pair(low, through.find((id) => id !== low)!, `리그 페이즈 ${rankOf(low)}위`),
      };
    }],
    ['ucl-field', () => {
      const clubs = now && now.leg === 1 && now.stage !== 'final' ? field(now.stage) : [];
      if (!v.ranked || !now || clubs.length < 4) return null;
      const [high, low] = [clubs[0], clubs[clubs.length - 1]];
      return {
        headline: `${KO_NAME[now.stage]} ${clubs.length}팀, 가장 높은 순위는 ${rankOf(high)}위 ${name(high)}`,
        body: `${KO_NAME[now.stage]}에서 1차전을 치른 ${clubs.length}팀 가운데 리그 페이즈 순위가 가장 높은 팀은 ${rankOf(high)}위 ${name(high)}, 가장 낮은 팀은 ${rankOf(low)}위 ${name(low)}입니다. 2차전이 끝나면 절반만 남습니다.`,
        tag: `UCL ${KO_NAME[now.stage]} ${clubs.length}팀`,
        visual: pair(high, low, `${rankOf(high)}위·${rankOf(low)}위`),
      };
    }],
  ];
}

// ── the other matches of the European matchday ───────────────────────────────

function uclResultAngles(v: UclView): Angle[] {
  const { now, label, badge, matches, nameOf: name, rankOf, pair, played, input } = v;
  const { ucl, userClubId } = input;
  const elsewhere = matches.filter((m) => m.homeId !== userClubId && m.awayId !== userClubId);
  const leaguePhase = !now && v.ranked && matches.length >= 9;
  const line = (m: UclScore) => `${name(m.homeId)} ${m.hg}-${m.ag} ${name(m.awayId)}`;
  const picture = (m: UclScore, text?: string) => pair(m.homeId, m.awayId, text ?? `${m.hg} : ${m.ag}`);
  const soleTop = <T,>(items: readonly T[], value: (x: T) => number): T | undefined => {
    const [a, b] = [...items].sort((x, y) => value(y) - value(x));
    return a !== undefined && (b === undefined || value(a) > value(b)) ? a : undefined;
  };
  const totalGoals = matches.reduce((n, m) => n + m.hg + m.ag, 0);
  const draws = matches.filter((m) => m.hg === m.ag).length;
  const ties = now ? (ucl.ties[now.stage] ?? []).filter((t) => t.teamAId !== userClubId && t.teamBId !== userClubId) : [];
  const nextStage = now && now.stage !== 'final' ? KO_ORDER[KO_ORDER.indexOf(now.stage) + 1] : undefined;
  /** Played-out ties of other clubs, told from the side that went through */
  const settled = now && now.leg === 2
    ? ties.flatMap((t) => {
        if (!t.winnerId || !t.leg1 || !t.leg2) return [];
        const isA = t.winnerId === t.teamAId;
        const lost = t.leg1.homeTeamId === t.winnerId ? t.leg1.homeGoals - t.leg1.awayGoals : t.leg1.awayGoals - t.leg1.homeGoals;
        const first = t.leg1.homeTeamId === t.winnerId ? `${t.leg1.homeGoals}-${t.leg1.awayGoals}` : `${t.leg1.awayGoals}-${t.leg1.homeGoals}`;
        return [{
          tie: t,
          winner: t.winnerId,
          loser: isA ? t.teamBId : t.teamAId,
          agg: isA ? `${t.aggTeamA}-${t.aggTeamB}` : `${t.aggTeamB}-${t.aggTeamA}`,
          margin: Math.abs(t.aggTeamA - t.aggTeamB),
          first,
          firstMargin: lost,
          pens: isA ? `${t.penaltyScoreA}-${t.penaltyScoreB}` : `${t.penaltyScoreB}-${t.penaltyScoreA}`,
        }];
      })
    : [];
  const goesTo = nextStage === 'final' ? '결승' : nextStage ? KO_NAME[nextStage] : '';

  return [
    ['ucl-widest', () => {
      const m = leaguePhase ? soleTop(elsewhere, (x) => Math.abs(x.hg - x.ag)) : undefined;
      if (!m || Math.abs(m.hg - m.ag) < 3) return null;
      const [winner, loser] = m.hg > m.ag ? [m.homeId, m.awayId] : [m.awayId, m.homeId];
      return {
        headline: `유럽 다른 경기: ${line(m)}`,
        body: `${label} 다른 경기 가운데 점수 차가 가장 컸습니다. ${josa(name(winner), '이/가')} ${josa(name(loser), '을/를')} ${Math.abs(m.hg - m.ag)}골 차로 이겼고, 지금 순위는 ${rankOf(winner)}위입니다.`,
        tag: `UCL ${line(m)}`,
        visual: picture(m),
      };
    }],
    ['ucl-most-goals', () => {
      const m = leaguePhase ? soleTop(elsewhere, (x) => x.hg + x.ag) : undefined;
      if (!m || m.hg + m.ag < 5 || Math.abs(m.hg - m.ag) > 2) return null;
      return {
        headline: `${line(m)}, 한 경기에 ${m.hg + m.ag}골`,
        body: `${josa(name(m.homeId), '과/와')} ${josa(name(m.awayId), '이/가')} ${label}에서 ${m.hg + m.ag}골을 주고받았습니다. ${m.hg === m.ag ? '그래도 승점은 1점씩 나눠 가졌습니다.' : `승점 3점은 ${name(m.hg > m.ag ? m.homeId : m.awayId)}의 몫이었습니다.`}`,
        tag: `UCL ${line(m)}`,
        visual: picture(m),
      };
    }],
    ['ucl-totals', () => {
      if (matches.length < 4) return null;
      return {
        headline: `챔피언스리그 ${label}, ${matches.length}경기 ${totalGoals}골`,
        body: `${label} ${matches.length}경기에서 모두 ${totalGoals}골이 나왔습니다. ${draws === 0 ? '비긴 경기는 없었습니다.' : `비긴 경기는 ${draws}경기입니다.`} 경기당 ${(totalGoals / matches.length).toFixed(1)}골입니다.`,
        tag: `${badge} 합계 ${totalGoals}골`,
        visual: picture(elsewhere[0] ?? matches[0], `${totalGoals}골`),
      };
    }],
    ['ucl-leader-match', () => {
      const top = ucl.standings[0];
      const m = leaguePhase && played >= 3 ? elsewhere.find((x) => x.homeId === top.teamId || x.awayId === top.teamId) : undefined;
      if (!m) return null;
      const home = m.homeId === top.teamId;
      const [us, them] = home ? [m.hg, m.ag] : [m.ag, m.hg];
      return {
        headline: `유럽 1위 ${name(top.teamId)}, ${name(home ? m.awayId : m.homeId)}전 ${us}-${them}`,
        body: `36개 팀 맨 위의 ${josa(name(top.teamId), '은/는')} ${label}에서 ${resultText(name(home ? m.awayId : m.homeId), us, them)}. ${played}경기 승점은 ${top.points}점입니다.`,
        tag: `UCL ${line(m)}`,
        visual: picture(m),
      };
    }],
    ['ucl-upset', () => {
      if (!leaguePhase || played < 4) return null;
      const found = elsewhere
        .filter((m) => m.hg !== m.ag)
        .map((m) => (m.hg > m.ag ? { m, w: m.homeId, l: m.awayId } : { m, w: m.awayId, l: m.homeId }))
        .filter((x) => rankOf(x.l) <= DIRECT_PLACES && rankOf(x.w) - rankOf(x.l) >= 12)
        .sort((a, b) => rankOf(b.w) - rankOf(b.l) - (rankOf(a.w) - rankOf(a.l)))[0];
      if (!found) return null;
      const { m, w, l } = found;
      return {
        headline: `${rankOf(w)}위 ${josa(name(w), '이/가')} ${rankOf(l)}위 ${josa(name(l), '을/를')} 잡았다`,
        body: `${label} ${name(m.homeId)}의 안방 경기는 ${josa(`${m.hg}-${m.ag}`, '으로/로')} 끝났습니다. 라운드가 끝난 지금 순위표에서 이긴 팀이 진 팀보다 ${rankOf(w) - rankOf(l)}계단 아래에 있습니다.`,
        tag: `UCL ${line(m)}`,
        visual: picture(m),
      };
    }],
    ['ucl-away-wins', () => {
      const wins = matches.filter((m) => m.ag > m.hg).length;
      const homeWins = matches.length - wins - draws;
      if (!leaguePhase || wins * 2 <= matches.length) return null;
      return {
        headline: `유럽 ${matches.length}경기 가운데 ${wins}경기, 원정팀이 이겼다`,
        body: `${label}에 ${homeWins === 0 ? '안방에서 이긴 팀은 한 팀도 없습니다' : `안방에서 이긴 팀은 ${homeWins}팀입니다`}. 짐을 싸서 떠난 쪽이 ${wins}번 이겼고, ${draws === 0 ? '비긴 경기는 없습니다' : `비긴 경기는 ${draws}경기입니다`}.`,
        tag: `${badge} 원정 ${wins}승`,
        visual: picture(elsewhere[0] ?? matches[0], `원정 ${wins}승`),
      };
    }],
    ['ucl-goalless', () => {
      const blank = elsewhere.filter((m) => m.hg + m.ag === 0);
      if (!leaguePhase || blank.length !== 1) return null;
      const [m] = blank;
      return {
        headline: `${name(m.homeId)}·${name(m.awayId)}, 유럽에서 90분 동안 0-0`,
        body: `${label} 다른 경기 가운데 골이 나오지 않은 곳은 여기뿐입니다. ${josa(name(m.homeId), '은/는')} ${rankOf(m.homeId)}위, ${josa(name(m.awayId), '은/는')} ${rankOf(m.awayId)}위에 있습니다.`,
        tag: `UCL ${line(m)}`,
        visual: picture(m),
      };
    }],
    ['ucl-first-leg-lead', () => {
      if (!now || now.leg !== 1 || !nextStage || now.stage === 'sf') return null;
      const m = soleTop(elsewhere, (x) => Math.abs(x.hg - x.ag));
      if (!m || Math.abs(m.hg - m.ag) < 2) return null;
      const [winner, loser] = m.hg > m.ag ? [m.homeId, m.awayId] : [m.awayId, m.homeId];
      const gap = Math.abs(m.hg - m.ag);
      return {
        headline: `${name(winner)}, ${name(loser)}에 ${gap}골 앞서고 2차전으로`,
        body: `${label} 다른 경기에서 점수 차가 가장 컸습니다. ${name(m.homeId)}의 안방에서 ${josa(`${m.hg}-${m.ag}`, '으로/로')} 끝났고, 2차전은 ${name(m.awayId)}의 안방에서 열립니다.`,
        tag: `${badge} ${line(m)}`,
        visual: picture(m),
      };
    }],
    ['ucl-first-leg-level', () => {
      if (!now || now.leg !== 1 || !nextStage || matches.length < 4 || draws === 0) return null;
      return {
        headline: `${label} ${matches.length}경기 가운데 무승부 ${draws}경기`,
        body: `${KO_NAME[now.stage]} 대진 ${matches.length}개 가운데 ${draws}개는 1차전에서 앞선 팀이 없습니다. 이 대진은 2차전을 이기는 팀이 ${goesTo}에 갑니다.`,
        tag: `${badge} 무승부 ${draws}`,
        visual: picture(elsewhere.find((m) => m.hg === m.ag) ?? elsewhere[0] ?? matches[0]),
      };
    }],
    ['ucl-turned', () => {
      const s = [...settled].filter((x) => x.firstMargin < 0 && x.tie.decidedBy !== 'penalties').sort((a, b) => a.firstMargin - b.firstMargin)[0];
      if (!s || !nextStage) return null;
      return {
        headline: `1차전 ${s.first} 패배 뒤집고, ${name(s.winner)} ${goesTo}행`,
        body: `${josa(name(s.winner), '은/는')} 1차전을 지고도 2차전을 이겨 합계 ${josa(s.agg, '으로/로')} 올라갔습니다. ${josa(name(s.loser), '은/는')} 먼저 이기고도 ${KO_NAME[s.tie.stage]}에서 대회를 마쳤습니다.`,
        tag: `${name(s.winner)} 합계 ${s.agg}`,
        visual: pair(s.winner, s.loser, `합계 ${s.agg}`),
      };
    }],
    ['ucl-pens', () => {
      const s = settled.find((x) => x.tie.decidedBy === 'penalties' && x.tie.penaltyScoreA !== undefined && x.tie.penaltyScoreB !== undefined);
      if (!s || !nextStage) return null;
      return {
        headline: `${name(s.winner)}, 승부차기 ${josa(s.pens, '으로/로')} ${goesTo}행`,
        body: `${josa(name(s.loser), '과/와')} 두 경기에 연장까지 치렀는데도 합계 ${s.agg}, 승부가 나지 않았습니다. 승부차기에서 이긴 ${josa(name(s.winner), '이/가')} ${goesTo}에 갑니다.`,
        tag: `승부차기 ${s.pens}`,
        visual: pair(s.winner, s.loser, `승부차기 ${s.pens}`),
      };
    }],
    ['ucl-extra-time', () => {
      const s = settled.find((x) => x.tie.decidedBy === 'et');
      if (!s || !nextStage) return null;
      return {
        headline: `${name(s.winner)}·${name(s.loser)}, 연장까지 가서 합계 ${s.agg}`,
        body: `${josa(name(s.winner), '과/와')} ${josa(name(s.loser), '은/는')} ${label} 90분이 끝날 때까지 합계가 같았습니다. 연장에서 앞선 ${josa(name(s.winner), '이/가')} ${goesTo}에 올랐습니다.`,
        tag: `연장 끝 합계 ${s.agg}`,
        visual: pair(s.winner, s.loser, `합계 ${s.agg}`),
      };
    }],
    ['ucl-aggregate', () => {
      const s = settled.length >= 3 ? soleTop(settled, (x) => x.margin) : undefined;
      if (!s || s.margin < 3 || !nextStage) return null;
      return {
        headline: `${name(s.winner)}, ${josa(name(s.loser), '을/를')} 합계 ${josa(s.agg, '으로/로')} 넘고 ${goesTo}행`,
        body: `${KO_NAME[s.tie.stage]} 다른 대진 가운데 합계 점수 차가 가장 컸습니다. ${name(s.winner)} 쪽에서 본 1차전 점수는 ${s.first}, 두 경기를 더하면 ${s.margin}골 차입니다.`,
        tag: `${name(s.winner)} 합계 ${s.agg}`,
        visual: pair(s.winner, s.loser, `합계 ${s.agg}`),
      };
    }],
    ['ucl-other-semi', () => {
      const m = now?.stage === 'sf' && now.leg === 1 && elsewhere.length === 1 ? elsewhere[0] : undefined;
      if (!m) return null;
      return {
        headline: `반대편 4강 1차전, ${line(m)}`,
        body: `${josa(name(m.homeId), '과/와')} ${name(m.awayId)}의 4강 1차전은 ${josa(`${m.hg}-${m.ag}`, '으로/로')} 끝났습니다. ${m.hg === m.ag ? '2차전을 이기는 팀이 결승에 갑니다.' : `2차전은 ${name(m.awayId)}의 안방에서 열립니다.`}`,
        tag: `UCL 4강 ${line(m)}`,
        visual: picture(m),
      };
    }],
    ['ucl-other-finalist', () => {
      const s = now?.stage === 'sf' && settled.length === 1 ? settled[0] : undefined;
      if (!s) return null;
      return {
        headline: `반대편 결승 진출팀은 ${name(s.winner)}`,
        body: `${josa(name(s.winner), '은/는')} 4강에서 ${s.tie.decidedBy === 'penalties' ? josa(name(s.loser), '과/와') : josa(name(s.loser), '을/를')} 합계 ${josa(s.agg, '으로/로')} ${s.tie.decidedBy === 'penalties' ? '맞선 끝에 승부차기에서 이겼습니다' : '넘었습니다'}.${v.ranked ? ` 리그 페이즈 순위는 ${rankOf(s.winner)}위였습니다.` : ''}`,
        tag: `UCL 결승 진출 ${name(s.winner)}`,
        visual: pair(s.winner, s.loser, `합계 ${s.agg}`),
      };
    }],
  ];
}

// ── who scores in Europe ─────────────────────────────────────────────────────

function uclScorerAngles(v: UclView): Angle[] {
  const { now, label, played, nameOf: name, input } = v;
  const { ucl, step, userClubId, userClubName, uclPlayerStats } = input;
  const over = step >= 18;
  const inEurope = new Set(ucl.clubs.map((c) => c.id));
  const pool = Object.values(uclPlayerStats).filter((s) => s.appearances > 0 && inEurope.has(s.teamId));
  const top = (value: (s: PlayerSeasonStats) => number) =>
    [...pool].sort((a, b) => value(b) - value(a) || a.playerId.localeCompare(b.playerId)).slice(0, 4);
  const goals = top((s) => s.goals);
  const assists = top((s) => s.assists);
  const badge = over ? 'UCL 개인 순위 최종' : 'UCL 개인 순위';
  const until = over ? '결승까지' : `${label}까지`;
  const picture = (s: PlayerSeasonStats, statChip: string): NewsHeroVisualMeta => ({
    ...playerVisual(s, badge),
    leftLabel: name(s.teamId),
    statChip,
  });
  const most = now ? played + 2 : played;
  const ours = (s: PlayerSeasonStats): Pick<RoundFillerStory, 'ours'> => (s.teamId === userClubId ? { ours: true } : {});

  return [
    ['ucl-goals', () => {
      const [a, b, c] = goals;
      if (!c || a.goals < 3 || a.goals === b.goals) return null;
      return {
        ...ours(a),
        headline: `챔피언스리그 득점 1위 ${a.playerName}, ${a.goals}골`,
        body: `${until} 유럽에서 골이 가장 많은 선수는 ${name(a.teamId)}의 ${a.playerName}입니다. 그 뒤는 ${b.playerName}(${b.goals}골), ${c.playerName}(${c.goals}골) 순서입니다.`,
        tag: `UCL 득점 1위 ${a.playerName}`,
        visual: picture(a, `${a.goals}골`),
      };
    }],
    ['ucl-goals-level', () => {
      const [a, b, c] = goals;
      if (!c || a.goals < 3 || a.goals !== b.goals || b.goals === c.goals) return null;
      return {
        ...ours(a.teamId === userClubId ? a : b),
        headline: `${a.playerName}·${b.playerName}, 유럽 득점 공동 1위`,
        body: `${name(a.teamId)}의 ${josa(a.playerName, '과/와')} ${name(b.teamId)}의 ${josa(b.playerName, '이/가')} ${until} ${a.goals}골씩 넣었습니다. ${a.appearances === b.appearances ? `둘 다 ${a.appearances}경기에 나왔습니다.` : `출전은 각각 ${a.appearances}경기와 ${b.appearances}경기입니다.`}`,
        tag: `UCL 득점 공동 1위 ${a.goals}골`,
        visual: picture(a, `${a.goals}골`),
      };
    }],
    ['ucl-assists', () => {
      const [a, b] = assists;
      if (!b || a.assists < 3 || a.assists === b.assists) return null;
      return {
        ...ours(a),
        headline: `유럽 도움 1위는 ${name(a.teamId)}의 ${a.playerName}`,
        body: `${josa(a.playerName, '이/가')} 챔피언스리그 ${a.appearances}경기에서 도움 ${a.assists}개를 올렸습니다. ${josa(`${b.playerName}(${b.assists}개)`, '이/가')} 다음이고, ${a.goals > 0 ? `골까지 더하면 ${goalAssistText(a.goals, a.assists)}입니다` : '1위의 골은 아직 없습니다'}.`,
        tag: `UCL 도움 1위 ${a.playerName}`,
        visual: picture(a, `${a.assists}도움`),
      };
    }],
    ['ucl-rating', () => {
      const [a, b] = pool
        .filter((s) => s.appearances >= Math.max(3, Math.ceil(most * 0.6)))
        .sort((x, y) => y.avgRating - x.avgRating || x.playerId.localeCompare(y.playerId));
      if (!b || a.avgRating.toFixed(2) === b.avgRating.toFixed(2)) return null;
      return {
        ...ours(a),
        headline: `챔피언스리그 평균 평점 1위, ${a.playerName} ${a.avgRating.toFixed(2)}`,
        body: `${name(a.teamId)}의 ${josa(a.playerName, '이/가')} ${a.appearances}경기 평균 ${josa(a.avgRating.toFixed(2), '으로/로')} 꾸준히 나온 선수 중 맨 위에 있습니다. 2위는 ${name(b.teamId)}의 ${b.playerName}(${b.avgRating.toFixed(2)})입니다.`,
        tag: `UCL 평점 1위 ${a.playerName}`,
        visual: { ...picture(a, `평점 ${a.avgRating.toFixed(2)}`), kind: 'wonderkid_rising' },
      };
    }],
    ['ucl-keepers', () => {
      const [a, b] = top((s) => (s.position === 'GK' ? s.cleanSheets : -1));
      if (!b || a.position !== 'GK' || a.cleanSheets < 3 || (b.position === 'GK' && a.cleanSheets === b.cleanSheets)) return null;
      return {
        ...ours(a),
        headline: `유럽 무실점 1위 골키퍼 ${a.playerName}, ${a.cleanSheets}경기`,
        body: `${name(a.teamId)}의 ${josa(a.playerName, '이/가')} 챔피언스리그 ${a.appearances}경기 가운데 ${a.cleanSheets}경기를 실점 없이 마쳤습니다.${b.position === 'GK' && b.cleanSheets > 0 ? ` 다음은 ${name(b.teamId)}의 ${b.playerName}(${b.cleanSheets}경기)입니다.` : ''}`,
        tag: `UCL 무실점 ${a.cleanSheets}경기`,
        visual: { ...picture(a, `무실점 ${a.cleanSheets}경기`), kind: 'gk_heroics' },
      };
    }],
    ['ucl-our-scorer', () => {
      const [best] = goals;
      const a = topScorerOf(userClubId, input.uclPlayerStats, input.isAt);
      // goals he scored for another club in this competition would make the gap to the top wrong
      if (!a || a.goals < 2 || input.uclPlayerStats[a.playerId]?.goals !== a.goals) return null;
      const more = pool.filter((s) => s.goals > a.goals).length;
      return {
        ...ours(a),
        headline: `${userClubName}의 유럽 득점 1위는 ${a.playerName}, ${a.goals}골`,
        body: `${josa(a.playerName, '은/는')} 챔피언스리그 ${a.appearances}경기에서 ${josa(goalAssistText(a.goals, a.assists), '을/를')} 기록했습니다. ${more === 0 ? '대회 전체에서도 이보다 많이 넣은 선수는 없습니다.' : `대회 득점 1위 ${best.playerName}(${best.goals}골)까지는 ${best.goals - a.goals}골 차입니다.`}`,
        tag: `${userClubName} UCL 득점 1위 ${a.playerName}`,
        visual: picture(a, goalAssistText(a.goals, a.assists)),
      };
    }],
    ['ucl-scorer-out', () => {
      const [a, b] = goals;
      if (!now || now.leg !== 2 || !b || a.goals < 4 || a.goals === b.goals || a.teamId === userClubId) return null;
      const alive = new Set([
        ...winnersOf(ucl.ties[now.stage]),
        ...(now.stage === 'playoff' ? v.rows.slice(0, DIRECT_PLACES).map((r) => r.teamId) : []),
      ]);
      if (alive.size === 0 || alive.has(a.teamId)) return null;
      return {
        headline: `득점 1위 ${a.playerName}, 소속팀은 이미 탈락`,
        body: `${a.goals}골로 챔피언스리그 득점 1위인 ${josa(a.playerName, '은/는')} 더 넣을 경기가 없습니다. ${josa(name(a.teamId), '이/가')} 떨어졌기 때문입니다. 2위 ${b.playerName}의 기록은 ${b.goals}골입니다.`,
        tag: `UCL 득점 1위 ${a.playerName}`,
        visual: picture(a, `${a.goals}골`),
      };
    }],
  ];
}

// ── the next European match ──────────────────────────────────────────────────

function uclNextAngles(v: UclView): Angle[] {
  const { played, rows, rankOf, nameOf: name, pair, input } = v;
  const { ucl, step, userClubId, userClubName, uclPlayerStats } = input;
  const alive = !ucl.userEliminatedAt && step < 18;
  const involves = (f: { homeTeamId: string; awayTeamId: string }, id: string) => f.homeTeamId === id || f.awayTeamId === id;
  const fixture = alive && step < 8 && v.ranked
    ? ucl.leaguePhaseFixtures.find((f) => f.round === played + 1 && !f.played && involves(f, userClubId))
    : undefined;
  const tie = alive && step >= 8
    ? KO_ORDER.flatMap((s) => ucl.ties[s] ?? []).find((t) => !t.winnerId && (t.teamAId === userClubId || t.teamBId === userClubId))
    : undefined;
  const oppId = fixture
    ? fixture.homeTeamId === userClubId ? fixture.awayTeamId : fixture.homeTeamId
    : tie
      ? tie.teamAId === userClubId ? tie.teamBId : tie.teamAId
      : '';
  const opp = rankOf(oppId) > 0 ? rows[rankOf(oppId) - 1] : undefined;
  const us = rankOf(userClubId) > 0 ? rows[rankOf(userClubId) - 1] : undefined;
  const oppName = name(oppId);
  const secondLeg = Boolean(tie?.leg1);
  // team B hosts the first leg, team A the second; a final belongs to nobody
  const atHome = fixture ? fixture.homeTeamId === userClubId : tie ? (tie.teamAId === userClubId) === secondLeg : false;
  const neutral = tie?.stage === 'final';
  const where = neutral ? '중립 경기장' : atHome ? '안방' : '원정';
  const stage = tie ? KO_NAME[tie.stage] : '';
  const badge = fixture ? `UCL ${played + 1}R ${where}` : neutral ? 'UCL 결승' : `UCL ${stage} ${secondLeg ? 2 : 1}차전`;
  const tag = fixture ? `UCL ${played + 1}R 상대 ${oppName}` : `UCL ${stage} 상대 ${oppName}`;
  const ranks = opp && us ? `${rankOf(userClubId)}위·${rankOf(oppId)}위` : stage;
  const picture = (text: string) => pair(userClubId, oppId, text, badge);
  /** How they reached this round, when it was not the draw that put us together */
  const previous = tie ? KO_ORDER[KO_ORDER.indexOf(tie.stage) - 1] : undefined;
  const lastTie = previous ? (ucl.ties[previous] ?? []).find((t) => t.winnerId === oppId) : undefined;
  const beaten = lastTie ? (lastTie.teamAId === oppId ? lastTie.teamBId : lastTie.teamAId) : '';
  const theirAgg = lastTie
    ? lastTie.teamAId === oppId ? `${lastTie.aggTeamA}-${lastTie.aggTeamB}` : `${lastTie.aggTeamB}-${lastTie.aggTeamA}`
    : '';
  const originOf = (id: string) => ucl.teams?.find((t) => t.club.id === id)?.originLeagueId;
  const compatriots = originOf(oppId) !== undefined && originOf(oppId) !== 'other' && originOf(oppId) === originOf(userClubId);
  const trip = Boolean(fixture || tie) && !atHome && !compatriots;
  const metThisSeason =
    secondLeg || ucl.leaguePhaseFixtures.some((f) => involves(f, userClubId) && involves(f, oppId) && getFixtureScore(f) !== null);
  const flags: Pick<RoundFillerStory, 'trip' | 'compatriots' | 'strangers'> =
    fixture || tie
      ? {
          ...(trip ? { trip } : {}),
          ...(compatriots ? { compatriots } : {}),
          // nobody practises the name of a club from his own league, or of one we have met
          ...(!compatriots && !metThisSeason && input.hasMet?.(oppId) === false ? { strangers: true } : {}),
        }
      : {};

  const angles: Angle[] = [
    ['ucl-next-who', () =>
      fixture && opp && played >= 2
        ? {
            headline: `챔피언스리그 다음 상대는 ${rankOf(oppId)}위 ${oppName}`,
            body: `${josa(userClubName, '은/는')} 리그 페이즈 ${played + 1}라운드를 ${atHome ? '안방에서' : '원정으로'} 치릅니다. 상대 ${josa(oppName, '은/는')} ${played}경기 승점 ${opp.points}점으로 36개 팀 중 ${rankOf(oppId)}위입니다.`,
            tag,
            visual: picture(ranks),
          }
        : null],
    ['ucl-next-record', () =>
      fixture && opp && opp.played >= 2 && opp.won + opp.drawn + opp.lost === opp.played
        ? {
            headline: `유럽에서 만날 ${oppName}, 지금까지 ${recordText(opp.won, opp.drawn, opp.lost)}`,
            body: `다음 상대 ${josa(oppName, '은/는')} 챔피언스리그 ${opp.played}경기에서 ${opp.goalsFor}골을 넣고 ${opp.goalsAgainst}골을 내줬습니다. ${userClubName}의 ${played + 1}라운드는 ${where} 경기입니다.`,
            tag,
            visual: picture(recordText(opp.won, opp.drawn, opp.lost)),
          }
        : null],
    ['ucl-next-last-result', () => {
      const f = fixture ? ucl.leaguePhaseFixtures.find((x) => x.round === played && involves(x, oppId)) : undefined;
      const s = f ? getFixtureScore(f) : null;
      if (!f || !s || involves(f, userClubId)) return null;
      const home = f.homeTeamId === oppId;
      const [their, other] = home ? [s.homeGoals, s.awayGoals] : [s.awayGoals, s.homeGoals];
      const third = name(home ? f.awayTeamId : f.homeTeamId);
      return {
        headline: `다음에 만날 ${oppName}, ${played}라운드는 ${third}전 ${their}-${other}`,
        body: `${josa(oppName, '은/는')} ${played}라운드에서 ${resultText(third, their, other)}. ${played + 1}라운드 ${userClubName}전은 ${atHome ? '원정으로' : '안방에서'} 치릅니다.`,
        tag,
        visual: picture(ranks),
      };
    }],
    ['ucl-next-scorer', () => {
      if (!fixture && !tie) return null;
      const a = topScorerOf(oppId, uclPlayerStats, input.isAt);
      if (!a || a.goals < 2) return null;
      return {
        headline: `${oppName}전, 이름 하나만 외운다면 ${a.playerName}`,
        body: `${josa(a.playerName, '은/는')} 챔피언스리그 ${a.appearances}경기에서 ${a.goals}골로 ${oppName} 안에서 가장 많이 넣었습니다. 이번에는 ${userClubName} 수비가 맡아야 할 선수입니다.`,
        tag,
        // a long name would push the number out of the caption
        visual: picture(a.playerName.length <= 8 ? `${a.playerName} ${a.goals}골` : ranks),
      };
    }],
    ['ucl-next-level', () => {
      if (!fixture || !opp || !us || played < 3) return null;
      const gap = Math.abs(us.points - opp.points);
      // up to two points apart the winner is above the loser for certain
      if (gap > 2) return null;
      return {
        headline: `유럽 ${rankOf(userClubId)}위와 ${rankOf(oppId)}위, ${played + 1}라운드에서 만난다`,
        body: `${josa(`${userClubName}(${us.points}점)`, '과/와')} ${josa(`${oppName}(${opp.points}점)`, '은/는')} ${gapSentence(gap)}. ${atHome ? userClubName : oppName}의 안방에서 만나고, 이기는 팀이 순위표에서 상대 위에 서게 됩니다.`,
        tag,
        visual: picture(gapText(gap)),
      };
    }],
    ['ucl-second-leg', () => {
      if (!tie?.leg1 || neutral) return null;
      const home = tie.leg1.homeTeamId === userClubId;
      const [u, t] = home ? [tie.leg1.homeGoals, tie.leg1.awayGoals] : [tie.leg1.awayGoals, tie.leg1.homeGoals];
      const nextStage = KO_NAME[KO_ORDER[KO_ORDER.indexOf(tie.stage) + 1]];
      return {
        headline: u === t
          ? `1차전은 ${u}-${t}, ${nextStage}행은 ${where} 2차전에 달렸다`
          : u > t
            ? `${u - t}골 앞선 ${userClubName}, 남은 90분은 ${where}`
            : `${t - u}골 뒤진 ${userClubName}, 2차전은 ${where}`,
        body: `${josa(userClubName, '은/는')} ${stage} 1차전에서 ${resultText(oppName, u, t)}. 2차전은 ${where} 경기이고, 두 경기 골을 더해 ${nextStage}에 갈 팀을 정합니다.`,
        tag,
        visual: picture(`1차전 ${u}-${t}`),
      };
    }],
    ['ucl-next-stage', () => {
      if (!tie || secondLeg || neutral) return null;
      const path = lastTie && previous
        ? `${KO_NAME[previous]}에서 ${lastTie.decidedBy === 'penalties' ? josa(name(beaten), '과/와') : josa(name(beaten), '을/를')} 합계 ${josa(theirAgg, '으로/로')} ${lastTie.decidedBy === 'penalties' ? '맞선 뒤 승부차기에서 이기고' : '넘고'} 올라왔습니다`
        : opp
          ? `리그 페이즈를 ${rankOf(oppId)}위로 마쳤습니다`
          : '';
      if (!path) return null;
      return {
        headline: `${stage} 상대는 ${oppName}, 1차전은 ${where}`,
        body: `${josa(userClubName, '이/가')} ${stage}에서 ${josa(oppName, '과/와')} 두 번 만납니다. ${josa(oppName, '은/는')} ${path}. 1차전은 ${where}, 2차전은 ${atHome ? '원정' : '안방'}입니다.`,
        tag,
        visual: picture(ranks),
      };
    }],
    ['ucl-next-phase-record', () => {
      if (!tie || !opp || !us || !v.ranked || opp.played !== 8 || opp.won + opp.drawn + opp.lost !== 8) return null;
      return {
        headline: `${stage}에서 만나는 ${oppName}, 리그 페이즈는 ${recordText(opp.won, opp.drawn, opp.lost)}`,
        body: `${oppName}의 리그 페이즈 여덟 경기 기록은 ${opp.goalsFor}득점 ${opp.goalsAgainst}실점입니다. 같은 여덟 경기에서 ${josa(userClubName, '은/는')} ${us.goalsFor}골을 넣고 ${us.goalsAgainst}골을 내줬습니다.`,
        tag,
        visual: picture(ranks),
      };
    }],
    ['ucl-met-before', () => {
      const f = tie && !secondLeg ? ucl.leaguePhaseFixtures.find((x) => involves(x, userClubId) && involves(x, oppId)) : undefined;
      const s = f ? getFixtureScore(f) : null;
      if (!f || !s) return null;
      const home = f.homeTeamId === userClubId;
      const [u, t] = home ? [s.homeGoals, s.awayGoals] : [s.awayGoals, s.homeGoals];
      return {
        headline: `${josa(oppName, '과/와')} 또 만난다, 리그 페이즈에서는 ${u}-${t}`,
        body: `${josa(userClubName, '은/는')} 이번 대회 ${f.round}라운드에서 ${resultText(oppName, u, t)}. 그때는 ${home ? '안방' : '원정'} 경기였고, ${stage}에서 두 팀이 다시 만납니다.`,
        tag,
        visual: picture(`리그 페이즈 ${u}-${t}`),
      };
    }],
    ['ucl-bye', () => {
      const rank = rankOf(userClubId);
      if (!alive || tie || step < 8 || step > 9 || !v.ranked || rank < 1 || rank > DIRECT_PLACES) return null;
      return {
        headline: `${userClubName}의 16강 상대, 아직 빈칸이다`,
        body: `리그 페이즈를 ${rank}위로 마친 ${josa(userClubName, '은/는')} 플레이오프를 치르지 않습니다. 16강 상대는 플레이오프를 넘은 여덟 팀 가운데 한 팀입니다.`,
        tag: `${userClubName} 16강 직행`,
        visual: { kind: 'tactical_bigmatch', leftLabel: userClubName, leftColor: us?.primaryColor, statChip: '16강 직행', badgeText: `UCL 리그 페이즈 ${rank}위` },
      };
    }],
    ['ucl-final-opponent', () => {
      if (!tie || !neutral || !lastTie) return null;
      return {
        headline: `결승에서 기다리는 ${oppName}, 4강 합계는 ${theirAgg}`,
        body: `${josa(oppName, '은/는')} 4강에서 ${josa(name(beaten), '과/와')} 만나 ${lastTie.decidedBy === 'penalties' ? '승부차기 끝에 올라왔습니다' : `합계 ${josa(theirAgg, '으로/로')} 이겼습니다`}. 결승은 중립 경기장에서 한 번만 치릅니다.`,
        tag,
        visual: picture('결승'),
      };
    }],
  ];
  return angles.map(([id, build]): Angle => [id, () => {
    const draft = build();
    return draft && { ...draft, ...flags };
  }]);
}

/** Two fan comments per European subject. `knockout`: the 36-club table is behind us; `over`: no European match is left. */
export const UCL_FILLER_COMMENTS: Record<
  UclFillerKind,
  (
    over: boolean,
    knockout: boolean,
    /** `isUclByeRound`: we did not play, and the opponent is not known yet */
    bye: boolean,
    about?: FillerSubject,
  ) => readonly [ReadonlyArray<string | false>, ReadonlyArray<string | false>]
> = {
  'ucl-table': (_over, knockout) => [
    [
      !knockout && `36팀짜리 순위표라 엄지손가락이 아프다`,
      !knockout && `아래로 내리다가 지하철 한 정거장 지나침`,
      `이름만 읽어도 배부른 명단이네`,
      `벽에 붙여놓고 형광펜으로 칠하는 중`,
      `우리 이름 있는지부터 확인했다`,
      knockout && `남은 팀보다 떨어진 팀 이름이 더 무섭다`,
    ],
    [
      !knockout && `몇 위까지 올라가는지 아직도 헷갈림`,
      !knockout && `승점 1점에 몇 칸씩 움직이네`,
      `리그 순위표랑 번갈아 보니까 눈이 바쁘다`,
      `엄마가 이건 무슨 전화번호부냐고 하심`,
      knockout && `대진표 오른쪽 끝까지 갈 팀 하나 찍어본다`,
      `모르는 팀 이름 하나 검색하고 왔다`,
    ],
  ],
  'ucl-results': (_over, knockout, bye, about) => [
    [
      !about?.id.startsWith('ucl-other-') && `새벽에 화면 네 개 띄워놓고 봤다`,
      !bye && `우리 경기 보느라 저건 아침에 알았네`,
      bye && `우리 쉬는 날이라 남의 경기만 네 시간 봤다`,
      `출근길에 결과만 훑는데 하품이 먼저 나온다`,
      `결과 다 맞힌다던 친구가 오늘 말이 없다`,
      knockout && `남의 대진이라 팝콘 먹으면서 봤음`,
    ],
    [
      `경기 다음 날 회사에 다크서클이 단체로 있던데`,
      `아침에 결과부터 보다가 양말 짝짝이로 신고 나옴`,
      `알람 맞춰놓고 다른 경기를 틀었네 나`,
      `커피 두 잔째인데 아직 하이라이트 절반 남음`,
      !knockout && `경기가 하도 많아서 하이라이트도 순번 정해서 본다`,
    ],
  ],
  'ucl-scorers': (over, _knockout, _bye, about) => {
    const list = listOf(about);
    return [
      [
        `유럽 와서도 똑같이 하는 사람이 있네`,
        `저 이름은 우리 할머니도 아신다`,
        `리그 기록이랑 나란히 놓고 보면 더 웃김`,
        list === 'goals' && `별 달린 공은 더 가볍냐`,
        over && `최종 기록이면 이제 못 뒤집네`,
        list === 'keepers' && `실점이 없으니까 하이라이트도 짧겠다`,
        list === 'assists' && `받아먹기만 하면 되는 공을 주는 사람이 제일 무섭다`,
        list === 'rating' && `평점 주는 사람도 저 이름은 외웠겠다`,
      ],
      [
        list === 'goals' && `이 선수 나오는 날은 골키퍼가 제일 바쁘다`,
        !over && `대회 끝날 때 이 순위 그대로일 리가 없다`,
        `축구 게임 켜면 꼭 이 선수부터 고른다`,
        `기록표 열면 우리 선수 이름부터 찾음`,
        `영상 세 개 연달아 봤더니 새벽 두 시`,
        list === 'keepers' && `우리 집 현관도 저 사람한테 맡기고 싶다`,
        list === 'keepers' && `점수판 담당자가 제일 좋아하는 골키퍼`,
        list === 'assists' && `저런 동료 하나 있으면 나도 조기축구 득점왕이다`,
        list === 'rating' && `내 인사 고과도 저랬으면`,
      ],
    ];
  },
  'ucl-next': (_over, knockout, bye, about) => [
    [
      about?.trip === true && `여권 만료일부터 확인했다`,
      `그날 연차 내면 팀장님이 다 아실 듯`,
      about?.strangers === true && `상대 팀 이름 발음부터 연습 중`,
      `낮잠 자둘 시간 계산해 놨음`,
      knockout && `대진표 보고 물 한 잔 마셨다`,
      bye && `쉬는 날인데 중계는 우리가 제일 열심히 봄`,
      `알람 두 개 맞추고 하나는 옆방에 숨겨 놨다`,
      about?.compatriots === true && `유럽까지 나가서 또 저 팀이냐. 여행 온 기분이 안 난다`,
    ],
    [
      !bye && `저 팀 유니폼 색이 예뻐서 더 얄밉다`,
      `그 시간에 치킨집이 문을 열어야 말이지`,
      !bye && `상대 분석한다고 켰다가 그 팀 응원가 듣고 있음`,
      `새벽 경기면 이어폰 필수. 옆방에 부모님 계심`,
      knockout && !bye && `이런 상대는 두 번 봐도 떨린다`,
      bye && `우리 경기가 없으니까 저녁이 텅 비었네`,
      bye && `푹 쉬고 나온 팀이 첫 경기 버벅대는 거 많이 봤는데`,
    ],
  ],
};
