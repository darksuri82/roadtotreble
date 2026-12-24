import type { MatchArticle, StoryContext, StoryGoal } from '../../types/storyContext';
import { josa, josaOf } from '../../utils/josa';
import { at, tight } from './cues';

/* Small readers shared by the entries below; each one only rearranges facts of the context. */

const COUNT_WORD = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];
/** 3 → '세' (세 골, 세 번) */
const count = (n: number): string => COUNT_WORD[n] ?? String(n);
/** a level score that really leaves nobody through: cup ties and second legs still get a winner */
const noWinner = (c: StoryContext): boolean => c.rank !== undefined || c.ko?.leg === 1;
/** inside the last three places (dropGap 0 can also be the team just above them, level on points) */
const inDrop = (c: StoryContext): boolean => c.dropGap !== undefined && c.dropGap <= 0 && c.rank! > c.size! - 3;
/** '강등권과 3점 차', level on points '강등권과 같은 승점' */
const dropWord = (c: StoryContext): string => (c.dropGap === 0 ? '강등권과 같은 승점' : `강등권과 ${c.dropGap}점 차`);
/** '0-1' → '0-1이었', '0-2' → '0-2였' */
const was = (score: string): string => `${score}${josaOf(score, '이/가') === '이' ? '이었' : '였'}`;
const inTable = (c: StoryContext): boolean => c.rank !== undefined;
const inLeague = (c: StoryContext): boolean => c.comp === 'league' && c.rank !== undefined;
const inPhase = (c: StoryContext): boolean => c.comp === 'ucl' && c.rank !== undefined;
/** the scorer may be named: no own goal, and the record holds a name */
const named = (g: StoryGoal | undefined): boolean => g !== undefined && !g.ownGoal && g.name !== '';
const allNamed = (goals: readonly StoryGoal[]): boolean => goals.every(named);
/** 'they scored' is only true of goals that nobody put into his own net */
const noOwnGoal = (goals: readonly StoryGoal[]): boolean => goals.every((g) => !g.ownGoal);
const lastOf = <T,>(list: readonly T[]): T => list[list.length - 1];
const everyGoal = (c: StoryContext): StoryGoal[] => [...c.goals, ...c.oppGoals].sort((a, b) => a.minute - b.minute);
/** '12분, 45분(두 골), 71분' */
const times = (goals: readonly StoryGoal[]): string =>
  [...new Set(goals.map((g) => g.minute))]
    .sort((a, b) => a - b)
    .map((m) => {
      const n = goals.filter((g) => g.minute === m).length;
      return n > 1 ? `${m}분(${count(n)} 골)` : `${m}분`;
    })
    .join(', ');
const names = (goals: readonly StoryGoal[]): string => [...new Set(goals.map((g) => g.name))].join(', ');
/** order of the goals, 'UT' = ours, then theirs; '' when both sides scored in the same minute */
const flow = (c: StoryContext): string =>
  c.goals.some((g) => c.oppGoals.some((o) => o.minute === g.minute))
    ? ''
    : [...c.goals.map((g) => ({ m: g.minute, side: 'U' })), ...c.oppGoals.map((g) => ({ m: g.minute, side: 'T' }))]
        .sort((a, b) => a.m - b.m)
        .map((x) => x.side)
        .join('');
const goalsUntil = (goals: readonly StoryGoal[], minute: number): number => goals.filter((g) => g.minute <= minute).length;
/** the score right before a minute, ours first */
const scoreBefore = (c: StoryContext, minute: number): string => `${goalsUntil(c.goals, minute - 1)}-${goalsUntil(c.oppGoals, minute - 1)}`;
/** our lead right before a minute, negative when we were behind */
const leadBefore = (c: StoryContext, minute: number): number => goalsUntil(c.goals, minute - 1) - goalsUntil(c.oppGoals, minute - 1);
const halfScore = (c: StoryContext): string => `${goalsUntil(c.goals, 45)}-${goalsUntil(c.oppGoals, 45)}`;
const after = (goals: readonly StoryGoal[], minute: number): StoryGoal[] => goals.filter((g) => g.minute > minute);
/** '1골 1도움' · '2골' · '1도움' */
const lineOf = (goals: number, assists: number): string =>
  [goals > 0 ? `${goals}골` : '', assists > 0 ? `${assists}도움` : ''].filter(Boolean).join(' ');
/** '2-1 승리', '1-1 무승부': for the entries that fit any result */
const outcome = (c: StoryContext): string => `${tight(c.score)} ${c.result === 'W' ? '승리' : c.result === 'D' ? '무승부' : '패배'}`;
/** '3승 1무' without the empty columns */
const record = (w: number, d: number, l: number): string =>
  [w > 0 ? `${w}승` : '', d > 0 ? `${d}무` : '', l > 0 ? `${l}패` : ''].filter(Boolean).join(' ');
/** '레반테와의 홈 경기' · '헤타페 원정 경기' */
const nextGame = (c: StoryContext): string =>
  c.nextUp!.venue === 'home' ? `${josa(c.nextUp!.opp, '과/와')}의 홈 경기` : `${c.nextUp!.opp} 원정 경기`;
/** the shots on target of both sides in one sentence without its full stop */
export const onTargetLine = (c: StoryContext): string => {
  if (c.onTarget + c.oppOnTarget === 0) return '골문 안으로 향한 슈팅은 양쪽 모두 없었습니다';
  if (c.onTarget > 0 && c.oppOnTarget > 0) return `유효슈팅은 ${c.club} ${c.onTarget}개, ${c.opp} ${c.oppOnTarget}개였습니다`;
  const [some, none] = c.onTarget > 0 ? [c.club, c.opp] : [c.opp, c.club];
  return `유효슈팅은 ${some} ${Math.max(c.onTarget, c.oppOnTarget)}개, ${josa(none, '은/는')} 하나도 없었습니다`;
};
/** the man of theirs who scored most, when he has two or more */
const topFoe = (c: StoryContext): { name: string; goals: StoryGoal[] } | undefined => {
  const rows = [...new Set(c.oppGoals.filter(named).map((g) => g.name))].map((name) => ({
    name,
    goals: c.oppGoals.filter((g) => !g.ownGoal && g.name === name),
  }));
  const best = rows.sort((a, b) => b.goals.length - a.goals.length)[0];
  return best && best.goals.length >= 2 ? best : undefined;
};
/** two goals of theirs in a row, one to six minutes apart, with none of ours in between */
const burst = (c: StoryContext): readonly [number, number] | undefined => {
  for (let i = 1; i < c.oppGoals.length; i += 1) {
    const a = c.oppGoals[i - 1].minute;
    const b = c.oppGoals[i].minute;
    if (b > a && b - a <= 6 && !c.goals.some((g) => g.minute >= a && g.minute <= b)) return [a, b];
  }
  return undefined;
};

/** how often we went from level to ahead */
const leadsOf = (c: StoryContext): number => {
  let lead = 0;
  let n = 0;
  for (const side of flow(c)) {
    if (side === 'U' && lead === 0) n += 1;
    lead += side === 'U' ? 1 : -1;
  }
  return n;
};
/** the goal that first put us ahead */
const leadGoal = (c: StoryContext): StoryGoal | undefined =>
  c.goals.find((g, i) => i + 1 > goalsUntil(c.oppGoals, g.minute));
/** our lead after each goal later than a minute: all above 0 = the lead was never given away again */
const leadsAfter = (c: StoryContext, minute: number): number[] =>
  everyGoal(c)
    .filter((g) => g.minute > minute)
    .map((g) => leadBefore(c, g.minute + 1));
/** the match ended after ninety minutes, so 85' and later was the end of it (a domestic cup tie shows it in its goals) */
const regular = (c: StoryContext): boolean => c.ko?.extraTime !== true && everyGoal(c).every((g) => g.minute <= 90);
/** a card that changed nothing is the story of the day only when nothing bigger happened */
const isCloseNight = (c: StoryContext): boolean => Math.abs(c.us - c.them) <= 1 && c.hat === undefined;
/** one man sent off, and he was ours */
const aloneRed = (c: StoryContext): boolean => c.redUs.length === 1 && c.redThem.length === 0;
/** no goal in that very minute, so the score of the moment is certain */
const quietAt = (c: StoryContext, minute: number): boolean => everyGoal(c).every((g) => g.minute !== minute);

/** v13.1.0 reports of matches we drew or lost. Entries are only ever added at the end. */
export const NON_WIN_ARTICLES: readonly MatchArticle[] = [
  /* 0-0 */
  {
    id: 'nw-goalless-1',
    on: 'goalless',
    headline: (c) => `킥오프 때 스코어 그대로, ${c.club}-${c.opp}`,
    body: (c) =>
      `0-0으로 켜진 전광판이 0-0으로 꺼졌습니다. ${onTargetLine(c)}.`,
  },
  {
    id: 'nw-goalless-2',
    on: 'goalless',
    fits: inTable,
    headline: (c) => `슈팅 ${c.shots + c.oppShots}개에 골은 0, ${c.opp}전 무승부`,
    body: (c) =>
      `두 팀이 합쳐 ${c.shots + c.oppShots}번을 찼는데 골망은 한 번도 흔들리지 않았습니다. ${josa(c.club, '은/는')} 승점 1점을 더해 ${c.points}점이 됐습니다.`,
  },
  {
    id: 'nw-goalless-3',
    on: 'goalless',
    fits: (c) => c.ball >= 57,
    headline: (c) => `공은 ${c.ball}%를 쥐었는데 골이 없다, ${c.opp}전 0-0`,
    body: (c) =>
      `${c.club} 선수들은 공을 오래 돌렸습니다. 그 시간에 ${c.opp} 골문 안으로 보낸 슈팅은 ${c.onTarget === 0 ? '하나도 없었습니다' : `${c.onTarget}개, 들어간 공은 없었습니다`}.`,
  },
  {
    id: 'nw-goalless-4',
    on: 'goalless',
    fits: (c) => c.ball <= 46 && inTable(c),
    headline: (c) => `점유율 ${c.ball}%로 지킨 1점, ${c.opp}전 0-0`,
    body: (c) =>
      `공을 더 오래 만진 쪽은 ${c.opp}입니다. ${josa(c.club, '은/는')} 슈팅 ${c.oppShots}개를 내주고도 골문을 열어 주지 않았습니다.`,
  },
  {
    id: 'nw-goalless-5',
    on: 'goalless',
    fits: (c) => c.hero !== undefined && (c.hero.isGk || c.hero.positionWord === '수비수') && c.oppOnTarget >= 2,
    headline: (c) => `0-0, ${c.hero!.positionWord} ${c.hero!.name} 평점 ${c.hero!.rating.toFixed(1)}`,
    body: (c) =>
      `골이 안 나온 경기에서는 뒤에 선 선수부터 찾게 됩니다. ${c.club}에서는 ${josa(c.hero!.name, '이/가')} 가장 좋은 평가를 받았고, ${c.opp}의 유효슈팅 ${c.oppOnTarget}개는 전부 막혔습니다.`,
  },
  {
    id: 'nw-goalless-6',
    on: 'goalless',
    fits: (c) => c.nextUp !== undefined,
    headline: (c) => `골은 다음으로 미뤘다, ${c.nextUp!.opp}전 앞둔 ${c.club}`,
    body: (c) =>
      `${c.opp}전은 0-0으로 끝났습니다. 다음 라운드에서 ${josa(c.club, '이/가')} 골을 찾아야 할 곳은 ${c.nextUp!.venue === 'home' ? '안방' : '상대 구장'}입니다.`,
  },
  {
    id: 'nw-goalless-7',
    on: 'goalless',
    fits: (c) => inLeague(c) && c.before !== undefined && c.before.score !== '0 - 0',
    headline: (c) => `${c.before!.stage}에는 ${tight(c.before!.score)}, 이번 ${c.opp}전은 0-0`,
    body: (c) =>
      `${c.before!.when} 두 팀의 리그 맞대결이 모두 끝났습니다. 첫 경기 스코어는 ${tight(c.before!.score)}, 두 번째 경기에는 골이 없었습니다.`,
  },
  {
    id: 'nw-goalless-8',
    on: 'goalless',
    fits: (c) => inLeague(c) && c.round >= 5 && c.title === 'open' && c.rank! <= 4 && (c.topGap ?? 0) >= 3 && c.topGap! <= Math.min(12, c.left * 3),
    headline: (c) => `선두와 ${c.topGap}점 차, ${c.opp}전은 0-0`,
    body: (c) =>
      `세 점을 얻었다면 간격이 더 좁아졌을 경기였습니다. ${c.club}의 승점은 ${c.points}점, 순위표 맨 위까지는 ${c.topGap}점이 모자랍니다.`,
  },
  {
    id: 'nw-goalless-9',
    on: 'goalless',
    fits: (c) => inLeague(c) && inDrop(c) && c.round >= 5,
    headline: (c) => `강등권 ${c.club}, ${josa(c.opp, '과/와')} 0-0`,
    body: (c) =>
      `골은 없었고 실점도 없었습니다. 승점 ${c.points}점이 된 ${josa(c.club, '은/는')} ${c.rank}위로 아래 세 자리 안에 있습니다.`,
  },
  {
    id: 'nw-goalless-10',
    on: 'goalless',
    fits: (c) => c.onTarget + c.oppOnTarget <= 6 && c.onTarget >= 1 && c.oppOnTarget >= 1,
    headline: (c) => `골키퍼 둘이 막은 공 ${c.onTarget + c.oppOnTarget}개, 조용했던 ${c.opp}전`,
    body: (c) =>
      `${onTargetLine(c)}. 0-0이 이상하지 않은 숫자입니다.`,
  },
  {
    id: 'nw-goalless-11',
    on: 'goalless',
    fits: (c) => c.shots >= 13 && c.onTarget >= 1 && c.shots - c.onTarget >= 8,
    headline: (c) => `${c.shots}번 차서 유효슈팅 ${c.onTarget}개, 득점 없음`,
    body: (c) =>
      `${c.club}의 슈팅 가운데 ${c.shots - c.onTarget}개는 골문 안으로 가지 않았습니다. ${c.opp} 골키퍼가 상대한 것은 나머지 ${c.onTarget}개, 결과는 0-0입니다.`,
  },
  {
    id: 'nw-goalless-12',
    on: 'goalless',
    fits: (c) => (c.rivalry?.p ?? 0) >= 3,
    headline: (c) => `${c.opp}전 통산 ${record(c.rivalry!.w, c.rivalry!.d, c.rivalry!.l)}, 이번엔 0-0`,
    body: (c) =>
      `${c.manager} 부임 뒤 두 팀은 ${c.rivalry!.p}번 만났습니다. 이번에는 골이 하나도 나오지 않아 무승부 칸의 숫자만 ${josa(c.rivalry!.d, '으로/로')} 바뀌었습니다.`,
  },
  {
    id: 'nw-goalless-13',
    on: 'goalless',
    fits: (c) => inLeague(c) && (c.climbed ?? 0) < 0,
    headline: (c) => `비긴 사이 ${-c.climbed!}계단 밀렸다, ${c.club} ${c.rank}위`,
    body: (c) =>
      `${c.opp}전을 0-0으로 마치고 펼친 순위표에서 ${c.club}의 이름이 내려가 있었습니다. 승점 1점으로는 자리를 지키지 못했습니다.`,
  },
  {
    id: 'nw-goalless-14',
    on: 'goalless',
    fits: (c) => inPhase(c) && c.left > 0,
    headline: (c) => `유럽에서 골 없이 1점, ${c.club} ${c.rank}위`,
    body: (c) =>
      `UCL 리그 페이즈 ${c.round}차전에서 ${josa(c.club, '과/와')} ${josa(c.opp, '이/가')} 0-0으로 비겼습니다. ${c.size}개 팀이 선 순위표에서 ${josa(c.club, '은/는')} ${c.rank}위, 남은 경기는 ${c.left}경기입니다.`,
  },

  /* draws with goals */
  {
    id: 'nw-score_draw-1',
    on: 'score_draw',
    fits: (c) => inTable(c) && flow(c) === 'UT' && named(c.goals[0]) && named(c.oppGoals[0]) && c.oppGoals[0].minute - c.goals[0].minute > 10,
    headline: (c) => `${at(c.goals[0].minute)} ${c.goals[0].name}, ${at(c.oppGoals[0].minute)} ${c.oppGoals[0].name}… 1-1`,
    body: (c) =>
      `${josa(c.club, '이/가')} 먼저 넣고 ${josa(c.opp, '이/가')} 나중에 넣었습니다. 앞서 있던 시간은 승점 3점으로 이어지지 않았습니다.`,
  },
  {
    id: 'nw-score_draw-2',
    on: 'score_draw',
    fits: (c) => inTable(c) && flow(c) === 'TU' && named(c.goals[0]) && noOwnGoal(c.oppGoals),
    headline: (c) => `먼저 맞고 ${at(c.goals[0].minute)}에 갚았다, ${c.opp}전 1-1`,
    body: (c) =>
      `${josa(c.goals[0].name, '이/가')} 균형을 맞췄습니다. ${c.opp}의 선제골로 끌려가던 ${josa(c.club, '은/는')} 승점 1점을 들고 경기장을 나섰습니다.`,
  },
  {
    id: 'nw-score_draw-3',
    on: 'score_draw',
    fits: (c) => named(lastOf(everyGoal(c))) && flow(c) !== '' && lastOf(everyGoal(c)).minute <= 78,
    headline: (c) => `${at(lastOf(everyGoal(c)).minute)} 이후 골은 없었다, ${c.opp}전 ${tight(c.score)}`,
    body: (c) =>
      `이날 마지막으로 골을 넣은 선수는 ${flow(c).endsWith('U') ? c.club : c.opp}의 ${lastOf(everyGoal(c)).name}입니다. 남은 시간에는 어느 쪽 골망도 흔들리지 않았고 스코어는 그대로 굳었습니다.`,
  },
  {
    id: 'nw-score_draw-4',
    on: 'score_draw',
    fits: (c) => everyGoal(c).every((g) => g.minute > 45 && g.minute <= 90),
    headline: () => `전반 0-0, 골은 쉬고 나서야 나왔다`,
    body: (c) =>
      `하프타임까지 ${c.opp}전은 조용했습니다. 후반 들어 ${times(everyGoal(c))}에 골이 들어갔고 경기는 ${josa(tight(c.score), '으로/로')} 끝났습니다.`,
  },
  {
    id: 'nw-score_draw-5',
    on: 'score_draw',
    fits: (c) =>
      inLeague(c) && c.round >= 8 && c.rank! <= 8 && c.top4Gap !== undefined && c.top4Gap < 0 && -c.top4Gap <= Math.min(6, c.left * 3),
    headline: (c) => `4위까지 ${-c.top4Gap!}점, ${josa(c.club, '은/는')} 1점만 보탰다`,
    body: (c) =>
      `4위를 노리는 팀에 ${tight(c.score)} 무승부는 반쪽짜리 결과입니다. ${josa(c.opp, '과/와')} 비긴 ${josa(c.club, '은/는')} ${c.rank}위이고, 리그는 ${c.left}경기 남았습니다.`,
  },
  {
    id: 'nw-score_draw-6',
    on: 'score_draw',
    fits: (c) => inTable(c) && c.hero !== undefined && !c.hero.isGk && c.hero.goals >= 1 && c.hero.rating >= 7.4,
    headline: (c) => `${c.hero!.name} 평점 ${c.hero!.rating.toFixed(1)}, 팀이 챙긴 승점은 1점`,
    body: (c) =>
      `이날 ${josa(c.hero!.name, '이/가')} 남긴 기록은 ${lineOf(c.hero!.goals, c.hero!.assists)}입니다. ${c.club} 선수 가운데 가장 좋은 평가를 받았지만 ${c.opp}전은 ${josa(tight(c.score), '으로/로')} 비겼습니다.`,
  },
  {
    id: 'nw-score_draw-7',
    on: 'score_draw',
    fits: (c) => c.shots - c.oppShots >= 5 && allNamed(c.oppGoals),
    headline: (c) => `슈팅 ${c.shots} 대 ${c.oppShots}, 그런데 ${tight(c.score)}`,
    body: (c) =>
      `찬 횟수만 보면 ${c.club} 쪽으로 기운 경기였습니다. ${josa(c.opp, '은/는')} 유효슈팅 ${c.oppOnTarget}개로 ${c.them}골을 만들었습니다.`,
  },
  {
    id: 'nw-score_draw-8',
    on: 'score_draw',
    fits: (c) => inTable(c) && c.oppShots - c.shots >= 4,
    headline: (c) => `맞은 슈팅 ${c.oppShots}개, 남은 승점 1점… ${c.club} ${tight(c.score)}`,
    body: (c) =>
      `${c.opp}의 슈팅이 ${c.oppShots - c.shots}개 더 많았습니다. 기록지를 옆에 놓고 보면 무승부는 ${c.club} 쪽에 손해가 아닙니다.`,
  },
  {
    id: 'nw-score_draw-9',
    on: 'score_draw',
    fits: (c) =>
      allNamed(c.goals) && allNamed(c.oppGoals) && c.goals.every((g) => !g.penalty) && c.oppGoals.filter((g) => g.penalty).length === 1,
    headline: (c) => `필드골만 세면 ${c.club}, 페널티킥까지 세면 ${tight(c.score)}`,
    body: (c) =>
      `페널티킥을 빼면 ${c.club}의 골이 하나 더 많습니다. ${josa(c.opp, '은/는')} ${at(c.oppGoals.find((g) => g.penalty)!.minute)}에 얻은 페널티킥을 놓치지 않았습니다.`,
  },
  {
    id: 'nw-score_draw-10',
    on: 'score_draw',
    fits: (c) => inTable(c) && c.us === 1 && named(c.goals[0]) && c.goals[0].penalty === true,
    headline: (c) => `${c.goals[0].name} 페널티킥, ${c.club}의 하나뿐인 골`,
    body: (c) =>
      `${at(c.goals[0].minute)}에 얻은 페널티킥이 ${c.club} 득점의 전부였습니다. ${c.opp}전은 1-1로 끝나 승점은 1점씩 돌아갔습니다.`,
  },
  {
    id: 'nw-score_draw-11',
    on: 'score_draw',
    fits: (c) => flow(c) === 'UT' && named(c.goals[0]) && c.oppGoals[0].minute - c.goals[0].minute <= 10,
    headline: (c) => `앞선 시간은 ${at(c.goals[0].minute)}부터 ${at(c.oppGoals[0].minute)}까지, ${c.opp}전 1-1`,
    body: (c) =>
      `${josa(c.goals[0].name, '이/가')} 골을 넣고 자리로 돌아온 지 얼마 지나지 않아 ${josa(c.opp, '이/가')} 따라붙었습니다. 그 뒤로는 양쪽 모두 골이 없었습니다.`,
  },
  {
    id: 'nw-score_draw-12',
    on: 'score_draw',
    fits: (c) => inLeague(c) && c.before?.result === 'W',
    headline: (c) => `${c.before!.stage}에는 이겼던 ${c.opp}, 이번엔 ${tight(c.score)}`,
    body: (c) =>
      `${c.before!.when} 리그 첫 대결에서는 ${josa(c.club, '이/가')} ${josa(tight(c.before!.score), '으로/로')} 이겼습니다. 두 번째 경기에서 챙긴 승점은 1점입니다.`,
  },
  {
    id: 'nw-score_draw-13',
    on: 'score_draw',
    fits: (c) => inLeague(c) && c.before?.result === 'D',
    headline: (c) => `${c.club}-${c.opp}, 리그에서 만나 또 비겼다`,
    body: (c) =>
      `두 팀은 ${c.before!.stage}에 ${tight(c.before!.score)}, ${c.stage}에 ${josa(tight(c.score), '을/를')} 적었습니다. ${c.before!.when} 리그 맞대결에서 양쪽이 얻은 승점은 똑같이 두 점입니다.`,
  },
  {
    id: 'nw-score_draw-14',
    on: 'score_draw',
    fits: (c) => (c.rivalry?.d ?? 0) >= 2 && c.rivalry!.p >= 3,
    headline: (c) => `${c.opp}전 ${tight(c.score)}, ${c.rivalry!.p}번 만나 ${c.rivalry!.d}번 ${c.rivalry!.d === c.rivalry!.p ? '다 ' : ''}비겼다`,
    body: (c) =>
      `${c.manager} 부임 뒤 대회를 가리지 않고 센 맞대결 기록입니다. 그동안 ${josa(c.club, '은/는')} ${c.rivalry!.gf}골을 넣고 ${c.rivalry!.ga}골을 내줬습니다.`,
  },
  {
    id: 'nw-score_draw-15',
    on: 'score_draw',
    fits: (c) => inLeague(c) && (c.climbed ?? 0) > 0,
    headline: (c) => `비기고도 ${c.climbed}계단 올랐다, ${c.club} ${c.rank}위`,
    body: (c) =>
      `승점은 1점만 얻었는데 순위표에서 이름은 위로 옮겨졌습니다. ${josa(c.opp, '과/와')} ${josa(tight(c.score), '으로/로')} 비긴 ${c.club}의 승점은 ${c.points}점입니다.`,
  },
  {
    id: 'nw-score_draw-16',
    on: 'score_draw',
    fits: (c) => inPhase(c) && c.left > 0,
    headline: (c) => `UCL ${c.round}차전 ${tight(c.score)}, ${c.club} ${c.rank}위`,
    body: (c) =>
      `유럽 ${c.size}개 팀이 한 줄로 선 표에서 ${josa(c.club, '이/가')} 1점을 보탰습니다. ${c.opp}전을 마치고 남은 리그 페이즈 경기는 ${c.left}경기입니다.`,
  },
  {
    id: 'nw-score_draw-17',
    on: 'score_draw',
    fits: (c) => inLeague(c) && c.round >= 6 && c.oppRank !== undefined && c.oppRank <= 5 && c.rank! - c.oppRank >= 5 && noOwnGoal(everyGoal(c)),
    headline: (c) => `${c.oppRank}위와 ${c.rank}위의 90분, 스코어는 ${tight(c.score)}`,
    body: (c) =>
      `순위표에서는 ${josa(c.opp, '이/가')} ${c.rank! - c.oppRank!}계단 위에 있습니다. 이날 하루만 떼어 놓으면 두 팀이 넣은 골은 똑같이 ${c.us}골입니다.`,
  },
  {
    id: 'nw-score_draw-18',
    on: 'score_draw',
    fits: (c) => inLeague(c) && c.round >= 6 && c.oppRank !== undefined && c.oppRank - c.rank! >= 7,
    headline: (c) => `${c.oppRank}위 ${c.opp}에 묶인 ${c.club}, ${tight(c.score)}`,
    body: (c) =>
      `${c.oppRank! - c.rank!}계단 아래 팀과 승점을 똑같이 가져갔습니다. ${c.club}의 점유율은 ${c.ball}%, 유효슈팅은 ${c.onTarget}개였습니다.`,
  },

  /* 2-2 and more */
  {
    id: 'nw-goal_fest-1',
    on: 'goal_fest',
    headline: (c) => `${everyGoal(c)[0].minute}분에 시작해 ${lastOf(everyGoal(c)).minute}분에 멈춘 ${c.opp}전 ${tight(c.score)}`,
    body: (c) =>
      `${josa(c.club, '과/와')} ${josa(c.opp, '이/가')} ${c.us}골씩 나눠 가진 경기입니다. 골이 들어간 시각은 ${times(everyGoal(c))}입니다.`,
  },
  {
    id: 'nw-goal_fest-2',
    on: 'goal_fest',
    fits: (c) => c.us <= 3 && noWinner(c) && allNamed(c.goals) && allNamed(c.oppGoals),
    headline: (c) => `득점자 명단은 길고 이긴 팀은 없다, ${c.opp}전 ${tight(c.score)}`,
    body: (c) =>
      `${josa(names(c.goals), '이/가')} ${c.club}의 골을 넣었습니다. ${c.opp} 쪽 득점자는 ${names(c.oppGoals)}입니다.`,
  },
  {
    id: 'nw-goal_fest-3',
    on: 'goal_fest',
    fits: (c) => inTable(c) && c.brace !== undefined && c.brace.minutes[0] !== c.brace.minutes[1],
    headline: (c) => `${c.brace!.name} 혼자 두 골, 그래도 ${tight(c.score)}`,
    body: (c) =>
      `${josa(at(c.brace!.minutes[0]), '과/와')} ${at(c.brace!.minutes[1])}, ${josa(c.brace!.name, '이/가')} 골망을 흔든 시각입니다. 한 선수가 두 번 넣은 ${c.opp}전에서 ${josa(c.club, '이/가')} 받은 승점은 1점입니다.`,
  },
  {
    id: 'nw-goal_fest-4',
    on: 'goal_fest',
    fits: (c) => c.us === 2 && everyGoal(c).every((g) => g.minute <= 90) && halfScore(c) === '1-1',
    headline: (c) => `전반에 한 골씩, 후반에 한 골씩… ${c.opp}전 ${tight(c.score)}`,
    body: (c) =>
      `전반만 떼어 봐도 비겼고 후반만 떼어 봐도 비긴 경기입니다. 쉬고 나온 뒤의 골은 ${times(everyGoal(c).filter((g) => g.minute > 45))}에 나왔습니다.`,
  },
  {
    id: 'nw-goal_fest-5',
    on: 'goal_fest',
    fits: (c) => c.trailedBy >= 2 && noOwnGoal(c.goals),
    headline: (c) => `${count(c.trailedBy)} 골을 따라갔다, ${c.club} ${tight(c.score)} ${c.opp}`,
    body: (c) =>
      `지는 쪽으로 기울던 경기를 무승부로 돌려놨습니다. ${times(c.goals)}, ${josa(c.club, '이/가')} 골을 넣은 시각입니다.`,
  },
  {
    id: 'nw-goal_fest-6',
    on: 'goal_fest',
    fits: (c) => allNamed(c.goals) && allNamed(c.oppGoals) && c.us + c.them > c.onTarget + c.oppOnTarget - c.us - c.them,
    headline: (c) => `유효슈팅 ${c.onTarget + c.oppOnTarget}개 가운데 ${c.us + c.them}골, ${c.opp}전`,
    body: (c) =>
      `두 골키퍼가 막은 공보다 골망에서 꺼낸 공이 더 많았습니다. ${josa(c.club, '과/와')} ${josa(c.opp, '은/는')} ${josa(tight(c.score), '으로/로')} 비겼습니다.`,
  },
  {
    id: 'nw-goal_fest-7',
    on: 'goal_fest',
    fits: (c) => inTable(c) && c.us >= 3 && noOwnGoal(everyGoal(c)),
    headline: (c) => `${c.us}골을 넣고 1점, ${c.club} ${tight(c.score)} ${c.opp}`,
    body: (c) =>
      `한 경기 ${c.us}골은 대개 승점 3점과 함께 적히는 숫자입니다. 이날은 ${c.opp}도 같은 수의 골을 넣었습니다.`,
  },
  {
    id: 'nw-goal_fest-8',
    on: 'goal_fest',
    fits: (c) => c.ledBy >= 1 && c.trailedBy >= 1,
    headline: (c) => `앞선 적도 뒤진 적도 있다, 끝은 ${tight(c.score)}`,
    body: (c) =>
      `${josa(c.club, '은/는')} ${c.opp}전에서 리드도 잡아 보고 끌려가기도 했습니다. ${at(lastOf(everyGoal(c)).minute)} 이후로는 어느 쪽도 골을 보태지 못했습니다.`,
  },

  /* any draw */
  {
    id: 'nw-draw-1',
    on: 'draw',
    fits: (c) => inLeague(c) && c.unbeatenRun >= 3 && c.unbeatenRun < c.round,
    headline: (c) => `${josa(c.opp, '과/와')} 비긴 ${c.club}, 리그 ${c.unbeatenRun}경기째 지지 않았다`,
    body: (c) =>
      `리그에서 마지막으로 진 것은 ${c.round - c.unbeatenRun}라운드입니다. ${c.stage}에는 ${josa(tight(c.score), '으로/로')} 승점 1점을 보탰습니다.`,
  },
  {
    id: 'nw-draw-2',
    on: 'draw',
    fits: (c) => inLeague(c) && c.title === 'open' && c.rank! >= 2 && c.rank! <= 4 && (c.topGap ?? 0) >= 1 && c.left >= 1 && c.left <= 15,
    headline: (c) => `남은 ${c.left}경기, 선두와 ${c.topGap}점 차… ${c.club} 무승부`,
    body: (c) =>
      `쫓아가는 팀에 1점은 넉넉하지 않습니다. ${josa(c.club, '은/는')} ${josa(c.opp, '과/와')} ${josa(tight(c.score), '으로/로')} 비겨 승점 ${c.points}점이 됐습니다.`,
  },
  {
    id: 'nw-draw-3',
    on: 'draw',
    fits: (c) => inLeague(c) && c.rank === 1 && c.climbed === 0 && c.title === 'open' && (c.leadBy ?? 0) >= 1 && c.left >= 1,
    headline: (c) => `비긴 선두 ${c.club}, 2위와 ${c.leadBy}점 차`,
    body: (c) =>
      `${josa(c.opp, '과/와')} ${josa(tight(c.score), '으로/로')} 비긴 뒤에도 순위표 맨 윗줄에는 ${josa(c.club, '이/가')} 있습니다. 앞으로 ${c.left}경기가 남았습니다.`,
  },
  {
    id: 'nw-draw-4',
    on: 'draw',
    fits: (c) => inTable(c) && c.venue === 'home',
    headline: (c) => `안방에서 챙긴 것은 1점, ${c.opp}전 ${tight(c.score)}`,
    body: (c) =>
      `홈 팬들은 이긴 경기도 진 경기도 아닌 스코어를 보고 일어섰습니다. ${onTargetLine(c)}.`,
  },
  {
    id: 'nw-draw-5',
    on: 'draw',
    fits: (c) => inTable(c) && c.venue === 'away',
    headline: (c) => `${c.opp} 원정 ${tight(c.score)}, ${c.club} 승점 ${c.points}점`,
    body: (c) =>
      `이기지 못했지만 빈손은 면했습니다. 남의 구장에서 1점을 보탠 ${c.club}의 ${c.left === 0 ? '최종' : '지금'} 순위는 ${c.rank}위입니다.`,
  },
  {
    id: 'nw-draw-6',
    on: 'draw',
    fits: (c) => inLeague(c) && c.left === 0 && c.title !== 'won',
    headline: (c) => `무승부로 닫은 리그 일정, ${c.club} 최종 ${c.rank}위`,
    body: (c) =>
      `마지막 라운드 상대 ${josa(c.opp, '과/와')} ${josa(tight(c.score), '으로/로')} 비겼습니다. ${josa(c.club, '이/가')} 이번 리그에서 모은 승점은 ${c.points}점입니다.`,
  },
  {
    id: 'nw-draw-7',
    on: 'draw',
    fits: inTable,
    headline: (c) => `세 점 대신 한 점, ${c.club} 승점 ${c.points}점`,
    body: (c) =>
      `${c.stage}까지 치른 ${josa(c.club, '은/는')} ${c.size}개 팀 가운데 ${c.rank}위에 있습니다. ${c.opp}전 ${josa(tight(c.score), '으로/로')} 승점표의 숫자가 하나 올랐습니다.`,
  },
  {
    id: 'nw-score_draw-19',
    on: 'score_draw',
    fits: (c) => c.nextUp?.rank !== undefined && c.round >= 4,
    headline: (c) => `${c.opp}전 ${tight(c.score)}, 다음은 ${c.nextUp!.rank}위 ${c.nextUp!.opp}`,
    body: (c) =>
      `${josa(c.club, '은/는')} ${c.stage}에서 1점을 챙겼습니다. 다음 라운드는 ${nextGame(c)}입니다.`,
  },

  /* lost by one */
  {
    id: 'nw-close_loss-1',
    on: 'close_loss',
    fits: (c) => c.them === 1 && named(c.oppGoals[0]),
    headline: (c) => `${at(c.oppGoals[0].minute)}의 한 골로 끝난 ${c.opp}전, ${c.club} 0-1`,
    body: (c) =>
      `${josa(c.oppGoals[0].name, '이/가')} 넣은 골이 이날 나온 골의 전부였습니다. ${c.club}의 슈팅 ${c.shots}개는 하나도 들어가지 않았습니다.`,
  },
  {
    id: 'nw-close_loss-2',
    on: 'close_loss',
    fits: (c) => c.them === 1 && named(c.oppGoals[0]) && c.shots - c.oppShots >= 2,
    headline: (c) => `더 많이 차고 졌다, 슈팅 ${c.shots} 대 ${c.oppShots}`,
    body: (c) =>
      `많이 찬다고 점수를 더 주지는 않습니다. ${c.opp}의 ${josa(c.oppGoals[0].name, '이/가')} ${at(c.oppGoals[0].minute)}에 넣은 한 골로 ${josa(c.club, '은/는')} 0-1로 졌습니다.`,
  },
  {
    id: 'nw-close_loss-3',
    on: 'close_loss',
    fits: (c) => allNamed(c.oppGoals) && c.oppOnTarget <= 5,
    headline: (c) => `골문 안으로 ${c.oppOnTarget}개 보내 ${c.them}골, ${josa(c.opp, '이/가')} 이겼다`,
    body: (c) =>
      `${c.club} 골키퍼가 막아 낸 공은 ${c.oppOnTarget > c.them ? `${c.oppOnTarget - c.them}개였고` : '없었고'} 스코어는 ${was(tight(c.score))}습니다. 반대쪽 골문 안으로 ${josa(c.club, '이/가')} 보낸 슈팅은 ${c.onTarget === 0 ? '하나도 없었습니다' : `${c.onTarget}개였습니다`}.`,
  },
  {
    id: 'nw-close_loss-4',
    on: 'close_loss',
    fits: (c) => flow(c) === 'TTU' && named(c.goals[0]),
    headline: (c) => `0-2에서 한 골, 거기서 멈췄다… ${c.opp}전 1-2`,
    body: (c) =>
      `${josa(c.goals[0].name, '이/가')} ${at(c.goals[0].minute)}에 간격을 한 골로 줄였습니다. 동점골은 나오지 않았고 ${josa(c.club, '은/는')} 그대로 경기를 마쳤습니다.`,
  },
  {
    id: 'nw-close_loss-5',
    on: 'close_loss',
    fits: (c) => flow(c) === 'TUT' && named(c.goals[0]),
    headline: (c) => `${at(c.goals[0].minute)}에 따라붙었는데 ${at(c.oppGoals[1].minute)}에 또 내줬다`,
    body: (c) =>
      `${c.goals[0].name}의 골로 1-1이 됐던 경기입니다. ${josa(c.opp, '이/가')} 한 번 더 앞서 나가 1-2가 됐고 ${josa(c.club, '은/는')} 두 번째 동점골을 넣지 못했습니다.`,
  },
  {
    id: 'nw-close_loss-6',
    on: 'close_loss',
    fits: (c) => inTable(c) && c.us >= 2 && noOwnGoal(everyGoal(c)),
    headline: (c) => `${count(c.us)} 골을 넣고 빈손, ${c.opp}전 ${tight(c.score)}`,
    body: (c) =>
      `${c.club}의 골은 ${times(c.goals)}에 나왔습니다. ${josa(c.opp, '이/가')} 거기에 하나를 더 얹어 승점 3점을 모두 가져갔습니다.`,
  },
  {
    id: 'nw-close_loss-7',
    on: 'close_loss',
    fits: (c) => inLeague(c) && c.round >= 5 && c.title === 'open' && c.rank! >= 2 && c.rank! <= 5 && (c.topGap ?? 0) >= 1 && c.topGap! <= Math.min(15, c.left * 3),
    headline: (c) => `${c.opp}에 ${tight(c.score)}, 선두와는 ${c.topGap}점 차`,
    body: (c) =>
      `한 골 때문에 승점표가 ${c.points}점에서 멈췄습니다. ${c.rank}위 ${c.club}에 남은 경기는 ${c.left}경기입니다.`,
  },
  {
    id: 'nw-close_loss-8',
    on: 'close_loss',
    fits: (c) => c.hero !== undefined && c.hero.rating >= 7.3 && c.hero.goals + c.hero.assists >= 1,
    headline: (c) => `진 경기에서 평점 ${c.hero!.rating.toFixed(1)}, ${c.hero!.positionWord} ${c.hero!.name}`,
    body: (c) =>
      `팀에서 가장 좋은 평가를 받은 선수의 기록은 ${lineOf(c.hero!.goals, c.hero!.assists)}입니다. ${josa(c.club, '은/는')} 그래도 ${c.opp}전을 ${josa(tight(c.score), '으로/로')} 내줬습니다.`,
  },
  {
    id: 'nw-close_loss-9',
    on: 'close_loss',
    fits: (c) => c.keeper !== undefined && allNamed(c.oppGoals),
    headline: (c) => `${josa(c.keeper!.name, '이/가')} ${c.keeper!.saves}개를 막고도 졌다, ${tight(c.score)}`,
    body: (c) =>
      `골문 안으로 날아온 ${c.opp}의 슈팅은 ${c.oppOnTarget}개였습니다. 골키퍼 손에 걸리지 않은 ${count(c.them)} 개가 승부를 정했습니다.`,
  },
  {
    id: 'nw-close_loss-10',
    on: 'close_loss',
    fits: (c) => inTable(c) && c.venue === 'away' && noOwnGoal(c.goals),
    headline: (c) => `승점 없이 돌아온 ${c.opp} 원정, ${tight(c.score)}`,
    body: (c) =>
      `승점 1점까지 딱 한 골이 모자랐습니다. ${josa(c.club, '은/는')} ${c.us === 0 ? '골을 넣지 못하고' : `${count(c.us)} 골을 넣고도`} 원정을 빈손으로 마쳤습니다.`,
  },
  {
    id: 'nw-close_loss-11',
    on: 'close_loss',
    fits: (c) => c.venue === 'home' && c.us === 0 && regular(c),
    headline: (c) => `안방 골문만 열렸다, ${c.club} 0-1 ${c.opp}`,
    body: (c) =>
      `한 골이면 비기는 경기였는데 그 한 골이 끝내 나오지 않았습니다. ${josa(c.club, '이/가')} 골문 안으로 보낸 슈팅은 90분을 통틀어 ${c.onTarget === 0 ? '하나도 없습니다' : `${c.onTarget}개입니다`}.`,
  },
  {
    id: 'nw-close_loss-12',
    on: 'close_loss',
    fits: (c) => c.them === 1 && c.oppGoals[0].penalty === true && named(c.oppGoals[0]),
    headline: (c) => `페널티킥 하나에 진 경기, ${c.opp}전 0-1`,
    body: (c) =>
      `${at(c.oppGoals[0].minute)} 페널티킥을 ${josa(c.oppGoals[0].name, '이/가')} 넣었습니다. 그 밖의 시간에는 두 팀 모두 골망을 흔들지 못했습니다.`,
  },
  {
    id: 'nw-close_loss-13',
    on: 'close_loss',
    fits: (c) => inLeague(c) && c.before?.result === 'L',
    headline: (c) => `리그에서 두 번 만나 두 번 졌다, ${c.opp}전 ${tight(c.score)}`,
    body: (c) =>
      `${c.before!.score === c.score ? `두 경기 모두 스코어는 ${was(tight(c.score))}습니다` : `${c.before!.stage}에는 ${tight(c.before!.score)}, 이번에는 ${was(tight(c.score))}습니다`}. ${josa(c.club, '은/는')} ${c.before!.when} 이 팀에게서 승점을 하나도 얻지 못한 채 리그 맞대결을 마쳤습니다.`,
  },
  {
    id: 'nw-close_loss-14',
    on: 'close_loss',
    fits: (c) => (c.rivalry?.streak ?? 0) <= -3,
    headline: (c) => `${c.opp}에 또 졌다, 맞대결 ${-c.rivalry!.streak}번 연속 패배`,
    body: (c) =>
      `이번 스코어는 ${tight(c.score)}, ${josa(c.club, '은/는')} 딱 한 골이 모자랐습니다. ${c.manager} 부임 뒤 두 팀은 ${c.rivalry!.p}번 만났고 ${c.rivalry!.l === c.rivalry!.p ? `${c.rivalry!.l}번 다` : `그중 ${c.rivalry!.l}번을`} ${josa(c.opp, '이/가')} 이겼습니다.`,
  },
  {
    id: 'nw-close_loss-15',
    on: 'close_loss',
    fits: (c) => c.ball >= 55,
    headline: (c) => `점유율 ${c.ball}%를 쥐고 진 경기, 상대는 ${c.opp}`,
    body: (c) =>
      `공은 ${c.club} 발밑에 더 오래 있었습니다. 유효슈팅은 ${c.onTarget} 대 ${c.oppOnTarget}, 스코어는 ${tight(c.score)}입니다.`,
  },
  {
    id: 'nw-close_loss-16',
    on: 'close_loss',
    fits: (c) => inLeague(c) && c.dropGap !== undefined && c.dropGap >= 1 && c.dropGap <= Math.min(6, c.left * 3) && c.round >= 6,
    headline: (c) => `한 골에 날아간 승점, 강등권과 ${c.dropGap}점 차`,
    body: (c) =>
      `${c.opp}에 ${josa(tight(c.score), '으로/로')} 진 ${c.club}의 승점은 ${c.points}점 그대로입니다. 남은 ${c.left}경기는 아래에서 올라오는 팀들을 신경 쓰며 치러야 합니다.`,
  },
  {
    id: 'nw-close_loss-17',
    on: 'close_loss',
    fits: (c) => inLeague(c) && c.dropGap !== undefined && c.dropGap < 0 && -c.dropGap <= c.left * 3 && c.round >= 5,
    headline: (c) => `강등권 ${c.club}, ${c.opp}에 ${tight(c.score)} 패`,
    body: (c) =>
      `${c.rank}위에서 안전한 자리와는 승점 ${-c.dropGap!}점 차입니다. ${c.stage}에서 그 간격을 줄일 승점을 얻지 못했습니다.`,
  },
  {
    id: 'nw-close_loss-18',
    on: 'close_loss',
    fits: (c) => inPhase(c) && c.left > 0,
    headline: (c) => `UCL ${c.round}차전 ${tight(c.score)} 패, ${c.club} ${c.rank}위`,
    body: (c) =>
      `리그 페이즈 승점은 ${c.points}점에 머물렀습니다. ${c.opp}전 패배를 만회할 기회는 ${count(c.left)} 번 남았습니다.`,
  },
  {
    id: 'nw-close_loss-19',
    on: 'close_loss',
    fits: (c) => c.them === 1 && c.oppGoals[0].ownGoal === true,
    headline: (c) => `자책골 하나로 갈린 ${c.opp}전, 0-1`,
    body: (c) =>
      `${c.opp} 선수가 넣은 골은 없었습니다. ${at(c.oppGoals[0].minute)}에 나온 ${c.club}의 자책골이 이 경기의 하나뿐인 득점입니다.`,
  },
  {
    id: 'nw-close_loss-20',
    on: 'close_loss',
    fits: (c) => c.them === 1 && named(c.oppGoals[0]) && c.oppGoals[0].minute > 45 && c.oppGoals[0].minute <= 84,
    headline: (c) => `전반은 버텼다, ${at(c.oppGoals[0].minute)} 실점으로 0-1`,
    body: (c) =>
      `하프타임까지 ${c.club}의 골문은 닫혀 있었습니다. 후반에 그 문을 연 사람은 ${c.opp}의 ${c.oppGoals[0].name} 한 명입니다.`,
  },

  /* any defeat */
  {
    id: 'nw-loss-1',
    on: 'loss',
    headline: (c) => `${c.club} ${tight(c.score)} ${c.opp}, 골문이 ${count(c.them)} 번 열렸다`,
    body: (c) =>
      `${c.club}의 골문은 ${times(c.oppGoals)}에 열렸습니다. ${c.us === 0 ? '반대편 골문은 한 번도 열리지 않았습니다.' : `반대편에서는 ${times(c.goals)}에 골이 나왔습니다.`}`,
  },
  {
    id: 'nw-loss-2',
    on: 'loss',
    fits: (c) => inLeague(c) && c.lossRun === 2,
    headline: (c) => `${c.club} 리그 2연패, 승점은 ${c.points}점 그대로`,
    body: (c) =>
      `지난 라운드에 이어 ${c.opp}에도 ${josa(tight(c.score), '으로/로')} 졌습니다. 두 경기째 움직이지 않은 승점으로 ${c.rank}위에 있습니다.`,
  },
  {
    id: 'nw-loss-3',
    on: 'loss',
    fits: (c) => inLeague(c) && (c.climbed ?? 0) < 0,
    headline: (c) => `${-c.climbed!}계단 아래로, ${c.opp}에 진 ${c.club}`,
    body: (c) =>
      `${tight(c.score)} 패배가 순위표에 바로 적혔습니다. ${josa(c.club, '은/는')} ${c.points}점으로 ${c.rank}위까지 내려왔습니다.`,
  },
  {
    id: 'nw-loss-4',
    on: 'loss',
    fits: (c) => inLeague(c) && c.climbed === 0 && c.left > 0 && c.round >= 5,
    headline: (c) => `졌는데 순위는 그대로 ${c.rank}위, ${c.club}`,
    body: (c) =>
      `${c.opp}전은 ${tight(c.score)} 패배, 승점은 ${c.points}점에서 움직이지 않았습니다. 리그는 ${c.left}경기 남았습니다.`,
  },
  {
    id: 'nw-loss-5',
    on: 'loss',
    fits: (c) => topFoe(c) !== undefined,
    headline: (c) => `${topFoe(c)!.name}에게만 ${count(topFoe(c)!.goals.length)} 골, ${c.club} ${tight(c.score)} 패`,
    body: (c) =>
      `${c.opp}의 이 선수는 ${times(topFoe(c)!.goals)}에 골을 넣었습니다. ${topFoe(c)!.goals.length === c.them ? `${c.club}의 골문을 연 사람은 그 한 명뿐입니다.` : `${josa(c.club, '이/가')} 내준 골은 모두 ${c.them}골입니다.`}`,
  },
  {
    id: 'nw-loss-6',
    on: 'loss',
    fits: (c) => c.halfLead <= -2 && leadsAfter(c, 45).every((lead) => lead < 0),
    headline: (c) => `전반에만 ${count(-c.halfLead)} 골 차, 일찍 기운 ${c.opp}전`,
    body: (c) =>
      `후반 킥오프 때 전광판 숫자는 ${was(halfScore(c))}습니다. ${josa(c.club, '은/는')} 그 간격을 끝까지 메우지 못하고 ${josa(tight(c.score), '으로/로')} 졌습니다.`,
  },
  {
    id: 'nw-loss-7',
    on: 'loss',
    fits: (c) => c.ball <= 43,
    headline: (c) => `공을 쫓은 시간이 길었다, ${c.opp}전 점유율 ${c.ball}%`,
    body: (c) =>
      `공을 잡으면 좀처럼 내주지 않은 쪽은 ${c.opp}입니다. ${josa(c.club, '은/는')} 슈팅 ${c.shots}개를 때리고 ${josa(tight(c.score), '으로/로')} 졌습니다.`,
  },
  {
    id: 'nw-loss-8',
    on: 'loss',
    fits: (c) => c.onTarget <= 3 && c.oppOnTarget > c.onTarget,
    headline: (c) => `골문 안으로 ${c.onTarget === 0 ? '하나도 못 보냈다' : `${c.onTarget}개뿐`}, ${c.club}의 ${c.opp}전`,
    body: (c) =>
      `상대 골키퍼가 바쁠 일이 없었습니다. ${josa(c.opp, '은/는')} ${c.oppOnTarget}개를 골문 안으로 보냈고 스코어는 ${tight(c.score)}, ${c.club}의 패배입니다.`,
  },
  {
    id: 'nw-loss-9',
    on: 'loss',
    fits: (c) => inLeague(c) && c.left === 0 && c.title !== 'won',
    headline: (c) => `최종 승점 ${c.points}점, ${c.club}의 마지막 리그 경기는 패배`,
    body: (c) =>
      `마지막 라운드는 ${c.opp}전 ${tight(c.score)} 패배였습니다. 리그 일정을 모두 마친 ${c.club}의 이름은 순위표 ${c.rank}위에 적혔습니다.`,
  },
  {
    id: 'nw-loss-10',
    on: 'loss',
    fits: (c) => c.nextUp?.rank !== undefined && c.rank !== undefined,
    headline: (c) => `${c.opp}에 ${tight(c.score)} 패, 다음은 ${c.nextUp!.opp}전`,
    body: (c) =>
      `${josa(c.club, '은/는')} 승점을 보태지 못해 ${c.points}점, ${c.rank}위입니다. 다음 라운드는 ${c.nextUp!.rank}위 ${nextGame(c)}입니다.`,
  },
  {
    id: 'nw-loss-11',
    on: 'loss',
    fits: (c) => inLeague(c) && c.title === 'won',
    headline: (c) => `챔피언 ${c.club}도 졌다, ${c.opp}전 ${tight(c.score)}`,
    body: (c) =>
      `이 패배로 우승이 바뀌지는 않습니다. 순위표 맨 윗줄의 이름은 ${c.club}, 승점은 ${c.points}점입니다.`,
  },

  /* lost by three or more */
  {
    id: 'nw-heavy_loss-1',
    on: 'heavy_loss',
    fits: (c) => c.them === 3 && new Set(c.oppGoals.map((g) => g.minute)).size === 3,
    headline: (c) => `${times(c.oppGoals)}… ${c.opp}전 0-3`,
    body: (c) =>
      `세 번의 실점 시각입니다. 그 앞뒤로 ${josa(c.club, '이/가')} 골문 안에 보낸 슈팅은 ${c.onTarget === 0 ? '하나도 없었습니다' : `${c.onTarget}개였고 골은 없었습니다`}.`,
  },
  {
    id: 'nw-heavy_loss-2',
    on: 'heavy_loss',
    fits: (c) => c.them >= 4 && c.oppGoals[0].minute < lastOf(c.oppGoals).minute,
    headline: (c) => `${count(c.them)} 번째 골은 ${at(lastOf(c.oppGoals).minute)}에 들어갔다, ${c.opp}전 ${tight(c.score)}`,
    body: (c) =>
      `${at(c.oppGoals[0].minute)}에 시작된 실점이 거기까지 이어졌습니다. ${c.club} 골키퍼는 골망에서 공을 ${count(c.them)} 번 꺼냈습니다.`,
  },
  {
    id: 'nw-heavy_loss-3',
    on: 'heavy_loss',
    fits: (c) => burst(c) !== undefined && leadBefore(c, burst(c)![0]) <= 0,
    headline: (c) => `${josa(at(burst(c)![0]), '과/와')} ${at(burst(c)![1])}, 연달아 열린 ${c.club} 골문`,
    body: (c) =>
      `센터서클에 공을 다시 놓은 지 얼마 되지 않아 또 골을 내줬습니다. ${josa(c.opp, '은/는')} 그렇게 달아났고 최종 스코어는 ${tight(c.score)}입니다.`,
  },
  {
    id: 'nw-heavy_loss-4',
    on: 'heavy_loss',
    fits: (c) => c.hero !== undefined && !c.hero.isMom && c.hero.rating < 7,
    headline: (c) => `팀 내 최고 평점이 ${c.hero!.rating.toFixed(1)}, ${c.opp}전 ${tight(c.score)}`,
    body: (c) =>
      `${c.club}에서 가장 높은 점수를 받은 선수는 ${c.hero!.name}입니다. 나머지 이름 옆에 그보다 높은 숫자는 없었습니다.`,
  },
  {
    id: 'nw-heavy_loss-5',
    on: 'heavy_loss',
    fits: (c) => c.oppShots >= 15 && c.oppShots > c.shots,
    headline: (c) => `슈팅 ${c.oppShots}개를 맞은 날, ${c.club} ${tight(c.score)}`,
    body: (c) =>
      `${josa(c.opp, '이/가')} 골문 안으로 보낸 공만 ${c.oppOnTarget}개입니다. ${josa(c.club, '이/가')} 찬 슈팅은 빗나간 것까지 합쳐 ${c.shots}개였습니다.`,
  },
  {
    id: 'nw-heavy_loss-6',
    on: 'heavy_loss',
    fits: (c) => c.us === 1 && named(c.goals[0]),
    headline: (c) => `${c.opp}전 ${tight(c.score)}, 이쪽 골은 ${c.goals[0].name} 하나`,
    body: (c) =>
      `${c.club}의 골은 ${at(c.goals[0].minute)} 하나였습니다. 실점은 ${times(c.oppGoals)}에 나왔습니다.`,
  },
  {
    id: 'nw-heavy_loss-7',
    on: 'heavy_loss',
    fits: (c) => c.halfLead <= -2 && c.them - c.us >= -c.halfLead,
    headline: (c) => `하프타임에 이미 ${halfScore(c)}, ${c.club} ${tight(c.score)} 패`,
    body: (c) =>
      `쉬는 시간 전광판의 숫자부터 무거웠습니다. 후반에도 간격은 줄지 않았고 ${c.opp}전은 ${c.them - c.us}골 차로 끝났습니다.`,
  },
  {
    id: 'nw-heavy_loss-8',
    on: 'heavy_loss',
    fits: (c) => c.halfLead >= -1 && c.oppGoals.every((g) => g.minute <= 90),
    headline: (c) => `전반까지는 ${was(halfScore(c))}다, ${c.opp}전 ${tight(c.score)}`,
    body: (c) =>
      `점수가 벌어진 것은 쉬고 나온 뒤입니다. ${josa(c.club, '은/는')} 후반에만 ${count(c.them - goalsUntil(c.oppGoals, 45))} 골을 내줬습니다.`,
  },
  {
    id: 'nw-heavy_loss-9',
    on: 'heavy_loss',
    fits: (c) => inLeague(c) && c.round >= 6 && c.oppRank !== undefined && c.oppRank <= 2 && c.rank! - c.oppRank >= 3,
    headline: (c) => `${c.oppRank}위 ${c.opp}에 ${tight(c.score)}, 격차가 점수로 나왔다`,
    body: (c) =>
      `순위표에서 ${c.rank! - c.oppRank!}계단 위에 있는 ${josa(c.opp, '이/가')} 이날 ${c.them - c.us}골 차로 이겼습니다. ${josa(c.club, '은/는')} 승점 ${c.points}점으로 ${c.rank}위입니다.`,
  },
  {
    id: 'nw-heavy_loss-10',
    on: 'heavy_loss',
    fits: (c) => inLeague(c) && c.before !== undefined && c.before.result !== 'L',
    headline: (c) => `${c.before!.stage}에는 ${tight(c.before!.score)}, 이번에는 ${tight(c.score)}`,
    body: (c) => {
      const [us, them] = c.before!.score.split(' - ').map(Number);
      return `${c.before!.when} 리그 첫 만남에서는 ${josa(c.club, '이/가')} ${c.before!.result === 'W' ? '이겼던' : '비겼던'} 상대입니다. ${josa(c.opp, '과/와')} 치른 리그 두 경기의 골을 더하면 ${us + c.us} 대 ${them + c.them}입니다.`;
    },
  },
  {
    id: 'nw-heavy_loss-11',
    on: 'heavy_loss',
    fits: inTable,
    headline: (c) => `골득실이 하루에 ${c.them - c.us} 줄었다, ${c.club} ${tight(c.score)}`,
    body: (c) =>
      `승점 칸은 그대로인데 골득실 칸은 한 경기 만에 크게 바뀌었습니다. ${c.opp}전의 득점은 ${c.us}, 실점은 ${c.them}입니다.`,
  },
  {
    id: 'nw-heavy_loss-12',
    on: 'heavy_loss',
    fits: (c) => c.venue === 'home',
    headline: (c) => `안방에서 ${c.them}실점, ${c.club} ${tight(c.score)} ${c.opp}`,
    body: (c) =>
      `원정 응원석이 ${count(c.them)} 번 일어났습니다. ${josa(c.club, '은/는')} 홈 경기에서 유효슈팅${c.onTarget === 0 ? '을 하나도 남기지 못했습니다' : ` ${c.onTarget}개를 남겼습니다`}.`,
  },
  {
    id: 'nw-heavy_loss-13',
    on: 'heavy_loss',
    fits: (c) => inTable(c) && c.venue === 'away',
    headline: (c) => `${c.opp} 원정 ${tight(c.score)}, ${c.club} 승점은 그대로`,
    body: (c) =>
      `원정에서 ${c.them}골을 내준 다음 날에는 영상 분석실이 제일 붐빕니다. 승점은 ${c.points}점에서 멈췄고 순위는 ${c.rank}위입니다.`,
  },
  {
    id: 'nw-heavy_loss-14',
    on: 'heavy_loss',
    fits: (c) => c.nextUp?.rank !== undefined,
    headline: (c) => `${c.them}골을 내준 ${c.club}, 다음 상대는 ${c.nextUp!.opp}`,
    body: (c) =>
      `${c.opp}전은 ${josa(tight(c.score), '으로/로')} 끝났습니다. 다음 라운드에서 이 수비가 막아야 할 팀은 ${c.nextUp!.rank}위 ${c.nextUp!.opp}입니다.`,
  },
  {
    id: 'nw-heavy_loss-15',
    on: 'heavy_loss',
    fits: (c) => inPhase(c) && c.left > 0,
    headline: (c) => `${c.opp}에 ${tight(c.score)}, 유럽에서 ${count(c.them - c.us)} 골 차로 진 ${c.club}`,
    body: (c) =>
      `${c.opp}전 한 경기로 골득실에서 ${c.them - c.us}골을 까먹었습니다. ${c.round}차전을 마친 순위는 ${c.rank}위, 리그 페이즈는 ${c.left}경기 남았습니다.`,
  },

  /* beaten by a goal at 85 or later */
  {
    id: 'nw-late_loss-1',
    on: 'late_loss',
    fits: (c) => inTable(c) && leadBefore(c, c.lateLoss!.minute) === 0,
    headline: (c) => `${at(c.lateLoss!.minute)}까지는 ${scoreBefore(c, c.lateLoss!.minute)}, 끝나고 보니 ${tight(c.score)}`,
    body: (c) =>
      `시계가 ${at(c.lateLoss!.minute)}에 닿았을 때 ${c.club}의 골문이 열렸습니다. 손에 쥐고 있던 승점 1점은 그 골과 함께 없어졌습니다.`,
  },
  {
    id: 'nw-late_loss-2',
    on: 'late_loss',
    fits: (c) => regular(c) && c.lateLoss!.name !== undefined && c.lateLoss!.minute >= 87 && c.lateLoss!.minute <= 90 && lastOf(everyGoal(c)).minute === c.lateLoss!.minute,
    headline: (c) => `${c.lateLoss!.name} ${at(c.lateLoss!.minute)} 골, 답할 시간이 없었다`,
    body: (c) =>
      `공을 센터서클에 다시 놓았지만 남은 시간은 거의 없었습니다. ${josa(c.club, '은/는')} ${c.opp}에 ${josa(tight(c.score), '으로/로')} 졌습니다.`,
  },
  {
    id: 'nw-late_loss-3',
    on: 'late_loss',
    fits: (c) => c.lateLoss!.minute > 90,
    headline: (c) => `90분을 넘긴 승부, ${at(c.lateLoss!.minute)}에 갈렸다`,
    body: (c) =>
      `${josa(c.club, '과/와')} ${josa(c.opp, '은/는')} 정규시간 안에 승부를 내지 못했습니다. 더 뛴 시간의 끝에 적힌 스코어는 ${tight(c.score)}입니다.`,
  },
  {
    id: 'nw-late_loss-4',
    on: 'late_loss',
    fits: (c) => c.them === 1 && c.lateLoss!.name !== undefined,
    headline: (c) => `${at(c.lateLoss!.minute)}, 골문이 딱 한 번 열린 시각`,
    body: (c) =>
      `${c.opp}의 유효슈팅 ${c.oppOnTarget}개 가운데 하나가 들어갔습니다. 넣은 사람은 ${c.lateLoss!.name}, ${josa(c.club, '은/는')} 0-1로 졌습니다.`,
  },
  {
    id: 'nw-late_loss-5',
    on: 'late_loss',
    fits: (c) => c.lateLoss!.minute > 90 && leadBefore(c, c.lateLoss!.minute) === 0 && after(everyGoal(c), 90)[0].minute === c.lateLoss!.minute,
    headline: (c) => `90분은 ${josa(scoreBefore(c, c.lateLoss!.minute), '으로/로')} 버텼다, ${c.opp}전 ${at(c.lateLoss!.minute)} 실점`,
    body: (c) =>
      `연장까지 간 ${c.stage}에서 균형을 깬 쪽은 ${c.opp}입니다. ${josa(c.club, '은/는')} 슈팅 ${c.shots}개를 차고도 ${josa(tight(c.score), '으로/로')} 졌습니다.`,
  },
  {
    id: 'nw-late_loss-6',
    on: 'late_loss',
    fits: (c) => regular(c) && flow(c) === 'TUT' && named(c.goals[0]),
    headline: (c) => `${at(c.goals[0].minute)}에 맞춘 균형, ${at(c.lateLoss!.minute)}에 깨졌다`,
    body: (c) =>
      `${c.goals[0].name}의 동점골이 나온 경기였습니다. 종료가 가까워졌을 때 ${josa(c.opp, '이/가')} 다시 앞서 1-2가 됐고 ${c.club}에는 따라갈 시간이 남지 않았습니다.`,
  },
  {
    id: 'nw-late_loss-7',
    on: 'late_loss',
    fits: (c) => inLeague(c) && leadBefore(c, c.lateLoss!.minute) === 0,
    headline: (c) => `${c.points! + 1}점이 될 뻔한 승점, ${c.points}점 그대로`,
    body: (c) =>
      `비긴 경기로 적히기 직전이었습니다. ${at(c.lateLoss!.minute)} 실점으로 ${josa(c.club, '은/는')} ${c.opp}전을 ${josa(tight(c.score), '으로/로')} 내줬고 리그 ${c.rank}위입니다.`,
  },
  {
    id: 'nw-late_loss-8',
    on: 'late_loss',
    fits: (c) => c.venue === 'home' && regular(c) && c.lateLoss!.name !== undefined,
    headline: (c) => `안방에서 ${at(c.lateLoss!.minute)} 실점, ${c.club} ${tight(c.score)} 패`,
    body: (c) =>
      `홈 관중석에서 하나둘 시계를 보던 시간이었습니다. ${josa(c.opp, '이/가')} 그때 한 골을 가져가면서 원정 응원석만 시끄러워졌습니다.`,
  },
  {
    id: 'nw-late_loss-9',
    on: 'late_loss',
    fits: (c) => c.venue === 'away' && c.lateLoss!.name !== undefined && regular(c),
    headline: (c) => `${c.opp} 원정, 몇 분을 남기고 졌다`,
    body: (c) =>
      `${at(c.lateLoss!.minute)}에 나온 홈 팀의 골로 승패가 정해졌습니다. ${c.club}의 원정 기록지에는 ${tight(c.score)} 패배${c.onTarget === 0 ? '만 적혔습니다' : `와 유효슈팅 ${c.onTarget}개가 적혔습니다`}.`,
  },

  /* our equaliser at 85 or later */
  {
    id: 'nw-late_level-1',
    on: 'late_level',
    fits: inTable,
    headline: (c) => `${c.lateLevel!.name} ${at(c.lateLevel!.minute)} 동점골, 1점을 건졌다`,
    body: (c) =>
      `${c.opp} 쪽으로 넘어가던 경기였습니다. ${josa(c.club, '은/는')} 끝나기 직전에 ${josa(tight(c.score), '을/를')} 만들어 승점을 나눠 가졌습니다.`,
  },
  {
    id: 'nw-late_level-2',
    on: 'late_level',
    fits: (c) => leadBefore(c, c.lateLevel!.minute) === -1,
    headline: (c) => `지던 경기가 ${at(c.lateLevel!.minute)}에 바뀌었다, ${c.opp}전 ${tight(c.score)}`,
    body: (c) =>
      `그 전까지 전광판에는 ${josa(scoreBefore(c, c.lateLevel!.minute), '이/가')} 떠 있었습니다. ${c.lateLevel!.name}의 골로 숫자가 같아졌고 그 뒤로 더 바뀌지 않았습니다.`,
  },
  {
    id: 'nw-late_level-3',
    on: 'late_level',
    fits: (c) => flow(c) === 'TU' && c.oppGoals[0].minute <= 70,
    headline: (c) => `${at(c.oppGoals[0].minute)}에 뒤지고 ${at(c.lateLevel!.minute)}에야 따라붙었다`,
    body: (c) =>
      `${josa(c.club, '은/는')} 한 골 뒤진 채로 오래 뛰었습니다. 답을 낸 선수는 ${c.lateLevel!.name}, 상대는 ${c.opp}, 최종 스코어는 1-1입니다.`,
  },
  {
    id: 'nw-late_level-4',
    on: 'late_level',
    fits: (c) => lastOf(c.goals).penalty === true,
    headline: (c) => `${at(c.lateLevel!.minute)} 페널티킥, ${c.lateLevel!.name}의 발에 걸린 경기`,
    body: (c) =>
      `지고 있던 팀이 종료 직전에 얻은 페널티킥이었습니다. 공은 골망으로 들어갔고 ${c.club}-${c.opp}전은 ${josa(tight(c.score), '으로/로')} 끝났습니다.`,
  },
  {
    id: 'nw-late_level-5',
    on: 'late_level',
    fits: (c) => inTable(c) && c.points! >= 2,
    headline: (c) => `그 골이 없었다면 ${c.points! - 1}점, 그 골로 ${c.points}점`,
    body: (c) =>
      `${josa(c.opp, '과/와')} ${josa(tight(c.score), '으로/로')} 비기게 해 준 ${at(c.lateLevel!.minute)} ${c.lateLevel!.name}의 동점골이 ${c.club}의 승점을 하나 늘렸습니다. ${c.left === 0 ? '최종' : '지금'} 순위는 ${c.rank}위입니다.`,
  },
  {
    id: 'nw-late_level-6',
    on: 'late_level',
    fits: (c) => inTable(c) && c.venue === 'away',
    headline: (c) => `${c.opp} 원정, 빈손을 면한 것은 ${at(c.lateLevel!.minute)}`,
    body: (c) =>
      `홈 팀이 이긴 경기로 적히려던 참이었습니다. ${josa(c.lateLevel!.name, '이/가')} 골을 넣으면서 ${josa(c.club, '은/는')} ${tight(c.score)} 무승부와 승점 1점을 챙겼습니다.`,
  },
  {
    id: 'nw-late_level-7',
    on: 'late_level',
    fits: (c) => inTable(c) && c.venue === 'home',
    headline: (c) => `홈 팬들이 기다린 골, ${at(c.lateLevel!.minute)}에 나왔다`,
    body: (c) =>
      `${josa(c.opp, '을/를')} 상대로 지고 있던 ${c.club}의 안방 경기가 ${tight(c.score)} 무승부가 됐습니다. ${c.lateLevel!.name}의 골 뒤로 더 바뀐 것은 없습니다.`,
  },

  /* their equaliser at 85 or later */
  {
    id: 'nw-late_levelled-1',
    on: 'late_levelled',
    fits: (c) => inTable(c) && leadBefore(c, c.lateLevelled!.minute) === 1,
    headline: (c) => `${at(c.lateLevelled!.minute)}까지 이기고 있었다, ${c.opp}전 ${tight(c.score)}`,
    body: (c) =>
      `${josa(c.club, '이/가')} 몇 분만 더 지키면 되는 경기였습니다. 동점골 하나에 승점 3점이 1점으로 줄었습니다.`,
  },
  {
    id: 'nw-late_levelled-2',
    on: 'late_levelled',
    fits: (c) => c.lateLevelled!.name !== undefined && leadBefore(c, c.lateLevelled!.minute) === 1,
    headline: (c) => `${c.opp} ${c.lateLevelled!.name}, ${at(c.lateLevelled!.minute)}에 따라붙었다`,
    body: (c) =>
      `${josa(scoreBefore(c, c.lateLevelled!.minute), '이/가')} ${josa(tight(c.score), '으로/로')} 바뀌는 데는 골 하나면 충분했습니다. ${c.club} 벤치가 기다리던 휘슬은 그 뒤에야 울렸습니다.`,
  },
  {
    id: 'nw-late_levelled-3',
    on: 'late_levelled',
    fits: (c) => flow(c) === 'UT' && named(c.goals[0]),
    headline: (c) => `${at(c.goals[0].minute)} 선제골, ${at(c.lateLevelled!.minute)} 동점골… ${c.opp}전 1-1`,
    body: (c) =>
      `${c.goals[0].name}의 골로 잡은 리드가 마지막 몇 분을 넘기지 못했습니다. ${josa(c.opp, '이/가')} 따라붙은 뒤로 ${c.club}의 추가 골은 없었습니다.`,
  },
  {
    id: 'nw-late_levelled-4',
    on: 'late_levelled',
    fits: inLeague,
    headline: (c) => `이겼다면 ${c.points! + 2}점, 지금은 ${c.points}점`,
    body: (c) =>
      `막판 실점이 ${c.club}의 승점표를 바꿨습니다. ${josa(c.opp, '과/와')} ${josa(tight(c.score), '으로/로')} 비긴 뒤의 리그 순위는 ${c.rank}위입니다.`,
  },
  {
    id: 'nw-late_levelled-5',
    on: 'late_levelled',
    fits: (c) => c.us >= 2 && inTable(c) && noOwnGoal(everyGoal(c)),
    headline: (c) => `${count(c.us)} 골로도 못 잠갔다, ${at(c.lateLevelled!.minute)} 실점에 ${c.opp}전 ${tight(c.score)}`,
    body: (c) =>
      `${c.club}의 골은 ${times(c.goals)}에 나왔습니다. ${josa(c.opp, '은/는')} ${times(c.oppGoals)}에 넣었고, 마지막에 넣은 쪽이 승점 하나를 건졌습니다.`,
  },
  {
    id: 'nw-late_levelled-6',
    on: 'late_levelled',
    fits: (c) => inTable(c) && lastOf(c.oppGoals).penalty === true,
    headline: (c) => `${at(c.lateLevelled!.minute)} 페널티킥, 승점 3점이 1점으로`,
    body: (c) =>
      `종료를 앞두고 ${josa(c.opp, '이/가')} 페널티킥을 얻었습니다. 그 골로 ${c.club}의 리드가 사라졌고 스코어는 ${tight(c.score)}에서 멈췄습니다.`,
  },
  {
    id: 'nw-late_levelled-7',
    on: 'late_levelled',
    fits: (c) => inTable(c) && c.venue === 'home' && c.lateLevelled!.name !== undefined,
    headline: (c) => `안방에서 놓친 두 점, ${c.opp} ${at(c.lateLevelled!.minute)} 동점골`,
    body: (c) =>
      `이기고 있던 홈 경기가 몇 분을 남기고 비긴 경기로 바뀌었습니다. ${josa(c.club, '은/는')} ${tight(c.score)} 무승부로 ${c.points}점이 됐습니다.`,
  },
  {
    id: 'nw-late_levelled-8',
    on: 'late_levelled',
    fits: (c) => inTable(c) && c.venue === 'away' && leadBefore(c, c.lateLevelled!.minute) === 1 && c.lateLevelled!.name !== undefined,
    headline: (c) => `${c.opp} 원정 승점, 셋에서 하나로 줄었다`,
    body: (c) =>
      `${at(c.lateLevelled!.minute)}에 홈 팀의 동점골이 나와 ${josa(tight(c.score), '이/가')} 됐습니다. 원정 응원석의 ${c.club} 팬들은 이긴 줄 알고 짐을 챙기던 때였습니다.`,
  },

  /* we led and lost */
  {
    id: 'nw-thrown-1',
    on: 'thrown',
    headline: (c) => `앞서던 경기를 내줬다, ${c.opp}전 ${tight(c.score)}`,
    body: (c) =>
      `${josa(c.club, '이/가')} 한때 ${count(c.ledBy)} 골 앞서 있던 경기입니다. 골을 다 세고 나니 ${josa(c.opp, '이/가')} ${count(c.them - c.us)} 골 더 많았습니다.`,
  },
  {
    id: 'nw-thrown-2',
    on: 'thrown',
    fits: (c) => flow(c).startsWith('U') && named(c.goals[0]) && noOwnGoal(c.oppGoals),
    headline: (c) => `선제골은 ${c.goals[0].name}, 이긴 팀은 ${c.opp}… ${tight(c.score)}`,
    body: (c) =>
      `먼저 골을 넣은 쪽은 ${c.club}입니다. ${josa(c.opp, '은/는')} ${times(c.oppGoals)}에 골을 넣어 경기를 뒤집었습니다.`,
  },
  {
    id: 'nw-thrown-3',
    on: 'thrown',
    fits: (c) => flow(c).startsWith('UT') && leadsOf(c) === 1 && noOwnGoal(c.oppGoals),
    headline: (c) => `${c.club}의 리드는 ${at(c.goals[0].minute)}부터 ${at(c.oppGoals[0].minute)}까지`,
    body: (c) =>
      `앞선 시간은 그게 전부였습니다. 동점을 만든 ${josa(c.opp, '은/는')} 골을 더 넣었고 경기는 ${josa(tight(c.score), '으로/로')} 끝났습니다.`,
  },
  {
    id: 'nw-thrown-4',
    on: 'thrown',
    fits: (c) => /^UT+U$/.test(flow(c)) && noOwnGoal(everyGoal(c)),
    headline: (c) => `첫 득점도 마지막 득점도 ${c.club}, 결과는 ${tight(c.score)} 패`,
    body: (c) =>
      `${c.opp}의 ${c.them}골은 모두 그 사이에 나왔습니다. ${at(lastOf(c.goals).minute)}에 한 골을 만회했지만 이미 벌어진 간격을 다 메우지는 못했습니다.`,
  },
  {
    id: 'nw-thrown-5',
    on: 'thrown',
    fits: (c) => flow(c).startsWith('T') && named(leadGoal(c)),
    headline: (c) => `한 번 뒤집고 다시 뒤집힌 ${c.opp}전, ${tight(c.score)}`,
    body: (c) =>
      `먼저 골을 내준 ${josa(c.club, '은/는')} ${at(leadGoal(c)!.minute)}에 나온 ${leadGoal(c)!.name}의 골로 앞서 나갔습니다. 그 리드를 끝까지 들고 가지 못했습니다.`,
  },
  {
    id: 'nw-thrown-6',
    on: 'thrown',
    fits: (c) => burst(c) !== undefined && leadBefore(c, burst(c)![0]) >= 0 && leadBefore(c, burst(c)![1] + 1) < 0,
    headline: (c) => `${josa(at(burst(c)![0]), '과/와')} ${at(burst(c)![1])}, 두 골에 넘어간 ${c.opp}전`,
    body: (c) => {
      const [from, to] = burst(c)!;
      return `${at(from)} 직전까지 ${josa(c.club, '은/는')} ${leadBefore(c, from) > 0 ? '이기고' : '비기고'} 있었습니다. 그로부터 ${to - from}분 사이에 두 골을 잇달아 내주고 ${josa(tight(c.score), '으로/로')} 졌습니다.`;
    },
  },
  {
    id: 'nw-thrown-7',
    on: 'thrown',
    fits: inTable,
    headline: (c) => `이기고 있던 경기에서 승점 0, ${c.club} ${c.rank}위`,
    body: (c) =>
      `${c.opp}전에서 잡았던 리드는 승점으로 바뀌지 않았습니다. 경기는 ${josa(tight(c.score), '으로/로')} 끝났고 승점은 ${c.points}점 그대로입니다.`,
  },
  {
    id: 'nw-thrown-8',
    on: 'thrown',
    fits: (c) => leadsOf(c) >= 2 && noOwnGoal(c.oppGoals),
    headline: (c) => `${count(leadsOf(c))} 번 앞서고 ${count(leadsOf(c))} 번 따라잡혔다, ${c.opp}전 ${tight(c.score)}`,
    body: (c) =>
      `${josa(c.club, '이/가')} 리드를 잡을 때마다 ${c.opp}의 골이 뒤따랐습니다. ${at(lastOf(everyGoal(c)).minute)}에 나온 마지막 골까지 세면 ${c.us + c.them}골이 오간 경기입니다.`,
  },

  /* one of ours sent off (any result) */
  {
    id: 'nw-red_us-1',
    on: 'red_us',
    fits: (c) => aloneRed(c) && c.redUs[0].minute <= 84,
    headline: (c) => `${c.redUs[0].name} ${at(c.redUs[0].minute)} 퇴장, 열 명으로 끝낸 ${c.opp}전`,
    body: (c) =>
      `남은 시간은 한 명이 모자란 채로 흘렀습니다. ${c.club}의 ${c.opp}전은 ${outcome(c)}로 끝났습니다.`,
  },
  {
    id: 'nw-red_us-2',
    on: 'red_us',
    fits: (c) => aloneRed(c) && quietAt(c, c.redUs[0].minute) && scoreBefore(c, c.redUs[0].minute) !== tight(c.score),
    headline: (c) => `열한 명일 때 ${scoreBefore(c, c.redUs[0].minute)}, 열 명이 되고 ${tight(c.score)}`,
    body: (c) =>
      `${c.club}의 ${josa(c.redUs[0].name, '이/가')} ${at(c.redUs[0].minute)}에 경기장을 떠났습니다. 스코어는 그 뒤에 달라졌고 ${c.opp}전은 ${outcome(c)}로 끝났습니다.`,
  },
  {
    id: 'nw-red_us-3',
    on: 'red_us',
    fits: (c) => aloneRed(c) && c.redUs[0].minute <= 84 && quietAt(c, c.redUs[0].minute) && after(c.oppGoals, c.redUs[0].minute).length === 0,
    headline: (c) => `한 명이 빠진 뒤 내준 골은 없다, ${c.opp}전 ${tight(c.score)}`,
    body: (c) =>
      `${c.redUs[0].name}의 퇴장은 ${at(c.redUs[0].minute)}에 나왔습니다. 남은 열 명은 휘슬이 울릴 때까지 추가 실점을 하지 않았고 경기는 ${outcome(c)}로 끝났습니다.`,
  },
  {
    id: 'nw-red_us-4',
    on: 'red_us',
    fits: (c) => c.result === 'W' && aloneRed(c) && quietAt(c, c.redUs[0].minute) && leadBefore(c, c.redUs[0].minute) > 0 && leadsAfter(c, c.redUs[0].minute).every((lead) => lead > 0),
    headline: (c) => `${josa(scoreBefore(c, c.redUs[0].minute), '으로/로')} 앞선 채 한 명을 잃었다`,
    body: (c) =>
      `빨간 카드를 받은 선수는 ${c.redUs[0].name}, 시각은 ${at(c.redUs[0].minute)}입니다. ${josa(c.club, '은/는')} 수가 줄고도 리드를 넘겨주지 않아 ${josa(c.opp, '을/를')} ${josa(tight(c.score), '으로/로')} 이겼습니다.`,
  },
  {
    id: 'nw-red_us-5',
    on: 'red_us',
    fits: (c) => c.result === 'W' && aloneRed(c) && after(c.goals, c.redUs[0].minute).length > 0 && noOwnGoal(after(c.goals, c.redUs[0].minute)),
    headline: (c) => `수가 줄어든 쪽이 골을 넣었다, ${c.club} ${tight(c.score)} 승`,
    body: (c) =>
      `${josa(c.redUs[0].name, '이/가')} ${at(c.redUs[0].minute)}에 퇴장당한 뒤에도 ${c.opp} 골망이 흔들렸습니다. 열 명이 골을 넣은 시각은 ${times(after(c.goals, c.redUs[0].minute))}입니다.`,
  },
  {
    id: 'nw-red_us-6',
    on: 'red_us',
    fits: (c) => regular(c) && isCloseNight(c) && c.redUs[0].minute >= 85 && after(everyGoal(c), c.redUs[0].minute - 1).length === 0,
    headline: (c) => `${at(c.redUs[0].minute)}에 나온 빨간 카드, ${c.club} ${c.redUs[0].name} 퇴장`,
    body: (c) =>
      `경기가 거의 끝나 가던 때였습니다. 카드가 나온 뒤 스코어는 바뀌지 않았고 ${c.opp}전은 ${josa(tight(c.score), '으로/로')} 마무리됐습니다.`,
  },
  {
    id: 'nw-red_us-7',
    on: 'red_us',
    fits: (c) => c.result === 'D' && inTable(c) && aloneRed(c),
    headline: (c) => `퇴장 하나, 승점 하나… ${c.opp}전 ${tight(c.score)}`,
    body: (c) =>
      `${josa(c.redUs[0].name, '이/가')} ${at(c.redUs[0].minute)}에 퇴장당했지만 ${josa(c.club, '은/는')} 지지 않았습니다. 남은 열 명이 승점 1점을 챙겼습니다.`,
  },
  {
    id: 'nw-red_us-8',
    on: 'red_us',
    fits: (c) => c.result === 'L' && aloneRed(c) && c.redUs[0].minute < 90 && quietAt(c, c.redUs[0].minute) && leadBefore(c, c.redUs[0].minute) < 0 && leadBefore(c, c.redUs[0].minute) >= -2 && leadsAfter(c, c.redUs[0].minute).every((lead) => lead < 0),
    headline: (c) => `지고 있는데 한 명까지 빠졌다, ${c.club} ${tight(c.score)} 패`,
    body: (c) =>
      `${josa(scoreBefore(c, c.redUs[0].minute), '으로/로')} 뒤진 ${at(c.redUs[0].minute)}, ${josa(c.redUs[0].name, '이/가')} 퇴장당했습니다. 쫓아가야 할 팀이 열 명이 됐고 ${josa(c.opp, '을/를')} 따라잡지 못했습니다.`,
  },

  /* one of theirs sent off, none of ours (any result) */
  {
    id: 'nw-red_them-1',
    on: 'red_them',
    fits: (c) => c.result !== 'W' && c.redThem.length === 1 && c.redThem[0].minute <= 84 && after(everyGoal(c), c.redThem[0].minute - 1).length === 0,
    headline: (c) => `한 명 많은 시간에도 골은 없었다, ${c.club} ${tight(c.score)}`,
    body: (c) =>
      `${at(c.redThem[0].minute)}부터 ${josa(c.opp, '은/는')} 열 명이었습니다. ${josa(c.club, '은/는')} 그 뒤로 한 골도 보태지 못하고 경기를 마쳤습니다.`,
  },
  {
    id: 'nw-red_them-2',
    on: 'red_them',
    fits: (c) => c.result === 'L' && c.redThem.length === 1 && c.redThem[0].minute <= 86,
    headline: (c) => `열 명이 된 ${c.opp}에 졌다, ${tight(c.score)}`,
    body: (c) =>
      `${josa(c.redThem[0].name, '이/가')} ${at(c.redThem[0].minute)}에 퇴장당했지만 이긴 쪽은 ${c.opp}입니다. ${josa(c.club, '이/가')} 이날 골문 안으로 보낸 슈팅은 ${c.onTarget === 0 ? '하나도 없었습니다' : `${c.onTarget}개였습니다`}.`,
  },
  {
    id: 'nw-red_them-3',
    on: 'red_them',
    fits: (c) => c.result === 'W' && c.redThem.length === 1 && after(c.goals, c.redThem[0].minute).length > 0 && noOwnGoal(after(c.goals, c.redThem[0].minute)),
    headline: (c) => `상대가 열 명이 되고 골이 나왔다, ${c.club} ${tight(c.score)}`,
    body: (c) =>
      `${josa(c.opp, '이/가')} ${josa(c.redThem[0].name, '을/를')} 잃은 시각은 ${at(c.redThem[0].minute)}입니다. ${josa(c.club, '은/는')} 그 뒤 ${times(after(c.goals, c.redThem[0].minute))}에 골을 넣었습니다.`,
  },
  {
    id: 'nw-red_them-4',
    on: 'red_them',
    fits: (c) => c.redThem.length === 1 && c.redThem[0].minute < 90 && quietAt(c, c.redThem[0].minute),
    headline: (c) => `${c.opp} ${c.redThem[0].name} 퇴장, 당시 스코어 ${scoreBefore(c, c.redThem[0].minute)}`,
    body: (c) =>
      `빨간 카드가 나온 시각은 ${at(c.redThem[0].minute)}입니다. 상대가 열 명이 된 경기는 ${outcome(c)}로 끝났고 점유율은 ${c.club} 쪽이 ${c.ball}%였습니다.`,
  },
  {
    id: 'nw-red_them-5',
    on: 'red_them',
    fits: (c) => c.result === 'W' && c.redThem.length === 1 && quietAt(c, c.redThem[0].minute) && leadBefore(c, c.redThem[0].minute) > 0,
    headline: (c) => `쫓아오던 팀이 한 명 줄었다, ${c.opp}전 ${tight(c.score)}`,
    body: (c) =>
      `${josa(scoreBefore(c, c.redThem[0].minute), '으로/로')} 앞서 있던 ${c.club}에 ${at(c.redThem[0].minute)} 퇴장은 반가운 카드였습니다. ${josa(c.redThem[0].name, '이/가')} 빠진 자리는 끝까지 비어 있었습니다.`,
  },
  {
    id: 'nw-red_them-6',
    on: 'red_them',
    fits: (c) => c.result === 'D' && c.redThem.length === 1 && flow(c).endsWith('U') && after(c.goals, c.redThem[0].minute).length > 0,
    headline: (c) => `열 명을 상대로 따라붙었다, ${c.club} ${tight(c.score)} ${c.opp}`,
    body: (c) =>
      `${c.opp}의 ${josa(c.redThem[0].name, '이/가')} ${at(c.redThem[0].minute)}에 퇴장당했고 ${c.club}의 동점골은 ${at(lastOf(c.goals).minute)}에 나왔습니다. 남은 시간에 한 골을 더 넣지는 못했습니다.`,
  },
  {
    id: 'nw-red_them-7',
    on: 'red_them',
    fits: (c) => c.redThem.length === 1 && after(c.oppGoals, c.redThem[0].minute).length > 0 && allNamed(c.oppGoals),
    headline: (c) => `수가 적은 ${c.opp}에서 골이 나왔다, ${tight(c.score)}`,
    body: (c) =>
      `퇴장은 ${at(c.redThem[0].minute)}, 골은 그 뒤 ${times(after(c.oppGoals, c.redThem[0].minute))}입니다. ${josa(c.club, '은/는')} 한 명이 많은 쪽이었는데도 골문을 열어 줬고 경기는 ${outcome(c)}로 끝났습니다.`,
  },
  {
    id: 'nw-red_them-8',
    on: 'red_them',
    fits: (c) => regular(c) && isCloseNight(c) && c.redThem[0].minute >= 85 && after(everyGoal(c), c.redThem[0].minute - 1).length === 0,
    headline: (c) => `${at(c.redThem[0].minute)} ${c.redThem[0].name} 퇴장, 스코어는 ${tight(c.score)} 그대로`,
    body: (c) =>
      `이미 경기가 끝나 가던 때 ${josa(c.opp, '이/가')} 한 명을 잃었습니다. ${josa(c.club, '이/가')} 수적 우위를 써 볼 시간은 몇 분뿐이었습니다.`,
  },

  /* our keeper made five saves or more in a draw */
  {
    id: 'nw-keeper-1',
    on: 'keeper',
    fits: (c) => c.result === 'D' && c.them === 0,
    headline: (c) => `${c.keeper!.name} 선방 ${c.keeper!.saves}개, 골문은 닫힌 채 끝났다`,
    body: (c) =>
      `${josa(c.opp, '이/가')} 골문 안으로 보낸 공은 하나도 들어가지 않았습니다. ${c.club}도 넣지 못해 경기는 0-0으로 끝났습니다.`,
  },
  {
    id: 'nw-keeper-2',
    on: 'keeper',
    fits: (c) => c.result === 'D' && c.them >= 1,
    headline: (c) => `${c.keeper!.saves}개를 막고 비겼다, ${c.keeper!.name}의 ${c.opp}전`,
    body: (c) =>
      `골문 앞이 바쁜 경기였습니다. ${c.club} 골키퍼가 막은 공 가운데 하나만 들어갔어도 스코어는 ${tight(c.score)}에서 멈추지 않았습니다.`,
  },
  {
    id: 'nw-keeper-3',
    on: 'keeper',
    fits: (c) => c.result === 'D' && inTable(c) && c.keeper!.saves > c.onTarget,
    headline: (c) => `유효슈팅보다 선방이 많았다, ${c.opp}전 ${tight(c.score)}`,
    body: (c) =>
      `${c.club}의 유효슈팅은 ${c.onTarget === 0 ? '하나도 없었고' : `${c.onTarget}개였고`} ${c.keeper!.name}의 선방은 ${c.keeper!.saves}개였습니다. 이날 얻은 승점 1점은 뒤쪽에서 나온 셈입니다.`,
  },
  {
    id: 'nw-keeper-4',
    on: 'keeper',
    fits: (c) => c.result === 'D' && inTable(c) && c.keeper!.rating >= 7,
    headline: (c) => `골키퍼 평점 ${c.keeper!.rating.toFixed(1)}, 장갑으로 얻은 1점`,
    body: (c) =>
      `${josa(c.keeper!.name, '은/는')} ${c.opp}의 유효슈팅 ${c.oppOnTarget}개와 맞섰습니다. 막은 것은 ${c.keeper!.saves}개, ${c.club}의 결과는 ${tight(c.score)} 무승부입니다.`,
  },

  /* beaten by a clearly weaker side */
  {
    id: 'nw-upset_against-1',
    on: 'upset_against',
    fits: (c) => inLeague(c) && c.round >= 6 && c.oppRank !== undefined && c.oppRank - c.rank! >= 5,
    headline: (c) => `${c.rank}위 ${c.club}, ${c.oppRank}위 ${c.opp}에 졌다`,
    body: (c) =>
      `두 팀은 순위표에서 ${c.oppRank! - c.rank!}계단 떨어져 있습니다. 위에 있는 ${josa(c.club, '이/가')} ${c.stage}에서 아래 팀에 ${josa(tight(c.score), '으로/로')} 졌습니다.`,
  },
  {
    id: 'nw-upset_against-2',
    on: 'upset_against',
    fits: (c) => inLeague(c) && c.rank === 1 && c.climbed === 0 && (c.leadBy ?? 0) >= 1 && c.oppRank !== undefined,
    headline: (c) => `선두 ${josa(c.club, '이/가')} 넘어졌다, 상대는 ${c.oppRank}위 ${c.opp}`,
    body: (c) =>
      `${josa(tight(c.score), '으로/로')} 지고도 맨 윗자리는 지켰지만 승점 3점을 놓쳤습니다. 2위와의 간격은 ${c.leadBy}점입니다.`,
  },
  {
    id: 'nw-upset_against-3',
    on: 'upset_against',
    fits: (c) => c.ball >= 55,
    headline: (c) => `공은 ${c.ball}% ${c.club}, 골은 ${c.opp}`,
    body: (c) =>
      `전력에서 앞선 팀이 공을 더 오래 쥐고도 ${josa(tight(c.score), '으로/로')} 졌습니다. ${onTargetLine(c)}.`,
  },
  {
    id: 'nw-upset_against-4',
    on: 'upset_against',
    fits: (c) => c.shots >= c.oppShots + 2 && noOwnGoal(c.goals),
    headline: (c) => `슈팅은 ${c.shots} 대 ${c.oppShots}, 이긴 쪽은 ${c.opp}`,
    body: (c) =>
      `기록지만 받아 본 사람이라면 승패를 거꾸로 적었을 경기입니다. ${c.club}의 슈팅 ${c.shots}개에서 나온 골은 ${c.us === 0 ? '없었고' : `${c.us}골이었고`} 스코어는 ${tight(c.score)}입니다.`,
  },
  {
    id: 'nw-upset_against-5',
    on: 'upset_against',
    headline: (c) => `명단은 ${c.club} 쪽이 좋았다, 스코어는 ${tight(c.score)}`,
    body: (c) =>
      `두 팀의 전력을 나란히 놓으면 ${josa(c.club, '이/가')} 앞서는 대진이었습니다. 경기는 ${josa(c.opp, '이/가')} ${count(c.them - c.us)} 골 차로 가져갔습니다.`,
  },
  {
    id: 'nw-upset_against-6',
    on: 'upset_against',
    fits: (c) => c.them === 1 && named(c.oppGoals[0]),
    headline: (c) => `${c.opp}에는 한 골이면 됐다, ${c.club} 0-1`,
    body: (c) =>
      `${at(c.oppGoals[0].minute)}에 ${josa(c.oppGoals[0].name, '이/가')} 넣은 골이 이변의 전부입니다. 이길 것으로 보였던 쪽은 끝까지 득점하지 못했습니다.`,
  },
  {
    id: 'nw-upset_against-7',
    on: 'upset_against',
    fits: (c) => inTable(c) && c.venue === 'home',
    headline: (c) => `안방에서 나온 이변, ${c.opp}에 ${tight(c.score)}`,
    body: (c) =>
      `홈 팬들이 승점 3점을 세어 두고 왔을 법한 경기였습니다. 전력에서 앞선다던 ${josa(c.club, '이/가')} 안방에서 지면서 승점은 ${c.points}점에 머물렀습니다.`,
  },
  {
    id: 'nw-upset_against-8',
    on: 'upset_against',
    fits: (c) => inTable(c) && c.venue === 'away',
    headline: (c) => `${c.opp} 원정에서 이변의 상대가 된 ${c.club}`,
    body: (c) =>
      `한 수 위로 꼽히던 팀이 ${josa(tight(c.score), '으로/로')} 지고 돌아왔습니다. ${c.stage}에서 얻은 승점은 없고 순위는 ${c.rank}위입니다.`,
  },
  {
    id: 'nw-upset_against-9',
    on: 'upset_against',
    fits: (c) => inLeague(c) && c.before?.result === 'W',
    headline: (c) => `${c.before!.stage}에 이겼던 ${c.opp}에 이번엔 졌다`,
    body: (c) =>
      `리그 첫 경기는 ${tight(c.before!.score)}, 두 번째 경기는 ${tight(c.score)}입니다. ${josa(c.club, '은/는')} ${c.before!.when} ${josa(c.opp, '과/와')}의 리그 맞대결을 1승 1패로 마쳤습니다.`,
  },

  /* three league defeats in a row or more */
  {
    id: 'nw-loss_run-1',
    on: 'loss_run',
    fits: (c) => c.round > c.lossRun,
    headline: (c) => `리그 ${c.lossRun}경기 연속 빈손, ${c.club} ${c.opp}전 ${tight(c.score)}`,
    body: (c) =>
      `${josa(c.club, '이/가')} 리그에서 마지막으로 승점을 얻은 뒤로 ${c.lossRun}경기가 지났습니다. 순위표의 숫자는 그대로 ${c.points}점입니다.`,
  },
  {
    id: 'nw-loss_run-2',
    on: 'loss_run',
    fits: (c) => c.left > 0,
    headline: (c) => `${c.club} 리그 ${c.lossRun}연패, 지금 ${c.rank}위`,
    body: (c) =>
      `${c.opp}에도 ${josa(tight(c.score), '으로/로')} 져 패배가 하나 더 붙었습니다. 남은 리그 경기는 ${c.left}경기입니다.`,
  },
  {
    id: 'nw-loss_run-3',
    on: 'loss_run',
    fits: (c) => c.dropGap !== undefined && c.round >= 5 && c.left > 0 && (inDrop(c) || c.dropGap <= Math.min(6, c.left * 3)),
    headline: (c) => (!inDrop(c) ? `${dropWord(c)}, ${c.club} 리그 ${c.lossRun}연패` : `강등권 ${c.club}, 리그 ${c.lossRun}연패`),
    body: (c) =>
      `${c.opp}에도 ${josa(tight(c.score), '으로/로')} 졌습니다. 리그에서 ${c.lossRun}경기를 내리 지는 동안 승점은 ${c.points}점에 멈춰 있었고 순위는 ${c.size}개 팀 가운데 ${c.rank}위입니다.`,
  },
  {
    id: 'nw-loss_run-4',
    on: 'loss_run',
    fits: (c) => c.nextUp?.rank !== undefined,
    headline: (c) => `리그에서 ${c.lossRun}번 내리 진 ${c.club}, 다음은 ${c.nextUp!.opp}`,
    body: (c) =>
      `${c.opp}전도 ${tight(c.score)} 패배로 끝났습니다. 연패를 끊을 다음 기회는 ${c.nextUp!.rank}위 ${nextGame(c)}입니다.`,
  },
  {
    id: 'nw-loss_run-5',
    on: 'loss_run',
    headline: (c) => `벤치도 답을 못 찾았다, ${c.club} 리그 ${c.lossRun}연패`,
    body: (c) =>
      `${c.opp}전에서도 ${josa(tight(c.score), '으로/로')} 졌습니다. 승점은 ${c.points}점에 멈춰 있고 순위는 ${c.rank}위입니다.`,
  },

  /* no win in four league matches or more */
  {
    id: 'nw-winless-1',
    on: 'winless',
    fits: (c) => c.round > c.winlessRun,
    headline: (c) => `${c.club} 리그 ${c.winlessRun}경기째 승리 없음, ${c.opp}전 ${tight(c.score)}`,
    body: (c) =>
      `${josa(c.opp, '을/를')} 상대로도 이기지 못해 기다리는 시간이 더 길어졌습니다. 승점은 ${c.points}점, 순위는 ${c.rank}위입니다.`,
  },
  {
    id: 'nw-winless-2',
    on: 'winless',
    fits: (c) => c.round === c.winlessRun,
    headline: (c) => `개막하고 리그 ${c.round}경기, ${c.club}의 첫 승은 아직`,
    body: (c) =>
      `${c.opp}전도 ${josa(tight(c.score), '으로/로')} 끝나 이번 시즌 리그에서 이긴 경기가 아직 없습니다. 지금까지 모은 승점은 ${c.points}점입니다.`,
  },
  {
    id: 'nw-winless-3',
    on: 'winless',
    fits: (c) => c.result === 'D' && c.round > c.winlessRun,
    headline: (c) => `지지는 않았다, 그래도 리그 ${c.winlessRun}경기째 못 이긴 ${c.club}`,
    body: (c) =>
      `${josa(c.opp, '과/와')} ${josa(tight(c.score), '으로/로')} 비겨 승점 1점을 더했습니다. 리그에서 마지막으로 이긴 것은 ${c.round - c.winlessRun}라운드입니다.`,
  },
  {
    id: 'nw-winless-4',
    on: 'winless',
    fits: (c) => c.result === 'L',
    headline: (c) => `${c.opp}에도 졌다, ${c.club} 리그 ${c.winlessRun}경기 무승`,
    body: (c) =>
      `${tight(c.score)} 패배로 이기지 못한 경기가 하나 더 늘었습니다. ${josa(c.club, '은/는')} ${c.points}점으로 ${c.rank}위입니다.`,
  },
  {
    id: 'nw-winless-5',
    on: 'winless',
    fits: (c) => c.nextUp !== undefined,
    headline: (c) => `리그 ${c.winlessRun}경기 무승, 다음 기회는 ${c.nextUp!.opp}전`,
    body: (c) =>
      `${josa(c.club, '은/는')} ${c.opp}전도 ${josa(tight(c.score), '으로/로')} 끝내 승점 3점을 얻지 못했습니다. 다음 라운드는 ${nextGame(c)}입니다.`,
  },
  {
    id: 'nw-winless-6',
    on: 'winless',
    fits: (c) => c.dropGap !== undefined && c.round >= 5 && c.left > 0 && (inDrop(c) || c.dropGap <= Math.min(6, c.left * 3)),
    headline: (c) => (!inDrop(c) ? `리그에서 이기지 못한 ${c.winlessRun}경기, ${dropWord(c)}` : `리그에서 이기지 못한 ${c.winlessRun}경기, ${c.club} 강등권`),
    body: (c) =>
      `${c.opp}전도 ${josa(tight(c.score), '으로/로')} 끝났습니다. ${josa(c.club, '은/는')} 승점 ${c.points}점으로 ${c.rank}위이고, 남은 경기는 ${c.left}경기입니다.`,
  },
  /* a draw away from the top */
  {
    id: 'nw-goalless-15',
    on: 'goalless',
    fits: (c) => inLeague(c) && c.round >= 4 && c.title === 'open' && c.rank! >= 2 && c.topGap !== undefined && c.topGap <= 1,
    headline: (c) => `한 골이면 선두였다, ${c.opp}전 0-0`,
    body: (c) =>
      `이겼다면 순위표 맨 위로 올라갔을 경기입니다. ${josa(c.club, '은/는')} ${c.topGap === 0 ? '선두와 승점이 같은' : '선두에 1점 뒤진'} ${c.rank}위입니다.`,
  },
  {
    id: 'nw-goalless-16',
    on: 'goalless',
    fits: (c) => inLeague(c) && c.round >= 4 && c.title === 'open' && c.rank! >= 2 && c.topGap === 2,
    headline: (c) => `선두와 2점 차, 골이 아쉬운 ${c.club}`,
    body: (c) =>
      `${josa(c.opp, '을/를')} 이겼다면 선두를 승점에서 따라잡았을 경기입니다. 0-0으로 비겨 승점은 ${c.points}점, 순위는 ${c.rank}위입니다.`,
  },

  /* more defeats */
  {
    id: 'nw-loss-12',
    on: 'loss',
    fits: (c) => c.halfLead === 0 && regular(c),
    headline: (c) => `하프타임까지는 ${halfScore(c)}, 후반에 놓친 ${c.opp}전`,
    body: (c) =>
      `${josa(c.club, '은/는')} 쉬고 나온 뒤 ${times(after(c.oppGoals, 45))}에 골을 내줬습니다. 경기는 ${josa(tight(c.score), '으로/로')} 끝났습니다.`,
  },
  {
    id: 'nw-loss-13',
    on: 'loss',
    fits: (c) => c.us === 0 && c.them === 2 && c.oppGoals[0].minute !== c.oppGoals[1].minute,
    headline: (c) => `두 골 내주고 침묵, ${c.club} 0-2 ${c.opp}`,
    body: (c) =>
      `${josa(at(c.oppGoals[0].minute), '과/와')} ${at(c.oppGoals[1].minute)}에 한 골씩 내줬습니다. ${c.club}의 슈팅 ${c.shots}개 가운데 골문 안으로 간 것은 ${c.onTarget === 0 ? '없었습니다' : `${c.onTarget}개였습니다`}.`,
  },
  {
    id: 'nw-loss-14',
    on: 'loss',
    fits: (c) =>
      c.oppGoals[0].minute <= 20 && c.them >= 2 && c.ledBy === 0 && flow(c).startsWith('T') && leadsAfter(c, c.oppGoals[0].minute).every((lead) => lead < 0),
    headline: (c) => `${at(c.oppGoals[0].minute)} 실점 뒤로 쫓기만 한 ${c.opp}전, ${tight(c.score)}`,
    body: (c) =>
      `이른 시간에 먼저 실점한 ${josa(c.club, '은/는')} 한 번도 동점을 만들지 못했습니다. 실점은 ${times(c.oppGoals)}에 나왔습니다.`,
  },
  {
    id: 'nw-loss-15',
    on: 'loss',
    fits: (c) => c.them <= 5 && allNamed(c.oppGoals) && new Set(c.oppGoals.map((g) => g.name)).size >= 3,
    headline: (c) => `막을 선수가 한둘이 아니었다, ${c.opp}전 ${tight(c.score)}`,
    body: (c) =>
      `${josa(names(c.oppGoals), '이/가')} ${c.club} 골문을 열었습니다. ${c.opp}에서만 ${count(new Set(c.oppGoals.map((g) => g.name)).size)} 명이 골을 넣은 경기입니다.`,
  },
  {
    id: 'nw-loss-16',
    on: 'loss',
    fits: (c) => inTable(c) && c.venue === 'away',
    headline: (c) => `${c.opp} 원정 ${tight(c.score)} 패, ${c.club} ${c.points}점 그대로`,
    body: (c) =>
      `${c.club}의 이날 유효슈팅은 ${c.onTarget === 0 ? '하나도 없었습니다' : `${c.onTarget}개였습니다`}. 경기를 마친 순위는 ${c.size}개 팀 가운데 ${c.rank}위입니다.`,
  },
  {
    id: 'nw-close_loss-21',
    on: 'close_loss',
    fits: (c) => c.us >= 2 && c.trailedBy >= 2 && flow(c).endsWith('U') && named(lastOf(c.goals)),
    headline: (c) => `${at(lastOf(c.goals).minute)} 만회골, 동점까지는 못 갔다`,
    body: (c) =>
      `${josa(c.club, '은/는')} 한때 ${count(c.trailedBy)} 골을 뒤졌습니다. ${lastOf(c.goals).name}의 골로 한 골 차까지 좁혔지만 ${c.opp}전은 ${josa(tight(c.score), '으로/로')} 끝났습니다.`,
  },
  {
    id: 'nw-close_loss-22',
    on: 'close_loss',
    fits: (c) => Math.abs(c.shots - c.oppShots) <= 2,
    headline: (c) => `슈팅 ${c.shots} 대 ${c.oppShots}, 골은 ${c.opp} 쪽이 하나 더`,
    body: (c) =>
      `두 팀이 때린 슈팅 수는 ${c.shots === c.oppShots ? '똑같았습니다' : '거의 같았습니다'}. ${josa(tight(c.score), '으로/로')} 진 ${c.club}의 유효슈팅은 ${c.onTarget === 0 ? '없었습니다' : `${c.onTarget}개였습니다`}.`,
  },
  {
    id: 'nw-heavy_loss-16',
    on: 'heavy_loss',
    fits: (c) => inLeague(c) && c.round >= 5 && inDrop(c) && c.dropGap! < 0 && -c.dropGap! <= c.left * 3,
    headline: (c) => `강등권에서 ${c.them - c.us}골 차 패배, ${c.club} ${tight(c.score)}`,
    body: (c) =>
      `${c.opp}전에서 승점은 늘지 않고 골득실만 나빠졌습니다. 강등권 밖 ${c.size - 3}위와의 승점 차는 ${-c.dropGap!}점입니다.`,
  },
  {
    id: 'nw-heavy_loss-17',
    on: 'heavy_loss',
    fits: (c) => c.us === 0 && c.shots >= 8 && allNamed(c.oppGoals),
    headline: (c) => `${c.shots}번 때려 무득점, ${c.club} ${tight(c.score)} ${c.opp}`,
    body: (c) =>
      `${josa(c.opp, '은/는')} 유효슈팅 ${c.oppOnTarget}개로 ${c.them}골을 넣었습니다. ${c.club}의 유효슈팅은 ${c.onTarget === 0 ? '하나도 없었습니다' : `${c.onTarget}개였고 모두 막혔습니다`}.`,
  },
  {
    id: 'nw-winless-7',
    on: 'winless',
    fits: (c) => c.round > c.winlessRun,
    headline: (c) => `${c.club}의 마지막 리그 승리는 ${c.round - c.winlessRun}라운드`,
    body: (c) =>
      `그 뒤로 리그 ${c.winlessRun}경기에서 이기지 못했습니다. ${c.opp}전도 ${josa(tight(c.score), '으로/로')} 끝나 승점은 ${c.points}점입니다.`,
  },
  {
    id: 'nw-winless-8',
    on: 'winless',
    fits: (c) => c.venue === 'home',
    headline: (c) => `안방에서도 못 이겼다, ${c.club} 리그 ${c.winlessRun}경기 무승`,
    body: (c) =>
      `홈 팬들 앞에서 치른 ${c.opp}전은 ${outcome(c)}였습니다. 승점은 ${c.points}점, 순위는 ${c.size}개 팀 가운데 ${c.rank}위입니다.`,
  },
  {
    id: 'nw-loss_run-6',
    on: 'loss_run',
    fits: (c) => c.round > c.lossRun,
    headline: (c) => `${c.club}의 마지막 승점은 ${c.round - c.lossRun}라운드`,
    body: (c) =>
      `그 뒤로 리그 ${c.lossRun}경기를 내리 졌습니다. 이번에는 ${c.opp}에 ${josa(tight(c.score), '으로/로')} 무릎을 꿇었습니다.`,
  },
  {
    id: 'nw-loss_run-7',
    on: 'loss_run',
    fits: (c) => c.round >= 5 && inDrop(c) && c.dropGap! < 0 && -c.dropGap! <= c.left * 3,
    headline: (c) => `리그 ${c.lossRun}연패 ${c.club}, 강등권 밖까지 ${-c.dropGap!}점`,
    body: (c) =>
      `${c.opp}에 ${josa(tight(c.score), '으로/로')} 져 순위는 ${c.rank}위입니다. 남은 ${c.left}경기 안에 ${c.size - 3}위를 따라잡아야 합니다.`,
  },
  {
    id: 'nw-loss-17',
    on: 'loss',
    fits: (c) => c.us === 1 && c.them === 3 && named(c.goals[0]),
    headline: (c) => `${c.goals[0].name}의 ${at(c.goals[0].minute)} 골 하나로는 모자랐다, ${tight(c.score)}`,
    body: (c) =>
      `${c.club}의 이날 득점은 그 한 골이 전부입니다. 내준 골은 ${count(c.them)} 골이고, 하프타임 점수는 ${was(halfScore(c))}습니다.`,
  },

  {
    id: 'nw-loss-18',
    on: 'loss',
    fits: (c) => c.venue === 'home' && c.them - c.us >= 2 && c.shots >= 1,
    headline: (c) => `안방에서 ${count(c.them - c.us)} 골 차 패배, ${c.club} ${tight(c.score)} ${c.opp}`,
    body: (c) =>
      `홈 팀 골문은 ${at(c.oppGoals[0].minute)}에 처음 열렸습니다. ${josa(c.club, '은/는')} 슈팅 ${c.shots}개를 때리고 ${c.us === 0 ? '한 골도 넣지 못했습니다' : `${count(c.us)} 골을 얻는 데 그쳤습니다`}.`,
  },

  {
    id: 'nw-loss-19',
    on: 'loss',
    fits: (c) => c.oppShots - c.shots >= 4 && c.oppOnTarget > c.onTarget,
    headline: (c) => `슈팅 ${c.oppShots - c.shots}개를 더 때린 ${c.opp}, ${c.club} ${tight(c.score)} 패`,
    body: (c) =>
      `슈팅은 ${c.shots} 대 ${c.oppShots}, 유효슈팅은 ${c.onTarget} 대 ${c.oppOnTarget}입니다. 골문을 노린 횟수부터 ${josa(c.club, '이/가')} 밀린 경기입니다.`,
  },

  {
    id: 'nw-loss-20',
    on: 'loss',
    fits: (c) => {
      const chase = c.goals[c.goals.length - 1];
      return c.them - c.us === 2 && named(chase) && flow(c).endsWith('TUT') && leadBefore(c, chase.minute) === -2;
    },
    headline: (c) => `${at(lastOf(c.goals).minute)}에 한 골 차, ${at(lastOf(c.oppGoals).minute)}에 다시 두 골 차`,
    body: (c) =>
      `${lastOf(c.goals).name}의 골로 ${c.us}-${c.them - 1}까지 따라갔습니다. 하지만 한 골을 더 내줘 경기는 ${josa(tight(c.score), '으로/로')} 끝났습니다.`,
  },

  {
    id: 'nw-loss-21',
    on: 'loss',
    fits: (c) => c.comp === 'cup' && c.shots >= 1,
    headline: (c) => `${c.stage}에서 멈춘 ${c.club}, ${c.opp}에 ${tight(c.score)}`,
    body: (c) =>
      `컵대회는 한 번 지면 끝이라 ${c.club}의 이번 대회도 여기까지입니다. ${regular(c) ? `유효슈팅은 ${c.onTarget} 대 ${c.oppOnTarget}입니다` : '연장까지 가서 갈린 승부였습니다'}.`,
  },

  {
    id: 'nw-score_draw-20',
    on: 'score_draw',
    fits: (c) => Math.abs(c.shots - c.oppShots) <= 2 && Math.abs(c.onTarget - c.oppOnTarget) <= 1 && Math.abs(c.ball - 50) <= 8,
    headline: (c) => `슈팅 ${c.shots} 대 ${c.oppShots}, ${count(c.us)} 골씩 주고받은 ${c.opp}전`,
    body: (c) =>
      `유효슈팅은 ${c.onTarget} 대 ${c.oppOnTarget}, 어느 한쪽으로 기울지 않은 경기가 ${josa(tight(c.score), '으로/로')} 끝났습니다. ${c.club}의 점유율은 ${c.ball}%였습니다.`,
  },

  /* ------------------------------------------------------------- a long run of the league season is over: beaten at last, or a first point after defeats */
  {
    id: 'nw-run_end-1',
    on: 'run_end',
    fits: (c) => c.result === 'L' && (c.ended?.unbeaten ?? 0) >= 8 && c.ended!.unbeaten! < c.round - 1,
    headline: (c) => `리그 ${c.ended!.unbeaten}경기 무패가 멈췄다, ${c.opp}전 ${tight(c.score)}`,
    body: (c) =>
      `${josa(c.club, '이/가')} 리그에서 진 것은 ${c.ended!.unbeaten! + 1}경기 만입니다. 무패로 쌓은 승점은 그대로 남았지만 지지 않은 경기는 다시 0부터 셉니다.`,
  },
  {
    id: 'nw-run_end-2',
    on: 'run_end',
    fits: (c) => inLeague(c) && c.result === 'L' && c.ended?.unbeaten === c.round - 1,
    headline: (c) => `${c.round}라운드에 리그 첫 패배, ${c.club} ${tight(c.score)} ${c.opp}`,
    body: (c) =>
      `개막하고 ${c.round - 1}경기를 지지 않던 팀이 리그에서 처음 졌습니다. 승점은 ${c.points}점에 멈췄고, 순위는 ${c.rank}위입니다.`,
  },
  {
    id: 'nw-run_end-3',
    on: 'run_end',
    fits: (c) => c.result === 'L' && (c.ended?.wins ?? 0) >= 5,
    headline: (c) => `리그 ${c.ended!.wins}연승은 여기까지, ${c.opp}에 ${tight(c.score)}`,
    body: (c) =>
      `앞선 리그 ${c.ended!.wins}경기에서 승점 ${c.ended!.wins! * 3}점을 빠짐없이 챙겼던 ${c.club}입니다. ${c.round}라운드에서는 한 점도 보태지 못했습니다.`,
  },
  {
    id: 'nw-run_end-4',
    on: 'run_end',
    fits: (c) => c.result === 'L',
    headline: (c) => `리그에서 지는 법을 잊은 줄 알았는데 ${c.opp}에 졌다`,
    body: (c) =>
      `${(c.ended!.wins ?? 0) >= 5 ? `리그 ${c.ended!.wins}연승 뒤에` : `리그 ${c.ended!.unbeaten}경기를 지지 않은 뒤에`} 나온 패배입니다. 스코어는 ${tight(c.score)}, ${onTargetLine(c)}.`,
  },
  {
    id: 'nw-run_end-5',
    on: 'run_end',
    fits: (c) => inLeague(c) && c.result === 'D',
    headline: (c) => `리그 ${c.ended!.losses}연패는 끝, ${c.opp}전 ${tight(c.score)} 무승부`,
    body: (c) =>
      `이기지는 못했지만 연패는 멈췄습니다. ${c.ended!.losses}경기 동안 ${c.points! - 1}점에 멈춰 있던 ${c.club}의 승점은 이날 1점이 늘어 ${c.points}점이 됐습니다.`,
  },
  {
    id: 'nw-run_end-6',
    on: 'run_end',
    fits: (c) => inLeague(c) && c.result === 'D' && c.left >= 1,
    headline: (c) => `${c.club}, ${c.ended!.losses! + 1}경기 만에 리그 승점을 얻었다`,
    body: (c) =>
      `${josa(c.opp, '과/와')} ${josa(tight(c.score), '으로/로')} 비겨 연달아 진 경기를 세는 일은 끝났습니다. ${
        c.round - c.ended!.losses! > 1
          ? `그 전에 승점을 얻은 날은 ${c.round - c.ended!.losses! - 1}라운드였습니다`
          : '이번 시즌에 처음 얻은 승점이기도 합니다'
      }. 지금 순위는 ${c.rank}위입니다.`,
  },
];
