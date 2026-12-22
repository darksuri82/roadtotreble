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
    fits: (c) => c.momIsGk === true && isNotLoss(c) && (c.goalDiff ?? 0) <= 1,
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
      { text: `경질각 씨게 잡히네. 명장 호소인 검거 완료` },
      { text: `맨날 똑같이 나오니까 상대가 다 읽고 오지 ㅠㅠ` },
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
    fits: all(hasMoreToPlay, titleOpen, (c) => isNearTop(c) || c.hasTrophies === true),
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
    fits: (c) => (c.remainingRounds ?? 10) >= 5 && titleNotWon(c),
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
    fits: all(scoredAtMost(1), hasMoreToPlay),
    boardTag: '경기후기',
    title: (c) => `${c.opp}전 ${c.score}… 잠이 안 온다`,
    body: () =>
      `골대 앞에만 가면 왜 다들 얼어붙냐. 한 골 넣기가 이렇게 힘들어서야 ㅠㅠ`,
    comments: () => [
      { text: `슈팅 뜰 때마다 육성으로 욕 나왔다` },
      { text: `공격수들 요즘 풀이 죽어 있던데 쉬게 해주든가` },
      { text: `ㄴ 다음 라운드엔 뭐라도 들고 와라`, isReply: true },
    ],
  },
  {
    id: 'ls-8',
    fits: all(hasMoreToPlay, (c) => (c.ourPossession ?? 0) < 48),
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
    fits: all(hasMoreToPlay, titleNotWon),
    boardTag: '개념글',
    title: (c) => `[냉정하게] ${c.club} ${c.round}라운드 패배(${c.score}), 매도 먼저 맞는 게 낫다`,
    body: () =>
      `이길 땐 안 보이던 구멍이 오늘 다 보였음. 어디가 비는지, 누가 지쳤는지. 다음 경기에서 고쳐 오면 그걸로 된 거다`,
    comments: () => [
      { text: `맞는 말임. 연패만 안 타면 됨` },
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
    // a losing run needs matches left to lose, and a title still to lose with it
    fits: (c) => (c.remainingRounds ?? 5) >= 3 && titleNotWon(c),
    boardTag: '경기후기',
    title: (c) => `${c.opp}전 ${c.score} 직후 라커룸 분위기 상상도 하기 싫다…`,
    body: (c) =>
      `선수들 고개만 숙이고 터널로 들어가더라. 지금 ${c.rank}위인데 여기서 연패 타면 시즌 농사 망함. 다음 경기는 무조건 잡아야 된다`,
    comments: () => [
      { text: `인터뷰에서 감독이 선수들 감싸줬으면 좋겠음` },
      { text: `이럴 때 주장이 한마디 해줘야 되는데` },
    ],
  },
  {
    id: 'ls-12',
    fits: all(hasMoreToPlay, sameSetupForLong),
    boardTag: '갈드컵',
    title: (c) => `${c.club} ${c.tacticName}, 이제 상대가 다 읽는 거 아님??`,
    body: (c) =>
      `${josa(c.opp, '이/가')} 우리 나올 그림을 다 알고 온 것 같더라. 플랜 B 하나쯤은 만들어 놔야 됨`,
    comments: () => [
      { text: `맨날 똑같이 나오니까 그렇지. 다음엔 포메이션 한 번 비틀자` },
      { text: `훈련장에서 다른 것도 연습한다는데 왜 경기에선 안 꺼냄` },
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
    fits: (c) => c.goalDiff === undefined || c.goalDiff <= -2,
    boardTag: '경기후기',
    title: (c) => `${c.opp}전 ${c.score}, 두 번째 골 먹고 다들 발이 멈추더라`,
    body: (c) =>
      `첫 실점까지는 버틸 만했는데 그다음부터 서로 말이 없어짐. 우리 팀에서 제일 잘한 게 ${c.mom}(평점 ${c.momRating})인데 혼자서는 못 뒤집지`,
    comments: () => [
      { text: `두 골 차 되니까 다들 서두르기만 하더라` },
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
      { text: `ㄴ 우동 어디 휴게소냐`, isReply: true },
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
    body: () => `오늘도 졌다. 경기 말고 야식한테`,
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
    body: (c) =>
      `${c.uclKnockout ? '챔스에서' : `${c.round}라운드까지`} ${c.player} ${goalAssistText(c.goals, c.assists)}. ${c.otherClub} ${c.otherPlayer}도 ${c.otherGoals}골이라 만만치 않음 ㅋㅋ 누구한테 걸래?`,
    comments: (c) => [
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
      `팀 골에 이름이 제일 많이 나옴 ㅋㅋㅋ 제발 다치지만 마라. 비 오는 날은 집 밖에도 나가지 마`,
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
    title: (c) => `${c.player} 골 넣는 자리 모아 보니까 다 비슷하더라`,
    body: (c) =>
      `${c.goals}골 하나씩 돌려봤는데 공 오기 전에 이미 수비 등 뒤로 돌아가 있음. 운으로 넣은 골이 별로 없다`,
    comments: () => [
      { text: `이걸 다 돌려본 사람이 더 대단함` },
      { text: `수비수가 공 보는 순간 사라지는 타입` },
    ],
  },
];

/** 5. Unsung Hero (GK clean sheets / Defender / Midfield assist machine) — prevents same 1 star repeating! */
export const UNSUNG_HERO_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'uh-1',
    // "stop praising the forwards" cannot be about a forward
    fits: (c) => c.playerPosition !== 'FW' && !(c.playerLast && c.playerLast.goals > 0),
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
    fits: (c) => c.assists >= 3 && c.playerLeadsAssists !== false && c.assists * 6 >= c.round,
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
    fits: all(quietLastMatch, (c) => (c.playerApps ?? 5) >= 5),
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
    fits: (c) => c.playerPlayedLast !== false && c.playerPosition !== 'FW' && !c.playerIsGk && (c.playerLast?.minutes ?? 90) >= 90,
    boardTag: '경기후기',
    title: (c) => `오늘 공 말고 ${c.player}만 따라다니면서 봤다`,
    body: (c) =>
      `90분 내내 손짓하고 자리 메우고 다시 돌아가고. 중계에는 거의 안 잡힘. 시즌 평점 ${josa(c.playerRating, '이/가')} 왜 나오는지 알겠더라`,
    comments: () => [
      { text: `이렇게 보면 경기가 완전히 다르게 보임` },
      { text: `다음엔 누구 따라다닐 거냐. 신청 받아라` },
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
    fits: (c) => !hasMoreToPlay(c) || (titleNotWon(c) && c.rank <= 8 && (c.topFourGap ?? 0) <= 9),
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
    fits: (c) =>
      hasMoreToPlay(c) && c.rank > 4 && (c.topFourGap ?? 0) > 0 && (c.topFourGap ?? 0) <= (c.remainingRounds ?? 0) * 3,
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
    fits: (c) => hasMoreToPlay(c) && titleNotWon(c) && c.rank >= 2 && c.rank <= 4 && (c.topFourGap ?? 0) > 0,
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
    title: (c) => `${c.round}라운드 ${c.rank}위. 솔직히 몇 위까지 보고 있냐`,
    body: (c) =>
      `승점 ${c.points}점. 나는 한 자릿수 순위만 돼도 만족한다. 욕심 있는 사람은 댓글에 숫자 적어봐라`,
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
];

/** 7. Rival slump & "will they sell him" talk */
export const RIVAL_SLUMP_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'rs-1',
    fits: marketAhead,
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
    fits: marketAhead,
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
    fits: marketAhead,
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
    comments: (c) => [
      { text: `유니폼 아직 옷장에 있는데 이걸 어쩌냐 ㅠㅠ` },
      { text: `가서 잘하면 배 아프고 못하면 마음 아플 듯` },
      { text: `ㄴ ${c.otherPlayer} 자리나 빨리 메워라`, isReply: true },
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
      { text: `ㄴ 후반에 안 풀리면 템포라도 바꿔라`, isReply: true },
    ],
  },
  {
    id: 'ta-2',
    fits: all(sameSetupForLong, hasMoreToPlay),
    boardTag: '개념글',
    title: (c) => `${c.club} 다음 경기 뭐 들고 나올지 나도 맞힘`,
    body: (c) =>
      `${c.tacticName} 좋은 건 아는데 ${c.streak}경기 연속은 심하지. 상대 분석팀이 할 일이 없겠다. 만만한 상대일 때 플랜 B 한 번 써보자`,
    comments: () => [
      { text: `3-2-4-1이든 4-2-3-1이든 한 경기만 바꿔도 숨통 트이더라` },
      { text: `수석코치가 옆에서 말 좀 해줘라` },
      { text: `ㄴ 플랜 B 없는 팀은 시즌 끝까지 못 버틴다 ㅇㅈ`, isReply: true },
    ],
  },
  {
    id: 'ta-3',
    fits: all(sameSetupForLong, hasMoreToPlay, (c) => (c.goalDiff ?? 0) <= 1),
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
      { text: `ㄴ 이제 젊은 애들 위주로 다시 짜겠지 뭐`, isReply: true },
      { text: `저기 선발 명단 적어보니까 장난 아니네 ㄷㄷ` },
    ],
  },
  {
    id: 'wbt-2',
    boardTag: '이적루머',
    title: (c) => `${c.otherClub}에 ${c.otherPlayer}(OVR ${c.playerOvr}) 합류… 자리 있긴 하냐`,
    body: (c) =>
      `약하던 자리를 ${josa(c.otherPlayer, '으로/로')} 채워버렸네. 이름만 보고 데려온 건 아닌 듯. 저 팀 선발 명단 다시 써봐야겠다`,
    comments: (c) => [
      { text: `저런 거 보면 우리도 가만히 있으면 안 되겠다` },
      { text: `${c.otherClub} 축구랑 잘 맞는 유형이더라 무섭네` },
      { text: `ㄴ 그래도 발 맞춘 시간은 우리가 더 길다. 쫄지 마라`, isReply: true },
    ],
  },
  {
    id: 'wbt-3',
    boardTag: '갈드컵',
    title: (c) => `${c.otherClub} ${josa(c.otherPlayer, '을/를')} 데려왔던데 우리 팀보다 세졌냐?`,
    body: (c) =>
      `선발 명단 써보니까 ${c.otherClub} 장난 아니네 ㅋㅋㅋ ${c.club} 팬으로서 배 아프다`,
    comments: (c) => [
      { text: `이름값만 보면 무서운데 결국 붙어봐야 앎` },
      { text: `만나게 되면 ${c.otherPlayer} 옆에 한 명 딱 붙여놓으면 조용해짐` },
      { text: `ㄴ 센 팀 잡고 드는 트로피가 더 맛있는 법`, isReply: true },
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
      { text: `제발 돈 아껴놔라!! ${josa(c.player, '을/를')} 공짜로 뺏기면 진짜 피눈물 난다` },
      { text: `직접 키운 선수면 정 때문에 좀 깎아준다더라` },
      { text: `ㄴ 네다섯 명이 한꺼번에 만료되면 한두 명은 못 잡음 ㅠㅠ`, isReply: true },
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
      { text: `떠나면 라커룸에서 제일 시끄러운 사람이 없어지는 건데…` },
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
    fits: scoredAtMost(2),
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
];

export const TOUCHLINE_TACTICS_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'tt-1',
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
      { text: `무실점이면 수비수들 밥 사줘야지` },
    ],
  },
  {
    id: 'tt-6',
    fits: (c) => (c.ourGoals ?? 0) >= 2,
    boardTag: '경기후기',
    title: (c) => `${c.opp}전 골 장면은 들어가기 20초 전부터 봐야 제맛이다`,
    body: (c) =>
      `골망 말고 그 앞을 보라는 말이 맞더라. ${c.tacticName}에서 누가 먼저 움직이는지 다 보임. 오늘 세 번 돌려봤다`,
    comments: () => [
      { text: `골키퍼한테도 도움 반 개씩 줘라` },
      { text: `이런 거 짚어주는 사람 있어서 게시판 온다` },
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
      { text: `왕복 네 시간 걸려 갔는데 진짜 허탈하더라…` },
      { text: `다음 홈 경기에서는 뛰는 모습이라도 보여줘라` },
    ],
  },
  {
    id: 'tk-slump-3',
    boardTag: '갈드컵',
    title: (c) => `${c.club} 홈경기 표가 당일에도 남아 있네`,
    body: () =>
      `퇴근하고 충동적으로 예매했는데 자리를 골라 앉음. 옆자리에 가방 놓고 봐도 됨`,
    comments: () => [
      { text: `편한데 하나도 안 기쁨 ㅠㅠ` },
      { text: `연승 한 번만 타면 다시 꽉 찰 팬들임` },
    ],
  },
  {
    id: 'tk-slump-4',
    fits: hasMoreToPlay,
    boardTag: '실시간',
    title: () => `"이 경기에 이 티켓값이면 안 간다" 서포터즈 게시판 난리 남`,
    body: (c) =>
      `지금 ${c.rank}위에 홈 빈자리는 자꾸 늘고. 응원가 부르던 형들도 이번 주는 쉰다더라`,
    comments: () => [
      { text: `팬들 지갑은 공짜가 아니다` },
      { text: `다음 경기 이기면 또 다 온다. 내가 그럼` },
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
      { text: `안전한 계약 갈 걸 왜 베팅했냐고 ㅠㅠ` },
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
      { text: `ㄴ 마킹해 놓은 유니폼 벌써 몇 벌째 못 입는 거냐고`, isReply: true },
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

