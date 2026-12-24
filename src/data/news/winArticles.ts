import type { MatchArticle, StoryContext, StoryGoal } from '../../types/storyContext';
import { josa } from '../../utils/josa';
import { at, tight } from './cues';

const COUNT = ['영', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];
/** '세 골', '네 번': a small number in words */
const some = (n: number, unit: string): string => (COUNT[n] ? `${COUNT[n]} ${unit}` : `${n}${unit}`);
const points = (rating: number): string => rating.toFixed(1);
/** '2-1로' */
const by = (c: StoryContext): string => josa(tight(c.score), '으로/로');
/** '3-0이라는' */
const called = (c: StoryContext): string => josa(tight(c.score), '이라/라').concat('는');

/** '2-1 승리', '1-1 무승부': for the entries that fit any result */
const outcome = (c: StoryContext): string => `${tight(c.score)} ${c.result === 'W' ? '승리' : c.result === 'D' ? '무승부' : '패배'}`;

/** '1골 2도움' · '2도움' */
const lineOf = (goals: number, assists: number): string => (goals > 0 ? `${goals}골 ${assists}도움` : `${assists}도움`);
/** '3승 1무' without the empty columns */
const record = (w: number, d: number, l: number): string =>
  [w > 0 ? `${w}승` : '', d > 0 ? `${d}무` : '', l > 0 ? `${l}패` : ''].filter(Boolean).join(' ');

/** a league or league-phase match: only there a win is worth three points */
const forPoints = (c: StoryContext): boolean => c.rank !== undefined;
const inLeague = (c: StoryContext): boolean => c.comp === 'league' && c.rank !== undefined;
const first = (c: StoryContext): StoryGoal => c.goals[0];
const last = (c: StoryContext): StoryGoal => c.goals[c.goals.length - 1];
/** 'we scored', 'they scored': only true of goals that nobody put into his own net */
const isClean = (list: ReadonlyArray<StoryGoal | undefined>): boolean => list.every((g) => !g?.ownGoal);
const noOwnGoal = (c: StoryContext): boolean => isClean(c.goals);
/** our last goal was the last goal of the match */
const hadLastWord = (c: StoryContext): boolean => c.oppGoals.every((g) => g.minute < last(c).minute);
const scorers = (c: StoryContext): string[] => [...new Set(c.goals.filter((g) => !g.ownGoal).map((g) => g.name))];
const inFirstHalf = (list: readonly StoryGoal[]): number => list.filter((g) => g.minute <= 45).length;
const inSecondHalf = (c: StoryContext): number => c.goals.length - inFirstHalf(c.goals);
/** no goal in extra time of a cup tie, so everything after 45' belongs to the second half */
const in90 = (c: StoryContext): boolean => [...c.goals, ...c.oppGoals].every((g) => g.minute <= 90);
/** the match ended after ninety minutes: a goal at 90' was the last word only then (a domestic cup tie shows it in its goals) */
const regular = (c: StoryContext): boolean => c.ko?.extraTime !== true && [...c.goals, ...c.oppGoals].every((g) => g.minute <= 90);
/** their earlier win still stands: no cup tie in between has settled it */
const stillOwed = (c: StoryContext): boolean => c.before?.result === 'L' && c.rivalry?.prev?.result !== 'W' && c.rivalry?.prev?.settled !== 'won';
const marginOf = (score: string): number => {
  const [us, them] = score.split(' - ').map(Number);
  return Math.abs(us - them);
};
const halfScore = (c: StoryContext): string => `${inFirstHalf(c.goals)}-${inFirstHalf(c.oppGoals)}`;
/** three goals and no more: four of one man are never told as a hat-trick alone */
const isHat = (c: StoryContext): boolean => c.hat!.goals === 3;
/** the late goal broke a level score (a 3-1 can have a late goal that only added to a lead) */
const wasLevel = (c: StoryContext): boolean => c.oppGoals.every((g) => g.minute < c.late!.minute);
const levelScore = (c: StoryContext): string => `${c.them}-${c.them}`;
const theyScoredFirst = (c: StoryContext): boolean => c.oppGoals.length > 0 && c.oppGoals[0].minute < first(c).minute;
/** the two goals behind `quick` */
function quickPair(c: StoryContext): [StoryGoal, StoryGoal] {
  const i = Math.max(1, c.goals.findIndex((g, k) => k > 0 && g.minute === c.quick![1] && c.goals[k - 1].minute === c.quick![0]));
  return [c.goals[i - 1], c.goals[i]];
}

interface Step extends StoryGoal {
  ours: boolean;
  us: number;
  them: number;
}

/** every goal with the score after it; empty when both sides scored in one minute, because nobody knows who was first */
function steps(c: StoryContext): Step[] {
  if (c.goals.some((g) => c.oppGoals.some((o) => o.minute === g.minute))) return [];
  let us = 0;
  let them = 0;
  return [...c.goals.map((g) => ({ ...g, ours: true })), ...c.oppGoals.map((g) => ({ ...g, ours: false }))]
    .sort((a, b) => a.minute - b.minute)
    .map((g) => {
      if (g.ours) us += 1;
      else them += 1;
      return { ...g, us, them };
    });
}

/** the league round of the last win before the run without one; 0 or less when this season had none yet */
const lastWinRound = (c: StoryContext): number => c.round - (c.ended?.winless ?? 0) - 1;
const lostRun = (c: StoryContext): number => c.ended?.losses ?? 0;

/** more than a third of a season gone, and nobody has beaten us in the league; a winning run may lie in it */
const neverBeaten = (c: StoryContext): boolean => c.unbeatenRun === c.round && c.round >= 15;

/** from `minute` on we were never less than `lead` goals in front */
function stayedAhead(c: StoryContext, minute: number, lead: number): boolean {
  const all = steps(c);
  const then = all.filter((s) => s.minute <= minute).pop();
  return then !== undefined && then.us - then.them >= lead && all.every((s) => s.minute <= minute || s.us - s.them >= lead);
}

interface Turn {
  /** put us behind */
  down: Step;
  level: Step;
  /** put us in front */
  up: Step;
  /** they were in front only this one time */
  once: boolean;
  /** we had not led before `up` */
  neverLed: boolean;
  /** nobody caught us after `up` */
  kept: boolean;
}

/** how a match we were losing was turned round; missing when the order is unknown or one of our two was an own goal */
function turnOf(c: StoryContext): Turn | undefined {
  const all = steps(c);
  const u = all.findIndex((s, i) => s.us > s.them && all.slice(0, i).some((p) => p.them > p.us));
  if (u < 2 || all[u].ownGoal || all[u - 1].ownGoal) return undefined;
  let d = u - 2;
  while (d > 0 && all[d - 1].them > all[d - 1].us) d -= 1;
  return {
    down: all[d],
    level: all[u - 1],
    up: all[u],
    once: all.slice(0, d).every((s) => s.them <= s.us),
    neverLed: all.slice(0, u).every((s) => s.us <= s.them),
    kept: all.slice(u).every((s) => s.us > s.them),
  };
}

/** v13.1.0 reports of matches we won. Entries are only ever added at the end. */
export const WIN_ARTICLES: readonly MatchArticle[] = [
  /* ---------------------------------------------------------------- late */
  {
    id: 'wa-late-1',
    on: 'late',
    fits: wasLevel,
    headline: (c) => `${josa(c.opp, '은/는')} 비긴 줄 알았다, ${c.late!.name} ${at(c.late!.minute)} 결승골`,
    body: (c) =>
      `${c.opp} 벤치가 시계를 보던 ${at(c.late!.minute)}, ${josa(c.late!.name, '이/가')} 골을 넣었습니다. ${levelScore(c)}에 멈춰 있던 점수판이 그제야 넘어갔고 경기는 ${by(c)} 끝났습니다.`,
  },
  {
    id: 'wa-late-2',
    on: 'late',
    headline: (c) => `다 써 둔 기사를 고쳤다, ${c.late!.name} ${at(c.late!.minute)} 골`,
    body: (c) =>
      `마감 때문에 ${c.opp}전 기사 첫 줄은 미리 써 둔 상태였습니다. ${at(c.late!.minute)}에 그 줄을 지우고 ${c.late!.name}의 이름을 넣었고, 점수는 ${tight(c.score)} 승리로 고쳐 적었습니다.`,
  },
  {
    id: 'wa-late-3',
    on: 'late',
    fits: (c) => c.them === 0 && c.shots >= 10,
    headline: (c) => `슈팅 ${c.shots}개 때린 ${c.club}, 골은 ${at(c.late!.minute)}에야`,
    body: (c) =>
      `전광판에는 0만 두 개 떠 있었습니다. 슈팅 ${c.shots}개를 쓴 ${josa(c.club, '이/가')} ${c.opp} 골문을 처음 연 시간은 ${at(c.late!.minute)}, 문을 연 사람은 ${c.late!.name}, 마지막 점수는 ${tight(c.score)}입니다.`,
  },
  {
    id: 'wa-late-4',
    on: 'late',
    fits: (c) => c.them >= 1 && c.trailedBy === 0 && wasLevel(c) && c.late!.minute - c.oppGoals[c.them - 1].minute >= 10,
    headline: (c) => `${at(c.oppGoals[c.them - 1].minute)} 동점 허용, ${at(c.late!.minute)} 다시 앞섰다`,
    body: (c) =>
      `따라잡힌 ${c.opp}전을 ${josa(c.late!.name, '이/가')} ${at(c.late!.minute)}에 되찾았고, 결과는 ${tight(c.score)} 승리입니다. 동점골을 내준 ${at(c.oppGoals[c.them - 1].minute)}부터 그때까지 ${c.club} 팬들의 손톱은 꽤 짧아졌습니다.`,
  },
  {
    id: 'wa-late-5',
    on: 'late',
    fits: (c) => c.venue === 'away' && wasLevel(c),
    headline: (c) => `상대 안방이 조용해진 ${at(c.late!.minute)}, ${c.late!.name} 결승골`,
    body: (c) =>
      `원정 응원석은 좁아도 ${at(c.late!.minute)}에는 경기장에서 제일 시끄러웠습니다. ${c.late!.name}의 골로 ${josa(c.club, '이/가')} ${josa(c.opp, '을/를')} ${by(c)} 눌렀습니다.`,
  },
  {
    id: 'wa-late-6',
    on: 'late',
    fits: (c) => c.venue === 'home',
    headline: (c) => `주차장 대신 자리를 지킨 보람, ${c.late!.name} ${at(c.late!.minute)} 골`,
    body: (c) =>
      `막히는 길을 피해 일찍 일어나는 팬은 어느 경기장에나 있습니다. ${josa(c.late!.name, '이/가')} ${at(c.late!.minute)}에 골을 넣어 ${c.opp}전이 ${by(c)} 끝난 이날만큼은 그 선택이 손해였습니다.`,
  },
  {
    id: 'wa-late-7',
    on: 'late',
    fits: (c) => c.late!.minute === 90 && wasLevel(c) && c.us - c.them === 1 && regular(c),
    headline: (c) => `90분에 나온 ${c.late!.name} 결승골, ${c.opp}전 ${tight(c.score)}`,
    body: (c) =>
      `경기가 다 끝나 갈 때까지 ${c.opp}전은 ${josa(levelScore(c), '으로/로')} 멈춰 있었습니다. 그때 ${c.late!.name}의 골이 들어갔고 ${c.opp}에게는 갚을 시간이 없었습니다.`,
  },
  {
    id: 'wa-late-8',
    on: 'late',
    fits: (c) => c.hero !== undefined && c.hero.isMom && c.hero.name === c.late!.name && wasLevel(c),
    headline: (c) => `${at(c.late!.minute)} 결승골에 평점 ${points(c.hero!.rating)}, ${c.late!.name}`,
    body: (c) =>
      `${josa(c.opp, '을/를')} ${by(c)} 이긴 경기의 최우수 선수는 ${c.late!.name}, 평점은 ${points(c.hero!.rating)}입니다. 결승골이 ${at(c.late!.minute)}에야 나왔으니 그 전에도 놀고 있지는 않았다는 뜻입니다.`,
  },
  {
    id: 'wa-late-9',
    on: 'late',
    fits: (c) => wasLevel(c) && c.us - c.them === 1,
    headline: (c) => `${c.opp}전, ${josa(at(c.late!.minute), '을/를')} 사이에 두고 답이 바뀌었다`,
    body: (c) =>
      `${at(c.late!.minute)} 직전에 결과를 물었다면 무승부가 맞는 답입니다. 휘슬이 울린 뒤에 물었다면 ${c.club}의 ${tight(c.score)} 승리가 맞는 답이고, 그 사이에 ${c.late!.name}의 골이 있습니다.`,
  },
  {
    id: 'wa-late-10',
    on: 'late',
    fits: (c) => inLeague(c) && (c.climbed ?? 0) > 0 && wasLevel(c),
    headline: (c) => `${c.late!.name} ${at(c.late!.minute)} 골, ${c.club} 리그 ${c.rank}위로`,
    body: (c) =>
      `${josa(c.stage, '을/를')} 마친 ${c.club}의 순위는 ${some(c.climbed!, '계단')} 오른 ${c.rank}위입니다. ${c.opp}전 ${tight(c.score)} 승리는 ${at(c.late!.minute)} ${c.late!.name}의 골이 들어간 다음에야 정해졌습니다.`,
  },
  {
    id: 'wa-late-11',
    on: 'late',
    fits: (c) => c.ball <= 48,
    headline: (c) => `공은 ${josa(c.opp, '이/가')} 더 오래, ${at(c.late!.minute)} 골은 ${josa(c.club, '이/가')}`,
    body: (c) =>
      `점유율은 ${c.ball}%에 그쳤습니다. 대신 ${josa(c.late!.name, '이/가')} ${at(c.late!.minute)}에 공을 가장 쓸모 있는 곳에 놓았고 ${c.opp}전은 ${by(c)} 끝났습니다.`,
  },
  {
    id: 'wa-late-12',
    on: 'late',
    fits: (c) => c.redUs.length === 1 && c.redThem.length === 0 && c.redUs[0].minute < c.late!.minute && wasLevel(c),
    headline: (c) => `열 명이 된 ${c.club}, 결승골은 ${at(c.late!.minute)}에 넣었다`,
    body: (c) =>
      `${c.redUs[0].name}의 퇴장으로 ${at(c.redUs[0].minute)}부터 한 명이 모자랐습니다. 비기기만 해도 잘했다고 할 상황에서 ${josa(c.late!.name, '이/가')} ${at(c.late!.minute)}에 결승골을 넣었고, ${c.opp}전은 ${by(c)} 끝났습니다.`,
  },
  {
    id: 'wa-late-13',
    on: 'late',
    fits: (c) => c.before !== undefined && c.before.result !== 'W' && wasLevel(c),
    headline: (c) => `${c.before!.stage}에 못 잡은 ${c.opp}, 이번엔 ${at(c.late!.minute)}에 잡았다`,
    body: (c) =>
      `${c.before!.stage} 맞대결은 ${josa(tight(c.before!.score), '으로/로')} 끝났고 그때 ${josa(c.club, '은/는')} 이기지 못했습니다. 이번에는 비긴 채 막판까지 간 경기를 ${josa(c.late!.name, '이/가')} ${at(c.late!.minute)} 골로 갈랐고, 점수는 ${tight(c.score)}입니다.`,
  },
  {
    id: 'wa-late-14',
    on: 'late',
    fits: (c) => c.nextUp !== undefined,
    headline: (c) => `${at(c.late!.minute)}까지 간 ${c.opp}전, 다음은 ${c.nextUp!.opp}`,
    body: (c) =>
      `${c.club} 팬들이 ${c.nextUp!.opp}전에 바라는 것은 하나, 조금 일찍 끝내 두는 것입니다. ${by(c)} 이긴 ${c.opp}전에서는 ${c.late!.name}의 ${at(c.late!.minute)} 골이 나올 때까지 마음을 놓을 수 없었습니다.`,
  },
  /* ---------------------------------------------------------------- comeback */
  {
    id: 'wa-comeback-1',
    on: 'comeback',
    fits: theyScoredFirst,
    headline: (c) => `먼저 맞고 ${tight(c.score)}, ${c.club} 역전승`,
    body: (c) =>
      `${at(c.oppGoals[0].minute)}에 ${c.opp}에 먼저 골을 내준 팀은 ${c.club}입니다. 경기가 끝났을 때 앞서 있던 팀도 ${c.club}입니다.`,
  },
  {
    id: 'wa-comeback-2',
    on: 'comeback',
    fits: (c) => {
      const t = turnOf(c);
      return t !== undefined && t.once && t.kept;
    },
    headline: (c) => `${at(turnOf(c)!.down.minute)}에 뒤지고 ${at(turnOf(c)!.up.minute)}에 뒤집었다`,
    body: (c) => {
      const t = turnOf(c)!;
      return `${c.opp}의 리드는 ${at(t.down.minute)}에 시작해 ${at(t.level.minute)}에 끝났습니다. ${t.up.name}의 역전골이 들어간 ${at(t.up.minute)}부터는 ${josa(c.opp, '이/가')} 쫓아다녔고, 경기는 ${tight(c.score)} ${c.club} 승리로 끝났습니다.`;
    },
  },
  {
    id: 'wa-comeback-3',
    on: 'comeback',
    fits: (c) => c.halfLead < 0 && in90(c) && noOwnGoal(c),
    headline: (c) => `하프타임엔 지고 있었다, 끝나고 보니 ${tight(c.score)}`,
    body: (c) =>
      `전반이 끝났을 때 점수는 ${halfScore(c)}, 앞선 팀은 ${c.opp}입니다. 후반에 ${josa(some(inSecondHalf(c), '골'), '을/를')} 넣은 ${josa(c.club, '이/가')} 두 팀의 순서를 바꿔 놨습니다.`,
  },
  {
    id: 'wa-comeback-4',
    on: 'comeback',
    fits: (c) => c.trailedBy >= 2,
    headline: (c) => `${some(c.trailedBy, '골')} 뒤진 경기를 가져왔다, ${c.club} ${tight(c.score)}`,
    body: (c) =>
      `한때 ${c.opp}에 ${some(c.trailedBy, '골')} 차로 끌려가던 경기입니다. 그쯤에서 채널을 돌린 사람은 ${called(c)} 결과를 보고 하이라이트부터 찾아야 합니다.`,
  },
  {
    id: 'wa-comeback-5',
    on: 'comeback',
    fits: (c) => {
      const t = turnOf(c);
      return t !== undefined && t.once && t.kept && c.trailedBy === 1 && t.level.name !== t.up.name;
    },
    headline: (c) => `동점 ${turnOf(c)!.level.name}, 역전 ${turnOf(c)!.up.name}`,
    body: (c) => {
      const t = turnOf(c)!;
      return `따라붙는 일은 ${at(t.level.minute)}에 ${josa(t.level.name, '이/가')}, 앞서는 일은 ${at(t.up.minute)}에 ${josa(t.up.name, '이/가')} 맡았습니다. ${c.opp}에 지고 있던 경기는 그렇게 뒤집혀 ${tight(c.score)} 승리로 끝났습니다.`;
    },
  },
  {
    id: 'wa-comeback-6',
    on: 'comeback',
    fits: (c) => {
      const t = turnOf(c);
      return t !== undefined && t.once && t.kept && c.trailedBy === 1 && t.level.name === t.up.name && t.level.minute < t.up.minute;
    },
    headline: (c) => `동점골도 역전골도 ${turnOf(c)!.up.name}`,
    body: (c) => {
      const t = turnOf(c)!;
      return `지고 있던 ${c.club}에게 필요한 골은 둘이었고, 둘 다 ${josa(t.up.name, '이/가')} 넣었습니다. ${at(t.level.minute)}에 한 번, ${at(t.up.minute)}에 또 한 번이었고 ${c.opp}전은 ${by(c)} 끝났습니다.`;
    },
  },
  {
    id: 'wa-comeback-7',
    on: 'comeback',
    fits: (c) => theyScoredFirst(c) && c.shots - c.oppShots >= 3 && noOwnGoal(c) && !c.oppGoals[0].ownGoal,
    headline: (c) => `뒤지고도 더 때렸다, 슈팅 ${c.shots}개로 만든 역전승`,
    body: (c) =>
      `먼저 넣은 팀은 ${c.opp}, 더 많이 때린 팀은 ${c.club}입니다. 슈팅 ${c.shots}개 가운데 ${c.us}개가 들어갔고 마지막 점수는 ${tight(c.score)}입니다.`,
  },
  {
    id: 'wa-comeback-8',
    on: 'comeback',
    fits: (c) => theyScoredFirst(c) && c.oppGoals[0].minute <= 25,
    headline: (c) => `${at(c.oppGoals[0].minute)} 실점, 매는 일찍 맞았다`,
    body: (c) =>
      `매도 먼저 맞는 편이 낫다고 합니다. ${at(c.oppGoals[0].minute)}에 골을 내준 ${c.club}에게는 고칠 시간이 넉넉했고, ${c.opp}전 점수는 ${tight(c.score)}까지 고쳐졌습니다.`,
  },
  {
    id: 'wa-comeback-9',
    on: 'comeback',
    fits: (c) => {
      const t = turnOf(c);
      return t !== undefined && t.neverLed && t.kept && t.up.minute >= 65;
    },
    headline: (c) => `${at(turnOf(c)!.up.minute)}에야 처음 앞섰다, 그걸로 충분했다`,
    body: (c) => {
      const t = turnOf(c)!;
      return `${josa(c.club, '이/가')} ${c.opp}전에서 처음 앞선 시간은 ${at(t.up.minute)}입니다. ${t.up.name}의 골이 나올 때까지 줄곧 지고 있거나 비기고 있던 경기가 ${tight(c.score)} 승리로 끝났습니다.`;
    },
  },
  {
    id: 'wa-comeback-10',
    on: 'comeback',
    fits: (c) => inLeague(c) && c.us - c.them === 1,
    headline: (c) => `0점이 될 뻔한 ${c.opp}전, 승점 3점이 됐다`,
    body: (c) =>
      `순위표에는 끌려다닌 시간이 적히지 않습니다. ${c.opp}전 ${tight(c.score)} 승리까지 더한 ${c.club}의 칸에는 승점 ${c.points}점, ${c.rank}위라고만 적혀 있습니다.`,
  },
  {
    id: 'wa-comeback-11',
    on: 'comeback',
    headline: (c) => `${josa(c.opp, '이/가')} 앞서던 경기, ${josa(c.club, '이/가')} 가져왔다`,
    body: (c) =>
      `이기고 있던 ${c.opp}에는 남은 시간이 너무 길었습니다. ${josa(c.club, '은/는')} 지고 있던 점수를 ${tight(c.score)} 역전승으로 바꿔 놓았습니다.`,
  },
  {
    id: 'wa-comeback-12',
    on: 'comeback',
    headline: (c) => `중간에 확인한 점수는 잊어라, ${c.club} ${tight(c.score)}`,
    body: (c) =>
      `${c.opp}전은 언제 점수를 봤느냐에 따라 표정이 갈리는 경기입니다. 도중에 본 사람은 ${josa(c.opp, '이/가')} 앞선 화면을, 끝나고 본 사람은 ${c.club} 승리를 봤습니다.`,
  },
  /* ---------------------------------------------------------------- rout */
  {
    id: 'wa-rout-1',
    on: 'rout',
    fits: (c) => scorers(c).length >= 3 && noOwnGoal(c),
    headline: (c) => `득점자만 ${scorers(c).length}명, ${c.club} ${tight(c.score)} ${c.opp}`,
    body: (c) =>
      `${scorers(c).join(', ')}까지 ${scorers(c).length}명이 골을 넣었습니다. ${c.opp} 수비는 누구부터 막아야 할지 끝내 정하지 못했습니다.`,
  },
  {
    id: 'wa-rout-2',
    on: 'rout',
    fits: (c) => c.halfLead >= 2 && inSecondHalf(c) > 0 && in90(c) && stayedAhead(c, 45, 2),
    headline: (c) => `전반 ${halfScore(c)}, 후반은 확인만 남았다`,
    body: (c) =>
      `전반을 ${josa(halfScore(c), '으로/로')} 마친 ${josa(c.club, '은/는')} 후반에도 ${josa(some(inSecondHalf(c), '골'), '을/를')} 보태 ${by(c)} 이겼습니다. ${c.opp}에게 하프타임은 쉬는 시간보다 벌서는 시간에 가까웠습니다.`,
  },
  {
    id: 'wa-rout-3',
    on: 'rout',
    fits: (c) => c.halfLead === 0 && in90(c),
    headline: (c) => `전반 ${halfScore(c)} 맞나, 후반에만 ${some(inSecondHalf(c), '골')}`,
    body: (c) =>
      `하프타임까지는 ${josa(halfScore(c), '으로/로')} 맞서 있었습니다. ${at(c.goals[inFirstHalf(c.goals)].minute)}에 후반 골 행진이 시작됐고, ${josa(c.opp, '은/는')} 점수판이 ${josa(tight(c.score), '이/가')} 될 때까지 막을 방법을 못 찾았습니다.`,
  },
  {
    id: 'wa-rout-4',
    on: 'rout',
    fits: (c) => noOwnGoal(c) && c.onTarget >= c.us && c.onTarget - c.us < c.us,
    headline: (c) => `유효슈팅 ${c.onTarget}개에 ${c.us}골, ${c.club} 대승`,
    body: (c) =>
      `${c.opp} 골키퍼는 공을 막은 횟수보다 골망에서 꺼낸 횟수가 많았습니다. ${josa(c.club, '이/가')} 골문 안으로 보낸 ${c.onTarget}개 중 ${c.us}개가 들어가 경기는 ${by(c)} 끝났습니다.`,
  },
  {
    id: 'wa-rout-5',
    on: 'rout',
    fits: (c) => last(c).minute >= 80 && !last(c).ownGoal && hadLastWord(c),
    headline: (c) => `이긴 경기에 ${at(last(c).minute)} 골 하나 더, ${last(c).name}`,
    body: (c) =>
      `이미 ${some(c.us - c.them - 1, '골')} 차로 앞선 경기였습니다. 그런데도 ${josa(last(c).name, '은/는')} ${at(last(c).minute)}에 한 골을 더 넣었고, ${c.opp}전 점수판은 ${tight(c.score)}에서야 멈췄습니다.`,
  },
  {
    id: 'wa-rout-6',
    on: 'rout',
    fits: (c) => inLeague(c) && c.left >= 10,
    headline: (c) => `${c.opp}전 ${tight(c.score)}, 골득실 +${c.us - c.them} 저축`,
    body: (c) =>
      `골득실은 시즌이 끝날 무렵에야 값이 오르는 물건입니다. ${josa(c.club, '은/는')} ${josa(c.stage, '을/를')} 치르면서 ${c.us - c.them}개를 쌀 때 사 뒀습니다.`,
  },
  {
    id: 'wa-rout-7',
    on: 'rout',
    fits: (c) => c.them === 0 && c.oppShots >= 5 && noOwnGoal(c),
    headline: (c) => `${c.us}골 넣고 하나도 안 줬다, ${c.opp}전 ${tight(c.score)}`,
    body: (c) =>
      `${c.opp}의 슈팅 ${c.oppShots}개는 하나도 골이 되지 않았습니다. 같은 시간 반대편 골문에는 공이 ${some(c.us, '번')} 들어갔습니다.`,
  },
  {
    id: 'wa-rout-8',
    on: 'rout',
    fits: (c) => c.them >= 1 && noOwnGoal(c),
    headline: (c) => `흠이라면 내준 ${some(c.them, '골')}, ${c.club} ${tight(c.score)} 대승`,
    body: (c) =>
      `굳이 트집을 잡자면 ${c.opp}에 내준 ${[...new Set(c.oppGoals.map((g) => at(g.minute)))].join(', ')} 실점입니다. ${josa(c.club, '이/가')} ${c.us}골을 넣은 날이라 트집을 잡는 쪽이 야박해 보입니다.`,
  },
  {
    id: 'wa-rout-9',
    on: 'rout',
    fits: (c) => c.trailedBy === 0 && first(c).minute <= 15 && !first(c).ownGoal,
    headline: (c) => `${at(first(c).minute)} 만에 열린 문, ${josa(c.opp, '은/는')} 끝내 못 닫았다`,
    body: (c) =>
      `선제골은 ${at(first(c).minute)}, 넣은 사람은 ${first(c).name}입니다. 일찍 열린 ${c.opp} 골문으로 ${josa(some(c.us - 1, '골'), '이/가')} 더 들어가 ${josa(c.club, '이/가')} ${by(c)} 이겼습니다.`,
  },
  {
    id: 'wa-rout-10',
    on: 'rout',
    fits: (c) => c.us <= 5,
    headline: (c) => `${c.goals.map((g) => g.minute).join('·')}분, ${c.opp} 골문이 열린 시각`,
    body: (c) =>
      `버스 시간표가 아니라 ${by(c)} 이긴 ${c.club}의 득점 시간표입니다. ${c.opp}에는 한 대쯤 결행이었으면 싶었을 시간표입니다.`,
  },
  {
    id: 'wa-rout-11',
    on: 'rout',
    fits: (c) => inLeague(c) && c.round >= 6 && c.oppRank !== undefined && c.oppRank <= 7,
    headline: (c) => `${c.oppRank}위 ${c.opp}도 ${c.us}골 앞에선 별수 없었다`,
    body: (c) =>
      `리그 ${c.oppRank}위라면 어디 가서 크게 지고 다니는 팀이 아닙니다. 그런 ${josa(c.opp, '을/를')} ${josa(c.club, '이/가')} ${by(c)} 이겼으니 점수판을 찍어 둔 팬이 많을 겁니다.`,
  },
  {
    id: 'wa-rout-12',
    on: 'rout',
    fits: (c) => c.hero !== undefined && c.hero.assists >= 2 && noOwnGoal(c),
    headline: (c) => `${tight(c.score)} 대승, 도움 ${c.hero!.assists}개로 상 차린 ${c.hero!.name}`,
    body: (c) => {
      const part = c.hero!.goals + c.hero!.assists;
      return `${c.hero!.name}의 ${c.opp}전 기록은 ${lineOf(c.hero!.goals, c.hero!.assists)}, 평점 ${points(c.hero!.rating)}입니다. ${josa(c.club, '이/가')} 넣은 ${c.us}골 ${part >= c.us ? '모두' : `가운데 ${some(part, '골')}`}에 이름을 올렸습니다.`;
    },
  },
  {
    id: 'wa-rout-13',
    on: 'rout',
    fits: (c) => stillOwed(c) && c.us - c.them > marginOf(c.before!.score),
    headline: (c) => `${c.before!.stage}엔 ${tight(c.before!.score)}, 이번엔 ${tight(c.score)}`,
    body: (c) =>
      `같은 상대와 치른 리그 두 경기인데 점수가 딴판입니다. ${c.opp}에 갚을 것이 있던 ${josa(c.club, '은/는')} ${c.us - c.them}골 차로 이자까지 받아 냈습니다.`,
  },
  {
    id: 'wa-rout-14',
    on: 'rout',
    fits: (c) => c.venue === 'away',
    headline: (c) => `남의 집에서 ${c.us}골, ${c.opp} 원정 ${tight(c.score)} 대승`,
    body: (c) =>
      `떠날 때 ${c.club}의 가방에는 유니폼과 축구화뿐이었는데 올 때는 ${c.us}골이 늘었습니다. ${josa(c.opp, '은/는')} 손님 대접이 너무 후했습니다.`,
  },
  {
    id: 'wa-rout-15',
    on: 'rout',
    fits: (c) => c.venue === 'home' && !first(c).ownGoal && !last(c).ownGoal && first(c).name !== last(c).name,
    headline: (c) => `안방 마이크가 득점을 ${some(c.us, '번')} 알렸다`,
    body: (c) =>
      `처음 불린 이름은 ${first(c).name}, 마지막에 불린 이름은 ${last(c).name}입니다. ${c.opp}전 ${tight(c.score)}, 장내 아나운서가 목캔디를 찾을 만한 홈경기였습니다.`,
  },
  {
    id: 'wa-rout-16',
    on: 'rout',
    fits: (c) => c.ball <= 49,
    headline: (c) => `점유율 ${c.ball}%로 ${c.us}골, 오래 만질 필요가 없었다`,
    body: (c) =>
      `공을 더 오래 갖고 있던 쪽은 ${c.opp}입니다. ${josa(c.club, '은/는')} 짧게 빌려 쓰고 ${tight(c.score)} 대승을 남겼습니다.`,
  },
  {
    id: 'wa-rout-17',
    on: 'rout',
    fits: (c) => c.shots >= 17 && c.shots >= c.oppShots * 1.5,
    headline: (c) => `슈팅 ${c.shots}개, ${c.opp} 골문이 쉴 틈이 없었다`,
    body: (c) =>
      `슈팅 수는 ${c.shots} 대 ${c.oppShots}입니다. 그 숫자를 보고 나면 ${called(c)} 점수가 오히려 얌전해 보입니다.`,
  },
  {
    id: 'wa-rout-18',
    on: 'rout',
    fits: (c) => c.nextUp !== undefined,
    headline: (c) => `${c.opp}전 ${tight(c.score)}, 다음 상대 ${c.nextUp!.opp} 분석실이 바빠졌다`,
    body: (c) =>
      `${c.opp} 골문이 ${c.us}번이나 열린 경기였습니다. 다음 라운드에 만날 ${c.nextUp!.opp} 분석관이 그 장면을 다 돌려 보려면 야근을 피하기 어렵습니다.`,
  },
  {
    id: 'wa-rout-19',
    on: 'rout',
    headline: (c) => `공식 경기 맞다, ${c.club} ${tight(c.score)} ${c.opp}`,
    body: (c) =>
      `점수만 보면 프리시즌 연습경기로 착각할 만합니다. 엄연히 기록에 남는 ${c.stage}, 상대는 ${c.opp}입니다.`,
  },
  {
    id: 'wa-rout-20',
    on: 'rout',
    fits: regular,
    headline: (c) => `${c.opp}에겐 빨리 덮고 싶은 ${c.us}골`,
    body: (c) =>
      `코치라면 영상 분석을 건너뛰고 싶은 경기가 하나쯤 있습니다. ${josa(c.club, '이/가')} ${by(c)} 이긴 ${josa(c.stage, '이/가')} ${c.opp} 코치진에게는 그런 경기입니다.`,
  },
  {
    id: 'wa-rout-21',
    on: 'rout',
    fits: (c) => stayedAhead(c, 70, 2),
    headline: (c) => `${c.us - c.them}골 차, 벤치도 의자에 등을 붙일 만했다`,
    body: (c) =>
      `${c.opp}전은 ${by(c)} 끝났고, 막판까지 서서 소리칠 필요가 없는 점수였습니다. ${josa(c.manager, '은/는')} 이날 목을 아꼈을 겁니다.`,
  },
  {
    id: 'wa-rout-22',
    on: 'rout',
    fits: (c) => c.goals.filter((g) => g.ownGoal).length === 1,
    headline: (c) => `${c.opp}의 자책골까지 더해 ${tight(c.score)}, ${c.club} 대승`,
    body: (c) => {
      const own = c.goals.find((g) => g.ownGoal)!;
      return `${at(own.minute)}에는 ${c.opp} ${own.name}의 자책골도 나왔습니다. 그 골을 지워도 ${c.club}의 득점은 ${some(c.us - 1, '골')}, 이기는 데는 지장이 없습니다.`;
    },
  },
  {
    id: 'wa-rout-23',
    on: 'rout',
    fits: (c) => {
      if (c.redThem.length !== 1 || c.redUs.length > 0 || !noOwnGoal(c)) return false;
      const after = (list: readonly StoryGoal[]): number => list.filter((g) => g.minute > c.redThem[0].minute).length;
      return after(c.goals) >= 2 && after(c.goals) > after(c.oppGoals) && c.us - after(c.goals) > c.them - after(c.oppGoals);
    },
    headline: (c) => `${c.redThem[0].name} 퇴장 뒤로 점수가 더 벌어졌다`,
    body: (c) =>
      `${josa(c.opp, '은/는')} ${at(c.redThem[0].minute)}부터 열 명으로 뛰었습니다. 넓어진 자리에서 ${josa(c.club, '이/가')} ${josa(some(c.goals.filter((g) => g.minute > c.redThem[0].minute).length, '골'), '을/를')} 더 넣어 ${josa(tight(c.score), '을/를')} 만들었습니다.`,
  },
  /* ---------------------------------------------------------------- two_up */
  {
    id: 'wa-two_up-1',
    on: 'two_up',
    fits: (c) => c.us === 2 && noOwnGoal(c) && c.goals[0].name !== c.goals[1].name,
    headline: (c) => `먼저 ${c.goals[0].name}, 나중에 ${c.goals[1].name}… ${tight(c.score)}`,
    body: (c) =>
      `${josa(c.goals[0].name, '이/가')} ${at(c.goals[0].minute)}에 앞서 놓고 ${josa(c.goals[1].name, '이/가')} ${at(c.goals[1].minute)}에 간격을 벌렸습니다. ${c.opp}전에 필요한 골은 그 두 개가 전부였습니다.`,
  },
  {
    id: 'wa-two_up-2',
    on: 'two_up',
    fits: (c) => hadLastWord(c) && last(c).minute >= 70 && !last(c).ownGoal,
    headline: (c) => `${at(last(c).minute)}에야 숨 돌렸다, ${last(c).name} 쐐기골`,
    body: (c) =>
      `한 골 차 경기에서는 잠깐 한눈팔기도 어렵습니다. ${josa(last(c).name, '이/가')} ${at(last(c).minute)}에 ${c.opp}전 점수를 ${by(c)} 벌리고서야 ${c.club} 팬들은 물 한 모금을 마셨습니다.`,
  },
  {
    id: 'wa-two_up-3',
    on: 'two_up',
    fits: (c) =>
      c.us === 3 &&
      c.them === 1 &&
      c.goals[1].minute < c.oppGoals[0].minute &&
      c.oppGoals[0].minute < c.goals[2].minute &&
      c.goals[2].minute - c.oppGoals[0].minute <= 20 &&
      !c.goals[2].ownGoal,
    headline: (c) => `${at(c.oppGoals[0].minute)}에 쫓기고 ${at(c.goals[2].minute)}에 달아난 ${c.club}`,
    body: (c) =>
      `${josa(c.opp, '이/가')} 한 골 차까지 따라온 시간은 길지 않았습니다. ${c.goals[2].name}의 ${at(c.goals[2].minute)} 골로 2-1이던 점수는 3-1이 됐습니다.`,
  },
  {
    id: 'wa-two_up-4',
    on: 'two_up',
    fits: (c) => c.halfLead === 2 && in90(c) && stayedAhead(c, 45, 2),
    headline: (c) => `전반에 벌린 두 골, ${josa(c.club, '이/가')} 끝까지 들고 갔다`,
    body: (c) =>
      `전반을 ${josa(halfScore(c), '으로/로')} 끝낸 ${josa(c.club, '은/는')} ${tight(c.score)} 승리를 챙길 때까지 간격을 한 번도 좁혀 주지 않았습니다. ${josa(c.opp, '이/가')} 하프타임에 세운 작전은 통하지 않았습니다.`,
  },
  {
    id: 'wa-two_up-5',
    on: 'two_up',
    fits: (c) => c.us + c.them >= 6 && isClean([...c.goals, ...c.oppGoals]),
    headline: (c) => `골 ${c.us + c.them}개 나온 ${c.opp}전, ${c.club} ${tight(c.score)} 승리`,
    body: (c) =>
      `양쪽 골키퍼에게는 미안한 날입니다. ${josa(c.opp, '은/는')} ${c.them}골을 넣고도 모자랐고 ${josa(c.club, '은/는')} ${c.us}골이 있어 두 골을 남겼습니다.`,
  },
  {
    id: 'wa-two_up-6',
    on: 'two_up',
    fits: (c) => inLeague(c) && c.round >= 5 && c.oppRank !== undefined && c.oppRank < c.rank!,
    headline: (c) => `순위표는 ${josa(c.opp, '이/가')} 위, 점수판은 ${josa(c.club, '이/가')} 위`,
    body: (c) =>
      `리그 ${c.rank}위가 ${c.oppRank}위를 ${by(c)} 이겼습니다. 이날 결과만 놓고 보면 순위표를 거꾸로 들고 읽어야 합니다.`,
  },
  {
    id: 'wa-two_up-7',
    on: 'two_up',
    fits: (c) => c.shots < c.oppShots,
    headline: (c) => `슈팅은 ${josa(c.opp, '이/가')}, 골은 ${josa(c.club, '이/가')} 더 많았다`,
    body: (c) =>
      `${josa(c.opp, '이/가')} 슈팅 ${c.oppShots}개를 때리는 동안 ${josa(c.club, '은/는')} ${c.shots}개로 버텼습니다. 그런데 끝나고 보니 점수는 ${tight(c.score)}, ${c.opp} 공격수들이 하이라이트를 피하고 싶을 경기입니다.`,
  },
  {
    id: 'wa-two_up-8',
    on: 'two_up',
    fits: (c) => c.hero !== undefined && c.hero.goals >= 1 && c.hero.assists >= 1 && c.hero.goals + c.hero.assists <= c.us && (c.hero.goals + c.hero.assists) * 2 > c.us,
    headline: (c) => `${c.hero!.name}, ${c.opp}전 ${c.hero!.goals}골 ${c.hero!.assists}도움`,
    body: (c) => {
      const part = c.hero!.goals + c.hero!.assists;
      return `${josa(c.opp, '을/를')} ${by(c)} 이긴 ${c.club}의 득점 ${part === c.us ? '전부에' : `가운데 ${some(part, '골')}에`} ${c.hero!.name}의 이름이 붙어 있습니다. 넣기도 하고 돕기도 한 선수의 평점은 ${points(c.hero!.rating)}입니다.`;
    },
  },
  {
    id: 'wa-two_up-9',
    on: 'two_up',
    fits: (c) => c.venue === 'away' && noOwnGoal(c),
    headline: (c) => `${c.opp} 원정 ${tight(c.score)}, 따라간 표값은 했다`,
    body: (c) =>
      `원정석에 앉은 팬이라면 본전 생각은 안 나는 경기입니다. ${josa(c.club, '은/는')} ${c.opp} 골문에 ${c.us}골을 넣고 ${c.them === 0 ? '한 골도 내주지 않았습니다' : `${c.them}골을 내줬습니다`}.`,
  },
  {
    id: 'wa-two_up-10',
    on: 'two_up',
    fits: inLeague,
    headline: (c) => `승점 ${c.points}점째, ${josa(c.club, '이/가')} ${c.opp}전에서 3점 보탰다`,
    body: (c) =>
      `${c.stage}까지 ${josa(c.club, '이/가')} 모은 승점은 ${c.points}점, 순위는 ${c.rank}위입니다. 이번 3점은 ${josa(c.opp, '을/를')} ${by(c)} 이기고 받은 몫입니다.`,
  },
  {
    id: 'wa-two_up-11',
    on: 'two_up',
    fits: (c) => (c.rivalry?.p ?? 0) >= 3,
    headline: (c) => `${c.opp} 상대 ${record(c.rivalry!.w, c.rivalry!.d, c.rivalry!.l)}, 한 줄 고쳐 썼다`,
    body: (c) => {
      const { p, w, l } = c.rivalry!;
      const met = `이번 ${tight(c.score)} 승리까지 ${josa(c.opp, '을/를')} ${some(p, '번')} 만나`;
      if (w === p) return `${met} 모두 이겼습니다. 대회를 가리지 않고 센 ${c.club}의 기록입니다.`;
      if (l === 0 && c.rivalry!.koLost === 0) return `${met} ${some(w, '번')} 이겼고, 진 적은 아직 없습니다. 대회를 가리지 않고 센 ${c.club}의 기록입니다.`;
      if (l === 0) return `${met} ${some(w, '번')} 이기고 나머지는 비겼습니다. 대회를 가리지 않고 센 ${c.club}의 기록입니다.`;
      if (w > l) return `${met} ${some(w, '번')} 이기고 ${some(l, '번')} 졌습니다. 대회를 가리지 않고 세면 ${josa(c.club, '이/가')} 앞서 있습니다.`;
      if (w === l) return `이번 ${tight(c.score)} 승리로 ${josa(c.club, '이/가')} ${josa(c.opp, '을/를')} 이긴 횟수와 진 횟수가 같아졌습니다. 대회를 가리지 않고 센 숫자입니다.`;
      return `${by(c)} 이겼지만 대회를 가리지 않고 세면 ${josa(c.club, '은/는')} ${c.opp}에 진 날이 아직 더 많습니다. 그래도 차이는 한 경기 줄었습니다.`;
    },
  },
  {
    id: 'wa-two_up-12',
    on: 'two_up',
    fits: (c) => c.goals.filter((g) => g.penalty).length === 1,
    headline: (c) => `${c.goals.find((g) => g.penalty)!.name} 페널티킥 빼도 이겼다, ${c.opp}전 ${tight(c.score)}`,
    body: (c) => {
      const pk = c.goals.find((g) => g.penalty)!;
      return `${josa(pk.name, '은/는')} ${at(pk.minute)}에 나온 페널티킥을 골로 바꿨습니다. 점수 차가 둘이라 그 골을 지우고 계산해도 ${josa(c.club, '이/가')} ${c.opp}보다 하나 많습니다.`;
    },
  },
  {
    id: 'wa-two_up-13',
    on: 'two_up',
    fits: (c) => c.them === 0 && c.oppOnTarget >= 1 && c.oppOnTarget <= 3,
    headline: (c) => `유효슈팅 ${c.oppOnTarget}개로 묶은 ${c.opp}, ${josa(tight(c.score), '이면/면')} 넉넉했다`,
    body: (c) =>
      `골문 안으로 날아온 ${c.opp}의 공은 ${c.oppOnTarget}개뿐입니다. ${c.club} 골키퍼의 유니폼은 빨래를 하루 미뤄도 될 정도입니다.`,
  },
  {
    id: 'wa-two_up-14',
    on: 'two_up',
    headline: (c) => `${c.opp}전 ${tight(c.score)}, 실수 하나쯤은 괜찮은 점수`,
    body: (c) =>
      `한 골은 실수 한 번에 사라지지만 두 골은 그렇지 않습니다. ${josa(c.club, '은/는')} ${josa(c.opp, '을/를')} 상대로 그 두 골을 남기고 경기를 마쳤습니다.`,
  },
  {
    id: 'wa-two_up-15',
    on: 'two_up',
    headline: (c) => `대승도 신승도 아닌 ${tight(c.score)}, 이긴 쪽은 ${c.club}`,
    body: (c) =>
      `자랑하기에는 조금 모자라고 불평하기에는 배부른 점수입니다. ${josa(c.club, '이/가')} ${josa(c.opp, '을/를')} 두 골 차로 따돌렸습니다.`,
  },
  {
    id: 'wa-two_up-16',
    on: 'two_up',
    fits: (c) => c.trailedBy === 0 && isClean(c.goals.slice(0, 2)) && c.goals[1].minute <= 40 && (c.them === 0 || c.oppGoals[0].minute > c.goals[1].minute) && stayedAhead(c, c.goals[1].minute, 1),
    headline: (c) => `${at(c.goals[1].minute)}에 이미 두 골, ${c.opp}전 ${tight(c.score)} 승리`,
    body: (c) =>
      `${josa(c.club, '은/는')} ${at(c.goals[0].minute)}에 하나, ${at(c.goals[1].minute)}에 또 하나를 넣었습니다. 하프타임 전에 두 골을 먼저 내준 ${josa(c.opp, '은/는')} 남은 시간 내내 쫓아가는 쪽이었습니다.`,
  },
  {
    id: 'wa-two_up-17',
    on: 'two_up',
    fits: (c) => c.nextUp !== undefined,
    headline: (c) => `두 골 차로 ${c.opp} 넘고, 이제 ${c.nextUp!.opp}`,
    body: (c) =>
      `${c.opp}전 얘기는 ${tight(c.score)}, 여기까지입니다. ${c.club}의 다음 라운드 상대는 ${c.nextUp!.opp}, 장소는 ${c.nextUp!.venue === 'home' ? '안방' : '상대 구장'}입니다.`,
  },
  {
    id: 'wa-two_up-18',
    on: 'two_up',
    fits: (c) => inLeague(c) && (c.climbed ?? 0) > 0,
    headline: (c) => `${c.club}, ${c.opp} 잡은 라운드에 ${c.rank}위로 올라섰다`,
    body: (c) =>
      `지난 라운드에 보던 순위표는 버려도 됩니다. ${josa(c.opp, '을/를')} ${by(c)} 이긴 ${c.stage} 뒤에 ${c.club}의 이름은 ${some(c.climbed!, '계단')} 위로 옮겨 갔습니다.`,
  },
  {
    id: 'wa-two_up-19',
    on: 'two_up',
    fits: (c) => c.venue === 'home',
    headline: (c) => `안방 ${c.opp}전 ${tight(c.score)}, 남은 고민은 야식 메뉴`,
    body: (c) =>
      `두 골 차로 끝난 홈경기 뒤에는 발걸음이 급하지 않습니다. ${c.club} 팬들은 ${c.opp}전 얘기를 하며 정류장까지 걸어갈 여유가 있었을 겁니다.`,
  },
  /* ---------------------------------------------------------------- narrow */
  {
    id: 'wa-narrow-1',
    on: 'narrow',
    fits: (c) => c.us === 1 && !first(c).ownGoal,
    headline: (c) => `${c.opp}전 ${tight(c.score)}, 하나뿐인 골의 주인은 ${first(c).name}`,
    body: (c) =>
      `이 경기에서 골이 나온 것은 ${at(first(c).minute)} 한 번입니다. ${josa(first(c).name, '이/가')} 넣은 그 골을 ${josa(c.club, '은/는')} 마지막까지 놓치지 않았습니다.`,
  },
  {
    id: 'wa-narrow-2',
    on: 'narrow',
    fits: (c) => c.us === 1 && !first(c).ownGoal && first(c).minute <= 40,
    headline: (c) => `${at(first(c).minute)}에 넣고 끝까지 지켰다, ${c.opp}전 ${tight(c.score)}`,
    body: (c) =>
      `${first(c).name}의 골이 ${at(first(c).minute)}에 나왔으니 ${josa(c.club, '이/가')} 지켜야 할 시간이 훨씬 길었습니다. ${josa(c.opp, '은/는')} 그 긴 시간을 다 쓰고도 한 골이 없었습니다.`,
  },
  {
    id: 'wa-narrow-3',
    on: 'narrow',
    fits: (c) => c.shots < c.oppShots,
    headline: (c) => `슈팅 ${c.shots} 대 ${c.oppShots}, 이긴 쪽은 덜 때린 ${c.club}`,
    body: (c) =>
      `많이 때린 팀이 이기는 규칙이었다면 ${c.opp}의 경기였습니다. 축구는 들어간 것만 세고, 그렇게 센 점수가 ${tight(c.score)}입니다.`,
  },
  {
    id: 'wa-narrow-4',
    on: 'narrow',
    fits: (c) => c.us + c.them >= 5,
    headline: (c) => `${tight(c.score)}, 수비 코치는 어디를 봐야 하나`,
    body: (c) =>
      `${josa(c.opp, '과/와')} 합쳐 ${c.us + c.them}골을 주고받았고 그중 ${c.us}골이 ${c.club}의 것입니다. 이겼으니 웃어야 하는데 ${c.them}골을 내준 장면도 다시 봐야 합니다.`,
  },
  {
    id: 'wa-narrow-5',
    on: 'narrow',
    fits: (c) => c.them >= 1 && c.oppGoals[c.them - 1].minute >= 70 && c.oppGoals[c.them - 1].minute > last(c).minute,
    headline: (c) => `${at(c.oppGoals[c.them - 1].minute)} 실점 뒤로 시계가 느려졌다`,
    body: (c) =>
      `${josa(c.opp, '이/가')} ${at(c.oppGoals[c.them - 1].minute)}에 ${tight(c.score)}까지 따라붙었습니다. 그때부터 휘슬이 울릴 때까지 ${c.club} 벤치의 시계만 유난히 천천히 갔습니다.`,
  },
  {
    id: 'wa-narrow-6',
    on: 'narrow',
    fits: (c) => c.ledBy === 2 && forPoints(c),
    headline: (c) => `${c.club}, 두 골 벌어 한 골 남겼다`,
    body: (c) =>
      `한때 두 골이던 점수 차가 끝날 때는 하나였습니다. ${c.opp}에 조금 돌려주기는 했어도 ${tight(c.score)} 승리와 승점 3점은 ${josa(c.club, '이/가')} 챙겼습니다.`,
  },
  {
    id: 'wa-narrow-7',
    on: 'narrow',
    fits: (c) => hadLastWord(c) && !last(c).ownGoal && last(c).minute > 45 && last(c).minute < 85,
    headline: (c) => `팽팽하던 ${c.opp}전, ${last(c).name} 쪽으로 기울었다`,
    body: (c) =>
      `${josa(levelScore(c), '으로/로')} 맞서던 두 팀을 갈라놓은 것은 ${at(last(c).minute)} ${last(c).name}의 골입니다. 그 뒤로 점수판은 ${tight(c.score)}에서 움직이지 않았습니다.`,
  },
  {
    id: 'wa-narrow-8',
    on: 'narrow',
    fits: (c) => c.us === 1 && first(c).ownGoal === true,
    headline: (c) => `${tight(c.score)}, 골 넣은 사람은 ${c.opp} 선수였다`,
    body: (c) =>
      `이 경기의 하나뿐인 골은 ${at(first(c).minute)}에 나온 ${first(c).name}의 자책골입니다. ${c.club} 공격수들은 이겨 놓고도 득점 명단에서 자기 이름을 찾지 못했습니다.`,
  },
  {
    id: 'wa-narrow-9',
    on: 'narrow',
    fits: (c) => inLeague(c) && c.rank === 1 && c.title === 'open' && (c.leadBy ?? 0) >= 4 && c.left > 0,
    headline: (c) => `이긴 차이는 한 골, 2위와의 차이는 ${c.leadBy}점`,
    body: (c) =>
      `${c.opp}전 ${tight(c.score)}만 보면 아슬아슬한 선두입니다. 순위표를 보면 2위와의 승점 차는 ${c.leadBy}점, 그리고 아직 ${c.left}경기가 남아 있습니다.`,
  },
  {
    id: 'wa-narrow-10',
    on: 'narrow',
    fits: (c) => inLeague(c) && c.round >= 5 && (c.dropGap ?? 0) < 0 && -c.dropGap! <= c.left * 3,
    headline: (c) => `${c.club}, 급한 불에 물 한 바가지`,
    body: (c) =>
      `${josa(c.opp, '을/를')} ${by(c)} 잡고 승점 3점을 얻었습니다. 순위는 ${c.rank}위, 안전한 자리와는 승점 ${-c.dropGap!}점 차입니다.`,
  },
  {
    id: 'wa-narrow-11',
    on: 'narrow',
    fits: (c) => c.before?.result === 'D',
    headline: (c) => `${c.before!.stage}엔 비겼던 ${c.opp}, 이번엔 한 골 더`,
    body: (c) =>
      `앞선 리그 맞대결은 ${tight(c.before!.score)}, 승자가 없었습니다. 다시 만난 두 팀의 승부는 이번에 ${by(c)} 갈렸고, 웃은 쪽은 ${c.club}입니다.`,
  },
  {
    id: 'wa-narrow-12',
    on: 'narrow',
    fits: stillOwed,
    headline: (c) => `${c.before!.stage} 패배, 한 골 차로 갚았다`,
    body: (c) =>
      `${c.before!.stage}에는 ${josa(c.club, '이/가')} ${c.opp}에 ${josa(tight(c.before!.score), '으로/로')} 졌습니다. 이번에는 ${by(c)} 이겨 이번 시즌 리그 맞대결을 1승 1패로 마쳤습니다.`,
  },
  {
    id: 'wa-narrow-13',
    on: 'narrow',
    fits: (c) => c.nextUp !== undefined,
    headline: (c) => `${c.opp} ${by(c)} 겨우 넘었더니 ${josa(c.nextUp!.opp, '이/가')} 기다린다`,
    body: (c) =>
      `한 골 차 경기는 이기고 나서도 다리가 무겁습니다. ${josa(c.club, '은/는')} 다음 라운드에 ${c.nextUp!.venue === 'home' ? `${josa(c.nextUp!.opp, '을/를')} 안방으로 불러들입니다` : `${c.nextUp!.opp} 구장으로 떠납니다`}.`,
  },
  {
    id: 'wa-narrow-14',
    on: 'narrow',
    fits: (c) => c.redUs.length === 1 && c.redThem.length === 0,
    headline: (c) => `${c.redUs[0].name} 퇴장에도 ${c.club} ${tight(c.score)}`,
    body: (c) =>
      `${josa(c.redUs[0].name, '이/가')} ${at(c.redUs[0].minute)}에 레드카드를 받고 먼저 나갔습니다. 남은 열 명이 ${c.opp}전을 한 골 차 승리로 마쳤으니 라커룸에서 할 말은 고맙다는 말뿐입니다.`,
  },
  {
    id: 'wa-narrow-15',
    on: 'narrow',
    fits: (c) => c.redThem.length === 1 && c.redUs.length === 0 && c.redThem[0].minute <= 60,
    headline: (c) => `열 명이 된 ${c.opp}, 그래도 한 골 차였다`,
    body: (c) =>
      `${at(c.redThem[0].minute)} ${c.redThem[0].name}의 퇴장으로 ${josa(c.club, '이/가')} 한 명 더 많아졌습니다. 그러고도 점수는 ${tight(c.score)}, 쉬웠다고 적기는 어려운 경기입니다.`,
  },
  {
    id: 'wa-narrow-16',
    on: 'narrow',
    fits: (c) => c.venue === 'away',
    headline: (c) => `내용은 나중에 따지자, ${c.opp} 원정 ${tight(c.score)} 승리`,
    body: (c) =>
      `원정에서는 내용보다 결과를 먼저 찾게 되는 날이 있습니다. ${josa(c.club, '이/가')} ${c.opp} 구장에서 챙겨 온 것은 한 골 차 승리입니다.`,
  },
  {
    id: 'wa-narrow-17',
    on: 'narrow',
    fits: (c) => c.venue === 'home',
    headline: (c) => `안방 ${c.opp}전, 등받이에 기댈 틈은 없었다`,
    body: (c) =>
      `편하게 볼 수 있는 점수 차는 아니었습니다. 그래도 ${josa(c.club, '은/는')} ${josa(c.opp, '을/를')} ${by(c)} 돌려보냈고, 홈팬들은 그제야 한숨을 돌렸습니다.`,
  },
  {
    id: 'wa-narrow-18',
    on: 'narrow',
    headline: (c) => `'겨우'를 붙일까 말까, ${c.club} ${tight(c.score)} ${c.opp}`,
    body: (c) =>
      `제목에 '겨우'를 넣었다가 지웠습니다. 넣든 빼든 ${c.opp}전 결과 칸에 적히는 것은 ${c.club}의 한 골 차 승리입니다.`,
  },
  {
    id: 'wa-narrow-19',
    on: 'narrow',
    headline: (c) => `${josa(c.club, '과/와')} ${c.opp} 사이, 딱 한 골`,
    body: (c) =>
      `${c.club}의 점유율은 ${c.ball}%, 슈팅은 ${c.shots}개였습니다. ${josa(c.opp, '은/는')} 슈팅 ${c.oppShots}개를 때렸고, 이긴 쪽은 ${tight(c.score)} ${c.club}입니다.`,
  },
  {
    id: 'wa-narrow-20',
    on: 'narrow',
    headline: (c) => `${tight(c.score)}, 리모컨을 내려놓기 힘든 경기`,
    body: (c) =>
      `마지막 휘슬이 울렸을 때 두 팀 사이에는 한 골이 있었습니다. ${c.club} 팬들은 그 한 골로 웃었고 ${c.opp} 팬들은 그 한 골이 모자랐습니다.`,
  },
  {
    id: 'wa-narrow-21',
    on: 'narrow',
    fits: (c) => inLeague(c) && (c.climbed ?? 0) > 0,
    headline: (c) => `${c.club}, ${c.opp} 잡고 ${some(c.climbed!, '계단')} 올라 ${c.rank}위`,
    body: (c) =>
      `순위표에서 ${c.club}의 이름을 찾으려면 지난번보다 조금 위를 봐야 합니다. ${c.stage} ${tight(c.score)} 승리로 3점을 얻고 ${c.rank}위로 이사했습니다.`,
  },
  {
    id: 'wa-narrow-22',
    on: 'narrow',
    fits: (c) => c.us >= 1 && inSecondHalf(c) === 0 && inFirstHalf(c.oppGoals) === c.them,
    headline: (c) => `전반에 ${tight(c.score)}, 후반엔 아무도 못 넣었다`,
    body: (c) =>
      `골은 모두 전반에 나왔습니다. 후반 내내 점수판이 쉬었다는 소식이 ${c.club}에게는 제일 반갑고 ${c.opp}에게는 제일 답답합니다.`,
  },
  {
    id: 'wa-narrow-23',
    on: 'narrow',
    fits: (c) => inLeague(c) && c.round >= 6 && c.oppRank !== undefined && c.oppRank <= 5,
    headline: (c) => `${c.oppRank}위 ${c.opp}, 한 골 차로 잡았다`,
    body: (c) =>
      `위쪽 팀을 이겨도 아래쪽 팀을 이겨도 받는 승점은 같습니다. 다만 리그 ${c.oppRank}위를 ${by(c)} 이긴 날 ${c.club} 팬들의 잠자리는 조금 더 편합니다.`,
  },
  /* ---------------------------------------------------------------- win */
  {
    id: 'wa-win-1',
    on: 'win',
    fits: (c) => c.onTarget >= 1,
    headline: (c) => `숫자로 보는 ${c.opp}전: ${tight(c.score)}, 슈팅 ${c.shots}개, 점유율 ${c.ball}%`,
    body: (c) =>
      `유효슈팅은 ${c.club} ${c.onTarget}개, ${josa(c.opp, '은/는')} ${c.oppOnTarget === 0 ? '하나도 없습니다' : `${c.oppOnTarget}개입니다`}. 표를 다 읽을 시간이 없다면 ${josa(c.club, '이/가')} 이겼다는 것만 기억해도 됩니다.`,
  },
  {
    id: 'wa-win-2',
    on: 'win',
    fits: (c) => c.hero !== undefined && c.hero.isMom && c.hero.age > 0,
    headline: (c) => `${c.hero!.age}세 ${c.hero!.positionWord} ${c.hero!.name}, ${c.opp}전 평점 ${points(c.hero!.rating)}`,
    body: (c) =>
      `${josa(c.opp, '을/를')} ${by(c)} 이긴 팀에서 한 명만 고르기는 쉽지 않습니다. 이날 최우수 선수로 뽑힌 이름은 ${c.club} ${c.hero!.positionWord} ${c.hero!.name}입니다.`,
  },
  {
    id: 'wa-win-3',
    on: 'win',
    fits: (c) => !first(c).ownGoal,
    headline: (c) => `${at(first(c).minute)} ${first(c).name}부터 시작, ${c.club} ${tight(c.score)}`,
    body: (c) =>
      `${c.opp}전 얘기를 어디서부터 꺼내야 하느냐고 묻는다면 ${at(first(c).minute)}입니다. ${josa(first(c).name, '이/가')} ${c.club}의 첫 득점을 올린 시간이고, 경기는 ${by(c)} 끝났습니다.`,
  },
  {
    id: 'wa-win-4',
    on: 'win',
    fits: inLeague,
    headline: (c) => `승점 ${c.points}점에 ${c.rank}위… ${c.opp} 꺾은 ${c.club}`,
    body: (c) =>
      `${josa(c.stage, '이/가')} 끝난 리그 순위표에서 ${c.club}의 자리는 ${c.rank}위입니다. 이번에 보탠 3점은 ${c.opp}전 ${tight(c.score)} 승리로 받았습니다.`,
  },
  {
    id: 'wa-win-5',
    on: 'win',
    fits: (c) => c.ball >= 57,
    headline: (c) => `공을 ${c.ball}% 갖고, 이기기까지 했다`,
    body: (c) =>
      `공만 오래 갖고 못 이기는 팀도 많습니다. ${josa(c.club, '은/는')} ${c.opp}전에서 점유율 ${c.ball}%와 ${tight(c.score)} 승리를 같이 챙겼습니다.`,
  },
  {
    id: 'wa-win-6',
    on: 'win',
    fits: (c) => c.nextUp?.rank !== undefined,
    headline: (c) => `${c.opp}전 ${tight(c.score)} 승리, 달력은 ${c.nextUp!.opp}전으로 넘어간다`,
    body: (c) =>
      `이긴 기분은 길어야 며칠입니다. ${c.club} 훈련장 칠판에는 곧 다음 라운드 상대인 ${c.nextUp!.rank}위 ${c.nextUp!.opp}의 이름이 올라갑니다.`,
  },
  {
    id: 'wa-win-7',
    on: 'win',
    fits: (c) => c.comp === 'ucl' && forPoints(c),
    headline: (c) => `챔피언스리그 ${c.opp}전 ${tight(c.score)}, ${c.club} ${c.rank}위`,
    body: (c) =>
      `${c.size}개 팀이 한 줄로 선 챔피언스리그 순위표에서 ${c.club}의 자리는 ${c.rank}위입니다. ${josa(c.opp, '을/를')} 이기고 받은 3점을 더해 승점은 ${c.points}점이 됐습니다.`,
  },
  {
    id: 'wa-win-8',
    on: 'win',
    headline: (c) => `${c.stage} 결과, ${c.club} ${tight(c.score)} ${c.opp}`,
    body: (c) =>
      `신문 한 귀퉁이에 들어갈 결과지만 오려 두는 팬도 있을 겁니다. ${josa(c.opp, '을/를')} 이긴 날의 기사는 짧아도 잘 읽힙니다.`,
  },
  {
    id: 'wa-win-9',
    on: 'win',
    fits: (c) => c.shots - c.oppShots >= 4,
    headline: (c) => `더 때린 팀이 이겼다, 슈팅 ${c.shots} 대 ${c.oppShots}`,
    body: (c) =>
      `놀랄 것 없는 결과가 더 반가울 때도 있습니다. ${c.opp}보다 슈팅을 ${c.shots - c.oppShots}개 더 때린 ${josa(c.club, '이/가')} ${by(c)} 이겼습니다.`,
  },
  {
    id: 'wa-win-10',
    on: 'win',
    headline: (c) => `${josa(c.opp, '을/를')} 이긴 다음 날, ${c.manager} 잔소리는 짧아도 된다`,
    body: (c) =>
      `이긴 다음 날 훈련장은 평소보다 조용한 법입니다. ${c.opp}전 ${tight(c.score)} 결과를 들고 온 ${c.club} 선수들도 하루쯤은 덜 혼날 자격이 있습니다.`,
  },
  {
    id: 'wa-win-11',
    on: 'win',
    fits: (c) => (c.rivalry?.streak ?? 0) >= 2 && c.rivalry!.w > c.rivalry!.l + c.rivalry!.d,
    headline: (c) => `${c.opp}만 만나면 이긴다, 맞대결 ${c.rivalry!.streak}연승`,
    body: (c) =>
      `일정표에서 반가운 이름이 하나 생겼습니다. ${josa(c.club, '은/는')} 이번 ${tight(c.score)} 승리로 ${josa(c.opp, '과/와')} 붙은 최근 ${c.rivalry!.streak}경기를 모두 이겼습니다.`,
  },
  /* ---------------------------------------------------------------- clean */
  {
    id: 'wa-clean-1',
    on: 'clean',
    fits: (c) => c.oppShots >= 9,
    headline: (c) => `슈팅 ${c.oppShots}개 때린 ${c.opp}, 빈손으로 끝났다`,
    body: (c) =>
      `${c.opp}의 슈팅 ${c.oppShots}개를 버티고 ${by(c)} 이긴 ${c.club} 수비수들은 내일 아침 종아리가 당길 겁니다. 실점 칸이 0이면 참을 만한 근육통입니다.`,
  },
  {
    id: 'wa-clean-2',
    on: 'clean',
    fits: (c) => c.oppOnTarget <= 1,
    headline: (c) => `${c.opp}전 ${tight(c.score)}, ${c.club} 골키퍼는 심심했다`,
    body: (c) =>
      `${josa(c.opp, '이/가')} 골문 안으로 보낸 슈팅은 ${c.oppOnTarget === 0 ? '하나도 없습니다' : '딱 하나입니다'}. ${c.club} 골키퍼의 장갑은 경기 전과 크게 다르지 않은 상태로 가방에 들어갔습니다.`,
  },
  {
    id: 'wa-clean-3',
    on: 'clean',
    fits: (c) => noOwnGoal(c) && scorers(c).length <= 4,
    headline: (c) => `실점 칸은 비워 뒀다, ${c.club} ${tight(c.score)} ${c.opp}`,
    body: (c) =>
      `기록지에서 ${c.opp} 득점자를 적는 줄은 끝까지 깨끗했습니다. ${c.club} 쪽 줄에는 ${scorers(c).join(', ')}의 이름이 들어갔습니다.`,
  },
  {
    id: 'wa-clean-4',
    on: 'clean',
    fits: (c) => c.us === 1 && noOwnGoal(c),
    headline: (c) => `${c.opp}전 ${tight(c.score)}, 한 골이면 됐다`,
    body: (c) =>
      `골이 적은 날에는 수비수 평점부터 찾아보게 됩니다. ${josa(c.opp, '을/를')} 무득점으로 묶은 ${josa(c.club, '은/는')} 한 골만 넣고도 이겼습니다.`,
  },
  {
    id: 'wa-clean-5',
    on: 'clean',
    fits: (c) => c.venue === 'away' && noOwnGoal(c),
    headline: (c) => `${c.opp} 원정 ${tight(c.score)}, 문 잠그고 나왔다`,
    body: (c) =>
      `상대 홈 팬들이 준비한 골 세리머니는 다음으로 미뤄졌습니다. ${josa(c.club, '이/가')} ${c.us}골을 넣는 동안 ${c.opp}의 득점은 0에서 움직이지 않았습니다.`,
  },
  {
    id: 'wa-clean-6',
    on: 'clean',
    fits: (c) => c.venue === 'home' && c.oppShots >= 3,
    headline: (c) => `안방 문은 잠겨 있었다, ${c.opp}전 ${tight(c.score)}`,
    body: (c) =>
      `${josa(c.opp, '이/가')} 슈팅 ${c.oppShots}개를 때리는 동안에도 ${c.club}의 골문은 열리지 않았습니다. 손님에게 한 골도 내주지 않은 홈경기입니다.`,
  },
  {
    id: 'wa-clean-7',
    on: 'clean',
    fits: noOwnGoal,
    headline: (c) => `공격수도 수비수도 불만 없는 ${c.opp}전 ${tight(c.score)}`,
    body: (c) =>
      `앞줄 선수는 넣은 골을 세고 뒷줄 선수는 0을 셉니다. ${c.club}에서는 두 줄이 같이 웃을 수 있는 점수가 나왔습니다.`,
  },
  {
    id: 'wa-clean-8',
    on: 'clean',
    headline: (c) => `${c.club} 무실점, 수비수들이 어깨 펴는 날`,
    body: (c) =>
      `이런 경기 뒤에는 수비수들의 목소리가 커지는 법입니다. ${c.opp}에 한 골도 주지 않고 ${by(c)} 이겼으니 이번 주는 들어 줄 만합니다.`,
  },
  /* ---------------------------------------------------------------- hat */
  {
    id: 'wa-hat-1',
    on: 'hat',
    fits: (c) => c.result === 'W',
    headline: (c) => `${isHat(c) ? '해트트릭' : `한 경기 ${c.hat!.goals}골`} ${c.hat!.name}, ${c.opp}전 공은 집으로 간다`,
    body: (c) =>
      `해트트릭을 한 선수는 그 경기에 쓴 공을 챙겨 갑니다. ${c.hat!.name}의 공에는 ${c.hat!.minutes.map(at).join(', ')}, 그리고 ${tight(c.score)} 승리라고 적어 두면 됩니다.`,
  },
  {
    id: 'wa-hat-2',
    on: 'hat',
    fits: (c) => c.hat!.goals === 3,
    headline: (c) => `시간은 셋, 이름은 하나… ${c.hat!.name} 해트트릭`,
    body: (c) =>
      `${c.opp}전 기록지에서 ${c.hat!.minutes.map(at).join(', ')} 옆에는 모두 같은 이름이 적혀 있습니다. ${josa(c.hat!.name, '이/가')} 그 세 골의 주인이고, 경기는 ${outcome(c)}로 끝났습니다.`,
  },
  {
    id: 'wa-hat-3',
    on: 'hat',
    fits: (c) => c.result === 'W' && c.us - c.hat!.goals <= c.them,
    headline: (c) => `${c.opp}, ${c.hat!.name} 한 명을 못 막았다`,
    body: (c) =>
      `막아야 할 사람은 한 명이었고 그 한 명이 ${c.hat!.goals}골을 넣었습니다. 그 골들을 지우고 다시 계산하면 ${c.club}의 ${tight(c.score)} 승리는 없던 일이 됩니다.`,
  },
  {
    id: 'wa-hat-4',
    on: 'hat',
    fits: (c) => c.result === 'W' && c.us === c.hat!.goals,
    headline: (c) => `${c.club} ${tight(c.score)} 승리, 골은 전부 ${c.hat!.name}`,
    body: (c) =>
      `동료들의 몫은 달려가서 안아 주는 일이었습니다. ${josa(c.hat!.name, '이/가')} ${at(c.hat!.minutes[0])}부터 ${at(c.hat!.minutes[c.hat!.minutes.length - 1])}까지 ${c.opp}전 득점을 혼자 맡았습니다.`,
  },
  {
    id: 'wa-hat-5',
    on: 'hat',
    fits: (c) => in90(c) && (c.hat!.minutes[c.hat!.minutes.length - 1] <= 45 || c.hat!.minutes[0] > 45),
    headline: (c) => `${c.hat!.minutes[0] > 45 ? '후반' : '전반'}에만 ${some(c.hat!.goals, '골')}, ${isHat(c) ? `${c.hat!.name} 해트트릭` : `혼자 넣은 ${c.hat!.name}`}`,
    body: (c) =>
      c.hat!.minutes[0] > 45
        ? `${c.opp}전은 ${outcome(c)}로 끝났고 ${c.hat!.name}의 골은 전부 후반에 나왔습니다. 하프타임까지만 해도 이 선수의 득점 칸은 비어 있었습니다.`
        : `${outcome(c)}로 끝난 경기에서 ${c.hat!.name}의 골은 전부 전반에 나왔습니다. ${c.opp}에게는 하프타임이 조금 더 일찍 필요했습니다.`,
  },
  {
    id: 'wa-hat-6',
    on: 'hat',
    fits: (c) => c.hero !== undefined && c.hero.name === c.hat!.name && c.hero.rating < 9.95,
    headline: (c) => `${c.hat!.goals}골 넣고 평점 ${points(c.hero!.rating)}, 만점은 아니었다`,
    body: (c) =>
      `채점표는 짭니다. ${outcome(c)}로 끝난 ${c.opp}전에서 ${isHat(c) ? '해트트릭을 한' : `혼자 ${josa(some(c.hat!.goals, '골'), '을/를')} 넣은`} ${c.hat!.name}도 10점은 받지 못했습니다.`,
  },
  {
    id: 'wa-hat-7',
    on: 'hat',
    fits: (c) => c.result === 'W' && isHat(c),
    headline: (c) => `${c.hat!.name}, ${at(c.hat!.minutes[2])}에 세 번째 골`,
    body: (c) =>
      `한 경기에 두 골 넣는 선수는 제법 있어도 세 골부터는 드뭅니다. ${josa(c.hat!.name, '이/가')} 그 선을 넘은 날 ${josa(c.club, '은/는')} ${josa(c.opp, '을/를')} ${by(c)} 이겼습니다.`,
  },
  {
    id: 'wa-hat-8',
    on: 'hat',
    headline: (c) => `기록원이 같은 이름을 ${some(c.hat!.goals, '번')} 적었다`,
    body: (c) =>
      `${c.hat!.name}의 이름은 한 번만 쓰고 아래 칸은 합쳐도 됐을 겁니다. ${outcome(c)}로 끝난 ${c.opp}전에서 혼자 넣은 골이 ${c.hat!.goals}개입니다.`,
  },
  /* ---------------------------------------------------------------- brace */
  {
    id: 'wa-brace-1',
    on: 'brace',
    fits: (c) => c.us === 2 && c.brace!.minutes[0] !== c.brace!.minutes[1],
    headline: (c) => `${c.club}의 두 골, 넣은 사람은 ${c.brace!.name} 하나`,
    body: (c) =>
      `${josa(c.brace!.name, '이/가')} ${at(c.brace!.minutes[0])}, ${at(c.brace!.minutes[1])}에 넣은 골이 ${c.club} 득점의 전부입니다. ${josa(c.opp, '을/를')} ${by(c)} 이기는 데 더 필요하지도 않았습니다.`,
  },
  {
    id: 'wa-brace-2',
    on: 'brace',
    fits: (c) =>
      c.brace!.minutes[1] > c.brace!.minutes[0] &&
      c.brace!.minutes[1] - c.brace!.minutes[0] <= 12 &&
      ![...c.goals, ...c.oppGoals].some((g) => g.name !== c.brace!.name && g.minute >= c.brace!.minutes[0] && g.minute <= c.brace!.minutes[1]),
    headline: (c) => `${c.brace!.name}, ${at(c.brace!.minutes[0])} 넣고 ${at(c.brace!.minutes[1])} 또 넣었다`,
    body: (c) =>
      `축하 인사를 다 받기도 전에 ${josa(c.brace!.name, '이/가')} 다시 골문 앞에 있었습니다. ${josa(c.opp, '은/는')} 같은 선수에게 연달아 두 번 당했고 경기는 ${by(c)} 끝났습니다.`,
  },
  {
    id: 'wa-brace-3',
    on: 'brace',
    fits: (c) => c.brace!.minutes[0] <= 45 && c.brace!.minutes[1] > 45 && in90(c),
    headline: (c) => `전반에 하나, 후반에 하나… ${c.brace!.name} 멀티골`,
    body: (c) =>
      `${josa(c.brace!.name, '은/는')} ${josa(c.opp, '을/를')} ${by(c)} 이긴 날 ${josa(at(c.brace!.minutes[0]), '과/와')} ${at(c.brace!.minutes[1])}에 골을 나눠 넣었습니다. 어느 쪽 골대 뒤에 앉은 팬이든 한 번은 눈앞에서 본 셈입니다.`,
  },
  {
    id: 'wa-brace-4',
    on: 'brace',
    fits: (c) => c.hero !== undefined && c.hero.name === c.brace!.name && c.hero.assists >= 1,
    headline: (c) => `두 골에 도움까지, ${c.brace!.name} 쉴 틈 없던 ${c.opp}전`,
    body: (c) =>
      `${c.brace!.name}의 기록은 ${lineOf(c.hero!.goals, c.hero!.assists)}, 평점 ${points(c.hero!.rating)}입니다. ${by(c)} 이긴 ${c.club} 기록지에서 이 이름이 안 적힌 칸을 찾는 편이 빠릅니다.`,
  },
  {
    id: 'wa-brace-5',
    on: 'brace',
    fits: (c) => c.hero !== undefined && c.hero.name === c.brace!.name && !c.hero.isGk && c.hero.positionWord !== '공격수',
    headline: (c) => `${c.hero!.positionWord} ${c.brace!.name}, 공격수처럼 두 골`,
    body: (c) =>
      `선수 명단에 적힌 ${c.brace!.name}의 자리는 ${c.hero!.positionWord}입니다. ${by(c)} 이긴 ${c.opp}전 득점란만 본 사람이라면 명단에 오타가 났다고 신고할 만합니다.`,
  },
  {
    id: 'wa-brace-6',
    on: 'brace',
    fits: (c) => c.hero !== undefined && c.hero.name === c.brace!.name && c.hero.age >= 31 && c.brace!.minutes[0] !== c.brace!.minutes[1],
    headline: (c) => `${c.hero!.age}세 ${c.brace!.name} 두 골, 기록지엔 나이 칸이 없다`,
    body: (c) =>
      `생일 케이크에 꽂는 초가 늘어도 골문까지의 거리는 그대로입니다. ${josa(c.opp, '을/를')} ${by(c)} 이긴 날 ${josa(c.brace!.name, '은/는')} ${josa(at(c.brace!.minutes[0]), '과/와')} ${at(c.brace!.minutes[1])}에 골을 넣었습니다.`,
  },
  {
    id: 'wa-brace-7',
    on: 'brace',
    fits: (c) => c.brace!.minutes[0] !== c.brace!.minutes[1],
    headline: (c) => `유니폼 가게에 ${c.brace!.name} 재고를 물었다`,
    body: (c) =>
      `한 경기 두 골이면 등번호가 잘 팔리는 날입니다. ${c.opp}전 ${tight(c.score)} 승리를 본 손님이라면 득점 시간 ${josa(at(c.brace!.minutes[0]), '과/와')} ${josa(at(c.brace!.minutes[1]), '을/를')} 새겨 달라고 할지도 모릅니다.`,
  },
  {
    id: 'wa-brace-8',
    on: 'brace',
    headline: (c) => `${c.opp}전 ${tight(c.score)}, 두 번 놓친 이름은 ${c.brace!.name}`,
    body: (c) =>
      `한 번 당했을 때는 실수라고 할 수 있습니다. ${josa(c.brace!.name, '이/가')} 두 번째 골까지 넣은 ${at(c.brace!.minutes[1])}부터는 ${c.opp} 수비도 할 말이 없어졌습니다.`,
  },
  {
    id: 'wa-brace-9',
    on: 'brace',
    fits: (c) => c.brace!.minutes[1] >= 78 && c.brace!.minutes[0] <= 70,
    headline: (c) => `${c.brace!.name}, ${at(c.brace!.minutes[1])}에 하나 더`,
    body: (c) =>
      `${at(c.brace!.minutes[0])}에 골을 넣은 선수가 ${at(c.brace!.minutes[1])}에 또 나타났습니다. ${josa(c.opp, '은/는')} 그 사이 시간을 다 쓰고도 ${c.brace!.name} 막는 법을 찾지 못했고, ${josa(c.club, '이/가')} ${by(c)} 이겼습니다.`,
  },
  /* ---------------------------------------------------------------- quick */
  {
    id: 'wa-quick-1',
    on: 'quick',
    fits: (c) => c.quick![0] !== c.quick![1] && isClean(quickPair(c)),
    headline: (c) => `컵라면 익을 시간에 두 골, ${c.opp}전 ${tight(c.score)} 승리`,
    body: (c) =>
      `${josa(c.club, '은/는')} ${at(c.quick![0])}에 한 골, ${at(c.quick![1])}에 또 한 골을 넣었습니다. 컵라면에 물을 붓고 기다리던 ${c.opp} 팬은 뚜껑을 열기도 전에 두 골을 내준 점수판을 봤습니다.`,
  },
  {
    id: 'wa-quick-2',
    on: 'quick',
    fits: (c) => !c.oppGoals.some((g) => g.minute >= c.quick![0] && g.minute <= c.quick![1]) && isClean(quickPair(c)),
    headline: (c) => `${c.opp}, 정신 차리기도 전에 한 골 더 내줬다`,
    body: (c) =>
      `공을 센터서클에 다시 놓은 지 얼마 지나지 않아 또 골이 나왔습니다. ${at(c.quick![0])}부터 연달아 두 골을 넣은 ${josa(c.club, '이/가')} ${josa(c.opp, '을/를')} ${by(c)} 이겼습니다.`,
  },
  {
    id: 'wa-quick-3',
    on: 'quick',
    headline: (c) => `냉장고 다녀온 사람은 한 골만 봤다, ${c.club} 두 골`,
    body: (c) =>
      `물 한 잔 꺼내 오는 사이에 점수가 또 바뀌었습니다. ${at(c.quick![0])}쯤 자리를 비운 사람은 ${tight(c.score)} 승리로 끝난 ${c.opp}전 하이라이트에서 빠진 골을 찾아야 합니다.`,
  },
  {
    id: 'wa-quick-4',
    on: 'quick',
    fits: (c) => {
      const [a, b] = quickPair(c);
      return !a.ownGoal && !b.ownGoal && a.name !== b.name;
    },
    headline: (c) => `${quickPair(c)[0].name} 넣자마자 ${quickPair(c)[1].name}도 넣었다`,
    body: (c) => {
      const [a, b] = quickPair(c);
      return `해설자가 ${a.name}의 이름을 다 부르기도 전에 ${josa(b.name, '을/를')} 불러야 했습니다. ${at(a.minute)}부터 잇달아 골을 내준 ${c.opp}전은 ${tight(c.score)} ${c.club} 승리로 끝났습니다.`;
    },
  },
  /* ---------------------------------------------------------------- win_run */
  {
    id: 'wa-win_run-1',
    on: 'win_run',
    fits: (c) => c.winRun < c.round,
    headline: (c) => `${c.club} 리그 ${c.winRun}연승, ${c.opp}도 끊지 못했다`,
    body: (c) =>
      `마지막으로 이기지 못한 리그 경기를 찾으려면 일정표를 ${some(c.winRun, '줄')} 넘겨야 합니다. ${josa(c.club, '은/는')} ${c.opp}전도 ${by(c)} 이기고 그 줄을 하나 더 늘렸습니다.`,
  },
  {
    id: 'wa-win_run-2',
    on: 'win_run',
    headline: (c) => `리그 연승 도장 ${c.winRun}개째, ${c.opp}전 ${tight(c.score)}`,
    body: (c) =>
      `커피 쿠폰이라면 도장이 ${c.winRun}개 찍힌 셈입니다. ${josa(c.club, '이/가')} 그 리그 ${c.winRun}경기에서 모은 승점만 ${c.winRun * 3}점입니다.`,
  },
  {
    id: 'wa-win_run-3',
    on: 'win_run',
    fits: (c) => c.rank !== undefined && c.rank > 1 && c.rank <= 6 && (c.topGap ?? 0) >= 1 && c.topGap! <= Math.min(15, c.left * 3),
    headline: (c) => `리그 ${c.winRun}연승 ${c.club}, 순위표 ${c.rank}위에 섰다`,
    body: (c) =>
      `최근 리그 경기를 모두 이긴 ${josa(c.club, '이/가')} ${c.rank}위에 있습니다. ${c.opp}전 ${tight(c.score)} 승리까지 더한 지금 선두와의 승점 차는 ${c.topGap}점입니다.`,
  },
  {
    id: 'wa-win_run-4',
    on: 'win_run',
    fits: (c) => c.rank === 1 && c.climbed === 0 && c.left > 0,
    headline: (c) => `선두가 쉬지 않는다, ${c.club} 리그 ${c.winRun}연승`,
    body: (c) =>
      `쫓는 팀들은 1위가 한 번쯤 넘어지기를 기다립니다. ${josa(c.opp, '이/가')} 그 일을 해 줄 차례였지만 ${josa(c.club, '은/는')} ${by(c)} 지나갔습니다.`,
  },
  {
    id: 'wa-win_run-5',
    on: 'win_run',
    fits: (c) => c.nextUp !== undefined,
    headline: (c) => `리그 ${c.winRun}연승 다음 칸에 적힌 이름, ${c.nextUp!.opp}`,
    body: (c) =>
      `${c.opp}전 ${tight(c.score)} 승리까지 리그에서 ${c.winRun}번을 내리 이겼으니 다음 숫자도 궁금해집니다. 답은 ${josa(c.nextUp!.opp, '과/와')} 만나는 다음 라운드에 나옵니다.`,
  },
  {
    id: 'wa-win_run-6',
    on: 'win_run',
    fits: (c) => c.winRun >= 5,
    headline: (c) => `또 이겼다, ${c.club} 리그 ${c.winRun}연승`,
    body: (c) =>
      `이겼다는 문자에 돌아오는 답장이 짧아질 때가 됐습니다. ${c.opp}전 ${tight(c.score)} 소식에 놀란 사람이 있다면 최근 리그 ${c.winRun}경기를 못 본 사람입니다.`,
  },
  {
    id: 'wa-win_run-7',
    on: 'win_run',
    headline: (c) => `리그 결과 칸에 '승'만 ${c.winRun}개, ${c.club}`,
    body: (c) =>
      `${c.club}의 최근 리그 결과를 옮겨 적는 일은 쉽습니다. 승을 ${c.winRun}번 쓰고, 맨 끝 칸 옆에 ${c.opp}전 ${josa(tight(c.score), '이라/라')}고 덧붙이면 됩니다.`,
  },
  {
    id: 'wa-win_run-8',
    on: 'win_run',
    fits: (c) => c.tier === 'small',
    headline: (c) => `작은 구단 ${c.club}, ${josa(c.opp, '을/를')} 넘어 리그 ${c.winRun}연승`,
    body: (c) =>
      `살림은 작아도 이기면 똑같이 3점씩 받습니다. ${josa(c.opp, '을/를')} ${by(c)} 이긴 ${josa(c.club, '은/는')} 그 3점을 리그 ${c.winRun}경기 연속으로 챙겨 ${c.rank}위에 있습니다.`,
  },
  {
    id: 'wa-win_run-9',
    on: 'win_run',
    fits: (c) => c.winRun === c.round,
    headline: (c) => `리그 개막 ${c.winRun}연승, ${c.club} 만점 승점표`,
    body: (c) =>
      `받을 수 있는 승점을 하나도 흘리지 않았습니다. ${c.stage}까지 ${josa(c.club, '이/가')} 모은 승점은 ${c.points}점, ${c.opp}전 ${tight(c.score)} 승리로 받은 3점도 그 안에 있습니다.`,
  },
  /* ---------------------------------------------------------------- unbeaten (a draw keeps it alive too) */
  {
    id: 'wa-unbeaten-1',
    on: 'unbeaten',
    fits: (c) => c.unbeatenRun < c.round,
    headline: (c) => `리그에서 ${c.unbeatenRun}경기째 지지 않았다, ${c.club} 무패 행진`,
    body: (c) =>
      `${josa(c.club, '이/가')} 리그에서 마지막으로 진 날은 달력을 한참 넘겨야 나옵니다. ${c.opp}전도 ${outcome(c)}로 끝나 지지 않은 날이 하나 더 늘었습니다.`,
  },
  {
    id: 'wa-unbeaten-2',
    on: 'unbeaten',
    fits: (c) => c.unbeatenRun === c.round && c.left >= 1,
    headline: (c) => `개막하고 리그 ${c.unbeatenRun}경기, 아직 지지 않았다`,
    body: (c) =>
      `${c.opp}전은 ${outcome(c)}로 끝났습니다. ${c.stage}까지 치르는 동안 ${josa(c.club, '이/가')} 리그에서 진 경기는 아직 없습니다.`,
  },
  {
    id: 'wa-unbeaten-3',
    on: 'unbeaten',
    fits: (c) => c.result === 'W' && c.winRun >= 2 && c.winRun < c.unbeatenRun,
    headline: (c) => `비기거나 이기거나, ${c.club} 리그 ${c.unbeatenRun}경기 무패`,
    body: (c) =>
      `${josa(c.opp, '을/를')} ${by(c)} 이기면서 리그 무패가 ${c.unbeatenRun}경기로 늘었습니다. 이긴 날과 비긴 날을 섞어 쌓은 숫자입니다.`,
  },
  {
    id: 'wa-unbeaten-4',
    on: 'unbeaten',
    fits: (c) => c.nextUp !== undefined,
    headline: (c) => `리그 무패 ${c.unbeatenRun}경기, 다음 차례는 ${c.nextUp!.opp}`,
    body: (c) =>
      `${josa(c.club, '은/는')} ${c.opp}전도 ${outcome(c)}로 마쳤습니다. 리그 무패 숫자가 하나 더 늘지 거기서 멈출지는 다음 라운드 ${c.nextUp!.opp}전에서 정해집니다.`,
  },
  {
    id: 'wa-unbeaten-5',
    on: 'unbeaten',
    fits: (c) => c.rank !== undefined && c.rank >= 2 && c.rank <= 10,
    headline: (c) => `지지 않는 ${c.club}, 리그 ${c.unbeatenRun}경기 무패로 ${c.rank}위`,
    body: (c) =>
      `지지 않으면 순위표는 천천히라도 따라옵니다. ${c.opp}전 ${outcome(c)}까지 더한 ${c.club}의 승점은 ${c.points}점, 자리는 ${c.rank}위입니다.`,
  },
  /* ---------------------------------------------------------------- upset_for */
  {
    id: 'wa-upset_for-1',
    on: 'upset_for',
    headline: (c) => `예상표를 구겼다, ${c.club} ${tight(c.score)} ${c.opp}`,
    body: (c) =>
      `킥오프 전이라면 다들 ${c.opp} 쪽에 동그라미를 쳤을 경기입니다. 끝나고 보니 동그라미는 ${c.club} 옆에 있어야 했습니다.`,
  },
  {
    id: 'wa-upset_for-2',
    on: 'upset_for',
    fits: (c) => inLeague(c) && c.round >= 6 && c.oppRank !== undefined && c.rank! - c.oppRank >= 4,
    headline: (c) => `${c.rank}위가 ${c.oppRank}위를 잡았다, ${c.club} 이변`,
    body: (c) =>
      `순위표에서 ${josa(c.opp, '을/를')} 찾으려면 ${c.club}보다 ${some(c.rank! - c.oppRank!, '줄')} 위를 봐야 합니다. 맞대결에서는 아래쪽에 있던 팀이 ${by(c)} 이겼습니다.`,
  },
  {
    id: 'wa-upset_for-3',
    on: 'upset_for',
    fits: (c) => c.us - c.them === 1,
    headline: (c) => `대어 ${c.opp}, 한 골 차로 낚았다`,
    body: (c) =>
      `큰 고기일수록 낚싯줄이 팽팽한 법입니다. ${josa(c.club, '은/는')} ${tight(c.score)} 한 골 차로 버텼고 줄은 끝내 끊어지지 않았습니다.`,
  },
  {
    id: 'wa-upset_for-4',
    on: 'upset_for',
    fits: (c) => c.them === 0,
    headline: (c) => `이변에 무실점까지, ${c.club} ${tight(c.score)} ${c.opp}`,
    body: (c) =>
      `센 상대를 이기는 일과 센 상대에게 한 골도 안 주는 일은 따로 해도 어렵습니다. ${josa(c.club, '은/는')} ${c.opp}전에서 두 가지를 한꺼번에 했습니다.`,
  },
  {
    id: 'wa-upset_for-5',
    on: 'upset_for',
    fits: (c) => c.shots < c.oppShots,
    headline: (c) => `슈팅 ${c.shots}개로 ${josa(c.opp, '을/를')} 잡았다, 점수는 ${tight(c.score)}`,
    body: (c) =>
      `${josa(c.opp, '이/가')} 슈팅 ${c.oppShots}개를 때릴 때 ${josa(c.club, '은/는')} ${c.shots}개만 때렸습니다. 센 상대를 이기는 데 슈팅 수까지 앞설 필요는 없었습니다.`,
  },
  {
    id: 'wa-upset_for-6',
    on: 'upset_for',
    fits: (c) => c.venue === 'away' && noOwnGoal(c),
    headline: (c) => `${c.opp} 원정에서 이변, ${c.club} ${tight(c.score)}`,
    body: (c) =>
      `상대 홈팬들은 편하게 볼 생각으로 자리에 앉았을 겁니다. ${josa(c.club, '은/는')} ${c.us}골을 넣어 그 계획을 망쳐 놓고 돌아왔습니다.`,
  },
  {
    id: 'wa-upset_for-7',
    on: 'upset_for',
    fits: (c) => c.hero !== undefined && c.hero.isMom,
    headline: (c) => `${c.opp} 잡은 날의 이름, ${c.hero!.name}`,
    body: (c) =>
      `이변에는 꼭 한 명씩 이름이 남습니다. ${josa(c.opp, '을/를')} ${by(c)} 이긴 날에는 평점 ${josa(points(c.hero!.rating), '으로/로')} 최우수 선수에 뽑힌 ${c.club}의 ${c.hero!.name}입니다.`,
  },
  {
    id: 'wa-upset_for-8',
    on: 'upset_for',
    headline: (c) => `점수를 두 번 확인했다, ${c.club} ${tight(c.score)} ${c.opp}`,
    body: (c) =>
      `잘못 적은 것이 아닙니다. ${c.stage}에서 이긴 팀은 ${c.club}, 진 팀은 ${c.opp}입니다. 편집부도 순서를 다시 확인하고 내보냈습니다.`,
  },
  /* ---------------------------------------------------------------- first_goal (a draw will do) */
  {
    id: 'wa-first_goal-1',
    on: 'first_goal',
    headline: (c) => `${c.firstGoal!.name}, ${c.club} 유니폼 입고 첫 골`,
    body: (c) =>
      `기다리던 골은 ${c.opp}전 ${at(c.firstGoal!.minute)}에 나왔습니다. ${c.club}에서 ${c.firstGoal!.name}의 득점 기록은 이 골부터 시작이고, 경기는 ${outcome(c)}로 끝났습니다.`,
  },
  {
    id: 'wa-first_goal-2',
    on: 'first_goal',
    fits: (c) => c.firstGoal!.age > 0 && c.firstGoal!.age <= 21,
    headline: (c) => `${c.firstGoal!.age}세 ${c.firstGoal!.name}, ${c.club}에서 첫 골`,
    body: (c) =>
      `첫 골을 넣은 공은 챙겨 가는 선수가 많습니다. ${at(c.firstGoal!.minute)}에 골을 넣은 ${c.firstGoal!.name}도 ${outcome(c)}로 끝난 ${c.opp}전 공을 둘 자리를 방에 비워 둬야 합니다.`,
  },
  {
    id: 'wa-first_goal-3',
    on: 'first_goal',
    fits: (c) => c.firstGoal!.homegrown,
    headline: (c) => `유스 출신 ${c.firstGoal!.name}, 1군에서 첫 골`,
    body: (c) =>
      `유스 구장에서 뛰던 선수가 이제 1군 경기에서도 골을 넣었습니다. ${c.opp}전은 ${outcome(c)}로 끝났고, ${at(c.firstGoal!.minute)} 골 소식에 ${c.club} 유스 코치들의 전화기가 바빠졌을 겁니다.`,
  },
  {
    id: 'wa-first_goal-4',
    on: 'first_goal',
    fits: (c) => c.firstGoal!.age >= 30,
    headline: (c) => `${c.firstGoal!.age}세에도 첫 골은 첫 골, ${c.firstGoal!.name}`,
    body: (c) =>
      `나이가 몇이든 새 유니폼을 입으면 득점 기록은 0부터 다시 셉니다. ${josa(c.firstGoal!.name, '은/는')} ${c.opp}전 ${at(c.firstGoal!.minute)}에 그 숫자를 바꿨고, 경기는 ${outcome(c)}로 끝났습니다.`,
  },
  {
    id: 'wa-first_goal-5',
    on: 'first_goal',
    fits: (c) => c.us - c.them === 1 && hadLastWord(c) && last(c).name === c.firstGoal!.name && last(c).minute === c.firstGoal!.minute,
    headline: (c) => `첫 골이 결승골, ${c.firstGoal!.name} ${at(c.firstGoal!.minute)}`,
    body: (c) =>
      `첫 골은 언제 넣어도 기억에 남는데 ${c.firstGoal!.name}의 첫 골은 승부까지 정했습니다. ${at(c.firstGoal!.minute)}에 넣은 골로 ${josa(c.club, '이/가')} ${josa(c.opp, '을/를')} ${by(c)} 이겼습니다.`,
  },
  {
    id: 'wa-first_goal-6',
    on: 'first_goal',
    fits: (c) => c.brace?.name === c.firstGoal!.name && c.brace.minutes[0] !== c.brace.minutes[1],
    headline: (c) => `첫 골 넣고 하나 더, 몰아서 푼 ${c.firstGoal!.name}`,
    body: (c) =>
      `${c.club}에서 골이 없던 선수가 ${outcome(c)}로 끝난 ${c.opp}전에서 두 골을 넣었습니다. ${josa(c.firstGoal!.name, '은/는')} ${josa(at(c.brace!.minutes[0]), '과/와')} ${at(c.brace!.minutes[1])}에 밀린 숙제를 한꺼번에 냈습니다.`,
  },
  {
    id: 'wa-first_goal-7',
    on: 'first_goal',
    headline: (c) => `${c.club} 득점자 명단에 새 이름, ${c.firstGoal!.name}`,
    body: (c) =>
      `${c.opp}전 ${at(c.firstGoal!.minute)}, ${c.firstGoal!.name}의 ${c.club} 첫 골이 나왔습니다. 득점자 명단에 한 줄이 늘었고 경기는 ${outcome(c)}로 끝났습니다.`,
  },
  /* ---------------------------------------------------------------- debut (whatever the result) */
  {
    id: 'wa-debut-1',
    on: 'debut',
    headline: (c) => `${c.debut!.age}세 ${c.debut!.name}, ${c.club} 1군 데뷔`,
    body: (c) =>
      `유스에서 올라온 ${josa(c.debut!.name, '이/가')} ${outcome(c)}로 끝난 ${c.opp}전에서 1군 첫 경기를 치렀습니다. 1군에서 처음 받아 본 평점은 ${points(c.debut!.rating)}입니다.`,
  },
  {
    id: 'wa-debut-2',
    on: 'debut',
    headline: (c) => `유스 ${c.debut!.name}의 첫 출근, ${c.opp}전 ${tight(c.score)}`,
    body: (c) =>
      `명단에 이름을 올리는 일과 잔디를 밟는 일은 다릅니다. ${c.club}의 ${c.debut!.age}세 ${josa(c.debut!.name, '은/는')} 이제 둘 다 해 본 선수입니다.`,
  },
  {
    id: 'wa-debut-3',
    on: 'debut',
    fits: (c) => c.debut!.rating >= 7,
    headline: (c) => `데뷔전 평점 ${points(c.debut!.rating)}, ${c.debut!.name} 첫 시험 통과`,
    body: (c) =>
      `첫 경기에서 이 평점을 받는 ${c.debut!.age}세는 흔하지 않습니다. ${c.club} 유스 코치라면 ${outcome(c)}로 끝난 ${c.opp}전 기록지를 한 장 복사해 둘 만합니다.`,
  },
  {
    id: 'wa-debut-4',
    on: 'debut',
    fits: (c) => c.debut!.rating < 7,
    headline: (c) => `${c.debut!.name} 데뷔, 평점 ${josa(points(c.debut!.rating), '은/는')} 접어 둬도 된다`,
    body: (c) =>
      `첫 경기 숫자는 연필로 적어 두면 됩니다. ${outcome(c)}로 끝난 ${c.opp}전에서 유스 출신 ${c.debut!.age}세가 ${c.club} 1군 경기를 뛰었다는 것만 볼펜으로 적습니다.`,
  },
  /* ---------------------------------------------------------------- keeper */
  {
    id: 'wa-keeper-1',
    on: 'keeper',
    fits: (c) => c.result === 'W',
    headline: (c) => `${c.keeper!.name} 선방 ${c.keeper!.saves}개, ${c.opp}전 ${tight(c.score)} 승리`,
    body: (c) =>
      `${c.opp}의 유효슈팅 ${c.oppOnTarget}개 ${c.keeper!.saves === c.oppOnTarget ? '모두' : `가운데 ${c.keeper!.saves}개가`} ${c.keeper!.name}에게 막혔습니다. 장갑을 벗은 손바닥은 한동안 얼얼했을 겁니다.`,
  },
  {
    id: 'wa-keeper-2',
    on: 'keeper',
    fits: (c) => c.result === 'W' && c.us - c.them === 1,
    headline: (c) => `한 골 차 승리 뒤에 ${josa(c.keeper!.name, '이/가')} 있었다`,
    body: (c) =>
      `${by(c)} 이긴 ${josa(c.club, '과/와')} ${c.opp} 사이는 한 골, ${josa(c.keeper!.name, '이/가')} 막은 공은 ${c.keeper!.saves}개입니다. 누가 저녁을 얻어먹어야 하는지는 계산할 것도 없습니다.`,
  },
  {
    id: 'wa-keeper-3',
    on: 'keeper',
    fits: (c) => c.result === 'W' && c.them === 0 && c.keeper!.saves === c.oppOnTarget,
    headline: (c) => `${c.opp} 유효슈팅 ${c.oppOnTarget}개, ${josa(c.keeper!.name, '이/가')} 다 막았다`,
    body: (c) =>
      `${josa(c.club, '이/가')} ${by(c)} 이긴 날, 골문으로 날아온 공 ${c.oppOnTarget}개 중에 ${josa(c.keeper!.name, '을/를')} 지나간 것은 없습니다. ${c.opp} 공격수들은 골대 크기를 다시 재 보고 싶었을 겁니다.`,
  },
  {
    id: 'wa-keeper-4',
    on: 'keeper',
    fits: (c) => c.result === 'W' && c.keeper!.rating >= 7.8,
    headline: (c) => `골키퍼 평점이 ${points(c.keeper!.rating)}, ${c.keeper!.name} 바빴던 날`,
    body: (c) =>
      `골키퍼 이름은 조용한 날에는 잘 불리지 않습니다. ${by(c)} 이긴 ${c.opp}전에서는 선방이 ${c.keeper!.saves}개 나왔고 ${c.club} 팬들은 ${josa(c.keeper!.name, '을/를')} 그만큼 불렀습니다.`,
  },
  {
    id: 'wa-keeper-5',
    on: 'keeper',
    fits: (c) => c.result === 'W' && c.them >= 1 && c.us - c.them <= 2,
    headline: (c) => `${c.them}골 내주고 ${c.keeper!.saves}개 막았다, ${c.keeper!.name}`,
    body: (c) =>
      `실점 숫자만 보고 골키퍼를 나무라기는 어렵습니다. ${josa(c.keeper!.name, '이/가')} 막은 ${c.keeper!.saves}개 중 몇 개만 들어갔어도 ${c.opp}전 ${tight(c.score)} 승리는 없었습니다.`,
  },
  {
    id: 'wa-keeper-6',
    on: 'keeper',
    fits: (c) => c.result === 'W' && c.us - c.them >= 2,
    headline: (c) => `${c.opp}전 점수는 넉넉, ${c.keeper!.name} 손은 바빴다`,
    body: (c) =>
      `${josa(c.opp, '을/를')} ${by(c)} 이긴 경기에서도 골키퍼는 선방 ${c.keeper!.saves}개를 기록했습니다. 점수만 보고 편한 경기였다고 하면 ${josa(c.keeper!.name, '이/가')} 서운해할 겁니다.`,
  },
  /* ------------------------------------------------------------- a league season without a defeat */
  {
    id: 'wa-unbeaten-6',
    on: 'unbeaten',
    fits: (c) => neverBeaten(c) && c.left === 0,
    headline: (c) => `${c.club}, 리그 ${c.round}경기를 한 번도 지지 않고 마쳤다`,
    body: (c) =>
      `마지막 상대 ${c.opp}전도 ${outcome(c)}로 끝났습니다. 개막전부터 최종 라운드까지 순위표에서 ${c.club}의 패배 칸은 끝까지 0이었습니다.`,
  },
  {
    id: 'wa-unbeaten-7',
    on: 'unbeaten',
    fits: (c) => neverBeaten(c) && c.left >= 1,
    headline: (c) => `${c.round}라운드가 끝나도 패배는 0, ${c.club}`,
    body: (c) =>
      `${c.opp}전까지 이번 시즌 리그에서 ${josa(c.club, '을/를')} 이긴 팀은 하나도 없습니다. 남은 ${c.left}경기도 이렇게 버티면 리그를 무패로 마칩니다.`,
  },
  {
    id: 'wa-unbeaten-8',
    on: 'unbeaten',
    fits: (c) => neverBeaten(c) && c.left >= 1 && c.left <= 14,
    headline: (c) => `무패 리그까지 ${c.left}경기, 누가 ${josa(c.club, '을/를')} 멈출까`,
    body: (c) =>
      `${c.opp}전을 ${outcome(c)}로 마쳐 개막부터 이어 온 무패가 리그 ${c.round}경기가 됐습니다. 앞으로 만날 팀은 저마다 첫 패배를 안긴 팀이 되고 싶을 겁니다.`,
  },
  {
    id: 'wa-unbeaten-9',
    on: 'unbeaten',
    fits: (c) => neverBeaten(c) && c.left >= 1 && c.result === 'D',
    headline: (c) => `이기지 못한 날에도 지지는 않는다, ${c.club} 리그 ${c.round}경기 무패`,
    body: (c) =>
      `${josa(c.opp, '과/와')} ${josa(tight(c.score), '으로/로')} 비겼습니다. 승점 두 점은 아쉽지만 개막 뒤로 리그에서 진 날이 없다는 기록은 그대로입니다.`,
  },
  {
    id: 'wa-unbeaten-10',
    on: 'unbeaten',
    fits: (c) => neverBeaten(c) && c.left === 0,
    headline: (c) => `무패로 끝난 리그, ${c.club}의 이번 시즌`,
    body: (c) =>
      `${c.opp}전 ${outcome(c)}까지 더해 리그 ${c.round}경기를 다 치렀습니다. ${josa(c.club, '이/가')} 리그에서 졌다는 기사는 이번 시즌에 한 번도 나가지 않았습니다.`,
  },
  {
    id: 'wa-unbeaten-11',
    on: 'unbeaten',
    fits: (c) => neverBeaten(c) && c.left >= 1,
    headline: (c) => `${c.club} 리그 ${c.round}경기 무패, 첫 패배는 오지 않았다`,
    body: (c) =>
      `${c.opp}전 결과는 ${outcome(c)}입니다. 개막부터 치른 리그 ${c.round}경기 결과를 죽 적어 봐도 ${c.club}의 이름 옆에 '패'라는 글자는 없습니다.`,
  },
  {
    id: 'wa-unbeaten-12',
    on: 'unbeaten',
    fits: (c) => neverBeaten(c) && c.left >= 1,
    headline: (c) => `${c.round}번 나가서 한 번도 지지 않았다, ${c.club}의 리그`,
    body: (c) =>
      `${c.opp}전은 ${outcome(c)}였습니다. 개막 뒤로 리그에서 만난 어느 팀도 ${c.club}에게서 승점 3점을 가져가지 못했습니다.`,
  },
  /* ------------------------------------------------------------- a long run without a win is over */
  {
    id: 'wa-run_end-1',
    on: 'run_end',
    fits: (c) => c.ended?.winless !== undefined && lastWinRound(c) >= 1,
    headline: (c) => `${c.ended!.winless! + 1}경기 만의 리그 승리, ${c.club} ${tight(c.score)} ${c.opp}`,
    body: (c) =>
      `리그에서 ${c.ended!.winless}경기를 이기지 못하던 ${josa(c.club, '이/가')} ${c.round}라운드에서 ${josa(c.opp, '을/를')} ${by(c)} 이겼습니다. 마지막 리그 승리는 ${lastWinRound(c)}라운드였습니다.`,
  },
  {
    id: 'wa-run_end-2',
    on: 'run_end',
    fits: (c) => c.ended?.winless !== undefined && lastWinRound(c) <= 0,
    headline: (c) => `개막 ${c.round}경기 만에, ${c.club} 이번 시즌 리그 첫 승`,
    body: (c) =>
      `리그에서 이기는 데 ${c.round}라운드까지 걸렸습니다. ${josa(c.opp, '을/를')} ${by(c)} 꺾으면서 0이던 승 칸이 1로 바뀌었고, 승점은 ${c.points}점이 됐습니다.`,
  },
  {
    id: 'wa-run_end-3',
    on: 'run_end',
    fits: (c) => inLeague(c) && c.result === 'W' && lostRun(c) >= 4 && c.goals.length >= 1 && !first(c).ownGoal,
    headline: (c) => `리그 ${lostRun(c)}연패가 끝났다, ${c.opp}전 ${tight(c.score)}`,
    body: (c) =>
      `${josa(some(lostRun(c), '번'), '을/를')} 내리 지는 동안 ${c.points! - 3}점에 멈춰 있던 승점이 ${c.points}점이 됐습니다. ${c.us === 1 ? '연패를 끊은 골은' : `연패를 끊은 날 ${c.club}의 첫 골은`} ${at(first(c).minute)}에 ${josa(first(c).name, '이/가')} 넣었습니다.`,
  },
  {
    id: 'wa-run_end-4',
    on: 'run_end',
    fits: (c) => inLeague(c) && c.ended?.winless !== undefined,
    headline: (c) => `리그 무승은 ${c.ended!.winless}경기에서 끝, ${josa(c.club, '이/가')} ${josa(c.opp, '을/를')} 잡았다`,
    body: (c) =>
      `${tight(c.score)} 승리로 이기지 못한 경기를 세는 일은 끝났습니다. ${josa(c.club, '은/는')} 승점 ${c.points}점, ${c.rank}위로 ${c.round}라운드를 마쳤습니다.`,
  },
  {
    id: 'wa-run_end-5',
    on: 'run_end',
    fits: (c) => c.ended?.winless !== undefined && c.onTarget >= 1,
    headline: (c) => `리그 기사에 '이겼다'를 ${c.ended!.winless! + 1}경기 만에 쓴다, ${c.club} ${tight(c.score)}`,
    body: (c) =>
      `리그 ${c.ended!.winless}경기 동안 ${c.club} 기사에는 이겼다는 말을 쓸 수 없었습니다. ${c.opp}전에서는 유효슈팅 ${c.onTarget}개를 남기고 승점 3점을 챙겼습니다.`,
  },
  {
    id: 'wa-run_end-6',
    on: 'run_end',
    fits: (c) => c.ended?.winless !== undefined && c.trailedBy >= 1,
    headline: (c) => `지고 있던 경기에서 끝났다, 리그 무승 ${c.ended!.winless}경기`,
    body: (c) =>
      `${c.opp}에 한때 ${some(c.trailedBy, '골')} 뒤져 이기지 못한 경기가 하나 더 늘어나는 듯했습니다. ${josa(c.club, '은/는')} 그 경기를 ${by(c)} 뒤집고 승점 3점을 얻었습니다.`,
  },
  {
    id: 'wa-run_end-7',
    on: 'run_end',
    fits: (c) => c.result === 'W' && lostRun(c) >= 4,
    headline: (c) => `지는 이야기는 그만, ${c.club} 리그 ${lostRun(c)}연패 끊고 ${tight(c.score)}`,
    body: (c) =>
      `리그 기록의 최근 줄에는 '패'만 ${some(lostRun(c), '번')} 이어져 있었습니다. ${josa(c.opp, '을/를')} 만난 ${c.round}라운드, 그 아래에 '승'이 하나 적혔습니다.`,
  },
];
