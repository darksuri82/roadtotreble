import type { MatchArticle, StoryContext, StoryGoal } from '../../types/storyContext';
import { josa, josaOf } from '../../utils/josa';
import { at, isPlayoffInReach, tight } from './cues';
import { onTargetLine } from './nonWinArticles';

type Fits = (c: StoryContext) => boolean;

const COUNT = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열', '열한', '열두', '열세', '열네', '열다섯', '열여섯'];
const count = (n: number): string => COUNT[n] ?? String(n);
const was = (word: string | number): string => `${josaOf(word, '이/가') === '이' ? '이었' : '였'}습니다`;

/** Champions League table: a place is worth a line from the third match on, and is only a position until the last one */
const live: Fits = (c) => c.rank !== undefined && c.round >= 3 && c.left >= 1;
/** the last night; one that was lost by five or more has entries of its own, because there the score comes before the place */
const isLastNight: Fits = (c) => c.rank !== undefined && c.left === 0;
const routed: Fits = (c) => c.them - c.us >= 5;
const done: Fits = (c) => isLastNight(c) && !routed(c);
const inTop8: Fits = (c) => (c.rank ?? 99) <= 8;
const inPlayoffs: Fits = (c) => c.rank !== undefined && c.rank >= 9 && c.rank <= 24;
const outside: Fits = (c) => c.rank !== undefined && c.rank >= 25;

const goalsKnown: Fits = (c) => c.goals.length === c.us && c.oppGoals.length === c.them;
const noOwnGoal = (list: readonly StoryGoal[]): boolean => !list.some((g) => g.ownGoal);
/** Two goals inside one minute are told as two */
const minuteList = (list: readonly StoryGoal[]): string =>
  [...new Set(list.map((g) => g.minute))]
    .map((minute) => {
      const goals = list.filter((g) => g.minute === minute).length;
      return goals > 1 ? `${at(minute)}(${count(goals)} 골)` : at(minute);
    })
    .join(', ');
const lastMinute = (list: readonly StoryGoal[]): number => list[list.length - 1]?.minute ?? 0;
const scorers = (c: StoryContext): string[] => [...new Set(c.goals.filter((g) => !g.ownGoal).map((g) => g.name))];
const gap = (c: StoryContext): number => Math.abs(c.us - c.them);

/** Both legs together, and what the first one looked like */
const agg = (c: StoryContext): { us: number; them: number } => {
  const [us, them] = (c.ko?.agg ?? '0 - 0').split(' - ').map(Number);
  return { us, them };
};
const aggGap = (c: StoryContext): number => Math.abs(agg(c).us - agg(c).them);
const firstLeg = (c: StoryContext): number => agg(c).us - c.us - (agg(c).them - c.them);
const secondLeg: Fits = (c) => c.ko?.leg === 2 && c.ko.agg !== undefined;
const inPlay: Fits = (c) => c.ko?.pens === undefined && c.ko?.extraTime !== true;
/** a second leg or a final that went to extra time is never told as if it had ended after ninety minutes */
const overtime = (c: StoryContext): string => (c.ko?.extraTime ? '연장까지 간 ' : '');
/** fourth place can still be reached from here, or is ours */
const top4InReach: Fits = (c) => c.top4Gap !== undefined && -c.top4Gap <= c.left * 3;
/** Two clubs who really play for fourth place: a leader, or an opponent among the first two, looks elsewhere */
const forFourth: Fits = (c) => (c.rank ?? 0) >= 2 && (c.oppRank ?? 0) >= 3;
const isFinal: Fits = (c) => c.ko?.stage === 'final';

/** Who stood where in the table before a relegation match we lost */
const toThatRival = (c: StoryContext): string => {
  if (c.gapBefore === undefined) return '같이 버티던 상대에게';
  return c.gapBefore === 0 ? '승점이 같던 상대에게' : `승점을 ${c.gapBefore > 0 ? '벌려야' : '좁혀야'} 할 상대에게 거꾸로`;
};

const near: Fits = (c) => c.rank !== undefined && c.oppRank !== undefined;

/** v13.1.0 Champions League nights and matches between two clubs in the same race. Entries are only ever added at the end. */
export const EUROPE_ARTICLES: readonly MatchArticle[] = [
  /* ---------------------------------------------------------------- league phase */
  {
    id: 'eu-europe-1',
    on: 'europe',
    fits: (c) => c.result === 'W' && c.round === 1,
    headline: (c) => `유럽 첫 경기부터 3점, ${c.club} ${tight(c.score)} ${c.opp}`,
    body: (c) =>
      `챔피언스리그 주제가를 듣고 90분 뒤, ${c.club}의 승점 칸에는 3이 적혔습니다. 여덟 번 치르는 리그 페이즈의 첫 상대 ${josa(c.opp, '을/를')} ${josa(tight(c.score), '으로/로')} 이겼습니다.`,
  },
  {
    id: 'eu-europe-2',
    on: 'europe',
    fits: (c) => c.result === 'L' && c.round === 1,
    headline: (c) => `첫 경기는 ${c.opp} 몫, ${c.club} 승점 없이 출발`,
    body: (c) =>
      `UCL 리그 페이즈 1차전은 ${tight(c.score)} 패배였습니다. 같은 팀을 두 번 만나지 않는 일정이라 만회는 남은 일곱 경기, 다른 일곱 팀을 상대로 해야 합니다.`,
  },
  {
    id: 'eu-europe-3',
    on: 'europe',
    fits: (c) => c.result === 'W' && c.venue === 'away',
    headline: (c) => `남의 구장에서 3점, ${c.club} ${c.opp}전 ${tight(c.score)}`,
    body: (c) =>
      `리그 페이즈에서 원정을 떠나는 날은 네 번뿐입니다. 그중 하나인 ${c.opp}전에서 ${josa(c.club, '이/가')} 승점 3점을 모두 챙겼습니다.`,
  },
  {
    id: 'eu-europe-4',
    on: 'europe',
    fits: (c) => c.result === 'W' && live(c) && inTop8(c),
    headline: (c) => `${c.rank}위 ${c.club}, 지금은 16강 직행 자리`,
    body: (c) =>
      `${c.opp}전 ${tight(c.score)} 승리로 승점이 ${c.points}점이 됐습니다. 상위 여덟 팀은 플레이오프 없이 16강에 오르는데, ${c.round}차전을 마친 ${josa(c.club, '은/는')} 그 안에 있습니다.`,
  },
  {
    id: 'eu-europe-5',
    on: 'europe',
    fits: (c) => c.result === 'W' && live(c) && inPlayoffs(c),
    headline: (c) => `${c.opp} 잡은 ${c.club}, 16강 직행선까지 ${count(c.rank! - 8)} 계단`,
    body: (c) =>
      `${tight(c.score)} 승리를 더해 승점 ${c.points}점, 36개 팀 가운데 ${c.rank}위입니다. 여덟 팀 안에 들면 16강 직행, 지금 자리라면 플레이오프 두 경기를 더 치러야 합니다.`,
  },
  {
    id: 'eu-europe-6',
    on: 'europe',
    fits: (c) => c.result === 'W' && live(c) && outside(c) && isPlayoffInReach(c),
    headline: (c) => `이기고도 ${c.rank}위, ${c.club} 남은 ${c.left}경기가 바쁘다`,
    body: (c) =>
      `${josa(c.opp, '을/를')} ${josa(tight(c.score), '으로/로')} 잡아 급한 승점은 챙겼습니다. 플레이오프에 나가는 24개 팀 안까지는 ${count(c.rank! - 24)} 계단을 더 올라가야 합니다.`,
  },
  {
    id: 'eu-europe-7',
    on: 'europe',
    fits: (c) => c.result === 'D' && live(c) && !outside(c),
    headline: (c) => `${josa(c.opp, '과/와')} 1점씩, ${c.club} 유럽 승점 ${c.points}점`,
    body: (c) =>
      `스코어 ${tight(c.score)}, 두 팀이 한 점씩 나눠 가졌습니다. 리그 페이즈 ${c.rank}위에 있는 ${c.club} 앞에는 ${c.left}경기가 더 있습니다.`,
  },
  {
    id: 'eu-europe-8',
    on: 'europe',
    fits: (c) => c.result === 'D' && c.venue === 'away' && c.points !== undefined,
    headline: (c) => `${c.opp} 원정 ${tight(c.score)}, ${josa(c.club, '이/가')} 유럽에서 1점을 보탰다`,
    body: (c) =>
      `${onTargetLine(c)}. 이 무승부로 ${c.club}의 유럽 승점은 ${c.points}점이 됐습니다.`,
  },
  {
    id: 'eu-europe-9',
    on: 'europe',
    fits: (c) => c.result === 'L' && live(c) && outside(c) && isPlayoffInReach(c),
    headline: (c) => `36개 팀 중 ${c.rank}위, ${c.club}의 유럽 계산이 빠듯하다`,
    body: (c) =>
      `${c.opp}에 ${josa(tight(c.score), '으로/로')} 져 승점은 ${c.points}점에 멈췄습니다. 플레이오프는 상위 24개 팀까지 나가는데 남은 경기는 ${c.left}경기입니다.`,
  },
  {
    id: 'eu-europe-10',
    on: 'europe',
    fits: (c) => c.result === 'L' && live(c) && inTop8(c),
    headline: (c) => `졌지만 ${c.rank}위, ${c.club} 아직 여덟 팀 안`,
    body: (c) =>
      `${c.opp}전 ${tight(c.score)} 패배에도 16강 직행 자리에 남아 있습니다. 플레이오프를 피하려면 ${c.left}경기를 더 버텨야 합니다.`,
  },
  {
    id: 'eu-europe-11',
    on: 'europe',
    fits: (c) => c.result === 'L' && c.them - c.us <= 2 && live(c) && inPlayoffs(c),
    headline: (c) => `${c.opp}에 막힌 ${c.club}, 유럽 순위표 ${c.rank}위`,
    body: (c) =>
      `리그 페이즈에서는 36개 팀이 한 줄로 섭니다. ${tight(c.score)} 패배 뒤 ${josa(c.club, '은/는')} 직행 자리에서 ${count(c.rank! - 8)} 계단 아래, 플레이오프에 나가는 줄에 서 있습니다.`,
  },
  {
    id: 'eu-europe-12',
    on: 'europe',
    fits: (c) => c.them - c.us >= 3 && goalsKnown(c) && c.them <= 5 && c.left >= 1,
    headline: (c) => `${c.them}번 열린 골문, ${c.club} ${c.opp}전 ${tight(c.score)}`,
    body: (c) =>
      `실점 시간을 적으면 ${minuteList(c.oppGoals)}입니다. 골득실까지 따지는 유럽 순위표에서 ${count(gap(c))} 골 차 패배는 두고두고 남습니다.`,
  },
  {
    id: 'eu-europe-13',
    on: 'europe',
    fits: (c) => c.us - c.them >= 3 && goalsKnown(c) && noOwnGoal(c.goals) && c.us <= 5,
    headline: (c) => `${c.us}골 넣은 유럽의 밤, ${c.club} ${tight(c.score)} ${c.opp}`,
    body: (c) =>
      `득점 시간은 ${minuteList(c.goals)}입니다. 골득실로 순위가 갈리는 일이 잦은 리그 페이즈에서 ${gap(c)}골 차 승리에는 덤이 붙습니다.`,
  },
  {
    id: 'eu-europe-14',
    on: 'europe',
    fits: (c) => c.round === 4 && c.rank !== undefined && (c.points ?? 0) >= 1,
    headline: (c) => `리그 페이즈 반환점, ${c.club}의 네 경기는 승점 ${c.points}점`,
    body: (c) =>
      `${c.opp}전은 ${josa(tight(c.score), '으로/로')} 끝났고 지금 순위는 ${c.rank}위입니다. 남은 네 경기의 상대는 서로 다른 네 팀입니다.`,
  },
  {
    id: 'eu-europe-15',
    on: 'europe',
    fits: (c) => c.left === 1 && c.rank !== undefined,
    headline: (c) => `이제 한 경기, ${c.club} ${c.rank}위로 마지막 날을 맞는다`,
    body: (c) =>
      `${c.opp}전을 ${josa(tight(c.score), '으로/로')} 끝낸 뒤 승점은 ${c.points}점입니다. ${
        inTop8(c)
          ? '8차전 숙제는 여덟 팀 안에 있는 지금 자리를 지키는 일입니다.'
          : inPlayoffs(c)
            ? '지금은 플레이오프에 나가는 줄에 서 있고, 8차전이 끝나면 최종 순위가 나옵니다.'
            : isPlayoffInReach(c)
              ? `플레이오프에 나가려면 8차전에서 ${count(c.rank! - 24)} 계단을 올라가야 합니다.`
              : '8차전을 이겨도 24위의 승점에는 닿지 않습니다. 유럽 일정은 그 경기로 끝납니다.'
      }`,
  },
  {
    id: 'eu-europe-16',
    on: 'europe',
    fits: (c) => done(c) && inTop8(c),
    headline: (c) => `${c.club} 16강 직행, 리그 페이즈 ${c.rank}위로 마감`,
    body: (c) =>
      `8차전 ${c.opp}전을 ${josa(tight(c.score), '으로/로')} 마치고 승점 ${c.points}점으로 리그 페이즈를 끝냈습니다. 상위 여덟 팀에 들어 플레이오프 두 경기를 건너뜁니다.`,
  },
  {
    id: 'eu-europe-17',
    on: 'europe',
    fits: (c) => done(c) && inPlayoffs(c),
    headline: (c) => `${c.club}, ${c.rank}위로 플레이오프행… 16강은 두 경기 뒤에`,
    body: (c) =>
      `${c.opp}전 ${tight(c.score)}까지 여덟 경기에서 모은 승점은 ${c.points}점입니다. 24개 팀 안에는 들었지만 여덟 팀 안은 아니어서 홈과 원정 한 번씩을 더 치릅니다.`,
  },
  {
    id: 'eu-europe-18',
    on: 'europe',
    fits: (c) => done(c) && outside(c) && c.result !== 'W',
    headline: (c) => `${c.club}의 챔피언스리그, 여덟 경기로 끝났다`,
    body: (c) =>
      `최종 순위는 ${c.rank}위, 플레이오프에 나가는 24개 팀과는 ${count(c.rank! - 24)} 계단 차이였습니다. 마지막으로 만난 ${c.opp}전 스코어는 ${tight(c.score)}${was(tight(c.score))}.`,
  },
  {
    id: 'eu-europe-19',
    on: 'europe',
    fits: (c) => done(c) && outside(c) && c.result === 'W',
    headline: (c) => `마지막 날 이겼지만 ${c.rank}위, ${c.club} 유럽 일정 종료`,
    body: (c) =>
      `${josa(c.opp, '을/를')} ${josa(tight(c.score), '으로/로')} 꺾고도 플레이오프 명단에는 들지 못했습니다. 승점 ${c.points}점, 24개 팀 안까지 ${count(c.rank! - 24)} 계단이 모자랐습니다.`,
  },
  {
    id: 'eu-europe-20',
    on: 'europe',
    fits: (c) => c.result === 'W' && c.venue === 'home' && c.onTarget >= 1,
    headline: (c) => `안방에 온 ${c.opp}, ${josa(tight(c.score), '으로/로')} 돌려보낸 ${c.club}`,
    body: (c) =>
      `홈에서 치르는 리그 페이즈 경기는 네 번입니다. ${josa(c.club, '이/가')} 그중 하나인 ${c.round}차전에서 유효슈팅 ${c.onTarget}개로 승점 3점을 가져왔습니다.`,
  },
  {
    id: 'eu-europe-21',
    on: 'europe',
    fits: (c) => c.result === 'L' && c.venue === 'home',
    headline: (c) => `안방에서 승점을 놓친 ${c.club}, ${c.opp}에 ${tight(c.score)}`,
    body: (c) =>
      `슈팅은 ${c.shots} 대 ${c.shots < c.oppShots ? `${c.oppShots}, 스코어도` : `${josa(c.oppShots, '으로/로')} ${c.shots > c.oppShots ? '더 많았지만' : '같았지만'} 스코어는`} ${c.opp} 쪽으로 기울었습니다. 네 번뿐인 리그 페이즈 홈 경기 가운데 하나를 승점 없이 마쳤습니다.`,
  },
  {
    id: 'eu-europe-22',
    on: 'europe',
    fits: (c) => c.them - c.us === 1 && c.shots > c.oppShots && noOwnGoal(c.oppGoals),
    headline: (c) => `슈팅 ${c.shots}개로도 모자랐다, ${c.club} ${tight(c.score)} ${c.opp}`,
    body: (c) =>
      `더 많이 때린 쪽은 ${c.club}, 더 많이 넣은 쪽은 ${c.opp}입니다. 슈팅 ${c.shots} 대 ${c.oppShots}의 우위로도 UCL 승점은 얻지 못했습니다.`,
  },
  {
    id: 'eu-europe-23',
    on: 'europe',
    fits: (c) => c.us === 1 && c.them === 0 && goalsKnown(c) && noOwnGoal(c.goals) && c.goals[0].minute <= 80,
    headline: (c) => `${c.goals[0].name} ${at(c.goals[0].minute)}, 유럽에서는 한 골이면 됐다`,
    body: (c) =>
      `${c.opp}전에서 점수판이 움직인 것은 그때 한 번뿐입니다. ${josa(c.club, '은/는')} 남은 시간 동안 1-0을 지켜 ${c.round}차전 승점 3점을 챙겼습니다.`,
  },
  {
    id: 'eu-europe-24',
    on: 'europe',
    fits: (c) => c.result === 'D' && c.trailedBy === 0 && c.ledBy >= 1 && goalsKnown(c),
    headline: (c) => `앞서다 잡힌 ${c.club}, ${c.opp}전 ${tight(c.score)}`,
    body: (c) =>
      `${at(lastMinute(c.oppGoals))}에 내준 골로 승점 3점이 1점으로 줄었습니다. 리그 페이즈는 ${c.left > 0 ? `${c.left}경기 남았고` : '이 경기로 끝났고'} ${josa(c.club, '은/는')} 한 번도 뒤지지 않은 경기에서 비겼습니다.`,
  },
  {
    id: 'eu-europe-25',
    on: 'europe',
    fits: (c) => c.result === 'W' && c.round >= 4 && near(c) && c.rank! - c.oppRank! >= 4,
    headline: (c) => `순위가 더 높은 ${josa(c.opp, '을/를')} ${josa(c.club, '이/가')} 잡았다`,
    body: (c) =>
      `경기를 마친 뒤 순위는 ${c.opp} ${c.oppRank}위, ${c.club} ${c.rank}위입니다. ${tight(c.score)} 스코어만은 순위와 반대였습니다.`,
  },
  {
    id: 'eu-europe-26',
    on: 'europe',
    fits: (c) => c.us === 0 && c.them === 0,
    headline: (c) => `${josa(c.club, '과/와')} ${c.opp}, 유럽에서 만나 0-0`,
    body: (c) =>
      `UCL ${c.round}차전은 전광판 숫자가 바뀌지 않은 채 끝났습니다. ${onTargetLine(c)}.`,
  },
  {
    id: 'eu-europe-27',
    on: 'europe',
    fits: (c) => c.result === 'D' && c.round <= 2 && c.points !== undefined,
    headline: (c) => `순위표는 아직 덮어 두자, ${c.club} UCL ${c.round}차전 ${tight(c.score)}`,
    body: (c) =>
      `${josa(c.opp, '과/와')} 비겨 UCL ${c.round}차전까지 승점은 ${c.points}점입니다. 여덟 경기짜리 일정이라 뒤에 ${c.left}경기가 더 있습니다.`,
  },
  {
    id: 'eu-europe-28',
    on: 'europe',
    fits: (c) => c.result === 'D' && live(c) && outside(c) && isPlayoffInReach(c),
    headline: (c) => `1점으로는 모자라다, ${c.club} 유럽 ${c.rank}위`,
    body: (c) =>
      `${c.opp}전은 ${josa(tight(c.score), '으로/로')} 끝났습니다. 24개 팀 안에 들려면 ${count(c.rank! - 24)} 계단이 더 필요한데 리그 페이즈는 ${c.left}경기 남았습니다.`,
  },
  {
    id: 'eu-europe-29',
    on: 'europe',
    fits: (c) => c.result === 'L' && c.venue === 'away',
    headline: (c) => `빈손으로 끝난 ${c.opp} 원정, ${c.club} ${tight(c.score)}`,
    body: (c) =>
      `남의 구장에서 때린 슈팅은 ${c.shots}개, 그중 골문 안으로 향한 공은 ${c.onTarget === 0 ? '없었습니다' : `${c.onTarget}개였습니다`}. ${c.round}차전 승점은 모두 ${c.opp} 쪽에 남았습니다.`,
  },
  {
    id: 'eu-europe-30',
    on: 'europe',
    fits: (c) => c.result === 'L' && c.ledBy >= 1,
    headline: (c) => `한때 앞섰던 ${c.club}, ${c.opp}에 뒤집혔다`,
    body: (c) =>
      `${count(c.ledBy)} 골 앞서던 유럽 경기가 ${josa(tight(c.score), '으로/로')} 끝났습니다. 손에 들어온 듯하던 ${c.round}차전 승점은 하나도 남지 않았습니다.`,
  },
  {
    id: 'eu-europe-31',
    on: 'europe',
    fits: (c) => c.result === 'W' && c.ball <= 44,
    headline: (c) => `점유율 ${c.ball}%로 3점, ${c.club}의 ${c.opp}전 계산법`,
    body: (c) =>
      `공은 ${josa(c.opp, '이/가')} 더 오래 갖고 있었습니다. 그래도 스코어는 ${tight(c.score)}, UCL ${c.round}차전 승점은 ${josa(c.club, '이/가')} 가져갔습니다.`,
  },
  {
    id: 'eu-europe-32',
    on: 'europe',
    fits: (c) => c.result === 'W' && c.round <= 3 && c.points !== undefined,
    headline: (c) => `UCL ${c.round}차전 ${tight(c.score)} 승리, ${c.club} 승점 ${c.points}점`,
    body: (c) =>
      `${josa(c.opp, '을/를')} 이겨 3점을 보탰습니다. 8차전이 끝났을 때 여덟 팀 안에 있으면 플레이오프 없이 16강에 갑니다.`,
  },
  {
    id: 'eu-europe-33',
    on: 'europe',
    fits: (c) => c.result === 'L' && (c.round === 2 || c.round === 3) && c.points !== undefined && noOwnGoal(c.oppGoals),
    headline: (c) => `${c.round}차전 ${tight(c.score)}, ${c.club}의 리그 페이즈는 ${c.left}경기 남았다`,
    body: (c) =>
      `${c.opp}의 유효슈팅 ${c.oppOnTarget}개 가운데 ${c.them}개가 골이 됐습니다. 여덟 경기 일정은 아직 앞쪽이고, 지금까지 모은 승점은 ${c.points}점입니다.`,
  },
  {
    id: 'eu-europe-34',
    on: 'europe',
    fits: (c) => c.result === 'W' && c.hero?.isMom === true && c.hero.goals + c.hero.assists >= 1,
    headline: (c) => `${c.opp}전 ${tight(c.score)}, 최우수 선수는 ${c.hero!.name}`,
    body: (c) =>
      `평점 ${c.hero!.rating.toFixed(1)}점, 기록지에는 ${[c.hero!.goals > 0 ? `${c.hero!.goals}골` : '', c.hero!.assists > 0 ? `${c.hero!.assists}도움` : ''].filter(Boolean).join(' ')}이 남았습니다. ${josa(c.club, '은/는')} ${c.round}차전을 ${josa(tight(c.score), '으로/로')} 마쳤습니다.`,
  },

  /* ---------------------------------------------------------------- after a first leg */
  {
    id: 'eu-ko_first-1',
    on: 'ko_first',
    fits: (c) => c.ko!.state === 'won1' && gap(c) === 1,
    headline: (c) => `한 골 들고 2차전으로, ${c.club} ${tight(c.score)} ${c.opp}`,
    body: (c) =>
      `${c.ko!.round} 1차전을 잡았습니다. 2차전은 비기기만 해도 ${c.ko!.next}, 한 골 차로 지면 연장입니다.`,
  },
  {
    id: 'eu-ko_first-2',
    on: 'ko_first',
    fits: (c) => c.ko!.state === 'won1' && gap(c) >= 2,
    headline: (c) => `${gap(c)}골 앞서 반을 마쳤다, ${c.club} ${c.ko!.round} 1차전 승리`,
    body: (c) =>
      `${josa(c.club, '은/는')} 2차전을 ${count(gap(c) - 1)} 골 차로 져도 ${josa(c.ko!.next, '으로/로')} 갑니다. ${josa(c.opp, '을/를')} ${josa(tight(c.score), '으로/로')} 이긴 1차전이 그만큼의 여유를 남겼습니다.`,
  },
  {
    id: 'eu-ko_first-3',
    on: 'ko_first',
    fits: (c) => c.ko!.state === 'won1' && c.venue === 'away',
    headline: (c) => `남의 집에서 먼저 이겼다, ${c.club} 2차전은 안방`,
    body: (c) =>
      `${c.opp} 원정에서 ${josa(tight(c.score), '으로/로')} 이겼습니다. ${josa(c.ko!.next, '으로/로')} 가는 두 경기 가운데 어려운 쪽을 먼저 치르고 앞선 채 돌아왔습니다.`,
  },
  {
    id: 'eu-ko_first-4',
    on: 'ko_first',
    fits: (c) => c.ko!.state === 'won1' && c.venue === 'home' && c.them === 0,
    headline: (c) => `안방 1차전 무실점, ${c.opp}에 숙제를 떠넘긴 ${c.club}`,
    body: (c) =>
      `${c.oppOnTarget > 0 ? `유효슈팅 ${c.oppOnTarget}개를 맞고도 골문은 열리지 않았고` : `${c.opp}의 유효슈팅은 하나도 없었고`} 스코어는 ${tight(c.score)}입니다. 이제 ${josa(c.opp, '이/가')} 자기 안방에서 적어도 ${gap(c)}골을 따라와야 합니다.`,
  },
  {
    id: 'eu-ko_first-5',
    on: 'ko_first',
    fits: (c) => c.us === 1 && c.them === 0 && goalsKnown(c) && noOwnGoal(c.goals),
    headline: (c) => `${c.goals[0].name}의 ${at(c.goals[0].minute)}, ${c.ko!.round} 1차전의 전부`,
    body: (c) =>
      `양 팀을 통틀어 골은 하나, 스코어는 1-0입니다. ${josa(c.club, '은/는')} 그 한 골을 쥐고 ${josa(c.opp, '과/와')} 한 번 더 만납니다.`,
  },
  {
    id: 'eu-ko_first-6',
    on: 'ko_first',
    fits: (c) => c.ko!.state === 'lost1' && gap(c) === 1,
    headline: (c) => `한 골 뒤진 채 절반, ${c.club} ${c.opp}전 ${tight(c.score)}`,
    body: (c) =>
      `2차전에서 한 골 차로 이기면 연장, 두 골 차로 이기면 곧바로 ${c.ko!.next}입니다. ${c.ko!.round} 1차전이 끝난 뒤 ${josa(c.club, '이/가')} 받아 든 계산서입니다.`,
  },
  {
    id: 'eu-ko_first-7',
    on: 'ko_first',
    fits: (c) => c.ko!.state === 'lost1' && gap(c) >= 2,
    headline: (c) => `빚 ${gap(c)}골, 갚을 시간은 2차전 90분`,
    body: (c) =>
      `${josa(c.club, '이/가')} ${c.opp}에 ${josa(tight(c.score), '으로/로')} 졌습니다. 90분 안에 뒤집으려면 2차전에서 ${count(gap(c) + 1)} 골 차 승리가 필요합니다.`,
  },
  {
    id: 'eu-ko_first-8',
    on: 'ko_first',
    fits: (c) => c.ko!.state === 'lost1' && c.venue === 'home',
    headline: (c) => `홈에서 내준 ${c.ko!.round} 1차전, 다음은 ${c.opp} 원정`,
    body: (c) =>
      `안방 이점은 1차전에서 이미 써 버렸습니다. ${tight(c.score)}, ${josa(c.club, '은/는')} 이제 상대 구장에서 ${gap(c)}골을 쫓아야 합니다.`,
  },
  {
    id: 'eu-ko_first-9',
    on: 'ko_first',
    fits: (c) => c.ko!.state === 'lost1' && c.venue === 'away' && c.us === 1 && goalsKnown(c) && noOwnGoal(c.goals),
    headline: (c) => `원정에서 졌어도 ${josa(c.goals[0].name, '이/가')} 한 골은 넣고 왔다`,
    body: (c) =>
      `${c.opp} 원정 1차전은 ${tight(c.score)} 패배였습니다. ${at(c.goals[0].minute)}에 나온 그 골 덕에 차이는 ${gap(c)}골이고, 2차전은 ${c.club}의 안방 경기입니다.`,
  },
  {
    id: 'eu-ko_first-10',
    on: 'ko_first',
    fits: (c) => c.us === 0 && c.them === 0,
    headline: (c) => `${c.ko!.round} 1차전 0-0, 셈은 통째로 2차전에`,
    body: (c) =>
      `90분 동안 나온 유효슈팅은 양 팀 합쳐 ${c.onTarget + c.oppOnTarget === 0 ? '하나도 없었고 골도' : `${c.onTarget + c.oppOnTarget}개, 골은`} 없었습니다. ${josa(c.club, '과/와')} ${c.opp} 중 2차전을 이기는 팀이 ${c.ko!.next}에 갑니다.`,
  },
  {
    id: 'eu-ko_first-11',
    on: 'ko_first',
    fits: (c) => c.ko!.state === 'draw1' && c.us >= 1,
    headline: (c) => `${tight(c.score)}, 승부를 못 가리고 반이 지났다`,
    body: (c) =>
      `${josa(c.club, '과/와')} ${josa(c.opp, '은/는')} ${josa(tight(c.score), '으로/로')} 비기고 헤어졌습니다. 합산은 제자리라 2차전은 0-0에서 다시 시작하는 경기나 다름없습니다.`,
  },
  {
    id: 'eu-ko_first-12',
    on: 'ko_first',
    fits: (c) => c.ko!.state === 'draw1' && c.venue === 'away',
    headline: (c) => `${c.opp} 원정에서 비긴 ${c.club}, 결판은 안방으로`,
    body: (c) =>
      `슈팅 ${c.shots} 대 ${c.oppShots}, 스코어 ${tight(c.score)}${was(tight(c.score))}. ${c.ko!.next} 자리를 놓고 다시 만날 곳은 ${c.club}의 홈구장입니다.`,
  },
  {
    id: 'eu-ko_first-13',
    on: 'ko_first',
    fits: (c) => c.ko!.state === 'draw1' && c.venue === 'home',
    headline: (c) => `안방에서 못 낸 승부, 2차전은 ${c.opp} 원정`,
    body: (c) =>
      `${josa(c.club, '이/가')} 홈에서 ${josa(tight(c.score), '으로/로')} 비겼습니다. 이제 ${c.opp}의 구장에서 한 골이라도 앞선 채 90분을 마쳐야 연장 없이 ${josa(c.ko!.next, '으로/로')} 갑니다.`,
  },
  {
    id: 'eu-ko_first-14',
    on: 'ko_first',
    fits: (c) => c.us === c.them,
    headline: (c) => `${c.ko!.round} 1차전 기록지, 슈팅 ${c.shots} 대 ${c.oppShots}`,
    body: (c) =>
      `공은 ${josa(c.club, '이/가')} ${c.ball}%를 가졌고 스코어는 ${tight(c.score)}${was(tight(c.score))}. ${josa(c.opp, '과/와')} 겨루는 두 경기 중 하나가 끝났을 뿐, ${c.ko!.next}에 갈 팀은 2차전에서 정해집니다.`,
  },
  {
    id: 'eu-ko_first-15',
    on: 'ko_first',
    fits: (c) =>
      c.ko!.state === 'lost1' && c.us >= 1 && goalsKnown(c) && c.goals[c.us - 1].ownGoal !== true && lastMinute(c.goals) > lastMinute(c.oppGoals),
    headline: (c) => `${at(lastMinute(c.goals))} 만회골, ${c.club}의 2차전 계산이 달라졌다`,
    body: (c) =>
      `${count(gap(c) + 1)} 골이던 차이를 ${josa(c.goals[c.us - 1].name, '이/가')} ${count(gap(c))} 골로 줄여 놓았습니다. ${c.opp}에 ${josa(tight(c.score), '으로/로')} 지기는 했지만 ${josa(c.ko!.next, '으로/로')} 가는 길은 한 골만큼 짧아졌습니다.`,
  },

  /* ---------------------------------------------------------------- through, or champions */
  {
    id: 'eu-ko_through-1',
    on: 'ko_through',
    fits: (c) => secondLeg(c) && inPlay(c) && c.result === 'W' && firstLeg(c) > 0,
    headline: (c) => `두 번 다 이겼다, ${c.club} ${c.opp} 넘고 ${c.ko!.next}`,
    body: (c) =>
      `1차전에 이어 2차전도 ${josa(tight(c.score), '으로/로')} 잡았습니다. 합산 ${tight(c.ko!.agg!)}, 두 경기 모두 ${josa(c.club, '이/가')} 앞선 채 끝났습니다.`,
  },
  {
    id: 'eu-ko_through-2',
    on: 'ko_through',
    fits: (c) => secondLeg(c) && inPlay(c) && firstLeg(c) < 0,
    headline: (c) => `1차전 패배 지운 ${c.club}, 합산 ${josa(tight(c.ko!.agg!), '으로/로')} ${c.ko!.next}`,
    body: (c) =>
      `먼저 한 번 졌던 ${josa(c.opp, '을/를')} 2차전에서 ${josa(tight(c.score), '으로/로')} 잡았습니다. 두 경기 점수를 더하니 ${count(aggGap(c))} 골 앞섰고, 진 채로 시작한 팀이 ${c.ko!.round}의 승자가 됐습니다.`,
  },
  {
    id: 'eu-ko_through-3',
    on: 'ko_through',
    fits: (c) => secondLeg(c) && inPlay(c) && c.result === 'D',
    headline: (c) => `비겨도 되는 밤에 비겼다, ${c.club} ${c.ko!.next}행`,
    body: (c) =>
      `2차전 스코어는 ${tight(c.score)}, 1차전에서 벌어 둔 차이는 줄지 않았습니다. 합산 ${josa(tight(c.ko!.agg!), '으로/로')} ${josa(c.opp, '을/를')} 밀어냈습니다.`,
  },
  {
    id: 'eu-ko_through-4',
    on: 'ko_through',
    fits: (c) => secondLeg(c) && c.result === 'L' && (inPlay(c) || c.ko!.pens !== undefined),
    headline: (c) => `지고도 ${c.ko!.next}, 1차전이 ${josa(c.club, '을/를')} 살렸다`,
    body: (c) =>
      `이날 스코어 ${josa(tight(c.score), '은/는')} ${c.opp} 쪽입니다. ${
        c.ko!.pens
          ? `합산 점수까지 같아졌지만 승부차기에서 ${josa(tight(c.ko!.pens), '으로/로')} 앞섰습니다.`
          : `하지만 합산은 ${tight(c.ko!.agg!)}, 먼저 벌어 둔 덕에 ${count(aggGap(c))} 골이 남았습니다.`
      }`,
  },
  {
    id: 'eu-ko_through-5',
    on: 'ko_through',
    fits: (c) => secondLeg(c) && c.ko!.pens !== undefined,
    headline: (c) => `승부차기 ${tight(c.ko!.pens!)}, ${c.ko!.next} 티켓은 ${c.club}에`,
    body: (c) =>
      `2차전 ${tight(c.score)}, 합산 ${tight(c.ko!.agg!)}. 연장까지 뛰어도 차이가 없었습니다. 킥을 ${c.opp}보다 많이 넣은 ${josa(c.club, '이/가')} 다음 대진표로 넘어갑니다.`,
  },
  {
    id: 'eu-ko_through-6',
    on: 'ko_through',
    fits: (c) => secondLeg(c) && c.ko!.extraTime && c.ko!.pens === undefined,
    headline: (c) => `연장 끝에 ${c.ko!.next}, ${c.club} 합산 ${tight(c.ko!.agg!)}`,
    body: (c) =>
      `90분으로는 ${josa(c.ko!.next, '으로/로')} 갈 팀이 나오지 않았습니다. 연장까지 뛴 2차전을 ${josa(tight(c.score), '으로/로')} 끝내고서야 ${josa(c.club, '이/가')} ${josa(c.opp, '을/를')} 합산 ${count(aggGap(c))} 골 차로 떼어 냈습니다.`,
  },
  {
    id: 'eu-ko_through-7',
    on: 'ko_through',
    fits: (c) => secondLeg(c) && c.ko!.stage === 'playoff',
    headline: (c) => `플레이오프 통과한 ${c.club}, 16강 막차에 탔다`,
    body: (c) =>
      `리그 페이즈가 끝났을 때는 여덟 팀 안에 없던 이름입니다. ${josa(c.opp, '과/와')} 치른 ${overtime(c)}2차전은 ${tight(c.score)}, 합산은 ${tight(c.ko!.agg!)}${was(tight(c.ko!.agg!))}.${c.ko!.pens ? ` 승부차기 ${tight(c.ko!.pens)}까지 가서야 16강 명단에 올랐습니다.` : ''}`,
  },
  {
    id: 'eu-ko_through-8',
    on: 'ko_through',
    fits: (c) => c.ko!.stage === 'r16',
    headline: (c) => `36개 팀이 여덟으로 줄었다, 거기 ${josa(c.club, '이/가')} 있다`,
    body: (c) =>
      `16강 상대 ${josa(c.opp, '을/를')} 넘고 8강에 들었습니다. ${overtime(c)}2차전 ${tight(c.score)}, 합산 ${c.ko!.pens ? `${tight(c.ko!.agg!)} 뒤에 치른 승부차기는 ${tight(c.ko!.pens)}${was(tight(c.ko!.pens))}` : `${tight(c.ko!.agg!)}${was(tight(c.ko!.agg!))}`}.`,
  },
  {
    id: 'eu-ko_through-9',
    on: 'ko_through',
    fits: (c) => c.ko!.stage === 'qf',
    headline: (c) => `네 팀 남은 챔피언스리그, 그중 하나가 ${c.club}`,
    body: (c) =>
      `8강에서 ${josa(c.opp, '이/가')} 짐을 쌌습니다. ${overtime(c)}2차전 ${tight(c.score)}, 합산 ${c.ko!.pens ? `${tight(c.ko!.agg!)} 뒤 승부차기에서 ${josa(tight(c.ko!.pens), '으로/로')}` : josa(tight(c.ko!.agg!), '으로/로')} 살아남은 ${c.club}에게 트로피까지 남은 상대는 이제 둘입니다.`,
  },
  {
    id: 'eu-ko_through-10',
    on: 'ko_through',
    fits: (c) => c.ko!.stage === 'sf',
    headline: (c) => `결승에 간다, ${c.club} ${c.opp} 넘고 마지막 한 경기`,
    body: (c) =>
      `${overtime(c)}2차전 ${tight(c.score)}, 4강 합산 점수는 ${tight(c.ko!.agg!)}${c.ko!.pens ? `, 승부차기는 ${tight(c.ko!.pens)}${was(tight(c.ko!.pens))}` : was(tight(c.ko!.agg!))}. 결승은 중립 경기장에서 한 번만 열리고, 2차전은 없습니다.`,
  },
  {
    id: 'eu-ko_through-11',
    on: 'ko_through',
    fits: (c) => secondLeg(c) && inPlay(c) && c.us === 1 && c.them === 0 && aggGap(c) === 1 && goalsKnown(c) && noOwnGoal(c.goals),
    headline: (c) => `${c.goals[0].name} ${at(c.goals[0].minute)} 골, ${josa(c.club, '을/를')} ${josa(c.ko!.next, '으로/로')} 보냈다`,
    body: (c) =>
      `1-0으로 끝난 2차전의 하나뿐인 골입니다. 합산 ${tight(c.ko!.agg!)}, 이 골이 없었다면 ${josa(c.opp, '과/와')} 연장을 치러야 했습니다.`,
  },
  {
    id: 'eu-ko_through-12',
    on: 'ko_through',
    fits: (c) => secondLeg(c) && inPlay(c) && c.them === 0,
    headline: (c) => `골문 잠그고 ${c.ko!.next}, ${c.club} 2차전 무실점`,
    body: (c) =>
      `${c.oppOnTarget > 0 ? `${c.opp}의 유효슈팅 ${c.oppOnTarget}개로는 점수판이 바뀌지 않았습니다` : `${josa(c.opp, '은/는')} 유효슈팅 하나 없이 2차전을 마쳤습니다`}. 2차전 ${tight(c.score)}, 합산 ${tight(c.ko!.agg!)}, 이날 한 골도 내주지 않은 ${josa(c.club, '이/가')} 한 단계 더 올라갑니다.`,
  },
  {
    id: 'eu-ko_through-13',
    on: 'ko_through',
    fits: (c) => isFinal(c) && c.result === 'W',
    headline: (c) => `유럽 챔피언 ${c.club}, 결승 스코어 ${tight(c.score)}`,
    body: (c) =>
      `36개 팀으로 시작한 대회에서 마지막까지 남은 이름은 ${c.club}입니다. ${overtime(c)}결승에서 ${josa(c.opp, '을/를')} 꺾고 트로피를 가져갑니다.`,
  },
  {
    id: 'eu-ko_through-14',
    on: 'ko_through',
    fits: (c) => isFinal(c) && c.result === 'W' && scorers(c).length >= 1 && scorers(c).length <= 2 && noOwnGoal(c.goals),
    headline: (c) => `결승 득점자 ${scorers(c).join(', ')}, 트로피는 ${c.club}`,
    body: (c) =>
      `${c.opp} 골문이 열린 시간은 ${minuteList(c.goals)}입니다. ${overtime(c)}결승은 ${josa(tight(c.score), '으로/로')} 끝났고, 기록지의 우승 팀 칸에 ${josa(c.club, '이/가')} 적혔습니다.`,
  },
  {
    id: 'eu-ko_through-15',
    on: 'ko_through',
    fits: (c) => isFinal(c) && c.ko!.pens !== undefined,
    headline: (c) => `승부차기 ${tight(c.ko!.pens!)}, 유럽 챔피언은 ${c.club}`,
    body: (c) =>
      `결승은 연장이 끝날 때까지 ${tight(c.score)}, 승부가 나지 않았습니다. 11미터 킥에서 ${c.opp}보다 많이 넣은 팀이 트로피의 주인이 됐습니다.`,
  },
  {
    id: 'eu-ko_through-16',
    on: 'ko_through',
    fits: (c) => isFinal(c) && c.ko!.extraTime && c.ko!.pens === undefined && noOwnGoal(c.goals),
    headline: (c) => `연장에서 갈린 유럽 정상, ${c.club} ${tight(c.score)}`,
    body: (c) =>
      `90분으로는 챔피언이 나오지 않았습니다. 연장까지 뛴 다리로 ${c.opp}보다 ${count(gap(c))} 골을 더 넣은 ${josa(c.club, '이/가')} 우승 메달을 걸었습니다.`,
  },
  {
    id: 'eu-ko_through-17',
    on: 'ko_through',
    fits: (c) => secondLeg(c) && inPlay(c) && firstLeg(c) === 0,
    headline: (c) => `비긴 1차전, 이긴 2차전… ${c.club} ${josa(c.ko!.next, '으로/로')}`,
    body: (c) =>
      `1차전에서 가리지 못한 승부가 2차전 ${josa(tight(c.score), '으로/로')} 갈렸습니다. ${c.opp}전 합산은 ${tight(c.ko!.agg!)}, ${josa(c.club, '은/는')} 챔피언스리그 일정을 더 이어 갑니다.`,
  },
  {
    id: 'eu-ko_through-18',
    on: 'ko_through',
    fits: (c) => isFinal(c),
    headline: (c) => `결승의 주인공은 ${c.club}, 빅이어를 들어 올렸다`,
    body: (c) =>
      `마지막 상대는 ${c.opp}, ${overtime(c)}결승의 스코어는 ${tight(c.score)}${c.ko!.pens ? `, 승부차기는 ${tight(c.ko!.pens)}` : ''}입니다. 리그 페이즈 1차전에서 출발한 일정의 종점에 트로피가 놓여 있었습니다.`,
  },

  /* ---------------------------------------------------------------- out, or beaten finalists */
  {
    id: 'eu-ko_out-1',
    on: 'ko_out',
    fits: (c) => secondLeg(c) && inPlay(c) && c.result === 'L' && firstLeg(c) < 0,
    headline: (c) => `두 번 다 진 ${c.club}, ${c.ko!.round}에서 멈췄다`,
    body: (c) =>
      `1차전에 이어 2차전도 ${josa(tight(c.score), '으로/로')} 내줬습니다. 합산 ${tight(c.ko!.agg!)}, ${c.ko!.next}에는 ${josa(c.opp, '이/가')} 갑니다.`,
  },
  {
    id: 'eu-ko_out-2',
    on: 'ko_out',
    fits: (c) => secondLeg(c) && c.result === 'W' && (inPlay(c) || c.ko!.pens !== undefined),
    headline: (c) => `이기고도 탈락, ${c.club} ${c.opp}전 ${tight(c.score)}`,
    body: (c) =>
      `${josa(c.opp, '을/를')} 잡았는데도 ${c.ko!.next} 명단에는 이름이 없습니다. ${
        c.ko!.pens
          ? `합산 ${josa(tight(c.ko!.agg!), '으로/로')} 따라붙은 뒤 승부차기에서 ${josa(tight(c.ko!.pens), '으로/로')} 졌습니다.`
          : `합산 ${tight(c.ko!.agg!)}, 1차전에서 벌어진 차이를 다 메우기에는 ${count(aggGap(c))} 골이 모자랐습니다.`
      }`,
  },
  {
    id: 'eu-ko_out-3',
    on: 'ko_out',
    fits: (c) => secondLeg(c) && inPlay(c) && c.result === 'D',
    headline: (c) => `무승부로는 모자랐다, ${c.club} ${c.ko!.round} 탈락`,
    body: (c) =>
      `2차전을 ${josa(tight(c.score), '으로/로')} 비겨서는 1차전에서 벌어진 거리가 줄지 않았습니다. ${c.ko!.next} 자리는 ${c.opp}의 것이고, 합산은 ${tight(c.ko!.agg!)}${was(tight(c.ko!.agg!))}.`,
  },
  {
    id: 'eu-ko_out-4',
    on: 'ko_out',
    fits: (c) => secondLeg(c) && inPlay(c) && firstLeg(c) > 0,
    headline: (c) => `1차전 리드를 다 잃은 ${c.club}, 합산 ${tight(c.ko!.agg!)}`,
    body: (c) =>
      `앞선 채 시작한 2차전을 ${josa(tight(c.score), '으로/로')} 내줬습니다. 1차전에서 벌어 둔 점수로는 ${count(aggGap(c))} 골이 모자랐고 ${c.ko!.next}에는 ${josa(c.opp, '이/가')} 오릅니다.`,
  },
  {
    id: 'eu-ko_out-5',
    on: 'ko_out',
    fits: (c) => secondLeg(c) && c.ko!.pens !== undefined,
    headline: (c) => `승부차기 ${tight(c.ko!.pens!)}, ${c.club} ${c.ko!.next} 앞에서 탈락`,
    body: (c) =>
      `2차전 ${tight(c.score)}, 합산 ${tight(c.ko!.agg!)}. 연장이 끝나도 두 팀은 나란했습니다. 마지막에 킥을 더 넣은 쪽은 ${c.opp}, ${c.club}의 유럽 일정은 ${c.ko!.round}까지입니다.`,
  },
  {
    id: 'eu-ko_out-6',
    on: 'ko_out',
    fits: (c) => secondLeg(c) && c.ko!.extraTime && c.ko!.pens === undefined,
    headline: (c) => `연장에서 놓친 ${c.ko!.next}, ${c.club} 합산 ${tight(c.ko!.agg!)}`,
    body: (c) =>
      `정규 시간까지는 두 경기 점수가 같았습니다. 연장전에서 ${josa(c.opp, '이/가')} 차이를 만들었고, ${josa(c.club, '은/는')} 2차전을 ${josa(tight(c.score), '으로/로')} 마치며 따라잡지 못했습니다.`,
  },
  {
    id: 'eu-ko_out-7',
    on: 'ko_out',
    fits: (c) => secondLeg(c) && inPlay(c) && aggGap(c) === 1,
    headline: (c) => `한 골이 없어서, ${c.club} 유럽 일정 끝`,
    body: (c) =>
      `${josa(c.opp, '과/와')} 치른 2차전은 ${tight(c.score)}, 합산 ${josa(tight(c.ko!.agg!), '으로/로')} 딱 한 골이 모자랐습니다. 이날 슈팅 ${c.shots}개 가운데 골문 안으로 간 것은 ${c.onTarget === 0 ? '없었습니다' : `${c.onTarget}개였습니다`}.`,
  },
  {
    id: 'eu-ko_out-8',
    on: 'ko_out',
    fits: (c) => secondLeg(c) && inPlay(c) && aggGap(c) >= 3,
    headline: (c) => `합산 ${tight(c.ko!.agg!)}, ${c.opp}까지는 거리가 멀었다`,
    body: (c) =>
      `두 경기에서 벌어진 차이는 ${count(aggGap(c))} 골입니다. 2차전을 ${josa(tight(c.score), '으로/로')} 마친 ${josa(c.club, '은/는')} 슈팅 ${c.shots} 대 ${c.oppShots}, 점유율 ${c.ball}%를 남기고 ${c.ko!.round}에서 물러났습니다.`,
  },
  {
    id: 'eu-ko_out-9',
    on: 'ko_out',
    fits: (c) => c.ko!.stage === 'playoff',
    headline: (c) => `16강 문 앞에서 돌아선 ${c.club}`,
    body: (c) =>
      `리그 페이즈 여덟 경기에 플레이오프 두 경기를 보탰지만 16강 명단에는 ${c.opp}의 이름이 올랐습니다. ${c.ko!.pens ? `합산 ${josa(tight(c.ko!.agg!), '으로/로')}도 승부가 나지 않았고, 승부차기에서 ${josa(tight(c.ko!.pens), '으로/로')} 졌습니다` : `${overtime(c)}2차전 스코어는 ${tight(c.score)}, 합산은 ${tight(c.ko!.agg!)}${was(tight(c.ko!.agg!))}`}.`,
  },
  {
    id: 'eu-ko_out-10',
    on: 'ko_out',
    fits: (c) => c.ko!.stage === 'sf',
    headline: (c) => `결승까지 한 걸음, ${c.club} 4강에서 탈락`,
    body: (c) =>
      `마지막 네 팀 안에는 들었지만 결승에는 ${josa(c.opp, '이/가')} 갑니다. ${josa(c.club, '은/는')} ${overtime(c)}2차전 ${tight(c.score)}, 합산 ${c.ko!.pens ? `${tight(c.ko!.agg!)} 뒤 승부차기에서 ${josa(tight(c.ko!.pens), '으로/로')} 져` : josa(tight(c.ko!.agg!), '으로/로')} 트로피까지 한 경기를 남기고 돌아섭니다.`,
  },
  {
    id: 'eu-ko_out-11',
    on: 'ko_out',
    fits: (c) => isFinal(c) && c.result === 'L',
    headline: (c) => `결승에서 진 ${c.club}, 트로피는 ${c.opp} 품으로`,
    body: (c) =>
      `${overtime(c)}챔피언스리그 결승 스코어는 ${tight(c.score)}${was(tight(c.score))}. ${josa(c.club, '은/는')} 은메달을 걸고 시상대에서 내려왔습니다.`,
  },
  {
    id: 'eu-ko_out-12',
    on: 'ko_out',
    fits: (c) => isFinal(c) && c.ko!.pens !== undefined,
    headline: (c) => `승부차기 ${josa(tight(c.ko!.pens!), '으로/로')} 놓친 유럽 정상, ${c.club} 준우승`,
    body: (c) =>
      `연장까지 뛰고도 ${tight(c.score)}, 결승은 페널티 지점에서 정해졌습니다. 기록에는 무승부로 남는 경기지만 트로피는 ${c.opp}의 것입니다.`,
  },
  {
    id: 'eu-ko_out-13',
    on: 'ko_out',
    fits: (c) => isFinal(c) && c.result === 'L' && goalsKnown(c),
    headline: (c) => `결승전 ${at(c.oppGoals[c.us].minute)}, 트로피가 ${c.opp} 쪽으로 넘어갔다`,
    body: (c) =>
      `그 시간에 나온 골이 결승점이 됐습니다. ${tight(c.score)}, ${josa(c.club, '은/는')} 유럽에서 두 번째로 오래 살아남은 팀으로 대회를 마칩니다.`,
  },
  {
    id: 'eu-ko_out-14',
    on: 'ko_out',
    fits: (c) => c.ko!.stage === 'r16' || c.ko!.stage === 'qf',
    headline: (c) => `${c.ko!.next} 명단에 없는 이름, ${c.club}`,
    body: (c) =>
      `${c.ko!.round} 두 경기가 끝나자 대진표의 다음 칸은 ${josa(c.opp, '이/가')} 채웠습니다. ${josa(c.club, '은/는')} ${overtime(c)}2차전 ${tight(c.score)}, 합산 ${c.ko!.pens ? `${tight(c.ko!.agg!)} 뒤 승부차기에서 ${josa(tight(c.ko!.pens), '으로/로')} 져` : josa(tight(c.ko!.agg!), '으로/로')} 여기서 유럽 일정을 마칩니다.`,
  },
  {
    id: 'eu-ko_out-15',
    on: 'ko_out',
    fits: (c) => secondLeg(c) && inPlay(c) && firstLeg(c) === 0,
    headline: (c) => `1차전은 버텼고 2차전은 놓쳤다, ${c.club} 탈락`,
    body: (c) =>
      `비긴 채 시작한 ${c.ko!.round} 2차전에서 ${josa(tight(c.score), '으로/로')} 졌습니다. ${onTargetLine(c)}. ${c.ko!.next}에는 ${josa(c.opp, '이/가')} 오릅니다.`,
  },
  {
    id: 'eu-ko_out-16',
    on: 'ko_out',
    fits: (c) => isFinal(c),
    headline: (c) => `마지막 두 팀까지 남았던 ${c.club}, 유럽 준우승`,
    body: (c) =>
      `36개 팀 가운데 서른넷이 먼저 떠났고 마지막 한 경기가 남아 있었습니다. ${overtime(c)}결승의 스코어는 ${tight(c.score)}${c.ko!.pens ? `, 승부차기는 ${tight(c.ko!.pens)}` : ''}, 트로피에는 ${c.opp}의 이름이 새겨집니다.`,
  },

  /* ---------------------------------------------------------------- two clubs in one race */
  {
    id: 'eu-duel-1',
    on: 'duel',
    fits: (c) => c.duel === 'title' && c.result === 'W' && near(c),
    headline: (c) => `우승 경쟁 상대 ${c.opp} 잡았다, ${c.club} ${c.rank}위`,
    body: (c) =>
      `킥오프 전까지 두 팀의 승점은 다섯 점 안쪽에서 붙어 있었습니다. ${tight(c.score)} 승리를 더한 ${josa(c.club, '은/는')} 승점 ${c.points}점, 진 ${josa(c.opp, '은/는')} ${c.oppRank}위입니다.`,
  },
  {
    id: 'eu-duel-2',
    on: 'duel',
    fits: (c) => c.duel === 'title' && c.result === 'W' && c.rank === 1 && (c.leadBy ?? 0) >= 1 && c.left >= 1,
    headline: (c) => `선두 ${c.club}, 맞대결 잡고 ${josa(c.opp, '을/를')} 떼어 냈다`,
    body: (c) =>
      `맨 윗자리가 걸린 경기에서 ${josa(tight(c.score), '으로/로')} 이겼습니다. 2위와는 승점 ${c.leadBy}점 차, 리그는 ${c.left}경기 남았습니다.`,
  },
  {
    id: 'eu-duel-3',
    on: 'duel',
    fits: (c) => c.duel === 'title' && c.result === 'W' && c.oppRank === 1 && (c.topGap ?? 0) >= 1,
    headline: (c) => `선두 ${c.opp} 잡은 3점, 이제 승점 ${c.topGap}점 차`,
    body: (c) =>
      `맞대결을 ${josa(tight(c.score), '으로/로')} 이긴 ${josa(c.club, '은/는')} 3점을 얻고 ${josa(c.opp, '은/는')} 한 점도 얻지 못했습니다. 맨 윗자리는 아직 ${c.opp}, 하지만 ${c.rank}위에서 올려다보는 거리가 그만큼 짧아졌습니다.`,
  },
  {
    id: 'eu-duel-4',
    on: 'duel',
    fits: (c) => c.duel === 'title' && c.result === 'D' && near(c),
    headline: (c) => `위쪽 맞대결 ${tight(c.score)}, 두 팀 간격은 그대로`,
    body: (c) =>
      `${josa(c.club, '과/와')} ${josa(c.opp, '이/가')} 1점씩 받아 서로의 승점 차는 경기 전과 같습니다. 이득을 본 팀이 있다면 이 경기를 지켜보던 다른 쪽입니다.`,
  },
  {
    id: 'eu-duel-5',
    on: 'duel',
    fits: (c) => c.duel === 'title' && c.result === 'L' && c.title === 'open' && (c.topGap ?? 0) >= 1 && c.left >= 1,
    headline: (c) => `우승 경쟁에서 3점 내준 ${c.club}, 상대가 하필 ${c.opp}`,
    body: (c) =>
      `${tight(c.score)} 패배 뒤 선두와의 승점 차는 ${c.topGap}점입니다. 남은 ${c.left}경기에서는 이기는 것에 더해 남의 결과도 들여다봐야 합니다.`,
  },
  {
    id: 'eu-duel-6',
    on: 'duel',
    fits: (c) => c.duel === 'title' && c.result === 'L' && c.rank === 1 && c.climbed === 0 && (c.leadBy ?? 0) >= 1 && c.left >= 1,
    headline: (c) => `맞대결은 졌고 선두는 지켰다, ${c.club} ${c.points}점`,
    body: (c) =>
      `${c.opp}에 ${josa(tight(c.score), '으로/로')} 졌는데도 순위표 맨 윗줄은 바뀌지 않았습니다. 다만 2위와의 승점 차는 ${c.leadBy}점, 다음 라운드부터는 뒤가 신경 쓰입니다.`,
  },
  {
    id: 'eu-duel-7',
    on: 'duel',
    fits: (c) => c.duel === 'top4' && c.result === 'W' && (c.rank ?? 99) <= 4 && (c.top4Gap ?? 0) >= 1 && forFourth(c),
    headline: (c) => `4위 안 자리싸움, 3점은 ${josa(c.club, '이/가')} 챙겼다`,
    body: (c) =>
      `같은 자리를 노리는 ${josa(c.opp, '을/를')} ${josa(tight(c.score), '으로/로')} 이겨 승점 3점을 얻고 상대의 승점은 묶어 뒀습니다. ${c.rank}위 ${josa(c.club, '과/와')} 5위의 승점 차는 ${c.top4Gap}점입니다.`,
  },
  {
    id: 'eu-duel-8',
    on: 'duel',
    fits: (c) => c.duel === 'top4' && c.result === 'W' && (c.top4Gap ?? 0) <= -1 && near(c) && top4InReach(c),
    headline: (c) => `${c.opp} 잡은 ${c.club}, 4위까지 승점 ${-c.top4Gap!}점`,
    body: (c) =>
      `경기 전 승점 차가 다섯 점을 넘지 않던 두 팀이 만났습니다. ${josa(tight(c.score), '으로/로')} 이긴 쪽은 ${c.rank}위, 진 쪽은 ${c.oppRank}위로 ${c.left}경기를 남겨 두고 있습니다.`,
  },
  {
    id: 'eu-duel-9',
    on: 'duel',
    fits: (c) => c.duel === 'top4' && c.result === 'D' && forFourth(c) && top4InReach(c),
    headline: (c) => `4위 다툼 맞대결은 ${tight(c.score)}, 웃은 팀이 없다`,
    body: (c) =>
      `순위는 ${c.club} ${c.rank}위, ${c.opp} ${c.oppRank}위입니다. 서로를 떼어 놓으려던 경기에서 1점씩만 들고 나왔습니다.`,
  },
  {
    id: 'eu-duel-10',
    on: 'duel',
    fits: (c) => c.duel === 'top4' && c.result === 'L' && (c.top4Gap ?? 0) <= -1 && top4InReach(c),
    headline: (c) => `${c.opp}에 내준 3점, ${c.club} 4위와 승점 ${-c.top4Gap!}점 차`,
    body: (c) =>
      `이겼다면 3점을 얻고 상대를 묶어 둘 수 있던 경기였습니다. ${tight(c.score)} 패배, ${c.rank}위 ${c.club}에게 남은 리그 경기는 ${c.left}경기입니다.`,
  },
  {
    id: 'eu-duel-11',
    on: 'duel',
    fits: (c) => c.duel === 'top4' && c.result === 'L' && (c.rank ?? 99) <= 4 && (c.top4Gap ?? 0) >= 1 && c.left >= 1 && forFourth(c),
    headline: (c) => `맞대결은 졌고 자리는 남았다, ${c.club} ${c.rank}위`,
    body: (c) =>
      `${tight(c.score)}, 4위 안을 함께 다투는 ${c.opp}에 승점을 내줬습니다. ${c.top4Gap! <= 4 ? `5위와 ${c.top4Gap}점 차인 만큼 다음 라운드에는 등 뒤도 살펴야 합니다` : `그래도 5위와는 아직 승점 ${c.top4Gap}점 차가 있습니다`}.`,
  },
  {
    id: 'eu-duel-12',
    on: 'duel',
    fits: (c) => c.result === 'W' && c.before?.result === 'W',
    headline: (c) => `두 번 만나 두 번 이겼다, ${c.club}의 ${c.opp}전`,
    body: (c) =>
      `${c.before!.stage}에 ${tight(c.before!.score)}, 이번에 ${tight(c.score)}${was(tight(c.score))}. 순위표에서 어깨를 맞댄 팀에게서 한 시즌에 여섯 점을 가져온 셈입니다.`,
  },
  {
    id: 'eu-duel-13',
    on: 'duel',
    fits: (c) => c.duel === 'relegation' && c.result === 'W' && near(c) && (c.dropGap ?? 0) >= 1,
    headline: (c) => `아래쪽 맞대결 잡은 ${c.club}, 맨 아래 세 팀과 승점 ${c.dropGap}점 차`,
    body: (c) =>
      `강등권을 함께 피해야 하는 ${josa(c.opp, '을/를')} ${josa(tight(c.score), '으로/로')} 이겼습니다. ${c.club} ${c.rank}위, ${c.opp} ${c.oppRank}위로 자리가 갈렸습니다.`,
  },
  {
    id: 'eu-duel-14',
    on: 'duel',
    fits: (c) => c.duel === 'relegation' && c.result === 'W' && (c.dropGap ?? 0) <= -1 && -c.dropGap! <= c.left * 3,
    headline: (c) => `급한 3점은 챙겼다, ${c.club} ${c.rank}위`,
    body: (c) =>
      `하위권끼리 만난 경기에서 ${josa(c.opp, '을/를')} ${josa(tight(c.score), '으로/로')} 잡았습니다. 강등권 바로 위 팀과의 승점 차는 ${-c.dropGap!}점, 리그는 ${c.left}경기 남았습니다.`,
  },
  {
    id: 'eu-duel-15',
    on: 'duel',
    fits: (c) => c.duel === 'relegation' && c.result === 'D' && near(c) && c.left >= 1,
    headline: (c) => `하위권 맞대결 ${tight(c.score)}, 급한 불은 그대로`,
    body: (c) =>
      `두 팀 모두에 필요한 것은 3점이었습니다. 한 점씩 나눈 결과 순위는 ${c.club} ${c.rank}위, ${c.opp} ${c.oppRank}위로 적혔습니다.`,
  },
  {
    id: 'eu-duel-16',
    on: 'duel',
    fits: (c) => c.duel === 'relegation' && c.result === 'L' && c.dropGap !== undefined && c.dropGap <= c.left * 3 && c.rank !== undefined && c.left >= 1,
    headline: (c) => `잡아야 할 팀에 졌다, ${c.club} ${c.rank}위`,
    body: (c) =>
      `${c.opp}전 ${tight(c.score)}, ${toThatRival(c)} 3점을 줬습니다. ${
        c.rank! > c.size - 3
          ? `${c.left}경기를 남기고 강등권에 있습니다.`
          : c.dropGap === 0
            ? '강등권 팀과는 승점이 같습니다.'
            : `강등권과는 승점 ${c.dropGap}점 차입니다.`
      }`,
  },
  {
    id: 'eu-duel-17',
    on: 'duel',
    fits: (c) => c.duel === 'relegation' && c.result === 'L' && goalsKnown(c) && noOwnGoal(c.goals),
    headline: (c) => `${at(c.oppGoals[c.us].minute)}에 기운 하위권 맞대결, 3점은 ${c.opp}`,
    body: (c) =>
      `순위표 아래쪽에서 만난 두 팀의 결승점은 ${at(c.oppGoals[c.us].minute)}에 나왔습니다. ${josa(c.club, '은/는')} ${c.us === 0 ? '한 골도 넣지 못하고' : `${c.us}골을 넣고도`} ${josa(tight(c.score), '으로/로')} 졌습니다.`,
  },
  {
    id: 'eu-duel-18',
    on: 'duel',
    fits: (c) => c.duel === 'title' && c.result === 'L' && near(c),
    headline: (c) => `위쪽 맞대결에서 웃은 쪽은 ${c.opp}`,
    body: (c) =>
      `${josa(c.club, '은/는')} ${josa(tight(c.score), '으로/로')} 지고 ${c.rank}위, ${josa(c.opp, '은/는')} ${c.oppRank}위입니다. 승점이 비슷하던 상대에게 3점을 통째로 내줬습니다.`,
  },
  {
    id: 'eu-duel-19',
    on: 'duel',
    fits: (c) => c.duel === 'top4' && c.result === 'W' && near(c) && c.rank! < c.oppRank!,
    headline: (c) => `위쪽 줄 세우기, ${josa(c.club, '이/가')} ${c.opp} 앞에 섰다`,
    body: (c) =>
      `맞대결을 ${josa(tight(c.score), '으로/로')} 이긴 쪽이 앞줄에 섭니다. 승점 ${c.points}점의 ${josa(c.club, '이/가')} ${c.rank}위, ${josa(c.opp, '은/는')} ${c.oppRank}위입니다.`,
  },
  {
    id: 'eu-duel-20',
    on: 'duel',
    fits: (c) => c.result === 'W' && goalsKnown(c) && c.goals[c.them].ownGoal !== true && c.rank !== undefined,
    headline: (c) => `${c.goals[c.them].name} ${at(c.goals[c.them].minute)} 결승골, 순위 싸움 상대를 눌렀다`,
    body: (c) =>
      `순위표에서 가까이 있던 ${josa(c.opp, '과/와')}의 경기가 그 골로 갈려 ${tight(c.score)} 승리로 끝났습니다. 이제 ${josa(c.club, '은/는')} 승점 ${c.points}점, ${c.leagueName} ${c.rank}위입니다.`,
  },
  {
    id: 'eu-duel-21',
    on: 'duel',
    fits: (c) => c.duel !== 'relegation' && c.result === 'L' && goalsKnown(c) && noOwnGoal(c.goals) && c.rank !== undefined,
    headline: (c) => `결승점은 ${at(c.oppGoals[c.us].minute)}, 순위 싸움의 3점은 ${c.opp}에`,
    body: (c) =>
      `${josa(c.club, '은/는')} 유효슈팅을 ${c.onTarget === 0 ? '하나도 남기지 못하고' : `${c.onTarget}개 남기고`} ${josa(tight(c.score), '으로/로')} 졌습니다. 순위표에서는 ${c.rank}위, 승점은 ${c.points}점에 멈춰 있습니다.`,
  },
  {
    id: 'eu-duel-22',
    on: 'duel',
    fits: (c) => c.result === 'D' && Math.abs(c.shots - c.oppShots) <= 3,
    headline: (c) => `슈팅도 ${c.shots} 대 ${c.oppShots}, 붙어 다니는 ${josa(c.club, '과/와')} ${c.opp}`,
    body: (c) =>
      `순위표에서 가까이 있던 두 팀은 경기에서도 거리를 벌리지 못했습니다. 스코어 ${tight(c.score)}, 승점은 1점씩입니다.`,
  },
  {
    id: 'eu-duel-23',
    on: 'duel',
    fits: (c) => c.duel !== 'relegation' && c.result === 'W' && c.rank === 1 && (c.climbed ?? 0) >= 1 && c.leadBy !== undefined,
    headline: (c) => `${c.opp} 잡고 맨 위로, ${c.club} ${c.leagueName} 선두`,
    body: (c) =>
      `${tight(c.score)} 승리와 함께 이 라운드 전까지 남의 자리였던 1위가 ${c.club}의 것이 됐습니다. 승점은 ${c.points}점, ${c.leadBy! > 0 ? `2위와는 ${c.leadBy}점 차입니다` : '바로 뒤 2위와 승점이 같습니다'}.`,
  },
  {
    id: 'eu-ko_first-16',
    on: 'ko_first',
    fits: (c) => c.ko!.state === 'won1' && c.venue === 'home',
    headline: (c) => `먼저 웃은 ${c.club}, 2차전은 ${c.opp} 원정`,
    body: (c) =>
      `${c.ko!.round} 1차전을 ${josa(tight(c.score), '으로/로')} 이겼습니다. ${gap(c) === 1 ? '비기기만 해도 되는' : `${count(gap(c) - 1)} 골 차로 져도 되는`} 2차전이지만 상대 구장에서 90분을 더 버텨야 ${c.ko!.next}입니다.`,
  },
  {
    id: 'eu-ko_first-17',
    on: 'ko_first',
    fits: (c) => c.ko!.state === 'won1' && c.hero !== undefined && !c.hero.isGk && c.hero.goals >= 1,
    headline: (c) => `${c.hero!.name} 평점 ${c.hero!.rating.toFixed(1)}, ${c.club} ${c.ko!.round} 1차전 승리`,
    body: (c) =>
      `${c.opp}전 ${tight(c.score)} 승리에서 ${josa(c.hero!.name, '이/가')} ${c.hero!.goals}골을 넣었습니다. ${josa(c.club, '은/는')} ${c.venue === 'home' ? '원정' : '홈'} 2차전을 ${count(gap(c))} 골 앞선 채 시작합니다.`,
  },
  {
    id: 'eu-ko_first-18',
    on: 'ko_first',
    fits: (c) => c.ko!.state === 'lost1',
    headline: (c) => `1차전을 놓친 ${c.club}, 슈팅은 ${c.shots} 대 ${c.oppShots}`,
    body: (c) =>
      `${c.opp}에 ${josa(tight(c.score), '으로/로')} 졌습니다. ${c.ko!.next}에 가려면 ${c.venue === 'home' ? '원정' : '홈'} 2차전에서 ${count(gap(c))} 골 차부터 따라잡아야 합니다.`,
  },
  /* ---------------------------------------------------------------- the last night of the league phase: what the final place means */
  {
    id: 'eu-europe-35',
    on: 'europe',
    fits: (c) => done(c) && inTop8(c),
    headline: (c) => `플레이오프는 건너뛴다, ${c.club} 유럽 ${c.rank}위로 16강 직행`,
    body: (c) =>
      `36개 팀 가운데 여덟 팀만 받는 자리를 ${josa(c.club, '이/가')} 챙겼습니다. 마지막 ${c.opp}전은 ${tight(c.score)}, 여덟 경기 승점은 ${c.points}점입니다.`,
  },
  {
    id: 'eu-europe-36',
    on: 'europe',
    fits: (c) => done(c) && inTop8(c) && c.result === 'L',
    headline: (c) => `마지막 날 졌어도 ${c.rank}위, ${c.club} 16강 직행`,
    body: (c) =>
      `${c.opp}에 ${josa(tight(c.score), '으로/로')} 지고도 여덟 팀 안에 남았습니다. 먼저 모아 둔 승점 ${c.points}점이 플레이오프 두 경기를 덜어 줬습니다.`,
  },
  {
    id: 'eu-europe-37',
    on: 'europe',
    fits: (c) => done(c) && inTop8(c) && c.result !== 'L',
    headline: (c) => `유럽 ${c.rank}위 ${c.club}, 다음 경기는 16강`,
    body: (c) =>
      `${josa(c.opp, '과/와')}의 8차전을 ${josa(tight(c.score), '으로/로')} 마쳐 승점은 ${c.points}점이 됐습니다. 직행한 팀은 플레이오프가 끝나기를 기다렸다가 거기서 올라온 팀을 만납니다.`,
  },
  {
    id: 'eu-europe-38',
    on: 'europe',
    fits: (c) => done(c) && c.rank === 24,
    headline: (c) => `24위 막차, ${c.club} 플레이오프에 턱걸이했다`,
    body: (c) =>
      `한 계단만 더 내려갔으면 유럽 일정이 끝나는 자리였습니다. ${josa(c.club, '은/는')} ${c.opp}전 ${tight(c.score)}까지 승점 ${c.points}점을 모아 플레이오프에 나가는 마지막 팀이 됐습니다.`,
  },
  {
    id: 'eu-europe-39',
    on: 'europe',
    fits: (c) => done(c) && inPlayoffs(c),
    headline: (c) => `${c.club} 유럽 ${c.rank}위, 직행은 아니고 탈락도 아니다`,
    body: (c) =>
      `16강 직행은 8위까지, 플레이오프는 24위까지입니다. 8차전 ${c.opp}전을 ${josa(tight(c.score), '으로/로')} 마친 ${josa(c.club, '은/는')} 승점 ${c.points}점으로 그 사이에 섰습니다.`,
  },
  {
    id: 'eu-europe-40',
    on: 'europe',
    fits: (c) => done(c) && inPlayoffs(c),
    headline: (c) => `유럽 일정은 이어진다, ${c.club} ${c.rank}위로 플레이오프 진출`,
    body: (c) =>
      `리그 페이즈 마지막 경기 ${c.opp}전의 스코어는 ${tight(c.score)}${was(tight(c.score))}. 승점 ${c.points}점의 ${josa(c.club, '은/는')} 플레이오프에서 한 팀을 넘으면 16강에 갑니다.`,
  },
  {
    id: 'eu-europe-41',
    on: 'europe',
    fits: (c) => done(c) && c.rank === 25,
    headline: (c) => `25위, 하필 한 계단… ${c.club} 챔피언스리그 탈락`,
    body: (c) =>
      `플레이오프에 나가는 팀은 24위까지입니다. ${c.opp}전을 ${josa(tight(c.score), '으로/로')} 마친 ${josa(c.club, '은/는')} 승점 ${c.points}점으로 그 바로 아래 칸에 이름을 올렸습니다.`,
  },
  {
    id: 'eu-europe-42',
    on: 'europe',
    fits: (c) => done(c) && outside(c) && c.result === 'L',
    headline: (c) => `${c.opp}전 패배로 끝난 유럽, ${c.club} 최종 ${c.rank}위`,
    body: (c) =>
      `8차전 스코어는 ${tight(c.score)}, 여덟 경기 승점은 ${c.points}점입니다. 플레이오프에 나가는 24개 팀 명단에 ${c.club}의 이름은 없습니다.`,
  },
  {
    id: 'eu-europe-43',
    on: 'europe',
    fits: (c) => done(c) && outside(c) && c.result === 'D',
    headline: (c) => `1점으로는 닿지 않았다, ${c.club} ${c.rank}위로 유럽 탈락`,
    body: (c) =>
      `마지막 날 ${josa(c.opp, '과/와')} ${josa(tight(c.score), '으로/로')} 비겼습니다. 승점은 ${c.points}점에서 멈췄고, 24위까지 나가는 플레이오프에 ${c.club}의 자리는 없습니다.`,
  },
  {
    id: 'eu-europe-44',
    on: 'europe',
    fits: (c) => done(c) && outside(c) && c.result === 'W',
    headline: (c) => `이기고 떠난다, ${c.club} 챔피언스리그 ${c.rank}위 탈락`,
    body: (c) =>
      `마지막 상대 ${josa(c.opp, '을/를')} ${josa(tight(c.score), '으로/로')} 이긴 기쁨은 최종 순위가 나올 때까지였습니다. 승점 ${c.points}점으로는 플레이오프에 나갈 수 없습니다.`,
  },
  {
    id: 'eu-europe-45',
    on: 'europe',
    fits: (c) => done(c) && outside(c),
    headline: (c) => `챔피언스리그 ${c.rank}위, ${josa(c.club, '은/는')} 여기까지다`,
    body: (c) =>
      `리그 페이즈 여덟 경기에서 얻은 승점은 ${c.points}점입니다. 플레이오프는 24위까지라 ${josa(c.club, '은/는')} ${c.opp}전 ${josa(tight(c.score), '을/를')} 끝으로 이번 유럽 일정을 마칩니다.`,
  },
  {
    id: 'eu-europe-46',
    on: 'europe',
    fits: (c) => isLastNight(c) && routed(c) && inTop8(c),
    headline: (c) => `마지막 날 ${c.them}골 내주고도 16강 직행, ${c.club} ${c.rank}위`,
    body: (c) =>
      `${c.opp}에 ${josa(tight(c.score), '으로/로')} 크게 지고도 여덟 팀 안에 들어 플레이오프 없이 16강에 오릅니다. 이날의 스코어보다 앞선 일곱 경기에서 모은 승점 ${c.points}점이 더 힘이 셌습니다.`,
  },
  {
    id: 'eu-europe-47',
    on: 'europe',
    fits: (c) => isLastNight(c) && routed(c) && inPlayoffs(c),
    headline: (c) => `${c.opp}에 ${c.them}골 내준 ${c.club}, 그래도 플레이오프는 간다`,
    body: (c) =>
      `${c.opp}에 ${josa(tight(c.score), '으로/로')} 크게 지고도 ${c.rank}위로 플레이오프에 올랐습니다. 승점 ${c.points}점은 모두 앞선 일곱 경기에서 모아 둔 것입니다.`,
  },
  {
    id: 'eu-europe-48',
    on: 'europe',
    fits: (c) => isLastNight(c) && routed(c) && outside(c),
    headline: (c) => `마지막 날 ${tight(c.score)} 대패, ${c.club}의 유럽은 ${c.rank}위에서 끝났다`,
    body: (c) =>
      `${josa(c.club, '이/가')} ${c.opp}에 ${josa(tight(c.score), '으로/로')} 크게 졌습니다. 여덟 경기 승점 ${c.points}점으로는 24위까지 나가는 플레이오프에 오를 수 없습니다.`,
  },
  {
    id: 'eu-europe-49',
    on: 'europe',
    fits: (c) => c.left >= 1 && outside(c) && !isPlayoffInReach(c),
    headline: (c) => `${c.left}경기 남기고 유럽 탈락 확정, ${c.club} ${c.rank}위`,
    body: (c) =>
      `${c.opp}전을 ${josa(tight(c.score), '으로/로')} 마친 뒤 승점은 ${c.points}점입니다. ${
        c.left === 1 ? '마지막 경기를 이겨도' : `남은 ${count(c.left)} 경기를 모두 이겨도`
      } 24위의 승점을 따라잡지 못해 플레이오프에는 나갈 수 없습니다.`,
  },
];
