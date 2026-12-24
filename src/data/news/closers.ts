import type { MatchCloser, StoryContext } from '../../types/storyContext';
import { josa, josaOf } from '../../utils/josa';
import { at, isPlayoffInReach, tight } from './cues';

type Fits = (c: StoryContext) => boolean;

const COUNT = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열', '열한', '열두', '열세', '열네', '열다섯', '열여섯', '열일곱', '열여덟', '열아홉'];
const count = (n: number): string => COUNT[n] ?? String(n);
const was = (word: string | number): string => `${josaOf(word, '이/가') === '이' ? '이었' : '였'}습니다`;
const verdict = (result: 'W' | 'D' | 'L'): string => (result === 'W' ? '이겼' : result === 'L' ? '졌' : '비겼');

const inLeague: Fits = (c) => c.comp === 'league';
/** The table says nothing before the fourth round */
const tableOn: Fits = (c) => inLeague(c) && c.round >= 4 && c.rank !== undefined;
const inBottom: Fits = (c) => c.rank !== undefined && c.rank > c.size - 3;
const hasNext: Fits = (c) => c.nextUp !== undefined;
const nextRanked: Fits = (c) => tableOn(c) && c.nextUp?.rank !== undefined;
const metBefore: Fits = (c) => (c.rivalry?.p ?? 0) >= 2;
/** Places in the Champions League table are worth a word from the third match on */
const phaseOn: Fits = (c) => c.rank !== undefined && c.round >= 3;
const climbedBy = (c: StoryContext): number => c.climbed ?? 0;

/** Every goal of the match is on the sheet */
const goalsKnown: Fits = (c) => c.goals.length === c.us && c.oppGoals.length === c.them;
/** ninety minutes and no more; a domestic cup tie shows extra time only in its goals */
const regular: Fits = (c) => c.ko?.extraTime !== true && [...c.goals, ...c.oppGoals].every((g) => g.minute <= 90);
const noOwnGoal = (list: StoryContext['goals']): boolean => !list.some((g) => g.ownGoal);
/** the score once the goal at `minute` has counted, seen from us */
const leadAt = (c: StoryContext, minute: number): number =>
  c.goals.filter((g) => g.minute <= minute).length - c.oppGoals.filter((g) => g.minute <= minute).length;
/** their first goal decided who chased: from then on we were behind all the time */
const chasedFrom = (c: StoryContext): number | undefined => {
  const first = c.oppGoals[0]?.minute;
  return first !== undefined && minutesOf(c)[0] === first && minutesOf(c).every((m) => leadAt(c, m) < 0) ? first : undefined;
};
const minutesOf = (c: StoryContext): number[] => [...c.goals, ...c.oppGoals].map((g) => g.minute).sort((a, b) => a - b);
const early = (list: StoryContext['goals']): number => list.filter((g) => g.minute <= 45).length;
const earlyGoals = (c: StoryContext): number => early(c.goals) + early(c.oppGoals);
const lateGoals = (c: StoryContext): number => c.us + c.them - earlyGoals(c);
const ballSide = (c: StoryContext): string => (c.ball >= 50 ? c.club : c.opp);
const aggDiff = (c: StoryContext): number => {
  const [us, them] = (c.ko?.agg ?? '0 - 0').split(' - ').map(Number);
  return us - them;
};

/** v13.1.0 last sentences of a match article: table, next match, history, numbers. Entries are only ever added at the end. */
export const MATCH_CLOSERS: readonly MatchCloser[] = [
  /* the next match */
  {
    id: 'cl-any-1',
    on: 'any',
    fits: hasNext,
    text: (c) => `다음 경기는 ${c.nextUp!.opp}전, ${c.nextUp!.venue === 'home' ? '안방' : '원정'} 경기입니다.`,
  },
  {
    id: 'cl-any-2',
    on: 'any',
    fits: nextRanked,
    text: (c) => `${c.club}의 다음 라운드 상대는 ${c.nextUp!.rank}위 ${c.nextUp!.opp}입니다.`,
  },
  {
    id: 'cl-any-3',
    on: 'any',
    fits: (c) => c.nextUp?.venue === 'away',
    text: (c) => `이제 ${c.nextUp!.opp} 원정을 준비할 차례입니다.`,
  },
  {
    id: 'cl-any-4',
    on: 'any',
    fits: (c) => c.nextUp?.venue === 'home',
    text: (c) => `다음 라운드에는 ${josa(c.nextUp!.opp, '을/를')} 안방으로 불러들입니다.`,
  },
  {
    id: 'cl-any-5',
    on: 'any',
    fits: (c) => c.venue === 'home' && c.nextUp?.venue === 'home',
    text: (c) => `홈 경기가 한 번 더 이어져 ${josa(c.nextUp!.opp, '과/와')} 만납니다.`,
  },
  {
    id: 'cl-any-6',
    on: 'any',
    fits: (c) => c.venue === 'away' && c.nextUp?.venue === 'away',
    text: (c) => `다음 경기도 원정입니다. 이번에는 ${c.nextUp!.opp}의 구장으로 갑니다.`,
  },
  {
    id: 'cl-any-7',
    on: 'any',
    fits: hasNext,
    text: (c) => `일정표 다음 칸에는 ${c.nextUp!.opp}전(${c.nextUp!.venue === 'home' ? '홈' : '원정'})이 적혀 있습니다.`,
  },
  {
    id: 'cl-any-8',
    on: 'any',
    fits: (c) => nextRanked(c) && c.nextUp!.rank! <= c.rank! - 2,
    text: (c) => `다음 경기에서 만날 ${josa(c.nextUp!.opp, '은/는')} ${c.nextUp!.rank}위, ${c.club}보다 ${count(c.rank! - c.nextUp!.rank!)} 계단 위에 있습니다.`,
  },
  {
    id: 'cl-any-9',
    on: 'any',
    fits: (c) => nextRanked(c) && c.nextUp!.rank! >= c.rank! + 2,
    text: (c) => `다음 라운드 상대 ${josa(c.nextUp!.opp, '은/는')} ${c.club}보다 ${count(c.nextUp!.rank! - c.rank!)} 계단 아래에 있습니다.`,
  },
  {
    id: 'cl-any-10',
    on: 'any',
    fits: (c) => nextRanked(c) && Math.abs(c.nextUp!.rank! - c.rank!) === 1,
    text: (c) => `순위표 바로 ${c.nextUp!.rank! < c.rank! ? '위' : '아래'} 칸의 ${josa(c.nextUp!.opp, '과/와')} 다음 라운드에 붙습니다.`,
  },
  {
    id: 'cl-any-11',
    on: 'any',
    fits: (c) => nextRanked(c) && c.nextUp!.rank === 1,
    text: (c) => `다음 라운드 상대는 지금 선두인 ${c.nextUp!.opp}입니다.`,
  },
  {
    id: 'cl-any-12',
    on: 'any',
    fits: (c) => nextRanked(c) && c.nextUp!.rank! > c.size - 3,
    text: (c) => `강등권에 있는 ${josa(c.nextUp!.opp, '이/가')} 다음 라운드 상대입니다.`,
  },
  {
    id: 'cl-loss-1',
    on: 'loss',
    fits: hasNext,
    text: (c) => `만회할 기회는 다음 경기, ${c.nextUp!.opp}전입니다.`,
  },
  {
    id: 'cl-win-1',
    on: 'win',
    fits: hasNext,
    text: (c) => `승점 3점을 챙긴 ${josa(c.club, '은/는')} 다음 라운드에 ${josa(c.nextUp!.opp, '을/를')} 만납니다.`,
  },
  {
    id: 'cl-draw-1',
    on: 'draw',
    fits: hasNext,
    text: (c) => `1점을 챙긴 ${c.club}의 다음 경기는 ${c.nextUp!.opp}전입니다.`,
  },

  /* how much is left */
  {
    id: 'cl-any-13',
    on: 'any',
    fits: (c) => inLeague(c) && c.left >= 2,
    text: (c) => `${josa(c.leagueName, '은/는')} 이제 ${c.left}경기 남았습니다.`,
  },
  {
    id: 'cl-any-14',
    on: 'any',
    fits: (c) => inLeague(c) && c.left >= 1 && c.round >= 2,
    text: (c) => `리그 일정은 ${c.round}라운드를 지났고 ${c.left}경기가 더 있습니다.`,
  },
  {
    id: 'cl-any-15',
    on: 'any',
    fits: (c) => inLeague(c) && c.round === c.left,
    text: (c) => `이 경기로 ${c.leagueName} 일정의 꼭 절반을 마쳤습니다.`,
  },
  {
    id: 'cl-any-16',
    on: 'any',
    fits: (c) => inLeague(c) && c.left >= 2 && c.left <= 12,
    text: (c) => `남은 리그 ${c.left}경기에 걸린 승점은 모두 ${c.left * 3}점입니다.`,
  },
  {
    id: 'cl-any-17',
    on: 'any',
    fits: (c) => inLeague(c) && c.left === 1,
    text: () => `이제 리그는 마지막 라운드 하나만 남았습니다.`,
  },
  {
    id: 'cl-any-18',
    on: 'any',
    fits: (c) => inLeague(c) && c.left === 0,
    text: (c) => `${josa(c.leagueName, '은/는')} ${c.round}라운드를 끝으로 시즌을 마쳤습니다.`,
  },
  {
    id: 'cl-any-19',
    on: 'any',
    fits: (c) => inLeague(c) && c.left >= 2 && c.left <= 9,
    text: (c) => (c.left <= 5 ? '남은 리그 경기는 이제 한 손으로 셀 수 있습니다.' : '남은 리그 경기는 이제 열 손가락 안에 들어옵니다.'),
  },
  {
    id: 'cl-any-20',
    on: 'any',
    fits: (c) => inLeague(c) && c.round === 1,
    text: () => `이제 한 경기를 치렀을 뿐이라 순위표는 아직 큰 의미가 없습니다.`,
  },
  {
    id: 'cl-any-21',
    on: 'any',
    fits: (c) => inLeague(c) && (c.round === 2 || c.round === 3),
    text: (c) => `아직 ${c.round}라운드라 순위표를 따지기에는 이릅니다.`,
  },
  {
    id: 'cl-any-22',
    on: 'any',
    fits: (c) => inLeague(c) && c.round >= 2 && c.round <= 5 && (c.points ?? 0) >= 1,
    text: (c) => `개막하고 ${c.round}경기에서 ${josa(c.club, '이/가')} 모은 승점은 ${c.points}점입니다.`,
  },
  {
    id: 'cl-any-23',
    on: 'any',
    fits: (c) => inLeague(c) && c.round <= 5,
    text: (c) => `시즌은 이제 막 시작했고 리그는 아직 ${c.left}경기가 남아 있습니다.`,
  },

  /* shots */
  {
    id: 'cl-any-24',
    on: 'any',
    text: (c) => `슈팅은 ${c.club} ${c.shots}개, ${c.opp} ${c.oppShots}개였습니다.`,
  },
  {
    id: 'cl-any-25',
    on: 'any',
    fits: (c) => c.onTarget !== c.oppOnTarget,
    text: (c) =>
      `유효슈팅은 ${c.onTarget} 대 ${josa(c.oppOnTarget, '으로/로')} ${c.onTarget > c.oppOnTarget ? c.club : c.opp} 쪽이 많았습니다.`,
  },
  {
    id: 'cl-any-26',
    on: 'any',
    fits: (c) => c.onTarget === c.oppOnTarget && c.onTarget >= 1,
    text: (c) => `골문 안으로 향한 슈팅은 양 팀이 똑같이 ${c.onTarget}개씩이었습니다.`,
  },
  {
    id: 'cl-any-27',
    on: 'any',
    text: (c) => `두 팀이 주고받은 슈팅은 모두 ${c.shots + c.oppShots}개입니다.`,
  },
  {
    id: 'cl-any-28',
    on: 'any',
    fits: (c) => c.onTarget >= 1 && c.shots > c.onTarget,
    text: (c) => `${josa(c.club, '이/가')} 때린 슈팅 ${c.shots}개 가운데 골문 안으로 간 것은 ${c.onTarget}개입니다.`,
  },
  {
    id: 'cl-any-29',
    on: 'any',
    fits: (c) => c.us >= 1 && c.onTarget > c.us && noOwnGoal(c.goals),
    text: (c) => `${c.club}의 유효슈팅 ${c.onTarget}개 중 골이 된 것은 ${c.us}개입니다.`,
  },
  {
    id: 'cl-win-2',
    on: 'win',
    fits: (c) => c.oppShots - c.shots >= 2,
    text: (c) => `${c.club}의 슈팅은 상대보다 ${c.oppShots - c.shots}개 적었지만 골은 더 많았습니다.`,
  },
  {
    id: 'cl-loss-2',
    on: 'loss',
    fits: (c) => c.shots - c.oppShots >= 2,
    text: (c) => `슈팅을 ${c.shots - c.oppShots}개 더 때린 쪽은 ${c.club}${was(c.club)}.`,
  },
  {
    id: 'cl-any-30',
    on: 'any',
    fits: (c) => c.result !== 'L' && c.oppOnTarget <= 2,
    text: (c) =>
      c.oppOnTarget === 0
        ? `${josa(c.opp, '은/는')} 경기 내내 유효슈팅을 하나도 기록하지 못했습니다.`
        : `${josa(c.opp, '은/는')} 끝까지 유효슈팅 ${c.oppOnTarget}개에 그쳤습니다.`,
  },
  {
    id: 'cl-goalless-1',
    on: 'goalless',
    fits: (c) => c.onTarget >= 1 && c.oppOnTarget >= 1 && c.onTarget + c.oppOnTarget >= 4,
    text: (c) => `골키퍼 두 명이 막아 낸 유효슈팅을 더하면 ${c.onTarget + c.oppOnTarget}개입니다.`,
  },
  {
    id: 'cl-draw-2',
    on: 'draw',
    fits: (c) => Math.abs(c.shots - c.oppShots) <= 2,
    text: (c) => `${c.shots === c.oppShots ? `슈팅 수도 똑같이 ${c.shots}개씩이었습니다` : `슈팅 수도 ${c.shots} 대 ${josa(c.oppShots, '으로/로')} 거의 같았습니다`}.`,
  },
  {
    id: 'cl-loss-3',
    on: 'loss',
    fits: (c) => c.onTarget <= 2,
    text: (c) =>
      c.onTarget === 0
        ? `${c.opp} 골키퍼가 손을 써야 했던 슈팅은 하나도 없었습니다.`
        : `${c.opp} 골문 안으로 향한 슈팅은 ${c.onTarget}개뿐이었습니다.`,
  },

  /* the ball */
  {
    id: 'cl-any-31',
    on: 'any',
    fits: (c) => Math.abs(c.ball - 50) >= 4,
    text: (c) =>
      `점유율은 ${c.ball} 대 ${josa(100 - c.ball, '으로/로')} ${josa(ballSide(c), '이/가')} 공을 더 오래 쥐었습니다.`,
  },
  {
    id: 'cl-any-32',
    on: 'any',
    text: (c) => `${c.club}의 볼 점유율은 ${c.ball}%로 기록됐습니다.`,
  },
  {
    id: 'cl-win-3',
    on: 'win',
    fits: (c) => c.ball <= 44,
    text: (c) => `${josa(c.club, '이/가')} 공을 가진 시간은 ${c.ball}%뿐이었지만 스코어는 앞섰습니다.`,
  },
  {
    id: 'cl-loss-4',
    on: 'loss',
    fits: (c) => c.ball >= 55,
    text: (c) => `${josa(c.club, '은/는')} 점유율 ${c.ball}%를 기록하고도 경기를 내줬습니다.`,
  },
  {
    id: 'cl-any-33',
    on: 'any',
    fits: (c) => Math.abs(c.ball - 50) <= 3,
    text: (c) => `공을 가진 시간은 ${c.ball}%와 ${100 - c.ball}%, ${c.ball === 50 ? '정확히' : '거의'} 반반이었습니다.`,
  },
  {
    id: 'cl-draw-3',
    on: 'draw',
    fits: (c) => c.rank !== undefined && Math.abs(c.ball - 50) >= 6,
    text: (c) => `${josa(ballSide(c), '이/가')} 공을 ${Math.max(c.ball, 100 - c.ball)}%나 쥐고도 승부는 나지 않았습니다.`,
  },

  /* saves */
  {
    id: 'cl-keeper-1',
    on: 'keeper',
    text: (c) => `${c.keeper!.name}의 선방은 모두 ${c.keeper!.saves}개로 집계됐습니다.`,
  },
  {
    id: 'cl-keeper-2',
    on: 'keeper',
    text: (c) => `골키퍼 ${josa(c.keeper!.name, '은/는')} 유효슈팅 ${c.oppOnTarget === c.keeper!.saves ? `${c.keeper!.saves}개를 모두` : `${c.oppOnTarget}개 중 ${c.keeper!.saves}개를`} 막았습니다.`,
  },
  {
    id: 'cl-loss-5',
    on: 'loss',
    fits: (c) => c.keeper !== undefined,
    text: (c) => `골키퍼 ${c.keeper!.name}의 선방이 ${c.keeper!.saves}개나 나왔지만 패배를 막지는 못했습니다.`,
  },
  {
    id: 'cl-any-34',
    on: 'any',
    fits: (c) => c.keeper === undefined && c.oppOnTarget > c.them && noOwnGoal(c.oppGoals),
    text: (c) =>
      c.them > 0
        ? `${c.opp}의 유효슈팅 ${c.oppOnTarget}개 가운데 ${c.them}개가 골이 됐습니다.`
        : c.oppOnTarget === 1
          ? `${c.opp}의 하나뿐인 유효슈팅은 골키퍼에게 막혔습니다.`
          : `${c.opp}의 유효슈팅 ${c.oppOnTarget}개는 모두 골키퍼에게 막혔습니다.`,
  },
  {
    id: 'cl-any-35',
    on: 'any',
    fits: (c) => c.onTarget - c.us >= 3 && noOwnGoal(c.goals),
    text: (c) => `${c.opp} 골키퍼가 막아 낸 유효슈팅은 ${c.onTarget - c.us}개입니다.`,
  },

  /* half-time and the clock */
  {
    id: 'cl-any-36',
    on: 'any',
    fits: (c) => goalsKnown(c) && early(c.goals) - early(c.oppGoals) === c.halfLead,
    text: (c) => {
      const half = `${early(c.goals)}-${early(c.oppGoals)}`;
      return `전반 스코어는 ${half}${was(half)}.`;
    },
  },
  {
    id: 'cl-win-4',
    on: 'win',
    fits: (c) => c.halfLead < 0,
    text: (c) => `하프타임에는 ${josa(c.club, '이/가')} ${count(-c.halfLead)} 골 뒤져 있었습니다.`,
  },
  {
    id: 'cl-any-37',
    on: 'any',
    fits: (c) => c.result !== 'D' && c.halfLead === 0 && regular(c) && (c.ko === undefined || c.ko.leg === 0),
    text: () => `승부는 하프타임이 지난 뒤에 갈렸습니다.`,
  },
  {
    id: 'cl-loss-6',
    on: 'loss',
    fits: (c) => c.halfLead > 0,
    text: (c) => `전반을 앞선 채 마친 쪽은 ${c.club}${was(c.club)}.`,
  },
  {
    id: 'cl-draw-4',
    on: 'draw',
    fits: (c) => c.halfLead !== 0,
    text: (c) => {
      const side = c.halfLead > 0 ? c.club : c.opp;
      return `하프타임에 웃고 있던 쪽은 ${side}${was(side)}.`;
    },
  },
  {
    id: 'cl-any-38',
    on: 'any',
    fits: (c) => goalsKnown(c) && c.us + c.them >= 1 && earlyGoals(c) === 0,
    text: () => `전반에는 골이 나오지 않았습니다.`,
  },
  {
    id: 'cl-any-39',
    on: 'any',
    fits: (c) => goalsKnown(c) && c.us + c.them >= 1 && lateGoals(c) === 0,
    text: () => `점수판은 후반 내내 한 번도 움직이지 않았습니다.`,
  },
  {
    id: 'cl-any-40',
    on: 'any',
    fits: (c) => goalsKnown(c) && regular(c) && earlyGoals(c) >= 1 && lateGoals(c) >= 1,
    text: (c) => `전반에 ${count(earlyGoals(c))} 골, 후반에 ${count(lateGoals(c))} 골이 나왔습니다.`,
  },
  {
    id: 'cl-any-41',
    on: 'any',
    fits: (c) => goalsKnown(c) && c.us + c.them >= 1,
    text: (c) => `${c.us + c.them === 1 ? '경기의 하나뿐인 골은' : '경기의 첫 골은'} ${at(minutesOf(c)[0])}에 나왔습니다.`,
  },
  {
    id: 'cl-any-42',
    on: 'any',
    fits: (c) => goalsKnown(c) && c.us + c.them >= 2,
    text: (c) => `마지막으로 점수가 바뀐 시간은 ${at(minutesOf(c)[c.us + c.them - 1])}이었습니다.`,
  },
  {
    id: 'cl-any-43',
    on: 'any',
    fits: (c) => goalsKnown(c) && c.us + c.them >= 1 && minutesOf(c)[0] <= 10,
    text: (c) => `골문이 처음 열리기까지 ${at(minutesOf(c)[0])}밖에 걸리지 않았습니다.`,
  },
  {
    id: 'cl-goalless-2',
    on: 'goalless',
    fits: (c) => c.rank !== undefined,
    text: () => `두 팀은 승점을 1점씩 나눠 가졌습니다.`,
  },
  {
    id: 'cl-win-5',
    on: 'win',
    fits: (c) => new Set(c.goals.filter((g) => !g.ownGoal).map((g) => g.name)).size >= 3,
    text: (c) =>
      `${c.club}에서는 ${count(new Set(c.goals.filter((g) => !g.ownGoal).map((g) => g.name)).size)} 명이 골을 나눠 넣었습니다.`,
  },

  /* the place in the table */
  {
    id: 'cl-any-44',
    on: 'any',
    fits: tableOn,
    text: (c) => `${josa(c.club, '은/는')} 승점 ${c.points}점으로 ${c.leagueName} ${c.rank}위에 있습니다.`,
  },
  {
    id: 'cl-any-45',
    on: 'any',
    fits: (c) => tableOn(c) && c.rank! >= 2 && c.rank! <= 10,
    text: (c) => `순위표를 위에서 읽으면 ${count(c.rank!)} 번째에 ${c.club}의 이름이 나옵니다.`,
  },
  {
    id: 'cl-any-46',
    on: 'any',
    fits: tableOn,
    text: (c) => `${c.round}라운드를 마친 ${c.club}의 순위는 ${c.rank}위입니다.`,
  },
  {
    id: 'cl-any-47',
    on: 'any',
    fits: (c) => tableOn(c) && c.result !== 'W' && c.size - c.rank! >= 1 && c.size - c.rank! <= 4,
    text: (c) => `순위표를 아래에서 세면 ${josa(c.club, '은/는')} ${count(c.size - c.rank! + 1)} 번째 자리입니다.`,
  },
  {
    id: 'cl-any-48',
    on: 'any',
    fits: (c) => tableOn(c) && c.oppRank !== undefined && Math.abs(c.oppRank - c.rank!) === 1,
    text: (c) => `이 라운드가 끝난 순위표에서 ${josa(c.opp, '은/는')} ${c.club} 바로 ${c.oppRank! < c.rank! ? '위' : '아래'} 칸에 있습니다.`,
  },
  {
    id: 'cl-any-49',
    on: 'any',
    fits: (c) => tableOn(c) && c.oppRank !== undefined && Math.abs(c.oppRank - c.rank!) >= 2,
    text: (c) => `두 팀의 ${c.left === 0 ? '최종' : '현재'} 순위는 ${c.club} ${c.rank}위, ${c.opp} ${c.oppRank}위입니다.`,
  },
  {
    id: 'cl-any-50',
    on: 'any',
    fits: (c) => tableOn(c) && c.rank === 1,
    text: (c) => `순위표 맨 윗줄에는 ${c.club}의 이름이 있습니다.`,
  },
  {
    id: 'cl-loss-7',
    on: 'loss',
    fits: (c) => tableOn(c) && c.rank === c.size,
    text: (c) => `${c.left === 0 ? '최종' : '지금'} 순위표에서 ${c.club}보다 아래에 있는 팀은 없습니다.`,
  },

  /* places won and lost */
  {
    id: 'cl-win-6',
    on: 'win',
    fits: (c) => tableOn(c) && climbedBy(c) >= 1,
    text: (c) => `${c.club}의 순위는 ${count(climbedBy(c))} 계단 올라 ${c.rank}위가 됐습니다.`,
  },
  {
    id: 'cl-any-51',
    on: 'any',
    fits: (c) => tableOn(c) && c.result !== 'W' && climbedBy(c) >= 1,
    text: (c) => `${josa(c.club, '은/는')} 이기지 못했는데도 다른 팀 결과가 맞물려 ${count(climbedBy(c))} 계단 올라섰습니다.`,
  },
  {
    id: 'cl-loss-8',
    on: 'loss',
    fits: (c) => tableOn(c) && climbedBy(c) <= -1,
    text: (c) => `${c.club}의 순위는 ${count(-climbedBy(c))} 계단 내려가 ${c.rank}위입니다.`,
  },
  {
    id: 'cl-draw-5',
    on: 'draw',
    fits: (c) => tableOn(c) && climbedBy(c) <= -1,
    text: (c) => `${josa(c.club, '은/는')} 승점 1점을 보태고도 순위가 ${count(-climbedBy(c))} 계단 내려갔습니다.`,
  },
  {
    id: 'cl-any-52',
    on: 'any',
    fits: (c) => tableOn(c) && c.climbed === 0 && c.rank! > 1,
    text: (c) => `${c.club}의 순위는 지난 라운드와 같은 ${c.rank}위입니다.`,
  },
  {
    id: 'cl-any-53',
    on: 'any',
    fits: (c) => tableOn(c) && c.climbed === 0 && c.rank === 1,
    text: () => `선두 자리는 이번 라운드에도 바뀌지 않았습니다.`,
  },
  {
    id: 'cl-loss-9',
    on: 'loss',
    fits: (c) => tableOn(c) && c.climbed === 0 && !inBottom(c) && c.rank! > 1,
    text: (c) => `${josa(c.club, '은/는')} 졌지만 순위는 그대로 ${c.rank}위입니다.`,
  },
  {
    id: 'cl-win-7',
    on: 'win',
    fits: (c) => tableOn(c) && climbedBy(c) >= 3,
    text: (c) => `${josa(c.club, '은/는')} 한 라운드에 ${count(climbedBy(c))} 계단을 뛰어올랐습니다.`,
  },
  {
    id: 'cl-any-54',
    on: 'any',
    fits: (c) => tableOn(c) && c.result !== 'L' && c.rank === 1 && climbedBy(c) >= 1,
    text: (c) => `이번 라운드로 ${c.leagueName} 선두가 ${josa(c.club, '으로/로')} 바뀌었습니다.`,
  },

  /* the top */
  {
    id: 'cl-any-55',
    on: 'any',
    fits: (c) => tableOn(c) && c.rank! > 1 && c.rank! <= 6 && (c.topGap ?? 0) >= 1 && c.topGap! <= 12,
    text: (c) => `${josa(c.club, '과/와')} 선두의 승점 차는 ${c.topGap}점입니다.`,
  },
  {
    id: 'cl-any-56',
    on: 'any',
    fits: (c) => tableOn(c) && c.rank! > 1 && c.topGap === 0,
    text: (c) => `${josa(c.club, '은/는')} 승점만 보면 선두와 똑같은 ${c.points}점입니다.`,
  },
  {
    id: 'cl-any-57',
    on: 'any',
    fits: (c) => tableOn(c) && c.rank === 1 && c.title === 'open' && (c.leadBy ?? 0) >= 1 && c.left >= 1,
    text: (c) => `2위 팀은 승점 ${c.leadBy}점 뒤에서 따라오고 있습니다.`,
  },
  {
    id: 'cl-any-58',
    on: 'any',
    fits: (c) => tableOn(c) && c.rank === 1 && c.leadBy === 0 && c.left >= 1,
    text: () => `승점이 같은 2위가 바로 뒤에 붙어 있습니다.`,
  },
  {
    id: 'cl-any-59',
    on: 'any',
    fits: (c) => tableOn(c) && c.rank! > 1 && c.rank! <= 6 && (c.topGap ?? 0) >= 1 && c.topGap! <= 3 && c.left >= 1,
    text: (c) => `${josa(c.club, '은/는')} 한 경기 차로 선두를 쫓고 있습니다.`,
  },
  {
    id: 'cl-any-60',
    on: 'any',
    fits: (c) => tableOn(c) && c.rank === 1 && c.title === 'open' && (c.leadBy ?? 0) >= 4 && c.left >= 1,
    text: () => `다음 라운드 결과가 어떻게 나와도 선두는 그대로입니다.`,
  },
  {
    id: 'cl-loss-10',
    on: 'loss',
    fits: (c) => tableOn(c) && c.rank === 1 && c.climbed === 0 && (c.leadBy ?? 0) >= 1 && c.leadBy! <= 3 && c.left >= 1,
    text: () => `맨 윗자리는 지켰지만 다음 라운드 한 경기로 주인이 바뀔 수 있는 차이입니다.`,
  },
  {
    id: 'cl-loss-11',
    on: 'loss',
    fits: (c) => tableOn(c) && c.rank! <= 6 && (c.topGap ?? 0) >= 10 && c.topGap! <= 20,
    text: (c) => `${josa(c.club, '은/는')} 선두와 승점 ${c.topGap}점 떨어져 있습니다.`,
  },

  /* the title */
  {
    id: 'cl-any-61',
    on: 'any',
    fits: (c) => c.title === 'won' && c.left >= 1,
    text: (c) => `남은 ${c.left}경기와 상관없이 ${c.leagueName} 우승은 ${c.club}의 몫입니다.`,
  },
  {
    id: 'cl-any-62',
    on: 'any',
    fits: (c) => c.title === 'won' && c.left === 0,
    text: (c) => `이번 시즌 ${c.leagueName} 우승 팀은 ${c.club}입니다.`,
  },
  {
    id: 'cl-loss-12',
    on: 'loss',
    fits: (c) => tableOn(c) && c.title === 'gone' && c.rank! <= 5 && c.left >= 1,
    text: (c) => `${josa(c.club, '은/는')} 남은 경기를 다 이겨도 ${c.leagueName} 1위에 오를 수 없습니다.`,
  },
  {
    id: 'cl-any-63',
    on: 'any',
    fits: (c) => tableOn(c) && c.title === 'open' && c.rank! <= 4 && (c.topGap ?? 99) <= 6 && c.left >= 1 && c.left <= 12,
    text: (c) => `우승 경쟁은 ${c.left}경기를 더 남겨 두고 있습니다.`,
  },
  {
    id: 'cl-any-64',
    on: 'any',
    fits: (c) => tableOn(c) && c.result !== 'L' && c.title === 'open' && c.rank === 1 && (c.leadBy ?? 0) >= 1 && c.left >= 2 && c.left <= 8,
    text: (c) => `남은 ${c.left}경기를 모두 이기면 다른 팀 결과와 상관없이 우승합니다.`,
  },
  {
    id: 'cl-any-65',
    on: 'any',
    fits: (c) => inLeague(c) && c.left === 0 && c.title === 'gone' && c.rank !== undefined,
    text: (c) => `${c.leagueName} 최종 순위는 ${c.rank}위로 정해졌습니다.`,
  },

  /* fourth place */
  {
    id: 'cl-any-66',
    on: 'any',
    fits: (c) => tableOn(c) && c.rank! >= 2 && c.rank! <= 4 && (c.top4Gap ?? 0) >= 1 && c.left >= 1,
    text: (c) => `${josa(c.club, '은/는')} 5위에 승점 ${c.top4Gap}점 앞서 있습니다.`,
  },
  {
    id: 'cl-any-67',
    on: 'any',
    fits: (c) => tableOn(c) && c.rank! > 4 && c.rank! <= 10 && (c.top4Gap ?? 0) <= -1 && -c.top4Gap! <= Math.min(10, c.left * 3),
    text: (c) => `${josa(c.club, '이/가')} 4위까지 따라잡아야 할 승점은 ${-c.top4Gap!}점입니다.`,
  },
  {
    id: 'cl-any-68',
    on: 'any',
    fits: (c) => tableOn(c) && c.rank! > 4 && c.top4Gap === 0,
    text: (c) => `${josa(c.club, '은/는')} 승점이 4위와 같고 순위만 그 아래입니다.`,
  },
  {
    id: 'cl-any-69',
    on: 'any',
    fits: (c) => tableOn(c) && c.rank === 4,
    text: (c) => `상위 네 팀 가운데 맨 끝자리가 지금 ${c.club}의 자리입니다.`,
  },
  {
    id: 'cl-any-70',
    on: 'any',
    fits: (c) => tableOn(c) && c.rank! > 4 && c.rank! <= 10 && (c.top4Gap ?? 0) <= -1 && c.top4Gap! >= -3 && c.left >= 1,
    text: (c) => `${josa(c.club, '과/와')} 4위는 한 경기로 뒤집힐 수 있는 승점 차입니다.`,
  },

  /* the bottom */
  {
    id: 'cl-any-71',
    on: 'any',
    fits: (c) => tableOn(c) && inBottom(c) && (c.dropGap ?? 0) <= -1 && c.left >= 1,
    text: (c) => `${josa(c.club, '과/와')} 강등권 바로 위 팀의 승점 차는 ${-c.dropGap!}점입니다.`,
  },
  {
    id: 'cl-any-72',
    on: 'any',
    fits: (c) => tableOn(c) && inBottom(c) && c.dropGap === 0,
    text: (c) => `${josa(c.club, '은/는')} 강등권 밖의 팀과 승점이 같습니다.`,
  },
  {
    id: 'cl-any-73',
    on: 'any',
    fits: (c) => tableOn(c) && c.result !== 'L' && !inBottom(c) && climbedBy(c) >= 1 && c.rank! + climbedBy(c) > c.size - 3,
    text: (c) => `${josa(c.club, '은/는')} 이번 라운드로 강등권에서 벗어났습니다.`,
  },
  {
    id: 'cl-any-74',
    on: 'any',
    fits: (c) => tableOn(c) && !inBottom(c) && c.rank! >= c.size - 8 && (c.dropGap ?? 0) >= 1 && c.dropGap! <= Math.min(9, c.left * 3),
    text: (c) => `${josa(c.club, '은/는')} 강등권에 승점 ${c.dropGap}점 앞서 있습니다.`,
  },
  {
    id: 'cl-loss-13',
    on: 'loss',
    fits: (c) => tableOn(c) && inBottom(c) && climbedBy(c) <= -1 && c.rank! + climbedBy(c) <= c.size - 3,
    text: (c) => `${josa(c.club, '은/는')} 이번 라운드로 강등권까지 내려갔습니다.`,
  },

  /* points */
  {
    id: 'cl-any-75',
    on: 'any',
    fits: (c) => inLeague(c) && c.round >= 6 && (c.points ?? 0) >= 1,
    text: (c) => `${josa(c.club, '이/가')} ${c.round}라운드까지 쌓은 승점은 ${c.points}점입니다.`,
  },
  {
    id: 'cl-any-76',
    on: 'any',
    fits: (c) => inLeague(c) && c.round >= 8 && c.left >= 1 && (c.points ?? 0) >= 1,
    text: (c) => `${josa(c.club, '은/는')} 리그 한 경기에 평균 ${(c.points! / c.round).toFixed(1)}점씩 벌고 있습니다.`,
  },

  /* runs */
  {
    id: 'cl-win_run-1',
    on: 'win_run',
    text: (c) => `${c.club}의 리그 연승은 이제 ${c.winRun}경기로 늘었습니다.`,
  },
  {
    id: 'cl-win-8',
    on: 'win',
    fits: (c) => c.winRun === 2,
    text: (c) => `${josa(c.club, '은/는')} 지난 라운드에 이어 리그 두 경기를 내리 이겼습니다.`,
  },
  {
    id: 'cl-win_run-2',
    on: 'win_run',
    fits: (c) => c.winRun === c.round,
    text: (c) => `${josa(c.club, '은/는')} 개막 뒤 리그에서 아직 승점을 하나도 흘리지 않았습니다.`,
  },
  {
    id: 'cl-win_run-3',
    on: 'win_run',
    fits: (c) => c.winRun < c.round,
    text: (c) => `${josa(c.club, '은/는')} 마지막으로 승점을 놓친 뒤 리그 ${c.winRun}경기를 모두 이겼습니다.`,
  },
  {
    id: 'cl-unbeaten-1',
    on: 'unbeaten',
    text: (c) => `${josa(c.club, '은/는')} 리그에서 ${c.unbeatenRun}경기째 지지 않고 있습니다.`,
  },
  {
    id: 'cl-any-77',
    on: 'any',
    fits: (c) => c.result !== 'L' && c.round >= 4 && c.left >= 1 && c.unbeatenRun === c.round,
    text: (c) => `${josa(c.club, '은/는')} 이번 시즌 리그에서 아직 한 번도 지지 않았습니다.`,
  },
  {
    id: 'cl-draw-6',
    on: 'draw',
    fits: (c) => c.unbeatenRun >= 3,
    text: (c) => `비겼지만 ${c.club}의 리그 무패는 ${c.unbeatenRun}경기로 늘었습니다.`,
  },
  {
    id: 'cl-loss_run-1',
    on: 'loss_run',
    text: (c) => `${c.club}의 리그 연패는 ${c.lossRun}경기로 길어졌습니다.`,
  },
  {
    id: 'cl-loss-14',
    on: 'loss',
    fits: (c) => c.lossRun === 2,
    text: (c) => `${josa(c.club, '은/는')} 리그에서 두 경기 연속 빈손입니다.`,
  },
  {
    id: 'cl-winless-1',
    on: 'winless',
    fits: (c) => c.winlessRun < c.round,
    text: (c) => `${josa(c.club, '이/가')} 리그에서 마지막으로 이긴 뒤 ${c.winlessRun}경기가 지났습니다.`,
  },
  {
    id: 'cl-any-78',
    on: 'any',
    fits: (c) => c.round >= 3 && c.winlessRun === c.round,
    text: (c) => `${c.club}의 이번 시즌 리그 첫 승은 아직 나오지 않았습니다.`,
  },

  /* the league meeting earlier this season */
  {
    id: 'cl-any-79',
    on: 'any',
    fits: (c) => c.before !== undefined,
    text: (c) => `${c.before!.stage} 맞대결에서는 ${josa(c.club, '이/가')} ${josa(tight(c.before!.score), '으로/로')} ${verdict(c.before!.result)}습니다.`,
  },
  {
    id: 'cl-any-80',
    on: 'any',
    fits: (c) => c.before !== undefined && c.before.result !== c.result,
    text: (c) => {
      const both = [c.before!.result, c.result];
      const line = (['W', 'D', 'L'] as const).filter((r) => both.includes(r)).map((r) => `1${r === 'W' ? '승' : r === 'D' ? '무' : '패'}`);
      return `${josa(c.club, '은/는')} ${josa(c.opp, '과/와')} 치른 이번 시즌 리그 두 경기를 ${line.join(' ')}로 마쳤습니다.`;
    },
  },
  {
    id: 'cl-win-9',
    on: 'win',
    fits: (c) => c.before?.result === 'W',
    text: (c) => `${c.opp}전은 이번 시즌 리그 두 경기를 모두 잡았습니다.`,
  },
  {
    id: 'cl-loss-15',
    on: 'loss',
    fits: (c) => c.before?.result === 'L',
    text: (c) => `이번 시즌 ${c.opp}에는 리그 두 경기를 다 내줬습니다.`,
  },
  {
    id: 'cl-draw-7',
    on: 'draw',
    fits: (c) => c.before?.result === 'D',
    text: (c) => `${c.before!.stage}에 이어 ${josa(c.opp, '과/와')} 또 비겼습니다.`,
  },
  {
    id: 'cl-win-10',
    on: 'win',
    fits: (c) => c.before?.result === 'L' && c.rivalry?.prev?.result !== 'W' && c.rivalry?.prev?.settled !== 'won',
    text: (c) => `${c.opp}전 ${c.before!.stage} ${tight(c.before!.score)} 패배를 이번 승리로 되갚았습니다.`,
  },
  {
    id: 'cl-loss-16',
    on: 'loss',
    fits: (c) => c.before?.result === 'W',
    text: (c) => `${josa(c.club, '은/는')} ${c.before!.stage}에는 ${josa(c.opp, '을/를')} ${josa(tight(c.before!.score), '으로/로')} 이겼습니다.`,
  },
  {
    id: 'cl-any-81',
    on: 'any',
    fits: (c) => c.before !== undefined && c.before.score === c.score,
    text: (c) => `${josa(c.opp, '과/와')}는 ${c.before!.stage}에도 똑같은 ${tight(c.score)} 스코어였습니다.`,
  },

  /* every meeting with this club */
  {
    id: 'cl-any-82',
    on: 'any',
    fits: metBefore,
    text: (c) => {
      const { w, d, l } = c.rivalry!;
      const line = [w > 0 ? `${w}승` : '', d > 0 ? `${d}무` : '', l > 0 ? `${l}패` : ''].filter(Boolean).join(' ');
      return `${c.opp}전 통산 전적은 ${josa(line, '이/가')} 됐습니다.`;
    },
  },
  {
    id: 'cl-any-83',
    on: 'any',
    fits: metBefore,
    text: (c) => `${josa(c.manager, '이/가')} ${josa(c.opp, '을/를')} 상대한 것은 이번이 ${count(c.rivalry!.p)} 번째입니다.`,
  },
  {
    id: 'cl-any-84',
    on: 'any',
    fits: (c) => metBefore(c) && c.rivalry!.gf >= 1 && c.rivalry!.ga >= 1,
    text: (c) => `${c.opp}전에서 넣은 골은 통산 ${c.rivalry!.gf}골, 내준 골은 ${c.rivalry!.ga}골입니다.`,
  },
  {
    id: 'cl-any-85',
    on: 'any',
    fits: (c) => metBefore(c) && c.result !== 'L' && c.rivalry!.l === 0 && c.rivalry!.koLost === 0,
    text: (c) => `${josa(c.club, '은/는')} ${c.opp}전 ${c.rivalry!.p}경기에서 아직 진 적이 없습니다.`,
  },
  {
    id: 'cl-any-86',
    on: 'any',
    fits: (c) => metBefore(c) && c.result !== 'W' && c.rivalry!.w === 0 && c.rivalry!.koWon === 0,
    text: (c) => `${josa(c.opp, '을/를')} ${count(c.rivalry!.p)} 번 만나는 동안 이긴 적은 아직 없습니다.`,
  },
  {
    id: 'cl-win-11',
    on: 'win',
    fits: (c) => metBefore(c) && c.rivalry!.w === 1 && c.rivalry!.koWon === 0,
    text: (c) => `${josa(c.opp, '을/를')} 이긴 것은 ${count(c.rivalry!.p)} 번 만나 이번이 처음입니다.`,
  },
  {
    id: 'cl-loss-17',
    on: 'loss',
    fits: (c) => (c.rivalry?.p ?? 0) >= 3 && c.rivalry!.l === 1 && c.rivalry!.koLost === 0,
    text: (c) => `${count(c.rivalry!.p)} 번째 만남에서 ${c.opp}에 처음으로 졌습니다.`,
  },
  {
    id: 'cl-win-12',
    on: 'win',
    fits: (c) => (c.rivalry?.streak ?? 0) >= 2,
    text: (c) => `${josa(c.opp, '을/를')} 상대로는 ${c.rivalry!.streak}연승입니다.`,
  },
  {
    id: 'cl-loss-18',
    on: 'loss',
    fits: (c) => (c.rivalry?.streak ?? 0) <= -2,
    text: (c) => `${c.opp}에는 ${-c.rivalry!.streak}경기를 연달아 내줬습니다.`,
  },
  {
    id: 'cl-any-87',
    on: 'any',
    fits: (c) => c.rivalry?.prev !== undefined && c.ko?.leg !== 2,
    text: (c) => {
      const { when, stage, score, result, pens, settled } = c.rivalry!.prev!;
      const line = pens
        ? `${josa(c.club, '이/가')} 승부차기로 ${settled === 'won' ? '이긴' : '진'}`
        : result === 'D'
          ? `${josa(tight(score), '으로/로')} 비긴`
          : `${josa(c.club, '이/가')} ${josa(tight(score), '으로/로')} ${result === 'W' ? '이긴' : '진'}`;
      return `${josa(c.opp, '과/와')} 치른 직전 맞대결은 ${when} ${stage}, ${line} 경기였습니다.`;
    },
  },
  {
    id: 'cl-any-88',
    on: 'any',
    fits: (c) => c.rivalry?.prev !== undefined && c.before === undefined,
    text: (c) => {
      const { when, stage, score, result, pens, settled } = c.rivalry!.prev!;
      const with_ = josa(c.opp, '과/와');
      const line = pens
        ? `${with_} ${josa(tight(score), '으로/로')} 비긴 뒤 승부차기로 ${settled === 'won' ? '이겼' : '졌'}`
        : result === 'D'
          ? `${with_} ${josa(tight(score), '으로/로')} 비겼`
          : `${result === 'W' ? josa(c.opp, '을/를') : `${c.opp}에`} ${josa(tight(score), '으로/로')} ${result === 'W' ? '이겼' : '졌'}`;
      return `${josa(c.club, '은/는')} ${when} ${stage}에서 ${line}습니다.`;
    },
  },
  {
    id: 'cl-win-13',
    on: 'win',
    fits: (c) => {
      const prev = c.rivalry?.prev;
      return c.before === undefined && c.ko?.leg !== 2 && prev !== undefined && prev.settled !== 'won' && (prev.result === 'L' || prev.pens !== undefined);
    },
    text: (c) => {
      const { when, stage, pens } = c.rivalry!.prev!;
      return `${c.opp}에 ${when} ${stage}에서 ${pens ? '승부차기로 ' : ''}진 빚은 이번에 갚았습니다.`;
    },
  },
  {
    id: 'cl-any-89',
    on: 'any',
    fits: (c) => metBefore(c) && c.rivalry!.w >= 1 && c.rivalry!.w === c.rivalry!.l,
    text: (c) => `지금까지 ${c.opp}전에서는 두 팀이 나란히 ${c.rivalry!.w}승씩 거뒀습니다.`,
  },
  {
    id: 'cl-any-90',
    on: 'any',
    fits: (c) => c.season === 1 && c.rivalry?.p === 1 && c.before === undefined,
    text: (c) => `${josa(c.manager, '이/가')} ${josa(c.opp, '을/를')} 상대한 것은 이번이 처음입니다.`,
  },

  /* the Champions League table */
  {
    id: 'cl-europe-1',
    on: 'europe',
    fits: (c) => phaseOn(c) && c.left >= 1,
    text: (c) => `36개 팀이 한 줄로 선 순위표에서 ${josa(c.club, '은/는')} 지금 ${c.rank}위입니다.`,
  },
  {
    id: 'cl-europe-2',
    on: 'europe',
    fits: (c) => c.left >= 2,
    text: (c) => `리그 페이즈에는 ${c.left}경기가 더 있습니다.`,
  },
  {
    id: 'cl-europe-3',
    on: 'europe',
    fits: (c) => phaseOn(c) && c.left >= 1 && c.rank! <= 8,
    text: (c) => `${josa(c.club, '은/는')} 지금 순위만 지켜도 플레이오프 없이 16강에 오릅니다.`,
  },
  {
    id: 'cl-europe-4',
    on: 'europe',
    fits: (c) => phaseOn(c) && c.left >= 1 && c.rank! >= 9 && c.rank! <= 24,
    text: (c) => `${josa(c.club, '이/가')} 16강에 바로 가는 여덟 팀 안에 들려면 ${count(c.rank! - 8)} 계단을 더 올라야 합니다.`,
  },
  {
    id: 'cl-europe-5',
    on: 'europe',
    fits: (c) => phaseOn(c) && c.left >= 1 && c.rank! >= 25 && isPlayoffInReach(c),
    text: (c) => `${josa(c.club, '이/가')} 플레이오프에 나가려면 ${count(c.rank! - 24)} 계단을 더 올라야 합니다.`,
  },
  {
    id: 'cl-europe-6',
    on: 'europe',
    fits: (c) => (c.points ?? 0) >= 1,
    text: (c) => `${josa(c.club, '이/가')} 이번 시즌 유럽에서 ${c.round}경기를 치르며 쌓은 승점은 ${c.points}점입니다.`,
  },
  {
    id: 'cl-europe-7',
    on: 'europe',
    fits: (c) => c.left === 1,
    text: () => `리그 페이즈는 이제 8차전 하나로 끝납니다.`,
  },
  {
    id: 'cl-europe-8',
    on: 'europe',
    fits: (c) => c.left === 0 && c.rank! <= 8,
    text: (c) => `${josa(c.club, '은/는')} 리그 페이즈를 ${c.rank}위로 마쳐 16강에 바로 오릅니다.`,
  },
  {
    id: 'cl-europe-9',
    on: 'europe',
    fits: (c) => c.left === 0 && c.rank! >= 9 && c.rank! <= 24,
    text: (c) => `${josa(c.club, '은/는')} 최종 ${c.rank}위로 플레이오프에 나갑니다.`,
  },
  {
    id: 'cl-europe-10',
    on: 'europe',
    fits: (c) => c.left === 0 && c.rank! >= 25,
    text: (c) =>
      c.result === 'W'
        ? `이기고도 최종 순위는 ${c.rank}위, ${c.club}의 챔피언스리그는 여기까지입니다.`
        : `최종 순위 ${c.rank}위, 플레이오프에 나가는 24위까지 ${count(c.rank! - 24)} 계단이 모자랐습니다.`,
  },
  {
    id: 'cl-europe-11',
    on: 'europe',
    fits: (c) => phaseOn(c) && c.left >= 1 && c.oppRank !== undefined,
    text: (c) => `리그 페이즈 순위는 ${c.club} ${c.rank}위, ${c.opp} ${c.oppRank}위입니다.`,
  },

  /* knockout ties */
  {
    id: 'cl-ko_first-1',
    on: 'ko_first',
    fits: (c) => c.venue === 'home',
    text: (c) => `2차전은 ${c.opp}의 안방에서 열립니다.`,
  },
  {
    id: 'cl-ko_first-2',
    on: 'ko_first',
    fits: (c) => c.venue === 'away',
    text: (c) => `${josa(c.club, '은/는')} 안방으로 돌아와 2차전을 치릅니다.`,
  },
  {
    id: 'cl-ko_first-3',
    on: 'ko_first',
    text: (c) => `${josa(c.ko!.next, '으로/로')} 갈 팀은 2차전이 끝나야 정해집니다.`,
  },
  {
    id: 'cl-ko_first-4',
    on: 'ko_first',
    fits: (c) => c.ko!.state === 'won1' && c.us - c.them === 1,
    text: (c) => `2차전에서는 비기기만 해도 ${c.ko!.next}입니다.`,
  },
  {
    id: 'cl-ko_first-5',
    on: 'ko_first',
    fits: (c) => c.us - c.them >= 2,
    text: (c) => `2차전을 ${count(c.us - c.them - 1)} 골 차로 져도 ${c.ko!.next}에 오르는 점수입니다.`,
  },
  {
    id: 'cl-ko_first-6',
    on: 'ko_first',
    fits: (c) => c.ko!.state === 'lost1',
    text: (c) => `2차전을 ${count(c.them - c.us + 1)} 골 차로 이기면 ${c.ko!.next}에 오릅니다.`,
  },
  {
    id: 'cl-ko_first-7',
    on: 'ko_first',
    fits: (c) => c.ko!.state === 'lost1',
    text: (c) => `합산에서 따라잡아야 할 차이는 ${c.them - c.us}골입니다.`,
  },
  {
    id: 'cl-ko_first-8',
    on: 'ko_first',
    fits: (c) => c.ko!.state === 'draw1',
    text: (c) => `2차전을 이기는 팀이 그대로 ${c.ko!.next}에 갑니다.`,
  },
  {
    id: 'cl-ko_first-9',
    on: 'ko_first',
    text: (c) => `${josa(c.opp, '과/와')}의 승부는 2차전까지 이어집니다.`,
  },
  {
    id: 'cl-ko_first-10',
    on: 'ko_first',
    fits: (c) => c.them - c.us === 1,
    text: () => `2차전을 한 골 차로 이기면 승부는 연장으로 넘어갑니다.`,
  },
  {
    id: 'cl-any-91',
    on: 'any',
    fits: (c) => c.ko?.agg !== undefined,
    text: (c) => `1차전과 2차전을 합친 점수는 ${tight(c.ko!.agg!)}입니다.`,
  },
  {
    id: 'cl-ko_through-1',
    on: 'ko_through',
    fits: (c) => c.ko!.next !== '',
    text: (c) => `${c.club}의 다음 일정은 ${c.ko!.next}입니다.`,
  },
  {
    id: 'cl-ko_through-2',
    on: 'ko_through',
    fits: (c) => c.ko!.next !== '',
    text: (c) => `${c.ko!.next} 대진표에 ${c.club}의 이름이 올라갑니다.`,
  },
  {
    id: 'cl-ko_through-3',
    on: 'ko_through',
    fits: (c) => c.ko!.stage === 'final',
    text: (c) => `이번 시즌 유럽 챔피언은 ${c.club}입니다.`,
  },
  {
    id: 'cl-ko_through-4',
    on: 'ko_through',
    fits: (c) => c.ko!.stage === 'final',
    text: (c) => `UCL 트로피에 새겨질 이름은 ${c.club}입니다.`,
  },
  {
    id: 'cl-any-92',
    on: 'any',
    fits: (c) => c.ko?.pens !== undefined,
    text: (c) => `승부차기 점수는 ${tight(c.ko!.pens!)}${was(c.ko!.pens!)}.`,
  },
  {
    id: 'cl-any-93',
    on: 'any',
    fits: (c) => c.ko?.extraTime === true,
    text: () => `90분으로는 모자라 연장까지 치른 경기였습니다.`,
  },
  {
    id: 'cl-any-94',
    on: 'any',
    fits: (c) => c.ko?.agg !== undefined && Math.abs(aggDiff(c)) === 1,
    text: () => `두 경기 합산으로는 한 골 차였습니다.`,
  },
  {
    id: 'cl-ko_out-1',
    on: 'ko_out',
    text: (c) => `${c.club}의 이번 시즌 유럽 일정은 ${c.ko!.round}에서 끝났습니다.`,
  },
  {
    id: 'cl-ko_out-2',
    on: 'ko_out',
    fits: (c) => c.ko!.leg === 2 && c.ko!.agg !== undefined,
    text: (c) => {
      const [us, them] = c.ko!.agg!.split(' - ').map(Number);
      const first = `${us - c.us}-${them - c.them}`;
      return `1차전 스코어는 ${first}${was(first)}.`;
    },
  },
  {
    id: 'cl-ko_out-3',
    on: 'ko_out',
    fits: (c) => c.ko!.stage === 'final',
    text: (c) => `트로피는 ${josa(c.opp, '이/가')} 들어 올렸습니다.`,
  },

  /* cards, marks and what is left to say about a tie */
  {
    id: 'cl-red_them-1',
    on: 'red_them',
    fits: (c) => c.redThem.length === 1 && c.redThem[0].minute <= 85,
    text: (c) => `${josa(c.opp, '은/는')} ${at(c.redThem[0].minute)} 퇴장 뒤 열 명으로 경기를 마쳤습니다.`,
  },
  {
    id: 'cl-red_us-1',
    on: 'red_us',
    fits: (c) => c.redUs.length === 1 && c.redThem.length === 0 && c.redUs[0].minute <= 85,
    text: (c) => `${at(c.redUs[0].minute)}부터는 ${josa(c.club, '이/가')} 한 명 적은 채로 뛰었습니다.`,
  },
  {
    id: 'cl-any-95',
    on: 'any',
    fits: (c) => c.hero?.isMom === true,
    text: (c) => `경기 최우수 선수로는 ${josa(c.hero!.name, '이/가')} 뽑혔습니다.`,
  },
  {
    id: 'cl-any-96',
    on: 'any',
    fits: (c) => c.hero !== undefined && c.hero.rating >= 7,
    text: (c) => `${josa(c.hero!.name, '은/는')} 평점 ${c.hero!.rating.toFixed(1)}점으로 경기를 마쳤습니다.`,
  },
  {
    id: 'cl-any-97',
    on: 'any',
    fits: (c) => c.ko?.leg === 2,
    text: () => `홈과 원정을 한 번씩 치르고 나온 결과입니다.`,
  },
  {
    id: 'cl-draw-8',
    on: 'draw',
    fits: (c) => c.ko !== undefined && c.ko.leg !== 1,
    text: () => `이날 스코어만 놓고 보면 무승부였습니다.`,
  },
  {
    id: 'cl-any-98',
    on: 'any',
    fits: (c) => c.ko?.leg === 0,
    text: () => `중립 경기장에서 한 번으로 끝내는 승부였습니다.`,
  },
  /* long seasons near the bottom, and more about a defeat */
  {
    id: 'cl-any-99',
    on: 'any',
    fits: (c) => tableOn(c) && inBottom(c) && (c.dropGap ?? 0) <= -1 && -c.dropGap! <= c.left * 3,
    text: (c) => `${josa(c.club, '이/가')} 강등권 밖 ${c.size - 3}위까지 따라잡아야 할 승점은 ${-c.dropGap!}점입니다.`,
  },
  {
    id: 'cl-any-100',
    on: 'any',
    fits: (c) => tableOn(c) && inBottom(c) && (c.dropGap ?? 0) <= -1 && c.dropGap! >= -3 && c.left >= 1,
    text: (c) => `강등권 밖까지는 승점 ${-c.dropGap!}점, 한 경기로 따라잡을 수 있는 거리입니다.`,
  },
  {
    id: 'cl-loss-19',
    on: 'loss',
    fits: (c) => tableOn(c) && !inBottom(c) && (c.dropGap ?? 0) >= 1 && c.dropGap! <= 3 && c.left >= 1,
    text: (c) => `강등권 팀이 한 경기만 이겨도 ${josa(c.club, '을/를')} 따라잡을 수 있는 승점 차입니다.`,
  },
  {
    id: 'cl-loss-20',
    on: 'loss',
    fits: (c) => tableOn(c) && c.winlessRun >= 2 && c.winlessRun < c.round,
    text: (c) => `${josa(c.club, '이/가')} 리그에서 마지막으로 이긴 것은 ${c.round - c.winlessRun}라운드입니다.`,
  },
  {
    id: 'cl-loss-21',
    on: 'loss',
    fits: (c) => tableOn(c) && c.lossRun >= 2 && c.points! >= 1,
    text: (c) => `${c.club}의 승점은 ${count(c.lossRun)} 경기째 ${c.points}점에서 움직이지 않고 있습니다.`,
  },
  {
    id: 'cl-loss-22',
    on: 'loss',
    fits: (c) => noOwnGoal(c.oppGoals) && new Set(c.oppGoals.map((g) => g.name)).size >= 3,
    text: (c) => `${c.opp}에서 골을 넣은 선수는 ${count(new Set(c.oppGoals.map((g) => g.name)).size)} 명입니다.`,
  },
  {
    id: 'cl-loss-23',
    on: 'loss',
    fits: (c) => goalsKnown(c) && (chasedFrom(c) ?? 99) <= 60 && c.us + c.them >= 2,
    text: (c) => `${josa(c.club, '은/는')} ${at(chasedFrom(c)!)}에 먼저 실점한 뒤로 한 번도 동점을 만들지 못했습니다.`,
  },
  {
    id: 'cl-loss-24',
    on: 'loss',
    fits: (c) => goalsKnown(c) && regular(c) && c.them - early(c.oppGoals) >= 2,
    text: (c) => `${josa(c.club, '은/는')} 후반에만 ${count(c.them - early(c.oppGoals))} 골을 내줬습니다.`,
  },
  {
    id: 'cl-any-101',
    on: 'any',
    fits: (c) => c.result !== 'L' && c.round >= 15 && c.left >= 1 && c.unbeatenRun === c.round,
    text: (c) => `개막부터 이어 온 ${c.club}의 리그 무패는 ${c.round}경기가 됐습니다.`,
  },
];
