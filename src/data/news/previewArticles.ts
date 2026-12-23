import type { RivalryMomentKind } from '../../types/rivalry';
import type { StoryArticle, StoryExPlayer, StoryMemory, StoryPreview, StoryRivalry } from '../../types/storyContext';
import { josa, josaOf } from '../../utils/josa';
import { at, tight } from './cues';
import { nth, times, whenLeft } from './rivalryArticles';

const rv = (c: StoryPreview): StoryRivalry => c.rivalry!;
const isStage = (c: StoryPreview, stage: 2 | 3): boolean => c.rivalry?.stage === stage && c.rivalry.p >= 1;
const record = (r: StoryRivalry): string =>
  [r.w > 0 && `${r.w}승`, r.d > 0 && `${r.d}무`, r.l > 0 && `${r.l}패`].filter(Boolean).join(' ');
/** '지난 시즌 22라운드' */
const lastTime = (c: StoryPreview): string => `${rv(c).prev!.when} ${rv(c).prev!.stage}`;
const lastScore = (c: StoryPreview): string => tight(rv(c).prev!.score);
/** A shoot-out settled the last meeting: a level score then says nothing about who smiled */
const shotOut = (c: StoryPreview, settled: 'won' | 'lost'): boolean =>
  (c.rivalry?.stage ?? 0) >= 2 && rv(c).p >= 1 && rv(c).prev?.pens !== undefined && rv(c).prev!.settled === settled;
const tookIt = (c: StoryPreview): string => (rv(c).prev!.stage.endsWith(' 결승') ? '우승했습니다' : '올라갔습니다');
const memoryIs = (c: StoryPreview, ...kinds: RivalryMomentKind[]): boolean =>
  c.rivalry?.memory !== undefined && kinds.includes(c.rivalry.memory.kind);
const mem = (c: StoryPreview): StoryMemory => rv(c).memory!;
/** Wins since the remembered day, ours and theirs; undefined when nobody counted */
const sinceW = (c: StoryPreview): number | undefined => c.rivalry?.memory?.sinceW;
const sinceL = (c: StoryPreview): number | undefined => c.rivalry?.memory?.sinceL;
/** They have taken something off us: a side we have always beaten makes nobody uneasy */
const hasBite = (c: StoryPreview): boolean => rv(c).l + rv(c).d > 0;
/** The cup or Champions League tie of this season with the coming opponent */
const metInCup = (c: StoryPreview, ...kinds: RivalryMomentKind[]): boolean => {
  const stage = c.rivalry?.stage ?? 0;
  const isOwnStory = stage >= 2 || (stage === 1 && !c.duel && c.exPlayers.length === 0);
  return isOwnStory && memoryIs(c, ...kinds) && mem(c).when === '이번 시즌' && mem(c).stage !== undefined;
};
const cupWord = (c: StoryPreview): string => (mem(c).stage!.startsWith('UCL') ? 'UCL' : '컵');
const gap = (c: StoryPreview): number => Math.abs(c.points - c.oppPoints);

const hasEx = (c: StoryPreview): boolean => c.exPlayers.length > 0;
const ex = (c: StoryPreview): StoryExPlayer => c.exPlayers[0];
/** '62경기 14골'; a player who never scored for us gets his matches only */
const lineOf = (e: StoryExPlayer): string => (e.goals > 0 ? `${e.apps}경기 ${e.goals}골` : `${e.apps}경기`);

/** v13.1.0 what the papers write the round before a match that means more than the others. Entries are only ever added at the end. */
export const PREVIEW_ARTICLES: readonly StoryArticle<StoryPreview>[] = [
  /* ------------------------------------------------------------------ 숙적 */
  {
    id: 'pv-foe-1',
    fits: (c) => isStage(c, 3) && rv(c).prev?.result === 'L' && rv(c).prev!.settled !== 'won',
    headline: (c) => `다음은 숙적 ${c.opp}, 지난번엔 ${josa(lastScore(c), '으로/로')} 졌다`,
    body: (c) =>
      `${c.round}라운드 상대가 ${c.opp}입니다. ${josa(c.club, '은/는')} 마지막 맞대결이던 ${lastTime(c)}에서 졌고, 이번에는 ${c.venue === 'home' ? '안방에서' : '원정에서'} 되갚을 기회를 얻었습니다.`,
    comments: () => [
      { text: `그날 회식 잡혔는데 부장한테 집안 행사 있다고 함` },
      { text: `ㄴ 틀린 말은 아니네. 우리 집에서도 제일 큰 행사임`, isReply: true },
      { text: `지난번 스코어 배경화면으로 해놨다. 이기면 바꾼다` },
    ],
  },
  {
    id: 'pv-foe-2',
    fits: (c) => isStage(c, 3) && rv(c).prev?.result === 'W' && rv(c).prev!.settled !== 'lost',
    headline: (c) => `숙적 ${c.opp}전, 지난번 승자는 ${c.club}`,
    body: (c) =>
      `두 팀이 가장 최근에 만난 ${lastTime(c)}에서는 ${josa(c.club, '이/가')} ${josa(lastScore(c), '으로/로')} 이겼습니다. 지금까지 전적은 ${record(rv(c))}, ${c.round}라운드에서 한 경기가 더해집니다.`,
    comments: () => [
      { text: `지난번 하이라이트 오늘만 네 번 봤다. 경기 전까지 열 번 채움` },
      { text: `이긴 다음이 제일 무섭다니까. 치킨은 끝나고 시킬 거임` },
      { text: `ㄴ 끝나고 누르면 한 시간 걸림. 전반 끝나자마자 눌러라`, isReply: true },
    ],
  },
  {
    id: 'pv-foe-3',
    fits: (c) => isStage(c, 3) && rv(c).w >= 1 && rv(c).w === rv(c).l,
    headline: (c) => `이긴 횟수까지 똑같은 숙적, 다시 ${c.opp}`,
    body: (c) =>
      `${josa(c.club, '과/와')} ${josa(c.opp, '은/는')} 지금까지 서로를 ${times(rv(c).w)}씩 이겼습니다. ${c.round}라운드에서 이기는 팀이 맞대결 승수에서 앞서게 됩니다.`,
    comments: (c) => [
      { text: `회사에 ${c.opp} 팬 한 명 있는데 서로 말 안 한 지 일주일째` },
      { text: `ㄴ 이긴 다음 날 그 사람 책상에 커피 한 잔 올려두고 와라`, isReply: true },
    ],
  },
  {
    id: 'pv-foe-4',
    fits: (c) => isStage(c, 3) && hasBite(c) && rv(c).w > rv(c).l,
    headline: (c) => `전적은 ${record(rv(c))}, 그래도 편하지 않은 ${c.opp}`,
    body: (c) =>
      `${c.opp}전에서 이긴 횟수가 진 횟수보다 ${times(rv(c).w - rv(c).l)} 많습니다. ${josa(c.club, '이/가')} ${c.round}라운드까지 이기면 숙적과의 차이는 더 벌어집니다.`,
    comments: () => [
      { text: `전적 앞서는 거 의미 없다. 이 경기는 매번 0부터임` },
      { text: `알람 세 개 맞춰놨다. 하나는 경기 시작, 둘은 불안해서` },
    ],
  },
  {
    id: 'pv-foe-5',
    fits: (c) => isStage(c, 3) && rv(c).w < rv(c).l,
    headline: (c) => `밀린 전적 ${record(rv(c))}, ${c.round}라운드에서 줄일까`,
    body: (c) =>
      `숙적 ${josa(c.opp, '을/를')} 상대로 ${josa(c.club, '은/는')} 이긴 날보다 진 날이 많습니다. ${rv(c).l - rv(c).w === 1 ? '이번에 이기면 이긴 횟수와 진 횟수가 같아집니다' : '한 경기로 다 갚을 수는 없어도 시작은 할 수 있습니다'}.`,
    comments: (c) => [
      { text: `${c.opp}한테 지면 다음 날 단톡방 못 들어감. 제발` },
      { text: `ㄴ 난 이미 알림 껐다. 이기면 켤 거임`, isReply: true },
      { text: `매번 이번엔 다르다고 했는데 이번엔 진짜 다르다고 쓰러 왔음` },
    ],
  },
  {
    id: 'pv-foe-6',
    fits: (c) => isStage(c, 3) && memoryIs(c, 'ko_loss', 'final_loss') && mem(c).stage !== undefined && mem(c).score !== undefined,
    headline: (c) => `${josa(c.club, '을/를')} 울렸던 ${c.opp}, 리그에서 다시 만난다`,
    body: (c) => {
      const { when, stage, score, kind } = mem(c);
      const [us, them] = score!.split(' - ').map(Number);
      const deed =
        kind === 'final_loss'
          ? `${stage}${us === them ? ' 승부차기' : ''}에서 우승컵을 가져간`
          : `${stage}에서 ${josa(c.club, '을/를')} 떨어뜨린`;
      return `${when} ${deed} 팀이 ${c.round}라운드 상대입니다. ${us < them ? `그날 스코어는 ${tight(score!)}, ` : ''}이번에는 리그에서 만납니다.`;
    },
    comments: (c) => [
      { text: `${mem(c).kind === 'final_loss' ? '그 결승 끝난 날' : '그 탈락한 날'} 막차에서 유니폼 위에 점퍼 잠그고 온 기억이 난다` },
      { text: mem(c).cupHome ? `그 컵은 그 뒤에 우리도 들었다. 그래도 얘네만 보면 그날이 먼저 생각남` : `리그에서 이겨도 그건 안 돌아온다. 그래도 이겨라` },
      { text: mem(c).cupHome ? `ㄴ 이기면 그것도 좀 옅어질 듯` : `ㄴ 안 돌아오는 거 아는데 이기면 잠은 잘 올 듯`, isReply: true },
    ],
  },
  {
    id: 'pv-foe-7',
    fits: (c) => isStage(c, 3) && rv(c).managerKnown,
    headline: (c) => `${c.manager} 대 ${rv(c).manager}, ${c.round}라운드의 두 벤치`,
    body: (c) =>
      `두 감독의 팀은 지금까지 ${times(rv(c).p)} 붙었고 전적은 ${record(rv(c))}입니다. 숙적이라 불리는 사이니 악수는 경기 전에 해 두는 편이 낫겠습니다.`,
    comments: () => [
      { text: `우리 감독 그날 넥타이 뭐 매는지부터 본다` },
      { text: `벤치 카메라만 90분 따로 틀어줬으면 좋겠음` },
      { text: `ㄴ 난 돈 내고라도 봄. 태블릿 하나 더 꺼내면 됨`, isReply: true },
    ],
  },
  {
    id: 'pv-foe-8',
    fits: (c) => isStage(c, 3) && rv(c).p >= 2 && rv(c).gf >= 1 && rv(c).ga >= 1,
    headline: (c) => `넣은 골 ${rv(c).gf}, 내준 골 ${rv(c).ga}… 숙적 ${josa(c.opp, '과/와')} 또 만난다`,
    body: (c) =>
      `지금까지 맞대결 ${rv(c).p}경기에서 ${josa(c.club, '은/는')} ${rv(c).gf > rv(c).ga ? '내준 골보다 넣은 골이 많았습니다' : rv(c).gf < rv(c).ga ? '넣은 골보다 내준 골이 많았습니다' : '넣은 만큼 내줬습니다'}. ${c.round}라운드에서 이 숫자가 또 바뀔 수 있습니다.`,
    comments: () => [
      { text: `골득실까지 세어 보는 상대는 얘네밖에 없다` },
      { text: `ㄴ 냉장고에 표 붙여놨음. 엄마가 무슨 가계부냐고 물어봄`, isReply: true },
    ],
  },
  {
    id: 'pv-foe-9',
    fits: (c) => isStage(c, 3) && c.venue === 'home',
    headline: (c) => `숙적 ${josa(c.opp, '이/가')} 온다, ${c.round}라운드 ${c.club} 안방`,
    body: (c) =>
      `이번에는 ${josa(c.opp, '이/가')} 손님입니다. 지금까지 ${times(rv(c).p)} 만났고, ${c.club} 팬들이 빈손으로 돌려보내고 싶은 상대입니다.`,
    comments: (c) => [
      { text: `우리 집에 ${c.opp} 유니폼 들어오는 날. 현관에 소금 뿌리고 감` },
      { text: `직관 가는 사람 목캔디 챙겨라. 난 저번에 이틀 말 못 함` },
      { text: `ㄴ 편의점에서 두 통 사놨다. 만나면 하나 줌`, isReply: true },
    ],
  },
  {
    id: 'pv-foe-10',
    fits: (c) => isStage(c, 3) && c.venue === 'away',
    headline: (c) => `숙적의 구장으로 간다, ${c.round}라운드 ${c.opp}전`,
    body: (c) =>
      `${josa(c.club, '이/가')} 이번에는 손님입니다. 지금까지 ${times(rv(c).p)} 만나 전적은 ${record(rv(c))}, ${c.round}라운드 경기는 ${c.opp}의 구장에서 열립니다.`,
    comments: () => [
      { text: `원정 가는 형들 존경한다. 난 소파에서 크게 부를게` },
      { text: `ㄴ 소파도 원정석이라고 생각하고 90분 서서 봐라`, isReply: true },
    ],
  },

  /* ------------------------------------------------------------------ 라이벌 */
  {
    id: 'pv-rival-1',
    fits: (c) => isStage(c, 2) && rv(c).p >= 2,
    headline: (c) => `라이벌 ${josa(c.opp, '과/와')} ${nth(rv(c).p + 1)} 만남`,
    body: (c) =>
      `${c.round}라운드에 다시 붙습니다. 앞선 ${rv(c).p}경기의 전적은 ${record(rv(c))}, ${rv(c).w === rv(c).l ? '어느 쪽도 앞서지 못했습니다' : `${josa(rv(c).w > rv(c).l ? c.club : c.opp, '이/가')} 앞서 있습니다`}.`,
    comments: (c) => [
      { text: `언제부터 이 팀이 이렇게 신경 쓰였냐 ㅋㅋ` },
      { text: rv(c).prev?.result === 'L' ? `ㄴ 저번 경기 보고 리모컨 던진 날부터` : `ㄴ 저쪽 팬이랑 댓글로 새벽까지 싸운 날부터`, isReply: true },
      { text: `캘린더에 빨간색으로 적어놨는데 와이프가 기념일이냐고 함` },
    ],
  },
  {
    id: 'pv-rival-2',
    fits: (c) => isStage(c, 2) && rv(c).prev?.result === 'D' && rv(c).prev!.settled === undefined,
    headline: (c) => `지난번엔 승부를 못 냈다, 다시 ${c.opp}`,
    body: (c) =>
      `${lastTime(c)}의 맞대결은 ${josa(lastScore(c), '으로/로')} 끝났습니다. 그때 내지 못한 승부를 ${c.round}라운드에서 다시 가립니다.`,
    comments: () => [
      { text: `비긴 경기가 제일 찝찝함. 양치하다가도 생각남` },
      { text: `이번엔 제발 결판 좀 내자. 비기면 이불 또 찬다` },
    ],
  },
  {
    id: 'pv-rival-3',
    fits: (c) => isStage(c, 2) && rv(c).prev?.result === 'L' && rv(c).prev!.settled !== 'won',
    headline: (c) => `갚을 날짜가 나왔다, ${c.round}라운드 ${c.opp}전`,
    body: (c) =>
      `${josa(c.club, '은/는')} ${lastTime(c)}에서 라이벌 ${c.opp}에 ${josa(lastScore(c), '으로/로')} 졌습니다. ${c.round}라운드는 그 뒤로 두 팀이 처음 만나는 경기입니다.`,
    comments: () => [
      { text: `그날 이후로 저쪽 엠블럼만 봐도 밥맛 떨어짐` },
      { text: `ㄴ 다이어트 성공 후기 잘 봤다`, isReply: true },
      { text: `이기면 회사 사람들한테 커피 쏜다. 캡처해라` },
    ],
  },
  {
    id: 'pv-rival-4',
    fits: (c) => isStage(c, 2) && hasBite(c) && rv(c).prev?.result === 'W' && rv(c).prev!.settled !== 'lost',
    headline: (c) => `이겨 본 라이벌이 더 조심스럽다, ${c.opp}전`,
    body: (c) =>
      `${c.club} 팬들은 ${lastTime(c)}의 ${lastScore(c)} 승리를 아직 자랑합니다. ${c.round}라운드에는 ${josa(c.opp, '이/가')} 그 자랑을 끝내러 나옵니다.`,
    comments: (c) => [
      { text: `저번에 이기고 친구한테 사진 스무 장 보냈는데 이번에 지면 큰일 남` },
      { text: `ㄴ 차단당하기 전에 한 번 더 이기면 됨`, isReply: true },
      { text: `${c.opp} 팬인데 저번 거 잊었다고 하면 거짓말이지` },
    ],
  },
  {
    id: 'pv-rival-5',
    fits: (c) => isStage(c, 2) && rv(c).streak <= -2,
    headline: (c) => `${c.opp}전 ${-rv(c).streak}연패, 이번에는 끊을까`,
    body: (c) =>
      `${c.opp}에 ${times(-rv(c).streak)} 내리 진 ${josa(c.club, '이/가')} ${c.round}라운드에 다시 같은 상대를 만납니다. 이번에도 지면 ${times(1 - rv(c).streak)} 연속입니다.`,
    comments: () => [
      { text: `또 지면 나 진짜 야구 본다` },
      { text: `ㄴ 저번에도 그 말 했음. 글 저장돼 있다`, isReply: true },
    ],
  },
  {
    id: 'pv-rival-6',
    fits: (c) => isStage(c, 2) && hasBite(c) && rv(c).streak >= 2,
    headline: (c) => `${c.opp} 상대 ${rv(c).streak}연승, 이번에도 통할까`,
    body: (c) =>
      `최근 맞대결 ${times(rv(c).streak)}은 ${josa(c.club, '이/가')} 다 이겼습니다. ${c.round}라운드에서도 이기면 ${josa(c.opp, '으로/로')}서는 라이벌이라는 말이 민망해집니다.`,
    comments: () => [
      { text: `이런 거 쓰면 꼭 진다. 글 내려라` },
      { text: `ㄴ 징크스 같은 거 안 믿는다면서 양말은 왜 그거 신고 봄`, isReply: true },
      { text: `연승은 숫자고 이번 경기는 이번 경기임. 이불 속에서 떨고 있다` },
    ],
  },
  {
    id: 'pv-rival-7',
    fits: (c) => isStage(c, 2) && memoryIs(c, 'late_win', 'late_loss') && mem(c).minute !== undefined && mem(c).stage !== undefined,
    headline: (c) => `${at(mem(c).minute!)}까지 자리를 뜨지 말 것, ${c.opp}전`,
    body: (c) =>
      `${mem(c).when} ${mem(c).stage} 맞대결은 ${at(mem(c).minute!)} 골로 갈렸습니다. 그날 ${mem(c).kind === 'late_win' ? '웃은' : '운'} 쪽은 ${c.club}, 이번 ${c.round}라운드도 끝날 때까지 모릅니다.`,
    comments: () => [
      { text: `이 대진은 화장실도 추가시간 끝나고 가야 됨` },
      { text: `스마트워치가 저번에 운동 중이냐고 물어봤다. 앉아 있었는데` },
      { text: `ㄴ 심박수 캡처 올려라. 나랑 비교하자`, isReply: true },
    ],
  },
  {
    id: 'pv-rival-8',
    fits: (c) => isStage(c, 2) && memoryIs(c, 'betrayal', 'hijack') && mem(c).player !== undefined,
    headline: (c) => `${mem(c).player} 이름이 또 나올 경기, ${c.round}라운드 ${c.opp}전`,
    body: (c) =>
      mem(c).kind === 'betrayal'
        ? `${mem(c).when} ${josa(mem(c).player!, '이/가')} ${josa(c.club, '을/를')} 떠나 곧장 간 팀이 ${c.opp}입니다. 이적은 끝난 일이지만 팬들의 기억까지 끝난 것은 아닙니다.`
        : `${josa(c.club, '이/가')} 거의 데려왔던 ${josa(mem(c).player!, '을/를')} ${mem(c).when} ${josa(c.opp, '이/가')} 가로챘습니다. 이적 시장에서 부딪힌 두 팀이 이번에는 그라운드에서 만납니다.`,
    comments: (c) => [
      { text: `${mem(c).player} 얘기 그만하자면서 다들 그 얘기만 함` },
      { text: `ㄴ 택시 기사님도 아시더라. 내릴 때까지 그 얘기 함`, isReply: true },
      { text: `그 기사 뜬 날 휴대폰 껐다 켰다 세 번 함. 오보인 줄 알고` },
    ],
  },
  {
    id: 'pv-rival-9',
    fits: (c) => isStage(c, 2) && Math.abs(c.rank - c.oppRank) <= 3 && gap(c) <= 9,
    headline: (c) => `${c.rank}위와 ${c.oppRank}위의 라이벌전`,
    body: (c) =>
      `${josa(c.club, '과/와')} ${josa(c.opp, '은/는')} 순위표에서도 가까이 있습니다. 승점은 ${c.points}점과 ${c.oppPoints}점, ${gap(c) <= 2 ? `${c.round}라운드 결과에 따라 순위가 뒤집힐 수 있습니다` : `${c.round}라운드 맞대결로 그 간격이 달라질 수 있습니다`}.`,
    comments: () => [
      { text: `순위표 새로고침 하다가 배터리 다 닳았다` },
      { text: `이기면 순위도 기분도 다 오르는데 지면 월요일부터 큰일임` },
    ],
  },
  {
    id: 'pv-rival-10',
    fits: (c) => isStage(c, 2) && memoryIs(c, 'heavy_win', 'heavy_loss') && mem(c).score !== undefined && mem(c).stage !== undefined,
    headline: (c) => `${josa(tight(mem(c).score!), '이/가')} 나왔던 대진, 다시 ${c.opp}`,
    body: (c) => {
      const isOurs = mem(c).kind === 'heavy_win';
      const [winner, loser] = isOurs ? [c.club, c.opp] : [c.opp, c.club];
      const isOpen = (isOurs ? sinceL(c) : sinceW(c)) === 0;
      return `${mem(c).when} ${mem(c).stage}에서는 ${josa(winner, '이/가')} 크게 이겼습니다. ${
        isOpen ? `${c.round}라운드에는 ${josa(loser, '이/가')} 그 패배를 갚으러 나옵니다` : `${c.round}라운드에 두 팀이 다시 만납니다`
      }.`;
    },
    comments: () => [
      { text: `그 경기 티켓 아직도 지갑에 있음. 부적인지 저주인지 모르겠다` },
      { text: `ㄴ 이번에 이기면 부적, 지면 저주로 하자`, isReply: true },
    ],
  },

  /* ------------------------------------------------------------------ one prize for two */
  {
    id: 'pv-duel-title-1',
    fits: (c) => c.duel === 'title' && c.rank <= 3 && c.oppRank <= 3,
    headline: (c) => `${c.rank}위 대 ${c.oppRank}위, ${c.round}라운드의 우승 경쟁 맞대결`,
    body: (c) =>
      `승점 ${c.points}점의 ${josa(c.club, '과/와')} 승점 ${c.oppPoints}점의 ${josa(c.opp, '이/가')} 만납니다. 이기는 팀은 3점을 얻고 우승 경쟁 상대의 승점까지 묶어 둡니다.`,
    comments: () => [
      { text: `이 경기 때문에 소개팅 미뤘다. 후회 안 함` },
      { text: `ㄴ 상대방이 후회 안 할 듯 ㅋㅋ`, isReply: true },
      { text: `우승하는 시즌에는 꼭 이런 경기를 잡고 가더라` },
    ],
  },
  {
    id: 'pv-duel-title-2',
    fits: (c) => c.duel === 'title' && gap(c) >= 1 && gap(c) <= 3,
    headline: (c) => `승점 차 ${gap(c)}점, ${c.round}라운드에 ${josa(c.opp, '과/와')} 직접 만난다`,
    body: (c) =>
      `두 팀의 승점은 ${c.points}점과 ${c.oppPoints}점입니다. 우승 경쟁을 하는 두 팀에게는 맞대결 한 번으로 ${gap(c) <= 2 ? '순위가 뒤집힐' : '승점이 같아질'} 수도 있는 거리입니다.`,
    comments: () => [
      { text: `경우의 수 적다가 볼펜 다 씀. 그냥 이기면 되잖아` },
      { text: `도서관에서 순위표 보다가 옆 사람이랑 눈 마주쳤는데 그 사람도 보고 있더라` },
    ],
  },
  {
    id: 'pv-duel-title-3',
    fits: (c) => c.duel === 'title' && Math.min(c.rank, c.oppRank) === 1 && c.left >= 1 && c.left <= 10,
    headline: (c) => `끝이 보이는 우승 경쟁, 상대는 ${c.opp}`,
    body: (c) =>
      `${c.round}라운드가 지나면 리그에는 ${c.left}경기만 남습니다. 그 전에 ${c.rank}위 ${josa(c.club, '이/가')} ${c.oppRank}위 ${josa(c.opp, '을/를')} 직접 상대합니다.`,
    comments: () => [
      { text: `시즌 막판에 이런 일정 짠 사람 누구냐. 내 수명 어쩔 거임` },
      { text: `ㄴ 우황청심환 공동구매 간다. 댓글로 수량 적어라`, isReply: true },
    ],
  },
  {
    id: 'pv-duel-title-4',
    fits: (c) => c.duel === 'title' && c.round >= 10 && c.venue === 'home',
    headline: (c) => `우승 경쟁자를 집으로 부른다, ${c.round}라운드 ${c.opp}전`,
    body: (c) =>
      `${c.oppRank}위 ${josa(c.opp, '이/가')} ${c.club} 안방을 찾습니다. 우승을 다투는 두 팀이라 이기면 상대를 그만큼 밀어낼 수 있습니다.`,
    comments: () => [
      { text: `반차 결재 올리는데 사유에 '리그 우승'이라고 쓸 뻔` },
      { text: `ㄴ 과장님이 저쪽 팬이면 반려각`, isReply: true },
      { text: `오늘부터 엘리베이터에서도 응원가 흥얼거린다` },
    ],
  },
  {
    id: 'pv-duel-top4-1',
    fits: (c) => c.duel === 'top4' && c.rank >= 2 && c.rank <= 4,
    headline: (c) => `4위 안을 지켜라, ${c.oppRank}위 ${josa(c.opp, '과/와')} 맞대결`,
    body: (c) =>
      `${
        c.oppRank >= 3
          ? `챔피언스리그로 가는 네 자리를 함께 노리는 ${josa(c.opp, '이/가')} ${c.round}라운드 상대입니다`
          : `${c.round}라운드 상대는 더 위에 있는 ${c.opp}입니다`
      }. ${josa(c.club, '은/는')} 지금 ${c.rank}위, 승점은 ${c.points}점입니다.`,
    comments: () => [
      { text: `챔스 노래 벨소리로 해놨는데 바꾸기 싫다. 이겨라` },
      { text: `4위 밑으로 내려가는 순간 순위표 보는 재미가 사라짐` },
      { text: `ㄴ 재미로 보냐 난 소화제 먹고 본다`, isReply: true },
    ],
  },
  {
    id: 'pv-duel-top4-2',
    fits: (c) => c.duel === 'top4' && c.rank > 4 && (c.oppRank >= 3 || gap(c) >= 1),
    headline: (c) =>
      c.oppRank <= 4
        ? `${c.rank}위에서 올려다본 ${c.oppRank === 1 ? '선두' : `${c.oppRank}위`}, 상대는 ${c.opp}`
        : `4위 자리를 함께 노리는 ${josa(c.opp, '과/와')} ${c.round}라운드에 만난다`,
    body: (c) =>
      `${c.club}의 승점은 ${c.points}점, ${c.oppRank}위 ${josa(c.opp, '은/는')} ${c.oppPoints}점입니다. ${
        c.oppRank >= 3
          ? '4위 싸움을 하는 팀을 직접 만나는 날은 시즌에 몇 번 오지 않습니다'
          : gap(c) <= 3
            ? '한 경기로 따라잡을 수 있는 차이입니다'
            : `이기면 그 차이가 ${gap(c) - 3}점으로 줄어듭니다`
      }.`,
    comments: () => [
      { text: `이런 경기 잡으면 두 계단씩 올라가는 기분임` },
      { text: `ㄴ 지면 지하 주차장까지 내려가는 기분이고`, isReply: true },
      { text: `조기축구 회장님이 이날은 경기 안 잡는대. 다 같이 본다고` },
    ],
  },
  {
    id: 'pv-duel-top4-3',
    fits: (c) => c.duel === 'top4' && gap(c) <= 3 && c.rank >= 2 && c.oppRank >= 3,
    headline: (c) => `${gap(c) === 0 ? '승점까지 똑같다' : `승점 차 ${gap(c)}점`}, 4위 싸움 상대 ${c.opp}`,
    body: (c) =>
      `${josa(c.club, '과/와')} ${josa(c.opp, '은/는')} 같은 자리를 놓고 뛰는 중입니다. ${c.round}라운드에서 이기는 쪽은 순위표를 보며 한 주를 보내고, 지는 쪽은 한동안 덮어 두게 됩니다.`,
    comments: () => [
      { text: `남의 팀 경기 결과까지 확인하는 삶 피곤하다` },
      { text: `지하철에서 이 팀 경기 계산하다가 두 정거장 지나침` },
    ],
  },
  {
    id: 'pv-duel-low-1',
    fits: (c) => c.duel === 'relegation',
    headline: (c) => `순위표 아래쪽의 큰 경기, ${c.rank}위와 ${c.oppRank}위가 만난다`,
    body: (c) =>
      `${josa(c.club, '과/와')} ${josa(c.opp, '은/는')} 나란히 강등권 근처에 있습니다. ${c.round}라운드에서 이기면 3점을 얻고, 같이 버티는 경쟁 상대의 승점도 묶어 둡니다.`,
    comments: () => [
      { text: `순위표를 거꾸로 들고 보면 우리가 상위권이다` },
      { text: `ㄴ 폰 돌려봤는데 화면이 같이 돌아감 ㅠㅠ`, isReply: true },
      { text: `예쁘게 이길 생각 말고 그냥 이기자. 한 골이면 됨` },
    ],
  },
  {
    id: 'pv-duel-low-2',
    fits: (c) => c.duel === 'relegation' && gap(c) <= 3,
    headline: (c) => `${josa(c.opp, '과/와')} 승점 ${gap(c) === 0 ? '동률' : `${gap(c)}점 차`}, 비기는 것도 아까운 날`,
    body: (c) =>
      `승점 ${c.points}점의 ${josa(c.club, '이/가')} ${c.round}라운드에 승점 ${c.oppPoints}점의 ${josa(c.opp, '을/를')} 만납니다. 하위권 순위는 이런 맞대결 하나로 바뀝니다.`,
    comments: () => [
      { text: `저금통 뜯어서 치킨 시킨다. 이런 날은 먹으면서 버텨야 됨` },
      { text: `이날만큼은 무승부도 안 받는다. 무조건 세 점` },
      { text: `ㄴ 난 받을래… 심장이 작아서`, isReply: true },
    ],
  },

  /* ------------------------------------------------------------------ an old pupil on the other side */
  {
    id: 'pv-ex-1',
    fits: (c) => hasEx(c) && ex(c).via === 'sell' && ex(c).feeM !== undefined,
    headline: (c) => `€${ex(c).feeM}M에 보낸 ${ex(c).name}, ${c.round}라운드에 만난다`,
    body: (c) =>
      `${whenLeft(ex(c))} ${josa(c.club, '을/를')} 떠난 ${josa(ex(c).name, '은/는')} 지금 ${c.opp} 선수입니다. ${c.club}에서 남긴 기록은 ${lineOf(ex(c))}입니다.`,
    comments: (c) => [
      { text: `${ex(c).name} 등번호 유니폼 옷장에 있는데 입고 가면 혼나냐` },
      { text: `ㄴ 뒤집어 입고 가라. 나도 그럴 거임`, isReply: true },
      { text: `그 돈으로 누구 샀더라… 갑자기 배 아프네` },
    ],
  },
  {
    id: 'pv-ex-2',
    fits: (c) => hasEx(c) && ex(c).via === 'release',
    headline: (c) => `내보냈던 ${ex(c).name}, 이번엔 ${c.opp} 선수로`,
    body: (c) =>
      `${josa(c.club, '이/가')} ${whenLeft(ex(c))} 계약을 정리한 선수가 ${c.round}라운드 상대 명단에 있습니다. ${josa(lineOf(ex(c)), '을/를')} 함께한 사이인데 이제는 ${ex(c).isGk ? '그가 지키는 골문을 뚫어야' : '막아야'} 합니다.`,
    comments: (c) => [
      { text: ex(c).isGk ? `방출한 골키퍼한테 막히는 거 전 여친 결혼식 사회 보는 느낌임` : `방출한 선수한테 골 먹는 거 전 여친 결혼식 사회 보는 느낌임` },
      { text: `ㄴ 축의금도 내고 온 느낌`, isReply: true },
      { text: `쫓아낸 쪽이 먼저 인사는 해라` },
    ],
  },
  {
    id: 'pv-ex-3',
    fits: (c) => hasEx(c) && ex(c).via === 'expire',
    headline: (c) => `계약 끝나고 떠난 ${ex(c).name}, 친정 앞에 선다`,
    body: (c) =>
      `${whenLeft(ex(c))} 재계약 없이 ${josa(c.club, '을/를')} 나간 ${ex(c).name}입니다. 다음 상대 ${c.opp}에서 뛰고 있으니 못다 한 인사는 ${c.round}라운드에 할 수 있습니다.`,
    comments: (c) => [
      { text: `재계약 좀 해주지. 도장 하나 찍는 게 그렇게 어려웠나` },
      { text: ex(c).isGk ? `공짜로 보냈는데 우리 슛까지 다 막으면 두 배로 아픔` : `공짜로 보내고 공으로 맞으면 두 배로 아픔` },
    ],
  },
  {
    id: 'pv-ex-4',
    fits: (c) => hasEx(c) && ex(c).homegrown,
    headline: (c) => `아카데미가 키운 ${ex(c).name}, 이번엔 상대 팀에서`,
    body: (c) =>
      `${josa(ex(c).name, '은/는')} ${c.club} 유스에서 자라 1군까지 올라온 선수입니다. ${c.round}라운드에는 ${c.opp} 유니폼을 입고 자기를 키운 팀을 만납니다.`,
    comments: (c) => [
      { text: `${ex(c).name} 유스 때부터 본 사람으로서 아직 '우리 애' 소리 나옴` },
      { text: ex(c).isGk ? `ㄴ 우리 애가 우리 슛 막으면 용돈 끊는다` : `ㄴ 우리 애가 우리한테 골 넣으면 용돈 끊는다`, isReply: true },
      { text: `그날은 박수 한 번만 치고 90분 동안 모른 척할 거임` },
    ],
  },
  {
    id: 'pv-ex-5',
    fits: (c) => hasEx(c) && ex(c).wonWithUs,
    headline: (c) => `우승 사진에 있던 ${ex(c).name}, 다음 상대는 그의 팀`,
    body: (c) =>
      `${josa(c.club, '이/가')} 트로피를 들던 시즌, ${josa(ex(c).name, '은/는')} 같은 라커룸에 있었습니다. ${whenLeft(ex(c))} 떠난 그가 ${c.round}라운드에 ${c.opp} 선수로 나올 수 있습니다.`,
    comments: (c) => [
      { text: `우승 때 찍은 단체 사진 아직 거실에 걸려 있는데 묘하다` },
      { text: `이 선수한테는 야유 못 하겠음. 고마운 게 더 많아서` },
      { text: ex(c).isGk ? `ㄴ 우리 슛 막기 전까지만이다` : `ㄴ 골 넣기 전까지만이다`, isReply: true },
    ],
  },
  {
    id: 'pv-ex-6',
    fits: (c) => hasEx(c) && !ex(c).isGk && ex(c).goals >= 5,
    headline: (c) => `${c.club}에서 ${ex(c).goals}골, ${josa(ex(c).name, '을/를')} 막아야 한다`,
    body: (c) =>
      `${ex(c).apps}경기를 뛰며 골을 넣어 주던 선수가 이제는 막을 상대입니다. ${c.round}라운드에는 ${c.opp} 유니폼을 입고 나올 수 있습니다.`,
    comments: (c) => [
      { text: `${ex(c).name} 어느 발로 차는지 우리가 제일 잘 알잖아` },
      { text: `ㄴ 아는 거랑 막는 거랑 다르다는 걸 이번에 배울 듯`, isReply: true },
    ],
  },
  {
    id: 'pv-ex-7',
    fits: (c) => hasEx(c) && ex(c).mood === 'warm',
    headline: (c) => `먼저 안부를 나눈 사이, ${josa(c.manager, '과/와')} ${ex(c).name}`,
    body: (c) =>
      `${josa(c.club, '을/를')} 떠난 뒤에도 두 사람의 연락은 따뜻했습니다. ${c.round}라운드에는 ${josa(c.manager, '이/가')} 벤치에서, ${josa(ex(c).name, '이/가')} ${c.opp} 쪽에서 서로를 볼 수 있습니다.`,
    comments: (c) => [
      { text: `떠난 선수랑 아직 연락하는 감독 흔치 않다. 이런 건 좋음` },
      { text: ex(c).isGk ? `좋은 사이는 좋은 사이고 그날 선방은 하지 마라` : `좋은 사이는 좋은 사이고 골은 넣지 마라` },
      { text: `ㄴ 카톡 읽씹하게 만들지 말자 제발`, isReply: true },
    ],
  },
  {
    id: 'pv-ex-8',
    fits: (c) => hasEx(c) && ex(c).mood === 'edgy',
    headline: (c) => `껄끄러운 재회, ${josa(ex(c).name, '이/가')} ${c.opp} 유니폼을 입고 있다`,
    body: (c) =>
      `${josa(c.manager, '과/와')} ${ex(c).name}의 마지막 연락은 곱게 끝나지 않았습니다. ${whenLeft(ex(c))} 갈라선 두 사람이 ${c.round}라운드에 상대 팀으로 만납니다.`,
    comments: (c) => [
      { text: `이건 경기보다 경기 끝나고 악수하는 장면이 더 궁금함` },
      { text: `ㄴ 악수는 무슨. 눈도 안 마주칠 듯`, isReply: true },
      { text: ex(c).isGk ? `우리 슛 막고 우리 쪽 쳐다보면 나 진짜 채널 돌린다` : `골 넣고 우리 쪽으로 뛰어오면 나 진짜 채널 돌린다` },
    ],
  },
  {
    id: 'pv-ex-9',
    fits: (c) => hasEx(c) && ex(c).vsGoals > 0,
    headline: (c) => `친정에 이미 ${ex(c).vsGoals}골, ${josa(ex(c).name, '을/를')} 또 만난다`,
    body: (c) =>
      `팀을 옮긴 ${josa(ex(c).name, '은/는')} ${josa(c.club, '을/를')} 상대로 벌써 ${ex(c).vsGoals}골을 넣었습니다. ${c.round}라운드 상대가 그의 팀 ${c.opp}입니다.`,
    comments: () => [
      { text: `하고많은 팀 중에 왜 우리한테 넣냐. 정이 없네` },
      { text: `전담 마크 붙여라. 화장실까지 따라가라` },
      { text: `ㄴ 하프타임엔 놔주자 ㅋㅋ`, isReply: true },
    ],
  },
  {
    id: 'pv-ex-10',
    fits: (c) => hasEx(c) && ex(c).vsApps === 0,
    headline: (c) => `떠난 뒤 첫 친정전, ${josa(ex(c).name, '이/가')} 기다린다`,
    body: (c) =>
      `${josa(ex(c).name, '이/가')} ${josa(c.club, '을/를')} 상대로 뛴 적은 아직 없습니다. ${c.round}라운드에 나온다면 떠난 뒤 처음으로 옛 동료들을 상대하게 됩니다.`,
    comments: (c) => [
      { text: `${ex(c).name} 다른 유니폼 입은 거 보면 기분 이상할 듯` },
      { text: `ㄴ 난 이미 이상함. 폰 앨범에 사진 남아 있어서`, isReply: true },
    ],
  },
  {
    id: 'pv-ex-11',
    fits: (c) => hasEx(c) && c.venue === 'home' && ex(c).vsApps === 0 && !ex(c).vsUnknown,
    headline: (c) => `${ex(c).name}, 이번엔 손님으로 ${c.club} 구장에 온다`,
    body: (c) =>
      `${c.club} 유니폼을 입고 ${ex(c).apps}경기를 뛴 ${josa(ex(c).positionWord, '이/가')} 원정팀 선수로 돌아옵니다. 관중석에서 박수가 나올지 야유가 나올지 궁금한 ${c.round}라운드입니다.`,
    comments: () => [
      { text: `박수파냐 야유파냐 우리 집도 아빠랑 나랑 갈렸다` },
      { text: `ㄴ 우리 집은 강아지까지 야유파임`, isReply: true },
      { text: `주차장에서 길 헷갈려서 우리 쪽으로 들어오면 귀여울 듯` },
    ],
  },
  {
    id: 'pv-ex-12',
    fits: (c) => hasEx(c) && ex(c).isGk,
    headline: (c) => `${c.club}의 버릇을 아는 골키퍼, ${ex(c).name}`,
    body: (c) =>
      `${ex(c).apps}경기 동안 ${c.club} 골문 앞에서 동료들을 지켜본 선수입니다. ${whenLeft(ex(c))} ${josa(c.opp, '으로/로')} 간 그가 ${c.round}라운드에는 반대로 막는 쪽입니다.`,
    comments: () => [
      { text: `페널티 어디로 차는지 다 알 텐데. 이번엔 반대로 차라` },
      { text: `ㄴ 반대로 찰 것도 알고 있으면 어쩌냐`, isReply: true },
    ],
  },

  /* ------------------------------------------------------------------ the last meeting went to a shoot-out */
  {
    id: 'pv-rival-11',
    fits: (c) => shotOut(c, 'lost'),
    headline: (c) => `승부차기로 졌던 ${c.opp}, ${c.round}라운드에 다시 만난다`,
    body: (c) =>
      `${lastTime(c)}에서는 ${lastScore(c)} 뒤 승부차기로 ${josa(c.opp, '이/가')} ${tookIt(c)}. 두 팀이 그 뒤로 처음 만나는 ${c.round}라운드에는 승부차기가 없습니다.`,
    comments: () => [
      { text: `그날 마지막 킥은 아직도 자기 전에 생각남` },
      { text: `리그엔 승부차기 없어서 다행이다. 심장이 하나라` },
      { text: `ㄴ 90분 안에 끝내자. 연장도 이제 못 보겠음`, isReply: true },
    ],
  },
  {
    id: 'pv-rival-12',
    fits: (c) => shotOut(c, 'won'),
    headline: (c) => `승부차기로 넘었던 ${c.opp}, 이번에는 90분 승부`,
    body: (c) =>
      `두 팀의 마지막 맞대결은 ${lastTime(c)}${josaOf(rv(c).prev!.stage, '이/가') === '이' ? '이었' : '였'}습니다. ${lastScore(c)} 뒤 승부차기로 ${josa(c.club, '이/가')} ${tookIt(c)}. ${c.round}라운드에서는 승점 3점을 놓고 만납니다.`,
    comments: () => [
      { text: `승부차기로 이긴 것도 이긴 거다. 근데 이번엔 그냥 빨리 넣자` },
      { text: `그날 이불 뒤집어쓰고 소리만 들었는데 윗집 환호로 알았음` },
      { text: `ㄴ 윗집이랑 친하게 지내라. 귀한 이웃이다`, isReply: true },
    ],
  },
  /* ------------------------------------------------------------- the same season has already sent one of the two home */
  {
    id: 'pv-tie-1',
    fits: (c) => metInCup(c, 'ko_loss') && sinceW(c) === 0,
    headline: (c) => `탈락을 안긴 ${josa(c.opp, '을/를')} 리그에서 만난다, ${c.round}라운드`,
    body: (c) =>
      `이번 시즌 ${mem(c).stage}에서 ${josa(c.club, '을/를')} 떨어뜨린 팀이 다음 상대입니다. 떠난 대회는 돌아오지 않지만 ${c.venue === 'home' ? '안방에서 ' : ''}승점 3점으로 갚을 기회는 왔습니다.`,
    comments: () => [
      { text: `저쪽 엠블럼만 보면 떨어진 날 먹다 남긴 떡볶이가 생각난다` },
      { text: `ㄴ 이번에 이기고 새로 시켜라. 치즈 추가해서`, isReply: true },
      { text: `탈락은 탈락이고 승점은 승점이다. 이것까지 주지는 말자` },
    ],
  },
  {
    id: 'pv-tie-2',
    fits: (c) => metInCup(c, 'ko_win') && sinceL(c) === 0,
    headline: (c) => `${cupWord(c)}에서 밀어낸 ${c.opp}, 이번에는 리그다`,
    body: (c) =>
      `${josa(c.opp, '은/는')} 이번 시즌 ${mem(c).stage}에서 ${c.club}에 밀려 탈락했습니다. ${c.round}라운드에는 승점 3점을 놓고 만나고, 벼르고 나올 쪽은 아무래도 ${c.opp}입니다.`,
    comments: (c) => [
      { text: `${c.opp} 쪽이 칼 갈고 나올 텐데 우리도 숟가락은 들고 나가자` },
      { text: `떨어뜨린 팀 또 만나는 거 은근히 불편함. 잘 지냈냐고 물어보기도 그렇고` },
      { text: `ㄴ 이기고 나서 물어보면 됨`, isReply: true },
    ],
  },
  {
    id: 'pv-tie-3',
    fits: (c) => metInCup(c, 'ko_loss', 'ko_win'),
    headline: (c) => `${cupWord(c)}에서 한 번, 리그에서 또… ${c.opp}전이 돌아왔다`,
    body: (c) =>
      `두 팀은 이번 시즌 ${mem(c).stage}에서 맞붙었고 다음 단계로 간 쪽은 ${mem(c).kind === 'ko_win' ? c.club : c.opp}입니다. ${c.round}라운드 결과는 대진표가 아니라 순위표에 적힙니다.`,
    comments: () => [
      { text: `한 시즌에 이 팀을 몇 번 보는 거냐. 옆집보다 자주 봄` },
      { text: `ㄴ 이러다 명절에 전화도 하겠다`, isReply: true },
      { text: `그때는 지면 끝이었는데 이번엔 비겨도 1점은 준다. 마음이 좀 편함` },
    ],
  },
  {
    id: 'pv-tie-4',
    fits: (c) => metInCup(c, 'final_win', 'final_loss'),
    headline: (c) => `결승에서 만난 ${c.opp}, ${c.round}라운드에는 리그에서`,
    body: (c) =>
      `이번 시즌 ${mem(c).stage}에서 우승컵을 든 팀은 ${mem(c).kind === 'final_win' ? c.club : c.opp}입니다. 트로피가 걸리지 않은 경기라도 두 팀에게 그냥 한 경기일 수는 없습니다.`,
    comments: () => [
      { text: `결승에서 본 얼굴들을 리그에서 보니까 기분이 이상하다` },
      { text: `입장할 때 트로피 있던 자리 괜히 쳐다볼 듯` },
      { text: `ㄴ 카메라도 꼭 거기부터 비춘다`, isReply: true },
    ],
  },

  /* ------------------------------------------------------------- an old day that has been answered since */
  {
    id: 'pv-rival-13',
    fits: (c) =>
      (c.rivalry?.stage ?? 0) >= 2 && memoryIs(c, 'ko_loss', 'heavy_loss', 'late_loss', 'collapse', 'final_loss') && mem(c).stage !== undefined && (sinceW(c) ?? 0) > (sinceL(c) ?? 0),
    headline: (c) => `빚은 갚았는데 이름은 그대로 껄끄럽다, ${c.opp}전`,
    body: (c) =>
      `${mem(c).when} ${mem(c).stage}에서는 ${josa(c.opp, '이/가')} 웃었고, 그 뒤로 ${josa(c.club, '이/가')} ${times(sinceW(c)!)} 이겼습니다. ${c.round}라운드에 이기면 그날 이야기를 꺼낼 사람이 더 줄어듭니다.`,
    comments: () => [
      { text: `갚았으면 끝난 건데 왜 나는 아직도 그날이 생각나지` },
      { text: `ㄴ 그런 건 이자가 안 없어짐. 계속 이겨야 됨`, isReply: true },
    ],
  },
  {
    id: 'pv-rival-14',
    fits: (c) =>
      (c.rivalry?.stage ?? 0) >= 2 && memoryIs(c, 'ko_win', 'heavy_win', 'late_win', 'comeback', 'final_win') && mem(c).stage !== undefined && (sinceL(c) ?? 0) > 0,
    headline: (c) => `한 번 웃으면 한 번 운다, ${c.round}라운드 ${c.opp}전`,
    body: (c) =>
      `${mem(c).when} ${mem(c).stage}에서는 ${josa(c.club, '이/가')} 웃었고, 그 뒤 ${josa(c.opp, '이/가')} ${times(sinceL(c)!)} 이겼습니다. 이제 ${c.round}라운드에서 다시 만납니다.`,
    comments: () => [
      { text: `이겼다 졌다 하는 사이면 이번엔 우리 차례 아니냐` },
      { text: `ㄴ 저쪽도 지금 똑같이 세고 있을 듯`, isReply: true },
      { text: `좋았던 날 영상만 보고 자야지. 다른 날은 없던 걸로 함` },
    ],
  },
  {
    id: 'pv-rival-15',
    fits: (c) => (c.rivalry?.stage ?? 0) >= 2 && !hasBite(c) && rv(c).w >= 2 && rv(c).koLost === 0,
    headline: (c) => `${josa(c.opp, '은/는')} 아직 ${josa(c.club, '을/를')} 이겨 본 적이 없다`,
    body: (c) =>
      `맞대결 ${rv(c).p}경기를 모두 ${josa(c.club, '이/가')} 가져왔습니다. ${c.round}라운드는 ${josa(c.opp, '이/가')} 첫 승을 노리고 나오는 라이벌전입니다.`,
    comments: () => [
      { text: `이런 기사는 경기 끝나고 써라 좀. 불안하게` },
      { text: `ㄴ 벌써 캡처해 뒀다는 저쪽 팬 있을 듯`, isReply: true },
      { text: `다 이겼는데도 이 경기 전날은 잠이 안 온다` },
    ],
  },
  {
    id: 'pv-duel-title-5',
    fits: (c) => c.duel === 'title' && c.rank >= 2 && c.rank <= 3 && c.oppRank >= 2 && c.oppRank <= 3,
    headline: (c) =>
      gap(c) <= 3 ? `2위 자리가 걸린 ${c.round}라운드, 상대는 ${c.oppRank}위 ${c.opp}` : `선두를 쫓는 2위와 3위, ${c.round}라운드에 ${josa(c.opp, '과/와')} 만난다`,
    body: (c) =>
      `${c.club}의 승점은 ${c.points}점, ${josa(c.opp, '은/는')} ${c.oppPoints}점입니다. 두 팀 다 선두를 쫓고 있어 지는 쪽은 앞을 보기 전에 뒤부터 봐야 합니다.`,
    comments: () => [
      { text: `우리 경기 보고 1위 경기까지 챙겨 보느라 주말이 없다` },
      { text: `ㄴ 그게 우승 경쟁임. 남의 경기도 우리 경기`, isReply: true },
      { text: `2위랑 3위 사이에 이렇게 큰 계단이 있는 줄 몰랐음` },
    ],
  },
];
