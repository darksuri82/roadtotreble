import type { MatchComment, StoryContext, StoryCue, StoryGoal, StoryVoice } from '../../types/storyContext';
import { josa, josaOf } from '../../utils/josa';
import { at, exOf, isPlayoffInReach, tight } from './cues';

type Test = (c: StoryContext) => boolean;
type Line = (c: StoryContext) => string;

/** The score is not the end of the story (won and still out, level and settled on penalties): then only the ko_ lines and the numbers fit */
const oddTie: Test = (c) =>
  (c.ko?.state === 'adv' && c.result !== 'W') || (c.ko?.state === 'out' && c.result !== 'L') || (c.comp === 'cup' && c.result === 'D');

const voiceOf =
  (voice: StoryVoice, reply?: true) =>
  (id: string, on: StoryCue, text: Line, fits?: Test, answers?: readonly string[]): MatchComment => {
    const mood = voice !== 'analyst' && on !== 'any' && on !== 'cup_tie' && !on.startsWith('ko_');
    const test: Test | undefined = mood ? (c) => !oddTie(c) && (fits === undefined || fits(c)) : fits;
    return { id, voice, on, text, ...(test ? { fits: test } : {}), ...(reply ? { reply } : {}), ...(answers ? { answers } : {}) };
  };
const fan = voiceOf('fan');
const fanRe = voiceOf('fan', true);
/** to('cm-loss', 1, 4): the comments a reply was written for */
const to = (stem: string, ...numbers: readonly number[]): string[] => numbers.map((n) => `${stem}-${n}`);

/* facts read by many lines; a helper that returns a goal is used only behind the test that proves it is there */
const real = (goals: readonly StoryGoal[]): StoryGoal[] => goals.filter((g) => !g.ownGoal);
const first = (c: StoryContext): StoryGoal => real(c.goals)[0];
const last = (c: StoryContext): StoryGoal => real(c.goals)[real(c.goals).length - 1];
const foe = (c: StoryContext): StoryGoal => real(c.oppGoals)[0];
const foeLast = (c: StoryContext): StoryGoal => real(c.oppGoals)[real(c.oppGoals).length - 1];
/** the goal that decided a match we won / lost */
const winner = (c: StoryContext): StoryGoal => c.goals[c.them];
const blow = (c: StoryContext): StoryGoal => c.oppGoals[c.us];
const lastMinute = (goals: readonly StoryGoal[]): number => (goals.length > 0 ? goals[goals.length - 1].minute : 0);
const firstMinute = (goals: readonly StoryGoal[]): number => (goals.length > 0 ? goals[0].minute : 99);
const names = (c: StoryContext): string[] => [...new Set(real(c.goals).map((g) => g.name))];
/** one of theirs who scored more than once */
const pest = (c: StoryContext): string | undefined => real(c.oppGoals).find((g, i, all) => all.findIndex((x) => x.name === g.name) < i)?.name;
const pestGoals = (c: StoryContext): number => real(c.oppGoals).filter((g) => g.name === pest(c)).length;
const total = (c: StoryContext): number => c.us + c.them;
const sc = (c: StoryContext): string => tight(c.score);
const mins = (list: readonly number[]): string => list.map(at).join(', ');
/** '아스널이랑' · '셀타랑' */
const rang = (word: string): string => `${word}${josaOf(word, '이라/라') === '라' ? '랑' : '이랑'}`;

const count = (goals: readonly StoryGoal[], test: (minute: number) => boolean): number => goals.filter((g) => test(g.minute)).length;
const lateHalf = (goals: readonly StoryGoal[]): number => count(goals, (m) => m > 45);

const scored: Test = (c) => real(c.goals).length > 0;
const foeScored: Test = (c) => real(c.oppGoals).length > 0;
const noOwn: Test = (c) => real(c.goals).length === c.us && real(c.oppGoals).length === c.them;
const namedWinner: Test = (c) => winner(c) !== undefined && !winner(c).ownGoal;
const won: Test = (c) => c.result === 'W';
const drew: Test = (c) => c.result === 'D';
const lost: Test = (c) => c.result === 'L';
const star: Test = (c) => c.hero !== undefined;
const outfield: Test = (c) => c.hero !== undefined && !c.hero.isGk;
const tabled: Test = (c) => c.points !== undefined && c.rank !== undefined;
const next: Test = (c) => c.nextUp !== undefined;
const goesOn: Test = (c) => c.ko !== undefined && c.ko.next !== '';
const cupFinal: Test = (c) => c.stage.endsWith('결승');
const rate = (n: number): string => n.toFixed(1);
/** an average: '1.6', but '2' instead of '2.0' */
const per = (n: number): string => rate(n).replace('.0', '');
const abroad: Test = (c) => !c.sameLeague;
const neighbour: Test = (c) => c.sameLeague === true;
/** the first time the two meet, as far as the save knows: only then is their name or their place news to anybody */
const newFace: Test = (c) => c.rivalry === undefined || (c.rivalry.p <= 1 && c.rivalry.since === undefined);
/** goals we lost the league meeting earlier this season by (negative: we won it) */
const beforeGap = (c: StoryContext): number => {
  const [us, them] = c.before!.score.split(' - ').map(Number);
  return them - us;
};
const beforeGoals = (c: StoryContext): number => c.before!.score.split(' - ').reduce((sum, n) => sum + Number(n), 0);
/** a habit or an old quarrel needs a match before this one */
const metBefore: Test = (c) => c.rivalry!.p >= 2;
/** a line about one small thing that went wrong does not follow four goals against */
const notRouted: Test = (c) => c.them < 4;
/** the league run a defeat has ended: '15경기 무패' · '6연승' */
const lostRun = (c: StoryContext): string => ((c.ended?.unbeaten ?? 0) >= 8 ? `${c.ended!.unbeaten}경기 무패` : `${c.ended?.wins}연승`);
/** league matches in a row without a win before this one, and the losing part of them */
const dry = (c: StoryContext): number => c.ended?.winless ?? 0;
const losses = (c: StoryContext): number => c.ended?.losses ?? 0;
/** no goal in extra time, so 전반 / 후반 cover the whole match */
const regular: Test = (c) => lastMinute(c.goals) <= 90 && lastMinute(c.oppGoals) <= 90;
/** the score was level until the late goal (a goal back afterwards does not change who decided it) */
const levelBefore: Test = (c) => (c.result === 'W' ? lastMinute(c.oppGoals) < winner(c).minute : lastMinute(c.goals) < blow(c).minute);
/** the matches left can still turn this many points */
const inReach = (c: StoryContext, gap: number): boolean => Math.abs(gap) <= c.left * 3;
/** first place is worth a word only for a club near it */
const nearTop: Test = (c) => c.rank !== undefined && c.rank <= 6;
/** one man down / up for long enough to talk about it */
const manDown: Test = (c) => c.redUs.length === 1 && c.redThem.length === 0 && c.redUs[0].minute <= 80;
const manUp: Test = (c) => c.redThem.length === 1 && c.redThem[0].minute <= 80;
/** goals after their first red card, and the score at that moment (negative: we were behind) */
const sinceRed = (c: StoryContext, goals: readonly StoryGoal[]): number => count(goals, (m) => m > c.redThem[0].minute);
const leadAtRed = (c: StoryContext): number => c.us - sinceRed(c, c.goals) - (c.them - sinceRed(c, c.oppGoals));

/** v13.1.0 our supporters. Entries are only ever added at the end. */
export const FAN_COMMENTS: readonly MatchComment[] = [
  fan('cf-narrow-1', 'narrow', () => `한 골 차인데 왜 내가 물을 2리터나 마셨냐 ㅋㅋ`),
  fan('cf-narrow-2', 'narrow', (c) => `${at(winner(c).minute)} 뒤로는 공 말고 폰 배터리만 봤다. 11%에서 끝남`, (c) => winner(c).minute >= 46 && winner(c).minute <= 80),
  fan('cf-narrow-3', 'narrow', (c) => `${last(c).name} 골 때 우리 집 강아지가 식탁 밑에 숨어서 아직 안 나옴`, scored),
  fan('cf-narrow-4', 'narrow', () => `1-0이면 우리 집 가계부랑 똑같네. 쓸 거 다 쓰고 딱 하나 남음`, (c) => c.us === 1),
  fan('cf-narrow-5', 'narrow', () => `치과 예약 잡았다. 한 골 차 지키는 동안 이를 너무 악물었음`),
  fan('cf-narrow-6', 'narrow', (c) => `운전면허 시험도 이렇게는 안 떨렸다. ${c.opp}전 한 골 차, 아무튼 합격 ㅋㅋ`),
  fan('cf-narrow-7', 'narrow', (c) => `${sc(c)}, 이런 날은 손톱깎이가 필요 없다`, (c) => total(c) >= 5),
  fan('cf-narrow-8', 'narrow', (c) => `${c.opp} 슈팅 ${c.oppShots}개 버틴 사람들은 오늘 야식 시킬 자격 있음`, (c) => c.oppShots >= 12),
  fan('cf-narrow-9', 'narrow', () => `유니폼 뒤집어 입고 봤는데 이겼다. 다음에도 뒤집어 입어야 되냐`),
  fan('cf-narrow-10', 'narrow', () => `전반 0-0일 때 끈 친구한테 아직 결과 안 알려줌. 물어볼 때까지 웃음 참는 중`, (c) => firstMinute(c.goals) > 45 && firstMinute(c.oppGoals) > 45),
  fan('cf-narrow-11', 'narrow', (c) => `${at(winner(c).minute)}부터 서서 봤다. 의자 산 지 일주일 됐는데`, (c) => winner(c).minute >= 30 && winner(c).minute < 85),
  fanRe('cf-narrow-12', 'narrow', () => `ㄴ 이겼는데 왜 다들 진 사람처럼 지쳐 있냐 ㅋㅋ`, undefined, to('cm-narrow', 1, 2, 3, 5, 8)),
  fan('cf-narrow-13', 'narrow', (c) => `${c.hero!.name} 없었으면 몇 대 몇이었냐. 평점 ${josa(rate(c.hero!.rating), '은/는')} 싸게 준 거임`, (c) => star(c) && c.hero!.rating >= 7.6),
  fan('cf-narrow-14', 'narrow', (c) => `${c.shots}번 차서 겨우 ${c.us}골이냐고 따지려다가 이겼으니까 참음 ㅋㅋ`, (c) => c.shots >= 14 && c.us <= 2 && noOwn(c)),
  fan('cf-narrow-15', 'narrow', (c) => `${c.opp} 유효 슈팅이 ${c.oppOnTarget}개였다. ${c.them === 0 ? '그걸 다' : `${c.them}골로`} 막은 사람들부터 업어줘라`, (c) => c.oppOnTarget >= c.them + 4),

  fan('cf-two_up-1', 'two_up', () => `나는 소심해서 두 골 차에도 세탁기 못 돌림. 끝나고 돌렸다 ㅋㅋ`),
  fan('cf-two_up-2', 'two_up', (c) => `${josa(first(c).name, '이/가')} 열고 ${josa(last(c).name, '이/가')} 잠갔다. 우리 집 현관도 저 둘한테 맡기고 싶다`, (c) => c.us === 2 && names(c).length === 2),
  fan('cf-two_up-3', 'two_up', (c) => `${c.hero!.name} 평점 ${rate(c.hero!.rating)}, 우리 딸 받아쓰기 점수보다 높다`, (c) => star(c) && c.hero!.rating >= 7.8),
  fan('cf-two_up-4', 'two_up', (c) => `${c.opp} 두 골 차로 잡은 날은 분리수거도 내가 나간다고 함. 다들 놀람`),
  fan('cf-two_up-5', 'two_up', (c) => `유효 슈팅 ${c.onTarget}개에 ${c.us}골. 이 집 장사 잘하네`, (c) => noOwn(c) && c.onTarget <= c.us * 2),
  fan('cf-two_up-6', 'two_up', () => `버스 뒷자리에서 모르는 사람이랑 하이파이브 함. 유니폼이 똑같아서`),
  fanRe('cf-two_up-7', 'two_up', () => `ㄴ 두 골 차니까 이런 소리도 나오지. 한 골 차였으면 기도하고 있었다`, undefined, [...to('cm-two_up', 1, 2, 3, 4, 5, 6, 7), ...to('ca-two_up', 1, 3, 7, 8)]),
  fan('cf-two_up-8', 'two_up', (c) => `${at(lastMinute(c.goals))} 골 전까지는 다리 떨었다. 책상이 흔들릴 정도로`, (c) => lastMinute(c.goals) > lastMinute(c.oppGoals) && lastMinute(c.goals) >= 50),
  fan('cf-two_up-9', 'two_up', (c) => `${last(c).name} 골 들어가고 나서야 의자 등받이에 등을 댔다`, (c) => scored(c) && !c.goals[c.us - 1].ownGoal && lastMinute(c.goals) > lastMinute(c.oppGoals)),
  fan('cf-two_up-10', 'two_up', (c) => `점유율 ${c.ball}%에 두 골 차. 까려고 켰는데 오늘은 깔 게 없다`, (c) => c.ball >= 55),

  fan('cf-rout-1', 'rout', (c) => `친구들한테 골 알림 보내다가 ${c.us}번째에 차단당함 ㅋㅋㅋ`),
  fan('cf-rout-2', 'rout', (c) => `집주인이 층간소음 문자 보냄. ${josa(sc(c), '이라/라')}고 답장했다`),
  fan('cf-rout-3', 'rout', () => `네 번째부터는 베개에 대고 소리 지름. 애가 자고 있어서`, (c) => c.us >= 4),
  fan('cf-rout-4', 'rout', (c) => `${c.hero!.name} 나온 장면만 저장했는데 폰 용량 부족 뜸. 고양이 사진 지우는 중`, star),
  fan('cf-rout-5', 'rout', (c) => `${at(c.goals[2].minute)} 세 번째 골 보고 족발 결제함. 그때 확신이 왔거든`),
  fan('cf-rout-6', 'rout', (c) => `전반에 이미 ${c.halfLead}골 차라 후반은 마늘 까면서 봤다. 한 접 다 깜`, (c) => c.halfLead >= 2),
  fan('cf-rout-7', 'rout', (c) => `앱이 고장 난 줄 알고 세 번 껐다 켰는데 계속 ${sc(c)}임`),
  fanRe('cf-rout-8', 'rout', (c) => `ㄴ 골 좀 냉동실에 넣어놨다가 ${c.nextUp!.opp}전 때 꺼내 쓰자`, next),
  fan('cf-rout-9', 'rout', (c) => `횡단보도에서 대자로 넘어졌는데 하나도 안 창피함. ${sc(c)}인데 뭐 어때 ㅋㅋ`),
  fan('cf-rout-10', 'rout', (c) => `${names(c).slice(0, 3).join(', ')}까지 넣음. 다음 회식은 셋이 나눠 내라`, (c) => names(c).length >= 3),
  fan('cf-rout-11', 'rout', (c) => `${josa(c.opp, '이/가')} 유효 슈팅 ${c.oppOnTarget}개 하는 동안 우리는 골만 ${c.us}개`, (c) => c.oppOnTarget >= 1 && c.oppOnTarget <= c.us),

  fan('cf-win-1', 'win', (c) => `${c.opp} 잡고 엘리베이터에서 혼자 웃다가 7층 아저씨랑 눈 마주침`),
  fan('cf-win-2', 'win', () => `셔츠 안에 유니폼 입고 회의 들어간다. 단추 하나는 일부러 풀어놓음 ㅋㅋ`),
  fan('cf-win-3', 'win', (c) => `${c.hero!.name} 이름표를 반찬통에 붙여 놨더니 아무도 손을 안 댄다`, star),
  fan('cf-win-4', 'win', () => `이긴 날에만 꺼내는 노래방 마이크, 먼지부터 닦고 시작한다`, (c) => c.winRun === 0),
  fan('cf-win-5', 'win', (c) => `버스 기사님도 ${c.opp}전 이긴 거 알고 계심. 카드 찍고 주먹 맞대고 내림`),
  fan('cf-win-6', 'win', (c) => `욕실 거울에 승점 적어두는데 방금 ${josa(`${c.points}점`, '으로/로')} 고쳐 씀. 양치가 길어졌다`, tabled),
  fan('cf-win-7', 'win', (c) => `${c.climbed}계단 올라 ${c.rank}위. 무릎 안 아픈 계단은 처음이네`, (c) => tabled(c) && (c.climbed ?? 0) >= 2),
  fan('cf-win-8', 'win', (c) => `아버지한테 전화 옴. 용건도 없이 ${c.hero!.name} 얘기만 하고 끊으심`, star),
  fanRe('cf-win-9', 'win', () => `ㄴ 이긴 날은 아무 말이나 써도 추천 눌러준다`),
  fan('cf-win-10', 'win', (c) => `이 게시판 분위기 캡처해 놨다. ${c.nextUp!.opp}전 끝나고 다시 꺼낼 거임`, next),
  fan('cf-win-11', 'win', (c) => `점유율 ${c.ball}%로 이겼다. 공은 ${c.opp} 주고 3점은 우리가 받음 ㅋㅋ`, (c) => tabled(c) && c.ball <= 43),
  fan('cf-win-12', 'win', (c) => `${c.hero!.name} 빼라던 사람 지금 어디 있냐. 평점 ${rate(c.hero!.rating)} 보고 있냐 ㅋㅋ`, (c) => star(c) && c.hero!.rating >= 7.8),
  fan('cf-win-13', 'win', (c) => `1위랑 승점 ${c.topGap}점 차. 계산 안 하려고 해도 숫자가 자꾸 보인다`, (c) => nearTop(c) && c.title === 'open' && c.round >= 10 && (c.topGap ?? 0) >= 1 && c.topGap! <= 7 && c.left >= 1),

  fan('cf-clean-1', 'clean', (c) => `상대 유효 슈팅 ${c.oppOnTarget}개가 다 막힘. 우리 집 방충망보다 낫다`, (c) => c.oppOnTarget >= 3),
  fan('cf-clean-2', 'clean', () => `우리 골대 그물은 오늘 빨래 안 해도 됨. 한 번도 안 흔들렸음`),
  fan('cf-clean-3', 'clean', (c) => `전광판에서 ${c.opp} 옆에 붙은 0만 확대해서 찍었다`),
  fan('cf-clean-4', 'clean', (c) => `${josa(c.opp, '이/가')} ${c.oppShots}번 찼는데 0골. 골대가 이사 간 줄 알았겠다 ㅋㅋ`, (c) => c.oppShots >= 10),

  fan('cf-late-1', 'late', (c) => `${at(c.late!.minute)}에 소리 질러서 애 깼다. 덕분에 애도 ${c.late!.name} 이름 외움 ㅋㅋ`),
  fan('cf-late-2', 'late', (c) => `막차 보내고 남았더니 ${josa(c.late!.name, '이/가')} 택시비 값은 해줌`),
  fan('cf-late-3', 'late', (c) => `고무장갑 낀 채로 거실 뛰어감. ${c.late!.name} 골은 거품이랑 같이 봤다`),
  fan('cf-late-4', 'late', (c) => `욕을 한 바가지 쓰다가 ${at(c.late!.minute)}에 다 지우고 하트만 남김`),
  fan('cf-late-5', 'late', (c) => `맥주 엎었다. 키보드는 죽었고 ${c.late!.name} 골은 살았다 ㅋㅋ`),
  fanRe('cf-late-6', 'late', () => `ㄴ 나는 그 골 직전에 껐다. 리모컨한테 화내는 중`),
  fan('cf-late-7', 'late', (c) => `[공유] ${c.late!.name}한테 쓰는 사과문 양식. 빈칸에 이름만 넣으면 됨 ㅋㅋ`),

  fan('cf-comeback-1', 'comeback', (c) => `지고 있을 때 이불 덮었다가 ${winner(c).name} 골에 걷어참`, (c) => namedWinner(c) && levelBefore(c)),
  fan('cf-comeback-2', 'comeback', () => `지고 있을 때 산책 나간 아빠 전화로 불러들임. 신발 신은 채로 다시 봄`),
  fan('cf-comeback-3', 'comeback', () => `끌려갈 때 단톡방 나간 놈들 다시 초대하는 중. 여섯 명임 ㅋㅋ`),
  fan('cf-comeback-4', 'comeback', () => `두 골 차로 밀릴 때 딴 소주를 축하주로 마실 줄은 몰랐다`, (c) => c.trailedBy >= 2),
  fanRe('cf-comeback-5', 'comeback', () => `ㄴ 지고 있을 때 쓴 댓글 지우는 속도 봐라 ㅋㅋ 나도 세 개 지움`, undefined, to('cm-comeback', 1, 2, 3)),

  fan('cf-hat-1', 'hat', (c) => `${mins(c.hat!.minutes)}. 현관에 붙여놓을 시간표다`, won),
  fan('cf-hat-2', 'hat', (c) => `매치볼은 ${c.hat!.name} 거다. 아무도 손대지 마라. 나는 만져만 볼게`),
  fan('cf-hat-3', 'hat', (c) => `${c.hat!.name} 혼자 ${c.hat!.goals}골. 우리 조기축구 팀 반년 치임 ㅋㅋ`),
  fan('cf-hat-4', 'hat', (c) => `태어날 조카 이름 후보에 ${c.hat!.name} 올렸다. ${at(c.hat!.minutes[2])}에 결심함`, won),
  fan('cf-hat-5', 'hat', (c) => `모자 하나 사서 구단으로 보내자. ${c.hat!.name} 사물함에 걸어 달라고`, (c) => !lost(c)),

  fan('cf-brace-1', 'brace', (c) => `${at(c.brace!.minutes[0])}에 하나, ${at(c.brace!.minutes[1])}에 하나. ${josa(c.brace!.name, '은/는')} 내 간식 시간을 안다`),
  fan('cf-brace-2', 'brace', (c) => `${c.brace!.name} 두 골 기념으로 계란프라이도 두 개 함`),
  fan('cf-brace-3', 'brace', (c) => `이틀 전에 ${c.brace!.name} 이름 마킹했는데 벌써 본전 뽑음 ㅋㅋ`),
  fan('cf-brace-4', 'brace', (c) => `${josa(c.brace!.name, '은/는')} 식당 가서 1인분은 못 시킬 듯`),
  fan('cf-brace-5', 'brace', (c) => `오전까지 ${c.brace!.name} 까던 사람 닉네임 다 적어놨다. 두 골 넣었으니 이제 부른다`),

  fan('cf-win_run-1', 'win_run', (c) => `리그 ${c.winRun}연승하는 동안 수염 안 깎음. 와이프는 지기를 바라는 눈치임 ㅋㅋ`),
  fan('cf-win_run-2', 'win_run', () => `리그 연승 시작한 날부터 같은 자리에서 봄. 소파가 내 모양으로 꺼졌다`),
  fan('cf-win_run-3', 'win_run', (c) => `요즘 알람 없이도 일어난다. 리그 ${c.winRun}연승이 사람을 바꿔놓음`),
  fan('cf-win_run-4', 'win_run', (c) => `리그에서 ${c.winRun}번 내리 이기니까 장모님이 먼저 축구 얘기 꺼내심`),
  fanRe('cf-win_run-5', 'win_run', (c) => `ㄴ 크게 말하지 마라. 리그 ${c.winRun}연승 부정 탄다고 할머니가 소금 뿌리심`, undefined, [...to('ca-win_run', 1, 2, 3), ...to('cm-win_run', 1, 2)]),

  fan('cf-unbeaten-1', 'unbeaten', (c) => `리그 ${c.unbeatenRun}경기 안 졌더니 혈압이 정상으로 나옴. 간호사 선생님이 비결 물어봄`),
  fan('cf-unbeaten-2', 'unbeaten', () => `리그에서 마지막으로 진 게 언제냐. 그때 산 우유는 진작에 버렸다`, (c) => c.round > c.unbeatenRun),
  fan('cf-unbeaten-3', 'unbeaten', (c) => `경기 날마다 화분에 물 줬는데 리그 ${c.unbeatenRun}경기 무패임. 얘가 주전이다`),
  fanRe('cf-unbeaten-4', 'unbeaten', (c) => `ㄴ 비긴 것도 안 진 거다. 리그 ${c.unbeatenRun}경기 무패에 낙서하지 마라`, undefined, to('ca-unbeaten', 1)),

  fan('cf-upset_for-1', 'upset_for', (c) => `꿈인가 해서 냉장고 열어봄. 김치는 그대로고 ${josa(c.opp, '은/는')} 졌다`),
  fan('cf-upset_for-2', 'upset_for', (c) => `${c.opp} 이기면 머리 민다고 했다. 미용실 몇 시에 여냐 ㅠㅠ`),
  fanRe('cf-upset_for-3', 'upset_for', () => `ㄴ 경기 전에 이긴다고 쓴 글은 비추가 스무 개였음. 스크린샷 있다 ㅋㅋ`, undefined, [...to('cm-upset_for', 1, 3), ...to('ca-upset_for', 1, 2)]),
  fan('cf-upset_for-4', 'upset_for', (c) => `${c.oppRank}위를 잡네. 경기 전에 대패한다던 사람들 댓글 다 지웠더라`, (c) => c.comp === 'league' && (c.oppRank ?? 99) <= 6),

  fan('cf-goalless-1', 'goalless', () => `0-0 보는 동안 귤 한 봉지 다 깠다. 손끝만 노래짐`),
  fan('cf-goalless-2', 'goalless', () => `알람 세 개 맞춰서 본 게 0-0임. 세 번째 알람이 제일 억울할 듯`),
  fan('cf-goalless-3', 'goalless', () => `하이라이트 들어갔는데 30초짜리임. 앞에 붙은 광고가 더 길다`),
  fan('cf-goalless-4', 'goalless', () => `옆자리 형이 전반에 잠들었다가 후반에 깨서 몇 대 몇이냐고 물음. 그대로라고 함 ㅋㅋ`),
  fan('cf-goalless-5', 'goalless', () => `승점 1점 주머니에 넣고 간다. 동전이라 소리도 남`, tabled),
  fan('cf-goalless-6', 'goalless', (c) => `슈팅 ${c.shots}번에 골이 없음. 자판기였으면 벌써 발로 찼다`, (c) => c.shots >= 10),
  fan('cf-goalless-7', 'goalless', () => `뜨개질하면서 봤는데 목도리가 다 됐다. 골은 안 나옴`),
  fan('cf-goalless-8', 'goalless', (c) => `그래도 ${josa(c.hero!.name, '은/는')} 열심히 뛰더라. 나는 그거 보면서 땅콩만 까먹음`, outfield),
  fanRe('cf-goalless-9', 'goalless', () => `ㄴ 이걸 끝까지 본 사람끼리는 길에서 만나도 인사하자`),
  fan('cf-goalless-10', 'goalless', (c) => `유효 슈팅 ${c.onTarget}대${c.oppOnTarget}. 이걸 90분 다 본 내가 제일 대단하다 ㅋㅋ`, (c) => c.onTarget + c.oppOnTarget <= 6),
  fan('cf-goalless-11', 'goalless', (c) => `${c.opp} 원정 승점 1점이면 괜찮다고 세 번 말했는데 나도 안 믿긴다`, (c) => c.venue === 'away' && tabled(c)),

  fan('cf-score_draw-1', 'score_draw', (c) => `${first(c).name} 골에 든 맥주캔을 ${foeLast(c).name} 골에 내려놓음`, (c) => scored(c) && foeScored(c) && first(c).minute < foeLast(c).minute),
  fan('cf-score_draw-2', 'score_draw', (c) => `${rang(c.opp)} 비긴 게 잘한 거냐고 미용실에서 물어봄. 고개 숙이지 말라고만 하심 ㅋㅋ`),
  fan('cf-score_draw-3', 'score_draw', () => `승점 1점. 편의점 도장 하나 찍은 셈인데 열 개 모으면 뭐 주냐`, tabled),
  fan('cf-score_draw-4', 'score_draw', () => `아내한테 무승부를 세 번 설명함. 그걸 왜 새벽에 보냐는 질문만 돌아옴`),
  fan('cf-score_draw-5', 'score_draw', (c) => `${c.rank}위 그대로. 엘리베이터가 층 사이에 멈춘 기분이다`, (c) => tabled(c) && c.climbed === 0),
  fan('cf-score_draw-6', 'score_draw', (c) => `하프타임에 축하용으로 시킨 피자, 다 식으니까 ${sc(c)}임`, (c) => c.halfLead >= 1),
  fan('cf-score_draw-7', 'score_draw', (c) => `끌려가다가 ${josa(last(c).name, '이/가')} 따라붙어서 나는 만족. 식은 국 다시 데웠다`, (c) => scored(c) && c.trailedBy >= 1 && !c.goals[c.us - 1].ownGoal && lastMinute(c.goals) > lastMinute(c.oppGoals)),
  fanRe('cf-score_draw-8', 'score_draw', () => `ㄴ 비긴 날 댓글은 화난 건지 좋은 건지 항상 헷갈린다`),
  fan('cf-score_draw-9', 'score_draw', (c) => `그래도 ${last(c).name} 골 하나는 건졌다. 중계 소리 잘라서 알람으로 해둠`, scored),
  fan('cf-score_draw-10', 'score_draw', (c) => `앞서고 있었는데 비겼다. ${at(foeLast(c).minute)} ${foeLast(c).name} 그것만 아니었으면 3점인데 ㅠㅠ`, (c) => tabled(c) && c.ledBy >= 1 && foeScored(c) && !c.oppGoals[c.them - 1].ownGoal && lastMinute(c.oppGoals) > lastMinute(c.goals)),
  fan('cf-score_draw-11', 'score_draw', (c) => `경기 전에 ${c.opp} 상대로 1점 준다고 했으면 받았지. 끝나고 받으니까 아깝다`, tabled),

  fan('cf-goal_fest-1', 'goal_fest', (c) => `골 ${total(c)}개 보느라 소파에서 ${total(c)}번 일어남. 오늘 헬스장은 안 간다`),
  fan('cf-goal_fest-2', 'goal_fest', (c) => `뷔페 가서 접시만 나르다 온 기분. 골은 ${total(c)}개인데 이긴 사람이 없다`),
  fan('cf-goal_fest-3', 'goal_fest', (c) => `애 재우다가 골 소리에 ${total(c)}번 뛰쳐나옴. 애가 먼저 포기하고 잠 ㅋㅋ`),
  fan('cf-goal_fest-4', 'goal_fest', (c) => `골 ${total(c)}개면 표값은 안 아깝고 목캔디값이 아깝다`),

  fan('cf-late_level-1', 'late_level', (c) => `이미 신발 신고 현관까지 갔었다. ${at(c.lateLevel!.minute)} ${c.lateLevel!.name} 때문에 다시 벗음`),
  fan('cf-late_level-2', 'late_level', (c) => `${at(c.lateLevel!.minute)}에 ${c.lateLevel!.name} 골 나오고 나서야 물 한 모금 넘겼다. 그때까지 입에 물고 있었음`),
  fan('cf-late_level-3', 'late_level', (c) => `포기하고 분리수거 나갔는데 ${at(c.lateLevel!.minute)}에 윗집에서 함성 들림. 페트병 든 채로 뛰어옴`),

  fan('cf-late_levelled-1', 'late_levelled', (c) => `이긴 줄 알고 시킨 족발이 ${at(c.lateLevelled!.minute)}에 도착함. 벨 소리가 제일 얄미웠다`),
  fan('cf-late_levelled-2', 'late_levelled', (c) => `${at(c.lateLevelled!.minute)}에 캔 찌그러뜨렸는데 반이나 남아 있었음. 바지 다 젖었다 ㅠㅠ`),
  fan('cf-late_levelled-3', 'late_levelled', (c) => `하수구 뚜껑 열어보고 싶다. 승점 두 개가 ${at(c.lateLevelled!.minute)}에 거기로 빠졌거든`, tabled),
  fan('cf-late_levelled-4', 'late_levelled', (c) => `벽시계 건전지를 ${at(c.lateLevelled!.minute)} 되기 전에 뺐어야 했다`),

  fan('cf-close_loss-1', 'close_loss', () => `잠이 안 와서 서랍 정리함. 한 골 때문에 서랍만 깨끗해졌다`),
  fan('cf-close_loss-2', 'close_loss', (c) => `${foe(c).name} 검색했다가 화나서 창 닫음. 자동완성에 계속 뜬다`, foeScored),
  fan('cf-close_loss-3', 'close_loss', () => `딱 한 골 모자랐다. 붕어빵 아저씨도 하나는 덤으로 주는데 ㅠㅠ`),
  fan('cf-close_loss-4', 'close_loss', (c) => `이불 뒤집어쓰고 ${at(blow(c).minute)} 장면만 돌려봄. 결말이 안 바뀐다`),
  fan('cf-close_loss-5', 'close_loss', (c) => `${c.hero!.name} 평점 ${rate(c.hero!.rating)} 받고 빈손으로 감. 개근상이라도 챙겨줘라`, (c) => star(c) && tabled(c) && c.hero!.rating >= 7.3),
  fan('cf-close_loss-6', 'close_loss', (c) => `헬스장 하루 쉰다. 트레이너가 ${c.opp}전 봤냐고 물어볼 게 뻔해서`),
  fan('cf-close_loss-7', 'close_loss', (c) => `유효 슈팅 ${c.onTarget}개에 골은 ${c.us}개. 우리 집 프린터도 이것보단 잘 나온다`, (c) => c.onTarget >= 5 && c.us <= 1),
  fan('cf-close_loss-8', 'close_loss', (c) => `${c.us}골 넣고도 지면 어디다 하소연하냐. 강아지는 듣다가 잠듦`, (c) => c.us >= 2),
  fan('cf-close_loss-9', 'close_loss', () => `그 한 골 어디 떨어졌나 소파 밑 보고 있다 ㅠㅠ`),
  fan('cf-close_loss-10', 'close_loss', (c) => `${c.hero!.name} 말고 잘한 사람 있으면 댓글로 좀 알려주라. 진짜 몰라서 그럼`, (c) => star(c) && c.hero!.rating >= 7),
  fan('cf-close_loss-11', 'close_loss', (c) => `${at(foe(c).minute)} ${foe(c).name} 골만 빼면 괜찮았다. 문제는 그게 전부였다는 거지`, (c) => c.them === 1 && foeScored(c)),

  fan('cf-loss-1', 'loss', () => `지면 꼭 엘리베이터가 층마다 선다. 오늘은 열두 층 다 섬`),
  fan('cf-loss-2', 'loss', () => `유니폼 벗어서 의자에 걸어놨더니 의자까지 시무룩해 보인다`),
  fan('cf-loss-3', 'loss', () => `단톡방 알림 47개. 열기 싫어서 비행기 모드 함`),
  fan('cf-loss-4', 'loss', () => `빨래 개다가 유니폼 나왔다. 제일 밑에 넣어놓음`),
  fan('cf-loss-5', 'loss', (c) => `순위표 앱 글씨 크기를 줄였다. ${josa(`${c.rank}위`, '이/가')} 너무 잘 보여서`, (c) => tabled(c) && c.rank! >= 8),
  fan('cf-loss-6', 'loss', (c) => `${c.oppShots}번 두들겨 맞음. 우리 집 이불도 먼지 털 때 그만큼은 안 맞는다`, (c) => c.oppShots >= 16),
  fan('cf-loss-7', 'loss', (c) => `면도하다가 ${at(c.oppGoals[0].minute)} 장면 생각나서 멈춤. 턱 반만 깎고 나왔다`),
  fanRe('cf-loss-8', 'loss', () => `ㄴ 이런 날 게시판에 남은 사람들은 붕어빵 하나씩 받아야 됨 ㅠㅠ`),
  fanRe('cf-loss-9', 'loss', () => `ㄴ 진 날에는 이런 댓글 보려고 들어온다`, undefined, to('cm-loss', 2, 4, 5, 6, 8, 9, 11, 12)),
  fan('cf-loss-10', 'loss', (c) => `점유율 ${c.ball}%면 뭐 하냐. 공만 오래 들고 있다가 졌다`, (c) => c.ball >= 55),
  fan('cf-loss-11', 'loss', (c) => `${pest(c)} 한 명한테 ${pestGoals(c) === 2 ? '두' : pestGoals(c) === 3 ? '세' : pestGoals(c)} 번을 당하네. 이름표라도 붙여놔라`, (c) => pest(c) !== undefined),
  fan(
    'cf-loss-12',
    'loss',
    (c) =>
      c.rank! <= 10
        ? `4위랑 승점 ${-c.top4Gap!}점 차. 바로 저기 보이는데 왜 이렇게 머냐 ㅠㅠ`
        : `강등권 밖 ${c.size - 3}위까지 승점 ${-c.dropGap!}점. 순위표를 밑에서부터 읽는 게 제일 빠르다 ㅠㅠ`,
    // a club in the drop zone looks at the first safe place, not at the fourth
    (c) => tabled(c) && c.round >= 10 && c.left >= 1 && (c.rank! <= 10 ? (c.top4Gap ?? 0) <= -5 && inReach(c, c.top4Gap!) : (c.dropGap ?? 0) <= -1 && inReach(c, c.dropGap!)),
  ),

  fan('cf-heavy_loss-1', 'heavy_loss', () => `아들이 몇 대 몇이냐고 묻길래 수학 숙제나 하라고 함 ㅋㅋ`),
  fan('cf-heavy_loss-2', 'heavy_loss', () => `세 번째 먹고 베란다 나감. 앞집 아저씨도 나와 있더라`),
  fan('cf-heavy_loss-3', 'heavy_loss', (c) => `이런 날 전광판 사진 찍는 사람은 ${c.opp} 팬 아니면 보험 조사원임`),
  fan('cf-heavy_loss-4', 'heavy_loss', (c) => `공 ${c.them}번 주워 온 골키퍼한테 파스 하나 붙여주고 싶다`),
  fan('cf-heavy_loss-5', 'heavy_loss', (c) => `${at(first(c).minute)} ${first(c).name} 골은 넣었다. 케이크 다 뺏기고 딸기 하나 건진 셈`, scored),
  fan('cf-heavy_loss-6', 'heavy_loss', () => `티켓은 지갑 맨 안쪽에 넣었다. 다시 볼 일 없게`),
  fan('cf-heavy_loss-7', 'heavy_loss', () => `형이 축구 끊고 등산이나 가자고 함. 처음으로 솔깃했다`),
  fan('cf-heavy_loss-8', 'heavy_loss', (c) => `후반은 소리 끄고 봤다. ${c.opp} 응원가 외워버릴까 봐`),
  fan('cf-heavy_loss-9', 'heavy_loss', (c) => `세 번째 먹은 게 ${at(c.oppGoals[2].minute)}. 그 뒤는 솔직히 안 봤다`, (c) => c.oppGoals[2].minute <= 80),
  fan('cf-heavy_loss-10', 'heavy_loss', (c) => `하프타임까지는 해볼 만했는데 후반엔 대문을 떼어놓고 뛰더라. ${lateHalf(c.oppGoals)}개 먹음`, (c) => c.halfLead >= -1 && lateHalf(c.oppGoals) >= 3 && regular(c)),

  fan('cf-late_loss-1', 'late_loss', (c) => `조금만 일찍 껐으면 비긴 줄 알고 잤을 텐데. ${at(c.lateLoss!.minute)}까지 본 내 잘못임`, levelBefore),
  fan('cf-late_loss-2', 'late_loss', (c) => `${at(c.lateLoss!.minute)} 골 보고 TV 선 뽑았다. 공유기까지 같이 뽑힘 ㅠㅠ`),
  fan('cf-late_loss-3', 'late_loss', (c) => `막차에서 ${at(c.lateLoss!.minute)} 실점 알림 봄. 옆 사람이 괜찮냐고 물어봤다`),
  fan('cf-late_loss-4', 'late_loss', (c) => `${at(c.lateLoss!.minute)} 직전까지 비기고 있던 게 제일 열받음. 치약 뚜껑도 안 닫고 누웠다`, levelBefore),

  fan('cf-thrown-1', 'thrown', () => `앞서 있을 때 흥얼거리던 응원가, 후렴에서 멈췄다`),
  fan('cf-thrown-2', 'thrown', (c) => `${first(c).name} 골 때 냉장고에 넣은 맥주가 지고 나니까 딱 시원해짐`, scored),
  fanRe('cf-thrown-3', 'thrown', () => `ㄴ 앞설 때 설레발 친 세 명, 지금 접속 끊겼다`),
  fan('cf-thrown-4', 'thrown', (c) => `${at(c.goals[0].minute)}에 넣고 나서 다 끝난 것처럼 샤워하러 간 내가 죄인이다`, (c) => firstMinute(c.goals) < firstMinute(c.oppGoals)),

  fan('cf-red_us-1', 'red_us', (c) => `${c.redUs[0].name} ${at(c.redUs[0].minute)} 퇴장. 그때부터 나도 거실에 서서 수비함`, (c) => !lost(c) && c.redUs[0].minute <= 80),
  fan('cf-red_us-2', 'red_us', () => `한 명 없이 이겼다. 우리 사장님이 보면 사람 더 안 뽑아줄 텐데`, (c) => won(c) && manDown(c)),
  fan('cf-red_us-3', 'red_us', (c) => `${at(c.redUs[0].minute)}에 카드 나오니까 고양이가 먼저 방에서 나감. 눈치가 빠르다 ㅋㅋ`),
  fanRe('cf-red_us-4', 'red_us', () => `ㄴ 남은 열 명 다리가 제일 걱정이다. 나는 계단 두 층도 힘든데`, manDown),

  fan('cf-red_them-1', 'red_them', (c) => `${c.redThem[0].name} ${at(c.redThem[0].minute)} 퇴장. 보던 사람 셋이 동시에 상대 선수 숫자부터 셌음`),
  fan('cf-red_them-2', 'red_them', (c) => `열 명 상대로 ${josa(sc(c), '이면/면')} 다음 훈련은 등산으로 하자`, (c) => !won(c) && manUp(c) && leadAtRed(c) >= 0),
  fanRe('cf-red_them-3', 'red_them', () => `ㄴ 열한 명 다 있었어도 이겼다. 아무튼 그렇다`, won),

  fan('cf-keeper-1', 'keeper', (c) => `${c.keeper!.name} 세이브 ${c.keeper!.saves}개. 나는 던져준 차 키도 놓치는데`),
  fan('cf-keeper-2', 'keeper', (c) => `막아줄 때마다 절하기로 했는데 ${c.keeper!.saves}번이라 허리 나감 ㅋㅋ`),
  fan('cf-keeper-3', 'keeper', (c) => `${c.keeper!.name} 장갑 빨 때 섬유유연제 쓰지 마라. 그대로 둬`),
  fan('cf-keeper-4', 'keeper', (c) => `골키퍼가 ${c.keeper!.saves}번 막은 경기를 편하게 이겼다고 하지 마라. 나는 수명 줄었다`, won),

  fan('cf-first_goal-1', 'first_goal', (c) => `${c.firstGoal!.name} 첫 골. 게시판 닉네임 바꾸러 간다`),
  fan('cf-first_goal-2', 'first_goal', (c) => `할머니가 방금 넣은 사람 누구냐고 하심. ${josa(c.firstGoal!.name, '이라/라')}고 열 번 말해드림`),
  fan('cf-first_goal-3', 'first_goal', (c) => `${c.firstGoal!.age}살에 우리 팀 첫 골. 나는 ${c.firstGoal!.age}살 때 자전거 보조 바퀴 뗐다고 자랑하고 다녔다`, (c) => c.firstGoal!.age <= 21),
  fan('cf-first_goal-4', 'first_goal', (c) => `${c.firstGoal!.name} 이름을 공책 맨 앞 장에 적었다. 그 장은 아무나 안 적어 줌`),
  fan('cf-first_goal-5', 'first_goal', (c) => `${c.firstGoal!.name} 첫 골 나올 때까지 욕 안 한 사람만 유니폼 사라 ㅋㅋ`),

  fan('cf-debut-1', 'debut', (c) => `${c.debut!.name} ${c.debut!.age}살에 1군 잔디를 밟네. 나는 그 나이에 학원 셔틀 탔는데`, (c) => c.debut!.age <= 19),
  fan('cf-debut-2', 'debut', (c) => `첫 출전에 평점 ${rate(c.debut!.rating)}. 나는 첫 출근 날 복사기 고장 냈는데 ㅋㅋ`),
  fanRe('cf-debut-3', 'debut', (c) => `ㄴ ${c.debut!.name} 이름 지금 외워놔라. 나중에 원래 알았다고 하려면`),

  fan('cf-upset_against-1', 'upset_against', (c) => `${c.opp}한테 지다니. 계산대 앞에서 지갑 두고 온 거 알았을 때 기분임`),
  fan('cf-upset_against-2', 'upset_against', (c) => `안경 닦고 다시 봤는데 ${c.opp}한테 진 게 맞더라`),
  fan('cf-upset_against-3', 'upset_against', (c) => `${c.opp} 동네 빵집은 오늘 케이크 다 팔렸겠다`),

  fan('cf-loss_run-1', 'loss_run', (c) => `리그 ${c.lossRun}연패. 이제 축구 앱도 알림 보내기 전에 눈치 좀 봐라`),
  fan('cf-loss_run-2', 'loss_run', (c) => `소파 위치 ${c.lossRun}번 바꿨는데 리그에서 다 짐. 남은 건 베란다뿐이다 ㅠㅠ`),
  fanRe('cf-loss_run-3', 'loss_run', (c) => `ㄴ 또 온 사람 손 들어라. 리그에서 ${c.lossRun}번 지는 거 보고도 왔으면 사탕 준다`, undefined, [...to('ca-loss_run', 1, 2), 'cm-loss_run-1']),
  fan('cf-loss_run-4', 'loss_run', (c) => `리그 ${c.lossRun}연패 하고 만나는 게 ${c.nextUp!.rank}위 ${josa(c.nextUp!.opp, '이라/라')}니. 나 그날 결혼식 간다고 할래 ㅠㅠ`, (c) => (c.nextUp?.rank ?? 99) <= 6),
  fan('cf-loss_run-5', 'loss_run', (c) => `감독님 리그 ${c.lossRun}연패면 뭐라도 바꿔봅시다. 저는 일단 앞머리부터 잘랐어요`),

  fan('cf-winless-1', 'winless', (c) => `축하주로 사둔 와인이 리그 ${c.winlessRun}경기째 그대로임. 이러다 식초 된다 ㅠㅠ`),
  fan('cf-winless-2', 'winless', () => `리그에서 마지막으로 이긴 날 산 화분이 그새 꽃 피고 다 졌다`, (c) => c.round > c.winlessRun),
  fan('cf-winless-3', 'winless', (c) => `이기는 법도 자전거 같은 거라며. 리그 ${c.winlessRun}경기째 넘어지는 중인데`, (c) => c.round > c.winlessRun),
  fanRe('cf-winless-4', 'winless', (c) => `ㄴ 우리 강아지도 ${c.winlessRun}번이면 앉는 법은 배우던데. 리그가 어렵긴 한가 봄`, undefined, [...to('cm-winless', 1, 2, 3, 4), ...to('ca-winless', 1, 3, 4), 'cr-winless-3']),

  fan('cf-duel-1', 'duel', (c) => `${c.opp} 잡은 순위표 캡처해서 뽑았다. 화장실 문 안쪽에 붙임`, (c) => won(c) && c.duel !== 'relegation'),
  fan('cf-duel-2', 'duel', () => `4위 싸움하는 팀한테 지면 밥알이 모래 같다`, (c) => lost(c) && c.duel === 'top4'),
  fan('cf-duel-3', 'duel', (c) => `아래쪽 싸움이 심장에는 더 나쁘다. ${c.opp}전은 청심환 먹고 봄`, (c) => c.duel === 'relegation'),
  fan('cf-duel-4', 'duel', (c) => `순위 비슷한 ${rang(c.opp)} 비김. 제자리 뛰기 하려고 러닝화 산 거 아닌데`, drew),
  fanRe('cf-duel-5', 'duel', () => `ㄴ 이런 경기는 3점이 6점 같다더니. 계산기 건전지 갈았다`, (c) => !drew(c)),

  fan('cf-europe-1', 'europe', () => `챔스 이긴 날은 출근길 신호등도 다 초록불임`, won),
  fan('cf-europe-2', 'europe', (c) => `여권 사진 새로 찍었다. ${c.stage} 이기니까 왠지 필요할 것 같아서`, (c) => won(c) && abroad(c)),
  fan('cf-europe-3', 'europe', (c) => `${c.opp} 발음 연습하다가 이겨버림. 이제 제대로 불러줄 수 있다 ㅋㅋ`, (c) => won(c) && abroad(c) && newFace(c)),
  fan('cf-europe-4', 'europe', () => `유럽 원정 가서 승점 1점이면 열쇠고리 하나 사 온 셈`, (c) => drew(c) && c.venue === 'away' && abroad(c)),
  fan('cf-europe-5', 'europe', () => `노래 틀어줄 때까지가 제일 좋았다. 그 뒤로는 쿠션으로 얼굴 가리고 봄`, lost),
  fan('cf-europe-6', 'europe', (c) => `${c.opp}한테 지고 시차 적응 중이다. 나는 서울인데 ㅠㅠ`, (c) => lost(c) && abroad(c)),
  fan('cf-europe-7', 'europe', () => `사원증 사진처럼 웃으면서 출근했다. 챔스 진 날 아침은 원래 그렇다`, lost),
  fan('cf-europe-8', 'europe', (c) => `${c.stage} 보느라 회의 시간에 눈 뜨고 잤다. 팀장도 자고 있었음 ㅋㅋ`),
  fan('cf-europe-9', 'europe', (c) => `남은 리그 페이즈가 ${c.left}경기. 연차도 딱 ${c.left}개 남겨뒀다`, (c) => c.left >= 2),
  fan('cf-europe-10', 'europe', () => `지갑에 챔스 표를 코팅해서 넣고 다닌다. 주민등록증 옆자리임`),
  fan('cf-europe-11', 'europe', (c) => `지금 ${c.rank}위. 여덟 팀만 16강 직행이라 계산기 꺼냈다`, (c) => tabled(c) && c.rank! >= 5 && c.rank! <= 14 && c.left >= 1 && c.round >= 3),
  fan('cf-europe-12', 'europe', (c) => `${c.hero!.name} 평점 ${rate(c.hero!.rating)}. 유럽 구단들 메모장 꺼냈겠다`, (c) => won(c) && star(c) && c.hero!.rating >= 7.6),

  fan('cf-ko_first-1', 'ko_first', () => `1차전 끝났다고 포크 내려놓지 마라. 메인은 2차전이다`),
  fan('cf-ko_first-2', 'ko_first', (c) => `2차전 날 연차 냈다. 사유는 치과, 진짜 이유는 ${sc(c)} ㅋㅋ`, won),
  fan('cf-ko_first-3', 'ko_first', () => `1차전 졌으니까 2차전은 양말부터 바꿔 신고 본다`, lost),
  fanRe('cf-ko_first-4', 'ko_first', () => `ㄴ 아직 90분 남았다. 보험 해지하듯이 포기하지 마라`, lost, [...to('cm-ko_first', 3), ...to('ca-ko_first', 3)]),

  fan('cf-ko_through-1', 'ko_through', (c) => `${c.ko!.next} 간다. 여행 적금 깨러 은행 문 앞에 서 있음`, goesOn),
  fan('cf-ko_through-2', 'ko_through', (c) => `합계 ${tight(c.ko!.agg!)}. 이 숫자로 현관 비번 바꾸려다 참았다`, (c) => c.ko?.agg !== undefined),
  fan('cf-ko_through-3', 'ko_through', (c) => `승부차기 ${tight(c.ko!.pens!)}. 베개 물고 봐서 이빨 자국 남음`, (c) => c.ko?.pens !== undefined),
  fan('cf-ko_through-4', 'ko_through', () => `챔스 우승이다. 집에 있는 냄비 다 들고 옥상 올라감`, (c) => c.ko?.stage === 'final'),
  fan('cf-ko_through-5', 'ko_through', (c) => `할부로 산 TV가 ${c.ko!.next}까지는 제값을 한다. 아직 여섯 달 남았거든`, goesOn),

  fan('cf-ko_out-1', 'ko_out', (c) => `${c.ko!.round} 탈락. 여행 책자는 책장 맨 위 칸으로 보냄`, goesOn),
  fan('cf-ko_out-2', 'ko_out', (c) => `합계 ${tight(c.ko!.agg!)}. 영수증처럼 접어서 버리고 싶은 숫자다`, (c) => c.ko?.agg !== undefined),
  fan('cf-ko_out-3', 'ko_out', () => `이기고 떨어졌다. 빵집 가서 돈 내고 빵은 두고 온 기분`, won),
  fan('cf-ko_out-4', 'ko_out', () => `결승에서 졌다. 준비한 폭죽은 도로 창고행`, (c) => c.ko?.stage === 'final'),
  fan('cf-ko_out-5', 'ko_out', () => `승부차기 볼 때 쥐고 있던 휴지가 가루가 됨. 남은 게 그거뿐이다`, (c) => c.ko?.pens !== undefined),
  fanRe('cf-ko_out-6', 'ko_out', (c) => `ㄴ ${c.ko!.round}까지 본 티켓은 안 버린다. 신발 상자에 모아놨다`, goesOn),

  fan('cf-heated-1', 'heated', (c) => `${c.opp} 만나면 목소리가 한 톤 올라간다. 윗집이 먼저 앎`, metBefore),
  fan('cf-heated-2', 'heated', (c) => `신경전 시작된 뒤로 ${c.opp} 색깔 양말은 다 버렸다`, metBefore),
  fan('cf-heated-3', 'heated', (c) => `${rang(c.opp)} ${c.rivalry!.p}번 붙어 ${c.rivalry!.w}번 이김. 달력 뒷장에 바를 정 자 그리는 중`, (c) => won(c) && c.rivalry!.w >= 2),
  fan('cf-heated-4', 'heated', (c) => `${c.rivalry!.memory!.when} ${c.rivalry!.memory!.stage} ${tight(c.rivalry!.memory!.score!)} 잊었다고? 나는 그날 먹은 국밥까지 기억함`, (c) => c.rivalry?.memory?.score !== undefined && c.rivalry.memory.stage !== undefined),
  fan('cf-heated-5', 'heated', (c) => `${c.opp} 얘기만 나오면 존댓말이 안 나옴. 할머니 앞에서도 ㅋㅋ`, metBefore),

  fan('cf-rival-1', 'rival', (c) => `${c.opp}전 날은 책상에 깃발 꽂아둔다. 결재 올리러 왔다가 그냥 감`),
  fan('cf-rival-2', 'rival', () => `라이벌 이기면 일주일 반찬이 필요 없다. 하이라이트에 밥 비벼 먹음`, won),
  fan('cf-rival-3', 'rival', () => `라이벌한테 지면 샤워를 두 번 해도 안 씻긴다 ㅠㅠ`, lost),
  fan('cf-rival-4', 'rival', (c) => `${c.rivalry!.w}승 ${c.rivalry!.d}무 ${c.rivalry!.l}패. ${c.opp} 상대 전적은 구구단보다 먼저 외웠다`, (c) => c.rivalry!.p >= 3),
  fan('cf-rival-5', 'rival', (c) => `국어사전 숙적 칸에 ${c.opp} 사진 있어야 됨. 내 건 붙여놨다`, (c) => c.rivalry?.stage === 3),
  fan('cf-rival-6', 'rival', (c) => `지하철 맞은편에 ${c.opp} 유니폼 앉았다. 둘 다 세 정거장째 노선도만 보는 중 ㅋㅋ`),
  fan('cf-rival-7', 'rival', (c) => `${c.opp}한테 통산 ${c.rivalry!.w}승 ${c.rivalry!.d}무 ${c.rivalry!.l}패. 다른 건 다 져도 이 숫자는 못 내준다`, (c) => c.rivalry!.p >= 3 && c.rivalry!.w > c.rivalry!.l),

  fan('cf-ex_goal-1', 'ex_goal', (c) => `${exOf(c).name} 적힌 유니폼이 옷장에 있는데 그 이름한테 먹었다`),
  fan('cf-ex_goal-2', 'ex_goal', (c) => `우리 팀에서 ${exOf(c).goals}골 넣던 발로 우리한테 넣네. 축구화라도 뺏어둘걸 ㅠㅠ`, (c) => exOf(c).goals >= 3),
  fan('cf-ex_goal-3', 'ex_goal', (c) => `박수 칠 뻔해서 손을 주머니에 넣었다. ${exOf(c).name} 골은 아직 반사 신경임`, (c) => exOf(c).attitude === 'respect'),
  fan('cf-ex_goal-4', 'ex_goal', (c) => `부르던 버릇이 남아서 ${exOf(c).name} 이름 반만 외치고 삼킴`),
  fanRe('cf-ex_goal-5', 'ex_goal', (c) => `ㄴ 도장 찍은 사람이 지금 제일 조용하다. ${exOf(c).name} 보낸 서류 말이다`, (c) => exOf(c).via === 'sell'),
  fan('cf-ex_goal-6', 'ex_goal', (c) => `${exOf(c).name} 팔 때 반대했던 사람 여기 모여라. 출석 부른다`, (c) => exOf(c).via === 'sell'),

  fan('cf-ex_assist-1', 'ex_assist', (c) => `${exOf(c).name} 도움 기록 보고 책상에 세워둔 사인 뒤집어놓음`, (c) => exOf(c).match!.assists > 0),
  fan('cf-ex_assist-2', 'ex_assist', (c) => `골은 딴 사람이 넣었는데 ${exOf(c).name}한테 더 서운하다. 같이 찍은 사진도 있는데`, (c) => exOf(c).match!.assists > 0),
  fanRe('cf-ex_assist-3', 'ex_assist', (c) => `ㄴ ${exOf(c).name} 패스 좋은 건 우리가 제일 잘 알지. ${exOf(c).apps}경기나 봤는데`, (c) => exOf(c).match!.assists > 0 && exOf(c).apps >= 10),

  fan('cf-ex_wall-1', 'ex_wall', (c) => `${exOf(c).name} 빈손으로 보내서 미안한데 무실점이 더 좋다. 반찬이라도 싸줘라`, (c) => !exOf(c).isGk),
  fan('cf-ex_wall-2', 'ex_wall', (c) => `우리 수비수들이 ${exOf(c).name} 얼굴 알아보고도 길 안 비켜줌. 정은 정이고 축구는 축구지`, (c) => !exOf(c).isGk),
  fan('cf-ex_wall-3', 'ex_wall', (c) => `${exOf(c).name} 옛정은 국밥집에서 나누자. 골대 앞에서는 말고`),

  fan('cf-ex_quiet-1', 'ex_quiet', (c) => `${exOf(c).name} 나온 거 보니까 ${exOf(c).apps}경기 같이 본 머플러 꺼내게 됨`, (c) => exOf(c).apps >= 10),
  fan('cf-ex_quiet-2', 'ex_quiet', (c) => `${rang(exOf(c).name)} 우승한 날 사진이 아직 내 잠금화면이다`, (c) => exOf(c).wonWithUs),
  fan('cf-ex_quiet-3', 'ex_quiet', (c) => `명단에 ${exOf(c).name} 이름 보고 반가워했는데 우리 명단이 아니더라`),
  fanRe('cf-ex_quiet-4', 'ex_quiet', (c) => `ㄴ ${exOf(c).name} 평점 ${rate(exOf(c).match!.rating)} 찾아봤다. 헤어진 애인 근황 보듯이 ㅋㅋ`, undefined, [...to('cm-ex_quiet', 1, 3), ...to('cr-ex_quiet', 3)]),

  fan('cf-cup_tie-1', 'cup_tie', () => `컵대회는 지면 짐 싸는 건데 우리 캐리어는 아직 장롱에 있다`, (c) => won(c) && !cupFinal(c)),
  fan('cf-cup_tie-2', 'cup_tie', (c) => `${c.stage}에서 끝. 남은 컵대회 날짜는 달력에서 화이트로 지웠다`, (c) => lost(c) && !cupFinal(c)),
  fan('cf-cup_tie-3', 'cup_tie', () => `컵 들었다. 오늘 물은 대접에 따라 마신다`, (c) => won(c) && cupFinal(c)),
  fan('cf-cup_tie-4', 'cup_tie', () => `결승까지 와서 빈손이네. 사둔 꽃다발은 경비 아저씨 드렸다`, (c) => lost(c) && cupFinal(c)),

  fan('cf-pledge-1', 'pledge', () => `감독님 말 믿고 경기 전부터 자랑하고 다닌 사람 나야 나`, won),
  fan('cf-pledge-2', 'pledge', (c) => `그 답장 이제 액자에 넣어도 된다. ${sc(c)} 도장까지 찍혔으니까`, won),
  fan('cf-pledge-3', 'pledge', () => `이기긴 했는데 다음엔 끝나고 말해주시면 안 될까. 내 심장은 할부가 안 됨`, won),
  fan('cf-pledge-4', 'pledge', () => `졌다고 하기엔 안 졌고 이겼다고 하기엔 비겼다. 저 답장 해석 좀`, drew),
  fan('cf-pledge-5', 'pledge', () => `감독님 문자 보내기 전에 저한테 한 번만 보여주시지. 지웠을 텐데`, lost),
  fan('cf-pledge-6', 'pledge', () => `말은 시원했는데 지금 내 속은 하나도 안 시원하다 ㅠㅠ`, lost),
  fanRe('cf-pledge-7', 'pledge', () => `ㄴ 그래도 감독이 기죽어 있는 것보단 낫다 ㅠㅠ`, lost),

  fan('cf-loss-13', 'loss', (c) => `${c.opp}전 지고 축구 앱 알림 껐다. 한 시간 뒤에 다시 켬`),
  fan('cf-loss-14', 'loss', () => `지면 잠이 안 오고 이기면 잠을 안 잔다. 나는 언제 자냐`),
  fan('cf-loss-15', 'loss', () => `애가 응원팀 바꿔도 되냐고 물어봄. 대답을 못 했다`),
  fan('cf-loss-16', 'loss', () => `지하철에서 유니폼 입은 사람끼리 눈인사함. 말은 안 했는데 다 들렸다`),
  fan('cf-loss-17', 'loss', () => `세탁기 돌려놓고 봤다. 오늘 제대로 끝난 건 빨래뿐이다`),
  fan('cf-loss-18', 'loss', (c) => `${at(c.oppGoals[0].minute)}에 먹었네. 나는 아직 캠핑 의자도 다 못 폈는데 벌써 끌려감`, (c) => c.oppGoals[0].minute <= 10 && firstMinute(c.goals) > c.oppGoals[0].minute),
  fanRe('cf-loss-19', 'loss', () => `ㄴ 관심 없음 눌러라. 나는 세 번 눌렀는데 더 나오더라`, undefined, to('cm-loss', 1)),
  fanRe('cf-loss-20', 'loss', () => `ㄴ 나는 주차도 못 했다. 별 반 개`, undefined, to('cm-loss', 4)),
  fanRe('cf-loss-21', 'loss', () => `ㄴ 이기면 그대로 다시 찐다. 몸무게만 보면 지는 게 낫다`, undefined, to('cm-loss', 2)),

  fan('cf-close_loss-12', 'close_loss', () => `골대가 두 뼘만 넓었으면 비겼다. 줄자 들고 간다`),
  fan('cf-close_loss-13', 'close_loss', () => `막판에는 TV 앞에 무릎 꿇고 봤다. 동점골은 안 나오고 무릎만 아픔`),
  fan('cf-close_loss-14', 'close_loss', (c) => `${at(blow(c).minute)} 자책골이 결승골이 됨. 누구 탓도 못 하겠다`, (c) => blow(c).ownGoal === true),
  fan('cf-close_loss-15', 'close_loss', () => `자려고 누워서 동점골 넣는 상상 스무 번 함. 상상 속에서는 우리가 이겼다`),
  fan('cf-close_loss-16', 'close_loss', () => `수능 때 한 문제 고쳐서 틀린 기억이 왜 지금 나냐. 한 골 차 진짜 싫다`),
  fanRe('cf-close_loss-17', 'close_loss', (c) => `ㄴ 안에 탄 사람 내가 봤다. ${c.opp} 유니폼 입고 있었음`, undefined, to('cm-close_loss', 1)),
  fanRe('cf-close_loss-18', 'close_loss', (c) => `ㄴ 주웠는데 ${c.opp} 이름이 적혀 있어서 못 가져왔다`, undefined, to('cm-close_loss', 5)),

  fan('cf-score_draw-12', 'score_draw', () => `이긴 것 같기도 하고 진 것 같기도 해서 표정을 못 정했다`),
  fan('cf-score_draw-13', 'score_draw', () => `달력에 세모 그리고 한숨 쉰 사람 나 말고 또 있냐`),
  fan('cf-score_draw-14', 'score_draw', (c) => `치과에서 마취만 하고 집에 보낸 기분이다. ${c.opp}전 ${sc(c)}`),
  fan('cf-score_draw-15', 'score_draw', () => `빈 주차 자리 찾고 좋아했는데 경차 전용이었던 기분. 1점은 1점인데`, tabled),
  fanRe('cf-score_draw-16', 'score_draw', (c) => `ㄴ ${c.opp} 쪽 주머니도 털어봤는데 없더라. 진짜 증발함`, undefined, to('cm-score_draw', 2)),
  fanRe('cf-score_draw-17', 'score_draw', () => `ㄴ 깍두기 익을 때쯤이면 한 번은 이기겠지`, (c) => c.left >= 3, to('cm-score_draw', 5)),

  fan('cf-draw-1', 'draw', (c) => `${rang(c.opp)} 비긴 날은 옆집이 제일 곤란해함. 축하도 위로도 못 하고 인사만 하심`),
  fan('cf-draw-2', 'draw', () => `비긴 날은 헬스장도 어중간하게 간다. 스쿼트 열 개 하고 나옴`),
  fan('cf-draw-3', 'draw', () => `이기면 등산, 지면 낮잠이었는데 비겼다. 등산복 입고 누워 있는 중`),
  fanRe('cf-draw-4', 'draw', () => `ㄴ 거울 보고 따라 해봤는데 원래 내 표정이었음`, undefined, to('cm-draw', 1)),

  fan('cf-narrow-16', 'narrow', (c) => `번지점프 하고 온 친구가 시시하다더라. ${c.opp}전을 먼저 봐서 그럼`),
  fan('cf-narrow-17', 'narrow', (c) => `우리 애 알람 소리에는 안 일어나더니 ${last(c).name} 골에는 벌떡 일어남`, scored),
  fan('cf-narrow-18', 'narrow', () => `한 골 차로 이기면 목이 쉬고 세 골 차로 이기면 심심하다. 그래도 세 골로 해줘라`),
  fan('cf-narrow-19', 'narrow', () => `끝날 때쯤 나도 모르게 발이 나가서 화분 하나 찼다. 화분한테는 미안하게 됐다`),
  fanRe('cf-narrow-20', 'narrow', () => `ㄴ 그 반 알 내가 가져갔다. 고맙다, 물도 없이 씹어 먹음`, undefined, to('cm-narrow', 3)),
  fanRe('cf-narrow-21', 'narrow', () => `ㄴ 체크아웃했는데 왜 내 몸은 아직 후반전에 있냐`, undefined, to('cm-narrow', 5)),

  fan('cf-win-14', 'win', (c) => `이사하는 날인데 ${c.opp}전부터 봤다. 이삿짐 아저씨들도 같이 앉아 있었음 ㅋㅋ`),
  fan('cf-win-15', 'win', () => `분리수거하는데 콧노래가 나옴. 경비 아저씨가 스코어부터 물어보심`),
  fan('cf-win-16', 'win', () => `이긴 날은 지하철 반대로 타도 화가 안 난다. 세 정거장 지나서 알았음`),
  fan('cf-win-17', 'win', (c) => `${c.hero!.name} 평점 ${rate(c.hero!.rating)}. 내 수능 성적표에도 저런 줄 하나만 있었으면`, (c) => star(c) && c.hero!.rating >= 7.5),
  fanRe('cf-win-18', 'win', (c) => `ㄴ 신고하러 갔더니 세무서 직원도 ${c.club} 팬이더라. 그냥 가라고 함`, undefined, to('cm-win', 6)),
  fanRe('cf-win-19', 'win', () => `ㄴ 나는 세 칸씩 오르다가 무릎 나갔다. 욕심내지 마라`, undefined, to('cm-win', 5)),

  fan('cf-winless-5', 'winless', () => `이기는 법 검색했더니 나오는 게 전부 남의 팀임`),
  fan('cf-winless-6', 'winless', (c) => `리그에서 ${c.winlessRun}경기째 못 이기는 동안 우리 애는 구구단을 뗐다`),
  fan('cf-winless-7', 'winless', () => `캠핑 가서 불멍 때리는 게 이것보단 재밌다. 불은 붙기라도 하잖아`),
  fan('cf-winless-8', 'winless', (c) => `리그 ${c.winlessRun}경기째 승리 소식이 없다. 군대 간 친구가 더 자주 연락함`),
  fanRe('cf-winless-9', 'winless', () => `ㄴ 껐다 켜봤는데 그대로다. 본사에 전화해라`, undefined, to('cm-winless', 2)),

  fan('cf-heavy_loss-11', 'heavy_loss', (c) => `경기 끝나고 창문부터 열었다. 방 공기까지 ${sc(c)}인 것 같아서`),
  fan('cf-heavy_loss-12', 'heavy_loss', () => `전광판만 손으로 가리고 봤는데 해설이 친절하게 다 읽어 주더라`),
  fan('cf-heavy_loss-13', 'heavy_loss', (c) => `실점할 때마다 계단 한 층씩 올랐더니 ${c.them}층이다. 우리 집은 2층임`),
  fan('cf-heavy_loss-14', 'heavy_loss', (c) => `운동 앱에 한숨도 기록되냐. 오늘 ${c.them}세트 했다`),
  fanRe('cf-heavy_loss-15', 'heavy_loss', () => `ㄴ 내가 봤다. 상대 공격수 등 뒤에서 열심히 뛰고 있더라`, undefined, to('cm-heavy_loss', 2)),
  fanRe('cf-heavy_loss-16', 'heavy_loss', () => `ㄴ 이번 달 식비가 심각하다. 절약 좀 하자`, undefined, to('cm-heavy_loss', 5)),

  fan('cf-two_up-11', 'two_up', () => `막판에 양치할 여유가 다 있네. 두 골 차 진짜 좋다`),
  fan('cf-two_up-12', 'two_up', (c) => `등산 가서 정상에서 ${josa(sc(c), '이라/라')}고 외침. 모르는 아저씨가 받아주심`),
  fan('cf-two_up-13', 'two_up', () => `당근에 내놨던 유니폼 도로 내렸다. 이걸 왜 팔려고 했지`),

  fan('cf-clean-5', 'clean', () => `무실점이면 수비수들 저녁은 내가 산다. 마음으로`),
  fan('cf-clean-6', 'clean', () => `하이라이트에 우리 골키퍼가 거의 안 나옴. 이런 날도 있어야지`, (c) => c.oppOnTarget <= 2),

  fan('cf-rout-12', 'rout', (c) => `${c.us}번째 골에 헬스장 트레이너랑 포옹함. 어제까지 내가 피해 다니던 사람임`),
  fan('cf-rout-13', 'rout', () => `세 번째 골부터는 고양이도 안 놀란다. 얘도 적응했음 ㅋㅋ`),
  fan('cf-rout-14', 'rout', (c) => `이 경기 녹화해 놨다. 군대 간 동생 휴가 나오면 ${c.us}골 다 보여주고 재울 거임`),

  fan('cf-goalless-12', 'goalless', () => `이 시간에 분리수거를 했으면 아파트에서 상을 받았다`),
  fan('cf-goalless-13', 'goalless', () => `군대 연병장 축구도 골은 났다. 0-0 실화냐`),
  fanRe('cf-goalless-14', 'goalless', () => `ㄴ 네고 되냐. 그물에 먼지 쌓인 거 봤다`, undefined, to('cm-goalless', 3)),

  fan('cf-europe-13', 'europe', () => `리그에서도 보는 얼굴을 챔스에서 또 봤다. 그래도 이기니까 반갑네`, (c) => won(c) && neighbour(c)),
  fan('cf-europe-14', 'europe', (c) => `${c.opp}한테 질 거면 리그에서 지지, 왜 굳이 챔스까지 와서 지냐`, (c) => lost(c) && neighbour(c)),
  fan('cf-europe-15', 'europe', (c) => `챔스라고 여행 가방까지 샀는데 상대가 ${c.opp}. 이러면 버스로도 간다`, (c) => neighbour(c) && c.venue === 'away'),
  fan('cf-europe-16', 'europe', () => `챔스 노래 나올 때는 고양이도 똑바로 앉아야 한다. 우리 집 규칙임`),
  fan('cf-europe-17', 'europe', () => `챔스 때문에 낮잠 자는 연습을 했더니 이제 지하철에서 서서도 잔다`),
  fanRe('cf-europe-18', 'europe', () => `ㄴ 나는 그것도 박자 놓쳐서 입만 벌린다`, undefined, to('cm-europe', 6)),
  fan('cf-europe-19', 'europe', (c) => `지금 ${c.rank}위. 스물네 팀 안에만 들면 되는데 그 스물네 팀이 안 비켜준다`, (c) => tabled(c) && isPlayoffInReach(c) && c.rank! >= 25 && c.left >= 1 && c.round >= 3),

  fan('cf-any-1', 'any', () => `끝났으면 바로 자면 되는데 왜 다들 여기 모여 있냐. 나 포함`),
  fan('cf-any-2', 'any', (c) => `${c.opp}전 보느라 세탁기에 빨래 넣어둔 거 까먹었다. 다시 돌린다`),
  fan('cf-any-3', 'any', () => `전반 끝나고 분리수거 나갔다가 아래층 사람 만남. 그쪽도 유니폼이더라`),
  fan('cf-any-4', 'any', () => `지하철 막차가 축구보다 먼저 끝난다. 시간표 좀 맞춰주라`),

  fan('cf-ex_quiet-5', 'ex_quiet', (c) => `${josa(exOf(c).name, '이/가')} 지키는 골대에 넣으니까 좋다가 미안하다가 다시 좋아짐`, (c) => exOf(c).isGk && c.us >= 1),
  fan('cf-ex_quiet-6', 'ex_quiet', (c) => `${exOf(c).name}한테 막히니까 할 말이 없다. 저 장갑을 우리가 응원했거든`, (c) => exOf(c).isGk && c.us === 0 && c.onTarget >= 3),
  fan('cf-ex_goal-7', 'ex_goal', (c) => `${exOf(c).name} 좋아하는 건 잠깐이고 바로 우리 쪽에 두 손 들더라. 미워할 틈을 안 줌`, (c) => exOf(c).attitude === 'respect'),
  fan('cf-ex_goal-8', 'ex_goal', (c) => `${exOf(c).name} 우리 앞에서 오래도 좋아하더라. 등번호 적어놨다`, (c) => exOf(c).attitude === 'provoke'),

  fan('cf-cup_tie-5', 'cup_tie', () => `하필 컵대회 날이 집들이였다. 손님들이랑 다 같이 소리 지르고 휴지만 받음`),

  fan('cf-loss-22', 'loss', () => `옆집에서 피아노 치는데 하필 슬픈 곡이다. 경기 같이 봤냐`),
  fan('cf-loss-23', 'loss', () => `저녁이 다 싱겁다고 했더니 엄마가 말없이 간장을 앞에 놔 주심`),
  fan('cf-close_loss-19', 'close_loss', () => `함성 들려서 동점골인 줄 알고 뛰어갔는데 윗집이 배구 보는 소리였다`),
  fan('cf-heavy_loss-17', 'heavy_loss', () => `세 번째 골부터는 해설위원이 날씨 얘기를 하더라`),
  fan('cf-loss_run-6', 'loss_run', (c) => `리그 ${c.lossRun}연패 하는 동안 기타 코드 ${c.lossRun}개 외웠다. 전부 마이너임`),
  fan('cf-loss_run-7', 'loss_run', (c) => `리그 ${c.lossRun}연패인데 유니폼을 왜 계속 입냐고 하길래 벗으면 감기 걸린다고 했다`),
  fan('cf-winless-10', 'winless', (c) => `리그 ${c.winlessRun}경기째 못 이겨서 이긴 날 만세 하는 법을 예전 영상으로 복습했다`, (c) => c.round > c.winlessRun),

  fan('cf-run_end-1', 'run_end', (c) => `리그 ${dry(c) + 1}경기 만에 이김. 이기는 법 까먹은 줄 알았다`, won),
  fan('cf-run_end-2', 'run_end', (c) => `리그 ${losses(c)}연패 끝. 이제 유니폼 빨아도 된다`, (c) => !lost(c) && losses(c) >= 4),
  fan('cf-run_end-3', 'run_end', (c) => `비겼는데 이긴 것처럼 소리 질렀다. 리그 ${losses(c)}연패 해 본 사람만 아는 1점임`, drew),
  fan('cf-run_end-4', 'run_end', (c) => `리그 ${lostRun(c)} 끝. 달력에 가위표 칠 펜을 한참 찾았다`, lost),
  fanRe('cf-run_end-5', 'run_end', () => `ㄴ 문 잠가라. 또 나가면 못 찾는다`, won, to('cm-run_end', 1)),

  fan('cf-press_word-1', 'press_word', () => `기자한테 그렇게 말해 놓고 진짜 이기네. 나는 집에서 반찬 투정도 그렇게는 못 한다`, won),
  fan('cf-press_word-2', 'press_word', () => `감독님, 기자가 물어보면 날씨 얘기만 하는 겁니다. 맑다 흐리다 정도로만`, lost),
];

const rival = voiceOf('rival');
const rivalRe = voiceOf('rival', true);

/** v13.1.0 supporters of the other club: 우리 is THEIR club here, so no score in our order. Entries are only ever added at the end. */
export const RIVAL_COMMENTS: readonly MatchComment[] = [
  rival('cr-narrow-1', 'narrow', (c) => `${c.opp} 팬인데 한 골 차라 더 억울함. 버스에서 창문만 봤다`),
  rival('cr-narrow-2', 'narrow', (c) => `${c.hero!.name} 저 선수는 어디서 데려왔냐. ${c.opp} 팬인데 영수증 좀 보자`, (c) => outfield(c) && !c.hero!.homegrown && c.hero!.rating >= 7.2),
  rival('cr-narrow-3', 'narrow', (c) => `${c.opp} 팬은 ${foe(c).name} 골 때 시킨 피자를 식은 채로 먹는 중`, foeScored),
  rival('cr-narrow-4', 'narrow', (c) => `${c.opp} 유효 슈팅이 ${c.oppOnTarget}개였다. ${c.them > 0 ? '하나만 더' : '하나만'} 들어갔으면 여기 놀러 오지도 않았지`, (c) => c.oppOnTarget >= c.them + 2),
  rival('cr-narrow-5', 'narrow', (c) => `${josa(c.opp, '이/가')} 진 것도 서러운데 ${c.club} 응원가가 머리에서 안 나감 ㅠㅠ`),
  rivalRe('cr-narrow-6', 'narrow', (c) => `ㄴ 웃음이 나오냐. ${c.opp} 팬은 아직도 손이 떨린다`, undefined, [...to('cf-narrow', 1, 3, 4, 6, 9, 10, 14, 16, 17, 18, 19), ...to('cm-narrow', 1, 2, 3, 4, 5, 6, 8, 9)]),

  rival('cr-two_up-1', 'two_up', (c) => `두 골 차로 지면 말없이 세차하러 간다. ${c.opp} 팬들 세차장에서 만나자`),
  rival('cr-two_up-2', 'two_up', (c) => `${c.opp} 팬은 ${first(c).name} 골에 졸다가 깼고 ${last(c).name} 골에 그냥 자기로 함`, (c) => names(c).length >= 2 && first(c).name !== last(c).name),
  rival('cr-two_up-3', 'two_up', (c) => `슈팅은 ${c.opp} 쪽이 ${c.oppShots}개로 더 많았는데 지갑도 ${c.opp} 쪽이 털렸다`, (c) => c.oppShots > c.shots),
  rival('cr-two_up-4', 'two_up', (c) => `변명은 우리 집 벽에 대고 할게. ${c.opp} 팬은 이만 물러간다 ㅠㅠ`),
  rivalRe('cr-two_up-5', 'two_up', (c) => `ㄴ 웃어라 웃어. ${c.opp} 게시판은 지금 글도 안 올라온다`, undefined, [...to('cf-two_up', 3, 4, 5, 6, 10, 11, 12, 13), ...to('cm-two_up', 1, 2, 3, 5, 6, 7)]),

  rival('cr-rout-1', 'rout', (c) => `${c.opp} 팬인데 ${c.us}골쯤 먹으니까 화도 안 남. 족욕이나 하러 간다`),
  rival('cr-rout-2', 'rout', (c) => `${c.opp} 골키퍼 오늘 공 ${c.us}번 주웠다. 찜질팩 하나 보내드리려고`),
  rival('cr-rout-3', 'rout', (c) => `${c.opp} 팬이 하나만 묻자. ${josa(c.hero!.name, '은/는')} 쉬는 날이 언제냐`, star),
  rival('cr-rout-4', 'rout', (c) => `종료 휘슬 전에 나왔는데 주차장에 시동 건 차가 전부 ${c.opp} 스티커였음`),
  rival('cr-rout-5', 'rout', (c) => `세 번째 먹고 ${c.opp} 시즌권 약관 다시 읽어봄. 환불 조항은 없더라`),
  rivalRe('cr-rout-6', 'rout', (c) => `ㄴ 살살 해라. ${c.opp} 팬도 와이파이 잡고 이거 읽고 있다 ㅠㅠ`),

  rival('cr-win-1', 'win', (c) => `축하는 하는데 박수는 한 손으로만 친다. ${c.opp} 팬 올림`),
  rival('cr-win-2', 'win', (c) => `${c.opp} 팬 단톡방에 세 시간째 사진 한 장 안 올라옴. 다들 산책 갔나`),
  rival('cr-win-3', 'win', (c) => `${c.hero!.name} 하이라이트는 왜 또 눌렀을까. 배 아파서 약 먹은 ${c.opp} 팬 씀`, star),
  rival('cr-win-4', 'win', (c) => `${josa(c.opp, '이/가')} ${c.club}한테 ${c.rivalry!.streak}번 내리 졌다. 부적은 어디서 사냐`, (c) => (c.rivalry?.streak ?? 0) >= 2),
  rival('cr-win-5', 'win', (c) => `${c.club} 만만하다고 썼던 ${c.opp} 팬이다. 지우러 왔는데 벌써 댓글이 스무 개네 ㅋㅋ`),
  rivalRe('cr-win-6', 'win', (c) => `ㄴ 자랑은 적당히 해라. ${c.opp} 팬은 불도 안 켜고 이거 읽는 중이다`),

  rival('cr-clean-1', 'clean', (c) => `한 골도 못 넣고 간다. ${c.opp} 공격수들 신발 끈은 묶고 나왔냐`),
  rival('cr-clean-2', 'clean', (c) => `${josa(c.opp, '이/가')} ${c.oppShots}번 차서 골대로 간 게 ${c.oppOnTarget}개. 나머지는 주차장으로 갔나`, (c) => c.oppShots >= 8 && c.oppOnTarget <= 3 && c.oppOnTarget >= 1),
  rival('cr-clean-3', 'clean', (c) => `그쪽 골대에 유리 끼워놨지. ${c.opp} 팬 전부 의심하는 중`),

  rival('cr-late-1', 'late', (c) => `${c.opp} 팬은 ${at(c.late!.minute)} 골 인정 못 함. 나는 이미 양치까지 끝낸 상태였다고`),
  rival('cr-late-2', 'late', (c) => `${josa(c.late!.name, '은/는')} 오늘부터 ${c.opp} 팬인 우리 집 금지어임. 동생이 자꾸 부른다`),
  rival('cr-late-3', 'late', (c) => `${at(c.late!.minute)} 직전까지 1점 챙긴 줄 알고 맥주 딴 ${c.opp} 팬이다. 김 다 빠짐`, (c) => tabled(c) && levelBefore(c)),

  rival('cr-comeback-1', 'comeback', (c) => `분명히 ${josa(c.opp, '이/가')} 앞서고 있었는데 화장실 다녀오니까 남의 경기가 됨`),
  rival('cr-comeback-2', 'comeback', (c) => `${c.opp} 앞설 때 ${c.club} 팬 친구한테 보낸 이모티콘, 삭제가 안 된다`),

  rival('cr-hat-1', 'hat', (c) => `[구인] ${c.opp}에서 ${c.hat!.name} 막을 사람 찾음. 경력 무관, 당일 투입 ㅋㅋ`),
  rival('cr-hat-2', 'hat', (c) => `${c.opp} 수비가 ${c.hat!.name}한테 번호표라도 뽑아줬냐. 세 번을 부르네`, (c) => c.hat!.goals === 3),

  rival('cr-brace-1', 'brace', (c) => `${c.opp} 수비한테 묻는다. 한 번은 실수라 치고 ${c.brace!.name}한테 두 번은 뭐냐, 단골이냐`),
  rival('cr-brace-2', 'brace', (c) => `${c.opp} 팬인데 ${mins(c.brace!.minutes)} 두 번 다 물 뜨러 간 사이였다. ${josa(c.brace!.name, '이/가')} 나 피해서 넣음`),

  rival('cr-win_run-1', 'win_run', (c) => `리그 ${c.winRun}연승 하는 팀을 왜 하필 지금 만나냐. ${c.opp} 팬이 일정표 짠 사람 찾는다`),
  rival('cr-win_run-2', 'win_run', (c) => `${c.club} 리그 ${c.winRun}연승 명단에 ${c.opp}도 적혔네. 볼펜으로 쓴 거 아니지?`),

  rival('cr-unbeaten-1', 'unbeaten', (c) => `${josa(c.club, '이/가')} 리그 ${c.unbeatenRun}경기째 안 졌다는데 ${c.opp}도 그걸 못 끊음. 가위 챙겨 올걸`),
  rival('cr-unbeaten-2', 'unbeaten', (c) => `리그 ${c.unbeatenRun}경기째 안 진 팀이랑 비겼으면 ${c.opp}도 잘한 거지. 어묵 국물 먹고 간다`, drew),

  rival('cr-upset_for-1', 'upset_for', (c) => `${c.opp} 팬이라고 소문낸 게 후회된다. 하루 종일 휴대폰이 울림`),
  rival('cr-upset_for-2', 'upset_for', (c) => `축하 케이크 미리 사둔 ${c.opp} 팬이다. 글씨만 긁어내고 먹는 중`),

  rival('cr-goalless-1', 'goalless', (c) => `${c.opp} 팬인데 나도 졸았다. 이건 양쪽이 같이 사과하자 ㅋㅋ`),
  rival('cr-goalless-2', 'goalless', (c) => `${c.opp}도 ${c.oppShots}번 찼는데 골이 없음. 두 팀 다 자물쇠 가게나 차려라`, (c) => c.oppShots >= 6),
  rival('cr-goalless-3', 'goalless', (c) => `${c.opp} 응원하러 기차표까지 끊었다. 삶은 계란이 제일 재밌었음`),
  rival('cr-goalless-4', 'goalless', (c) => `${c.opp}도 승점 1점 들고 가긴 하는데 봉투값이 더 나왔다`, tabled),
  rival('cr-goalless-5', 'goalless', (c) => `${c.hero!.name}한테 막혔다고 하면 위로가 되냐. ${c.opp} 팬인 나는 안 됨`, (c) => star(c) && (c.hero!.positionWord === '골키퍼' || c.hero!.positionWord === '수비수')),
  rivalRe('cr-goalless-6', 'goalless', (c) => `ㄴ 놀릴 게 없다. ${c.opp} 게시판 댓글도 지금 이거랑 똑같음`),

  rival('cr-score_draw-1', 'score_draw', (c) => `${sc(c)}. ${c.opp} 팬이랑 ${c.club} 팬이 택시 합승해도 안 어색한 스코어다`),
  rival('cr-score_draw-2', 'score_draw', (c) => `${foe(c).name} 골 아니었으면 ${c.opp} 팬인 나는 지금 이불 속이지`, foeScored),
  rival('cr-score_draw-3', 'score_draw', (c) => `이길 경기였다는 글이 ${c.opp} 게시판에도 똑같이 올라옴 ㅋㅋ 오타까지 같다`),
  rival('cr-score_draw-4', 'score_draw', (c) => `${last(c).name} 골만 아니었으면 ${c.opp} 팬들 벌써 노래방 갔다. 예약 취소함`, scored),
  rivalRe('cr-score_draw-5', 'score_draw', (c) => `ㄴ ${c.club}도 1점 ${c.opp}도 1점. 계산서 반씩 내고 나가자`, tabled),

  rival('cr-goal_fest-1', 'goal_fest', (c) => `${c.us}골씩 넣고 악수하는 게 제일 허무함. 목만 쉰 ${c.opp} 팬 씀`),
  rival('cr-goal_fest-2', 'goal_fest', (c) => `${c.opp} 수비 회의실 불 아직 안 꺼졌다. 그쪽도 비슷하지 않냐`),

  rival('cr-late_level-1', 'late_level', (c) => `${c.opp} 이긴 줄 알고 삼촌한테 자랑 전화했는데 ${at(c.lateLevel!.minute)}에 ${c.lateLevel!.name}. 다시 걸었다 ㅠㅠ`),
  rival('cr-late_level-2', 'late_level', (c) => `${at(c.lateLevel!.minute)}에 먹고 비김. 틀어놓은 ${c.opp} 응원가 끄느라 손이 떨린다`),

  rival('cr-late_levelled-1', 'late_levelled', (c) => `${c.lateLevelled!.name} 넣을 줄 알고 안 나간 ${c.opp} 팬이다. 사실 지갑 찾느라 늦음 ㅋㅋ`, (c) => c.lateLevelled!.name !== undefined),
  rival('cr-late_levelled-2', 'late_levelled', (c) => `${c.opp} 진 줄 알고 버스 탔는데 기사님이 비겼다고 알려줌. 하차벨 눌렀다`),

  rival('cr-close_loss-1', 'close_loss', (c) => `${c.opp} 동네는 지금 경적 소리 때문에 잠을 못 잔다. 한 골 차라 더 시끄러움`),
  rival('cr-close_loss-2', 'close_loss', (c) => `${c.opp} ${blow(c).name} 봤지. ${at(blow(c).minute)} 그거 하나로 한 달은 배부르다`, (c) => !blow(c).ownGoal),
  rival('cr-close_loss-3', 'close_loss', (c) => `${josa(c.club, '이/가')} ${c.shots}번 찰 때마다 쥐어뜯어서 ${c.opp} 팬 방석은 솜만 남음`, (c) => c.shots >= 10),
  rival('cr-close_loss-4', 'close_loss', (c) => `${josa(c.hero!.name, '이/가')} 공 잡을 때마다 리모컨 꽉 쥔 ${c.opp} 팬이다. 이겨서 다행`, outfield),
  rivalRe('cr-close_loss-5', 'close_loss', (c) => `ㄴ ${c.opp} 팬인데 여기 댓글 읽으니까 놀리질 못하겠다`),

  rival('cr-loss-1', 'loss', (c) => `남의 게시판 구경 왔다. ${c.opp} 팬인데 신발 벗고 들어가면 되냐`),
  rival('cr-loss-2', 'loss', (c) => `${c.opp} 팬은 오늘 출근이 기다려진다. 옆자리가 ${c.club} 팬이거든 ㅋㅋ`),
  rival('cr-loss-3', 'loss', (c) => `${c.club} 팬인 삼촌이 ${c.opp} 팬인 내 전화를 안 받으심. 세 번째다`),
  rival('cr-loss-4', 'loss', (c) => `${josa(c.opp, '이/가')} ${josa(c.club, '을/를')} ${-c.rivalry!.streak}번 연속 잡았다. 이쯤이면 쿠폰 하나 줘야지`, (c) => (c.rivalry?.streak ?? 0) <= -2),
  rival('cr-loss-5', 'loss', (c) => `여기 분위기 보니까 이긴 실감 난다. ${c.opp} 팬은 문 조용히 닫고 갈게`),
  rivalRe('cr-loss-6', 'loss', (c) => `ㄴ 위로가 될지 모르겠는데 ${c.opp} 팬이 문 앞에 귤 놓고 간다`),

  rival('cr-heavy_loss-1', 'heavy_loss', (c) => `${c.opp} 팬인데 세 번째부터는 미안해서 장갑 끼고 박수 침`),
  rival('cr-heavy_loss-2', 'heavy_loss', (c) => `${c.opp} 골 들어갈 때마다 막걸리 한 잔씩 했더니 ${c.them}잔. 걸어서 집에 간다`),
  rival('cr-heavy_loss-3', 'heavy_loss', (c) => `${c.opp} 팬은 이런 날 신문을 두 부 산다. 하나는 ${c.club} 팬인 친구 거`),
  rival('cr-heavy_loss-4', 'heavy_loss', (c) => `오늘 ${foe(c).name} 축구화 뭐 신었는지 아는 사람? ${c.opp} 팬인 아들 사주게`, foeScored),
  rival('cr-heavy_loss-5', 'heavy_loss', (c) => `${c.opp} 팬인데 현관에서 ${c.club} 유니폼이랑 마주침. 말없이 문만 잡아줬다`),
  rivalRe('cr-heavy_loss-6', 'heavy_loss', (c) => `ㄴ 놀리러 온 ${c.opp} 팬인데 댓글 읽고 의자만 도로 넣어놓고 나간다`),

  rival('cr-late_loss-1', 'late_loss', (c) => `${c.opp} 응원석에서 ${at(c.lateLoss!.minute)}까지 안 나가고 버틴 사람한테 핫팩 하나씩 돌리고 싶다`),
  rival('cr-late_loss-2', 'late_loss', (c) => `비기는 줄 알고 양말 벗은 ${c.opp} 팬, ${at(c.lateLoss!.minute)}에 한 짝만 신고 뛰어나감 ㅋㅋ`, levelBefore),

  rival('cr-thrown-1', 'thrown', (c) => `${josa(c.opp, '은/는')} 한 대 맞아야 일어나는 팀이다. 알람 시계도 때려야 꺼지잖아`),
  rival('cr-thrown-2', 'thrown', (c) => `${c.opp} 지고 있을 때 ${c.club} 팬들이 보낸 문자, 이제 하나씩 답장하는 중`),

  rival('cr-red_us-1', 'red_us', (c) => `${c.opp} 팬은 ${c.redUs[0].name} 나간 ${at(c.redUs[0].minute)}부터 의자 당겨 앉음`, (c) => c.redUs[0].minute <= 80),
  rival('cr-red_us-2', 'red_us', (c) => `열 명 된 ${josa(c.club, '을/를')} ${josa(c.opp, '이/가')} 못 이겼다. 우리 애들 저녁은 샐러드다`, (c) => !lost(c) && manDown(c)),

  rival('cr-red_them-1', 'red_them', (c) => `${c.opp} ${josa(c.redThem[0].name, '은/는')} ${at(c.redThem[0].minute)}에 먼저 씻으러 감. 물은 따뜻했냐`),
  rival('cr-red_them-2', 'red_them', (c) => `${c.redThem[0].name} 퇴장 때문에 졌다고 하자. 그래야 ${c.opp} 팬들이 잠을 잔다`, won),
  rival('cr-red_them-3', 'red_them', (c) => `${josa(c.opp, '은/는')} 한 명 모자라도 이겼다. ${josa(c.redThem[0].name, '은/는')} 미안하면 회식비 내라`, (c) => lost(c) && manUp(c)),

  rival('cr-keeper-1', 'keeper', (c) => `${c.keeper!.name} 장갑 검사 좀 해봐라. ${c.opp} 팬이 보기엔 안쪽에 풀 발라놨다`),
  rival('cr-keeper-2', 'keeper', (c) => `${josa(c.opp, '이/가')} ${c.keeper!.name} 품에 공 ${c.keeper!.saves}번 안겨줌. 소개팅이었으면 상견례 갔다 ㅋㅋ`),

  rival('cr-first_goal-1', 'first_goal', (c) => `${c.firstGoal!.name} 첫 골을 왜 하필 ${c.opp}한테 넣냐. 생일 선물도 이렇게는 안 준다`),
  rival('cr-first_goal-2', 'first_goal', (c) => `${c.opp} 팬도 ${c.firstGoal!.name} 첫 골 축하는 한다. 케이크값은 ${josa(c.club, '이/가')} 내라`),

  rival('cr-debut-1', 'debut', (c) => `${c.debut!.name} ${c.debut!.age}살이라며. ${c.opp} 팬이 막냇동생 또래한테 박수 쳤다`),
  rival('cr-debut-2', 'debut', (c) => `저 ${josa(c.debut!.name, '은/는')} 누구냐. 처음 보는 이름이라 ${c.opp} 팬 메모장에 적어놨다`),

  rival('cr-upset_against-1', 'upset_against', (c) => `${josa(c.opp, '이/가')} 이길 줄은 나도 몰랐음. 떡 돌리러 간다, 한 박스 샀다`),
  rival('cr-upset_against-2', 'upset_against', (c) => `${c.club} 잡은 ${c.opp} 팬이다. 오늘 편의점 맥주 네 캔은 내가 산다`),

  rival('cr-loss_run-1', 'loss_run', (c) => `${c.club} 리그 ${c.lossRun}연패라며. ${c.opp} 팬도 남 일 같지 않아서 어묵 하나 놓고 간다`),
  rival('cr-loss_run-2', 'loss_run', (c) => `${c.club} 리그 연패 끊는 상대가 ${c.opp}일까 봐 떨었다. 물 세 컵 마심`),

  rival('cr-winless-1', 'winless', (c) => `리그 ${c.winlessRun}경기 못 이긴 팀이 제일 무섭다. ${c.opp} 팬인데 청심환 먹고 봤음`),
  rival('cr-winless-2', 'winless', (c) => `${josa(c.club, '이/가')} 리그 ${c.winlessRun}경기째 못 이겼다길래 ${josa(c.opp, '이/가')} 이길 줄 알았지. 외상값만 늘었다`, drew),

  rival('cr-duel-1', 'duel', (c) => `순위 다투는 사이에 졌으니 ${c.opp} 팬은 밥그릇 뺏긴 기분임. 숟가락만 들고 있다`, won),
  rival('cr-duel-2', 'duel', (c) => `${josa(c.club, '을/를')} 잡은 ${c.opp} 팬은 순위표 앱 유료 결제 간다. 광고 없이 보려고`, lost),
  rival('cr-duel-3', 'duel', (c) => `승점 차가 다섯 점 안쪽이라길래 위장약부터 먹은 ${c.opp} 팬 여기 있다`),

  rival('cr-europe-1', 'europe', (c) => `멀리서 온 ${c.opp} 팬이다. ${c.club} 이름 외우고 간다. 억지로`, (c) => won(c) && c.venue === 'home' && abroad(c) && newFace(c)),
  rival('cr-europe-2', 'europe', (c) => `${josa(c.club, '이/가')} 어디 붙은 팀인지 지도 찾아본 ${c.opp} 팬이다. 지고 나서 찾은 게 문제지`, (c) => won(c) && abroad(c) && newFace(c)),
  rival('cr-europe-3', 'europe', (c) => `번역기로 이 게시판 읽는 ${c.opp} 팬이다. 똑같이 비겼는데 욕은 여기가 더 많네 ㅋㅋ`, (c) => drew(c) && abroad(c)),
  rival('cr-europe-4', 'europe', (c) => `${josa(c.opp, '이/가')} 챔스 1승 포장해서 가져간다. 리본은 ${josa(foe(c).name, '이/가')} 묶음`, (c) => lost(c) && foeScored(c)),
  rival('cr-europe-5', 'europe', (c) => `챔스 승점 3점은 기내 반입 되더라. 보안 검색대도 통과함. ${c.opp} 팬 올림`, (c) => lost(c) && c.venue === 'home' && abroad(c)),
  rival('cr-europe-6', 'europe', (c) => `${c.opp} 팬인데 ${c.club}전 틀어주는 맥줏집 찾느라 세 군데 돌았다`),
  rivalRe('cr-europe-7', 'europe', (c) => `ㄴ 번역기 돌렸는데 칭찬인지 욕인지 모르겠다. ${c.opp} 팬`, abroad, [...to('cf-europe', 1, 2, 3, 5, 6, 8, 10, 12, 16), ...to('cm-europe', 1, 3, 4, 6, 8)]),

  rival('cr-ko_first-1', 'ko_first', (c) => `2차전은 ${c.opp} 동네에서 한다. 밥은 먹고 와라`, (c) => c.venue === 'home'),
  rival('cr-ko_first-2', 'ko_first', (c) => `${c.opp} 팬인데 1차전 이겼다고 짐 풀지 말라는 문자가 삼촌한테 세 통 옴`, lost),
  rival('cr-ko_first-3', 'ko_first', (c) => `${c.opp} 팬이 1차전 졌다고 커튼 치고 있는 거 아니다. 햇빛이 세서 그래`, won),

  rival('cr-ko_through-1', 'ko_through', (c) => `떨어졌다. ${c.ko!.next} 가면 ${c.opp} 몫 도시락까지 먹고 와라`, goesOn),
  rival('cr-ko_through-2', 'ko_through', (c) => `${josa(c.opp, '은/는')} 챔스 짐 싸는 중. ${josa(c.club, '은/는')} 여권 잘 챙겨라`, (c) => goesOn(c) && abroad(c)),

  rival('cr-ko_out-1', 'ko_out', (c) => `${josa(c.ko!.next, '은/는')} ${josa(c.opp, '이/가')} 간다. ${c.club} 팬들 챔스 알람은 이제 꺼도 된다`, goesOn),
  rival('cr-ko_out-2', 'ko_out', (c) => `${c.club} 질기더라. ${c.opp} 팬들 낙지 먹는 줄 알았음. 턱이 아프다`, (c) => c.them - c.us <= 1),

  rival('cr-heated-1', 'heated', (c) => `${c.club} 게시판 즐겨찾기 해놓은 ${c.opp} 팬이다. 좋아서는 아님 ㅋㅋ`, metBefore),
  rival('cr-heated-2', 'heated', (c) => `${rang(c.club)} 붙는 날은 피로회복제 두 병 딴다. ${c.opp} 팬은 보는 게 노동임`, metBefore),
  rival('cr-heated-3', 'heated', (c) => `${c.opp} 팬으로서 한마디 하려다가 지운다. 엄마가 보고 계심`),

  rival('cr-rival-1', 'rival', (c) => `${c.opp} 팬은 ${c.club}전 날 점심부터 체한다. 김밥 반 줄 남겼음`),
  rival('cr-rival-2', 'rival', (c) => `기사님이 경기 얘기 꺼내시길래 창문만 봤다. ${c.opp} 팬은 라이벌한테 진 날 말 안 함`, won),
  rival('cr-rival-3', 'rival', (c) => `라이벌 이긴 날은 목욕탕에서도 노래가 나온다. ${c.opp} 팬이 바나나우유 두 개 삼`, lost),
  rival('cr-rival-4', 'rival', (c) => `${c.rivalry!.p}번째 만남인데 ${c.opp} 팬 눈에 ${c.club} 유니폼은 볼 때마다 새로 싫다`, (c) => c.rivalry!.p >= 3),
  rival('cr-rival-5', 'rival', (c) => `${c.opp} 팬이 여기 댓글 다는 건 오늘이 마지막이다. 어제도 그랬지만 ㅋㅋ`),

  rival('cr-ex_goal-1', 'ex_goal', (c) => `${josa(exOf(c).name, '은/는')} 이제 ${c.opp} 사람이다. 사인지 구단 이름 고쳐 써라`),
  rival('cr-ex_goal-2', 'ex_goal', (c) => `${exOf(c).name} 보내준 ${c.club}에 과일 바구니 보낸다. 리본은 ${c.opp} 색으로`, (c) => exOf(c).via === 'sell'),

  rival('cr-ex_assist-1', 'ex_assist', (c) => `${exOf(c).name} ${c.opp}에서 잘 적응했다. 사용 설명서는 안 줘도 됐음`),
  rival('cr-ex_assist-2', 'ex_assist', (c) => `${exOf(c).name} 도움에 ${c.club} 팬들 표정 굳는 거 ${c.opp} 팬이 다 봤다`, (c) => exOf(c).match!.assists > 0),

  rival('cr-ex_wall-1', 'ex_wall', (c) => `${josa(exOf(c).name, '이/가')} ${c.club} 비밀 다 알려준 줄 알았는데 ${c.opp}에 맛집만 알려줬나 봄 ㅋㅋ`),
  rival('cr-ex_wall-2', 'ex_wall', (c) => `${c.opp} 팬은 ${exOf(c).name} 있으면 문 열어줄 줄 알았지. 주차권만 한 장 더 나감`, (c) => !exOf(c).isGk),

  rival('cr-ex_quiet-1', 'ex_quiet', (c) => `${exOf(c).name} 평점 ${rate(exOf(c).match!.rating)}. 옛 동네 간 날 치고는 ${c.opp} 팬들이 봐준다`, (c) => c.venue === 'home' && exOf(c).match!.rating < 7),
  rival('cr-ex_quiet-2', 'ex_quiet', (c) => `할 말 있으면 줄 서라. ${exOf(c).name} 잔소리는 ${c.opp} 팬이 먼저다`, (c) => exOf(c).match!.rating < 6.5),
  rival('cr-ex_quiet-3', 'ex_quiet', (c) => `${exOf(c).name} 남의 유니폼 입고 뛰는 거 보니까 어떠냐. ${c.opp} 팬은 매주 본다`),

  rival('cr-cup_tie-1', 'cup_tie', (c) => `컵대회 떨어진 날 찬장에서 컵 하나 깨먹은 ${c.opp} 팬이다. 일부러는 아님`, won),
  rival('cr-cup_tie-2', 'cup_tie', (c) => `${c.club} 덕분에 컵대회 한 판 더 본다. ${c.opp} 팬 표값은 그쪽이 낸 걸로 치자`, (c) => lost(c) && !cupFinal(c)),
  rival('cr-cup_tie-3', 'cup_tie', (c) => `${c.stage} 표 반쪽은 아직 갖고 있다. ${c.opp} 팬도 이건 못 버림`),

  rival('cr-pledge-1', 'pledge', (c) => `${c.opp} 팬인데 우리 감독님 휴대폰 좀 뺏어라. 먼저 연락하지 말자 제발`, won),
  rival('cr-pledge-2', 'pledge', (c) => `큰소리친 사람이 이기니까 할 말이 없네. ${c.opp} 팬은 이만 자러 간다`, won),
  rival('cr-pledge-3', 'pledge', (c) => `서로 세게 말하고 나란히 빈손. ${c.opp} 팬이 대신 악수하러 옴`, drew),
  rival('cr-pledge-4', 'pledge', (c) => `그 문자 캡처해둔 거 이제 ${c.opp} 게시판에 올려도 되냐 ㅋㅋ`, lost),
  rival('cr-pledge-5', 'pledge', (c) => `말은 그쪽이 이겼고 경기는 ${josa(c.opp, '이/가')} 이겼다. 바꿀 생각 없음`, lost),

  rival('cr-loss-7', 'loss', (c) => `이긴 ${c.opp} 게시판은 다 자러 갔다. 여기가 더 재밌어서 놀러 옴 ㅋㅋ`),
  rival('cr-loss-8', 'loss', (c) => `운전면허 한 번에 붙은 날 다음으로 기분 좋다. ${c.opp} 팬 올림`),
  rival('cr-loss-9', 'loss', (c) => `오늘 ${c.opp} 팬은 산도 뛰어서 올라간다. 내려올 때는 하이라이트 보면서`),
  rival('cr-loss-10', 'loss', (c) => `남의 동네 와서 이기고 간다. ${c.opp} 응원석 쓰레기는 다 주워 담았음`, (c) => c.venue === 'home'),

  rival('cr-close_loss-6', 'close_loss', (c) => `한 골 지키느라 손톱이 없어짐. ${c.opp} 팬은 이기고도 병원부터 간다`),
  rival('cr-close_loss-7', 'close_loss', (c) => `끝나자마자 시계부터 벗은 ${c.opp} 팬이다. 더 보고 있으면 후반이 다시 시작할까 봐`),
  rival('cr-close_loss-8', 'close_loss', (c) => `딱 한 골만 빌려 간다. 갚을 생각은 없음. ${c.opp} 팬 올림`),

  rival('cr-score_draw-6', 'score_draw', (c) => `${c.opp} 팬도 이겼다고 우기고 ${c.club} 팬도 이겼다고 우기면 ${josa(sc(c), '이/가')} 됨`),
  rival('cr-score_draw-7', 'score_draw', (c) => `역에서 ${c.club} 팬이랑 눈 마주쳤는데 서로 고개만 저었다. ${c.opp} 팬이다`),
  rival('cr-score_draw-8', 'score_draw', (c) => `이삿짐 다 쌌는데 집주인이 말 바꾼 기분이다. ${c.opp} 팬이 원한 건 3점이었거든`, tabled),

  rival('cr-draw-1', 'draw', (c) => `놀려야 되나 위로받아야 되나. ${c.opp} 팬인데 문 앞에서 한참 고민함`),
  rival('cr-draw-2', 'draw', (c) => `${c.opp}도 못 이겼으니까 여기 방석 하나만 깔아주라. 같이 한숨 쉬게`),

  rival('cr-narrow-7', 'narrow', (c) => `한 골 차면 ${c.opp} 팬도 할 말은 있는데 들어줄 사람이 없다 ㅠㅠ`),
  rival('cr-narrow-8', 'narrow', (c) => `${c.opp} 동점골 들어가는 꿈 꾸다가 깼다. 꿈에서는 분명히 넣었음`),
  rival('cr-narrow-9', 'narrow', (c) => `주차 딱지 끊긴 날에 ${c.opp}까지 한 골 차로 졌다. 오늘은 그냥 일찍 잔다`),

  rival('cr-win-7', 'win', (c) => `${c.opp} 팬은 오늘 헬스장 등록했다. 뭐라도 이기는 기분이 필요해서`),
  rival('cr-win-8', 'win', (c) => `산에 올라가서 소리 지르고 왔다. 메아리도 ${c.opp} 졌다고 하더라`),
  rival('cr-win-9', 'win', (c) => `운전면허 필기 떨어지고 ${c.opp}까지 졌다. 둘 다 문제를 안 읽은 탓이다`),

  rival('cr-winless-3', 'winless', (c) => `리그 ${c.winlessRun}경기째 무승이라며. ${c.opp} 팬이 세어본 거 아니고 여기 다 써 있더라`),
  rival('cr-winless-4', 'winless', (c) => `${josa(c.club, '이/가')} 언제 이기나 ${c.opp} 팬도 궁금해짐. 우리 상대로만 아니면 된다`),

  rival('cr-heavy_loss-7', 'heavy_loss', (c) => `${c.opp} 응원가 ${c.them}번 불렀더니 목이 갔다. 물 좀 빌리러 왔음`),
  rival('cr-heavy_loss-8', 'heavy_loss', (c) => `놀리는 글 쓰다가 지운 ${c.opp} 팬이다. 이런 날 남의 게시판은 건드리면 물린다`),

  rival('cr-two_up-6', 'two_up', (c) => `${c.opp} 한 골 먹었을 때 채널 돌렸다. 다시 돌리니까 하나 더 먹었더라`, (c) => c.us === 2),
  rival('cr-two_up-7', 'two_up', (c) => `이사 온 첫날부터 ${josa(c.opp, '이/가')} 두 골 차로 지네. 집터를 잘못 봤나`),

  rival('cr-clean-4', 'clean', (c) => `${josa(c.opp, '이/가')} 한 골 넣기를 기다리면서 화분 세 개 분갈이함. 흙만 다 썼다`),
  rivalRe('cr-clean-5', 'clean', (c) => `ㄴ ${c.opp} 팬이다. 문 앞에 두고 왔는데 왜 안 열어보냐`, undefined, to('cm-clean', 1)),

  rival('cr-rout-7', 'rout', (c) => `세 번째 먹고 분리수거하러 나간 ${c.opp} 팬이다. 페트병 라벨까지 다 떼고 옴`),
  rival('cr-rout-8', 'rout', (c) => `${c.club} 팬들 웃는 소리가 ${c.opp} 동네까지 들린다. 창문 좀 닫고 웃어라`),

  rival('cr-goalless-7', 'goalless', (c) => `${c.opp} 응원석에서 옆 사람 코 고는 소리 들음. 응원가인 줄 알고 따라 불렀다`),

  rival('cr-europe-8', 'europe', (c) => `${rang(c.club)} 리그에서도 붙는데 챔스에서까지 만나냐. ${c.opp} 팬도 이제 지겹다`, neighbour),
  rival('cr-europe-9', 'europe', (c) => `${c.opp} 팬인데 시차 계산 잘못해서 세 시간 일찍 일어남. 결과 보니까 그냥 잘걸`, (c) => won(c) && abroad(c)),

  rival('cr-any-1', 'any', (c) => `${c.opp} 팬인데 가입 인사는 어디다 쓰냐. 구경만 하려다가 눌러앉음`),
  rival('cr-any-2', 'any', (c) => `${c.club} 게시판은 댓글이 왜 이렇게 빠르냐. ${c.opp} 팬은 읽다가 멀미 난다`),
  rival('cr-any-3', 'any', (c) => `${c.opp} 게시판이 안 열려서 여기서 놀다 간다. 구석 자리면 됨`),

  rival('cr-cup_tie-4', 'cup_tie', (c) => `컵대회 날은 승점 셀 일이 없다. ${c.opp} 팬들은 목캔디만 챙겨 옴`),

  rival('cr-run_end-1', 'run_end', (c) => `리그 ${dry(c) + 1}경기 만에 이긴 상대가 하필 우리냐. ${c.opp} 팬은 케이크나 한 조각 얻어먹고 간다`, won),
  rival('cr-run_end-2', 'run_end', (c) => `${c.club} 리그 ${lostRun(c)} 끊은 ${c.opp} 팬이다. 개업식도 아닌데 가위 들고 사진 찍는 중`, lost),
  rival('cr-run_end-3', 'run_end', (c) => `${c.club} 리그 연패 끊는 거 도와준 ${c.opp} 팬이다. 봉사 시간은 어디서 찍어 주냐`, drew),

  rival('cr-press_word-1', 'press_word', (c) => `경기 전에 그쪽 감독 기사 보고 웃은 ${c.opp} 팬이다. 지금은 표정 없이 다시 읽는 중`, won),
  rival('cr-press_word-2', 'press_word', (c) => `그 인터뷰 우리 라커룸 벽에도 붙어 있었을 듯. ${c.opp} 팬이 대신 고맙다고 전함`, lost),
];

const stat = voiceOf('analyst');
const statRe = voiceOf('analyst', true);
/** nothing happened in the very minute of the card, so before / after is clear */
const clearOf = (c: StoryContext, minute: number): boolean => count([...c.goals, ...c.oppGoals], (m) => m === minute) === 0;

/** v13.1.0 the dry number person. Every line rests on another number. Entries are only ever added at the end. */
export const ANALYST_COMMENTS: readonly MatchComment[] = [
  stat('ca-narrow-1', 'narrow', (c) => `슈팅 ${c.shots}대${c.oppShots}, 유효 슈팅 ${c.onTarget}대${c.oppOnTarget}. 한 골 차가 딱 맞는 경기였음`, (c) => Math.abs(c.shots - c.oppShots) <= 3 && Math.abs(c.onTarget - c.oppOnTarget) <= 1),
  stat('ca-narrow-2', 'narrow', (c) => `점유율 ${c.ball}%로 이김. 공은 ${josa(c.opp, '이/가')} 더 오래 갖고 있었음`, (c) => c.ball <= 44),
  stat('ca-narrow-3', 'narrow', (c) => `마지막 골이 ${at(winner(c).minute)}. 거기서 스코어가 멈췄고 ${winner(c).name} 골이 결승골로 남음`, (c) => namedWinner(c) && lastMinute(c.oppGoals) < winner(c).minute && winner(c).minute < 80),
  stat('ca-narrow-4', 'narrow', (c) => `한 골 차든 다섯 골 차든 승점은 3점. 합계 ${c.points}점에 ${c.rank}위`, tabled),
  stat('ca-narrow-5', 'narrow', (c) => `전반은 동점, 후반만 떼어 보면 ${lateHalf(c.goals)}대${lateHalf(c.oppGoals)}. 승부는 후반에 났음`, (c) => c.halfLead === 0 && regular(c)),
  stat('ca-narrow-6', 'narrow', (c) => `${c.opp} 유효 슈팅 ${c.oppOnTarget}개 중에 들어간 건 ${c.them}개. 이 차이로 이긴 거임`, (c) => noOwn(c) && c.oppOnTarget - c.them >= 3),

  stat('ca-two_up-1', 'two_up', (c) => (c.us === c.onTarget ? `유효 슈팅 ${c.onTarget}개가 전부 골. 버린 게 하나도 없음` : `유효 슈팅 ${c.onTarget}개 중 ${c.us}개가 골. 절반 넘게 들어갔음`), (c) => noOwn(c) && c.us * 2 > c.onTarget),
  stat('ca-two_up-2', 'two_up', (c) => `공도 더 가졌고(${c.ball}%) 슈팅도 더 많았음(${c.shots}대${c.oppShots}). 스코어가 숫자를 따라간 경기`, (c) => c.ball >= 53 && c.shots > c.oppShots),
  stat('ca-two_up-3', 'two_up', (c) => `${josa(c.opp, '이/가')} 골대 안으로 보낸 슈팅은 끝날 때까지 ${c.oppOnTarget}개`, (c) => c.oppOnTarget <= 2 && c.oppOnTarget >= 1),
  stat('ca-two_up-4', 'two_up', (c) => `첫 골은 ${at(c.goals[0].minute)}, 두 번째는 ${at(c.goals[1].minute)}. 전후반에 하나씩 들어감`, (c) => c.us === 2 && c.goals[0].minute <= 45 && c.goals[1].minute > 45 && regular(c)),
  stat('ca-two_up-5', 'two_up', (c) => `골득실이 한 번에 2 늘었음. 승점 ${c.points}점, ${c.rank}위. 동률 팀 생기면 여기서 갈림`, (c) => c.comp === 'league' && tabled(c) && c.left >= 1),
  stat('ca-two_up-6', 'two_up', (c) => `선두와 승점 ${c.topGap}점 차에 ${c.left}경기 남음. 계산은 아직 됨`, (c) => nearTop(c) && c.title === 'open' && c.round >= 10 && (c.topGap ?? 0) >= 2 && c.topGap! <= 10 && c.left >= 3),

  stat('ca-rout-1', 'rout', (c) => `슈팅 ${c.shots}개로 ${c.us}골. 오늘은 차는 대로 들어간 날임`, (c) => noOwn(c) && c.shots <= c.us * 4),
  stat('ca-rout-2', 'rout', (c) => `점유율은 ${c.ball}%밖에 안 되는데 ${c.us}골. 공을 오래 가질 필요가 없었음`, (c) => c.ball <= 48),
  stat('ca-rout-3', 'rout', (c) => `${c.opp} 상대 통산 득점이 ${c.rivalry!.gf}골인데 그중 ${c.us}골이 오늘 나옴`, (c) => (c.rivalry?.p ?? 0) >= 2 && c.rivalry!.gf > c.us),
  stat('ca-rout-4', 'rout', (c) => `득점자가 ${names(c).length}명. 한 명만 막아서 될 경기가 아니었음`, (c) => names(c).length >= 3),
  stat('ca-rout-5', 'rout', (c) => `전반에 이미 ${c.halfLead}골 차. 후반은 스코어로만 보면 덤이었음`, (c) => c.halfLead >= 3),
  stat('ca-rout-6', 'rout', (c) => `팀 ${c.us}골 중 ${c.hero!.goals + c.hero!.assists}개에 ${c.hero!.name} 이름이 있음. 평점 ${rate(c.hero!.rating)}`, (c) => star(c) && c.hero!.goals + c.hero!.assists >= 2 && c.hero!.goals + c.hero!.assists <= c.us),

  stat('ca-win-1', 'win', (c) => `승점 ${c.points}점에 ${c.rank}위. 5위와는 승점 ${c.top4Gap}점 차`, (c) => tabled(c) && c.round >= 6 && (c.top4Gap ?? 0) >= 1 && c.rank! <= 4 && c.left >= 1),
  stat('ca-win-2', 'win', (c) => `4위까지 승점 ${-c.top4Gap!}점, 남은 경기는 ${c.left}. 이번 3점이 작지 않음`, (c) => c.rank !== undefined && c.rank > 4 && c.rank <= 10 && c.round >= 10 && (c.top4Gap ?? 0) <= -1 && c.top4Gap! >= -9 && -c.top4Gap! <= c.left && c.left >= 3),
  stat('ca-win-3', 'win', (c) => `${c.before!.stage}에서 만났을 때는 ${tight(c.before!.score)}, 이번에는 ${sc(c)}`, (c) => c.before !== undefined && c.before.result !== 'W'),
  stat('ca-win-4', 'win', (c) => `${c.opp}전 통산 ${c.rivalry!.w}승 ${c.rivalry!.d}무 ${c.rivalry!.l}패가 됨. 득점 ${c.rivalry!.gf}, 실점 ${c.rivalry!.ga}`, (c) => (c.rivalry?.p ?? 0) >= 3),
  stat('ca-win-5', 'win', (c) => `한 라운드에 ${c.climbed}계단. 승점 ${c.points}점이면 지금은 ${c.rank}위임`, (c) => tabled(c) && (c.climbed ?? 0) >= 2),
  statRe('ca-win-6', 'win', (c) => `ㄴ 유효 슈팅도 ${c.onTarget}대${c.oppOnTarget}임. 기분만 좋은 게 아니라 숫자도 좋았음`, (c) => c.onTarget >= c.oppOnTarget + 2, [...to('cf-win', 1, 2, 4, 5, 8, 10, 14, 15, 16), ...to('cm-win', 4, 5, 6, 8, 9)]),
  stat('ca-win-7', 'win', (c) => `이겨도 순위는 ${c.rank}위 그대로임. 대신 승점은 ${c.points}점이 됨`, (c) => tabled(c) && c.climbed === 0 && c.rank! > 1),
  stat('ca-win-8', 'win', (c) => `${c.round}라운드까지 승점 ${c.points}점. 라운드당 ${per(c.points! / c.round)}점꼴`, (c) => c.comp === 'league' && tabled(c) && c.round >= 6),
  stat('ca-win-9', 'win', (c) => `${c.hero!.name} 공격 포인트 ${c.hero!.goals + c.hero!.assists}개, 평점 ${rate(c.hero!.rating)}. 기록지에서 형광펜 칠할 줄은 여기임`, (c) => star(c) && c.hero!.goals + c.hero!.assists >= 2),

  stat('ca-clean-1', 'clean', (c) => `${c.opp} 유효 슈팅이 ${c.oppOnTarget}개인데 실점은 0. 골키퍼 일이 없던 날은 아님`, (c) => c.oppOnTarget >= 4),
  stat('ca-clean-2', 'clean', (c) => `상대 유효 슈팅 ${c.oppOnTarget}개. 무실점이 이상하지 않은 경기임`, (c) => c.oppOnTarget <= 2),
  stat('ca-clean-3', 'clean', (c) => `${josa(c.opp, '이/가')} ${c.oppShots}번 찼는데 실점 칸은 0. 지우개 쓸 일이 없었음`, (c) => c.oppShots >= 7),

  stat('ca-late-1', 'late', (c) => `${at(c.late!.minute)} 전까지 ${c.them}-${c.them}. 비긴 경기로 적으려던 칸을 고쳐 적음`, (c) => tabled(c) && lastMinute(c.oppGoals) < c.late!.minute),
  stat('ca-late-2', 'late', (c) => `점유율 ${c.ball}%로도 결승골이 ${at(c.late!.minute)}에야 나옴. 효율은 따져볼 문제`, (c) => c.ball >= 55),

  stat('ca-comeback-1', 'comeback', (c) => `먼저 실점한 게 ${at(c.oppGoals[0].minute)}, 결승골이 ${at(winner(c).minute)}. 그 사이에 경기가 바뀌었음`, (c) => firstMinute(c.oppGoals) < firstMinute(c.goals) && levelBefore(c)),
  stat('ca-comeback-2', 'comeback', (c) => `유효 슈팅 ${c.onTarget}개로 ${c.us}골. ${c.trailedBy}골 밀리던 팀 숫자로는 안 보임`, (c) => noOwn(c) && c.onTarget <= c.us + 2),

  stat('ca-hat-1', 'hat', (c) => `팀 ${c.us}골 중 ${c.hat!.goals}골이 ${c.hat!.name}. 시각은 ${mins(c.hat!.minutes)}`, (c) => c.us > c.hat!.goals && c.hat!.goals <= 4),
  stat('ca-hat-2', 'hat', (c) => `${c.opp} 전체 유효 슈팅이 ${c.oppOnTarget}개인데 ${c.hat!.name} 혼자 ${c.hat!.goals}골`, (c) => c.oppOnTarget <= c.hat!.goals + 2),

  stat('ca-brace-1', 'brace', (c) => `${c.brace!.name} ${mins(c.brace!.minutes)} 득점. ${c.us === 2 ? '팀 2골을 혼자 다 넣음' : `팀 ${c.us}골에서 ${c.us === 3 ? '절반 넘게' : '절반을'} 혼자 맡음`}`, (c) => c.us <= 4),
  stat('ca-brace-2', 'brace', (c) => `팀 슈팅이 ${c.shots}개뿐인데 그중 두 개가 ${c.brace!.name} 골임`, (c) => c.shots <= 11),

  stat('ca-win_run-1', 'win_run', (c) => `리그에서 승점 3점짜리가 연달아 ${c.winRun}개. 지금 ${c.points}점에 ${c.rank}위`, tabled),
  stat('ca-win_run-2', 'win_run', (c) => `리그 ${c.winRun}연승을 해도 선두와 아직 승점 ${c.topGap}점 차임. 갈 길은 남았음`, (c) => nearTop(c) && c.title === 'open' && (c.topGap ?? 0) >= 1 && c.left >= 3),
  stat('ca-win_run-3', 'win_run', (c) => `리그 ${c.winRun}연승으로 1위, 2위와 승점 ${c.leadBy}점 차. ${c.left}경기 남음`, (c) => (c.leadBy ?? 0) >= 1 && c.left >= 1),

  stat('ca-unbeaten-1', 'unbeaten', (c) => `리그 ${c.unbeatenRun}경기 무패인데 ${c.rank}위임. 그 사이에 비긴 경기가 섞여 있어서 그럼`, (c) => tabled(c) && c.rank! >= 5),
  stat('ca-unbeaten-2', 'unbeaten', (c) => `리그 무패가 ${c.unbeatenRun}경기로 늘었음. 승점 ${c.points}점에 순위표 ${c.rank}위`, tabled),

  stat('ca-upset_for-1', 'upset_for', (c) => `지금 순위표로도 ${josa(`${c.oppRank}위`, '과/와')} ${c.rank}위임. 결과만 거꾸로 나온 경기`, (c) => c.comp === 'league' && c.rank !== undefined && (c.oppRank ?? 99) + 3 <= c.rank),
  stat('ca-upset_for-2', 'upset_for', (c) => `점유율 ${c.ball}%, 슈팅 ${c.shots}대${c.oppShots}. 밀리고도 이긴 경기는 이런 숫자임`, (c) => c.ball <= 47 && c.shots < c.oppShots),

  stat('ca-goalless-1', 'goalless', (c) => `두 팀 슈팅을 다 합치면 ${c.shots + c.oppShots}개, 골은 없음. 유효 슈팅은 ${c.onTarget}대${c.oppOnTarget}`),
  stat('ca-goalless-2', 'goalless', (c) => `공은 ${c.ball}%나 갖고 있었는데 유효 슈팅이 ${c.onTarget}개. 갖고만 있었음`, (c) => c.ball >= 55 && c.onTarget <= 4),
  stat('ca-goalless-3', 'goalless', (c) => `승점 1점 더해서 ${c.points}점. 선두와는 ${c.topGap}점 차`, (c) => c.comp === 'league' && nearTop(c) && tabled(c) && (c.topGap ?? 0) >= 1 && c.topGap! <= 12),
  stat('ca-goalless-4', 'goalless', (c) => `${rang(c.opp)} 통산 ${c.rivalry!.p}번 만나서 무승부가 ${c.rivalry!.d}번째임`, (c) => !oddTie(c) && (c.rivalry?.d ?? 0) >= 2),
  stat('ca-goalless-5', 'goalless', (c) => `양 팀 유효 슈팅 합쳐서 ${c.onTarget + c.oppOnTarget}개. 골이 나왔으면 그게 더 이상했음`, (c) => c.onTarget + c.oppOnTarget <= 3),
  stat('ca-goalless-6', 'goalless', (c) => `${c.before!.stage}에는 ${tight(c.before!.score)}까지 갔던 팀끼리 이번엔 골이 없음`, (c) => c.before !== undefined && beforeGoals(c) >= 3),

  stat('ca-score_draw-1', 'score_draw', (c) => `골은 ${at(Math.min(c.goals[0].minute, c.oppGoals[0].minute))}, ${at(Math.max(c.goals[0].minute, c.oppGoals[0].minute))}에 하나씩. 나머지 시간은 0-0이나 마찬가지`, (c) => c.us === 1 && c.goals[0].minute !== c.oppGoals[0].minute),
  stat('ca-score_draw-2', 'score_draw', (c) => `유효 슈팅은 ${josa(`${c.onTarget}대${c.oppOnTarget}`, '으로/로')} 우리가 많았고 골 수는 같음. 아쉬운 쪽은 우리`, (c) => !oddTie(c) && c.onTarget >= c.oppOnTarget + 3),
  stat('ca-score_draw-3', 'score_draw', (c) => `점유율 ${c.ball}%에 ${sc(c)}. 공 가진 시간이랑 스코어는 따로 놀았음`, (c) => c.ball >= 57),
  stat('ca-score_draw-4', 'score_draw', (c) => `4위까지 승점 ${-c.top4Gap!}점. 비겨서는 이 숫자가 잘 안 줄어듦`, (c) => c.rank !== undefined && c.rank <= 10 && c.round >= 10 && (c.top4Gap ?? 0) <= -3 && c.top4Gap! >= -12 && -c.top4Gap! <= c.left && c.left >= 3),
  stat('ca-score_draw-5', 'score_draw', (c) => `전반은 ${c.halfLead}골 차로 앞섰음. 후반 실점 ${lateHalf(c.oppGoals)}개가 그걸 지움`, (c) => c.halfLead >= 1 && regular(c)),
  stat('ca-score_draw-6', 'score_draw', (c) => `전반까지 ${-c.halfLead}골 밀림. 후반 득점 ${lateHalf(c.goals)}개로 되돌려 놓은 경기`, (c) => c.halfLead <= -1 && regular(c)),
  stat('ca-score_draw-7', 'score_draw', (c) => `유효 슈팅 ${c.onTarget}대${c.oppOnTarget}. 비긴 게 제일 솔직한 결과였음`, (c) => !oddTie(c) && Math.abs(c.onTarget - c.oppOnTarget) <= 1),
  stat('ca-score_draw-8', 'score_draw', (c) => `비긴 1점까지 더해서 ${c.points}점. 순위표에서는 ${c.rank}위`, tabled),
  stat('ca-score_draw-9', 'score_draw', (c) => `우리는 ${c.shots}번 차서 ${c.us}골, 상대는 ${c.oppShots}번 차서 ${c.them}골. 합치니까 ${sc(c)}`, noOwn),

  stat('ca-goal_fest-1', 'goal_fest', (c) => `유효 슈팅 합계 ${c.onTarget + c.oppOnTarget}개 중 ${total(c)}개가 골. 골키퍼 둘 다 할 말 없는 날`, noOwn),
  stat('ca-goal_fest-2', 'goal_fest', (c) => `${total(c)}골 중 후반에 나온 게 ${lateHalf(c.goals) + lateHalf(c.oppGoals)}개. 뒤로 갈수록 문이 열렸음`, (c) => (lateHalf(c.goals) + lateHalf(c.oppGoals)) * 2 > total(c) && regular(c)),

  stat('ca-late_level-1', 'late_level', (c) => `${at(c.lateLevel!.minute)} 골 하나로 0점짜리 경기가 1점이 됨. 합계 ${c.points}점`, tabled),
  stat('ca-late_level-2', 'late_level', (c) => `${at(lastMinute(c.oppGoals))}에 먹고 ${at(c.lateLevel!.minute)}에 갚음. 그 사이 내내 지고 있었음`, (c) => c.lateLevel!.minute - lastMinute(c.oppGoals) >= 15),

  stat('ca-late_levelled-1', 'late_levelled', (c) => `승점 3점이 ${at(c.lateLevelled!.minute)}에 1점으로 바뀜. 합계 ${c.points}점`, tabled),
  stat('ca-late_levelled-2', 'late_levelled', (c) => `우리가 마지막으로 앞선 구간은 ${at(lastMinute(c.goals))}부터 ${at(c.lateLevelled!.minute)}까지. 딱 거기까지였음`, (c) => c.ledBy === 1 && lastMinute(c.goals) < c.lateLevelled!.minute),

  stat('ca-close_loss-1', 'close_loss', (c) => `${c.opp} 결승골이 ${at(blow(c).minute)}. 그 뒤로 우리 득점은 없음`, (c) => !blow(c).ownGoal && lastMinute(c.goals) < blow(c).minute && blow(c).minute < 85),
  stat('ca-close_loss-2', 'close_loss', (c) => `유효 슈팅 ${c.onTarget}대${c.oppOnTarget}. 이 숫자는 우리가 앞섰는데 스코어는 밀림`, (c) => c.onTarget > c.oppOnTarget),
  stat('ca-close_loss-3', 'close_loss', (c) => `상대는 ${c.oppShots}번 차서 ${c.them}골. 우리는 공을 ${c.ball}% 갖고도 짐`, (c) => noOwn(c) && c.ball >= 53 && c.oppShots <= 12),
  stat('ca-close_loss-4', 'close_loss', (c) => `우리 유효 슈팅이 ${c.onTarget}개. 한 골 차로 끝난 게 다행인 숫자임`, (c) => c.onTarget <= 2 && c.oppOnTarget > c.onTarget),
  stat('ca-close_loss-5', 'close_loss', (c) => `승점은 ${c.points}점에서 멈췄고 골득실도 하나 깎임. 지금 ${c.rank}위`, tabled),
  stat('ca-close_loss-6', 'close_loss', (c) => `${c.opp}전 통산 득점 ${c.rivalry!.gf}, 실점 ${c.rivalry!.ga}. ${c.rivalry!.p}번 만나도 거의 안 벌어짐`, (c) => (c.rivalry?.p ?? 0) >= 3 && Math.abs(c.rivalry!.gf - c.rivalry!.ga) <= 2),
  stat('ca-close_loss-7', 'close_loss', (c) => `우리 쪽 평점 1등은 ${c.hero!.name} ${rate(c.hero!.rating)}. 그래도 승점 칸에는 0이 적힘`, (c) => star(c) && tabled(c)),

  stat('ca-loss-1', 'loss', (c) => `슈팅 ${c.shots}대${c.oppShots}. 숫자랑 결과가 같은 쪽을 가리킴`, (c) => c.shots + 4 <= c.oppShots),
  stat('ca-loss-2', 'loss', (c) => `4위와 승점 ${-c.top4Gap!}점 차, 남은 건 ${c.left}경기. 지는 날이 더 나오면 곤란함`, (c) => c.rank !== undefined && c.rank <= 10 && c.round >= 10 && (c.top4Gap ?? 0) <= -3 && c.top4Gap! >= -10 && -c.top4Gap! <= c.left && c.left >= 3),
  stat('ca-loss-3', 'loss', (c) => `승점 ${c.points}점 그대로인데 순위만 ${-c.climbed!}계단 내려감. 지금 ${c.rank}위`, (c) => tabled(c) && c.round >= 4 && (c.climbed ?? 0) <= -2),
  stat('ca-loss-4', 'loss', (c) => `${c.before!.stage}에는 ${josa(tight(c.before!.score), '으로/로')} 이겼던 상대임. 이번엔 ${sc(c)}`, (c) => c.before?.result === 'W'),
  statRe('ca-loss-5', 'loss', (c) => `ㄴ 유효 슈팅이 ${c.onTarget}대${c.oppOnTarget}였음. 이런 댓글 달릴 만한 숫자임`, (c) => c.onTarget + 2 <= c.oppOnTarget, [...to('cf-loss', 1, 2, 3, 4, 6, 7, 10, 11, 13, 14, 15, 16, 17, 18), ...to('cm-loss', 1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12)]),
  stat('ca-loss-6', 'loss', (c) => `공은 ${c.ball}% 갖고 있었는데 골대로 간 슈팅은 ${c.onTarget}개. 나머지는 그냥 공 돌린 시간`, (c) => c.ball >= 50 && c.onTarget <= 5),
  stat('ca-loss-7', 'loss', (c) => `${c.opp}전 통산 ${c.rivalry!.w}승 ${c.rivalry!.d}무 ${c.rivalry!.l}패. ${c.rivalry!.w > 0 ? '오늘 움직인 건 맨 뒤 숫자 하나' : '이긴 적은 아직 없음'}`, (c) => (c.rivalry?.p ?? 0) >= 3 && (c.rivalry!.w > 0 || c.rivalry!.koWon === 0)),
  stat('ca-loss-8', 'loss', (c) => `지고도 ${c.hero!.name} 평점은 ${rate(c.hero!.rating)}. 나머지 이름은 적기가 좀 그럼`, (c) => star(c) && c.hero!.rating >= 7.3),

  stat('ca-heavy_loss-1', 'heavy_loss', (c) => `${c.opp} 유효 슈팅이 ${c.oppOnTarget}개. ${c.them}실점을 골키퍼 한 명한테 물을 일은 아님`, (c) => c.oppOnTarget >= c.them + 2),
  stat('ca-heavy_loss-2', 'heavy_loss', (c) => `점유율 ${c.ball}%에 ${c.them}실점. 공이 어디에 있었는지를 봐야 하는 숫자임`, (c) => c.ball >= 50),
  stat('ca-heavy_loss-3', 'heavy_loss', (c) => `첫 실점 ${at(c.oppGoals[0].minute)}, 세 번째 실점 ${at(c.oppGoals[2].minute)}. 그 구간에서 끝난 경기`, (c) => c.oppGoals[2].minute - c.oppGoals[0].minute <= 30 && c.oppGoals[2].minute > c.oppGoals[0].minute),
  stat('ca-heavy_loss-4', 'heavy_loss', (c) => `${c.opp}전 통산 실점이 ${c.rivalry!.ga}골. 그중 ${c.them}골이 오늘 하루에 나옴`, (c) => (c.rivalry?.p ?? 0) >= 2 && c.rivalry!.ga > c.them),
  stat('ca-heavy_loss-5', 'heavy_loss', (c) => `후반 실점만 ${lateHalf(c.oppGoals)}개. 전반 끝났을 때는 아직 해볼 만한 스코어였음`, (c) => lateHalf(c.oppGoals) >= 3 && c.halfLead >= -1 && regular(c)),
  stat('ca-heavy_loss-6', 'heavy_loss', (c) => `${josa(c.opp, '은/는')} ${c.oppShots}번 차서 ${c.them}골, 우리는 ${c.shots}번 차서 ${c.us > 0 ? `${c.us}골` : '빈손'}`, noOwn),

  stat('ca-late_loss-1', 'late_loss', (c) => `${at(c.lateLoss!.minute)} 실점의 가격은 승점 1점. 그래서 ${c.points}점 그대로임`, (c) => tabled(c) && levelBefore(c)),
  stat('ca-late_loss-2', 'late_loss', (c) => `상대 유효 슈팅 ${c.oppOnTarget}개 중 ${c.oppOnTarget - c.them}개는 안 들어갔는데 하필 ${at(c.lateLoss!.minute)} 슛이 들어감`, (c) => noOwn(c) && c.oppOnTarget - c.them >= 2),

  stat('ca-thrown-1', 'thrown', (c) => `${at(c.goals[0].minute)}에 먼저 앞서 나갔는데 ${at(blow(c).minute)}에 결승골 내줌. 먼저 웃은 쪽이 끝까지 웃지는 못했음`, (c) => levelBefore(c) && firstMinute(c.goals) < firstMinute(c.oppGoals)),
  stat('ca-thrown-2', 'thrown', (c) => `한때 ${c.ledBy}골 앞섰음. 끝나고 보니 유효 슈팅 ${c.onTarget}대${c.oppOnTarget}`, (c) => c.onTarget < c.oppOnTarget),

  stat('ca-red_us-1', 'red_us', (c) => `${c.redUs[0].name} 퇴장이 ${at(c.redUs[0].minute)}. 그 뒤 실점은 ${count(c.oppGoals, (m) => m > c.redUs[0].minute)}개`, (c) => clearOf(c, c.redUs[0].minute) && c.redUs[0].minute < 85 && count(c.oppGoals, (m) => m > c.redUs[0].minute) >= 1),
  stat('ca-red_us-2', 'red_us', (c) => `${at(c.redUs[0].minute)}부터 한 명 적었는데 그 뒤로 실점이 없음. 기록지에 적어둘 만함`, (c) => !lost(c) && c.redThem.length === 0 && c.redUs[0].minute <= 75 && count(c.oppGoals, (m) => m >= c.redUs[0].minute) === 0),
  stat('ca-red_us-3', 'red_us', (c) => `${at(c.redUs[0].minute)} 퇴장 때 스코어는 이미 정해져 있었음. 유효 슈팅 ${c.onTarget}대${c.oppOnTarget}부터 봐야 함`, (c) => lost(c) && lastMinute(c.goals) < c.redUs[0].minute && lastMinute(c.oppGoals) < c.redUs[0].minute),

  stat('ca-red_them-1', 'red_them', (c) => `${c.redThem[0].name} 퇴장 뒤에 우리 득점 ${sinceRed(c, c.goals)}개. 한 명 많은 값은 했음`, (c) => !lost(c) && clearOf(c, c.redThem[0].minute) && sinceRed(c, c.goals) > sinceRed(c, c.oppGoals)),
  stat('ca-red_them-2', 'red_them', (c) => `${at(c.redThem[0].minute)}부터 한 명 많았는데 그 뒤로 우리 골이 없음. 숫자 싸움이 안 됐음`, (c) => !won(c) && c.redThem[0].minute <= 75 && count(c.goals, (m) => m >= c.redThem[0].minute) === 0),

  stat('ca-keeper-1', 'keeper', (c) => `${c.keeper!.name} 세이브(${c.keeper!.saves}개)가 우리 팀 유효 슈팅(${c.onTarget}개)보다 많음`, (c) => c.keeper!.saves > c.onTarget),
  stat('ca-keeper-2', 'keeper', (c) => `세이브 ${c.keeper!.saves}개에 평점 ${rate(c.keeper!.rating)}. ${c.opp} 유효 슈팅이 ${c.oppOnTarget}개였으니 할 만큼 함`),

  stat('ca-first_goal-1', 'first_goal', (c) => `${c.firstGoal!.name} 우리 팀 첫 골이 ${at(c.firstGoal!.minute)}. 골 칸에서 숫자 0이 지워짐`),
  stat('ca-first_goal-2', 'first_goal', (c) => `${c.firstGoal!.name} 첫 골에 평점 ${rate(c.hero!.rating)}. 경기 최우수 선수도 같은 이름임`, (c) => c.hero?.name === c.firstGoal!.name && c.hero.isMom),

  stat('ca-debut-1', 'debut', (c) => `데뷔전 평점 ${rate(c.debut!.rating)}. 표본이 한 경기라 ${c.debut!.name} 판단은 보류`),
  stat('ca-debut-2', 'debut', (c) => `${c.debut!.age}살 데뷔에 평점 ${josa(rate(c.debut!.rating), '이면/면')} 합격선은 넘음`, (c) => c.debut!.rating >= 6.7),

  stat('ca-upset_against-1', 'upset_against', (c) => `점유율 ${c.ball}%, 슈팅 ${c.shots}대${c.oppShots}. 이 숫자로 지는 날이 있긴 있음`, (c) => c.ball >= 53 && c.shots >= c.oppShots + 3),
  stat('ca-upset_against-2', 'upset_against', (c) => `${c.oppRank}위한테 짐. 우리는 ${c.rank}위. 승점 주는 데 순위표는 안 봄`, (c) => c.comp === 'league' && c.rank !== undefined && (c.oppRank ?? 0) >= c.rank + 4),

  stat('ca-loss_run-1', 'loss_run', (c) => `승점이 ${c.points}점에서 리그 ${c.lossRun}경기째 안 움직임`, tabled),
  stat('ca-loss_run-2', 'loss_run', (c) => `리그 ${c.lossRun}연패 뒤 ${c.rank}위, 남은 경기 ${c.left}. 다음 상대는 ${c.nextUp!.rank}위 ${c.nextUp!.opp}`, (c) => tabled(c) && c.nextUp?.rank !== undefined && c.left >= 2),

  stat('ca-winless-1', 'winless', (c) => `리그 ${c.winlessRun}경기째 승리 없음. 비긴 경기가 끼어 있어서 연패로는 안 잡힘`, (c) => c.lossRun === 0),
  stat('ca-winless-2', 'winless', (c) => `리그 ${c.winlessRun}경기 무승에 ${c.rank}위. 밑에서 세 번째 자리와 승점 ${c.dropGap}점 차`, (c) => tabled(c) && (c.dropGap ?? 99) <= 7 && (c.dropGap ?? 0) >= 1 && c.rank! <= c.size - 3 && inReach(c, c.dropGap!)),

  stat('ca-duel-1', 'duel', (c) => `붙기 전 승점 차가 5점 안쪽이던 두 팀임. 지금은 ${josa(`${c.rank}위`, '과/와')} ${c.oppRank}위`, (c) => c.rank !== undefined && c.oppRank !== undefined),
  stat('ca-duel-2', 'duel', (c) => `맞대결은 한쪽만 얻고 끝나서 차이가 두 배로 움직임. 우리 승점은 ${c.points}점`, (c) => !drew(c) && tabled(c)),

  stat('ca-europe-1', 'europe', (c) => `리그 페이즈 ${c.round}경기에 승점 ${c.points}점. 36팀 중 ${c.rank}위`, (c) => tabled(c) && c.round >= 2),
  stat('ca-europe-2', 'europe', (c) => `지금 ${c.rank}위. 이 자리로 끝나면 플레이오프 없이 16강임`, (c) => tabled(c) && c.rank! <= 8 && c.left >= 1),
  stat('ca-europe-3', 'europe', (c) => `챔스 ${c.rank}위는 플레이오프 자리. 직행하려면 남은 ${c.left}경기에서 순위를 더 올려야 함`, (c) => tabled(c) && c.rank! >= 9 && c.rank! <= 24 && c.left >= 1),
  stat('ca-europe-4', 'europe', (c) => `${c.rank}위면 스물네 팀 안에 못 듦. 챔스에서 남은 경기 ${c.left}`, (c) => tabled(c) && c.rank! >= 25 && c.left >= 1),
  stat('ca-europe-5', 'europe', (c) => `리그 페이즈 마감. ${c.rank}위, 승점 ${c.points}점. ${c.rank! <= 8 ? '16강 직행' : c.rank! <= 24 ? '플레이오프로 감' : '여기까지'}`, (c) => tabled(c) && c.left === 0),
  stat('ca-europe-6', 'europe', (c) => `챔스 ${c.oppRank}위 팀 상대로 3점을 가져옴. 리그 페이즈는 여덟 번뿐이라 하나가 큼`, (c) => won(c) && tabled(c) && (c.oppRank ?? 99) <= 12 && c.round >= 3),

  stat('ca-ko_first-1', 'ko_first', (c) => `1차전 ${sc(c)}. 2차전은 비기기만 해도 ${c.ko!.next}`, (c) => c.us - c.them === 1 && goesOn(c)),
  stat('ca-ko_first-2', 'ko_first', (c) => `${josa(sc(c), '이라/라')}서 2차전은 사실상 단판임. 유효 슈팅 숫자는 ${c.onTarget}대${c.oppOnTarget}`, drew),
  stat('ca-ko_first-3', 'ko_first', (c) => `모자란 건 ${c.them - c.us}골. 2차전에서 그만큼 이기면 연장, 하나 더 넣으면 ${c.ko!.next}`, (c) => lost(c) && goesOn(c)),

  stat('ca-ko_through-1', 'ko_through', (c) => `두 경기 합계 ${tight(c.ko!.agg!)}. 다음은 ${c.ko!.next}`, (c) => c.ko?.agg !== undefined && goesOn(c)),
  stat('ca-ko_through-2', 'ko_through', (c) => `${c.ko!.round} 통과한 날 점유율 ${c.ball}%, 유효 슈팅 ${c.onTarget}개`, goesOn),

  stat('ca-ko_out-1', 'ko_out', (c) => `합계 ${tight(c.ko!.agg!)}. 2차전은 안 졌으니 1차전에서 갈린 승부임`, (c) => c.ko?.agg !== undefined && !lost(c) && c.ko.pens === undefined),
  stat('ca-ko_out-2', 'ko_out', (c) => `${c.ko!.round}에서 끝. 마지막 경기 슈팅 ${c.shots}개에 유효 ${c.onTarget}개`),

  stat('ca-heated-1', 'heated', (c) => `신경전이라지만 전적은 ${c.rivalry!.w}승 ${c.rivalry!.d}무 ${c.rivalry!.l}패. 숫자는 흥분을 안 함`, (c) => c.rivalry!.p >= 3),
  stat('ca-heated-2', 'heated', (c) => `${rang(c.opp)} ${c.rivalry!.p}경기에서 나온 골이 ${c.rivalry!.gf + c.rivalry!.ga}개. 경기당 ${per((c.rivalry!.gf + c.rivalry!.ga) / c.rivalry!.p)}개면 심심한 대진은 아님`, (c) => c.rivalry!.p >= 2 && c.rivalry!.gf + c.rivalry!.ga >= c.rivalry!.p * 3),

  stat('ca-rival-1', 'rival', (c) => `${c.opp} 상대 ${c.rivalry!.streak}연승. 통산으로는 ${c.rivalry!.w}승 ${c.rivalry!.d}무 ${c.rivalry!.l}패`, (c) => c.rivalry!.streak >= 2),
  stat('ca-rival-2', 'rival', (c) => `라이벌전 ${-c.rivalry!.streak}연패 중. 통산 득점 ${c.rivalry!.gf}, 실점 ${c.rivalry!.ga}`, (c) => c.rivalry!.streak <= -2),
  stat('ca-rival-3', 'rival', (c) => `벌써 ${c.rivalry!.p}번째 맞대결. 지난번 ${tight(c.rivalry!.prev!.score)}, 이번 ${sc(c)}`, (c) => !oddTie(c) && c.rivalry!.p >= 3 && c.rivalry!.prev !== undefined && c.rivalry!.prev.pens === undefined),

  stat('ca-ex_goal-1', 'ex_goal', (c) => `${exOf(c).name} 우리 팀에서 ${exOf(c).apps}경기 ${exOf(c).goals}골, 우리 상대로 ${exOf(c).vsApps}경기 ${exOf(c).vsGoals}골`),
  stat('ca-ex_goal-2', 'ex_goal', (c) => `€${exOf(c).feeM}M에 보낸 선수한테 실점. 장부에는 안 적히는 지출임`, (c) => exOf(c).via === 'sell' && exOf(c).feeM !== undefined),

  stat('ca-ex_assist-1', 'ex_assist', (c) => `${exOf(c).name} 평점 ${rate(exOf(c).match!.rating)}에 도움 ${exOf(c).match!.assists}개. 우리 팀에서는 ${exOf(c).apps}경기 ${exOf(c).assists}도움이었음`, (c) => exOf(c).match!.assists > 0),

  stat('ca-ex_wall-1', 'ex_wall', (c) => `${exOf(c).name} 평점 ${rate(exOf(c).match!.rating)}. ${c.opp} 유효 슈팅은 다 합쳐도 ${c.oppOnTarget}개였음`, (c) => !exOf(c).isGk && c.oppOnTarget <= 4),

  stat('ca-ex_quiet-1', 'ex_quiet', (c) => `${exOf(c).name} 옛 팀 상대 ${exOf(c).vsApps === 1 ? '첫 경기' : `${exOf(c).vsApps}경기째`}. 오늘 평점은 ${rate(exOf(c).match!.rating)}`),

  stat('ca-cup_tie-1', 'cup_tie', (c) => `컵대회는 승점이 없어서 표에 남는 게 ${sc(c)} 하나뿐임`, (c) => !drew(c)),
  stat('ca-cup_tie-2', 'cup_tie', (c) => `단판에서 슈팅 ${c.shots}대${c.oppShots}. 두 번 붙었으면 결과가 달랐을 수도 있음`, (c) => (won(c) && c.shots + 3 <= c.oppShots) || (lost(c) && c.shots >= c.oppShots + 3)),
  stat('ca-cup_tie-3', 'cup_tie', (c) => `${c.stage} 점유율 ${c.ball}%, 유효 슈팅 ${c.onTarget}대${c.oppOnTarget}. 컵이라고 숫자가 봐주진 않음`),

  stat('ca-pledge-1', 'pledge', (c) => `큰소리는 기록지에 안 남는데 슈팅 수 ${c.shots}대${c.oppShots}, 이건 남음`),
  stat('ca-pledge-2', 'pledge', (c) => `세게 말하고 이긴 경기의 유효 슈팅이 ${c.onTarget}대${c.oppOnTarget}. 말만 한 건 아니었음`, (c) => won(c) && c.onTarget > c.oppOnTarget),

  stat('ca-loss-9', 'loss', (c) => `${c.opp} 첫 골이 ${at(c.oppGoals[0].minute)}. 시간은 많았는데 우리 골 칸은 끝까지 0`, (c) => c.us === 0 && c.oppGoals[0].minute <= 45),
  stat('ca-loss-10', 'loss', (c) => `슈팅은 ${josa(`${c.shots}대${c.oppShots}`, '으로/로')} 우리가 많았음. 더 많이 차고 지는 날이 제일 설명하기 어려움`, (c) => c.shots >= c.oppShots + 3),
  stat('ca-loss-11', 'loss', (c) => `승점 ${c.points}점에 ${c.rank}위. 밑에서 세 번째랑은 승점 ${c.dropGap}점 차라 뒤도 봐야 됨`, (c) => tabled(c) && c.round >= 8 && c.left >= 1 && (c.dropGap ?? 0) >= 1 && c.dropGap! <= 6 && c.rank! <= c.size - 3 && inReach(c, c.dropGap!)),
  stat('ca-loss-12', 'loss', (c) => `유효 슈팅 ${c.oppOnTarget}개 맞고 ${c.them}실점. 골키퍼 탓할 숫자는 아님`, (c) => c.them <= 2 && c.oppOnTarget - c.them >= 4),
  stat('ca-loss-13', 'loss', (c) => `전반 실점 0, 후반 실점 ${c.them}. 하프타임에 뭘 했는지 조사해야 됨`, (c) => c.them >= 2 && firstMinute(c.oppGoals) > 45 && regular(c)),

  stat('ca-close_loss-8', 'close_loss', (c) => `슈팅 ${c.shots}대${c.oppShots}인데 스코어만 ${sc(c)}. 갈린 건 골 하나뿐임`, (c) => Math.abs(c.shots - c.oppShots) <= 2),
  stat('ca-close_loss-9', 'close_loss', (c) => `한 골 차로 져도 ${c.opp} 3점, 우리 0점. 반올림은 없음`, tabled),
  stat('ca-close_loss-10', 'close_loss', (c) => `${c.before!.stage} ${tight(c.before!.score)}, 이번 ${sc(c)}. 리그 ${c.opp}전은 두 번 다 한 골 차로 갈림`, (c) => c.before !== undefined && beforeGap(c) === 1),

  stat('ca-score_draw-10', 'score_draw', (c) => `골이 ${total(c)}번 나왔는데 스코어는 결국 수평. 슈팅은 ${c.shots}대${c.oppShots}`),
  stat('ca-score_draw-11', 'score_draw', (c) => `${c.before!.stage}에는 ${josa(tight(c.before!.score), '으로/로')} 졌던 상대임. 이번에는 1점은 챙김`, (c) => tabled(c) && c.before?.result === 'L'),
  stat('ca-score_draw-12', 'score_draw', (c) => `비긴 경기에서 ${c.hero!.name} 평점이 ${rate(c.hero!.rating)}. 이겼으면 몇 점을 주려고 했나`, (c) => !oddTie(c) && star(c) && c.hero!.rating >= 7.6),

  stat('ca-draw-1', 'draw', (c) => `슈팅 ${c.shots}대${c.oppShots}, 유효 ${c.onTarget}대${c.oppOnTarget}. 어느 칸을 봐도 이긴 팀이 안 보임`, (c) => !oddTie(c) && Math.abs(c.shots - c.oppShots) <= 2 && Math.abs(c.onTarget - c.oppOnTarget) <= 1),
  stat('ca-draw-2', 'draw', (c) => `${c.before!.stage}에 이어 ${rang(c.opp)} 이번 시즌 리그에서 두 번 다 비김. 합쳐서 승점 두 개 가져옴`, (c) => tabled(c) && c.before?.result === 'D'),
  stat('ca-draw-3', 'draw', (c) => `점유율 ${c.ball}대${100 - c.ball}. 승점도 공처럼 사이좋게 나눠 가짐`, (c) => tabled(c) && c.ball >= 47 && c.ball <= 53),

  stat('ca-narrow-7', 'narrow', (c) => `슈팅은 ${josa(`${c.shots}대${c.oppShots}`, '으로/로')} 밀렸는데 골은 ${c.us}대${c.them}. 필요한 칸만 이긴 경기`, (c) => c.oppShots >= c.shots + 3),
  stat('ca-narrow-8', 'narrow', (c) => `${c.hero!.name} 평점 ${rate(c.hero!.rating)}, 스코어 ${sc(c)}. 오늘 기록지는 이 두 줄이면 됨`, (c) => star(c) && c.hero!.rating >= 7.4),
  stat('ca-narrow-9', 'narrow', (c) => `${c.before!.stage} ${tight(c.before!.score)}, 이번 ${sc(c)}. 리그 ${c.opp}전은 두 번 다 한 골 차로 이김`, (c) => c.before !== undefined && beforeGap(c) === -1),

  stat('ca-win-10', 'win', (c) => `유효 슈팅 ${c.onTarget}대${c.oppOnTarget}. 이긴 이유를 길게 쓸 필요가 없는 숫자임`, (c) => c.onTarget >= c.oppOnTarget + 3),
  stat('ca-win-11', 'win', (c) => `${c.before!.stage}에 이어 또 이김. 이번 시즌 ${c.opp}한테서 받은 승점이 다 합쳐 6점`, (c) => tabled(c) && c.before?.result === 'W'),
  stat('ca-win-12', 'win', (c) => `밑에서 세 번째와 승점 ${c.dropGap}점 차가 됨. 남은 ${c.left}경기 숨 쉴 구멍은 생김`, (c) => tabled(c) && c.round >= 8 && c.left >= 3 && (c.dropGap ?? 0) >= 2 && c.dropGap! <= 9 && c.rank! >= 10 && c.rank! <= c.size - 3),

  stat('ca-winless-3', 'winless', (c) => `리그 ${c.winlessRun}경기에서 이긴 적이 없음. 그동안 번 승점은 한 손으로 셀 수 있음`, (c) => c.winlessRun <= 6 && c.lossRun >= 1),
  stat('ca-winless-4', 'winless', (c) => `${c.rank}위, 승점 ${c.points}점, 리그 ${c.winlessRun}경기 무승. 셋 다 마음에 안 드는 숫자임`, (c) => tabled(c) && c.rank! >= 11),

  stat('ca-heavy_loss-7', 'heavy_loss', (c) => `슈팅 ${c.shots}대${c.oppShots}. ${c.them - c.us}골 차가 어디서 나왔는지 바로 보임`, (c) => c.oppShots >= c.shots + 6),
  stat('ca-heavy_loss-8', 'heavy_loss', (c) => `골득실이 한 번에 ${c.them - c.us} 깎임. 한 골 차로 메우려면 ${c.them - c.us}번 이겨야 됨`, (c) => c.comp === 'league' && c.left >= 5),
  stat('ca-heavy_loss-9', 'heavy_loss', (c) => `실점 시각 ${mins(c.oppGoals.map((g) => g.minute))}. 간격이 시골 버스 배차보다 짧음`, (c) => c.them <= 5 && c.oppGoals.every((g, i, all) => i === 0 || g.minute - all[i - 1].minute <= 25)),

  stat('ca-two_up-7', 'two_up', (c) => `2-0은 한 골 먹어도 안 뒤집히는 점수임. ${c.opp} 유효 슈팅은 ${c.oppOnTarget}개였음`, (c) => c.us === 2),
  stat('ca-two_up-8', 'two_up', (c) => `경기 최우수 선수가 ${c.hero!.name}, 평점 ${rate(c.hero!.rating)}. 두 골 차면 고르기 쉬웠겠음`, (c) => c.hero?.isMom === true),

  stat('ca-clean-4', 'clean', (c) => `${c.opp}전 통산 실점이 ${c.rivalry!.ga}골에서 멈춤. 이번에는 하나도 안 보탬`, (c) => (c.rivalry?.p ?? 0) >= 2 && c.rivalry!.ga >= 1),
  stat('ca-clean-5', 'clean', (c) => `점유율 ${c.ball}%로 무실점. 공이 없어도 골대는 지킬 수 있음`, (c) => c.ball <= 45),

  stat('ca-rout-7', 'rout', (c) => `슈팅 ${c.shots}대${c.oppShots}. ${c.us - c.them}골 차가 이상한 경기는 아니었음`, (c) => c.shots >= c.oppShots + 6),
  stat('ca-rout-8', 'rout', (c) => `골득실이 한 경기에 ${c.us - c.them} 늘었음. 승점 ${c.points}점에 ${c.rank}위`, (c) => c.comp === 'league' && tabled(c)),

  stat('ca-goalless-7', 'goalless', (c) => `우리 쪽 평점 1등이 골키퍼 ${c.hero!.name} ${rate(c.hero!.rating)}. 어떤 경기였는지는 이걸로 설명됨`, (c) => c.hero?.isGk === true),

  stat('ca-europe-7', 'europe', (c) => `챔스 상대가 같은 ${c.leagueName} 팀임. 유럽 대회인데 이동 거리는 평소랑 비슷함`, neighbour),
  stat('ca-europe-8', 'europe', (c) => `스물네 번째 자리까지 플레이오프인데 지금 ${c.rank}위. 여유가 ${24 - c.rank!}칸뿐임`, (c) => tabled(c) && c.rank! >= 19 && c.rank! <= 23 && c.left >= 1 && c.round >= 3),

  stat('ca-any-1', 'any', (c) => `점유율 ${c.ball}%, 슈팅 ${c.shots}대${c.oppShots}. 감상은 여러분이 하고 숫자는 내가 적음`),
  stat('ca-any-2', 'any', (c) => `두 팀이 합쳐서 ${c.shots + c.oppShots}번 참. 그중에 골대 안으로 간 건 ${c.onTarget + c.oppOnTarget}개`),
  stat('ca-any-3', 'any', (c) => `유효 슈팅 우리 ${c.onTarget}개, ${c.opp} ${c.oppOnTarget}개. 표는 두 줄인데 댓글은 백 줄이네`),
  stat('ca-any-4', 'any', (c) => `${c.round}라운드 정리. 점유율 ${c.ball}%, 유효 슈팅 ${c.onTarget}개, 승점 ${c.points}점, ${c.rank}위`, (c) => c.comp === 'league' && tabled(c)),

  stat('ca-ko_first-4', 'ko_first', (c) => `1차전 ${sc(c)}. 2차전은 ${c.us - c.them}골 차로 져도 연장, 그 안쪽이면 ${c.ko!.next}`, (c) => c.us - c.them >= 2 && goesOn(c)),

  stat(
    'ca-run_end-1',
    'run_end',
    (c) =>
      c.round - dry(c) > 1
        ? `지난 리그 승리는 ${c.round - dry(c) - 1}라운드. 그 뒤로 ${dry(c)}경기를 못 이기다가 ${c.round}라운드에 하나 추가함`
        : `개막하고 ${c.round}경기째에 리그 첫 승. 그동안 승 칸은 계속 0이었음`,
    won,
  ),
  stat('ca-run_end-2', 'run_end', (c) => `리그 연패는 ${losses(c)}에서 멈췄고 무승은 ${c.winlessRun}경기로 늘었음. 끊긴 건 하나, 이어진 건 하나`, (c) => drew(c) && c.winlessRun > losses(c)),
  stat('ca-run_end-3', 'run_end', (c) => `리그 ${josa(lostRun(c), '이/가')} ${c.round}라운드에서 끝남. 쌓아 둔 승점은 그대로라 ${c.points}점, ${c.rank}위`, (c) => lost(c) && tabled(c)),
];

const meme = voiceOf('meme');
const memeRe = voiceOf('meme', true);

/** v13.1.0 the jokers. Entries are only ever added at the end. */
export const MEME_COMMENTS: readonly MatchComment[] = [
  meme('cm-narrow-1', 'narrow', (c) => `세 줄 요약: 1. ${winner(c).name} 골 2. 내 심장 멈춤 3. 이김`, namedWinner),
  meme('cm-narrow-2', 'narrow', () => `의사: 최근에 스트레스 받은 일은요? 나: 한 골 차로 이겼어요 ㅋㅋ`),
  meme('cm-narrow-3', 'narrow', () => `[나눔] 한 골 차 보다가 남은 청심환 반 알. 문고리에 걸어둠`),
  meme('cm-narrow-4', 'narrow', (c) => `문제) 우리 ${c.us}골, ${c.opp} ${c.them}골. 차이는? 답) 체감상 반 골`),
  meme('cm-narrow-5', 'narrow', (c) => `후반전 체감 시간 3박 4일. 숙박비는 ${c.club} 앞으로 달아놨다`),
  meme('cm-narrow-6', 'narrow', () => `오늘의 사자성어 일골삼점. 한 골 넣고 승점 3점이라는 뜻`, (c) => c.us === 1 && tabled(c)),
  memeRe('cm-narrow-7', 'narrow', () => `ㄴ 심장 전문의가 이 댓글 보고 명함 두고 갔다`, undefined, [...to('cf-narrow', 1, 2, 5, 6, 7, 11, 16, 18, 19), ...to('cr-narrow', 8)]),

  meme('cm-two_up-1', 'two_up', (c) => `골 넣을 때마다 화분에 물 주기로 했는데 벌써 ${c.us}번 줌. 선인장이 쳐다본다`),
  meme('cm-two_up-2', 'two_up', (c) => `면접에서 장점 물어보면 ${josa(c.hero!.name, '은/는')} ${c.opp}전 평점 ${rate(c.hero!.rating)}만 보여주면 됨`, (c) => star(c) && c.hero!.rating >= 7.5),
  meme('cm-two_up-3', 'two_up', (c) => `${josa(c.opp, '은/는')} 하나면 배부르다는데 ${josa(last(c).name, '이/가')} 굳이 하나 더 포장해 줌`, scored),
  meme('cm-two_up-4', 'two_up', () => `두 골 차는 이불이랑 베개임. 하나만 있으면 잠을 못 잠`),
  meme('cm-two_up-5', 'two_up', (c) => `내비가 '목적지 ${c.opp} 골대에 도착했습니다'를 ${c.us}번 말함`),

  meme('cm-rout-1', 'rout', (c) => `오늘 ${c.opp} 골대 자동문임. 센서가 너무 좋다 ㅋㅋ`),
  meme('cm-rout-2', 'rout', (c) => `골 ${c.us}개면 묶음 배송 좀 해주지. 벨을 ${c.us}번 누르네`),
  meme('cm-rout-3', 'rout', () => `전광판 숫자 바꾸는 분 어깨 나감. 산재 처리 부탁한다`),
  meme('cm-rout-4', 'rout', (c) => `출석 부른다. ${names(c).slice(0, 3).join(', ')}. 안 넣은 사람 손 들어`, (c) => names(c).length >= 3),
  meme('cm-rout-5', 'rout', (c) => `${josa(sc(c), '은/는')} 스코어가 아니라 우리 집 동호수임 ㅋㅋ`, (c) => c.them >= 1),
  meme('cm-rout-6', 'rout', (c) => `[속보] ${c.opp} 골대 그물, 경기 끝나고 사직서 제출`),
  memeRe('cm-rout-7', 'rout', (c) => `ㄴ 이 정도 얻어먹었으면 ${c.opp}한테 반찬통은 돌려줘야 됨`),

  meme('cm-win-1', 'win', (c) => `승점 3점 들고 ${c.opp} 골목 빠져나가는 중. 뛰지 마, 걸어`, (c) => tabled(c) && c.venue === 'away'),
  meme('cm-win-2', 'win', (c) => `${c.hero!.name} 이력서 특기란: ${c.opp}전`, (c) => star(c) && c.hero!.rating >= 7.3),
  meme('cm-win-3', 'win', (c) => `감독님 저녁 메뉴 고르세요. 계산은 ${josa(c.opp, '이/가')} 한대요`),
  meme('cm-win-4', 'win', () => `이기니까 월급날 같은데 통장 잔고는 어제랑 똑같음 ㅋㅋ`),
  meme('cm-win-5', 'win', (c) => `${c.opp}전 승리 부작용: 계단 두 칸씩 오름, 모르는 사람한테 인사함`),
  meme('cm-win-6', 'win', () => `이긴 것도 세금 신고해야 되냐. 오늘 기분 소득이 너무 많다`),

  meme('cm-clean-1', 'clean', (c) => `${c.opp}: 계세요? 우리 골대: 택배는 문 앞에 두세요`),
  memeRe('cm-clean-2', 'clean', (c) => `ㄴ 저건 골대가 아니라 모기장임. ${c.oppShots}마리 왔다가 다 걸림`, (c) => c.oppShots >= 6, [...to('cf-clean', 1, 2, 4), 'cr-clean-3', ...to('ca-clean', 1, 3)]),

  meme('cm-late-1', 'late', (c) => `${c.late!.name} 출근 시간 ${at(c.late!.minute)}. 지각인데 왜 다들 박수를 치냐 ㅋㅋ`),
  meme('cm-late-2', 'late', (c) => `${at(c.late!.minute)} 골은 배달 예정 시간 넘겨서 온 족발임. 그래도 따뜻함`),
  meme('cm-late-3', 'late', (c) => `심장아 미안하다. ${at(c.late!.minute)}까지 야근시켜서`),

  meme('cm-comeback-1', 'comeback', (c) => `${josa(c.opp, '이/가')} 앞서던 건 예고편이고 본편 제목은 ${sc(c)}`),
  meme('cm-comeback-2', 'comeback', () => `지고 있을 때 켠 촛불로 고기 구워 먹는 중`),
  meme('cm-comeback-3', 'comeback', () => `아까 유니폼 중고로 올린 사람? 끌어올리기 하지 마라 ㅋㅋ`),

  meme('cm-hat-1', 'hat', (c) => `모자 가게 사장님: ${c.hat!.name} 손님, 쿠폰 도장 다 채우셨어요`),
  meme('cm-hat-2', 'hat', (c) => `${mins(c.hat!.minutes)}. 숫자만 읽어도 배부르다`),
  meme('cm-hat-3', 'hat', (c) => `${c.hat!.name}한테 공 세 개 주면 안 됨. 세 개 다 없어짐`),
  memeRe('cm-hat-4', 'hat', (c) => `ㄴ ${c.hat!.name} 세 골이면 매치볼 말고 골대를 집에 가져가야 됨`, (c) => c.hat!.goals === 3),

  meme('cm-brace-1', 'brace', (c) => `딩동. ${c.brace!.name}임. ${at(c.brace!.minutes[1])}에 또 딩동. 또 ${c.brace!.name}임`),
  meme('cm-brace-2', 'brace', (c) => `오늘 ${c.brace!.name} 결제 방식: 한 골은 선불, 한 골은 후불`),
  memeRe('cm-brace-3', 'brace', (c) => `ㄴ ${josa(c.brace!.name, '은/는')} 엘리베이터 버튼도 두 번 누를 듯`),

  meme('cm-win_run-1', 'win_run', (c) => `요즘 우리 팀 리그 MBTI: ${'W'.repeat(Math.min(12, c.winRun))}`),
  meme('cm-win_run-2', 'win_run', (c) => `리그 ${c.winRun}연승 기념으로 카페에서 도장 ${c.winRun}개 찍어달라고 했다가 쫓겨남 ㅋㅋ`),

  meme('cm-unbeaten-1', 'unbeaten', (c) => `리그 ${c.unbeatenRun}경기째 안 지는 중. 방부제도 이렇게는 못 버틴다`),
  meme('cm-unbeaten-2', 'unbeaten', (c) => `지는 법 설명서를 잃어버림. 리그 ${c.unbeatenRun}경기째 못 찾는 중`),

  meme('cm-upset_for-1', 'upset_for', (c) => `${c.opp} 상대로 다윗이 돌멩이 대신 축구공 들고 나옴`),
  meme('cm-upset_for-2', 'upset_for', (c) => `${c.opp} 테이블에 주문 안 한 패배가 나갔다고 함. 반품 불가`),
  meme('cm-upset_for-3', 'upset_for', () => `이 결과 맞힌 사람은 당분간 사다리 타기도 하지 마라. 운 다 썼다`),

  meme('cm-goalless-1', 'goalless', () => `0-0. 전광판 전기세가 제일 아까운 날`),
  meme('cm-goalless-2', 'goalless', () => `오늘의 골 모음 영상: 광고, 광고, 끝`),
  meme('cm-goalless-3', 'goalless', () => `[판매] 골대 두 개. 사용감 없음, 그물 미개봉 ㅋㅋ`),
  meme('cm-goalless-4', 'goalless', () => `불면증이면 이 경기 처방해 줌. 부작용은 승점 1점`, tabled),
  meme('cm-goalless-5', 'goalless', (c) => `${c.opp}: 먼저 넣으세요. 우리: 아니 먼저 넣으세요. (90분째)`),
  meme('cm-goalless-6', 'goalless', () => `양 팀 골키퍼 장갑, 택만 다시 붙이면 환불될 듯`, (c) => c.onTarget + c.oppOnTarget <= 4),

  meme('cm-score_draw-1', 'score_draw', (c) => `${sc(c)}. 가위바위보에서 계속 같은 거 내는 사이`),
  meme('cm-score_draw-2', 'score_draw', () => `승점 3점을 반으로 잘랐는데 1점씩만 나옴. 남은 1점 누가 먹었냐 ㅋㅋ`, tabled),
  meme('cm-score_draw-3', 'score_draw', () => `짜장도 아니고 짬뽕도 아니고 짬짜면 경기였음. 단무지만 남았다`),
  meme('cm-score_draw-4', 'score_draw', (c) => `${rang(c.opp)} 나란히 운전면허 보러 갔다가 나란히 재시험 잡힌 결과`),
  meme('cm-score_draw-5', 'score_draw', () => `경기 결과: 무. 냉장고에 남은 것도 무. 깍두기 담근다`),
  meme('cm-score_draw-6', 'score_draw', (c) => `${josa(first(c).name, '이/가')} 올려놓으면 ${josa(foeLast(c).name, '이/가')} 내려놓음. 둘이 시소 타냐`, (c) => scored(c) && foeScored(c) && first(c).minute < foeLast(c).minute),
  memeRe('cm-score_draw-7', 'score_draw', () => `ㄴ 이긴 사람도 진 사람도 없으면 설거지는 누가 하냐`),

  meme('cm-goal_fest-1', 'goal_fest', (c) => `골 ${total(c)}개 넣고 제자리. 러닝머신이냐 ㅋㅋ`),
  meme('cm-goal_fest-2', 'goal_fest', () => `오늘 수비수들 단체로 연차 쓴 듯. 누가 결재했냐`),
  memeRe('cm-goal_fest-3', 'goal_fest', (c) => `ㄴ ${total(c)}골이면 양 팀 골키퍼끼리 만나서 술 한잔해야 됨`),

  meme('cm-late_level-1', 'late_level', (c) => `${at(c.lateLevel!.minute)}까지 비 맞고 서 있었는데 ${josa(c.lateLevel!.name, '이/가')} 우산 씌워 줌. 이미 다 젖었지만 고맙다`),
  meme('cm-late_level-2', 'late_level', (c) => `${c.lateLevel!.name}, 마감 직전 ${at(c.lateLevel!.minute)}에 과제 제출. 점수는 1점`, tabled),
  memeRe('cm-late_level-3', 'late_level', (c) => `ㄴ 막판 ${at(c.lateLevel!.minute)}에 비긴 거면 이긴 기분으로 자도 됨. 내일 다시 따지자`, undefined, [...to('cf-late_level', 1, 2, 3), ...to('ca-late_level', 1, 2)]),

  meme('cm-late_levelled-1', 'late_levelled', (c) => `${at(c.lateLevelled!.minute)}에 알림 와서 스팸인 줄 알았더니 동점골이더라. 차라리 스팸이 낫지`),
  meme('cm-late_levelled-2', 'late_levelled', (c) => `다 된 밥에 ${c.lateLevelled!.name} 빠짐. ${at(c.lateLevelled!.minute)}에 뚜껑 열지 말걸`, (c) => c.lateLevelled!.name !== undefined),
  memeRe('cm-late_levelled-3', 'late_levelled', (c) => `ㄴ 이긴 경기는 ${at(c.lateLevelled!.minute)} 되기 전에 저장 버튼 눌러야 됨`, undefined, [...to('cf-late_levelled', 1, 2, 3, 4), ...to('ca-late_levelled', 1, 2)]),

  meme('cm-close_loss-1', 'close_loss', () => `한 골 차 패배는 눈앞에서 닫히는 엘리베이터임. 안에 탄 사람이 웃고 있음`),
  meme('cm-close_loss-2', 'close_loss', (c) => `오늘의 운세: 동쪽에서 온 ${josa(foe(c).name, '을/를')} 조심할 것`, foeScored),
  meme('cm-close_loss-3', 'close_loss', (c) => `유효 슈팅 ${c.onTarget}개, 도착은 ${c.us}개. 배달 사고율이 너무 높다`, (c) => noOwn(c) && c.onTarget - c.us >= 4),
  meme('cm-close_loss-4', 'close_loss', (c) => `${c.opp} ${c.them}골, 우리 ${c.us}골. 거스름돈 1골은 언제 주냐`),
  meme('cm-close_loss-5', 'close_loss', (c) => `[분실물] 동점골 하나. 주우신 분은 ${c.club} 게시판으로 ㅋㅋ`),
  memeRe('cm-close_loss-6', 'close_loss', () => `ㄴ 내 시계로는 아직 후반 하고 있다. 깨우지 마라`, undefined, [...to('cf-close_loss', 4, 13, 15), 'cr-close_loss-7', 'ca-close_loss-1']),

  meme('cm-loss-1', 'loss', (c) => `시청 기록에서 지웠는데 추천 영상에 또 뜸. 알고리즘이 ${c.opp} 팬임 ㅋㅋ`),
  meme('cm-loss-2', 'loss', () => `진 날 체중 재면 3킬로 빠져 있음. 영혼 무게임`),
  meme('cm-loss-3', 'loss', (c) => `손님이 왕이라지만 ${c.opp}한테 승점까지 싸줄 건 없잖아`, (c) => c.venue === 'home' && tabled(c)),
  meme('cm-loss-4', 'loss', (c) => `${c.opp}전 별점 1개. 그 하나는 주차가 편해서`),
  meme('cm-loss-5', 'loss', (c) => `${c.opp}한테 3점 기부함. 연말정산 되냐`, tabled),
  meme('cm-loss-6', 'loss', () => `이길 줄 알고 사둔 폭죽, 조카 생일에 써야겠다 ㅠㅠ`),
  memeRe('cm-loss-7', 'loss', () => `ㄴ 저 이제 축구 안 봐요. 오늘부터요. 내일까지요 ㅋㅋ`),

  meme('cm-heavy_loss-1', 'heavy_loss', (c) => `골대 옆에 번호표 기계 놔라. 오늘 손님만 ${c.them}팀 받음`),
  meme('cm-heavy_loss-2', 'heavy_loss', (c) => `[실종] 우리 수비 라인. 마지막 목격 ${at(c.oppGoals[0].minute)}`),
  meme('cm-heavy_loss-3', 'heavy_loss', (c) => `골 ${total(c)}개 나온 경기 봤다고 자랑함. 누가 넣었는지는 말 안 함 ㅋㅋ`),
  meme('cm-heavy_loss-4', 'heavy_loss', () => `내일은 투명 망토 입고 나간다. 유니폼은 세탁소에 숨겨놨다`),
  meme('cm-heavy_loss-5', 'heavy_loss', (c) => `가계부 식비 칸에 ${sc(c)} 적고 넘김. 먹은 건 맞으니까`),
  meme('cm-heavy_loss-6', 'heavy_loss', (c) => `냉동 인간 되는 법 검색 중. ${c.nextUp!.opp}전 이기면 깨워줘`, next),

  meme('cm-late_loss-1', 'late_loss', (c) => `${at(c.lateLoss!.minute)}에 먹는 건 야식이라 다 살로 간다 ㅠㅠ`),
  meme('cm-late_loss-2', 'late_loss', (c) => `1점짜리 적금이 만기 직전 ${at(c.lateLoss!.minute)}에 깨짐. 이자도 없다`, (c) => tabled(c) && levelBefore(c)),
  memeRe('cm-late_loss-3', 'late_loss', (c) => `ㄴ ${at(c.lateLoss!.minute)}에 TV 말고 냉장고 본 내가 승자다. 반찬은 그대로더라`),

  meme('cm-thrown-1', 'thrown', (c) => `${first(c).name} 골은 미끼 상품이었고 계산은 우리가 함`, scored),
  meme('cm-thrown-2', 'thrown', () => `지하철 유실물 센터에 전화함. 가방 말고 리드 하나 놓고 내렸다고`),
  meme('cm-thrown-3', 'thrown', (c) => `앞서다 지는 법 특허 내라. 출원인 ${c.club}, 로열티 받자`),

  meme('cm-red_us-1', 'red_us', (c) => `${c.redUs[0].name} ${at(c.redUs[0].minute)} 조기 퇴근. 우리 회사에도 이 제도 있었으면`),
  meme('cm-red_us-2', 'red_us', (c) => `빨간 카드는 할부도 안 되네. ${at(c.redUs[0].minute)}에 한 명 일시불로 나감`, (c) => c.redUs.length === 1),
  meme('cm-red_us-3', 'red_us', (c) => `카드는 버스 탈 때만 찍자. ${c.redUs[0].name}한테 전해라`),

  meme('cm-red_them-1', 'red_them', (c) => `${c.redThem[0].name}, ${at(c.redThem[0].minute)}에 카드 긁고 먼저 나감. 계산은 남은 사람들이 함`, won),
  meme('cm-red_them-2', 'red_them', () => `상대 한 명 퇴장인데 우리가 더 당황함. 조별 과제인 줄 ㅋㅋ`, (c) => !won(c) && manUp(c) && sinceRed(c, c.goals) === 0),

  meme('cm-keeper-1', 'keeper', (c) => `${c.keeper!.name} 반품 센터, 오늘 ${c.keeper!.saves}건 처리. 배송비는 발송인 부담`),
  meme('cm-keeper-2', 'keeper', (c) => `모기 잡을 때 ${c.keeper!.name} 부르고 싶다. ${c.keeper!.saves}마리는 맨손으로 잡을 듯`),
  memeRe('cm-keeper-3', 'keeper', (c) => `ㄴ ${c.keeper!.name} 팔 두 개 맞냐. ${c.keeper!.saves}번 세어봐도 이상함`),

  meme('cm-first_goal-1', 'first_goal', (c) => `${c.firstGoal!.name} 우리 팀 골 장사 개시. 마수걸이 손님은 ${c.opp}`),
  meme('cm-first_goal-2', 'first_goal', (c) => `${c.firstGoal!.name} 우리 팀 골 통장 개설, 첫 입금 ${at(c.firstGoal!.minute)}`),
  memeRe('cm-first_goal-3', 'first_goal', (c) => `ㄴ ${c.firstGoal!.name} 첫 골 공은 누가 챙겼냐. 나 주면 장식장에서 그릇 다 빼고 거기 모신다`),

  meme('cm-debut-1', 'debut', (c) => `신입 ${c.debut!.name} 첫 출근. 첫 손님이 하필 ${c.opp}임`),
  meme('cm-debut-2', 'debut', (c) => `${c.debut!.name} 경력란 드디어 한 줄. 그 한 줄이 내 이력서보다 길다 ㅋㅋ`),

  meme('cm-upset_against-1', 'upset_against', (c) => `${c.opp}전은 코미디인 줄 알고 틀었는데 공포물이었음. 팝콘 엎었다`),
  meme('cm-upset_against-2', 'upset_against', (c) => `계획표 엑셀에 ${c.opp}한테 지는 칸은 없었는데. 누가 셀 추가했냐`),
  memeRe('cm-upset_against-3', 'upset_against', () => `ㄴ 공은 둥글다는 말이 오늘 제일 듣기 싫다`),

  meme('cm-loss_run-1', 'loss_run', (c) => `${'L'.repeat(Math.min(12, c.lossRun))}. 옷 사이즈 아니고 우리 리그 최근 성적임`),
  memeRe('cm-loss_run-2', 'loss_run', () => `ㄴ 안 움직이면 그게 휴게소임. 상대 팀들이 호두과자 사서 간다더라`, undefined, to('ca-loss_run', 1)),

  meme('cm-winless-1', 'winless', (c) => `리그 ${c.winlessRun}경기째 승리를 못 봄. 천연기념물로 신청한다`),
  meme('cm-winless-2', 'winless', (c) => `승리 버튼 눌렀는데 리그 ${c.winlessRun}경기째 로딩 중. 공유기 문제냐 ㅠㅠ`),

  meme('cm-duel-1', 'duel', (c) => (c.oppRank! === c.rank! + 1 ? `${c.opp} 번호표는 우리 다음 번호임. 은행이었으면 눈치 싸움 났다` : `${c.opp} 번호표는 우리 뒤로 ${c.oppRank! - c.rank!}번째임. 은행 의자에 앉아서 기다리라고 해라`), (c) => won(c) && c.rank !== undefined && (c.oppRank ?? 0) > c.rank),
  meme('cm-duel-2', 'duel', (c) => `순위표에서 ${c.opp} 뒷모습만 보는 중. 뒤통수 외우겠다`, (c) => lost(c) && c.rank !== undefined && (c.oppRank ?? 99) < c.rank),
  meme('cm-duel-3', 'duel', (c) => `${c.opp}전은 축구가 아니라 지하철 끝자리 놓고 눈치 보는 경기임`),

  meme('cm-europe-1', 'europe', (c) => `${c.opp} 통역: 지금 뭐라고 하신 거죠? 우리: 이겼다고요`, (c) => won(c) && abroad(c)),
  meme('cm-europe-2', 'europe', () => `유럽식 무승부 주문함. 접시는 큰데 승점은 1점만 올라가 있음`, drew),
  meme('cm-europe-3', 'europe', (c) => `지고 보니 시차가 아니라 실력 차였음. ${c.opp} 현지 시각 확인 중`, (c) => lost(c) && abroad(c)),
  meme('cm-europe-4', 'europe', (c) => `${c.opp} 당일치기 관광 후기: 사진은 없고 ${sc(c)}만 남음`, (c) => lost(c) && c.venue === 'away' && abroad(c)),
  meme('cm-europe-5', 'europe', (c) => `36팀 중에 ${c.rank}위. 고등학교 때 내 반 등수랑 똑같다 ㅋㅋ`, (c) => tabled(c) && c.rank! >= 10 && c.round >= 2),
  meme('cm-europe-6', 'europe', () => `챔스 노래 가사 아는 사람? 나는 '챔피언'만 크게 부름 ㅋㅋ`, (c) => !lost(c)),
  memeRe('cm-europe-7', 'europe', () => `ㄴ 이 시간에 이걸 쓰고 있는 것도 대단하다`),

  meme('cm-ko_first-1', 'ko_first', () => `절반 이겼으니 치킨도 반 마리만 시킴. 나머지는 2차전 날`, won),
  meme('cm-ko_first-2', 'ko_first', () => `1차전 무승부는 물이랑 컵만 나온 식당임. 주문은 2차전에 받는대`, drew),
  meme('cm-ko_first-3', 'ko_first', () => `1차전은 환불 안 된다고 함. 2차전으로 교환만 가능`, lost),
  memeRe('cm-ko_first-4', 'ko_first', () => `ㄴ 2부작 영화 1편 끝났다. 화장실 다녀올 사람 지금 가라`),

  meme('cm-ko_through-1', 'ko_through', (c) => `${c.ko!.next}행 열차 출발. ${josa(c.opp, '은/는')} 승강장에서 손 흔드는 중`, goesOn),
  meme('cm-ko_through-2', 'ko_through', () => `빅이어에 라면 몇 개 들어가냐. 넉넉하게 여섯 개?`, (c) => c.ko?.stage === 'final'),
  meme('cm-ko_through-3', 'ko_through', (c) => `승부차기 ${tight(c.ko!.pens!)}. 심장이 다음엔 추가 수당 달라고 함`, (c) => c.ko?.pens !== undefined),
  memeRe('cm-ko_through-4', 'ko_through', (c) => `ㄴ 여권에 도장 찍을 자리 없으면 포스트잇 붙여라. ${c.ko!.next} 간다`, (c) => goesOn(c) && abroad(c), to('cr-ko_through', 2)),

  meme('cm-ko_out-1', 'ko_out', (c) => `${c.ko!.round} 여행 상품 조기 마감. 캐리어 바퀴만 닳았다`, goesOn),
  meme('cm-ko_out-2', 'ko_out', () => `가위바위보도 삼세판인데 승부차기는 왜 한 번만 하냐`, (c) => c.ko?.pens !== undefined),
  meme('cm-ko_out-3', 'ko_out', () => `은메달 녹이면 수저 한 벌은 나온대. 이거 위로 맞지?`, (c) => c.ko?.stage === 'final'),

  meme('cm-heated-1', 'heated', (c) => `${rang(c.opp)} 우리는 엘리베이터에 둘만 탔을 때 그 공기임`),
  meme('cm-heated-2', 'heated', (c) => `${josa(c.opp, '이라/라')}고 치면 자동완성이 알아서 화를 낸다 ㅋㅋ`, metBefore),
  memeRe('cm-heated-3', 'heated', (c) => `ㄴ 이런 사람이 ${c.opp} 선발 명단은 제일 먼저 외우고 있음 ㅋㅋ`, undefined, to('cf-heated', 1, 2, 3, 4, 5)),

  meme('cm-rival-1', 'rival', (c) => `${c.opp}전은 축구가 아니라 명절에 큰집 가는 기분임. 벌써 체함`),
  meme('cm-rival-2', 'rival', () => `라이벌끼리 비기면 둘 다 삐져서 저녁 안 먹음`, drew),
  meme('cm-rival-3', 'rival', (c) => `지금 ${c.opp} 게시판 공기청정기 빨간불 들어옴`, won),
  meme('cm-rival-4', 'rival', (c) => `라이벌전 지는 꿈 꿨다. 세수하고 다시 봤는데도 ${sc(c)}임`, lost),
  memeRe('cm-rival-5', 'rival', (c) => `ㄴ 이 게시판에 ${c.opp} 팬 두 명 숨어 있다. 접속 시간 보면 안다 ㅋㅋ`, undefined, [...to('cf-rival', 1, 2, 3, 4, 5, 6, 7), ...to('ca-rival', 1, 2, 3)]),

  meme('cm-ex_goal-1', 'ex_goal', (c) => `${josa(exOf(c).name, '이/가')} 우리 집 비밀번호 그대로인 거 알고 들어옴`),
  meme('cm-ex_goal-2', 'ex_goal', (c) => `${josa(exOf(c).name, '이/가')} 골로 밀린 퇴직금 받아 감. 명세서도 떼어 갔다`),

  meme('cm-ex_assist-1', 'ex_assist', (c) => `${josa(exOf(c).name, '이/가')} 우리 집 주소를 알아서 배송이 정확했음`, (c) => exOf(c).match!.assists > 0),
  meme('cm-ex_assist-2', 'ex_assist', (c) => `${exOf(c).name} 도움은 우리한테 도움 되는 줄 알았지. 방향이 반대더라`, (c) => exOf(c).match!.assists > 0),

  meme('cm-ex_wall-1', 'ex_wall', (c) => `${exOf(c).name} 온다길래 현관 비번 바꿔놨지. 초인종만 누르다 감`, (c) => !exOf(c).isGk),
  memeRe('cm-ex_wall-2', 'ex_wall', (c) => `ㄴ ${josa(exOf(c).name, '이/가')} 사원증 반납 안 했어도 오늘 문은 안 열렸다`, (c) => !exOf(c).isGk),

  meme('cm-ex_quiet-1', 'ex_quiet', (c) => `${rang(exOf(c).name)} 어색하게 목례함. TV에다 대고 ㅋㅋ`),
  meme('cm-ex_quiet-2', 'ex_quiet', (c) => `${exOf(c).name} 오늘은 출석만 하고 감. 도장은 찍어줬다`, (c) => !exOf(c).isGk && exOf(c).match!.rating < 7.3),

  meme('cm-cup_tie-1', 'cup_tie', (c) => `컵대회는 뱀사다리 게임임. 사다리는 우리가, 뱀은 ${josa(c.opp, '이/가')} 밟았다`, (c) => won(c) && !cupFinal(c)),
  meme('cm-cup_tie-2', 'cup_tie', () => `컵대회 끝. 이제 컵은 컵라면 먹을 때만 본다`, (c) => lost(c)),
  meme('cm-cup_tie-3', 'cup_tie', () => `컵 들었으니까 믹스커피 타 먹자. 인원수대로 물 부어라`, (c) => won(c) && cupFinal(c)),
  memeRe('cm-cup_tie-4', 'cup_tie', () => `ㄴ 컵대회 얘기할 땐 컵 받침부터 깔고 해라`),

  meme('cm-pledge-1', 'pledge', () => `[속보] 감독 답장, 맞춤법 검사에 이어 사실 검사도 통과`, won),
  meme('cm-pledge-2', 'pledge', () => `큰소리 반품 접수됐습니다. 사유: 무승부. 절반만 환불됩니다`, drew),
  meme('cm-pledge-3', 'pledge', () => `[공지] 감독님 문자 요금제 해지 신청 받습니다. 서명은 댓글로`, lost),
  meme('cm-pledge-4', 'pledge', () => `자신감 배송 완료. 승점은 오배송됨. 기사님 돌아와요`, (c) => lost(c) && tabled(c)),
  memeRe('cm-pledge-5', 'pledge', () => `ㄴ 저 말투 그대로 전세금 올려달라는 집주인한테 써먹어야겠다`, won, [...to('cf-pledge', 1, 2, 3), ...to('cr-pledge', 2), ...to('ca-pledge', 2)]),

  meme('cm-loss-8', 'loss', (c) => `[속보] ${c.club} 팬, 축구 끊고 등산 시작. 입구에서 하산`),
  meme('cm-loss-9', 'loss', (c) => `수능 때 한 번호로 찍어도 이것보단 맞았다. 슈팅 ${c.shots}번에 골 ${c.us}개`, (c) => noOwn(c) && c.shots >= 10 && c.us <= 1 && notRouted(c)),
  meme('cm-loss-10', 'loss', () => `우리 팀 사용 후기: 전반까지는 잘 됨. 후반 들어가면 배터리 8%`, (c) => c.halfLead >= 0 && regular(c)),
  meme('cm-loss-11', 'loss', (c) => `롤러코스터는 올라가기라도 하지. ${c.opp}전은 내려가기만 함`, (c) => c.ledBy === 0 && c.trailedBy >= 2),
  meme('cm-loss-12', 'loss', () => `슬픔은 나누면 반이 된다던데 지금 여기 몇 명이냐. 계산 좀 해보게`),
  memeRe('cm-loss-13', 'loss', () => `ㄴ 유니폼은 죄가 없다. 다음에 입을 때 사과해라`, undefined, to('cf-loss', 2, 4)),
  memeRe('cm-loss-14', 'loss', () => `ㄴ 계단으로 가라. 지는 날은 다리라도 튼튼해져야지`, undefined, to('cf-loss', 1)),

  meme('cm-close_loss-7', 'close_loss', () => `당근에 동점골 올라오면 연락 주세요. 직거래 가능, 에누리 없이 삽니다`),
  meme('cm-close_loss-8', 'close_loss', (c) => `간호사: 조금 따끔합니다. ${c.opp}전: 90분 동안 따끔합니다`),
  meme('cm-close_loss-9', 'close_loss', (c) => `${sc(c)}에서 숫자 하나만 덜 넘겼으면 비겼다. 전광판 담당자 어디 있냐`),

  meme('cm-score_draw-8', 'score_draw', () => `조별 과제 결과: 나도 B, 걔도 B. 밤새운 사람만 억울함`),
  meme('cm-score_draw-9', 'score_draw', (c) => `${rang(c.opp)} 당근 거래하러 나갔다가 가격 안 맞아서 인사만 하고 온 경기`),
  meme('cm-score_draw-10', 'score_draw', (c) => `${rang(c.opp)} 노래방 점수가 똑같이 나옴. 둘 다 말없이 마이크 내려놓는 중`),

  meme('cm-draw-1', 'draw', () => `오늘 기분을 이모티콘으로 그리면 눈은 웃는데 입이 일자임`),
  meme('cm-draw-2', 'draw', () => `휴지 딱 한 칸 남은 화장실 같은 결과다. 있긴 있는데 부족함`),
  meme('cm-draw-3', 'draw', () => `무승부 부작용: 하루 종일 말끝마다 '나쁘진 않은데'가 붙음`),
  memeRe('cm-draw-4', 'draw', () => `ㄴ 등산복 입고 자면 산신령이 데리러 온다`, undefined, to('cf-draw', 3)),

  meme('cm-narrow-8', 'narrow', () => `한 골 차 승리 사용법: 1. 창문 닫기 2. 소리 지르기 3. 창문 열기`),
  meme('cm-narrow-9', 'narrow', (c) => `${rang(c.opp)} 줄다리기했는데 우리 쪽으로 딱 한 뼘 넘어옴. 한 뼘도 이긴 거다`),
  memeRe('cm-narrow-10', 'narrow', () => `ㄴ 11%면 많이 남은 거다. 나는 사람이 방전됨`, undefined, to('cf-narrow', 2)),

  meme('cm-win-7', 'win', (c) => `승점 3점 받았으니 문 잠근다. ${josa(c.opp, '은/는')} 조심히 돌아가라`, (c) => tabled(c) && c.venue === 'home'),
  meme('cm-win-8', 'win', () => `지하철에서 혼자 웃었더니 옆자리가 비었다. 이긴 날은 넓게 앉는 거임`),
  meme('cm-win-9', 'win', () => `세탁기 끝나는 멜로디가 오늘은 응원가로 들림`),
  meme('cm-win-10', 'win', (c) => `영수증: ${c.opp}전 1개, 골 ${c.us}개, 목캔디 1통. 거스름돈은 웃음으로 받음`),
  memeRe('cm-win-11', 'win', () => `ㄴ 이삿짐 아저씨들 추가 요금은 안 부르시더냐`, undefined, to('cf-win', 14)),
  memeRe('cm-win-12', 'win', () => `ㄴ 7층 아저씨도 지금 어디다 이 얘기 쓰고 있다`, undefined, to('cf-win', 1)),

  meme('cm-winless-3', 'winless', (c) => `[사람을 찾습니다] 이름 승리, 리그 ${c.winlessRun}경기째 연락 두절. 보신 분은 ${josa(c.club, '으로/로')}`),
  meme('cm-winless-4', 'winless', (c) => `운전면허로 치면 재시험 ${c.winlessRun}번째임. 이쯤 되면 시험관이 이름을 외운다`),
  memeRe('cm-winless-5', 'winless', () => `ㄴ 그 와인은 이제 샐러드에 뿌려라`, undefined, to('cf-winless', 1)),

  meme('cm-heavy_loss-7', 'heavy_loss', (c) => `하이라이트 제목을 ${c.opp} 홍보 영상으로 바꿔라. 우리는 엑스트라로 나옴`),
  meme('cm-heavy_loss-8', 'heavy_loss', () => `우리 수비는 조별 과제 때 잠수 탄 걔들임. 발표는 골키퍼 혼자 함`),
  meme('cm-heavy_loss-9', 'heavy_loss', (c) => `두더지 잡기 게임에서 두더지 역할 맡음. ${c.them}대 맞고 나왔다`),
  memeRe('cm-heavy_loss-10', 'heavy_loss', () => `ㄴ 베란다 모임 정기적으로 하자. 회비는 한숨으로 받는다`, undefined, to('cf-heavy_loss', 2)),

  meme('cm-two_up-6', 'two_up', () => `한 골 차는 월세, 두 골 차는 전세임. 오늘은 발 뻗고 잔다`),
  meme('cm-two_up-7', 'two_up', (c) => `${c.opp}전 구성품: 본품 1골, 사은품 1골, 설명서 없음`, (c) => c.us === 2),
  memeRe('cm-two_up-8', 'two_up', () => `ㄴ 그 세탁기 이제 돌려도 된다. 헹굼까지 이긴 걸로 쳐 줌`, undefined, to('cf-two_up', 1)),

  meme('cm-clean-3', 'clean', (c) => `우리 골대 오늘 휴무였음. ${josa(c.opp, '이/가')} ${c.oppShots}번 두드리다가 안내문 읽고 감`, (c) => c.oppShots >= 5),
  meme('cm-clean-4', 'clean', () => `오늘 우리 실점 칸은 새벽 두 시 윗집임. 너무 조용해서 고맙다`),

  meme('cm-rout-8', 'rout', (c) => `골 알림이 ${c.us}번 와서 폰이 책상 끝까지 혼자 걸어감`),
  meme('cm-rout-9', 'rout', (c) => `${c.opp}전 난이도 쉬움으로 해놓은 사람 누구냐. 덕분에 잘 봤다`),
  memeRe('cm-rout-10', 'rout', (c) => `ㄴ 집주인도 ${c.club} 팬이면 월세 깎아달라고 해봐라`, undefined, to('cf-rout', 2)),

  meme('cm-goalless-7', 'goalless', (c) => `조별 과제 발표인데 첫 장만 있음. 제목: ${c.opp}전, 내용: 없음`),
  meme('cm-goalless-8', 'goalless', () => `오늘 제일 고생한 건 중계 자막이다. 0-0만 90분 들고 서 있었음`),

  meme('cm-europe-8', 'europe', (c) => `챔스 날 알람 이름: 1번 일어나, 2번 진짜 일어나, 3번 ${c.opp}`),
  meme('cm-europe-9', 'europe', (c) => `해외여행 갔는데 옆집 ${josa(c.opp, '을/를')} 만난 기분이다. 여기까지 와서 인사해야 되냐`, neighbour),

  meme('cm-any-1', 'any', () => `한 줄 평 쓰라길래 쓰다 보니 졸업 논문이 됐다. 각주도 달았음`),
  meme('cm-any-2', 'any', () => `축구 보는 날 온 동네 화장실은 하프타임에 제일 바쁘다`),
  meme('cm-any-3', 'any', () => `우리 집 고양이가 매긴 오늘 경기 평점: 하품 두 번`),

  meme('cm-ex_quiet-3', 'ex_quiet', (c) => `${exOf(c).name} 화면에 잡힐 때마다 전 직장 동료 청첩장 받은 표정 됨`),

  meme('cm-cup_tie-5', 'cup_tie', () => `컵대회 날은 찬장에 있는 컵들도 긴장한다. 그릇 살살 내려놔라`),

  meme('cm-loss-15', 'loss', () => `[안내] 오늘 경기는 연습이었습니다. 본경기 일정은 추후 공지`),
  meme('cm-loss-16', 'loss', () => `[한 줄 평] 잔디는 잘 깔려 있었다`),
  meme('cm-close_loss-10', 'close_loss', () => `동점골이랑 통화함. "거의 다 왔어요, 신호 하나만 건너면 돼요" 하고 경기 끝남`),
  meme('cm-heavy_loss-11', 'heavy_loss', (c) => `공 입장에서는 우리 골대가 제일 아늑했을 듯. 오늘만 ${c.them}번 쉬었다 감`),
  meme('cm-heavy_loss-12', 'heavy_loss', (c) => `수비 사용 설명서: 1. 연다. 2. 지켜본다. 3. 골키퍼가 공을 꺼낸다. 오늘 ${c.them}회 반복`),
  meme('cm-loss_run-3', 'loss_run', (c) => `[구인] 승리 요정. 리그 ${c.lossRun}연패로 전임자 ${c.lossRun}명 전원 퇴사`),
  meme('cm-winless-6', 'winless', (c) => `리그 1승 품절. ${c.winlessRun}경기째 재입고 알림만 기다리는 중`),

  meme('cm-run_end-1', 'run_end', (c) => `[찾았습니다] 이름 승리, 리그 ${dry(c) + 1}경기 만에 귀가. 제보해 주신 분들 감사합니다`, won),
  meme('cm-run_end-2', 'run_end', (c) => `[공략] 리그 ${losses(c)}연패 끊는 법: 1. 이긴다. 2. 안 되면 비긴다. 오늘은 2번으로 깸`, drew),
  meme('cm-run_end-3', 'run_end', (c) => `리그 ${lostRun(c)}, 오늘부로 전역했습니다. 배웅은 ${josa(c.opp, '이/가')} 해 줌`, lost),
  memeRe('cm-run_end-4', 'run_end', () => `ㄴ 다시 1부터 세면 됨. 손가락은 아직 열 개다`, (c) => lost(c) && c.left >= 1, [...to('ca-run_end', 3), ...to('cf-run_end', 4)]),

  meme('cm-press_word-1', 'press_word', (c) => `[알림] 경기 전 감독 인터뷰 기사에 한 줄이 추가됐습니다. "${c.opp}전 ${sc(c)}"`, lost),
  meme('cm-press_word-2', 'press_word', () => `기자한테 세게 말하고 비김. 맵다고 해서 시켰는데 하나도 안 매운 떡볶이 같은 날`, drew),
];
