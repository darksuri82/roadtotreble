import type { RivalryMomentKind } from '../../types/rivalry';
import type { MatchArticle, StoryContext, StoryExPlayer, StoryMemory, StoryRivalry } from '../../types/storyContext';
import { josa } from '../../utils/josa';
import { at, exOf, tight } from './cues';

type Test = (c: StoryContext) => boolean;
const all =
  (...tests: Test[]): Test =>
  (c) =>
    tests.every((t) => t(c));
/** A tie over two legs or a shoot-out can go against the score of the day: nobody is called happy or sad then */
const won: Test = (c) => c.result === 'W' && c.ko?.state !== 'out';
const lost: Test = (c) => c.result === 'L' && c.ko?.state !== 'adv';
const level: Test = (c) => c.result === 'D' && c.ko?.state !== 'adv' && c.ko?.state !== 'out' && c.comp !== 'cup';
const notWon: Test = (c) => lost(c) || level(c);
const clear: Test = (c) => won(c) || notWon(c);
const pointsAtStake: Test = (c) => c.ko === undefined && c.comp !== 'cup';

const COUNT = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];
/** '두 번' · '12번' */
export const times = (n: number): string => (COUNT[n] ? `${COUNT[n]} 번` : `${n}번`);
/** '첫 번째' · '세 번째' · '12번째' */
export const nth = (n: number): string => (n === 1 ? '첫 번째' : COUNT[n] ? `${COUNT[n]} 번째` : `${n}번째`);

/** '지난여름' · '이번 시즌 도중' · '한 시즌 전' · '두 시즌 전': reads well in front of any verb */
export const whenLeft = (e: StoryExPlayer): string => (e.leftWhen.startsWith('지난 시즌') ? '한 시즌 전' : e.leftWhen);

const rv = (c: StoryContext): StoryRivalry => c.rivalry!;
const now = (c: StoryContext): string => tight(c.score);
/** '3승 1패': what did not happen is left out */
const record = (r: StoryRivalry): string =>
  [r.w > 0 && `${r.w}승`, r.d > 0 && `${r.d}무`, r.l > 0 && `${r.l}패`].filter(Boolean).join(' ');

/** The last meeting ended so, and the tie it may have settled did not go the other way. In a second leg the last meeting was the first one, and that is not in `prev` */
const lastWas =
  (result: 'W' | 'L'): Test =>
  (c) =>
    c.ko?.leg !== 2 && c.rivalry?.prev?.result === result && c.rivalry.prev.settled !== (result === 'W' ? 'lost' : 'won');
/** '지난 시즌 22라운드' */
const lastTime = (c: StoryContext): string => `${rv(c).prev!.when} ${rv(c).prev!.stage}`;
const lastScore = (c: StoryContext): string => tight(rv(c).prev!.score);

/** The memory is of this kind and holds what its sentences need */
const recalls =
  (...kinds: RivalryMomentKind[]): Test =>
  (c) => {
    const m = c.rivalry?.memory;
    if (!m || !kinds.includes(m.kind)) return false;
    if (m.kind === 'hijack' || m.kind === 'betrayal') return m.player !== undefined;
    if (m.kind === 'late_win' || m.kind === 'late_loss' || m.kind === 'red') {
      return m.stage !== undefined && m.minute !== undefined && m.player !== undefined;
    }
    return m.stage !== undefined && m.score !== undefined;
  };
const mem = (c: StoryContext): StoryMemory => rv(c).memory!;
const thatDay = (c: StoryContext): string => `${mem(c).when} ${mem(c).stage}`;
const oldScore = (c: StoryContext): string => tight(mem(c).score!);
const oldGoals = (c: StoryContext): number[] => mem(c).score!.split(' - ').map(Number);
const oldMargin = (c: StoryContext): number => Math.abs(oldGoals(c)[0] - oldGoals(c)[1]);

/** Wins since the remembered day, ours and theirs; a save that did not count them proves neither 'still' nor 'again' */
const sinceW = (c: StoryContext): number => c.rivalry?.memory?.sinceW ?? 0;
const sinceL = (c: StoryContext): number => c.rivalry?.memory?.sinceL ?? 0;
const unpaid: Test = (c) => c.rivalry?.memory?.sinceW === 0;
const unanswered: Test = (c) => c.rivalry?.memory?.sinceL === 0;
const paid: Test = (c) => sinceW(c) > 0;
const answered: Test = (c) => sinceL(c) > 0;
const theirDay = recalls('ko_loss', 'heavy_loss', 'late_loss', 'collapse', 'final_loss');
const ourDay = recalls('ko_win', 'heavy_win', 'late_win', 'comeback', 'final_win');
/** There was a day to quarrel about before today */
const metBefore: Test = (c) => rv(c).p >= 2;
/** They have taken something off us: nobody quarrels with a side he has always beaten */
const hasBite: Test = (c) => rv(c).l + rv(c).d > 0;

/** A league match against the club we met in a cup or Champions League tie this season */
const afterTie =
  (...kinds: RivalryMomentKind[]): Test =>
  (c) =>
    c.comp === 'league' && recalls(...kinds)(c) && mem(c).when === '이번 시즌';

/** The first league match of the season with them went the other way: '컵에서도 리그에서도' is then no true sum of it */
const leagueHadBeen =
  (result: 'W' | 'L'): Test =>
  (c) =>
    c.before?.result === result;

/** Neighbours in the table who are not in a race for one place: the report of such a race tells the places itself */
const closeInTable: Test = (c) =>
  c.duel === undefined && c.round >= 3 && c.rank !== undefined && c.oppRank !== undefined && Math.abs(c.rank - c.oppRank) <= 3;

/** 'FA컵' from 'FA컵 결승' */
const cupOf = (m: StoryMemory): string => m.stage!.replace(/ \S+$/, '');
const cupWord = (c: StoryContext): string => (mem(c).stage!.startsWith('UCL') ? 'UCL' : '컵');

/** The score that settled a tie over two legs: '합계 3-2' · '승부차기 4-5' */
const tieScore = (c: StoryContext): string => (c.ko!.pens ? `승부차기 ${tight(c.ko!.pens)}` : `합계 ${tight(c.ko!.agg!)}`);
/** '연장 끝에 ' when it took more than ninety minutes and no shoot-out */
const afterExtraTime = (c: StoryContext): string => (c.ko?.extraTime && !c.ko.pens ? '연장 끝에 ' : '');
const settledBy = (c: StoryContext): string => `${afterExtraTime(c)}${tieScore(c)}`;
const secondLeg =
  (state: 'adv' | 'out', ...results: Array<StoryContext['result']>): Test =>
  (c) =>
    c.ko?.leg === 2 && c.ko.state === state && results.includes(c.result) && (c.ko.pens ?? c.ko.agg) !== undefined;
/** A final that went to a shoot-out */
const finalOnPens =
  (state: 'adv' | 'out'): Test =>
  (c) =>
    c.ko?.leg === 0 && c.ko.state === state && c.ko.pens !== undefined;

/** The minute of his first goal against us; an own goal of a namesake does not count */
const exMinute = (c: StoryContext): number | undefined => c.oppGoals.find((g) => !g.ownGoal && g.name === exOf(c).name)?.minute;
/** Nobody expects goals from him: his blank says nothing */
const scoresGoals: Test = (c) => !exOf(c).isGk && exOf(c).positionWord !== '수비수';
const soldFor: Test = (c) => exOf(c).via === 'sell' && exOf(c).feeM !== undefined;

const cards = (c: StoryContext) => [...c.redUs, ...c.redThem];

/** v13.1.0 reports of matches against clubs we have a history with, and against our old pupils. Entries are only ever added at the end. */
export const RIVALRY_ARTICLES: readonly MatchArticle[] = [
  /* ------------------------------------------------------------------ stage 1 */
  {
    id: 'rv-heated-1',
    on: 'heated',
    fits: all(won, lastWas('L')),
    headline: (c) => `${c.opp}에 진 빚, ${josa(now(c), '으로/로')} 갚았다`,
    body: (c) =>
      `${lastTime(c)}에서는 ${josa(c.club, '이/가')} ${josa(lastScore(c), '으로/로')} 졌습니다. 같은 상대를 이번에는 ${josa(now(c), '으로/로')} 눌렀고, 맞대결 전적은 ${josa(record(rv(c)), '이/가')} 됐습니다.`,
  },
  {
    id: 'rv-heated-2',
    on: 'heated',
    fits: (c) => won(c) && rv(c).streak >= 2 && rv(c).w > rv(c).l,
    headline: (c) => `또 ${c.opp}, 또 이겼다… 맞대결 ${rv(c).streak}연승`,
    body: (c) =>
      `${josa(c.club, '과/와')} ${c.opp}의 승부가 한쪽으로 기울고 있습니다. ${times(rv(c).p)} 만나 ${rv(c).w === rv(c).p ? '모두' : josa(times(rv(c).w), '을/를')} ${josa(c.club, '이/가')} 이겼고, 이번 스코어는 ${now(c)}입니다.`,
  },
  {
    id: 'rv-heated-3',
    on: 'heated',
    fits: (c) => rv(c).p === 1 && rv(c).since === undefined,
    headline: (c) => `첫 맞대결부터 날이 섰다, ${josa(c.club, '과/와')} ${c.opp}`,
    body: (c) =>
      `${josa(c.manager, '이/가')} ${josa(c.opp, '을/를')} 상대한 것은 이번이 처음입니다. 경기는 ${josa(now(c), '으로/로')} 끝났고, 두 팀 사이에는 벌써 신경전이라는 말이 붙습니다.`,
  },
  {
    id: 'rv-heated-4',
    on: 'heated',
    fits: (c) => lost(c) && rv(c).streak <= -2 && rv(c).w * 2 <= rv(c).l,
    headline: (c) => `${c.opp}만 만나면 꼬인다, 맞대결 ${-rv(c).streak}연패`,
    body: (c) =>
      `스코어는 ${now(c)}, 이번에도 웃지 못했습니다. ${c.club} 팬들에게 ${josa(c.opp, '은/는')} 이제 일정표에서 먼저 찾게 되는 이름입니다.`,
  },
  {
    id: 'rv-heated-5',
    on: 'heated',
    fits: all(lost, lastWas('W')),
    headline: (c) => `지난번엔 이겼던 ${c.opp}, 이번엔 ${now(c)} 패배`,
    body: (c) =>
      `${josa(c.club, '은/는')} ${lastTime(c)}에서 ${josa(lastScore(c), '으로/로')} 이긴 기억이 있습니다. 그 기억은 도움이 되지 않았고, 전적은 ${josa(record(rv(c)), '으로/로')} 바뀌었습니다.`,
  },
  {
    id: 'rv-heated-6',
    on: 'heated',
    fits: (c) => level(c) && rv(c).w >= 1 && rv(c).w === rv(c).l,
    headline: (c) => `경기도 비겼고 전적도 똑같다, ${josa(c.club, '과/와')} ${c.opp}`,
    body: (c) =>
      `맞대결 ${rv(c).p}경기에서 ${record(rv(c))}입니다. 어느 쪽이 더 센지 물어도 ${now(c)}, 이번 스코어도 답을 피해 갔습니다.`,
  },
  {
    id: 'rv-heated-7',
    on: 'heated',
    fits: (c) => level(c) && rv(c).w < rv(c).l && (rv(c).w > 0 || rv(c).koWon === 0),
    headline: (c) => `${c.opp}에 갚을 것이 아직 남았다, ${now(c)} 무승부`,
    body: (c) =>
      `이 대진에서 ${josa(c.club, '은/는')} ${times(rv(c).l)} 지는 동안 ${rv(c).w === 0 ? '한 번도 이기지 못했습니다' : `${times(rv(c).w)} 이겼습니다`}. 비긴 이번 경기로는 그 차이가 조금도 줄지 않았습니다.`,
  },
  {
    id: 'rv-heated-8',
    on: 'heated',
    fits: (c) => cards(c).length > 0 && rv(c).p >= 2,
    headline: (c) => `레드카드까지 나온 ${c.opp}전, 신경전이 말로 안 끝났다`,
    body: (c) =>
      `${at(cards(c)[0].minute)}에 ${josa(cards(c)[0].name, '이/가')} 퇴장당했습니다. 두 팀의 ${nth(rv(c).p)} 맞대결은 ${now(c)}, 스코어보다 카드 이야기가 먼저 나올 경기입니다.`,
  },
  {
    id: 'rv-heated-9',
    on: 'heated',
    fits: (c) => closeInTable(c) && c.left > 0,
    headline: (c) => `순위표에서도 가까이 붙은 ${josa(c.club, '과/와')} ${c.opp}`,
    body: (c) =>
      `${josa(now(c), '으로/로')} 끝난 이번 경기 뒤 순위는 ${c.club} ${c.rank}위, ${c.opp} ${c.oppRank}위입니다. 신경전을 벌이는 두 팀이 순위표에서도 멀리 떨어져 있지 않습니다.`,
  },
  {
    id: 'rv-heated-10',
    on: 'heated',
    fits: all(won, recalls('heavy_win')),
    headline: (c) => `크게 이겨 본 ${josa(c.opp, '을/를')} 이번에는 ${josa(now(c), '으로/로')} 잡았다`,
    body: (c) =>
      `${thatDay(c)}의 ${oldScore(c)} 대승이 아직 이야깃거리인 상대입니다. ${josa(c.club, '이/가')} 이 대진에서 거둔 승리는 이번으로 하나 더 늘었습니다.`,
  },
  {
    id: 'rv-heated-11',
    on: 'heated',
    fits: all(notWon, recalls('heavy_win')),
    headline: (c) => `대승을 거뒀던 ${c.opp} 상대로 이번엔 ${now(c)}`,
    body: (c) =>
      `${oldMargin(c)}골 차로 이겨 본 상대라고 해서 쉬운 경기는 아니었습니다. ${thatDay(c)}의 ${josa(oldScore(c), '과/와')} 이번 ${now(c)} 사이가 꽤 멉니다.`,
  },
  {
    id: 'rv-heated-12',
    on: 'heated',
    fits: all(clear, recalls('heavy_loss')),
    headline: (c) =>
      oldScore(c) === now(c) ? `${thatDay(c)}에도 ${oldScore(c)}, 이번에도 ${now(c)}` : `${josa(oldScore(c), '으로/로')} 졌던 상대, 이번엔 ${now(c)}`,
    body: (c) =>
      `${josa(c.opp, '은/는')} ${thatDay(c)}에서 ${c.club}에 ${oldMargin(c)}골 차 패배를 안긴 팀입니다. ${
        c.result === 'W' ? `이번 승자는 ${c.club}입니다` : c.result === 'D' ? '이번에는 비겼습니다' : `이번 경기도 ${josa(c.opp, '이/가')} 이겼습니다`
      }.`,
  },
  {
    id: 'rv-heated-13',
    on: 'heated',
    fits: (c) => won(c) && unanswered(c) && recalls('ko_win')(c) && c.ko?.state !== 'out',
    headline: (c) => `${c.opp}, ${c.club} 앞에서 또 멈췄다`,
    body: (c) =>
      `${thatDay(c)}에서 ${c.club}에 막혀 탈락했던 팀입니다. 다시 만난 ${c.stage}의 승자도 ${c.club}, 스코어는 ${afterExtraTime(c)}${now(c)}${c.ko?.pens ? `, 승부차기는 ${c.ko.pens.replace(/\s/g, '')}` : ''}입니다.`,
  },
  {
    id: 'rv-heated-14',
    on: 'heated',
    fits: (c) => lost(c) && recalls('ko_win')(c) && rv(c).w >= 1,
    headline: (c) => `이번엔 ${c.opp} 차례였다, ${c.club} ${now(c)} 패배`,
    body: (c) =>
      `${josa(c.club, '이/가')} ${thatDay(c)}에서 떨어뜨린 ${josa(c.opp, '이/가')} 이번 맞대결을 가져갔습니다. 지금까지 ${josa(c.club, '이/가')} ${times(rv(c).w)}, ${josa(c.opp, '이/가')} ${times(rv(c).l)} 이겼습니다.`,
  },
  {
    id: 'rv-heated-15',
    on: 'heated',
    fits: all(won, recalls('ko_loss')),
    headline: (c) => `탈락을 안겼던 ${josa(c.opp, '을/를')} 이번에는 ${josa(now(c), '으로/로')} 이겼다`,
    body: (c) =>
      `${thatDay(c)}에서 ${josa(c.club, '을/를')} 떨어뜨린 팀입니다. 그 탈락을 되돌릴 수는 없어도 이번 맞대결은 ${josa(c.club, '이/가')} 가져왔습니다.`,
  },
  {
    id: 'rv-heated-16',
    on: 'heated',
    fits: all(notWon, recalls('ko_loss')),
    headline: (c) => `${c.opp}전 ${now(c)}, 그날의 탈락이 다시 생각난다`,
    body: (c) =>
      `${thatDay(c)}에서 ${josa(c.club, '을/를')} 떨어뜨린 팀을 다시 만났습니다. 이번 경기는 ${c.result === 'D' ? '무승부로' : '패배로'} 끝났고, 그날 이야기를 웃으며 꺼낼 점수는 아닙니다.`,
  },
  {
    id: 'rv-heated-17',
    on: 'heated',
    fits: all(clear, recalls('late_win')),
    headline: (c) => `${at(mem(c).minute!)} 결승골의 그 상대, 이번엔 ${now(c)}`,
    body: (c) =>
      `${thatDay(c)}의 ${c.opp}전은 ${at(mem(c).minute!)} ${mem(c).player}의 골로 갈렸습니다. 같은 상대와의 이번 경기는 ${c.result === 'W' ? '승리로' : c.result === 'D' ? '무승부로' : '패배로'} 끝났습니다.`,
  },
  {
    id: 'rv-heated-18',
    on: 'heated',
    fits: all(won, unpaid, recalls('late_loss')),
    headline: (c) => `${at(mem(c).minute!)}에 울었던 ${c.opp}전, 이번엔 이겼다`,
    body: (c) =>
      `막판 한 골에 졌던 ${josa(thatDay(c), '을/를')} ${c.club} 팬들은 쉽게 잊지 못했습니다. 이번 맞대결은 그 이야기를 꺼내지 않아도 되는 ${now(c)} 승리입니다.`,
  },
  {
    id: 'rv-heated-19',
    on: 'heated',
    fits: recalls('betrayal'),
    headline: (c) => `${josa(mem(c).player!, '이/가')} 옮겨 간 ${c.opp}, 맞대결은 ${now(c)}`,
    body: (c) =>
      `${mem(c).when} ${josa(c.club, '을/를')} 떠난 ${josa(mem(c).player!, '이/가')} 향한 곳이 ${c.opp}입니다. 두 팀의 신경전에는 그 이름이 빠지지 않습니다.`,
  },
  {
    id: 'rv-heated-20',
    on: 'heated',
    fits: (c) => won(c) && c.pledge === 'bold',
    headline: (c) => `큰소리친 ${c.manager}, ${josa(now(c), '으로/로')} 지켰다`,
    body: (c) =>
      `경기를 앞두고 ${c.opp} 쪽에 자신 있게 답했던 ${c.manager}입니다. 경기가 끝난 지금 그 말을 주워 담을 일은 없습니다.`,
  },
  {
    id: 'rv-heated-21',
    on: 'heated',
    fits: (c) => lost(c) && c.pledge === 'bold',
    headline: (c) => `말은 컸고 결과는 ${now(c)}, ${c.opp}에 졌다`,
    body: (c) =>
      `${josa(c.manager, '이/가')} 이 경기를 앞두고 한 말은 자신감이 넘쳤습니다. 경기가 끝난 지금 그 말을 다시 꺼내는 쪽은 ${c.opp} 팬들입니다.`,
  },
  {
    id: 'rv-heated-22',
    on: 'heated',
    fits: all(clear, recalls('red')),
    headline: (c) => `퇴장이 나왔던 ${c.opp}전, 이번 스코어는 ${now(c)}`,
    body: (c) =>
      `${mem(c).player}의 ${at(mem(c).minute!)} 퇴장이 있었던 ${josa(thatDay(c), '을/를')} 양쪽 팬 모두 기억합니다. 다시 만난 이번 경기는 ${
        c.result === 'W' ? `${josa(c.club, '이/가')} 가져왔습니다` : c.result === 'D' ? '승자 없이 끝났습니다' : `${josa(c.opp, '이/가')} 가져갔습니다`
      }.`,
  },
  {
    id: 'rv-heated-23',
    on: 'heated',
    fits: recalls('hijack'),
    headline: (c) => `${mem(c).player} 가로채 간 그 팀, ${c.opp}전 ${now(c)}`,
    body: (c) =>
      `${josa(c.club, '이/가')} 데려오려던 ${josa(mem(c).player!, '을/를')} ${mem(c).when} ${josa(c.opp, '이/가')} 먼저 데려갔습니다. 이번에는 이적 시장이 아니라 그라운드에서 만났고, 스코어는 ${now(c)}입니다.`,
  },
  {
    id: 'rv-heated-24',
    on: 'heated',
    fits: (c) => rv(c).p >= 3 && c.us + c.them >= 3 && (rv(c).gf + rv(c).ga) / rv(c).p >= 3,
    headline: (c) => `${c.opp}전은 하이라이트가 길다`,
    body: (c) =>
      `맞대결 ${rv(c).p}경기에서 ${josa(c.club, '이/가')} 넣은 골이 ${rv(c).gf}골, 내준 골이 ${rv(c).ga}골입니다. 경기마다 ${COUNT[Math.floor((rv(c).gf + rv(c).ga) / rv(c).p)] ?? '열'} 골은 나온 셈이고, 이번 스코어는 ${now(c)}입니다.`,
  },
  {
    id: 'rv-heated-25',
    on: 'heated',
    fits: (c) => lost(c) && c.rivalry?.memory === undefined && rv(c).l === 1 && rv(c).koLost === 0,
    headline: (c) => `${c.club}에 껄끄러운 이름이 하나 생겼다, ${c.opp}`,
    body: (c) =>
      `진 날은 상대 이름부터 기억에 남습니다. 이번 ${now(c)} 패배로 ${c.opp}전 전적은 ${josa(record(rv(c)), '이/가')} 됐습니다.`,
  },
  {
    id: 'rv-heated-26',
    on: 'heated',
    fits: (c) => level(c) && rv(c).w >= 2 && rv(c).w > rv(c).l * 2,
    headline: (c) => `이겨 버릇하던 ${josa(c.opp, '과/와')} 이번엔 ${now(c)}`,
    body: (c) =>
      `맞대결에서 더 많이 이긴 쪽은 여전히 ${c.club}입니다. 다만 이번에는 그 숫자를 늘리지 못했고, 전적은 ${josa(record(rv(c)), '으로/로')} 남았습니다.`,
  },
  {
    id: 'rv-heated-27',
    on: 'heated',
    fits: (c) => won(c) && c.rivalry?.memory === undefined,
    headline: (c) => `${josa(c.opp, '이/가')} ${josa(c.club, '을/를')} 기억할 이유가 ${rv(c).w >= 2 ? '하나 더 ' : ''}생겼다`,
    body: (c) =>
      `${now(c)}, 이번 맞대결은 ${josa(c.club, '이/가')} 가져갔습니다. 전적은 ${record(rv(c))}, 두 팀 사이에는 인사말보다 신경전이 먼저 나옵니다.`,
  },

  /* ------------------------------------------------------------------ stage 2 and 3: the record */
  {
    id: 'rv-rival-1',
    on: 'rival',
    fits: (c) => won(c) && hasBite(c) && rv(c).stage === 3 && rv(c).p >= 3,
    headline: (c) => `숙적 ${c.opp}, 이번 판은 ${josa(c.club, '이/가')} 가져갔다`,
    body: (c) =>
      `두 팀은 어느새 ${josa(times(rv(c).p), '을/를')} 만났습니다. ${c.club}의 ${nth(rv(c).w)} 승리가 된 이번 스코어는 ${now(c)}입니다.`,
  },
  {
    id: 'rv-rival-2',
    on: 'rival',
    fits: (c) => won(c) && rv(c).streak >= 3,
    headline: (c) => `${c.opp}전 ${rv(c).streak}연승, 이 정도면 라이벌이 맞나`,
    body: (c) =>
      `한쪽만 이기는 대결을 라이벌전이라 부르기는 어색합니다. ${josa(c.club, '은/는')} ${josa(c.opp, '을/를')} ${times(rv(c).streak)} 내리 꺾었고, 이번에는 ${now(c)}입니다.`,
  },
  {
    id: 'rv-rival-3',
    on: 'rival',
    fits: (c) => lost(c) && rv(c).streak <= -2 && rv(c).ga > rv(c).gf,
    headline: (c) => `${rv(c).label} ${c.opp}에 ${-rv(c).streak}연패, 골 수에서도 밀린다`,
    body: (c) =>
      `${josa(c.club, '이/가')} 이 대진에서 넣은 골은 ${rv(c).gf}골, 내준 골은 ${rv(c).ga}골입니다. ${josa(now(c), '으로/로')} 끝난 이번 ${
        rv(c).ga - rv(c).gf > c.them - c.us ? '경기가 그 차이를 더 벌렸습니다' : '경기로 골 수에서도 뒤지게 됐습니다'
      }.`,
  },
  {
    id: 'rv-rival-4',
    on: 'rival',
    fits: all(won, lastWas('L')),
    headline: (c) => `직전 맞대결 패배, ${josa(now(c), '으로/로')} 돌려줬다`,
    body: (c) =>
      `${lastTime(c)}에서 ${josa(c.club, '은/는')} ${c.opp}에 ${josa(lastScore(c), '으로/로')} 졌습니다. ${pointsAtStake(c) ? '다시 만난 라이벌에게 이번에는 승점을 내주지 않았습니다' : '다시 만난 라이벌에게 이번에는 같은 결과를 허락하지 않았습니다'}.`,
  },
  {
    id: 'rv-rival-5',
    on: 'rival',
    fits: all(lost, lastWas('W')),
    headline: (c) => `${rv(c).label} ${c.opp}, 지난 패배를 되갚았다`,
    body: (c) =>
      `${josa(c.club, '이/가')} ${lastTime(c)}에서 ${josa(lastScore(c), '으로/로')} 이겼던 상대입니다. 이번 ${now(c)} 패배로 맞대결 전적은 ${josa(record(rv(c)), '이/가')} 됐습니다.`,
  },
  {
    id: 'rv-rival-6',
    on: 'rival',
    fits: (c) => level(c) && pointsAtStake(c) && c.shots + c.oppShots >= 15,
    headline: (c) => `승자 없는 라이벌전, ${c.club} ${now(c)} ${c.opp}`,
    body: (c) =>
      `두 팀이 슈팅 ${c.shots + c.oppShots}개를 주고받고도 승부를 내지 못했습니다. ${nth(rv(c).p)} 맞대결은 승점 1점씩을 나눠 갖는 것으로 끝났습니다.`,
  },
  {
    id: 'rv-rival-7',
    on: 'rival',
    fits: (c) => level(c) && pointsAtStake(c) && rv(c).d >= 2 && rv(c).koWon + rv(c).koLost === 0,
    headline: (c) => `${josa(c.opp, '과/와')} ${nth(rv(c).d)} 무승부, 결판은 또 미뤄졌다`,
    body: (c) =>
      `꼭 이기고 싶은 상대인데 스코어는 자꾸 같아집니다. ${josa(now(c), '으로/로')} 끝난 이번까지 ${rv(c).p}경기${rv(c).d === rv(c).p ? '를 모두' : `에서 ${times(rv(c).d)}`} 비겼습니다.`,
  },
  {
    id: 'rv-rival-8',
    on: 'rival',
    fits: (c) => won(c) && rv(c).w === rv(c).l,
    headline: (c) => `뒤지던 전적을 맞췄다, ${josa(c.opp, '과/와')} ${record(rv(c))}`,
    body: (c) =>
      `한 번 덜 이긴 채로 들어간 경기였습니다. ${now(c)} 승리로 ${josa(c.club, '과/와')} ${c.opp}, 두 팀이 서로를 이긴 횟수는 ${josa(times(rv(c).w), '으로/로')} 같아졌습니다.`,
  },
  {
    id: 'rv-rival-9',
    on: 'rival',
    fits: (c) => lost(c) && rv(c).w === rv(c).l,
    headline: (c) => `앞서던 전적이 지워졌다, ${c.opp}에 ${now(c)} 패배`,
    body: (c) =>
      `맞대결에서 한 발 앞서 있던 ${josa(c.club, '이/가')} 따라잡혔습니다. 이제 두 팀은 똑같이 ${times(rv(c).w)}씩 이긴 사이입니다.`,
  },
  {
    id: 'rv-rival-10',
    on: 'rival',
    fits: (c) => won(c) && rv(c).w === 1 && rv(c).p >= 3 && rv(c).koWon === 0,
    headline: (c) => `${josa(c.opp, '을/를')} 드디어 잡았다, 맞대결 ${rv(c).p}경기 만이다`,
    body: (c) =>
      `${josa(rv(c).label, '이라/라')} 부르면서도 앞선 ${times(rv(c).p - 1)}의 맞대결에서 ${josa(c.club, '은/는')} 웃지 못했습니다. ${nth(rv(c).p)} 만남에서야 ${josa(now(c), '으로/로')} 이겼습니다.`,
  },
  {
    id: 'rv-rival-11',
    on: 'rival',
    fits: all(won, closeInTable),
    headline: (c) => `순위도 가까운 두 팀의 라이벌전, ${josa(c.club, '이/가')} 이겼다`,
    body: (c) =>
      `이긴 ${josa(c.club, '은/는')} ${c.rank}위, 진 ${josa(c.opp, '은/는')} ${c.oppRank}위입니다. 순위표에서도 가까이 있는 라이벌을 직접 꺾었습니다.`,
  },
  {
    id: 'rv-rival-12',
    on: 'rival',
    fits: all(lost, closeInTable),
    headline: (c) => `순위표 이웃 ${c.opp}에 졌다, ${c.club} ${c.rank}위`,
    body: (c) =>
      `라이벌에게 진 것만으로도 쓰린데 순위표에서도 가까이 있는 팀입니다. ${now(c)}, 승점 3점이 고스란히 ${c.opp} 쪽으로 넘어갔습니다.`,
  },
  {
    id: 'rv-rival-13',
    on: 'rival',
    fits: (c) => lost(c) && rv(c).stage === 3,
    headline: (c) => `숙적에게 내준 하루, ${c.opp}전 ${now(c)}`,
    body: (c) =>
      `${nth(rv(c).p)} 맞대결은 ${josa(c.opp, '이/가')} 챙겼습니다. ${c.club} 팬들이 상대 팬 친구 앞에서 가장 꺼내기 싫은 결과입니다.`,
  },
  {
    id: 'rv-rival-14',
    on: 'rival',
    fits: (c) => won(c) && hasBite(c) && c.hero !== undefined && c.hero.isMom,
    headline: (c) => `${c.opp}전에서 제일 빛난 이름, ${c.hero!.name}`,
    body: (c) =>
      `${josa(c.hero!.name, '이/가')} 평점 ${josa(c.hero!.rating.toFixed(1), '으로/로')} 경기 최우수 선수에 뽑혔습니다. ${josa(c.club, '은/는')} ${rv(c).label} 상대 ${rv(c).w}승째를 ${josa(now(c), '으로/로')} 챙겼습니다.`,
  },
  {
    id: 'rv-rival-15',
    on: 'rival',
    fits: (c) => c.pledge === 'silent' && won(c),
    headline: (c) => `말을 아꼈던 ${c.manager}, 답은 ${now(c)}`,
    body: (c) =>
      `${josa(c.opp, '을/를')} 만나기 전 ${josa(c.manager, '은/는')} 길게 말하지 않았습니다. 라이벌전이 끝난 뒤에는 길게 말할 필요가 없어졌습니다.`,
  },
  {
    id: 'rv-rival-16',
    on: 'rival',
    fits: (c) => c.pledge === 'bold' && notWon(c),
    headline: (c) => `자신만만했던 ${c.manager}, ${c.opp}전은 ${now(c)}`,
    body: (c) =>
      `라이벌 벤치에 건넨 말은 분명 셌습니다. 그 말에 맞는 결과를 내지 못한 ${josa(c.club, '은/는')} 이번 맞대결을 ${c.result === 'D' ? '무승부로' : '패배로'} 마쳤습니다.`,
  },

  /* ------------------------------------------------------------------ stage 2 and 3: what both sides remember */
  {
    id: 'rv-rival-17',
    on: 'rival',
    fits: (c) => won(c) && recalls('late_win')(c) && c.goals[c.them] !== undefined && c.goals[c.them].minute < mem(c).minute!,
    headline: (c) => `이번엔 ${at(mem(c).minute!)}까지 안 갔다, ${c.opp}전 ${now(c)}`,
    body: (c) =>
      `${thatDay(c)}의 ${c.opp}전은 ${at(mem(c).minute!)}에 가서야 ${mem(c).player}의 골로 갈렸습니다. 이번 라이벌전의 결승골은 그보다 이른 ${at(c.goals[c.them].minute)}에 나왔습니다.`,
  },
  {
    id: 'rv-rival-18',
    on: 'rival',
    fits: (c) =>
      notWon(c) && c.them - c.us <= 1 && recalls('late_win')(c) && [...c.goals, ...c.oppGoals].every((g) => g.minute < 85),
    headline: (c) => `막판 한 방은 두 번 나오지 않았다, ${c.opp}전 ${now(c)}`,
    body: (c) =>
      `${josa(mem(c).player!, '이/가')} ${at(mem(c).minute!)}에 끝냈던 ${josa(thatDay(c), '을/를')} 떠올린 팬이 많았을 겁니다. 이번에는 그런 골이 나오지 않았고, ${josa(c.club, '은/는')} ${josa(now(c), '으로/로')} ${c.result === 'D' ? '비겼습니다' : '졌습니다'}.`,
  },
  {
    id: 'rv-rival-19',
    on: 'rival',
    fits: (c) => won(c) && unpaid(c) && c.late === undefined && recalls('late_loss')(c) && c.oppGoals.every((g) => g.minute < 85),
    headline: () => `막판에 졌던 그 상대, 이번엔 끝까지 막았다`,
    body: (c) =>
      `${josa(c.club, '이/가')} ${thatDay(c)}에서 ${c.opp}에 결승골을 내준 시각은 ${at(mem(c).minute!)}입니다. 이번에는 그 시간대를 실점 없이 넘기고 ${now(c)}, 라이벌 앞에서 웃었습니다.`,
  },
  {
    id: 'rv-rival-20',
    on: 'rival',
    fits: all(notWon, unpaid, recalls('late_loss'), (c) => c.them - c.us < 5),
    headline: (c) => `${mem(c).player}에게 당한 ${at(mem(c).minute!)}, 아직 못 갚았다`,
    body: (c) =>
      `${thatDay(c)}의 결승골을 ${c.club} 팬들은 분 단위로 기억합니다. ${josa(c.opp, '을/를')} 다시 만난 이번 경기도 ${now(c)} ${c.result === 'D' ? '무승부로' : '패배로'} 끝나 속이 풀리지 않았습니다.`,
  },
  {
    id: 'rv-rival-21',
    on: 'rival',
    fits: (c) => won(c) && recalls('comeback')(c) && c.trailedBy === 0,
    headline: (c) => `이번엔 뒤집을 일도 없었다, ${c.opp}전 ${now(c)}`,
    body: (c) =>
      `${thatDay(c)}에서 ${josa(c.club, '은/는')} 끌려가던 ${c.opp}전을 ${josa(oldScore(c), '으로/로')} 뒤집었습니다. 이번에는 먼저 앞섰고, 끝날 때까지 뒤진 적이 없습니다.`,
  },
  {
    id: 'rv-rival-22',
    on: 'rival',
    fits: all(lost, recalls('comeback')),
    headline: (c) => `두 번은 통하지 않았다, ${c.club} ${now(c)} ${c.opp}`,
    body: (c) =>
      `지던 경기를 ${josa(oldScore(c), '으로/로')} 뒤집었던 ${thatDay(c)}의 기억이 있습니다. 이번에는 그런 반전이 없었고, ${josa(c.club, '은/는')} ${josa(now(c), '으로/로')} 졌습니다.`,
  },
  {
    id: 'rv-rival-23',
    on: 'rival',
    fits: all(won, unpaid, recalls('collapse')),
    headline: (c) => `잡았다 놓쳤던 ${c.opp}, 이번엔 놓치지 않았다`,
    body: (c) =>
      `${josa(oldScore(c), '은/는')} 앞서다 졌던 ${thatDay(c)}의 스코어입니다. ${josa(c.club, '은/는')} 이번 라이벌전을 ${josa(now(c), '으로/로')} 끝내며 그 이야기를 덮을 거리를 만들었습니다.`,
  },
  {
    id: 'rv-rival-24',
    on: 'rival',
    fits: (c) => notWon(c) && recalls('collapse')(c) && c.ledBy >= 1,
    headline: (c) => `또 앞서고도 못 이겼다, ${c.opp}전 ${now(c)}`,
    body: (c) =>
      `${thatDay(c)}에서 ${josa(c.club, '은/는')} 앞서던 경기를 ${josa(oldScore(c), '으로/로')} 내줬습니다. 같은 상대에게 이번에도 리드를 잡았지만 마지막까지 들고 있지 못했습니다.`,
  },
  {
    id: 'rv-rival-25',
    on: 'rival',
    fits: (c) => notWon(c) && unpaid(c) && recalls('collapse')(c) && c.ledBy === 0,
    headline: (c) => `되갚으려면 앞서야 했다, ${c.opp}전 ${now(c)}`,
    body: (c) =>
      `앞서다 ${josa(oldScore(c), '으로/로')} 졌던 ${josa(thatDay(c), '은/는')} 아직 쓰린 기억입니다. ${josa(c.club, '은/는')} 이번 ${c.opp}전에서 한 번도 리드를 잡지 못했습니다.`,
  },
  {
    id: 'rv-rival-26',
    on: 'rival',
    fits: (c) => won(c) && unanswered(c) && hasBite(c) && recalls('heavy_win')(c) && rv(c).w > rv(c).l,
    headline: (c) => `${josa(oldScore(c), '을/를')} 기억하는 ${c.opp}, 이번에도 졌다`,
    body: (c) =>
      `${thatDay(c)}에서 ${oldMargin(c)}골 차로 크게 진 뒤에도 ${josa(c.opp, '은/는')} ${josa(rv(c).label, '으로/로')} 불립니다. 이번 ${josa(now(c), '은/는')} 그 이름값을 다시 묻게 하는 스코어입니다.`,
  },
  {
    id: 'rv-rival-27',
    on: 'rival',
    fits: (c) => notWon(c) && recalls('heavy_win')(c) && c.us <= 1,
    headline: (c) => `${oldMargin(c)}골 차로 이겼던 상대 맞나, ${c.opp}전 ${now(c)}`,
    body: (c) =>
      `${thatDay(c)}에서 ${oldMargin(c)}골 차로 무너졌던 ${josa(c.opp, '이/가')} 이번에는 전혀 다른 경기를 했습니다. ${c.club}의 골은 ${c.us === 0 ? '끝내 나오지 않았습니다' : '하나뿐이었습니다'}.`,
  },
  {
    id: 'rv-rival-28',
    on: 'rival',
    fits: all(won, unpaid, recalls('heavy_loss')),
    headline: (c) => `${josa(oldScore(c), '으로/로')} 무너졌던 팀이 ${josa(now(c), '으로/로')} 이겼다`,
    body: (c) =>
      `${josa(thatDay(c), '은/는')} ${c.club}에 떠올리기 싫은 날입니다. ${c.opp}에 ${oldMargin(c)}골 차로 진 그날을 아는 팬이라면 이번 승리를 더 오래 돌려 볼 만합니다.`,
  },
  {
    id: 'rv-rival-29',
    on: 'rival',
    fits: (c) => lost(c) && recalls('heavy_loss')(c) && c.them >= 2,
    headline: (c) => `${c.opp} 앞에서 골문이 또 열렸다`,
    body: (c) =>
      `${thatDay(c)}에 ${oldGoals(c)[1]}골, 이번에 ${c.them}골을 내줬습니다. 라이벌이라는 말을 지키려면 ${josa(c.club, '은/는')} 수비부터 손봐야 합니다.`,
  },
  {
    id: 'rv-rival-30',
    on: 'rival',
    fits: (c) => recalls('red')(c) && cards(c).length === 0,
    headline: (c) => `이번 라이벌전에 레드카드는 없었다, ${now(c)}`,
    body: (c) =>
      `${thatDay(c)} ${at(mem(c).minute!)}에 ${josa(mem(c).player!, '이/가')} 퇴장당했던 대진입니다. 다시 만난 ${josa(c.club, '과/와')} ${josa(c.opp, '은/는')} 퇴장 없이 ${josa(now(c), '으로/로')} 경기를 마쳤습니다.`,
  },
  {
    id: 'rv-rival-31',
    on: 'rival',
    fits: (c) => recalls('red')(c) && cards(c).length > 0 && cards(c)[0].name !== mem(c).player,
    headline: (c) => `${josa(c.opp, '과/와')} 붙은 날, 또 레드카드`,
    body: (c) =>
      `${thatDay(c)}의 ${mem(c).player}에 이어 이번에는 ${josa(cards(c)[0].name, '이/가')} ${at(cards(c)[0].minute)}에 그라운드를 떠났습니다. 카드가 다시 끼어든 라이벌전, 스코어는 ${now(c)}입니다.`,
  },
  {
    id: 'rv-rival-32',
    on: 'rival',
    fits: all(won, unanswered, recalls('ko_win')),
    headline: (c) =>
      mem(c).met === 0
        ? `떨어뜨렸던 ${josa(c.opp, '을/를')} 다시 만나 또 이겼다`
        : rv(c).l === 0 && rv(c).koLost === 0
          ? `떨어뜨렸던 ${josa(c.opp, '은/는')} 아직 ${josa(c.club, '을/를')} 이기지 못했다`
          : `${cupWord(c)} 탈락 뒤로 ${josa(c.opp, '은/는')} ${josa(c.club, '을/를')} 한 번도 못 이겼다`,
    body: (c) =>
      mem(c).met === 0
        ? `${thatDay(c)}에서 ${c.club}에 밀려 짐을 쌌던 팀입니다. 라이벌전으로 다시 만난 자리에서도 승자는 바뀌지 않았고, 스코어는 ${now(c)}입니다.`
        : `${thatDay(c)}에서 ${c.club}에 밀려 탈락했던 팀입니다. 그 뒤로도 ${josa(c.club, '을/를')} 이긴 적은 없고, 이번 스코어는 ${now(c)}입니다.`,
  },
  {
    id: 'rv-rival-33',
    on: 'rival',
    fits: all(notWon, recalls('ko_win')),
    headline: (c) => `이번 맞대결은 ${josa(c.opp, '이/가')} 내주지 않았다`,
    body: (c) =>
      `${c.club}에 밀려 ${thatDay(c)}에서 멈췄던 ${c.opp}입니다. ${josa(now(c), '으로/로')} 끝난 이번 경기까지 두 팀의 전적은 ${record(rv(c))}입니다.`,
  },
  {
    id: 'rv-rival-34',
    on: 'rival',
    fits: all(won, unpaid, recalls('ko_loss')),
    headline: (c) => `${josa(c.club, '을/를')} 떨어뜨렸던 ${c.opp}, 이번엔 고개를 숙였다`,
    body: (c) =>
      `${josa(c.opp, '은/는')} ${mem(c).when} ${josa(c.club, '을/를')} ${mem(c).stage}에서 돌려세운 팀입니다. 같은 상대를 ${josa(now(c), '으로/로')} 이긴 이번에는 짐을 싸던 날의 기분을 잠시 잊어도 됩니다.`,
  },
  {
    id: 'rv-rival-35',
    on: 'rival',
    fits: (c) => lost(c) && recalls('ko_loss')(c) && rv(c).l >= 3 && rv(c).l > rv(c).w,
    headline: (c) => `${c.opp}에 막힌 게 한두 번이 아니다`,
    body: (c) =>
      `${josa(thatDay(c), '은/는')} 탈락이었고, 이번에는 ${now(c)} 패배입니다. 맞대결 전적은 ${record(rv(c))}, 부르는 이름만 라이벌이라는 말이 나올 만합니다.`,
  },
  {
    id: 'rv-rival-36',
    on: 'rival',
    fits: all(level, unpaid, recalls('ko_loss'), pointsAtStake),
    headline: (c) => `지지는 않았다, 그래도 ${josa(c.opp, '은/는')} 아직 숙제`,
    body: (c) =>
      `${thatDay(c)} 탈락 뒤로 ${c.club} 팬들은 이 상대를 꺾는 날을 기다려 왔습니다. ${josa(now(c), '은/는')} 그 바람의 절반쯤입니다.`,
  },
  {
    id: 'rv-rival-37',
    on: 'rival',
    fits: (c) => won(c) && unanswered(c) && recalls('final_win')(c) && !c.stage.includes('결승'),
    headline: (c) => `결승에서 이겼던 ${c.opp}, 이번에도 ${c.club}`,
    body: (c) =>
      `${mem(c).when} ${cupOf(mem(c))} 결승의 상대를 다시 만났습니다. 우승컵이 걸리지 않은 날에도 이긴 쪽은 ${c.club}, 스코어는 ${now(c)}입니다.`,
  },
  {
    id: 'rv-rival-38',
    on: 'rival',
    fits: all(notWon, recalls('final_win')),
    headline: (c) => `결승에서 꺾었던 ${c.opp}, 이번엔 ${now(c)}`,
    body: (c) =>
      `${josa(c.club, '이/가')} ${cupOf(mem(c))} 우승컵을 들던 날 건너편에 서 있던 팀입니다. ${mem(c).when}의 그 결승과 달리 이번 라이벌전에서는 ${josa(c.club, '이/가')} 웃지 못했습니다.`,
  },
  {
    id: 'rv-rival-39',
    on: 'rival',
    fits: all(won, unpaid, recalls('final_loss')),
    headline: (c) => `결승에서 졌던 그 팀을 이겼다, ${c.opp}전 ${now(c)}`,
    body: (c) =>
      mem(c).cupHome
        ? `${thatDay(c)} 패배를 안긴 ${josa(c.opp, '을/를')} 이번에는 ${josa(now(c), '으로/로')} 이겼습니다. 우승컵은 그 뒤에 이미 들어 올렸고, 남은 빚도 이날 갚았습니다.`
        : `${cupOf(mem(c))} 우승컵을 ${c.opp}에 내준 것이 ${mem(c).when} 일입니다. 이번 승리로 트로피가 돌아오지는 않지만, ${c.club} 팬들은 스코어를 두 번 확인했을 겁니다.`,
  },
  {
    id: 'rv-rival-40',
    on: 'rival',
    fits: all(notWon, unpaid, recalls('final_loss')),
    headline: (c) => `우승을 내줬던 ${c.opp}, 이번에도 넘지 못했다`,
    body: (c) =>
      `${mem(c).when} ${cupOf(mem(c))} 결승 패배는 ${josa(c.club, '이/가')} 이 상대를 볼 때마다 꺼내는 기억입니다. ${josa(now(c), '으로/로')} 끝난 이번 경기로는 그 기억을 덮지 못했습니다.`,
  },
  {
    id: 'rv-rival-41',
    on: 'rival',
    fits: all(won, recalls('hijack')),
    headline: (c) => `${josa(mem(c).player!, '을/를')} 채 간 ${c.opp}, 경기에서는 졌다`,
    body: (c) =>
      `${mem(c).when} ${josa(c.club, '이/가')} 다 잡았던 ${josa(mem(c).player!, '을/를')} 마지막에 데려간 팀이 ${c.opp}입니다. 이적 시장에서 진 쪽이 그라운드에서는 ${josa(now(c), '으로/로')} 이겼습니다.`,
  },
  {
    id: 'rv-rival-42',
    on: 'rival',
    fits: all(notWon, unpaid, recalls('hijack')),
    headline: (c) => `${mem(c).player}도 놓치고 이 경기도 못 잡았다`,
    body: (c) =>
      `영입 직전이던 ${josa(mem(c).player!, '을/를')} ${c.opp}에 빼앗긴 것이 ${mem(c).when} 일입니다. 맞대결에서라도 갚고 싶던 ${c.club} 팬들이 받아 든 스코어는 ${now(c)}입니다.`,
  },
  {
    id: 'rv-rival-43',
    on: 'rival',
    fits: all(won, recalls('betrayal')),
    headline: (c) => `${josa(mem(c).player!, '은/는')} 갔고 승리는 남았다, ${c.opp}전 ${now(c)}`,
    body: (c) =>
      `${mem(c).when} ${c.club}의 주축이던 ${josa(mem(c).player!, '이/가')} 곧장 향한 곳이 ${c.opp}입니다. 그 뒤로 한 번 더 쳐다보게 된 이 대진에서 이번에는 ${josa(c.club, '이/가')} 웃었습니다.`,
  },
  {
    id: 'rv-rival-44',
    on: 'rival',
    fits: all(lost, recalls('betrayal')),
    headline: (c) => `${mem(c).player} 보내고 만난 ${c.opp}, 할 말 없는 ${now(c)}`,
    body: (c) =>
      `${josa(mem(c).player!, '을/를')} ${c.opp}에 넘긴 결정은 ${mem(c).when}에 끝난 일입니다. 그런데도 ${josa(c.opp, '과/와')} 붙어 지고 나면 그 이름부터 다시 나옵니다.`,
  },
  {
    id: 'rv-rival-45',
    on: 'rival',
    fits: all(level, recalls('betrayal')),
    headline: (c) => `${mem(c).player} 이적으로 얽힌 두 팀, ${josa(now(c), '으로/로')} 비겼다`,
    body: (c) =>
      `${mem(c).when} ${josa(mem(c).player!, '이/가')} ${c.club}에서 ${josa(c.opp, '으로/로')} 옮긴 뒤 두 팀의 경기는 볼거리가 하나 늘었습니다. 이번에는 어느 쪽 팬도 상대를 놀릴 수 없게 됐습니다.`,
  },
  {
    id: 'rv-rival-46',
    on: 'rival',
    fits: (c) => recalls('betrayal')(c) && c.exPlayers.some((e) => e.name === mem(c).player && e.match !== undefined),
    headline: (c) => `${mem(c).player}, 라이벌 유니폼 입고 ${josa(c.club, '을/를')} 만났다`,
    body: (c) => {
      const e = c.exPlayers.find((x) => x.name === mem(c).player)!;
      return `${c.club}에서 ${e.apps}경기를 뛴 ${josa(e.name, '이/가')} ${c.opp} 선수로 나섰습니다. 평점은 ${e.match!.rating.toFixed(1)}, 경기는 ${josa(now(c), '으로/로')} 끝났습니다.`;
    },
  },
  {
    id: 'rv-rival-47',
    on: 'rival',
    fits: (c) => level(c) && pointsAtStake(c) && c.trailedBy >= 1 && c.ledBy === 0,
    headline: (c) => `끌려가다 따라붙었다, 라이벌 ${josa(c.opp, '과/와')} ${now(c)}`,
    body: (c) =>
      `한 번도 앞서지 못한 경기라 ${c.club}에는 손해 볼 것 없는 무승부입니다. 맞대결 전적은 ${record(rv(c))}, 결론은 아직 나지 않았습니다.`,
  },
  {
    id: 'rv-rival-48',
    on: 'rival',
    fits: (c) => level(c) && pointsAtStake(c) && c.ledBy >= 1 && c.trailedBy === 0,
    headline: (c) => `앞서던 라이벌전이 ${josa(now(c), '으로/로')} 끝났다, ${c.opp}만 웃은 무승부`,
    body: (c) =>
      `리드를 잡은 쪽은 ${c.club}뿐이었는데 승점은 1점씩 나눴습니다. 눈앞에서 놓친 2점은 순위표를 볼 때마다 생각날 만합니다.`,
  },
  {
    id: 'rv-rival-49',
    on: 'rival',
    fits: (c) => lost(c) && c.ledBy === 0 && c.oppGoals.length > 0 && !c.oppGoals[0].ownGoal && c.oppGoals[0].name !== '',
    headline: (c) => `${josa(c.oppGoals[0].name, '을/를')} 막지 못한 라이벌전, ${c.opp}에 ${now(c)}`,
    body: (c) =>
      `${at(c.oppGoals[0].minute)} ${c.oppGoals[0].name}의 ${c.them === 1 ? '골 하나로 승부가 갈렸습니다' : '골이 첫 실점이었습니다'}. ${josa(c.club, '은/는')} 이 대진에서 ${rv(c).l}패째를 안고 라커룸으로 들어갔습니다.`,
  },

  /* ------------------------------------------------------------------ an old pupil scored against us */
  {
    id: 'rv-exgoal-1',
    on: 'ex_goal',
    fits: (c) => lost(c) && exOf(c).attitude === 'respect' && exMinute(c) !== undefined,
    headline: (c) => `두 손을 들어 보인 ${exOf(c).name}, 친정을 울렸다`,
    body: (c) =>
      `${at(exMinute(c)!)} 골의 주인은 ${c.club}에서 ${exOf(c).apps}경기를 뛴 ${exOf(c).name}입니다. 세리머니는 짧았고 곧바로 옛 응원석에 두 손을 들었지만, ${josa(c.club, '은/는')} ${josa(now(c), '으로/로')} 졌습니다.`,
  },
  {
    id: 'rv-exgoal-2',
    on: 'ex_goal',
    fits: (c) => won(c) && exOf(c).attitude === 'respect',
    headline: (c) => `${exOf(c).name}에게 골은 줬어도 경기는 안 줬다`,
    body: (c) =>
      `옛 제자가 친정 골문을 열었지만 ${c.club}의 ${now(c)} 승리는 바뀌지 않았습니다. 짧게 기뻐한 뒤 옛 팬들에게 두 손을 들어 보인 ${exOf(c).name}, 마음이 복잡한 하루였을 겁니다.`,
  },
  {
    id: 'rv-exgoal-3',
    on: 'ex_goal',
    fits: (c) => level(c) && exOf(c).attitude === 'respect',
    headline: (c) => `친정과 비긴 날, ${exOf(c).name}의 세리머니는 짧았다`,
    body: (c) =>
      `골을 넣은 ${josa(exOf(c).name, '은/는')} 동료들과 잠깐 기뻐하고 옛 팬들에게 두 손을 들었습니다. ${whenLeft(exOf(c))} ${josa(c.club, '을/를')} 떠난 그에게 ${josa(now(c), '은/는')} 어느 쪽으로도 웃기 어려운 스코어입니다.`,
  },
  {
    id: 'rv-exgoal-4',
    on: 'ex_goal',
    fits: (c) => lost(c) && exOf(c).attitude === 'provoke',
    headline: (c) => `친정 응원석 앞 세리머니, ${josa(exOf(c).name, '이/가')} 끝까지 웃었다`,
    body: (c) =>
      `골을 넣은 ${josa(exOf(c).name, '이/가')} 달려간 곳은 ${c.club} 팬들 앞이었습니다. 한때 그를 응원하던 자리에서 나온 세리머니였고, 경기도 ${josa(now(c), '으로/로')} 넘어갔습니다.`,
  },
  {
    id: 'rv-exgoal-5',
    on: 'ex_goal',
    fits: (c) => won(c) && exOf(c).attitude === 'provoke',
    headline: (c) => `세리머니는 ${exOf(c).name}, 승리는 ${c.club}`,
    body: (c) =>
      `${c.club} 응원석 앞까지 달려가 골을 자랑한 ${exOf(c).name}입니다. 마지막 스코어 ${josa(now(c), '을/를')} 받아 든 뒤에는 그 장면을 다시 보고 싶지 않을 겁니다.`,
  },
  {
    id: 'rv-exgoal-6',
    on: 'ex_goal',
    fits: (c) => level(c) && exOf(c).attitude === 'provoke',
    headline: (c) => `${exOf(c).name}의 골 뒤풀이, 하필 ${c.club} 팬들 눈앞에서`,
    body: (c) =>
      `떠난 선수가 넣었다는 사실보다 어디서 기뻐했는지가 더 오래 남습니다. ${josa(exOf(c).name, '은/는')} 친정 응원석 앞에 섰고, 두 팀은 ${josa(now(c), '으로/로')} 비겼습니다.`,
  },
  {
    id: 'rv-exgoal-7',
    on: 'ex_goal',
    fits: (c) => lost(c) && soldFor(c),
    headline: (c) => `€${exOf(c).feeM}M에 판 ${exOf(c).name}에게 골을 내줬다`,
    body: (c) =>
      `이적료 €${exOf(c).feeM}M은 ${whenLeft(exOf(c))} ${c.club} 장부에 적힌 돈입니다. 이번에는 그 선수의 골이 ${c.opp} 기록지에 적혔고, 스코어는 ${now(c)}입니다.`,
  },
  {
    id: 'rv-exgoal-8',
    on: 'ex_goal',
    fits: (c) => (won(c) || level(c)) && soldFor(c),
    headline: (c) => `판 선수가 골을 넣어도 버텼다, ${c.opp}전 ${now(c)}`,
    body: (c) =>
      `${josa(exOf(c).name, '을/를')} €${exOf(c).feeM}M에 보낸 결정이 맞았는지 묻기 좋은 경기였습니다. 골은 그가 넣었지만 ${josa(c.club, '은/는')} 지지 않았으니 답은 조금 더 미뤄집니다.`,
  },
  {
    id: 'rv-exgoal-9',
    on: 'ex_goal',
    fits: (c) => exOf(c).via === 'release',
    headline: (c) => `내보낸 ${exOf(c).name}, 상대 선수가 되어 골을 넣었다`,
    body: (c) =>
      `${josa(c.club, '이/가')} ${whenLeft(exOf(c))} 계약을 정리하고 보낸 선수입니다. ${c.opp} 유니폼을 입은 ${josa(exOf(c).name, '은/는')} ${josa(now(c), '으로/로')} 끝난 친정전에서 골망을 흔들었습니다.`,
  },
  {
    id: 'rv-exgoal-10',
    on: 'ex_goal',
    fits: (c) => exOf(c).via === 'expire',
    headline: (c) => `재계약 없이 떠난 ${exOf(c).name}, 친정 골문을 열었다`,
    body: (c) =>
      `${whenLeft(exOf(c))} 계약이 끝나 ${josa(c.club, '을/를')} 나간 ${exOf(c).name}입니다. 이적료는 한 푼도 남기지 않았고, ${josa(now(c), '으로/로')} 끝난 친정전에는 골을 남겼습니다.`,
  },
  {
    id: 'rv-exgoal-11',
    on: 'ex_goal',
    fits: (c) => exOf(c).mood === 'warm',
    headline: (c) => `${josa(c.manager, '과/와')} 안부 나눈 ${exOf(c).name}, 골은 봐주지 않았다`,
    body: (c) =>
      `경기 전 연락에서는 좋은 말이 오갔습니다. 막상 만난 ${josa(exOf(c).name, '은/는')} 골을 넣었고, 짧은 세리머니 끝에 친정 팬들에게 두 손을 들어 보였습니다.`,
  },
  {
    id: 'rv-exgoal-12',
    on: 'ex_goal',
    fits: (c) => exOf(c).mood === 'edgy',
    headline: (c) => `날 선 문자 다음은 골, ${josa(exOf(c).name, '이/가')} 응원석 앞에 섰다`,
    body: (c) =>
      `${josa(c.manager, '과/와')} ${exOf(c).name}의 마지막 연락은 좋게 끝나지 않았습니다. 하지 못한 말은 ${c.club} 팬들 앞 세리머니로 대신한 모양입니다.`,
  },
  {
    id: 'rv-exgoal-13',
    on: 'ex_goal',
    fits: (c) => exOf(c).match!.goals >= 2,
    headline: (c) => `${exOf(c).name} ${exOf(c).match!.goals}골, 하필 친정을 상대로`,
    body: (c) =>
      `${josa(c.club, '은/는')} ${exOf(c).apps}경기를 함께 뛴 선수라 잘 안다고 생각했을 겁니다. 한 번 막지 못한 ${josa(exOf(c).name, '을/를')} 두 번째에도 놓쳤고, 경기는 ${josa(now(c), '으로/로')} 끝났습니다.`,
  },
  {
    id: 'rv-exgoal-14',
    on: 'ex_goal',
    fits: (c) => exOf(c).goals >= 5,
    headline: (c) => `${c.club}에서 ${exOf(c).goals}골, 이번엔 반대편 골문에`,
    body: (c) =>
      `${josa(exOf(c).name, '이/가')} 골을 넣는 모습은 ${c.club} 팬들에게 낯설지 않습니다. 달라진 것은 유니폼과 공격 방향, 그리고 골을 먹은 쪽입니다.`,
  },
  {
    id: 'rv-exgoal-15',
    on: 'ex_goal',
    fits: (c) => exOf(c).homegrown,
    headline: (c) => `아카데미가 키운 ${exOf(c).name}, 친정 골문에 넣었다`,
    body: (c) =>
      `${c.club} 유스 출신 ${josa(exOf(c).name, '이/가')} 상대 팀 ${josa(exOf(c).positionWord, '으로/로')} 뛰며 골을 기록했습니다. 어릴 때부터 지켜본 팬들은 박수도 야유도 고르지 못했을 겁니다.`,
  },
  {
    id: 'rv-exgoal-16',
    on: 'ex_goal',
    fits: (c) => exOf(c).vsGoals > exOf(c).match!.goals && exOf(c).vsApps >= 2,
    headline: (c) =>
      exOf(c).vsApps === 2 ? `친정과 두 번 만나 두 번 다 골, ${exOf(c).name}` : `친정 상대로 또 넣었다, ${exOf(c).name} 맞대결 ${exOf(c).vsGoals}골째`,
    body: (c) =>
      `${
        exOf(c).vsApps === 2
          ? `팀을 떠난 뒤 옛 동료들의 골문에 넣은 골이 벌써 ${exOf(c).vsGoals}골입니다`
          : `팀을 떠난 뒤 ${josa(c.club, '을/를')} ${times(exOf(c).vsApps)} 상대해 ${exOf(c).vsGoals}골을 넣었습니다`
      }. 이번에도 그 이름이 득점란에 있습니다.`,
  },
  {
    id: 'rv-exgoal-17',
    on: 'ex_goal',
    fits: (c) => exOf(c).wonWithUs && exOf(c).attitude === 'respect',
    headline: (c) => `우승을 함께한 ${josa(exOf(c).name, '이/가')} 골로 인사했다`,
    body: (c) =>
      `${josa(c.club, '이/가')} 트로피를 들던 시즌에 함께 있던 선수입니다. 그래서인지 ${josa(exOf(c).name, '은/는')} 골을 넣고 잠깐 좋아한 뒤 옛 응원석을 향해 두 손을 들었습니다.`,
  },
  {
    id: 'rv-exgoal-18',
    on: 'ex_goal',
    fits: (c) => exMinute(c) !== undefined && exOf(c).leftWhen.startsWith('이번 시즌'),
    headline: (c) => `떠난 지 얼마 됐다고, ${exOf(c).name} ${at(exMinute(c)!)} 친정 상대 골`,
    body: (c) =>
      `한 시즌에 두 팀 유니폼을 다 입은 셈입니다. ${c.club} 선수였던 ${josa(exOf(c).name, '이/가')} 같은 시즌에 ${c.opp} 선수로 골을 넣었고, 결과는 ${now(c)}입니다.`,
  },

  /* ------------------------------------------------------------------ he set one up, or was the best man */
  {
    id: 'rv-exassist-1',
    on: 'ex_assist',
    fits: (c) => lost(c) && exOf(c).match!.assists > 0,
    headline: (c) => `골보다 아픈 도움, ${exOf(c).name}에게 당했다`,
    body: (c) =>
      `${whenLeft(exOf(c))} 떠난 ${josa(exOf(c).name, '이/가')} 도움 ${exOf(c).match!.assists}개를 기록했습니다. ${exOf(c).apps}경기 동안 같은 편에서 보던 패스를 ${josa(c.club, '은/는')} 이번에 막지 못했습니다.`,
  },
  {
    id: 'rv-exassist-2',
    on: 'ex_assist',
    fits: (c) => (won(c) || level(c)) && exOf(c).match!.assists > 0,
    headline: (c) => `도움은 ${exOf(c).name}, 그래도 지지 않은 ${c.club}`,
    body: (c) =>
      `${c.opp}의 골 뒤에는 ${c.club} 출신 ${exOf(c).name}의 도움이 있었습니다. 경기는 ${now(c)}, 옛 제자가 친정을 무너뜨리는 데까지는 가지 못했습니다.`,
  },
  {
    id: 'rv-exassist-3',
    on: 'ex_assist',
    fits: (c) => exOf(c).match!.isMom || exOf(c).match!.rating >= 8,
    headline: (c) => `${exOf(c).name} 평점 ${exOf(c).match!.rating.toFixed(1)}, 하필 친정을 만난 날에`,
    body: (c) =>
      `${whenLeft(exOf(c))} ${josa(c.club, '을/를')} 떠난 선수가 ${exOf(c).match!.isMom ? '경기 최우수 선수로 뽑혔습니다' : `${c.opp}에서 이런 점수를 받았습니다`}. 친정 팬들에게는 반갑지 않은 숫자이고, 스코어는 ${now(c)}입니다.`,
  },
  {
    id: 'rv-exassist-4',
    on: 'ex_assist',
    fits: (c) => soldFor(c) && exOf(c).match!.assists > 0,
    headline: (c) => `€${exOf(c).feeM}M의 ${exOf(c).name}, 이번엔 도움으로 친정을 찔렀다`,
    body: (c) =>
      `${josa(c.club, '이/가')} 그를 보내며 받은 돈은 €${exOf(c).feeM}M입니다. 그 선수가 도움 ${exOf(c).match!.assists}개를 올린 맞대결은 ${josa(now(c), '으로/로')} 끝났습니다.`,
  },
  {
    id: 'rv-exassist-5',
    on: 'ex_assist',
    fits: (c) => exOf(c).assists >= 3 && exOf(c).match!.assists > 0,
    headline: (c) => `패스를 받는 쪽만 바뀌었다, 친정을 만난 ${exOf(c).name}`,
    body: (c) =>
      `${c.club}에서 도움 ${exOf(c).assists}개를 남기고 간 ${exOf(c).name}입니다. 이번에는 ${c.opp} 동료의 골을 도왔고, 평점은 ${exOf(c).match!.rating.toFixed(1)}입니다.`,
  },
  {
    id: 'rv-exassist-6',
    on: 'ex_assist',
    fits: (c) => c.them >= 3 && exOf(c).match!.assists > 0,
    headline: (c) => `${c.them}골 내준 날, 그 안에 ${exOf(c).name}의 이름이 있다`,
    body: (c) =>
      `친정을 만난 ${josa(exOf(c).name, '이/가')} ${c.opp}의 득점에 도움 ${exOf(c).match!.assists}개를 보탰습니다. ${c.club} 벤치가 모를 리 없는 선수였습니다.`,
  },

  /* ------------------------------------------------------------------ we won to nil with him on the pitch */
  {
    id: 'rv-exwall-1',
    on: 'ex_wall',
    fits: (c) => !exOf(c).isGk && exOf(c).positionWord !== '수비수',
    headline: (c) => `${exOf(c).name}, 친정 골문은 끝내 못 열었다`,
    body: (c) =>
      `${josa(c.club, '을/를')} 떠난 ${exOf(c).positionWord} ${josa(exOf(c).name, '이/가')} 골 없이 경기를 마쳤습니다. ${josa(c.club, '은/는')} 무실점으로 ${now(c)} 승리를 챙겼습니다.`,
  },
  {
    id: 'rv-exwall-2',
    on: 'ex_wall',
    fits: all(scoresGoals, soldFor, (c) => exOf(c).vsGoals === 0),
    headline: (c) => `€${exOf(c).feeM}M에 보낸 ${exOf(c).name}, 친정에는 골이 없다`,
    body: (c) =>
      `이적료 €${exOf(c).feeM}M을 남기고 간 ${josa(exOf(c).name, '이/가')} 옛 동료들을 넘지 못했습니다. ${c.club} 골문은 끝날 때까지 닫혀 있었습니다.`,
  },
  {
    id: 'rv-exwall-3',
    on: 'ex_wall',
    fits: (c) => exOf(c).isGk && exOf(c).match!.minutes >= 90 && c.goals.every((g) => !g.ownGoal),
    headline: (c) => `친정에 ${c.us}골 내준 골키퍼 ${exOf(c).name}`,
    body: (c) =>
      `${c.opp} 골문은 ${c.club}에서 ${exOf(c).apps}경기를 뛴 ${josa(exOf(c).name, '이/가')} 지켰습니다. 그의 버릇을 아는 옛 동료들이 ${c.us}골을 넣었고, ${c.opp}의 골은 끝내 나오지 않았습니다.`,
  },
  {
    id: 'rv-exwall-4',
    on: 'ex_wall',
    fits: (c) => exOf(c).positionWord === '수비수' && exOf(c).match!.minutes >= 90,
    headline: (c) => `수비수 ${exOf(c).name}, 친정을 막지 못했다`,
    body: (c) =>
      `${whenLeft(exOf(c))} 팀을 옮긴 ${josa(exOf(c).name, '이/가')} ${c.opp} 수비진에서 90분을 뛰었습니다. 막아야 할 상대가 옛 동료들이었던 이날, ${josa(c.club, '은/는')} ${josa(now(c), '으로/로')} 이겼습니다.`,
  },
  {
    id: 'rv-exwall-5',
    on: 'ex_wall',
    fits: (c) => !exOf(c).isGk && exOf(c).match!.rating < 6.8,
    headline: (c) => `친정을 만난 ${exOf(c).name}, 평점은 ${exOf(c).match!.rating.toFixed(1)}`,
    body: (c) =>
      `${exOf(c).name}에게 이번 ${c.club}전은 빨리 잊고 싶은 경기일 겁니다. 골도 도움도 없이 ${c.opp}의 무득점 패배를 함께 안았습니다.`,
  },
  {
    id: 'rv-exwall-6',
    on: 'ex_wall',
    fits: (c) => scoresGoals(c) && exOf(c).apps >= 20,
    headline: (c) => `${exOf(c).apps}경기 뛴 팀을 넘지 못한 ${exOf(c).name}`,
    body: (c) =>
      `이 팀이 어떻게 막는지 ${exOf(c).name}만큼 아는 선수도 드뭅니다. 알고도 길을 찾지 못했고, ${josa(c.opp, '은/는')} 한 골도 넣지 못했습니다.`,
  },
  {
    id: 'rv-exwall-7',
    on: 'ex_wall',
    fits: (c) => !exOf(c).isGk && exOf(c).attitude === 'provoke' && c.oppOnTarget >= 1,
    headline: (c) => `${exOf(c).name}, 친정 앞에서 세리머니 할 일이 없었다`,
    body: (c) =>
      `${c.club} 응원석이 걱정하던 장면은 나오지 않았습니다. ${josa(exOf(c).name, '이/가')} 뛴 ${josa(c.opp, '은/는')} 유효 슈팅 ${c.oppOnTarget}개를 남기고 득점 없이 졌습니다.`,
  },
  {
    id: 'rv-exwall-8',
    on: 'ex_wall',
    fits: (c) => scoresGoals(c) && exOf(c).vsApps >= 2 && exOf(c).vsGoals === 0,
    headline: (c) => `친정 상대 ${exOf(c).vsApps}경기째 무득점, ${exOf(c).name}`,
    body: (c) =>
      `${josa(exOf(c).name, '이/가')} 떠난 팀을 만난 것은 이번이 ${nth(exOf(c).vsApps)}입니다. 이번에도 골은 없었고, ${josa(c.club, '은/는')} 실점 없이 이겼습니다.`,
  },
  {
    id: 'rv-exwall-9',
    on: 'ex_wall',
    fits: (c) => exOf(c).mood === 'warm',
    headline: (c) => `안부는 따뜻했고 스코어는 차가웠다, ${c.opp}전 ${now(c)}`,
    body: (c) =>
      `${josa(c.manager, '과/와')} ${josa(exOf(c).name, '은/는')} 경기 전 좋은 말을 주고받은 사이입니다. 그라운드에서는 봐주는 것이 없었고, 옛 제자의 팀은 한 골도 얻지 못했습니다.`,
  },
  {
    id: 'rv-exwall-10',
    on: 'ex_wall',
    fits: (c) => exOf(c).isGk,
    headline: (c) => `골키퍼 ${exOf(c).name}, 이번엔 반대편 골대 앞에 섰다`,
    body: (c) =>
      `${c.club} 유니폼을 입고 ${exOf(c).apps}경기에 나섰던 골키퍼입니다. 상대 팀 장갑을 끼고 만난 친정에 ${josa(c.opp, '은/는')} ${josa(now(c), '으로/로')} 졌습니다.`,
  },

  /* ------------------------------------------------------------------ he was there, and nothing happened */
  {
    id: 'rv-exquiet-1',
    on: 'ex_quiet',
    fits: (c) => c.venue === 'home' && !exOf(c).isGk,
    headline: (c) => `이번엔 원정 라커룸으로, 돌아온 ${exOf(c).name}`,
    body: (c) =>
      `${whenLeft(exOf(c))} 떠난 ${josa(exOf(c).name, '이/가')} ${c.opp} 선수로 옛 안방을 밟았습니다. ${exOf(c).apps}경기를 뛰었던 팀을 상대로 골도 도움도 없이 돌아갔습니다.`,
  },
  {
    id: 'rv-exquiet-2',
    on: 'ex_quiet',
    fits: (c) => c.venue === 'away' && !exOf(c).isGk,
    headline: (c) => `${c.opp} 선수로 친정을 맞이한 ${exOf(c).name}`,
    body: (c) =>
      `이번에는 손님이 ${c.club}, 주인이 ${exOf(c).name}입니다. 공격 포인트 없이 평점 ${exOf(c).match!.rating.toFixed(1)}, 경기는 ${josa(now(c), '으로/로')} 끝났습니다.`,
  },
  {
    id: 'rv-exquiet-3',
    on: 'ex_quiet',
    fits: (c) => lost(c) && scoresGoals(c) && c.them >= 2,
    headline: (c) => `${josa(c.opp, '은/는')} 이겼지만 ${exOf(c).name}의 골은 없었다`,
    body: (c) =>
      `${c.club} 팬들이 가장 걱정한 이름은 기록지의 골 칸에 없었습니다. 정작 문제는 다른 선수들이었고, 내준 골은 모두 ${c.them}골입니다.`,
  },
  {
    id: 'rv-exquiet-4',
    on: 'ex_quiet',
    fits: all(level, scoresGoals),
    headline: (c) => `비긴 친정전, ${exOf(c).name}의 하루는 조용했다`,
    body: (c) =>
      `옛 제자를 막는 일은 그런대로 해냈습니다. ${josa(exOf(c).name, '은/는')} 골도 도움도 남기지 못했고, ${josa(c.club, '과/와')} ${josa(c.opp, '은/는')} ${josa(now(c), '으로/로')} 비겼습니다.`,
  },
  {
    id: 'rv-exquiet-5',
    on: 'ex_quiet',
    fits: (c) => exOf(c).seasons >= 2 && !exOf(c).isGk,
    headline: (c) => `${exOf(c).seasons}시즌을 함께한 ${exOf(c).name}, 이제는 건너편에`,
    body: (c) =>
      `${josa(exOf(c).name, '이/가')} ${c.club}에 남긴 기록은 ${exOf(c).seasons}시즌 ${exOf(c).apps}경기입니다. 상대 팀 선수로 만난 이날은 공격 포인트 칸이 비었습니다.`,
  },
  {
    id: 'rv-exquiet-6',
    on: 'ex_quiet',
    fits: (c) => won(c) && soldFor(c) && !exOf(c).isGk,
    headline: (c) => `보낸 선수에게 당하지 않았다, ${c.opp}전 ${now(c)}`,
    body: (c) =>
      `${josa(exOf(c).name, '을/를')} 내주고 €${exOf(c).feeM}M을 받은 것이 ${c.club}입니다. 친정을 상대한 그에게 골도 도움도 없었고, 이긴 쪽도 ${c.club}입니다.`,
  },
  {
    id: 'rv-exquiet-7',
    on: 'ex_quiet',
    fits: (c) => exOf(c).mood === 'edgy' && !exOf(c).isGk,
    headline: (c) => `문자는 날카로웠고 경기는 조용했다, ${exOf(c).name}`,
    body: (c) =>
      `${josa(c.manager, '과/와')} 껄끄럽게 연락을 끝냈던 ${exOf(c).name}입니다. 맞대결에서는 골도 세리머니도 없었고, 두 사람의 일은 기록지에 남지 않았습니다.`,
  },
  {
    id: 'rv-exquiet-8',
    on: 'ex_quiet',
    fits: (c) => won(c) && !exOf(c).isGk,
    headline: (c) => `옛 제자가 보는 앞에서 이겼다, ${c.opp}전 ${now(c)}`,
    body: (c) =>
      `${c.club}에서 ${exOf(c).apps}경기를 뛴 ${josa(exOf(c).name, '이/가')} 이번에는 ${c.opp} 편에 섰습니다. 친정을 상대로 남긴 골과 도움은 없고, 웃은 쪽은 ${c.club}입니다.`,
  },
  /* ------------------------------------------------------------------ true of any match, for a tie the others cannot tell */
  {
    id: 'rv-heated-28',
    on: 'heated',
    fits: (c) => rv(c).p >= 2 && hasBite(c),
    headline: (c) => `신경전 ${nth(rv(c).p)} 판, ${c.club} ${now(c)} ${c.opp}`,
    body: (c) =>
      `${rv(c).p >= 4 ? '만날 때마다 말이 많아지는' : '몇 번 안 만났는데도 말이 많은'} 두 팀입니다. ${josa(now(c), '으로/로')} 끝난 이번 경기까지 맞대결 전적은 ${record(rv(c))}입니다.`,
  },
  {
    id: 'rv-heated-29',
    on: 'heated',
    fits: (c) => won(c) && hasBite(c) && rv(c).w >= 1,
    headline: (c) => `편하지 않은 ${c.opp} 상대로 챙긴 승리, ${now(c)}`,
    body: (c) =>
      `신경전 상대에게 이긴 날은 기록지도 한 번 더 보게 됩니다. 이 대진에서 ${josa(c.club, '이/가')} 거둔 승리는 이번이 ${nth(rv(c).w)}입니다.`,
  },
  {
    id: 'rv-heated-30',
    on: 'heated',
    fits: all(lost, metBefore),
    headline: (c) => `${now(c)}, ${c.opp}에 할 말이 하나 더 쌓였다`,
    body: (c) =>
      `${c.club} 팬들이 가볍게 넘기기 어려운 상대에게 졌습니다. 맞대결 전적은 이제 ${record(rv(c))}입니다.`,
  },
  {
    id: 'rv-rival-50',
    on: 'rival',
    headline: (c) => `${c.club} ${now(c)} ${c.opp}, 라이벌전 기록에 한 줄 추가`,
    body: (c) =>
      `이 대진은 스코어보다 상대 이름이 먼저 눈에 들어옵니다. ${rv(c).p}경기를 치른 지금 전적은 ${record(rv(c))}입니다.`,
  },
  {
    id: 'rv-rival-51',
    on: 'rival',
    fits: level,
    headline: (c) => `라이벌 ${josa(c.opp, '과/와')} ${now(c)}, 놀릴 거리는 양쪽 다 없다`,
    body: (c) =>
      `${c.club} 팬도 ${c.opp} 팬도 시원하게 웃기는 어려운 결과입니다. ${times(rv(c).p)} 만나는 동안 전적은 ${josa(record(rv(c)), '이/가')} 됐습니다.`,
  },
  {
    id: 'rv-exwall-11',
    on: 'ex_wall',
    headline: (c) => `${exOf(c).name}의 팀, ${c.club} 골문은 열지 못했다`,
    body: (c) =>
      `${c.club}에서 ${exOf(c).apps}경기를 뛴 ${josa(exOf(c).name, '이/가')} ${c.opp} 선수로 친정을 만났습니다. 스코어는 ${now(c)}, 그의 팀에는 골이 없었습니다.`,
  },
  {
    id: 'rv-exquiet-9',
    on: 'ex_quiet',
    fits: (c) => !exOf(c).isGk,
    headline: (c) => `${exOf(c).name} 대 친정, 이번에는 조용히 지나갔다`,
    body: (c) =>
      `${c.club}에서 ${exOf(c).apps}경기를 뛰었고 지금은 ${c.opp}에 있는 선수입니다. ${josa(now(c), '으로/로')} 끝난 이번 맞대결에서 그가 남긴 골과 도움은 없습니다.`,
  },

  /* ------------------------------------------------------------- pledge: a bold word on the phone, and the score */
  {
    id: 'rv-pledge-1',
    on: 'pledge',
    fits: won,
    headline: (c) => `말한 대로 됐다, ${c.opp}전 ${now(c)}`,
    body: (c) =>
      `${rv(c).manager}에게 보낸 자신만만한 답장은 졌다면 두고두고 인용될 문장이었습니다. ${now(c)} 승리로 그 말은 허풍이 아니라 예고편이 됐습니다.`,
  },
  {
    id: 'rv-pledge-2',
    on: 'pledge',
    fits: won,
    headline: (c) => `${rv(c).manager}에게 보낸 두 번째 답장은 스코어였다`,
    body: (c) =>
      `첫 번째는 경기 전에 보낸 문자였습니다. 두 번째는 전광판에 뜬 숫자, ${now(c)} 그대로입니다. ${c.manager}의 장담에 선수들이 결과를 붙여 줬습니다.`,
  },
  {
    id: 'rv-pledge-3',
    on: 'pledge',
    fits: won,
    headline: (c) => `주워 담을 말이 없는 퇴근길, ${c.manager} 웃었다`,
    body: (c) =>
      `세게 말한 감독은 지는 날 그 말부터 돌려받습니다. ${c.opp}전이 ${now(c)} 승리로 끝나면서 ${josa(c.manager, '이/가')} 돌려받을 말은 남지 않았습니다.`,
  },
  {
    id: 'rv-pledge-4',
    on: 'pledge',
    fits: all(won, (c) => c.late !== undefined),
    headline: (c) => `${at(c.late!.minute)}까지는 아슬아슬했던 감독의 장담`,
    body: (c) =>
      `자신 있게 답장한 값은 오래 기다려야 나왔습니다. ${at(c.late!.minute)} ${c.late!.name}의 결승골이 들어가고서야 ${c.manager}의 말은 맞는 말이 됐습니다.`,
  },
  {
    id: 'rv-pledge-5',
    on: 'pledge',
    fits: all(won, (c) => c.us - c.them >= 3),
    headline: (c) => `감독의 말보다 스코어가 더 셌다, ${now(c)}`,
    body: (c) =>
      `${josa(c.manager, '이/가')} ${rv(c).manager}에게 건넨 답도 얌전하지는 않았습니다. 그런데 ${c.opp}전이 이렇게 끝나고 보니 말이 오히려 겸손해 보입니다.`,
  },
  {
    id: 'rv-pledge-6',
    on: 'pledge',
    fits: all(won, (c) => c.trailedBy >= 1),
    headline: (c) => `한때 놀림감이 될 뻔한 한마디, ${josa(now(c), '으로/로')} 살아났다`,
    body: (c) =>
      `한때 앞서 있던 쪽은 ${c.opp}, 경기 전 큰소리는 ${c.club} 쪽이었습니다. 뒤집은 스코어가 ${c.manager}의 체면까지 같이 건져 올렸습니다.`,
  },
  {
    id: 'rv-pledge-7',
    on: 'pledge',
    fits: level,
    headline: (c) => `큰소리는 절반만 맞았다, ${c.opp}전 ${now(c)}`,
    body: (c) =>
      `지지 않았으니 틀린 말은 아니고, 이기지 못했으니 맞는 말도 아닙니다. ${josa(c.manager, '이/가')} 보낸 답장 옆에는 동그라미도 가위표도 아닌 세모가 남았습니다.`,
  },
  {
    id: 'rv-pledge-8',
    on: 'pledge',
    fits: level,
    headline: (c) => `큰소리를 거둘 필요는 없는 스코어, ${c.opp}전 ${now(c)}`,
    body: (c) =>
      `경기 전 ${josa(c.manager, '이/가')} ${rv(c).manager}에게 보낸 말은 꽤 뜨거웠습니다. 승부가 나지 않은 덕분에 그 말로 놀림받을 일도, 어깨를 펼 일도 없게 됐습니다.`,
  },
  {
    id: 'rv-pledge-9',
    on: 'pledge',
    fits: all(level, (c) => c.us === 0),
    headline: (c) => `말은 넘쳤는데 골은 없었다, ${c.opp}전 0-0`,
    body: (c) =>
      `${c.manager}의 답장에는 힘이 잔뜩 들어가 있었습니다. 정작 ${c.club}도 ${c.opp}도 경기에서는 골망을 흔들지 못했습니다.`,
  },
  {
    id: 'rv-pledge-10',
    on: 'pledge',
    fits: all(level, (c) => c.lateLevelled?.name !== undefined),
    headline: (c) => `${at(c.lateLevelled!.minute)}까지만 맞는 말이었다`,
    body: (c) =>
      `앞서 있는 동안에는 ${c.manager}의 장담도 멀쩡했습니다. ${c.opp} ${c.lateLevelled!.name}의 동점골이 들어간 뒤로 그 답장은 반쪽짜리가 됐습니다.`,
  },
  {
    id: 'rv-pledge-11',
    on: 'pledge',
    fits: lost,
    headline: (c) => `문자는 이겼고 경기는 졌다, ${c.opp}전 ${now(c)}`,
    body: (c) =>
      `경기 전 말싸움에서는 ${josa(c.manager, '이/가')} 한 발도 물러서지 않았습니다. ${rv(c).manager}의 대답은 문자가 아니라 스코어로 돌아왔습니다.`,
  },
  {
    id: 'rv-pledge-12',
    on: 'pledge',
    fits: lost,
    headline: () => `시원했던 답장, 속이 쓰린 결과`,
    body: (c) =>
      `${josa(c.opp, '을/를')} 앞둔 ${c.manager}의 말은 거침이 없었습니다. 경기는 ${now(c)} 패배로 끝났고, 시원함은 상대 벤치가 가져갔습니다.`,
  },
  {
    id: 'rv-pledge-13',
    on: 'pledge',
    fits: all(lost, (c) => c.them - c.us >= 3),
    headline: (c) => `${now(c)}, 하필 큰소리친 날에`,
    body: (c) =>
      `지는 날은 어느 감독에게나 옵니다. 다만 ${josa(c.manager, '은/는')} 하필 ${rv(c).manager}에게 세게 말해 둔 경기에서 ${c.them}골을 내줬습니다.`,
  },
  {
    id: 'rv-pledge-14',
    on: 'pledge',
    fits: all(lost, (c) => c.lateLoss?.name !== undefined),
    headline: (c) => `${at(c.lateLoss!.minute)}에 뒤집힌 장담`,
    body: (c) =>
      `${c.opp} ${c.lateLoss!.name}의 결승골이 들어가기 전까지는 ${c.manager}의 말을 틀렸다고 하기 어려웠습니다. 끝나고 나니 스코어는 ${now(c)}, 틀린 말이 됐습니다.`,
  },
  {
    id: 'rv-pledge-15',
    on: 'pledge',
    fits: lost,
    headline: (c) => `${c.manager}의 한마디, ${c.opp}에 지고 되돌아왔다`,
    body: (c) =>
      `큰소리는 이기면 자신감이지만 지면 빌미가 됩니다. ${c.opp} 팬들은 ${now(c)} 옆에 그 한마디를 두고두고 붙여 놓을 겁니다.`,
  },

  /* ------------------------------------------------------------------ the old pupil on the other side is a goalkeeper */
  {
    id: 'rv-exquiet-10',
    on: 'ex_quiet',
    fits: (c) => exOf(c).isGk && exOf(c).match!.minutes >= 60 && c.us === 0,
    headline: (c) => `옛 수문장 ${exOf(c).name}에게 막혔다, ${c.opp}전 ${now(c)}`,
    body: (c) =>
      `${c.club} 유니폼을 입고 ${exOf(c).apps}경기에 나섰던 골키퍼입니다. 이번에는 ${c.opp} 골문을 지키며 친정에 한 골도 내주지 않았습니다.`,
  },
  {
    id: 'rv-exquiet-11',
    on: 'ex_quiet',
    fits: (c) => exOf(c).isGk && exOf(c).match!.minutes >= 90 && c.us >= 1 && c.goals.every((g) => !g.ownGoal),
    headline: (c) => `${c.opp} 골문에 선 옛 골키퍼 ${exOf(c).name}`,
    body: (c) =>
      `${josa(exOf(c).name, '이/가')} ${c.club}에서 골문을 지킨 것은 ${exOf(c).apps}경기입니다. 이번에는 건너편 골대에서 옛 동료들에게 ${c.us}골을 내줬고, 경기는 ${josa(now(c), '으로/로')} 끝났습니다.`,
  },
  {
    id: 'rv-exquiet-12',
    on: 'ex_quiet',
    fits: (c) => exOf(c).isGk,
    headline: (c) => `골키퍼 ${exOf(c).name}, 친정을 상대로 장갑을 꼈다`,
    body: (c) =>
      `${c.club}에서 ${exOf(c).apps}경기를 뛰었던 골키퍼가 ${c.opp} 선수로 나왔습니다. ${josa(now(c), '으로/로')} 끝난 맞대결에서 그가 받은 평점은 ${exOf(c).match!.rating.toFixed(1)}입니다.`,
  },
  /* ------------------------------------------------------------- a league match in the season of a tie with the same club */
  {
    id: 'rv-heated-31',
    on: 'heated',
    fits: all(won, unpaid, afterTie('ko_loss')),
    headline: (c) => `${cupWord(c)}에서 당한 탈락, 리그에서 ${josa(now(c), '으로/로')} 갚았다`,
    body: (c) =>
      `${thatDay(c)}에서 ${josa(c.club, '을/를')} 떨어뜨린 ${josa(c.opp, '을/를')} 리그에서 다시 만났습니다. 떠난 대회로 돌아갈 수는 없지만 승점 3점은 ${c.club}의 몫입니다.`,
  },
  {
    id: 'rv-heated-32',
    on: 'heated',
    fits: all(won, afterTie('ko_loss'), (c) => mem(c).met === 0 && !leagueHadBeen('L')(c)),
    headline: (c) => `${c.opp}, ${cupWord(c)}에서는 웃고 리그에서는 고개를 숙였다`,
    body: (c) =>
      `${josa(c.opp, '은/는')} ${thatDay(c)}에서 ${josa(c.club, '을/를')} 밀어낸 팀입니다. 이번 리그 경기는 ${now(c)}, 말을 먼저 걸 차례가 ${c.club} 팬들에게 왔습니다.`,
  },
  {
    id: 'rv-heated-33',
    on: 'heated',
    fits: all(level, afterTie('ko_loss')),
    headline: (c) => `${cupWord(c)} 탈락 뒤 다시 만난 ${c.opp}, 이번에는 ${now(c)}`,
    body: (c) =>
      `${thatDay(c)}에서 멈춰 섰던 ${josa(c.club, '이/가')} 같은 상대와 리그 경기를 치렀습니다. 이번에는 짐을 싸는 쪽 없이 승점을 1점씩 나눴습니다.`,
  },
  {
    id: 'rv-heated-34',
    on: 'heated',
    fits: all(lost, unpaid, afterTie('ko_loss'), (c) => !leagueHadBeen('W')(c)),
    headline: (c) => `이번 시즌 ${c.opp}, ${cupWord(c)}에 이어 리그에서도 막혔다`,
    body: (c) =>
      `${thatDay(c)} 탈락을 안긴 팀에 리그에서도 ${josa(now(c), '으로/로')} 졌습니다. 한 시즌에 두 대회에서 같은 상대에게 발목을 잡힌 ${c.club}입니다.`,
  },
  {
    id: 'rv-heated-35',
    on: 'heated',
    fits: all(won, unanswered, afterTie('ko_win')),
    headline: (c) => `${cupWord(c)}에 이어 리그에서도 ${josa(c.opp, '을/를')} 이겼다, ${now(c)}`,
    body: (c) =>
      `${josa(c.opp, '은/는')} ${thatDay(c)}에서 이미 ${c.club}에 밀려 탈락한 팀입니다. 갚을 기회였던 리그 ${c.round}라운드에서도 ${josa(c.club, '을/를')} 넘지 못했습니다.`,
  },
  {
    id: 'rv-heated-36',
    on: 'heated',
    fits: all(level, afterTie('ko_win')),
    headline: (c) => `${cupWord(c)}에서 떨어진 ${c.opp}, 리그에서는 승점 1점을 챙겼다`,
    body: (c) =>
      `${thatDay(c)}에서 ${josa(c.club, '과/와')} 붙어 짐을 쌌던 팀입니다. 다시 만난 리그 경기는 ${josa(now(c), '으로/로')} 끝나 어느 쪽도 크게 웃지 못했습니다.`,
  },
  {
    id: 'rv-heated-37',
    on: 'heated',
    fits: all(lost, unanswered, afterTie('ko_win')),
    headline: (c) => `${cupWord(c)}에서 떨어뜨린 팀에 리그에서 졌다, ${now(c)}`,
    body: (c) =>
      `${josa(c.opp, '은/는')} ${thatDay(c)}에서 ${josa(c.club, '이/가')} 돌려세운 상대입니다. 그 탈락을 리그 ${c.round}라운드에서 갚았고, 승점 3점도 함께 챙겼습니다.`,
  },
  {
    id: 'rv-rival-52',
    on: 'rival',
    fits: all(won, unpaid, afterTie('ko_loss')),
    headline: (c) => `라이벌 ${c.opp}에 당한 탈락, 같은 시즌 안에 되갚았다`,
    body: (c) =>
      `${thatDay(c)}에서 ${josa(c.club, '을/를')} 떨어뜨린 팀이 ${c.opp}입니다. 리그에서 다시 만난 결과는 ${now(c)}, ${c.club} 팬들이 오래 들고 다닐 만한 스코어입니다.`,
  },
  {
    id: 'rv-rival-53',
    on: 'rival',
    fits: all(level, unpaid, afterTie('ko_loss')),
    headline: (c) => `${cupWord(c)}에서는 탈락, 리그에서는 무승부… ${c.opp}에 남은 빚`,
    body: (c) =>
      `${thatDay(c)}에서 라이벌에게 밀려난 ${c.club}입니다. 갚을 기회였던 리그 맞대결은 ${josa(now(c), '으로/로')} 끝났고, 챙긴 것은 승점 1점입니다.`,
  },
  {
    id: 'rv-rival-54',
    on: 'rival',
    fits: all(lost, unpaid, afterTie('ko_loss'), (c) => !leagueHadBeen('W')(c)),
    headline: (c) => `이번 시즌 ${c.opp}, ${cupWord(c)}에서도 리그에서도 못 넘었다`,
    body: (c) =>
      `${thatDay(c)}에서 라이벌에게 탈락당한 ${josa(c.club, '이/가')} 리그에서도 ${josa(now(c), '으로/로')} 졌습니다. ${c.club} 팬들은 당분간 ${c.opp} 이야기를 피하고 싶을 겁니다.`,
  },
  {
    id: 'rv-rival-55',
    on: 'rival',
    fits: all(won, unanswered, afterTie('ko_win')),
    headline: (c) => `${cupWord(c)}에 이어 리그에서도, 라이벌 ${josa(c.opp, '을/를')} 꺾었다`,
    body: (c) =>
      `${thatDay(c)}에서 라이벌을 떨어뜨린 ${josa(c.club, '이/가')} 리그에서도 ${josa(now(c), '으로/로')} 이겼습니다. ${c.opp} 팬들은 일정표에서 이 이름을 지우고 싶을 겁니다.`,
  },
  {
    id: 'rv-rival-56',
    on: 'rival',
    fits: all(level, afterTie('ko_win'), (c) => !leagueHadBeen('W')(c)),
    headline: (c) => `${cupWord(c)}에서 떨어뜨린 라이벌, 리그에서는 ${now(c)}`,
    body: (c) =>
      `${thatDay(c)}에서 ${josa(c.opp, '을/를')} 돌려세운 ${josa(c.club, '이/가')} 리그에서는 이기지 못했습니다. ${josa(c.opp, '은/는')} 승점 1점으로 체면을 조금 차렸습니다.`,
  },
  {
    id: 'rv-rival-57',
    on: 'rival',
    fits: all(lost, unanswered, afterTie('ko_win'), (c) => !leagueHadBeen('W')(c)),
    headline: (c) => `${cupWord(c)} 탈락 갚으러 나온 ${c.opp}, 리그에서 이겼다`,
    body: (c) =>
      `${thatDay(c)}에서 ${c.club}에 밀렸던 팀입니다. 이번 라이벌전은 ${c.club}의 ${now(c)} 패배, ${cupWord(c)}에서 웃은 쪽과 리그에서 웃은 쪽이 갈렸습니다.`,
  },

  /* ------------------------------------------------------------- an old day that has been answered since */
  {
    id: 'rv-heated-38',
    on: 'heated',
    fits: all(clear, recalls('final_win', 'final_loss')),
    headline: (c) => `결승에서 만났던 ${c.opp}, 이번에는 ${now(c)}`,
    body: (c) =>
      `${mem(c).when} ${cupOf(mem(c))} 우승컵을 놓고 붙었던 두 팀입니다. 그날 트로피는 ${josa(mem(c).kind === 'final_win' ? c.club : c.opp, '이/가')} 가져갔고, 이번에는 ${
        c.result === 'D' ? '두 팀이 비겼습니다' : `${josa(c.result === 'W' ? c.club : c.opp, '이/가')} 이겼습니다`
      }.`,
  },
  {
    id: 'rv-heated-39',
    on: 'heated',
    fits: (c) => won(c) && paid(c) && theirDay(c) && sinceW(c) > sinceL(c),
    headline: (c) => `한때 아팠던 ${c.opp}전, 요즘은 ${c.club} 쪽이다`,
    body: (c) =>
      `${josa(thatDay(c), '은/는')} ${c.opp}의 날이었습니다. 그 뒤로 ${josa(c.club, '이/가')} ${times(sinceW(c))} 이겼고, 이번 ${now(c)} 승리로 하나를 더했습니다.`,
  },
  {
    id: 'rv-heated-40',
    on: 'heated',
    fits: all(lost, paid, unanswered, theirDay),
    headline: (c) => `갚은 줄 알았던 ${c.opp}에 다시 졌다, ${now(c)}`,
    body: (c) =>
      `${thatDay(c)}의 빚은 그 뒤 ${josa(c.club, '이/가')} ${times(sinceW(c))} 이기면서 덮은 줄 알았습니다. 이번 패배로 ${c.opp}에 갚을 것이 새로 생겼습니다.`,
  },
  {
    id: 'rv-heated-41',
    on: 'heated',
    fits: all(level, paid, theirDay),
    headline: (c) => `서로 울려 본 사이, ${c.opp}전 ${now(c)}`,
    body: (c) =>
      `${thatDay(c)}에서는 ${josa(c.opp, '이/가')} 웃었고, 그 뒤로는 ${josa(c.club, '이/가')} 웃은 날도 있습니다. 이번에는 어느 쪽도 이기지 못했습니다.`,
  },
  {
    id: 'rv-heated-42',
    on: 'heated',
    fits: all(won, answered, ourDay),
    headline: (c) => `주고받던 ${c.opp}전, 이번에는 ${c.club} 차례였다`,
    body: (c) =>
      `${thatDay(c)}에서는 ${josa(c.club, '이/가')} 웃었고, 그 뒤 ${josa(c.opp, '이/가')} ${times(sinceL(c))} 이겼습니다. 이번 ${now(c)} 승리로 갚을 차례는 다시 ${c.opp} 쪽입니다.`,
  },
  {
    id: 'rv-heated-43',
    on: 'heated',
    fits: all(notWon, answered, unpaid, ourDay),
    headline: (c) => `이겨 본 기억이 멀어진다, ${c.opp}전 ${now(c)}`,
    body: (c) =>
      `${josa(c.club, '이/가')} ${c.opp} 앞에서 웃었던 것은 ${thatDay(c)}입니다. 그 뒤로 ${josa(c.opp, '이/가')} ${times(sinceL(c))} 이겼고, 이번에도 ${josa(c.club, '은/는')} 이기지 못했습니다.`,
  },
  {
    id: 'rv-rival-58',
    on: 'rival',
    fits: all(won, paid, unanswered, theirDay),
    headline: (c) => `빚은 진작 갚았고 이번에도 이겼다, ${c.opp}전 ${now(c)}`,
    body: (c) =>
      `${thatDay(c)} 때문에 이름만 들어도 껄끄럽던 라이벌입니다. 그날 뒤로 ${josa(c.club, '이/가')} ${times(sinceW(c))} 이겼고, 이번에 한 번을 더 보탰습니다.`,
  },
  {
    id: 'rv-rival-59',
    on: 'rival',
    fits: all(lost, paid, theirDay),
    headline: (c) => `${sinceL(c) === 0 ? '갚고 또 빚졌다' : '갚아도 빚이 다시 쌓인다'}, 라이벌 ${c.opp}에 ${now(c)}`,
    body: (c) =>
      sinceL(c) === 0
        ? `${thatDay(c)}의 빚은 그 뒤 ${times(sinceW(c))} 이기면서 털어 냈습니다. 이번에 다시 졌으니 ${josa(c.club, '은/는')} 처음부터 새로 갚아야 합니다.`
        : `${thatDay(c)} 뒤로 ${josa(c.club, '이/가')} 이긴 것이 ${times(sinceW(c))}, 진 것이 이번까지 ${times(sinceL(c) + 1)}입니다. 한 번 갚아도 새 빚이 생기는 상대입니다.`,
  },
  {
    id: 'rv-rival-60',
    on: 'rival',
    fits: all(level, paid, (c) => sinceW(c) > sinceL(c), theirDay),
    headline: (c) => `서로 갚을 건 갚은 사이, ${c.opp}전 ${now(c)}`,
    body: (c) =>
      `${thatDay(c)}에서는 ${josa(c.opp, '이/가')}, 그 뒤로는 ${josa(c.club, '이/가')} 이겨 본 라이벌전입니다. 이번에는 누구도 새 빚을 지지 않았습니다.`,
  },
  {
    id: 'rv-rival-61',
    on: 'rival',
    fits: all(won, answered, ourDay),
    headline: (c) => `주거니 받거니 라이벌전, 이번 승자는 ${c.club}`,
    body: (c) =>
      `${thatDay(c)}에서 웃은 ${c.club}, 그 뒤 ${times(sinceL(c))} 이긴 ${c.opp}입니다. ${josa(now(c), '으로/로')} 끝난 이번에는 말을 아껴야 할 쪽이 ${c.opp} 팬들입니다.`,
  },
  {
    id: 'rv-rival-62',
    on: 'rival',
    fits: all(notWon, answered, unpaid, ourDay),
    headline: (c) => `${josa(c.opp, '이/가')} 그날을 지워 가고 있다`,
    body: (c) =>
      `${thatDay(c)}에서 ${josa(c.club, '이/가')} 웃었던 라이벌전입니다. 그 뒤로는 ${josa(c.opp, '이/가')} ${times(sinceL(c))} 이겼고, 이번에도 ${josa(c.club, '은/는')} ${josa(now(c), '으로/로')} ${c.result === 'D' ? '비기는 데 그쳤습니다' : '졌습니다'}.`,
  },
  {
    id: 'rv-rival-63',
    on: 'rival',
    fits: all(level, recalls('ko_loss'), pointsAtStake),
    headline: (c) => `${josa(c.club, '을/를')} 떨어뜨렸던 ${c.opp}, 이번에는 ${now(c)}`,
    body: (c) =>
      `${thatDay(c)}의 상대를 라이벌로 다시 만났습니다. 이번에는 이긴 팀도 진 팀도 없이 승점을 1점씩 나눴습니다.`,
  },
  {
    id: 'rv-rival-64',
    on: 'rival',
    fits: all(won, recalls('ko_loss')),
    headline: (c) => `탈락을 안겼던 ${c.opp}, 이번 라이벌전은 ${c.club}의 승리`,
    body: (c) =>
      `${thatDay(c)}에서 ${josa(c.club, '이/가')} 넘지 못한 팀이 ${c.opp}입니다. 그 대회의 결과는 그대로여도 이번 맞대결은 ${josa(now(c), '으로/로')} 이겼습니다.`,
  },
  {
    id: 'rv-rival-65',
    on: 'rival',
    fits: all(lost, recalls('ko_loss', 'final_loss')),
    headline: (c) => `${mem(c).stage}의 그 팀, 라이벌전에서도 ${josa(c.club, '을/를')} 울렸다`,
    body: (c) =>
      `${thatDay(c)}에서 ${josa(c.club, '을/를')} 막아선 ${c.opp}입니다. 이번 맞대결은 ${now(c)} 패배, ${c.club} 팬들이 그날 이야기를 다시 꺼내게 된 경기입니다.`,
  },

  /* ------------------------------------------------------------- a side that has never taken anything off us */
  {
    id: 'rv-heated-44',
    on: 'heated',
    fits: (c) => won(c) && !hasBite(c) && rv(c).p >= 2 && rv(c).koLost === 0,
    headline: (c) => `이번에도 ${josa(c.opp, '은/는')} ${josa(c.club, '을/를')} 막지 못했다, ${now(c)}`,
    body: (c) =>
      `맞대결 ${rv(c).p}경기를 모두 ${josa(c.club, '이/가')} 이겼습니다. 신경전이라는 말이 붙은 사이인데 웃는 쪽은 아직 한 번도 바뀌지 않았습니다.`,
  },
  {
    id: 'rv-rival-66',
    on: 'rival',
    fits: (c) => won(c) && !hasBite(c) && rv(c).p >= 2 && rv(c).koLost === 0,
    headline: (c) => `라이벌이라는데 진 적이 없다, ${c.opp}전 ${now(c)}`,
    body: (c) =>
      `${josa(c.club, '은/는')} ${josa(c.opp, '을/를')} ${times(rv(c).p)} 만나 모두 이겼습니다. 라이벌이라는 말을 더 열심히 써야 할 쪽은 아직 ${c.opp}입니다.`,
  },

  /* ------------------------------------------------------------- a game that was turned round */
  {
    id: 'rv-heated-45',
    on: 'heated',
    fits: all(clear, recalls('comeback')),
    headline: (c) => `끌려가다 뒤집었던 ${c.opp}전, 이번 결과는 ${now(c)}`,
    body: (c) =>
      `${thatDay(c)}에서 ${josa(c.club, '은/는')} 지고 있던 경기를 ${josa(oldScore(c), '으로/로')} 뒤집었습니다. ${
        c.result === 'W' ? '이번 경기도 이겼습니다' : c.result === 'D' ? '이번에는 승부가 갈리지 않았습니다' : '이번에는 그런 결말이 나오지 않았습니다'
      }.`,
  },
  {
    id: 'rv-heated-46',
    on: 'heated',
    fits: all(clear, recalls('collapse')),
    headline: (c) => `앞서다 놓쳤던 ${c.opp}전, 이번에는 ${now(c)}`,
    body: (c) =>
      `${thatDay(c)}의 ${josa(oldScore(c), '은/는')} ${josa(c.club, '이/가')} 앞서 있던 경기를 내준 스코어입니다. 같은 상대와 다시 만난 이번에는 ${
        c.result === 'W' ? '승리를 챙겨 나왔습니다' : c.result === 'D' ? '비겼습니다' : '다시 졌습니다'
      }.`,
  },

  /* ------------------------------------------------------------- pledge: the tie decides, not the score of the night */
  {
    id: 'rv-pledge-16',
    on: 'pledge',
    fits: secondLeg('out', 'W', 'D'),
    headline: (c) => (c.result === 'W' ? `경기는 이겼는데 장담은 못 지켰다, ${c.ko!.round} 탈락` : `지지 않은 2차전, 지키지 못한 장담`),
    body: (c) =>
      `${josa(c.manager, '이/가')} ${rv(c).manager}에게 자신 있게 답했던 2차전입니다. 스코어는 ${now(c)} ${
        c.result === 'W' ? '승리' : '무승부'
      }였지만 ${settledBy(c)}, 다음 단계로 가는 팀은 ${c.opp}입니다.`,
  },
  {
    id: 'rv-pledge-17',
    on: 'pledge',
    fits: secondLeg('out', 'W', 'D'),
    headline: (c) => `${c.result === 'W' ? '이기고도' : '비기고도'} 입을 닫아야 하는 밤, ${settledBy(c)}`,
    body: (c) =>
      `경기 전 큰소리에 ${c.club} 선수들은 ${now(c)} ${c.result === 'W' ? '승리로' : '무승부로'} 답했습니다. 그래도 ${c.ko!.round}에서 살아남은 팀은 ${c.opp}, 감독의 한마디는 상대 쪽에서 먼저 꺼내게 됐습니다.`,
  },
  {
    id: 'rv-pledge-18',
    on: 'pledge',
    fits: (c) => secondLeg('adv', 'L', 'D', 'W')(c) && c.ko!.next !== '',
    headline: (c) =>
      c.result === 'L'
        ? `졌는데 장담은 지켰다, ${c.club} ${c.ko!.next} 진출`
        : c.result === 'D'
          ? `비겼지만 올라갔다, ${c.manager}의 장담도 ${c.ko!.next} 진출`
          : `${c.manager}의 큰소리, ${c.ko!.next}까지 같이 간다`,
    body: (c) =>
      `${
        c.result === 'L'
          ? `2차전 스코어는 ${now(c)} 패배입니다. 그래도 ${settledBy(c)},`
          : c.result === 'D'
            ? `2차전만 보면 승자가 없는 ${now(c)}입니다. 그래도 ${settledBy(c)},`
            : `2차전은 ${now(c)}, ${settledBy(c)}입니다.`
      } 짐을 싸는 쪽은 ${c.opp}입니다. ${josa(c.manager, '이/가')} 경기 전에 한 말은 틀리지 않았습니다.`,
  },
  {
    id: 'rv-pledge-19',
    on: 'pledge',
    fits: secondLeg('adv', 'L', 'D', 'W'),
    headline: (c) => (c.result === 'L' ? `이긴 ${c.opp}, 할 말은 ${c.club} 쪽에 남았다` : `${josa(c.opp, '을/를')} 떨어뜨린 장담, ${c.ko!.round} 통과`),
    body: (c) =>
      `${
        c.result === 'L' ? `2차전은 ${josa(c.opp, '이/가')} 이겼는데 올라간 팀은 ${c.club}입니다` : `${c.ko!.round} 두 경기가 끝나고 남은 팀은 ${c.club}입니다`
      }. ${josa(rv(c).manager, '이/가')} 받은 자신만만한 답장 옆에는 이제 ${josa(tieScore(c), '이/가')} 적힙니다.`,
  },
  {
    id: 'rv-pledge-20',
    on: 'pledge',
    fits: (c) => finalOnPens('adv')(c) || finalOnPens('out')(c),
    headline: (c) => (c.ko!.state === 'adv' ? `승부차기까지 간 장담, 트로피로 끝났다` : `경기 전 큰소리, 승부차기 앞에서 멈췄다`),
    body: (c) =>
      c.ko!.state === 'adv'
        ? `결승 90분과 연장으로도 갈리지 않은 승부가 ${josa(settledBy(c), '으로/로')} 끝났습니다. ${rv(c).manager}에게 자신 있게 답했던 ${josa(c.manager, '이/가')} 우승컵을 들었습니다.`
        : `결승은 ${now(c)}, 우승컵은 ${josa(settledBy(c), '으로/로')} ${c.opp}에 넘어갔습니다. ${rv(c).manager}에게 자신 있게 답했던 ${josa(c.manager, '은/는')} 그 말을 지키지 못했습니다.`,
  },

  /* ------------------------------------------------------------- nothing but the names and the score */
  {
    id: 'rv-heated-47',
    on: 'heated',
    fits: all(won, metBefore),
    headline: (c) => `말 많은 ${c.opp}전, ${c.club} 팬들이 먼저 떠든다`,
    body: (c) =>
      `신경전이 붙은 상대에게 거둔 승리입니다. 스코어는 ${now(c)}, 이런 날은 상대 팬이 조용할수록 기분이 좋습니다.`,
  },
  {
    id: 'rv-heated-48',
    on: 'heated',
    fits: all(level, metBefore),
    headline: (c) => `신경전은 이어지고 스코어는 멈췄다, ${c.opp}전 ${now(c)}`,
    body: (c) =>
      `${c.club}도 ${c.opp}도 상대에게 큰소리칠 거리를 얻지 못했습니다. 비긴 날에는 누가 더 아쉬운지를 두고 양쪽 팬이 다시 말싸움을 합니다.`,
  },
  {
    id: 'rv-heated-49',
    on: 'heated',
    fits: all(lost, metBefore),
    headline: (c) => `신경 쓰이던 ${c.opp}에 결국 ${now(c)}`,
    body: (c) =>
      `지더라도 이 상대에게는 지고 싶지 않았을 경기입니다. ${c.club} 팬들은 하루쯤 상대 팬이 없는 방에서 지내고 싶을 겁니다.`,
  },
  {
    id: 'rv-rival-67',
    on: 'rival',
    fits: won,
    headline: (c) => `라이벌을 이긴 날은 스코어를 두 번 본다, ${now(c)}`,
    body: (c) =>
      `${josa(c.club, '이/가')} ${josa(c.opp, '을/를')} 꺾었습니다. 이 상대를 만난 날에는 잘한 경기보다 이긴 경기가 먼저인데, 이번에는 그 결과를 챙겼습니다.`,
  },
  {
    id: 'rv-rival-68',
    on: 'rival',
    fits: lost,
    headline: (c) => `다른 팀이면 몰라도 ${c.opp}에 졌다, ${now(c)}`,
    body: (c) =>
      `같은 1패라도 라이벌에게 당한 것은 더 오래 갑니다. ${c.club} 팬들은 며칠 동안 ${c.opp} 이야기가 나오면 채널을 돌릴 겁니다.`,
  },

  /* ------------------------------------------------------------- a bold word to a reporter, and the score. There may be no rivalry at all */
  {
    id: 'rv-press_word-1',
    on: 'press_word',
    fits: won,
    headline: (c) => `큰소리쳐 놓고 이겼다, ${c.opp}전 ${now(c)}`,
    body: (c) =>
      `“${c.pressWord}” ${josa(c.manager, '이/가')} 이 경기를 앞두고 기자에게 한 말입니다. ${josa(c.club, '이/가')} ${josa(now(c), '으로/로')} 이겼으니 그 말을 먼저 꺼낼 쪽은 ${c.club} 팬들입니다.`,
  },
  {
    id: 'rv-press_word-2',
    on: 'press_word',
    fits: won,
    headline: (c) => `감독의 말이 먼저, ${now(c)} 승리가 그다음`,
    body: (c) =>
      `${josa(c.manager, '은/는')} ${c.opp}전에 앞서 기자에게 “${c.pressWord}”라고 했습니다. 센 말이라 듣는 팬들이 더 조마조마했을 텐데, 이겼으니 그 말을 탓할 사람은 없습니다.`,
  },
  {
    id: 'rv-press_word-3',
    on: 'press_word',
    fits: lost,
    headline: (c) => `큰소리만 남았다, ${c.opp}전 ${now(c)} 패배`,
    body: (c) =>
      `경기를 앞둔 ${josa(c.manager, '이/가')} 기자에게 남긴 말은 “${c.pressWord}”였습니다. ${josa(c.club, '은/는')} 졌고, 이 한마디는 당분간 상대 팬들의 댓글에 붙어 다닐 겁니다.`,
  },
  {
    id: 'rv-press_word-4',
    on: 'press_word',
    fits: lost,
    headline: (c) => `기자에게는 세게 말했다, 결과는 ${c.opp}전 ${now(c)}`,
    body: (c) =>
      `“${c.pressWord}” 경기 전 ${c.manager}의 대답입니다. 그 아래에 적힌 것은 ${now(c)} 패배, 나란히 놓고 읽으면 입맛이 쓴 두 줄입니다.`,
  },
  {
    id: 'rv-press_word-5',
    on: 'press_word',
    fits: level,
    headline: (c) => `큰소리 뒤에 나온 스코어, ${c.opp}전 ${now(c)}`,
    body: (c) =>
      `경기 전 ${josa(c.manager, '은/는')} 기자에게 “${c.pressWord}”라고 답했습니다. ${josa(c.opp, '과/와')} 비기는 바람에 이 말을 두고 웃을 사람도, 놀릴 사람도 마땅치 않습니다.`,
  },
];
