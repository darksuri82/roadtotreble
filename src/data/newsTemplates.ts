import type { CommunityBoardTag } from '../types/dynasty';
import type { Position } from '../types/player';

// v12.66: the particle helper lives in utils/josa (shared by news, epilogues and screens)
import { goalAssistText } from '../utils/goalAssistText';
import { josa, josaOf } from '../utils/josa';

export { josa };

export const COMMUNITY_HANDLES = [
  'ㅇㅇ(223.38)',
  'ㅇㅇ(118.235)',
  'ㅇㅇ(59.14)',
  'ㅇㅇ(175.223)',
  'ㅇㅇ(211.36)',
  'ㅇㅇ(121.168)',
  '터치라인_해축러',
  '새벽3시직관',
  '축알못감별사',
  '전술판찢었다',
  '명장호소인감시단',
  '유망주코인풀매수',
  '트레블못하면삭발',
  '국밥전술단',
  '골망넷고인물',
  '빅클럽스카우터',
  '억까방지위원회',
  '칼치오광인',
  '라리가수비수',
  '프리미어국밥',
  '분데스고인물',
  '리그앙감별사',
  '챔스밤샘단',
  '트럭예약완료',
  '우승컵닦는중',
  '패스길장인',
  '원석연금술사',
  '에이스마크광인',
  '패스맵분석충',
  'xG신봉자',
  '골키퍼만본다',
  '역습딸깍단',
  '유스맘단장',
  '보드진사퇴추진위',
  '낭만축구수호자',
  '이적시장새벽반',
  '재계약협상단장',
  '등번호불태움',
  '90분극장단',
  '히어위고속보통',
  '직관매진실패',
  '철의포백수호대',
  '등번호마킹파산',
  '암표단속반장',
  '시즌권연장완료',
  '스폰서먹튀감시단',
  '축구도사영접',
  '새벽해축생존자',
  '전술덕후20년차',
  '그라운드낭만주의',
  '원클럽맨바라기',
  '골잡이감별사',
  '클린시트성애자',
  '오프시즌새벽반',
  '재정건전성수호',
  '티켓팅광클장인',
  '홈구장지박령',
  '역전극중독자',
  '유니폼콜렉터',
  '야간조명성애자',
] as const;

export interface CommunityTemplateContext {
  club: string;
  opp: string;
  score: string;
  rank: number;
  points: number;
  round: number;
  mom: string;
  momRating: string;
  /** already written for a sentence ('4-4-2 다이아몬드') — not the raw id */
  formation: string;
  tacticName: string;
  player: string;
  playerOvr: number;
  playerAge: number;
  playerRating: string;
  goals: number;
  assists: number;
  cleanSheets: number;
  otherClub: string;
  otherRank: number;
  otherPlayer: string;
  otherGoals: number;
  ovrBefore: number;
  ovrGain: number;
  remAdapt: number;
  /** The next transfer window still to come; empty once this season has none left */
  nextWinRound?: number;
  /** Matches in a row with this exact formation and tactic, the last one included (0 = unknown or just changed) */
  streak: number;
  feeM?: number;
  fromClub?: string;
  formerSummary?: string;
  /** v11.4.0: Matchday, Commercial & Squad Identity news context */
  attendancePct?: number;
  selloutStreak?: number;
  commercialHeadline?: string;
  commercialCashDeltaM?: number;
  commercialTone?: 'positive' | 'mixed' | 'scandal' | 'deficit';
  dismantledLineLabel?: string;
  turnoverCount?: number;
  departedNames?: string;
  /** v12.66: the last user match, so a post never calls a draw a narrow win or a home game an away trip */
  result?: 'W' | 'D' | 'L';
  /** 'neutral': a one-off final, neither a home game nor an away trip */
  venue?: 'home' | 'away' | 'neutral';
  goalDiff?: number;
  /** v12.91: who scored the late goal — the man of the match may be somebody else (or a goalkeeper) */
  lateScorer?: string;
  /** v12.91: season 3 of a Dynasty run — no summer follows, so no text may promise one */
  isLastSeason?: boolean;
  /** v12.91.0: facts a post may lean on. A missing value means "not known", and `fits` then lets the post through */
  ourGoals?: number;
  oppGoals?: number;
  /** Matches our club still has to play in this competition (0 = that was the last one) */
  remainingRounds?: number;
  /** Our best man of the last match: is he the keeper, was he the official MOM, did he stay on to the end */
  momIsGk?: boolean;
  momIsOurs?: boolean;
  momPlayedFull?: boolean;
  /** The opponent pressed high (their match tactic) */
  oppPressing?: boolean;
  usesCounter?: boolean;
  /** The domestic cup is still running and we are in it */
  cupAlive?: boolean;
  /** League, cup and Europe can still all be ours */
  trebleAlive?: boolean;
  /** A trophy with this club on this run */
  hasTrophies?: boolean;
  /** Points between us and `otherClub` */
  rivalGap?: number;
  /** `otherClub` has beaten us this season */
  lostToOther?: boolean;
  /** `otherPlayer` is a real scorer of the league table, not a placeholder */
  rivalScorerKnown?: boolean;
  /** `player` took part in the last match */
  playerPlayedLast?: boolean;
  playerIsGk?: boolean;
  /** Written during the Champions League: rank, points and goals are the UCL ones, and past round 8 it is a knockout */
  /** The other club plays in a different league: we never meet it in the title race or on a fixture list */
  otherAbroad?: boolean;
  inEurope?: boolean;
  uclKnockout?: boolean;
  /** Our league title: settled for us, still open, or out of reach (missing outside the league) */
  title?: 'won' | 'open' | 'gone';
  /** The league is over for us but the Champions League starts right after it */
  uclAhead?: boolean;
  /** Points between us and fourth place (from fifth down), or our lead over fifth (in the top four) */
  topFourGap?: number;
  /** `player`: his position, his matches this season, and whether he leads our assist table */
  playerPosition?: Position;
  playerApps?: number;
  playerLeadsAssists?: boolean;
  /** The commercial story is about the price of a ticket, not a name or a sponsor */
  commercialIsTicketPrice?: boolean;
  /** v12.91.0: the record of the last match, for posts that name a moment of it */
  scoredAt?: readonly number[];
  concededAt?: readonly number[];
  /** We were caught on the break: a goal let in from a counter, or from a ball lost high up */
  concededOnCounter?: boolean;
  ourPossession?: number;
  oppShotsOnTarget?: number;
  /** We pressed high ourselves in that match */
  pressing?: boolean;
  /** Our best man had a goal or an assist */
  momInvolved?: boolean;
  /** `player` in the last match */
  playerLast?: { rating: number; goals: number; assists: number; minutes: number; isMom: boolean };
  /** League place of the club we just met */
  oppRank?: number;
  /** Goals we let in per match in this competition */
  concededPerGame?: number;
  /** Points between us and the top of the league (0 = we lead it) */
  titleGap?: number;
  /** Lines the departed players came from, and whether one of them was there from the start */
  departedLines?: readonly Position[];
  departedOriginal?: boolean;
}

export interface CommunityPostTemplate {
  id: string;
  boardTag: CommunityBoardTag;
  title: (c: CommunityTemplateContext) => string;
  body: (c: CommunityTemplateContext) => string;
  comments: (c: CommunityTemplateContext) => Array<{ text: string; isReply?: boolean }>;
  hotWeight?: number; // 1 = normal, 2 = mega hot
  /** v12.66: only offered when the match it describes is the one that happened */
  fits?: (c: CommunityTemplateContext) => boolean;
}

const isWin = (c: CommunityTemplateContext) => c.result === undefined || c.result === 'W';
const isNotLoss = (c: CommunityTemplateContext) => c.result !== 'L';
const wonBy = (margin: number) => (c: CommunityTemplateContext) => c.goalDiff === undefined || c.goalDiff >= margin;
const isNearTop = (c: CommunityTemplateContext) => c.rank >= 1 && c.rank <= 4;
const isHomeOrUnknown = (c: CommunityTemplateContext) => c.venue === undefined || c.venue === 'home';
const isAwayOrUnknown = (c: CommunityTemplateContext) => c.venue === undefined || c.venue === 'away';
const lateHero = (c: CommunityTemplateContext) => c.lateScorer ?? c.mom;
const hasMoreToPlay = (c: CommunityTemplateContext) => (c.remainingRounds ?? 1) > 0;
/** No points are given in a knockout tie */
const countsForPoints = (c: CommunityTemplateContext) => !c.uclKnockout;
const heroIsOutfield = (c: CommunityTemplateContext) => !c.momIsGk;
const scoredAtMost = (n: number) => (c: CommunityTemplateContext) => c.ourGoals === undefined || c.ourGoals <= n;
/** The same formation and tactic for three matches or more */
const sameSetupForLong = (c: CommunityTemplateContext) => c.streak >= 3;
/** A window is still to come: this season's, or the summer after it */
const marketAhead = (c: CommunityTemplateContext) => c.nextWinRound !== undefined || !c.isLastSeason;
const trebleStillOn = (c: CommunityTemplateContext) => c.trebleAlive !== false;
/** Nobody has won or lost the league yet (or nobody told us) */
const titleOpen = (c: CommunityTemplateContext) => c.title === undefined || c.title === 'open';
const titleNotWon = (c: CommunityTemplateContext) => c.title !== 'won';
/** Our league season is over and we finished first */
const isChampion = (c: CommunityTemplateContext) => c.title === 'won' || (c.title === undefined && !c.inEurope && c.rank === 1);
const inTitleTalk = (c: CommunityTemplateContext) => isNearTop(c) && titleOpen(c) && (c.titleGap ?? 0) <= 8;
/** v12.91.0: a post that names a moment of the match is offered only when the record has that moment */
const concededAfter = (minute: number) => (c: CommunityTemplateContext) =>
  c.concededAt === undefined || c.concededAt.some((m) => m >= minute);
const caughtOnCounter = (c: CommunityTemplateContext) => c.concededOnCounter !== false;
/** v13.1.0: we scored nothing after their second goal; without the minutes only a night without a goal proves it */
const silentAfterSecond = (c: CommunityTemplateContext): boolean => {
  const second = [...(c.concededAt ?? [])].sort((a, b) => a - b)[1];
  return second === undefined || c.scoredAt === undefined ? c.ourGoals === 0 : c.scoredAt.every((minute) => minute < second);
};
const betterAfterBreak = (c: CommunityTemplateContext) =>
  c.scoredAt === undefined ||
  c.scoredAt.filter((m) => m > 45).length > (c.concededAt ?? []).filter((m) => m > 45).length;
const ratedAtLeast = (n: number) => (c: CommunityTemplateContext) => Number(c.playerRating) >= n;
const contributions = (c: CommunityTemplateContext) => c.goals + c.assists;
/** He played, and nobody would have picked him out: no goal, no assist, no award */
const quietLastMatch = (c: CommunityTemplateContext) =>
  c.playerPlayedLast !== false &&
  (!c.playerLast ||
    (!c.playerLast.isMom && c.playerLast.goals + c.playerLast.assists === 0 && c.playerLast.rating >= 6.2 && c.playerLast.rating < 7.4));
const all =
  (...tests: Array<(c: CommunityTemplateContext) => boolean>) =>
  (c: CommunityTemplateContext) =>
    tests.every((t) => t(c));

/** v13.1.0: where these goals fell. The count holds only goals for us, so a winter signing has scored more than this */
const goalsCountedIn = (c: CommunityTemplateContext): string => (c.inEurope ? '챔스에서' : '올 시즌 우리 팀에서');
/** v13.1.0: fourth is further away than ninth, so a gap to it that can still be closed proves that ninth can be reached */
const topHalfInReach = (c: CommunityTemplateContext): boolean =>
  c.topFourGap !== undefined && c.remainingRounds !== undefined && c.topFourGap <= c.remainingRounds * 2;
/** v13.1.0: a cheerful post does not follow a defeat, nor the night that ended our European run */
const nightToEnjoy = (c: CommunityTemplateContext): boolean => isNotLoss(c) && (!c.inEurope || hasMoreToPlay(c));
const notHeavilyBeaten = (c: CommunityTemplateContext): boolean => (c.goalDiff ?? 0) >= -1;
/** v13.1.0: after four goals against nobody talks about one small thing that went wrong */
const notRouted = (c: CommunityTemplateContext): boolean => (c.oppGoals ?? 0) < 4;
/** v13.1.0: a club below us in the table, and one we may laugh at: far below, and it has not beaten us */
const isAboveOther = (c: CommunityTemplateContext): boolean => c.rank < c.otherRank;
const mayLaughAtOther = (c: CommunityTemplateContext): boolean =>
  c.rank + 5 <= c.otherRank && c.lostToOther !== true && !(c.result === 'L' && c.opp === c.otherClub);
/** v13.1.0: praise for a quiet season needs a season worth praising */
const havingFairSeason = (c: CommunityTemplateContext): boolean => !(Number(c.playerRating) < 6.8);
/** `player` in the match everybody has just seen; false when we do not know */
const inLastMatch =
  (test: (last: NonNullable<CommunityTemplateContext['playerLast']>) => boolean) =>
  (c: CommunityTemplateContext): boolean =>
    c.playerLast !== undefined && c.playerLast.minutes > 0 && test(c.playerLast);

/** 1. Big win, or a win over a top-six side (posts without `fits` must also read true after a one-goal win) */
export const BIG_WIN_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'bw-1',
    fits: wonBy(3),
    boardTag: '개념글',
    hotWeight: 2,
    title: (c) => `${c.opp} ${josa(c.score, '으로/로')} 이긴 거 실화냐?? ${c.mom} 오늘 뭐 먹고 나왔냐`,
    body: (c) =>
      `새벽에 안 자고 본 보람이 있네. 세 골 차 넘어가니까 ${c.opp} 선수들 고개부터 떨구더라. 그 와중에 ${c.mom} 평점 ${c.momRating} ㅋㅋㅋ`,
    comments: (c) => [
      { text: `나도 알람 맞춰놓고 봤는데 후반엔 그냥 웃으면서 봄` },
      { text: `근데 ${josa(c.opp, '이/가')} 오늘 너무 못한 것도 있음. 한 경기로 판단은 못 함` },
      { text: `ㄴ 이긴 날은 좀 즐기자 ㅋㅋ 지금 ${c.club} ${c.rank}위임`, isReply: true },
    ],
  },
  {
    id: 'bw-2',
    fits: wonBy(3),
    boardTag: '실시간',
    hotWeight: 2,
    title: (c) => `${c.opp} 팬들 오늘 밤 잠 못 자겠네 ㅋㅋㅋㅋ ${c.score}`,
    body: (c) =>
      `같은 프로 맞냐고 ㅋㅋㅋ ${c.formation} 앞에서 할 게 없어 보임. 막판에는 상대도 빨리 끝내고 싶어 하는 게 화면으로 보이더라`,
    comments: (c) => [
      { text: `${c.opp} 벤치 카메라에 잡힐 때마다 다들 바닥만 보고 있음 ㅋㅋㅋㅋ` },
      { text: `${c.mom} 평점 ${josa(c.momRating, '이라/라')}면 이제 사인 받아놔야 됨` },
      { text: `ㄴ 난 이미 받아둠 ㅋㅋ`, isReply: true },
    ],
  },
  {
    id: 'bw-3',
    fits: all(wonBy(2), hasMoreToPlay),
    boardTag: '개념글',
    title: (c) => `[분석] ${josa(c.club, '이/가')} ${josa(c.opp, '을/를')} ${josa(c.score, '으로/로')} 잡은 이유`,
    body: (c) =>
      `선수빨로 이긴 게 아님. 오늘 ${josa(c.tacticName, '이/가')} 제대로 먹혔음. 누가 어디 서야 하는지 다 알고 뛰니까 ${josa(c.opp, '은/는')} 뭘 해도 한 박자 늦더라`,
    comments: (c) => [
      { text: `이런 글 때문에 게시판 못 끊음. 개추` },
      { text: inTitleTalk(c) ? `이 정도면 우승 후보 소리 들어도 되지 않냐` : `오늘만큼은 우리가 제일 잘했다` },
      { text: `ㄴ 쉿. 설레발 치면 다음 라운드에 귀신같이 미끄러짐 ㅠㅠ`, isReply: true },
    ],
  },
  {
    id: 'bw-4',
    fits: heroIsOutfield,
    boardTag: '경기후기',
    title: (c) => `오늘 ${c.mom} 보다가 치킨 식었다 ㅋㅋㅋ`,
    body: (c) =>
      `${c.score}도 ${c.score}인데 ${c.mom}(${c.momRating}) 하는 거 봤냐. 공 없을 때도 계속 뛰고 있음. 저 선수가 우리 팀 유니폼 입고 있다는 게 감사할 따름`,
    comments: (c) => [
      { text: `치킨이 식을 정도면 말 다 했지` },
      { text: `상대 팬인데 오늘은 할 말 없다… ${c.club} 잘하더라` },
      { text: `ㄴ 훈훈한 척하지 마라 ㅋㅋ 다음 맞대결 때 또 싸울 거면서`, isReply: true },
    ],
  },
  {
    id: 'bw-5',
    fits: all(wonBy(3), hasMoreToPlay),
    boardTag: '속보',
    title: (c) => `[실시간] ${c.club} ${c.score} 끝나자마자 라이벌 팀 게시판 분위기 ㅋㅋ`,
    body: (c) =>
      `'쟤네 우리랑 언제 붙냐' 이러면서 일정표 돌려보는 중 ㅋㅋㅋ ${c.round}라운드까지 승점 ${c.points}점. 오늘만큼만 하면 무서울 팀 없다`,
    comments: () => [
      { text: `남의 팀 불행이 왜 이렇게 달달하냐 ㅋㅋㅋㅋ` },
      { text: `방심 금지임. 매번 똑같이 나오면 다음 상대가 다 읽고 옴` },
      { text: `ㄴ ㄹㅇ 여기서 주전 하나 눕는 순간 흐름 확 꺾임. 로테이션 필수`, isReply: true },
    ],
  },
  {
    id: 'bw-6',
    fits: all(hasMoreToPlay, trebleStillOn),
    boardTag: '갈드컵',
    title: (c) => `솔직히 ${c.club} 지금 스쿼드면 어디랑 붙어도 해볼 만하지 않냐?`,
    body: (c) =>
      `${c.opp} 상대로 ${c.score} 이기는 거 보고 확신함. 공 잡으면 앞에 벌써 두 명이 뛰고 있더라. ${c.mom}까지 저 폼이면 겁날 게 없지`,
    comments: () => [
      { text: `어디랑 붙어도는 좀 갔고 ㅋㅋㅋ 트레블 들고 와서 말해라` },
      { text: `ㄴ 시즌 끝나고 3관왕 인증하러 온다. 딱 대라`, isReply: true },
      { text: `오늘 경기력만 보면 틀린 말은 아닌 듯` },
    ],
  },
  {
    id: 'bw-7',
    fits: all(wonBy(2), hasMoreToPlay),
    boardTag: '경기후기',
    title: (c) => `[경기 후기] ${c.opp}전 ${c.score}… 오늘 ${c.mom} 미쳤더라`,
    body: (c) =>
      `두 골 차 나고부터는 옆자리 아저씨랑 하이파이브 하면서 봄. ${c.mom}(평점 ${c.momRating}) 이름 연호하는데 목 나갔다 ㅋㅋ 이 맛에 응원하지`,
    comments: () => [
      { text: `직관 부럽다 ㅠㅠ 난 하이라이트만 열 번 돌려보는 중` },
      { text: `간만에 마음 편하게 끝까지 봤네` },
      { text: `ㄴ 다음 경기도 가자. 목은 그때까지 낫겠지`, isReply: true },
    ],
  },
  {
    id: 'bw-8',
    fits: all(wonBy(2), (c) => (c.ourGoals ?? 3) >= 3 && (c.oppGoals ?? 0) <= 1),
    boardTag: '개념글',
    title: (c) => `${c.club} 화력 이게 말이 되냐? ${c.opp} 상대로 ${c.score} ㄷㄷ`,
    body: (c) =>
      `한 골 넣고 잠그는 게 아니라 계속 더 넣으러 감. ${c.formation}에서 측면까지 다 올라가 있는데 뒤가 안 무너지는 게 신기하다`,
    comments: () => [
      { text: `골득실 쌓이는 소리 들린다. 순위 갈릴 때 이거 진짜 큼` },
      { text: `앞에 있는 애들 서로 눈만 마주쳐도 아는 듯` },
      { text: `ㄴ 이기고 있는데도 안 쉬는 게 제일 무서움`, isReply: true },
    ],
  },
  {
    id: 'bw-9',
    fits: (c) => c.oppGoals === undefined || c.oppGoals === 0,
    boardTag: '실시간',
    title: (c) => `오늘 ${c.club} 경기 보고 상대 팬들 멘탈 나간 이유 (${c.score})`,
    body: (c) =>
      `오늘은 뭘 해도 되는 날이었음. ${c.tacticName} 이렇게 잘 굴러가는 거 오랜만에 본다. 상대는 90분 동안 답을 못 찾더라`,
    comments: () => [
      { text: `상대 감독 인터뷰 한 줄 답변 하고 나갔다던데 ㅋㅋㅋㅋ` },
      { text: `요즘 주말이 기다려지는 이유` },
    ],
  },
  {
    id: 'bw-10',
    fits: heroIsOutfield,
    boardTag: '개념글',
    hotWeight: 2,
    title: (c) => `${c.mom} 오늘 축구도사 강림했네 ㅋㅋㅋ`,
    body: (c) =>
      `${c.opp}전 평점 ${c.momRating}. 공이 저 선수한테만 가면 경기가 느려지는 느낌임. ${c.score}, 딱 그 차이로 이겼다`,
    comments: () => [
      { text: `저 폼이면 어느 리그 가도 주전이다 ㅋㅋㅋ` },
      { text: `상대도 오늘은 인정하고 갔을 듯` },
      { text: `ㄴ 경기 끝나고 유니폼 바꾸자고 줄 서 있더라 ㅋㅋㅋㅋ`, isReply: true },
    ],
  },
  {
    id: 'bw-11',
    fits: sameSetupForLong,
    boardTag: '경기후기',
    title: (c) => `${c.opp}전(${c.score}) 하이라이트 벌써 다섯 번째 돌려보는 사람`,
    body: (c) =>
      `${c.formation} 간격이 자로 잰 것 같음. 한 명이 움직이면 옆에서 바로 자리를 메우더라. ${c.tacticName} 이제 진짜 우리 거 된 듯`,
    comments: () => [
      { text: `같은 멤버로 계속 맞춰본 티가 남` },
      { text: `출근길에 봤다가 내릴 역 지나침` },
    ],
  },
  {
    id: 'bw-12',
    boardTag: '실시간',
    title: (c) => `${c.club} 경기 끝나고 혼자 박수 친 사람 나뿐임? (${c.score})`,
    body: (c) =>
      `휘슬 불 때까지 다들 뛰는 거 보소. 끝나고 ${c.mom}(평점 ${c.momRating}) 쪽으로 다 몰려가는 거 보니까 팀 분위기도 좋은 듯`,
    comments: () => [
      { text: `나도 쳤다. 가족들이 쳐다봄` },
      { text: `이런 거 보려고 응원하는 거지` },
    ],
  },
];

/** v12.91.0: our keeper was the best man (offered on top of the usual pool, never instead of it) */
export const KEEPER_HERO_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'kh-1',
    fits: (c) => c.momIsGk === true && countsForPoints(c) && isNotLoss(c) && (c.goalDiff ?? 0) <= 1,
    boardTag: '경기후기',
    title: (c) => `${c.mom} 없었으면 오늘 승점 없었다 (${c.score})`,
    body: (c) =>
      `${c.opp}전 평점 ${c.momRating}. 골키퍼가 팀에서 제일 잘한 날은 보는 사람 심장이 남아나질 않음 ㅋㅋ`,
    comments: () => [
      { text: `저 손끝에 승점이 걸려 있었네` },
      { text: `골키퍼는 이런 날 아니면 이름도 안 불러주더라. 오늘은 실컷 부르자` },
      { text: `ㄴ 근데 매주 저러면 우리가 먼저 쓰러짐`, isReply: true },
    ],
  },
  {
    id: 'kh-2',
    fits: (c) => c.momIsGk === true,
    boardTag: '개념글',
    title: (c) => `오늘 우리 팀 최고 평점이 골키퍼 ${c.mom}(${c.momRating})`,
    body: (c) =>
      `${c.opp}전(${c.score}) 다시 돌려봤는데 나올 때 나오고 남을 때 남더라. 판단이 안 늦으니까 몸 날릴 일도 줄어듦`,
    comments: () => [
      { text: `장갑 하나 사서 등번호 새겨야겠다` },
      { text: `수비들이 뒤 안 돌아보고 뛰는 이유가 있음` },
    ],
  },
];

/** v12.91.0: the last league round — the usual posts all talk about the next match */
export const FINAL_ROUND_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'fr-1',
    boardTag: '경기후기',
    title: (c) =>
      isChampion(c)
        ? `1위로 끝났다. 우리가 리그 우승팀이다`
        : c.uclAhead
          ? `리그는 ${josa(`${c.rank}위`, '으로/로')} 끝. 이제 챔스다`
          : `${josa(`${c.rank}위`, '으로/로')} 끝났다. 다들 한 시즌 고생했다`,
    body: (c) =>
      `${c.opp}전 ${josa(c.score, '이/가')} 리그 마지막 경기였네. 승점 ${c.points}점. ${
        isChampion(c) ? '순위표 맨 윗줄만 몇 번째 보는지 모르겠다' : '순위표 닫기 전에 한 번 더 보고 간다'
      }`,
    comments: (c) =>
      isChampion(c)
        ? [
            { text: `욕도 많이 했는데 결국 우승이네 ㅋㅋ` },
            { text: `올 시즌 게시판 지킨 사람들 다 같이 박수 한 번 치자` },
            { text: `ㄴ 짝짝짝. 이제 자러 가도 되냐`, isReply: true },
          ]
        : c.uclAhead
          ? [
              { text: `순위표는 접고 이제 챔스 대진표 볼 시간` },
              { text: `리그 끝나니까 허전한데 볼 경기가 남아서 다행` },
              { text: `ㄴ 유니폼 아직 빨지 마라. 더 입어야 된다`, isReply: true },
            ]
          : [
              { text: `글 쓰는 사람도 댓글 다는 사람도 다 고생했다` },
              { text: `욕도 많이 했는데 막상 끝나니까 허전함` },
              { text: `ㄴ 내일부터 순위표 볼 일이 없네…`, isReply: true },
            ],
  },
  {
    id: 'fr-2',
    fits: (c) => c.result === 'L',
    boardTag: '실시간',
    title: (c) => (isChampion(c) ? `최종전은 졌는데(${c.score}) 왜 이렇게 기분이 좋냐` : `마지막 경기를 이렇게 지네… (${c.score})`),
    body: (c) =>
      isChampion(c)
        ? `${c.opp}한테 진 건 진 거고 순위표 맨 위는 우리 이름이다. 승점 ${c.points}점, 리그 우승`
        : c.uclAhead
          ? `${c.opp}한테 지고 리그 끝낸 건 아쉬운데, 그래도 ${c.rank}위면 됐다. 챔스에서 만회하자`
          : c.rank <= 4
            ? `${c.opp}한테 지고 끝난 건 아쉬운데, 그래도 ${c.rank}위면 됐다. 한 시즌 재밌게 봤다`
            : `최종 ${c.rank}위, 승점 ${c.points}점. 마지막 날까지 속 편하게는 안 끝내주네`,
    comments: (c) => [
      { text: isChampion(c) ? `우승한 날 스코어는 아무도 안 물어봄 ㅋㅋ` : `마지막 경기 정도는 웃고 끝내고 싶었는데 ㅠㅠ` },
      { text: `끝나고 관중석 쪽으로 인사하러 온 건 좋더라` },
    ],
  },
  {
    id: 'fr-3',
    fits: (c) => c.result === 'W',
    boardTag: '경기후기',
    title: (c) => `리그 마지막 경기 ${c.score}, 이기고 끝냈다`,
    body: (c) =>
      isChampion(c)
        ? `${c.opp}까지 잡고 최종 1위, 승점 ${c.points}점. 우승도 하고 마지막 경기도 이기고 오늘은 더 바랄 게 없다`
        : c.uclAhead
          ? `${c.opp} 잡고 최종 ${c.rank}위. 이 기분 그대로 챔스 가면 되겠다`
          : `${c.opp} 잡고 최종 ${c.rank}위. 아쉬운 시즌이었어도 마지막 휘슬 듣고 웃었으면 된 거지`,
    comments: () => [
      { text: `마지막 경기 이기면 한동안 기분이 좋음` },
      { text: `끝나고 자리에서 못 일어나는 사람 많더라` },
      { text: `ㄴ 나임. 청소하시는 분이 와서 일어남`, isReply: true },
    ],
  },
  {
    id: 'fr-4',
    boardTag: '개념글',
    title: (c) => `[최종 정리] ${c.club} 리그 ${c.rank}위 · 승점 ${c.points}점`,
    body: (c) =>
      `${c.round}라운드까지 경기당 ${(c.points / Math.max(1, c.round)).toFixed(2)}점. 시즌 초에 캡처해 둔 순위표랑 나란히 놓고 보는 중`,
    comments: () => [
      { text: `이런 정리글 때문에 끝까지 남아 있었다` },
      { text: `개막전이 엊그제 같은데 벌써 이 글이 올라오네` },
    ],
  },
];

/** 2. Shock Defeat / Loss (distinct spicy football-board reactions) */
export const LOSS_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'ls-1',
    fits: all(scoredAtMost(1), hasMoreToPlay, sameSetupForLong, titleNotWon, (c) => (c.oppGoals ?? 2) >= 2),
    boardTag: '실시간',
    hotWeight: 2,
    title: (c) => `${c.opp}한테 ${josa(c.score, '으로/로')} 지고도 아직 ${c.formation} 고집하는 감독 수준.jpg`,
    body: (c) =>
      `${c.streak}경기째 똑같이 나오는데 왜 안 바꾸냐고 ㅋㅋㅋ 다음 라운드도 이 꼬라지면 트럭 보낸다`,
    comments: () => [
      { text: `맨날 똑같이 나오니까 상대가 다 읽고 오지 ㅠㅠ` },
      { text: `경질각 씨게 잡히네. 명장 호소인 검거 완료` },
      { text: `ㄴ 다음 경기 이기면 또 '갓독님 죄송합니다' 이럴 애들 천지임 ㅋㅋ`, isReply: true },
    ],
  },
  {
    id: 'ls-2',
    fits: all(scoredAtMost(1), (c) => !c.usesCounter, caughtOnCounter),
    boardTag: '경기후기',
    hotWeight: 2,
    title: (c) => `오늘 ${c.opp}전 보면서 혈압약 찾은 사람 손 들어봐라`,
    body: (c) =>
      `${c.score} 패배도 빡치는데 공 뺏기고 그대로 골 먹는 게 말이 됨?? 하프타임에 라커룸에서 대체 무슨 얘기를 한 거냐`,
    comments: () => [
      { text: `손 듭니다 ㅠㅠ 후반 70분부터는 그냥 화면 끄고 싶었음` },
      { text: `골대 앞에서 공을 관중석으로 보내는 건 무슨 전술임` },
      { text: `ㄴ 끝까지 본 우리가 제일 문제다`, isReply: true },
    ],
  },
  {
    id: 'ls-3',
    fits: all(hasMoreToPlay, titleOpen, countsForPoints, (c) => isNearTop(c) || c.hasTrophies === true),
    boardTag: '갈드컵',
    title: (c) => `${c.club} 거품 다 빠졌네 ㅋㅋㅋㅋ ${c.opp}한테 ${c.score}`,
    body: (c) =>
      `맨날 트레블이니 왕조니 하더니 ${c.opp}도 못 이기네 ㅋㅋㅋ 우승은 글렀다`,
    comments: () => [
      { text: `지자마자 기어 나오는 억까단 수준 ㅋㅋㅋ 한 경기 진 거 가지고` },
      { text: `ㄴ 긁혔네 긁혔어. 승점 3점 헌납 잘 봤습니다~`, isReply: true },
      { text: `반박할 수가 없어서 더 빡치네;; 다음 경기 이겨서 입 닫게 해라` },
    ],
  },
  {
    id: 'ls-4',
    fits: all(hasMoreToPlay, sameSetupForLong, concededAfter(65)),
    boardTag: '개념글',
    title: (c) => `진지하게 ${c.club} 오늘 패배(${c.score}) 원인 3줄 요약해 준다`,
    body: (c) =>
      `1. ${c.tacticName}, 이제 다 읽힘. 2. 주전들 다리가 후반 65분부터 안 움직임. 3. 골 먹고 나서 대응이 늦음. 이 3개 안 고치면 또 진다`,
    comments: () => [
      { text: `뼈 때리네. 개추 박고 간다` },
      { text: `다음 라운드는 포메이션이라도 한 번 비틀자` },
      { text: `ㄴ 한 경기만 다르게 나와도 상대가 헷갈리는데 왜 고집을 부리냐`, isReply: true },
    ],
  },
  {
    id: 'ls-5',
    // at the bottom of the table nobody says that a season is long
    fits: (c) => (c.remainingRounds ?? 10) >= 5 && titleNotWon(c) && c.rank <= 12 && notRouted(c),
    boardTag: '실시간',
    title: (c) => `야 ${c.opp}전 ${c.score} 진 걸로 난리 치지 마라. 시즌은 길다`,
    body: (c) =>
      `한 시즌 치르다 보면 미끄러지는 날도 있는 거지 벌써 경질 타령이냐 ㅋㅋㅋ 지금 ${c.rank}위, 승점 ${c.points}점. 냄비 근성들 진짜`,
    comments: () => [
      { text: `맞말이긴 한데 오늘은 너무 못해서 욕 안 할 수가 없었음;;` },
      { text: `ㄴ ㅇㅈ 지더라도 납득이 되게 져야지`, isReply: true },
      { text: `다음 라운드 이기면 분위기 금방 살아남. 믿고 본다` },
    ],
  },
  {
    id: 'ls-6',
    fits: caughtOnCounter,
    boardTag: '속보',
    title: (c) => `오늘 ${c.club} 수비 라인 근황.txt`,
    body: (c) =>
      `${c.opp} 역습 한 번에 센터백 둘이 같이 뚫리는 거 보고 내 눈을 의심함 ㅋㅋㅋ ${josa(c.score, '으로/로')} 끝난 게 다행이지`,
    comments: (c) => [
      { text: `뒤에 아무도 없더라 ㅋㅋㅋㅋ ㅠㅠ` },
      {
        text: c.nextWinRound
          ? `이적시장 열리면 제발 수비수랑 수미부터 보강하자`
          : c.isLastSeason
            ? `수비 연습은 하고 나온 거 맞냐`
            : `여름에 제발 수비수랑 수미부터 보강하자`,
      },
      { text: `ㄴ 수비수 문제가 아니라 앞에서 공을 너무 쉽게 뺏기던데?`, isReply: true },
    ],
  },
  {
    id: 'ls-7',
    fits: all(scoredAtMost(1), hasMoreToPlay, (c) => (c.goalDiff ?? 0) >= -2),
    boardTag: '경기후기',
    title: (c) => `${c.opp}전 ${c.score}… 잠이 안 온다`,
    body: () =>
      `골대 앞에만 가면 왜 다들 얼어붙냐. 한 골 넣기가 이렇게 힘들어서야 ㅠㅠ`,
    comments: () => [
      { text: `슈팅 뜰 때마다 육성으로 욕 나왔다` },
      { text: `공격수들 요즘 풀이 죽어 있던데 쉬게 해주든가` },
      { text: `ㄴ 쉬고 오면 덜 얼어붙냐. 오히려 더 얼 것 같은데`, isReply: true },
    ],
  },
  {
    id: 'ls-8',
    fits: all(hasMoreToPlay, notRouted, (c) => (c.ourPossession ?? 0) < 48),
    boardTag: '실시간',
    title: (c) => `오늘 ${c.opp}한테 진 건 중원에서 밀려서임`,
    body: (c) =>
      `세컨드볼을 하나도 못 따내는데 공격이 되겠냐. ${josa(c.formation, '이/가')} 오늘은 상대한테 딱 물렸음. 다음엔 가운데 한 명 더 세우자`,
    comments: () => [
      { text: `중원에서 계속 밀리니까 수비 라인만 죽어나더라` },
      { text: `가운데 사람은 있는데 떨어지는 공은 다 상대가 주워 감` },
    ],
  },
  {
    id: 'ls-9',
    fits: all(hasMoreToPlay, titleNotWon, notRouted),
    boardTag: '개념글',
    title: (c) => `[냉정하게] ${c.club} ${c.round}라운드 패배(${c.score}), 숙제는 확실히 받았다`,
    body: () =>
      `어디가 비는지, 누가 지쳤는지 오늘은 확실히 보였음. 다음 경기에서 고쳐 오면 그걸로 된 거다`,
    comments: () => [
      { text: `맞는 말임. 다음 경기에서 하나만 메워 와도 된다` },
      { text: `나는 이런 글 읽으려고 진 날에도 들어온다` },
    ],
  },
  {
    id: 'ls-10',
    fits: (c) => c.goalDiff === undefined || c.goalDiff === -1,
    boardTag: '실시간',
    title: (c) => `오늘 ${c.opp}전(${c.score}) 억까냐 실력이냐? 솔직히 말해봐라`,
    body: () =>
      `한 골만 더 넣었으면 경기 달라졌을 텐데… 라고 쓰다가 지웠다. 매번 이 소리 하는 것 같아서`,
    comments: () => [
      { text: `나도 똑같이 쓰다 지웠는데 여기 있네 ㅠㅠ` },
      { text: `한 골 차가 제일 아프다. 크게 지면 차라리 자러 감` },
    ],
  },
  {
    id: 'ls-11',
    // there have to be matches left to lose, and a title still to lose with them
    fits: (c) => (c.remainingRounds ?? 5) >= 3 && titleNotWon(c),
    boardTag: '경기후기',
    title: (c) => `${c.opp}전 ${c.score} 직후 라커룸 분위기 상상도 하기 싫다…`,
    body: (c) =>
      `선수들 고개만 숙이고 터널로 들어가더라. 지금 ${c.rank}위인데 여기서 더 미끄러지면 시즌 농사 망함. 다음 경기는 무조건 잡아야 된다`,
    comments: () => [
      { text: `인터뷰에서 감독이 선수들 감싸줬으면 좋겠음` },
      { text: `이럴 때 주장이 한마디 해줘야 되는데` },
    ],
  },
  {
    id: 'ls-12',
    fits: all(hasMoreToPlay, sameSetupForLong),
    boardTag: '갈드컵',
    title: () => `우리 플랜 B 본 사람 있냐. 목격담 받는다`,
    body: (c) =>
      `${josa(c.formation, '과/와')} ${c.tacticName}만 ${c.streak}경기째다. ${c.opp}전 후반에 벤치에서 잠깐 일어났다가 도로 앉았다는 소문은 들었음`,
    comments: () => [
      { text: `훈련장 창고에서 봤다. 상자에 들어 있더라` },
      { text: `ㄴ 뜯지도 않은 거면 환불하자`, isReply: true },
    ],
  },
  {
    id: 'ls-13',
    fits: (c) => c.title === 'won' && hasMoreToPlay(c),
    boardTag: '경기후기',
    title: (c) => `우승 확정하고 지니까(${c.score}) 화도 안 난다`,
    body: (c) =>
      `${c.opp}한테 졌는데 순위표는 그대로 1위임 ㅋㅋ 이런 날 벤치 애들 실컷 뛰게 해주자`,
    comments: () => [
      { text: `지고도 웃는 시즌이 또 언제 오겠냐` },
      { text: `그래도 다치지만 말자. 남은 경기는 몸 관리가 먼저` },
    ],
  },
  {
    id: 'ls-14',
    boardTag: '실시간',
    title: (c) => `${c.opp}전 ${c.score}, 중계 끄고 설거지부터 했다`,
    body: () =>
      `그릇 다 씻고 나니까 좀 가라앉더라. 진 날에는 집안일이 잘 된다는 걸 이 팀 덕에 알았음`,
    comments: () => [
      { text: `우리 집 욕실이 요즘 제일 깨끗한 이유` },
      { text: `ㄴ 이기는 날에도 좀 해라 ㅋㅋ`, isReply: true },
    ],
  },
  {
    id: 'ls-15',
    fits: (c) => c.goalDiff !== undefined && c.goalDiff <= -2 && silentAfterSecond(c),
    boardTag: '경기후기',
    title: (c) => `${c.opp}전 ${c.score}, 두 번째 골 먹고 다들 발이 멈추더라`,
    body: (c) =>
      `첫 실점까지는 버틸 만했는데 그다음부터 서로 말이 없어짐. 우리 팀에서 제일 잘한 게 ${c.mom}(평점 ${c.momRating})인데 혼자서는 못 뒤집지`,
    comments: () => [
      { text: `나는 그 골에 과자 봉지 접었다` },
      { text: `이런 날은 스코어보다 표정이 더 아프다` },
    ],
  },
  {
    id: 'ls-16',
    fits: isAwayOrUnknown,
    boardTag: '경기후기',
    title: (c) => `[원정 후기] ${c.opp}까지 가서 ${c.score} 보고 왔다`,
    body: () =>
      `돌아오는 버스에서 아무도 말을 안 함. 휴게소 우동이 오늘 제일 잘한 일이었다`,
    comments: () => [
      { text: `원정 간 사람들 진짜 고생했다 ㅠㅠ` },
      { text: `ㄴ 우동은 국물까지 다 마셨다. 본전은 했음`, isReply: true },
    ],
  },
  {
    id: 'ls-17',
    fits: isHomeOrUnknown,
    boardTag: '실시간',
    title: (c) => `홈에서 ${c.score}… 집에 걸어왔다`,
    body: (c) =>
      `버스 타면 ${c.opp} 유니폼 볼 것 같아서 두 정거장 걸음. 생각 정리하기엔 딱 좋은 거리더라`,
    comments: () => [
      { text: `나는 세 정거장 걸었다. 내가 더 아픔` },
      { text: `홈에서 지면 돌아가는 길이 두 배로 길지` },
    ],
  },
  {
    id: 'ls-18',
    fits: (c) => c.goalDiff === -1,
    boardTag: '경기후기',
    title: (c) => `${c.opp}전 ${c.score} 지고 집에 오는데 신호등이 다 빨간불`,
    body: () => `세 번 연속 걸렸다. 네 번째는 초록불이었는데 내가 멍하니 있다가 놓침`,
    comments: () => [
      { text: `그 네 번째가 오늘 우리 팀이네` },
      { text: `ㄴ 뒤차가 빵 해줘서 알았다`, isReply: true },
    ],
  },
  {
    id: 'ls-19',
    fits: (c) => c.ourGoals === 0 && notRouted(c),
    boardTag: '갈드컵',
    title: (c) => `${c.opp}전 ${c.score}. 저쪽에도 골대가 있다고 누가 좀 알려줘라`,
    body: () => `지도 앱에 찍어봤더니 도보 1분이라고 나옴. 90분이면 왕복도 한참 한다`,
    comments: () => [
      { text: `가는 길에 수비수 네 명 서 있던데` },
      { text: `ㄴ 내비가 우회로도 없다고 함`, isReply: true },
    ],
  },
  {
    id: 'ls-20',
    fits: (c) => c.concededAt !== undefined && c.concededAt.some((minute) => minute <= 10) && notRouted(c),
    boardTag: '실시간',
    title: (c) => `${Math.min(...(c.concededAt ?? [1]))}분에 먹고 끝날 때까지 서서 봤다`,
    body: (c) => `앉으면 또 먹을까 봐 못 앉았음. ${c.opp}전 ${c.score}, 다리도 아프고 결과도 아프다`,
    comments: () => [
      { text: `물구나무서서 봤으면 이겼을 수도 있다` },
      { text: `ㄴ 스코어가 거꾸로 보이긴 했겠네`, isReply: true },
    ],
  },
  {
    id: 'ls-21',
    fits: (c) => c.venue === 'home',
    boardTag: '경기후기',
    title: () => `경기장에서 지하철역까지 아무도 말을 안 한다`,
    body: (c) => `${c.opp}전 ${c.score}. 같은 유니폼 수백 명이 발소리만 내면서 걸어감. 개찰구 삑 소리가 제일 컸다`,
    comments: () => [
      { text: `누가 한숨 쉬니까 옆 칸까지 따라 쉬더라` },
      { text: `ㄴ 그게 오늘 제일 잘 맞은 패스였다`, isReply: true },
    ],
  },
  {
    id: 'ls-22',
    fits: (c) => c.concededOnCounter === true && notRouted(c),
    boardTag: '실시간',
    title: () => `역습 한 번 맞는 동안 나는 물 마시고 있었다`,
    body: (c) => `컵 내려놓으니까 이미 골이었음. ${c.opp}전 ${c.score}, 오늘 물 한 모금이 제일 비쌌다`,
    comments: () => [
      { text: `빨대를 써라. 화면은 계속 볼 수 있다` },
      { text: `ㄴ 써봤는데 사레들려서 더 못 봄`, isReply: true },
    ],
  },
  {
    id: 'ls-23',
    fits: (c) => c.ourGoals === 0,
    boardTag: '경기후기',
    title: (c) => `${c.opp}전 ${c.score}. 하이라이트 3분짜리인데 우리 공격은 11초더라`,
    body: () => `잘못 쟀나 싶어서 두 번 재 봤음. 그중에 4초는 스로인이다`,
    comments: () => [
      { text: `나머지 2분 49초는 뭐가 나오냐` },
      { text: `ㄴ 우리 골키퍼 얼굴`, isReply: true },
    ],
  },
  {
    id: 'ls-24',
    boardTag: '실시간',
    title: () => `진 다음 날 출근해서 제일 먼저 한 일`,
    body: (c) => `메신저 프로필에서 ${c.club} 엠블럼 내리기. ${c.opp}전 ${c.score} 물어볼 사람이 사무실에 네 명이나 있다`,
    comments: () => [
      { text: `프로필 바뀐 거 보고 다 알았을걸` },
      { text: `ㄴ 다섯 명이 물어봄. 한 명은 축구도 안 본다`, isReply: true },
      { text: `이럴 때는 고양이 사진이 제일 안전하다` },
    ],
  },
  {
    id: 'ls-25',
    fits: (c) => (c.oppGoals ?? 0) >= 2,
    boardTag: '개념글',
    title: () => `물 새는 수도꼭지 고치는 영상을 세 편 봤다`,
    body: (c) => `똑똑 떨어지는 소리가 자꾸 ${c.opp}전 생각나게 해서. 고무 하나 갈았더니 딱 멈춤. 우리 수비에도 이거 되냐`,
    comments: () => [
      { text: `거기는 고무가 아니라 시멘트가 필요해 보이던데` },
      { text: `ㄴ 시멘트는 마르는 데 하루다. 그사이에 또 샌다`, isReply: true },
    ],
  },
  {
    id: 'ls-26',
    fits: (c) => c.venue === 'home' && c.ourGoals === 0,
    boardTag: '경기후기',
    title: () => `끝나고 응원 전단지로 종이비행기 접었다`,
    body: (c) => `${c.opp}전 ${c.score} 보고 관중석에서 하나 날려 봄. 골대 쪽으로 보냈는데 앞줄 아저씨 모자에 꽂혔다`,
    comments: () => [
      { text: `방향이 우리 슈팅이랑 비슷했네` },
      { text: `ㄴ 그래도 이건 어디든 들어가긴 했다`, isReply: true },
    ],
  },
  {
    id: 'ls-27',
    boardTag: '실시간',
    title: () => `마트 시식 코너에서 만두를 두 개 주셨다`,
    body: (c) => `${c.opp}전 ${c.score} 보고 바로 장 보러 갔더니 표정 관리가 안 됐나 봄. 말도 안 했는데 하나 더 얹어 주심`,
    comments: () => [
      { text: `이긴 날에는 몇 개 주시냐` },
      { text: `ㄴ 하나. 진 사람한테만 후하시다`, isReply: true },
    ],
  },
  {
    id: 'ls-28',
    boardTag: '갈드컵',
    title: (c) => `타임머신 생기면 ${c.opp}전 킥오프 10분 전으로 간다`,
    body: () => `가서 선발 명단을 바꾸는 게 아니라 내 리모컨을 숨길 거다. 그날 밤에 영화나 봤으면 얼마나 좋아`,
    comments: () => [
      { text: `가는 김에 나도 좀 말려줘라` },
      { text: `ㄴ 전화했는데 축구 봐야 된다고 끊던데`, isReply: true },
    ],
  },
  {
    id: 'ls-29',
    fits: (c) => (c.oppGoals ?? 0) >= 3 && c.ourGoals !== undefined,
    boardTag: '개념글',
    title: () => `실점을 세는 새로운 방법을 찾았다`,
    body: (c) => `하나, 둘, 많이. 이렇게 세면 ${c.opp}전도 "많이" 하나로 끝난다. 마음이 한결 편함`,
    comments: (c) => [
      { text: `그럼 우리 골은 어떻게 세냐` },
      {
        text:
          c.ourGoals === 0
            ? `ㄴ 아직 셀 일이 없었다`
            : c.ourGoals === 1
              ? `ㄴ 하나. 그건 아주 정확하게 센다`
              : c.ourGoals === 2
                ? `ㄴ 하나, 둘. 거기까지는 정확하다`
                : `ㄴ 그것도 많이. 그래서 비긴 걸로 치기로 했다`,
        isReply: true,
      },
    ],
  },
  {
    id: 'ls-30',
    boardTag: '실시간',
    title: () => `전기밥솥이 "맛있게 완성되었습니다" 하는데 울컥했다`,
    body: (c) => `오늘 완성된 건 그거 하나임. ${c.opp}전 ${c.score}`,
    comments: () => [
      { text: `밥솥을 감독 옆자리에 앉히자` },
      { text: `ㄴ 압박은 확실하겠네. 김도 제때 빼 주고`, isReply: true },
    ],
  },
  {
    id: 'ls-31',
    boardTag: '경기후기',
    title: () => `거실에 누워 있었더니 자동 청소기가 나를 피해서 갔다`,
    body: (c) => `세 번 피해 가더니 "장애물을 치워 주세요" 하고 멈춤. ${c.opp}전 ${c.score} 보고 40분째 못 일어나는 중`,
    comments: () => [
      { text: `우리 수비수보다 사람을 잘 알아보네` },
      { text: `ㄴ 근데 문턱에서 걸린다. 그건 우리 팀이랑 똑같음`, isReply: true },
    ],
  },
  {
    id: 'ls-32',
    // league places only, and a place that has had time to settle
    fits: (c) => !c.inEurope && c.rank >= 14 && c.round >= 8,
    boardTag: '갈드컵',
    title: (c) => `${c.rank}위 팀 팬으로 살면 생기는 능력`,
    body: (c) => `1. 남의 팀 경기를 마음 편하게 본다. 2. 우리 골키퍼 응원가를 제일 먼저 외운다. 3. ${c.opp}전 ${c.score} 보고도 밥을 먹는다`,
    comments: () => [
      { text: `4. 진 날에도 여기 들어온다` },
      { text: `ㄴ 그건 다들 만렙이다`, isReply: true },
    ],
  },
  {
    id: 'ls-33',
    boardTag: '경기후기',
    title: () => `식당 TV에 우리 경기가 나와서 등지고 앉았다`,
    body: (c) => `근데 앞에 앉은 친구 안경에 다 비치더라. ${c.opp}전 ${c.score}까지 선명하게`,
    comments: () => [
      { text: `안경 벗으라고 하지 그랬냐` },
      { text: `ㄴ 벗겼더니 걔가 반찬을 못 찾음`, isReply: true },
    ],
  },
  {
    id: 'ls-34',
    boardTag: '실시간',
    title: () => `경기 내내 어깨가 귀까지 올라가 있었다`,
    body: (c) => `안마기 빌려서 겨우 내렸는데 ${c.opp}전 ${c.score} 다시 떠올리니까 도로 올라감`,
    comments: () => [
      { text: `그래서 해설이 안 들렸구나` },
      { text: `ㄴ 안 들려서 오히려 좋았다`, isReply: true },
    ],
  },
  {
    id: 'ls-35',
    fits: (c) => c.oppGoals !== undefined,
    boardTag: '개념글',
    title: () => `옆집 할아버지가 우리 경기를 바둑으로 설명해 주셨다`,
    body: (c) => `"오늘은 ${c.oppGoals}집 내줬구먼" 하심. ${c.opp}전 ${c.score}, 바둑 둘 줄도 모르는데 다 알아들었다`,
    comments: () => [
      { text: `훈수는 안 두시더냐` },
      { text: `ㄴ "가운데를 비워 두면 못써." 감독님 들으셨죠`, isReply: true },
    ],
  },
  {
    id: 'ls-36',
    boardTag: '개념글',
    title: () => `진 날 해 먹는 볶음밥 레시피 공유한다`,
    body: (c) => `1. 양파를 썬다. 이때 울어 둔다. 2. ${c.opp}전 생각하면서 센 불에 볶는다. 3. 소금은 안 넣어도 됨`,
    comments: () => [
      { text: `소금은 왜 빼냐` },
      { text: `ㄴ 1번에서 이미 들어갔다`, isReply: true },
    ],
  },
];

/** 3. Normal Win / Draw (varied angles) */
export const NORMAL_MATCH_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'nm-1',
    fits: all(isWin, heroIsOutfield, (c) => (c.goalDiff ?? 1) <= 1 && c.momInvolved !== false),
    boardTag: '경기후기',
    title: (c) => `${c.opp}전 ${c.score} 꾸역승이냐 실력이냐? 솔직 후기 간다`,
    body: (c) =>
      `중간에 살짝 답답하긴 했는데 결국 ${c.mom}(평점 ${c.momRating})${josaOf(c.mom, '이/가')} 해결해 주네 ㅋㅋ ${
        inTitleTalk(c) ? '원래 우승하는 팀은 안 풀리는 날에도 승점은 챙김' : '안 풀리는 날에 이겨야 순위가 올라가더라'
      }`,
    comments: (c) => [
      { text: `이기면 장땡이지 ㅋㅋ 잘하고 지는 것보다 백 배 낫다` },
      { text: `${c.mom} 요즘 국밥이네 믿고 쓴다` },
      { text: `ㄴ 저러다 부상 올까 봐 무섭다 ㅠㅠ 좀 쉬게 해줘`, isReply: true },
    ],
  },
  {
    id: 'nm-2',
    // a draw away to a side far below us is not "enough"
    fits: all(
      isNotLoss,
      hasMoreToPlay,
      isAwayOrUnknown,
      (c) => c.result === 'W' || c.oppRank === undefined || c.oppRank <= c.rank + 4,
    ),
    boardTag: '실시간',
    title: (c) => `${c.opp} 원정 ${josa(c.score, '이면/면')} 할 만큼 했다`,
    body: (c) =>
      `${c.opp} 원정 쉽지 않은데 승점 챙겨 왔네. 지금 ${c.rank}위(승점 ${c.points}). 다음 라운드 준비하자`,
    comments: () => [
      { text: `원정은 안 지면 반은 먹고 들어가는 거임` },
      { text: `막판에 한 골 더 넣었으면 좋았을 텐데 아쉽` },
      { text: `ㄴ 욕심부리다 지고 오는 것보단 낫지 ㅋㅋ`, isReply: true },
    ],
  },
  {
    id: 'nm-3',
    boardTag: '경기후기',
    title: (c) => 
      `${c.momIsOurs ? '오늘 MOM은' : '오늘 우리 팀에서 제일 잘한 건'} ${c.mom} 맞는데, 숨은 1등 공신 따로 있지 않냐?`,
    body: (c) =>
      `${c.opp}전(${c.score}) 보면서 느낀 건데 공 없는 쪽에서 계속 뛰어 주는 애들이 있더라. 그게 눈에 안 띄어서 그렇지`,
    comments: () => [
      { text: `이런 건 경기장 가야 보임. 중계는 공만 따라다녀서` },
      { text: `난 뒤에서 커버 들어간 애들한테 한 표` },
      { text: `ㄴ 이거 맞다. 카메라에 안 잡혀서 그렇지 제일 많이 뛰었음`, isReply: true },
    ],
  },
  {
    id: 'nm-4',
    fits: (c) => c.goalDiff === undefined || Math.abs(c.goalDiff) <= 1,
    boardTag: '실시간',
    title: (c) => `${c.round}라운드 ${c.opp}전 ${c.score} 종료… 심장 쫄깃했다`,
    body: () =>
      `막판 10분은 앉아서 못 보겠더라. 우리 팀 경기 편하게 보는 사람 있긴 하냐`,
    comments: () => [
      { text: `휘슬 불 때까지 리모컨 꽉 쥐고 있었음` },
      { text: `우리 팀 경기 볼 때 청심환은 필수임` },
    ],
  },
  {
    id: 'nm-5',
    // nobody counts on once first place is settled
    fits: all(titleNotWon, (c) => (c.remainingRounds ?? 3) >= 3),
    boardTag: '개념글',
    title: (c) => `[데이터] ${c.round}라운드까지 ${c.club} 승점 ${c.points}점, ${c.rank}위`,
    body: (c) =>
      `${c.opp}전 ${c.score}까지 넣고 계산하면 경기당 ${(c.points / Math.max(1, c.round)).toFixed(2)}점임. 이 속도로 끝까지 가면 몇 위일지 각자 계산해 보자`,
    comments: () => [
      { text: `데이터충 개추 ㅋㅋ 난 계산기 말고 순위표만 믿는다` },
      { text: `유스 애들도 슬슬 출전 시간 챙겨주자` },
      { text: `ㄴ ㅇㅈ 지금부터 어린애들 키워놔야 나중에 편함`, isReply: true },
    ],
  },
  {
    id: 'nm-6',
    fits: all(isNotLoss, hasMoreToPlay, (c) => Boolean(c.inEurope) || c.round >= 4),
    boardTag: '경기후기',
    title: (c) => `${c.opp}전 ${c.score}… 감독님 다음 경기엔 로테이션 좀 돌리시죠`,
    body: () =>
      `결과는 나쁘지 않은데 주전들 후반 되니까 다리가 무거워 보임. 벤치 애들도 한 번씩 써주자`,
    comments: (c) => [
      {
        text: c.cupAlive
          ? `ㄹㅇ 컵이랑 리그 같이 돌리면 주전 금방 퍼짐`
          : `ㄹㅇ 매번 같은 11명이면 주전 금방 퍼짐`,
      },
      { text: `벤치에서 기다리는 애들 풀 죽기 전에 한 경기씩 넣어주자` },
    ],
  },
  {
    id: 'nm-7',
    fits: all(isWin, (c) => (c.goalDiff ?? 1) <= 1),
    boardTag: '경기후기',
    title: (c) => `${c.opp}전 ${c.score}, 화려하진 않아도 실속은 챙겼다`,
    body: (c) =>
      `매 경기 대승할 수는 없는 법. ${c.mom}(평점 ${c.momRating}) 하나 잘해주고 나머지가 버텨주면 이런 경기도 이긴다`,
    comments: (c) => [
      {
        text: inTitleTalk(c)
          ? `이런 빡빡한 경기에서 승점 안 흘리는 팀이 결국 우승하더라`
          : `이런 빡빡한 경기를 챙겨야 나중에 순위표가 덜 아프다`,
      },
      { text: `이기는 법을 아는 팀이 돼가는 중` },
    ],
  },
  {
    id: 'nm-8',
    fits: all(sameSetupForLong, (c) => c.oppPressing === true && c.concededOnCounter !== true),
    boardTag: '실시간',
    title: (c) => `오늘 ${c.club} 보면서 느낀 점: ${josa(c.tacticName, '이/가')} 이제 몸에 붙었다`,
    body: (c) =>
      `${josa(c.opp, '이/가')} 앞에서부터 붙는데도 당황 안 하고 풀어 나오더라. 처음 이거 할 땐 보는 내가 더 불안했는데`,
    comments: () => [
      { text: `벤치 안 보고 선수들끼리 손짓으로 맞추는 거 봄?` },
      { text: `ㄴ 봄. 이제 체력만 챙기자`, isReply: true },
    ],
  },
  {
    id: 'nm-9',
    fits: hasMoreToPlay,
    boardTag: '경기후기',
    title: (c) => `[스탯 정리] ${c.club} ${c.rank}위, 승점 ${c.points}점`,
    body: (c) =>
      `${c.opp}전(${c.score})까지 반영. 캡처해 뒀다가 시즌 끝나고 다시 본다`,
    comments: () => [
      { text: `이런 정리글 좋다. 매 라운드 올려줘` },
      { text: `순위표보다 이게 눈에 더 잘 들어옴` },
    ],
  },
  {
    id: 'nm-10',
    fits: heroIsOutfield,
    boardTag: '개념글',
    title: (c) => `${c.mom} 평점 ${c.momRating} 나온 거 다 이유가 있음`,
    body: (c) =>
      `${c.opp}전(${c.score}) 다시 돌려봤는데 공 뺏긴 다음에 제일 먼저 뛰는 게 저 선수더라. 기록지엔 안 나오는 거`,
    comments: () => [
      { text: `궂은일 다 해줘서 진짜 고마운 선수` },
      { text: `이런 선수가 한 명은 있어야 시즌을 버팀` },
    ],
  },
  {
    id: 'nm-11',
    fits: (c) => isNotLoss(c) && (c.ourGoals ?? 0) + (c.oppGoals ?? 0) <= 2,
    boardTag: '실시간',
    title: (c) => `${c.opp}전 ${c.score}, 재미는 몰라도 승점은 챙겼다`,
    body: (c) =>
      `화려한 패스워크도 좋은데 난 이런 경기가 더 좋더라. 지금 ${c.rank}위, 승점 ${c.points}점`,
    comments: () => [
      { text: `시즌 막판 가면 이런 1점 3점이 순위를 가르더라` },
      { text: `지지 않는 것도 실력이다` },
    ],
  },
  {
    id: 'nm-12',
    fits: all(isWin, heroIsOutfield, (c) => c.momPlayedFull !== false),
    boardTag: '경기후기',
    title: (c) => `오늘 ${c.club} 끝까지 안 놓더라 (${c.score})`,
    body: (c) =>
      `후반 65분 넘어서 다들 발 무거워지는데 ${c.mom}(평점 ${c.momRating})${josaOf(c.mom, '이/가')} 손짓하면서 끌고 가더라. 주장 완장은 저런 선수가 차야지`,
    comments: () => [
      { text: `마지막까지 걷는 애가 하나도 없더라` },
      { text: `이런 경기 이기고 나면 라커룸 분위기가 달라짐` },
    ],
  },
  {
    id: 'nm-13',
    fits: (c) => (c.oppGoals ?? 0) === 0 && (c.concededPerGame ?? 1) <= 1.3,
    boardTag: '개념글',
    title: (c) => `${c.club} ${c.formation}, 요즘 조직력 꽤 괜찮지 않냐`,
    body: (c) =>
      `${c.opp}전(${c.score})에서 위기가 몇 번 있었는데 라인 간격이 안 무너지더라. 부르지도 않았는데 알아서 메꿈`,
    comments: () => [
      { text: `옆에 누가 뛰는지 아니까 저게 되는 거` },
      { text: `이 멤버 오래오래 같이 뛰었으면 좋겠다 ㅠㅠ` },
    ],
  },
  {
    id: 'nm-14',
    fits: isWin,
    boardTag: '실시간',
    title: (c) => `${c.opp}전 ${c.score}, 오늘은 별일 없이 잘 잔다`,
    body: (c) =>
      `이긴 날은 이불 속에서 하이라이트 한 번 더 보고 자는 게 규칙임. 우리 팀 최고 평점은 ${c.mom}(${c.momRating})`,
    comments: () => [
      { text: `나는 두 번 보고 잔다` },
      { text: `진 날에는 아무것도 안 보고 누움 ㅋㅋ` },
    ],
  },
  {
    id: 'nm-15',
    fits: (c) => c.result === 'D',
    boardTag: '경기후기',
    title: (c) => `${josa(c.opp, '과/와')} ${c.score}. 이거 잘 비긴 거냐 못 비긴 거냐`,
    body: (c) =>
      `한 시간째 생각 중인데 아직 결론이 안 남. 승점 1점 더해서 ${c.points}점. 내일 순위표 보고 다시 생각한다`,
    comments: () => [
      { text: `잘 비겼으면 이 글을 안 썼을 듯` },
      { text: `지고 있다가 비기면 기쁘고 이기고 있다가 비기면 눈물 남` },
      { text: `ㄴ 결국 똑같은 1점인데 말이지`, isReply: true },
    ],
  },
  {
    id: 'nm-16',
    fits: (c) => isNotLoss(c) && isHomeOrUnknown(c),
    boardTag: '경기후기',
    title: (c) => `[직관] ${c.opp}전 ${c.score} 보고 왔다. 사진은 흔들려서 없음`,
    body: (c) =>
      `자리가 골대 뒤라 반대쪽 골문은 하나도 안 보였는데 소리로 다 알겠더라. ${c.mom} 이름 부를 때 제일 컸음`,
    comments: () => [
      { text: `골대 뒤가 원래 제일 재밌는 자리임` },
      { text: `사진 흔들린 건 신났다는 증거지` },
    ],
  },
  {
    id: 'nm-17',
    fits: (c) => c.result === 'D' && (c.ourGoals ?? 1) >= 1,
    boardTag: '갈드컵',
    title: (c) => `${c.score}, 넣은 게 아깝냐 먹은 게 아깝냐`,
    body: (c) =>
      `${c.opp}전 두 팀 다 골은 넣었는데 이긴 팀은 없음. 나는 먹은 게 더 아깝다`,
    comments: () => [
      { text: `둘 다 아까움. 그래서 더 짜증남` },
      { text: `공격수 팬은 먹은 거 탓하고 수비수 팬은 못 넣은 거 탓함 ㅋㅋ` },
    ],
  },
  {
    id: 'nm-18',
    fits: (c) => c.title === 'won' && hasMoreToPlay(c),
    boardTag: '실시간',
    title: (c) => `우승 정해 놓고 보는 경기(${c.score})는 이런 맛이구나`,
    body: (c) =>
      `${c.opp}전 내내 순위 계산 한 번도 안 했음. 남은 경기는 어린 애들 뛰는 거나 보면 좋겠다`,
    comments: () => [
      { text: `계산기 앱 지웠다 ㅋㅋ` },
      { text: `긴장이 안 되니까 과자가 맛있음` },
    ],
  },
];

/**
 * v12.91.0: fan talk that claims nothing about how the match went, so it is true after any result.
 * Used only when a round has no other fresh subject for a second post.
 */
export const FAN_BOARD_TALK_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'bt-1',
    boardTag: '실시간',
    title: () => `경기 끝나고 다들 뭐 하냐`,
    body: (c) => `나는 유니폼 그대로 입고 편의점 왔음. 계산대 직원이 ${c.opp}전 어떻게 됐냐고 물어보네 ㅋㅋ`,
    comments: () => [
      { text: `유니폼 입고 가면 꼭 누가 말 걸더라` },
      { text: `난 설거지하면서 하이라이트 틀어놨다` },
    ],
  },
  {
    id: 'bt-2',
    boardTag: '경기후기',
    title: () => `집에 유니폼 몇 벌 있냐 솔직하게 적어라`,
    body: () => `세어 보니까 네 벌. 한 벌은 아직 가격표도 안 뗐음`,
    comments: () => [
      { text: `일곱 벌. 가족은 두 벌로 알고 있음` },
      { text: `ㄴ 이 댓글 지워라 증거 남는다 ㅋㅋ`, isReply: true },
    ],
  },
  {
    id: 'bt-3',
    boardTag: '실시간',
    title: (c) => `${c.opp}전 다시보기 돌리는 사람 있냐`,
    body: () => `결과 다 알고 보는데도 똑같은 데서 소리가 나옴`,
    comments: () => [
      { text: `나도 지금 전반 보는 중` },
      { text: `두 번째 볼 때 안 보이던 게 보임` },
    ],
  },
  {
    id: 'bt-4',
    boardTag: '갈드컵',
    title: () => `소파 자리 정해져 있는 사람 손`,
    body: () => `왼쪽 끝 자리 뺏기면 그날은 불안해서 경기를 못 보겠음`,
    comments: () => [
      { text: `나는 바닥. 소파에 앉으면 졸림` },
      { text: `동생이 내 자리 앉아 있길래 돈 주고 바꿨다` },
    ],
  },
  {
    id: 'bt-5',
    boardTag: '실시간',
    title: () => `축구 안 보는 사람이랑 사는 사람 있냐`,
    body: () => `경기 날마다 거실 TV 협상이 제일 어렵다. 이번엔 설거지 사흘로 합의 봤음`,
    comments: () => [
      { text: `나는 화장실 청소로 합의했다` },
      { text: `ㄴ 다들 비싸게 주고 보네 ㅋㅋ`, isReply: true },
    ],
  },
  {
    id: 'bt-6',
    boardTag: '경기후기',
    title: () => `순위표 하루에 몇 번 보냐`,
    body: (c) => `안 바뀌는 거 아는데 우리 ${c.rank}위 자리를 자꾸 눌러 보게 됨`,
    comments: () => [
      { text: `출근길에 한 번 점심에 한 번 자기 전에 한 번` },
      { text: `나는 아예 바탕화면이다` },
    ],
  },
  {
    id: 'bt-7',
    boardTag: '실시간',
    title: () => `조카한테 우리 팀 선수 이름 가르치는 중`,
    body: (c) => `제일 먼저 외운 게 ${c.mom}임. 발음은 아직 엉망인데 듣기 좋다`,
    comments: () => [
      { text: `조기교육 잘하고 있네` },
      { text: `두 번째로는 누구 가르칠 거냐` },
    ],
  },
  {
    id: 'bt-8',
    boardTag: '갈드컵',
    title: () => `응원할 때 하는 버릇 하나씩 적고 가라`,
    body: () => `나는 경기 전에 양말을 꼭 왼쪽부터 신음. 효과는 모르겠고 그냥 못 끊겠다`,
    comments: () => [
      { text: `경기 중에 물 안 마심. 이유는 나도 모름` },
      { text: `나는 킥오프 때 꼭 서 있어야 됨` },
    ],
  },
  {
    id: 'bt-9',
    fits: hasMoreToPlay,
    boardTag: '실시간',
    title: () => `다음 경기 같이 볼 사람 구함`,
    body: () => `혼자 보면 너무 조용하고 술집은 너무 시끄럽다. 딱 세 명만 모이면 좋겠음`,
    comments: () => [
      { text: `나 간다. 과자는 내가 가져감` },
      { text: `ㄴ 그럼 나는 음료`, isReply: true },
    ],
  },
  {
    id: 'bt-10',
    boardTag: '경기후기',
    title: () => `점심시간에 축구 얘기할 사람이 없다`,
    body: (c) => `${c.opp}전 얘기하고 싶어서 입이 근질근질한데 회사에 나 말고 보는 사람이 없네. 그래서 여기 왔음`,
    comments: () => [
      { text: `잘 왔다. 여기는 하루 종일 그 얘기만 함` },
      { text: `우리 회사는 전부 상대 팀 팬이라 더 괴롭다` },
    ],
  },
  {
    id: 'bt-11',
    boardTag: '실시간',
    title: () => `직관 갈 때 뭐 챙겨 가냐`,
    body: () => `나는 방석, 보온병, 목도리. 여름에도 목도리는 챙김`,
    comments: () => [
      { text: `보조 배터리 없으면 집에 갈 때 고생한다` },
      { text: `ㄴ 방석은 진짜 필수다`, isReply: true },
    ],
  },
  {
    id: 'bt-12',
    boardTag: '개념글',
    title: () => `선수 이름 새긴 유니폼 살까 등번호만 살까`,
    body: (c) => `장바구니에 ${c.mom} 넣어 놓고 사흘째 고민 중임`,
    comments: () => [
      { text: `사고 나서 고민해라` },
      { text: `나는 내 이름 새겼다. 후회 없음` },
    ],
  },
  {
    id: 'bt-13',
    boardTag: '실시간',
    title: () => `경기 날 저녁 메뉴 추천 좀`,
    body: () => `매번 치킨 시키다 보니 배달 기사님이 우리 팀 순위까지 알고 계심`,
    comments: () => [
      { text: `족발도 좋다. 한 손으로 먹을 수 있음` },
      { text: `라면은 안 된다. 물 올려놓고 골 들어가면 다 불음` },
    ],
  },
  {
    id: 'bt-14',
    boardTag: '경기후기',
    title: () => `중계 소리 켜고 보냐 끄고 보냐`,
    body: () => `나는 끄고 본다. 해설 듣다 보면 내가 자꾸 대답하게 됨`,
    comments: () => [
      { text: `관중 소리만 나오는 중계 있으면 돈 낸다` },
      { text: `ㄴ 나도 그거면 가입함`, isReply: true },
    ],
  },
  {
    id: 'bt-15',
    boardTag: '갈드컵',
    title: () => `우리 구단 모자 쓰고 다니는 사람 있냐`,
    body: () => `어제 지하철에서 같은 모자 쓴 분이랑 눈 마주쳐서 둘 다 고개만 끄덕였음`,
    comments: () => [
      { text: `그 어색한 인사 뭔지 안다 ㅋㅋ` },
      { text: `나는 겨울에만 쓴다. 여름엔 땀 차서` },
    ],
  },
  {
    id: 'bt-16',
    boardTag: '실시간',
    title: () => `야식 참고 경기 보는 법 아는 사람`,
    body: () => `경기는 90분이면 끝나는데 야식이랑은 밤새 싸운다. 오늘도 야식 승`,
    comments: () => [
      { text: `양치하고 앉으면 좀 낫다` },
      { text: `포기하면 편하다` },
    ],
  },
  {
    id: 'bt-17',
    boardTag: '개념글',
    title: () => `경기장 처음 간 날 기억나는 사람`,
    body: () => `나는 경기 내용은 하나도 기억 안 나고 계단 올라가서 잔디 보이던 순간만 기억남`,
    comments: () => [
      { text: `나는 아빠가 사준 핫도그만 기억난다` },
      { text: `ㄴ 그게 다 추억이지`, isReply: true },
    ],
  },
  {
    id: 'bt-18',
    boardTag: '실시간',
    title: () => `친구한테 우리 팀 응원하라고 꼬시는 중`,
    body: (c) => `선수 이름 다섯 명 외우면 밥 사준다고 했더니 벌써 ${c.mom}까지 외워 옴`,
    comments: () => [
      { text: `밥 한 끼로 팬 한 명이면 싸다` },
      { text: `나도 그렇게 끌려왔는데 못 나가는 중` },
    ],
  },
  {
    id: 'bt-19',
    boardTag: '경기후기',
    title: () => `경기 다음 날 회사에서 티 나는 사람`,
    body: (c) => `옆자리 분이 내 얼굴만 보고 ${c.opp}전 결과를 맞히더라`,
    comments: () => [
      { text: `나는 커피 주문하는 목소리부터 다르대` },
      { text: `팀장님도 같은 팀 팬이라 서로 다 안다` },
    ],
  },
  {
    id: 'bt-20',
    boardTag: '갈드컵',
    title: () => `책상에 뭐 올려놨는지 자랑하고 가라`,
    body: () => `구단 머그컵 하나, 미니 축구공 하나. 공은 하루에 백 번쯤 만지는 듯`,
    comments: () => [
      { text: `선수 사인 액자. 자랑할 게 이거밖에 없음` },
      { text: `나는 날짜 다 지난 구단 달력 아직도 못 버렸다` },
    ],
  },
  {
    id: 'bt-21',
    boardTag: '실시간',
    title: () => `버스에서 이어폰 끼고 경기 보다가 소리 지른 사람`,
    body: () => `나다. 기사님이 거울로 쳐다보셨고 나는 두 정거장 먼저 내렸다`,
    comments: () => [
      { text: `골이면 봐줘야지` },
      { text: `ㄴ 우리 골이 아니었던 게 문제임`, isReply: true },
    ],
  },
  {
    id: 'bt-22',
    boardTag: '경기후기',
    title: () => `킥오프 때 배터리 70%, 끝나니까 3%`,
    body: (c) => `${c.opp}전 보면서 충전기 찾느라 집 안을 세 바퀴 돌았음. 충전기는 내 주머니에 있었다`,
    comments: () => [
      { text: `그래서 나는 TV로 본다. TV는 배터리가 없음` },
      { text: `3% 남기고 다 본 게 어디냐` },
    ],
  },
  {
    id: 'bt-23',
    boardTag: '갈드컵',
    title: (c) => `차 뒤에 ${c.club} 스티커 붙이고 다니는 거 괜찮냐`,
    body: () => `어제 붙였는데 그 뒤로 끼어들기를 못 하겠음. 내가 욕먹으면 구단이 같이 먹잖아`,
    comments: () => [
      { text: `나는 그거 붙이고 나서 과태료가 없어졌다` },
      { text: `주차장에서 내 차 찾기는 편하더라` },
    ],
  },
  {
    id: 'bt-24',
    boardTag: '실시간',
    title: () => `경기 날 알람 몇 개 맞추냐`,
    body: () => `다섯 개. 세 번째까지는 끄고 자고 네 번째에 짜증 내고 다섯 번째에 일어남`,
    comments: () => [
      { text: `나는 하나. 대신 폰을 화장실에 둔다` },
      { text: `ㄴ 이건 좀 배워 간다`, isReply: true },
    ],
  },
  {
    id: 'bt-25',
    boardTag: '개념글',
    title: (c) => `고양이 이름 ${josa(c.mom, '으로/로')} 지었다`,
    body: () => `동물병원에서 이름 부르는데 대기실에 있던 아저씨 한 분이 벌떡 일어나심`,
    comments: () => [
      { text: `그 아저씨랑 친구 해라` },
      { text: `우리 집 개는 이름이 감독님임. 말은 안 듣고 시키기만 함` },
    ],
  },
  {
    id: 'bt-26',
    // the silence of a friend is only funny on the night we won
    fits: (c) => c.result === 'W',
    boardTag: '실시간',
    title: (c) => `${c.opp} 팬 친구가 답장을 안 한다`,
    body: (c) => `경기 전에는 이모티콘 열 개 보내더니 ${c.score} 뒤로는 읽음 표시만 뜬다`,
    comments: () => [
      { text: `지금 전화 걸어봐라` },
      { text: `ㄴ 지하철이라 안 들린다는데 뒤에서 세탁기 도는 소리 남`, isReply: true },
    ],
  },
  {
    id: 'bt-27',
    fits: (c) => c.result === 'L',
    boardTag: '경기후기',
    title: () => `진 날 저녁은 다들 뭐 먹냐`,
    body: (c) => `${c.opp}전 끝나고 입맛 없다고 해놓고 떡볶이 2인분 시켰음. 내가 생각해도 어이가 없다`,
    comments: () => [
      { text: `매운 거. 울어도 티가 안 남` },
      { text: `ㄴ 나는 양파를 썬다. 같은 원리임`, isReply: true },
    ],
  },
  {
    id: 'bt-28',
    fits: (c) => c.result === 'D',
    boardTag: '갈드컵',
    title: () => `비긴 날은 축하를 해야 되냐 위로를 해야 되냐`,
    body: (c) => `${c.score}. 아내가 어떻게 됐냐고 묻는데 고개를 끄덕이지도 젓지도 못하고 서 있었음`,
    comments: () => [
      { text: `대각선으로 흔들면 됨` },
      { text: `그냥 배고프다고 해라. 그건 확실하잖아` },
    ],
  },
  {
    id: 'bt-29',
    boardTag: '갈드컵',
    title: () => `응원 목도리 빨아도 되는 거냐`,
    body: () => `이긴 날마다 두르고 있던 거라 손을 못 대겠음. 세탁기 앞에 십 분째 서 있다`,
    comments: () => [
      { text: `울 세탁으로 돌리면 기운은 안 빠진다더라` },
      { text: `ㄴ 누가 그래`, isReply: true },
      { text: `두 개 사서 번갈아 써라` },
    ],
  },
  {
    id: 'bt-30',
    boardTag: '개념글',
    title: () => `아버지랑 같이 경기 보는 사람 있냐`,
    body: (c) => `우리 아버지는 선수를 다 등번호로 부르심. ${josa(c.mom, '이/가')} 누구냐고 하셔서 번호 알려드리니까 바로 아시더라`,
    comments: () => [
      { text: `우리 아버지는 심판 이름만 외우심` },
      { text: `등번호 바뀌는 날 난리 나겠네 ㅋㅋ` },
    ],
  },
];

/** 4. Golden Boot / Assist / League Leaders Debate (5 distinct angles) */
export const GOLDEN_RACE_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'gr-1',
    // a race is two names within reach of each other
    fits: all(hasMoreToPlay, (c) => c.rivalScorerKnown !== false && Math.abs(c.goals - c.otherGoals) <= 3 && c.goals >= 5),
    boardTag: '갈드컵',
    hotWeight: 2,
    title: (c) => `득점왕 ${c.player}(${c.goals}골) vs ${c.otherPlayer}(${c.otherGoals}골) 누가 먹냐??`,
    body: (c) => {
      const ours = `${c.uclKnockout ? '챔스에서' : `${c.round}라운드까지`} ${c.player} ${goalAssistText(c.goals, c.assists)}.`;
      return c.otherGoals > c.goals
        ? `${ours} ${c.otherClub} ${josa(c.otherPlayer, '이/가')} ${c.otherGoals}골이라 지금은 쫓아가는 쪽임 ㅋㅋ 잡을 수 있냐?`
        : `${ours} ${c.otherClub} ${c.otherPlayer}도 ${c.otherGoals}골이라 만만치 않음 ㅋㅋ 다들 한 표씩 던지고 가라`;
    },
    comments: (c) =>
      c.otherGoals > c.goals
        ? [
            {
              text:
                c.otherGoals - c.goals === 1
                  ? `한 골 차는 전반에도 따라잡는다. 아직 모름`
                  : c.otherGoals - c.goals === 2
                    ? `두 골 차면 하루 잘 터지면 끝이다. 아직 모름`
                    : `세 골 차면 해트트릭 한 번이다. 아직 모름`,
            },
            { text: `지금 앞서 있는 건 ${c.otherPlayer}임. 숫자는 거짓말 안 함` },
            { text: `ㄴ 그 숫자 시즌 끝나고 다시 보자 ㅋㅋㅋ`, isReply: true },
          ]
        : [
            { text: `닥전이지 ㅋㅋ ${josa(c.player, '은/는')} 요즘 골대가 두 배로 보일 듯` },
            { text: `팀 지원 생각하면 ${josa(c.otherPlayer, '이/가')} 더 대단한 거 아니냐?` },
            { text: `ㄴ 변명 말고 시즌 끝나고 골 수로 얘기하자 ㅋㅋㅋ`, isReply: true },
          ],
  },
  {
    id: 'gr-2',
    fits: all(hasMoreToPlay, ratedAtLeast(6.8), (c) => contributions(c) >= 8 && contributions(c) * 2 >= c.round),
    boardTag: '개념글',
    title: (c) =>
      c.round <= (c.remainingRounds ?? c.round)
        ? `${c.player} 벌써 공격포인트 ${c.goals + c.assists}개… 눈을 의심함`
        : `${c.player} 올 시즌 공격포인트 ${c.goals + c.assists}개, 세다가 손가락 모자람`,
    body: (c) =>
      `${goalAssistText(c.goals, c.assists)}, 평균 평점 ${c.playerRating}. 이름 적어 내면 일단 1인분은 깔고 시작함. 다음 상대 수비수 벌써 딱하다`,
    comments: () => [
      { text: `이러다 월드 베스트 11에 이름 올리겠는데 ㅋㅋㅋ` },
      { text: `막아본 수비수 인터뷰 좀 보고 싶다` },
      { text: `ㄴ 둘이 붙어도 기어코 하나씩 박더라 무서운 놈`, isReply: true },
    ],
  },
  {
    id: 'gr-3',
    boardTag: '실시간',
    title: (c) => `${c.player}(${goalAssistText(c.goals, c.assists)}) 없었으면 ${c.club} 지금 어디쯤 있을까`,
    body: () =>
      `지금 라커룸에 이 사람보다 많이 넣은 선수가 없음 ㅋㅋㅋ 제발 다치지만 마라. 비 오는 날은 집 밖에도 나가지 마`,
    comments: () => [
      { text: `원맨팀 소리 듣긴 싫은데 반박이 안 되네 ㅠㅠ` },
      { text: `ㄴ 에이스가 넣고 나머지가 받쳐주는 게 원래 강팀임 ㅋㅋ`, isReply: true },
    ],
  },
  {
    id: 'gr-4',
    // a name for the Ballon d'Or: goals, form, a side near the top, and not on the night of a defeat
    fits: all(
      hasMoreToPlay,
      ratedAtLeast(7.2),
      (c) => c.goals >= 8 && c.result !== 'L' && (Boolean(c.inEurope) || c.rank <= 4),
    ),
    boardTag: '갈드컵',
    title: (c) => `올해 발롱도르 얘기에 ${c.player}(평점 ${c.playerRating}) 이름은 왜 안 나옴?`,
    body: (c) =>
      `${c.inEurope ? '챔스에서만' : `리그 ${c.rank}위 팀에서`} ${goalAssistText(c.goals, c.assists)}인데. 결국 트로피로 갈리겠지만 후보엔 넣어줘야지`,
    comments: (c) => [
      { text: `트로피 하나만 들면 ${c.player} 이름 무조건 나온다` },
      { text: `다른 리그에도 괴물이 많아서 쉽진 않음` },
    ],
  },
  {
    id: 'gr-5',
    fits: all(hasMoreToPlay, ratedAtLeast(6.8), (c) => contributions(c) >= 8 && c.playerPosition !== 'DF'),
    boardTag: '개념글',
    title: (c) => `이번 주 ${c.player} 막아야 되는 감독은 무슨 생각 할까 ㅋㅋ`,
    body: (c) =>
      `평점 ${c.playerRating}에 공격포인트 ${c.goals + c.assists}개. 붙으면 돌아 나가고 떨어지면 때리는데 어쩌라고`,
    comments: () => [
      { text: `사기캐네 ㅋㅋㅋ 누가 데려왔냐 상 줘라` },
      { text: `부상 방지 부적이라도 붙여놔라 진심으로` },
    ],
  },
  {
    id: 'gr-6',
    boardTag: '실시간',
    title: (c) => `조카가 ${c.player} 세리머니만 하고 다닌다`,
    body: (c) =>
      `${c.goals}골 넣는 동안 하도 봐서 외웠다고 함. 식탁에서도 해서 형수님한테 혼났음`,
    comments: () => [
      { text: `우리 애는 거실 소파가 골대임` },
      { text: `ㄴ 우리 집은 냉장고. 자석 다 떨어짐`, isReply: true },
    ],
  },
  {
    id: 'gr-7',
    fits: (c) => c.playerPlayedLast !== false && c.goals >= 5 && c.playerPosition !== 'DF',
    boardTag: '개념글',
    title: (c) => `${c.player} 골 ${c.goals}개, 들어갈 거 아는데도 볼 때마다 일어난다`,
    body: () =>
      `첫 골부터 다시 돌려봤음. 결과를 다 아는데 손은 왜 올라가냐. 소파 스프링이 먼저 나가게 생겼다`,
    comments: () => [
      { text: `이걸 다 돌려본 사람이 더 대단함` },
      { text: `ㄴ 지금 두 바퀴째다`, isReply: true },
    ],
  },
  {
    id: 'gr-8',
    fits: (c) => nightToEnjoy(c) && c.playerApps !== undefined && c.playerApps >= 5 && c.goals * 2 >= c.playerApps,
    boardTag: '실시간',
    title: (c) => `${c.player} ${c.playerApps}경기 ${c.goals}골이라 아랫집이 결과를 먼저 안다`,
    body: () => `골 들어갈 때마다 바닥을 구르니까 계단에서 만나면 몇 골 넣었냐고 물어보심. 과일 들고 내려갔다 왔음`,
    comments: () => [
      { text: `매트 깔아라. 이 선수는 앞으로도 넣는다` },
      { text: `ㄴ 매트값은 구단에 청구함`, isReply: true },
    ],
  },
  {
    id: 'gr-9',
    // he scored in the match everybody has just seen
    fits: inLastMatch((last) => last.goals >= 1),
    boardTag: '경기후기',
    title: (c) => `${c.opp}전에도 ${c.player} 골. ${goalsCountedIn(c)} ${c.goals}골째`,
    body: () => `이쯤 되면 골이 아니라 알람임. 나는 이 사람 골 넣는 시간에 시계를 맞춘다`,
    comments: () => [
      { text: `시계가 하루에 한 번만 맞겠네` },
      { text: `ㄴ 두 골 넣는 날은 두 번`, isReply: true },
    ],
  },
  {
    id: 'gr-10',
    fits: inLastMatch((last) => last.goals === 0 && last.minutes >= 60),
    boardTag: '경기후기',
    title: (c) => `${c.player} ${c.opp}전은 골 없이 끝났다`,
    body: (c) => `${goalsCountedIn(c)} ${c.goals}골 넣은 선수도 하루는 빈손일 수 있지. 나는 낚시 3년 다녔는데 매번 빈손임`,
    comments: () => [
      { text: `3년이면 물고기가 네 얼굴을 안다` },
      { text: `매 경기 넣으면 그게 사람이냐` },
    ],
  },
  {
    id: 'gr-11',
    fits: (c) => c.assists >= 3,
    boardTag: '갈드컵',
    title: (c) => `${c.player} 골만 세던 사람들 이리 와봐라. 도움이 ${c.assists}개다`,
    body: (c) => `${goalAssistText(c.goals, c.assists)}. 나는 감자튀김 하나도 안 나눠 먹는데 이 사람은 골을 나눠 준다`,
    comments: () => [
      { text: `감자튀김은 원래 안 나누는 거다` },
      { text: `ㄴ 케첩까지는 줄 수 있음`, isReply: true },
    ],
  },
  {
    id: 'gr-12',
    boardTag: '개념글',
    title: (c) => `폰 알림을 ${c.player} 골일 때만 다른 소리로 바꿔놨다`,
    body: (c) => `${goalsCountedIn(c)} ${c.goals}골이니까 ${c.goals}번 울렸음. 도서관에서 울린 날은 맞은편 사람이 입 모양으로 누가 넣었냐고 물어보더라`,
    comments: () => [
      { text: `무슨 소리로 해놨는지가 중요하다` },
      { text: `ㄴ 소 울음소리`, isReply: true },
      { text: `도서관에 소가 들어왔네` },
    ],
  },
  {
    id: 'gr-13',
    // our top scorer does not play up front
    fits: (c) => c.playerPosition === 'MF' || c.playerPosition === 'DF',
    boardTag: '갈드컵',
    title: (c) => `지금 우리 팀 득점 1위가 ${c.playerPosition === 'MF' ? '미드필더' : '수비수'} ${c.player}인 게 웃기다`,
    body: (c) => `혼자 ${c.goals}골. 이번 회식비는 공격수들이 내고 메뉴는 ${josa(c.player, '이/가')} 고르는 걸로 하자`,
    comments: () => [
      { text: `공격수들이 수비를 끌고 나가 줘서 넣은 거라고 우길 듯` },
      { text: `ㄴ 그럼 반씩 내라`, isReply: true },
    ],
  },
  {
    id: 'gr-14',
    fits: (c) => nightToEnjoy(c) && inLastMatch((last) => last.goals >= 2)(c),
    boardTag: '실시간',
    title: (c) => `${c.player} ${c.playerLast?.goals ?? 2}골에 박수 치다가 반지가 날아갔다`,
    body: (c) => `${c.opp}전 나머지는 소파 밑에서 소리로 들었음. 찾긴 찾았는데 먼지도 같이 나왔다`,
    comments: () => [
      { text: `반지보다 다시보기를 먼저 틀었지` },
      { text: `ㄴ 아니다. 여보 진짜 아니야`, isReply: true },
    ],
  },
  {
    id: 'gr-15',
    fits: (c) => c.goals >= 9,
    boardTag: '실시간',
    title: (c) => `${c.player} 한 골에 계단 한 층씩 오르기로 했는데`,
    body: (c) => `${c.goals}골이 될 줄은 몰랐지. 우리 아파트로는 모자라서 옆 동까지 빌렸다`,
    comments: () => [
      { text: `수비수 골로 정했으면 편했을 텐데` },
      { text: `ㄴ 내려올 때는 엘리베이터 타도 되냐고 물어보는 중`, isReply: true },
    ],
  },
  {
    id: 'gr-16',
    // the others did it without him: he was on the pitch and did not score
    fits: (c) =>
      c.result === 'W' && nightToEnjoy(c) && hasMoreToPlay(c) && (c.ourGoals ?? 0) >= 2 && inLastMatch((last) => last.goals === 0)(c),
    boardTag: '개념글',
    title: (c) => `오늘 ${c.ourGoals}골 중에 ${c.player} 골이 하나도 없다`,
    body: (c) => `우리 팀에서 ${c.goals}골 넣은 사람이 조용해도 이긴다는 거잖아. 상대 팀 숙제가 두 배로 늘었다`,
    comments: () => [
      { text: `숙제 검사는 누가 하냐` },
      { text: `ㄴ 다음 라운드에 우리가`, isReply: true },
    ],
  },
  {
    id: 'gr-17',
    fits: (c) =>
      !c.inEurope && hasMoreToPlay(c) && c.rivalScorerKnown === true && c.otherGoals > 0 && Math.abs(c.otherGoals - c.goals) <= 3,
    boardTag: '갈드컵',
    title: (c) => `${c.otherPlayer} ${c.otherGoals}골, ${c.player} ${c.goals}골. 남의 경기까지 본다`,
    body: (c) => `${c.otherClub} 경기를 왜 보고 있냐길래 정찰 중이라고 했다. 담요 덮고 귤 까면서 하는 정찰임`,
    comments: () => [
      { text: `쌍안경은 챙겼냐` },
      { text: `ㄴ 티비가 1미터 앞이라 필요 없음`, isReply: true },
    ],
  },
  {
    id: 'gr-18',
    fits: (c) => c.goals >= 6,
    boardTag: '갈드컵',
    title: (c) => `올해 책 ${c.goals}권 읽기가 목표였는데 ${c.player}한테 졌다`,
    body: (c) => `이 사람은 벌써 ${c.goals}골 채웠고 나는 두 권째 머리말 읽는 중. 머리말이 생각보다 길다`,
    comments: () => [
      { text: `머리말은 넘겨도 된다` },
      { text: `ㄴ 그러면 차례에서 막힘`, isReply: true },
    ],
  },
  {
    id: 'gr-19',
    fits: (c) => nightToEnjoy(c) && inLastMatch((last) => last.goals > 0)(c),
    boardTag: '경기후기',
    title: (c) => `${c.player} 골 들어가고 옆집이랑 벽으로 하이파이브했다`,
    body: () => `내가 쿵 하니까 저쪽에서도 쿵 함. 누군지는 모르는데 우리 팀 팬인 건 확실하다`,
    comments: () => [
      { text: `시끄럽다는 뜻일 수도 있다` },
      { text: `ㄴ 두 번 쳤더니 두 번 돌아왔는데?`, isReply: true },
    ],
  },
  {
    id: 'gr-20',
    fits: (c) => !c.inEurope && c.remainingRounds !== undefined && c.remainingRounds <= 8 && c.goals >= 8,
    boardTag: '실시간',
    title: (c) => `${c.player} ${c.goals}골 모음 영상 만드는 중인데 노래가 떨어졌다`,
    body: () => `골마다 다른 노래를 깔기로 한 내가 잘못이지. 지금 "곰 세 마리"까지 나왔다`,
    comments: () => [
      { text: `그 골이 제일 보고 싶다` },
      { text: `ㄴ 아기 곰에서 들어감`, isReply: true },
    ],
  },
];

/** 5. Unsung Hero (GK clean sheets / Defender / Midfield assist machine) — prevents same 1 star repeating! */
export const UNSUNG_HERO_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'uh-1',
    // "stop praising the forwards" cannot be about a forward
    fits: all(havingFairSeason, notHeavilyBeaten, (c) => c.playerPosition !== 'FW' && !(c.playerLast && c.playerLast.goals > 0)),
    boardTag: '개념글',
    title: (c) => `맨날 공격수만 빨지 말고 ${c.player}(평점 ${c.playerRating}) 좀 봐라`,
    body: (c) =>
      `골 넣는 애들이 인터뷰하는 동안 ${josa(c.player, '은/는')} 뒤에서 ${c.cleanSheets * 4 >= (c.playerApps ?? 1) && c.cleanSheets > 0 ? `무실점 ${c.cleanSheets}경기` : c.assists > 0 ? `도움 ${c.assists}개` : `평점 ${c.playerRating}`} 쌓고 있었음. 이 선수 빠지면 바로 티 난다`,
    comments: () => [
      { text: `축잘알 등판했네 ㅋㅋㅋ 저런 선수가 있어야 팀이 굴러감` },
      { text: `난 전부터 얘 얘기 했는데 아무도 안 들어줌` },
      { text: `ㄴ 연봉 두 배로 올려줘라. 국밥값은 해야지`, isReply: true },
    ],
  },
  {
    id: 'uh-2',
    // a wall lets little in: over the season, and in the match everybody has just seen
    fits: (c) =>
      c.cleanSheets >= 3 &&
      c.cleanSheets * 3 >= (c.playerApps ?? 9) &&
      (c.concededPerGame ?? 1) <= 1.2 &&
      (c.oppGoals ?? 0) <= 1 &&
      c.playerPosition !== 'MF' &&
      c.playerPosition !== 'FW',
    boardTag: '실시간',
    title: (c) => `${c.club} 통곡의 벽 ${c.player} 근황`,
    body: (c) =>
      `골이 안 찍혀서 그렇지 무실점 경기가 벌써 ${c.cleanSheets}번임 ㅋㅋㅋ ${c.player} 있으면 뒤를 덜 돌아보게 됨`,
    comments: () => [
      { text: `상대 9번들 이 선수만 만나면 투명인간 됨 ㄷㄷ` },
      { text: `옆 선수들이랑 손발까지 맞으니까 더 못 뚫음` },
    ],
  },
  {
    id: 'uh-3',
    // our top provider, and at a rate worth a post: about one every six rounds
    fits: (c) => havingFairSeason(c) && c.assists >= 3 && c.playerLeadsAssists !== false && c.assists * 6 >= c.round && !(c.playerLast && c.playerLast.goals > 0 && c.playerLast.assists === 0),
    boardTag: '경기후기',
    title: (c) => `어시스트 ${c.assists}개 뿌리는 ${josa(c.player, '이/가')} 진짜 본체 아니냐??`,
    body: (c) =>
      `골 넣는 애들만 하이라이트 나오는데 그 찬스 떠먹여 준 게 ${c.player}(평점 ${c.playerRating})임. 받는 사람은 발만 갖다 대면 됨`,
    comments: () => [
      { text: `패스 받기 전에 이미 고개 들고 있더라 ㅋㅋㅋ` },
      { text: `저런 도우미 있으면 공격수 할 맛 나겠네 ㄹㅇ` },
    ],
  },
  {
    id: 'uh-4',
    fits: all(quietLastMatch, havingFairSeason, notHeavilyBeaten, (c) => (c.playerApps ?? 5) >= 5),
    boardTag: '개념글',
    title: (c) => `오늘도 조용히 1인분 하고 간 ${c.player}… 이런 선수가 오래 감`,
    body: (c) =>
      `시즌 평균 평점 ${c.playerRating}. 잘한 날도 못한 날도 별로 티가 안 남. 이게 제일 어려운 거다`,
    comments: () => [
      { text: `기복 없는 게 최고 재능이지 ㅇㅈ` },
      { text: `이런 선수는 절대 팔면 안 됨` },
    ],
  },
  {
    id: 'uh-5',
    fits: all(havingFairSeason, notHeavilyBeaten),
    boardTag: '실시간',
    title: (c) => `${c.player} 이름 마킹한 사람 나 말고 또 있냐`,
    body: (c) =>
      `매장 직원이 진짜 이 이름 맞냐고 두 번 물어봄. 시즌 평점 ${c.playerRating}인 선수를 몰라보네`,
    comments: () => [
      { text: `희귀템이네. 나중에 값 오른다` },
      { text: `보는 눈 있는 사람이 여기 있었네` },
      { text: `ㄴ 나도 있음. 우리 셋이서 모이자`, isReply: true },
    ],
  },
  {
    id: 'uh-6',
    fits: (c) => havingFairSeason(c) && c.playerPlayedLast !== false && c.playerPosition !== 'FW' && !c.playerIsGk && (c.playerLast?.minutes ?? 90) >= 90,
    boardTag: '경기후기',
    title: (c) => `오늘 공 말고 ${c.player}만 따라다니면서 봤다`,
    body: (c) =>
      `90분 내내 손짓하고 자리 메우고 다시 돌아가고. 중계에는 거의 안 잡힘. 시즌 평점 ${josa(c.playerRating, '이/가')} 왜 나오는지 알겠더라`,
    comments: () => [
      { text: `이렇게 보면 경기가 완전히 다르게 보임` },
      { text: `다음엔 누구 따라다닐 거냐. 신청 받아라` },
    ],
  },
  {
    id: 'uh-7',
    fits: (c) => c.playerIsGk === true && c.playerPlayedLast !== false && notHeavilyBeaten(c) && ratedAtLeast(6.5)(c),
    boardTag: '개념글',
    title: (c) =>
      (c.ourGoals ?? 0) > 0 ? `우리가 골 넣을 때 화면 구석에서 ${c.player} 찾는 사람` : `우리 골이 없는 날에도 ${c.player} 따로 보는 사람`,
    body: (c) =>
      (c.ourGoals ?? 0) > 0
        ? `다들 저쪽에서 껴안고 있는데 골키퍼는 혼자 주먹 쥐고 뛰어다님. 시즌 평점 ${c.playerRating}, 나는 이 사람 보려고 돌려본다`
        : `다들 앞만 볼 때 뒤에서 혼자 계속 소리 지르고 있음. 시즌 평점 ${c.playerRating}, 나는 이 사람 보려고 돌려본다`,
    comments: () => [
      { text: `키퍼는 원래 외로운 자리다. 나도 조기축구 키퍼라 앎` },
      { text: `ㄴ 너는 가위바위보 져서 하는 거잖아`, isReply: true },
    ],
  },
  {
    id: 'uh-8',
    fits: all(havingFairSeason, notHeavilyBeaten, (c) => c.playerPosition === 'DF' && c.playerPlayedLast === true),
    boardTag: '경기후기',
    title: (c) => `조기축구 수비수가 ${c.player} 보고 느낀 점`,
    body: (c) => `나는 한 명 따라가다 숨차서 손 드는데 시즌 평점 ${c.playerRating} 받는 사람은 숨을 언제 쉬는지 모르겠음`,
    comments: () => [
      { text: `우리 조기축구 수비수는 경기 중에 전화도 받는다` },
      { text: `ㄴ 급한 전화였다`, isReply: true },
    ],
  },
  {
    id: 'uh-9',
    // league matches only: in Europe the count is the European one
    fits: (c) => !c.inEurope && c.playerApps !== undefined && c.playerApps >= 8 && c.playerApps + 2 >= c.round,
    boardTag: '실시간',
    title: (c) => `${c.player} 올 시즌 ${c.playerApps}경기. 이 정도면 개근상이다`,
    body: (c) => `${c.round}라운드까지 하는 동안 ${(c.playerApps ?? 0) >= c.round ? '한 번도 안 빠졌네' : '거의 안 빠졌네'}. 나는 수영 석 달 끊어놓고 세 번 갔다`,
    comments: () => [
      { text: `세 번이면 물은 봤네` },
      { text: `ㄴ 탈의실까지만 간 날도 포함임`, isReply: true },
    ],
  },
  {
    id: 'uh-10',
    fits: ratedAtLeast(7),
    boardTag: '개념글',
    title: (c) => `평점표 내려 보다가 ${c.player}에서 손가락이 멈췄다`,
    body: (c) => `시즌 평균 ${c.playerRating}. 이름 보고 한 번, 숫자 보고 한 번 더 봤음. 하이라이트만 본 내가 미안해진다`,
    comments: () => [
      { text: `5분짜리 영상 보고 선수 평가하는 거 나도 끊는다` },
      { text: `알 만한 사람은 다 아는 선수임` },
    ],
  },
  {
    id: 'uh-11',
    fits: (c) => nightToEnjoy(c) && c.assists >= 3,
    boardTag: '갈드컵',
    title: (c) => `도움 ${c.assists}개면 커피 쿠폰이라도 줘야 되는 거 아니냐`,
    body: (c) => `골은 전광판에 이름이 크게 뜨는데 ${josa(c.player, '은/는')} 옆에서 박수 치고 끝남. 도장 열 개 모으면 한 잔, 이런 거라도 만들자`,
    comments: (c) => [
      { text: c.assists >= 10 ? `그럼 벌써 한 잔 받아야 됨` : `${10 - c.assists}개만 더 찍으면 되네` },
      { text: `곱빼기 짜장면으로 하자. 커피는 약하다` },
    ],
  },
  {
    id: 'uh-12',
    fits: (c) => c.oppGoals === 0 && c.playerPlayedLast === true && (c.playerPosition === 'DF' || c.playerPosition === 'GK'),
    boardTag: '경기후기',
    title: (c) => `${c.opp}전 무실점인데 ${c.player} 얘기가 왜 없냐`,
    body: () => `골 먹으면 뒷줄 이름부터 부르면서 안 먹은 날은 아무도 안 부름. 그래서 내가 부르러 왔다`,
    comments: () => [
      { text: `한 줄 추가요` },
      { text: `ㄴ 두 줄`, isReply: true },
      { text: `뒷줄은 조용할수록 잘한 거라 우리도 조용했던 거임` },
    ],
  },
  {
    id: 'uh-13',
    fits: nightToEnjoy,
    boardTag: '실시간',
    title: (c) => `${c.player} 응원가 하나 만들자`,
    body: () => `박자는 내가 젓가락으로 맞춰놨다. 가사만 있으면 됨. 네 마디 넘어가면 나는 숨차서 못 부름`,
    comments: () => [
      { text: `이름만 여덟 번 부르는 걸로 가자` },
      { text: `ㄴ 작사가 등판했네 ㅋㅋ`, isReply: true },
    ],
  },
  {
    id: 'uh-14',
    // a night when everybody is shouted at: he played, and his season is a fair one
    fits: (c) => c.result === 'L' && (c.goalDiff ?? -1) <= -2 && c.playerPlayedLast !== false && ratedAtLeast(6.8)(c) && (c.playerLast?.rating ?? 6) >= 5.5,
    boardTag: '갈드컵',
    title: (c) => `욕할 거면 ${josa(c.player, '은/는')} 빼고 하자`,
    body: (c) => `${c.score} 진 날인 건 아는데 시즌 평점 ${c.playerRating}인 사람까지 끌고 들어가면 남는 사람이 없다`,
    comments: () => [
      { text: `그럼 누구를 욕하냐` },
      { text: `ㄴ 오늘은 우리 집 티비 위치 탓으로 하자`, isReply: true },
    ],
  },
  {
    id: 'uh-15',
    fits: (c) => havingFairSeason(c) && c.playerPlayedLast === false,
    boardTag: '실시간',
    title: (c) => `${c.opp}전에 ${c.player} 안 나와서 나만 허전했냐`,
    body: (c) => `시즌 평점 ${c.playerRating}. 어디가 비었는지 설명은 못 하겠는데 아무튼 비었음`,
    comments: () => [
      { text: `앞니 빠진 거랑 비슷하네` },
      { text: `ㄴ 씹히긴 하는데 혀가 자꾸 그리로 감`, isReply: true },
    ],
  },
  {
    id: 'uh-16',
    fits: (c) =>
      notHeavilyBeaten(c) &&
      c.playerIsGk !== true &&
      inLastMatch((last) => last.rating >= 7.5 && last.goals + last.assists === 0 && !last.isMom)(c),
    boardTag: '경기후기',
    title: (c) => `${c.player} 평점 ${(c.playerLast?.rating ?? 7.5).toFixed(1)}인데 골도 도움도 없다`,
    body: (c) => `${c.opp}전 숫자는 높은데 왜 높은지 아는 사람이 없음. 아는 척하려고 처음부터 다시 돌려 보는 중`,
    comments: () => [
      { text: `결과 나오면 공유 부탁` },
      { text: `ㄴ "위치 선정이 좋다"로 밀고 가기로 했다`, isReply: true },
    ],
  },
  {
    id: 'uh-17',
    fits: (c) => c.playerIsGk === true && notHeavilyBeaten(c) && ratedAtLeast(6.5)(c),
    boardTag: '실시간',
    title: (c) => `${c.player} 때문에 골키퍼 유니폼을 샀는데`,
    body: () => `경기장에서 나 혼자 색이 다르니까 안전요원인 줄 알고 화장실이 어디냐고 물어봄. 다섯 명째다`,
    comments: () => [
      { text: `그래서 알려줬냐` },
      { text: `ㄴ 이제 매점 위치까지 외웠음`, isReply: true },
    ],
  },
  {
    id: 'uh-18',
    fits: (c) =>
      c.playerPosition === 'DF' &&
      c.cleanSheets >= 3 &&
      c.playerApps !== undefined &&
      c.cleanSheets * 4 >= c.playerApps &&
      (c.oppGoals ?? 0) <= 1,
    boardTag: '개념글',
    title: (c) => `우리 집 현관도 ${c.player}한테 맡기고 싶다`,
    body: (c) => `무실점 ${c.cleanSheets}경기인 사람이면 믿을 만하지. 우리 집은 옆집 고양이한테도 뚫린다`,
    comments: () => [
      { text: `고양이는 원래 막기 어렵다` },
      { text: `ㄴ 1대1로 붙었는데 내가 안고 들어왔음`, isReply: true },
    ],
  },
  {
    id: 'uh-19',
    fits: (c) => c.playerPosition === 'MF' && c.playerPlayedLast === true && notHeavilyBeaten(c) && ratedAtLeast(6.8)(c),
    boardTag: '개념글',
    title: (c) => `${c.player} 패스 길을 따라 그렸더니 지하철 노선도가 나왔다`,
    body: (c) => `한가운데가 환승역임. 시즌 평점 ${c.playerRating}, 여기서 내리면 어디로든 갈아탈 수 있다`,
    comments: () => [
      { text: `막차는 몇 시냐` },
      { text: `ㄴ 90분. 가끔 연장 운행함`, isReply: true },
    ],
  },
  {
    id: 'uh-20',
    fits: (c) => nightToEnjoy(c) && inLastMatch((last) => last.assists > 0)(c),
    boardTag: '경기후기',
    title: (c) => `${c.opp}전 ${c.player} 도움, 패스 나가는 데서 영상 끊었다`,
    body: () => `친구한테 보내니까 골은 어디 있냐고 물어봄. 골은 남들이 다 올리니까 나는 앞부분만 모은다`,
    comments: (c) => [
      { text: `예고편만 모으는 사람이네` },
      { text: c.assists >= 2 ? `ㄴ 벌써 ${c.assists}편 나왔다` : `ㄴ 이제 1편 나왔다`, isReply: true },
    ],
  },
  {
    id: 'uh-21',
    fits: (c) => notHeavilyBeaten(c) && ratedAtLeast(6.8)(c) && c.playerIsGk !== true,
    boardTag: '실시간',
    title: (c) => `동네 풋살에서 등에 ${c.player} 이름 붙이고 뛰었다`,
    body: (c) => `시즌 평점 ${c.playerRating} 받는 사람 이름인데 5분 만에 떨어짐. 종이가 나보다 먼저 지쳤다`,
    comments: () => [
      { text: `뭘로 붙였길래` },
      { text: `ㄴ 밥풀`, isReply: true },
    ],
  },
  {
    id: 'uh-22',
    fits: (c) => notHeavilyBeaten(c) && havingFairSeason(c),
    boardTag: '개념글',
    title: (c) => `${c.player} 칭찬 글 쓰려고 가입했다`,
    body: (c) => `새 회원은 댓글 열 개를 먼저 달아야 된대서 열 개 다 이 선수 얘기로 채웠음. 시즌 평점 ${c.playerRating}, 할 말은 많더라`,
    comments: () => [
      { text: `어쩐지 아까부터 같은 이름만 보이더라` },
      { text: `ㄴ 열한 번째 댓글입니다. 잘 부탁드립니다`, isReply: true },
    ],
  },
];

/** 6. Title / Top 4 / Standings Race Drama (5 angles) */
export const TITLE_RACE_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'tr-1',
    fits: all(isNearTop, hasMoreToPlay, titleOpen, (c) => (c.rivalGap ?? 0) <= 3),
    boardTag: '실시간',
    title: (c) => `${c.round}라운드 순위표 떴다. ${c.club} ${c.rank}위, ${c.otherClub} ${c.otherRank}위`,
    body: () =>
      `한 경기 삐끗하면 바로 자리 바뀔 것 같은데 ㄷㄷ 순위표 새로고침하느라 일을 못 하겠다`,
    comments: (c) => [
      { text: `이제 남은 경기는 전부 승점 6점짜리라고 보면 됨` },
      { text: `${c.otherClub} 쟤네도 왜 이렇게 안 미끄러지냐 질기네 ㅋㅋ` },
      { text: `ㄴ 남 볼 거 있냐 우리가 다 이기면 끝남`, isReply: true },
    ],
  },
  {
    id: 'tr-2',
    fits: all(hasMoreToPlay, inTitleTalk, (c) => c.round >= 10),
    boardTag: '개념글',
    title: (c) => `${c.club} 지금 ${c.rank}위(승점 ${c.points}). 우리 이런 얘기 해도 되는 거냐?`,
    body: (c) =>
      `시즌 초반엔 반신반의했는데 ${c.round}라운드에 이 자리면 운은 아니라고 본다. 아직 우승 소리는 안 꺼낼게`,
    comments: () => [
      { text: `이미 제목에서 꺼냈음 ㅋㅋ` },
      { text: `주전 안 다치고 벤치만 버텨주면 해볼 만하다` },
    ],
  },
  {
    id: 'tr-3',
    fits: all((c) => c.rank === 1, hasMoreToPlay, titleOpen),
    boardTag: '갈드컵',
    title: (c) => `지금 리그에서 ${c.club} 잡을 팀이 있긴 함?? (1위 · 승점 ${c.points})`,
    body: (c) =>
      `우승 후보라던 팀들 다 우리 밑에 있네 ㅋㅋㅋ ${c.round}라운드 순위표 액자에 걸어놔도 되냐`,
    comments: () => [
      { text: `설레발 금지 제발!! 축구광장에서 설레발 치면 바로 연패 박는 게 국룰임` },
      { text: `ㄴ ㄹㅇ 당장 글 내려라 액땜해야 됨 ㅋㅋㅋ`, isReply: true },
    ],
  },
  {
    id: 'tr-4',
    fits: (c) => !hasMoreToPlay(c) || (titleNotWon(c) && c.rank <= 8 && (c.topFourGap ?? 0) <= Math.min(9, (c.remainingRounds ?? 3) * 3)),
    boardTag: '속보',
    title: (c) => 
      hasMoreToPlay(c) ? `[순위표 정리] ${c.round}라운드 TOP 4 싸움 볼만하네` : `[순위표 정리] TOP 4 다 정해졌다`,
    body: (c) =>
      hasMoreToPlay(c)
        ? `4위 안에 들어야 챔스에 나가니까 다들 눈 뒤집혀서 뛰는 중 ㅋㅋㅋ ${josa(c.club, '은/는')} 지금 ${c.rank}위`
        : `${c.round}라운드까지 다 끝났고 챔스 나갈 네 팀이 정해졌다. ${josa(c.club, '은/는')} ${josa(`${c.rank}위`, '으로/로')} 마감`,
    comments: () => [
      { text: `챔스 한번 나가본 팀은 그 맛 못 잊음` },
      { text: `챔스 나가고 못 나가고가 구단 살림을 갈라놓더라` },
    ],
  },
  {
    id: 'tr-5',
    // sums are for a side within reach of fourth, and for the part of the season where the sum can still come true
    fits: (c) =>
      c.round >= 10 &&
      c.rank > 4 &&
      c.rank <= 12 &&
      c.topFourGap !== undefined &&
      c.topFourGap > 0 &&
      c.topFourGap <= (c.remainingRounds ?? 0),
    boardTag: '개념글',
    title: (c) => `4위까지 승점 ${c.topFourGap}점. 계산기 두드려 본 사람?`,
    body: (c) =>
      `지금 ${c.rank}위에 ${c.points}점, 남은 건 ${c.remainingRounds}경기. 될 것 같기도 하고 아닌 것 같기도 해서 잠이 안 온다`,
    comments: () => [
      { text: `우리만 이긴다고 되는 게 아니라 위에서도 미끄러져 줘야 됨` },
      { text: `계산은 나중에 하고 당장 다음 경기나 잡자` },
    ],
  },
  {
    id: 'tr-6',
    fits: (c) =>
      hasMoreToPlay(c) && titleNotWon(c) && c.rank >= 2 && c.rank <= 4 && (c.topFourGap ?? 0) > 0 && (c.topFourGap ?? 0) <= Math.min(9, (c.remainingRounds ?? 3) * 3),
    boardTag: '실시간',
    title: (c) => `5위랑 승점 ${c.topFourGap}점 차… 이게 넉넉한 거냐 빠듯한 거냐`,
    body: (c) =>
      `${c.round}라운드 끝나고 ${c.rank}위. 위도 봐야 되고 아래도 봐야 돼서 목이 아프다`,
    comments: () => [
      { text: `앞만 보고 가자. 뒤돌아보면 따라잡힘` },
      { text: `순위표는 월요일 아침에만 보는 걸로` },
    ],
  },
  {
    id: 'tr-7',
    fits: (c) => hasMoreToPlay(c) && c.rank >= 11,
    boardTag: '갈드컵',
    title: (c) =>
      topHalfInReach(c) ? `${c.round}라운드 ${c.rank}위. 솔직히 몇 위까지 보고 있냐` : `${c.round}라운드 ${c.rank}위. 여기서 한 칸이라도 올라갈까`,
    body: (c) =>
      topHalfInReach(c)
        ? `승점 ${c.points}점. 나는 한 자릿수 순위만 돼도 만족한다. 욕심 있는 사람은 댓글에 숫자 적어봐라`
        : `승점 ${c.points}점에 남은 건 ${c.remainingRounds ?? 1}경기. 목표를 낮추고 낮추다가 이제 순위표 한 칸까지 왔다. 다들 기대치 적어봐라`,
    comments: () => [
      { text: `적었다가 지웠다. 부정 탈까 봐` },
      { text: `일단 다음 경기 이기고 다시 물어봐라` },
    ],
  },
  {
    id: 'tr-8',
    fits: (c) => hasMoreToPlay(c) && c.rank >= 5 && c.rank <= 12,
    boardTag: '실시간',
    title: (c) => `순위표 볼 때 나만 ${c.rank}위부터 찾냐 ㅋㅋ`,
    body: (c) =>
      `이제 눈이 알아서 거기로 감. 승점 ${c.points}점, ${josa(c.club, '은/는')} 두 줄만 더 올라가면 화면 안 내려도 보인다`,
    comments: () => [
      { text: `휴대폰 바꾸면 한 줄 더 보이더라` },
      { text: `맨 위부터 보면 배 아파서 나도 우리 줄부터 봄` },
    ],
  },
  {
    id: 'tr-9',
    fits: (c) => c.rank === 1 && c.otherRank === 2 && c.rivalGap !== undefined && c.rivalGap <= 9 && c.title === 'open' && hasMoreToPlay(c),
    boardTag: '실시간',
    title: (c) => (c.rivalGap === 0 ? `${josa(c.otherClub, '과/와')} 승점이 똑같은데 1위는 우리` : `2위 ${josa(c.otherClub, '과/와')} ${c.rivalGap}점 차`),
    body: (c) =>
      c.rivalGap === 0
        ? `${c.points}점 대 ${c.points}점. 순위표 맨 윗줄을 손가락으로 가리고 하나씩 내려 봤다. 우리 이름이 먼저 나옴`
        : `어제는 ${c.otherClub} 경기까지 챙겨 봤음. 우리 경기보다 손에 땀이 더 났다`,
    comments: () => [
      { text: `남의 경기 보면서 상대 팀 응원가까지 외웠다` },
      { text: `ㄴ 나도. 유니폼 살 뻔했음`, isReply: true },
    ],
  },
  {
    id: 'tr-10',
    fits: (c) =>
      c.title === 'open' &&
      c.rank >= 2 &&
      c.rank <= 4 &&
      c.titleGap !== undefined &&
      c.remainingRounds !== undefined &&
      c.titleGap <= Math.min(9, c.remainingRounds * 2),
    boardTag: '개념글',
    title: (c) => (c.titleGap === 0 ? `1위랑 승점이 같은데 왜 우리가 ${c.rank}위냐` : `1위까지 ${c.titleGap}점, 남은 건 ${c.remainingRounds}경기`),
    body: (c) => `승점 ${c.points}점이라고 종이에 써서 냉장고에 붙여놨는데 아내가 그 위에 장보기 목록을 붙임`,
    comments: () => [
      { text: `우유 계란 승점 3점` },
      { text: `ㄴ 셋 다 이번 주말까지`, isReply: true },
    ],
  },
  {
    id: 'tr-11',
    // the league is ours with matches in hand
    fits: (c) => c.title === 'won' && c.remainingRounds !== undefined && c.remainingRounds > 0,
    boardTag: '갈드컵',
    title: (c) => `1등 정해놓고 보는 ${c.remainingRounds}경기, 뭐 하면서 보냐`,
    body: () => `어제는 처음으로 경기 틀어놓고 설거지를 했다. 그릇도 안 깨짐. 이런 주말이 나한테도 오네`,
    comments: () => [
      { text: `나는 발톱 깎으면서 봤다` },
      { text: `벤치 선수들 이름 외우기 좋은 때다` },
    ],
  },
  {
    id: 'tr-12',
    // on the last page of a season the final summary has the same average
    fits: (c) => !c.inEurope && c.points > 0 && c.round >= 6 && c.rank <= 10 && hasMoreToPlay(c),
    boardTag: '개념글',
    title: (c) => `승점 ${c.points}점 나누기 ${c.round}, 경기당 ${(c.points / c.round).toFixed(1)}점`,
    body: (c) =>
      c.points / c.round >= 2
        ? `엑셀로 뽑아봤음. ${c.rank}위 팀 숫자로 어디 내놔도 안 부끄럽다. 이거 하느라 세탁소 문 닫는 시간을 놓쳤다`
        : `엑셀로 뽑아봤음. ${josa(`${c.rank}위`, '이/가')} 딱 이 정도구나 싶더라. 이거 하느라 세탁소 문 닫는 시간을 놓쳤다`,
    comments: () => [
      { text: `표에 색도 칠했냐` },
      { text: `ㄴ 우리 줄만 빨간색`, isReply: true },
    ],
  },
  {
    id: 'tr-13',
    // the last table of the league season
    fits: (c) => c.remainingRounds === 0 && !c.inEurope,
    boardTag: '개념글',
    title: (c) =>
      c.rank <= 6 ? `최종 순위표에서 ${c.club} 줄만 오려서 지갑에 넣었다` : `최종 순위표는 접어서 책 사이에 넣었다. 안 읽는 책으로`,
    body: (c) =>
      c.rank <= 6 ? `가위질하는 거 보고 딸이 숙제냐고 물어봄` : `딸이 뭐 넣었냐고 묻길래 단풍잎이라고 했음`,
    comments: (c) =>
      c.rank <= 6
        ? [{ text: `코팅까지 해야 완성이다` }, { text: `지갑에 돈은 있냐` }]
        : [{ text: `무슨 책인지는 알려줘라. 실수로 빌릴까 봐` }, { text: `ㄴ 영어 문법책. 3장부터는 아무도 못 본 데다`, isReply: true }],
  },
  {
    id: 'tr-14',
    // fourth place is out of reach by plain arithmetic; further down another line of the table counts
    fits: (c) =>
      c.rank > 4 &&
      c.rank <= 12 &&
      c.topFourGap !== undefined &&
      c.remainingRounds !== undefined &&
      c.remainingRounds > 0 &&
      c.topFourGap > c.remainingRounds * 3,
    boardTag: '경기후기',
    title: (c) => `4위까지 ${c.topFourGap}점, 남은 건 ${c.remainingRounds}경기. 산수는 끝났다`,
    body: (c) => `계산기는 서랍에 넣었음. 이제 ${c.rank}위보다 한 칸 위로 끝나면 내가 나한테 상장 주기로 함`,
    comments: () => [
      { text: `시상식 사진 올려라` },
      { text: `ㄴ 두 칸 올라가면 꽃다발도 산다`, isReply: true },
    ],
  },
  {
    id: 'tr-15',
    fits: (c) => !c.otherAbroad && hasMoreToPlay(c) && titleNotWon(c) && c.rivalGap !== undefined && c.rivalGap >= 1 && c.rivalGap <= 6,
    boardTag: '실시간',
    title: (c) => `우리 ${c.rank}위, ${c.otherClub} ${c.otherRank}위. 겨우 ${c.rivalGap}점 차`,
    body: (c) => `${c.otherClub} 팬인 미용실 원장님이랑 순위표 얘기만 하다가 앞머리가 너무 짧아졌다`,
    comments: () => [
      { text: `머리는 가만있어도 자라는데 승점은 안 자란다` },
      { text: `ㄴ 오늘 들은 말 중에 제일 아프네`, isReply: true },
    ],
  },
  {
    id: 'tr-16',
    fits: (c) => c.rank <= 6 && hasMoreToPlay(c),
    boardTag: '실시간',
    title: () => `프로필 사진을 순위표 캡처로 바꿨다`,
    body: (c) => `${c.club} ${c.rank}위에 빨간 동그라미까지 쳐놨음. 큰아버지가 이게 무슨 표냐고 전화하셨다`,
    comments: () => [
      { text: `주식 하는 줄 아셨나 보네` },
      { text: `ㄴ 오르는 중이냐고 물어보심`, isReply: true },
    ],
  },
  {
    id: 'tr-17',
    fits: (c) => c.rank === 1 && c.title === 'open' && hasMoreToPlay(c),
    boardTag: '갈드컵',
    title: (c) => `1위 자리 따뜻하냐고 묻는 ${c.otherClub} 팬한테 답한다`,
    body: () => `따뜻하다. 창가고 콘센트도 있음. 짐도 다 풀어놔서 비켜줄 생각 없다`,
    comments: (c) => [
      { text: `음료는 시키고 앉아 있냐` },
      { text: `ㄴ 승점 ${c.points}점짜리로 시켰다`, isReply: true },
    ],
  },
  {
    id: 'tr-18',
    fits: (c) =>
      c.title === 'open' && hasMoreToPlay(c) && c.rank >= 2 && c.rank <= 4 && c.titleGap !== undefined && c.titleGap >= 1 && c.titleGap <= 6,
    boardTag: '실시간',
    title: (c) => `1위까지 승점 ${c.titleGap}점. 까치발 들면 보인다`,
    body: (c) => `${c.rank}위에서 계속 까치발 들고 있음. 종아리에 쥐 나기 전에 한 번만 미끄러져 줘라`,
    comments: () => [
      { text: `누구한테 하는 말이냐` },
      { text: `ㄴ 1위한테. 우리 선수들은 듣지 마라`, isReply: true },
    ],
  },
  {
    id: 'tr-19',
    fits: (c) => c.rank >= 6 && c.rank <= 11,
    boardTag: '개념글',
    title: (c) => `${c.rank}위는 자랑하기도 놀리기도 애매하다`,
    body: () => `동창회에서 "요즘 뭐 하냐" 들었을 때랑 똑같음. 하고는 있는데 설명이 길어진다`,
    comments: (c) => [
      { text: `승점 ${c.points}점이라고 하면 되잖아` },
      { text: `ㄴ 그럼 그게 많은 거냐고 되물어봄`, isReply: true },
    ],
  },
  {
    id: 'tr-20',
    fits: (c) => !c.inEurope && c.rank >= 14,
    boardTag: '갈드컵',
    title: () => `순위표가 길면 위에서부터 잘려서 우리가 안 나온다`,
    body: (c) => `아래에서부터 자르니까 바로 나옴. ${c.rank}위의 장점을 하나 찾았다`,
    comments: () => [
      { text: `긍정적이라 추천 누름` },
      { text: `ㄴ 단점은 열일곱 개까지 세다 말았다`, isReply: true },
    ],
  },
  {
    id: 'tr-21',
    fits: (c) => c.remainingRounds !== undefined && c.remainingRounds >= 1 && c.remainingRounds <= 6 && titleNotWon(c),
    boardTag: '실시간',
    title: (c) => `${c.remainingRounds}경기 남으니까 경기 없는 날이 제일 길다`,
    body: (c) => `지금 ${c.rank}위. 화요일이 이렇게 길 일이냐. 기다리다가 달팽이를 키우기 시작했다`,
    comments: () => [
      { text: `달팽이 이름은 뭐냐` },
      { text: `ㄴ 추가시간`, isReply: true },
    ],
  },
  {
    id: 'tr-22',
    fits: (c) =>
      hasMoreToPlay(c) && titleNotWon(c) && c.rivalGap !== undefined && c.rivalGap <= 2 && Math.abs(c.rank - c.otherRank) === 1,
    boardTag: '갈드컵',
    title: (c) =>
      c.rivalGap === 0
        ? `${josa(c.otherClub, '과/와')} 승점이 똑같다. 이 정도면 룸메이트다`
        : `${josa(c.otherClub, '과/와')} 승점 ${c.rivalGap}점 차. 이 정도면 룸메이트다`,
    body: (c) => `우리가 ${c.rank}위 방, 저쪽이 ${c.otherRank}위 방. 벽이 얇아서 한숨 소리까지 다 들린다`,
    comments: () => [
      { text: `누가 먼저 방 빼냐` },
      { text: `ㄴ 보증금은 골득실로 정산하기로 함`, isReply: true },
    ],
  },
  {
    id: 'tr-23',
    fits: (c) => c.remainingRounds === 0 && !c.inEurope,
    boardTag: '개념글',
    title: () => `이제 순위표를 아무리 눌러도 안 바뀐다`,
    body: () => `아는데도 세 번 눌러봤다. 손가락한테는 아직 말을 못 했다`,
    comments: () => [
      { text: `네 번째는 다를 수도 있다` },
      { text: `ㄴ 눌렀다. 똑같다`, isReply: true },
    ],
  },
  {
    id: 'tr-24',
    fits: (c) => c.round >= 17 && c.round <= 22 && (c.remainingRounds ?? 0) >= 12,
    boardTag: '개념글',
    title: (c) => `절반쯤 왔는데 ${c.rank}위. 개막 전 예상 글 찾아봤다`,
    body: () => `다들 자신 있게 써놨더라. 읽다 보니 내 글도 나와서 거기서 멈췄음`,
    comments: () => [
      { text: `내 글은 찾지 마라` },
      { text: `ㄴ 이미 캡처했다`, isReply: true },
    ],
  },
];

/** 7. Rival slump & "will they sell him" talk */
export const RIVAL_SLUMP_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'rs-1',
    fits: all(marketAhead, mayLaughAtOther),
    boardTag: '속보',
    hotWeight: 2,
    title: (c) => `${c.otherClub} 리그 ${c.otherRank}위 근황 ㅋㅋㅋㅋ ${c.otherPlayer} 불쌍해서 눈물난다`,
    body: (c) =>
      `${c.otherPlayer}(OVR ${c.playerOvr}) 혼자 통나무 들다가 허리 부러지겠네 ㅋㅋㅋ ${c.nextWinRound ? `${c.nextWinRound}라운드 이적시장 열리면` : '여름에'} 짐 싸는 거 아니냐`,
    comments: (c) => [
      { text: `저 순위표 저장해 뒀다 ㅋㅋㅋㅋ` },
      { text: `${c.club} 프런트야 뭐하냐 당장 돈 싸들고 가서 ${c.otherPlayer} 모셔와라!!` },
      { text: `ㄴ 우리만 보고 있겠냐. 다른 빅클럽도 벌써 줄 섰을 듯`, isReply: true },
    ],
  },
  {
    id: 'rs-2',
    fits: all(marketAhead, isAboveOther),
    boardTag: '이적루머',
    title: (c) => `[찌라시] ${c.otherClub}(${c.otherRank}위) 라커룸 분위기 험악… ${c.otherPlayer} 이적 요청설`,
    body: (c) =>
      `현지에서 슬슬 ${c.otherPlayer} 팔 수도 있다고 흘리기 시작함 ㅋㅋㅋ 성적이 저 모양인데 본인도 남고 싶겠냐`,
    comments: (c) => [
      { text: `진짜면 ${c.nextWinRound ? `${c.nextWinRound}라운드 이적시장` : '여름'} 최대어임 ㄷㄷ` },
      { text: `${josa(c.otherPlayer, '이/가')} 우리 팀 오면 어디 세울지 벌써 그려봤다` },
    ],
  },
  {
    id: 'rs-3',
    fits: mayLaughAtOther,
    boardTag: '갈드컵',
    title: (c) => `오늘도 웃음벨 담당 ${c.otherClub}(${c.otherRank}위) 팬들 생존신고 좀 해봐라 ㅋㅋ`,
    body: (c) =>
      `${c.round}라운드에 ${c.otherRank}위 처박혀 있는 거 눈을 의심함 ㅋㅋㅋ 에이스 ${c.otherPlayer}만 낭비 중이네`,
    comments: (c) => [
      { text: `그 팀 팬인데 할 말이 없다… ${hasMoreToPlay(c) ? '빨리 시즌 끝나고 싹 갈아엎기나 해라' : '시즌 끝났으니까 싹 갈아엎기나 해라'} ㅠㅠ` },
      {
        text: marketAhead(c)
          ? `ㄴ 보살이네 ㅋㅋㅋ 그래도 ${josa(c.otherPlayer, '은/는')} 우리가 잘 써줄게~`
          : `ㄴ 보살이네 ㅋㅋㅋ ${josa(c.otherPlayer, '이/가')} 제일 불쌍함`,
        isReply: true,
      },
    ],
  },
  {
    id: 'rs-4',
    fits: all(marketAhead, isAboveOther),
    boardTag: '이적루머',
    title: (c) => 
      `${c.nextWinRound ? `${c.nextWinRound}라운드 이적시장 때` : '여름에'} ${c.otherClub}에 전화할 사람?`,
    body: (c) =>
      `${c.otherRank}위까지 떨어졌으면 ${c.otherPlayer}도 지킬 힘이 없을 듯. 싸게 나오면 바로 채가야 됨`,
    comments: (c) => [
      { text: `이 날을 위해 돈 아껴둔 거 아니냐 ㅋㅋㅋ` },
      { text: `근데 ${josa(c.otherClub, '이/가')} 협상 자리에 나와야 말이지… 기도 메타 간다` },
    ],
  },
  {
    id: 'rs-5',
    fits: isAboveOther,
    boardTag: '실시간',
    title: (c) => `${c.otherClub} 팬인 직장 동료가 요즘 축구 얘기를 안 꺼낸다`,
    body: (c) =>
      `${c.otherRank}위라 먼저 말 걸기도 미안함. 점심때 ${c.otherPlayer} 얘기 살짝 했다가 숟가락 내려놓더라`,
    comments: () => [
      { text: `그럴 땐 야구 얘기를 해라` },
      { text: `ㄴ 야구팀도 꼴찌래`, isReply: true },
    ],
  },
  {
    id: 'rs-6',
    boardTag: '개념글',
    title: (c) => `${c.otherClub} ${c.otherRank}위, 남 얘기 같지가 않다`,
    body: (c) =>
      `${c.otherPlayer} 같은 선수가 있어도 저렇게 되더라. 우리도 정신 놓으면 한순간임`,
    comments: () => [
      { text: `웃다가 이 글 보고 자세 고쳐 앉음` },
      { text: `우리 걱정부터 하는 거 보니 진짜 팬이네` },
    ],
  },
  {
    id: 'rs-7',
    fits: mayLaughAtOther,
    boardTag: '갈드컵',
    title: (c) => `우리 ${c.rank}위, ${c.otherClub} ${c.otherRank}위. 이 캡처 액자 가능?`,
    body: (c) => `맡기러 갔더니 액자집 사장님이 ${c.otherClub} 팬이셨다. ${josa(c.otherPlayer, '이/가')} 있는데 저 자리라 더 속상하신 듯. 견적이 두 배로 나옴`,
    comments: () => [
      { text: `유리에 금 가서 올 수도 있다` },
      { text: `사장님 이 글 보시면 힘내세요` },
    ],
  },
  {
    id: 'rs-8',
    boardTag: '실시간',
    title: (c) => `옆집 아저씨 아직도 ${c.otherPlayer} 유니폼 입고 분리수거 하심`,
    body: (c) => `${josa(c.otherClub, '이/가')} ${c.otherRank}위인데도 꿋꿋하게 입고 나오신다. 나는 ${c.club} 팬이지만 이건 인정함`,
    comments: () => [
      { text: `진짜 팬은 순위표 아래쪽에서 나온다` },
      { text: `ㄴ 캔 하나 대신 버려드려라`, isReply: true },
    ],
  },
  {
    id: 'rs-9',
    fits: (c) => c.remainingRounds !== undefined && c.remainingRounds > 0,
    boardTag: '개념글',
    title: (c) => `${c.otherClub} 최종 순위 한번 맞혀 봐라. 현재 ${c.otherRank}위`,
    body: (c) => `${c.remainingRounds}경기 남았음. 나는 두 칸 올라간다고 본다. ${c.otherPlayer} 하나 믿고`,
    comments: () => [
      { text: `그대로 있는다에 한 표` },
      { text: `나는 세 칸 올라간다고 본다. 근거는 없음` },
      { text: `ㄴ 캡처했다. 시즌 끝나고 보자`, isReply: true },
    ],
  },
  {
    id: 'rs-10',
    boardTag: '실시간',
    title: (c) => `검색창에 ${c.otherClub} 쳤다가 새로고침 세 번 함`,
    body: (c) => `${josa(`${c.otherRank}위`, '이라/라')}길래 다른 리그 들어온 줄 알았음. ${c.otherPlayer} 뛰는 그 팀 맞더라`,
    comments: () => [
      { text: `나는 순위표를 거꾸로 든 줄 알았다` },
      { text: `ㄴ 폰은 돌려도 똑같이 나옴`, isReply: true },
    ],
  },
];

/** 8. Adapting Signing Flop / Controversy (4 spicy angles) */
export const ADAPTING_FLOP_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'af-1',
    fits: hasMoreToPlay,
    boardTag: '갈드컵',
    hotWeight: 2,
    title: (c) => `${c.player} 이거 사기당한 거 아니냐??`,
    body: (c) =>
      `패스는 따로 놀고 터치는 튕겨 나가고 ㅋㅋㅋ 적응하려면 ${c.remAdapt}경기 남았다고 쉴드 치는 애들 다 나와봐라. 전에 잘하던 애 맞냐고`,
    comments: (c) => [
      { text: `환불 버튼 어디 있냐 ㅋㅋㅋㅋ` },
      { text: `ㄴ 야 이적하고 몇 경기는 원래 그럼 ㅋㅋ 냄비 근성 ㄷㄷ`, isReply: true },
      { text: `난 ${c.player} 믿는다. ${c.remAdapt}경기 뒤에 다들 입 다물게 해줄 듯` },
    ],
  },
  {
    id: 'af-2',
    fits: hasMoreToPlay,
    boardTag: '실시간',
    title: (c) => `${c.player} 오늘 보고 솔직히 불안한 사람 나뿐이냐;;`,
    body: (c) =>
      `아직 옆 선수들이랑 눈이 안 맞음. 일단 ${c.remAdapt}경기만 더 지켜본다. 그때도 이러면 벤치 가야지`,
    comments: () => [
      { text: `처음 온 애가 바로 씹어먹는 게 더 이상하지 ㅋㅋ 조금만 기다려줘라` },
      { text: `자꾸 뛰게 해야 빨리 적응함. 만만한 상대한테 계속 내보내자` },
    ],
  },
  {
    id: 'af-3',
    fits: hasMoreToPlay,
    boardTag: '경기후기',
    title: (c) => `[변호] ${c.player} 억까 그만해라. 온 지 얼마나 됐다고`,
    body: (c) =>
      `새 팀 새 전술에서 한두 경기 부진한 걸로 벌써 먹튀 낙인찍냐 ㅋㅋㅋ ${c.remAdapt}경기만 더 뛰고 손발 맞기 시작하면 1인분 할 놈임`,
    comments: (c) => [
      { text: `몇 경기 뒤에 다들 사과문 올릴 각 보임 ㅋㅋ` },
      { text: `사과문 미리 써놨다. ${c.player} 제발 좀 터져다오 ㅠㅠ` },
    ],
  },
  {
    id: 'af-4',
    fits: hasMoreToPlay,
    boardTag: '갈드컵',
    title: (c) => `${c.player} 전 소속팀 팬인데 ㅋㅋㅋㅋ 거기서도 초반엔 저랬음`,
    body: (c) =>
      `우리 팀에서도 처음 세 경기는 진짜 답답했는데 손발 맞기 시작하니까 날아다니더라. ${c.remAdapt}경기만 참고 써봐라`,
    comments: () => [
      { text: `전 직장 동료 추천서 개추 ㅋㅋㅋ 몇 경기 더 지켜본다` },
      { text: `불량품 팔아놓고 이제 와서 포장하는 거 아니냐고 ㅋㅋㅋ` },
    ],
  },
];

/** 9. Training Ground / Awakening / Veteran Aging (5 angles) */
export const TRAINING_AND_VET_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'tv-1',
    boardTag: '개념글',
    hotWeight: 2,
    title: (c) => `${c.player} OVR ${c.ovrBefore}→${c.playerOvr}(+${c.ovrGain}) ㅋㅋㅋㅋ 감독이 연금술사냐??`,
    body: () =>
      `원석 데려다가 훈련장에 박아두더니 딴사람을 만들어 놨네 ㅋㅋㅋ 처음 왔을 때 사진이랑 비교해 봐라`,
    comments: () => [
      { text: `키우는 거 보소… 감독이 사람 볼 줄 아네` },
      { text: `ㄴ 연봉도 별로 안 올랐다며? 진짜 거저네 ㅋㅋ`, isReply: true },
      { text: `다른 팀이었으면 벤치에서 썩다가 팔렸을 텐데` },
    ],
  },
  {
    id: 'tv-2',
    fits: hasMoreToPlay,
    boardTag: '실시간',
    title: (c) => `훈련장 영상 떴는데 ${c.player} 요즘 폼 미쳤더라 ㅋㅋ 곧 터진다`,
    body: () =>
      `공 받는 자세부터 몇 주 전이랑 아예 다름. 원래 자리에서 계속 뛰게 해주다가 큰 경기 한 번만 잡으면 터질 듯`,
    comments: (c) => [
      { text: `나도 그 영상 보고 바로 탑승함 ㅋㅋ` },
      // v12.81.0: from 30 (new age) the step-up is a roll — 30~31 at least hold, 32+ a late bloom or a hold
      {
        text:
          c.isLastSeason
            ? `이번 시즌 안에 터지는 거 꼭 봐야 된다`
            : c.playerAge + 1 >= 32
              ? `나이가 있어서 장담은 못 하는데 늦게 피는 선수도 있잖아`
              : c.playerAge + 1 >= 30
                ? `올해 안 터져도 여름 지나고 떨어지진 않을 듯. 잘하면 더 크고`
                : `올해 안 터져도 여름 지나면 무조건 큰다. 손해 볼 게 없음`,
      },
    ],
  },
  {
    id: 'tv-3',
    // tired after the hour: he has to have been on the pitch for it, and not the best man there
    fits: (c) =>
      c.playerPlayedLast !== false &&
      !c.playerIsGk &&
      (c.playerLast?.minutes ?? 90) >= 70 &&
      !(c.playerLast && (c.playerLast.isMom || c.playerLast.rating >= 7.5)),
    boardTag: '개념글',
    title: (c) => `${c.player}(${c.playerAge}세) 후반에 숨차는 거 보니까 슬슬 후계자 얘기 해야 될 듯`,
    body: () =>
      `클래스는 여전한데 65분 넘어가면 확실히 발이 무거워지네 ㅠㅠ 아직 잘할 때 밑에 하나 붙여놓고 배우게 하자`,
    comments: () => [
      { text: `베테랑도 잘 뛰면 천천히 늙는다더라. 꾸준히 써주자` },
      { text: `경기 끝나고 어린 애들 붙잡고 얘기해 주는 거 보면 아직 못 보내지` },
    ],
  },
  {
    id: 'tv-4',
    boardTag: '이적루머',
    title: (c) => `${c.otherClub} ${c.playerAge}세 ${c.otherPlayer}(OVR ${c.playerOvr}) 물건이네 ㄷㄷ`,
    body: (c) =>
      `${c.playerAge}살에 저 숫자면 난 그 나이에 뭐 했나 싶다 ㅋㅋㅋ ${
        c.playerOvr <= 84 ? '한 해만 더 지나면 몸값 감당 안 될 텐데 지금 찔러봐야 되는 거 아님?' : '우리 팀이랑 붙을 때만 좀 쉬어줘라'
      }`,
    comments: () => [
      { text: `저런 애는 원소속 구단도 절대 쉽게 안 놔줌 ㅋㅋ 다른 팀도 다 보고 있을 거고` },
      { text: `우리 유스에서도 저런 애 한 명만 나왔으면 좋겠다 ㅠㅠ` },
    ],
  },
  {
    id: 'tv-5',
    boardTag: '실시간',
    title: (c) => `${c.player} OVR ${c.playerOvr} 찍힌 거 보고 오타인 줄 알았다`,
    body: (c) =>
      `${c.ovrBefore}이던 선수가 한 시즌 안에 +${c.ovrGain}. 팔자고 했던 사람들 나와서 반성문 써라`,
    comments: () => [
      { text: `훈련장 코치진 이름 좀 알려줘라. 절하러 간다` },
      { text: `이건 계속 믿고 내보낸 쪽 공이 크다` },
    ],
  },
  {
    id: 'tv-6',
    fits: hasMoreToPlay,
    boardTag: '개념글',
    title: (c) => `요즘 몸 풀 때 ${c.player}만 보는 사람 나야 나`,
    body: () =>
      `공 다루는 소리부터 다름. 터질 것 같은데 안 터지고, 안 터질 것 같은데 또 보게 됨`,
    comments: () => [
      { text: `이런 글 올라오면 꼭 두 경기 안에 뭐가 나오더라` },
      { text: `제발 이번엔 진짜였으면` },
    ],
  },
];

/** v12.91.0: posts about our oldest regular (`tv-3` belongs to the same subject) */
export const VETERAN_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'vt-1',
    boardTag: '개념글',
    title: (c) => `${c.playerAge}살 ${c.player}, 훈련장에 제일 먼저 나온다더라`,
    body: () =>
      `젊은 애들이 눈치 보여서 다 같이 일찍 나온다는 얘기 듣고 웃었음. 이런 사람이 라커룸에 하나는 있어야 됨`,
    comments: () => [
      { text: `우리 부장님이 저러면 싫은데 저 선수가 저러면 멋있네` },
      { text: `ㄴ 부장님은 드리블을 못 하잖아`, isReply: true },
    ],
  },
  {
    id: 'vt-2',
    fits: (c) => c.playerPlayedLast !== false && (c.playerLast?.minutes ?? 90) >= 45,
    boardTag: '경기후기',
    title: (c) => `${c.player}(${c.playerAge}세) 아직도 저렇게 뛰는데 나는 계단에서 숨참`,
    body: (c) =>
      `시즌 평점 ${c.playerRating}. 나이 얘기 꺼내려다가 내 배 보고 조용히 했다`,
    comments: () => [
      { text: `동갑인데 나는 허리 때문에 누워서 이 글 본다` },
      { text: `관리하는 사람은 진짜 다르구나` },
    ],
  },
  {
    id: 'vt-3',
    // someone who has never played is not missed for a day
    fits: (c) => c.playerPlayedLast === false && (c.playerApps ?? 1) >= 1,
    boardTag: '실시간',
    title: (c) => `${c.player} 오늘 안 나오니까 괜히 허전하네`,
    body: (c) =>
      `${c.playerAge}세면 쉬어 가는 날도 있어야지. 그래도 벤치에서 제일 크게 소리 지르고 있을 것 같음`,
    comments: () => [
      { text: `쉴 땐 쉬어야 오래 본다` },
      { text: `없을 때 티 나는 게 진짜 고참이지` },
    ],
  },
  {
    id: 'vt-4',
    fits: (c) => c.playerOvr >= 80,
    boardTag: '갈드컵',
    title: (c) => `${c.player}(${c.playerAge}세) 계속 선발이냐, 아껴 쓰냐`,
    body: (c) =>
      `OVR ${josa(c.playerOvr, '이면/면')} 아직 주전급인데 매 경기 풀로 뛰게 하는 건 욕심 같기도 하고. 다들 어떻게 생각함?`,
    comments: () => [
      { text: `큰 경기에만 쓰면 됨. 그게 고급 활용임` },
      { text: `본인이 뛰겠다는데 누가 말리냐` },
    ],
  },
  {
    id: 'vt-5',
    fits: (c) => !c.inEurope && c.playerApps !== undefined && c.playerApps >= 8 && c.playerApps * 2 >= c.round,
    boardTag: '실시간',
    title: (c) => `${c.playerAge}세 ${c.player}, 올 시즌 벌써 ${c.playerApps}경기`,
    body: () => `나는 조기축구 한 번 나가면 사흘을 누워 있는데. 병원에서 무릎 나이가 예순이라고 했음`,
    comments: () => [
      { text: `무릎은 환갑인데 마음은 스무 살이지?` },
      { text: `ㄴ 마음도 요즘은 일찍 잔다`, isReply: true },
    ],
  },
  {
    id: 'vt-6',
    fits: all(ratedAtLeast(7), (c) => c.playerApps !== undefined && c.playerApps >= 3),
    boardTag: '개념글',
    title: (c) => `${c.playerAge}세에 시즌 평점 ${josa(c.playerRating, '이면/면')} 나이 칸은 지워도 된다`,
    body: (c) => `나는 신발 끈 묶다가 허리를 삐끗했는데 ${josa(c.player, '은/는')} 주말마다 저러고 있음`,
    comments: () => [
      { text: `이 글 읽다가 허리 폈다` },
      { text: `ㄴ 신발은 이제 찍찍이로 사라`, isReply: true },
    ],
  },
  {
    id: 'vt-7',
    fits: inLastMatch((last) => last.goals + last.assists > 0),
    boardTag: '경기후기',
    title: (c) => `${c.opp}전 ${c.player}(${c.playerAge}세) ${goalAssistText(c.playerLast?.goals ?? 0, c.playerLast?.assists ?? 0)}`,
    body: () => `나이 때문에 바꾸자고 했던 글 지우러 왔음. 이미 캡처한 사람 있으면 커피로 합의하자`,
    comments: () => [
      { text: `캡처했다. 아이스로` },
      { text: `ㄴ 나는 디저트까지`, isReply: true },
    ],
  },
  {
    id: 'vt-8',
    boardTag: '갈드컵',
    title: (c) => `${c.player}보다 나이 많은 사람 손 들어봐라`,
    body: (c) => `나 먼저 든다. ${c.playerAge}세 선수가 나한테는 동생이라는 걸 오늘 계산해 보고 알았음`,
    comments: () => [
      { text: `들었다가 조용히 내렸다` },
      { text: `감독님이랑 나이 비교하면 마음이 편해진다` },
    ],
  },
  {
    id: 'vt-9',
    boardTag: '개념글',
    title: (c) => `${josa(c.player, '은/는')} 지금까지 축구화 몇 켤레 신었을까`,
    body: (c) => `${c.playerAge}세까지 뛰었으면 신발장 하나로는 모자랄 듯. 나는 한 켤레로 6년째 버티는 중임. 밑창은 테이프로 감았다`,
    comments: () => [
      { text: `그건 이제 신발이 아니라 테이프임` },
      { text: `ㄴ 테이프도 두 번 갈았음`, isReply: true },
    ],
  },
];

/** 10. Official Transfer / World Big Deal (4 angles) */
export const TRANSFER_DEAL_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'td-1',
    boardTag: '갈드컵',
    hotWeight: 2,
    title: (c) => `${c.club}, ${c.otherClub}에서 ${josa(c.player, '을/를')} 빼온 거 반칙 아니냐??`,
    body: (c) =>
      `${josa(c.player, '을/를')} 진짜로 데려가네 ㅋㅋㅋ ${c.otherClub} 보드진 대체 뭐함? 전화 끊는 법을 모르나`,
    comments: () => [
      { text: `돈으로 다 찍어누르네 ㅋㅋ FFP 조사 들어가야 되는 거 아님?` },
      { text: `ㄴ 배아프면 너네도 데려오든가 ㅋㅋ`, isReply: true },
      { text: `몇 경기 헤매면 바로 먹튀 소리 나온다. 두고 보자 ㅋ` },
      { text: `빈자리 정확히 메웠네. 프런트 일 잘했다` },
    ],
  },
  {
    id: 'td-2',
    boardTag: '속보',
    hotWeight: 2,
    title: (c) => `${c.otherClub} ➔ ${c.club} ${c.player}(OVR ${c.playerOvr}) 오피셜 떴다 ㄷㄷ`,
    body: () =>
      `진짜 데려올 줄은 몰랐는데 ㅋㅋㅋ 유니폼 들고 찍은 사진 보고도 합성인 줄 알았다`,
    comments: (c) => [
      { text: `${c.otherClub} 팬들 오늘 게시판 안 들어오는 게 나을 듯 ㅋㅋㅋ` },
      { text: `어서 와라 ${c.player}!! 빨리 적응해서 같이 뛰자` },
      { text: `ㄴ 유니폼 마킹 바로 주문 넣었다`, isReply: true },
    ],
  },
  {
    id: 'td-3',
    boardTag: '이적루머',
    title: (c) => `${c.otherClub}, ${c.otherPlayer}(OVR ${c.playerOvr}) 영입했네 ㅋㅋ`,
    body: (c) =>
      `경쟁 팀이 기어코 ${josa(c.otherPlayer, '을/를')} 데려갔네 ㄷㄷ 이제 쟤네랑 붙을 때마다 골치 아프겠다`,
    comments: () => [
      { text: `한 명 붙여놓고 중원부터 막으면 됨. 쫄지 마라` },
      { text: `ㄴ 그래도 센 팀이 있어야 이기는 맛이 나지 ㅋㅋ`, isReply: true },
      { text: `저 팀 이번 시즌 작정했네` },
    ],
  },
];

/** v12.91.0: the player came without a club, so no former club and no angry fans of one */
export const FREE_AGENT_SIGNING_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'td-fa-1',
    boardTag: '속보',
    hotWeight: 2,
    title: (c) => `FA ${c.player}(OVR ${c.playerOvr}) ${c.club} 합류 오피셜 떴다 ㄷㄷ`,
    body: (c) =>
      `소속팀 없던 선수를 우리가 데려왔네 ㅋㅋㅋ ${josa(c.player, '이/가')} 유니폼 들고 찍은 사진 보고도 합성인 줄 알았다`,
    comments: (c) => [
      { text: `이런 선수가 놀고 있었다는 게 더 신기함` },
      { text: `어서 와라 ${c.player}!! 몸부터 만들고 같이 뛰자` },
      { text: `ㄴ 유니폼 마킹 바로 주문 넣었다`, isReply: true },
    ],
  },
];

export const WORLD_FREE_AGENT_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'wbt-fa-1',
    boardTag: '속보',
    hotWeight: 2,
    title: (c) => `FA ${c.otherPlayer}(OVR ${c.playerOvr}), 결국 ${c.otherClub}행`,
    body: (c) =>
      `소속팀 없던 ${josa(c.otherPlayer, '이/가')} ${c.otherClub} 유니폼을 입었다. 이적료가 안 드니까 여러 팀이 붙었다던데 여기로 정했네`,
    comments: (c) => [
      { text: `${c.otherClub} 이적료 한 푼 안 쓰고 이걸 데려가네 ㅋㅋㅋ` },
      { text: `우리 팀으로 왔으면 했는데 아쉽다` },
      { text: `ㄴ 계약금이 얼마였을지 상상도 하기 싫음`, isReply: true },
    ],
  },
];

/** v12.91.0: one of ours left for another club — written from the side that lost him */
export const OWN_STAR_LEFT_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'osl-1',
    boardTag: '속보',
    hotWeight: 2,
    title: (c) => `${c.otherPlayer}(OVR ${c.playerOvr}) ${c.otherClub} 입단 사진 떴다…`,
    body: (c) =>
      (c.feeM ?? 0) > 0
        ? `우리 유니폼 입던 사람이 ${c.otherClub} 머플러 들고 웃고 있네. 판 돈 €${c.feeM}M으로 누구를 데려올지나 지켜보자`
        : `우리 유니폼 입던 사람이 ${c.otherClub} 머플러 들고 웃고 있네. 이적료도 못 받고 보낸 거라 더 쓰림`,
    comments: () => [
      { text: `유니폼 아직 옷장에 있는데 이걸 어쩌냐 ㅠㅠ` },
      { text: `가서 잘하면 배 아프고 못하면 마음 아플 듯` },
      { text: `ㄴ 그럼 딱 벤치에서 웃고만 있는 걸로 하자`, isReply: true },
    ],
  },
];

/** 11. Tactics Exposure Warning (3 angles) */
export const TACTICS_ALERT_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'ta-1',
    fits: all(sameSetupForLong, hasMoreToPlay),
    boardTag: '실시간',
    title: (c) => `${c.streak}경기째 ${c.formation}·${c.tacticName}만 돌리는데 상대가 모를 수가 있냐??`,
    body: () =>
      `경쟁 팀 감독들이 우리 빌드업 다 외워놨다더라 ㅋㅋㅋ 강팀 만나서 전반부터 처맞기 전에 한 번만 다르게 나와보자 제발`,
    comments: () => [
      { text: `ㄹㅇ 포메이션 하나만 바꿔도 상대가 헷갈려 하던데. 바로 원래대로 돌아오면 소용없고` },
      { text: `상대 감독 메모지에 우리 선발 명단 이미 적혀 있을 듯` },
      { text: `ㄴ 우리 집 냉장고에도 붙어 있다. 그만큼 안 바뀜`, isReply: true },
    ],
  },
  {
    id: 'ta-2',
    fits: all(sameSetupForLong, hasMoreToPlay),
    boardTag: '개념글',
    title: (c) => `${c.club} 다음 경기 뭐 들고 나올지 나도 맞힘`,
    body: (c) =>
      `${c.tacticName} 좋은 건 아는데 ${c.streak}경기 연속은 심하지. 상대 분석팀이 할 일이 없겠다. 만만한 상대일 때 플랜 B 한 번 써보자`,
    comments: (c) => [
      { text: `3-2-4-1이든 4-2-3-1이든 한 경기만 바꿔도 숨통 트이더라` },
      { text: `코치 중에 누가 옆에서 말 좀 해줘라` },
      { text: `ㄴ 했는데 ${c.streak}경기째 못 들으신 듯`, isReply: true },
    ],
  },
  {
    id: 'ta-3',
    fits: all(sameSetupForLong, hasMoreToPlay, (c) => (c.goalDiff ?? 0) <= 0),
    boardTag: '실시간',
    title: (c) => `상대가 ${c.club} ${c.formation} 다 알고 나온 거 나만 보임?`,
    body: (c) =>
      `${c.streak}경기 연속 똑같이 나오니까 요즘은 전반부터 압박 들어오는 타이밍이 칼같더라. 우리 패스가 갈 데를 상대가 먼저 가 있음`,
    comments: () => [
      { text: `몇 경기 똑같이 했으면 한 번은 바꿔줘야 됨` },
      { text: `강팀 원정 가기 전에 미리 바꿔놔라 제발` },
    ],
  },
  {
    id: 'ta-4',
    fits: all(sameSetupForLong, hasMoreToPlay),
    boardTag: '경기후기',
    title: (c) => `[전술 노트] ${c.tacticName} 하나로 어디까지 갈 수 있을까`,
    body: (c) =>
      `지금 ${c.streak}경기 연속 같은 그림이다. 완성도는 높은데 상대 감독한테 준비할 시간도 그만큼 줬다. 한두 경기만 템포를 바꿔도 다음 상대가 다시 고민하게 된다`,
    comments: () => [
      { text: `감독님 전술판 한 번만 뒤집어주세요 제발 ㅋㅋ` },
      { text: `이 글 프린트해서 훈련장에 붙여놔라` },
    ],
  },
  {
    id: 'ta-5',
    fits: hasMoreToPlay,
    boardTag: '갈드컵',
    title: (c) => `${c.formation} ${c.tacticName}, 요즘 너무 자주 꺼내는 거 아니냐`,
    body: () => `단골집 가서 앉자마자 늘 먹던 거 나오는 느낌임. 나는 좋은데 상대 감독도 메뉴를 외웠을 거 같아서 불안하다`,
    comments: () => [
      { text: `가끔은 옆 테이블 메뉴도 시켜보자` },
      { text: `ㄴ 시켰다가 후회하는 날이 더 많던데`, isReply: true },
    ],
  },
  {
    id: 'ta-6',
    // the setup of the lost match is the one on the board now
    fits: (c) => c.result === 'L' && c.streak >= 2 && hasMoreToPlay(c),
    boardTag: '경기후기',
    title: (c) => `${c.opp}전 지고 나서 전술판을 직접 샀다`,
    body: (c) => `${c.formation}에 ${c.tacticName}, 상대 눈으로 놓고 보니까 어디로 갈지 다 보이더라. 자석 하나는 벌써 소파 밑으로 들어감`,
    comments: () => [
      { text: `그 자석이 누구였는지가 중요하다` },
      { text: `ㄴ 골키퍼`, isReply: true },
    ],
  },
  {
    id: 'ta-7',
    fits: (c) => c.result === 'W' && c.streak >= 2 && hasMoreToPlay(c),
    boardTag: '개념글',
    title: () => `이긴 날이라 욕먹을 각오 하고 쓰는 전술 얘기`,
    body: (c) => `${c.tacticName} 잘 통한 건 맞는데 자꾸 쓰면 상대가 외운다. 지고 나서 말하면 늦으니까 웃고 있을 때 말함`,
    comments: () => [
      { text: `이긴 날은 귀가 잘 안 들린다. 내일 다시 말해줘라` },
      { text: `반박하고 싶은데 맞는 말이라 추천만 누르고 감` },
    ],
  },
  {
    id: 'ta-8',
    fits: hasMoreToPlay,
    boardTag: '실시간',
    title: (c) => `우리 동네 앵무새가 ${c.formation} 따라 한다`,
    body: (c) => `문방구 앞에 있는 애인데 내가 볼 때마다 중얼거렸나 봄. ${c.tacticName}까지 외우면 상대 팀에 팔려 갈 듯`,
    comments: () => [
      { text: `앵무새가 외울 정도면 상대 감독은 진작 외웠다` },
      { text: `ㄴ 과자로 입 막아 놨음`, isReply: true },
    ],
  },
  {
    id: 'ta-9',
    fits: all(sameSetupForLong, hasMoreToPlay),
    boardTag: '갈드컵',
    title: (c) => `급식도 ${c.streak}번 연속 같은 반찬이면 난리 난다`,
    body: (c) => `${c.formation} ${c.tacticName} ${c.streak}경기째. 맛없다는 게 아니라 상대가 젓가락 어디로 갈지 안다는 거임`,
    comments: () => [
      { text: `비유가 이상한데 이해가 돼서 화난다` },
      { text: `감독님 영양사님이랑 상담 좀 하세요` },
    ],
  },
  {
    id: 'ta-10',
    fits: all(sameSetupForLong, hasMoreToPlay),
    boardTag: '실시간',
    title: (c) => `${c.tacticName} ${c.streak}회 재방송 보고 있는 기분이다`,
    body: () => `다음 장면에 누가 나오는지 나도 안다. 상대 팀은 대본까지 받아 본 것 같고`,
    comments: () => [
      { text: `재방송은 중간 광고라도 바뀐다` },
      { text: `ㄴ 이번 주는 결방하고 특집으로 가자`, isReply: true },
    ],
  },
  {
    id: 'ta-11',
    fits: all(sameSetupForLong, hasMoreToPlay),
    boardTag: '갈드컵',
    title: () => `숨바꼭질할 때마다 커튼 뒤에 숨던 애가 생각난다`,
    body: (c) => `걔는 매번 발이 다 보였거든. ${c.formation} ${c.streak}경기째 보고 있으니까 자꾸 그 발이 보임`,
    comments: () => [
      { text: `그거 나였는데` },
      { text: `ㄴ 이제라도 말해준다. 다 보였다`, isReply: true },
    ],
  },
  {
    id: 'ta-12',
    fits: all(sameSetupForLong, hasMoreToPlay),
    boardTag: '개념글',
    title: (c) => `같은 모자에서 토끼가 ${c.streak}번째 나오는 중`,
    body: (c) => `처음 꺼냈을 때는 나도 박수 쳤지. 이제는 ${c.tacticName} 시작하기도 전에 앞줄에서 "또 토끼다" 하고 있음`,
    comments: () => [
      { text: `비둘기로 바꿔보자` },
      { text: `ㄴ 모자부터 새로 사야 됨`, isReply: true },
    ],
  },
  {
    id: 'ta-13',
    fits: (c) => c.result === 'D' && !c.uclKnockout && sameSetupForLong(c) && hasMoreToPlay(c),
    boardTag: '경기후기',
    title: (c) => `${josa(c.opp, '이/가')} 우리 패스 갈 자리에 먼저 가 있더라`,
    body: (c) => `${c.score}. ${c.tacticName} ${c.streak}경기째니까 그럴 만도 한데, 누가 초대장이라도 보낸 줄 알았다`,
    comments: () => [
      { text: `날짜랑 약도까지 넣어서 보냈겠지` },
      { text: `ㄴ 답례품도 받아 간 듯. 승점 1점`, isReply: true },
    ],
  },
  {
    id: 'ta-14',
    fits: (c) => c.result === 'L' && sameSetupForLong(c) && hasMoreToPlay(c),
    boardTag: '경기후기',
    title: (c) => `다음 장면을 맞혔다. 문제는 ${c.opp}도 맞혔다는 거`,
    body: (c) => `소파에서 "저기로 간다" 하면 진짜 거기로 감. ${c.formation} ${c.streak}경기째면 나도 이 정도는 한다`,
    comments: () => [
      { text: `감독님한테 전화해서 알려드려라` },
      { text: `ㄴ 다른 팬들도 다 거는지 계속 통화 중임`, isReply: true },
    ],
  },
  {
    id: 'ta-15',
    fits: all(sameSetupForLong, hasMoreToPlay),
    boardTag: '실시간',
    title: () => `우리 다음 상대는 예습을 5분이면 끝내겠다`,
    body: (c) => `최근 ${c.streak}경기 영상을 틀어도 ${c.formation}에 ${c.tacticName}만 나옴. 첫 번째 거 보고 나머지는 낮잠 자도 된다`,
    comments: () => [
      { text: `벼락치기도 필요 없는 시험이네` },
      { text: `ㄴ 우리가 시험 범위를 안 바꿔줌`, isReply: true },
    ],
  },
  {
    id: 'ta-16',
    fits: all(sameSetupForLong, hasMoreToPlay),
    boardTag: '개념글',
    title: () => `라디오로 들었는데도 어디로 차는지 다 보였다`,
    body: (c) => `눈 감고 있어도 ${josa(c.formation, '이/가')} 그려짐. ${c.streak}경기째 같은 그림이라 이제 색칠만 하면 된다`,
    comments: () => [
      { text: `크레파스 빌려줄까` },
      { text: `ㄴ 상대 팀은 이미 액자에 걸었을 듯`, isReply: true },
    ],
  },
];

/** 12. Rival Betrayal (Former User Player Joining Rival Club) */
export const RIVAL_BETRAYAL_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'rb-1',
    boardTag: '갈드컵',
    hotWeight: 2,
    title: (c) => `${c.club} 출신 ${c.player}, 하필 ${c.otherClub} 유니폼 입었다 ㄷㄷ`,
    body: (c) =>
      `갈 데가 그렇게 없었냐?? ${c.formerSummary ? `${c.formerSummary}, 이 선수가` : '우리 벽에 사진 걸려 있던 선수가'} 저 유니폼 들고 웃는 거 보니까 속이 쓰리다`,
    comments: (c) => [
      { text: `우리 팀에서 뛰더니 ${c.otherAbroad ? '빅클럽으로' : '라이벌로'} 가네 ㅋㅋㅋ 이건 좀 아니지` },
      {
        text: c.otherAbroad
          ? `리그가 달라서 다행이다. 매주 볼 일은 없잖아`
          : `야유는 예약했다. 다음 맞대결 때 한 명 딱 붙여서 지워버려라!!`,
      },
      { text: `ㄴ 마킹한 유니폼 옷장 구석에 처박았다`, isReply: true },
      { text: `${c.otherClub} 팬인데 잘 쓰겠습니다~${c.otherAbroad ? '' : ' 친정 상대로 골 넣으면 재밌겠네 ㅋ'}` },
      {
        text: c.otherAbroad
          ? `ㄴ 어그로 차단. 아직 상처 안 아물었다`
          : `ㄴ 어그로 차단. 우리 경기장 오면 90분 내내 야유 듣고 가라`,
        isReply: true,
      },
    ],
  },
  {
    id: 'rb-2',
    boardTag: '속보',
    hotWeight: 2,
    title: (c) => `${josa(c.player, '이/가')} ${josa(c.otherClub, '으로/로')} 갔다는 소식 듣고 멘탈 나간 ${c.club} 팬들.txt`,
    body: (c) =>
      `${c.formerSummary ? `'${c.formerSummary}' 우리 홈페이지 선수 소개엔 아직 이렇게 적혀 있음.` : '우리 홈페이지엔 아직 사진도 안 내려갔음.'} 결국 ${c.otherClub} 오피셜 떴고 ${c.otherAbroad ? '이제 다른 리그 중계로나 봐야 됨' : '이제 맞대결에서 적으로 만나야 됨'}`,
    comments: (c) => [
      {
        text: c.feeM
          ? `€${c.feeM}M 받아 놓고 빈자리 안 메우면 보드진 진짜 반성해야 된다;;`
          : `돈 아끼다 ${c.otherAbroad ? '남 좋은 일만 한' : '라이벌만 세게 만들어 준'} 거 아니냐 보드진 반성해라;;`,
      },
      {
        text: `ㄴ ${c.feeM ? '그 돈이면 보낼 만은 했지.' : '잡을 형편이 안 됐겠지.'} 근데 하필 ${josa(c.otherClub, '이/가')} 데려가네 ㅠㅠ`,
        isReply: true,
      },
      { text: `프로니까 이해는 하는데 우리 상대로 세리머니만 하지 마라` },
      { text: c.otherAbroad ? `챔스에서 만나면 그때 보자` : `다음 맞대결 날짜 달력에 동그라미 쳤다` },
    ],
  },
  {
    id: 'rb-3',
    boardTag: '개념글',
    hotWeight: 2,
    title: (c) => `${c.player} ➔ ${c.otherClub} 이적, 우리가 손해냐 이득이냐?`,
    body: (c) =>
      `빡치는 건 빡치는 거고 냉정하게 따져보자${c.formerSummary ? `(${c.formerSummary})` : ''}. 아깝긴 한데 ${c.feeM ? '그 돈으로' : '그 자리에'} 젊은 애 키우면 우리가 이길 수도 있음`,
    comments: (c) => [
      { text: `냉정한 척하지 마라 ㅋㅋㅋ ${c.otherClub} 유니폼 입은 사진 보고 혈압 올랐잖아` },
      { text: `우리가 더 잘해서 ${josa(c.player, '이/가')} 후회하게 만들면 됨` },
      {
        text: c.otherAbroad
          ? `ㄴ 맞말 개추. 나중에 돌아오고 싶다는 소리 나오게 만들자`
          : `ㄴ 맞말 개추. 맞대결 때 ${c.player} 평점 5점대 만들어주자`,
        isReply: true,
      },
      { text: `근데 ${c.otherClub}에서 잘할 것 같아서 더 짜증남` },
    ],
  },
];

/** 13. World Inter-Club Blockbuster Transfers (Mid-season & Offseason) */
export const WORLD_BIG_TRANSFER_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'wbt-1',
    boardTag: '속보',
    hotWeight: 2,
    title: (c) => `${c.otherClub}, ${c.fromClub ?? '타 구단'}에서 ${c.otherPlayer}(OVR ${c.playerOvr}) 영입`,
    body: (c) =>
      `${c.feeM && c.feeM > 0 ? `추정 이적료 €${c.feeM}M에` : '자유계약으로'} ${josa(c.otherPlayer, '이/가')} ${c.otherClub} 유니폼을 입었다. ${c.fromClub ?? '전 소속팀'} 쪽 게시판은 지금 글이 1분에 하나씩 올라오는 중`,
    comments: (c) => [
      { text: `${c.otherClub} 또 하나 긁어가네 ㅋㅋㅋ 이번 시즌 작정했냐` },
      { text: `${c.fromClub ?? '그쪽'} 팬들 오늘은 건드리지 말자 ㅠㅠ` },
      { text: `ㄴ 이미 건드렸다가 열 명한테 혼나고 왔음`, isReply: true },
      { text: `저기 선발 명단 적어보니까 장난 아니네 ㄷㄷ` },
    ],
  },
  {
    id: 'wbt-2',
    boardTag: '이적루머',
    title: (c) => `${c.otherClub}에 ${c.otherPlayer}(OVR ${c.playerOvr}) 합류… 자리 있긴 하냐`,
    body: (c) =>
      (c.feeM ?? 0) > 0
        ? `€${c.feeM}M 쓰고 벤치에 앉히지는 않을 테니 누구 하나는 밀려난다. 그 누구한테 위로 문자라도 보내야 되나`
        : `이적료 안 들었다고 편하게 벤치에 앉히려나. 저 팀 선발 명단 다시 써 보다가 종이가 모자랐다`,
    comments: (c) => [
      { text: `저 팀은 벤치 의자부터 좋은 걸로 바꿔야겠네` },
      { text: `ㄴ 우리는 의자만이라도 따라가자`, isReply: true },
      {
        text: c.fromClub
          ? `${c.fromClub} 팬들은 오늘 유니폼 서랍 정리하고 있겠다`
          : `발표 사진에서 혼자 웃고 있던데 밀려날 사람은 못 웃겠다`,
      },
    ],
  },
  {
    id: 'wbt-3',
    boardTag: '갈드컵',
    title: (c) => `${c.otherClub} ${josa(c.otherPlayer, '을/를')} 데려왔던데 우리 팀보다 세졌냐?`,
    body: (c) =>
      `선발 명단 써보니까 ${c.otherClub} 장난 아니네 ㅋㅋㅋ ${c.club} 팬으로서 배 아프다`,
    comments: () => [
      { text: `이름값만 보면 무서운데 결국 붙어봐야 앎` },
      { text: `한 명 산다고 다 세지면 나는 벌써 부자다` },
      { text: `ㄴ 네가 산 건 과자 한 봉지잖아`, isReply: true },
    ],
  },
  {
    id: 'wbt-4',
    fits: (c) => (c.feeM ?? 0) >= 20,
    boardTag: '실시간',
    title: (c) => `€${c.feeM}M이면 동네에 놀이터를 몇 개 짓냐`,
    body: (c) => `그네까지 세다가 포기했다. ${josa(c.otherClub, '은/는')} 그 돈으로 ${c.otherPlayer} 한 명 데려감`,
    comments: () => [
      { text: `미끄럼틀도 하나 넣어줘라` },
      { text: `ㄴ 예산이 남아서 두 개 넣었다`, isReply: true },
    ],
  },
  {
    id: 'wbt-5',
    fits: (c) => c.fromClub !== undefined,
    boardTag: '갈드컵',
    title: (c) => `${c.fromClub} 팬인 친구한테 연락할까 말까`,
    body: (c) => `${c.otherPlayer} ${c.otherClub}행 기사 보고 "야 괜"까지 썼다가 지웠음. 지금 30분째 커서만 깜빡임`,
    comments: () => [
      { text: `우는 고양이 사진 하나만 보내라` },
      { text: `ㄴ 보냈더니 읽고 나갔다`, isReply: true },
    ],
  },
  {
    id: 'wbt-6',
    boardTag: '갈드컵',
    title: (c) => `${c.otherClub}에 OVR ${c.playerOvr}짜리가 하나 늘었다. ${c.otherPlayer}`,
    body: () => `저 팀 만나게 되면 나는 티비 앞에서 기도하는 쪽을 맡을게. 뛰는 건 선수들이 해줘라`,
    comments: () => [
      { text: `소리 지르는 쪽은 자리 남았냐` },
      { text: `ㄴ 마감됐다. 물 떠 오는 쪽만 남음`, isReply: true },
    ],
  },
  {
    id: 'wbt-7',
    boardTag: '실시간',
    title: (c) => `${c.otherPlayer} 입단 사진 보고 우리 구단 계정에 들어가 봤다`,
    body: (c) => `${josa(c.otherClub, '은/는')} 꽃다발에 악수에 난리인데 우리는 스프링클러 돌아가는 사진 올라와 있음. 좋아요는 눌렀다`,
    comments: () => [
      { text: `그 스프링클러 OVR 몇이냐` },
      { text: `ㄴ 활동량은 리그 최고임`, isReply: true },
    ],
  },
  {
    id: 'wbt-8',
    fits: (c) => !(c.feeM && c.feeM > 0),
    boardTag: '속보',
    title: (c) => `${c.otherClub}, ${c.otherPlayer} 이적료 0원이라고?`,
    body: (c) => `OVR ${josa(c.playerOvr, '을/를')} 그냥 데려갔네. 나는 마트에서 하나 사면 하나 더 주는 것만 찾아도 20분 걸리는데`,
    comments: () => [
      { text: `그거 유통기한 봤냐` },
      { text: `ㄴ 내일까지였다`, isReply: true },
    ],
  },
  {
    id: 'wbt-9',
    fits: (c) => c.fromClub !== undefined && c.playerOvr >= 80,
    boardTag: '속보',
    title: (c) => `${c.otherPlayer} ${c.fromClub} 떠나 ${c.otherClub}행`,
    body: (c) => `유니폼 가게 사장님 오늘 야근하시겠다. 저쪽은 이름표 떼느라, 이쪽은 붙이느라. OVR ${josa(c.playerOvr, '이/가')} 움직이면 다리미도 바쁨`,
    comments: () => [
      { text: `떼는 게 붙이는 것보다 어렵다던데` },
      { text: `ㄴ 드라이기로 살살 녹이면 됨. 해봤다`, isReply: true },
    ],
  },
  {
    id: 'wbt-10',
    boardTag: '이적루머',
    title: (c) => `${c.otherClub} 영입 기사 읽다가 우리 구단 채용 공고까지 봤다`,
    body: (c) => `저쪽은 ${c.otherPlayer}(OVR ${c.playerOvr}), 우리는 구내식당 조리원 한 분 구하심. 둘 다 중요한 자리다`,
    comments: () => [
      { text: `지원해라. 식단으로 이기자` },
      { text: `ㄴ 계란 프라이까지만 가능하다고 썼다`, isReply: true },
    ],
  },
];

/** 14. Late-season expiring contracts */
export const FA_CONTRACT_DRAMA_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'fa-1',
    boardTag: '이적루머',
    hotWeight: 2,
    title: (c) => `${c.club} ${c.player}, 시즌 끝나면 계약 만료… 빅클럽들 벌써 전화 중`,
    body: (c) =>
      `${josa(c.player, '과/와')} 구단 재계약 얘기가 아직 안 끝났다. 재계약에 쓸 돈을 남겨두지 않으면 이적료 한 푼 없이 라이벌한테 보낼 수도 있음`,
    comments: (c) => [
      { text: `${c.player} 다른 팀 유니폼 입은 사진 뜨면 나 그날 저녁 굶는다 ㅠㅠ` },
      { text: `직접 키운 선수면 정 때문에 좀 깎아준다더라` },
      { text: `ㄴ 그것도 한두 명이지. 네다섯 명이 한꺼번에 만료되면 다는 못 잡음 ㅠㅠ`, isReply: true },
      { text: `상금 많이 타서 재계약부터 하자` },
    ],
  },
  {
    id: 'fa-2',
    boardTag: '실시간',
    title: (c) => `여름에 ${c.player} 무조건 잡아야 됨 vs 보내고 리빌딩`,
    body: () =>
      `슬슬 재계약 얘기가 나오네. 다 잡으면 여름에 쓸 돈이 없고, 안 잡으면 내보낸 선수한테 골 먹힐 것 같고. 감독 머리 아프겠다`,
    comments: () => [
      { text: `에이스는 무조건 잡아야지! 대체자 구하는 게 더 비쌈` },
      { text: `나이 많거나 못 뛴다고 삐진 애는 FA로 보내고 그 돈으로 새로 사자` },
      { text: `ㄴ 근데 보낸 선수가 같은 리그로 들어가면 멘탈 터진다 ㅋㅋ`, isReply: true },
    ],
  },
  {
    id: 'fa-3',
    boardTag: '이적루머',
    title: (c) => `${c.player} 에이전트가 다른 구단 만났다는데… 우리 구단은 뭐 함`,
    body: (c) =>
      `${c.club}에서 ${josa(c.player, '을/를')} 두고 재계약 줄다리기가 길어지고 있음. 결국 시즌 끝날 때 돈이 얼마나 남아 있느냐가 문제`,
    comments: () => [
      { text: `이적시장 막판에 괜히 지르지 말고 이 돈부터 챙겨놔라` },
      { text: `떠나면 유니폼 새로 사야 되는데… 지금 입는 것도 할부 덜 끝났다` },
    ],
  },
  {
    id: 'fa-4',
    boardTag: '실시간',
    title: (c) => `${c.player} 계약 끝나는 날이 내 적금 만기보다 빠르다`,
    body: () => `둘 다 놓치면 안 되는데 은행은 문자라도 보내준다. 우리 구단은 조용함`,
    comments: () => [
      { text: `적금은 자동 연장이라도 되지` },
      { text: `ㄴ 선수도 그 버튼 좀 만들어줘라`, isReply: true },
    ],
  },
  {
    id: 'fa-5',
    boardTag: '이적루머',
    title: (c) => `구단 로비에 볼펜 두고 왔다. ${c.player} 사인하시라고`,
    body: (c) => `잘 나오는지 확인도 했음. OVR ${c.playerOvr}짜리 계약이 끝나 가는데 펜이 없어서 못 했다는 말은 안 나와야지`,
    comments: () => [
      { text: `그거 안내 데스크에서 쓰고 계시던데` },
      { text: `ㄴ 뚜껑에 이름 써 붙일걸`, isReply: true },
    ],
  },
  {
    id: 'fa-6',
    boardTag: '실시간',
    title: (c) => `${c.player} 재계약 기사인 줄 알고 눌렀는데 주차 안내였다`,
    body: () => `구단 알림만 뜨면 심장부터 내려앉는데 세 번 연속 홈경기 주차 얘기임. 나 차도 없다`,
    comments: () => [
      { text: `그래서 어디에 대면 되냐` },
      { text: `ㄴ 북문 쪽이 빨리 빠진대. 왜 외웠지 나`, isReply: true },
    ],
  },
  {
    id: 'fa-7',
    boardTag: '갈드컵',
    title: (c) => `${c.player} 재계약 협상 내가 대신 해줄 수 있다`,
    body: () => `중고 거래 8년 차라 안 깎이는 게 없음. "쿨거래 하시죠" 한마디면 도장 찍는다`,
    comments: () => [
      { text: `그러다 계약서를 문고리에 걸어두고 가라는 거 아니냐` },
      { text: `ㄴ 비대면도 된다고 전해줘라`, isReply: true },
    ],
  },
  {
    id: 'fa-8',
    fits: (c) => !c.inEurope && c.remainingRounds !== undefined && c.remainingRounds >= 1 && c.remainingRounds <= 10,
    boardTag: '이적루머',
    title: (c) => `리그 ${c.remainingRounds}경기 남았는데 ${c.player} 계약은 아직이다`,
    body: () => `이어달리기로 치면 마지막 주자가 뛰고 있는데 구단은 아직 신발 끈 묶는 중임`,
    comments: () => [
      { text: `맨발로라도 뛰어라` },
      { text: `ㄴ 바통 말고 펜 들고`, isReply: true },
    ],
  },
];

/** 15. Summer Bosman FA & Relegation Buyout Sale */
export const BOSMAN_BUYOUT_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'bb-1',
    boardTag: '이적루머',
    hotWeight: 2,
    title: (c) => `강등권 ${c.otherClub} 에이스 ${c.otherPlayer}, 바이아웃 €${c.feeM ?? 45}M면 풀린다는데?`,
    body: (c) =>
      `${c.otherClub} 순위가 저러니까 ${c.otherPlayer}(OVR ${c.playerOvr}) 계약에 있던 바이아웃 조항이 열리는 듯. 이 값이면 빅클럽들도 가만 안 있을걸`,
    comments: (c) => [
      { text: `€${c.feeM ?? 45}M이면 진짜 혜자네 ㄷㄷ` },
      { text: `돈만 내면 구단은 못 막는데, 다른 빅클럽이 먼저 낼 수도 있음. 돈 챙겨놔라` },
      { text: `ㄴ 여름 이적시장 열리자마자 전화부터 돌린다 ㅋㅋ`, isReply: true },
    ],
  },
  {
    id: 'bb-2',
    boardTag: '개념글',
    title: () => `이번 여름 자유계약(FA) 명단 봤냐? 누구 노릴 거임?`,
    body: () =>
      `이적료 없이 계약금만 주면 되는 선수들이 풀린다. 당장 뛸 베테랑도 있고 다시 떠보려는 어린 선수도 있고. 제일 큰 이름은 빅클럽이랑 돈싸움해야 될 듯`,
    comments: () => [
      { text: `재계약하고 돈 빠듯할 때 베테랑 하나 주워 오면 개꿀이더라` },
      { text: `큰 이름은 무조건 돈싸움임. 지갑 두꺼울 때만 들어가라 ㅋㅋ` },
      { text: `ㄴ 약한 자리는 스카우트 붙여서 따로 찾는 게 나음`, isReply: true },
    ],
  },
  {
    id: 'bb-3',
    boardTag: '실시간',
    title: (c) => `${c.otherClub} 결국 저 순위로 끝났네… 여름에 누구 남냐`,
    body: (c) =>
      `${c.otherPlayer} 바이아웃 조항 얘기가 계속 나오네. 여름 이적시장 열리면 전화 불날 듯`,
    comments: () => [
      { text: `우리 빈자리에 딱인데 전화라도 해봐라` },
      { text: `정가보다 훨씬 싸게 살 수 있다던데 이걸 안 사?` },
    ],
  },
];

/** 16. Dramatic Comeback / 85'+ Late Winner */
export const DRAMATIC_COMEBACK_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'dc-1',
    boardTag: '개념글',
    hotWeight: 2,
    title: (c) => `${c.opp}전 ${c.score}!! 종료 직전에 이게 들어가네 ㄷㄷ`,
    body: (c) =>
      `다 끝난 줄 알고 TV 끄려는데 ${josa(lateHero(c), '이/가')} 넣어버리네 ㅋㅋㅋㅋ 리모컨 던질 뻔했다`,
    comments: () => [
      { text: `새벽에 소리 질렀다가 옆집에서 벽 두드림 ㅋㅋㅋㅋㅋ 죄송합니다!!` },
      { text: `막판에 다 올라가라고 손짓한 감독이 이겼네` },
      { text: `ㄴ 상대 수비수들 다 그 자리에 주저앉더라 ㅋㅋㅋ`, isReply: true },
      { text: `나 85분에 껐는데… 하이라이트로 본다…` },
    ],
  },
  {
    id: 'dc-2',
    fits: countsForPoints,
    boardTag: '실시간',
    hotWeight: 2,
    title: (c) => `오늘 ${c.club} vs ${c.opp}(${c.score}) 안 본 사람 지금이라도 다시보기 틀어라`,
    body: (c) =>
      `막판까지 안 놓더니 결국 승점 3점 가져옴 ㅋㅋㅋ ${josa(lateHero(c), '이/가')} 넣고 코너플래그로 달려가는데 벤치까지 다 뛰어나옴`,
    comments: () => [
      { text: `결과 알고 봐도 손에 땀 남` },
      { text: `시즌 끝나고 영상 만들면 이 장면은 무조건 들어간다` },
      { text: `ㄴ 배경 음악까지 이미 정해놨음`, isReply: true },
    ],
  },
  {
    id: 'dc-3',
    boardTag: '경기후기',
    hotWeight: 2,
    title: (c) => `[끝나기 직전] ${c.opp}전 ${c.score}, 막판에 갈랐다`,
    body: (c) =>
      `비기는 줄 알고 다들 마무리 글 쓰고 있었는데 ${lateHero(c)} 한 방에 게시판 전부 새 글로 덮임. ${c.club} 이래서 못 끊는다`,
    comments: () => [
      { text: `이 팀 응원하면 수명 줄어듦 ㅋㅋ` },
      { text: `마지막까지 다리가 안 멈추더라` },
    ],
  },
  {
    id: 'dc-4',
    fits: all(countsForPoints, scoredAtMost(2)),
    boardTag: '개념글',
    title: (c) => `${c.club} 특: 비길 것 같은 경기도 끝내 ${josa(c.score, '으로/로')} 이겨버림 ㅋㅋ`,
    body: (c) =>
      `${c.opp} 상대로 80분까지 답답했는데 막판에 ${josa(lateHero(c), '이/가')} 해결해 줌. 이런 승점 3점이 제일 맛있다`,
    comments: () => [
      { text: `안 풀리는 날에도 이기는 팀 = 강팀` },
      { text: `상대 골키퍼 표정 보고 좀 미안했음` },
    ],
  },
];

/** 17. Youth Graduate Debut & Touchline Tactics */
/** Young and not yet among the best: a man of OVR 85, or past 23, is no unknown any more */
const stillAProspect = (c: CommunityTemplateContext): boolean => c.playerOvr < 85 && c.playerAge <= 23;

export const YOUTH_DEBUT_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'yd-1',
    // "a first-team player at last" is news in his first weeks only, and never about an established star
    fits: (c) => (c.playerApps ?? 0) <= 6 && stillAProspect(c),
    boardTag: '개념글',
    title: (c) => `우리 유스 ${c.player}(${c.playerAge}세) 이제 진짜 1군 선수네 ㅠㅠ`,
    body: (c) =>
      `유스 경기 보러 다닐 때부터 봤는데 ${josa(c.player, '이/가')} 1군 형들이랑 같이 몸 푸는 거 보니까 괜히 내가 뿌듯함. 다른 데 갈 생각은 하지도 마라`,
    comments: () => [
      { text: `사 온 선수보다 키운 선수가 제일 낭만 있지 ㅠㅠ` },
      { text: `꾸준히 뛰게 해주면 진짜 크게 될 애임` },
      { text: `ㄴ 이런 애가 주장 완장 차는 날까지 응원한다`, isReply: true },
    ],
  },
  {
    id: 'yd-2',
    // a promise for later: not for a man who is already among the best, or past the age of promise
    fits: (c) => c.playerPlayedLast !== false && stillAProspect(c),
    boardTag: '경기후기',
    title: (c) => `${c.club} 유스 출신 ${c.player}(${c.playerAge}세) 요즘 움직이는 거 봤음?`,
    body: (c) =>
      `어린데 형들 사이에서 주눅이 안 듦. 공 달라고 손부터 들더라. 몇 년 뒤엔 ${c.player} 중심으로 팀 짤 듯`,
    comments: () => [
      { text: `유스에서 하나 제대로 올라오면 몇 년은 든든하더라` },
      { text: `등번호 박아주고 평생 원클럽맨으로 키우자!!` },
    ],
  },
  {
    id: 'yd-3',
    fits: (c) => c.playerPlayedLast !== false && stillAProspect(c),
    boardTag: '실시간',
    title: (c) => `유스 ${c.player}(${c.playerAge}세) 크는 속도 봐라… 곧 주전이다`,
    body: () =>
      `나올 때마다 볼 잡는 게 달라짐. 벌써 다음 주장감이라고 하는 사람도 있던데 그건 좀 천천히 가자 ㅋㅋ`,
    comments: () => [
      { text: `유스 코치님들 보너스 줘라 ㅋㅋ` },
      { text: `한 해만 더 지나면 진짜 무서워질 듯` },
    ],
  },
  {
    id: 'yd-4',
    fits: (c) => (c.playerApps ?? 7) >= 7 || !stillAProspect(c),
    boardTag: '개념글',
    title: (c) => `${c.player}(${c.playerAge}세) 우리 유스 출신인 거 까먹는 사람 많더라`,
    body: (c) =>
      `${(c.playerApps ?? 7) >= 7 ? `올 시즌 벌써 ${c.playerApps ?? 7}경기. ` : ''}하도 자연스럽게 뛰어서 사 온 선수인 줄 아는 사람이 있음`,
    comments: () => [
      { text: `유스 경기 때 음료수 사주던 아저씨들 뿌듯하겠네` },
      { text: `이적료 0원이라는 게 제일 무섭다` },
    ],
  },
  {
    id: 'yd-5',
    fits: all(stillAProspect, inLastMatch(() => true)),
    boardTag: '경기후기',
    title: (c) => `${c.player}(${c.playerAge}세) ${c.opp}전 ${c.playerLast?.minutes ?? 0}분 뛴 거 적어놨다`,
    body: () => `유스 때부터 출전 시간을 수첩에 적는 중임. 볼펜 색도 정해놨다. 우리 아들 키는 언제 쟀는지 기억이 안 나는데`,
    comments: () => [
      { text: `아들 키부터 재고 와라` },
      { text: `ㄴ 재고 왔다. 2cm 컸더라`, isReply: true },
    ],
  },
  {
    id: 'yd-6',
    fits: inLastMatch((last) => last.goals > 0),
    boardTag: '실시간',
    title: (c) => `유스 출신 ${josa(c.player, '이/가')} 넣은 골은 두 골로 쳐주자`,
    body: (c) => `${c.opp}전 그 골 우리 아파트에서 내가 제일 크게 소리 질렀음. 경비실에서 인터폰 옴`,
    comments: () => [
      { text: `경비 아저씨도 보고 계셨을 듯` },
      { text: `심판한테 규칙 바꾸자고 전화해 본다` },
    ],
  },
  {
    id: 'yd-7',
    boardTag: '개념글',
    title: (c) => `${c.club} 유스 경기 보러 가는 사람 있냐`,
    body: (c) => `${c.player} 나온 데라서 한 번 가봤는데 관중석에 학부모랑 나밖에 없더라. 귤 두 개 얻어먹고 옴`,
    comments: () => [
      { text: `학부모인 척했냐` },
      { text: `ㄴ 삼촌이라고 했음`, isReply: true },
      { text: `다음 유망주 이름은 여기에 먼저 적어라` },
    ],
  },
  {
    id: 'yd-8',
    fits: (c) => c.playerAge <= 21 && stillAProspect(c),
    boardTag: '갈드컵',
    title: (c) => `${c.playerAge}살 때 뭐 했는지 적고 가라. ${josa(c.player, '은/는')} 1군에 있음`,
    body: () => `나는 운전면허 필기에서 두 번 떨어졌다. 세 번째에 붙은 건 엄마도 아직 모르심`,
    comments: () => [
      { text: `급식 두 번 받는 방법 연구했다` },
      { text: `피시방 야간 정액권 끊고 거기서 아침을 맞았음` },
    ],
  },
];

export const TOUCHLINE_TACTICS_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'tt-1',
    fits: nightToEnjoy,
    boardTag: '개념글',
    title: (c) => `[전술 칼럼] ${c.opp}전에서 본 ${c.club} 감독의 수싸움`,
    body: (c) =>
      `${c.formation}에 ${c.tacticName}. 공이 멈출 때마다 감독이 테크니컬 에어리어 끝까지 나와서 수비 위치를 다시 잡아주더라. 선수들도 바로 알아듣고`,
    comments: () => [
      { text: `중계 카메라가 감독만 따라다녔으면 좋겠다` },
      { text: `저렇게 소리 지르면 목 다 나갈 텐데` },
      { text: `ㄴ 벤치 앞에서 90분을 서 있음. 감독도 체력전이다`, isReply: true },
    ],
  },
  {
    id: 'tt-2',
    fits: betterAfterBreak,
    boardTag: '경기후기',
    title: (c) => `${c.opp}전(${c.score}) ${c.club} 벤치 지휘 얘기 좀 해보자`,
    body: (c) =>
      `후반 들어 ${c.tacticName} 제대로 돌아가더라. 하프타임에 뭐라고 했는지 녹음본 좀 풀어줘라`,
    comments: () => [
      { text: `물병 두 개로 설명했다던데 ㅋㅋ` },
      { text: `선수 이름값만으로 하는 팀은 아님` },
    ],
  },
  {
    id: 'tt-3',
    fits: all(hasMoreToPlay, (c) => !c.usesCounter && c.pressing !== false && (c.oppGoals ?? 0) <= 1),
    boardTag: '개념글',
    title: (c) => `${c.formation} + ${c.tacticName}, ${c.opp}전에서 어디까지 올라가서 막았나`,
    body: (c) =>
      `중원 간격이 거의 안 벌어짐. 공 뺏긴 자리에서 바로 다시 뺏으러 가니까 뒤에 있는 애들이 덜 뛰어도 되더라. ${josa(c.club, '은/는')} 이게 제일 큰 무기임`,
    comments: () => [
      { text: `이런 글 때문에 여기 온다. 그림도 그려줘라` },
      { text: `강팀 만나서도 이대로만 해주면 됨` },
    ],
  },
  {
    id: 'tt-4',
    boardTag: '실시간',
    title: (c) => `${c.opp}전에서 감독이 수첩에 뭐 적는 거 잡혔는데`,
    body: () =>
      `적자마자 옆에 있던 코치를 부르더니 둘이 한참 들여다봄. 저 수첩 경매에 나오면 월급 건다`,
    comments: () => [
      { text: `펼쳐 보면 저녁 메뉴 적혀 있을 듯 ㅋㅋ` },
      { text: `ㄴ 그래도 산다`, isReply: true },
    ],
  },
  {
    id: 'tt-5',
    fits: (c) => (c.oppGoals ?? 0) === 0 && (c.oppShotsOnTarget ?? 0) <= 3,
    boardTag: '개념글',
    title: (c) => `${c.opp}전 무실점, 어디서 막았는지 그려봤다`,
    body: (c) =>
      `${c.formation}에서 골문 앞을 다 잠갔더라. 상대는 유효슈팅 몇 번 못 해보고 끝남`,
    comments: () => [
      { text: `발로 그린 것 같은데 이해는 잘 됨 ㅋㅋ` },
      { text: `무실점이면 수비수들 업고 동네 한 바퀴 돌아야지` },
    ],
  },
  {
    id: 'tt-6',
    fits: (c) => nightToEnjoy(c) && (c.ourGoals ?? 0) >= 2,
    boardTag: '경기후기',
    title: (c) => `${c.opp}전 골 장면은 들어가기 20초 전부터 봐야 제맛이다`,
    body: (c) =>
      `골망 말고 그 앞을 보라는 말이 맞더라. ${c.tacticName}에서 누가 먼저 움직이는지 다 보임. 오늘 세 번 돌려봤다`,
    comments: () => [
      { text: `골키퍼한테도 도움 반 개씩 줘라` },
      { text: `이런 거 짚어주는 사람 있어서 게시판 온다` },
    ],
  },
  {
    id: 'tt-7',
    fits: (c) => c.ourPossession !== undefined && c.ourPossession >= 55,
    boardTag: '개념글',
    title: (c) => `${c.opp}전 점유율 ${c.ourPossession}%, 화장실 갈 틈이 없었다`,
    body: (c) => `${c.formation}에서 공이 계속 우리 발밑에 있더라. 뺏기면 가려고 했는데 안 뺏겨서 못 감`,
    comments: () => [
      { text: `그래서 어떻게 됐냐` },
      { text: `ㄴ 하프타임에 뛰어갔다. 기록 세움`, isReply: true },
    ],
  },
  {
    id: 'tt-8',
    fits: (c) => c.result === 'W' && nightToEnjoy(c) && c.ourPossession !== undefined && c.ourPossession <= 45,
    boardTag: '갈드컵',
    title: (c) => `점유율 ${c.ourPossession}%인데 이겼다. 축구교실에서 배운 거랑 다른데`,
    body: (c) => `패스 많이 한 쪽이 이긴다고 배웠거든. ${c.opp}전 ${c.score} 보고 수강료 돌려받으러 간다`,
    comments: () => [
      { text: `환불 되면 나도 좀 알려줘` },
      { text: `ㄴ 유소년반이라 안 된대. 나 서른넷인데`, isReply: true },
    ],
  },
  {
    id: 'tt-9',
    // few shots are a compliment only while most of them stayed out
    fits: (c) =>
      nightToEnjoy(c) &&
      c.oppShotsOnTarget !== undefined &&
      c.oppShotsOnTarget > 0 &&
      c.oppShotsOnTarget <= 2 &&
      c.oppGoals !== undefined &&
      c.oppGoals < c.oppShotsOnTarget,
    boardTag: '경기후기',
    title: (c) => `${josa(c.opp, '이/가')} 골문 안으로 찬 게 딱 ${c.oppShotsOnTarget}개`,
    body: (c) =>
      c.oppGoals === 0
        ? `${c.formation}에서 줄 간격 맞추는 거 보는 게 요즘 제일 재밌다. 우리 골키퍼 유니폼은 빨래통에 안 넣고 다시 걸어도 될 듯`
        : `${c.formation}에서 줄 간격 맞추는 거 보는 게 요즘 제일 재밌다. 한 골 먹은 건 운이 없었던 걸로 치자`,
    comments: (c) => [
      { text: c.oppGoals === 0 ? `그래도 빨아라. 땀은 났다` : `골키퍼는 할 일도 없었는데 억울하겠네` },
      { text: `수비 간격 얘기하는 사람 처음 봐서 추천 누름` },
    ],
  },
  {
    id: 'tt-10',
    // level on the night, but in a tie over two legs one goal more may not have been what was missing
    fits: (c) => c.result === 'D' && !c.uclKnockout,
    boardTag: '개념글',
    title: (c) => `${c.opp}전 ${c.score}, 감독이면 어디를 바꿨을까`,
    body: (c) => `${c.tacticName} 자체는 나쁘지 않았는데 한 골이 모자랐음. 샤워하면서 교체를 세 번 해봤다. 물값만 나왔음`,
    comments: () => [
      { text: `샤워하면서 하는 감독은 전승임` },
      { text: `ㄴ 나는 양치할 때 우승도 했다`, isReply: true },
    ],
  },
  {
    id: 'tt-11',
    fits: (c) => c.result === 'W' && c.goalDiff === 1 && nightToEnjoy(c),
    boardTag: '실시간',
    title: () => `한 골 차 경기는 감독보다 내가 먼저 늙는다`,
    body: (c) => `${c.score}. 벤치에서 교체 준비만 해도 벌떡벌떡 일어났더니 만보기가 3천 보 찍혔다. 거실에서만`,
    comments: () => [
      { text: `운동까지 시켜주는 팀이네` },
      { text: `ㄴ 다음엔 두 골 차로 부탁드립니다. 다리 아픔`, isReply: true },
    ],
  },
  {
    id: 'tt-12',
    fits: (c) => nightToEnjoy(c) && c.scoredAt !== undefined && c.scoredAt.some((minute) => minute <= 12),
    boardTag: '경기후기',
    title: (c) => `${Math.min(...(c.scoredAt ?? [1]))}분 골 못 본 사람 나 말고 있냐`,
    body: (c) => `${c.opp}전 킥오프하고 안경 가지러 갔는데 거실에서 함성이 들림. ${c.tacticName} 준비한 거 시작하자마자 꺼냈더라`,
    comments: () => [
      { text: `안경은 찾았냐` },
      { text: `ㄴ 머리 위에 있었다`, isReply: true },
    ],
  },
  {
    id: 'tt-13',
    fits: (c) => nightToEnjoy(c) && c.scoredAt !== undefined && c.scoredAt.some((minute) => minute >= 80),
    boardTag: '경기후기',
    title: (c) => `${Math.max(...(c.scoredAt ?? [90]))}분 골 보려고 막차 보냈다`,
    body: (c) => `${c.opp}전 중간에 일어났으면 평생 후회할 뻔. 택시비 이만 원 나왔는데 기사님이랑 전술 얘기하느라 금방 옴`,
    comments: () => [
      { text: `기사님은 뭐라시냐` },
      { text: `ㄴ 교체를 좀 더 빨리 하라고 하심`, isReply: true },
    ],
  },
  {
    id: 'tt-14',
    boardTag: '개념글',
    title: (c) => `친구한테 ${c.formation} 설명하다가 집에 있는 컵을 다 썼다`,
    body: () => `식탁에 열한 개 세워야 되는데 컵이 여덟 개뿐이라 나머지는 귤로 채웠음. 설명 끝나기 전에 귤 자리가 다 비었음`,
    comments: () => [
      { text: `친구가 먹은 거냐` },
      { text: `ㄴ 까서 나눠줬다`, isReply: true },
      { text: `골키퍼는 컵으로 했지?` },
    ],
  },
  {
    id: 'tt-15',
    boardTag: '실시간',
    title: (c) => `아파트 주차장에 차가 ${josa(c.formation, '으로/로')} 서 있다`,
    body: () => `신기해서 사진 찍고 있으니까 경비 아저씨가 나오심. 설명해 드렸더니 맨 앞줄은 소화전 앞이라 빼라고 하신다`,
    comments: () => [
      { text: `공격수 빠지면 골은 누가 넣냐` },
      { text: `ㄴ 소화전`, isReply: true },
    ],
  },
  {
    id: 'tt-16',
    fits: (c) => c.result === 'W' && nightToEnjoy(c),
    boardTag: '실시간',
    title: (c) => `${c.opp}전 이긴 기념으로 세차했다`,
    body: (c) => `${c.score} 보고 기분이 좋아서 왁스까지 발랐음. 물기 닦고 돌아서니까 새가 벌써 다녀갔다`,
    comments: (c) => [
      { text: `그 새 ${c.opp} 팬이다` },
      { text: `ㄴ 조준은 유효슈팅이었음`, isReply: true },
    ],
  },
  {
    id: 'tt-17',
    fits: (c) => nightToEnjoy(c) && c.oppGoals === 0,
    boardTag: '실시간',
    title: () => `[팝니다] 우리 골대 그물. 90분 사용, 하자 없음`,
    body: (c) => `${c.opp}전에 걸어만 놨던 거라 새것이나 다름없음. ${josa(c.formation, '이/가')} 앞에서 다 막아줘서 공 구경을 못 했다고 함`,
    comments: () => [
      { text: `택포냐` },
      { text: `ㄴ 직접 와서 뜯어 가야 됨`, isReply: true },
    ],
  },
  {
    id: 'tt-18',
    fits: (c) => c.result === 'W' && nightToEnjoy(c) && (c.goalDiff ?? 0) >= 2,
    boardTag: '경기후기',
    title: () => `두 골 차 되니까 옆에서 코 고는 소리가 들린다`,
    body: (c) => `${c.opp}전 ${c.score}. 우리 집에서 감독을 제일 믿는 사람임. 불안하면 못 자는 사람이거든`,
    comments: () => [
      { text: `한 골 먹으면 깨냐` },
      { text: `ㄴ 골키퍼보다 먼저 일어남`, isReply: true },
    ],
  },
  {
    id: 'tt-19',
    fits: (c) => c.ourGoals === 0 && c.oppGoals === 0,
    boardTag: '경기후기',
    title: () => `0-0인데 목이 쉬었다`,
    body: () => `골도 없는데 왜 그러냐고 묻길래 설명을 못 했음. 90분 동안 "어어어"만 했다`,
    comments: () => [
      { text: `"어어어 어! 아…" 이거 맞지` },
      { text: `ㄴ 우리 집에 있었냐`, isReply: true },
    ],
  },
  {
    id: 'tt-20',
    fits: (c) => c.result === 'D' && (c.ourGoals ?? 0) > 0 && !c.uclKnockout,
    boardTag: '갈드컵',
    title: (c) => `약수터에서 모르는 어르신이랑 ${c.opp}전 교체 얘기함`,
    body: (c) => `${c.score}. 나는 더 빨리 바꿨어야 된다, 그분은 끝까지 놔뒀어야 된다. 얘기하느라 물통이 둘 다 넘쳤음`,
    comments: () => [
      { text: `결론은 났냐` },
      { text: `ㄴ 내일 아침 여섯 시에 2차전이다`, isReply: true },
    ],
  },
  {
    id: 'tt-21',
    fits: (c) => nightToEnjoy(c) && c.ourPossession !== undefined && c.ourPossession >= 58,
    boardTag: '경기후기',
    title: (c) => `점유율 ${c.ourPossession}%, 게임 패드 안 넘겨주던 우리 형 같았다`,
    body: (c) => `${josa(c.opp, '은/는')} 90분 내내 "나도 한 번만" 하는 동생이었음. 우리는 계속 "이 판만 끝나고" 했고`,
    comments: () => [
      { text: `동생이 곧 운다` },
      { text: `ㄴ 충전기 꽂힌 쪽 패드를 줬다`, isReply: true },
    ],
  },
  {
    id: 'tt-22',
    fits: (c) => nightToEnjoy(c) && c.scoredAt !== undefined && c.scoredAt.some((minute) => minute >= 47 && minute <= 53),
    boardTag: '실시간',
    title: (c) => `${(c.scoredAt ?? [47]).find((minute) => minute >= 47 && minute <= 53) ?? 47}분 골, 아직 자세도 못 잡았는데`,
    body: () => `쿠션 두 개 중에 뭘 허리에 댈지 고르고 있었다. 하프타임에 무슨 얘기를 했는지 나한테도 미리 알려줘라`,
    comments: () => [
      { text: `쿠션은 전반에 정해놔야지` },
      { text: `ㄴ 전반 끝나면 꺼진다. 교체가 필요함`, isReply: true },
    ],
  },
  {
    id: 'tt-23',
    fits: (c) => nightToEnjoy(c) && c.streak >= 5,
    boardTag: '개념글',
    title: (c) => `${c.formation} ${c.streak}경기 봤더니 이제 나도 저기서 뛸 수 있다`,
    body: () => `누가 언제 어디로 가는지 다 외웠음. 실전 테스트로 마을버스 잡으러 뛰어봤는데 30미터에서 끝났다`,
    comments: () => [
      { text: `교체 투입용이네` },
      { text: `ㄴ 90분 말고 90초용`, isReply: true },
    ],
  },
  {
    id: 'tt-24',
    fits: (c) => c.venue === 'away' && isNotLoss(c),
    boardTag: '경기후기',
    title: (c) => `${c.opp} 원정에서 우리 벤치 바로 뒤에 앉았다`,
    body: () => `감독 목소리가 거기까지 들림. 다 알아들은 척 고개를 끄덕였는데 한마디도 못 알아들었다`,
    comments: () => [
      { text: `뭐라고 하는 것 같았냐` },
      { text: `ㄴ "저 사람은 왜 자꾸 끄덕이냐"`, isReply: true },
    ],
  },
  {
    id: 'tt-25',
    fits: (c) => c.venue === 'home',
    boardTag: '개념글',
    title: () => `우리 팀 전술은 잔디 관리하는 분이 제일 잘 알 듯`,
    body: (c) => `${c.tacticName} 하면 어디가 제일 많이 밟히는지 매주 보시잖아. 칼럼 하나만 써주셨으면 좋겠다`,
    comments: () => [
      { text: `첫 문장이 "들어가지 마시오"일 듯` },
      { text: `ㄴ 마지막 문장도`, isReply: true },
    ],
  },
  {
    id: 'tt-26',
    // league places only: in Europe the number would come from another table
    fits: (c) => c.result === 'W' && !c.inEurope && c.oppRank !== undefined && c.oppRank <= 5 && c.oppRank < c.rank,
    boardTag: '개념글',
    title: (c) => `${c.oppRank}위 잡는 법 정리해 봤다. 준비물 ${c.formation}`,
    body: (c) => `1. ${josa(c.tacticName, '을/를')} 한다. 2. ${c.opp}보다 골을 많이 넣는다. 2번이 어려운데 오늘 해버림`,
    comments: () => [
      { text: `3번은 뭐냐` },
      { text: `ㄴ 자랑한다. 지금 하는 중`, isReply: true },
    ],
  },
  {
    id: 'tt-27',
    fits: (c) =>
      c.result === 'W' &&
      nightToEnjoy(c) &&
      (c.concededAt?.length ?? 0) > 0 &&
      (c.scoredAt?.length ?? 0) > 0 &&
      Math.min(...(c.concededAt ?? [0])) < Math.min(...(c.scoredAt ?? [0])),
    boardTag: '개념글',
    title: (c) => `${Math.min(...(c.concededAt ?? [1]))}분에 욕하려고 쓴 글, 안 올리길 잘했다`,
    body: (c) => `먼저 먹고 세 문단 썼는데 ${josa(c.score, '으로/로')} 끝나서 다 지웠음. 감독님은 영영 모르실 거다`,
    comments: () => [
      { text: `방금 여기서 자백했는데` },
      { text: `ㄴ 이 글도 지운다`, isReply: true },
    ],
  },
  {
    id: 'tt-28',
    fits: (c) => c.result === 'W' && nightToEnjoy(c) && (c.ourGoals ?? 0) >= 3,
    boardTag: '실시간',
    title: (c) => `${c.opp}전 끝나고 보니 거실 천장에 손자국이 ${c.ourGoals}개`,
    body: (c) => `골 들어갈 때마다 뛰어서 찍힌 거다. ${josa(c.tacticName, '이/가')} 잘 되는 날마다 도배할 날이 빨라짐`,
    comments: () => [
      { text: `천장이 낮은 거냐 네가 높이 뛴 거냐` },
      { text: `ㄴ 둘 다임. 그래서 헤딩은 안 한다`, isReply: true },
    ],
  },
  {
    id: 'tt-29',
    fits: (c) => c.oppShotsOnTarget === 0 && c.oppGoals === 0,
    boardTag: '경기후기',
    title: (c) => `${c.opp} 유효슈팅 0개. 우리 골키퍼는 출석만 했다`,
    body: (c) => `이런 날은 ${c.formation} 뒤에 안락의자 하나 놔드려도 됨. 스탠드랑 책 한 권도`,
    comments: () => [
      { text: `책은 무슨 장르로` },
      { text: `ㄴ 추리소설. 공이 어디 갔는지 찾는 내용`, isReply: true },
    ],
  },
  {
    id: 'tt-30',
    fits: (c) => c.ourGoals !== undefined && c.ourGoals <= 1,
    boardTag: '갈드컵',
    title: (c) => `놀이터에서 초등학생한테 ${c.tacticName} 설명한 후기`,
    body: () => `모래에 그림까지 그려가며 10분 했음. 끝까지 듣더니 "그래서 골은 언제 넣어요" 하고 그네 타러 감`,
    comments: () => [
      { text: `해설위원 시켜라` },
      { text: `ㄴ 나도 그게 궁금했다고 말해줬음`, isReply: true },
    ],
  },
  {
    id: 'tt-31',
    // level, and the last goal of the night was theirs
    fits: (c) =>
      c.result === 'D' &&
      !c.uclKnockout &&
      (c.concededAt?.length ?? 0) > 0 &&
      Math.max(...(c.concededAt ?? [0])) >= 82 &&
      Math.max(...(c.concededAt ?? [0])) > Math.max(0, ...(c.scoredAt ?? [])),
    boardTag: '경기후기',
    title: (c) => `${Math.max(...(c.concededAt ?? [90]))}분에 따라잡힌 날은 벽지 무늬를 센다`,
    body: (c) => `${c.score}. 세 번째 줄까지 셌는데 잠이 안 온다. 안 진 거라고 머리는 아는데 베개가 모름`,
    comments: () => [
      { text: `나는 천장 센다. 그쪽이 더 촘촘함` },
      { text: `ㄴ 우리 집 천장은 민무늬라 3초면 끝난다`, isReply: true },
    ],
  },
];

// =============================================================================
// v11.4.0: Matchday Ticket Boom/Slump, Commercial Deals & Severe Squad Exodus
// =============================================================================

/** 18. Matchday Sellout Boom / Attacking Entertainment / Star Merch Mania */
export const TICKET_SELLOUT_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'tk-boom-1',
    fits: (c) => (c.selloutStreak ?? 0) >= 3,
    boardTag: '실시간',
    hotWeight: 2,
    title: (c) => `[티켓팅 지옥] ${c.club} 홈 ${c.selloutStreak}경기 연속 매진… 이게 되네`,
    body: (c) =>
      `예매 열리고 30초 만에 끝남 ㅋㅋㅋ 평균 관중률 ${c.attendancePct ?? 97}%라던데 아이돌 콘서트보다 어렵다 진심`,
    comments: () => [
      { text: `결제창에서 튕김 ㅠㅠ 암표상들 다 잡아라 진짜` },
      { text: `빈손으로 돌아온 사람들끼리 치킨집에서 봅시다` },
      { text: `ㄴ 치킨집도 예약 꽉 참`, isReply: true },
    ],
  },
  {
    id: 'tk-boom-2',
    fits: hasMoreToPlay,
    boardTag: '개념글',
    hotWeight: 2,
    title: (c) => `${c.club} 직관 처음 갔다 온 친구가 다음 경기 언제냐고 물어봄`,
    body: (c) =>
      `축구 안 보던 애인데 ㅋㅋㅋ ${c.player} 공 잡을 때마다 다 같이 일어나는 거 보고 넘어간 듯. 입덕은 원래 이렇게 하는 거다`,
    comments: () => [
      { text: `지난번에 갔다 왔는데 표값 하나도 안 아까웠음` },
      { text: `친구한테 유니폼부터 사주면 못 도망감` },
      { text: `ㄴ 내가 그렇게 당했다`, isReply: true },
    ],
  },
  {
    id: 'tk-boom-3',
    boardTag: '개념글',
    hotWeight: 2,
    title: (c) => `${c.player} 유니폼 또 품절이라는데 구단은 돈 벌 생각이 없냐 ㅋㅋ`,
    body: (c) =>
      `경기장 앞에 열 명 서 있으면 일곱 명은 ${c.player} 마킹임 ㅋㅋㅋ 티켓도 유니폼도 이 선수가 다 팔아주는 중`,
    comments: (c) => [
      { text: `메가스토어 갔더니 ${c.player} 마킹 품절이라 예약 걸고 옴 ㅠㅠ` },
      { text: `이래서 간판은 끝까지 지켜야 하는 거임` },
      {
        text: c.isLastSeason
          ? `ㄴ 유니폼값으로 연봉은 다 뽑았을 듯`
          : `ㄴ 재계약 때 돈 좀 써도 유니폼값으로 다 뽑는다`,
        isReply: true,
      },
    ],
  },
  {
    id: 'tk-boom-4',
    fits: isHomeOrUnknown,
    boardTag: '경기후기',
    title: (c) => `오늘 ${c.club} 홈 응원 소리 중계 뚫고 나오네 ㅋㅋㅋㅋ`,
    body: (c) =>
      `관중률 ${c.attendancePct ?? 96}%면 거의 다 찬 거잖아. 90분 내내 노래가 안 끊김. 해설위원도 잠깐 말을 멈추더라`,
    comments: () => [
      { text: `현장 있었는데 아직도 귀가 멍멍함` },
      { text: `홈에서 이 정도로 불러주면 상대는 진짜 싫을 듯` },
    ],
  },
  {
    id: 'tk-boom-5',
    boardTag: '실시간',
    title: (c) => `${c.club} 시즌권 대기 줄이 경기장 한 바퀴라는데 진짜임??`,
    body: (c) =>
      `${c.inEurope ? '챔스 팀이라고 해도' : `지금 ${c.rank}위 팀`} 표가 이렇게 귀할 일이냐 ㅋㅋ 해외에서 비행기 타고 오는 사람도 있다던데 구단 티켓 담당자 요즘 싱글벙글하겠네`,
    comments: () => [
      { text: `개막 전에 시즌권 안 끊은 과거의 나 반성해라 ㅠㅠ` },
      { text: `그 돈으로 선수 한 명만 더 데려오자` },
    ],
  },
  {
    id: 'tk-boom-6',
    fits: hasMoreToPlay,
    boardTag: '개념글',
    title: (c) => `${c.club} 홈 경기 예매 성공한 사람 비결 좀`,
    body: () =>
      `알람 세 개 맞춰놓고 들어갔는데 눈앞에서 자리가 사라짐. 요즘은 다른 팀 팬들도 구경 온다던데 우리 자리는 남겨둬야지`,
    comments: () => [
      { text: `타팀 팬인데 나도 한 장 샀음. 미안` },
      { text: `올 시즌 티켓은 안 버리고 모으는 중` },
    ],
  },
  {
    id: 'tk-boom-7',
    fits: (c) => c.venue === 'home' && (c.ourGoals ?? 0) >= 1,
    boardTag: '경기후기',
    title: () => `표를 못 구해서 경기장 담벼락에 기대고 들었다`,
    body: (c) => `함성으로 골을 셌는데 ${c.opp}전 ${c.score}, 내가 센 거랑 딱 맞음. 다음에는 돗자리 가져간다`,
    comments: () => [
      { text: `담벼락에도 자리 있냐` },
      { text: `ㄴ 거기도 이제 줄 선다`, isReply: true },
    ],
  },
  {
    id: 'tk-boom-8',
    fits: (c) => c.venue === 'home' && (c.ourGoals ?? 0) >= 1 && isNotLoss(c),
    boardTag: '실시간',
    title: () => `옆자리 아저씨랑 90분 동안 무릎이 붙어 있었다`,
    body: (c) => `관중률 ${c.attendancePct ?? 96}%면 이렇게 됨. 이름도 모르는데 골 들어갈 때 끌어안았다`,
    comments: () => [
      { text: `결혼식 하면 불러야 되는 사이네` },
      { text: `ㄴ 축의금은 매점 커피로 받기로 했음`, isReply: true },
    ],
  },
];

/** 19. Matchday Empty Seats / Slump / Ticket Price Backlash */
export const TICKET_SLUMP_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'tk-slump-1',
    fits: all(isHomeOrUnknown, hasMoreToPlay, (c) => c.result !== 'W'),
    boardTag: '실시간',
    title: (c) => `오늘 ${c.club} 홈 중계 보는데 빈자리 왜 이리 많냐…`,
    body: (c) =>
      `관중률 ${c.attendancePct ?? 68}%까지 떨어졌다던데. 카메라가 관중석 비출 때마다 의자 색깔이 다 보임`,
    comments: () => [
      { text: `돈 내고 갔는데 이런 경기면 다음에 또 누가 가냐고 ㅠㅠ` },
      { text: `크게 한 번 이겨주면 금방 돌아옴` },
      { text: `ㄴ 선발이라도 좀 과감하게 바꿔봐라`, isReply: true },
    ],
  },
  {
    id: 'tk-slump-2',
    fits: all(isHomeOrUnknown, hasMoreToPlay, (c) => c.result !== 'W'),
    boardTag: '경기후기',
    title: () => `[직관 후기] 후반 70분에 나왔다. 처음임`,
    body: (c) =>
      `${c.opp} 상대로 ${c.score}… 끝까지 있으려고 했는데 옆자리 사람들이 하나둘 일어나더라. 내려오는 계단에 사람이 벌써 많았음`,
    comments: () => [
      { text: `갈 때는 금방이었는데 집에 오는 길이 두 배로 길더라…` },
      { text: `다음 홈 경기에서는 뛰는 모습이라도 보여줘라` },
    ],
  },
  {
    id: 'tk-slump-3',
    boardTag: '갈드컵',
    title: (c) => `${c.club} 홈경기 표가 당일에도 남아 있네`,
    body: () =>
      `예매 창에 빈 좌석이 너무 많아서 고르는 데 15분 걸렸음. 이렇게 고민하면서 골라본 건 처음이다`,
    comments: () => [
      { text: `자리 고르는 재미는 있는데 하나도 안 기쁨 ㅠㅠ` },
      { text: `재밌는 경기 몇 번이면 다시 꽉 찰 팬들임` },
    ],
  },
  {
    id: 'tk-slump-4',
    fits: hasMoreToPlay,
    boardTag: '실시간',
    title: () => `서포터즈 게시판에 "이번 주는 쉰다" 글이 세 개째다`,
    body: (c) =>
      `지금 ${c.rank}위에 홈 빈자리는 자꾸 늘고. 북 치던 형까지 쉰다는데 박자는 누가 맞추냐`,
    comments: () => [
      { text: `팬들 지갑은 공짜가 아니다` },
      { text: `다음 경기 이기면 또 다 온다. 내가 그럼` },
    ],
  },
  {
    id: 'tk-slump-5',
    boardTag: '실시간',
    title: () => `우리 경기장 안내 방송이 메아리로 한 번 더 들린다`,
    body: (c) => `관중률 ${c.attendancePct ?? 68}%면 이렇게 됨. 선수 소개도 두 번씩 들어서 명단을 다 외웠다`,
    comments: () => [
      { text: `메아리가 우리 구역보다 응원 크게 하더라` },
      { text: `ㄴ 걔는 한 경기도 안 빠진다. 시즌권인 듯`, isReply: true },
    ],
  },
  {
    id: 'tk-slump-6',
    boardTag: '경기후기',
    title: () => `파도타기가 내 옆에서 끊겼다`,
    body: (c) => `관중률 ${c.attendancePct ?? 68}%면 받아줄 사람이 없음. 혼자 일어났다가 기지개 켜는 척하고 앉았다`,
    comments: () => [
      { text: `맞은편에서 봤는데 자연스러웠다` },
      { text: `ㄴ 하품까지 했으면 완벽했음`, isReply: true },
    ],
  },
  {
    id: 'tk-slump-7',
    boardTag: '갈드컵',
    title: () => `우리 구역 응원단장이 확성기를 내려놨다`,
    body: () => `앞줄 몇 명뿐이라 그냥 말로 해도 다 들린다고 하심. 응원이 아니라 반상회 같았다`,
    comments: () => [
      { text: `안건은 뭐였냐` },
      { text: `ㄴ 북 누가 칠 거냐. 만장일치로 아무도 안 함`, isReply: true },
    ],
  },
];

/** 20. Commercial / Sponsor / Investment Decision Reactions */
export const COMMERCIAL_EVENT_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'com-pos-1',
    boardTag: '속보',
    hotWeight: 2,
    title: (c) => `${c.commercialHeadline ?? `${c.club} 대형 스폰서 계약`} ← 이거 봄? ㅋㅋ`,
    body: (c) =>
      `시즌 끝나면 ${josa(c.commercialCashDeltaM ? `€${c.commercialCashDeltaM}M` : '목돈', '이/가')} 들어온단다. ${c.isLastSeason ? '이걸 이 타이밍에 따오네' : '재계약 앞두고 꿀 같은 돈이지'}`,
    comments: (c) => [
      { text: `보드진 오랜만에 일했네 ㅋㅋㅋㅋ${c.isLastSeason ? '' : ' 에이스 재계약부터 하자'}` },
      { text: `시즌 끝나고 한 번에 들어오는 거 깔끔하네` },
      { text: `ㄴ 받고 나서 이상한 데 쓰지만 마라`, isReply: true },
    ],
  },
  {
    id: 'com-pos-2',
    boardTag: '개념글',
    title: (c) => `${c.club} 요즘 축구장 밖에서도 일 잘하네`,
    body: (c) =>
      `${c.commercialHeadline ?? `${c.club} 새 파트너 계약`}. 이런 소식이 나온다는 건 우리 팀을 보는 눈이 많아졌다는 거 아니겠음`,
    comments: () => [
      { text: `돈이 있어야 선수를 지키지 ㅇㅈ` },
      { text: `감독이 양복 입고 사진 찍은 거 봄? ㅋㅋ 어색해 죽으려고 하던데` },
    ],
  },
  {
    id: 'com-def-1',
    boardTag: '실시간',
    hotWeight: 2,
    title: (c) => `${c.commercialHeadline ?? `${c.club} 스폰서·투자 적자`} 이거 누가 하자고 했냐 ㅋㅋㅋ`,
    body: (c) =>
      `욕심내더니 결국 ${c.commercialCashDeltaM ? `€${Math.abs(c.commercialCashDeltaM)}M 손해` : '손해'} 봤네 ㅋㅋㅋㅋ 시즌 끝나면 ${c.isLastSeason ? '구단 통장' : '재계약에 쓸 돈'}에서 그대로 빠진다는데 어쩔 거임`,
    comments: () => [
      { text: `안전한 계약 갈 걸 왜 모험을 했냐고 ㅠㅠ` },
      { text: `타팀 팬인데 팝콘 가져옴 ㅋㅋㅋㅋ` },
      { text: `ㄴ 우승 상금으로 메꾸면 되거든? …되겠지? ㅠㅠ`, isReply: true },
    ],
  },
  {
    id: 'com-def-2',
    boardTag: '갈드컵',
    hotWeight: 2,
    title: (c) => `${c.club} 재무팀 나와봐라. €${Math.abs(c.commercialCashDeltaM ?? 6)}M 손해가 말이 되냐`,
    body: (c) =>
      `${c.commercialHeadline ?? '무리한 투자가 적자로 돌아왔다'}. 주전 한 명 연봉이 그냥 날아간 거잖아`,
    comments: () => [
      { text: `조건이 너무 좋으면 의심하라고 했잖아 ㅠㅠ` },
      { text: `다음엔 무조건 안전빵 가자 진짜` },
    ],
  },
  {
    id: 'com-mix-1',
    // selling the name is about names and sponsors, not about the price of a seat
    fits: (c) => c.commercialIsTicketPrice !== true,
    boardTag: '갈드컵',
    title: (c) => `${c.commercialHeadline ?? `${c.club} 상업화 논란`} 찬성임 반대임? 투표 ㄱㄱ`,
    body: () =>
      `"돈 없으면 에이스 다 뺏긴다"랑 "우리 이름값을 팔았다"가 댓글창에서 밤새 싸우는 중. 나는 아직 못 정함`,
    comments: () => [
      { text: `돈 없어서 에이스 라이벌한테 보내는 거 보느니 돈 버는 게 맞음` },
      { text: `ㄴ 그래도 선은 있어야지. 팬이 등 돌리면 그 돈 벌어서 뭐 함`, isReply: true },
      { text: `우승하면 다 잊는다. 경기나 이기자` },
    ],
  },
  {
    id: 'com-scan-1',
    boardTag: '속보',
    hotWeight: 2,
    title: (c) => `${c.commercialHeadline ?? `${c.club} 구단 운영 논란`} 이건 진짜 아니지 않냐`,
    body: () =>
      `오늘 경기장 앞에 항의 걸개 걸렸더라. 선수들도 표정 안 좋다던데 보드진은 왜 아무 말이 없냐`,
    comments: () => [
      { text: `돈 몇 푼 더 벌려다가 라커룸이랑 팬 둘 다 잃었네 ㅋㅋ` },
      { text: `이긴다고 덮일 일이 아님` },
    ],
  },
  {
    id: 'com-mix-2',
    fits: (c) => c.commercialIsTicketPrice === true,
    boardTag: '갈드컵',
    title: (c) => `${c.commercialHeadline ?? `${c.club} 티켓값 인상`} 이 값이면 간다 vs 안 간다`,
    body: () =>
      `시즌권 끊은 사람이랑 한 경기씩 가는 사람이랑 말이 갈리네. 나는 일단 다음 표까지는 샀음`,
    comments: () => [
      { text: `오른 만큼 화장실 줄이라도 줄여줘라` },
      { text: `ㄴ 이게 제일 급하다 진짜`, isReply: true },
      { text: `이기는 경기 보여주면 아깝단 말은 안 한다` },
    ],
  },
];

/** v12.91.0: the club turned the money down or spent it on the fans — no post here may talk about income */
export const COMMERCIAL_NO_DEAL_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'com-keep-1',
    boardTag: '속보',
    hotWeight: 2,
    title: (c) => `${c.commercialHeadline ?? `${c.club}, 돈 되는 제안 거절`} ← 이건 잘했다`,
    body: () =>
      `당장 큰돈 되는 선택은 아닌데 이런 건 오래 기억함. 적어도 우리가 어떤 팀인지는 보여준 거지`,
    comments: () => [
      { text: `돈 되는 거 다 하다 보면 남는 게 없음` },
      { text: `ㄴ 그래도 선수 지킬 돈은 벌어 와라 ㅋㅋ`, isReply: true },
      { text: `오늘은 보드진 욕 하루 쉰다` },
    ],
  },
  {
    id: 'com-keep-2',
    boardTag: '갈드컵',
    title: (c) => `${c.club} 이번 결정, 낭만이냐 바보냐`,
    body: (c) =>
      `${c.commercialHeadline ?? `${c.club}, 돈 되는 제안 거절`}. 돈만 봤으면 안 할 선택임. 나는 낭만에 한 표`,
    comments: () => [
      { text: `이기면 낭만이고 지면 바보임` },
      { text: `계산기만 두드리는 팀은 재미없잖아` },
    ],
  },
];

/** v12.91.0: a post about one line needs somebody from that line among those who left */
const departedFrom =
  (...lines: Position[]) =>
  (c: CommunityTemplateContext) =>
    c.departedLines === undefined || c.departedLines.some((line) => lines.includes(line));

/** 21. Severe Squad Turnover / Core Line Dismantling / Fan Exodus (ONLY when genuinely severe!) */
export const SQUAD_EXODUS_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'ex-df-1',
    fits: departedFrom('DF', 'GK'),
    boardTag: '속보',
    hotWeight: 2,
    title: (c) => `${c.club} 수비 핵심 또 나갔네… 이제 뒤에 누구 남았냐`,
    body: (c) =>
      `${c.departedNames ? `${c.departedNames}까지 ` : ''}보내고 나니까 뒤에 남은 이름이 낯설다. 수비진은 하루 만에 다시 못 만드는데 구단은 알기나 하냐`,
    comments: () => [
      { text: `그 수비진 해체한 날은 달력에서 지우고 싶다 ㅠㅠ` },
      { text: `옆 사람 숨소리만 들어도 알던 사이를 갈라놨네` },
      { text: `ㄴ 새로 온 사람들은 서로 이름부터 외워야 됨`, isReply: true },
      { text: `이러니까 정을 못 붙이지…` },
    ],
  },
  {
    id: 'ex-fw-1',
    fits: departedFrom('FW'),
    boardTag: '속보',
    hotWeight: 2,
    title: (c) => `${c.club} 공격진 다 보낼 거면 이제 누구 보러 가냐`,
    body: (c) =>
      `${c.departedNames ?? '앞에 있던 애들'} 짐 싸는 사진 하루 종일 보고 있음. 골 넣고 같이 하던 세리머니 이제 못 보는 거잖아`,
    comments: () => [
      { text: `걔네 보는 맛에 매주 갔는데 ㅠㅠ` },
      { text: `갈아엎는 것도 적당히 해야지 낭만이 없네` },
      { text: `ㄴ 새로 온 애들이 못하면 감독 평생 욕먹는다`, isReply: true },
    ],
  },
  {
    id: 'ex-mf-1',
    fits: departedFrom('MF'),
    boardTag: '개념글',
    hotWeight: 2,
    title: (c) => `${c.club} 중원 통째로 뜯어냈네… 다른 팀 보는 것 같음`,
    body: (c) =>
      `${c.departedNames ?? '중원에 있던 애들'} 나가고 나니까 공이 어디로 가는지 모르겠음. 눈앞의 숫자만 좇다가 우리 팀 색깔이 없어졌다`,
    comments: () => [
      { text: `공 받아줄 사람이 없으니까 수비수들이 다 길게 차더라;;` },
      { text: `이러면 표 안 팔리는 게 당연하지. 팬들이 바보냐` },
    ],
  },
  {
    id: 'ex-core-1',
    fits: (c) => c.departedOriginal !== false,
    boardTag: '갈드컵',
    hotWeight: 2,
    title: (c) => `처음부터 있던 ${c.departedNames ?? '주축들'}까지 다 보낸 ${c.club}, 이게 우리 팀 맞냐`,
    body: () =>
      `예전 단체 사진 꺼내서 지금 남은 사람 세어보다가 껐다. 새 단체 사진은 아직 저장 안 했음`,
    comments: (c) => [
      { text: `내가 응원하던 ${c.club} 선수가 지금 몇 명 남은 거냐 진짜 ㅠㅠ` },
      { text: `마킹할 선수가 없어서 그냥 등번호 없이 입고 다닌다 ㅋㅋㅋㅋ` },
      { text: `ㄴ 두세 명은 끝까지 안고 갔어야지 너무하네`, isReply: true },
    ],
  },
  {
    id: 'ex-churn-1',
    fits: (c) => (c.turnoverCount ?? 6) >= 5,
    boardTag: '실시간',
    hotWeight: 2,
    title: (c) => `한 시즌에 ${c.turnoverCount ?? 6}명 갈아엎은 ${c.club}, 얼굴을 못 외우겠다`,
    body: () =>
      `어제 골 넣은 선수 이름을 검색해서 알았음. 응원하는 팀 선수를 검색하고 있는 게 맞냐`,
    comments: () => [
      { text: `응원가 외울 만하면 보내버리네 ㅋㅋㅋㅋㅋ` },
      { text: `축구팀이 아니라 환승역임` },
      { text: `ㄴ 보강은 좋은데 너무 심하긴 했음`, isReply: true },
    ],
  },
  {
    id: 'ex-core-2',
    boardTag: '경기후기',
    title: (c) => `${c.departedNames ? `${c.departedNames} 떠나고` : '선수가 자꾸 바뀌고 나서'} 우리 구역 자리가 비기 시작함`,
    body: () =>
      `원래 앞줄에 있던 아저씨 네 분이 이번 달부터 안 보이심. 걸개도 접혀 있고. 구단은 이런 거 모르겠지`,
    comments: () => [
      { text: `한 선수 보러 시즌권 끊은 사람도 많았지…` },
      { text: `남은 유스 출신이라도 꼭 지켜라` },
    ],
  },
];

