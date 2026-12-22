import type { NewsHeroVisualMeta } from '../types/dynasty';
import type { Fixture, PlayerSeasonStats, StandingRow } from '../types/league';
import { getFixtureScore } from '../utils/fixtureScore';
import { goalAssistText } from '../utils/goalAssistText';
import { josa } from '../utils/josa';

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
  /** Our rank before this round was played, when the scores are known */
  prevUserRank?: number;
}

export interface RoundFillerStory {
  /** Names the angle: two stories with the same id say the same kind of thing */
  id: string;
  headline: string;
  body: string;
  tag: string;
  visual: NewsHeroVisualMeta;
}

type Draft = Omit<RoundFillerStory, 'id'>;
type Angle = readonly [id: string, build: () => Draft | null];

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
    userRow && !told.includes(userRow)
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
      if (over || !userRow || !prevUserRank || prevUserRank === rank) return null;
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
      if (up <= 0 || down <= 0) return null;
      return {
        headline: `${rank}위 ${userClubName}, 위로 ${up}점 아래로 ${down}점`,
        body: `승점 ${userRow.points}점의 ${josa(userClubName, '은/는')} ${rank}위입니다. ${rank - 1}위 ${josa(name(above), '이/가')} ${up}점 앞에, ${rank + 1}위 ${josa(name(below), '이/가')} ${down}점 뒤에 있습니다.`,
        tag: `${userClubName} ${rank}위`,
        visual: clubPair(above, userRow, input, gapText(up), badge),
      };
    }],
    ['our-europe', () => {
      const inside = standings[EUROPE_PLACES - 1];
      if (over || !userRow || rank <= EUROPE_PLACES || !inside) return null;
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
  const mates = Object.values(allPlayerStats).filter((s) => s.teamId === userClubId);
  const sole = (value: (s: PlayerSeasonStats) => number): PlayerSeasonStats | undefined => {
    const [a, b] = [...mates].sort((x, y) => value(y) - value(x));
    return a && b && value(a) > value(b) ? a : undefined;
  };

  return [
    ['season', () =>
      row && counted
        ? {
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
      const top = sole((s) => s.goals);
      if (!top || top.goals < 3) return null;
      const passer = sole((s) => s.assists);
      return {
        headline: `${userClubName} 팀 내 득점 1위는 ${top.playerName}, ${top.goals}골`,
        body: `${userClubName}에서 골을 가장 많이 넣은 선수는 ${top.playerName}(${top.goals}골)입니다.${passer && passer.assists >= 2 ? (passer === top ? ` 도움도 ${passer.assists}개로 팀에서 가장 많습니다.` : ` 도움은 ${josa(`${passer.playerName}(${passer.assists}개)`, '이/가')} 가장 많습니다.`) : ` ${top.appearances}경기에 나왔습니다.`}`,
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

  return [
    ['goals', () => {
      const [a, b, c] = goals;
      if (!c || a.goals < 4 || a.goals === b.goals) return null;
      return {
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
        headline: `${a.playerName}·${b.playerName}, ${a.goals}골로 득점 공동 1위`,
        body: `${club(a)}의 ${josa(a.playerName, '과/와')} ${club(b)}의 ${josa(b.playerName, '이/가')} 나란히 ${a.goals}골을 넣었습니다. 그다음은 ${c.goals}골의 ${c.playerName}입니다.`,
        tag: `득점 공동 1위 · ${a.goals}골`,
        visual: { ...playerVisual(a, badge), statChip: `${a.goals}골` },
      };
    }],
    ['goals-ahead', () => {
      const [a, b] = goals;
      if (!b || a.goals - b.goals < 3) return null;
      return {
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
  if (!next || !opp || !us) return [];
  const oppName = opp.teamName;
  const oppRank = oppIdx + 1;
  const atHome = next.homeTeamId === userClubId;
  const badge = `${next.round}R ${atHome ? '홈' : '원정'}`;
  const counted = opp.won + opp.drawn + opp.lost === opp.played && opp.played > 0;
  const visual = (scoreText: string) => clubPair(us, opp, input, scoreText, badge);
  const tag = `다음 경기 ${next.round}R ${oppName}`;

  return [
    ['who', () => ({
      headline: `다음 상대는 ${oppRank}위 ${oppName}`,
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
        body: `다음에 만날 ${josa(oppName, '은/는')} 최근 리그 다섯 경기에서 ${w * 3 + d > 0 ? `승점 ${w * 3 + d}점을 얻었습니다` : '승점을 얻지 못했습니다'}. 시즌 성적은 ${recordText(opp.won, opp.drawn, opp.lost)}입니다.`,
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
      const [a, b] = Object.values(allPlayerStats)
        .filter((s) => s.teamId === oppId)
        .sort((x, y) => y.goals - x.goals || x.playerId.localeCompare(y.playerId));
      if (!b || a.goals < 3 || a.goals === b.goals) return null;
      return {
        headline: `다음 상대 ${oppName}, 골은 ${a.playerName}`,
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
      const gap = Math.abs(us.points - opp.points);
      if (gap > 6) return null;
      return {
        headline: gap === 0 ? `승점이 같은 ${josa(oppName, '과/와')} ${next.round}라운드에 만난다` : `${gap}점 차 ${josa(oppName, '과/와')} ${next.round}라운드에 만난다`,
        body: `${usIdx + 1}위 ${josa(`${userClubName}(${us.points}점)`, '과/와')} ${oppRank}위 ${josa(`${oppName}(${opp.points}점)`, '이/가')} ${next.round}라운드에서 맞붙습니다. ${gap === 0 ? '지금은 승점이 같습니다.' : `지금 차이는 ${gap}점입니다.`}`,
        tag,
        visual: visual(gapText(gap)),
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

/** Two fan comments per subject; the caller keeps the lines used lately out. */
export const ROUND_FILLER_COMMENTS: Record<
  RoundFillerKind,
  (over: boolean) => readonly [ReadonlyArray<string | false>, ReadonlyArray<string | false>]
> = {
  table: (over) => [
    [
      !over && `승점 계산기 또 켰다`,
      `골득실까지 보는 사람 나 말고 또 있냐`,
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
      `아래쪽 팀들 표정이 궁금하다`,
    ],
  ],
  record: (over) => [
    [
      `이렇게 숫자로 보니까 생각보다 낫네`,
      `이렇게 숫자로 보니까 생각보다 아쉽네`,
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
  scorers: () => [
    [
      `이름만 봐도 막기 싫다`,
      `이 선수 경기는 시간 맞춰서 본다`,
      `판타지 팀에 넣어둔 내가 승자`,
      `수비수들은 저 이름 꿈에 나오겠다`,
      `개인 순위는 매번 이름이 조금씩 바뀌네`,
    ],
    [
      `우리 선수가 맨 위면 더 좋겠다`,
      `패스 넣어준 사람도 기억해 줘라`,
      `이런 순위는 시즌 끝나고 봐야 진짜지`,
      `경기 수까지 같이 봐야 공평하다`,
      `유니폼 마킹 고민되네`,
    ],
  ],
  next: () => [
    [
      `벌써 다음 경기냐 숨 좀 돌리자`,
      `선발 명단부터 궁금하다`,
      `이 팀 만나면 꼭 이상하게 꼬이더라`,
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
  roundup: () => [
    [
      `다른 경기 틀어놨다가 우리 경기 놓칠 뻔`,
      `하이라이트로 봤는데 재밌더라`,
      `남의 경기는 마음 편하게 볼 수 있어서 좋다`,
      `이런 날은 축구 채널을 못 돌림`,
      `결과만 모아 봐도 한참 걸리네`,
    ],
    [
      `저 결과가 우리한테 좋은 거 맞지?`,
      `저 구장 갔던 사람들 후기 좀`,
      `내기했으면 다 틀렸다`,
      `우리 말고도 다들 바쁘게 사네`,
      `저 경기 해설 목소리 다 쉬었더라`,
    ],
  ],
};
